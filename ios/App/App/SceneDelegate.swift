import UIKit
import Capacitor
import WebKit

class SceneDelegate: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?

    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options connectionOptions: UIScene.ConnectionOptions) {
        guard let windowScene = scene as? UIWindowScene else { return }

        window = UIWindow(windowScene: windowScene)
        window?.rootViewController = SonoPassViewController()
        window?.makeKeyAndVisible()

        SceneDelegateProxy.shared.scene(scene, willConnectTo: session, options: connectionOptions)
    }

    func scene(_ scene: UIScene, openURLContexts URLContexts: Set<UIOpenURLContext>) {
        SceneDelegateProxy.shared.scene(scene, openURLContexts: URLContexts)
    }

    func scene(_ scene: UIScene, continue userActivity: NSUserActivity) {
        SceneDelegateProxy.shared.scene(scene, continue: userActivity)
    }
}

// The web pages scroll inside the page itself, so the web view's own scroll view must stay at the
// top. iOS could otherwise leave it shifted up by the status-bar height (cutting off the header) with
// no way to swipe it back. Scroll bars are hidden; scrolling inside the page still works.
class SonoPassViewController: CAPBridgeViewController {
    private var offsetObservation: NSKeyValueObservation?
    private var loadingObservation: NSKeyValueObservation?
    private var keyboardVisible = false
    private var lastInsets: UIEdgeInsets?

    override func capacitorDidLoad() {
        super.capacitorDidLoad()
        // Marks TestFlight and Xcode builds so their analytics and purchases count as test data
        let receipt = Bundle.main.appStoreReceiptURL?.lastPathComponent
        #if DEBUG
        let isTestBuild = true
        #else
        let isTestBuild = receipt == "sandboxReceipt"
        #endif
        if isTestBuild {
            let script = WKUserScript(source: "window.__sonopassEnv = 'test';", injectionTime: .atDocumentStart, forMainFrameOnly: true)
            webView?.configuration.userContentController.addUserScript(script)
        }

        // The page normally reads the status-bar and home-bar heights from CSS env(safe-area-inset-*).
        // After an app update iOS could report 0 there, pushing the header under the clock. Send the
        // real values as CSS variables instead, and keep them for the next screen loaded.
        let restore = WKUserScript(source: """
            try{var t=localStorage.getItem('sp-safe-top'),b=localStorage.getItem('sp-safe-bottom'),s=document.documentElement.style;
            if(t)s.setProperty('--sp-safe-top',t+'px');if(b)s.setProperty('--sp-safe-bottom',b+'px')}catch(e){}
            """, injectionTime: .atDocumentStart, forMainFrameOnly: true)
        webView?.configuration.userContentController.addUserScript(restore)
        loadingObservation = webView?.observe(\.isLoading, options: [.new]) { [weak self] view, _ in
            if !view.isLoading { self?.sendSafeArea(force: true) }
        }

        guard let scrollView = webView?.scrollView else { return }
        scrollView.showsVerticalScrollIndicator = false
        scrollView.showsHorizontalScrollIndicator = false
        scrollView.bounces = false
        scrollView.contentInsetAdjustmentBehavior = .never

        // While the keyboard is up, iOS may move the view to keep the text field visible; allow that,
        // then put it back once the keyboard is gone.
        NotificationCenter.default.addObserver(self, selector: #selector(keyboardWillShow), name: UIResponder.keyboardWillShowNotification, object: nil)
        NotificationCenter.default.addObserver(self, selector: #selector(keyboardDidHide), name: UIResponder.keyboardDidHideNotification, object: nil)

        offsetObservation = scrollView.observe(\.contentOffset, options: [.new]) { [weak self] view, _ in
            guard let self = self, !self.keyboardVisible else { return }
            if view.contentOffset != .zero {
                view.setContentOffset(.zero, animated: false)
            }
        }
    }

    override func viewDidLayoutSubviews() {
        super.viewDidLayoutSubviews()
        sendSafeArea(force: false)
    }

    override func viewSafeAreaInsetsDidChange() {
        super.viewSafeAreaInsetsDidChange()
        sendSafeArea(force: false)
    }

    private func sendSafeArea(force: Bool) {
        guard let webView = webView else { return }
        let window = view.window
        let statusBar = window?.windowScene?.statusBarManager?.statusBarFrame.height ?? 0
        let top = max(view.safeAreaInsets.top, window?.safeAreaInsets.top ?? 0, statusBar)
        let bottom = max(view.safeAreaInsets.bottom, window?.safeAreaInsets.bottom ?? 0)
        let insets = UIEdgeInsets(top: top, left: 0, bottom: bottom, right: 0)
        if top <= 0 { return }
        if !force && insets == lastInsets { return }
        lastInsets = insets
        let t = Int(top.rounded()), b = Int(bottom.rounded())
        let js = "try{var s=document.documentElement.style;s.setProperty('--sp-safe-top','\(t)px');s.setProperty('--sp-safe-bottom','\(b)px');localStorage.setItem('sp-safe-top','\(t)');localStorage.setItem('sp-safe-bottom','\(b)')}catch(e){}"
        webView.evaluateJavaScript(js, completionHandler: nil)
    }

    @objc private func keyboardWillShow() {
        keyboardVisible = true
    }

    @objc private func keyboardDidHide() {
        keyboardVisible = false
        webView?.scrollView.setContentOffset(.zero, animated: false)
    }

    deinit {
        NotificationCenter.default.removeObserver(self)
    }
}
