import { useCallback, useEffect, useMemo, useState } from 'react';
import { api, errorCode, errorMessage } from '../api';
import { useAuth } from '../auth';
import type { DailyReport } from '../types';
import { Icon } from '../icons';
import {
  Avatar, Banner, Button, Empty, Field, Input, Loading, PageHead, Pill, PillTabs, Textarea, useToast,
} from '../ui';
import { fmtDateOnly, fmtDateTime, fmtTime } from '../format';

interface MissingEmployee {
  id: string;
  name: string;
  title: string;
  email: string;
  department_name: string | null;
}

interface HistoryFilter { key: 'all' | 'mine' | 'with-blockers' | 'urgent'; label: string }

export default function DailyReportsPage() {
  const { user } = useAuth();
  const toast = useToast();

  const [today, setToday] = useState<{ date: string; report: DailyReport | null } | null>(null);
  const [history, setHistory] = useState<DailyReport[]>([]);
  const [missing, setMissing] = useState<{ date: string; missing: MissingEmployee[] } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<HistoryFilter['key']>('all');
  const [search, setSearch] = useState('');

  const [completed, setCompleted] = useState('');
  const [blockers, setBlockers] = useState('');
  const [urgent, setUrgent] = useState('');
  const [hours, setHours] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    try {
      const todayRes = await api.get<{ date: string; report: DailyReport | null }>('/daily-reports/today');
      setToday(todayRes);
      const [histRes, missRes] = await Promise.all([
        api.get<{ reports: DailyReport[] }>('/daily-reports').catch(() => ({ reports: [] as DailyReport[] })),
        api.get<{ date: string; missing: MissingEmployee[] }>(`/daily-reports/missing?date=${encodeURIComponent(todayRes.date)}`)
          .catch(() => ({ date: todayRes.date, missing: [] as MissingEmployee[] })),
      ]);
      setHistory(histRes.reports || []);
      setMissing(missRes);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const submit = async () => {
    setFormError(null);
    if (!completed.trim()) { setFormError('Describe what you completed today before filing the report.'); return; }
    if (hours !== '' && (!Number.isFinite(Number(hours)) || Number(hours) < 0 || Number(hours) > 24)) {
      setFormError('Hours worked today must be a number between 0 and 24.'); return;
    }
    setBusy(true);
    try {
      const res = await api.post<{ report: DailyReport }>('/daily-reports', {
        reportDate: today?.date,
        completed: completed.trim(),
        blockers: blockers.trim() || undefined,
        urgent: urgent.trim() || undefined,
        hours: hours === '' ? undefined : Number(hours),
      });
      setToday((prev) => ({ date: prev?.date || res.report.reportDate, report: res.report }));
      setCompleted(''); setBlockers(''); setUrgent(''); setHours('');
      toast.push('success', 'Daily report filed. Your manager can now see today’s progress.');
      await load();
    } catch (err) {
      if (errorCode(err) === 'REPORT_EXISTS') {
        setFormError('A report for today already exists. Reports are one per person per day and cannot be edited — add anything new to tomorrow’s report.');
        await load();
      } else {
        setFormError(errorMessage(err));
      }
    } finally {
      setBusy(false);
    }
  };

  const counts = useMemo(() => ({
    all: history.length,
    mine: history.filter((r) => r.employeeId === user?.id).length,
    blockers: history.filter((r) => !!r.blockers).length,
    urgent: history.filter((r) => !!r.urgent).length,
  }), [history, user?.id]);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return history.filter((r) => {
      if (filter === 'mine' && r.employeeId !== user?.id) return false;
      if (filter === 'with-blockers' && !r.blockers) return false;
      if (filter === 'urgent' && !r.urgent) return false;
      if (q) {
        const hay = `${r.employeeName || ''} ${r.completed} ${r.blockers || ''} ${r.urgent || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [history, filter, search, user?.id]);

  const filed = !!today?.report;
  const report = today?.report;

  return (
    <div>
      <PageHead
        title="Daily Reports"
        sub="One short report per person per working day: what you completed, what is blocking you, and anything urgent. Urgent items notify your manager immediately."
        actions={
          <Button variant="outline" icon="refresh" onClick={() => { setLoading(true); void load(); }}>Refresh</Button>
        }
      />

      {error && <div className="mb-12"><Banner tone="error">{error}</Banner></div>}

      <div className="grid mb-16">
        <div className="col-7 stack">
          <div className="card">
            <div className="card-head" style={{ paddingBottom: 0 }}>
              <div>
                <div className="card-title">Today’s report — {fmtDateOnly(today?.date)}</div>
                <div className="card-sub">End-of-day check-in for {user?.preferredName || user?.name}. One submission per day.</div>
              </div>
              {today && (filed ? <Pill tone="green" dot>Filed</Pill> : <Pill tone="amber" dot>Not filed yet</Pill>)}
            </div>

            {loading && !today ? (
              <Loading label="Loading today’s report…" />
            ) : filed && report ? (
              <div className="card-body col gap-12">
                <Banner tone="success">
                  <b>Report filed at {fmtTime(report.createdAt)}.</b> Today’s report is recorded and cannot be edited; mention anything new in tomorrow’s report.
                </Banner>
                <div className="why-box">
                  <div className="caps mb-8">Completed today</div>
                  <div className="pre" style={{ color: 'var(--text)' }}>{report.completed}</div>
                </div>
                <div className="form-grid">
                  <div>
                    <div className="caps mb-8">Blockers</div>
                    <div className="small" style={{ color: report.blockers ? 'var(--text)' : 'var(--muted)', whiteSpace: 'pre-wrap', lineHeight: 1.55 }}>
                      {report.blockers || 'None reported.'}
                    </div>
                  </div>
                  <div>
                    <div className="caps mb-8">Urgent</div>
                    <div className="small" style={{ color: report.urgent ? 'var(--text)' : 'var(--muted)', whiteSpace: 'pre-wrap', lineHeight: 1.55 }}>
                      {report.urgent || 'Nothing urgent.'}
                    </div>
                  </div>
                </div>
                <div className="row-wrap" style={{ gap: 6 }}>
                  <Pill tone="gray">{report.hours !== null && report.hours !== undefined ? `${report.hours}h worked` : 'Hours not stated'}</Pill>
                  {report.blockers && <Pill tone="amber" dot>Has blockers</Pill>}
                  {report.urgent && <Pill tone="terra" dot>Urgent escalated</Pill>}
                </div>
              </div>
            ) : (
              <div className="card-body col gap-12">
                <Banner tone={formError ? 'error' : 'info'}>
                  {formError || 'You have not filed a report for today yet. It takes about two minutes and helps your manager unblock work early.'}
                </Banner>
                <Field label="What did you complete today?" required hint="Be specific: tasks, refs and outcomes.">
                  <Textarea rows={4} value={completed} onChange={(e) => setCompleted(e.target.value)} placeholder="e.g. Closed TASK-1014 vendor onboarding checklist; completed 3 follow-up calls; drafted the weekly stock variance note." />
                </Field>
                <div className="form-grid">
                  <Field label="Blockers" hint="Anything stopping or slowing your work? Leave blank if none.">
                    <Textarea rows={3} value={blockers} onChange={(e) => setBlockers(e.target.value)} placeholder="e.g. Waiting on finance approval for the Kariobangi payout." />
                  </Field>
                  <Field label="Urgent" hint="Urgent items are sent to your manager as an escalation notification.">
                    <Textarea rows={3} value={urgent} onChange={(e) => setUrgent(e.target.value)} placeholder="e.g. Customer escalation at Sarit branch needs a decision tomorrow morning." />
                  </Field>
                </div>
                <Field label="Hours worked today (optional)" hint="A number between 0 and 24. Your timesheet remains the formal record of hours by task.">
                  <Input type="number" min={0} max={24} step={0.5} value={hours} onChange={(e) => setHours(e.target.value)} placeholder="e.g. 8" style={{ maxWidth: 180 }} />
                </Field>
                <div className="row-between" style={{ flexWrap: 'wrap', gap: 8 }}>
                  <span className="xs muted">Submitting locks today’s report. Future dates are not accepted.</span>
                  <Button variant="primary" icon="send" loading={busy} onClick={() => void submit()}>File today’s report</Button>
                </div>
              </div>
            )}
          </div>

          <Banner tone="info">
            <b>Why daily reports matter.</b> Reports give managers a daily view of progress and blockers, feed the weekly reports, and trigger an immediate escalation notification whenever an urgent item is raised.
          </Banner>
        </div>

        <div className="col-5 stack">
          <div className="card card-pad">
            <div className="row-between">
              <div>
                <div className="card-title">Yet to file today</div>
                <div className="card-sub">{fmtDateOnly(missing?.date || today?.date)} · active staff in your scope</div>
              </div>
              <Pill tone={(missing?.missing.length || 0) > 0 ? 'amber' : 'green'} dot>{missing?.missing.length || 0}</Pill>
            </div>
            <div className="mt-12">
              {!missing ? (
                <div className="small muted">Loading…</div>
              ) : missing.missing.length === 0 ? (
                <div className="small muted">Everyone in your scope has filed a report for this date.</div>
              ) : (
                <div className="check-list">
                  {missing.missing.map((m) => (
                    <div key={m.id} className="list-row" style={{ padding: '8px 0' }}>
                      <Avatar name={m.name} size="sm" />
                      <div className="grow" style={{ minWidth: 0 }}>
                        <div className="small strong truncate">{m.name}</div>
                        <div className="xs muted truncate">{m.title}{m.department_name ? ` · ${m.department_name}` : ''}</div>
                      </div>
                      <Pill tone="amber" outline>No report</Pill>
                    </div>
                  ))}
                </div>
              )}
            </div>
            {missing && missing.missing.length > 0 && (
              <div className="xs muted mt-12">
                This list covers the employees you are allowed to see. It updates as reports are filed.
              </div>
            )}
          </div>

          <div className="card card-pad">
            <div className="card-title">Filing tips</div>
            <div className="check-list mt-12">
              {[
                'Write outcomes, not activity: what actually moved today?',
                'Flag blockers the same day so they can be cleared early.',
                'Use Urgent only for items that truly need a manager today.',
                'Hours here are informational; your weekly timesheet is the record of time by task.',
              ].map((t) => (
                <div className="check-row" key={t}>
                  <span className="ck ok"><Icon name="check" size={12} /></span>
                  <span>{t}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className="card">
        <div className="card-head">
          <div>
            <div className="card-title">Report history</div>
            <div className="card-sub">Latest reports in your scope. {history.length} report(s) loaded.</div>
          </div>
          <div className="row-wrap" style={{ gap: 8 }}>
            <div className="input-icon">
              <Icon name="search" size={15} />
              <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search people, completions, blockers…" style={{ width: 280, maxWidth: '100%' }} aria-label="Search reports" />
            </div>
          </div>
        </div>
        <div style={{ padding: '12px 20px 0' }}>
          <PillTabs
            value={filter}
            onChange={setFilter}
            tabs={[
              { id: 'all', label: 'Everyone', count: counts.all },
              { id: 'mine', label: 'Mine', count: counts.mine },
              { id: 'with-blockers', label: 'With blockers', count: counts.blockers },
              { id: 'urgent', label: 'Urgent', count: counts.urgent },
            ]}
          />
        </div>
        <div className="card-body">
          {loading && history.length === 0 ? (
            <Loading label="Loading report history…" />
          ) : visible.length === 0 ? (
            <Empty
              icon="daily-reports"
              title={history.length === 0 ? 'No daily reports yet' : 'No reports match this view'}
              text={history.length === 0
                ? 'Filed daily reports from you and your team will appear here.'
                : 'Try a different filter or clear the search box.'}
              action={history.length > 0 ? <Button variant="outline" size="sm" onClick={() => { setFilter('all'); setSearch(''); }}>Clear filters</Button> : undefined}
            />
          ) : (
            <div className="col gap-12">
              {visible.map((r) => {
                const own = r.employeeId === user?.id;
                return (
                  <div key={r.id} style={{ padding: '13px 15px', border: '1px solid var(--border)', borderRadius: 'var(--radius)', background: r.urgent ? 'linear-gradient(90deg, var(--terra-soft), transparent 55%)' : 'var(--surface)' }}>
                    <div className="row-between" style={{ alignItems: 'flex-start', flexWrap: 'wrap', gap: 8 }}>
                      <div className="row" style={{ gap: 9, minWidth: 0 }}>
                        <Avatar name={r.employeeName || '?'} size="sm" />
                        <div style={{ minWidth: 0 }}>
                          <div className="row-wrap" style={{ gap: 6 }}>
                            <span className="strong small">{own ? 'You' : (r.employeeName || 'Employee')}</span>
                            <Pill tone="indigo" outline>{fmtDateOnly(r.reportDate)}</Pill>
                            {r.urgent && <Pill tone="terra" dot>Urgent</Pill>}
                            {r.blockers && <Pill tone="amber" dot>Blocker</Pill>}
                            {r.hours !== null && r.hours !== undefined && <Pill tone="gray">{r.hours}h</Pill>}
                          </div>
                          <div className="xs muted mt-4">Filed {fmtDateTime(r.createdAt)}</div>
                        </div>
                      </div>
                    </div>
                    <div className="small mt-8" style={{ lineHeight: 1.55, whiteSpace: 'pre-wrap', color: 'var(--text)' }}>{r.completed}</div>
                    {(r.blockers || r.urgent) && (
                      <div className="form-grid mt-12" style={{ gap: '8px 16px' }}>
                        {r.blockers && (
                          <div className="why-box" style={{ borderStyle: 'solid' }}>
                            <div className="caps mb-8" style={{ color: 'var(--amber)' }}>Blocker</div>
                            <div className="pre">{r.blockers}</div>
                          </div>
                        )}
                        {r.urgent && (
                          <div className="why-box" style={{ borderStyle: 'solid', background: 'var(--terra-soft)' }}>
                            <div className="caps mb-8" style={{ color: 'var(--terra)' }}>Urgent</div>
                            <div className="pre">{r.urgent}</div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
