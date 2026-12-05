/** Building blocks shared by the phase 1-9 screens. */
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { ReactNode, useState } from 'react';
import { LayoutChangeEvent, Platform, Pressable, StyleProp, StyleSheet, TextInput, View, ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Line, Path, Rect } from 'react-native-svg';

import { useWide } from '@/lib/layout';
import { Alert, Flag, Module, ModuleKey, moduleByKey, Stage, STAGE_LABEL, useL } from '@/lib/phases';
import { C, F, R } from '@/lib/theme';
import { Icon, IconName } from './Icon';
import { Card, IconBubble, Pill, Row, T, useContainer } from './ui';

export const go = (route: string) => router.push(route as never);

const STAGE_TONE: Record<Stage, { fg: string; bg: string; dot: string }> = {
  live: { fg: C.okInk, bg: C.okBg, dot: C.ok },
  preview: { fg: C.reviewInk, bg: C.reviewBg, dot: C.review },
  sim: { fg: C.warnInk, bg: C.warnBg, dot: C.warn },
};

export function StagePill({ stage, light }: { stage: Stage; light?: boolean }) {
  const { L } = useL();
  const tone = STAGE_TONE[stage];
  const label = L(...STAGE_LABEL[stage]);
  if (light) return <Pill label={label} fg={C.white} bg="rgba(255,255,255,0.18)" dot={tone.dot} />;
  return <Pill label={label} fg={tone.fg} bg={tone.bg} dot={tone.dot} />;
}

/** Coloured header used by every module screen: back button, phase, name, one-line promise. */
export function ModuleHeader({ k, right, children, note }: { k: ModuleKey; right?: ReactNode; children?: ReactNode; note?: string }) {
  const m: Module = moduleByKey(k);
  const { L, rtl } = useL();
  const insets = useSafeAreaInsets();
  const wide = useWide();
  const container = useContainer();
  return (
    <LinearGradient colors={['#1B1464', m.color]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
      style={{ paddingTop: insets.top + (wide ? 26 : 12), paddingBottom: 26, borderBottomLeftRadius: 28, borderBottomRightRadius: 28, overflow: 'hidden' }}>
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        <View style={{ position: 'absolute', width: 240, height: 240, borderRadius: 120, backgroundColor: 'rgba(255,255,255,0.07)', top: -100, right: -60 }} />
        <View style={{ position: 'absolute', width: 140, height: 140, borderRadius: 70, backgroundColor: 'rgba(255,255,255,0.06)', bottom: -60, left: '30%' }} />
      </View>
      <View style={container}>
        <Row style={{ justifyContent: 'space-between' }}>
          <Row gap={10}>
            {!wide ? (
              <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} style={styles.back} accessibilityLabel="Back">
                <Icon name={rtl ? 'chevronRight' : 'chevronLeft'} size={20} color={C.white} />
              </Pressable>
            ) : null}
            <Pill label={`${L('Phase', 'Fasa', 'مرحلہ')} ${m.phase}`} fg={C.white} bg="rgba(255,255,255,0.18)" />
            <StagePill stage={m.stage} light />
          </Row>
          {right}
        </Row>
        <Row gap={14} style={{ marginTop: 16 }}>
          <View style={styles.headIcon}><Icon name={m.icon} size={26} color={C.white} /></View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <T v="h1" color={C.white}>{m.name}</T>
            <T v="small" color="rgba(255,255,255,0.85)" style={{ marginTop: 2 }}>{L(...m.tag)}</T>
          </View>
        </Row>
        {note ? <T v="caption" color="rgba(255,255,255,0.78)" style={{ marginTop: 12, lineHeight: 17 }}>{note}</T> : null}
        {children}
      </View>
    </LinearGradient>
  );
}

