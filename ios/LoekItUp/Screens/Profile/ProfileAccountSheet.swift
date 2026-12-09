import SwiftUI

/// Inloggen of een account maken.
struct ProfileAccountSheet: View {
    @Environment(LoekStore.self) private var store
    @Environment(\.dismiss) private var dismiss

    private enum Mode: String, CaseIterable, Identifiable {
        case login = "Inloggen", signup = "Account maken"
        var id: String { rawValue }
        var title: String { self == .login ? String(localized: "Inloggen") : String(localized: "Account maken") }
    }

    private enum Field { case email, password }

    @State private var mode: Mode = .login
    @State private var email = ""
    @State private var password = ""
    @State private var error: String?
    @State private var isBusy = false
    @FocusState private var focus: Field?

    private var isValid: Bool {
        let trimmed = email.trimmingCharacters(in: .whitespaces)
        return trimmed.contains("@") && trimmed.contains(".") && password.count >= (mode == .signup ? 6 : 1)
    }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(spacing: 20) {
                    LoekAvatar(size: 84)
                        .padding(.top, 8)

                    Text("Met een account staan je lijsten ook op loek.oerlemans.tv en op je andere apparaten.")
                        .font(.subheadline)
                        .foregroundStyle(.secondary)
                        .multilineTextAlignment(.center)

                    Picker("Soort", selection: $mode) {
                        ForEach(Mode.allCases) { Text($0.title).tag($0) }
                    }
                    .pickerStyle(.segmented)
                    .haptic(.selection, trigger: mode)

                    VStack(spacing: 12) {
                        TextField("E-mailadres", text: $email)
                            .textContentType(.emailAddress)
                            .keyboardType(.emailAddress)
                            .textInputAutocapitalization(.never)
                            .autocorrectionDisabled()
                            .focused($focus, equals: .email)
                            .submitLabel(.next)
                            .onSubmit { focus = .password }
                            .padding(.horizontal, 16)
                            .padding(.vertical, 14)
                            .glassEffect(.regular.interactive(), in: .rect(cornerRadius: Theme.smallRadius))

                        SecureField("Wachtwoord", text: $password)
                            .textContentType(mode == .signup ? .newPassword : .password)
                            .focused($focus, equals: .password)
                            .submitLabel(.go)
                            .onSubmit { Task { await submit() } }
                            .padding(.horizontal, 16)
                            .padding(.vertical, 14)
                            .glassEffect(.regular.interactive(), in: .rect(cornerRadius: Theme.smallRadius))

                        if mode == .signup {
                            Text("Kies een wachtwoord van minstens 6 tekens.")
                                .font(.footnote)
                                .foregroundStyle(.secondary)
                                .frame(maxWidth: .infinity, alignment: .leading)
                                .transition(.opacity)
                        }
                    }

                    if let error {
                        Label(error, systemImage: "exclamationmark.triangle.fill")
                            .font(.subheadline)
                            .foregroundStyle(.red)
                            .frame(maxWidth: .infinity, alignment: .leading)
                            .glassCard(tint: Color.red.opacity(0.1))
                            .transition(.scale(scale: 0.95).combined(with: .opacity))
                    }

                    if !store.isOnline {
                        Label("Je bent offline. Inloggen kan alleen met internet.", systemImage: "wifi.slash")
                            .font(.footnote)
                            .foregroundStyle(.secondary)
                    }

                    Button {
                        Feedback.medium()
                        Task { await submit() }
                    } label: {
                        Group {
                            if isBusy {
                                ProgressView()
                            } else {
                                Text(mode.title)
                            }
                        }
                        .font(.system(.headline, design: .rounded))
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, 6)
                    }
                    .buttonStyle(.glassProminent)
                    .disabled(!isValid || isBusy || !store.isOnline)
                }
                .padding(20)
                .animation(.smooth, value: mode)
                .animation(.smooth, value: error)
            }
            .loekBackground()
            .navigationTitle(mode == .login ? "Inloggen" : "Account maken")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Sluiten", systemImage: "xmark") { Feedback.tap(); dismiss() }
                }
            }
            .onChange(of: mode) { _, _ in error = nil }
        }
        .presentationDetents([.large])
        .presentationSizing(.form)
        .interactiveDismissDisabled(isBusy)
    }

    private func submit() async {
        guard isValid, !isBusy else { return }
        isBusy = true
        error = nil
        defer { isBusy = false }
        do {
            try await store.login(email: email.trimmingCharacters(in: .whitespaces), password: password,
                                  createAccount: mode == .signup)
            Feedback.complete()
            Feedback.celebrate()
            dismiss()
        } catch {
            Feedback.wrong()
            self.error = error.localizedDescription
        }
    }
}
