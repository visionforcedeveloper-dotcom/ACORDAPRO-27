/**
 * trialService.ts
 *
 * Regras de acesso do AcordaPro:
 *
 * - Usuario FREE: pode visualizar o app, mas nao pode ativar ou salvar alarmes.
 *   Qualquer tentativa de ativar/salvar abre o paywall.
 *
 * - Apos 3 dias de uso sem assinar: paywall aparece automaticamente ao abrir o app.
 *
 * - Usuario PRO (assinatura ativa via RevenueCat): acesso total.
 *
 * DEMO_MODE = true → app totalmente desbloqueado (para gravacoes/demos).
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import Purchases from 'react-native-purchases';

// ─── Modo demo ──────────────────────────────────────────────────────────────
// true  = app 100% desbloqueado (gravacoes, screenshots, demos)
// false = comportamento normal com paywall
const DEMO_MODE = false;
// ────────────────────────────────────────────────────────────────────────────

const INSTALL_DATE_KEY = '@acordapro:install_date';
const DAYS_BEFORE_FORCED_PAYWALL = 3; // dias ate exibir paywall automatico

// Registra a data de instalacao (chamado uma vez no onboarding)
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

export async function getDaysSinceInstall(): Promise<number> {
  if (DEMO_MODE) return 0;
  const installDate = await getInstallDate();
  if (!installDate) return 0;
  return (Date.now() - installDate.getTime()) / (1000 * 60 * 60 * 24);
}

// Verifica se o usuario tem assinatura ativa no RevenueCat
export async function isUserPro(): Promise<boolean> {
  if (DEMO_MODE) return true;
  try {
    // Verificar flag de simulacao (usado no paywall de teste)
    const mockPro = await AsyncStorage.getItem('@acordapro:is_pro');
    if (mockPro === 'true') return true;
  } catch {}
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

/**
 * Retorna true se o usuario pode ativar/salvar alarmes.
 * Apenas usuarios com assinatura PRO ativa podem.
 * Usuarios FREE sempre veem o paywall ao tentar usar funcionalidades pagas.
 */
export async function hasAccess(): Promise<boolean> {
  if (DEMO_MODE) return true;
  try {
    return await isUserPro();
  } catch { return false; }
}

/**
 * Retorna true se deve exibir o paywall automaticamente ao abrir o app.
 * Isso acontece apos 3 dias de uso sem assinatura.
 */
export async function shouldShowPaywall(): Promise<boolean> {
  if (DEMO_MODE) return false;
  try {
    const [days, pro] = await Promise.all([getDaysSinceInstall(), isUserPro()]);
    return days >= DAYS_BEFORE_FORCED_PAYWALL && !pro;
  } catch { return false; }
}
