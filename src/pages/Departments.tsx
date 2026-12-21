import { useCallback, useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { api, errorMessage } from '../api';
import { useAuth } from '../auth';
import type { Department, Employee } from '../types';
import { Icon } from '../icons';
import {
  Avatar, Banner, Button, Drawer, Empty, Field, Input, KV, Loading, Modal, PageHead, Pill, Progress,
  SearchInput, Select, StatusPill, Textarea, useToast, statusTone,
} from '../ui';
import { fmtDate, fmtDateOnly, humanise } from '../format';

interface DeptDetail {
  department: Department & { stats?: Record<string, number> };
  members: Array<{ id: string; name: string; title: string; email: string; role: string; account_status: string; onboarding_status: string; work_location: string | null }>;
  openTasks: Array<{ id: string; ref: string; title: string; status: string; priority: string; due_at: string | null; progress: number; owner_name: string | null; owner_id: string | null }>;
  projects: Array<{ id: string; code: string; name: string; status: string; end_date: string | null }>;
}

const emptyForm = { name: '', description: '', headEmployeeId: '' };

export default function Departments() {
  const { user, can } = useAuth();
  const toast = useToast();
  const canWrite = can('org:write');

  const [departments, setDepartments] = useState<Department[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [q, setQ] = useState('');

  const [detailId, setDetailId] = useState<string | null>(null);
  const [detail, setDetail] = useState<DeptDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true); setError(null);
    try {
      const [dRes, eRes] = await Promise.all([
        api.get<{ departments: Department[] }>('/departments'),
        api.get<{ employees: Employee[] }>('/employees').catch(() => ({ employees: [] as Employee[] })),
      ]);
      setDepartments(dRes.departments);
      setEmployees(eRes.employees || []);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const loadDetail = useCallback(async (id: string) => {
    setDetailLoading(true);
    try {
      const res = await api.get<DeptDetail>(`/departments/${id}`);
      setDetail(res);
    } catch (err) {
      toast.push('error', errorMessage(err));
      setDetailId(null);
    } finally {
      setDetailLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    if (detailId) { setDetail(null); void loadDetail(detailId); } else setDetail(null);
  }, [detailId, loadDetail]);

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    if (!needle) return departments;
    return departments.filter((d) =>
      d.name.toLowerCase().includes(needle) || (d.head?.name || '').toLowerCase().includes(needle) || (d.description || '').toLowerCase().includes(needle));
  }, [departments, q]);

  const stats = useMemo(() => {
    const known = departments.some((d) => d.openTasks !== undefined);
    if (!known) return null;
    return departments.reduce((acc, d) => ({
      openTasks: acc.openTasks + (d.openTasks || 0),
      overdue: acc.overdue + (d.overdue || 0),
      pendingLeave: acc.pendingLeave + (d.pendingLeave || 0),
      activeProjects: acc.activeProjects + (d.activeProjects || 0),
    }), { openTasks: 0, overdue: 0, pendingLeave: 0, activeProjects: 0 });
  }, [departments]);

  const openAdd = () => { setEditingId(null); setForm(emptyForm); setFormError(null); setFormOpen(true); };
  const openEdit = () => {
    if (!detail) return;
    setEditingId(detail.department.id);
    setForm({ name: detail.department.name, description: detail.department.description || '', headEmployeeId: detail.department.head?.id || '' });
    setFormError(null);
    setFormOpen(true);
  };

  const submit = async (e?: FormEvent) => {
    e?.preventDefault();
    setFormError(null);
    if (!form.name.trim()) { setFormError('Department name is required.'); return; }
    setSaving(true);
    try {
      const payload = { name: form.name.trim(), description: form.description.trim(), headEmployeeId: form.headEmployeeId || '' };
      if (editingId) {
        await api.patch(`/departments/${editingId}`, payload);
        toast.push('success', `Department “${form.name.trim()}” updated.`);
      } else {
        await api.post('/departments', payload);
        toast.push('success', `Department “${form.name.trim()}” created.`);
      }
      setFormOpen(false);
      await load();
      if (detailId) await loadDetail(detailId);
    } catch (err) {
      setFormError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const fullView = stats !== null;

  return (
    <div>
      <PageHead
        title="Departments"
        sub="The operating structure of Suparmall: who leads each department, how work is flowing and where decisions are waiting."
        actions={canWrite ? <Button variant="primary" icon="plus" onClick={openAdd}>New department</Button> : undefined}
      />

      {error && <div className="mb-12"><Banner tone="error">{error}</Banner></div>}

      {fullView && stats && (
        <div className="grid mb-16">
          {[
            { label: 'Departments', value: departments.length, icon: 'departments', tone: 'indigo', sub: `${departments.filter((d) => d.isMine).length ? 'including yours' : 'across Suparmall'}` },
            { label: 'Open tasks', value: stats.openTasks, icon: 'tasks', tone: 'cyan', sub: `${stats.overdue} overdue` },
            { label: 'Active projects', value: stats.activeProjects, icon: 'projects', tone: 'green', sub: 'delivery in flight' },
            { label: 'Pending leave', value: stats.pendingLeave, icon: 'leave', tone: 'violet', sub: 'awaiting a decision' },
          ].map((s) => (
            <div className="col-3" key={s.label}>
              <div className="card stat">
                <div className="stat-top"><span className="stat-label">{s.label}</span><span className={`stat-icon tone-${s.tone}`}><Icon name={s.icon} size={17} /></span></div>
                <div className="stat-value">{s.value}</div>
                <div className="stat-foot">{s.sub}</div>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="filter-bar">
        <SearchInput value={q} onChange={setQ} placeholder="Search departments or heads…" />
        <span className="grow" />
        <span className="small muted">{filtered.length} of {departments.length} departments</span>
      </div>

      {loading ? <div className="card"><Loading /></div> : filtered.length === 0 ? (
        <div className="card"><Empty icon="departments" title="No departments found" text={q ? 'No department matches your search.' : 'Create the first department to start routing work.'} action={canWrite ? <Button variant="primary" size="sm" icon="plus" onClick={openAdd}>New department</Button> : undefined} /></div>
      ) : (
        <div className="grid">
          {filtered.map((d) => {
            const members = d.members ?? d.memberCount ?? 0;
            return (
              <div className="col-4" key={d.id}>
                <div className="card card-pad hover" style={{ height: '100%', display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <div className="row-between" style={{ alignItems: 'flex-start' }}>
                    <div className="row" style={{ minWidth: 0 }}>
                      <span className="stat-icon tone-indigo"><Icon name="building" size={17} /></span>
                      <div style={{ minWidth: 0 }}>
                        <div className="card-title truncate">{d.name}</div>
                        <div className="xs muted mono truncate">{d.slug}</div>
                      </div>
                    </div>
                    {d.isMine && <Pill tone="indigo">Yours</Pill>}
                  </div>

                  <p className="small muted" style={{ lineHeight: 1.5, minHeight: 38 }}>{d.description || 'No description recorded for this department.'}</p>

                  <div className="row" style={{ gap: 6 }}>
                    <Avatar name={d.head?.name || '?'} size="xs" />
                    <span className="small">
                      {d.head ? <><span className="strong">{d.head.name}</span> <span className="muted">· {d.head.title}</span></> : <span className="muted">No department head named</span>}
                    </span>
                  </div>

                  {fullView ? (
                    <div className="grid" style={{ gap: 6, marginTop: 'auto' }}>
                      {[
                        { k: 'Members', v: members, tone: 'gray' },
                        { k: 'Open', v: d.openTasks ?? 0, tone: 'indigo' },
                        { k: 'Overdue', v: d.overdue ?? 0, tone: (d.overdue ?? 0) > 0 ? 'red' : 'gray' },
                        { k: 'Submitted', v: d.submitted ?? 0, tone: (d.submitted ?? 0) > 0 ? 'amber' : 'gray' },
                        { k: 'Projects', v: d.activeProjects ?? 0, tone: 'green' },
                        { k: 'Leave', v: d.pendingLeave ?? 0, tone: (d.pendingLeave ?? 0) > 0 ? 'violet' : 'gray' },
                      ].map((s) => (
                        <div className="col-4" key={s.k}>
                          <div style={{ padding: '7px 8px', borderRadius: 9, background: 'var(--surface-2)', border: '1px solid var(--border)' }}>
                            <div className="xs muted">{s.k}</div>
                            <div className="strong" style={{ fontSize: 16 }}>{s.v}</div>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <Pill tone="gray" dot={false}>{members} active member{members === 1 ? '' : 's'}</Pill>
                  )}

                  <Button variant="outline" size="sm" block icon="arrowRight" onClick={() => setDetailId(d.id)}>Open department</Button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Detail drawer */}
      <Drawer
        open={!!detailId} onClose={() => setDetailId(null)} size="lg"
        title={detailLoading ? 'Loading department…' : (detail?.department.name || 'Department')}
        sub={detail ? (detail.department.description || 'Department overview') : undefined}
        footer={detail && canWrite ? <Button variant="primary" icon="edit" onClick={openEdit}>Edit department</Button> : undefined}
      >
        {detailLoading || !detail ? <Loading label="Loading department…" /> : (
          <>
            <div className="rule-note mb-16">
              <span className="rn-icon tone-indigo"><Icon name="building" size={15} /></span>
              <div className="grow">
                {detail.department.head ? (
                  <><b>{detail.department.head.name}</b> leads this department as {detail.department.head.title}. <span className="muted">{detail.department.head.email || ''}</span></>
                ) : (
                  <><b>No head assigned.</b> <span className="muted">Ask the CEO or HR to name a department head so escalations have an owner.</span></>
                )}
              </div>
            </div>

            <div className="grid mb-16" style={{ gap: 8 }}>
              {[
                { k: 'Members', v: detail.department.stats?.members ?? detail.members.length },
                { k: 'Open tasks', v: detail.department.stats?.openTasks ?? detail.openTasks.length },
                { k: 'Overdue', v: detail.department.stats?.overdue ?? 0 },
                { k: 'Active projects', v: detail.department.stats?.activeProjects ?? detail.projects.filter((p) => p.status === 'ACTIVE').length },
              ].map((s) => (
                <div className="col-3" key={s.k}>
                  <div className="card card-pad" style={{ padding: '11px 12px' }}>
                    <div className="xs muted">{s.k}</div>
                    <div className="strong" style={{ fontSize: 20 }}>{s.v}</div>
                  </div>
                </div>
              ))}
            </div>

            <div className="card card-pad mb-16">
              <div className="row-between mb-8">
                <div className="card-title">Open work ({detail.openTasks.length})</div>
                <span className="xs muted">Next 25 by due date</span>
              </div>
              {detail.openTasks.length === 0 ? <div className="small muted">Nothing open in this department.</div> : (
                <div className="col gap-8">
                  {detail.openTasks.map((t) => (
                    <div className="list-row" key={t.id} style={{ padding: '8px 0' }}>
                      <span className="code-tag">{t.ref}</span>
                      <div className="grow" style={{ minWidth: 0 }}>
                        <div className="small strong truncate">{t.title}</div>
                        <div className="xs muted">{t.owner_name || 'Unassigned'}{t.due_at ? ` · due ${fmtDate(t.due_at)}` : ''}</div>
                      </div>
                      <StatusPill status={t.status} />
                      <Pill tone={t.priority === 'URGENT' ? 'red' : t.priority === 'HIGH' ? 'amber' : 'gray'}>{humanise(t.priority)}</Pill>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="card card-pad mb-16">
              <div className="card-title mb-8">Projects ({detail.projects.length})</div>
              {detail.projects.length === 0 ? <div className="small muted">No projects registered for this department.</div> : (
                <div className="col gap-8">
                  {detail.projects.map((p) => (
                    <div className="list-row" key={p.id} style={{ padding: '8px 0' }}>
                      <span className="code-tag">{p.code}</span>
                      <div className="grow" style={{ minWidth: 0 }}>
                        <div className="small strong truncate">{p.name}</div>
                        <div className="xs muted">{p.end_date ? `Target ${fmtDateOnly(p.end_date)}` : 'No end date'}</div>
                      </div>
                      <Pill tone={statusTone(p.status)}>{humanise(p.status)}</Pill>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="card card-pad">
              <div className="card-title mb-8">Members ({detail.members.length})</div>
              {detail.members.length === 0 ? <div className="small muted">No one is assigned to this department yet.</div> : (
                <div className="table-wrap">
                  <table className="table compact">
                    <thead><tr><th>Name</th><th>Title</th><th>Account</th><th>Readiness</th></tr></thead>
                    <tbody>
                      {detail.members.map((m) => (
                        <tr key={m.id}>
                          <td>
                            <div className="row">
                              <Avatar name={m.name} size="sm" />
                              <div style={{ minWidth: 0 }}>
                                <div className="cell-main truncate">{m.name}</div>
                                <div className="cell-sub truncate">{m.email}</div>
                              </div>
                            </div>
                          </td>
                          <td className="small">{m.title}</td>
                          <td><StatusPill status={m.account_status} /></td>
                          <td><StatusPill status={m.onboarding_status} dot={false} /></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </>
        )}
      </Drawer>

      {/* Create / edit modal */}
      <Modal
        open={formOpen} onClose={() => setFormOpen(false)}
        title={editingId ? 'Edit department' : 'New department'}
        sub={editingId ? 'Changes are written to the audit trail.' : 'Departments group people, projects and escalation routes.'}
        footer={<><Button variant="ghost" onClick={() => setFormOpen(false)}>Cancel</Button><Button variant="primary" icon="check" loading={saving} onClick={() => void submit()}>{editingId ? 'Save changes' : 'Create department'}</Button></>}
      >
        <form className="col gap-12" onSubmit={(e) => void submit(e)}>
          {formError && <Banner tone="error">{formError}</Banner>}
          <Field label="Department name" required>
            <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g. Property & Asset Operations" autoFocus />
          </Field>
          <Field label="Department head" hint="Owns escalations and accountabilities for this department. Optional.">
            <Select value={form.headEmployeeId} onChange={(e) => setForm({ ...form, headEmployeeId: e.target.value })}>
              <option value="">No head assigned</option>
              {employees.map((emp) => <option key={emp.id} value={emp.id}>{emp.name} — {emp.title}</option>)}
            </Select>
          </Field>
          <Field label="Description" hint="What this department is accountable for.">
            <Textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="e.g. Manages listings, viewings, inspections and property asset records." />
          </Field>
          <Banner tone="info">Department changes are organisational. They do not change anyone's role, permissions or active sessions.</Banner>
        </form>
      </Modal>
    </div>
  );
}
