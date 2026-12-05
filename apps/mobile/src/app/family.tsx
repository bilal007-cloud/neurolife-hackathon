import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { DigestView, SCOPE_LABEL } from '@/components/Digest';
import { Icon } from '@/components/Icon';
import { Chip, Grid, Input, ListRow, ModuleHeader, Notice, Segmented, Stat } from '@/components/module';
import { Button, Card, Cols, ErrorCard, Loading, Pill, Row, Screen, SectionTitle, T } from '@/components/ui';
import { confirmAction } from '@/lib/confirm';
import { Digest, MemoryItem, px, ShareRow, useL } from '@/lib/phases';
import { C, F, R } from '@/lib/theme';

type Tab = 'circle' | 'meds' | 'memories';

export default function FamilyCircle() {
  const { L } = useL();
  const [tab, setTab] = useState<Tab>('circle');
  return (
    <Screen bottomPad={60} header={
      <ModuleHeader k="family" note={L('You decide who sees what. Family see trends, never raw values, and you can stop sharing at any time.', 'Anda menentukan siapa melihat apa. Keluarga melihat trend sahaja, dan anda boleh berhenti berkongsi bila-bila masa.', 'آپ طے کرتے ہیں کہ کون کیا دیکھے۔ خاندان صرف رجحانات دیکھتا ہے، اور آپ کسی بھی وقت شیئرنگ روک سکتے ہیں۔')} />}>
      <Segmented value={tab} onChange={setTab} style={{ marginTop: 18 }} options={[
        { key: 'circle', label: L('Circle', 'Lingkaran', 'حلقہ') }, { key: 'meds', label: L('Medicines', 'Ubat', 'دوائیں') }, { key: 'memories', label: L('Memory book', 'Buku kenangan', 'یادوں کی کتاب') }]} />
      {tab === 'circle' ? <Circle /> : tab === 'meds' ? <Medicines /> : <Memories />}
    </Screen>
  );
}

