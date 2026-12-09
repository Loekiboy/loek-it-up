import SwiftUI

/// "Woordkaartjes": tik om om te draaien, veeg naar rechts (ken ik) of links (ken ik niet).
struct PracticeCardsView: View {
    let engine: PracticeCardsEngine
    let onFinish: () -> Void

    @State private var flipped = false
    @State private var drag: CGSize = .zero
    @State private var flyOut: CGFloat = 0
    /// -1 = voorbij de "ken ik niet"-drempel, 1 = voorbij "ken ik", 0 = ertussen (voor het tikje bij de drempel).
    @State private var dragZone = 0
    @Environment(\.horizontalSizeClass) private var horizontalSizeClass
    @Environment(\.verticalSizeClass) private var verticalSizeClass

    private let swipeThreshold: CGFloat = 110

    /// iPad (volledig scherm): iets groter kaartje; iPhone en smalle vensters: zoals altijd.
    private var isLargeCanvas: Bool { horizontalSizeClass == .regular && verticalSizeClass == .regular }

    var body: some View {
        VStack(spacing: 20) {
            if engine.isRoundFinished {
                roundSummary
                    .transition(.scale(scale: 0.9).combined(with: .opacity))
            } else {
                Spacer(minLength: 0)
                deck
                Spacer(minLength: 0)
                Text("Tik om om te draaien · veeg om te kiezen")
                    .font(.system(.footnote, design: .rounded))
                    .foregroundStyle(.secondary)
                answerButtons
            }
        }
        .readableWidth(Theme.practiceWidth)
        .padding(.horizontal, 20)
        .padding(.bottom, 12)
        .animation(.spring(response: 0.5, dampingFraction: 0.8), value: engine.isRoundFinished)
    }

    // MARK: Stapel

    /// Het bovenste kaartje en het volgende er precies achter (zelfde formaat; alleen zichtbaar
    /// terwijl het bovenste wordt omgedraaid of weggeveegd).
    private var deck: some View {
        ZStack {
            ForEach(deckCards.reversed(), id: \.key) { card in
                if card.isTop {
                    PracticeFlashcard(question: card.question, flipped: flipped, swipe: swipeAmount)
                        .offset(x: drag.width + flyOut, y: drag.height * 0.2)
                        .rotationEffect(.degrees(Double(drag.width + flyOut) / 18))
                        .gesture(dragGesture)
                        .onTapGesture { flip() }
                        .transition(.identity)
                        .accessibilityAddTraits(.isButton)
                        .accessibilityHint("Tik om om te draaien")
                        .accessibilityAction(named: "Ken ik") { answer(knows: true) }
                        .accessibilityAction(named: "Ken ik niet") { answer(knows: false) }
                } else {
                    PracticeFlashcard(question: card.question, flipped: false, swipe: 0)
                        .transition(.identity)
                        .allowsHitTesting(false)
                        .accessibilityHidden(true)
                }
            }
        }
        .frame(maxWidth: isLargeCanvas ? 620 : 520)
        .frame(maxHeight: isLargeCanvas ? 540 : 460)
        .background {
            // Hardwaretoetsenbord (iPad): spatie = omdraaien.
            Button(action: flip) { Color.clear.frame(width: 1, height: 1) }
                .keyboardShortcut(.space, modifiers: [])
                .opacity(0)
                .allowsHitTesting(false)
                .accessibilityHidden(true)
        }
    }

    private struct DeckCard {
        let key: String
        let question: Question
        let isTop: Bool
    }

    private var deckCards: [DeckCard] {
        var cards: [DeckCard] = []
        let index = engine.progressDone
        if let current = engine.current {
            cards.append(DeckCard(key: "\(engine.round)-\(index)", question: current, isTop: true))
        }
        if let upcoming = engine.upcoming {
            cards.append(DeckCard(key: "\(engine.round)-\(index + 1)", question: upcoming, isTop: false))
        }
        return cards
    }

    /// -1 (helemaal links) … 1 (helemaal rechts), voor de groene/rode kleur van het kaartje.
    private var swipeAmount: Double {
        let x = drag.width + flyOut
        return Double(max(-1, min(1, x / swipeThreshold)))
    }

    private var dragGesture: some Gesture {
        DragGesture(minimumDistance: 12)
            .onChanged { value in
                if drag == .zero { Feedback.prepare() }
                drag = value.translation
                let zone = value.translation.width > swipeThreshold ? 1
                    : value.translation.width < -swipeThreshold ? -1 : 0
                if zone != dragZone {
                    dragZone = zone
                    Feedback.select()
                }
            }
            .onEnded { value in
                let predicted = value.predictedEndTranslation.width
                if value.translation.width > swipeThreshold || predicted > swipeThreshold * 2 {
                    answer(knows: true)
                } else if value.translation.width < -swipeThreshold || predicted < -swipeThreshold * 2 {
                    answer(knows: false)
                } else {
                    dragZone = 0
                    withAnimation(.spring(response: 0.35, dampingFraction: 0.7)) { drag = .zero }
                }
            }
    }

    private var answerButtons: some View {
        GlassEffectContainer(spacing: 14) {
            HStack(spacing: 14) {
                Button {
                    answer(knows: false)
                } label: {
                    Label("Ken ik niet", systemImage: "xmark")
                        .font(.system(.headline, design: .rounded))
                        .frame(maxWidth: .infinity, minHeight: 40)
                }
                .buttonStyle(.glass)
                .tint(.red)
                .keyboardShortcut(.leftArrow, modifiers: [])

                Button {
                    answer(knows: true)
                } label: {
                    Label("Ken ik", systemImage: "checkmark")
                        .font(.system(.headline, design: .rounded))
                        .frame(maxWidth: .infinity, minHeight: 40)
                }
                .buttonStyle(.glassProminent)
                .tint(.green)
                .keyboardShortcut(.rightArrow, modifiers: [])
            }
        }
    }

