import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Platform, View } from 'react-native';

import { useL } from '@/lib/phases';
import { C } from '@/lib/theme';
import { Button, T } from './ui';

const STEPS = [
  { key: 'in', secs: 4, to: 1, t: ['Breathe in', 'Tarik nafas', 'سانس اندر لیں'] as [string, string, string] },
  { key: 'hold', secs: 4, to: 1, t: ['Hold', 'Tahan', 'روکیں'] as [string, string, string] },
  { key: 'out', secs: 6, to: 0.45, t: ['Breathe out slowly', 'Hembus perlahan-lahan', 'آہستہ سانس باہر نکالیں'] as [string, string, string] },
];
const CYCLES = 4;

/** Guided 4-4-6 breathing: four rounds, just under a minute. */
export function Breathing({ color = C.teal, size = 190 }: { color?: string; size?: number }) {
  const { L } = useL();
  const [running, setRunning] = useState(false);
  const [step, setStep] = useState(0);
  const [cycle, setCycle] = useState(0);
  const scale = useRef(new Animated.Value(0.45)).current;

  useEffect(() => {
    if (!running) return;
    const s = STEPS[step];
    Animated.timing(scale, { toValue: s.to, duration: s.secs * 1000, easing: Easing.inOut(Easing.quad), useNativeDriver: Platform.OS !== 'web' }).start();
    const t = setTimeout(() => {
      if (step + 1 < STEPS.length) setStep(step + 1);
      else if (cycle + 1 < CYCLES) { setCycle(cycle + 1); setStep(0); }
      else { setRunning(false); setStep(0); setCycle(0); }
    }, s.secs * 1000);
    return () => clearTimeout(t);
  }, [running, step, cycle, scale]);

  const toggle = () => {
    if (running) { setRunning(false); setStep(0); setCycle(0); scale.stopAnimation(); scale.setValue(0.45); } else setRunning(true);
  };
  return (
    <View style={{ alignItems: 'center', gap: 14 }}>
      <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
        <View style={{ position: 'absolute', width: size, height: size, borderRadius: size / 2, borderWidth: 2, borderColor: color, opacity: 0.25 }} />
        <Animated.View style={{ position: 'absolute', width: size, height: size, borderRadius: size / 2, backgroundColor: color, opacity: 0.28, transform: [{ scale }] }} />
        <Animated.View style={{ position: 'absolute', width: size * 0.62, height: size * 0.62, borderRadius: size / 2, backgroundColor: color, opacity: 0.55, transform: [{ scale }] }} />
        <T v="h3" align="center" testID="breath-step">{running ? L(...STEPS[step].t) : L('Ready?', 'Sedia?', 'تیار؟')}</T>
        {running ? <T v="caption" color={C.muted} align="center">{cycle + 1} / {CYCLES}</T> : null}
      </View>
      <Button title={running ? L('Stop', 'Berhenti', 'روکیں') : L('Start one minute of breathing', 'Mulakan satu minit pernafasan', 'ایک منٹ کی سانس کی مشق شروع کریں')}
        icon={running ? 'stop' : 'wind'} kind="secondary" size="md" onPress={toggle} />
    </View>
  );
}
