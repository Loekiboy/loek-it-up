import Foundation

/// Een stukje tekst van een antwoord; `isDifferent` = hier zit het verschil (fout, extra of ontbrekend).
struct AnswerDiffSegment: Equatable {
    var text: String
    var isDifferent: Bool
}

/// Letter-voor-letter vergelijking van een gegeven en een verwacht antwoord.
/// Vergelijkt op dezelfde manier als `AnswerChecker.normalize` (hoofdletters, accenten, leestekens,
/// haakjes), maar toont de originele tekst. Alleen de verschillen zijn gemarkeerd.
struct AnswerDiff: Equatable {
    /// Wat de gebruiker typte; gemarkeerd = fout of te veel.
    var given: [AnswerDiffSegment]
    /// Het goede antwoord; gemarkeerd = ontbrekend of anders dan getypt.
    var expected: [AnswerDiffSegment]
    /// Het volledige verwachte antwoord (met alle "/"-alternatieven).
    var expectedFull: String
    /// `true` als `expected` maar één van de "/"-alternatieven is.
    var usesAlternative: Bool

    var isIdentical: Bool {
        !given.contains { $0.isDifferent } && !expected.contains { $0.isDifferent }
    }

    static func compare(given: String, expected: String, settings: StudySettings) -> AnswerDiff {
        let givenText = given.trimmingCharacters(in: .whitespacesAndNewlines)
        let expectedText = expected.trimmingCharacters(in: .whitespacesAndNewlines)

        var candidates = [expectedText]
        if settings.acceptSlashAnswers && expectedText.contains("/") {
            for part in expectedText.split(separator: "/") {
                let trimmed = part.trimmingCharacters(in: .whitespaces)
                if !trimmed.isEmpty { candidates.append(trimmed) }
            }
        }

        var best = align(givenText, candidates[0], settings: settings)
        var bestIndex = 0
        for index in candidates.indices.dropFirst() {
            let result = align(givenText, candidates[index], settings: settings)
            if result.cost < best.cost {
                best = result
                bestIndex = index
            }
        }

        return AnswerDiff(
            given: segments(Array(givenText), flags: best.givenFlags),
            expected: segments(Array(candidates[bestIndex]), flags: best.expectedFlags),
            expectedFull: expectedText,
            usesAlternative: bestIndex != 0
        )
    }

    // MARK: Uitlijnen (LCS)

    private struct Alignment {
        var givenFlags: [Bool]
        var expectedFlags: [Bool]
        var cost: Int
    }

    private static func align(_ given: String, _ expected: String, settings: StudySettings) -> Alignment {
        let g = keys(for: Array(given), settings: settings)
        let e = keys(for: Array(expected), settings: settings)

        // Alleen tekens die meetellen (key != nil) doen mee aan de uitlijning.
        let gi = g.indices.filter { g[$0] != nil }
        let ei = e.indices.filter { e[$0] != nil }
        let n = gi.count, m = ei.count

        var table = Array(repeating: Array(repeating: 0, count: m + 1), count: n + 1)
        if n > 0 && m > 0 {
            for i in 1...n {
                for j in 1...m {
                    if g[gi[i - 1]] == e[ei[j - 1]] {
                        table[i][j] = table[i - 1][j - 1] + 1
                    } else {
                        table[i][j] = max(table[i - 1][j], table[i][j - 1])
                    }
                }
            }
        }

        var givenFlags = Array(repeating: false, count: g.count)
        var expectedFlags = Array(repeating: false, count: e.count)
        for index in gi { givenFlags[index] = true }
        for index in ei { expectedFlags[index] = true }

        var i = n, j = m
        while i > 0 && j > 0 {
            if g[gi[i - 1]] == e[ei[j - 1]] {
                givenFlags[gi[i - 1]] = false
                expectedFlags[ei[j - 1]] = false
                i -= 1
                j -= 1
            } else if table[i - 1][j] >= table[i][j - 1] {
                i -= 1
            } else {
                j -= 1
            }
        }

        let cost = givenFlags.filter { $0 }.count + expectedFlags.filter { $0 }.count
        return Alignment(givenFlags: givenFlags, expectedFlags: expectedFlags, cost: cost)
    }

    // MARK: Vergelijkingssleutel per teken

    /// Per teken de sleutel waarmee vergeleken wordt; `nil` = telt niet mee (leesteken, haakjes, aanhalingsteken).
    private static func keys(for characters: [Character], settings: StudySettings) -> [String?] {
        var ignored = Array(repeating: false, count: characters.count)
        if settings.ignoreParentheses {
            var index = 0
            while index < characters.count {
                if characters[index] == "(",
                   let close = characters[index...].firstIndex(of: ")") {
                    for k in index...close { ignored[k] = true }
                    index = close + 1
                } else {
                    index += 1
                }
            }
        }
        return characters.indices.map { ignored[$0] ? nil : key(for: characters[$0], settings: settings) }
    }

    private static func key(for character: Character, settings: StudySettings) -> String? {
        if character.isWhitespace { return " " }
        var s = String(character)
        s = s.replacingOccurrences(of: "œ", with: "oe").replacingOccurrences(of: "Œ", with: "OE")
        if !settings.caseSensitive { s = s.lowercased() }

        if settings.strictDiacritics {
            for q in ["’", "‘", "`", "´"] where s == q { s = "'" }
            for q in ["“", "”"] where s == q { s = "\"" }
        } else {
            s = s.folding(options: .diacriticInsensitive, locale: nil)
            if s.count == 1, let c = s.first, "\"'`^ˆ´’‘“”".contains(c) { return nil }
        }

        if settings.ignorePunctuation, s.count == 1, let c = s.first, ".,?!¿¡;:".contains(c) { return nil }
        return s.isEmpty ? nil : s
    }

    // MARK: Segmenten

    /// Voegt opeenvolgende tekens met dezelfde markering samen tot stukjes.
    private static func segments(_ characters: [Character], flags: [Bool]) -> [AnswerDiffSegment] {
        var result: [AnswerDiffSegment] = []
        for (index, character) in characters.enumerated() {
            let different = flags[index]
            if let last = result.last, last.isDifferent == different {
                result[result.count - 1].text.append(character)
            } else {
                result.append(AnswerDiffSegment(text: String(character), isDifferent: different))
            }
        }
        return result
    }
}
