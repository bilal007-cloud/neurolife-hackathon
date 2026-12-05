import { LinearGradient } from 'expo-linear-gradient';
import * as Haptics from 'expo-haptics';
import { ReactNode } from 'react';
import {
  ActivityIndicator, Platform, Pressable, ScrollView, StyleProp, StyleSheet, Text, TextInput, TextInputProps, TextProps,
  TextStyle, View,
  ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Defs, Path, RadialGradient, Stop, LinearGradient as SvgLinear } from 'react-native-svg';

import { LANG_SHORT, useT } from '@/lib/i18n';
import { useWide } from '@/lib/layout';
import { useSession } from '@/lib/store';
import { C, F, GRADIENT, MAX_W, R, shadow, shadowLg } from '@/lib/theme';
import type { Lang } from '@/lib/types';
import { Icon, IconName } from './Icon';

/* ------------------------------------------------------------------ text */
type Variant = 'display' | 'h1' | 'h2' | 'h3' | 'body' | 'bodyStrong' | 'small' | 'caption' | 'label' | 'num';
const VARIANTS: Record<Variant, TextStyle> = {
  display: { fontFamily: F.black, fontSize: 34, lineHeight: 40, letterSpacing: -0.8 },
  h1: { fontFamily: F.bold, fontSize: 26, lineHeight: 32, letterSpacing: -0.5 },
  h2: { fontFamily: F.bold, fontSize: 20, lineHeight: 26, letterSpacing: -0.3 },
  h3: { fontFamily: F.semibold, fontSize: 16.5, lineHeight: 22, letterSpacing: -0.1 },
  body: { fontFamily: F.regular, fontSize: 15, lineHeight: 23 },
  bodyStrong: { fontFamily: F.semibold, fontSize: 15, lineHeight: 22 },
  small: { fontFamily: F.regular, fontSize: 13, lineHeight: 19 },
  caption: { fontFamily: F.medium, fontSize: 12, lineHeight: 16 },
  label: { fontFamily: F.semibold, fontSize: 11.5, lineHeight: 14, letterSpacing: 0.9, textTransform: 'uppercase' },
  num: { fontFamily: F.black, fontSize: 28, lineHeight: 32, letterSpacing: -0.6, fontVariant: ['tabular-nums'] },
};

export function T({ v = 'body', color = C.ink, style, align, ...rest }: TextProps & {
  v?: Variant; color?: string; align?: TextStyle['textAlign'];
}) {
  const { rtl } = useT();
  return (
    <Text
      {...rest}
      style={[VARIANTS[v], { color, textAlign: align ?? (rtl ? 'right' : 'left'), writingDirection: rtl ? 'rtl' : 'ltr' }, style]}
    />
  );
}

/* ------------------------------------------------------------------ layout */
export const WIDE_MAX_W = 1140;

/** Page gutter + max width. Phones: one 760px column. Desktop: up to 1140px (or `narrow` for reading pages). */
export function useContainer(narrow?: boolean): ViewStyle {
  const wide = useWide();
  return {
    width: '100%', alignSelf: 'center',
    maxWidth: wide && !narrow ? WIDE_MAX_W : MAX_W,
    paddingHorizontal: wide ? 32 : 18,
  };
}

export function Screen({ children, header, refresh, bottomPad = 120, narrow }: {
  children: ReactNode; header?: ReactNode; refresh?: ReactNode; bottomPad?: number; narrow?: boolean;
}) {
  const wide = useWide();
  const container = useContainer(narrow);
  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <ScrollView
        contentContainerStyle={{ paddingBottom: wide ? 56 : bottomPad }}
        showsVerticalScrollIndicator={wide}
        refreshControl={refresh as never}
        keyboardShouldPersistTaps="handled">
        {header}
        <View style={container}>{children}</View>
      </ScrollView>
    </View>
  );
}

