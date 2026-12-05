import Foundation
import Network
import Observation

/// De centrale opslag van de app.
///
/// - Alles staat lokaal (Application Support), dus de app werkt volledig offline.
/// - Ben je ingelogd, dan worden wijzigingen naar de server gestuurd zodra er
///   internet is. Lijsten die op de website zijn gemaakt komen andersom binnen.
@MainActor
@Observable
final class LoekStore {
    // MARK: Status

    private(set) var lists: [WordList] = []
    private(set) var user: APIClient.User?
    private(set) var isOnline = true
    private(set) var isSyncing = false
    private(set) var lastSyncError: String?
    private(set) var lastSyncDate: Date?

    /// Lijsten die lokaal zijn verwijderd en nog van de server af moeten.
    private var pendingDeletes: Set<String> = []

    private let api = APIClient.shared
    private let monitor = NWPathMonitor()
    private var syncTask: Task<Void, Never>?
    private var debounceTask: Task<Void, Never>?

    private static var folder: URL {
        let url = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
            .appendingPathComponent("LoekItUp", isDirectory: true)
        try? FileManager.default.createDirectory(at: url, withIntermediateDirectories: true)
        return url
    }
    private static var listsFile: URL { folder.appendingPathComponent("lists.json") }
    private static var stateFile: URL { folder.appendingPathComponent("sync-state.json") }

    private struct SyncState: Codable {
        var user: APIClient.User?
        var pendingDeletes: Set<String>
        var lastSyncDate: Date?
    }

    init() {
        load()
        monitor.pathUpdateHandler = { [weak self] path in
            Task { @MainActor in
                guard let self else { return }
                let wasOnline = self.isOnline
                self.isOnline = path.status == .satisfied
                if self.isOnline && !wasOnline { self.sync() }
            }
        }
        monitor.start(queue: DispatchQueue(label: "loek.network"))
    }

    // MARK: Lijsten bewerken

    func list(withID id: String) -> WordList? { lists.first { $0.id == id } }

    /// Nieuwe of gewijzigde lijst opslaan.
    func save(_ list: WordList) {
        var list = list
        list.updatedAt = .now
        list.needsSync = true
        if let index = lists.firstIndex(where: { $0.id == list.id }) {
            lists[index] = list
        } else {
            lists.insert(list, at: 0)
        }
        persist()
        scheduleSync()
    }

    func delete(_ list: WordList) {
        lists.removeAll { $0.id == list.id }
        if list.syncedAt != nil { pendingDeletes.insert(list.id) }
        persist()
        scheduleSync()
    }

    /// Verwerk de antwoorden van een oefensessie in de woordstatistieken.
    func record(_ result: SessionResult, in listID: String) {
        guard var list = list(withID: listID) else { return }
        for item in result.items {
            guard let index = list.words.firstIndex(where: { $0.id == item.word.id }) else { continue }
            list.words[index].stats.correct += item.correct
            list.words[index].stats.wrong += item.wrong
        }
        list.lastStudied = .now
        save(list)
    }

    /// Een lijst van iemand anders (openbaar of gedeeld) als eigen kopie bewaren.
    @discardableResult
    func importCopy(of source: WordList) -> WordList {
        if let existing = lists.first(where: {
            $0.title == source.title && $0.langFrom == source.langFrom && $0.langTo == source.langTo
                && $0.words.count == source.words.count
        }) {
            return existing
        }
        var copy = WordList(title: source.title, langFrom: source.langFrom, langTo: source.langTo,
                            subject: source.subject, icon: source.icon, isPublic: false,
                            words: source.words.map { Word(term: $0.term, definition: $0.definition) })
        copy.needsSync = true
        save(copy)
        return copy
    }

    // MARK: Account

    func login(email: String, password: String, createAccount: Bool) async throws {
        let user = createAccount
            ? try await api.signup(email: email, password: password)
            : try await api.login(email: email, password: password)
        self.user = user
        persistState()
        await syncNow()
    }

    func logout() async {
        try? await api.logout()
        user = nil
        pendingDeletes = []
        // Lijsten blijven op het toestel staan, maar gelden weer als "nog niet gesynchroniseerd".
        for index in lists.indices {
            lists[index].syncedAt = nil
            lists[index].needsSync = true
        }
        persist()
    }

    /// Controleer bij het opstarten of de inlogcookie nog geldig is.
    func refreshSession() async {
        guard isOnline else { return }
        do {
            let current = try await api.currentUser()
            if current != user {
                user = current
                persistState()
            }
            if current != nil { await syncNow() }
        } catch {
            // Offline of server onbereikbaar: gewoon lokaal verder werken.
        }
    }

    // MARK: Synchroniseren

