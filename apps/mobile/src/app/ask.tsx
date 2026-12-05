import { useMutation } from '@tanstack/react-query';
import { router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, TextInput, View } from 'react-native';

import { Cited } from '@/components/report';
import { Icon } from '@/components/Icon';
import { Card, HeroGradient, IconBubble, Row, Screen, SectionTitle, T } from '@/components/ui';
import { api } from '@/lib/api';
import { TKey, useT } from '@/lib/i18n';
import { C, F, R } from '@/lib/theme';

export default function Ask() {
  const { t, lang, rtl } = useT();
  const [qText, setQText] = useState('');
  const m = useMutation({ mutationFn: (q: string) => api.ask(q, lang) });
  const send = (q = qText) => { if (q.trim().length >= 3) { setQText(q); m.mutate(q.trim()); } };
  const res = m.data;
  const cmap = Object.fromEntries((res?.passages ?? []).map((p, i) => [p.id, i + 1]));

  return (
    <Screen narrow bottomPad={60} header={
      <HeroGradient compact narrow>
        <Row style={{ justifyContent: 'space-between' }}>
          <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} style={styles.iconBtn}><Icon name="x" size={20} color="#fff" /></Pressable>
        </Row>
        <T v="h1" color={C.white} style={{ marginTop: 16 }}>{t('askTitle')}</T>
        <T v="small" color="rgba(255,255,255,0.8)" style={{ marginTop: 4 }}>{t('askSub')}</T>
      </HeroGradient>
    }>
      <Card style={{ marginTop: -26 }} pad={10}>
        <Row gap={8}>
          <TextInput value={qText} onChangeText={setQText} placeholder={t('askPh')} placeholderTextColor={C.faint}
            onSubmitEditing={() => send()} returnKeyType="send"
            style={[styles.input, { textAlign: rtl ? 'right' : 'left' }]} />
          <Pressable onPress={() => send()} style={styles.send}>
            {m.isPending ? <ActivityIndicator color="#fff" /> : <Icon name="send" size={20} color="#fff" />}
          </Pressable>
        </Row>
      </Card>

      {!res && !m.isPending ? (
        <View style={{ marginTop: 16, gap: 10 }}>
          {(['askS1', 'askS2', 'askS3'] as TKey[]).map((k) => (
            <Pressable key={k} onPress={() => send(t(k))} style={styles.suggestion}>
              <Icon name="sparkle" size={16} color={C.primary} />
              <T v="small" color={C.ink2} style={{ flex: 1 }}>{t(k)}</T>
            </Pressable>
          ))}
        </View>
      ) : null}

      {m.isError ? <T v="small" color={C.critInk} style={{ marginTop: 14 }}>{(m.error as Error).message}</T> : null}

      {res?.answer?.length ? (
        <Card style={{ marginTop: 16 }}>
          <Cited sentences={res.answer} cmap={cmap} color={C.ink} />
        </Card>
      ) : null}

      {res ? (
        <>
          <SectionTitle icon="book">{t('related')}</SectionTitle>
          {res.passages.length === 0 ? <T v="small" color={C.muted}>{t('noAnswer')}</T> : null}
          <View style={{ gap: 10 }}>
            {res.passages.map((p, i) => (
              <Card key={p.id} onPress={() => WebBrowser.openBrowserAsync(p.source_url).catch(() => {})}>
                <Row gap={12} center={false}>
                  <IconBubble name="book" size={36} />
                  <View style={{ flex: 1, gap: 4 }}>
                    <T v="caption" color={C.primary} style={{ fontFamily: F.bold }}>[{i + 1}] {p.title}</T>
                    <T v="small" color={C.ink2}>{p.text}</T>
                    <T v="caption" color={C.muted}>{p.source_name}</T>
                  </View>
                </Row>
              </Card>
            ))}
          </View>
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  iconBtn: { width: 42, height: 42, borderRadius: 21, backgroundColor: 'rgba(255,255,255,0.15)', alignItems: 'center', justifyContent: 'center' },
  input: { flex: 1, minWidth: 0, height: 50, paddingHorizontal: 12, fontFamily: F.medium, fontSize: 15, color: C.ink },
  send: { width: 50, height: 50, borderRadius: R.md, backgroundColor: C.primary, alignItems: 'center', justifyContent: 'center' },
  suggestion: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14, borderRadius: R.md, backgroundColor: C.white, borderWidth: 1, borderColor: C.line },
});
