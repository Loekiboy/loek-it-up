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
                try? AVAudioSession.sharedInstance().setCategory(.ambient, options: .mixWithOthers)
                players[name] = try? AVAudioPlayer(contentsOf: url)
            }
            guard let player = players[name] else { return }
            player.volume = volume
            player.currentTime = 0
            player.play()
        }
    }

    // MARK: Uitspraak (werkt offline)

    private static let synthesizer = AVSpeechSynthesizer()

    static func speak(_ text: String, language: String) {
        synthesizer.stopSpeaking(at: .immediate)
        let utterance = AVSpeechUtterance(string: text)
        if let code = Languages.speechCode(for: language) {
            utterance.voice = AVSpeechSynthesisVoice(language: code)
        }
        utterance.rate = AVSpeechUtteranceDefaultSpeechRate * 0.9
        synthesizer.speak(utterance)
    }
}
