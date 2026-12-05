import Foundation
import SwiftUI

// MARK: - Woordenlijsten (zelfde vorm als `wordLists` op de website)

struct WordStats: Codable, Hashable {
    var correct: Int = 0
    var wrong: Int = 0

    var total: Int { correct + wrong }
}

struct Word: Codable, Hashable, Identifiable {
    var id: String = LoekID.make()
    var term: String
    var definition: String
    var stats: WordStats = WordStats()

    enum Mastery { case new, learning, mastered }

    /// Zelfde regel als de site: ≥ 5 keer goed en ≥ 80% goed.
    var mastery: Mastery {
        let total = stats.total
        if total == 0 { return .new }
        if stats.correct >= 5 && Double(stats.correct) / Double(total) >= 0.8 { return .mastered }
        return .learning
    }

    init(id: String = LoekID.make(), term: String, definition: String, stats: WordStats = WordStats()) {
        self.id = id
        self.term = term
        self.definition = definition
        self.stats = stats
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        id = (try? c.decode(String.self, forKey: .id)) ?? LoekID.make()
        term = (try? c.decode(String.self, forKey: .term)) ?? ""
        definition = (try? c.decode(String.self, forKey: .definition)) ?? ""
        stats = (try? c.decode(WordStats.self, forKey: .stats)) ?? WordStats()
    }
}

struct WordList: Codable, Hashable, Identifiable {
    var id: String = LoekID.make()
    var title: String
    var langFrom: String = "Nederlands"
    var langTo: String = "Engels"
    var subject: String = "engels"
    var icon: String = "fa-book"
    var isPublic: Bool = true
    var createdAt: Date = .now
    var lastStudied: Date?
    var words: [Word] = []

    // Alleen in de app (voor offline werken en synchroniseren).
    var updatedAt: Date = .now
    /// Er zijn lokale wijzigingen die nog naar de server moeten.
    var needsSync: Bool = true
    /// Ooit succesvol met de server gesynchroniseerd.
    var syncedAt: Date?

    enum Status: String { case notStarted = "not_started", inProgress = "in_progress", completed }

    var masteredCount: Int { words.filter { $0.mastery == .mastered }.count }
    var progress: Double { words.isEmpty ? 0 : Double(masteredCount) / Double(words.count) }
    var progressPct: Int { Int((progress * 100).rounded()) }
    var totalCorrect: Int { words.reduce(0) { $0 + $1.stats.correct } }
    var totalWrong: Int { words.reduce(0) { $0 + $1.stats.wrong } }

    var status: Status {
        if !words.isEmpty && words.allSatisfy({ $0.mastery == .mastered }) { return .completed }
        if lastStudied != nil || words.contains(where: { $0.mastery != .new }) { return .inProgress }
        return .notStarted
    }

    var subjectInfo: Subject { Subject.find(subject) }

    /// De 10 lastigste woorden (voor "Noodstop"), zelfde formule als de site.
    var hardestWords: [Word] {
        words.sorted { ($0.stats.wrong * 2 - $0.stats.correct) > ($1.stats.wrong * 2 - $1.stats.correct) }
            .prefix(10).map { $0 }
    }

    init(id: String = LoekID.make(), title: String, langFrom: String = "Nederlands", langTo: String = "Engels",
         subject: String = "engels", icon: String = "fa-book", isPublic: Bool = true, words: [Word] = []) {
        self.id = id
        self.title = title
        self.langFrom = langFrom
        self.langTo = langTo
        self.subject = subject
        self.icon = icon
        self.isPublic = isPublic
        self.words = words
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        id = (try? c.decode(String.self, forKey: .id)) ?? LoekID.make()
        title = (try? c.decode(String.self, forKey: .title)) ?? "Naamloos"
        langFrom = (try? c.decode(String.self, forKey: .langFrom)) ?? "Nederlands"
        langTo = (try? c.decode(String.self, forKey: .langTo)) ?? "Engels"
        subject = (try? c.decode(String.self, forKey: .subject)) ?? "other"
        icon = (try? c.decode(String.self, forKey: .icon)) ?? "fa-book"
        isPublic = (try? c.decode(Bool.self, forKey: .isPublic)) ?? true
        createdAt = (try? c.decode(Date.self, forKey: .createdAt)) ?? .now
        lastStudied = try? c.decode(Date.self, forKey: .lastStudied)
        words = (try? c.decode([Word].self, forKey: .words)) ?? []
        updatedAt = (try? c.decode(Date.self, forKey: .updatedAt)) ?? createdAt
        needsSync = (try? c.decode(Bool.self, forKey: .needsSync)) ?? true
        syncedAt = try? c.decode(Date.self, forKey: .syncedAt)
    }
}

