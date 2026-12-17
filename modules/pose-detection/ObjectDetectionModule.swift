/**
 * ObjectDetectionModule.swift
 *
 * Detecção de objetos on-device via MediaPipe Object Detector.
 * Modelo: EfficientDet-Lite0 (90 classes COCO, ~4MB)
 * Sem API externa — funciona offline após download do modelo.
 *
 * Uso JS:
 *   const result = await NativeModules.ObjectDetectionModule.detectObjects(base64)
 *   // result: [{ label: 'cup', score: 0.92 }]
 */

import Foundation
import UIKit
import React

#if canImport(MediaPipeTasksVision)
import MediaPipeTasksVision
#endif

@objc(ObjectDetectionModule)
class ObjectDetectionModule: NSObject {

  private static let MODEL_URL =
    "https://storage.googleapis.com/mediapipe-models/object_detector/efficientdet_lite0/float32/latest/efficientdet_lite0.tflite"
  private static let MODEL_FILENAME = "efficientdet_lite0.tflite"
  private static let MIN_SCORE: Float = 0.35
  private static let MAX_RESULTS: Int = 10

  #if canImport(MediaPipeTasksVision)
  private var detector: ObjectDetector?
  #endif

  private let queue = DispatchQueue(label: "com.acordapro.objectdetection", qos: .userInteractive)
  private var isDownloading = false

  @objc static func requiresMainQueueSetup() -> Bool { return false }

  override init() {
    super.init()
    queue.async { self.startModelDownloadIfNeeded() }
  }

  // MARK: — API pública

  @objc func detectObjects(
    _ base64: String,
    resolver resolve: @escaping RCTPromiseResolveBlock,
    rejecter reject: @escaping RCTPromiseRejectBlock
  ) {
    queue.async { [weak self] in
      guard let self = self else { resolve([]); return }

      #if canImport(MediaPipeTasksVision)
      guard let det = self.detector else {
        // Modelo ainda carregando — tenta carregar de novo
        self.startModelDownloadIfNeeded()
        resolve([]); return
      }

      guard
        let data  = Data(base64Encoded: base64, options: .ignoreUnknownCharacters),
        let uiImg = UIImage(data: data)
      else { resolve([]); return }

      do {
        let mpImage = try MPImage(uiImage: uiImg)
        let result  = try det.detect(image: mpImage)

        var out: [[String: Any]] = []
        for detection in result.detections {
          guard let cat = detection.categories.max(by: { $0.score < $1.score }),
                cat.score >= ObjectDetectionModule.MIN_SCORE
          else { continue }

          out.append([
            "label": cat.categoryName ?? "",
            "score": Double(cat.score),
          ])
        }
        resolve(out)
      } catch {
        resolve([])
      }
      #else
      resolve([])
      #endif
    }
  }

  // MARK: — Modelo

  private func modelPath() -> String {
    FileManager.default.urls(for: .documentDirectory, in: .userDomainMask).first!
      .appendingPathComponent(ObjectDetectionModule.MODEL_FILENAME).path
  }

  private func startModelDownloadIfNeeded() {
    #if canImport(MediaPipeTasksVision)
    if FileManager.default.fileExists(atPath: modelPath()) {
      loadModel(); return
    }
    guard !isDownloading else { return }
    isDownloading = true
    guard let url = URL(string: ObjectDetectionModule.MODEL_URL) else { return }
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
      var opts = ObjectDetectorOptions()
      opts.baseOptions.modelAssetPath = modelPath()
      opts.runningMode   = .image
      opts.maxResults    = ObjectDetectionModule.MAX_RESULTS
      opts.scoreThreshold = ObjectDetectionModule.MIN_SCORE
      detector = try ObjectDetector(options: opts)
    } catch {
      detector = nil
    }
  }
  #endif
}0\