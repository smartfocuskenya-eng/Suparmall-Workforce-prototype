// Authentication + theme context for the Suparmall Workforce OS console.
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { api, tokenStore, setAuthLostHandler, errorMessage } from './api';
import type { Tokens, User } from './types';

export interface LoginResult {
  mfaRequired?: boolean;
  challengeId?: string;
  destination?: string;
  devCode?: string;
  user?: User;
}

interface AuthState {
  user: User | null;
  booting: boolean;
  theme: 'light' | 'dark';
  toggleTheme: () => void;
  login: (email: string, password: string) => Promise<LoginResult>;
  verifyMfa: (challengeId: string, code: string) => Promise<User>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
  setUser: (u: User) => void;
  can: (perm: string) => boolean;
}

const AuthCtx = createContext<AuthState | null>(null);

function currentTheme(): 'light' | 'dark' {
  const attr = document.documentElement.getAttribute('data-theme');
  return attr === 'dark' ? 'dark' : 'light';
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUserState] = useState<User | null>(null);
  const [booting, setBooting] = useState(true);
  const [theme, setTheme] = useState<'light' | 'dark'>(currentTheme);

  const applyTheme = useCallback((next: 'light' | 'dark') => {
    document.documentElement.setAttribute('data-theme', next);
    try { localStorage.setItem('swos.theme', next); } catch { /* ignore */ }
    setTheme(next);
  }, []);

  const toggleTheme = useCallback(() => applyTheme(currentTheme() === 'dark' ? 'light' : 'dark'), [applyTheme]);

  const setUser = useCallback((u: User) => setUserState(u), []);

  useEffect(() => {
    setAuthLostHandler(() => { setUserState(null); });
    return () => setAuthLostHandler(null);
  }, []);

  // Boot: if a token exists, resolve the current user. Refresh is handled inside api.ts.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!tokenStore.access() && !tokenStore.refresh()) {
        setBooting(false);
        return;
      }
      try {
        const res = await api.get<{ user: User }>('/auth/me');
        if (!cancelled) setUserState(res.user);
      } catch {
        tokenStore.clear();
        if (!cancelled) setUserState(null);
      } finally {
        if (!cancelled) setBooting(false);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  const login = useCallback(async (email: string, password: string): Promise<LoginResult> => {
    const res = await api.post<any>('/auth/login', { email, password }, { auth: false });
    if (res.mfaRequired) {
      return { mfaRequired: true, challengeId: res.challengeId, destination: res.destination, devCode: res.devCode };
    }
    tokenStore.set({ accessToken: res.accessToken, refreshToken: res.refreshToken });
    setUserState(res.user);
    return { user: res.user };
  }, []);

  const verifyMfa = useCallback(async (challengeId: string, code: string): Promise<User> => {
    const res = await api.post<Tokens>('/auth/mfa/verify', { challengeId, code }, { auth: false });
    tokenStore.set({ accessToken: res.accessToken, refreshToken: res.refreshToken });
    setUserState(res.user);
    return res.user;
  }, []);

  const logout = useCallback(async () => {
    try {
      await api.post('/auth/logout', { refreshToken: tokenStore.refresh() });
    } catch { /* session may already be gone */ }
    tokenStore.clear();
    setUserState(null);
  }, []);

  const refreshUser = useCallback(async () => {
    try {
      const res = await api.get<{ user: User }>('/auth/me');
      setUserState(res.user);
    } catch (err) {
      // Keep the existing user; surfaces through callers if needed.
      throw new Error(errorMessage(err));
    }
  }, []);

  const can = useCallback((perm: string) => !!user?.permissions?.includes(perm), [user]);

  const value = useMemo<AuthState>(() => ({
    user, booting, theme, toggleTheme, login, verifyMfa, logout, refreshUser, setUser, can,
  }), [user, booting, theme, toggleTheme, login, verifyMfa, logout, refreshUser, setUser, can]);

  return <AuthCtx.Provider value={value}>{children}</AuthCtx.Provider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthCtx);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
