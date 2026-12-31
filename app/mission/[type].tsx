import { useEffect, useRef, useState } from 'react';
import {
  View, StyleSheet, Animated, NativeModules,
  Platform, Image, TouchableOpacity,
} from 'react-native';
import AppText from '../../src/components/AppText';
import { useNavigation, useRoute } from '@react-navigation/native';
import type { StackNavigationProp } from '@react-navigation/stack';
import type { RouteProp } from '@react-navigation/native';
import type { RootStackParamList } from '../../src/navigation/AppNavigator';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useKeepAwake } from 'expo-keep-awake';
import MathMission from '../../src/missions/MathMission';
import MemoryMission from '../../src/missions/MemoryMission';
import PhotoMission from '../../src/missions/PhotoMission';
import SquatMission from '../../src/missions/SquatMission';
import ShakeMission from '../../src/missions/ShakeMission';
import WriteMission from '../../src/missions/WriteMission';
import ObjectHuntMission from '../../src/missions/ObjectHuntMission';
import PushUpMission from '../../src/missions/PushUpMission';
import JumpingJackMission from '../../src/missions/JumpingJackMission';
import AbMission from '../../src/missions/AbMission';
import FlappyNoseMission from '../../src/missions/FlappyNoseMission';
import BibleVerseMission from '../../src/missions/BibleVerseMission';
import AnagramMission from '../../src/missions/AnagramMission';
import ColorSequenceMission from '../../src/missions/ColorSequenceMission';
import { stopAlarmSound } from '../../src/services/soundService';
import { useMissionStore } from '../../src/store/missionStore';
import { trackEvent, trackMission } from '../../src/services/analyticsService';
import { hasAccess } from '../../src/services/trialService';
import { useTranslation } from '../../src/i18n';
import { fonts } from '../../src/theme';

const { AlarmNativeModule } = NativeModules;
const MASCOT_CELEBRATING = require('../../assets/acordapro-assets-png/mascot-celebrating.png');

type Nav   = StackNavigationProp<RootStackParamList, 'Mission'>;
type Route = RouteProp<RootStackParamList, 'Mission'>;

// ─── Tela de conclusão ────────────────────────────────────────────────────────
function CompletionScreen({ onDismiss }: { onDismiss: () => void }) {
  const scale   = useRef(new Animated.Value(0)).current;
  const opacity = useRef(new Animated.Value(0)).current;
  const mascotY = useRef(new Animated.Value(30)).current;
  const { t } = useTranslation();

  useEffect(() => {
    Animated.parallel([
      Animated.spring(scale,   { toValue: 1, useNativeDriver: true, tension: 60, friction: 7 }),
      Animated.timing(opacity, { toValue: 1, duration: 300, useNativeDriver: true }),
      Animated.spring(mascotY, { toValue: 0, useNativeDriver: true, tension: 50, friction: 8 }),
    ]).start();
    const timer = setTimeout(onDismiss, 3500);
    return () => clearTimeout(timer);
  }, []);

  return (
    <Animated.View style={[cs.container, { opacity }]}>
      <View style={cs.content}>
        <Animated.Image
          source={MASCOT_CELEBRATING}
          style={[cs.mascot, { transform: [{ translateY: mascotY }] }]}
          resizeMode="contain"
        />
        <Animated.View style={[cs.checkCircle, { transform: [{ scale }] }]}>
          <Ionicons name="checkmark" size={48} color="#fff" />
        </Animated.View>
        <AppText style={cs.title}>{t('missions.completed')}</AppText>
        <AppText style={cs.sub}>Você acordou e venceu mais um desafio!</AppText>
        <View style={cs.rewardsRow}>
          <View style={cs.rewardBadge}>
            <Ionicons name="star" size={16} color="#f59e0b" />
            <AppText style={cs.rewardText}>+100 XP</AppText>
          </View>
          <View style={cs.rewardBadge}>
            <Ionicons name="flame" size={16} color="#f59e0b" />
            <AppText style={cs.rewardText}>+1 dia na sequência</AppText>
          </View>
        </View>
      </View>
      <TouchableOpacity style={cs.continueBtn} onPress={onDismiss} activeOpacity={0.85}>
        <AppText style={cs.continueBtnText}>Continuar</AppText>
      </TouchableOpacity>
    </Animated.View>
  );
}

