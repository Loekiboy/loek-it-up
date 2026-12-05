import SwiftUI

@main
struct LoekItUpApp: App {
    var body: some Scene {
        WindowGroup {
            ContentView()
        }
    }
}

struct ContentView: View {
    @StateObject private var model = WebViewModel()

    var body: some View {
        ZStack {
            Color("LaunchBackground").ignoresSafeArea()

            LoekWebView(model: model)
                .ignoresSafeArea()
                .opacity(model.hasLoaded ? 1 : 0)

            if !model.hasLoaded {
                // Zelfde beeld als het opstartscherm, tot de site klaar is.
                Image("LaunchLogo")
                    .resizable()
                    .scaledToFit()
                    .frame(maxWidth: 180)
                    .transition(.opacity)
            }
        }
        .animation(.easeOut(duration: 0.25), value: model.hasLoaded)
        .onOpenURL { model.open(deepLink: $0) }
    }
}
