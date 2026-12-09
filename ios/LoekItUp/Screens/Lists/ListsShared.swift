import SwiftUI

/// Navigatie naar de detailpagina van een lijst (gedeeld door Vandaag, Lijsten en Zoeken).
struct ListsRoute: Hashable {
    let listID: String
}

/// Een verzoek om te gaan oefenen (voor `.sheet(item:)`).
struct ListsPracticeRequest: Identifiable {
    let id = UUID()
    let listID: String
    var wordIDs: [String] = []
    let mode: StudyMode
    /// Verder gaan met de opgeslagen sessie (dezelfde woorden waar je gebleven was).
    var resume: Bool = false
    /// Meteen starten met deze instellingen, zonder instellingenscherm (bijv. "Oefen je fouten opnieuw").
    var settings: StudySettings? = nil
}

/// Laatst gekozen oefenmodus per lijst, bewaard als JSON in `@AppStorage`.
enum ListsLastMode {
    static let storageKey = "lastModeByList"

    static func decode(_ raw: String) -> [String: StudyMode] {
        guard let data = raw.data(using: .utf8),
              let dict = try? JSONDecoder().decode([String: StudyMode].self, from: data) else { return [:] }
        return dict
    }

    static func encode(_ dict: [String: StudyMode]) -> String {
        guard let data = try? JSONEncoder().encode(dict), let raw = String(data: data, encoding: .utf8) else { return "{}" }
        return raw
    }

    static func updating(_ raw: String, listID: String, mode: StudyMode) -> String {
        var dict = decode(raw)
        dict[listID] = mode
        return encode(dict)
    }
}

/// Kleuren en teksten die op meerdere lijstschermen terugkomen.
enum ListsStyle {
    static func masteryColor(_ mastery: Word.Mastery) -> Color {
        switch mastery {
        case .new: .gray
        case .learning: .orange
        case .mastered: .green
        }
    }

    static func masteryTitle(_ mastery: Word.Mastery) -> String {
        switch mastery {
        case .new: String(localized: "Nieuw")
        case .learning: String(localized: "Bezig")
        case .mastered: String(localized: "Geleerd")
        }
    }

    static func statusTitle(_ status: WordList.Status) -> String {
        switch status {
        case .notStarted: String(localized: "Nieuw")
        case .inProgress: String(localized: "Bezig")
        case .completed: String(localized: "Klaar")
        }
    }

    static func statusColor(_ status: WordList.Status) -> Color {
        switch status {
        case .notStarted: .blue
        case .inProgress: .orange
        case .completed: .green
        }
    }

    static func wordCount(_ count: Int) -> String {
        count == 1 ? String(localized: "1 woord") : String(localized: "\(count) woorden")
    }

    /// "Oefen je 3 fouten opnieuw".
    static func retryMistakesTitle(_ count: Int) -> String {
        count == 1 ? String(localized: "Oefen je fout opnieuw") : String(localized: "Oefen je \(count) fouten opnieuw")
    }

    /// Moeilijk woord: minstens twee keer fout en minstens zo vaak fout als goed.
    static func isDifficult(_ word: Word) -> Bool {
        word.stats.wrong >= 2 && word.stats.wrong >= word.stats.correct
    }

    static func languages(_ list: WordList) -> String {
        "\(Languages.displayName(list.langFrom)) → \(Languages.displayName(list.langTo))"
    }

    static let headline = Font.system(.title3, design: .rounded, weight: .bold)
}

/// Dunne voortgangsbalk.
struct ListsProgressBar: View {
    var progress: Double
    var tint: Color = Theme.loekYellow

    var body: some View {
        GeometryReader { proxy in
            ZStack(alignment: .leading) {
                Capsule().fill(tint.opacity(0.2))
                Capsule().fill(tint)
                    .frame(width: max(6, proxy.size.width * min(1, max(0, progress))))
            }
        }
        .frame(height: 6)
        .animation(.smooth, value: progress)
        .accessibilityElement()
        .accessibilityLabel("Voortgang")
        .accessibilityValue("\(Int((progress * 100).rounded())) procent")
    }
}

/// Klein statuslabel: Nieuw / Bezig / Klaar.
struct ListsStatusPill: View {
    let status: WordList.Status

    var body: some View {
        Text(ListsStyle.statusTitle(status))
            .font(.caption.weight(.semibold))
            .foregroundStyle(ListsStyle.statusColor(status))
            .padding(.horizontal, 8)
            .padding(.vertical, 3)
            .background(ListsStyle.statusColor(status).opacity(0.15), in: .capsule)
    }
}

/// Een lijst als glazen kaart (Lijsten-tab en zoekresultaten).
struct ListsRowCard: View {
    let list: WordList

    var body: some View {
        HStack(alignment: .top, spacing: 14) {
            SubjectBadge(subject: list.subjectInfo, size: 44)
            VStack(alignment: .leading, spacing: 6) {
                Text(list.title)
                    .font(.system(.headline, design: .rounded))
                    .foregroundStyle(.primary)
                    .multilineTextAlignment(.leading)
                Text("\(ListsStyle.languages(list)) · \(ListsStyle.wordCount(list.words.count))")
                    .font(.subheadline)
                    .foregroundStyle(.secondary)
                HStack(spacing: 10) {
                    ListsProgressBar(progress: list.progress, tint: list.subjectInfo.color)
                    Text("\(list.progressPct)%")
                        .font(.caption.monospacedDigit())
                        .foregroundStyle(.secondary)
                        .contentTransition(.numericText())
                    ListsStatusPill(status: list.status)
                }
                .padding(.top, 2)
            }
        }
        .glassCard(tint: list.subjectInfo.color.opacity(0.06), interactive: true)
        // iPad met trackpad/muis: kaart licht op onder de aanwijzer.
        .contentShape(.hoverEffect, .rect(cornerRadius: Theme.cardRadius))
        .hoverEffect(.highlight)
        .accessibilityElement(children: .combine)
    }
}

/// Klein "✓ 5  ✗ 2" naast een woord: hoe vaak het goed en fout ging. Niets als het nooit geoefend is.
struct ListsWordStatsLabel: View {
    let stats: WordStats

    var body: some View {
        if stats.total > 0 {
            HStack(spacing: 6) {
                HStack(spacing: 2) {
                    Image(systemName: "checkmark")
                    Text("\(stats.correct)")
                }
                .foregroundStyle(.green)
                HStack(spacing: 2) {
                    Image(systemName: "xmark")
                    Text("\(stats.wrong)")
                }
                .foregroundStyle(stats.wrong > 0 ? Color.red : Color.secondary)
            }
            .font(.caption.weight(.semibold).monospacedDigit())
            .imageScale(.small)
            .lineLimit(1)
            .fixedSize()
            .accessibilityElement(children: .ignore)
            .accessibilityLabel(Text("\(stats.correct) keer goed, \(stats.wrong) keer fout"))
        }
    }
}
