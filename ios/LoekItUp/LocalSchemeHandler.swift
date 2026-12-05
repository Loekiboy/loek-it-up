import Foundation
import UniformTypeIdentifiers
@preconcurrency import WebKit

/// Serveert de ingebouwde website onder `loekitup://app/…` en stuurt
/// alle verzoeken naar `loekitup://app/api/…` door naar de echte server.
///
/// Zo werkt de app offline (de site zit in de bundle), terwijl inloggen,
/// cloud-sync en deellinks gewoon via de eigen PHP-API blijven lopen.
/// De inlogcookie wordt native bewaard (HTTPCookieStorage) en is dus nooit
/// zichtbaar voor JavaScript.
@MainActor
final class LocalSchemeHandler: NSObject, WKURLSchemeHandler {
    static let scheme = "loekitup"
    static let host = "app"
    static let startURL = URL(string: "\(scheme)://\(host)/")!

    /// De publieke site; hier draait ook de API.
    static let publicSiteURL = URL(string: "https://loek.oerlemans.tv/loek-it-up/")!
    static let apiBaseURL = publicSiteURL.appendingPathComponent("api/")

    private let webRoot: URL
    private let session: URLSession
    /// Taken die nog lopen; naar gestopte of afgeronde taken mogen we niets meer sturen.
    private var activeTasks = Set<ObjectIdentifier>()
    private var runningRequests = [ObjectIdentifier: URLSessionDataTask]()

    override init() {
        webRoot = Bundle.main.resourceURL!.appendingPathComponent("Web", isDirectory: true)

        let config = URLSessionConfiguration.default
        config.httpCookieStorage = .shared
        config.httpCookieAcceptPolicy = .always
        config.httpShouldSetCookies = true
        config.timeoutIntervalForRequest = 30
        session = URLSession(configuration: config)
        super.init()
    }

    // MARK: WKURLSchemeHandler

    func webView(_ webView: WKWebView, start urlSchemeTask: WKURLSchemeTask) {
        guard let url = urlSchemeTask.request.url else {
            urlSchemeTask.didFailWithError(URLError(.badURL))
            return
        }
        activeTasks.insert(ObjectIdentifier(urlSchemeTask as AnyObject))
        let path = url.path.isEmpty ? "/" : url.path
        if path == "/api" || path.hasPrefix("/api/") {
            proxyToServer(urlSchemeTask, url: url, path: path)
        } else {
            serveBundledFile(urlSchemeTask, url: url, path: path)
        }
    }

    func webView(_ webView: WKWebView, stop urlSchemeTask: WKURLSchemeTask) {
        let id = ObjectIdentifier(urlSchemeTask as AnyObject)
        activeTasks.remove(id)
        runningRequests.removeValue(forKey: id)?.cancel()
    }

    // MARK: Ingebouwde bestanden

    private func serveBundledFile(_ task: WKURLSchemeTask, url: URL, path: String) {
        var relative = path.removingPercentEncoding ?? path
        while relative.hasPrefix("/") { relative.removeFirst() }

        var fileURL = webRoot.appendingPathComponent(relative).standardizedFileURL
        var isDirectory: ObjCBool = false
        if FileManager.default.fileExists(atPath: fileURL.path, isDirectory: &isDirectory), isDirectory.boolValue {
            fileURL = fileURL.appendingPathComponent("index.html")
        }

        // Nooit buiten de Web-map lezen.
        guard fileURL.path.hasPrefix(webRoot.standardizedFileURL.path),
              let data = try? Data(contentsOf: fileURL) else {
            let body = Data("Niet gevonden: \(path)".utf8)
            respond(task, url: url, status: 404, headers: ["Content-Type": "text/plain; charset=utf-8"], body: body)
            return
        }

        respond(task, url: url, status: 200, headers: [
            "Content-Type": Self.mimeType(for: fileURL),
            "Content-Length": String(data.count),
            "Cache-Control": "no-cache",
        ], body: data)
    }

