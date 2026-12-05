import { useState } from 'react';
import { LayoutChangeEvent, View } from 'react-native';
import Svg, { Circle, Defs, G, Line, LinearGradient, Path, Rect, Stop, Text as SvgText } from 'react-native-svg';

import { fmtDate, fmtNum } from '@/lib/format';
import { C, F, statusTone } from '@/lib/theme';
import type { Lang } from '@/lib/types';
import { T } from './ui';

function useWidth(initial = 320) {
  const [w, setW] = useState(initial);
  const onLayout = (e: LayoutChangeEvent) => setW(Math.max(120, e.nativeEvent.layout.width));
  return { w, onLayout };
}

/* --------------------------------------------------------------- RangeBar
   Shows where a value sits against the reference range. */
export function RangeBar({ value, lo, hi, status, severity }: {
  value: number; lo: number | null; hi: number | null; status: string; severity: number;
}) {
  const { w, onLayout } = useWidth();
  const tone = statusTone(status, severity);
  let min: number, max: number, zoneLo: number, zoneHi: number;
  if (lo != null && hi != null) {
    const span = hi - lo || Math.abs(hi) || 1;
    min = lo - span * 0.55;
    max = hi + span * 0.55;
    zoneLo = lo; zoneHi = hi;
  } else if (hi != null) {
    min = 0; max = hi * 1.6; zoneLo = 0; zoneHi = hi;
  } else if (lo != null) {
    min = lo * 0.35; max = lo * 2.1; zoneLo = lo; zoneHi = max;
  } else {
    min = 0; max = value * 2 || 1; zoneLo = min; zoneHi = min;
  }
  min = Math.min(min, value - (max - min) * 0.06);
  max = Math.max(max, value + (max - min) * 0.06);
  if (lo == null && hi != null) min = Math.max(0, min);
  const x = (v: number) => ((v - min) / (max - min)) * (w - 16) + 8;
  const H = 38;
  const cx = Math.min(Math.max(x(value), 9), w - 9);
  return (
    <View onLayout={onLayout} style={{ width: '100%', marginTop: 12 }}>
      <Svg width={w} height={H}>
        <Rect x={8} y={12} width={w - 16} height={8} rx={4} fill="#EDF0F7" />
        {zoneHi > zoneLo ? (
          <Rect x={x(zoneLo)} y={12} width={Math.max(4, x(zoneHi) - x(zoneLo))} height={8} rx={4} fill="#BDEFD9" />
        ) : null}
        {lo != null ? <Line x1={x(lo)} x2={x(lo)} y1={8} y2={24} stroke="#7DD3B0" strokeWidth={1.5} /> : null}
        {hi != null ? <Line x1={x(hi)} x2={x(hi)} y1={8} y2={24} stroke="#7DD3B0" strokeWidth={1.5} /> : null}
        <Circle cx={cx} cy={16} r={9} fill={tone.dot} stroke="#fff" strokeWidth={3} />
        {lo != null ? (
          <SvgText x={x(lo)} y={36} fontSize={10.5} fill={C.faint} textAnchor="middle" fontFamily={F.medium}>{fmtNum(lo)}</SvgText>
        ) : null}
        {hi != null ? (
          <SvgText x={x(hi)} y={36} fontSize={10.5} fill={C.faint} textAnchor="middle" fontFamily={F.medium}>{fmtNum(hi)}</SvgText>
        ) : null}
      </Svg>
    </View>
  );
}

