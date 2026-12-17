import { useState, useEffect, useRef } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { colors, spacing, radius } from '../theme';

const EMOJIS = ['A','B','C','D','E','F','G','H'];

function shuffle<T>(arr: T[]): T[] {
  return [...arr].sort(() => Math.random() - 0.5);
}

function buildCards() {
  const picked = shuffle(EMOJIS).slice(0, 4);
  return shuffle([...picked, ...picked]).map((emoji, i) => ({
    id: i, emoji, flipped: false, matched: false,
  }));
}

export default function MemoryMission({ onComplete }: { onComplete: () => void }) {
  const [cards, setCards] = useState(buildCards);
  const [flippedIds, setFlippedIds] = useState<number[]>([]);
  const [locked, setLocked] = useState(false);
  const completedRef = useRef(false);

  useEffect(() => {
    if (flippedIds.length < 2) return;
    const [idA, idB] = flippedIds;
    const cardA = cards.find((c) => c.id === idA)!;
    const cardB = cards.find((c) => c.id === idB)!;

    setLocked(true);
    if (cardA.emoji === cardB.emoji) {
      setCards((prev) =>
        prev.map((c) => c.id === idA || c.id === idB ? { ...c, matched: true } : c)
      );
      setFlippedIds([]);
      setLocked(false);
    } else {
      setTimeout(() => {
        setCards((prev) =>
          prev.map((c) => c.id === idA || c.id === idB ? { ...c, flipped: false } : c)
        );
        setFlippedIds([]);
        setLocked(false);
      }, 900);
    }
  }, [flippedIds]);

  useEffect(() => {
    const allMatched = cards.length > 0 && cards.every((c) => c.matched);
    if (allMatched && !completedRef.current) {
      completedRef.current = true;
      setTimeout(onComplete, 500);
    }
  }, [cards]);

  const flip = (id: number) => {
    if (locked || flippedIds.length >= 2) return;
    const card = cards.find((c) => c.id === id);
    if (!card || card.flipped || card.matched) return;
    setCards((prev) => prev.map((c) => c.id === id ? { ...c, flipped: true } : c));
    setFlippedIds((prev) => [...prev, id]);
  };

  const matched = cards.filter((c) => c.matched).length / 2;
  const total = cards.length / 2;

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Missão: Memória</Text>
      <Text style={styles.sub}>Encontre todos os pares para desligar o alarme</Text>

      <View style={styles.progressRow}>
        <Text style={styles.progress}>{matched} / {total} pares</Text>
        <View style={styles.progressBar}>
          <View style={[styles.progressFill, { width: `${(matched / total) * 100}%` }]} />
        </View>
      </View>

      <View style={styles.grid}>
        {cards.map((card) => (
          <TouchableOpacity
            key={card.id}
            style={[
              styles.card,
              (card.flipped || card.matched) && styles.cardFlipped,
              card.matched && styles.cardMatched,
            ]}
            onPress={() => flip(card.id)}
            activeOpacity={0.8}
            disabled={card.flipped || card.matched || locked}
          >
            <Text style={styles.cardText}>
              {card.flipped || card.matched ? card.emoji : '?'}
            </Text>
          </TouchableOpacity>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1, backgroundColor: colors.background,
    padding: spacing.lg, alignItems: 'center',
    justifyContent: 'center', gap: spacing.lg,
  },
  title: { fontSize: 24, fontWeight: '700', color: colors.textPrimary },
  sub: { fontSize: 14, color: colors.textMuted, textAlign: 'center' },
  progressRow: { width: '100%', gap: 6 },
  progress: { fontSize: 14, color: colors.textSecondary, textAlign: 'center' },
  progressBar: { height: 4, backgroundColor: colors.border, borderRadius: 2, overflow: 'hidden' },
  progressFill: { height: '100%', backgroundColor: colors.primary, borderRadius: 2 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, justifyContent: 'center' },
  card: {
    width: 80, height: 80, borderRadius: radius.md,
    backgroundColor: colors.card, borderWidth: 2, borderColor: colors.border,
    alignItems: 'center', justifyContent: 'center',
  },
  cardFlipped: { borderColor: colors.primary, backgroundColor: '#1e1b3a' },
  cardMatched: { borderColor: colors.success, backgroundColor: colors.success + '22' },
  cardText: { fontSize: 36 },
});
