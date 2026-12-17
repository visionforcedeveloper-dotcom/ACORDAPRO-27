/**
 * PhotoMission — Selfie para provar que acordou
 *
 * Usa GPT-4o-mini Vision para verificar se a pessoa está acordada
 * (rosto visível, olhos abertos, não deitada/dormindo).
 * Fallback: após 3 tentativas ou erro de API, aceita qualquer foto.
 */
import { useState, useRef } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Image, ActivityIndicator } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { Ionicons } from '@expo/vector-icons';
import { colors, spacing, radius } from '../theme';

async function verifyAwake(base64: string): Promise<{ awake: boolean; message: string; apiError: boolean }> {
  const key = process.env.EXPO_PUBLIC_OPENAI_KEY;
  if (!key) return { awake: true, message: '', apiError: true };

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
              'You are checking if someone is awake for an alarm app. ' +
              'Respond ONLY with valid JSON: {"awake": true/false, "reason": "one sentence"}. ' +
              'Return awake:true if a human face is visible and the person appears to be awake (eyes open or at least sitting up). ' +
              'Return awake:false ONLY if the image is completely dark, no face visible, or person is clearly still lying down with eyes closed. ' +
              'Be LENIENT — if unsure, return awake:true.',
          },
          {
            role: 'user',
            content: [
              {
                type: 'text',
                text: 'Is this person awake? They just took a selfie to dismiss their alarm.',
              },
              {
                type: 'image_url',
                image_url: { url: `data:image/jpeg;base64,${base64}`, detail: 'low' },
              },
            ],
          },
        ],
      }),
    });

    if (!res.ok) return { awake: true, message: '', apiError: true };

    const data = await res.json();
    const content = data?.choices?.[0]?.message?.content ?? '{}';
    const clean = content.replace(/```[\w]*\n?/g, '').trim();
    const json = JSON.parse(clean);
    return {
      awake:    json.awake !== false,
      message:  json.reason ?? '',
      apiError: false,
    };
  } catch {
    return { awake: true, message: '', apiError: true };
  }
}

type Stage = 'camera' | 'analyzing' | 'failed';

export default function PhotoMission({ onComplete }: { onComplete: () => void }) {
  const [permission, requestPermission] = useCameraPermissions();
  const [photo,       setPhoto]       = useState<string | null>(null);
  const [stage,       setStage]       = useState<Stage>('camera');
  const [failMessage, setFailMessage] = useState('');
  const [attempts,    setAttempts]    = useState(0);
  const cameraRef = useRef<CameraView>(null);

  if (!permission?.granted) {
    return (
      <View style={s.container}>
        <View style={s.permBox}>
          <Ionicons name="camera-outline" size={48} color={colors.primary} />
          <Text style={s.title}>Missão: Selfie</Text>
          <Text style={s.desc}>Precisamos da câmera para esta missão.</Text>
          <TouchableOpacity style={s.btn} onPress={requestPermission}>
            <Ionicons name="camera" size={18} color="#fff" />
            <Text style={s.btnText}>Permitir câmera</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  const takePicture = async () => {
    try {
      const result = await cameraRef.current?.takePictureAsync({ quality: 0.5, base64: true });
      if (!result?.base64) return;

      setPhoto(result.uri);
      setStage('analyzing');

      const newAttempts = attempts + 1;
      setAttempts(newAttempts);

      // Após 3 tentativas aceita sem verificação
      if (newAttempts >= 3) {
        onComplete();
        return;
      }

      const check = await verifyAwake(result.base64);

      if (check.awake || check.apiError) {
        onComplete();
      } else {
        setFailMessage(check.message || 'Rosto não detectado. Tire a selfie com o rosto visível!');
        setStage('failed');
      }
    } catch {
      onComplete(); // fallback: aceita se houver erro
    }
  };

  const retry = () => {
    setPhoto(null);
    setStage('camera');
  };

  // ── Câmera ────────────────────────────────────────────────────────────────
  if (stage === 'camera') {
    return (
      <View style={s.container}>
        <CameraView ref={cameraRef} style={StyleSheet.absoluteFill} facing="front" />
        <View style={s.cameraTop}>
          <Text style={s.cameraLabel}>Prove que acordou</Text>
          <Text style={s.cameraHint}>Tire uma selfie com seu rosto visível</Text>
        </View>
        <View style={s.cameraBottom}>
          <TouchableOpacity style={s.captureBtn} onPress={takePicture}>
            <View style={s.captureInner} />
          </TouchableOpacity>
          {attempts > 0 && (
            <Text style={s.attemptsText}>{3 - attempts} tentativa{3 - attempts !== 1 ? 's' : ''} restante{3 - attempts !== 1 ? 's' : ''}</Text>
          )}
        </View>
      </View>
    );
  }

  // ── Analisando ────────────────────────────────────────────────────────────
  if (stage === 'analyzing') {
    return (
      <View style={s.container}>
        {photo && <Image source={{ uri: photo }} style={StyleSheet.absoluteFill} blurRadius={3} />}
        <View style={[StyleSheet.absoluteFill, s.analyzingOverlay]}>
          <ActivityIndicator size="large" color="#fff" />
          <Text style={s.analyzingText}>Verificando...</Text>
        </View>
      </View>
    );
  }

  // ── Falhou ────────────────────────────────────────────────────────────────
  return (
    <View style={s.container}>
      {photo && <Image source={{ uri: photo }} style={StyleSheet.absoluteFill} blurRadius={3} />}
      <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.75)' }]} />
      <View style={s.failCard}>
        <Ionicons name="eye-off-outline" size={48} color={colors.danger} />
        <Text style={s.failTitle}>Rosto nao detectado</Text>
        <Text style={s.failSub}>{failMessage}</Text>
        <TouchableOpacity style={s.retryBtn} onPress={retry}>
          <Ionicons name="camera" size={18} color="#fff" />
          <Text style={s.retryBtnText}>Tentar novamente</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#000' },

  permBox: {
    flex: 1, alignItems: 'center', justifyContent: 'center',
    gap: spacing.md, padding: spacing.xl, backgroundColor: colors.background,
  },
  title:    { fontSize: 22, fontWeight: '700', color: colors.textPrimary },
  desc:     { fontSize: 14, color: colors.textMuted, textAlign: 'center' },
  btn: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    backgroundColor: colors.primary, paddingHorizontal: spacing.xl,
    paddingVertical: 14, borderRadius: radius.md,
  },
  btnText: { color: '#fff', fontWeight: '700', fontSize: 16 },

  cameraTop: {
    position: 'absolute', top: 0, left: 0, right: 0,
    paddingTop: 20, paddingHorizontal: spacing.lg,
    backgroundColor: 'rgba(0,0,0,0.5)', alignItems: 'center', paddingBottom: 16,
  },
  cameraLabel: { color: '#fff', fontSize: 18, fontWeight: '700' },
  cameraHint:  { color: 'rgba(255,255,255,0.7)', fontSize: 13, marginTop: 4 },

  cameraBottom: {
    position: 'absolute', bottom: 0, left: 0, right: 0,
    paddingBottom: 48, alignItems: 'center', gap: 12,
    backgroundColor: 'rgba(0,0,0,0.35)',
  },
  captureBtn: {
    width: 76, height: 76, borderRadius: 38,
    borderWidth: 4, borderColor: '#fff',
    alignItems: 'center', justifyContent: 'center',
    marginTop: 16,
  },
  captureInner: { width: 56, height: 56, borderRadius: 28, backgroundColor: '#fff' },
  attemptsText: { color: 'rgba(255,255,255,0.6)', fontSize: 12 },

  analyzingOverlay: {
    backgroundColor: 'rgba(0,0,0,0.6)',
    alignItems: 'center', justifyContent: 'center', gap: 16,
  },
  analyzingText: { color: '#fff', fontSize: 18, fontWeight: '700' },

  failCard: {
    position: 'absolute', bottom: 0, left: 0, right: 0,
    backgroundColor: 'rgba(0,0,0,0.9)',
    padding: spacing.xl, paddingBottom: 48,
    alignItems: 'center', gap: 12,
    borderTopLeftRadius: 24, borderTopRightRadius: 24,
  },
  failTitle: { fontSize: 20, fontWeight: '700', color: '#fff' },
  failSub:   { fontSize: 13, color: 'rgba(255,255,255,0.6)', textAlign: 'center', lineHeight: 20 },
  retryBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    backgroundColor: colors.primary, borderRadius: radius.md,
    paddingHorizontal: spacing.xl, paddingVertical: 14, marginTop: 8,
  },
  retryBtnText: { color: '#fff', fontWeight: '700', fontSize: 15 },
});
