/**
 * notificationService.ts
 *
 * Gerencia notificações locais de re-engajamento, alarmes desativados,
 * trial/assinatura e gamificação.
 *
 * Todas as notificações são locais (expo-notifications) — não requerem
 * servidor backend.
 */

import * as Notifications from 'expo-notifications';
import AsyncStorage from '@react-native-async-storage/async-storage';

// ─── Chaves de storage ─────────────────────────────────────────────────────
const LAST_OPEN_KEY       = '@acordapro:last_open';
const TRIAL_NOTIF_KEY     = '@acordapro:trial_notif_scheduled';
const REENGAGEMENT_ID_KEY = '@acordapro:reengagement_notif_id';

// ─── IDs de categoria de notificação ─────────────────────────────────────────
const NOTIF_IDS = {
  REENGAGEMENT_12H:  'reengagement_12h',
  REENGAGEMENT_24H:  'reengagement_24h',
  REENGAGEMENT_48H:  'reengagement_48h',
  DISABLED_ALARM:    'disabled_alarm',
  TRIAL_EXPIRING:    'trial_expiring',
  TRIAL_EXPIRED:     'trial_expired',
  STREAK_RISK:       'streak_risk',
  STREAK_ACHIEVED:   'streak_achieved',
};

// ─── Mensagens variadas para evitar repetição ─────────────────────────────────
const REENGAGEMENT_12H = [
  { title: '⏰ Lembrete de amanhã', body: 'Seu alarme de amanhã está configurado?' },
  { title: '🌙 Boa noite!', body: 'Já configurou o horário de amanhã?' },
  { title: '🔔 AcordaPro', body: 'Não esqueça de programar seu alarme para amanhã!' },
];

const REENGAGEMENT_24H = [
  { title: '🔥 Sua sequência está em risco!', body: 'Você não abriu o app hoje. Volte para manter sua streak!' },
  { title: '😴 Sentimos sua falta', body: 'Que horas você quer acordar amanhã?' },
  { title: '🐓 Seu galo está esperando', body: 'Configure seu alarme e mantenha a disciplina!' },
];

const REENGAGEMENT_48H = [
  { title: '💪 Hora de voltar!', body: 'Sua sequência acabou. Recomeça hoje — cada dia conta!' },
  { title: '🎯 Novo começo', body: 'Esqueceu de nós? Volte e recomece sua sequência agora!' },
  { title: '⚡ AcordaPro te espera', body: 'Que tal programar um alarme para amanhã cedo?' },
];

function pickRandom<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

// ─── Configuração inicial ─────────────────────────────────────────────────────

export function setupNotificationHandler() {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowAlert: true,
      shouldPlaySound: false,
      shouldSetBadge: false,
    }),
  });
}

// ─── Re-engajamento ───────────────────────────────────────────────────────────

/**
 * Chama ao abrir o app.
 * - Salva o timestamp de abertura
 * - Cancela notificações de re-engajamento anteriores
 * - Agenda novas para 12h, 24h e 48h à frente
 */
export async function onAppOpen(): Promise<void> {
  try {
    await AsyncStorage.setItem(LAST_OPEN_KEY, new Date().toISOString());

    // Cancela notificações de re-engajamento anteriores
    await cancelReengagementNotifications();

    // Agenda novas notificações de re-engajamento
    const ids: string[] = [];

    // 12h
    const msg12 = pickRandom(REENGAGEMENT_12H);
    const id12 = await Notifications.scheduleNotificationAsync({
      identifier: NOTIF_IDS.REENGAGEMENT_12H,
      content: { title: msg12.title, body: msg12.body, data: { type: 'reengagement' } },
      trigger: { seconds: 12 * 60 * 60, repeats: false },
    });
    ids.push(id12);

    // 24h
    const msg24 = pickRandom(REENGAGEMENT_24H);
    const id24 = await Notifications.scheduleNotificationAsync({
      identifier: NOTIF_IDS.REENGAGEMENT_24H,
      content: { title: msg24.title, body: msg24.body, data: { type: 'reengagement' } },
      trigger: { seconds: 24 * 60 * 60, repeats: false },
    });
    ids.push(id24);

    // 48h
    const msg48 = pickRandom(REENGAGEMENT_48H);
    const id48 = await Notifications.scheduleNotificationAsync({
      identifier: NOTIF_IDS.REENGAGEMENT_48H,
      content: { title: msg48.title, body: msg48.body, data: { type: 'reengagement' } },
      trigger: { seconds: 48 * 60 * 60, repeats: false },
    });
    ids.push(id48);

    await AsyncStorage.setItem(REENGAGEMENT_ID_KEY, JSON.stringify(ids));

    // Notificação de streak em risco às 22h (se hoje ainda não completou)
    await scheduleStreakRiskNotification();

  } catch (e) {
    // Silencioso — não bloqueia o app
    console.warn('[notificationService] onAppOpen error:', e);
  }
}

async function cancelReengagementNotifications(): Promise<void> {
  try {
    const stored = await AsyncStorage.getItem(REENGAGEMENT_ID_KEY);
    if (stored) {
      const ids: string[] = JSON.parse(stored);
      await Promise.all(ids.map(id => Notifications.cancelScheduledNotificationAsync(id).catch(() => {})));
    }
    // Também tenta cancelar por identifier (caso tenha mudado)
    await Notifications.cancelScheduledNotificationAsync(NOTIF_IDS.REENGAGEMENT_12H).catch(() => {});
    await Notifications.cancelScheduledNotificationAsync(NOTIF_IDS.REENGAGEMENT_24H).catch(() => {});
    await Notifications.cancelScheduledNotificationAsync(NOTIF_IDS.REENGAGEMENT_48H).catch(() => {});
  } catch {}
}

