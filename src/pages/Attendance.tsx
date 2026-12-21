import { useCallback, useEffect, useMemo, useState } from 'react';
import { api, buildQuery, errorMessage } from '../api';
import { useAuth } from '../auth';
import type { AttendanceRecord, Employee } from '../types';
import { Icon } from '../icons';
import {
  Avatar, Banner, Button, Empty, Field, Input, Loading, PageHead, Pill, Select, StatusPill, useTick, useToast,
} from '../ui';
import { addDays, durationHours, fmtDateOnly, fmtTime, toDateInput } from '../format';

function formatElapsed(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return '0h 00m';
  const totalMins = Math.floor(ms / 60000);
  return `${Math.floor(totalMins / 60)}h ${String(totalMins % 60).padStart(2, '0')}m`;
}

export default function Attendance() {
  const { user } = useAuth();
  const toast = useToast();
  useTick(30000); // keep the "on the clock" elapsed timer fresh

  const [from, setFrom] = useState(() => toDateInput(addDays(new Date(), -13)));
  const [to, setTo] = useState(() => toDateInput());
  const [employeeId, setEmployeeId] = useState('');
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [today, setToday] = useState<{ date: string; record: AttendanceRecord | null } | null>(null);
  const [todayLoading, setTodayLoading] = useState(true);
  const [punchBusy, setPunchBusy] = useState(false);
  const [punchError, setPunchError] = useState<string | null>(null);

  const loadToday = useCallback(async () => {
    try {
      const res = await api.get<{ date: string; record: AttendanceRecord | null }>('/attendance/today');
      setToday(res);
    } catch (err) {
      setPunchError(errorMessage(err));
    } finally {
      setTodayLoading(false);
    }
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.get<{ attendance: AttendanceRecord[] }>(
        `/attendance${buildQuery({ from, to, employeeId: employeeId || undefined })}`,
      );
      setRecords(res.attendance || []);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [from, to, employeeId]);

  useEffect(() => { void loadToday(); }, [loadToday]);
  useEffect(() => { void load(); }, [load]);

  useEffect(() => {
    api.get<{ employees: Employee[] }>('/employees')
      .then((res) => setEmployees(res.employees || []))
      .catch(() => { /* directory optional */ });
  }, []);

  const punch = async (action: 'check-in' | 'check-out') => {
    setPunchBusy(true);
    setPunchError(null);
    try {
      await api.post(`/attendance/${action}`, {});
      toast.push('success', action === 'check-in' ? 'Checked in. Have a productive day.' : 'Checked out. Remember to file your daily report.');
      await loadToday();
      await load();
    } catch (err) {
      setPunchError(errorMessage(err));
      toast.push('error', errorMessage(err));
      await loadToday();
    } finally {
      setPunchBusy(false);
    }
  };

  const errCode = punchError && /already|no check-in/i.test(punchError) ? true : undefined;
  void errCode;

  const stats = useMemo(() => {
    const present = records.filter((r) => !!r.checkInAt);
    const totalMs = records.reduce((acc, r) => {
      if (!r.checkInAt || !r.checkOutAt) return acc;
      const ms = new Date(r.checkOutAt).getTime() - new Date(r.checkInAt).getTime();
      return acc + (Number.isFinite(ms) && ms > 0 ? ms : 0);
    }, 0);
    const days = new Set(present.map((r) => r.workDate)).size;
    const people = new Set(records.map((r) => r.employeeId)).size;
    return { present: present.length, days, people, hours: formatElapsed(totalMs) };
  }, [records]);

  const record = today?.record || null;
  const checkedIn = !!record?.checkInAt;
  const checkedOut = !!record?.checkOutAt;
  const elapsedMs = checkedIn && !checkedOut && record?.checkInAt
    ? Date.now() - new Date(record.checkInAt).getTime()
    : 0;
  const todayLabel = new Date(`${today?.date || toDateInput()}T00:00:00`).toLocaleDateString('en-KE', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
  });
  const isMe = (r: AttendanceRecord) => r.employeeId === user?.id;

  return (
    <div>
      <PageHead
        title="Attendance"
        sub="One check-in and check-out per working day. Attendance is an operational signal — it is not payroll and does not replace leave or timesheets."
      />

      {error && <div className="mb-12"><Banner tone="error">{error}</Banner></div>}

      {/* Own punch card */}
      <div className="card card-pad mb-16">
        <div className="row-between" style={{ alignItems: 'flex-start', gap: 16, flexWrap: 'wrap' }}>
          <div className="row" style={{ gap: 13, alignItems: 'flex-start' }}>
            <span className="stat-icon tone-indigo" style={{ width: 42, height: 42 }}><Icon name="attendance" size={20} /></span>
            <div>
              <div className="card-title">My day · {todayLabel}</div>
              {todayLoading ? (
                <div className="small muted mt-4">Checking today's attendance…</div>
              ) : !checkedIn ? (
                <div className="small muted mt-4">You have not checked in yet. Your attendance record starts the moment you check in.</div>
              ) : !checkedOut ? (
                <div className="small mt-4">
                  <span className="strong">Checked in at {fmtTime(record?.checkInAt)}</span>
                  <span className="muted"> · on the clock for </span>
                  <span className="strong" style={{ color: 'var(--indigo)' }}>{formatElapsed(elapsedMs)}</span>
                </div>
              ) : (
                <div className="small mt-4">
                  <span className="strong">Checked in {fmtTime(record?.checkInAt)}</span>
                  <span className="muted"> → </span>
                  <span className="strong">checked out {fmtTime(record?.checkOutAt)}</span>
                  <span className="muted"> · worked </span>
                  <span className="strong" style={{ color: 'var(--green)' }}>{durationHours(record?.checkInAt, record?.checkOutAt)}</span>
                </div>
              )}
              {record?.status && (
                <div className="row-wrap mt-8" style={{ gap: 6 }}>
                  <StatusPill status={record.status} />
                  {record.notes && <span className="xs muted">{record.notes}</span>}
                </div>
              )}
            </div>
          </div>

          <div className="row-wrap" style={{ gap: 8 }}>
            {!checkedIn && (
              <Button variant="primary" icon="play" loading={punchBusy} disabled={todayLoading} onClick={() => void punch('check-in')}>Check in</Button>
            )}
            {checkedIn && !checkedOut && (
              <Button variant="primary" icon="check" loading={punchBusy} onClick={() => void punch('check-out')}>Check out</Button>
            )}
            {checkedOut && (
              <Pill tone="green" dot>Day complete</Pill>
            )}
          </div>
        </div>
        {punchError && <div className="mt-12"><Banner tone="warn">{punchError}</Banner></div>}
      </div>

      {/* Summary cards */}
      <div className="grid mb-16">
        {[
          { label: 'Attendance records', value: stats.present, sub: `${stats.people} ${stats.people === 1 ? 'person' : 'people'} · ${from} → ${to}`, icon: 'attendance', tone: 'indigo' },
          { label: 'Person-days present', value: stats.days, sub: 'Distinct work dates with a check-in', icon: 'calendar', tone: 'cyan' },
          { label: 'Hours logged', value: stats.hours, sub: 'From completed check-in / check-out pairs', icon: 'clock', tone: 'green' },
          { label: 'Awaiting check-out', value: records.filter((r) => r.checkInAt && !r.checkOutAt && r.workDate === toDateInput()).length, sub: 'Still on the clock today', icon: 'alert', tone: 'amber' },
        ].map((s) => (
          <div className="col-3" key={s.label}>
            <div className="card stat">
              <div className="stat-top">
                <span className="stat-label">{s.label}</span>
                <span className={`stat-icon tone-${s.tone}`}><Icon name={s.icon} size={17} /></span>
              </div>
              <div className="stat-value">{s.value}</div>
              <div className="stat-foot">{s.sub}</div>
            </div>
          </div>
        ))}
      </div>

      {/* Filters */}
      <div className="filter-bar">
        <Field label="From" className="mb-0">
          <Input type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} style={{ width: 160 }} />
        </Field>
        <Field label="To" className="mb-0">
          <Input type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} style={{ width: 160 }} />
        </Field>
        <Field label="Employee" className="mb-0">
          <Select value={employeeId} onChange={(e) => setEmployeeId(e.target.value)} style={{ width: 230 }}>
            <option value="">Everyone in my scope</option>
            {employees.map((emp) => <option key={emp.id} value={emp.id}>{emp.name}</option>)}
            {employeeId && !employees.some((e) => e.id === employeeId) && <option value={employeeId}>Selected employee</option>}
          </Select>
        </Field>
        <span className="grow" />
        <div className="row" style={{ gap: 6, alignSelf: 'flex-end' }}>
          <Button variant="ghost" size="sm" onClick={() => { const t = toDateInput(); setFrom(toDateInput(addDays(new Date(), -6))); setTo(t); setEmployeeId(''); }}>Last 7 days</Button>
          <Button variant="ghost" size="sm" onClick={() => { const d = new Date(); const first = new Date(d.getFullYear(), d.getMonth(), 1); setFrom(toDateInput(first)); setTo(toDateInput(d)); }}>This month</Button>
        </div>
      </div>

      {loading && records.length === 0 ? (
        <div className="card"><Loading label="Loading attendance…" /></div>
      ) : records.length === 0 ? (
        <div className="card">
          <Empty icon="attendance" title="No attendance records in this range" text="Adjust the dates or employee filter. Records appear as soon as someone checks in." />
        </div>
      ) : (
        <div className="card">
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Work date</th>
                  <th>Employee</th>
                  <th>Check in</th>
                  <th>Check out</th>
                  <th>Hours</th>
                  <th>Status</th>
                  <th>Notes</th>
                </tr>
              </thead>
              <tbody>
                {records.map((r) => (
                  <tr key={r.id}>
                    <td className="nowrap"><span className="small strong">{fmtDateOnly(r.workDate)}</span></td>
                    <td>
                      <div className="row" style={{ gap: 8 }}>
                        <Avatar name={r.employeeName || '?'} size="xs" />
                        <div style={{ minWidth: 0 }}>
                          <div className="cell-main truncate">{r.employeeName || '—'}{isMe(r) ? ' (you)' : ''}</div>
                        </div>
                      </div>
                    </td>
                    <td className="small">{r.checkInAt ? fmtTime(r.checkInAt) : <span className="muted">—</span>}</td>
                    <td className="small">{r.checkOutAt ? fmtTime(r.checkOutAt) : <span className="muted">Still on the clock</span>}</td>
                    <td className="small strong">{durationHours(r.checkInAt, r.checkOutAt)}</td>
                    <td><StatusPill status={r.status} /></td>
                    <td className="small muted" style={{ maxWidth: 220 }}>{r.notes || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <div className="mt-16">
        <Banner tone="info">
          <b>Independent records.</b> Attendance shows when someone was on the clock. Timesheets allocate hours to tasks and follow Rule R-2 (±15% tolerance); leave follows Rule R-1 (balance and cover). None of them overwrite the others.
        </Banner>
      </div>
    </div>
  );
}
