import { create } from 'zustand';
import AsyncStorage from '@react-native-async-storage/async-storage';

export interface SleepSession {
  id: string;
  startedAt: string;   // ISO
  endedAt: string;     // ISO
  durationSeconds: number;
  noiseEvents: number;
  avgDecibels: number;
  quality: 1 | 2 | 3 | 4 | 5; // calculado automaticamente
}

interface SleepStore {
  sessions: SleepSession[];
  addSession: (session: SleepSession) => Promise<void>;
  loadSessions: () => Promise<void>;
  clearSessions: () => Promise<void>;
}

const STORAGE_KEY = '@acordapro:sleep_sessions';

/**
 * Calcula qualidade 1-5 com base no tempo dormido e eventos de ruído.
 * ≥7h e poucos ruídos → 5 estrelas
 */
export function calcSleepQuality(durationSeconds: number, noiseEvents: number): 1 | 2 | 3 | 4 | 5 {
  const hours = durationSeconds / 3600;
  let score = 5;
  if (hours < 4)      score -= 2;
  else if (hours < 6) score -= 1;
  if (noiseEvents > 20) score -= 2;
  else if (noiseEvents > 8) score -= 1;
  return Math.max(1, Math.min(5, score)) as 1 | 2 | 3 | 4 | 5;
}

export const useSleepStore = create<SleepStore>((set, get) => ({
  sessions: [],

  addSession: async (session) => {
    const updated = [session, ...get().sessions].slice(0, 90); // mantém 90 dias
    set({ sessions: updated });
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
  },

  loadSessions: async () => {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (raw) set({ sessions: JSON.parse(raw) });
  },

  clearSessions: async () => {
    set({ sessions: [] });
    await AsyncStorage.removeItem(STORAGE_KEY);
  },
}));
