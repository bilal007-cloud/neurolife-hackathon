import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon, IconName } from '@/components/Icon';
import { BrainMark, Button, LangSwitch, Row, T } from '@/components/ui';
import { api } from '@/lib/api';
import { HACKATHON } from '@/lib/hackathon';
import { TKey, useT } from '@/lib/i18n';
import { useWide } from '@/lib/layout';
import { useSession } from '@/lib/store';
import { C, F, GRADIENT, R } from '@/lib/theme';

/** Hackathon mode: the welcome screen talks only about the 3D Brain Map. [English, Malay, Urdu] */
const HACK_FEATURES: { icon: IconName; t: [string, string, string]; b: [string, string, string] }[] = [
  { icon: 'brain', t: ['A living 3D map of your brain', 'Peta 3D otak anda yang hidup', 'آپ کے دماغ کا زندہ تھری ڈی نقشہ'],
    b: ['Every check-in lights up the part of the brain it exercises.', 'Setiap semakan menyalakan bahagian otak yang dilatihnya.', 'ہر جانچ دماغ کے اس حصے کو روشن کرتی ہے جس کی وہ مشق کرواتی ہے۔'] },
  { icon: 'sparkle', t: ['Over time and Future you', 'Dari masa ke masa dan Anda pada masa depan', 'وقت کے ساتھ اور مستقبل کے آپ'],
    b: ['Replay two months of change, then see what better habits could do.', 'Main semula dua bulan perubahan, kemudian lihat kesan tabiat yang lebih baik.', 'دو مہینوں کی تبدیلی دوبارہ دیکھیں، پھر بہتر عادتوں کا اثر دیکھیں۔'] },
  { icon: 'cube', t: ['A keepsake you can print', 'Cenderamata yang boleh dicetak', 'ایک یادگار جو پرنٹ ہو سکے'],
    b: ['Export a 3D model, made print-ready with Hi3D.', 'Eksport model 3D, sedia untuk dicetak dengan Hi3D.', 'تھری ڈی ماڈل برآمد کریں، Hi3D کے ساتھ پرنٹ کے لیے تیار۔'] },
];
const pick = (lang: string, v: [string, string, string]) => (lang === 'ms' ? v[1] : lang === 'ur' ? v[2] : v[0]);

const FEATURES: { icon: IconName; t: TKey; b: TKey }[] = [
  { icon: 'sparkle', t: 'f1t', b: 'f1b' },
  { icon: 'brain', t: 'f2t', b: 'f2b' },
  { icon: 'lock', t: 'f3t', b: 'f3b' },
];

