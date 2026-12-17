/**
 * PoseOverlay
 *
 * Câmera ao vivo + rastreamento corporal MediaPipe em tempo real.
 * Usado em contextos menores (ex: preview, onboarding).
 * Para missões fullscreen use ExerciseMissionLayout.
 *
 * Motor: Google MediaPipe Pose Landmarker Lite (33 landmarks)
 * Esqueleto: verde neon #A4F000, apenas articulações principais
 */

import React, { useEffect, useRef, useState } from 'react';
import {
  View, StyleSheet, Text, TouchableOpacity, NativeModules,
} from 'react-native';
import { CameraView, useCameraPermissions, CameraType } from 'expo-camera';
import Svg, { Circle, Line, G } from 'react-native-svg';
import { Ionicons } from '@expo/vector-icons';
import { colors, radius, spacing } from '../theme';

// ─── Tipos ────────────────────────────────────────────────────────────────────

export interface PoseKeypoint {
  name:        string;
  x:           number; // 0–1 normalizado
  y:           number; // 0–1 normalizado
  z?:          number;
  visibility:  number; // 0–1
  confidence:  number; // alias de visibility
}

export type PoseName =
  | 'stand' | 'squat' | 'pushup_up' | 'pushup_down' | 'jack_open' | 'jack_closed';

interface Props {
  facing?:       CameraType;
  width?:        number;
  height?:       number;
  skeletonColor?: string;
  pose?:         PoseName;
  onKeypoints?:  (kps: PoseKeypoint[]) => void;
}

// ─── Módulo nativo ────────────────────────────────────────────────────────────

const { PoseDetectionModule: NativePose } = NativeModules;
const NATIVE_AVAILABLE = !!(NativePose?.startCamera);
const CAPTURE_INTERVAL = 200; // ms — mantido para compatibilidade

// ─── Visual ───────────────────────────────────────────────────────────────────

const SKELETON_COLOR = '#0A84FF'; // azul iOS
const MIN_VISIBILITY = 0.45;

// Apenas articulações principais — sem face, dedos, pés
const CONNECTIONS: [string, string][] = [
  ['left_shoulder',  'right_shoulder'],
  ['left_shoulder',  'left_hip'],
  ['right_shoulder', 'right_hip'],
  ['left_hip',       'right_hip'],
  ['left_shoulder',  'left_elbow'],
  ['left_elbow',     'left_wrist'],
  ['right_shoulder', 'right_elbow'],
  ['right_elbow',    'right_wrist'],
  ['left_hip',       'left_knee'],
  ['left_knee',      'left_ankle'],
  ['right_hip',      'right_knee'],
  ['right_knee',     'right_ankle'],
];

const JOINT_RADII: Record<string, number> = {
  left_shoulder: 7, right_shoulder: 7,
  left_hip: 7,      right_hip: 7,
  left_elbow: 5,    right_elbow: 5,
  left_wrist: 5,    right_wrist: 5,
  left_knee: 5,     right_knee: 5,
  left_ankle: 5,    right_ankle: 5,
};

// ─── Poses fallback ───────────────────────────────────────────────────────────

type KP = Record<string, [number, number]>;
const POSES: Record<PoseName, KP> = {
  stand: {
    left_shoulder:[.36,.20], right_shoulder:[.64,.20],
    left_elbow:[.27,.36],    right_elbow:[.73,.36],
    left_wrist:[.22,.50],    right_wrist:[.78,.50],
    left_hip:[.40,.50],      right_hip:[.60,.50],
    left_knee:[.38,.68],     right_knee:[.62,.68],
    left_ankle:[.38,.86],    right_ankle:[.62,.86],
  },
  squat: {
    left_shoulder:[.36,.38], right_shoulder:[.64,.38],
    left_elbow:[.28,.52],    right_elbow:[.72,.52],
    left_wrist:[.24,.64],    right_wrist:[.76,.64],
    left_hip:[.40,.60],      right_hip:[.60,.60],
    left_knee:[.28,.74],     right_knee:[.72,.74],
    left_ankle:[.30,.88],    right_ankle:[.70,.88],
  },
  pushup_up: {
    left_shoulder:[.24,.36], right_shoulder:[.24,.50],
    left_elbow:[.48,.34],    right_elbow:[.48,.52],
    left_wrist:[.70,.34],    right_wrist:[.70,.52],
    left_hip:[.58,.42],      right_hip:[.58,.50],
    left_knee:[.76,.42],     right_knee:[.76,.50],
    left_ankle:[.92,.42],    right_ankle:[.92,.50],
  },
  pushup_down: {
    left_shoulder:[.22,.46], right_shoulder:[.22,.56],
    left_elbow:[.42,.44],    right_elbow:[.42,.58],
    left_wrist:[.60,.44],    right_wrist:[.60,.58],
    left_hip:[.58,.48],      right_hip:[.58,.54],
    left_knee:[.76,.46],     right_knee:[.76,.54],
    left_ankle:[.92,.46],    right_ankle:[.92,.54],
  },
  jack_open: {
    left_shoulder:[.36,.19], right_shoulder:[.64,.19],
    left_elbow:[.16,.10],    right_elbow:[.84,.10],
    left_wrist:[.06,.06],    right_wrist:[.94,.06],
    left_hip:[.40,.50],      right_hip:[.60,.50],
    left_knee:[.26,.68],     right_knee:[.74,.68],
    left_ankle:[.18,.85],    right_ankle:[.82,.85],
  },
  jack_closed: {
    left_shoulder:[.36,.19], right_shoulder:[.64,.19],
    left_elbow:[.28,.36],    right_elbow:[.72,.36],
    left_wrist:[.22,.50],    right_wrist:[.78,.50],
    left_hip:[.42,.50],      right_hip:[.58,.50],
    left_knee:[.44,.68],     right_knee:[.56,.68],
    left_ankle:[.45,.86],    right_ankle:[.55,.86],
  },
};

