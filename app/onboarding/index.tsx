import { useState, useRef, useEffect, useCallback } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, Dimensions,
  ScrollView, Platform, NativeModules, Animated, Image,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { StackNavigationProp } from '@react-navigation/stack';
import type { RootStackParamList } from '../../src/navigation/AppNavigator';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useOnboardingStore } from '../../src/store/onboardingStore';
import { useAlarmStore, MissionType } from '../../src/store/alarmStore';
import { scheduleAlarm } from '../../src/services/alarmService';
import AppText from '../../src/components/AppText';
import { fonts } from '../../src/theme';
import TimePicker from '../../src/components/TimePicker';
import { SOUNDS, playAlarmSound, stopAlarmSound, DEFAULT_SOUND_ID } from '../../src/services/soundService';
import { requestNotificationPermissions } from '../../src/services/alarmService';
import { trackAppSession, trackOnboarding } from '../../src/services/analyticsService';
import { useTranslation } from '../../src/i18n';

const { AlarmNativeModule } = NativeModules;
const { width } = Dimensions.get('window');

const BG      = '#000000';
const CARD    = '#1c1c1e';
const CARD2   = '#2c2c2e';
const PRIMARY = '#0a84ff';
const SUCCESS = '#30d158';
const TEXT    = '#ffffff';
const TEXT2   = 'rgba(235,235,245,0.8)';
const TEXT3   = 'rgba(235,235,245,0.3)';

const MASCOT_NORMAL      = require('../../assets/acordapro-assets-png/mascot-normal.png');
const MASCOT_CELEBRATING = require('../../assets/acordapro-assets-png/mascot-celebrating.png');
const MASCOT_WELCOME     = require('../../assets/acordapro-assets-png/mascot-welcome.png');

const MISSION_ICONS: Record<string, any> = {
  math:        require('../../assets/icones_recortados_png/03_calculadora.png'),
  memory:      require('../../assets/icones_recortados_png/14_flashcards.png'),
  squat:       require('../../assets/icones_recortados_png/06_galo_agachado.png'),
  pushup:      require('../../assets/icones_recortados_png/02_galo_flexao.png'),
  jumpingjack: require('../../assets/icones_recortados_png/07_galo_polichinelo.png'),
  objectHunt:  require('../../assets/icones_recortados_png/05_camera.png'),
  photo:       require('../../assets/icones_recortados_png/08_galo_self.png'),
  write:       require('../../assets/icones_recortados_png/01_tablet_letra_A.png'),
  shake:       require('../../assets/icones_recortados_png/10_celular.png'),
  none:        require('../../assets/icones_recortados_png/09_bloco_anotacoes.png'),
};

type Nav = StackNavigationProp<RootStackParamList>;

const GRID_GAP   = 12;
const GRID_H_PAD = 24;

// ─── FadeIn ───────────────────────────────────────────────────────────────────
function FadeIn({ children, style, delay = 0 }: { children: React.ReactNode; style?: any; delay?: number }) {
  const opacity    = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(16)).current;
  useEffect(() => {
    Animated.parallel([
      Animated.timing(opacity,    { toValue: 1, duration: 500, delay, useNativeDriver: true }),
      Animated.timing(translateY, { toValue: 0, duration: 500, delay, useNativeDriver: true }),
    ]).start();
  }, []);
  return (
    <Animated.View style={[style, { opacity, transform: [{ translateY }] }]}>
      {children}
    </Animated.View>
  );
}

// ─── ProgressBar ──────────────────────────────────────────────────────────────
function ProgressBar({ step, total }: { step: number; total: number }) {
  return (
    <View style={prog.row}>
      <View style={prog.track}>
        <View style={[prog.fill, { width: `${(step / total) * 100}%` }]} />
      </View>
      <AppText style={prog.label}>{step}/{total}</AppText>
    </View>
  );
}
const prog = StyleSheet.create({
  row:   { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 20 },
  track: { flex: 1, height: 3, backgroundColor: CARD2, borderRadius: 2, overflow: 'hidden' },
  fill:  { height: '100%', backgroundColor: PRIMARY, borderRadius: 2 },
  label: { fontSize: 13, fontFamily: fonts.regular, color: TEXT3 },
});

