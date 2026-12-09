import SwiftUI

/// "Koppelrace": tik een woord en de bijbehorende vertaling voordat de tijd op is.
struct PracticeConnectView: View {
    let engine: PracticeConnectEngine

    @Namespace private var glassSpace
    @State private var showPenalty = false

    private let columns = [GridItem(.adaptive(minimum: 150), spacing: 12)]

    var body: some View {
        VStack(spacing: 16) {
            timerHeader

            ScrollView {
                GlassEffectContainer(spacing: 14) {
                    LazyVGrid(columns: columns, spacing: 12) {
                        ForEach(engine.visibleTiles) { tile in
                            tileButton(tile)
                        }
                    }
                    // iPad: meer kolommen, maar niet over de volle breedte van een 13"-scherm.
                    .readableWidth(Theme.wideContentWidth)
                    .padding(.horizontal, 20)
                    .padding(.bottom, 20)
                }
            }
            .scrollBounceBehavior(.basedOnSize)
        }
        .animation(.spring(response: 0.45, dampingFraction: 0.75), value: engine.visibleTiles.map(\.id))
        .task { await engine.run() }
        .onChange(of: Int(engine.timeLeft.rounded(.up))) { old, new in
            // Laatste 10 seconden: een tikje per seconde.
            guard !engine.isFinished, new < old, new > 0, new <= 10 else { return }
            Feedback.tick()
        }
    }

    // MARK: Klok

    private var timerHeader: some View {
        let seconds = Int(engine.timeLeft.rounded(.up))
        let urgent = engine.timeLeft <= 10
        return HStack(spacing: 14) {
            ZStack {
                ProgressRing(progress: engine.timeFraction, lineWidth: 6, tint: urgent ? .red : Theme.loekYellow)
                Image(systemName: "timer")
                    .font(.headline)
                    .foregroundStyle(urgent ? .red : .primary)
            }
            .frame(width: 44, height: 44)

            VStack(alignment: .leading, spacing: 2) {
                Text("\(seconds) s")
                    .font(.system(.title, design: .rounded).weight(.bold))
                    .monospacedDigit()
                    .contentTransition(.numericText(countsDown: true))
                    .animation(.snappy, value: seconds)
                    .foregroundStyle(urgent ? .red : .primary)
                Text("\(engine.matchedPairIDs.count) van \(engine.totalPairs) gekoppeld")
                    .font(.system(.subheadline, design: .rounded))
                    .foregroundStyle(.secondary)
                    .contentTransition(.numericText())
            }
            Spacer()
            if showPenalty {
                Text("−3 s")
                    .font(.system(.title2, design: .rounded).weight(.heavy))
                    .foregroundStyle(.red)
                    .padding(.horizontal, 12).padding(.vertical, 6)
                    .glassEffect(.regular.tint(.red.opacity(0.25)), in: .capsule)
                    .transition(.scale.combined(with: .opacity))
            }
        }
        .padding(.horizontal, 18)
        .padding(.vertical, 12)
        .glassEffect(.regular, in: .rect(cornerRadius: 26))
        .readableWidth(Theme.wideContentWidth)
        .padding(.horizontal, 20)
        .accessibilityElement(children: .combine)
    }

    // MARK: Tegels

    private func tileButton(_ tile: PracticeConnectEngine.Tile) -> some View {
        let state = engine.state(of: tile)
        return Button {
            pick(tile)
        } label: {
            Text(tile.label)
                .font(.system(.headline, design: .rounded))
                .multilineTextAlignment(.center)
                .minimumScaleFactor(0.7)
                .foregroundStyle(.primary)
                .padding(.horizontal, 12)
                .padding(.vertical, 14)
                .frame(maxWidth: .infinity, minHeight: 72)
                .contentShape(.rect)
        }
        .buttonStyle(.plain)
        .glassEffect(.regular.tint(tint(for: state, tile: tile)).interactive(), in: .rect(cornerRadius: 22))
        .glassEffectID(tile.id, in: glassSpace)
        .glassEffectTransition(.matchedGeometry)
        .contentShape(.hoverEffect, .rect(cornerRadius: 22))
        .hoverEffect(.highlight)
        .scaleEffect(state == .selected ? 1.05 : state == .matched ? 0.92 : 1)
        .offset(x: state == .wrong ? -4 : 0)
        .animation(state == .wrong ? .spring(response: 0.08, dampingFraction: 0.2) : .spring(response: 0.3, dampingFraction: 0.7),
                   value: state)
        .accessibilityLabel(tile.label)
        .accessibilityAddTraits(state == .selected ? .isSelected : [])
    }

    private func tint(for state: PracticeConnectEngine.TileState, tile: PracticeConnectEngine.Tile) -> Color? {
        switch state {
        case .idle: tile.isTerm ? nil : Theme.loekYellow.opacity(0.12)
        case .selected: Theme.loekYellow.opacity(0.55)
        case .matched: .green.opacity(0.5)
        case .wrong: .red.opacity(0.45)
        }
    }

    private func pick(_ tile: PracticeConnectEngine.Tile) {
        let result = withAnimation(.spring(response: 0.3, dampingFraction: 0.7)) { engine.pick(tile) }
        switch result {
        case true?:
            Feedback.correct()
            Feedback.medium()
        case false?:
            Feedback.wrong()
            withAnimation(.spring) { showPenalty = true }
            Task { @MainActor in
                try? await Task.sleep(for: .seconds(1))
                withAnimation(.easeOut) { showPenalty = false }
            }
        case nil:
            Feedback.tap()
        }
    }
}
