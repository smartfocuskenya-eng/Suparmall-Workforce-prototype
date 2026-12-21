import { useCallback, useEffect, useState } from 'react';
import { api, errorCode, errorMessage } from '../api';
import { useAuth } from '../auth';
import type { ApprovalsResponse, LeaveRequest, Task } from '../types';
import {
  Avatar, Banner, Button, Empty, Field, Loading, Modal, PageHead, Pill, StatusPill, Tabs, Textarea, useToast,
} from '../ui';
import { fmtDateOnly, fmtDateTime, fmtHours, fmtKes, fmtRelative, humanise } from '../format';

type QueueTimesheet = ApprovalsResponse['timesheets'][number];
type QueueFinance = ApprovalsResponse['finance'][number];
type TabKey = 'taskReviews' | 'leave' | 'timesheets' | 'finance';

type DecisionState =
  | { kind: 'task'; item: Task; decision: 'APPROVED' | 'REWORK' }
  | { kind: 'leave'; item: LeaveRequest; decision: 'APPROVE' | 'REJECT' }
  | { kind: 'timesheet'; item: QueueTimesheet; decision: 'APPROVE' | 'REJECT' }
  | { kind: 'finance'; item: QueueFinance; decision: 'APPROVE' | 'REJECT' };

const TOLERANCE_PCT = 15;

function typeTone(type: string): string {
  switch (type) {
    case 'ANNUAL': return 'indigo';
    case 'SICK': return 'terra';
    case 'PARENTAL': return 'violet';
    default: return 'gray';
  }
}

function financeTypeLabel(t: string): string {
  switch (t) {
    case 'REFUND': return 'Customer refund';
    case 'PAYOUT': return 'Vendor payout';
    default: return humanise(t);
  }
}

function sheetIsException(t: QueueTimesheet): boolean {
  return t.exceptionFlag || Math.abs(t.deviationPct) > TOLERANCE_PCT;
}

