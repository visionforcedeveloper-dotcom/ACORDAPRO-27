import Foundation
import UserNotifications
import AVFoundation
import SwiftUI
import UIKit

// ─────────────────────────────────────────────────────────────────────────────
// AcordaProPersistentPlayer
//
// ÚNICO responsável pelo áudio do alarme no AcordaPro.
// Mantém o áudio tocando mesmo após o AlarmKit encerrar seu som nativo.
// Para APENAS quando a missão for concluída (stopAlarmAudio).
// ─────────────────────────────────────────────────────────────────────────────

class AcordaProPersistentPlayer: NSObject, AVAudioPlayerDelegate {
    static let shared = AcordaProPersistentPlayer()
    var player: AVAudioPlayer?
    private var silentPlayer: AVAudioPlayer?
    private let session = AVAudioSession.sharedInstance()
    private var currentSoundId: String?
    private var shouldStopPermanently = false
    /// Volume configurado pelo usuário (0.0 – 1.0). Persiste enquanto o player estiver ativo.
    var configuredVolume: Float = 1.0

    var isPlaying: Bool { player?.isPlaying == true }

    /// Aplica volume ao player ativo (chamado pelo setAlarmVolume do módulo RCT).
    func applyVolume(_ volume: Float) {
        let clamped = max(0.0, min(1.0, volume))
        configuredVolume = clamped
        player?.volume = clamped
    }

    // MARK: — Silent loop (mantém processo vivo antes do alarme disparar)

    func startSilentLoop() {
        guard silentPlayer == nil || silentPlayer?.isPlaying == false else { return }
        do {
            try session.setCategory(.playback, mode: .default, options: [.mixWithOthers])
            try session.setActive(true)
        } catch {
            NSLog("[ACORDAPRO_AUDIO] silentLoop setActive ERRO: %@", error.localizedDescription)
        }
        guard let url = Bundle.main.url(forResource: "silent", withExtension: "caf") else {
            NSLog("[ACORDAPRO_AUDIO] silentLoop — silent.caf não encontrado")
            return
        }
        do {
            silentPlayer = try AVAudioPlayer(contentsOf: url)
            silentPlayer?.numberOfLoops = -1
            silentPlayer?.volume = 0.0
            silentPlayer?.prepareToPlay()
            silentPlayer?.play()
            NSLog("[ACORDAPRO_AUDIO] silentLoop iniciado isPlaying=%d",
                  silentPlayer?.isPlaying == true ? 1 : 0)
        } catch {
            NSLog("[ACORDAPRO_AUDIO] silentLoop ERRO: %@", error.localizedDescription)
        }
    }

    func stopSilentLoop() {
        silentPlayer?.stop()
        silentPlayer = nil
        NSLog("[ACORDAPRO_AUDIO] silentLoop parado")
    }

    // MARK: — prepareAlarmAudio

    func prepareAlarmAudio(soundId: String) {
        do {
            try session.setCategory(.playback, mode: .default, options: [.mixWithOthers])
            try session.setActive(true)
            NSLog("[ACORDAPRO_AUDIO] prepareAlarmAudio OK — soundId=%@", soundId)
        } catch {
            NSLog("[ACORDAPRO_AUDIO] prepareAlarmAudio ERRO: %@", error.localizedDescription)
        }
    }

    // MARK: — startAlarmAudio (idempotente)

    private var currentLoop: Bool = true

    func startAlarmAudio(soundId: String, volume: Float = 1.0, loop: Bool = true) {
        shouldStopPermanently = false
        configuredVolume = max(0.0, min(1.0, volume))
        NSLog("[ACORDAPRO_AUDIO] startAlarmAudio — soundId=%@ loop=%d volume=%.2f isPlaying=%d",
              soundId, loop ? 1 : 0, configuredVolume, isPlaying ? 1 : 0)
        // Idempotente: pula recriação só se mesmo som E mesmo modo loop
        if isPlaying && currentSoundId == soundId && currentLoop == loop {
            player?.volume = configuredVolume
            NSLog("[ACORDAPRO_AUDIO] já tocando '%@' loop=%d — ajustando volume=%.2f", soundId, loop ? 1 : 0, configuredVolume)
            return
        }
        currentLoop = loop
        stopSilentLoop()
        startInternal(soundId: soundId, loop: loop)
    }

    func start(soundId: String) { startAlarmAudio(soundId: soundId, loop: true) }

    // MARK: — stopAlarmAudio (permanente — só após missão concluída)

    func stopAlarmAudio() {
        NSLog("[ACORDAPRO_AUDIO] stopAlarmAudio — PERMANENTE")
        shouldStopPermanently = true
        currentSoundId = nil
        stopSilentLoop()
        player?.stop()
        player = nil
        NotificationCenter.default.removeObserver(self,
            name: AVAudioSession.interruptionNotification, object: nil)
        NotificationCenter.default.removeObserver(self,
            name: AVAudioSession.routeChangeNotification, object: nil)
        try? session.setActive(false, options: .notifyOthersOnDeactivation)
        UserDefaults.standard.removeObject(forKey: "AcordaPro_keepSoundPlaying")
        UserDefaults.standard.synchronize()
        NSLog("[ACORDAPRO_AUDIO] stopAlarmAudio — player parado, sessão desativada")
    }

    func stop() { stopAlarmAudio() }

    // MARK: — Reafirma sessão após câmera/microfone interromperem

    /// Chamado pela MissionScreen quando a câmera é aberta.
    /// Reativa a sessão .playback e força volume máximo — durante a missão
    /// o alarme deve tocar sempre no máximo independente do volume configurado.
    func reaffirmAudioSession() {
        guard isPlaying, let sid = currentSoundId, !shouldStopPermanently else { return }
        NSLog("[ACORDAPRO_AUDIO] reaffirmAudioSession — sid=%@", sid)
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.3) { [weak self] in
            guard let self = self, !self.shouldStopPermanently else { return }
            do {
                try self.session.setCategory(.playback, mode: .default, options: [])
                try self.session.setActive(true, options: [])
            } catch {
                NSLog("[ACORDAPRO_AUDIO] reaffirmAudioSession setActive ERRO: %@", error.localizedDescription)
            }
            // Durante a missão: força sempre volume máximo
            self.player?.volume = 1.0
            if self.player?.isPlaying == false {
                self.player?.play()
                NSLog("[ACORDAPRO_AUDIO] reaffirmAudioSession — retomou play vol=1.0")
            }
        }
    }

    // MARK: — AVAudioPlayerDelegate

    func audioPlayerDidFinishPlaying(_ player: AVAudioPlayer, successfully flag: Bool) {
        guard !shouldStopPermanently, let sid = currentSoundId else { return }
        // Só relança se estava em modo loop
        guard currentLoop else { return }
        NSLog("[ACORDAPRO_AUDIO] audioPlayerDidFinishPlaying — reiniciando: %@", sid)
        startInternal(soundId: sid, loop: true)
    }

    // MARK: — Internal

    private func startInternal(soundId: String, loop: Bool = true) {
        NSLog("[ACORDAPRO_AUDIO] startInternal — soundId=%@ loop=%d", soundId, loop ? 1 : 0)
        do {
            // Categoria .playback com prioridade máxima e sem ducking.
            // options: [] significa que NÃO cede volume para outras apps/câmera.
            // interruptionModeIOS: .doNotMix garante que a câmera não baixe o volume.
            try session.setCategory(.playback, mode: .default, options: [])
            try session.setPreferredIOBufferDuration(0.005)
            try session.setActive(true, options: [])
        } catch {
            NSLog("[ACORDAPRO_AUDIO] AVAudioSession ERRO: %@", error.localizedDescription)
        }

        let fileName = soundFileNameFor(soundId: soundId)
        let url = Bundle.main.url(forResource: fileName, withExtension: nil)
               ?? Bundle.main.url(forResource: "alarm_clock_short", withExtension: "caf")
        guard let audioURL = url else {
            NSLog("[ACORDAPRO_AUDIO] ERRO — arquivo não encontrado: %@", fileName)
            return
        }

        do {
            player?.stop()
            player = try AVAudioPlayer(contentsOf: audioURL)
            player?.delegate = self
            player?.numberOfLoops = loop ? -1 : 0
            player?.volume = configuredVolume
            player?.prepareToPlay()
            let ok = player?.play() ?? false
            NSLog("[ACORDAPRO_AUDIO] play()=%d isPlaying=%d volume=%.2f",
                  ok ? 1 : 0, player?.isPlaying == true ? 1 : 0, configuredVolume)
            currentSoundId = soundId
        } catch {
            NSLog("[ACORDAPRO_AUDIO] AVAudioPlayer ERRO: %@", error.localizedDescription)
        }

        NotificationCenter.default.removeObserver(self,
            name: AVAudioSession.interruptionNotification, object: nil)
        NotificationCenter.default.removeObserver(self,
            name: AVAudioSession.routeChangeNotification, object: nil)
        NotificationCenter.default.addObserver(self,
            selector: #selector(handleAudioInterruption(_:)),
            name: AVAudioSession.interruptionNotification, object: nil)
        NotificationCenter.default.addObserver(self,
            selector: #selector(handleRouteChange(_:)),
            name: AVAudioSession.routeChangeNotification, object: nil)
    }

    // MARK: — Interruption / Route

    @objc private func handleAudioInterruption(_ notification: Notification) {
        guard let info = notification.userInfo,
              let typeValue = info[AVAudioSessionInterruptionTypeKey] as? UInt,
              let type = AVAudioSession.InterruptionType(rawValue: typeValue) else { return }
        if type == .ended, !shouldStopPermanently {
            NSLog("[ACORDAPRO_AUDIO] interruption ENDED — retomando")
            retryStartAudio(attempt: 0)
        }
    }

    @objc private func handleRouteChange(_ notification: Notification) {
        guard !shouldStopPermanently,
              let info = notification.userInfo,
              let reasonValue = info[AVAudioSessionRouteChangeReasonKey] as? UInt,
              let reason = AVAudioSession.RouteChangeReason(rawValue: reasonValue) else { return }
        switch reason {
        case .oldDeviceUnavailable, .categoryChange:
            NSLog("[ACORDAPRO_AUDIO] routeChange reason=%lu — retomando", reasonValue)
            retryStartAudio(attempt: 0)
        default: break
        }
    }

    private func retryStartAudio(attempt: Int) {
        guard !shouldStopPermanently, let sid = currentSoundId, attempt < 4 else { return }
        let delays: [Double] = [0.05, 0.15, 0.35, 0.75]
        DispatchQueue.main.asyncAfter(deadline: .now() + delays[attempt]) { [weak self] in
            guard let self, !self.shouldStopPermanently, let sid = self.currentSoundId else { return }
            if self.player?.isPlaying == true { return }
            NSLog("[ACORDAPRO_AUDIO] retryStartAudio attempt=%d", attempt)
            self.startInternal(soundId: sid, loop: self.currentLoop)
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.05) {
                if self.player?.isPlaying != true && !self.shouldStopPermanently {
                    self.retryStartAudio(attempt: attempt + 1)
                }
            }
        }
    }

    // MARK: — Sound file mapping

    func soundFileNameFor(soundId: String) -> String {
        switch soundId {
        case "alarm_clock_short":                             return "alarm_clock_short.caf"
        case "alarm_clock":                                   return "alarm_clock_short.caf"
        case "alarm":                                         return "alarm.caf"
        case "alarme":                                        return "alarme.caf"
        case "alerta_perigo":                                 return "alerta_perigo.caf"
        case "bagUnca_alarmes", "bagunca_alarmes":            return "bagunca_alarmes.caf"
        case "batidas":                                       return "batidas.caf"
        case "despertador_am", "despertador_americano":       return "despertador_americano.caf"
        case "funny_alarme":                                  return "funny_alarme.caf"
        case "perigo":                                        return "perigo.caf"
        case "sirene":                                        return "sirene.caf"
        case "galinha":                                       return "Galinha.caf"
        case "aarme_de_relogio":                              return "Aarme-de-Relogio.caf"
        case "alarme_apito":                                  return "Alarme-Apito.caf"
        case "alarme_digital":                                return "Alarme-Digital.caf"
        case "alarme_louco":                                  return "Alarme-Louco.caf"
        case "buzina_de_carro":                               return "Buzina-de-carro.caf"
        case "trompete_01":                                   return "Trompete-01.caf"
        case "trompete_02":                                   return "Trompete-02.caf"
        case "som_do_galo":                                   return "SOM-DO-GALO.caf"
        case "som_do_galo_02":                                return "SOM-DO-GALO-02.caf"
        default:                                              return "alarm_clock_short.caf"
        }
    }
}

