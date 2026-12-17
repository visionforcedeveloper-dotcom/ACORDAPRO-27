import { useEffect, useState, useRef } from 'react';
import {
  View, TouchableOpacity, StyleSheet,
  Vibration, NativeModules, Platform, Animated, Image,
} from 'react-native';
import AppText from '../../src/components/AppText';
import { useNavigation, useRoute } from '@react-navigation/native';
import type { StackNavigationProp } from '@react-navigation/stack';
import type { RouteProp } from '@react-navigation/native';
import type { RootStackParamList } from '../../src/navigation/AppNavigator';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAlarmStore } from '../../src/store/alarmStore';
import { formatTime, scheduleAlarmAt } from '../../src/services/alarmService';
import { playAlarmSound, stopAlarmSound } from '../../src/services/soundService';
import { fonts } from '../../src/theme';
import { Ionicons } from '@expo/vector-icons';

const MASCOT_RINGING = require('../../assets/acordapro-assets-png/mascot-ringing.png');
const { AlarmNativeModule } = NativeModules;

type Nav   = StackNavigationProp<RootStackParamList, 'Ringing'>;
type Route = RouteProp<RootStackParamList, 'Ringing'>;

const BG      = '#0d1117';
const CARD    = '#161b27';
const PRIMARY = '#2563eb';

function getMissionLabel(mission?: string): string {
  const map: Record<string, string> = {
    math: 'Matemática', memory: 'Memória', shake: 'Agitar',
    squat: 'Agachamento', photo: 'Selfie', write: 'Escrita',
    pushup: 'Flexões', jumpingjack: 'Polichinelo', objectHunt: 'Caça ao Objeto',
    bible: 'Versículo', anagram: 'Anagrama', colorsequence: 'Cores', ab: 'Abdominal',
  };
  return map[mission ?? ''] ?? (mission ?? '');
}

export default function RingingScreen() {
  const navigation = useNavigation<Nav>();
  const route      = useRoute<Route>();
  const { id }     = route.params;
  const alarm      = useAlarmStore((s) => s.alarms.find((a) => a.id === id));
  const [time, setTime] = useState(new Date());

  const pulse = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1.05, duration: 800, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 1,    duration: 800, useNativeDriver: true }),
      ])
    ).start();
  }, []);

  useEffect(() => {
    const interval = setInterval(() => setTime(new Date()), 1000);
    if (alarm?.vibrate) Vibration.vibrate([500, 500, 500, 500], true);

    if (Platform.OS === 'ios') {
      const soundId = (alarm as any)?.sound ?? 'alarm_clock';
      const { AcordaProAlarmModule: mod } = NativeModules;
      if (mod?.playAlarmSound) mod.playAlarmSound(soundId, true).catch(() => {});
      else playAlarmSound(soundId, true).catch(() => {});
    }

    return () => { clearInterval(interval); Vibration.cancel(); };
  }, []);

  const safeBack = () => {
    if (navigation.canGoBack()) navigation.goBack();
    else navigation.replace('MainTabs');
  };

  const dismiss = () => {
    const mission = alarm?.mission ?? 'none';
    Vibration.cancel();
    if (mission !== 'none') {
      navigation.replace('Mission', { type: mission, alarmId: id });
    } else {
      if (Platform.OS === 'android') { try { AlarmNativeModule?.stopAlarm(id); } catch (_) {} }
      else stopAlarmSound().catch(() => {});
      safeBack();
    }
  };

  const snooze = async () => {
    if (Platform.OS === 'android') {
      try { AlarmNativeModule?.snoozeAlarm(id, alarm?.snoozeMinutes ?? 5); } catch (_) {}
    } else await stopAlarmSound().catch(() => {});
    Vibration.cancel();
    if (alarm) {
      const snoozeMs = (alarm.snoozeMinutes ?? 5) * 60 * 1000;
      await scheduleAlarmAt(alarm, new Date(Date.now() + snoozeMs));
    }
    safeBack();
  };

  const timeStr    = formatTime(time.getHours(), time.getMinutes());
  const hasMission = alarm?.mission && alarm.mission !== 'none';

  return (
    <View style={s.container}>
      <SafeAreaView style={s.inner} edges={['top', 'bottom']}>

        {/* Horário */}
        <View style={s.clockSection}>
          <AppText style={s.time}>{timeStr}</AppText>
          <AppText style={s.subtitle}>ACORDA, CAMPEÃO! 💪</AppText>
        </View>

        {/* Mascote */}
        <Animated.View style={[s.mascotWrap, { transform: [{ scale: pulse }] }]}>
          <Image source={MASCOT_RINGING} style={s.mascot} resizeMode="contain" />
        </Animated.View>

        {/* Card missão */}
        {hasMission && (
          <View style={s.missionCard}>
            <View style={s.missionIconWrap}>
              <Ionicons name="fitness-outline" size={22} color={PRIMARY} />
            </View>
            <View style={{ flex: 1 }}>
              <AppText style={s.missionTitle}>Missão: {getMissionLabel(alarm?.mission)}</AppText>
              <AppText style={s.missionDesc}>Complete para desligar o alarme</AppText>
            </View>
          </View>
        )}

        {/* Botões */}
        <View style={s.actions}>
          {alarm?.snoozeEnabled && (
            <TouchableOpacity style={s.snoozeBtn} onPress={snooze} activeOpacity={0.75}>
              <AppText style={s.snoozeBtnText}>Soneca · {alarm.snoozeMinutes} min</AppText>
            </TouchableOpacity>
          )}
          <TouchableOpacity style={s.dismissBtn} onPress={dismiss} activeOpacity={0.85}>
            <Ionicons name="chevron-forward" size={22} color="#fff" />
            <AppText style={s.dismissBtnText}>
              {hasMission ? 'Iniciar Missão' : 'Deslize para desligar'}
            </AppText>
          </TouchableOpacity>
        </View>

      </SafeAreaView>
    </View>
  );
}

