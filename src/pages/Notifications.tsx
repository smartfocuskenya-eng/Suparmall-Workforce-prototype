import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useOutletContext } from 'react-router-dom';
import { api, errorMessage } from '../api';
import type { ShellOutletContext } from '../components/Shell';
import type { Notification } from '../types';
import { Icon } from '../icons';
import { Banner, Button, Empty, Loading, PageHead, PillTabs, useToast } from '../ui';
import { fmtDateTime, fmtRelative } from '../format';

function kindIcon(kind: string): string {
  switch (kind) {
    case 'escalation': return 'alert';
    case 'approval': return 'approvals';
    case 'security': return 'shield';
    case 'leave': return 'leave';
    case 'calendar': return 'calendar';
    case 'task': return 'tasks';
    case 'system': return 'info';
    default: return 'notifications';
  }
}

function kindTone(kind: string): string {
  switch (kind) {
    case 'escalation': return 'red';
    case 'approval': return 'amber';
    case 'security': return 'violet';
    case 'leave': return 'indigo';
    case 'calendar': return 'cyan';
    case 'task': return 'terra';
    default: return 'gray';
  }
}

function entityRoute(n: Notification): string | null {
  switch (n.entityType) {
    case 'task': return '/tasks';
    case 'field_visit': return '/field-ops';
    case 'leave_request': return '/leave';
    case 'timesheet': return '/timesheets';
    case 'daily_report': return '/daily-reports';
    case 'finance_request': return '/approvals';
    default: return null;
  }
}

export default function NotificationsPage() {
  const toast = useToast();
  const navigate = useNavigate();
  const { refreshNotifications } = useOutletContext<ShellOutletContext>();

  const [items, setItems] = useState<Notification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [tab, setTab] = useState<'all' | 'unread'>('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [busyAll, setBusyAll] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    try {
      const res = await api.get<{ notifications: Notification[]; unreadCount: number }>('/notifications');
      setItems(res.notifications || []);
      setUnreadCount(res.unreadCount || 0);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const visible = useMemo(
    () => (tab === 'unread' ? items.filter((n) => !n.readAt) : items),
    [items, tab],
  );

  const markRead = async (n: Notification) => {
    if (n.readAt) return;
    setBusyId(n.id);
    try {
      await api.post(`/notifications/${n.id}/read`);
      setItems((prev) => prev.map((x) => (x.id === n.id ? { ...x, readAt: new Date().toISOString() } : x)));
      setUnreadCount((u) => Math.max(0, u - 1));
      await refreshNotifications();
    } catch (err) {
      toast.push('error', errorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  const markAll = async () => {
    setBusyAll(true);
    try {
      await api.post('/notifications/read-all');
      const now = new Date().toISOString();
      setItems((prev) => prev.map((x) => ({ ...x, readAt: x.readAt || now })));
      setUnreadCount(0);
      await refreshNotifications();
      toast.push('success', 'All notifications marked as read.');
    } catch (err) {
      toast.push('error', errorMessage(err));
    } finally {
      setBusyAll(false);
    }
  };

  const openTarget = async (n: Notification) => {
    if (!n.readAt) await markRead(n);
    const route = entityRoute(n);
    if (!route) return;
    if (route === '/tasks' && n.entityId) navigate('/tasks', { state: { openTaskId: n.entityId } });
    else navigate(route);
  };

  return (
    <div>
      <PageHead
        title="Notifications"
        sub="Your personal inbox of escalations, approvals, cover duty, calendar invitations and security alerts. Opening or marking an item read updates the counter in the top bar."
        actions={
          <Button variant="outline" icon="check" loading={busyAll} disabled={unreadCount === 0} onClick={() => void markAll()}>
            Mark all as read
          </Button>
        }
      />

      {error && <div className="mb-12"><Banner tone="error">{error}</Banner></div>}

      <div className="filter-bar">
        <PillTabs
          value={tab}
          onChange={setTab}
          tabs={[
            { id: 'all', label: 'All', count: items.length },
            { id: 'unread', label: 'Unread', count: unreadCount },
          ]}
        />
        <span className="grow" />
        <span className="small muted">{unreadCount} unread of {items.length}</span>
      </div>

      {loading && items.length === 0 ? (
        <div className="card"><Loading label="Loading notifications…" /></div>
      ) : visible.length === 0 ? (
        <div className="card">
          <Empty
            icon="notifications"
            title={tab === 'unread' ? 'No unread notifications' : 'No notifications yet'}
            text={tab === 'unread'
              ? 'You are all caught up. Switch to All to review earlier messages.'
              : 'Alerts about your tasks, leave, timesheets, field visits and approvals will appear here.'}
            action={tab === 'unread' && items.length > 0 ? <Button variant="outline" size="sm" onClick={() => setTab('all')}>View all</Button> : undefined}
          />
        </div>
      ) : (
        <div className="card" style={{ overflow: 'hidden' }}>
          {visible.map((n) => {
            const unread = !n.readAt;
            const route = entityRoute(n);
            return (
              <div
                key={n.id}
                style={{
                  display: 'flex', gap: 12, padding: '14px 16px', borderBottom: '1px solid var(--border)',
                  background: unread ? 'var(--indigo-soft)' : undefined, alignItems: 'flex-start',
                }}
              >
                <span className={`stat-icon tone-${kindTone(n.kind)}`} style={{ width: 36, height: 36, flex: 'none' }}>
                  <Icon name={kindIcon(n.kind)} size={17} />
                </span>
                <div className="grow" style={{ minWidth: 0 }}>
                  <div className="row-wrap" style={{ gap: 6 }}>
                    {unread && <span style={{ width: 7, height: 7, borderRadius: '50%', background: 'var(--indigo)', display: 'inline-block', flex: 'none' }} />}
                    <span className="strong small" style={{ lineHeight: 1.4 }}>{n.title}</span>
                    <span className="pill outline">{n.kind}</span>
                    {n.channel && n.channel !== 'in_app' && <span className="pill gray">{n.channel.toUpperCase()}</span>}
                  </div>
                  <div className="small mt-4" style={{ lineHeight: 1.55, color: 'var(--text-2)', whiteSpace: 'pre-wrap' }}>{n.body}</div>
                  <div className="xs muted mt-4" title={fmtDateTime(n.createdAt)}>{fmtDateTime(n.createdAt)} · {fmtRelative(n.createdAt)}</div>
                </div>
                <div className="row" style={{ gap: 6, flex: 'none', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                  {unread && (
                    <Button size="xs" variant="outline" icon="check" loading={busyId === n.id} onClick={() => void markRead(n)}>Mark read</Button>
                  )}
                  {route && (
                    <Button size="xs" variant="soft" icon="arrowRight" onClick={() => void openTarget(n)}>Open</Button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <div className="mt-16">
        <Banner tone="info">
          <b>Delivery is simulated in this pilot.</b> Notifications are recorded in-app with their intended channel (in-app, email or SMS) so the escalation logic can be tested without sending real messages.
        </Banner>
      </div>
    </div>
  );
}
