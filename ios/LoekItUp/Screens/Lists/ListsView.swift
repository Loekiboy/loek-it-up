import SwiftUI

enum ListsSortOrder: String, CaseIterable, Identifiable {
    case recent, alphabetical, progress

    var id: String { rawValue }
    var title: String {
        switch self {
        case .recent: String(localized: "Recent")
        case .alphabetical: "A–Z"
        case .progress: String(localized: "Voortgang")
        }
    }
    var symbol: String {
        switch self {
        case .recent: "clock"
        case .alphabetical: "textformat"
        case .progress: "chart.bar.fill"
        }
    }
}

/// Tab "Lijsten": al je woordenlijsten met filter op vak en sortering.
struct ListsView: View {
    @Environment(LoekStore.self) private var store
    @AppStorage("listsSortOrder") private var sortOrder: ListsSortOrder = .recent

    @State private var path: [ListsRoute] = []
    @State private var subjectFilter: String?
    @State private var pendingDelete: WordList?
    @State private var editor: ListsEditorRequest?

    private var subjects: [Subject] {
        let used = Set(store.lists.map(\.subject))
        return Subject.all.filter { used.contains($0.id) }
    }

    private var visibleLists: [WordList] {
        let filtered = store.lists.filter { subjectFilter == nil || $0.subject == subjectFilter }
        switch sortOrder {
        case .recent:
            return filtered.sorted { ($0.lastStudied ?? $0.updatedAt) > ($1.lastStudied ?? $1.updatedAt) }
        case .alphabetical:
            return filtered.sorted { $0.title.localizedStandardCompare($1.title) == .orderedAscending }
        case .progress:
            return filtered.sorted { $0.progress > $1.progress }
        }
    }

    var body: some View {
        NavigationStack(path: $path) {
            List {
                if subjects.count > 1 {
                    filterChips
                        .listRowInsets(EdgeInsets())
                        .listRowBackground(Color.clear)
                        .listRowSeparator(.hidden)
                }

                ForEach(visibleLists) { list in
                    Button {
                        Feedback.tap()
                        path.append(ListsRoute(listID: list.id))
                    } label: {
                        ListsRowCard(list: list)
                    }
                    .buttonStyle(.plain)
                    .listRowInsets(EdgeInsets(top: 6, leading: 16, bottom: 6, trailing: 16))
                    .listRowBackground(Color.clear)
                    .listRowSeparator(.hidden)
                    .swipeActions(edge: .trailing, allowsFullSwipe: false) {
                        Button { Feedback.warning(); pendingDelete = list } label: {
                            Label("Verwijder", systemImage: "trash")
                        }
                        .tint(.red)
                    }
                    .contextMenu {
                        Button("Bewerken", systemImage: "pencil") { Feedback.tap(); editor = ListsEditorRequest(listID: list.id) }
                        Button("Verwijderen", systemImage: "trash", role: .destructive) { Feedback.warning(); pendingDelete = list }
                    }
                }
            }
            .listStyle(.plain)
            .scrollContentBackground(.hidden)
            .readableListMargins()
            .loekBackground()
            .animation(.smooth, value: visibleLists.map(\.id))
            .overlay {
                if store.lists.isEmpty {
                    ContentUnavailableView {
                        Label("Nog geen lijsten", systemImage: "books.vertical")
                    } description: {
                        Text("Maak een nieuwe lijst of plak woorden uit een tekst.")
                    } actions: {
                        Button("Nieuwe lijst") { Feedback.medium(); editor = ListsEditorRequest(listID: nil) }
                            .buttonStyle(.glassProminent)
                    }
                }
            }
            .refreshable {
                await store.syncNow()
                Feedback.syncFinished(failed: store.lastSyncError != nil)
            }
            .navigationTitle("Lijsten")
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    Menu {
                        Picker("Sorteren", selection: $sortOrder) {
                            ForEach(ListsSortOrder.allCases) { order in
                                Label(order.title, systemImage: order.symbol).tag(order)
                            }
                        }
                    } label: {
                        Label("Sorteren", systemImage: "arrow.up.arrow.down")
                    }
                    .haptic(.selection, trigger: sortOrder)
                }
                ToolbarSpacer(.fixed, placement: .topBarTrailing)
                ToolbarItem(placement: .topBarTrailing) {
                    Button { Feedback.tap(); editor = ListsEditorRequest(listID: nil) } label: {
                        Label("Nieuwe lijst", systemImage: "plus")
                    }
                }
            }
            .navigationDestination(for: ListsRoute.self) { route in
                ListsDetailView(listID: route.listID)
            }
            .sheet(item: $editor) { request in
                ListsEditorView(listID: request.listID, startWithImport: request.startWithImport)
            }
            .confirmationDialog("Lijst verwijderen?", isPresented: Binding(
                get: { pendingDelete != nil }, set: { if !$0 { pendingDelete = nil } }
            ), titleVisibility: .visible, presenting: pendingDelete) { list in
                Button("Verwijder \"\(list.title)\"", role: .destructive) {
                    withAnimation(.smooth) { store.delete(list) }
                    Feedback.heavy()
                }
                Button("Annuleer", role: .cancel) {}
            } message: { list in
                Text("Je voortgang voor \(ListsStyle.wordCount(list.words.count)) gaat verloren.")
            }
        }
    }

    private var filterChips: some View {
        ScrollView(.horizontal, showsIndicators: false) {
            GlassEffectContainer(spacing: 8) {
                HStack(spacing: 8) {
                    chip(title: String(localized: "Alles"), symbol: "square.grid.2x2.fill", color: Theme.loekYellow, id: nil)
                    ForEach(subjects) { subject in
                        chip(title: subject.displayName, symbol: subject.symbol, color: subject.color, id: subject.id)
                    }
                }
                .padding(.horizontal, 16)
                .padding(.vertical, 8)
            }
        }
    }

    private func chip(title: String, symbol: String, color: Color, id: String?) -> some View {
        let selected = subjectFilter == id
        return Button {
            Feedback.select()
            withAnimation(.smooth) { subjectFilter = id }
        } label: {
            Label(title, systemImage: symbol)
                .font(.subheadline.weight(selected ? .semibold : .regular))
                .foregroundStyle(selected ? .primary : .secondary)
                .padding(.horizontal, 14)
                .padding(.vertical, 8)
                .glassEffect(selected ? .regular.tint(color.opacity(0.45)).interactive() : .regular.interactive(),
                             in: .capsule)
        }
        .buttonStyle(.plain)
        .accessibilityAddTraits(selected ? .isSelected : [])
    }
}

/// Een editor openen: nieuwe lijst (`listID == nil`) of bestaande bewerken.
struct ListsEditorRequest: Identifiable {
    let id = UUID()
    let listID: String?
    var startWithImport = false
}