// ─────────────────────────────────────────────────────────────────────────────
// Aliases para compatibilidade com AppDelegate
// ─────────────────────────────────────────────────────────────────────────────

typealias AcordaProSoundPlayer = AcordaProPersistentPlayer

class AcordaProAlarmSoundOnActivate: NSObject {

    static func startIfPending() {
        let ud = UserDefaults.standard
        guard let alarmId = ud.string(forKey: "AcordaPro_pendingAlarmId"),
              !alarmId.isEmpty else { return }

        // ── GUARDA: só toca se keepSoundPlaying está explicitamente verdadeiro
        // e se o alarme realmente existe no store (evita tocar alarmes velhos/cancelados)
        guard ud.bool(forKey: "AcordaPro_keepSoundPlaying") else {
            NSLog("[ACORDAPRO_LIFECYCLE] startIfPending — keepSoundPlaying=false, ignorando")
            return
        }

        let soundId = ud.string(forKey: "alarm_sound_\(alarmId)") ?? "alarm_clock_short"
        let savedVolume: Float = ud.object(forKey: "alarm_volume_\(alarmId)") != nil
            ? ud.float(forKey: "alarm_volume_\(alarmId)") : 1.0
        let clampedVolume = max(0.0, min(1.0, savedVolume))
        NSLog("[ACORDAPRO_LIFECYCLE] startIfPending — alarmId=%@ soundId=%@ volume=%.2f",
              alarmId, soundId, clampedVolume)
        AcordaProPersistentPlayer.shared.startAlarmAudio(soundId: soundId, volume: clampedVolume)
    }

    static func stop() {
        UserDefaults.standard.removeObject(forKey: "AcordaPro_keepSoundPlaying")
    }

    static func rescheduleIfAlarmActive() {
        let ud = UserDefaults.standard
        // Só reagenda se keepSoundPlaying está true E pendingAlarmId existe
        guard ud.bool(forKey: "AcordaPro_keepSoundPlaying"),
              let alarmId = ud.string(forKey: "AcordaPro_pendingAlarmId"),
              !alarmId.isEmpty else {
            NSLog("[ACORDAPRO_LIFECYCLE] rescheduleIfAlarmActive — nada a reagendar")
            return
        }

        // Verifica se o pendingAction é "stopped" ou "alerting" — não reagenda para outros estados
        let action = ud.string(forKey: "AcordaPro_pendingAction") ?? ""
        guard action == "stopped" || action == "alerting" else {
            NSLog("[ACORDAPRO_LIFECYCLE] rescheduleIfAlarmActive — action=%@ ignorado", action)
            return
        }

        // ── GUARDA CRÍTICA (bug 00:00): nunca reagenda um alarme que foi
        // desativado ou excluído (cancelAlarm seta alarm_enabled_<id> = false).
        // Se a chave não existir (alarme nunca persistido ou já removido),
        // também não reagenda — só reagenda se EXPLICITAMENTE true.
        guard ud.object(forKey: "alarm_enabled_\(alarmId)") != nil,
              ud.bool(forKey: "alarm_enabled_\(alarmId)") else {
            NSLog("[ACORDAPRO_LIFECYCLE] rescheduleIfAlarmActive — alarme %@ desativado/removido, ignorando", alarmId)
            ud.removeObject(forKey: "AcordaPro_pendingAlarmId")
            ud.removeObject(forKey: "AcordaPro_pendingAction")
            ud.removeObject(forKey: "AcordaPro_keepSoundPlaying")
            ud.synchronize()
            return
        }

        let soundId = ud.string(forKey: "alarm_sound_\(alarmId)") ?? "alarm_clock_short"
        let label   = ud.string(forKey: "alarm_label_\(alarmId)") ?? "AcordaPro"
        let mission = ud.string(forKey: "alarm_mission_\(alarmId)") ?? "none"
        NSLog("[ACORDAPRO_LIFECYCLE] rescheduleIfAlarmActive — alarmId=%@", alarmId)

        #if canImport(AlarmKit)
        if #available(iOS 26.0, *) {
            Task {
                await AcordaProAlarmSoundOnActivate.rescheduleViaAlarmKit(
                    alarmId: alarmId, soundId: soundId, label: label, mission: mission)
            }
        }
        #endif
    }

    #if canImport(AlarmKit)
    @available(iOS 26.0, *)
    private static func rescheduleViaAlarmKit(alarmId: String, soundId: String,
                                               label: String, mission: String) async {
        // ── GUARDA: não reagenda se keepSoundPlaying foi limpo enquanto aguardava ──
        let ud = UserDefaults.standard
        guard ud.bool(forKey: "AcordaPro_keepSoundPlaying") else {
            NSLog("[ACORDAPRO_LIFECYCLE] rescheduleViaAlarmKit — cancelado, keepSoundPlaying=false")
            return
        }

        // ── GUARDA CRÍTICA (bug 00:00): revalida de novo pois esta função é
        // assíncrona — o alarme pode ter sido desativado/excluído entre a
        // chamada de rescheduleIfAlarmActive() e a execução deste Task.
        guard ud.object(forKey: "alarm_enabled_\(alarmId)") != nil,
              ud.bool(forKey: "alarm_enabled_\(alarmId)") else {
            NSLog("[ACORDAPRO_LIFECYCLE] rescheduleViaAlarmKit — alarme %@ desativado/removido, cancelado", alarmId)
            return
        }

        NSLog("[ACORDAPRO_LIFECYCLE] rescheduleViaAlarmKit — reagendando em 5s alarmId=%@", alarmId)

        let (stopButton, tintColor) = buildAlarmButton(mission: mission)

        let rawLabel = label.isEmpty ? "AcordaPro" : label
        var alertPresentation = AlarmPresentation.Alert(
            title: LocalizedStringResource(stringLiteral: rawLabel),
            stopButton: stopButton
        )
        let presentation = AlarmPresentation(alert: alertPresentation)
        let metadata = AcordaProMeta(appAlarmId: alarmId, mission: mission)
        let attributes = AlarmAttributes<AcordaProMeta>(
            presentation: presentation,
            metadata: metadata,
            tintColor: tintColor
        )
        let cafName = AcordaProPersistentPlayer.shared.soundFileNameFor(soundId: soundId)
        let alarmSound: AlertConfiguration.AlertSound =
            Bundle.main.url(forResource: cafName, withExtension: nil) != nil
            ? .named(cafName) : .default

        let fireDate = Date().addingTimeInterval(5)
        let rescheduleId = "\(alarmId)_rescue"
        let uuid = UUID()
        UserDefaults.standard.set(uuid.uuidString, forKey: "AcordaPro_AlarmUUID_\(rescheduleId)")
        UserDefaults.standard.synchronize()

        let config = AlarmManager.AlarmConfiguration(
            countdownDuration: nil,
            schedule: .fixed(fireDate),
            attributes: attributes,
            stopIntent: AcordaProStopIntent(alarmId: alarmId),
            sound: alarmSound
        )
        do {
            let _ = try await AlarmManager.shared.schedule(id: uuid, configuration: config)
            NSLog("[ACORDAPRO_LIFECYCLE] rescheduleViaAlarmKit OK")
        } catch {
            NSLog("[ACORDAPRO_LIFECYCLE] rescheduleViaAlarmKit ERRO: %@", error.localizedDescription)
        }
    }
    #endif
}

