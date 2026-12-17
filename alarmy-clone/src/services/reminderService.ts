/**
 * reminderService.ts
 *
 * Agenda notificações de lembrete antes do alarme tocar.
 * Usa expo-notifications (não conflita com o AlarmKit/AlarmManager).
 *
 * O lembrete é uma notificação simples (sem som de alarme) que avisa
 * o usuário X minutos antes do alarme disparar.
 *
 * Opções disponíveis: 5, 10, 20, 60, 720 minutos antes
 */

import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { Alarm } from '../store/alarmStore';

export const REMINDER_OPTIONS: { label: string; value: number }[] = [
  { label: '5 min antes',   value: 5   },
  { label: '10 min antes',  value: 10  },
  { label: '20 min antes',  value: 20  },
  { label: '1 hora antes',  value: 60  },
  { label: '12 horas antes',value: 720 },
];

const REMINDER_CHANNEL = 'alarm_reminder';
const idFor = (alarmId: string, repeatDay?: number) =>
  repeatDay !== undefined
    ? `reminder_${alarmId}_day${repeatDay}`
    : `reminder_${alarmId}`;

// Cria o canal Android para lembretes (som suave, não é alarme)
export async function setupReminderChannel(): Promise<void> {
  if (Platform.OS !== 'android') return;
  try {
    await Notifications.setNotificationChannelAsync(REMINDER_CHANNEL, {
      name: 'Lembretes de alarme',
      importance: Notifications.AndroidImportance.HIGH,
      sound: 'default',
      vibrationPattern: [0, 250],
      lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
    });
  } catch (e) {
    console.warn('[ReminderService] setupReminderChannel error:', e);
  }
}

/**
 * Agenda notificação(ões) de lembrete para um alarme.
 * Se o alarme tem dias de repetição, agenda para cada dia.
 * Se é único, agenda para a próxima ocorrência.
 *
 * @param alarm          O alarme completo
 * @param minutesBefore  Quantos minutos antes avisar
 */
export async function scheduleReminder(alarm: Alarm, minutesBefore: number): Promise<void> {
  // Garante canal criado (Android) e permissões concedidas antes de agendar
  await setupReminderChannel();

  const { status } = await Notifications.getPermissionsAsync();
  if (status !== 'granted') {
    const { status: newStatus } = await Notifications.requestPermissionsAsync({
      ios: { allowAlert: true, allowBadge: true, allowSound: true },
    });
    if (newStatus !== 'granted') {
      console.warn('[ReminderService] Permissão de notificação negada — lembrete não agendado');
      return;
    }
  }

  // Remove lembretes anteriores deste alarme
  await cancelReminder(alarm.id);

  const reminderMs = minutesBefore * 60 * 1000;
  const content    = buildContent(alarm, minutesBefore);

  try {
    if (alarm.repeatDays && alarm.repeatDays.length > 0) {
      for (const day of alarm.repeatDays) {
        const fireDate    = nextOccurrence(alarm.hour, alarm.minute, day);
        const reminderDate = new Date(fireDate.getTime() - reminderMs);
        if (reminderDate <= new Date()) continue;

        // O lembrete pode cair num dia DIFERENTE do alarme (ex: alarme 00:05,
        // lembrete 10min = 23:55 do dia anterior). Calcula o weekday correto.
        // JS getDay(): 0=Dom…6=Sáb → expo weekday: 1=Dom…7=Sáb
        const reminderWeekday = reminderDate.getDay() + 1;

        await Notifications.scheduleNotificationAsync({
          identifier: idFor(alarm.id, day),
          content,
          trigger: {
            type:    Notifications.SchedulableTriggerInputTypes.WEEKLY,
            weekday: reminderWeekday,
            hour:    reminderDate.getHours(),
            minute:  reminderDate.getMinutes(),
            ...(Platform.OS === 'android' ? { channelId: REMINDER_CHANNEL } : {}),
          },
        });
        console.log(
          `[ReminderService] agendado (dia ${day}) — ${reminderDate.toLocaleString('pt-BR')}`,
        );
      }
    } else {
      const fireDate     = nextOccurrence(alarm.hour, alarm.minute);
      const reminderDate = new Date(fireDate.getTime() - reminderMs);
      if (reminderDate <= new Date()) {
        console.warn('[ReminderService] Data do lembrete já passou — ignorando');
        return;
      }

      await Notifications.scheduleNotificationAsync({
        identifier: idFor(alarm.id),
        content,
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DATE,
          date: reminderDate,
          ...(Platform.OS === 'android' ? { channelId: REMINDER_CHANNEL } : {}),
        },
      });
      console.log(
        `[ReminderService] agendado — ${reminderDate.toLocaleString('pt-BR')}`,
      );
    }
  } catch (e) {
    console.warn('[ReminderService] scheduleReminder error:', e);
  }
}

/**
 * Cancela todos os lembretes de um alarme.
 */
export async function cancelReminder(alarmId: string): Promise<void> {
  // Cancela o único
  await Notifications.cancelScheduledNotificationAsync(idFor(alarmId)).catch(() => {});
  // Cancela todos os dias da semana
  for (let d = 0; d <= 6; d++) {
    await Notifications.cancelScheduledNotificationAsync(idFor(alarmId, d)).catch(() => {});
  }
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function buildContent(alarm: Alarm, minutesBefore: number) {
  const timeStr = `${String(alarm.hour).padStart(2, '0')}:${String(alarm.minute).padStart(2, '0')}`;
  const label   = alarm.label || 'Alarme';

  let subtitle = '';
  if (minutesBefore < 60) {
    subtitle = `Em ${minutesBefore} minuto${minutesBefore > 1 ? 's' : ''}`;
  } else if (minutesBefore === 60) {
    subtitle = 'Em 1 hora';
  } else {
    subtitle = `Em ${minutesBefore / 60} horas`;
  }

  return {
    title: `⏰ ${label} às ${timeStr}`,
    body:  `${subtitle} o alarme vai tocar. Prepare-se!`,
    data:  { alarmId: alarm.id, type: 'reminder' },
    sound: 'default' as const,
    ...(Platform.OS === 'android' ? { channelId: REMINDER_CHANNEL } : {}),
  };
}

function nextOccurrence(hour: number, minute: number, dayOfWeek?: number): Date {
  const now = new Date();
  const d   = new Date();
  d.setHours(hour, minute, 0, 0);

  if (dayOfWeek !== undefined) {
    // dayOfWeek: 0=Dom...6=Sáb
    const target  = dayOfWeek;
    const current = d.getDay();
    let diff = target - current;
    if (diff < 0) diff += 7;
    if (diff === 0 && d <= now) diff = 7;
    d.setDate(d.getDate() + diff);
  } else {
    if (d <= now) d.setDate(d.getDate() + 1);
  }

  return d;
}

