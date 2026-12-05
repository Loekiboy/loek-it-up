import Foundation

/// Praat met de eigen PHP-API van de website (`api/?action=…`).
/// Inloggen gaat via een HttpOnly-cookie die URLSession zelf bewaart.
actor APIClient {
    static let shared = APIClient()

    static let siteURL = URL(string: "https://loek.oerlemans.tv/loek-it-up/")!
    static let apiURL = siteURL.appendingPathComponent("api/")

    struct User: Codable, Hashable { let id: String; let email: String }

    struct APIError: LocalizedError {
        let message: String
        let status: Int
        var errorDescription: String? { message }
        var isUnauthorized: Bool { status == 401 }
    }

    /// Een lijst zoals de server hem teruggeeft (snake_case).
    struct ListRow: Codable {
        var id: String
        var title: String
        var lang_from: String?
        var lang_to: String?
        var subject: String?
        var icon: String?
        var words: [Word]?
        var is_public: Bool?
        var last_studied: String?
        var created_at: String?
        var updated_at: String?

        func toWordList() -> WordList {
            var list = WordList(id: id, title: title, langFrom: lang_from ?? "Nederlands", langTo: lang_to ?? "Engels",
                                subject: subject ?? "other", icon: icon ?? "fa-book", isPublic: is_public ?? true,
                                words: words ?? [])
            list.createdAt = created_at.flatMap(APIClient.parseDate) ?? .now
            list.lastStudied = last_studied.flatMap(APIClient.parseDate)
            list.updatedAt = updated_at.flatMap(APIClient.parseDate) ?? list.createdAt
            list.needsSync = false
            list.syncedAt = .now
            return list
        }
    }

    /// Gedeelde lijst (share_create / share_get).
    struct SharedList: Codable {
        var title: String
        var langFrom: String
        var langTo: String
        var words: [SharedWord]
        struct SharedWord: Codable { var term: String; var definition: String }
    }

    private struct ErrorBody: Decodable { let error: String? }

    private let session: URLSession
    private let decoder = JSONDecoder()

    init() {
        let config = URLSessionConfiguration.default
        config.httpCookieStorage = .shared
        config.httpCookieAcceptPolicy = .always
        config.timeoutIntervalForRequest = 20
        config.waitsForConnectivity = false
        session = URLSession(configuration: config)
    }

    // MARK: Account

    func currentUser() async throws -> User? {
        struct R: Decodable { let user: User? }
        return try await call("session", as: R.self).user
    }

    func login(email: String, password: String) async throws -> User {
        struct R: Decodable { let user: User }
        return try await call("login", body: ["email": email, "password": password], as: R.self).user
    }

    func signup(email: String, password: String) async throws -> User {
        struct R: Decodable { let user: User }
        return try await call("signup", body: ["email": email, "password": password], as: R.self).user
    }

    func logout() async throws {
        struct R: Decodable {}
        _ = try await call("logout", body: [String: String](), as: R.self)
    }

    // MARK: Lijsten

    func fetchLists() async throws -> [WordList] {
        struct R: Decodable { let lists: [ListRow] }
        return try await call("lists", as: R.self).lists.map { $0.toWordList() }
    }

    /// Slaat een lijst op. De server kan een nieuw id geven; gebruik de teruggegeven lijst.
    func save(_ list: WordList) async throws -> WordList {
        struct Body: Encodable {
            let id: String, title: String, lang_from: String, lang_to: String, subject: String, icon: String
            let words: [Word], is_public: Bool, search_text: String, status: String
            let progress_pct: Int, total_correct: Int, total_wrong: Int, last_studied: String?
        }
        struct R: Decodable { let list: ListRow }
        let searchText = ([list.title] + list.words.flatMap { [$0.term, $0.definition] })
            .joined(separator: " ").prefix(2000)
        let body = Body(id: list.id, title: list.title, lang_from: list.langFrom, lang_to: list.langTo,
                        subject: list.subject, icon: list.icon, words: list.words, is_public: list.isPublic,
                        search_text: String(searchText), status: list.status.rawValue,
                        progress_pct: list.progressPct, total_correct: list.totalCorrect,
                        total_wrong: list.totalWrong, last_studied: list.lastStudied.map(Self.formatDate))
        return try await call("list_save", body: body, as: R.self).list.toWordList()
    }

    func delete(listID: String) async throws {
        struct R: Decodable {}
        _ = try await call("list_delete", body: ["id": listID], as: R.self)
    }

    func searchPublic(_ query: String) async throws -> [WordList] {
        struct R: Decodable { let lists: [ListRow] }
        return try await call("public_search", query: ["q": query], as: R.self).lists.map { $0.toWordList() }
    }

    // MARK: Delen

    func createShareLink(for list: WordList) async throws -> URL {
        struct Body: Encodable { let data: SharedList }
        struct R: Decodable { let id: String }
        let shared = SharedList(title: list.title, langFrom: list.langFrom, langTo: list.langTo,
                                words: list.words.map { .init(term: $0.term, definition: $0.definition) })
        let id = try await call("share_create", body: Body(data: shared), as: R.self).id
        var components = URLComponents(url: Self.siteURL, resolvingAgainstBaseURL: false)!
        components.queryItems = [URLQueryItem(name: "share", value: id)]
        return components.url!
    }

    func fetchShared(id: String) async throws -> SharedList {
        struct R: Decodable { let data: SharedList }
        return try await call("share_get", query: ["id": id], as: R.self).data
    }

    func sendFeedback(type: String, subject: String, description: String, email: String?) async throws {
        struct Body: Encodable { let type: String, subject: String, description: String, email: String? }
        struct R: Decodable {}
        _ = try await call("feedback", body: Body(type: type, subject: subject, description: description, email: email), as: R.self)
    }

    // MARK: Basis

    private func call<R: Decodable>(_ action: String, query: [String: String] = [:], as: R.Type) async throws -> R {
        try await send(action, query: query, body: Optional<String>.none, as: R.self)
    }

    private func call<B: Encodable, R: Decodable>(_ action: String, body: B, as: R.Type) async throws -> R {
        try await send(action, query: [:], body: body, as: R.self)
    }

    private func send<B: Encodable, R: Decodable>(_ action: String, query: [String: String], body: B?, as: R.Type) async throws -> R {
        var components = URLComponents(url: Self.apiURL, resolvingAgainstBaseURL: false)!
        components.queryItems = [URLQueryItem(name: "action", value: action)]
            + query.map { URLQueryItem(name: $0.key, value: $0.value) }
        var request = URLRequest(url: components.url!)
        request.setValue("application/json", forHTTPHeaderField: "Accept")
        request.setValue("LoekItUp-iOS", forHTTPHeaderField: "X-Loek-Client")
        if let body {
            request.httpMethod = "POST"
            request.setValue("application/json", forHTTPHeaderField: "Content-Type")
            request.httpBody = try JSONEncoder().encode(body)
        }

        let (data, response) = try await session.data(for: request)
        let status = (response as? HTTPURLResponse)?.statusCode ?? 0
        guard (200..<300).contains(status) else {
            let message = (try? decoder.decode(ErrorBody.self, from: data))?.error ?? String(localized: "Serverfout (\(status))")
            throw APIError(message: message, status: status)
        }
        if data.isEmpty, let empty = try? decoder.decode(R.self, from: Data("{}".utf8)) { return empty }
        return try decoder.decode(R.self, from: data)
    }

    // MARK: Datums (server gebruikt ISO 8601)

    nonisolated static func parseDate(_ string: String) -> Date? {
        let withFraction = ISO8601DateFormatter()
        withFraction.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        if let d = withFraction.date(from: string) { return d }
        let plain = ISO8601DateFormatter()
        if let d = plain.date(from: string) { return d }
        // MySQL-formaat "2025-01-31 12:34:56"
        let mysql = DateFormatter()
        mysql.locale = Locale(identifier: "en_US_POSIX")
        mysql.timeZone = TimeZone(identifier: "UTC")
        mysql.dateFormat = "yyyy-MM-dd HH:mm:ss"
        return mysql.date(from: string)
    }

    nonisolated static func formatDate(_ date: Date) -> String {
        let f = ISO8601DateFormatter()
        f.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        return f.string(from: date)
    }
}
