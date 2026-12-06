import { LinearGradient } from 'expo-linear-gradient';
import { router, usePathname } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { HACKATHON, KEEPSAKE_URL, openKeepsake, SHOW_UPLOAD } from '@/lib/hackathon';
import { useT } from '@/lib/i18n';
import { SIDEBAR_W } from '@/lib/layout';
import { MODULES } from '@/lib/phases';
import { useSession } from '@/lib/store';
import { C, F, R } from '@/lib/theme';
import { Icon, IconName } from './Icon';
import { BrainMark, LangSwitch, Row, T } from './ui';

type Nav = { href: string; icon: IconName; label: string; match: (p: string) => boolean };
/** Desktop navigation. Phones use the floating tab bar instead. */
export function Sidebar() {
  const { t, rtl } = useT();
  const path = usePathname();
  const name = useSession((s) => s.name);
  const email = useSession((s) => s.email);
  const isDemo = useSession((s) => s.isDemo);
  const insets = useSafeAreaInsets();
  const top: Nav[] = HACKATHON ? [
    { href: '/brain', icon: 'brain', label: '3D Brain Map', match: (p) => p.startsWith('/brain') },
    { href: KEEPSAKE_URL, icon: 'cube', label: 'Hi3D keepsake', match: () => false },
    ...(SHOW_UPLOAD ? [{ href: '/reports', icon: 'flask', label: 'Upload lab report', match: (p: string) => p.startsWith('/report') || p.startsWith('/prep') } as Nav] : []),
  ] : [
    { href: '/', icon: 'home', label: t('tabHome'), match: (p) => p === '/' },
    { href: '/brain', icon: 'brain', label: '3D Brain Map', match: (p) => p.startsWith('/brain') },
    { href: '/reports', icon: 'flask', label: 'ReportLens', match: (p) => p.startsWith('/report') || p.startsWith('/prep') },
    { href: '/trends', icon: 'chart', label: t('tabTrends'), match: (p) => p.startsWith('/trends') },
    { href: '/ask', icon: 'search', label: t('navAsk'), match: (p) => p.startsWith('/ask') },
  ];
  const modules: Nav[] = HACKATHON ? [] : MODULES.filter((m) => m.key !== 'reports').map((m) => ({ href: m.route, icon: m.icon, label: m.name, match: (p: string) => p.startsWith(m.route) }));
  const bottom: Nav[] = HACKATHON ? [] : [{ href: '/settings', icon: 'settings', label: t('tabSettings'), match: (p) => p.startsWith('/settings') || p.startsWith('/legal') }];
  const go = (href: string) => (href === KEEPSAKE_URL ? openKeepsake() : router.navigate(href as never));
  const item = (n: Nav) => {
    const active = n.match(path);
    return (
      <Pressable key={n.href} onPress={() => go(n.href)} accessibilityRole="link" testID={`nav-${n.href}`}
        style={(state) => [styles.item, { flexDirection: rtl ? 'row-reverse' : 'row' },
          active ? styles.itemActive : (state as { hovered?: boolean }).hovered ? { backgroundColor: C.surfaceAlt } : null]}>
        <Icon name={n.icon} size={18} color={active ? C.primary : C.muted} strokeWidth={active ? 2.2 : 1.9} />
        <T v="bodyStrong" color={active ? C.primaryDeep : C.ink2} style={{ fontSize: 14 }}>{n.label}</T>
      </Pressable>
    );
  };
  return (
    <View style={[styles.wrap, { paddingTop: insets.top + 22, paddingBottom: insets.bottom + 18 }, rtl ? { borderLeftWidth: 1 } : { borderRightWidth: 1 }]}>
      <Pressable onPress={() => router.navigate((HACKATHON ? '/brain' : '/') as never)}>
        <Row gap={10} style={{ paddingHorizontal: 6 }}>
          <LinearGradient colors={['#3B2BC4', '#8B47E8']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.logo}>
            <BrainMark size={28} />
          </LinearGradient>
          <View>
            <T v="h3" style={{ fontFamily: F.bold }}>NeuroLife</T>
            <T v="caption" color={C.muted}>Brain health companion</T>
          </View>
        </Row>
      </Pressable>

      <ScrollView style={{ flex: 1, marginTop: 18 }} showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 2, paddingBottom: 10 }}>
        {top.map(item)}
        {modules.length ? <T v="label" color={C.faint} style={{ marginTop: 14, marginBottom: 4, paddingHorizontal: 12, fontSize: 10.5 }}>{t('navModules')}</T> : null}
        {modules.map(item)}
        <View style={{ height: 8 }} />
        {bottom.map(item)}
      </ScrollView>
      <LangSwitch />
      <Pressable onPress={HACKATHON ? undefined : () => router.navigate('/settings')} style={styles.user}>
        <Row gap={10}>
          <View style={styles.avatar}><T v="bodyStrong" color={C.primaryDeep} align="center">{(name || 'N').slice(0, 1).toUpperCase()}</T></View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <T v="bodyStrong" numberOfLines={1} style={{ fontSize: 14 }}>{name || t('appName')}</T>
            <T v="caption" color={C.muted} numberOfLines={1}>{isDemo ? t('demoBadge') : email ?? t('guestLabel')}</T>
          </View>
        </Row>
      </Pressable>
      <T v="caption" color={C.faint} style={{ marginTop: 12, fontSize: 11, lineHeight: 15 }}>{t('wellness')}</T>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { width: SIDEBAR_W, backgroundColor: C.surface, borderColor: C.line, paddingHorizontal: 16, paddingTop: 22, paddingBottom: 18 },
  logo: { width: 42, height: 42, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  item: { alignItems: 'center', gap: 11, height: 36, paddingHorizontal: 12, borderRadius: R.sm },
  itemActive: { backgroundColor: '#EFEDFF' },
  user: { marginTop: 14, padding: 10, borderRadius: R.md, backgroundColor: C.surfaceAlt, borderWidth: 1, borderColor: C.line },
  avatar: { width: 36, height: 36, borderRadius: 18, backgroundColor: '#E4E0FF', alignItems: 'center', justifyContent: 'center' },
});
