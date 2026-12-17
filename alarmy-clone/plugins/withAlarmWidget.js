/**
 * withAlarmWidget.js
 *
 * Expo Config Plugin que adiciona a Widget Extension para o AlarmKit.
 *
 * O AlarmKit REQUER um Widget Extension registrado para exibir o stopButton
 * customizado (botão laranja de missão) na lock screen. Sem esta extensão,
 * o iOS ignora completamente o stopButton e exibe apenas a UI padrão.
 */

const {
  withXcodeProject,
  withDangerousMod,
  IOSConfig,
} = require('@expo/config-plugins');
const path = require('path');
const fs = require('fs');

const WIDGET_SOURCE_DIR  = path.join(__dirname, '..', 'modules', 'alarm-widget');
const WIDGET_TARGET_NAME = 'AcordaProAlarmWidget';
const WIDGET_BUNDLE_ID   = 'com.acordapro.app.alarmwidget';

const WIDGET_FILES = [
  'AcordaProAlarmWidget.swift',
  'AcordaProAlarmWidgetBundle.swift',
];

// ── helpers para acessar seções do xcodeproj via hash direto ──────────────────
function section(project, name) {
  if (!project.hash.project.objects[name]) {
    project.hash.project.objects[name] = {};
  }
  return project.hash.project.objects[name];
}

