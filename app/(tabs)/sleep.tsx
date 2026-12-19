/**
 * SleepScreen — Rastreamento de Sono
 * Permite iniciar/parar uma sessão de sono e visualizar histórico recente.
 */
import { useState, useEffect, useRef } from 'react';
import {
  View, StyleSheet, ScrollView, TouchableOpacity, Alert,
} from 'react-native';
import AppText from '../../src/components/AppText';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSleepStore, calcSleepQuality, SleepSession } from '../../src/store/sleepStore';
import { spacing, radius, useColors, fonts } from '../../src/theme';

const ACTIVE_KEY = '@acordapro:sleep_active_start';

function formatDuration(seconds: number) {
  if (seconds < 60) return `${seconds}s`;
  const m = Math.floor(seconds / 60);
  if (m < 60) return `${m}min`;
  const h = Math.floor(m / 60);
  const rm = m % 60;
  return rm > 0 ? `${h}h ${rm}min` : `${h}h`;
}

function qualityLabel(q: number) {
  if (q >= 5) return 'Excelente';
  if (q >= 4) return 'Bom';
  if (q >= 3) return 'Regular';
  if (q >= 2) return 'Ruim';
  return 'Muito ruim';
}

function qualityColor(q: number, c: ReturnType<typeof useColors>) {
  if (q >= 4) return c.success;
  if (q >= 3) return c.warning;
  return c.danger;
}

function qualityIcon(q: number): React.ComponentProps<typeof Ionicons>['name'] {
  if (q >= 4) return 'moon';
  if (q >= 3) return 'partly-sunny';
  return 'cloudy-night';
}

/** Relógio de duração ao vivo */
function LiveTimer({ startMs }: { startMs: number }) {
  const [elapsed, setElapsed] = useState(Math.floor((Date.now() - startMs) / 1000));
  const c = useColors();

  useEffect(() => {
    const id = setInterval(() => setElapsed(Math.floor((Date.now() - startMs) / 1000)), 1000);
    return () => clearInterval(id);
  }, [startMs]);

  const h  = Math.floor(elapsed / 3600);
  const m  = Math.floor((elapsed % 3600) / 60);
  const s  = elapsed % 60;
  const pad = (n: number) => String(n).padStart(2, '0');

  return (
    <AppText style={[styles.liveTimer, { color: c.textPrimary }]}>
      {h > 0 ? `${pad(h)}:` : ''}{pad(m)}:{pad(s)}
    </AppText>
  );
}

/** Avaliação de qualidade em estrelas */
function QualityPicker({ selected, onSelect }: {
  selected: 1 | 2 | 3 | 4 | 5;
  onSelect: (v: 1 | 2 | 3 | 4 | 5) => void;
}) {
  const c = useColors();
  const LABELS = ['Péssimo', 'Ruim', 'Regular', 'Bom', 'Excelente'];

  return (
    <View style={styles.qualityWrap}>
      <AppText style={[styles.qualityTitle, { color: c.textSecondary }]}>
        Como foi seu sono?
      </AppText>
      <View style={styles.starsRow}>
        {([1, 2, 3, 4, 5] as const).map((star) => (
          <TouchableOpacity key={star} onPress={() => onSelect(star)} activeOpacity={0.7}>
            <Ionicons
              name={star <= selected ? 'star' : 'star-outline'}
              size={36}
              color={star <= selected ? '#ffd60a' : c.textMuted as string}
            />
          </TouchableOpacity>
        ))}
      </View>
      <AppText style={[styles.qualityLabelText, { color: c.textSecondary }]}>
        {LABELS[selected - 1]}
      </AppText>
    </View>
  );
}

