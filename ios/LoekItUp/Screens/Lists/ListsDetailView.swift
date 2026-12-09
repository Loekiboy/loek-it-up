import SwiftUI
import UIKit

/// Detailpagina van één lijst: voortgang, oefenmodi en alle woorden.
struct ListsDetailView: View {
    let listID: String

    @Environment(LoekStore.self) private var store
    @Environment(\.dismiss) private var dismiss
    @AppStorage(ListsLastMode.storageKey) private var lastModeRaw = "{}"
    /// Fouten van de laatste sessie per lijst (zodat de knop vanzelf bijwerkt).
    @AppStorage(PracticeMistakeSets.storageKey) private var mistakesRaw = Data()

    @State private var practice: ListsPracticeRequest?
    @State private var isSelecting = false
    @State private var selection: Set<String> = []
    @State private var showEditor = false
    @State private var confirmDelete = false
    @State private var showOfflineAlert = false
    @State private var shareError: String?
    @State private var isCreatingLink = false
    @State private var shareItem: ListsShareItem?
    @State private var copied = false
    /// Woorden sorteren op moeilijkheid (meest fout eerst).
    @State private var hardestFirst = false

    private let columns = [GridItem(.adaptive(minimum: 150), spacing: 12)]

    var body: some View {
        Group {
            if let list = store.list(withID: listID) {
                content(list)
            } else {
                ContentUnavailableView("Lijst niet gevonden", systemImage: "questionmark.folder",
                                       description: Text("Deze lijst is verwijderd."))
                    .loekBackground()
            }
        }
    }

