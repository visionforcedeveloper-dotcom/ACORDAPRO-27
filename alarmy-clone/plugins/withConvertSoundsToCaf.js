/**
 * withConvertSoundsToCaf.js
 *
 * Expo Config Plugin que converte os arquivos .mp3 de alarme para .caf
 * durante o prebuild no macOS (EAS Build server).
 *
 * O AlarmKit no iOS 26 só toca sons customizados em formato .caf
 * (Core Audio Format). Arquivos .mp3 são ignorados e o sistema usa o
 * som padrão.
 *
 * afconvert é uma ferramenta nativa do macOS disponível em /usr/bin/afconvert.
 */

const { withDangerousMod } = require('@expo/config-plugins');
const path = require('path');
const fs   = require('fs');
const { execSync } = require('child_process');

const SOUNDS_DIR = path.join(__dirname, '..', 'assets', 'sons');

// Mapeamento mp3 → caf (todos os sons do app)
const SOUND_FILES = [
  'alarm_clock_short.mp3',
  'alarm_clock.mp3',
  'alarm.mp3',
  'alarme.mp3',
  'alerta_perigo.mp3',
  'bagunca_alarmes.mp3',
  'batidas.mp3',
  'despertador_americano.mp3',
  'funny_alarme.mp3',
  'perigo.mp3',
  'sirene.mp3',
  'SOM DO GALO.mp3',
  'SOM DO GALO 02.mp3',
  'Aarme de Relogio.mp3',
  'Alarme Apito.mp3',
  'Alarme Digital.mp3',
  'Alarme Louco.mp3',
  'Buzina de carro.mp3',
  'Galinha.mp3',
  'Trompete 01.mp3',
  'Trompete 02.mp3',
];

// Nomes de saída customizados (quando o .caf tem nome diferente do .mp3)
const CAF_OUTPUT_NAME = {
  'SOM DO GALO.mp3':       'SOM-DO-GALO.caf',
  'SOM DO GALO 02.mp3':    'SOM-DO-GALO-02.caf',
  'Aarme de Relogio.mp3':  'Aarme-de-Relogio.caf',
  'Alarme Apito.mp3':      'Alarme-Apito.caf',
  'Alarme Digital.mp3':    'Alarme-Digital.caf',
  'Alarme Louco.mp3':      'Alarme-Louco.caf',
  'Buzina de carro.mp3':   'Buzina-de-carro.caf',
  'Galinha.mp3':           'Galinha.caf',
  'Trompete 01.mp3':       'Trompete-01.caf',
  'Trompete 02.mp3':       'Trompete-02.caf',
};

module.exports = function withConvertSoundsToCaf(config) {
  return withDangerousMod(config, [
    'ios',
    async (cfg) => {
      const { platformProjectRoot, projectName } = cfg.modRequest;

      // Verifica se é macOS (EAS build server ou Mac local)
      if (process.platform !== 'darwin') {
        console.log('[withConvertSoundsToCaf] Não é macOS — pulando conversão de sons');
        return cfg;
      }

      // Verifica se afconvert está disponível
      try {
        execSync('which afconvert', { stdio: 'pipe' });
      } catch {
        console.warn('[withConvertSoundsToCaf] afconvert não encontrado — pulando');
        return cfg;
      }

      const destDir = path.join(platformProjectRoot, projectName);
      if (!fs.existsSync(destDir)) {
        fs.mkdirSync(destDir, { recursive: true });
      }

      for (const mp3File of SOUND_FILES) {
        const srcPath  = path.join(SOUNDS_DIR, mp3File);
        // Usa nome customizado se definido, senão substitui .mp3 por .caf
        const cafFile  = CAF_OUTPUT_NAME[mp3File] ?? mp3File.replace('.mp3', '.caf');
        const destPath = path.join(destDir, cafFile);

        if (!fs.existsSync(srcPath)) {
          console.warn(`[withConvertSoundsToCaf] Arquivo não encontrado: ${mp3File}`);
          continue;
        }

        // Se já existe e foi gerado na mesma sessão, pula para agilizar o build
        if (fs.existsSync(destPath)) {
          console.log(`[withConvertSoundsToCaf] ↷ Já existe: ${cafFile}`);
          continue;
        }

        try {
          // afconvert converte para CAF com codec PCM (compatível com AlarmKit)
          execSync(
            `afconvert -f caff -d LEI16@44100 "${srcPath}" "${destPath}"`,
            { stdio: 'pipe' }
          );
          console.log(`[withConvertSoundsToCaf] ✓ Convertido: ${mp3File} → ${cafFile}`);
        } catch (e) {
          console.warn(`[withConvertSoundsToCaf] Erro ao converter ${mp3File}:`, e.message);
        }
      }

      return cfg;
    },
  ]);
};
