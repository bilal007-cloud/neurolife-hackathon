import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Easing, Pressable, StyleSheet, TextInput, View } from 'react-native';

import { fmtNum, ltr, rangeText } from '@/lib/format';
import { TKey, useT } from '@/lib/i18n';
import { C, F, R, statusTone } from '@/lib/theme';
import type { LabValue, Sentence, Summary, Trend } from '@/lib/types';
import { RangeBar } from './charts';
import { FACTOR_ICON, FACTOR_TINT } from './factors';
import { Icon } from './Icon';
import { Button, Card, IconBubble, Pill, Row, T } from './ui';

/* Sentences with superscript citation numbers. */
export function Cited({ sentences, cmap, color = C.ink2 }: { sentences: Sentence[]; cmap: Record<string, number>; color?: string }) {
  return (
    <View style={{ gap: 8 }}>
      {sentences.map((s, i) => {
        const nums = s.cites.filter((c) => c !== 'report').map((c) => cmap[c]).filter(Boolean);
        return (
          <T key={i} v="body" color={color}>
            {s.text}
            {nums.length ? <T v="caption" color={C.primary} style={{ fontFamily: F.bold }}>{'  '}[{nums.join(',')}]</T> : null}
          </T>
        );
      })}
    </View>
  );
}

export function UrgentBanner({ title, text }: { title: string; text: string }) {
  const pulse = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(pulse, { toValue: 1, duration: 900, useNativeDriver: true, easing: Easing.out(Easing.quad) }),
      Animated.timing(pulse, { toValue: 0, duration: 900, useNativeDriver: true }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [pulse]);
  return (
    <View style={[styles.urgent]}>
      <Row gap={12} center={false}>
        <View>
          <Animated.View style={[styles.pulse, { opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.5, 0] }), transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.7] }) }] }]} />
          <View style={styles.urgentIcon}><Icon name="alert" size={22} color="#fff" /></View>
        </View>
        <View style={{ flex: 1 }}>
          <T v="h3" color={C.critInk}>{title}</T>
          <T v="small" color="#7F1D1D" style={{ marginTop: 4 }}>{text}</T>
        </View>
      </Row>
    </View>
  );
}

export function InfoBanner({ title, text, icon = 'info' }: { title: string; text: string; icon?: 'info' | 'search' }) {
  return (
    <View style={[styles.urgent, { backgroundColor: C.reviewBg, borderColor: '#D9DCFF' }]}>
      <Row gap={12} center={false}>
        <IconBubble name={icon} color={C.reviewInk} bg="#fff" size={40} />
        <View style={{ flex: 1 }}>
          <T v="bodyStrong" color={C.reviewInk}>{title}</T>
          <T v="small" color={C.ink2} style={{ marginTop: 2 }}>{text}</T>
        </View>
      </Row>
    </View>
  );
}

