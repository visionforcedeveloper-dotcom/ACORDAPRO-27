/**
 * ExerciseMissionLayout
 *
 * Arquitetura nativa em ambas as plataformas:
 *
 * iOS + Android: NativePoseCameraView (PoseCameraView nativo)
 *   → PreviewView/AVPreviewLayer (preview ao vivo, sem congelo)
 *   → ImageAnalysis/AVCaptureVideoDataOutput (frames diretos, sem base64)
 *   → MediaPipe VIDEO mode (GPU, ~30fps)
 *   → onPoseDetected event → JS → SVG skeleton
 *
 * Sem takePictureAsync, sem base64, sem conflito de sessão.
 */

import React, {
  useEffect, useRef, useMemo, useState, useCallback,
} from 'react';
import {
  View, Text, TouchableOpacity, StyleSheet,
  Dimensions, Animated, LayoutChangeEvent,
  requireNativeComponent,
} from 'react-native';
import Svg, { Circle, Line, G } from 'react-native-svg';
import { Ionicons } from '@expo/vector-icons';
import { fonts } from '../theme';

const { width: SCREEN_W, height: SCREEN_H } = Dimensions.get('window');

// View nativa: mesmo componente para iOS e Android — com guard para não crashar
let NativePoseCameraView: any = null;
try {
  NativePoseCameraView = requireNativeComponent('PoseCameraView');
} catch (_) {
  NativePoseCameraView = null;
}

// ─── Tipos ────────────────────────────────────────────────────────────────────

export interface PoseKeypoint {
  name:       string;
  x:          number;
  y:          number;
  z?:         number;
  visibility: number;
  confidence: number;
}

export type PoseName =
  | 'stand' | 'squat' | 'pushup_up' | 'pushup_down' | 'jack_open' | 'jack_closed';

// ─── Visual ───────────────────────────────────────────────────────────────────

const SKELETON_COLOR  = '#0A84FF';
const SKELETON_WIDTH  = 5;
const JOINT_RADIUS_LG = 9;
const JOINT_RADIUS_SM = 7;
const MIN_VISIBILITY  = 0.3;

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

