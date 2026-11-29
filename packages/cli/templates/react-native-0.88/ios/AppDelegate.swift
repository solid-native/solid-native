import UIKit
import React
import React_RCTAppDelegate
import ReactAppDependencyProvider
import SolidNativeFabric

@main
class AppDelegate: UIResponder, UIApplicationDelegate {
  var window: UIWindow?

  private var reactNativeDelegate: ReactNativeDelegate?
  private var reactNativeFactory: RCTReactNativeFactory?
  private var solidNativeApplication: SolidNativeFabricApplication?
  private var pendingLaunchOptions: [UIApplication.LaunchOptionsKey: Any]?
  private var pendingLaunchURL: URL?

  func application(
    _ application: UIApplication,
    didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil
  ) -> Bool {
    pendingLaunchOptions = launchOptions
    return true
  }

  func connectScene(
    _ scene: UIWindowScene,
    options: UIScene.ConnectionOptions
  ) -> UIWindow? {
    guard window == nil else { return nil }
    var runtimeLaunchOptions = pendingLaunchOptions ?? [:]
    if let context = options.urlContexts.first {
      runtimeLaunchOptions[.url] = context.url
      runtimeLaunchOptions[.sourceApplication] = context.options.sourceApplication
      runtimeLaunchOptions[.annotation] = context.options.annotation
    } else if let activity = options.userActivities.first(where: {
      $0.activityType == NSUserActivityTypeBrowsingWeb && $0.webpageURL != nil
    }) {
      runtimeLaunchOptions[.url] = activity.webpageURL
    }
    if let requestURL = runtimeLaunchOptions[.url] as? URL,
      SolidNativeDebugRequest.handle(url: requestURL)
    {
      runtimeLaunchOptions.removeValue(forKey: .url)
    }
    let delegate = ReactNativeDelegate()
    delegate.dependencyProvider = RCTAppDependencyProvider()
    let factory = RCTReactNativeFactory(delegate: delegate)
    reactNativeDelegate = delegate
    reactNativeFactory = factory

    let window = UIWindow(windowScene: scene)
    self.window = window
    let controller = SolidNativeRootViewController()
    controller.view.backgroundColor = .systemBackground
    window.rootViewController = controller
    window.makeKeyAndVisible()
    pendingLaunchOptions = runtimeLaunchOptions
    return window
  }

  func activateScene(_ scene: UIScene) {
    guard window?.windowScene === scene else { return }
    startSolidApplicationIfNeeded()
  }

  func disconnectScene(_ scene: UIScene) {
    guard window?.windowScene === scene else { return }
    solidNativeApplication?.stop()
    solidNativeApplication = nil
    reactNativeFactory = nil
    reactNativeDelegate = nil
    pendingLaunchOptions = nil
    pendingLaunchURL = nil
    window = nil
  }

  func application(
    _ application: UIApplication,
    open url: URL,
    options: [UIApplication.OpenURLOptionsKey: Any] = [:]
  ) -> Bool {
    if SolidNativeDebugRequest.handle(url: url) {
      return true
    }
    if solidNativeApplication == nil {
      pendingLaunchURL = url
      return true
    }
    return RCTLinkingManager.application(application, open: url, options: options)
  }

  func applicationWillTerminate(_ application: UIApplication) {
    solidNativeApplication?.stop()
    solidNativeApplication = nil
  }

  private func startSolidApplicationIfNeeded() {
    guard solidNativeApplication == nil,
      let factory = reactNativeFactory,
      let containerView = window?.rootViewController?.view
    else { return }

    var launchOptions = pendingLaunchOptions ?? [:]
    if let pendingLaunchURL {
      launchOptions[.url] = pendingLaunchURL
    }
    pendingLaunchOptions = nil
    pendingLaunchURL = nil
    solidNativeApplication = SolidNativeFabricApplication.start(
      withFactory: factory,
      containerView: containerView,
      launchOptions: launchOptions.isEmpty ? nil : launchOptions
    ) { status, error in
      if let error {
        NSLog("SOLID_NATIVE_%@: %@", status.uppercased(), error.localizedDescription)
        if status.hasSuffix("-failed") {
          SolidNativeStartupFailureView.show(in: containerView, error: error)
        }
      } else {
        NSLog("SOLID_NATIVE_%@", status.uppercased())
      }
    }
  }
}

// One scene owns one native application. Backgrounding retains it; disconnecting
// releases the surface and runtime before a later scene connection can restart.
class SolidNativeSceneDelegate: UIResponder, UIWindowSceneDelegate {
  var window: UIWindow?

  private var applicationDelegate: AppDelegate? {
    UIApplication.shared.delegate as? AppDelegate
  }

  func scene(
    _ scene: UIScene,
    willConnectTo session: UISceneSession,
    options connectionOptions: UIScene.ConnectionOptions
  ) {
    guard session.role == .windowApplication,
      let windowScene = scene as? UIWindowScene
    else { return }
    window = applicationDelegate?.connectScene(windowScene, options: connectionOptions)
  }

  func sceneDidBecomeActive(_ scene: UIScene) {
    applicationDelegate?.activateScene(scene)
  }

  func sceneDidDisconnect(_ scene: UIScene) {
    applicationDelegate?.disconnectScene(scene)
    window = nil
  }

  func scene(_ scene: UIScene, openURLContexts contexts: Set<UIOpenURLContext>) {
    guard window?.windowScene === scene else { return }
    for context in contexts {
      var options: [UIApplication.OpenURLOptionsKey: Any] = [
        .openInPlace: context.options.openInPlace
      ]
      options[.sourceApplication] = context.options.sourceApplication
      options[.annotation] = context.options.annotation
      _ = applicationDelegate?.application(
        UIApplication.shared, open: context.url, options: options
      )
    }
  }

  func scene(_ scene: UIScene, continue userActivity: NSUserActivity) {
    guard window?.windowScene === scene,
      userActivity.activityType == NSUserActivityTypeBrowsingWeb,
      let url = userActivity.webpageURL
    else { return }
    _ = applicationDelegate?.application(UIApplication.shared, open: url)
  }
}

private final class ReactNativeDelegate: RCTDefaultReactNativeFactoryDelegate {
  override func sourceURL(for bridge: RCTBridge) -> URL? {
    bundleURL()
  }

  override func bundleURL() -> URL? {
#if DEBUG
    RCTBundleURLProvider.sharedSettings().jsBundleURL(forBundleRoot: "index")
#else
    Bundle.main.url(forResource: "main", withExtension: "jsbundle")
#endif
  }
}
