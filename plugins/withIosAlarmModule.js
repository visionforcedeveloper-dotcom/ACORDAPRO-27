const {
  withXcodeProject,
  withDangerousMod,
  IOSConfig,
} = require('@expo/config-plugins');
const path = require('path');
const fs   = require('fs');

const SOURCE_DIR = path.join(__dirname, '..', 'modules', 'ios-alarm');
const SOUNDS_DIR = path.join(__dirname, '..', 'assets', 'sons');

const SWIFT_FILES = [
  'AcordaProAlarmModule.swift',
  'AcordaProAlarmModuleBridge.m',
  // Atenção: AcordaProAlarmAttributes.swift e AcordaProAlarmIntents.swift
  // foram esvaziados (deprecated) — não registrar como source files.
];

// Arquivo de strings necessário para o AlarmKit resolver textos dos botões
// na lock screen — o AlarmKit usa LocalizedStringResource com chave e
// busca o valor em Localizable.strings do bundle em tempo de disparo.
const STRINGS_FILES = [
  'Localizable.strings',
];

const CAF_SOUNDS = [
  'alarm.caf',
  'alarme.caf',
  'alarm_clock_short.caf',   // alarm_clock usa este fallback (sem alarm_clock.caf)
  'alerta_perigo.caf',
  'bagunca_alarmes.caf',
  'batidas.caf',
  'despertador_americano.caf',
  'funny_alarme.caf',
  'perigo.caf',
  'sirene.caf',
  'silent.caf',
  // Sons com nomes normalizados (espaços → hífens)
  'Aarme-de-Relogio.caf',
  'Alarme-Apito.caf',
  'Alarme-Digital.caf',
  'Alarme-Louco.caf',
  'Buzina-de-carro.caf',
  'Galinha.caf',
  'Trompete-01.caf',
  'Trompete-02.caf',
  'SOM-DO-GALO.caf',
  'SOM-DO-GALO-02.caf',
];

// Estes arquivos foram consolidados dentro de AcordaProAlarmModule.swift.
// São removidos do projeto iOS para evitar redeclaração de tipos.
const STALE_FILES = [
  'AcordaProAlarmAttributes.swift',
  'AcordaProAlarmIntents.swift',
];

// ── 1. Copia arquivos Swift + .caf para ios/<ProjectName>/ ────────────────────
const withCopyFiles = (config) =>
  withDangerousMod(config, [
    'ios',
    async (cfg) => {
      const { projectName, platformProjectRoot } = cfg.modRequest;
      const destDir = path.join(platformProjectRoot, projectName);

      if (!fs.existsSync(destDir)) fs.mkdirSync(destDir, { recursive: true });

      // Remove arquivos antigos
      for (const f of STALE_FILES) {
        const p = path.join(destDir, f);
        if (fs.existsSync(p)) { fs.unlinkSync(p); console.log(`[withIosAlarmModule] ✓ Removed: ${f}`); }
      }

      // Copia Swift/ObjC
      for (const f of SWIFT_FILES) {
        const src = path.join(SOURCE_DIR, f);
        if (!fs.existsSync(src)) throw new Error(`[withIosAlarmModule] Not found: ${src}`);
        fs.copyFileSync(src, path.join(destDir, f));
        console.log(`[withIosAlarmModule] ✓ Copied ${f}`);
      }

      // Copia Localizable.strings (necessário para AlarmKit resolver textos dos botões)
      for (const f of STRINGS_FILES) {
        const src = path.join(SOURCE_DIR, f);
        if (!fs.existsSync(src)) { console.warn(`[withIosAlarmModule] ⚠ Not found: ${f}`); continue; }
        fs.copyFileSync(src, path.join(destDir, f));
        console.log(`[withIosAlarmModule] ✓ Copied ${f}`);
      }

      // Copia .caf
      for (const f of CAF_SOUNDS) {
        const src = path.join(SOUNDS_DIR, f);
        if (!fs.existsSync(src)) { console.warn(`[withIosAlarmModule] ⚠ Not found: ${f}`); continue; }
        fs.copyFileSync(src, path.join(destDir, f));
        console.log(`[withIosAlarmModule] ✓ Copied ${f}`);
      }

      return cfg;
    },
  ]);

