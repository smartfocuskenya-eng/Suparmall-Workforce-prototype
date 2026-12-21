// Lightweight inline SVG charts: donut, vertical bars, horizontal bars, ring.
import type { ReactNode } from 'react';
import { Icon } from '../icons';

export interface Slice { label: string; value: number; color: string; }

export function Donut({ slices, total, centerTop, centerSub, size = 148, thickness = 18 }: { slices: Slice[]; total?: number; centerTop?: ReactNode; centerSub?: string; size?: number; thickness?: number }) {
  const sum = slices.reduce((a, s) => a + s.value, 0);
  const denom = total && total > 0 ? total : sum;
  const r = (size - thickness) / 2;
  const c = 2 * Math.PI * r;
  let offset = 0;
  return (
    <div className="donut-wrap">
      <div className="donut" style={{ width: size, height: size }}>
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
          <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--surface-3)" strokeWidth={thickness} />
          {sum > 0 && slices.filter((s) => s.value > 0).map((s) => {
            const frac = s.value / denom;
            const len = Math.max(0, frac * c - 2.5);
            const el = (
              <circle
                key={s.label}
                cx={size / 2} cy={size / 2} r={r} fill="none" stroke={s.color} strokeWidth={thickness}
                strokeDasharray={`${len} ${c - len}`} strokeDashoffset={-offset} strokeLinecap="butt"
              />
            );
            offset += frac * c;
            return el;
          })}
        </svg>
        <div className="donut-center">
          <strong>{centerTop ?? sum}</strong>
          {centerSub && <span>{centerSub}</span>}
        </div>
      </div>
      <div className="legend">
        {slices.map((s) => (
          <div key={s.label} className="legend-item">
            <i className="legend-dot" style={{ background: s.color }} />
            <span className="legend-label">{s.label}</span>
            <span className="legend-value">{s.value}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function Bars({ data, height = 150, color = '' }: { data: Array<{ label: string; value: number; color?: string }>; height?: number; color?: string }) {
  const max = Math.max(1, ...data.map((d) => d.value));
  return (
    <div className="bars" style={{ height: height + 20 }}>
      {data.map((d) => (
        <div key={d.label} className="bar-col" title={`${d.label}: ${d.value}`}>
          <span className="bar-val">{d.value}</span>
          <div className={`bar-fill ${d.color || color}`} style={{ height: `${Math.max(3, (d.value / max) * (height - 24))}px` }} />
          <span className="bar-label">{d.label}</span>
        </div>
      ))}
    </div>
  );
}

export function HBars({ data, color = 'var(--indigo)' }: { data: Array<{ label: string; value: number }>; color?: string }) {
  const max = Math.max(1, ...data.map((d) => d.value));
  return (
    <div className="col gap-8">
      {data.map((d) => (
        <div key={d.label} className="hbar-row">
          <span className="hbar-name" title={d.label}>{d.label}</span>
          <div className="progress thin"><span style={{ width: `${(d.value / max) * 100}%`, background: color }} /></div>
          <span className="hbar-val">{d.value}</span>
        </div>
      ))}
    </div>
  );
}

export function Ring({ value, size = 60, stroke = 6, color = 'var(--indigo)', label }: { value: number; size?: number; stroke?: number; color?: string; label?: string }) {
  const v = Math.max(0, Math.min(100, value || 0));
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  return (
    <div className="ring" style={{ width: size, height: size }}>
      <svg width={size} height={size}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--surface-3)" strokeWidth={stroke} />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={stroke} strokeDasharray={`${(v / 100) * c} ${c}`} strokeLinecap="round" />
      </svg>
      <span className="ring-label">{label ?? `${Math.round(v)}%`}</span>
    </div>
  );
}

export function RuleNote({ code, title, children, tone = 'indigo', icon = 'shield' }: { code?: string; title: string; children: ReactNode; tone?: 'indigo' | 'terra' | 'amber' | 'green' | 'red' | 'violet' | 'cyan'; icon?: string }) {
  return (
    <div className="rule-note">
      <span className={`rn-icon tone-${tone}`}><Icon name={icon} size={15} /></span>
      <div className="grow">
        {code && <span className="code-tag" style={{ marginRight: 6 }}>{code}</span>}
        <b>{title}.</b> <span className="muted">{children}</span>
      </div>
    </div>
  );
}

export const COLORS = {
  indigo: '#3550dc', terra: '#fd5812', green: '#0bb64b', amber: '#e89b0c', red: '#e5484d',
  violet: '#7a5af8', cyan: '#0b9fc0', pink: '#dc4c8c', gray: '#8b93a7',
};
