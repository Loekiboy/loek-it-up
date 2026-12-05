import Foundation
import Observation

/// "Typen": typ elk woord tot je het kent. Fout = nog twee keer goed nodig en even wachten.
@MainActor
@Observable
final class PracticeTypingEngine: PracticeQuestionEngine {
    private struct WordProgress {
        var correctInARow = 0
        var needsExtraCorrect = 0
        var completed = false
        var cooldown = 0
    }

    let list: WordList
    let settings: StudySettings
    let showsFeedback = true

    private(set) var current: PracticePrompt?
    private(set) var isFinished = false
    private(set) var log = PracticeLog()

    private let words: [Word]
    private var progress: [String: WordProgress] = [:]
    private var wrongWords: [String] = []
    private var review: PracticeReviewRound?
    private var undoLastWrong: (() -> Void)?

    init(list: WordList, words: [Word], settings: StudySettings) {
        self.list = list
        self.settings = settings
        self.words = words.shuffled()
        for word in self.words { progress[word.id] = WordProgress() }
        showNext()
    }

    var progressTotal: Int { words.count + (review?.uniqueCount ?? 0) }
    var progressDone: Int {
        min(progressTotal, progress.values.filter(\.completed).count + (review?.correctIDs.count ?? 0))
    }

    var remainingWordIDs: [String] {
        var result = words.filter { progress[$0.id]?.completed == false }.map(\.id)
        let reviewed = review?.correctIDs ?? []
        for id in wrongWords where !reviewed.contains(id) && !result.contains(id) { result.append(id) }
        return result
    }

    func submit(_ answer: String) -> Bool {
        guard let prompt = current else { return false }
        let word = prompt.question.word
        let correct = AnswerChecker(settings: settings).isCorrect(answer, expected: prompt.question.answer)
        log.record(word, correct: correct, given: answer, question: prompt.question)
        undoLastWrong = nil

        if prompt.kind == .review {
            review?.answered(word.id, correct: correct)
            if !correct {
                undoLastWrong = { [weak self] in
                    self?.log.override(word)
                    self?.review?.overrideLastWrong(word.id)
                }
            }
            return correct
        }

        var p = progress[word.id]!
        if correct {
            p.correctInARow += 1
            if p.needsExtraCorrect > 0 { p.needsExtraCorrect -= 1 }
            if p.needsExtraCorrect == 0 {
                p.completed = true
            } else {
                p.cooldown = max(p.cooldown, 3)
            }
        } else {
            p.correctInARow = 0
            p.needsExtraCorrect = 2
            p.cooldown = max(p.cooldown, words.count < 4 ? 8 : 4)
            if !wrongWords.contains(word.id) { wrongWords.append(word.id) }
            undoLastWrong = { [weak self] in
                guard let self else { return }
                log.override(word)
                progress[word.id]!.needsExtraCorrect = 0
                progress[word.id]!.completed = true
                wrongWords.removeAll { $0 == word.id }
            }
        }
        progress[word.id] = p
        return correct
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

    // MARK: Volgorde (zelfde als showNextTypingQuestion op de site)

    private func showNext() {
        if review != nil { showNextReview(); return }

        var next = nextWord()
        if next == nil {
            reduceCooldowns()
            next = nextWord()
        }
        guard let next else {
            if !wrongWords.isEmpty {
                review = PracticeReviewRound(wrongIDs: wrongWords)
                showNextReview()
            } else {
                finish()
            }
            return
        }
        reduceCooldowns()
        current = PracticePrompt(question: Question(word: next, list: list, direction: settings.direction),
                                 kind: .typing)
    }

    private func nextWord() -> Word? {
        words.first { progress[$0.id]!.completed == false && progress[$0.id]!.cooldown == 0 }
            ?? words.first { progress[$0.id]!.completed == false }
    }

    private func reduceCooldowns() {
        for id in progress.keys where progress[id]!.cooldown > 0 {
            progress[id]!.cooldown -= 1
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
}

/// "Toets": elk woord één keer, zonder feedback. Fouten zie je pas aan het eind.
@MainActor
@Observable
final class PracticeExamEngine: PracticeQuestionEngine {
    let list: WordList
    let settings: StudySettings
    let showsFeedback = false

    private(set) var current: PracticePrompt?
    private(set) var isFinished = false
    private(set) var log = PracticeLog()

    private let words: [Word]
    private var index = 0

    init(list: WordList, words: [Word], settings: StudySettings) {
        self.list = list
        self.settings = settings
        self.words = words.shuffled()
        show()
    }

    var progressTotal: Int { words.count }
    var progressDone: Int { min(index, words.count) }
    var remainingWordIDs: [String] { index < words.count ? words[index...].map(\.id) : [] }

    func submit(_ answer: String) -> Bool {
        guard let prompt = current else { return false }
        let correct = AnswerChecker(settings: settings).isCorrect(answer, expected: prompt.question.answer)
        log.record(prompt.question.word, correct: correct, given: answer, question: prompt.question)
        return correct
    }

    func advance(from id: UUID) {
        guard current?.id == id else { return }
        index += 1
        show()
    }

    private func show() {
        guard index < words.count else {
            current = nil
            isFinished = true
            return
        }
        current = PracticePrompt(question: Question(word: words[index], list: list, direction: settings.direction),
                                 kind: .exam)
    }
}
