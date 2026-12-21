import { useCallback, useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { api, buildQuery, errorMessage } from '../api';
import { useAuth } from '../auth';
import type { Department, Employee, Invitation } from '../types';
import { Icon } from '../icons';
import { Avatar, Banner, Button, Drawer, Empty, Field, Input, KV, Loading, Modal, PageHead, Pill, SearchInput, Select, StatusPill, Tabs, Textarea, useToast } from '../ui';
import { fmtDate, fmtDateTime, fmtRelative } from '../format';

const ROLE_OPTIONS = [
  ['ceo', 'Owner / CEO'], ['ops_head', 'Head of Operations'], ['dept_head', 'Department Head'], ['hr', 'HR Administrator'],
  ['supervisor', 'Supervisor'], ['tech', 'Technology Administrator'], ['finance', 'Finance Officer'], ['marketing', 'Marketing Officer'],
  ['support', 'Customer Support'], ['employee', 'Employee / Operations Officer'], ['field', 'Field Officer'], ['reviewer', 'Reviewer'],
] as const;

const EMPLOYMENT_TYPES = ['Permanent', 'Contract', 'Intern', 'Probation'];
const ALL_DAYS = [1, 2, 3, 4, 5, 6, 0];
const DAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

interface FormState {
  name: string; preferredName: string; email: string; phone: string; title: string; role: string;
  departmentId: string; managerId: string; employmentType: string; startDate: string; workLocation: string;
  workStart: string; workEnd: string; workDays: number[]; fieldwork: boolean; mfaEnabled: boolean;
  skills: string; marketplaceTags: string; onboardingStatus?: string;
}

const emptyForm = (departmentId = ''): FormState => ({
  name: '', preferredName: '', email: '', phone: '', title: '', role: 'employee', departmentId, managerId: '',
  employmentType: 'Permanent', startDate: new Date().toISOString().slice(0, 10), workLocation: 'Nairobi HQ — Upper Hill',
  workStart: '08:30', workEnd: '17:30', workDays: [1, 2, 3, 4, 5], fieldwork: false, mfaEnabled: false, skills: '[]', marketplaceTags: '',
});

interface InviteResult { id: string; expiresAt: string; token?: string; url?: string; forName?: string; forEmail?: string }

export default function Employees() {
  const { user, can } = useAuth();
  const toast = useToast();
  const canWrite = can('employees:write');
  const [tab, setTab] = useState<'people' | 'invitations'>('people');
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [scope, setScope] = useState('full');
  const [departments, setDepartments] = useState<Department[]>([]);
  const [invitations, setInvitations] = useState<Invitation[]>([]);
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [deptFilter, setDeptFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [detailId, setDetailId] = useState<string | null>(null);
  const [detail, setDetail] = useState<any>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const [addOpen, setAddOpen] = useState(false);
  const [form, setForm] = useState<FormState>(emptyForm());
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [invite, setInvite] = useState<InviteResult | null>(null);

  const [editOpen, setEditOpen] = useState(false);
  const [editForm, setEditForm] = useState<FormState>(emptyForm());
  const [editSaving, setEditSaving] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  const [suspendOpen, setSuspendOpen] = useState(false);
  const [suspendReason, setSuspendReason] = useState('');
  const [actionBusy, setActionBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true); setError(null);
    try {
      const [empRes, depRes] = await Promise.all([
        api.get<{ employees: Employee[]; scope: string }>(`/employees${buildQuery({ q: q || undefined, status: status || undefined, departmentId: deptFilter || undefined })}`),
        api.get<{ departments: Department[] }>('/departments'),
      ]);
      setEmployees(empRes.employees); setScope(empRes.scope || 'full');
      setDepartments(depRes.departments);
      if (canWrite) {
        const inv = await api.get<{ invitations: Invitation[] }>('/invitations');
        setInvitations(inv.invitations);
      }
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [q, status, deptFilter, canWrite]);

  useEffect(() => {
    const id = window.setTimeout(load, 200);
    return () => window.clearTimeout(id);
  }, [load]);

  const loadDetail = useCallback(async (id: string) => {
    setDetailLoading(true); setDetail(null);
    try {
      const res = await api.get<any>(`/employees/${id}`);
      setDetail(res);
    } catch (err) {
      toast.push('error', errorMessage(err));
      setDetailId(null);
    } finally {
      setDetailLoading(false);
    }
  }, []);

  useEffect(() => { if (detailId) loadDetail(detailId); else setDetail(null); }, [detailId, loadDetail]);

  const openAdd = () => { setForm(emptyForm(departments[0]?.id || '')); setFormError(null); setAddOpen(true); };

  const submitAdd = async (e: FormEvent) => {
    e.preventDefault(); setFormError(null);
    if (!form.name.trim() || !form.email.trim() || !form.title.trim() || !form.departmentId) { setFormError('Name, work email, job title and department are required.'); return; }
    setSaving(true);
    try {
      const res = await api.post<{ employee: Employee; invitation: InviteResult }>('/employees', {
        name: form.name.trim(), preferredName: form.preferredName.trim() || undefined, email: form.email.trim(), phone: form.phone.trim() || undefined,
        title: form.title.trim(), role: form.role, departmentId: form.departmentId, managerId: form.managerId || undefined,
        employmentType: form.employmentType, startDate: form.startDate, workLocation: form.workLocation, workStart: form.workStart, workEnd: form.workEnd,
        workDays: form.workDays, fieldwork: form.fieldwork, mfaEnabled: form.mfaEnabled,
        skills: form.skills.split(',').map((s) => s.trim()).filter(Boolean),
        marketplaceTags: form.marketplaceTags.split(',').map((s) => s.trim()).filter(Boolean),
      });
      setAddOpen(false);
      setInvite({ ...res.invitation, forName: res.employee.name, forEmail: res.employee.email });
      toast.push('success', `Employee created. Invitation issued to ${res.employee.email}.`);
      await load();
      if (tab === 'invitations') setTab('people');
    } catch (err) {
      setFormError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const openEdit = () => {
    if (!detail?.employee) return;
    const e = detail.employee;
    setEditForm({
      name: e.name || '', preferredName: e.preferredName || '', email: e.email || '', phone: e.phone || '', title: e.title || '',
      role: e.role || 'employee', departmentId: e.departmentId || '', managerId: e.managerId || '', employmentType: e.employmentType || 'Permanent',
      startDate: e.startDate || '', workLocation: e.workLocation || '', workStart: e.workStart || '08:30', workEnd: e.workEnd || '17:30',
      workDays: e.workDays || [1, 2, 3, 4, 5], fieldwork: !!e.fieldwork, mfaEnabled: !!e.mfaEnabled,
      skills: (e.skills || []).join(', '), marketplaceTags: (e.marketplaceTags || []).join(', '), onboardingStatus: e.onboardingStatus,
    });
    setEditError(null); setEditOpen(true);
  };

  const submitEdit = async (e: FormEvent) => {
    e.preventDefault(); setEditError(null); setEditSaving(true);
    try {
      const res = await api.patch<{ employee: Employee }>(`/employees/${detail.employee.id}`, {
        name: editForm.name.trim(), preferredName: editForm.preferredName.trim(), phone: editForm.phone.trim() || '', title: editForm.title.trim(),
        role: editForm.role, departmentId: editForm.departmentId, managerId: editForm.managerId || '', employmentType: editForm.employmentType,
        workLocation: editForm.workLocation, workStart: editForm.workStart, workEnd: editForm.workEnd, workDays: editForm.workDays,
        fieldwork: editForm.fieldwork, mfaEnabled: editForm.mfaEnabled, onboardingStatus: editForm.onboardingStatus,
        skills: editForm.skills.split(',').map((s) => s.trim()).filter(Boolean),
        marketplaceTags: editForm.marketplaceTags.split(',').map((s) => s.trim()).filter(Boolean),
      });
      toast.push('success', `Saved changes to ${res.employee.name}.`);
      setEditOpen(false);
      await loadDetail(detail.employee.id);
      await load();
    } catch (err) {
      setEditError(errorMessage(err));
    } finally {
      setEditSaving(false);
    }
  };

  const doSuspend = async () => {
    if (!suspendReason.trim()) { toast.push('error', 'A suspension reason is required.'); return; }
    setActionBusy(true);
    try {
      await api.post(`/employees/${detail.employee.id}/suspend`, { reason: suspendReason.trim() });
      toast.push('success', `${detail.employee.name} suspended. All active sessions were revoked.`);
      setSuspendOpen(false); setSuspendReason('');
      await loadDetail(detail.employee.id); await load();
    } catch (err) { toast.push('error', errorMessage(err)); } finally { setActionBusy(false); }
  };

  const doReactivate = async () => {
    setActionBusy(true);
    try {
      await api.post(`/employees/${detail.employee.id}/reactivate`, {});
      toast.push('success', `${detail.employee.name} reactivated.`);
      await loadDetail(detail.employee.id); await load();
    } catch (err) { toast.push('error', errorMessage(err)); } finally { setActionBusy(false); }
  };

  const resendInvite = async (inv: Invitation) => {
    try {
      const res = await api.post<{ invitation: InviteResult }>(`/invitations/${inv.id}/resend`, {});
      setInvite({ ...res.invitation, forName: inv.employee_name, forEmail: inv.email });
      toast.push('success', 'Invitation reissued. Share the new link with the employee.');
      await load();
    } catch (err) { toast.push('error', errorMessage(err)); }
  };

  const revokeInvite = async (inv: Invitation) => {
    try {
      await api.post(`/invitations/${inv.id}/revoke`, {});
      toast.push('success', 'Invitation revoked.');
      await load();
      if (detailId) await loadDetail(detailId);
    } catch (err) { toast.push('error', errorMessage(err)); }
  };

  const copyInvite = async () => {
    if (!invite?.url) return;
    try { await navigator.clipboard.writeText(invite.url); toast.push('success', 'Invitation link copied.'); } catch { toast.push('info', invite.url); }
  };

  const fullUrl = (url?: string) => (url && /^https?:\/\//.test(url) ? url : `${window.location.origin}${url || ''}`);

  const managerOptions = useMemo(() => employees.filter((e) => e.role !== 'field' && (!detail?.employee || e.id !== detail.employee.id)), [employees, detail]);

  const toggleDay = (days: number[], day: number) => (days.includes(day) ? days.filter((d) => d !== day) : [...days, day].sort());

  const renderFormFields = (f: FormState, setF: (next: FormState) => void, isEdit: boolean) => (
    <>
      <div className="form-grid">
        <Field label="Full name" required><Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="e.g. Lydia Muthoni" /></Field>
        <Field label="Preferred name"><Input value={f.preferredName} onChange={(e) => setF({ ...f, preferredName: e.target.value })} placeholder="First name used in greetings" /></Field>
        <Field label="Work email" required><Input type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} placeholder="name@suparmall.co.ke" disabled={isEdit} /></Field>
        <Field label="Phone"><Input value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} placeholder="+254 7xx xxx xxx" /></Field>
        <Field label="Job title" required><Input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="e.g. Customer Support Officer" /></Field>
        <Field label="Role (permissions)" required hint="Roles set what the account can see and do. The role matrix is in docs/06-permissions.">
          <Select value={f.role} onChange={(e) => setF({ ...f, role: e.target.value })}>
            {ROLE_OPTIONS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </Select>
        </Field>
        <Field label="Department" required>
          <Select value={f.departmentId} onChange={(e) => setF({ ...f, departmentId: e.target.value })}>
            <option value="">Select department…</option>
            {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </Select>
        </Field>
        <Field label="Manager">
          <Select value={f.managerId} onChange={(e) => setF({ ...f, managerId: e.target.value })}>
            <option value="">No manager</option>
            {managerOptions.map((m) => <option key={m.id} value={m.id}>{m.name} — {m.title}</option>)}
          </Select>
        </Field>
        <Field label="Employment type" required>
          <Select value={f.employmentType} onChange={(e) => setF({ ...f, employmentType: e.target.value })}>
            {EMPLOYMENT_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
          </Select>
        </Field>
        <Field label="Start date"><Input type="date" value={f.startDate} onChange={(e) => setF({ ...f, startDate: e.target.value })} /></Field>
        <Field label="Work location" className="span-2"><Input value={f.workLocation} onChange={(e) => setF({ ...f, workLocation: e.target.value })} /></Field>
        <Field label="Shift start"><Input type="time" value={f.workStart} onChange={(e) => setF({ ...f, workStart: e.target.value })} /></Field>
        <Field label="Shift end"><Input type="time" value={f.workEnd} onChange={(e) => setF({ ...f, workEnd: e.target.value })} /></Field>
        <Field label="Working days" className="span-2" hint="Working days and shift length determine scheduled hours for the R-2 ±15% timesheet tolerance.">
          <div className="row-wrap">
            {ALL_DAYS.map((d) => (
              <label key={d} className="check" style={{ padding: '4px 8px', border: '1px solid var(--border)', borderRadius: 8 }}>
                <input type="checkbox" checked={f.workDays.includes(d)} onChange={() => setF({ ...f, workDays: toggleDay(f.workDays, d) })} /> {DAY_LABELS[d]}
              </label>
            ))}
          </div>
        </Field>
        <Field label="Skills" className="span-2" hint="Comma-separated. Used by the availability engine to suggest the best-fit owner.">
          <Input value={f.skills} onChange={(e) => setF({ ...f, skills: e.target.value })} placeholder="e.g. Property inspection, Customer meetings" />
        </Field>
        <Field label="Marketplace interest tags" className="span-2" hint="Comma-separated codes: re, ac, vh, sh, cl, tr, ev, sv, bk, mkt, fin…">
          <Input value={f.marketplaceTags} onChange={(e) => setF({ ...f, marketplaceTags: e.target.value })} placeholder="e.g. re, ac, vh" />
        </Field>
        {isEdit && (
          <Field label="Operational readiness" className="span-2" hint="Independent of account status. Only READY_FOR_WORK employees can be assigned field operations.">
            <Select value={f.onboardingStatus || 'READY_FOR_WORK'} onChange={(e) => setF({ ...f, onboardingStatus: e.target.value })}>
              <option value="ONBOARDING_INCOMPLETE">Onboarding incomplete</option>
              <option value="PENDING_TRAINING">Pending training</option>
              <option value="READY_FOR_WORK">Ready for work</option>
            </Select>
          </Field>
        )}
        <div className="span-2 row-wrap" style={{ gap: 18 }}>
          <label className="check"><input type="checkbox" checked={f.fieldwork} onChange={(e) => setF({ ...f, fieldwork: e.target.checked })} /> Fieldwork role</label>
          <label className="check"><input type="checkbox" checked={f.mfaEnabled} onChange={(e) => setF({ ...f, mfaEnabled: e.target.checked })} /> Require MFA at sign-in</label>
        </div>
      </div>
      <Banner tone="info">
        <b>Account, employment and readiness are three separate statuses.</b> New employees start with an <b>INVITED</b> account and <b>onboarding incomplete</b>. They activate their own password from the invitation link; field work stays blocked until training is complete.
      </Banner>
    </>
  );

  const detailEmployee: Employee | null = detail?.scope === 'full' ? detail?.employee : detail?.employee || null;

  return (
    <div>
      <PageHead
        title="Employees"
        sub="People directory, account lifecycle and invitations. Account status, employment details and operational readiness are tracked independently."
        actions={canWrite ? <Button variant="primary" icon="plus" onClick={openAdd}>Invite employee</Button> : undefined}
      />

      {canWrite && (
        <div className="mb-12">
          <Tabs
            value={tab} onChange={setTab}
            tabs={[
              { id: 'people', label: 'People', icon: 'employees', count: employees.length },
              { id: 'invitations', label: 'Invitations', icon: 'mail', count: invitations.filter((i) => i.status === 'PENDING').length },
            ]}
          />
        </div>
      )}

      {error && <div className="mb-12"><Banner tone="error">{error}</Banner></div>}
      {scope === 'directory' && (
        <div className="mb-12"><Banner tone="info">You are viewing the staff directory. Contact details, employment terms and account controls are only visible to HR and managers with employee access.</Banner></div>
      )}

      {tab === 'people' && (
        <>
          <div className="filter-bar">
            <SearchInput value={q} onChange={setQ} placeholder="Search name, email, title or employee no…" />
            {scope === 'full' && (
              <>
                <Select className="sm" style={{ width: 168 }} value={status} onChange={(e) => setStatus(e.target.value)}>
                  <option value="">All account statuses</option>
                  <option value="ACTIVE">Active</option>
                  <option value="INVITED">Invited</option>
                  <option value="SUSPENDED">Suspended</option>
                  <option value="LOCKED">Locked</option>
                </Select>
                <Select className="sm" style={{ width: 220 }} value={deptFilter} onChange={(e) => setDeptFilter(e.target.value)}>
                  <option value="">All departments</option>
                  {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                </Select>
              </>
            )}
            <span className="grow" />
            <span className="small muted">{employees.length} {employees.length === 1 ? 'person' : 'people'}</span>
          </div>

          <div className="card">
            {loading ? <Loading /> : employees.length === 0 ? (
              <Empty icon="employees" title="No employees match" text="Adjust the search or filters, or invite a new colleague." action={canWrite ? <Button variant="primary" size="sm" icon="plus" onClick={openAdd}>Invite employee</Button> : undefined} />
            ) : (
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Employee</th><th>Department</th><th>Role</th>
                      {scope === 'full' && <><th>Account</th><th>Readiness</th></>}
                      <th>Location</th>
                    </tr>
                  </thead>
                  <tbody>
                    {employees.map((e) => (
                      <tr key={e.id} className="clickable" onClick={() => setDetailId(e.id)}>
                        <td>
                          <div className="row">
                            <Avatar name={e.name} />
                            <div style={{ minWidth: 0 }}>
                              <div className="cell-main">{e.name}</div>
                              <div className="cell-sub">{scope === 'full' ? `${e.empNo} · ${e.title}` : e.title}</div>
                            </div>
                          </div>
                        </td>
                        <td>{e.departmentName || '—'}</td>
                        <td><Pill tone="gray">{e.roleLabel || e.role}</Pill></td>
                        {scope === 'full' && (
                          <>
                            <td><StatusPill status={e.accountStatus} /></td>
                            <td>
                              <StatusPill status={e.onboardingStatus} dot={false} />
                            </td>
                          </>
                        )}
                        <td className="small muted">{e.workLocation || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}

      {tab === 'invitations' && (
        <div className="card">
          {invitations.length === 0 ? <Empty icon="mail" title="No invitations yet" text="Invitations are created when HR adds a new employee." /> : (
            <div className="table-wrap">
              <table className="table">
                <thead><tr><th>Employee</th><th>Email</th><th>Status</th><th>Issued</th><th>Expires</th><th className="right">Actions</th></tr></thead>
                <tbody>
                  {invitations.map((inv) => (
                    <tr key={inv.id}>
                      <td><div className="cell-main">{inv.employee_name || '—'}</div></td>
                      <td className="small">{inv.email}</td>
                      <td><StatusPill status={inv.status === 'PENDING' && inv.expires_at && new Date(inv.expires_at) < new Date() ? 'EXPIRED' : inv.status} /></td>
                      <td className="small muted">{fmtDate(inv.created_at)}</td>
                      <td className="small muted">{fmtDateTime(inv.expires_at)}</td>
                      <td className="right">
                        {inv.status === 'PENDING' ? (
                          <div className="row" style={{ justifyContent: 'flex-end', gap: 6 }}>
                            <Button size="xs" variant="soft" icon="refresh" onClick={() => resendInvite(inv)}>Reissue link</Button>
                            <Button size="xs" variant="danger-soft" icon="x" onClick={() => revokeInvite(inv)}>Revoke</Button>
                          </div>
                        ) : inv.status === 'EXPIRED' || inv.status === 'REVOKED' ? (
                          <Button size="xs" variant="soft" icon="refresh" onClick={() => resendInvite(inv)}>Reissue link</Button>
                        ) : <span className="xs muted">Accepted {inv.accepted_at ? fmtRelative(inv.accepted_at) : ''}</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ---------- Employee detail drawer ---------- */}
      <Drawer
        open={!!detailId} onClose={() => setDetailId(null)} size="lg"
        title={detailLoading ? 'Loading employee…' : (detailEmployee?.name || 'Employee profile')}
        sub={detail && detail.scope !== 'directory' ? `${detailEmployee?.title} · ${detailEmployee?.empNo}` : detailEmployee?.title}
        footer={detail && detail.scope !== 'directory' && canWrite ? (
          <>
            {detailEmployee?.accountStatus === 'SUSPENDED' || detailEmployee?.accountStatus === 'LOCKED' ? (
              <Button variant="success" icon="userCheck" loading={actionBusy} onClick={doReactivate}>Reactivate account</Button>
            ) : detailEmployee?.role !== 'ceo' && detailEmployee?.id !== user?.id ? (
              <Button variant="danger-soft" icon="userX" onClick={() => { setSuspendReason(''); setSuspendOpen(true); }}>Suspend account</Button>
            ) : null}
            <Button variant="primary" icon="edit" onClick={openEdit}>Edit employee</Button>
          </>
        ) : undefined}
      >
        {detailLoading ? <Loading /> : !detail ? <Empty icon="employees" title="Could not load this profile" /> : (detail.scope === 'directory' || !detailEmployee) ? (
          <>
            <div className="card card-pad">
              <div className="row" style={{ gap: 14 }}>
                <Avatar name={detailEmployee?.name} size="xl" />
                <div>
                  <div className="bold" style={{ fontSize: 18 }}>{detailEmployee?.name}</div>
                  <div className="small muted">{detailEmployee?.title}</div>
                  <div className="row-wrap mt-8"><Pill tone="gray">{detailEmployee?.departmentName || 'No department'}</Pill><Pill tone="indigo">{detailEmployee?.roleLabel || detailEmployee?.role}</Pill></div>
                </div>
              </div>
            </div>
            <div className="mt-16"><Banner tone="info">Directory view: contact details, account status and employment records are restricted to HR and managers.</Banner></div>
          </>
        ) : (
          <>
            {/* Profile header */}
            <div className="card" style={{ overflow: 'hidden' }}>
              <div className="profile-cover" style={{ height: 86 }} />
              <div className="profile-head">
                <div className="row-top" style={{ gap: 14 }}>
                  <Avatar name={detailEmployee.name} size="xl" />
                  <div className="grow" style={{ paddingTop: 40, minWidth: 0 }}>
                    <div className="row-wrap" style={{ gap: 8 }}>
                      <span className="bold" style={{ fontSize: 18 }}>{detailEmployee.name}</span>
                      {detailEmployee.preferredName && detailEmployee.preferredName !== detailEmployee.name.split(' ')[0] && <span className="small muted">“{detailEmployee.preferredName}”</span>}
                    </div>
                    <div className="small muted">{detailEmployee.title} · {detailEmployee.departmentName || 'No department'}</div>
                  </div>
                </div>
                <div className="row-wrap mt-12" style={{ gap: 6 }}>
                  <Pill tone="indigo">{detailEmployee.roleLabel || detailEmployee.role}</Pill>
                  <StatusPill status={detailEmployee.accountStatus} />
                  <Pill tone="cyan">Readiness: {String(detailEmployee.onboardingStatus || '').replaceAll('_', ' ').toLowerCase()}</Pill>
                  <Pill tone="gray">{detailEmployee.employmentType}</Pill>
                  {detailEmployee.mfaEnabled && <Pill tone="terra">MFA on</Pill>}
                </div>
              </div>
            </div>

            {detailEmployee.accountStatus === 'SUSPENDED' && (
              <div className="mt-12"><Banner tone="error"><b>Account suspended.</b> {detailEmployee.suspendedReason || 'All sessions revoked.'} History and audit records are retained; the employee cannot sign in.</Banner></div>
            )}
            {detailEmployee.accountStatus === 'INVITED' && (
              <div className="mt-12"><Banner tone="warn"><b>Invitation pending.</b> This employee has not set a password yet. Reissue the invitation link below if it expired.</Banner></div>
            )}
            {detailEmployee.onboardingStatus !== 'READY_FOR_WORK' && detailEmployee.accountStatus === 'ACTIVE' && (
              <div className="mt-12"><Banner tone="warn"><b>Operational readiness pending.</b> The account is active, but field operations and visits remain blocked until training is marked complete.</Banner></div>
            )}

            {/* Three independent statuses explainer */}
            <div className="grid mt-16" style={{ gap: 10 }}>
              {[
                { label: 'Account', value: detailEmployee.accountStatus, text: 'Can the person sign in?', tone: 'indigo', icon: 'lock' },
                { label: 'Employment', value: detailEmployee.employmentType, text: 'Contract with Suparmall', tone: 'violet', icon: 'briefcase' },
                { label: 'Readiness', value: String(detailEmployee.onboardingStatus || '').replaceAll('_', ' ').toLowerCase(), text: 'May take field work?', tone: 'green', icon: 'shield' },
              ].map((s) => (
                <div className="col-4" key={s.label}>
                  <div className="rule-card" style={{ height: '100%' }}>
                    <span className={`rc-num tone-${s.tone}`}><Icon name={s.icon} size={15} /></span>
                    <div style={{ minWidth: 0 }}>
                      <div className="rc-title">{s.label}</div>
                      <div className="small strong truncate" style={{ textTransform: 'capitalize' }}>{s.value?.replaceAll('_', ' ').toLowerCase()}</div>
                      <div className="rc-text">{s.text}</div>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Stats */}
            <div className="grid mt-16" style={{ gap: 10 }}>
              {[
                { k: 'Open tasks', v: detail.stats?.openTasks ?? 0, sub: `${detail.stats?.overdueTasks ?? 0} overdue`, tone: 'indigo', icon: 'tasks' },
                { k: 'Pending leave', v: detail.stats?.pendingLeave ?? 0, sub: `${detail.stats?.approvedLeaveDays ?? 0} annual days taken`, tone: 'violet', icon: 'leave' },
                { k: 'Unread alerts', v: detail.stats?.unreadNotifications ?? 0, sub: 'in-app notifications', tone: 'amber', icon: 'notifications' },
              ].map((s) => (
                <div className="col-4" key={s.k}>
                  <div className="card card-pad" style={{ padding: '13px 14px' }}>
                    <div className="row-between"><span className="stat-label">{s.k}</span><span className={`stat-icon tone-${s.tone}`} style={{ width: 30, height: 30, borderRadius: 9 }}><Icon name={s.icon} size={14} /></span></div>
                    <div className="stat-value" style={{ fontSize: 22, marginTop: 6 }}>{s.v}</div>
                    <div className="xs muted">{s.sub}</div>
                  </div>
                </div>
              ))}
            </div>

            {/* Details */}
            <div className="card card-pad mt-16">
              <div className="card-title mb-12">Employment & contact</div>
              <div className="kv-grid">
                <KV k="Employee number" v={<span className="mono">{detailEmployee.empNo}</span>} />
                <KV k="Work email" v={detailEmployee.email} />
                <KV k="Phone" v={detailEmployee.phone || '—'} />
                <KV k="Department" v={detailEmployee.departmentName || '—'} />
                <KV k="Manager" v={detail.manager ? `${detail.manager.name} — ${detail.manager.title}` : '—'} />
                <KV k="Start date" v={fmtDate(detailEmployee.startDate)} />
                <KV k="Work location" v={detailEmployee.workLocation || '—'} />
                <KV k="Shift" v={`${detailEmployee.workStart}–${detailEmployee.workEnd} · ${(detailEmployee.workDays || []).map((d: number) => DAY_LABELS[d]).join(', ')}`} />
                <KV k="Calendar provider" v={<span style={{ textTransform: 'capitalize' }}>{detailEmployee.calendarProvider || 'none'}</span>} />
                <KV k="Timezone" v={detailEmployee.timezone || 'Africa/Nairobi'} />
                <KV k="Last sign-in" v={detailEmployee.lastLoginAt ? fmtDateTime(detailEmployee.lastLoginAt) : 'Never'} />
                <KV k="Fieldwork role" v={detailEmployee.fieldwork ? 'Yes' : 'No'} />
              </div>
              {(detailEmployee.skills || []).length > 0 && (
                <>
                  <div className="divider" />
                  <div className="caps mb-8">Skills</div>
                  <div className="row-wrap">{(detailEmployee.skills || []).map((s: string) => <Pill key={s} tone="gray">{s}</Pill>)}</div>
                </>
              )}
              {(detailEmployee.marketplaceTags || []).length > 0 && (
                <>
                  <div className="divider" />
                  <div className="caps mb-8">Marketplace interest tags</div>
                  <div className="row-wrap">{(detailEmployee.marketplaceTags || []).map((s: string) => <span key={s} className="code-tag">{s}</span>)}</div>
                </>
              )}
            </div>

            {/* Invitations */}
            <div className="card card-pad mt-16">
              <div className="card-title mb-8">Invitations & activation</div>
              {(detail.invitations || []).length === 0 ? <div className="small muted">No invitations issued to this employee.</div> : (
                <div className="col gap-8">
                  {detail.invitations.map((inv: any) => (
                    <div className="evidence-item" key={inv.id}>
                      <span className="ev-ic"><Icon name="mail" size={15} /></span>
                      <div className="grow" style={{ minWidth: 0 }}>
                        <div className="small strong">{inv.email}</div>
                        <div className="xs muted">Issued {fmtDateTime(inv.created_at)} · expires {fmtDateTime(inv.expires_at)}{inv.accepted_at ? ` · accepted ${fmtDateTime(inv.accepted_at)}` : ''}</div>
                      </div>
                      <StatusPill status={inv.status === 'PENDING' && inv.expires_at && new Date(inv.expires_at) < new Date() ? 'EXPIRED' : inv.status} />
                      {canWrite && inv.status !== 'ACCEPTED' && (
                        <Button size="xs" variant="soft" icon="refresh" onClick={() => resendInvite({ id: inv.id, email: inv.email, status: inv.status, employee_name: detailEmployee.name })}>Reissue</Button>
                      )}
                    </div>
                  ))}
                </div>
              )}
              {canWrite && detailEmployee.accountStatus !== 'INVITED' && (
                <div className="small muted mt-12">Account access is live. Password resets and MFA changes are handled by the employee from <b>My Account</b>; role or department changes revoke sessions automatically.</div>
              )}
            </div>
          </>
        )}
      </Drawer>

      {/* ---------- Add employee modal ---------- */}
      <Modal
        open={addOpen} onClose={() => setAddOpen(false)} title="Invite a new employee" sub="Creates the employee record and issues a one-time activation link. The employee sets their own password." size="lg"
        footer={<><Button variant="ghost" onClick={() => setAddOpen(false)}>Cancel</Button><Button variant="primary" icon="send" loading={saving} onClick={submitAdd as any}>Create & issue invitation</Button></>}
      >
        <form onSubmit={submitAdd} className="col gap-14">
          {formError && <Banner tone="error">{formError}</Banner>}
          {renderFormFields(form, setForm, false)}
        </form>
      </Modal>

      {/* ---------- Edit employee modal ---------- */}
      <Modal
        open={editOpen} onClose={() => setEditOpen(false)} title={`Edit ${detailEmployee?.name || 'employee'}`} sub="Changes are audited. Changing a role revokes the employee's active sessions." size="lg"
        footer={<><Button variant="ghost" onClick={() => setEditOpen(false)}>Cancel</Button><Button variant="primary" icon="check" loading={editSaving} onClick={submitEdit as any}>Save changes</Button></>}
      >
        <form onSubmit={submitEdit} className="col gap-14">
          {editError && <Banner tone="error">{editError}</Banner>}
          {renderFormFields(editForm, setEditForm, true)}
        </form>
      </Modal>

      {/* ---------- Suspend modal ---------- */}
      <Modal
        open={suspendOpen} onClose={() => setSuspendOpen(false)} title={`Suspend ${detailEmployee?.name || 'account'}`}
        sub="Suspension blocks sign-in immediately and revokes every active session. The employee record, tasks and audit history are kept."
        footer={<><Button variant="ghost" onClick={() => setSuspendOpen(false)}>Cancel</Button><Button variant="danger" icon="userX" loading={actionBusy} onClick={doSuspend}>Suspend account</Button></>}
      >
        <Field label="Reason for suspension" required hint="Recorded on the employee profile and in the immutable audit trail.">
          <Textarea value={suspendReason} onChange={(e) => setSuspendReason(e.target.value)} placeholder="e.g. Pending disciplinary review — access revoked by HR" autoFocus />
        </Field>
      </Modal>

      {/* ---------- Invitation link modal ---------- */}
      <Modal
        open={!!invite} onClose={() => setInvite(null)} title="Activation invitation" sub={invite ? `${invite.forName || ''} · ${invite.forEmail || ''}` : ''}
        footer={<><Button variant="outline" icon="copy" onClick={copyInvite}>Copy link</Button><Button variant="primary" onClick={() => setInvite(null)}>Done</Button></>}
      >
        {invite && (
          <>
            <Banner tone="success">
              <b>Invitation ready (simulated delivery).</b> In production this link is emailed to the employee. In this pilot it is shown here so you can complete onboarding end to end.
            </Banner>
            <div className="mt-12">
              <div className="caps mb-4">One-time activation link</div>
              <div className="code-block">{invite.url ? fullUrl(invite.url) : (invite.token ? `${window.location.origin}/activate/${invite.token}` : 'Link hidden — dev secrets are disabled in this environment.')}</div>
            </div>
            <div className="row-wrap mt-12">
              <Pill tone="amber">Expires {fmtDateTime(invite.expiresAt)}</Pill>
              <Pill tone="gray">Single use</Pill>
              <Pill tone="gray">Employee chooses own password</Pill>
            </div>
          </>
        )}
      </Modal>
    </div>
  );
}
