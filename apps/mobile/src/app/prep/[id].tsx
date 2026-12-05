import { useQuery } from '@tanstack/react-query';
import * as Print from 'expo-print';
import { router, useLocalSearchParams } from 'expo-router';
import * as Sharing from 'expo-sharing';
import { useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { Button, Card, HeroGradient, LangSwitch, Loading, Pill, Row, Screen, SectionTitle, T } from '@/components/ui';
import { api } from '@/lib/api';
import { notify } from '@/lib/confirm';
import { fmtDate, fmtNum, ltr, rangeText } from '@/lib/format';
import { TKey, useT } from '@/lib/i18n';
import { C, F, R, statusTone } from '@/lib/theme';

export default function PrepSheet() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, lang } = useT();
  const [checked, setChecked] = useState<Record<string, boolean>>({});
  const [busy, setBusy] = useState(false);
  const q = useQuery({ queryKey: ['report', id, lang], queryFn: () => api.report(id!, lang), enabled: !!id });
  const r = q.data;
  const s = r?.summary;
  const flagged = (r?.values ?? []).filter((v) => v.severity >= 1 || v.needs_review);
  const toggle = (k: string) => setChecked((c) => ({ ...c, [k]: !c[k] }));

  const exportPdf = async () => {
    setBusy(true);
    try {
      if (Platform.OS === 'web') {
        window.open(api.prepSheetUrl(id!, lang), '_blank');
        return;
      }
      const html = await api.prepSheetHtml(id!, lang);
      const { uri } = await Print.printToFileAsync({ html });
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(uri, { mimeType: 'application/pdf', dialogTitle: t('prepTitle'), UTI: 'com.adobe.pdf' });
      } else {
        await Print.printAsync({ uri });
      }
    } catch (e) {
      notify((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen narrow bottomPad={60} header={
      <HeroGradient compact narrow>
        <Row style={{ justifyContent: 'space-between' }}>
          <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} style={styles.iconBtn}><Icon name="chevronLeft" size={22} color="#fff" /></Pressable>
          <LangSwitch dark />
        </Row>
        <T v="h1" color={C.white} style={{ marginTop: 18 }}>{t('prepTitle')}</T>
        <T v="small" color="rgba(255,255,255,0.8)" style={{ marginTop: 4 }}>
          {t('prepIntro')}{r ? ` · ${fmtDate(r.collected_on ?? r.created_at, lang)}` : ''}
        </T>
      </HeroGradient>
    }>
      {!s ? <Loading /> : (
        <>
          <Card style={{ marginTop: -26 }}>
            <Button title={t('exportPdf')} icon={Platform.OS === 'web' ? 'printer' : 'share'} onPress={exportPdf} loading={busy} />
          </Card>

          {s.urgent ? (
            <View style={styles.urgent}>
              <Icon name="alert" size={20} color={C.critInk} />
              <T v="small" color={C.critInk} style={{ flex: 1, fontFamily: F.semibold }}>{s.urgent.text}</T>
            </View>
          ) : null}

          <SectionTitle icon="flask">{t('toDiscuss')}</SectionTitle>
          <Card pad={6}>
            {flagged.map((v, i) => {
              const tone = statusTone(v.status, v.severity);
              const tr = s.trends.find((x) => x.analyte_key === v.analyte_key);
              return (
                <View key={v.analyte_key} style={[styles.row, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line }]}>
                  <View style={{ flex: 1 }}>
                    <T v="bodyStrong">{v.name}</T>
                    <T v="caption" color={C.muted}>{t('range')} {rangeText(v.ref_low, v.ref_high)}{tr ? `  ·  ${ltr(`${fmtNum(tr.previous)} → ${fmtNum(tr.current)}`)}` : ''}</T>
                  </View>
                  <View style={{ alignItems: 'flex-end', gap: 4 }}>
                    <T v="bodyStrong">{fmtNum(v.needs_review ? v.value_as_reported : v.value)} <T v="caption" color={C.muted}>{v.needs_review ? v.unit_as_reported : v.unit}</T></T>
                    <Pill label={t(`status_${v.status}` as TKey)} fg={tone.fg} bg={tone.bg} dot={tone.dot} />
                  </View>
                </View>
              );
            })}
          </Card>

          <SectionTitle icon="message">{t('questions')}</SectionTitle>
          <Card pad={8}>
            {s.questions.map((qq, i) => <Check key={`q${i}`} label={qq.text} on={!!checked[`q${i}`]} onPress={() => toggle(`q${i}`)} />)}
          </Card>

          <SectionTitle icon="clipboard">{t('bring')}</SectionTitle>
          <Card pad={8}>
            {(['bring1', 'bring2', 'bring3', 'bring4'] as TKey[]).map((k) => (
              <Check key={k} label={t(k)} on={!!checked[k]} onPress={() => toggle(k)} />
            ))}
          </Card>

          <T v="caption" color={C.muted} style={{ marginTop: 20 }}>{s.disclaimer}</T>
        </>
      )}
    </Screen>
  );
}

function Check({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={styles.check}>
      <Row gap={12} center={false}>
        <View style={[styles.box, on && { backgroundColor: C.primary, borderColor: C.primary }]}>
          {on ? <Icon name="check" size={14} color="#fff" strokeWidth={3} /> : null}
        </View>
        <T v="body" color={on ? C.muted : C.ink2} style={[{ flex: 1 }, on && { textDecorationLine: 'line-through' }]}>{label}</T>
      </Row>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  iconBtn: { width: 42, height: 42, borderRadius: 21, backgroundColor: 'rgba(255,255,255,0.15)', alignItems: 'center', justifyContent: 'center' },
  urgent: { marginTop: 14, flexDirection: 'row', gap: 10, alignItems: 'center', padding: 14, borderRadius: R.md, backgroundColor: C.critBg },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12 },
  check: { padding: 10, borderRadius: R.sm },
  box: { width: 22, height: 22, borderRadius: 7, borderWidth: 1.8, borderColor: C.faint, alignItems: 'center', justifyContent: 'center', marginTop: 1 },
});
