/**
 * withAppDelegateAlarmSound.js
 *
 * Modifica o AppDelegate.swift para iniciar o som do alarme customizado
 * IMEDIATAMENTE quando o app é ativado via AcordaProStopIntent.
 *
 * O som é iniciado antes do React Native carregar, garantindo que
 * o usuário ouça o alarme assim que deslizar para parar no lock screen.
 */

const { withDangerousMod } = require('@expo/config-plugins');
const path = require('path');
const fs = require('fs');

module.exports = function withAppDelegateAlarmSound(config) {
  return withDangerousMod(config, [
    'ios',
    async (cfg) => {
      const { projectName, platformProjectRoot } = cfg.modRequest;
      const appDelegatePath = path.join(platformProjectRoot, projectName, 'AppDelegate.swift');

      if (!fs.existsSync(appDelegatePath)) {
        console.warn('[withAppDelegateAlarmSound] AppDelegate.swift não encontrado');
        return cfg;
      }

      let content = fs.readFileSync(appDelegatePath, 'utf8');

      // Verifica se já foi modificado
      if (content.includes('AcordaProAlarmSound')) {
        console.log('[withAppDelegateAlarmSound] ✓ AppDelegate já modificado');
        return cfg;
      }

      // Adiciona import AVFoundation se não existir
      if (!content.includes('import AVFoundation')) {
        content = content.replace(
          'import UIKit',
          'import UIKit\nimport AVFoundation'
        );
      }

      // Usa NotificationCenter em vez de override para compatibilidade com EXAppDelegateWrapper
      const soundStartCode = `
  // MARK: — AcordaProAlarmSound
  // Inicia o som do alarme customizado quando o app abre via AcordaProStopIntent
  // Usa NotificationCenter para compatibilidade com EXAppDelegateWrapper
  func setupAlarmSoundObserver() {
    NotificationCenter.default.addObserver(
      forName: UIApplication.didBecomeActiveNotification,
      object: nil,
      queue: .main
    ) { _ in
      NSLog("[ACORDAPRO_LIFECYCLE] app foreground (didBecomeActive)")
      AcordaProAlarmSoundOnActivate.startIfPending()
    }
    NotificationCenter.default.addObserver(
      forName: UIApplication.didEnterBackgroundNotification,
      object: nil,
      queue: .main
    ) { _ in
      NSLog("[ACORDAPRO_LIFECYCLE] app background (didEnterBackground)")
    }
    // Quando o usuário fecha o app pelo multitarefa com o alarme tocando,
    // reagenda via AlarmKit para o sistema continuar tocando o alarme
    NotificationCenter.default.addObserver(
      forName: UIApplication.willTerminateNotification,
      object: nil,
      queue: .main
    ) { _ in
      NSLog("[ACORDAPRO_LIFECYCLE] app willTerminate — verificando alarme ativo")
      AcordaProAlarmSoundOnActivate.rescheduleIfAlarmActive()
    }
  }
`;

      // Insere antes do último }
      const lastBraceIndex = content.lastIndexOf('}');
      if (lastBraceIndex !== -1) {
        content = content.substring(0, lastBraceIndex) + soundStartCode + content.substring(lastBraceIndex);
      }

      // Adiciona chamada setupAlarmSoundObserver no didFinishLaunchingWithOptions
      if (content.includes('didFinishLaunchingWithOptions')) {
        content = content.replace(
          'return super.application(app, didFinishLaunchingWithOptions: launchOptions)',
          'setupAlarmSoundObserver()\n    return super.application(app, didFinishLaunchingWithOptions: launchOptions)'
        );
      }

      fs.writeFileSync(appDelegatePath, content, 'utf8');
      console.log('[withAppDelegateAlarmSound] ✓ AppDelegate modificado');

      // NÃO cria AcordaProAlarmSoundOnActivate.swift separado
      // — a classe agora está em AcordaProAlarmModule.swift
      console.log('[withAppDelegateAlarmSound] ✓ Classe AcordaProAlarmSoundOnActivate em AcordaProAlarmModule.swift');

      return cfg;
    },
  ]);
};
