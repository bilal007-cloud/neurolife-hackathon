/** VoiceSense: everything here runs on the device. Only the numbers returned by analyse()
 *  are ever sent to the server. The recording is never stored and never uploaded, and no
 *  cloud speech-to-text is used (so there is no transcript on the microphone path). */
import { Platform } from 'react-native';

export const FRAME_MS = 50;

export function micAvailable(): boolean {
  return Platform.OS === 'web' && typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia;
}

export type Recorder = { stop: () => number[] };

/** Starts listening and calls onLevel(0..1) every 50 ms with the loudness of that slice. */
export async function startRecorder(onLevel: (rms: number) => void): Promise<Recorder> {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
  const AC: typeof AudioContext = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new AC();
  const src = ctx.createMediaStreamSource(stream);
  const an = ctx.createAnalyser();
  an.fftSize = 2048;
  src.connect(an);
  const buf = new Float32Array(an.fftSize);
  const frames: number[] = [];
  const timer = setInterval(() => {
    an.getFloatTimeDomainData(buf);
    let sum = 0;
    for (let i = 0; i < buf.length; i++) sum += buf[i] * buf[i];
    const rms = Math.sqrt(sum / buf.length);
    frames.push(rms);
    onLevel(rms);
  }, FRAME_MS);
  return {
    stop: () => {
      clearInterval(timer);
      stream.getTracks().forEach((t) => t.stop());
      ctx.close().catch(() => {});
      return frames;
    },
  };
}

const pct = (a: number[], p: number) => { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(s.length * p))] ?? 0; };

export type VoiceFeatures = { duration_s: number; speech_ratio: number; pause_count: number; mean_pause_s: number; wpm: number };

/** Loudness frames -> timing features. Returns null when too little speech was heard. */
export function analyse(frames: number[]): VoiceFeatures | null {
  if (frames.length < 100) return null;
  const floor = pct(frames, 0.2), peak = pct(frames, 0.95);
  const thr = Math.max(floor * 2.5, floor + (peak - floor) * 0.15, 0.006);
  const speech = frames.map((v) => v > thr);
  const first = speech.indexOf(true), last = speech.lastIndexOf(true);
  if (first < 0 || (last - first) * FRAME_MS < 5000) return null;
  let talk = 0, run = 0;
  const pauses: number[] = [];
  for (let i = first; i <= last; i++) {
    if (speech[i]) {
      talk++;
      if (run >= 5) pauses.push(run * FRAME_MS / 1000);      // a pause = 250 ms or more of silence between speech
      run = 0;
    } else run++;
  }
  // Speaking rate: count loudness peaks (roughly one per syllable), then assume 1.5 syllables a word. An estimate only.
  let peaks = 0, lastPeak = -10;
  for (let i = first + 1; i < last; i++) {
    const a = (frames[i - 1] + frames[i] + frames[i + 1]) / 3;
    const b = (frames[Math.max(first, i - 2)] + frames[i - 1] + frames[i]) / 3, c = (frames[i] + frames[i + 1] + frames[Math.min(last, i + 2)]) / 3;
    if (a > thr && a >= b && a > c && i - lastPeak >= 3) { peaks++; lastPeak = i; }
  }
  const span = (last - first + 1) * FRAME_MS / 1000;
  const r = (v: number, d = 2) => Math.round(v * 10 ** d) / 10 ** d;
  return {
    duration_s: r(span, 1), speech_ratio: r(talk / (last - first + 1)), pause_count: pauses.length,
    mean_pause_s: pauses.length ? r(pauses.reduce((x, y) => x + y, 0) / pauses.length) : 0,
    wpm: Math.round(peaks / 1.5 / (span / 60)),
  };
}

/** Typed (or keyboard-dictated) answer -> word variety. Used where the microphone path is not available. */
export function analyseText(text: string, seconds: number): { ttr: number; duration_s: number; words: number } | null {
  const words = text.toLowerCase().split(/[\s.,;:!?"'()\-–،۔؟]+/).filter(Boolean);
  if (words.length < 12) return null;
  return { ttr: Math.round((new Set(words).size / words.length) * 100) / 100, duration_s: Math.round(seconds), words: words.length };
}
