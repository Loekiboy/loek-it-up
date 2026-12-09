import Charts
import SwiftUI

/// Statistiekkaarten: reeks, XP, sessies, nauwkeurigheid, weekgrafiek en dagdoel.
struct ProfileStatsSection: View {
    @Environment(ProgressStore.self) private var progress
    @Environment(\.horizontalSizeClass) private var sizeClass

    private var accuracyText: String {
        let total = progress.data.totalCorrect + progress.data.totalWrong
        guard total > 0 else { return "–" }
        let pct = Int((Double(progress.data.totalCorrect) / Double(total) * 100).rounded())
        return "\(pct)%"
    }

    /// iPhone: 2×2 tegels. iPad (brede weergave): alle vier naast elkaar.
    private var columns: [GridItem] {
        Array(repeating: GridItem(.flexible(), spacing: 12), count: sizeClass == .regular ? 4 : 2)
    }

    var body: some View {
        VStack(spacing: 12) {
            GlassEffectContainer(spacing: 12) {
                LazyVGrid(columns: columns, spacing: 12) {
                    ProfileStatTile(title: "Reeks", value: "\(progress.currentStreak)",
                                    detail: "Langste: \(progress.data.longestStreak) dagen",
                                    symbol: "flame.fill", color: .orange)
                    ProfileStatTile(title: "XP", value: "\(progress.data.totalXp)",
                                    detail: "Totaal verdiend", symbol: "bolt.fill", color: Theme.loekYellow)
                    ProfileStatTile(title: "Sessies", value: "\(progress.data.totalSessions)",
                                    detail: "Keer geoefend", symbol: "checklist", color: .blue)
                    ProfileStatTile(title: "Goed", value: accuracyText,
                                    detail: "\(progress.data.totalCorrect) goed · \(progress.data.totalWrong) fout",
                                    symbol: "target", color: .green)
                }
            }

            ProfileWeekChart()
            ProfileDailyGoalCard()
        }
    }
}

private struct ProfileStatTile: View {
    let title: LocalizedStringKey
    let value: String
    let detail: LocalizedStringKey
    let symbol: String
    let color: Color

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            Label(title, systemImage: symbol)
                .font(.subheadline.weight(.semibold))
                .foregroundStyle(color)
            Text(value)
                .font(.system(.largeTitle, design: .rounded).weight(.bold))
                .contentTransition(.numericText())
                .lineLimit(1)
                .minimumScaleFactor(0.6)
            Text(detail)
                .font(.caption)
                .foregroundStyle(.secondary)
                .lineLimit(2)
        }
        .padding(16)
        .frame(maxWidth: .infinity, minHeight: 120, alignment: .topLeading)
        .glassEffect(.regular.tint(color.opacity(0.12)).interactive(), in: .rect(cornerRadius: 26))
        .animation(.smooth, value: value)
        .accessibilityElement(children: .combine)
    }
}

/// Staafgrafiek van de laatste 7 dagen.
private struct ProfileWeekChart: View {
    @Environment(ProgressStore.self) private var progress
    @Environment(\.loekAccent) private var accent

    private struct Day: Identifiable {
        let id: Int
        let label: String
        let count: Int
        let isToday: Bool
    }

    private var days: [Day] {
        let formatter = DateFormatter()
        formatter.locale = .current
        formatter.dateFormat = "EEEEEE" // "ma", "di", …
        return progress.lastSevenDays.enumerated().map { index, entry in
            Day(id: index, label: formatter.string(from: entry.date), count: entry.count,
                isToday: Calendar.current.isDateInToday(entry.date))
        }
    }

    var body: some View {
        let days = days
        let total = days.reduce(0) { $0 + $1.count }
        VStack(alignment: .leading, spacing: 12) {
            HStack(alignment: .firstTextBaseline) {
                Text("Afgelopen week")
                    .font(.system(.headline, design: .rounded))
                Spacer()
                Text("\(total) woorden")
                    .font(.subheadline)
                    .foregroundStyle(.secondary)
                    .contentTransition(.numericText())
            }
            Chart(days) { day in
                BarMark(x: .value("Dag", day.label), y: .value("Woorden", day.count))
                    .foregroundStyle(day.isToday ? accent : accent.opacity(0.5))
                    .clipShape(.rect(cornerRadius: 6))
                    .annotation(position: .top) {
                        if day.count > 0 {
                            Text("\(day.count)")
                                .font(.caption2)
                                .foregroundStyle(.secondary)
                        }
                    }
            }
            .chartYAxis(.hidden)
            .chartXScale(domain: days.map(\.label))
            .frame(height: 160)
            .accessibilityLabel("Geoefende woorden per dag, afgelopen week")
        }
        .glassCard()
    }
}

