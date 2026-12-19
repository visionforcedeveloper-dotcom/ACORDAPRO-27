/**
 * TimePicker — design premium
 *
 * Visual inspirado no picker nativo do iOS:
 * - Sem fundo sólido bloqueado — integrado à tela
 * - Número selecionado grande e brilhante
 * - Gradiente suave desbotando nas bordas
 * - Linha fina de seleção estilo iOS
 * - Separador moderno com dois dots
 * - Fonte Inter em todos os números
 */
import {
  View, Text, StyleSheet, PanResponder, Animated,
} from 'react-native';
import { useRef, useEffect } from 'react';
import * as Haptics from 'expo-haptics';
import { fonts } from '../theme';

const ITEM_H  = 60;
const VISIBLE = 5;
const DRUM_H  = ITEM_H * VISIBLE;
const CENTER  = Math.floor(VISIBLE / 2);

function clamp(v: number, min: number, max: number) {
  return Math.max(min, Math.min(max, v));
}

// Interpolação de opacidade pelo dist do centro
function opacityForDist(dist: number): number {
  if (dist === 0) return 1;
  if (dist === 1) return 0.38;
  if (dist === 2) return 0.14;
  return 0.05;
}

function scaleForDist(dist: number): number {
  if (dist === 0) return 1;
  if (dist === 1) return 0.72;
  return 0.56;
}

function fontSizeForDist(dist: number): number {
  if (dist === 0) return 52;
  if (dist === 1) return 34;
  return 26;
}

function Drum({
  values, selected, onChange, onScrollBegin, onScrollEnd,
}: {
  values: string[];
  selected: number;
  onChange: (v: number) => void;
  onScrollBegin?: () => void;
  onScrollEnd?: () => void;
}) {
  const MAX_Y = 0;
  const MIN_Y = -(values.length - 1) * ITEM_H;

  const initialY    = -selected * ITEM_H;
  const offset      = useRef(new Animated.Value(initialY)).current;
  const currentY    = useRef(initialY);
  const lastEmitted = useRef(selected);
  const isDragging  = useRef(false);
  const anim        = useRef<Animated.CompositeAnimation | null>(null);
  const centerOffset = useRef(new Animated.Value(CENTER * ITEM_H)).current;

  const yToIndex = (y: number) => clamp(Math.round(-y / ITEM_H), 0, values.length - 1);

  const snapTo = (y: number, vy = 0) => {
    anim.current?.stop();
    const inertia   = vy * ITEM_H * 0.28;
    const projected = clamp(y - inertia, MIN_Y, MAX_Y);
    const index     = yToIndex(projected);
    const targetY   = -index * ITEM_H;

    anim.current = Animated.spring(offset, {
      toValue: targetY,
      useNativeDriver: true,
      damping: 32, stiffness: 360, mass: 0.7,
    });
    anim.current.start(({ finished }) => {
      if (!finished) return;
      currentY.current   = targetY;
      isDragging.current = false;
      onScrollEnd?.();
      if (index !== lastEmitted.current) {
        lastEmitted.current = index;
        onChange(index);
      }
    });
  };

  useEffect(() => {
    if (isDragging.current) return;
    const target = -selected * ITEM_H;
    if (Math.abs(currentY.current - target) < 1) return;
    anim.current?.stop();
    Animated.spring(offset, {
      toValue: target, useNativeDriver: true,
      damping: 32, stiffness: 360, mass: 0.7,
    }).start(({ finished }) => {
      if (finished) { currentY.current = target; lastEmitted.current = selected; }
    });
  }, [selected]);

  const pan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder:        () => true,
      onStartShouldSetPanResponderCapture: () => true,
      onMoveShouldSetPanResponder:         (_, g) => Math.abs(g.dy) > 2,
      onMoveShouldSetPanResponderCapture:  (_, g) => Math.abs(g.dy) > 2,
      onPanResponderTerminationRequest:    () => false,

      onPanResponderGrant: () => {
        isDragging.current = true;
        onScrollBegin?.();
        anim.current?.stop();
        offset.stopAnimation((v) => {
          currentY.current = v;
          offset.setValue(v);
        });
      },
      onPanResponderMove: (_, g) => {
        const raw = currentY.current + g.dy;
        const y   = raw > MAX_Y ? MAX_Y + (raw - MAX_Y) * 0.12
                  : raw < MIN_Y ? MIN_Y + (raw - MIN_Y) * 0.12
                  : raw;
        offset.setValue(y);
        const idx = yToIndex(clamp(raw, MIN_Y, MAX_Y));
        if (idx !== lastEmitted.current) {
          lastEmitted.current = idx;
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
          onChange(idx);
        }
      },
      onPanResponderRelease: (_, g) => {
        snapTo(clamp(currentY.current + g.dy, MIN_Y - ITEM_H, MAX_Y + ITEM_H), g.vy);
      },
      onPanResponderTerminate: (_, g) => {
        snapTo(clamp(currentY.current + g.dy, MIN_Y, MAX_Y), 0);
        onScrollEnd?.();
      },
    })
  ).current;

  const translateY = Animated.add(offset, centerOffset);

  return (
    <View style={s.drum}>
      {/* Linha superior — item selecionado */}
      <View style={[s.selLine, { top: CENTER * ITEM_H }]} pointerEvents="none" />
      {/* Linha inferior */}
      <View style={[s.selLine, { top: (CENTER + 1) * ITEM_H - StyleSheet.hairlineWidth }]} pointerEvents="none" />

      <View style={s.touchZone} {...pan.panHandlers}>
        <Animated.View style={{ transform: [{ translateY }] }}>
          {values.map((val, i) => {
            const dist = Math.abs(i - selected);
            return (
              <View key={val} style={[s.item, { height: ITEM_H }]}>
                <Text style={[
                  s.num,
                  {
                    opacity:    opacityForDist(dist),
                    fontSize:   fontSizeForDist(dist),
                    fontFamily: dist === 0 ? fonts.light : fonts.light,
                    fontWeight: dist === 0 ? '200' : '300',
                    letterSpacing: dist === 0 ? 2 : 1,
                  },
                ]}>
                  {val}
                </Text>
              </View>
            );
          })}
        </Animated.View>

        {/* Fade superior */}
        <View style={s.fadeTop}    pointerEvents="none" />
        {/* Fade inferior */}
        <View style={s.fadeBottom} pointerEvents="none" />
      </View>
    </View>
  );
}

