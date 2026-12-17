/**
 * ColorSequenceMission — sequência de cores (Simon Says)
 *
 * O jogo mostra uma sequência de cores piscando.
 * O usuário repete a sequência tocando nos botões na ordem correta.
 * A cada acerto, a sequência cresce +1 cor.
 * Precisa chegar ao nível 5 para completar a missão.
 */
import { useState, useRef, useCallback, useEffect } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Animated } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, spacing, radius } from '../theme';

const COLORS = [
  { id: 0, base: '#ff453a', bright: '#ff7b74', label: 'Vermelho' },
  { id: 1, base: '#30d158', bright: '#5fe07a', label: 'Verde'    },
  { id: 2, base: '#0a84ff', bright: '#5aaeff', label: 'Azul'     },
  { id: 3, base: '#ffd60a', bright: '#ffe55a', label: 'Amarelo'  },
];

const WIN_LEVEL     = 5;    // nível que completa a missão
const SHOW_DELAY_MS = 600;  // ms entre cada cor da sequência
const LIT_MS        = 400;  // ms que a cor fica acesa

type Stage = 'showing' | 'input' | 'error' | 'levelUp';

function useFlashAnims() {
  return COLORS.map(() => useRef(new Animated.Value(0)).current);
}

export default function ColorSequenceMission({ onComplete }: { onComplete: () => void }) {
  const [level, setLevel]       = useState(0);       // nível atual (0-indexed)
  const [stage, setStage]       = useState<Stage | 'idle'>('idle');
  const [sequence, setSequence] = useState<number[]>([]);
  const [userStep, setUserStep] = useState(0);
  const [lives, setLives]       = useState(3);

  const flashAnims = useFlashAnims();
  const inputRef   = useRef(0);
  const livesRef   = useRef(3);

  const flash = useCallback((colorId: number, duration = LIT_MS): Promise<void> => {
    return new Promise(resolve => {
      Animated.sequence([
        Animated.timing(flashAnims[colorId], { toValue: 1, duration: 80,       useNativeDriver: true }),
        Animated.timing(flashAnims[colorId], { toValue: 0, duration: duration, useNativeDriver: true }),
      ]).start(() => resolve());
    });
  }, []);

  const playSequence = useCallback(async (seq: number[]) => {
    setStage('showing');
    await new Promise(r => setTimeout(r, 400));
    for (const colorId of seq) {
      await flash(colorId);
      await new Promise(r => setTimeout(r, SHOW_DELAY_MS - LIT_MS));
    }
    inputRef.current = 0;
    setUserStep(0);
    setStage('input');
  }, [flash]);

  const startLevel = useCallback((lvl: number, prevSeq: number[]) => {
    const newColor = Math.floor(Math.random() * COLORS.length);
    const newSeq = [...prevSeq, newColor];
    setSequence(newSeq);
    setLevel(lvl);
    playSequence(newSeq);
  }, [playSequence]);

  const handleStart = () => {
    startLevel(1, []);
  };

  const handleColorPress = useCallback((colorId: number) => {
    if (stage !== 'input') return;

    flash(colorId, 200);

    const expected = sequence[inputRef.current];
    if (colorId !== expected) {
      // Erro
      const newLives = livesRef.current - 1;
      livesRef.current = newLives;
      setLives(newLives);
      setStage('error');

      if (newLives <= 0) {
        // Reinicia do nível 1 com vidas cheias
        setTimeout(() => {
          livesRef.current = 3;
          setLives(3);
          startLevel(1, []);
        }, 1200);
      } else {
        // Repete a sequência atual
        setTimeout(() => playSequence(sequence), 1200);
      }
      return;
    }

    // Correto
    const nextStep = inputRef.current + 1;
    inputRef.current = nextStep;
    setUserStep(nextStep);

    if (nextStep === sequence.length) {
      // Completou a sequência atual
      const nextLevel = level + 1;
      setStage('levelUp');

      if (nextLevel > WIN_LEVEL) {
        setTimeout(onComplete, 800);
        return;
      }

      setTimeout(() => startLevel(nextLevel, sequence), 900);
    }
  }, [stage, sequence, level, flash, playSequence, startLevel, onComplete]);

  return (
    <View style={st.container}>
      {/* Header */}
      <View style={st.header}>
        <Ionicons name="color-palette-outline" size={26} color={colors.primary} />
        <Text style={st.title}>Sequência de Cores</Text>
        <Text style={st.sub}>Repita a sequência tocando nas cores corretas</Text>
      </View>

      {/* Status */}
      <View style={st.statusRow}>
        <View style={st.levelBadge}>
          <Text style={st.levelText}>Nível {level}/{WIN_LEVEL}</Text>
        </View>
        <View style={st.livesRow}>
          {Array.from({ length: 3 }).map((_, i) => (
            <Ionicons
              key={i}
              name={i < lives ? 'heart' : 'heart-outline'}
              size={18}
              color={i < lives ? colors.danger : colors.border}
            />
          ))}
        </View>
      </View>

      {/* Mensagem de stage */}
      <View style={st.stageBox}>
        <Text style={[st.stageText, stage === 'error' && { color: colors.danger }]}>
          {stage === 'idle'    ? 'Pressione Iniciar'                     : ''}
          {stage === 'showing' ? 'Observe a sequência...'              : ''}
          {stage === 'input'   ? `Sua vez! (${userStep}/${sequence.length})` : ''}
          {stage === 'error'   ? 'Errou! Repetindo...'                 : ''}
          {stage === 'levelUp' ? 'Acertou! Próximo nível...'            : ''}
        </Text>
      </View>

      {/* Grade de cores 2×2 */}
      <View style={st.grid}>
        {COLORS.map((c) => (
          <TouchableOpacity
            key={c.id}
            style={st.colorBtnWrap}
            onPress={() => handleColorPress(c.id)}
            disabled={stage !== 'input'}
            activeOpacity={0.8}
          >
            <Animated.View
              style={[
                st.colorBtn,
                {
                  backgroundColor: c.base,
                  opacity: flashAnims[c.id].interpolate({
                    inputRange: [0, 1],
                    outputRange: [0.55, 1],
                  }),
                  transform: [{
                    scale: flashAnims[c.id].interpolate({
                      inputRange: [0, 1],
                      outputRange: [1, 1.08],
                    }),
                  }],
                  shadowColor: c.base,
                  shadowOpacity: flashAnims[c.id].interpolate({
                    inputRange: [0, 1],
                    outputRange: [0, 0.9],
                  }) as any,
                  shadowRadius: 20,
                  elevation: 8,
                },
              ]}
            >
              <Text style={st.colorLabel}>{c.label}</Text>
            </Animated.View>
          </TouchableOpacity>
        ))}
      </View>

      {/* Botão iniciar */}
      {stage === 'idle' ? (
        <TouchableOpacity style={st.startBtn} onPress={handleStart}>
          <Ionicons name="play-circle" size={22} color="#fff" />
          <Text style={st.startBtnText}>Iniciar</Text>
        </TouchableOpacity>
      ) : (
        <View style={st.progressBar}>
          <View style={[st.progressFill, {
            width: `${(level / WIN_LEVEL) * 100}%` as any,
          }]} />
        </View>
      )}
    </View>
  );
}

