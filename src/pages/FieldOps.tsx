import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api, buildQuery, errorMessage } from '../api';
import { useAuth } from '../auth';
import type { Employee, EvidenceFile, FieldVisit, Task } from '../types';
import { Icon } from '../icons';
import {
  Avatar, Banner, Button, Drawer, Empty, Field, Input, Loading, Modal, PageHead, Pill, PillTabs, Select, StatusPill, KV, Textarea, useToast,
} from '../ui';
import { fmtBytes, fmtDateTime, fmtDayTime, toDateTimeInput } from '../format';

const VISIT_TYPES = [
  { id: 'INSPECTION', label: 'Inspection' },
  { id: 'VIEWING', label: 'Property viewing' },
  { id: 'SERVICE', label: 'Service call' },
  { id: 'DELIVERY', label: 'Delivery' },
  { id: 'MEETING', label: 'Customer meeting' },
];

const EVIDENCE_CATEGORIES = ['photo', 'document', 'reading', 'signature', 'video', 'other'];
const MAX_INLINE_BYTES = 250_000;
const LEAD_ROLES = ['ceo', 'ops_head', 'dept_head', 'supervisor'];

function typeLabel(t: string): string {
  return VISIT_TYPES.find((x) => x.id === t)?.label || t;
}

function typeTone(t: string): string {
  switch (t) {
    case 'INSPECTION': return 'indigo';
    case 'VIEWING': return 'terra';
    case 'SERVICE': return 'cyan';
    case 'DELIVERY': return 'green';
    case 'MEETING': return 'violet';
    default: return 'gray';
  }
}

function defaultSlot(): { start: string; end: string } {
  const s = new Date();
  s.setMinutes(0, 0, 0);
  s.setHours(s.getHours() + 1);
  const e = new Date(s.getTime() + 60 * 60 * 1000);
  return { start: toDateTimeInput(s), end: toDateTimeInput(e) };
}