const HOURS   = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, '0'));
const MINUTES = Array.from({ length: 60 }, (_, i) => String(i).padStart(2, '0'));

export default function TimePicker({
  hour, minute, onChange, onScrollBegin, onScrollEnd,
}: {
  hour: number;
  minute: number;
  onChange: (h: number, m: number) => void;
  onScrollBegin?: () => void;
  onScrollEnd?: () => void;
}) {
  const hourRef   = useRef(hour);
  const minuteRef = useRef(minute);
  hourRef.current   = hour;
  minuteRef.current = minute;

  return (
    <View style={s.container}>
      <Drum
        values={HOURS}
        selected={hour}
        onChange={(h) => onChange(h, minuteRef.current)}
        onScrollBegin={onScrollBegin}
        onScrollEnd={onScrollEnd}
      />

      {/* Separador com dois pontos elegantes */}
      <View style={s.sep}>
        <View style={s.sepDot} />
        <View style={s.sepDot} />
      </View>

      <Drum
        values={MINUTES}
        selected={minute}
        onChange={(m) => onChange(hourRef.current, m)}
        onScrollBegin={onScrollBegin}
        onScrollEnd={onScrollEnd}
      />
    </View>
  );
}

const s = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    height: DRUM_H,
    backgroundColor: '#1c1c1e',
    borderRadius: 20,
  },

  drum: {
    width: 120,
    height: DRUM_H,
    overflow: 'hidden',
  },

  touchZone: {
    width: 120,
    height: DRUM_H,
    overflow: 'hidden',
  },

  // Linhas finas de seleção — azul iOS
  selLine: {
    position: 'absolute',
    left: 12, right: 12,
    height: StyleSheet.hairlineWidth * 2,
    backgroundColor: 'rgba(10,132,255,0.5)',
    zIndex: 3,
  },

  item: {
    width: 120,
    alignItems: 'center',
    justifyContent: 'center',
  },

  num: {
    color: '#fff',
    includeFontPadding: false,
  },

  // Fade superior — combina com o fundo do card
  fadeTop: {
    position: 'absolute', top: 0, left: 0, right: 0,
    height: CENTER * ITEM_H,
    backgroundColor: 'rgba(28,28,30,0.88)',
  },
  fadeBottom: {
    position: 'absolute', bottom: 0, left: 0, right: 0,
    height: CENTER * ITEM_H,
    backgroundColor: 'rgba(28,28,30,0.88)',
  },

  // Separador — dois pontinhos verticais
  sep: {
    width: 24,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingBottom: 4,
  },
  sepDot: {
    width: 5, height: 5,
    borderRadius: 2.5,
    backgroundColor: 'rgba(255,255,255,0.75)',
  },
});
