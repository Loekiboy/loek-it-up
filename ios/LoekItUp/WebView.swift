import SafariServices
import SwiftUI
import WebKit

/// Houdt de ene WKWebView van de app vast, zodat die blijft bestaan
/// als SwiftUI de view opnieuw opbouwt.
@MainActor
final class WebViewModel: NSObject, ObservableObject {
    @Published private(set) var hasLoaded = false

    let webView: WKWebView
    private let schemeHandler = LocalSchemeHandler()
    private let bridge = NativeBridge()

    override init() {
        let config = WKWebViewConfiguration()
        config.setURLSchemeHandler(schemeHandler, forURLScheme: LocalSchemeHandler.scheme)
        config.websiteDataStore = .default() // localStorage blijft bewaard tussen sessies
        config.allowsInlineMediaPlayback = true
        config.mediaTypesRequiringUserActionForPlayback = []
        config.defaultWebpagePreferences.preferredContentMode = .mobile

        let controller = config.userContentController
        controller.addUserScript(WKUserScript(source: NativeBridge.injectedScript,
                                              injectionTime: .atDocumentStart,
                                              forMainFrameOnly: true))
        controller.add(WeakMessageHandler(bridge), name: NativeBridge.handlerName)

        webView = WKWebView(frame: .zero, configuration: config)
        webView.isOpaque = false
        webView.backgroundColor = .clear
        webView.scrollView.backgroundColor = .clear
        // De site regelt zelf de safe-area (viewport-fit=cover + env(safe-area-inset-*)).
        webView.scrollView.contentInsetAdjustmentBehavior = .never
        webView.allowsBackForwardNavigationGestures = true
        webView.allowsLinkPreview = false
        #if DEBUG
        if #available(iOS 16.4, *) { webView.isInspectable = true }
        #endif

        super.init()
        bridge.webView = webView
        webView.navigationDelegate = self
        webView.uiDelegate = self
        webView.load(URLRequest(url: LocalSchemeHandler.startURL))
    }

    /// `loekitup://share/<id>` of `loekitup://app/?share=<id>` opent een gedeelde lijst.
    func open(deepLink url: URL) {
        guard let target = Self.appURL(for: url) else { return }
        webView.load(URLRequest(url: target))
    }

    /// Zet een link van de publieke site of een deep link om naar de ingebouwde versie.
    static func appURL(for url: URL) -> URL? {
        let publicBase = LocalSchemeHandler.publicSiteURL.absoluteString
        let start = LocalSchemeHandler.startURL

        if url.scheme == LocalSchemeHandler.scheme {
            if url.host == "share", let id = url.pathComponents.dropFirst().first {
                return URL(string: "?share=\(id)", relativeTo: start)?.absoluteURL
            }
            return url.host == LocalSchemeHandler.host ? url : start
        }

        let absolute = url.absoluteString
        guard absolute.hasPrefix(publicBase) else { return nil }
        var rest = String(absolute.dropFirst(publicBase.count))
        if rest.hasPrefix("index.html") { rest.removeFirst("index.html".count) }
        // De API zelf nooit in de webview openen.
        if rest.hasPrefix("api") { return nil }
        return URL(string: rest, relativeTo: start)?.absoluteURL
    }
}

// MARK: - Navigatie