// ─── PrimaryButton ────────────────────────────────────────────────────────────
function PrimaryButton({ label, onPress, disabled }: { label: string; onPress: () => void; disabled?: boolean }) {
  return (
    <TouchableOpacity style={[btn.root, disabled && btn.disabled]} onPress={onPress} activeOpacity={0.85} disabled={disabled}>
      <AppText style={btn.text}>{label}</AppText>
    </TouchableOpacity>
  );
}
const btn = StyleSheet.create({
  root:     { backgroundColor: PRIMARY, borderRadius: 16, paddingVertical: 18, alignItems: 'center', minWidth: '100%', shadowColor: PRIMARY, shadowOffset: { width: 0, height: 6 }, shadowOpacity: 0.35, shadowRadius: 12, elevation: 10 },
  disabled: { opacity: 0.5 },
  text:     { fontSize: 17, fontFamily: fonts.bold, color: '#fff', letterSpacing: 0.1 },
});

// ─── SlideIntro1 ──────────────────────────────────────────────────────────────
function SlideIntro1({ onNext, slideH }: { onNext: () => void; slideH?: number }) {
  const { t } = useTranslation();
  return (
    <View style={[s.slide, slideH ? { height: slideH } : {}]}>
      <View style={s.introCenter}>
        <FadeIn delay={0}><Image source={MASCOT_NORMAL} style={s.introMascot} resizeMode="contain" /></FadeIn>
        <FadeIn delay={150}><Text style={s.bigTitle}>{t('onboarding.intro1')}</Text></FadeIn>
      </View>
      <FadeIn delay={300} style={s.btnWrap}><PrimaryButton label={t('common.start')} onPress={onNext} /></FadeIn>
    </View>
  );
}

// ─── SlideIntro2 ──────────────────────────────────────────────────────────────
function SlideIntro2({ onNext, slideH }: { onNext: () => void; slideH?: number }) {
  const { t } = useTranslation();
  return (
    <View style={[s.slide, slideH ? { height: slideH } : {}]}>
      <View style={s.introCenter}>
        <FadeIn delay={0}><Image source={MASCOT_CELEBRATING} style={s.introMascot} resizeMode="contain" /></FadeIn>
        <FadeIn delay={150}><Text style={s.bigTitle}>{t('onboarding.intro2')}</Text></FadeIn>
        <FadeIn delay={240}><Text style={s.bigSubtitle}>{t('onboarding.intro2Sub')}</Text></FadeIn>
      </View>
      <FadeIn delay={340} style={s.btnWrap}><PrimaryButton label={t('common.continue')} onPress={onNext} /></FadeIn>
    </View>
  );
}

// ─── SlideQuiz ────────────────────────────────────────────────────────────────
function SlideQuiz({ question, options, onNext, slideH }: {
  question: string;
  options: { id: string; label: string; icon: string }[];
  onNext: () => void;
  slideH?: number;
}) {
  const [selected, setSelected] = useState<string | null>(null);
  const opacity = useRef(new Animated.Value(1)).current;

  const pick = (id: string) => {
    if (selected) return;
    setSelected(id);
    setTimeout(() => {
      Animated.timing(opacity, { toValue: 0, duration: 220, useNativeDriver: true }).start(() => onNext());
    }, 380);
  };

  return (
    <Animated.View style={[s.slide, slideH ? { height: slideH } : {}, { opacity }]}>
      <View style={s.quizContent}>
        <FadeIn delay={40}><Text style={s.bigTitle}>{question}</Text></FadeIn>
        <FadeIn delay={140}>
          <View style={s.quizGrid}>
            {options.map((opt) => {
              const active = selected === opt.id;
              return (
                <TouchableOpacity key={opt.id} style={[s.quizCard, active && s.quizCardActive]} onPress={() => pick(opt.id)} activeOpacity={0.75}>
                  <View style={[s.quizIconWrap, active && s.quizIconWrapActive]}>
                    <Ionicons name={opt.icon as any} size={28} color={active ? '#fff' : TEXT2} />
                  </View>
                  <AppText style={[s.quizLabel, active && s.quizLabelActive]}>{opt.label}</AppText>
                  {active && <View style={s.quizCheck}><Ionicons name="checkmark" size={11} color="#fff" /></View>}
                </TouchableOpacity>
              );
            })}
          </View>
        </FadeIn>
      </View>
    </Animated.View>
  );
}

