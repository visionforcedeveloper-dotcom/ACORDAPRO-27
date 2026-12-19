/**
 * AnagramMission — resolver anagramas
 *
 * Mostra letras embaralhadas de uma palavra.
 * O usuário toca nas letras na ordem certa para formar a palavra.
 * 3 anagramas corretos para completar a missão.
 */
import { useState, useMemo, useCallback } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, Animated,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, spacing, radius } from '../theme';

// ─── Banco de palavras ────────────────────────────────────────────────────────
const WORD_BANK = [
  'ACORDAR', 'MISSÃO', 'ENERGIA', 'MANHÃ', 'FOCO',
  'CORAGEM', 'VITÓRIA', 'SUCESSO', 'FORÇA', 'ALEGRIA',
  'SAÚDE', 'SONHO', 'CAMINHO', 'LUZ', 'DESPERTAR',
  'TREINO', 'DISCIPLINA', 'GRATIDÃO', 'PROPÓSITO', 'MOTIVAÇÃO',
];

const TOTAL_ROUNDS = 3;

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function getShuffled(word: string): { letter: string; id: number }[] {
  const letters = word.split('').map((l, i) => ({ letter: l, id: i }));
  let shuffled: typeof letters;
  do { shuffled = shuffle(letters); }
  while (shuffled.map(l => l.letter).join('') === word); // garante que está embaralhado
  return shuffled;
}

function pickRound(usedIndices: Set<number>): number {
  let idx: number;
  do { idx = Math.floor(Math.random() * WORD_BANK.length); }
  while (usedIndices.has(idx));
  return idx;
}