export default function Welcome() {
  const insets = useSafeAreaInsets();
  const { t, lang, rtl } = useT();
  const wide = useWide();
  const set = useSession((s) => s.set);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const demo = async () => {
    setBusy(true); setError(null);
    try {
      const res = await api.seedDemo(lang);
      set({ token: res.token, name: 'Aishah', isDemo: true, email: null, personas: res.personas ?? [] });
    } catch (e) {
      setError((e as Error).message);
    } finally { setBusy(false); }
  };

  const hero = (
    <View style={{ flex: wide ? 1.15 : undefined, minWidth: 0 }}>
      <View style={{ marginTop: wide ? 0 : 40, alignItems: rtl ? 'flex-end' : 'flex-start' }}>
        <View style={styles.badge}>
          <Icon name="brain" size={14} color="#A5F3FC" />
          <T v="caption" color="#E0F2FE" style={{ fontFamily: F.semibold }}>{HACKATHON ? 'Hackathon demo · 3D Brain Map' : 'Prototype · 10 modules'}</T>
        </View>
        <T v="display" color={C.white} style={{ marginTop: 18, fontSize: wide ? 52 : 38, lineHeight: wide ? 60 : 45, maxWidth: 560 }}>{t('tagline')}</T>
      </View>
      <View style={{ marginTop: 30, gap: 12, maxWidth: 560 }}>
        {HACKATHON ? HACK_FEATURES.map((f) => (
          <Row key={f.t[0]} gap={14} style={styles.feature}>
            <View style={styles.featureIcon}><Icon name={f.icon} size={22} color="#fff" /></View>
            <View style={{ flex: 1 }}>
              <T v="bodyStrong" color={C.white}>{pick(lang, f.t)}</T>
              <T v="small" color="rgba(255,255,255,0.78)">{pick(lang, f.b)}</T>
            </View>
          </Row>
        )) : FEATURES.map((f) => (
          <Row key={f.t} gap={14} style={styles.feature}>
            <View style={styles.featureIcon}><Icon name={f.icon} size={22} color="#fff" /></View>
            <View style={{ flex: 1 }}>
              <T v="bodyStrong" color={C.white}>{t(f.t)}</T>
              <T v="small" color="rgba(255,255,255,0.78)">{t(f.b)}</T>
            </View>
          </Row>
        ))}
      </View>
    </View>
  );

  const hackPanel = (
    <View style={[styles.panel, wide ? { flex: 1, maxWidth: 440, marginTop: 0 } : null]}>
      <T v="h2" align={wide ? undefined : 'center'}>{pick(lang, ['Meet Aishah, 68', 'Kenali Aishah, 68', 'عائشہ سے ملیں، عمر 68'])}</T>
      <T v="small" color={C.muted} align={wide ? undefined : 'center'} style={{ marginTop: 4 }}>
        {pick(lang, ['A synthetic demo user with two months of check-ins. No sign-up needed.', 'Pengguna demo sintetik dengan dua bulan semakan. Tiada pendaftaran diperlukan.', 'دو مہینوں کی جانچوں والا ایک فرضی ڈیمو صارف۔ سائن اپ کی ضرورت نہیں۔'])}
      </T>
      <Button title={pick(lang, ['Explore the 3D Brain Map', 'Teroka Peta Otak 3D', 'تھری ڈی دماغی نقشہ دیکھیں'])} icon="arrowRight" style={{ marginTop: 18 }} onPress={demo} loading={busy} />
      {error ? <T v="small" color={C.critInk} align="center" style={{ marginTop: 8 }}>{error}</T> : null}
      <Pressable onPress={() => router.push('/legal')} style={{ marginTop: 12 }}>
        <Row gap={6} style={{ justifyContent: 'center' }}>
          <Icon name="shield" size={14} color={C.muted} />
          <T v="caption" color={C.muted} align="center">{t('wellness')} · <T v="caption" color={C.primary}>{t('legalTitle')}</T></T>
        </Row>
      </Pressable>
    </View>
  );

  const fullPanel = (
    <View style={[styles.panel, wide ? { flex: 1, maxWidth: 440, marginTop: 0 } : null]}>
      <T v="h2" align={wide ? undefined : 'center'}>{t('authRegisterTitle')}</T>
      <T v="small" color={C.muted} align={wide ? undefined : 'center'} style={{ marginTop: 4 }}>{t('authRegisterSub')}</T>
      <Button title={t('createAccount')} icon="arrowRight" style={{ marginTop: 18 }}
        onPress={() => router.push({ pathname: '/auth', params: { mode: 'register' } })} />
      <Button title={t('signIn')} kind="secondary" icon="user" style={{ marginTop: 10 }}
        onPress={() => router.push({ pathname: '/auth', params: { mode: 'login' } })} />
      <View style={styles.or}><View style={styles.orLine} /></View>
      <Button title={t('tryDemo')} kind="ghost" icon="sparkle" size="md" onPress={demo} loading={busy} />
      <Button title={t('continueGuest')} kind="ghost" size="md"
        onPress={() => router.push({ pathname: '/auth', params: { mode: 'guest' } })} />
      {error ? <T v="small" color={C.critInk} align="center" style={{ marginTop: 8 }}>{error}</T> : null}
      <Pressable onPress={() => router.push('/legal')} style={{ marginTop: 12 }}>
        <Row gap={6} style={{ justifyContent: 'center' }}>
          <Icon name="shield" size={14} color={C.muted} />
          <T v="caption" color={C.muted} align="center">{t('wellness')} · <T v="caption" color={C.primary}>{t('legalTitle')}</T></T>
        </Row>
      </Pressable>
    </View>
  );
  const panel = HACKATHON ? hackPanel : fullPanel;

  return (
    <LinearGradient colors={GRADIENT} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ flex: 1 }}>
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        <View style={[styles.orb, { width: 420, height: 420, top: -160, right: -160 }]} />
        <View style={[styles.orb, { width: 300, height: 300, bottom: 80, left: -170, backgroundColor: 'rgba(94,234,212,0.12)' }]} />
      </View>
      <ScrollView contentContainerStyle={{ flexGrow: 1, paddingTop: insets.top + 18, paddingBottom: insets.bottom + 28 }} keyboardShouldPersistTaps="handled">
        <View style={[styles.wrap, wide ? { maxWidth: 1120, paddingHorizontal: 40, flex: 1 } : null]}>
          <Row style={{ justifyContent: 'space-between' }}>
            <Row gap={10}>
              <View style={styles.logoBox}><BrainMark size={34} /></View>
              <T v="h3" color={C.white} style={{ fontFamily: F.bold }}>NeuroLife</T>
            </Row>
            <LangSwitch dark />
          </Row>
          {wide ? (
            <View style={{ flex: 1, flexDirection: rtl ? 'row-reverse' : 'row', alignItems: 'center', gap: 56, paddingVertical: 40 }}>
              {hero}{panel}
            </View>
          ) : (<>{hero}{panel}</>)}
        </View>
      </ScrollView>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  wrap: { width: '100%', maxWidth: 520, alignSelf: 'center', paddingHorizontal: 20 },
  orb: { position: 'absolute', borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.07)' },
  logoBox: { width: 46, height: 46, borderRadius: 15, backgroundColor: 'rgba(255,255,255,0.14)', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)' },
  badge: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 6, borderRadius: R.pill, backgroundColor: 'rgba(255,255,255,0.12)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.18)' },
  feature: { padding: 14, borderRadius: R.md + 2, backgroundColor: 'rgba(255,255,255,0.09)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.13)' },
  featureIcon: { width: 44, height: 44, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.16)', alignItems: 'center', justifyContent: 'center' },
  panel: { marginTop: 26, backgroundColor: C.white, borderRadius: R.xl, padding: 22 },
  or: { marginVertical: 14, alignItems: 'center' },
  orLine: { height: 1, alignSelf: 'stretch', backgroundColor: C.line },
});
