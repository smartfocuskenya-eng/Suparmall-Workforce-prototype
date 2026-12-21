import { useCallback, useEffect, useMemo, useState } from 'react';
import { api, errorMessage } from '../api';
import { useAuth } from '../auth';
import { COLORS, Ring, RuleNote } from '../components/Charts';
import type { Employee, LeaveRequest } from '../types';
import { daysInclusive, fmtDateOnly, fmtDateTime, toDateInput } from '../format';
import {
  Avatar, Banner, Button, Empty, Field, Input, Loading, Modal, PageHead, Pill, PillTabs, Progress, Select, StatusPill, Textarea, useToast,
} from '../ui';

interface Balance { entitlement: number; used: number; remaining: number }
interface LeaveResponse { leave: LeaveRequest[]; balance: Balance; entitlementDays: number }

const LEAVE_TYPES: Array<{ id: string; label: string; hint: string }> = [
  { id: 'ANNUAL', label: 'Annual leave', hint: 'Paid annual entitlement. Needs enough balance and a cover colleague for absences longer than one day.' },
  { id: 'SICK', label: 'Sickness leave', hint: 'Escalated to the CEO — never auto-approved and never approved by anyone else.' },
  { id: 'UNPAID', label: 'Unpaid leave', hint: 'Time off without pay, subject to manager approval.' },
  { id: 'PARENTAL', label: 'Parental leave', hint: 'Statutory parental leave, subject to manager approval.' },
];

function typeTone(type: string): string {
  switch (type) {
    case 'ANNUAL': return 'indigo';
    case 'SICK': return 'terra';
    case 'PARENTAL': return 'violet';
    default: return 'gray';
  }
}

function typeLabel(type: string): string {
  return LEAVE_TYPES.find((t) => t.id === type)?.label || type;
}

function isOpen(status: string): boolean {
  return ['PENDING', 'ESCALATED'].includes(status);
}