/* ================================================================ circle */
function Circle() {
  const { L } = useL();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['family'], queryFn: px.family });
  const [open, setOpen] = useState<string | null>(null);
  const digest = useQuery({ queryKey: ['digest', open], queryFn: () => px.digest(open!), enabled: !!open });
  const [role, setRole] = useState<'caregiver' | 'clinician'>('caregiver');
  const [label, setLabel] = useState('');
  const [scopes, setScopes] = useState<string[]>(['score', 'sleep', 'activity', 'medication']);
  const [preview, setPreview] = useState<Digest | null>(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const d = q.data;
  if (q.isLoading) return <Loading />;
  if (q.isError || !d) return <ErrorCard message={(q.error as Error)?.message ?? ''} onRetry={() => q.refetch()} />;

  const refresh = () => { qc.invalidateQueries({ queryKey: ['family'] }); qc.invalidateQueries({ queryKey: ['overview'] }); qc.invalidateQueries({ queryKey: ['clinic'] }); };
  const run = async (key: string, fn: () => Promise<unknown>, okText?: string) => {
    setBusy(key); setMsg(null);
    try { await fn(); if (okText) setMsg({ ok: true, text: okText }); refresh(); } catch (e) { setMsg({ ok: false, text: (e as Error).message }); } finally { setBusy(''); }
  };
  const toggle = (s: string) => { setPreview(null); setScopes((old) => (old.includes(s) ? old.filter((x) => x !== s) : [...old, s])); };
  const remove = async (s: ShareRow) => {
    if (await confirmAction(L('Stop sharing with this person? They lose access immediately.', 'Berhenti berkongsi dengan orang ini? Akses mereka ditamatkan serta-merta.', 'اس فرد کے ساتھ شیئرنگ روکیں؟ ان کی رسائی فوراً ختم ہو جائے گی۔'), L('Stop sharing', 'Berhenti berkongsi', 'شیئرنگ روکیں'), L('Cancel', 'Batal', 'منسوخ')))
      run(`rm-${s.id}`, () => px.revoke(s.id));
  };
  const roleLabel = (r: string) => (r === 'clinician' ? L('Clinician', 'Klinisian', 'معالج') : L('Caregiver', 'Penjaga', 'نگہداشت کنندہ'));

  return (
    <>
      {d.received.length ? (
        <>
          <SectionTitle icon="heart">{L('People you care for', 'Orang yang anda jaga', 'جن کی آپ دیکھ بھال کرتے ہیں')}</SectionTitle>
          {d.received.map((s) => (
            <Card key={s.id} pad={16} style={{ marginBottom: 12 }}>
              <ListRow icon="user" color={C.high} bg={C.highBg} title={s.name ?? '—'} sub={`${roleLabel(s.role)} · ${s.scopes.length} ${L('things shared with you', 'perkara dikongsi dengan anda', 'چیزیں آپ کے ساتھ شیئر')}`}
                right={<Button title={open === s.user_id ? L('Hide', 'Sembunyi', 'چھپائیں') : L('Weekly digest', 'Ringkasan mingguan', 'ہفتہ وار خلاصہ')} size="sm" kind={open === s.user_id ? 'secondary' : 'primary'}
                  onPress={() => setOpen(open === s.user_id ? null : s.user_id)} />} />
              {open === s.user_id ? (
                <View style={{ marginTop: 8 }}>
                  {digest.isLoading ? <Loading /> : digest.data ? <DigestView d={digest.data} /> : <ErrorCard message={(digest.error as Error)?.message ?? ''} />}
                  <T v="caption" color={C.faint} style={{ marginTop: 10 }}>{L(`${s.name ?? 'They'} can see in their access log that you opened this.`, `${s.name ?? 'Mereka'} boleh melihat dalam log akses bahawa anda membuka ini.`, `${s.name ?? 'وہ'} اپنے رسائی لاگ میں دیکھ سکتے ہیں کہ آپ نے یہ کھولا۔`)}</T>
                </View>
              ) : null}
            </Card>
          ))}
        </>
      ) : null}

      <Cols ratio={1} stackGap={0}
        left={
          <View>
            <SectionTitle icon="eye">{L('Who can see my data', 'Siapa boleh melihat data saya', 'میرا ڈیٹا کون دیکھ سکتا ہے')}</SectionTitle>
            <Card pad={16}>
              {d.given.length ? d.given.map((s, i) => (
                <View key={s.id} style={i ? { borderTopWidth: 1, borderTopColor: C.line, marginTop: 10, paddingTop: 10 } : null}>
                  <Row style={{ justifyContent: 'space-between' }}>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <T v="bodyStrong">{s.pending ? s.label || L('Invitation', 'Jemputan', 'دعوت') : s.name ?? s.label ?? '—'}</T>
                      <T v="caption" color={C.muted}>{roleLabel(s.role)}{s.label && !s.pending ? ` · ${s.label}` : ''}</T>
                    </View>
                    <Button title={s.pending ? L('Cancel', 'Batal', 'منسوخ') : L('Stop sharing', 'Henti kongsi', 'روکیں')} size="sm" kind="secondary" loading={busy === `rm-${s.id}`} onPress={() => remove(s)} />
                  </Row>
                  {s.pending && s.code ? (
                    <View style={{ marginTop: 8, padding: 12, borderRadius: R.md, backgroundColor: C.reviewBg }}>
                      <T v="caption" color={C.reviewInk}>{L('Give them this code. It works once.', 'Berikan kod ini kepada mereka. Ia berfungsi sekali sahaja.', 'انہیں یہ کوڈ دیں۔ یہ ایک بار کام کرتا ہے۔')}</T>
                      <T v="h1" color={C.reviewInk} testID="invite-code" style={{ letterSpacing: 4, marginTop: 2 }} selectable>{s.code}</T>
                    </View>
                  ) : null}
                  <Row gap={6} style={{ flexWrap: 'wrap', marginTop: 8 }}>
                    {s.scopes.map((x) => <Pill key={x} label={SCOPE_LABEL[x] ? L(...SCOPE_LABEL[x]) : x} fg={C.ink2} bg={C.surfaceAlt} />)}
                  </Row>
                </View>
              )) : <T v="small" color={C.muted}>{L('Nobody yet. Only you can see your data.', 'Belum ada sesiapa. Hanya anda boleh melihat data anda.', 'ابھی کوئی نہیں۔ آپ کا ڈیٹا صرف آپ دیکھ سکتے ہیں۔')}</T>}
            </Card>

            <SectionTitle icon="key">{L('Join with a code', 'Sertai dengan kod', 'کوڈ کے ذریعے شامل ہوں')}</SectionTitle>
            <Card pad={16}>
              <T v="small" color={C.muted} style={{ marginBottom: 10 }}>{L('Did someone give you a code? Enter it to see what they chose to share.', 'Seseorang memberi anda kod? Masukkan untuk melihat apa yang mereka kongsi.', 'کسی نے آپ کو کوڈ دیا ہے؟ اسے درج کریں تاکہ آپ ان کا شیئر کردہ ڈیٹا دیکھ سکیں۔')}</T>
              <Row gap={10}>
                <Input value={code} onChangeText={(v) => setCode(v.toUpperCase())} placeholder="AB12CD34" maxLength={12} style={{ flex: 1 }} />
                <Button title={L('Join', 'Sertai', 'شامل ہوں')} size="md" loading={busy === 'accept'} disabled={code.trim().length < 4}
                  onPress={() => run('accept', async () => { await px.accept(code.trim()); setCode(''); }, L('Linked. Their digest is above.', 'Dipautkan. Ringkasan mereka di atas.', 'منسلک ہو گیا۔ ان کا خلاصہ اوپر ہے۔'))} />
              </Row>
            </Card>
            {msg ? <View style={{ marginTop: 12 }}><Notice tone={msg.ok ? 'ok' : 'warn'} icon={msg.ok ? 'check' : 'alert'} text={msg.text} /></View> : null}
          </View>
        }
        right={
          <View>
            <SectionTitle icon="plus">{L('Invite someone', 'Jemput seseorang', 'کسی کو مدعو کریں')}</SectionTitle>
            <Card pad={16}>
              <Segmented value={role} onChange={(r) => { setRole(r); setPreview(null); }} options={[{ key: 'caregiver', label: L('Family or caregiver', 'Keluarga atau penjaga', 'خاندان یا نگہداشت کنندہ') }, { key: 'clinician', label: L('Clinician', 'Klinisian', 'معالج') }]} />
              <Input value={label} onChangeText={setLabel} placeholder={L('Who is this for? e.g. Sara (daughter)', 'Untuk siapa? cth. Sara (anak)', 'یہ کس کے لیے ہے؟ مثلاً سارہ (بیٹی)')} style={{ marginTop: 12 }} maxLength={60} />
              <T v="caption" color={C.muted} style={{ marginTop: 12, marginBottom: 8 }}>{L('What they may see', 'Apa yang boleh mereka lihat', 'وہ کیا دیکھ سکتے ہیں')}</T>
              <Row gap={8} style={{ flexWrap: 'wrap' }}>
                {d.scopes.map((s) => <Chip key={s} label={SCOPE_LABEL[s] ? L(...SCOPE_LABEL[s]) : s} on={scopes.includes(s)} onPress={() => toggle(s)} />)}
              </Row>
              <Row gap={10} style={{ marginTop: 16 }}>
                <Button title={L('Preview what they see', 'Pratonton paparan mereka', 'دیکھیں وہ کیا دیکھیں گے')} icon="eye" kind="secondary" size="md" style={{ flex: 1 }} loading={busy === 'preview'} disabled={!scopes.length}
                  onPress={async () => { setBusy('preview'); try { setPreview(await px.preview(scopes)); } catch (e) { setMsg({ ok: false, text: (e as Error).message }); } finally { setBusy(''); } }} />
                <Button title={L('Create code', 'Cipta kod', 'کوڈ بنائیں')} icon="key" size="md" style={{ flex: 1 }} loading={busy === 'invite'} disabled={!scopes.length}
                  onPress={() => run('invite', async () => { await px.invite(role, scopes, label.trim() || null); setLabel(''); }, L('Code created. It is listed under "Who can see my data".', 'Kod dicipta. Ia disenaraikan di bawah "Siapa boleh melihat data saya".', 'کوڈ بن گیا۔ یہ "میرا ڈیٹا کون دیکھ سکتا ہے" کے تحت درج ہے۔'))} />
              </Row>
            </Card>
            {preview ? (
              <>
                <SectionTitle icon="eye">{L('Preview: this is all they would see', 'Pratonton: ini sahaja yang mereka lihat', 'پیش نظارہ: وہ صرف یہی دیکھیں گے')}</SectionTitle>
                <DigestView d={preview} />
              </>
            ) : null}
          </View>
        } />
    </>
  );
}

