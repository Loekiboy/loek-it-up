import SwiftUI

/// Tabblad "Ik": account, statistieken, badges en instellingen.
struct ProfileView: View {
    @Environment(LoekStore.self) private var store

    @AppStorage("appearance") private var appearance = "system"
    @AppStorage("accentColor") private var accentHex = "#FFD93D"
    /// Zelfde sleutel als `Feedback.Sound.isEnabled`.
    @AppStorage("soundsEnabled") private var soundsEnabled = true
    /// Zelfde sleutel als `Feedback.hapticsEnabled`.
    @AppStorage(Feedback.hapticsKey) private var hapticsEnabled = true

    @State private var showAccountSheet = false
    @State private var showFeedbackSheet = false
    @State private var confirmLogout = false

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 24) {
                    ProfileHeader(showAccountSheet: $showAccountSheet)

                    ProfileSectionTitle("Statistieken", symbol: "chart.bar.fill")
                    ProfileStatsSection()

                    ProfileSectionTitle("Badges", symbol: "rosette")
                    ProfileBadgesGrid()

                    ProfileSectionTitle("Account", symbol: "person.crop.circle")
                    accountCard

                    ProfileSectionTitle("Instellingen", symbol: "gearshape.fill")
                    settingsCard

                    Text("Loek it Up \(Self.appVersion)")
                        .font(.footnote)
                        .foregroundStyle(.secondary)
                        .frame(maxWidth: .infinity)
                        .padding(.top, 4)
                }
                .padding(.horizontal, 20)
                .padding(.bottom, 32)
                .readableWidth()
            }
            .loekBackground()
            .navigationTitle("Ik")
            .sheet(isPresented: $showAccountSheet) { ProfileAccountSheet() }
            .sheet(isPresented: $showFeedbackSheet) { ProfileFeedbackSheet() }
            .confirmationDialog("Wil je uitloggen?", isPresented: $confirmLogout, titleVisibility: .visible) {
                Button("Uitloggen", role: .destructive) {
                    Feedback.heavy()
                    Task { await store.logout() }
                }
                Button("Annuleren", role: .cancel) {}
            } message: {
                Text("Je lijsten blijven op dit apparaat staan.")
            }
        }
    }

    // MARK: Account

    @ViewBuilder
    private var accountCard: some View {
        VStack(alignment: .leading, spacing: 14) {
            if let user = store.user {
                Label {
                    VStack(alignment: .leading, spacing: 2) {
                        Text("Ingelogd als")
                            .font(.caption)
                            .foregroundStyle(.secondary)
                        Text(user.email)
                            .font(.system(.body, design: .rounded).weight(.semibold))
                    }
                } icon: {
                    Image(systemName: "checkmark.icloud.fill").foregroundStyle(.green)
                }
                Text("Je lijsten staan ook op loek.oerlemans.tv en op je andere apparaten.")
                    .font(.subheadline)
                    .foregroundStyle(.secondary)
                Button("Uitloggen", systemImage: "rectangle.portrait.and.arrow.right", role: .destructive) {
                    Feedback.warning()
                    confirmLogout = true
                }
                .buttonStyle(.glass)
            } else {
                Text("Met een account staan je lijsten ook op loek.oerlemans.tv en op je andere apparaten.")
                    .font(.subheadline)
                    .foregroundStyle(.secondary)
                Button {
                    Feedback.medium()
                    showAccountSheet = true
                } label: {
                    Label("Inloggen of account maken", systemImage: "person.crop.circle.badge.plus")
                        .frame(maxWidth: .infinity)
                }
                .buttonStyle(.glassProminent)
                .disabled(!store.isOnline)
                if !store.isOnline {
                    Label("Inloggen kan alleen met internet.", systemImage: "wifi.slash")
                        .font(.footnote)
                        .foregroundStyle(.secondary)
                }
            }
        }
        .glassCard()
    }

    // MARK: Instellingen

    private var settingsCard: some View {
        VStack(alignment: .leading, spacing: 18) {
            VStack(alignment: .leading, spacing: 8) {
                Text("Weergave").font(.subheadline.weight(.semibold))
                Picker("Weergave", selection: $appearance) {
                    Text("Systeem").tag("system")
                    Text("Licht").tag("light")
                    Text("Donker").tag("dark")
                }
                .pickerStyle(.segmented)
                .haptic(.selection, trigger: appearance)
            }

            VStack(alignment: .leading, spacing: 10) {
                Text("Accentkleur").font(.subheadline.weight(.semibold))
                ScrollView(.horizontal) {
                    GlassEffectContainer(spacing: 10) {
                        HStack(spacing: 10) {
                            ForEach(Theme.accentPresets, id: \.self) { hex in
                                accentButton(hex)
                            }
                        }
                        .padding(4)
                    }
                }
                .scrollIndicators(.hidden)
            }

            Toggle(isOn: $soundsEnabled) {
                Label("Geluidjes", systemImage: soundsEnabled ? "speaker.wave.2.fill" : "speaker.slash.fill")
                    .contentTransition(.symbolEffect(.replace))
            }
            .haptic(.selection, trigger: soundsEnabled)

            Toggle(isOn: $hapticsEnabled) {
                Label("Trillen (haptics)", systemImage: hapticsEnabled ? "iphone.radiowaves.left.and.right" : "iphone.slash")
                    .contentTransition(.symbolEffect(.replace))
            }
            .onChange(of: hapticsEnabled) { _, enabled in
                // Bij aanzetten meteen even voelen hoe het is.
                if enabled { Feedback.impact(.medium, intensity: 0.8) }
            }

            Divider()

            VStack(alignment: .leading, spacing: 6) {
                Button {
                    Feedback.tap()
                    if let url = URL(string: UIApplication.openSettingsURLString) {
                        UIApplication.shared.open(url)
                    }
                } label: {
                    settingsRow("Taal", symbol: "globe", trailing: "arrow.up.right")
                }
                .buttonStyle(.plain)
                Text("Kies de taal van de app (Nederlands of Engels) bij Taal in de instellingen van je iPhone.")
                    .font(.footnote)
                    .foregroundStyle(.secondary)
            }

            Link(destination: APIClient.siteURL) {
                settingsRow("Naar de website", symbol: "safari.fill", trailing: "arrow.up.right")
            }
            .simultaneousGesture(TapGesture().onEnded { Feedback.tap() })

            Button {
                Feedback.tap()
                showFeedbackSheet = true
            } label: {
                settingsRow("Feedback sturen", symbol: "envelope.fill", trailing: "chevron.right")
            }
            .buttonStyle(.plain)
        }
        .glassCard()
        .animation(.smooth, value: accentHex)
    }

    private func accentButton(_ hex: String) -> some View {
        let selected = hex.caseInsensitiveCompare(accentHex) == .orderedSame
        return Button {
            Feedback.select()
            withAnimation(.smooth) { accentHex = hex }
        } label: {
            Image(systemName: "checkmark")
                .font(.footnote.weight(.bold))
                .foregroundStyle(.black.opacity(selected ? 0.75 : 0))
                .frame(width: 40, height: 40)
                .glassEffect(.regular.tint(Color(hex: hex)).interactive(), in: .circle)
                .overlay {
                    Circle()
                        .strokeBorder(.primary.opacity(selected ? 0.6 : 0), lineWidth: 2)
                        .padding(-3)
                }
                .scaleEffect(selected ? 1.08 : 1)
        }
        .buttonStyle(.plain)
        .accessibilityLabel("Accentkleur \(hex)")
        .accessibilityAddTraits(selected ? .isSelected : [])
    }

    private func settingsRow(_ title: LocalizedStringKey, symbol: String, trailing: String) -> some View {
        HStack {
            Label(title, systemImage: symbol)
                .foregroundStyle(.primary)
            Spacer()
            Image(systemName: trailing)
                .font(.footnote.weight(.semibold))
                .foregroundStyle(.tertiary)
        }
        .contentShape(.rect)
    }

    static var appVersion: String {
        let info = Bundle.main.infoDictionary
        let version = info?["CFBundleShortVersionString"] as? String ?? "1.0"
        let build = info?["CFBundleVersion"] as? String ?? "1"
        return String(localized: "versie \(version) (\(build))")
    }
}

