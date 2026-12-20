import React, { useEffect, useRef, useCallback, useState } from 'react';
import { Animated, TouchableOpacity, View, StyleSheet, NativeModules, Platform, AppState, DeviceEventEmitter, Linking } from 'react-native';
import { NavigationContainer, NavigationContainerRef, useNavigation } from '@react-navigation/native';
import { createStackNavigator } from '@react-navigation/stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Ionicons } from '@expo/vector-icons';
import * as Notifications from 'expo-notifications';

import { useOnboardingStore } from '../store/onboardingStore';
import { setupNotificationListener } from '../services/alarmService';
import { hasIosNativeAlarm, consumeIosPendingAlarmId, playIosAlarmSound } from '../services/iosAlarmService';
import { useAlarmStore } from '../store/alarmStore';
import { shouldShowPaywall, isUserPro } from '../services/trialService';
import { colors } from '../theme';
import { trackEvent, trackAppOpen } from '../services/analyticsService';
import { checkForUpdate, UpdateInfo } from '../services/updateService';
import ForceUpdateModal from '../components/ForceUpdateModal';
import { useTranslation } from '../i18n';

// ─── Screens ─────────────────────────────────────────────────────────────────
import OnboardingScreen from '../../app/onboarding/index';
import AlarmsScreen from '../../app/(tabs)/index';
import AlarmsListScreen from '../../app/(tabs)/alarms';
import MissionsScreen from '../../app/(tabs)/missions';
import MorningScreen from '../../app/(tabs)/morning';
import ReportScreen from '../../app/(tabs)/report';
import SettingsScreen from '../../app/(tabs)/settings';
import AchievementsScreen from '../../app/(tabs)/achievements';
import ProfileScreen from '../../app/(tabs)/profile';
import CreateAlarmScreen from '../../app/alarm/create';
import QuickAlarmScreen from '../../app/alarm/quick';
import HabitAlarmScreen from '../../app/alarm/habit';
import WizardScreen from '../../app/alarm/wizard';import EditAlarmScreen from '../../app/alarm/edit/[id]';
import MissionScreen from '../../app/mission/[type]';
import RingingScreen from '../../app/ringing/[id]';
import PaywallScreen from '../../app/paywall';
import PrivacyScreen from '../../app/legal/privacy';
import TermsScreen from '../../app/legal/terms';
import SleepScreen from '../../app/(tabs)/sleep';
// ─── Types ────────────────────────────────────────────────────────────────────
export type RootStackParamList = {
  Onboarding: undefined;
  MainTabs: undefined;
  Paywall: undefined;
  CreateAlarm: undefined;
  CreateQuickAlarm: undefined;
  CreateHabitAlarm: undefined;
  Wizard: undefined;
  EditAlarm: { id: string };
  Mission: { type: string; alarmId?: string };
  Ringing: { id: string };
  Privacy: undefined;
  Terms: undefined;
  Settings: undefined;
};

export type TabParamList = {
  Inicio: undefined;
  Alarmes: undefined;
  Missoes: undefined;
  Conquistas: undefined;
  Perfil: undefined;
};

const Stack = createStackNavigator<RootStackParamList>();
const Tab = createBottomTabNavigator<TabParamList>();