    private func content(_ list: WordList) -> some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 22) {
                ListsDetailHeader(list: list)

                if !isSelecting {
                    if let retry = mistakeRetry(list) {
                        mistakesCard(list, set: retry.mistakeSet, words: retry.words)
                    }
                    modeGrid(list)
                }

                wordsSection(list)
            }
            .padding(.horizontal)
            .padding(.bottom, isSelecting ? 90 : 24)
            .readableWidth()
            .animation(.smooth, value: isSelecting)
        }
        .loekBackground()
        .navigationTitle(list.title)
        .navigationBarTitleDisplayMode(.inline)
        .safeAreaInset(edge: .bottom) {
            if isSelecting { selectionBar(list) }
        }
        .toolbar { toolbar(list) }
        .sheet(item: $practice) { request in
            PracticeSetupSheet(listID: request.listID, wordIDs: request.wordIDs, mode: request.mode,
                               presetSettings: request.settings)
        }
        .sheet(isPresented: $showEditor) {
            ListsEditorView(listID: list.id)
        }
        .sheet(item: $shareItem) { item in
            ListsShareSheet(item: item)
        }
        .confirmationDialog("Lijst verwijderen?", isPresented: $confirmDelete, titleVisibility: .visible) {
            Button("Verwijder \"\(list.title)\"", role: .destructive) {
                Feedback.heavy()
                store.delete(list)
                dismiss()
            }
            Button("Annuleer", role: .cancel) {}
        } message: {
            Text("Dit kan niet ongedaan worden gemaakt.")
        }
        .alert("Delen kan alleen met internet", isPresented: $showOfflineAlert) {
            Button("Oké", role: .cancel) {}
        } message: {
            Text("Maak verbinding met internet en probeer het opnieuw.")
        }
        .alert("Delen lukte niet", isPresented: Binding(get: { shareError != nil }, set: { if !$0 { shareError = nil } })) {
            Button("Oké", role: .cancel) {}
        } message: {
            Text(shareError ?? "")
        }
    }

    // MARK: Oefenmodi

    private func modeGrid(_ list: WordList) -> some View {
        VStack(alignment: .leading, spacing: 12) {
            Text("Oefenen")
                .font(ListsStyle.headline)
            GlassEffectContainer(spacing: 12) {
                LazyVGrid(columns: columns, spacing: 12) {
                    ForEach(StudyMode.allCases) { mode in
                        Button { start(list, mode: mode) } label: {
                            ListsModeTile(title: mode.title, subtitle: mode.subtitle, symbol: mode.symbol,
                                          tint: list.subjectInfo.color)
                        }
                        .buttonStyle(.plain)
                        .disabled(list.words.isEmpty)
                    }
                    if list.totalCorrect + list.totalWrong > 0 {
                        Button {
                            start(list, mode: .typing, wordIDs: list.hardestWords.map(\.id))
                        } label: {
                            ListsModeTile(title: String(localized: "Noodstop"), subtitle: String(localized: "Typ de 10 lastigste woorden"),
                                          symbol: "exclamationmark.octagon.fill", tint: .red)
                        }
                        .buttonStyle(.plain)
                    }
                }
            }
        }
    }

    private func start(_ list: WordList, mode: StudyMode, wordIDs: [String] = [], settings: StudySettings? = nil) {
        Feedback.medium()
        lastModeRaw = ListsLastMode.updating(lastModeRaw, listID: list.id, mode: mode)
        practice = ListsPracticeRequest(listID: list.id, wordIDs: wordIDs, mode: mode, settings: settings)
    }

    // MARK: Fouten opnieuw oefenen

    /// De fouten van de laatste sessie die nog in de lijst staan (nil = geen knop).
    private func mistakeRetry(_ list: WordList) -> (mistakeSet: PracticeMistakeSet, words: [Word])? {
        guard let set = PracticeMistakeSets.decode(mistakesRaw)[list.id] else { return nil }
        let words = set.words(in: list)
        return words.isEmpty ? nil : (set, words)
    }

    private func mistakesCard(_ list: WordList, set: PracticeMistakeSet, words: [Word]) -> some View {
        Button {
            start(list, mode: set.mode, wordIDs: words.map(\.id), settings: set.settings)
        } label: {
            HStack(spacing: 14) {
                Image(systemName: "arrow.counterclockwise")
                    .font(.title3.weight(.bold))
                    .foregroundStyle(.red)
                    .frame(width: 44, height: 44)
                    .glassEffect(.regular.tint(Color.red.opacity(0.2)), in: .circle)
                VStack(alignment: .leading, spacing: 3) {
                    Text(ListsStyle.retryMistakesTitle(words.count))
                        .font(.system(.headline, design: .rounded))
                        .foregroundStyle(.primary)
                        .multilineTextAlignment(.leading)
                    Text(mistakesSubtitle(set))
                        .font(.caption)
                        .foregroundStyle(.secondary)
                        .multilineTextAlignment(.leading)
                }
                Spacer(minLength: 0)
                Image(systemName: "play.fill")
                    .font(.subheadline)
                    .foregroundStyle(.red)
            }
            .glassCard(tint: Color.red.opacity(0.08), interactive: true)
        }
        .buttonStyle(.plain)
        .contextMenu {
            Button("Vergeet deze fouten", systemImage: "xmark.circle") {
                Feedback.tap()
                PracticeMistakeSets.clear(listID: list.id)
            }
        }
        .accessibilityElement(children: .combine)
        .transition(.move(edge: .top).combined(with: .opacity))
    }

    /// "Zelfde oefening als de vorige keer · Typen · Woord → vertaling".
    private func mistakesSubtitle(_ set: PracticeMistakeSet) -> String {
        var parts = [String(localized: "Zelfde oefening als de vorige keer"), set.mode.title]
        if set.mode != .connect { parts.append(set.settings.direction.title) }
        return parts.joined(separator: " · ")
    }

    // MARK: Woorden

    private func wordsSection(_ list: WordList) -> some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack {
                Text("Woorden")
                    .font(ListsStyle.headline)
                Text("\(list.words.count)")
                    .font(.subheadline.monospacedDigit())
                    .foregroundStyle(.secondary)
                Spacer()
                if list.words.contains(where: { $0.stats.total > 0 }) {
                    Menu {
                        Picker("Volgorde", selection: $hardestFirst) {
                            Label("Lijstvolgorde", systemImage: "list.number").tag(false)
                            Label("Moeilijkste eerst", systemImage: "flame").tag(true)
                        }
                    } label: {
                        Image(systemName: hardestFirst ? "flame.fill" : "arrow.up.arrow.down")
                            .font(.subheadline.weight(.semibold))
                            .foregroundStyle(hardestFirst ? AnyShapeStyle(Color.red) : AnyShapeStyle(.primary))
                            .contentTransition(.symbolEffect(.replace))
                    }
                    .buttonStyle(.glass)
                    .accessibilityLabel("Volgorde")
                }
                if !list.words.isEmpty {
                    Button(isSelecting ? "Klaar" : "Selecteer woorden") {
                        Feedback.tap()
                        withAnimation(.smooth) {
                            isSelecting.toggle()
                            selection = []
                        }
                    }
                    .buttonStyle(.glass)
                    .font(.subheadline.weight(.semibold))
                }
            }

            if list.words.isEmpty {
                VStack(spacing: 10) {
                    Text("Deze lijst heeft nog geen woorden.")
                        .foregroundStyle(.secondary)
                    Button("Woorden toevoegen", systemImage: "plus") { Feedback.tap(); showEditor = true }
                        .buttonStyle(.glassProminent)
                }
                .frame(maxWidth: .infinity)
                .glassCard()
            } else {
                if isSelecting {
                    HStack {
                        Button(selection.count == list.words.count ? "Niets selecteren" : "Alles selecteren") {
                            Feedback.select()
                            withAnimation(.smooth) {
                                selection = selection.count == list.words.count ? [] : Set(list.words.map(\.id))
                            }
                        }
                        Spacer()
                        Text("\(selection.count) geselecteerd")
                            .foregroundStyle(.secondary)
                            .contentTransition(.numericText())
                    }
                    .font(.subheadline)
                }
                LazyVStack(spacing: 0) {
                    ForEach(Array(displayedWords(list).enumerated()), id: \.element.id) { index, word in
                        if index > 0 { Divider().padding(.leading, isSelecting ? 52 : 28) }
                        wordRow(word, list: list)
                    }
                }
                .padding(.vertical, 6)
                .padding(.horizontal, 14)
                .glassEffect(.regular, in: .rect(cornerRadius: Theme.cardRadius))
                .animation(.smooth, value: hardestFirst)
            }
        }
        .onChange(of: hardestFirst) { Feedback.select() }
    }

    /// De woorden in de gekozen volgorde. Moeilijkste eerst: zelfde formule als "Noodstop",
    /// nooit geoefende woorden achteraan, verder de volgorde van de lijst.
    private func displayedWords(_ list: WordList) -> [Word] {
        guard hardestFirst else { return list.words }
        func score(_ word: Word) -> Int { word.stats.wrong * 2 - word.stats.correct }
        return list.words.enumerated().sorted { a, b in
            let practicedA = a.element.stats.total > 0, practicedB = b.element.stats.total > 0
            if practicedA != practicedB { return practicedA }
            let scoreA = score(a.element), scoreB = score(b.element)
            return scoreA != scoreB ? scoreA > scoreB : a.offset < b.offset
        }
        .map(\.element)
    }

    private func wordRow(_ word: Word, list: WordList) -> some View {
        let selected = selection.contains(word.id)
        return HStack(spacing: 12) {
            if isSelecting {
                Image(systemName: selected ? "checkmark.circle.fill" : "circle")
                    .font(.title3)
                    .foregroundStyle(selected ? AnyShapeStyle(.tint) : AnyShapeStyle(.secondary))
                    .contentTransition(.symbolEffect(.replace))
                    .transition(.move(edge: .leading).combined(with: .opacity))
            }
            Circle()
                .fill(ListsStyle.masteryColor(word.mastery))
                .frame(width: 10, height: 10)
                .accessibilityLabel(ListsStyle.masteryTitle(word.mastery))
            ViewThatFits(in: .horizontal) {
                HStack(alignment: .firstTextBaseline) {
                    Text(word.term).font(.body.weight(.semibold))
                        .frame(maxWidth: .infinity, alignment: .leading)
                    Text(word.definition).foregroundStyle(.secondary)
                        .frame(maxWidth: .infinity, alignment: .leading)
                }
                VStack(alignment: .leading, spacing: 2) {
                    Text(word.term).font(.body.weight(.semibold))
                    Text(word.definition).foregroundStyle(.secondary)
                }
                .frame(maxWidth: .infinity, alignment: .leading)
            }
            if word.stats.total > 0 {
                let difficult = ListsStyle.isDifficult(word)
                ListsWordStatsLabel(stats: word.stats)
                    .padding(.horizontal, difficult ? 7 : 0)
                    .padding(.vertical, difficult ? 3 : 0)
                    .background(difficult ? Color.red.opacity(0.12) : Color.clear, in: .capsule)
            }
            if !isSelecting {
                Button {
                    Feedback.impact(.soft, intensity: 0.6)
                    Feedback.speak(word.term, language: list.langFrom)
                } label: {
                    Image(systemName: "speaker.wave.2.fill")
                        .font(.subheadline)
                        .frame(width: 36, height: 36)
                }
                .buttonStyle(.plain)
                .foregroundStyle(.tint)
                .accessibilityLabel("Spreek \(word.term) uit")
            }
        }
        .padding(.vertical, 10)
        .contentShape(.rect)
        .onTapGesture {
            guard isSelecting else { return }
            Feedback.select()
            withAnimation(.snappy) {
                if selected { selection.remove(word.id) } else { selection.insert(word.id) }
            }
        }
        .contextMenu {
            Button("Spreek uit", systemImage: "speaker.wave.2") { Feedback.speak(word.term, language: list.langFrom) }
            Button("Spreek vertaling uit", systemImage: "speaker.wave.2") {
                Feedback.speak(word.definition, language: list.langTo)
            }
        }
        .accessibilityAddTraits(isSelecting && selected ? .isSelected : [])
    }

    private func selectionBar(_ list: WordList) -> some View {
        Menu {
            ForEach(StudyMode.allCases) { mode in
                Button(mode.title, systemImage: mode.symbol) {
                    let ids = list.words.map(\.id).filter { selection.contains($0) }
                    start(list, mode: mode, wordIDs: ids)
                }
            }
        } label: {
            Label(selection.isEmpty ? "Kies woorden om te oefenen" : "Oefen \(ListsStyle.wordCount(selection.count))",
                  systemImage: "play.fill")
                .font(.headline)
                .frame(maxWidth: .infinity)
        }
        .buttonStyle(.glassProminent)
        .controlSize(.large)
        .disabled(selection.isEmpty)
        .padding(.horizontal)
        .padding(.bottom, 8)
        .readableWidth()
        .transition(.move(edge: .bottom).combined(with: .opacity))
    }

    // MARK: Werkbalk

    @ToolbarContentBuilder
    private func toolbar(_ list: WordList) -> some ToolbarContent {
        ToolbarItem(placement: .topBarTrailing) {
            Menu {
                Button("Bewerken", systemImage: "pencil") { Feedback.tap(); showEditor = true }
                Button("Delen", systemImage: "square.and.arrow.up") { Feedback.tap(); share(list) }
                    .disabled(isCreatingLink)
                Button(copied ? "Gekopieerd!" : "Kopieer als tekst", systemImage: "doc.on.doc") { copyAsText(list) }
                Toggle(isOn: Binding(get: { list.isPublic }, set: { newValue in
                    Feedback.select()
                    var updated = list
                    updated.isPublic = newValue
                    store.save(updated)
                })) {
                    Label("Openbaar", systemImage: "globe")
                }
                Divider()
                Button("Verwijderen", systemImage: "trash", role: .destructive) { Feedback.warning(); confirmDelete = true }
            } label: {
                if isCreatingLink {
                    ProgressView()
                } else {
                    Label("Meer", systemImage: "ellipsis")
                }
            }
        }
    }

    private func share(_ list: WordList) {
        guard store.isOnline else {
            Feedback.warning()
            showOfflineAlert = true
            return
        }
        isCreatingLink = true
        Task {
            defer { isCreatingLink = false }
            do {
                let url = try await APIClient.shared.createShareLink(for: list)
                Feedback.success()
                shareItem = ListsShareItem(url: url, title: list.title)
            } catch {
                Feedback.error()
                if store.isOnline {
                    shareError = error.localizedDescription
                } else {
                    showOfflineAlert = true
                }
            }
        }
    }

    private func copyAsText(_ list: WordList) {
        UIPasteboard.general.string = list.words.map { "\($0.term)\t\($0.definition)" }.joined(separator: "\n")
        Feedback.correct()
        copied = true
        Task {
            try? await Task.sleep(for: .seconds(2))
            copied = false
        }
    }
}

