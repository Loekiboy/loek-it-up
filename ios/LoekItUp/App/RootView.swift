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
            Tab("Ontdek", systemImage: "sparkles", value: AppRouter.Tab.discover) {
                DiscoverView()
            }
            Tab("Ik", systemImage: "person.crop.circle.fill", value: AppRouter.Tab.profile) {
                ProfileView()
            }
            Tab(value: AppRouter.Tab.search, role: .search) {
                SearchView()
            }
        }
        .tabBarMinimizeBehavior(.onScrollDown)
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
    }
}
