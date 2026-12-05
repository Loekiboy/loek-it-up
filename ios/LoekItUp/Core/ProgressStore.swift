import Foundation
import Observation

/// XP, reeksen (streaks), badges en herhaalplanning — zelfde regels als de website.
@MainActor
@Observable
final class ProgressStore {
    struct SessionLog: Codable, Hashable {
        var date: String
        var mode: StudyMode
        var correct: Int
        var wrong: Int
        var xp: Int
    }

    struct Data: Codable {
        var streak = 0
        var longestStreak = 0
        var lastStudyDate: String?
        var totalXp = 0
        var totalCorrect = 0
        var totalWrong = 0
        var totalSessions = 0
        var dailyGoal = 20
        var todayWords = 0
        var todayDate: String?
        var weeklyActivity: [String: Int] = [:]
        var achievements: [String] = []
        var sessionHistory: [SessionLog] = []
    }

    /// Herhaalplanning per woord (SM-2-achtig, zoals `srsData` op de site).
    struct ReviewState: Codable, Hashable {
        var interval = 1
        var easeFactor = 2.5
        var repetitions = 0
        var nextReview: String
    }

    struct Achievement: Identifiable, Hashable {
        let id: String
        let title: String
        let detail: String
        let symbol: String
    }

    private(set) var data = Data()
    private(set) var reviews: [String: ReviewState] = [:]
    /// Badges die net zijn behaald (om te vieren op het resultatenscherm).
    private(set) var newlyUnlocked: [Achievement] = []

    init() { load() }

    var todayProgress: Double {
        guard data.todayDate == Self.today else { return 0 }
        return min(1, Double(data.todayWords) / Double(max(1, data.dailyGoal)))
    }

    var todayWords: Int { data.todayDate == Self.today ? data.todayWords : 0 }

    /// Reeks die nog telt (gisteren of vandaag geoefend).
    var currentStreak: Int {
        guard let last = data.lastStudyDate else { return 0 }
        return (last == Self.today || last == Self.yesterday) ? data.streak : 0
    }

    func setDailyGoal(_ goal: Int) {
        data.dailyGoal = max(5, goal)
        save()
    }

    /// Activiteit van de laatste 7 dagen (oudste eerst).
    var lastSevenDays: [(date: Date, count: Int)] {
        (0..<7).reversed().map { offset in
            let date = Calendar.current.date(byAdding: .day, value: -offset, to: .now)!
            return (date, data.weeklyActivity[Self.dayString(date)] ?? 0)
        }
    }

    // MARK: Sessie afronden

    /// Verwerkt een afgeronde sessie: XP, reeks, dagdoel, badges en herhaalplanning.
    @discardableResult
    func finish(_ result: SessionResult) -> Int {
        let today = Self.today
        let streakBefore = currentStreak

        // Reeks
        if data.lastStudyDate != today {
            data.streak = data.lastStudyDate == Self.yesterday ? data.streak + 1 : 1
            data.lastStudyDate = today
        }
        data.longestStreak = max(data.longestStreak, data.streak)

        // XP (bonus bij een reeks van 3 of 7 dagen)
        let multiplier = streakBefore >= 7 ? 1.5 : streakBefore >= 3 ? 1.2 : 1.0
        let xp = Int((Double(result.correct * result.mode.xpPerCorrect) * multiplier).rounded())
        data.totalXp += xp
        data.totalCorrect += result.correct
        data.totalWrong += result.wrong
        data.totalSessions += 1

        // Dagdoel en activiteit
        if data.todayDate != today { data.todayDate = today; data.todayWords = 0 }
        let practiced = result.items.count
        data.todayWords += practiced
        data.weeklyActivity[today, default: 0] += practiced
        let cutoff = Self.dayString(Calendar.current.date(byAdding: .day, value: -14, to: .now)!)
        data.weeklyActivity = data.weeklyActivity.filter { $0.key >= cutoff }

        data.sessionHistory.append(SessionLog(date: today, mode: result.mode, correct: result.correct,
                                              wrong: result.wrong, xp: xp))
        data.sessionHistory = Array(data.sessionHistory.suffix(50))

        // Herhaalplanning
        for item in result.items where item.correct + item.wrong > 0 {
            updateReview(for: item.word.id, correct: item.wrong == 0)
        }

        checkAchievements()
        save()
        return xp
    }

    private func updateReview(for wordID: String, correct: Bool) {
        var state = reviews[wordID] ?? ReviewState(nextReview: Self.today)
        if correct {
            state.repetitions += 1
            state.interval = state.repetitions == 1 ? 1 : state.repetitions == 2 ? 3
                : Int((Double(state.interval) * state.easeFactor).rounded())
            state.easeFactor = max(1.3, state.easeFactor + 0.1)
        } else {
            state.repetitions = 0
            state.interval = 1
            state.easeFactor = max(1.3, state.easeFactor - 0.2)
        }
        state.nextReview = Self.dayString(Calendar.current.date(byAdding: .day, value: state.interval, to: .now)!)
        reviews[wordID] = state
    }

