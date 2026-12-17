/**
 * trialService.ts
 *
 * Controla o período gratuito do AcordaPro.
 *
 * DEMO_MODE = true → app totalmente desbloqueado (para gravações/demos).
 * DEMO_MODE = false → comportamento normal com paywall.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import Purchases from 'react-native-purchases';

// ─── Modo demo ─────────────────────────────────────────────────────────────
// true  = app 100% desbloqueado (para gravações, screenshots, demos)
// false = comportamento normal com trial de 24h e paywall
const DEMO_MODE = false;
// ───────────────────────────────────────────────────────────────────────────

const INSTALL_DATE_KEY  = '@acordapro:install_date';
const TRIAL_HOURS       = 72; // 3 dias grátis

export async function initTrialTracking(): Promise<void> {
  if (DEMO_MODE) return;
  try {
    const existing = await AsyncStorage.getItem(INSTALL_DATE_KEY);
    if (!existing) {
      await AsyncStorage.setItem(INSTALL_DATE_KEY, new Date().toISOString());
    }
  } catch {}
}

export async function getInstallDate(): Promise<Date | null> {
  if (DEMO_MODE) return new Date();
  try {
    const raw = await AsyncStorage.getItem(INSTALL_DATE_KEY);
    return raw ? new Date(raw) : null;
  } catch { return null; }
}

export async function getHoursSinceInstall(): Promise<number> {
  if (DEMO_MODE) return 0;
  const installDate = await getInstallDate();
  if (!installDate) return 0;
  return (Date.now() - installDate.getTime()) / (1000 * 60 * 60);
}

export async function isTrialExpired(): Promise<boolean> {
  if (DEMO_MODE) return false;
  const hours = await getHoursSinceInstall();
  return hours >= TRIAL_HOURS;
}

export async function isUserPro(): Promise<boolean> {
  if (DEMO_MODE) return true;
  try {
    const info = await Purchases.getCustomerInfo();
    const active = info.entitlements.active;
    return (
      active['pro'] !== undefined ||
      active['Pro Access'] !== undefined ||
      active['pro_access'] !== undefined ||
      Object.keys(active).length > 0
    );
  } catch { return false; }
}

export async function shouldShowPaywall(): Promise<boolean> {
  if (DEMO_MODE) return false;
  try {
    const [expired, pro] = await Promise.all([isTrialExpired(), isUserPro()]);
    return expired && !pro;
  } catch { return false; }
}

/**
 * Retorna true se o usuário tem acesso (trial ativo ou assinatura PRO).
 * Use esta função para bloquear funcionalidades pagas.
 */
export async function hasAccess(): Promise<boolean> {
  if (DEMO_MODE) return true;
  try {
    const [expired, pro] = await Promise.all([isTrialExpired(), isUserPro()]);
    return !expired || pro;
  } catch { return true; }
}
