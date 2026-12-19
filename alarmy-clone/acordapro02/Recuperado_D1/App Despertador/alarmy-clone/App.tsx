import React, { useEffect, useState, createContext, useContext } from 'react';
import { View, Text, ScrollView, ActivityIndicator, AppState } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { AppNavigator } from './src/navigation/AppNavigator';
import { OnboardingScreen } from './src/screens/OnboardingScreen';
import { PermissionsScreen } from './src/screens/PermissionsScreen';
import { ProcessingScreen } from './src/screens/ProcessingScreen';
import { PaywallScreen } from './src/screens/PaywallScreen';
import { useStore } from './src/store/useStore';
import { colors } from './src/theme';
import { revenueCatService } from './src/services/revenueCat';
import { requestNotificationPermission } from './src/services/notifications';
import {
  syncBlockingState,
  startMonitorService,
  checkAllPermissions,
} from './src/services/BlockingService';
import storage from './src/store/storage';

// ─── Contexto de permissões (acessível globalmente nas telas) ─────────────────
export interface PermissionsState {
  usageStats: boolean;
  accessibility: boolean;
  allGranted: boolean;
  checked: boolean;
}
export const PermissionsContext = createContext<PermissionsState>({
  usageStats: false, accessibility: false, allGranted: false, checked: false,
});

// ─── Contexto global para abrir o paywall de qualquer tela ───────────────────
export const PaywallContext = createContext<{ openPaywall: () => void }>({ openPaywall: () => {} });
export const usePaywall = () => useContext(PaywallContext);

type FlowStep = 'loading' | 'quiz' | 'processing' | 'paywall' | 'permissions' | 'app';

// ─── Error Boundary ───────────────────────────────────────────────────────────
class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { error: Error | null }
> {
  state = { error: null };
  static getDerivedStateFromError(error: Error) { return { error }; }
  render() {
    if (this.state.error) {
      const err = this.state.error as Error;
      return (
        <ScrollView style={{ flex: 1, backgroundColor: colors.background, padding: 20 }}>
          <Text style={{ color: colors.error, fontSize: 18, fontWeight: '700', marginTop: 60 }}>
            Erro na aplicação:
          </Text>
          <Text style={{ color: colors.text, fontSize: 13, marginTop: 12, lineHeight: 20 }}>
            {err.message}
          </Text>
        </ScrollView>
      );
    }
    return this.props.children;
  }
}

// ─── Conteúdo principal ───────────────────────────────────────────────────────
function AppContent() {
  const {
    loadProfile, onboarded, profileLoaded,
    completeOnboarding, setBlockingSession, clearBlockingSession,
  } = useStore();

  const [step, setStep]               = useState<FlowStep>('loading');
  const [showPaywall, setShowPaywall] = useState(false);
  const [permsState, setPermsState]   = useState<PermissionsState>({
    usageStats: false, accessibility: false, allGranted: false, checked: false,
  });

  // ── Carrega perfil ao iniciar ────────────────