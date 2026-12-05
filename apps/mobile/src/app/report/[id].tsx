import { useQuery, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useMemo } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';

import { FACTOR_ICON } from '@/components/factors';
import { Icon } from '@/components/Icon';
import { Cited, InfoBanner, ProcessingView, UrgentBanner, ValueCard } from '@/components/report';
import {
  Button, Card, Cols, ErrorCard, HeroGradient, IconBubble, LangSwitch, Loading, Pill, Row, Screen, SectionTitle, T,
} from '@/components/ui';
import { api } from '@/lib/api';
import { confirmAction } from '@/lib/confirm';
import { fmtDate } from '@/lib/format';
import { useT } from '@/lib/i18n';
import { useWide } from '@/lib/layout';
import { C, F, R } from '@/lib/theme';

export default function ReportScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, lang } = useT();
  const wide = useWide();
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ['report', id, lang],
    queryFn: () => api.report(id!, lang),
    enabled: !!id,
    refetchInterval: (query) => (query.state.data?.status === 'processing' ? 1200 : false),
  });
  const r = q.data;
  const s = r?.summary;

  // Number citations by source document, in order of first appearance: [1] = first source used.
  const { cmap, sources } = useMemo(() => {
    const m: Record<string, number> = {};
    const byUrl: Record<string, number> = {};
    const list: { n: number; title: string; source_name: string; url: string }[] = [];
    const add = (ids: string[]) => ids.forEach((c) => {
      if (c === 'report' || c in m) return;
      const cit = s?.citations[c];
      if (!cit) return;
      if (!(cit.source_url in byUrl)) {
        byUrl[cit.source_url] = list.length + 1;
        list.push({ n: list.length + 1, title: cit.title, source_name: cit.source_name, url: cit.source_url });
      }
      m[c] = byUrl[cit.source_url];
    });
    s?.items.forEach((it) => { it.explanation.forEach((x) => add(x.cites)); it.brain.forEach((x) => add(x.cites)); });
    s?.actions.forEach((a) => add(a.cites));
    if (s?.urgent) add(s.urgent.cites);
    return { cmap: m, sources: list };
  }, [s]);

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['report', id] });
    qc.invalidateQueries({ queryKey: ['reports'] });
    qc.invalidateQueries({ queryKey: ['trends'] });
  };

  const del = async () => {
    if (!(await confirmAction(t('deleteConfirm'), t('del'), t('cancel')))) return;
    await api.deleteReport(id!);
    refresh();
    router.back();
  };

  const openOriginal = () => {
    const url = api.fileUrl(id!);
    if (Platform.OS === 'web') window.open(url, '_blank');
    else WebBrowser.openBrowserAsync(url).catch(() => {});
  };

  const header = (
    <HeroGradient compact>
      <Row style={{ justifyContent: 'space-between' }}>
        <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} style={styles.iconBtn} accessibilityLabel={t('back')}>
          <Icon name="chevronLeft" size={22} color="#fff" />
        </Pressable>
        <Row gap={8}>
          {wide ? null : <LangSwitch dark />}
          {r?.has_file ? (
            <Pressable onPress={openOriginal} style={[styles.iconBtn, wide && styles.iconBtnWide]} accessibilityLabel={t('viewOriginal')}>
              <Icon name="eye" size={19} color="#fff" />
              {wide ? <T v="caption" color="#fff" style={{ fontFamily: F.semibold }}>{t('viewOriginal')}</T> : null}
            </Pressable>
          ) : null}
          {r ? (
            <Pressable onPress={del} style={styles.iconBtn} accessibilityLabel={t('deleteReport')}>
              <Icon name="trash" size={19} color="#fff" />
            </Pressable>
          ) : null}
        </Row>
      </Row>
      <View style={{ marginTop: 18 }}>
        <T v="caption" color="rgba(255,255,255,0.75)">
          {r ? `${fmtDate(r.collected_on ?? r.created_at, lang)}${r.lab_name ? ' · ' + r.lab_name : ''}` : ' '}
        </T>
        <T v="h1" color={C.white} style={{ marginTop: 6 }}>
          {s?.headline ?? (r?.status === 'failed' ? t('failedTitle') : r ? t('processing') : t('loading'))}
        </T>
        {s ? (
          <Row gap={6} style={{ marginTop: 12 }}>
            <Icon name="shield" size={15} color="#99F6E4" />
            <T v="caption" color="#CCFBF1">{s.mode === 'llm' ? t('verifiedLlm') : t('verified')}</T>
          </Row>
        ) : null}
      </View>
    </HeroGradient>
  );

  if (q.isLoading || !r) {
    return <Screen header={header} bottomPad={40}>{q.isError ? <ErrorCard message={(q.error as Error).message} onRetry={() => q.refetch()} /> : <Loading />}</Screen>;
  }
  if (r.status === 'processing') return <Screen header={header} bottomPad={40}><ProcessingView /></Screen>;
  if (r.status === 'failed') {
    return (
      <Screen header={header} bottomPad={40}>
        <Card style={{ marginTop: -26 }}>
          <Row gap={12} center={false}>
            <IconBubble name="alert" color={C.critInk} bg={C.critBg} />
            <View style={{ flex: 1 }}>
              <T v="h3">{t('failedTitle')}</T>
              <T v="small" color={C.muted} style={{ marginTop: 4 }}>{r.error}</T>
            </View>
          </Row>
          <Button title={t('deleteReport')} kind="secondary" icon="trash" onPress={del} style={{ marginTop: 16 }} size="md" />
        </Card>
      </Screen>
    );
  }

  const values = r.values ?? [];
  const items = Object.fromEntries((s?.items ?? []).map((it) => [it.analyte_key, it]));
  const trends = Object.fromEntries((s?.trends ?? []).map((tr) => [tr.analyte_key, tr]));
  const flagged = values.filter((v) => v.severity >= 1 || v.needs_review);
  const normal = values.filter((v) => v.severity < 1 && !v.needs_review);

  const main = (
    <>
      <Card>
        <T v="label" color={C.primary}>{t('overview')}</T>
        <View style={{ marginTop: 8 }}><Cited sentences={s!.overview} cmap={cmap} color={C.ink} /></View>
        {s!.factors.length ? (
          <Row gap={8} style={{ flexWrap: 'wrap', marginTop: 14 }}>
            {s!.factors.filter((f) => f.status === 'attention').map((f) => (
              <Pill key={f.factor} label={f.label} icon={FACTOR_ICON[f.factor]} fg={C.warnInk} bg={C.warnBg} />
            ))}
            {s!.factors.some((f) => f.status === 'ok') ? (
              <Pill label={t('nInRange', { n: s!.factors.filter((f) => f.status === 'ok').length })} icon="check" fg={C.okInk} bg={C.okBg} />
            ) : null}
          </Row>
        ) : null}
      </Card>

      {s!.urgent ? <UrgentBanner title={s!.urgent.title} text={s!.urgent.text} /> : null}
      {s!.needs_review.length ? <InfoBanner title={t('reviewTitle')} text={t('reviewBody')} icon="search" /> : null}

      <SectionTitle icon="flask" right={<T v="caption" color={C.muted}>{t('testsN', { n: values.length })}</T>}>{t('results')}</SectionTitle>
      <View style={{ gap: 12 }}>
        {[...flagged, ...normal].map((v, i) => (
          <ValueCard key={v.analyte_key} v={v} item={items[v.analyte_key]} trend={trends[v.analyte_key]} cmap={cmap}
            defaultOpen={i === 0 && v.severity >= 1}
            onConfirm={async (val) => { await api.confirmValue(id!, v.analyte_key, val); refresh(); }} />
        ))}
      </View>
    </>
  );

  const side = (
    <>
      {s!.actions.length ? (
        <>
          <SectionTitle icon="sparkle">{t('actions')}</SectionTitle>
          <Card>
            <View style={{ gap: 14 }}>
              {s!.actions.map((a, i) => (
                <Row key={i} gap={12} center={false}>
                  <View style={styles.checkCircle}><Icon name="check" size={14} color={C.okInk} strokeWidth={2.8} /></View>
                  <View style={{ flex: 1 }}><Cited sentences={[a]} cmap={cmap} /></View>
                </Row>
              ))}
            </View>
          </Card>
        </>
      ) : null}

      <SectionTitle icon="message">{t('questions')}</SectionTitle>
      <Card>
        <View style={{ gap: 12 }}>
          {s!.questions.slice(0, 5).map((qq, i) => (
            <Row key={i} gap={12} center={false}>
              <View style={styles.qNum}><T v="caption" color={C.primary} align="center" style={{ fontFamily: F.bold }}>{i + 1}</T></View>
              <T v="body" color={C.ink2} style={{ flex: 1 }}>{qq.text}</T>
            </Row>
          ))}
        </View>
        <Pressable onPress={() => router.push({ pathname: '/prep/[id]', params: { id: id! } })} style={({ pressed }) => [styles.prepCta, pressed && { opacity: 0.9 }]}>
          <IconBubble name="clipboard" color="#fff" bg="rgba(255,255,255,0.18)" size={42} />
          <View style={{ flex: 1 }}>
            <T v="bodyStrong" color="#fff">{t('prepCta')}</T>
            <T v="caption" color="rgba(255,255,255,0.8)">{t('prepSub')}</T>
          </View>
          <Icon name="chevronRight" size={20} color="#fff" />
        </Pressable>
      </Card>

      <Card onPress={() => router.push('/ask')} style={{ marginTop: 12 }}>
        <Row gap={12}>
          <IconBubble name="search" color={C.teal} bg="#E6F8F6" />
          <View style={{ flex: 1 }}>
            <T v="bodyStrong">{t('ask')}</T>
            <T v="caption" color={C.muted}>{t('askSub')}</T>
          </View>
          <Icon name="chevronRight" size={20} color={C.faint} />
        </Row>
      </Card>

      {sources.length ? (
        <>
          <SectionTitle icon="book">{t('sources')}</SectionTitle>
          <Card pad={8}>
            {sources.map((c) => (
              <Pressable key={c.url} onPress={() => WebBrowser.openBrowserAsync(c.url).catch(() => {})} style={styles.sourceRow}>
                <View style={styles.srcNum}><T v="caption" color={C.primary} align="center" style={{ fontFamily: F.bold }}>{c.n}</T></View>
                <View style={{ flex: 1 }}>
                  <T v="small" color={C.ink} style={{ fontFamily: F.semibold }}>{c.source_name}</T>
                  <T v="caption" color={C.muted} numberOfLines={1}>{c.url.replace(/^https?:\/\//, '')}</T>
                </View>
                <Icon name="link" size={16} color={C.faint} />
              </Pressable>
            ))}
          </Card>
        </>
      ) : null}

      <Row gap={8} center={false} style={{ marginTop: 22, paddingHorizontal: 4 }}>
        <Icon name="info" size={16} color={C.faint} />
        <T v="caption" color={C.muted} style={{ flex: 1 }}>{s!.disclaimer}</T>
      </Row>
    </>
  );

  return (
    <Screen header={header} bottomPad={60}>
      <Cols style={{ marginTop: -26 }} ratio={1.35} left={main} right={side} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  iconBtn: { width: 42, height: 42, borderRadius: 21, backgroundColor: 'rgba(255,255,255,0.15)', alignItems: 'center', justifyContent: 'center' },
  iconBtnWide: { width: 'auto', flexDirection: 'row', gap: 8, paddingHorizontal: 16 },
  checkCircle: { width: 24, height: 24, borderRadius: 12, backgroundColor: C.okBg, alignItems: 'center', justifyContent: 'center', marginTop: 1 },
  qNum: { width: 24, height: 24, borderRadius: 12, backgroundColor: '#EEEBFF', alignItems: 'center', justifyContent: 'center', marginTop: 1 },
  prepCta: { marginTop: 18, flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: R.md + 2, backgroundColor: C.primary },
  sourceRow: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10, borderRadius: R.sm },
  srcNum: { width: 26, height: 26, borderRadius: 8, backgroundColor: '#EEEBFF', alignItems: 'center', justifyContent: 'center' },
});
