/**
 * FlappyNoseMission — Flappy Bird controlado pelo nariz
 *
 * O keypoint "nose" do MediaPipe controla a altura do pássaro em tempo real.
 * - Nariz sobe (y pequeno) → pássaro sobe
 * - Nariz desce / sai do frame → pássaro cai pela gravidade
 *
 * Para completar: passar por GOAL_PIPES canos sem bater.
 */
import React, {
  useEffect, useRef, useMemo, useState, useCallback,
} from 'react';
import {
  View, Text, TouchableOpacity, StyleSheet, Dimensions,
  requireNativeComponent, LayoutChangeEvent,
} from 'react-native';
import Svg, { Rect, Circle, G, Path, Text as SvgText } from 'react-native-svg';

// ─── View nativa para preview + detecção (mesma sessão) ──────────────────────
let NativePoseCameraView: any = null;
try {
  NativePoseCameraView = requireNativeComponent('PoseCameraView');
} catch (_) {
  NativePoseCameraView = null;
}

// ─── Constantes do jogo ───────────────────────────────────────────────────────
const { width: SW, height: SH } = Dimensions.get('window');

const GOAL_PIPES  = 10;
const PIPE_WIDTH  = 60;
const PIPE_GAP    = 200;
const PIPE_SPEED  = 3;
const PIPE_SPAWN  = 300;
const BIRD_X      = 90;
const BIRD_R      = 22;
const TICK_MS     = 33;   // ~30fps via setInterval — estável no RN

// Controle por nariz
const NOSE_SMOOTH   = 0.5;  // mais responsivo
const NOSE_DEADBAND = 0.005;

function clamp(v: number, lo: number, hi: number) {
  return v < lo ? lo : v > hi ? hi : v;
}

function randPipeTopH(areaH: number): number {
  const margin = 80;
  return margin + Math.random() * (areaH - PIPE_GAP - margin * 2);
}

interface Pipe { id: number; x: number; topH: number; scored: boolean; }
type GameState = 'waiting' | 'calibrating' | 'playing' | 'dead' | 'won';

// ─── Pássaro SVG ──────────────────────────────────────────────────────────────
function Bird({ cx, cy, alive }: { cx: number; cy: number; alive: boolean }) {
  const fill = alive ? '#FFD700' : '#ff453a';
  return (
    <G>
      <Circle cx={cx} cy={cy} r={BIRD_R} fill={fill} />
      <Path
        d={`M ${cx - 6} ${cy + 4} Q ${cx - 20} ${cy - 4} ${cx - 10} ${cy - 10}`}
        fill="#FFA500"
      />
      <Circle cx={cx + 8}  cy={cy - 6} r={6} fill="#fff" />
      <Circle cx={cx + 10} cy={cy - 6} r={3} fill="#222" />
      <Path
        d={`M ${cx + BIRD_R - 2} ${cy} L ${cx + BIRD_R + 10} ${cy + 3} L ${cx + BIRD_R - 2} ${cy + 7}`}
        fill="#FF6600"
      />
    </G>
  );
}

