import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api, buildQuery, errorCode, errorMessage } from '../api';
import { useAuth } from '../auth';
import { COLORS, RuleNote } from '../components/Charts';
import type { Task, Timesheet, User } from '../types';
import { Icon } from '../icons';
import {
  Avatar, Banner, Button, Empty, Field, Input, Loading, Modal, PageHead, Pill, PillTabs, Progress,
  Select, StatusPill, Textarea, useToast,
} from '../ui';
import { addDays, fmtDateOnly, fmtDateTime, fmtHours, mondayOf, toDateInput } from '../format';

const TOLERANCE_PCT = 15;

interface Row {
  key: string;
  workDate: string;
  taskId: string;
  hours: string;
  description: string;
}

function toMinutes(hhmm: string): number {
  const [h, m] = String(hhmm || '08:00').split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

function weekDaysOf(weekStart: string): string[] {
  const start = new Date(`${weekStart}T00:00:00`);
  return Array.from({ length: 7 }, (_, i) => toDateInput(addDays(start, i)));
}

function weekdayShort(dateStr: string): string {
  return new Date(`${dateStr}T00:00:00`).toLocaleDateString('en-KE', { weekday: 'short' });
}

function dayNum(dateStr: string): string {
  return new Date(`${dateStr}T00:00:00`).toLocaleDateString('en-KE', { day: 'numeric', month: 'short' });
}

/** Scheduled hours for a week, mirroring the backend rule (work days × contracted daily hours). */
function scheduledHoursFor(user: User, weekStart: string): number {
  const daily = Math.max(0, (toMinutes(user.workEnd) - toMinutes(user.workStart)) / 60);
  let total = 0;
  for (const d of weekDaysOf(weekStart)) {
    if ((user.workDays || [1, 2, 3, 4, 5]).includes(new Date(`${d}T00:00:00`).getDay())) total += daily;
  }
  return Math.round(total * 10) / 10;
}

function deviationTone(pct: number): 'green' | 'amber' | 'terra' {
  const abs = Math.abs(pct);
  if (abs <= TOLERANCE_PCT) return 'green';
  if (abs <= 35) return 'amber';
  return 'terra';
}

export default function TimesheetsPage() {
  const { user, can } = useAuth();
  const toast = useToast();

  const [tab, setTab] = useState<'mine' | 'queue' | 'all'>('mine');
  const [weekStart, setWeekStart] = useState<string>(() => toDateInput(mondayOf()));
  const [ownSheet, setOwnSheet] = useState<Timesheet | null>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [queue, setQueue] = useState<Timesheet[]>([]);
  const [allList, setAllList] = useState<Timesheet[]>([]);
  const [queueLoading, setQueueLoading] = useState(false);
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'DRAFT' | 'SUBMITTED' | 'APPROVED' | 'REJECTED'>('ALL');
  const [tick, setTick] = useState(0);

  const [reviewModal, setReviewModal] = useState<{ sheet: Timesheet; decision: 'APPROVE' | 'REJECT' } | null>(null);
  const [note, setNote] = useState('');
  const [override, setOverride] = useState(false);
  const [modalErr, setModalErr] = useState<string | null>(null);
  const [modalBusy, setModalBusy] = useState(false);

  const keyRef = useRef(0);
  const canApprove = can('timesheets:approve');
  const weekDays = useMemo(() => weekDaysOf(weekStart), [weekStart]);
  const isCurrentWeek = weekStart === toDateInput(mondayOf());

  /* ---------- My week ---------- */
  const loadWeek = useCallback(async (wk: string) => {
    if (!user) return;
    setLoading(true);
    setError(null);
    try {
      const [tsRes, taskRes] = await Promise.all([
        api.get<{ timesheets: Timesheet[] }>(`/timesheets${buildQuery({ week: wk })}`),
        api.get<{ tasks: Task[] }>('/tasks?mine=true').catch(() => ({ tasks: [] as Task[] })),
      ]);
      const own = tsRes.timesheets.find((t) => t.employeeId === user.id) || null;
      setOwnSheet(own);
      setTasks(taskRes.tasks || []);
      if (own && own.entries.length > 0) {
        setRows(own.entries.map((e, i) => ({
          key: `s-${i}-${e.id}`, workDate: e.workDate, taskId: e.taskId || '', hours: String(e.hours), description: e.description || '',
        })));
      } else {
        const workDays = user.workDays && user.workDays.length ? user.workDays : [1, 2, 3, 4, 5];
        const base = weekDaysOf(wk).filter((d) => workDays.includes(new Date(`${d}T00:00:00`).getDay()));
        const days = base.length ? base : [wk];
        setRows(days.map((d) => ({ key: `n-${++keyRef.current}`, workDate: d, taskId: '', hours: '', description: '' })));
      }
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => { void loadWeek(weekStart); }, [weekStart, loadWeek]);

  /* ---------- Queue + all timesheets ---------- */
  const loadQueue = useCallback(async () => {
    setQueueLoading(true);
    try {
      const res = await api.get<{ timesheets: Timesheet[] }>('/timesheets?status=SUBMITTED');
      setQueue(res.timesheets || []);
    } catch (err) {
      toast.push('error', errorMessage(err));
    } finally {
      setQueueLoading(false);
    }
  }, [toast]);

  const loadAll = useCallback(async () => {
    setQueueLoading(true);
    try {
      const res = await api.get<{ timesheets: Timesheet[] }>(`/timesheets${buildQuery({ status: statusFilter === 'ALL' ? '' : statusFilter })}`);
      setAllList(res.timesheets || []);
    } catch (err) {
      toast.push('error', errorMessage(err));
    } finally {
      setQueueLoading(false);
    }
  }, [statusFilter, toast]);

  useEffect(() => { void loadQueue(); }, [loadQueue, tick]);
  useEffect(() => { if (tab === 'all') void loadAll(); }, [tab, loadAll, tick]);

  /* ---------- Derived totals ---------- */
  const locked = !!ownSheet && ['SUBMITTED', 'APPROVED'].includes(ownSheet.status);
  const editable = !locked;
  const loggedTotal = rows.reduce((sum, r) => sum + (Number(r.hours) > 0 ? Number(r.hours) : 0), 0);
  const scheduledTotal = ownSheet?.scheduledHours ?? (user ? scheduledHoursFor(user, weekStart) : 0);
  const deviationPct = scheduledTotal > 0 ? Math.round(((loggedTotal - scheduledTotal) / scheduledTotal) * 1000) / 10 : 0;
  const outsideTolerance = Math.abs(deviationPct) > TOLERANCE_PCT;
  const dayTotals = useMemo(() => {
    const map: Record<string, number> = {};
    for (const r of rows) { const h = Number(r.hours); if (Number.isFinite(h) && h > 0) map[r.workDate] = (map[r.workDate] || 0) + h; }
    return map;
  }, [rows]);

  const shiftWeek = (delta: number) => {
    const d = new Date(`${weekStart}T00:00:00`);
    setWeekStart(toDateInput(addDays(d, delta * 7)));
  };

  const updateRow = (key: string, patch: Partial<Row>) => setRows((prev) => prev.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  const addRow = () => {
    const used = new Set(rows.map((r) => r.workDate));
    const nextDay = weekDays.find((d) => !used.has(d)) || weekStart;
    setRows((prev) => [...prev, { key: `n-${++keyRef.current}`, workDate: nextDay, taskId: '', hours: '', description: '' }]);
  };
  const removeRow = (key: string) => setRows((prev) => prev.filter((r) => r.key !== key));

  const trimmed = () => rows.map((r) => ({ ...r, description: r.description.trim() }));

  const validateRows = (): { workDate: string; taskId?: string; hours: number; description?: string }[] | null => {
    const entries: { workDate: string; taskId?: string; hours: number; description?: string }[] = [];
    for (const r of trimmed()) {
      if (r.hours === '' || r.hours === undefined) continue;
      const h = Number(r.hours);
      if (!Number.isFinite(h) || h <= 0 || h > 24) {
        toast.push('error', 'Each filled row needs hours between 0 and 24.');
        return null;
      }
      entries.push({ workDate: r.workDate, taskId: r.taskId || undefined, hours: h, description: r.description || undefined });
    }
    if (entries.length === 0) {
      toast.push('error', 'Add at least one row with hours logged before saving.');
      return null;
    }
    return entries;
  };

  const saveDraft = async (): Promise<Timesheet | null> => {
    const entries = validateRows();
    if (!entries) return null;
    setSaving(true);
    try {
      const res = await api.post<{ timesheet: Timesheet }>('/timesheets', { weekStart, entries });
      setOwnSheet(res.timesheet);
      setRows((prev) => {
        const next: Row[] = [];
        res.timesheet.entries.forEach((e, i) => {
          const existing = prev.find((p) => p.workDate === e.workDate && p.hours === String(e.hours) && (p.taskId || undefined) === (e.taskId || undefined));
          next.push({
            key: existing?.key || `s-${i}-${e.id}`, workDate: e.workDate, taskId: e.taskId || '', hours: String(e.hours), description: e.description || '',
          });
        });
        return next;
      });
      toast.push('success', `Draft saved — ${fmtHours(res.timesheet.totalHours)} logged against ${fmtHours(res.timesheet.scheduledHours)} scheduled.`);
      return res.timesheet;
    } catch (err) {
      if (errorCode(err) === 'TIMESHEET_LOCKED') {
        toast.push('error', 'This week has already been submitted and can no longer be edited here.');
        await loadWeek(weekStart);
      } else {
        toast.push('error', errorMessage(err));
      }
      return null;
    } finally {
      setSaving(false);
    }
  };

  const submit = async () => {
    if (submitting) return;
    setSubmitting(true);
    try {
      const saved = await saveDraft();
      if (!saved) return;
      const res = await api.post<{ timesheet: Timesheet }>(`/timesheets/${saved.id}/submit`, {});
      setOwnSheet(res.timesheet);
      setTick((t) => t + 1);
      toast.push('success', res.timesheet.exceptionFlag
        ? 'Timesheet submitted. It is outside the ±15% tolerance, so your approver must approve it as a documented R-2 exception.'
        : 'Timesheet submitted for approval.');
    } catch (err) {
      toast.push('error', errorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  /* ---------- Review ---------- */
  const openReview = (sheet: Timesheet, decision: 'APPROVE' | 'REJECT') => {
    setReviewModal({ sheet, decision });
    setNote('');
    setOverride(false);
    setModalErr(null);
  };

  const submitReview = async () => {
    if (!reviewModal || modalBusy) return;
    const { sheet, decision } = reviewModal;
    const exception = decision === 'APPROVE' && (sheet.exceptionFlag || Math.abs(sheet.deviationPct) > TOLERANCE_PCT);
    if (decision === 'APPROVE' && (exception || override) && !note.trim()) {
      setModalErr('Rule R-2: approving outside the ±15% tolerance needs a short written reason. It will be recorded in the audit trail as an exception.');
      return;
    }
    setModalBusy(true);
    setModalErr(null);
    try {
      const res = await api.post<{ timesheet: Timesheet }>(`/timesheets/${sheet.id}/review`, {
        decision,
        note: note.trim() || undefined,
        override: decision === 'APPROVE' && (exception || override) ? true : undefined,
      });
      toast.push('success', decision === 'APPROVE'
        ? (res.timesheet.exceptionFlag || exception ? 'Timesheet approved as an R-2 exception. The reason was written to the audit trail.' : 'Timesheet approved.')
        : 'Timesheet returned to the employee with your note.');
      setReviewModal(null);
      setTick((t) => t + 1);
    } catch (err) {
      if (errorCode(err) === 'R2_EXCEPTION') {
        setOverride(true);
        setModalErr(`${errorMessage(err)} Add a reason and confirm again as an exception.`);
      } else {
        setModalErr(errorMessage(err));
      }
    } finally {
      setModalBusy(false);
    }
  };

  /* ---------- Render helpers ---------- */
  const modalException = !!reviewModal && (reviewModal.sheet.exceptionFlag || Math.abs(reviewModal.sheet.deviationPct) > TOLERANCE_PCT);

  const renderSheetList = (list: Timesheet[], mode: 'queue' | 'all') => {
    if (queueLoading && list.length === 0) return <div className="card"><Loading label="Loading timesheets…" /></div>;
    if (list.length === 0) {
      return (
        <div className="card">
          <Empty
            icon="timesheets"
            title={mode === 'queue' ? 'Nothing awaiting approval' : 'No timesheets for this filter'}
            text={mode === 'queue'
              ? 'When an employee submits a weekly timesheet it lands here for an approver in their reporting line.'
              : 'Try another status filter, or pick another week in My week to view your own drafts.'}
          />
        </div>
      );
    }
    return (
      <div className="card" style={{ padding: '4px 18px' }}>
        {list.map((t) => {
          const own = t.employeeId === user?.id;
          const actionable = canApprove && !own && t.status === 'SUBMITTED';
          const exc = t.exceptionFlag || Math.abs(t.deviationPct) > TOLERANCE_PCT;
          return (
            <div className="list-row" key={t.id} style={{ flexWrap: 'wrap' }}>
              <Avatar name={t.employeeName || '?'} />
              <div className="grow" style={{ minWidth: 180 }}>
                <div className="row-wrap" style={{ gap: 6 }}>
                  <span className="strong small">{t.employeeName || 'Employee'}</span>
                  {own && <Pill tone="gray">You</Pill>}
                  <StatusPill status={t.status} />
                  {t.status === 'SUBMITTED' && exc && <Pill tone="terra" dot title="Outside the ±15% tolerance (R-2)">R-2 exception</Pill>}
                </div>
                <div className="small muted mt-4">
                  Week of {fmtDateOnly(t.weekStart)} – {fmtDateOnly(t.weekEnd)} · {fmtHours(t.totalHours)} logged / {fmtHours(t.scheduledHours)} scheduled
                  <span className="nowrap"> · deviation {t.deviationPct > 0 ? '+' : ''}{t.deviationPct.toFixed(1)}%</span>
                </div>
                {t.decisionNote && <div className="xs muted mt-4">Note: {t.decisionNote}</div>}
                {t.approvedByName && t.approvedAt && (
                  <div className="xs muted mt-4">Decided by {t.approvedByName} · {fmtDateTime(t.approvedAt)}</div>
                )}
              </div>
              <div className="row" style={{ gap: 6, flex: 'none', flexWrap: 'wrap' }}>
                {actionable ? (
                  <>
                    <Button size="sm" variant="success-soft" icon="check" onClick={() => openReview(t, 'APPROVE')}>Approve</Button>
                    <Button size="sm" variant="danger-soft" icon="x" onClick={() => openReview(t, 'REJECT')}>Return</Button>
                  </>
                ) : t.status === 'SUBMITTED' && own ? (
                  <Pill tone="amber" dot>Awaiting approver</Pill>
                ) : t.status === 'SUBMITTED' && !canApprove ? (
                  <Pill tone="amber" dot>Awaiting approval</Pill>
                ) : null}
              </div>
            </div>
          );
        })}
      </div>
    );
  };

  return (
    <div>
      <PageHead
        title="Timesheets"
        sub="Log your week against tasks and submit it for approval. Approvers see every submission outside the ±15% tolerance as an R-2 exception that must be decided by a named human with a written reason."
        actions={
          <PillTabs
            value={tab}
            onChange={setTab}
            tabs={[
              { id: 'mine', label: 'My week' },
              { id: 'queue', label: 'Pending approval', count: queue.length },
              { id: 'all', label: 'All timesheets' },
            ]}
          />
        }
      />

      {error && <div className="mb-12"><Banner tone="error">{error}</Banner></div>}

      {tab === 'mine' && (
        <div className="stack">
          <div className="grid">
            <div className="col-8 stack">
              <div className="card ts-card">
                <div className="ts-head">
                  <div className="grow" style={{ minWidth: 200 }}>
                    <div className="row-wrap" style={{ gap: 8 }}>
                      <span className="card-title">Week of {fmtDateOnly(weekStart)} – {fmtDateOnly(weekDays[6])}</span>
                      {ownSheet ? <StatusPill status={ownSheet.status} /> : <Pill tone="gray" dot>Not started</Pill>}
                      {isCurrentWeek && <Pill tone="indigo">This week</Pill>}
                    </div>
                    <div className="card-sub">
                      {user?.workStart}–{user?.workEnd} on your working days · schedule {fmtHours(scheduledTotal)} in this week
                    </div>
                  </div>
                  <div className="row" style={{ gap: 6 }}>
                    <Button variant="outline" size="sm" onClick={() => shiftWeek(-1)} aria-label="Previous week"><Icon name="chevronLeft" size={15} /></Button>
                    <Button variant="outline" size="sm" disabled={isCurrentWeek} onClick={() => setWeekStart(toDateInput(mondayOf()))}>This week</Button>
                    <Button variant="outline" size="sm" onClick={() => shiftWeek(1)} aria-label="Next week"><Icon name="chevronRight" size={15} /></Button>
                  </div>
                </div>

                {loading ? (
                  <Loading label="Loading your week…" />
                ) : (
                  <>
                    <div style={{ padding: '0 16px 14px' }}>
                      <div className="week-strip">
                        {weekDays.map((d) => {
                          const isWork = (user?.workDays || [1, 2, 3, 4, 5]).includes(new Date(`${d}T00:00:00`).getDay());
                          return (
                            <span key={d} className="day-pill" style={dayTotals[d] ? { borderColor: 'var(--indigo)', background: 'var(--indigo-soft)' } : undefined} title={fmtDateOnly(d)}>
                              <b>{dayTotals[d] ? fmtHours(dayTotals[d]) : isWork ? '—' : 'off'}</b>
                              {weekdayShort(d)} {dayNum(d)}
                            </span>
                          );
                        })}
                      </div>
                    </div>

                    {locked ? (
                      <>
                        <div className="ts-entries">
                          {ownSheet && ownSheet.entries.length > 0 ? (
                            <div className="table-wrap" style={{ marginTop: 8 }}>
                              <table className="table compact">
                                <thead>
                                  <tr><th>Date</th><th>Task</th><th className="right">Hours</th><th>Description</th></tr>
                                </thead>
                                <tbody>
                                  {ownSheet.entries.map((e) => (
                                    <tr key={e.id}>
                                      <td className="nowrap">{weekdayShort(e.workDate)} {fmtDateOnly(e.workDate)}</td>
                                      <td>{e.taskRef ? <><span className="mono small">{e.taskRef}</span> {e.taskTitle}</> : <span className="muted">General</span>}</td>
                                      <td className="right strong">{fmtHours(e.hours)}</td>
                                      <td>{e.description || <span className="muted">—</span>}</td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          ) : (
                            <div className="small muted" style={{ padding: '10px 0' }}>This timesheet has no entry lines recorded.</div>
                          )}
                        </div>
                        {ownSheet?.status === 'SUBMITTED' && (
                          <div style={{ padding: '0 16px 16px' }}>
                            <Banner tone={ownSheet.exceptionFlag ? 'warn' : 'info'}>
                              {ownSheet.exceptionFlag
                                ? `Submitted ${fmtDateTime(ownSheet.submittedAt)}. Logged hours deviate ${ownSheet.deviationPct.toFixed(1)}% from the ${fmtHours(ownSheet.scheduledHours)} schedule, so it is held as an R-2 exception until an approver records a reason.`
                                : `Submitted ${fmtDateTime(ownSheet.submittedAt)} and waiting for an approver. It is locked while under review.`}
                            </Banner>
                          </div>
                        )}
                        {ownSheet?.status === 'APPROVED' && (
                          <div style={{ padding: '0 16px 16px' }}>
                            <Banner tone="success">
                              Approved by {ownSheet.approvedByName || 'your approver'} on {fmtDateTime(ownSheet.approvedAt)}.
                              {ownSheet.decisionNote ? ` Note: ${ownSheet.decisionNote}` : ''}
                            </Banner>
                          </div>
                        )}
                      </>
                    ) : (
                      <>
                        {ownSheet?.status === 'REJECTED' && ownSheet.decisionNote && (
                          <div style={{ padding: '0 16px 14px' }}>
                            <Banner tone="warn"><b>Returned for correction:</b> {ownSheet.decisionNote}</Banner>
                          </div>
                        )}
                        <div className="ts-entries">
                          <div className="entry-row" style={{ padding: '6px 0 2px' }}>
                            <span className="caps">Date</span>
                            <span className="caps">Task (optional)</span>
                            <span className="caps">Hours</span>
                            <span className="caps">What did you work on?</span>
                            <span />
                          </div>
                          {rows.map((r) => (
                            <div className="entry-row" key={r.key} style={{ marginBottom: 8 }}>
                              <Select className="sm" value={r.workDate} onChange={(e) => updateRow(r.key, { workDate: e.target.value })} aria-label="Work date">
                                {weekDays.map((d) => (
                                  <option key={d} value={d}>{weekdayShort(d)} {dayNum(d)}</option>
                                ))}
                              </Select>
                              <Select className="sm" value={r.taskId} onChange={(e) => updateRow(r.key, { taskId: e.target.value })} aria-label="Task">
                                <option value="">General / no specific task</option>
                                {tasks.map((t) => <option key={t.id} value={t.id}>{t.ref} — {t.title}</option>)}
                              </Select>
                              <Input
                                className="sm" type="number" min={0} max={24} step={0.25} inputMode="decimal" placeholder="0"
                                value={r.hours} onChange={(e) => updateRow(r.key, { hours: e.target.value })} aria-label="Hours"
                              />
                              <Input
                                className="sm" placeholder="Brief description of the work"
                                value={r.description} onChange={(e) => updateRow(r.key, { description: e.target.value })} aria-label="Description"
                              />
                              <button className="icon-btn" style={{ width: 34, height: 34 }} onClick={() => removeRow(r.key)} aria-label="Remove row" title="Remove row" disabled={rows.length <= 1}>
                                <Icon name="trash" size={15} />
                              </button>
                            </div>
                          ))}
                          <div className="row-between" style={{ padding: '6px 0 14px', flexWrap: 'wrap', gap: 8 }}>
                            <Button variant="ghost" size="sm" icon="plus" onClick={addRow}>Add row</Button>
                            <span className="small muted">Rows with empty hours are ignored when saving.</span>
                          </div>
                        </div>
                      </>
                    )}
                  </>
                )}
              </div>

              {editable && !loading && (
                <div className="card card-pad">
                  <div className="row-between" style={{ flexWrap: 'wrap', gap: 10 }}>
                    <div>
                      <div className="small strong">Logged {fmtHours(loggedTotal)} of {fmtHours(scheduledTotal)} scheduled</div>
                      <div className="xs muted mt-4">
                        {outsideTolerance
                          ? `Deviation ${deviationPct > 0 ? '+' : ''}${deviationPct.toFixed(1)}% — outside tolerance. You can still submit; your approver will decide it as an R-2 exception.`
                          : `Deviation ${deviationPct > 0 ? '+' : ''}${deviationPct.toFixed(1)}% — within the ±${TOLERANCE_PCT}% tolerance.`}
                      </div>
                    </div>
                    <div className="row" style={{ gap: 8 }}>
                      <Button variant="outline" icon="file" loading={saving && !submitting} disabled={submitting} onClick={() => void saveDraft()}>Save draft</Button>
                      <Button variant="primary" icon="send" loading={submitting} onClick={() => void submit()}>Save &amp; submit</Button>
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="col-4 stack">
              <div className="card card-pad">
                <div className="row-between">
                  <div>
                    <div className="card-title">This week</div>
                    <div className="card-sub">Your logged time against schedule</div>
                  </div>
                  <Pill tone={outsideTolerance ? 'terra' : 'green'} dot>{outsideTolerance ? 'Exception' : 'Within tolerance'}</Pill>
                </div>
                <div className="row mt-16" style={{ gap: 16, alignItems: 'center' }}>
                  <div style={{ position: 'relative', width: 86, height: 86, flex: 'none' }}>
                    <svg width={86} height={86} viewBox="0 0 86 86" style={{ transform: 'rotate(-90deg)' }}>
                      <circle cx={43} cy={43} r={36} fill="none" stroke="var(--surface-3)" strokeWidth={9} />
                      <circle
                        cx={43} cy={43} r={36} fill="none" stroke={outsideTolerance ? COLORS.terra : COLORS.indigo} strokeWidth={9} strokeLinecap="round"
                        strokeDasharray={`${Math.min(100, scheduledTotal > 0 ? (loggedTotal / scheduledTotal) * 100 : (loggedTotal > 0 ? 100 : 0)) / 100 * 2 * Math.PI * 36} ${2 * Math.PI * 36}`}
                      />
                    </svg>
                    <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', textAlign: 'center', lineHeight: 1.1 }}>
                      <div>
                        <div className="strong" style={{ fontSize: 17 }}>{fmtHours(loggedTotal)}</div>
                        <div className="xs muted">of {fmtHours(scheduledTotal)}</div>
                      </div>
                    </div>
                  </div>
                  <div className="grow">
                    <div className="kv-grid">
                      <div><div className="caps">Logged</div><div className="strong">{fmtHours(loggedTotal)}</div></div>
                      <div><div className="caps">Scheduled</div><div className="strong">{fmtHours(scheduledTotal)}</div></div>
                      <div><div className="caps">Deviation</div><div className="strong" style={{ color: outsideTolerance ? 'var(--terra)' : 'var(--green)' }}>{deviationPct > 0 ? '+' : ''}{deviationPct.toFixed(1)}%</div></div>
                      <div><div className="caps">Tolerance</div><div className="strong">±{TOLERANCE_PCT}%</div></div>
                    </div>
                  </div>
                </div>
                <div className="mt-16"><Progress value={scheduledTotal > 0 ? (loggedTotal / scheduledTotal) * 100 : 0} color={outsideTolerance ? 'terra' : ''} /></div>
              </div>

              <RuleNote code="R-2" title="Timesheet tolerance is ±15%." tone="indigo" icon="shield">
                A week outside ±15% of the contracted schedule is flagged and cannot be approved without an explicit exception decision and a written reason from a named approver. The rules-based agent never overrides this exception.
              </RuleNote>

              <div className="card card-pad">
                <div className="card-title">Timesheet checklist</div>
                <div className="check-list mt-12">
                  {[
                    { ok: rows.some((r) => Number(r.hours) > 0), text: 'At least one row has hours logged' },
                    { ok: rows.every((r) => r.hours === '' || (Number(r.hours) > 0 && Number(r.hours) <= 24)), text: 'Every filled row is between 0 and 24 hours' },
                    { ok: Math.abs(deviationPct) <= TOLERANCE_PCT, text: `Week is within ±${TOLERANCE_PCT}% of the ${fmtHours(scheduledTotal)} schedule` },
                  ].map((c) => (
                    <div key={c.text} className={`check-row${c.ok ? '' : ' bad'}`}>
                      <span className={`ck ${c.ok ? 'ok' : 'bad'}`}><Icon name={c.ok ? 'check' : 'x'} size={12} /></span>
                      <span>{c.text}</span>
                    </div>
                  ))}
                </div>
                <div className="small muted mt-12">
                  Saving creates or replaces a draft for this week. Once submitted it locks until your approver approves or returns it.
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {tab === 'queue' && (
        <div className="stack">
          {!canApprove && (
            <Banner tone="info">
              You do not hold the timesheet approval permission, so this list is read-only. Approvers in the reporting line (supervisors, heads of department, HR, operations and the CEO) can decide submissions here.
            </Banner>
          )}
          {renderSheetList(queue, 'queue')}
        </div>
      )}

      {tab === 'all' && (
        <div className="stack">
          <div className="filter-bar" style={{ marginBottom: 0 }}>
            <PillTabs
              value={statusFilter}
              onChange={setStatusFilter}
              tabs={[
                { id: 'ALL', label: 'All' },
                { id: 'DRAFT', label: 'Draft' },
                { id: 'SUBMITTED', label: 'Submitted' },
                { id: 'APPROVED', label: 'Approved' },
                { id: 'REJECTED', label: 'Returned' },
              ]}
            />
            <span className="grow" />
            <span className="small muted">Showing timesheets in your scope · {allList.length} record(s)</span>
          </div>
          {renderSheetList(allList, 'all')}
        </div>
      )}

      {/* ---------- Review modal ---------- */}
      <Modal
        open={!!reviewModal}
        onClose={() => { if (!modalBusy) setReviewModal(null); }}
        title={reviewModal?.decision === 'APPROVE' ? 'Approve timesheet' : 'Return timesheet'}
        sub={reviewModal ? `${reviewModal.sheet.employeeName || 'Employee'} · week of ${fmtDateOnly(reviewModal.sheet.weekStart)}` : undefined}
        footer={
          reviewModal && (
            <>
              <Button variant="ghost" disabled={modalBusy} onClick={() => setReviewModal(null)}>Cancel</Button>
              <Button
                variant={reviewModal.decision === 'APPROVE' ? 'success' : 'danger'}
                icon={reviewModal.decision === 'APPROVE' ? 'check' : 'x'}
                loading={modalBusy}
                onClick={() => void submitReview()}
              >
                {reviewModal.decision === 'APPROVE'
                  ? (modalException || override ? 'Approve as R-2 exception' : 'Approve timesheet')
                  : 'Return for correction'}
              </Button>
            </>
          )
        }
      >
        {reviewModal && (
          <div className="col gap-12">
            <div className="kv-grid">
              <div><div className="caps">Logged</div><div className="strong">{fmtHours(reviewModal.sheet.totalHours)}</div></div>
              <div><div className="caps">Scheduled</div><div className="strong">{fmtHours(reviewModal.sheet.scheduledHours)}</div></div>
              <div><div className="caps">Deviation</div><div className="strong" style={{ color: modalException ? 'var(--terra)' : 'var(--green)' }}>{reviewModal.sheet.deviationPct > 0 ? '+' : ''}{reviewModal.sheet.deviationPct.toFixed(1)}%</div></div>
              <div><div className="caps">Tolerance</div><div className="strong">±{TOLERANCE_PCT}%</div></div>
            </div>

            {modalException && reviewModal.decision === 'APPROVE' && (
              <Banner tone="warn">
                <b>Rule R-2 exception.</b> Logged hours deviate {Math.abs(reviewModal.sheet.deviationPct).toFixed(1)}% from the schedule, outside the ±{TOLERANCE_PCT}% tolerance. Write a short reason below; the exception and your reason are recorded in the append-only audit trail.
              </Banner>
            )}
            {reviewModal.decision === 'APPROVE' && !modalException && (
              <Banner tone="info">Hours are within tolerance. Approval releases the timesheet as final for this week.</Banner>
            )}
            {reviewModal.decision === 'REJECT' && (
              <Banner tone="info">Returning unlocks the week so the employee can correct their entries and resubmit. Add a note explaining what needs fixing.</Banner>
            )}

            <Field
              label={reviewModal.decision === 'APPROVE' && (modalException || override) ? 'Exception reason' : 'Note (optional)'}
              required={reviewModal.decision === 'APPROVE' && (modalException || override)}
              error={modalErr}
              hint={reviewModal.decision === 'APPROVE' && (modalException || override) ? 'e.g. Approved site inspection ran 6 extra hours; cover verified by supervisor.' : 'Shared with the employee in their notifications.'}
            >
              <Textarea
                rows={3}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder={reviewModal.decision === 'APPROVE' && (modalException || override) ? 'Explain why the extra or missing hours are justified…' : 'Add context for the employee…'}
              />
            </Field>
            {modalErr && (modalException || override) && note.trim() === '' && (
              <div className="xs muted">Reason is mandatory to approve outside tolerance.</div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
