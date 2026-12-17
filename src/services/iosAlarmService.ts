/**
 * iosAlarmService.ts
 *
 * Serviço de alarmes iOS usando expo-alarm-kit.
 *
 * expo-alarm-kit é um Expo Module oficial que usa AlarmKit (iOS 26+) nativamente.
 * - Não usa RCT bridge customizado (sem crash com New Architecture)
 * - Registrado automaticamente via autolinking do Expo
 * - Cai silenciosamente em iOS < 26 (isSupported: false)
 *
 * iOS 26+: AlarmKit via expo-alarm-kit
 *   - Alarme real do sistema: Lock Screen, Dynamic Island, StandBy
 *   - Bypassa modo silencioso e Focus nativamente
 *   - Botões Parar e Soneca no lock screen
 *
 * iOS 25-: UNUserNotificationCenter via expo-notifications
 *   - Notificação local com som
 *   - NÃO bypassa modo silencioso
 *   - Experiência fundamentalmente diferente
 *
 * Android: não usa este serviço (usa AlarmNativeModule Kotlin)
 */

import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import type { Alarm } from '../store/alarmStore';

// ── AcordaProAlarmModule (bridge Swift via RCT) ───────────────────────────────
import { NativeModules } from 'react-native';
const { AcordaProAlarmModule } = NativeModules;

/**
 * true se o módulo nativo Swift está disponível (build nativo iOS)
 */
export const hasIosAlarmModule =
  Platform.OS === 'ios' && !!AcordaProAlarmModule;

export const hasIosNativeAlarm = hasIosAlarmModule;

function ensureConfigured() {
  // Nada a configurar para o bridge RCT — mantido para compatibilidade
}

// ── Autorização ───────────────────────────────────────────────────────────────

export async function requestAlarmAuthorization() {
  if (hasIosAlarmModule) {
    try {
      const auth = await AcordaProAlarmModule.requestAuthorization();
      console.log('[AlarmService] AlarmKit auth:', auth);
      return {
        granted: auth?.granted ?? false,
        mechanism: 'alarmKit' as const,
        status: (auth?.status ?? 'notDetermined') as 'authorized' | 'denied' | 'notDetermined',
      };
    } catch (e) {
      console.warn('[AlarmService] requestAuthorization error:', e);
    }
  }

  // Fallback expo-notifications
  const { status } = await Notifications.requestPermissionsAsync({
    ios: { allowAlert: true, allowBadge: true, allowSound: true },
  });
  return {
    granted: status === 'granted',
    mechanism: 'userNotifications' as const,
    status: (status === 'granted' ? 'authorized' : status === 'denied' ? 'denied' : 'notDetermined') as any,
  };
}

export const requestIosNotificationPermission = () =>
  requestAlarmAuthorization().then((r) => r.granted);

export async function getAlarmAuthorizationStatus() {
  const settings = await Notifications.getPermissionsAsync();
  return { status: settings.status, mechanism: 'userNotifications' as const };
}

// ── Agendamento ───────────────────────────────────────────────────────────────

/**
 * Agenda um alarme.
 * iOS 26+ com expo-alarm-kit → AlarmKit (alarme nativo real)
 * iOS 25- → UNCalendarNotificationTrigger (notificação local)
 */
export async function scheduleIosAlarm(alarm: Alarm): Promise<void> {
  if (Platform.OS !== 'ios') return;

  if (hasIosAlarmModule) {
    await cancelIosAlarm(alarm.id);
    if (!alarm.enabled) return;

    try {
      await AcordaProAlarmModule.scheduleAlarm({
        id:            alarm.id,
        hour:          alarm.hour,
        minute:        alarm.minute,
        label:         alarm.label || 'AcordaPro',
        sound:         (alarm as any).sound ?? 'alarm_clock',
        volume:        (alarm as any).volume ?? 1.0,
        repeatDays:    alarm.repeatDays ?? [],
        mission:       alarm.mission ?? 'none',
        snoozeEnabled: alarm.snoozeEnabled ?? false,
        snoozeMinutes: alarm.snoozeMinutes ?? 5,
        enabled:       alarm.enabled,
      });
      console.log('[AlarmService] AcordaProAlarmModule scheduled:', alarm.id);
      return;
    } catch (e) {
      console.warn('[AlarmService] AcordaProAlarmModule schedule failed, fallback to UN:', e);
    }
  }

  // Fallback: UNCalendarNotificationTrigger
  await cancelIosAlarm(alarm.id);
  if (!alarm.enabled) return;
  await scheduleUNAlarm(alarm);
}

