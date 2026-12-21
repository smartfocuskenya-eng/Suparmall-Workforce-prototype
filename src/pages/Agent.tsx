// AI Operations Agent — run the rules-based queue and work the human review gate.
import { useCallback, useEffect, useRef, useState } from 'react';
import { api, errorCode, errorMessage } from '../api';
import { useAuth } from '../auth';
import type { AgentAction, AgentConfig, AgentRun, AgentRunBase } from '../types';
import { Icon } from '../icons';
import { Banner, Button, Empty, Field, Input, Loading, PageHead, Pill, Select, Spinner, StatusPill, Textarea, useToast } from '../ui';
import { fmtDateOnly, fmtDateTime, fmtDayTime, fmtKes, fmtRelative, humanise, shortId } from '../format';

/* ---------------- helpers ---------------- */

interface Authority {
  allowed: boolean;
  label: string;
  note: string;
}

function authorityFor(a: AgentAction, me: { canApproveAgent: boolean; isCeo: boolean; canFinance: boolean }): Authority {
  if (a.status === 'EMAIL_REVIEW') {
    return {
      allowed: me.canApproveAgent,
      label: 'CEO review only',
      note: me.canApproveAgent
        ? 'Outbound email is released by the CEO only.'
        : 'Outbound email can only be released by the CEO. You can read the draft, but you cannot approve, edit or hold it.',
    };
  }
  if (a.kind === 'FINANCE_REQUEST') {
    return {
      allowed: me.canFinance,
      label: 'CEO or Finance only',
      note: me.canFinance
        ? 'Refund and payout decisions are reserved for the CEO or Finance.'
        : 'Refund and payout decisions are reserved for the CEO or Finance. You cannot decide this item.',
    };
  }
  return {
    allowed: me.canApproveAgent && me.isCeo,
    label: 'CEO only',
    note: me.isCeo
      ? 'Escalated leave decisions are reserved for the CEO.'
      : 'Escalated leave decisions are reserved for the CEO. You can read the case, but you cannot decide it.',
  };
}

function kindIcon(kind: string): string {
  switch (kind) {
    case 'CHASE_OVERDUE': return 'clock';
    case 'FLAG_UNASSIGNED': return 'flag';
    case 'AUTO_APPROVE_TIMESHEET': return 'timesheets';
    case 'AUTO_APPROVE_LEAVE':
    case 'ANNUAL_LEAVE_EXCEPTION': return 'leave';
    case 'SICK_LEAVE': return 'alert';
    case 'FINANCE_REQUEST': return 'briefcase';
    case 'DAILY_REPORT_REMINDER': return 'daily-reports';
    case 'CUSTOMER_REPLY': return 'mail';
    default: return 'sparkles';
  }
}

function sensitivityPill(s: string) {
  if (s === 'SENSITIVE') return <Pill tone="terra" dot title="Sensitive — always waits for a named human decision">Sensitive · human authority</Pill>;
  if (s === 'OUTBOUND') return <Pill tone="indigo" dot title="Outbound email — stops at the review gate when it is on">Outbound · email gate</Pill>;
  return <Pill tone="green" dot title="Routine internal action — executes within the assistant's permissions">Internal · auto-executes</Pill>;
}

function payloadChips(a: AgentAction): string[] {
  const p = a.payload || {};
  const chips: string[] = [];
  if (p.ref) chips.push(`Ref ${p.ref}`);
  if (p.type) chips.push(humanise(String(p.type)));
  if (p.amountKes !== undefined) chips.push(fmtKes(Number(p.amountKes)));
  if (p.days !== undefined) chips.push(`${p.days} day${Number(p.days) === 1 ? '' : 's'}`);
  if (p.deviationPct !== undefined) {
    const n = Number(p.deviationPct);
    chips.push(`${n > 0 ? '+' : ''}${n}% vs schedule`);
  }
  if (p.weekStart) chips.push(`Week of ${fmtDateOnly(String(p.weekStart))}`);
  if (p.blockedReason) chips.push(`R-1 gap: ${p.blockedReason}`);
  if (Array.isArray(p.to)) chips.push(`${p.to.length} recipient${p.to.length === 1 ? '' : 's'}`);
  if (p.employeeName) chips.push(String(p.employeeName));
  return chips;
}