export default function SleepScreen() {
  const c = useColors();
  const { sessions, addSession, loadSessions } = useSleepStore();

  const [tracking, setTracking]       = useState(false);
  const [startMs, setStartMs]         = useState<number | null>(null);
  const [showQuality, setShowQuality] = useState(false);
  const [quality, setQuality]         = useState<1 | 2 | 3 | 4 | 5>(4);
  const [pendingSession, setPending]  = useState<Omit<SleepSession, 'quality'> | null>(null);

  useEffect(() => {
    loadSessions();
    // Restaura sessão em andamento (app pode ter sido fechado)
    AsyncStorage.getItem(ACTIVE_KEY).then((val) => {
      if (val) {
        setStartMs(Number(val));
        setTracking(true);
      }
    });
  }, []);

  const handleStart = async () => {
    const now = Date.now();
    await AsyncStorage.setItem(ACTIVE_KEY, String(now));
    setStartMs(now);
    setTracking(true);
  };

  const handleStop = () => {
    if (!startMs) return;
    const endMs = Date.now();
    const durationSeconds = Math.floor((endMs - startMs) / 1000);

    if (durationSeconds < 60) {
      // Sessão muito curta — ignora
      Alert.alert('Sessão muito curta', 'O rastreamento só salva sessões com mais de 1 minuto.');
      setTracking(false);
      setStartMs(null);
      AsyncStorage.removeItem(ACTIVE_KEY);
      return;
    }

    const partial: Omit<SleepSession, 'quality'> = {
      id: startMs.toString(),
      startedAt: new Date(startMs).toISOString(),
      endedAt: new Date(endMs).toISOString(),
      durationSeconds,
      noiseEvents: 0,
      avgDecibels: 0,
    };

    setPending(partial);
    setShowQuality(true);
    setTracking(false);
    setStartMs(null);
    AsyncStorage.removeItem(ACTIVE_KEY);
  };

  const handleSaveQuality = async () => {
    if (!pendingSession) return;
    const q = calcSleepQuality(pendingSession.durationSeconds, pendingSession.noiseEvents);
    // User override: if they explicitly picked, use that
    const finalQ = quality;
    await addSession({ ...pendingSession, quality: finalQ });
    setPending(null);
    setShowQuality(false);
    setQuality(4);
  };

  const recentSessions = sessions.slice(0, 7);

  // ── Modal de qualidade ────────────────────────────────────────────────────
  if (showQuality && pendingSession) {
    return (
      <SafeAreaView style={[styles.safe, { backgroundColor: c.background }]} edges={['top', 'bottom']}>
        <View style={styles.qualityScreen}>
          <View style={[styles.qualityCard, { backgroundColor: c.card, borderColor: c.border }]}>
            <Ionicons name="moon" size={48} color="#6e7ff3" style={{ marginBottom: 8 }} />
            <AppText style={[styles.qualityCardTitle, { color: c.textPrimary }]}>Sessão encerrada</AppText>
            <AppText style={[styles.qualityCardDur, { color: c.textSecondary }]}>
              {formatDuration(pendingSession.durationSeconds)}
            </AppText>
            <AppText style={[styles.qualityCardTime, { color: c.textMuted }]}>
              {new Date(pendingSession.startedAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
              {' → '}
              {new Date(pendingSession.endedAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
            </AppText>
          </View>

          <QualityPicker selected={quality} onSelect={setQuality} />

          <TouchableOpacity
            style={[styles.saveBtn, { backgroundColor: '#6e7ff3' }]}
            onPress={handleSaveQuality}
            activeOpacity={0.85}
          >
            <AppText style={styles.saveBtnText}>Salvar sessão</AppText>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: c.background }]} edges={['top']}>
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <AppText style={[styles.title, { color: c.textPrimary }]}>Sono</AppText>

        {/* ── Card de rastreamento ── */}
        <View style={[
          styles.trackCard,
          { backgroundColor: tracking ? '#0d0d1a' : c.card, borderColor: tracking ? '#6e7ff3' : c.border },
        ]}>
          {tracking && startMs ? (
            <>
              <View style={styles.trackActiveRow}>
                <View style={styles.trackDot} />
                <AppText style={[styles.trackActiveLabel, { color: '#a0aaff' }]}>Rastreando sono</AppText>
              </View>
              <LiveTimer startMs={startMs} />
              <AppText style={[styles.trackStartTime, { color: c.textMuted }]}>
                Iniciado às {new Date(startMs).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
              </AppText>
              <TouchableOpacity
                style={styles.stopBtn}
                onPress={handleStop}
                activeOpacity={0.85}
              >
                <Ionicons name="stop-circle" size={20} color="#fff" />
                <AppText style={styles.stopBtnText}>Encerrar</AppText>
              </TouchableOpacity>
            </>
          ) : (
            <>
              <Ionicons name="moon-outline" size={36} color={c.textMuted as string} />
              <AppText style={[styles.trackIdleTitle, { color: c.textPrimary }]}>
                Pronto para dormir?
              </AppText>
              <AppText style={[styles.trackIdleSub, { color: c.textMuted }]}>
                Toque para iniciar o rastreamento do seu sono
              </AppText>
              <TouchableOpacity
                style={[styles.startBtn, { backgroundColor: '#6e7ff3' }]}
                onPress={handleStart}
                activeOpacity={0.85}
              >
                <Ionicons name="moon" size={18} color="#fff" />
                <AppText style={styles.startBtnText}>Iniciar rastreamento</AppText>
              </TouchableOpacity>
            </>
          )}
        </View>

        {/* ── Histórico ── */}
        {recentSessions.length > 0 && (
          <>
            <AppText style={[styles.sectionTitle, { color: c.textPrimary }]}>Histórico recente</AppText>
            <View style={styles.sessionList}>
              {recentSessions.map((session) => {
                const start = new Date(session.startedAt);
                const end   = new Date(session.endedAt);
                const qColor = qualityColor(session.quality, c);
                return (
                  <View
                    key={session.id}
                    style={[styles.sessionCard, { backgroundColor: c.card, borderColor: c.border }]}
                  >
                    <View style={styles.sessionLeft}>
                      <View style={[styles.sessionIconWrap, { backgroundColor: qColor + '22' }]}>
                        <Ionicons name={qualityIcon(session.quality)} size={20} color={qColor} />
                      </View>
                      <View style={styles.sessionInfo}>
                        <AppText style={[styles.sessionDate, { color: c.textSecondary }]}>
                          {start.toLocaleDateString('pt-BR', {
                            weekday: 'short', day: 'numeric', month: 'short',
                          })}
                        </AppText>
                        <AppText style={[styles.sessionTime, { color: c.textPrimary }]}>
                          {start.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
                          {' → '}
                          {end.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
                        </AppText>
                      </View>
                    </View>
                    <View style={styles.sessionRight}>
                      <AppText style={[styles.sessionDuration, { color: c.textPrimary }]}>
                        {formatDuration(session.durationSeconds)}
                      </AppText>
                      <View style={[styles.qualityBadge, { backgroundColor: qColor + '22' }]}>
                        <AppText style={[styles.qualityBadgeText, { color: qColor }]}>
                          {qualityLabel(session.quality)}
                        </AppText>
                      </View>
                    </View>
                  </View>
                );
              })}
            </View>
          </>
        )}

        {recentSessions.length === 0 && !tracking && (
          <View style={styles.emptyState}>
            <Ionicons name="bed-outline" size={48} color={c.textMuted as string} />
            <AppText style={[styles.emptyTitle, { color: c.textSecondary }]}>
              Nenhuma sessão registrada
            </AppText>
            <AppText style={[styles.emptySub, { color: c.textMuted }]}>
              Inicie o rastreamento quando for dormir para ver seus dados aqui
            </AppText>
          </View>
        )}

        {/* Spacer para a tab bar flutuante */}
        <View style={{ height: 110 }} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe:    { flex: 1 },
  content: { padding: spacing.md, gap: spacing.md },

  title: {
    fontSize: 30,
    fontWeight: '700',
    fontFamily: fonts.bold,
    letterSpacing: -0.5,
  },

  // ── Tracking card
  trackCard: {
    borderRadius: radius.lg,
    padding: spacing.lg,
    borderWidth: 1,
    alignItems: 'center',
    gap: 12,
  },
  trackActiveRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  trackDot: {
    width: 8, height: 8, borderRadius: 4,
    backgroundColor: '#6e7ff3',
    // "pulsing" only via opacity — full animation would need Animated.View
  },
  trackActiveLabel: {
    fontSize: 13,
    fontFamily: fonts.semibold,
    letterSpacing: 0.3,
  },
  liveTimer: {
    fontSize: 60,
    fontWeight: '100',
    fontFamily: fonts.light,
    letterSpacing: -2,
    fontVariant: ['tabular-nums'],
  },
  trackStartTime: {
    fontSize: 13,
    fontFamily: fonts.regular,
  },
  stopBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#ff453a',
    borderRadius: radius.md,
    paddingVertical: 14,
    paddingHorizontal: 28,
    marginTop: 4,
  },
  stopBtnText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '700',
    fontFamily: fonts.bold,
  },
  trackIdleTitle: {
    fontSize: 20,
    fontWeight: '700',
    fontFamily: fonts.bold,
    marginTop: 4,
  },
  trackIdleSub: {
    fontSize: 13,
    fontFamily: fonts.regular,
    textAlign: 'center',
    lineHeight: 20,
  },
  startBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: radius.md,
    paddingVertical: 14,
    paddingHorizontal: 28,
    marginTop: 4,
  },
  startBtnText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '700',
    fontFamily: fonts.bold,
  },

  // ── Sessions
  sectionTitle: {
    fontSize: 20,
    fontWeight: '700',
    fontFamily: fonts.bold,
  },
  sessionList: {
    gap: spacing.sm,
  },
  sessionCard: {
    borderRadius: radius.md,
    padding: spacing.md,
    borderWidth: 1,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  sessionLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
  },
  sessionIconWrap: {
    width: 40, height: 40,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sessionInfo: { gap: 2 },
  sessionDate: {
    fontSize: 12,
    fontFamily: fonts.regular,
    textTransform: 'capitalize',
  },
  sessionTime: {
    fontSize: 14,
    fontWeight: '600',
    fontFamily: fonts.semibold,
  },
  sessionRight: {
    alignItems: 'flex-end',
    gap: 4,
  },
  sessionDuration: {
    fontSize: 15,
    fontWeight: '700',
    fontFamily: fonts.bold,
  },
  qualityBadge: {
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: radius.full,
  },
  qualityBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    fontFamily: fonts.bold,
  },

  // ── Empty state
  emptyState: {
    alignItems: 'center',
    paddingTop: spacing.xl,
    gap: spacing.md,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '600',
    fontFamily: fonts.semibold,
    textAlign: 'center',
  },
  emptySub: {
    fontSize: 13,
    fontFamily: fonts.regular,
    textAlign: 'center',
    lineHeight: 20,
    paddingHorizontal: spacing.lg,
  },

  // ── Quality screen
  qualityScreen: {
    flex: 1,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.xl,
    gap: spacing.lg,
    justifyContent: 'center',
  },
  qualityCard: {
    borderRadius: radius.lg,
    padding: spacing.xl,
    borderWidth: 1,
    alignItems: 'center',
    gap: 6,
  },
  qualityCardTitle: {
    fontSize: 22,
    fontWeight: '800',
    fontFamily: fonts.extrabold,
  },
  qualityCardDur: {
    fontSize: 42,
    fontWeight: '100',
    fontFamily: fonts.light,
    letterSpacing: -1,
  },
  qualityCardTime: {
    fontSize: 14,
    fontFamily: fonts.regular,
  },

  qualityWrap: {
    alignItems: 'center',
    gap: 12,
  },
  qualityTitle: {
    fontSize: 15,
    fontFamily: fonts.regular,
  },
  starsRow: {
    flexDirection: 'row',
    gap: 12,
  },
  qualityLabelText: {
    fontSize: 14,
    fontFamily: fonts.semibold,
  },

  saveBtn: {
    borderRadius: radius.md,
    paddingVertical: 18,
    alignItems: 'center',
  },
  saveBtnText: {
    color: '#fff',
    fontSize: 17,
    fontWeight: '700',
    fontFamily: fonts.bold,
  },
});
