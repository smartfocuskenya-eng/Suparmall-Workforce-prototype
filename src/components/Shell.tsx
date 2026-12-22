// Application shell: sidebar navigation (built from the API nav keys), topbar,
// notifications popover, user menu and theme switch.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth';
import { api } from '../api';
import type { Notification } from '../types';
import { Icon } from '../icons';
import { Avatar } from '../ui';
import { fmtRelative } from '../format';

export const NAV_META: Record<string, { label: string; icon: string; path: string; group: string }> = {
  dashboard: { label: 'Dashboard', icon: 'dashboard', path: '/dashboard', group: 'Overview' },
  employees: { label: 'Employees', icon: 'employees', path: '/employees', group: 'People & Structure' },
  departments: { label: 'Departments', icon: 'departments', path: '/departments', group: 'People & Structure' },
  projects: { label: 'Projects', icon: 'projects', path: '/projects', group: 'Work' },
  tasks: { label: 'Tasks', icon: 'tasks', path: '/tasks', group: 'Work' },
  calendar: { label: 'Calendar', icon: 'calendar', path: '/calendar', group: 'Work' },
  'field-ops': { label: 'Field Operations', icon: 'field-ops', path: '/field-ops', group: 'Work' },
  attendance: { label: 'Attendance', icon: 'attendance', path: '/attendance', group: 'Time & Leave' },
  leave: { label: 'Leave', icon: 'leave', path: '/leave', group: 'Time & Leave' },
  timesheets: { label: 'Timesheets', icon: 'timesheets', path: '/timesheets', group: 'Time & Leave' },
  'daily-reports': { label: 'Daily Reports', icon: 'daily-reports', path: '/daily-reports', group: 'Time & Leave' },
  approvals: { label: 'Approvals', icon: 'approvals', path: '/approvals', group: 'Decisions' },
  comms: { label: 'Communication', icon: 'comms', path: '/comms', group: 'Decisions' },
  notifications: { label: 'Notifications', icon: 'notifications', path: '/notifications', group: 'Decisions' },
  reports: { label: 'Reports', icon: 'reports', path: '/reports', group: 'Intelligence' },
  agent: { label: 'AI Ops Agent', icon: 'agent', path: '/agent', group: 'Intelligence' },
  admin: { label: 'Administration', icon: 'admin', path: '/admin', group: 'Governance' },
  audit: { label: 'Audit Trail', icon: 'audit', path: '/audit', group: 'Governance' },
  account: { label: 'My Account', icon: 'account', path: '/account', group: 'Governance' },
};

const GROUP_ORDER = ['Overview', 'People & Structure', 'Work', 'Time & Leave', 'Decisions', 'Intelligence', 'Governance'];

export interface ShellOutletContext {
  unread: number;
  refreshNotifications: () => Promise<void>;
}

const LOGO_SRC = `${import.meta.env.BASE_URL}logo.webp`;

