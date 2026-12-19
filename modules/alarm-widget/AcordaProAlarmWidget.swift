import ActivityKit
import AlarmKit
import AppIntents
import SwiftUI
import WidgetKit

// ─────────────────────────────────────────────────────────────────────────────
// AcordaProMeta — deve ser idêntico ao do app principal
// ─────────────────────────────────────────────────────────────────────────────

@available(iOS 26.0, *)
@available(macCatalyst, unavailable)
public struct AcordaProMeta: AlarmMetadata, Codable, Hashable {
    public var appAlarmId: String
    public var mission: String
    public init(appAlarmId: String = "", mission: String = "none") {
        self.appAlarmId = appAlarmId
        self.mission    = mission
    }
}

// ─────────────────────────────────────────────────────────────────────────────
// AcordaProStopIntent — para o alarme via AlarmManager
// ─────────────────────────────────────────────────────────────────────────────

@available(iOS 26.0, *)
@available(macCatalyst, unavailable)
public struct AcordaProWidgetStopIntent: LiveActivityIntent {
    public static var title: LocalizedStringResource = "Parar Alarme"
    public static var openAppWhenRun: Bool = false

    @Parameter(title: "alarmId")
    public var alarmId: String

    public init() { self.alarmId = "" }
    public init(alarmId: String) { self.alarmId = alarmId }

    public func perform() async throws -> some IntentResult {
        guard let uuid = UUID(uuidString: alarmId) else { return .result() }
        try? AlarmManager.shared.stop(id: uuid)
        return .result()
    }
}

// ─────────────────────────────────────────────────────────────────────────────
// Live Activity widget — exibe botão de missão na lock screen
// ─────────────────────────────────────────────────────────────────────────────

@available(iOS 26.0, *)
@available(macCatalyst, unavailable)
struct AcordaProLiveActivityWidget: Widget {
    var body: some WidgetConfiguration {
        ActivityConfiguration(for: AlarmAttributes<AcordaProMeta>.self) { context in
            // Lock Screen / Notification Center
            AcordaProLockScreenView(
                attributes: context.attributes,
                state: context.state
            )
        } dynamicIsland: { context in
            DynamicIsland {
                DynamicIslandExpandedRegion(.leading) {
                    Text(context.attributes.presentation.alert.title)
                        .font(.headline)
                }
                DynamicIslandExpandedRegion(.trailing) {
                    EmptyView()
                }
                DynamicIslandExpandedRegion(.bottom) {
                    AcordaProButtonRow(
                        attributes: context.attributes,
                        state: context.state
                    )
                }
            } compactLeading: {
                Image(systemName: "alarm.fill")
                    .foregroundStyle(context.attributes.tintColor)
            } compactTrailing: {
                Image(systemName: "alarm.fill")
                    .foregroundStyle(context.attributes.tintColor)
            } minimal: {
                Image(systemName: "alarm.fill")
                    .foregroundStyle(context.attributes.tintColor)
            }
        }
    }
}

// ─────────────────────────────────────────────────────────────────────────────
// Lock screen view
// ─────────────────────────────────────────────────────────────────────────────

@available(iOS 26.0, *)
@available(macCatalyst, unavailable)
struct AcordaProLockScreenView: View {
    let attributes: AlarmAttributes<AcordaProMeta>
    let state: AlarmPresentationState

    var body: some View {
        VStack(spacing: 16) {
            HStack {
                VStack(alignment: .leading, spacing: 2) {
                    Text(attributes.presentation.alert.title)
                        .font(.title3.weight(.semibold))
                    Text("AcordaPro")
                        .font(.caption)
                        .foregroundStyle(.secondary)
                }
                Spacer()
            }
            AcordaProButtonRow(attributes: attributes, state: state)
        }
        .padding(16)
    }
}

// ─────────────────────────────────────────────────────────────────────────────
// Botões da missão
// ─────────────────────────────────────────────────────────────────────────────

@available(iOS 26.0, *)
@available(macCatalyst, unavailable)
struct AcordaProButtonRow: View {
    let attributes: AlarmAttributes<AcordaProMeta>
    let state: AlarmPresentationState

    private var mission: String {
        attributes.metadata?.mission ?? "none"
    }

    private var hasMission: Bool {
        mission != "none" && !mission.isEmpty
    }

    private var missionLabel: String {
        switch mission {
        case "math":        return "Matemática"
        case "memory":      return "Memória"
        case "shake":       return "Agitar"
        case "squat":       return "Agachamento"
        case "photo":       return "Foto"
        case "write":       return "Escrever"
        case "object_hunt": return "Caça-Objeto"
        case "barcode":     return "Código Barras"
        default:            return "Desligar"
        }
    }

    private var missionIcon: String {
        switch mission {
        case "math":        return "function"
        case "memory":      return "brain.head.profile"
        case "shake":       return "iphone.radiowaves.left.and.right"
        case "squat":       return "figure.strengthtraining.traditional"
        case "photo":       return "camera.fill"
        case "write":       return "pencil"
        case "object_hunt": return "magnifyingglass"
        case "barcode":     return "barcode.viewfinder"
        default:            return "stop.circle.fill"
        }
    }

    private var buttonColor: Color {
        hasMission
            ? Color(red: 1.0, green: 0.42, blue: 0.0)  // laranja
            : Color(red: 1.0, green: 0.23, blue: 0.19)  // vermelho
    }

    private var alarmUUID: String {
        // Usa o UUID do alarme que está alerting
        state.alarmID.uuidString
    }

    var body: some View {
        HStack(spacing: 10) {
            // Botão principal — missão ou desligar
            Button(intent: AcordaProWidgetStopIntent(alarmId: alarmUUID)) {
                Label(missionLabel, systemImage: missionIcon)
                    .foregroundColor(.white)
                    .frame(maxWidth: .infinity)
                    .padding(.vertical, 14)
            }
            .buttonStyle(.borderedProminent)
            .tint(buttonColor)
        }
    }
}

// ─────────────────────────────────────────────────────────────────────────────
// AlarmWidget — necessário para registrar AcordaProMeta com o AlarmKit
// ─────────────────────────────────────────────────────────────────────────────

@available(iOS 26.0, *)
@available(macCatalyst, unavailable)
struct AcordaProAlarmWidget: AlarmWidget {
    typealias Metadata = AcordaProMeta

    var body: some AlarmWidgetConfiguration<AcordaProMeta> {
        AlarmWidgetConfiguration(for: AcordaProMeta.self) { _ in
            EmptyView()
        }
        .configurationDisplayName("AcordaPro")
        .description("Alarme AcordaPro")
    }
}
