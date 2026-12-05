/** Phases 1-9: types, API calls, the module registry and the small translation helper. */
import { Platform } from 'react-native';

import type { IconName } from '@/components/Icon';
import { ApiError } from './api';
import { useSession } from './store';
import type { Lang } from './types';

/* ------------------------------------------------------------------ translation helper
 * New screens write their strings inline: L('English', 'Bahasa Melayu', 'اردو').
 * Where only English is given, English is shown. BM and Urdu need a native-speaker review. */
export function pick(lang: Lang, en: string, ms?: string, ur?: string) {
  return lang === 'ms' ? ms ?? en : lang === 'ur' ? ur ?? en : en;
}
export function useL() {
  const lang = useSession((s) => s.lang);
  return { L: (en: string, ms?: string, ur?: string) => pick(lang, en, ms, ur), lang, rtl: lang === 'ur' };
}

/* ------------------------------------------------------------------ modules */
export type Stage = 'live' | 'preview' | 'sim';
export type ModuleKey = 'reports' | 'mind' | 'voice' | 'body' | 'family' | 'risk' | 'home' | 'verse' | 'clinic' | 'twin';
export type Module = {
  key: ModuleKey; phase: number; name: string; route: string; icon: IconName; stage: Stage; color: string; tint: string;
  tag: [string, string, string];
};
export const MODULES: Module[] = [
  { key: 'reports', phase: 0, name: 'ReportLens', route: '/reports', icon: 'flask', stage: 'live', color: '#5B4FF5', tint: '#EEEBFF',
    tag: ['Lab reports, explained', 'Laporan makmal, diterangkan', 'لیب رپورٹس کی آسان وضاحت'] },
  { key: 'mind', phase: 1, name: 'MindCheck', route: '/mind', icon: 'brain', stage: 'live', color: '#8B5CF6', tint: '#F1EBFF',
    tag: ['3-minute thinking check-ins', 'Semakan minda 3 minit', 'تین منٹ کے ذہنی ٹیسٹ'] },
  { key: 'voice', phase: 2, name: 'VoiceSense', route: '/voice', icon: 'mic', stage: 'live', color: '#0EA5E9', tint: '#E6F5FD',
    tag: ['Speech patterns, on your device', 'Corak pertuturan, pada peranti anda', 'بول چال کا تجزیہ، آپ کے آلے پر'] },
  { key: 'body', phase: 3, name: 'BodySync', route: '/body', icon: 'activity', stage: 'sim', color: '#10B981', tint: '#E8F8F1',
    tag: ['Sleep, activity and stress', 'Tidur, aktiviti dan tekanan', 'نیند، سرگرمی اور دباؤ'] },
  { key: 'family', phase: 4, name: 'FamilyCircle', route: '/family', icon: 'users', stage: 'live', color: '#F97316', tint: '#FFF0E6',
    tag: ['Caregivers, medicines, memories', 'Penjaga, ubat dan kenangan', 'خاندان، دوائیں اور یادیں'] },
  { key: 'risk', phase: 5, name: 'NeuroRisk', route: '/risk', icon: 'target', stage: 'live', color: '#EF4444', tint: '#FDEDED',
    tag: ['14 risk factors you can change', '14 faktor risiko yang boleh diubah', '۱۴ قابلِ تبدیل خطرے کے عوامل'] },
  { key: 'home', phase: 6, name: 'HomeAware', route: '/home-aware', icon: 'wifi', stage: 'sim', color: '#14B8A6', tint: '#E3F7F5',
    tag: ['A home that notices routines', 'Rumah yang peka rutin harian', 'گھر جو معمولات پر نظر رکھے'] },
  { key: 'verse', phase: 7, name: 'NeuroVerse', route: '/verse', icon: 'cube', stage: 'preview', color: '#6366F1', tint: '#EEF0FF',
    tag: ['Immersive brain exercises', 'Senaman minda imersif', 'دماغی مشقیں، نئے انداز میں'] },
  { key: 'clinic', phase: 8, name: 'NeuroClinic', route: '/clinic', icon: 'stethoscope', stage: 'preview', color: '#0891B2', tint: '#E3F5F9',
    tag: ['Share a summary with your doctor', 'Kongsi ringkasan dengan doktor', 'ڈاکٹر کے ساتھ خلاصہ شیئر کریں'] },
  { key: 'twin', phase: 9, name: 'Digital Twin', route: '/twin', icon: 'twin', stage: 'preview', color: '#C026D3', tint: '#FAEBFC',
    tag: ['Try "what if" on your score', 'Cuba "bagaimana jika" pada skor', 'اپنے اسکور پر "اگر ایسا ہو" آزمائیں'] },
];
export const moduleByKey = (k: ModuleKey) => MODULES.find((m) => m.key === k)!;
export const STAGE_LABEL: Record<Stage, [string, string, string]> = {
  live: ['Working', 'Berfungsi', 'فعال'],
  preview: ['Preview', 'Pratonton', 'پیش نظارہ'],
  sim: ['Simulated', 'Simulasi', 'فرضی'],
};

