/**
 * SquatMission — agachamento
 *
 * Calibração em 2 poses:
 * 1. "Fique em pé"   → captura Y do quadril em pé (valor menor)
 * 2. "Agache fundo"  → captura Y do quadril agachado (valor maior) → calibrado!
 */
import React, { useEffect, useRef, useState, useCallback } from 'react';
import { Animated } from 'react-native';
import ExerciseMissionLayout, { PoseName, PoseKeypoint } from '../components/ExerciseMissionLayout';

const TOTAL       = 10;
const COOLDOWN_MS = 700;
const POSE_FRAMES = 15;

function vis(kp: PoseKeypoint | undefined, minConf = 0.35): boolean {
  return !!kp && kp.confidence >= minConf && kp.x >= 0 && kp.y >= 0;
}

function getHipY(map: Record<string, PoseKeypoint>): number | null {
  const lh = map['left_hip'], rh = map['right_hip'];
  if (vis(lh) && vis(rh)) return (lh!.y + rh!.y) / 2;
  if (vis(lh)) return lh!.y;
  if (vis(rh)) return rh!.y;
  return null;
}

type CalibStep = 'stand' | 'squat' | 'done';

export default function SquatMission({ onComplete }: { onComplete: () => void }) {
  const [count,    setCount]    = useState(0);
  const [stage,    setStage]    = useState<'idle' | 'calibrating' | 'active'>('idle');
  const [phase,    setPhase]    = useState<'up' | 'down'>('up');
  const [hint,     setHint]     = useState('Pressione Iniciar');
  const [calibPct, setCalibPct] = useState(0);

  const stageRef      = useRef<'idle' | 'calibrating' | 'active'>('idle');
  const calibStep     = useRef<CalibStep>('stand');
  const poseBuffer    = useRef<number[]>([]);
  const standY        = useRef(0);
  const squatY        = useRef(0);
  const downThr       = useRef(0.65);
  const upThr         = useRef(0.5);
  const phaseRef      = useRef<'up' | 'down'>('up');
  const countRef      = useRef(0);
  const completedRef  = useRef(false);
  const lastRepMs     = useRef(0);
  const pulse         = useRef(new Animated.Value(1)).current;

  useEffect(() => { stageRef.current = stage; }, [stage]);

  const animatePulse = useCallback(() => {
    Animated.sequence([
      Animated.timing(pulse, { toValue: 1.2, duration: 80,  useNativeDriver: true }),
      Animated.timing(pulse, { toValue: 1,   duration: 150, useNativeDriver: true }),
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

    const hipY = getHipY(map);
    if (hipY === null) return;

    // ── Calibração 2 poses ─────────────────────────────────────────────────
    if (st === 'calibrating') {
      const step = calibStep.current;

      if (step === 'stand') {
        poseBuffer.current.push(hipY);
        if (poseBuffer.current.length > POSE_FRAMES) poseBuffer.current.shift();
        const avg = poseBuffer.current.reduce((a, b) => a + b, 0) / poseBuffer.current.length;
        const stable = poseBuffer.current.length >= POSE_FRAMES &&
          poseBuffer.current.every(v => Math.abs(v - avg) < 0.03);

        if (stable) {
          standY.current    = avg;
          poseBuffer.current = [];
          calibStep.current  = 'squat';
          setCalibPct(50);
          setHint('Agora AGACHE bem fundo e fique parado');
        }
        return;
      }

      if (step === 'squat') {
        poseBuffer.current.push(hipY);
        if (poseBuffer.current.length > POSE_FRAMES) poseBuffer.current.shift();
        const avg = poseBuffer.current.reduce((a, b) => a + b, 0) / poseBuffer.current.length;
        const stable = poseBuffer.current.length >= POSE_FRAMES &&
          poseBuffer.current.every(v => Math.abs(v - avg) < 0.03);

        // Precisa agachar pelo menos 5% mais que em pé
        if (stable && avg > standY.current + 0.05) {
          squatY.current = avg;
          const range    = squatY.current - standY.current;
          downThr.current = standY.current + range * 0.60;
          upThr.current   = standY.current + range * 0.30;

          calibStep.current = 'done';
          setCalibPct(100);
          stageRef.current  = 'active';
          setStage('active');
          setHint('Agache agora!');
        }
        return;
      }
      return;
    }

    if (st !== 'active') return;

    if (phaseRef.current === 'up' && hipY > downThr.current) {
      phaseRef.current = 'down';
      setPhase('down');
      setHint('Levante!');
    } else if (phaseRef.current === 'down' && hipY < upThr.current) {
      phaseRef.current = 'up';
      setPhase('up');
      setHint('Agache novamente!');
      countRep();
    }
  }, [countRep]);

  const startDetection = useCallback(() => {
    calibStep.current    = 'stand';
    poseBuffer.current   = [];
    phaseRef.current     = 'up';
    countRef.current     = 0;
    completedRef.current = false;
    setPhase('up');
    setCalibPct(0);
    setCount(0);
    setStage('calibrating');
    stageRef.current     = 'calibrating';
    setHint('Fique em PE parado olhando para a camera');
  }, []);

  const pose: PoseName = stage === 'active' && phase === 'down' ? 'squat' : 'stand';

  return (
    <ExerciseMissionLayout
      count={count} total={TOTAL}
      hint={hint} stage={stage} calibPct={calibPct}
      accent="#b5f53f" pose={pose}
      onKeypoints={handleKeypoints}
      onStart={startDetection}
      instruction="Fique de frente para a camera. Vamos calibrar em 2 poses."
      pulse={pulse}
    />
  );
}