export function ValueCard({ v, item, trend, cmap, defaultOpen, onConfirm }: {
  v: LabValue;
  item?: Summary['items'][number];
  trend?: Trend;
  cmap: Record<string, number>;
  defaultOpen?: boolean;
  onConfirm: (value: number) => Promise<void>;
}) {
  const { t, rtl } = useT();
  const [open, setOpen] = useState(!!defaultOpen);
  const [draft, setDraft] = useState(String(v.value_as_reported));
  const [saving, setSaving] = useState(false);
  const tone = statusTone(v.status, v.severity);
  const tint = FACTOR_TINT[v.factor] ?? { fg: C.primary, bg: '#EEEBFF' };
  const statusLabel = t(`status_${v.status}` as TKey);
  const explanation = (item?.explanation ?? []).filter((s) => s.cites[0] !== 'report' || open);
  const valueSentences = explanation.filter((s) => s.cites[0] === 'report');
  const kbSentences = explanation.filter((s) => s.cites[0] !== 'report');

  return (
    <Card pad={0} style={{ overflow: 'hidden' }}>
      <Pressable onPress={() => setOpen(!open)} style={{ padding: 16 }}>
        <Row gap={12}>
          <IconBubble name={FACTOR_ICON[v.factor] ?? 'sparkle'} color={tint.fg} bg={tint.bg} size={40} />
          <View style={{ flex: 1 }}>
            <T v="bodyStrong" numberOfLines={1}>{v.name}</T>
            <T v="caption" color={C.muted}>
              {v.range_source === 'none' ? '' : `${t('range')} ${rangeText(v.ref_low, v.ref_high)} · ${v.range_source === 'report' ? t('labRange') : t('stdRange')}`}
            </T>
          </View>
          <View style={{ alignItems: rtl ? 'flex-start' : 'flex-end', gap: 4 }}>
            <Row gap={4} center={false} style={{ alignItems: 'flex-end' }}>
              <T v="h2" color={v.needs_review ? C.reviewInk : C.ink} style={{ fontVariant: ['tabular-nums'] }}>
                {fmtNum(v.needs_review ? v.value_as_reported : v.value)}
              </T>
              <T v="caption" color={C.muted} style={{ marginBottom: 3 }}>{v.needs_review ? v.unit_as_reported : v.unit}</T>
            </Row>
            <Pill label={statusLabel} fg={tone.fg} bg={tone.bg} dot={tone.dot} />
          </View>
        </Row>
        {!v.needs_review && v.range_source !== 'none' ? (
          <RangeBar value={v.value} lo={v.ref_low} hi={v.ref_high} status={v.status} severity={v.severity} />
        ) : null}
        {trend ? (
          <Row gap={6} style={{ marginTop: 8 }}>
            <Icon name={trend.direction === 'up' ? 'arrowUp' : trend.direction === 'down' ? 'arrowDown' : 'arrowRight'} size={14}
              color={trend.better === true ? C.ok : trend.better === false ? C.high : C.muted} strokeWidth={2.4} />
            <T v="caption" color={trend.better === true ? C.okInk : trend.better === false ? C.highInk : C.muted}>
              {ltr(`${fmtNum(trend.previous)} → ${fmtNum(trend.current)} (${trend.change_pct > 0 ? '+' : ''}${trend.change_pct}%)`)} {t('since')} {ltr(trend.previous_date)}
            </T>
          </Row>
        ) : null}
      </Pressable>

      {v.needs_review ? (
        <View style={styles.review}>
          <T v="small" color={C.ink2}>{item?.explanation[0]?.text}</T>
          <T v="caption" color={C.muted} style={{ marginTop: 8 }}>“{v.line}”</T>
          <Row gap={10} style={{ marginTop: 12 }}>
            <TextInput value={draft} onChangeText={setDraft} keyboardType="decimal-pad" placeholder={t('confirmPh')}
              placeholderTextColor={C.faint} style={styles.input} />
            <Button title={t('confirm')} size="md" icon="check" loading={saving} style={{ minWidth: 130 }}
              onPress={async () => {
                const n = parseFloat(draft.replace(',', '.'));
                if (!Number.isFinite(n) || n <= 0) return;
                setSaving(true);
                try { await onConfirm(n); } finally { setSaving(false); }
              }} />
          </Row>
        </View>
      ) : open && item ? (
        <View style={styles.body}>
          {valueSentences.length ? <Cited sentences={valueSentences} cmap={cmap} color={C.ink} /> : null}
          {kbSentences.length ? <View style={{ marginTop: 10 }}><Cited sentences={kbSentences} cmap={cmap} /></View> : null}
          {item.brain.length ? (
            <View style={styles.brain}>
              <Row gap={8} style={{ marginBottom: 6 }}>
                <Icon name="brain" size={18} color={C.primary} />
                <T v="label" color={C.primary}>{t('whyBrain')}</T>
              </Row>
              <Cited sentences={item.brain} cmap={cmap} color={C.ink2} />
            </View>
          ) : null}
          {v.confirmed_by_user ? <View style={{ marginTop: 10 }}><Pill label={t('confirmed')} fg={C.okInk} bg={C.okBg} icon="check" /></View> : null}
        </View>
      ) : null}
      {!v.needs_review ? (
        <Pressable onPress={() => setOpen(!open)} style={styles.toggle}>
          <View style={{ transform: [{ rotate: open ? '-90deg' : '90deg' }] }}>
            <Icon name="chevronRight" size={16} color={C.faint} />
          </View>
        </Pressable>
      ) : null}
    </Card>
  );
}