// MARK: - Onderdelen

private struct ListsDetailHeader: View {
    let list: WordList

    private func count(_ mastery: Word.Mastery) -> Int { list.words.filter { $0.mastery == mastery }.count }

    var body: some View {
        VStack(alignment: .leading, spacing: 16) {
            HStack(alignment: .top, spacing: 16) {
                VStack(alignment: .leading, spacing: 8) {
                    HStack(spacing: 8) {
                        SubjectBadge(subject: list.subjectInfo, size: 32)
                        Text(list.subjectInfo.displayName)
                            .font(.subheadline.weight(.semibold))
                            .foregroundStyle(list.subjectInfo.color)
                        if list.isPublic {
                            Image(systemName: "globe")
                                .font(.caption)
                                .foregroundStyle(.secondary)
                                .accessibilityLabel("Openbaar")
                        }
                    }
                    Text(list.title)
                        .font(.system(.title2, design: .rounded, weight: .bold))
                    Text("\(ListsStyle.languages(list)) · \(ListsStyle.wordCount(list.words.count))")
                        .font(.subheadline)
                        .foregroundStyle(.secondary)
                }
                Spacer(minLength: 0)
                ZStack {
                    ProgressRing(progress: list.progress, lineWidth: 8, tint: list.subjectInfo.color)
                    Text("\(list.progressPct)%")
                        .font(.system(.subheadline, design: .rounded, weight: .bold))
                        .contentTransition(.numericText())
                }
                .frame(width: 72, height: 72)
                .accessibilityElement(children: .ignore)
                .accessibilityLabel("\(list.progressPct) procent geleerd")
            }
            HStack(spacing: 10) {
                countPill(count(.new), label: String(localized: "nieuw"), color: .gray)
                countPill(count(.learning), label: String(localized: "bezig"), color: .orange)
                countPill(count(.mastered), label: String(localized: "geleerd"), color: .green)
            }
        }
        .glassCard(tint: list.subjectInfo.color.opacity(0.08))
    }