/// Titel boven een blok op het profielscherm.
struct ProfileSectionTitle: View {
    let title: LocalizedStringKey
    let symbol: String

    init(_ title: LocalizedStringKey, symbol: String) {
        self.title = title
        self.symbol = symbol
    }

    var body: some View {
        Label(title, systemImage: symbol)
            .font(.system(.title3, design: .rounded).weight(.bold))
            .padding(.top, 4)
            .accessibilityAddTraits(.isHeader)
    }
}

/// Bovenkant: avatar, account en synchronisatiestatus.
private struct ProfileHeader: View {
    @Environment(LoekStore.self) private var store
    @Binding var showAccountSheet: Bool

    var body: some View {
        VStack(spacing: 14) {
            HStack(spacing: 16) {
                LoekAvatar(size: 72)
                VStack(alignment: .leading, spacing: 4) {
                    Text(store.user?.email ?? String(localized: "Niet ingelogd"))
                        .font(.system(.title3, design: .rounded).weight(.bold))
                        .lineLimit(2)
                        .minimumScaleFactor(0.8)
                    syncStatus
                }
                Spacer(minLength: 0)
            }

            if let error = store.lastSyncError {
                Label(error, systemImage: "exclamationmark.triangle.fill")
                    .font(.footnote)
                    .foregroundStyle(.red)
                    .frame(maxWidth: .infinity, alignment: .leading)
            }

            if store.user != nil {
                Button {
                    Feedback.medium()
                    Task {
                        await store.syncNow()
                        Feedback.syncFinished(failed: store.lastSyncError != nil)
                    }
                } label: {
                    Label(store.isSyncing ? "Bezig met synchroniseren…" : "Nu synchroniseren",
                          systemImage: "arrow.triangle.2.circlepath")
                        .symbolEffect(.rotate, isActive: store.isSyncing)
                        .frame(maxWidth: .infinity)
                }
                .buttonStyle(.glass)
                .disabled(!store.isOnline || store.isSyncing)
            } else {
                Button {
                    Feedback.medium()
                    showAccountSheet = true
                } label: {
                    Label("Inloggen", systemImage: "person.crop.circle.badge.plus")
                        .frame(maxWidth: .infinity)
                }
                .buttonStyle(.glassProminent)
                .disabled(!store.isOnline)
            }
        }
        .glassCard(tint: Theme.loekYellow.opacity(0.12))
        .animation(.smooth, value: store.isSyncing)
        .animation(.smooth, value: store.lastSyncError)
    }

    private var syncStatus: some View {
        HStack(spacing: 6) {
            Circle()
                .fill(store.isOnline ? Color.green : Color.orange)
                .frame(width: 8, height: 8)
            Group {
                if !store.isOnline {
                    Text("Offline")
                } else if store.user == nil {
                    Text("Online · lijsten alleen op dit apparaat")
                } else if store.isSyncing {
                    Text("Synchroniseren…")
                } else if let date = store.lastSyncDate {
                    Text("Online · gesynchroniseerd \(date.formatted(.relative(presentation: .named)))")
                } else {
                    Text("Online · nog niet gesynchroniseerd")
                }
            }
            .font(.footnote)
            .foregroundStyle(.secondary)
        }
        .accessibilityElement(children: .combine)
    }
}
