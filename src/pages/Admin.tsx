// Admin — integrations, notification rules, settings, policies, marketplace events and finance records.
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { api, errorMessage } from '../api';
import { useAuth } from '../auth';
import type { AdminOverview, FinanceRequest, Integration, MarketplaceEvent } from '../types';
import { Icon } from '../icons';
import {
  Banner, Button, Empty, Field, Input, KV, Loading, Modal, PageHead, Pill, Spinner, StatusPill, useToast,
} from '../ui';
import { fmtDateTime, fmtKes, fmtRelative, humanise, titleCase } from '../format';

function categoryIcon(category: string): string {
  switch (category) {
    case 'email': return 'mail';
    case 'calendar': return 'calendar';
    case 'meeting': return 'comms';
    case 'sms': return 'phone';
    case 'messaging': return 'comms';
    case 'storage': return 'file';
    case 'accounting': return 'briefcase';
    case 'commerce':
    case 'marketplace': return 'projects';
    default: return 'admin';
  }
}

function categoryTone(category: string): string {
  switch (category) {
    case 'email': return 'tone-indigo';
    case 'calendar': return 'tone-green';
    case 'meeting': return 'tone-violet';
    case 'sms': return 'tone-amber';
    case 'messaging': return 'tone-cyan';
    case 'storage': return 'tone-gray';
    case 'accounting': return 'tone-terra';
    default: return 'tone-indigo';
  }
}

