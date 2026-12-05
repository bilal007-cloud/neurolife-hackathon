import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { View } from 'react-native';

import { Chip, go, ModuleHeader, Notice } from '@/components/module';
import { Button, Card, Cols, ErrorCard, IconBubble, Loading, Pill, Row, Screen, SectionTitle, T } from '@/components/ui';
import { px, RiskFactor, useL } from '@/lib/phases';
import { C, F } from '@/lib/theme';

const TONE: Record<RiskFactor['status'], { fg: string; bg: string; bar: string; t: [string, string, string] }> = {
  present: { fg: C.critInk, bg: C.critBg, bar: C.crit, t: ['Applies to you', 'Berkaitan dengan anda', 'آپ پر لاگو'] },
  partial: { fg: C.warnInk, bg: C.warnBg, bar: C.warn, t: ['Partly applies', 'Sebahagiannya berkaitan', 'جزوی طور پر لاگو'] },
  managed: { fg: '#0F766E', bg: '#E3F7F5', bar: C.teal, t: ['Being managed', 'Sedang diurus', 'زیرِ علاج'] },
  clear: { fg: C.okInk, bg: C.okBg, bar: C.ok, t: ['Does not apply', 'Tidak berkaitan', 'لاگو نہیں'] },
  unknown: { fg: C.muted, bg: C.surfaceAlt, bar: '#CBD2E0', t: ['Not answered', 'Belum dijawab', 'جواب نہیں دیا'] },
};
const MANAGEABLE = new Set(['hearing', 'vision', 'hypertension', 'depression', 'ldl', 'diabetes']);
const SOURCE: Record<string, [string, string, string]> = {
  labs: ['From your lab report', 'Daripada laporan makmal anda', 'آپ کی لیب رپورٹ سے'], wearable: ['From your activity data', 'Daripada data aktiviti anda', 'آپ کے سرگرمی ڈیٹا سے'],
  you: ['Your answer', 'Jawapan anda', 'آپ کا جواب'],
};

