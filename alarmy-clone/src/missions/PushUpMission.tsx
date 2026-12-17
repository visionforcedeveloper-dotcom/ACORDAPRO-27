/**
 * PushUpMission — flexões
 *
 * Calibração em 2 poses (câmera de frente ou lateral):
 * 1. "Fique em cima" (braços estendidos) → captura Y alto do ombro
 * 2. "Desça" (braços dobrados)           → captura Y baixo do ombro → calibrado!
 *
 * Usa a posição Y do ombro — funciona de frente e de lateral.
 * Quando desce na flexão, os ombros descem na tela (Y aumenta).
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

type CalibStep = 'up' | 'down' | 'done';

export default function PushUpMission({ onComplete }: { onComplete: () => void }) {
  const [count,    setCount]    = useState(0);
  const [stage,    setStage]    = useState<'idle' | 'calibrating' | 'active'>('idle');
  const [phase,    setPhase]    = useState<'up' | 'down'>('up');
  const [hint,     setHint]     = useState('Pressione Iniciar');
  const [calibPct, setCalibPct] = useState(0);

  const stageRef      = useRef<'idle' | 'calibrating' | 'active'>('idle');
  const calibStep     = useRef<CalibStep>('up');
  const poseBuffer    = useRef<number[]>([]);
  const upY           = useRef(0);   // Y do ombro em cima (menor = mais alto na tela)
  const downY         = useRef(0);   // Y do ombro embaixo (maior = mais baixo)
  const downThr       = useRef(0.5);
  const upThr         = useRef(0.4);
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

    const sy = getShoulderY(map);
    if (sy === null) return;

    // ── Calibração 2 poses ─────────────────────────────────────────────────
    if (st === 'calibrating') {
      const step = calibStep.current;

      if (step === 'up') {
        // Pose 1: braços estendidos (ombro mais alto = menor Y)
        poseBuffer.current.push(sy);
        if (poseBuffer.current.length > POSE_FRAMES) poseBuffer.current.shift();
        const avg = poseBuffer.current.reduce((a, b) => a + b, 0) / poseBuffer.current.length;
        const stable = poseBuffer.current.length >= POSE_FRAMES &&
          poseBuffer.current.every(v => Math.abs(v - avg) < 0.03);

        if (stable) {
          upY.current        = avg;
          poseBuffer.current = [];
          calibStep.current  = 'down';
          setCalibPct(50);
          setHint('Agora DESÇA o peito ate o chao e fique parado');
        }
        return;
      }

      if (step === 'down') {
        // Pose 2: braços dobrados (ombro mais baixo = maior Y)
        poseBuffer.current.push(sy);
        if (poseBuffer.current.length > POSE_FRAMES) poseBuffer.current.shift();
        const avg = poseBuffer.current.reduce((a, b) => a + b, 0) / poseBuffer.current.length;
        const stable = poseBuffer.current.length >= POSE_FRAMES &&
          poseBuffer.current.every(v => Math.abs(v - avg) < 0.03);

        // Precisa descer pelo menos 4% da altura da tela
        if (stable && avg > upY.current + 0.04) {
          downY.current = avg;
          const range   = downY.current - upY.current;
          downThr.current = upY.current + range * 0.60; // 60% do caminho = detecta descida
          upThr.current   = upY.current + range * 0.30; // 30% do caminho = detecta subida

          calibStep.current = 'done';
          setCalibPct(100);
          stageRef.current  = 'active';
          setStage('active');
          setHint('Desça o peito!');
        }
        return;
      }
      return;
    }

    if (st !== 'active') return;

    // ── Detecção ────────────────────────────────────────────────────────────
    if (phaseRef.current === 'up' && sy > downThr.current) {
      phaseRef.current = 'down';
      setPhase('down');
      setHint('Suba!');
    } else if (phaseRef.current === 'down' && sy < upThr.current) {
      phaseRef.current = 'up';
      setPhase('up');
      setHint('Desça novamente!');
      countRep();
    }
  }, [countRep]);

  const startDetection = useCallback(() => {
    calibStep.current    = 'up';
    poseBuffer.current   = [];
    phaseRef.current     = 'up';
    countRef.current     = 0;
    completedRef.current = false;
    setPhase('up');
    setCalibPct(0);
    setCount(0);
    setStage('calibrating');
    stageRef.current     = 'calibrating';
    setHint('Fique em posicao de flexao com BRACOS ESTENDIDOS e fique parado');
  }, []);

  const pose: PoseName = stage === 'active' && phase === 'down' ? 'pushup_down' : 'pushup_up';

  return (
    <ExerciseMissionLayout
      count={count} total={TOTAL}
      hint={hint} stage={stage} calibPct={calibPct}
      accent="#30d158" pose={pose}
      onKeypoints={handleKeypoints}
      onStart={startDetection}
      instruction="Posicione a camera de frente. Vamos calibrar em 2 poses."
      pulse={pulse}
    />
  );
}
