import AVFoundation
import SwiftUI
import UIKit

/// Trillen, geluidjes en uitspraak.
@MainActor
enum Feedback {

    // MARK: Trillen (haptics)

    /// Zelfde sleutel als de schakelaar "Trillen (haptics)" in het profiel.
    nonisolated static let hapticsKey = "hapticsEnabled"

    nonisolated static var hapticsEnabled: Bool {
        get { UserDefaults.standard.object(forKey: hapticsKey) as? Bool ?? true }
        set { UserDefaults.standard.set(newValue, forKey: hapticsKey) }
    }

    /// Gecachete generators: één keer aanmaken en `prepare()` houden de vertraging laag.
    private static var impactGenerators: [UIImpactFeedbackGenerator.FeedbackStyle: UIImpactFeedbackGenerator] = [:]
    private static let selectionGenerator = UISelectionFeedbackGenerator()
    private static let notificationGenerator = UINotificationFeedbackGenerator()
    private static var patternTask: Task<Void, Never>?

    private static func generator(_ style: UIImpactFeedbackGenerator.FeedbackStyle) -> UIImpactFeedbackGenerator {
        if let generator = impactGenerators[style] { return generator }
        let generator = UIImpactFeedbackGenerator(style: style)
        impactGenerators[style] = generator
        return generator
    }

    /// Maakt de trilmotor alvast klaar (bijv. bij het begin van een sleepgebaar).
    static func prepare() {
        guard hapticsEnabled else { return }
        generator(.light).prepare()
        generator(.medium).prepare()
        generator(.rigid).prepare()
        selectionGenerator.prepare()
        notificationGenerator.prepare()
    }

    /// Een tik met een bepaalde stijl en sterkte (0…1).
    static func impact(_ style: UIImpactFeedbackGenerator.FeedbackStyle, intensity: CGFloat = 1) {
        guard hapticsEnabled else { return }
        let generator = generator(style)
        generator.impactOccurred(intensity: max(0, min(1, intensity)))
        generator.prepare()
    }

    static func notify(_ type: UINotificationFeedbackGenerator.FeedbackType) {
        guard hapticsEnabled else { return }
        notificationGenerator.notificationOccurred(type)
        notificationGenerator.prepare()
    }

    /// Lichte tik: gewone knoppen, rijen, regel toevoegen.
    static func tap() { impact(.light) }
    /// Zachte tik: volgende vraag, rustige overgangen.
    static func soft() { impact(.soft, intensity: 0.8) }
    /// Stevige tik: start, stoppen, belangrijke knoppen.
    static func medium() { impact(.medium) }
    /// Zware klap: verwijderen, kaartje dat wegvliegt.
    static func heavy() { impact(.heavy) }
    /// Strakke "klik": kaartje omdraaien.
    static func snap() { impact(.rigid, intensity: 0.9) }
    /// Tikje van de aftelklok (laatste seconden).
    static func tick() { impact(.rigid, intensity: 0.55) }
    /// Keuzewissel: filters, kiezers, schakelaars, stappers.
    static func select() {
        guard hapticsEnabled else { return }
        selectionGenerator.selectionChanged()
        selectionGenerator.prepare()
    }
    static func success() { notify(.success) }
    static func warning() { notify(.warning) }
    static func error() { notify(.error) }

    static func correct() {
        success()
        Sound.play("correct", volume: 0.5)
    }
    static func wrong() { error() }
    static func complete() {
        success()
        Sound.play("confetti", volume: 0.6)
    }

    /// Feestelijk rimpeltje van oplopende tikjes, afgesloten met een succes-trilling.
    /// `strong` maakt het langer en steviger (hoog cijfer, badge).
    static func celebrate(strong: Bool = false) {
        guard hapticsEnabled else { return }
        let steps: [(UIImpactFeedbackGenerator.FeedbackStyle, CGFloat)] = strong
            ? [(.soft, 0.5), (.light, 0.7), (.medium, 0.85), (.rigid, 1), (.heavy, 1)]
            : [(.soft, 0.45), (.light, 0.65), (.medium, 0.85), (.rigid, 1)]
        play(steps, interval: strong ? 0.075 : 0.09) { success() }
    }

    /// Dubbele tik (match in de Koppelrace).
    static func doubleTap() {
        play([(.medium, 0.8), (.rigid, 1)], interval: 0.07)
    }

