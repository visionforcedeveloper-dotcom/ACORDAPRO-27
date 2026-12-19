/**
 * JumpingJackMission — polichinelos
 *
 * Calibração em 2 poses:
 * 1. "Feche os braços" → captura valor mínimo
 * 2. "Abra os braços"  → captura valor máximo → calibrado!
 */
import React, { useEffect, useRef, useState, useCallback } from 'react';
import { Animated } from 'react-native';
import ExerciseMissionLayout, { PoseName, PoseKeypoint } from '../components/ExerciseMissionLayout';

const TOTAL       = 20;
const COOLDOWN_MS = 350;
const POSE_FRAMES = 15; // frames estáveis para confirmar uma pose

function vis(kp: PoseKeypoint | undefined, minConf = 0.3): boolean {
  return !!kp && kp.confidence >= minConf && kp.x >= 0 && kp.y >= 0;
}

function getSpan(map: Record<string, PoseKeypoint>): number | null {
  const le = map['left_elbow'],  re = map['right_elbow'];
  const lw = map['left_wrist'],  rw = map['right_wrist'];
  const L = vis(le, 0.3) ? le : vis(lw, 0.25) ? lw : null;
  const R = vis(re, 0.3) ? re : vis(rw, 0.25) ? rw : null;
  if (L && R) return Math.abs(L.x - R.x);
  if (L) return Math.abs(L.x - 0.5) * 2;
  if (R) return Math.abs(R!.x - 0.5) * 2;
  return null;
}

type CalibStep = 'closed' | 'open' | 'done';

export default function JumpingJackMission({ onComplete }: { onComplete: () => void }) {
  const [count,     setCount]     = useState(0);
  const [stage,     setStage]     = useState<'idle' | 'calibrating' | 'active'>('idle');
  const [phase,     setPhase]     = useState<'closed' | 'open'>('closed');
  const [hint,      setHint]      = useState('Pressione Iniciar');
  const [calibPct,  setCalibPct]  = useState(0);

  const stageRef      = useRef<'idle' | 'calibrating' | 'active'>('idle');
  const calibStep     = useRef<CalibStep>('closed');
  const poseBuffer    = useRef<number[]>([]);
  const minVal        = useRef(0);
  const maxVal        = useRef(0);
  const openThr       = useRef(0.4);
  const closedThr     = useRef(0.2);
  const phaseRef      = useRef<'closed' | 'open'>('closed');
  const countRef      = useRef(0);
  const completedRef  = useRef(false);
  const lastRepMs     = useRef(0);
  const pulse         = useRef(new Animated.Value(1)).current;

  useEffect(() => { stageRef.current = stage; }, [stage]);

  const animatePulse = useCallback(() => {
    Animated.sequence([
      Animated.timing(pulse, { toValue: 1.25, duration: 80,  useNativeDriver: true }),
      Animated.timing(pulse, { toValue: 1,    duration: 150, useNativeDriver: true }),
    ]).start();
  }, [pulse]);

  const countRep = useCallback(() => {
    const now = Date.now();
    if (now - lastRepMs.current < COOLDOWN_MS) return;
    lastRepMs.current = now;
    countRef.current += 1;
    setCount(countRef.current);
    animatePulse();
    if (countRef.current >= TOTAL && !completedRef.current) {
      completedRef.current = true;
      setTimeout(onComplete, 800);
    }
  }, [animatePulse, onComplete]);

  const handleKeypoints = useCallback((kps: PoseKeypoint[]) => {
    const st = stageRef.current;
    if (completedRef.current) return;

    const map: Record<string, PoseKeypoint> = {};
    for (const kp of kps) map[kp.name] = kp;

    const span = getSpan(map);
    if (span === null) return;

    // ── Calibração 2 poses ─────────────────────────────────────────────────
    if (st === 'calibrating') {
      const step = calibStep.current;

      if (step === 'closed') {
        // Coleta valor fechado — aceita quando estável por POSE_FRAMES
        poseBuffer.current.push(span);
        if (poseBuffer.current.length > POSE_FRAMES) poseBuffer.current.shift();
        const avg = poseBuffer.current.reduce((a, b) => a + b, 0) / poseBuffer.current.length;
        const stable = poseBuffer.current.every(v => Math.abs(v - avg) < 0.04);

        if (poseBuffer.current.length >= POSE_FRAMES && stable) {
          minVal.current   = avg;
          poseBuffer.current = [];
          calibStep.current  = 'open';
          setCalibPct(50);
          setHint('Agora ABRA os bracos bem aberto!');
        }
        return;
      }

      if (step === 'open') {
        poseBuffer.current.push(span);
        if (poseBuffer.current.length > POSE_FRAMES) poseBuffer.current.shift();
        const avg = poseBuffer.current.reduce((a, b) => a + b, 0) / poseBuffer.current.length;
        const stable = poseBuffer.current.every(v => Math.abs(v - avg) < 0.04);

        if (poseBuffer.current.length >= POSE_FRAMES && stable && avg > minVal.current + 0.05) {
          maxVal.current = avg;
          const range    = maxVal.current - minVal.current;
          openThr.current    = minVal.current + range * 0.65;
          closedThr.current  = minVal.current + range * 0.35;
          calibStep.current  = 'done';
          setCalibPct(100);
          stageRef.current   = 'active';
          setStage('active');
          setHint('Comece os polichinelos!');
        }
        return;
      }
      return;
    }

    if (st !== 'active') return;

    if (phaseRef.current === 'closed' && span > openThr.current) {
      phaseRef.current = 'open';
      setPhase('open');
      setHint('Feche!');
    } else if (phaseRef.current === 'open' && span < closedThr.current) {
      phaseRef.current = 'closed';
      setPhase('closed');
      setHint('Abra!');
      countRep();
    }
  }, [countRep]);

  const startDetection = useCallback(() => {
    calibStep.current   = 'closed';
    poseBuffer.current  = [];
    phaseRef.current    = 'closed';
    countRef.current    = 0;
    completedRef.current = false;
    setPhase('closed');
    setCalibPct(0);
    setCount(0);
    setStage('calibrating');
    stageRef.current    = 'calibrating';
    setHint('FECHE os bracos ao lado do corpo e fique parado');
  }, []);

  const pose: PoseName = phase === 'open' ? 'jack_open' : 'jack_closed';

  return (
    <ExerciseMissionLayout
      count={count} total={TOTAL}
      hint={hint} stage={stage} calibPct={calibPct}
      accent="#ff9f0a" pose={pose}
      onKeypoints={handleKeypoints}
      onStart={startDetection}
      instruction="Fique de frente para a camera. Vamos calibrar em 2 poses."
      pulse={pulse}
    />
  );
}
