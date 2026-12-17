/**
 * PoseCamera
 *
 * Exibe a câmera ao vivo (expo-camera) com esqueleto SVG sobreposto.
 * Os keypoints chegam de fora via prop onKeypoints — gerados pelo módulo
 * nativo PoseDetectionModule quando disponível, ou pelo acelerômetro como
 * fallback.
 *
 * Quando PoseDetectionModule não está disponível (build sem o plugin nativo),
 * o componente exibe só a câmera sem esqueleto e chama onKeypoints com [].
 */

import React, { useEffect, useRef, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  NativeModules,
  NativeEventEmitter,
  TouchableOpacity,
  ViewStyle,
} from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import Svg, { Circle, Line, G } from 'react-native-svg';
import { Ionicons } from '@expo/vector-icons';
import { colors, radius, spacing } from '../theme';

// ─── Tipos ────────────────────────────────────────────────────────────────────

export interface Keypoint {
  name: string;
  x: number;         // 0–1 normalizado, -1 se não detectado
  y: number;         // 0–1 normalizado, -1 se não detectado
  confidence: number;
}

interface Props {
  facing?: 'front' | 'back';
  onKeypoints?: (keypoints: Keypoint[]) => void;
  skeletonColor?: string;
  dotColor?: string;
  showDots?: boolean;
  style?: ViewStyle;
  width?: number;
  height?: number;
}

// ─── Conexões do esqueleto ────────────────────────────────────────────────────

const SKELETON_CONNECTIONS: [string, string][] = [
  ['leftEar', 'leftEye'], ['rightEar', 'rightEye'],
  ['leftEye', 'nose'], ['rightEye', 'nose'],
  ['nose', 'neck'],
  ['neck', 'leftShoulder'], ['neck', 'rightShoulder'],
  ['leftShoulder', 'leftElbow'], ['leftElbow', 'leftWrist'],
  ['rightShoulder', 'rightElbow'], ['rightElbow', 'rightWrist'],
  ['leftShoulder', 'rightShoulder'],
  ['leftShoulder', 'leftHip'], ['rightShoulder', 'rightHip'],
  ['leftHip', 'rightHip'],
  ['leftHip', 'leftKnee'], ['leftKnee', 'leftAnkle'],
  ['rightHip', 'rightKnee'], ['rightKnee', 'rightAnkle'],
];

const MAJOR_JOINTS = new Set([
  'leftShoulder', 'rightShoulder',
  'leftElbow', 'rightElbow',
  'leftWrist', 'rightWrist',
  'leftHip', 'rightHip',
  'leftKnee', 'rightKnee',
  'leftAnkle', 'rightAnkle',
]);

// ─── Componente ───────────────────────────────────────────────────────────────

const { PoseDetectionModule } = NativeModules;
const NATIVE_POSE_AVAILABLE = !!PoseDetectionModule;