/* --------------------------------------------------------------- smooth path */
function smooth(pts: { x: number; y: number }[]) {
  if (pts.length < 2) return '';
  let d = `M ${pts[0].x} ${pts[0].y}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] ?? pts[i];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[i + 2] ?? p2;
    const t = 0.18;
    d += ` C ${p1.x + (p2.x - p0.x) * t} ${p1.y + (p2.y - p0.y) * t}, ${p2.x - (p3.x - p1.x) * t} ${p2.y - (p3.y - p1.y) * t}, ${p2.x} ${p2.y}`;
  }
  return d;
}

/* --------------------------------------------------------------- LineChart */
export function LineChart({ points, lo, hi, lang, unit, height = 210 }: {
  points: { date: string; value: number; status: string; severity: number }[];
  lo: number | null; hi: number | null; lang: Lang; unit: string; height?: number;
}) {
  const { w, onLayout } = useWidth();
  if (points.length === 0) return null;
  const padL = 40, padR = 18, padT = 26, padB = 30;
  const vals = points.map((p) => p.value);
  let yMin = Math.min(...vals, lo ?? Infinity, hi != null && lo == null ? 0 : Infinity);
  let yMax = Math.max(...vals, hi ?? -Infinity, lo != null && hi == null ? lo * 1.4 : -Infinity);
  if (!Number.isFinite(yMin)) yMin = Math.min(...vals);
  if (!Number.isFinite(yMax)) yMax = Math.max(...vals);
  const pad = (yMax - yMin || Math.abs(yMax) || 1) * 0.18;
  yMin = Math.max(lo == null && hi != null ? 0 : -Infinity, yMin - pad);
  yMax += pad;
  const iw = w - padL - padR, ih = height - padT - padB;
  const X = (i: number) => padL + (points.length === 1 ? iw / 2 : (i / (points.length - 1)) * iw);
  const Y = (v: number) => padT + (1 - (v - yMin) / (yMax - yMin)) * ih;
  const pts = points.map((p, i) => ({ x: X(i), y: Y(p.value) }));
  const line = smooth(pts);
  const area = pts.length > 1 ? `${line} L ${pts[pts.length - 1].x} ${padT + ih} L ${pts[0].x} ${padT + ih} Z` : '';
  const bandTop = Y(Math.min(hi ?? yMax, yMax));
  const bandBot = Y(Math.max(lo ?? yMin, yMin));
  const ticks = [yMin + (yMax - yMin) * 0.15, (yMin + yMax) / 2, yMax - (yMax - yMin) * 0.15];
  const last = points[points.length - 1];
  const lastTone = statusTone(last.status, last.severity);
  return (
    <View onLayout={onLayout} style={{ width: '100%' }}>
      <Svg width={w} height={height}>
        <Defs>
          <LinearGradient id="area" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={C.primary} stopOpacity="0.28" />
            <Stop offset="1" stopColor={C.primary} stopOpacity="0" />
          </LinearGradient>
          <LinearGradient id="stroke" x1="0" y1="0" x2="1" y2="0">
            <Stop offset="0" stopColor={C.violet} />
            <Stop offset="1" stopColor={C.primary} />
          </LinearGradient>
        </Defs>
        {(lo != null || hi != null) && bandBot > bandTop ? (
          <G>
            <Rect x={padL} y={bandTop} width={iw} height={bandBot - bandTop} fill="#E7F8F0" rx={8} />
            <SvgText x={padL + iw - 4} y={bandTop + 13} fontSize={10} fill={C.okInk} textAnchor="end" fontFamily={F.semibold}>
              ✓ {fmtNum(lo ?? yMin, 1)}–{fmtNum(hi ?? yMax, 1)}
            </SvgText>
          </G>
        ) : null}
        {ticks.map((tk, i) => (
          <G key={i}>
            <Line x1={padL} x2={padL + iw} y1={Y(tk)} y2={Y(tk)} stroke="#EEF1F6" strokeDasharray="3 5" />
            <SvgText x={padL - 8} y={Y(tk) + 4} fontSize={10.5} fill={C.faint} textAnchor="end" fontFamily={F.medium}>
              {fmtNum(tk, tk > 20 ? 0 : 1)}
            </SvgText>
          </G>
        ))}
        {area ? <Path d={area} fill="url(#area)" /> : null}
        {line ? <Path d={line} stroke="url(#stroke)" strokeWidth={3.2} fill="none" strokeLinecap="round" /> : null}
        {points.map((p, i) => {
          const tone = statusTone(p.status, p.severity);
          return <Circle key={i} cx={pts[i].x} cy={pts[i].y} r={i === points.length - 1 ? 7 : 5} fill={tone.dot} stroke="#fff" strokeWidth={2.5} />;
        })}
        <G>
          <Rect x={Math.min(pts[pts.length - 1].x - 30, w - 64)} y={pts[pts.length - 1].y - 30} width={60} height={20} rx={10} fill={lastTone.bg} />
          <SvgText x={Math.min(pts[pts.length - 1].x, w - 34)} y={pts[pts.length - 1].y - 16} fontSize={11.5} fill={lastTone.fg} textAnchor="middle" fontFamily={F.bold}>
            {fmtNum(last.value)}
          </SvgText>
        </G>
        {points.map((p, i) => (
          <SvgText key={`d${i}`} x={pts[i].x} y={height - 8} fontSize={10.5} fill={C.muted} textAnchor="middle" fontFamily={F.medium}>
            {fmtDate(p.date, lang, 'short')}
          </SvgText>
        ))}
      </Svg>
      <T v="caption" color={C.faint} style={{ marginTop: -2 }}>{unit}</T>
    </View>
  );
}

/* --------------------------------------------------------------- Sparkline */
export function Sparkline({ values, color = C.primary, width = 84, height = 30 }: {
  values: number[]; color?: string; width?: number; height?: number;
}) {
  if (values.length < 2) {
    return <View style={{ width, height, justifyContent: 'center' }}><View style={{ height: 2, backgroundColor: C.line, borderRadius: 1 }} /></View>;
  }
  const min = Math.min(...values), max = Math.max(...values);
  const pts = values.map((v, i) => ({
    x: 3 + (i / (values.length - 1)) * (width - 6),
    y: 3 + (1 - (v - min) / (max - min || 1)) * (height - 6),
  }));
  return (
    <Svg width={width} height={height}>
      <Path d={smooth(pts)} stroke={color} strokeWidth={2.4} fill="none" strokeLinecap="round" />
      <Circle cx={pts[pts.length - 1].x} cy={pts[pts.length - 1].y} r={3.2} fill={color} />
    </Svg>
  );
}

/* --------------------------------------------------------------- Score ring (factors attention ratio) */
export function Ring({ ratio, size = 64, color = '#5EEAD4', track = 'rgba(255,255,255,0.18)', children }: {
  ratio: number; size?: number; color?: string; track?: string; children?: React.ReactNode;
}) {
  const r = size / 2 - 6;
  const c = 2 * Math.PI * r;
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={{ position: 'absolute' }}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={track} strokeWidth={6} fill="none" />
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={color} strokeWidth={6} fill="none" strokeLinecap="round"
          strokeDasharray={`${c * Math.max(0.02, Math.min(1, ratio))} ${c}`} rotation={-90} origin={`${size / 2}, ${size / 2}`} />
      </Svg>
      {children}
    </View>
  );
}
