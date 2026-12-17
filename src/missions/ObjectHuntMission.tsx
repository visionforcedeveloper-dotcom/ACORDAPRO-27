/**
 * ObjectHuntMission — Caça ao Objeto
 *
 * Sorteia um objeto doméstico comum.
 * Usa GPT-4o-mini Vision para verificar se o objeto está na foto.
 * Fallback: após 3 tentativas com falha de API, aceita qualquer foto.
 */
import { useState, useRef } from 'react';
import {
  View, Text, TouchableOpacity, StyleSheet, ActivityIndicator, Image,
} from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { Ionicons } from '@expo/vector-icons';
import { colors, spacing, radius } from '../theme';

// ─── Objetos sorteáveis ───────────────────────────────────────────────────────
// labels: array de termos em inglês que o GPT deve aceitar (mais tolerante)
const OBJECTS: { label: string; labels: string[] }[] = [
  {
    label: 'garrafa de água',
    labels: ['water bottle', 'bottle', 'plastic bottle', 'drink bottle'],
  },
  {
    label: 'copo ou xícara',
    labels: ['cup', 'mug', 'glass', 'drinking glass', 'coffee mug', 'tea cup'],
  },
  {
    label: 'livro',
    labels: ['book', 'notebook', 'magazine', 'textbook'],
  },
  {
    label: 'controle remoto',
    labels: ['remote control', 'remote', 'tv remote'],
  },
  {
    label: 'par de tênis ou sapato',
    labels: ['shoe', 'sneaker', 'shoes', 'sneakers', 'footwear', 'sandal'],
  },
  {
    label: 'toalha',
    labels: ['towel', 'bath towel', 'hand towel', 'cloth'],
  },
  {
    label: 'caneta ou lápis',
    labels: ['pen', 'pencil', 'marker', 'writing instrument'],
  },
  {
    label: 'travesseiro',
    labels: ['pillow', 'cushion', 'pillow case'],
  },
  {
    label: 'escova de dentes',
    labels: ['toothbrush', 'tooth brush', 'dental brush'],
  },
  {
    label: 'carregador de celular',
    labels: ['charger', 'phone charger', 'charging cable', 'usb cable', 'power cable'],
  },
  {
    label: 'óculos',
    labels: ['glasses', 'eyeglasses', 'spectacles', 'sunglasses'],
  },
  {
    label: 'planta ou vaso',
    labels: ['plant', 'potted plant', 'flower pot', 'vase', 'houseplant'],
  },
];

// ─── Análise via GPT-4o-mini ──────────────────────────────────────────────────

async function analyzeImage(
  base64: string,
  target: { label: string; labels: string[] }
): Promise<{ found: boolean; message: string; apiError: boolean }> {
  const key = process.env.EXPO_PUBLIC_OPENAI_KEY;
  if (!key) {
    return { found: false, message: 'Verificação indisponível.', apiError: true };
  }

  const labelsStr = target.labels.join(', ');

  try {
    const res = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${key}`,
      },
      body: JSON.stringify({
        model: 'gpt-4o-mini',
        max_tokens: 60,
        messages: [
          {
            role: 'system',
            content:
              'You are an object detector for a mobile alarm app. ' +
              'The user must photograph a specific household object to dismiss their alarm. ' +
              'Be LENIENT — if the object is partially visible or at an angle, still accept it. ' +
              'Respond ONLY with valid JSON: {"found": true/false, "reason": "one sentence"}. ' +
              'No markdown, no code blocks, only raw JSON.',
          },
          {
            role: 'user',
            content: [
              {
                type: 'text',
                text: `The user is looking for: "${target.label}" (acceptable terms: ${labelsStr}). Is any of these objects visible in the image? Be lenient with partial visibility.`,
              },
              {
                type: 'image_url',
                image_url: {
                  url: `data:image/jpeg;base64,${base64}`,
                  detail: 'low',
                },
              },
            ],
          },
        ],
      }),
    });

    if (!res.ok) {
      return { found: false, message: 'Erro na verificação. Tente novamente.', apiError: true };
    }

    const data = await res.json();
    const content: string = data?.choices?.[0]?.message?.content ?? '{}';

    // Parse robusto — remove possíveis code blocks
    const clean = content.replace(/```[\w]*\n?/g, '').trim();
    const json = JSON.parse(clean);

    return {
      found:    json.found === true,
      message:  json.reason ?? '',
      apiError: false,
    };
  } catch {
    return {
      found:    false,
      message:  'Erro ao verificar a foto. Tente novamente.',
      apiError: true,
    };
  }
}