    // MARK: Einde van een ronde

    private var roundSummary: some View {
        VStack(spacing: 22) {
            Spacer(minLength: 0)
            LoekAvatar(size: 84)
            Text(engine.unknownInRound.isEmpty ? "Alles gekend!" : "Ronde klaar")
                .font(.system(.largeTitle, design: .rounded).weight(.bold))
                .multilineTextAlignment(.center)
            HStack(spacing: 14) {
                summaryTile(value: engine.knownInRound, title: "Ken ik", color: .green)
                summaryTile(value: engine.unknownInRound.count, title: "Ken ik niet", color: .red)
            }
            Spacer(minLength: 0)
            GlassEffectContainer(spacing: 12) {
                VStack(spacing: 12) {
                    if !engine.unknownInRound.isEmpty {
                        Button {
                            Feedback.medium()
                            flipped = false
                            drag = .zero
                            flyOut = 0
                            withAnimation(.spring(response: 0.5, dampingFraction: 0.8)) {
                                engine.retryUnknown()
                            }
                        } label: {
                            Label("Oefen de fouten opnieuw", systemImage: "arrow.clockwise")
                                .font(.system(.title3, design: .rounded).weight(.bold))
                                .frame(maxWidth: .infinity, minHeight: 34)
                        }
                        .buttonStyle(.glassProminent)
                    }
                    if engine.unknownInRound.isEmpty {
                        Button { Feedback.tap(); onFinish() } label: { finishLabel }
                            .buttonStyle(.glassProminent)
                    } else {
                        Button { Feedback.tap(); onFinish() } label: { finishLabel }
                            .buttonStyle(.glass)
                    }
                }
            }
        }
    }

    private var finishLabel: some View {
        Label("Bekijk resultaat", systemImage: "chart.bar.fill")
            .font(.system(.title3, design: .rounded).weight(.bold))
            .frame(maxWidth: .infinity, minHeight: 34)
    }

    private func summaryTile(value: Int, title: LocalizedStringKey, color: Color) -> some View {
        VStack(spacing: 4) {
            Text("\(value)")
                .font(.system(.largeTitle, design: .rounded).weight(.heavy))
                .foregroundStyle(color)
                .contentTransition(.numericText())
            Text(title)
                .font(.system(.subheadline, design: .rounded).weight(.semibold))
                .foregroundStyle(.secondary)
        }
        .frame(maxWidth: .infinity)
        .padding(.vertical, 18)
        .glassEffect(.regular.tint(color.opacity(0.15)), in: .rect(cornerRadius: 26))
    }

    // MARK: Acties

    private func flip() {
        withAnimation(.spring(response: 0.55, dampingFraction: 0.75)) { flipped.toggle() }
        Feedback.snap()
    }

    private func answer(knows: Bool) {
        guard engine.current != nil else { return }
        dragZone = 0
        if knows { Feedback.correct() } else { Feedback.wrong() }
        withAnimation(.easeIn(duration: 0.22)) {
            flyOut = knows ? 600 : -600
        } completion: {
            // Stevige klap als het kaartje van het scherm vliegt.
            Feedback.impact(.heavy, intensity: 0.85)
            flipped = false
            drag = .zero
            flyOut = 0
            withAnimation(.spring(response: 0.45, dampingFraction: 0.8)) {
                engine.answer(knows: knows)
            }
        }
    }
}

/// Grote, ondoorzichtige kaart die in 3D omdraait en groen/rood kleurt bij het vegen.
struct PracticeFlashcard: View {
    let question: Question
    let flipped: Bool
    /// -1 … 1: hoe ver het kaartje naar links (rood) of rechts (groen) is geveegd.
    var swipe: Double = 0

    private let shape = RoundedRectangle(cornerRadius: 32, style: .continuous)

    var body: some View {
        ZStack {
            face(text: question.prompt, language: question.promptLanguage, caption: String(localized: "Woord"), tint: nil)
                .opacity(flipped ? 0 : 1)
            face(text: question.answer, language: question.answerLanguage, caption: String(localized: "Antwoord"),
                 tint: Theme.loekYellow.opacity(0.22))
                .rotation3DEffect(.degrees(180), axis: (x: 0, y: 1, z: 0))
                .opacity(flipped ? 1 : 0)
        }
        .background {
            ZStack {
                shape.fill(Color(.secondarySystemGroupedBackground))
                shape.fill((swipe >= 0 ? Color.green : Color.red).opacity(abs(swipe) * 0.45))
            }
        }
        .overlay { shape.strokeBorder(.primary.opacity(0.08), lineWidth: 1) }
        .clipShape(shape)
        .shadow(color: .black.opacity(0.12), radius: 14, y: 6)
        .rotation3DEffect(.degrees(flipped ? 180 : 0), axis: (x: 0, y: 1, z: 0), perspective: 0.5)
    }

    private func face(text: String, language: String, caption: String, tint: Color?) -> some View {
        VStack(spacing: 14) {
            HStack {
                Text(verbatim: "\(caption) · \(Languages.displayName(language))")
                    .font(.system(.caption, design: .rounded).weight(.semibold))
                    .textCase(.uppercase)
                    .foregroundStyle(.secondary)
                Spacer()
                PracticeSpeakerButton(text: text, language: language)
            }
            Spacer(minLength: 0)
            PracticeBigWord(text: text)
            Spacer(minLength: 0)
        }
        .padding(24)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background { shape.fill(tint ?? .clear) }
    }
}
