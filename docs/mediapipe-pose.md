# MediaPipe Pose Landmarker — Integração

## Modelo utilizado
**pose_landmarker_lite.task** — Google MediaPipe Tasks Vision  
Download automático na primeira execução (~5MB), salvo em:
- iOS: `Documents/pose_landmarker_lite.task`
- Android: `filesDir/pose_landmarker_lite.task`

URL: `https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/latest/pose_landmarker_lite.task`

## Arquivos modificados

| Arquivo | O que mudou |
|---|---|
| `modules/pose-detection/PoseDetectionModule.swift` | Substituído Vision→MediaPipe, 33 landmarks, download automático do modelo |
| `modules/pose-detection/android/PoseDetectionModule.kt` | Substituído ML Kit→MediaPipe Tasks Vision, 33 landmarks |
| `plugins/withPoseDetection.js` | Pod MediaPipeTasksVision, dep tasks-vision:0.10.14 |
| `src/components/ExerciseMissionLayout.tsx` | Interface PoseKeypoint com visibility, verde neon, conexões anatômicas |
| `src/components/PoseOverlay.tsx` | Mesmo motor, versão menor (uso fora das missões) |

## Como o rastreamento funciona

```
CameraView (preview ao vivo)
    │
    ▼  takePictureAsync a cada 200ms (base64, quality 0.25)
    │
    ▼  NativePose.detectPose(base64)  ← Promise
    │
    ├── iOS Swift:  MediaPipe PoseLandmarker.detect(MPImage)
    │               x corrigido: 1 - x  (câmera frontal espelhada)
    │
    └── Android Kt: bitmap espelhado → MediaPipe PoseLandmarker.detect(BitmapImageBuilder)
    │
    ▼  Array de 33 PoseKeypoints { name, x, y, z, visibility, confidence }
    │
    ▼  smoothKeypoints() — filtro exponencial alpha=0.6
    │
    ▼  setKeypoints() → re-render SVG (independente do contador de reps)
    │
    ├── SVG Skeleton: linha verde neon #A4F000 sobre a câmera
    │
    └── onKeypoints(kps) → missão calcula ângulos/fase → setCount()
```

## Frequência de atualização
- Captura: 200ms (5 fps)
- Inferência MediaPipe Lite: ~20–40ms em dispositivo médio
- Latência visual efetiva: ~220–240ms

Para aumentar para ~10 fps, reduzir `CAPTURE_INTERVAL` para 100ms e `quality` para 0.15.

## Landmarks retornados (33 no total)

```
0  nose              11 left_shoulder    12 right_shoulder
13 left_elbow        14 right_elbow      15 left_wrist      16 right_wrist
23 left_hip          24 right_hip        25 left_knee       26 right_knee
27 left_ankle        28 right_ankle
```
Os demais (olhos, orelhas, boca, dedos, pés) são retornados mas não desenhados.

## Conexões visuais (esqueleto)
```
Tronco:         left_shoulder ↔ right_shoulder
                left_shoulder ↔ left_hip
                right_shoulder ↔ right_hip
                left_hip ↔ right_hip

Braço esq:      left_shoulder → left_elbow → left_wrist
Braço dir:      right_shoulder → right_elbow → right_wrist

Perna esq:      left_hip → left_knee → left_ankle
Perna dir:      right_hip → right_knee → right_ankle
```

## Como fazer o build

### Android
```bash
eas build --profile development --platform android
```
A dependência `com.google.mediapipe:tasks-vision:0.10.14` é adicionada pelo plugin.

### iOS
```bash
eas build --profile development --platform ios
```
O pod `MediaPipeTasksVision ~> 0.10` é adicionado ao Podfile pelo plugin.  
Requer deployment target iOS 16.0+ (já configurado no app.json via withDeploymentTarget).

## Testar no dispositivo

1. Instale o build de desenvolvimento
2. Abra o app → tab Alarmes → botão 🐛 "Testar Exercício"
3. Escolha Agachamento, Flexão ou Polichinelo
4. Pressione Iniciar
5. Badge verde: `✓ MediaPipe · 33 pts · 480×640`
6. Mova o braço → linha verde deve acompanhar
7. Agache → quadril/joelhos/tornozelos acompanham

## Troubleshooting

| Sintoma | Causa | Solução |
|---|---|---|
| Badge laranja "aguardando modelo..." | Download em progresso (1ª vez) | Aguardar ~10s com internet |
| Badge amarelo "fallback estático" | Módulo nativo não disponível | Usar build nativo (não Expo Go) |
| Skeleton deslocado horizontalmente | photoSize errado | O badge mostra `NxM` — se 0x0, reiniciar |
| Pontos piscando | visibility < 0.45 | Normal em oclusão parcial |