// ─────────────────────────────────────────────────────────────────────────────
// Helpers — botão da lock screen (estilo Wayk)
//
// ABORDAGEM: strings literais em switch/case.
// LocalizedStringResource com literal string é resolvido em compile-time
// pelo Swift e funciona garantidamente com AlarmKit — sem depender de
// Localizable.strings em runtime.
// ─────────────────────────────────────────────────────────────────────────────

#if canImport(AlarmKit)

@available(iOS 26.0, *)
private func missionSystemImage(_ mission: String) -> String {
    switch mission {
    case "math":        return "function"
    case "memory":      return "brain.head.profile"
    case "shake":       return "iphone.radiowaves.left.and.right"
    case "squat":       return "figure.strengthtraining.traditional"
    case "photo":       return "camera.fill"
    case "write":       return "pencil"
    case "object_hunt": return "magnifyingglass"
    case "barcode":     return "barcode.viewfinder"
    default:            return "checkmark.circle.fill"
    }
}

/// Retorna (AlarmButton, tintColor) para a lock screen.
/// Cada case usa string LITERAL — compilado em tempo de build, não em runtime.
/// Isso garante que o AlarmKit exibe o texto correto na lock screen.
@available(iOS 26.0, *)
func buildAlarmButton(mission: String) -> (AlarmButton, Color) {
    let orange = Color(red: 1.0, green: 0.42, blue: 0.0)
    let red    = Color(red: 1.0, green: 0.23, blue: 0.19)

    switch mission {
    case "math":
        return (AlarmButton(text: "Matemática",   textColor: .white, systemImageName: "function"), orange)
    case "memory":
        return (AlarmButton(text: "Memória",      textColor: .white, systemImageName: "brain.head.profile"), orange)
    case "shake":
        return (AlarmButton(text: "Agitar",       textColor: .white, systemImageName: "iphone.radiowaves.left.and.right"), orange)
    case "squat":
        return (AlarmButton(text: "Agachamento",  textColor: .white, systemImageName: "figure.strengthtraining.traditional"), orange)
    case "photo":
        return (AlarmButton(text: "Foto",         textColor: .white, systemImageName: "camera.fill"), orange)
    case "write":
        return (AlarmButton(text: "Escrever",     textColor: .white, systemImageName: "pencil"), orange)
    case "object_hunt":
        return (AlarmButton(text: "Caça-Objeto",  textColor: .white, systemImageName: "magnifyingglass"), orange)
    case "barcode":
        return (AlarmButton(text: "Código Barras",textColor: .white, systemImageName: "barcode.viewfinder"), orange)
    default:
        return (AlarmButton(text: "Desligar",     textColor: .white, systemImageName: "stop.circle.fill"), red)
    }
}

/// Botão de missão para o secondaryButton (laranja, nome da missão).
/// Este botão aparece como o botão principal colorido na tela do AlarmKit.
@available(iOS 26.0, *)
func buildMissionButton(mission: String) -> AlarmButton {
    switch mission {
    case "math":        return AlarmButton(text: "Matemática",   textColor: .white, systemImageName: "function")
    case "memory":      return AlarmButton(text: "Memória",      textColor: .white, systemImageName: "brain.head.profile")
    case "shake":       return AlarmButton(text: "Agitar",       textColor: .white, systemImageName: "iphone.radiowaves.left.and.right")
    case "squat":       return AlarmButton(text: "Agachamento",  textColor: .white, systemImageName: "figure.strengthtraining.traditional")
    case "photo":       return AlarmButton(text: "Foto",         textColor: .white, systemImageName: "camera.fill")
    case "write":       return AlarmButton(text: "Escrever",     textColor: .white, systemImageName: "pencil")
    case "object_hunt": return AlarmButton(text: "Caça-Objeto",  textColor: .white, systemImageName: "magnifyingglass")
    case "barcode":     return AlarmButton(text: "Código Barras",textColor: .white, systemImageName: "barcode.viewfinder")
    default:            return AlarmButton(text: "Fazer Missão", textColor: .white, systemImageName: "checkmark.circle.fill")
    }
}
#endif

// ─────────────────────────────────────────────────────────────────────────────
// AlarmKit — AcordaProMeta (AlarmMetadata)
// ─────────────────────────────────────────────────────────────────────────────

#if canImport(AlarmKit)
import AlarmKit
import AppIntents
import ActivityKit

@available(iOS 26.0, *)
struct AcordaProMeta: AlarmMetadata, Codable, Hashable {
    var appAlarmId: String
    var mission:    String
}

// ─────────────────────────────────────────────────────────────────────────────
// AcordaProAlarmObserverManager
//
// Observa AlarmManager.alarmUpdates e inicia o player quando .alerting.
// ─────────────────────────────────────────────────────────────────────────────

@available(iOS 26.0, *)
actor AcordaProAlarmObserverManager {
    static let shared = AcordaProAlarmObserverManager()

    private var globalObserverTask: Task<Void, Never>?
    private var uuidMap: [UUID: (appAlarmId: String, soundId: String)] = [:]
    private var alertingSet: Set<UUID> = []

    func register(uuid: UUID, appAlarmId: String, soundId: String) {
        NSLog("[ACORDAPRO_ALARM] observer registrado — uuid=%@ appAlarmId=%@",
              uuid.uuidString, appAlarmId)
        uuidMap[uuid] = (appAlarmId: appAlarmId, soundId: soundId)
        startGlobalObserverIfNeeded()
    }

    func unregister(uuid: UUID) {
        uuidMap.removeValue(forKey: uuid)
        alertingSet.remove(uuid)
        if uuidMap.isEmpty {
            globalObserverTask?.cancel()
            globalObserverTask = nil
        }
    }

    private func startGlobalObserverIfNeeded() {
        guard globalObserverTask == nil || globalObserverTask?.isCancelled == true else { return }
        NSLog("[ACORDAPRO_ALARM] iniciando observer global de alarmUpdates")
        globalObserverTask = Task {
            for await alarms in AlarmManager.shared.alarmUpdates {
                await self.processAlarmUpdates(alarms)
            }
        }
    }

    private func processAlarmUpdates(_ alarms: [Alarm]) async {
        for alarm in alarms {
            let uuid = alarm.id
            guard let entry = uuidMap[uuid] else { continue }

            let appAlarmId = entry.appAlarmId
            let soundId = entry.soundId.isEmpty
                ? (UserDefaults.standard.string(forKey: "alarm_sound_\(appAlarmId)") ?? "alarm_clock_short")
                : entry.soundId

            switch alarm.state {
            case .alerting:
                guard !alertingSet.contains(uuid) else { continue }

                // ── GUARD CRÍTICO: não toca se o alarme foi desativado/excluído ──
                // Rescues usam o baseId (parte antes de "_rescue") para checar.
                let baseAlarmId = appAlarmId.components(separatedBy: "_rescue").first ?? appAlarmId
                let ud = UserDefaults.standard
                if ud.object(forKey: "alarm_enabled_\(baseAlarmId)") != nil,
                   !ud.bool(forKey: "alarm_enabled_\(baseAlarmId)") {
                    NSLog("[ACORDAPRO_ALARM] .alerting ignorado — alarme %@ desativado", appAlarmId)
                    // Cancela o AlarmKit para não ficar tocando em background
                    try? AlarmManager.shared.cancel(id: uuid)
                    continue
                }

                alertingSet.insert(uuid)
                NSLog("[ACORDAPRO_ALARM] .alerting — appAlarmId=%@ soundId=%@", appAlarmId, soundId)

                UserDefaults.standard.set(appAlarmId, forKey: "AcordaPro_pendingAlarmId")
                UserDefaults.standard.set("alerting",  forKey: "AcordaPro_pendingAction")
                UserDefaults.standard.set(true,        forKey: "AcordaPro_keepSoundPlaying")
                UserDefaults.standard.synchronize()

                // Lê o volume — durante missão sempre usa volume máximo
                let savedVolume = UserDefaults.standard.object(forKey: "alarm_volume_\(baseAlarmId)") != nil
                    ? UserDefaults.standard.float(forKey: "alarm_volume_\(baseAlarmId)")
                    : Float(1.0)
                // Se tem missão ativa, força volume máximo independente do configurado
                let missionActive = UserDefaults.standard.string(forKey: "alarm_mission_\(baseAlarmId)").map { $0 != "none" && !$0.isEmpty } ?? false
                let clampedVolume: Float = missionActive ? 1.0 : max(0.0, min(1.0, savedVolume))

                await MainActor.run {
                    AcordaProPersistentPlayer.shared.startAlarmAudio(soundId: soundId, volume: clampedVolume, loop: true)
                    NSLog("[ACORDAPRO_AUDIO] isPlaying após .alerting=%d volume=%.2f mission=%d",
                          AcordaProPersistentPlayer.shared.isPlaying ? 1 : 0, clampedVolume, missionActive ? 1 : 0)
                }
            default:
                if alertingSet.contains(uuid) {
                    alertingSet.remove(uuid)
                }
            }
        }

        let currentUUIDs = Set(alarms.map { $0.id })
        let removed = alertingSet.subtracting(currentUUIDs)
        for uuid in removed { alertingSet.remove(uuid) }
    }
}

// ─────────────────────────────────────────────────────────────────────────────
// AcordaProStopIntent
//
// Executado quando o usuário toca o botão na lock screen do AlarmKit.
//
// FLUXO COM MISSÃO:
//   1. Inicia nosso player (áudio continua)
//   2. Agenda um alarme "rescue" para daqui 2 minutos
//   3. Abre o app na RingingScreen
//   4. Se o usuário completar a missão → cancelAlarmAfterMission() cancela o rescue
//   5. Se não completar → rescue dispara e o AlarmKit toca de novo
//
// FLUXO SEM MISSÃO:
//   1. Para o áudio
//   2. Abre o app, encerra
// ─────────────────────────────────────────────────────────────────────────────