extension WebViewModel: WKNavigationDelegate {
    func webView(_ webView: WKWebView,
                 decidePolicyFor navigationAction: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        guard let url = navigationAction.request.url else { return decisionHandler(.cancel) }

        switch url.scheme?.lowercased() {
        case LocalSchemeHandler.scheme, "about", "blob", "data":
            decisionHandler(.allow)

        case "http", "https":
            // Alleen hoofdframe-navigaties afvangen; iframes (bijv. embeds) mogen laden.
            guard navigationAction.targetFrame?.isMainFrame ?? true else { return decisionHandler(.allow) }
            if let inApp = Self.appURL(for: url) {
                decisionHandler(.cancel)
                webView.load(URLRequest(url: inApp))
            } else {
                decisionHandler(.cancel)
                openExternally(url)
            }

        default: // mailto:, tel:, sms:, itms-apps:, …
            decisionHandler(.cancel)
            UIApplication.shared.open(url)
        }
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        hasLoaded = true
    }

    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
        hasLoaded = true
    }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        hasLoaded = true
    }

    /// Als iOS de webinhoud uit het geheugen gooit: gewoon opnieuw laden.
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        webView.reload()
    }

    private func openExternally(_ url: URL) {
        guard let presenter = webView.topViewController else {
            UIApplication.shared.open(url)
            return
        }
        let safari = SFSafariViewController(url: url)
        safari.preferredControlTintColor = UIColor(named: "AccentColor")
        presenter.present(safari, animated: true)
    }
}

// MARK: - alert(), confirm(), prompt() en target="_blank"

extension WebViewModel: WKUIDelegate {
    func webView(_ webView: WKWebView,
                 createWebViewWith configuration: WKWebViewConfiguration,
                 for navigationAction: WKNavigationAction,
                 windowFeatures: WKWindowFeatures) -> WKWebView? {
        // window.open / target="_blank": in de app zelf of in Safari openen.
        if let url = navigationAction.request.url {
            if let inApp = Self.appURL(for: url) {
                webView.load(URLRequest(url: inApp))
            } else if ["http", "https"].contains(url.scheme?.lowercased() ?? "") {
                openExternally(url)
            }
        }
        return nil
    }

    func webView(_ webView: WKWebView,
                 runJavaScriptAlertPanelWithMessage message: String,
                 initiatedByFrame frame: WKFrameInfo,
                 completionHandler: @escaping () -> Void) {
        let alert = UIAlertController(title: nil, message: message, preferredStyle: .alert)
        alert.addAction(UIAlertAction(title: "OK", style: .default) { _ in completionHandler() })
        present(alert, orElse: completionHandler)
    }

    func webView(_ webView: WKWebView,
                 runJavaScriptConfirmPanelWithMessage message: String,
                 initiatedByFrame frame: WKFrameInfo,
                 completionHandler: @escaping (Bool) -> Void) {
        let alert = UIAlertController(title: nil, message: message, preferredStyle: .alert)
        alert.addAction(UIAlertAction(title: "Annuleren", style: .cancel) { _ in completionHandler(false) })
        alert.addAction(UIAlertAction(title: "OK", style: .default) { _ in completionHandler(true) })
        present(alert) { completionHandler(false) }
    }

    func webView(_ webView: WKWebView,
                 runJavaScriptTextInputPanelWithPrompt prompt: String,
                 defaultText: String?,
                 initiatedByFrame frame: WKFrameInfo,
                 completionHandler: @escaping (String?) -> Void) {
        let alert = UIAlertController(title: nil, message: prompt, preferredStyle: .alert)
        alert.addTextField { $0.text = defaultText }
        alert.addAction(UIAlertAction(title: "Annuleren", style: .cancel) { _ in completionHandler(nil) })
        alert.addAction(UIAlertAction(title: "OK", style: .default) { [weak alert] _ in
            completionHandler(alert?.textFields?.first?.text ?? "")
        })
        present(alert) { completionHandler(nil) }
    }

    private func present(_ alert: UIAlertController, orElse fallback: @escaping () -> Void) {
        guard let presenter = webView.topViewController else { return fallback() }
        presenter.present(alert, animated: true)
    }
}

// MARK: - SwiftUI-koppeling

struct LoekWebView: UIViewRepresentable {
    @ObservedObject var model: WebViewModel

    func makeUIView(context: Context) -> WKWebView { model.webView }
    func updateUIView(_ uiView: WKWebView, context: Context) {}
}

extension UIView {
    /// De bovenste view controller, om meldingen en Safari op te tonen.
    var topViewController: UIViewController? {
        var top = window?.rootViewController
        while let presented = top?.presentedViewController { top = presented }
        return top
    }
}
