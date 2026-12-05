import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';

import { LineChart, Sparkline } from '@/components/charts';
import { FACTOR_ICON, FACTOR_TINT } from '@/components/factors';
import { Icon } from '@/components/Icon';
import { Card, Cols, HeroGradient, IconBubble, Loading, Pill, Row, Screen, SectionTitle, T } from '@/components/ui';
import { api } from '@/lib/api';
import { fmtDate, fmtNum, rangeText } from '@/lib/format';
import { TKey, useT } from '@/lib/i18n';
import { useWide } from '@/lib/layout';
import { C, F, R, statusTone } from '@/lib/theme';

export default function Trends() {
  const { t, lang } = useT();
  const wide = useWide();
  const q = useQuery({ queryKey: ['trends'], queryFn: api.trends });
  const series = q.data ?? [];
  const [sel, setSel] = useState<string | null>(null);
  const current = series.find((s) => s.analyte_key === sel) ?? series.find((s) => s.points.length > 1) ?? series[0];

  return (
    <Screen
      refresh={<RefreshControl refreshing={q.isRefetching} onRefresh={() => { q.refetch(); }} tintColor={C.primary} />}
      header={
        <HeroGradient compact>
          <T v="h1" color={C.white} style={{ marginTop: 8 }}>{t('trendsTitle')}</T>
          <T v="small" color="rgba(255,255,255,0.8)" style={{ marginTop: 4 }}>{t('trendsSub')}</T>
        </HeroGradient>
      }>
      {q.isLoading ? <Loading /> : null}
      {!q.isLoading && series.length === 0 ? (
        <Card style={{ marginTop: -26, alignItems: 'center', paddingVertical: 34 }}>
          <IconBubble name="chart" size={64} />
          <T v="small" color={C.muted} align="center" style={{ marginTop: 14, maxWidth: 280 }}>{t('trendsEmpty')}</T>
        </Card>
      ) : null}

      {current ? (
        <Cols style={{ marginTop: wide ? -26 : 0 }} ratio={1.3}
          left={<>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: wide ? 0 : -22 }} contentContainerStyle={{ gap: 8, paddingVertical: 4, paddingHorizontal: 2 }}>
            {series.map((s) => {
              const active = s.analyte_key === current.analyte_key;
              const tone = statusTone(s.latest.status, s.latest.severity);
              return (
                <Pressable key={s.analyte_key} onPress={() => setSel(s.analyte_key)}
                  style={[styles.chip, active && { backgroundColor: C.ink, borderColor: C.ink }]}>
                  <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: tone.dot }} />
                  <T v="caption" color={active ? C.white : C.ink2} style={{ fontFamily: F.semibold }}>{s.name}</T>
                </Pressable>
              );
            })}
          </ScrollView>

          <Card style={{ marginTop: 12 }}>
            <Row style={{ justifyContent: 'space-between' }} center={false}>
              <View style={{ flex: 1 }}>
                <T v="label" color={C.primary}>{current.factor_label[lang] ?? current.factor_label.en}</T>
                <T v="h2" style={{ marginTop: 4 }}>{current.name}</T>
                <T v="caption" color={C.muted}>{t('range')} {rangeText(current.ref_low, current.ref_high)} {current.unit}</T>
              </View>
              <View style={{ alignItems: 'flex-end', gap: 6 }}>
                <T v="num">{fmtNum(current.latest.value)}</T>
                {current.change_pct != null ? (
                  <Row gap={4}>
                    <Icon name={current.change_pct >= 0 ? 'arrowUp' : 'arrowDown'} size={13} color={C.muted} strokeWidth={2.5} />
                    <T v="caption" color={C.muted} style={{ fontFamily: F.semibold }}>{Math.abs(current.change_pct)}%</T>
                  </Row>
                ) : null}
              </View>
            </Row>
            <View style={{ marginTop: 16 }}>
              <LineChart points={current.points} lo={current.ref_low} hi={current.ref_high} lang={lang} unit={current.unit} />
            </View>
            <Row gap={8} style={{ marginTop: 10, flexWrap: 'wrap' }}>
              <Pill label={t(`status_${current.latest.status}` as TKey)} {...(() => { const x = statusTone(current.latest.status, current.latest.severity); return { fg: x.fg, bg: x.bg, dot: x.dot }; })()} />
              <Pill label={t('readings', { n: current.points.length })} fg={C.muted} bg={C.surfaceAlt} icon="clipboard" />
              <Pill label={`${t('latest')}: ${fmtDate(current.latest.date, lang)}`} fg={C.muted} bg={C.surfaceAlt} />
            </Row>
          </Card>
          </>}
          right={<>
          {wide ? null : <SectionTitle icon="flask">{t('allTests')}</SectionTitle>}
          <Card pad={6}>
            {wide ? <View style={{ padding: 12, paddingBottom: 6 }}><T v="h3">{t('allTests')}</T></View> : null}
            {series.map((s, i) => {
              const tone = statusTone(s.latest.status, s.latest.severity);
              const tint = FACTOR_TINT[s.factor] ?? { fg: C.primary, bg: '#EEEBFF' };
              return (
                <Pressable key={s.analyte_key} onPress={() => setSel(s.analyte_key)}
                  style={[styles.row, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line }]}>
                  <IconBubble name={FACTOR_ICON[s.factor] ?? 'sparkle'} color={tint.fg} bg={tint.bg} size={36} />
                  <View style={{ flex: 1 }}>
                    <T v="bodyStrong" numberOfLines={1}>{s.name}</T>
                    <T v="caption" color={C.muted}>{t('readings', { n: s.points.length })}</T>
                  </View>
                  <Sparkline values={s.points.map((p) => p.value)} color={tone.dot} />
                  <View style={{ width: 64, alignItems: 'flex-end' }}>
                    <T v="bodyStrong">{fmtNum(s.latest.value)}</T>
                    <T v="caption" color={tone.fg}>{t(`status_${s.latest.status}` as TKey)}</T>
                  </View>
                </Pressable>
              );
            })}
          </Card>
          </>} />
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  chip: { flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 14, height: 38, borderRadius: R.pill, backgroundColor: C.white, borderWidth: 1, borderColor: C.line },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12 },
});