    private static func mimeType(for fileURL: URL) -> String {
        let ext = fileURL.pathExtension.lowercased()
        let overrides = [
            "js": "text/javascript", "mjs": "text/javascript", "css": "text/css",
            "html": "text/html", "json": "application/json", "svg": "image/svg+xml",
            "woff2": "font/woff2", "woff": "font/woff", "ttf": "font/ttf", "mp3": "audio/mpeg",
        ]
        let mime = overrides[ext] ?? UTType(filenameExtension: ext)?.preferredMIMEType ?? "application/octet-stream"
        let isText = mime.hasPrefix("text/") || mime == "application/json" || mime == "image/svg+xml"
        return isText ? "\(mime); charset=utf-8" : mime
    }

    // MARK: API-proxy

    private func proxyToServer(_ task: WKURLSchemeTask, url: URL, path: String) {
        let apiPath = path.dropFirst("/api".count).drop(while: { $0 == "/" })
        var components = URLComponents(url: Self.apiBaseURL.appendingPathComponent(String(apiPath)),
                                       resolvingAgainstBaseURL: false)!
        components.percentEncodedQuery = URLComponents(url: url, resolvingAgainstBaseURL: false)?.percentEncodedQuery
        guard let remoteURL = components.url else {
            finish(task, error: URLError(.badURL))
            return
        }

        let original = task.request
        var request = URLRequest(url: remoteURL, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 30)
        request.httpMethod = original.httpMethod ?? "GET"
        for header in ["Content-Type", "Accept", "Accept-Language"] {
            if let value = original.value(forHTTPHeaderField: header) {
                request.setValue(value, forHTTPHeaderField: header)
            }
        }
        request.setValue("LoekItUp-iOS/\(Self.appVersion)", forHTTPHeaderField: "X-Loek-Client")
        request.httpBody = original.httpBody ?? Self.readAll(original.httpBodyStream)

        let id = ObjectIdentifier(task as AnyObject)
        // WebKit-taken zijn niet Sendable; we gebruiken ze alleen weer op de main actor.
        nonisolated(unsafe) let task = task
        let dataTask = session.dataTask(with: request) { [weak self] data, response, error in
            Task { @MainActor in
                guard let self else { return }
                self.runningRequests.removeValue(forKey: id)
                guard self.activeTasks.contains(id) else { return }

                if let error {
                    self.finish(task, error: error)
                    return
                }
                let http = response as? HTTPURLResponse
                var headers: [String: String] = [:]
                for (key, value) in http?.allHeaderFields ?? [:] {
                    guard let key = key as? String, let value = value as? String else { continue }
                    // URLSession pakt de body al uit en beheert cookies zelf.
                    let lower = key.lowercased()
                    if ["content-encoding", "content-length", "set-cookie", "transfer-encoding"].contains(lower) { continue }
                    headers[key] = value
                }
                let body = data ?? Data()
                headers["Content-Length"] = String(body.count)
                self.respond(task, url: url, status: http?.statusCode ?? 502, headers: headers, body: body)
            }
        }
        runningRequests[id] = dataTask
        dataTask.resume()
    }

    private static func readAll(_ stream: InputStream?) -> Data? {
        guard let stream else { return nil }
        stream.open()
        defer { stream.close() }
        var data = Data()
        var buffer = [UInt8](repeating: 0, count: 16 * 1024)
        while stream.hasBytesAvailable {
            let count = stream.read(&buffer, maxLength: buffer.count)
            if count <= 0 { break }
            data.append(buffer, count: count)
        }
        return data
    }

    private static var appVersion: String {
        Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String ?? "1.0"
    }

    // MARK: Antwoorden

    private func respond(_ task: WKURLSchemeTask, url: URL, status: Int, headers: [String: String], body: Data) {
        let id = ObjectIdentifier(task as AnyObject)
        guard activeTasks.remove(id) != nil else { return }
        let response = HTTPURLResponse(url: url, statusCode: status, httpVersion: "HTTP/1.1", headerFields: headers)!
        task.didReceive(response)
        task.didReceive(body)
        task.didFinish()
    }

    private func finish(_ task: WKURLSchemeTask, error: Error) {
        let id = ObjectIdentifier(task as AnyObject)
        guard activeTasks.remove(id) != nil else { return }
        task.didFailWithError(error)
    }
}