    private func countPill(_ value: Int, label: String, color: Color) -> some View {
        VStack(spacing: 2) {
            Text("\(value)")
                .font(.system(.headline, design: .rounded))
                .contentTransition(.numericText())
            Text(label)
                .font(.caption)
                .foregroundStyle(.secondary)
        }
        .frame(maxWidth: .infinity)
        .padding(.vertical, 8)
        .background(color.opacity(0.14), in: .rect(cornerRadius: 14))
        .accessibilityElement(children: .combine)
    }
}

private struct ListsModeTile: View {
    let title: String
    let subtitle: String
    let symbol: String
    let tint: Color

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            Image(systemName: symbol)
                .font(.title2.weight(.semibold))
                .foregroundStyle(tint)
                .frame(height: 30)
            Text(title)
                .font(.system(.headline, design: .rounded))
                .foregroundStyle(.primary)
            Text(subtitle)
                .font(.caption)
                .foregroundStyle(.secondary)
                .multilineTextAlignment(.leading)
                .lineLimit(3, reservesSpace: true)
        }
        .padding(16)
        .frame(maxWidth: .infinity, alignment: .leading)
        .glassEffect(.regular.tint(tint.opacity(0.12)).interactive(), in: .rect(cornerRadius: Theme.cardRadius))
        .contentShape(.rect(cornerRadius: Theme.cardRadius))
        .contentShape(.hoverEffect, .rect(cornerRadius: Theme.cardRadius))
        .hoverEffect(.highlight)
        .accessibilityElement(children: .combine)
        .accessibilityAddTraits(.isButton)
    }
}

