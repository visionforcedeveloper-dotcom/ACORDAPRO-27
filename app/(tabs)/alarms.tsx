/**
 * AlarmsScreen — aba "Alarmes"
 * Lista todos os alarmes (ativos e inativos) no novo visual azul escuro.
 */
import {
  View, StyleSheet, ScrollView, TouchableOpacity, Pressable,
} from 'react-native';
import AppText from '../../src/components/AppText';
import { useNavigation } from '@react-navigation/native';
import type { StackNavigationProp } from '@react-navigation/stack';
import type { RootStackParamList } from '../../src/navigation/AppNavigator';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAlarmStore } from '../../src/store/alarmStore';
import { formatTime, scheduleAlarm, cancelAlarm } from '../../src/services/alarmService';
import Toggle from '../../src/components/Toggle';
import { fonts } from '../../src/theme';
import { useTranslation } from '../../src/i18n';

type Nav = StackNavigationProp<RootStackParamList>;

const BG      = '#0d1117';
const CARD    = '#161b27';
const PRIMARY = '#2563eb';

function missionLabel(m?: string): string {
  if (!m || m === 'none') return 'Sem missão';
  const map: Record<string, string> = {
    math: 'Matemática', memory: 'Memória', shake: 'Agitar',
    squat: 'Agachamento', photo: 'Selfie', write: 'Escrita',
    pushup: 'Flexões', jumpingjack: 'Polichinelo', objectHunt: 'Caça ao Objeto',
    bible: 'Versículo', anagram: 'Anagrama', colorsequence: 'Cores', ab: 'Abdominal',
  };
  return map[m] ?? m;
}

const DAY_ABBR = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