/// Dagdoel instellen (5…200, per 5).
private struct ProfileDailyGoalCard: View {
    @Environment(ProgressStore.self) private var progress
    @Environment(\.loekAccent) private var accent

    var body: some View {
        let goal = progress.data.dailyGoal
        HStack(spacing: 16) {
            ZStack {
                ProgressRing(progress: progress.todayProgress, lineWidth: 7, tint: accent)
                Text("\(progress.todayWords)")
                    .font(.system(.headline, design: .rounded).weight(.bold))
                    .contentTransition(.numericText())
            }
            .frame(width: 56, height: 56)

            VStack(alignment: .leading, spacing: 4) {
                Text("Dagdoel")
                    .font(.system(.headline, design: .rounded))
                Stepper(value: Binding(
                    get: { goal },
                    set: { newValue in
                        Feedback.select()
                        withAnimation(.smooth) { progress.setDailyGoal(newValue) }
                    }
                ), in: 5...200, step: 5) {
                    Text("\(goal) woorden per dag")
                        .font(.subheadline)
                        .foregroundStyle(.secondary)
                        .contentTransition(.numericText())
                }
            }
        }
        .glassCard()
        .animation(.smooth, value: goal)
    }
}

/// Alle badges: behaald = gekleurd glas, nog niet = gedimd met slotje.
struct ProfileBadgesGrid: View {
    @Environment(ProgressStore.self) private var progress
    @State private var selected: ProgressStore.Achievement?

    private let columns = [GridItem(.adaptive(minimum: 96), spacing: 12)]
    private let palette: [Color] = [.orange, .pink, .purple, .blue, .teal, .green, .yellow, .red, .indigo, .mint]

    var body: some View {
        let unlocked = Set(progress.data.achievements)
        VStack(alignment: .leading, spacing: 10) {
            Text("\(unlocked.count) van \(ProgressStore.allAchievements.count) behaald")
                .font(.subheadline)
                .foregroundStyle(.secondary)
                .contentTransition(.numericText())
            GlassEffectContainer(spacing: 12) {
                LazyVGrid(columns: columns, spacing: 12) {
                    ForEach(Array(ProgressStore.allAchievements.enumerated()), id: \.element.id) { index, badge in
                        let isUnlocked = unlocked.contains(badge.id)
                        let color = palette[index % palette.count]
                        Button {
                            Feedback.tap()
                            selected = badge
                        } label: {
                            VStack(spacing: 8) {
                                ZStack(alignment: .bottomTrailing) {
                                    Image(systemName: badge.symbol)
                                        .font(.title.weight(.semibold))
                                        .foregroundStyle(isUnlocked ? color : .secondary)
                                        .frame(width: 44, height: 44)
                                    if !isUnlocked {
                                        Image(systemName: "lock.fill")
                                            .font(.caption2.weight(.bold))
                                            .foregroundStyle(.secondary)
                                            .offset(x: 6, y: 4)
                                    }
                                }
                                Text(badge.title)
                                    .font(.caption.weight(.semibold))
                                    .multilineTextAlignment(.center)
                                    .lineLimit(2)
                                    .foregroundStyle(isUnlocked ? .primary : .secondary)
                            }
                            .padding(12)
                            .frame(maxWidth: .infinity, minHeight: 104)
                            .glassEffect(isUnlocked ? .regular.tint(color.opacity(0.3)).interactive()
                                                    : .regular.interactive(),
                                         in: .rect(cornerRadius: 22))
                            .opacity(isUnlocked ? 1 : 0.55)
                        }
                        .buttonStyle(.plain)
                        .accessibilityLabel(isUnlocked ? "\(badge.title), behaald" : "\(badge.title), nog niet behaald")
                        .accessibilityHint(badge.detail)
                    }
                }
            }
        }
        .alert(selected?.title ?? "", isPresented: Binding(get: { selected != nil }, set: { if !$0 { selected = nil } })) {
            Button("OK", role: .cancel) { Feedback.tap() }
        } message: {
            if let selected {
                Text(progress.data.achievements.contains(selected.id)
                     ? "\(selected.detail). Behaald!"
                     : "\(selected.detail). Nog niet behaald.")
            }
        }
    }
}