// ─── Tela principal da missão ─────────────────────────────────────────────────
export default function MissionScreen() {
  useKeepAwake();
  const navigation = useNavigation<Nav>();
  const route      = useRoute<Route>();
  const { type, alarmId } = route.params;

  const [completed, setCompleted] = useState(false);
  const completeMission = useMissionStore((s) => s.completeMission);
  const { t } = useTranslation();

  // Para o som e encerra o alarme nativo SOMENTE após conclusão da missão
  const stopAndDismiss = async () => {
    // Para o som do alarme (iOS nativo ou expo-av)
    await stopAlarmSound().catch(() => {});

    // Para o serviço nativo Android se existir
    if (Platform.OS === 'android') {
      try { AlarmNativeModule?.stopAlarm(alarmId); } catch (_) {}
    }

    if (navigation.canGoBack()) navigation.goBack();
    else navigation.replace('MainTabs');
  };

  const handleComplete = async () => {
    try {
      completeMission(alarmId);
      trackMission(type, true);
      trackEvent('alarm_dismissed_mission_complete', { type, alarmId });
    } catch (_) {}

    setCompleted(true);
    // O som é parado em stopAndDismiss, chamado pelo CompletionScreen após 3,5s
  };

  if (completed) {
    return (
      <CompletionScreen
        onDismiss={stopAndDismiss}
      />
    );
  }

  const missionProps = { onComplete: handleComplete };

  const renderMission = () => {
    switch (type) {
      case 'math':          return <MathMission          {...missionProps} />;
      case 'memory':        return <MemoryMission        {...missionProps} />;
      case 'photo':         return <PhotoMission         {...missionProps} />;
      case 'squat':         return <SquatMission         {...missionProps} />;
      case 'shake':         return <ShakeMission         {...missionProps} />;
      case 'write':         return <WriteMission         {...missionProps} />;
      case 'objectHunt':    return <ObjectHuntMission    {...missionProps} />;
      case 'pushup':        return <PushUpMission        {...missionProps} />;
      case 'jumpingjack':   return <JumpingJackMission   {...missionProps} />;
      case 'ab':            return <AbMission            {...missionProps} />;
      case 'flappyNose':    return <FlappyNoseMission    {...missionProps} />;
      case 'bible':         return <BibleVerseMission    {...missionProps} />;
      case 'anagram':       return <AnagramMission       {...missionProps} />;
      case 'colorsequence': return <ColorSequenceMission {...missionProps} />;
      default:              return null;
    }
  };

  return (
    <View style={s.container}>
      <SafeAreaView style={s.inner} edges={['top', 'bottom']}>
        {renderMission()}
      </SafeAreaView>
    </View>
  );
}

// ─── Estilos ──────────────────────────────────────────────────────────────────
const BG = '#0d1117';

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: BG },
  inner:     { flex: 1 },
});

const cs = StyleSheet.create({
  container: {
    flex: 1, backgroundColor: BG,
    alignItems: 'center', justifyContent: 'space-between',
    padding: 32, paddingBottom: 48,
  },
  content: {
    flex: 1,
    alignItems: 'center', justifyContent: 'center',
    width: '100%',
  },
  mascot: { width: 180, height: 180, marginBottom: 24 },
  checkCircle: {
    width: 96, height: 96, borderRadius: 48,
    backgroundColor: '#16a34a',
    alignItems: 'center', justifyContent: 'center',
    marginBottom: 24,
  },
  title: { fontSize: 28, fontFamily: fonts.bold, color: '#fff', textAlign: 'center' },
  sub:   { fontSize: 15, fontFamily: fonts.regular, color: '#94a3b8', textAlign: 'center', marginTop: 8 },
  rewardsRow:  { flexDirection: 'row', gap: 12, marginTop: 24 },
  rewardBadge: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    backgroundColor: 'rgba(245,158,11,0.15)',
    borderRadius: 20, paddingHorizontal: 14, paddingVertical: 8,
  },
  rewardText: { fontSize: 14, fontFamily: fonts.semibold, color: '#f59e0b' },
  continueBtn: {
    width: '100%', paddingVertical: 18, borderRadius: 16,
    backgroundColor: '#2563eb', alignItems: 'center',
  },
  continueBtnText: { color: '#fff', fontSize: 18, fontFamily: fonts.bold },
});
