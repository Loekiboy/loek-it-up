import SwiftUI

/// Toont de huidige vraag van "Leren", "Typen" of "Toets".
struct PracticeQuestionModeView: View {
    let engine: any PracticeQuestionEngine

    var body: some View {
        Group {
            if let prompt = engine.current {
                PracticeQuestionCard(prompt: prompt, engine: engine)
                    .id(prompt.id)
                    .transition(.asymmetric(insertion: .move(edge: .trailing).combined(with: .opacity),
                                            removal: .move(edge: .leading).combined(with: .opacity)))
            }
        }
        .onChange(of: engine.current?.id) { old, new in
            if old != nil, new != nil { nextQuestionHaptic() }
        }
        .onChange(of: engine.current.map { stageKey($0.kind) }) { old, new in
            if let old, let new { stageHaptic(from: old, to: new) }
        }
    }

    /// Volgende vraag: zacht tikje (de toets tikt al bij het insturen).
    private func nextQuestionHaptic() {
        guard engine.showsFeedback else { return }
        Feedback.soft()
    }

    /// Bij "Leren": ander soort vraag (bekijken → overtypen → kiezen → typen → herhaling) voelt steviger.
    private func stageHaptic(from old: String, to new: String) {
        guard engine is PracticeStepsEngine, old != new else { return }
        Feedback.impact(.rigid, intensity: new == "review" ? 1 : 0.7)
    }

    private func stageKey(_ kind: PracticePrompt.Kind) -> String {
        switch kind {
        case .flash: "flash"
        case .copy: "copy"
        case .choice: "choice"
        case .typing: "typing"
        case .review: "review"
        case .exam: "exam"
        }
    }
}

extension PracticeQuestionModeView {
    init(_ engine: any PracticeQuestionEngine) { self.engine = engine }
}

private enum PracticeOutcome: Equatable {
    case none, correct, wrong(given: String), almost(given: String), overridden

    var isAnswered: Bool { self != .none }
}

private struct PracticeQuestionCard: View {
    let prompt: PracticePrompt
    let engine: any PracticeQuestionEngine

    @State private var text = ""
    @State private var outcome: PracticeOutcome = .none
    @State private var chosen: String?
    @State private var acknowledged = 0
    @FocusState private var focused: Bool
    @Environment(\.loekAccent) private var accent

    private var question: Question { prompt.question }

    /// Op iPad niet over de hele breedte uitrekken.
    private static let maxContentWidth: CGFloat = 700

    private var cardTint: Color? {
        guard engine.showsFeedback else { return nil }
        switch outcome {
        case .correct, .overridden: return .green.opacity(0.35)
        case .almost: return .orange.opacity(0.3)
        case .wrong: return .red.opacity(0.3)
        case .none: return nil
        }
    }

    /// Letter-voor-letter verschil bij een fout of bijna-goed getypt antwoord (alleen met feedback).
    private var typingDiff: (diff: AnswerDiff, almost: Bool)? {
        guard prompt.isTyped, engine.showsFeedback else { return nil }
        switch outcome {
        case .wrong(let given):
            return (AnswerDiff.compare(given: given, expected: question.answer, settings: engine.settings), false)
        case .almost(let given):
            return (AnswerDiff.compare(given: given, expected: question.answer, settings: engine.settings), true)
        default:
            return nil
        }
    }

    var body: some View {
        ScrollView {
            VStack(spacing: 14) {
                Label(prompt.label, systemImage: prompt.symbol)
                    .font(.system(.subheadline, design: .rounded).weight(.semibold))
                    .foregroundStyle(.secondary)
                    .padding(.horizontal, 14)
                    .padding(.vertical, 6)
                    .glassEffect(.regular, in: .capsule)

                promptCard

                if case .choice(let options) = prompt.kind {
                    choiceButtons(options)
                }

                if engine.showsFeedback {
                    feedbackPanel
                }
            }
            .frame(maxWidth: PracticeQuestionCard.maxContentWidth)
            .frame(maxWidth: .infinity)
            .padding(.horizontal, 20)
            .padding(.top, 4)
            .padding(.bottom, 12)
        }
        .scrollDismissesKeyboard(.never)
        .safeAreaInset(edge: .bottom) { bottomBar }
        .animation(.spring(response: 0.4, dampingFraction: 0.8), value: outcome)
        .animation(.spring(response: 0.4, dampingFraction: 0.8), value: chosen)
        .onAppear {
            if prompt.isTyped { focused = true }
        }
    }

