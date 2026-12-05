import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '@/components/Icon';
import { BrainMark, Button, Field, LangSwitch, Row, T } from '@/components/ui';
import { api } from '@/lib/api';
import { useT } from '@/lib/i18n';
import { useSession } from '@/lib/store';
import { C, GRADIENT, R } from '@/lib/theme';

type Mode = 'register' | 'login' | 'guest';

export default function Auth() {
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ mode?: string }>();
  const [mode, setMode] = useState<Mode>((['register', 'login', 'guest'].includes(params.mode ?? '') ? params.mode : 'register') as Mode);
  const { t, lang } = useT();
  const set = useSession((s) => s.set);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    if (mode !== 'login' && !consent) { setError(t('needConsent')); return; }
    setBusy(true); setError(null);
    try {
      const res = mode === 'login'
        ? await api.login(email, password)
        : mode === 'register'
          ? await api.register({ email, password, display_name: name.trim() || null, language: lang, consent_processing: true })
          : await api.createDevice({ display_name: name.trim() || null, language: lang, consent_processing: true });
      set({ token: res.token, name: res.user.display_name, isDemo: res.user.is_demo, email: res.user.email });
    } catch (e) {
      setError((e as Error).message);
    } finally { setBusy(false); }
  };

  const title = mode === 'login' ? t('authLoginTitle') : mode === 'register' ? t('authRegisterTitle') : t('authGuestTitle');
  const sub = mode === 'login' ? t('authLoginSub') : mode === 'register' ? t('authRegisterSub') : t('authGuestSub');

  return (
    <LinearGradient colors={GRADIENT} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ flex: 1 }}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', paddingTop: insets.top + 18, paddingBottom: insets.bottom + 28 }} keyboardShouldPersistTaps="handled">
          <View style={styles.wrap}>
            <Row style={{ justifyContent: 'space-between', marginBottom: 22 }}>
              <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/welcome'))} style={styles.iconBtn} accessibilityLabel={t('back')}>
                <Icon name="chevronLeft" size={22} color="#fff" />
              </Pressable>
              <LangSwitch dark />
            </Row>
            <View style={styles.panel}>
              <Row gap={12}>
                <LinearGradient colors={['#3B2BC4', '#8B47E8']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.logo}>
                  <BrainMark size={30} />
                </LinearGradient>
                <View style={{ flex: 1 }}>
                  <T v="h2">{title}</T>
                  <T v="small" color={C.muted}>{sub}</T>
                </View>
              </Row>

              <View style={{ marginTop: 20, gap: 10 }}>
                {mode !== 'login' ? (
                  <Field icon="user" value={name} onChangeText={setName} placeholder={t('namePh')} maxLength={40} autoComplete="given-name" />
                ) : null}
                {mode !== 'guest' ? (
                  <>
                    <Field icon="mail" value={email} onChangeText={setEmail} placeholder={t('email')} autoCapitalize="none"
                      autoCorrect={false} keyboardType="email-address" autoComplete="email" inputMode="email" />
                    <Field icon="key" value={password} onChangeText={setPassword} placeholder={t('password')} secureTextEntry
                      autoCapitalize="none" autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                      onSubmitEditing={submit} returnKeyType="go" />
                  </>
                ) : null}
              </View>

              {mode !== 'login' ? (
                <Pressable onPress={() => { setConsent(!consent); setError(null); }} accessibilityRole="checkbox" accessibilityState={{ checked: consent }}>
                  <Row gap={12} center={false} style={{ marginTop: 14 }}>
                    <View style={[styles.check, consent && { backgroundColor: C.primary, borderColor: C.primary }]}>
                      {consent ? <Icon name="check" size={15} color="#fff" strokeWidth={3} /> : null}
                    </View>
                    <T v="small" color={C.ink2} style={{ flex: 1 }}>{t('consent')}</T>
                  </Row>
                </Pressable>
              ) : null}

              {error ? <T v="small" color={C.critInk} style={{ marginTop: 12 }}>{error}</T> : null}
              <Button title={mode === 'login' ? t('signIn') : mode === 'register' ? t('createAccount') : t('getStarted')}
                icon="arrowRight" onPress={submit} loading={busy} style={{ marginTop: 18 }} />

              {mode !== 'guest' ? (
                <Pressable onPress={() => { setMode(mode === 'login' ? 'register' : 'login'); setError(null); }} style={{ marginTop: 16 }}>
                  <T v="small" color={C.primary} align="center" style={{ fontFamily: 'Inter_600SemiBold' }}>
                    {mode === 'login' ? t('noAccount') : t('haveAccount')}
                  </T>
                </Pressable>
              ) : null}
              <Pressable onPress={() => router.push('/legal')} style={{ marginTop: 14 }}>
                <T v="caption" color={C.muted} align="center">{t('wellness')} · <T v="caption" color={C.primary}>{t('legalTitle')}</T></T>
              </Pressable>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  wrap: { width: '100%', maxWidth: 480, alignSelf: 'center', paddingHorizontal: 20 },
  iconBtn: { width: 42, height: 42, borderRadius: 21, backgroundColor: 'rgba(255,255,255,0.15)', alignItems: 'center', justifyContent: 'center' },
  panel: { backgroundColor: C.white, borderRadius: R.xl, padding: 22 },
  logo: { width: 48, height: 48, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  check: { width: 24, height: 24, borderRadius: 7, borderWidth: 1.8, borderColor: C.faint, alignItems: 'center', justifyContent: 'center', marginTop: 1 },
});