export default function NeuroRisk() {
  const { L } = useL();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['risk'], queryFn: px.risk });
  const [busy, setBusy] = useState('');
  const d = q.data;

  const answer = async (key: string, value: string) => {
    setBusy(key);
    try {
      qc.setQueryData(['risk'], await px.riskAnswer({ [key]: value }));
      qc.invalidateQueries({ queryKey: ['overview'] });
      qc.invalidateQueries({ queryKey: ['twin'] });
    } finally { setBusy(''); }
  };
  const unanswered = d ? d.factors.filter((f) => f.status === 'unknown').length : 0;

  return (
    <Screen bottomPad={60} header={<ModuleHeader k="risk" note={L('Risk awareness, not a diagnosis. It cannot tell you whether you will or will not develop any condition.', 'Kesedaran risiko, bukan diagnosis. Ia tidak dapat meramalkan sama ada anda akan menghidap sebarang penyakit.', 'یہ خطرے سے آگاہی ہے، تشخیص نہیں۔ یہ نہیں بتا سکتا کہ آپ کو کوئی بیماری ہوگی یا نہیں۔')} />}>
      {q.isLoading ? <Loading /> : q.isError || !d ? <ErrorCard message={(q.error as Error)?.message ?? ''} onRetry={() => q.refetch()} /> : (
        <>
          <Card pad={20} style={{ marginTop: 18 }}>
            <T v="label" color={C.muted}>{L('Your modifiable risk load', 'Beban risiko boleh ubah anda', 'آپ کا قابلِ تبدیل خطرے کا بوجھ')}</T>
            <Row gap={8} style={{ alignItems: 'flex-end', marginTop: 4 }}>
              <T v="display" testID="risk-load" style={{ fontSize: 46, lineHeight: 50 }}>{d.load % 1 ? d.load.toFixed(1) : d.load}</T>
              <T v="h3" color={C.muted} style={{ marginBottom: 7 }}>{L(`of ${d.total} points`, `daripada ${d.total} mata`, `${d.total} پوائنٹس میں سے`)}</T>
            </Row>
            <View style={{ flexDirection: 'row', height: 18, borderRadius: 9, overflow: 'hidden', marginTop: 12, gap: 2 }}>
              {d.factors.map((f) => <View key={f.key} style={{ flex: f.weight, backgroundColor: TONE[f.status].bar }} />)}
            </View>
            <Row gap={12} style={{ marginTop: 10, flexWrap: 'wrap' }}>
              {(['present', 'partial', 'managed', 'clear', 'unknown'] as const).map((s) => (
                <Row key={s} gap={6}><View style={{ width: 10, height: 10, borderRadius: 3, backgroundColor: TONE[s].bar }} /><T v="caption" color={C.muted}>{L(...TONE[s].t)}</T></Row>
              ))}
            </Row>
            <T v="small" color={C.ink2} style={{ marginTop: 12 }}>
              {L('Each block is one of 14 risk factors that research links to brain health and that people can act on. Wider blocks carry more weight across the population.',
                'Setiap blok ialah satu daripada 14 faktor risiko yang dikaitkan dengan kesihatan otak dan boleh diubah. Blok yang lebih lebar membawa pemberat yang lebih besar dalam populasi.',
                'ہر خانہ ان ۱۴ عوامل میں سے ایک ہے جنہیں تحقیق دماغی صحت سے جوڑتی ہے اور جن پر عمل ممکن ہے۔ چوڑے خانے آبادی کی سطح پر زیادہ وزن رکھتے ہیں۔')}
            </T>
            {unanswered ? <View style={{ marginTop: 12 }}><Notice icon="info" text={L(`${unanswered} factor(s) are not answered yet (up to ${d.unknown_weight} more points). Answer them below for a complete picture.`, `${unanswered} faktor belum dijawab (sehingga ${d.unknown_weight} mata lagi). Jawab di bawah untuk gambaran lengkap.`, `${unanswered} عوامل کا جواب ابھی نہیں دیا گیا (مزید ${d.unknown_weight} پوائنٹس تک)۔ مکمل تصویر کے لیے نیچے جواب دیں۔`)} /></View> : null}
          </Card>

          <Cols ratio={1.5} stackGap={0}
            left={
              <View>
                <SectionTitle icon="target">{L('The 14 factors', '14 faktor', '۱۴ عوامل')}</SectionTitle>
                {d.factors.map((f) => {
                  const tone = TONE[f.status];
                  const measured = f.source === 'labs' || f.source === 'wearable';
                  return (
                    <Card key={f.key} pad={15} style={{ marginBottom: 10 }}>
                      <Row style={{ justifyContent: 'space-between' }} center={false}>
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <T v="bodyStrong">{f.label}</T>
                          <T v="caption" color={C.muted}>{L('Weight', 'Pemberat', 'وزن')} {f.weight} · {f.stage}</T>
                        </View>
                        <Pill label={L(...tone.t)} fg={tone.fg} bg={tone.bg} dot={tone.bar} />
                      </Row>
                      {measured ? (
                        <Row gap={8} style={{ marginTop: 8, flexWrap: 'wrap' }}>
                          <Pill label={L(...SOURCE[f.source!])} fg={C.reviewInk} bg={C.reviewBg} icon={f.source === 'labs' ? 'flask' : 'steps'} />
                          <T v="small" color={C.ink2}>{f.evidence}</T>
                        </Row>
                      ) : (
                        <>
                          <T v="small" color={C.ink2} style={{ marginTop: 8 }}>{f.question}</T>
                          <Row gap={8} style={{ marginTop: 8, flexWrap: 'wrap', opacity: busy === f.key ? 0.5 : 1 }}>
                            <Chip label={L('Yes', 'Ya', 'ہاں')} on={f.answer === 'yes'} color={C.crit} onPress={() => answer(f.key, 'yes')} />
                            <Chip label={L('No', 'Tidak', 'نہیں')} on={f.answer === 'no'} color={C.ok} onPress={() => answer(f.key, 'no')} />
                            {MANAGEABLE.has(f.key) ? <Chip label={L('Yes, and it is treated', 'Ya, dan sedang dirawat', 'ہاں، اور علاج ہو رہا ہے')} on={f.answer === 'managed'} color={C.teal} onPress={() => answer(f.key, 'managed')} /> : null}
                            {f.answer ? <Chip label={L('Clear answer', 'Padam jawapan', 'جواب ہٹائیں')} onPress={() => answer(f.key, 'unknown')} /> : null}
                          </Row>
                        </>
                      )}
                      {(f.points ?? 0) > 0 ? <T v="small" color={tone.fg} style={{ marginTop: 8, fontFamily: F.medium }}>{f.action}</T> : null}
                    </Card>
                  );
                })}
              </View>
            }
            right={
              <View>
                <SectionTitle icon="sparkle">{L('Where to start', 'Di mana hendak bermula', 'کہاں سے شروع کریں')}</SectionTitle>
                <Card pad={16}>
                  {d.top_actions.length ? d.top_actions.map((a, i) => (
                    <Row key={a.key} gap={12} center={false} style={{ paddingVertical: 9, borderTopWidth: i ? 1 : 0, borderTopColor: C.line }}>
                      <View style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: C.critBg, alignItems: 'center', justifyContent: 'center' }}><T v="bodyStrong" color={C.critInk} align="center" style={{ fontSize: 13 }}>{i + 1}</T></View>
                      <View style={{ flex: 1 }}>
                        <T v="bodyStrong" style={{ fontSize: 14.5 }}>{a.label}</T>
                        <T v="small" color={C.muted}>{a.action}</T>
                      </View>
                    </Row>
                  )) : <T v="small" color={C.muted}>{L('Nothing stands out from what we know so far.', 'Tiada yang menonjol setakat ini.', 'اب تک کی معلومات میں کوئی نمایاں بات نہیں۔')}</T>}
                </Card>
                <Card pad={16} style={{ marginTop: 12 }} onPress={() => go('/twin')}>
                  <Row gap={12}>
                    <IconBubble name="twin" color="#C026D3" bg="#FAEBFC" />
                    <View style={{ flex: 1 }}>
                      <T v="bodyStrong">{L('Try a "what if"', 'Cuba "bagaimana jika"', '"اگر ایسا ہو" آزمائیں')}</T>
                      <T v="small" color={C.muted}>{L('See how your score is built by changing one factor at a time.', 'Lihat bagaimana skor anda dibina dengan mengubah satu faktor.', 'ایک ایک عامل بدل کر دیکھیں کہ آپ کا اسکور کیسے بنتا ہے۔')}</T>
                    </View>
                  </Row>
                </Card>
                <Button title={L('Take this list to your doctor', 'Bawa senarai ini kepada doktor', 'یہ فہرست اپنے ڈاکٹر کے پاس لے جائیں')} kind="secondary" size="md" icon="stethoscope" onPress={() => go('/clinic')} style={{ marginTop: 12 }} />
                <View style={{ marginTop: 12 }}>
                  <Notice icon="book" text={`${d.source_note} ${L('Thresholds in this prototype need review by a medical advisor.', 'Ambang dalam prototaip ini perlu disemak oleh penasihat perubatan.', 'اس پروٹوٹائپ کی حدود کا طبی مشیر سے جائزہ ضروری ہے۔')}`} />
                </View>
              </View>
            } />
        </>
      )}
    </Screen>
  );
}
