import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { View } from 'react-native';

import { GameRunner } from '@/components/GameRunner';
import { TASK_INFO } from '@/components/games';
import { Icon } from '@/components/Icon';
import { FlagPill, Grid, ModuleHeader, Notice, Segmented, Series, Stat } from '@/components/module';
import { Button, Card, Cols, ErrorCard, IconBubble, Loading, Row, Screen, SectionTitle, T } from '@/components/ui';
import { fmtDate } from '@/lib/format';
import { useWide } from '@/lib/layout';
import { MindMode, px, TaskKey, useL } from '@/lib/phases';
import { C } from '@/lib/theme';

const CORE: TaskKey[] = ['recall', 'pattern', 'stroop', 'trails'];

export default function MindCheck() {
  const { L, lang } = useL();
  const wide = useWide();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['mind'], queryFn: px.mind });
  const [queue, setQueue] = useState<TaskKey[] | null>(null);
  const d = q.data;

  if (queue && d) return <GameRunner queue={queue} mode={d.mode} onClose={() => setQueue(null)} />;

  const setMode = async (mode: MindMode) => {
    qc.setQueryData(['mind'], (old: typeof d) => (old ? { ...old, mode } : old));
    await px.mindMode(mode);
    qc.invalidateQueries({ queryKey: ['mind'] });
  };
  const todo = d ? CORE.filter((t) => !d.done_today.includes(t)) : [];
  const tasks = d ? d.tasks.filter((t) => t.task !== 'palace') : [];
  const building = tasks.some((t) => t.sessions > 0 && t.flag === 'building');
  const maxBaseDays = Math.max(0, ...tasks.map((t) => t.baseline_days ?? 0));

  return (
    <Screen header={<ModuleHeader k="mind" note={L('Compares you with yourself over time. A wellness check, not a medical test.', 'Membandingkan anda dengan diri sendiri dari semasa ke semasa. Bukan ujian perubatan.', 'وقت کے ساتھ آپ کا موازنہ خود آپ سے۔ یہ طبی ٹیسٹ نہیں۔')} />}>
      {q.isLoading ? <Loading /> : q.isError || !d ? <ErrorCard message={(q.error as Error)?.message ?? ''} onRetry={() => q.refetch()} /> : (
        <>
          <View style={{ marginTop: 18 }}>
            <Grid>
              <Stat icon="flame" color={C.high} label={L('Streak', 'Hari berturut', 'تسلسل')} value={String(d.streak)} unit={L('days', 'hari', 'دن')} />
              <Stat icon="check" color={C.ok} label={L('Sessions', 'Sesi', 'سیشن')} value={String(d.total_sessions)} />
              <Stat icon="brain" color={C.violet} label={L('Cognition pillar', 'Tonggak kognisi', 'ذہنی ستون')} value={d.pillar != null ? String(Math.round(d.pillar)) : '–'} unit="/ 100" />
            </Grid>
          </View>

          <Cols ratio={1.25} stackGap={0}
            left={
              <View>
                <SectionTitle icon="clock" right={<T v="caption" color={C.muted}>{CORE.length - todo.length} / {CORE.length} {L('done', 'selesai', 'مکمل')}</T>}>
                  {L("Today's check-in", 'Semakan hari ini', 'آج کی جانچ')}
                </SectionTitle>
                <Card pad={16}>
                  {tasks.map((t, i) => {
                    const info = TASK_INFO[t.task];
                    const doneToday = d.done_today.includes(t.task);
                    return (
                      <View key={t.task}>
                        {i ? <View style={{ height: 1, backgroundColor: C.line, marginVertical: 10 }} /> : null}
                        <Row gap={12}>
                          <IconBubble name={info.icon} color={info.color} bg={info.tint} size={44} />
                          <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
                            <Row gap={6}>
                              <T v="bodyStrong">{L(...info.title)}</T>
                              {doneToday ? <Icon name="check" size={16} color={C.ok} strokeWidth={2.6} /> : null}
                            </Row>
                            <Row gap={8} style={{ flexWrap: 'wrap' }}>
                              <T v="caption" color={C.muted}>{t.label}{t.now != null ? ` · ${Math.round(t.now)}` : ''}</T>
                              {t.sessions ? <FlagPill flag={t.flag} /> : null}
                            </Row>
                          </View>
                          <Button title={doneToday ? L('Again', 'Lagi', 'دوبارہ') : L('Start', 'Mula', 'شروع')} size="sm" kind={doneToday ? 'secondary' : 'primary'}
                            onPress={() => setQueue([t.task])} />
                        </Row>
                      </View>
                    );
                  })}
                  <Button title={todo.length ? L(`Start all ${todo.length} tasks`, `Mulakan kesemua ${todo.length} tugasan`, `تمام ${todo.length} ٹاسک شروع کریں`) : L('All done for today', 'Selesai untuk hari ini', 'آج کا کام مکمل')}
                    icon={todo.length ? 'play' : 'check'} disabled={!todo.length} onPress={() => setQueue(todo)} style={{ marginTop: 16 }} />
                </Card>
              </View>
            }
            right={
              <View>
                <SectionTitle icon="user">{L('Pace', 'Rentak', 'رفتار')}</SectionTitle>
                <Card pad={16}>
                  <Segmented value={d.mode} onChange={setMode} options={[
                    { key: 'student', label: L('Student', 'Pelajar', 'طالب علم') }, { key: 'standard', label: L('Standard', 'Biasa', 'عام') }, { key: 'senior', label: '50+' }]} />
                  <T v="small" color={C.muted} style={{ marginTop: 10 }}>
                    {d.mode === 'senior' ? L('Slower pace, fewer items and larger steps. Scores allow for the slower pace.', 'Rentak lebih perlahan dan item lebih sedikit. Skor mengambil kira rentak ini.', 'آہستہ رفتار اور کم اشیاء۔ اسکور میں اس کا خیال رکھا جاتا ہے۔')
                      : d.mode === 'student' ? L('Faster pace and longer lists, for exam-season focus tracking.', 'Rentak lebih pantas dan senarai lebih panjang.', 'تیز رفتار اور لمبی فہرستیں۔')
                        : L('The default pace for most adults.', 'Rentak lalai untuk kebanyakan orang dewasa.', 'زیادہ تر بالغوں کے لیے معمول کی رفتار۔')}
                  </T>
                </Card>
                <View style={{ height: 14 }} />
                {building || !d.total_sessions ? (
                  <Notice icon="clock" title={L(`Baseline: day ${Math.min(maxBaseDays, d.baseline_days_needed)} of ${d.baseline_days_needed}`, `Garis dasar: hari ${Math.min(maxBaseDays, d.baseline_days_needed)} daripada ${d.baseline_days_needed}`, `بنیاد: دن ${Math.min(maxBaseDays, d.baseline_days_needed)} از ${d.baseline_days_needed}`)}
                    text={L('For the first 14 days we only learn what is normal for you. Nothing is flagged until then.', 'Untuk 14 hari pertama, kami hanya mempelajari tahap biasa anda.', 'پہلے ۱۴ دن ہم صرف آپ کا معمول جانتے ہیں۔ اس دوران کوئی تبدیلی نشان زد نہیں ہوتی۔')} />
                ) : (
                  <Notice tone="ok" icon="shield" text={L('Your baseline is set. A change is only flagged when a whole week sits well outside your own normal range.', 'Garis dasar anda telah ditetapkan. Perubahan hanya ditanda apabila seminggu penuh berada jauh di luar julat biasa anda.', 'آپ کی بنیاد طے ہو چکی ہے۔ تبدیلی تبھی نشان زد ہوتی ہے جب پورا ہفتہ آپ کے معمول سے واضح طور پر ہٹ کر ہو۔')} />
                )}
              </View>
            } />

          <SectionTitle icon="chart">{L('Your trends', 'Trend anda', 'آپ کے رجحانات')}</SectionTitle>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
            {tasks.map((t) => {
              const info = TASK_INFO[t.task];
              return (
                <Card key={t.task} pad={16} style={{ flexGrow: 1, flexBasis: wide ? '46%' : '100%', minWidth: 0 }}>
                  <Row style={{ justifyContent: 'space-between', marginBottom: 10 }}>
                    <Row gap={8}><Icon name={info.icon} size={17} color={info.color} /><T v="bodyStrong">{t.label}</T></Row>
                    {t.sessions ? <FlagPill flag={t.flag} /> : null}
                  </Row>
                  {t.history.length > 1 ? (
                    <Series values={t.history.map((h) => h.score)} color={info.color} baseline={t.baseline?.mean} min={0} max={100} height={130}
                      baselineLabel={L('baseline', 'garis dasar', 'معمول')}
                      labels={[fmtDate(t.history[0].day, lang, 'day'), fmtDate(t.history[t.history.length - 1].day, lang, 'day')]} />
                  ) : <T v="small" color={C.muted}>{L('Do this task on two different days to see a trend.', 'Lakukan tugasan ini pada dua hari berbeza untuk melihat trend.', 'رجحان دیکھنے کے لیے یہ ٹاسک دو مختلف دن کریں۔')}</T>}
                </Card>
              );
            })}
          </View>
          <T v="caption" color={C.faint} style={{ marginTop: 16 }}>
            {L(`Scores are 0 to 100 and compare you only with yourself. Phone and computer keep separate baselines, because screens and input differ. Score version ${d.score_version}. These tasks are prototypes and have not been clinically validated.`,
              `Skor ialah 0 hingga 100 dan hanya membandingkan anda dengan diri sendiri. Telefon dan komputer mempunyai garis dasar berasingan. Versi skor ${d.score_version}. Tugasan ini ialah prototaip dan belum disahkan secara klinikal.`,
              `اسکور ۰ سے ۱۰۰ تک ہیں اور صرف آپ کا اپنے آپ سے موازنہ کرتے ہیں۔ فون اور کمپیوٹر کی بنیادیں الگ ہیں۔ اسکور ورژن ${d.score_version}۔ یہ ٹاسک پروٹوٹائپ ہیں اور طبی طور پر تصدیق شدہ نہیں۔`)}
          </T>
        </>
      )}
    </Screen>
  );
}
