import SwiftUI

/// Zoek-tab: zoekt in je eigen lijsten en woorden, en online in openbare lijsten.
struct SearchView: View {
    @Environment(LoekStore.self) private var store

    @Environment(AppRouter.self) private var router
    private var query: String { router.searchText }
    @State private var path: [ListsRoute] = []
    @FocusState private var searchFocused: Bool
    @State private var publicResults: [WordList] = []
    @State private var isSearchingPublic = false
    @State private var publicError: String?
    /// Openbare lijst-id → id van de opgeslagen kopie.
    @State private var savedCopies: [String: String] = [:]

    private struct WordHit: Identifiable {
        var id: String { list.id + "/" + word.id }
        let word: Word
        let list: WordList
    }

    private var trimmedQuery: String { query.trimmingCharacters(in: .whitespacesAndNewlines) }

    private func matches(_ text: String) -> Bool {
        text.range(of: trimmedQuery, options: [.caseInsensitive, .diacriticInsensitive]) != nil
    }

    private var listHits: [WordList] {
        guard !trimmedQuery.isEmpty else { return [] }
        return store.lists.filter { matches($0.title) || matches($0.subjectInfo.name) || matches($0.subjectInfo.displayName) }
    }

    private var wordHits: [WordHit] {
        guard !trimmedQuery.isEmpty else { return [] }
        var hits: [WordHit] = []
        for list in store.lists {
            for word in list.words where matches(word.term) || matches(word.definition) {
                hits.append(WordHit(word: word, list: list))
                if hits.count >= 100 { return hits }
            }
        }
        return hits
    }

    var body: some View {
        NavigationStack(path: $path) {
            List {
                if trimmedQuery.isEmpty {
                    emptyPrompt
                } else {
                    ownResults
                    publicSection
                }
            }
            .listStyle(.insetGrouped)
            .scrollContentBackground(.hidden)
            .readableListMargins()
            .loekBackground()
            .overlay {
                if !trimmedQuery.isEmpty && listHits.isEmpty && wordHits.isEmpty
                    && publicResults.isEmpty && !isSearchingPublic && !store.isOnline {
                    ContentUnavailableView.search(text: trimmedQuery)
                }
            }
            .navigationTitle("Zoeken")
            .navigationBarTitleDisplayMode(.inline)
            // Eigen zoekbalk die altijd zichtbaar bovenaan staat.
            .safeAreaInset(edge: .top, spacing: 0) { searchBar }
            .onAppear {
                Task { @MainActor in
                    try? await Task.sleep(for: .milliseconds(250))
                    searchFocused = true
                }
            }
            .navigationDestination(for: ListsRoute.self) { route in
                ListsDetailView(listID: route.listID)
            }
            .task(id: trimmedQuery) { await searchPublic() }
        }
    }

    // MARK: Zoekbalk

    private var searchBar: some View {
        @Bindable var router = router
        return HStack(spacing: 10) {
            Image(systemName: "magnifyingglass")
                .font(.headline)
                .foregroundStyle(.secondary)
            TextField("Lijsten en woorden", text: $router.searchText)
                .font(.system(.body, design: .rounded))
                .autocorrectionDisabled()
                .textInputAutocapitalization(.never)
                .submitLabel(.search)
                .focused($searchFocused)
            if !query.isEmpty {
                Button {
                    Feedback.tap()
                    router.searchText = ""
                } label: {
                    Image(systemName: "xmark.circle.fill")
                        .foregroundStyle(.secondary)
                }
                .buttonStyle(.plain)
                .accessibilityLabel("Wissen")
            }
        }
        .padding(.horizontal, 16)
        .padding(.vertical, 13)
        .glassEffect(.regular.interactive(), in: .capsule)
        .padding(.horizontal)
        .padding(.vertical, 8)
        .readableWidth()
    }

    // MARK: Eigen resultaten

    private var emptyPrompt: some View {
        Section {
            VStack(spacing: 12) {
                LoekAvatar(size: 64)
                Text("Wat zoek je?")
                    .font(ListsStyle.headline)
                Text("Zoek in je eigen lijsten en woorden. Met internet vind je ook openbare lijsten van anderen.")
                    .font(.subheadline)
                    .foregroundStyle(.secondary)
                    .multilineTextAlignment(.center)
            }
            .frame(maxWidth: .infinity)
            .padding(.vertical, 24)
            .listRowBackground(Color.clear)
        }
    }

