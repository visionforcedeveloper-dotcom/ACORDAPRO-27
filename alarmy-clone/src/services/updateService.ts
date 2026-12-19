/**
 * updateService.ts
 *
 * Verifica se a versão instalada do app é menor que a versão mínima
 * configurada no Supabase. Se for, exibe modal bloqueante obrigando o update.
 *
 * Tabela Supabase necessária (executar no SQL Editor):
 *
 * create table if not exists app_config (
 *   key   text primary key,
 *   value text not null
 * );
 * alter table app_config enable row level security;
 * create policy "allow anon select" on app_config
 *   for select using (true);
 *
 * -- Inserir versões mínimas (atualizar manualmente quando necessário):
 * insert into app_config (key, value) values
 *   ('min_version_android', '3.7.2'),
 *   ('min_version_ios',     '3.7.2'),
 *   ('store_url_android',   'https://play.google.com/store/apps/details?id=com.acordapro.app'),
 *   ('store_url_ios',       'https://apps.apple.com/app/id6803535936')
 * on conflict (key) do nothing;
 */

import { Platform } from 'react-native';
import Constants from 'expo-constants';
import { supabase } from './supabase';

export interface UpdateInfo {
  required: boolean;
  storeUrl: string;
  currentVersion: string;
  minVersion: string;
}

/**
 * Compara duas versões semânticas. Retorna:
 *  -1 se a < b
 *   0 se a === b
 *   1 se a > b
 */
function compareVersions(a: string, b: string): number {
  const pa = a.split('.').map(Number);
  const pb = b.split('.').map(Number);
  const len = Math.max(pa.length, pb.length);
  for (let i = 0; i < len; i++) {
    const na = pa[i] ?? 0;
    const nb = pb[i] ?? 0;
    if (na < nb) return -1;
    if (na > nb) return  1;
  }
  return 0;
}

/**
 * Busca configuração de versão no Supabase e compara com a versão instalada.
 * Retorna UpdateInfo indicando se atualização é obrigatória.
 * Em caso de erro de rede, retorna required: false para não bloquear o app.
 */
export async function checkForUpdate(): Promise<UpdateInfo> {
  const currentVersion: string =
    Constants.expoConfig?.version ?? '0.0.0';

  const platform = Platform.OS === 'ios' ? 'ios' : 'android';
  const minKey   = `min_version_${platform}`;
  const urlKey   = `store_url_${platform}`;

  const fallbackUrl = platform === 'ios'
    ? 'https://apps.apple.com/app/id6803535936'
    : 'https://play.google.com/store/apps/details?id=com.acordapro.app';

  try {
    const { data, error } = await supabase
      .from('app_config')
      .select('key, value')
      .in('key', [minKey, urlKey]);

    if (error || !data) {
      return { required: false, storeUrl: fallbackUrl, currentVersion, minVersion: currentVersion };
    }

    const map: Record<string, string> = {};
    for (const row of data) map[row.key] = row.value;

    const minVersion = map[minKey] ?? currentVersion;
    const storeUrl   = map[urlKey]  ?? fallbackUrl;

    const required = compareVersions(currentVersion, minVersion) < 0;

    return { required, storeUrl, currentVersion, minVersion };
  } catch {
    // Falha silenciosa — nunca bloqueia o app por problema de rede
    return { required: false, storeUrl: fallbackUrl, currentVersion, minVersion: currentVersion };
  }
}