// ─── SlideWelcome ─────────────────────────────────────────────────────────────
function SlideWelcome({ onNext, slideH }: { onNext: () => void; slideH?: number }) {
  const { t } = useTranslation();
  return (
    <View style={[s.slide, slideH ? { height: slideH } : {}]}>
      <View style={s.introCenter}>
        <FadeIn delay={0}><Image source={MASCOT_WELCOME} style={s.introMascot} resizeMode="contain" /></FadeIn>
        <FadeIn delay={150}><Text style={s.bigTitle}>{t('onboarding.almostThere')}</Text></FadeIn>
        <FadeIn delay={240}><Text style={s.bigSubtitle}>{t('onboarding.almostSub')}</Text></FadeIn>
      </View>
      <FadeIn delay={340} style={s.btnWrap}><PrimaryButton label={t('common.start')} onPress={onNext} /></FadeIn>
    </View>
  );
}

// ─── SlideIosPermission ───────────────────────────────────────────────────────
function SlideIosPermission({ onNext, slideH }: { onNext: () => void; slideH?: number }) {
  const [granted, setGranted] = useState(false);
  const [loading, setLoading] = useState(false);
  const { t } = useTranslation();

  const handleGrant = async () => {
    setLoading(true);
    try { const ok = await requestNotificationPermissions(); setGranted(ok); } catch {}
    setLoading(false);
    setTimeout(onNext, 700);
  };

  const BULLETS = [
    { icon: 'alarm-outline',         text: t('onboarding.iosBullet1') },
    { icon: 'lock-open-outline',     text: t('onboarding.iosBullet2') },
    { icon: 'notifications-outline', text: t('onboarding.iosBullet3') },
  ];

  return (
    <View style={[s.slide, slideH ? { height: slideH } : {}]}>
      <View style={{ flex: 1, justifyContent: 'center', gap: 28 }}>
        <FadeIn delay={0}>
          <View style={[s.permIconCircle, granted && s.permIconCircleOk]}>
            <Ionicons name={granted ? 'checkmark-circle-outline' : 'alarm-outline'} size={60} color={granted ? SUCCESS : TEXT} />
          </View>
        </FadeIn>
        <FadeIn delay={100}><Text style={s.bigTitle}>{granted ? t('onboarding.allSet') : t('onboarding.activateAlarms')}</Text></FadeIn>
        <FadeIn delay={180}><Text style={s.bigSubtitle}>{granted ? t('onboarding.allSetSub') : t('onboarding.activateAlarmsSub')}</Text></FadeIn>
        {!granted && (
          <FadeIn delay={260}>
            <View style={s.bulletList}>
              {BULLETS.map((b, i) => (
                <View key={i} style={s.bulletRow}>
                  <View style={s.bulletIconWrap}><Ionicons name={b.icon as any} size={18} color={PRIMARY} /></View>
                  <AppText style={s.bulletText}>{b.text}</AppText>
                </View>
              ))}
            </View>
          </FadeIn>
        )}
        {granted && (
          <FadeIn>
            <View style={s.grantedBadge}>
              <Ionicons name="checkmark-circle" size={18} color={SUCCESS} />
              <AppText style={s.grantedText}>{t('onboarding.permGranted')}</AppText>
            </View>
          </FadeIn>
        )}
      </View>
      {!granted && (
        <View style={s.btnWrap}>
          <PrimaryButton label={loading ? t('onboarding.waiting') : t('onboarding.allowAlarms')} onPress={handleGrant} disabled={loading} />
        </View>
      )}
    </View>
  );
}