export default function Admin() {
  const { user, can } = useAuth();
  const toast = useToast();

  const canWrite = can('admin:write');
  const canEvents = can('marketplace:events');
  const canFinance = user?.role === 'ceo' || can('finance:approve');

  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [events, setEvents] = useState<MarketplaceEvent[] | null>(null);
  const [finance, setFinance] = useState<FinanceRequest[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const [connectTarget, setConnectTarget] = useState<Integration | null>(null);
  const [accountLabel, setAccountLabel] = useState('');
  const [connectErr, setConnectErr] = useState<string | null>(null);
  const [connectBusy, setConnectBusy] = useState(false);
  const [busyProvider, setBusyProvider] = useState<string | null>(null);

  const load = useCallback(async (silent = false) => {
    if (silent) setRefreshing(true); else setLoading(true);
    try {
      const [ov, ev, fin] = await Promise.all([
        api.get<AdminOverview>('/admin/overview'),
        canEvents ? api.get<{ events: MarketplaceEvent[] }>('/admin/marketplace-events').catch(() => null) : Promise.resolve(null),
        canFinance ? api.get<{ financeRequests: FinanceRequest[] }>('/admin/finance-requests').catch(() => null) : Promise.resolve(null),
      ]);
      setOverview(ov);
      setEvents(ev ? ev.events : null);
      setFinance(fin ? fin.financeRequests : null);
      setErr(null);
    } catch (e) {
      setErr(errorMessage(e));
      if (!silent) toast.push('error', errorMessage(e));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [canEvents, canFinance, toast]);

  useEffect(() => { void load(); }, [load]);

  const openConnect = (i: Integration) => {
    setConnectTarget(i);
    setAccountLabel(i.accountLabel || '');
    setConnectErr(null);
  };

  const submitConnect = async (e?: FormEvent) => {
    e?.preventDefault();
    if (!connectTarget || connectBusy) return;
    setConnectBusy(true);
    setConnectErr(null);
    try {
      const label = accountLabel.trim();
      await api.post<{ integration: unknown; simulated: boolean }>(
        `/admin/integrations/${connectTarget.provider}/connect`,
        label ? { accountLabel: label } : {},
      );
      toast.push('success', `${connectTarget.label} recorded as connected${label ? ` (${label})` : ''}. State only — no live account was touched.`);
      setConnectTarget(null);
      await load(true);
    } catch (e2) {
      setConnectErr(errorMessage(e2));
    } finally {
      setConnectBusy(false);
    }
  };

  const disconnect = async (i: Integration) => {
    const ok = window.confirm(
      `Disconnect ${i.label}?\n\nThis records the integration as disconnected. No live account or credential is touched; the change is written to the audit trail.`,
    );
    if (!ok) return;
    setBusyProvider(i.provider);
    try {
      await api.post(`/admin/integrations/${i.provider}/disconnect`);
      toast.push('success', `${i.label} disconnected. Audit entry recorded.`);
      await load(true);
    } catch (e) {
      toast.push('error', errorMessage(e));
    } finally {
      setBusyProvider(null);
    }
  };

  const grouped = useMemo(() => {
    if (!overview) return [] as Array<{ category: string; items: Integration[] }>;
    const map = new Map<string, Integration[]>();
    for (const i of overview.integrations) {
      const list = map.get(i.category) || [];
      list.push(i);
      map.set(i.category, list);
    }
    return Array.from(map.entries()).map(([category, items]) => ({ category, items }));
  }, [overview]);

  if (loading && !overview) {
    return (
      <>
        <PageHead title="Administration" sub="Integrations, notification rules, agent settings, policies and marketplace records." />
        <Loading label="Loading administration overview…" />
      </>
    );
  }

  if (!overview) {
    return (
      <>
        <PageHead title="Administration" sub="Integrations, notification rules, agent settings, policies and marketplace records." />
        <Banner tone="error" icon="alert">
          {err || 'Administration data is unavailable.'}{' '}
          <button className="link-btn" onClick={() => void load()}>Try again</button>
        </Banner>
      </>
    );
  }

  const s = overview.settings;
  const disconnected = overview.totalCount - overview.connectedCount;
  const processedEvents = Math.max(0, overview.counts.marketplaceEvents - overview.counts.pendingEvents - overview.counts.failedEvents);

  return (
    <>
      <PageHead
        title="Administration"
        sub="Integrations, notification rules, agent settings, policies and marketplace records. Owner: CEO / Technology Administrator."
        actions={
          <Button variant="outline" icon="refresh" loading={refreshing} onClick={() => void load(true)}>Refresh</Button>
        }
      />

      <div style={{ marginBottom: 16 }}>
        <Banner tone="info" icon="shield">
          <b>Simulation notice.</b> Integrations on this page record <b>state only</b>. There is no OAuth exchange, no stored credential and no third-party API call. Every connect or disconnect writes an entry to the append-only audit trail. Live connectors are a production-readiness item (see docs/09).
        </Banner>
      </div>

      {err && <div style={{ marginBottom: 16 }}><Banner tone="error" icon="alert">{err}</Banner></div>}

      {/* ---------- Stat cards ---------- */}
      <div className="grid" style={{ marginBottom: 20 }}>
        <div className="col-3">
          <div className="card stat">
            <div className="stat-top">
              <span className="stat-label">Connected integrations</span>
              <span className="stat-icon tone-indigo"><Icon name="admin" size={18} /></span>
            </div>
            <div className="stat-value">{overview.connectedCount}<small>/ {overview.totalCount}</small></div>
            <div className="stat-foot">{disconnected === 0 ? 'All integrations recorded as connected' : `${disconnected} available to record — state only, not live accounts`}</div>
          </div>
        </div>
        <div className="col-3">
          <div className="card stat">
            <div className="stat-top">
              <span className="stat-label">Pending invitations</span>
              <span className="stat-icon tone-terra"><Icon name="mail" size={18} /></span>
            </div>
            <div className="stat-value">{overview.counts.invitations}</div>
            <div className="stat-foot">One-time activation links issued from Employees</div>
          </div>
        </div>
        <div className="col-3">
          <div className="card stat">
            <div className="stat-top">
              <span className="stat-label">Marketplace events</span>
              <span className="stat-icon tone-violet"><Icon name="projects" size={18} /></span>
            </div>
            <div className="stat-value">{overview.counts.marketplaceEvents}</div>
            <div className="stat-foot">{overview.counts.pendingEvents} received · {processedEvents} processed{overview.counts.failedEvents ? ` · ${overview.counts.failedEvents} failed` : ''}</div>
          </div>
        </div>
        <div className="col-3">
          <div className="card stat">
            <div className="stat-top">
              <span className="stat-label">Failed events</span>
              <span className={`stat-icon ${overview.counts.failedEvents ? 'tone-red' : 'tone-green'}`}><Icon name={overview.counts.failedEvents ? 'alert' : 'check'} size={18} /></span>
            </div>
            <div className="stat-value">{overview.counts.failedEvents}</div>
            <div className="stat-foot">{overview.counts.failedEvents ? 'Webhook events that could not be routed — inspect payloads below' : 'No webhook failures recorded'}</div>
          </div>
        </div>
      </div>

      {/* ---------- Integrations ---------- */}
      <div className="row-between mb-12" style={{ flexWrap: 'wrap' }}>
        <div>
          <div className="card-title" style={{ fontSize: 16 }}>Integrations</div>
          <div className="card-sub">
            {overview.totalCount} connectors across {grouped.length} categories. {canWrite ? 'Connect or disconnect to record the intended state.' : 'Only the CEO or Technology Administrator can change connection state.'}
          </div>
        </div>
        {refreshing && <Spinner />}
      </div>

      <div className="grid" style={{ marginBottom: 24 }}>
        {overview.integrations.map((i) => {
          const connected = i.status === 'CONNECTED';
          return (
            <div className="col-4" key={i.id}>
              <div className="card integration-card" style={{ height: '100%' }}>
                <div className="row-top" style={{ gap: 11 }}>
                  <span className={`ic-ic ${categoryTone(i.category)}`}><Icon name={categoryIcon(i.category)} size={18} /></span>
                  <div className="grow" style={{ minWidth: 0 }}>
                    <div className="row-wrap" style={{ gap: 6 }}>
                      <span className="strong" style={{ fontSize: 14 }}>{i.label}</span>
                    </div>
                    <div className="row-wrap mt-4" style={{ gap: 5 }}>
                      <span className="chip outline">{titleCase(i.category)}</span>
                      <span className="code-tag">{i.provider}</span>
                    </div>
                  </div>
                  <StatusPill status={i.status} />
                </div>

                <div className="kv-grid" style={{ gap: '8px 14px' }}>
                  <div>
                    <div className="caps">Account label</div>
                    <div className="small strong mt-4" style={{ fontWeight: 600, wordBreak: 'break-word' }}>{i.accountLabel || <span className="muted">Not recorded</span>}</div>
                  </div>
                  <div>
                    <div className="caps">State changed</div>
                    <div className="small mt-4" title={i.updatedAt ? fmtDateTime(i.updatedAt) : undefined}>
                      {i.updatedAt ? fmtDateTime(i.updatedAt) : <span className="muted">Never</span>}
                      {i.connectedAt && <div className="xs muted">Connected {fmtRelative(i.connectedAt)}</div>}
                    </div>
                  </div>
                </div>

                {i.scopes.length > 0 && (
                  <div className="row-wrap" style={{ gap: 4 }}>
                    {i.scopes.map((sc) => <span className="code-tag" key={sc}>{sc}</span>)}
                  </div>
                )}

                <div className="row-between" style={{ marginTop: 'auto', paddingTop: 4, gap: 8, flexWrap: 'wrap' }}>
                  <Pill tone="gray" outline title="This pilot records connection state only; no credential is stored and no third-party call is made.">
                    Simulated state
                  </Pill>
                  {canWrite ? (
                    connected ? (
                      <Button
                        size="sm"
                        variant="outline"
                        icon="close"
                        loading={busyProvider === i.provider}
                        disabled={!!busyProvider}
                        onClick={() => void disconnect(i)}
                      >
                        Disconnect
                      </Button>
                    ) : (
                      <Button
                        size="sm"
                        variant="soft"
                        icon="plus"
                        loading={busyProvider === i.provider}
                        disabled={!!busyProvider}
                        onClick={() => openConnect(i)}
                      >
                        Connect
                      </Button>
                    )
                  ) : (
                    <Pill tone="gray" title="Requires admin:write">Read-only</Pill>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* ---------- Rules + settings ---------- */}
      <div className="grid" style={{ marginBottom: 24 }}>
        <div className="col-8">
          <div className="card" style={{ height: '100%' }}>
            <div className="card-head">
              <div>
                <div className="card-title">Automation &amp; notification rules</div>
                <div className="card-sub">How the platform escalates work. Channels shown are the designed delivery matrix.</div>
              </div>
              <Pill tone="gray" outline>Documented rules</Pill>
            </div>
            <div className="card-body">
              <div className="table-wrap">
                <table className="table compact">
                  <thead>
                    <tr>
                      <th>Trigger</th>
                      <th>Rule</th>
                      <th>Channels</th>
                    </tr>
                  </thead>
                  <tbody>
                    {overview.rules.map((r) => (
                      <tr key={r.trigger}>
                        <td className="cell-main">{r.trigger}</td>
                        <td>{r.rule}</td>
                        <td>
                          <div className="row-wrap" style={{ gap: 4 }}>
                            {r.channels.split(/\s*\+\s*/).map((ch) => (
                              <span className="chip" key={ch}>{ch}</span>
                            ))}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
            <div className="card-foot">
              In-app notifications are live in this pilot. Email, SMS and WhatsApp channels are recorded in the notification log only — no external message is sent (simulated delivery).
            </div>
          </div>
        </div>

        <div className="col-4">
          <div className="card" style={{ height: '100%' }}>
            <div className="card-head">
              <div>
                <div className="card-title">Platform settings</div>
                <div className="card-sub">Read-only environment defaults for the pilot.</div>
              </div>
            </div>
            <div className="card-body">
              <div className="col gap-12">
                <KV k="Timezone" v={s.timezone} />
                <KV k="Currency" v={s.currency} />
                <KV k="Simulated email provider" v={<span className="code-tag">{s.emailProvider || 'mock'}</span>} />
                <KV
                  k="Agent email review gate"
                  v={<Pill tone={s.agentEmailGate ? 'green' : 'amber'} dot>{s.agentEmailGate ? 'On by default' : 'Off by default'}</Pill>}
                />
                <KV k="Agent finance authority limit" v={fmtKes(s.agentFinanceLimitKes)} />
                <KV k="Timesheet tolerance (R-2)" v={`±${s.timesheetTolerancePct}% of scheduled hours`} />
              </div>
            </div>
            <div className="card-foot">
              Set through the backend <span className="mono">.env</span> (<span className="mono">AGENT_EMAIL_GATE</span>, <span className="mono">AGENT_FINANCE_LIMIT_KES</span>, <span className="mono">TIMESHEET_TOLERANCE_PCT</span>). Changing them requires a restart and is not exposed in the UI.
            </div>
          </div>
        </div>
      </div>

      {/* ---------- Policies ---------- */}
      <div className="card" style={{ marginBottom: 24 }}>
        <div className="card-head">
          <div>
            <div className="card-title">Policies</div>
            <div className="card-sub">Versioned policy register acknowledged by staff. Summaries only in this pilot.</div>
          </div>
          <Pill tone="indigo">{overview.policies.length} policies</Pill>
        </div>
        <div className="card-body" style={{ paddingTop: 8 }}>
          {overview.policies.length === 0 ? (
            <Empty icon="file" title="No policies published" text="The policy register is empty." />
          ) : (
            overview.policies.map((p) => (
              <div className="list-row" key={p.id} style={{ alignItems: 'flex-start' }}>
                <span className="stat-icon tone-indigo" style={{ width: 34, height: 34, borderRadius: 10 }}><Icon name="file" size={16} /></span>
                <div className="grow" style={{ minWidth: 0 }}>
                  <div className="row-wrap" style={{ gap: 6 }}>
                    <span className="strong" style={{ fontSize: 13.5 }}>{p.name}</span>
                    <span className="chip outline">{p.version}</span>
                  </div>
                  <div className="small muted mt-4" style={{ lineHeight: 1.55 }}>{p.summary}</div>
                </div>
              </div>
            ))
          )}
        </div>
        <div className="card-foot">
          Policy acknowledgement tracking (per-employee sign-off) is a production-readiness item and is not yet implemented in this pilot.
        </div>
      </div>

      {/* ---------- Marketplace events + finance records ---------- */}
      <div className="grid">
        <div className="col-7">
          <div className="card" style={{ height: '100%' }}>
            <div className="card-head">
              <div>
                <div className="card-title">Marketplace events</div>
                <div className="card-sub">
                  Inbound webhooks from the marketplace (orders, listings, bookings, vendors). The marketplace owns these commercial records.
                </div>
              </div>
              <Pill tone="violet">{overview.counts.marketplaceEvents} total</Pill>
            </div>
            <div className="card-body">
              {!canEvents ? (
                <Banner tone="warn" icon="lock">Viewing event payloads requires the <span className="mono">marketplace:events</span> permission (Head of Operations or Technology Administrator).</Banner>
              ) : events === null ? (
                <Banner tone="warn" icon="alert">Events could not be loaded. Refresh to try again.</Banner>
              ) : events.length === 0 ? (
                <Empty
                  icon="projects"
                  title="No marketplace events yet"
                  text={<span>The public webhook is <span className="mono">POST /api/v1/webhooks/marketplace</span> with <span className="mono">source</span>, <span className="mono">externalId</span>, <span className="mono">eventType</span> and <span className="mono">payload</span>. Events are de-duplicated by source and external ID, recorded, then routed to a department task.</span>}
                />
              ) : (
                <div className="col gap-8">
                  {events.map((ev) => (
                    <details key={ev.id} className="card" style={{ padding: '10px 13px', borderRadius: 12 }}>
                      <summary style={{ cursor: 'pointer', listStyle: 'none' }}>
                        <div className="row-wrap" style={{ gap: 6 }}>
                          <StatusPill status={ev.status} />
                          <span className="strong small">{humanise(ev.eventType)}</span>
                          <span className="chip outline">{ev.source}</span>
                          <span className="code-tag">{ev.externalId}</span>
                          <span className="xs muted" style={{ marginLeft: 'auto' }}>{fmtDateTime(ev.createdAt)}</span>
                        </div>
                        {ev.processedAt && <div className="xs muted mt-4">Processed {fmtRelative(ev.processedAt)} → routed to a department task</div>}
                      </summary>
                      <div className="mt-8">
                        <div className="caps mb-8" style={{ marginBottom: 5 }}>Payload</div>
                        <pre className="code-block" style={{ margin: 0 }}>{JSON.stringify(ev.payload, null, 2)}</pre>
                      </div>
                    </details>
                  ))}
                </div>
              )}
            </div>
            <div className="card-foot">
              Events are stored in full and are never edited by Suparmall. Failed or unmatched events stay visible here for follow-up.
            </div>
          </div>
        </div>

        <div className="col-5">
          <div className="card" style={{ height: '100%' }}>
            <div className="card-head">
              <div>
                <div className="card-title">Finance requests</div>
                <div className="card-sub">Customer refunds and vendor payouts mirrored from the marketplace record.</div>
              </div>
              <Pill tone="terra">{finance ? finance.length : '—'} records</Pill>
            </div>
            <div className="card-body">
              {!canFinance ? (
                <Banner tone="warn" icon="lock">Finance records are restricted to the CEO and Finance Officers.</Banner>
              ) : finance === null ? (
                <Banner tone="warn" icon="alert">Finance records could not be loaded. Refresh to try again.</Banner>
              ) : finance.length === 0 ? (
                <Empty icon="briefcase" title="No finance requests" text="Refunds and payouts raised by the marketplace appear here once mirrored." />
              ) : (
                <div className="col gap-8">
                  {finance.map((f) => (
                    <div key={f.id} className="card" style={{ padding: '11px 13px', borderRadius: 12, boxShadow: 'none', background: 'var(--surface-2)' }}>
                      <div className="row-wrap" style={{ gap: 6 }}>
                        <span className="code-tag">{f.ref}</span>
                        <Pill tone={f.type === 'REFUND' ? 'terra' : 'violet'} dot>{f.type === 'REFUND' ? 'Customer refund' : f.type === 'PAYOUT' ? 'Vendor payout' : humanise(f.type)}</Pill>
                        <StatusPill status={f.status} />
                      </div>
                      <div className="row-between mt-8" style={{ gap: 8 }}>
                        <span className="strong" style={{ fontSize: 15 }}>{fmtKes(f.amountKes)}</span>
                        <span className="xs muted">{fmtDateTime(f.createdAt)}</span>
                      </div>
                      {f.description && <div className="small muted mt-4" style={{ lineHeight: 1.5 }}>{f.description}</div>}
                    </div>
                  ))}
                </div>
              )}
            </div>
            <div className="card-foot">
              Decisions are made in <Link to="/approvals" className="strong">Approvals</Link> or the <Link to="/agent" className="strong">Agent</Link> queue — never here. The marketplace remains the authoritative commercial record; this platform only mirrors status.
            </div>
          </div>
        </div>
      </div>

      {/* ---------- Connect modal ---------- */}
      <Modal
        open={!!connectTarget}
        onClose={() => { if (!connectBusy) setConnectTarget(null); }}
        title={connectTarget ? `Connect ${connectTarget.label}` : 'Connect integration'}
        sub="This records the intended connection state. No credential is collected and no live third-party call is made."
        footer={
          <>
            <Button variant="ghost" disabled={connectBusy} onClick={() => setConnectTarget(null)}>Cancel</Button>
            <Button variant="primary" icon="check" loading={connectBusy} onClick={() => void submitConnect()}>Record connection</Button>
          </>
        }
      >
        {connectTarget && (
          <form onSubmit={(e) => void submitConnect(e)} className="col gap-12">
            {connectErr && <Banner tone="error" icon="alert">{connectErr}</Banner>}
            <div className="row-wrap" style={{ gap: 6 }}>
              <span className="chip"><Icon name={categoryIcon(connectTarget.category)} size={12} /> {titleCase(connectTarget.category)}</span>
              <span className="code-tag">{connectTarget.provider}</span>
              <Pill tone="gray" outline>Simulated</Pill>
            </div>

            <Field
              label="Account label"
              hint="Shown on the integration card and in the audit entry. Leave blank to use the integration name."
            >
              <Input
                value={accountLabel}
                onChange={(e) => setAccountLabel(e.target.value)}
                placeholder={connectTarget.category === 'email' || connectTarget.category === 'calendar' ? 'operations@suparmall.co.ke' : `e.g. ${connectTarget.label} — Suparmall`}
                maxLength={120}
                autoFocus
                disabled={connectBusy}
              />
            </Field>

            <div className="why-box">
              <b>What this does:</b> marks <b>{connectTarget.label}</b> as CONNECTED with this label, stamps the time and your name on the state change, and writes an <span className="mono">INTEGRATION_CONNECTED</span> audit entry. It does not start an OAuth flow, store a token or send anything.
            </div>

            {connectTarget.scopes.length > 0 && (
              <div>
                <div className="caps" style={{ marginBottom: 6 }}>Scopes a live connector would request</div>
                <div className="row-wrap" style={{ gap: 4 }}>
                  {connectTarget.scopes.map((sc) => <span className="code-tag" key={sc}>{sc}</span>)}
                </div>
              </div>
            )}
            <button type="submit" style={{ display: 'none' }} aria-hidden="true" tabIndex={-1}>Submit</button>
          </form>
        )}
      </Modal>
    </>
  );
}
