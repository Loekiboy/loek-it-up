import SwiftUI

/// Tab "Vandaag": dagdoel, reeks, verder oefenen en herhalen.
struct HomeView: View {
    @Environment(LoekStore.self) private var store
    @Environment(ProgressStore.self) private var progress
    @Environment(AppRouter.self) private var router
    @AppStorage(ListsLastMode.storageKey) private var lastModeRaw = "{}"
    /// Fouten van de laatste sessie per lijst (zodat de knop vanzelf bijwerkt).
    @AppStorage(PracticeMistakeSets.storageKey) private var mistakesRaw = Data()

    @State private var path: [ListsRoute] = []
    @State private var practice: ListsPracticeRequest?
    @State private var showEditor = false
    @State private var subjectFilter: String?

    private var recentLists: [WordList] {
        store.lists.sorted { ($0.lastStudied ?? $0.updatedAt) > ($1.lastStudied ?? $1.updatedAt) }
    }

    /// Zoals op de site: zonder filter de 10 laatst geoefende lijsten, met filter alle lijsten van dat vak.
    private var recentlyPracticed: [WordList] {
        if let subjectFilter { return recentLists.filter { $0.subject == subjectFilter } }
        return Array(recentLists.prefix(10))
    }

    private var subjectsInUse: [Subject] {
        Subject.all.filter { subject in store.lists.contains { $0.subject == subject.id } }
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
                    HomeGoalCard(todayWords: progress.todayWords, dailyGoal: progress.data.dailyGoal,
                                 goalProgress: progress.todayProgress, streak: progress.currentStreak,
                                 totalXp: progress.data.totalXp)

                    if store.lists.isEmpty {
                        emptyState
                    } else {
                        if let list = lastStudiedList { continueCard(list) }
                        if !dueByList.isEmpty { reviewCard }
                        recentlyPracticedSection
                    }
                }
                .padding(.horizontal)
                .padding(.bottom, 24)
                .readableWidth()
                .animation(.smooth, value: store.lists.count)
            }
            .loekBackground()
            .navigationTitle("Vandaag")
            .navigationBarTitleDisplayMode(.large)
            .navigationDestination(for: ListsRoute.self) { route in
                ListsDetailView(listID: route.listID)
            }
            .sheet(item: $practice) { request in
                PracticeSetupSheet(listID: request.listID, wordIDs: request.wordIDs, mode: request.mode,
                                   resume: request.resume, presetSettings: request.settings)
            }
            .sheet(isPresented: $showEditor) {
                ListsEditorView(listID: nil)
            }
        }
    }

    // MARK: Verder waar je was

    private func continueCard(_ list: WordList) -> some View {
        let saved = PracticeSavedSessions.session(for: list.id)
        let mode = saved?.mode ?? ListsLastMode.decode(lastModeRaw)[list.id] ?? .steps
        let mistakeSet = PracticeMistakeSets.decode(mistakesRaw)[list.id]
        let mistakeWords = mistakeSet?.words(in: list) ?? []
        return VStack(alignment: .leading, spacing: 14) {
            Label("Verder waar je was", systemImage: "arrow.uturn.forward.circle.fill")
                .font(.subheadline.weight(.semibold))
                .foregroundStyle(.secondary)
            Button {
                Feedback.tap()
                path.append(ListsRoute(listID: list.id))
            } label: {
                HStack(spacing: 14) {
                    SubjectBadge(subject: list.subjectInfo, size: 48)
                    VStack(alignment: .leading, spacing: 4) {
                        Text(list.title)
                            .font(ListsStyle.headline)
                            .foregroundStyle(.primary)
                            .multilineTextAlignment(.leading)
                        Text(saved.map { "\($0.remainingWordIDs.count) van \($0.totalCount) woorden nog te gaan" }
                             ?? "\(ListsStyle.languages(list)) · \(list.progressPct)% geleerd")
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
                Feedback.medium()
                practice = ListsPracticeRequest(listID: list.id, mode: mode, resume: saved != nil)
            } label: {
                Label(saved != nil ? "Ga verder · \(mode.title)" : "Oefen opnieuw · \(mode.title)", systemImage: "play.fill")
                    .font(.headline)
                    .frame(maxWidth: .infinity)
            }
            .buttonStyle(.glassProminent)
            .controlSize(.large)

            if let mistakeSet, !mistakeWords.isEmpty {
                Button {
                    Feedback.medium()
                    practice = ListsPracticeRequest(listID: list.id, wordIDs: mistakeWords.map(\.id),
                                                    mode: mistakeSet.mode, settings: mistakeSet.settings)
                } label: {
                    Label(ListsStyle.retryMistakesTitle(mistakeWords.count), systemImage: "arrow.counterclockwise")
                        .font(.headline)
                        .frame(maxWidth: .infinity)
                }
                .buttonStyle(.glass)
                .tint(.red)
                .controlSize(.large)
            }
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

    // MARK: Laatst geoefend (zoals op de site)

    private var recentlyPracticedSection: some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack {
                Text("Laatst geoefend")
                    .font(ListsStyle.headline)
                Spacer()
                Button {
                    Feedback.tap()
                    showEditor = true
                } label: {
                    Image(systemName: "plus")
                        .font(.headline)
                }
                .buttonStyle(.glass)
                .accessibilityLabel("Nieuwe lijst")
            }

            if subjectsInUse.count > 1 {
                ScrollView(.horizontal, showsIndicators: false) {
                    GlassEffectContainer(spacing: 8) {
                        HStack(spacing: 8) {
                            filterChip(title: String(localized: "Alles"), symbol: "square.grid.2x2.fill", color: Theme.loekYellow,
                                       isOn: subjectFilter == nil) { subjectFilter = nil }
                            ForEach(subjectsInUse) { subject in
                                filterChip(title: subject.displayName, symbol: subject.symbol, color: subject.color,
                                           isOn: subjectFilter == subject.id) {
                                    subjectFilter = subjectFilter == subject.id ? nil : subject.id
                                }
                            }
                        }
                        .padding(.vertical, 2)
                    }
                }
                .scrollClipDisabled()
            }

            // iPhone: één kolom (zoals altijd). iPad: twee kolommen naast elkaar.
            LazyVGrid(columns: [GridItem(.adaptive(minimum: 320), spacing: 12, alignment: .top)], spacing: 12) {
                ForEach(recentlyPracticed) { list in
                    Button { Feedback.tap(); path.append(ListsRoute(listID: list.id)) } label: {
                        ListsRowCard(list: list)
                    }
                    .buttonStyle(.plain)
                }
            }
            .animation(.smooth, value: subjectFilter)

            if subjectFilter == nil && store.lists.count > 10 {
                Button("Alle \(store.lists.count) lijsten bekijken") { Feedback.tap(); router.selectedTab = .lists }
                    .font(.subheadline.weight(.semibold))
                    .frame(maxWidth: .infinity)
                    .padding(.top, 4)
            }
        }
    }

    private func filterChip(title: String, symbol: String, color: Color, isOn: Bool, action: @escaping () -> Void) -> some View {
        Button {
            Feedback.select()
            withAnimation(.smooth) { action() }
        } label: {
            Label(title, systemImage: symbol)
                .font(.subheadline.weight(.semibold))
                .foregroundStyle(isOn ? .primary : .secondary)
                .padding(.horizontal, 14)
                .padding(.vertical, 8)
        }
        .buttonStyle(.plain)
        .glassEffect(.regular.tint(isOn ? color.opacity(0.35) : nil).interactive(), in: .capsule)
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
                    Button { Feedback.medium(); showEditor = true } label: {
                        Label("Nieuwe lijst", systemImage: "plus").frame(maxWidth: .infinity)
                    }
                    .buttonStyle(.glassProminent)
                    Button { Feedback.tap(); router.selectedTab = .search } label: {
                        Label("Zoek openbare lijsten", systemImage: "magnifyingglass").frame(maxWidth: .infinity)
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
                    stat(value: streak, label: streak == 1 ? String(localized: "dag op rij") : String(localized: "dagen op rij"),
                         symbol: "flame.fill", color: streak > 0 ? .orange : .gray)
                    stat(value: totalXp, label: "XP", symbol: "bolt.fill", color: Theme.loekYellow)
                }
            }
            Spacer(minLength: 0)
        }
        .glassCard(tint: Theme.loekYellow.opacity(0.12))
        .animation(.smooth, value: todayWords)
        .onChange(of: goalProgress >= 1) { wasReached, isReached in
            if !wasReached && isReached { Feedback.celebrate() }
        }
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