// ─── Tab button com animação ──────────────────────────────────────────────────
function TabButton({ children, onPress, style, tabName }: any) {
  const scale   = useRef(new Animated.Value(1)).current;
  const opacity = useRef(new Animated.Value(1)).current;
  const navigation = useNavigation<any>();

  // Pulsa 3x quando o evento alarm_tab_pulse é emitido e este é o botão de Alarmes
  useEffect(() => {
    if (tabName !== 'Alarmes') return;
    const sub = DeviceEventEmitter.addListener('alarm_tab_pulse', () => {
      // Delay de 500ms para o usuário voltar à tela antes de ver o pulso
      setTimeout(() => {
        Animated.sequence([
          Animated.timing(scale, { toValue: 1.35, duration: 120, useNativeDriver: true }),
          Animated.timing(scale, { toValue: 1,    duration: 120, useNativeDriver: true }),
          Animated.timing(scale, { toValue: 1.35, duration: 120, useNativeDriver: true }),
          Animated.timing(scale, { toValue: 1,    duration: 120, useNativeDriver: true }),
          Animated.timing(scale, { toValue: 1.35, duration: 120, useNativeDriver: true }),
          Animated.timing(scale, { toValue: 1,    duration: 120, useNativeDriver: true }),
        ]).start();
      }, 500);
    });
    return () => sub.remove();
  }, [tabName]);

  const handlePress = () => {
    Animated.sequence([
      Animated.parallel([
        Animated.timing(scale,   { toValue: 0.88, duration: 80,  useNativeDriver: true }),
        Animated.timing(opacity, { toValue: 0.7,  duration: 80,  useNativeDriver: true }),
      ]),
      Animated.parallel([
        Animated.spring(scale,   { toValue: 1, useNativeDriver: true, speed: 60, bounciness: 6 }),
        Animated.timing(opacity, { toValue: 1, duration: 150, useNativeDriver: true }),
      ]),
    ]).start();

    if (tabName === 'Conquistas') {
      // Sempre abre o paywall ao clicar em Conquistas
      navigation.navigate('Paywall');
      return;
    }

    onPress?.();
  };

  return (
    <TouchableOpacity
      activeOpacity={1}
      onPress={handlePress}
      style={[style, { flex: 1, alignItems: 'center', justifyContent: 'center' }]}
    >
      <Animated.View style={{ transform: [{ scale }], opacity, alignItems: 'center' }}>
        {children}
      </Animated.View>
    </TouchableOpacity>
  );
}

type IoniconName = React.ComponentProps<typeof Ionicons>['name'];

// ─── Bottom Tabs ──────────────────────────────────────────────────────────────
function MainTabs() {
  const { t } = useTranslation();

  const TABS_LOCALIZED: { name: keyof TabParamList; label: string; icon: IoniconName; iconActive: IoniconName }[] = [
    { name: 'Inicio',     label: 'Início',     icon: 'home-outline',    iconActive: 'home'    },
    { name: 'Alarmes',    label: 'Alarmes',    icon: 'alarm-outline',   iconActive: 'alarm'   },
    { name: 'Missoes',    label: 'Missões',    icon: 'trophy-outline',  iconActive: 'trophy'  },
    { name: 'Conquistas', label: 'Conquistas', icon: 'medal-outline',   iconActive: 'medal'   },
    { name: 'Perfil',     label: 'Perfil',     icon: 'person-outline',  iconActive: 'person'  },
  ];

  return (
    <Tab.Navigator
      screenOptions={{
        headerShown: false,
        tabBarStyle: tabStyles.tabBar,
        tabBarActiveTintColor: '#2563eb',
        tabBarInactiveTintColor: '#475569',
        tabBarLabelStyle: tabStyles.label,
        tabBarHideOnKeyboard: true,
        tabBarButton: (props) => <TabButton {...props} />,
      }}
    >
      {TABS_LOCALIZED.map((tab) => (
        <Tab.Screen
          key={tab.name}
          name={tab.name}
          component={
            tab.name === 'Inicio'     ? AlarmsScreen       :
            tab.name === 'Alarmes'    ? AlarmsListScreen   :
            tab.name === 'Missoes'    ? MissionsScreen     :
            tab.name === 'Conquistas' ? AchievementsScreen  :
            ProfileScreen
          }
          options={{
            title: tab.label,
            tabBarIcon: ({ focused, color }) => (
              <Ionicons name={focused ? tab.iconActive : tab.icon} size={24} color={color} />
            ),
            tabBarButton: (props) => <TabButton {...props} tabName={tab.name} />,
          }}
        />
      ))}
    </Tab.Navigator>
  );
}

const tabStyles = StyleSheet.create({
  tabBar: {
    backgroundColor: '#161b27',
    borderTopWidth: 0,
    height: 62,
    paddingBottom: 10,
    paddingTop: 8,
    borderRadius: 22,
    marginHorizontal: 20,
    marginBottom: 36,
    position: 'absolute',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.5,
    shadowRadius: 16,
    elevation: 20,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.06)',
  },
  label: { fontSize: 9, fontWeight: '500', marginTop: 2 },
});

