/**
 * QuickAlarmScreen — Alarme Rápido
 * Novo visual azul escuro consistente com o redesign.
 */
import { useState, useRef, useEffect } from 'react';
import { View, StyleSheet, TouchableOpacity, Animated } from 'react-native';
import AppText from '../../src/components/AppText';
import { useNavigation } from '@react-navigation/native';
import type { StackNavigationProp } from '@react-navigation/stack';
import type { RootStackParamList } from '../../src/navigation/AppNavigator';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAlarmStore } from '../../src/store/alarmStore';
import { scheduleAlarm, formatTime } from '../../src/services/alarmService';
import { DEFAULT_SOUND_ID } from '../../src/services/soundService';
import { hasAccess } from '../../src/services/trialService';
import { fonts } from '../../src/theme';

const PRESETS = [1, 5, 10, 15, 30, 60];
const BG      = '#0d1117';
const CARD    = '#161b27';
const PRIMARY = '#2563eb';

type Nav = StackNavigationProp<RootStackParamList>;

// ─── Tela de sucesso ──────────────────────────────────────────────────────────
function SuccessScreen({ label, fireTime, onDone }: {
  label: string; fireTime: string; onDone: () => void;
}) {
  const scale   = useRef(new Animated.Value(0)).current;
  const opacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.spring(scale,   { toValue: 1, useNativeDriver: true, damping: 12, stiffness: 180 }),
      Animated.timing(opacity, { toValue: 1, useNativeDriver: true, duration: 300 }),
    ]).start();
    const timer = setTimeout(onDone, 2500);
    return () => clearTimeout(timer);
  }, []);

  return (
    <Animated.View style={[ss.wrap, { opacity }]}>
      <Animated.View style={[ss.circle, { transform: [{ scale }] }]}>
        <Ionicons name="flash" size={44} color="#fff" />
      </Animated.View>
      <AppText style={ss.title}>Alarme criado!</AppText>
      <AppText style={ss.label}>{label}</AppText>
      <AppText style={ss.time}>{fireTime}</AppText>
      <TouchableOpacity style={ss.btn} onPress={onDone}>
        <AppText style={ss.btnText}>Concluir</AppText>
      </TouchableOpacity>
    </Animated.View>
  );
}

const ss = StyleSheet.create({
  wrap: {
    flex: 1, alignItems: 'center', justifyContent: 'center',
    paddingHorizontal: 24, gap: 16,
  },
  circle: {
    width: 100, height: 100, borderRadius: 50,
    backgroundColor: PRIMARY,
    alignItems: 'center', justifyContent: 'center',
    marginBottom: 16,
    shadowColor: PRIMARY, shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.5, shadowRadius: 20, elevation: 12,
  },
  title:   { fontSize: 26, fontFamily: fonts.extrabold ?? fonts.bold, color: '#fff' },
  label:   { fontSize: 16, fontFamily: fonts.regular, color: '#94a3b8' },
  time:    { fontSize: 52, color: '#fff', letterSpacing: -2 },
  btn: {
    marginTop: 16, backgroundColor: PRIMARY,
    borderRadius: 16, paddingVertical: 16, paddingHorizontal: 40,
    shadowColor: PRIMARY, shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.4, shadowRadius: 10, elevation: 8,
  },
  btnText: { color: '#fff', fontSize: 17, fontFamily: fonts.bold },
});