export default function PoseCamera({
  facing = 'back',
  onKeypoints,
  skeletonColor = '#ffffff',
  dotColor,
  showDots = true,
  style,
  width = 340,
  height = 440,
}: Props) {
  const [permission, requestPermission] = useCameraPermissions();
  const [keypoints, setKeypoints] = React.useState<Keypoint[]>([]);
  const subRef = useRef<any>(null);

  const dotC = dotColor || skeletonColor;

  // Se módulo nativo disponível: assina eventos dele
  // (ele gerencia sua própria câmera internamente — NÃO renderiza CameraView)
  useEffect(() => {
    if (!NATIVE_POSE_AVAILABLE) return;
    if (!permission?.granted) return;

    const emitter = new NativeEventEmitter(PoseDetectionModule);
    subRef.current = emitter.addListener(
      'onPoseDetected',
      (data: { keypoints: Keypoint[] }) => {
        const kps = data.keypoints || [];
        setKeypoints(kps);
        onKeypoints?.(kps);
      }
    );

    PoseDetectionModule.startPoseDetection(facing).catch((e: Error) => {
      console.warn('[PoseCamera] startPoseDetection error:', e.message);
    });

    return () => {
      subRef.current?.remove();
      PoseDetectionModule.stopPoseDetection().catch(() => {});
    };
  }, [permission?.granted, facing]);

  // Converte coordenadas normalizadas para pixels
  const toPixel = useCallback(
    (kp: Keypoint) => ({ x: kp.x * width, y: kp.y * height }),
    [width, height]
  );

  const isVisible = (kp: Keypoint | undefined) =>
    kp && kp.x >= 0 && kp.y >= 0 && kp.confidence > 0.3;

  const kpMap = React.useMemo(() => {
    const map: Record<string, Keypoint> = {};
    for (const kp of keypoints) map[kp.name] = kp;
    return map;
  }, [keypoints]);

  // ── Sem permissão ──
  if (!permission?.granted) {
    return (
      <View style={[st.container, { width, height }, style]}>
        <View style={st.permBox}>
          <Ionicons name="camera-outline" size={40} color={colors.textMuted} />
          <Text style={st.permTitle}>Câmera necessária</Text>
          <TouchableOpacity style={st.permBtn} onPress={requestPermission}>
            <Text style={st.permBtnText}>Permitir câmera</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  return (
    <View style={[{ width, height, overflow: 'hidden' }, style]}>

      {/* Módulo nativo disponível: ele gerencia a câmera, não exibimos CameraView */}
      {/* Módulo nativo indisponível: exibimos CameraView do expo-camera normalmente */}
      {!NATIVE_POSE_AVAILABLE && (
        <CameraView
          style={StyleSheet.absoluteFill}
          facing={facing}
        />
      )}

      {/* Quando nativo não disponível, mostra aviso de fallback */}
      {!NATIVE_POSE_AVAILABLE && (
        <View style={st.fallbackBanner}>
          <Ionicons name="information-circle-outline" size={14} color="#fff" />
          <Text style={st.fallbackText}>Detecção por acelerômetro</Text>
        </View>
      )}

      {/* Overlay escuro leve */}
      <View style={st.overlay} />

      {/* Esqueleto SVG — só renderiza se há keypoints */}
      {keypoints.length > 0 && (
        <Svg style={StyleSheet.absoluteFill} width={width} height={height}>
          <G>
            {SKELETON_CONNECTIONS.map(([nameA, nameB], i) => {
              const a = kpMap[nameA];
              const b = kpMap[nameB];
              if (!isVisible(a) || !isVisible(b)) return null;
              const pa = toPixel(a!);
              const pb = toPixel(b!);
              return (
                <Line
                  key={`line-${i}`}
                  x1={pa.x} y1={pa.y}
                  x2={pb.x} y2={pb.y}
                  stroke={skeletonColor}
                  strokeWidth={2.5}
                  strokeLinecap="round"
                  opacity={0.9}
                />
              );
            })}
            {showDots && keypoints.map((kp) => {
              if (!isVisible(kp)) return null;
              const p = toPixel(kp);
              return (
                <Circle
                  key={`dot-${kp.name}`}
                  cx={p.x} cy={p.y}
                  r={MAJOR_JOINTS.has(kp.name) ? 5 : 3}
                  fill={dotC}
                  opacity={Math.max(0.5, kp.confidence)}
                />
              );
            })}
          </G>
        </Svg>
      )}
    </View>
  );
}

const st = StyleSheet.create({
  container: {
    backgroundColor: '#000',
    alignItems: 'center', justifyContent: 'center',
    borderRadius: radius.lg,
  },
  permBox: { alignItems: 'center', gap: spacing.md, padding: spacing.lg },
  permTitle: { fontSize: 16, fontWeight: '600', color: colors.textPrimary },
  permBtn: {
    backgroundColor: colors.primary, borderRadius: radius.md,
    paddingHorizontal: 24, paddingVertical: 12,
  },
  permBtnText: { color: '#fff', fontWeight: '700' },
  overlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.08)',
  },
  fallbackBanner: {
    position: 'absolute', top: 10, left: 10,
    flexDirection: 'row', alignItems: 'center', gap: 4,
    backgroundColor: 'rgba(0,0,0,0.55)',
    paddingHorizontal: 8, paddingVertical: 4,
    borderRadius: radius.full,
  },
  fallbackText: { color: '#fff', fontSize: 11 },
});
