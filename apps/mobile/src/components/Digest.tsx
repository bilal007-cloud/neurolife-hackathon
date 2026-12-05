import { View } from 'react-native';

import { fmtDate, ltr } from '@/lib/format';
import { Digest, useL } from '@/lib/phases';
import { C } from '@/lib/theme';
import { Sparkline } from './charts';
import { AlertList, FlagPill, Grid, Stat } from './module';
import { Card, Pill, Row, T } from './ui';

export const SCOPE_LABEL: Record<string, [string, string, string]> = {
  score: ['Brain Health Score', 'Skor Kesihatan Otak', 'دماغی صحت کا اسکور'], cognition: ['MindCheck trends', 'Trend MindCheck', 'MindCheck رجحانات'],
  voice: ['Voice trends', 'Trend suara', 'آواز کے رجحانات'], sleep: ['Sleep', 'Tidur', 'نیند'], activity: ['Activity', 'Aktiviti', 'سرگرمی'],
  medication: ['Medicines', 'Ubat', 'دوائیں'], reports: ['Lab report summary', 'Ringkasan laporan makmal', 'لیب رپورٹ کا خلاصہ'], home: ['Home activity', 'Aktiviti rumah', 'گھر کی سرگرمی'],
};
const ROOM: Record<string, [string, string, string]> = {
  bedroom: ['Bedroom', 'Bilik tidur', 'بیڈ روم'], bathroom: ['Bathroom', 'Bilik air', 'غسل خانہ'], kitchen: ['Kitchen', 'Dapur', 'باورچی خانہ'],
  living: ['Living room', 'Ruang tamu', 'بیٹھک'], door: ['Front door', 'Pintu depan', 'مرکزی دروازہ'],
};
export const roomName = (L: (a: string, b?: string, c?: string) => string, r: string) => (ROOM[r] ? L(...ROOM[r]) : r);