    @ViewBuilder
    private var ownResults: some View {
        if !listHits.isEmpty {
            Section("Lijsten") {
                ForEach(listHits) { list in
                    Button { Feedback.tap(); path.append(ListsRoute(listID: list.id)) } label: {
                        HStack(spacing: 12) {
                            SubjectBadge(subject: list.subjectInfo, size: 36)
                            VStack(alignment: .leading, spacing: 2) {
                                Text(list.title).foregroundStyle(.primary)
                                Text("\(ListsStyle.languages(list)) · \(ListsStyle.wordCount(list.words.count))")
                                    .font(.caption)
                                    .foregroundStyle(.secondary)
                            }
                            Spacer()
                            Image(systemName: "chevron.right")
                                .font(.caption.weight(.semibold))
                                .foregroundStyle(.tertiary)
                        }
                        .contentShape(.rect)
                    }
                    .buttonStyle(.plain)
                }
            }
            .listRowBackground(Rectangle().fill(.regularMaterial))
        }
        if !wordHits.isEmpty {
            Section("Woorden") {
                ForEach(wordHits) { hit in
                    Button { Feedback.tap(); path.append(ListsRoute(listID: hit.list.id)) } label: {
                        HStack(spacing: 12) {
                            Circle()
                                .fill(ListsStyle.masteryColor(hit.word.mastery))
                                .frame(width: 10, height: 10)
                            VStack(alignment: .leading, spacing: 2) {
                                Text("\(hit.word.term) — \(hit.word.definition)")
                                    .foregroundStyle(.primary)
                                Label(hit.list.title, systemImage: "books.vertical")
                                    .font(.caption)
                                    .foregroundStyle(.secondary)
                            }
                            Spacer()
                        }
                        .contentShape(.rect)
                    }
                    .buttonStyle(.plain)
                }
            }
            .listRowBackground(Rectangle().fill(.regularMaterial))
        }
        if listHits.isEmpty && wordHits.isEmpty {
            Section {
                Text("Niets gevonden in je eigen lijsten.")
                    .foregroundStyle(.secondary)
            }
            .listRowBackground(Rectangle().fill(.regularMaterial))
        }
    }

    // MARK: Openbare lijsten

    @ViewBuilder
    private var publicSection: some View {
        Section {
            if !store.isOnline {
                Label("Openbare lijsten zoeken kan alleen met internet.", systemImage: "wifi.slash")
                    .font(.footnote)
                    .foregroundStyle(.secondary)
            } else if isSearchingPublic && publicResults.isEmpty {
                HStack {
                    ProgressView()
                    Text("Zoeken…").foregroundStyle(.secondary)
                }
            } else if let publicError {
                Label(publicError, systemImage: "exclamationmark.triangle")
                    .font(.footnote)
                    .foregroundStyle(.secondary)
            } else if publicResults.isEmpty {
                Text("Geen openbare lijsten gevonden.")
                    .foregroundStyle(.secondary)
            } else {
                ForEach(publicResults) { list in
                    publicRow(list)
                }
            }
        } header: {
            HStack {
                Text("Openbare lijsten")
                if isSearchingPublic && !publicResults.isEmpty {
                    ProgressView().controlSize(.mini)
                }
            }
        }
        .listRowBackground(Rectangle().fill(.regularMaterial))
    }

    private func publicRow(_ list: WordList) -> some View {
        HStack(spacing: 12) {
            SubjectBadge(subject: list.subjectInfo, size: 36)
            VStack(alignment: .leading, spacing: 2) {
                Text(list.title)
                Text("\(ListsStyle.languages(list)) · \(ListsStyle.wordCount(list.words.count))")
                    .font(.caption)
                    .foregroundStyle(.secondary)
            }
            Spacer()
            if let copyID = savedCopies[list.id] {
                Button("Open") { Feedback.tap(); path.append(ListsRoute(listID: copyID)) }
                    .buttonStyle(.glass)
            } else {
                Button("Opslaan") {
                    let copy = store.importCopy(of: list)
                    Feedback.correct()
                    withAnimation(.smooth) { savedCopies[list.id] = copy.id }
                }
                .buttonStyle(.glassProminent)
            }
        }
        .controlSize(.small)
    }

    private func searchPublic() async {
        let text = trimmedQuery
        publicError = nil
        guard !text.isEmpty, store.isOnline else {
            publicResults = []
            isSearchingPublic = false
            return
        }
        try? await Task.sleep(for: .milliseconds(400))
        guard !Task.isCancelled else { return }
        isSearchingPublic = true
        do {
            let results = try await APIClient.shared.searchPublic(text)
            guard !Task.isCancelled else { return }
            withAnimation(.smooth) { publicResults = results }
        } catch {
            guard !Task.isCancelled else { return }
            publicResults = []
            publicError = String(localized: "Zoeken in openbare lijsten lukte niet.")
        }
        isSearchingPublic = false
    }
}