    // MARK: Vraagkaart

    private var promptCard: some View {
        VStack(spacing: 10) {
            HStack(alignment: .top) {
                Text(Languages.displayName(question.promptLanguage))
                    .font(.system(.caption, design: .rounded).weight(.semibold))
                    .textCase(.uppercase)
                    .foregroundStyle(.secondary)
                Spacer()
                PracticeSpeakerButton(text: question.prompt, language: question.promptLanguage)
            }

            PracticeBigWord(text: question.prompt)
                .padding(.vertical, 2)

            if prompt.kind == .flash || prompt.kind == .copy {
                Divider()
                HStack(alignment: .center, spacing: 10) {
                    VStack(alignment: .leading, spacing: 4) {
                        Text(Languages.displayName(question.answerLanguage))
                            .font(.system(.caption, design: .rounded).weight(.semibold))
                            .textCase(.uppercase)
                            .foregroundStyle(.secondary)
                        Text(question.answer)
                            .font(.system(.title, design: .rounded).weight(.bold))
                            .foregroundStyle(Theme.accentShade)
                            .textSelection(.enabled)
                    }
                    Spacer()
                    PracticeSpeakerButton(text: question.answer, language: question.answerLanguage)
                }
            }

            // Meerkeuze: goede antwoord in de kaart. Bij typen staat het verschil bij het invoerveld.
            if case .wrong(let given) = outcome, engine.showsFeedback, !prompt.isTyped {
                VStack(spacing: 6) {
                    if !given.trimmingCharacters(in: .whitespaces).isEmpty {
                        Text(given)
                            .font(.system(.body, design: .rounded))
                            .strikethrough()
                            .foregroundStyle(.red)
                    }
                    Text("Goed antwoord")
                        .font(.system(.caption, design: .rounded).weight(.semibold))
                        .foregroundStyle(.secondary)
                    Text(question.answer)
                        .font(.system(.title2, design: .rounded).weight(.bold))
                        .multilineTextAlignment(.center)
                        .textSelection(.enabled)
                }
                .frame(maxWidth: .infinity)
                .transition(.scale(scale: 0.9).combined(with: .opacity))
            }
        }
        .padding(.horizontal, 20)
        .padding(.vertical, 16)
        .frame(maxWidth: .infinity)
        .glassEffect(.regular.tint(cardTint).interactive(), in: .rect(cornerRadius: 26))
        .scaleEffect(outcome == .correct && engine.showsFeedback ? 1.02 : 1)
    }

    // MARK: Meerkeuze

    private func choiceButtons(_ options: [String]) -> some View {
        GlassEffectContainer(spacing: 12) {
            VStack(spacing: 12) {
                ForEach(Array(options.enumerated()), id: \.element) { index, option in
                    Button {
                        choose(option)
                    } label: {
                        HStack {
                            Text(option)
                                .font(.system(.title3, design: .rounded).weight(.semibold))
                                .multilineTextAlignment(.leading)
                                .foregroundStyle(.primary)
                            Spacer()
                            if let symbol = choiceSymbol(option) {
                                Image(systemName: symbol)
                                    .font(.title3)
                                    .foregroundStyle(symbol.contains("check") ? .green : .red)
                                    .transition(.scale.combined(with: .opacity))
                            }
                        }
                        .padding(.horizontal, 20)
                        .padding(.vertical, 16)
                        .frame(maxWidth: .infinity, minHeight: 56)
                        .contentShape(.rect)
                    }
                    .buttonStyle(.plain)
                    .glassEffect(.regular.tint(choiceTint(option)).interactive(), in: .rect(cornerRadius: 20))
                    .contentShape(.hoverEffect, .rect(cornerRadius: 20))
                    .hoverEffect(.highlight)
                    // Hardwaretoetsenbord (iPad): 1, 2, 3, 4 kiest het antwoord.
                    .keyboardShortcut(KeyEquivalent(Character(String((index + 1) % 10))), modifiers: [])
                    .disabled(chosen != nil)
                }
            }
        }
    }

