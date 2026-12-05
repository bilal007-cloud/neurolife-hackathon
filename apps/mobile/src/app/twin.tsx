import { useQuery } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';

import { Bar, Grid, ModuleHeader, Notice, Series, Stat, Stepper, Toggle } from '@/components/module';
import { Button, Card, Cols, ErrorCard, Loading, Pill, Row, Screen, SectionTitle, T } from '@/components/ui';
import { Federated, px, Twin, useL } from '@/lib/phases';
import { C, F } from '@/lib/theme';

const LEVER: Record<string, [string, string, string]> = {
  sleep_hours: ['Sleep each night', 'Tidur setiap malam', 'ہر رات کی نیند'], steps: ['Steps each day', 'Langkah setiap hari', 'روزانہ قدم'],
  ldl: ['LDL cholesterol back in range', 'Kolesterol LDL kembali dalam julat', 'ایل ڈی ایل کولیسٹرول معمول پر'], diabetes: ['HbA1c back in range', 'HbA1c kembali dalam julat', 'HbA1c معمول پر'],
  hearing: ['Hearing loss treated', 'Masalah pendengaran dirawat', 'سماعت کی کمی کا علاج'], hypertension: ['Blood pressure controlled', 'Tekanan darah terkawal', 'بلڈ پریشر قابو میں'],
  social: ['Social contact most days', 'Hubungan sosial hampir setiap hari', 'تقریباً روزانہ سماجی رابطہ'], smoking: ['Stopped smoking', 'Berhenti merokok', 'تمباکو نوشی ترک'],
  vision: ['Vision corrected', 'Penglihatan dibetulkan', 'نظر کی درستی'], depression: ['Low mood treated', 'Kemurungan dirawat', 'اداسی کا علاج'],
};
const PILLAR: Record<string, [string, string, string]> = {
  cognition: ['Thinking tests', 'Ujian minda', 'ذہنی ٹیسٹ'], labs: ['Lab factors', 'Faktor makmal', 'لیب کے عوامل'], sleep: ['Sleep', 'Tidur', 'نیند'],
  activity: ['Activity', 'Aktiviti', 'سرگرمی'], voice: ['Voice', 'Suara', 'آواز'], factors: ['Risk factors', 'Faktor risiko', 'خطرے کے عوامل'],
};

