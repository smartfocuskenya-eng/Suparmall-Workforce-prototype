// Shared UI primitives: toasts, modals, drawers, pills, avatars, fields, empty states.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode, ButtonHTMLAttributes, InputHTMLAttributes, SelectHTMLAttributes, TextareaHTMLAttributes } from 'react';
import { Icon } from './icons';
import { initials } from './format';

/* ---------------- Toasts ---------------- */
type ToastKind = 'success' | 'error' | 'info';
interface Toast { id: number; kind: ToastKind; message: string; }
const ToastCtx = createContext<{ push: (kind: ToastKind, message: string) => void }>({ push: () => {} });
export const useToast = () => useContext(ToastCtx);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const counter = useRef(0);
  const push = useCallback((kind: ToastKind, message: string) => {
    const id = ++counter.current;
    setToasts((prev) => [...prev.slice(-4), { id, kind, message }]);
    window.setTimeout(() => setToasts((prev) => prev.filter((t) => t.id !== id)), kind === 'error' ? 6500 : 4200);
  }, []);
  const value = useMemo(() => ({ push }), [push]);
  return (
    <ToastCtx.Provider value={value}>
      {children}
      <div className="toasts" role="status" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`toast ${t.kind}`}>
            <Icon name={t.kind === 'success' ? 'check' : t.kind === 'error' ? 'alert' : 'info'} size={17} />
            <span className="grow pre">{t.message}</span>
            <button className="toast-close" aria-label="Dismiss" onClick={() => setToasts((prev) => prev.filter((x) => x.id !== t.id))}>
              <Icon name="close" size={14} />
            </button>
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}

/* ---------------- Misc atoms ---------------- */
export function Spinner({ large, onBtn = false }: { large?: boolean; onBtn?: boolean }) {
  return <span className={`spinner${large ? ' lg' : ''}${onBtn ? ' on-btn' : ''}`} />;
}

export function Loading({ label = 'Loading…' }: { label?: string }) {
  return (
    <div className="loading-block">
      <Spinner />
      <span>{label}</span>
    </div>
  );
}

export function PageHead({ title, sub, actions }: { title: string; sub?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="page-head">
      <div>
        <h1>{title}</h1>
        {sub && <p className="page-sub">{sub}</p>}
      </div>
      {actions && <div className="page-actions">{actions}</div>}
    </div>
  );
}

export function Empty({ icon = 'info', title, text, action }: { icon?: string; title: string; text?: ReactNode; action?: ReactNode }) {
  return (
    <div className="empty">
      <div className="empty-icon"><Icon name={icon} size={24} /></div>
      <h4>{title}</h4>
      {text && <p>{text}</p>}
      {action}
    </div>
  );
}

export function Banner({ tone = 'info', icon, children }: { tone?: 'info' | 'warn' | 'error' | 'success' | 'terra'; icon?: string; children: ReactNode }) {
  const defaultIcon = tone === 'error' ? 'alert' : tone === 'warn' ? 'alert' : tone === 'success' ? 'check' : tone === 'terra' ? 'sparkles' : 'info';
  return (
    <div className={`banner ${tone}`}>
      <Icon name={icon || defaultIcon} size={17} />
      <div className="grow">{children}</div>
    </div>
  );
}

export function Avatar({ name, size = '', index }: { name?: string | null; size?: '' | 'sm' | 'xs' | 'lg' | 'xl' | 'md'; index?: number }) {
  let hash = 0;
  const s = name || '?';
  for (let i = 0; i < s.length; i++) hash = (hash * 31 + s.charCodeAt(i)) >>> 0;
  const tone = index ?? (hash % 8);
  return <span className={`avatar ${size} a-${tone}`} title={name || undefined}>{initials(name)}</span>;
}

export function Pill({ tone = 'gray', children, dot = false, outline = false, title }: { tone?: string; children: ReactNode; dot?: boolean; outline?: boolean; title?: string }) {
  return (
    <span className={`pill ${outline ? 'outline' : tone}`} title={title}>
      {dot && <span className="pill-dot" />}
      {children}
    </span>
  );
}

