import { useQuery } from '@tanstack/react-query';
import { LinearGradient } from 'expo-linear-gradient';
import { Pressable, RefreshControl, StyleSheet, View } from 'react-native';

import { Ring } from '@/components/charts';
import { Icon, IconName } from '@/components/Icon';
import { AlertList, Bar, go, Series, StagePill } from '@/components/module';
import { Button, Card, Cols, ErrorCard, HeroGradient, IconBubble, LangSwitch, Loading, Pill, Row, Screen, SectionTitle, T } from '@/components/ui';
import { fmtDate, greetingKey, ltr } from '@/lib/format';
import { useT } from '@/lib/i18n';
import { useWide } from '@/lib/layout';
import { MODULES, px, useL } from '@/lib/phases';
import { useSession } from '@/lib/store';
import { C, F, R } from '@/lib/theme';

const PLAN: Record<string, { icon: IconName; t: [string, string, string]; s: [string, string, string] }> = {
  mind: { icon: 'brain', t: ["Do today's MindCheck", 'Buat MindCheck hari ini', 'آج کا MindCheck کریں'], s: ['Four short tasks, about 3 minutes', 'Empat tugasan pendek, kira-kira 3 minit', 'چار مختصر ٹاسک، تقریباً ۳ منٹ'] },
  voice: { icon: 'mic', t: ['Record a voice check-in', 'Rakam semakan suara', 'آواز کی جانچ ریکارڈ کریں'], s: ['45 seconds, analysed on this device', '45 saat, dianalisis pada peranti ini', '۴۵ سیکنڈ، اسی آلے پر تجزیہ'] },
  body: { icon: 'moon', t: ["Log last night's sleep", 'Catat tidur malam tadi', 'گزشتہ رات کی نیند درج کریں'], s: ['Or sync your watch', 'Atau segerakkan jam anda', 'یا اپنی گھڑی سنک کریں'] },
  meds: { icon: 'pill', t: ['Take your medicines', 'Ambil ubat anda', 'اپنی دوائیں لیں'], s: ['Tick each dose as you take it', 'Tandakan setiap dos', 'ہر خوراک لینے پر نشان لگائیں'] },
  reports: { icon: 'flask', t: ['Upload a lab report', 'Muat naik laporan makmal', 'لیب رپورٹ اپ لوڈ کریں'], s: ['Adds lab factors to your score', 'Menambah faktor makmal pada skor anda', 'آپ کے اسکور میں لیب عوامل شامل ہوں گے'] },
};
const PILLAR: Record<string, [string, string, string]> = {
  cognition: ['Thinking tests', 'Ujian minda', 'ذہنی ٹیسٹ'], labs: ['Lab factors', 'Faktor makmal', 'لیب کے عوامل'], sleep: ['Sleep', 'Tidur', 'نیند'],
  activity: ['Activity', 'Aktiviti', 'سرگرمی'], voice: ['Voice', 'Suara', 'آواز'], factors: ['Risk factors', 'Faktor risiko', 'خطرے کے عوامل'],
};
const PILLAR_COLOR: Record<string, string> = { cognition: '#A78BFA', labs: '#818CF8', sleep: '#5EEAD4', activity: '#6EE7B7', voice: '#7DD3FC', factors: '#FDA4AF' };

