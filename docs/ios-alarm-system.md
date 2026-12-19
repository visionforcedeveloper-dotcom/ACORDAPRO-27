# AcordaPro — Sistema de Alarmes iOS (AlarmKit)

## Visão Geral

O AcordaPro usa o **AlarmKit** (iOS 26+) para disparar alarmes que funcionam mesmo com o celular no modo silencioso, com Focus ativado ou com o app fechado. Abaixo do iOS 26, o sistema cai automaticamente para `UNUserNotificationCenter`.

---

## Arquitetura

```
JS (React Native)
    │
    ▼
AcordaProAlarmModule (RCT Bridge)   ← scheduleAlarm / cancelAlarm / cancelAlarmAfterMission
    │
    ▼
AlarmManager.shared (AlarmKit)      ← agenda o alarme no sistema iOS
    │
    ▼
Lock Screen do iOS                  ← exibe botão de missão + "deslize para parar"
    │
    ├── [toca botão de missão]  → AcordaProMissionIntent.perform()
    │                               → salva pendingAction = "mission"
    │                               → abre o app → AppNavigator → MissionScreen
    │
    └── [desliza para parar]    → AcordaProStopIntent.perform()
                                    → salva pendingAction = "stopped"
                                    → agenda rescue alarm em 2s
                                    → app NÃO abre automaticamente
                                    → se não desbloquear → rescue dispara e toca de novo
```

---

## Arquivos Relevantes

| Arquivo | Responsabilidade |
|---|---|
| `modules/ios-alarm/AcordaProAlarmModule.swift` | Toda a lógica nativa iOS: AlarmKit, áudio, intents |
| `modules/alarm-widget/AcordaProAlarmWidget.swift` | Widget Extension: Live Activity + AlarmWidget |
| `modules/alarm-widget/AcordaProAlarmWidgetBundle.swift` | Entry point da Widget Extension |
| `plugins/withIosAlarmModule.js` | Config plugin: copia arquivos Swift no prebuild |
| `plugins/withAlarmWidget.js` | Config plugin: adiciona target da Widget Extension |
| `src/navigation/AppNavigator.tsx` | Detecta alarme pendente e navega para a tela correta |

---

## Como Funciona a Tela do AlarmKit

Quando o alarme dispara, o iOS exibe a tela nativa com:

```
⏰ Acordar cedo
15:23
AcordaPro

[ Matemática 🔢 ]      ← secondaryButton (laranja) → AcordaProMissionIntent
[ deslize para parar ] ← stopButton (padrão) → AcordaProStopIntent
```

### Configuração dos Botões

```swift
// secondaryButton = botão colorido da missão (laranja)
alertPresentation.secondaryButton = buildMissionButton(mission: mission)
alertPresentation.secondaryButtonBehavior = .custom

// secondaryIntent = intent executado ao tocar no secondaryButton
// ← passado no AlarmConfiguration, NÃO no AlarmPresentation.Alert
let config = AlarmManager.AlarmConfiguration(
    ...
    stopIntent: AcordaProStopIntent(alarmId: appAlarmId),
    secondaryIntent: AcordaProMissionIntent(alarmId: appAlarmId),
    ...
)
```

> **⚠️ Importante:** `secondaryIntent` é propriedade de `AlarmManager.AlarmConfiguration`,
> **não** de `AlarmPresentation.Alert`. Colocá-lo no Alert causa erro de compilação.

---

## Intents

### `AcordaProMissionIntent` (secondaryIntent)
- Protocolo: `LiveActivityIntent`
- `openAppWhenRun = true` → abre o app imediatamente
- Salva `pendingAlarmId` + `pendingAction = "mission"` nos UserDefaults
- O `AppNavigator` detecta e navega direto para `MissionScreen`

### `AcordaProStopIntent` (stopIntent)
- Protocolo: `LiveActivityIntent`
- `openAppWhenRun = false` → NÃO abre o app automaticamente
- Salva `pendingAlarmId` + `pendingAction = "stopped"` nos UserDefaults
- Agenda um **rescue alarm** em **2 segundos**
- Quando o usuário desbloqueia o celular, o `AppState` detecta e o app navega para a tela correta

---

## Rescue Alarm (reforço de missão)

Quando o usuário desliza "parar" sem fazer a missão:

1. `AcordaProStopIntent` agenda um novo alarme para **daqui 2 segundos**
2. O rescue tem o mesmo `mission`, `label` e `sound` do alarme original
3. Se o usuário completar a missão → `cancelAlarmAfterMission()` cancela o rescue
4. Se não completar → o rescue dispara e a tela do AlarmKit aparece de novo

```swift
// Delay configurável — atualmente 2 segundos
await scheduleRescueAlarm(
    alarmId: alarmId, soundId: soundId,
    label: label, mission: mission, delaySeconds: 2
)
```

---

## Widget Extension

### Por que é necessária
O AlarmKit exige uma Widget Extension registrada no `.xcodeproj` para exibir o `secondaryButton` customizado na lock screen. Sem ela, o iOS ignora os botões personalizados.

