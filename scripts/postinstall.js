/**
 * postinstall.js
 * Aplica patches necessários após npm install.
 * Usado no lugar do patch-package para evitar problemas de formato de diff.
 */

const fs = require('fs');
const path = require('path');

function applyStringPatch(filePath, from, to, patchName) {
  if (!fs.existsSync(filePath)) {
    console.warn(`[postinstall] Arquivo não encontrado: ${filePath}`);
    return;
  }
  const content = fs.readFileSync(filePath, 'utf8');
  if (content.includes(to)) {
    console.log(`[postinstall] ✓ ${patchName} já aplicado`);
    return;
  }
  if (!content.includes(from)) {
    console.warn(`[postinstall] ⚠ ${patchName}: string original não encontrada`);
    return;
  }
  const patched = content.replace(from, to);
  fs.writeFileSync(filePath, patched, 'utf8');
  console.log(`[postinstall] ✓ ${patchName} aplicado`);
}

// Patch 1: react-native - carregar reactnative em vez de react_featureflagsjni
applyStringPatch(
  path.join(__dirname, '../node_modules/react-native/ReactAndroid/src/main/java/com/facebook/react/internal/featureflags/ReactNativeFeatureFlagsCxxInterop.kt'),
  'SoLoader.loadLibrary("react_featureflagsjni")',
  'SoLoader.loadLibrary("reactnative")',
  'react-native ReactNativeFeatureFlagsCxxInterop'
);

// Patch 2: expo-modules-core - evitar carregar ReactNativeFeatureFlags nativo
applyStringPatch(
  path.join(__dirname, '../node_modules/expo-modules-core/android/src/main/java/expo/modules/rncompatibility/ReactNativeFeatureFlags.kt'),
  'import com.facebook.react.internal.featureflags.ReactNativeFeatureFlags',
  '// import com.facebook.react.internal.featureflags.ReactNativeFeatureFlags // patched',
  'expo-modules-core ReactNativeFeatureFlags'
);

applyStringPatch(
  path.join(__dirname, '../node_modules/expo-modules-core/android/src/main/java/expo/modules/rncompatibility/ReactNativeFeatureFlags.kt'),
  'val enableBridgelessArchitecture = ReactNativeFeatureFlags.enableBridgelessArchitecture()',
  'val enableBridgelessArchitecture: Boolean = false',
  'expo-modules-core enableBridgelessArchitecture'
);

console.log('[postinstall] Patches concluídos.');
