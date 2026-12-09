import SwiftUI

/// Feedback (een idee of een fout) naar de makers sturen.
struct ProfileFeedbackSheet: View {
    @Environment(LoekStore.self) private var store
    @Environment(\.dismiss) private var dismiss

    /// Tijdstip van de laatst verstuurde feedback (voor de wachttijd van 60 seconden).
    @AppStorage("lastFeedbackSentAt") private var lastSentAt: Double = 0

    private enum Kind: String, CaseIterable, Identifiable {
        case feature, bug
        var id: String { rawValue }
        var title: String { self == .feature ? String(localized: "Idee") : String(localized: "Fout") }
        var symbol: String { self == .feature ? "lightbulb.fill" : "ladybug.fill" }
    }

    @State private var kind: Kind = .feature
    @State private var subject = ""
    @State private var details = ""
    @State private var email = ""
    @State private var isSending = false
    @State private var error: String?
    @State private var sent = false

    private var trimmedSubject: String { subject.trimmingCharacters(in: .whitespacesAndNewlines) }
    private var trimmedDetails: String { details.trimmingCharacters(in: .whitespacesAndNewlines) }
    private var trimmedEmail: String { email.trimmingCharacters(in: .whitespacesAndNewlines) }

    private var subjectValid: Bool { (3...150).contains(trimmedSubject.count) }
    private var detailsValid: Bool { (10...2000).contains(trimmedDetails.count) }
    private var emailValid: Bool { trimmedEmail.isEmpty || (trimmedEmail.contains("@") && trimmedEmail.contains(".")) }

    var body: some View {
        NavigationStack {
            TimelineView(.periodic(from: .now, by: 1)) { context in
                let remaining = max(0, Int((lastSentAt + 60 - context.date.timeIntervalSince1970).rounded(.up)))
                content(cooldown: remaining)
            }
            .loekBackground()
            .navigationTitle("Feedback sturen")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Sluiten", systemImage: "xmark") { Feedback.tap(); dismiss() }
                }
            }
        }
        .presentationSizing(.form)
        .interactiveDismissDisabled(isSending)
    }

    @ViewBuilder
    private func content(cooldown: Int) -> some View {
        if sent {
            VStack(spacing: 16) {
                Image(systemName: "checkmark.circle.fill")
                    .font(.system(size: 64))
                    .foregroundStyle(.green)
                    .symbolEffect(.bounce, value: sent)
                Text("Bedankt!")
                    .font(.system(.title, design: .rounded).weight(.bold))
                Text("Je feedback is verstuurd.")
                    .foregroundStyle(.secondary)
                Button("Klaar") { Feedback.tap(); dismiss() }
                    .buttonStyle(.glassProminent)
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            .transition(.scale.combined(with: .opacity))
        } else {
            ScrollView {
                VStack(alignment: .leading, spacing: 16) {
                    Picker("Soort", selection: $kind) {
                        ForEach(Kind.allCases) { Label($0.title, systemImage: $0.symbol).tag($0) }
                    }
                    .pickerStyle(.segmented)
                    .haptic(.selection, trigger: kind)

                    field(title: "Onderwerp", counter: "\(trimmedSubject.count)/150",
                          valid: subjectValid || subject.isEmpty) {
                        TextField(kind == .feature ? "Bijv. donkere modus voor woordkaartjes" : "Bijv. app loopt vast bij toets",
                                  text: $subject)
                    }

                    field(title: "Beschrijving", counter: "\(trimmedDetails.count)/2000",
                          valid: detailsValid || details.isEmpty) {
                        TextField("Vertel zo precies mogelijk wat je bedoelt (minstens 10 tekens)",
                                  text: $details, axis: .vertical)
                            .lineLimit(5...12)
                    }

                    field(title: "E-mailadres (optioneel)", counter: nil, valid: emailValid) {
                        TextField("Als je een antwoord wilt", text: $email)
                            .keyboardType(.emailAddress)
                            .textContentType(.emailAddress)
                            .textInputAutocapitalization(.never)
                            .autocorrectionDisabled()
                    }

                    if let error {
                        Label(error, systemImage: "exclamationmark.triangle.fill")
                            .font(.subheadline)
                            .foregroundStyle(.red)
                    }

                    if !store.isOnline {
                        Label("Je bent offline. Feedback sturen kan alleen met internet.", systemImage: "wifi.slash")
                            .font(.footnote)
                            .foregroundStyle(.secondary)
                    } else if cooldown > 0 {
                        Label("Even wachten: je kunt over \(cooldown) s weer feedback sturen.", systemImage: "hourglass")
                            .font(.footnote)
                            .foregroundStyle(.secondary)
                            .contentTransition(.numericText(countsDown: true))
                    }

                    Button {
                        Feedback.medium()
                        Task { await send() }
                    } label: {
                        Group {
                            if isSending { ProgressView() } else { Label("Versturen", systemImage: "paperplane.fill") }
                        }
                        .font(.system(.headline, design: .rounded))
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, 6)
                    }
                    .buttonStyle(.glassProminent)
                    .disabled(!subjectValid || !detailsValid || !emailValid || isSending || !store.isOnline || cooldown > 0)
                }
                .padding(20)
                .animation(.smooth, value: error)
            }
        }
    }

    private func field<Content: View>(title: LocalizedStringKey, counter: String?, valid: Bool,
                                      @ViewBuilder content: () -> Content) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            HStack {
                Text(title).font(.subheadline.weight(.semibold))
                Spacer()
                if let counter {
                    Text(counter)
                        .font(.caption.monospacedDigit())
                        .foregroundStyle(valid ? Color.secondary : Color.red)
                }
            }
            content()
                .padding(.horizontal, 16)
                .padding(.vertical, 14)
                .glassEffect(.regular.tint(valid ? nil : Color.red.opacity(0.15)).interactive(),
                             in: .rect(cornerRadius: Theme.smallRadius))
        }
    }

    private func send() async {
        isSending = true
        error = nil
        defer { isSending = false }
        do {
            try await APIClient.shared.sendFeedback(type: kind.rawValue, subject: trimmedSubject,
                                                    description: trimmedDetails,
                                                    email: trimmedEmail.isEmpty ? nil : trimmedEmail)
            lastSentAt = Date.now.timeIntervalSince1970
            Feedback.complete()
            withAnimation(.smooth) { sent = true }
        } catch {
            Feedback.wrong()
            self.error = error.localizedDescription
        }
    }
}