enum LoekID {
    static func make() -> String { UUID().uuidString.lowercased() }
}

// MARK: - Vakken en talen

struct Subject: Identifiable, Hashable {
    let id: String
    let name: String
    let symbol: String
    let color: Color

    static let all: [Subject] = [
        Subject(id: "nederlands", name: "Nederlands", symbol: "flag.fill", color: .orange),
        Subject(id: "engels", name: "Engels", symbol: "flag.fill", color: .blue),
        Subject(id: "frans", name: "Frans", symbol: "flag.fill", color: .indigo),
        Subject(id: "duits", name: "Duits", symbol: "flag.fill", color: .red),
        Subject(id: "spaans", name: "Spaans", symbol: "flag.fill", color: .yellow),
        Subject(id: "italiaans", name: "Italiaans", symbol: "flag.fill", color: .green),
        Subject(id: "latijn", name: "Latijn", symbol: "book.pages.fill", color: .brown),
        Subject(id: "grieks", name: "Grieks", symbol: "building.columns.fill", color: .cyan),
        Subject(id: "natuurkunde", name: "Natuurkunde", symbol: "atom", color: .purple),
        Subject(id: "scheikunde", name: "Scheikunde", symbol: "flask.fill", color: .mint),
        Subject(id: "biologie", name: "Biologie", symbol: "leaf.fill", color: .green),
        Subject(id: "other", name: "Overig", symbol: "book.fill", color: .gray),
    ]

    static func find(_ id: String) -> Subject {
        all.first { $0.id == id } ?? all.first { $0.id == "other" }!
    }

    /// Naam om te tonen, in de taal van de app (`name` blijft de Nederlandse naam).
    var displayName: String { Languages.displayName(name) }

    /// Kies een vak dat bij een taal past (bijv. "Engels" → engels).
    static func forLanguage(_ language: String) -> Subject? {
        all.first { $0.name == language }
    }
}

enum Languages {
    static let all = ["Nederlands", "Engels", "Frans", "Duits", "Spaans", "Italiaans", "Portugees", "Latijn",
                      "Grieks", "Arabisch", "Turks", "Chinees", "Japans", "Koreaans", "Russisch", "Zweeds",
                      "Deens", "Noors", "Overig"]

    /// Naam van een taal (of vak) om te tonen, in de taal van de app. Opgeslagen
    /// waarden blijven de Nederlandse namen ("Engels", "Frans" …).
    static func displayName(_ name: String) -> String {
        switch name {
        case "Nederlands": String(localized: "Nederlands")
        case "Engels": String(localized: "Engels")
        case "Frans": String(localized: "Frans")
        case "Duits": String(localized: "Duits")
        case "Spaans": String(localized: "Spaans")
        case "Italiaans": String(localized: "Italiaans")
        case "Portugees": String(localized: "Portugees")
        case "Latijn": String(localized: "Latijn")
        case "Grieks": String(localized: "Grieks")
        case "Arabisch": String(localized: "Arabisch")
        case "Turks": String(localized: "Turks")
        case "Chinees": String(localized: "Chinees")
        case "Japans": String(localized: "Japans")
        case "Koreaans": String(localized: "Koreaans")
        case "Russisch": String(localized: "Russisch")
        case "Zweeds": String(localized: "Zweeds")
        case "Deens": String(localized: "Deens")
        case "Noors": String(localized: "Noors")
        case "Overig": String(localized: "Overig")
        case "Natuurkunde": String(localized: "Natuurkunde")
        case "Scheikunde": String(localized: "Scheikunde")
        case "Biologie": String(localized: "Biologie")
        default: name
        }
    }

    /// BCP-47-code voor uitspraak (AVSpeechSynthesizer).
    static func speechCode(for language: String) -> String? {
        [
            "Nederlands": "nl-NL", "Engels": "en-GB", "Frans": "fr-FR", "Duits": "de-DE", "Spaans": "es-ES",
            "Italiaans": "it-IT", "Portugees": "pt-PT", "Grieks": "el-GR", "Arabisch": "ar-SA", "Turks": "tr-TR",
            "Chinees": "zh-CN", "Japans": "ja-JP", "Koreaans": "ko-KR", "Russisch": "ru-RU", "Zweeds": "sv-SE",
            "Deens": "da-DK", "Noors": "nb-NO",
        ][language]
    }

