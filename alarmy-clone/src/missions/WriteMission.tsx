import { useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet,
  KeyboardAvoidingView, Platform, ScrollView,
} from 'react-native';

const PHRASES = [
  'Hoje vai ser um ótimo dia',
  'Eu sou capaz de conquistar meus objetivos',
  'Cada manhã é uma nova oportunidade',
  'Vou dar o meu melhor hoje',
  'Acordei e estou pronto para agir',
];

const BG      = '#0d1117';
const CARD    = '#161b27';
const PRIMARY = '#2563eb';

export default function WriteMission({ onComplete }: { onComplete: () => void }) {
  const [phrase] = useState(() => PHRASES[Math.floor(Math.random() * PHRASES.length)]);
  const [input, setInput] = useState('');
  const [error, setError] = useState(false);

  const normalize = (s: string) =>
    s.trim().toLowerCase().replace(/[^a-záéíóúãõâêô\s]/g, '');

  const handleConfirm = () => {
    if (normalize(input) === normalize(phrase)) {
      onComplete();
    } else {
      setError(true);
      setTimeout(() => setError(false), 800);
    }
  };

  return (
    <KeyboardAvoidingView
      style={s.root}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 24}
    >
      <ScrollView
        contentContainerStyle={s.scroll}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        bounces={false}
      >
        <Text style={s.title}>Missão: Escrita</Text>
        <Text style={s.sub}>Digite a frase abaixo para desligar o alarme</Text>

        {/* Frase alvo */}
        <View style={s.phraseBox}>
          <Text style={s.phrase}>"{phrase}"</Text>
        </View>

        {/* Input */}
        <TextInput
          style={[s.input, error && s.inputError]}
          value={input}
          onChangeText={setInput}
          placeholder="Digite a frase aqui..."
          placeholderTextColor="#475569"
          multiline
          autoFocus
          textAlignVertical="top"
        />

        {/* Indicador de progresso */}
        {input.length > 0 && (
          <View style={s.progressBar}>
            <View style={[
              s.progressFill,
              {
                width: `${Math.min((normalize(input).length / normalize(phrase).length) * 100, 100)}%`,
                backgroundColor: error ? '#ef4444' : PRIMARY,
              },
            ]} />
          </View>
        )}

        <TouchableOpacity
          style={[s.btn, input.length === 0 && s.btnDisabled]}
          onPress={handleConfirm}
          disabled={input.length === 0}
          activeOpacity={0.85}
        >
          <Text style={s.btnText}>Confirmar</Text>
        </TouchableOpacity>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  root:   { flex: 1, backgroundColor: BG },
  scroll: {
    flexGrow: 1,
    padding: 24,
    justifyContent: 'center',
    gap: 20,
    paddingBottom: 48,
  },

  title: { fontSize: 26, fontWeight: '800', color: '#fff', textAlign: 'center' },
  sub:   { fontSize: 14, color: '#94a3b8', textAlign: 'center', lineHeight: 20 },

  phraseBox: {
    backgroundColor: '#1e2535',
    borderRadius: 16, padding: 20,
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.08)',
  },
  phrase: { fontSize: 20, fontWeight: '700', color: '#fff', textAlign: 'center', lineHeight: 30 },

  input: {
    backgroundColor: CARD,
    borderRadius: 14, padding: 16,
    color: '#fff', fontSize: 16,
    borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.08)',
    minHeight: 80, textAlignVertical: 'top',
  },
  inputError: { borderColor: '#ef4444' },

  progressBar: {
    height: 4, backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: 2, overflow: 'hidden',
    marginTop: -8,
  },
  progressFill: { height: '100%', borderRadius: 2 },

  btn: {
    backgroundColor: PRIMARY, borderRadius: 16,
    paddingVertical: 18, alignItems: 'center',
    shadowColor: PRIMARY, shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.4, shadowRadius: 12, elevation: 8,
  },
  btnDisabled: { opacity: 0.4 },
  btnText:     { color: '#fff', fontWeight: '700', fontSize: 17 },
});