export default function DigitalTwin() {
  const { L } = useL();
  const q = useQuery({ queryKey: ['twin'], queryFn: px.twin });
  const [changes, setChanges] = useState<Record<string, number | boolean>>({});
  const [sim, setSim] = useState<Twin | null>(null);
  const [fed, setFed] = useState<Federated | null>(null);
  const [fedBusy, setFedBusy] = useState(false);
  const seq = useRef(0);
  const base = q.data;
  const d = sim ?? base;

  useEffect(() => {
    if (!base) return;
    if (!Object.keys(changes).length) { setSim(null); return; }
    const id = ++seq.current;
    const t = setTimeout(async () => {
      try { const r = await px.twinSim(changes); if (id === seq.current) setSim(r); } catch { /* keep the last result */ }
    }, 180);
    return () => clearTimeout(t);
  }, [changes, base]);

  const set = (key: string, v: number | boolean | undefined) => setChanges((old) => {
    const next = { ...old };
    if (v === undefined || v === false) delete next[key]; else next[key] = v;
    return next;
  });
  const changed = Object.keys(changes).length;
  const pos = (v: number | null) => `${Math.max(0, Math.min(100, ((v ?? 0) - 300) / 7))}%`;      // the track shows 300 to 1000

  return (
    <Screen bottomPad={60} header={<ModuleHeader k="twin" note={L('A what-if calculator for your own score. It shows how the score is built. It does not predict your health.', 'Kalkulator "bagaimana jika" untuk skor anda. Ia menunjukkan cara skor dibina. Ia tidak meramalkan kesihatan anda.', 'آپ کے اپنے اسکور کے لیے "اگر ایسا ہو" کیلکولیٹر۔ یہ دکھاتا ہے کہ اسکور کیسے بنتا ہے۔ یہ آپ کی صحت کی پیش گوئی نہیں کرتا۔')} />}>
      {q.isLoading ? <Loading /> : q.isError || !base || !d ? <ErrorCard message={(q.error as Error)?.message ?? ''} onRetry={() => q.refetch()} /> : base.current == null ? (
        <Card style={{ marginTop: 18 }}><T v="body" color={C.muted}>{L('The twin needs a Brain Health Score first. Do a MindCheck or upload a lab report, then come back.', 'Kembar digital memerlukan Skor Kesihatan Otak dahulu. Buat MindCheck atau muat naik laporan makmal.', 'ڈیجیٹل ٹوئن کو پہلے دماغی صحت کا اسکور درکار ہے۔ MindCheck کریں یا لیب رپورٹ اپ لوڈ کریں۔')}</T></Card>
      ) : (
        <>
          <Card pad={20} style={{ marginTop: 18 }}>
            <Row gap={18} style={{ flexWrap: 'wrap' }}>
              <View>
                <T v="label" color={C.muted}>{L('Today', 'Hari ini', 'آج')}</T>
                <T v="display" style={{ fontSize: 44, lineHeight: 48 }}>{d.current}</T>
              </View>
              <T v="h1" color={C.faint}>→</T>
              <View>
                <T v="label" color="#A21CAF">{L('With these changes', 'Dengan perubahan ini', 'ان تبدیلیوں کے ساتھ')}</T>
                <T v="display" color="#A21CAF" testID="twin-projected" style={{ fontSize: 44, lineHeight: 48 }}>{changed && d.delta ? `${d.low} – ${d.high}` : d.current}</T>
              </View>
              {changed && d.delta ? <Pill label={`+${d.low! - d.current!} ${L('to', 'hingga', 'تا')} +${d.high! - d.current!}`} fg="#86198F" bg="#FAEBFC" icon="arrowUp" /> : null}
            </Row>
            <View style={{ height: 30, marginTop: 14, justifyContent: 'center' }}>
              <View style={{ height: 8, borderRadius: 4, backgroundColor: C.line }} />
              {changed && d.delta ? <View style={{ position: 'absolute', left: pos(d.low) as never, width: `${((d.high! - d.low!) / 7)}%` as never, height: 8, borderRadius: 4, backgroundColor: '#E879F9' }} /> : null}
              <View style={{ position: 'absolute', left: pos(d.current) as never, marginLeft: -8, width: 16, height: 16, borderRadius: 8, backgroundColor: C.ink, borderWidth: 3, borderColor: C.white }} />
            </View>
            <Row style={{ justifyContent: 'space-between' }}><T v="caption" color={C.faint}>300</T><T v="caption" color={C.faint}>1000</T></Row>
            <T v="small" color={C.muted} style={{ marginTop: 8 }}>
              {changed ? L('The range runs from "about half of the expected effect" to "the full effect". Real life is rarely this tidy.', 'Julat ini daripada "kira-kira separuh kesan dijangka" hingga "kesan penuh". Kehidupan sebenar jarang sekemas ini.', 'یہ حد "متوقع اثر کا تقریباً نصف" سے "مکمل اثر" تک ہے۔ حقیقی زندگی شاذ ہی اتنی سیدھی ہوتی ہے۔')
                : L('Move a lever below to see what it does to your score.', 'Gerakkan tuil di bawah untuk melihat kesannya pada skor anda.', 'نیچے کوئی لیور بدلیں اور دیکھیں کہ اسکور پر کیا اثر پڑتا ہے۔')}
            </T>
          </Card>

          <Cols ratio={1.15} stackGap={0}
            left={
              <View>
                <SectionTitle icon="settings" right={changed ? <Button title={L('Reset', 'Set semula', 'ری سیٹ')} size="sm" kind="ghost" icon="refresh" onPress={() => setChanges({})} /> : null}>
                  {L('What if…', 'Bagaimana jika…', 'اگر ایسا ہو…')}
                </SectionTitle>
                <Card pad={16}>
                  {base.levers.map((lv, i) => {
                    const label = LEVER[lv.key] ? L(...LEVER[lv.key]) : lv.label;
                    return (
                      <View key={lv.key} style={[{ paddingVertical: 11 }, i ? { borderTopWidth: 1, borderTopColor: C.line } : null, !lv.available && { opacity: 0.45 }]}>
                        {lv.kind === 'number' ? (
                          <>
                            <Row style={{ justifyContent: 'space-between', marginBottom: 8 }}>
                              <T v="bodyStrong" style={{ fontSize: 14.5 }}>{label}</T>
                              <T v="caption" color={C.muted}>{lv.available ? `${L('now', 'kini', 'ابھی')} ${lv.key === 'steps' ? Math.round(lv.current as number).toLocaleString() : lv.current}${lv.unit ? ` ${lv.unit}` : ''}` : L('no data yet', 'tiada data', 'ڈیٹا نہیں')}</T>
                            </Row>
                            {lv.available ? (
                              <Stepper value={(changes[lv.key] as number) ?? Math.round((lv.current as number) / lv.step!) * lv.step!} min={lv.min!} max={lv.max!} step={lv.step!} unit={lv.unit}
                                format={lv.key === 'steps' ? (v) => v.toLocaleString() : undefined} onChange={(v) => set(lv.key, v)} />
                            ) : null}
                          </>
                        ) : (
                          <Row style={{ justifyContent: 'space-between' }}>
                            <View style={{ flex: 1 }}>
                              <T v="bodyStrong" style={{ fontSize: 14.5 }}>{label}</T>
                              {!lv.available ? <T v="caption" color={C.muted}>{L('Not a factor for you today', 'Bukan faktor untuk anda hari ini', 'آج آپ کے لیے یہ عامل نہیں')}</T> : null}
                            </View>
                            <Toggle on={!!changes[lv.key]} disabled={!lv.available} onChange={(v) => set(lv.key, v)} />
                          </Row>
                        )}
                      </View>
                    );
                  })}
                </Card>
              </View>
            }
            right={
              <View>
                <SectionTitle icon="chart">{L('What moves', 'Apa yang berubah', 'کیا بدلتا ہے')}</SectionTitle>
                <Card pad={16}>
                  {d.pillars.map((p) => {
                    const moved = p.before != null && p.after != null && Math.abs(p.after - p.before) >= 0.5;
                    return (
                      <View key={p.key} style={{ paddingVertical: 7 }}>
                        <Row style={{ justifyContent: 'space-between', marginBottom: 5 }}>
                          <T v="small" color={C.ink2}>{PILLAR[p.key] ? L(...PILLAR[p.key]) : p.label}</T>
                          <T v="caption" color={moved ? '#A21CAF' : C.muted} style={{ fontFamily: F.semibold, fontVariant: ['tabular-nums'] }}>
                            {p.before == null ? '–' : moved ? `${Math.round(p.before)} → ${Math.round(p.after!)}` : Math.round(p.before)}
                          </T>
                        </Row>
                        <View>
                          <Bar ratio={(p.after ?? 0) / 100} color={moved ? '#E879F9' : C.line} height={7} />
                          <View style={{ position: 'absolute', left: 0, right: 0 }}><Bar ratio={(p.before ?? 0) / 100} color={C.primary} track="transparent" height={7} /></View>
                        </View>
                      </View>
                    );
                  })}
                </Card>
                <View style={{ marginTop: 12 }}>
                  <Grid>
                    <Stat icon="target" color={C.crit} label={L('Risk load today', 'Beban risiko hari ini', 'آج خطرے کا بوجھ')} value={String(d.risk.before)} unit={`/ ${d.risk.total}`} />
                    <Stat icon="target" color="#A21CAF" label={L('With these changes', 'Dengan perubahan ini', 'ان تبدیلیوں کے ساتھ')} value={String(d.risk.after)} unit={`/ ${d.risk.total}`} />
                  </Grid>
                </View>
                <View style={{ marginTop: 12 }}><Notice icon="info" tone="warn" text={d.note} /></View>
              </View>
            } />

          <SectionTitle icon="shield">{L('Learning without collecting your data', 'Belajar tanpa mengumpul data anda', 'آپ کا ڈیٹا جمع کیے بغیر سیکھنا')}</SectionTitle>
          <Card pad={18}>
            <T v="body" color={C.ink2}>
              {L('Federated learning lets several clinics improve one shared model while every record stays where it is. Only the model\'s numbers travel. This runs a small simulation on made-up data to show the idea.',
                'Pembelajaran teragih membolehkan beberapa klinik menambah baik satu model bersama sementara setiap rekod kekal di tempatnya. Ini menjalankan simulasi kecil dengan data rekaan.',
                'فیڈریٹڈ لرننگ میں کئی کلینک ایک مشترکہ ماڈل بہتر بناتے ہیں جبکہ ہر ریکارڈ اپنی جگہ رہتا ہے۔ صرف ماڈل کے اعداد سفر کرتے ہیں۔ یہ فرضی ڈیٹا پر ایک چھوٹا تجربہ چلاتا ہے۔')}
            </T>
            <Button title={fed ? L('Run again', 'Jalankan semula', 'دوبارہ چلائیں') : L('Run the simulation', 'Jalankan simulasi', 'تجربہ چلائیں')} icon="play" size="md" kind="secondary" loading={fedBusy} style={{ marginTop: 12, alignSelf: 'flex-start' }}
              onPress={async () => { setFedBusy(true); try { setFed(await px.federated()); } finally { setFedBusy(false); } }} />
            {fed ? (
              <Cols ratio={1.2} stackGap={12} style={{ marginTop: 16 }}
                left={
                  <View>
                    <T v="caption" color={C.muted} style={{ marginBottom: 6 }}>{L('Accuracy of the shared model after each round (%)', 'Ketepatan model bersama selepas setiap pusingan (%)', 'ہر دور کے بعد مشترکہ ماڈل کی درستگی (٪)')}</T>
                    <Series values={fed.rounds.map((r) => Math.round(r.accuracy * 1000) / 10)} min={60} max={90} height={140} color="#C026D3" labels={[L('round 1', 'pusingan 1', 'دور ۱'), `${L('round', 'pusingan', 'دور')} ${fed.rounds.length}`]} />
                  </View>
                }
                right={
                  <View style={{ gap: 8 }}>
                    {fed.sites.map((s) => (
                      <Row key={s.site} style={{ justifyContent: 'space-between' }}>
                        <T v="small" color={C.ink2}>{s.site} <T v="caption" color={C.faint}>({s.rows} {L('rows', 'baris', 'قطاریں')})</T></T>
                        <T v="bodyStrong" style={{ fontVariant: ['tabular-nums'] }}>{(s.accuracy_alone * 100).toFixed(1)}%</T>
                      </Row>
                    ))}
                    <View style={{ height: 1, backgroundColor: C.line }} />
                    <Row style={{ justifyContent: 'space-between' }}><T v="bodyStrong" color="#A21CAF">{L('Trained together', 'Dilatih bersama', 'مل کر تربیت')}</T><T v="bodyStrong" color="#A21CAF" testID="fed-acc">{(fed.federated_accuracy * 100).toFixed(1)}%</T></Row>
                    <Row style={{ justifyContent: 'space-between' }}><T v="small" color={C.muted}>{L('If all rows were pooled', 'Jika semua baris dikumpulkan', 'اگر تمام ڈیٹا اکٹھا ہوتا')}</T><T v="small" color={C.muted}>{(fed.centralised_accuracy * 100).toFixed(1)}%</T></Row>
                    <Pill label={`${L('Rows that left a site', 'Baris yang meninggalkan tapak', 'کسی جگہ سے نکلنے والی قطاریں')}: ${fed.rows_shared}`} fg={C.okInk} bg={C.okBg} icon="lock" />
                  </View>
                } />
            ) : null}
            {fed ? <T v="caption" color={C.faint} style={{ marginTop: 12 }}>{fed.note}</T> : null}
          </Card>
        </>
      )}
    </Screen>
  );
}
