import SwiftUI

/// Resultatenscherm: cijfer, nauwkeurigheid, XP, nieuwe badges en per woord hoe het ging.
struct PracticeResultsView: View {
    let listID: String
    let summary: PracticeOutcomeSummary
    let onRepeat: () -> Void
    /// Opnieuw met alleen de woorden die fout gingen (nil = niet aanbieden).
    var onRepeatMistakes: (() -> Void)? = nil
    let onDone: () -> Void

    @Environment(LoekStore.self) private var store
    @State private var appeared = false
    @State private var shownXP = 0

    private var result: SessionResult { summary.result }

    /// Aantal woorden dat minstens één keer fout ging.
    private var mistakeCount: Int { result.items.filter { $0.wrong > 0 }.count }

    private var gradeColor: Color {
        if result.grade < 5.5 { return .red }
        if result.grade > 8 { return .green }
        return .orange
    }

    private var title: String {
        if summary.connectWon == true { return String(localized: "Op tijd gekoppeld!") }
        if summary.connectWon == false { return String(localized: "De tijd is op!") }
        if result.grade >= 8 { return String(localized: "Fantastisch gedaan!") }
        if result.grade >= 5.5 { return String(localized: "Goed bezig!") }
        return String(localized: "Blijf oefenen!")
    }

    var body: some View {
        ScrollView {
            VStack(spacing: 20) {
                header
                statsRow
                if !summary.badges.isEmpty { badgesSection }
                if !summary.mistakes.isEmpty && result.mode == .exam { mistakesSection }
                if !result.items.isEmpty { wordsSection }
            }
            .readableWidth(Theme.practiceWidth)
            .padding(.horizontal, 20)
            .padding(.top, 24)
            .padding(.bottom, 24)
        }
        .safeAreaInset(edge: .bottom) { buttons }
        .overlay {
            if result.grade >= 8 && !result.items.isEmpty {
                PracticeConfettiView()
                    .allowsHitTesting(false)
                    .ignoresSafeArea()
                    .accessibilityHidden(true)
            }
        }
        .onAppear {
            withAnimation(.spring(response: 0.7, dampingFraction: 0.7).delay(0.1)) { appeared = true }
            withAnimation(.easeOut(duration: 1.0).delay(0.4)) { shownXP = summary.xp }
            celebrate()
        }
    }

    // MARK: Kop

    private var header: some View {
        VStack(spacing: 14) {
            LoekAvatar(size: 72)
            Text(title)
                .font(.system(.largeTitle, design: .rounded).weight(.bold))
                .multilineTextAlignment(.center)

            Text(String(format: "%.1f", locale: .current, result.grade))
                .font(.system(size: 76, weight: .heavy, design: .rounded))
                .foregroundStyle(gradeColor)
                .scaleEffect(appeared ? 1 : 0.4)
                .opacity(appeared ? 1 : 0)
                .accessibilityLabel("Cijfer \(String(format: "%.1f", result.grade))")
            Text(result.mode.title)
                .font(.system(.subheadline, design: .rounded).weight(.semibold))
                .foregroundStyle(.secondary)
        }
        .frame(maxWidth: .infinity)
        .padding(.vertical, 24)
        .glassEffect(.regular.tint(gradeColor.opacity(0.12)), in: .rect(cornerRadius: 26))
    }

    private var statsRow: some View {
        GlassEffectContainer(spacing: 12) {
            HStack(spacing: 12) {
                VStack(spacing: 8) {
                    ZStack {
                        ProgressRing(progress: appeared ? result.accuracy : 0, lineWidth: 8, tint: gradeColor)
                        Text("\(Int((result.accuracy * 100).rounded()))%")
                            .font(.system(.headline, design: .rounded).weight(.bold))
                    }
                    .frame(width: 64, height: 64)
                    Text("Goed")
                        .font(.system(.caption, design: .rounded).weight(.semibold))
                        .foregroundStyle(.secondary)
                }
                .frame(maxWidth: .infinity)
                .padding(.vertical, 16)
                .glassEffect(.regular, in: .rect(cornerRadius: 22))

                statTile(value: "+\(shownXP)", title: "XP verdiend", symbol: "bolt.fill", color: Theme.loekYellow)
                statTile(value: "\(result.correct)/\(result.correct + result.wrong)", title: "Antwoorden",
                         symbol: "checkmark.circle.fill", color: .green)
            }
        }
    }

