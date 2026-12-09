import SwiftUI

/// Wat er van een afgeronde sessie op het resultatenscherm komt.
struct PracticeOutcomeSummary: Identifiable {
    let id = UUID()
    var result: SessionResult
    var xp: Int
    var badges: [ProgressStore.Achievement]
    var mistakes: [PracticeMistake]
    /// Alleen voor de Koppelrace: alles op tijd gekoppeld?
    var connectWon: Bool?
}

/// De actieve oefenmodus.
private enum PracticeActiveEngine {
    case question(any PracticeQuestionEngine)
    case cards(PracticeCardsEngine)
    case connect(PracticeConnectEngine)

    @MainActor var log: PracticeLog {
        switch self {
        case .question(let e): e.log
        case .cards(let e): e.log
        case .connect(let e): e.log
        }
    }

    @MainActor var isFinished: Bool {
        switch self {
        case .question(let e): e.isFinished
        case .cards: false // kaartjes eindigen via "Bekijk resultaat"
        case .connect(let e): e.isFinished
        }
    }

    /// Woorden die nog niet af zijn; nil = deze modus kan niet later verder (Koppelrace).
    @MainActor var remainingWordIDs: [String]? {
        switch self {
        case .question(let e): e.remainingWordIDs
        case .cards(let e): e.remainingWordIDs
        case .connect: nil
        }
    }
}

/// Volledig scherm tijdens het oefenen: bovenbalk, de modus zelf en daarna de resultaten.
struct PracticeSessionView: View {
    let listID: String
    let words: [Word]
    let mode: StudyMode
    let settings: StudySettings
    /// Een eerder gestopte sessie waar deze sessie mee verder gaat.
    var resumeFrom: PracticeSavedSession? = nil
    /// Sessie sluiten (ook het instellingenvel).
    let onClose: () -> Void

    @Environment(LoekStore.self) private var store
    @Environment(ProgressStore.self) private var progress

    @State private var engine: PracticeActiveEngine?
    @State private var summary: PracticeOutcomeSummary?
    @State private var runID = UUID()
    /// Woorden die in eerdere delen van deze sessie al af waren (voor de voortgangsbalk).
    @State private var progressOffset = 0
    /// Aantal woorden van de oorspronkelijke sessie (voor "Ga verder").
    @State private var sessionTotal = 0
    @State private var earlierResults: [PracticeSavedSession.WordResult] = []
    @State private var usedResume = false
    @State private var stopped = false
    /// Andere woorden dan `words` (bijv. alleen de fouten, gekozen op het resultatenscherm).
    @State private var wordsOverride: [Word]?

    /// De woorden van de huidige ronde.
    private var activeWords: [Word] { wordsOverride ?? words }