/* ================================================================ medicines */
function Medicines() {
  const { L } = useL();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['meds'], queryFn: px.meds });
  const [name, setName] = useState('');
  const [dose, setDose] = useState('');
  const [times, setTimes] = useState('08:00');
  const [err, setErr] = useState('');
  const d = q.data;
  if (q.isLoading) return <Loading />;
  if (q.isError || !d) return <ErrorCard message={(q.error as Error)?.message ?? ''} onRetry={() => q.refetch()} />;
  const apply = async (fn: () => ReturnType<typeof px.meds>) => {
    setErr('');
    try { qc.setQueryData(['meds'], await fn()); qc.invalidateQueries({ queryKey: ['overview'] }); } catch (e) { setErr((e as Error).message); }
  };
  const add = () => apply(async () => {
    const r = await px.addMed(name.trim(), dose.trim() || null, times.split(/[,\s]+/).filter(Boolean));
    setName(''); setDose(''); setTimes('08:00');
    return r;
  });
  const dueLeft = d.meds.reduce((n, m) => n + m.today.filter((s) => s.due && !s.taken).length, 0);
  return (
    <>
      <View style={{ marginTop: 16 }}>
        <Grid>
          <Stat icon="pill" color={C.high} label={L('Doses logged, last 7 days', 'Dos dicatat, 7 hari lepas', 'خوراکیں، پچھلے ۷ دن')} value={d.adherence_7d != null ? String(d.adherence_7d) : '–'} unit="%" />
          <Stat icon="clock" color={C.primary} label={L('Due now', 'Perlu diambil sekarang', 'ابھی لینی ہیں')} value={String(dueLeft)} />
          <Stat icon="bell" color={C.warn} label={L('Days with a missed dose', 'Hari dengan dos terlepas', 'جن دنوں خوراک چھوٹی')} value={String(d.missed_days.length)} sub={L('past week', 'minggu lepas', 'پچھلا ہفتہ')} />
        </Grid>
      </View>
      <Cols ratio={1.3} stackGap={0}
        left={
          <View>
            <SectionTitle icon="check">{L('Today', 'Hari ini', 'آج')}</SectionTitle>
            <Card pad={16}>
              {d.meds.length ? d.meds.map((m, i) => (
                <View key={m.id} style={i ? { borderTopWidth: 1, borderTopColor: C.line, marginTop: 12, paddingTop: 12 } : null}>
                  <Row style={{ justifyContent: 'space-between' }}>
                    <View style={{ flex: 1 }}>
                      <T v="bodyStrong">{m.name}</T>
                      {m.dose ? <T v="caption" color={C.muted}>{m.dose}</T> : null}
                    </View>
                    <Pressable onPress={() => apply(() => px.deleteMed(m.id))} accessibilityLabel="Remove medicine" style={{ padding: 6 }}><Icon name="trash" size={17} color={C.faint} /></Pressable>
                  </Row>
                  <Row gap={8} style={{ marginTop: 8, flexWrap: 'wrap' }}>
                    {m.today.map((s) => (
                      <Pressable key={s.slot} onPress={() => apply(() => px.logMed(m.id, s.slot, !s.taken))} testID={`dose-${m.name}-${s.slot}`} accessibilityRole="checkbox" accessibilityState={{ checked: s.taken }}
                        style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, height: 40, borderRadius: R.md, borderWidth: 1.5,
                          borderColor: s.taken ? C.ok : s.due ? C.warn : C.line, backgroundColor: s.taken ? C.okBg : s.due ? C.warnBg : C.surface }}>
                        <View style={{ width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: s.taken ? C.ok : C.faint, backgroundColor: s.taken ? C.ok : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
                          {s.taken ? <Icon name="check" size={12} color={C.white} strokeWidth={3} /> : null}
                        </View>
                        <T v="bodyStrong" style={{ fontSize: 14, fontVariant: ['tabular-nums'] }}>{s.slot}</T>
                        <T v="caption" color={s.taken ? C.okInk : s.due ? C.warnInk : C.muted}>{s.taken ? L('taken', 'diambil', 'لے لی') : s.due ? L('due', 'perlu diambil', 'لینی ہے') : L('later', 'nanti', 'بعد میں')}</T>
                      </Pressable>
                    ))}
                  </Row>
                </View>
              )) : <T v="small" color={C.muted}>{L('No medicines yet. Add one to get a simple daily checklist.', 'Belum ada ubat. Tambah satu untuk senarai semak harian.', 'ابھی کوئی دوا نہیں۔ روزانہ کی فہرست کے لیے ایک شامل کریں۔')}</T>}
            </Card>
          </View>
        }
        right={
          <View>
            <SectionTitle icon="plus">{L('Add a medicine', 'Tambah ubat', 'دوا شامل کریں')}</SectionTitle>
            <Card pad={16}>
              <Input value={name} onChangeText={setName} placeholder={L('Name, e.g. Metformin', 'Nama, cth. Metformin', 'نام، مثلاً میٹفارمن')} maxLength={80} />
              <Input value={dose} onChangeText={setDose} placeholder={L('Dose, e.g. 500 mg (optional)', 'Dos, cth. 500 mg (pilihan)', 'خوراک، مثلاً ۵۰۰ ملی گرام (اختیاری)')} style={{ marginTop: 10 }} maxLength={40} />
              <Input value={times} onChangeText={setTimes} placeholder="08:00, 20:00" style={{ marginTop: 10 }} maxLength={40} />
              <T v="caption" color={C.faint} style={{ marginTop: 6 }}>{L('Times in 24-hour form, separated by commas.', 'Masa dalam format 24 jam, dipisahkan dengan koma.', 'اوقات ۲۴ گھنٹے کی شکل میں، کاما سے الگ۔')}</T>
              <Button title={L('Add', 'Tambah', 'شامل کریں')} icon="plus" size="md" disabled={!name.trim()} onPress={add} style={{ marginTop: 14 }} />
              {err ? <View style={{ marginTop: 10 }}><Notice tone="warn" icon="alert" text={err} /></View> : null}
            </Card>
            <View style={{ marginTop: 12 }}>
              <Notice icon="info" text={L('A reminder list only. NeuroLife never tells you which medicines to take or changes a dose. Follow your doctor and pharmacist.', 'Senarai peringatan sahaja. NeuroLife tidak menentukan ubat atau dos anda. Ikut nasihat doktor dan ahli farmasi.', 'یہ صرف یاد دہانی کی فہرست ہے۔ NeuroLife کبھی دوا یا خوراک تجویز نہیں کرتا۔ اپنے ڈاکٹر اور فارماسسٹ کی ہدایت پر عمل کریں۔')} />
            </View>
          </View>
        } />
    </>
  );
}

