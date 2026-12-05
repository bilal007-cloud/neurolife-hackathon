import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { Chip, Grid, Input, ModuleHeader, Notice, Series, Stat } from '@/components/module';
import { Button, Card, Cols, ErrorCard, Loading, Pill, Row, Screen, SectionTitle, T } from '@/components/ui';
import { fmtDate } from '@/lib/format';
import { useWide } from '@/lib/layout';
import { px, useL, VoiceFeature } from '@/lib/phases';
import { C, R } from '@/lib/theme';
import { analyse, analyseText, micAvailable, Recorder, startRecorder, VoiceFeatures } from '@/lib/voice';

const MAX_S = 45, MIN_S = 10;
const PROMPTS: [string, string, string][] = [
  ['Describe what you did yesterday, from morning to night.', 'Ceritakan apa yang anda lakukan semalam, dari pagi hingga malam.', 'بتائیں کہ آپ نے کل صبح سے رات تک کیا کیا۔'],
  ['Explain how to make your favourite dish, step by step.', 'Terangkan cara memasak hidangan kegemaran anda, langkah demi langkah.', 'اپنا پسندیدہ کھانا بنانے کا طریقہ قدم بہ قدم بتائیں۔'],
  ['Describe the room you are in, as if to someone who cannot see it.', 'Gambarkan bilik anda sekarang kepada seseorang yang tidak dapat melihatnya.', 'جس کمرے میں آپ ہیں اسے ایسے بیان کریں جیسے سننے والا اسے دیکھ نہیں سکتا۔'],
];
const UNIT: Record<string, string> = { mean_pause_s: 's', speech_ratio: '', wpm: '/min', ttr: '' };
const FEATURE: Record<string, [string, string, string]> = {
  mean_pause_s: ['Pause length', 'Tempoh jeda', 'وقفے کی لمبائی'], speech_ratio: ['Time spent speaking', 'Masa bertutur', 'بولنے کا وقت'],
  wpm: ['Speaking rate', 'Kadar pertuturan', 'بولنے کی رفتار'], ttr: ['Word variety', 'Kepelbagaian perkataan', 'الفاظ کا تنوع'],
};

