import type { IconName } from './Icon';

export const FACTOR_ICON: Record<string, IconName> = {
  diabetes: 'drop',
  cholesterol: 'heart',
  vascular: 'heart',
  vitamins: 'sparkle',
  thyroid: 'flask',
  blood: 'drop',
  kidney: 'flask',
  liver: 'flask',
  electrolytes: 'sparkle',
  inflammation: 'alert',
};

export const FACTOR_TINT: Record<string, { fg: string; bg: string }> = {
  diabetes: { fg: '#C2410C', bg: '#FFF1E7' },
  cholesterol: { fg: '#BE185D', bg: '#FDECF4' },
  vascular: { fg: '#BE123C', bg: '#FDEDF0' },
  vitamins: { fg: '#A16207', bg: '#FEF7E0' },
  thyroid: { fg: '#6D28D9', bg: '#F2ECFF' },
  blood: { fg: '#B91C1C', bg: '#FDEDED' },
  kidney: { fg: '#0E7490', bg: '#E6F7FB' },
  liver: { fg: '#4D7C0F', bg: '#EFF8E6' },
  electrolytes: { fg: '#1D4ED8', bg: '#EAF1FF' },
  inflammation: { fg: '#B45309', bg: '#FFF4E3' },
};