function recipients(to: Array<{ name?: string; email?: string; address?: string }>): string {
  if (!to || !to.length) return '—';
  return to.map((r) => r.email || r.address || r.name || '?').join(', ');
}

function providerShort(id: string): string {
  if (id === 'gmail') return 'Gmail';
  if (id === 'outlook') return 'Outlook';
  return humanise(id || 'provider');
}

interface DecideBody {
  decision: 'APPROVE' | 'EDIT' | 'REJECT' | 'HOLD';
  body?: string;
  provider?: string;
}

/* ---------------- action card ---------------- */

function ActionCard({
  action, authority, providers, onDecide,
}: {
  action: AgentAction;
  authority: Authority;
  providers: AgentConfig['providers'];
  onDecide: (action: AgentAction, body: DecideBody, okMsg: string) => Promise<string | null>;
}) {
  const [pending, setPending] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const draft = action.draft;
  const originalBody = draft ? (draft.body || '') : '';
  const [text, setText] = useState(draft ? (draft.editedBody ?? draft.body ?? '') : '');
  const [provider, setProvider] = useState(draft?.provider === 'outlook' ? 'outlook' : 'gmail');

  const isEmailReview = action.status === 'EMAIL_REVIEW';
  const isWaiting = action.status === 'WAITING_APPROVAL';
  const isPending = isEmailReview || isWaiting;
  const trimmed = text.trim();
  const changed = trimmed !== originalBody.trim();
  const chips = payloadChips(action);

  const decide = async (key: string, body: DecideBody, okMsg: string, require?: boolean) => {
    if (require && !require) return;
    setErr(null);
    setPending(key);
    try {
      const msg = await onDecide(action, body, okMsg);
      if (msg) setErr(msg);
    } finally {
      setPending(null);
    }
  };

  const sendNow = () => {
    if (!trimmed) return;
    if (changed) void decide('send', { decision: 'EDIT', body: trimmed, provider }, `Edited and sent via ${providerShort(provider)} (simulated).`);
    else void decide('send', { decision: 'APPROVE', provider }, `Approved and sent via ${providerShort(provider)} (simulated).`);
  };

  return (
    <article className={`agent-action status-${action.status}`} aria-label={`Action ${action.seq}: ${action.title}`}>
      {/* Header */}
      <div className="row-top" style={{ gap: 12 }}>
        <span className="aa-seq" title={`Action ${action.seq}`}>{String(action.seq).padStart(2, '0')}</span>
        <div className="grow" style={{ minWidth: 0 }}>
          <div className="row-wrap" style={{ gap: 6 }}>
            <span className="aa-title grow">{action.title}</span>
            <StatusPill status={action.status} />
          </div>
          <div className="row-wrap mt-4" style={{ gap: 5 }}>
            <span className="chip outline"><Icon name={kindIcon(action.kind)} size={12} /> {humanise(action.kind)}</span>
            {sensitivityPill(action.sensitivity)}
            {chips.map((c) => <span className="chip" key={c}>{c}</span>)}
          </div>
        </div>
      </div>

      {/* Description + reasoning */}
      {action.description && <div className="small" style={{ lineHeight: 1.55 }}>{action.description}</div>}
      {action.why && (
        <div className="why-box pre">
          <b>Why the agent queued this:</b> {action.why}
        </div>
      )}

      {/* Impact */}
      {action.impact?.length > 0 && (
        <div>
          <div className="caps mb-8" style={{ marginBottom: 6 }}>What happens</div>
          <ul className="impact-list">
            {action.impact.map((line, i) => (
              <li key={i}><Icon name="check" size={13} /> <span>{line}</span></li>
            ))}
          </ul>
        </div>
      )}

      {/* Result (settled actions) */}
      {!isPending && action.status !== 'PENDING' && (
        <div className={`result-line${action.status === 'HELD' ? ' held' : ''}${action.status === 'FAILED' ? ' failed' : ''}`}>
          <Icon name={action.status === 'HELD' ? 'hold' : action.status === 'FAILED' ? 'alert' : 'check'} size={14} />
          <span className="grow">
            {action.result || humanise(action.status)}
            <span className="muted"> · {action.executedAt ? `${fmtDayTime(action.executedAt)} (${fmtRelative(action.executedAt)})` : 'not executed'}</span>
          </span>
        </div>
      )}

      {/* ---------- EMAIL_REVIEW: the review gate composer ---------- */}
      {isEmailReview && draft && (
        <div className="gate-composer">
          <div className="gc-head">
            <div className="row-wrap" style={{ gap: 6, minWidth: 0 }}>
              <Pill tone="indigo" dot>Review gate</Pill>
              <span className="small truncate" style={{ maxWidth: 420 }} title={recipients(draft.to)}>
                <span className="muted">To</span> {recipients(draft.to)}
              </span>
              <span className="xs muted">from {draft.from || 'operations@suparmall.co.ke'}</span>
            </div>
            {authority.allowed ? (
              <div className="provider-toggle" role="group" aria-label="Sending account">
                {['gmail', 'outlook'].map((id) => {
                  const p = providers.find((x) => x.id === id);
                  return (
                    <button
                      key={id}
                      type="button"
                      className={provider === id ? 'active' : ''}
                      onClick={() => setProvider(id)}
                      disabled={!!pending}
                      title={p ? `${p.label} — ${p.from}` : providerShort(id)}
                    >
                      <Icon name="mail" size={13} /> {providerShort(id)}
                    </button>
                  );
                })}
              </div>
            ) : (
              <Pill tone="amber" dot>{authority.label}</Pill>
            )}
          </div>

          <div className="gc-body">
            <div className="row-wrap" style={{ gap: 6 }}>
              <span className="caps">Subject</span>
              <span className="strong small">{draft.subject}</span>
            </div>
            {authority.allowed ? (
              <>
                <Textarea
                  className="gc-textarea"
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  disabled={!!pending}
                  aria-label="Email body for review"
                  spellCheck
                />
                {changed ? (
                  <div className="small row gap-6" style={{ color: 'var(--terra)', fontWeight: 600, alignItems: 'flex-start' }}>
                    <Icon name="edit" size={14} style={{ marginTop: 2, flex: 'none' }} />
                    <span>Edited from the draft — sending now records an <b>edit before send</b> and dispatches the text above instead of the original.</span>
                  </div>
                ) : (
                  <div className="xs muted">
                    Draft length {originalBody.length.toLocaleString('en-KE')} characters. Change the text to edit it before sending, or leave it as drafted.
                  </div>
                )}
              </>
            ) : (
              <div className="why-box pre" style={{ background: 'var(--surface)' }}>{originalBody}</div>
            )}
          </div>

          <div className="gc-foot">
            {authority.allowed ? (
              <>
                <span className="gc-note">
                  Nothing is sent until you decide. Sending records the provider account and a <span className="mono">mock-…</span> message ID; a replayed decision is rejected, never re-sent.
                </span>
                <Button size="sm" variant="outline" icon="hold" loading={pending === 'hold'} disabled={!!pending} onClick={() => void decide('hold', { decision: 'HOLD' }, 'Email held — parked in Comms → Drafts. Nothing was sent.')}>
                  Hold
                </Button>
                {changed && (
                  <Button
                    size="sm"
                    variant="soft"
                    icon="edit"
                    loading={pending === 'edit'}
                    disabled={!!pending || !trimmed}
                    onClick={() => void decide('edit', { decision: 'EDIT', body: trimmed, provider }, `Edited and sent via ${providerShort(provider)} (simulated).`)}
                  >
                    Edit before send
                  </Button>
                )}
                <Button
                  size="sm"
                  variant="success"
                  icon="send"
                  loading={pending === 'send'}
                  disabled={!!pending || !trimmed}
                  onClick={sendNow}
                  title={!trimmed ? 'The email body cannot be empty' : undefined}
                >
                  Approve &amp; send
                </Button>
              </>
            ) : (
              <span className="gc-note">{authority.note}</span>
            )}
          </div>
        </div>
      )}

      {/* ---------- WAITING_APPROVAL: sensitive human-authority decision ---------- */}
      {isWaiting && (
        <div className="gate-composer">
          <div className="gc-body" style={{ gap: 8 }}>
            {authority.allowed ? (
              <div className="small" style={{ lineHeight: 1.55 }}>
                <b>Named human decision required.</b>{' '}
                {action.kind === 'FINANCE_REQUEST' && 'Approving or rejecting updates the finance request status. The marketplace remains the authoritative commercial record.'}
                {action.kind === 'SICK_LEAVE' && 'Sickness leave is never auto-approved. Approving records the CEO decision; rejecting closes the request. The employee has been told the CEO will call back.'}
                {action.kind === 'ANNUAL_LEAVE_EXCEPTION' && 'Rule R-1 is not fully met (balance or cover). Approving re-checks R-1 and may be refused if the balance or cover is still missing.'}
                {!['FINANCE_REQUEST', 'SICK_LEAVE', 'ANNUAL_LEAVE_EXCEPTION'].includes(action.kind) && 'This item is reserved for a named person.'}
              </div>
            ) : (
              <div className="small"><Pill tone="amber" dot>{authority.label}</Pill></div>
            )}
          </div>
          <div className="gc-foot">
            {authority.allowed ? (
              <>
                <span className="gc-note">
                  The agent only prepared this item; nothing has been approved or released. Holding parks it for follow-up without deciding.
                </span>
                <Button size="sm" variant="outline" icon="hold" loading={pending === 'hold'} disabled={!!pending} onClick={() => void decide('hold', { decision: 'HOLD' }, 'Action put on hold for later human follow-up.')}>
                  Hold
                </Button>
                <Button size="sm" variant="danger-soft" icon="x" loading={pending === 'reject'} disabled={!!pending} onClick={() => void decide('reject', { decision: 'REJECT' }, 'Rejected — the decision is recorded in the audit trail.')}>
                  Reject
                </Button>
                <Button size="sm" variant="success" icon="check" loading={pending === 'approve'} disabled={!!pending} onClick={() => void decide('approve', { decision: 'APPROVE' }, 'Approved — the decision is recorded in the audit trail.')}>
                  Approve
                </Button>
              </>
            ) : (
              <span className="gc-note">{authority.note}</span>
            )}
          </div>
        </div>
      )}

      {err && <Banner tone="error" icon="alert">{err}</Banner>}
    </article>
  );
}