/* ------------------------------------------------------------------ types */
export type Pillar = { key: string; label: string; score: number | null; weight: number; available: boolean; share?: number; points?: number };
export type Score = {
  total: number | null; version: string; pillars: Pillar[]; coverage: number; delta_week: number | null;
  changes: { key: string; label: string; delta: number }[]; history: { day: string; total: number }[]; note: string;
};
export type Alert = { module: string; key: string; level: 'info' | 'warn' | 'urgent'; text: string };
export type Overview = {
  score: Score; plan: { key: string; route: string; title: string; sub: string; done: boolean }[];
  modules: Record<ModuleKey, string>; alerts: Alert[]; is_clinician: boolean; caring_for: number; name: string | null;
};
export type TaskKey = 'recall' | 'pattern' | 'stroop' | 'trails' | 'palace';
export type Flag = 'none' | 'building' | 'quiet' | 'steady' | 'lower' | 'higher';
export type CogTask = {
  task: TaskKey; domain: string; label: string; sessions: number; now: number | null; baseline: { mean: number; sd: number; n: number } | null;
  flag: Flag; baseline_days?: number; history: { day: string; score: number }[]; last_day: string | null;
};
export type MindMode = 'student' | 'standard' | 'senior';
export type MindSummary = {
  platform: string; mode: MindMode; score_version: string; tasks: CogTask[]; streak: number; total_sessions: number;
  done_today: TaskKey[]; pillar: number | null; weakest: { task: TaskKey; domain: string; label: string } | null; baseline_days_needed: number;
};
export type VoiceFeature = { key: string; label: string; baseline: number | null; recent: number | null; flag: 'building' | 'steady' | 'changed'; z: number | null };
export type VoiceSummary = {
  count: number; series: ({ day: string; mood: number | null; energy: number | null; source: string } & Record<string, number | string | null>)[];
  features: VoiceFeature[]; building: boolean; pillar: number | null; done_today: boolean; last_day: string | null; mood_week: number | null; privacy: string;
};
export type BodyDay = { day: string; sleep_hours: number | null; steps: number | null; resting_hr: number | null; hrv_ms: number | null; stress: number | null; source: string };
export type BodySummary = {
  days: BodyDay[]; week: { sleep_hours: number | null; steps: number | null; stress: number | null; resting_hr: number | null; hrv_ms: number | null };
  previous_week: { sleep_hours: number | null; steps: number | null }; sleep_pillar: number | null; activity_pillar: number | null;
  sleep_link: { r: number; n: number; after_good: number; after_short: number; diff: number } | null;
  nudges: { key: string; title: string; text: string }[]; logged_today: boolean; sources: string[]; added?: number;
};
export type ShareRow = { id: string; role: 'caregiver' | 'clinician'; scopes: string[]; label: string | null; code: string | null; pending: boolean; name: string | null; user_id: string | null };
export type Family = { given: ShareRow[]; received: ShareRow[]; scopes: string[] };
export type Digest = {
  name: string | null; scopes: string[]; as_of: string; alerts: Alert[];
  score?: { total: number | null; delta_week: number | null; history: { day: string; total: number }[] };
  cognition?: { streak: number; days_this_week: number; domains: { label: string; flag: Flag }[] };
  voice?: { checkins: number; mood_week: number | null; status: string };
  sleep?: { week: number | null; previous_week: number | null };
  activity?: { week: number | null; previous_week: number | null };
  medication?: { adherence_7d: number | null; missed_today: { med: string; slot: string }[]; missed_days: string[]; count: number };
  reports?: { count: number; latest: string | null; flagged_latest: number | null; urgent_latest: boolean | null };
  home?: { rooms: { room: string; last: string | null }[]; scene: string };
};
export type Med = { id: string; name: string; dose: string | null; times: string[]; today: { slot: string; taken: boolean; due: boolean }[] };
export type Meds = { meds: Med[]; adherence_7d: number | null; missed_today: { med: string; slot: string }[]; missed_days: string[] };
export type MemoryItem = { id: string; title: string; story: string; year: number | null; people: string | null };
export type RiskFactor = {
  key: string; label: string; weight: number; stage: string; level: number | null; status: 'unknown' | 'managed' | 'present' | 'partial' | 'clear';
  source: string | null; evidence: string | null; action: string; question: string; points: number | null; answer: string | null;
};
export type Risk = {
  factors: RiskFactor[]; load: number; total: number; known_weight: number; unknown_weight: number; pillar: number | null;
  top_actions: { key: string; label: string; action: string; points: number }[]; source_note: string; birth_year: number | null;
};
export type HomeState = {
  rooms: { room: string; last: string | null; today: number; active: boolean }[]; alerts: { key: string; level: 'info' | 'warn' | 'urgent'; text: string }[];
  rules: { key: string; label: string; state: 'ok' | 'alert' | 'watching' }[]; scene: string;
  scenes: { key: string; label: string; lights: number; warmth: string; temp_c: number; speaker: string; lock: boolean }[];
  devices: { label: string; lights: number; warmth: string; temp_c: number; speaker: string; lock: boolean };
  events: { at: string; room: string; sensor: string; value: string; source: string }[]; sources: string[]; connected_hub: boolean;
  sim_time: string | null; clock: string;
};
export type Clinic = {
  is_clinician: boolean; my_clinicians: ShareRow[];
  patients: { id: string; name: string | null; birth_year: number | null; scopes: string[]; score: number | null; delta_week: number | null; alerts: number; share_id: string }[];
};
export type ClinicalSummary = Digest & {
  birth_year: number | null; points: string[]; disclaimer: string;
  cognition_detail?: { label: string; now: number | null; baseline: number | null; flag: Flag; sessions: number; history: { day: string; score: number }[] }[];
  voice_detail?: VoiceFeature[];
  labs?: { name: string; value: number; unit: string; status: string; ref_low: number | null; ref_high: number | null; date: string | null }[];
  risk?: { load: number; total: number; present: string[] };
};
export type AuditRow = { at: string; who: string; role: string; action: string };
export type Lever = { key: string; label: string; kind: 'number' | 'toggle'; min?: number; max?: number; step?: number; unit?: string; current: number | boolean | null; available: boolean };
export type Twin = {
  levers: Lever[]; current: number | null; projected: number | null; delta: number; low: number | null; high: number | null;
  pillars: { key: string; label: string; before: number | null; after: number | null }[]; risk: { before: number; after: number; total: number }; note: string;
};
export type Federated = {
  rounds: { round: number; accuracy: number }[]; sites: { site: string; rows: number; accuracy_alone: number }[];
  federated_accuracy: number; centralised_accuracy: number; weights: { feature: string; weight: number }[]; rows_shared: number; note: string;
};
export type BrainSource = { key: string; kind: 'task' | 'pillar'; label: string; value: number | null; flag: Flag | null; baseline: number | null };
export type BrainRegion = { key: string; value: number | null; sources: BrainSource[]; flags: { key: string; label: string; action: string; evidence: string | null }[]; lower: string[]; change?: number | null; dropping?: boolean };
export type BrainMap = {
  regions: BrainRegion[]; weeks: { day: string; values: Record<string, number | null>; score: number | null }[];
  future: { regions: BrainRegion[]; applied: { key: string; text: string }[] }; activity: { streak: number; sessions_week: number }; note: string;
};
export type Persona = { key: 'elder' | 'caregiver' | 'clinician'; name: string; role: string; token: string };

