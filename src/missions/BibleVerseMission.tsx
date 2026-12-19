/**
 * BibleVerseMission — acertar um versículo bíblico
 *
 * Mostra o versículo com palavras embaralhadas embaixo.
 * O usuário monta o versículo tocando nas palavras na ordem certa.
 * Confirma quando a ordem estiver correta.
 */
import { useState, useMemo } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity,
  ScrollView, Animated,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, spacing, radius } from '../theme';

// ─── Banco de versículos ──────────────────────────────────────────────────────
const VERSES = [
  {
    ref: 'Filipenses 4:13',
    text: 'Tudo posso naquele que me fortalece',
  },
  {
    ref: 'Salmos 23:1',
    text: 'O Senhor é o meu pastor e nada me faltará',
  },
  {
    ref: 'Josué 1:9',
    text: 'Sê forte e corajoso não temas nem te espantes',
  },
  {
    ref: 'Jeremias 29:11',
    text: 'Porque eu sei os planos que tenho para você',
  },
  {
    ref: 'Mateus 6:33',
    text: 'Buscai primeiro o reino de Deus e sua justiça',
  },
  {
    ref: 'Provérbios 3:5',
    text: 'Confie no Senhor de todo o seu coração',
  },
  {
    ref: 'Isaías 40:31',
    text: 'Os que esperam no Senhor renovam as suas forças',
  },
  {
    ref: 'João 3:16',
    text: 'Porque Deus amou o mundo de tal maneira que deu o seu filho unigênito',
  },
  {
    ref: 'Romanos 8:28',
    text: 'Todas as coisas cooperam para o bem daqueles que amam a Deus',
  },
  {
    ref: 'Salmos 46:1',
    text: 'Deus é o nosso refúgio e força socorro bem presente na angústia',
  },
];

function shuffle<T>(arr: T[]): T[] {
  return [...arr].sort(() => Math.random() - 0.5);
}

