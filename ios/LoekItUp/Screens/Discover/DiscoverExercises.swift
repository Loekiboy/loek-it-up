import SwiftUI

/// Eén oefen-subsite van de website die in de app-bundle zit (werkt offline).
struct DiscoverExercise: Identifiable, Hashable {
    let title: String
    let path: String
    var id: String { path }
}

/// Oefeningen gegroepeerd per taal.
struct DiscoverExerciseGroup: Identifiable, Hashable {
    let language: String
    let symbol: String
    let color: Color
    let exercises: [DiscoverExercise]
    var id: String { language }

    static let all: [DiscoverExerciseGroup] = [
        DiscoverExerciseGroup(language: "Duits", symbol: "d.circle.fill", color: .red, exercises: [
            DiscoverExercise(title: "Duits", path: "du/"),
            DiscoverExercise(title: "Modale werkwoorden", path: "du/modale-werkwoorden/"),
            DiscoverExercise(title: "Derde naamval", path: "du/derde-naamval/"),
            DiscoverExercise(title: "Persoonlijke voornaamwoorden", path: "du/Persvnw/"),
            DiscoverExercise(title: "der/ein-groep", path: "du/der_ein-gruppe/"),
            DiscoverExercise(title: "Konjunktiv", path: "du/konjunktiv/"),
        ]),
        DiscoverExerciseGroup(language: "Engels", symbol: "e.circle.fill", color: .blue, exercises: [
            DiscoverExercise(title: "Engels", path: "en/"),
            DiscoverExercise(title: "Engelse woorden", path: "en/words/"),
        ]),
        DiscoverExerciseGroup(language: "Frans", symbol: "f.circle.fill", color: .indigo, exercises: [
            DiscoverExercise(title: "Frans", path: "fa/"),
            DiscoverExercise(title: "Imparfait", path: "fa/imperfait/"),
            DiscoverExercise(title: "Werkwoorden op -ir", path: "fa/ww-ir/"),
        ]),
        DiscoverExerciseGroup(language: "Latijn", symbol: "book.pages.fill", color: .brown, exercises: [
            DiscoverExercise(title: "Latijn", path: "la/"),
            DiscoverExercise(title: "Betrekkelijk voornaamwoord", path: "la/betr_vnw/"),
            DiscoverExercise(title: "Werkwoorden", path: "la/ww/"),
            DiscoverExercise(title: "Onregelmatige werkwoorden", path: "la/onregelmatige_ww/"),
            DiscoverExercise(title: "Stamtijden", path: "la/stamtijden/"),
            DiscoverExercise(title: "Blauwe kaart", path: "la/blauwe_kaart/"),
            DiscoverExercise(title: "Zelfstandige naamwoorden", path: "la/zn/"),
            DiscoverExercise(title: "Woorden (Vocabula)", path: "la/words/"),
            DiscoverExercise(title: "Catullus", path: "la/catullus/"),
        ]),
        DiscoverExerciseGroup(language: "Grieks", symbol: "building.columns.fill", color: .cyan, exercises: [
            DiscoverExercise(title: "Griekse aoristus", path: "aoristus/"),
        ]),
    ]
}

/// Horizontale rij glazen tegels per taal.
struct DiscoverExerciseSection: View {
    var body: some View {
        VStack(alignment: .leading, spacing: 18) {
            ForEach(DiscoverExerciseGroup.all) { group in
                VStack(alignment: .leading, spacing: 10) {
                    Label(group.language, systemImage: group.symbol)
                        .font(.system(.headline, design: .rounded))
                        .foregroundStyle(group.color)
                        .padding(.horizontal, 20)

                    ScrollView(.horizontal) {
                        GlassEffectContainer(spacing: 12) {
                            HStack(spacing: 12) {
                                ForEach(group.exercises) { exercise in
                                    NavigationLink(value: exercise) {
                                        DiscoverExerciseTile(exercise: exercise, group: group)
                                    }
                                    .buttonStyle(.plain)
                                }
                            }
                            .padding(.horizontal, 20)
                            .padding(.vertical, 4)
                        }
                    }
                    .scrollIndicators(.hidden)
                }
            }
        }
    }
}

private struct DiscoverExerciseTile: View {
    let exercise: DiscoverExercise
    let group: DiscoverExerciseGroup

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            Image(systemName: group.symbol)
                .font(.title2.weight(.semibold))
                .foregroundStyle(group.color)
            Spacer(minLength: 0)
            Text(exercise.title)
                .font(.system(.subheadline, design: .rounded).weight(.semibold))
                .foregroundStyle(.primary)
                .multilineTextAlignment(.leading)
                .lineLimit(3)
                .fixedSize(horizontal: false, vertical: true)
            Label("Offline", systemImage: "arrow.down.circle.fill")
                .font(.caption2.weight(.medium))
                .foregroundStyle(.secondary)
        }
        .padding(16)
        .frame(width: 150, alignment: .leading)
        .frame(minHeight: 130, alignment: .topLeading)
        .glassEffect(.regular.tint(group.color.opacity(0.16)).interactive(), in: .rect(cornerRadius: 26))
        .contentShape(.rect(cornerRadius: 26))
        .accessibilityElement(children: .combine)
        .accessibilityHint("Opent de oefening")
    }
}