struct ListsShareItem: Identifiable {
    var id: String { url.absoluteString }
    let url: URL
    let title: String
}

private struct ListsShareSheet: View {
    let item: ListsShareItem
    @Environment(\.dismiss) private var dismiss
    @State private var copied = false

    var body: some View {
        NavigationStack {
            VStack(spacing: 18) {
                LoekAvatar(size: 64)
                Text("Deel \"\(item.title)\"")
                    .font(.system(.title3, design: .rounded, weight: .bold))
                    .multilineTextAlignment(.center)
                Text(item.url.absoluteString)
                    .font(.footnote.monospaced())
                    .foregroundStyle(.secondary)
                    .textSelection(.enabled)
                    .multilineTextAlignment(.center)
                    .glassCard(cornerRadius: Theme.smallRadius)
                GlassEffectContainer(spacing: 10) {
                    VStack(spacing: 10) {
                        ShareLink(item: item.url, subject: Text(item.title),
                                  message: Text("Oefen mijn woordenlijst \"\(item.title)\" in Loek it Up!")) {
                            Label("Delen", systemImage: "square.and.arrow.up").frame(maxWidth: .infinity)
                        }
                        .buttonStyle(.glassProminent)
                        .simultaneousGesture(TapGesture().onEnded { Feedback.medium() })
                        Button {
                            UIPasteboard.general.url = item.url
                            Feedback.correct()
                            withAnimation { copied = true }
                        } label: {
                            Label(copied ? "Gekopieerd!" : "Kopieer link",
                                  systemImage: copied ? "checkmark" : "link").frame(maxWidth: .infinity)
                        }
                        .buttonStyle(.glass)
                    }
                    .controlSize(.large)
                }
            }
            .padding()
            .frame(maxHeight: .infinity, alignment: .top)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button(role: .close) { Feedback.tap(); dismiss() }
                }
            }
        }
        .presentationDetents([.medium, .large])
        .presentationSizing(.form)
    }
}
