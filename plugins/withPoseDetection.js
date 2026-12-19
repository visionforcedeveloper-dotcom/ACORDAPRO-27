/**
 * withPoseDetection.js
 *
 * Plugin Expo Config que configura o módulo de detecção de pose
 * com Google MediaPipe Pose Landmarker em ambas as plataformas.
 *
 * iOS  — adiciona MediaPipeTasksVision via CocoaPods + copia Swift/ObjC
 * Android — adiciona com.google.mediapipe:tasks-vision via Gradle + copia Kotlin
 */

const {
  withXcodeProject,
  withDangerousMod,
  withAppBuildGradle,
  withProjectBuildGradle,
  withMainApplication,
  IOSConfig,
} = require('@expo/config-plugins');
const path = require('path');
const fs   = require('fs');

const MODULE_DIR = path.join(__dirname, '..', 'modules', 'pose-detection');

// ─── iOS ──────────────────────────────────────────────────────────────────────

const IOS_FILES = [
  'PoseDetectionModule.swift',
  'PoseDetectionModuleBridge.m',
  'PoseCameraView.swift',
  'PoseCameraViewManager.swift',
  'PoseCameraViewManagerBridge.m',
  'ObjectDetectionModule.swift',
  'ObjectDetectionModuleBridge.m',
];