    private func isCorrectOption(_ option: String) -> Bool {
        AnswerChecker(settings: engine.settings).isCorrect(option, expected: question.answer)
    }

    private func choiceTint(_ option: String) -> Color? {
        guard let chosen else { return nil }
        if isCorrectOption(option) { return .green.opacity(0.35) }
        if option == chosen { return .red.opacity(0.3) }
        return nil
    }

    private func choiceSymbol(_ option: String) -> String? {
        guard let chosen else { return nil }
        if isCorrectOption(option) { return "checkmark.circle.fill" }
        if option == chosen { return "xmark.circle.fill" }
        return nil
    }

    // MARK: Feedback

    @ViewBuilder
    private var feedbackPanel: some View {
        switch outcome {
        case .correct, .overridden:
            Label(outcome == .overridden ? String(localized: "Goedgerekend!") : PracticeQuestionCard.praise.randomElement()!,
                  systemImage: "checkmark.circle.fill")
                .font(.system(.title3, design: .rounded).weight(.bold))
                .foregroundStyle(.green)
                .transition(.scale.combined(with: .opacity))
        case .wrong where !prompt.isTyped:
            Label("Dat was niet goed", systemImage: "xmark.circle.fill")
                .font(.system(.title3, design: .rounded).weight(.bold))
                .foregroundStyle(.red)
                .transition(.scale.combined(with: .opacity))
        case .wrong, .almost, .none:
            EmptyView()
        }
    }

    private static let praise = [String(localized: "Goed zo!"), String(localized: "Top!"), String(localized: "Helemaal goed!"),
                                  String(localized: "Lekker bezig!"), String(localized: "Knap!"), String(localized: "Super!")]

    // MARK: Onderbalk

    @ViewBuilder
    private var bottomBar: some View {
        VStack(spacing: 10) {
            if prompt.kind == .flash {
                Button {
                    acknowledged += 1
                    engine.acknowledge()
                } label: {
                    Label("Ik snap het", systemImage: "hand.thumbsup.fill")
                        .font(.system(.title3, design: .rounded).weight(.bold))
                        .frame(maxWidth: .infinity, minHeight: 34)
                }
                .buttonStyle(.glassProminent)
                .keyboardShortcut(.defaultAction)
                .haptic(.impact(weight: .light), trigger: acknowledged)
            } else if prompt.isTyped {
                typingBar
            } else if case .wrong = outcome {
                nextButton(wide: false)
            }
        }
        .frame(maxWidth: PracticeQuestionCard.maxContentWidth)
        .frame(maxWidth: .infinity)
        .padding(.horizontal, 20)
        .padding(.bottom, 10)
    }

    private var answerBinding: Binding<String> {
        Binding(get: { text }, set: { newValue in
            if !outcome.isAnswered { text = newValue }
        })
    }