// ── 1. Copia arquivos da extensão ─────────────────────────────────────────────
const withCopyWidgetFiles = (config) =>
  withDangerousMod(config, [
    'ios',
    async (cfg) => {
      const { platformProjectRoot } = cfg.modRequest;
      const destDir = path.join(platformProjectRoot, WIDGET_TARGET_NAME);

      if (!fs.existsSync(destDir)) {
        fs.mkdirSync(destDir, { recursive: true });
        console.log(`[withAlarmWidget] ✓ Criado diretório: ${WIDGET_TARGET_NAME}/`);
      }

      for (const fileName of WIDGET_FILES) {
        const src = path.join(WIDGET_SOURCE_DIR, fileName);
        if (!fs.existsSync(src)) {
          console.warn(`[withAlarmWidget] ⚠ Não encontrado: ${src}`);
          continue;
        }
        fs.copyFileSync(src, path.join(destDir, fileName));
        console.log(`[withAlarmWidget] ✓ Copied ${fileName}`);
      }

      // Info.plist da extensão
      const infoPlist = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleDevelopmentRegion</key>
  <string>$(DEVELOPMENT_LANGUAGE)</string>
  <key>CFBundleDisplayName</key>
  <string>AcordaProAlarmWidget</string>
  <key>CFBundleExecutable</key>
  <string>$(EXECUTABLE_NAME)</string>
  <key>CFBundleIdentifier</key>
  <string>$(PRODUCT_BUNDLE_IDENTIFIER)</string>
  <key>CFBundleInfoDictionaryVersion</key>
  <string>6.0</string>
  <key>CFBundleName</key>
  <string>$(PRODUCT_NAME)</string>
  <key>CFBundlePackageType</key>
  <string>XPC!</string>
  <key>CFBundleShortVersionString</key>
  <string>1.0</string>
  <key>CFBundleVersion</key>
  <string>1</string>
  <key>NSExtension</key>
  <dict>
    <key>NSExtensionPointIdentifier</key>
    <string>com.apple.widgetkit-extension</string>
  </dict>
</dict>
</plist>`;

      fs.writeFileSync(path.join(destDir, 'Info.plist'), infoPlist, 'utf8');
      console.log(`[withAlarmWidget] ✓ Info.plist escrito`);
      return cfg;
    },
  ]);

// ── 2. Adiciona target da extensão ao .xcodeproj ──────────────────────────────
const withWidgetTarget = (config) =>
  withXcodeProject(config, (cfg) => {
    const { modResults: project } = cfg;

    // ── seções via hash direto (evita métodos inexistentes) ──────────────────
    const fileRefs    = section(project, 'PBXFileReference');
    const buildFiles  = section(project, 'PBXBuildFile');
    const groups      = section(project, 'PBXGroup');
    const nativeTargets = section(project, 'PBXNativeTarget');
    const sourcePhases  = section(project, 'PBXSourcesBuildPhase');
    const resPhases     = section(project, 'PBXResourcesBuildPhase');
    const copyPhases    = section(project, 'PBXCopyFilesBuildPhase');
    const buildConfigs  = section(project, 'XCBuildConfiguration');
    const configLists   = section(project, 'XCConfigurationList');
    const proxies       = section(project, 'PBXContainerItemProxy');
    const depSection    = section(project, 'PBXTargetDependency');
    const projectObjs   = section(project, 'PBXProject');

    // Já existe?
    const alreadyExists = Object.values(nativeTargets).some(
      (t) => t && typeof t === 'object' &&
        String(t.name || '').replace(/"/g, '') === WIDGET_TARGET_NAME
    );
    if (alreadyExists) {
      console.log(`[withAlarmWidget] ✓ Target ${WIDGET_TARGET_NAME} já existe`);
      return cfg;
    }

    const gen = () => project.generateUuid();

    // UUIDs
    const widgetTargetUuid    = gen();
    const configListUuid      = gen();
    const debugConfigUuid     = gen();
    const releaseConfigUuid   = gen();
    const sourcePhaseUuid     = gen();
    const resPhaseUuid        = gen();
    const extProductRefUuid   = gen();

    // ── Build settings compartilhados ──
    const sharedSettings = {
      ALWAYS_SEARCH_USER_PATHS: 'NO',
      CODE_SIGN_STYLE: 'Automatic',
      CURRENT_PROJECT_VERSION: '1',
      GENERATE_INFOPLIST_FILE: 'NO',
      INFOPLIST_FILE: `"${WIDGET_TARGET_NAME}/Info.plist"`,
      IPHONEOS_DEPLOYMENT_TARGET: '26.0',
      LD_RUNPATH_SEARCH_PATHS: [
        '"$(inherited)"',
        '"@executable_path/Frameworks"',
        '"@executable_path/../../Frameworks"',
      ],
      OTHER_LDFLAGS: [
        '"$(inherited)"',
        '"-weak_framework"', '"AlarmKit"',
        '"-weak_framework"', '"WidgetKit"',
        '"-weak_framework"', '"AppIntents"',
      ],
      MARKETING_VERSION: '1.0',
      PRODUCT_BUNDLE_IDENTIFIER: `"${WIDGET_BUNDLE_ID}"`,
      PRODUCT_NAME: '"$(TARGET_NAME)"',
      SKIP_INSTALL: 'YES',
      SWIFT_EMIT_LOC_STRINGS: 'YES',
      SWIFT_VERSION: '5.0',
      TARGETED_DEVICE_FAMILY: '"1,2"',
    };

    // Debug config
    buildConfigs[debugConfigUuid] = {
      isa: 'XCBuildConfiguration',
      buildSettings: { ...sharedSettings, CLANG_ANALYZER_NONNULL: 'YES' },
      name: 'Debug',
    };
    buildConfigs[`${debugConfigUuid}_comment`] = 'Debug';

    // Release config
    buildConfigs[releaseConfigUuid] = {
      isa: 'XCBuildConfiguration',
      buildSettings: { ...sharedSettings },
      name: 'Release',
    };
    buildConfigs[`${releaseConfigUuid}_comment`] = 'Release';

    // Config list
    configLists[configListUuid] = {
      isa: 'XCConfigurationList',
      buildConfigurations: [
        { value: debugConfigUuid,   comment: 'Debug' },
        { value: releaseConfigUuid, comment: 'Release' },
      ],
      defaultConfigurationIsVisible: 0,
      defaultConfigurationName: 'Release',
    };
    configLists[`${configListUuid}_comment`] =
      `Build configuration list for PBXNativeTarget "${WIDGET_TARGET_NAME}"`;

    // ── Source files ──
    const sourceEntries = WIDGET_FILES.map((fileName) => {
      const fileRefUuid  = gen();
      const buildFileUuid = gen();

      fileRefs[fileRefUuid] = {
        isa: 'PBXFileReference',
        fileEncoding: 4,
        lastKnownFileType: 'sourcecode.swift',
        name: `"${fileName}"`,
        path: `"${WIDGET_TARGET_NAME}/${fileName}"`,
        sourceTree: '"<group>"',
      };
      fileRefs[`${fileRefUuid}_comment`] = fileName;

      buildFiles[buildFileUuid] = {
        isa: 'PBXBuildFile',
        fileRef: fileRefUuid,
        fileRef_comment: fileName,
      };
      buildFiles[`${buildFileUuid}_comment`] = `${fileName} in Sources`;

      return { fileRefUuid, buildFileEntry: { value: buildFileUuid, comment: `${fileName} in Sources` } };
    });

    // Sources phase
    sourcePhases[sourcePhaseUuid] = {
      isa: 'PBXSourcesBuildPhase',
      buildActionMask: 2147483647,
      files: sourceEntries.map(e => e.buildFileEntry),
      runOnlyForDeploymentPostprocessing: 0,
    };
    sourcePhases[`${sourcePhaseUuid}_comment`] = 'Sources';

    // Resources phase
    resPhases[resPhaseUuid] = {
      isa: 'PBXResourcesBuildPhase',
      buildActionMask: 2147483647,
      files: [],
      runOnlyForDeploymentPostprocessing: 0,
    };
    resPhases[`${resPhaseUuid}_comment`] = 'Resources';

    // Produto .appex
    fileRefs[extProductRefUuid] = {
      isa: 'PBXFileReference',
      explicitFileType: '"wrapper.app-extension"',
      includeInIndex: 0,
      path: `"${WIDGET_TARGET_NAME}.appex"`,
      sourceTree: 'BUILT_PRODUCTS_DIR',
    };
    fileRefs[`${extProductRefUuid}_comment`] = `${WIDGET_TARGET_NAME}.appex`;

    // Native target
    nativeTargets[widgetTargetUuid] = {
      isa: 'PBXNativeTarget',
      buildConfigurationList: configListUuid,
      buildConfigurationList_comment:
        `Build configuration list for PBXNativeTarget "${WIDGET_TARGET_NAME}"`,
      buildPhases: [
        { value: sourcePhaseUuid, comment: 'Sources' },
        { value: resPhaseUuid,    comment: 'Resources' },
      ],
      buildRules: [],
      dependencies: [],
      name: `"${WIDGET_TARGET_NAME}"`,
      productName: `"${WIDGET_TARGET_NAME}"`,
      productReference: extProductRefUuid,
      productReference_comment: `${WIDGET_TARGET_NAME}.appex`,
      productType: '"com.apple.product-type.app-extension"',
    };
    nativeTargets[`${widgetTargetUuid}_comment`] = WIDGET_TARGET_NAME;

    // Adiciona ao projeto
    const projectKey = Object.keys(projectObjs).find(k => !k.endsWith('_comment'));
    if (projectKey) {
      if (!projectObjs[projectKey].targets) projectObjs[projectKey].targets = [];
      projectObjs[projectKey].targets.push({ value: widgetTargetUuid, comment: WIDGET_TARGET_NAME });
    }

    // Grupo no navegador de projeto
    const groupUuid = gen();
    groups[groupUuid] = {
      isa: 'PBXGroup',
      children: sourceEntries.map(e => {
        const fileName = WIDGET_FILES[sourceEntries.indexOf(e)];
        return { value: e.fileRefUuid, comment: fileName };
      }),
      name: `"${WIDGET_TARGET_NAME}"`,
      sourceTree: '"<group>"',
    };
    groups[`${groupUuid}_comment`] = WIDGET_TARGET_NAME;

    // Adiciona grupo ao mainGroup
    const mainGroupKey = projectObjs[projectKey]?.mainGroup;
    if (mainGroupKey && groups[mainGroupKey]) {
      groups[mainGroupKey].children = groups[mainGroupKey].children || [];
      groups[mainGroupKey].children.push({ value: groupUuid, comment: WIDGET_TARGET_NAME });
    }

    // ── Embed Foundation Extensions no app target ──
    const signableTargets = IOSConfig.Target.findSignableTargets(project);
    if (signableTargets.length > 0) {
      const appTargetUuid = signableTargets[0].uuid;
      const appTarget     = nativeTargets[appTargetUuid];

      const embedPhaseUuid     = gen();
      const embedBuildFileUuid = gen();

      buildFiles[embedBuildFileUuid] = {
        isa: 'PBXBuildFile',
        fileRef: extProductRefUuid,
        fileRef_comment: `${WIDGET_TARGET_NAME}.appex`,
        settings: { ATTRIBUTES: ['RemoveHeadersOnCopy'] },
      };
      buildFiles[`${embedBuildFileUuid}_comment`] =
        `${WIDGET_TARGET_NAME}.appex in Embed Foundation Extensions`;

      copyPhases[embedPhaseUuid] = {
        isa: 'PBXCopyFilesBuildPhase',
        buildActionMask: 2147483647,
        dstPath: '""',
        dstSubfolderSpec: 13,
        files: [{
          value: embedBuildFileUuid,
          comment: `${WIDGET_TARGET_NAME}.appex in Embed Foundation Extensions`,
        }],
        name: '"Embed Foundation Extensions"',
        runOnlyForDeploymentPostprocessing: 0,
      };
      copyPhases[`${embedPhaseUuid}_comment`] = 'Embed Foundation Extensions';

      if (appTarget?.buildPhases) {
        appTarget.buildPhases.push({ value: embedPhaseUuid, comment: 'Embed Foundation Extensions' });
      }

      // Dependência app → widget
      const depUuid   = gen();
      const proxyUuid = gen();

      proxies[proxyUuid] = {
        isa: 'PBXContainerItemProxy',
        containerPortal: projectKey,
        containerPortal_comment: 'Project object',
        proxyType: 1,
        remoteGlobalIDString: widgetTargetUuid,
        remoteInfo: `"${WIDGET_TARGET_NAME}"`,
      };

      depSection[depUuid] = {
        isa: 'PBXTargetDependency',
        target: widgetTargetUuid,
        target_comment: WIDGET_TARGET_NAME,
        targetProxy: proxyUuid,
        targetProxy_comment: 'PBXContainerItemProxy',
      };

      if (appTarget?.dependencies) {
        appTarget.dependencies.push({ value: depUuid, comment: 'PBXTargetDependency' });
      }
    }

    console.log(`[withAlarmWidget] ✓ Target ${WIDGET_TARGET_NAME} adicionado`);
    return cfg;
  });

// ── Export ────────────────────────────────────────────────────────────────────
module.exports = function withAlarmWidget(config) {
  config = withCopyWidgetFiles(config);
  config = withWidgetTarget(config);
  return config;
};
