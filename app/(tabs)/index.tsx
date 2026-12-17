import {
  View, StyleSheet, ScrollView, TouchableOpacity,
  Pressable, Modal, Image, Animated,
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
import { useState, useEffect, useRef } from 'react';
import { fonts } from '../../src/theme';
import { shouldShowPaywall } from '../../src/services/trialService';
import { useMissionStore } from '../../src/store/missionStore';
import { useTranslation } from '../../src/i18n';

const MASCOT_NORMAL = require('../../assets/acordapro-assets-png/mascot-normal.png');

type Nav = StackNavigationProp<RootStackParamList>;

const BG      = '#0d1117';
const CARD    = '#161b27';
const CARD2   = '#1e2535';
const PRIMARY = '#2563eb';
const ACCENT  = '#f59e0b';

function getGreeting(): string {
  const h = new Date().getHours();
  if (h < 12) return 'Bom dia!';
  if (h < 18) return 'Boa tarde!';
  return 'Boa noite!';
}

function AddAlarmModal({ visible, onClose, onSelect }: {
  visible: boolean;
  onClose: () => void;
  onSelect: (type: 'standard' | 'quick' | 'habit') => void;
}) {
  const { t } = useTranslation();
  const OPTIONS: { type: 'standard' | 'quick' | 'habit'; icon: any; label: string; desc: string }[] = [
    { type: 'standard', icon: 'alarm-outline',  label: t('alarms.standard'),  desc: t('alarms.standardDesc') },
    { type: 'quick',    icon: 'flash-outline',   label: t('alarms.quick'),     desc: t('alarms.quickDesc')    },
    { type: 'habit',    icon: 'repeat-outline',  label: t('alarms.habit'),     desc: t('alarms.habitDesc')    },
  ];
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={m.backdrop} onPress={onClose}>
        <View style={m.sheet}>
          <View style={m.handle} />
          <AppText style={m.title}>{t('alarms.addAlarmTitle')}</AppText>
          <View style={m.list}>
            {OPTIONS.map((opt, i) => (
              <TouchableOpacity
                key={opt.type}
                style={[m.option, i < OPTIONS.length - 1 && m.optionBorder]}
                onPress={() => { onClose(); onSelect(opt.type); }}
                activeOpacity={0.6}
              >
                <Ionicons name={opt.icon} size={22} color={PRIMARY} />
                <View style={{ flex: 1 }}>
                  <AppText style={m.optLabel}>{opt.label}</AppText>
                  <AppText style={m.optDesc}>{opt.desc}</AppText>
                </View>
                <Ionicons name="chevron-forward" size={16} color="#3a3a3c" />
              </TouchableOpacity>
            ))}
          </View>
          <TouchableOpacity style={m.cancel} onPress={onClose} activeOpacity={0.7}>
            <AppText style={m.cancelText}>{t('common.cancel')}</AppText>
          </TouchableOpacity>
        </View>
      </Pressable>
    </Modal>
  );
}

const m = StyleSheet.create({
  backdrop:     { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'flex-end' },
  sheet:        { backgroundColor: CARD, borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingBottom: 34, paddingHorizontal: 16 },
  handle:       { width: 36, height: 4, borderRadius: 2, backgroundColor: '#3a3a3c', alignSelf: 'center', marginTop: 10, marginBottom: 20 },
  title:        { fontSize: 11, fontFamily: fonts.semibold, color: '#636366', letterSpacing: 0.8, marginBottom: 12, paddingHorizontal: 4 },
  list:         { borderRadius: 14, overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.08)', backgroundColor: CARD2, marginBottom: 10 },
  option:       { flexDirection: 'row', alignItems: 'center', paddingVertical: 16, paddingHorizontal: 16, gap: 14, backgroundColor: CARD2 },
  optionBorder: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: 'rgba(255,255,255,0.08)' },
  optLabel:     { fontSize: 16, fontFamily: fonts.semibold, color: '#fff' },
  optDesc:      { fontSize: 13, fontFamily: fonts.regular,  color: '#636366', marginTop: 1 },
  cancel:       { borderRadius: 14, paddingVertical: 17, alignItems: 'center', backgroundColor: CARD2 },
  cancelText:   { fontSize: 17, fontFamily: fonts.semibold, color: PRIMARY },
});

