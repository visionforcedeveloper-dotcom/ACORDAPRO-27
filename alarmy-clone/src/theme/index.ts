export const colors = {
  // Fundo puro preto estilo iOS
  background: '#000000',
  surface: '#0c0c0e',
  card: '#1c1c1e',
  cardElevated: '#2c2c2e',
  separator: '#38383a',

  // Azul iOS
  primary: '#0a84ff',
  primaryLight: '#409cff',
  primaryDim: '#0a84ff22',

  // Cores de status
  accent: '#64d2ff',
  success: '#30d158',
  warning: '#ffd60a',
  danger: '#ff453a',

  // Tipografia
  textPrimary: '#ffffff',
  textSecondary: '#ebebf5cc',   // 80% white
  textMuted: '#ebebf54d',       // 30% white
  textTertiary: '#ebebf528',    // 16% white

  // Bordas
  border: '#38383a',
  borderLight: '#48484a',
};

export const spacing = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 36,
};

export const radius = {
  sm: 10,
  md: 14,
  lg: 20,
  xl: 28,
  full: 999,
};

export const lightColors = {
  background: '#f2f2f7',
  surface: '#ffffff',
  card: '#ffffff',
  cardElevated: '#e5e5ea',
  separator: '#c6c6c8',
  primary: '#0a84ff',
  primaryLight: '#409cff',
  primaryDim: '#0a84ff22',
  accent: '#64d2ff',
  success: '#30d158',
  warning: '#ffd60a',
  danger: '#ff453a',
  textPrimary: '#000000',
  textSecondary: '#3c3c4399',
  textMuted: '#3c3c434d',
  textTertiary: '#3c3c4328',
  border: '#c6c6c8',
  borderLight: '#d1d1d6',
};

// Hook para obter as cores baseado no modo
import { useThemeStore } from '../store/themeStore';

export function useColors() {
  const darkMode = useThemeStore((s) => s.darkMode);
  return darkMode ? colors : lightColors;
}

// ─── Fontes Inter ─────────────────────────────────────────────────────────────
// Uso: fontFamily: fonts.light / regular / medium / semibold / bold / extrabold
export const fonts = {
  light:    'Inter_300Light',
  regular:  'Inter_400Regular',
  medium:   'Inter_500Medium',
  semibold: 'Inter_600SemiBold',
  bold:     'Inter_700Bold',
  extrabold:'Inter_800ExtraBold',

  // Nunito — mais arredondada, cara de app/gamificação
  nRegular:  'Nunito_400Regular',
  nSemibold: 'Nunito_600SemiBold',
  nBold:     'Nunito_700Bold',
  nExtrabold:'Nunito_800ExtraBold',
  nBlack:    'Nunito_900Black',
};
