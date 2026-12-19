/**
 * soundService.ts
 *
 * Gerenciamento de áudio do alarme.
 *
 * iOS com módulo nativo:
 *   playAlarmSound() → AcordaProAlarmModule.playAlarmSound() → AVAudioPlayer
 *   setAlarmVolume() → AcordaProAlarmModule.setAlarmVolume() → AVAudioPlayer.volume
 *
 * iOS sem módulo nativo / Android preview:
 *   expo-av Audio.Sound
 *
 * Android: AlarmForegroundService toca o som — este serviço é usado
 *   apenas para preview na tela de configuração.
 */

import { Platform } from 'react-native';
import { Audio }    from 'expo-av';
import {
  hasIosAlarmModule,
  playIosAlarmSound,
  stopIosAlarmSound,
  setIosAlarmVolume,
} from './iosAlarmService';

// re-export do alias antigo para compatibilidade
export { hasIosAlarmModule as hasIosNativeAlarm };

export type SoundOption = { id: string; label: string; file: any };

export const SOUNDS: SoundOption[] = [
  { id: 'alarm_clock_short',   label: 'Alarm Clock Short',     file: require('../../assets/sons/alarm_clock_short.mp3') },
  { id: 'alarm_clock',         label: 'Alarm Clock',           file: require('../../assets/sons/alarm_clock.mp3') },
  { id: 'alarm',               label: 'Alarm',                 file: require('../../assets/sons/alarm.mp3') },
  { id: 'alarme',              label: 'Alarme',                file: require('../../assets/sons/alarme.mp3') },
  { id: 'aarme_de_relogio',    label: 'Aarme de Relógio',      file: require('../../assets/sons/Aarme de Relogio.mp3') },
  { id: 'alarme_apito',        label: 'Alarme Apito',          file: require('../../assets/sons/Alarme Apito.mp3') },
  { id: 'alarme_digital',      label: 'Alarme Digital',        file: require('../../assets/sons/Alarme Digital.mp3') },
  { id: 'alarme_louco',        label: 'Alarme Louco',          file: require('../../assets/sons/Alarme Louco.mp3') },
  { id: 'alerta_perigo',       label: 'Alerta de Perigo',      file: require('../../assets/sons/alerta_perigo.mp3') },
  { id: 'bagUnca_alarmes',     label: 'Bagunça de Alarmes',    file: require('../../assets/sons/bagunca_alarmes.mp3') },
  { id: 'batidas',             label: 'Batidas',               file: require('../../assets/sons/batidas.mp3') },
  { id: 'buzina_de_carro',     label: 'Buzina de Carro',       file: require('../../assets/sons/Buzina de carro.mp3') },
  { id: 'despertador_am',      label: 'Despertador Americano', file: require('../../assets/sons/despertador_americano.mp3') },
  { id: 'funny_alarme',        label: 'Funny Alarme',          file: require('../../assets/sons/funny_alarme.mp3') },
  { id: 'galinha',             label: 'Galinha',               file: require('../../assets/sons/Galinha.mp3') },
  { id: 'perigo',              label: 'Perigo',                file: require('../../assets/sons/perigo.mp3') },
  { id: 'sirene',              label: 'Sirene',                file: require('../../assets/sons/sirene.mp3') },
  { id: 'trompete_01',         label: 'Trompete 01',           file: require('../../assets/sons/Trompete 01.mp3') },
  { id: 'trompete_02',         label: 'Trompete 02',           file: require('../../assets/sons/Trompete 02.mp3') },
  { id: 'som_do_galo',         label: 'Som do Galo',           file: require('../../assets/sons/SOM DO GALO.mp3') },
  { id: 'som_do_galo_02',      label: 'Som do Galo 02',        file: require('../../assets/sons/SOM DO GALO 02.mp3') },
];

export const DEFAULT_SOUND_ID = 'alarm_clock';

export function getSoundFile(soundId: string): any {
  return SOUNDS.find((s) => s.id === soundId)?.file ?? SOUNDS[1].file;
}

// ── Player expo-av (fallback) ─────────────────────────────────────────────────
let _sound: Audio.Sound | null = null;

/**
 * Toca o som do alarme.
 * iOS nativo → AVAudioPlayer (idempotente, não para o player se já tocando)
 * iOS fallback / Android → expo-av
 */
export async function playAlarmSound(soundId: string, loop = true): Promise<void> {
  if (Platform.OS === 'ios' && hasIosAlarmModule) {
    // Usa o módulo nativo diretamente — é idempotente, não para o player se já tocando
    await playIosAlarmSound(soundId, loop);
    return;
  }

  // Android / fallback: para o anterior e inicia novo
  await stopAlarmSound();

  try {
    await Audio.setAudioModeAsync({
      playsInSilentModeIOS:      true,
      staysActiveInBackground:   true,
      shouldDuckAndroid:         false,
      playThroughEarpieceAndroid: false,
      allowsRecordingIOS:        false,
    });
  } catch { /* ignora */ }

  try {
    const { sound } = await Audio.Sound.createAsync(getSoundFile(soundId), {
      shouldPlay: true,
      isLooping:  loop,
      volume:     1.0,
    });
    _sound = sound;

    _sound.setOnPlaybackStatusUpdate((status) => {
      if (!status.isLoaded && loop && _sound) {
        playAlarmSound(soundId, loop).catch(() => {});
      }
    });
  } catch (e) {
    console.warn('[SoundService] playAlarmSound error:', e);
  }
}

/**
 * Ajusta o volume do player ativo (0.0 – 1.0).
 * iOS nativo → AVAudioPlayer.volume (aplica imediatamente)
 * expo-av → Audio.Sound.setVolumeAsync
 */
export async function setAlarmVolume(volume: number): Promise<void> {
  const clamped = Math.max(0, Math.min(1, volume));

  if (Platform.OS === 'ios' && hasIosAlarmModule) {
    await setIosAlarmVolume(clamped);
    return;
  }

  if (_sound) {
    await _sound.setVolumeAsync(clamped).catch(() => {});
  }
}

/**
 * Para o som do alarme.
 */
export async function stopAlarmSound(): Promise<void> {
  if (Platform.OS === 'ios' && hasIosAlarmModule) {
    await stopIosAlarmSound();
  }
  if (_sound) {
    await _sound.stopAsync().catch(() => {});
    await _sound.unloadAsync().catch(() => {});
    _sound = null;
  }
}

/**
 * Preview de som (uma vez, sem loop).
 */
export async function previewSound(soundId: string): Promise<void> {
  await stopAlarmSound();
  await playAlarmSound(soundId, false);
}