const JOINT_POINTS: Record<string, number> = {
  left_shoulder:  JOINT_RADIUS_LG, right_shoulder: JOINT_RADIUS_LG,
  left_hip:       JOINT_RADIUS_LG, right_hip:      JOINT_RADIUS_LG,
  left_elbow:     JOINT_RADIUS_SM, right_elbow:    JOINT_RADIUS_SM,
  left_wrist:     JOINT_RADIUS_SM, right_wrist:    JOINT_RADIUS_SM,
  left_knee:      JOINT_RADIUS_SM, right_knee:     JOINT_RADIUS_SM,
  left_ankle:     JOINT_RADIUS_SM, right_ankle:    JOINT_RADIUS_SM,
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

// ─── Contador circular ────────────────────────────────────────────────────────

function CircularCounter({ count, total, accent, pulse }: {
  count: number; total: number; accent: string; pulse: Animated.Value;
}) {
  const R = 56, STROKE = 6;
  const SIZE = (R + STROKE) * 2;
  const CIRC = 2 * Math.PI * R;
  const dash = Math.min(count / total, 1) * CIRC;
  return (
    <Animated.View style={[cst.wrap, { transform: [{ scale: pulse }] }]}>
      <Svg width={SIZE} height={SIZE} style={cst.svg}>
        <Circle cx={SIZE/2} cy={SIZE/2} r={R} fill="none"
          stroke="rgba(255,255,255,0.15)" strokeWidth={STROKE} />
        <Circle cx={SIZE/2} cy={SIZE/2} r={R} fill="none" stroke={accent}
          strokeWidth={STROKE} strokeDasharray={`${dash} ${CIRC - dash}`}
          strokeLinecap="round" rotation="-90" originX={SIZE/2} originY={SIZE/2} />
      </Svg>
      <View style={cst.inner}>
        <Text style={[cst.num, { color: '#fff' }]}>{count}</Text>
        <Text style={cst.of}>de {total}</Text>
      </View>
    </Animated.View>
  );
}
const cst = StyleSheet.create({
  wrap:  { alignItems: 'center', justifyContent: 'center' },
  svg:   { position: 'absolute' },
  inner: { alignItems: 'center', justifyContent: 'center', width: 112, height: 112 },
  num:   { fontSize: 42, fontFamily: fonts.extrabold, lineHeight: 46, includeFontPadding: false },
  of:    { fontSize: 12, fontFamily: fonts.regular, color: 'rgba(255,255,255,0.6)', marginTop: 2 },
});

// ─── Cover-mapping ────────────────────────────────────────────────────────────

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

// ─── Suavização ───────────────────────────────────────────────────────────────

const ALPHA = 0.85;

function smoothKeypoints(prev: Record<string, PoseKeypoint>, next: PoseKeypoint[]): PoseKeypoint[] {
  return next.map(kp => {
    if (kp.visibility < MIN_VISIBILITY || kp.x < 0 || kp.y < 0) return kp;
    const p = prev[kp.name];
    if (!p || p.visibility < MIN_VISIBILITY || p.x < 0) return kp;
    return { ...kp, x: ALPHA * kp.x + (1-ALPHA) * p.x, y: ALPHA * kp.y + (1-ALPHA) * p.y };
  });
}

// ─── Props ────────────────────────────────────────────────────────────────────

interface Props {
  count: number; total: number; hint: string;
  stage: 'idle' | 'countdown' | 'calibrating' | 'active';
  calibPct?: number; accent?: string; pose?: PoseName;
  onKeypoints?: (kps: PoseKeypoint[]) => void;
  onStart: () => void; instruction?: string; pulse: Animated.Value;
  countdown?: number;
}

// ─── Componente ───────────────────────────────────────────────────────────────

export default function ExerciseMissionLayout({
  count, total, hint, stage, calibPct = 0,
  accent = SKELETON_COLOR, pose = 'stand',
  onKeypoints, onStart, instruction, pulse,
}: Props) {
  const [keypoints, setKeypoints] = useState<PoseKeypoint[]>([]);
  const [frameSize, setFrameSize] = useState({ w: 480, h: 640 });
  const [camSize,   setCamSize]   = useState({ w: SCREEN_W, h: SCREEN_H });

  const prevKpRef      = useRef<Record<string, PoseKeypoint>>({});
  const onKeypointsRef = useRef(onKeypoints);
  useEffect(() => { onKeypointsRef.current = onKeypoints; }, [onKeypoints]);

  // Handler de keypoints da view nativa
  // Passa frames tanto em 'calibrating' quanto em 'active'
  const handlePoseDetected = useCallback((e: any) => {
    if (stage === 'idle') return;
    const { keypoints: kps, imageWidth, imageHeight } = e.nativeEvent;
    if (!kps?.length) return;

    if (imageWidth > 0 && imageHeight > 0) {
      setFrameSize(prev =>
        prev.w === imageWidth && prev.h === imageHeight ? prev : { w: imageWidth, h: imageHeight }
      );
    }

    // Suavização só em 'active' — calibração precisa dos valores brutos
    if (stage === 'active') {
      const smoothed = smoothKeypoints(prevKpRef.current, kps);
      const nextMap: Record<string, PoseKeypoint> = {};
      for (const kp of smoothed) nextMap[kp.name] = kp;
      prevKpRef.current = nextMap;
      setKeypoints(smoothed);
      onKeypointsRef.current?.(smoothed);
    } else {
      // calibrating: passa keypoints brutos sem suavização
      setKeypoints(kps);
      onKeypointsRef.current?.(kps);
    }
  }, [stage]);

  const toPixel  = useMemo(() => buildMapper(camSize.w, camSize.h, frameSize.w, frameSize.h), [camSize, frameSize]);
  const kpMap    = useMemo(() => { const m: Record<string, PoseKeypoint> = {}; for (const kp of keypoints) m[kp.name] = kp; return m; }, [keypoints]);
  const fallback = useMemo(() => POSES[pose] ?? POSES.stand, [pose]);
  const isVis    = useCallback((kp: PoseKeypoint | undefined) => kp !== undefined && kp.x >= 0 && kp.y >= 0 && kp.visibility >= MIN_VISIBILITY, []);

  const W = camSize.w, H = camSize.h;

  return (
    <View style={s.root}>
      {/* ── View nativa: preview + detecção na mesma sessão ── */}
      {NativePoseCameraView ? (
        <NativePoseCameraView
          style={StyleSheet.absoluteFill}
          onPoseDetected={handlePoseDetected}
          onLayout={(e: LayoutChangeEvent) => {
            const { width, height } = e.nativeEvent.layout;
            if (width > 0 && height > 0) setCamSize({ w: width, h: height });
          }}
        />
      ) : (
        <View style={[StyleSheet.absoluteFill, { backgroundColor: '#000' }]} />
      )}

      {/* ── Overlay ── */}
      <View style={s.overlay} pointerEvents="none" />

      {/* ── Esqueleto SVG ── */}
      <Svg style={StyleSheet.absoluteFill} width={W} height={H}>
        <G>
          {keypoints.length > 0 ? (
            <>
              {CONNECTIONS.map(([a, b], i) => {
                const ka = kpMap[a], kb = kpMap[b];
                if (!isVis(ka) || !isVis(kb)) return null;
                const [x1, y1] = toPixel(ka!.x, ka!.y);
                const [x2, y2] = toPixel(kb!.x, kb!.y);
                return (
                  <Line key={`l${i}`} x1={x1} y1={y1} x2={x2} y2={y2}
                    stroke={SKELETON_COLOR} strokeWidth={SKELETON_WIDTH}
                    strokeLinecap="round"
                    opacity={Math.min((ka!.visibility + kb!.visibility) / 2, 0.95)} />
                );
              })}
              {Object.entries(JOINT_POINTS).map(([name, r]) => {
                const kp = kpMap[name];
                if (!isVis(kp)) return null;
                const [cx, cy] = toPixel(kp!.x, kp!.y);
                return <Circle key={`j_${name}`} cx={cx} cy={cy} r={r} fill={SKELETON_COLOR} opacity={Math.min(kp!.visibility, 0.95)} />;
              })}
            </>
          ) : (
            <>
              {CONNECTIONS.map(([a, b], i) => {
                const ka = fallback[a], kb = fallback[b];
                if (!ka || !kb) return null;
                return <Line key={`fl${i}`} x1={ka[0]*W} y1={ka[1]*H} x2={kb[0]*W} y2={kb[1]*H} stroke={SKELETON_COLOR} strokeWidth={2.5} strokeLinecap="round" opacity={0.5} />;
              })}
              {Object.entries(fallback).map(([name, [x, y]]) => {
                if (!JOINT_POINTS[name]) return null;
                return <Circle key={`fp_${name}`} cx={x*W} cy={y*H} r={JOINT_POINTS[name] ?? 5} fill={SKELETON_COLOR} opacity={0.5} />;
              })}
            </>
          )}
        </G>
      </Svg>

      {/* ── Nome ── */}
      <View style={s.appNameBar}>
        <Text style={s.appName}>AcordaPro</Text>
      </View>

      {/* ── Hint ── */}
      <View style={s.hintWrap}>
        <View style={s.hintPill}>
          <Text style={s.hintText}>{hint}</Text>
        </View>
      </View>

      {/* ── Contador / Iniciar ── */}
      <View style={s.bottom}>
        {stage === 'idle' ? (
          <TouchableOpacity style={[s.startBtn, { backgroundColor: '#0A84FF' }]} onPress={onStart} activeOpacity={0.85}>
            <Ionicons name="play" size={20} color="#fff" />
            <Text style={s.startBtnText}>Iniciar</Text>
          </TouchableOpacity>
        ) : (
          <CircularCounter
            count={stage === 'calibrating' ? calibPct : count}
            total={stage === 'calibrating' ? 100 : total}
            accent={accent} pulse={pulse}
          />
        )}
        {instruction && stage === 'idle' && <Text style={s.instrText}>{instruction}</Text>}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  root:    { flex: 1, backgroundColor: '#000' },
  overlay: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.25)' },
  appNameBar: { position: 'absolute', top: 0, left: 0, right: 0, paddingTop: 52, paddingBottom: 10, alignItems: 'center' },
  appName: { fontSize: 32, fontFamily: fonts.bold, color: '#fff', letterSpacing: 0.5, textShadowColor: 'rgba(0,0,0,0.6)', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 6 },
  hintWrap: { position: 'absolute', top: 110, left: 0, right: 0, alignItems: 'center' },
  hintPill: { backgroundColor: 'rgba(0,0,0,0.6)', borderRadius: 24, paddingHorizontal: 20, paddingVertical: 10, borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)' },
  hintText: { fontSize: 15, fontFamily: fonts.semibold, color: '#fff', textAlign: 'center' },
  bottom: { position: 'absolute', bottom: 60, left: 0, right: 0, alignItems: 'center', gap: 12 },
  startBtn: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 32, paddingHorizontal: 40, paddingVertical: 18 },
  startBtnText: { fontSize: 18, fontFamily: fonts.bold, color: '#fff' },
  instrText: { fontSize: 13, fontFamily: fonts.regular, color: 'rgba(255,255,255,0.5)', textAlign: 'center', paddingHorizontal: 40 },
  noCamera: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16, backgroundColor: '#0a0a0a' },
  noCamText: { fontSize: 16, fontFamily: fonts.semibold, color: 'rgba(255,255,255,0.6)' },
  permBtn: { backgroundColor: '#0a84ff', borderRadius: 12, paddingHorizontal: 24, paddingVertical: 12 },
  permBtnText: { fontSize: 15, fontFamily: fonts.bold, color: '#fff' },
});
