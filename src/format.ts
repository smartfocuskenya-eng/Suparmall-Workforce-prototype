// Formatting helpers — Kenyan English, Africa/Nairobi presentation.

const TZ = 'Africa/Nairobi';

export function fmtDate(iso?: string | null, opts: Intl.DateTimeFormatOptions = {}): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-KE', { timeZone: TZ, day: 'numeric', month: 'short', year: 'numeric', ...opts });
}

export function fmtShortDate(iso?: string | null): string {
  return fmtDate(iso, { day: '2-digit', month: 'short' });
}

export function fmtDateOnly(dateStr?: string | null): string {
  // For plain YYYY-MM-DD values, avoid timezone shifting.
  if (!dateStr) return '—';
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
  if (!m) return dateStr;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return d.toLocaleDateString('en-KE', { day: 'numeric', month: 'short', year: 'numeric' });
}

export function fmtTime(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleTimeString('en-KE', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hour12: false });
}

export function fmtDateTime(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  const datePart = d.toLocaleDateString('en-KE', { timeZone: TZ, day: 'numeric', month: 'short' });
  const timePart = d.toLocaleTimeString('en-KE', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hour12: false });
  return `${datePart}, ${timePart}`;
}

export function fmtDayTime(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return `${d.toLocaleDateString('en-KE', { timeZone: TZ, weekday: 'short', day: 'numeric', month: 'short' })} · ${d.toLocaleTimeString('en-KE', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hour12: false })}`;
}

export function fmtRelative(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso).getTime();
  if (Number.isNaN(d)) return '—';
  const diff = Date.now() - d;
  const abs = Math.abs(diff);
  const suffix = diff >= 0 ? 'ago' : '';
  const prefix = diff < 0 ? 'in ' : '';
  if (abs < 45_000) return 'just now';
  const mins = Math.round(abs / 60_000);
  if (mins < 60) return `${prefix}${mins}m ${suffix}`.trim();
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `${prefix}${hrs}h ${suffix}`.trim();
  const days = Math.round(hrs / 24);
  if (days < 14) return `${prefix}${days}d ${suffix}`.trim();
  return fmtDate(iso);
}

export function fmtKes(value?: number | null, compact = false): string {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return '—';
  if (compact && Math.abs(value) >= 1_000_000) return `KES ${(value / 1_000_000).toFixed(1)}M`;
  if (compact && Math.abs(value) >= 100_000) return `KES ${(value / 1000).toFixed(0)}k`;
  return `KES ${Number(value).toLocaleString('en-KE', { maximumFractionDigits: 0 })}`;
}

export function fmtHours(h?: number | null): string {
  if (h === null || h === undefined) return '—';
  return `${Number(h) % 1 === 0 ? Number(h).toFixed(0) : Number(h).toFixed(1)}h`;
}

export function fmtBytes(bytes?: number | null): string {
  if (!bytes) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/** Local (browser) YYYY-MM-DD for date inputs. */
export function toDateInput(d: Date = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/** Local datetime-local input value (YYYY-MM-DDTHH:mm) for a Date. */
export function toDateTimeInput(d: Date): string {
  return `${toDateInput(d)}T${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export function addDays(date: Date, days: number): Date {
  const d = new Date(date);
  d.setDate(d.getDate() + days);
  return d;
}

export function startOfDay(d: Date = new Date()): Date {
  const c = new Date(d);
  c.setHours(0, 0, 0, 0);
  return c;
}

/** Monday of the week containing `d` (local time). */
export function mondayOf(d: Date = new Date()): Date {
  const c = startOfDay(d);
  const day = c.getDay();
  c.setDate(c.getDate() + (day === 0 ? -6 : 1 - day));
  return c;
}

export function daysInclusive(startStr: string, endStr: string): number {
  const s = new Date(`${startStr}T00:00:00`).getTime();
  const e = new Date(`${endStr}T00:00:00`).getTime();
  if (Number.isNaN(s) || Number.isNaN(e) || e < s) return 0;
  return Math.round((e - s) / 86_400_000) + 1;
}

export function initials(name?: string | null): string {
  if (!name) return '?';
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  return (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase();
}

export function firstName(name?: string | null): string {
  return (name || '').trim().split(/\s+/)[0] || 'there';
}

export function humanise(value?: string | null): string {
  if (!value) return '';
  const s = String(value).replaceAll('_', ' ').toLowerCase();
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export function titleCase(value?: string | null): string {
  if (!value) return '';
  return String(value).toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
}

export function shortId(id?: string | null): string {
  return id ? id.slice(0, 8) : '—';
}

export function maskSecret(value: string, visible = 8): string {
  if (value.length <= visible * 2) return value;
  return `${value.slice(0, visible)}…${value.slice(-4)}`;
}

export function durationHours(checkInAt?: string | null, checkOutAt?: string | null): string {
  if (!checkInAt || !checkOutAt) return '—';
  const ms = new Date(checkOutAt).getTime() - new Date(checkInAt).getTime();
  if (!Number.isFinite(ms) || ms <= 0) return '—';
  const mins = Math.round(ms / 60000);
  return `${Math.floor(mins / 60)}h ${String(mins % 60).padStart(2, '0')}m`;
}

export function greeting(d: Date = new Date()): string {
  const h = d.getHours();
  if (h < 12) return 'Habari ya asubuhi';
  if (h < 17) return 'Habari ya mchana';
  return 'Habari ya jioni';
}
