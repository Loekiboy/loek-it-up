import SwiftUI

/// Contract: instellingen kiezen en dan de modus starten. Wordt als `.sheet` getoond.
struct PracticeSetupSheet: View {
    let listID: String
    /// Leeg = alle woorden van de lijst.
    var wordIDs: [String] = []
    var mode: StudyMode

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

    private var list: WordList? { store.list(withID: listID) }
    private var words: [Word] { list.map { PracticeHelpers.words(in: $0, ids: wordIDs) } ?? [] }

    private var hasStage: Bool {
        settings.stageFlash || settings.stageCopy || settings.stageChoice || settings.stageTyping
    }
    private var canStart: Bool { !words.isEmpty && (mode != .steps || hasStage) }

    var body: some View {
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
                    Button("Annuleer", systemImage: "xmark") { dismiss() }
                }
            }
            .safeAreaInset(edge: .bottom) { startButton }
        }
        .onAppear(perform: loadSettings)
        .onChange(of: settings) { _, newValue in saveSettings(newValue) }
        .fullScreenCover(isPresented: $showSession, onDismiss: {
            if closeAfterSession { dismiss() }
        }) {
            PracticeSessionView(listID: listID, words: words, mode: mode, settings: settings) {
                closeAfterSession = true
                showSession = false
            }
            .environment(store)
            .environment(progress)
            .environment(\.loekAccent, accent)
        }
    }

    // MARK: Onderdelen

    private var header: some View {
        HStack(spacing: 16) {
            Image(systemName: mode.symbol)
                .font(.system(.title, design: .rounded).weight(.semibold))
                .foregroundStyle(accent == Theme.loekYellow ? Color.orange : accent)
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
        if count == 0 { return "Nog geen woorden in deze lijst" }
        if mode == .connect {
            let n = min(8, count)
            return "\(n) \(n == 1 ? "paar" : "paren") · \(max(45, n * 12)) seconden"
        }
        return "\(count) \(count == 1 ? "woord" : "woorden")" + (wordIDs.isEmpty ? "" : " geselecteerd")
    }

    private func stageLabel(_ title: String, _ symbol: String, _ detail: String) -> some View {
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
        .sensoryFeedback(.impact(weight: .medium), trigger: startTaps)
    }

    // MARK: Instellingen bewaren

    private func loadSettings() {
        guard !loaded else { return }
        loaded = true
        if let data = savedSettings.data(using: .utf8),
           let decoded = try? JSONDecoder().decode(StudySettings.self, from: data) {
            settings = decoded
        }
    }

    private func saveSettings(_ value: StudySettings) {
        guard loaded, let data = try? JSONEncoder().encode(value),
              let json = String(data: data, encoding: .utf8) else { return }
        savedSettings = json
    }
}