export default function BibleVerseMission({ onComplete }: { onComplete: () => void }) {
  const verse = useMemo(() => VERSES[Math.floor(Math.random() * VERSES.length)], []);
  const words = useMemo(() => verse.text.split(' '), [verse]);
  const shuffled = useMemo(() => shuffle(words.map((w, i) => ({ word: w, id: i }))), [words]);

  const [available, setAvailable] = useState(shuffled);   // palavras disponíveis
  const [chosen, setChosen]       = useState<{ word: string; id: number }[]>([]);
  const [error, setError]         = useState(false);
  const [completed, setCompleted] = useState(false);

  const errorAnim = useState(new Animated.Value(0))[0];

  const shakeError = () => {
    setError(true);
    Animated.sequence([
      Animated.timing(errorAnim, { toValue: 8,  duration: 60, useNativeDriver: true }),
      Animated.timing(errorAnim, { toValue: -8, duration: 60, useNativeDriver: true }),
      Animated.timing(errorAnim, { toValue: 6,  duration: 60, useNativeDriver: true }),
      Animated.timing(errorAnim, { toValue: 0,  duration: 60, useNativeDriver: true }),
    ]).start(() => setError(false));
  };

  // Toca em palavra disponível → move para chosen
  const pick = (item: { word: string; id: number }) => {
    setAvailable(prev => prev.filter(a => a.id !== item.id));
    setChosen(prev => [...prev, item]);
  };

  // Toca em palavra escolhida → devolve para available
  const unpick = (item: { word: string; id: number }) => {
    setChosen(prev => prev.filter(c => c.id !== item.id));
    setAvailable(prev => [...prev, item]);
  };

  const handleConfirm = () => {
    const userText = chosen.map(c => c.word).join(' ');
    const normalize = (s: string) => s.toLowerCase().replace(/[.,!?;:]/g, '').trim();
    if (normalize(userText) === normalize(verse.text)) {
      setCompleted(true);
      setTimeout(onComplete, 900);
    } else {
      shakeError();
    }
  };

  return (
    <ScrollView
      style={st.scroll}
      contentContainerStyle={st.container}
      keyboardShouldPersistTaps="handled"
    >
      {/* Header */}
      <View style={st.header}>
        <Ionicons name="book-outline" size={28} color={colors.primary} />
        <Text style={st.title}>Versículo Bíblico</Text>
        <Text style={st.sub}>Monte o versículo na ordem correta</Text>
      </View>

      {/* Referência */}
      <View style={st.refBox}>
        <Text style={st.refText}>{verse.ref}</Text>
      </View>

      {/* Área de construção */}
      <Animated.View style={[st.buildArea, error && st.buildAreaError, { transform: [{ translateX: errorAnim }] }]}>
        {chosen.length === 0 ? (
          <Text style={st.buildPlaceholder}>Toque nas palavras abaixo para montar o versículo...</Text>
        ) : (
          <View style={st.wordWrap}>
            {chosen.map((item) => (
              <TouchableOpacity
                key={item.id}
                style={[st.wordChip, st.wordChipChosen]}
                onPress={() => unpick(item)}
                activeOpacity={0.7}
              >
                <Text style={st.wordChipTextChosen}>{item.word}</Text>
              </TouchableOpacity>
            ))}
          </View>
        )}
      </Animated.View>

      {/* Palavras disponíveis */}
      <View style={st.availableArea}>
        <Text style={st.availableLabel}>Palavras disponíveis</Text>
        <View style={st.wordWrap}>
          {available.map((item) => (
            <TouchableOpacity
              key={item.id}
              style={st.wordChip}
              onPress={() => pick(item)}
              activeOpacity={0.7}
            >
              <Text style={st.wordChipText}>{item.word}</Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      {/* Botão confirmar */}
      <TouchableOpacity
        style={[st.confirmBtn, (chosen.length === 0 || completed) && st.confirmBtnDisabled]}
        onPress={handleConfirm}
        disabled={chosen.length === 0 || completed}
        activeOpacity={0.85}
      >
        {completed ? (
          <Ionicons name="checkmark-circle" size={22} color="#fff" />
        ) : (
          <Text style={st.confirmText}>Confirmar</Text>
        )}
      </TouchableOpacity>

      {error && (
        <Text style={st.errorText}>Ordem incorreta — tente novamente</Text>
      )}
    </ScrollView>
  );
}

const st = StyleSheet.create({
  scroll: { flex: 1, backgroundColor: colors.background },
  container: {
    padding: spacing.lg, gap: spacing.lg, paddingBottom: 40,
    alignItems: 'stretch',
  },
  header: { alignItems: 'center', gap: 6 },
  title: { fontSize: 26, fontWeight: '800', color: colors.textPrimary, letterSpacing: -0.5 },
  sub: { fontSize: 13, color: colors.textMuted, textAlign: 'center' },

  refBox: {
    backgroundColor: colors.primary + '18',
    borderRadius: radius.md, padding: spacing.md,
    borderWidth: 1, borderColor: colors.primary + '44',
    alignItems: 'center',
  },
  refText: { fontSize: 16, fontWeight: '700', color: colors.primary },

  buildArea: {
    minHeight: 110, backgroundColor: colors.card,
    borderRadius: radius.lg, padding: spacing.md,
    borderWidth: 2, borderColor: colors.border,
    justifyContent: 'flex-start',
  },
  buildAreaError: { borderColor: colors.danger },
  buildPlaceholder: {
    color: colors.textMuted, fontSize: 13,
    textAlign: 'center', paddingTop: spacing.md,
    lineHeight: 20,
  },

  availableArea: { gap: spacing.sm },
  availableLabel: { fontSize: 12, color: colors.textMuted, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.5 },

  wordWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  wordChip: {
    paddingHorizontal: 12, paddingVertical: 8,
    backgroundColor: colors.cardElevated,
    borderRadius: radius.full,
    borderWidth: 1, borderColor: colors.border,
  },
  wordChipChosen: {
    backgroundColor: colors.primary + '22',
    borderColor: colors.primary,
  },
  wordChipText: { fontSize: 14, color: colors.textPrimary, fontWeight: '500' },
  wordChipTextChosen: { fontSize: 14, color: colors.primary, fontWeight: '700' },

  confirmBtn: {
    backgroundColor: colors.primary, borderRadius: radius.md,
    paddingVertical: 18, alignItems: 'center',
  },
  confirmBtnDisabled: { opacity: 0.4 },
  confirmText: { color: '#fff', fontSize: 17, fontWeight: '700' },

  errorText: { color: colors.danger, fontSize: 13, textAlign: 'center', fontWeight: '600' },
});
