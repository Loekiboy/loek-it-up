import Foundation
import Observation

/// "Woordkaartjes": omdraaien en vegen. Rechts = ken ik, links = ken ik niet.
@MainActor
@Observable
final class PracticeCardsEngine {
    let list: WordList
    let settings: StudySettings

    private(set) var deck: [Question] = []
    private(set) var index = 0
    private(set) var knownInRound = 0
    private(set) var unknownInRound: [Word] = []
    private(set) var round = 1
    private(set) var log = PracticeLog()

    init(list: WordList, words: [Word], settings: StudySettings) {
        self.list = list
        self.settings = settings
        start(with: words)
    }

    var current: Question? { index < deck.count ? deck[index] : nil }
    var upcoming: Question? { index + 1 < deck.count ? deck[index + 1] : nil }
    var isRoundFinished: Bool { index >= deck.count }
    var progressDone: Int { min(index, deck.count) }
    var progressTotal: Int { deck.count }

    /// Kaartjes die nog moeten komen plus de kaartjes die je deze ronde niet kende.
    var remainingWordIDs: [String] {
        let rest = index < deck.count ? deck[index...].map(\.word.id) : []
        return unknownInRound.map(\.id) + rest
    }

    func answer(knows: Bool) {
        guard let question = current else { return }
        log.record(question.word, correct: knows)
        if knows { knownInRound += 1 } else { unknownInRound.append(question.word) }
        index += 1
    }

    /// "Oefen de fouten opnieuw": alleen de kaartjes die je niet kende, opnieuw geschud.
    func retryUnknown() {
        let words = unknownInRound
        round += 1
        start(with: words)
    }

    private func start(with words: [Word]) {
        deck = words.shuffled().map { Question(word: $0, list: list, direction: settings.direction) }
        index = 0
        knownInRound = 0
        unknownInRound = []
    }
}