/** Two columns on desktop, stacked on phones. */
export function Cols({ left, right, ratio = 1.5, gap = 22, stackGap = 0, style }: {
  left: ReactNode; right: ReactNode; ratio?: number; gap?: number; stackGap?: number; style?: StyleProp<ViewStyle>;
}) {
  const wide = useWide();
  const { rtl } = useT();
  if (!wide) return <View style={style}>{left}{stackGap ? <View style={{ height: stackGap }} /> : null}{right}</View>;
  return (
    <View style={[{ flexDirection: rtl ? 'row-reverse' : 'row', gap, alignItems: 'flex-start' }, style]}>
      <View style={{ flex: ratio, minWidth: 0 }}>{left}</View>
      <View style={{ flex: 1, minWidth: 0 }}>{right}</View>
    </View>
  );
}

export function Field({ icon, style, ...rest }: TextInputProps & { icon?: IconName }) {
  const { rtl } = useT();
  return (
    <View style={[styles.field, { flexDirection: rtl ? 'row-reverse' : 'row' }, style as StyleProp<ViewStyle>]}>
      {icon ? <Icon name={icon} size={18} color={C.faint} /> : null}
      <TextInput placeholderTextColor={C.faint} {...rest}
        style={[styles.fieldInput, { textAlign: rtl ? 'right' : 'left' }, Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null]} />
    </View>
  );
}

export function Row({ children, gap = 10, style, center = true }: {
  children: ReactNode; gap?: number; style?: StyleProp<ViewStyle>; center?: boolean;
}) {
  const { rtl } = useT();
  return (
    <View style={[{ flexDirection: rtl ? 'row-reverse' : 'row', alignItems: center ? 'center' : 'flex-start', gap }, style]}>
      {children}
    </View>
  );
}

export function Card({ children, style, onPress, pad = 18 }: {
  children: ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void; pad?: number;
}) {
  const inner = <View style={[styles.card, { padding: pad }, style]}>{children}</View>;
  if (!onPress) return inner;
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [{ transform: [{ scale: pressed ? 0.985 : 1 }] }]}>
      {inner}
    </Pressable>
  );
}

export function SectionTitle({ children, right, icon }: { children: ReactNode; right?: ReactNode; icon?: IconName }) {
  return (
    <Row style={{ marginTop: 26, marginBottom: 12, justifyContent: 'space-between' }}>
      <Row gap={8}>
        {icon ? <Icon name={icon} size={18} color={C.primary} /> : null}
        <T v="h3">{children}</T>
      </Row>
      {right}
    </Row>
  );
}

export function Divider({ style }: { style?: StyleProp<ViewStyle> }) {
  return <View style={[{ height: StyleSheet.hairlineWidth, backgroundColor: C.line, marginVertical: 12 }, style]} />;
}

