import Foundation

/// Een gestopte oefensessie die later verder kan ("Ga verder").
struct PracticeSavedSession: Codable, Hashable {
    /// Wat er al per woord is geoefend (alleen ter informatie: het is al opgeslagen in de lijst).
    struct WordResult: Codable, Hashable {
        var wordID: String
        var correct: Int
        var wrong: Int
    }

    var listID: String
    var mode: StudyMode
    var settings: StudySettings
    /// Woorden die nog niet af zijn, in de volgorde waarin ze terugkomen.
    var remainingWordIDs: [String]
    /// Woorden die al af zijn (voor de voortgangsbalk).
    var doneCount: Int
    /// Aantal woorden van de oorspronkelijke sessie.
    var totalCount: Int
    var savedAt: Date
    /// Resultaten van de eerdere delen van deze sessie.
    var results: [WordResult] = []
}

/// Bewaarde sessies per lijst (JSON in UserDefaults).
enum PracticeSavedSessions {
    private static let key = "practice.savedSessions"

    private static func load() -> [String: PracticeSavedSession] {
        guard let data = UserDefaults.standard.data(forKey: key),
              let decoded = try? JSONDecoder().decode([String: PracticeSavedSession].self, from: data)
        else { return [:] }
        return decoded
    }

    private static func store(_ sessions: [String: PracticeSavedSession]) {
        if sessions.isEmpty {
            UserDefaults.standard.removeObject(forKey: key)
        } else if let data = try? JSONEncoder().encode(sessions) {
            UserDefaults.standard.set(data, forKey: key)
        }
    }

    static func save(_ s: PracticeSavedSession) {
        var all = load()
        all[s.listID] = s
        store(all)
    }

    static func session(for listID: String) -> PracticeSavedSession? {
        guard let saved = load()[listID], !saved.remainingWordIDs.isEmpty else { return nil }
        return saved
    }

    static func clear(listID: String) {
        var all = load()
        guard all.removeValue(forKey: listID) != nil else { return }
        store(all)
    }
}
