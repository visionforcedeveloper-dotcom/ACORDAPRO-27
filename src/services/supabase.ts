import { createClient, SupabaseClient } from '@supabase/supabase-js';
import AsyncStorage from '@react-native-async-storage/async-storage';

const SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL ?? '';
const SUPABASE_ANON_KEY = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '';

// Cria um cliente mock para evitar crash quando as variáveis não estão disponíveis
function createMockClient(): SupabaseClient {
  return {
    auth: {
      getUser: async () => ({ data: { user: null }, error: null }),
      getSession: async () => ({ data: { session: null }, error: null }),
      setSession: async () => {},
      signOut: async () => {},
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }),
    },
    storage: { from: () => ({ list: async () => ({ data: [], error: null }), getPublicUrl: () => ({ data: { publicUrl: '' } }) }) },
  } as any;
}

export const supabase: SupabaseClient = SUPABASE_URL && SUPABASE_ANON_KEY
  ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: {
        // Persiste tokens entre sessões usando AsyncStorage
        storage: AsyncStorage,
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: false,
      },
    })
  : createMockClient();

const VIDEO_EXTS = ['mp4', 'mov', 'avi', 'mkv', 'webm', 'm4v'];

export interface MediaItem {
  name: string;
  url: string;
  type: 'video' | 'image';
}

export type VideoItem = MediaItem;

export async function listVideos(bucket: string, folder = ''): Promise<MediaItem[]> {
  const { data, error } = await supabase.storage.from(bucket).list(folder, {
    limit: 100,
    sortBy: { column: 'name', order: 'asc' },
  });

  if (error || !data) return [];

  const files: MediaItem[] = [];

  for (const item of data) {
    if (!item.name || item.name.startsWith('.')) continue;

    const path = folder ? `${folder}/${item.name}` : item.name;

    if (!item.metadata) {
      const nested = await listVideos(bucket, path);
      files.push(...nested);
    } else {
      const ext = item.name.split('.').pop()?.toLowerCase() ?? '';
      const type: 'video' | 'image' = VIDEO_EXTS.includes(ext) ? 'video' : 'image';
      const { data: urlData } = supabase.storage.from(bucket).getPublicUrl(path);
      files.push({
        name: item.name.replace(/\.[^.]+$/, '').replace(/_/g, ' '),
        url: urlData.publicUrl,
        type,
      });
    }
  }

  return files;
}