    private func statTile(value: String, title: LocalizedStringKey, symbol: String, color: Color) -> some View {
        VStack(spacing: 8) {
            Image(systemName: symbol)
                .font(.title2)
                .foregroundStyle(color)
            Text(value)
                .font(.system(.title3, design: .rounded).weight(.bold))
                .monospacedDigit()
                .contentTransition(.numericText())
                .lineLimit(1)
                .minimumScaleFactor(0.6)
            Text(title)
                .font(.system(.caption, design: .rounded).weight(.semibold))
                .foregroundStyle(.secondary)
        }
        .frame(maxWidth: .infinity)
        .padding(.vertical, 16)
        .glassEffect(.regular, in: .rect(cornerRadius: 22))
    }

    // MARK: Badges

    private var badgesSection: some View {
        VStack(alignment: .leading, spacing: 12) {
            sectionTitle("Nieuwe badges!", symbol: "rosette")
            ForEach(summary.badges) { badge in
                HStack(spacing: 14) {
                    Image(systemName: badge.symbol)
                        .font(.title2)
                        .foregroundStyle(Theme.loekYellow)
                        .frame(width: 46, height: 46)
                        .glassEffect(.regular.tint(Theme.loekYellow.opacity(0.3)), in: .circle)
                        .symbolEffect(.bounce, value: appeared)
                    VStack(alignment: .leading, spacing: 2) {
                        Text(badge.title).font(.system(.headline, design: .rounded))
                        Text(badge.detail).font(.system(.subheadline, design: .rounded)).foregroundStyle(.secondary)
                    }
                    Spacer(minLength: 0)
                }
            }
        }
        .glassCard(tint: Theme.loekYellow.opacity(0.15))
    }

    // MARK: Fouten (toets)

    private var mistakesSection: some View {
        VStack(alignment: .leading, spacing: 12) {
            sectionTitle("Fouten", symbol: "xmark.circle")
            ForEach(summary.mistakes) { mistake in
                VStack(alignment: .leading, spacing: 4) {
                    Text(mistake.prompt)
                        .font(.system(.headline, design: .rounded))
                    HStack(alignment: .firstTextBaseline, spacing: 6) {
                        Image(systemName: "xmark").foregroundStyle(.red).imageScale(.small)
                        Text(mistake.given.isEmpty ? "—" : mistake.given)
                            .strikethrough()
                            .foregroundStyle(.red)
                    }
                    HStack(alignment: .firstTextBaseline, spacing: 6) {
                        Image(systemName: "checkmark").foregroundStyle(.green).imageScale(.small)
                        Text(mistake.expected).foregroundStyle(.green)
                    }
                }
                .font(.system(.body, design: .rounded))
                .frame(maxWidth: .infinity, alignment: .leading)
                if mistake.id != summary.mistakes.last?.id { Divider() }
            }
        }
        .glassCard(tint: .red.opacity(0.08))
    }

    // MARK: Per woord

    private var wordsSection: some View {
        let current = store.list(withID: listID)
        return VStack(alignment: .leading, spacing: 12) {
            sectionTitle("Per woord", symbol: "list.bullet")
            ForEach(result.items) { item in
                let word = current?.words.first { $0.id == item.word.id } ?? item.word
                HStack(spacing: 12) {
                    masteryIcon(word.mastery)
                    VStack(alignment: .leading, spacing: 2) {
                        Text(word.term).font(.system(.headline, design: .rounded))
                        Text(word.definition)
                            .font(.system(.subheadline, design: .rounded))
                            .foregroundStyle(.secondary)
                    }
                    Spacer(minLength: 8)
                    HStack(spacing: 8) {
                        if item.correct > 0 {
                            Label("\(item.correct)", systemImage: "checkmark").foregroundStyle(.green)
                        }
                        if item.wrong > 0 {
                            Label("\(item.wrong)", systemImage: "xmark").foregroundStyle(.red)
                        }
                    }
                    .labelStyle(PracticeCompactLabelStyle())
                    .font(.system(.subheadline, design: .rounded).weight(.semibold))
                }
                .accessibilityElement(children: .combine)
            }
        }
        .glassCard()
    }

    private func masteryIcon(_ mastery: Word.Mastery) -> some View {
        let (symbol, color, label): (String, Color, String) = switch mastery {
        case .mastered: ("star.fill", .green, String(localized: "Gekend"))
        case .learning: ("circle.lefthalf.filled", .orange, String(localized: "Bezig"))
        case .new: ("circle", .secondary, String(localized: "Nieuw"))
        }
        return Image(systemName: symbol)
            .foregroundStyle(color)
            .font(.title3)
            .frame(width: 28)
            .accessibilityLabel(label)
    }

