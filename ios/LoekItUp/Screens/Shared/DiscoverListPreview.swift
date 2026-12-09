import SwiftUI

/// Voorbeeld van een openbare of gedeelde lijst, met een knop om hem op te slaan.
struct DiscoverListPreview: View {
    let list: WordList
    var onSave: () -> Void

    @Environment(\.dismiss) private var dismiss
    @Environment(LoekStore.self) private var store

    private var alreadySaved: Bool {
        store.lists.contains {
            $0.title == list.title && $0.langFrom == list.langFrom && $0.langTo == list.langTo
                && $0.words.count == list.words.count
        }
    }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 20) {
                    header

                    GlassEffectContainer(spacing: 8) {
                        LazyVStack(spacing: 8) {
                            ForEach(list.words) { word in
                                HStack(alignment: .firstTextBaseline, spacing: 12) {
                                    Text(word.term)
                                        .font(.system(.body, design: .rounded).weight(.semibold))
                                        .frame(maxWidth: .infinity, alignment: .leading)
                                    Text(word.definition)
                                        .font(.body)
                                        .foregroundStyle(.secondary)
                                        .frame(maxWidth: .infinity, alignment: .leading)
                                }
                                .padding(.horizontal, 16)
                                .padding(.vertical, 12)
                                .glassEffect(.regular, in: .rect(cornerRadius: Theme.smallRadius))
                                .accessibilityElement(children: .combine)
                            }
                        }
                    }
                }
                .padding(20)
                .padding(.bottom, 80)
            }
            .loekBackground()
            .navigationTitle("Voorbeeld")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Sluiten", systemImage: "xmark") { Feedback.tap(); dismiss() }
                }
            }
            .safeAreaInset(edge: .bottom) {
                Button {
                    Feedback.medium()
                    onSave()
                } label: {
                    Label(alreadySaved ? "Al in mijn lijsten — openen" : "Opslaan in mijn lijsten",
                          systemImage: alreadySaved ? "checkmark.circle.fill" : "square.and.arrow.down.fill")
                        .font(.system(.headline, design: .rounded))
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, 6)
                }
                .buttonStyle(.glassProminent)
                .disabled(list.words.isEmpty)
                .padding(.horizontal, 20)
                .padding(.bottom, 8)
            }
        }
        .presentationDetents([.medium, .large])
        .presentationDragIndicator(.visible)
        .presentationSizing(.form)
    }

    private var header: some View {
        HStack(spacing: 14) {
            SubjectBadge(subject: list.subjectInfo, size: 56)
            VStack(alignment: .leading, spacing: 4) {
                Text(list.title)
                    .font(.system(.title2, design: .rounded).weight(.bold))
                    .fixedSize(horizontal: false, vertical: true)
                Text(ListsStyle.languages(list))
                    .font(.subheadline)
                    .foregroundStyle(.secondary)
                Text(list.words.count == 1 ? "1 woord" : "\(list.words.count) woorden")
                    .font(.subheadline.weight(.medium))
                    .foregroundStyle(list.subjectInfo.color)
            }
        }
        .glassCard(tint: list.subjectInfo.color.opacity(0.12))
    }
}