const withIosPoseDetection = (config) => {
  // 1. Copia arquivos Swift/ObjC para o projeto Xcode
  config = withDangerousMod(config, ['ios', async (cfg) => {
    const { projectName, platformProjectRoot } = cfg.modRequest;
    const destDir = path.join(platformProjectRoot, projectName);
    if (!fs.existsSync(destDir)) fs.mkdirSync(destDir, { recursive: true });

    for (const f of IOS_FILES) {
      const src = path.join(MODULE_DIR, f);
      if (!fs.existsSync(src)) throw new Error(`[withPoseDetection] Not found: ${src}`);
      fs.copyFileSync(src, path.join(destDir, f));
      console.log(`[withPoseDetection] ✓ Copied ${f}`);
    }
    return cfg;
  }]);

  // 2. Registra no Xcode (adiciona ao target de build)
  config = withXcodeProject(config, (cfg) => {
    const { modResults: project, modRequest } = cfg;
    const { projectName } = modRequest;

    const signableTargets = IOSConfig.Target.findSignableTargets(project);
    if (!signableTargets.length) return cfg;
    const targetUuid = signableTargets[0].uuid;
    const fileRefs   = project.pbxFileReferenceSection() || {};

    const isRegistered = (fileName) =>
      Object.values(fileRefs).some(
        (ref) => ref && typeof ref === 'object' &&
          (String(ref.path || '').replace(/"/g, '') === fileName ||
           String(ref.name || '').replace(/"/g, '') === fileName)
      );

    for (const fileName of IOS_FILES) {
      if (isRegistered(fileName)) continue;
      IOSConfig.XcodeUtils.addBuildSourceFileToGroup({
        filepath: `${projectName}/${fileName}`,
        groupName: projectName,
        project,
        targetUuid,
        verbose: false,
      });
      console.log(`[withPoseDetection] ✓ Registered in Xcode: ${fileName}`);
    }
    return cfg;
  });

  // 3. Adiciona pod MediaPipeTasksVision ao Podfile
  config = withDangerousMod(config, ['ios', async (cfg) => {
    const { platformProjectRoot } = cfg.modRequest;
    const podfilePath = path.join(platformProjectRoot, 'Podfile');
    if (!fs.existsSync(podfilePath)) return cfg;

    let podfile = fs.readFileSync(podfilePath, 'utf8');

    if (!podfile.includes('MediaPipeTasksVision')) {
      // Insere o pod logo após a linha "use_expo_modules!"
      // ou antes do fechamento do target principal
      const insertion = "  pod 'MediaPipeTasksVision', '~> 0.10'";

      if (podfile.includes('use_expo_modules!')) {
        podfile = podfile.replace(
          /(\s*use_expo_modules!)/,
          `$1\n${insertion}`
        );
      } else {
        // Fallback: insere antes do último 'end' do target principal
        podfile = podfile.replace(
          /(^\s*end\s*$)/m,
          `${insertion}\n$1`
        );
      }

      fs.writeFileSync(podfilePath, podfile);
      console.log('[withPoseDetection] ✓ MediaPipeTasksVision adicionado ao Podfile');
    }
    return cfg;
  }]);

  // 4. Garante permissão de rede no Info.plist para download do modelo
  config = withDangerousMod(config, ['ios', async (cfg) => {
    const { platformProjectRoot, projectName } = cfg.modRequest;
    const infoPlistPath = path.join(platformProjectRoot, projectName, 'Info.plist');
    if (!fs.existsSync(infoPlistPath)) return cfg;

    let plist = fs.readFileSync(infoPlistPath, 'utf8');
    if (!plist.includes('NSAllowsArbitraryLoads') &&
        !plist.includes('storage.googleapis.com')) {
      // Permite apenas storage.googleapis.com para download do modelo
      const nsAppTransportSecurity = `
  <key>NSAppTransportSecurity</key>
  <dict>
    <key>NSExceptionDomains</key>
    <dict>
      <key>storage.googleapis.com</key>
      <dict>
        <key>NSExceptionAllowsInsecureHTTPLoads</key>
        <false/>
        <key>NSIncludesSubdomains</key>
        <true/>
      </dict>
    </dict>
  </dict>`;
      plist = plist.replace('</dict>\n</plist>', `${nsAppTransportSecurity}\n</dict>\n</plist>`);
      fs.writeFileSync(infoPlistPath, plist);
      console.log('[withPoseDetection] ✓ NSAppTransportSecurity configurado no Info.plist');
    }
    return cfg;
  }]);

  return config;
};

// ─── Android ─────────────────────────────────────────────────────────────────

const ANDROID_FILES = [
  'PoseDetectionModule.kt',
  'PoseDetectionPackage.kt',
  'PoseCameraView.kt',
  'PoseCameraViewManager.kt',
  'ObjectDetectionModule.kt',
];

const withAndroidPoseDetection = (config) => {
  // 1. Copia arquivos Kotlin
  config = withDangerousMod(config, ['android', async (cfg) => {
    const { platformProjectRoot } = cfg.modRequest;
    const pkg = cfg.android?.package || 'com.acordapro.app';
    const pkgPath = pkg.replace(/\./g, path.sep);
    const destDir = path.join(
      platformProjectRoot, 'app', 'src', 'main', 'java', pkgPath
    );
    if (!fs.existsSync(destDir)) fs.mkdirSync(destDir, { recursive: true });

    for (const f of ANDROID_FILES) {
      const src = path.join(MODULE_DIR, 'android', f);
      if (!fs.existsSync(src)) throw new Error(`[withPoseDetection] Not found: ${src}`);
      fs.copyFileSync(src, path.join(destDir, f));
      console.log(`[withPoseDetection] ✓ Copied ${f} → ${destDir}`);
    }
    return cfg;
  }]);

  // 2. Adiciona MediaPipe Tasks Vision + CameraX ao build.gradle do app
  config = withAppBuildGradle(config, (cfg) => {
    const mediapipeDep = "implementation 'com.google.mediapipe:tasks-vision:0.10.14'";
    const cameraxCore  = "implementation 'androidx.camera:camera-core:1.3.4'";
    const cameraxCam2  = "implementation 'androidx.camera:camera-camera2:1.3.4'";
    const cameraxLife  = "implementation 'androidx.camera:camera-lifecycle:1.3.4'";
    const cameraxView  = "implementation 'androidx.camera:camera-view:1.3.4'";

    if (!cfg.modResults.contents.includes('tasks-vision')) {
      cfg.modResults.contents = cfg.modResults.contents.replace(
        /dependencies\s*\{/,
        `dependencies {\n    ${mediapipeDep}\n    ${cameraxCore}\n    ${cameraxCam2}\n    ${cameraxLife}\n    ${cameraxView}`
      );
      console.log('[withPoseDetection] ✓ MediaPipe + CameraX adicionados ao build.gradle');
    } else if (!cfg.modResults.contents.includes('camera-view')) {
      // MediaPipe já existe mas camera-view pode faltar
      cfg.modResults.contents = cfg.modResults.contents.replace(
        /dependencies\s*\{/,
        `dependencies {\n    ${cameraxCore}\n    ${cameraxCam2}\n    ${cameraxLife}\n    ${cameraxView}`
      );
      console.log('[withPoseDetection] ✓ CameraX adicionado ao build.gradle');
    }

    // Garante Java 8+ para o MediaPipe
    if (!cfg.modResults.contents.includes('JavaVersion.VERSION_1_8')) {
      cfg.modResults.contents = cfg.modResults.contents.replace(
        /compileOptions\s*\{[^}]*\}/s,
        `compileOptions {
        sourceCompatibility JavaVersion.VERSION_1_8
        targetCompatibility JavaVersion.VERSION_1_8
    }`
      );
    }

    return cfg;
  });

  // 3. Adiciona repositório Maven Central no project-level build.gradle
  config = withProjectBuildGradle(config, (cfg) => {
    // MediaPipe está no Maven Central, que geralmente já está incluído
    // mas garantimos que está presente
    if (!cfg.modResults.contents.includes('mavenCentral()')) {
      cfg.modResults.contents = cfg.modResults.contents.replace(
        /repositories\s*\{/,
        'repositories {\n        mavenCentral()'
      );
      console.log('[withPoseDetection] ✓ mavenCentral() adicionado');
    }
    return cfg;
  });

  // 4. Registra o Package no MainApplication
  config = withMainApplication(config, (cfg) => {
    const content = cfg.modResults.contents;
    const importLine  = 'import com.acordapro.app.PoseDetectionPackage';
    const packageLine = 'packages.add(new PoseDetectionPackage())';

    let updated = content;
    if (!updated.includes('PoseDetectionPackage')) {
      updated = updated.replace(
        /^(import com\.facebook\.react\.ReactApplication)/m,
        `${importLine}\n$1`
      );
      updated = updated.replace(
        /PackageList\(this\)\.packages/,
        `PackageList(this).packages.also { it.add(PoseDetectionPackage()) }`
      );
      cfg.modResults.contents = updated;
      console.log('[withPoseDetection] ✓ PoseDetectionPackage registrado no MainApplication');
    }
    return cfg;
  });

  // 5. Adiciona permissão de internet (necessária para download do modelo)
  config = withDangerousMod(config, ['android', async (cfg) => {
    const { platformProjectRoot } = cfg.modRequest;
    const manifestPath = path.join(
      platformProjectRoot, 'app', 'src', 'main', 'AndroidManifest.xml'
    );
    if (!fs.existsSync(manifestPath)) return cfg;

    let manifest = fs.readFileSync(manifestPath, 'utf8');
    const internetPerm = '<uses-permission android:name="android.permission.INTERNET" />';
    if (!manifest.includes('android.permission.INTERNET')) {
      manifest = manifest.replace(
        /<manifest/,
        `<manifest\n    ${internetPerm}`
      );
      // Fallback: insere após a tag manifest
      if (!manifest.includes(internetPerm)) {
        manifest = manifest.replace(
          /(<manifest[^>]*>)/,
          `$1\n    ${internetPerm}`
        );
      }
      fs.writeFileSync(manifestPath, manifest);
      console.log('[withPoseDetection] ✓ INTERNET permission adicionada ao AndroidManifest');
    }
    return cfg;
  }]);

  return config;
};

// ─── Export ───────────────────────────────────────────────────────────────────

module.exports = function withPoseDetection(config) {
  config = withIosPoseDetection(config);
  config = withAndroidPoseDetection(config);
  return config;
};
