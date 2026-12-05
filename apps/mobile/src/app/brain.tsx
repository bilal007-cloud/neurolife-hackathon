import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon, IconName } from '@/components/Icon';
import { Loading, Row, T } from '@/components/ui';
import { BrainAPI, createBrain, RegionKey, REGION_KEYS, valueHex } from '@/lib/brainScene';
import { fmtDate, ltr } from '@/lib/format';
import { HACKATHON, openKeepsake } from '@/lib/hackathon';
import { useWide } from '@/lib/layout';
import { BrainMap, BrainRegion, px, useL } from '@/lib/phases';
import { C, F, R } from '@/lib/theme';

type Tri = [string, string, string];
const INFO: Record<RegionKey, { name: Tri; role: Tri; icon: IconName; route: string }> = {
  frontal: { name: ['Frontal lobe', 'Lobus frontal', 'فرنٹل لوب'], role: ['Attention, focus and planning', 'Perhatian, fokus dan perancangan', 'توجہ، دھیان اور منصوبہ بندی'], icon: 'target', route: '/mind' },
  temporal: { name: ['Temporal lobe & hippocampus', 'Lobus temporal & hipokampus', 'ٹیمپورل لوب اور ہپوکیمپس'], role: ['Memory and hearing', 'Ingatan dan pendengaran', 'یادداشت اور سماعت'], icon: 'book', route: '/mind' },
  parietal: { name: ['Parietal lobe', 'Lobus parietal', 'پیرائٹل لوب'], role: ['Space, patterns and where things are', 'Ruang, corak dan kedudukan', 'جگہ، ترتیب اور چیزوں کا مقام'], icon: 'grid', route: '/verse' },
  occipital: { name: ['Occipital lobe', 'Lobus oksipital', 'آکسیپیٹل لوب'], role: ['Vision and visual search', 'Penglihatan dan carian visual', 'بینائی اور نظر سے تلاش'], icon: 'eye', route: '/risk' },
  speech: { name: ['Language areas', 'Kawasan bahasa', 'زبان کے حصے'], role: ['Speech and finding words', 'Pertuturan dan mencari perkataan', 'بولنا اور الفاظ ڈھونڈنا'], icon: 'mic', route: '/voice' },
  cerebellum: { name: ['Cerebellum', 'Serebelum', 'سیریبیلم'], role: ['Balance and coordination', 'Keseimbangan dan koordinasi', 'توازن اور ہم آہنگی'], icon: 'steps', route: '/body' },
  brainstem: { name: ['Brainstem & sleep centres', 'Batang otak & pusat tidur', 'دماغی تنا اور نیند کے مراکز'], role: ['Sleep, breathing and heart rhythm', 'Tidur, pernafasan dan rentak jantung', 'نیند، سانس اور دل کی دھڑکن'], icon: 'moon', route: '/body' },
  vessels: { name: ['Blood vessels', 'Saluran darah', 'خون کی نالیاں'], role: ['Blood flow to the brain', 'Aliran darah ke otak', 'دماغ تک خون کی روانی'], icon: 'drop', route: '/reports' },
};
const BG = '#060A18', CARD = 'rgba(255,255,255,0.055)', LINE = 'rgba(160,190,255,0.16)', INK = '#E8F1FF', SUB = 'rgba(232,241,255,0.66)', FAINT = 'rgba(232,241,255,0.42)';
type Mode = 'now' | 'time' | 'future';

function download(name: string, href: string) {
  const a = document.createElement('a');
  a.href = href; a.download = name; a.click();
}