export default function FieldOpsPage() {
  const { user, can } = useAuth();
  const toast = useToast();

  const [visits, setVisits] = useState<FieldVisit[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<'ALL' | 'PLANNED' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED'>('ALL');

  // Schedule modal
  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState({ title: '', visitType: 'INSPECTION', scheduledStart: '', scheduledEnd: '', location: '', taskId: '', employeeId: '', notes: '' });
  const [formError, setFormError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  // Detail drawer
  const [detailId, setDetailId] = useState<string | null>(null);
  const [detail, setDetail] = useState<{ visit: FieldVisit; evidence: EvidenceFile[] } | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [actionBusy, setActionBusy] = useState<string | null>(null);

  // Evidence form
  const [evName, setEvName] = useState('');
  const [evCategory, setEvCategory] = useState('photo');
  const [evFile, setEvFile] = useState<File | null>(null);
  const [evB64, setEvB64] = useState<string | null>(null);
  const [evBusy, setEvBusy] = useState(false);
  const [evError, setEvError] = useState<string | null>(null);
  const [pickedLarge, setPickedLarge] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const canWrite = can('fieldops:write');
  const canAssignOthers = !!user && LEAD_ROLES.includes(user.role);
  const canCancelAny = !!user && LEAD_ROLES.includes(user.role);

  const loadVisits = useCallback(async () => {
    setError(null);
    try {
      const res = await api.get<{ visits: FieldVisit[] }>(`/field-visits${buildQuery({ status: filter === 'ALL' ? '' : filter })}`);
      setVisits(res.visits || []);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [filter]);

  useEffect(() => { void loadVisits(); }, [loadVisits]);

  useEffect(() => {
    if (canAssignOthers) {
      api.get<{ employees: Employee[] }>('/employees').then((r) => setEmployees(r.employees || [])).catch(() => setEmployees([]));
      api.get<{ tasks: Task[] }>('/tasks').then((r) => setTasks((r.tasks || []).slice(0, 150))).catch(() => setTasks([]));
    }
  }, [canAssignOthers]);

  const counts = useMemo(() => {
    const c: Record<string, number> = { ALL: visits.length };
    for (const v of visits) c[v.status] = (c[v.status] || 0) + 1;
    return c;
  }, [visits]);

  const openCreate = () => {
    const slot = defaultSlot();
    setForm({ title: '', visitType: 'INSPECTION', scheduledStart: slot.start, scheduledEnd: slot.end, location: '', taskId: '', employeeId: '', notes: '' });
    setFormError(null);
    setCreateOpen(true);
  };

  const submitCreate = async () => {
    setFormError(null);
    if (!form.title.trim()) { setFormError('Give the visit a short title, e.g. “Inspection at Kileleshwa Apartment”.'); return; }
    if (!form.scheduledStart || !form.scheduledEnd) { setFormError('Set both the start and end date-time for the visit.'); return; }
    const start = new Date(form.scheduledStart); const end = new Date(form.scheduledEnd);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) { setFormError('Enter valid start and end date-times.'); return; }
    if (end <= start) { setFormError('The visit must end after it starts.'); return; }
    setCreating(true);
    try {
      const res = await api.post<{ visit: FieldVisit }>('/field-visits', {
        title: form.title.trim(),
        visitType: form.visitType,
        scheduledStart: start.toISOString(),
        scheduledEnd: end.toISOString(),
        location: form.location.trim() || undefined,
        taskId: form.taskId || undefined,
        employeeId: canAssignOthers && form.employeeId ? form.employeeId : undefined,
        notes: form.notes.trim() || undefined,
      });
      setCreateOpen(false);
      toast.push('success', `Field visit ${res.visit.ref} scheduled${res.visit.employeeName ? ` for ${res.visit.employeeName}` : ''}.`);
      await loadVisits();
      if (res.visit.employeeId === user?.id) void openVisit(res.visit.id);
    } catch (err) {
      setFormError(errorMessage(err));
    } finally {
      setCreating(false);
    }
  };

  const refreshDetail = useCallback(async (id: string) => {
    const res = await api.get<{ visit: FieldVisit; evidence: EvidenceFile[] }>(`/field-visits/${id}`);
    setDetail(res);
  }, []);

  const openVisit = useCallback(async (id: string) => {
    setDetailId(id);
    setDetail(null);
    setDetailLoading(true);
    setEvError(null); setEvName(''); setEvCategory('photo'); setEvFile(null); setEvB64(null); setPickedLarge(false);
    try {
      await refreshDetail(id);
    } catch (err) {
      toast.push('error', errorMessage(err));
      setDetailId(null);
    } finally {
      setDetailLoading(false);
    }
  }, [refreshDetail, toast]);

  const closeVisit = () => { setDetailId(null); setDetail(null); };

  const runVisitAction = async (action: 'check-in' | 'check-out') => {
    if (!detailId || !detail) return;
    const v = detail.visit;
    if (action === 'check-out' && v.evidenceCount === 0) {
      const ok = window.confirm('No evidence has been attached to this visit. Check out anyway? A reminder will be added to your notifications.');
      if (!ok) return;
    }
    setActionBusy(action);
    try {
      const res = await api.post<{ visit: FieldVisit }>(`/field-visits/${v.id}/${action}`, {});
      toast.push('success', action === 'check-in' ? `Checked in to ${v.ref}.` : `Visit ${v.ref} completed at ${fmtDateTime(res.visit.checkOutAt)}.${v.evidenceCount === 0 ? ' Evidence is still missing — a reminder was sent to your notifications.' : ''}`);
      await refreshDetail(v.id);
      await loadVisits();
    } catch (err) {
      toast.push('error', errorMessage(err));
    } finally {
      setActionBusy(null);
    }
  };

  const cancelVisit = async () => {
    if (!detail) return;
    const v = detail.visit;
    if (!window.confirm(`Cancel field visit ${v.ref} “${v.title}”? This is recorded in the audit trail.`)) return;
    setActionBusy('cancel');
    try {
      await api.patch(`/field-visits/${v.id}`, { status: 'CANCELLED' });
      toast.push('success', `Field visit ${v.ref} cancelled.`);
      await refreshDetail(v.id);
      await loadVisits();
    } catch (err) {
      toast.push('error', errorMessage(err));
    } finally {
      setActionBusy(null);
    }
  };

  const pickFile = (file: File | null) => {
    setEvFile(file);
    setEvB64(null);
    setPickedLarge(false);
    if (!file) return;
    setEvName(file.name);
    if (file.size > MAX_INLINE_BYTES) {
      setPickedLarge(true);
      toast.push('info', 'This file is larger than 250 KB. In the pilot only its name, type and a server-generated digest are recorded, not the raw content.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const s = String(reader.result || '');
      const i = s.indexOf(',');
      setEvB64(i >= 0 ? s.slice(i + 1) : null);
    };
    reader.onerror = () => setEvB64(null);
    reader.readAsDataURL(file);
  };

  const addEvidence = async () => {
    if (!detail) return;
    const v = detail.visit;
    setEvError(null);
    if (!evName.trim()) { setEvError('Enter the evidence file name or choose a file.'); return; }
    setEvBusy(true);
    try {
      const payload: Record<string, any> = { filename: evName.trim(), category: evCategory };
      if (evFile) { payload.mime = evFile.type || 'application/octet-stream'; payload.sizeBytes = evFile.size; }
      if (evB64) payload.contentBase64 = evB64;
      await api.post(`/field-visits/${v.id}/evidence`, payload);
      toast.push('success', `Evidence “${evName.trim()}” attached to ${v.ref}.`);
      setEvName(''); setEvCategory('photo'); setEvFile(null); setEvB64(null); setPickedLarge(false);
      if (fileRef.current) fileRef.current.value = '';
      await refreshDetail(v.id);
      await loadVisits();
    } catch (err) {
      setEvError(errorMessage(err));
    } finally {
      setEvBusy(false);
    }
  };

  const v = detail?.visit;
  const isOwner = !!v && !!user && v.employeeId === user.id;
  const ready = user?.onboardingStatus === 'READY_FOR_WORK';

  return (
    <div>
      <PageHead
        title="Field Operations"
        sub="Schedule site visits, check in and out on location, and attach time-stamped evidence. Visits close with a SHA-256 evidence digest, and completed records are frozen."
        actions={
          canWrite ? (
            <Button variant="primary" icon="plus" onClick={openCreate}>Schedule visit</Button>
          ) : (
            <Pill tone="gray" outline title="Your role does not include the fieldops:write permission">Read-only access</Pill>
          )
        }
      />

      {error && <div className="mb-12"><Banner tone="error">{error}</Banner></div>}

      <div className="filter-bar">
        <PillTabs
          value={filter}
          onChange={setFilter}
          tabs={[
            { id: 'ALL', label: 'All', count: counts.ALL || 0 },
            { id: 'PLANNED', label: 'Planned', count: counts.PLANNED || 0 },
            { id: 'IN_PROGRESS', label: 'In progress', count: counts.IN_PROGRESS || 0 },
            { id: 'COMPLETED', label: 'Completed', count: counts.COMPLETED || 0 },
            { id: 'CANCELLED', label: 'Cancelled', count: counts.CANCELLED || 0 },
          ]}
        />
        <span className="grow" />
        <span className="small muted">{visits.length} visit(s)</span>
      </div>

      {loading && visits.length === 0 ? (
        <div className="card"><Loading label="Loading field visits…" /></div>
      ) : visits.length === 0 ? (
        <div className="card">
          <Empty
            icon="field-ops"
            title={filter === 'ALL' ? 'No field visits scheduled' : `No ${filter.replaceAll('_', ' ').toLowerCase()} visits`}
            text={filter === 'ALL'
              ? 'Field staff only become assignable once their account is active and onboarding shows READY_FOR_WORK. Scheduled visits then appear here for check-in and evidence capture.'
              : 'Try another status filter to see other field visits in your scope.'}
            action={filter === 'ALL' && canWrite ? <Button variant="primary" icon="plus" onClick={openCreate}>Schedule visit</Button> : (filter !== 'ALL' ? <Button variant="outline" size="sm" onClick={() => setFilter('ALL')}>View all</Button> : undefined)}
          />
        </div>
      ) : (
        <div className="grid">
          {visits.map((x) => {
            const own = x.employeeId === user?.id;
            return (
              <div className="col-4" key={x.id}>
                <button
                  type="button"
                  className="card hover clickable card-pad"
                  style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', gap: 10 }}
                  onClick={() => void openVisit(x.id)}
                >
                  <div className="row-between" style={{ alignItems: 'flex-start' }}>
                    <div className="row-wrap" style={{ gap: 6 }}>
                      <span className="mono small strong">{x.ref}</span>
                      <Pill tone={typeTone(x.visitType)}>{typeLabel(x.visitType)}</Pill>
                    </div>
                    <StatusPill status={x.status} />
                  </div>
                  <div>
                    <div className="strong" style={{ fontSize: 14.5, lineHeight: 1.35 }}>{x.title}</div>
                    <div className="small muted mt-4" style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                      <Icon name="building" size={13} /> {x.location || 'Location to be confirmed'}
                    </div>
                  </div>
                  <div className="small" style={{ display: 'flex', alignItems: 'center', gap: 6, color: 'var(--text-2)' }}>
                    <Icon name="clock" size={14} /> {fmtDayTime(x.scheduledStart)} – {fmtDayTime(x.scheduledEnd).split('· ').pop()}
                  </div>
                  <div className="row-between" style={{ marginTop: 'auto', paddingTop: 6, borderTop: '1px solid var(--border)' }}>
                    <span className="row" style={{ gap: 6, minWidth: 0 }}>
                      <Avatar name={x.employeeName || '?'} size="xs" />
                      <span className="xs muted truncate">{own ? 'You' : (x.employeeName || 'Unassigned')}</span>
                    </span>
                    <span className="row" style={{ gap: 5 }}>
                      {x.taskRef && <span className="code-tag">{x.taskRef}</span>}
                      <Pill tone={x.evidenceCount > 0 ? 'green' : 'amber'} outline title="Evidence files attached">
                        <Icon name="file" size={11} /> {x.evidenceCount}
                      </Pill>
                    </span>
                  </div>
                </button>
              </div>
            );
          })}
        </div>
      )}

      <div className="mt-16">
        <Banner tone="info">
          <b>Operational readiness is enforced.</b> A visit can only be scheduled for, and checked in by, an officer whose account is active and whose onboarding status is READY_FOR_WORK. Evidence is hashed with SHA-256 on upload and becomes immutable once the visit is completed.
        </Banner>
      </div>

      {/* ---------- Schedule modal ---------- */}
      <Modal
        open={createOpen}
        onClose={() => { if (!creating) setCreateOpen(false); }}
        title="Schedule a field visit"
        sub="Reserves the time slot on the officer’s calendar and (optionally) links the visit to a task."
        size="lg"
        footer={
          <>
            <Button variant="ghost" disabled={creating} onClick={() => setCreateOpen(false)}>Cancel</Button>
            <Button variant="primary" icon="calendar" loading={creating} onClick={() => void submitCreate()}>Schedule visit</Button>
          </>
        }
      >
        <div className="col gap-12">
          {formError && <Banner tone="error">{formError}</Banner>}
          <Field label="Visit title" required>
            <Input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="e.g. Routine inspection — Kileleshwa apartment" />
          </Field>
          <div className="form-grid">
            <Field label="Visit type" required>
              <Select value={form.visitType} onChange={(e) => setForm({ ...form, visitType: e.target.value })}>
                {VISIT_TYPES.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
              </Select>
            </Field>
            <Field label="Location / site" hint="Where the officer should go.">
              <Input value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} placeholder="e.g. Kileleshwa, Nairobi" />
            </Field>
            <Field label="Starts" required>
              <Input type="datetime-local" value={form.scheduledStart} onChange={(e) => setForm({ ...form, scheduledStart: e.target.value })} />
            </Field>
            <Field label="Ends" required>
              <Input type="datetime-local" value={form.scheduledEnd} onChange={(e) => setForm({ ...form, scheduledEnd: e.target.value })} />
            </Field>
            {canAssignOthers ? (
              <>
                <Field label="Assign to officer" hint="Leave as yourself to schedule a visit on your own calendar.">
                  <Select value={form.employeeId} onChange={(e) => setForm({ ...form, employeeId: e.target.value })}>
                    <option value="">Myself{user ? ` — ${user.name}` : ''}</option>
                    {employees.filter((e) => e.id !== user?.id && e.accountStatus !== 'SUSPENDED' && e.accountStatus !== 'LOCKED').map((e) => (
                      <option key={e.id} value={e.id}>
                        {e.name}{e.title ? ` — ${e.title}` : ''}{e.onboardingStatus && e.onboardingStatus !== 'READY_FOR_WORK' ? ' (not yet ready for work)' : ''}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="Linked task (optional)" hint="Links the visit to a task and places it on the calendar.">
                  <Select value={form.taskId} onChange={(e) => setForm({ ...form, taskId: e.target.value })}>
                    <option value="">No linked task</option>
                    {tasks.map((t) => <option key={t.id} value={t.id}>{t.ref} — {t.title}</option>)}
                  </Select>
                </Field>
              </>
            ) : null}
          </div>
          <Field label="Instructions / notes" hint="Shared with the assigned officer in their notification.">
            <Textarea rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} placeholder="e.g. Ask for the caretaker, carry the meter-reading device, photograph the meter and the seal." />
          </Field>
          <Banner tone="info">
            The API refuses the visit if the assigned officer is not ACTIVE (ACCOUNT_NOT_ACTIVE) or has not completed onboarding (NOT_READY_FOR_WORK). The error will appear here.
          </Banner>
        </div>
      </Modal>

      {/* ---------- Detail drawer ---------- */}
      <Drawer
        open={!!detailId}
        onClose={closeVisit}
        size="lg"
        title={v ? v.title : 'Field visit'}
        sub={v ? <span className="row-wrap" style={{ gap: 6 }}><span className="mono">{v.ref}</span> · {typeLabel(v.visitType)} <StatusPill status={v.status} /></span> : 'Loading…'}
        footer={
          v && (
            <>
              {isOwner && v.status === 'PLANNED' && (
                <Button variant="primary" icon="play" loading={actionBusy === 'check-in'} disabled={!ready || !canWrite} onClick={() => void runVisitAction('check-in')}>Check in</Button>
              )}
              {isOwner && v.status === 'IN_PROGRESS' && (
                <Button variant="success" icon="check" loading={actionBusy === 'check-out'} disabled={!canWrite} onClick={() => void runVisitAction('check-out')}>Check out &amp; complete</Button>
              )}
              {canCancelAny && ['PLANNED', 'IN_PROGRESS'].includes(v.status) && (
                <Button variant="danger-soft" icon="x" loading={actionBusy === 'cancel'} onClick={() => void cancelVisit()}>Cancel visit</Button>
              )}
              <Button variant="ghost" onClick={closeVisit}>Close</Button>
            </>
          )
        }
      >
        {detailLoading || !detail || !v ? (
          <Loading label="Loading visit…" />
        ) : (
          <div className="col gap-16">
            {v.status === 'PLANNED' && isOwner && !ready && (
              <Banner tone="warn"><b>Operational readiness:</b> your onboarding status is {String(user?.onboardingStatus || '').replaceAll('_', ' ').toLowerCase()}. Complete required training before checking in to field work.</Banner>
            )}
            {v.status === 'COMPLETED' && v.evidenceCount === 0 && (
              <Banner tone="warn"><b>Evidence missing.</b> This visit was completed without any evidence files. The record is closed and a reminder was sent to the officer; ask a supervisor if the record needs to be revisited.</Banner>
            )}
            {v.status === 'CANCELLED' && <Banner tone="info">This visit was cancelled. It stays visible for the audit trail and cannot be checked in to.</Banner>}

            <div className="card card-pad" style={{ boxShadow: 'none' }}>
              <div className="kv-grid">
                <KV k="Reference" v={<span className="mono">{v.ref}</span>} />
                <KV k="Status" v={<StatusPill status={v.status} />} />
                <KV k="Assigned officer" v={<span className="row" style={{ gap: 6 }}><Avatar name={v.employeeName || '?'} size="xs" /> {v.employeeName || '—'}{isOwner ? ' (you)' : ''}</span>} />
                <KV k="Visit type" v={typeLabel(v.visitType)} />
                <KV k="Scheduled start" v={fmtDayTime(v.scheduledStart)} />
                <KV k="Scheduled end" v={fmtDayTime(v.scheduledEnd)} />
                <KV k="Location" v={v.location || '—'} />
                <KV k="Linked task" v={v.taskRef ? <span><span className="mono">{v.taskRef}</span> {v.taskTitle}</span> : '—'} />
                <KV k="Checked in" v={fmtDateTime(v.checkInAt)} />
                <KV k="Checked out" v={fmtDateTime(v.checkOutAt)} />
              </div>
              {v.notes && <div className="why-box mt-12"><b>Notes:</b> {v.notes}</div>}
            </div>

            <div>
              <div className="row-between mb-8">
                <div>
                  <div className="card-title">Evidence ({detail.evidence.length})</div>
                  <div className="card-sub">Each file is recorded with its MIME type, size, category, uploader and SHA-256 digest.</div>
                </div>
              </div>
              {detail.evidence.length === 0 ? (
                <div className="why-box" style={{ textAlign: 'center', padding: '18px 14px' }}>
                  No evidence has been attached yet.{v.status === 'COMPLETED' ? ' The visit is already closed, so evidence can no longer be added.' : ' Add inspection photos, readings or signed documents before checking out.'}
                </div>
              ) : (
                <div className="col gap-8">
                  {detail.evidence.map((f) => (
                    <div className="evidence-item" key={f.id} style={{ alignItems: 'flex-start' }}>
                      <span className="ev-ic"><Icon name="file" size={15} /></span>
                      <div className="grow" style={{ minWidth: 0 }}>
                        <div className="row-wrap" style={{ gap: 6 }}>
                          <span className="small strong" style={{ wordBreak: 'break-word' }}>{f.filename}</span>
                          <Pill tone="indigo" outline>{f.category}</Pill>
                        </div>
                        <div className="xs muted mt-4">{fmtBytes(f.sizeBytes)} · {f.mime} · uploaded by {f.uploadedByName || 'officer'} · {fmtDateTime(f.createdAt)}</div>
                        <div className="xs muted mono mt-4" style={{ wordBreak: 'break-all' }} title="SHA-256 digest">sha256:{f.sha256}</div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {isOwner && canWrite && ['PLANNED', 'IN_PROGRESS'].includes(v.status) && (
              <div className="card card-pad" style={{ boxShadow: 'none' }}>
                <div className="card-title">Add evidence</div>
                <div className="card-sub">Attach photos, documents, meter readings or signatures. Evidence is frozen once you check out.</div>
                {evError && <div className="mt-12"><Banner tone="error">{evError}</Banner></div>}
                <div className="col gap-10 mt-12">
                  <div className="dropzone">
                    <input
                      ref={fileRef}
                      type="file"
                      id="field-evidence-file"
                      style={{ display: 'none' }}
                      onChange={(e) => pickFile(e.target.files && e.target.files[0] ? e.target.files[0] : null)}
                    />
                    <Button variant="outline" size="sm" icon="upload" onClick={() => fileRef.current?.click()}>Choose file</Button>
                    <span className="grow">
                      {evFile
                        ? <><b>{evFile.name}</b> · {fmtBytes(evFile.size)}{pickedLarge ? ' · larger than 250 KB, so only metadata and a server-generated digest are recorded' : ' · ready to attach'}</>
                        : 'Pick a file from this device, or simply type a file name below. Files up to 250 KB are hashed from their real content; larger files are recorded by metadata and a deterministic digest in this pilot.'}
                    </span>
                  </div>
                  <div className="form-grid">
                    <Field label="File name" required>
                      <Input value={evName} onChange={(e) => setEvName(e.target.value)} placeholder="e.g. meter-reading-001.jpg" />
                    </Field>
                    <Field label="Category">
                      <Select value={evCategory} onChange={(e) => setEvCategory(e.target.value)}>
                        {EVIDENCE_CATEGORIES.map((c) => <option key={c} value={c}>{c.charAt(0).toUpperCase() + c.slice(1)}</option>)}
                      </Select>
                    </Field>
                  </div>
                  <div className="row-between" style={{ flexWrap: 'wrap', gap: 8 }}>
                    <span className="xs muted">Attaching as {user?.name}. The upload is written to the audit trail.</span>
                    <Button variant="primary" size="sm" icon="upload" loading={evBusy} onClick={() => void addEvidence()}>Attach evidence</Button>
                  </div>
                </div>
              </div>
            )}
            {!isOwner && ['PLANNED', 'IN_PROGRESS'].includes(v.status) && (
              <div className="small muted">Only the assigned officer can check in, attach evidence or check out of this visit.</div>
            )}
          </div>
        )}
      </Drawer>
    </div>
  );
}
