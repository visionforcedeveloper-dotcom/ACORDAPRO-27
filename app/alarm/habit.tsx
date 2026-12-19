/**
 * HabitAlarmScreen — Alarme de Hábito
 * 3 passos: 1) Escolha o hábito  2) Hora + dias  3) Missão
 * Passo 4: Tela de sucesso animada
 */
import { useState, useRef, useEffect } from 'react';
import { View, StyleSheet, TouchableOpacity, ScrollView, TextInput, Animated } from 'react-native';
import AppText from '../../src/components/AppText';
import { useNavigation } from '@react-navigation/native';
import type { StackNavigationProp } from '@react-navigation/stack';
import type { RootStackParamList } from '../../src/navigation/AppNavigator';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAlarmStore, MissionType } from '../../src/store/alarmStore';
import { scheduleAlarm, formatTime } from '../../src/services/alarmService';
import { colors, spacing, radius, useColors } from '../../src/theme';
import TimePicker from '../../src/components/TimePicker';
import { DEFAULT_SOUND_ID } from '../../src/services/soundService';
import { hasAccess } from '../../src/services/trialService';

type Nav = StackNavigationProp<RootStackParamList>;

const HABITS = [
  { label: 'Acordar cedo' },
  { label: 'Tomar medicação' },
  { label: 'Alongamento de 5 minutos' },
  { label: 'Beber água' },
  { label: 'Fazer orações' },
  { label: 'Meditação de 1 minuto' },
];

const MISSIONS: {
  type: MissionType;
  label: string;
  icon: React.ComponentProps<typeof Ionicons>['name'];
  color: string;
  best?: boolean;
}[] = [
  { type: 'photo',        label: 'Foto do item',               icon: 'camera-outline',     color: '#0a84ff', best: true },
  { type: 'math',         label: 'Problemas Matemáticos',      icon: 'calculator-outline', color: '#0a84ff' },
  { type: 'memory',       label: 'Encontre as peças coloridas',icon: 'grid-outline',       color: '#0a84ff' },
  { type: 'write',        label: 'Digitando',                  icon: 'keypad-outline',     color: '#0a84ff' },
  { type: 'squat',        label: 'Agachamento',                icon: 'walk-outline',       color: '#0a84ff' },
  { type: 'pushup',       label: 'Flexões',                    icon: 'barbell-outline',    color: '#0a84ff' },
  { type: 'jumpingjack',  label: 'Polichinelo',                icon: 'fitness-outline',    color: '#0a84ff' },
  { type: 'none',         label: 'Desativado',                 icon: 'close',              color: '#555' },
];

const DAY_LABELS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

// ─── Tela de sucesso ──────────────────────────────────────────────────────────
function SuccessScreen({ hour, minute, label, onDone }: {
  hour: number; minute: number; label: string; onDone: () => void;
}) {
  const scale   = useRef(new Animated.Value(0)).current;
  const opacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.spring(scale,   { toValue: 1, useNativeDriver: true, damping: 12, stiffness: 180 }),
      Animated.timing(opacity, { toValue: 1, useNativeDriver: true, duration: 300 }),
    ]).start();
    // Fecha automaticamente após 2.5s
    const t = setTimeout(onDone, 2500);
    return () => clearTimeout(t);
  }, []);

  return (
    <Animated.View style={[s.successWrap, { opacity }]}>
      <Animated.View style={[s.successCircle, { transform: [{ scale }] }]}>
        <Ionicons name="checkmark" size={52} color="#fff" />
      </Animated.View>
      <AppText style={s.successTitle}>Alarme criado!</AppText>
      <AppText style={s.successSub}>{label}</AppText>
      <AppText style={s.successTime}>{formatTime(hour, minute)}</AppText>
      <TouchableOpacity style={s.successBtn} onPress={onDone}>
        <AppText style={s.successBtnText}>Concluir</AppText>
      </TouchableOpacity>
    </Animated.View>
  );
}

