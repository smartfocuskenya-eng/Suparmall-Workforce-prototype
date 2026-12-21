import { useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api, errorMessage } from '../api';
import { Icon } from '../icons';
import { Banner, Button, Field, Input, Loading, PageHead } from '../ui';
import { fmtDateTime } from '../format';

interface InviteInfo {
  status: string; valid: boolean; email: string; name: string | null; title: string | null;
  department: string | null; expiresAt: string;
}

export function passwordChecks(pw: string) {
  return [
    { key: 'len', label: 'At least 12 characters', ok: pw.length >= 12 },
    { key: 'upper', label: 'One uppercase letter', ok: /[A-Z]/.test(pw) },
    { key: 'lower', label: 'One lowercase letter', ok: /[a-z]/.test(pw) },
    { key: 'digit', label: 'One number', ok: /[0-9]/.test(pw) },
    { key: 'symbol', label: 'One symbol', ok: /[^A-Za-z0-9]/.test(pw) },
  ];
}

export default function Activate() {
  const { token = '' } = useParams();
  const [info, setInfo] = useState<InviteInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [phone, setPhone] = useState('');
  const [workLocation, setWorkLocation] = useState('Nairobi HQ — Upper Hill');
  const [showPw, setShowPw] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await api.get<InviteInfo>(`/auth/invitations/${encodeURIComponent(token)}`, { auth: false });
        if (!cancelled) setInfo(res);
      } catch (err) {
        if (!cancelled) setLoadError(errorMessage(err));
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [token]);

  const checks = useMemo(() => passwordChecks(password), [password]);
  const allOk = checks.every((c) => c.ok);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!allOk) { setError('Choose a password that meets all the requirements below.'); return; }
    if (password !== confirm) { setError('The two passwords do not match.'); return; }
    setBusy(true);
    try {
      await api.post(`/auth/invitations/${encodeURIComponent(token)}/accept`, { password, phone: phone || undefined, workLocation: workLocation || undefined }, { auth: false });
      setDone(true);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return <div className="activate-wrap"><div className="card card-pad" style={{ width: '100%', maxWidth: 520 }}><Loading label="Checking your invitation…" /></div></div>;
  }

  return (
    <div className="activate-wrap">
      <div className="activate-card">
        <div className="card" style={{ overflow: 'hidden' }}>
          <div className="profile-cover" style={{ height: 76 }} />
          <div className="activate-head" style={{ marginTop: -34, position: 'relative' }}>
            <span className="brand-mark" style={{ width: 52, height: 52, fontSize: 22, border: '4px solid var(--surface)', boxSizing: 'content-box' }}>S</span>
            <h2 style={{ fontSize: 22, fontWeight: 760, letterSpacing: '-0.02em', marginTop: 12 }}>Activate your Suparmall account</h2>
            <p className="small muted mt-4">Suparmall Workforce OS · Employee onboarding</p>
          </div>
          <div style={{ padding: '18px 26px 26px' }}>
            {loadError && (
              <>
                <Banner tone="error">{loadError}</Banner>
                <div className="mt-16"><Link to="/login" className="btn btn-outline">Back to sign in</Link></div>
              </>
            )}

            {info && !info.valid && !done && (
              <>
                <Banner tone={info.status === 'ACCEPTED' ? 'success' : info.status === 'EXPIRED' ? 'warn' : 'error'}>
                  {info.status === 'ACCEPTED' && <>This invitation has already been used. You can <Link to="/login">sign in</Link> with the password you chose.</>}
                  {info.status === 'EXPIRED' && <>This invitation link expired on {fmtDateTime(info.expiresAt)}. Ask HR to resend the invitation from the Employees page.</>}
                  {info.status === 'REVOKED' && <>This invitation was revoked by HR. Ask HR to send a new invitation.</>}
                  {!['ACCEPTED', 'EXPIRED', 'REVOKED'].includes(info.status) && <>This invitation is {info.status.toLowerCase()} and cannot be used.</>}
                </Banner>
                <div className="mt-16"><Link to="/login" className="btn btn-outline">Back to sign in</Link></div>
              </>
            )}

            {info && info.valid && !done && (
              <>
                <div className="rule-note mb-16">
                  <span className="rn-icon tone-indigo"><Icon name="employees" size={15} /></span>
                  <div>
                    <b>{info.name}</b> · {info.title}{info.department ? ` · ${info.department}` : ''}
                    <div className="small muted">Invitation for <span className="strong">{info.email}</span> · expires {fmtDateTime(info.expiresAt)}</div>
                  </div>
                </div>

                <div className="rule-note mb-16" style={{ background: 'var(--surface-2)' }}>
                  <span className="rn-icon tone-amber"><Icon name="info" size={15} /></span>
                  <div className="small">
                    Activation gives you <b>account access only</b>. Operational readiness is tracked separately — HR must record your onboarding and required training before field work can be assigned.
                  </div>
                </div>

                {error && <div className="mb-12"><Banner tone="error">{error}</Banner></div>}
                <form onSubmit={submit} className="col gap-12" noValidate>
                  <Field label="Create a password" required>
                    <div style={{ position: 'relative' }}>
                      <div className="input-icon">
                        <Icon name="lock" size={15} />
                        <Input type={showPw ? 'text' : 'password'} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="At least 12 characters" style={{ paddingRight: 44 }} autoFocus />
                      </div>
                      <button type="button" className="icon-btn" style={{ position: 'absolute', right: 2, top: 2, width: 36, height: 36 }} onClick={() => setShowPw((v) => !v)} aria-label={showPw ? 'Hide password' : 'Show password'}>
                        <Icon name={showPw ? 'eyeOff' : 'eye'} size={16} />
                      </button>
                    </div>
                    <div className="pw-checks">
                      {checks.map((c) => (
                        <div key={c.key} className={`pw-check${c.ok ? ' ok' : ''}`}>
                          <Icon name={c.ok ? 'check' : 'x'} size={12} /> {c.label}
                        </div>
                      ))}
                    </div>
                  </Field>
                  <Field label="Confirm password" required error={confirm && confirm !== password ? 'Passwords do not match' : null}>
                    <Input type={showPw ? 'text' : 'password'} autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} placeholder="Re-enter your password" />
                  </Field>
                  <div className="form-grid">
                    <Field label="Phone (optional)" hint="Used for urgent escalation SMS in production.">
                      <Input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+254 7xx xxx xxx" />
                    </Field>
                    <Field label="Work location (optional)">
                      <Input value={workLocation} onChange={(e) => setWorkLocation(e.target.value)} placeholder="Nairobi HQ — Upper Hill" />
                    </Field>
                  </div>
                  <Button type="submit" variant="primary" size="lg" block loading={busy} icon="userCheck">Activate my account</Button>
                </form>
                <p className="xs muted mt-12" style={{ textAlign: 'center' }}>
                  Password rules: 12+ characters with uppercase, lowercase, number and symbol. HR never sees your password. <Link to="/login">Back to sign in</Link>
                </p>
              </>
            )}

            {done && (
              <>
                <Banner tone="success">
                  <b>Account activated.</b> Your password is set and your account is now active. Sign in to review your onboarding steps.
                </Banner>
                <div className="mt-16 col gap-8">
                  <Link to="/login" className="btn btn-primary btn-lg btn-block">Continue to sign in</Link>
                  <p className="small muted" style={{ textAlign: 'center' }}>Readiness for field work still depends on HR-verified training — account, employment and readiness are independent.</p>
                </div>
              </>
            )}
          </div>
        </div>
        <div style={{ textAlign: 'center', marginTop: 16 }}>
          <Link to="/login" className="small muted">← Back to sign in</Link>
        </div>
      </div>
    </div>
  );
}