// ─── SlidePermission ──────────────────────────────────────────────────────────
function SlidePermission({ title, why, icon, permKey, onNext, slideH }: {
  title: string; why: string; icon: string; permKey: string; onNext: () => void; slideH?: number;
}) {
  const [granted, setGranted] = useState(false);

  const handleGrant = async () => {
    try {
      if (permKey === 'exactAlarm') await AlarmNativeModule?.requestExactAlarmPermission?.();
      if (permKey === 'battery')    await AlarmNativeModule?.requestIgnoreBatteryOptimizations?.();
      setGranted(true);
    } catch {}
    setTimeout(onNext, 500);
  };

  return (
    <View style={[s.slide, slideH ? { height: slideH } : {}]}>
      <View style={{ flex: 1, justifyContent: 'center', gap: 28 }}>
        <FadeIn delay={0}><View style={[s.permIconCircle, granted && s.permIconCircleOk]}><Ionicons name={icon as any} size={60} color={TEXT} /></View></FadeIn>
        <FadeIn delay={100}><Text style={s.bigTitle}>{title}</Text></FadeIn>
        <FadeIn delay={180}><Text style={s.bigSubtitle}>{why}</Text></FadeIn>
        {granted && (
          <FadeIn>
            <View style={s.grantedBadge}>
              <Ionicons name="checkmark-circle" size={18} color={SUCCESS} />
              <AppText style={s.grantedText}>Permissao concedida</AppText>
            </View>
          </FadeIn>
        )}
      </View>
      {!granted && <View style={s.btnWrap}><PrimaryButton label="Ativar agora" onPress={handleGrant} /></View>}
    </View>
  );
}

// ─── SlideHour ────────────────────────────────────────────────────────────────
function SlideHour({ hour, minute, onChange, onNext, slideH }: { hour: number; minute: number; onChange: (h: number, m: number) => void; onNext: () => void; slideH?: number }) {
  const { t } = useTranslation();
  return (
    <View style={[s.slide, slideH ? { height: slideH } : {}]}>
      <ProgressBar step={1} total={3} />
      <View style={{ flex: 1, justifyContent: 'center', gap: 28 }}>
        <FadeIn delay={0}>
          <Text style={s.wizardTitle}>{t('onboarding.setAlarmTime')}</Text>
          <Text style={s.wizardSub}>Arraste para ajustar a hora</Text>
        </FadeIn>
        <FadeIn delay={120}><TimePicker hour={hour} minute={minute} onChange={onChange} /></FadeIn>
      </View>
      <View style={s.btnWrap}><PrimaryButton label={t('common.next')} onPress={onNext} /></View>
    </View>
  );
}

// ─── SlideSound ───────────────────────────────────────────────────────────────
function SlideSound({ selected, onSelect, onNext, slideH }: { selected: string; onSelect: (s: string) => void; onNext: () => void; slideH?: number }) {
  const [previewing, setPreviewing] = useState<string | null>(null);
  const { t } = useTranslation();

  const handleSelect = async (id: string) => {
    if (previewing !== id) {
      await stopAlarmSound();
      await playAlarmSound(id, false);
      setPreviewing(id);
    }
    onSelect(id);
  };

  const handleNext = async () => {
    await stopAlarmSound();
    onNext();
  };

  return (
    <View style={[s.slide, slideH ? { height: slideH } : {}]}>
      <ProgressBar step={2} total={3} />
      <FadeIn delay={0}>
        <Text style={s.wizardTitle}>{t('onboarding.chooseSound')}</Text>
        <Text style={s.wizardSub}>Toque para ouvir uma previa</Text>
      </FadeIn>
      <ScrollView style={s.soundScroll} showsVerticalScrollIndicator={false} contentContainerStyle={s.soundList}>
        {SOUNDS.map((snd) => {
          const active = selected === snd.id;
          return (
            <TouchableOpacity key={snd.id} style={[s.soundRow, active && s.soundRowActive]} onPress={() => handleSelect(snd.id)} activeOpacity={0.7}>
              <View style={[s.soundRadio, active && s.soundRadioActive]}>
                {active && <View style={s.soundRadioDot} />}
              </View>
              <AppText style={[s.soundLabel, active && s.soundLabelActive]}>{snd.label}</AppText>
              {active && <Ionicons name="musical-note" size={16} color={PRIMARY} />}
            </TouchableOpacity>
          );
        })}
      </ScrollView>
      <View style={s.btnWrap}><PrimaryButton label="Seguinte" onPress={handleNext} /></View>
    </View>
  );
}