export default function AlarmsScreen() {
  const navigation = useNavigation<Nav>();
  const { alarms, toggleAlarm } = useAlarmStore();
  const [modalVisible, setModalVisible] = useState(false);
  const { t } = useTranslation();
  const missionCount = useMissionStore((s) => s.count);

  // Pulso 3x no ícone da aba Alarmes ao criar novo alarme
  const prevAlarmCount = useRef(alarms.length);

  useEffect(() => {
    if (alarms.length > prevAlarmCount.current) {
      // Emite evento para o navigator pulsar o ícone da aba Alarmes
      const { DeviceEventEmitter } = require('react-native');
      DeviceEventEmitter.emit('alarm_tab_pulse');
    }
    prevAlarmCount.current = alarms.length;
  }, [alarms.length]);

  useEffect(() => {
    const timer = setTimeout(async () => {
      const show = await shouldShowPaywall();
      if (show) navigation.navigate('Paywall');
    }, 1000);
    return () => clearTimeout(timer);
  }, []);

  const handleToggle = async (id: string) => {
    const alarm = alarms.find((a) => a.id === id);
    if (!alarm) return;
    const wasEnabled = alarm.enabled;
    toggleAlarm(id);
    if (wasEnabled) await cancelAlarm(id);
    else await scheduleAlarm({ ...alarm, enabled: true });
  };

  const handleSelect = (type: 'standard' | 'quick' | 'habit') => {
    if (type === 'quick') navigation.navigate('CreateQuickAlarm');
    else if (type === 'habit') navigation.navigate('CreateHabitAlarm');
    else navigation.navigate('CreateAlarm');
  };

  // Alarme mais cedo — ordena por hora e pega o primeiro ativo
  const sortedActive = alarms
    .filter((a) => a.enabled)
    .sort((a, b) => a.hour * 60 + a.minute - (b.hour * 60 + b.minute));
  const nextAlarm  = sortedActive[0] ?? null;
  const greeting   = getGreeting();
  const todayLabel = new Date().toLocaleDateString('pt-BR', { weekday: 'short', day: 'numeric', month: 'short' });

  return (
    <SafeAreaView style={s.safe} edges={['top']}>
      <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>

        {/* ── Header ── */}
        <View style={s.header}>
          <View style={s.headerLeft}>
            <View style={s.logoCircle}>
              <Ionicons name="alarm" size={16} color="#fff" />
            </View>
            <AppText style={s.logoText}>AcordaPro</AppText>
            <View style={s.vipBadge}>
              <AppText style={s.vipCrown}>👑</AppText>
              <AppText style={s.vipText}>VIP</AppText>
            </View>
          </View>
        </View>

        {/* ── Hero: saudação + mascote ── */}
        <View style={s.heroSection}>
          <View style={{ flex: 1, paddingRight: 8 }}>
            <AppText style={s.greeting}>{greeting}</AppText>
            <AppText style={s.greetingSub}>Prepare-se para{'\n'}vencer a cama hoje? 💪</AppText>
          </View>
          <Image source={MASCOT_NORMAL} style={s.mascotImg} resizeMode="contain" />
        </View>

        {/* ── Próximo alarme ── */}
        {nextAlarm ? (
          <TouchableOpacity
            style={s.alarmCard}
            onPress={() => navigation.navigate('EditAlarm', { id: nextAlarm.id })}
            activeOpacity={0.85}
          >
            <View style={s.alarmCardTop}>
              <View style={s.iconWrap}>
                <Ionicons name="alarm" size={18} color={PRIMARY} />
              </View>
              <View style={{ flex: 1 }}>
                <AppText style={s.alarmNextLabel}>{t('alarms.nextAlarm')}</AppText>
                <AppText style={s.alarmDate}>{todayLabel}</AppText>
              </View>
              <Toggle value={nextAlarm.enabled} onValueChange={() => handleToggle(nextAlarm.id)} />
            </View>
            <AppText style={s.alarmTime}>{formatTime(nextAlarm.hour, nextAlarm.minute)}</AppText>
          </TouchableOpacity>
        ) : (
          <TouchableOpacity style={s.emptyCard} onPress={() => setModalVisible(true)} activeOpacity={0.8}>
            <Ionicons name="add-circle-outline" size={28} color={PRIMARY} />
            <AppText style={s.emptyTitle}>{t('alarms.noAlarms')}</AppText>
            <AppText style={s.emptySub}>{t('alarms.noAlarmsSub')}</AppText>
          </TouchableOpacity>
        )}

        {/* ── Sequência ── */}
        <TouchableOpacity style={s.streakCard} activeOpacity={0.85}>
          <View style={s.streakLeft}>
            <Ionicons name="flame" size={22} color={ACCENT} />
            <View>
              <AppText style={s.streakLabel}>Sequência atual</AppText>
              <AppText style={s.streakValue}>{missionCount} dias</AppText>
            </View>
          </View>
          <Ionicons name="chevron-forward" size={18} color="#475569" />
        </TouchableOpacity>

        {/* ── Botão Novo alarme inline ── */}
        <TouchableOpacity style={s.newAlarmBtn} onPress={() => setModalVisible(true)} activeOpacity={0.85}>
          <Ionicons name="add" size={22} color="#fff" />
          <AppText style={s.newAlarmBtnText}>Novo alarme</AppText>
        </TouchableOpacity>

        <View style={{ height: 20 }} />
      </ScrollView>

      <AddAlarmModal visible={modalVisible} onClose={() => setModalVisible(false)} onSelect={handleSelect} />
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  safe:    { flex: 1, backgroundColor: BG },
  content: { paddingHorizontal: 16, paddingBottom: 120 },

  // Header
  header:     { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 16 },
  headerLeft: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  logoCircle: { width: 32, height: 32, borderRadius: 16, backgroundColor: PRIMARY, alignItems: 'center', justifyContent: 'center' },
  logoText:   { fontSize: 18, fontFamily: fonts.bold, color: '#fff' },
  vipBadge:   { flexDirection: 'row', alignItems: 'center', gap: 3, backgroundColor: '#b45309', borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3 },
  vipCrown:   { fontSize: 10 },
  vipText:    { fontSize: 10, fontFamily: fonts.bold, color: '#fef3c7' },

  // Hero — sem card
  heroSection: { flexDirection: 'row', alignItems: 'center', paddingVertical: 8, paddingHorizontal: 4, minHeight: 160, marginBottom: 8 },
  greeting:    { fontSize: 34, fontFamily: fonts.extrabold ?? fonts.bold, color: '#fff', marginBottom: 6 },
  greetingSub: { fontSize: 14, fontFamily: fonts.regular, color: '#94a3b8', lineHeight: 20 },
  mascotImg:   { width: 180, height: 180, marginRight: -8 },

  // Alarm card
  alarmCard:     { backgroundColor: CARD, borderRadius: 20, padding: 20, marginBottom: 12 },
  alarmCardTop:  { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 8 },
  iconWrap:      { width: 36, height: 36, borderRadius: 10, backgroundColor: PRIMARY + '22', alignItems: 'center', justifyContent: 'center' },
  alarmNextLabel:{ fontSize: 12, fontFamily: fonts.semibold, color: '#94a3b8' },
  alarmDate:     { fontSize: 11, fontFamily: fonts.regular, color: '#475569', marginTop: 1 },
  alarmTime:     { fontSize: 64, fontFamily: fonts.extrabold ?? fonts.bold, color: '#fff', letterSpacing: -2, lineHeight: 72 },

  emptyCard:  { backgroundColor: CARD, borderRadius: 20, padding: 32, alignItems: 'center', gap: 8, marginBottom: 12, borderWidth: 1, borderColor: 'rgba(255,255,255,0.06)' },
  emptyTitle: { fontSize: 15, fontFamily: fonts.semibold, color: '#fff' },
  emptySub:   { fontSize: 13, fontFamily: fonts.regular, color: '#475569' },

  // Streak
  streakCard:  { backgroundColor: CARD, borderRadius: 16, padding: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20 },
  streakLeft:  { flexDirection: 'row', alignItems: 'center', gap: 12 },
  streakLabel: { fontSize: 12, fontFamily: fonts.regular, color: '#94a3b8' },
  streakValue: { fontSize: 20, fontFamily: fonts.bold, color: '#fff' },

  sectionTitle: { fontSize: 18, fontFamily: fonts.bold, color: '#fff', marginBottom: 10 },

  // Alarm row
  alarmRow:      { backgroundColor: CARD, borderRadius: 16, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 8 },
  alarmRowTime:  { fontSize: 22, color: '#fff' },
  alarmRowLabel: { fontSize: 12, fontFamily: fonts.regular, color: '#94a3b8' },

  // Botão novo alarme inline
  newAlarmBtn:     { backgroundColor: PRIMARY, borderRadius: 16, paddingVertical: 18, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, shadowColor: PRIMARY, shadowOffset: { width: 0, height: 6 }, shadowOpacity: 0.5, shadowRadius: 16, elevation: 10 },
  newAlarmBtnText: { fontSize: 17, fontFamily: fonts.bold, color: '#fff' },
});