export function Notice({ text, icon = 'info', tone = 'info', title }: { text: string; icon?: IconName; tone?: 'info' | 'warn' | 'urgent' | 'ok'; title?: string }) {
  const t = tone === 'urgent' ? { fg: C.critInk, bg: C.critBg } : tone === 'warn' ? { fg: C.warnInk, bg: C.warnBg } : tone === 'ok' ? { fg: C.okInk, bg: C.okBg } : { fg: C.reviewInk, bg: C.reviewBg };
  return (
    <Row gap={10} center={false} style={{ backgroundColor: t.bg, borderRadius: R.md, padding: 13 }}>
      <View style={{ marginTop: 1 }}><Icon name={icon} size={17} color={t.fg} /></View>
      <View style={{ flex: 1 }}>
        {title ? <T v="bodyStrong" color={t.fg} style={{ fontSize: 14 }}>{title}</T> : null}
        <T v="small" color={t.fg}>{text}</T>
      </View>
    </Row>
  );
}

export function AlertList({ alerts }: { alerts: Alert[] | { key: string; level: 'info' | 'warn' | 'urgent'; text: string }[] }) {
  const { rtl } = useL();
  if (!alerts.length) return null;
  const iso = (s: string) => (rtl ? `\u2066${s}\u2069` : s);      // English sentences keep their punctuation in a right-to-left layout
  return (
    <View style={{ gap: 8 }}>
      {alerts.map((a) => <Notice key={a.key} text={iso(a.text)} tone={a.level} icon={a.level === 'info' ? 'info' : a.level === 'urgent' ? 'alert' : 'bell'} />)}
    </View>
  );
}

export function Stat({ label, value, unit, sub, icon, color = C.primary, style }: {
  label: string; value: string; unit?: string; sub?: string; icon?: IconName; color?: string; style?: StyleProp<ViewStyle>;
}) {
  return (
    <Card pad={14} style={[{ flex: 1, minWidth: 132 }, style]}>
      <Row gap={7}>
        {icon ? <Icon name={icon} size={15} color={color} /> : null}
        <T v="caption" color={C.muted} numberOfLines={1} style={{ flex: 1 }}>{label}</T>
      </Row>
      <Row gap={4} style={{ marginTop: 6, alignItems: 'flex-end' }}>
        <T v="num" style={{ fontSize: 24, lineHeight: 28 }}>{value}</T>
        {unit ? <T v="caption" color={C.muted} style={{ marginBottom: 4 }}>{unit}</T> : null}
      </Row>
      {sub ? <T v="caption" color={C.faint} style={{ marginTop: 2 }}>{sub}</T> : null}
    </Card>
  );
}

export function Grid({ children, gap = 10 }: { children: ReactNode; gap?: number }) {
  const { rtl } = useL();
  return <View style={{ flexDirection: rtl ? 'row-reverse' : 'row', flexWrap: 'wrap', gap }}>{children}</View>;
}

