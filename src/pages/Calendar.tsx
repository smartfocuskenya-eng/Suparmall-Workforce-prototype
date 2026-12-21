import { useCallback, useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { api, buildQuery, errorMessage } from '../api';
import { useAuth } from '../auth';
import type { CalendarEvent, Employee } from '../types';
import { Icon } from '../icons';
import {
  Banner, Button, Empty, Field, Input, Loading, Modal, PageHead, Pill, Select, StatusPill, Textarea, useToast,
} from '../ui';
import { addDays, fmtTime, humanise, toDateInput } from '../format';

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

const EVENT_TYPES = [
  { id: 'MEETING', label: 'Meeting', color: '#3550dc' },
  { id: 'APPOINTMENT', label: 'Appointment', color: '#fd5812' },
  { id: 'FIELD_VISIT', label: 'Field visit', color: '#0bb64b' },
  { id: 'TASK_DEADLINE', label: 'Task deadline', color: '#e5484d' },
  { id: 'LEAVE', label: 'Leave', color: '#7a5af8' },
  { id: 'REMINDER', label: 'Reminder', color: '#e89b0c' },
  { id: 'INTERNAL', label: 'Internal', color: '#0b9fc0' },
];

const typeLabel = (t: string) => EVENT_TYPES.find((x) => x.id === t)?.label || humanise(t);
const typeColor = (t: string) => EVENT_TYPES.find((x) => x.id === t)?.color || '#8b93a7';

interface EventForm {
  title: string;
  type: string;
  date: string;
  startTime: string;
  endTime: string;
  allDay: boolean;
  location: string;
  notes: string;
  travelMinutes: string;
  attendeeIds: string[];
}

const makeForm = (date: string): EventForm => ({
  title: '', type: 'MEETING', date, startTime: '09:00', endTime: '10:00', allDay: false,
  location: '', notes: '', travelMinutes: '', attendeeIds: [],
});

export default function CalendarPage() {
  const { user, can } = useAuth();
  const toast = useToast();
  const canWrite = can('calendar:write');
  const role = user?.role || '';
  const seesEverything = ['ceo', 'ops_head', 'hr', 'finance'].includes(role);

  const [cursor, setCursor] = useState<Date>(() => {
    const n = new Date();
    return new Date(n.getFullYear(), n.getMonth(), 1);
  });
  const [selected, setSelected] = useState<string>(() => toDateInput());
  const [typeFilter, setTypeFilter] = useState('');
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState<EventForm>(() => makeForm(toDateInput()));
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [cancellingId, setCancellingId] = useState<string | null>(null);

  const gridDays = useMemo(() => {
    const first = new Date(cursor.getFullYear(), cursor.getMonth(), 1);
    const offset = (first.getDay() + 6) % 7; // Monday-first grid
    const start = addDays(first, -offset);
    return Array.from({ length: 42 }, (_, i) => addDays(start, i));
  }, [cursor]);

  const rangeStart = useMemo(() => {
    const d = new Date(gridDays[0]);
    d.setHours(0, 0, 0, 0);
    return d.toISOString();
  }, [gridDays]);

  const rangeEnd = useMemo(() => {
    const d = new Date(gridDays[41]);
    d.setHours(23, 59, 59, 999);
    return d.toISOString();
  }, [gridDays]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.get<{ events: CalendarEvent[] }>(
        `/calendar${buildQuery({ from: rangeStart, to: rangeEnd, type: typeFilter || undefined })}`,
      );
      setEvents(res.events || []);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [rangeStart, rangeEnd, typeFilter, reloadKey]);

  useEffect(() => { void load(); }, [load]);

  useEffect(() => {
    api.get<{ employees: Employee[] }>('/employees')
      .then((res) => setEmployees(res.employees || []))
      .catch(() => { /* directory unavailable — attendee picker simply stays empty */ });
  }, []);

  const byDate = useMemo(() => {
    const map: Record<string, CalendarEvent[]> = {};
    for (const ev of events) {
      const key = toDateInput(new Date(ev.startsAt));
      (map[key] ||= []).push(ev);
    }
    for (const key of Object.keys(map)) {
      map[key].sort((a, b) => Number(b.allDay) - Number(a.allDay) || a.startsAt.localeCompare(b.startsAt));
    }
    return map;
  }, [events]);

  const todayStr = toDateInput();
  const monthTitle = cursor.toLocaleDateString('en-KE', { month: 'long', year: 'numeric' });
  const selectedDate = new Date(`${selected}T00:00:00`);
  const selectedLabel = selectedDate.toLocaleDateString('en-KE', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const selectedEvents = byDate[selected] || [];

  const shiftMonth = (delta: number) => setCursor((c) => new Date(c.getFullYear(), c.getMonth() + delta, 1));
  const goToday = () => {
    const n = new Date();
    setCursor(new Date(n.getFullYear(), n.getMonth(), 1));
    setSelected(toDateInput(n));
  };

  const openCreate = (date?: string) => {
    setForm(makeForm(date || selected || toDateInput()));
    setFormError(null);
    setFormOpen(true);
  };

  const toggleAttendee = (id: string) => {
    setForm((f) => ({
      ...f,
      attendeeIds: f.attendeeIds.includes(id) ? f.attendeeIds.filter((x) => x !== id) : [...f.attendeeIds, id],
    }));
  };

  const submit = async (e?: FormEvent) => {
    e?.preventDefault();
    setFormError(null);
    if (!form.title.trim()) { setFormError('Give the event a title.'); return; }
    if (!form.date) { setFormError('Pick a date for the event.'); return; }
    let startsAt: string;
    let endsAt: string;
    if (form.allDay) {
      const s = new Date(`${form.date}T00:00:00`);
      const en = new Date(`${form.date}T23:59:00`);
      startsAt = s.toISOString();
      endsAt = en.toISOString();
    } else {
      if (!form.startTime || !form.endTime) { setFormError('Start and end times are required.'); return; }
      const s = new Date(`${form.date}T${form.startTime}:00`);
      const en = new Date(`${form.date}T${form.endTime}:00`);
      if (Number.isNaN(s.getTime()) || Number.isNaN(en.getTime()) || en <= s) {
        setFormError('The end time must be after the start time.');
        return;
      }
      startsAt = s.toISOString();
      endsAt = en.toISOString();
    }
    setSaving(true);
    try {
      const res = await api.post<{ event: CalendarEvent }>('/calendar/events', {
        title: form.title.trim(),
        type: form.type,
        startsAt,
        endsAt,
        allDay: form.allDay,
        location: form.location.trim() || undefined,
        notes: form.notes.trim() || undefined,
        travelMinutes: form.travelMinutes === '' ? undefined : Number(form.travelMinutes),
        attendeeIds: form.attendeeIds,
      });
      toast.push('success', `Event “${res.event.title}” created${form.attendeeIds.length ? ` · ${form.attendeeIds.length} attendee(s) invited` : ''}.`);
      setFormOpen(false);
      setSelected(form.date);
      const d = new Date(`${form.date}T00:00:00`);
      setCursor(new Date(d.getFullYear(), d.getMonth(), 1));
      setReloadKey((k) => k + 1);
    } catch (err) {
      setFormError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const canCancel = (ev: CalendarEvent) => seesEverything || ev.createdBy === user?.id || ev.ownerId === user?.id;

  const cancelEvent = async (ev: CalendarEvent) => {
    setCancellingId(ev.id);
    try {
      await api.del(`/calendar/events/${ev.id}`);
      toast.push('success', `“${ev.title}” cancelled. Attendees keep the audit record.`);
      setReloadKey((k) => k + 1);
    } catch (err) {
      toast.push('error', errorMessage(err));
    } finally {
      setCancellingId(null);
    }
  };

  return (
    <div>
      <PageHead
        title="Calendar"
        sub="Meetings, appointments, field visits, leave and deadlines in one operating calendar. All times shown in Africa/Nairobi."
        actions={canWrite ? <Button variant="primary" icon="plus" onClick={() => openCreate()}>New event</Button> : undefined}
      />

      {error && <div className="mb-12"><Banner tone="error">{error}</Banner></div>}

      <div className="cal-layout">
        {/* Month grid */}
        <div className="card" style={{ overflow: 'hidden' }}>
          <div className="cal-toolbar">
            <div className="row-wrap" style={{ gap: 6 }}>
              <Button variant="outline" size="sm" icon="chevronLeft" aria-label="Previous month" onClick={() => shiftMonth(-1)} />
              <Button variant="outline" size="sm" icon="chevronRight" aria-label="Next month" onClick={() => shiftMonth(1)} />
              <Button variant="ghost" size="sm" onClick={goToday}>Today</Button>
              <div className="cal-month" style={{ marginLeft: 6 }}>{monthTitle}</div>
            </div>
            <div className="row-wrap" style={{ gap: 8 }}>
              <Select
                className="sm" style={{ width: 158 }} value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value)} aria-label="Filter by event type"
              >
                <option value="">All event types</option>
                {EVENT_TYPES.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
              </Select>
            </div>
          </div>

          <div className="cal-grid">
            {WEEKDAYS.map((d) => <div className="cal-dow" key={d}>{d}</div>)}
            {gridDays.map((day) => {
              const key = toDateInput(day);
              const inMonth = day.getMonth() === cursor.getMonth();
              const dayEvents = byDate[key] || [];
              const shown = dayEvents.slice(0, 3);
              return (
                <div
                  key={key}
                  className={`cal-cell${inMonth ? '' : ' out'}${key === todayStr ? ' today' : ''}${key === selected ? ' selected' : ''}`}
                  onClick={() => setSelected(key)}
                  onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') setSelected(key); }}
                  role="button"
                  tabIndex={0}
                  aria-label={`${day.toLocaleDateString('en-KE', { weekday: 'long', day: 'numeric', month: 'long' })}, ${dayEvents.length} event(s)`}
                >
                  <div className="row-between">
                    <span className="cal-date">{day.getDate()}</span>
                    {dayEvents.length > 3 && <span className="xs muted">{dayEvents.length}</span>}
                  </div>
                  {shown.map((ev) => (
                    <div
                      key={ev.id}
                      className={`cal-event ${ev.type}${ev.status === 'CANCELLED' ? ' CANCELLED' : ''}`}
                      title={`${ev.allDay ? 'All day' : fmtTime(ev.startsAt)} · ${ev.title}${ev.status === 'CANCELLED' ? ' (cancelled)' : ''}`}
                    >
                      {!ev.allDay && <span style={{ opacity: 0.72, flex: 'none' }}>{fmtTime(ev.startsAt)}</span>}
                      <span className="truncate">{ev.title}</span>
                    </div>
                  ))}
                  {dayEvents.length > 3 && <div className="cal-more">+{dayEvents.length - 3} more</div>}
                </div>
              );
            })}
          </div>

          <div className="cal-legend">
            {EVENT_TYPES.map((t) => (
              <span key={t.id}><i style={{ background: t.color }} />{t.label}</span>
            ))}
          </div>
        </div>

        {/* Selected day panel */}
        <div className="col gap-12">
          <div className="card card-pad">
            <div className="row-between mb-12" style={{ alignItems: 'flex-start' }}>
              <div>
                <div className="card-title">{selected === todayStr ? 'Today' : selectedDate.toLocaleDateString('en-KE', { weekday: 'long' })}</div>
                <div className="xs muted mt-4">{selectedLabel} · {selectedEvents.length} event{selectedEvents.length === 1 ? '' : 's'}</div>
              </div>
              {canWrite && <Button variant="soft" size="xs" icon="plus" onClick={() => openCreate(selected)}>Add</Button>}
            </div>

            {loading && events.length === 0 ? <Loading label="Loading events…" /> : selectedEvents.length === 0 ? (
              <Empty
                icon="calendar" title="Nothing scheduled" text="No events on this day. Pick another day on the grid or add an event."
                action={canWrite ? <Button variant="outline" size="sm" icon="plus" onClick={() => openCreate(selected)}>New event</Button> : undefined}
              />
            ) : (
              <div className="col gap-12">
                {selectedEvents.map((ev) => (
                  <div
                    key={ev.id}
                    style={{
                      padding: '10px 11px', borderRadius: 10, background: 'var(--surface-2)',
                      border: '1px solid var(--border)', borderLeft: `3px solid ${typeColor(ev.type)}`,
                    }}
                  >
                    <div className="row-between" style={{ alignItems: 'flex-start', gap: 8 }}>
                      <div className="small strong" style={{ lineHeight: 1.35, textDecoration: ev.status === 'CANCELLED' ? 'line-through' : undefined }}>{ev.title}</div>
                      <StatusPill status={ev.status} />
                    </div>
                    <div className="row-wrap xs muted mt-4" style={{ gap: '4px 8px' }}>
                      <span className="row" style={{ gap: 4 }}>
                        <Icon name="clock" size={12} />
                        {ev.allDay ? 'All day' : `${fmtTime(ev.startsAt)} – ${fmtTime(ev.endsAt)}`}
                      </span>
                      <span className="row" style={{ gap: 4 }}>
                        <Icon name="calendar" size={12} />{typeLabel(ev.type)}
                      </span>
                      {ev.travelMinutes > 0 && <span>{ev.travelMinutes} min travel</span>}
                    </div>
                    {ev.location && (
                      <div className="row xs muted mt-4" style={{ gap: 4 }}><Icon name="field-ops" size={12} />{ev.location}</div>
                    )}
                    {ev.notes && <div className="small mt-8" style={{ lineHeight: 1.5, whiteSpace: 'pre-wrap' }}>{ev.notes}</div>}
                    {ev.attendees.length > 0 && (
                      <div className="row-wrap mt-8" style={{ gap: 4 }}>
                        {ev.attendees.map((a) => <Pill key={a.employeeId} tone="gray" title={a.email}>{a.name}</Pill>)}
                      </div>
                    )}
                    <div className="row-between mt-8" style={{ gap: 8 }}>
                      <span className="xs muted">Owner: {ev.ownerId === user?.id ? 'You' : (ev.ownerName || '—')}</span>
                      {canWrite && canCancel(ev) && ev.status !== 'CANCELLED' && (
                        <Button size="xs" variant="danger-soft" icon="x" loading={cancellingId === ev.id} onClick={() => void cancelEvent(ev)}>Cancel event</Button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="card card-pad">
            <div className="row" style={{ gap: 8, alignItems: 'flex-start' }}>
              <span className="stat-icon tone-indigo" style={{ width: 30, height: 30 }}><Icon name="info" size={15} /></span>
              <div className="xs muted" style={{ lineHeight: 1.55 }}>
                <b style={{ color: 'var(--text)' }}>Availability is checked automatically.</b> When a task is assigned, the calendar, approved leave, field visits and travel time count towards the eight-point availability check.
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Create event modal */}
      <Modal
        open={formOpen} onClose={() => setFormOpen(false)} title="New calendar event" size="lg"
        sub="Events are internal to Suparmall Workforce OS. Attendees receive an in-app invitation."
        footer={
          <>
            <Button variant="ghost" onClick={() => setFormOpen(false)}>Cancel</Button>
            <Button variant="primary" icon="check" loading={saving} onClick={() => void submit()}>Create event</Button>
          </>
        }
      >
        <form className="col gap-12" onSubmit={(e) => void submit(e)}>
          {formError && <Banner tone="error">{formError}</Banner>}
          <div className="form-grid">
            <Field label="Title" required className="span-2">
              <Input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="e.g. Viewing — Riverside Apartments, Block B" autoFocus />
            </Field>
            <Field label="Event type" required>
              <Select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}>
                {EVENT_TYPES.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
              </Select>
            </Field>
            <Field label="Date" required>
              <Input type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />
            </Field>
            <div className="field span-2">
              <label className="check" style={{ fontWeight: 600 }}>
                <input type="checkbox" checked={form.allDay} onChange={(e) => setForm({ ...form, allDay: e.target.checked })} />
                All-day event
              </label>
            </div>
            {!form.allDay && (
              <>
                <Field label="Starts at" required>
                  <Input type="time" value={form.startTime} onChange={(e) => setForm({ ...form, startTime: e.target.value })} />
                </Field>
                <Field label="Ends at" required>
                  <Input type="time" value={form.endTime} onChange={(e) => setForm({ ...form, endTime: e.target.value })} />
                </Field>
              </>
            )}
            <Field label="Location">
              <Input value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} placeholder="e.g. Riverside Apartments, Westlands" />
            </Field>
            <Field label="Travel time (minutes)" hint="Counts towards the availability check.">
              <Input type="number" min={0} step={5} value={form.travelMinutes} onChange={(e) => setForm({ ...form, travelMinutes: e.target.value })} placeholder="e.g. 30" />
            </Field>
            <Field label="Notes" className="span-2">
              <Textarea value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} placeholder="Agenda, access instructions or what to bring." />
            </Field>
          </div>

          <Field label={`Invite attendees${form.attendeeIds.length ? ` (${form.attendeeIds.length} selected)` : ''}`} hint="Attendees get an in-app notification. Their busy time is respected by the 8-point availability check.">
            {employees.length === 0 ? (
              <div className="small muted">No employee directory available to invite from.</div>
            ) : (
              <div className="row-wrap" style={{ gap: 6, maxHeight: 150, overflowY: 'auto', padding: '4px 2px' }}>
                {employees.map((emp) => {
                  const on = form.attendeeIds.includes(emp.id);
                  return (
                    <button
                      type="button" key={emp.id}
                      className={`pill ${on ? 'indigo' : 'outline'}`}
                      style={{ cursor: 'pointer' }}
                      onClick={() => toggleAttendee(emp.id)}
                      aria-pressed={on}
                    >
                      {on && <Icon name="check" size={11} />} {emp.name}
                    </button>
                  );
                })}
              </div>
            )}
          </Field>

          <Banner tone="info">
            Saving the event immediately appears on your calendar. Cancelling keeps the record in the audit trail.
          </Banner>
        </form>
      </Modal>
    </div>
  );
}