/** Trend-level view of one person: exactly the sections their sharing settings allow, nothing else. */
export function DigestView({ d }: { d: Digest }) {
  const { L, lang } = useL();
  const num = (v: number | null | undefined, digits = 1) => (v == null ? '–' : digits ? String(v) : Math.round(v).toLocaleString());
  return (
    <View style={{ gap: 12 }}>
      <Row gap={6} style={{ flexWrap: 'wrap' }}>
        {d.scopes.map((s) => <Pill key={s} label={SCOPE_LABEL[s] ? L(...SCOPE_LABEL[s]) : s} fg={C.reviewInk} bg={C.reviewBg} />)}
        {!d.scopes.length ? <T v="small" color={C.muted}>{L('Nothing is shared.', 'Tiada apa-apa dikongsi.', 'کچھ بھی شیئر نہیں کیا گیا۔')}</T> : null}
      </Row>
      <AlertList alerts={d.alerts} />
      <Grid>
        {d.score ? (
          <Card pad={14} style={{ flex: 1, minWidth: 200 }}>
            <T v="caption" color={C.muted}>{L(...SCOPE_LABEL.score)}</T>
            <Row style={{ justifyContent: 'space-between', marginTop: 4 }}>
              <View>
                <T v="num">{d.score.total ?? '–'}</T>
                {d.score.delta_week != null ? <T v="caption" color={d.score.delta_week < 0 ? C.highInk : C.okInk}>{ltr(`${d.score.delta_week > 0 ? '+' : ''}${d.score.delta_week}`)} {L('this week', 'minggu ini', 'اس ہفتے')}</T> : null}
              </View>
              <Sparkline values={d.score.history.map((h) => h.total)} width={96} height={38} />
            </Row>
          </Card>
        ) : null}
        {d.sleep ? <Stat icon="moon" color="#6366F1" label={L('Sleep, 7-day average', 'Tidur, purata 7 hari', 'نیند، ۷ دن کا اوسط')} value={num(d.sleep.week)} unit="h"
          sub={d.sleep.previous_week != null ? `${L('last week', 'minggu lepas', 'پچھلا ہفتہ')} ${d.sleep.previous_week} h` : undefined} /> : null}
        {d.activity ? <Stat icon="steps" color={C.ok} label={L('Steps a day', 'Langkah sehari', 'روزانہ قدم')} value={num(d.activity.week, 0)}
          sub={d.activity.previous_week != null ? `${L('last week', 'minggu lepas', 'پچھلا ہفتہ')} ${Math.round(d.activity.previous_week).toLocaleString()}` : undefined} /> : null}
        {d.medication ? <Stat icon="pill" color={C.high} label={L('Doses logged, 7 days', 'Dos dicatat, 7 hari', 'خوراکیں، ۷ دن')} value={d.medication.adherence_7d != null ? String(d.medication.adherence_7d) : '–'} unit="%"
          sub={d.medication.missed_days.length ? `${L('Missed on', 'Terlepas pada', 'چھوٹی')}: ${d.medication.missed_days.map((x) => fmtDate(x, lang, 'day')).join(', ')}` : L('None missed', 'Tiada terlepas', 'کوئی نہیں چھوٹی')} /> : null}
        {d.voice ? <Stat icon="mic" color="#0EA5E9" label={L('Voice check-ins', 'Semakan suara', 'آواز کی جانچ')} value={String(d.voice.checkins)}
          sub={d.voice.status === 'changed' ? L('Changed from baseline', 'Berubah daripada garis dasar', 'معمول سے مختلف') : d.voice.status === 'steady' ? L('Steady', 'Stabil', 'مستحکم') : L('Building baseline', 'Membina garis dasar', 'بنیاد بن رہی ہے')} /> : null}
        {d.reports ? <Stat icon="flask" color={C.primary} label={L('Lab reports', 'Laporan makmal', 'لیب رپورٹس')} value={String(d.reports.count)}
          sub={d.reports.latest ? `${L('Latest', 'Terkini', 'تازہ ترین')} ${fmtDate(d.reports.latest, lang, 'day')} · ${d.reports.flagged_latest ?? 0} ${L('to review', 'untuk disemak', 'قابلِ توجہ')}` : undefined} /> : null}
      </Grid>
      {d.cognition ? (
        <Card pad={14}>
          <Row style={{ justifyContent: 'space-between' }}>
            <T v="bodyStrong">{L(...SCOPE_LABEL.cognition)}</T>
            <T v="caption" color={C.muted}>{d.cognition.days_this_week} / 7 {L('days this week', 'hari minggu ini', 'دن اس ہفتے')}</T>
          </Row>
          <View style={{ marginTop: 8, gap: 8 }}>
            {d.cognition.domains.map((x) => (
              <Row key={x.label} style={{ justifyContent: 'space-between' }}><T v="small" color={C.ink2}>{x.label}</T><FlagPill flag={x.flag} /></Row>
            ))}
          </View>
          <T v="caption" color={C.faint} style={{ marginTop: 8 }}>{L('Trends only. Individual scores are not shared.', 'Trend sahaja. Skor individu tidak dikongsi.', 'صرف رجحانات۔ انفرادی اسکور شیئر نہیں ہوتے۔')}</T>
        </Card>
      ) : null}
      {d.home ? (
        <Card pad={14}>
          <T v="bodyStrong">{L(...SCOPE_LABEL.home)}</T>
          <View style={{ marginTop: 8, gap: 6 }}>
            {d.home.rooms.map((r) => (
              <Row key={r.room} style={{ justifyContent: 'space-between' }}>
                <T v="small" color={C.ink2}>{roomName(L, r.room)}</T>
                <T v="caption" color={C.muted}>{r.last ? `${L('last activity', 'aktiviti terakhir', 'آخری سرگرمی')} ${r.last.slice(5).replace('T', ' ')}` : '–'}</T>
              </Row>
            ))}
          </View>
        </Card>
      ) : null}
    </View>
  );
}
