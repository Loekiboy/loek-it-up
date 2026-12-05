import UIKit
import WebKit

/// Ontvangt berichten van de site (via `bridge.js`) en voert ze native uit:
/// trillen (haptics), kopiëren naar het klembord en het iOS-deelmenu.
@MainActor
final class NativeBridge: NSObject, WKScriptMessageHandler {
    static let handlerName = "loek"

    weak var webView: WKWebView?

    /// Het script dat in elke pagina wordt geïnjecteerd (staat in bridge.js in de bundle).
    static let injectedScript: String = {
        guard let url = Bundle.main.url(forResource: "bridge", withExtension: "js"),
              let source = try? String(contentsOf: url, encoding: .utf8) else { return "" }
        return source.replacingOccurrences(of: "__PUBLIC_SITE_URL__",
                                           with: LocalSchemeHandler.publicSiteURL.absoluteString)
    }()

    func userContentController(_ userContentController: WKUserContentController,
                               didReceive message: WKScriptMessage) {
        guard let body = message.body as? [String: Any], let type = body["type"] as? String else { return }

        switch type {
        case "haptic":
            Haptics.play(body["style"] as? String ?? "light")

        case "copy":
            UIPasteboard.general.string = body["text"] as? String ?? ""

        case "share":
            share(text: body["text"] as? String, url: (body["url"] as? String).flatMap(URL.init(string:)))

        default:
            break
        }
    }

    private func share(text: String?, url: URL?) {
        var items: [Any] = []
        if let text, !text.isEmpty { items.append(text) }
        if let url { items.append(url) }
        guard !items.isEmpty, let webView, let presenter = webView.topViewController else { return }

        let sheet = UIActivityViewController(activityItems: items, applicationActivities: nil)
        // iPad: deelmenu vanuit het midden van het scherm tonen.
        sheet.popoverPresentationController?.sourceView = webView
        sheet.popoverPresentationController?.sourceRect = CGRect(x: webView.bounds.midX, y: webView.bounds.midY, width: 1, height: 1)
        sheet.popoverPresentationController?.permittedArrowDirections = []
        presenter.present(sheet, animated: true)
    }
}

enum Haptics {
    @MainActor
    static func play(_ style: String) {
        switch style {
        case "success", "complete":
            UINotificationFeedbackGenerator().notificationOccurred(.success)
        case "error":
            UINotificationFeedbackGenerator().notificationOccurred(.error)
        case "warning":
            UINotificationFeedbackGenerator().notificationOccurred(.warning)
        case "heavy":
            UIImpactFeedbackGenerator(style: .heavy).impactOccurred()
        case "medium":
            UIImpactFeedbackGenerator(style: .medium).impactOccurred()
        case "selection":
            UISelectionFeedbackGenerator().selectionChanged()
        default:
            UIImpactFeedbackGenerator(style: .light).impactOccurred()
        }
    }
}

/// Voorkomt een retain-cycle tussen WKUserContentController en de bridge.
final class WeakMessageHandler: NSObject, WKScriptMessageHandler {
    private weak var target: WKScriptMessageHandler?

    init(_ target: WKScriptMessageHandler) { self.target = target }

    func userContentController(_ userContentController: WKUserContentController,
                               didReceive message: WKScriptMessage) {
        target?.userContentController(userContentController, didReceive: message)
    }
}
