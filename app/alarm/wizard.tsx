import { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { StackNavigationProp } from '@react-navigation/stack';
import type { RootStackParamList } from '../../src/navigation/AppNavigator';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import AppText from '../../src/components/AppText';
import { useAlarmStore, MissionType } from '../../src/store/alarmStore';
import { useOnboardingStore } from '../../src/store/onboardingStore';
import { scheduleAlarm } from '../../src/services/alarmService';
import { SOUNDS, playAlarmSound, stopAlarmSound, DEFAULT_SOUND_ID } from '../../src/services/soundService';
import TimePicker from '../../src/components/TimePicker';
import { hasAccess } from '../../src/services/trialService';

// ─── Passo 1: Hora ───────────────────────────────────────────────────────────
function StepTime({ hour, minute, onChange, onNext }: {
  hour: number; minute: number;
  onChange: (h: number, m: number) => void;
  onNext: () => void;
}) {
  return (
    <View style={styles.stepContainer}>
      <AppText style={styles.stepTitle}>Defina a hora do alarme</AppText>
      <View style={{ flex: 1, justifyContent: 'center' }}>
        <TimePicker hour={hour} minute={minute} onChange={onChange} />
      </View>
      <TouchableOpacity style={styles.primaryBtn} onPress={onNext}>
        <AppText style={styles.primaryBtnText}>Próximo</AppText>
      </TouchableOpacity>
    </View>
  );
}

// ─── Passo 2: Som ────────────────────────────────────────────────────────────
function StepSound({ selected, onSelect, onNext }: {
  selected: string; onSelect: (s: string) => void; onNext: () => void;
}) {
  const [previewing, setPreviewing] = useState<string | null>(null);

  const handlePreview = async (id: string) => {
    if (previewing === id) {
      await stopAlarmSound();
      setPreviewing(null);
    } else {
      await playAlarmSound(id, false);
      setPreviewing(id);
    }
  };

  const handleSelect = async (id: string) => {
    await stopAlarmSound();
    setPreviewing(null);
    onSelect(id);
  };

  const handleNext = async () => {
    await stopAlarmSound();
    setPreviewing(null);
    onNext();
  };

  return (
    <View style={styles.stepContainer}>
      <AppText style={styles.stepTitle}>Escolha o som do seu alarme</AppText>
      <ScrollView style={{ flex: 1 }} showsVerticalScrollIndicator={false}>
        <View style={styles.soundList}>
          {SOUNDS.map((s) => (
            <TouchableOpacity
              key={s.id}
              style={[styles.soundRow, selected === s.id && styles.soundRowActive]}
              onPress={() => { handlePreview(s.id); handleSelect(s.id); }}
              activeOpacity={0.7}
            >
              <View style={[styles.radio, selected === s.id && styles.radioActive]}>
                {selected === s.id && <View style={styles.radioDot} />}
              </View>
              <AppText style={[styles.soundName, selected === s.id && styles.soundNameActive]}>
                {s.label}
              </AppText>
            </TouchableOpacity>
          ))}
        </View>
      </ScrollView>
      <TouchableOpacity style={styles.primaryBtn} onPress={handleNext}>
        <AppText style={styles.primaryBtnText}>Seguinte</AppText>
      </TouchableOpacity>
    </View>
  );
}

// ─── Passo 3: Missão ─────────────────────────────────────────────────────────
type MissionOption = {
  type: MissionType;
  label: string;
  desc: string;
  icon: React.ComponentProps<typeof Ionicons>['name'];
  tag: string;
};

const MISSIONS: MissionOption[] = [
  { type: 'math',   label: 'Matemática',  desc: 'Resolva cálculos para desligar o alarme',   icon: 'stats-chart-outline',    tag: 'RACIOCÍNIO'   },
  { type: 'memory', label: 'Memória',     desc: 'Encontre pares coloridos em sequência',      icon: 'albums-outline',         tag: 'CONCENTRAÇÃO' },
  { type: 'squat',  label: 'Agitar',      desc: 'Sacuda o celular para sair da inércia',      icon: 'phone-portrait-outline', tag: 'FÍSICO'       },
  { type: 'photo',  label: 'Escrita',     desc: 'Escreva uma frase motivacional do dia',      icon: 'pencil-outline',         tag: 'FOCO'         },
  { type: 'none',   label: 'Sem missão',  desc: 'Desligar com um único toque',                icon: 'ban-outline',            tag: 'DESATIVADO'   },
];

function StepMission({ selected, onSelect, onFinish }: {
  selected: MissionType; onSelect: (m: MissionType) => void; onFinish: () => void;
}) {
  const ACCENT = '#0a84ff';

  const pick = (m: MissionOption) => {
    onSelect(m.type);
    setTimeout(onFinish, 180);
  };

  return (
    <View style={styles.stepContainer}>
      <AppText style={styles.stepTitle}>Escolha uma missão de despertar</AppText>
      <AppText style={styles.stepSubtitle}>A missão impede que você desligue o alarme no piloto automático</AppText>
      <ScrollView style={{ flex: 1 }} showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingBottom: 16 }}>
        {MISSIONS.map((m) => {
          const isSelected = selected === m.type;
          return (
            <TouchableOpacity
              key={m.type}
              style={[styles.missionCard, isSelected && styles.missionCardSelected]}
              onPress={() => pick(m)}
              activeOpacity={0.75}
            >
              <Ionicons name={m.icon} size={22} color={isSelected ? ACCENT : '#888'} />
              <View style={{ flex: 1 }}>
                <View style={styles.missionCardTop}>
                  <AppText style={styles.missionCardTitle}>{m.label}</AppText>
                  <View style={[styles.missionTag, isSelected && styles.missionTagSelected]}>
                    <AppText style={[styles.missionTagText, isSelected && styles.missionTagTextSelected]}>{m.tag}</AppText>
                  </View>
                </View>
                <AppText style={styles.missionCardDesc}>{m.desc}</AppText>
              </View>
              {isSelected && (
                <View style={styles.missionCheck}>
                  <Ionicons name="checkmark" size={13} color="#fff" />
                </View>
              )}
            </TouchableOpacity>
          );
        })}
      </ScrollView>
    </View>
  );
}

