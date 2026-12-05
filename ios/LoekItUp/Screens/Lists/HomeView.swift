import SwiftUI

/// Tab "Vandaag": dagdoel, reeks, verder oefenen en herhalen.
struct HomeView: View {
    @Environment(LoekStore.self) private var store
    @Environment(ProgressStore.self) private var progress
    @Environment(AppRouter.self) private var router
    @AppStorage(ListsLastMode.storageKey) private var lastModeRaw = "{}"

    @State private var path: [ListsRoute] = []
    @State private var practice: ListsPracticeRequest?
    @State private var showEditor = false

    private var recentLists: [WordList] {
        store.lists.sorted { ($0.lastStudied ?? $0.updatedAt) > ($1.lastStudied ?? $1.updatedAt) }
    }

    private var lastStudiedList: WordList? {
        store.lists.filter { $0.lastStudied != nil }.max { $0.lastStudied! < $1.lastStudied! }
    }

    private var dueByList: [(list: WordList, words: [Word])] {
        store.lists.compactMap { list in
            let due = progress.dueWords(in: list)
            return due.isEmpty ? nil : (list, due)
        }
        .sorted { $0.words.count > $1.words.count }
    }

    var body: some View {
        NavigationStack(path: $path) {
            ScrollView {
                VStack(alignment: .leading, spacing: 20) {
                    HomeGreeting()
                    HomeGoalCard(todayWords: progress.todayWords, dailyGoal: progress.data.dailyGoal,
                                 goalProgress: progress.todayProgress, streak: progress.currentStreak,
                                 totalXp: progress.data.totalXp)

                    if store.lists.isEmpty {
                        emptyState
                    } else {
                        if let list = lastStudiedList { continueCard(list) }
                        if !dueByList.isEmpty { reviewCard }
                        recentCarousel
                        quickActions
                    }
                }
                .padding(.horizontal)
                .padding(.bottom, 24)
                .animation(.smooth, value: store.lists.count)
            }
            .loekBackground()
            .navigationTitle("Vandaag")
            .navigationBarTitleDisplayMode(.large)
            .navigationDestination(for: ListsRoute.self) { route in
                ListsDetailView(listID: route.listID)
            }
            .sheet(item: $practice) { request in
                PracticeSetupSheet(listID: request.listID, wordIDs: request.wordIDs, mode: request.mode)
            }
            .sheet(isPresented: $showEditor) {
                ListsEditorView(listID: nil)
            }
        }
    }

    // MARK: Verder waar je was

    private func continueCard(_ list: WordList) -> some View {
        let mode = ListsLastMode.decode(lastModeRaw)[list.id] ?? .steps
        return VStack(alignment: .leading, spacing: 14) {
            Label("Verder waar je was", systemImage: "arrow.uturn.forward.circle.fill")
                .font(.subheadline.weight(.semibold))
                .foregroundStyle(.secondary)
            Button {
                path.append(ListsRoute(listID: list.id))
            } label: {
                HStack(spacing: 14) {
                    SubjectBadge(subject: list.subjectInfo, size: 48)
                    VStack(alignment: .leading, spacing: 4) {
                        Text(list.title)
                            .font(ListsStyle.headline)
                            .foregroundStyle(.primary)
                            .multilineTextAlignment(.leading)
                        Text("\(ListsStyle.languages(list)) · \(list.progressPct)% geleerd")
                            .font(.subheadline)
                            .foregroundStyle(.secondary)
                    }
                    Spacer(minLength: 0)
                    ProgressRing(progress: list.progress, lineWidth: 5, tint: list.subjectInfo.color)
                        .frame(width: 38, height: 38)
                }
            }
            .buttonStyle(.plain)

            Button {
                Feedback.tap()
                practice = ListsPracticeRequest(listID: list.id, mode: mode)
            } label: {
                Label("Ga verder · \(mode.title)", systemImage: "play.fill")
                    .font(.headline)
                    .frame(maxWidth: .infinity)
            }
            .buttonStyle(.glassProminent)
            .controlSize(.large)
        }
        .glassCard(tint: list.subjectInfo.color.opacity(0.08))
    }