export default function AlarmsListScreen() {
  const navigation = useNavigation<Nav>();
  const { alarms, toggleAlarm } = useAlarmStore();
  const { t } = useTranslation();

  const handleToggle = async (id: string) => {
    const alarm = alarms.find((a) => a.id === id);
    if (!alarm) return;
    const wasEnabled = alarm.enabled;
    toggleAlarm(id);
    if (wasEnabled) await cancelAlarm(id);
    else await scheduleAlarm({ ...alarm, enabled: true });
  };

  const active   = alarms.filter((a) => a.enabled);
  const inactive = alarms.filter((a) => !a.enabled);

  return (
    <SafeAreaView style={s.safe} edges={['top']}>
      <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>

        {/* Header */}
        <View style={s.header}>
          <AppText style={s.title}>Alarmes</AppText>
          <TouchableOpacity
            style={s.addBtn}
            onPress={() => navigation.navigate('CreateAlarm')}
            activeOpacity={0.85}
          >
            <Ionicons name="add" size={20} color="#fff" />
            <AppText style={s.addBtnText}>Novo</AppText>
          </TouchableOpacity>
        </View>

        {/* Ativos */}
        {active.length > 0 && (
          <>
            <AppText style={s.sectionLabel}>ATIVOS</AppText>
            {active.map((alarm) => (
              <Pressable
                key={alarm.id}
                style={s.alarmCard}
                onPress={() => navigation.navigate('EditAlarm', { id: alarm.id })}
              >
                <View style={s.alarmLeft}>
                  <AppText style={s.alarmTime}>{formatTime(alarm.hour, alarm.minute)}</AppText>
                  <AppText style={s.alarmLabel}>{alarm.label || 'Alarme'}</AppText>
                  <View style={s.alarmMeta}>
                    {alarm.repeatDays.length > 0 ? (
                      <View style={s.daysRow}>
                        {DAY_ABBR.map((d, i) => (
                          <AppText
                            key={i}
                            style={[s.dayText, alarm.repeatDays.includes(i as any) && s.dayTextActive]}
                          >
                            {d}
                          </AppText>
                        ))}
                      </View>
                    ) : (
                      <AppText style={s.alarmOnce}>Uma vez</AppText>
                    )}
                    {alarm.mission !== 'none' && (
                      <View style={s.missionTag}>
                        <Ionicons name="flag" size={10} color={PRIMARY} />
                        <AppText style={s.missionTagText}>{missionLabel(alarm.mission)}</AppText>
                      </View>
                    )}
                  </View>
                </View>
                <Toggle value={alarm.enabled} onValueChange={() => handleToggle(alarm.id)} />
              </Pressable>
            ))}
          </>
        )}

        {/* Inativos */}
        {inactive.length > 0 && (
          <>
            <AppText style={[s.sectionLabel, { marginTop: active.length > 0 ? 20 : 0 }]}>INATIVOS</AppText>
            {inactive.map((alarm) => (
              <Pressable
                key={alarm.id}
                style={[s.alarmCard, s.alarmCardInactive]}
                onPress={() => navigation.navigate('EditAlarm', { id: alarm.id })}
              >
                <View style={s.alarmLeft}>
                  <AppText style={[s.alarmTime, s.alarmTimeInactive]}>{formatTime(alarm.hour, alarm.minute)}</AppText>
                  <AppText style={s.alarmLabel}>{alarm.label || 'Alarme'}</AppText>
                  <View style={s.alarmMeta}>
                    {alarm.repeatDays.length > 0 ? (
                      <View style={s.daysRow}>
                        {DAY_ABBR.map((d, i) => (
                          <AppText key={i} style={s.dayText}>{d}</AppText>
                        ))}
                      </View>
                    ) : (
                      <AppText style={s.alarmOnce}>Uma vez</AppText>
                    )}
                  </View>
                </View>
                <Toggle value={alarm.enabled} onValueChange={() => handleToggle(alarm.id)} />
              </Pressable>
            ))}
          </>
        )}

        {/* Vazio */}
        {alarms.length === 0 && (
          <View style={s.empty}>
            <Ionicons name="alarm-outline" size={52} color="#2563eb" />
            <AppText style={s.emptyTitle}>Nenhum alarme</AppText>
            <AppText style={s.emptySub}>Toque em Novo para criar seu primeiro alarme</AppText>
            <TouchableOpacity style={s.emptyBtn} onPress={() => navigation.navigate('CreateAlarm')}>
              <Ionicons name="add" size={18} color="#fff" />
              <AppText style={s.emptyBtnText}>Criar alarme</AppText>
            </TouchableOpacity>
          </View>
        )}

        <View style={{ height: 20 }} />
      </ScrollView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  safe:    { flex: 1, backgroundColor: BG },
  content: { padding: 16, paddingBottom: 100 },

  header:    { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 12 },
  title:     { fontSize: 28, fontFamily: fonts.extrabold ?? fonts.bold, color: '#fff' },
  addBtn:    { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: PRIMARY, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 8 },
  addBtnText:{ fontSize: 14, fontFamily: fonts.bold, color: '#fff' },

  sectionLabel: { fontSize: 11, fontFamily: fonts.bold, color: '#475569', letterSpacing: 1.2, marginBottom: 8, marginTop: 4 },

  alarmCard:         { backgroundColor: CARD, borderRadius: 18, padding: 16, flexDirection: 'row', alignItems: 'center', marginBottom: 10, borderWidth: 1, borderColor: 'rgba(255,255,255,0.06)' },
  alarmCardInactive: { opacity: 0.55 },
  alarmLeft:         { flex: 1 },
  alarmTime:         { fontSize: 40, color: '#fff', letterSpacing: -1, lineHeight: 44 },
  alarmTimeInactive: { color: '#475569' },
  alarmLabel:        { fontSize: 13, fontFamily: fonts.regular, color: '#94a3b8', marginTop: 2 },

  alarmMeta:  { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 6, flexWrap: 'wrap' },
  daysRow:    { flexDirection: 'row', gap: 4 },
  dayText:    { fontSize: 11, fontFamily: fonts.medium ?? fonts.semibold, color: '#3a3a4c', width: 24, textAlign: 'center' },
  dayTextActive: { color: PRIMARY, fontFamily: fonts.bold },
  alarmOnce:  { fontSize: 11, fontFamily: fonts.regular, color: '#475569' },

  missionTag:     { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: PRIMARY + '18', borderRadius: 6, paddingHorizontal: 7, paddingVertical: 3 },
  missionTagText: { fontSize: 10, fontFamily: fonts.semibold, color: PRIMARY },

  empty:       { alignItems: 'center', paddingTop: 60, gap: 12 },
  emptyTitle:  { fontSize: 20, fontFamily: fonts.bold, color: '#fff' },
  emptySub:    { fontSize: 13, fontFamily: fonts.regular, color: '#475569', textAlign: 'center', lineHeight: 20, paddingHorizontal: 24 },
  emptyBtn:    { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: PRIMARY, borderRadius: 14, paddingHorizontal: 20, paddingVertical: 14, marginTop: 8 },
  emptyBtnText:{ fontSize: 15, fontFamily: fonts.bold, color: '#fff' },
});