// ─── Componente ───────────────────────────────────────────────────────────────
export default function FlappyNoseMission({ onComplete }: { onComplete: () => void }) {
  const [gameState, setGameState] = useState<GameState>('waiting');
  const [score, setScore]         = useState(0);
  const [calibPct, setCalibPct]   = useState(0);
  const [areaH, setAreaH]         = useState(SH * 0.65);
  const [areaW, setAreaW]         = useState(SW);

  // ── Renderização do canvas (tick forçado) ─────────────────────────────────
  const [renderKey, setRenderKey] = useState(0);
  const birdYRender   = useRef(areaH / 2);
  const pipesRender   = useRef<Pipe[]>([]);
  const aliveRender   = useRef(true);

  // ── Estado do jogo (refs — sem re-render no loop) ─────────────────────────
  const birdY         = useRef(areaH / 2);
  const velY          = useRef(0);
  const pipes         = useRef<Pipe[]>([]);
  const pipeId        = useRef(0);
  const scoreRef      = useRef(0);
  const gameRef       = useRef<GameState>('waiting');
  const intervalRef   = useRef<ReturnType<typeof setInterval> | null>(null);

  // ── Nariz ─────────────────────────────────────────────────────────────────
  const noseY         = useRef<number | null>(null);
  const noseBaseline  = useRef(0.5);

  // ── Calibração ────────────────────────────────────────────────────────────
  const calibFrames   = useRef<number[]>([]);
  const calibStart    = useRef(0);

  // ── Limpeza ───────────────────────────────────────────────────────────────
  useEffect(() => () => {
    if (intervalRef.current) clearInterval(intervalRef.current);
  }, []);

  // ── Tick do jogo ──────────────────────────────────────────────────────────
  const tick = useCallback(() => {
    if (gameRef.current !== 'playing') return;

    const h = areaH;
    const w = areaW;

    // Mover pássaro pelo nariz
    const nose = noseY.current;
    if (nose !== null) {
      // delta positivo = nariz desceu = pássaro cai
      const delta   = nose - noseBaseline.current;
      const targetV = delta * h * 0.70;  // mais responsivo
      velY.current  = velY.current * 0.60 + targetV * 0.40;
    } else {
      // sem nariz: gravidade suave
      velY.current += 0.5;
    }

    birdY.current = clamp(birdY.current + velY.current, BIRD_R, h - BIRD_R);

    // Mover canos
    for (const p of pipes.current) p.x -= PIPE_SPEED;
    pipes.current = pipes.current.filter(p => p.x + PIPE_WIDTH > -20);

    // Adicionar novo cano
    const last = pipes.current[pipes.current.length - 1];
    if (!last || last.x < w - PIPE_SPAWN) {
      pipes.current.push({
        id: pipeId.current++,
        x: w + 20,
        topH: randPipeTopH(h),
        scored: false,
      });
    }

    // Pontuação
    for (const p of pipes.current) {
      if (!p.scored && p.x + PIPE_WIDTH < BIRD_X) {
        p.scored = true;
        scoreRef.current += 1;
        setScore(scoreRef.current);
        if (scoreRef.current >= GOAL_PIPES) {
          gameRef.current = 'won';
          setGameState('won');
          if (intervalRef.current) clearInterval(intervalRef.current);
          // commit render
          birdYRender.current  = birdY.current;
          pipesRender.current  = [...pipes.current];
          aliveRender.current  = true;
          setRenderKey(k => k + 1);
          setTimeout(onComplete, 1200);
          return;
        }
      }
    }

    // Colisão chão/teto
    const by = birdY.current;
    if (by >= h - BIRD_R || by <= BIRD_R) {
      die();
      return;
    }

    // Colisão canos
    for (const p of pipes.current) {
      const inX = BIRD_X + BIRD_R > p.x && BIRD_X - BIRD_R < p.x + PIPE_WIDTH;
      const inY = by - BIRD_R < p.topH || by + BIRD_R > p.topH + PIPE_GAP;
      if (inX && inY) { die(); return; }
    }

    // Commit render
    birdYRender.current = birdY.current;
    pipesRender.current = [...pipes.current];
    aliveRender.current = true;
    setRenderKey(k => k + 1);
  }, [areaH, areaW, onComplete]);

  const die = useCallback(() => {
    gameRef.current = 'dead';
    setGameState('dead');
    aliveRender.current = false;
    birdYRender.current = birdY.current;
    pipesRender.current = [...pipes.current];
    setRenderKey(k => k + 1);
    if (intervalRef.current) clearInterval(intervalRef.current);
  }, []);

  const startGame = useCallback(() => {
    if (intervalRef.current) clearInterval(intervalRef.current);
    birdY.current   = areaH / 2;
    velY.current    = 0;
    pipes.current   = [];
    pipeId.current  = 0;
    scoreRef.current = 0;
    setScore(0);
    gameRef.current = 'playing';
    setGameState('playing');
    birdYRender.current = areaH / 2;
    pipesRender.current = [];
    aliveRender.current = true;
    setRenderKey(k => k + 1);
    intervalRef.current = setInterval(tick, TICK_MS);
  }, [areaH, tick]);

  const restart = useCallback(() => {
    startGame();
  }, [startGame]);

  // ── Recebe keypoints ──────────────────────────────────────────────────────
  const handlePoseDetected = useCallback((e: any) => {
    const kps: any[] = e?.nativeEvent?.keypoints ?? [];
    const nose = kps.find((k: any) => k.name === 'nose');
    if (!nose || nose.confidence < 0.3) return;

    const raw = nose.y as number;
    if (noseY.current === null) {
      noseY.current = raw;
    } else {
      const delta = raw - noseY.current;
      if (Math.abs(delta) > NOSE_DEADBAND) {
        noseY.current = noseY.current + delta * NOSE_SMOOTH;
      }
    }

    // Durante calibração: coleta posições do nariz
    if (gameRef.current === 'calibrating') {
      calibFrames.current.push(raw);
    }
  }, []);

  const startCalibration = useCallback(() => {
    calibFrames.current  = [];
    calibStart.current   = Date.now();
    noseY.current        = null;
    gameRef.current      = 'calibrating';
    setGameState('calibrating');
    setCalibPct(0);
  }, []);

  // Timer de calibração via useEffect — sem closure stale
  useEffect(() => {
    if (gameState !== 'calibrating') return;

    calibStart.current = Date.now();
    const CALIB_DURATION = 2500;

    const timer = setInterval(() => {
      const elapsed = Date.now() - calibStart.current;
      const pct = Math.min(Math.round((elapsed / CALIB_DURATION) * 100), 99);
      setCalibPct(pct);

      if (elapsed >= CALIB_DURATION) {
        clearInterval(timer);
        // Calcula baseline com os frames coletados (ou usa 0.5 como fallback)
        if (calibFrames.current.length > 0) {
          noseBaseline.current = calibFrames.current.reduce((a, b) => a + b, 0) / calibFrames.current.length;
        } else {
          noseBaseline.current = 0.5;
        }
        setCalibPct(100);
        gameRef.current = 'playing';
        setGameState('playing');
      }
    }, 80);

    return () => clearInterval(timer);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gameState]);

  // ── Atualiza tick quando área muda ────────────────────────────────────────
  useEffect(() => {
    if (gameRef.current === 'playing') {
      if (intervalRef.current) clearInterval(intervalRef.current);
      intervalRef.current = setInterval(tick, TICK_MS);
    }
  }, [tick]);

  // ── Inicia o game loop quando gameState muda para 'playing' ───────────────
  useEffect(() => {
    if (gameState === 'playing') {
      startGame();
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gameState]);

  // ── Render ────────────────────────────────────────────────────────────────
  const by    = birdYRender.current;
  const ps    = pipesRender.current;
  const alive = aliveRender.current;
  const h     = areaH;
  const w     = areaW;

  return (
    <View style={s.root}>
      {/* ── NativePoseCameraView: preview + detecção na mesma sessão ── */}
      {NativePoseCameraView && (
        <NativePoseCameraView
          style={StyleSheet.absoluteFill}
          onPoseDetected={handlePoseDetected}
        />
      )}

      {/* ── Área do jogo (tamanho total da tela) ── */}
      <View
        style={StyleSheet.absoluteFill}
        onLayout={(e: LayoutChangeEvent) => {
          const { width, height } = e.nativeEvent.layout;
          if (width > 10 && height > 10) {
            setAreaW(width);
            setAreaH(height);
          }
        }}
      >
        <Svg width={w} height={h} style={[StyleSheet.absoluteFill, { backgroundColor: 'transparent' }]}>
          {/* Canos */}
          {ps.map(p => (
            <G key={`${p.id}-${renderKey}`}>
              <Rect x={p.x} y={0}               width={PIPE_WIDTH} height={p.topH}               fill="#5AAA3B" />
              <Rect x={p.x - 4} y={p.topH - 20} width={PIPE_WIDTH + 8} height={22} rx={4}        fill="#4A9030" />
              <Rect x={p.x} y={p.topH + PIPE_GAP} width={PIPE_WIDTH} height={h - p.topH - PIPE_GAP} fill="#5AAA3B" />
              <Rect x={p.x - 4} y={p.topH + PIPE_GAP} width={PIPE_WIDTH + 8} height={22} rx={4}  fill="#4A9030" />
            </G>
          ))}

          {/* Chão */}
          <Rect x={0} y={h - 36} width={w} height={36} fill="rgba(93,138,60,0.9)" />
          <Rect x={0} y={h - 36} width={w} height={4}  fill="rgba(50,100,20,0.9)" />

          {/* Pássaro */}
          <Bird cx={BIRD_X} cy={by} alive={alive} />

          {/* Score */}
          <SvgText
            x={w / 2} y={70}
            fontSize={52} fontWeight="bold"
            fill="white" textAnchor="middle"
            stroke="rgba(0,0,0,0.6)" strokeWidth={4}
          >
            {score}
          </SvgText>
          <SvgText x={w / 2} y={92} fontSize={13} fill="rgba(255,255,255,0.75)" textAnchor="middle">
            {`/ ${GOAL_PIPES} canos`}
          </SvgText>
        </Svg>

        {/* ── Overlays de estado ── */}
        {gameState === 'waiting' && (
          <View style={s.overlay}>
            <Text style={s.titleBig}>Flappy Nariz</Text>
            <Text style={s.sub}>Mova a cabeca para cima e para baixo{'\n'}para controlar o passaro</Text>
            <Text style={s.sub2}>Passe por {GOAL_PIPES} canos para desligar o alarme</Text>
            <TouchableOpacity style={s.btn} onPress={startCalibration}>
              <Text style={s.btnText}>Iniciar</Text>
            </TouchableOpacity>
          </View>
        )}

        {gameState === 'calibrating' && (
          <View style={s.overlay}>
            <Text style={s.titleBig}>Calibrando...</Text>
            <Text style={s.sub}>Fique com o rosto centralizado{'\n'}olhando para a camera</Text>
            <View style={s.calibBar}>
              <View style={[s.calibFill, { width: `${calibPct}%` as any }]} />
            </View>
            <Text style={s.calibPct}>{calibPct}%</Text>
          </View>
        )}

        {gameState === 'dead' && (
          <View style={s.overlay}>
            <Text style={s.titleBig}>Bateu!</Text>
            <Text style={s.scoreBig}>{score}</Text>
            <Text style={s.sub}>canos passados</Text>
            <TouchableOpacity style={[s.btn, s.btnRed]} onPress={restart}>
              <Text style={s.btnText}>Tentar Novamente</Text>
            </TouchableOpacity>
          </View>
        )}

        {gameState === 'won' && (
          <View style={s.overlay}>
            <Text style={s.titleBig}>Passou!</Text>
            <Text style={s.scoreBig}>{GOAL_PIPES}</Text>
            <Text style={s.sub}>canos — alarme desligando...</Text>
          </View>
        )}

        {gameState === 'playing' && (
          <View style={s.liveHint} pointerEvents="none">
            <Text style={s.liveHintText}>Suba a cabeca para subir · Desça para cair</Text>
          </View>
        )}
      </View>
    </View>
  );
}

// ─── Estilos ──────────────────────────────────────────────────────────────────
const s = StyleSheet.create({
  root:        { flex: 1, backgroundColor: '#000' },
  overlay:  {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.70)',
    alignItems: 'center', justifyContent: 'center',
    gap: 12, paddingHorizontal: 32,
  },
  titleBig: {
    fontSize: 44, fontWeight: '900', color: '#FFD700',
    textShadowColor: 'rgba(0,0,0,0.6)',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 6, letterSpacing: -1,
    textAlign: 'center',
  },
  scoreBig: { fontSize: 72, fontWeight: '900', color: '#fff' },
  sub:      { fontSize: 15, color: 'rgba(255,255,255,0.85)', textAlign: 'center', lineHeight: 22 },
  sub2:     { fontSize: 13, color: 'rgba(255,255,255,0.5)', textAlign: 'center' },
  btn:      { marginTop: 8, backgroundColor: '#FFD700', borderRadius: 32, paddingHorizontal: 44, paddingVertical: 16 },
  btnRed:   { backgroundColor: '#ff453a' },
  btnText:  { fontSize: 18, fontWeight: '800', color: '#222' },
  calibBar: { width: '80%', height: 8, backgroundColor: 'rgba(255,255,255,0.2)', borderRadius: 4, overflow: 'hidden', marginTop: 8 },
  calibFill:{ height: 8, backgroundColor: '#FFD700', borderRadius: 4 },
  calibPct: { fontSize: 15, color: '#FFD700', fontWeight: '700' },
  liveHint: { position: 'absolute', bottom: 16, left: 0, right: 0, alignItems: 'center' },
  liveHintText: { fontSize: 12, color: 'rgba(255,255,255,0.6)', backgroundColor: 'rgba(0,0,0,0.4)', paddingHorizontal: 14, paddingVertical: 5, borderRadius: 20 },
});
