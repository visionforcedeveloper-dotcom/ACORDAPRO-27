/**
 * missionStore.ts
 *
 * Rastreia o total de missões concluídas pelo usuário.
 * Incrementado pela MissionScreen ao chamar onComplete().
 * Persiste via AsyncStorage.
 */

import { create } from 'zustand';
import AsyncStorage from '@react-native-async-storage/async-storage';

const STORAGE_KEY = '@acordapro:missions_completed';

interface MissionStore {
  count: number;
  load: () => Promise<void>;
  increment: () => Promise<void>;
  reset: () => Promise<void>;
}

export const useMissionStore = create<MissionStore>((set, get) => ({
  count: 0,

  load: async () => {
    const raw = await AsyncStorage.getItem(STORAGE_KEY).catch(() => null);
    if (raw) set({ count: parseInt(raw, 10) || 0 });
  },

  increment: async () => {
    const next = get().count + 1;
    set({ count: next });
    await AsyncStorage.setItem(STORAGE_KEY, String(next)).catch(() => {});
  },

  reset: async () => {
    set({ count: 0 });
    await AsyncStorage.removeItem(STORAGE_KEY).catch(() => {});
  },
}));
