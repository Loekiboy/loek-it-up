import AVFoundation
import UIKit

/// Trillen, geluidjes en uitspraak.
@MainActor
enum Feedback {
    static func tap() { UIImpactFeedbackGenerator(style: .light).impactOccurred() }
    static func select() { UISelectionFeedbackGenerator().selectionChanged() }
    static func correct() {
        UINotificationFeedbackGenerator().notificationOccurred(.success)
        Sound.play("correct", volume: 0.5)
    }
    static func wrong() { UINotificationFeedbackGenerator().notificationOccurred(.error) }
    static func complete() {
        UINotificationFeedbackGenerator().notificationOccurred(.success)
        Sound.play("confetti", volume: 0.6)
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
