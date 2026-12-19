import { useEffect, useState } from 'react';
import { View, StyleSheet, ScrollView, TouchableOpacity } from 'react-native';
import AppText from '../../src/components/AppText';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import type { StackNavigationProp } from '@react-navigation/stack';
import type { RootStackParamList } from '../../src/navigation/AppNavigator';
import { spacing, radius, useColors } from '../../src/theme';
import { useAlarmStore } from '../../src/store/alarmStore';
import { useSleepStore } from '../../src/store/sleepStore';

const TABS = ['Alarmes', 'Sono', 'Resumo semanal'];

type Nav = StackNavigationProp<RootStackParamList>;

function formatDuration(seconds: number) {
  if (seconds < 60) return `${seconds}s`;
  const m = Math.floor(seconds / 60);
  if (m < 60) return `${m}min`;
  const h = Math.floor(m / 60);
  const rm = m % 60;
  return rm > 0 ? `${h}h ${rm}min` : `${h}h`;
}

function qualityLabel(q: number) {
  if (q >= 5) return 'Excelente';
  if (q >= 4) return 'Bom';
  if (q >= 3) return 'Regular';
  if (q >= 2) return 'Ruim';
  return 'Muito ruim';
}

export default function ReportScreen() {
  const navigation = useNavigation<Nav>();
  const { alarms } = useAlarmStore();
  const { sessions, loadSessions } = useSleepStore();
  const [activeTab, setActiveTab] = useState(0);
  const [weekOffset, setWeekOffset] = useState(0);
  const c = useColors();

  useEffect(() => { loadSessions(); }, []);

  const today = new Date();
  const weekStart = new Date(today);
  weekStart.setDate(today.getDate() - today.getDay() + 1 + weekOffset * 7);
  const weekEnd = new Date(weekStart);
  weekEnd.setDate(weekStart.getDate() + 6);

  const fmt = (d: Date) => d.toLocaleDateString('pt-BR', { day: 'numeric', month: 'short' });

  const weekSessions = sessions.filter((s) => {
    const d = new Date(s.startedAt);
    return d >= weekStart && d <= weekEnd;
  });

  const avgDuration = weekSessions.length > 0
    ? Math.round(weekSessions.reduce((a, s) => a + s.durationSeconds, 0) / weekSessions.length)
    : 0;
  const avgQuality = weekSessions.length > 0
    ? (weekSessions.reduce((a, s) => a + s.quality, 0) / weekSessions.length).toFixed(1)
    : '—';

  const days = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];
  const dayBars = days.map((_, i) => {
    const dayDate = new Date(weekStart);
    dayDate.setDate(weekStart.getDate() + i);
    const session = weekSessions.find((s) => {
      const d = new Date(s.startedAt);
      return d.toDateString() === dayDate.toDateString();
    });
    return { session, dayDate };
  });
  const maxDuration = Math.max(...dayBars.map(d => d.session?.durationSeconds ?? 0), 1);

  const qualityColor = (q: number) => {
    if (q >= 4) return c.success;
    if (q >= 3) return c.warning;
    return c.danger;
  };

  return (
    <SafeAreaView style={[s.safe, { backgroundColor: c.background }]} edges={['top']}>
      <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>
        <AppText style={[s.title, { color: c.textPrimary }]}>Insight</AppText>

        {/* Navegação semanal */}
        <View style={s.weekNav}>
          <TouchableOpacity onPress={() => setWeekOffset((w) => w - 1)} style={s.weekBtn}>
            <Ionicons name="chevron-back" size={20} color={c.textSecondary} />
          </TouchableOpacity>
          <AppText style={[s.weekLabel, { color: c.textSecondary }]}>
            {weekOffset === 0 ? 'Esta semana · ' : ''}{fmt(weekStart)} – {fmt(weekEnd)}
          </AppText>
          <TouchableOpacity
            onPress={() => setWeekOffset((w) => Math.min(w + 1, 0))}
            style={s.weekBtn}
            disabled={weekOffset === 0}
          >
            <Ionicons name="chevron-forward" size={20} color={weekOffset === 0 ? c.textMuted : c.textSecondary} />
          </TouchableOpacity>
        </View>

        {/* Sub-tabs */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={s.subTabsScroll}>
          <View style={s.subTabs}>
            {TABS.map((t, i) => (
              <TouchableOpacity
                key={i}
                style={[s.subTab, { backgroundColor: c.card, borderColor: c.border },
                  activeTab === i && { backgroundColor: c.textPrimary, borderColor: c.textPrimary }]}
                onPress={() => setActiveTab(i)}
              >
                <AppText style={[s.subTabText, { color: c.textMuted },
                  activeTab === i && { color: c.background, fontWeight: '700' }]}>{t}</AppText>
              </TouchableOpacity>
            ))}
          </View>
        </ScrollView>

        {/* ── TAB: Alarmes ── */}
        {activeTab === 0 && (
          <>
            <View style={s.metricsRow}>
              <View style={[s.metricCard, { backgroundColor: c.card, borderColor: c.border }]}>
                <AppText style={[s.metricValue, { color: c.textPrimary }]}>{alarms.filter(a => a.enabled).length}</AppText>
                <AppText style={[s.metricLabel, { color: c.textMuted }]}>Alarmes{'\n'}ativos</AppText>
              </View>
              <View style={[s.metricCard, { backgroundColor: c.card, borderColor: c.border }]}>
                <AppText style={[s.metricValue, { color: c.textPrimary }]}>{alarms.length}</AppText>
                <AppText style={[s.metricLabel, { color: c.textMuted }]}>Total{'\n'}configurado</AppText>
              </View>
            </View>

            {alarms.length === 0 ? (
              <View style={s.empty}>
                <View style={[s.emptyIcon, { borderColor: c.border }]}>
                  <Ionicons name="alarm-outline" size={36} color={c.textMuted} />
                </View>
                <AppText style={[s.emptyText, { color: c.textMuted }]}>Nenhum alarme configurado</AppText>
                <TouchableOpacity style={[s.createBtn, { backgroundColor: c.textPrimary }]} onPress={() => navigation.navigate('CreateAlarm')}>
                  <Ionicons name="add" size={16} color={c.background} />
                  <AppText style={[s.createBtnText, { color: c.background }]}>Criar alarme</AppText>
                </TouchableOpacity>
              </View>
            ) : (
              <View style={s.recordsList}>
                {alarms.map((a) => (
                  <View key={a.id} style={[s.recordCard, { backgroundColor: c.card, borderColor: c.border }]}>
                    <View style={s.recordLeft}>
                      <AppText style={[s.recordTime, { color: c.textPrimary }]}>
                        {String(a.hour).padStart(2,'0')}:{String(a.minute).padStart(2,'0')}
                      </AppText>
                      <AppText style={[s.recordLabel, { color: c.textSecondary }]}>{a.label || 'Alarme'}</AppText>
                      {a.mission !== 'none' && (
                        <AppText style={[s.recordMission, { color: c.primary }]}>Missão: {a.mission}</AppText>
                      )}
                    </View>
                    <View style={[s.recordStatus, { backgroundColor: a.enabled ? c.success + '22' : c.border }]}>
                      <AppText style={[s.recordStatusText, { color: a.enabled ? c.success : c.textMuted }]}>
                        {a.enabled ? 'Ativo' : 'Inativo'}
                      </AppText>
                    </View>
                  </View>
                ))}
              </View>
            )}
          </>
        )}

        {/* ── TAB: Sono ── */}
        {activeTab === 1 && (
          <>
            {sessions.length === 0 ? (
              <View style={s.empty}>
                <View style={[s.emptyIcon, { borderColor: c.border }]}>
                  <Ionicons name="moon-outline" size={36} color={c.textMuted} />
                </View>
                <AppText style={[s.emptyText, { color: c.textMuted }]}>Nenhuma sessão de sono registrada</AppText>
              </View>
            ) : (
              <View style={s.recordsList}>
                {sessions.map((ss) => {
                  const start = new Date(ss.startedAt);
                  const end = new Date(ss.endedAt);
                  return (
                    <View key={ss.id} style={[s.sleepCard, { backgroundColor: c.card, borderColor: c.border }]}>
                      <View style={s.sleepCardTop}>
                        <View>
                          <AppText style={[s.sleepDate, { color: c.textSecondary }]}>
                            {start.toLocaleDateString('pt-BR', { weekday: 'short', day: 'numeric', month: 'short' })}
                          </AppText>
                          <AppText style={[s.sleepTime, { color: c.textPrimary }]}>
                            {start.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
                            {' → '}
                            {end.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
                          </AppText>
                        </View>
                        <View style={[s.qualityBadge, { backgroundColor: qualityColor(ss.quality) + '22' }]}>
                          <AppText style={[s.qualityBadgeText, { color: qualityColor(ss.quality) }]}>
                            {qualityLabel(ss.quality)}
                          </AppText>
                        </View>
                      </View>
                      <View style={s.sleepMetrics}>
                        <View style={s.sleepMetric}>
                          <Ionicons name="time-outline" size={14} color={c.textMuted} />
                          <AppText style={[s.sleepMetricText, { color: c.textSecondary }]}>{formatDuration(ss.durationSeconds)}</AppText>
                        </View>
                      </View>
                    </View>
                  );
                })}
              </View>
            )}
          </>
        )}

        {/* ── TAB: Resumo semanal ── */}
        {activeTab === 2 && (
          <>
            <View style={[s.chartCard, { backgroundColor: c.card, borderColor: c.border }]}>
              <AppText style={[s.chartTitle, { color: c.textPrimary }]}>Duração do sono por dia</AppText>
              <View style={s.chartBars}>
                {dayBars.map(({ session, dayDate }, i) => {
                  const h = session ? (session.durationSeconds / maxDuration) * 80 : 4;
                  const isToday = dayDate.toDateString() === today.toDateString();
                  return (
                    <View key={i} style={s.chartBarCol}>
                      <View style={s.chartBarWrapper}>
                        <View style={[s.chartBar, { height: h, backgroundColor: session ? qualityColor(session.quality) : c.separator }]} />
                      </View>
                      <AppText style={[s.chartDayLabel, { color: isToday ? c.primary : c.textMuted }, isToday && { fontWeight: '700' }]}>
                        {days[i]}
                      </AppText>
                      {session && (
                        <AppText style={[s.chartDayHours, { color: c.textMuted }]}>
                          {Math.floor(session.durationSeconds / 3600)}h
                        </AppText>
                      )}
                    </View>
                  );
                })}
              </View>
            </View>

            <View style={s.metricsRow}>
              <View style={[s.metricCard, { backgroundColor: c.card, borderColor: c.border }]}>
                <AppText style={[s.metricValue, { color: c.textPrimary }]}>{weekSessions.length > 0 ? formatDuration(avgDuration) : '—'}</AppText>
                <AppText style={[s.metricLabel, { color: c.textMuted }]}>Média de{'\n'}duração</AppText>
              </View>
              <View style={[s.metricCard, { backgroundColor: c.card, borderColor: c.border }]}>
                <AppText style={[s.metricValue, { color: c.textPrimary }]}>{avgQuality}</AppText>
                <AppText style={[s.metricLabel, { color: c.textMuted }]}>Qualidade{'\n'}média</AppText>
              </View>
              <View style={[s.metricCard, { backgroundColor: c.card, borderColor: c.border }]}>
                <AppText style={[s.metricValue, { color: c.textPrimary }]}>{weekSessions.length}/7</AppText>
                <AppText style={[s.metricLabel, { color: c.textMuted }]}>Noites{'\n'}monitoradas</AppText>
              </View>
            </View>
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  safe:    { flex: 1 },
  content: { padding: spacing.md, gap: spacing.md, paddingBottom: 100 },
  title:   { fontSize: 30, fontWeight: '700', letterSpacing: -0.5 },

  weekNav:   { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  weekBtn:   { padding: 6 },
  weekLabel: { fontSize: 14, fontWeight: '500' },

  subTabsScroll: { marginHorizontal: -spacing.md },
  subTabs:  { flexDirection: 'row', gap: 8, paddingHorizontal: spacing.md, paddingVertical: 4 },
  subTab:   { paddingHorizontal: spacing.md, paddingVertical: 8, borderRadius: radius.full, borderWidth: 1 },
  subTabText: { fontSize: 13, fontWeight: '500' },

  metricsRow: { flexDirection: 'row', gap: spacing.sm },
  metricCard: { flex: 1, borderRadius: radius.md, padding: spacing.md, gap: 4, borderWidth: 1, alignItems: 'center' },
  metricValue: { fontSize: 22, fontWeight: '700' },
  metricLabel: { fontSize: 12, lineHeight: 17, textAlign: 'center' },

  empty:    { alignItems: 'center', paddingTop: spacing.xl, gap: spacing.md },
  emptyIcon:{ width: 72, height: 72, borderRadius: radius.md, borderWidth: 2, borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center' },
  emptyText:{ fontSize: 14 },

  createBtn:     { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: spacing.lg, paddingVertical: spacing.md, borderRadius: radius.full, marginTop: spacing.sm },
  createBtnText: { fontSize: 15, fontWeight: '700' },

  recordsList: { gap: spacing.sm },
  recordCard:  { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', borderRadius: radius.md, padding: spacing.md, borderWidth: 1 },
  recordLeft:  { gap: 2 },
  recordTime:  { fontSize: 22, fontWeight: '300' },
  recordLabel: { fontSize: 13 },
  recordMission:    { fontSize: 11, marginTop: 2 },
  recordStatus:     { paddingHorizontal: 10, paddingVertical: 5, borderRadius: radius.full },
  recordStatusText: { fontSize: 12, fontWeight: '600' },

  sleepCard:     { borderRadius: radius.md, padding: spacing.md, gap: spacing.sm, borderWidth: 1 },
  sleepCardTop:  { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  sleepDate:     { fontSize: 13, textTransform: 'capitalize' },
  sleepTime:     { fontSize: 15, fontWeight: '600', marginTop: 2 },
  qualityBadge:      { paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.full },
  qualityBadgeText:  { fontSize: 12, fontWeight: '700' },
  sleepMetrics:  { flexDirection: 'row', gap: spacing.md },
  sleepMetric:   { flexDirection: 'row', alignItems: 'center', gap: 4 },
  sleepMetricText: { fontSize: 13 },

  chartCard:    { borderRadius: radius.lg, padding: spacing.lg, gap: spacing.md, borderWidth: 1 },
  chartTitle:   { fontSize: 15, fontWeight: '700' },
  chartBars:    { flexDirection: 'row', alignItems: 'flex-end', gap: 6, height: 100 },
  chartBarCol:  { flex: 1, alignItems: 'center', gap: 4 },
  chartBarWrapper: { flex: 1, justifyContent: 'flex-end', width: '100%', alignItems: 'center' },
  chartBar:     { width: '70%', borderRadius: 4, minHeight: 4 },
  chartDayLabel:{ fontSize: 11 },
  chartDayHours:{ fontSize: 10 },
});
