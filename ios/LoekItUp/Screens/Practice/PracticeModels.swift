import Foundation
import Observation

// MARK: - Logboek van een sessie

/// Een fout antwoord, voor het overzicht na een toets.
struct PracticeMistake: Identifiable, Hashable {
    let id = UUID()
    let word: Word
    let prompt: String
    let given: String
    let expected: String
}

/// Houdt per woord bij hoe vaak het goed/fout ging (wordt een `SessionResult`).
struct PracticeLog {
    private(set) var order: [String] = []
    private(set) var items: [String: SessionResult.Item] = [:]
    private(set) var mistakes: [PracticeMistake] = []

    var correct: Int { items.values.reduce(0) { $0 + $1.correct } }
    var wrong: Int { items.values.reduce(0) { $0 + $1.wrong } }

    mutating func record(_ word: Word, correct: Bool, given: String? = nil, question: Question? = nil) {
        if items[word.id] == nil {
            order.append(word.id)
            items[word.id] = SessionResult.Item(word: word, correct: 0, wrong: 0, lastAnswer: nil)
        }
        if correct { items[word.id]?.correct += 1 } else { items[word.id]?.wrong += 1 }
        if let given { items[word.id]?.lastAnswer = given }
        if !correct, let given, let question {
            mistakes.append(PracticeMistake(word: word, prompt: question.prompt, given: given, expected: question.answer))
        }
    }

    /// "Dat bedoelde ik": het laatste foute antwoord telt alsnog als goed.
    mutating func override(_ word: Word) {
        guard var item = items[word.id] else { return }
        if item.wrong > 0 { item.wrong -= 1 }
        item.correct += 1
        items[word.id] = item
        if let index = mistakes.lastIndex(where: { $0.word.id == word.id }) {
            mistakes.remove(at: index)
        }
    }

    func result(mode: StudyMode) -> SessionResult {
        SessionResult(mode: mode, items: order.compactMap { items[$0] })
    }
}

// MARK: - Vraag op het scherm

struct PracticePrompt: Identifiable {
    enum Kind: Equatable {
        /// Bekijken: term + antwoord, "Ik snap het".
        case flash
        /// Overtypen terwijl het antwoord zichtbaar is.
        case copy
        /// Meerkeuze met vier opties.
        case choice([String])
        /// Zelf typen.
        case typing
        /// Herhaalronde met de foute woorden.
        case review
        /// Toetsvraag: geen feedback.
        case exam
    }

    let id = UUID()
    let question: Question
    let kind: Kind

    var isTyped: Bool {
        switch kind {
        case .copy, .typing, .review, .exam: true
        default: false
        }
    }

    var label: String {
        switch kind {
        case .flash: String(localized: "Bekijk het woord")
        case .copy: String(localized: "Typ het over")
        case .choice: String(localized: "Kies het goede antwoord")
        case .typing: String(localized: "Typ de vertaling")
        case .review: String(localized: "Herhaling")
        case .exam: String(localized: "Toets")
        }
    }

    var symbol: String {
        switch kind {
        case .flash: "eye.fill"
        case .copy: "pencil.line"
        case .choice: "list.bullet"
        case .typing: "keyboard.fill"
        case .review: "arrow.clockwise"
        case .exam: "checkmark.seal.fill"
        }
    }
}

// MARK: - Gedeeld protocol voor vraag-modi (Leren, Typen, Toets)

@MainActor
protocol PracticeQuestionEngine: AnyObject, Observable {
    var current: PracticePrompt? { get }
    var isFinished: Bool { get }
    var log: PracticeLog { get }
    var progressDone: Int { get }
    var progressTotal: Int { get }
    /// Toetsmodus: geen goed/fout tonen.
    var showsFeedback: Bool { get }
    var settings: StudySettings { get }
    /// Woorden die nog niet af zijn (om later verder te gaan).
    var remainingWordIDs: [String] { get }

    /// Getypt antwoord controleren en verwerken. Geeft terug of het goed was.
    func submit(_ answer: String) -> Bool
    /// Meerkeuze-optie kiezen.
    func choose(_ option: String) -> Bool
    /// "Ik snap het" bij een flitskaart.
    func acknowledge()
    /// "Dat bedoelde ik" na een fout getypt antwoord.
    func overrideLast()
    /// Naar de volgende vraag, alleen als `id` nog de huidige vraag is.
    func advance(from id: UUID)
}

extension PracticeQuestionEngine {
    func choose(_ option: String) -> Bool { false }
    func acknowledge() {}
    func overrideLast() {}
}

// MARK: - Herhaalronde (zelfde regels als de site)

struct PracticeReviewRound {
    private(set) var queue: [String]
    private(set) var index = 0
    private(set) var correctIDs: Set<String> = []
    let uniqueCount: Int

    init(wrongIDs: [String]) {
        var seen = Set<String>()
        let unique = wrongIDs.filter { seen.insert($0).inserted }
        queue = unique.shuffled()
        uniqueCount = unique.count
    }

    /// Volgend woord, of nil als de ronde klaar is.
    var nextID: String? {
        if correctIDs.count >= uniqueCount { return nil }
        if index >= queue.count { return nil }
        return queue[index]
    }

    mutating func answered(_ id: String, correct: Bool) {
        index += 1
        if correct { correctIDs.insert(id) } else { queue.append(id) }
    }

    /// Fout antwoord alsnog goedrekenen.
    mutating func overrideLastWrong(_ id: String) {
        if queue.last == id { queue.removeLast() }
        correctIDs.insert(id)
    }
}

// MARK: - Hulpfuncties

enum PracticeHelpers {
    /// De woorden om te oefenen: een selectie, of anders de hele lijst.
    static func words(in list: WordList, ids: [String]) -> [Word] {
        guard !ids.isEmpty else { return list.words }
        let set = Set(ids)
        let selected = list.words.filter { set.contains($0.id) }
        return selected.isEmpty ? list.words : selected
    }

    /// Drie lastige afleiders: de antwoorden die het meest op het goede lijken.
    static func distractors(for question: Question, in list: WordList, count: Int = 3) -> [String] {
        let correctNorm = AnswerChecker.similarityForm(question.answer)
        var seen = Set<String>()
        var scored: [(value: String, score: Double)] = []
        for word in list.words where word.id != question.word.id {
            let value = question.isTermToDefinition ? word.definition : word.term
            let norm = AnswerChecker.similarityForm(value)
            guard !norm.isEmpty, norm != correctNorm, seen.insert(norm).inserted else { continue }
            scored.append((value, AnswerChecker.similarity(value, question.answer)))
        }
        return scored.sorted { $0.score > $1.score }.prefix(count).map(\.value)
    }

    static func choiceOptions(for question: Question, in list: WordList) -> [String] {
        ([question.answer] + distractors(for: question, in: list)).shuffled()
    }
}
