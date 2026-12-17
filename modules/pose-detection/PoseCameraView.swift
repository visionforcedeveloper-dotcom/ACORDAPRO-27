/**
 * PoseCameraView.swift
 *
 * View nativa iOS que:
 * 1. Exibe o preview da câmera via AVCaptureVideoPreviewLayer
 * 2. Processa frames em tempo real via AVCaptureVideoDataOutput
 * 3. Envia keypoints para o JS via onPoseDetected event
 *
 * Sem conflito com expo-camera pois este componente controla
 * toda a sessão de câmera internamente.
 */

import UIKit
import AVFoundation
import Vision
import React

#if canImport(MediaPipeTasksVision)
import MediaPipeTasksVision
#endif

class PoseCameraView: UIView, AVCaptureVideoDataOutputSampleBufferDelegate {

  // MARK: — Propriedades

  @objc var onPoseDetected: RCTDirectEventBlock?

  private var captureSession: AVCaptureSession?
  private var previewLayer: AVCaptureVideoPreviewLayer?
  private let videoQueue = DispatchQueue(label: "com.acordapro.camera.preview", qos: .userInteractive)
  private var isRunning = false

  #if canImport(MediaPipeTasksVision)
  private var landmarker: PoseLandmarker?
  #endif

  private lazy var visionRequest = VNDetectHumanBodyPoseRequest()
  private var isDownloading = false

  // MARK: — Lifecycle

  override init(frame: CGRect) {
    super.init(frame: frame)
    backgroundColor = .black
    setupCamera()
    loadModelAsync()
  }

  required init?(coder: NSCoder) {
    super.init(coder: coder)
    backgroundColor = .black
    setupCamera()
    loadModelAsync()
  }

  override func layoutSubviews() {
    super.layoutSubviews()
    previewLayer?.frame = bounds
  }

  override func removeFromSuperview() {
    stopCamera()
    super.removeFromSuperview()
  }

  // MARK: — Câmera

  private func setupCamera() {
    let session = AVCaptureSession()
    session.sessionPreset = .medium

    guard
      let device = AVCaptureDevice.default(.builtInWideAngleCamera, for: .video, position: .front),
      let input  = try? AVCaptureDeviceInput(device: device),
      session.canAddInput(input)
    else { return }
    session.addInput(input)

    // Preview layer — exibe o vídeo ao vivo
    let preview = AVCaptureVideoPreviewLayer(session: session)
    preview.videoGravity = .resizeAspectFill
    preview.frame = bounds
    layer.addSublayer(preview)
    previewLayer = preview

    // Output para processamento de frames
    let output = AVCaptureVideoDataOutput()
    output.alwaysDiscardsLateVideoFrames = true
    output.videoSettings = [kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA]
    output.setSampleBufferDelegate(self, queue: videoQueue)
    guard session.canAddOutput(output) else { return }
    session.addOutput(output)

    if let connection = output.connection(with: .video) {
      if #available(iOS 17.0, *) {
        if connection.isVideoRotationAngleSupported(90) {
          connection.videoRotationAngle = 90
        }
      } else {
        if connection.isVideoOrientationSupported {
          connection.videoOrientation = .portrait
        }
      }
      connection.isVideoMirrored = false
    }

    captureSession = session
    videoQueue.async { session.startRunning() }
    isRunning = true
  }

  private func stopCamera() {
    isRunning = false
    videoQueue.async { [weak self] in
      self?.captureSession?.stopRunning()
      self?.captureSession = nil
    }
  }

  // MARK: — Frame processing

  func captureOutput(_ output: AVCaptureOutput, didOutput sampleBuffer: CMSampleBuffer, from connection: AVCaptureConnection) {
    guard isRunning else { return }
    guard let pixelBuffer = CMSampleBufferGetImageBuffer(sampleBuffer) else { return }

    let w = CVPixelBufferGetWidth(pixelBuffer)
    let h = CVPixelBufferGetHeight(pixelBuffer)

    // Tenta MediaPipe
    #if canImport(MediaPipeTasksVision)
    if let lm = landmarker,
       let mpImage = try? MPImage(sampleBuffer: sampleBuffer),
       let result = try? lm.detect(image: mpImage),
       let landmarks = result.landmarks.first,
       !landmarks.isEmpty {
      let kps = extractMediaPipeKeypoints(landmarks)
      emitKeypoints(kps, w: w, h: h)
      return
    }
    #endif

    // Fallback Vision
    let ciImage = CIImage(cvPixelBuffer: pixelBuffer)
    let ctx = CIContext()
    guard let cgImage = ctx.createCGImage(ciImage, from: ciImage.extent) else { return }
    let handler = VNImageRequestHandler(cgImage: cgImage, orientation: .leftMirrored)
    guard (try? handler.perform([visionRequest])) != nil,
          let obs = visionRequest.results?.first
    else { return }
    let kps = extractVisionKeypoints(from: obs)
    emitKeypoints(kps, w: w, h: h)
  }

  private func emitKeypoints(_ kps: [[String: Any]], w: Int, h: Int) {
    guard let cb = onPoseDetected else { return }
    cb(["keypoints": kps, "imageWidth": w, "imageHeight": h])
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
      let name = PoseCameraView.MP_NAMES[i] ?? "joint_\(i)"
      let vis  = Double(lm.visibility ?? 0)
      return ["name": name, "x": Double(1.0 - lm.x), "y": Double(lm.y),
              "z": Double(lm.z), "visibility": vis, "confidence": vis]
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
      return ["name":name,"x":Double(pt.location.x),"y":Double(1.0-pt.location.y),
              "z":0.0,"visibility":Double(pt.confidence),"confidence":Double(pt.confidence)]
    }
  }

  // MARK: — Modelo MediaPipe

  private func modelPath() -> String {
    FileManager.default.urls(for: .documentDirectory, in: .userDomainMask).first!
      .appendingPathComponent("pose_landmarker_lite.task").path
  }

  private func loadModelAsync() {
    #if canImport(MediaPipeTasksVision)
    videoQueue.async { [weak self] in
      guard let self = self else { return }
      if FileManager.default.fileExists(atPath: self.modelPath()) {
        self.loadModel()
        return
      }
      guard !self.isDownloading,
            let url = URL(string: "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/latest/pose_landmarker_lite.task")
      else { return }
      self.isDownloading = true
      URLSession.shared.downloadTask(with: url) { [weak self] tmp, _, err in
        guard let self = self, let tmp = tmp, err == nil else { return }
        let dest = URL(fileURLWithPath: self.modelPath())
        try? FileManager.default.removeItem(at: dest)
        try? FileManager.default.copyItem(at: tmp, to: dest)
        self.videoQueue.async { self.loadModel(); self.isDownloading = false }
      }.resume()
    }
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
    } catch { landmarker = nil }
  }
  #endif
}
