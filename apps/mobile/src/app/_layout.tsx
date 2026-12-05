import {
  Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold, Inter_800ExtraBold, useFonts,
} from '@expo-google-fonts/inter';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { router, Stack, usePathname } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { Sidebar } from '@/components/Sidebar';
import { api } from '@/lib/api';
import { HACKATHON, HACKATHON_ROUTES } from '@/lib/hackathon';
import { useWide } from '@/lib/layout';
import { useSession } from '@/lib/store';
import { C } from '@/lib/theme';

SplashScreen.preventAutoHideAsync().catch(() => {});

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 1, staleTime: 15_000 } },
});

export default function RootLayout() {
  const [fontsLoaded] = useFonts({ Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold, Inter_800ExtraBold });
  const hydrated = useSession((s) => s.hydrated);
  const hydrate = useSession((s) => s.hydrate);
  const token = useSession((s) => s.token);
  const rtl = useSession((s) => s.lang) === 'ur';
  const wide = useWide();

  useEffect(() => { hydrate(); }, [hydrate]);
  useEffect(() => {
    if (fontsLoaded && hydrated) SplashScreen.hideAsync().catch(() => {});
  }, [fontsLoaded, hydrated]);
  useEffect(() => {
    // A different account (or the demo's "view as") must never see the previous account's cached data.
    if (!token) { queryClient.clear(); return; }
    queryClient.removeQueries({ type: 'inactive' });
    queryClient.resetQueries();
    // Keep the name / email shown in the app in step with the server (e.g. after signing in on a new device).
    api.me().then((me) => useSession.getState().set({ name: me.display_name, email: me.email, isDemo: me.is_demo })).catch(() => {});
  }, [token]);

  // Hackathon mode: once signed in, only the 3D Brain Map (and the legal page) can be opened.
  const path = usePathname();
  useEffect(() => {
    if (!HACKATHON || !fontsLoaded || !hydrated || !token) return;
    if (!HACKATHON_ROUTES.some((r) => path.startsWith(r))) router.replace('/brain');
  }, [path, token, fontsLoaded, hydrated]);

  if (!fontsLoaded || !hydrated) return null;

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <QueryClientProvider client={queryClient}>
          <StatusBar style="light" />
          <View style={{ flex: 1, flexDirection: rtl ? 'row-reverse' : 'row', backgroundColor: C.bg }}>
            {wide && token ? <Sidebar /> : null}
            <View style={{ flex: 1, minWidth: 0 }}>
              <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: C.bg }, animation: wide ? 'none' : 'slide_from_right' }}>
                <Stack.Protected guard={!!token} redirectTo="/welcome">
                  <Stack.Screen name="(tabs)" />
                  <Stack.Screen name="report/[id]" />
                  <Stack.Screen name="prep/[id]" />
                  <Stack.Screen name="ask" options={wide ? {} : { presentation: 'modal', animation: 'slide_from_bottom' }} />
                  <Stack.Screen name="brain" options={{ contentStyle: { backgroundColor: '#060A18' } }} />
                  <Stack.Screen name="voice" />
                  <Stack.Screen name="body" />
                  <Stack.Screen name="family" />
                  <Stack.Screen name="risk" />
                  <Stack.Screen name="home-aware" />
                  <Stack.Screen name="verse" />
                  <Stack.Screen name="clinic" />
                  <Stack.Screen name="twin" />
                </Stack.Protected>
                <Stack.Protected guard={!token} redirectTo="/">
                  <Stack.Screen name="welcome" options={{ animation: 'fade' }} />
                  <Stack.Screen name="auth" />
                </Stack.Protected>
                <Stack.Screen name="legal" />
              </Stack>
            </View>
          </View>
        </QueryClientProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