export function Progress({ value, color = '', thin = false, thick = false }: { value: number; color?: string; thin?: boolean; thick?: boolean }) {
  const v = Math.max(0, Math.min(100, Number.isFinite(value) ? value : 0));
  return (
    <div className={`progress${thin ? ' thin' : ''}${thick ? ' thick' : ''}`} role="progressbar" aria-valuenow={v} aria-valuemin={0} aria-valuemax={100}>
      <span className={color} style={{ width: `${v}%` }} />
    </div>
  );
}

export function Tabs<T extends string>({ tabs, value, onChange }: { tabs: Array<{ id: T; label: string; count?: number; icon?: string }>; value: T; onChange: (id: T) => void }) {
  return (
    <div className="tabs" role="tablist">
      {tabs.map((t) => (
        <button key={t.id} role="tab" aria-selected={value === t.id} className={`tab${value === t.id ? ' active' : ''}`} onClick={() => onChange(t.id)}>
          {t.icon && <Icon name={t.icon} size={15} />}
          {t.label}
          {t.count !== undefined && <span className="count">{t.count}</span>}
        </button>
      ))}
    </div>
  );
}

export function PillTabs<T extends string>({ tabs, value, onChange }: { tabs: Array<{ id: T; label: string; count?: number }>; value: T; onChange: (id: T) => void }) {
  return (
    <div className="tabs-pill" role="tablist">
      {tabs.map((t) => (
        <button key={t.id} role="tab" aria-selected={value === t.id} className={value === t.id ? 'active' : ''} onClick={() => onChange(t.id)}>
          {t.label}
          {t.count !== undefined && <span className="count">{t.count}</span>}
        </button>
      ))}
    </div>
  );
}

/* ---------------- Buttons ---------------- */
type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'terra' | 'success' | 'danger' | 'outline' | 'ghost' | 'soft' | 'soft-terra' | 'danger-soft' | 'success-soft';
  size?: 'xs' | 'sm' | 'md' | 'lg';
  icon?: string;
  loading?: boolean;
  block?: boolean;
};
export function Button({ variant = 'outline', size = 'md', icon, loading, block, children, className = '', disabled, ...rest }: BtnProps) {
  const cls = ['btn', `btn-${variant}`, size !== 'md' ? `btn-${size}` : '', block ? 'btn-block' : '', icon && !children ? 'btn-icon' : '', className].filter(Boolean).join(' ');
  return (
    <button type="button" className={cls} disabled={disabled || loading} {...rest}>
      {loading ? <Spinner onBtn /> : icon ? <Icon name={icon} size={size === 'sm' || size === 'xs' ? 14 : 16} /> : null}
      {children}
    </button>
  );
}

/* ---------------- Form fields ---------------- */
export function Field({ label, hint, required, error, children, span2, className = '' }: { label?: string; hint?: ReactNode; required?: boolean; error?: string | null; children: ReactNode; span2?: boolean; className?: string }) {
  return (
    <div className={`field ${span2 ? 'span-2' : ''} ${className}`}>
      {label && <label>{label}{required && <span className="req">*</span>}</label>}
      {children}
      {hint && !error && <div className="field-hint">{hint}</div>}
      {error && <div className="field-hint" style={{ color: 'var(--red)', fontWeight: 600 }}>{error}</div>}
    </div>
  );
}

export function Input(props: InputHTMLAttributes<HTMLInputElement>) {
  const { className = '', ...rest } = props;
  return <input className={`input ${className}`} {...rest} />;
}

export function Select(props: SelectHTMLAttributes<HTMLSelectElement>) {
  const { className = '', children, ...rest } = props;
  return <select className={`select ${className}`} {...rest}>{children}</select>;
}

export function Textarea(props: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const { className = '', ...rest } = props;
  return <textarea className={`textarea ${className}`} {...rest} />;
}

export function SearchInput({ value, onChange, placeholder = 'Search…' }: { value: string; onChange: (v: string) => void; placeholder?: string }) {
  return (
    <div className="input-icon">
      <Icon name="search" size={15} />
      <input className="input" value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} aria-label={placeholder} />
    </div>
  );
}

/* ---------------- Modal ---------------- */
export function Modal({ open, onClose, title, sub, size = '', children, footer }: { open: boolean; onClose: () => void; title: string; sub?: ReactNode; size?: '' | 'lg' | 'xl'; children: ReactNode; footer?: ReactNode }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="modal-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className={`modal ${size}`} role="dialog" aria-modal="true" aria-label={title}>
        <div className="modal-head">
          <div>
            <h3>{title}</h3>
            {sub && <p>{sub}</p>}
          </div>
          <button className="icon-btn" style={{ width: 32, height: 32 }} onClick={onClose} aria-label="Close"><Icon name="close" size={17} /></button>
        </div>
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-foot">{footer}</div>}
      </div>
    </div>
  );
}

