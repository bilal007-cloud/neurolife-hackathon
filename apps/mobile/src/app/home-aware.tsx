import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { roomName } from '@/components/Digest';
import { Icon, IconName } from '@/components/Icon';
import { AlertList, go, Grid, ModuleHeader, Notice, Stat } from '@/components/module';
import { Button, Card, Cols, ErrorCard, Loading, Pill, Row, Screen, SectionTitle, T } from '@/components/ui';
import { HomeState, px, useL } from '@/lib/phases';
import { C, F, R } from '@/lib/theme';

const ROOM_ICON: Record<string, IconName> = { bedroom: 'bed', bathroom: 'drop', kitchen: 'flame', living: 'monitor', door: 'door' };
const SCENE: Record<string, { icon: IconName; t: [string, string, string]; s: [string, string, string] }> = {
  focus: { icon: 'sun', t: ['Focus', 'Fokus', 'توجہ'], s: ['Bright, cool light. Quiet.', 'Cahaya terang dan sejuk. Senyap.', 'تیز، ٹھنڈی روشنی۔ خاموشی۔'] },
  wind_down: { icon: 'moon', t: ['Wind-down', 'Bertenang', 'سکون'], s: ['Warm, dim light. Soft sound.', 'Cahaya hangat dan malap. Bunyi lembut.', 'ہلکی، گرم روشنی۔ دھیمی آواز۔'] },
  sleep: { icon: 'bed', t: ['Sleep', 'Tidur', 'نیند'], s: ['Lights off. Door locked.', 'Lampu padam. Pintu dikunci.', 'بتیاں بند۔ دروازہ مقفل۔'] },
  workout: { icon: 'brain', t: ['Brain workout', 'Senaman minda', 'دماغی ورزش'], s: ['Even light for MindCheck.', 'Cahaya sekata untuk MindCheck.', 'MindCheck کے لیے یکساں روشنی۔'] },
};
const SIM: { key: string; icon: IconName; t: [string, string, string] }[] = [
  { key: 'normal', icon: 'check', t: ['Normal morning', 'Pagi biasa', 'معمول کی صبح'] },
  { key: 'quiet', icon: 'clock', t: ['Quiet morning (no kitchen)', 'Pagi sunyi (tiada dapur)', 'خاموش صبح (باورچی خانہ نہیں)'] },
  { key: 'fall', icon: 'alert', t: ['Possible fall', 'Kemungkinan jatuh', 'گرنے کا امکان'] },
  { key: 'night_door', icon: 'door', t: ['Door opened at night', 'Pintu dibuka waktu malam', 'رات کو دروازہ کھلا'] },
];
const RULE_T: Record<string, [string, string, string]> = {
  kitchen_noon: ['No kitchen activity by noon', 'Tiada aktiviti dapur menjelang tengah hari', 'دوپہر تک باورچی خانے میں سرگرمی نہیں'],
  fall: ['Possible fall detected', 'Kemungkinan jatuh dikesan', 'گرنے کا امکان'],
  night_door: ['Front door opened between midnight and 5 am', 'Pintu depan dibuka antara tengah malam dan 5 pagi', 'آدھی رات سے صبح ۵ بجے کے درمیان دروازہ کھلا'],
  restless: ['Up between 1 am and 4 am on 3 or more nights', 'Terjaga antara 1 dan 4 pagi pada 3 malam atau lebih', '۳ یا زیادہ راتوں کو ۱ سے ۴ بجے کے درمیان جاگنا'],
};