/* ================================================================ memory book */
function Memories() {
  const { L } = useL();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['memories'], queryFn: px.memories });
  const [title, setTitle] = useState('');
  const [story, setStory] = useState('');
  const [year, setYear] = useState('');
  const [people, setPeople] = useState('');
  const [card, setCard] = useState<{ m: MemoryItem; shown: boolean } | null>(null);
  const list = q.data ?? [];
  if (q.isLoading) return <Loading />;
  const refresh = () => qc.invalidateQueries({ queryKey: ['memories'] });
  const add = async () => {
    const y = parseInt(year, 10);
    await px.addMemory({ title: title.trim(), story: story.trim(), year: Number.isFinite(y) ? y : null, people: people.trim() || null });
    setTitle(''); setStory(''); setYear(''); setPeople('');
    refresh();
  };
  const practise = () => {
    const pool = list.filter((m) => m.id !== card?.m.id);
    const pickFrom = pool.length ? pool : list;
    setCard({ m: pickFrom[Math.floor(Math.random() * pickFrom.length)], shown: false });
  };
  return (
    <Cols ratio={1.3} stackGap={0}
      left={
        <View>
          {list.length ? (
            <>
              <SectionTitle icon="sparkle">{L('Recall practice', 'Latihan mengingat', 'یاد کرنے کی مشق')}</SectionTitle>
              <Card pad={18} style={{ backgroundColor: '#FFF7ED' }}>
                {card ? (
                  <View style={{ gap: 8 }}>
                    <T v="label" color={C.highInk}>{card.m.year ?? ''}</T>
                    <T v="h2">{card.m.title}</T>
                    {card.shown ? (
                      <>
                        {card.m.people ? <T v="bodyStrong" color={C.highInk}>{card.m.people}</T> : null}
                        <T v="body" color={C.ink2}>{card.m.story}</T>
                      </>
                    ) : <T v="body" color={C.muted}>{L('Who was there? What do you remember about it? Say it out loud, then check.', 'Siapa yang ada di sana? Apa yang anda ingat? Sebut dengan kuat, kemudian semak.', 'وہاں کون تھا؟ آپ کو کیا یاد ہے؟ بلند آواز میں کہیں، پھر دیکھیں۔')}</T>}
                    <Row gap={10} style={{ marginTop: 6 }}>
                      {!card.shown ? <Button title={L('Show the story', 'Tunjukkan cerita', 'کہانی دکھائیں')} size="md" icon="eye" onPress={() => setCard({ ...card, shown: true })} style={{ flex: 1 }} /> : null}
                      <Button title={L('Another memory', 'Kenangan lain', 'ایک اور یاد')} size="md" kind="secondary" icon="refresh" onPress={practise} style={{ flex: 1 }} />
                    </Row>
                  </View>
                ) : (
                  <View style={{ gap: 10 }}>
                    <T v="body" color={C.ink2}>{L('We show the title of one of your memories. You try to recall the people and the story before revealing it.', 'Kami tunjukkan tajuk salah satu kenangan anda. Cuba ingat orang dan ceritanya sebelum mendedahkannya.', 'ہم آپ کی کسی یاد کا عنوان دکھاتے ہیں۔ دیکھنے سے پہلے لوگوں اور کہانی کو یاد کرنے کی کوشش کریں۔')}</T>
                    <Button title={L('Start', 'Mula', 'شروع کریں')} icon="play" size="md" onPress={practise} />
                  </View>
                )}
              </Card>
            </>
          ) : null}
          <SectionTitle icon="book">{L('Your memories', 'Kenangan anda', 'آپ کی یادیں')}</SectionTitle>
          {list.length ? list.map((m) => (
            <Card key={m.id} pad={16} style={{ marginBottom: 10 }}>
              <Row style={{ justifyContent: 'space-between' }} center={false}>
                <View style={{ flex: 1 }}>
                  <T v="bodyStrong">{m.title}</T>
                  <T v="caption" color={C.muted}>{[m.year, m.people].filter(Boolean).join(' · ')}</T>
                </View>
                <Pressable onPress={async () => { await px.deleteMemory(m.id); if (card?.m.id === m.id) setCard(null); refresh(); }} accessibilityLabel="Delete memory" style={{ padding: 6 }}><Icon name="trash" size={17} color={C.faint} /></Pressable>
              </Row>
              <T v="small" color={C.ink2} style={{ marginTop: 6 }}>{m.story}</T>
            </Card>
          )) : <Card><T v="small" color={C.muted}>{L('No memories yet. Add a first one: a place, a person, a day you like to remember.', 'Belum ada kenangan. Tambah yang pertama: tempat, orang atau hari yang anda suka kenang.', 'ابھی کوئی یاد نہیں۔ پہلی یاد شامل کریں: کوئی جگہ، کوئی شخص، کوئی دن۔')}</T></Card>}
        </View>
      }
      right={
        <View>
          <SectionTitle icon="plus">{L('Add a memory', 'Tambah kenangan', 'یاد شامل کریں')}</SectionTitle>
          <Card pad={16}>
            <Input value={title} onChangeText={setTitle} placeholder={L('Title, e.g. Our first house', 'Tajuk, cth. Rumah pertama kami', 'عنوان، مثلاً ہمارا پہلا گھر')} maxLength={120} />
            <Row gap={10} style={{ marginTop: 10 }}>
              <Input value={year} onChangeText={setYear} placeholder={L('Year', 'Tahun', 'سال')} keyboardType="numeric" maxLength={4} style={{ width: 96 }} />
              <Input value={people} onChangeText={setPeople} placeholder={L('Who was there', 'Siapa yang ada', 'کون کون تھا')} maxLength={160} style={{ flex: 1 }} />
            </Row>
            <Input value={story} onChangeText={setStory} multiline placeholder={L('The story, in a few sentences', 'Ceritanya, dalam beberapa ayat', 'کہانی، چند جملوں میں')} style={{ marginTop: 10 }} maxLength={4000} />
            <Button title={L('Save memory', 'Simpan kenangan', 'یاد محفوظ کریں')} icon="check" size="md" disabled={!title.trim() || !story.trim()} onPress={add} style={{ marginTop: 14 }} />
          </Card>
          <T v="caption" color={C.faint} style={{ marginTop: 10, fontFamily: F.regular }}>
            {L('Family members can add memories together in a later version. Photos and voice notes are planned.', 'Ahli keluarga boleh menambah kenangan bersama dalam versi akan datang. Foto dan nota suara dirancang.', 'آئندہ ورژن میں خاندان کے افراد مل کر یادیں شامل کر سکیں گے۔ تصاویر اور وائس نوٹ منصوبے میں ہیں۔')}
          </T>
        </View>
      } />
  );
}