// ─── Opções compartilhadas para modais ───────────────────────────────────────
// cardOverlayEnabled: false elimina o fundo cinza no Android ao rolar
const MODAL_OPTS = {
  presentation: 'modal' as const,
  gestureEnabled: true,
  cardOverlayEnabled: false,
  cardStyle: { backgroundColor: '#000' },
  cardStyleInterpolator: ({ current, layouts }: any) => ({
    cardStyle: {
      opacity: current.progress,
      transform: [{
        translateY: current.progress.interpolate({
          inputRange: [0, 1],
          outputRange: [layouts.screen.height, 0],
        }),
      }],
    },
  }),
};

// ─── Root Stack ───────────────────────────────────────────────────────────────
export default function AppNavigator() {
  const { completed, isLoading } = useOnboardingStore();
  const { alarms } = useAlarmStore();
  const navigationRef = useRef<NavigationContainerRef<RootStackParamList>>(null);

  // ── Verificação de atualização obrigatória ────────────────────────────────
  const [updateInfo, setUpdateInfo] = useState<UpdateInfo | null>(null);

  useEffect(() => {
    checkForUpdate().then(info => {
      if (info.required) setUpdateInfo(info);
    });
  }, []);

  // ── Paywall automático após 72h ───────────────────────────────────────────
  // Exibe o Paywall 2s após o app abrir, toda vez que abrir, enquanto o
  // trial expirou e o usuário não assinou.
  const checkAndShowPaywall = useCallback(async () => {
    if (!completed) return;
    try {
      const pro = await isUserPro();

      // Se assinatura expirou/cancelou → emite evento para bloquear missões imediatamente
      if (!pro) {
        DeviceEventEmitter.emit('pro_status_changed');
      }

      const show = await shouldShowPaywall();
      if (show) {
        // Evita navegar para Paywall se já estiver nela
        const currentRoute = navigationRef.current?.getCurrentRoute();
        if (currentRoute?.name === 'Paywall') return;
        navigationRef.current?.navigate('Paywall');
      }

      // Registra abertura — trackAppOpen funciona para todos os usuários
      trackAppOpen(pro).catch(() => {});
    } catch {}
  }, [completed]);

  // Na montagem inicial
  useEffect(() => {
    checkAndShowPaywall();
  }, [checkAndShowPaywall]);

  // Toda vez que o app volta ao foreground
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state: string) => {
      if (state === 'active') checkAndShowPaywall();
    });
    return () => sub.remove();
  }, [checkAndShowPaywall]);

  /**
   * Navega para RingingScreen se houver um alarmId pendente no SharedPreferences
   * (gravado pelo AlarmActivity quando o usuário clicou "Iniciar Missão").
   * Esta abordagem é muito mais confiável do que DeviceEventEmitter porque
   * não depende do timing de inicialização do React Native.
   */
  const checkPendingAlarm = useCallback(async () => {
    if (Platform.OS !== 'android') return;
    try {
      const { AlarmNativeModule } = NativeModules;
      if (!AlarmNativeModule?.getPendingAlarmId) return;
      const alarmId: string | null = await AlarmNativeModule.getPendingAlarmId();
      if (alarmId && navigationRef.current) {
        // Limpa ANTES de navegar para evitar loop
        await AlarmNativeModule.clearPendingAlarmId();
        // Pequeno delay para garantir que o NavigationContainer está montado
        setTimeout(() => {
          navigationRef.current?.navigate('Ringing', { id: alarmId });
        }, 200);
      }
    } catch (_) {}
  }, []);

  // Checa na montagem (app aberto pelo alarme com processo morto)
  useEffect(() => {
    const timer = setTimeout(checkPendingAlarm, 400);
    return () => clearTimeout(timer);
  }, [checkPendingAlarm]);

  // Checa quando o app volta ao foreground (app estava em background)
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state: string) => {
      if (state === 'active') checkPendingAlarm();
    });
    return () => sub.remove();
  }, [checkPendingAlarm]);

  // iOS — detecta alarme pendente e navega para RingingScreen ou Mission
  useEffect(() => {
    if (Platform.OS === 'android') return;

    const { AcordaProAlarmModule: mod } = NativeModules;

    // Navega para Ringing ou direto para Mission dependendo da action
    const navigateForAlarm = (alarmId: string, action: string | null, delayMs = 300) => {
      setTimeout(() => {
        if (!navigationRef.current) return;
        console.log('[AlarmService] navigateForAlarm — id:', alarmId, 'action:', action);

        // O alarmId pode ser um rescue (ex: "1234_rescue") — extrai o ID base
        // para buscar a missão correta no store
        const baseAlarmId = alarmId.split('_rescue')[0];
        const alarm = useAlarmStore.getState().alarms.find(
          (a) => a.id === baseAlarmId || a.id === alarmId
        );
        const mission = alarm?.mission ?? 'none';

        // Fallback: lê a missão dos UserDefaults se não encontrou no store
        // (pode acontecer se o store ainda não carregou)
        const { AcordaProAlarmModule: nativeMod } = NativeModules;
        const getMissionFromNative = (): string => {
          try {
            // Tenta ler via UserDefaults através do módulo (síncrono não disponível via RCT)
            // Usa o valor do store ou 'none' como fallback seguro
            return mission;
          } catch { return 'none'; }
        };

        const resolvedMission = getMissionFromNative();

        if ((action === 'stopped' || action === 'alerting') && resolvedMission !== 'none') {
          navigationRef.current.navigate('Mission', { type: resolvedMission, alarmId: baseAlarmId });
        } else if (action === 'mission') {
          // missionIntent executou — vai direto para Mission
          // Se missão for 'none' ou não encontrada, vai para Ringing em vez de math
          if (resolvedMission !== 'none') {
            navigationRef.current.navigate('Mission', { type: resolvedMission, alarmId: baseAlarmId });
          } else {
            navigationRef.current.navigate('Ringing', { id: baseAlarmId });
          }
        } else {
          navigationRef.current.navigate('Ringing', { id: baseAlarmId });
        }
      }, delayMs);
    };

    // Lê alarmId + action dos UserDefaults, limpa, navega
    const checkAndNavigate = async (delayMs = 0) => {
      if (!hasIosNativeAlarm || !mod?.getPendingAlarmId) return;
      try {
        const alarmId: string | null = await mod.getPendingAlarmId();
        if (!alarmId) return;
        const action: string | null = await mod.getPendingAction?.().catch(() => null) ?? null;
        await mod.clearPendingAlarmId().catch(() => {});

        // Extrai o ID base (remove sufixo _rescue)
        const baseAlarmId = alarmId.split('_rescue')[0];

        // Tenta ler a missão do store primeiro; se não achar, lê do nativo (UserDefaults)
        const alarmFromStore = useAlarmStore.getState().alarms.find(
          (a) => a.id === baseAlarmId || a.id === alarmId
        );
        let mission = alarmFromStore?.mission ?? 'none';

        // Fallback: lê do UserDefaults via módulo nativo
        if ((mission === 'none' || !alarmFromStore) && mod?.getMissionForAlarm) {
          const nativeMission = await mod.getMissionForAlarm(baseAlarmId).catch(() => null);
          if (nativeMission && nativeMission !== 'none') mission = nativeMission;
        }

        navigateForAlarm(alarmId, action, delayMs);
      } catch (_) {}
    };

    // ── 1. Cold launch — app abriu pelo stopIntent ──
    checkAndNavigate(0);

    // ── 2. Cold launch via expo-notifications (fallback) ──
    Notifications.getLastNotificationResponseAsync().then((response) => {
      if (!response) return;
      const alarmId = response.notification.request.content.data?.alarmId as string;
      if (alarmId) navigateForAlarm(alarmId, null, 0);
    });

    // ── 3. Foreground: notificação chega com app aberto ──
    const subForeground = Notifications.addNotificationReceivedListener((notification) => {
      const alarmId = notification.request.content.data?.alarmId as string;
      if (alarmId) navigateForAlarm(alarmId, null, 300);
    });

    // ── 4. Background/fechado: usuário toca na notificação ──
    const subResponse = Notifications.addNotificationResponseReceivedListener((response) => {
      const alarmId = response.notification.request.content.data?.alarmId as string;
      if (alarmId) navigateForAlarm(alarmId, null, 400);
    });

    // ── 5. App volta ao foreground após stopIntent ──
    const appStateSub = AppState.addEventListener('change', (state) => {
      if (state === 'active' && hasIosNativeAlarm) {
        checkAndNavigate(0);
      }
    });

    // ── 6. Deep link: acordapro://mission/<alarmId> (MissionIntent abre o app) ──
    const handleDeepLink = async (url: string | null) => {
      if (!url) return;
      try {
        const parsed = new URL(url);
        // acordapro://mission/1234567890
        if (parsed.hostname === 'mission') {
          const alarmId = parsed.pathname.replace(/^\//, '');
          if (!alarmId || !navigationRef.current) return;

          const baseAlarmId = alarmId.split('_rescue')[0];

          // Tenta ler missão do store
          const alarm = useAlarmStore.getState().alarms.find(
            (a) => a.id === baseAlarmId || a.id === alarmId
          );
          let mission = alarm?.mission ?? 'none';

          // Fallback: lê do nativo (UserDefaults via módulo)
          if (mission === 'none' && mod?.getMissionForAlarm) {
            const nativeMission = await mod.getMissionForAlarm(baseAlarmId).catch(() => null);
            if (nativeMission && nativeMission !== 'none') mission = nativeMission;
          }

          if (mission === 'none') mission = 'math'; // último fallback

          setTimeout(() => {
            navigationRef.current?.navigate('Mission', { type: mission, alarmId: baseAlarmId });
          }, 300);
        }
      } catch {}
    };

    // Cold launch via deep link
    Linking.getInitialURL().then(handleDeepLink).catch(() => {});

    // App em foreground recebe deep link
    const linkingSub = Linking.addEventListener('url', ({ url }) => handleDeepLink(url));

    const unsub = setupNotificationListener((alarmId) => {
      navigateForAlarm(alarmId, null);
    });

    return () => {
      subForeground.remove();
      subResponse.remove();
      appStateSub.remove();
      linkingSub.remove();
      unsub();
    };
  }, []);

  return (
    <NavigationContainer ref={navigationRef}>
      {/* Aguarda isLoading para evitar flash de tela errada */}
      {isLoading ? (
        <View style={{ flex: 1, backgroundColor: '#080c14' }} />
      ) : (
      <Stack.Navigator
        initialRouteName={completed ? 'MainTabs' : 'Onboarding'}
        screenOptions={{
          headerShown: false,
          cardStyle: { backgroundColor: '#000' },
          cardOverlayEnabled: false,
          gestureEnabled: true,
          transitionSpec: {
            open:  { animation: 'timing', config: { duration: 300 } },
            close: { animation: 'timing', config: { duration: 250 } },
          },
          cardStyleInterpolator: ({ current, layouts }) => ({
            cardStyle: {
              opacity: current.progress.interpolate({
                inputRange:  [0, 1],
                outputRange: [0, 1],
              }),
              transform: [{
                translateY: current.progress.interpolate({
                  inputRange:  [0, 1],
                  outputRange: [16, 0],
                }),
              }],
            },
          }),
        }}
      >
        <Stack.Screen name="Onboarding" component={OnboardingScreen} />
        <Stack.Screen name="MainTabs"   component={MainTabs} />
        {/* Modais: slide de baixo + fade */}
        <Stack.Screen name="Paywall"    component={PaywallScreen}         options={{ ...MODAL_OPTS, gestureEnabled: false }} />
        <Stack.Screen name="CreateAlarm" component={CreateAlarmScreen}    options={MODAL_OPTS} />
        <Stack.Screen name="CreateQuickAlarm" component={QuickAlarmScreen} options={MODAL_OPTS} />
        <Stack.Screen name="CreateHabitAlarm" component={HabitAlarmScreen} options={MODAL_OPTS} />
        <Stack.Screen name="Wizard"     component={WizardScreen}          options={MODAL_OPTS} />
        <Stack.Screen name="EditAlarm"  component={EditAlarmScreen}       options={MODAL_OPTS} />
        <Stack.Screen name="Mission"    component={MissionScreen}         options={MODAL_OPTS} />
        <Stack.Screen name="Ringing"    component={RingingScreen}         options={MODAL_OPTS} />
        <Stack.Screen name="Privacy"    component={PrivacyScreen}         options={MODAL_OPTS} />
        <Stack.Screen name="Terms"      component={TermsScreen}           options={MODAL_OPTS} />
        <Stack.Screen name="Settings"   component={SettingsScreen}        options={MODAL_OPTS} />
      </Stack.Navigator>
      )}

      {/* Modal bloqueante de atualização obrigatória */}
      {updateInfo?.required && (
        <ForceUpdateModal
          visible
          storeUrl={updateInfo.storeUrl}
          currentVersion={updateInfo.currentVersion}
          minVersion={updateInfo.minVersion}
        />
      )}
    </NavigationContainer>
  );
}