// ─── Cover-mapping ────────────────────────────────────────────────────────────
// Espelhamento já é feito nos módulos nativos (iOS: 1-x, Android: bitmap flip)
// Aqui apenas compensamos o corte do cover

function buildMapper(camW: number, camH: number, imgW: number, imgH: number) {
  const scale     = Math.max(camW / imgW, camH / imgH);
  const renderedW = imgW * scale;
  const renderedH = imgH * scale;
  const offsetX   = (renderedW - camW) / 2;
  const offsetY   = (renderedH - camH) / 2;
  return (nx: number, ny: number): [number, number] => [
    nx * renderedW - offsetX,
    ny * renderedH - offsetY,
  ];
}

// ─── Suavização exponencial ───────────────────────────────────────────────────

const ALPHA = 0.6;

function smoothKeypoints(
  prev: Record<string, PoseKeypoint>,
  next: PoseKeypoint[],
): PoseKeypoint[] {
  return next.map(kp => {
    if (kp.visibility < MIN_VISIBILITY || kp.x < 0 || kp.y < 0) return kp;
    const p = prev[kp.name];
    if (!p || p.visibility < MIN_VISIBILITY || p.x < 0) return kp;
    return {
      ...kp,
      x: ALPHA * kp.x + (1 - ALPHA) * p.x,
      y: ALPHA * kp.y + (1 - ALPHA) * p.y,
    };
  });
}

// ─── Componente ───────────────────────────────────────────────────────────────

