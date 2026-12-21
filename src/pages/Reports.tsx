import { useCallback, useEffect, useMemo, useState } from 'react';
import { api, errorMessage } from '../api';
import { Bars, COLORS, Donut, HBars } from '../components/Charts';
import type { ReportsSummary } from '../types';
import { Icon } from '../icons';
import { Banner, Button, Empty, Loading, PageHead, Pill, Progress, StatusPill, useToast } from '../ui';
import { fmtDateOnly, fmtDateTime, humanise } from '../format';

const STATUS_COLOR: Record<string, string> = {
  OPEN: COLORS.indigo, ASSIGNED: COLORS.cyan, IN_PROGRESS: COLORS.violet, SUBMITTED: COLORS.amber,
  APPROVED: COLORS.green, COMPLETED: COLORS.green, BLOCKED: COLORS.red, WAITING_CUSTOMER: COLORS.pink,
  WAITING_VENDOR: COLORS.pink, REJECTED: COLORS.red, CANCELLED: COLORS.gray, DRAFT: COLORS.gray,
};

const BAR_TONES = ['', 'terra', 'green', 'violet', 'amber', 'red'];

function scopeMeta(scope: string): { label: string; text: string; tone: string } {
  switch (scope) {
    case 'company':
      return { label: 'Company-wide', tone: 'indigo', text: 'You are viewing organisation-wide figures across every department.' };
    case 'department':
      return { label: 'Department', tone: 'cyan', text: 'Figures cover your department only, based on your head-of-department scope.' };
    default:
      return { label: 'Personal', tone: 'gray', text: 'Figures cover your own tasks and workload only.' };
  }
}