    // MARK: Herhalen vandaag

    private var reviewCard: some View {
        let total = dueByList.reduce(0) { $0 + $1.words.count }
        return VStack(alignment: .leading, spacing: 12) {
            HStack {
                Label("Herhalen vandaag", systemImage: "arrow.clockwise.circle.fill")
                    .font(ListsStyle.headline)
                Spacer()
                Text("\(total)")
                    .font(.system(.title2, design: .rounded, weight: .bold))
                    .foregroundStyle(.orange)
                    .contentTransition(.numericText())
            }
            Text(total == 1 ? "Er staat 1 woord klaar om te herhalen." : "Er staan \(total) woorden klaar om te herhalen.")
                .font(.subheadline)
                .foregroundStyle(.secondary)
            ForEach(dueByList.prefix(3), id: \.list.id) { item in
                Button {
                    Feedback.tap()
                    practice = ListsPracticeRequest(listID: item.list.id, wordIDs: item.words.map(\.id), mode: .typing)
                } label: {
                    HStack {
                        SubjectBadge(subject: item.list.subjectInfo, size: 30)
                        Text(item.list.title)
                            .lineLimit(1)
                        Spacer()
                        Text(ListsStyle.wordCount(item.words.count))
                            .font(.subheadline)
                            .foregroundStyle(.secondary)
                        Image(systemName: "play.circle.fill")
                            .foregroundStyle(.orange)
                    }
                    .padding(.vertical, 4)
                    .contentShape(.rect)
                }
                .buttonStyle(.plain)
            }
        }
        .glassCard(tint: Color.orange.opacity(0.1))
    }

    // MARK: Recente lijsten

    private var recentCarousel: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack {
                Text("Recente lijsten")
                    .font(ListsStyle.headline)
                Spacer()
                Button("Alle lijsten") { router.selectedTab = .lists }
                    .font(.subheadline.weight(.semibold))
            }
            ScrollView(.horizontal, showsIndicators: false) {
                GlassEffectContainer(spacing: 12) {
                    LazyHStack(spacing: 12) {
                        ForEach(recentLists.prefix(10)) { list in
                            Button { path.append(ListsRoute(listID: list.id)) } label: {
                                HomeListTile(list: list)
                            }
                            .buttonStyle(.plain)
                        }
                    }
                    .padding(.vertical, 4)
                    .scrollTargetLayout()
                }
            }
            .scrollTargetBehavior(.viewAligned)
            .scrollClipDisabled()
        }
    }

    private var quickActions: some View {
        GlassEffectContainer(spacing: 12) {
            HStack(spacing: 12) {
                Button { showEditor = true } label: {
                    Label("Nieuwe lijst", systemImage: "plus")
                        .frame(maxWidth: .infinity)
                }
                Button { router.selectedTab = .discover } label: {
                    Label("Ontdekken", systemImage: "sparkles")
                        .frame(maxWidth: .infinity)
                }
            }
            .buttonStyle(.glass)
            .controlSize(.large)
        }
    }

    // MARK: Leeg

    private var emptyState: some View {
        VStack(spacing: 14) {
            Image(systemName: "books.vertical")
                .font(.system(size: 44))
                .foregroundStyle(Theme.loekYellow)
            Text("Nog geen lijsten")
                .font(ListsStyle.headline)
            Text("Maak je eerste woordenlijst of zoek een lijst van iemand anders.")
                .font(.subheadline)
                .foregroundStyle(.secondary)
                .multilineTextAlignment(.center)
            GlassEffectContainer(spacing: 10) {
                VStack(spacing: 10) {
                    Button { showEditor = true } label: {
                        Label("Nieuwe lijst", systemImage: "plus").frame(maxWidth: .infinity)
                    }
                    .buttonStyle(.glassProminent)
                    Button { router.selectedTab = .discover } label: {
                        Label("Ontdek lijsten", systemImage: "sparkles").frame(maxWidth: .infinity)
                    }
                    .buttonStyle(.glass)
                }
                .controlSize(.large)
            }
        }
        .frame(maxWidth: .infinity)
        .glassCard()
    }
}