export default function AnagramMission({ onComplete }: { onComplete: () => void }) {
  const [round, setRound]       = useState(0);
  const [score, setScore]       = useState(0);
  const usedWords               = useMemo(() => new Set<number>(), []);

  const [wordIdx]               = useState(() => { const i = pickRound(usedWords); usedWords.add(i); return i; });
  const [currentWordIdx, setCurrentWordIdx] = useState(wordIdx);
  const [wordIdxForRound, setWordIdxForRound] = useState(currentWordIdx);

  const word     = WORD_BANK[wordIdxForRound];
  const [letters, setLetters]   = useState(() => getShuffled(word));
  const [chosen, setChosen]     = useState<{ letter: string; id: number }[]>([]);
  const [errorAnim]             = useState(new Animated.Value(0));
  const [successAnim]           = useState(new Animated.Value(1));
  const [status, setStatus]     = useState<'idle' | 'error' | 'correct'>('idle');

  const shakeError = useCallback(() => {
    setStatus('error');
    Animated.sequence([
      Animated.timing(errorAnim, { toValue: 10,  duration: 55, useNativeDriver: true }),
      Animated.timing(errorAnim, { toValue: -10, duration: 55, useNativeDriver: true }),
      Animated.timing(errorAnim, { toValue: 8,   duration: 55, useNativeDriver: true }),
      Animated.timing(errorAnim, { toValue: 0,   duration: 55, useNativeDriver: true }),
    ]).start(() => {
      setStatus('idle');
      setChosen([]);
      setLetters(getShuffled(word));
    });
  }, [errorAnim, word]);

  const celebrateSuccess = useCallback(() => {
    setStatus('correct');
    Animated.sequence([
      Animated.timing(successAnim, { toValue: 1.15, duration: 120, useNativeDriver: true }),
      Animated.timing(successAnim, { toValue: 1,    duration: 120, useNativeDriver: true }),
    ]).start(() => {
      const nextRound = round + 1;
      const nextScore = score + 1;

      if (nextRound >= TOTAL_ROUNDS) {
        setTimeout(onComplete, 600);
        return;
      }

      // Próxima rodada
      const nextIdx = pickRound(usedWords);
      usedWords.add(nextIdx);
      const nextWord = WORD_BANK[nextIdx];
      setRound(nextRound);
      setScore(nextScore);
      setWordIdxForRound(nextIdx);
      setLetters(getShuffled(nextWord));
      setChosen([]);
      setStatus('idle');
    });
  }, [round, score, usedWords, onComplete]);

  // Toca em letra disponível → move para chosen
  const pick = (item: { letter: string; id: number }) => {
    if (status !== 'idle') return;
    setLetters(prev => prev.filter(l => l.id !== item.id));
    const next = [...chosen, item];
    setChosen(next);

    // Auto-verifica quando todas as letras foram escolhidas
    if (next.length === word.length) {
      const formed = next.map(l => l.letter).join('');
      if (formed === word) {
        celebrateSuccess();
      } else {
        shakeError();
      }
    }
  };

  // Devolve letra
  const unpick = (item: { letter: string; id: number }) => {
    if (status !== 'idle') return;
    setChosen(prev => prev.filter(c => c.id !== item.id));
    setLetters(prev => [...prev, item]);
  };

  const dotColor = (i: number) =>
    i < score ? colors.success : i === round ? colors.primary : colors.border;

  return (
    <View style={st.container}>
      {/* Progresso de rounds */}
      <View style={st.roundRow}>
        {Array.from({ length: TOTAL_ROUNDS }).map((_, i) => (
          <View key={i} style={[st.dot, { backgroundColor: dotColor(i) }]} />
        ))}
        <Text style={st.roundText}>{round + 1}/{TOTAL_ROUNDS}</Text>
      </View>

      {/* Header */}
      <View style={st.header}>
        <Ionicons name="text-outline" size={26} color={colors.primary} />
        <Text style={st.title}>Anagrama</Text>
        <Text style={st.sub}>Forme a palavra com as letras embaralhadas</Text>
      </View>

      {/* Área de resposta */}
      <Animated.View style={[
        st.answerArea,
        status === 'error' && st.answerError,
        status === 'correct' && st.answerCorrect,
        { transform: [{ translateX: errorAnim }, { scale: successAnim }] },
      ]}>
        <View style={st.letterRow}>
          {Array.from({ length: word.length }).map((_, i) => {
            const item = chosen[i];
            return (
              <TouchableOpacity
                key={i}
                style={[st.slot, item && st.slotFilled]}
                onPress={() => item && unpick(item)}
                activeOpacity={item ? 0.7 : 1}
              >
                <Text style={[st.slotLetter, !item && st.slotEmpty]}>
                  {item?.letter ?? ''}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </Animated.View>

      {/* Feedback */}
      {status === 'correct' && (
        <View style={st.feedbackRow}>
          <Ionicons name="checkmark-circle" size={20} color={colors.success} />
          <Text style={[st.feedbackText, { color: colors.success }]}>Correto!</Text>
        </View>
      )}
      {status === 'error' && (
        <View style={st.feedbackRow}>
          <Ionicons name="close-circle" size={20} color={colors.danger} />
          <Text style={[st.feedbackText, { color: colors.danger }]}>Tente novamente</Text>
        </View>
      )}

      {/* Letras disponíveis */}
      <View style={st.availableArea}>
        <View style={st.letterRow}>
          {letters.map((item) => (
            <TouchableOpacity
              key={item.id}
              style={st.letterBtn}
              onPress={() => pick(item)}
              activeOpacity={0.7}
            >
              <Text style={st.letterBtnText}>{item.letter}</Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      {/* Dica */}
      <Text style={st.hint}>
        {word.length} letras — {word[0]}{'_'.repeat(word.length - 1)}
      </Text>
    </View>
  );
}

const st = StyleSheet.create({
  container: {
    flex: 1, backgroundColor: colors.background,
    paddingHorizontal: spacing.lg, paddingVertical: spacing.xl,
    alignItems: 'center', justifyContent: 'space-between',
  },
  roundRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  roundText: { fontSize: 13, color: colors.textMuted, marginLeft: 4 },

  header: { alignItems: 'center', gap: 6 },
  title: { fontSize: 26, fontWeight: '800', color: colors.textPrimary, letterSpacing: -0.5 },
  sub: { fontSize: 13, color: colors.textMuted, textAlign: 'center' },

  answerArea: {
    width: '100%', minHeight: 72,
    backgroundColor: colors.card, borderRadius: radius.lg,
    padding: spacing.md, borderWidth: 2, borderColor: colors.border,
    alignItems: 'center', justifyContent: 'center',
  },
  answerError:   { borderColor: colors.danger },
  answerCorrect: { borderColor: colors.success },

  letterRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center' },

  slot: {
    width: 38, height: 48, borderRadius: radius.sm,
    backgroundColor: colors.cardElevated,
    borderWidth: 2, borderColor: colors.border,
    alignItems: 'center', justifyContent: 'center',
  },
  slotFilled: { borderColor: colors.primary, backgroundColor: colors.primary + '18' },
  slotLetter: { fontSize: 20, fontWeight: '800', color: colors.primary },
  slotEmpty: { color: 'transparent' },

  feedbackRow: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
  },
  feedbackText: { fontSize: 15, fontWeight: '700' },

  availableArea: { width: '100%', alignItems: 'center' },
  letterBtn: {
    width: 44, height: 52, borderRadius: radius.sm,
    backgroundColor: colors.card,
    borderWidth: 2, borderColor: colors.border,
    alignItems: 'center', justifyContent: 'center',
    shadowColor: '#000', shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3, shadowRadius: 4, elevation: 4,
  },
  letterBtnText: { fontSize: 22, fontWeight: '800', color: colors.textPrimary },

  hint: { fontSize: 13, color: colors.textMuted, letterSpacing: 2 },
});
