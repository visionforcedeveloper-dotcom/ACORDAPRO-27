import React, { useEffect } from 'react';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import AppNavigator from './src/navigation/AppNavigator';
import { useAlarmStore } from './src/store/alarmStore';
import { useOnboardingStore } from './src/store/onboardingStore';
import { useThemeStore } from './src/store/themeStore';
import { requestNotificationPermissions } from './src/services/alarmService';
import { requestAlarmPermissions } from './src/services/alarmPermissions';

export default function App() {
  const loadAlarms = useAlarmStore((s) => s.loadAlarms);
  const { checkCompleted } = useOnboardingStore();
  const { darkMode, loadTheme } = useThemeStore();

  useEffect(() => {
    (async () => {
      await checkCompleted();
      await loadAlarms();
      await loadTheme();
      requestNotificationPermissions();
      requestAlarmPermissions();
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
