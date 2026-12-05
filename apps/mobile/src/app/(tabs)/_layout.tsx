import { Tabs, type BottomTabBarProps } from 'expo-router/js-tabs';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon, IconName } from '@/components/Icon';
import { T } from '@/components/ui';
import { TKey, useT } from '@/lib/i18n';
import { useWide } from '@/lib/layout';
import { C, F, R, shadowLg } from '@/lib/theme';

const TABS: Record<string, { icon: IconName; label: TKey }> = {
  index: { icon: 'home', label: 'tabHome' },
  reports: { icon: 'flask', label: 'tabReports' },
  mind: { icon: 'brain', label: 'tabMind' },
  settings: { icon: 'settings', label: 'tabSettings' },
};

function FloatingTabBar({ state, navigateToTab }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const { t } = useT();
  const wide = useWide();
  if (wide) return null;   // desktop uses the sidebar
  return (
    <View pointerEvents="box-none" style={[styles.wrap, { paddingBottom: Math.max(insets.bottom, 12) }]}>
      <View style={[styles.bar, shadowLg]}>
        {state.routes.map((route, i) => {
          const cfg = TABS[route.name];
          if (!cfg) return null;
          const focused = state.index === i;
          return (
            <Pressable
              key={route.key}
              accessibilityRole="button"
              testID={`tab-${route.name}`}
              accessibilityState={{ selected: focused }}
              onPress={() => { if (!focused) navigateToTab(route.key); }}
              style={[styles.item, focused && styles.itemActive]}>
              <Icon name={cfg.icon} size={21} color={focused ? C.white : C.muted} strokeWidth={focused ? 2.2 : 1.9} />
              {focused ? <T v="caption" color={C.white} style={{ fontFamily: F.semibold }}>{t(cfg.label)}</T> : null}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

export default function TabsLayout() {
  return (
    <Tabs screenOptions={{ headerShown: false }} tabBar={(props) => <FloatingTabBar {...props} />}>
      <Tabs.Screen name="index" />
      <Tabs.Screen name="reports" />
      <Tabs.Screen name="mind" />
      <Tabs.Screen name="trends" />
      <Tabs.Screen name="settings" />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 0, right: 0, bottom: 0, alignItems: 'center' },
  bar: {
    flexDirection: 'row', gap: 6, padding: 7, borderRadius: R.pill,
    backgroundColor: Platform.OS === 'web' ? 'rgba(255,255,255,0.92)' : C.white,
    borderWidth: 1, borderColor: 'rgba(226,232,240,0.9)',
  },
  item: { flexDirection: 'row', alignItems: 'center', gap: 7, height: 48, paddingHorizontal: 18, borderRadius: R.pill },
  itemActive: { backgroundColor: C.primary },
});