export default function PoseOverlay({
  facing        = 'front',
  width         = 340,
  height        = 420,
  skeletonColor = SKELETON_COLOR,
  pose          = 'stand',
  onKeypoints,
}: Props) {
  const [permission, requestPermission] = useCameraPermissions();
  const [keypoints, setKeypoints]       = useState<PoseKeypoint[]>([]);
  const [photoSize, setPhotoSize]       = useState({ w: 480, h: 640 });

  const prevKpRef = useRef<Record<string, PoseKeypoint>>({});
  const onKpRef   = useRef(onKeypoints);
  useEffect(() => { onKpRef.current = onKeypoints; }, [onKeypoints]);

  useEffect(() => {
    if (!permission?.granted && permission?.canAskAgain !== false) requestPermission();
  }, []);

  // Loop de captura — sem stage check, sempre ativo quando câmera disponível
  useEffect(() => {
    if (!permission?.granted || !NATIVE_AVAILABLE) return;

    NativePose.startCamera?.();

    const { NativeEventEmitter } = require('react-native');
    const emitter = new NativeEventEmitter(NativePose);
    const sub = emitter.addListener('onPoseDetected', (event: {
      keypoints: PoseKeypoint[];
      imageWidth: number;
      imageHeight: number;
    }) => {
      if (event.imageWidth > 0 && event.imageHeight > 0) {
        setPhotoSize(prev =>
          prev.w === event.imageWidth && prev.h === event.imageHeight
            ? prev : { w: event.imageWidth, h: event.imageHeight }
        );
      }
      const result = event.keypoints;
      if (result?.length) {
        const smoothed = smoothKeypoints(prevKpRef.current, result);
        const map: Record<string, PoseKeypoint> = {};
        for (const kp of smoothed) map[kp.name] = kp;
        prevKpRef.current = map;
        setKeypoints(smoothed);
        onKpRef.current?.(smoothed);
      }
    });

    return () => {
      sub.remove();
      NativePose.stopCamera?.();
    };
  }, [permission?.granted]);

  const toPixel = React.useMemo(
    () => buildMapper(width, height, photoSize.w, photoSize.h),
    [width, height, photoSize],
  );

  const kpMap = React.useMemo(() => {
    const m: Record<string, PoseKeypoint> = {};
    for (const kp of keypoints) m[kp.name] = kp;
    return m;
  }, [keypoints]);

  const fallback = React.useMemo(() => POSES[pose] ?? POSES.stand, [pose]);

  if (!permission?.granted) {
    return (
      <View style={[st.root, { width, height }]}>
        <View style={st.permBox}>
          <Ionicons name="camera-outline" size={40} color={colors.textMuted} />
          <Text style={st.permTitle}>Câmera necessária</Text>
          {permission?.canAskAgain !== false ? (
            <TouchableOpacity style={st.permBtn} onPress={requestPermission}>
              <Text style={st.permBtnText}>Permitir câmera</Text>
            </TouchableOpacity>
          ) : (
            <Text style={st.permNote}>Vá em Configurações → Apps → AcordaPro</Text>
          )}
        </View>
      </View>
    );
  }

  return (
    <View style={{ width, height, overflow: 'hidden', borderRadius: radius.lg }}>
      <CameraView style={StyleSheet.absoluteFill} facing={facing} />
      <View style={st.overlay} />

      <Svg style={StyleSheet.absoluteFill} width={width} height={height}>
        <G>
          {NATIVE_AVAILABLE && keypoints.length > 0 ? (
            // ── Landmarks reais do MediaPipe ──
            <>
              {CONNECTIONS.map(([a, b], i) => {
                const ka = kpMap[a], kb = kpMap[b];
                if (!ka || ka.visibility < MIN_VISIBILITY || ka.x < 0) return null;
                if (!kb || kb.visibility < MIN_VISIBILITY || kb.x < 0) return null;
                const [x1, y1] = toPixel(ka.x, ka.y);
                const [x2, y2] = toPixel(kb.x, kb.y);
                const alpha = Math.min((ka.visibility + kb.visibility) / 2, 0.95);
                return (
                  <Line key={`l${i}`}
                    x1={x1} y1={y1} x2={x2} y2={y2}
                    stroke={skeletonColor} strokeWidth={3}
                    strokeLinecap="round" opacity={alpha}
                  />
                );
              })}
              {Object.entries(JOINT_RADII).map(([name, r]) => {
                const kp = kpMap[name];
                if (!kp || kp.visibility < MIN_VISIBILITY || kp.x < 0) return null;
                const [cx, cy] = toPixel(kp.x, kp.y);
                return (
                  <Circle key={`j_${name}`}
                    cx={cx} cy={cy} r={r}
                    fill={skeletonColor} opacity={Math.min(kp.visibility, 0.95)}
                  />
                );
              })}
            </>
          ) : (
            // ── Fallback pose estática ──
            <>
              {CONNECTIONS.map(([a, b], i) => {
                const ka = fallback[a], kb = fallback[b];
                if (!ka || !kb) return null;
                return (
                  <Line key={`lf${i}`}
                    x1={ka[0] * width} y1={ka[1] * height}
                    x2={kb[0] * width} y2={kb[1] * height}
                    stroke={SKELETON_COLOR} strokeWidth={2.5}
                    strokeLinecap="round" opacity={0.75}
                  />
                );
              })}
              {Object.entries(fallback).map(([name, [fx, fy]]) => {
                const r = JOINT_RADII[name];
                if (!r) return null;
                return (
                  <Circle key={`fp_${name}`}
                    cx={fx * width} cy={fy * height}
                    r={r} fill={SKELETON_COLOR} opacity={0.75}
                  />
                );
              })}
            </>
          )}
        </G>
      </Svg>

      {!NATIVE_AVAILABLE && (
        <View style={st.badge}>
          <Text style={st.badgeText}>esqueleto ilustrativo</Text>
        </View>
      )}
    </View>
  );
}

const st = StyleSheet.create({
  root:        { overflow: 'hidden', borderRadius: radius.lg, backgroundColor: '#000' },
  overlay:     { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.12)' },
  permBox:     { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.md, padding: spacing.lg },
  permTitle:   { fontSize: 16, fontWeight: '600', color: colors.textPrimary },
  permNote:    { fontSize: 12, color: colors.textMuted, textAlign: 'center' },
  permBtn:     { backgroundColor: colors.primary, borderRadius: radius.md, paddingHorizontal: 24, paddingVertical: 12 },
  permBtnText: { color: '#fff', fontWeight: '700' },
  badge: {
    position: 'absolute', bottom: 48, alignSelf: 'center',
    backgroundColor: 'rgba(0,0,0,0.5)', borderRadius: radius.full,
    paddingHorizontal: 10, paddingVertical: 4,
  },
  badgeText: { color: 'rgba(255,255,255,0.5)', fontSize: 10 },
});
