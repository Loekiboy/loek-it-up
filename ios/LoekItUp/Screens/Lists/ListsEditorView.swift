import SwiftUI
import UIKit

/// Nieuwe lijst maken of een bestaande bewerken (als sheet).
struct ListsEditorView: View {
    let listID: String?
    var startWithImport = false

    @Environment(LoekStore.self) private var store
    @Environment(\.dismiss) private var dismiss

    @State private var draft = WordList(title: "", isPublic: true)
    @State private var rows: [ListsEditorRow] = []
    @State private var loaded = false
    @State private var hasChanges = false
    @State private var showImport = false
    @State private var confirmDiscard = false
    @FocusState private var focus: ListsEditorField?

    private var isNew: Bool { listID == nil }
    private var completeRows: [ListsEditorRow] { rows.filter(\.isComplete) }
    private var trimmedTitle: String { draft.title.trimmingCharacters(in: .whitespacesAndNewlines) }
    private var canSave: Bool { !trimmedTitle.isEmpty && !completeRows.isEmpty }
    private var incompleteCount: Int { rows.filter { !$0.isEmpty && !$0.isComplete }.count }

    var body: some View {
        NavigationStack {
            Form {
                detailsSection
                wordsSection
                if !canSave { validationSection }
            }
            .scrollContentBackground(.hidden)
            .loekBackground()
            .scrollDismissesKeyboard(.interactively)
            .navigationTitle(isNew ? "Nieuwe lijst" : "Lijst bewerken")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button(role: .cancel) {
                        if hasChanges { Feedback.warning(); confirmDiscard = true } else { Feedback.tap(); dismiss() }
                    } label: {
                        Label("Annuleer", systemImage: "xmark")
                    }
                    .confirmationDialog("Wijzigingen weggooien?", isPresented: $confirmDiscard, titleVisibility: .visible) {
                        Button("Weggooien", role: .destructive) { Feedback.heavy(); dismiss() }
                        Button("Verder bewerken", role: .cancel) {}
                    }
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button(role: .confirm) { save() } label: {
                        Label("Bewaar", systemImage: "checkmark")
                    }
                    .disabled(!canSave)
                }
            }
            .interactiveDismissDisabled(hasChanges)
            .sheet(isPresented: $showImport) {
                ListsPasteImportSheet { pairs in
                    addImported(pairs)
                }
            }
            .onAppear(perform: load)
            .onChange(of: draft) { if loaded { hasChanges = true } }
            .onChange(of: rows) { if loaded { hasChanges = true } }
        }
        // iPad: groot vel, genoeg ruimte voor woord en vertaling naast elkaar.
        .presentationSizing(.page)
    }

    // MARK: Secties

    private var detailsSection: some View {
        Section {
            TextField("Titel, bijv. Hoofdstuk 3 Engels", text: $draft.title)
                .font(.system(.headline, design: .rounded))
                .submitLabel(.next)
                .onSubmit { focus = rows.first.map { .term($0.id) } }

            HStack(spacing: 8) {
                Picker("Van", selection: $draft.langFrom) {
                    ForEach(Languages.all, id: \.self) { Text(Languages.displayName($0)).tag($0) }
                }
                .labelsHidden()
                .frame(maxWidth: .infinity)
                .haptic(.selection, trigger: draft.langFrom)
                Button {
                    Feedback.tap()
                    withAnimation(.smooth) { (draft.langFrom, draft.langTo) = (draft.langTo, draft.langFrom) }
                } label: {
                    Image(systemName: "arrow.left.arrow.right")
                        .frame(width: 28, height: 28)
                }
                .buttonStyle(.glass)
                .accessibilityLabel("Talen omwisselen")
                Picker("Naar", selection: $draft.langTo) {
                    ForEach(Languages.all, id: \.self) { Text(Languages.displayName($0)).tag($0) }
                }
                .labelsHidden()
                .frame(maxWidth: .infinity)
                .haptic(.selection, trigger: draft.langTo)
            }
            .onChange(of: draft.langFrom) { autoSelectSubject() }
            .onChange(of: draft.langTo) { autoSelectSubject() }

            Picker("Vak", selection: $draft.subject) {
                ForEach(Subject.all) { subject in
                    Label(subject.displayName, systemImage: subject.symbol).tag(subject.id)
                }
            }
            .haptic(.selection, trigger: draft.subject)

            Toggle(isOn: $draft.isPublic) {
                Label("Openbaar", systemImage: "globe")
            }
            .haptic(.selection, trigger: draft.isPublic)
        } header: {
            Text("Lijst")
        } footer: {
            Text(draft.isPublic ? "Anderen kunnen deze lijst vinden bij Zoeken en Ontdek." : "Alleen jij ziet deze lijst.")
        }
    }

    private var wordsSection: some View {
        Section {
            ForEach($rows) { $row in
                VStack(spacing: 6) {
                    TextField(Languages.displayName(draft.langFrom), text: $row.term)
                        .font(.body.weight(.semibold))
                        .focused($focus, equals: .term(row.id))
                        .submitLabel(.next)
                        .onSubmit { focus = .definition(row.id) }
                    Divider()
                    TextField(Languages.displayName(draft.langTo), text: $row.definition)
                        .focused($focus, equals: .definition(row.id))
                        .submitLabel(.next)
                        .onSubmit { moveToNextRow(after: row.id) }
                }
                .textInputAutocapitalization(.never)
                .autocorrectionDisabled()
                .padding(.vertical, 4)
            }
            .onDelete { offsets in
                Feedback.impact(.heavy, intensity: 0.7)
                withAnimation { rows.remove(atOffsets: offsets) }
            }

            Button {
                addRow()
            } label: {
                Label("Woord toevoegen", systemImage: "plus.circle.fill")
            }
            Button {
                Feedback.tap()
                showImport = true
            } label: {
                Label("Plakken uit tekst", systemImage: "doc.on.clipboard")
            }
        } header: {
            HStack {
                Text("Woorden")
                Spacer()
                Text("\(completeRows.count)")
                    .contentTransition(.numericText())
            }
        } footer: {
            if incompleteCount > 0 {
                Text("\(incompleteCount) regel(s) zonder woord of vertaling worden niet bewaard.")
            }
        }
    }

    private var validationSection: some View {
        Section {
            if trimmedTitle.isEmpty {
                Label("Geef je lijst een titel", systemImage: "exclamationmark.circle")
            }
            if completeRows.isEmpty {
                Label("Voeg minstens één woord met vertaling toe", systemImage: "exclamationmark.circle")
            }
        }
        .font(.footnote)
        .foregroundStyle(.secondary)
    }

    // MARK: Acties

    private func load() {
        guard !loaded else { return }
        if let listID, let existing = store.list(withID: listID) {
            draft = existing
            rows = existing.words.map { ListsEditorRow(id: $0.id, term: $0.term, definition: $0.definition) }
        }
        if rows.isEmpty { rows = [ListsEditorRow(), ListsEditorRow()] }
        if isNew { autoSelectSubject() }
        Task { @MainActor in
            loaded = true
            if startWithImport { showImport = true }
        }
    }

    private func autoSelectSubject() {
        let other = draft.langFrom == "Nederlands" ? draft.langTo : draft.langFrom
        if let subject = Subject.forLanguage(other) {
            draft.subject = subject.id
        } else if other == "Nederlands" {
            draft.subject = "nederlands"
        }
    }

    private func addRow() {
        let row = ListsEditorRow()
        Feedback.tap()
        withAnimation { rows.append(row) }
        focus = .term(row.id)
    }

    private func moveToNextRow(after id: String) {
        guard let index = rows.firstIndex(where: { $0.id == id }) else { return }
        if index + 1 < rows.count {
            focus = .term(rows[index + 1].id)
        } else {
            addRow()
        }
    }

    private func addImported(_ pairs: [(String, String)]) {
        let newRows = pairs.map { ListsEditorRow(term: $0.0, definition: $0.1) }
        withAnimation {
            rows.removeAll { $0.isEmpty }
            rows.append(contentsOf: newRows)
        }
        Feedback.correct()
    }

    private func save() {
        guard canSave else { return }
        var list = draft
        list.title = trimmedTitle
        let existing = Dictionary(draft.words.map { ($0.id, $0) }, uniquingKeysWith: { a, _ in a })
        list.words = completeRows.map { row in
            let term = row.term.trimmingCharacters(in: .whitespaces)
            let definition = row.definition.trimmingCharacters(in: .whitespaces)
            if var word = existing[row.id] {
                // Statistieken alleen houden als het woord niet echt is veranderd.
                if word.term != term || word.definition != definition {
                    if word.term.lowercased() != term.lowercased() { word.stats = WordStats() }
                    word.term = term
                    word.definition = definition
                }
                return word
            }
            return Word(id: row.id, term: term, definition: definition)
        }
        store.save(list)
        Feedback.correct()
        dismiss()
    }
}

