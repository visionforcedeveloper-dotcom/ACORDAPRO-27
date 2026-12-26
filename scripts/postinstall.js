/**
 * postinstall.js
 * Aplica patches necessários após npm install.
 * Executado automaticamente pelo npm após `npm ci` ou `npm install`.
 */

const fs = require('fs');
const path = require('path');

console.log('[postinstall] Iniciando patches...');
console.log('[postinstall] __dirname:', __dirname);
console.log('[postinstall] node_modules path:', path.join(__dirname, '../node_modules'));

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
    console.warn(`[postinstall] Buscando por: ${from.substring(0, 60)}...`);
    // Mostrar o conteudo atual para debug
    const lines = content.split('\n').filter(l => l.includes('loadLibrary') || l.includes('SoLoader'));
    if (lines.length > 0) {
      console.warn(`[postinstall] Linhas com SoLoader/loadLibrary encontradas:`);
      lines.forEach(l => console.warn(`  > ${l.trim()}`));
    }
    return false;
  }
  const patched = content.replace(from, to);
  fs.writeFileSync(filePath, patched, 'utf8');
  console.log(`[postinstall] APLICADO: ${patchName}`);
  return true;
}

// Patch 1: react-native - trocar loadLibrary de react_featureflagsjni para reactnative
// A lib react_featureflagsjni nao existe como arquivo separado no RN 0.81 —
// o codigo JNI esta compilado dentro de libreactnative.so
const rnFlagsFile = path.join(
  __dirname,
  '../node_modules/react-native/ReactAndroid/src/main/java/com/facebook/react/internal/featureflags/ReactNativeFeatureFlagsCxxInterop.kt'
);
const patch1 = applyStringPatch(
  rnFlagsFile,
  'SoLoader.loadLibrary("react_featureflagsjni")',
  'SoLoader.loadLibrary("reactnative")',
  'ReactNativeFeatureFlagsCxxInterop: react_featureflagsjni -> reactnative'
);

// Patch 2: expo-modules-core - desabilitar chamada nativa de enableBridgelessArchitecture
const expoFlagsFile = path.join(
  __dirname,
  '../node_modules/expo-modules-core/android/src/main/java/expo/modules/rncompatibility/ReactNativeFeatureFlags.kt'
);
applyStringPatch(
  expoFlagsFile,
  'import com.facebook.react.internal.featureflags.ReactNativeFeatureFlags',
  '// import com.facebook.react.internal.featureflags.ReactNativeFeatureFlags // patched by postinstall',
  'expo-modules-core: remover import ReactNativeFeatureFlags'
);
applyStringPatch(
  expoFlagsFile,
  'val enableBridgelessArchitecture = ReactNativeFeatureFlags.enableBridgelessArchitecture()',
  'val enableBridgelessArchitecture: Boolean = false // patched by postinstall',
  'expo-modules-core: enableBridgelessArchitecture = false'
);

// Verificacao final
if (fs.existsSync(rnFlagsFile)) {
  const content = fs.readFileSync(rnFlagsFile, 'utf8');
  const hasOld = content.includes('SoLoader.loadLibrary("react_featureflagsjni")');
  const hasNew = content.includes('SoLoader.loadLibrary("reactnative")');
  console.log(`[postinstall] Verificacao final ReactNativeFeatureFlagsCxxInterop.kt:`);
  console.log(`  - react_featureflagsjni presente: ${hasOld} (deve ser false)`);
  console.log(`  - reactnative presente: ${hasNew} (deve ser true)`);
  if (hasOld) {
    console.error('[postinstall] ERRO: Patch nao foi aplicado!');
    process.exit(1);
  }
}

console.log('[postinstall] Patches concluidos com sucesso.');
