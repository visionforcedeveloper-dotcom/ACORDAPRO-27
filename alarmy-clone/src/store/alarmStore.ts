import { create } from 'zustand';
import AsyncStorage from '@react-native-async-storage/async-storage';

export type MissionType = 'math' | 'memory' | 'photo' | 'squat' | 'shake' | 'write' | 'objectHunt' | 'pushup' | 'jumpingjack' | 'ab' | 'bible' | 'anagram' | 'colorsequence' | 'random' | 'none';
export type RepeatDay = 0 | 1 | 2 | 3 | 4 | 5 | 6; // 0 = domingo

export interface Alarm {
  id: string;
  hour: number;
  minute: number;
  label: string;
  enabled: boolean;
  repeatDays: RepeatDay[];
  mission: MissionType;
  missionDifficulty: 'easy' | 'medium' | 'hard';
  snoozeEnabled: boolean;
  snoozeMinutes: number;
  sound: string;
  vibrate: boolean;
  wallpaper?: string;
  useVideoSound?: boolean;
  reminderEnabled?: boolean;   // lembrete antecipado ativo
  reminderMinutes?: number;    // minutos antes: 5, 10, 20, 60, 720
}

interface AlarmStore {
  alarms: Alarm[];
  addAlarm: (alarm: Alarm) => void;
  updateAlarm: (id: string, data: Partial<Alarm>) => void;
  deleteAlarm: (id: string) => void;
  toggleAlarm: (id: string) => void;
  loadAlarms: () => Promise<void>;
}

const STORAGE_KEY = '@acordapro:alarms';

export const useAlarmStore = create<AlarmStore>((set, get) => ({
  alarms: [],

  addAlarm: (alarm) => {
    const updated = [...get().alarms, alarm];
    set({ alarms: updated });
    AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
  },

  updateAlarm: (id, data) => {
    const updated = get().alarms.map((a) => (a.id === id ? { ...a, ...data } : a));
    set({ alarms: updated });
    AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
  },

  deleteAlarm: (id) => {
    const updated = get().alarms.filter((a) => a.id !== id);
    set({ alarms: updated });
    AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
  },

  toggleAlarm: (id) => {
    const alarm = get().alarms.find((a) => a.id === id);
    if (alarm) get().updateAlarm(id, { enabled: !alarm.enabled });
  },

  loadAlarms: async () => {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (raw) set({ alarms: JSON.parse(raw) });
  },
}));



