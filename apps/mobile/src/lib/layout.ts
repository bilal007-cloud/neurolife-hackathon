import { useWindowDimensions } from 'react-native';

export const WIDE_MIN = 1000;
export const SIDEBAR_W = 252;

/** True on desktop-size windows (web browsers, tablets in landscape). */
export function useWide() {
  const { width } = useWindowDimensions();
  return width >= WIDE_MIN;
}
