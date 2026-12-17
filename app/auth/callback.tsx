import { useEffect } from 'react';
import { View, ActivityIndicator, Text } from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import type { StackNavigationProp } from '@react-navigation/stack';
import type { RouteProp } from '@react-navigation/native';
import type { RootStackParamList } from '../../src/navigation/AppNavigator';
import { supabase } from '../../src/services/supabase';
import { useAuthStore } from '../../src/store/authStore';
import { colors } from '../../src/theme';

type Nav = StackNavigationProp<RootStackParamList, 'AuthCallback'>;
type Route = RouteProp<RootStackParamList, 'AuthCallback'>;

export default function AuthCallback() {
  const navigation = useNavigation<Nav>();
  const route = useRoute<Route>();
  const params = route.params ?? {};
  const loadUser = useAuthStore((s) => s.loadUser);

  useEffect(() => {
    const handle = async () => {
      const access_token = params.access_token as string;
      const refresh_token = params.refresh_token as string;

      if (access_token && refresh_token) {
        await supabase.auth.setSession({ access_token, refresh_token });
        await loadUser();
      }
      navigation.replace('MainTabs');
    };
    handle();
  }, []);

  return (
    <View style={{ flex: 1, backgroundColor: colors.background, alignItems: 'center', justifyContent: 'center', gap: 16 }}>
      <ActivityIndicator color={colors.primary} size="large" />
      <Text style={{ color: colors.textMuted, fontSize: 14 }}>Finalizando login...</Text>
    </View>
  );
}
