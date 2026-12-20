import React, { useEffect } from 'react';
import { Platform, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import AppNavigator from './src/navigation/AppNavigator';
import { useAlarmStore } from './src/store/alarmStore';
import { useOnboardingStore } from './src/store/onboardingStore';
import { useThemeStore } from './src/store/themeStore';
import { requestNotificationPermissions } from './src/services/alarmService';
import { requestAlarmPermissions } from './src/services/alarmPermissions';
import { useFonts } from 'expo-font';
import {
  Inter_300Light, Inter_400Regular, Inter_500Medium,
  Inter_600SemiBold, Inter_700Bold, Inter_800ExtraBold,
} from '@expo-google-fonts/inter';
import {
  Nunito_400Regular, Nunito_600SemiBold, Nunito_700Bold,
  Nunito_800ExtraBold, Nunito_900Black,
} from '@expo-google-fonts/nunito';

export default function App() {
  const loadAlarms   = useAlarmStore((s) => s.loadAlarms);
  const { checkCompleted } = useOnboardingStore();
  const { darkMode, loadTheme } = useThemeStore();

  const [fontsLoaded] = useFonts({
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

  const [fontsReady, setFontsReady] = React.useState(false);

  useEffect(() => {
    // Timeout de segurança: após 3s mostra o app mesmo sem fontes
    const timer = setTimeout(() => setFontsReady(true), 3000);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (fontsLoaded) setFontsReady(true);
  }, [fontsLoaded]);

  useEffect(() => {
    (async () => {
      await checkCompleted();
      await loadAlarms();
      await loadTheme();

      setTimeout(() => {
        try {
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

  if (!fontsReady) {
    return <View style={{ flex: 1, backgroundColor: '#080c14' }} />;
  }

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <StatusBar style={darkMode ? 'light' : 'dark'} />
        <AppNavigator />
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
