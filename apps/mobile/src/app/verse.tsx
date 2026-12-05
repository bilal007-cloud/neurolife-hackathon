import { useQuery } from '@tanstack/react-query';
import { LinearGradient } from 'expo-linear-gradient';
import { useState } from 'react';
import { View } from 'react-native';

import { Breathing } from '@/components/Breathing';
import { GameRunner } from '@/components/GameRunner';
import { Icon, IconName } from '@/components/Icon';
import { FlagPill, go, ModuleHeader, Notice, Series } from '@/components/module';
import { Button, Card, Cols, ErrorCard, IconBubble, Loading, Pill, Row, Screen, SectionTitle, T } from '@/components/ui';
import { fmtDate } from '@/lib/format';
import { px, useL } from '@/lib/phases';
import { C, R } from '@/lib/theme';

const PLANNED: { icon: IconName; t: [string, string, string]; s: [string, string, string] }[] = [
  { icon: 'clipboard', t: ['Market walk', 'Berjalan di pasar', 'بازار کی سیر'], s: ['Find everything on a shopping list in a virtual market.', 'Cari semua barang dalam senarai di pasar maya.', 'ورچوئل بازار میں فہرست کی ہر چیز تلاش کریں۔'] },
  { icon: 'activity', t: ['Garden path', 'Laluan taman', 'باغ کا راستہ'], s: ['Walk a route once, then find your way back.', 'Lalui satu laluan, kemudian cari jalan pulang.', 'ایک بار راستہ طے کریں، پھر واپسی کا راستہ ڈھونڈیں۔'] },
  { icon: 'flame', t: ['Kitchen sequence', 'Urutan dapur', 'باورچی خانے کی ترتیب'], s: ['Make tea in the right order, with distractions.', 'Bancuh teh mengikut urutan yang betul.', 'درست ترتیب سے چائے بنائیں، توجہ بٹانے والی چیزوں کے ساتھ۔'] },
];

