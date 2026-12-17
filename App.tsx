import React, { useEffect } from 'react';
import { Text, TextInput, Platform } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import AppNavigator from './src/navigation/AppNavigator';
import { useAlarmStore } from './src/store/alarmStore';
import { useOnboardingStore } from './src/store/onboardingStore';
import { useThemeStore } from './src/store/themeStore';
import { requestNotificationPermissions, reconcileAlarms } from './src/services/alarmService';
import { requestAlarmPermissions } from './src/services/alarmPermissions';
import { initPurchases } from './src/services/purchaseService';
import { initTrialTracking, getInstallDate } from './src/services/trialService';
import { onAppOpen, setupNotificationHandler, scheduleTrialNotifications } from './src/services/notificationService';
// Inicializa i18n — deve ser importado antes de qualquer componente que use t()
import './src/i18n';
import {
  useFonts,
  Inter_300Light,
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
  Inter_800ExtraBold,
} from '@expo-google-fonts/inter';
import {
  Nunito_400Regular,
  Nunito_600SemiBold,
  Nunito_700Bold,
  Nunito_800ExtraBold,
  Nunito_900Black,
} from '@expo-google-fonts/nunito';

// ── Aplica Inter em todo Text/TextInput via defaultProps ──────────────────────
// Patcha o defaultProps uma única vez para definir fontFamily base.
// Componentes que definem fontFamily explícito sobrescrevem normalmente.
const _textDefaultProps = (Text as any).defaultProps ?? {};
(Text as any).defaultProps = { ..._textDefaultProps, style: { fontFamily: 'Inter_400Regular' } };

const _inputDefaultProps = (TextInput as any).defaultProps ?? {};
(TextInput as any).defaultProps = { ..._inputDefaultProps, style: { fontFamily: 'Inter_400Regular' } };

export default function App() {
  const loadAlarms   = useAlarmStore((s) => s.loadAlarms);
  const alarms       = useAlarmStore((s) => s.alarms);
  const { checkCompleted } = useOnboardingStore();
  const { darkMode, loadTheme } = useThemeStore();

  // Carrega fontes em background — não bloqueia renderização
  useFonts({
    Inter_300Light,
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
    Inter_800ExtraBold,
    Nunito_400Regular,
    Nunito_600SemiBold,
    Nunito_700Bold,
    Nunito_800ExtraBold,
    Nunito_900Black,
  });

  useEffect(() => {
    (async () => {
      await checkCompleted();
      await loadAlarms();
      await loadTheme();
      initPurchases();
      await initTrialTracking();

      // Configura handler de notificações e dispara eventos de re-engajamento
      setupNotificationHandler();
      await onAppOpen();

      // Agenda notificações de expiração do trial
      const installDate = await getInstallDate();
      if (installDate) {
        await scheduleTrialNotifications(installDate);
      }

      if (Platform.OS === 'android') {
        await requestNotificationPermissions();
        requestAlarmPermissions();
      }

      await reconcileAlarms(alarms);
      const { useMissionStore } = require('./src/store/missionStore');
      await useMissionStore.getState().load();
    })();
  }, []);

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <StatusBar style={darkMode ? 'light' : 'dark'} />
        <AppNavigator />
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