/* ---------------- page ---------------- */

export default function Agent() {
  const { user, can } = useAuth();
  const toast = useToast();

  const [config, setConfig] = useState<AgentConfig | null>(null);
  const [runs, setRuns] = useState<AgentRunBase[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedRun, setSelectedRun] = useState<AgentRun | null>(null);

  const [loading, setLoading] = useState(true);
  const [loadErr, setLoadErr] = useState<string | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailErr, setDetailErr] = useState<string | null>(null);

  const [mode, setMode] = useState<'ASSIST' | 'AUTOPILOT'>('ASSIST');
  const [gate, setGate] = useState(true);
  const [starting, setStarting] = useState(false);
  const [startErr, setStartErr] = useState<string | null>(null);

  const selectedIdRef = useRef<string | null>(null);
  selectedIdRef.current = selectedId;

  const canApproveAgent = can('agent:approve');
  const isCeo = user?.role === 'ceo';
  const canFinance = isCeo || can('finance:approve');
  const me = { canApproveAgent, isCeo, canFinance };

  const fetchRun = useCallback(async (id: string) => {
    const reqId = id;
    try {
      const res = await api.get<{ run: AgentRun }>(`/agent/runs/${reqId}`);
      if (selectedIdRef.current === reqId) {
        setSelectedRun(res.run);
        setDetailErr(null);
      }
    } catch (e) {
      if (selectedIdRef.current === reqId) {
        setSelectedRun(null);
        setDetailErr(errorMessage(e));
      }
    } finally {
      if (selectedIdRef.current === reqId) setDetailLoading(false);
    }
  }, []);

  const fetchRuns = useCallback(async () => {
    const res = await api.get<{ runs: AgentRunBase[] }>('/agent/runs');
    setRuns(res.runs);
    return res.runs;
  }, []);

  // Initial load: config + run history, then select the newest run (if any).
  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        const [cfg, list] = await Promise.all([
          api.get<AgentConfig>('/agent/config'),
          api.get<{ runs: AgentRunBase[] }>('/agent/runs'),
        ]);
        if (cancelled) return;
        setConfig(cfg);
        setGate(cfg.emailGate);
        setRuns(list.runs);
        setLoadErr(null);
        if (list.runs.length > 0) {
          selectedIdRef.current = list.runs[0].id;
          setSelectedId(list.runs[0].id);
        }
      } catch (e) {
        if (!cancelled) setLoadErr(errorMessage(e));
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  // Load the selected run's full queue whenever the selection changes.
  useEffect(() => {
    if (!selectedId) {
      setSelectedRun(null);
      setDetailErr(null);
      return;
    }
    setDetailLoading(true);
    void fetchRun(selectedId);
  }, [selectedId, fetchRun]);

  const refresh = useCallback(async () => {
    const id = selectedIdRef.current;
    try {
      const list = await fetchRuns();
      if (id) await fetchRun(id);
      else if (list.length > 0) {
        selectedIdRef.current = list[0].id;
        setSelectedId(list[0].id);
      }
    } catch (e) {
      setDetailErr(errorMessage(e));
    }
  }, [fetchRuns, fetchRun]);

  const selectRun = (id: string) => {
    if (id === selectedIdRef.current) { void fetchRun(id); return; }
    selectedIdRef.current = id;
    setSelectedId(id);
    setSelectedRun(null);
    setDetailErr(null);
  };

  const startRun = async () => {
    setStartErr(null);
    setStarting(true);
    try {
      // Only the CEO may switch the outbound review gate off; everyone else keeps it on.
      const body = { mode, gate: canApproveAgent ? gate : true };
      const res = await api.post<{ run: AgentRun }>('/agent/runs', body);
      const run = res.run;
      selectedIdRef.current = run.id;
      setSelectedId(run.id);
      setSelectedRun(run);
      setDetailErr(null);
      setDetailLoading(false);
      await fetchRuns();
      if (run.counts.total === 0) {
        toast.push('info', 'Run finished — the assistant inspected the records and found nothing requiring action.');
      } else {
        toast.push(
          'success',
          `Run finished: ${run.counts.executed} executed${run.counts.pending ? `, ${run.counts.pending} awaiting a human decision` : ''} (${run.counts.total} inspected).`,
        );
      }
    } catch (e) {
      setStartErr(errorMessage(e));
    } finally {
      setStarting(false);
    }
  };

  const handleDecide = useCallback(async (action: AgentAction, body: DecideBody, okMsg: string): Promise<string | null> => {
    try {
      await api.post<{ action: AgentAction; run: AgentRunBase }>(`/agent/actions/${action.id}/decide`, body);
      toast.push('success', okMsg);
      await refresh();
      return null;
    } catch (e) {
      if (errorCode(e) === 'ALREADY_DECIDED') {
        await refresh();
        return `${errorMessage(e)}. The queue has been refreshed — the decision was recorded once and nothing was sent twice.`;
      }
      await refresh();
      return errorMessage(e);
    }
  }, [refresh, toast]);

  /* ---------------- render ---------------- */

  if (loading) {
    return (
      <>
        <PageHead title="AI Operations Agent" sub="Rules-based operations queue with a human review gate." />
        <Loading label="Loading agent configuration and run history…" />
      </>
    );
  }

  if (loadErr || !config) {
    return (
      <>
        <PageHead title="AI Operations Agent" sub="Rules-based operations queue with a human review gate." />
        <Banner tone="error" icon="alert">{loadErr || 'Agent configuration is unavailable.'}</Banner>
      </>
    );
  }

  const tolerance = config.limits.timesheetTolerancePct;
  const financeLimit = config.limits.financeKes;
  const entitlement = config.limits.annualEntitlementDays;
  const approver = config.approver || 'the CEO';
  const gateEffective = canApproveAgent ? gate : true;
  const waiting = !!selectedRun && (selectedRun.status === 'WAITING_REVIEW' || selectedRun.counts.pending > 0);

  return (
    <>
      <PageHead
        title="AI Operations Agent"
        sub={`A deterministic rules engine (not a language model) inspects live records, acts inside its limits and stops for named human authority. Approver: ${approver}.`}
        actions={
          <Button variant="outline" icon="refresh" onClick={() => void refresh()}>Refresh</Button>
        }
      />

      {/* ---------- Hero: what it is + run controls ---------- */}
      <div className="agent-hero mb-16" style={{ marginBottom: 16 }}>
        <div className="card agent-hero-main">
          <div className="row-top" style={{ gap: 13 }}>
            <div className="agent-orb"><Icon name="sparkles" size={22} /></div>
            <div className="grow" style={{ minWidth: 0 }}>
              <div className="row-wrap" style={{ gap: 7 }}>
                <h2 style={{ fontSize: 19, fontWeight: 750, letterSpacing: '-0.02em', lineHeight: 1.2 }}>AI Operations Assistant</h2>
                <Pill tone="indigo" dot>Engine: {config.engine === 'rules' ? 'deterministic rules' : config.engine}</Pill>
                <Pill tone="gray">Simulated delivery</Pill>
              </div>
              <p className="page-sub" style={{ marginTop: 5, maxWidth: 680 }}>
                Works the queue every run: chases overdue tasks, flags unassigned work, auto-approves timesheets inside ±{tolerance}% (Rule R-2) and annual leave that meets balance plus cover (Rule R-1). Anything sensitive waits for a named person, and outbound email stops at the review gate.
              </p>
            </div>
          </div>

          <div className="rule-strip mt-16" style={{ marginTop: 16 }}>
            <div className="rule-card">
              <span className="rc-num tone-green"><Icon name="leave" size={14} /></span>
              <div>
                <div className="rc-title">R-1 · Annual leave</div>
                <div className="rc-text">Auto-approved only when {entitlement}-day entitlement leaves enough balance <b>and</b> a named cover is confirmed. Exceptions wait for the CEO.</div>
              </div>
            </div>
            <div className="rule-card">
              <span className="rc-num tone-indigo"><Icon name="timesheets" size={14} /></span>
              <div>
                <div className="rc-title">R-2 · Timesheets</div>
                <div className="rc-text">Auto-approved only inside ±{tolerance}% of scheduled hours. Outside tolerance stays with a human reviewer (you can still submit a written explanation).</div>
              </div>
            </div>
            <div className="rule-card">
              <span className="rc-num tone-terra"><Icon name="briefcase" size={14} /></span>
              <div>
                <div className="rc-title">Finance authority</div>
                <div className="rc-text">Refunds and payouts never move without a named CEO or Finance decision. The assistant's autonomous limit is {fmtKes(financeLimit)}.</div>
              </div>
            </div>
            <div className="rule-card">
              <span className="rc-num tone-red"><Icon name="alert" size={14} /></span>
              <div>
                <div className="rc-title">Sickness leave</div>
                <div className="rc-text">Never auto-approved. Escalated to {approver} (SMS + in-app) to call the employee back; no approval until the CEO decides.</div>
              </div>
            </div>
          </div>
        </div>

        <div className="agent-controls">
          <div className="card card-pad" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div className="row-between">
              <div>
                <div className="card-title">Start a run</div>
                <div className="card-sub">Inspect the live records and queue only what the rules justify.</div>
              </div>
              <span className="stat-icon tone-indigo"><Icon name="play" size={16} /></span>
            </div>

            <Field
              label="Run mode"
              hint={
                mode === 'AUTOPILOT'
                  ? 'Recorded as AUTOPILOT on the run and audit trail. In this pilot the rules are identical — outbound email is governed only by the review gate below.'
                  : 'Recorded as ASSIST. Routine internal actions execute; human-authority items always pause for a decision.'
              }
            >
              <Select value={mode} onChange={(e) => setMode(e.target.value === 'AUTOPILOT' ? 'AUTOPILOT' : 'ASSIST')} disabled={starting}>
                <option value="ASSIST">Assist — work the queue, pause for people</option>
                <option value="AUTOPILOT">Autopilot — recorded mode for the audit trail</option>
              </Select>
            </Field>

            <div className="row-between" style={{ alignItems: 'flex-start', gap: 12 }}>
              <div className="grow">
                <div className="strong" style={{ fontSize: 13 }}>Human review gate — outbound email</div>
                <div className="field-hint mt-4">
                  {canApproveAgent
                    ? gateEffective
                      ? 'ON: every outward email (daily reminders, customer replies) parks as EMAIL_REVIEW until you approve, edit or hold it.'
                      : 'OFF: the assistant dispatches outbound email immediately and marks it EXECUTED (recorded via the provider account). Sensitive items still wait for a named person.'
                    : 'Only the CEO can switch the gate off. Your runs keep outbound email parked for CEO review.'}
                </div>
              </div>
              <label className="switch" title={canApproveAgent ? 'Toggle the outbound email review gate' : 'Only the CEO can change the review gate'} style={{ marginTop: 2 }}>
                <input
                  type="checkbox"
                  checked={gateEffective}
                  onChange={(e) => setGate(e.target.checked)}
                  disabled={!canApproveAgent || starting}
                  aria-label="Human review gate for outbound email"
                />
                <span className="track" />
              </label>
            </div>

            {startErr && <Banner tone="error" icon="alert">{startErr}</Banner>}

            <Button variant="primary" icon="play" loading={starting} disabled={starting} onClick={() => void startRun()} block>
              {starting ? 'Running the queue…' : 'Run the agent'}
            </Button>
            <div className="xs muted" style={{ lineHeight: 1.45 }}>
              The run is audited end to end. Nothing is dispatched more than once, and every outbound email uses a simulated provider ID.
            </div>
          </div>
        </div>
      </div>

      <div style={{ marginBottom: 16 }}>
        <Banner tone="info" icon="info">
          <b>Pilot disclosure.</b> The assistant is a deterministic rules engine ({config.engine}), not an LLM. Delivery is simulated: approved emails are logged with <span className="mono">mock-gmail-…</span> / <span className="mono">mock-outlook-…</span> provider IDs and never leave the building. Refunds and payouts are status records only — no money moves.
        </Banner>
      </div>

      {/* ---------- Run history + decision queue ---------- */}
      <div className="grid">
        <div className="col-4">
          <div className="card card-pad">
            <div className="row-between mb-12">
              <div>
                <div className="card-title">Run history</div>
                <div className="card-sub">
                  {runs.length === 0 ? 'No runs yet' : `${runs.length} run${runs.length === 1 ? '' : 's'}${canApproveAgent ? '' : ' started by you'}`}
                </div>
              </div>
              <Button size="xs" variant="ghost" icon="refresh" onClick={() => void refresh()}>Refresh</Button>
            </div>

            {runs.length === 0 ? (
              <Empty
                icon="agent"
                title="No runs yet"
                text="Start the first run to inspect overdue work, unassigned tasks, timesheets, leave, finance requests and unanswered customer email."
              />
            ) : (
              runs.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  className={`run-card${r.id === selectedId ? ' active' : ''}`}
                  onClick={() => selectRun(r.id)}
                  aria-pressed={r.id === selectedId}
                >
                  <span className="rc-top">
                    <span className="rc-when">{fmtDayTime(r.startedAt)}</span>
                    <StatusPill status={r.status} />
                  </span>
                  <span className="rc-meta">
                    {humanise(r.mode)} · started by {r.startedByName || 'System'} · gate {r.gateEnabled ? 'on' : 'off'}
                  </span>
                  <span className="rc-meta">{r.summary || `Run ${shortId(r.id)} — no summary yet`}</span>
                  <span className="run-counts">
                    <span className="run-count"><i style={{ background: 'var(--green)' }} />{r.counts.executed} executed</span>
                    {r.counts.pending > 0 && <span className="run-count"><i style={{ background: 'var(--amber)' }} />{r.counts.pending} awaiting decision</span>}
                    {r.counts.held > 0 && <span className="run-count"><i style={{ background: 'var(--muted)' }} />{r.counts.held} held</span>}
                    <span className="run-count"><i style={{ background: 'var(--indigo)' }} />{r.counts.total} inspected</span>
                  </span>
                </button>
              ))
            )}

            {!canApproveAgent && (
              <div className="xs muted mt-12" style={{ lineHeight: 1.5 }}>
                <Icon name="info" size={12} style={{ verticalAlign: '-2px' }} /> Run history is private to each starter. Only {approver} sees every run.
              </div>
            )}
          </div>
        </div>

        <div className="col-8">
          {!selectedId && !detailLoading && (
            <div className="card">
              <Empty
                icon="agent"
                title="No run selected"
                text="Start a run on the right of the hero card. The decision queue for the newest run appears here."
              />
            </div>
          )}

          {selectedId && !selectedRun && detailLoading && (
            <div className="card"><Loading label="Loading the run's decision queue…" /></div>
          )}

          {selectedId && !selectedRun && !detailLoading && detailErr && (
            <Banner tone="error" icon="alert">{detailErr}</Banner>
          )}

          {selectedRun && (
            <div className="card">
              <div className="card-head">
                <div style={{ minWidth: 0 }}>
                  <div className="row-wrap" style={{ gap: 7 }}>
                    <span className="card-title">Decision queue</span>
                    <StatusPill status={selectedRun.status} />
                    <span className="code-tag">Run {shortId(selectedRun.id)}</span>
                  </div>
                  <div className="card-sub">
                    {humanise(selectedRun.mode)} · started by {selectedRun.startedByName || 'System'} · {fmtDateTime(selectedRun.startedAt)}
                    {' · '}gate {selectedRun.gateEnabled ? 'on' : 'off'}
                  </div>
                </div>
                <div className="row" style={{ gap: 8 }}>
                  {detailLoading && <Spinner />}
                  <Button size="sm" variant="outline" icon="refresh" onClick={() => void refresh()} disabled={detailLoading}>Refresh</Button>
                </div>
              </div>

              <div className="card-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                {selectedRun.summary && (
                  <div className="row-wrap" style={{ gap: 6 }}>
                    <span className="run-count"><i style={{ background: 'var(--green)' }} />{selectedRun.counts.executed} executed</span>
                    <span className="run-count"><i style={{ background: 'var(--amber)' }} />{selectedRun.counts.pending} awaiting human decision</span>
                    <span className="run-count"><i style={{ background: 'var(--muted)' }} />{selectedRun.counts.held} held</span>
                    <span className="run-count"><i style={{ background: 'var(--indigo)' }} />{selectedRun.counts.total} inspected</span>
                    {selectedRun.finishedAt && <span className="xs muted">· finished {fmtDayTime(selectedRun.finishedAt)}</span>}
                  </div>
                )}

                {waiting && (
                  <div className="continuity" role="status">
                    <Icon name="clock" size={16} />
                    <span>
                      <b>Run paused at a human decision point.</b>{' '}
                      {selectedRun.counts.pending} item{selectedRun.counts.pending === 1 ? '' : 's'} still awaiting a named person.
                      The run continues from this queue and closes once every item is decided. A replayed decision is rejected — nothing is sent or approved twice.
                    </span>
                  </div>
                )}

                {selectedRun.status === 'COMPLETED' && selectedRun.counts.pending === 0 && (
                  <div className="result-line">
                    <Icon name="check" size={14} />
                    <span className="grow">
                      Run completed — {selectedRun.counts.executed} executed, {selectedRun.counts.held} held, {selectedRun.counts.total} inspected. Every decision is in the audit trail.
                    </span>
                  </div>
                )}

                {selectedRun.actions.length === 0 ? (
                  <Empty
                    icon="check"
                    title="Nothing needed action"
                    text="The rules inspected overdue tasks, unassigned work, timesheets, leave, finance requests, daily reports and open email threads — nothing met a trigger."
                  />
                ) : (
                  selectedRun.actions.map((a) => (
                    <ActionCard
                      key={a.id}
                      action={a}
                      authority={authorityFor(a, me)}
                      providers={config.providers}
                      onDecide={handleDecide}
                    />
                  ))
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
