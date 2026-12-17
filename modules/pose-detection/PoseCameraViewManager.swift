import Foundation
import React

@objc(PoseCameraViewManager)
class PoseCameraViewManager: RCTViewManager {

  override func view() -> UIView! {
    return PoseCameraView()
  }

  override static func requiresMainQueueSetup() -> Bool {
    return true
  }
}
