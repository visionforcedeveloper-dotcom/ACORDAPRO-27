/**
 * AppText — substituto do Text nativo com fonte Inter aplicada por padrão.
 *
 * Uso: importe AppText em vez de Text do react-native.
 * A fontFamily é aplicada automaticamente baseada no fontWeight:
 *   - '200'/'300'/light  → Inter_300Light
 *   - default/400/normal → Inter_400Regular
 *   - '500'/medium       → Inter_500Medium
 *   - '600'/semibold     → Inter_600SemiBold
 *   - '700'/bold         → Inter_700Bold
 *   - '800'/extrabold    → Inter_800ExtraBold
 */
import React from 'react';
import { Text, TextProps, StyleSheet } from 'react-native';

function resolveFontFamily(weight?: string | number): string {
  const w = String(weight ?? '400');
  if (w === '800' || w === '900') return 'Inter_800ExtraBold';
  if (w === '700' || w === 'bold') return 'Inter_700Bold';
  if (w === '600' || w === 'semibold') return 'Inter_600SemiBold';
  if (w === '500' || w === 'medium') return 'Inter_500Medium';
  if (w === '300' || w === '200' || w === '100' || w === 'light') return 'Inter_300Light';
  return 'Inter_400Regular';
}

export default function AppText({ style, ...props }: TextProps) {
  // Achata o estilo para ler o fontWeight
  const flat = StyleSheet.flatten(style) ?? {};
  const fontWeight = flat.fontWeight;
  // Se já tem fontFamily explícito, respeita — senão, deriva do fontWeight
  const fontFamily = flat.fontFamily ?? resolveFontFamily(fontWeight as string);

  return (
    <Text
      {...props}
      style={[{ fontFamily }, style]}
    />
  );
}