    var body: some View {
        ZStack {
            if let summary {
                PracticeResultsView(listID: listID, summary: summary, onRepeat: restart,
                                    onRepeatMistakes: repeatMistakes, onDone: onClose)
                    .transition(.move(edge: .bottom).combined(with: .opacity))
            } else if let engine {
                practiceScreen(engine)
                    .id(runID)
                    .transition(.opacity)
            } else {
                ContentUnavailableView("Geen woorden", systemImage: "text.badge.xmark",
                                       description: Text("Deze lijst heeft nog geen woorden om te oefenen."))
                    .overlay(alignment: .topLeading) {
                        PracticeCloseButton(action: stop).padding()
                    }
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .loekBackground()
        .animation(.spring(response: 0.5, dampingFraction: 0.85), value: summary?.id)
        .onAppear { if engine == nil && summary == nil { start() } }
        .onChange(of: engine?.isFinished ?? false) { _, finished in
            if finished { finish() }
        }
    }

    // MARK: Oefenscherm

    @ViewBuilder
    private func practiceScreen(_ engine: PracticeActiveEngine) -> some View {
        VStack(spacing: 12) {
            topBar(engine)
            switch engine {
            case .question(let e):
                PracticeQuestionModeView(engine: e)
                    .animation(.spring(response: 0.45, dampingFraction: 0.85), value: e.current?.id)
                    .frame(maxHeight: .infinity, alignment: .top)
            case .cards(let e):
                PracticeCardsView(engine: e, onFinish: finish)
            case .connect(let e):
                PracticeConnectView(engine: e)
                    .frame(maxHeight: .infinity, alignment: .top)
            }
        }
    }

    private func topBar(_ engine: PracticeActiveEngine) -> some View {
        HStack(spacing: 12) {
            PracticeCloseButton(action: stop)
            switch engine {
            case .question(let e):
                PracticeProgressCapsule(done: e.progressDone + progressOffset, total: e.progressTotal + progressOffset,
                                        correct: e.log.correct, wrong: e.log.wrong, showsScore: e.showsFeedback)
            case .cards(let e):
                PracticeProgressCapsule(done: e.progressDone + progressOffset, total: e.progressTotal + progressOffset,
                                        correct: e.knownInRound, wrong: e.unknownInRound.count)
            case .connect(let e):
                PracticeProgressCapsule(done: e.progressDone, total: e.progressTotal,
                                        correct: e.log.correct, wrong: e.log.wrong)
            }
        }
        // iPad: even breed als de oefeninhoud (Koppelrace: breder raster).
        .readableWidth(isConnect(engine) ? Theme.wideContentWidth : Theme.practiceWidth)
        .padding(.horizontal, 20)
        .padding(.top, 8)
    }

    private func isConnect(_ engine: PracticeActiveEngine) -> Bool {
        if case .connect = engine { return true }
        return false
    }

    // MARK: Starten en afronden

    private func start() {
        let words = activeWords
        guard let list = store.list(withID: listID), !words.isEmpty else {
            engine = nil
            return
        }
        if let resumeFrom, !usedResume {
            usedResume = true
            progressOffset = max(0, resumeFrom.doneCount)
            sessionTotal = max(resumeFrom.totalCount, words.count + progressOffset)
            earlierResults = resumeFrom.results
        } else {
            progressOffset = 0
            sessionTotal = words.count
            earlierResults = []
        }
        switch mode {
        case .steps: engine = .question(PracticeStepsEngine(list: list, words: words, settings: settings))
        case .typing: engine = .question(PracticeTypingEngine(list: list, words: words, settings: settings))
        case .exam: engine = .question(PracticeExamEngine(list: list, words: words, settings: settings))
        case .cards: engine = .cards(PracticeCardsEngine(list: list, words: words, settings: settings))
        case .connect: engine = .connect(PracticeConnectEngine(list: list, words: words))
        }
        runID = UUID()
    }

    private func restart() {
        summary = nil
        usedResume = true
        start()
    }

    /// Opnieuw, met alleen de woorden die in deze ronde fout gingen.
    private func repeatMistakes() {
        guard let summary, let list = store.list(withID: listID) else { return }
        let wrongIDs = summary.result.items.filter { $0.wrong > 0 }.map(\.word.id)
        let byID = Dictionary(list.words.map { ($0.id, $0) }, uniquingKeysWith: { first, _ in first })
        let mistakes = wrongIDs.compactMap { byID[$0] }
        guard !mistakes.isEmpty else { return }
        wordsOverride = mistakes
        restart()
    }

    /// Kruisje: meteen stoppen. Wat al geoefend is telt mee; de rest wordt bewaard voor "Ga verder".
    private func stop() {
        Feedback.medium()
        guard summary == nil, !stopped, let engine else { onClose(); return }
        stopped = true
        let log = engine.log
        let result = log.result(mode: mode)
        let remaining = engine.remainingWordIDs
        let hasActivity = !result.items.isEmpty || (remaining.map { $0.count < activeWords.count } ?? false)

        if !result.items.isEmpty {
            store.record(result, in: listID)
            _ = progress.finish(result)
        }

        if hasActivity {
            if let remaining, !remaining.isEmpty {
                var merged = earlierResults
                for item in result.items {
                    if let i = merged.firstIndex(where: { $0.wordID == item.word.id }) {
                        merged[i].correct += item.correct
                        merged[i].wrong += item.wrong
                    } else {
                        merged.append(.init(wordID: item.word.id, correct: item.correct, wrong: item.wrong))
                    }
                }
                let total = max(sessionTotal, remaining.count)
                PracticeSavedSessions.save(PracticeSavedSession(
                    listID: listID, mode: mode, settings: settings,
                    remainingWordIDs: remaining,
                    doneCount: max(0, total - remaining.count), totalCount: total,
                    savedAt: .now, results: merged))
            } else {
                PracticeSavedSessions.clear(listID: listID)
            }
        }
        onClose()
    }

    /// Precies één keer per sessie: opslaan, XP berekenen en badges ophalen.
    private func finish() {
        guard summary == nil, !stopped, let engine else { return }
        PracticeSavedSessions.clear(listID: listID)
        let log = engine.log
        var result = log.result(mode: mode)
        var xp = 0
        if !result.items.isEmpty {
            store.record(result, in: listID)
            xp = progress.finish(result)
        }
        // Fouten onthouden voor "Oefen je fouten opnieuw" (alles goed = wissen).
        PracticeMistakeSets.update(listID: listID, mode: mode, settings: settings, result: result)
        result.xpEarned = xp
        let badges = progress.newlyUnlocked
        progress.clearNewlyUnlocked()

        var won: Bool?
        if case .connect(let e) = engine { won = e.didWin }

        // Het trillen (feestje) doet het resultatenscherm zelf.
        Feedback.Sound.play("confetti", volume: 0.6)
        summary = PracticeOutcomeSummary(result: result, xp: xp, badges: badges,
                                         mistakes: log.mistakes, connectWon: won)
        self.engine = nil
    }
}
