import SwiftUI

@main
struct LoekItUpApp: App {
    @State private var store = LoekStore()
    @State private var progress = ProgressStore()
    @State private var router = AppRouter()
    @AppStorage("accentColor") private var accentHex = "#FFD93D"
    @AppStorage("appearance") private var appearance = "system"
    @Environment(\.scenePhase) private var scenePhase

    var body: some Scene {
        WindowGroup {
            SplashGate {
                RootView()
                    // Nieuwe accentkleur → alles opnieuw opbouwen, zodat écht overal de kleur verandert.
                    .id(accentHex)
            }
            .environment(store)
            .environment(progress)
            .environment(router)
            .environment(\.loekAccent, Color(hex: accentHex))
            .tint(Color(hex: accentHex))
            .preferredColorScheme(appearance == "light" ? .light : appearance == "dark" ? .dark : nil)
            .onOpenURL { router.handle($0) }
            .onChange(of: accentHex) { _, hex in AppIconSwitcher.apply(accentHex: hex) }
            .task { await store.refreshSession() }
            .onChange(of: scenePhase) { _, phase in
                if phase == .active { store.sync() }
            }
        }
    }
}

/// Toont kort hetzelfde beeld als het opstartscherm (het app-icoon) en
/// laat de app er dan vloeiend uit tevoorschijn komen.
struct SplashGate<Content: View>: View {
    @ViewBuilder var content: Content
    @State private var showSplash = true

    var body: some View {
        ZStack {
            content
                .opacity(showSplash ? 0 : 1)
                .scaleEffect(showSplash ? 0.98 : 1)
            if showSplash {
                ZStack {
                    Theme.background.ignoresSafeArea()
                    LoekIconTile(size: 180)
                        .shadow(color: .black.opacity(0.12), radius: 18, y: 8)
                }
                .transition(.opacity.combined(with: .scale(scale: 1.08)))
            }
        }
        .task {
            try? await Task.sleep(for: .milliseconds(450))
            withAnimation(.smooth(duration: 0.45)) { showSplash = false }
        }
    }
}

/// Navigatie die van buitenaf kan worden aangestuurd (deep links).
@MainActor
@Observable
final class AppRouter {
    enum Tab: Hashable { case home, lists, profile, search }

    var selectedTab: Tab = .home
    /// Id van een gedeelde lijst (`?share=…`) die geopend moet worden.
    var pendingShareID: String?
    /// Tekst in het zoekveld (het zoekveld hangt aan de TabView).
    var searchText = ""

    /// Ondersteunt `loekitup://share/<id>` en `https://loek.oerlemans.tv/loek-it-up/?share=<id>`.
    func handle(_ url: URL) {
        let components = URLComponents(url: url, resolvingAgainstBaseURL: false)
        if let id = components?.queryItems?.first(where: { $0.name == "share" })?.value {
            pendingShareID = id
        } else if url.scheme == "loekitup", url.host == "share", let id = url.pathComponents.dropFirst().first {
            pendingShareID = id
        }
    }
}

/// Wisselt het app-icoon mee met de accentkleur (alleen voor de vaste kleuren).
@MainActor
enum AppIconSwitcher {
    static func apply(accentHex: String) {
        guard UIApplication.shared.supportsAlternateIcons else { return }
        let hex = accentHex.uppercased().replacingOccurrences(of: "#", with: "")
        let name: String? = hex == "FFD93D" || !alternateHexes.contains(hex) ? nil : "AppIcon-\(hex)"
        guard UIApplication.shared.alternateIconName != name else { return }
        UIApplication.shared.setAlternateIconName(name)
    }

    static let alternateHexes = ["FF6B6B", "4ECDC4", "95E1D3", "A8E6CF", "FFB6B9", "9DABE1", "FFA07A"]
}