export default function VoiceSense() {
  const { L, lang } = useL();
  const wide = useWide();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['voice'], queryFn: px.voice });
  const prompt = useMemo(() => PROMPTS[Math.floor(Math.random() * PROMPTS.length)], []);
  const mic = micAvailable();
  const [phase, setPhase] = useState<'idle' | 'rec' | 'review'>('idle');
  const [secs, setSecs] = useState(0);
  const [levels, setLevels] = useState<number[]>([]);
  const [feats, setFeats] = useState<VoiceFeatures | null>(null);
  const [text, setText] = useState('');
  const [mood, setMood] = useState<number | null>(null);
  const [energy, setEnergy] = useState<number | null>(null);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const rec = useRef<Recorder | null>(null);
  const started = useRef(0);
  const typedFrom = useRef(0);

  const stop = () => {
    if (!rec.current) return;
    const frames = rec.current.stop();
    rec.current = null;
    const f = analyse(frames);
    if (!f) {
      setError(L('We could not hear enough speech. Move closer to the microphone and speak for at least 10 seconds.', 'Kami tidak dapat mendengar pertuturan yang mencukupi. Dekatkan diri dengan mikrofon dan bercakap sekurang-kurangnya 10 saat.', 'کافی آواز سنائی نہیں دی۔ مائیک کے قریب ہو کر کم از کم ۱۰ سیکنڈ بولیں۔'));
      setPhase('idle');
      return;
    }
    setFeats(f); setPhase('review');
  };
  useEffect(() => {
    if (phase !== 'rec') return;
    const t = setInterval(() => {
      const s = (Date.now() - started.current) / 1000;
      setSecs(s);
      if (s >= MAX_S) stop();
    }, 200);
    return () => clearInterval(t);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);
  useEffect(() => () => { rec.current?.stop(); }, []);

  const start = async () => {
    setError(''); setSaved(false); setLevels([]); setSecs(0);
    try {
      rec.current = await startRecorder((rms) => setLevels((old) => [...old.slice(-47), rms]));
      started.current = Date.now();
      setPhase('rec');
    } catch {
      setError(L('The microphone is blocked. Allow microphone access for this page, or type your answer below.', 'Mikrofon disekat. Benarkan akses mikrofon untuk halaman ini, atau taip jawapan anda di bawah.', 'مائیک کی اجازت نہیں ملی۔ اس صفحے کو مائیک کی اجازت دیں، یا نیچے اپنا جواب لکھیں۔'));
    }
  };
  const save = async (features: Record<string, number>, source: 'mic' | 'typed') => {
    setSaving(true); setError('');
    try {
      const data = await px.voiceCheckin(features, mood, energy, source);
      qc.setQueryData(['voice'], data);
      qc.invalidateQueries({ queryKey: ['overview'] });
      setPhase('idle'); setFeats(null); setText(''); setMood(null); setEnergy(null); setSaved(true);
    } catch (e) { setError((e as Error).message); } finally { setSaving(false); }
  };
  const saveTyped = () => {
    const f = analyseText(text, typedFrom.current ? (Date.now() - typedFrom.current) / 1000 : 0);
    if (!f) { setError(L('Please write at least 12 words.', 'Sila tulis sekurang-kurangnya 12 perkataan.', 'براہِ کرم کم از کم ۱۲ الفاظ لکھیں۔')); return; }
    save({ ttr: f.ttr, duration_s: f.duration_s }, 'typed');
  };

  const peak = Math.max(0.02, ...levels);
  const scale = (label: string, value: number | null, onPick: (n: number) => void, lo: string, hi: string) => (
    <View style={{ marginTop: 12 }}>
      <Row style={{ justifyContent: 'space-between', marginBottom: 6 }}>
        <T v="caption" color={C.muted}>{label}</T>
        <T v="caption" color={C.faint}>{lo} → {hi}</T>
      </Row>
      <Row gap={8}>{[1, 2, 3, 4, 5].map((n) => <Chip key={n} label={String(n)} on={value === n} onPress={() => onPick(n)} />)}</Row>
    </View>
  );
  const moodPickers = (
    <>
      {scale(L('Mood today', 'Emosi hari ini', 'آج کا مزاج'), mood, setMood, L('low', 'rendah', 'کم'), L('great', 'hebat', 'بہترین'))}
      {scale(L('Energy today', 'Tenaga hari ini', 'آج کی توانائی'), energy, setEnergy, L('tired', 'letih', 'تھکا ہوا'), L('energetic', 'bertenaga', 'توانا'))}
    </>
  );

  const d = q.data;
  const recorder = (
    <Card pad={wide ? 22 : 18}>
      <T v="label" color={C.muted}>{L("Today's prompt", 'Soalan hari ini', 'آج کا سوال')}</T>
      <T v="h3" style={{ marginTop: 6 }}>{L(...prompt)}</T>

      {phase === 'idle' && mic ? (
        <View style={{ alignItems: 'center', marginTop: 18, gap: 10 }}>
          <Pressable onPress={start} testID="voice-start" accessibilityRole="button" accessibilityLabel="Start recording"
            style={({ pressed }) => ({ width: 92, height: 92, borderRadius: 46, backgroundColor: '#0EA5E9', alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.85 : 1 })}>
            <Icon name="mic" size={38} color={C.white} />
          </Pressable>
          <T v="small" color={C.muted} align="center">{L(`Tap and speak for up to ${MAX_S} seconds`, `Ketik dan bercakap sehingga ${MAX_S} saat`, `دبائیں اور ${MAX_S} سیکنڈ تک بولیں`)}</T>
        </View>
      ) : null}

      {phase === 'rec' ? (
        <View style={{ marginTop: 16, gap: 12 }}>
          <Row gap={3} style={{ height: 64, alignItems: 'center', justifyContent: 'center' }}>
            {Array.from({ length: 48 }, (_, i) => {
              const v = levels[levels.length - 48 + i] ?? 0;
              return <View key={i} style={{ width: 4, borderRadius: 2, height: 4 + Math.min(1, v / peak) * 58, backgroundColor: '#0EA5E9', opacity: v ? 1 : 0.25 }} />;
            })}
          </Row>
          <Row style={{ justifyContent: 'space-between' }}>
            <Pill label={L('Listening', 'Mendengar', 'سن رہے ہیں')} fg={C.critInk} bg={C.critBg} dot={C.crit} />
            <T v="bodyStrong" style={{ fontVariant: ['tabular-nums'] }}>0:{String(Math.floor(secs)).padStart(2, '0')} / 0:{MAX_S}</T>
          </Row>
          <Button title={secs < MIN_S ? L(`Keep going (${Math.ceil(MIN_S - secs)} s)`, `Teruskan (${Math.ceil(MIN_S - secs)} s)`, `جاری رکھیں (${Math.ceil(MIN_S - secs)} س)`) : L('Stop', 'Berhenti', 'روکیں')}
            icon="stop" kind="secondary" disabled={secs < MIN_S} onPress={stop} />
        </View>
      ) : null}

      {phase === 'review' && feats ? (
        <View style={{ marginTop: 14 }}>
          <Notice tone="ok" icon="shield" text={L('Measured on this device. The recording has already been discarded.', 'Diukur pada peranti ini. Rakaman telah dibuang.', 'پیمائش اسی آلے پر ہوئی۔ ریکارڈنگ پہلے ہی حذف ہو چکی ہے۔')} />
          <View style={{ marginTop: 10 }}>
            <Grid gap={8}>
              <Stat label={L('Spoke for', 'Bercakap selama', 'بولنے کا دورانیہ')} value={String(feats.duration_s)} unit="s" />
              <Stat label={L(...FEATURE.speech_ratio)} value={`${Math.round(feats.speech_ratio * 100)}`} unit="%" />
              <Stat label={L('Pauses', 'Jeda', 'وقفے')} value={String(feats.pause_count)} sub={`${feats.mean_pause_s} s ${L('average', 'purata', 'اوسط')}`} />
              <Stat label={L(...FEATURE.wpm)} value={`~${feats.wpm}`} unit={L('words/min', 'pkt/min', 'الفاظ/منٹ')} sub={L('estimate', 'anggaran', 'اندازہ')} />
            </Grid>
          </View>
          {moodPickers}
          <Row gap={10} style={{ marginTop: 16 }}>
            <Button title={L('Discard', 'Buang', 'مسترد کریں')} kind="secondary" size="md" onPress={() => { setPhase('idle'); setFeats(null); }} style={{ flex: 1 }} />
            <Button title={L('Save check-in', 'Simpan semakan', 'جانچ محفوظ کریں')} icon="check" size="md" loading={saving} style={{ flex: 1.4 }}
              onPress={() => save({ ...feats }, 'mic')} />
          </Row>
        </View>
      ) : null}

      {phase === 'idle' && !mic ? (
        <View style={{ marginTop: 14 }}>
          <Notice icon="info" text={L('Microphone analysis runs in the web app (in Chrome, Edge or Safari on a secure address). Here, type or dictate your answer instead: we measure word variety only.',
            'Analisis mikrofon berjalan dalam aplikasi web. Di sini, taip atau rencanakan jawapan anda: kami mengukur kepelbagaian perkataan sahaja.',
            'مائیک کا تجزیہ ویب ایپ میں چلتا ہے۔ یہاں اپنا جواب لکھیں یا بول کر لکھوائیں: ہم صرف الفاظ کا تنوع ناپتے ہیں۔')} />
          <Input value={text} multiline placeholder={L('Write your answer here…', 'Tulis jawapan anda di sini…', 'اپنا جواب یہاں لکھیں…')} style={{ marginTop: 10 }}
            onChangeText={(v) => { if (!typedFrom.current) typedFrom.current = Date.now(); setText(v); }} />
          {moodPickers}
          <Button title={L('Save check-in', 'Simpan semakan', 'جانچ محفوظ کریں')} icon="check" size="md" loading={saving} onPress={saveTyped} style={{ marginTop: 16 }} />
        </View>
      ) : null}

      {error ? <View style={{ marginTop: 12 }}><Notice tone="warn" icon="alert" text={error} /></View> : null}
      {saved ? <View style={{ marginTop: 12 }}><Notice tone="ok" icon="check" text={L('Saved. Come back tomorrow: trends need regular check-ins.', 'Disimpan. Kembali esok: trend memerlukan semakan berkala.', 'محفوظ ہو گیا۔ کل دوبارہ آئیں: رجحان کے لیے باقاعدہ جانچ ضروری ہے۔')} /> </View> : null}
    </Card>
  );

  const featureCard = (f: VoiceFeature) => {
    const series = (d?.series ?? []).map((s) => (typeof s[f.key] === 'number' ? (s[f.key] as number) : null));
    const has = series.filter((v) => v != null).length;
    return (
      <Card key={f.key} pad={16} style={{ flexGrow: 1, flexBasis: wide ? '46%' : '100%', minWidth: 0 }}>
        <Row style={{ justifyContent: 'space-between', marginBottom: 4 }}>
          <T v="bodyStrong">{L(...(FEATURE[f.key] ?? [f.label, f.label, f.label]))}</T>
          {f.flag === 'changed' ? <Pill label={L('Changed', 'Berubah', 'تبدیلی')} fg={C.warnInk} bg={C.warnBg} dot={C.warn} />
            : f.flag === 'steady' ? <Pill label={L('Steady', 'Stabil', 'مستحکم')} fg={C.okInk} bg={C.okBg} dot={C.ok} />
              : <Pill label={L('Building baseline', 'Membina garis dasar', 'بنیاد بن رہی ہے')} fg={C.reviewInk} bg={C.reviewBg} dot={C.review} />}
        </Row>
        <T v="caption" color={C.muted} style={{ marginBottom: 8 }}>
          {f.recent != null ? `${L('This week', 'Minggu ini', 'اس ہفتے')} ${f.recent}${UNIT[f.key] ?? ''}` : L('No data this week', 'Tiada data minggu ini', 'اس ہفتے کوئی ڈیٹا نہیں')}
          {f.baseline != null ? ` · ${L('baseline', 'garis dasar', 'معمول')} ${f.baseline}${UNIT[f.key] ?? ''}` : ''}
        </T>
        {has > 1 ? <Series values={series} baseline={f.baseline} color="#0EA5E9" height={110} baselineLabel={L('baseline', 'garis dasar', 'معمول')}
          labels={[fmtDate(d!.series[0].day, lang, 'day'), fmtDate(d!.series[d!.series.length - 1].day, lang, 'day')]} /> : null}
      </Card>
    );
  };

  return (
    <Screen bottomPad={60} header={<ModuleHeader k="voice" note={L('Looks at how you speak (pauses, pace), never at what you say. A wellness signal, not a diagnosis.', 'Melihat cara anda bertutur (jeda, rentak), bukan isi pertuturan. Bukan diagnosis.', 'یہ دیکھتا ہے کہ آپ کیسے بولتے ہیں (وقفے، رفتار)، یہ نہیں کہ کیا کہتے ہیں۔ یہ تشخیص نہیں۔')} />}>
      {q.isLoading ? <Loading /> : q.isError || !d ? <ErrorCard message={(q.error as Error)?.message ?? ''} onRetry={() => q.refetch()} /> : (
        <>
          <Cols ratio={1.3} stackGap={0} style={{ marginTop: 4 }}
            left={<View><SectionTitle icon="mic">{L('Voice check-in', 'Semakan suara', 'آواز کی جانچ')}</SectionTitle>{recorder}</View>}
            right={
              <View>
                <SectionTitle icon="shield">{L('Privacy', 'Privasi', 'رازداری')}</SectionTitle>
                <Card pad={16}>
                  {[
                    L('Your voice is analysed on this device.', 'Suara anda dianalisis pada peranti ini.', 'آپ کی آواز کا تجزیہ اسی آلے پر ہوتا ہے۔'),
                    L('The recording is discarded as soon as you stop.', 'Rakaman dibuang sebaik sahaja anda berhenti.', 'رکتے ہی ریکارڈنگ حذف کر دی جاتی ہے۔'),
                    L('Only a few numbers are saved: pause length, pace, time speaking.', 'Hanya beberapa nombor disimpan: tempoh jeda, rentak, masa bertutur.', 'صرف چند اعداد محفوظ ہوتے ہیں: وقفے، رفتار، بولنے کا وقت۔'),
                    L('No speech-to-text service is used, so no one reads your words.', 'Tiada perkhidmatan pertuturan-ke-teks digunakan.', 'کوئی اسپیچ ٹو ٹیکسٹ سروس استعمال نہیں ہوتی۔'),
                  ].map((line) => (
                    <Row key={line} gap={10} center={false} style={{ paddingVertical: 5 }}>
                      <View style={{ marginTop: 2 }}><Icon name="check" size={15} color={C.ok} strokeWidth={2.6} /></View>
                      <T v="small" color={C.ink2} style={{ flex: 1 }}>{line}</T>
                    </Row>
                  ))}
                </Card>
                <View style={{ marginTop: 12 }}>
                  <Grid>
                    <Stat icon="mic" color="#0EA5E9" label={L('Check-ins', 'Semakan', 'جانچ')} value={String(d.count)} />
                    <Stat icon="heart" color={C.crit} label={L('Mood this week', 'Emosi minggu ini', 'اس ہفتے کا مزاج')} value={d.mood_week != null ? String(d.mood_week) : '–'} unit="/ 5" />
                  </Grid>
                </View>
              </View>
            } />

          <SectionTitle icon="chart">{L('Compared with your own baseline', 'Berbanding garis dasar anda sendiri', 'آپ کے اپنے معمول کے مقابلے میں')}</SectionTitle>
          {d.count ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>{d.features.map(featureCard)}</View>
            : <Card><T v="small" color={C.muted}>{L('Your trends appear after your first few check-ins.', 'Trend anda muncul selepas beberapa semakan pertama.', 'پہلی چند جانچوں کے بعد آپ کے رجحانات یہاں نظر آئیں گے۔')}</T></Card>}
          <T v="caption" color={C.faint} style={{ marginTop: 16, borderRadius: R.sm }}>
            {L('Speech timing changes with tiredness, mood, a cold or a noisy room. A flagged change means "different from your usual", nothing more. Speaking rate is an estimate from loudness peaks. Research prototype, not clinically validated.',
              'Pemasaan pertuturan berubah mengikut keletihan, emosi, selesema atau bilik yang bising. Perubahan yang ditanda hanya bermaksud "berbeza daripada kebiasaan anda". Prototaip penyelidikan, belum disahkan secara klinikal.',
              'تھکن، مزاج، نزلہ یا شور سے بولنے کا انداز بدل جاتا ہے۔ نشان زد تبدیلی کا مطلب صرف "آپ کے معمول سے مختلف" ہے۔ یہ تحقیقی پروٹوٹائپ ہے، طبی طور پر تصدیق شدہ نہیں۔')}
          </T>
        </>
      )}
    </Screen>
  );
}
