import StoreKit
import SwiftRs
import Tauri
import UIKit
import WebKit

class AppReviewPlugin: Plugin {
  @objc public func requestReview(_ invoke: Invoke) {
    DispatchQueue.main.async {
      // The package builds for older systems than the app, whose minimum is iOS 17.
      guard #available(iOS 16.0, *),
        let scene = self.manager.viewController?.view.window?.windowScene,
        scene.activationState == .foregroundActive
      else {
        invoke.resolve(["requested": false])
        return
      }
      AppStore.requestReview(in: scene)
      invoke.resolve(["requested": true])
    }
  }
}

@_cdecl("init_plugin_app_review")
public func initPlugin() -> Plugin {
  return AppReviewPlugin()
}
