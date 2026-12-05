import Foundation
import Observation

/// "Koppelrace": koppel woord en vertaling tegen de klok.
@MainActor
@Observable
final class PracticeConnectEngine {
    struct Tile: Identifiable, Hashable {
        let id: String
        let pairID: String
        let label: String
        let language: String
        let isTerm: Bool
    }

    enum TileState { case idle, selected, matched, wrong }

    let list: WordList
    let totalTime: Double
    let totalPairs: Int

    private(set) var tiles: [Tile] = []
    private(set) var matchedPairIDs: Set<String> = []
    private(set) var selectedIDs: [String] = []
    private(set) var wrongIDs: Set<String> = []
    private(set) var justMatchedIDs: Set<String> = []
    private(set) var timeLeft: Double
    private(set) var isFinished = false
    private(set) var didWin = false
    /// Telt op bij elke strafseconde (voor de "−3 s"-animatie).
    private(set) var penaltyCount = 0
    private(set) var log = PracticeLog()

    private var words: [Word]
    private var deadline: Date?
    private var isLocked = false

    init(list: WordList, words: [Word]) {
        self.list = list
        let picked = Array(words.shuffled().prefix(8))
        self.words = picked
        totalPairs = picked.count
        totalTime = Double(max(45, picked.count * 12))
        timeLeft = totalTime
        tiles = picked.flatMap { word in
            [Tile(id: word.id + "-t", pairID: word.id, label: word.term, language: list.langFrom, isTerm: true),
             Tile(id: word.id + "-d", pairID: word.id, label: word.definition, language: list.langTo, isTerm: false)]
        }.shuffled()
    }

    /// Tegels die nog op het bord liggen.
    var visibleTiles: [Tile] { tiles.filter { !matchedPairIDs.contains($0.pairID) || justMatchedIDs.contains($0.id) } }
    var progressDone: Int { matchedPairIDs.count }
    var progressTotal: Int { totalPairs }
    var timeFraction: Double { totalTime > 0 ? max(0, timeLeft / totalTime) : 0 }

    func state(of tile: Tile) -> TileState {
        if justMatchedIDs.contains(tile.id) { return .matched }
        if wrongIDs.contains(tile.id) { return .wrong }
        if selectedIDs.contains(tile.id) { return .selected }
        return .idle
    }

    /// Klok: loopt tot de tijd op is of alles gekoppeld is.
    func run() async {
        if deadline == nil { deadline = Date().addingTimeInterval(totalTime) }
        while !isFinished && !Task.isCancelled {
            try? await Task.sleep(for: .milliseconds(100))
            guard let deadline, !isFinished else { break }
            timeLeft = max(0, deadline.timeIntervalSinceNow)
            if timeLeft <= 0 { finish(won: false) }
        }
    }

    /// Geeft terug of er een paar is gemaakt (true), fout (false) of nog niets (nil).
    @discardableResult
    func pick(_ tile: Tile) -> Bool? {
        guard !isLocked, !isFinished, !matchedPairIDs.contains(tile.pairID) else { return nil }
        if let index = selectedIDs.firstIndex(of: tile.id) {
            selectedIDs.remove(at: index)
            return nil
        }
        selectedIDs.append(tile.id)
        guard selectedIDs.count == 2 else { return nil }

        isLocked = true
        let first = tiles.first { $0.id == selectedIDs[0] }!
        let second = tiles.first { $0.id == selectedIDs[1] }!
        let pairs = [first.pairID, second.pairID]

        if first.pairID == second.pairID {
            if let word = words.first(where: { $0.id == first.pairID }) { log.record(word, correct: true) }
            justMatchedIDs = [first.id, second.id]
            matchedPairIDs.insert(first.pairID)
            Task {
                try? await Task.sleep(for: .milliseconds(320))
                selectedIDs = []
                justMatchedIDs = []
                isLocked = false
                if matchedPairIDs.count >= totalPairs { finish(won: true) }
            }
            return true
        } else {
            for id in pairs {
                if let word = words.first(where: { $0.id == id }) { log.record(word, correct: false) }
            }
            wrongIDs = [first.id, second.id]
            penaltyCount += 1
            if let deadline { self.deadline = deadline.addingTimeInterval(-3) }
            timeLeft = max(0, timeLeft - 3)
            Task {
                try? await Task.sleep(for: .milliseconds(600))
                wrongIDs = []
                selectedIDs = []
                isLocked = false
                if timeLeft <= 0 { finish(won: false) }
            }
            return false
        }
    }

    private func finish(won: Bool) {
        guard !isFinished else { return }
        didWin = won
        isFinished = true
    }
}