export default function LeavePage() {
  const { user, can } = useAuth();
  const toast = useToast();

  const [data, setData] = useState<LeaveResponse | null>(null);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<'ALL' | 'OPEN' | 'APPROVED' | 'REJECTED' | 'CANCELLED'>('ALL');
  const [tick, setTick] = useState(0);

  // Request modal
  const [reqOpen, setReqOpen] = useState(false);
  const [type, setType] = useState('ANNUAL');
  const [startDate, setStartDate] = useState(() => toDateInput());
  const [endDate, setEndDate] = useState(() => toDateInput());
  const [reason, setReason] = useState('');
  const [coverId, setCoverId] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Decision modal
  const [decision, setDecision] = useState<{ req: LeaveRequest; decision: 'APPROVE' | 'REJECT' } | null>(null);
  const [note, setNote] = useState('');
  const [decError, setDecError] = useState<string | null>(null);
  const [decBusy, setDecBusy] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    try {
      const res = await api.get<LeaveResponse>('/leave');
      setData(res);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load, tick]);

  useEffect(() => {
    api.get<{ employees: Employee[] }>('/employees')
      .then((res) => setEmployees(res.employees || []))
      .catch(() => setEmployees([]));
  }, []);

  const canApprove = can('leave:approve');
  const isCeo = user?.role === 'ceo';
  const balance = data?.balance || { entitlement: 21, used: 0, remaining: 21 };
  const entitlement = data?.entitlementDays || balance.entitlement || 21;
  const leave = useMemo(() => data?.leave || [], [data]);

  const counts = useMemo(() => ({
    all: leave.length,
    open: leave.filter((l) => isOpen(l.status)).length,
    approved: leave.filter((l) => l.status === 'APPROVED').length,
    rejected: leave.filter((l) => l.status === 'REJECTED').length,
    cancelled: leave.filter((l) => l.status === 'CANCELLED').length,
  }), [leave]);

  const visible = useMemo(() => {
    if (filter === 'ALL') return leave;
    if (filter === 'OPEN') return leave.filter((l) => isOpen(l.status));
    return leave.filter((l) => l.status === filter);
  }, [leave, filter]);

  /* ---------- Request form ---------- */
  const today = toDateInput();
  const days = startDate && endDate ? daysInclusive(startDate, endDate) : 0;
  const datesValid = !!startDate && !!endDate && endDate >= startDate;
  const typeHint = LEAVE_TYPES.find((t) => t.id === type)?.hint || '';
  const needsCover = type === 'ANNUAL' && days > 1;
  const overBalance = type === 'ANNUAL' && days > balance.remaining;
  const coverCandidates = employees.filter((e) => e.id !== user?.id && (!e.accountStatus || e.accountStatus === 'ACTIVE'));

  const openRequest = () => {
    setType('ANNUAL');
    setStartDate(today);
    setEndDate(today);
    setReason('');
    setCoverId('');
    setFormError(null);
    setReqOpen(true);
  };

  const submitRequest = async () => {
    setFormError(null);
    if (!datesValid) { setFormError('The end date must be on or after the start date.'); return; }
    if (days < 1) { setFormError('Pick at least one day of leave.'); return; }
    if (!reason.trim()) { setFormError('Give a short reason for your leave request.'); return; }
    if (needsCover && !coverId) { setFormError('Rule R-1: annual leave longer than one day needs a nominated cover colleague before it can be approved.'); return; }
    setSaving(true);
    try {
      const res = await api.post<{ leave: LeaveRequest; balance: Balance }>('/leave', {
        type, startDate, endDate, reason: reason.trim(), coverEmployeeId: coverId || undefined,
      });
      setReqOpen(false);
      setTick((t) => t + 1);
      toast.push('success', type === 'SICK'
        ? `Sickness leave for ${days} day(s) was sent to the CEO for a call-back. It is never auto-approved.`
        : `${typeLabel(type)} request for ${days} day(s) submitted for approval.`);
      void res;
    } catch (err) {
      setFormError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  /* ---------- Cancel / decide ---------- */
  const cancelRequest = async (req: LeaveRequest) => {
    if (!window.confirm(`Cancel your ${typeLabel(req.type).toLowerCase()} request for ${fmtDateOnly(req.startDate)} – ${fmtDateOnly(req.endDate)}?`)) return;
    try {
      await api.post(`/leave/${req.id}/cancel`, {});
      toast.push('success', 'Leave request cancelled.');
      setTick((t) => t + 1);
    } catch (err) {
      toast.push('error', errorMessage(err));
    }
  };

  const openDecision = (req: LeaveRequest, dec: 'APPROVE' | 'REJECT') => {
    setDecision({ req, decision: dec });
    setNote('');
    setDecError(null);
  };

  const submitDecision = async () => {
    if (!decision || decBusy) return;
    setDecBusy(true);
    setDecError(null);
    try {
      await api.post(`/leave/${decision.req.id}/review`, { decision: decision.decision, note: note.trim() || undefined });
      toast.push('success', decision.decision === 'APPROVE'
        ? `Leave approved for ${decision.req.employeeName || 'the employee'}. Their calendar and notifications were updated.`
        : `Leave request from ${decision.req.employeeName || 'the employee'} was not approved.`);
      setDecision(null);
      setTick((t) => t + 1);
    } catch (err) {
      setDecError(errorMessage(err));
    } finally {
      setDecBusy(false);
    }
  };

  const balancePct = entitlement > 0 ? Math.max(0, Math.min(100, (balance.remaining / entitlement) * 100)) : 0;
  const ringColor = balance.remaining <= 3 ? COLORS.terra : COLORS.indigo;

  const decReq = decision?.req;

  return (
    <div>
      <PageHead
        title="Leave"
        sub="Request annual, sickness, unpaid or parental leave and track every decision. Rule R-1 protects annual balances and cover; sickness leave is escalated to the CEO and is never auto-approved."
        actions={
          <Button variant="primary" icon="plus" onClick={openRequest}>Request leave</Button>
        }
      />

      {error && <div className="mb-12"><Banner tone="error">{error}</Banner></div>}

      <div className="grid mb-16">
        <div className="col-4">
          <div className="card card-pad" style={{ height: '100%' }}>
            <div className="row-between">
              <div>
                <div className="card-title">Annual leave balance</div>
                <div className="card-sub">Your entitlement for this calendar year</div>
              </div>
              <Pill tone={balance.remaining <= 0 ? 'red' : balance.remaining <= 3 ? 'amber' : 'green'} dot>
                {balance.remaining} day{balance.remaining === 1 ? '' : 's'} left
              </Pill>
            </div>
            <div className="row mt-16" style={{ gap: 20, alignItems: 'center' }}>
              <Ring value={balancePct} size={104} stroke={10} color={ringColor} label={`${balance.remaining}d`} />
              <div className="grow">
                <div className="kv-grid">
                  <div><div className="caps">Entitlement</div><div className="strong" style={{ fontSize: 18 }}>{entitlement} days</div></div>
                  <div><div className="caps">Approved &amp; used</div><div className="strong" style={{ fontSize: 18 }}>{balance.used} days</div></div>
                  <div><div className="caps">Remaining</div><div className="strong" style={{ fontSize: 18, color: balance.remaining <= 3 ? 'var(--terra)' : undefined }}>{balance.remaining} days</div></div>
                  <div><div className="caps">Pending approval</div><div className="strong" style={{ fontSize: 18 }}>{leave.filter((l) => l.type === 'ANNUAL' && isOpen(l.status) && l.employeeId === user?.id).reduce((a, l) => a + l.days, 0)} days</div></div>
                </div>
              </div>
            </div>
            <div className="mt-16"><Progress value={(balance.used / Math.max(1, entitlement)) * 100} color={balance.remaining <= 3 ? 'terra' : ''} /></div>
            <div className="xs muted mt-8">Used days count approved annual leave in {new Date().getFullYear()}. Pending requests do not reduce the balance until approved.</div>
          </div>
        </div>

        <div className="col-8 stack">
          <div className="grid" style={{ gap: 12 }}>
            <div className="col-6">
              <RuleNote code="R-1" title="Annual leave needs balance and cover." tone="indigo" icon="shield">
                A request can only be approved when the employee has enough remaining annual days. Any annual leave longer than one working day also needs a named colleague confirmed as cover.
              </RuleNote>
            </div>
            <div className="col-6">
              <RuleNote code="SICK" title="Sickness leave goes to the CEO." tone="terra" icon="alert">
                Sickness leave is never auto-approved by the agent and no manager, HR or operations approver can decide it. It is escalated to the CEO for a personal decision.
              </RuleNote>
            </div>
          </div>
          <div className="card card-pad">
            <div className="row-between" style={{ flexWrap: 'wrap', gap: 10 }}>
              <div>
                <div className="small strong">How requests flow</div>
                <div className="small muted mt-4">
                  Submit for yourself, nominate cover for longer annual leave, and follow each decision here. Approvers in the reporting line decide ordinary leave; only the CEO sees and decides sickness leave. Nobody can approve their own request, and every decision is written to the audit trail.
                </div>
              </div>
            </div>
            <div className="row-wrap mt-12" style={{ gap: 6 }}>
              <Pill tone="indigo">Annual</Pill>
              <Pill tone="terra">Sickness</Pill>
              <Pill tone="gray">Unpaid</Pill>
              <Pill tone="violet">Parental</Pill>
              <span className="small muted" style={{ marginLeft: 4 }}>Approvers see only requests in their scope.</span>
            </div>
          </div>
        </div>
      </div>

      <div className="filter-bar">
        <PillTabs
          value={filter}
          onChange={setFilter}
          tabs={[
            { id: 'ALL', label: 'All', count: counts.all },
            { id: 'OPEN', label: 'Open', count: counts.open },
            { id: 'APPROVED', label: 'Approved', count: counts.approved },
            { id: 'REJECTED', label: 'Not approved', count: counts.rejected },
            { id: 'CANCELLED', label: 'Cancelled', count: counts.cancelled },
          ]}
        />
        <span className="grow" />
        <span className="small muted">{visible.length} request(s)</span>
      </div>

      {loading && leave.length === 0 ? (
        <div className="card"><Loading label="Loading leave requests…" /></div>
      ) : visible.length === 0 ? (
        <div className="card">
          <Empty
            icon="leave"
            title={filter === 'ALL' ? 'No leave requests yet' : 'Nothing in this view'}
            text={filter === 'ALL'
              ? 'Request annual, sickness, unpaid or parental leave. Your requests and every decision on them will be listed here.'
              : 'Try another filter to see other leave requests in your scope.'}
            action={filter === 'ALL' ? <Button variant="primary" icon="plus" onClick={openRequest}>Request leave</Button> : <Button variant="outline" size="sm" onClick={() => setFilter('ALL')}>View all</Button>}
          />
        </div>
      ) : (
        <div className="card" style={{ padding: '4px 18px' }}>
          {visible.map((l) => {
            const own = l.employeeId === user?.id;
            const open = isOpen(l.status);
            const sickOther = l.type === 'SICK' && !own && !isCeo;
            const canDecide = canApprove && !own && open && (l.type !== 'SICK' || isCeo);
            const canCancel = own && open;
            return (
              <div className="list-row" key={l.id} style={{ alignItems: 'flex-start', flexWrap: 'wrap' }}>
                <Avatar name={l.employeeName || '?'} />
                <div className="grow" style={{ minWidth: 220 }}>
                  <div className="row-wrap" style={{ gap: 6 }}>
                    <span className="strong small">{own ? 'You' : (l.employeeName || 'Employee')}</span>
                    <Pill tone={typeTone(l.type)} dot>{typeLabel(l.type)}</Pill>
                    <StatusPill status={l.status} />
                    {l.type === 'SICK' && open && <Pill tone="terra" outline title="Sickness leave is decided only by the CEO">CEO decision only</Pill>}
                  </div>
                  <div className="small mt-4">
                    <b>{fmtDateOnly(l.startDate)}</b> → <b>{fmtDateOnly(l.endDate)}</b> · {l.days} day{l.days === 1 ? '' : 's'}
                  </div>
                  {l.reason && <div className="small muted mt-4" style={{ lineHeight: 1.5 }}>“{l.reason}”</div>}
                  <div className="row-wrap xs muted mt-4" style={{ gap: '4px 12px' }}>
                    <span>Requested {fmtDateTime(l.createdAt)}</span>
                    {l.coverName && <span>Cover: <b style={{ color: 'var(--text-2)' }}>{l.coverName}</b></span>}
                    {!l.coverName && l.type === 'ANNUAL' && l.days > 1 && <span style={{ color: 'var(--terra)' }}>No cover nominated</span>}
                  </div>
                  {(l.decidedByName || l.decisionNote) && (
                    <div className="xs muted mt-4">
                      {l.status === 'APPROVED' ? 'Approved' : l.status === 'REJECTED' ? 'Not approved' : 'Escalated'}
                      {l.decidedByName ? ` by ${l.decidedByName}` : ''}{l.decidedAt ? ` · ${fmtDateTime(l.decidedAt)}` : ''}
                      {l.decisionNote ? ` — ${l.decisionNote}` : ''}
                    </div>
                  )}
                </div>
                <div className="row" style={{ gap: 6, flex: 'none', flexWrap: 'wrap', alignItems: 'center' }}>
                  {canDecide && (
                    <>
                      <Button size="sm" variant="success-soft" icon="check" onClick={() => openDecision(l, 'APPROVE')}>Approve</Button>
                      <Button size="sm" variant="danger-soft" icon="x" onClick={() => openDecision(l, 'REJECT')}>Reject</Button>
                    </>
                  )}
                  {sickOther && open && <Pill tone="terra" outline>Awaiting CEO</Pill>}
                  {open && !own && !canDecide && !sickOther && <Pill tone="amber" dot>Awaiting approval</Pill>}
                  {canCancel && <Button size="sm" variant="outline" icon="x" onClick={() => void cancelRequest(l)}>Cancel</Button>}
                  {open && own && <span className="xs muted">Awaiting decision</span>}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ---------- Request modal ---------- */}
      <Modal
        open={reqOpen}
        onClose={() => { if (!saving) setReqOpen(false); }}
        title="Request leave"
        sub="Submit for yourself. Approval follows rule R-1 and the sickness escalation policy."
        size="lg"
        footer={
          <>
            <Button variant="ghost" disabled={saving} onClick={() => setReqOpen(false)}>Cancel</Button>
            <Button variant="primary" icon="send" loading={saving} onClick={() => void submitRequest()}>Submit request</Button>
          </>
        }
      >
        <div className="col gap-12">
          {formError && <Banner tone="error">{formError}</Banner>}

          <div className="form-grid">
            <Field label="Leave type" required>
              <Select value={type} onChange={(e) => { setType(e.target.value); setFormError(null); }}>
                {LEAVE_TYPES.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
              </Select>
            </Field>
            <Field label="Working days requested">
              <Input value={datesValid ? `${days} day${days === 1 ? '' : 's'}` : '—'} readOnly disabled />
            </Field>
            <Field label="First day" required>
              <Input type="date" value={startDate} onChange={(e) => { setStartDate(e.target.value); setFormError(null); if (endDate && e.target.value && endDate < e.target.value) setEndDate(e.target.value); }} />
            </Field>
            <Field label="Last day (inclusive)" required error={!datesValid && startDate && endDate ? 'End date cannot be before the start date.' : undefined}>
              <Input type="date" value={endDate} min={startDate || undefined} onChange={(e) => { setEndDate(e.target.value); setFormError(null); }} />
            </Field>
          </div>

          <Banner tone={type === 'SICK' ? 'warn' : 'info'}>
            {type === 'SICK' && <>Sickness leave is escalated straight to the CEO and is never auto-approved. Add enough detail for the CEO to call you back. </>}
            {typeHint}
          </Banner>

          {type === 'ANNUAL' && days > 0 && (
            overBalance ? (
              <Banner tone="warn">
                <b>Rule R-1:</b> {days} day(s) exceeds your remaining annual balance of {balance.remaining} day(s). The request can be submitted but cannot be approved as it stands.
              </Banner>
            ) : (
              <div className="small muted">
                After approval you would have <b style={{ color: 'var(--text-2)' }}>{Math.max(0, balance.remaining - days)} day(s)</b> of annual leave left this year.
              </div>
            )
          )}

          <Field label="Reason" required hint="Shared with the approver and recorded in the audit trail.">
            <Textarea rows={3} value={reason} onChange={(e) => setReason(e.target.value)} placeholder={type === 'SICK' ? 'Briefly describe your illness and how long you expect to be away…' : 'Why are you taking leave, and anything the approver should know?'} />
          </Field>

          <Field
            label={needsCover ? 'Cover colleague' : 'Cover colleague (optional)'}
            required={needsCover}
            hint={needsCover
              ? 'Rule R-1: annual leave longer than one working day needs a named active colleague who will cover your duties.'
              : type === 'ANNUAL' ? 'Annual leave of a single day does not require cover, but you may nominate someone.' : 'Optional for this leave type.'}
          >
            <Select value={coverId} onChange={(e) => { setCoverId(e.target.value); setFormError(null); }}>
              <option value="">{needsCover ? 'Select who will cover your work…' : 'No cover needed'}</option>
              {coverCandidates.map((e) => (
                <option key={e.id} value={e.id}>{e.name}{e.title ? ` — ${e.title}` : ''}{e.departmentName ? ` (${e.departmentName})` : ''}</option>
              ))}
            </Select>
          </Field>
          {coverCandidates.length === 0 && (
            <div className="xs muted">No colleagues are available to nominate as cover (only active employees other than you can be selected).</div>
          )}
        </div>
      </Modal>

      {/* ---------- Decision modal ---------- */}
      <Modal
        open={!!decision}
        onClose={() => { if (!decBusy) setDecision(null); }}
        title={decision?.decision === 'APPROVE' ? `Approve ${decReq ? typeLabel(decReq.type).toLowerCase() : ''} leave` : 'Reject leave request'}
        sub={decReq ? `${decReq.employeeName || 'Employee'} · ${fmtDateOnly(decReq.startDate)} – ${fmtDateOnly(decReq.endDate)} · ${decReq.days} day(s)` : undefined}
        footer={
          decision && (
            <>
              <Button variant="ghost" disabled={decBusy} onClick={() => setDecision(null)}>Cancel</Button>
              <Button
                variant={decision.decision === 'APPROVE' ? 'success' : 'danger'}
                icon={decision.decision === 'APPROVE' ? 'check' : 'x'}
                loading={decBusy}
                onClick={() => void submitDecision()}
              >
                {decision.decision === 'APPROVE' ? 'Approve leave' : 'Reject request'}
              </Button>
            </>
          )
        }
      >
        {decReq && (
          <div className="col gap-12">
            {decError && <Banner tone="error">{decError}</Banner>}
            {decReq.type === 'SICK' && (
              <Banner tone="warn"><b>Sickness leave.</b> Only the CEO can decide this request. Every decision is recorded under your name in the audit trail.</Banner>
            )}
            {decReq.type === 'ANNUAL' && decision?.decision === 'APPROVE' && (
              <Banner tone={decReq.days > 1 && !decReq.coverEmployeeId ? 'warn' : 'info'}>
                <b>Rule R-1 check.</b> The server verifies your annual balance at the moment of approval{decReq.days > 1 ? ' and that cover is confirmed — this request has none nominated' : ''}. If either fails, approval is refused with the reason shown here.
              </Banner>
            )}
            <div className="kv-grid">
              <div><div className="caps">Employee</div><div className="strong">{decReq.employeeName || '—'}</div></div>
              <div><div className="caps">Days</div><div className="strong">{decReq.days}</div></div>
              <div><div className="caps">Dates</div><div className="strong">{fmtDateOnly(decReq.startDate)} – {fmtDateOnly(decReq.endDate)}</div></div>
              <div><div className="caps">Cover</div><div className="strong">{decReq.coverName || 'None nominated'}</div></div>
            </div>
            {decReq.reason && <div className="why-box"><b>Reason given:</b> {decReq.reason}</div>}
            <Field label={decision?.decision === 'APPROVE' ? 'Note for the employee (optional)' : 'Reason for rejection (recommended)'} hint="Shown to the employee in their notifications and on the request.">
              <Textarea rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder={decision?.decision === 'APPROVE' ? 'e.g. Approved — enjoy your leave, cover briefed.' : 'e.g. Dates clash with the month-end close; please pick another week.'} />
            </Field>
            {decReq.type === 'ANNUAL' && decision?.decision === 'APPROVE' && decReq.days > 1 && !decReq.coverEmployeeId && (
              <div className="xs" style={{ color: 'var(--terra)' }}>
                No cover colleague was nominated, so rule R-1 will block this approval. Reject or ask the employee to cancel and resubmit with cover.
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
