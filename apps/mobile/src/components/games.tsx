/** The MindCheck tasks (and the NeuroVerse memory palace). Each one measures on the device and
 *  reports raw numbers through onDone; the server turns them into a 0-100 score. */
import { useEffect, useMemo, useRef, useState } from 'react';
import { LayoutChangeEvent, Pressable, StyleSheet, View } from 'react-native';

import { MindMode, pick, TaskKey, useL } from '@/lib/phases';
import { C, F, R } from '@/lib/theme';
import type { Lang } from '@/lib/types';
import { Icon, IconName } from './Icon';
import { Bar } from './module';
import { Button, Row, T } from './ui';

export type Metrics = Record<string, number>;
type GameProps = { mode: MindMode; onDone: (m: Metrics) => void };

const shuffle = <X,>(a: X[]): X[] => {
  const b = [...a];
  for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; }
  return b;
};
const median = (a: number[]) => {
  if (!a.length) return 0;
  const s = [...a].sort((x, y) => x - y), m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
const now = () => Date.now();

export const TASK_INFO: Record<TaskKey, { icon: IconName; color: string; tint: string; title: [string, string, string]; how: [string, string, string]; secs: number }> = {
  recall: { icon: 'book', color: '#8B5CF6', tint: '#F1EBFF', secs: 50,
    title: ['Word memory', 'Ingatan perkataan', 'الفاظ کی یادداشت'],
    how: ['Words appear one at a time. Then say whether you saw each word before.', 'Perkataan muncul satu demi satu. Kemudian nyatakan sama ada anda pernah melihatnya.', 'الفاظ ایک ایک کر کے آئیں گے۔ پھر بتائیں کہ آپ نے ہر لفظ پہلے دیکھا تھا یا نہیں۔'] },
  pattern: { icon: 'grid', color: '#0EA5E9', tint: '#E6F5FD', secs: 45,
    title: ['Pattern memory', 'Ingatan corak', 'ترتیب کی یادداشت'],
    how: ['Squares light up in order. Tap them back in the same order. It gets longer each time.', 'Petak menyala mengikut turutan. Ketik semula mengikut turutan yang sama.', 'خانے ترتیب سے روشن ہوں گے۔ اسی ترتیب سے انہیں دبائیں۔'] },
  stroop: { icon: 'target', color: '#F97316', tint: '#FFF0E6', secs: 40,
    title: ['Colour focus', 'Fokus warna', 'رنگ پر توجہ'],
    how: ['A colour word appears. Tap the colour of the INK, not what the word says.', 'Perkataan warna muncul. Ketik warna DAKWAT, bukan maksud perkataan.', 'رنگ کا نام لکھا آئے گا۔ لفظ نہیں، لکھائی کا رنگ دبائیں۔'] },
  trails: { icon: 'activity', color: '#10B981', tint: '#E8F8F1', secs: 35,
    title: ['Number trail', 'Jejak nombor', 'نمبروں کا راستہ'],
    how: ['Tap the numbers in order, starting from 1, as quickly as you can.', 'Ketik nombor mengikut turutan, bermula dari 1, secepat mungkin.', '۱ سے شروع کر کے نمبر ترتیب سے، جتنی جلدی ہو سکے، دبائیں۔'] },
  palace: { icon: 'cube', color: '#6366F1', tint: '#EEF0FF', secs: 60,
    title: ['Memory palace', 'Istana ingatan', 'یادوں کا محل'],
    how: ['Look where each object is in the room. Then put every object back in its place.', 'Lihat kedudukan setiap objek di dalam bilik. Kemudian letakkan semula setiap objek.', 'دیکھیں کہ کمرے میں ہر چیز کہاں رکھی ہے۔ پھر ہر چیز واپس اس کی جگہ رکھیں۔'] },
};

function Progress({ done, total, label }: { done: number; total: number; label?: string }) {
  return (
    <View style={{ marginBottom: 14 }}>
      <Row style={{ justifyContent: 'space-between', marginBottom: 6 }}>
        <T v="caption" color={C.muted}>{label ?? ''}</T>
        <T v="caption" color={C.muted} style={{ fontVariant: ['tabular-nums'] }}>{Math.min(done, total)} / {total}</T>
      </Row>
      <Bar ratio={done / total} height={6} />
    </View>
  );
}

/* ================================================================ 1. word recognition (memory) */
const WORDS: Record<Lang, string[]> = {
  en: ['river', 'candle', 'garden', 'window', 'pencil', 'blanket', 'mountain', 'ladder', 'basket', 'orange', 'bridge', 'pillow', 'engine', 'forest', 'button',
    'mirror', 'bottle', 'tiger', 'kettle', 'market', 'island', 'hammer', 'ribbon', 'village', 'doctor', 'butter', 'camera', 'saddle', 'thunder', 'carpet',
    'anchor', 'lemon', 'ticket', 'jacket', 'spider', 'harbour', 'pepper', 'violin', 'rocket', 'curtain'],
  ms: ['sungai', 'lilin', 'taman', 'tingkap', 'pensel', 'selimut', 'gunung', 'tangga', 'bakul', 'oren', 'jambatan', 'bantal', 'enjin', 'hutan', 'butang',
    'cermin', 'botol', 'harimau', 'cerek', 'pasar', 'pulau', 'tukul', 'reben', 'kampung', 'doktor', 'mentega', 'kamera', 'pelana', 'guruh', 'permaidani',
    'sauh', 'limau', 'tiket', 'jaket', 'labah', 'pelabuhan', 'lada', 'biola', 'roket', 'langsir'],
  ur: ['دریا', 'موم بتی', 'باغ', 'کھڑکی', 'پنسل', 'کمبل', 'پہاڑ', 'سیڑھی', 'ٹوکری', 'مالٹا', 'پل', 'تکیہ', 'انجن', 'جنگل', 'بٹن',
    'آئینہ', 'بوتل', 'شیر', 'کیتلی', 'بازار', 'جزیرہ', 'ہتھوڑا', 'ربن', 'گاؤں', 'ڈاکٹر', 'مکھن', 'کیمرا', 'زین', 'گرج', 'قالین',
    'لنگر', 'لیموں', 'ٹکٹ', 'کوٹ', 'مکڑی', 'بندرگاہ', 'مرچ', 'وائلن', 'راکٹ', 'پردہ'],
};

export function RecallGame({ mode, onDone }: GameProps) {
  const { L, lang } = useL();
  const n = mode === 'student' ? 10 : mode === 'senior' ? 6 : 8;
  const showMs = mode === 'senior' ? 2300 : mode === 'student' ? 1400 : 1700;
  const { targets, probes } = useMemo(() => {
    const pool = shuffle(WORDS[lang]);
    const tg = pool.slice(0, n);
    return { targets: tg, probes: shuffle([...tg.map((w) => ({ w, old: true })), ...pool.slice(n, 2 * n).map((w) => ({ w, old: false }))]) };
  }, [lang, n]);
  const [i, setI] = useState(0);            // study index, then probe index
  const [phase, setPhase] = useState<'study' | 'gap' | 'test'>('study');
  const res = useRef({ hits: 0, fa: 0 });

  useEffect(() => {
    if (phase === 'study') {
      const t = setTimeout(() => (i + 1 < n ? setI(i + 1) : (setPhase('gap'), setI(0))), showMs);
      return () => clearTimeout(t);
    }
    if (phase === 'gap') {
      const t = setTimeout(() => setPhase('test'), 1500);
      return () => clearTimeout(t);
    }
  }, [phase, i, n, showMs]);

  const answer = (saidOld: boolean) => {
    const p = probes[i];
    if (saidOld && p.old) res.current.hits++;
    if (saidOld && !p.old) res.current.fa++;
    if (i + 1 >= probes.length) onDone({ targets: n, hits: res.current.hits, false_alarms: res.current.fa });
    else setI(i + 1);
  };

  if (phase === 'study') {
    return (
      <View>
        <Progress done={i + 1} total={n} label={L('Remember these words', 'Ingat perkataan ini', 'یہ الفاظ یاد رکھیں')} />
        <View style={styles.stage}><T v="display" align="center" testID="recall-study" style={{ fontSize: 44, lineHeight: 56 }}>{targets[i]}</T></View>
      </View>
    );
  }
  if (phase === 'gap') {
    return <View style={styles.stage}><T v="h2" align="center" color={C.muted}>{L('Now, which words did you see?', 'Sekarang, perkataan mana yang anda lihat?', 'اب بتائیں، آپ نے کون سے الفاظ دیکھے؟')}</T></View>;
  }
  return (
    <View>
      <Progress done={i} total={probes.length} label={L('Did you see this word?', 'Adakah anda melihat perkataan ini?', 'کیا آپ نے یہ لفظ دیکھا تھا؟')} />
      <View style={styles.stage}><T v="display" align="center" testID={`recall-probe-${probes[i].old ? 'old' : 'new'}`} style={{ fontSize: 44, lineHeight: 56 }}>{probes[i].w}</T></View>
      <Row gap={12} style={{ marginTop: 16 }}>
        <Button title={L('New word', 'Perkataan baharu', 'نیا لفظ')} kind="secondary" onPress={() => answer(false)} style={{ flex: 1 }} />
        <Button title={L('I saw it', 'Saya nampak', 'دیکھا تھا')} onPress={() => answer(true)} style={{ flex: 1 }} />
      </Row>
    </View>
  );
}

/* ================================================================ 2. pattern span (visuospatial memory) */
export function PatternGame({ mode, onDone }: GameProps) {
  const { L } = useL();
  const side = mode === 'senior' ? 3 : 4;
  const flash = mode === 'senior' ? 800 : 600;
  const [span, setSpan] = useState(mode === 'senior' ? 2 : 3);
  const [seq, setSeq] = useState<number[]>([]);
  const [lit, setLit] = useState<number | null>(null);
  const [phase, setPhase] = useState<'show' | 'input' | 'feedback'>('show');
  const [pos, setPos] = useState(0);
  const [wrong, setWrong] = useState<number | null>(null);
  const [round, setRound] = useState(0);
  const st = useRef({ best: 1, fails: 0, taps: 0, right: 0 });

  useEffect(() => {      // play a new sequence whenever the span (or the retry counter) changes
    const s = shuffle(Array.from({ length: side * side }, (_, k) => k)).slice(0, span);
    setSeq(s); setPos(0); setWrong(null); setPhase('show');
    const timers: ReturnType<typeof setTimeout>[] = [];
    s.forEach((cell, k) => {
      timers.push(setTimeout(() => setLit(cell), 500 + k * (flash + 220)));
      timers.push(setTimeout(() => setLit(null), 500 + k * (flash + 220) + flash));
    });
    timers.push(setTimeout(() => setPhase('input'), 500 + s.length * (flash + 220)));
    return () => timers.forEach(clearTimeout);
  }, [span, round, side, flash]);

  const finish = () => onDone({ span: Math.max(2, st.current.best), accuracy: st.current.taps ? st.current.right / st.current.taps : 0 });
  const tap = (cell: number) => {
    if (phase !== 'input') return;
    st.current.taps++;
    if (cell !== seq[pos]) {
      setWrong(cell); setPhase('feedback');
      st.current.fails++;
      setTimeout(() => (st.current.fails >= 2 ? finish() : setRound((r) => r + 1)), 700);     // one more try at this length
      return;
    }
    st.current.right++;
    if (pos + 1 === seq.length) {
      st.current.best = Math.max(st.current.best, span);
      setPhase('feedback');
      setTimeout(() => (span >= Math.min(9, side * side - 1) ? finish() : setSpan(span + 1)), 500);
    } else setPos(pos + 1);
  };

  return (
    <View>
      <Progress done={span - 1} total={8} label={phase === 'show' ? L('Watch the squares', 'Perhatikan petak', 'خانے دیکھیں') : L('Tap them in the same order', 'Ketik mengikut turutan yang sama', 'اسی ترتیب سے دبائیں')} />
      <View style={{ alignSelf: 'center', width: '100%', maxWidth: 340, aspectRatio: 1, flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center', alignContent: 'center' }}>
        {Array.from({ length: side * side }, (_, k) => {
          const on = lit === k;
          const done = phase !== 'show' && seq.slice(0, pos).includes(k);
          return (
            <Pressable key={k} onPress={() => tap(k)} testID={on ? `cell-on-${k}` : `cell-${k}`}
              style={{ width: `${100 / side - 3}%`, aspectRatio: 1, borderRadius: 14,
                backgroundColor: wrong === k ? C.crit : on ? C.primary : done ? '#C9C3FF' : C.surfaceAlt, borderWidth: 1, borderColor: on ? C.primary : C.line }} />
          );
        })}
      </View>
      <T v="small" color={C.muted} align="center" style={{ marginTop: 12 }}>{L('Length', 'Panjang', 'لمبائی')}: {span}</T>
    </View>
  );
}

/* ================================================================ 3. Stroop (attention) */
const INKS = [
  { key: 'red', hex: '#DC2626', n: ['RED', 'MERAH', 'سرخ'] },
  { key: 'blue', hex: '#2563EB', n: ['BLUE', 'BIRU', 'نیلا'] },
  { key: 'green', hex: '#059669', n: ['GREEN', 'HIJAU', 'سبز'] },
  { key: 'yellow', hex: '#CA8A04', n: ['YELLOW', 'KUNING', 'پیلا'] },
] as const;

export function StroopGame({ mode, onDone }: GameProps) {
  const { L, lang } = useL();
  const total = mode === 'student' ? 20 : mode === 'senior' ? 12 : 16;
  const trials = useMemo(() => shuffle(Array.from({ length: total }, (_, k) => {
    const word = INKS[Math.floor(Math.random() * 4)];
    const congruent = k % 2 === 0;
    const ink = congruent ? word : shuffle(INKS.filter((c) => c.key !== word.key))[0];
    return { word, ink, congruent };
  })), [total]);
  const [i, setI] = useState(0);
  const [showing, setShowing] = useState(false);
  const start = useRef(0);
  const res = useRef<{ rt: number; ok: boolean; congruent: boolean }[]>([]);

  useEffect(() => {
    setShowing(false);
    const t = setTimeout(() => { setShowing(true); start.current = now(); }, 450);
    return () => clearTimeout(t);
  }, [i]);

  const answer = (key: string) => {
    if (!showing) return;
    const tr = trials[i];
    res.current.push({ rt: now() - start.current, ok: key === tr.ink.key, congruent: tr.congruent });
    if (i + 1 >= total) {
      const r = res.current, ok = r.filter((x) => x.ok);
      const base = ok.length ? ok : r;
      const con = median(base.filter((x) => x.congruent).map((x) => x.rt)), inc = median(base.filter((x) => !x.congruent).map((x) => x.rt));
      onDone({ accuracy: ok.length / r.length, median_rt_ms: Math.round(median(base.map((x) => x.rt))), interference_ms: Math.round(con && inc ? inc - con : 0), trials: total });
    } else setI(i + 1);
  };
  const tr = trials[i];
  const ix = lang === 'ms' ? 1 : lang === 'ur' ? 2 : 0;
  return (
    <View>
      <Progress done={i} total={total} label={L('Tap the colour of the ink', 'Ketik warna dakwat', 'لکھائی کا رنگ دبائیں')} />
      <View style={styles.stage}>
        {showing ? <T v="display" align="center" color={tr.ink.hex} testID={`stroop-ink-${tr.ink.key}`} style={{ fontSize: 54, lineHeight: 70, letterSpacing: 1 }}>{tr.word.n[ix]}</T>
          : <T v="display" align="center" color={C.faint}>+</T>}
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 16 }}>
        {INKS.map((c) => (
          <Pressable key={c.key} onPress={() => answer(c.key)} testID={`stroop-btn-${c.key}`} accessibilityRole="button"
            style={({ pressed }) => [styles.choice, { opacity: pressed ? 0.8 : 1 }]}>
            <View style={{ width: 18, height: 18, borderRadius: 9, backgroundColor: c.hex }} />
            <T v="bodyStrong">{c.n[ix].charAt(0) + c.n[ix].slice(1).toLowerCase()}</T>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

/* ================================================================ 4. number trail (processing speed) */
export function TrailsGame({ mode, onDone }: GameProps) {
  const { L } = useL();
  const n = mode === 'student' ? 16 : mode === 'senior' ? 10 : 14;
  const cols = 4, rows = Math.ceil(n / cols) + 1;
  const spots = useMemo(() => shuffle(Array.from({ length: cols * rows }, (_, k) => k)).slice(0, n).map((cell) => ({
    x: ((cell % cols) + 0.5 + (Math.random() - 0.5) * 0.36) / cols, y: (Math.floor(cell / cols) + 0.5 + (Math.random() - 0.5) * 0.36) / rows,
  })), [n, rows]);
  const [next, setNext] = useState(1);
  const [bad, setBad] = useState<number | null>(null);
  const [w, setW] = useState(0);
  const st = useRef({ start: now(), errors: 0 });
  const h = Math.min(430, Math.max(300, w * 0.95));
  const D = 46;

  const tap = (num: number) => {
    if (num === next) {
      if (num === 1) st.current.start = now();
      if (num === n) onDone({ seconds: Math.round((now() - st.current.start) / 100) / 10, targets: n, errors: st.current.errors });
      else setNext(num + 1);
    } else if (num > next) {
      st.current.errors++; setBad(num);
      setTimeout(() => setBad(null), 300);
    }
  };
  return (
    <View>
      <Progress done={next - 1} total={n} label={L('Tap 1, 2, 3 … in order', 'Ketik 1, 2, 3 … mengikut turutan', '۱، ۲، ۳ … ترتیب سے دبائیں')} />
      <View onLayout={(e: LayoutChangeEvent) => setW(e.nativeEvent.layout.width)} style={{ height: h, borderRadius: R.lg, backgroundColor: C.surfaceAlt, borderWidth: 1, borderColor: C.line }}>
        {w > 0 ? spots.map((s, k) => {
          const num = k + 1, done = num < next;
          return (
            <Pressable key={k} onPress={() => tap(num)} testID={`trail-${num}`}
              style={{ position: 'absolute', left: s.x * (w - D - 8) + 4, top: s.y * (h - D - 8) + 4, width: D, height: D, borderRadius: D / 2, alignItems: 'center', justifyContent: 'center',
                backgroundColor: bad === num ? C.crit : done ? '#D7F3E6' : C.white, borderWidth: 2, borderColor: bad === num ? C.crit : done ? C.ok : C.primary }}>
              <T v="bodyStrong" align="center" color={bad === num ? C.white : done ? C.okInk : C.ink} style={{ fontSize: 17 }}>{num}</T>
            </Pressable>
          );
        }) : null}
      </View>
    </View>
  );
}

/* ================================================================ 5. memory palace (spatial memory, NeuroVerse preview) */
const SPOTS: { key: string; n: [string, string, string]; x: number; y: number; icon: IconName }[] = [
  { key: 'shelf', n: ['Shelf', 'Rak', 'شیلف'], x: 0.04, y: 0.06, icon: 'book' },
  { key: 'window', n: ['Window', 'Tingkap', 'کھڑکی'], x: 0.37, y: 0.03, icon: 'sun' },
  { key: 'lamp', n: ['Lamp', 'Lampu', 'لیمپ'], x: 0.70, y: 0.06, icon: 'sparkle' },
  { key: 'sofa', n: ['Sofa', 'Sofa', 'صوفہ'], x: 0.04, y: 0.56, icon: 'bed' },
  { key: 'table', n: ['Table', 'Meja', 'میز'], x: 0.37, y: 0.60, icon: 'grid' },
  { key: 'door', n: ['Door', 'Pintu', 'دروازہ'], x: 0.70, y: 0.56, icon: 'door' },
];
const OBJECTS: { key: string; n: [string, string, string]; icon: IconName }[] = [
  { key: 'keys', n: ['Keys', 'Kunci', 'چابیاں'], icon: 'key' },
  { key: 'glasses', n: ['Glasses', 'Cermin mata', 'عینک'], icon: 'eye' },
  { key: 'phone', n: ['Phone', 'Telefon', 'فون'], icon: 'phone' },
  { key: 'watch', n: ['Watch', 'Jam tangan', 'گھڑی'], icon: 'clock' },
  { key: 'medicine', n: ['Medicine', 'Ubat', 'دوا'], icon: 'pill' },
  { key: 'letter', n: ['Letter', 'Surat', 'خط'], icon: 'mail' },
];

export function PalaceGame({ mode, onDone }: GameProps) {
  const { L } = useL();
  const n = mode === 'senior' ? 5 : 6;
  const studySecs = mode === 'senior' ? 12 : 9;
  const { placed, order } = useMemo(() => {
    const objs = shuffle(OBJECTS).slice(0, n), spots = shuffle(SPOTS.map((_, k) => k)).slice(0, n);
    return { placed: objs.map((o, k) => ({ obj: o, spot: spots[k] })), order: shuffle(objs.map((_, k) => k)) };
  }, [n]);
  const [phase, setPhase] = useState<'study' | 'test'>('study');
  const [left, setLeft] = useState(studySecs);
  const [q, setQ] = useState(0);
  const [mark, setMark] = useState<{ spot: number; ok: boolean } | null>(null);
  const correct = useRef(0);

  useEffect(() => {
    if (phase !== 'study') return;
    if (left <= 0) { setPhase('test'); return; }
    const t = setTimeout(() => setLeft(left - 1), 1000);
    return () => clearTimeout(t);
  }, [phase, left]);

  const cur = placed[order[q]];
  const choose = (spot: number) => {
    if (phase !== 'test' || mark) return;
    const ok = spot === cur.spot;
    if (ok) correct.current++;
    setMark({ spot, ok });
    setTimeout(() => {
      setMark(null);
      if (q + 1 >= n) onDone({ items: n, correct: correct.current });
      else setQ(q + 1);
    }, 550);
  };

  return (
    <View>
      {phase === 'study'
        ? <Progress done={studySecs - left} total={studySecs} label={L('Remember where everything is', 'Ingat kedudukan setiap objek', 'یاد رکھیں کہ ہر چیز کہاں ہے')} />
        : <Progress done={q} total={n} label={L('Tap the place where it was', 'Ketik tempat asalnya', 'وہ جگہ دبائیں جہاں یہ رکھی تھی')} />}
      {phase === 'test' ? (
        <Row gap={10} style={{ justifyContent: 'center', marginBottom: 12 }}>
          <View style={styles.objBig}><Icon name={cur.obj.icon} size={24} color={C.white} /></View>
          <T v="h2" testID={`palace-ask-${cur.spot}`}>{L(`Where was the ${cur.obj.n[0].toLowerCase()}?`, `Di manakah ${cur.obj.n[1].toLowerCase()}?`, `${cur.obj.n[2]} کی جگہ کون سی تھی؟`)}</T>
        </Row>
      ) : null}
      <View style={styles.room}>
        <View style={styles.floor} />
        {SPOTS.map((s, k) => {
          const here = placed.find((p) => p.spot === k);
          const m = mark?.spot === k ? mark : null;
          return (
            <Pressable key={s.key} onPress={() => choose(k)} testID={`spot-${k}`}
              style={[styles.spot, { left: `${s.x * 100}%`, top: `${s.y * 100}%` }, m && { borderColor: m.ok ? C.ok : C.crit, backgroundColor: m.ok ? C.okBg : C.critBg }]}>
              <Icon name={s.icon} size={20} color={C.muted} />
              <T v="caption" color={C.muted} align="center">{L(...s.n)}</T>
              {phase === 'study' && here ? (
                <View style={styles.obj}>
                  <Icon name={here.obj.icon} size={17} color={C.white} />
                  <T v="caption" color={C.white} style={{ fontFamily: F.semibold }}>{L(...here.obj.n)}</T>
                </View>
              ) : null}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

export function Game({ task, mode, onDone }: { task: TaskKey } & GameProps) {
  switch (task) {
    case 'recall': return <RecallGame mode={mode} onDone={onDone} />;
    case 'pattern': return <PatternGame mode={mode} onDone={onDone} />;
    case 'stroop': return <StroopGame mode={mode} onDone={onDone} />;
    case 'trails': return <TrailsGame mode={mode} onDone={onDone} />;
    case 'palace': return <PalaceGame mode={mode} onDone={onDone} />;
  }
}

export const taskTitle = (lang: Lang, task: TaskKey) => pick(lang, ...TASK_INFO[task].title);

const styles = StyleSheet.create({
  stage: { height: 190, borderRadius: R.lg, backgroundColor: C.surfaceAlt, borderWidth: 1, borderColor: C.line, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
  choice: { flexGrow: 1, flexBasis: '46%', height: 58, borderRadius: R.md, backgroundColor: C.surface, borderWidth: 1.5, borderColor: C.line, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
  room: { height: 330, borderRadius: R.lg, backgroundColor: '#F4F1FF', borderWidth: 1, borderColor: C.line, overflow: 'hidden' },
  floor: { position: 'absolute', left: 0, right: 0, bottom: 0, height: '46%', backgroundColor: '#E9E4FB' },
  spot: { position: 'absolute', width: '26%', height: 118, borderRadius: R.md, backgroundColor: 'rgba(255,255,255,0.92)', borderWidth: 2, borderColor: C.line, alignItems: 'center', justifyContent: 'flex-start', paddingTop: 10, gap: 2 },
  obj: { position: 'absolute', bottom: 8, left: 6, right: 6, height: 44, borderRadius: 12, backgroundColor: C.primary, alignItems: 'center', justifyContent: 'center', gap: 1 },
  objBig: { width: 44, height: 44, borderRadius: 14, backgroundColor: C.primary, alignItems: 'center', justifyContent: 'center' },
});