// ─── SlideMission ─────────────────────────────────────────────────────────────
const ONBOARDING_MISSIONS: { type: MissionType; label: string; sub: string }[] = [
  { type: 'math',   label: 'Matematica', sub: '5 calculos'        },
  { type: 'memory', label: 'Memoria',    sub: 'Encontre os pares' },
  { type: 'shake',  label: 'Agitar',     sub: 'Sacuda o celular'  },
  { type: 'write',  label: 'Digitacao',  sub: 'Digite a frase'    },
  { type: 'none',   label: 'Sem missao', sub: 'Um toque so'       },
];

const CARD_W = (width - GRID_H_PAD * 2 - GRID_GAP) / 2;

function SlideMission({ selected, onSelect, onFinish, slideH }: { selected: MissionType; onSelect: (m: MissionType) => void; onFinish: () => void; slideH?: number }) {
  const pick = (type: MissionType) => {
    onSelect(type);
    setTimeout(onFinish, 220);
  };

  return (
    <View style={[s.slide, slideH ? { height: slideH } : {}]}>
      <ProgressBar step={3} total={3} />
      <View style={s.missionBanner}>
        <View style={{ flex: 1, gap: 4 }}>
          <AppText style={s.missionBannerTitle}>Escolha sua missao{'\n'}de despertar!</AppText>
          <AppText style={s.missionBannerSub}>O que vai te tirar da cama?</AppText>
        </View>
        <Image source={MASCOT_WELCOME} style={s.missionBannerMascot} resizeMode="contain" />
      </View>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={s.missionGrid}>
        {ONBOARDING_MISSIONS.map((m, index) => {
          const isSel     = selected === m.type;
          const icon      = MISSION_ICONS[m.type];
          const isLast    = index === ONBOARDING_MISSIONS.length - 1;
          const isOdd     = ONBOARDING_MISSIONS.length % 2 !== 0;
          const fullWidth = isLast && isOdd;
          return (
            <TouchableOpacity key={m.type} style={[s.missionCard, isSel && s.missionCardActive, fullWidth && s.missionCardFull]} onPress={() => pick(m.type)} activeOpacity={0.75}>
              <View style={[s.missionIconWrap, isSel && s.missionIconWrapActive]}>
                {icon
                  ? <Image source={icon} style={s.missionIcon} resizeMode="contain" />
                  : <Ionicons name="ban-outline" size={36} color={isSel ? PRIMARY : TEXT3} />
                }
              </View>
              <AppText style={s.missionLabel}>{m.label}</AppText>
              <AppText style={s.missionSub}>{m.sub}</AppText>
              {isSel && <View style={s.missionCheck}><Ionicons name="checkmark" size={12} color="#fff" /></View>}
            </TouchableOpacity>
          );
        })}
      </ScrollView>
    </View>
  );
}

