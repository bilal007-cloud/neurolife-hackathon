import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useWide } from '@/lib/layout';
import { CogTask, MindMode, px, TaskKey, useL } from '@/lib/phases';
import { C, R } from '@/lib/theme';
import { Game, Metrics, TASK_INFO } from './games';
import { Icon } from './Icon';
import { FlagPill } from './module';
import { Button, Card, IconBubble, Loading, Row, Screen, T } from './ui';

/** Runs a queue of tasks: instructions, the task itself, then the saved score against the personal baseline. */
export function GameRunner({ queue, mode, onClose }: { queue: TaskKey[]; mode: MindMode; onClose: () => void }) {
  const { L } = useL();
  const qc = useQueryClient();
  const wide = useWide();
  const insets = useSafeAreaInsets();
  const [ix, setIx] = useState(0);
  const [phase, setPhase] = useState<'intro' | 'play' | 'saving' | 'result' | 'error'>('intro');
  const [result, setResult] = useState<{ score: number; task: CogTask } | null>(null);
  const [error, setError] = useState('');
  const task = queue[ix];
  const info = TASK_INFO[task];
  const last = ix + 1 >= queue.length;

  const done = async (metrics: Metrics) => {
    setPhase('saving');
    try {
      const r = await px.mindSession(task, metrics);
      setResult(r);
      setPhase('result');
      qc.invalidateQueries({ queryKey: ['mind'] });
      qc.invalidateQueries({ queryKey: ['overview'] });
    } catch (e) {
      setError((e as Error).message);
      setPhase('error');
    }
  };
  const next = () => {
    if (last) return onClose();
    setIx(ix + 1); setResult(null); setPhase('intro');
  };

  return (
    <Screen narrow>
      <View style={{ paddingTop: insets.top + (wide ? 34 : 14) }}>
        <Row style={{ justifyContent: 'space-between', marginBottom: 14 }}>
          <Row gap={10}>
            <IconBubble name={info.icon} color={info.color} bg={info.tint} size={40} />
            <View>
              <T v="h2">{L(...info.title)}</T>
              {queue.length > 1 ? <T v="caption" color={C.muted}>{L('Task', 'Tugasan', 'ٹاسک')} {ix + 1} / {queue.length}</T> : null}
            </View>
          </Row>
          <Pressable onPress={onClose} accessibilityLabel="Close" testID="game-close"
            style={{ width: 38, height: 38, borderRadius: 19, backgroundColor: C.surface, borderWidth: 1, borderColor: C.line, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="x" size={18} color={C.muted} />
          </Pressable>
        </Row>

        <Card pad={wide ? 26 : 18}>
          {phase === 'intro' ? (
            <View style={{ alignItems: 'center', paddingVertical: 14, gap: 14 }}>
              <IconBubble name={info.icon} color={info.color} bg={info.tint} size={76} />
              <T v="h2" align="center">{L(...info.title)}</T>
              <T v="body" color={C.ink2} align="center" style={{ maxWidth: 420 }}>{L(...info.how)}</T>
              <T v="caption" color={C.faint} align="center">{L('About', 'Kira-kira', 'تقریباً')} {info.secs} {L('seconds', 'saat', 'سیکنڈ')}</T>
              <Button title={L('Start', 'Mula', 'شروع کریں')} icon="play" onPress={() => setPhase('play')} style={{ alignSelf: 'stretch', marginTop: 6 }} />
            </View>
          ) : null}
          {phase === 'play' ? <Game key={`${task}-${ix}`} task={task} mode={mode} onDone={done} /> : null}
          {phase === 'saving' ? <Loading label={L('Saving your result…', 'Menyimpan keputusan…', 'نتیجہ محفوظ ہو رہا ہے…')} /> : null}
          {phase === 'error' ? (
            <View style={{ gap: 12, paddingVertical: 10 }}>
              <T v="bodyStrong">{L('This result could not be saved.', 'Keputusan tidak dapat disimpan.', 'نتیجہ محفوظ نہیں ہو سکا۔')}</T>
              <T v="small" color={C.muted}>{error}</T>
              <Button title={L('Close', 'Tutup', 'بند کریں')} kind="secondary" onPress={onClose} />
            </View>
          ) : null}
          {phase === 'result' && result ? (
            <View style={{ alignItems: 'center', paddingVertical: 10, gap: 10 }}>
              <T v="label" color={C.muted}>{L('Your score', 'Skor anda', 'آپ کا اسکور')}</T>
              <T v="display" testID="game-score" style={{ fontSize: 64, lineHeight: 70, color: info.color }}>{Math.round(result.score)}</T>
              <FlagPill flag={result.task.flag} />
              <View style={{ alignSelf: 'stretch', backgroundColor: C.surfaceAlt, borderRadius: R.md, padding: 14, marginTop: 6 }}>
                <T v="small" color={C.ink2} align="center">
                  {result.task.baseline
                    ? L(`Your personal baseline for this task is ${result.task.baseline.mean}.`, `Garis dasar peribadi anda untuk tugasan ini ialah ${result.task.baseline.mean}.`, `اس ٹاسک میں آپ کا ذاتی معمول ${result.task.baseline.mean} ہے۔`)
                    : L('We are still learning what is normal for you. Keep going for 14 days to set your baseline.', 'Kami masih mempelajari tahap biasa anda. Teruskan selama 14 hari untuk menetapkan garis dasar.', 'ہم ابھی آپ کا معمول جان رہے ہیں۔ بنیاد بنانے کے لیے ۱۴ دن جاری رکھیں۔')}
                </T>
                <T v="caption" color={C.faint} align="center" style={{ marginTop: 6 }}>
                  {L('One result means little. Sleep, mood and distractions all move it. Trends over weeks are what count.', 'Satu keputusan tidak membawa banyak makna. Trend selama beberapa minggu yang penting.', 'ایک نتیجہ زیادہ معنی نہیں رکھتا۔ اصل اہمیت ہفتوں کے رجحان کی ہے۔')}
                </T>
              </View>
              <Button title={last ? L('Done', 'Selesai', 'مکمل') : L('Next task', 'Tugasan seterusnya', 'اگلا ٹاسک')} icon={last ? 'check' : 'arrowRight'} onPress={next}
                style={{ alignSelf: 'stretch', marginTop: 8 }} />
            </View>
          ) : null}
        </Card>
        <T v="caption" color={C.faint} align="center" style={{ marginTop: 14 }}>
          {L('A wellness check, not a medical test. It cannot diagnose any condition.', 'Semakan kesejahteraan, bukan ujian perubatan.', 'یہ صحت کی عمومی جانچ ہے، طبی ٹیسٹ نہیں۔')}
        </T>
      </View>
    </Screen>
  );
}
