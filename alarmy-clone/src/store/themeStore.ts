import { create } from 'zustand';
import AsyncStorage from '@react-native-async-storage/async-storage';

interface ThemeStore {
  darkMode: boolean;
  toggleDarkMode: () => void;
  loadTheme: () => Promise<void>;
}

const THEME_KEY = '@acordapro:darkMode';

export const useThemeStore = create<ThemeStore>((set, get) => ({
  darkMode: true,

  toggleDarkMode: async () => {
    const next = !get().darkMode;
    set({ darkMode: next });
    await AsyncStorage.setItem(THEME_KEY, JSON.stringify(next));
  },

  loadTheme: async () => {
    const raw = await AsyncStorage.getItem(THEME_KEY);
    if (raw !== null) set({ darkMode: JSON.parse(raw) });
  },
}));
