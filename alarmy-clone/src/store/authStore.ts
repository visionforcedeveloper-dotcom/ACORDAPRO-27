import { create } from 'zustand';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '../services/supabase';

const AUTH_SKIPPED_KEY = '@acordapro:auth_skipped';

interface User {
  id: string;
  email: string | undefined;
  name: string | undefined;
  avatar: string | undefined;
  provider: 'google' | 'apple' | 'unknown';
}

interface AuthStore {
  user: User | null;
  loading: boolean;
  loginSkipped: boolean;
  setUser: (user: User | null) => void;
  setLoginSkipped: (skipped: boolean) => Promise<void>;
  loadUser: () => Promise<void>;
}

export const useAuthStore = create<AuthStore>((set) => ({
  user: null,
  loading: true,
  loginSkipped: false,

  setUser: (user) => set({ user }),

  setLoginSkipped: async (skipped: boolean) => {
    await AsyncStorage.setItem(AUTH_SKIPPED_KEY, skipped ? '1' : '0');
    set({ loginSkipped: skipped });
  },

  loadUser: async () => {
    // Verifica se o usuário escolheu pular o login
    const skipped = await AsyncStorage.getItem(AUTH_SKIPPED_KEY);
    if (skipped === '1') {
      set({ user: null, loading: false, loginSkipped: true });
      return;
    }

    // Usa getSession() para restaurar sessão persistida no AsyncStorage.
    // getUser() só funciona se a sessão já estiver na memória — na inicialização
    // a frio, getSession() é quem lê do storage e reconstrói a sessão.
    const { data } = await supabase.auth.getSession();
    const u = data.session?.user ?? null;
    if (u) {
      const providerRaw = u.app_metadata?.provider ?? '';
      const provider: 'google' | 'apple' | 'unknown' =
        providerRaw === 'google' ? 'google' :
        providerRaw === 'apple'  ? 'apple'  : 'unknown';
      set({
        user: {
          id: u.id,
          email: u.email,
          name: u.user_metadata?.full_name ?? u.user_metadata?.name,
          avatar: u.user_metadata?.avatar_url,
          provider,
        },
        loading: false,
        loginSkipped: false,
      });
    } else {
      set({ user: null, loading: false, loginSkipped: false });
    }
  },
}));

// Subscreve mudanças de sessão do Supabase (login, logout, token refresh).
// Isso garante que o estado do app seja atualizado automaticamente sem precisar
// chamar loadUser() manualmente em cada lugar.
supabase.auth.onAuthStateChange(async (_event, session) => {
  const skipped = await AsyncStorage.getItem(AUTH_SKIPPED_KEY);

  if (skipped === '1') return; // usuário escolheu pular — não sobrescreve

  const u = session?.user ?? null;
  useAuthStore.setState({
    user: u
      ? {
          id: u.id,
          email: u.email,
          name: u.user_metadata?.full_name ?? u.user_metadata?.name,
          avatar: u.user_metadata?.avatar_url,
          provider: (u.app_metadata?.provider === 'google' ? 'google' :
                     u.app_metadata?.provider === 'apple'  ? 'apple'  : 'unknown'),
        }
      : null,
    loading: false,
    loginSkipped: false,
  });
});