    /// Woorden die vandaag herhaald moeten worden.
    func dueWords(in list: WordList) -> [Word] {
        list.words.filter { word in
            guard let state = reviews[word.id] else { return false }
            return state.nextReview <= Self.today
        }
    }

    // MARK: Badges

    static let allAchievements: [Achievement] = [
        Achievement(id: "first_session", title: String(localized: "Eerste sessie"), detail: String(localized: "Je eerste oefensessie afgerond"), symbol: "star.fill"),
        Achievement(id: "streak_3", title: String(localized: "3 dagen op rij"), detail: String(localized: "Drie dagen achter elkaar geoefend"), symbol: "flame.fill"),
        Achievement(id: "streak_7", title: String(localized: "Weekstrijder"), detail: String(localized: "Zeven dagen achter elkaar geoefend"), symbol: "flame.circle.fill"),
        Achievement(id: "streak_30", title: String(localized: "Maandkampioen"), detail: String(localized: "Dertig dagen achter elkaar"), symbol: "crown.fill"),
        Achievement(id: "xp_100", title: String(localized: "100 XP"), detail: String(localized: "Verdien 100 XP"), symbol: "bolt.fill"),
        Achievement(id: "xp_1000", title: String(localized: "1000 XP"), detail: String(localized: "Verdien 1000 XP"), symbol: "bolt.circle.fill"),
        Achievement(id: "xp_5000", title: String(localized: "5000 XP"), detail: String(localized: "Verdien 5000 XP"), symbol: "bolt.shield.fill"),
        Achievement(id: "correct_50", title: String(localized: "50 goed"), detail: String(localized: "50 antwoorden goed"), symbol: "checkmark.circle.fill"),
        Achievement(id: "correct_500", title: String(localized: "500 goed"), detail: String(localized: "500 antwoorden goed"), symbol: "checkmark.seal.fill"),
        Achievement(id: "correct_2000", title: String(localized: "2000 goed"), detail: String(localized: "2000 antwoorden goed"), symbol: "rosette"),
        Achievement(id: "sessions_10", title: String(localized: "10 sessies"), detail: String(localized: "Tien keer geoefend"), symbol: "10.circle.fill"),
        Achievement(id: "sessions_50", title: String(localized: "50 sessies"), detail: String(localized: "Vijftig keer geoefend"), symbol: "50.circle.fill"),
        Achievement(id: "daily_goal", title: String(localized: "Dagdoel gehaald"), detail: String(localized: "Je dagdoel bereikt"), symbol: "target"),
    ]

    private func checkAchievements() {
        let d = data
        let earned: [String: Bool] = [
            "first_session": d.totalSessions >= 1,
            "streak_3": d.streak >= 3, "streak_7": d.streak >= 7, "streak_30": d.streak >= 30,
            "xp_100": d.totalXp >= 100, "xp_1000": d.totalXp >= 1000, "xp_5000": d.totalXp >= 5000,
            "correct_50": d.totalCorrect >= 50, "correct_500": d.totalCorrect >= 500, "correct_2000": d.totalCorrect >= 2000,
            "sessions_10": d.totalSessions >= 10, "sessions_50": d.totalSessions >= 50,
            "daily_goal": d.todayWords >= d.dailyGoal,
        ]
        newlyUnlocked = Self.allAchievements.filter { earned[$0.id] == true && !data.achievements.contains($0.id) }
        data.achievements.append(contentsOf: newlyUnlocked.map(\.id))
    }

    func clearNewlyUnlocked() { newlyUnlocked = [] }

    // MARK: Datums (UTC, zoals de site)

    static func dayString(_ date: Date) -> String {
        let f = DateFormatter()
        f.calendar = Calendar(identifier: .gregorian)
        f.locale = Locale(identifier: "en_US_POSIX")
        f.timeZone = TimeZone(identifier: "UTC")
        f.dateFormat = "yyyy-MM-dd"
        return f.string(from: date)
    }

    static var today: String { dayString(.now) }
    static var yesterday: String { dayString(Calendar.current.date(byAdding: .day, value: -1, to: .now)!) }

    // MARK: Opslaan

    private static var file: URL {
        let folder = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
            .appendingPathComponent("LoekItUp", isDirectory: true)
        try? FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
        return folder.appendingPathComponent("progress.json")
    }

    private struct Saved: Codable { var data: Data; var reviews: [String: ReviewState] }

    private func load() {
        guard let raw = try? Foundation.Data(contentsOf: Self.file),
              let saved = try? JSONDecoder().decode(Saved.self, from: raw) else { return }
        data = saved.data
        reviews = saved.reviews
    }

    private func save() {
        if let raw = try? JSONEncoder().encode(Saved(data: data, reviews: reviews)) {
            try? raw.write(to: Self.file, options: .atomic)
        }
    }
}
