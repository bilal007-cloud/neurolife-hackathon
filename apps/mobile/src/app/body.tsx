import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { View } from 'react-native';

import { Breathing } from '@/components/Breathing';
import { Bars, Chip, go, Grid, Input, ModuleHeader, Notice, Stat, Stepper } from '@/components/module';
import { Button, Card, Cols, ErrorCard, Loading, Pill, Row, Screen, SectionTitle, T } from '@/components/ui';
import { useWide } from '@/lib/layout';
import { BodySummary, px, useL } from '@/lib/phases';
import { C } from '@/lib/theme';

const NUDGE: Record<string, { icon: 'moon' | 'brain' | 'steps' | 'wind'; t: [string, string, string] }> = {
  wind_down: { icon: 'moon', t: ["Protect tonight's sleep", 'Lindungi tidur malam ini', 'آج رات کی نیند کا خیال رکھیں'] },
  sleep_link: { icon: 'brain', t: ['Sleep shows up in your scores', 'Tidur mempengaruhi skor anda', 'نیند کا اثر آپ کے اسکور میں نظر آتا ہے'] },
  walk: { icon: 'steps', t: ['Add a short walk', 'Tambah berjalan kaki sebentar', 'تھوڑی سی چہل قدمی شامل کریں'] },
  breathe: { icon: 'wind', t: ['Take two minutes to breathe', 'Ambil dua minit untuk bernafas', 'دو منٹ سانس کی مشق کریں'] },
};

