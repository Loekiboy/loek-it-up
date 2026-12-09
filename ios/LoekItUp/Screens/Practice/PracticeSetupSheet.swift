import SwiftUI

/// Contract: instellingen kiezen en dan de modus starten. Wordt als `.sheet` getoond.
struct PracticeSetupSheet: View {
    let listID: String
    /// Leeg = alle woorden van de lijst.
    var wordIDs: [String] = []
    var mode: StudyMode
    /// true = verder gaan met de bewaarde sessie van deze lijst (zonder instellingenscherm).
    var resume: Bool = false
    /// Meteen starten met deze instellingen, zonder instellingenscherm ("Oefen je fouten opnieuw").
    var presetSettings: StudySettings? = nil

    @Environment(LoekStore.self) private var store
    @Environment(ProgressStore.self) private var progress
    @Environment(\.dismiss) private var dismiss
    @Environment(\.loekAccent) private var accent

    /// Laatst gebruikte instellingen (JSON), gedeeld tussen alle lijsten.
    @AppStorage("practice.lastSettings") private var savedSettings = ""

    @State private var settings = StudySettings()
    @State private var loaded = false
    @State private var showSession = false
    @State private var closeAfterSession = false
    @State private var startTaps = 0
    /// De bewaarde sessie waarmee we verder gaan (alleen bij `resume`).
    @State private var resumeSession: PracticeSavedSession?
    @State private var resumeChecked = false
    /// Pas na het inladen van de bewaarde instellingen trillen bij wijzigingen.
    @State private var settingsHapticsReady = false

    private var list: WordList? { store.list(withID: listID) }
    private var words: [Word] { list.map { PracticeHelpers.words(in: $0, ids: wordIDs) } ?? [] }

    private var hasStage: Bool {
        settings.stageFlash || settings.stageCopy || settings.stageChoice || settings.stageTyping
    }
    private var resumeWords: [Word] { resumeSession.map(words(for:)) ?? [] }

    private func words(for saved: PracticeSavedSession) -> [Word] {
        guard let list else { return [] }
        let byID = Dictionary(list.words.map { ($0.id, $0) }, uniquingKeysWith: { first, _ in first })
        return saved.remainingWordIDs.compactMap { byID[$0] }
    }

    private var canStart: Bool { !words.isEmpty && (mode != .steps || hasStage) }

    /// Direct starten met vaste instellingen (alleen als er iets te oefenen is).
    private var startsDirectly: Bool { !resume && presetSettings != nil && !words.isEmpty }

    var body: some View {
        Group {
            if resume && (!resumeChecked || resumeSession != nil) {
                resumePlaceholder
            } else if startsDirectly {
                directPlaceholder
            } else {
                settingsForm
            }
        }
        // iPad: compact formuliervel in het midden in plaats van een half lege pagina.
        .presentationSizing(.form)
        .onAppear(perform: loadSettings)
        .onAppear(perform: prepareResume)
        .task(id: resumeSession?.savedAt) {
            guard resumeSession != nil, !showSession else { return }
            // Even wachten tot het vel er staat, anders wordt het volledige scherm niet getoond.
            try? await Task.sleep(for: .milliseconds(450))
            if !Task.isCancelled { showSession = true }
        }
        .task {
            guard startsDirectly, !showSession else { return }
            // Nieuwe sessie: een eerder gestopte sessie van deze lijst vervalt (zoals bij Start).
            PracticeSavedSessions.clear(listID: listID)
            try? await Task.sleep(for: .milliseconds(450))
            if !Task.isCancelled { showSession = true }
        }
        .onChange(of: settings) { _, newValue in
            saveSettings(newValue)
            if settingsHapticsReady { Feedback.select() }
        }
        .fullScreenCover(isPresented: $showSession, onDismiss: {
            if closeAfterSession { dismiss() }
        }) {
            Group {
                if let resumeSession {
                    PracticeSessionView(listID: listID, words: resumeWords, mode: resumeSession.mode,
                                        settings: resumeSession.settings, resumeFrom: resumeSession) {
                        closeAfterSession = true
                        showSession = false
                    }
                } else {
                    PracticeSessionView(listID: listID, words: words, mode: mode,
                                        settings: startsDirectly ? (presetSettings ?? settings) : settings) {
                        closeAfterSession = true
                        showSession = false
                    }
                }
            }
            .environment(store)
            .environment(progress)
            .environment(\.loekAccent, accent)
        }
    }

