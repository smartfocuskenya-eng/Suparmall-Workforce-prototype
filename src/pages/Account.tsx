// My Account — profile, independent statuses, self-service details, password change and access summary.
import { useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, errorMessage } from '../api';
import { useAuth } from '../auth';
import { Icon } from '../icons';
import { NAV_META } from '../components/Shell';
import {
  Avatar, Banner, Button, Field, Input, KV, PageHead, Pill, Select, StatusPill, useToast,
} from '../ui';
import { fmtDateOnly, fmtDateTime, fmtRelative, humanise, titleCase } from '../format';
import { passwordChecks } from './Activate';

function accountStatusNote(status: string): string {
  switch (status) {
    case 'ACTIVE': return 'Can sign in with a password (plus MFA when enabled).';
    case 'INVITED': return 'Invitation issued; no password has been set yet.';
    case 'SUSPENDED': return 'Sign-in is blocked. The employment record is unchanged.';
    case 'LOCKED': return 'Locked after repeated failed sign-ins. Contact HR.';
    default: return 'Controlled by HR.';
  }
}

function readinessNote(status: string): string {
  switch (status) {
    case 'READY_FOR_WORK': return 'May be scheduled for field visits and customer-facing work.';
    case 'PENDING_TRAINING': return 'Training or policy acknowledgement outstanding — field visits are blocked.';
    case 'ONBOARDING_INCOMPLETE': return 'Profile or documents incomplete — field visits are blocked.';
    default: return 'Controlled by HR.';
  }
}

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export default function Account() {
  const { user, refreshUser, logout, theme, toggleTheme } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  /* ---------- self-service details ---------- */
  const [phone, setPhone] = useState('');
  const [workLocation, setWorkLocation] = useState('');
  const [calendarProvider, setCalendarProvider] = useState('none');
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileErr, setProfileErr] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    setPhone(user.phone || '');
    setWorkLocation(user.workLocation || '');
    setCalendarProvider(user.calendarProvider || 'none');
  }, [user]);

  /* ---------- password ---------- */
  const [currentPw, setCurrentPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [confirmPw, setConfirmPw] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [pwBusy, setPwBusy] = useState(false);
  const [pwErr, setPwErr] = useState<string | null>(null);

  const checks = useMemo(() => passwordChecks(newPw), [newPw]);
  const allChecksOk = checks.every((c) => c.ok);
  const mismatch = confirmPw.length > 0 && confirmPw !== newPw;
  const sameAsCurrent = newPw.length > 0 && newPw === currentPw;
  const canSubmitPw = !!currentPw && allChecksOk && confirmPw === newPw && newPw.length > 0 && !sameAsCurrent && !pwBusy;

  const navItems = useMemo(() => {
    const keys = user?.nav || [];
    return keys.map((k) => ({ key: k, label: NAV_META[k]?.label || humanise(k), icon: NAV_META[k]?.icon || 'info' }));
  }, [user?.nav]);

  if (!user) return null;

  const dirty = phone.trim() !== (user.phone || '') || workLocation.trim() !== (user.workLocation || '') || calendarProvider !== (user.calendarProvider || 'none');

  const saveProfile = async (e: FormEvent) => {
    e.preventDefault();
    if (savingProfile) return;
    setProfileErr(null);
    setSavingProfile(true);
    try {
      // The PATCH response is the bare public employee (no permissions/nav), so we re-resolve
      // the full session profile from /auth/me instead of writing the partial object into auth state.
      await api.patch('/account', {
        phone: phone.trim(),
        workLocation: workLocation.trim(),
        calendarProvider,
      });
      await refreshUser();
      toast.push('success', 'Profile details saved. The change is recorded in the audit trail.');
    } catch (err) {
      setProfileErr(errorMessage(err));
    } finally {
      setSavingProfile(false);
    }
  };

  const resetProfile = () => {
    setPhone(user.phone || '');
    setWorkLocation(user.workLocation || '');
    setCalendarProvider(user.calendarProvider || 'none');
    setProfileErr(null);
  };

  const changePassword = async (e: FormEvent) => {
    e.preventDefault();
    if (!canSubmitPw) return;
    setPwErr(null);
    setPwBusy(true);
    try {
      const res = await api.post<{ ok: boolean; message: string }>('/auth/change-password', {
        currentPassword: currentPw,
        newPassword: newPw,
      });
      toast.push('success', res?.message || 'Password changed. Please sign in again with your new password.');
      // Every session was revoked server-side (including this one); clear local tokens and return to sign-in.
      await logout();
      navigate('/login', { replace: true });
    } catch (err) {
      setPwErr(errorMessage(err));
    } finally {
      setPwBusy(false);
    }
  };

  const pwType = showPw ? 'text' : 'password';

  return (
    <>
      <PageHead
        title="My Account"
        sub="Your profile, the three independent statuses HR keeps, self-service contact details, password and access summary."
      />

      <div className="grid">
        {/* ---------- Profile ---------- */}
        <div className="col-7">
          <div className="card" style={{ overflow: 'hidden' }}>
            <div className="profile-cover" />
            <div className="profile-head">
              <div className="row" style={{ alignItems: 'flex-end', gap: 13, flexWrap: 'wrap' }}>
                <Avatar name={user.name} size="xl" />
                <div className="grow" style={{ minWidth: 0, paddingBottom: 2 }}>
                  <div className="row-wrap" style={{ gap: 6 }}>
                    <h2 style={{ fontSize: 19, fontWeight: 750, letterSpacing: '-0.02em' }}>{user.name}</h2>
                    {user.preferredName && user.preferredName !== user.name.split(/\s+/)[0] && (
                      <Pill tone="gray" title="Preferred name used in greetings and notifications">Goes by {user.preferredName}</Pill>
                    )}
                  </div>
                  <div className="small muted" style={{ marginTop: 2 }}>
                    {user.title}{user.departmentName ? ` · ${user.departmentName}` : ''}
                  </div>
                </div>
              </div>
              <div className="row-wrap mt-12" style={{ gap: 5 }}>
                <Pill tone="indigo" dot>{user.roleLabel || humanise(user.role)}</Pill>
                <StatusPill status={user.accountStatus} />
                {user.mfaEnabled
                  ? <Pill tone="green" dot title="A 6-digit code is required at sign-in">MFA enabled</Pill>
                  : <Pill tone="amber" dot title="MFA is not enabled for this role">MFA not enabled</Pill>}
                {user.fieldwork && <Pill tone="cyan" dot title="This role may be scheduled for field visits">Fieldwork</Pill>}
              </div>
            </div>

            <div className="card-body" style={{ paddingTop: 2 }}>
              <div className="kv-grid">
                <KV k="Employee number" v={<span className="mono">{user.empNo}</span>} />
                <KV k="Work email" v={user.email} />
                <KV k="Phone" v={user.phone || <span className="muted">Not recorded</span>} />
                <KV k="Work location" v={user.workLocation || <span className="muted">Not recorded</span>} />
                <KV k="Calendar provider" v={user.calendarProvider === 'none' || !user.calendarProvider ? <span className="muted">None</span> : titleCase(user.calendarProvider)} />
                <KV k="Last sign-in" v={user.lastLoginAt ? `${fmtDateTime(user.lastLoginAt)} · ${fmtRelative(user.lastLoginAt)}` : <span className="muted">Never</span>} />
                <KV k="Working days & hours" v={`${user.workDays?.length ? user.workDays.map((d) => DAY_NAMES[d] || String(d)).join(', ') : '—'} · ${user.workStart}–${user.workEnd}`} />
                <KV k="Timezone" v={user.timezone} />
              </div>
            </div>
            <div className="card-foot">
              Name, title, role, department and status are maintained by HR. Use the self-service form below to update your phone, work location and calendar preference.
            </div>
          </div>
        </div>

        {/* ---------- Three independent statuses ---------- */}
        <div className="col-5">
          <div className="card" style={{ height: '100%' }}>
            <div className="card-head">
              <div>
                <div className="card-title">Three independent statuses</div>
                <div className="card-sub">Account access, employment and onboarding readiness are separate records. One never silently rewrites another.</div>
              </div>
              <span className="stat-icon tone-indigo" style={{ width: 34, height: 34, borderRadius: 10 }}><Icon name="shield" size={16} /></span>
            </div>
            <div className="card-body">
              <div className="rule-strip" style={{ gridTemplateColumns: '1fr' }}>
                <div className="rule-card">
                  <span className="rc-num tone-indigo"><Icon name="lock" size={14} /></span>
                  <div className="grow" style={{ minWidth: 0 }}>
                    <div className="row-wrap" style={{ gap: 6 }}>
                      <span className="rc-title">Account status</span>
                      <StatusPill status={user.accountStatus} />
                    </div>
                    <div className="rc-text">{accountStatusNote(user.accountStatus)}</div>
                  </div>
                </div>
                <div className="rule-card">
                  <span className="rc-num tone-green"><Icon name="briefcase" size={14} /></span>
                  <div className="grow" style={{ minWidth: 0 }}>
                    <div className="row-wrap" style={{ gap: 6 }}>
                      <span className="rc-title">Employment</span>
                      <Pill tone="green" dot>{humanise(user.employmentType)}</Pill>
                      <Pill tone="gray">Since {fmtDateOnly(user.startDate)}</Pill>
                    </div>
                    <div className="rc-text">Employment type and start date come from the HR record. Suspending sign-in never ends employment, and ending employment is a separate HR action.</div>
                  </div>
                </div>
                <div className="rule-card">
                  <span className="rc-num tone-amber"><Icon name="userCheck" size={14} /></span>
                  <div className="grow" style={{ minWidth: 0 }}>
                    <div className="row-wrap" style={{ gap: 6 }}>
                      <span className="rc-title">Onboarding readiness</span>
                      <StatusPill status={user.onboardingStatus} />
                    </div>
                    <div className="rc-text">{readinessNote(user.onboardingStatus)}</div>
                  </div>
                </div>
              </div>
              <div className="why-box mt-12" style={{ marginTop: 12 }}>
                <b>Why they stay separate:</b> a <b>READY_FOR_WORK</b> employee whose account is <b>SUSPENDED</b> still has a valid employment record; a <b>PENDING_TRAINING</b> employee can sign in but cannot be sent on field visits. Each status is changed on its own and written to the audit trail.
              </div>
            </div>
          </div>
        </div>

        {/* ---------- Self-service details ---------- */}
        <div className="col-7">
          <div className="card">
            <div className="card-head">
              <div>
                <div className="card-title">Self-service details</div>
                <div className="card-sub">You can edit these three fields yourself. Everything else is HR-controlled.</div>
              </div>
              {dirty && <Pill tone="amber" dot>Unsaved changes</Pill>}
            </div>
            <form onSubmit={(e) => void saveProfile(e)} noValidate>
              <div className="card-body">
                {profileErr && <div style={{ marginBottom: 12 }}><Banner tone="error" icon="alert">{profileErr}</Banner></div>}
                <div className="form-grid">
                  <Field label="Phone number" hint="Used for call-backs and urgent field notifications.">
                    <Input
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+254 7xx xxx xxx"
                      maxLength={40}
                      disabled={savingProfile}
                      autoComplete="tel"
                    />
                  </Field>
                  <Field label="Work location" hint="Where you normally work from, e.g. a hub, site or region.">
                    <Input
                      value={workLocation}
                      onChange={(e) => setWorkLocation(e.target.value)}
                      placeholder="e.g. Nairobi HQ — Upper Hill"
                      maxLength={120}
                      disabled={savingProfile}
                    />
                  </Field>
                  <Field
                    span2
                    label="Calendar preference"
                    hint="Recorded preference for how appointments would be synced. Calendar integrations are simulated in this pilot — no Google or Microsoft account is connected, and no external calendar password is ever collected."
                  >
                    <Select value={calendarProvider} onChange={(e) => setCalendarProvider(e.target.value)} disabled={savingProfile}>
                      <option value="none">Do not sync a calendar</option>
                      <option value="google">Google Calendar</option>
                      <option value="outlook">Outlook Calendar</option>
                    </Select>
                  </Field>
                </div>
              </div>
              <div className="card-foot row-between" style={{ flexWrap: 'wrap' }}>
                <span>Changes are written to the append-only audit trail with your name and the time.</span>
                <span className="row" style={{ gap: 8 }}>
                  <Button variant="ghost" size="sm" disabled={!dirty || savingProfile} onClick={resetProfile}>Reset</Button>
                  <Button type="submit" variant="primary" size="sm" icon="check" loading={savingProfile} disabled={!dirty || savingProfile}>
                    Save details
                  </Button>
                </span>
              </div>
            </form>
          </div>
        </div>

        {/* ---------- Role & permissions ---------- */}
        <div className="col-5">
          <div className="card" style={{ height: '100%' }}>
            <div className="card-head">
              <div>
                <div className="card-title">Role &amp; permissions</div>
                <div className="card-sub">What your role is allowed to see and do.</div>
              </div>
              <Pill tone="indigo" dot>{user.roleLabel || humanise(user.role)}</Pill>
            </div>
            <div className="card-body">
              <div className="caps" style={{ marginBottom: 6 }}>Sidebar modules ({navItems.length})</div>
              <div className="row-wrap" style={{ gap: 5, marginBottom: 14 }}>
                {navItems.length === 0 && <span className="small muted">No navigation modules.</span>}
                {navItems.map((n) => (
                  <span className="chip" key={n.key}><Icon name={n.icon} size={12} /> {n.label}</span>
                ))}
              </div>

              <div className="caps" style={{ marginBottom: 6 }}>Permission codes ({user.permissions?.length || 0})</div>
              <div className="row-wrap" style={{ gap: 4, marginBottom: 14 }}>
                {(user.permissions || []).length === 0 && <span className="small muted">No permissions assigned.</span>}
                {(user.permissions || []).map((p) => (
                  <span className="code-tag" key={p}>{p}</span>
                ))}
              </div>

              <div className="divider" />

              <div className="row-between" style={{ gap: 10, flexWrap: 'wrap' }}>
                <div>
                  <div className="strong" style={{ fontSize: 13 }}>Appearance</div>
                  <div className="field-hint">Saved in this browser only.</div>
                </div>
                <div className="tabs-pill" role="group" aria-label="Theme">
                  <button type="button" className={theme === 'light' ? 'active' : ''} aria-pressed={theme === 'light'} onClick={() => { if (theme !== 'light') toggleTheme(); }}>
                    <Icon name="sun" size={13} /> Light
                  </button>
                  <button type="button" className={theme === 'dark' ? 'active' : ''} aria-pressed={theme === 'dark'} onClick={() => { if (theme !== 'dark') toggleTheme(); }}>
                    <Icon name="moon" size={13} /> Dark
                  </button>
                </div>
              </div>
            </div>
            <div className="card-foot">
              Permissions come from your role and are enforced by the API on every request — hiding a button is never the only control. Role changes are performed by HR or the CEO and audited.
            </div>
          </div>
        </div>

        {/* ---------- Change password ---------- */}
        <div className="col-12">
          <div className="card">
            <div className="card-head">
              <div>
                <div className="card-title">Change password</div>
                <div className="card-sub">Use at least 12 characters with upper and lower case, a number and a symbol. Do not reuse a password from another service.</div>
              </div>
              <span className="stat-icon tone-terra" style={{ width: 34, height: 34, borderRadius: 10 }}><Icon name="lock" size={16} /></span>
            </div>
            <form onSubmit={(e) => void changePassword(e)} noValidate>
              <div className="card-body">
                {pwErr && <div style={{ marginBottom: 12 }}><Banner tone="error" icon="alert">{pwErr}</Banner></div>}
                <div className="form-grid-3">
                  <Field label="Current password" required>
                    <Input
                      type={pwType}
                      value={currentPw}
                      onChange={(e) => setCurrentPw(e.target.value)}
                      autoComplete="current-password"
                      placeholder="Your current password"
                      disabled={pwBusy}
                    />
                  </Field>
                  <Field label="New password" required>
                    <Input
                      type={pwType}
                      value={newPw}
                      onChange={(e) => setNewPw(e.target.value)}
                      autoComplete="new-password"
                      placeholder="At least 12 characters"
                      disabled={pwBusy}
                    />
                  </Field>
                  <Field
                    label="Confirm new password"
                    required
                    error={mismatch ? 'The two passwords do not match.' : sameAsCurrent ? 'Choose a password different from your current one.' : null}
                  >
                    <Input
                      type={pwType}
                      value={confirmPw}
                      onChange={(e) => setConfirmPw(e.target.value)}
                      autoComplete="new-password"
                      placeholder="Repeat the new password"
                      disabled={pwBusy}
                    />
                  </Field>
                </div>

                <div className="row-between mt-12" style={{ alignItems: 'flex-start', gap: 16, flexWrap: 'wrap', marginTop: 12 }}>
                  <div className="grow" style={{ minWidth: 240 }}>
                    <div className="caps" style={{ marginBottom: 4 }}>Password requirements</div>
                    <div className="pw-checks">
                      {checks.map((c) => (
                        <div key={c.key} className={`pw-check${c.ok ? ' ok' : ''}`}>
                          <Icon name={c.ok ? 'check' : 'x'} size={12} /> {c.label}
                        </div>
                      ))}
                      <div className={`pw-check${confirmPw.length > 0 && confirmPw === newPw ? ' ok' : ''}`}>
                        <Icon name={confirmPw.length > 0 && confirmPw === newPw ? 'check' : 'x'} size={12} /> Passwords match
                      </div>
                    </div>
                  </div>
                  <label className="check" style={{ marginTop: 4 }}>
                    <input type="checkbox" checked={showPw} onChange={(e) => setShowPw(e.target.checked)} />
                    Show passwords
                  </label>
                </div>
              </div>
              <div className="card-foot row-between" style={{ flexWrap: 'wrap' }}>
                <span>
                  <Icon name="info" size={13} style={{ verticalAlign: '-2px' }} /> Changing your password revokes every active session, including this one. You will be signed out and asked to sign in again with the new password.
                </span>
                <Button type="submit" variant="primary" size="sm" icon="lock" loading={pwBusy} disabled={!canSubmitPw}>
                  Change password &amp; sign out
                </Button>
              </div>
            </form>
          </div>
        </div>
      </div>
    </>
  );
}
