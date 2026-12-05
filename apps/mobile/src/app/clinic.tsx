import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Platform, View } from 'react-native';

import { Sparkline } from '@/components/charts';
import { DigestView, SCOPE_LABEL } from '@/components/Digest';
import { FlagPill, go, ListRow, ModuleHeader, Notice, Toggle } from '@/components/module';
import { Button, Card, Cols, ErrorCard, Loading, Pill, Row, Screen, SectionTitle, T } from '@/components/ui';
import { notify } from '@/lib/confirm';
import { fmtDate } from '@/lib/format';
import { useWide } from '@/lib/layout';
import { downloadJson, px, useL } from '@/lib/phases';
import { C, F, statusTone } from '@/lib/theme';

export default function NeuroClinic() {
  const { L, lang } = useL();
  const qc = useQueryClient();
  const wide = useWide();
  const q = useQuery({ queryKey: ['clinic'], queryFn: px.clinic });
  const audit = useQuery({ queryKey: ['audit'], queryFn: px.audit });
  const [open, setOpen] = useState<string | null>(null);
  const patient = useQuery({ queryKey: ['patient', open], queryFn: () => px.patient(open!), enabled: !!open });
  const [busy, setBusy] = useState('');
  const d = q.data;

  const enable = async (on: boolean) => {
    setBusy('enable');
    try { await px.clinicEnable(on); setOpen(null); qc.invalidateQueries({ queryKey: ['clinic'] }); qc.invalidateQueries({ queryKey: ['overview'] }); } finally { setBusy(''); }
  };
  const fhir = async (fn: () => Promise<Record<string, unknown>>, key: string) => {
    setBusy(key);
    try {
      const bundle = await fn();
      if (!downloadJson('neurolife-fhir-bundle.json', bundle)) notify(L(`FHIR bundle ready: ${(bundle.entry as unknown[]).length} resources. Open the web app to download the file.`, `Bundle FHIR sedia. Buka aplikasi web untuk memuat turun fail.`, `FHIR بنڈل تیار ہے۔ فائل ڈاؤن لوڈ کرنے کے لیے ویب ایپ کھولیں۔`));
      qc.invalidateQueries({ queryKey: ['audit'] });
    } catch (e) { notify((e as Error).message); } finally { setBusy(''); }
  };
  const p = patient.data;
  const summaryActions = (
    <Row gap={8}>
      {Platform.OS === 'web' ? <Button title={L('Print', 'Cetak', 'پرنٹ')} icon="printer" size="sm" kind="secondary" onPress={() => window.print()} /> : null}
      <Button title="FHIR" icon="download" size="sm" kind="secondary" loading={busy === 'pfhir'} onPress={() => open && fhir(() => px.patientFhir(open), 'pfhir')} />
    </Row>
  );

  return (
    <Screen bottomPad={60} header={<ModuleHeader k="clinic" note={L('Patient-generated wellness data to support a conversation with a clinician. Not a medical record system and not a diagnostic tool.', 'Data kesejahteraan daripada pesakit untuk menyokong perbualan dengan klinisian. Bukan alat diagnostik.', 'مریض کا اپنا ڈیٹا، معالج سے گفتگو میں مدد کے لیے۔ یہ طبی ریکارڈ کا نظام یا تشخیصی آلہ نہیں۔')} />}>
      {q.isLoading ? <Loading /> : q.isError || !d ? <ErrorCard message={(q.error as Error)?.message ?? ''} onRetry={() => q.refetch()} /> : (
        <>
          <Card pad={16} style={{ marginTop: 18 }}>
            <Row gap={12}>
              <View style={{ flex: 1 }}>
                <T v="bodyStrong">{L('Clinician view', 'Paparan klinisian', 'معالج کا منظر')}</T>
                <T v="small" color={C.muted}>{L('Prototype switch. A real release must verify a medical licence before turning this on.', 'Suis prototaip. Keluaran sebenar mesti mengesahkan lesen perubatan sebelum menghidupkannya.', 'پروٹوٹائپ سوئچ۔ اصل ریلیز میں اسے آن کرنے سے پہلے طبی لائسنس کی تصدیق لازم ہے۔')}</T>
              </View>
              <Toggle on={d.is_clinician} onChange={enable} disabled={busy === 'enable'} />
            </Row>
          </Card>

          {d.is_clinician ? (
            <>
              <SectionTitle icon="users" right={wide ? <Button title={L('Add by code', 'Tambah dengan kod', 'کوڈ سے شامل کریں')} size="sm" kind="secondary" icon="key" onPress={() => go('/family')} /> : undefined}>
                {L('Patients who shared with you', 'Pesakit yang berkongsi dengan anda', 'جن مریضوں نے آپ کے ساتھ شیئر کیا')}
              </SectionTitle>
              {d.patients.length ? d.patients.map((pt) => (
                <Card key={pt.id} pad={16} style={{ marginBottom: 10 }}>
                  <ListRow icon="user" color="#0891B2" bg="#E3F5F9" title={pt.name ?? '—'}
                    sub={[pt.birth_year ? `${L('born', 'lahir', 'پیدائش')} ${pt.birth_year}` : null, pt.score != null ? `${L('score', 'skor', 'اسکور')} ${pt.score}${pt.delta_week ? ` (${pt.delta_week > 0 ? '+' : ''}${pt.delta_week})` : ''}` : null,
                      `${pt.alerts} ${L('flags', 'tanda', 'نشانات')}`].filter(Boolean).join(' · ')}
                    right={<Button title={open === pt.id ? L('Close', 'Tutup', 'بند کریں') : L('Pre-visit summary', 'Ringkasan pra-lawatan', 'ملاقات سے پہلے کا خلاصہ')} size="sm" kind={open === pt.id ? 'secondary' : 'primary'}
                      onPress={() => { setOpen(open === pt.id ? null : pt.id); qc.invalidateQueries({ queryKey: ['audit'] }); }} />} />
                </Card>
              )) : <Card><T v="small" color={C.muted}>{L('No patients yet. Ask a patient for their clinician code, then enter it in FamilyCircle → Join with a code.', 'Belum ada pesakit. Minta kod klinisian daripada pesakit, kemudian masukkan dalam FamilyCircle.', 'ابھی کوئی مریض نہیں۔ مریض سے معالج کوڈ لیں اور FamilyCircle میں درج کریں۔')}</T></Card>}

              {!wide ? <Button title={L('Add a patient by code', 'Tambah pesakit dengan kod', 'کوڈ سے مریض شامل کریں')} size="sm" kind="secondary" icon="key" onPress={() => go('/family')} style={{ alignSelf: 'flex-start' }} /> : null}
              {open ? (patient.isLoading ? <Loading /> : !p ? <ErrorCard message={(patient.error as Error)?.message ?? ''} /> : (
                <View testID="previsit">
                  <SectionTitle icon="clipboard" right={wide ? summaryActions : undefined}>
                    {L(`Pre-visit summary: ${p.name ?? ''}`, `Ringkasan pra-lawatan: ${p.name ?? ''}`, `ملاقات سے پہلے کا خلاصہ: ${p.name ?? ''}`)}
                  </SectionTitle>
                  {!wide ? <View style={{ marginBottom: 12 }}>{summaryActions}</View> : null}
                  <Cols ratio={1.2} stackGap={12}
                    left={
                      <View style={{ gap: 12 }}>
                        <Card pad={16}>
                          <T v="bodyStrong">{L('Points to discuss', 'Perkara untuk dibincangkan', 'گفتگو کے نکات')}</T>
                          <View style={{ marginTop: 8, gap: 6 }}>
                            {p.points.length ? p.points.map((x, i) => (
                              <Row key={i} gap={8} center={false}><T v="small" color={C.primary} style={{ fontFamily: F.bold }}>•</T><T v="small" color={C.ink2} style={{ flex: 1 }}>{x}</T></Row>
                            )) : <T v="small" color={C.muted}>{L('Nothing flagged in the shared data.', 'Tiada yang ditanda dalam data yang dikongsi.', 'شیئر کردہ ڈیٹا میں کچھ نشان زد نہیں۔')}</T>}
                          </View>
                        </Card>
                        {p.cognition_detail?.length ? (
                          <Card pad={16}>
                            <T v="bodyStrong">{L('Cognitive tasks (self-administered)', 'Tugasan kognitif (kendiri)', 'ذہنی ٹاسک (خود کیے گئے)')}</T>
                            <Row style={{ marginTop: 10, paddingBottom: 6, borderBottomWidth: 1, borderBottomColor: C.line }}>
                              <T v="caption" color={C.muted} style={{ flex: 1.4 }}>{L('Domain', 'Domain', 'شعبہ')}</T>
                              <T v="caption" color={C.muted} style={{ width: 54 }} align="right">{L('Baseline', 'Dasar', 'معمول')}</T>
                              <T v="caption" color={C.muted} style={{ width: 54 }} align="right">{L('7 days', '7 hari', '۷ دن')}</T>
                              <View style={{ width: 84 }} />
                            </Row>
                            {p.cognition_detail.map((c) => (
                              <Row key={c.label} style={{ paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: C.line }}>
                                <View style={{ flex: 1.4, gap: 3 }}><T v="small" color={C.ink}>{c.label}</T><FlagPill flag={c.flag} /></View>
                                <T v="bodyStrong" style={{ width: 54, fontVariant: ['tabular-nums'] }} align="right">{c.baseline ?? '–'}</T>
                                <T v="bodyStrong" style={{ width: 54, fontVariant: ['tabular-nums'] }} align="right" color={c.flag === 'lower' ? C.warnInk : C.ink}>{c.now ?? '–'}</T>
                                <View style={{ width: 84, alignItems: 'flex-end' }}><Sparkline values={c.history.map((h) => h.score)} width={72} height={26} color={c.flag === 'lower' ? C.warn : C.primary} /></View>
                              </Row>
                            ))}
                          </Card>
                        ) : null}
                        {p.labs?.length ? (
                          <Card pad={16}>
                            <Row style={{ justifyContent: 'space-between' }}>
                              <T v="bodyStrong">{L('Latest lab values', 'Nilai makmal terkini', 'تازہ ترین لیب نتائج')}</T>
                              {p.risk ? <Pill label={`${L('Risk load', 'Beban risiko', 'خطرے کا بوجھ')} ${p.risk.load}/${p.risk.total}`} fg={C.critInk} bg={C.critBg} /> : null}
                            </Row>
                            <View style={{ marginTop: 8 }}>
                              {p.labs.map((v) => {
                                const tone = statusTone(v.status, v.status === 'normal' ? 0 : v.status.startsWith('critical') ? 3 : 1);
                                return (
                                  <Row key={v.name} style={{ paddingVertical: 6, borderTopWidth: 1, borderTopColor: C.line }}>
                                    <T v="small" color={C.ink} style={{ flex: 1 }}>{v.name}</T>
                                    <T v="small" color={C.muted} style={{ width: 110 }} align="right">{v.ref_low ?? ''}{v.ref_low != null && v.ref_high != null ? ' – ' : v.ref_high != null ? '≤ ' : v.ref_low != null ? ' +' : ''}{v.ref_high ?? ''}</T>
                                    <T v="bodyStrong" color={tone.fg} style={{ width: 116, fontSize: 14, fontVariant: ['tabular-nums'] }} align="right">{v.value} {v.unit}</T>
                                  </Row>
                                );
                              })}
                            </View>
                          </Card>
                        ) : null}
                      </View>
                    }
                    right={
                      <View style={{ gap: 12 }}>
                        <DigestView d={p} />
                        <Notice icon="info" tone="warn" text={p.disclaimer} />
                      </View>
                    } />
                </View>
              )) : null}
            </>
          ) : null}

          <Cols ratio={1} stackGap={0}
            left={
              <View>
                <SectionTitle icon="stethoscope">{L('My clinicians', 'Klinisian saya', 'میرے معالج')}</SectionTitle>
                <Card pad={16}>
                  {d.my_clinicians.length ? d.my_clinicians.map((s) => (
                    <View key={s.id} style={{ paddingVertical: 6 }}>
                      <T v="bodyStrong">{s.pending ? `${L('Invitation', 'Jemputan', 'دعوت')} · ${s.code}` : s.name ?? s.label}</T>
                      <Row gap={6} style={{ flexWrap: 'wrap', marginTop: 6 }}>{s.scopes.map((x) => <Pill key={x} label={SCOPE_LABEL[x] ? L(...SCOPE_LABEL[x]) : x} fg={C.ink2} bg={C.surfaceAlt} />)}</Row>
                    </View>
                  )) : <T v="small" color={C.muted}>{L('You have not shared with a clinician.', 'Anda belum berkongsi dengan klinisian.', 'آپ نے کسی معالج کے ساتھ شیئر نہیں کیا۔')}</T>}
                  <Row gap={10} style={{ marginTop: 12, flexWrap: 'wrap' }}>
                    <Button title={L('Share with a clinician', 'Kongsi dengan klinisian', 'معالج کے ساتھ شیئر کریں')} icon="plus" size="sm" onPress={() => go('/family')} />
                    <Button title={L('Download my record (FHIR)', 'Muat turun rekod saya (FHIR)', 'میرا ریکارڈ ڈاؤن لوڈ کریں (FHIR)')} icon="download" size="sm" kind="secondary" loading={busy === 'myfhir'} onPress={() => fhir(px.myFhir, 'myfhir')} />
                  </Row>
                  <T v="caption" color={C.faint} style={{ marginTop: 10 }}>{L('FHIR is the standard format hospital systems use to exchange health data. The codes in this prototype export still need checking by a clinical informatics specialist.', 'FHIR ialah format piawai yang digunakan oleh sistem hospital. Kod dalam eksport prototaip ini masih perlu disemak.', 'FHIR وہ معیاری فارمیٹ ہے جو اسپتالوں کے نظام استعمال کرتے ہیں۔ اس پروٹوٹائپ کے کوڈز کی ابھی ماہر سے جانچ باقی ہے۔')}</T>
                </Card>
              </View>
            }
            right={
              <View>
                <SectionTitle icon="eye">{L('Who has looked at my data', 'Siapa telah melihat data saya', 'میرا ڈیٹا کس نے دیکھا')}</SectionTitle>
                <Card pad={16}>
                  {(audit.data ?? []).length ? audit.data!.slice(0, 8).map((a, i) => (
                    <Row key={i} gap={10} style={{ paddingVertical: 7, borderTopWidth: i ? 1 : 0, borderTopColor: C.line }}>
                      <View style={{ flex: 1 }}>
                        <T v="small" color={C.ink}><T v="small" style={{ fontFamily: F.semibold }}>{a.who}</T> · {a.action}</T>
                        <T v="caption" color={C.muted}>{a.role} · {fmtDate(a.at, lang, 'day')} {a.at.slice(11, 16)} UTC</T>
                      </View>
                    </Row>
                  )) : <T v="small" color={C.muted}>{L('Nobody has opened your data.', 'Tiada sesiapa membuka data anda.', 'کسی نے آپ کا ڈیٹا نہیں کھولا۔')}</T>}
                  <T v="caption" color={C.faint} style={{ marginTop: 8 }}>{L('Every view by a caregiver or clinician is recorded here and cannot be erased by them.', 'Setiap paparan oleh penjaga atau klinisian direkodkan di sini dan tidak boleh dipadam oleh mereka.', 'نگہداشت کنندہ یا معالج کا ہر بار دیکھنا یہاں درج ہوتا ہے اور وہ اسے مٹا نہیں سکتے۔')}</T>
                </Card>
              </View>
            } />
        </>
      )}
    </Screen>
  );
}