export default function Shell() {
  const { user, logout, theme, toggleTheme } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [unread, setUnread] = useState(0);
  const [approvalCount, setApprovalCount] = useState(0);
  const popRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const refreshNotifications = useCallback(async () => {
    try {
      const res = await api.get<{ notifications: Notification[]; unreadCount: number }>('/notifications');
      setNotifications(res.notifications || []);
      setUnread(res.unreadCount || 0);
    } catch { /* non-fatal */ }
  }, []);

  const refreshApprovals = useCallback(async () => {
    try {
      const res = await api.get<{ counts: { total: number } }>('/approvals');
      setApprovalCount(res.counts?.total || 0);
    } catch { /* no access or offline */ }
  }, []);

  useEffect(() => {
    if (!user) return;
    refreshNotifications();
    refreshApprovals();
    const id = window.setInterval(() => {
      refreshNotifications();
      refreshApprovals();
    }, 60000);
    return () => window.clearInterval(id);
  }, [user?.id, refreshNotifications, refreshApprovals]);

  // Close mobile sidebar + popovers on navigation.
  useEffect(() => {
    setSidebarOpen(false);
    setNotifOpen(false);
    setMenuOpen(false);
    refreshApprovals();
  }, [location.pathname]);

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (popRef.current && !popRef.current.contains(e.target as Node)) setNotifOpen(false);
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuOpen(false);
    };
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, []);

  const nav = user?.nav || [];
  const groups = useMemo(() => {
    return GROUP_ORDER.map((group) => ({
      group,
      items: nav
        .map((key) => ({ key, ...NAV_META[key] }))
        .filter((item) => item.label && item.group === group),
    })).filter((g) => g.items.length > 0);
  }, [nav.join('|')]);

  const currentMeta = useMemo(() => {
    const path = location.pathname;
    const all = Object.values(NAV_META);
    if (path.startsWith('/tasks/')) return { label: 'Task detail', group: 'Work' };
    if (path.startsWith('/employees/')) return { label: 'Employee profile', group: 'People & Structure' };
    return all.find((m) => path === m.path || (m.path !== '/dashboard' && path.startsWith(`${m.path}/`))) || { label: 'Workspace', group: '' };
  }, [location.pathname]);

  if (!user) return null;

  const handleRead = async (n: Notification) => {
    if (!n.readAt) {
      try {
        await api.post(`/notifications/${n.id}/read`);
        setNotifications((prev) => prev.map((x) => (x.id === n.id ? { ...x, readAt: new Date().toISOString() } : x)));
        setUnread((u) => Math.max(0, u - 1));
      } catch { /* ignore */ }
    }
    setNotifOpen(false);
    if (n.entityType === 'task' && n.entityId) navigate('/tasks');
    else navigate('/notifications');
  };

  const handleReadAll = async () => {
    try {
      await api.post('/notifications/read-all');
      const now = new Date().toISOString();
      setNotifications((prev) => prev.map((x) => ({ ...x, readAt: x.readAt || now })));
      setUnread(0);
    } catch { /* ignore */ }
  };

  const handleLogout = async () => {
    setMenuOpen(false);
    await logout();
    navigate('/login', { replace: true });
  };

  return (
    <div className="shell">
      {sidebarOpen && <div className="sidebar-scrim" onClick={() => setSidebarOpen(false)} />}
      <aside className={`sidebar${sidebarOpen ? ' open' : ''}`} aria-label="Main navigation">
        <Link to="/dashboard" className="brand">
          <span className="brand-mark" style={{ background: '#fff', padding: 4, overflow: 'hidden' }}>
            <img src={LOGO_SRC} alt="Suparmall" style={{ width: '100%', height: '100%', objectFit: 'contain', display: 'block' }} />
          </span>
          <span className="brand-text">
            <span className="brand-name">Suparmall</span>
            <span className="brand-sub">Workforce OS</span>
          </span>
        </Link>

        <div className="side-context">
          <span className="ctx-icon"><Icon name="building" size={15} /></span>
          <div style={{ minWidth: 0 }}>
            <div className="ctx-name truncate">{user.departmentName || 'Suparmall HQ'}</div>
            <div className="ctx-role truncate">{user.roleLabel} · {user.empNo}</div>
          </div>
        </div>

        <nav className="grow">
          {groups.map((g) => (
            <div className="side-section" key={g.group}>
              <div className="side-label">{g.group}</div>
              {g.items.map((item) => (
                <NavLink
                  key={item.key}
                  to={item.path}
                  className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}
                >
                  <Icon name={item.icon} size={17} />
                  <span className="grow truncate">{item.label}</span>
                  {item.key === 'approvals' && approvalCount > 0 && <span className="nav-badge">{approvalCount}</span>}
                  {item.key === 'notifications' && unread > 0 && <span className="nav-badge">{unread}</span>}
                </NavLink>
              ))}
            </div>
          ))}
        </nav>

        <div className="side-foot">
          <div className="side-note">
            <Icon name="shield" size={15} />
            <span><b>Operations console.</b> Rules R-1, R-2 and R-3 are enforced by the API. Integrations are connected from Administration when credentials are provided.</span>
          </div>
        </div>
      </aside>

      <div className="main">
        <header className="topbar">
          <button className="icon-btn hamburger" onClick={() => setSidebarOpen(true)} aria-label="Open navigation"><Icon name="menu" /></button>
          <div style={{ minWidth: 0 }}>
            <div className="topbar-title truncate">{currentMeta.label}</div>
            <div className="topbar-crumb">{currentMeta.group ? `${currentMeta.group} · ` : ''}Suparmall Workforce OS</div>
          </div>
          <div className="topbar-right">
            <button className="icon-btn" onClick={toggleTheme} aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'} title={theme === 'dark' ? 'Light theme' : 'Dark theme'}>
              <Icon name={theme === 'dark' ? 'sun' : 'moon'} size={18} />
            </button>

            <div className="popover-wrap" ref={popRef}>
              <button className="icon-btn" onClick={() => setNotifOpen((v) => !v)} aria-label={`Notifications (${unread} unread)`} aria-expanded={notifOpen}>
                <Icon name="notifications" size={18} />
                {unread > 0 && <span className="dot-badge">{unread > 99 ? '99+' : unread}</span>}
              </button>
              {notifOpen && (
                <>
                  <div className="popover-backdrop" onClick={() => setNotifOpen(false)} />
                  <div className="popover" style={{ zIndex: 62 }}>
                    <div className="popover-head">
                      <span>Notifications {unread > 0 && <span className="muted">· {unread} unread</span>}</span>
                      {unread > 0 && <button className="link-btn small" onClick={handleReadAll}>Mark all read</button>}
                    </div>
                    <div className="popover-list">
                      {notifications.length === 0 && <div className="empty" style={{ padding: '26px 16px' }}><p>You're all caught up.</p></div>}
                      {notifications.slice(0, 12).map((n) => (
                        <button key={n.id} className={`notif-row${n.readAt ? '' : ' unread'}`} onClick={() => handleRead(n)}>
                          <Icon name={n.kind === 'escalation' ? 'alert' : n.kind === 'approval' ? 'approvals' : n.kind === 'security' ? 'shield' : n.kind === 'leave' ? 'leave' : n.kind === 'calendar' ? 'calendar' : 'notifications'} size={16} style={{ marginTop: 2, color: n.readAt ? 'var(--muted)' : 'var(--indigo)' }} />
                          <span className="grow" style={{ minWidth: 0 }}>
                            <span className="n-title" style={{ display: 'block' }}>{n.title}</span>
                            <span className="n-body" style={{ display: 'block' }}>{n.body}</span>
                            <span className="n-time">{fmtRelative(n.createdAt)}</span>
                          </span>
                        </button>
                      ))}
                    </div>
                    <div className="popover-foot"><Link to="/notifications" onClick={() => setNotifOpen(false)}>View all notifications</Link></div>
                  </div>
                </>
              )}
            </div>

            <div className="popover-wrap" ref={menuRef}>
              <button className="user-chip" onClick={() => setMenuOpen((v) => !v)} aria-label="Account menu" aria-expanded={menuOpen}>
                <Avatar name={user.name} size="sm" />
                <span className="u-meta" style={{ textAlign: 'left' }}>
                  <span className="u-name" style={{ display: 'block' }}>{user.preferredName || user.name}</span>
                  <span className="u-role" style={{ display: 'block' }}>{user.roleLabel}</span>
                </span>
                <Icon name="chevronDown" size={14} style={{ color: 'var(--muted)' }} />
              </button>
              {menuOpen && (
                <div className="popover menu-pop">
                  <div className="menu-head">
                    <div className="strong">{user.name}</div>
                    <div className="small muted truncate">{user.email}</div>
                  </div>
                  <Link to="/account" className="menu-item" onClick={() => setMenuOpen(false)}><Icon name="account" size={16} /> My account</Link>
                  <Link to="/notifications" className="menu-item" onClick={() => setMenuOpen(false)}><Icon name="notifications" size={16} /> Notifications</Link>
                  {user.nav.includes('admin') && <Link to="/admin" className="menu-item" onClick={() => setMenuOpen(false)}><Icon name="admin" size={16} /> Administration</Link>}
                  <div className="divider" style={{ margin: '6px 0' }} />
                  <button className="menu-item danger" onClick={handleLogout}><Icon name="logout" size={16} /> Sign out</button>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="content">
          <Outlet context={{ unread, refreshNotifications } as ShellOutletContext} />
        </main>
      </div>
    </div>
  );
}
