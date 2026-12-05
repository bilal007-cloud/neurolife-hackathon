import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { ActivityIndicator, Platform, Pressable, RefreshControl, StyleSheet, View } from 'react-native';

import { Ring } from '@/components/charts';
import { DropZone } from '@/components/DropZone';
import { FACTOR_ICON, FACTOR_TINT } from '@/components/factors';
import { Icon, IconName } from '@/components/Icon';
import { Card, Cols, HeroGradient, IconBubble, LangSwitch, Pill, Row, Screen, SectionTitle, T } from '@/components/ui';
import { api } from '@/lib/api';
import { fmtDate, greetingKey } from '@/lib/format';
import { TKey, useT } from '@/lib/i18n';
import { useWide } from '@/lib/layout';
import { useSession } from '@/lib/store';
import { C, F, R } from '@/lib/theme';
import type { ReportCard } from '@/lib/types';
import { Source, useUpload } from '@/lib/upload';

export default function Reports() {
  const { t, lang } = useT();
  const wide = useWide();
  const name = useSession((s) => s.name);
  const isDemo = useSession((s) => s.isDemo);
  const { upload, uploading } = useUpload();

  const reports = useQuery({
    queryKey: ['reports'],
    queryFn: api.reports,
    refetchInterval: (q) => (q.state.data?.some((r) => r.status === 'processing') ? 1500 : false),
  });
  const usage = useQuery({ queryKey: ['usage'], queryFn: api.usage });
  const list = reports.data ?? [];
  const latestReady = list.find((r) => r.status === 'ready');
  const latest = useQuery({
    queryKey: ['report', latestReady?.id, lang],
    queryFn: () => api.report(latestReady!.id, lang),
    enabled: !!latestReady,
  });

  const toReview = latestReady?.flagged_count ?? 0;
  const factors = latest.data?.summary?.factors ?? [];
  const okCount = factors.filter((f) => f.status === 'ok').length;
  const okRatio = factors.length ? okCount / factors.length : 0;

  const sources: { key: Source; icon: IconName; label: TKey }[] = [
    { key: 'file', icon: 'file', label: 'pickFile' },
    { key: 'library', icon: 'image', label: 'pickPhoto' },
    ...(Platform.OS === 'web' ? [] : [{ key: 'camera' as Source, icon: 'camera' as IconName, label: 'takePhoto' as TKey }]),
  ];

  const ring = (
    <Ring ratio={okRatio} size={wide ? 92 : 78}>
      <T v="h3" color={C.white} align="center" style={{ fontFamily: F.black, fontSize: wide ? 21 : 18 }}>
        {latestReady ? `${okCount}/${factors.length}` : '—'}
      </T>
      <T v="caption" color="rgba(255,255,255,0.75)" align="center" style={{ fontSize: 10, lineHeight: 12 }}>{t('inRange')}</T>
    </Ring>
  );
  const stats: [string, string][] = [
    [t('statReports'), String(list.filter((r) => r.status === 'ready').length)],
    [t('statAttention'), String(toReview)],
    [t('statLast'), latestReady ? fmtDate(latestReady.collected_on ?? latestReady.created_at, lang) : '—'],
  ];

  const header = (
    <HeroGradient>
      <Row style={{ justifyContent: 'space-between' }}>
        <Row gap={12}>
          <View style={styles.avatar}><Icon name="flask" size={22} color={C.white} /></View>
          <View>
            <T v="small" color="rgba(255,255,255,0.75)">{isDemo ? t('demoBadge') : name || t('appName')}</T>
            <T v={wide ? 'h1' : 'h2'} color={C.white}>ReportLens</T>
          </View>
        </Row>
        {wide ? null : (
          <Pressable onPress={() => router.push('/trends')} accessibilityRole="link"
            style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, height: 38, borderRadius: 19, backgroundColor: 'rgba(255,255,255,0.16)' }}>
            <Icon name="chart" size={16} color={C.white} />
            <T v="caption" color={C.white} style={{ fontFamily: F.semibold }}>{t('tabTrends')}</T>
          </Pressable>
        )}
      </Row>
      {wide ? (
        <Row gap={16} style={{ marginTop: 26, marginBottom: 6 }}>
          {ring}
          {stats.map(([label, value]) => (
            <View key={label} style={styles.statTile}>
              <T v="caption" color="rgba(255,255,255,0.78)">{label}</T>
              <T v="h2" color={C.white} style={{ marginTop: 4 }}>{value}</T>
            </View>
          ))}
        </Row>
      ) : (
        <Row gap={14} style={{ marginTop: 22 }}>
          {ring}
          <View style={{ flex: 1, gap: 8 }}>
            {stats.map(([label, value]) => <Stat key={label} label={label} value={value} />)}
          </View>
        </Row>
      )}
    </HeroGradient>
  );

  const uploadCard = (
    <Card pad={20}>
      <Row gap={14}>
        <IconBubble name="upload" />
        <View style={{ flex: 1 }}>
          <T v="h3">{t('uploadTitle')}</T>
          <T v="small" color={C.muted}>{t('uploadBody')}</T>
        </View>
      </Row>
      {Platform.OS === 'web' && wide ? (
        <DropZone busy={uploading} onFile={(f) => upload(f)} onBrowse={() => upload('file')} />
      ) : uploading ? (
        <Row gap={10} style={[styles.uploading]}>
          <ActivityIndicator color={C.primary} />
          <T v="bodyStrong" color={C.primaryDeep}>{t('uploading')}</T>
        </Row>
      ) : (
        <Row gap={10} style={{ marginTop: 16 }}>
          {sources.map((s) => (
            <Pressable key={s.key} onPress={() => upload(s.key)} style={({ pressed }) => [styles.source, pressed && { backgroundColor: '#E9E6FF' }]}>
              <Icon name={s.icon} size={22} color={C.primary} />
              <T v="caption" color={C.ink2} align="center" style={{ fontFamily: F.semibold }}>{t(s.label)}</T>
            </Pressable>
          ))}
        </Row>
      )}
      {usage.data?.limit != null ? (
        <Row gap={6} style={{ marginTop: 12 }}>
          <Icon name="info" size={14} color={usage.data.remaining === 0 ? C.warnInk : C.muted} />
          <T v="caption" color={usage.data.remaining === 0 ? C.warnInk : C.muted}>
            {t('usageLeft', { n: usage.data.remaining ?? 0, limit: usage.data.limit })}
          </T>
        </Row>
      ) : null}
    </Card>
  );

  const factorCells = factors.map((f) => {
    const tint = FACTOR_TINT[f.factor] ?? { fg: C.primary, bg: '#EEEBFF' };
    const att = f.status === 'attention';
    const inner = (
      <Row gap={10}>
        <IconBubble name={FACTOR_ICON[f.factor] ?? 'sparkle'} color={tint.fg} bg={tint.bg} size={36} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <T v="bodyStrong" numberOfLines={1} style={{ fontSize: 14 }}>{f.label}</T>
          <T v="caption" color={att ? C.warnInk : C.okInk} numberOfLines={1}>{att ? t('statAttention') : t('allClear')}</T>
        </View>
        <View style={[styles.dot, { backgroundColor: att ? C.warn : C.ok }]} />
      </Row>
    );
    return (
      <Pressable key={f.factor} style={wide ? styles.factorRow : styles.factorCell}
        onPress={() => latestReady && router.push({ pathname: '/report/[id]', params: { id: latestReady.id } })}>
        {wide ? inner : <Card pad={12}>{inner}</Card>}
      </Pressable>
    );
  });

  const snapshot = factors.length ? (
    wide ? (
      <Card pad={18}>
        <Row gap={8}><Icon name="brain" size={18} color={C.primary} /><T v="h3">{t('snapshot')}</T></Row>
        <T v="caption" color={C.muted} style={{ marginTop: 2, marginBottom: 6 }}>{t('snapshotSub')}</T>
        {factorCells}
      </Card>
    ) : (
      <>
        <SectionTitle icon="brain" right={<T v="caption" color={C.muted}>{t('snapshotSub')}</T>}>{t('snapshot')}</SectionTitle>
        <View style={styles.grid}>{factorCells}</View>
      </>
    )
  ) : wide ? (
    <Card pad={18}>
      <View style={{ gap: 16 }}>
        {([['sparkle', 'f1t', 'f1b'], ['brain', 'f2t', 'f2b'], ['lock', 'f3t', 'f3b']] as [IconName, TKey, TKey][]).map(([icon, a, b]) => (
          <Row key={a} gap={12} center={false}>
            <IconBubble name={icon} size={40} />
            <View style={{ flex: 1 }}>
              <T v="bodyStrong">{t(a)}</T>
              <T v="small" color={C.muted}>{t(b)}</T>
            </View>
          </Row>
        ))}
      </View>
    </Card>
  ) : null;

  const reportsBlock = (
    <>
      <SectionTitle icon="clipboard">{t('yourReports')}</SectionTitle>
      {reports.isLoading ? <ActivityIndicator color={C.primary} style={{ marginTop: 20 }} /> : null}
      {reports.isError ? (
        <Card><T v="small" color={C.critInk}>{(reports.error as Error).message}</T></Card>
      ) : null}
      {!reports.isLoading && list.length === 0 && !reports.isError ? (
        <Card style={{ alignItems: 'center', paddingVertical: 34 }}>
          <IconBubble name="file" size={64} />
          <T v="h3" align="center" style={{ marginTop: 14 }}>{t('emptyTitle')}</T>
          <T v="small" color={C.muted} align="center" style={{ marginTop: 6, maxWidth: 300 }}>{t('emptyBody')}</T>
        </Card>
      ) : null}
      <View style={{ gap: 12 }}>
        {list.map((r) => <ReportRow key={r.id} r={r} />)}
      </View>
    </>
  );

  return (
    <Screen header={header}
      refresh={<RefreshControl refreshing={reports.isRefetching} onRefresh={() => { reports.refetch(); }} tintColor={C.primary} />}>
      {wide ? (
        <Cols style={{ marginTop: -26 }} ratio={1.45} left={<>{uploadCard}{reportsBlock}</>} right={snapshot} />
      ) : (
        <>
          <View style={{ marginTop: -26 }}>{uploadCard}</View>
          {snapshot}
          {reportsBlock}
        </>
      )}
    </Screen>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <Row style={{ justifyContent: 'space-between', backgroundColor: 'rgba(255,255,255,0.1)', borderRadius: 12, paddingHorizontal: 12, paddingVertical: 7 }}>
      <T v="caption" color="rgba(255,255,255,0.78)">{label}</T>
      <T v="bodyStrong" color={C.white}>{value}</T>
    </Row>
  );
}

