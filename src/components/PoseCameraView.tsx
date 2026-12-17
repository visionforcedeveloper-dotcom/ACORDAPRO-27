/**
 * PoseCameraView
 *
 * iOS:  usa PoseCameraViewManager (nativo) — preview + detecção na mesma sessão
 * Android: usa expo-camera CameraView + takePictureAsync
 *
 * Em ambos os casos emite onKeypoints com os landmarks detectados.
 */

import React, { useEffect, useRef } from 'react';
import { Platform, requireNativeComponent, StyleSheet, View, ViewStyle } from 'react-native';
import type { PoseKeypoint } from './ExerciseMissionLayout';

// View nativa iOS
const NativePoseCameraView = Platform.OS === 'ios'
  ? requireNativeComponent<{
      onPoseDetected: (e: any) => void;
      style?: ViewStyle;
    }>('PoseCameraView')
  : null;

interface Props {
  style?: ViewStyle;
  onKeypoints?: (kps: PoseKeypoint[], imageWidth: number, imageHeight: number) => void;
  cameraRef?: React.RefObject<any>;
  active?: boolean;
}

export default function PoseCameraViewComponent({ style, onKeypoints, cameraRef, active = true }: Props) {
  if (Platform.OS === 'ios' && NativePoseCameraView) {
    return (
      <NativePoseCameraView
        style={[StyleSheet.absoluteFill, style]}
        onPoseDetected={(e) => {
          const { keypoints, imageWidth, imageHeight } = e.nativeEvent;
          if (keypoints?.length && onKeypoints) {
            onKeypoints(keypoints, imageWidth, imageHeight);
          }
        }}
      />
    );
  }

  // Android: renderiza nada aqui, o ExerciseMissionLayout já tem CameraView
  return null;
}