@available(iOS 26.0, *)
struct AcordaProStopIntent: LiveActivityIntent {
    static var title: LocalizedStringResource = "Parar Alarme"
    static var openAppWhenRun: Bool = false

    @Parameter(title: "alarmId")
    var alarmId: String

    init() {}
    init(alarmId: String) { self.alarmId = alarmId }

    func perform() async throws -> some IntentResult {
        NSLog("[ACORDAPRO_ALARM] stopIntent.perform() — alarmId=%@", alarmId)

        let ud = UserDefaults.standard

        // ── GUARD: não processa se o alarme foi desativado ou excluído ──────
        // cancelAlarm() seta alarm_enabled_<id> = false.
        // Se a chave não existir (alarme removido) ou for false, aborta sem tocar.
        // Exceção: rescues (terminam em _rescue) usam o estado do alarme pai.
        let baseId = alarmId.components(separatedBy: "_rescue").first ?? alarmId
        let isRescue = alarmId.contains("_rescue")

        // Para rescues: só bloqueia se o alarme BASE foi explicitamente desativado
        // (alarm_enabled_<baseId> == false). Se a chave não existe, permite continuar
        // pois pode ser um alarme que ainda não foi sincronizado.
        if ud.object(forKey: "alarm_enabled_\(baseId)") != nil,
           !ud.bool(forKey: "alarm_enabled_\(baseId)") {
            NSLog("[ACORDAPRO_ALARM] stopIntent — alarme %@ (base=%@) desativado, abortando", alarmId, baseId)
            // Limpa estado residual para não retocar
            if ud.string(forKey: "AcordaPro_pendingAlarmId") == alarmId ||
               ud.string(forKey: "AcordaPro_pendingAlarmId") == baseId {
                ud.removeObject(forKey: "AcordaPro_pendingAlarmId")
                ud.removeObject(forKey: "AcordaPro_pendingAction")
                ud.removeObject(forKey: "AcordaPro_keepSoundPlaying")
                ud.synchronize()
            }
            return .result()
        }

        // Para rescues: lê sound/mission/label do alarme BASE se não disponível no rescue
        let soundId = ud.string(forKey: "alarm_sound_\(alarmId)")
                   ?? ud.string(forKey: "alarm_sound_\(baseId)")
                   ?? "alarm_clock_short"
        let mission = ud.string(forKey: "alarm_mission_\(alarmId)")
                   ?? ud.string(forKey: "alarm_mission_\(baseId)")
                   ?? "none"
        let label   = ud.string(forKey: "alarm_label_\(alarmId)")
                   ?? ud.string(forKey: "alarm_label_\(baseId)")
                   ?? "AcordaPro"
        let hasMission = mission != "none" && !mission.isEmpty

        NSLog("[ACORDAPRO_ALARM] stopIntent — soundId=%@ mission=%@ hasMission=%d",
              soundId, mission, hasMission ? 1 : 0)

        // Persiste para o AppNavigator navegar ao abrir o app
        ud.set(alarmId,   forKey: "AcordaPro_pendingAlarmId")
        ud.set("stopped", forKey: "AcordaPro_pendingAction")
        ud.set(true,      forKey: "AcordaPro_keepSoundPlaying")
        ud.synchronize()

        // Inicia o AVAudioPlayer para manter o áudio tocando.
        // Com missão: inicia SEMPRE (app em foreground ou background) para não silenciar.
        // Sem missão: só inicia se app está em foreground (não há rescue).
        let appIsActive = await MainActor.run { UIApplication.shared.applicationState == .active }
        if hasMission || appIsActive {
            let savedVolume = ud.object(forKey: "alarm_volume_\(baseId)") != nil
                ? ud.float(forKey: "alarm_volume_\(baseId)") : Float(1.0)
            let clampedVolume = max(0.0, min(1.0, savedVolume))
            await MainActor.run {
                AcordaProPersistentPlayer.shared.startAlarmAudio(soundId: soundId, volume: clampedVolume)
            }
        }

        // ── RESCUE ALARM ────────────────────────────────────────────────────
        // Com missão: agenda rescue em 5s como safety net.
        // O AVAudioPlayer já toca continuamente — se ele estiver ativo quando
        // o rescue disparar, o guard no observer o ignora.
        // Se o player não iniciou (app em deep background), o rescue garante
        // que o AlarmKit toca de novo na lock screen forçando o usuário a agir.
        if hasMission {
            let baseAlarmId = alarmId.components(separatedBy: "_rescue").first ?? alarmId
            await scheduleRescueAlarm(
                alarmId: baseAlarmId, soundId: soundId,
                label: label, mission: mission, delaySeconds: 5
            )
        }

        return .result()
    }

    private func scheduleRescueAlarm(alarmId: String, soundId: String,
                                      label: String, mission: String,
                                      delaySeconds: TimeInterval) async {
        let rescueId = "\(alarmId)_rescue"
        if let oldUUID = storedUUID(for: rescueId) {
            try? AlarmManager.shared.cancel(id: oldUUID)
        }

        let (stopButton, tintColor) = buildAlarmButton(mission: mission)
        let missionButton = buildMissionButton(mission: mission)
        var alert = AlarmPresentation.Alert(
            title: LocalizedStringResource(stringLiteral: label),
            stopButton: stopButton
        )
        alert.secondaryButton = missionButton
        alert.secondaryButtonBehavior = .custom

        let presentation = AlarmPresentation(alert: alert)
        let metadata = AcordaProMeta(appAlarmId: rescueId, mission: mission)
        let attributes = AlarmAttributes<AcordaProMeta>(
            presentation: presentation,
            metadata: metadata,
            tintColor: tintColor
        )

        let cafName = AcordaProPersistentPlayer.shared.soundFileNameFor(soundId: soundId)
        let alarmSound: AlertConfiguration.AlertSound =
            Bundle.main.url(forResource: cafName, withExtension: nil) != nil
            ? .named(cafName) : .default

        let fireDate = Date().addingTimeInterval(delaySeconds)
        let uuid = UUID()
        storeUUID(uuid, for: rescueId)

        let ud = UserDefaults.standard
        ud.set(soundId, forKey: "alarm_sound_\(rescueId)")
        ud.set(mission, forKey: "alarm_mission_\(rescueId)")
        ud.set(label,   forKey: "alarm_label_\(rescueId)")
        ud.set(alarmId, forKey: "AcordaPro_rescueParent_\(rescueId)")
        ud.synchronize()

        let config = AlarmManager.AlarmConfiguration(
            countdownDuration: nil,
            schedule: .fixed(fireDate),
            attributes: attributes,
            stopIntent: AcordaProStopIntent(alarmId: rescueId),
            secondaryIntent: AcordaProMissionIntent(alarmId: rescueId),
            sound: alarmSound
        )
        do {
            let _ = try await AlarmManager.shared.schedule(id: uuid, configuration: config)
            await AcordaProAlarmObserverManager.shared.register(
                uuid: uuid, appAlarmId: rescueId, soundId: soundId)
        } catch {
            NSLog("[ACORDAPRO_ALARM] rescue ERRO: %@", error.localizedDescription)
        }
    }
}

// ─────────────────────────────────────────────────────────────────────────────
// AcordaProMissionIntent
//
// Executado ao tocar no botão de missão (secondaryButton) na lock screen.
// Abre o app direto na tela de missão.
// ─────────────────────────────────────────────────────────────────────────────

@available(iOS 26.0, *)
struct AcordaProMissionIntent: LiveActivityIntent {
    static var title: LocalizedStringResource = "Fazer Missão"
    // openAppWhenRun como static garante que o AlarmKit abre o app ao executar
    static var openAppWhenRun: Bool = true

    @Parameter(title: "alarmId")
    var alarmId: String

    init() {}
    init(alarmId: String) { self.alarmId = alarmId }

    func perform() async throws -> some IntentResult {
        NSLog("[ACORDAPRO_ALARM] missionIntent.perform() — alarmId=%@", alarmId)

        let ud = UserDefaults.standard

        // Extrai baseId (remove sufixo _rescue)
        let baseId = alarmId.components(separatedBy: "_rescue").first ?? alarmId
        let soundId = ud.string(forKey: "alarm_sound_\(alarmId)")
                   ?? ud.string(forKey: "alarm_sound_\(baseId)")
                   ?? "alarm_clock_short"

        // Marca como "mission" para o AppNavigator navegar direto para a MissionScreen
        ud.set(baseId,    forKey: "AcordaPro_pendingAlarmId")
        ud.set("mission", forKey: "AcordaPro_pendingAction")
        ud.set(true,      forKey: "AcordaPro_keepSoundPlaying")
        ud.synchronize()

        // Inicia o player com volume máximo para a missão
        await MainActor.run {
            AcordaProPersistentPlayer.shared.startAlarmAudio(soundId: soundId, volume: 1.0, loop: true)
            NSLog("[ACORDAPRO_ALARM] missionIntent — player iniciado isPlaying=%d",
                  AcordaProPersistentPlayer.shared.isPlaying ? 1 : 0)
        }

        // Abre o app via URL scheme como fallback garantido
        // (openAppWhenRun nem sempre é suficiente com secondaryButtonBehavior .custom)
        await MainActor.run {
            if let url = URL(string: "acordapro://mission/\(baseId)") {
                UIApplication.shared.open(url, options: [:], completionHandler: nil)
            }
        }

        return .result()
    }
}
#endif

// ─────────────────────────────────────────────────────────────────────────────
// UUID Store helpers
// ─────────────────────────────────────────────────────────────────────────────

private let kUUIDPrefix = "AcordaPro_AlarmUUID_"

private func storedUUID(for appId: String) -> UUID? {
    guard let str = UserDefaults.standard.string(forKey: kUUIDPrefix + appId),
          let uuid = UUID(uuidString: str) else { return nil }
    return uuid
}