// ─── Tela principal ───────────────────────────────────────────────────────────
export default function QuickAlarmScreen() {
  const navigation = useNavigation<Nav>();
  const addAlarm   = useAlarmStore((s) => s.addAlarm);

  const [minutes, setMinutes]       = useState(0);
  const [saved, setSaved]           = useState(false);
  const [fireTime, setFireTime]     = useState('');
  const [alarmLabel, setAlarmLabel] = useState('');

  const add   = (m: number) => setMinutes((p) => Math.max(0, p + m));
  const reset = () => setMinutes(0);

  const getFireTime = (m: number) => {
    const now = new Date(Date.now() + m * 60 * 1000);
    return formatTime(now.getHours(), now.getMinutes());
  };

  const label = minutes === 0 ? '0m'
    : minutes < 60 ? `+${minutes}m`
    : minutes % 60 === 0 ? `+${minutes / 60}h`
    : `+${Math.floor(minutes / 60)}h ${minutes % 60}m`;

  const handleSave = async () => {
    if (minutes === 0) return;
    const access = await hasAccess();
    if (!access) { navigation.navigate('Paywall'); return; }

    const target = new Date(Date.now() + minutes * 60 * 1000);
    const lbl    = `Alarme rápido ${label}`;
    const alarm  = {
      id: Date.now().toString(),
      hour: target.getHours(), minute: target.getMinutes(),
      label: lbl, enabled: true, repeatDays: [],
      mission: 'none' as const, missionDifficulty: 'medium' as const,
      snoozeEnabled: false, snoozeMinutes: 5,
      sound: DEFAULT_SOUND_ID, vibrate: true,
    };
    addAlarm(alarm);
    setFireTime(getFireTime(minutes));
    setAlarmLabel(lbl);
    setSaved(true);
    scheduleAlarm(alarm).catch(() => {});
  };

  if (saved) {
    return (
      <SafeAreaView style={s.safe}>
        <SuccessScreen label={alarmLabel} fireTime={fireTime} onDone={() => navigation.goBack()} />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={s.safe}>
      {/* Header */}
      <View style={s.header}>
        <AppText style={s.headerTitle}>Alarme rápido</AppText>
        <TouchableOpacity onPress={() => navigation.goBack()} style={s.closeBtn}>
          <Ionicons name="close" size={22} color="#fff" />
        </TouchableOpacity>
      </View>

      {/* Display principal */}
      <View style={s.display}>
        <TouchableOpacity onPress={() => add(1)} style={s.displayBtn}>
          <View style={s.displayBtnCircle}>
            <Ionicons name="add" size={26} color="#fff" />
          </View>
        </TouchableOpacity>
        <View style={s.displayCenter}>
          <AppText style={s.displayTime}>{label}</AppText>
          <AppText style={s.displaySub}>
            {minutes > 0 ? `Tocar às ${getFireTime(minutes)}` : 'Escolha um tempo'}
          </AppText>
        </View>
        <TouchableOpacity onPress={reset} style={s.displayBtn}>
          <View style={s.displayBtnCircle}>
            <Ionicons name="refresh-outline" size={20} color="#fff" />
          </View>
        </TouchableOpacity>
      </View>

      {/* Presets */}
      <View style={s.grid}>
        {PRESETS.map((p) => (
          <TouchableOpacity
            key={p}
            style={[s.preset, minutes === p && s.presetActive]}
            onPress={() => setMinutes(p)}
            activeOpacity={0.7}
          >
            <AppText style={[s.presetText, minutes === p && s.presetTextActive]}>
              {p < 60 ? `${p} min` : '1 hora'}
            </AppText>
          </TouchableOpacity>
        ))}
      </View>

      {/* Botão programar */}
      <TouchableOpacity
        style={[s.saveBtn, minutes === 0 && s.saveBtnDisabled]}
        onPress={handleSave}
        disabled={minutes === 0}
        activeOpacity={0.85}
      >
        <Ionicons name="flash" size={18} color="#fff" />
        <AppText style={s.saveBtnText}>Programar alarme</AppText>
      </TouchableOpacity>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: BG, paddingHorizontal: 16 },

  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingVertical: 16,
  },
  headerTitle: { fontSize: 18, fontFamily: fonts.bold, color: '#fff' },
  closeBtn:    { padding: 6 },

  display: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingVertical: 32, backgroundColor: CARD, borderRadius: 20,
    paddingHorizontal: 20, marginBottom: 20,
  },
  displayBtn:       { padding: 4 },
  displayBtnCircle: { width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(255,255,255,0.08)', alignItems: 'center', justifyContent: 'center' },
  displayCenter:    { alignItems: 'center' },
  displayTime:      { fontSize: 56, color: '#fff', letterSpacing: -2 },
  displaySub:       { fontSize: 14, color: '#94a3b8', marginTop: 4 },

  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 20 },
  preset: {
    flex: 1, minWidth: '28%',
    backgroundColor: CARD, borderRadius: 14,
    paddingVertical: 18, alignItems: 'center',
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.06)',
  },
  presetActive:     { backgroundColor: PRIMARY + '22', borderColor: PRIMARY },
  presetText:       { fontSize: 15, fontFamily: fonts.semibold, color: '#94a3b8' },
  presetTextActive: { color: PRIMARY, fontFamily: fonts.bold },

  saveBtn: {
    backgroundColor: PRIMARY, borderRadius: 16, paddingVertical: 18,
    alignItems: 'center', marginTop: 'auto', marginBottom: 16,
    flexDirection: 'row', justifyContent: 'center', gap: 8,
    shadowColor: PRIMARY, shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.4, shadowRadius: 12, elevation: 10,
  },
  saveBtnDisabled: { backgroundColor: '#1e2535', shadowOpacity: 0 },
  saveBtnText:     { color: '#fff', fontSize: 17, fontFamily: fonts.bold },
});
