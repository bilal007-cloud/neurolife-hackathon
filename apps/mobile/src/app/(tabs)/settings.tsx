import { useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { Platform, Pressable, Share, StyleSheet, TextInput, View } from 'react-native';

import { Icon, IconName } from '@/components/Icon';
import { Button, Card, Cols, Divider, Field, HeroGradient, IconBubble, Pill, Row, Screen, T } from '@/components/ui';
import { api } from '@/lib/api';
import { confirmAction, notify } from '@/lib/confirm';
import { LANG_LABEL, useT } from '@/lib/i18n';
import { defaultApiUrl, useSession } from '@/lib/store';
import { C, F, R } from '@/lib/theme';
import type { Lang } from '@/lib/types';

export default function Settings() {
  const { t, rtl } = useT();
  const s = useSession();
  const qc = useQueryClient();
  const [name, setName] = useState(s.name ?? '');
  const [server, setServer] = useState(s.apiUrl);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState<'upgrade' | 'export' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const meta = useQuery({ queryKey: ['meta', s.apiUrl], queryFn: api.meta });
  const isGuest = !s.email && !s.isDemo;

  const saveName = async () => {
    s.set({ name: name.trim() || null });
    await api.updateMe({ display_name: name.trim() || null }).catch(() => {});
  };
  const setLang = async (l: Lang) => {
    s.set({ lang: l });
    await api.updateMe({ language: l }).catch(() => {});
  };
  const upgrade = async () => {
    setBusy('upgrade'); setError(null);
    try {
      const me = await api.upgrade(email, password);
      s.set({ email: me.email });
      setPassword('');
      notify(t('accountCreated'));
    } catch (e) {
      setError((e as Error).message);
    } finally { setBusy(null); }
  };
  const signOut = async () => {
    if (isGuest && !(await confirmAction(t('signOutGuestConfirm'), t('signOut'), t('cancel')))) return;
    await api.logout().catch(() => {});
    s.signOut();
  };
  const deleteAll = async () => {
    if (!(await confirmAction(t('deleteAllConfirm'), t('del'), t('cancel')))) return;
    await api.deleteMe().catch(() => {});
    s.signOut();
  };
  const exportData = async () => {
    setBusy('export');
    try {
      const json = JSON.stringify(await api.exportData(), null, 2);
      if (Platform.OS === 'web') {
        const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
        const a = document.createElement('a');
        a.href = url; a.download = 'neurolife-export.json';
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 2000);
      } else {
        await Share.share({ title: 'neurolife-export.json', message: json });
      }
    } catch (e) {
      notify((e as Error).message);
    } finally { setBusy(null); }
  };

  const account = (
    <Card>
      <T v="label" color={C.primary}>{t('account')}</T>
      {s.email ? (
        <Row gap={12} style={{ marginTop: 12 }}>
          <IconBubble name="mail" size={40} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <T v="caption" color={C.muted}>{t('signedInAs')}</T>
            <T v="bodyStrong" numberOfLines={1}>{s.email}</T>
          </View>
        </Row>
      ) : s.isDemo ? (
        <Row gap={12} style={{ marginTop: 12 }}>
          <IconBubble name="sparkle" size={40} />
          <T v="small" color={C.ink2} style={{ flex: 1 }}>{t('demoAccountNote')}</T>
        </Row>
      ) : (
        <View style={styles.guest}>
          <Row gap={10} center={false}>
            <Icon name="info" size={18} color={C.warnInk} />
            <View style={{ flex: 1 }}>
              <T v="bodyStrong" color={C.warnInk}>{t('accountGuestTitle')}</T>
              <T v="small" color={C.ink2} style={{ marginTop: 2 }}>{t('accountGuestBody')}</T>
            </View>
          </Row>
          <View style={{ gap: 8, marginTop: 12 }}>
            <Field icon="mail" value={email} onChangeText={setEmail} placeholder={t('email')} autoCapitalize="none"
              autoCorrect={false} keyboardType="email-address" autoComplete="email" style={{ backgroundColor: C.white }} />
            <Field icon="key" value={password} onChangeText={setPassword} placeholder={t('password')} secureTextEntry
              autoCapitalize="none" autoComplete="new-password" style={{ backgroundColor: C.white }} />
            {error ? <T v="small" color={C.critInk}>{error}</T> : null}
            <Button title={t('createAccount')} size="md" icon="arrowRight" onPress={upgrade} loading={busy === 'upgrade'} />
          </View>
        </View>
      )}
      <Button title={t('signOut')} kind="secondary" icon="logout" onPress={signOut} style={{ marginTop: 14 }} size="md" />
    </Card>
  );

  const profile = (
    <Card style={{ marginTop: 14 }}>
      <T v="label" color={C.primary}>{t('profile')}</T>
      <Row gap={10} style={{ marginTop: 12 }}>
        <TextInput value={name} onChangeText={setName} placeholder={t('namePh')} placeholderTextColor={C.faint}
          style={[styles.input, { textAlign: rtl ? 'right' : 'left' }]} onBlur={saveName} />
        <Button title={t('save')} kind="secondary" size="md" onPress={saveName} />
      </Row>
      <Divider style={{ marginVertical: 18 }} />
      <T v="label" color={C.primary}>{t('language')}</T>
      <View style={{ marginTop: 10, gap: 8 }}>
        {(['en', 'ms', 'ur'] as Lang[]).map((l) => (
          <Pressable key={l} onPress={() => setLang(l)} style={[styles.option, s.lang === l && styles.optionActive]}>
            <Row style={{ justifyContent: 'space-between' }}>
              <Row gap={10}><Icon name="globe" size={18} color={s.lang === l ? C.primary : C.muted} /><T v="bodyStrong">{LANG_LABEL[l]}</T></Row>
              {s.lang === l ? <Icon name="check" size={18} color={C.primary} strokeWidth={2.6} /> : null}
            </Row>
          </Pressable>
        ))}
      </View>
    </Card>
  );

  const privacy = (
    <Card>
      <T v="label" color={C.primary}>{t('privacy')}</T>
      <Row gap={12} center={false} style={{ marginTop: 12 }}>
        <IconBubble name="lock" color={C.okInk} bg={C.okBg} size={40} />
        <T v="small" color={C.ink2} style={{ flex: 1 }}>{t('privacyBody')}</T>
      </Row>
      <Button title={t('exportData')} kind="secondary" icon="download" onPress={exportData} loading={busy === 'export'} style={{ marginTop: 16 }} size="md" />
      <T v="caption" color={C.muted} align="center" style={{ marginTop: 6 }}>{t('exportHint')}</T>
      <Button title={t('legalTitle')} kind="secondary" icon="shield" onPress={() => router.push('/legal')} style={{ marginTop: 10 }} size="md" />
      <Button title={t('deleteAll')} kind="danger" icon="trash" onPress={deleteAll} style={{ marginTop: 10 }} size="md" />
    </Card>
  );

  const engine = (
    <Card style={{ marginTop: 14 }}>
      <T v="label" color={C.primary} style={{ marginBottom: 12 }}>{t('aiMode')}</T>
      <InfoRow icon="shield" title={meta.data?.llm.enabled ? t('aiLlm') : t('aiTemplate')}
        sub={meta.data?.llm.model ?? 'grounded-template'} />
      <Divider />
      <InfoRow icon="book" title={t('kb')} sub={meta.data ? t('docs', { n: meta.data.knowledge_base.documents }) : '—'} />
      <Divider />
      <InfoRow icon="server" title={t('server')} sub={meta.isError ? (meta.error as Error).message : `${meta.data?.phase ?? ''} · v${meta.data?.version ?? '…'}`} />
      <T v="caption" color={C.muted} style={{ marginTop: 12 }}>{t('serverHint')}</T>
      <Row gap={10} style={{ marginTop: 10 }}>
        <TextInput value={server} onChangeText={setServer} autoCapitalize="none" autoCorrect={false}
          style={[styles.input, { fontFamily: F.medium, fontSize: 14 }]} />
        <Button title={t('save')} kind="secondary" size="md" onPress={() => {
          const url = (server.trim() || defaultApiUrl()).replace(/\/$/, '');
          setServer(url); s.set({ apiUrl: url }); qc.invalidateQueries();
        }} />
      </Row>
    </Card>
  );

  return (
    <Screen header={
      <HeroGradient compact>
        <T v="h1" color={C.white} style={{ marginTop: 8 }}>{t('settings')}</T>
        <T v="small" color="rgba(255,255,255,0.8)" style={{ marginTop: 4 }}>{t('aboutBody')}</T>
      </HeroGradient>
    }>
      <Cols style={{ marginTop: -26 }} ratio={1} stackGap={14} left={<>{account}{profile}</>} right={<>{privacy}{engine}</>} />
      <View style={{ alignItems: 'center', marginTop: 24, gap: 8 }}>
        <Pill label="NeuroLife prototype v0.9" fg={C.muted} bg={C.white} icon="brain" />
        <T v="caption" color={C.faint} align="center">{t('wellness')}</T>
      </View>
    </Screen>
  );
}

function InfoRow({ icon, title, sub }: { icon: IconName; title: string; sub: string }) {
  return (
    <Row gap={12}>
      <IconBubble name={icon} size={38} />
      <View style={{ flex: 1 }}>
        <T v="bodyStrong">{title}</T>
        <T v="caption" color={C.muted} numberOfLines={2}>{sub}</T>
      </View>
    </Row>
  );
}

const styles = StyleSheet.create({
  input: { flex: 1, minWidth: 0, height: 46, borderRadius: R.md, backgroundColor: C.surfaceAlt, borderWidth: 1, borderColor: C.line, paddingHorizontal: 14, fontFamily: F.medium, fontSize: 15, color: C.ink },
  option: { padding: 14, borderRadius: R.md, borderWidth: 1, borderColor: C.line, backgroundColor: C.white },
  optionActive: { borderColor: C.primary, backgroundColor: '#F5F3FF' },
  guest: { marginTop: 12, padding: 14, borderRadius: R.md, backgroundColor: C.warnBg, borderWidth: 1, borderColor: '#FBE3B4' },
});