export default function BodySync() {
  const { L } = useL();
  const wide = useWide();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['body'], queryFn: px.body });
  const [sleep, setSleep] = useState(7);
  const [steps, setSteps] = useState('');
  const [stress, setStress] = useState<number | null>(null);
  const [busy, setBusy] = useState<'log' | 'sync' | null>(null);
  const [msg, setMsg] = useState('');
  const d = q.data;

  const done = (data: BodySummary, text: string) => {
    qc.setQueryData(['body'], data);
    qc.invalidateQueries({ queryKey: ['overview'] });
    qc.invalidateQueries({ queryKey: ['risk'] });
    setMsg(text);
  };
  const log = async () => {
    setBusy('log');
    try {
      const n = parseInt(steps.replace(/\D/g, ''), 10);
      done(await px.bodyLog({ sleep_hours: sleep, ...(Number.isFinite(n) ? { steps: n } : {}), ...(stress ? { stress } : {}) }),
        L('Saved for today.', 'Disimpan untuk hari ini.', 'آج کے لیے محفوظ ہو گیا۔'));
    } catch (e) { setMsg((e as Error).message); } finally { setBusy(null); }
  };
  const sync = async () => {
    setBusy('sync');
    try {
      const r = await px.bodySync();
      done(r, r.added ? L(`Synced ${r.added} day(s) from the simulated watch.`, `${r.added} hari disegerakkan daripada jam simulasi.`, `فرضی گھڑی سے ${r.added} دن سنک ہوئے۔`)
        : L('Already up to date.', 'Sudah dikemas kini.', 'پہلے سے تازہ ہے۔'));
    } catch (e) { setMsg((e as Error).message); } finally { setBusy(null); }
  };
  const fmt = (v: number | null, digits = 1) => (v == null ? '–' : digits ? String(v) : Math.round(v).toLocaleString());
  const days = d?.days.slice(-14) ?? [];
  const w = d?.week, p = d?.previous_week;
  const diff = (a: number | null | undefined, b: number | null | undefined, unit: string, digits = 1) =>
    a == null || b == null ? undefined : `${a - b >= 0 ? '+' : ''}${digits ? (a - b).toFixed(1) : Math.round(a - b).toLocaleString()}${unit} ${L('vs last week', 'berbanding minggu lepas', 'پچھلے ہفتے سے')}`;

  return (
    <Screen bottomPad={60} header={<ModuleHeader k="body" note={L('In this prototype the watch is simulated. What you log by hand is real and is used in your score.', 'Dalam prototaip ini, jam tangan adalah simulasi. Data yang anda catat sendiri adalah sebenar.', 'اس پروٹوٹائپ میں گھڑی فرضی ہے۔ جو آپ خود درج کریں وہ اصل ہے اور اسکور میں شامل ہوتا ہے۔')} />}>
      {q.isLoading ? <Loading /> : q.isError || !d || !w ? <ErrorCard message={(q.error as Error)?.message ?? ''} onRetry={() => q.refetch()} /> : (
        <>
          <View style={{ marginTop: 18 }}>
            <Grid>
              <Stat icon="moon" color="#6366F1" label={L('Sleep, 7-day average', 'Tidur, purata 7 hari', 'نیند، ۷ دن کا اوسط')} value={fmt(w.sleep_hours)} unit="h" sub={diff(w.sleep_hours, p?.sleep_hours, ' h')} />
              <Stat icon="steps" color={C.ok} label={L('Steps a day', 'Langkah sehari', 'روزانہ قدم')} value={fmt(w.steps, 0)} sub={diff(w.steps, p?.steps, '', 0)} />
              <Stat icon="heart" color={C.crit} label={L('Resting heart rate', 'Kadar jantung rehat', 'آرام کی دھڑکن')} value={fmt(w.resting_hr, 0)} unit="bpm" />
              <Stat icon="activity" color={C.teal} label={L('Heart-rate variability', 'Kebolehubahan kadar jantung', 'دھڑکن کا تغیر')} value={fmt(w.hrv_ms, 0)} unit="ms" />
              <Stat icon="wind" color={C.high} label={L('Stress', 'Tekanan', 'دباؤ')} value={fmt(w.stress)} unit="/ 5" />
            </Grid>
          </View>

          <Cols ratio={1.35} stackGap={0}
            left={
              <View>
                <SectionTitle icon="moon">{L('Sleep, last 14 nights', 'Tidur, 14 malam lepas', 'نیند، پچھلی ۱۴ راتیں')}</SectionTitle>
                <Card pad={16}>
                  {days.length ? <Bars values={days.map((x) => x.sleep_hours)} target={7} max={10} color="#6366F1" lowBelow={6.5} lowColor={C.warn} height={130} />
                    : <T v="small" color={C.muted}>{L('No sleep data yet. Log last night below, or sync the simulated watch.', 'Belum ada data tidur. Catat di bawah, atau segerakkan jam simulasi.', 'ابھی نیند کا ڈیٹا نہیں۔ نیچے درج کریں یا فرضی گھڑی سنک کریں۔')}</T>}
                  <Row gap={14} style={{ marginTop: 10, flexWrap: 'wrap' }}>
                    <Row gap={6}><View style={{ width: 10, height: 10, borderRadius: 3, backgroundColor: '#6366F1' }} /><T v="caption" color={C.muted}>{L('6.5 h or more', '6.5 j atau lebih', '۶.۵ گھنٹے یا زیادہ')}</T></Row>
                    <Row gap={6}><View style={{ width: 10, height: 10, borderRadius: 3, backgroundColor: C.warn }} /><T v="caption" color={C.muted}>{L('Short night', 'Tidur singkat', 'کم نیند')}</T></Row>
                    <T v="caption" color={C.faint}>- - {L('7 h target', 'sasaran 7 j', 'ہدف ۷ گھنٹے')}</T>
                  </Row>
                </Card>
                <SectionTitle icon="steps">{L('Steps, last 14 days', 'Langkah, 14 hari lepas', 'قدم، پچھلے ۱۴ دن')}</SectionTitle>
                <Card pad={16}>
                  {days.length ? <Bars values={days.map((x) => x.steps)} target={8000} color={C.ok} height={110} /> : <T v="small" color={C.muted}>–</T>}
                  <T v="caption" color={C.faint} style={{ marginTop: 8 }}>- - {L('8,000 step target', 'sasaran 8,000 langkah', 'ہدف ۸٬۰۰۰ قدم')}</T>
                </Card>
                {d.sleep_link ? (
                  <>
                    <SectionTitle icon="brain">{L('Sleep and your MindCheck scores', 'Tidur dan skor MindCheck anda', 'نیند اور آپ کے MindCheck اسکور')}</SectionTitle>
                    <Card pad={18}>
                      <Row gap={12}>
                        <View style={{ flex: 1 }}>
                          <T v="caption" color={C.muted}>{L('After 7+ hours', 'Selepas 7+ jam', '۷+ گھنٹے کے بعد')}</T>
                          <T v="num" color={C.okInk}>{d.sleep_link.after_good}</T>
                        </View>
                        <View style={{ flex: 1 }}>
                          <T v="caption" color={C.muted}>{L('After under 6.5 hours', 'Selepas kurang 6.5 jam', '۶.۵ گھنٹے سے کم کے بعد')}</T>
                          <T v="num" color={C.warnInk}>{d.sleep_link.after_short}</T>
                        </View>
                        <Pill label={`r = ${d.sleep_link.r}`} fg={C.reviewInk} bg={C.reviewBg} />
                      </Row>
                      <T v="small" color={C.ink2} style={{ marginTop: 10 }}>
                        {L(`Across ${d.sleep_link.n} days, your average MindCheck score was ${d.sleep_link.diff} points higher after a full night.`, `Sepanjang ${d.sleep_link.n} hari, purata skor MindCheck anda ${d.sleep_link.diff} mata lebih tinggi selepas tidur yang cukup.`, `${d.sleep_link.n} دنوں میں، پوری نیند کے بعد آپ کا اوسط MindCheck اسکور ${d.sleep_link.diff} پوائنٹ زیادہ رہا۔`)}
                      </T>
                      <T v="caption" color={C.faint} style={{ marginTop: 6 }}>{L('A pattern in your own data. It shows a link, not a cause.', 'Corak dalam data anda sendiri. Ia menunjukkan kaitan, bukan punca.', 'یہ آپ کے اپنے ڈیٹا کا ایک نمونہ ہے۔ یہ تعلق دکھاتا ہے، وجہ نہیں۔')}</T>
                    </Card>
                  </>
                ) : null}
              </View>
            }
            right={
              <View>
                {d.nudges.length ? (
                  <>
                    <SectionTitle icon="sparkle">{L('Suggestions', 'Cadangan', 'تجاویز')}</SectionTitle>
                    <View style={{ gap: 8 }}>
                      {d.nudges.map((n) => (
                        <Notice key={n.key} icon={NUDGE[n.key]?.icon ?? 'sparkle'} title={NUDGE[n.key] ? L(...NUDGE[n.key].t) : n.title} text={n.text} />
                      ))}
                      {d.nudges.some((n) => n.key === 'wind_down') ? <Button title={L('Open Wind-down scene', 'Buka mod Wind-down', 'وائنڈ ڈاؤن سین کھولیں')} kind="secondary" size="sm" icon="wifi" onPress={() => go('/home-aware')} /> : null}
                    </View>
                  </>
                ) : null}
                <SectionTitle icon="plus">{L('Log today', 'Catat hari ini', 'آج کا اندراج')}</SectionTitle>
                <Card pad={16}>
                  <T v="caption" color={C.muted} style={{ marginBottom: 6 }}>{L('Sleep last night', 'Tidur malam tadi', 'گزشتہ رات کی نیند')}</T>
                  <Stepper value={sleep} onChange={setSleep} min={3} max={11} step={0.5} unit="h" />
                  <T v="caption" color={C.muted} style={{ marginTop: 12, marginBottom: 6 }}>{L('Steps so far (optional)', 'Langkah setakat ini (pilihan)', 'اب تک کے قدم (اختیاری)')}</T>
                  <Input value={steps} onChangeText={setSteps} keyboardType="numeric" placeholder="6500" maxLength={6} />
                  <T v="caption" color={C.muted} style={{ marginTop: 12, marginBottom: 6 }}>{L('Stress today, 1 calm to 5 very stressed (optional)', 'Tekanan hari ini, 1 tenang hingga 5 sangat tertekan', 'آج کا دباؤ، ۱ پرسکون سے ۵ شدید')}</T>
                  <Row gap={8}>{[1, 2, 3, 4, 5].map((n) => <Chip key={n} label={String(n)} on={stress === n} onPress={() => setStress(stress === n ? null : n)} />)}</Row>
                  <Button title={d.logged_today ? L('Update today', 'Kemas kini hari ini', 'آج کا اندراج بدلیں') : L('Save', 'Simpan', 'محفوظ کریں')} icon="check" size="md" loading={busy === 'log'} onPress={log} style={{ marginTop: 16 }} />
                  <View style={{ height: 1, backgroundColor: C.line, marginVertical: 14 }} />
                  <Button title={L('Sync simulated watch', 'Segerakkan jam simulasi', 'فرضی گھڑی سنک کریں')} icon="refresh" kind="secondary" size="md" loading={busy === 'sync'} onPress={sync} />
                  <T v="caption" color={C.faint} style={{ marginTop: 8 }}>
                    {L('Stands in for Apple Health and Health Connect. It fills empty days with made-up readings so you can see how this screen behaves.', 'Menggantikan Apple Health dan Health Connect. Ia mengisi hari kosong dengan bacaan rekaan.', 'یہ Apple Health اور Health Connect کی جگہ ہے۔ خالی دنوں کو فرضی اعداد سے بھرتا ہے تاکہ آپ اسکرین کا برتاؤ دیکھ سکیں۔')}
                  </T>
                  {msg ? <View style={{ marginTop: 10 }}><Notice tone="ok" icon="check" text={msg} /></View> : null}
                </Card>
                <SectionTitle icon="wind">{L('Guided breathing', 'Pernafasan berpandu', 'سانس کی رہنمائی')}</SectionTitle>
                <Card pad={wide ? 22 : 18}><Breathing /></Card>
              </View>
            } />
          <T v="caption" color={C.faint} style={{ marginTop: 16 }}>
            {L(`Data sources so far: ${d.sources.join(', ') || 'none'}. Wellness information only.`, `Sumber data setakat ini: ${d.sources.join(', ') || 'tiada'}. Maklumat kesejahteraan sahaja.`, `اب تک کے ڈیٹا ذرائع: ${d.sources.join(', ') || 'کوئی نہیں'}۔ صرف عمومی صحت کی معلومات۔`)}
          </T>
        </>
      )}
    </Screen>
  );
}