/* ---------------- Drawer ---------------- */
export function Drawer({ open, onClose, title, sub, size = 'lg', children, footer }: { open: boolean; onClose: () => void; title: ReactNode; sub?: ReactNode; size?: '' | 'lg' | 'xl'; children: ReactNode; footer?: ReactNode }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="drawer-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className={`drawer ${size}`} role="dialog" aria-modal="true">
        <div className="drawer-head">
          <div className="grow" style={{ minWidth: 0 }}>
            <h3>{title}</h3>
            {sub && <div className="small muted mt-4">{sub}</div>}
          </div>
          <button className="icon-btn" style={{ width: 32, height: 32 }} onClick={onClose} aria-label="Close"><Icon name="close" size={17} /></button>
        </div>
        <div className="drawer-body">{children}</div>
        {footer && <div className="drawer-foot">{footer}</div>}
      </div>
    </div>
  );
}

/* ---------------- Status helpers ---------------- */
export type Tone = 'indigo' | 'terra' | 'green' | 'amber' | 'red' | 'violet' | 'cyan' | 'pink' | 'gray';

const STATUS_TONES: Record<string, Tone> = {
  ACTIVE: 'green', SUSPENDED: 'red', LOCKED: 'red', INVITED: 'amber',
  READY_FOR_WORK: 'green', PENDING_TRAINING: 'amber', ONBOARDING_INCOMPLETE: 'terra',
  OPEN: 'indigo', ASSIGNED: 'cyan', IN_PROGRESS: 'indigo', SUBMITTED: 'amber', APPROVED: 'green', COMPLETED: 'green',
  BLOCKED: 'red', WAITING_CUSTOMER: 'violet', WAITING_VENDOR: 'violet', REJECTED: 'red', CANCELLED: 'gray',
  DRAFT: 'gray', PENDING: 'amber', ESCALATED: 'terra', PLANNED: 'indigo', CONFIRMED: 'green', TENTATIVE: 'amber',
  PRESENT: 'green', ABSENT: 'red', LATE: 'amber', REMOTE: 'cyan', LEAVE: 'violet',
  LOW: 'gray', MEDIUM: 'cyan', HIGH: 'amber', URGENT: 'red', CRITICAL: 'red',
  EXECUTED: 'green', EMAIL_REVIEW: 'indigo', WAITING_APPROVAL: 'terra', HELD: 'gray', FAILED: 'red', RUNNING: 'indigo',
  WAITING_REVIEW: 'amber', RECEIVED: 'amber', PROCESSED: 'green', CONNECTED: 'green', DISCONNECTED: 'gray',
  ERROR: 'red', SENT: 'green', IN_REVIEW: 'amber', ACCEPTED: 'green', PENDING_ACTIVATION: 'amber', EXPIRED: 'red',
  REVOKED: 'gray', ANNUAL: 'indigo', SICK: 'terra', UNPAID: 'gray', PARENTAL: 'violet',
  ON_TRACK: 'green', AT_RISK: 'amber', OVERDUE: 'red',
};

export function statusTone(status?: string | null): Tone {
  return STATUS_TONES[String(status || '').toUpperCase()] || 'gray';
}

export function StatusPill({ status, dot = true }: { status?: string | null; dot?: boolean }) {
  const s = String(status || '—');
  const label = s.replaceAll('_', ' ').toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
  return <Pill tone={statusTone(s)} dot={dot}>{label}</Pill>;
}

export function KV({ k, v }: { k: string; v: ReactNode }) {
  return (
    <div className="kv">
      <div className="kv-k">{k}</div>
      <div className="kv-v">{v ?? '—'}</div>
    </div>
  );
}

/** Simple relative time refresh hook (re-renders every 60s). */
export function useTick(ms = 60000) {
  const [, setN] = useState(0);
  useEffect(() => {
    const id = window.setInterval(() => setN((n) => n + 1), ms);
    return () => window.clearInterval(id);
  }, [ms]);
}
