/**
 * purchaseService.ts
 *
 * Serviço de assinaturas via RevenueCat.
 * - iOS:     appl_dHHYXsmCMXhnMsfuloTpjhIFTRJ
 * - Android: goog_eViAeRZhPfxBVGZgcrqxHjzQrtN
 */

import { Platform } from 'react-native';
import Purchases, {
  LOG_LEVEL,
  type CustomerInfo,
  type PurchasesOffering,
} from 'react-native-purchases';

const IOS_KEY     = 'appl_dHHYXsmCMXhnMsfuloTpjhIFTRJ';
const ANDROID_KEY = 'goog_eViAeRZhPfxBVGZgcrqxHjzQrtN';

// Entitlement configurado no RevenueCat dashboard
export const PRO_ENTITLEMENT = 'pro';

// ── Inicialização ─────────────────────────────────────────────────────────────
export function initPurchases(userId?: string) {
  const apiKey = Platform.OS === 'ios' ? IOS_KEY : ANDROID_KEY;
  Purchases.setLogLevel(LOG_LEVEL.ERROR);
  Purchases.configure({ apiKey, appUserID: userId ?? null });
}

// ── Verificar se usuário tem PRO ──────────────────────────────────────────────
export async function isPro(): Promise<boolean> {
  try {
    const info: CustomerInfo = await Purchases.getCustomerInfo();
    return info.entitlements.active[PRO_ENTITLEMENT] !== undefined;
  } catch {
    return false;
  }
}

// ── Buscar oferta atual ───────────────────────────────────────────────────────
export async function getCurrentOffering(): Promise<PurchasesOffering | null> {
  try {
    const offerings = await Purchases.getOfferings();
    return offerings.current ?? null;
  } catch {
    return null;
  }
}

// ── Restaurar compras ─────────────────────────────────────────────────────────
export async function restorePurchases(): Promise<boolean> {
  try {
    const info = await Purchases.restorePurchases();
    return info.entitlements.active[PRO_ENTITLEMENT] !== undefined;
  } catch {
    return false;
  }
}

// ── Info do cliente ───────────────────────────────────────────────────────────
export async function getCustomerInfo(): Promise<CustomerInfo | null> {
  try {
    return await Purchases.getCustomerInfo();
  } catch {
    return null;
  }
}
