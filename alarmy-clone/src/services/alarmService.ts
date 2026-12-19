/**
 * alarmService.ts
 *
 * Camada de serviço unificada para agendamento de alarmes.
 *
 * Android:
 *   Usa EXCLUSIVAMENTE o AlarmNativeModule (Kotlin).
 *   AlarmManager.setExactAndAllowWhileIdle() → BroadcastReceiver → ForegroundService
 *   → AlarmActivity (tela cheia sobre lock screen)
 *
 * iOS:
 *   Usa AcordaProAlarmModule (Swift) — módulo nativo via Config Plugin.
 *   UNCalendarNotificationTrigger → notificação local no horário certo
 *   → usuário toca → app abre → RingingScreen → AVAudioPlayer toca o som
 *
 * expo-notifications:
 *   Usado APENAS para permissões e canal de notificação no Android.
 *   NÃO agenda alarmes via scheduleNotificationAsync() em nenhuma plataforma.
 */

import * as Notifications from 'expo-notifications';
import { NativeModules, Platform } from 'react-native';
import { Alarm } from '../store/alarmStore';
import {
  hasIosNativeAlarm,
  scheduleIosAlarm,
  cancelIosAlarm,
  snoozeIosAlarm,
  requestIosNotificationPermission,
  reconcileIosAlarms,
} from './iosAlarmService';
import { scheduleReminder, cancelReminder, setupReminderChannel } from './reminderService';

const { AlarmNativeModule } = NativeModules;
const hasAndroidNativeAlarm = Platform.OS === 'android' && !!AlarmNativeModule;

// ── Configuração do handler de foreground ──────────────────────────────────────
// No iOS: mostra alerta e toca som quando o app está em foreground e a
// notificação chega (útil para testar, mas o AVAudioPlayer cuida do som real)
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert:  Platform.OS === 'ios',
    shouldPlaySound:  false, // iOS: o AVAudioPlayer cuida do som em foreground
    shouldSetBadge:   false,
    shouldShowBanner: Platform.OS === 'ios',
    shouldShowList:   Platform.OS === 'ios',
  }),
});

// ── Permissões ─────────────────────────────────────────────────────────────────

export async function requestNotificationPermissions(): Promise<boolean> {
  try {
    if (Platform.OS === 'android') {
      // Android: cria canal de notificação
      await Notifications.setNotificationChannelAsync('alarm', {
        name: 'Alarmes AcordaPro',
        importance: Notifications.AndroidImportance.MAX,
        sound: undefined,
        vibrationPattern: undefined,
        lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
        bypassDnd: true,
      });
      const { status } = await Notifications.requestPermissionsAsync();
      return status === 'granted';
    }

    if (Platform.OS === 'ios') {
      // iOS: usa o módulo nativo se disponível (solicita criticalAlert também)
      if (hasIosNativeAlarm) {
        return await requestIosNotificationPermission();
      }
      // Fallback: expo-notifications
      const { status } = await Notifications.requestPermissionsAsync({
        ios: {
          allowAlert: true,
          allowBadge: true,
          allowSound: true,
          allowCriticalAlerts: true,
          provideAppNotificationSettings: true,
        },
      });
      return status === 'granted';
    }

    return false;
  } catch {
    return false;
  }
}

// ── Listener — só usado para diagnóstico no iOS sem módulo nativo ─────────────

export function setupNotificationListener(onAlarm: (alarmId: string) => void) {
  // Android: AlarmActivity já cuida de abrir a tela — listener não é necessário
  if (hasAndroidNativeAlarm) return () => {};

  // iOS com módulo nativo: AppNavigator usa getLastNotificationResponseAsync
  // e addNotificationResponseReceivedListener diretamente — listener auxiliar aqui
  // apenas para garantia de cobertura
  const sub = Notifications.addNotificationResponseReceivedListener((response) => {
    const alarmId = response.notification.request.content.data?.alarmId as string;
    if (alarmId) {
      console.log('[AlarmService] Notification opened for alarm:', alarmId);
      onAlarm(alarmId);
    }
  });

  return () => sub.remove();
}

// ── scheduleAlarm ──────────────────────────────────────────────────────────────

export async function scheduleAlarm(alarm: Alarm): Promise<void> {
  // Cancela primeiro para evitar duplicatas
  await cancelAlarm(alarm.id);
  if (!alarm.enabled) return;

  if (hasAndroidNativeAlarm) {
    await AlarmNativeModule.scheduleAlarm({
      id:            alarm.id,
      hour:          alarm.hour,
      minute:        alarm.minute,
      label:         alarm.label || 'AcordaPro',
      enabled:       alarm.enabled,
      repeatDays:    alarm.repeatDays ?? [],
      sound:         (alarm as any).sound ?? 'default',
      vibrate:       alarm.vibrate ?? true,
      volume:        (alarm as any).volume ?? 1.0,
      snoozeEnabled: alarm.snoozeEnabled ?? false,
      snoozeMinutes: alarm.snoozeMinutes ?? 5,
      mission:       alarm.mission ?? 'none',
      wallpaper:     (alarm as any).wallpaper ?? null,
    });
    // Agenda lembrete antecipado se ativado
    if (alarm.reminderEnabled && alarm.reminderMinutes) {
      await setupReminderChannel();
      await scheduleReminder(alarm, alarm.reminderMinutes).catch(() => {});
    }
    return;
  }

  if (hasIosNativeAlarm) {
    await scheduleIosAlarm(alarm);
    // Agenda lembrete antecipado se ativado
    if (alarm.reminderEnabled && alarm.reminderMinutes) {
      await scheduleReminder(alarm, alarm.reminderMinutes).catch((e) =>
        console.warn('[AlarmService] iOS reminder error:', e)
      );
    }
    return;
  }

  await scheduleExpoNotificationFallback(alarm);
}

