/**
 * AchievementsScreen — Conquistas
 * Design fiel à imagem de referência:
 * - Badge dourado grande centralizado
 * - Barra de progresso
 * - Ícones de categorias na parte inferior
 * - Stats: XP total + alarmes realizados
 */
import { View, StyleSheet, ScrollView, Image, TouchableOpacity } from 'react-native';
import AppText from '../../src/components/AppText';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useMissionStore } from '../../src/store/missionStore';
import { fonts } from '../../src/theme';

const BADGE_STAR   = require('../../assets/acordapro-assets-png/badge-star.png');
const BADGE_LOCKED = require('../../assets/acordapro-assets-png/badge-locked.png');

const BG      = '#0d1117';
const CARD    = '#161b27';
const CARD2   = '#1e2535';
const PRIMARY = '#2563eb';
const ACCENT  = '#f59e0b';

type Achievement = { id: string; title: string; desc: string; goal: number; icon: string; color: string };

const ACHIEVEMENTS: Achievement[] = [
  { id: 'first',    title: 'Primeiro Passo',      desc: 'Complete sua primeira missão',  goal: 1,   icon: 'star',    color: ACCENT   },
  { id: 'week',     title: 'Despertador Pro',      desc: 'Complete 7 dias seguidos',      goal: 7,   icon: 'flame',   color: '#ef4444' },
  { id: 'missions', title: 'Guerreiro',             desc: 'Complete 48 missões no total',  goal: 48,  icon: 'barbell', color: '#8b5cf6' },
  { id: 'month',    title: 'Mestre do Despertar',  desc: 'Complete 30 dias seguidos',     goal: 30,  icon: 'trophy',  color: PRIMARY  },
  { id: 'hundred',  title: 'Centurião',             desc: 'Complete 100 missões',          goal: 100, icon: 'medal',   color: '#10b981' },
  { id: 'elite',    title: 'Elite',                 desc: 'Complete 365 dias seguidos',    goal: 365, icon: 'diamond', color: '#06b6d4' },
];