export function Segmented<K extends string>({ value, options, onChange, style }: {
  value: K; options: { key: K; label: string }[]; onChange: (k: K) => void; style?: StyleProp<ViewStyle>;
}) {
  const { rtl } = useL();
  return (
    <View style={[styles.seg, { flexDirection: rtl ? 'row-reverse' : 'row' }, style]}>
      {options.map((o) => {
        const on = o.key === value;
        return (
          <Pressable key={o.key} onPress={() => onChange(o.key)} accessibilityRole="button" accessibilityState={{ selected: on }}
            style={[styles.segItem, on && { backgroundColor: C.ink }]}>
            <T v="caption" align="center" color={on ? C.white : C.muted} style={{ fontFamily: F.semibold, fontSize: 13 }}>{o.label}</T>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Toggle({ on, onChange, disabled }: { on: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <Pressable onPress={() => !disabled && onChange(!on)} accessibilityRole="switch" accessibilityState={{ checked: on, disabled }}
      style={{ width: 48, height: 28, borderRadius: 14, backgroundColor: on ? C.primary : '#D5DAE6', padding: 3, opacity: disabled ? 0.4 : 1 }}>
      <View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: C.white, marginLeft: on ? 20 : 0 }} />
    </Pressable>
  );
}

export function Chip({ label, on, onPress, color = C.primary }: { label: string; on?: boolean; onPress?: () => void; color?: string }) {
  return (
    <Pressable onPress={onPress} disabled={!onPress} accessibilityRole="button" accessibilityState={{ selected: !!on }}
      style={{ paddingHorizontal: 12, paddingVertical: 7, borderRadius: R.pill, borderWidth: 1, borderColor: on ? color : C.line, backgroundColor: on ? color : C.surface }}>
      <T v="caption" color={on ? C.white : C.ink2} style={{ fontFamily: F.semibold, fontSize: 12.5 }}>{label}</T>
    </Pressable>
  );
}

/** A number picker that works the same with a mouse, a finger or a keyboard. */
export function Stepper({ value, onChange, min, max, step, unit, format }: {
  value: number; onChange: (v: number) => void; min: number; max: number; step: number; unit?: string; format?: (v: number) => string;
}) {
  const clamp = (v: number) => Math.max(min, Math.min(max, Math.round(v / step) * step));
  const [w, setW] = useState(0);
  const ratio = (value - min) / (max - min);
  return (
    <View>
      <Row gap={10}>
        <Pressable onPress={() => onChange(clamp(value - step))} style={styles.stepBtn} accessibilityLabel="Less"><Icon name="minus" size={16} color={C.ink} /></Pressable>
        <Pressable style={{ flex: 1, height: 34, justifyContent: 'center' }} onLayout={(e: LayoutChangeEvent) => setW(e.nativeEvent.layout.width)}
          onPress={(e) => { if (w) onChange(clamp(min + (e.nativeEvent.locationX / w) * (max - min))); }}>
          <View style={{ height: 6, borderRadius: 3, backgroundColor: C.line }}>
            <View style={{ width: `${ratio * 100}%`, height: 6, borderRadius: 3, backgroundColor: C.primary }} />
          </View>
          <View pointerEvents="none" style={{ position: 'absolute', left: `${ratio * 100}%`, marginLeft: -9, width: 18, height: 18, borderRadius: 9, backgroundColor: C.white, borderWidth: 3, borderColor: C.primary }} />
        </Pressable>
        <Pressable onPress={() => onChange(clamp(value + step))} style={styles.stepBtn} accessibilityLabel="More"><Icon name="plus" size={16} color={C.ink} /></Pressable>
        <T v="bodyStrong" style={{ minWidth: 62, fontVariant: ['tabular-nums'] }} align="right">{format ? format(value) : value}{unit ? ` ${unit}` : ''}</T>
      </Row>
    </View>
  );
}

export function Input({ value, onChangeText, placeholder, multiline, keyboardType, style, maxLength }: {
  value: string; onChangeText: (s: string) => void; placeholder?: string; multiline?: boolean; keyboardType?: 'default' | 'numeric';
  style?: StyleProp<ViewStyle>; maxLength?: number;
}) {
  const { rtl } = useL();
  return (
    <View style={[styles.input, multiline && { height: 110, paddingVertical: 10 }, style]}>
      <TextInput value={value} onChangeText={onChangeText} placeholder={placeholder} placeholderTextColor={C.faint} multiline={multiline}
        keyboardType={keyboardType} maxLength={maxLength}
        style={[{ flex: 1, fontFamily: F.medium, fontSize: 14.5, color: C.ink, textAlign: rtl ? 'right' : 'left', textAlignVertical: multiline ? 'top' : 'center' },
          Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null]} />
    </View>
  );
}

export function Bar({ ratio, color = C.primary, height = 8, track = C.line }: { ratio: number; color?: string; height?: number; track?: string }) {
  return (
    <View style={{ height, borderRadius: height / 2, backgroundColor: track, overflow: 'hidden' }}>
      <View style={{ width: `${Math.max(0, Math.min(1, ratio)) * 100}%`, height, borderRadius: height / 2, backgroundColor: color }} />
    </View>
  );
}

const FLAG: Record<Flag, { en: string; ms: string; ur: string; fg: string; bg: string; dot: string }> = {
  none: { en: 'Not started', ms: 'Belum mula', ur: 'شروع نہیں ہوا', fg: C.muted, bg: C.surfaceAlt, dot: C.faint },
  building: { en: 'Building baseline', ms: 'Membina garis dasar', ur: 'بنیاد بن رہی ہے', fg: C.reviewInk, bg: C.reviewBg, dot: C.review },
  quiet: { en: 'Few sessions this week', ms: 'Sedikit sesi minggu ini', ur: 'اس ہفتے کم سیشن', fg: C.muted, bg: C.surfaceAlt, dot: C.faint },
  steady: { en: 'Steady', ms: 'Stabil', ur: 'مستحکم', fg: C.okInk, bg: C.okBg, dot: C.ok },
  lower: { en: 'Below your baseline', ms: 'Di bawah garis dasar', ur: 'معمول سے کم', fg: C.warnInk, bg: C.warnBg, dot: C.warn },
  higher: { en: 'Above your baseline', ms: 'Di atas garis dasar', ur: 'معمول سے بہتر', fg: C.okInk, bg: C.okBg, dot: C.ok },
};
export function FlagPill({ flag }: { flag: Flag }) {
  const { L } = useL();
  const f = FLAG[flag] ?? FLAG.none;
  return <Pill label={L(f.en, f.ms, f.ur)} fg={f.fg} bg={f.bg} dot={f.dot} />;
}

/* ------------------------------------------------------------------ charts */
function useWidth() {
  const [w, setW] = useState(0);
  return { w, onLayout: (e: LayoutChangeEvent) => setW(e.nativeEvent.layout.width) };
}

/** Line over time with an optional dashed baseline. `values` may contain nulls (gaps are skipped). */
export function Series({ values, labels, color = C.primary, height = 150, baseline, min, max, unit, baselineLabel }: {
  values: (number | null)[]; labels?: [string, string]; color?: string; height?: number; baseline?: number | null; min?: number; max?: number;
  unit?: string; baselineLabel?: string;
}) {
  const { w, onLayout } = useWidth();
  const pts = values.map((v, i) => ({ i, v })).filter((p): p is { i: number; v: number } => p.v !== null && p.v !== undefined);
  const all = pts.map((p) => p.v).concat(baseline != null ? [baseline] : []);
  const lo = min ?? (all.length ? Math.min(...all) : 0);
  const hi = max ?? (all.length ? Math.max(...all) : 1);
  const pad = (hi - lo) * 0.12 || 1;
  const y0 = min ?? lo - pad, y1 = max ?? hi + pad;
  const L = 34, Rr = 8, Tt = 10, B = 8;
  const X = (i: number) => L + (values.length <= 1 ? 0.5 : i / (values.length - 1)) * Math.max(1, w - L - Rr);
  const Y = (v: number) => Tt + (1 - (v - y0) / (y1 - y0 || 1)) * (height - Tt - B);
  const d = pts.map((p, n) => `${n ? 'L' : 'M'}${X(p.i).toFixed(1)} ${Y(p.v).toFixed(1)}`).join(' ');
  const last = pts[pts.length - 1];
  const fmt = (v: number) => (Math.abs(v) >= 100 ? Math.round(v).toString() : (Math.round(v * 10) / 10).toString());
  return (
    <View onLayout={onLayout}>
      {w > 0 ? (
        <Svg width={w} height={height}>
          {[y0, (y0 + y1) / 2, y1].map((g, n) => <Line key={n} x1={L} x2={w - Rr} y1={Y(g)} y2={Y(g)} stroke={C.line} strokeWidth={1} />)}
          {baseline != null ? <Line x1={L} x2={w - Rr} y1={Y(baseline)} y2={Y(baseline)} stroke={C.faint} strokeWidth={1.5} strokeDasharray="5 5" /> : null}
          {pts.length > 1 ? <Path d={d} stroke={color} strokeWidth={2.4} fill="none" strokeLinecap="round" strokeLinejoin="round" /> : null}
          {pts.length <= 24 ? pts.map((p) => <Circle key={p.i} cx={X(p.i)} cy={Y(p.v)} r={2.6} fill={C.white} stroke={color} strokeWidth={1.8} />) : null}
          {last ? <Circle cx={X(last.i)} cy={Y(last.v)} r={4.2} fill={color} stroke={C.white} strokeWidth={2} /> : null}
        </Svg>
      ) : <View style={{ height }} />}
      <View pointerEvents="none" style={{ position: 'absolute', left: 0, top: 0, height, justifyContent: 'space-between', paddingTop: 3, paddingBottom: 1 }}>
        {[y1, (y0 + y1) / 2, y0].map((g, n) => <T key={n} v="caption" color={C.faint} style={{ fontSize: 10.5 }}>{fmt(g)}</T>)}
      </View>
      <Row style={{ justifyContent: 'space-between', paddingLeft: L, marginTop: 2 }}>
        <T v="caption" color={C.faint} style={{ fontSize: 11 }}>{labels?.[0] ?? ''}</T>
        {baseline != null ? <T v="caption" color={C.faint} style={{ fontSize: 11 }}>- - {baselineLabel ?? 'baseline'} {fmt(baseline)}{unit ?? ''}</T> : null}
        <T v="caption" color={C.faint} style={{ fontSize: 11 }}>{labels?.[1] ?? ''}</T>
      </Row>
    </View>
  );
}

/** One bar per day. A dashed line marks the target. */
export function Bars({ values, height = 120, color = C.primary, target, max, lowColor, lowBelow }: {
  values: (number | null)[]; height?: number; color?: string; target?: number; max?: number; lowColor?: string; lowBelow?: number;
}) {
  const { w, onLayout } = useWidth();
  const nums = values.filter((v): v is number => v != null);
  const top = max ?? Math.max(1, ...nums, target ?? 0) * 1.1;
  const n = Math.max(1, values.length);
  const slot = w / n, bw = Math.max(3, Math.min(22, slot * 0.62));
  return (
    <View onLayout={onLayout} style={{ height }}>
      {w > 0 ? (
        <Svg width={w} height={height}>
          {values.map((v, i) => {
            if (v == null) return <Rect key={i} x={i * slot + (slot - bw) / 2} y={height - 3} width={bw} height={3} rx={1.5} fill={C.line} />;
            const h = Math.max(3, (v / top) * (height - 6));
            return <Rect key={i} x={i * slot + (slot - bw) / 2} y={height - h} width={bw} height={h} rx={Math.min(5, bw / 2)}
              fill={lowBelow != null && v < lowBelow ? lowColor ?? C.warn : color} />;
          })}
          {target != null ? <Line x1={0} x2={w} y1={height - (target / top) * (height - 6)} y2={height - (target / top) * (height - 6)} stroke={C.faint} strokeWidth={1.5} strokeDasharray="5 5" /> : null}
        </Svg>
      ) : null}
    </View>
  );
}

export function ListRow({ icon, color = C.primary, bg = '#EEEBFF', title, sub, right, onPress }: {
  icon: IconName; color?: string; bg?: string; title: string; sub?: string; right?: ReactNode; onPress?: () => void;
}) {
  const body = (
    <Row gap={12} style={{ paddingVertical: 10 }}>
      <IconBubble name={icon} color={color} bg={bg} size={38} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <T v="bodyStrong" style={{ fontSize: 14.5 }}>{title}</T>
        {sub ? <T v="small" color={C.muted}>{sub}</T> : null}
      </View>
      {right}
    </Row>
  );
  return onPress ? <Pressable onPress={onPress}>{body}</Pressable> : body;
}

const styles = StyleSheet.create({
  back: { width: 36, height: 36, borderRadius: 18, backgroundColor: 'rgba(255,255,255,0.16)', alignItems: 'center', justifyContent: 'center' },
  headIcon: { width: 52, height: 52, borderRadius: 16, backgroundColor: 'rgba(255,255,255,0.16)', alignItems: 'center', justifyContent: 'center' },
  seg: { backgroundColor: C.surface, borderRadius: R.pill, padding: 4, borderWidth: 1, borderColor: C.line, alignSelf: 'flex-start' },
  segItem: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: R.pill },
  stepBtn: { width: 34, height: 34, borderRadius: 17, backgroundColor: C.surfaceAlt, borderWidth: 1, borderColor: C.line, alignItems: 'center', justifyContent: 'center' },
  input: { height: 48, borderRadius: R.md, backgroundColor: C.surfaceAlt, borderWidth: 1, borderColor: C.line, paddingHorizontal: 14, justifyContent: 'center' },
});
