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

// MARK: - Fouten van de laatste sessie ("Oefen je fouten opnieuw")

/// De woorden die in de laatst afgeronde sessie van een lijst fout gingen, met de
/// modus en instellingen van die sessie, zodat je precies dezelfde oefening kunt
/// herhalen met alleen die woorden.
struct PracticeMistakeSet: Codable, Hashable {
    /// Een fout woord. Term en vertaling zijn een reserve om het woord terug te vinden
    /// als het id onverhoopt niet meer bestaat.
    struct Entry: Codable, Hashable {
        var wordID: String
        var term: String
        var definition: String
    }

    var listID: String
    var mode: StudyMode
    var settings: StudySettings
    var entries: [Entry]
    var savedAt: Date

    init(listID: String, mode: StudyMode, settings: StudySettings, entries: [Entry], savedAt: Date = .now) {
        self.listID = listID
        self.mode = mode
        self.settings = settings
        self.entries = entries
        self.savedAt = savedAt
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        listID = try c.decode(String.self, forKey: .listID)
        mode = (try? c.decode(StudyMode.self, forKey: .mode)) ?? .typing
        // Nieuwe instellingen in een latere versie mogen oude gegevens niet onleesbaar maken.
        settings = (try? c.decode(StudySettings.self, forKey: .settings)) ?? StudySettings()
        entries = (try? c.decode([Entry].self, forKey: .entries)) ?? []
        savedAt = (try? c.decode(Date.self, forKey: .savedAt)) ?? .now
    }

    /// Sleutel voor woorden zonder (bekend) id: genormaliseerde term|vertaling.
    static func key(term: String, definition: String) -> String {
        func norm(_ s: String) -> String {
            s.trimmingCharacters(in: .whitespacesAndNewlines)
                .folding(options: [.caseInsensitive, .widthInsensitive], locale: nil)
        }
        return norm(term) + "|" + norm(definition)
    }

    /// De fout gemaakte woorden die nu nog in de lijst staan (bewerkte woorden houden hun id;
    /// verwijderde woorden vallen weg).
    func words(in list: WordList) -> [Word] {
        let byID = Dictionary(list.words.map { ($0.id, $0) }, uniquingKeysWith: { first, _ in first })
        let byKey = Dictionary(list.words.map { (Self.key(term: $0.term, definition: $0.definition), $0) },
                               uniquingKeysWith: { first, _ in first })
        var seen = Set<String>()
        return entries.compactMap { entry in
            guard let word = byID[entry.wordID] ?? byKey[Self.key(term: entry.term, definition: entry.definition)],
                  seen.insert(word.id).inserted else { return nil }
            return word
        }
    }
}

/// Fouten van de laatste afgeronde sessie per lijst (JSON in UserDefaults).
enum PracticeMistakeSets {
    /// Ook te gebruiken met `@AppStorage(PracticeMistakeSets.storageKey) var raw = Data()`,
    /// zodat schermen vanzelf bijwerken.
    static let storageKey = "practice.mistakeSets"

    static func decode(_ data: Data) -> [String: PracticeMistakeSet] {
        guard !data.isEmpty,
              let decoded = try? JSONDecoder().decode([String: PracticeMistakeSet].self, from: data)
        else { return [:] }
        return decoded
    }

    private static func load() -> [String: PracticeMistakeSet] {
        decode(UserDefaults.standard.data(forKey: storageKey) ?? Data())
    }

    private static func store(_ sets: [String: PracticeMistakeSet]) {
        if sets.isEmpty {
            UserDefaults.standard.removeObject(forKey: storageKey)
        } else if let data = try? JSONEncoder().encode(sets) {
            UserDefaults.standard.set(data, forKey: storageKey)
        }
    }

    static func set(for listID: String) -> PracticeMistakeSet? {
        load()[listID]
    }

    /// Na een afgeronde sessie: de woorden die fout gingen bewaren, of alles wissen
    /// als er niets fout ging (ook na een sessie met alleen de fouten).
    static func update(listID: String, mode: StudyMode, settings: StudySettings, result: SessionResult) {
        let wrong = result.items.filter { $0.wrong > 0 }.map {
            PracticeMistakeSet.Entry(wordID: $0.word.id, term: $0.word.term, definition: $0.word.definition)
        }
        var all = load()
        if wrong.isEmpty {
            guard all.removeValue(forKey: listID) != nil else { return }
        } else {
            all[listID] = PracticeMistakeSet(listID: listID, mode: mode, settings: settings, entries: wrong)
        }
        store(all)
    }

    static func clear(listID: String) {
        var all = load()
        guard all.removeValue(forKey: listID) != nil else { return }
        store(all)
    }
}