// MARK: - Rijen

struct ListsEditorRow: Identifiable, Hashable {
    var id: String = LoekID.make()
    var term = ""
    var definition = ""

    var isComplete: Bool {
        !term.trimmingCharacters(in: .whitespaces).isEmpty && !definition.trimmingCharacters(in: .whitespaces).isEmpty
    }
    var isEmpty: Bool {
        term.trimmingCharacters(in: .whitespaces).isEmpty && definition.trimmingCharacters(in: .whitespaces).isEmpty
    }
}

enum ListsEditorField: Hashable {
    case term(String)
    case definition(String)
}

// MARK: - Plakken uit tekst

/// Zet geplakte tekst om in woordparen.
enum ListsTextImporter {
    static let separators = ["\t", " = ", " - ", " – ", " — ", ";"]

    static func split(_ line: String) -> (String, String)? {
        for separator in separators {
            if let range = line.range(of: separator) {
                let term = line[..<range.lowerBound].trimmingCharacters(in: .whitespaces)
                let definition = line[range.upperBound...].trimmingCharacters(in: .whitespaces)
                if !term.isEmpty && !definition.isEmpty { return (term, definition) }
            }
        }
        return nil
    }

    /// Regels met TAB, " = ", " - " of ";" worden gesplitst. Staat er in geen
    /// enkele regel een scheidingsteken, dan gaan we uit van StudyGo-stijl:
    /// woord en vertaling op afwisselende regels.
    static func parse(_ text: String) -> [(String, String)] {
        let lines = text.components(separatedBy: .newlines)
            .map { $0.trimmingCharacters(in: .whitespaces) }
            .filter { !$0.isEmpty }
        let split = lines.compactMap(split)
        if !split.isEmpty { return split }
        return stride(from: 0, to: lines.count - 1, by: 2).map { (lines[$0], lines[$0 + 1]) }
    }
}

