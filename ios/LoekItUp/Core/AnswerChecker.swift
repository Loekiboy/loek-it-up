import Foundation

/// Controleert antwoorden met precies dezelfde regels als de website
/// (`normalizeAnswer` en `checkAnswer` in app.js).
struct AnswerChecker {
    var settings: StudySettings

    func isCorrect(_ userAnswer: String, expected: String) -> Bool {
        let user = normalize(userAnswer)
        if user.isEmpty { return false }

        // 1. Gewoon gelijk
        if user == normalize(expected) { return true }

        // 2. "sb"/"sth" (somebody/something) mag je weglaten
        if expected.range(of: #"\b(sb|sth)\b"#, options: .regularExpression) != nil {
            if stripSomebody(user) == stripSomebody(normalize(expected)) { return true }
        }

        // 3. Meerdere goede antwoorden gescheiden door "/"
        if settings.acceptSlashAnswers && expected.contains("/") {
            let parts = expected.split(separator: "/").map { normalize(String($0)) }
            if parts.contains(user) { return true }
        }

        // 4. Kleine typfout (Levenshtein 1 bij ≤ 7 tekens, anders 2)
        if settings.allowMinorTypos && isMinorTypo(userAnswer, expected) { return true }

        return false
    }

    /// Goed zonder de kleine-typfouten-regel (om "bijna goed" van "helemaal goed" te onderscheiden).
    func isExactlyCorrect(_ userAnswer: String, expected: String) -> Bool {
        var strict = settings
        strict.allowMinorTypos = false
        return AnswerChecker(settings: strict).isCorrect(userAnswer, expected: expected)
    }

    func normalize(_ answer: String) -> String {
        var s = answer.trimmingCharacters(in: .whitespacesAndNewlines)
        s = s.replacingOccurrences(of: "œ", with: "oe").replacingOccurrences(of: "Œ", with: "OE")
        if !settings.caseSensitive { s = s.lowercased() }
        if settings.strictDiacritics {
            s = Self.normalizeQuotes(s)
        } else {
            s = Self.normalizeQuotes(s).replacingOccurrences(of: "ˆ", with: "^")
            s = s.decomposedStringWithCanonicalMapping.unicodeScalars
                .filter { !(0x0300...0x036F).contains($0.value) }
                .reduce(into: "") { $0.unicodeScalars.append($1) }
            s.removeAll { "\"'`^".contains($0) }
        }
        if settings.ignoreParentheses {
            s = s.replacingOccurrences(of: #"\([^)]*\)"#, with: "", options: .regularExpression)
                .trimmingCharacters(in: .whitespaces)
        }
        if settings.ignorePunctuation {
            s = s.replacingOccurrences(of: "[.,?!¿¡;:]", with: "", options: .regularExpression)
            s = Self.collapseSpaces(s)
        }
        return s
    }

    private static func normalizeQuotes(_ s: String) -> String {
        var s = s
        for q in ["’", "‘", "`", "´"] { s = s.replacingOccurrences(of: q, with: "'") }
        for q in ["“", "”"] { s = s.replacingOccurrences(of: q, with: "\"") }
        return s
    }

    private static func collapseSpaces(_ s: String) -> String {
        s.replacingOccurrences(of: #"\s+"#, with: " ", options: .regularExpression)
            .trimmingCharacters(in: .whitespaces)
    }

    private func stripSomebody(_ s: String) -> String {
        Self.collapseSpaces(
            s.replacingOccurrences(of: #"\b(sb|sth)\b"#, with: "", options: .regularExpression)
                .replacingOccurrences(of: "/", with: " ")
        )
    }

    private func isMinorTypo(_ a: String, _ b: String) -> Bool {
        let x = Array(Self.similarityForm(a)), y = Array(Self.similarityForm(b))
        if x.isEmpty || y.isEmpty { return false }
        let maxLen = max(x.count, y.count)
        return Self.levenshtein(x, y) <= (maxLen <= 7 ? 1 : 2)
    }

    static func similarityForm(_ s: String) -> String {
        let folded = s.lowercased().folding(options: .diacriticInsensitive, locale: nil)
        return collapseSpaces(folded.replacingOccurrences(of: "[^a-z0-9]+", with: " ", options: .regularExpression))
    }

    static func levenshtein(_ a: [Character], _ b: [Character]) -> Int {
        if a.isEmpty { return b.count }
        if b.isEmpty { return a.count }
        var previous = Array(0...b.count)
        for i in 1...a.count {
            var current = [i] + Array(repeating: 0, count: b.count)
            for j in 1...b.count {
                current[j] = min(previous[j] + 1, current[j - 1] + 1,
                                 previous[j - 1] + (a[i - 1] == b[j - 1] ? 0 : 1))
            }
            previous = current
        }
        return previous[b.count]
    }

    /// Gelijkenis 0…1 (voor het kiezen van lastige afleiders bij meerkeuze).
    static func similarity(_ a: String, _ b: String) -> Double {
        let x = Array(a.lowercased()), y = Array(b.lowercased())
        let maxLen = max(x.count, y.count)
        guard maxLen > 0 else { return 1 }
        return 1 - Double(levenshtein(x, y)) / Double(maxLen)
    }
}