// ── cancelAlarm ────────────────────────────────────────────────────────────────

export async function cancelAlarm(alarmId: string): Promise<void> {
  // Cancela sempre o lembrete (independente da plataforma)
  await cancelReminder(alarmId).catch(() => {});

  if (hasAndroidNativeAlarm) {
    await AlarmNativeModule.cancelAlarm(alarmId).catch(() => {});
    return;
  }
  if (hasIosNativeAlarm) {
    await cancelIosAlarm(alarmId);
    return;
  }
  await cancelExpoNotificationsFallback(alarmId);
}

// ── scheduleAlarmAt (snooze) ───────────────────────────────────────────────────

export async function scheduleAlarmAt(alarm: Alarm, date: Date): Promise<void> {
  if (hasAndroidNativeAlarm) {
    const snoozeMin = Math.max(1, Math.round((date.getTime() - Date.now()) / 60000));
    await AlarmNativeModule.snoozeAlarm(alarm.id, snoozeMin).catch(() => {});
    return;
  }
  if (hasIosNativeAlarm) {
    const snoozeMin = Math.max(1, Math.round((date.getTime() - Date.now()) / 60000));
    await snoozeIosAlarm(alarm.id, snoozeMin);
    return;
  }
  // Fallback
  await Notifications.scheduleNotificationAsync({
    identifier: `${alarm.id}_snooze`,
    content:    buildExpoContent(alarm),
    trigger:    { type: Notifications.SchedulableTriggerInputTypes.DATE, date },
  });
}

// ── stopAlarm ──────────────────────────────────────────────────────────────────

export async function stopAlarm(alarmId: string): Promise<void> {
  if (hasAndroidNativeAlarm) {
    await AlarmNativeModule.stopAlarm(alarmId).catch(() => {});
  }
  // iOS: parar o som é responsabilidade do soundService (chamado pela RingingScreen/MissionScreen)
}

// ── reconcileAlarms — chamado ao iniciar o app ─────────────────────────────────

export async function reconcileAlarms(alarms: Alarm[]): Promise<void> {
  if (hasIosNativeAlarm) {
    await reconcileIosAlarms(alarms);
  }
}

// ── Fallback expo-notifications (simulador iOS sem módulo nativo) ─────────────

function buildExpoContent(alarm: Alarm) {
  const soundFileMap: Record<string, string> = {
    alarm_clock_short: 'alarm_clock_short.mp3',
    alarm_clock:       'alarm_clock.mp3',
    alarm:             'alarm.mp3',
    alarme:            'alarme.mp3',
    alerta_perigo:     'alerta_perigo.mp3',
    bagUnca_alarmes:   'bagunca_alarmes.mp3',
    batidas:           'batidas.mp3',
    despertador_am:    'despertador_americano.mp3',
    funny_alarme:      'funny_alarme.mp3',
    perigo:            'perigo.mp3',
    sirene:            'sirene.mp3',
  };
  const soundFile = soundFileMap[(alarm as any).sound ?? 'alarm_clock'] ?? 'alarm_clock.mp3';

  return {
    title: `⏰ ${alarm.label || 'AcordaPro'}`,
    body:  alarm.mission && alarm.mission !== 'none'
             ? 'Toque para completar sua missão e desligar'
             : 'Hora de acordar! Toque para desligar o alarme.',
    data:  { alarmId: alarm.id, action: 'ringing' },
    sound: soundFile,
    ...(Platform.OS === 'ios' ? { interruptionLevel: 'timeSensitive' as const } : {}),
  };
}

async function scheduleExpoNotificationFallback(alarm: Alarm): Promise<void> {
  const now     = new Date();
  const content = buildExpoContent(alarm);

  if (alarm.repeatDays && alarm.repeatDays.length > 0) {
    for (const day of alarm.repeatDays) {
      await Notifications.scheduleNotificationAsync({
        identifier: `${alarm.id}_day${day}`,
        content,
        trigger: {
          type:    Notifications.SchedulableTriggerInputTypes.WEEKLY,
          weekday: day + 1,
          hour:    alarm.hour,
          minute:  alarm.minute,
        },
      });
    }
  } else {
    const trigger = new Date();
    trigger.setHours(alarm.hour, alarm.minute, 0, 0);
    if (trigger <= now) trigger.setDate(trigger.getDate() + 1);
    await Notifications.scheduleNotificationAsync({
      identifier: alarm.id,
      content,
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: trigger },
    });
  }
}

async function cancelExpoNotificationsFallback(alarmId: string): Promise<void> {
  await Notifications.cancelScheduledNotificationAsync(alarmId).catch(() => {});
  for (let day = 0; day <= 6; day++) {
    await Notifications.cancelScheduledNotificationAsync(`${alarmId}_day${day}`).catch(() => {});
  }
  await Notifications.cancelScheduledNotificationAsync(`${alarmId}_snooze`).catch(() => {});
  await Notifications.dismissNotificationAsync(alarmId).catch(() => {});
}

// ── Utilitários ───────────────────────────────────────────────────────────────

export function formatTime(hour: number, minute: number): string {
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

export function getNextAlarmText(hour: number, minute: number): string {
  const now   = new Date();
  const alarm = new Date();
  alarm.setHours(hour, minute, 0, 0);
  if (alarm <= now) alarm.setDate(alarm.getDate() + 1);
  const diff     = alarm.getTime() - now.getTime();
  const totalMin = Math.round(diff / 60000);
  const h        = Math.floor(totalMin / 60);
  const m        = totalMin % 60;
  if (h === 0) return `em ${m} min`;
  return `em ${h}h ${m}min`;
}
