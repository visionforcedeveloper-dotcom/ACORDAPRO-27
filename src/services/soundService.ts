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
  { id: 'alarme_humano',       label: 'Alarme Humano',    file: require('../../assets/sons/Alarme Humano.mp3') },
  { id: 'alarme_louco',        label: 'Alarme Louco',     file: require('../../assets/sons/Alarme Louco.mp3') },
  { id: 'banda_de_bateria',    label: 'Banda de Bateria', file: require('../../assets/sons/Banda de Bateria.mp3') },
  { id: 'buzina_engracada',    label: 'Buzina Engraçada', file: require('../../assets/sons/Buzina Engracada.mp3') },
  { id: 'emergencia',          label: 'Emergência',       file: require('../../assets/sons/Emergencia.mp3') },
  { id: 'galinha',             label: 'Galinha',          file: require('../../assets/sons/Galinha.mp3') },
  { id: 'metraladora',         label: 'Metraladora',      file: require('../../assets/sons/Metraladora.mp3') },
  { id: 'perigo',              label: 'Perigo',           file: require('../../assets/sons/Perigo.mp3') },
  { id: 'sirene',              label: 'Sirene',           file: require('../../assets/sons/Sirene.mp3') },
];

export const DEFAULT_SOUND_ID = 'galinha';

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
