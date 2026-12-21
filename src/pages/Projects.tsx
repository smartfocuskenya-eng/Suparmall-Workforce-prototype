import { useCallback, useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { api, errorMessage } from '../api';
import { useAuth } from '../auth';
import type { Department, Employee, Project } from '../types';
import { Icon } from '../icons';
import {
  Banner, Button, Drawer, Empty, Field, Input, KV, Loading, Modal, PageHead, Pill, PillTabs, Progress,
  SearchInput, Select, StatusPill, Textarea, useToast, statusTone,
} from '../ui';
import { fmtDateOnly, fmtKes, humanise } from '../format';

interface ProjectDetail extends Project {
  tasks: Array<{ id: string; ref: string; title: string; status: string; priority: string; progress: number; due_at: string | null; owner_id: string | null; owner_name: string | null }>;
}

const STATUSES = ['PLANNED', 'ACTIVE', 'ON_HOLD', 'COMPLETED'];

const emptyForm = {
  name: '', code: '', departmentId: '', description: '', ownerId: '', division: '',
  status: 'ACTIVE', startDate: new Date().toISOString().slice(0, 10), endDate: '', budgetKes: '',
};

function toForm(p: Project): typeof emptyForm {
  return {
    name: p.name, code: p.code, departmentId: p.departmentId, description: p.description || '', ownerId: p.ownerId || '',
    division: p.division || '', status: p.status, startDate: p.startDate || '', endDate: p.endDate || '',
    budgetKes: p.budgetKes === null || p.budgetKes === undefined ? '' : String(p.budgetKes),
  };
}

export default function Projects() {
  const { can } = useAuth();
  const toast = useToast();
  const canWrite = can('projects:write');

  const [projects, setProjects] = useState<Project[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const [statusTab, setStatusTab] = useState<'ALL' | 'PLANNED' | 'ACTIVE' | 'ON_HOLD' | 'COMPLETED'>('ALL');
  const [deptFilter, setDeptFilter] = useState('');

  const [detailId, setDetailId] = useState<string | null>(null);
  const [detail, setDetail] = useState<ProjectDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true); setError(null);
    try {
      const [pRes, dRes, eRes] = await Promise.all([
        api.get<{ projects: Project[] }>('/projects'),
        api.get<{ departments: Department[] }>('/departments'),
        api.get<{ employees: Employee[] }>('/employees').catch(() => ({ employees: [] as Employee[] })),
      ]);
      setProjects(pRes.projects);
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
      const res = await api.get<{ project: ProjectDetail }>(`/projects/${id}`);
      setDetail(res.project);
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

  const counts = useMemo(() => {
    const c: Record<string, number> = { ALL: projects.length };
    for (const s of STATUSES) c[s] = projects.filter((p) => p.status === s).length;
    return c;
  }, [projects]);

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return projects.filter((p) => {
      if (statusTab !== 'ALL' && p.status !== statusTab) return false;
      if (deptFilter && p.departmentId !== deptFilter) return false;
      if (needle && !`${p.name} ${p.code} ${p.description || ''} ${p.ownerName || ''}`.toLowerCase().includes(needle)) return false;
      return true;
    });
  }, [projects, statusTab, deptFilter, q]);

  const openAdd = () => {
    setEditingId(null);
    setForm({ ...emptyForm, departmentId: departments[0]?.id || '', startDate: new Date().toISOString().slice(0, 10) });
    setFormError(null);
    setFormOpen(true);
  };

  const openEdit = (p: Project) => {
    setEditingId(p.id);
    setForm(toForm(p));
    setFormError(null);
    setFormOpen(true);
  };

  const submit = async (e?: FormEvent) => {
    e?.preventDefault();
    setFormError(null);
    if (!form.name.trim() || !form.code.trim() || !form.departmentId) {
      setFormError('Project name, code and department are required.');
      return;
    }
    setSaving(true);
    try {
      if (editingId) {
        const payload: Record<string, any> = {
          name: form.name.trim(), description: form.description.trim(), status: form.status, division: form.division.trim(),
          ownerId: form.ownerId || undefined, endDate: form.endDate || null,
          budgetKes: form.budgetKes === '' ? null : Number(form.budgetKes),
        };
        await api.patch(`/projects/${editingId}`, payload);
        toast.push('success', `Project ${form.code.toUpperCase()} updated.`);
      } else {
        await api.post('/projects', {
          name: form.name.trim(), code: form.code.trim(), departmentId: form.departmentId, description: form.description.trim(),
          ownerId: form.ownerId || undefined, division: form.division.trim(), status: form.status, startDate: form.startDate || undefined,
          endDate: form.endDate || undefined, budgetKes: form.budgetKes === '' ? undefined : Number(form.budgetKes),
        });
        toast.push('success', `Project ${form.code.toUpperCase()} created.`);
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

  const totalStats = useMemo(() => projects.reduce((acc, p) => ({
    total: acc.total + p.stats.total, done: acc.done + p.stats.done, open: acc.open + p.stats.open, overdue: acc.overdue + p.stats.overdue,
  }), { total: 0, done: 0, open: 0, overdue: 0 }), [projects]);

  return (
    <div>
      <PageHead
        title="Projects"
        sub="Delivery portfolios grouped under departments. Projects hold tasks together; the marketplace stays authoritative for the underlying commercial records."
        actions={canWrite ? <Button variant="primary" icon="plus" onClick={openAdd}>New project</Button> : undefined}
      />

      {error && <div className="mb-12"><Banner tone="error">{error}</Banner></div>}

      <div className="grid mb-16">
        {[
          { label: 'Projects', value: projects.length, sub: `${counts.ACTIVE || 0} active · ${counts.PLANNED || 0} planned`, icon: 'projects', tone: 'indigo' },
          { label: 'Open tasks in projects', value: totalStats.open, sub: `${totalStats.total} total tasks`, icon: 'tasks', tone: 'cyan' },
          { label: 'Completed tasks', value: totalStats.done, sub: totalStats.total ? `${Math.round((totalStats.done / totalStats.total) * 100)}% completion` : 'No tasks yet', icon: 'check', tone: 'green' },
          { label: 'Overdue in projects', value: totalStats.overdue, sub: totalStats.overdue ? 'Needs supervisor attention' : 'Nothing overdue', icon: 'alert', tone: totalStats.overdue ? 'red' : 'gray' },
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

      <div className="filter-bar">
        <div className="tabs-pill">
          {(['ALL', ...STATUSES] as Array<typeof statusTab>).map((s) => (
            <button key={s} className={statusTab === s ? 'active' : ''} onClick={() => setStatusTab(s)}>
              {s === 'ALL' ? 'All' : humanise(s)} <span className="count">{counts[s] ?? 0}</span>
            </button>
          ))}
        </div>
        <SearchInput value={q} onChange={setQ} placeholder="Search projects, codes or owners…" />
        <Select className="sm" style={{ width: 200 }} value={deptFilter} onChange={(e) => setDeptFilter(e.target.value)}>
          <option value="">All departments</option>
          {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
        </Select>
        <span className="grow" />
        <span className="small muted">{filtered.length} project{filtered.length === 1 ? '' : 's'}</span>
      </div>

      {loading ? <div className="card"><Loading /></div> : filtered.length === 0 ? (
        <div className="card">
          <Empty icon="projects" title="No projects match" text={projects.length === 0 ? 'Create a project to group related tasks, owners and deadlines.' : 'Try a different status, department or search term.'} action={canWrite && projects.length === 0 ? <Button variant="primary" size="sm" icon="plus" onClick={openAdd}>New project</Button> : undefined} />
        </div>
      ) : (
        <div className="grid">
          {filtered.map((p) => (
            <div className="col-4" key={p.id}>
              <div className="card card-pad hover" style={{ height: '100%', display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div className="row-between" style={{ alignItems: 'flex-start' }}>
                  <div className="row-wrap" style={{ gap: 6 }}>
                    <span className="code-tag">{p.code}</span>
                    <Pill tone={statusTone(p.status)} dot>{humanise(p.status)}</Pill>
                  </div>
                  {p.stats.overdue > 0 && <Pill tone="red">{p.stats.overdue} overdue</Pill>}
                </div>
                <div>
                  <div className="card-title" style={{ fontSize: 15.5 }}>{p.name}</div>
                  <div className="small muted mt-4" style={{ lineHeight: 1.5, minHeight: 36 }}>{p.description || 'No description recorded.'}</div>
                </div>

                <div>
                  <div className="row-between xs muted mb-8" style={{ marginBottom: 4 }}>
                    <span>Progress · {p.stats.done}/{p.stats.total} tasks done</span>
                    <span className="strong" style={{ color: 'var(--text)' }}>{p.progress}%</span>
                  </div>
                  <Progress value={p.progress} color={p.progress >= 100 ? 'green' : p.stats.overdue ? 'amber' : ''} />
                </div>

                <div className="row-wrap" style={{ gap: 6 }}>
                  <Pill tone="gray">{p.departmentName || 'No department'}</Pill>
                  <Pill tone="gray">{p.ownerName || 'No owner'}</Pill>
                  {p.division && <Pill tone="outline">{p.division}</Pill>}
                </div>

                <div className="row-between small muted" style={{ marginTop: 'auto', paddingTop: 6 }}>
                  <span>{fmtDateOnly(p.startDate)}{p.endDate ? ` → ${fmtDateOnly(p.endDate)}` : ''}</span>
                  {p.budgetKes !== null && <span className="strong" style={{ color: 'var(--text-2)' }}>{fmtKes(p.budgetKes, true)}</span>}
                </div>

                <Button variant="outline" size="sm" block icon="arrowRight" onClick={() => setDetailId(p.id)}>Open project</Button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Detail drawer */}
      <Drawer
        open={!!detailId} onClose={() => setDetailId(null)} size="lg"
        title={detailLoading ? 'Loading project…' : (detail?.name || 'Project')}
        sub={detail ? <span className="row-wrap" style={{ gap: 6 }}><span className="code-tag">{detail.code}</span><Pill tone={statusTone(detail.status)} dot>{humanise(detail.status)}</Pill><span>{detail.departmentName || 'No department'}</span></span> : undefined}
        footer={detail && canWrite ? <Button variant="primary" icon="edit" onClick={() => openEdit(detail)}>Edit project</Button> : undefined}
      >
        {detailLoading || !detail ? <Loading label="Loading project…" /> : (
          <>
            {detail.description && <p className="small mb-16" style={{ lineHeight: 1.55 }}>{detail.description}</p>}

            <div className="card card-pad mb-16">
              <div className="row-between mb-8">
                <span className="small strong">Delivery progress</span>
                <span className="strong">{detail.progress}%</span>
              </div>
              <Progress value={detail.progress} thick color={detail.progress >= 100 ? 'green' : detail.stats.overdue ? 'amber' : ''} />
              <div className="row-wrap mt-12" style={{ gap: 6 }}>
                <Pill tone="indigo">{detail.stats.total} tasks</Pill>
                <Pill tone="cyan">{detail.stats.open} open</Pill>
                <Pill tone="green">{detail.stats.done} done</Pill>
                <Pill tone="amber">{detail.stats.submitted} awaiting review</Pill>
                <Pill tone={detail.stats.overdue ? 'red' : 'gray'}>{detail.stats.overdue} overdue</Pill>
              </div>
            </div>

            <div className="card card-pad mb-16">
              <div className="card-title mb-12">Project record</div>
              <div className="kv-grid">
                <KV k="Code" v={<span className="mono">{detail.code}</span>} />
                <KV k="Status" v={<StatusPill status={detail.status} />} />
                <KV k="Department" v={detail.departmentName || '—'} />
                <KV k="Owner" v={detail.ownerName || '—'} />
                <KV k="Division" v={detail.division || '—'} />
                <KV k="Budget" v={detail.budgetKes !== null ? fmtKes(detail.budgetKes) : 'Not set'} />
                <KV k="Start date" v={fmtDateOnly(detail.startDate)} />
                <KV k="Target end date" v={detail.endDate ? fmtDateOnly(detail.endDate) : 'Open-ended'} />
              </div>
            </div>

            <div className="card card-pad">
              <div className="row-between mb-8">
                <div className="card-title">Tasks ({detail.tasks.length})</div>
                <span className="xs muted">Ordered by due date</span>
              </div>
              {detail.tasks.length === 0 ? (
                <Empty icon="tasks" title="No tasks in this project" text="Create a task and attach it to this project so delivery rolls up here." />
              ) : (
                <div className="col gap-8">
                  {detail.tasks.map((t) => (
                    <div className="list-row" key={t.id} style={{ padding: '9px 0' }}>
                      <span className="code-tag">{t.ref}</span>
                      <div className="grow" style={{ minWidth: 0 }}>
                        <div className="small strong truncate">{t.title}</div>
                        <div className="xs muted">{t.owner_name || 'Unassigned'}{t.due_at ? ` · due ${fmtDateOnly(t.due_at)}` : ' · no due date'}</div>
                      </div>
                      <div style={{ width: 70 }}>
                        <Progress value={t.progress} thin color={t.progress >= 100 ? 'green' : ''} />
                      </div>
                      <StatusPill status={t.status} />
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        )}
      </Drawer>

      {/* Create / edit modal */}
      <Modal
        open={formOpen} onClose={() => setFormOpen(false)}
        title={editingId ? 'Edit project' : 'New project'}
        sub={editingId ? 'Project code and department stay fixed. Every change is audited.' : 'Group related tasks under a single delivery portfolio.'}
        size="lg"
        footer={<><Button variant="ghost" onClick={() => setFormOpen(false)}>Cancel</Button><Button variant="primary" icon="check" loading={saving} onClick={() => void submit()}>{editingId ? 'Save changes' : 'Create project'}</Button></>}
      >
        <form className="col gap-12" onSubmit={(e) => void submit(e)}>
          {formError && <Banner tone="error">{formError}</Banner>}
          <div className="form-grid">
            <Field label="Project name" required className="span-2">
              <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g. Upper Hill Lettings Portfolio" autoFocus />
            </Field>
            <Field label="Project code" required hint="Short unique code, e.g. PRJ-PROP-01.">
              <Input value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })} placeholder="PRJ-001" disabled={!!editingId} />
            </Field>
            <Field label="Department" required>
              <Select value={form.departmentId} onChange={(e) => setForm({ ...form, departmentId: e.target.value })} disabled={!!editingId}>
                <option value="">Select department…</option>
                {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
              </Select>
            </Field>
            <Field label="Project owner">
              <Select value={form.ownerId} onChange={(e) => setForm({ ...form, ownerId: e.target.value })}>
                <option value="">{editingId ? 'Keep current owner' : 'Me (default)'}</option>
                {employees.map((emp) => <option key={emp.id} value={emp.id}>{emp.name} — {emp.title}</option>)}
              </Select>
            </Field>
            <Field label="Division / marketplace line">
              <Input value={form.division} onChange={(e) => setForm({ ...form, division: e.target.value })} placeholder="e.g. Property Operations" />
            </Field>
            <Field label="Status">
              <Select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
                {STATUSES.map((s) => <option key={s} value={s}>{humanise(s)}</option>)}
              </Select>
            </Field>
            <Field label="Budget (KES)">
              <Input type="number" min={0} value={form.budgetKes} onChange={(e) => setForm({ ...form, budgetKes: e.target.value })} placeholder="e.g. 450000" />
            </Field>
            <Field label="Start date">
              <Input type="date" value={form.startDate} onChange={(e) => setForm({ ...form, startDate: e.target.value })} disabled={!!editingId} />
            </Field>
            <Field label="Target end date">
              <Input type="date" value={form.endDate} onChange={(e) => setForm({ ...form, endDate: e.target.value })} />
            </Field>
            <Field label="Description" className="span-2">
              <Textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="What outcome does this project deliver?" />
            </Field>
          </div>
          {!editingId && (
            <Banner tone="info">
              <b>Marketplace owns commercial records.</b> This project groups internal delivery work. Listings, orders, payments and payouts remain in the marketplace — work raised from marketplace events arrives as tasks automatically.
            </Banner>
          )}
        </form>
      </Modal>
    </div>
  );
}
