import SwiftUI

/// Glazen capsule bovenin met voortgangsbalk en tellers.
struct PracticeProgressCapsule: View {
    var done: Int
    var total: Int
    var correct: Int
    var wrong: Int
    var showsScore = true
    @Environment(\.loekAccent) private var accent

    /// 0…4: hoeveel kwarten van de sessie af zijn (voor een tikje per mijlpaal).
    private var quarter: Int { total == 0 ? 0 : min(4, done * 4 / total) }

    private var fraction: Double { total == 0 ? 0 : min(1, Double(done) / Double(total)) }

    var body: some View {
        HStack(spacing: 12) {
            GeometryReader { geo in
                ZStack(alignment: .leading) {
                    Capsule().fill(.primary.opacity(0.1))
                    Capsule()
                        .fill(LinearGradient(colors: [accent, Theme.loekYellow], startPoint: .leading, endPoint: .trailing))
                        .frame(width: max(8, geo.size.width * fraction))
                }
            }
            .frame(height: 10)
            .animation(.spring(response: 0.45, dampingFraction: 0.8), value: fraction)

            Text("\(done)/\(total)")
                .font(.system(.subheadline, design: .rounded).weight(.bold))
                .monospacedDigit()
                .contentTransition(.numericText())
                .animation(.snappy, value: done)

            if showsScore {
                HStack(spacing: 8) {
                    Label("\(correct)", systemImage: "checkmark")
                        .foregroundStyle(.green)
                    Label("\(wrong)", systemImage: "xmark")
                        .foregroundStyle(.red)
                }
                .labelStyle(PracticeCompactLabelStyle())
                .font(.system(.subheadline, design: .rounded).weight(.semibold))
                .monospacedDigit()
                .contentTransition(.numericText())
                .animation(.snappy, value: correct + wrong)
            }
        }
        .padding(.horizontal, 16)
        .padding(.vertical, 12)
        .glassEffect(.regular, in: .capsule)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("Voortgang \(done) van \(total)")
        .onChange(of: quarter) { old, new in
            // 25 %, 50 %, 75 %: een stevig tikje (100 % viert het resultatenscherm).
            if new > old && new < 4 { Feedback.impact(.rigid, intensity: 0.6 + 0.13 * Double(new)) }
        }
    }
}

struct PracticeCompactLabelStyle: LabelStyle {
    func makeBody(configuration: Configuration) -> some View {
        HStack(spacing: 3) {
            configuration.icon.imageScale(.small)
            configuration.title
        }
    }
}

/// Luidspreker-knop die het woord uitspreekt.
struct PracticeSpeakerButton: View {
    let text: String
    let language: String

    var body: some View {
        Button {
            Feedback.impact(.soft, intensity: 0.6)
            Feedback.speak(text, language: language)
        } label: {
            Image(systemName: "speaker.wave.2.fill")
                .font(.title3)
                .frame(width: 30, height: 30)
        }
        .buttonStyle(.glass)
        .buttonBorderShape(.circle)
        .accessibilityLabel("Uitspreken")
        .disabled(text.isEmpty)
    }
}

/// Glazen balk met speciale tekens (é, ß, ñ …) die achteraan het antwoord worden toegevoegd.
struct PracticeSpecialCharacterBar: View {
    let language: String
    @Binding var text: String

    var body: some View {
        let characters = Languages.specialCharacters(for: language)
        if !characters.isEmpty {
            ScrollView(.horizontal, showsIndicators: false) {
                GlassEffectContainer(spacing: 6) {
                    HStack(spacing: 6) {
                        ForEach(characters, id: \.self) { character in
                            Button {
                                text.append(character)
                                Feedback.tap()
                            } label: {
                                Text(character)
                                    .font(.system(.title3, design: .rounded).weight(.semibold))
                                    .frame(minWidth: 28)
                            }
                            .buttonStyle(.glass)
                            .accessibilityLabel("Voeg \(character) toe")
                        }
                    }
                    .padding(.horizontal, 4)
                }
            }
            .scrollClipDisabled()
        }
    }
}

/// Sluitknop (kruisje): stopt meteen, zonder bevestiging.
struct PracticeCloseButton: View {
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            Image(systemName: "xmark")
                .font(.headline)
                .frame(width: 30, height: 30)
        }
        .buttonStyle(.glass)
        .buttonBorderShape(.circle)
        .accessibilityLabel("Stoppen")
    }
}

/// Grote, vriendelijke tekst voor het woord dat je moet leren.
struct PracticeBigWord: View {
    let text: String
    var body: some View {
        Text(text)
            .font(.system(.largeTitle, design: .rounded).weight(.bold))
            .multilineTextAlignment(.center)
            .minimumScaleFactor(0.5)
            .lineLimit(4)
            .frame(maxWidth: .infinity)
            .textSelection(.enabled)
    }
}