    @ViewBuilder
    private var typingBar: some View {
        let feedback = typingDiff

        if let feedback {
            // Verschil direct boven het invoerveld: jouw antwoord en het goede antwoord onder elkaar.
            TypingFeedbackPanel(diff: feedback.diff, almost: feedback.almost)
                .transition(.scale(scale: 0.95).combined(with: .opacity))

            if feedback.almost {
                nextButton(wide: true)
            } else {
                GlassEffectContainer(spacing: 10) {
                    HStack(spacing: 10) {
                        Button {
                            overrideAnswer()
                        } label: {
                            actionLabel("Dat bedoelde ik", systemImage: "checkmark")
                                .frame(maxWidth: .infinity)
                        }
                        .buttonStyle(.glass)
                        .controlSize(.large)
                        nextButton(wide: false)
                    }
                }
            }
        }

        if engine.settings.showSpecialCharacters && !outcome.isAnswered {
            PracticeSpecialCharacterBar(language: question.answerLanguage, text: $text)
        }

        HStack(spacing: 10) {
            TextField("Typ je antwoord…", text: answerBinding)
                .font(.system(.title3, design: .rounded).weight(.medium))
                .autocorrectionDisabled()
                .textInputAutocapitalization(.never)
                .submitLabel(outcome.isAnswered ? .next : .done)
                .focused($focused)
                .onSubmit(handleReturn)
                .padding(.horizontal, 18)
                .padding(.vertical, 12)
                .glassEffect(.regular.tint(cardTint).interactive(), in: .capsule)
                // Bij een verschil staat jouw antwoord al in het paneel: veld inklappen,
                // maar in beeld houden zodat het toetsenbord open blijft (Return = volgende).
                .opacity(feedback == nil ? 1 : 0)
                .frame(height: feedback == nil ? nil : 1)
                .clipped()
                .allowsHitTesting(feedback == nil)
                .accessibilityHidden(feedback != nil)

            if !outcome.isAnswered {
                Button(action: submit) {
                    Image(systemName: "checkmark")
                        .font(.title3.weight(.bold))
                        .frame(width: 34, height: 34)
                }
                .buttonStyle(.glassProminent)
                .buttonBorderShape(.circle)
                .disabled(text.trimmingCharacters(in: .whitespaces).isEmpty)
                .accessibilityLabel("Controleer")
            }
        }
    }

    @ViewBuilder
    private func nextButton(wide: Bool) -> some View {
        Button {
            engine.advance(from: prompt.id)
        } label: {
            if wide {
                actionLabel("Volgende", systemImage: "arrow.right")
                    .frame(maxWidth: .infinity)
            } else {
                // Alleen een pijl: zo past "Dat bedoelde ik" er altijd voluit naast.
                Image(systemName: "arrow.right")
                    .font(.system(.title3, design: .rounded).weight(.bold))
                    .frame(width: 50, height: 50)
                    .contentShape(.rect)
            }
        }
        .accessibilityLabel("Volgende")
        .buttonStyle(.glassProminent)
        .controlSize(.large)
        .keyboardShortcut(.defaultAction)
    }

    /// Zelfde opmaak voor "Volgende" en "Dat bedoelde ik": even hoog, icoon midden naast de tekst.
    private func actionLabel(_ title: LocalizedStringKey, systemImage: String) -> some View {
        HStack(alignment: .center, spacing: 8) {
            Image(systemName: systemImage)
                .font(.system(.headline, design: .rounded).weight(.bold))
                .frame(width: 20, height: 20)
            Text(title)
                .font(.system(.headline, design: .rounded))
                .lineLimit(1)
                .fixedSize(horizontal: true, vertical: false)
        }
        .frame(minHeight: 50, maxHeight: 50)
        .padding(.horizontal, 6)
        .contentShape(.rect)
    }

    // MARK: Acties

    private func handleReturn() {
        if outcome.isAnswered {
            engine.advance(from: prompt.id)
        } else {
            submit()
        }
        focused = true
    }

    private func submit() {
        guard !outcome.isAnswered else { return }
        let answer = text
        guard !answer.trimmingCharacters(in: .whitespaces).isEmpty else { return }
        let correct = engine.submit(answer)
        focused = true

        guard engine.showsFeedback else {
            // Toets: geen feedback, gewoon door.
            Feedback.tap()
            engine.advance(from: prompt.id)
            return
        }

        if correct {
            if prompt.isTyped,
               !AnswerChecker(settings: engine.settings).isExactlyCorrect(answer, expected: question.answer) {
                // Kleine typfout geaccepteerd: toon het verschil en wacht tot je zelf doorgaat.
                outcome = .almost(given: answer)
                Feedback.correct()
            } else {
                outcome = .correct
                Feedback.correct()
                advanceSoon(after: .milliseconds(850))
            }
        } else {
            outcome = .wrong(given: answer)
            Feedback.wrong()
        }
    }