private func storeUUID(_ uuid: UUID, for appId: String) {
    UserDefaults.standard.set(uuid.uuidString, forKey: kUUIDPrefix + appId)
}

private func removeStoredUUID(for appId: String) {
    UserDefaults.standard.removeObject(forKey: kUUIDPrefix + appId)
}

private func getOrCreateUUID(for appId: String) -> UUID {
    if let existing = storedUUID(for: appId) { return existing }
    let new = UUID()
    storeUUID(new, for: appId)
    return new
}

// ─────────────────────────────────────────────────────────────────────────────
// AcordaProAlarmModule — bridge RCT
// ─────────────────────────────────────────────────────────────────────────────

@objc(AcordaProAlarmModule)
class AcordaProAlarmModule: NSObject {

    static let kPendingAlarmId = "AcordaPro_pendingAlarmId"
    static let kPendingAction  = "AcordaPro_pendingAction"
    private static let unCat   = "ACORDAPRO_ALARM_V3"

    // MARK: — scheduleAlarm

    @objc func scheduleAlarm(_ alarmData: NSDictionary,
                              resolver resolve: @escaping RCTPromiseResolveBlock,
                              rejecter reject: @escaping RCTPromiseRejectBlock) {
        // Parsing defensivo — New Architecture envia NSNumber, não Int
        guard let appAlarmId = alarmData["id"] as? String else {
            reject("INVALID_PARAMS", "id é obrigatório", nil); return
        }

        // hour e minute podem chegar como NSNumber
        let hour: Int
        let minute: Int
        if let h = alarmData["hour"] as? Int { hour = h }
        else if let h = alarmData["hour"] as? NSNumber { hour = h.intValue }
        else { reject("INVALID_PARAMS", "hour inválido", nil); return }

        if let m = alarmData["minute"] as? Int { minute = m }
        else if let m = alarmData["minute"] as? NSNumber { minute = m.intValue }
        else { reject("INVALID_PARAMS", "minute inválido", nil); return }

        let label         = (alarmData["label"]   as? String ?? "AcordaPro").trimmingCharacters(in: .whitespaces)
        let soundId       =  alarmData["sound"]   as? String ?? "alarm_clock"
        let mission       =  alarmData["mission"] as? String ?? "none"

        // volume: 0.0 – 1.0 (pode chegar como Float, Double ou NSNumber)
        let volume: Float
        if let v = alarmData["volume"] as? Float         { volume = v }
        else if let v = alarmData["volume"] as? Double   { volume = Float(v) }
        else if let v = alarmData["volume"] as? NSNumber { volume = v.floatValue }
        else { volume = 1.0 }

        // snoozeEnabled pode ser Bool ou NSNumber
        let snoozeEnabled: Bool
        if let b = alarmData["snoozeEnabled"] as? Bool { snoozeEnabled = b }
        else if let n = alarmData["snoozeEnabled"] as? NSNumber { snoozeEnabled = n.boolValue }
        else { snoozeEnabled = false }

        // snoozeMinutes pode ser Int ou NSNumber
        let snoozeMinutes: Int
        if let n = alarmData["snoozeMinutes"] as? Int { snoozeMinutes = n }
        else if let n = alarmData["snoozeMinutes"] as? NSNumber { snoozeMinutes = n.intValue }
        else { snoozeMinutes = 5 }

        // repeatDays: NSArray<NSNumber> no New Architecture
        var repeatDays: [Int] = []
        if let arr = alarmData["repeatDays"] as? [Int] {
            repeatDays = arr
        } else if let arr = alarmData["repeatDays"] as? NSArray {
            repeatDays = arr.compactMap { ($0 as? NSNumber)?.intValue }
        }

        let ud = UserDefaults.standard
        ud.set(label.isEmpty ? "AcordaPro" : label, forKey: "alarm_label_\(appAlarmId)")
        ud.set(soundId,       forKey: "alarm_sound_\(appAlarmId)")
        ud.set(mission,       forKey: "alarm_mission_\(appAlarmId)")
        ud.set(snoozeEnabled, forKey: "alarm_snooze_enabled_\(appAlarmId)")
        ud.set(snoozeMinutes, forKey: "alarm_snooze_minutes_\(appAlarmId)")
        ud.set(volume,        forKey: "alarm_volume_\(appAlarmId)")
        // Marca o alarme como habilitado — usado por rescheduleIfAlarmActive()
        // para evitar reagendar (bug do 00:00) um alarme que foi desativado/excluído
        // enquanto o reschedule estava pendente.
        ud.set(true, forKey: "alarm_enabled_\(appAlarmId)")
        ud.synchronize()

        NSLog("[ACORDAPRO_ALARM] scheduleAlarm — id=%@ %02d:%02d mission=%@ soundId=%@ volume=%.2f",
              appAlarmId, hour, minute, mission, soundId, volume)

        AcordaProPersistentPlayer.shared.prepareAlarmAudio(soundId: soundId)
        AcordaProPersistentPlayer.shared.startSilentLoop()

        #if canImport(AlarmKit)
        if #available(iOS 26.0, *) {
            akSchedule(appAlarmId: appAlarmId, hour: hour, minute: minute,
                       label: label, soundId: soundId, repeatDays: repeatDays,
                       mission: mission, snoozeEnabled: snoozeEnabled,
                       snoozeMinutes: snoozeMinutes, resolve: resolve, reject: reject)
            return
        }
        #endif