export default function HomeAware() {
  const { L } = useL();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['home'], queryFn: px.home });
  const [busy, setBusy] = useState('');
  const d = q.data;
  const apply = async (key: string, fn: () => Promise<HomeState>) => {
    setBusy(key);
    try { qc.setQueryData(['home'], await fn()); qc.invalidateQueries({ queryKey: ['overview'] }); } finally { setBusy(''); }
  };
  const hhmm = (iso: string | null) => (iso ? iso.slice(11, 16) : '–');

  return (
    <Screen bottomPad={60} header={<ModuleHeader k="home" note={L('The home in this prototype is simulated: no real sensors or lights are connected yet. Use the simulator to see how it responds.', 'Rumah dalam prototaip ini adalah simulasi: tiada sensor atau lampu sebenar disambungkan lagi.', 'اس پروٹوٹائپ میں گھر فرضی ہے: ابھی کوئی حقیقی سینسر یا بتی منسلک نہیں۔ ردِعمل دیکھنے کے لیے سمیولیٹر استعمال کریں۔')} />}>
      {q.isLoading ? <Loading /> : q.isError || !d ? <ErrorCard message={(q.error as Error)?.message ?? ''} onRetry={() => q.refetch()} /> : (
        <>
          {d.alerts.length ? <View style={{ marginTop: 18 }}><AlertList alerts={d.alerts} /></View> : !d.events.length ? (
            <View style={{ marginTop: 18 }}><Notice icon="info" text={L('No sensor data yet. Run a scenario in the simulator below to see how HomeAware responds.', 'Belum ada data sensor. Jalankan senario dalam simulator di bawah.', 'ابھی سینسر کا ڈیٹا نہیں۔ نیچے سمیولیٹر میں کوئی منظر چلائیں۔')} /></View>
          ) : (
            <View style={{ marginTop: 18 }}><Notice tone="ok" icon="shield" text={L('All routines look normal today.', 'Semua rutin kelihatan normal hari ini.', 'آج تمام معمولات ٹھیک نظر آ رہے ہیں۔')} /></View>
          )}
          <Cols ratio={1.35} stackGap={0}
            left={
              <View>
                <SectionTitle icon="wifi" right={<Pill label={`${d.sim_time ? L('Simulated clock', 'Jam simulasi', 'فرضی گھڑی') : L('Now', 'Sekarang', 'ابھی')} ${d.clock}`} fg={C.reviewInk} bg={C.reviewBg} icon="clock" />}>
                  {L('Rooms', 'Bilik', 'کمرے')}
                </SectionTitle>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
                  {d.rooms.map((r) => (
                    <View key={r.room} testID={`room-${r.room}`} style={{ flexGrow: 1, flexBasis: '30%', minWidth: 140, borderRadius: R.lg, padding: 14, backgroundColor: r.active ? '#E3F7F5' : C.surface, borderWidth: 1.5, borderColor: r.active ? C.teal : C.line }}>
                      <Row style={{ justifyContent: 'space-between' }}>
                        <Icon name={ROOM_ICON[r.room] ?? 'home'} size={22} color={r.active ? '#0F766E' : C.muted} />
                        {r.active ? <Pill label={L('Active', 'Aktif', 'فعال')} fg="#0F766E" bg="#CDEFEA" dot={C.teal} /> : null}
                      </Row>
                      <T v="bodyStrong" style={{ marginTop: 8 }}>{roomName(L, r.room)}</T>
                      <T v="caption" color={C.muted}>{L('Last activity', 'Aktiviti terakhir', 'آخری سرگرمی')} {hhmm(r.last)}</T>
                      <T v="caption" color={C.faint}>{r.today} {L('events today', 'peristiwa hari ini', 'واقعات آج')}</T>
                    </View>
                  ))}
                </View>

                <SectionTitle icon="shield">{L('What the home watches for', 'Apa yang dipantau', 'گھر کن باتوں پر نظر رکھتا ہے')}</SectionTitle>
                <Card pad={16}>
                  {d.rules.map((r, i) => (
                    <Row key={r.key} gap={10} style={{ paddingVertical: 9, borderTopWidth: i ? 1 : 0, borderTopColor: C.line }}>
                      <T v="body" style={{ flex: 1 }}>{RULE_T[r.key] ? L(...RULE_T[r.key]) : r.label}</T>
                      {r.state === 'alert' ? <Pill label={L('Alert', 'Amaran', 'انتباہ')} fg={C.critInk} bg={C.critBg} dot={C.crit} />
                        : r.state === 'watching' ? <Pill label={L('Watching', 'Memantau', 'نگرانی')} fg={C.reviewInk} bg={C.reviewBg} dot={C.review} />
                          : <Pill label={L('OK', 'OK', 'ٹھیک')} fg={C.okInk} bg={C.okBg} dot={C.ok} />}
                    </Row>
                  ))}
                  <T v="caption" color={C.faint} style={{ marginTop: 8 }}>{L('Alerts go to the people you chose in FamilyCircle, if you shared "Home activity".', 'Amaran dihantar kepada orang yang anda pilih dalam FamilyCircle, jika anda berkongsi "Aktiviti rumah".', 'اگر آپ نے "گھر کی سرگرمی" شیئر کی ہے تو انتباہ FamilyCircle میں منتخب افراد کو جاتے ہیں۔')}</T>
                  <Button title="FamilyCircle" icon="users" kind="secondary" size="sm" onPress={() => go('/family')} style={{ alignSelf: 'flex-start', marginTop: 10 }} />
                </Card>

                <SectionTitle icon="clock">{L('Recent activity', 'Aktiviti terkini', 'حالیہ سرگرمی')}</SectionTitle>
                <Card pad={16}>
                  {d.events.slice(0, 10).map((e, i) => (
                    <Row key={i} gap={10} style={{ paddingVertical: 6 }}>
                      <T v="caption" color={C.muted} style={{ width: 86, fontVariant: ['tabular-nums'] }}>{e.at.slice(5).replace('T', ' ')}</T>
                      <Icon name={e.sensor === 'fall' ? 'alert' : ROOM_ICON[e.room] ?? 'home'} size={15} color={e.sensor === 'fall' ? C.crit : C.muted} />
                      <T v="small" color={C.ink2} style={{ flex: 1 }}>{roomName(L, e.room)} · {e.sensor}</T>
                      <T v="caption" color={C.faint}>{e.source}</T>
                    </Row>
                  ))}
                  {!d.events.length ? <T v="small" color={C.muted}>{L('No events yet. Run a scenario in the simulator.', 'Belum ada peristiwa. Jalankan senario dalam simulator.', 'ابھی کوئی واقعہ نہیں۔ سمیولیٹر میں کوئی منظر چلائیں۔')}</T> : null}
                </Card>
              </View>
            }
            right={
              <View>
                <SectionTitle icon="sun">{L('Scenes', 'Mod', 'مناظر')}</SectionTitle>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
                  {d.scenes.map((s) => {
                    const on = s.key === d.scene, cfg = SCENE[s.key];
                    return (
                      <Pressable key={s.key} onPress={() => apply(`scene-${s.key}`, () => px.homeScene(s.key))} testID={`scene-${s.key}`} accessibilityRole="button" accessibilityState={{ selected: on }}
                        style={{ flexGrow: 1, flexBasis: '46%', borderRadius: R.lg, padding: 14, backgroundColor: on ? C.ink : C.surface, borderWidth: 1, borderColor: on ? C.ink : C.line }}>
                        <Icon name={cfg?.icon ?? 'sun'} size={22} color={on ? '#5EEAD4' : C.muted} />
                        <T v="bodyStrong" color={on ? C.white : C.ink} style={{ marginTop: 8 }}>{cfg ? L(...cfg.t) : s.label}</T>
                        <T v="caption" color={on ? 'rgba(255,255,255,0.7)' : C.muted}>{cfg ? L(...cfg.s) : ''}</T>
                      </Pressable>
                    );
                  })}
                </View>
                <View style={{ marginTop: 10 }}>
                  <Grid gap={8}>
                    <Stat icon="sun" color={C.warn} label={L('Lights', 'Lampu', 'بتیاں')} value={`${d.devices.lights}`} unit="%" sub={d.devices.warmth} />
                    <Stat icon="thermo" color={C.crit} label={L('Temperature', 'Suhu', 'درجہ حرارت')} value={`${d.devices.temp_c}`} unit="°C" />
                    <Stat icon="speaker" color={C.primary} label={L('Speaker', 'Pembesar suara', 'اسپیکر')} value={d.devices.speaker === 'off' ? L('Off', 'Mati', 'بند') : L('Soft', 'Lembut', 'دھیما')} />
                    <Stat icon="lock" color={C.ok} label={L('Front door', 'Pintu depan', 'مرکزی دروازہ')} value={d.devices.lock ? L('Locked', 'Berkunci', 'مقفل') : L('Open', 'Terbuka', 'کھلا')} />
                  </Grid>
                </View>

                <SectionTitle icon="play">{L('Simulator', 'Simulator', 'سمیولیٹر')}</SectionTitle>
                <Card pad={16}>
                  <T v="small" color={C.muted} style={{ marginBottom: 10 }}>{L('Pick a scenario. The simulated clock jumps to 12:40 so the rules can be checked at any time of day.', 'Pilih senario. Jam simulasi melompat ke 12:40 supaya peraturan boleh disemak pada bila-bila masa.', 'کوئی منظر چنیں۔ فرضی گھڑی ۱۲:۴۰ پر چلی جاتی ہے تاکہ اصول دن کے کسی بھی وقت جانچے جا سکیں۔')}</T>
                  <View style={{ gap: 8 }}>
                    {SIM.map((s) => <Button key={s.key} title={L(...s.t)} icon={s.icon} kind="secondary" size="md" loading={busy === s.key} onPress={() => apply(s.key, () => px.homeSim(s.key))} />)}
                    <Button title={L('Reset to the real clock', 'Tetapkan semula ke jam sebenar', 'اصل گھڑی پر واپس')} kind="ghost" size="sm" onPress={() => apply('reset', () => px.homeSim('reset'))} />
                  </View>
                </Card>
                <View style={{ marginTop: 12 }}>
                  <Notice icon="server" title={d.connected_hub ? L('A home hub is connected', 'Hab rumah disambungkan', 'گھر کا ہب منسلک ہے') : L('Connecting a real home', 'Menyambung rumah sebenar', 'حقیقی گھر کو جوڑنا')}
                    text={L('The project includes a small bridge for Home Assistant (edge/home-hub) that sends real motion, door and fall-sensor events to this screen. It has not been tested on real hardware yet.',
                      'Projek ini menyertakan jambatan kecil untuk Home Assistant (edge/home-hub) yang menghantar peristiwa sensor sebenar ke skrin ini. Ia belum diuji pada perkakasan sebenar.',
                      'پروجیکٹ میں Home Assistant کے لیے ایک چھوٹا برج (edge/home-hub) شامل ہے جو حقیقی سینسر واقعات اس اسکرین پر بھیجتا ہے۔ اسے ابھی حقیقی آلات پر آزمایا نہیں گیا۔')} />
                </View>
                <T v="caption" color={C.faint} style={{ marginTop: 10, fontFamily: F.regular }}>{L('Only the fact that a sensor fired is stored: room, kind and time. No cameras, no audio.', 'Hanya fakta bahawa sensor diaktifkan disimpan: bilik, jenis dan masa. Tiada kamera, tiada audio.', 'صرف یہ محفوظ ہوتا ہے کہ سینسر فعال ہوا: کمرہ، قسم اور وقت۔ کوئی کیمرا نہیں، کوئی آڈیو نہیں۔')}</T>
              </View>
            } />
        </>
      )}
    </Screen>
  );
}