export async function cancelIosAlarm(alarmId: string): Promise<void> {
  if (Platform.OS !== 'ios') return;

  if (hasIosAlarmModule) {
    try { await AcordaProAlarmModule.cancelAlarm(alarmId); } catch { /* silencioso */ }
  }

  // Cancela também notificações UN residuais
  await Notifications.cancelScheduledNotificationAsync(`acordapro_alarm_${alarmId}`).catch(() => {});
  for (let d = 0; d <= 6; d++) {
    await Notifications.cancelScheduledNotificationAsync(`acordapro_alarm_${alarmId}_day${d}`).catch(() => {});
  }
  await Notifications.cancelScheduledNotificationAsync(`acordapro_alarm_${alarmId}_snooze`).catch(() => {});
}

export async function updateIosAlarm(alarm: Alarm): Promise<void> {
  await cancelIosAlarm(alarm.id);
  if (alarm.enabled) await scheduleIosAlarm(alarm);
}

export async function snoozeIosAlarm(alarmId: string, snoozeMinutes: number): Promise<void> {
  // O snooze é tratado pelo AlarmKit automaticamente via doSnoozeIntent
  // Este método é chamado pela RingingScreen — só precisa parar o som
  await cancelIosAlarm(alarmId);
}

export async function getIosScheduledAlarms() {
  if (hasIosAlarmModule) {
    try {
      const alarms = await AcordaProAlarmModule.getScheduledAlarms();
      return (alarms as any[]).map(a => ({
        alarmId: a.alarmUUID ?? a.alarmId ?? a.identifier,
        mechanism: a.mechanism ?? 'alarmKit',
      }));
    } catch { /* fallback */ }
  }
  const reqs = await Notifications.getAllScheduledNotificationsAsync();
  return reqs
    .filter(r => r.identifier.startsWith('acordapro_alarm_'))
    .map(r => ({ alarmId: r.content.data?.alarmId as string ?? r.identifier, mechanism: 'userNotifications' as const }));
}

// ── Pending Alarm (getLaunchPayload do expo-alarm-kit) ────────────────────────

export async function consumeIosPendingAlarmId(): Promise<string | null> {
  if (!hasIosAlarmModule) return null;
  try {
    const id = await AcordaProAlarmModule.getPendingAlarmId();
    if (id) {
      await AcordaProAlarmModule.clearPendingAlarmId().catch(() => {});
      console.log('[AlarmService] Pending alarm id:', id);
      return id;
    }
  } catch { /* silencioso */ }
  return null;
}

export async function getIosPendingAlarmId(): Promise<string | null> {
  return consumeIosPendingAlarmId();
}

export async function setIosPendingAlarmId(_alarmId: string): Promise<void> {}

// ── Áudio foreground (expo-av) ────────────────────────────────────────────────
// Tocado via expo-av quando o app já está em foreground
import { Audio } from 'expo-av';
let _sound: Audio.Sound | null = null;

export async function playIosAlarmSound(soundId: string, loop = true): Promise<void> {
  // Com módulo nativo: delega para AcordaProPersistentPlayer (idempotente)
  if (hasIosAlarmModule) {
    await AcordaProAlarmModule.playAlarmSound(soundId, loop).catch((e: any) => {
      console.warn('[AlarmService] playIosAlarmSound native error:', e);
    });
    return;
  }
  // Fallback expo-av: para o player anterior e cria novo
  if (_sound) {
    await _sound.stopAsync().catch(() => {});
    await _sound.unloadAsync().catch(() => {});
    _sound = null;
  }
  try {
    await Audio.setAudioModeAsync({ playsInSilentModeIOS: true, staysActiveInBackground: true });
    const { sound } = await Audio.Sound.createAsync(getSoundFile(soundId), { shouldPlay: true, isLooping: loop, volume: 1.0 });
    _sound = sound;
  } catch (e) { console.warn('[AlarmService] playIosAlarmSound error:', e); }
}