export default function ReportsPage() {
  const toast = useToast();
  const [data, setData] = useState<ReportsSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const res = await api.get<ReportsSummary>('/reports/summary');
      setData(res);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const refresh = () => { setLoading(true); void load().then(() => toast.push('info', 'Figures refreshed.')); };

  const statusSlices = useMemo(() => (data?.tasks.byStatus || []).map((s) => ({
    label: humanise(s.status), value: s.count, color: STATUS_COLOR[s.status] || COLORS.gray,
  })), [data]);

  const deptBars = useMemo(() => (data?.tasks.byDepartment || []).slice(0, 10).map((d, i) => ({
    label: d.name.replace(/ operations$/i, '').slice(0, 13), value: d.total, color: BAR_TONES[i % BAR_TONES.length],
  })), [data]);

  const workloadBars = useMemo(() => (data?.workload || []).map((w) => ({ label: w.name, value: w.openTasks })), [data]);

  const leaveRows = useMemo(() => [...(data?.leaveByType || [])].sort((a, b) => a.type.localeCompare(b.type) || a.status.localeCompare(b.status)), [data]);
  const leaveTotals = useMemo(() => {
    const m: Record<string, number> = {};
    for (const r of leaveRows) m[r.type] = (m[r.type] || 0) + r.requests;
    return m;
  }, [leaveRows]);

  const sc = scopeMeta(data?.scope || 'personal');

  return (
    <div>
      <PageHead
        title="Reports & Analytics"
        sub="A live view of delivery, workload, attendance, leave and field operations. Figures respect your scope and are generated from the same records as every other screen."
        actions={
          <>
            <Button variant="outline" icon="refresh" loading={loading} onClick={refresh}>Refresh</Button>
            <Button variant="outline" icon="file" onClick={() => window.print()}>Print / save as PDF</Button>
          </>
        }
      />

      {error && <div className="mb-12"><Banner tone="error">{error}</Banner></div>}

      {loading && !data ? (
        <div className="card"><Loading label="Building your report…" /></div>
      ) : !data ? (
        <div className="card"><Empty icon="reports" title="Report unavailable" text="Refresh to try loading the summary again." action={<Button variant="outline" size="sm" onClick={refresh}>Refresh</Button>} /></div>
      ) : (
        <div className="stack">
          <div className="row-wrap" style={{ gap: 8 }}>
            <Pill tone={sc.tone} dot>{sc.label} view</Pill>
            <span className="small muted">{sc.text}</span>
            <span className="grow" />
            <span className="xs muted">Generated {fmtDateTime(data.generatedAt)} · {data.year}</span>
          </div>

          <div className="grid">
            <div className="col-3">
              <div className="card stat" style={{ height: '100%' }}>
                <div className="stat-top"><span className="stat-label">Total tasks</span><span className="stat-icon tone-indigo"><Icon name="tasks" size={17} /></span></div>
                <div className="stat-value">{data.tasks.total}</div>
                <div className="stat-foot"><span>{data.tasks.open} open</span> · <span>{data.tasks.completed} completed</span></div>
              </div>
            </div>
            <div className="col-3">
              <div className="card stat" style={{ height: '100%' }}>
                <div className="stat-top"><span className="stat-label">Completion rate</span><span className="stat-icon tone-green"><Icon name="check" size={17} /></span></div>
                <div className="stat-value">{data.tasks.completionRate}%</div>
                <div className="stat-foot">Average progress <b style={{ color: 'var(--text-2)' }}>{data.tasks.avgProgress}%</b></div>
              </div>
            </div>
            <div className="col-3">
              <div className="card stat" style={{ height: '100%' }}>
                <div className="stat-top"><span className="stat-label">Overdue</span><span className={`stat-icon ${data.tasks.overdue > 0 ? 'tone-red' : 'tone-green'}`}><Icon name="alert" size={17} /></span></div>
                <div className="stat-value" style={{ color: data.tasks.overdue > 0 ? 'var(--red)' : undefined }}>{data.tasks.overdue}</div>
                <div className="stat-foot">{data.tasks.overdue > 0 ? 'Past due and not completed' : 'Nothing past due'}</div>
              </div>
            </div>
            <div className="col-3">
              <div className="card stat" style={{ height: '100%' }}>
                <div className="stat-top"><span className="stat-label">Submitted for review</span><span className="stat-icon tone-amber"><Icon name="approvals" size={17} /></span></div>
                <div className="stat-value">{data.tasks.submitted}</div>
                <div className="stat-foot">Awaiting an approver under R-3</div>
              </div>
            </div>
          </div>

          <div className="grid">
            <div className="col-5">
              <div className="card" style={{ height: '100%' }}>
                <div className="card-head">
                  <div>
                    <div className="card-title">Tasks by status</div>
                    <div className="card-sub">Distribution across the workflow</div>
                  </div>
                </div>
                <div className="card-body">
                  {statusSlices.length === 0 ? (
                    <div className="small muted" style={{ padding: '20px 0' }}>No tasks in scope yet.</div>
                  ) : (
                    <Donut slices={statusSlices} total={data.tasks.total} centerTop={data.tasks.total} centerSub="tasks" size={156} thickness={18} />
                  )}
                </div>
              </div>
            </div>
            <div className="col-7">
              <div className="card" style={{ height: '100%' }}>
                <div className="card-head">
                  <div>
                    <div className="card-title">Tasks by department</div>
                    <div className="card-sub">Total, open, overdue and completed tasks per department</div>
                  </div>
                </div>
                <div className="card-body">
                  {deptBars.length === 0 ? (
                    <div className="small muted" style={{ padding: '20px 0' }}>No departments in scope.</div>
                  ) : (
                    <Bars data={deptBars} height={150} />
                  )}
                  <div className="table-wrap mt-16">
                    <table className="table compact">
                      <thead>
                        <tr><th>Department</th><th className="right">Total</th><th className="right">Open</th><th className="right">Overdue</th><th className="right">Completed</th></tr>
                      </thead>
                      <tbody>
                        {data.tasks.byDepartment.map((d) => (
                          <tr key={d.id}>
                            <td className="cell-main">{d.name}</td>
                            <td className="right">{d.total}</td>
                            <td className="right">{d.open}</td>
                            <td className="right" style={{ color: d.overdue > 0 ? 'var(--red)' : undefined, fontWeight: d.overdue > 0 ? 650 : undefined }}>{d.overdue}</td>
                            <td className="right">{d.completed}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="grid">
            <div className="col-6">
              <div className="card" style={{ height: '100%' }}>
                <div className="card-head">
                  <div>
                    <div className="card-title">Workload — open tasks per person</div>
                    <div className="card-sub">Who is carrying the most open work right now</div>
                  </div>
                </div>
                <div className="card-body">
                  {workloadBars.length === 0 || workloadBars.every((w) => w.value === 0) ? (
                    <div className="small muted" style={{ padding: '10px 0 16px' }}>No open tasks assigned in your scope.</div>
                  ) : null}
                  {workloadBars.length > 0 && <HBars data={workloadBars} color="var(--indigo)" />}
                  <div className="divider" />
                  <div className="row-wrap" style={{ gap: 6 }}>
                    {(data.workload || []).filter((w) => w.overdue > 0).map((w) => (
                      <Pill key={w.id} tone="red" dot>{w.name} · {w.overdue} overdue</Pill>
                    ))}
                    {(data.workload || []).every((w) => w.overdue === 0) && <Pill tone="green" dot>No overdue tasks in the workload list</Pill>}
                  </div>
                </div>
              </div>
            </div>

            <div className="col-6">
              <div className="card" style={{ height: '100%' }}>
                <div className="card-head">
                  <div>
                    <div className="card-title">Leave by type &amp; status</div>
                    <div className="card-sub">Requests and days recorded in your scope</div>
                  </div>
                </div>
                <div className="card-body">
                  {leaveRows.length === 0 ? (
                    <div className="small muted" style={{ padding: '10px 0' }}>No leave requests recorded in your scope.</div>
                  ) : (
                    <div className="table-wrap">
                      <table className="table compact">
                        <thead>
                          <tr><th>Leave type</th><th>Status</th><th className="right">Requests</th><th className="right">Days</th></tr>
                        </thead>
                        <tbody>
                          {leaveRows.map((l, i) => (
                            <tr key={`${l.type}-${l.status}-${i}`}>
                              <td>
                                <span className="row" style={{ gap: 6 }}>
                                  <Pill tone={l.type === 'ANNUAL' ? 'indigo' : l.type === 'SICK' ? 'terra' : l.type === 'PARENTAL' ? 'violet' : 'gray'}>{humanise(l.type)}</Pill>
                                  {l.status === 'PENDING' || l.status === 'ESCALATED' ? <span className="xs muted">open</span> : null}
                                </span>
                              </td>
                              <td><StatusPill status={l.status} /></td>
                              <td className="right strong">{l.requests}</td>
                              <td className="right">{l.days}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                  {leaveRows.length > 0 && (
                    <div className="row-wrap mt-12" style={{ gap: 6 }}>
                      {Object.entries(leaveTotals).map(([type, n]) => (
                        <Pill key={type} tone="outline" outline>{humanise(type)}: {n} request{n === 1 ? '' : 's'}</Pill>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>

          <div className="grid">
            <div className="col-4">
              <div className="card card-pad" style={{ height: '100%' }}>
                <div className="row-between">
                  <div className="card-title">People</div>
                  <Pill tone="indigo" outline>{data.people.total} in scope</Pill>
                </div>
                <div className="kv-grid cols-3 mt-16">
                  <div><div className="caps">Active</div><div className="strong" style={{ fontSize: 20 }}>{data.people.active}</div></div>
                  <div><div className="caps">Invited</div><div className="strong" style={{ fontSize: 20 }}>{data.people.invited}</div></div>
                  <div><div className="caps">Suspended</div><div className="strong" style={{ fontSize: 20, color: data.people.suspended > 0 ? 'var(--red)' : undefined }}>{data.people.suspended}</div></div>
                </div>
                <div className="divider" />
                <div className="row-between">
                  <span className="small muted">Active staff not yet READY_FOR_WORK</span>
                  <Pill tone={data.people.notReady > 0 ? 'amber' : 'green'} dot>{data.people.notReady}</Pill>
                </div>
                <div className="progress thin mt-12"><span className={data.people.total ? 'green' : 'gray'} style={{ width: `${data.people.total ? (data.people.active / data.people.total) * 100 : 0}%` }} /></div>
                <div className="xs muted mt-8">{data.people.active} of {data.people.total} people in scope have active accounts.</div>
              </div>
            </div>
            <div className="col-4">
              <div className="card card-pad" style={{ height: '100%' }}>
                <div className="row-between">
                  <div className="card-title">Today</div>
                  <Pill tone="cyan" outline>{fmtDateOnly(data.today.date)}</Pill>
                </div>
                <div className="kv-grid cols-3 mt-16">
                  <div><div className="caps">Present</div><div className="strong" style={{ fontSize: 20 }}>{data.today.present}</div></div>
                  <div><div className="caps">Reports filed</div><div className="strong" style={{ fontSize: 20 }}>{data.today.reportsFiled}</div></div>
                  <div><div className="caps">Pending leave</div><div className="strong" style={{ fontSize: 20, color: data.today.pendingLeave > 0 ? 'var(--amber)' : undefined }}>{data.today.pendingLeave}</div></div>
                </div>
                <div className="divider" />
                <div className="small muted">
                  Attendance counts recorded check-ins for today. Reports filed counts daily reports dated today. Pending leave includes requests awaiting a decision or escalated to the CEO.
                </div>
                <div className="mt-12">
                  <Progress value={data.today.present > 0 ? (data.today.reportsFiled / data.today.present) * 100 : 0} thin color="green" />
                  <div className="xs muted mt-4">Reports filed vs people present today</div>
                </div>
              </div>
            </div>
            <div className="col-4">
              <div className="card card-pad" style={{ height: '100%' }}>
                <div className="row-between">
                  <div className="card-title">Field visits</div>
                  <Pill tone="green" outline>{data.fieldVisits.planned + data.fieldVisits.inProgress + data.fieldVisits.completed} in view</Pill>
                </div>
                <div className="kv-grid cols-3 mt-16">
                  <div><div className="caps">Planned</div><div className="strong" style={{ fontSize: 20 }}>{data.fieldVisits.planned}</div></div>
                  <div><div className="caps">In progress</div><div className="strong" style={{ fontSize: 20, color: data.fieldVisits.inProgress > 0 ? 'var(--indigo)' : undefined }}>{data.fieldVisits.inProgress}</div></div>
                  <div><div className="caps">Completed</div><div className="strong" style={{ fontSize: 20, color: 'var(--green)' }}>{data.fieldVisits.completed}</div></div>
                </div>
                <div className="divider" />
                <div className="small muted">
                  Visits appear here for the roles that run field operations. Check-in is gated by operational readiness, and completed visits freeze their evidence.
                </div>
                <div className="row-wrap mt-12" style={{ gap: 6 }}>
                  <Pill tone="indigo" dot>Planned</Pill>
                  <Pill tone="cyan" dot>In progress</Pill>
                  <Pill tone="green" dot>Completed</Pill>
                </div>
              </div>
            </div>
          </div>

          <div className="small muted">
            <Icon name="info" size={13} /> Reports are read-only. Every figure is computed live from tasks, people, attendance, daily reports, leave and field-visit records at the moment of loading.
          </div>
        </div>
      )}
    </div>
  );
}
