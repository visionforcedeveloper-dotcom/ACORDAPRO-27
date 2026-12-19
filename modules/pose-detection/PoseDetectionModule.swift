/**
 * PoseDetectionModule.swift
 *
 * Detecção de pose via MediaPipe (com fallback para Apple Vision).
 * Recebe frames base64 do JS (via takePictureAsync do expo-camera)
 * e retorna 33 keypoints normalizados.
 *
 * Arquitetura híbrida:
 *   expo-camera CameraView → preview ao vivo (sem congelo)
 *   takePictureAsync → frame base64 → detectPose() → keypoints → JS SVG
 */

import Foundation
import UIKit
import Vision
import React

#if canImport(MediaPipeTasksVision)
import MediaPipeTasksVision
#endif

@objc(PoseDetectionModule)
class PoseDetectionModule: NSObject {

  private static let MODEL_URL =
    "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/latest/pose_landmarker_lite.task"
  private static let MODEL_FILENAME = "pose_landmarker_lite.task"

  #if canImport(MediaPipeTasksVision)
  private var landmarker: PoseLandmarker?
  #endif

  private lazy var visionRequest: VNDetectHumanBodyPoseRequest = {
    VNDetectHumanBodyPoseRequest()
  }()

  private let queue = DispatchQueue(label: "com.acordapro.posedetection", qos: .userInteractive)
  private var isDownloading = false

  @objc static func requiresMainQueueSetup() -> Bool { return false }

  override init() {
    super.init()
    queue.async { self.startModelDownloadIfNeeded() }
  }

  // MARK: — API pública

  @objc func detectPose(
    _ base64: String,
    resolver resolve: @escaping RCTPromiseResolveBlock,
    rejecter reject: @escaping RCTPromiseRejectBlock
  ) {
    queue.async { [weak self] in
      guard let self = self else { resolve([]); return }

      guard
        let data  = Data(base64Encoded: base64, options: .ignoreUnknownCharacters),
        let uiImg = UIImage(data: data),
        let cgImg = uiImg.cgImage
      else { resolve([]); return }

      // Tenta MediaPipe primeiro
      #if canImport(MediaPipeTasksVision)
      if let lm = self.landmarker,
         let mpImage = try? MPImage(uiImage: uiImg),
         let result = try? lm.detect(image: mpImage),
         let landmarks = result.landmarks.first,
         !landmarks.isEmpty {
        resolve(self.extractMediaPipeKeypoints(landmarks))
        return
      }
      #endif

      // Fallback: Apple Vision
      let handler = VNImageRequestHandler(cgImage: cgImg, orientation: .leftMirrored)
      guard (try? handler.perform([self.visionRequest])) != nil,
            let obs = self.visionRequest.results?.first
      else { resolve([]); return }

      resolve(self.extractVisionKeypoints(from: obs))
    }
  }

  // MARK: — Extração MediaPipe

  #if canImport(MediaPipeTasksVision)
  private static let MP_NAMES: [Int: String] = [
    0:"nose", 1:"left_eye_inner", 2:"left_eye", 3:"left_eye_outer",
    4:"right_eye_inner", 5:"right_eye", 6:"right_eye_outer",
    7:"left_ear", 8:"right_ear", 9:"mouth_left", 10:"mouth_right",
    11:"left_shoulder", 12:"right_shoulder", 13:"left_elbow", 14:"right_elbow",
    15:"left_wrist", 16:"right_wrist", 17:"left_pinky", 18:"right_pinky",
    19:"left_index", 20:"right_index", 21:"left_thumb", 22:"right_thumb",
    23:"left_hip", 24:"right_hip", 25:"left_knee", 26:"right_knee",
    27:"left_ankle", 28:"right_ankle", 29:"left_heel", 30:"right_heel",
    31:"left_foot_index", 32:"right_foot_index",
  ]

  private func extractMediaPipeKeypoints(_ landmarks: [NormalizedLandmark]) -> [[String: Any]] {
    return landmarks.enumerated().map { (i, lm) in
      let name = PoseDetectionModule.MP_NAMES[i] ?? "joint_\(i)"
      let vis  = Double(lm.visibility ?? 0)
      return ["name": name,
              "x": Double(1.0 - lm.x), // espelha câmera frontal
              "y": Double(lm.y),
              "z": Double(lm.z),
              "visibility": vis, "confidence": vis]
    }
  }
  #endif

  // MARK: — Extração Vision

  private func extractVisionKeypoints(from obs: VNHumanBodyPoseObservation) -> [[String: Any]] {
    let joints: [(VNHumanBodyPoseObservation.JointName, String)] = [
      (.nose,"nose"), (.leftEye,"left_eye"), (.rightEye,"right_eye"),
      (.leftEar,"left_ear"), (.rightEar,"right_ear"), (.neck,"neck"),
      (.leftShoulder,"left_shoulder"), (.rightShoulder,"right_shoulder"),
      (.leftElbow,"left_elbow"), (.rightElbow,"right_elbow"),
      (.leftWrist,"left_wrist"), (.rightWrist,"right_wrist"), (.root,"root"),
      (.leftHip,"left_hip"), (.rightHip,"right_hip"),
      (.leftKnee,"left_knee"), (.rightKnee,"right_knee"),
      (.leftAnkle,"left_ankle"), (.rightAnkle,"right_ankle"),
    ]
    return joints.map { (joint, name) in
      guard let pt = try? obs.recognizedPoint(joint), pt.confidence > 0.1 else {
        return ["name":name,"x":-1.0,"y":-1.0,"z":0.0,"visibility":0.0,"confidence":0.0]
      }
      return ["name":name, "x":Double(pt.location.x), "y":Double(1.0-pt.location.y),
              "z":0.0, "visibility":Double(pt.confidence), "confidence":Double(pt.confidence)]
    }
  }

  // MARK: — Modelo MediaPipe

  private func modelPath() -> String {
    FileManager.default.urls(for: .documentDirectory, in: .userDomainMask).first!
      .appendingPathComponent(PoseDetectionModule.MODEL_FILENAME).path
  }

  private func startModelDownloadIfNeeded() {
    #if canImport(MediaPipeTasksVision)
    if FileManager.default.fileExists(atPath: modelPath()) { loadModel(); return }
    guard !isDownloading else { return }
    isDownloading = true
    guard let url = URL(string: PoseDetectionModule.MODEL_URL) else { return }
    URLSession.shared.downloadTask(with: url) { [weak self] tmp, _, err in
      guard let self = self, let tmp = tmp, err == nil else { return }
      let dest = URL(fileURLWithPath: self.modelPath())
      try? FileManager.default.removeItem(at: dest)
      try? FileManager.default.copyItem(at: tmp, to: dest)
      self.queue.async { self.loadModel(); self.isDownloading = false }
    }.resume()
    #endif
  }

  #if canImport(MediaPipeTasksVision)
  private func loadModel() {
    do {
      var opts = PoseLandmarkerOptions()
      opts.baseOptions.modelAssetPath = modelPath()
      opts.runningMode = .image
      opts.numPoses    = 1
      opts.minPoseDetectionConfidence = 0.5
      opts.minPosePresenceConfidence  = 0.5
      opts.minTrackingConfidence      = 0.5
      landmarker = try PoseLandmarker(options: opts)
    } catch {
      landmarker = nil
    }
  }
  #endif
}
