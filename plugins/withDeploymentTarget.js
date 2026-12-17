// plugins/withDeploymentTarget.js
//
// Força o IPHONEOS_DEPLOYMENT_TARGET em todos os pods via post_install hook.
// Necessário porque expo-build-properties não aplica corretamente em todos
// os pods com Expo SDK 54 + precompiled React Native (XCFrameworks).

const { withDangerousMod } = require('@expo/config-plugins');
const path = require('path');
const fs   = require('fs');

const MIN_TARGET = '16.0';

module.exports = function withDeploymentTarget(config) {
  return withDangerousMod(config, [
    'ios',
    async (cfg) => {
      const podfilePath = path.join(cfg.modRequest.platformProjectRoot, 'Podfile');

      if (!fs.existsSync(podfilePath)) {
        console.warn('[withDeploymentTarget] Podfile not found');
        return cfg;
      }

      let podfile = fs.readFileSync(podfilePath, 'utf8');

      // Verifica se o patch já foi aplicado
      if (podfile.includes('withDeploymentTarget')) {
        console.log('[withDeploymentTarget] Already patched');
        return cfg;
      }

      // Adiciona post_install hook para forçar deployment target em todos os pods
      const postInstallPatch = `
# withDeploymentTarget — força IPHONEOS_DEPLOYMENT_TARGET em todos os pods
post_install do |installer|
  installer.pods_project.targets.each do |target|
    target.build_configurations.each do |config|
      current = config.build_settings['IPHONEOS_DEPLOYMENT_TARGET']
      if current.nil? || current.to_f < ${MIN_TARGET}.to_f
        config.build_settings['IPHONEOS_DEPLOYMENT_TARGET'] = '${MIN_TARGET}'
      end
    end
  end
end
`;

      // Tenta adicionar antes do último 'end' do Podfile
      if (podfile.includes('post_install do |installer|')) {
        // Já existe post_install — injeta dentro do bloco existente
        podfile = podfile.replace(
          /post_install do \|installer\|([\s\S]*?)end(\s*)$/m,
          (match, body, trailing) => {
            if (body.includes('IPHONEOS_DEPLOYMENT_TARGET')) return match; // já tem
            return `post_install do |installer|${body}
  # withDeploymentTarget
  installer.pods_project.targets.each do |target|
    target.build_configurations.each do |config|
      current = config.build_settings['IPHONEOS_DEPLOYMENT_TARGET']
      if current.nil? || current.to_f < ${MIN_TARGET}.to_f
        config.build_settings['IPHONEOS_DEPLOYMENT_TARGET'] = '${MIN_TARGET}'
      end
    end
  end
end${trailing}`;
          }
        );
      } else {
        // Não existe — adiciona no final
        podfile = podfile.trimEnd() + '\n' + postInstallPatch;
      }

      fs.writeFileSync(podfilePath, podfile, 'utf8');
      console.log(`[withDeploymentTarget] Set IPHONEOS_DEPLOYMENT_TARGET >= ${MIN_TARGET} for all pods`);
      return cfg;
    },
  ]);
};
