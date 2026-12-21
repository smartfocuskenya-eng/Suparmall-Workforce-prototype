import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { api, ApiError, buildQuery, errorMessage } from '../api';
import { useAuth } from '../auth';
import type {
  AvailabilityCheck, Department, Employee, Project, Task, TaskDetailResponse,
} from '../types';
import { Icon } from '../icons';
import {
  Avatar, Banner, Button, Drawer, Empty, Field, Input, Loading, Modal, PageHead, Pill, Progress,
  SearchInput, Select, StatusPill, Textarea, useToast, statusTone,
} from '../ui';
import { COLORS } from '../components/Charts';
import { fmtDayTime, fmtRelative, fmtShortDate, humanise, toDateTimeInput, toDateInput } from '../format';

const PRIORITIES = ['LOW', 'MEDIUM', 'HIGH', 'URGENT'];
const ALL_STATUSES = ['DRAFT', 'OPEN', 'ASSIGNED', 'IN_PROGRESS', 'SUBMITTED', 'COMPLETED', 'APPROVED', 'BLOCKED', 'WAITING_CUSTOMER', 'WAITING_VENDOR', 'REJECTED', 'CANCELLED'];
const TERMINAL = ['COMPLETED', 'APPROVED', 'CANCELLED'];

const BOARD_COLUMNS: Array<{ id: string; title: string; statuses: string[]; color: string }> = [
  { id: 'OPEN', title: 'Open', statuses: ['DRAFT', 'OPEN', 'ASSIGNED'], color: COLORS.indigo },
  { id: 'IN_PROGRESS', title: 'In progress', statuses: ['IN_PROGRESS'], color: COLORS.cyan },
  { id: 'WAITING', title: 'Blocked / waiting', statuses: ['BLOCKED', 'WAITING_CUSTOMER', 'WAITING_VENDOR'], color: COLORS.amber },
  { id: 'SUBMITTED', title: 'In review', statuses: ['SUBMITTED'], color: COLORS.terra },
  { id: 'CLOSED', title: 'Closed', statuses: ['COMPLETED', 'APPROVED', 'REJECTED', 'CANCELLED'], color: COLORS.green },
];

const priorityTone = (p: string) => (p === 'URGENT' ? 'red' : p === 'HIGH' ? 'amber' : p === 'MEDIUM' ? 'cyan' : 'gray');

const toIso = (local: string): string | undefined => (local ? new Date(local).toISOString() : undefined);

interface NewTaskForm {
  title: string; description: string; departmentId: string; projectId: string; ownerId: string; reviewerId: string;
  priority: string; dueAt: string; estimatedHours: string; division: string;
}

const emptyTaskForm = (departmentId = ''): NewTaskForm => ({
  title: '', description: '', departmentId, projectId: '', ownerId: '', reviewerId: '',
  priority: 'MEDIUM', dueAt: '', estimatedHours: '', division: '',
});

interface AssignForm { ownerId: string; start: string; end: string; dueAt: string; estimatedHours: string; override: boolean; overrideReason: string; }