const BUTTON_SIZE = 140;

const st = StyleSheet.create({
  container: {
    flex: 1, backgroundColor: colors.background,
    paddingHorizontal: spacing.lg, paddingVertical: spacing.xl,
    alignItems: 'center', justifyContent: 'space-between',
  },
  header: { alignItems: 'center', gap: 6 },
  title: { fontSize: 24, fontWeight: '800', color: colors.textPrimary, letterSpacing: -0.5 },
  sub: { fontSize: 13, color: colors.textMuted, textAlign: 'center' },

  statusRow: {
    flexDirection: 'row', alignItems: 'center',
    justifyContent: 'space-between', width: '100%',
  },
  levelBadge: {
    backgroundColor: colors.primary + '22', borderRadius: radius.full,
    paddingHorizontal: 14, paddingVertical: 6,
    borderWidth: 1, borderColor: colors.primary + '55',
  },
  levelText: { fontSize: 14, fontWeight: '700', color: colors.primary },
  livesRow: { flexDirection: 'row', gap: 4 },

  stageBox: {
    height: 36, justifyContent: 'center',
  },
  stageText: {
    fontSize: 15, fontWeight: '600',
    color: colors.textSecondary, textAlign: 'center',
  },

  grid: {
    flexDirection: 'row', flexWrap: 'wrap',
    width: BUTTON_SIZE * 2 + 12, gap: 12,
    justifyContent: 'center',
  },
  colorBtnWrap: {
    borderRadius: radius.lg, overflow: 'hidden',
  },
  colorBtn: {
    width: BUTTON_SIZE, height: BUTTON_SIZE,
    borderRadius: radius.lg,
    alignItems: 'center', justifyContent: 'center',
  },
  colorLabel: {
    fontSize: 14, fontWeight: '700', color: '#fff',
    textShadowColor: 'rgba(0,0,0,0.5)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
  },

  startBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    backgroundColor: colors.primary, borderRadius: radius.full,
    paddingHorizontal: 36, paddingVertical: 14,
  },
  startBtnText: { color: '#fff', fontWeight: '700', fontSize: 17 },

  progressBar: {
    width: '100%', height: 5,
    backgroundColor: colors.border, borderRadius: 3, overflow: 'hidden',
  },
  progressFill: { height: 5, backgroundColor: colors.primary, borderRadius: 3 },
});