private struct ListsPasteImportSheet: View {
    let onAdd: ([(String, String)]) -> Void

    @Environment(\.dismiss) private var dismiss
    @State private var text = ""
    @FocusState private var focused: Bool

    private var pairs: [(String, String)] { ListsTextImporter.parse(text) }

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    TextEditor(text: $text)
                        .font(.body.monospaced())
                        .frame(minHeight: 180)
                        .focused($focused)
                        .textInputAutocapitalization(.never)
                        .autocorrectionDisabled()
                    if UIPasteboard.general.hasStrings {
                        Button("Plak van klembord", systemImage: "doc.on.clipboard") {
                            Feedback.tap()
                            text = UIPasteboard.general.string ?? text
                        }
                    }
                } header: {
                    Text("Tekst")
                } footer: {
                    Text("Eén woord per regel, gescheiden door een tab, \" = \", \" - \" of \";\". Uit StudyGo gekopieerd (woord en vertaling om en om op een regel) werkt ook.")
                }

                if !pairs.isEmpty {
                    Section("Voorbeeld") {
                        ForEach(Array(pairs.prefix(5).enumerated()), id: \.offset) { _, pair in
                            HStack {
                                Text(pair.0).fontWeight(.semibold)
                                Spacer()
                                Text(pair.1).foregroundStyle(.secondary)
                            }
                        }
                        if pairs.count > 5 {
                            Text("en nog \(pairs.count - 5) meer…")
                                .foregroundStyle(.secondary)
                        }
                    }
                }
            }
            .scrollContentBackground(.hidden)
            .loekBackground()
            .navigationTitle("Plakken uit tekst")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button(role: .cancel) { Feedback.tap(); dismiss() } label: { Label("Annuleer", systemImage: "xmark") }
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button {
                        onAdd(pairs)
                        dismiss()
                    } label: {
                        Text(pairs.isEmpty ? "Toevoegen" : "Voeg \(pairs.count) toe")
                            .contentTransition(.numericText())
                    }
                    .buttonStyle(.glassProminent)
                    .disabled(pairs.isEmpty)
                }
            }
            .onAppear { focused = true }
        }
        .presentationSizing(.form)
    }
}
