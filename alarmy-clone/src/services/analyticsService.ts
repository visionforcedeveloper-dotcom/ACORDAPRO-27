/**
 * analyticsService.ts
 *
 * Analytics completo para o AcordaPro.
 * Todos os métodos são silenciosos — nunca crasham nem bloqueiam o app.
 *
 * ─── SQL para executar no Supabase SQL Editor ────────────────────────────────
 *
 * -- 1. Sessões por dispositivo (upsert a cada abertura)
 * create table if not exists app_sessions (
 *   device_id     text primary key,
 *   platform      text,
 *   app_version   text,
 *   build_number  text,
 *   device_name   text,
 *   os_version    text,
 *   locale        text,
 *   timezone      text,
 *   session_count int  default 1,
 *   is_pro        boolean default false,
 *   first_seen    timestamptz default now(),
 *   last_seen     timestamptz default now()
 * );
 * alter table app_sessions enable row level security;
 * create policy "anon all" on app_sessions for all using (true) with check (true);
 *
 * -- 2. Eventos individuais
 * create table if not exists app_events (
 *   id          uuid primary key default gen_random_uuid(),
 *   device_id   text,
 *   event_type  text not null,
 *   metadata    jsonb default '{}',
 *   app_version text,
 *   platform    text,
 *   created_at  timestamptz default now()
 * );
 * alter table app_events enable row level security;
 * create policy "anon insert" on app_events for insert with check (true);
 * create index idx_app_events_type on app_events(event_type, created_at desc);
 * create index idx_app_events_device on app_events(device_id, created_at desc);
 *
 * -- 3. Alarmes criados (histórico completo)
 * create table if not exists alarm_logs (
 *   id           uuid primary key default gen_random_uuid(),
 *   device_id    text,
 *   alarm_id     text,
 *   action       text,   -- 'created' | 'updated' | 'deleted' | 'triggered' | 'snoozed' | 'dismissed'
 *   hour         int,
 *   minute       int,
 *   mission_type text,
 *   sound_id     text,
 *   repeat_days  jsonb,
 *   snooze_enabled boolean,
 *   app_version  text,
 *   platform     text,
 *   created_at   timestamptz default now()
 * );
 * alter table alarm_logs enable row level security;
 * create policy "anon insert" on alarm_logs for insert with check (true);
 * create index idx_alarm_logs_action on alarm_logs(action, created_at desc);
 *
 * -- 4. Missões completadas (detalhes)
 * create table if not exists mission_logs (
 *   id           uuid primary key default gen_random_uuid(),
 *   device_id    text,
 *   alarm_id     text,
 *   mission_type text,
 *   duration_sec int,    -- segundos para completar
 *   attempts     int default 1,
 *   success      boolean default true,
 *   app_version  text,
 *   platform     text,
 *   created_at   timestamptz default now()
 * );
 * alter table mission_logs enable row level security;
 * create policy "anon insert" on mission_logs for insert with check (true);
 * create index idx_mission_logs_type on mission_logs(mission_type, created_at desc);
 *
 * -- 5. Erros do app
 * create table if not exists error_logs (
 *   id          uuid primary key default gen_random_uuid(),
 *   device_id   text,
 *   error_code  text,
 *   error_msg   text,
 *   context     jsonb default '{}',
 *   app_version text,
 *   platform    text,
 *   created_at  timestamptz default now()
 * );
 * alter table error_logs enable row level security;
 * create policy "anon insert" on error_logs for insert with check (true);
 *
 * -- 6. Funil de onboarding
 * create table if not exists onboarding_logs (
 *   id          uuid primary key default gen_random_uuid(),
 *   device_id   text,
 *   step        text,    -- ex: 'intro1', 'quiz1', 'perm_ios', 'completed'
 *   completed   boolean default false,
 *   app_version text,
 *   platform    text,
 *   created_at  timestamptz default now()
 * );
 * alter table onboarding_logs enable row level security;
 * create policy "anon insert" on onboarding_logs for insert with check (true);
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import * as Crypto from 'expo-crypto';
import Constants from 'expo-constants';
import { supabase } from './supabase';

// ─── Constantes ───────────────────────────────────────────────────────────────

const DEVICE_ID_KEY     = '@acordapro:device_id_v2';
const SESSION_COUNT_KEY = '@acordapro:session_count';

function getAppVersion(): string {
  return Constants.expoConfig?.version ?? '0.0.0';
}

function getBuildNumber(): string {
  const ios     = Constants.expoConfig?.ios?.buildNumber;
  const android = Constants.expoConfig?.android?.versionCode;
  return String(ios ?? android ?? '0');
}

// ─── Device ID ────────────────────────────────────────────────────────────────

async function getOrCreateDeviceId(): Promise<{ id: string; name: string }> {
  try {
    const cached = await AsyncStorage.getItem(DEVICE_ID_KEY);
    if (cached) return JSON.parse(cached);

    const brand = (Platform as any).constants?.Brand  ?? 'unknown';
    const model = (Platform as any).constants?.Model  ?? 'unknown';
    const osVer = (Platform as any).constants?.Release ?? String(Platform.Version ?? '0');
    const raw   = `${Platform.OS}::${brand}::${model}::${osVer}`;
    const hash  = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, raw);
    const name  = `${Platform.OS} / ${brand} / ${model}`;
    const result = { id: hash, name };
    await AsyncStorage.setItem(DEVICE_ID_KEY, JSON.stringify(result));
    return result;
  } catch {
    const fallback = Math.random().toString(36).slice(2) + Date.now().toString(36);
    return { id: fallback, name: 'unknown' };
  }
}

async function incrementSessionCount(): Promise<number> {
  try {
    const raw  = await AsyncStorage.getItem(SESSION_COUNT_KEY);
    const next = (parseInt(raw ?? '0', 10) || 0) + 1;
    await AsyncStorage.setItem(SESSION_COUNT_KEY, String(next));
    return next;
  } catch { return 1; }
}

function getOsVersion(): string {
  return Platform.OS === 'android'
    ? String((Platform as any).constants?.Release ?? Platform.Version ?? 'unknown')
    : String(Platform.Version ?? 'unknown');
}

function getLocaleAndTimezone(): { locale: string; timezone: string } {
  try {
    const opts = Intl.DateTimeFormat().resolvedOptions();
    return { locale: opts.locale ?? 'unknown', timezone: opts.timeZone ?? 'unknown' };
  } catch { return { locale: 'unknown', timezone: 'unknown' }; }
}

// ─── Tipos ────────────────────────────────────────────────────────────────────

export type EventType =
  | 'app_open'
  | 'alarm_created'
  | 'alarm_updated'
  | 'alarm_deleted'
  | 'alarm_triggered'
  | 'alarm_snoozed'
  | 'alarm_dismissed'
  | 'mission_started'
  | 'mission_completed'
  | 'mission_failed'
  | 'paywall_viewed'
  | 'subscription_started'
  | 'subscription_restored'
  | 'subscription_expired'
  | 'onboarding_step'
  | 'onboarding_completed'
  | 'error'
  | 'camera_permission_granted'
  | 'camera_permission_denied'
  | 'notification_permission_granted'
  | 'notification_permission_denied';

// ─── API pública ──────────────────────────────────────────────────────────────

/**
 * Registra/atualiza sessão. Chamar a cada abertura do app.
 * Substitui trackAppSession antigo — funciona para todos os usuários,
 * não só novos do onboarding.
 */
