// Quantum Foundry — number formatting.
//
// We follow the spec: regular notation up to 1e6, then SI suffixes, and
// exponential scientific notation once we cross 1e15. Above 1e15 we use
// `decimal.js` to avoid floating-point drift.

import Decimal from 'decimal.js';

const SI_SUFFIXES = ['', 'K', 'M', 'B', 'T', 'Qa', 'Qi', 'Sx', 'Sp', 'Oc', 'No', 'Dc'];

const SCI_THRESHOLD = 1e15;
const SI_THRESHOLD = 1e6;

/** Format a number for the UI. Returns a short, human-readable string. */
export function formatNumber(n: number, fractionDigits = 2): string {
  if (!Number.isFinite(n)) return '∞';
  if (n === 0) return '0';
  const sign = n < 0 ? '-' : '';
  const abs = Math.abs(n);

  if (abs < SI_THRESHOLD) {
    // Up to ~1e6 — show with thousands separators.
    return sign + abs.toLocaleString('en-US', {
      maximumFractionDigits: 0,
    });
  }

  if (abs < SCI_THRESHOLD) {
    // SI suffix territory: 1.23M, 4.56T, etc.
    const tier = Math.min(SI_SUFFIXES.length - 1, Math.floor(Math.log10(abs) / 3));
    const scaled = abs / Math.pow(1000, tier);
    return sign + scaled.toFixed(scaled < 10 ? fractionDigits + 1 : fractionDigits) + SI_SUFFIXES[tier];
  }

  // Scientific notation via decimal.js for precision.
  const d = new Decimal(abs);
  const exp = d.log().floor().toNumber(); // floor(log10)
  const mantissa = d.div(new Decimal(10).pow(exp)).toNumber();
  return sign + mantissa.toFixed(2) + 'e' + exp;
}

/** Format a rate ("per second") — appends /s. */
export function formatRate(n: number): string {
  return formatNumber(n) + '/s';
}

/** Format a duration given in seconds. */
export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '∞';
  if (seconds < 1) return seconds.toFixed(2) + 's';
  if (seconds < 60) return seconds.toFixed(1) + 's';
  if (seconds < 3600) return Math.floor(seconds / 60) + 'm ' + Math.floor(seconds % 60) + 's';
  if (seconds < 86400) {
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    return `${h}h ${m}m`;
  }
  const d = Math.floor(seconds / 86400);
  const h = Math.floor((seconds % 86400) / 3600);
  return `${d}d ${h}h`;
}

/** Format a multiplier like "1.50x" or "1.5e3x". */
export function formatMult(n: number): string {
  if (!Number.isFinite(n)) return '∞x';
  if (n < 1000) return n.toFixed(2) + 'x';
  return formatNumber(n) + 'x';
}