export default function AchievementsScreen() {
  const missionCount = useMissionStore((s) => s.count);
  const xp           = missionCount * 100;

  // Conquista em destaque (a mais próxima de ser desbloqueada)
  const featured    = ACHIEVEMENTS.find(a => missionCount < a.goal) ?? ACHIEVEMENTS[ACHIEVEMENTS.length - 1];
  const featProgress= Math.min(missionCount / featured.goal, 1);

  return (
    <SafeAreaView style={s.safe} edges={['top']}>
      <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>

        {/* Header */}
        <View style={s.header}>
          <AppText style={s.title}>Conquistas</AppText>
          <View style={s.crownBadge}>
            <Ionicons name="trophy" size={14} color={ACCENT} />
          </View>
        </View>

        {/* Badge em destaque — igual à imagem */}
        <View style={s.featuredCard}>
          <Image
            source={missionCount >= featured.goal ? BADGE_STAR : BADGE_LOCKED}
            style={s.bigBadge}
            resizeMode="contain"
          />
          <AppText style={s.featTitle}>{featured.title}</AppText>
          <AppText style={s.featDesc}>{featured.desc}</AppText>

          {/* Barra de progresso */}
          <View style={s.progressBar}>
            <View style={[s.progressFill, { width: `${featProgress * 100}%` }]} />
          </View>
          <AppText style={s.progressText}>
            {Math.min(missionCount, featured.goal)}/{featured.goal}
            {missionCount >= featured.goal && (
              <AppText style={s.checkText}>  ✓</AppText>
            )}
          </AppText>
        </View>

        {/* Stats rápidas — igual à imagem: "12 dias seguidos +2" e totais */}
        <View style={s.statsCard}>
          <View style={s.statRow}>
            <Ionicons name="flame" size={20} color={ACCENT} />
            <View style={{ flex: 1 }}>
              <AppText style={s.statLabel}>Sequência atual</AppText>
            </View>
            <AppText style={s.statBig}>{missionCount} dias</AppText>
            {missionCount > 0 && (
              <View style={s.statDelta}>
                <AppText style={s.statDeltaText}>+{Math.min(missionCount, 2)}</AppText>
              </View>
            )}
          </View>
        </View>

        <View style={s.metricsRow}>
          <View style={s.metricCard}>
            <Ionicons name="trophy" size={22} color={ACCENT} />
            <AppText style={s.metricValue}>{xp.toLocaleString()}</AppText>
            <AppText style={s.metricLabel}>Total de XP</AppText>
          </View>
          <View style={s.metricCard}>
            <Ionicons name="alarm" size={22} color={PRIMARY} />
            <AppText style={s.metricValue}>{missionCount}</AppText>
            <AppText style={s.metricLabel}>Alarmes{'\n'}realizados</AppText>
          </View>
        </View>

        {/* Ícones de categorias — linha de ícones coloridos */}
        <AppText style={s.sectionTitle}>Todas as conquistas</AppText>
        <View style={s.iconsRow}>
          {ACHIEVEMENTS.map((ach) => {
            const unlocked = missionCount >= ach.goal;
            return (
              <TouchableOpacity key={ach.id} style={[s.iconCard, !unlocked && s.iconCardLocked]} activeOpacity={0.75}>
                <View style={[s.iconCircle, { backgroundColor: unlocked ? ach.color + '22' : 'rgba(255,255,255,0.04)' }]}>
                  <Ionicons name={ach.icon as any} size={22} color={unlocked ? ach.color : '#3a3a3c'} />
                </View>
                <AppText style={[s.iconLabel, !unlocked && s.iconLabelLocked]} numberOfLines={1}>
                  {ach.title}
                </AppText>
                {unlocked && (
                  <View style={s.iconCheck}>
                    <Ionicons name="checkmark-circle" size={14} color="#22c55e" />
                  </View>
                )}
              </TouchableOpacity>
            );
          })}
        </View>

      </ScrollView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  safe:    { flex: 1, backgroundColor: BG },
  content: { padding: 16, paddingBottom: 100, gap: 14 },

  header:     { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 8 },
  title:      { fontSize: 28, fontFamily: fonts.extrabold ?? fonts.bold, color: '#fff' },
  crownBadge: { width: 36, height: 36, borderRadius: 18, backgroundColor: ACCENT + '22', alignItems: 'center', justifyContent: 'center' },

  // Badge destaque
  featuredCard: { backgroundColor: CARD2, borderRadius: 24, padding: 28, alignItems: 'center', gap: 10, borderWidth: 1, borderColor: ACCENT + '33' },
  bigBadge:     { width: 110, height: 110, marginBottom: 4 },
  featTitle:    { fontSize: 22, fontFamily: fonts.bold, color: '#fff', textAlign: 'center' },
  featDesc:     { fontSize: 13, fontFamily: fonts.regular, color: '#94a3b8', textAlign: 'center' },
  progressBar:  { width: '75%', height: 6, backgroundColor: 'rgba(255,255,255,0.08)', borderRadius: 3, overflow: 'hidden' },
  progressFill: { height: '100%', backgroundColor: ACCENT, borderRadius: 3 },
  progressText: { fontSize: 13, fontFamily: fonts.semibold, color: '#94a3b8' },
  checkText:    { color: '#22c55e' },

  // Stats
  statsCard: { backgroundColor: CARD, borderRadius: 16, padding: 16, borderWidth: 1, borderColor: 'rgba(255,255,255,0.06)' },
  statRow:   { flexDirection: 'row', alignItems: 'center', gap: 10 },
  statLabel: { fontSize: 14, fontFamily: fonts.regular, color: '#94a3b8' },
  statBig:   { fontSize: 20, fontFamily: fonts.bold, color: '#fff' },
  statDelta: { backgroundColor: '#22c55e22', borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3 },
  statDeltaText: { fontSize: 12, fontFamily: fonts.bold, color: '#22c55e' },

  metricsRow:  { flexDirection: 'row', gap: 10 },
  metricCard:  { flex: 1, backgroundColor: CARD, borderRadius: 16, padding: 16, alignItems: 'center', gap: 6, borderWidth: 1, borderColor: 'rgba(255,255,255,0.06)' },
  metricValue: { fontSize: 22, fontFamily: fonts.bold, color: '#fff' },
  metricLabel: { fontSize: 11, fontFamily: fonts.regular, color: '#94a3b8', textAlign: 'center', lineHeight: 16 },

  sectionTitle: { fontSize: 16, fontFamily: fonts.bold, color: '#fff' },

  // Grid de ícones
  iconsRow:        { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  iconCard:        { width: '30%', backgroundColor: CARD, borderRadius: 14, padding: 12, alignItems: 'center', gap: 8, borderWidth: 1, borderColor: 'rgba(255,255,255,0.06)', position: 'relative' },
  iconCardLocked:  { opacity: 0.5 },
  iconCircle:      { width: 48, height: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  iconLabel:       { fontSize: 10, fontFamily: fonts.semibold, color: '#fff', textAlign: 'center' },
  iconLabelLocked: { color: '#3a3a3c' },
  iconCheck:       { position: 'absolute', top: 6, right: 6 },
});