    private func sectionTitle(_ text: LocalizedStringKey, symbol: String) -> some View {
        Label(text, systemImage: symbol)
            .font(.system(.title3, design: .rounded).weight(.bold))
    }

    // MARK: Trillen

    /// Feestelijke trilling bij het verschijnen; sterker bij een 8 of hoger, en nog een rondje voor nieuwe badges.
    private func celebrate() {
        let hasBadges = !summary.badges.isEmpty
        Task { @MainActor in
            // Wachten tot het cijfer in beeld springt.
            try? await Task.sleep(for: .milliseconds(150))
            if summary.connectWon == false {
                Feedback.error()
            } else {
                Feedback.celebrate(strong: summary.connectWon == true || result.grade >= 8)
            }
            guard hasBadges else { return }
            try? await Task.sleep(for: .milliseconds(1100))
            Feedback.celebrate(strong: true)
        }
    }

    // MARK: Knoppen

    private var buttons: some View {
        GlassEffectContainer(spacing: 12) {
            VStack(spacing: 12) {
                if let onRepeatMistakes, mistakeCount > 0 {
                    Button { Feedback.medium(); onRepeatMistakes() } label: {
                        Label(ListsStyle.retryMistakesTitle(mistakeCount), systemImage: "arrow.counterclockwise")
                            .font(.system(.headline, design: .rounded))
                            .frame(maxWidth: .infinity, minHeight: 34)
                    }
                    .buttonStyle(.glass)
                    .tint(.red)
                }
                HStack(spacing: 12) {
                    Button { Feedback.medium(); onRepeat() } label: {
                        Label("Nog een keer", systemImage: "arrow.clockwise")
                            .font(.system(.headline, design: .rounded))
                            .frame(maxWidth: .infinity, minHeight: 34)
                    }
                    .buttonStyle(.glass)

                    Button { Feedback.tap(); onDone() } label: {
                        Label("Klaar", systemImage: "checkmark")
                            .font(.system(.headline, design: .rounded))
                            .frame(maxWidth: .infinity, minHeight: 34)
                    }
                    .buttonStyle(.glassProminent)
                    // Hardwaretoetsenbord (iPad): Return = Klaar.
                    .keyboardShortcut(.defaultAction)
                }
            }
        }
        .readableWidth(Theme.practiceWidth)
        .padding(.horizontal, 20)
        .padding(.bottom, 8)
    }
}

// MARK: - Confetti

/// Eenvoudige confetti met Canvas + TimelineView.
struct PracticeConfettiView: View {
    private struct Piece {
        let x: Double
        let delay: Double
        let speed: Double
        let drift: Double
        let spin: Double
        let size: Double
        let color: Color
    }

    @State private var start = Date()
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    private let pieces: [Piece] = (0..<90).map { _ in
        Piece(x: .random(in: 0...1), delay: .random(in: 0...0.8), speed: .random(in: 220...420),
              drift: .random(in: -60...60), spin: .random(in: -6...6), size: .random(in: 6...12),
              color: [Theme.loekYellow, .orange, .pink, .mint, .blue, .purple, .green].randomElement()!)
    }

    var body: some View {
        if !reduceMotion {
            TimelineView(.animation) { timeline in
                let elapsed = timeline.date.timeIntervalSince(start)
                Canvas { context, size in
                    for piece in pieces {
                        let t = elapsed - piece.delay
                        guard t > 0 else { continue }
                        let y = -20 + t * piece.speed
                        guard y < size.height + 20 else { continue }
                        let x = piece.x * size.width + sin(t * 2 + piece.drift) * piece.drift
                        let opacity = max(0, min(1, 4 - t))
                        guard opacity > 0 else { continue }
                        var ctx = context
                        ctx.opacity = opacity
                        ctx.translateBy(x: x, y: y)
                        ctx.rotate(by: .radians(t * piece.spin))
                        let rect = CGRect(x: -piece.size / 2, y: -piece.size / 4, width: piece.size, height: piece.size / 2)
                        ctx.fill(Path(roundedRect: rect, cornerRadius: 1.5), with: .color(piece.color))
                    }
                }
            }
            .onAppear { start = Date() }
        }
    }
}