export async function trackAppOpen(isPro = false): Promise<void> {
  try {
    const { id, name }        = await getOrCreateDeviceId();
    const sessionCount        = await incrementSessionCount();
    const { locale, timezone } = getLocaleAndTimezone();
    const appVersion           = getAppVersion();
    const buildNumber          = getBuildNumber();

    // Upsert na sessão
    await supabase.from('app_sessions').upsert(
      {
        device_id:     id,
        platform:      Platform.OS,
        app_version:   appVersion,
        build_number:  buildNumber,
        device_name:   name,
        os_version:    getOsVersion(),
        locale,
        timezone,
        session_count: sessionCount,
        is_pro:        isPro,
        last_seen:     new Date().toISOString(),
      },
      { onConflict: 'device_id' }
    );

    // Evento separado para facilitar consultas de DAU/MAU
    await supabase.from('app_events').insert({
      device_id:   id,
      event_type:  'app_open',
      metadata:    { session_count: sessionCount, is_pro: isPro, build: buildNumber },
      app_version: appVersion,
      platform:    Platform.OS,
    });
  } catch {}
}

/**
 * Evento genérico. Use para qualquer coisa não coberta pelos métodos específicos.
 */
export async function trackEvent(
  eventType: EventType,
  metadata: Record<string, unknown> = {}
): Promise<void> {
  try {
    const { id }     = await getOrCreateDeviceId();
    const appVersion = getAppVersion();
    await supabase.from('app_events').insert({
      device_id:   id,
      event_type:  eventType,
      metadata,
      app_version: appVersion,
      platform:    Platform.OS,
    });
  } catch {}
}

