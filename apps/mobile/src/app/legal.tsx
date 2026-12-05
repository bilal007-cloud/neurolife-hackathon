import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { Icon, IconName } from '@/components/Icon';
import { Card, HeroGradient, IconBubble, Row, Screen, T } from '@/components/ui';
import { TKey, useT } from '@/lib/i18n';
import { C, R } from '@/lib/theme';

const POINTS: { icon: IconName; key: TKey }[] = [
  { icon: 'info', key: 'legal1' },
  { icon: 'check', key: 'legal2' },
  { icon: 'lock', key: 'legal3' },
  { icon: 'shield', key: 'legal4' },
  { icon: 'download', key: 'legal5' },
  { icon: 'alert', key: 'legal6' },
];

export default function Legal() {
  const { t } = useT();
  return (
    <Screen narrow bottomPad={60} header={
      <HeroGradient compact narrow>
        <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} style={styles.iconBtn} accessibilityLabel={t('back')}>
          <Icon name="chevronLeft" size={22} color="#fff" />
        </Pressable>
        <T v="h1" color={C.white} style={{ marginTop: 16 }}>{t('legalTitle')}</T>
        <T v="small" color="rgba(255,255,255,0.8)" style={{ marginTop: 4 }}>{t('wellness')}</T>
      </HeroGradient>
    }>
      <Card style={{ marginTop: -26 }}>
        <View style={{ gap: 16 }}>
          {POINTS.map((p) => (
            <Row key={p.key} gap={12} center={false}>
              <IconBubble name={p.icon} size={38} />
              <T v="body" color={C.ink2} style={{ flex: 1 }}>{t(p.key)}</T>
            </Row>
          ))}
        </View>
      </Card>
      <View style={styles.note}>
        <T v="caption" color={C.warnInk}>{t('legalNote')}</T>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  iconBtn: { width: 42, height: 42, borderRadius: 21, backgroundColor: 'rgba(255,255,255,0.15)', alignItems: 'center', justifyContent: 'center' },
  note: { marginTop: 14, padding: 14, borderRadius: R.md, backgroundColor: C.warnBg },
});
