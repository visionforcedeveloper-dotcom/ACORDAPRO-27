import { useState, useCallback } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Vibration } from 'react-native';
import { colors, spacing, radius } from '../theme';

const TOTAL = 3;

function generateQuestion() {
  const ops = ['+', '-', '*'] as const;
  const op = ops[Math.floor(Math.random() * ops.length)];
  let a: number, b: number;
  if (op === '+') { a = Math.floor(Math.random() * 50) + 10; b = Math.floor(Math.random() * 50) + 10; }
  else if (op === '-') { a = Math.floor(Math.random() * 50) + 30; b = Math.floor(Math.random() * 30) + 5; }
  else { a = Math.floor(Math.random() * 12) + 2; b = Math.floor(Math.random() * 12) + 2; }
  const answer = op === '+' ? a + b : op === '-' ? a - b : a * b;
  return { question: `${a} ${op === '*' ? '×' : op} ${b}`, answer };
}

function buildChoices(answer: number): number[] {
  const set = new Set<number>([answer]);
  while (set.size < 4) {
    const offset = Math.floor(Math.random() * 20) - 10;
    if (offset !== 0) set.add(answer + offset);
  }
  return [...set].sort(() => Math.random() - 0.5);
}

function nextQ() {
  const q = generateQuestion();
  return { ...q, choices: buildChoices(q.answer) };
}

export default function MathMission({ onComplete }: { onComplete: () => void }) {
  const [state, setState] = useState(() => nextQ());
  const [result, setResult] = useState<'correct' | 'wrong' | null>(null);
  const [count, setCount] = useState(0);
  const [done, setDone] = useState(false);

  const pick = useCallback((val: number) => {
    if (result || done) return;
    if (val === state.answer) {
      setResult('correct');
      setTimeout(() => {
        const nextCount = count + 1;
        if (nextCount >= TOTAL) {
          setDone(true);
          onComplete();
        } else {
          setCount(nextCount);
          setState(nextQ());
          setResult(null);
        }
      }, 600);
    } else {
      Vibration.vibrate(200);
      setResult('wrong');
      setTimeout(() => setResult(null), 600);
    }
  }, [result, done, state.answer, count, onComplete]);

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.progress}>{count + 1} / {TOTAL}</Text>
        <View style={styles.progressBar}>
          <View style={[styles.progressFill, { width: `${(count / TOTAL) * 100}%` }]} />
        </View>
      </View>

      <View style={styles.center}>
        <Text style={styles.instruction}>Resolva o cálculo para desligar o alarme</Text>
        <View style={[
          styles.questionBox,
          result === 'correct' && styles.correct,
          result === 'wrong' && styles.wrong,
        ]}>
          <Text style={styles.question}>{state.question} = ?</Text>
        </View>
      </View>

      <View style={styles.grid}>
        {state.choices.map((c) => (
          <TouchableOpacity
            key={c}
            style={[styles.choice, result === 'correct' && c === state.answer && styles.choiceCorrect]}
            onPress={() => pick(c)}
            activeOpacity={0.7}
          >
            <Text style={styles.choiceText}>{c}</Text>
          </TouchableOpacity>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background, padding: spacing.lg },
  header: { gap: spacing.xs },
  progress: { color: colors.textMuted, fontSize: 14, textAlign: 'right' },
  progressBar: { height: 4, backgroundColor: colors.border, borderRadius: 2, overflow: 'hidden' },
  progressFill: { height: '100%', backgroundColor: colors.primary, borderRadius: 2 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.lg },
  instruction: { color: colors.textMuted, fontSize: 14, textAlign: 'center' },
  questionBox: {
    padding: spacing.xl, borderRadius: radius.lg,
    backgroundColor: colors.card, borderWidth: 2, borderColor: colors.border,
  },
  correct: { borderColor: colors.success, backgroundColor: colors.success + '22' },
  wrong: { borderColor: colors.danger, backgroundColor: colors.danger + '22' },
  question: { fontSize: 48, fontWeight: '300', color: colors.textPrimary },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, paddingBottom: spacing.md },
  choice: {
    width: '47%', padding: spacing.lg,
    backgroundColor: colors.card, borderRadius: radius.md,
    alignItems: 'center', borderWidth: 1, borderColor: colors.border,
  },
  choiceCorrect: { borderColor: colors.success, backgroundColor: colors.success + '22' },
  choiceText: { fontSize: 28, color: colors.textPrimary, fontWeight: '500' },
});