/* ------------------------------------------------------------------ controls */
type BtnKind = 'primary' | 'secondary' | 'ghost' | 'danger' | 'light';
export function Button({ title, onPress, kind = 'primary', icon, loading, disabled, style, size = 'lg' }: {
  title: string; onPress?: () => void; kind?: BtnKind; icon?: IconName; loading?: boolean; disabled?: boolean;
  style?: StyleProp<ViewStyle>; size?: 'lg' | 'md' | 'sm';
}) {
  const h = size === 'lg' ? 56 : size === 'md' ? 46 : 38;
  const fg = kind === 'primary' || kind === 'danger' ? C.white : kind === 'light' ? C.primaryDeep : kind === 'ghost' ? C.primary : C.ink;
  const content = (
    <Row gap={8} style={{ justifyContent: 'center' }}>
      {loading ? <ActivityIndicator color={fg} /> : icon ? <Icon name={icon} size={size === 'sm' ? 16 : 19} color={fg} /> : null}
      <T v="bodyStrong" color={fg} align="center" style={size === 'sm' ? { fontSize: 13.5 } : undefined}>{title}</T>
    </Row>
  );
  const press = () => {
    if (disabled || loading) return;
    if (Platform.OS !== 'web') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    onPress?.();
  };
  return (
    <Pressable onPress={press} disabled={disabled || loading}
      style={({ pressed }) => [{ opacity: disabled ? 0.45 : pressed ? 0.88 : 1, transform: [{ scale: pressed ? 0.98 : 1 }] }, style]}>
      {kind === 'primary' ? (
        <LinearGradient colors={[C.primary, C.violet]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
          style={[styles.btn, { height: h }, shadowLg]}>{content}</LinearGradient>
      ) : (
        <View style={[styles.btn, { height: h },
          kind === 'secondary' && { backgroundColor: C.surface, borderWidth: 1, borderColor: C.line },
          kind === 'ghost' && { backgroundColor: 'transparent' },
          kind === 'danger' && { backgroundColor: C.crit },
          kind === 'light' && { backgroundColor: 'rgba(255,255,255,0.94)' }]}>{content}</View>
      )}
    </Pressable>
  );
}

export function Pill({ label, fg, bg, icon, dot }: { label: string; fg: string; bg: string; icon?: IconName; dot?: string }) {
  return (
    <Row gap={6} style={{ backgroundColor: bg, paddingHorizontal: 10, paddingVertical: 5, borderRadius: R.pill, alignSelf: 'flex-start' }}>
      {dot ? <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: dot }} /> : null}
      {icon ? <Icon name={icon} size={13} color={fg} strokeWidth={2.3} /> : null}
      <T v="caption" color={fg} style={{ fontFamily: F.semibold }}>{label}</T>
    </Row>
  );
}

export function IconBubble({ name, color = C.primary, bg = '#EEEBFF', size = 44 }: {
  name: IconName; color?: string; bg?: string; size?: number;
}) {
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2.6, backgroundColor: bg, alignItems: 'center', justifyContent: 'center' }}>
      <Icon name={name} size={size * 0.5} color={color} />
    </View>
  );
}