    /// Speciale tekens per taal voor de hulpknoppen boven het toetsenbord.
    static func specialCharacters(for language: String) -> [String] {
        switch language {
        case "Frans": return ["é", "è", "ê", "ë", "à", "â", "ç", "î", "ï", "ô", "ù", "û", "œ"]
        case "Duits": return ["ä", "ö", "ü", "ß"]
        case "Spaans": return ["á", "é", "í", "ó", "ú", "ñ", "ü", "¿", "¡"]
        case "Italiaans": return ["à", "è", "é", "ì", "ò", "ù"]
        case "Portugees": return ["á", "â", "ã", "à", "ç", "é", "ê", "í", "ó", "ô", "õ", "ú"]
        case "Nederlands": return ["ë", "ï", "é", "è"]
        case "Zweeds", "Noors", "Deens": return ["å", "ä", "ö", "æ", "ø"]
        case "Turks": return ["ç", "ğ", "ı", "İ", "ö", "ş", "ü"]
        default: return []
        }
    }
}

// MARK: - Oefenen

enum StudyMode: String, CaseIterable, Identifiable, Codable {
    case steps, typing, cards, exam, connect

    var id: String { rawValue }

    var title: String {
        switch self {
        case .steps: String(localized: "Leren")
        case .typing: String(localized: "Typen")
        case .cards: String(localized: "Woordkaartjes")
        case .exam: String(localized: "Toets")
        case .connect: String(localized: "Koppelrace")
        }
    }

    var subtitle: String {
        switch self {
        case .steps: String(localized: "Stap voor stap: bekijken, kiezen, typen")
        case .typing: String(localized: "Typ het antwoord tot je het kent")
        case .cards: String(localized: "Omdraaien en vegen: ken je het?")
        case .exam: String(localized: "Elk woord één keer, cijfer aan het eind")
        case .connect: String(localized: "Koppel woorden tegen de klok")
        }
    }

    var symbol: String {
        switch self {
        case .steps: "stairs"
        case .typing: "keyboard"
        case .cards: "rectangle.on.rectangle.angled"
        case .exam: "checkmark.seal"
        case .connect: "timer"
        }
    }

    /// XP per goed antwoord (zelfde als de site).
    var xpPerCorrect: Int {
        switch self {
        case .typing, .exam: 15
        case .connect: 12
        default: 10
        }
    }
}

enum Direction: String, CaseIterable, Identifiable, Codable {
    case termToDefinition = "term-def", definitionToTerm = "def-term", mixed

    var id: String { rawValue }
    var title: String {
        switch self {
        case .termToDefinition: String(localized: "Woord → vertaling")
        case .definitionToTerm: String(localized: "Vertaling → woord")
        case .mixed: String(localized: "Door elkaar")
        }
    }
}

/// Instellingen die je vóór het oefenen kiest (standaardwaarden zoals op de site).
struct StudySettings: Codable, Hashable {
    var direction: Direction = .termToDefinition
    var acceptSlashAnswers = true
    var ignoreParentheses = true
    var ignorePunctuation = true
    var allowMinorTypos = false
    var caseSensitive = false
    var strictDiacritics = true
    var showSpecialCharacters = true

    // Alleen voor "Leren" (steps)
    var stageFlash = true
    var stageCopy = false
    var stageChoice = true
    var stageTyping = true
}

/// Eén vraag: wat je ziet en wat het goede antwoord is.
struct Question: Hashable {
    let word: Word
    let prompt: String
    let answer: String
    let isTermToDefinition: Bool
    let promptLanguage: String
    let answerLanguage: String

    init(word: Word, list: WordList, direction: Direction) {
        let forward: Bool
        switch direction {
        case .termToDefinition: forward = true
        case .definitionToTerm: forward = false
        case .mixed: forward = Bool.random()
        }
        self.word = word
        self.isTermToDefinition = forward
        self.prompt = forward ? word.term : word.definition
        self.answer = forward ? word.definition : word.term
        self.promptLanguage = forward ? list.langFrom : list.langTo
        self.answerLanguage = forward ? list.langTo : list.langFrom
    }
}

/// Resultaat van een oefensessie, voor het resultatenscherm en XP.
struct SessionResult: Hashable {
    struct Item: Hashable, Identifiable {
        var id: String { word.id }
        let word: Word
        var correct: Int
        var wrong: Int
        var lastAnswer: String?
    }

    let mode: StudyMode
    var items: [Item]
    var xpEarned: Int = 0

    var correct: Int { items.reduce(0) { $0 + $1.correct } }
    var wrong: Int { items.reduce(0) { $0 + $1.wrong } }
    var accuracy: Double {
        let total = correct + wrong
        return total == 0 ? 0 : Double(correct) / Double(total)
    }
    /// Cijfer 1–10 zoals op de site: 1 + nauwkeurigheid × 9.
    var grade: Double { ((1 + accuracy * 9) * 10).rounded() / 10 }
}