// ─── Componente ───────────────────────────────────────────────────────────────

type Stage = 'intro' | 'camera' | 'analyzing' | 'failed';

export default function ObjectHuntMission({ onComplete }: { onComplete: () => void }) {
  const [permission, requestPermission] = useCameraPermissions();
  const [target]      = useState(() => OBJECTS[Math.floor(Math.random() * OBJECTS.length)]);
  const [stage,       setStage]       = useState<Stage>('intro');
  const [photoUri,    setPhotoUri]     = useState<string | null>(null);
  const [failMessage, setFailMessage] = useState('');
  const [attempts,    setAttempts]    = useState(0);
  const [apiErrors,   setApiErrors]   = useState(0);
  const cameraRef = useRef<CameraView>(null);

  const openCamera = async () => {
    if (!permission?.granted) {
      const result = await requestPermission();
      if (!result.granted) return;
    }
    setStage('camera');
  };

  const takePicture = async () => {
    try {
      const result = await cameraRef.current?.takePictureAsync({
        quality: 0.5,
        base64: true,
      });
      if (!result?.base64) return;

      setPhotoUri(result.uri);
      setStage('analyzing');

      // Após 3 erros de API consecutivos, aceita a foto sem verificação
      if (apiErrors >= 3) {
        onComplete();
        return;
      }

      const analysis = await analyzeImage(result.base64, target);

      if (analysis.found) {
        onComplete();
      } else {
        const newAttempts = attempts + 1;
        setAttempts(newAttempts);

        if (analysis.apiError) {
          setApiErrors(e => e + 1);
        }

        // Após 5 tentativas totais, aceita sem verificação
        if (newAttempts >= 5) {
          onComplete();
          return;
        }

        setFailMessage(
          analysis.apiError
            ? 'Erro na verificação. Tente fotografar novamente.'
            : (analysis.message || `"${target.label}" não encontrado. Tente enquadrar melhor.`)
        );
        setStage('failed');
      }
    } catch {
      setFailMessage('Erro ao tirar foto. Tente novamente.');
      setStage('failed');
    }
  };

  const retry = () => {
    setPhotoUri(null);
    setStage('camera');
  };

  // ── Intro ────────────────────────────────────────────────────────────────
  if (stage === 'intro') {
    return (
      <View style={s.container}>
        <View style={s.card}>
          <View style={s.iconWrap}>
            <Ionicons name="locate-outline" size={32} color={colors.primary} />
          </View>
          <Text style={s.huntTitle}>Caca ao Objeto</Text>
          <Text style={s.huntSub}>Encontre e fotografe o objeto abaixo para desligar o alarme</Text>

          <View style={s.targetBox}>
            <Text style={s.targetTag}>ENCONTRE</Text>
            <Text style={s.targetLabel}>{target.label}</Text>
          </View>

          <Text style={s.hint}>Procure o objeto no seu ambiente e tire uma foto clara.</Text>

          <TouchableOpacity style={s.mainBtn} onPress={openCamera}>
            <Ionicons name="camera" size={20} color="#fff" />
            <Text style={s.mainBtnText}>Abrir camera</Text>
          </TouchableOpacity>

          {attempts > 0 && (
            <Text style={s.attemptsText}>
              {attempts} tentativa{attempts !== 1 ? 's' : ''} •{' '}
              {5 - attempts} restante{5 - attempts !== 1 ? 's' : ''}
            </Text>
          )}
        </View>
      </View>
    );
  }

  // ── Câmera ───────────────────────────────────────────────────────────────
  if (stage === 'camera') {
    return (
      <View style={s.container}>
        <CameraView ref={cameraRef} style={StyleSheet.absoluteFill} facing="back" />

        <View style={s.cameraOverlayTop}>
          <TouchableOpacity style={s.backBtn} onPress={() => setStage('intro')}>
            <Ionicons name="chevron-back" size={22} color="#fff" />
          </TouchableOpacity>
          <View style={s.targetPill}>
            <Text style={s.targetPillText}>{target.label}</Text>
          </View>
        </View>

        <View style={s.framingGuide} pointerEvents="none">
          <View style={s.framingCornerTL} />
          <View style={s.framingCornerTR} />
          <View style={s.framingCornerBL} />
          <View style={s.framingCornerBR} />
        </View>

        <View style={s.cameraOverlayBottom}>
          <Text style={s.cameraHint}>Enquadre bem o objeto e tire a foto</Text>
          <TouchableOpacity style={s.captureBtn} onPress={takePicture}>
            <View style={s.captureInner} />
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  // ── Analisando ───────────────────────────────────────────────────────────
  if (stage === 'analyzing') {
    return (
      <View style={s.container}>
        {photoUri && (
          <Image source={{ uri: photoUri }} style={StyleSheet.absoluteFill} blurRadius={3} />
        )}
        <View style={[StyleSheet.absoluteFill, s.analyzingOverlay]}>
          <ActivityIndicator size="large" color={colors.primary} />
          <Text style={s.analyzingText}>Verificando...</Text>
          <Text style={s.analyzingHint}>Procurando por: {target.label}</Text>
        </View>
      </View>
    );
  }

  // ── Falhou ───────────────────────────────────────────────────────────────
  if (stage === 'failed') {
    return (
      <View style={s.container}>
        {photoUri && (
          <Image source={{ uri: photoUri }} style={StyleSheet.absoluteFill} blurRadius={2} />
        )}
        <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.75)' }]} />

        <View style={[s.card, { borderColor: colors.danger + '66' }]}>
          <Ionicons name="close-circle" size={56} color={colors.danger} />
          <Text style={s.failTitle}>Objeto nao encontrado</Text>
          <Text style={s.failSub}>{failMessage}</Text>

          <View style={s.targetBox}>
            <Text style={s.targetTag}>PROCURE</Text>
            <Text style={s.targetLabel}>{target.label}</Text>
          </View>

          {attempts < 5 && (
            <Text style={s.attemptsText}>
              {5 - attempts} tentativa{5 - attempts !== 1 ? 's' : ''} restante{5 - attempts !== 1 ? 's' : ''}
            </Text>
          )}

          <TouchableOpacity style={s.mainBtn} onPress={retry}>
            <Ionicons name="camera" size={20} color="#fff" />
            <Text style={s.mainBtnText}>Tentar novamente</Text>
          </TouchableOpacity>

          <TouchableOpacity style={s.secondaryBtn} onPress={() => setStage('intro')}>
            <Text style={s.secondaryBtnText}>Ver instrucoes</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  return null;
}

// ─── Estilos ─────────────────────────────────────────────────────────────────
const CORNER_SIZE = 20;
const CORNER_THICK = 3;
const CORNER_COLOR = 'rgba(255,255,255,0.8)';

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background, justifyContent: 'center' },

  card: {
    margin: spacing.lg, backgroundColor: colors.card,
    borderRadius: radius.lg, padding: spacing.xl,
    alignItems: 'center', gap: spacing.md,
    borderWidth: 1, borderColor: colors.border,
  },
  iconWrap: {
    width: 60, height: 60, borderRadius: 18,
    backgroundColor: colors.primary + '18',
    alignItems: 'center', justifyContent: 'center',
  },
  huntTitle:  { fontSize: 26, fontWeight: '800', color: colors.textPrimary },
  huntSub:    { fontSize: 14, color: colors.textMuted, textAlign: 'center', lineHeight: 20 },

  targetBox: {
    alignItems: 'center', width: '100%',
    backgroundColor: colors.primary + '12',
    borderRadius: radius.md, borderWidth: 1.5, borderColor: colors.primary + '60',
    paddingHorizontal: spacing.lg, paddingVertical: spacing.md, gap: 4,
  },
  targetTag:   { fontSize: 10, fontWeight: '800', color: colors.primary, letterSpacing: 1.5 },
  targetLabel: { fontSize: 22, fontWeight: '800', color: colors.textPrimary, textAlign: 'center' },

  hint:          { fontSize: 13, color: colors.textMuted, textAlign: 'center', lineHeight: 19 },
  attemptsText:  { fontSize: 12, color: colors.textMuted },

  mainBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    backgroundColor: colors.primary, borderRadius: radius.md,
    paddingHorizontal: spacing.xl, paddingVertical: 16,
    width: '100%', justifyContent: 'center',
  },
  mainBtnText:   { color: '#fff', fontWeight: '700', fontSize: 17 },
  secondaryBtn:  { paddingVertical: 10 },
  secondaryBtnText: { color: colors.textMuted, fontSize: 14 },

  // Câmera
  cameraOverlayTop: {
    position: 'absolute', top: 0, left: 0, right: 0,
    paddingTop: 50, paddingHorizontal: spacing.md,
    flexDirection: 'row', alignItems: 'center', gap: spacing.sm,
  },
  backBtn: {
    width: 40, height: 40, borderRadius: 20,
    backgroundColor: 'rgba(0,0,0,0.5)', alignItems: 'center', justifyContent: 'center',
  },
  targetPill: {
    backgroundColor: 'rgba(0,0,0,0.6)',
    borderRadius: radius.full, paddingHorizontal: 14, paddingVertical: 8,
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)',
  },
  targetPillText: { color: '#fff', fontWeight: '600', fontSize: 14 },

  framingGuide: {
    position: 'absolute', top: '28%', left: '12%', right: '12%', bottom: '28%',
  },
  framingCornerTL: {
    position: 'absolute', top: 0, left: 0, width: CORNER_SIZE, height: CORNER_SIZE,
    borderTopWidth: CORNER_THICK, borderLeftWidth: CORNER_THICK,
    borderColor: CORNER_COLOR, borderTopLeftRadius: 4,
  },
  framingCornerTR: {
    position: 'absolute', top: 0, right: 0, width: CORNER_SIZE, height: CORNER_SIZE,
    borderTopWidth: CORNER_THICK, borderRightWidth: CORNER_THICK,
    borderColor: CORNER_COLOR, borderTopRightRadius: 4,
  },
  framingCornerBL: {
    position: 'absolute', bottom: 0, left: 0, width: CORNER_SIZE, height: CORNER_SIZE,
    borderBottomWidth: CORNER_THICK, borderLeftWidth: CORNER_THICK,
    borderColor: CORNER_COLOR, borderBottomLeftRadius: 4,
  },
  framingCornerBR: {
    position: 'absolute', bottom: 0, right: 0, width: CORNER_SIZE, height: CORNER_SIZE,
    borderBottomWidth: CORNER_THICK, borderRightWidth: CORNER_THICK,
    borderColor: CORNER_COLOR, borderBottomRightRadius: 4,
  },

  cameraOverlayBottom: {
    position: 'absolute', bottom: 0, left: 0, right: 0,
    paddingBottom: 50, alignItems: 'center', gap: 16,
  },
  cameraHint: {
    color: 'rgba(255,255,255,0.85)', fontSize: 13, fontWeight: '500',
    backgroundColor: 'rgba(0,0,0,0.55)', paddingHorizontal: 16, paddingVertical: 6,
    borderRadius: radius.full,
  },
  captureBtn: {
    width: 76, height: 76, borderRadius: 38,
    borderWidth: 4, borderColor: '#fff',
    alignItems: 'center', justifyContent: 'center',
  },
  captureInner: { width: 56, height: 56, borderRadius: 28, backgroundColor: '#fff' },

  // Analisando
  analyzingOverlay: {
    backgroundColor: 'rgba(0,0,0,0.7)',
    alignItems: 'center', justifyContent: 'center', gap: 16,
  },
  analyzingText: { color: '#fff', fontSize: 20, fontWeight: '700' },
  analyzingHint: { color: 'rgba(255,255,255,0.6)', fontSize: 13 },

  // Falhou
  failTitle: { fontSize: 22, fontWeight: '700', color: colors.textPrimary },
  failSub:   { fontSize: 13, color: colors.textMuted, textAlign: 'center', lineHeight: 19 },
});
