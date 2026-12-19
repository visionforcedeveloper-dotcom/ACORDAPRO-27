/**
 * VolumeSlider — slider de volume funcional
 * - PanResponder captura antes do ScrollView pai
 * - current.ref atualizado no Grant (captura posição real ao iniciar)
 * - Feedback visual imediato durante o arraste
 * - onChange é chamado no release E aplica o volume no player nativo iOS
 */
import { View, Text, StyleSheet, PanResponder, Platform } from 'react-native';
import { useRef, useState } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { colors, spacing } from '../theme';
import { setAlarmVolume } from '../services/soundService';

interface Props {
  value: number;       // 0–1
  onChange: (v: number) => void;
}

export default function VolumeSlider({ value, onChange }: Props) {
  const [pct, setPct]       = useState(Math.round(value * 100));
  const [width, setWidth]   = useState(260);
  // startX: posição X do toque inicial dentro do track
  const startX  = useRef(0);
  // startPct: porcentagem no momento do Grant
  const startPct = useRef(pct);

  const pan = useRef(
    PanResponder.create({
      // Captura imediatamente — não deixa o ScrollView roubar
      onStartShouldSetPanResponder:        () => true,
      onStartShouldSetPanResponderCapture: () => true,
      onMoveShouldSetPanResponder:         (_, g) => Math.abs(g.dx) > 2,
      onMoveShouldSetPanResponderCapture:  (_, g) => Math.abs(g.dx) > 2,
      onPanResponderTerminationRequest:    () => false,

      onPanResponderGrant: (e) => {
        // Captura a posição do toque relativa ao início do track
        // pageX - offset do track dá a posição dentro do track
        startX.current   = e.nativeEvent.locationX;
        startPct.current = pct;
      },

      onPanResponderMove: (_, g) => {
        // delta em pixels / largura do track = delta em porcentagem
        const delta = (g.dx / width) * 100;
        const next  = Math.round(Math.max(0, Math.min(100, startPct.current + delta)));
        setPct(next);
      },

      onPanResponderRelease: (_, g) => {
        const delta = (g.dx / width) * 100;
        const next  = Math.round(Math.max(0, Math.min(100, startPct.current + delta)));
        setPct(next);
        startPct.current = next;
        onChange(next / 100);
        // Aplica volume real no player nativo (iOS AVAudioPlayer / expo-av)
        setAlarmVolume(next / 100).catch(() => {});
      },
    })
  ).current;

  const icon: React.ComponentProps<typeof Ionicons>['name'] =
    pct === 0 ? 'volume-mute-outline' :
    pct < 50  ? 'volume-low-outline'  :
                'volume-high-outline';

  return (
    <View style={s.row}>
      <Ionicons name={icon} size={18} color={colors.textMuted} />

      {/* Track — área de toque */}
      <View
        style={s.track}
        onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
        {...pan.panHandlers}
      >
        {/* Barra preenchida */}
        <View style={[s.fill, { width: `${pct}%` }]} />
        {/* Thumb */}
        <View style={[s.thumb, { left: `${pct}%`, marginLeft: -10 }]} />
      </View>

      <Text style={s.pct}>{pct}%</Text>
    </View>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  track: {
    flex: 1, height: 4,
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderRadius: 2,
    position: 'relative',
    justifyContent: 'center',
  },
  fill: {
    position: 'absolute', left: 0, height: 4,
    backgroundColor: colors.primary, borderRadius: 2,
  },
  thumb: {
    position: 'absolute',
    width: 22, height: 22, borderRadius: 11,
    backgroundColor: '#fff',
    top: -9,
    elevation: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 3,
  },
  pct: {
    fontSize: 13, fontWeight: '600',
    color: colors.primary,
    width: 36, textAlign: 'right',
  },
});
