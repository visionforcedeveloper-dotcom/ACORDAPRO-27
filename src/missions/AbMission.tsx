/**
 * AbMission — abdominal
 *
 * Calibração em 2 poses:
 * 1. "Deite-se" → captura Y do ombro deitado (valor maior = baixo na tela)
 * 2. "Levante o tronco" → captura Y do ombro levantado (valor menor) → calibrado!
 */
import React, { useEffect, useRef, useState, useCallback } from 'react';
import { Animated } from 'react-native';
import ExerciseMissionLayout, { PoseName, PoseKeypoint } from '../components/ExerciseMissionLayout';

const TOTAL       = 10;
const COOLDOWN_MS = 700;
const POSE_FRAMES = 12;

function vis(kp: PoseKeypoint | undefined, minConf = 0.3): boolean {
  return !!kp && kp.confidence >= minConf && kp.x >= 0 && kp.y >= 0;
}

function getShoulderY(map: Record<string, PoseKeypoint>): number | null {
  const ls = map['left_shoulder'], rs = map['right_shoulder'];
  if (vis(ls) && vis(rs)) return (ls!.y + rs!.y) / 2;
  if (vis(ls)) return ls!.y;
  if (vis(rs)) return rs!.y;
  return null;
}

type CalibStep = 'down' | 'up' | 'done';

export default function AbMission({ onComplete }: { onComplete: () => void }) {
  const [count,    setCount]    = useState(0);
  const [stage,    setStage]    = useState<'idle' | 'calibrating' | 'active'>('idle');
  const [phase,    setPhase]    = useState<'down' | 'up'>('down');
  const [hint,     setHint]     = useState('Pressione Iniciar');
  const [calibPct, setCalibPct] = useState(0);

  const stageRef      = useRef<'idle' | 'calibrating' | 'active'>('idle');
  const calibStep     = useRef<CalibStep>('down');
  const poseBuffer    = useRef<number[]>([]);
  const lyingY        = useRef(0);  // Y do ombro deitado (maior)
  const sittingY      = useRef(0);  // Y do ombro levantado (menor)
  const upThr         = useRef(0.4);
  const downThr       = useRef(0.6);
  const phaseRef      = useRef<'down' | 'up'>('down');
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

    const sy = getShoulderY(map);
    if (sy === null) return;

    // ── Calibração 2 poses ─────────────────────────────────────────────────
    if (st === 'calibrating') {
      const step = calibStep.current;

      if (step === 'down') {
        // Pose 1: deitado (ombro baixo = Y maior)
        poseBuffer.current.push(sy);
        if (poseBuffer.current.length > POSE_FRAMES) poseBuffer.current.shift();
        const avg = poseBuffer.current.reduce((a, b) => a + b, 0) / poseBuffer.current.length;
        const stable = poseBuffer.current.length >= POSE_FRAMES &&
          poseBuffer.current.every(v => Math.abs(v - avg) < 0.04);

        if (stable) {
          lyingY.current     = avg;
          poseBuffer.current = [];
          calibStep.current  = 'up';
          setCalibPct(50);
          setHint('Agora LEVANTE o tronco e fique parado sentado');
        }
        return;
      }

      if (step === 'up') {
        // Pose 2: sentado (ombro alto = Y menor)
        poseBuffer.current.push(sy);
        if (poseBuffer.current.length > POSE_FRAMES) poseBuffer.current.shift();
        const avg = poseBuffer.current.reduce((a, b) => a + b, 0) / poseBuffer.current.length;
        const stable = poseBuffer.current.length >= POSE_FRAMES &&
          poseBuffer.current.every(v => Math.abs(v - avg) < 0.04);

        // Precisa subir pelo menos 4%
        if (stable && avg < lyingY.current - 0.04) {
          sittingY.current = avg;
          const range      = lyingY.current - sittingY.current;
          upThr.current    = lyingY.current - range * 0.60; // 60% do caminho = levantou
          downThr.current  = lyingY.current - range * 0.25; // 25% do caminho = voltou

          calibStep.current = 'done';
          setCalibPct(100);
          stageRef.current  = 'active';
          setStage('active');
          setHint('Levante o tronco!');
        }
        return;
      }
      return;
    }

    if (st !== 'active') return;

    // ── Detecção ────────────────────────────────────────────────────────────
    // sy < upThr = ombro subiu (tronco levantado)
    // sy > downThr = ombro desceu (voltou ao chão)
    if (phaseRef.current === 'down' && sy < upThr.current) {
      phaseRef.current = 'up';
      setPhase('up');
      setHint('Deite novamente!');
    } else if (phaseRef.current === 'up' && sy > downThr.current) {
      phaseRef.current = 'down';
      setPhase('down');
      setHint('Levante o tronco!');
      countRep();
    }
  }, [countRep]);

  const startDetection = useCallback(() => {
    calibStep.current    = 'down';
    poseBuffer.current   = [];
    phaseRef.current     = 'down';
    countRef.current     = 0;
    completedRef.current = false;
    setPhase('down');
    setCalibPct(0);
    setCount(0);
    setStage('calibrating');
    stageRef.current     = 'calibrating';
    setHint('DEITE-SE de costas e fique parado');
  }, []);

  const pose: PoseName = stage === 'active' && phase === 'up' ? 'squat' : 'stand';

  return (
    <ExerciseMissionLayout
      count={count} total={TOTAL}
      hint={hint} stage={stage} calibPct={calibPct}
      accent="#ff6b35" pose={pose}
      onKeypoints={handleKeypoints}
      onStart={startDetection}
      instruction="Coloque a camera de lado. Vamos calibrar em 2 poses."
      pulse={pulse}
    />
  );
}
