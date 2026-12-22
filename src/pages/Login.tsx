import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth';
import { errorMessage, ApiError } from '../api';
import { Icon } from '../icons';
import { Banner, Button, Field, Input } from '../ui';

const LOGO_SRC = `${import.meta.env.BASE_URL}logo.webp`;

export default function Login() {
  const { login, verifyMfa, user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation() as { state?: { from?: string } };
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<string>('');
  const [mfa, setMfa] = useState<{ challengeId: string; destination?: string; devCode?: string } | null>(null);
  const [code, setCode] = useState('');

  useEffect(() => {
    if (user) navigate(location.state?.from || '/dashboard', { replace: true });
  }, [user]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null); setErrorCode('');
    if (!email.trim() || !password) { setError('Enter your work email and password.'); return; }
    setBusy(true);
    try {
      const res = await login(email.trim(), password);
      if (res.mfaRequired && res.challengeId) {
        setMfa({ challengeId: res.challengeId, destination: res.destination, devCode: res.devCode });
        setCode('');
      } else {
        navigate(location.state?.from || '/dashboard', { replace: true });
      }
    } catch (err) {
      setError(errorMessage(err));
      if (err instanceof ApiError) setErrorCode(err.code);
    } finally {
      setBusy(false);
    }
  };

  const submitMfa = async (e: FormEvent) => {
    e.preventDefault();
    if (!mfa) return;
    setError(null);
    if (!/^\d{6}$/.test(code.trim())) { setError('Enter the 6-digit verification code.'); return; }
    setBusy(true);
    try {
      await verifyMfa(mfa.challengeId, code.trim());
      navigate(location.state?.from || '/dashboard', { replace: true });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="login">
      <section className="login-brand">
        <div className="lb-brand">
          <span className="brand-mark" style={{ background: '#fff', padding: 4, overflow: 'hidden' }}>
            <img src={LOGO_SRC} alt="Suparmall" style={{ width: '100%', height: '100%', objectFit: 'contain', display: 'block' }} />
          </span>
          <span>Suparmall <span style={{ opacity: 0.72, fontWeight: 550 }}>Workforce OS</span></span>
        </div>
        <h1>One accountable owner for <em>every piece of work.</em></h1>
        <p className="lb-lead">
          The operations console for Suparmall: employees, tasks, field visits, leave, timesheets, approvals and finance decisions in one auditable system — with an AI Operations Assistant that works within defined authority.
        </p>
        <div className="lb-points">
          <div className="lb-point">
            <span className="lb-ic"><Icon name="shield" size={15} /></span>
            <span><b>Clear rules.</b> R-1 leave balance + cover, R-2 ±15% timesheet tolerance, R-3 reviewer ≠ submitter.</span>
          </div>
          <div className="lb-point">
            <span className="lb-ic"><Icon name="agent" size={15} /></span>
            <span><b>Human review gate.</b> Outbound email and sensitive actions wait for the right named decision-maker.</span>
          </div>
          <div className="lb-point">
            <span className="lb-ic"><Icon name="audit" size={15} /></span>
            <span><b>Every change on record.</b> Append-only audit trail, independent employee statuses, no silent edits.</span>
          </div>
        </div>
        <div className="lb-foot">
          Suparmall Workforce OS · Secure operations workspace.
        </div>
      </section>

      <section className="login-panel">
        <div className="login-panel-inner">
          <div className="login-card">
            {!mfa ? (
              <>
                <div className="lc-head">
                  <img src={LOGO_SRC} alt="Suparmall" className="lc-logo" />
                  <div>
                    <div className="lc-eyebrow">Suparmall Workforce OS</div>
                    <h2>Sign in to your workspace</h2>
                    <p className="lc-sub">Use your work email and password. If your account has MFA enabled, you’ll be asked for a verification code.</p>
                  </div>
                </div>
                {error && (
                  <div className="mb-12">
                    <Banner tone="error">
                      {error}
                      {errorCode === 'INVITATION_PENDING' && <> Your invitation has not been activated yet. Use the invitation link from HR to set your password.</>}
                      {errorCode === 'NETWORK_ERROR' && <> Check that the API server is running and reachable.</>}
                    </Banner>
                  </div>
                )}
                <form onSubmit={submit} className="col gap-12" noValidate>
                  <Field label="Work email" required>
                    <div className="input-icon">
                      <Icon name="mail" size={15} />
                      <Input type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@suparmall.co.ke" autoFocus />
                    </div>
                  </Field>
                  <Field label="Password" required>
                    <div style={{ position: 'relative' }}>
                      <div className="input-icon">
                        <Icon name="lock" size={15} />
                        <Input type={showPw ? 'text' : 'password'} autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Enter your password" style={{ paddingRight: 44 }} />
                      </div>
                      <button type="button" className="icon-btn" style={{ position: 'absolute', right: 2, top: 2, width: 36, height: 36 }} onClick={() => setShowPw((v) => !v)} aria-label={showPw ? 'Hide password' : 'Show password'}>
                        <Icon name={showPw ? 'eyeOff' : 'eye'} size={16} />
                      </button>
                    </div>
                  </Field>
                  <Button type="submit" variant="primary" size="lg" block loading={busy} icon="lock">Sign in</Button>
                </form>

                <div className="lc-note">
                  <Icon name="info" size={14} style={{ marginTop: 2, flex: 'none' }} />
                  <span>Accounts are created by your system administrator. If you received an invitation, open the activation link from HR to set your password.</span>
                </div>
              </>
            ) : (
              <>
                <div className="lc-head">
                  <img src={LOGO_SRC} alt="Suparmall" className="lc-logo" />
                  <div>
                    <div className="lc-eyebrow">Secure verification</div>
                    <h2>Verify it’s you</h2>
                    <p className="lc-sub">Enter the 6-digit verification code for <b>{mfa.destination || 'your account'}</b>. The code expires in 10 minutes.</p>
                  </div>
                </div>
                {error && <div className="mb-12"><Banner tone="error">{error}</Banner></div>}
                {mfa.devCode && (
                  <div className="mfa-hint">
                    <span><b>Verification code:</b> <span className="code-tag">{mfa.devCode}</span></span>
                    <button type="button" className="link-btn" onClick={() => setCode(mfa.devCode || '')}>Use this code</button>
                  </div>
                )}
                <form onSubmit={submitMfa} className="col gap-12 mt-16" noValidate>
                  <Field label="6-digit code" required hint="Codes are single-use. If it expires, sign in again to get a new code.">
                    <Input
                      inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code}
                      onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      placeholder="000000" style={{ letterSpacing: '0.4em', fontSize: 20, fontWeight: 700, textAlign: 'center', height: 50, fontFamily: 'var(--mono)' }}
                      autoFocus
                    />
                  </Field>
                  <Button type="submit" variant="primary" size="lg" block loading={busy} icon="shield">Verify and sign in</Button>
                  <Button variant="ghost" block onClick={() => { setMfa(null); setError(null); setCode(''); }}>Use a different account</Button>
                </form>
              </>
            )}
          </div>

          <footer className="login-footer">
            <div className="login-footer-top">
              <span className="login-footer-brand"><img src={LOGO_SRC} alt="" /> <b>Suparmall</b> Workforce OS</span>
              <span className="login-footer-sep" aria-hidden="true">•</span>
              <span>Secure workforce operations</span>
              <span className="login-footer-sep" aria-hidden="true">•</span>
              <span>Nairobi, Kenya</span>
            </div>
            <div className="login-footer-links">
              <span>© {new Date().getFullYear()} Suparmall. All rights reserved.</span>
              <span className="login-footer-sep" aria-hidden="true">·</span>
              <span>Privacy</span>
              <span className="login-footer-sep" aria-hidden="true">·</span>
              <span>Terms</span>
              <span className="login-footer-sep" aria-hidden="true">·</span>
              <span>Support</span>
            </div>
          </footer>
        </div>
      </section>
    </div>
  );
}
