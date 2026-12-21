import { useCallback, useEffect, useMemo, useState } from 'react';
import { api, buildQuery, errorMessage } from '../api';
import type { AuditEntry } from '../types';
import { Icon } from '../icons';
import { Banner, Button, Empty, Loading, PageHead, SearchInput, Select, useToast } from '../ui';
import { fmtDateTime, fmtRelative } from '../format';

const ENTITY_TYPES = [
  '', 'task', 'task_review', 'leave_request', 'timesheet', 'employee', 'invitation', 'field_visit', 'daily_report',
  'calendar_event', 'message_thread', 'agent_run', 'agent_action', 'finance_request', 'integration',
  'marketplace_event', 'attendance', 'department', 'project', 'account', 'session',
];

function dotColor(action: string): string {
  const a = action.toUpperCase();
  if (/(APPROVED|COMPLETED|SENT|ACTIVATED|CONNECTED|ACCEPTED|CHECKED_IN|EXECUTED)/.test(a)) return 'var(--green)';
  if (/(REJECTED|FAILED|CANCELLED|SUSPENDED|REVOKED|LOCKED|ERROR|HELD)/.test(a)) return 'var(--red)';
  if (/(ESCALATED|OVERDUE|EXCEPTION|R2|MISMATCH|HELD)/.test(a)) return 'var(--amber)';
  if (/(AGENT|EMAIL|AI_)/.test(a)) return 'var(--terra)';
  if (/(CHECK_IN|CHECK_OUT|ATTENDANCE)/.test(a)) return 'var(--cyan)';
  return 'var(--indigo)';
}

export default function Audit() {
  const toast = useToast();
  const [q, setQ] = useState('');
  const [query, setQuery] = useState('');
  const [entityType, setEntityType] = useState('');
  const [entries, setEntries] = useState<AuditEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  // Debounce the search box so typing does not hammer the API.
  useEffect(() => {
    const id = window.setTimeout(() => setQuery(q.trim()), 260);
    return () => window.clearTimeout(id);
  }, [q]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.get<{ entries: AuditEntry[] }>(
        `/audit${buildQuery({ q: query || undefined, entityType: entityType || undefined, limit: 200 })}`,
      );
      setEntries(res.entries || []);
    } catch (err) {
      setError(errorMessage(err));
      setEntries([]);
    } finally {
      setLoading(false);
    }
  }, [query, entityType, reloadKey]);

  useEffect(() => { void load(); }, [load]);

  const actionsSummary = useMemo(() => {
    const distinct = new Set(entries.map((e) => e.action));
    const actors = new Set(entries.map((e) => e.actorName || 'System'));
    return { distinct: distinct.size, actors: actors.size };
  }, [entries]);

  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.push('success', 'Copied to clipboard.');
    } catch {
      toast.push('error', 'Clipboard is not available in this browser.');
    }
  };

  return (
    <div>
      <PageHead
        title="Audit Trail"
        sub="Append-only record of every material change: assignments, approvals, exceptions, agent actions, simulated dispatches and security events. Entries can never be edited or deleted."
        actions={<Button variant="outline" icon="refresh" loading={loading} onClick={() => setReloadKey((k) => k + 1)}>Refresh</Button>}
      />

      {error && <div className="mb-12"><Banner tone="error">{error}</Banner></div>}

      <div className="mb-16">
        <Banner tone="info">
          <b>Append-only by design.</b> Every write in the system records who did what, to which record, when, and why. Showing the latest 200 matching entries — {actionsSummary.distinct} distinct action type{actionsSummary.distinct === 1 ? '' : 's'} from {actionsSummary.actors} actor{actionsSummary.actors === 1 ? '' : 's'} in this view.
        </Banner>
      </div>

      <div className="filter-bar">
        <SearchInput value={q} onChange={setQ} placeholder="Search action, summary or actor…" />
        <Select value={entityType} onChange={(e) => setEntityType(e.target.value)} style={{ width: 220 }} aria-label="Filter by entity type">
          {ENTITY_TYPES.map((t) => (
            <option key={t || 'all'} value={t}>{t ? t.replaceAll('_', ' ') : 'All entity types'}</option>
          ))}
        </Select>
        {(q || entityType) && (
          <Button variant="ghost" size="sm" icon="x" onClick={() => { setQ(''); setEntityType(''); }}>Clear filters</Button>
        )}
        <span className="grow" />
        <span className="small muted">{entries.length} entr{entries.length === 1 ? 'y' : 'ies'}</span>
      </div>

      {loading && entries.length === 0 ? (
        <div className="card"><Loading label="Loading audit trail…" /></div>
      ) : entries.length === 0 ? (
        <div className="card">
          <Empty
            icon="audit" title="No audit entries match"
            text={q || entityType ? 'Try a broader search term or clear the entity filter.' : 'As people use the system, every change will be recorded here.'}
            action={(q || entityType) ? <Button variant="outline" size="sm" onClick={() => { setQ(''); setEntityType(''); }}>Clear filters</Button> : undefined}
          />
        </div>
      ) : (
        <div className="card" style={{ opacity: loading ? 0.65 : 1, transition: 'opacity 160ms ease' }}>
          {entries.map((e) => {
            const metaKeys = e.meta && typeof e.meta === 'object' ? Object.keys(e.meta) : [];
            return (
              <div key={e.id} style={{ display: 'flex', gap: 12, padding: '13px 16px', borderBottom: '1px solid var(--border)', alignItems: 'flex-start' }}>
                <span style={{ width: 9, height: 9, borderRadius: '50%', background: dotColor(e.action), flex: 'none', marginTop: 6, boxShadow: '0 0 0 3px var(--surface), 0 0 0 4px var(--border)' }} />
                <div className="grow" style={{ minWidth: 0 }}>
                  <div className="row-wrap" style={{ gap: 6, alignItems: 'center' }}>
                    <span className="code-tag">{e.action.replaceAll('_', ' ')}</span>
                    <span className="small strong">{e.actorName || 'System'}</span>
                    <span className="xs muted" title={fmtDateTime(e.createdAt)}>· {fmtDateTime(e.createdAt)} ({fmtRelative(e.createdAt)})</span>
                  </div>
                  <div className="small mt-4" style={{ lineHeight: 1.55 }}>{e.summary}</div>
                  <div className="row-wrap xs muted mt-4" style={{ gap: 6 }}>
                    <span>{e.entityType ? e.entityType.replaceAll('_', ' ') : 'record'}</span>
                    {e.entityId && (
                      <>
                        <span>·</span>
                        <span className="mono">{e.entityId}</span>
                        <button type="button" className="link-btn xs" onClick={() => void copy(e.entityId as string)} title="Copy record ID">
                          <Icon name="copy" size={11} />
                        </button>
                      </>
                    )}
                  </div>
                  {metaKeys.length > 0 && (
                    <details className="mt-8">
                      <summary className="xs" style={{ cursor: 'pointer', color: 'var(--indigo)', fontWeight: 650 }}>
                        View metadata ({metaKeys.length} field{metaKeys.length === 1 ? '' : 's'})
                      </summary>
                      <pre className="code-block mt-8">{JSON.stringify(e.meta, null, 2)}</pre>
                    </details>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