export default function NeuroVerse() {
  const { L, lang } = useL();
  const q = useQuery({ queryKey: ['mind'], queryFn: px.mind });
  const [playing, setPlaying] = useState(false);
  const d = q.data;
  if (playing && d) return <GameRunner queue={['palace']} mode={d.mode} onClose={() => setPlaying(false)} />;
  const palace = d?.tasks.find((t) => t.task === 'palace');
  const weak = d?.weakest;
  const suggestCalm = weak?.domain === 'attention';

  return (
    <Screen bottomPad={60} header={<ModuleHeader k="verse" note={L('An on-screen preview of exercises designed for VR headsets. No headset is needed, and none is supported yet.', 'Pratonton pada skrin bagi senaman yang direka untuk set kepala VR. Tiada set kepala diperlukan.', 'وی آر ہیڈسیٹ کے لیے بنائی گئی مشقوں کا اسکرین پر پیش نظارہ۔ ہیڈسیٹ کی ضرورت نہیں، اور ابھی سپورٹ بھی نہیں۔')} />}>
      {q.isLoading ? <Loading /> : q.isError || !d ? <ErrorCard message={(q.error as Error)?.message ?? ''} onRetry={() => q.refetch()} /> : (
        <>
          {weak ? (
            <View style={{ marginTop: 18 }}>
              <Notice icon="sparkle" title={L('Suggested for you', 'Dicadangkan untuk anda', 'آپ کے لیے تجویز')}
                text={suggestCalm
                  ? L(`Your ${weak.label.toLowerCase()} score is your lowest this week. Try the Calm space first, then a MindCheck.`, `Skor ${weak.label.toLowerCase()} anda paling rendah minggu ini. Cuba Ruang tenang dahulu.`, `اس ہفتے آپ کا ${weak.label} اسکور سب سے کم ہے۔ پہلے پرسکون جگہ آزمائیں۔`)
                  : L(`Your ${weak.label.toLowerCase()} score is your lowest this week. The Memory palace practises placing and recalling.`, `Skor ${weak.label.toLowerCase()} anda paling rendah minggu ini. Istana ingatan melatih meletak dan mengingat.`, `اس ہفتے آپ کا ${weak.label} اسکور سب سے کم ہے۔ یادوں کا محل رکھنے اور یاد کرنے کی مشق کراتا ہے۔`)} />
            </View>
          ) : null}
          <Cols ratio={1.15} stackGap={0}
            left={
              <View>
                <SectionTitle icon="cube">{L('Memory palace', 'Istana ingatan', 'یادوں کا محل')}</SectionTitle>
                <Card pad={0} style={{ overflow: 'hidden' }}>
                  <LinearGradient colors={['#312E81', '#6366F1']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ padding: 20 }}>
                    <Row gap={12}>
                      <View style={{ width: 54, height: 54, borderRadius: 16, backgroundColor: 'rgba(255,255,255,0.16)', alignItems: 'center', justifyContent: 'center' }}><Icon name="cube" size={28} color={C.white} /></View>
                      <View style={{ flex: 1 }}>
                        <T v="h2" color={C.white}>{L('A room, six places, six objects', 'Satu bilik, enam tempat, enam objek', 'ایک کمرہ، چھ جگہیں، چھ چیزیں')}</T>
                        <T v="small" color="rgba(255,255,255,0.82)">{L('Look where everything is. Then put each object back.', 'Lihat kedudukan setiap objek. Kemudian letakkan semula.', 'دیکھیں ہر چیز کہاں ہے۔ پھر ہر چیز واپس رکھیں۔')}</T>
                      </View>
                    </Row>
                    <Button title={L('Enter the room', 'Masuk ke bilik', 'کمرے میں داخل ہوں')} icon="play" kind="light" size="md" onPress={() => setPlaying(true)} style={{ marginTop: 16 }} />
                  </LinearGradient>
                  <View style={{ padding: 16 }}>
                    <Row style={{ justifyContent: 'space-between', marginBottom: 8 }}>
                      <T v="bodyStrong">{L('Your spatial memory', 'Ingatan ruang anda', 'آپ کی مکانی یادداشت')}</T>
                      {palace?.sessions ? <FlagPill flag={palace.flag} /> : null}
                    </Row>
                    {palace && palace.history.length > 1 ? (
                      <Series values={palace.history.map((h) => h.score)} min={0} max={100} height={120} color="#6366F1" baseline={palace.baseline?.mean}
                        labels={[fmtDate(palace.history[0].day, lang, 'day'), fmtDate(palace.history[palace.history.length - 1].day, lang, 'day')]} />
                    ) : <T v="small" color={C.muted}>{L('Play on two different days to see a trend. Results also count towards your MindCheck history.', 'Main pada dua hari berbeza untuk melihat trend.', 'رجحان دیکھنے کے لیے دو مختلف دن کھیلیں۔')}</T>}
                  </View>
                </Card>

                <SectionTitle icon="clock" right={<Pill label={L('Planned for VR', 'Dirancang untuk VR', 'وی آر کے لیے منصوبہ')} fg={C.muted} bg={C.surfaceAlt} />}>{L('Coming exercises', 'Senaman akan datang', 'آنے والی مشقیں')}</SectionTitle>
                <Card pad={16}>
                  {PLANNED.map((p, i) => (
                    <Row key={p.t[0]} gap={12} style={{ paddingVertical: 9, borderTopWidth: i ? 1 : 0, borderTopColor: C.line, opacity: 0.75 }}>
                      <IconBubble name={p.icon} color={C.muted} bg={C.surfaceAlt} size={38} />
                      <View style={{ flex: 1 }}>
                        <T v="bodyStrong" style={{ fontSize: 14.5 }}>{L(...p.t)}</T>
                        <T v="small" color={C.muted}>{L(...p.s)}</T>
                      </View>
                    </Row>
                  ))}
                  <T v="caption" color={C.faint} style={{ marginTop: 8 }}>{L('Not built yet. These need a headset build (WebXR or Unity) and comfort testing with older adults.', 'Belum dibina. Ini memerlukan binaan set kepala (WebXR atau Unity) dan ujian keselesaan.', 'ابھی نہیں بنیں۔ ان کے لیے ہیڈسیٹ بلڈ (WebXR یا Unity) اور بزرگوں کے ساتھ آرام کی جانچ درکار ہے۔')}</T>
                </Card>
              </View>
            }
            right={
              <View>
                <SectionTitle icon="wind">{L('Calm space', 'Ruang tenang', 'پرسکون جگہ')}</SectionTitle>
                <View style={{ borderRadius: R.lg, overflow: 'hidden' }}>
                  <LinearGradient colors={['#E0F2FE', '#EEF2FF', '#FAF5FF']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ padding: 24 }}>
                    <Breathing color="#6366F1" size={210} />
                    <T v="caption" color={C.muted} align="center" style={{ marginTop: 12 }}>{L('Four slow rounds: in for 4, hold for 4, out for 6.', 'Empat pusingan perlahan: tarik 4, tahan 4, hembus 6.', 'چار آہستہ دور: ۴ اندر، ۴ روکیں، ۶ باہر۔')}</T>
                  </LinearGradient>
                </View>
                <Button title={L('Then do a MindCheck', 'Kemudian buat MindCheck', 'پھر MindCheck کریں')} icon="brain" kind="secondary" size="md" onPress={() => go('/mind')} style={{ marginTop: 12 }} />
              </View>
            } />
        </>
      )}
    </Screen>
  );
}