    private func choose(_ option: String) {
        guard chosen == nil else { return }
        chosen = option
        if engine.choose(option) {
            outcome = .correct
            Feedback.correct()
            advanceSoon(after: .milliseconds(900))
        } else {
            outcome = .wrong(given: option)
            Feedback.wrong()
        }
    }

    private func overrideAnswer() {
        engine.overrideLast()
        outcome = .overridden
        Feedback.correct()
        advanceSoon(after: .milliseconds(500))
    }

    private func advanceSoon(after delay: Duration) {
        let id = prompt.id
        Feedback.prepare()
        Task { @MainActor in
            try? await Task.sleep(for: delay)
            withAnimation(.spring(response: 0.45, dampingFraction: 0.85)) {
                engine.advance(from: id)
            }
        }
    }
}

/// Compact paneel onder de vraag en boven het invoerveld: jouw antwoord en het goede antwoord
/// onder elkaar, met alleen de verschillende letters gemarkeerd.
private struct TypingFeedbackPanel: View {
    let diff: AnswerDiff
    let almost: Bool

    private var tint: Color { almost ? .orange : .red }

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            if almost {
                Label("Bijna goed, let op de spelling", systemImage: "exclamationmark.circle.fill")
                    .font(.system(.subheadline, design: .rounded).weight(.bold))
                    .foregroundStyle(.orange)
            } else {
                Label("Helaas, niet goed", systemImage: "xmark.circle.fill")
                    .font(.system(.subheadline, design: .rounded).weight(.bold))
                    .foregroundStyle(.red)
            }

            row("Jij", text: attributed(diff.given, isGiven: true))
            row("Goed", text: attributed(diff.expected, isGiven: false))

            if diff.usesAlternative {
                Text("Alle goede antwoorden: \(diff.expectedFull)")
                    .font(.system(.caption, design: .rounded))
                    .foregroundStyle(.secondary)
                    .textSelection(.enabled)
            }
        }
        .padding(.horizontal, 16)
        .padding(.vertical, 12)
        .frame(maxWidth: .infinity, alignment: .leading)
        .glassEffect(.regular.tint(tint.opacity(0.25)), in: .rect(cornerRadius: 22))
        .accessibilityElement(children: .combine)
    }

    private func row(_ title: LocalizedStringKey, text: AttributedString) -> some View {
        HStack(alignment: .firstTextBaseline, spacing: 10) {
            Text(title)
                .font(.system(.caption, design: .rounded).weight(.semibold))
                .textCase(.uppercase)
                .foregroundStyle(.secondary)
                .frame(minWidth: 44, alignment: .leading)
                .fixedSize()
            Text(text)
                .font(.system(.title3, design: .rounded).weight(.medium))
                .frame(maxWidth: .infinity, alignment: .leading)
                .textSelection(.enabled)
        }
    }

    /// Jouw antwoord: foute/extra letters rood en doorgestreept.
    /// Goede antwoord: ontbrekende/andere letters groen, vet en onderstreept.
    private func attributed(_ segments: [AnswerDiffSegment], isGiven: Bool) -> AttributedString {
        var result = AttributedString()
        for segment in segments {
            var part = AttributedString(segment.text)
            if segment.isDifferent {
                if isGiven {
                    part.swiftUI.foregroundColor = .red
                    part.swiftUI.strikethroughStyle = .single
                } else {
                    part.swiftUI.foregroundColor = .green
                    part.swiftUI.backgroundColor = Color.green.opacity(0.2)
                    part.swiftUI.underlineStyle = .single
                    part.swiftUI.font = .system(.title3, design: .rounded).weight(.heavy)
                }
            }
            result.append(part)
        }
        return result
    }
}