const STEPS: TKey[] = ['stepRead', 'stepExtract', 'stepCheck', 'stepExplain'];

export function ProcessingView() {
  const { t } = useT();
  const [step, setStep] = useState(0);
  const spin = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const id = setInterval(() => setStep((s) => Math.min(s + 1, STEPS.length - 1)), 1100);
    const loop = Animated.loop(Animated.timing(spin, { toValue: 1, duration: 1600, easing: Easing.inOut(Easing.quad), useNativeDriver: true }));
    loop.start();
    return () => { clearInterval(id); loop.stop(); };
  }, [spin]);
  return (
    <Card style={{ marginTop: -26, alignItems: 'center', paddingVertical: 30 }}>
      <View style={styles.scanBox}>
        <Icon name="file" size={46} color={C.primary} strokeWidth={1.5} />
        <Animated.View style={[styles.scanLine, { transform: [{ translateY: spin.interpolate({ inputRange: [0, 1], outputRange: [-30, 30] }) }] }]} />
      </View>
      <View style={{ marginTop: 22, gap: 12, alignSelf: 'stretch' }}>
        {STEPS.map((k, i) => (
          <Row key={k} gap={12}>
            <View style={[styles.stepDot, i < step && { backgroundColor: C.ok, borderColor: C.ok }, i === step && { borderColor: C.primary }]}>
              {i < step ? <Icon name="check" size={13} color="#fff" strokeWidth={3} /> : i === step ? <ActivityIndicator size="small" color={C.primary} /> : null}
            </View>
            <T v={i === step ? 'bodyStrong' : 'body'} color={i <= step ? C.ink : C.faint}>{t(k)}</T>
          </Row>
        ))}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  urgent: { marginTop: 14, padding: 16, borderRadius: R.lg, backgroundColor: C.critBg, borderWidth: 1, borderColor: '#FBCFCF' },
  urgentIcon: { width: 42, height: 42, borderRadius: 21, backgroundColor: C.crit, alignItems: 'center', justifyContent: 'center' },
  pulse: { position: 'absolute', width: 42, height: 42, borderRadius: 21, backgroundColor: C.crit },
  body: { paddingHorizontal: 16, paddingBottom: 4, paddingTop: 2, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line, marginHorizontal: 0 },
  brain: { marginTop: 14, padding: 14, borderRadius: R.md, backgroundColor: '#F4F2FF', borderWidth: 1, borderColor: '#E6E1FF' },
  review: { padding: 16, backgroundColor: '#F7F7FF', borderTopWidth: 1, borderTopColor: '#E7E8FF' },
  input: { flex: 1, minWidth: 0, height: 46, borderRadius: R.md, backgroundColor: C.white, borderWidth: 1, borderColor: '#D9DCFF', paddingHorizontal: 14, fontFamily: F.semibold, fontSize: 16, color: C.ink },
  toggle: { alignItems: 'center', paddingBottom: 8, paddingTop: 2 },
  scanBox: { width: 96, height: 96, borderRadius: 28, backgroundColor: '#F1EFFF', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  scanLine: { position: 'absolute', left: 10, right: 10, height: 3, borderRadius: 2, backgroundColor: C.cyan, opacity: 0.85 },
  stepDot: { width: 26, height: 26, borderRadius: 13, borderWidth: 2, borderColor: C.line, alignItems: 'center', justifyContent: 'center' },
});