export async function stopIosAlarmSound(): Promise<void> {
  // Para o player nativo (AcordaProPersistentPlayer) — este é o player principal
  if (hasIosAlarmModule) {
    await AcordaProAlarmModule.stopAlarmSound().catch(() => {});
  }
  // Para o player expo-av (fallback)
  if (_sound) {
    await _sound.stopAsync().catch(() => {});
    await _sound.unloadAsync().catch(() => {});
    _sound = null;
  }
}

export async function setIosAlarmVolume(volume: number): Promise<void> {
  if (_sound) await _sound.setVolumeAsync(Math.max(0, Math.min(1, volume))).catch(() => {});
}

// ── Sync ──────────────────────────────────────────────────────────────────────

export async function reconcileIosAlarms(alarms: Alarm[]): Promise<void> {
  if (Platform.OS !== 'ios') return;
  ensureConfigured();

  const scheduled = await getIosScheduledAlarms();
  const scheduledIds = new Set(scheduled.map(s => s.alarmId));

  // Só reagenda alarmes que:
  // 1. Estão habilitados
  // 2. Não estão já agendados
  // 3. Para alarmes sem repetição: o horário ainda está no futuro
  //    (evita reagendar alarmes de hoje que já tocaram e gera o bug do 00:00)
  const now = new Date();
  const toReschedule = alarms.filter(a => {
    if (!a.enabled) return false;
    if (scheduledIds.has(a.id)) return false;

    // Alarme sem repetição: só reagenda se o horário ainda não passou hoje
    // Ou se o horário vai ocorrer amanhã (passou hoje = não reagenda agora,
    // pois scheduleIosAlarm já cuida de agendar para o próximo dia)
    if (!a.repeatDays || a.repeatDays.length === 0) {
      const alarmToday = new Date();
      alarmToday.setHours(a.hour, a.minute, 0, 0);
      // Se ainda é hoje e o horário passou, não reagenda imediatamente
      // O usuário precisa desligar e religar o alarme
      if (alarmToday <= now) {
        return false;
      }
    }
    return true;
  });

  if (toReschedule.length === 0) { console.log('[AlarmService] iOS alarms in sync'); return; }

  console.log(`[AlarmService] Rescheduling ${toReschedule.length} alarm(s)`);
  for (const alarm of toReschedule) {
    await scheduleIosAlarm(alarm).catch(() => {});
  }
}

export const cancelAllIosAlarms = async () => {
  if (hasIosAlarmModule) {
    // Cancela um a um via módulo nativo (não há clearAll no bridge RCT)
    try {
      const alarms = await getIosScheduledAlarms();
      for (const a of alarms) {
        await AcordaProAlarmModule.cancelAlarm(a.alarmId).catch(() => {});
      }
    } catch { /* silencioso */ }
  }
  const reqs = await Notifications.getAllScheduledNotificationsAsync();
  for (const r of reqs.filter(r => r.identifier.startsWith('acordapro_alarm_'))) {
    await Notifications.cancelScheduledNotificationAsync(r.identifier).catch(() => {});
  }
};

// ── Helpers internos ──────────────────────────────────────────────────────────

async function scheduleUNAlarm(alarm: Alarm): Promise<void> {
  const content = buildUNContent(alarm);
  const now = new Date();

  if (alarm.repeatDays && alarm.repeatDays.length > 0) {
    for (const day of alarm.repeatDays) {
      await Notifications.scheduleNotificationAsync({
        identifier: `acordapro_alarm_${alarm.id}_day${day}`,
        content,
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.WEEKLY,
          weekday: day + 1,
          hour: alarm.hour,
          minute: alarm.minute,
        },
      });
    }
  } else {
    const trigger = new Date();
    trigger.setHours(alarm.hour, alarm.minute, 0, 0);
    if (trigger <= now) trigger.setDate(trigger.getDate() + 1);
    await Notifications.scheduleNotificationAsync({
      identifier: `acordapro_alarm_${alarm.id}`,
      content,
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: trigger },
    });
  }
}

