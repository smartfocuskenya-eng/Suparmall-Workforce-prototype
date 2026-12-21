import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useOutletContext } from 'react-router-dom';
import { api, errorMessage } from '../api';
import { useAuth } from '../auth';
import type { ShellOutletContext } from '../components/Shell';
import type { ApprovalsResponse, AttendanceRecord, CalendarEvent, DailyReport, Notification, ReportsSummary, Task } from '../types';
import { Icon } from '../icons';
import { Avatar, Banner, Button, Empty, Loading, Pill, Progress, StatusPill, useToast } from '../ui';
import { Donut, COLORS } from '../components/Charts';
import { fmtDate, fmtDayTime, fmtRelative, fmtShortDate, fmtTime, greeting, humanise, toDateInput } from '../format';

export default function Dashboard() {
  const { user } = useAuth();
  const { refreshNotifications } = useOutletContext<ShellOutletContext>();
  const toast = useToast();
  const navigate = useNavigate();
  const [summary, setSummary] = useState<ReportsSummary | null>(null);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [approvals, setApprovals] = useState<ApprovalsResponse | null>(null);
  const [attendance, setAttendance] = useState<AttendanceRecord | null>(null);
  const [report, setReport] = useState<DailyReport | null>(null);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [agentRun, setAgentRun] = useState<{ id: string; status: string; summary: string | null; startedAt: string } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [punchBusy, setPunchBusy] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    const from = new Date().toISOString();
    const to = new Date(Date.now() + 7 * 86400000).toISOString();
    const canRunAgent = !!user?.permissions.includes('agent:run');
    const results = await Promise.allSettled([
      api.get<ReportsSummary>('/reports/summary'),
      api.get<{ tasks: Task[] }>('/tasks?mine=true'),
      api.get<ApprovalsResponse>('/approvals'),
      api.get<{ date: string; record: AttendanceRecord | null }>('/attendance/today'),
      api.get<{ date: string; report: DailyReport | null }>('/daily-reports/today'),
      api.get<{ notifications: Notification[] }>('/notifications'),
      api.get<{ events: CalendarEvent[] }>(`/calendar?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`),
      canRunAgent ? api.get<{ runs: Array<{ id: string; status: string; summary: string | null; startedAt: string }> }>('/agent/runs') : Promise.resolve({ runs: [] }),
    ]);
    const [s, t, a, at, dr, n, ev, ag] = results;
    if (s.status === 'fulfilled') setSummary(s.value); else setError(errorMessage(s.reason));
    if (t.status === 'fulfilled') setTasks(t.value.tasks.filter((x) => !['COMPLETED', 'APPROVED', 'CANCELLED'].includes(x.status)));
    if (a.status === 'fulfilled') setApprovals(a.value);
    if (at.status === 'fulfilled') setAttendance(at.value.record);
    if (dr.status === 'fulfilled') setReport(dr.value.report);
    if (n.status === 'fulfilled') setNotifications(n.value.notifications.slice(0, 6));
    if (ev.status === 'fulfilled') setEvents(ev.value.events.filter((e) => e.status !== 'CANCELLED').slice(0, 6));
    if (ag.status === 'fulfilled') setAgentRun(ag.value.runs?.[0] || null);
    setLoading(false);
  }, [user?.id]);

  useEffect(() => { load(); }, [load]);

  const punch = async (action: 'check-in' | 'check-out') => {
    setPunchBusy(true);
    try {
      await api.post(`/attendance/${action}`, {});
      toast.push('success', action === 'check-in' ? 'Checked in. Have a productive day.' : 'Checked out. Remember to file your daily report.');
      await load();
    } catch (err) {
      toast.push('error', errorMessage(err));
    } finally {
      setPunchBusy(false);
    }
  };

  const statusSlices = useMemo(() => {
    const map: Record<string, string> = {
      OPEN: COLORS.indigo, ASSIGNED: COLORS.cyan, IN_PROGRESS: COLORS.violet, SUBMITTED: COLORS.amber,
      BLOCKED: COLORS.red, WAITING_CUSTOMER: COLORS.pink, WAITING_VENDOR: COLORS.pink, COMPLETED: COLORS.green,
      APPROVED: COLORS.green, CANCELLED: COLORS.gray, DRAFT: COLORS.gray, REJECTED: COLORS.red,
    };
    return (summary?.tasks.byStatus || []).filter((s) => s.count > 0).map((s) => ({
      label: humanise(s.status), value: s.count, color: map[s.status] || COLORS.gray,
    })).sort((a, b) => b.value - a.value);
  }, [summary]);

  if (loading && !summary) return <Loading label="Loading your workspace…" />;

  const today = toDateInput();
  const pendingTotal = approvals?.counts.total || 0;
  const myOpen = tasks.length;
  const myOverdue = tasks.filter((t) => t.overdue).length;
  const completion = summary?.tasks.completionRate ?? 0;

  return (
    <div>
      <div className="hello-bar">
        <div>
          <h1>{greeting()}, {user?.preferredName || user?.name?.split(' ')[0]}.</h1>
          <div className="hello-sub">
            <span>{fmtDate(new Date().toISOString(), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</span>
            <span className="pill outline">{user?.roleLabel}</span>
            <span className="pill outline">{user?.departmentName || 'Executive Office'}</span>
          </div>
        </div>
        <div className="page-actions">
          <Link to="/daily-reports" className="btn btn-outline"><Icon name="daily-reports" size={16} /> {report ? 'Daily report filed' : 'File daily report'}</Link>
          <Link to="/tasks" className="btn btn-primary"><Icon name="tasks" size={16} /> Open tasks</Link>
        </div>
      </div>

      {error && <div className="mb-16"><Banner tone="error">{error}</Banner></div>}

      {/* Rules strip */}
      <div className="rule-strip mb-16">
        {[
          { n: 'R-1', title: 'Leave balance + cover', text: 'Annual leave needs enough balance and confirmed cover before it is approved.', tone: 'indigo' },
          { n: 'R-2', title: 'Timesheet tolerance ±15%', text: 'Hours outside tolerance stay with a named human — the agent never overrides.', tone: 'amber' },
          { n: 'R-3', title: 'Reviewer ≠ submitter', text: 'The person who did the work can never approve their own submission.', tone: 'terra' },
          { n: 'KES', title: 'Agent finance limit 10,000', text: 'Refunds and payouts always need CEO or Finance authority, never the agent.', tone: 'green' },
        ].map((r) => (
          <div className="rule-card" key={r.n}>
            <span className={`rc-num tone-${r.tone}`}>{r.n}</span>
            <div>
              <div className="rc-title">{r.title}</div>
              <div className="rc-text">{r.text}</div>
            </div>
          </div>
        ))}
      </div>

      {/* Stat cards */}
      <div className="grid mb-16">
        <div className="col-3">
          <div className="card stat">
            <div className="stat-top"><span className="stat-label">My open tasks</span><span className="stat-icon tone-indigo"><Icon name="tasks" size={17} /></span></div>
            <div className="stat-value">{myOpen}{myOpen > 0 && <small>assigned to me</small>}</div>
            <div className="stat-foot">{myOverdue > 0 ? <span className="down">{myOverdue} overdue</span> : <span className="up">Nothing overdue</span>} · {tasks.filter((t) => t.status === 'SUBMITTED').length} awaiting review</div>
          </div>
        </div>
        <div className="col-3">
          <div className="card stat">
            <div className="stat-top"><span className="stat-label">Task completion</span><span className="stat-icon tone-green"><Icon name="approvals" size={17} /></span></div>
            <div className="stat-value">{completion}<small>%</small></div>
            <div className="stat-foot">{summary?.tasks.completed || 0} of {summary?.tasks.total || 0} tasks closed · avg progress {summary?.tasks.avgProgress ?? 0}%</div>
          </div>
        </div>
        <div className="col-3">
          <div className="card stat">
            <div className="stat-top"><span className="stat-label">Today's attendance</span><span className="stat-icon tone-cyan"><Icon name="attendance" size={17} /></span></div>
            <div className="stat-value">{attendance?.checkInAt ? fmtTime(attendance.checkInAt) : '—'}{attendance?.checkInAt && <small>{attendance.checkOutAt ? 'checked out' : 'checked in'}</small>}</div>
            <div className="stat-foot">{summary?.today.present ?? 0} present · {summary?.today.reportsFiled ?? 0} reports filed today</div>
          </div>
        </div>
        <div className="col-3">
          <div className="card stat">
            <div className="stat-top"><span className="stat-label">Awaiting decisions</span><span className="stat-icon tone-terra"><Icon name="approvals" size={17} /></span></div>
            <div className="stat-value">{pendingTotal}<small>in my queue</small></div>
            <div className="stat-foot">
              {approvals?.capabilities.canReviewTasks ? `${approvals.counts.taskReviews} reviews` : 'Reviews scoped'} · {approvals?.counts.timesheets ?? 0} timesheets · {approvals?.counts.finance ?? 0} finance
            </div>
          </div>
        </div>
      </div>

      <div className="grid">
        {/* Left column */}
        <div className="col-8 stack">
          <div className="card">
            <div className="card-head">
              <div>
                <div className="card-title">My work — next actions</div>
                <div className="card-sub">Ordered by priority and due date. Submit when ready; approval closes the task.</div>
              </div>
              <Link to="/tasks" className="btn btn-ghost btn-sm">All tasks <Icon name="arrowRight" size={14} /></Link>
            </div>
            <div className="card-body" style={{ paddingTop: 10 }}>
              {tasks.length === 0 ? (
                <Empty icon="check" title="No open tasks assigned to you" text="When a supervisor assigns work, it will appear here with its due date and the single accountable owner." />
              ) : (
                tasks.slice(0, 6).map((t) => (
                  <button key={t.id} className="list-btn" style={{ borderRadius: 10 }} onClick={() => navigate('/tasks', { state: { openTaskId: t.id } })}>
                    <span className={`stat-icon tone-${t.priority === 'URGENT' ? 'red' : t.priority === 'HIGH' ? 'amber' : 'indigo'}`} style={{ width: 34, height: 34, borderRadius: 10 }}><Icon name="tasks" size={15} /></span>
                    <span className="grow" style={{ minWidth: 0 }}>
                      <span className="row-wrap" style={{ gap: 6 }}>
                        <span className="code-tag">{t.ref}</span>
                        <span className="strong truncate">{t.title}</span>
                      </span>
                      <span className="row-wrap mt-4" style={{ gap: 6 }}>
                        <StatusPill status={t.status} />
                        <Pill tone={t.priority === 'URGENT' ? 'red' : t.priority === 'HIGH' ? 'amber' : 'gray'}>{humanise(t.priority)}</Pill>
                        <span className={`xs ${t.overdue ? 'strong' : 'muted'}`} style={t.overdue ? { color: 'var(--red)' } : undefined}>
                          {t.overdue ? 'Overdue · ' : 'Due '}{t.dueAt ? fmtShortDate(t.dueAt) : 'not set'}
                        </span>
                        {t.projectName && <span className="xs muted">· {t.projectName}</span>}
                      </span>
                    </span>
                    <span style={{ width: 84, flex: 'none' }}>
                      <Progress value={t.progress} thin color={t.progress >= 100 ? 'green' : ''} />
                      <span className="xs muted" style={{ display: 'block', textAlign: 'right', marginTop: 3 }}>{t.progress}%</span>
                    </span>
                  </button>
                ))
              )}
            </div>
          </div>

          <div className="card">
            <div className="card-head">
              <div>
                <div className="card-title">Today at a glance</div>
                <div className="card-sub">Attendance, daily report and anything urgent that needs escalation.</div>
              </div>
              <span className="pill outline">{fmtShortDate(new Date().toISOString())}</span>
            </div>
            <div className="card-body">
              <div className="grid" style={{ gap: 12 }}>
                <div className="col-6">
                  <div className="rule-note" style={{ height: '100%' }}>
                    <span className="rn-icon tone-cyan"><Icon name="attendance" size={15} /></span>
                    <div className="grow">
                      <div className="strong">Attendance</div>
                      {attendance?.checkInAt ? (
                        <div className="small muted">
                          Checked in {fmtTime(attendance.checkInAt)}{attendance.checkOutAt ? ` · checked out ${fmtTime(attendance.checkOutAt)}` : ' · still on the clock'}
                        </div>
                      ) : (
                        <div className="small muted">You have not checked in today.</div>
                      )}
                      <div className="row-wrap mt-8">
                        {!attendance?.checkInAt && <Button size="sm" variant="primary" icon="check" loading={punchBusy} onClick={() => punch('check-in')}>Check in</Button>}
                        {attendance?.checkInAt && !attendance?.checkOutAt && <Button size="sm" variant="outline" icon="clock" loading={punchBusy} onClick={() => punch('check-out')}>Check out</Button>}
                        <Link to="/attendance" className="btn btn-ghost btn-sm">Attendance register</Link>
                      </div>
                    </div>
                  </div>
                </div>
                <div className="col-6">
                  <div className="rule-note" style={{ height: '100%' }}>
                    <span className="rn-icon tone-terra"><Icon name="daily-reports" size={15} /></span>
                    <div className="grow">
                      <div className="strong">Daily report · {today}</div>
                      {report ? (
                        <div className="small muted">Filed. {report.urgent ? 'Urgent item escalated to your manager.' : 'Nothing marked urgent.'}</div>
                      ) : (
                        <div className="small muted">Not filed yet. Three questions: what you completed, what's blocked, what's urgent.</div>
                      )}
                      <div className="row-wrap mt-8">
                        <Link to="/daily-reports" className={`btn btn-sm ${report ? 'btn-ghost' : 'btn-terra'}`}>{report ? 'View report' : 'File daily report'}</Link>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
              {summary && (
                <div className="row-wrap mt-16" style={{ gap: 8 }}>
                  <Pill tone="green">Company · {summary.people.active} active</Pill>
                  <Pill tone="amber">{summary.people.invited} invited</Pill>
                  {summary.people.notReady > 0 && <Pill tone="terra">{summary.people.notReady} not yet ready for field work</Pill>}
                  <Pill tone={summary.people.suspended ? 'red' : 'gray'}>{summary.people.suspended} suspended</Pill>
                  <Pill tone="indigo">{summary.today.pendingLeave} pending leave</Pill>
                  <Pill tone="cyan">{summary.fieldVisits.inProgress} visits in progress</Pill>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Right column */}
        <div className="col-4 stack">
          <div className="card">
            <div className="card-head">
              <div>
                <div className="card-title">Task mix</div>
                <div className="card-sub">{summary?.scope === 'company' ? 'Company-wide' : summary?.scope === 'department' ? 'Your department' : 'Your tasks'}</div>
              </div>
            </div>
            <div className="card-body">
              {statusSlices.length === 0 ? <Empty icon="tasks" title="No tasks yet" /> : (
                <Donut slices={statusSlices} total={summary?.tasks.total} centerTop={summary?.tasks.total ?? 0} centerSub="total tasks" size={132} thickness={16} />
              )}
            </div>
          </div>

          {agentRun && (
            <div className="card accent-top">
              <div className="card-body">
                <div className="row-between mb-8">
                  <div className="row">
                    <span className="agent-orb" style={{ width: 34, height: 34, borderRadius: 10 }}><Icon name="agent" size={17} /></span>
                    <div>
                      <div className="card-title">AI Ops Assistant</div>
                      <div className="xs muted">Latest run · {fmtRelative(agentRun.startedAt)}</div>
                    </div>
                  </div>
                  <StatusPill status={agentRun.status} />
                </div>
                <div className="small muted">{agentRun.summary || 'Run started and inspecting records.'}</div>
                <Link to="/agent" className="btn btn-soft btn-sm mt-12"><Icon name="sparkles" size={14} /> Open agent workspace</Link>
              </div>
            </div>
          )}

          {pendingTotal > 0 && approvals && (
            <div className="card">
              <div className="card-head">
                <div className="card-title">Needs a decision</div>
                <Link to="/approvals" className="link-btn small">Open queue</Link>
              </div>
              <div className="card-body" style={{ paddingTop: 8 }}>
                {approvals.nudges.map((n, i) => (
                  <div key={i} className="why-box mb-8" style={{ borderStyle: 'solid' }}><Icon name="alert" size={13} style={{ color: 'var(--amber)', marginRight: 5 }} />{n.text}</div>
                ))}
                {approvals.taskReviews.slice(0, 2).map((t) => (
                  <div className="list-row" key={t.id}>
                    <span className="stat-icon tone-amber" style={{ width: 32, height: 32, borderRadius: 9 }}><Icon name="tasks" size={14} /></span>
                    <div className="grow" style={{ minWidth: 0 }}>
                      <div className="small strong truncate">{t.title}</div>
                      <div className="xs muted">{t.ownerName} · {t.ref} · submitted for review</div>
                    </div>
                    <Link to="/approvals" className="btn btn-outline btn-xs">Review</Link>
                  </div>
                ))}
                {approvals.leave.slice(0, 2).map((l) => (
                  <div className="list-row" key={l.id}>
                    <span className="stat-icon tone-violet" style={{ width: 32, height: 32, borderRadius: 9 }}><Icon name="leave" size={14} /></span>
                    <div className="grow" style={{ minWidth: 0 }}>
                      <div className="small strong truncate">{l.employeeName} · {humanise(l.type)} leave</div>
                      <div className="xs muted">{l.days} day(s) · {l.startDate} → {l.endDate}{l.requiresCeo ? ' · CEO only' : ''}</div>
                    </div>
                    <Link to="/approvals" className="btn btn-outline btn-xs">Review</Link>
                  </div>
                ))}
                {approvals.timesheets.slice(0, 1).map((ts) => (
                  <div className="list-row" key={ts.id}>
                    <span className={`stat-icon ${ts.exceptionFlag ? 'tone-red' : 'tone-cyan'}`} style={{ width: 32, height: 32, borderRadius: 9 }}><Icon name="timesheets" size={14} /></span>
                    <div className="grow" style={{ minWidth: 0 }}>
                      <div className="small strong truncate">{ts.employeeName} · timesheet {ts.weekStart}</div>
                      <div className="xs muted">{ts.totalHours}h vs {ts.scheduledHours}h · {ts.deviationPct > 0 ? '+' : ''}{ts.deviationPct}% {ts.exceptionFlag ? '(R-2 exception)' : ''}</div>
                    </div>
                    <Link to="/approvals" className="btn btn-outline btn-xs">Review</Link>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="card">
            <div className="card-head">
              <div className="card-title">Next 7 days</div>
              <Link to="/calendar" className="link-btn small">Calendar</Link>
            </div>
            <div className="card-body" style={{ paddingTop: 8 }}>
              {events.length === 0 ? <Empty icon="calendar" title="Nothing scheduled" text="Appointments, field visits and deadlines will show up here." /> : events.map((e) => (
                <div className="list-row" key={e.id}>
                  <span className={`stat-icon tone-${e.type === 'APPOINTMENT' ? 'terra' : e.type === 'FIELD_VISIT' ? 'green' : e.type === 'TASK_DEADLINE' ? 'red' : e.type === 'LEAVE' ? 'violet' : 'indigo'}`} style={{ width: 32, height: 32, borderRadius: 9 }}><Icon name={e.type === 'TASK_DEADLINE' ? 'tasks' : e.type === 'APPOINTMENT' ? 'clock' : e.type === 'LEAVE' ? 'leave' : 'calendar'} size={14} /></span>
                  <div className="grow" style={{ minWidth: 0 }}>
                    <div className="small strong truncate">{e.title}</div>
                    <div className="xs muted">{fmtDayTime(e.startsAt)}{e.location ? ` · ${e.location}` : ''}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="card">
            <div className="card-head">
              <div className="card-title">Recent notifications</div>
              <Link to="/notifications" className="link-btn small" onClick={() => refreshNotifications()}>View all</Link>
            </div>
            <div className="card-body" style={{ paddingTop: 8 }}>
              {notifications.length === 0 ? <div className="small muted">No notifications yet.</div> : notifications.map((n) => (
                <div className="list-row" key={n.id}>
                  <Avatar name={n.kind} size="sm" index={n.kind === 'escalation' ? 1 : n.kind === 'approval' ? 0 : 4} />
                  <div className="grow" style={{ minWidth: 0 }}>
                    <div className="small strong truncate">{n.title}</div>
                    <div className="xs muted truncate">{n.body}</div>
                  </div>
                  <span className="xs muted nowrap">{fmtRelative(n.createdAt)}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