// ─── Tela principal ───────────────────────────────────────────────────────────
export default function HabitAlarmScreen() {
  const navigation = useNavigation<Nav>();
  const addAlarm   = useAlarmStore((state) => state.addAlarm);

  const [step, setStep]          = useState(0); // 0,1,2 = wizard | 3 = sucesso
  const [habitLabel, setHabit]   = useState('');
  const [customLabel, setCustom] = useState('');
  const [hour, setHour]          = useState(7);
  const [minute, setMinute]      = useState(0);
  const [repeatDays, setDays]    = useState<number[]>([1, 2, 3, 4, 5]);
  const [mission, setMission]    = useState<MissionType>('none');

  const toggleDay = (d: number) =>
    setDays((prev) => prev.includes(d) ? prev.filter((x) => x !== d) : [...prev, d]);

  const handleSave = async () => {
    const access = await hasAccess();
    if (!access) { navigation.navigate('Paywall'); return; }
    const label = habitLabel || customLabel || 'Hábito';
    const alarm = {
      id: Date.now().toString(),
      hour,
      minute,
      label,
      enabled: true,
      repeatDays: repeatDays as any,
      mission,
      missionDifficulty: 'medium' as const,
      snoozeEnabled: false,
      snoozeMinutes: 5,
      sound: DEFAULT_SOUND_ID,
      vibrate: true,
    };
    // Salva no store IMEDIATAMENTE → mostra sucesso
    addAlarm(alarm);
    setStep(3);
    // Agenda em background sem bloquear a UI
    scheduleAlarm(alarm).catch(() => {});
  };

  // Tela de sucesso
  if (step === 3) {
    return (
      <SafeAreaView style={s.container}>
        <SuccessScreen
          hour={hour}
          minute={minute}
          label={habitLabel || customLabel || 'Hábito'}
          onDone={() => navigation.goBack()}
        />
      </SafeAreaView>
    );
  }

  const progress = (step + 1) / 3;

  return (
    <SafeAreaView style={s.container}>
      {/* Header com progresso */}
      <View style={s.header}>
        <TouchableOpacity
          onPress={() => step > 0 ? setStep(step - 1) : navigation.goBack()}
          style={s.backBtn}
        >
          <Ionicons name={step > 0 ? 'chevron-back' : 'close'} size={24} color={colors.textPrimary} />
        </TouchableOpacity>
        <View style={s.progressTrack}>
          <View style={[s.progressFill, { width: `${progress * 100}%` }]} />
        </View>
        <AppText style={s.progressLabel}>{step + 1}/3</AppText>
        {step === 0 && (
          <TouchableOpacity onPress={() => setStep(1)} style={s.skipBtn}>
            <AppText style={s.skipText}>Ignorar</AppText>
          </TouchableOpacity>
        )}
      </View>

      {/* ── Passo 0: Escolha o hábito ── */}
      {step === 0 && (
        <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>
          <AppText style={s.title}>Que hábito você quer criar?</AppText>
          <View style={s.habitList}>
            {HABITS.map((h) => (
              <TouchableOpacity
                key={h.label}
                style={[s.habitRow, habitLabel === h.label && s.habitRowActive]}
                onPress={() => { setHabit(h.label); setStep(1); }}
                activeOpacity={0.75}
              >
                <Ionicons name="checkmark-circle-outline" size={22} color={colors.primary} style={{ marginRight: 4 }} />
                <AppText style={s.habitLabel}>{h.label}</AppText>
              </TouchableOpacity>
            ))}
            <TouchableOpacity
              style={[s.habitRow, s.habitRowCustom]}
              onPress={() => setStep(1)}
              activeOpacity={0.75}
            >
              <View style={s.customIconWrap}>
                <Ionicons name="add" size={18} color={colors.primary} />
              </View>
              <TextInput
                style={s.customInput}
                placeholder="Criar o meu próprio"
                placeholderTextColor={colors.primary}
                value={customLabel}
                onChangeText={setCustom}
                onSubmitEditing={() => setStep(1)}
              />
            </TouchableOpacity>
          </View>
        </ScrollView>
      )}

      {/* ── Passo 1: Hora e dias ── */}
      {step === 1 && (
        <View style={s.content}>
          <AppText style={s.title}>Quando você quer praticar esse hábito?</AppText>
          <View style={{ flex: 1, justifyContent: 'center', gap: spacing.lg }}>
            <TimePicker
              hour={hour} minute={minute}
              onChange={(h, m) => { setHour(h); setMinute(m); }}
            />
            <View style={s.daysRow}>
              {DAY_LABELS.map((d, i) => (
                <TouchableOpacity
                  key={i}
                  style={[s.dayBtn, repeatDays.includes(i) && s.dayBtnActive]}
                  onPress={() => toggleDay(i)}
                >
                  <AppText style={[s.dayLabel, repeatDays.includes(i) && s.dayLabelActive]}>{d}</AppText>
                </TouchableOpacity>
              ))}
            </View>
          </View>
          <TouchableOpacity style={s.nextBtn} onPress={() => setStep(2)}>
            <AppText style={s.nextBtnText}>Seguinte</AppText>
          </TouchableOpacity>
        </View>
      )}

      {/* ── Passo 2: Missão ── */}
      {step === 2 && (
        <View style={s.content}>
          <AppText style={s.title}>Escolha uma missão para o seu alarme de hábito</AppText>
          <View style={s.missionList}>
            {MISSIONS.map((m) => (
              <TouchableOpacity
                key={m.type}
                style={[s.missionRow, mission === m.type && s.missionRowActive]}
                onPress={() => setMission(m.type)}
                activeOpacity={0.75}
              >
                <View style={[s.missionIcon, { backgroundColor: m.color + '22' }]}>
                  <Ionicons name={m.icon} size={20} color={m.color} />
                </View>
                <AppText style={s.missionLabel}>{m.label}</AppText>
                {m.best && (
                  <View style={s.bestBadge}>
                    <AppText style={s.bestText}>BEST</AppText>
                  </View>
                )}
              </TouchableOpacity>
            ))}
          </View>
          <TouchableOpacity style={s.nextBtn} onPress={handleSave}>
            <AppText style={s.nextBtnText}>Seguinte</AppText>
          </TouchableOpacity>
        </View>
      )}
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0a0a0a' },

  // Header
  header: {
    flexDirection: 'row', alignItems: 'center',
    paddingHorizontal: spacing.md, paddingVertical: spacing.sm, gap: 10,
  },
  backBtn: { padding: 4 },
  skipBtn: { marginLeft: 'auto' },
  skipText: { color: colors.textMuted, fontSize: 14 },
  progressTrack: {
    flex: 1, height: 3, backgroundColor: '#222', borderRadius: 2, overflow: 'hidden',
  },
  progressFill: { height: '100%', backgroundColor: colors.primary, borderRadius: 2 },
  progressLabel: { fontSize: 13, color: colors.textMuted },

  // Content
  content: { flex: 1, paddingHorizontal: spacing.md, paddingTop: spacing.md, paddingBottom: spacing.lg },
  title: {
    fontSize: 22, fontWeight: '800', color: '#fff', lineHeight: 30,
    marginBottom: spacing.lg,
  },

  // Hábitos
  habitList: { gap: 10 },
  habitRow: {
    flexDirection: 'row', alignItems: 'center', gap: 14,
    backgroundColor: '#1a1a1a', borderRadius: 14,
    padding: 16, borderWidth: 1, borderColor: '#222',
  },
  habitRowActive: { borderColor: colors.primary },
  habitEmoji: { fontSize: 22 },
  habitLabel: { fontSize: 15, color: '#fff', fontWeight: '500' },
  habitRowCustom: { borderColor: '#1a3a1a' },
  customIconWrap: {
    width: 36, height: 36, borderRadius: 10,
    backgroundColor: colors.primary + '22',
    alignItems: 'center', justifyContent: 'center',
  },
  customInput: { flex: 1, color: colors.primary, fontSize: 15 },

  // Dias
  daysRow: { flexDirection: 'row', gap: 6, justifyContent: 'center' },
  dayBtn: {
    width: 40, height: 40, borderRadius: 20,
    backgroundColor: '#1a1a1a', alignItems: 'center', justifyContent: 'center',
  },
  dayBtnActive: { backgroundColor: colors.primaryDim, borderWidth: 1, borderColor: colors.primary },
  dayLabel: { fontSize: 11, color: colors.textMuted, fontWeight: '600' },
  dayLabelActive: { color: colors.primary, fontWeight: '800' },

  // Missões
  missionList: { gap: 10, flex: 1 },
  missionRow: {
    flexDirection: 'row', alignItems: 'center', gap: 14,
    backgroundColor: '#1a1a1a', borderRadius: 14,
    padding: 16, borderWidth: 1, borderColor: '#222',
  },
  missionRowActive: { borderColor: colors.primary },
  missionIcon: {
    width: 40, height: 40, borderRadius: 10,
    alignItems: 'center', justifyContent: 'center',
  },
  missionLabel: { flex: 1, fontSize: 15, color: '#fff', fontWeight: '500' },
  bestBadge: {
    backgroundColor: '#6d4c00', borderRadius: 6,
    paddingHorizontal: 8, paddingVertical: 3,
  },
  bestText: { color: '#ffa000', fontSize: 11, fontWeight: '800' },

  // Botão seguinte
  nextBtn: {
    backgroundColor: colors.primary, borderRadius: radius.md,
    paddingVertical: 18, alignItems: 'center', marginTop: spacing.md,
  },
  nextBtnText: { color: '#fff', fontSize: 17, fontWeight: '700' },

  // Sucesso
  successWrap: {
    flex: 1, alignItems: 'center', justifyContent: 'center',
    paddingHorizontal: spacing.xl, gap: spacing.md,
  },
  successCircle: {
    width: 100, height: 100, borderRadius: 50,
    backgroundColor: '#30d158',
    alignItems: 'center', justifyContent: 'center',
    marginBottom: spacing.md,
    shadowColor: '#30d158',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.5,
    shadowRadius: 20,
    elevation: 12,
  },
  successTitle: { fontSize: 26, fontWeight: '800', color: '#fff' },
  successSub: { fontSize: 16, color: colors.textMuted },
  successTime: { fontSize: 52, fontWeight: '200', color: '#fff', letterSpacing: -2 },
  successBtn: {
    marginTop: spacing.lg,
    backgroundColor: '#30d158', borderRadius: radius.md,
    paddingVertical: 16, paddingHorizontal: 40,
  },
  successBtnText: { color: '#fff', fontSize: 17, fontWeight: '700' },
});
