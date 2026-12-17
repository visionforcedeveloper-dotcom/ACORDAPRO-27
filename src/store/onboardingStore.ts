import { create } from 'zustand';
import AsyncStorage from '@react-native-async-storage/async-storage';

const KEY = '@acordapro:onboarding';
const WIZARD_ALARM_KEY = '@acordapro:wizard_alarm_created';

interface OnboardingStore {
  completed: boolean;
  isLoading: boolean;
  hasCreatedWizardAlarm: boolean;
  setCompleted: () => Promise<void>;
  checkCompleted: () => Promise<void>;
  setWizardAlarmCreated: () => Promise<void>;
}

export const useOnboardingStore = create<OnboardingStore>((set) => ({
  completed: false,
  isLoading: true, // começa true para evitar flash do onboarding
  hasCreatedWizardAlarm: false,

  setCompleted: async () => {
    await AsyncStorage.setItem(KEY, 'done');
    set({ completed: true });
  },

  checkCompleted: async () => {
    const [val, wizardVal] = await Promise.all([
      AsyncStorage.getItem(KEY),
      AsyncStorage.getItem(WIZARD_ALARM_KEY),
    ]);
    set({ completed: val === 'done', isLoading: false, hasCreatedWizardAlarm: wizardVal === 'true' });
  },

  setWizardAlarmCreated: async () => {
    await AsyncStorage.setItem(WIZARD_ALARM_KEY, 'true');
    set({ hasCreatedWizardAlarm: true });
  },
}));
