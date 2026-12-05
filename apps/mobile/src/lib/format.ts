import type { Lang } from './types';

const LOCALE: Record<Lang, string> = { en: 'en-GB', ms: 'ms-MY', ur: 'ur-PK' };

export function fmtDate(iso: string | null | undefined, lang: Lang, style: 'long' | 'short' | 'day' = 'long') {
  if (!iso) return '—';
  const d = new Date(iso.length === 10 ? iso + 'T00:00:00' : iso);
  try {
    return d.toLocaleDateString(LOCALE[lang], style === 'long'
      ? { day: 'numeric', month: 'short', year: 'numeric' }
      : style === 'day' ? { day: 'numeric', month: 'short' } : { month: 'short', year: '2-digit' });
  } catch {
    return iso.slice(0, 10);
  }
}

export function fmtNum(v: number | null | undefined, max = 2) {
  if (v == null || Number.isNaN(v)) return '—';
  const r = Math.round(v * 10 ** max) / 10 ** max;
  return String(r);
}

/** Keep numbers and ranges left-to-right inside Urdu (RTL) sentences. */
export const ltr = (s: string) => `\u2066${s}\u2069`;

export function rangeText(lo: number | null, hi: number | null) {
  if (lo != null && hi != null) return ltr(`${fmtNum(lo)} – ${fmtNum(hi)}`);
  if (hi != null) return ltr(`< ${fmtNum(hi)}`);
  if (lo != null) return ltr(`> ${fmtNum(lo)}`);
  return '—';
}

export function greetingKey(): 'morning' | 'afternoon' | 'evening' {
  const h = new Date().getHours();
  return h < 12 ? 'morning' : h < 18 ? 'afternoon' : 'evening';
}