type Nav = StackNavigationProp<RootStackParamList>;

// ─── Wizard principal ────────────────────────────────────────────────────────
export default function WizardScreen() {
  const navigation = useNavigation<Nav>();
  const addAlarm   = useAlarmStore((s) => s.addAlarm);
  const { setWizardAlarmCreated } = useOnboardingStore();

  const [step,   setStep]   = useState(0);
  const [hour,   setHour]   = useState(7);
  const [minute, setMinute] = useState(0);
  const [sound,  setSound]  = useState(DEFAULT_SOUND_ID);
  const [mission, setMission] = useState<MissionType>('math');

  const TOTAL = 3;

  const saveAndFinish = async () => {
    const access = await hasAccess();
    if (!access) { navigation.navigate('Paywall'); return; }
    const alarm = {
      id: Date.now().toString(),
      hour, minute,
      label: 'Acordar cedo',
      enabled: true,
      repeatDays: [],
      mission,
      missionDifficulty: 'medium' as const,
      snoozeEnabled: false,
      snoozeMinutes: 5,
      sound,
      vibrate: true,
    };
    addAlarm(alarm);
    await scheduleAlarm(alarm);
    await setWizardAlarmCreated();
    navigation.replace('MainTabs');
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: '#000' }}>
      {/* Progress bar */}
      <View style={styles.progressRow}>
        <View style={styles.progressTrack}>
          <View style={[styles.progressFill, { width: `${((step + 1) / TOTAL) * 100}%` }]} />
        </View>
        <AppText style={styles.progressLabel}>{step + 1}/{TOTAL}</AppText>
      </View>

      {step === 0 && (
        <StepTime
          hour={hour} minute={minute}
          onChange={(h, m) => { setHour(h); setMinute(m); }}
          onNext={() => setStep(1)}
        />
      )}
      {step === 1 && (
        <StepSound selected={sound} onSelect={setSound} onNext={() => setStep(2)} />
      )}
      {step === 2 && (
        <StepMission selected={mission} onSelect={setMission} onFinish={saveAndFinish} />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  progressRow: {
    flexDirection: 'row', alignItems: 'center',
    paddingHorizontal: 20, paddingVertical: 12, gap: 10,
  },
  progressTrack: {
    flex: 1, height: 3, backgroundColor: '#333', borderRadius: 2, overflow: 'hidden',
  },
  progressFill: { height: '100%', backgroundColor: '#fff', borderRadius: 2 },
  progressLabel: { fontSize: 13, color: '#666' },

  stepContainer: { flex: 1, paddingHorizontal: 20, paddingBottom: 24, gap: 16 },
  stepTitle:     { fontSize: 22, fontWeight: '800', color: '#fff', textAlign: 'center', marginTop: 8 },
  stepSubtitle:  { fontSize: 13, color: '#555', textAlign: 'center', marginTop: -8, marginBottom: 16, lineHeight: 18 },

  primaryBtn: {
    backgroundColor: '#0a84ff', borderRadius: 14, paddingVertical: 18, alignItems: 'center', marginTop: 8,
  },
  primaryBtnText: { color: '#fff', fontSize: 17, fontWeight: '700' },

  soundList:     { backgroundColor: '#111', borderRadius: 12, overflow: 'hidden' },
  soundRow: {
    flexDirection: 'row', alignItems: 'center',
    paddingHorizontal: 16, paddingVertical: 14, gap: 12,
    borderBottomWidth: 0.5, borderBottomColor: '#222',
  },
  soundRowActive:    { backgroundColor: '#1a0a0d' },
  radio:             { width: 20, height: 20, borderRadius: 10, borderWidth: 1.5, borderColor: '#555', alignItems: 'center', justifyContent: 'center' },
  radioActive:       { borderColor: '#0a84ff' },
  radioDot:          { width: 10, height: 10, borderRadius: 5, backgroundColor: '#0a84ff' },
  soundName:         { color: '#fff', fontSize: 15 },
  soundNameActive:   { color: '#0a84ff', fontWeight: '600' },

  missionCard: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: '#0d0d0d', borderRadius: 12,
    paddingVertical: 13, paddingHorizontal: 14, gap: 14,
    borderWidth: 1, borderColor: '#1a1a1a',
  },
  missionCardSelected:  { backgroundColor: '#05050f', borderColor: '#0a84ff' },
  missionCardTop:       { flexDirection: 'row', alignItems: 'center', gap: 7, marginBottom: 2 },
  missionCardTitle:     { fontSize: 14, color: '#fff', fontWeight: '700' },
  missionCardDesc:      { fontSize: 11, color: '#444', lineHeight: 15 },
  missionTag:           { backgroundColor: '#0a84ff15', borderRadius: 4, paddingHorizontal: 5, paddingVertical: 2 },
  missionTagSelected:   { backgroundColor: '#0a84ff25' },
  missionTagText:       { fontSize: 8, color: '#0a84ff', fontWeight: '800', letterSpacing: 0.6 },
  missionTagTextSelected: { color: '#0a84ff' },
  missionCheck: {
    width: 24, height: 24, borderRadius: 12,
    backgroundColor: '#0a84ff', alignItems: 'center', justifyContent: 'center',
  },
});