export default function Hub() {
  const { t, lang } = useT();
  const { L } = useL();
  const wide = useWide();
  const name = useSession((s) => s.name);
  const isDemo = useSession((s) => s.isDemo);
  const token = useSession((s) => s.token);
  const personas = useSession((s) => s.personas);
  const set = useSession((s) => s.set);
  const q = useQuery({ queryKey: ['overview'], queryFn: px.overview });
  const d = q.data;
  const s = d?.score;
  const have = s ? s.pillars.filter((p) => p.available).length : 0;

  const switchTo = (p: { name: string; token: string }) => {
    if (p.token === token) return;
    set({ token: p.token, name: p.name });      // the root layout resets every cached query when the token changes
  };

  const ring = (
    <Ring ratio={s?.total != null ? s.total / 1000 : 0} size={wide ? 168 : 148} color="#5EEAD4">
      <T v="display" color={C.white} align="center" testID="brain-score" style={{ fontSize: wide ? 46 : 40, lineHeight: wide ? 50 : 44 }}>{s?.total ?? '–'}</T>
      <T v="caption" color="rgba(255,255,255,0.75)" align="center">{L('of 1000', 'daripada 1000', '۱۰۰۰ میں سے')}</T>
    </Ring>
  );
  const delta = s?.delta_week;
  const scoreSide = s?.total != null ? (
    <View style={{ flex: 1, minWidth: 0 }}>
      <T v="label" color="rgba(255,255,255,0.72)">{L('Brain Health Score', 'Skor Kesihatan Otak', 'دماغی صحت کا اسکور')}</T>
      <Row gap={8} style={{ marginTop: 8, flexWrap: 'wrap' }}>
        {delta != null && delta !== 0 ? (
          <Pill label={`${ltr(`${delta > 0 ? '+' : ''}${delta}`)} ${L('this week', 'minggu ini', 'اس ہفتے')}`} fg={C.white} bg={delta < 0 ? 'rgba(251,146,60,0.32)' : 'rgba(52,211,153,0.3)'} icon={delta < 0 ? 'arrowDown' : 'arrowUp'} />
        ) : delta === 0 ? <Pill label={L('No change this week', 'Tiada perubahan minggu ini', 'اس ہفتے کوئی تبدیلی نہیں')} fg={C.white} bg="rgba(255,255,255,0.16)" /> : null}
        <Pill label={`${have} / ${s.pillars.length} ${L('signals', 'isyarat', 'اشارے')}`} fg={C.white} bg="rgba(255,255,255,0.16)" />
      </Row>
      <View style={{ marginTop: 14, gap: 7 }}>
        {s.pillars.map((p) => (
          <Row key={p.key} gap={10}>
            <T v="caption" color="rgba(255,255,255,0.85)" style={{ width: wide ? 110 : 96 }} numberOfLines={1}>{L(...(PILLAR[p.key] ?? [p.label, p.label, p.label]))}</T>
            <View style={{ flex: 1 }}><Bar ratio={(p.score ?? 0) / 100} color={p.available ? PILLAR_COLOR[p.key] : 'transparent'} track="rgba(255,255,255,0.16)" height={7} /></View>
            <T v="caption" color={C.white} align="right" style={{ width: 26, fontFamily: F.semibold, fontVariant: ['tabular-nums'] }}>{p.available ? Math.round(p.score!) : '–'}</T>
          </Row>
        ))}
      </View>
    </View>
  ) : (
    <View style={{ flex: 1, minWidth: 0, gap: 8 }}>
      <T v="label" color="rgba(255,255,255,0.72)">{L('Brain Health Score', 'Skor Kesihatan Otak', 'دماغی صحت کا اسکور')}</T>
      <T v="h3" color={C.white}>{L('Your score starts with your first check-in.', 'Skor anda bermula dengan semakan pertama.', 'آپ کا اسکور پہلی جانچ سے شروع ہوگا۔')}</T>
      <T v="small" color="rgba(255,255,255,0.8)">{L('Do a MindCheck or upload a lab report. Each signal you add makes the score more complete.', 'Buat MindCheck atau muat naik laporan makmal. Setiap isyarat menjadikan skor lebih lengkap.', 'MindCheck کریں یا لیب رپورٹ اپ لوڈ کریں۔ ہر نیا اشارہ اسکور کو مزید مکمل بناتا ہے۔')}</T>
      <Row gap={10} style={{ marginTop: 6, flexWrap: 'wrap' }}>
        <Button title="MindCheck" icon="brain" kind="light" size="md" onPress={() => go('/mind')} />
        <Button title="ReportLens" icon="flask" kind="light" size="md" onPress={() => go('/reports')} />
      </Row>
    </View>
  );

  const header = (
    <HeroGradient>
      <Row style={{ justifyContent: 'space-between' }}>
        <Row gap={12}>
          <View style={styles.avatar}><T v="h3" color={C.white} align="center">{(name || 'N').slice(0, 1).toUpperCase()}</T></View>
          <View>
            <T v="small" color="rgba(255,255,255,0.75)">{t(greetingKey())}</T>
            <T v={wide ? 'h1' : 'h2'} color={C.white}>{name || t('appName')}</T>
          </View>
        </Row>
        {wide ? (isDemo ? <Pill label={t('demoBadge')} fg="#E0F2FE" bg="rgba(255,255,255,0.14)" icon="sparkle" /> : null) : <LangSwitch dark />}
      </Row>
      {wide ? <Row gap={34} style={{ marginTop: 26 }}>{ring}{scoreSide}</Row> : (
        <View style={{ marginTop: 20 }}>
          <View style={{ alignItems: 'center' }}>{ring}</View>
          <View style={{ marginTop: 16 }}>{scoreSide}</View>
        </View>
      )}
    </HeroGradient>
  );

  return (
    <Screen header={header} refresh={<RefreshControl refreshing={q.isRefetching} onRefresh={() => { q.refetch(); }} tintColor={C.primary} />}>
      {isDemo && personas.length > 1 ? (
        <Card pad={14} style={{ marginTop: -26 }}>
          <Row gap={10} style={{ flexWrap: 'wrap' }}>
            <Row gap={6}><Icon name="users" size={16} color={C.primary} /><T v="caption" color={C.muted} style={{ fontFamily: F.semibold }}>{L('Demo: view as', 'Demo: lihat sebagai', 'ڈیمو: بطور دیکھیں')}</T></Row>
            {personas.map((p) => {
              const on = p.token === token;
              return (
                <Pressable key={p.key} onPress={() => switchTo(p)} testID={`persona-${p.key}`} accessibilityRole="button" accessibilityState={{ selected: on }}
                  style={[styles.persona, on && { backgroundColor: C.ink, borderColor: C.ink }]}>
                  <T v="caption" color={on ? C.white : C.ink2} style={{ fontFamily: F.semibold, fontSize: 12.5 }}>{p.name}</T>
                  <T v="caption" color={on ? 'rgba(255,255,255,0.7)' : C.faint} style={{ fontSize: 11 }}>{p.role}</T>
                </Pressable>
              );
            })}
          </Row>
        </Card>
      ) : null}

      <Pressable onPress={() => go('/brain')} testID="open-brain" accessibilityRole="link"
        style={({ pressed }) => [{ marginTop: isDemo && personas.length > 1 ? 14 : -26, borderRadius: R.lg, overflow: 'hidden', transform: [{ scale: pressed ? 0.99 : 1 }] }]}>
        <LinearGradient colors={['#060A18', '#14204A', '#0E3B4A']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ padding: 18 }}>
          <Row gap={14}>
            <View style={styles.brainBadge}><Icon name="brain" size={26} color="#5EEAD4" /></View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Row gap={8}>
                <T v="label" color="#5EEAD4" style={{ fontSize: 10.5 }}>{L('New', 'Baharu', 'نیا')}</T>
                <T v="bodyStrong" color={C.white}>{L('3D Brain Map', 'Peta Otak 3D', 'تھری ڈی دماغی نقشہ')}</T>
              </Row>
              <T v="small" color="rgba(255,255,255,0.72)">{L('See which part of your brain each check-in exercises, how it changed, and a future you.', 'Lihat bahagian otak yang dilatih oleh setiap semakan, perubahannya dan diri anda akan datang.', 'دیکھیں ہر جانچ دماغ کے کس حصے کی مشق کرواتی ہے، کیا بدلا، اور آنے والا آپ۔')}</T>
            </View>
            <Icon name="arrowRight" size={20} color="#5EEAD4" />
          </Row>
        </LinearGradient>
      </Pressable>

      {q.isLoading ? <Loading /> : q.isError || !d ? <ErrorCard message={(q.error as Error)?.message ?? ''} onRetry={() => q.refetch()} /> : (
        <>
          {d.caring_for > 0 ? (
            <Card pad={16} style={{ marginTop: 14 }} onPress={() => go(d.is_clinician ? '/clinic' : '/family')}>
              <Row gap={12}>
                <IconBubble name={d.is_clinician ? 'stethoscope' : 'users'} color={C.high} bg={C.highBg} />
                <View style={{ flex: 1 }}>
                  <T v="bodyStrong">{d.is_clinician ? L(`${d.caring_for} patient(s) have shared with you`, `${d.caring_for} pesakit berkongsi dengan anda`, `${d.caring_for} مریضوں نے آپ کے ساتھ شیئر کیا ہے`)
                    : L(`You are caring for ${d.caring_for} person(s)`, `Anda menjaga ${d.caring_for} orang`, `آپ ${d.caring_for} فرد کی دیکھ بھال کر رہے ہیں`)}</T>
                  <T v="small" color={C.muted}>{d.is_clinician ? L('Open NeuroClinic for pre-visit summaries.', 'Buka NeuroClinic untuk ringkasan pra-lawatan.', 'ملاقات سے پہلے کے خلاصے کے لیے NeuroClinic کھولیں۔') : L('Open FamilyCircle for their weekly digest.', 'Buka FamilyCircle untuk ringkasan mingguan.', 'ہفتہ وار خلاصے کے لیے FamilyCircle کھولیں۔')}</T>
                </View>
                <Icon name="chevronRight" size={18} color={C.faint} />
              </Row>
            </Card>
          ) : null}

          <Cols ratio={1.15} stackGap={0}
            left={
              <View>
                <SectionTitle icon="check">{L('Today', 'Hari ini', 'آج')}</SectionTitle>
                <Card pad={8}>
                  {d.plan.map((p, i) => {
                    const cfg = PLAN[p.key];
                    return (
                      <Pressable key={p.key} onPress={() => go(p.route)} testID={`plan-${p.key}`} style={({ pressed }) => [styles.planRow, i > 0 && { borderTopWidth: 1, borderTopColor: C.line }, pressed && { backgroundColor: C.surfaceAlt }]}>
                        <View style={[styles.check, p.done && { backgroundColor: C.ok, borderColor: C.ok }]}>{p.done ? <Icon name="check" size={14} color={C.white} strokeWidth={3} /> : null}</View>
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <T v="bodyStrong" color={p.done ? C.muted : C.ink} style={{ fontSize: 14.5, textDecorationLine: p.done ? 'line-through' : 'none' }}>{cfg ? L(...cfg.t) : p.title}</T>
                          <T v="caption" color={C.muted}>{p.key === 'meds' ? p.sub : cfg ? L(...cfg.s) : p.sub}</T>
                        </View>
                        <Icon name={cfg?.icon ?? 'chevronRight'} size={18} color={p.done ? C.faint : C.primary} />
                      </Pressable>
                    );
                  })}
                </Card>
              </View>
            }
            right={
              <View>
                {s && s.changes.length ? (
                  <>
                    <SectionTitle icon="chart">{L('What changed this week', 'Apa yang berubah minggu ini', 'اس ہفتے کیا بدلا')}</SectionTitle>
                    <Card pad={16}>
                      {s.changes.map((c, i) => (
                        <Row key={c.key} gap={10} style={{ paddingVertical: 7, borderTopWidth: i ? 1 : 0, borderTopColor: C.line }}>
                          <Icon name={c.delta < 0 ? 'arrowDown' : 'arrowUp'} size={16} color={c.delta < 0 ? C.high : C.ok} strokeWidth={2.4} />
                          <T v="body" style={{ flex: 1 }}>{L(...(PILLAR[c.key] ?? [c.label, c.label, c.label]))}</T>
                          <T v="bodyStrong" color={c.delta < 0 ? C.highInk : C.okInk} style={{ fontVariant: ['tabular-nums'] }}>{ltr(`${c.delta > 0 ? '+' : ''}${c.delta}`)}</T>
                        </Row>
                      ))}
                    </Card>
                  </>
                ) : null}
                {d.alerts.length ? (
                  <>
                    <SectionTitle icon="bell">{L('Worth a look', 'Perlu diberi perhatian', 'توجہ طلب')}</SectionTitle>
                    <AlertList alerts={d.alerts.slice(0, 4)} />
                  </>
                ) : null}
              </View>
            } />

          <SectionTitle icon="grid" right={<T v="caption" color={C.muted}>{L('10 phases, one account', '10 fasa, satu akaun', '۱۰ مراحل، ایک اکاؤنٹ')}</T>}>{L('Your modules', 'Modul anda', 'آپ کے ماڈیول')}</SectionTitle>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
            {MODULES.map((m) => (
              <Pressable key={m.key} onPress={() => go(m.route)} testID={`module-${m.key}`} accessibilityRole="link"
                style={({ pressed }) => [styles.module, { flexBasis: wide ? '18%' : '46%' }, pressed && { transform: [{ scale: 0.98 }] }]}>
                <Row style={{ justifyContent: 'space-between' }}>
                  <IconBubble name={m.icon} color={m.color} bg={m.tint} size={42} />
                  <T v="caption" color={C.faint} style={{ fontFamily: F.semibold }}>P{m.phase}</T>
                </Row>
                <T v="bodyStrong" style={{ marginTop: 10 }} numberOfLines={1}>{m.name}</T>
                <T v="caption" color={C.muted} numberOfLines={2} style={{ minHeight: 32 }}>{L(...m.tag)}</T>
                <T v="caption" color={m.color} numberOfLines={1} style={{ fontFamily: F.semibold, marginTop: 6 }}>{d.modules[m.key]}</T>
                <View style={{ marginTop: 8 }}><StagePill stage={m.stage} /></View>
              </Pressable>
            ))}
          </View>

          {s && s.history.length > 1 ? (
            <>
              <SectionTitle icon="chart">{L('Score over time', 'Skor dari semasa ke semasa', 'وقت کے ساتھ اسکور')}</SectionTitle>
              <Card pad={16}>
                <Series values={s.history.map((h) => h.total)} height={150} color={C.primary}
                  labels={[fmtDate(s.history[0].day, lang, 'day'), fmtDate(s.history[s.history.length - 1].day, lang, 'day')]} />
              </Card>
            </>
          ) : null}
          <T v="caption" color={C.faint} style={{ marginTop: 16 }}>
            {L('The Brain Health Score is a wellness summary of your own data. It is not a medical test and cannot diagnose anything. This is a prototype: modules marked Simulated use made-up device data.',
              'Skor Kesihatan Otak ialah ringkasan kesejahteraan daripada data anda sendiri. Ia bukan ujian perubatan. Ini ialah prototaip: modul bertanda Simulasi menggunakan data peranti rekaan.',
              'دماغی صحت کا اسکور آپ کے اپنے ڈیٹا کا خلاصہ ہے۔ یہ طبی ٹیسٹ نہیں اور کسی بیماری کی تشخیص نہیں کر سکتا۔ یہ ایک پروٹوٹائپ ہے: "فرضی" نشان والے ماڈیول فرضی ڈیٹا استعمال کرتے ہیں۔')}
          </T>
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  brainBadge: { width: 50, height: 50, borderRadius: 16, backgroundColor: 'rgba(94,234,212,0.12)', borderWidth: 1, borderColor: 'rgba(94,234,212,0.35)', alignItems: 'center', justifyContent: 'center' },
  avatar: { width: 46, height: 46, borderRadius: 23, backgroundColor: 'rgba(255,255,255,0.18)', alignItems: 'center', justifyContent: 'center' },
  persona: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: R.md, borderWidth: 1, borderColor: C.line, backgroundColor: C.surface },
  planRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingHorizontal: 10, borderRadius: R.sm },
  check: { width: 24, height: 24, borderRadius: 12, borderWidth: 2, borderColor: C.line, alignItems: 'center', justifyContent: 'center' },
  module: { flexGrow: 1, minWidth: 150, backgroundColor: C.surface, borderRadius: R.lg, padding: 14, borderWidth: 1, borderColor: C.line },
});
