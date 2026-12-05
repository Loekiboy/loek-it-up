import Foundation
import Observation

/// "Leren": elk woord loopt de gekozen stappen door (bekijken → overtypen → kiezen → typen),
/// met een rollend venster van 4 woorden die om de beurt langskomen. Daarna een herhaalronde.
@MainActor
@Observable
final class PracticeStepsEngine: PracticeQuestionEngine {
    enum Stage: String, CaseIterable { case flash, copy, choice, typing }

    private struct WordProgress {
        var phase: Stage?
        var done = false
        var typingRemaining = 1
        var typingCooldown = 0
    }

    let list: WordList
    let settings: StudySettings
    let showsFeedback = true

    private(set) var current: PracticePrompt?
    private(set) var isFinished = false
    private(set) var log = PracticeLog()

    private let words: [Word]
    private let stages: [Stage]
    private var progress: [String: WordProgress] = [:]
    private var activeSlots: [String] = []
    private var nextWordIndex = 0
    private var slotIndex = 0
    private var roundVisits = 0
    private var learned: [String] = []
    private var wrongWords: [String] = []
    private var review: PracticeReviewRound?
    private var undoLastWrong: (() -> Void)?

    init(list: WordList, words: [Word], settings: StudySettings) {
        self.list = list
        self.settings = settings
        self.words = words.shuffled()
        var stages: [Stage] = []
        if settings.stageFlash { stages.append(.flash) }
        if settings.stageCopy { stages.append(.copy) }
        if settings.stageChoice { stages.append(.choice) }
        if settings.stageTyping { stages.append(.typing) }
        self.stages = stages.isEmpty ? [.typing] : stages
        for word in self.words {
            progress[word.id] = WordProgress(phase: self.stages.first)
        }
        fillActiveSlots()
        showNext()
    }

    // MARK: Voortgang

    var progressTotal: Int {
        let reviewTotal = Set(wrongWords).count
        return words.count + reviewTotal
    }

    var progressDone: Int {
        min(progressTotal, learned.count + (review?.correctIDs.count ?? 0))
    }

    var isReviewing: Bool { review != nil }

    /// Eerst de woorden die nu "op tafel" liggen, dan de rest, dan foute woorden die nog herhaald moeten worden.
    var remainingWordIDs: [String] {
        var result: [String] = []
        var seen = Set<String>()
        func add(_ id: String) { if seen.insert(id).inserted { result.append(id) } }
        for id in activeSlots where progress[id]?.done == false { add(id) }
        for word in words where progress[word.id]?.done == false { add(word.id) }
        let reviewed = review?.correctIDs ?? []
        for id in wrongWords where !reviewed.contains(id) { add(id) }
        return result
    }

    // MARK: Antwoorden

    func submit(_ answer: String) -> Bool {
        guard let prompt = current else { return false }
        let word = prompt.question.word
        let correct = AnswerChecker(settings: settings).isCorrect(answer, expected: prompt.question.answer)
        log.record(word, correct: correct, given: answer, question: prompt.question)
        undoLastWrong = nil

        switch prompt.kind {
        case .review:
            review?.answered(word.id, correct: correct)
            if !correct {
                undoLastWrong = { [weak self] in
                    self?.log.override(word)
                    self?.review?.overrideLastWrong(word.id)
                }
            }
        case .copy:
            if correct {
                advancePhase(word.id)
            } else {
                wrongWords.append(word.id)
                undoLastWrong = { [weak self] in
                    guard let self else { return }
                    log.override(word)
                    removeLastWrong(word.id)
                    advancePhase(word.id)
                }
            }
        case .typing:
            if correct {
                if progress[word.id]!.typingRemaining > 0 { progress[word.id]!.typingRemaining -= 1 }
                if progress[word.id]!.typingRemaining == 0 {
                    advancePhase(word.id)
                } else {
                    progress[word.id]!.typingCooldown = max(progress[word.id]!.typingCooldown, 3)
                }
            } else {
                wrongWords.append(word.id)
                progress[word.id]!.typingRemaining = 2
                progress[word.id]!.typingCooldown = max(progress[word.id]!.typingCooldown, 3)
                undoLastWrong = { [weak self] in
                    guard let self else { return }
                    log.override(word)
                    removeLastWrong(word.id)
                    progress[word.id]!.typingRemaining = 0
                    advancePhase(word.id)
                }
            }
        default:
            break
        }
        return correct
    }