    private var resumePlaceholder: some View {
        VStack(spacing: 14) {
            ProgressView()
            Text("Verder gaan…")
                .font(.system(.headline, design: .rounded))
                .foregroundStyle(.secondary)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .loekBackground()
    }

    private var directPlaceholder: some View {
        VStack(spacing: 14) {
            ProgressView()
            Text("Je fouten klaarzetten…")
                .font(.system(.headline, design: .rounded))
                .foregroundStyle(.secondary)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .loekBackground()
    }

    private func prepareResume() {
        guard resume, !resumeChecked else { return }
        resumeChecked = true
        guard let saved = PracticeSavedSessions.session(for: listID) else { return }
        if words(for: saved).isEmpty {
            // De woorden bestaan niet meer: gewoon opnieuw beginnen.
            PracticeSavedSessions.clear(listID: listID)
        } else {
            resumeSession = saved
        }
    }

    private var settingsForm: some View {
        NavigationStack {
            Form {
                Section { header }
                    .listRowBackground(Color.clear)
                    .listRowInsets(EdgeInsets())

                if mode != .connect {
                    Section("Richting") {
                        Picker("Richting", selection: $settings.direction) {
                            ForEach(Direction.allCases) { direction in
                                Text(direction.title).tag(direction)
                            }
                        }
                        .pickerStyle(.inline)
                        .labelsHidden()
                    }
                }

                if mode == .steps {
                    Section {
                        Toggle(isOn: $settings.stageFlash) { stageLabel("Bekijken", "eye.fill", "Woord en vertaling samen zien") }
                        Toggle(isOn: $settings.stageCopy) { stageLabel("Overtypen", "pencil.line", "Typ het antwoord terwijl je het ziet") }
                        Toggle(isOn: $settings.stageChoice) { stageLabel("Kiezen", "list.bullet", "Meerkeuze uit vier antwoorden") }
                        Toggle(isOn: $settings.stageTyping) { stageLabel("Typen", "keyboard.fill", "Zelf het antwoord typen") }
                    } header: {
                        Text("Stappen")
                    } footer: {
                        if !hasStage {
                            Text("Kies minstens één stap.").foregroundStyle(.red)
                        }
                    }
                }

                if mode == .steps || mode == .typing || mode == .exam {
                    Section {
                        Toggle("Meerdere antwoorden met / goedrekenen", isOn: $settings.acceptSlashAnswers)
                        Toggle("Tekst tussen haakjes negeren", isOn: $settings.ignoreParentheses)
                        Toggle("Leestekens negeren", isOn: $settings.ignorePunctuation)
                        Toggle("Kleine typfoutjes goedrekenen", isOn: $settings.allowMinorTypos)
                        Toggle("Hoofdletters moeten kloppen", isOn: $settings.caseSensitive)
                        Toggle("Accenten moeten kloppen (é, ü …)", isOn: $settings.strictDiacritics)
                        Toggle("Knoppen voor speciale tekens", isOn: $settings.showSpecialCharacters)
                    } header: {
                        Text("Antwoorden nakijken")
                    } footer: {
                        Text("Je laatste keuzes worden onthouden.")
                    }
                }
            }
            .formStyle(.grouped)
            .scrollContentBackground(.hidden)
            .loekBackground()
            .navigationTitle(mode.title)
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Annuleer", systemImage: "xmark") { Feedback.tap(); dismiss() }
                }
            }
            .safeAreaInset(edge: .bottom) { startButton }
        }
    }

    // MARK: Onderdelen

    private var header: some View {
        HStack(spacing: 16) {
            Image(systemName: mode.symbol)
                .font(.system(.title, design: .rounded).weight(.semibold))
                .foregroundStyle(Theme.accentShade)
                .frame(width: 64, height: 64)
                .glassEffect(.regular.tint(Theme.loekYellow.opacity(0.35)), in: .rect(cornerRadius: 20))
            VStack(alignment: .leading, spacing: 4) {
                Text(mode.title)
                    .font(.system(.title2, design: .rounded).weight(.bold))
                Text(mode.subtitle)
                    .font(.system(.subheadline, design: .rounded))
                    .foregroundStyle(.secondary)
                Text(wordCountText)
                    .font(.system(.footnote, design: .rounded).weight(.semibold))
                    .foregroundStyle(.secondary)
            }
            Spacer(minLength: 0)
        }
        .padding(18)
        .glassEffect(.regular, in: .rect(cornerRadius: 26))
    }

    private var wordCountText: String {
        let count = words.count
        if count == 0 { return String(localized: "Nog geen woorden in deze lijst") }
        if mode == .connect {
            let n = min(8, count)
            let seconds = max(45, n * 12)
            return n == 1 ? String(localized: "1 paar · \(seconds) seconden")
                          : String(localized: "\(n) paren · \(seconds) seconden")
        }
        if wordIDs.isEmpty { return ListsStyle.wordCount(count) }
        return count == 1 ? String(localized: "1 woord geselecteerd") : String(localized: "\(count) woorden geselecteerd")
    }

    private func stageLabel(_ title: LocalizedStringKey, _ symbol: String, _ detail: LocalizedStringKey) -> some View {
        Label {
            VStack(alignment: .leading, spacing: 2) {
                Text(title)
                Text(detail).font(.footnote).foregroundStyle(.secondary)
            }
        } icon: {
            Image(systemName: symbol)
        }
    }

    private var startButton: some View {
        Button {
            startTaps += 1
            // Nieuwe sessie: een eerder gestopte sessie van deze lijst vervalt.
            PracticeSavedSessions.clear(listID: listID)
            resumeSession = nil
            closeAfterSession = false
            showSession = true
        } label: {
            Label("Start", systemImage: "play.fill")
                .font(.system(.title2, design: .rounded).weight(.bold))
                .frame(maxWidth: .infinity, minHeight: 40)
        }
        .buttonStyle(.glassProminent)
        .disabled(!canStart)
        .padding(.horizontal, 20)
        .padding(.bottom, 8)
        .haptic(.impact(weight: .medium), trigger: startTaps)
    }

    // MARK: Instellingen bewaren

    private func loadSettings() {
        guard !loaded else { return }
        loaded = true
        if let data = savedSettings.data(using: .utf8),
           let decoded = try? JSONDecoder().decode(StudySettings.self, from: data) {
            settings = decoded
        }
        Task { @MainActor in settingsHapticsReady = true }
    }

    private func saveSettings(_ value: StudySettings) {
        guard loaded, let data = try? JSONEncoder().encode(value),
              let json = String(data: data, encoding: .utf8) else { return }
        savedSettings = json
    }
}
