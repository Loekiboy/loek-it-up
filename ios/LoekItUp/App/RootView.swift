import SwiftUI

/// Tabbladen met de Liquid Glass-tabbalk van iOS 26.
struct RootView: View {
    @Environment(AppRouter.self) private var router
    @Environment(LoekStore.self) private var store

    var body: some View {
        @Bindable var router = router

        TabView(selection: $router.selectedTab) {
            Tab("Vandaag", systemImage: "sun.max.fill", value: AppRouter.Tab.home) {
                HomeView()
            }
            Tab("Lijsten", systemImage: "books.vertical.fill", value: AppRouter.Tab.lists) {
                ListsView()
            }
            Tab("Ik", systemImage: "person.crop.circle.fill", value: AppRouter.Tab.profile) {
                ProfileView()
            }
            Tab(value: AppRouter.Tab.search, role: .search) {
                SearchView()
            }
        }
        // iPhone: gewone tabbalk (ongewijzigd). iPad: tabbalk bovenin die je kunt omzetten in een zijbalk.
        .tabViewStyle(.sidebarAdaptable)
        .tabBarMinimizeBehavior(.onScrollDown)
        .haptic(.selection, trigger: router.selectedTab)
        .tabViewBottomAccessory(isEnabled: !store.isOnline || store.isSyncing) {
            if !store.isOnline {
                Label("Offline — alles wordt bewaard en later gesynchroniseerd", systemImage: "wifi.slash")
                    .font(.footnote.weight(.medium))
                    .padding(.horizontal)
            } else if store.isSyncing {
                Label("Synchroniseren…", systemImage: "arrow.triangle.2.circlepath")
                    .font(.footnote.weight(.medium))
                    .padding(.horizontal)
            }
        }
        .modifier(SharedListOpener())
    }
}

/// Opent een gedeelde lijst (deellink) in een voorbeeldvenster.
private struct SharedListOpener: ViewModifier {
    @Environment(AppRouter.self) private var router
    @Environment(LoekStore.self) private var store
    @State private var preview: WordList?
    @State private var showError = false

    func body(content: Content) -> some View {
        content
            .sheet(item: $preview) { list in
                DiscoverListPreview(list: list) {
                    router.selectedTab = .lists
                }
            }
            .alert("Deellink openen", isPresented: $showError) {
                Button("OK", role: .cancel) {}
            } message: {
                Text(store.isOnline ? "Deze deellink is ongeldig of verlopen."
                                    : "Je bent offline. Een deellink openen kan alleen met internet.")
            }
            .task(id: router.pendingShareID) {
                guard let id = router.pendingShareID else { return }
                router.pendingShareID = nil
                do {
                    let shared = try await APIClient.shared.fetchShared(id: id)
                    let subject = Subject.forLanguage(shared.langTo) ?? Subject.forLanguage(shared.langFrom)
                    preview = WordList(title: shared.title, langFrom: shared.langFrom, langTo: shared.langTo,
                                       subject: subject?.id ?? "other", isPublic: false,
                                       words: shared.words.map { Word(term: $0.term, definition: $0.definition) })
                    Feedback.soft()
                } catch {
                    Feedback.warning()
                    showError = true
                }
            }
    }
}
