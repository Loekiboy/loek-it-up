import SwiftUI

/// "Woordkaartjes": tik om om te draaien, veeg naar rechts (ken ik) of links (ken ik niet).
struct PracticeCardsView: View {
    let engine: PracticeCardsEngine
    let onFinish: () -> Void

    @State private var flipped = false
    @State private var drag: CGSize = .zero
    @State private var flyOut: CGFloat = 0
    @State private var swipeCount = 0

    private let swipeThreshold: CGFloat = 110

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
        .padding(.horizontal, 20)
        .padding(.bottom, 12)
        .animation(.spring(response: 0.5, dampingFraction: 0.8), value: engine.isRoundFinished)
        .sensoryFeedback(.impact(weight: .medium), trigger: swipeCount)
    }

    // MARK: Stapel

    private var deck: some View {
        ZStack {
            if let upcoming = engine.upcoming {
                PracticeFlashcard(question: upcoming, flipped: false)
                    .scaleEffect(0.94)
                    .offset(y: 18)
                    .opacity(0.6)
                    .allowsHitTesting(false)
                    .accessibilityHidden(true)
            }
            if let current = engine.current {
                PracticeFlashcard(question: current, flipped: flipped)
                    .overlay(alignment: .top) { swipeHint }
                    .offset(x: drag.width + flyOut, y: drag.height * 0.2)
                    .rotationEffect(.degrees(Double(drag.width + flyOut) / 18))
                    .gesture(dragGesture)
                    .onTapGesture { flip() }
                    .id(engine.progressDone)
                    .transition(.scale(scale: 0.94).combined(with: .opacity))
                    .accessibilityAddTraits(.isButton)
                    .accessibilityHint("Tik om om te draaien")
                    .accessibilityAction(named: "Ken ik") { answer(knows: true) }
                    .accessibilityAction(named: "Ken ik niet") { answer(knows: false) }
            }
        }
        .frame(maxWidth: 520)
        .frame(maxHeight: 460)
    }

    @ViewBuilder
    private var swipeHint: some View {
        let progress = min(1, abs(drag.width) / swipeThreshold)
        if drag.width > 10 {
            Label("Ken ik", systemImage: "checkmark")
                .font(.system(.headline, design: .rounded).weight(.bold))
                .padding(.horizontal, 14).padding(.vertical, 8)
                .glassEffect(.regular.tint(.green.opacity(0.5)), in: .capsule)
                .opacity(progress)
                .padding(.top, 18)
        } else if drag.width < -10 {
            Label("Ken ik niet", systemImage: "xmark")
                .font(.system(.headline, design: .rounded).weight(.bold))
                .padding(.horizontal, 14).padding(.vertical, 8)
                .glassEffect(.regular.tint(.red.opacity(0.45)), in: .capsule)
                .opacity(progress)
                .padding(.top, 18)
        }
    }

    private var dragGesture: some Gesture {
        DragGesture(minimumDistance: 12)
            .onChanged { drag = $0.translation }
            .onEnded { value in
                let predicted = value.predictedEndTranslation.width
                if value.translation.width > swipeThreshold || predicted > swipeThreshold * 2 {
                    answer(knows: true)
                } else if value.translation.width < -swipeThreshold || predicted < -swipeThreshold * 2 {
                    answer(knows: false)
                } else {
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

                Button {
                    answer(knows: true)
                } label: {
                    Label("Ken ik", systemImage: "checkmark")
                        .font(.system(.headline, design: .rounded))
                        .frame(maxWidth: .infinity, minHeight: 40)
                }
                .buttonStyle(.glassProminent)
                .tint(.green)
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
                        Button(action: onFinish) { finishLabel }
                            .buttonStyle(.glassProminent)
                    } else {
                        Button(action: onFinish) { finishLabel }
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

    private func summaryTile(value: Int, title: String, color: Color) -> some View {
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
        Feedback.tap()
    }

    private func answer(knows: Bool) {
        guard engine.current != nil else { return }
        swipeCount += 1
        if knows { Feedback.correct() } else { Feedback.wrong() }
        withAnimation(.easeIn(duration: 0.22)) {
            flyOut = knows ? 600 : -600
        } completion: {
            flipped = false
            drag = .zero
            flyOut = 0
            withAnimation(.spring(response: 0.45, dampingFraction: 0.8)) {
                engine.answer(knows: knows)
            }
        }
    }
}

/// Grote glazen kaart die in 3D omdraait.
struct PracticeFlashcard: View {
    let question: Question
    let flipped: Bool

    var body: some View {
        ZStack {
            face(text: question.prompt, language: question.promptLanguage, caption: "Woord", tint: nil)
                .opacity(flipped ? 0 : 1)
            face(text: question.answer, language: question.answerLanguage, caption: "Antwoord",
                 tint: Theme.loekYellow.opacity(0.25))
                .rotation3DEffect(.degrees(180), axis: (x: 0, y: 1, z: 0))
                .opacity(flipped ? 1 : 0)
        }
        .rotation3DEffect(.degrees(flipped ? 180 : 0), axis: (x: 0, y: 1, z: 0), perspective: 0.5)
    }

    private func face(text: String, language: String, caption: String, tint: Color?) -> some View {
        VStack(spacing: 14) {
            HStack {
                Text("\(caption) · \(language)")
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
        .glassEffect(.regular.tint(tint).interactive(), in: .rect(cornerRadius: 32))
    }
}