export function LangSwitch({ onChange, dark }: { onChange?: (l: Lang) => void; dark?: boolean }) {
  const lang = useSession((s) => s.lang);
  const set = useSession((s) => s.set);
  return (
    <View style={[styles.seg, dark && { backgroundColor: 'rgba(255,255,255,0.14)', borderColor: 'rgba(255,255,255,0.18)' }]}>
      {(['en', 'ms', 'ur'] as Lang[]).map((l) => {
        const active = l === lang;
        return (
          <Pressable key={l} onPress={() => { set({ lang: l }); onChange?.(l); }}
            style={[styles.segItem, active && (dark ? { backgroundColor: C.white } : { backgroundColor: C.ink })]}>
            <Text style={{ fontFamily: F.semibold, fontSize: 13, color: active ? (dark ? C.primaryDeep : C.white) : dark ? 'rgba(255,255,255,0.85)' : C.muted }}>
              {LANG_SHORT[l]}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/* ------------------------------------------------------------------ brand */
export function BrainMark({ size = 56 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 64 64">
      <Defs>
        <SvgLinear id="g" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor="#FFFFFF" stopOpacity="1" />
          <Stop offset="1" stopColor="#C7F3FA" stopOpacity="1" />
        </SvgLinear>
        <RadialGradient id="glow" cx="50%" cy="50%" r="50%">
          <Stop offset="0" stopColor="#FFFFFF" stopOpacity="0.35" />
          <Stop offset="1" stopColor="#FFFFFF" stopOpacity="0" />
        </RadialGradient>
      </Defs>
      <Circle cx="32" cy="32" r="31" fill="url(#glow)" />
      <Path d="M26 12a8 8 0 0 0-7.7 5.9A8 8 0 0 0 12 25.5a8 8 0 0 0 1.6 4.8A8.5 8.5 0 0 0 12 35.5a8 8 0 0 0 5.3 7.5A8 8 0 0 0 25.5 52a6.5 6.5 0 0 0 6.5-4V18a6.5 6.5 0 0 0-6-6z"
        fill="none" stroke="url(#g)" strokeWidth={3.4} strokeLinecap="round" strokeLinejoin="round" />
      <Path d="M38 12a8 8 0 0 1 7.7 5.9 8 8 0 0 1 6.3 7.6 8 8 0 0 1-1.6 4.8 8.5 8.5 0 0 1 1.6 5.2 8 8 0 0 1-5.3 7.5A8 8 0 0 1 38.5 52a6.5 6.5 0 0 1-6.5-4"
        fill="none" stroke="url(#g)" strokeWidth={3.4} strokeLinecap="round" strokeLinejoin="round" />
      <Path d="M20 30h6l3-6 4 13 3-7h8" fill="none" stroke="#5EEAD4" strokeWidth={3.2} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

export function HeroGradient({ children, compact, narrow }: { children: ReactNode; compact?: boolean; narrow?: boolean }) {
  const insets = useSafeAreaInsets();
  const container = useContainer(narrow);
  return (
    <LinearGradient colors={GRADIENT} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
      style={{ paddingTop: insets.top + (compact ? 12 : 20), paddingBottom: compact ? 50 : 48, borderBottomLeftRadius: 32, borderBottomRightRadius: 32, overflow: 'hidden' }}>
      <Orbs />
      <View style={container}>{children}</View>
    </LinearGradient>
  );
}

function Orbs() {
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <View style={{ position: 'absolute', width: 260, height: 260, borderRadius: 130, backgroundColor: 'rgba(255,255,255,0.07)', top: -90, right: -70 }} />
      <View style={{ position: 'absolute', width: 180, height: 180, borderRadius: 90, backgroundColor: 'rgba(94,234,212,0.13)', bottom: -60, left: -40 }} />
      <View style={{ position: 'absolute', width: 90, height: 90, borderRadius: 45, backgroundColor: 'rgba(255,255,255,0.06)', top: 40, left: '45%' }} />
    </View>
  );
}

export function Loading({ label }: { label?: string }) {
  return (
    <View style={{ padding: 40, alignItems: 'center', gap: 12 }}>
      <ActivityIndicator color={C.primary} size="large" />
      {label ? <T v="small" color={C.muted} align="center">{label}</T> : null}
    </View>
  );
}

export function ErrorCard({ message, onRetry }: { message: string; onRetry?: () => void }) {
  const { t } = useT();
  return (
    <Card style={{ marginTop: 16, borderColor: '#FBD5D5', borderWidth: 1 }}>
      <Row gap={12} center={false}>
        <IconBubble name="alert" color={C.critInk} bg={C.critBg} size={40} />
        <View style={{ flex: 1, gap: 6 }}>
          <T v="bodyStrong">{t('errorGeneric')}</T>
          <T v="small" color={C.muted}>{message}</T>
          {onRetry ? <Button title={t('retry')} kind="secondary" size="sm" onPress={onRetry} style={{ alignSelf: 'flex-start', marginTop: 6 }} /> : null}
        </View>
      </Row>
    </Card>
  );
}

const styles = StyleSheet.create({
  field: { height: 52, borderRadius: R.md, backgroundColor: C.surfaceAlt, borderWidth: 1, borderColor: C.line, paddingHorizontal: 14, alignItems: 'center', gap: 10 },
  fieldInput: { flex: 1, minWidth: 0, height: 50, fontFamily: F.medium, fontSize: 15, color: C.ink },
  card: { backgroundColor: C.surface, borderRadius: R.lg, ...(shadow as object) },
  btn: { borderRadius: R.md + 2, paddingHorizontal: 22, alignItems: 'center', justifyContent: 'center' },
  seg: { flexDirection: 'row', backgroundColor: C.surface, borderRadius: R.pill, padding: 4, borderWidth: 1, borderColor: C.line, alignSelf: 'flex-start' },
  segItem: { paddingHorizontal: 14, paddingVertical: 7, borderRadius: R.pill },
});
