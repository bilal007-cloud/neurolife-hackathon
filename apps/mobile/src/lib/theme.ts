import { Platform } from 'react-native';

export const C = {
  bg: '#F3F5FB',
  surface: '#FFFFFF',
  surfaceAlt: '#F7F8FD',
  ink: '#0B1220',
  ink2: '#1E293B',
  muted: '#64748B',
  faint: '#94A3B8',
  line: '#E6E9F2',
  primary: '#5B4FF5',
  primaryDeep: '#3F33D6',
  violet: '#8B5CF6',
  teal: '#14B8A6',
  cyan: '#06B6D4',
  ok: '#10B981',
  okBg: '#E8F8F1',
  okInk: '#047857',
  warn: '#F59E0B',
  warnBg: '#FFF6E5',
  warnInk: '#B45309',
  high: '#F97316',
  highBg: '#FFF0E6',
  highInk: '#C2410C',
  crit: '#EF4444',
  critBg: '#FDEDED',
  critInk: '#B91C1C',
  review: '#6366F1',
  reviewBg: '#EEF0FF',
  reviewInk: '#4338CA',
  white: '#FFFFFF',
};

export const GRADIENT = ['#2E1F9E', '#5B3FE0', '#8B47E8', '#1D9FB8'] as const;
export const GRADIENT_SOFT = ['#EEEBFF', '#F3EEFF', '#E8F8FB'] as const;

export const F = {
  regular: 'Inter_400Regular',
  medium: 'Inter_500Medium',
  semibold: 'Inter_600SemiBold',
  bold: 'Inter_700Bold',
  black: 'Inter_800ExtraBold',
};

export const R = { sm: 10, md: 16, lg: 22, xl: 28, pill: 999 };

export const shadow = Platform.select({
  web: { boxShadow: '0 1px 2px rgba(15,23,42,0.04), 0 8px 24px rgba(30,27,75,0.06)' } as object,
  default: {
    shadowColor: '#1E1B4B',
    shadowOpacity: 0.07,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 3,
  },
}) as object;

export const shadowLg = Platform.select({
  web: { boxShadow: '0 20px 50px rgba(46,31,158,0.22)' } as object,
  default: {
    shadowColor: '#2E1F9E',
    shadowOpacity: 0.22,
    shadowRadius: 30,
    shadowOffset: { width: 0, height: 16 },
    elevation: 8,
  },
}) as object;

export type Severity = 0 | 1 | 2 | 3;

export function statusTone(status: string, severity = 0) {
  if (status === 'unverified') return { fg: C.reviewInk, bg: C.reviewBg, dot: C.review };
  if (severity >= 3) return { fg: C.critInk, bg: C.critBg, dot: C.crit };
  if (severity === 2) return { fg: C.highInk, bg: C.highBg, dot: C.high };
  if (severity === 1) return { fg: C.warnInk, bg: C.warnBg, dot: C.warn };
  if (status === 'unknown') return { fg: C.muted, bg: C.surfaceAlt, dot: C.faint };
  return { fg: C.okInk, bg: C.okBg, dot: C.ok };
}

export const MAX_W = 760;
