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
}

/// Volledig scherm tijdens het oefenen: bovenbalk, de modus zelf en daarna de resultaten.
struct PracticeSessionView: View {
    let listID: String
    let words: [Word]
    let mode: StudyMode
    let settings: StudySettings
    /// Sessie sluiten (ook het instellingenvel).
    let onClose: () -> Void

    @Environment(LoekStore.self) private var store
    @Environment(ProgressStore.self) private var progress

    @State private var engine: PracticeActiveEngine?
    @State private var summary: PracticeOutcomeSummary?
    @State private var runID = UUID()

    var body: some View {
        ZStack {
            if let summary {
                PracticeResultsView(listID: listID, summary: summary, onRepeat: restart, onDone: onClose)
                    .transition(.move(edge: .bottom).combined(with: .opacity))
            } else if let engine {
                practiceScreen(engine)
                    .id(runID)
                    .transition(.opacity)
            } else {
                ContentUnavailableView("Geen woorden", systemImage: "text.badge.xmark",
                                       description: Text("Deze lijst heeft nog geen woorden om te oefenen."))
                    .overlay(alignment: .topLeading) {
                        PracticeCloseButton(action: onClose).padding()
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
            PracticeCloseButton(action: onClose)
            switch engine {
            case .question(let e):
                PracticeProgressCapsule(done: e.progressDone, total: e.progressTotal,
                                        correct: e.log.correct, wrong: e.log.wrong, showsScore: e.showsFeedback)
            case .cards(let e):
                PracticeProgressCapsule(done: e.progressDone, total: e.progressTotal,
                                        correct: e.knownInRound, wrong: e.unknownInRound.count)
            case .connect(let e):
                PracticeProgressCapsule(done: e.progressDone, total: e.progressTotal,
                                        correct: e.log.correct, wrong: e.log.wrong)
            }
        }
        .padding(.horizontal, 20)
        .padding(.top, 8)
    }

    // MARK: Starten en afronden

    private func start() {
        guard let list = store.list(withID: listID), !words.isEmpty else {
            engine = nil
            return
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
        start()
    }

    /// Precies één keer per sessie: opslaan, XP berekenen en badges ophalen.
    private func finish() {
        guard summary == nil, let engine else { return }
        let log = engine.log
        var result = log.result(mode: mode)
        var xp = 0
        if !result.items.isEmpty {
            store.record(result, in: listID)
            xp = progress.finish(result)
        }
        result.xpEarned = xp
        let badges = progress.newlyUnlocked
        progress.clearNewlyUnlocked()

        var won: Bool?
        if case .connect(let e) = engine { won = e.didWin }

        Feedback.complete()
        summary = PracticeOutcomeSummary(result: result, xp: xp, badges: badges,
                                         mistakes: log.mistakes, connectWon: won)
        self.engine = nil
    }
}