const s = StyleSheet.create({
  container:   { flex: 1, backgroundColor: BG },
  inner:       { flex: 1, paddingHorizontal: 24, justifyContent: 'space-between', paddingVertical: 16 },

  clockSection: { alignItems: 'center', paddingTop: 20 },
  time:         { fontSize: 88, fontFamily: fonts.extrabold ?? fonts.bold, color: '#fff', letterSpacing: -4, lineHeight: 94 },
  subtitle:     { fontSize: 18, fontFamily: fonts.bold, color: '#94a3b8', letterSpacing: 0.5, marginTop: 8 },

  mascotWrap: { alignItems: 'center', flex: 1, justifyContent: 'center' },
  mascot:     { width: 220, height: 220 },

  missionCard:    { backgroundColor: CARD, borderRadius: 16, padding: 16, flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 16 },
  missionIconWrap:{ width: 44, height: 44, borderRadius: 12, backgroundColor: PRIMARY + '22', alignItems: 'center', justifyContent: 'center' },
  missionTitle:   { fontSize: 15, fontFamily: fonts.bold, color: '#fff' },
  missionDesc:    { fontSize: 12, fontFamily: fonts.regular, color: '#94a3b8', marginTop: 2 },

  actions:         { gap: 10 },
  snoozeBtn:       { paddingVertical: 16, borderRadius: 16, borderWidth: 1, borderColor: 'rgba(255,255,255,0.15)', alignItems: 'center', backgroundColor: 'rgba(255,255,255,0.05)' },
  snoozeBtnText:   { color: 'rgba(255,255,255,0.8)', fontSize: 15, fontFamily: fonts.semibold },
  dismissBtn:      { paddingVertical: 20, borderRadius: 16, backgroundColor: PRIMARY, alignItems: 'center', flexDirection: 'row', justifyContent: 'center', gap: 8, shadowColor: PRIMARY, shadowOffset: { width: 0, height: 6 }, shadowOpacity: 0.5, shadowRadius: 16, elevation: 10 },
  dismissBtnText:  { color: '#fff', fontSize: 18, fontFamily: fonts.bold },
});
