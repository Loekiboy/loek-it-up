import SwiftUI

/// Tabblad "Ontdek": grammatica-oefeningen (offline) en openbare lijsten van anderen.
struct DiscoverView: View {
    @Environment(LoekStore.self) private var store
    @Environment(AppRouter.self) private var router

    @State private var query = ""
    @State private var results: [WordList] = []
    @State private var isSearching = false
    @State private var searchError: String?
    @State private var hasSearched = false

    @State private var previewList: WordList?
    @State private var isOpeningShare = false
    @State private var showShareError = false
    @State private var showLinkPrompt = false
    @State private var linkText = ""

    private let suggestions = ["Engels", "Frans", "Duits", "Latijn", "Spaans", "Grieks"]

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 28) {
                    sectionHeader("Grammatica-oefeningen", subtitle: "Werken ook zonder internet", symbol: "text.book.closed.fill")
                    DiscoverExerciseSection()
                        .padding(.horizontal, -20)

                    sectionHeader("Openbare lijsten", subtitle: "Lijsten van andere leerlingen", symbol: "globe.europe.africa.fill")
                    publicListsSection
                }
                .padding(.horizontal, 20)
                .padding(.bottom, 32)
            }
            .loekBackground()
            .navigationTitle("Ontdek")
            .navigationDestination(for: DiscoverExercise.self) { exercise in
                ExerciseWebView(title: exercise.title, path: exercise.path)
            }
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    Button("Deellink openen", systemImage: "link") {
                        linkText = ""
                        showLinkPrompt = true
                    }
                }
            }
            .overlay {
                if isOpeningShare {
                    ProgressView("Gedeelde lijst ophalen…")
                        .padding(24)
                        .glassEffect(.regular, in: .rect(cornerRadius: 26))
                        .transition(.scale.combined(with: .opacity))
                }
            }
            .animation(.smooth, value: isOpeningShare)
            .sheet(item: $previewList) { list in
                DiscoverListPreview(list: list) {
                    store.importCopy(of: list)
                    Feedback.complete()
                    previewList = nil
                    router.selectedTab = .lists
                }
            }
            .alert("Deellink openen", isPresented: $showLinkPrompt) {
                TextField("https://…?share=…", text: $linkText)
                    .textInputAutocapitalization(.never)
                    .autocorrectionDisabled()
                    .keyboardType(.URL)
                Button("Annuleren", role: .cancel) {}
                Button("Openen") {
                    if let id = Self.shareID(from: linkText) {
                        Task { await openShare(id: id) }
                    } else {
                        showShareError = true
                    }
                }
            } message: {
                Text("Plak een link met ?share= erin die je van iemand hebt gekregen.")
            }
            .alert("Deellink openen mislukt", isPresented: $showShareError) {
                Button("OK", role: .cancel) {}
            } message: {
                Text("Deze deellink is ongeldig of verlopen.")
            }
            .task { await handlePendingShare() }
            .onChange(of: router.pendingShareID) { _, _ in
                Task { await handlePendingShare() }
            }
            .task(id: query) { await search() }
        }
    }

    // MARK: Onderdelen

    private func sectionHeader(_ title: String, subtitle: String, symbol: String) -> some View {
        HStack(spacing: 12) {
            Image(systemName: symbol)
                .font(.title3.weight(.semibold))
                .foregroundStyle(Theme.loekYellow)
                .frame(width: 40, height: 40)
                .glassEffect(.regular.tint(Theme.loekYellow.opacity(0.2)), in: .circle)
            VStack(alignment: .leading, spacing: 2) {
                Text(title)
                    .font(.system(.title2, design: .rounded).weight(.bold))
                Text(subtitle)
                    .font(.subheadline)
                    .foregroundStyle(.secondary)
            }
        }
        .accessibilityElement(children: .combine)
        .accessibilityAddTraits(.isHeader)
    }

    @ViewBuilder
    private var publicListsSection: some View {
        if !store.isOnline {
            VStack(spacing: 10) {
                Image(systemName: "wifi.slash")
                    .font(.largeTitle)
                    .foregroundStyle(.secondary)
                Text("Je bent offline")
                    .font(.system(.headline, design: .rounded))
                Text("Openbare lijsten zoeken kan alleen met internet. De grammatica-oefeningen hierboven werken wel gewoon.")
                    .font(.subheadline)
                    .foregroundStyle(.secondary)
                    .multilineTextAlignment(.center)
            }
            .frame(maxWidth: .infinity)
            .glassCard()
        } else {
            VStack(alignment: .leading, spacing: 14) {
                searchField
                if query.trimmingCharacters(in: .whitespaces).isEmpty {
                    suggestionChips
                }
                resultsView
            }
        }
    }

    private var searchField: some View {
        HStack(spacing: 10) {
            Image(systemName: "magnifyingglass")
                .foregroundStyle(.secondary)
            TextField("Zoek op titel of woord", text: $query)
                .textInputAutocapitalization(.never)
                .autocorrectionDisabled()
                .submitLabel(.search)
            if isSearching {
                ProgressView().controlSize(.small)
            } else if !query.isEmpty {
                Button("Wissen", systemImage: "xmark.circle.fill") { query = "" }
                    .labelStyle(.iconOnly)
                    .foregroundStyle(.secondary)
                    .buttonStyle(.plain)
            }
        }
        .padding(.horizontal, 16)
        .padding(.vertical, 12)
        .glassEffect(.regular.interactive(), in: .capsule)
    }

    private var suggestionChips: some View {
        ScrollView(.horizontal) {
            GlassEffectContainer(spacing: 8) {
                HStack(spacing: 8) {
                    ForEach(suggestions, id: \.self) { suggestion in
                        Button(suggestion) {
                            Feedback.select()
                            query = suggestion
                        }
                        .buttonStyle(.glass)
                        .tint(Subject.forLanguage(suggestion)?.color)
                    }
                }
                .padding(.vertical, 2)
            }
        }
        .scrollIndicators(.hidden)
    }

    @ViewBuilder
    private var resultsView: some View {
        if let searchError {
            Label(searchError, systemImage: "exclamationmark.triangle.fill")
                .font(.subheadline)
                .foregroundStyle(.red)
                .glassCard()
        } else if hasSearched && results.isEmpty && !isSearching {
            VStack(spacing: 6) {
                Image(systemName: "magnifyingglass")
                    .font(.title)
                    .foregroundStyle(.secondary)
                Text("Niets gevonden")
                    .font(.system(.headline, design: .rounded))
                Text("Probeer een ander woord of een taal.")
                    .font(.subheadline)
                    .foregroundStyle(.secondary)
            }
            .frame(maxWidth: .infinity)
            .glassCard()
        } else {
            GlassEffectContainer(spacing: 12) {
                LazyVStack(spacing: 12) {
                    ForEach(results) { list in
                        Button {
                            Feedback.tap()
                            previewList = list
                        } label: {
                            DiscoverListRow(list: list)
                        }
                        .buttonStyle(.plain)
                        .transition(.opacity.combined(with: .move(edge: .bottom)))
                    }
                }
            }
            .animation(.smooth, value: results.map(\.id))
        }
    }

    // MARK: Zoeken

    private func search() async {
        let text = query.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !text.isEmpty else {
            results = []
            hasSearched = false
            searchError = nil
            return
        }
        try? await Task.sleep(for: .milliseconds(350))
        guard !Task.isCancelled, store.isOnline else { return }
        isSearching = true
        defer { isSearching = false }
        do {
            let found = try await APIClient.shared.searchPublic(text)
            guard !Task.isCancelled else { return }
            results = found
            searchError = nil
            hasSearched = true
        } catch {
            guard !Task.isCancelled else { return }
            if (error as? URLError)?.code == .cancelled { return }
            searchError = "Zoeken lukte niet: \(error.localizedDescription)"
        }
    }

    // MARK: Gedeelde lijsten

    private func handlePendingShare() async {
        guard let id = router.pendingShareID else { return }
        router.pendingShareID = nil
        await openShare(id: id)
    }

    private func openShare(id: String) async {
        isOpeningShare = true
        defer { isOpeningShare = false }
        do {
            let shared = try await APIClient.shared.fetchShared(id: id)
            let subject = Subject.forLanguage(shared.langTo) ?? Subject.forLanguage(shared.langFrom)
            let list = WordList(title: shared.title, langFrom: shared.langFrom, langTo: shared.langTo,
                                subject: subject?.id ?? "other", isPublic: false,
                                words: shared.words.map { Word(term: $0.term, definition: $0.definition) })
            previewList = list
        } catch {
            showShareError = true
        }
    }

    /// Haalt het id uit een deellink (`…?share=<id>` of `loekitup://share/<id>`), of accepteert een kaal id.
    static func shareID(from text: String) -> String? {
        let trimmed = text.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty else { return nil }
        if let components = URLComponents(string: trimmed) {
            if let id = components.queryItems?.first(where: { $0.name == "share" })?.value, !id.isEmpty {
                return id
            }
            if components.scheme == "loekitup", components.host == "share" {
                let id = components.path.trimmingCharacters(in: CharacterSet(charactersIn: "/"))
                return id.isEmpty ? nil : id
            }
        }
        let allowed = CharacterSet.alphanumerics.union(CharacterSet(charactersIn: "-_"))
        if trimmed.unicodeScalars.allSatisfy({ allowed.contains($0) }) { return trimmed }
        return nil
    }
}

/// Eén resultaat in de lijst met openbare lijsten.
private struct DiscoverListRow: View {
    let list: WordList

    var body: some View {
        HStack(spacing: 14) {
            SubjectBadge(subject: list.subjectInfo, size: 44)
            VStack(alignment: .leading, spacing: 3) {
                Text(list.title)
                    .font(.system(.headline, design: .rounded))
                    .foregroundStyle(.primary)
                    .lineLimit(2)
                Text("\(list.langFrom) → \(list.langTo) · \(list.words.count) woorden")
                    .font(.subheadline)
                    .foregroundStyle(.secondary)
            }
            Spacer(minLength: 0)
            Image(systemName: "chevron.right")
                .font(.footnote.weight(.semibold))
                .foregroundStyle(.tertiary)
        }
        .padding(16)
        .frame(maxWidth: .infinity, alignment: .leading)
        .glassEffect(.regular.tint(list.subjectInfo.color.opacity(0.1)).interactive(), in: .rect(cornerRadius: 26))
        .contentShape(.rect(cornerRadius: 26))
        .accessibilityElement(children: .combine)
        .accessibilityHint("Bekijk de woorden")
    }
}
