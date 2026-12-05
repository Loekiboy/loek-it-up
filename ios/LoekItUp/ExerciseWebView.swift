import SafariServices
import SwiftUI
import WebKit

/// Toont een van de oefen-subsites van de website (Duits, Frans, Latijn, …).
/// De bestanden zitten in de app-bundle, dus dit werkt volledig offline.
struct ExerciseWebView: View {
    let title: String
    /// Pad binnen de site, bijvoorbeeld `du/` of `la/betr_vnw/`.
    let path: String

    @Environment(\.dismiss) private var dismiss
    @StateObject private var model = ExerciseWebModel()

    var body: some View {
        ExerciseWebContainer(model: model)
            .ignoresSafeArea(edges: .bottom)
            .background(Color("LaunchBackground"))
            .navigationTitle(title)
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    Button("Opnieuw", systemImage: "arrow.clockwise") { model.webView.reload() }
                }
            }
            .onAppear {
                model.onLeaveSubsite = { dismiss() }
                model.load(path: path)
            }
    }
}

@MainActor
final class ExerciseWebModel: NSObject, ObservableObject {
    let webView: WKWebView
    private let schemeHandler = LocalSchemeHandler()
    private var loadedPath: String?
    var onLeaveSubsite: (() -> Void)?

    override init() {
        let config = WKWebViewConfiguration()
        config.setURLSchemeHandler(schemeHandler, forURLScheme: LocalSchemeHandler.scheme)
        config.websiteDataStore = .default()
        config.allowsInlineMediaPlayback = true
        config.mediaTypesRequiringUserActionForPlayback = []
        webView = WKWebView(frame: .zero, configuration: config)
        webView.isOpaque = false
        webView.backgroundColor = .clear
        webView.allowsBackForwardNavigationGestures = true
        #if DEBUG
        if #available(iOS 16.4, *) { webView.isInspectable = true }
        #endif
        super.init()
        webView.navigationDelegate = self
        webView.uiDelegate = self
    }

    func load(path: String) {
        guard loadedPath != path, let url = URL(string: path, relativeTo: LocalSchemeHandler.startURL) else { return }
        loadedPath = path
        webView.load(URLRequest(url: url.absoluteURL))
    }

    /// De subsites linken terug naar de hoofdsite (`../index.html`); in de app sluiten we dan.
    private static func isMainSite(_ url: URL) -> Bool {
        let publicBase = LocalSchemeHandler.publicSiteURL.absoluteString
        if url.scheme == LocalSchemeHandler.scheme {
            return url.path == "/" || url.path == "/index.html" || url.path.isEmpty
        }
        let absolute = url.absoluteString
        return absolute == publicBase || absolute.hasPrefix(publicBase + "index.html") || absolute.hasPrefix(publicBase + "?")
    }

    /// Links naar de publieke site die naar een subsite wijzen: in de app openen.
    private static func bundledURL(for url: URL) -> URL? {
        let publicBase = LocalSchemeHandler.publicSiteURL.absoluteString
        guard url.absoluteString.hasPrefix(publicBase) else { return nil }
        let rest = String(url.absoluteString.dropFirst(publicBase.count))
        guard ["du/", "fa/", "la/", "en/", "aoristus/"].contains(where: rest.hasPrefix) else { return nil }
        return URL(string: rest, relativeTo: LocalSchemeHandler.startURL)?.absoluteURL
    }

    fileprivate func openExternally(_ url: URL) {
        guard let presenter = webView.topViewController else { return UIApplication.shared.open(url) }
        presenter.present(SFSafariViewController(url: url), animated: true)
    }
}

extension ExerciseWebModel: WKNavigationDelegate {
    func webView(_ webView: WKWebView,
                 decidePolicyFor navigationAction: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        guard let url = navigationAction.request.url else { return decisionHandler(.cancel) }
        let isMainFrame = navigationAction.targetFrame?.isMainFrame ?? true

        if isMainFrame, navigationAction.navigationType == .linkActivated, Self.isMainSite(url) {
            decisionHandler(.cancel)
            onLeaveSubsite?()
            return
        }

        switch url.scheme?.lowercased() {
        case LocalSchemeHandler.scheme, "about", "blob", "data":
            decisionHandler(.allow)
        case "http", "https":
            guard isMainFrame else { return decisionHandler(.allow) }
            decisionHandler(.cancel)
            if let local = Self.bundledURL(for: url) {
                webView.load(URLRequest(url: local))
            } else {
                openExternally(url)
            }
        default:
            decisionHandler(.cancel)
            UIApplication.shared.open(url)
        }
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        webView.reload()
    }
}

extension ExerciseWebModel: WKUIDelegate {
    func webView(_ webView: WKWebView,
                 createWebViewWith configuration: WKWebViewConfiguration,
                 for navigationAction: WKNavigationAction,
                 windowFeatures: WKWindowFeatures) -> WKWebView? {
        if let url = navigationAction.request.url {
            if let local = Self.bundledURL(for: url) ?? (url.scheme == LocalSchemeHandler.scheme ? url : nil) {
                webView.load(URLRequest(url: local))
            } else {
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
        guard let presenter = webView.topViewController else { return completionHandler() }
        presenter.present(alert, animated: true)
    }

    func webView(_ webView: WKWebView,
                 runJavaScriptConfirmPanelWithMessage message: String,
                 initiatedByFrame frame: WKFrameInfo,
                 completionHandler: @escaping (Bool) -> Void) {
        let alert = UIAlertController(title: nil, message: message, preferredStyle: .alert)
        alert.addAction(UIAlertAction(title: "Annuleren", style: .cancel) { _ in completionHandler(false) })
        alert.addAction(UIAlertAction(title: "OK", style: .default) { _ in completionHandler(true) })
        guard let presenter = webView.topViewController else { return completionHandler(false) }
        presenter.present(alert, animated: true)
    }
}

private struct ExerciseWebContainer: UIViewRepresentable {
    @ObservedObject var model: ExerciseWebModel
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