export default function ApprovalsPage() {
  const { can } = useAuth();
  const toast = useToast();

  const [data, setData] = useState<ApprovalsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<TabKey>('taskReviews');
  const [tick, setTick] = useState(0);

  const [decision, setDecision] = useState<DecisionState | null>(null);
  const [note, setNote] = useState('');
  const [override, setOverride] = useState(false);
  const [modalErr, setModalErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    try {
      const res = await api.get<ApprovalsResponse>('/approvals');
      setData(res);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load, tick]);

  // If the current tab has no items but another does, land on the first non-empty tab.
  useEffect(() => {
    if (!data) return;
    const c = data.counts;
    const empty = c[tab] === 0;
    if (empty && c.total > 0) {
      const first = (['taskReviews', 'leave', 'timesheets', 'finance'] as TabKey[]).find((k) => c[k] > 0);
      if (first) setTab(first);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data]);

  const openDecision = (state: DecisionState) => {
    setDecision(state);
    setNote('');
    setOverride(false);
    setModalErr(null);
  };

  const submitDecision = async () => {
    if (!decision || busy) return;
    setModalErr(null);
    const text = note.trim();

    if (decision.kind === 'task' && decision.decision === 'REWORK' && !text) {
      setModalErr('Explain what needs reworking so the owner knows what to fix before resubmitting.');
      return;
    }
    if (decision.kind === 'timesheet' && decision.decision === 'APPROVE') {
      const exc = sheetIsException(decision.item) || override;
      if (exc && !text) {
        setModalErr('Rule R-2: approving outside the ±15% tolerance needs a written reason. It will be recorded in the audit trail as an exception.');
        return;
      }
    }

    setBusy(true);
    try {
      if (decision.kind === 'task') {
        await api.post(`/tasks/${decision.item.id}/review`, { decision: decision.decision, comment: text || undefined });
        toast.push('success', decision.decision === 'APPROVED'
          ? `Task ${decision.item.ref} approved.`
          : `Task ${decision.item.ref} returned to ${decision.item.ownerName || 'the owner'} for rework.`);
      } else if (decision.kind === 'leave') {
        await api.post(`/leave/${decision.item.id}/review`, { decision: decision.decision, note: text || undefined });
        toast.push('success', decision.decision === 'APPROVE'
          ? `Leave approved for ${decision.item.employeeName || 'the employee'}.`
          : `Leave request from ${decision.item.employeeName || 'the employee'} rejected.`);
      } else if (decision.kind === 'timesheet') {
        const exc = sheetIsException(decision.item) || override;
        await api.post(`/timesheets/${decision.item.id}/review`, {
          decision: decision.decision, note: text || undefined,
          override: decision.decision === 'APPROVE' && exc ? true : undefined,
        });
        toast.push('success', decision.decision === 'APPROVE'
          ? (exc ? 'Timesheet approved as an R-2 exception with your reason recorded.' : 'Timesheet approved.')
          : 'Timesheet returned to the employee for correction.');
      } else {
        await api.post(`/admin/finance-requests/${decision.item.id}/decide`, { decision: decision.decision, note: text || undefined });
        toast.push('success', decision.decision === 'APPROVE'
          ? `${decision.item.ref} approved for ${fmtKes(decision.item.amountKes)}.`
          : `${decision.item.ref} rejected.`);
      }
      setDecision(null);
      setTick((t) => t + 1);
    } catch (err) {
      if (errorCode(err) === 'R2_EXCEPTION') {
        setOverride(true);
        setModalErr(`${errorMessage(err)} Add a reason and confirm again as an exception.`);
      } else {
        setModalErr(errorMessage(err));
      }
      // A conflict or already-decided error means our snapshot is stale: refresh behind the modal.
      if (errorCode(err) === 'ALREADY_DECIDED' || errorCode(err) === 'INVALID_STATE') setTick((t) => t + 1);
    } finally {
      setBusy(false);
    }
  };

  const caps = data?.capabilities;
  const counts = data?.counts || { taskReviews: 0, leave: 0, timesheets: 0, finance: 0, total: 0 };

  /* ---------- Modal copy ---------- */
  let modalTitle = 'Record decision';
  let modalSub: string | undefined;
  let confirmLabel = 'Confirm';
  let confirmVariant: 'success' | 'danger' | 'terra' = 'success';
  let confirmIcon = 'check';
  if (decision) {
    if (decision.kind === 'task') {
      modalTitle = decision.decision === 'APPROVED' ? 'Approve task' : 'Return task for rework';
      modalSub = `${decision.item.ref} — ${decision.item.title}`;
      confirmLabel = decision.decision === 'APPROVED' ? 'Approve task' : 'Request rework';
      confirmVariant = decision.decision === 'APPROVED' ? 'success' : 'terra';
      confirmIcon = decision.decision === 'APPROVED' ? 'check' : 'refresh';
    } else if (decision.kind === 'leave') {
      modalTitle = decision.decision === 'APPROVE' ? 'Approve leave' : 'Reject leave request';
      modalSub = `${decision.item.employeeName || 'Employee'} · ${fmtDateOnly(decision.item.startDate)} – ${fmtDateOnly(decision.item.endDate)} · ${decision.item.days} day(s)`;
      confirmLabel = decision.decision === 'APPROVE' ? 'Approve leave' : 'Reject request';
      confirmVariant = decision.decision === 'APPROVE' ? 'success' : 'danger';
      confirmIcon = decision.decision === 'APPROVE' ? 'check' : 'x';
    } else if (decision.kind === 'timesheet') {
      modalTitle = decision.decision === 'APPROVE' ? 'Approve timesheet' : 'Return timesheet';
      modalSub = `${decision.item.employeeName || 'Employee'} · week of ${fmtDateOnly(decision.item.weekStart)}`;
      confirmLabel = decision.decision === 'APPROVE'
        ? (sheetIsException(decision.item) || override ? 'Approve as R-2 exception' : 'Approve timesheet')
        : 'Return for correction';
      confirmVariant = decision.decision === 'APPROVE' ? 'success' : 'danger';
      confirmIcon = decision.decision === 'APPROVE' ? 'check' : 'x';
    } else {
      modalTitle = decision.decision === 'APPROVE' ? 'Approve finance request' : 'Reject finance request';
      modalSub = `${decision.item.ref} — ${financeTypeLabel(decision.item.type)} · ${fmtKes(decision.item.amountKes)}`;
      confirmLabel = decision.decision === 'APPROVE' ? 'Approve request' : 'Reject request';
      confirmVariant = decision.decision === 'APPROVE' ? 'success' : 'danger';
      confirmIcon = decision.decision === 'APPROVE' ? 'check' : 'x';
    }
  }

  return (
    <div>
      <PageHead
        title="Approvals"
        sub="One queue for every human decision: task reviews, leave, timesheets and finance requests. Each section shows only records your permissions and reporting scope allow you to decide."
        actions={<Button variant="outline" icon="refresh" onClick={() => { setLoading(true); setTick((t) => t + 1); }}>Refresh</Button>}
      />

      {error && <div className="mb-12"><Banner tone="error">{error}</Banner></div>}

      {data && data.nudges.length > 0 && (
        <div className="col gap-8 mb-16">
          {data.nudges.map((n, i) => (
            <Banner key={i} tone={n.level === 'warn' ? 'warn' : 'info'} icon="alert">{n.text}</Banner>
          ))}
        </div>
      )}

      <div className="mb-16">
        <Tabs
          value={tab}
          onChange={setTab}
          tabs={[
            { id: 'taskReviews', label: 'Task reviews', count: counts.taskReviews, icon: 'tasks' },
            { id: 'leave', label: 'Leave requests', count: counts.leave, icon: 'leave' },
            { id: 'timesheets', label: 'Timesheets', count: counts.timesheets, icon: 'timesheets' },
            { id: 'finance', label: 'Finance requests', count: counts.finance, icon: 'briefcase' },
          ]}
        />
      </div>

      {loading && !data ? (
        <div className="card"><Loading label="Loading your approval queue…" /></div>
      ) : !data ? (
        <div className="card"><Empty icon="approvals" title="Approval queue unavailable" text="Refresh to try loading your approval queue again." action={<Button variant="outline" size="sm" onClick={() => { setLoading(true); setTick((t) => t + 1); }}>Retry</Button>} /></div>
      ) : (
        <div className="stack">
          {/* ---------------- Task reviews ---------------- */}
          {tab === 'taskReviews' && (
            <>
              {!caps?.canReviewTasks && (
                <Banner tone="info">Your role does not include the task review permission (tasks:review), so this section is read-only. Supervisors, heads of department, operations, HR and the CEO review completed work.</Banner>
              )}
              {data.taskReviews.length === 0 ? (
                <div className="card"><Empty icon="tasks" title="No tasks awaiting review" text="When an owner marks a task as submitted for review, it appears here for a reviewer who is not the submitter (rule R-3)." /></div>
              ) : (
                <div className="card" style={{ padding: '4px 18px' }}>
                  {data.taskReviews.map((t) => (
                    <div className="list-row" key={t.id} style={{ alignItems: 'flex-start', flexWrap: 'wrap' }}>
                      <Avatar name={t.ownerName || '?'} size="sm" />
                      <div className="grow" style={{ minWidth: 230 }}>
                        <div className="row-wrap" style={{ gap: 6 }}>
                          <span className="mono small">{t.ref}</span>
                          <span className="strong small">{t.title}</span>
                          <StatusPill status={t.status} />
                          <Pill tone={t.priority === 'URGENT' || t.priority === 'CRITICAL' ? 'red' : t.priority === 'HIGH' ? 'amber' : 'gray'}>{humanise(t.priority)}</Pill>
                          {t.overdue && <Pill tone="red" dot>Overdue</Pill>}
                        </div>
                        <div className="small muted mt-4">
                          Owner <b style={{ color: 'var(--text-2)' }}>{t.ownerName || 'Unassigned'}</b>
                          {t.departmentName ? ` · ${t.departmentName}` : ''}
                          {t.projectName ? ` · ${t.projectName}` : ''}
                          {t.dueAt ? ` · due ${fmtDateTime(t.dueAt)}` : ''}
                        </div>
                        <div className="small muted mt-4">{t.progress}% reported progress{t.supervisorName ? ` · supervisor ${t.supervisorName}` : ''}</div>
                      </div>
                      <div className="row" style={{ gap: 6, flex: 'none', flexWrap: 'wrap' }}>
                        {caps?.canReviewTasks ? (
                          <>
                            <Button size="sm" variant="success-soft" icon="check" onClick={() => openDecision({ kind: 'task', item: t, decision: 'APPROVED' })}>Approve</Button>
                            <Button size="sm" variant="soft-terra" icon="refresh" onClick={() => openDecision({ kind: 'task', item: t, decision: 'REWORK' })}>Request rework</Button>
                          </>
                        ) : <Pill tone="amber" dot>Read-only</Pill>}
                      </div>
                    </div>
                  ))}
                </div>
              )}
              <Banner tone="info"><b>Rule R-3:</b> a reviewer can never be the person who submitted the work, and you cannot review your own submission. Every decision is written to the audit trail and notifies the owner.</Banner>
            </>
          )}

          {/* ---------------- Leave ---------------- */}
          {tab === 'leave' && (
            <>
              {!caps?.canApproveLeave && (
                <Banner tone="info">Your role does not include the leave approval permission (leave:approve), so this section is read-only. Sickness leave appears only for the CEO and can only be decided by the CEO.</Banner>
              )}
              {data.leave.length === 0 ? (
                <div className="card"><Empty icon="leave" title="No leave requests waiting" text="Leave requests from your team appear here. Annual leave is checked against rule R-1 (balance + cover) at the moment you approve." /></div>
              ) : (
                <div className="card" style={{ padding: '4px 18px' }}>
                  {data.leave.map((l) => {
                    const canDecide = !!caps?.canApproveLeave && (l.type !== 'SICK' || l.requiresCeo) && (l.type !== 'SICK' || !!l.requiresCeo);
                    return (
                      <div className="list-row" key={l.id} style={{ alignItems: 'flex-start', flexWrap: 'wrap' }}>
                        <Avatar name={l.employeeName || '?'} size="sm" />
                        <div className="grow" style={{ minWidth: 230 }}>
                          <div className="row-wrap" style={{ gap: 6 }}>
                            <span className="strong small">{l.employeeName || 'Employee'}</span>
                            <Pill tone={typeTone(l.type)} dot>{humanise(l.type)}</Pill>
                            <StatusPill status={l.status} />
                            {l.type === 'SICK' && <Pill tone="terra" outline title="Sickness leave is never auto-approved and only the CEO can decide it">CEO only · never auto-approved</Pill>}
                            {l.type === 'ANNUAL' && l.days > 1 && !l.coverEmployeeId && <Pill tone="terra" outline>No cover (R-1)</Pill>}
                          </div>
                          <div className="small mt-4">
                            <b>{fmtDateOnly(l.startDate)}</b> → <b>{fmtDateOnly(l.endDate)}</b> · {l.days} day(s)
                            {l.coverName ? <> · cover <b>{l.coverName}</b></> : null}
                          </div>
                          {l.reason && <div className="small muted mt-4" style={{ lineHeight: 1.5 }}>“{l.reason}”</div>}
                          <div className="xs muted mt-4">Requested {fmtRelative(l.createdAt)}</div>
                        </div>
                        <div className="row" style={{ gap: 6, flex: 'none', flexWrap: 'wrap' }}>
                          {canDecide ? (
                            <>
                              <Button size="sm" variant="success-soft" icon="check" onClick={() => openDecision({ kind: 'leave', item: l, decision: 'APPROVE' })}>Approve</Button>
                              <Button size="sm" variant="danger-soft" icon="x" onClick={() => openDecision({ kind: 'leave', item: l, decision: 'REJECT' })}>Reject</Button>
                            </>
                          ) : (
                            <Pill tone={l.type === 'SICK' ? 'terra' : 'amber'} outline>{l.type === 'SICK' ? 'Awaiting CEO' : 'Read-only'}</Pill>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}

          {/* ---------------- Timesheets ---------------- */}
          {tab === 'timesheets' && (
            <>
              {!caps?.canApproveTimesheets && (
                <Banner tone="info">Your role does not include the timesheet approval permission (timesheets:approve), so this section is read-only.</Banner>
              )}
              {data.timesheets.length === 0 ? (
                <div className="card"><Empty icon="timesheets" title="No timesheets awaiting approval" text="Submitted weekly timesheets from your team appear here. Anything outside the ±15% tolerance is flagged as an R-2 exception." /></div>
              ) : (
                <div className="card" style={{ padding: '4px 18px' }}>
                  {data.timesheets.map((t) => (
                    <div className="list-row" key={t.id} style={{ alignItems: 'flex-start', flexWrap: 'wrap' }}>
                      <Avatar name={t.employeeName || '?'} size="sm" />
                      <div className="grow" style={{ minWidth: 230 }}>
                        <div className="row-wrap" style={{ gap: 6 }}>
                          <span className="strong small">{t.employeeName || 'Employee'}</span>
                          <Pill tone="indigo" outline>Week of {fmtDateOnly(t.weekStart)}</Pill>
                          <StatusPill status={t.status} />
                          {sheetIsException(t)
                            ? <Pill tone="terra" dot>R-2 exception</Pill>
                            : <Pill tone="green" dot>Within tolerance</Pill>}
                        </div>
                        <div className="small mt-4">
                          <b>{fmtHours(t.totalHours)}</b> logged vs <b>{fmtHours(t.scheduledHours)}</b> scheduled · deviation{' '}
                          <b style={{ color: sheetIsException(t) ? 'var(--terra)' : 'var(--green)' }}>{t.deviationPct > 0 ? '+' : ''}{t.deviationPct.toFixed(1)}%</b>
                        </div>
                        <div className="xs muted mt-4">Submitted {fmtDateTime(t.submittedAt)} · tolerance ±{TOLERANCE_PCT}%</div>
                      </div>
                      <div className="row" style={{ gap: 6, flex: 'none', flexWrap: 'wrap' }}>
                        {caps?.canApproveTimesheets ? (
                          <>
                            <Button size="sm" variant="success-soft" icon="check" onClick={() => openDecision({ kind: 'timesheet', item: t, decision: 'APPROVE' })}>{sheetIsException(t) ? 'Approve exception' : 'Approve'}</Button>
                            <Button size="sm" variant="danger-soft" icon="x" onClick={() => openDecision({ kind: 'timesheet', item: t, decision: 'REJECT' })}>Return</Button>
                          </>
                        ) : <Pill tone="amber" dot>Read-only</Pill>}
                      </div>
                    </div>
                  ))}
                </div>
              )}
              <Banner tone="info"><b>Rule R-2:</b> timesheets within ±15% of the contracted schedule can be approved directly. Anything outside tolerance needs an explicit exception approval with a written reason — the rules-based agent never overrides it.</Banner>
            </>
          )}

          {/* ---------------- Finance ---------------- */}
          {tab === 'finance' && (
            <>
              {!caps?.canApproveFinance && (
                <Banner tone="info">Refunds and payouts stay under named human authority: only the CEO and Finance can see or decide these requests.</Banner>
              )}
              {data.finance.length === 0 ? (
                <div className="card"><Empty icon="briefcase" title="No finance requests pending" text="Customer refunds and vendor payouts that need CEO or Finance approval appear here. The marketplace remains the authoritative commercial record." /></div>
              ) : (
                <div className="card" style={{ padding: '4px 18px' }}>
                  {data.finance.map((f) => (
                    <div className="list-row" key={f.id} style={{ alignItems: 'flex-start', flexWrap: 'wrap' }}>
                      <span className="stat-icon tone-terra" style={{ width: 34, height: 34 }}><Pill tone="terra">KES</Pill></span>
                      <div className="grow" style={{ minWidth: 230 }}>
                        <div className="row-wrap" style={{ gap: 6 }}>
                          <span className="mono small">{f.ref}</span>
                          <Pill tone={f.type === 'REFUND' ? 'terra' : 'violet'} dot>{financeTypeLabel(f.type)}</Pill>
                          <StatusPill status={f.status} />
                        </div>
                        <div className="strong mt-4" style={{ fontSize: 16 }}>{fmtKes(f.amountKes)}</div>
                        {f.description && <div className="small muted mt-4" style={{ lineHeight: 1.5 }}>{f.description}</div>}
                        <div className="xs muted mt-4">Requested {fmtDateTime(f.createdAt)}</div>
                      </div>
                      <div className="row" style={{ gap: 6, flex: 'none', flexWrap: 'wrap' }}>
                        {caps?.canApproveFinance ? (
                          <>
                            <Button size="sm" variant="success-soft" icon="check" onClick={() => openDecision({ kind: 'finance', item: f, decision: 'APPROVE' })}>Approve</Button>
                            <Button size="sm" variant="danger-soft" icon="x" onClick={() => openDecision({ kind: 'finance', item: f, decision: 'REJECT' })}>Reject</Button>
                          </>
                        ) : <Pill tone="amber" dot>Restricted</Pill>}
                      </div>
                    </div>
                  ))}
                </div>
              )}
              <Banner tone="terra">
                <b>Named human authority.</b> The AI Operations Agent can only prepare or escalate finance requests — it never approves refunds or payouts. Any action above KES 10,000 needs a named person, and settlement release always needs a person.
              </Banner>
            </>
          )}
        </div>
      )}

      {/* ---------------- Decision modal ---------------- */}
      <Modal
        open={!!decision}
        onClose={() => { if (!busy) setDecision(null); }}
        title={modalTitle}
        sub={modalSub}
        footer={
          decision && (
            <>
              <Button variant="ghost" disabled={busy} onClick={() => setDecision(null)}>Cancel</Button>
              <Button variant={confirmVariant} icon={confirmIcon} loading={busy} onClick={() => void submitDecision()}>{confirmLabel}</Button>
            </>
          )
        }
      >
        {decision && (
          <div className="col gap-12">
            {modalErr && <Banner tone="error">{modalErr}</Banner>}

            {decision.kind === 'task' && (
              <>
                <div className="kv-grid">
                  <div><div className="caps">Owner</div><div className="strong">{decision.item.ownerName || 'Unassigned'}</div></div>
                  <div><div className="caps">Reported progress</div><div className="strong">{decision.item.progress}%</div></div>
                  <div><div className="caps">Priority</div><div className="strong">{humanise(decision.item.priority)}</div></div>
                  <div><div className="caps">Due</div><div className="strong">{fmtDateTime(decision.item.dueAt)}</div></div>
                </div>
                {decision.decision === 'APPROVED' ? (
                  <Banner tone="info">Approval completes the task and locks it as done. The owner is notified.</Banner>
                ) : (
                  <Banner tone="warn">Rework returns the task to the owner as in progress. They can update it and resubmit for review.</Banner>
                )}
                <Field
                  label={decision.decision === 'REWORK' ? 'What needs to be fixed?' : 'Comment for the owner (optional)'}
                  required={decision.decision === 'REWORK'}
                  hint="Visible to the owner and recorded on the task and audit trail."
                >
                  <Textarea rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder={decision.decision === 'REWORK' ? 'e.g. The inspection photos are missing the meter reading; please add and resubmit.' : 'e.g. Great work — approved for closure.'} />
                </Field>
              </>
            )}

            {decision.kind === 'leave' && (
              <>
                {decision.item.type === 'SICK' && (
                  <Banner tone="warn"><b>Sickness leave.</b> It is never auto-approved. Only the CEO can decide it; the decision is recorded under your name and the employee is notified.</Banner>
                )}
                {decision.item.type === 'ANNUAL' && decision.decision === 'APPROVE' && (
                  <Banner tone={decision.item.days > 1 && !decision.item.coverEmployeeId ? 'warn' : 'info'}>
                    <b>Rule R-1 is re-checked on approval.</b> Sufficient annual balance is required{decision.item.days > 1 ? ', and cover must be confirmed for leave longer than one day' : ''}. The server refuses approval if the check fails.
                  </Banner>
                )}
                <div className="kv-grid">
                  <div><div className="caps">Type</div><div className="strong">{humanise(decision.item.type)}</div></div>
                  <div><div className="caps">Days</div><div className="strong">{decision.item.days}</div></div>
                  <div><div className="caps">Dates</div><div className="strong">{fmtDateOnly(decision.item.startDate)} – {fmtDateOnly(decision.item.endDate)}</div></div>
                  <div><div className="caps">Cover</div><div className="strong">{decision.item.coverName || 'None nominated'}</div></div>
                </div>
                {decision.item.reason && <div className="why-box"><b>Reason given:</b> {decision.item.reason}</div>}
                <Field label={decision.decision === 'APPROVE' ? 'Note for the employee (optional)' : 'Reason for rejection (recommended)'} hint="Included in the employee’s notification.">
                  <Textarea rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder={decision.decision === 'APPROVE' ? 'e.g. Approved — cover briefed.' : 'e.g. Please pick dates that do not clash with month-end.'} />
                </Field>
              </>
            )}

            {decision.kind === 'timesheet' && (
              <>
                <div className="kv-grid">
                  <div><div className="caps">Logged</div><div className="strong">{fmtHours(decision.item.totalHours)}</div></div>
                  <div><div className="caps">Scheduled</div><div className="strong">{fmtHours(decision.item.scheduledHours)}</div></div>
                  <div><div className="caps">Deviation</div><div className="strong" style={{ color: sheetIsException(decision.item) ? 'var(--terra)' : 'var(--green)' }}>{decision.item.deviationPct > 0 ? '+' : ''}{decision.item.deviationPct.toFixed(1)}%</div></div>
                  <div><div className="caps">Tolerance</div><div className="strong">±{TOLERANCE_PCT}%</div></div>
                </div>
                {decision.decision === 'APPROVE' && sheetIsException(decision.item) && (
                  <Banner tone="warn"><b>Rule R-2 exception.</b> Logged hours deviate {Math.abs(decision.item.deviationPct).toFixed(1)}% from schedule. Write a reason below; the exception is recorded with your name in the append-only audit trail.</Banner>
                )}
                {decision.decision === 'APPROVE' && (!sheetIsException(decision.item) || override) && !sheetIsException(decision.item) && (
                  <Banner tone="info">Within tolerance — approval releases the timesheet as final for this week.</Banner>
                )}
                {decision.decision === 'REJECT' && (
                  <Banner tone="info">The week is returned to the employee to correct and resubmit. Add a note explaining what needs fixing.</Banner>
                )}
                <Field
                  label={decision.decision === 'APPROVE' && (sheetIsException(decision.item) || override) ? 'Exception reason' : 'Note (optional)'}
                  required={decision.decision === 'APPROVE' && (sheetIsException(decision.item) || override)}
                  hint={decision.decision === 'APPROVE' && (sheetIsException(decision.item) || override) ? 'e.g. Approved extra 6 hours for stock take — confirmed by supervisor.' : 'Shared with the employee.'}
                >
                  <Textarea
                    rows={3} value={note} onChange={(e) => setNote(e.target.value)}
                    placeholder={decision.decision === 'APPROVE' && (sheetIsException(decision.item) || override) ? 'Explain why the extra or missing hours are justified…' : 'Add context for the employee…'}
                  />
                </Field>
              </>
            )}

            {decision.kind === 'finance' && (
              <>
                <div className="kv-grid">
                  <div><div className="caps">Reference</div><div className="strong mono">{decision.item.ref}</div></div>
                  <div><div className="caps">Type</div><div className="strong">{financeTypeLabel(decision.item.type)}</div></div>
                  <div><div className="caps">Amount</div><div className="strong">{fmtKes(decision.item.amountKes)}</div></div>
                  <div><div className="caps">Status</div><div><StatusPill status={decision.item.status} /></div></div>
                </div>
                {decision.item.description && <div className="why-box">{decision.item.description}</div>}
                <Banner tone="terra">Approving records your named decision on the request. The marketplace remains authoritative for the commercial transaction and settlement; nothing is released by the agent.</Banner>
                <Field label="Decision note (optional)" hint="Recorded in the audit trail with your name and the amount.">
                  <Textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder={decision.decision === 'APPROVE' ? 'e.g. Verified against order records.' : 'e.g. Amount does not match the invoice.'} />
                </Field>
              </>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
