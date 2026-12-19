// Expo SDK 54 starts React Native before UIKit connects the scene. Keep Firebase
// and Expo subscriber setup in AppDelegate and defer only the UI to this point.
final class PaddleSceneDelegate: UIResponder, UIWindowSceneDelegate {
  var window: UIWindow?
  private var app: AppDelegate { UIApplication.shared.delegate as! AppDelegate }

  func scene(
    _ scene: UIScene,
    willConnectTo session: UISceneSession,
    options connection: UIScene.ConnectionOptions
  ) {
    guard let windowScene = scene as? UIWindowScene else { return }

    // Expo Router reads expo-linking's registry on iOS. Populate it through
    // the same AppDelegate callbacks as a warm link before starting JS.
    let context = connection.urlContexts.first
    let activity = connection.userActivities.first { $0.activityType == NSUserActivityTypeBrowsingWeb }
    if let context {
      open(context)
    } else if let activity {
      self.scene(scene, continue: activity)
    }

    // UIKit can reconnect our single scene while the React tree still exists.
    if let existing = app.window {
      window = existing
      existing.windowScene = windowScene
      existing.makeKeyAndVisible()
      return
    }

    let root = UIWindow(windowScene: windowScene)
    window = root
    app.window = root
    var options = app.pendingLaunchOptions ?? [:]
    app.pendingLaunchOptions = nil
    if let url = context?.url ?? activity?.webpageURL, url.host?.lowercased() != "firebaseauth" {
      options[.url] = url
    }
    app.reactNativeFactory?.startReactNative(withModuleName: "main", in: root, launchOptions: options)
  }

  private func open(_ context: UIOpenURLContext) {
    var options: [UIApplication.OpenURLOptionsKey: Any] = [.openInPlace: context.options.openInPlace]
    options[.sourceApplication] = context.options.sourceApplication
    options[.annotation] = context.options.annotation
    _ = app.application(UIApplication.shared, open: context.url, options: options)
  }

  func scene(_ scene: UIScene, openURLContexts contexts: Set<UIOpenURLContext>) {
    for context in contexts { open(context) }
  }

  func scene(_ scene: UIScene, continue userActivity: NSUserActivity) {
    _ = app.application(UIApplication.shared, continue: userActivity, restorationHandler: { _ in })
  }

  func sceneDidBecomeActive(_ scene: UIScene) {
    app.applicationDidBecomeActive(UIApplication.shared)
  }

  func sceneWillResignActive(_ scene: UIScene) {
    app.applicationWillResignActive(UIApplication.shared)
  }

  func sceneWillEnterForeground(_ scene: UIScene) {
    app.applicationWillEnterForeground(UIApplication.shared)
  }

  func sceneDidEnterBackground(_ scene: UIScene) {
    app.applicationDidEnterBackground(UIApplication.shared)
  }
}