/* ------------------------------------------------------------------ API */
const tz = () => -new Date().getTimezoneOffset();
export const platform = () => (Platform.OS === 'ios' || Platform.OS === 'android' ? Platform.OS : 'web');

async function call<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const { apiUrl, token } = useSession.getState();
  const url = `${apiUrl}/v1${path}${path.includes('?') ? '&' : '?'}tz=${tz()}`;
  let res: Response;
  try {
    res = await fetch(url, {
      method, body: body === undefined ? undefined : JSON.stringify(body),
      headers: { Accept: 'application/json', ...(body === undefined ? {} : { 'Content-Type': 'application/json' }), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    });
  } catch {
    throw new ApiError(0, `Can't reach the NeuroLife server at ${apiUrl}. Is it running?`);
  }
  if (!res.ok) {
    let msg = res.statusText;
    try { const j = await res.json(); msg = typeof j.detail === 'string' ? j.detail : JSON.stringify(j.detail ?? j); } catch { /* not JSON */ }
    if (res.status === 401) useSession.getState().signOut();
    throw new ApiError(res.status, msg);
  }
  return (await res.json()) as T;
}

export const px = {
  overview: () => call<Overview>('/overview'),
  brain: () => call<BrainMap>('/brain'),
  mind: () => call<MindSummary>(`/mind/summary?platform=${platform()}`),
  mindSession: (task: TaskKey, metrics: Record<string, number>) =>
    call<{ score: number; task: CogTask; streak: number; done_today: TaskKey[] }>('/mind/sessions', 'POST', { task, metrics, platform: platform() }),
  mindMode: (mode: MindMode) => call<{ mode: MindMode }>('/mind/mode', 'PATCH', { mode }),
  voice: () => call<VoiceSummary>('/voice/summary'),
  voiceCheckin: (features: Record<string, number>, mood: number | null, energy: number | null, source: 'mic' | 'typed') =>
    call<VoiceSummary>('/voice/checkins', 'POST', { features, mood, energy, source }),
  body: () => call<BodySummary>('/body/summary'),
  bodyLog: (b: { sleep_hours?: number; steps?: number; stress?: number }) => call<BodySummary>('/body/days', 'POST', b),
  bodySync: () => call<BodySummary>('/body/simulate?days=14', 'POST'),
  family: () => call<Family>('/family'),
  invite: (role: string, scopes: string[], label: string | null) => call<ShareRow>('/family/invites', 'POST', { role, scopes, label }),
  accept: (code: string) => call<ShareRow>('/family/accept', 'POST', { code }),
  revoke: (id: string) => call<{ deleted: boolean }>(`/family/shares/${id}`, 'DELETE'),
  digest: (userId: string) => call<Digest>(`/family/digest/${userId}`),
  preview: (scopes: string[]) => call<Digest>(`/family/preview?scopes=${scopes.join(',')}`),
  meds: () => call<Meds>('/meds'),
  addMed: (name: string, dose: string | null, times: string[]) => call<Meds>('/meds', 'POST', { name, dose, times }),
  deleteMed: (id: string) => call<Meds>(`/meds/${id}`, 'DELETE'),
  logMed: (id: string, slot: string, taken: boolean) => call<Meds>(`/meds/${id}/log`, 'POST', { slot, taken }),
  memories: () => call<MemoryItem[]>('/memories'),
  addMemory: (m: { title: string; story: string; year: number | null; people: string | null }) => call<MemoryItem>('/memories', 'POST', m),
  deleteMemory: (id: string) => call<{ deleted: boolean }>(`/memories/${id}`, 'DELETE'),
  risk: () => call<Risk>('/risk'),
  riskAnswer: (answers: Record<string, string>) => call<Risk>('/risk/answers', 'PUT', { answers }),
  home: () => call<HomeState>('/home'),
  homeScene: (scene: string) => call<HomeState>('/home/scene', 'POST', { scene }),
  homeSim: (scenario: string) => call<HomeState>('/home/simulate', 'POST', { scenario }),
  clinic: () => call<Clinic>('/clinic'),
  clinicEnable: (on: boolean) => call<{ is_clinician: boolean }>('/clinic/enable', 'POST', { on }),
  patient: (id: string) => call<ClinicalSummary>(`/clinic/patients/${id}/summary`),
  patientFhir: (id: string) => call<Record<string, unknown>>(`/clinic/patients/${id}/fhir`),
  myFhir: () => call<Record<string, unknown>>('/me/fhir'),
  audit: () => call<AuditRow[]>('/audit'),
  twin: () => call<Twin>('/twin'),
  twinSim: (changes: Record<string, number | boolean>) => call<Twin>('/twin/simulate', 'POST', { changes }),
  federated: () => call<Federated>('/twin/federated'),
};

/** Save a JSON document as a file (web) or share it (phones fall back to showing a notice). */
export function downloadJson(name: string, data: unknown): boolean {
  if (Platform.OS !== 'web' || typeof document === 'undefined') return false;
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return true;
}