    func sync() {
        guard syncTask == nil else { return }
        syncTask = Task { await syncNow(); syncTask = nil }
    }

    private func scheduleSync() {
        debounceTask?.cancel()
        debounceTask = Task {
            try? await Task.sleep(for: .seconds(2))
            guard !Task.isCancelled else { return }
            sync()
        }
    }

    /// Haalt de lijsten van de server op en voegt ze samen met de lokale.
    ///
    /// Regels: lokale wijzigingen die nog niet verstuurd zijn winnen; verder is de
    /// server leidend. Een lijst die eerder gesynchroniseerd was maar niet meer
    /// op de server staat, is elders verwijderd en verdwijnt hier ook.
    func syncNow() async {
        guard user != nil, isOnline, !isSyncing else { return }
        isSyncing = true
        defer { isSyncing = false }

        do {
            for id in pendingDeletes {
                try? await api.delete(listID: id)
                pendingDeletes.remove(id)
            }

            let remote = try await api.fetchLists()
            let remoteByID = Dictionary(remote.map { ($0.id, $0) }, uniquingKeysWith: { a, _ in a })
            var merged: [WordList] = []

            for local in lists {
                if let server = remoteByID[local.id] {
                    merged.append(local.needsSync ? local : server)
                } else if local.syncedAt == nil || local.needsSync {
                    merged.append(local) // nieuw op dit toestel
                }
                // anders: elders verwijderd
            }
            let localIDs = Set(lists.map(\.id))
            merged.append(contentsOf: remote.filter { !localIDs.contains($0.id) && !pendingDeletes.contains($0.id) })

            // Nog niet verstuurde wijzigingen uploaden.
            for index in merged.indices where merged[index].needsSync {
                let uploaded = try await api.save(merged[index])
                var updated = merged[index]
                updated.id = uploaded.id // de server kan een nieuw id geven
                updated.needsSync = false
                updated.syncedAt = .now
                merged[index] = updated
            }

            // Wijzigingen die tijdens het synchroniseren lokaal zijn gedaan niet kwijtraken.
            for local in lists where local.needsSync {
                if let index = merged.firstIndex(where: { $0.id == local.id }), local.updatedAt > merged[index].updatedAt {
                    merged[index] = local
                }
            }

            lists = merged.sorted { ($0.lastStudied ?? $0.updatedAt) > ($1.lastStudied ?? $1.updatedAt) }
            lastSyncDate = .now
            lastSyncError = nil
            persist()
        } catch let error as APIClient.APIError where error.isUnauthorized {
            user = nil
            lastSyncError = String(localized: "Je bent uitgelogd. Log opnieuw in om te synchroniseren.")
            persistState()
        } catch {
            lastSyncError = error.localizedDescription
        }
    }

    // MARK: Opslaan op het toestel

    private func load() {
        let decoder = JSONDecoder()
        decoder.dateDecodingStrategy = .iso8601
        if let data = try? Data(contentsOf: Self.listsFile),
           let saved = try? decoder.decode([WordList].self, from: data) {
            lists = saved
        } else {
            lists = SampleData.starterLists
        }
        if let data = try? Data(contentsOf: Self.stateFile),
           let state = try? decoder.decode(SyncState.self, from: data) {
            user = state.user
            pendingDeletes = state.pendingDeletes
            lastSyncDate = state.lastSyncDate
        }
    }

    private func persist() {
        let encoder = JSONEncoder()
        encoder.dateEncodingStrategy = .iso8601
        if let data = try? encoder.encode(lists) {
            try? data.write(to: Self.listsFile, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
        }
        persistState()
    }

    private func persistState() {
        let encoder = JSONEncoder()
        encoder.dateEncodingStrategy = .iso8601
        let state = SyncState(user: user, pendingDeletes: pendingDeletes, lastSyncDate: lastSyncDate)
        if let data = try? encoder.encode(state) {
            try? data.write(to: Self.stateFile, options: .atomic)
        }
    }
}

enum SampleData {
    /// Een voorbeeldlijst zodat de app bij de eerste start niet leeg is.
    static var starterLists: [WordList] {
        var sample = WordList(title: "Voorbeeld: dieren", langFrom: "Nederlands", langTo: "Engels", subject: "engels",
                     icon: "fa-flag-usa", isPublic: false, words: [
                        Word(term: "de hond", definition: "the dog"),
                        Word(term: "de kat", definition: "the cat"),
                        Word(term: "het paard", definition: "the horse"),
                        Word(term: "de vogel", definition: "the bird"),
                        Word(term: "de vis", definition: "the fish"),
                        Word(term: "de koe", definition: "the cow"),
                     ])
        sample.needsSync = false // pas uploaden als je hem aanpast
        return [sample]
    }
}