/**
 * Log de alarme (criado, atualizado, deletado, disparado, etc.)
 */
export async function trackAlarm(
  action: 'created' | 'updated' | 'deleted' | 'triggered' | 'snoozed' | 'dismissed',
  alarm: {
    id: string;
    hour: number;
    minute: number;
    mission?: string;
    sound?: string;
    repeatDays?: number[];
    snoozeEnabled?: boolean;
  }
): Promise<void> {
  try {
    const { id: deviceId } = await getOrCreateDeviceId();
    await supabase.from('alarm_logs').insert({
      device_id:     deviceId,
      alarm_id:      alarm.id,
      action,
      hour:          alarm.hour,
      minute:        alarm.minute,
      mission_type:  alarm.mission ?? 'none',
      sound_id:      alarm.sound ?? 'default',
      repeat_days:   alarm.repeatDays ?? [],
      snooze_enabled: alarm.snoozeEnabled ?? false,
      app_version:   getAppVersion(),
      platform:      Platform.OS,
    });
  } catch {}
}

/**
 * Log de missão completa ou falhada.
 */
export async function trackMission(opts: {
  alarmId: string;
  missionType: string;
  success: boolean;
  durationSec?: number;
  attempts?: number;
}): Promise<void> {
  try {
    const { id: deviceId } = await getOrCreateDeviceId();
    await supabase.from('mission_logs').insert({
      device_id:    deviceId,
      alarm_id:     opts.alarmId,
      mission_type: opts.missionType,
      duration_sec: opts.durationSec ?? 0,
      attempts:     opts.attempts ?? 1,
      success:      opts.success,
      app_version:  getAppVersion(),
      platform:     Platform.OS,
    });
  } catch {}
}

/**
 * Log de erro — para rastrear crashes e problemas silenciosos.
 */
export async function trackError(
  errorCode: string,
  errorMsg: string,
  context: Record<string, unknown> = {}
): Promise<void> {
  try {
    const { id: deviceId } = await getOrCreateDeviceId();
    await supabase.from('error_logs').insert({
      device_id:   deviceId,
      error_code:  errorCode,
      error_msg:   errorMsg.slice(0, 500), // limita tamanho
      context,
      app_version: getAppVersion(),
      platform:    Platform.OS,
    });
  } catch {}
}

/**
 * Log de passo do onboarding.
 */
export async function trackOnboarding(step: string, completed = false): Promise<void> {
  try {
    const { id: deviceId } = await getOrCreateDeviceId();
    await supabase.from('onboarding_logs').insert({
      device_id:   deviceId,
      step,
      completed,
      app_version: getAppVersion(),
      platform:    Platform.OS,
    });
  } catch {}
}

/**
 * @deprecated Use trackAppOpen() — mantido para compatibilidade com código antigo
 */
export async function trackAppSession(): Promise<void> {
  await trackAppOpen();
}
