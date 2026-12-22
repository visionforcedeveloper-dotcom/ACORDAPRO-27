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
  'Alarme Humano.mp3',
  'Alarme Louco.mp3',
  'Emergencia.mp3',
  'Galinha.mp3',
  'Perigo.mp3',
];

// Nomes de saída customizados (quando o .caf tem nome diferente do .mp3)
const CAF_OUTPUT_NAME = {
  'Alarme Humano.mp3': 'Alarme-Humano.caf',
  'Alarme Louco.mp3':  'Alarme-Louco.caf',
  'Emergencia.mp3':    'Emergencia.caf',
  'Galinha.mp3':       'Galinha.caf',
  'Perigo.mp3':        'Perigo.caf',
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