// MARK: - Onderdelen

private struct HomeGreeting: View {
    var body: some View {
        HStack(spacing: 14) {
            LoekAvatar(size: 58)
            VStack(alignment: .leading, spacing: 2) {
                Text("Hoi! Klaar om te oefenen?")
                    .font(.system(.title3, design: .rounded, weight: .bold))
                Text(Date.now.formatted(.dateTime.weekday(.wide).day().month(.wide).locale(Locale(identifier: "nl_NL"))))
                    .font(.subheadline)
                    .foregroundStyle(.secondary)
            }
        }
        .padding(.top, 4)
    }
}

private struct HomeGoalCard: View {
    let todayWords: Int
    let dailyGoal: Int
    let goalProgress: Double
    let streak: Int
    let totalXp: Int

    var body: some View {
        HStack(spacing: 18) {
            ZStack {
                ProgressRing(progress: goalProgress, lineWidth: 10)
                VStack(spacing: 0) {
                    Text("\(todayWords)")
                        .font(.system(.title2, design: .rounded, weight: .bold))
                        .contentTransition(.numericText())
                    Text("van \(dailyGoal)")
                        .font(.caption2)
                        .foregroundStyle(.secondary)
                }
            }
            .frame(width: 92, height: 92)
            .accessibilityElement(children: .ignore)
            .accessibilityLabel("Dagdoel: \(todayWords) van \(dailyGoal) woorden")

            VStack(alignment: .leading, spacing: 12) {
                Text(goalProgress >= 1 ? "Dagdoel gehaald! 🎉" : "Dagdoel")
                    .font(ListsStyle.headline)
                HStack(spacing: 18) {
                    stat(value: streak, label: streak == 1 ? "dag op rij" : "dagen op rij",
                         symbol: "flame.fill", color: streak > 0 ? .orange : .gray)
                    stat(value: totalXp, label: "XP", symbol: "bolt.fill", color: Theme.loekYellow)
                }
            }
            Spacer(minLength: 0)
        }
        .glassCard(tint: Theme.loekYellow.opacity(0.12))
        .animation(.smooth, value: todayWords)
    }

    private func stat(value: Int, label: String, symbol: String, color: Color) -> some View {
        HStack(spacing: 6) {
            Image(systemName: symbol)
                .foregroundStyle(color)
                .symbolEffect(.bounce, value: value)
            VStack(alignment: .leading, spacing: 0) {
                Text("\(value)")
                    .font(.system(.headline, design: .rounded))
                    .contentTransition(.numericText())
                Text(label)
                    .font(.caption)
                    .foregroundStyle(.secondary)
            }
        }
        .accessibilityElement(children: .combine)
    }
}

private struct HomeListTile: View {
    let list: WordList

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack {
                SubjectBadge(subject: list.subjectInfo, size: 34)
                Spacer()
                ListsStatusPill(status: list.status)
            }
            Text(list.title)
                .font(.system(.headline, design: .rounded))
                .lineLimit(2, reservesSpace: true)
                .multilineTextAlignment(.leading)
            Text(ListsStyle.wordCount(list.words.count))
                .font(.caption)
                .foregroundStyle(.secondary)
            ListsProgressBar(progress: list.progress, tint: list.subjectInfo.color)
        }
        .padding(16)
        .frame(width: 190, alignment: .leading)
        .glassEffect(.regular.tint(list.subjectInfo.color.opacity(0.1)).interactive(), in: .rect(cornerRadius: Theme.cardRadius))
        .accessibilityElement(children: .combine)
    }
}
