// Number formatting: SI prefixes below 1e15, scientific above (decimal.js).
import Decimal from 'decimal.js';

const SI = ['', 'K', 'M', 'B', 'T', 'Qa', 'Qi'];

export function formatNumber(v: number): string {
  if (!Number.isFinite(v) || v <= 0) return v <= 0 ? '0' : '∞';
  if (v < 10) return v.toFixed(1);
  if (v < 1000) return Math.floor(v).toString();
  if (v < 1e15) {
    const tier = Math.min(SI.length - 1, Math.floor(Math.log10(v) / 3));
    const scaled = v / Math.pow(10, tier * 3);
    return (scaled < 10 ? scaled.toFixed(2) : scaled.toFixed(1)) + SI[tier];
  }
  return new Decimal(v).toExponential(3).replace('e+', 'e');
}

export function formatRate(v: number): string {
  return `${formatNumber(v)}/s`;
}

export function formatDuration(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000));
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  const r = s % 60;
  if (m < 60) return r > 0 ? `${m}m ${r}s` : `${m}m`;
  const h = Math.floor(m / 60);
  return `${h}h ${m % 60}m`;
}

export function formatPercent(v: number): string {
  return `${Math.round(v * 100)}%`;
}