        unCancelInternal(appAlarmId: appAlarmId) {
            self.unSchedule(appAlarmId: appAlarmId, hour: hour, minute: minute,
                            label: label, soundId: soundId, repeatDays: repeatDays,
                            mission: mission, resolve: resolve, reject: reject)
        }
    }

    // MARK: — cancelAlarm

    @objc func cancelAlarm(_ appAlarmId: String,
                            resolver resolve: @escaping RCTPromiseResolveBlock,
                            rejecter reject: @escaping RCTPromiseRejectBlock) {
        AcordaProPersistentPlayer.shared.stopSilentLoop()

        // Marca o alarme como desabilitado IMEDIATAMENTE — é a flag que
        // rescheduleIfAlarmActive() / rescheduleViaAlarmKit() checam antes de
        // reagendar um "rescue". Precisa ser setado mesmo que não seja o
        // pendingAlarmId atual (bug do 00:00: alarme B cancelado enquanto
        // alarme A está em rescue não deve ser afetado, mas se for o próprio
        // appAlarmId que está em rescue, o guard abaixo intercepta).
        let ud = UserDefaults.standard
        ud.set(false, forKey: "alarm_enabled_\(appAlarmId)")

        // Limpa estado residual do alarme — evita que keepSoundPlaying de alarmes
        // anteriores dispare sons indevidos (bug do 00:00).
        // IMPORTANTE: NÃO limpa se keepSoundPlaying está ativo E o alarme tem missão
        // (indica que o StopIntent está em andamento — não deve silenciar o alarme).
        let hasMissionActive = ud.bool(forKey: "AcordaPro_keepSoundPlaying") &&
                               ud.string(forKey: "AcordaPro_pendingAlarmId") == appAlarmId
        let mission = ud.string(forKey: "alarm_mission_\(appAlarmId)") ?? "none"
        let shouldPreserveSoundState = hasMissionActive && mission != "none" && !mission.isEmpty

        if ud.string(forKey: "AcordaPro_pendingAlarmId") == appAlarmId && !shouldPreserveSoundState {
            ud.removeObject(forKey: "AcordaPro_pendingAlarmId")
            ud.removeObject(forKey: "AcordaPro_pendingAction")
            ud.removeObject(forKey: "AcordaPro_keepSoundPlaying")
            ud.synchronize()
            NSLog("[ACORDAPRO_ALARM] cancelAlarm — limpou estado residual do alarme %@", appAlarmId)
        } else if shouldPreserveSoundState {
            NSLog("[ACORDAPRO_ALARM] cancelAlarm — preservando keepSoundPlaying (missão ativa) para %@", appAlarmId)
        }
        ud.synchronize()

        // Cancela também rescue derivado deste alarme
        let rescueId = "\(appAlarmId)_rescue"

        #if canImport(AlarmKit)
        if #available(iOS 26.0, *) {
            Task {
                await akCancel(appAlarmId: appAlarmId)
                await akCancel(appAlarmId: rescueId)
                if let uuid = storedUUID(for: appAlarmId) {
                    await AcordaProAlarmObserverManager.shared.unregister(uuid: uuid)
                }
                if let uuid = storedUUID(for: rescueId) {
                    await AcordaProAlarmObserverManager.shared.unregister(uuid: uuid)
                }
                self.unCancelInternal(appAlarmId: appAlarmId) { resolve(nil) }
            }
            return
        }
        #endif
        unCancelInternal(appAlarmId: appAlarmId) { resolve(nil) }
    }

    // MARK: — cancelAlarmAfterMission
    // Chamado pelo JS quando o usuário COMPLETA a missão.
    // Para o áudio permanentemente e cancela TODOS os AlarmKit relacionados.

    @objc func cancelAlarmAfterMission(_ appAlarmId: String,
                                        resolver resolve: @escaping RCTPromiseResolveBlock,
                                        rejecter reject: @escaping RCTPromiseRejectBlock) {
        NSLog("[ACORDAPRO_ALARM] cancelAlarmAfterMission — alarmId=%@", appAlarmId)

        // Para o áudio IMEDIATAMENTE — síncrono no main thread
        DispatchQueue.main.async {
            AcordaProPersistentPlayer.shared.stopAlarmAudio()
        }

        let ud = UserDefaults.standard
        ud.removeObject(forKey: AcordaProAlarmModule.kPendingAlarmId)
        ud.removeObject(forKey: AcordaProAlarmModule.kPendingAction)
        ud.removeObject(forKey: "AcordaPro_keepSoundPlaying")
        ud.synchronize()

        #if canImport(AlarmKit)
        if #available(iOS 26.0, *) {
            Task {
                // Cancela recursivamente todos os níveis de rescue possíveis.
                // Como o loop foi corrigido no StopIntent (máx 1 rescue por alarme),
                // mas builds antigos podem ter deixado rescues acumulados — cancelamos
                // até 5 níveis de profundidade para limpar qualquer resíduo.
                var idsToCancel: [String] = [appAlarmId]
                var current = appAlarmId
                for _ in 0..<5 {
                    current = "\(current)_rescue"
                    idsToCancel.append(current)
                }
                for id in idsToCancel {
                    await akCancel(appAlarmId: id)
                    if let uuid = storedUUID(for: id) {
                        await AcordaProAlarmObserverManager.shared.unregister(uuid: uuid)
                    }
                }
                // Cancela também o parent se appAlarmId for um rescue
                if let parentId = ud.string(forKey: "AcordaPro_rescueParent_\(appAlarmId)") {
                    await akCancel(appAlarmId: parentId)
                    var parentCurrent = parentId
                    for _ in 0..<5 {
                        parentCurrent = "\(parentCurrent)_rescue"
                        await akCancel(appAlarmId: parentCurrent)
                    }
                }
                // Para o áudio de novo para garantir
                await MainActor.run {
                    AcordaProPersistentPlayer.shared.stopAlarmAudio()
                }
                NSLog("[ACORDAPRO_ALARM] cancelAlarmAfterMission — todos cancelados")
                self.unCancelInternal(appAlarmId: appAlarmId) { resolve(nil) }
            }
            return
        }
        #endif
        unCancelInternal(appAlarmId: appAlarmId) { resolve(nil) }
    }

    // MARK: — reaffirmAudioSession (chamado quando câmera abre na MissionScreen)

    @objc func reaffirmAudioSession(
        _ resolve: @escaping RCTPromiseResolveBlock,
        rejecter reject: @escaping RCTPromiseRejectBlock
    ) {
        DispatchQueue.main.async {
            AcordaProPersistentPlayer.shared.reaffirmAudioSession()
        }
        resolve(nil)
    }

    // MARK: — extendRescueAlarm (reagenda rescue quando usuário entra na MissionScreen)

    /// Cancela o rescue de 2s e agenda um novo com o delay fornecido.
    /// Chamado quando o usuário entra na tela de missão para evitar que o rescue
    /// dispare enquanto está fazendo o exercício.
    @objc func extendRescueAlarm(
        _ appAlarmId: String,
        delay delaySeconds: Double,
        resolver resolve: @escaping RCTPromiseResolveBlock,
        rejecter reject: @escaping RCTPromiseRejectBlock
    ) {
        #if canImport(AlarmKit)
        if #available(iOS 26.0, *) {
            let ud = UserDefaults.standard
            let soundId = ud.string(forKey: "alarm_sound_\(appAlarmId)") ?? "alarm_clock_short"
            let mission = ud.string(forKey: "alarm_mission_\(appAlarmId)") ?? "none"
            let label   = ud.string(forKey: "alarm_label_\(appAlarmId)")  ?? "AcordaPro"

            Task {
                // Cancela rescue existente
                let rescueId = "\(appAlarmId)_rescue"
                if let oldUUID = storedUUID(for: rescueId) {
                    try? AlarmManager.shared.cancel(id: oldUUID)
                    await AcordaProAlarmObserverManager.shared.unregister(uuid: oldUUID)
                }

                // Agenda novo rescue com delay maior
                let (stopButton, tintColor) = buildAlarmButton(mission: mission)
                var alert = AlarmPresentation.Alert(
                    title: LocalizedStringResource(stringLiteral: label),
                    stopButton: stopButton
                )
                let presentation = AlarmPresentation(alert: alert)
                let metadata = AcordaProMeta(appAlarmId: rescueId, mission: mission)
                let attributes = AlarmAttributes<AcordaProMeta>(
                    presentation: presentation, metadata: metadata, tintColor: tintColor
                )
                let cafName = AcordaProPersistentPlayer.shared.soundFileNameFor(soundId: soundId)
                let alarmSound: AlertConfiguration.AlertSound =
                    Bundle.main.url(forResource: cafName, withExtension: nil) != nil
                    ? .named(cafName) : .default

                let fireDate = Date().addingTimeInterval(delaySeconds)
                let uuid = UUID()
                storeUUID(uuid, for: rescueId)

                ud.set(soundId, forKey: "alarm_sound_\(rescueId)")
                ud.set(mission, forKey: "alarm_mission_\(rescueId)")
                ud.set(label,   forKey: "alarm_label_\(rescueId)")
                ud.set(appAlarmId, forKey: "AcordaPro_rescueParent_\(rescueId)")
                ud.synchronize()

                let config = AlarmManager.AlarmConfiguration(
                    countdownDuration: nil,
                    schedule: .fixed(fireDate),
                    attributes: attributes,
                    stopIntent: AcordaProStopIntent(alarmId: rescueId),
                    secondaryIntent: AcordaProMissionIntent(alarmId: rescueId),
                    sound: alarmSound
                )
                do {
                    let _ = try await AlarmManager.shared.schedule(id: uuid, configuration: config)
                    await AcordaProAlarmObserverManager.shared.register(
                        uuid: uuid, appAlarmId: rescueId, soundId: soundId)
                    NSLog("[ACORDAPRO_ALARM] extendRescueAlarm OK — delay=%.0fs", delaySeconds)
                } catch {
                    NSLog("[ACORDAPRO_ALARM] extendRescueAlarm ERRO: %@", error.localizedDescription)
                }
                resolve(nil)
            }
            return
        }
        #endif
        resolve(nil)
    }

    // MARK: — updateAlarm

    @objc func updateAlarm(_ alarmData: NSDictionary,
                            resolver resolve: @escaping RCTPromiseResolveBlock,
                            rejecter reject: @escaping RCTPromiseRejectBlock) {
        guard let appAlarmId = alarmData["id"] as? String else {
            reject("INVALID_PARAMS", "id é obrigatório", nil); return
        }
        #if canImport(AlarmKit)
        if #available(iOS 26.0, *) {
            Task {
                if let uuid = storedUUID(for: appAlarmId) {
                    await AcordaProAlarmObserverManager.shared.unregister(uuid: uuid)
                }
                await akCancel(appAlarmId: appAlarmId)
                self.unCancelInternal(appAlarmId: appAlarmId) {
                    self.scheduleAlarm(alarmData, resolver: resolve, rejecter: reject)
                }
            }
            return
        }
        #endif
        unCancelInternal(appAlarmId: appAlarmId) {
            self.scheduleAlarm(alarmData, resolver: resolve, rejecter: reject)
        }
    }

    // MARK: — getScheduledAlarms

    @objc func getScheduledAlarms(_ resolve: @escaping RCTPromiseResolveBlock,
                                   rejecter reject: @escaping RCTPromiseRejectBlock) {
        #if canImport(AlarmKit)
        if #available(iOS 26.0, *) {
            Task {
                do {
                    let alarms = try AlarmManager.shared.alarms
                    let akList: [[String: Any]] = alarms.map { alarm in
                        ["alarmUUID": alarm.id.uuidString, "mechanism": "alarmKit"]
                    }
                    // Captura akList por valor — evita captura de 'self' em closure @Sendable
                    UNUserNotificationCenter.current().getPendingNotificationRequests { req in
                        let unList = AcordaProAlarmModule.unPendingToListStatic(req)
                        resolve(akList + unList)
                    }
                } catch {
                    UNUserNotificationCenter.current().getPendingNotificationRequests { req in
                        let unList = AcordaProAlarmModule.unPendingToListStatic(req)
                        resolve(unList)
                    }
                }
            }
            return
        }
        #endif
        UNUserNotificationCenter.current().getPendingNotificationRequests { req in
            resolve(self.unPendingToList(req))
        }
    }

    // MARK: — requestAuthorization

    @objc func requestAuthorization(_ resolve: @escaping RCTPromiseResolveBlock,
                                     rejecter reject: @escaping RCTPromiseRejectBlock) {
        #if canImport(AlarmKit)
        if #available(iOS 26.0, *) {
            Task { @MainActor in
                do {
                    let status = try await AlarmManager.shared.requestAuthorization()
                    let authorized = (status == .authorized)
                    resolve(["granted": authorized, "mechanism": "alarmKit",
                             "status": authorized ? "authorized" : "denied"])
                } catch {
                    reject("AUTHORIZATION_ERROR", error.localizedDescription, error)
                }
            }
            return
        }
        #endif
        registerUNCategory()
        UNUserNotificationCenter.current().requestAuthorization(
            options: [.alert, .sound, .badge, .timeSensitive]
        ) { granted, error in
            if let e = error { reject("AUTHORIZATION_ERROR", e.localizedDescription, e); return }
            resolve(["granted": granted, "mechanism": "userNotifications",
                     "status": granted ? "authorized" : "denied"])
        }
    }

    // MARK: — getAuthorizationStatus

    @objc func getAuthorizationStatus(_ resolve: @escaping RCTPromiseResolveBlock,
                                       rejecter reject: @escaping RCTPromiseRejectBlock) {
        #if canImport(AlarmKit)
        if #available(iOS 26.0, *) {
            Task {
                let state = AlarmManager.shared.authorizationState
                let s: String
                switch state {
                case .authorized:    s = "authorized"
                case .denied:        s = "denied"
                case .notDetermined: s = "notDetermined"
                default:             s = "unknown"
                }
                resolve(["status": s, "mechanism": "alarmKit"])
            }
            return
        }
        #endif
        UNUserNotificationCenter.current().getNotificationSettings { settings in
            let s: String
            switch settings.authorizationStatus {
            case .authorized:    s = "authorized"
            case .denied:        s = "denied"
            case .notDetermined: s = "notDetermined"
            case .provisional:   s = "provisional"
            default:             s = "unknown"
            }
            resolve(["status": s, "mechanism": "userNotifications"])
        }
    }

    // MARK: — Pending Alarm

    @objc func getPendingAlarmId(_ resolve: RCTPromiseResolveBlock,
                                  rejecter reject: RCTPromiseRejectBlock) {
        resolve(UserDefaults.standard.string(forKey: AcordaProAlarmModule.kPendingAlarmId))
    }

    @objc func getPendingAction(_ resolve: RCTPromiseResolveBlock,
                                 rejecter reject: RCTPromiseRejectBlock) {
        resolve(UserDefaults.standard.string(forKey: AcordaProAlarmModule.kPendingAction))
    }

    @objc func clearPendingAlarmId(_ resolve: RCTPromiseResolveBlock,
                                    rejecter reject: RCTPromiseRejectBlock) {
        let id = UserDefaults.standard.string(forKey: AcordaProAlarmModule.kPendingAlarmId)
        UserDefaults.standard.removeObject(forKey: AcordaProAlarmModule.kPendingAlarmId)
        UserDefaults.standard.removeObject(forKey: AcordaProAlarmModule.kPendingAction)
        resolve(id)
    }

    // MARK: — Áudio

    @objc func playAlarmSound(_ soundId: String, loop: Bool,
                               resolver resolve: @escaping RCTPromiseResolveBlock,
                               rejecter reject: @escaping RCTPromiseRejectBlock) {
        // Preview (loop=false) → sempre volume máximo
        // Alarme real (loop=true) → lê volume salvo do alarme
        let volume: Float
        if loop {
            let ud = UserDefaults.standard
            let pendingId = ud.string(forKey: AcordaProAlarmModule.kPendingAlarmId) ?? ""
            let baseId = pendingId.components(separatedBy: "_rescue").first ?? pendingId
            let saved: Float = ud.object(forKey: "alarm_volume_\(baseId)") != nil
                ? ud.float(forKey: "alarm_volume_\(baseId)") : 1.0
            volume = max(0.0, min(1.0, saved))
        } else {
            volume = 1.0  // preview: sempre máximo
        }
        NSLog("[ACORDAPRO_AUDIO] playAlarmSound — soundId=%@ loop=%d volume=%.2f", soundId, loop ? 1 : 0, volume)
        DispatchQueue.main.async {
            AcordaProPersistentPlayer.shared.startAlarmAudio(soundId: soundId, volume: volume, loop: loop)
            resolve(nil)
        }
    }

    @objc func setAlarmVolume(_ volume: Float,
                               resolver resolve: RCTPromiseResolveBlock,
                               rejecter reject: RCTPromiseRejectBlock) {
        let clamped = max(0.0, min(1.0, volume))
        NSLog("[ACORDAPRO_AUDIO] setAlarmVolume — volume=%.2f", clamped)
        DispatchQueue.main.async {
            AcordaProPersistentPlayer.shared.applyVolume(clamped)
        }
        resolve(nil)
    }

    @objc func stopAlarmSound(_ resolve: RCTPromiseResolveBlock,
                               rejecter reject: RCTPromiseRejectBlock) {
        NSLog("[ACORDAPRO_AUDIO] stopAlarmSound — JS (missão concluída)")
        DispatchQueue.main.async {
            AcordaProPersistentPlayer.shared.stopAlarmAudio()
        }
        resolve(nil)
    }

    // Retorna true se o AVAudioPlayer está ativamente tocando
    @objc func isAlarmSoundPlaying(_ resolve: RCTPromiseResolveBlock,
                                    rejecter reject: RCTPromiseRejectBlock) {
        let playing = AcordaProPersistentPlayer.shared.isPlaying
        resolve(playing)
    }

    // Retorna o soundId salvo para um alarmId (lê do UserDefaults)
    @objc func getSoundForAlarm(_ alarmId: String,
                                 resolver resolve: @escaping RCTPromiseResolveBlock,
                                 rejecter reject: @escaping RCTPromiseRejectBlock) {
        let baseId = alarmId.components(separatedBy: "_rescue").first ?? alarmId
        let soundId = UserDefaults.standard.string(forKey: "alarm_sound_\(baseId)") ?? "alarm_clock_short"
        resolve(soundId)
    }

    // MARK: — AlarmKit internals

    #if canImport(AlarmKit)
    @available(iOS 26.0, *)
    private func akSchedule(appAlarmId: String, hour: Int, minute: Int,
                             label: String, soundId: String, repeatDays: [Int],
                             mission: String, snoozeEnabled: Bool, snoozeMinutes: Int,
                             resolve: @escaping RCTPromiseResolveBlock,
                             reject: @escaping RCTPromiseRejectBlock) {
        Task {
            do {
                await akCancel(appAlarmId: appAlarmId)

                let displayLabel = label.isEmpty ? "AcordaPro" : label
                let hasMission = mission != "none" && !mission.isEmpty

                // ── BOTÃO DA LOCK SCREEN
                // stopButton = "deslize para parar" (padrão do sistema)
                // secondaryButton = botão de missão colorido (laranja) com secondaryIntent
                //
                // Com missão: stopButton vermelho "Desligar" + secondaryButton laranja "Matemática"
                //             → secondaryIntent abre o app direto na MissionScreen
                // Sem missão: só o stopButton "Desligar" vermelho
                let (stopButton, tintColor) = buildAlarmButton(mission: mission)
                let titleResource = LocalizedStringResource(stringLiteral: displayLabel)
                var alertPresentation = AlarmPresentation.Alert(
                    title: titleResource,
                    stopButton: stopButton
                )

                if hasMission {
                    // Botão laranja de missão como secondaryButton com behavior .custom
                    // O secondaryIntent é passado no AlarmConfiguration
                    alertPresentation.secondaryButton = buildMissionButton(mission: mission)
                    alertPresentation.secondaryButtonBehavior = .custom
                } else if snoozeEnabled {
                    let snoozeButton = AlarmButton(
                        text: "Soneca",
                        textColor: Color.white,
                        systemImageName: "zzz"
                    )
                    alertPresentation.secondaryButton = snoozeButton
                    alertPresentation.secondaryButtonBehavior = .countdown
                }

                let presentation = AlarmPresentation(alert: alertPresentation)
                let countdownDuration = Alarm.CountdownDuration(
                    preAlert: nil,
                    postAlert: TimeInterval(snoozeMinutes * 60)
                )

                let metadata = AcordaProMeta(appAlarmId: appAlarmId, mission: mission)
                let attributes = AlarmAttributes<AcordaProMeta>(
                    presentation: presentation,
                    metadata: metadata,
                    tintColor: tintColor
                )

                let cafName = AcordaProPersistentPlayer.shared.soundFileNameFor(soundId: soundId)
                let alarmSound: AlertConfiguration.AlertSound =
                    Bundle.main.url(forResource: cafName, withExtension: nil) != nil
                    ? .named(cafName) : .default

                if repeatDays.isEmpty {
                    // Alarme único
                    var comps = DateComponents()
                    comps.hour = hour; comps.minute = minute; comps.second = 0
                    guard let fireDate = Calendar.current.nextDate(
                        after: Date(), matching: comps, matchingPolicy: .nextTime
                    ) else {
                        reject("SCHEDULE_FAILED", "Não foi possível calcular a data", nil)
                        return
                    }
                    let uuid = getOrCreateUUID(for: appAlarmId)
                    let config = AlarmManager.AlarmConfiguration(
                        countdownDuration: countdownDuration,
                        schedule: .fixed(fireDate),
                        attributes: attributes,
                        stopIntent: AcordaProStopIntent(alarmId: appAlarmId),
                        secondaryIntent: hasMission ? AcordaProMissionIntent(alarmId: appAlarmId) : nil,
                        sound: alarmSound
                    )
                    let _ = try await AlarmManager.shared.schedule(id: uuid, configuration: config)
                    await AcordaProAlarmObserverManager.shared.register(
                        uuid: uuid, appAlarmId: appAlarmId, soundId: soundId)
                    NSLog("[ACORDAPRO_ALARM] agendado: %@ às %@", appAlarmId, fireDate.description)

                } else {
                    // Alarme repetitivo por dias da semana
                    for day in repeatDays {
                        let dayId = "\(appAlarmId)_day\(day)"
                        let dayUUID = getOrCreateUUID(for: dayId)
                        let weekday = akWeekday(from: day)
                        let time = Alarm.Schedule.Relative.Time(hour: hour, minute: minute)
                        let recurrence = Alarm.Schedule.Relative.Recurrence.weekly([weekday])
                        let schedule = Alarm.Schedule.relative(
                            Alarm.Schedule.Relative(time: time, repeats: recurrence)
                        )
                        let dayMeta = AcordaProMeta(appAlarmId: dayId, mission: mission)
                        let dayAttrs = AlarmAttributes<AcordaProMeta>(
                            presentation: presentation,
                            metadata: dayMeta,
                            tintColor: tintColor
                        )
                        let dayConfig = AlarmManager.AlarmConfiguration(
                            countdownDuration: countdownDuration,
                            schedule: schedule,
                            attributes: dayAttrs,
                            stopIntent: AcordaProStopIntent(alarmId: dayId),
                            secondaryInte0\r�m��   @   ܌N    FB88748EE91AD70E45A3732605EF6F47A027119E349DF167551182B05C21EE4E   ���        ����d �� H�b����wH�D�0�>�9���n�������պ�:����&�
<�         �\`d   $	@`    "E"�`   �$@$�:o(         $  �$  �4���;��  �4��$  �$  �4��l����
׻  ��`� $@`    "�Hp@      - � \   ��  2�  a� ]   ��  /�  �� d   K�  l�  � e   "�:`~  $$	A$E$!$@$%$@$)$-$�$=$M$@$Q$!@$a$)2$e$e5$i$%@$m$)@$}$-@$�$1@$�$5@$�$9@$�$	8$�$=@$�$A@$�$E@$�$I@$�$�$�$�$M@$�$Q@$�$	$$U@$$�3$$Y@$!$]@$%$a@$)$1'$9$e@$I$i@$Y$y5$i$�3$m$m@$q$�$q@$�$u@$�$�$y@$�$}@$�$�@$�$�@$�$�@$�$�@$�$�@$�$�@$�$�$�@$�$�@$�$�@$�$�@$�$�$�$�$�@$�$�$�@$$�@$Q$%Y$5$9$=$�@$M$Q$a$�@$e$-!$u$y$�@$}$�@$�$�@$�$�@$�$�@$�$�@$�$�$�@$�$�@$�$�@$�$�@$�$�@$�$�@$$$I$U$�@$e$�>$u$�$�@$�$�@$�$�@$�$�@$�$�$�$A$�$A$�$	A$�$�$�$�$�$A$$A$$	$$$�+$!$A$1$5$A$9$A$I$Q$!A$a$%A$q$)A$u$-A$�$�$1A$�$�$5A$�$9A$�$�;$�$�*$�$=A$�$AA$�$EA$�$�$�$IA$�$�$�$�$�$�$MA$�$QA$�$UA$�$YA$�$�$]A$$aA$$eA$-$iA$1$mA$5$qA$9$�2$=$A$uA$E$I$yA$M$Q$U$Y$]$}A$a$e$�A$i$u$�A$y$�A$}$�A$�$�$�$�A$�$�$�A$�$�A$�$�$�A$�$�$�$�$�A$�$�$�$�A$�$�$�A$�$�A$�$�$�A$�$�A$�$�A$�$�$�A$�$$�A$$$$$$!$%$�A$)$�3$9$�A$I$�A$Y$�A$i$�A$m$�A$}$�A$�$�$�$�$�$�$�A$�$�A$�$�$�$�$�$�$$�A$$$$�A$!$�A$%$�A$)$-$1$5$9$M$�A$Q$a$i$�A$m$B$q$u$y$}$�$�$�$B$�$	B$�$B$�$B$�$B$�$B$�$B$�$!B$�$�$�$�$%B$�$)B$�$�$�$�$-B$�$1B$�$5B$�$9B$$=B$$AB$	$EB$%$IB$5$MB$E$QB$I$UB$M$YB$]$i$]B$y$�$aB$�$�$�$�$�$�$�$eB$	�$$iB$)$mB$9$qB$=$uB$A$yB$E$}B$U$�B$Y$�B$]$�B$a$�B$q$�$�B$�$�$�B$�$�B$�$�B$�$�B$�$�$�B$�$�7$�$�B$�$�B$�$�B$�$$�B$$�B$	$$$�B$!$�B$1$�B$A$E$�B$I$�B$M$�B$]$a$�B$e$�B$i$�B$m$�B$q$�B$u$�B$y$�B$}$�B$�$�B$�$'$�$�B$�$�B$�$C$�$C$�$	C$�$C$�$C$�$�$�$�$�$C$�$C$�$C$�$!C$�$%C$�$�$�$)C$�$-C$$Y-$$1C$	$5C$$9C$$=C$$AC$%$EC$)$IC$9$MC$I$M$QC$Q$UC$U$YC$Y$]C$]$aC$a$e$i$eC$y$iC$}$mC$�$qC$�$�$�$�$�$�$�$�$�'$�$uC$�$yC$$$$}C$)$�C$=$A$E$M$U$]$�C$m$q$�C$�$�C$�$�$�$�C$�$�$�C$�$�$�C$�$�C$�$�$�C$�$�C$�$�$�$�C$�$�$�$�C$�$	$$�2$$�C$!$�C$%$)$�C$-$�C$1$�C$5$9$=$A$E$�C$I$�C$M$�C$Q$Y$]$a$�C$q$�C$u$�C$y$�C$}$�C$�$�C$�$�C$�$�C$�$�$�$�$�$�$�$�$�$�C$�$�$�C$$�C$$�C$	$$D$$$D$$	D$$D$!$D$%$D$)$D$-$D$1$!D$5$%D$9$=$)D$A$E$Y$]$a$q$u$y$-D$}$�$�$�$�$�$�$�$�$1D$�$5D$�$)$�$9D$�$=D$�$AD$�$ED$�$ID$�$MD$�$QD$�$UD$�$YD$�$]D$�$aD$�$�$�$eD$�$�$�$�$$$$9$=$A$E$I$M$Q$U$a$iD$e$i$mD$y$�$qD$�$�$uD$��q
Y$yDvA��	J<$}D$�D$�$�$��8�\$��$�$	$$$$$�*$!�$1$A�$E�$UN!$e$u$�D$yU$�$�$�D$�~;$�&$�$��$��;$�$�D$�B $�D$�$�D$�$�D$�D$�D$�D$�D$�D$�$=$$�D$$�D$$�D$$�D$!$�D$1$�D$�D
P�Q$A$M$�D$]$�D$yn;$�$�$�D$�$�D$�$�DF$�D$�$I+$��C�$�$�$�D$�$�D$$$�D$$E<$�D$E$E$%$)$	E�
$EG$5$E$E$E$U$E$Y$E$]$!E$a$m$y$%E$�$)E$�$-E$1E$5E$�$�$EEj5 $IE$�$�$YE$]EE$aE$eE$�$�$uE$yE$�$�$�E$�E$�E$�E$�E$�E$�$�E$�E$�E$�$$�$�E$�E$�$�E$�E$F$�E$F$�E$�$�E$	F$�E$�$�E$F$�E$F$$F$�E$F$	$F$�E$!F$�E$%F$�E$)F$A2$�$�E$-F$�E$1F$�$5F$�E$9F$�E$�$=F$AF$IF$�$MF$QF$$$q5$aF$eF$iF$mF$qF$uF$�F$$�F$�F$�F$�F$�F$�F$�F$�F$�F$�F$�F$G$GY$G$G$G$)G$QG$]G$}G$�G$�G$�G$�G$�G$�G$�G$�G$�G$�G$�G$H$	H$H$H$!H$-H$1H$9H$AH$QH$YH$]H$eH$mH$}H$�H$%$5$�H$�H$�H�;$�H$�H$�H$�H$�H$�H$�H$�H$	I$9$A-$I$U$a$m$1+$}$I$�$I$�$I$�$�$I$I$!I$%I$)I$-I$1I$�5$5I$9I$=I$AI$EI$II$MI1$�$�$�$A>$�$�$uI$�$yI$�$}I$�$�I$�$�I$��$�$�$�$�$�$�I$$$$$-$1$A$E$I$M$�I$Q$U$�I$Y$i$u$}$�$�$�I$�$�$�$�$�$�I$�$�$�$�$�I$�$�$�$�$�I$ $! $�$% $1 $5 $A $�I$E $�I$I $�I$M $�I$Q $�I$tent,
                                             trigger: trigger)) { e in
                if let e = e, firstError == nil { firstError = e }
                group.leave()
            }
        }
        group.notify(queue: .main) {
            if let e = firstError { reject("SCHEDULE_FAILED", e.localizedDescription, e) }
            else { resolve(nil) }
        }
    }

    private func unCancelInternal(appAlarmId: String, completion: @escaping () -> Void) {
        UNUserNotificationCenter.current().getPendingNotificationRequests { requests in
            let ids = requests.filter {
                $0.identifier == "acordapro_alarm_\(appAlarmId)"
                || $0.identifier.hasPrefix("acordapro_alarm_\(appAlarmId)_day")
                || $0.identifier == "acordapro_alarm_\(appAlarmId)_snooze"
            }.map { $0.identifier }
            if !ids.isEmpty {
                UNUserNotificationCenter.current().removePendingNotificationRequests(withIdentifiers: ids)
            }
            completion()
        }
    }

    private func unPendingToList(_ requests: [UNNotificationRequest]) -> [[String: Any]] {
        AcordaProAlarmModule.unPendingToListStatic(requests)
    }

    static func unPendingToListStatic(_ requests: [UNNotificationRequest]) -> [[String: Any]] {
        requests.filter { $0.identifier.hasPrefix("acordapro_alarm_") }.map { req in
            var info: [String: Any] = ["identifier": req.identifier, "mechanism": "userNotifications"]
            if let id = req.content.userInfo["alarmId"] as? String { info["alarmId"] = id }
            if let t = req.trigger as? UNCalendarNotificationTrigger {
                info["hour"]    = t.dateComponents.hour ?? -1
                info["minute"]  = t.dateComponents.minute ?? -1
                info["weekday"] = t.dateComponents.weekday ?? -1
                info["repeats"] = t.repeats
            }
            return info
        }
    }

    private func buildUNContent(appAlarmId: String, label: String,
                                 soundId: String, mission: String) -> UNMutableNotificationContent {
        let c = UNMutableNotificationContent()
        c.title = "⏰ \(label.isEmpty ? "AcordaPro" : label)"
        c.body  = mission != "none" ? "Toque para completar sua missão e desligar" : "Hora de acordar!"
        c.categoryIdentifier = AcordaProAlarmModule.unCat
        c.userInfo = ["alarmId": appAlarmId, "mission": mission]
        let fileName = AcordaProPersistentPlayer.shared.soundFileNameFor(soundId: soundId)
        c.sound = UNNotificationSound(named: UNNotificationSoundName(fileName))
        if #available(iOS 15.0, *) { c.interruptionLevel = .timeSensitive }
        return c
    }

    private func buildCalendarTrigger(hour: Int, minute: Int,
                                       weekday: Int?) -> UNCalendarNotificationTrigger {
        var c = DateComponents(); c.hour = hour; c.minute = minute; c.second = 0
        if let wd = weekday { c.weekday = wd }
        return UNCalendarNotificationTrigger(dateMatching: c, repeats: weekday != nil)
    }

    private func registerUNCategory() {
        let cat = UNNotificationCategory(
            identifier: AcordaProAlarmModule.unCat,
            actions: [], intentIdentifiers: [], options: [.customDismissAction]
        )
        UNUserNotificationCenter.current().setNotificationCategories([cat])
    }

    @objc static func requiresMainQueueSetup() -> Bool { true }
}