// ── 2. Registra arquivos no .xcodeproj ────────────────────────────────────────
const withRegisterFiles = (config) =>
  withXcodeProject(config, (cfg) => {
    const { modResults: project, modRequest } = cfg;
    const { projectName } = modRequest;

    const signableTargets = IOSConfig.Target.findSignableTargets(project);
    if (!signableTargets.length) throw new Error('[withIosAlarmModule] No iOS target found.');
    const targetUuid = signableTargets[0].uuid;

    const fileRefs = project.pbxFileReferenceSection() || {};

    const isRegistered = (fileName) =>
      Object.values(fileRefs).some(
        (ref) => ref && typeof ref === 'object' &&
          (String(ref.path || '').replace(/"/g, '') === fileName ||
           String(ref.name || '').replace(/"/g, '') === fileName)
      );

    // Registra Swift/ObjC como source files
    for (const fileName of SWIFT_FILES) {
      if (isRegistered(fileName)) { console.log(`[withIosAlarmModule] ✓ Already registered: ${fileName}`); continue; }
      IOSConfig.XcodeUtils.addBuildSourceFileToGroup({
        filepath: `${projectName}/${fileName}`,
        groupName: projectName,
        project,
        targetUuid,
        verbose: false,
      });
      console.log(`[withIosAlarmModule] ✓ Registered source: ${fileName}`);
    }

    // Registra Localizable.strings como resource file (Copy Bundle Resources)
    const allResourceFiles = [...CAF_SOUNDS, ...STRINGS_FILES];

    // Registra .caf e .strings como resource files (Copy Bundle Resources)
    for (const fileName of allResourceFiles) {
      if (isRegistered(fileName)) { console.log(`[withIosAlarmModule] ✓ Already registered: ${fileName}`); continue; }

      // lastKnownFileType diferente por extensão
      const isCaf     = fileName.endsWith('.caf');
      const isStrings = fileName.endsWith('.strings');
      const fileType  = isCaf     ? '"audio.aiff-core"'
                      : isStrings ? '"text.plist.strings"'
                      : '"file"';

      // Adiciona file reference
      const fileRefUuid = project.generateUuid();
      project.pbxFileReferenceSection()[fileRefUuid] = {
        isa: 'PBXFileReference',
        fileEncoding: 4,
        lastKnownFileType: fileType,
        name: `"${fileName}"`,
        path: `"${projectName}/${fileName}"`,
        sourceTree: '"<group>"',
      };
      project.pbxFileReferenceSection()[`${fileRefUuid}_comment`] = fileName;

      // Adiciona ao grupo principal via hash.project.objects
      const groups = project.hash.project.objects['PBXGroup'] || {};
      const groupKey = Object.keys(groups).find(k =>
        !k.endsWith('_comment') &&
        groups[k] &&
        String(groups[k].name || groups[k].path || '').replace(/"/g, '') === projectName
      );
      if (groupKey) {
        groups[groupKey].children = groups[groupKey].children || [];
        groups[groupKey].children.push({ value: fileRefUuid, comment: fileName });
      }

      // Adiciona ao Copy Bundle Resources do target
      const buildFileUuid = project.generateUuid();
      project.pbxBuildFileSection()[buildFileUuid] = {
        isa: 'PBXBuildFile',
        fileRef: fileRefUuid,
        fileRef_comment: fileName,
      };
      project.pbxBuildFileSection()[`${buildFileUuid}_comment`] = `${fileName} in Resources`;

      const resourcePhase = project.pbxResourcesBuildPhaseObj(targetUuid);
      if (resourcePhase) {
        resourcePhase.files = resourcePhase.files || [];
        resourcePhase.files.push({ value: buildFileUuid, comment: `${fileName} in Resources` });
      }

      console.log(`[withIosAlarmModule] ✓ Registered resource: ${fileName}`);
    }

    return cfg;
  });

// ── 3. Swift settings + bridging header ──────────────────────────────────────
const withSwiftSettings = (config) =>
  withXcodeProject(config, (cfg) => {
    const { modResults: project, modRequest } = cfg;
    const { projectName } = modRequest;
    const buildConfigs = project.pbxXCBuildConfigurationSection();
    let changed = 0;
    for (const [key, bc] of Object.entries(buildConfigs)) {
      if (key.endsWith('_comment') || !bc?.buildSettings) continue;
      const bs = bc.buildSettings;
      if (!bs['SWIFT_VERSION']) { bs['SWIFT_VERSION'] = '5.0'; changed++; }
      if (!bs['SWIFT_OBJC_BRIDGING_HEADER']) {
        bs['SWIFT_OBJC_BRIDGING_HEADER'] = `"${projectName}/${projectName}-Bridging-Header.h"`;
        changed++;
      }
      if (bs['HEADER_SEARCH_PATHS']) {
        const existing = Array.isArray(bs['HEADER_SEARCH_PATHS']) ? bs['HEADER_SEARCH_PATHS'] : [bs['HEADER_SEARCH_PATHS']];
        if (!existing.some(p => String(p).includes('React'))) {
          bs['HEADER_SEARCH_PATHS'] = [...existing, '"$(PODS_ROOT)/Headers/Public/React-Core"'];
          changed++;
        }
      }
    }
    if (changed > 0) console.log(`[withIosAlarmModule] ✓ Swift settings updated: ${changed}`);
    return cfg;
  });

// ── 4. Bridging header ───────────────────────────────────────────────────────
const withBridgingHeader = (config) =>
  withDangerousMod(config, [
    'ios',
    async (cfg) => {
      const { projectName, platformProjectRoot } = cfg.modRequest;
      const headerPath = path.join(platformProjectRoot, projectName, `${projectName}-Bridging-Header.h`);
      if (!fs.existsSync(headerPath)) {
        fs.writeFileSync(headerPath, [
          `//  ${projectName}-Bridging-Header.h`, '//  Gerado por withIosAlarmModule.', '',
          '#import <React/RCTBridgeModule.h>', '#import <React/RCTEventEmitter.h>', '',
        ].join('\n'), 'utf8');
        console.log('[withIosAlarmModule] ✓ Bridging header criado');
      } else {
        let content = fs.readFileSync(headerPath, 'utf8');
        let changed = false;
        if (!content.includes('RCTBridgeModule')) { content += '\n#import <React/RCTBridgeModule.h>\n'; changed = true; }
        if (!content.includes('RCTEventEmitter')) { content += '#import <React/RCTEventEmitter.h>\n'; changed = true; }
        if (changed) { fs.writeFileSync(headerPath, content, 'utf8'); console.log('[withIosAlarmModule] ✓ Bridging header atualizado'); }
      }
      return cfg;
    },
  ]);

// ── 5. Weak frameworks ────────────────────────────────────────────────────────
const withAlarmKitLinker = (config) =>
  withXcodeProject(config, (cfg) => {
    const { modResults: project } = cfg;
    const buildConfigs = project.pbxXCBuildConfigurationSection();
    const FRAMEWORKS = ['AlarmKit', 'AppIntents', 'ActivityKit'];
    for (const [key, bc] of Object.entries(buildConfigs)) {
      if (key.endsWith('_comment') || !bc?.buildSettings) continue;
      const bs = bc.buildSettings;
      if (!bs['SDKROOT']) continue;
      const existing = bs['OTHER_LDFLAGS'];
      const str = JSON.stringify(existing || '');
      let flags = Array.isArray(existing) ? [...existing]
        : (typeof existing === 'string' && existing.trim() ? [existing] : ['"$(inherited)"']);
      let changed = false;
      for (const fw of FRAMEWORKS) {
        if (!str.includes(fw)) { flags = [...flags, '"-weak_framework"', `"${fw}"`]; changed = true; }
      }
      if (changed) bs['OTHER_LDFLAGS'] = flags;
    }
    console.log('[withIosAlarmModule] ✓ Weak frameworks adicionados');
    return cfg;
  });

// ── Export ────────────────────────────────────────────────────────────────────
module.exports = function withIosAlarmModule(config) {
  config = withCopyFiles(config);
  config = withRegisterFiles(config);
  config = withSwiftSettings(config);
  config = withBridgingHeader(config);
  config = withAlarmKitLinker(config);
  return config;
};