function ReportRow({ r }: { r: ReportCard }) {
  const { t, lang } = useT();
  const date = r.collected_on ?? r.created_at;
  const d = new Date(date.length === 10 ? date + 'T00:00:00' : date);
  const pill = r.status === 'processing'
    ? <Pill label={t('processing')} fg={C.reviewInk} bg={C.reviewBg} dot={C.review} />
    : r.status === 'failed'
      ? <Pill label={t('failed')} fg={C.critInk} bg={C.critBg} icon="x" />
      : r.has_critical
        ? <Pill label={t('critical')} fg={C.critInk} bg={C.critBg} icon="alert" />
        : r.flagged_count > 0
          ? <Pill label={t('attentionN', { n: r.flagged_count })} fg={C.warnInk} bg={C.warnBg} dot={C.warn} />
          : <Pill label={t('allClear')} fg={C.okInk} bg={C.okBg} icon="check" />;
  return (
    <Card onPress={() => router.push({ pathname: '/report/[id]', params: { id: r.id } })} pad={16}>
      <Row gap={14}>
        <View style={styles.dateTile}>
          <T v="h2" color={C.primaryDeep} align="center" style={{ lineHeight: 24 }}>{String(d.getDate())}</T>
          <T v="caption" color={C.primary} align="center">{fmtDate(date, lang, 'short')}</T>
        </View>
        <View style={{ flex: 1, gap: 6 }}>
          <T v="bodyStrong" numberOfLines={1}>{r.lab_name ?? r.filename}</T>
          <Row gap={8} style={{ flexWrap: 'wrap' }}>
            {pill}
            {r.status === 'ready' ? <T v="caption" color={C.muted}>{t('testsN', { n: r.value_count })}</T> : null}
          </Row>
        </View>
        <Icon name="chevronRight" size={20} color={C.faint} />
      </Row>
    </Card>
  );
}

const styles = StyleSheet.create({
  avatar: { width: 46, height: 46, borderRadius: 23, backgroundColor: 'rgba(255,255,255,0.18)', alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.35)' },
  statTile: { flex: 1, backgroundColor: 'rgba(255,255,255,0.1)', borderRadius: 16, paddingHorizontal: 16, paddingVertical: 12, borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)' },
  source: { flex: 1, height: 82, borderRadius: R.md, backgroundColor: '#F3F1FF', alignItems: 'center', justifyContent: 'center', gap: 7, borderWidth: 1, borderColor: '#E4E0FF' },
  uploading: { marginTop: 16, height: 82, borderRadius: R.md, backgroundColor: '#F3F1FF', justifyContent: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -6 },
  factorCell: { width: '50%', padding: 5 },
  factorRow: { paddingVertical: 9, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line },
  dot: { width: 10, height: 10, borderRadius: 5 },
  dateTile: { width: 58, height: 62, borderRadius: 16, backgroundColor: '#F1EFFF', alignItems: 'center', justifyContent: 'center' },
});