    /// Na synchroniseren of verversen: licht tikje als het lukte, waarschuwing als het misging.
    static func syncFinished(failed: Bool) {
        if failed { warning() } else { impact(.light, intensity: 0.7) }
    }

    /// Speelt een reeks tikjes af; een nieuwe reeks onderbreekt de vorige.
    private static func play(_ steps: [(UIImpactFeedbackGenerator.FeedbackStyle, CGFloat)],
                             interval: Double, then finish: (@MainActor () -> Void)? = nil) {
        guard hapticsEnabled else { return }
        patternTask?.cancel()
        for (style, _) in steps { generator(style).prepare() }
        patternTask = Task { @MainActor in
            for (index, step) in steps.enumerated() {
                if index > 0 { try? await Task.sleep(for: .seconds(interval)) }
                if Task.isCancelled { return }
                impact(step.0, intensity: step.1)
            }
            if let finish {
                try? await Task.sleep(for: .seconds(interval * 1.4))
                if !Task.isCancelled { finish() }
            }
        }
    }

    // MARK: Geluid

    @MainActor
    enum Sound {
        private static var players: [String: AVAudioPlayer] = [:]

        static var isEnabled: Bool {
            get { UserDefaults.standard.object(forKey: "soundsEnabled") as? Bool ?? true }
            set { UserDefaults.standard.set(newValue, forKey: "soundsEnabled") }
        }

        static func play(_ name: String, volume: Float) {
            guard isEnabled else { return }
            if players[name] == nil, let url = Bundle.main.url(forResource: name, withExtension: "mp3") {
                players[name] = try? AVAudioPlayer(contentsOf: url)
            }
            guard let player = players[name] else { return }
            // Geluidjes mogen andere audio niet onderbreken.
            if !synthesizer.isSpeaking {
                try? AVAudioSession.sharedInstance().setCategory(.ambient, options: .mixWithOthers)
            }
            player.volume = volume
            player.currentTime = 0
            player.play()
        }
    }

    // MARK: Uitspraak (werkt offline)

    private static let synthesizer = AVSpeechSynthesizer()

    /// Spreekt een woord uit in de juiste taal. Gebruikt de categorie `.playback`,
    /// zodat het ook klinkt als de iPhone op stil staat (zoals in andere leerapps).
    static func speak(_ text: String, language: String) {
        let trimmed = text.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty else { return }

        let session = AVAudioSession.sharedInstance()
        try? session.setCategory(.playback, mode: .spokenAudio, options: [.duckOthers])
        try? session.setActive(true)

        if synthesizer.isSpeaking { synthesizer.stopSpeaking(at: .immediate) }
        let utterance = AVSpeechUtterance(string: trimmed)
        utterance.voice = voice(for: language)
        utterance.rate = AVSpeechUtteranceDefaultSpeechRate * 0.9
        utterance.volume = 1
        synthesizer.speak(utterance)
    }

    /// Beste beschikbare stem voor de taal (verbeterde/premium stem als die is gedownload).
    private static func voice(for language: String) -> AVSpeechSynthesisVoice? {
        guard let code = Languages.speechCode(for: language) else {
            return AVSpeechSynthesisVoice(language: AVSpeechSynthesisVoice.currentLanguageCode())
        }
        let prefix = String(code.prefix(2))
        let candidates = AVSpeechSynthesisVoice.speechVoices().filter { $0.language.hasPrefix(prefix) }
        return candidates.first { $0.language == code && $0.quality != .default }
            ?? candidates.first { $0.language == code }
            ?? candidates.max { $0.quality.rawValue < $1.quality.rawValue }
            ?? AVSpeechSynthesisVoice(language: code)
    }
}

// MARK: - SwiftUI

extension View {
    /// Als `.sensoryFeedback`, maar alleen als "Trillen (haptics)" aan staat.
    func haptic<T: Equatable>(_ feedback: SensoryFeedback, trigger: T) -> some View {
        sensoryFeedback(feedback, trigger: trigger) { _, _ in Feedback.hapticsEnabled }
    }

    /// Als `.sensoryFeedback` met een voorwaarde, en alleen als "Trillen (haptics)" aan staat.
    func haptic<T: Equatable>(_ feedback: SensoryFeedback, trigger: T,
                              condition: @escaping (T, T) -> Bool) -> some View {
        sensoryFeedback(feedback, trigger: trigger) { old, new in
            Feedback.hapticsEnabled && condition(old, new)
        }
    }
}
