/**
 * postinstall.js
 * Aplica patches necessários após npm install.
 */

const fs = require('fs');
const path = require('path');

console.log('[postinstall] Iniciando patches...');

function applyStringPatch(filePath, from, to, patchName) {
  if (!fs.existsSync(filePath)) {
    console.warn(`[postinstall] AVISO: Arquivo nao encontrado: ${filePath}`);
    return false;
  }
  const content = fs.readFileSync(filePath, 'utf8');
  if (content.includes(to)) {
    console.log(`[postinstall] OK (ja aplicado): ${patchName}`);
    return true;
  }
  if (!content.includes(from)) {
    console.warn(`[postinstall] AVISO: String original nao encontrada em ${patchName}`);
    return false;
  }
  const patched = content.replace(from, to);
  fs.writeFileSync(filePath, patched, 'utf8');
  console.log(`[postinstall] APLICADO: ${patchName}`);
  return true;
}

// Patch: expo-modules-core - desabilitar chamada nativa de enableBridgelessArchitecture
// O SoLoader agora e inicializado com OpenSourceMergedSoMapping no MainApplication.kt
// mas o expo-modules-core ainda tenta chamar enableBridgelessArchitecture() diretamente
// antes do SoLoader estar pronto, o que pode causar carregamento prematuro da lib.
const expoFlagsFile = path.join(
  __dirname,
  '../node_modules/expo-modules-core/android/src/main/java/expo/modules/rncompatibility/ReactNativeFeatureFlags.kt'
);
applyStringPatch(
  expoFlagsFile,
  'val enableBridgelessArchitecture = ReactNativeFeatureFlags.enableBridgelessArchitecture()',
  'val enableBridgelessArchitecture: Boolean = false // patched: SoLoader init order',
  'expo-modules-core: enableBridgelessArchitecture lazy init'
);

console.log('[postinstall] Patches concluidos.');
