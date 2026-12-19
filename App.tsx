import React, { useEffect } from 'react';
import { Platform } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import AppNavigator from './src/navigation/AppNavigator';
import { useAlarmStore } from './src/store/alarmStore';
import { useOnboardingStore } from './src/store/onboardingStore';
import { useThemeStore } from './src/store/themeStore';
import { requestNotificationPermissions } from './src/services/alarmService';
import { requestAlarmPermissions } from './src/services/alarmPermissions';
import AsyncStorage from '@react-native-async-storage/async-storage';

export default function App() {
  const loadAlarms = useAlarmStore((s) => s.loadAlarms);
  const { checkCompleted } = useOnboardingStore();
  const { darkMode, loadTheme } = useThemeStore();

  useEffect(() => {
    (async () => {
      // TEMP: resetar onboarding para testar — remover antes do build
      await AsyncStorage.removeItem('@acordapro:onboarding');

      // Dados essenciais primeiro — navegação depende disso
      await checkCompleted();
      await loadAlarms();
      await loadTheme();

      // Serviços secundários em background — não bloqueiam a UI
      setTimeout(() => {
        try {
          // RevenueCat só funciona em build nativo, não no Expo Go
          const Constants = require('expo-constants').default;
          const isExpoGo = Constants.appOwnership === 'expo';
          if (!isExpoGo) {
            const { initPurchases } = require('./src/services/purchaseService');
            initPurchases();
          }
        } catch {}

        if (Platform.OS === 'android') {
          requestNotificationPermissions().catch?.(() => {});
          requestAlarmPermissions();
        }
      }, 300);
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