export default function BrainMapScreen() {
  const { L, lang } = useL();
  const wide = useWide();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const q = useQuery({ queryKey: ['brain'], queryFn: px.brain });
  const d = q.data;
  const web = Platform.OS === 'web';
  const host = useRef<unknown>(null);
  const api = useRef<BrainAPI | null>(null);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState('');
  const [sel, setSel] = useState<RegionKey | null>(null);
  const [mode, setMode] = useState<Mode>('now');
  const [week, setWeek] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [vessels, setVessels] = useState(false);
  const [tour, setTour] = useState<{ i: number; text: string } | null>(null);
  const tourRef = useRef(0);
  const name = (k: RegionKey) => L(...INFO[k].name);

  const regions: BrainRegion[] = useMemo(() => (!d ? [] : mode === 'future' ? d.future.regions : d.regions), [d, mode]);
  const byKey = useMemo(() => Object.fromEntries(regions.map((r) => [r.key, r])) as Record<string, BrainRegion>, [regions]);

  /* ---------- create the scene once the data is here */
  useEffect(() => {
    if (!web || !d || !host.current) return;
    let gone = false;
    createBrain(host.current as unknown as HTMLElement, {
      onSelect: (k) => setSel(k),
      labels: Object.fromEntries(REGION_KEYS.map((k) => [k, name(k)])) as Record<RegionKey, string>,
      compact: !wide,
    }).then((b) => {
      if (gone) { b.dispose(); return; }
      api.current = b;
      b.setValues(Object.fromEntries(d.regions.map((r) => [r.key, null])), 0);
      setTimeout(() => b.setValues(Object.fromEntries(d.regions.map((r) => [r.key, r.value])), 1600), 250);
      b.setActivity(Math.min(1, d.activity.sessions_week / 20 + d.activity.streak / 30));
      setReady(true);
    }).catch((e) => setFailed(String(e?.message ?? e)));
    return () => { gone = true; api.current?.dispose(); api.current = null; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [web, !!d]);

  /* ---------- colours follow the mode */
  useEffect(() => {
    if (!api.current || !d) return;
    if (mode === 'time' && d.weeks.length) api.current.setValues(d.weeks[Math.min(week, d.weeks.length - 1)].values, 650);
    else api.current.setValues(Object.fromEntries(regions.map((r) => [r.key, r.value])), 900);
    api.current.setAttention(mode === 'now' ? (d.regions.filter((r) => r.dropping).map((r) => r.key) as RegionKey[]) : []);
  }, [mode, week, regions, d, ready]);

  useEffect(() => {
    if (!playing || !d) return;
    const t = setTimeout(() => {
      if (week + 1 >= d.weeks.length) setPlaying(false); else setWeek(week + 1);
    }, 1300);
    return () => clearTimeout(t);
  }, [playing, week, d]);

  useEffect(() => { api.current?.showVessels(vessels || sel === 'vessels'); }, [vessels, sel]);
  useEffect(() => () => { if (web && typeof speechSynthesis !== 'undefined') speechSynthesis.cancel(); }, [web]);

  const choose = (k: RegionKey | null) => { setSel(k); api.current?.select(k, true); };

  /* ---------- spoken guided tour */
  const sentence = useCallback((r: BrainRegion): string => {
    const k = r.key as RegionKey;
    const parts = [`${name(k)}. ${L(...INFO[k].role)}.`];
    if (r.value == null) parts.push(L('There is no data for this area yet.', 'Belum ada data untuk kawasan ini.', 'اس حصے کے لیے ابھی ڈیٹا نہیں ہے۔'));
    else parts.push(L(`Your signals here average ${Math.round(r.value)} out of 100.`, `Purata isyarat anda di sini ${Math.round(r.value)} daripada 100.`, `یہاں آپ کے اشاروں کا اوسط ۱۰۰ میں سے ${Math.round(r.value)} ہے۔`));
    if (r.change != null && r.change <= -5 && !r.lower.length) parts.push(L(`That is ${Math.round(-r.change)} points lower than your own past weeks.`, `Itu ${Math.round(-r.change)} mata lebih rendah daripada minggu-minggu lepas anda.`, `یہ آپ کے پچھلے ہفتوں سے ${Math.round(-r.change)} پوائنٹ کم ہے۔`));
    if (r.lower.length) parts.push(L(`${r.lower.join(' and ')} is below your usual this week.`, `${r.lower.join(' dan ')} di bawah kebiasaan anda minggu ini.`, `${r.lower.join(' اور ')} اس ہفتے آپ کے معمول سے کم ہے۔`));
    if (r.flags.length) parts.push(L(`Something you can act on: ${r.flags.map((f) => f.label.toLowerCase()).join(', ')}.`, `Perkara yang boleh diambil tindakan: ${r.flags.map((f) => f.label).join(', ')}.`, `جس پر آپ عمل کر سکتے ہیں: ${r.flags.map((f) => f.label).join('، ')}۔`));
    return parts.join(' ');
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lang]);

  const stopTour = () => { tourRef.current++; setTour(null); if (typeof speechSynthesis !== 'undefined') speechSynthesis.cancel(); };
  const startTour = async () => {
    if (!d) return;
    const id = ++tourRef.current;
    setMode('now'); setPlaying(false);
    const stops = d.regions.filter((r) => r.value != null || r.flags.length);
    const synth = typeof speechSynthesis !== 'undefined' ? speechSynthesis : null;
    const want = lang === 'ms' ? 'ms' : lang === 'ur' ? 'ur' : 'en';
    const voice = synth?.getVoices().find((v) => v.lang.toLowerCase().startsWith(want)) ?? null;
    const speak = (text: string) => new Promise<void>((res) => {
      if (!synth || (!voice && want !== 'en')) { setTimeout(res, Math.max(3500, text.length * 55)); return; }
      const u = new SpeechSynthesisUtterance(text);
      if (voice) u.voice = voice;
      u.lang = voice?.lang ?? 'en-US'; u.rate = 0.98;
      let done = false;
      const fin = () => { if (!done) { done = true; res(); } };
      u.onend = fin; u.onerror = fin;
      setTimeout(fin, Math.max(6000, text.length * 95));
      synth.speak(u);
    });
    const intro = L("This is your brain map. Colours come from your own check-ins: green is your usual or better, amber and coral need attention. Let's take a short tour.",
      'Ini peta otak anda. Warna datang daripada semakan anda sendiri: hijau ialah kebiasaan anda, jingga perlu perhatian. Mari kita mulakan lawatan ringkas.',
      'یہ آپ کا دماغی نقشہ ہے۔ رنگ آپ کی اپنی جانچ سے آتے ہیں: سبز یعنی معمول کے مطابق، نارنجی یعنی توجہ طلب۔ آئیے ایک مختصر دورہ کریں۔');
    choose(null);
    setTour({ i: -1, text: intro });
    await speak(intro);
    for (let i = 0; i < stops.length; i++) {
      if (id !== tourRef.current) return;
      choose(stops[i].key as RegionKey);
      const text = sentence(stops[i]);
      setTour({ i, text });
      await new Promise((r) => setTimeout(r, 700));
      if (id !== tourRef.current) return;
      await speak(text);
    }
    if (id === tourRef.current) setTour(null);
  };

  /* ---------- exports */
  const stamp = new Date().toISOString().slice(0, 10);
  const saveImage = () => api.current && download(`neurolife-brain-${stamp}.png`, api.current.snapshot(L('My brain map', 'Peta otak saya', 'میرا دماغی نقشہ'), `${fmtDate(stamp, lang, 'long')} · NeuroLife`));
  const saveBlob = (blob: Blob, file: string) => { const u = URL.createObjectURL(blob); download(file, u); setTimeout(() => URL.revokeObjectURL(u), 2000); };

  const selR = sel ? byKey[sel] : null;
  const curWeek = d && d.weeks.length ? d.weeks[Math.min(week, d.weeks.length - 1)] : null;
  const canvasH = wide ? Math.max(560, height) : Math.min(430, Math.max(340, height * 0.48));

  /* ---------------------------------------------------------------- panel */
  const panel = !d ? null : (
    <View style={{ gap: 14 }}>
      {/* mode switch */}
      <View style={styles.seg}>
        {([['now', L('This week', 'Minggu ini', 'اس ہفتے'), 'brain'], ['time', L('Over time', 'Dari masa ke masa', 'وقت کے ساتھ'), 'clock'], ['future', L('Future you', 'Anda akan datang', 'آنے والا آپ'), 'sparkle']] as [Mode, string, IconName][]).map(([k, label, icon]) => (
          <Pressable key={k} onPress={() => { stopTour(); setMode(k); setPlaying(k === 'time'); if (k === 'time') setWeek(0); }} testID={`brain-mode-${k}`}
            style={[styles.segItem, mode === k && { backgroundColor: 'rgba(255,255,255,0.14)' }]}>
            <Icon name={icon} size={15} color={mode === k ? INK : FAINT} />
            <T v="caption" color={mode === k ? INK : FAINT} style={{ fontFamily: F.semibold, fontSize: 12.5 }}>{label}</T>
          </Pressable>
        ))}
      </View>

      {mode === 'time' && curWeek ? (
        <View style={styles.card}>
          <Row style={{ justifyContent: 'space-between' }}>
            <View>
              <T v="label" color={FAINT}>{L('Week of', 'Minggu', 'ہفتہ')}</T>
              <T v="h2" color={INK} testID="brain-week">{fmtDate(curWeek.day, lang, 'long')}</T>
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              <T v="label" color={FAINT}>{L('Score', 'Skor', 'اسکور')}</T>
              <T v="h2" color="#5EEAD4">{curWeek.score ?? '–'}</T>
            </View>
          </Row>
          <Row gap={4} style={{ marginTop: 12 }}>
            {d.weeks.map((w, i) => (
              <Pressable key={w.day} onPress={() => { setPlaying(false); setWeek(i); }} style={{ flex: 1, height: 26, justifyContent: 'center' }}>
                <View style={{ height: i === week ? 10 : 6, borderRadius: 5, backgroundColor: i <= week ? '#5EEAD4' : 'rgba(255,255,255,0.14)' }} />
              </Pressable>
            ))}
          </Row>
          <Row gap={10} style={{ marginTop: 10 }}>
            <Pressable onPress={() => { if (week + 1 >= d.weeks.length) setWeek(0); setPlaying(!playing); }} style={styles.btnGhost}>
              <Icon name={playing ? 'stop' : 'play'} size={15} color={INK} />
              <T v="caption" color={INK} style={{ fontFamily: F.semibold }}>{playing ? L('Pause', 'Jeda', 'روکیں') : L('Play the last 2 months', 'Mainkan 2 bulan lepas', 'پچھلے ۲ ماہ چلائیں')}</T>
            </Pressable>
          </Row>
        </View>
      ) : null}

      {mode === 'future' ? (
        <View style={[styles.card, { borderColor: 'rgba(192,132,252,0.45)' }]}>
          <T v="label" color="#D8B4FE">{L('If these changed', 'Jika perkara ini berubah', 'اگر یہ بدل جائیں')}</T>
          <View style={{ marginTop: 8, gap: 6 }}>
            {d.future.applied.length ? d.future.applied.map((a) => (
              <Row key={a.key} gap={8}><Icon name="check" size={14} color="#D8B4FE" strokeWidth={2.6} /><T v="small" color={INK}>{a.text}</T></Row>
            )) : <T v="small" color={SUB}>{L('Your habits already meet these targets.', 'Tabiat anda sudah mencapai sasaran ini.', 'آپ کی عادات پہلے ہی ان اہداف پر ہیں۔')}</T>}
          </View>
          <T v="caption" color={FAINT} style={{ marginTop: 10, lineHeight: 17 }}>
            {L('Only these inputs change. Your thinking and voice results stay exactly as they are: nothing here predicts how a brain would change.',
              'Hanya input ini berubah. Keputusan minda dan suara anda kekal: tiada apa-apa di sini meramalkan perubahan otak.',
              'صرف یہ چیزیں بدلتی ہیں۔ آپ کے ذہنی اور آواز کے نتائج ویسے ہی رہتے ہیں: یہاں کچھ بھی دماغ میں تبدیلی کی پیش گوئی نہیں کرتا۔')}
          </T>
        </View>
      ) : null}

      {/* selected region */}
      {selR && sel ? (
        <View style={[styles.card, { borderColor: valueHex(selR.value) + '88' }]} testID="brain-detail">
          <Row gap={12}>
            <View style={[styles.regIcon, { backgroundColor: valueHex(selR.value) + '26' }]}><Icon name={INFO[sel].icon} size={20} color={valueHex(selR.value)} /></View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <T v="h3" color={INK}>{name(sel)}</T>
              <T v="caption" color={SUB}>{L(...INFO[sel].role)}</T>
            </View>
            <T v="num" color={valueHex(selR.value)} style={{ fontSize: 30 }}>{selR.value != null ? Math.round(selR.value) : '–'}</T>
          </Row>
          {mode === 'now' && selR.change != null && Math.abs(selR.change) >= 3 ? (
            <Row gap={6} style={{ marginTop: 10 }}>
              <Icon name={selR.change < 0 ? 'arrowDown' : 'arrowUp'} size={14} color={selR.change < 0 ? '#FDBA74' : '#5EEAD4'} strokeWidth={2.4} />
              <T v="caption" color={selR.change < 0 ? '#FDBA74' : '#5EEAD4'} style={{ fontFamily: F.semibold }}>
                {L(`${selR.change > 0 ? '+' : ''}${Math.round(selR.change)} compared with your own past weeks`, `${selR.change > 0 ? '+' : ''}${Math.round(selR.change)} berbanding minggu-minggu lepas anda`, `اپنے پچھلے ہفتوں کے مقابلے میں ${ltr(String(Math.round(selR.change)))}`)}
              </T>
            </Row>
          ) : null}
          <View style={{ marginTop: 12, gap: 8 }}>
            {selR.sources.map((s) => (
              <Row key={s.key + s.kind} gap={10}>
                <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: valueHex(s.value) }} />
                <T v="small" color={INK} style={{ flex: 1 }}>{s.label}</T>
                {s.flag === 'lower' ? <T v="caption" color="#FDBA74">{L('below your usual', 'di bawah kebiasaan', 'معمول سے کم')}</T> : null}
                <T v="bodyStrong" color={INK} style={{ fontVariant: ['tabular-nums'], minWidth: 30 }} align="right">{s.value != null ? Math.round(s.value) : '–'}</T>
              </Row>
            ))}
            {selR.flags.map((f) => (
              <View key={f.key} style={styles.flag}>
                <Row gap={8}><Icon name="alert" size={14} color="#FDBA74" /><T v="small" color="#FED7AA" style={{ fontFamily: F.semibold, flex: 1 }}>{f.label}</T></Row>
                <T v="caption" color={SUB} style={{ marginTop: 3, lineHeight: 17 }}>{f.evidence ? `${f.evidence}. ` : ''}{f.action}</T>
              </View>
            ))}
          </View>
          {!HACKATHON ? (
            <Pressable onPress={() => router.push(INFO[sel].route as never)} style={[styles.btnGhost, { marginTop: 12, alignSelf: 'flex-start' }]}>
              <T v="caption" color={INK} style={{ fontFamily: F.semibold }}>{L('Open the module', 'Buka modul', 'ماڈیول کھولیں')}</T>
              <Icon name="arrowRight" size={14} color={INK} />
            </Pressable>
          ) : null}
        </View>
      ) : (
        <View style={styles.card}>
          <T v="small" color={SUB}>{web ? L('Drag to turn the brain. Tap an area to see which of your check-ins colour it.', 'Seret untuk memusingkan otak. Ketik satu kawasan untuk melihat semakan yang mewarnainya.', 'دماغ گھمانے کے لیے کھینچیں۔ کسی حصے کو دبائیں اور دیکھیں کون سی جانچ اسے رنگ دیتی ہے۔')
            : L('Tap an area below to see which of your check-ins colour it.', 'Ketik satu kawasan di bawah.', 'نیچے کسی حصے کو دبائیں۔')}</T>
        </View>
      )}

      {/* region list = legend */}
      <View style={styles.card}>
        {REGION_KEYS.map((k, i) => {
          const r = byKey[k];
          const v = mode === 'time' && curWeek ? curWeek.values[k] : r?.value;
          return (
            <Pressable key={k} onPress={() => { stopTour(); choose(sel === k ? null : k); }} testID={`brain-region-${k}`}
              style={[{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 }, i ? { borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.06)' } : null]}>
              <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: valueHex(v), shadowColor: valueHex(v), shadowOpacity: 0.9, shadowRadius: 6 }} />
              <T v="small" color={sel === k ? INK : SUB} style={{ flex: 1, fontFamily: sel === k ? F.semibold : F.regular }}>{name(k)}</T>
              {mode === 'now' && r?.dropping ? <Icon name="arrowDown" size={13} color="#FDBA74" strokeWidth={2.6} /> : null}
              {r?.flags.length ? <Icon name="alert" size={13} color="#FDBA74" /> : null}
              <View style={{ width: 70, height: 5, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.08)', overflow: 'hidden' }}>
                <View style={{ width: `${v ?? 0}%`, height: 5, backgroundColor: valueHex(v) }} />
              </View>
              <T v="caption" color={INK} style={{ width: 24, fontVariant: ['tabular-nums'] }} align="right">{v != null ? Math.round(v) : '–'}</T>
            </Pressable>
          );
        })}
        <Row gap={12} style={{ marginTop: 10, flexWrap: 'wrap' }}>
          {[[86, L('Strong', 'Kuat', 'مضبوط')], [70, L('Fair', 'Sederhana', 'درمیانہ')], [52, L('Low', 'Rendah', 'کم')], [null, L('No data yet', 'Tiada data', 'ڈیٹا نہیں')]].map(([v, l]) => (
            <Row key={String(l)} gap={5}><View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: valueHex(v as number | null) }} /><T v="caption" color={FAINT} style={{ fontSize: 11 }}>{l}</T></Row>
          ))}
          <Row gap={5}><Icon name="arrowDown" size={11} color="#FDBA74" strokeWidth={2.6} /><T v="caption" color={FAINT} style={{ fontSize: 11 }}>{L('Pulses amber: lower than your own past weeks', 'Berdenyut jingga: lebih rendah daripada minggu lepas anda', 'نارنجی دھڑکن: آپ کے پچھلے ہفتوں سے کم')}</T></Row>
          <Row gap={5}><Icon name="alert" size={11} color="#FDBA74" /><T v="caption" color={FAINT} style={{ fontSize: 11 }}>{L('A risk factor you can act on', 'Faktor risiko yang boleh diubah', 'خطرے کا عامل جس پر عمل ممکن ہے')}</T></Row>
        </Row>
      </View>

      {web ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          <Pressable onPress={() => setVessels(!vessels)} style={[styles.btnGhost, vessels && { backgroundColor: 'rgba(255,255,255,0.14)' }]}>
            <Icon name="drop" size={15} color={INK} /><T v="caption" color={INK} style={{ fontFamily: F.semibold }}>{L('Blood vessels', 'Saluran darah', 'خون کی نالیاں')}</T>
          </Pressable>
          <Pressable onPress={saveImage} style={styles.btnGhost}><Icon name="image" size={15} color={INK} /><T v="caption" color={INK} style={{ fontFamily: F.semibold }}>{L('Save image', 'Simpan imej', 'تصویر محفوظ کریں')}</T></Pressable>
          <Pressable onPress={() => api.current && saveBlob(api.current.exportSTL(), `neurolife-brain-${stamp}.stl`)} style={styles.btnGhost} testID="brain-stl">
            <Icon name="cube" size={15} color={INK} /><T v="caption" color={INK} style={{ fontFamily: F.semibold }}>{L('3D print file (STL)', 'Fail cetakan 3D (STL)', 'تھری ڈی پرنٹ فائل (STL)')}</T>
          </Pressable>
          <Pressable onPress={() => api.current && saveBlob(api.current.exportGLB(), `neurolife-brain-${stamp}.glb`)} style={styles.btnGhost} testID="brain-glb">
            <Icon name="download" size={15} color={INK} /><T v="caption" color={INK} style={{ fontFamily: F.semibold }}>{L('Colour 3D model (GLB)', 'Model 3D berwarna (GLB)', 'رنگین تھری ڈی ماڈل (GLB)')}</T>
          </Pressable>
          <Pressable onPress={openKeepsake} style={[styles.btnGhost, { borderColor: 'rgba(94,234,212,0.45)' }]} testID="brain-keepsake">
            <Icon name="sparkle" size={15} color="#5EEAD4" /><T v="caption" color={INK} style={{ fontFamily: F.semibold }}>{L('Hi3D keepsake', 'Cenderamata Hi3D', 'Hi3D یادگار')}</T>
          </Pressable>
        </View>
      ) : null}

      <T v="caption" color={FAINT} style={{ lineHeight: 17 }}>{d.note}</T>
    </View>
  );

  /* ---------------------------------------------------------------- layout */
  const titleBlock = (
    <>
      <Row gap={10}>
        {!wide && !HACKATHON ? (
          <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} style={styles.round}><Icon name="chevronLeft" size={20} color={INK} /></Pressable>
        ) : null}
        <View style={styles.badge}><View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: '#5EEAD4' }} /><T v="caption" color={INK} style={{ fontFamily: F.semibold }}>{L('Live from your data', 'Langsung daripada data anda', 'آپ کے ڈیٹا سے براہِ راست')}</T></View>
      </Row>
      <T v="display" color={INK} style={{ marginTop: 14, fontSize: wide ? 40 : 30, lineHeight: wide ? 46 : 36 }}>{L('Your brain map', 'Peta otak anda', 'آپ کا دماغی نقشہ')}</T>
      <T v="small" color={SUB} style={{ maxWidth: 380 }}>{L('Every check-in you do lights up the part of the brain it exercises.', 'Setiap semakan menyalakan bahagian otak yang dilatihnya.', 'ہر جانچ دماغ کے اس حصے کو روشن کرتی ہے جس کی وہ مشق کرواتی ہے۔')}</T>
    </>
  );
  const stage = web ? (
    <>
    {!wide ? <View style={{ paddingTop: insets.top + 12, paddingHorizontal: 16 }}>{titleBlock}</View> : null}
    <View style={{ height: canvasH, position: 'relative', overflow: 'hidden' }}>
      <View ref={host as never} style={StyleSheet.absoluteFill} testID="brain-canvas" />
      {!ready && !failed ? <View style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center' }]} pointerEvents="none"><Loading /></View> : null}
      {failed ? <View style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center', padding: 30 }]}><T v="small" color={SUB} align="center">{L('The 3D view could not start on this device.', 'Paparan 3D tidak dapat dimulakan.', 'تھری ڈی منظر اس آلے پر شروع نہیں ہو سکا۔')} {failed}</T></View> : null}
      {/* title overlay (desktop) */}
      {wide ? (
        <View pointerEvents="box-none" style={{ position: 'absolute', left: 32, top: insets.top + 26, right: 16 }}>
          {titleBlock}
        </View>
      ) : null}
      {/* tour captions */}
      {tour ? (
        <View style={[styles.caption, { left: wide ? 32 : 12, right: wide ? 32 : 12 }]}>
          <Row gap={10} center={false}>
            <Icon name="speaker" size={18} color="#5EEAD4" />
            <T v="body" color={INK} style={{ flex: 1 }} testID="brain-caption">{tour.text}</T>
            <Pressable onPress={stopTour} style={styles.round}><Icon name="x" size={16} color={INK} /></Pressable>
          </Row>
        </View>
      ) : null}
      {ready && !tour ? (
        <Pressable onPress={startTour} testID="brain-tour" style={[styles.tourBtn, { left: wide ? 32 : 16 }]}>
          <Icon name="play" size={16} color="#04111a" /><T v="bodyStrong" color="#04111a" style={{ fontSize: 14 }}>{L('Guided tour', 'Lawatan berpandu', 'رہنمائی والا دورہ')}</T>
        </Pressable>
      ) : null}
    </View>
    </>
  ) : (
    <View style={{ paddingTop: insets.top + 12, paddingHorizontal: 16 }}>
      {!HACKATHON ? <Row gap={10}><Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} style={styles.round}><Icon name="chevronLeft" size={20} color={INK} /></Pressable></Row> : null}
      <T v="display" color={INK} style={{ marginTop: 14, fontSize: 30 }}>{L('Your brain map', 'Peta otak anda', 'آپ کا دماغی نقشہ')}</T>
      <T v="small" color={SUB}>{L('The interactive 3D view runs in the web app. Here is the same map as a list.', 'Paparan 3D interaktif berjalan dalam aplikasi web.', 'انٹرایکٹو تھری ڈی منظر ویب ایپ میں چلتا ہے۔ یہاں وہی نقشہ فہرست کی شکل میں ہے۔')}</T>
    </View>
  );

  if (q.isLoading) return <View style={{ flex: 1, backgroundColor: BG, justifyContent: 'center' }}><Loading /></View>;
  if (q.isError || !d) return <View style={{ flex: 1, backgroundColor: BG, padding: 30, justifyContent: 'center' }}><T color={SUB} align="center">{(q.error as Error)?.message}</T></View>;

  if (wide) {
    return (
      <View style={{ flex: 1, flexDirection: 'row', backgroundColor: BG }}>
        <View style={{ flex: 1, minWidth: 0 }}>{stage}</View>
        <ScrollView style={{ width: 420, flexGrow: 0, borderLeftWidth: 1, borderLeftColor: LINE }} contentContainerStyle={{ padding: 22, paddingTop: insets.top + 26, paddingBottom: 40 }}>{panel}</ScrollView>
      </View>
    );
  }
  return (
    <ScrollView style={{ flex: 1, backgroundColor: BG }} contentContainerStyle={{ paddingBottom: 60 }}>
      {stage}
      <View style={{ padding: 16 }}>{panel}</View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: CARD, borderRadius: R.lg, borderWidth: 1, borderColor: LINE, padding: 16 },
  seg: { flexDirection: 'row', backgroundColor: 'rgba(255,255,255,0.05)', borderRadius: R.pill, padding: 4, borderWidth: 1, borderColor: LINE },
  segItem: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 9, borderRadius: R.pill },
  btnGhost: { flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 13, height: 36, borderRadius: R.pill, borderWidth: 1, borderColor: LINE, backgroundColor: 'rgba(255,255,255,0.05)' },
  regIcon: { width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  flag: { backgroundColor: 'rgba(253,186,116,0.09)', borderRadius: R.md, padding: 10, borderWidth: 1, borderColor: 'rgba(253,186,116,0.25)' },
  round: { width: 36, height: 36, borderRadius: 18, backgroundColor: 'rgba(255,255,255,0.1)', alignItems: 'center', justifyContent: 'center' },
  badge: { flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 12, height: 30, borderRadius: R.pill, backgroundColor: 'rgba(94,234,212,0.12)', borderWidth: 1, borderColor: 'rgba(94,234,212,0.3)' },
  caption: { position: 'absolute', bottom: 22, padding: 16, borderRadius: R.lg, backgroundColor: 'rgba(8,14,34,0.86)', borderWidth: 1, borderColor: LINE },
  tourBtn: { position: 'absolute', bottom: 24, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 18, height: 44, borderRadius: R.pill, backgroundColor: '#5EEAD4' },
});