// ─── Streak em risco ──────────────────────────────────────────────────────────

/**
 * Agenda notificação às 22h do dia atual se o usuário não abriu o app à tarde.
 * "Sua sequência está em risco! Lembre de programar o alarme de amanhã."
 */
async function scheduleStreakRiskNotification(): Promise<void> {
  try {
    const now   = new Date();
    const target = new Date();
    target.setHours(22, 0, 0, 0);

    // Se já passou das 22h, não agenda para hoje
    if (target <= now) return;

    const secondsUntil = Math.floor((target.getTime() - now.getTime()) / 1000);

    await Notifications.cancelScheduledNotificationAsync(NOTIF_IDS.STREAK_RISK).catch(() => {});
    await Notifications.scheduleNotificationAsync({
      identifier: NOTIF_IDS.STREAK_RISK,
      content: {
        title: '🔥 Não quebre sua sequência!',
        body: 'Já programou seu alarme para amanhã? Mantenha sua streak!',
        data: { type: 'streak_risk' },
      },
      trigger: { seconds: secondsUntil, repeats: false },
    });
  } catch {}
}

// ─── Alarme desativado ────────────────────────────────────────────────────────

/**
 * Chama quando um alarme é criado/editado com enabled = false.
 * Agenda notificação 1h depois lembrando que o alarme está desligado.
 */
export async function scheduleDisabledAlarmNotification(
  hour: number,
  minute: number,
  label: string
): Promise<void> {
  try {
    const timeStr = `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
    const name    = label.trim() || `alarme das ${timeStr}`;

    await Notifications.cancelScheduledNotificationAsync(NOTIF_IDS.DISABLED_ALARM).catch(() => {});
    await Notifications.scheduleNotificationAsync({
      identifier: NOTIF_IDS.DISABLED_ALARM,
      content: {
        title: '⚠️ Alarme desativado',
        body: `Seu ${name} está desligado. Toque para ativar e garantir que você acorde no horário.`,
        data: { type: 'disabled_alarm', hour, minute },
      },
      trigger: { seconds: 60 * 60, repeats: false }, // 1h
    });
  } catch {}
}

/**
 * Cancela a notificação de alarme desativado (chama ao ativar o alarme).
 */
export async function cancelDisabledAlarmNotification(): Promise<void> {
  await Notifications.cancelScheduledNotificationAsync(NOTIF_IDS.DISABLED_ALARM).catch(() => {});
}

// ─── Trial / Assinatura ───────────────────────────────────────────────────────

/**
 * Chama ao iniciar o trial (primeiro uso do app).
 * Agenda notificações de expiração.
 */
export async function scheduleTrialNotifications(installDate: Date): Promise<void> {
  try {
    const alreadyScheduled = await AsyncStorage.getItem(TRIAL_NOTIF_KEY);
    if (alreadyScheduled === 'true') return; // Só agenda uma vez

    const now       = Date.now();
    const installed = installDate.getTime();

    // 24h antes do trial expirar (72h - 24h = 48h após instalação)
    const warn48h = new Date(installed + 48 * 60 * 60 * 1000);
    if (warn48h.getTime() > now) {
      const secsWarn = Math.floor((warn48h.getTime() - now) / 1000);
      await Notifications.scheduleNotificationAsync({
        identifier: NOTIF_IDS.TRIAL_EXPIRING,
        content: {
          title: '⏳ Seu trial expira em 24 horas',
          body: 'Assine agora para continuar acordando com disciplina. Plano anual com melhor custo-benefício!',
          data: { type: 'trial_expiring' },
        },
        trigger: { seconds: secsWarn, repeats: false },
      });
    }

    // No momento da expiração (72h após instalação)
    const expire72h = new Date(installed + 72 * 60 * 60 * 1000);
    if (expire72h.getTime() > now) {
      const secsExpire = Math.floor((expire72h.getTime() - now) / 1000);
      await Notifications.scheduleNotificationAsync({
        identifier: NOTIF_IDS.TRIAL_EXPIRED,
        content: {
          title: '🔒 Seu período gratuito acabou',
          body: 'Assine o AcordaPro Premium e continue sua jornada de disciplina!',
          data: { type: 'trial_expired' },
        },
        trigger: { seconds: secsExpire, repeats: false },
      });
    }

    await AsyncStorage.setItem(TRIAL_NOTIF_KEY, 'true');
  } catch {}
}

// ─── Gamificação / Conquistas ─────────────────────────────────────────────────

/**
 * Envia notificação imediata de conquista (streak atingido, XP, etc).
 */
export async function notifyAchievement(title: string, body: string): Promise<void> {
  try {
    await Notifications.scheduleNotificationAsync({
      identifier: NOTIF_IDS.STREAK_ACHIEVED,
      content: { title, body, data: { type: 'achievement' } },
      trigger: { seconds: 2, repeats: false }, // pequeno delay para não sobrecarregar
    });
  } catch {}
}

/**
 * Verifica marcos de streak e notifica se atingiu.
 */
export async function checkStreakMilestone(missionCount: number): Promise<void> {
  const milestones: Record<number, { title: string; body: string }> = {
    7:   { title: '🏆 7 dias seguidos!',  body: 'Incrível! Uma semana completa acordando no horário. +500 XP!' },
    30:  { title: '🌟 30 dias seguidos!', body: 'Um mês inteiro de disciplina. Você é imparável! +2000 XP!' },
    100: { title: '👑 100 dias!',          body: 'Lenda! 100 dias de sequência. Você conquistou o Elite! +5000 XP!' },
  };

  const milestone = milestones[missionCount];
  if (milestone) {
    await notifyAchievement(milestone.title, milestone.body);
  }
}