// ─── OnboardingScreen ─────────────────────────────────────────────────────────
export default function OnboardingScreen() {
  const navigation       = useNavigation<Nav>();
  const { setCompleted } = useOnboardingStore();
  const addAlarm         = useAlarmStore((s) => s.addAlarm);
  const { t }            = useTranslation();

  const [hour,    setHour]    = useState(7);
  const [minute,  setMinute]  = useState(0);
  const [sound,   setSound]   = useState(DEFAULT_SOUND_ID);
  const [mission, setMission] = useState<MissionType>('math');

  type SlideId = 'intro1' | 'intro2' | 'quiz1' | 'quiz2' | 'quiz3' | 'quiz4' | 'quiz5' | 'welcome' | 'perm1' | 'perm2' | 'perm_ios';

  const androidSlides: SlideId[] = ['intro1','intro2','quiz1','quiz2','quiz3','quiz4','quiz5','welcome','perm1','perm2'];
  const iosSlides:     SlideId[] = ['intro1','intro2','quiz1','quiz2','quiz3','quiz4','quiz5','welcome','perm_ios'];
  const SLIDE_IDS = Platform.OS === 'android' ? androidSlides : iosSlides;

  const [current, setCurrent] = useState(0);
  const scrollRef = useRef<ScrollView>(null);

  const goNext = useCallback(() => {
    if (current < SLIDE_IDS.length - 1) {
      const next = current + 1;
      scrollRef.current?.scrollTo({ x: width * next, animated: true });
      setCurrent(next);
    } else {
      const alarm = {
        id: Date.now().toString(),
        hour: 7, minute: 0,
        label: 'Acordar cedo',
        enabled: true,
        repeatDays: [],
        mission: 'math' as MissionType,
        missionDifficulty: 'medium' as const,
        snoozeEnabled: false,
        snoozeMinutes: 5,
        sound: DEFAULT_SOUND_ID,
        vibrate: true,
      };
      addAlarm(alarm);
      scheduleAlarm(alarm).catch(() => {});
      trackOnboarding('completed', true).catch(() => {});
      setCompleted();
      navigation.replace('MainTabs');
    }
  }, [current, SLIDE_IDS.length]);

  const renderSlide = (id: SlideId) => {
    const h = slideH > 0 ? slideH : undefined;
    switch (id) {
      case 'intro1': return <SlideIntro1 key={id} onNext={goNext} slideH={h} />;
      case 'intro2': return <SlideIntro2 key={id} onNext={goNext} slideH={h} />;
      case 'quiz1': return (
        <SlideQuiz key={id} slideH={h} question="Qual e o seu maior desafio para acordar?" options={[
          { id: 'a', label: 'Apago o alarme sem perceber', icon: 'hand-left-outline' },
          { id: 'b', label: 'Fico no celular na cama', icon: 'phone-portrait-outline' },
          { id: 'c', label: 'Me sinto cansado mesmo dormindo', icon: 'bed-outline' },
          { id: 'd', label: 'Nao consigo dormir cedo', icon: 'moon-outline' },
        ]} onNext={goNext} />
      );
      case 'quiz2': return (
        <SlideQuiz key={id} slideH={h} question="O que te motiva a acordar cedo?" options={[
          { id: 'a', label: 'Trabalho ou faculdade', icon: 'briefcase-outline' },
          { id: 'b', label: 'Academia ou esporte', icon: 'barbell-outline' },
          { id: 'c', label: 'Mais tempo para mim', icon: 'sunny-outline' },
          { id: 'd', label: 'Produtividade e foco', icon: 'rocket-outline' },
        ]} onNext={goNext} />
      );
      case 'quiz3': return (
        <SlideQuiz key={id} slideH={h} question="Como voce prefere ser acordado?" options={[
          { id: 'a', label: 'Som alto e vibracao forte', icon: 'volume-high-outline' },
          { id: 'b', label: 'Missao para me tirar da cama', icon: 'checkmark-circle-outline' },
          { id: 'c', label: 'Gradual e suave', icon: 'water-outline' },
          { id: 'd', label: 'Do jeito mais brutal possivel', icon: 'skull-outline' },
        ]} onNext={goNext} />
      );
      case 'quiz4': return (
        <SlideQuiz key={id} slideH={h} question="Quantas vezes voce aperta soneca por dia?" options={[
          { id: 'a', label: 'Nenhuma, acordo na primeira', icon: 'trophy-outline' },
          { id: 'b', label: '1 a 2 vezes', icon: 'finger-print-outline' },
          { id: 'c', label: '3 a 5 vezes', icon: 'repeat-outline' },
          { id: 'd', label: 'Perco a conta', icon: 'infinite-outline' },
        ]} onNext={goNext} />
      );
      case 'quiz5': return (
        <SlideQuiz key={id} slideH={h} question="Como voce se sente ao acordar?" options={[
          { id: 'a', label: 'Animado e pronto para o dia', icon: 'flash-outline' },
          { id: 'b', label: 'Precisando de cafe urgente', icon: 'cafe-outline' },
          { id: 'c', label: 'Com raiva do mundo', icon: 'thunderstorm-outline' },
          { id: 'd', label: 'Qual e o meu nome?', icon: 'help-circle-outline' },
        ]} onNext={goNext} />
      );
      case 'welcome':  return <SlideWelcome key={id} slideH={h} onNext={() => { trackAppSession().catch(() => {}); goNext(); }} />;
      case 'perm_ios': return <SlideIosPermission key={id} slideH={h} onNext={goNext} />;
      case 'perm1':    return <SlidePermission key={id} slideH={h} title={t('onboarding.permAlarm')} why={t('onboarding.permAlarmWhy')} icon="alarm-outline" permKey="exactAlarm" onNext={goNext} />;
      case 'perm2':    return <SlidePermission key={id} slideH={h} title={t('onboarding.permBattery')} why={t('onboarding.permBatteryWhy')} icon="battery-charging-outline" permKey="battery" onNext={goNext} />;
      default:         return null;
    }
  };

  const [slideH, setSlideH] = useState(0);

  return (
    <SafeAreaView style={s.container} edges={['top', 'bottom']}>
      <View style={s.dots}>
        {SLIDE_IDS.map((_, i) => (
          <View key={i} style={[s.dot, i === current && s.dotActive, i < current && s.dotDone]} />
        ))}
      </View>
      <View style={{ flex: 1 }} onLayout={(e) => setSlideH(e.nativeEvent.layout.height)}>
        {slideH > 0 && (
          <ScrollView
            ref={scrollRef}
            horizontal
            pagingEnabled
            scrollEnabled={false}
            showsHorizontalScrollIndicator={false}
            style={{ flex: 1 }}
            contentContainerStyle={{ height: slideH }}
          >
            {SLIDE_IDS.map(renderSlide)}
          </ScrollView>
        )}
      </View>
    </SafeAreaView>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────
const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: BG },

  dots:      { flexDirection: 'row', justifyContent: 'center', gap: 6, paddingVertical: 12 },
  dot:       { width: 6,  height: 6,  borderRadius: 3, backgroundColor: CARD2 },
  dotActive: { width: 24, height: 6,  borderRadius: 3, backgroundColor: PRIMARY },
  dotDone:   { width: 6,  height: 6,  borderRadius: 3, backgroundColor: PRIMARY + '55' },

  slide:       { width, paddingHorizontal: GRID_H_PAD, paddingBottom: 16 },
  introCenter: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 24 },
  introMascot: { width: width * 0.72, height: width * 0.80 },
  btnWrap:     { marginTop: 0, paddingHorizontal: 0 },

  bigTitle:    { fontSize: 28, fontFamily: fonts.bold, fontWeight: '900', color: TEXT, textAlign: 'center', lineHeight: 36, letterSpacing: -0.3 },
  bigSubtitle: { fontSize: 15, fontFamily: fonts.regular, color: TEXT2, textAlign: 'center', lineHeight: 22 },
  wizardTitle: { fontSize: 24, fontFamily: fonts.bold, fontWeight: '800', color: TEXT, marginBottom: 4 },
  wizardSub:   { fontSize: 14, fontFamily: fonts.regular, color: TEXT3, marginBottom: 8 },

  quizContent: { flex: 1, justifyContent: 'center', gap: 32 },
  quizGrid:    { flexDirection: 'row', flexWrap: 'wrap', gap: GRID_GAP },

  quizCard: {
    width: CARD_W,
    backgroundColor: CARD,
    borderRadius: 18,
    padding: 16,
    alignItems: 'center',
    gap: 10,
    borderWidth: 1.5,
    borderColor: 'transparent',
    position: 'relative',
  },
  quizCardActive:     { borderColor: PRIMARY, backgroundColor: PRIMARY + '18' },
  quizIconWrap:       { width: 56, height: 56, borderRadius: 16, backgroundColor: CARD2, alignItems: 'center', justifyContent: 'center' },
  quizIconWrapActive: { backgroundColor: PRIMARY },
  quizLabel:          { fontSize: 13, fontFamily: fonts.semibold ?? fonts.bold, color: TEXT2, textAlign: 'center' },
  quizLabelActive:    { color: TEXT },
  quizCheck:          { position: 'absolute', top: 8, right: 8, width: 20, height: 20, borderRadius: 10, backgroundColor: PRIMARY, alignItems: 'center', justifyContent: 'center' },

  permIconCircle:    { width: 100, height: 100, borderRadius: 50, backgroundColor: CARD2, alignItems: 'center', justifyContent: 'center', alignSelf: 'center' },
  permIconCircleOk:  { backgroundColor: SUCCESS + '22' },

  bulletList:    { gap: 12 },
  bulletRow:     { flexDirection: 'row', alignItems: 'center', gap: 12 },
  bulletIconWrap:{ width: 36, height: 36, borderRadius: 10, backgroundColor: PRIMARY + '22', alignItems: 'center', justifyContent: 'center' },
  bulletText:    { fontSize: 14, fontFamily: fonts.regular, color: TEXT2, flex: 1 },

  grantedBadge: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: SUCCESS + '22', borderRadius: 12, padding: 12, alignSelf: 'center' },
  grantedText:  { fontSize: 14, fontFamily: fonts.semibold ?? fonts.bold, color: SUCCESS },

  soundScroll: { flex: 1, marginVertical: 12 },
  soundList:   { gap: 8 },
  soundRow:         { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: CARD, borderRadius: 12, padding: 14, borderWidth: 1.5, borderColor: 'transparent' },
  soundRowActive:   { borderColor: PRIMARY, backgroundColor: PRIMARY + '18' },
  soundRadio:       { width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: '#475569', alignItems: 'center', justifyContent: 'center' },
  soundRadioActive: { borderColor: PRIMARY },
  soundRadioDot:    { width: 9, height: 9, borderRadius: 5, backgroundColor: PRIMARY },
  soundLabel:       { flex: 1, fontSize: 14, fontFamily: fonts.regular, color: TEXT2 },
  soundLabelActive: { color: TEXT },

  missionBanner:       { flexDirection: 'row', alignItems: 'center', backgroundColor: CARD, borderRadius: 16, padding: 16, marginBottom: 16 },
  missionBannerTitle:  { fontSize: 17, fontFamily: fonts.bold, color: TEXT, lineHeight: 24 },
  missionBannerSub:    { fontSize: 13, fontFamily: fonts.regular, color: TEXT2 },
  missionBannerMascot: { width: 72, height: 72 },

  missionGrid:         { flexDirection: 'row', flexWrap: 'wrap', gap: GRID_GAP, paddingBottom: 16 },
  missionCard:         { width: CARD_W, backgroundColor: CARD, borderRadius: 18, padding: 14, alignItems: 'center', gap: 8, borderWidth: 1.5, borderColor: 'transparent', position: 'relative' },
  missionCardActive:   { borderColor: PRIMARY, backgroundColor: PRIMARY + '18' },
  missionCardFull:     { width: '100%' },
  missionIconWrap:     { width: 64, height: 64, borderRadius: 18, backgroundColor: CARD2, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  missionIconWrapActive: { backgroundColor: PRIMARY + '33' },
  missionIcon:         { width: 48, height: 48 },
  missionLabel:        { fontSize: 14, fontFamily: fonts.bold, color: TEXT, textAlign: 'center' },
  missionSub:          { fontSize: 11, fontFamily: fonts.regular, color: TEXT3, textAlign: 'center' },
  missionCheck:        { position: 'absolute', top: 8, right: 8, width: 22, height: 22, borderRadius: 11, backgroundColor: PRIMARY, alignItems: 'center', justifyContent: 'center' },
});