### Conteúdo
- `AcordaProAlarmWidget` — registra `AcordaProMeta` com o AlarmKit via `AlarmWidgetConfiguration`
- `AcordaProLiveActivityWidget` — Live Activity com `ActivityConfiguration` para Dynamic Island

### Bundle ID
```
com.acordapro.app.alarmwidget
```

### Como é adicionada ao projeto
O plugin `withAlarmWidget.js` adiciona automaticamente o target durante o `expo prebuild`.

---

## Metadados (`AcordaProMeta`)

```swift
struct AcordaProMeta: AlarmMetadata, Codable, Hashable {
    var appAlarmId: String  // ID do alarme no app
    var mission:    String  // "math", "memory", "shake", etc. ou "none"
}
```

> O mesmo struct é declarado no app principal **e** na Widget Extension.
> Eles compilam em targets separados — sem conflito.

---

## Fluxo Completo com Missão

```
1. Usuário cria alarme com missão "Matemática"
   → scheduleAlarm() salva nos UserDefaults e chama akSchedule()

2. AlarmKit dispara no horário programado
   → Observer detecta .alerting → inicia o áudio

3. Lock screen exibe:
   [Matemática 🔢]  [deslize para parar]

4a. Usuário toca "Matemática"
    → MissionIntent executa → app abre → MissionScreen
    → Usuário completa → cancelAlarmAfterMission() para tudo

4b. Usuário desliza "parar" sem fazer a missão
    → StopIntent executa → rescue agendado em 2s
    → 2s depois: AlarmKit toca de novo
    → Usuário desbloqueia → app abre → MissionScreen
    → Usuário completa → cancelAlarmAfterMission() para tudo

4c. Usuário não faz nada
    → Rescue dispara continuamente até a missão ser concluída
```

---

## Fluxo Sem Missão

```
1. Alarme dispara → lock screen exibe só [deslize para parar]
2. Usuário desliza → StopIntent executa → para o áudio
3. App abre (se desbloqueado) → RingingScreen → dismiss
```

---

## Navegação (AppNavigator)

O `AppNavigator.tsx` detecta alarmes pendentes via `UserDefaults` quando o app fica ativo:

```typescript
const checkAndNavigate = async (delayMs = 0) => {
  const alarmId = await mod.getPendingAlarmId();
  const action  = await mod.getPendingAction();
  await mod.clearPendingAlarmId();

  if (action === 'mission') {
    // Botão de missão tocado → vai direto para MissionScreen
    navigate('Mission', { type: mission, alarmId });
  } else if ((action === 'stopped' || action === 'alerting') && mission !== 'none') {
    // Alarme parado mas tem missão pendente → MissionScreen
    navigate('Mission', { type: mission, alarmId });
  } else {
    // Sem missão → RingingScreen
    navigate('Ringing', { id: alarmId });
  }
};
```

---

## UserDefaults usados

| Chave | Valor | Descrição |
|---|---|---|
| `AcordaPro_pendingAlarmId` | String | ID do alarme pendente |
| `AcordaPro_pendingAction` | `"alerting"` / `"stopped"` / `"mission"` | Ação que disparou |
| `AcordaPro_keepSoundPlaying` | Bool | Áudio deve continuar |
| `alarm_label_{id}` | String | Label do alarme |
| `alarm_sound_{id}` | String | ID do som |
| `alarm_mission_{id}` | String | Tipo de missão |
| `AcordaPro_AlarmUUID_{id}` | UUID String | UUID do alarme no AlarmKit |
| `AcordaPro_rescueParent_{rescueId}` | String | ID do alarme original do rescue |

---

## Missões Suportadas

| Valor | Label | Ícone SF Symbol |
|---|---|---|
| `math` | Matemática | `function` |
| `memory` | Memória | `brain.head.profile` |
| `shake` | Agitar | `iphone.radiowaves.left.and.right` |
| `squat` | Agachamento | `figure.strengthtraining.traditional` |
| `photo` | Foto | `camera.fill` |
| `write` | Escrever | `pencil` |
| `object_hunt` | Caça-Objeto | `magnifyingglass` |
| `barcode` | Código Barras | `barcode.viewfinder` |
| `none` | — | Botão vermelho "Desligar" |

---

## Adicionando uma Nova Missão

1. Adicionar `case "nova_missao":` em `buildAlarmButton()` e `buildMissionButton()` no Swift
2. Adicionar o mesmo case no widget `AcordaProButtonRow.missionLabel` e `missionIcon`
3. Adicionar o case no `AppNavigator.tsx` se precisar de navegação especial
4. Criar a tela da missão em React Native

---

## Requisitos

- iOS 26.0+
- Capability: nenhuma adicional necessária (AlarmKit não exige entitlement explícito)
- `NSAlarmKitUsageDescription` no `Info.plist` (já configurado no `app.json`)
- `NSSupportsLiveActivities: true` no `Info.plist` (já configurado)
- Widget Extension com bundle ID `com.acordapro.app.alarmwidget`