export default function Tasks() {
  const { user, can } = useAuth();
  const toast = useToast();
  const location = useLocation();
  const navigate = useNavigate();

  const canWrite = can('tasks:write');
  const canAssign = can('tasks:assign');
  const canReview = can('tasks:review');
  const role = user?.role || '';
  const assignerRole = ['ceo', 'ops_head', 'dept_head', 'supervisor'].includes(role);

  // ---------- List state ----------
  const [tasks, setTasks] = useState<Task[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [view, setView] = useState<'board' | 'list'>('board');
  const [q, setQ] = useState('');
  const [mine, setMine] = useState(false);
  const [overdueOnly, setOverdueOnly] = useState(false);
  const [priority, setPriority] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [deptFilter, setDeptFilter] = useState('');
  const [projectFilter, setProjectFilter] = useState('');

  // ---------- Create modal ----------
  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState<NewTaskForm>(emptyTaskForm());
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // ---------- Drawer / detail ----------
  const [detailId, setDetailId] = useState<string | null>(null);
  const [detail, setDetail] = useState<TaskDetailResponse | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);
  const [blockReason, setBlockReason] = useState('');
  const [reviewComment, setReviewComment] = useState('');
  const [assignForm, setAssignForm] = useState<AssignForm>({ ownerId: '', start: '', end: '', dueAt: '', estimatedHours: '', override: false, overrideReason: '' });
  const [availCheck, setAvailCheck] = useState<AvailabilityCheck | null>(null);
  const [availBusy, setAvailBusy] = useState(false);
  const [availError, setAvailError] = useState<string | null>(null);
  const [assignError, setAssignError] = useState<string | null>(null);

  const loadMeta = useCallback(async () => {
    const [eRes, dRes, pRes] = await Promise.allSettled([
      api.get<{ employees: Employee[] }>('/employees'),
      api.get<{ departments: Department[] }>('/departments'),
      api.get<{ projects: Project[] }>('/projects'),
    ]);
    if (eRes.status === 'fulfilled') setEmployees(eRes.value.employees || []);
    if (dRes.status === 'fulfilled') setDepartments(dRes.value.departments || []);
    if (pRes.status === 'fulfilled') setProjects(pRes.value.projects || []);
  }, []);

  const loadTasks = useCallback(async () => {
    setError(null);
    try {
      const res = await api.get<{ tasks: Task[] }>(`/tasks${buildQuery({
        q: q.trim() || undefined, mine: mine || undefined, overdue: overdueOnly || undefined,
        priority: priority || undefined, status: statusFilter || undefined,
        departmentId: deptFilter || undefined, projectId: projectFilter || undefined,
      })}`);
      setTasks(res.tasks);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [q, mine, overdueOnly, priority, statusFilter, deptFilter, projectFilter]);

  useEffect(() => { void loadMeta(); }, [loadMeta]);
  useEffect(() => {
    setLoading(true);
    const id = window.setTimeout(() => { void loadTasks(); }, 180);
    return () => window.clearTimeout(id);
  }, [loadTasks]);

  const resetDetailForms = useCallback((d: TaskDetailResponse) => {
    setProgress(d.task.progress || 0);
    setBlockReason(d.task.blockedReason || '');
    setReviewComment('');
    setActionError(null); setAvailCheck(null); setAvailError(null); setAssignError(null);
    setAssignForm({
      ownerId: d.task.ownerId || '', start: '', end: '',
      dueAt: d.task.dueAt ? toDateTimeInput(new Date(d.task.dueAt)) : '',
      estimatedHours: d.task.estimatedHours !== null && d.task.estimatedHours !== undefined ? String(d.task.estimatedHours) : '',
      override: false, overrideReason: '',
    });
  }, []);

  const loadDetail = useCallback(async (id: string) => {
    setDetailLoading(true);
    try {
      const res = await api.get<TaskDetailResponse>(`/tasks/${id}`);
      setDetail(res);
      resetDetailForms(res);
    } catch (err) {
      toast.push('error', errorMessage(err));
      setDetailId(null);
    } finally {
      setDetailLoading(false);
    }
  }, [resetDetailForms, toast]);

  useEffect(() => {
    if (detailId) { setDetail(null); void loadDetail(detailId); } else setDetail(null);
  }, [detailId, loadDetail]);

  // Deep link from the dashboard: navigate('/tasks', { state: { openTaskId } })
  useEffect(() => {
    const st = (location.state || {}) as { openTaskId?: string };
    if (st.openTaskId) {
      setDetailId(st.openTaskId);
      navigate(location.pathname, { replace: true, state: {} });
    }
  }, [location.state, location.pathname, navigate]);

  // ---------- Create ----------
  const openCreate = () => {
    setForm(emptyTaskForm(deptFilter || departments[0]?.id || user?.departmentId || ''));
    setFormError(null);
    setCreateOpen(true);
  };

  const submitCreate = async (e?: FormEvent) => {
    e?.preventDefault();
    setFormError(null);
    if (!form.title.trim() || !form.departmentId) { setFormError('Title and department are required.'); return; }
    if (form.reviewerId && form.ownerId && form.reviewerId === form.ownerId) {
      setFormError('Rule R-3: the accountable owner cannot also be the reviewer. Pick someone else to review the work.');
      return;
    }
    setSaving(true);
    try {
      const res = await api.post<{ task: Task }>('/tasks', {
        title: form.title.trim(), description: form.description.trim() || undefined, departmentId: form.departmentId,
        projectId: form.projectId || undefined, ownerId: assignerRole && form.ownerId ? form.ownerId : undefined,
        reviewerId: form.reviewerId || undefined, priority: form.priority, division: form.division.trim() || undefined,
        dueAt: toIso(form.dueAt), estimatedHours: form.estimatedHours === '' ? undefined : Number(form.estimatedHours),
      });
      toast.push('success', `${res.task.ref} created${res.task.ownerName ? ` and assigned to ${res.task.ownerName}` : ''}.`);
      setCreateOpen(false);
      await loadTasks();
      setDetailId(res.task.id);
    } catch (err) {
      setFormError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  // ---------- Detail actions ----------
  const refreshAfterAction = async () => {
    if (detailId) await loadDetail(detailId);
    await loadTasks();
  };

  const patchStatus = async (status: string, extra: Record<string, any> = {}, successMsg?: string) => {
    if (!detail) return;
    setActionBusy(true); setActionError(null);
    try {
      await api.patch(`/tasks/${detail.task.id}`, { status, ...extra });
      toast.push('success', successMsg || `${detail.task.ref} moved to ${humanise(status)}.`);
      await refreshAfterAction();
    } catch (err) {
      setActionError(errorMessage(err));
      toast.push('error', errorMessage(err));
    } finally {
      setActionBusy(false);
    }
  };

  const saveProgress = async () => {
    if (!detail) return;
    setActionBusy(true); setActionError(null);
    try {
      await api.patch(`/tasks/${detail.task.id}`, { progress });
      toast.push('success', `${detail.task.ref} progress set to ${progress}%.`);
      await refreshAfterAction();
    } catch (err) {
      setActionError(errorMessage(err));
    } finally {
      setActionBusy(false);
    }
  };

  const submitReview = async (decision: 'APPROVED' | 'REWORK') => {
    if (!detail) return;
    setActionBusy(true); setActionError(null);
    try {
      await api.post(`/tasks/${detail.task.id}/review`, { decision, comment: reviewComment.trim() || undefined });
      toast.push('success', decision === 'APPROVED' ? `${detail.task.ref} approved and completed.` : `${detail.task.ref} returned to the owner for rework.`);
      setReviewComment('');
      await refreshAfterAction();
    } catch (err) {
      setActionError(errorMessage(err));
      toast.push('error', errorMessage(err));
    } finally {
      setActionBusy(false);
    }
  };

  const runAvailability = async () => {
    if (!detail) return;
    if (!assignForm.ownerId || !assignForm.start) { setAvailError('Choose an employee and a start time first.'); return; }
    setAvailBusy(true); setAvailError(null);
    try {
      const res = await api.get<AvailabilityCheck>(`/tasks/${detail.task.id}/availability${buildQuery({
        ownerId: assignForm.ownerId, start: toIso(assignForm.start), end: toIso(assignForm.end),
      })}`);
      setAvailCheck(res);
    } catch (err) {
      setAvailError(errorMessage(err));
    } finally {
      setAvailBusy(false);
    }
  };

  const doAssign = async (override: boolean) => {
    if (!detail) return;
    if (!assignForm.ownerId) { setAssignError('Choose the single accountable owner.'); return; }
    if (override && !assignForm.overrideReason.trim()) { setAssignError('An override reason is required to assign over a conflict.'); return; }
    setActionBusy(true); setAssignError(null);
    try {
      await api.post(`/tasks/${detail.task.id}/assign`, {
        ownerId: assignForm.ownerId,
        startAt: toIso(assignForm.start), endAt: toIso(assignForm.end), dueAt: toIso(assignForm.dueAt),
        estimatedHours: assignForm.estimatedHours === '' ? undefined : Number(assignForm.estimatedHours),
        override: override || undefined, overrideReason: override ? assignForm.overrideReason.trim() : undefined,
      });
      toast.push('success', `Owner updated on ${detail.task.ref}. The assignee has been notified.`);
      setAvailCheck(null);
      await refreshAfterAction();
    } catch (err) {
      if (err instanceof ApiError && err.code === 'AVAILABILITY_CONFLICT' && err.details) {
        setAvailCheck(err.details as AvailabilityCheck);
        setAssignError('The eight-point check found a conflict. Pick the suggested slot, change the time, or override with a documented reason.');
      } else {
        setAssignError(errorMessage(err));
      }
    } finally {
      setActionBusy(false);
    }
  };

  const task = detail?.task || null;
  const isOwner = !!task && task.ownerId === user?.id;
  const isManager = !!task && (
    ['ceo', 'ops_head', 'hr', 'finance'].includes(role) || task.supervisorId === user?.id || task.createdBy === user?.id
    || (['dept_head', 'supervisor'].includes(role) && !!user?.departmentId && task.departmentId === user.departmentId)
  );
  const canAct = isOwner || isManager;
  const locked = !!task && TERMINAL.includes(task.status);
  const active = !!task && !locked;

  const grouped = useMemo(() => {
    const map: Record<string, Task[]> = {};
    for (const col of BOARD_COLUMNS) map[col.id] = tasks.filter((t) => col.statuses.includes(t.status));
    return map;
  }, [tasks]);

  const summary = useMemo(() => ({
    open: tasks.filter((t) => !TERMINAL.includes(t.status)).length,
    overdue: tasks.filter((t) => t.overdue).length,
    submitted: tasks.filter((t) => t.status === 'SUBMITTED').length,
    blocked: tasks.filter((t) => ['BLOCKED', 'WAITING_CUSTOMER', 'WAITING_VENDOR'].includes(t.status)).length,
  }), [tasks]);

  const activeFilterCount = [q.trim(), priority, statusFilter, deptFilter, projectFilter].filter(Boolean).length + (mine ? 1 : 0) + (overdueOnly ? 1 : 0);

  const clearFilters = () => {
    setQ(''); setMine(false); setOverdueOnly(false); setPriority(''); setStatusFilter(''); setDeptFilter(''); setProjectFilter('');
  };

  const reviewerOptions = useMemo(() => employees.filter((e) => e.id !== form.ownerId), [employees, form.ownerId]);

  const renderTaskCard = (t: Task) => (
    <button type="button" key={t.id} className="task-card" onClick={() => setDetailId(t.id)}>
      <div className="tc-ref">
        <span className="code-tag">{t.ref}</span>
        <Pill tone={priorityTone(t.priority)}>{humanise(t.priority)}</Pill>
      </div>
      <div className="tc-title">{t.title}</div>
      <div className="tc-meta">
        <span className="row" style={{ gap: 5, minWidth: 0 }}>
          {t.ownerId ? <Avatar name={t.ownerName} size="xs" /> : <span className="stat-icon tone-gray" style={{ width: 22, height: 22, borderRadius: 7 }}><Icon name="employees" size={12} /></span>}
          <span className="truncate">{t.ownerName || 'Unassigned'}</span>
        </span>
        <span className={`tc-due${t.overdue ? ' overdue' : ''}`}>
          <Icon name={t.overdue ? 'alert' : 'clock'} size={12} />
          {t.dueAt ? fmtShortDate(t.dueAt) : 'No due date'}
        </span>
      </div>
      <div className="tc-foot">
        <div style={{ flex: 1 }}>
          <Progress value={t.progress} thin color={t.status === 'SUBMITTED' ? 'amber' : t.progress >= 100 ? 'green' : ''} />
        </div>
        <span className="xs muted nowrap">{t.progress}%</span>
        {t.status !== 'OPEN' && t.status !== 'ASSIGNED' && <StatusPill status={t.status} dot={false} />}
      </div>
    </button>
  );

  return (
    <div>
      <PageHead
        title="Tasks"
        sub="One accountable owner per piece of work. Submit for review when ready — approval closes the task, and closed tasks are locked."
        actions={canWrite ? <Button variant="primary" icon="plus" onClick={openCreate}>New task</Button> : undefined}
      />

      {error && <div className="mb-12"><Banner tone="error">{error}</Banner></div>}

      {/* Summary strip */}
      <div className="row-wrap mb-16" style={{ gap: 8 }}>
        <Pill tone="indigo" dot>Board: {tasks.length} tasks</Pill>
        <Pill tone="cyan">{summary.open} open</Pill>
        <Pill tone={summary.overdue ? 'red' : 'gray'}>{summary.overdue} overdue</Pill>
        <Pill tone="amber">{summary.submitted} awaiting review</Pill>
        <Pill tone={summary.blocked ? 'terra' : 'gray'}>{summary.blocked} blocked / waiting</Pill>
        <span className="grow" />
        <div className="tabs-pill">
          <button className={view === 'board' ? 'active' : ''} onClick={() => setView('board')}><Icon name="projects" size={13} /> Board</button>
          <button className={view === 'list' ? 'active' : ''} onClick={() => setView('list')}><Icon name="audit" size={13} /> List</button>
        </div>
      </div>

      {/* Filters */}
      <div className="filter-bar">
        <SearchInput value={q} onChange={setQ} placeholder="Search title, ref or description…" />
        <Select className="sm" style={{ width: 150 }} value={priority} onChange={(e) => setPriority(e.target.value)} aria-label="Priority">
          <option value="">All priorities</option>
          {PRIORITIES.map((p) => <option key={p} value={p}>{humanise(p)}</option>)}
        </Select>
        <Select className="sm" style={{ width: 180 }} value={deptFilter} onChange={(e) => setDeptFilter(e.target.value)} aria-label="Department">
          <option value="">All departments</option>
          {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
        </Select>
        <Select className="sm" style={{ width: 180 }} value={projectFilter} onChange={(e) => setProjectFilter(e.target.value)} aria-label="Project">
          <option value="">All projects</option>
          {projects.map((p) => <option key={p.id} value={p.id}>{p.code} — {p.name}</option>)}
        </Select>
        {view === 'list' && (
          <Select className="sm" style={{ width: 170 }} value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} aria-label="Status">
            <option value="">All statuses</option>
            {ALL_STATUSES.map((s) => <option key={s} value={s}>{humanise(s)}</option>)}
          </Select>
        )}
        <label className="check" style={{ padding: '4px 2px' }}>
          <input type="checkbox" checked={mine} onChange={(e) => setMine(e.target.checked)} /> My tasks
        </label>
        <label className="check" style={{ padding: '4px 2px' }}>
          <input type="checkbox" checked={overdueOnly} onChange={(e) => setOverdueOnly(e.target.checked)} /> Overdue only
        </label>
        {activeFilterCount > 0 && <Button variant="ghost" size="sm" icon="x" onClick={clearFilters}>Clear filters</Button>}
        <span className="grow" />
        <span className="small muted">{tasks.length} result{tasks.length === 1 ? '' : 's'}</span>
      </div>

      {loading ? <div className="card"><Loading label="Loading tasks…" /></div> : tasks.length === 0 ? (
        <div className="card">
          <Empty
            icon="tasks" title={activeFilterCount ? 'No tasks match these filters' : 'No tasks yet'}
            text={activeFilterCount ? 'Clear or adjust the filters to see more work.' : 'Create a task and name one accountable owner. You can check their availability before assigning.'}
            action={activeFilterCount ? <Button variant="outline" size="sm" onClick={clearFilters}>Clear filters</Button> : canWrite ? <Button variant="primary" size="sm" icon="plus" onClick={openCreate}>New task</Button> : undefined}
          />
        </div>
      ) : view === 'board' ? (
        <div className="board">
          {BOARD_COLUMNS.map((col) => {
            const list = grouped[col.id] || [];
            return (
              <div className="board-col" key={col.id}>
                <div className="board-col-head">
                  <span className="bc-title"><i className="bc-dot" style={{ background: col.color }} /> {col.title}</span>
                  <span className="bc-count">{list.length}</span>
                </div>
                {list.length === 0 ? (
                  <div className="xs muted center" style={{ padding: '22px 6px' }}>Nothing here</div>
                ) : list.map(renderTaskCard)}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="card">
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr><th>Task</th><th>Owner</th><th>Department / project</th><th>Priority</th><th>Status</th><th>Due</th><th>Progress</th></tr>
              </thead>
              <tbody>
                {tasks.map((t) => (
                  <tr key={t.id} className="clickable" onClick={() => setDetailId(t.id)}>
                    <td>
                      <div className="row-wrap" style={{ gap: 6 }}>
                        <span className="code-tag">{t.ref}</span>
                        <span className="cell-main">{t.title}</span>
                      </div>
                      {t.blockedReason && <div className="cell-sub truncate" style={{ maxWidth: 320 }}>Blocked: {t.blockedReason}</div>}
                    </td>
                    <td>
                      {t.ownerId ? (
                        <div className="row" style={{ gap: 7 }}>
                          <Avatar name={t.ownerName} size="xs" />
                          <span className="small">{t.ownerName}</span>
                        </div>
                      ) : <span className="small muted">Unassigned</span>}
                    </td>
                    <td>
                      <div className="small">{t.departmentName || '—'}</div>
                      {t.projectName && <div className="cell-sub">{t.projectName}</div>}
                    </td>
                    <td><Pill tone={priorityTone(t.priority)}>{humanise(t.priority)}</Pill></td>
                    <td><StatusPill status={t.status} /></td>
                    <td className={`small${t.overdue ? ' strong' : ' muted'}`} style={t.overdue ? { color: 'var(--red)' } : undefined}>{t.dueAt ? fmtShortDate(t.dueAt) : '—'}</td>
                    <td style={{ width: 110 }}>
                      <div className="row" style={{ gap: 6 }}>
                        <div className="grow"><Progress value={t.progress} thin color={t.progress >= 100 ? 'green' : ''} /></div>
                        <span className="xs muted">{t.progress}%</span>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ================= Task drawer ================= */}
      <Drawer
        open={!!detailId} onClose={() => setDetailId(null)} size="lg"
        title={detailLoading || !task ? 'Loading task…' : (
          <span className="row-wrap" style={{ gap: 8 }}>
            <span className="code-tag">{task.ref}</span>
            <span>{task.title}</span>
          </span>
        )}
        sub={task ? <span className="row-wrap" style={{ gap: 6 }}><StatusPill status={task.status} /><Pill tone={priorityTone(task.priority)}>{humanise(task.priority)}</Pill>{task.dueAt && <span>Due {fmtDayTime(task.dueAt)}</span>}</span> : undefined}
      >
        {detailLoading || !detail || !task ? <Loading label="Loading task…" /> : (
          <>
            {actionError && <div className="mb-12"><Banner tone="error">{actionError}</Banner></div>}

            {locked && (
              <div className="mb-12">
                <Banner tone="success">
                  <b>{task.status === 'CANCELLED' ? 'Task cancelled and locked.' : 'Task completed through review and locked.'}</b>{' '}
                  Completed work cannot be silently reopened. If follow-up is needed, raise a new linked task — this record stays as the audit evidence.
                </Banner>
              </div>
            )}
            {task.status === 'SUBMITTED' && task.ownerId === user?.id && (
              <div className="mb-12"><Banner tone="info"><b>Submitted for review.</b> Rule R-3: you cannot review your own work. It is now with the named reviewer.</Banner></div>
            )}
            {task.blockedReason && task.status === 'BLOCKED' && (
              <div className="mb-12"><Banner tone="warn"><b>Blocked:</b> {task.blockedReason}</Banner></div>
            )}

            {/* Overview */}
            <div className="card card-pad mb-16">
              <div className="row-between mb-12">
                <span className="small strong">Progress</span>
                <span className="strong">{task.progress}%</span>
              </div>
              <Progress value={task.progress} thick color={task.progress >= 100 ? 'green' : task.overdue ? 'amber' : ''} />
              {task.description && <p className="small mt-12" style={{ lineHeight: 1.55, whiteSpace: 'pre-wrap' }}>{task.description}</p>}
              <div className="divider" />
              <div className="kv-grid">
                <div className="kv"><div className="kv-k">Accountable owner</div><div className="kv-v">{task.ownerId ? <span className="row" style={{ gap: 6 }}><Avatar name={task.ownerName} size="xs" /> {task.ownerName}</span> : <span className="muted">Unassigned</span>}</div></div>
                <div className="kv"><div className="kv-k">Reviewer</div><div className="kv-v">{task.reviewerId === user?.id ? 'You' : (employees.find((e) => e.id === task.reviewerId)?.name || '—')}</div></div>
                <div className="kv"><div className="kv-k">Supervisor</div><div className="kv-v">{task.supervisorName || '—'}</div></div>
                <div className="kv"><div className="kv-k">Department</div><div className="kv-v">{task.departmentName || '—'}</div></div>
                <div className="kv"><div className="kv-k">Project</div><div className="kv-v">{task.projectName ? `${task.projectCode ? `${task.projectCode} · ` : ''}${task.projectName}` : '—'}</div></div>
                <div className="kv"><div className="kv-k">Division</div><div className="kv-v">{task.division || '—'}</div></div>
                <div className="kv"><div className="kv-k">Due</div><div className="kv-v" style={task.overdue ? { color: 'var(--red)' } : undefined}>{task.dueAt ? fmtDayTime(task.dueAt) : 'Not set'}{task.overdue ? ' · overdue' : ''}</div></div>
                <div className="kv"><div className="kv-k">Estimated effort</div><div className="kv-v">{task.estimatedHours ? `${task.estimatedHours}h` : '—'}</div></div>
                <div className="kv"><div className="kv-k">Created</div><div className="kv-v">{fmtRelative(task.createdAt)}</div></div>
                <div className="kv"><div className="kv-k">Completed</div><div className="kv-v">{task.completedAt ? fmtDayTime(task.completedAt) : '—'}</div></div>
              </div>
            </div>

            {/* Owner work controls */}
            {canAct && active && (
              <div className="card card-pad mb-16">
                <div className="card-title mb-8">Update work</div>
                {isOwner && (
                  <>
                    <div className="small muted mb-8">Set your progress, then submit when the work is ready for review.</div>
                    <div className="row mb-8" style={{ gap: 10 }}>
                      <input
                        type="range" min={0} max={100} step={5} value={progress}
                        onChange={(e) => setProgress(Number(e.target.value))} style={{ flex: 1, accentColor: 'var(--indigo)' }} aria-label="Progress percentage"
                      />
                      <span className="strong" style={{ width: 42, textAlign: 'right' }}>{progress}%</span>
                      <Button size="sm" variant="outline" loading={actionBusy} disabled={progress === task.progress} onClick={() => void saveProgress()}>Save progress</Button>
                    </div>
                  </>
                )}
                <div className="row-wrap mt-12">
                  {isOwner && ['OPEN', 'ASSIGNED', 'BLOCKED', 'WAITING_CUSTOMER', 'WAITING_VENDOR'].includes(task.status) && (
                    <Button size="sm" variant="primary" icon="play" loading={actionBusy} onClick={() => void patchStatus('IN_PROGRESS', {}, `${task.ref} is now in progress.`)}>Start work</Button>
                  )}
                  {isOwner && ['IN_PROGRESS', 'BLOCKED', 'WAITING_CUSTOMER', 'WAITING_VENDOR'].includes(task.status) && (
                    <Button size="sm" variant="success" icon="send" loading={actionBusy} onClick={() => void patchStatus('SUBMITTED', {}, `${task.ref} submitted for review.`)}>Submit for review</Button>
                  )}
                  {canAct && ['IN_PROGRESS', 'WAITING_CUSTOMER', 'WAITING_VENDOR'].includes(task.status) && (
                    <Button size="sm" variant="outline" icon="alert" loading={actionBusy} onClick={() => setActionError(null)}>Mark blocked below</Button>
                  )}
                  {task.status === 'WAITING_CUSTOMER' && (
                    <Button size="sm" variant="outline" loading={actionBusy} onClick={() => void patchStatus('IN_PROGRESS', {}, `${task.ref} resumed.`)}>Resume work</Button>
                  )}
                </div>
                <div className="form-grid mt-12">
                  <Field label="Mark as blocked / waiting" hint="Blocked needs a reason. Waiting statuses pause the clock visibly for your supervisor.">
                    <div className="input-group">
                      <Select
                        value="" onChange={(e) => {
                          const v = e.target.value;
                          if (!v) return;
                          if (v === 'BLOCKED') { if (!blockReason.trim()) { setActionError('Enter a blocker reason first, then choose Blocked.'); return; } void patchStatus('BLOCKED', { blockedReason: blockReason.trim() }, `${task.ref} marked blocked.`); }
                          else void patchStatus(v, {}, `${task.ref} moved to ${humanise(v)}.`);
                        }}
                      >
                        <option value="">Change status…</option>
                        {task.status !== 'BLOCKED' && <option value="BLOCKED">Blocked</option>}
                        {task.status !== 'WAITING_CUSTOMER' && <option value="WAITING_CUSTOMER">Waiting on customer</option>}
                        {task.status !== 'WAITING_VENDOR' && <option value="WAITING_VENDOR">Waiting on vendor</option>}
                      </Select>
                    </div>
                  </Field>
                  <Field label="Blocker / waiting reason">
                    <Input value={blockReason} onChange={(e) => setBlockReason(e.target.value)} placeholder="e.g. Awaiting landlord keys" />
                  </Field>
                </div>
                {isManager && (
                  <div className="row-wrap mt-12">
                    <Button size="xs" variant="danger-soft" icon="x" loading={actionBusy} onClick={() => void patchStatus('CANCELLED', {}, `${task.ref} cancelled.`)}>Cancel task</Button>
                    <span className="xs muted">Supervisor action. Cancelled tasks are locked but retained in the audit trail.</span>
                  </div>
                )}
              </div>
            )}

            {canAct && active && !isOwner && (
              <div className="card card-pad mb-16">
                <div className="card-title mb-8">Supervisor controls</div>
                <div className="row-wrap">
                  {task.status !== 'IN_PROGRESS' && task.status !== 'SUBMITTED' && (
                    <Button size="sm" variant="outline" icon="play" loading={actionBusy} onClick={() => void patchStatus('IN_PROGRESS', {}, `${task.ref} moved to in progress.`)}>Move to in progress</Button>
                  )}
                  <Button size="sm" variant="danger-soft" icon="x" loading={actionBusy} onClick={() => void patchStatus('CANCELLED', {}, `${task.ref} cancelled.`)}>Cancel task</Button>
                </div>
              </div>
            )}

            {/* Review panel */}
            {task.status === 'SUBMITTED' && (
              <div className="card card-pad mb-16" style={{ borderColor: 'rgba(253, 88, 18, 0.35)' }}>
                <div className="row-between mb-8">
                  <div className="card-title">Review decision</div>
                  <Pill tone="amber">R-3 · reviewer ≠ submitter</Pill>
                </div>
                {canReview && task.ownerId !== user?.id ? (
                  <>
                    <div className="small muted mb-8">
                      Approving completes and locks the task at 100%. Requesting rework returns it to {task.ownerName || 'the owner'} as In progress.
                    </div>
                    <Field label="Review comment" hint="Shared with the owner in their notification.">
                      <Textarea value={reviewComment} onChange={(e) => setReviewComment(e.target.value)} placeholder="What was done well? If rework is needed, what must change?" style={{ minHeight: 76 }} />
                    </Field>
                    <div className="row-wrap mt-12">
                      <Button variant="success" icon="check" loading={actionBusy} onClick={() => void submitReview('APPROVED')}>Approve & complete</Button>
                      <Button variant="outline" icon="refresh" loading={actionBusy} onClick={() => void submitReview('REWORK')}>Request rework</Button>
                    </div>
                  </>
                ) : (
                  <Banner tone="warn">
                    {task.ownerId === user?.id
                      ? 'You submitted this work, so rule R-3 prevents you from reviewing it. It is waiting for the named reviewer.'
                      : 'You do not have review authority for this task. It is waiting for the named reviewer or supervisor.'}
                  </Banner>
                )}
              </div>
            )}

            {/* Review history */}
            {detail.reviews.length > 0 && (
              <div className="card card-pad mb-16">
                <div className="card-title mb-8">Review history</div>
                <div className="timeline">
                  {detail.reviews.map((r) => (
                    <div className="timeline-item" key={r.id}>
                      <span className={`tl-dot ${r.decision === 'APPROVED' ? 'green' : 'amber'}`} />
                      <div className="tl-text">
                        <b>{r.decision === 'APPROVED' ? 'Approved' : 'Returned for rework'}</b> by {r.reviewer_name}
                        {r.comment && <div className="small muted">“{r.comment}”</div>}
                        <div className="tl-time">{fmtDayTime(r.created_at)}</div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Assignment & 8-point check */}
            {canAssign && (
              <div className="card card-pad mb-16">
                <div className="row-between mb-8">
                  <div className="card-title">Assignment & availability check</div>
                  <Pill tone="indigo">8-point check</Pill>
                </div>
                <div className="small muted mb-12">
                  Checks working day, working hours, calendar events, approved leave, travel time, field commitments, workload and skills before an owner is assigned.
                </div>
                <div className="form-grid">
                  <Field label="Accountable owner" required>
                    <Select value={assignForm.ownerId} onChange={(e) => { setAssignForm({ ...assignForm, ownerId: e.target.value }); setAvailCheck(null); }}>
                      <option value="">Select employee…</option>
                      {employees.map((emp) => <option key={emp.id} value={emp.id}>{emp.name} — {emp.title}</option>)}
                    </Select>
                  </Field>
                  <Field label="Estimated effort (hours)">
                    <Input type="number" min={0} step={0.5} value={assignForm.estimatedHours} onChange={(e) => setAssignForm({ ...assignForm, estimatedHours: e.target.value })} placeholder="e.g. 4" />
                  </Field>
                  <Field label="Work starts (local time)" hint="Used for the availability window.">
                    <Input type="datetime-local" value={assignForm.start} onChange={(e) => { setAssignForm({ ...assignForm, start: e.target.value }); setAvailCheck(null); }} />
                  </Field>
                  <Field label="Work ends (optional)" hint="Defaults to estimated hours after start.">
                    <Input type="datetime-local" value={assignForm.end} onChange={(e) => { setAssignForm({ ...assignForm, end: e.target.value }); setAvailCheck(null); }} />
                  </Field>
                  <Field label="Due date / time">
                    <Input type="datetime-local" value={assignForm.dueAt} onChange={(e) => setAssignForm({ ...assignForm, dueAt: e.target.value })} />
                  </Field>
                  <div className="field" style={{ justifyContent: 'flex-end' }}>
                    <Button variant="soft" icon="shield" loading={availBusy} onClick={() => void runAvailability()}>Check availability</Button>
                  </div>
                </div>

                {availError && <div className="mt-12"><Banner tone="error">{availError}</Banner></div>}

                {availCheck && (
                  <div className="mt-12">
                    <div className={`banner ${availCheck.available ? 'success' : 'warn'}`} style={{ marginBottom: 10 }}>
                      <Icon name={availCheck.available ? 'check' : 'alert'} size={17} />
                      <div className="grow">
                        <b>{availCheck.available ? `${availCheck.employeeName} is available for this slot.` : `${availCheck.employeeName} has ${availCheck.conflicts.length} conflict${availCheck.conflicts.length === 1 ? '' : 's'} for this slot.`}</b>
                        {availCheck.window && <div className="xs muted mt-4">{fmtDayTime(availCheck.window.start)} → {fmtDayTime(availCheck.window.end)}</div>}
                      </div>
                    </div>
                    {Array.isArray(availCheck.checks) && (
                      <div className="checks-grid mb-12">
                        {availCheck.checks.map((c) => (
                          <div className={`check-row${c.ok ? '' : ' bad'}`} key={c.key}>
                            <span className={`ck ${c.ok ? 'ok' : 'bad'}`}><Icon name={c.ok ? 'check' : 'x'} size={11} /></span>
                            <span>{c.label}</span>
                          </div>
                        ))}
                      </div>
                    )}
                    {availCheck.conflicts.length > 0 && (
                      <div className="col gap-6 mb-12">
                        {availCheck.conflicts.map((c) => (
                          <div className="result-line failed" key={c.code}><Icon name="x" size={14} /><span><b>{c.code.replaceAll('_', ' ').toLowerCase()}:</b> {c.message}</span></div>
                        ))}
                      </div>
                    )}
                    {availCheck.warnings.length > 0 && (
                      <div className="col gap-6 mb-12">
                        {availCheck.warnings.map((w) => (
                          <div className="result-line held" key={w.code}><Icon name="alert" size={14} /><span><b>Advisory:</b> {w.message}</span></div>
                        ))}
                      </div>
                    )}
                    {availCheck.alternative && (
                      <div className="rule-note mb-12">
                        <span className="rn-icon tone-green"><Icon name="clock" size={15} /></span>
                        <div className="grow">
                          <b>Suggested free slot:</b> {fmtDayTime(availCheck.alternative.start)} → {fmtDayTime(availCheck.alternative.end)}
                          <div className="mt-8">
                            <Button
                              size="xs" variant="soft" icon="check"
                              onClick={() => { setAssignForm({ ...assignForm, start: toDateTimeInput(new Date(availCheck.alternative!.start)), end: toDateTimeInput(new Date(availCheck.alternative!.end)), override: false, overrideReason: '' }); setAvailCheck(null); }}
                            >
                              Use this slot
                            </Button>
                          </div>
                        </div>
                      </div>
                    )}
                    {!availCheck.available && (
                      <div className="why-box">
                        <b>Override a conflict</b> only with a documented reason — it is recorded in the audit trail.
                        <div className="row-wrap mt-8">
                          <Input className="sm" style={{ flex: 1, minWidth: 200 }} value={assignForm.overrideReason} onChange={(e) => setAssignForm({ ...assignForm, overrideReason: e.target.value })} placeholder="Reason for overriding the availability conflict" />
                          <Button size="sm" variant="soft-terra" icon="shield" loading={actionBusy} onClick={() => void doAssign(true)}>Assign anyway</Button>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {assignError && <div className="mt-12"><Banner tone={availCheck && !availCheck.available ? 'warn' : 'error'}>{assignError}</Banner></div>}

                {(!availCheck || availCheck.available) && (
                  <div className="row-wrap mt-12">
                    <Button variant="primary" icon="userCheck" loading={actionBusy} onClick={() => void doAssign(false)}>{task.ownerId ? 'Update assignment' : 'Assign task'}</Button>
                    <span className="xs muted">The assignee receives a notification. Reassigning notifies both people.</span>
                  </div>
                )}
              </div>
            )}

            {/* Activity */}
            <div className="card card-pad">
              <div className="card-title mb-8">Activity</div>
              {detail.activity.length === 0 ? <div className="small muted">No activity recorded yet.</div> : (
                <div className="timeline">
                  {detail.activity.map((a) => (
                    <div className="timeline-item" key={a.id}>
                      <span className={`tl-dot ${a.action.includes('APPROVED') || a.action.includes('COMPLETED') ? 'green' : a.action.includes('ASSIGN') || a.action.includes('CREATED') ? '' : 'gray'}`} />
                      <div className="tl-text">
                        {a.summary}
                        <div className="tl-time">{a.actor_name || 'System'} · {fmtRelative(a.created_at)}</div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        )}
      </Drawer>

      {/* ================= Create task modal ================= */}
      <Modal
        open={createOpen} onClose={() => setCreateOpen(false)} title="New task" size="lg"
        sub="Name one accountable owner. If you assign now, the eight-point availability check runs automatically on assignment."
        footer={<><Button variant="ghost" onClick={() => setCreateOpen(false)}>Cancel</Button><Button variant="primary" icon="check" loading={saving} onClick={() => void submitCreate()}>Create task</Button></>}
      >
        <form className="col gap-12" onSubmit={(e) => void submitCreate(e)}>
          {formError && <Banner tone="error">{formError}</Banner>}
          <div className="form-grid">
            <Field label="Title" required className="span-2">
              <Input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="e.g. Complete viewing report for Riverside Apartments" autoFocus />
            </Field>
            <Field label="Description" className="span-2" hint="Context, acceptance criteria and links — the owner should not need to ask what done looks like.">
              <Textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="What needs to be delivered, and how will we know it is complete?" />
            </Field>
            <Field label="Department" required>
              <Select value={form.departmentId} onChange={(e) => setForm({ ...form, departmentId: e.target.value })}>
                <option value="">Select department…</option>
                {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
              </Select>
            </Field>
            <Field label="Project (optional)">
              <Select value={form.projectId} onChange={(e) => setForm({ ...form, projectId: e.target.value })}>
                <option value="">No project</option>
                {projects.map((p) => <option key={p.id} value={p.id}>{p.code} — {p.name}</option>)}
              </Select>
            </Field>
            <Field label="Accountable owner" hint={assignerRole ? 'One person is accountable. Leave blank to create the task unassigned.' : 'Only supervisors and department leads can assign at creation; your task starts unassigned and can be picked up by a manager.'} >
              <Select value={form.ownerId} onChange={(e) => setForm({ ...form, ownerId: e.target.value, reviewerId: form.reviewerId === e.target.value ? '' : form.reviewerId })} disabled={!assignerRole}>
                <option value="">Unassigned</option>
                {employees.map((emp) => <option key={emp.id} value={emp.id}>{emp.name} — {emp.title}</option>)}
              </Select>
            </Field>
            <Field label="Reviewer" hint="Must be different from the owner (rule R-3). Leave blank to default to yourself.">
              <Select value={form.reviewerId} onChange={(e) => setForm({ ...form, reviewerId: e.target.value })}>
                <option value="">Default: me ({user?.name})</option>
                {reviewerOptions.map((emp) => <option key={emp.id} value={emp.id}>{emp.name} — {emp.title}</option>)}
              </Select>
            </Field>
            <Field label="Priority">
              <Select value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })}>
                {PRIORITIES.map((p) => <option key={p} value={p}>{humanise(p)}</option>)}
              </Select>
            </Field>
            <Field label="Due date / time">
              <Input type="datetime-local" value={form.dueAt} onChange={(e) => setForm({ ...form, dueAt: e.target.value })} />
            </Field>
            <Field label="Estimated hours">
              <Input type="number" min={0} step={0.5} value={form.estimatedHours} onChange={(e) => setForm({ ...form, estimatedHours: e.target.value })} placeholder="e.g. 3" />
            </Field>
            <Field label="Division / marketplace line">
              <Input value={form.division} onChange={(e) => setForm({ ...form, division: e.target.value })} placeholder="e.g. Property Operations" />
            </Field>
          </div>
          <Banner tone="info">
            <b>Rule R-3:</b> the person who does the work can never review it. Owners mark progress and submit; a different named human approves and closes the task.
          </Banner>
        </form>
      </Modal>
    </div>
  );
}
