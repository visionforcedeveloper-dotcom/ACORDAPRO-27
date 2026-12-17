import { useEffect, useState, useRef } from 'react';
import { View, Text, StyleSheet, Animated } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Accelerometer } from 'expo-sensors';
import { colors, spacing } from '../theme';

const TOTAL = 20;
const SHAKE_THRESHOLD = 1.8;

export default function ShakeMission({ onComplete }: { onComplete: () => void }) {
  const [count, setCount] = useState(0);
  const countRef = useRef(0);
  const completedRef = useRef(false);
  const shakingRef = useRef(false);

  const pulse = useRef(new Animated.Value(1)).current;
  const ringPulse = useRef(new Animated.Value(1)).current;
  const progressAnim = useRef(new Animated.Value(0)).current;

  // Anel pulsante de fundo
  useEffect(() => {
    Animated.loop(
      Animated.sequence([
        Animated.timing(ringPulse, { toValue: 1.12, duration: 900, useNativeDriver: true }),
        Animated.timing(ringPulse, { toValue: 1, duration: 900, useNativeDriver: true }),
      ])
    ).start();
  }, []);

  useEffect(() => {
    Accelerometer.setUpdateInterval(50);
    const sub = Accelerometer.addListener(({ x, y, z }) => {
      const magnitude = Math.sqrt(x * x + y * y + z * z);
      if (magnitude > SHAKE_THRESHOLD && !shakingRef.current) {
        shakingRef.current = true;
        countRef.current += 1;
        const newCount = countRef.current;
        setCount(newCount);

        Animated.parallel([
          Animated.sequence([
            Animated.timing(pulse, { toValue: 1.18, duration: 70, useNativeDriver: true }),
            Animated.timing(pulse, { toValue: 1, duration: 70, useNativeDriver: true }),
          ]),
          Animated.timing(progressAnim, {
            toValue: Math.min(newCount / TOTAL, 1),
            duration: 180,
            useNativeDriver: false,
          }),
        ]).start();

        if (newCount >= TOTAL && !completedRef.current) {
          completedRef.current = true;
          setTimeout(onComplete, 400);
        }
        setTimeout(() => { shakingRef.current = false; }, 300);
      }
    });
    return () => sub.remove();
  }, []);

  const progressWidth = progressAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['0%', '100%'],
  });

  const remaining = TOTAL - count;
  const pct = Math.round((count / TOTAL) * 100);

  return (
    <View style={styles.container}>
      {/* Título */}
      <View style={styles.header}>
        <Text style={styles.title}>Agitar</Text>
        <Text style={styles.sub}>Sacuda o celular {TOTAL} vezes para desligar</Text>
      </View>

      {/* Contador com anel pulsante */}
      <View style={styles.circleWrap}>
        <Animated.View style={[styles.ringOuter, { transform: [{ scale: ringPulse }] }]} />
        <Animated.View style={[styles.circle, { transform: [{ scale: pulse }] }]}>
          <Text style={styles.countText}>{count}</Text>
          <Text style={styles.totalText}>/ {TOTAL}</Text>
        </Animated.View>
      </View>

      {/* Percentual */}
      <Text style={styles.pct}>{pct}%</Text>

      {/* Barra de progresso */}
      <View style={styles.progressTrack}>
        <Animated.View style={[styles.progressFill, { width: progressWidth }]} />
      </View>

      {/* Status */}
      <Text style={styles.status}>
        {count === 0
          ? 'Comece a agitar agora'
          : remaining > 0
          ? `Mais ${remaining} ${remaining === 1 ? 'agitada' : 'agitadas'}`
          : 'Concluído!'}
      </Text>

      {/* Instrução */}
      <View style={styles.hint}>
        <Ionicons name="swap-vertical-outline" size={16} color={colors.textMuted} />
        <Text style={styles.hintText}>Agite para cima e para baixo com força</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
    paddingHorizontal: spacing.xl,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 24,
  },
  header: { alignItems: 'center', gap: 8 },
  title: { fontSize: 32, fontWeight: '800', color: colors.textPrimary, letterSpacing: -1 },
  sub: { fontSize: 14, color: colors.textMuted, textAlign: 'center' },

  circleWrap: {
    width: 200, height: 200,
    alignItems: 'center', justifyContent: 'center',
  },
  ringOuter: {
    position: 'absolute',
    width: 200, height: 200, borderRadius: 100,
    borderWidth: 2,
    borderColor: colors.primary + '30',
  },
  circle: {
    width: 160, height: 160, borderRadius: 80,
    borderWidth: 3, borderColor: colors.primary,
    alignItems: 'center', justifyContent: 'center',
    backgroundColor: colors.card,
    shadowColor: colors.primary,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.35,
    shadowRadius: 24,
    elevation: 10,
  },
  countText: { fontSize: 68, fontWeight: '800', color: colors.primary, lineHeight: 74 },
  totalText: { fontSize: 14, color: colors.textMuted, fontWeight: '500' },

  pct: { fontSize: 13, color: colors.primary, fontWeight: '700', letterSpacing: 0.5 },

  progressTrack: {
    width: '100%', height: 5,
    backgroundColor: colors.border, borderRadius: 3, overflow: 'hidden',
  },
  progressFill: { height: 5, backgroundColor: colors.primary, borderRadius: 3 },

  status: { fontSize: 16, color: colors.textSecondary, fontWeight: '600', textAlign: 'center' },

  hint: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  hintText: { fontSize: 12, color: colors.textMuted },
});