function buildUNContent(alarm: Alarm) {
  const soundMap: Record<string, string> = {
    alarm_clock_short: 'alarm_clock_short.mp3', alarm_clock: 'alarm_clock.mp3',
    alarm: 'alarm.mp3', alarme: 'alarme.mp3', alerta_perigo: 'alerta_perigo.mp3',
    bagUnca_alarmes: 'bagunca_alarmes.mp3', bagunca_alarmes: 'bagunca_alarmes.mp3',
    batidas: 'batidas.mp3', despertador_am: 'despertador_americano.mp3',
    funny_alarme: 'funny_alarme.mp3', perigo: 'perigo.mp3', sirene: 'sirene.mp3',
  };
  return {
    title: `⏰ ${alarm.label || 'AcordaPro'}`,
    body: alarm.mission && alarm.mission !== 'none' ? 'Toque para completar sua missão' : 'Hora de acordar!',
    data: { alarmId: alarm.id, action: 'ringing', mission: alarm.mission },
    sound: soundMap[(alarm as any).sound ?? 'alarm_clock'] ?? 'alarm_clock.mp3',
    ...(Platform.OS === 'ios' ? { interruptionLevel: 'timeSensitive' as const } : {}),
  };
}

function getSoundFile(soundId: string): any {
  // iOS: usa .caf (compatível com AlarmKit e AVAudioPlayer)
  // Android: usa .mp3
  if (Platform.OS === 'ios') {
    const files: Record<string, any> = {
      alarm_clock_short:     require('../../assets/sons/alarm_clock_short.caf'),
      alarm_clock:           require('../../assets/sons/alarm_clock_short.caf'),
      alarm:                 require('../../assets/sons/alarm.caf'),
      alarme:                require('../../assets/sons/alarme.caf'),
      alerta_perigo:         require('../../assets/sons/alerta_perigo.caf'),
      bagUnca_alarmes:       require('../../assets/sons/bagunca_alarmes.caf'),
      bagunca_alarmes:       require('../../assets/sons/bagunca_alarmes.caf'),
      batidas:               require('../../assets/sons/batidas.caf'),
      despertador_am:        require('../../assets/sons/despertador_americano.caf'),
      despertador_americano: require('../../assets/sons/despertador_americano.caf'),
      funny_alarme:          require('../../assets/sons/funny_alarme.caf'),
      perigo:                require('../../assets/sons/perigo.caf'),
      sirene:                require('../../assets/sons/sirene.caf'),
      galinha:               require('../../assets/sons/Galinha.caf'),
      aarme_de_relogio:      require('../../assets/sons/Aarme-de-Relogio.caf'),
      alarme_apito:          require('../../assets/sons/Alarme-Apito.caf'),
      alarme_digital:        require('../../assets/sons/Alarme-Digital.caf'),
      alarme_louco:          require('../../assets/sons/Alarme-Louco.caf'),
      buzina_de_carro:       require('../../assets/sons/Galinha.caf'), // Buzina-de-carro.caf não existe, usando fallback
      trompete_01:           require('../../assets/sons/Trompete-01.caf'),
      trompete_02:           require('../../assets/sons/Trompete-02.caf'),
      som_do_galo:           require('../../assets/sons/SOM-DO-GALO.caf'),
      som_do_galo_02:        require('../../assets/sons/SOM-DO-GALO-02.caf'),
    };
    return files[soundId] ?? files['alarm_clock_short'];
  }
  const files: Record<string, any> = {
    alarm_clock_short: require('../../assets/sons/alarm_clock_short.mp3'),
    alarm_clock:       require('../../assets/sons/alarm_clock.mp3'),
    alarm:             require('../../assets/sons/alarm.mp3'),
    alarme:            require('../../assets/sons/alarme.mp3'),
    alerta_perigo:     require('../../assets/sons/alerta_perigo.mp3'),
    bagUnca_alarmes:   require('../../assets/sons/bagunca_alarmes.mp3'),
    bagunca_alarmes:   require('../../assets/sons/bagunca_alarmes.mp3'),
    batidas:           require('../../assets/sons/batidas.mp3'),
    despertador_am:    require('../../assets/sons/despertador_americano.mp3'),
    funny_alarme:      require('../../assets/sons/funny_alarme.mp3'),
    perigo:            require('../../assets/sons/perigo.mp3'),
    sirene:            require('../../assets/sons/sirene.mp3'),
  };
  return files[soundId] ?? files['alarm_clock'];
}