    func choose(_ option: String) -> Bool {
        guard let prompt = current, case .choice = prompt.kind else { return false }
        let word = prompt.question.word
        let correct = AnswerChecker(settings: settings).isCorrect(option, expected: prompt.question.answer)
        log.record(word, correct: correct, given: option, question: prompt.question)
        if correct {
            advancePhase(word.id)
        } else {
            wrongWords.append(word.id)
        }
        return correct
    }

    func acknowledge() {
        guard let prompt = current, case .flash = prompt.kind else { return }
        advancePhase(prompt.question.word.id)
        showNext()
    }

    func overrideLast() {
        undoLastWrong?()
        undoLastWrong = nil
    }

    func advance(from id: UUID) {
        guard current?.id == id else { return }
        undoLastWrong = nil
        showNext()
    }

    // MARK: Volgorde (zelfde als showNextStepQuestion op de site)

    private func showNext() {
        if review != nil { showNextReview(); return }

        if learned.count == words.count {
            if !wrongWords.isEmpty {
                review = PracticeReviewRound(wrongIDs: wrongWords)
                showNextReview()
            } else {
                finish()
            }
            return
        }

        for id in progress.keys where progress[id]!.typingCooldown > 0 {
            progress[id]!.typingCooldown -= 1
        }

        if activeSlots.isEmpty { fillActiveSlots() }
        if roundVisits >= activeSlots.count { replaceCompletedSlots() }

        var wordID = nextActiveWordID()
        if wordID == nil {
            replaceCompletedSlots()
            wordID = nextActiveWordID()
        }
        guard let wordID, let word = words.first(where: { $0.id == wordID }),
              let phase = progress[wordID]?.phase else {
            finish()
            return
        }

        let question = Question(word: word, list: list, direction: settings.direction)
        switch phase {
        case .flash: current = PracticePrompt(question: question, kind: .flash)
        case .copy: current = PracticePrompt(question: question, kind: .copy)
        case .choice:
            current = PracticePrompt(question: question,
                                     kind: .choice(PracticeHelpers.choiceOptions(for: question, in: list)))
        case .typing: current = PracticePrompt(question: question, kind: .typing)
        }
    }

    private func showNextReview() {
        guard let id = review?.nextID, let word = words.first(where: { $0.id == id }) else {
            finish()
            return
        }
        current = PracticePrompt(question: Question(word: word, list: list, direction: settings.direction),
                                 kind: .review)
    }

    private func finish() {
        current = nil
        isFinished = true
    }

    private func fillActiveSlots() {
        while activeSlots.count < 4 && nextWordIndex < words.count {
            activeSlots.append(words[nextWordIndex].id)
            nextWordIndex += 1
        }
    }

    private func replaceCompletedSlots() {
        activeSlots = activeSlots.filter { progress[$0]?.done == false }
        fillActiveSlots()
        slotIndex = 0
        roundVisits = 0
    }

    private func nextActiveWordID() -> String? {
        let total = activeSlots.count
        guard total > 0 else { return nil }
        var tries = 0
        while tries < total {
            let idx = slotIndex % total
            let id = activeSlots[idx]
            slotIndex = (idx + 1) % total
            roundVisits += 1
            tries += 1
            if let p = progress[id], !p.done {
                if p.phase == .typing && p.typingCooldown > 0 { continue }
                return id
            }
        }
        // Alle typwoorden wachten nog: neem dan toch het eerste beschikbare woord.
        return activeSlots.first { progress[$0]?.done == false }
    }

    private func advancePhase(_ id: String) {
        guard let phase = progress[id]?.phase, let index = stages.firstIndex(of: phase) else { return }
        if index + 1 < stages.count {
            let next = stages[index + 1]
            progress[id]!.phase = next
            if next == .typing { progress[id]!.typingRemaining = 1 }
        } else {
            if !learned.contains(id) { learned.append(id) }
            progress[id]!.phase = nil
            progress[id]!.done = true
        }
    }

    private func removeLastWrong(_ id: String) {
        if let index = wrongWords.lastIndex(of: id) { wrongWords.remove(at: index) }
    }
}
