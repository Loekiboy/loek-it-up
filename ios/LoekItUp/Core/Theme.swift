import SwiftUI

/// Ontwerpbasis: Loek-geel, crème achtergrond en Liquid Glass-kaarten.
enum Theme {
    /// Het geel van Loek (#FDC204).
    static let loekYellow = Color(red: 0.992, green: 0.761, blue: 0.016)
    /// Achtergrond: crème (licht) / bijna zwart (donker), zelfde als de site.
    static let background = Color("LaunchBackground")

    static let accentPresets: [String] = ["#FFD93D", "#FF6B6B", "#4ECDC4", "#95E1D3", "#A8E6CF", "#FFB6B9", "#9DABE1", "#FFA07A"]

    static let cardRadius: CGFloat = 26
    static let smallRadius: CGFloat = 18
}

extension Color {
    init(hex: String) {
        var value: UInt64 = 0
        Scanner(string: hex.trimmingCharacters(in: CharacterSet(charactersIn: "#"))).scanHexInt64(&value)
        self.init(red: Double((value >> 16) & 0xFF) / 255,
                  green: Double((value >> 8) & 0xFF) / 255,
                  blue: Double(value & 0xFF) / 255)
    }
}

/// Gekozen accentkleur (Instellingen), standaard het geel van de site.
struct AccentColorKey: EnvironmentKey {
    static let defaultValue: Color = Color(hex: "#FFD93D")
}

extension EnvironmentValues {
    var loekAccent: Color {
        get { self[AccentColorKey.self] }
        set { self[AccentColorKey.self] = newValue }
    }
}

extension View {
    /// Kaart van Liquid Glass met afgeronde hoeken.
    func glassCard(cornerRadius: CGFloat = Theme.cardRadius, tint: Color? = nil, interactive: Bool = false) -> some View {
        self
            .padding(18)
            .frame(maxWidth: .infinity, alignment: .leading)
            .glassEffect(.regular.tint(tint).interactive(interactive), in: .rect(cornerRadius: cornerRadius))
    }

    /// Standaard schermachtergrond (crème met een zachte gele gloed bovenin).
    func loekBackground() -> some View {
        background {
            ZStack(alignment: .top) {
                Theme.background
                LinearGradient(colors: [Theme.loekYellow.opacity(0.28), .clear], startPoint: .top, endPoint: .center)
                    .frame(height: 420)
            }
            .ignoresSafeArea()
        }
    }
}

/// Het Loek-logo in een glazen cirkel.
struct LoekAvatar: View {
    var size: CGFloat = 44
    var body: some View {
        Image("Loek")
            .resizable()
            .scaledToFit()
            .padding(size * 0.14)
            .frame(width: size, height: size)
            .glassEffect(.regular.tint(Theme.loekYellow.opacity(0.35)), in: .circle)
            .accessibilityLabel("Loek")
    }
}

/// Icoon + kleur van een vak in een klein glazen rondje.
struct SubjectBadge: View {
    let subject: Subject
    var size: CGFloat = 40
    var body: some View {
        Image(systemName: subject.symbol)
            .font(.system(size: size * 0.42, weight: .semibold))
            .foregroundStyle(subject.color)
            .frame(width: size, height: size)
            .glassEffect(.regular.tint(subject.color.opacity(0.18)), in: .circle)
    }
}

/// Voortgangsring.
struct ProgressRing: View {
    var progress: Double
    var lineWidth: CGFloat = 6
    var tint: Color = Theme.loekYellow
    var body: some View {
        ZStack {
            Circle().stroke(tint.opacity(0.2), lineWidth: lineWidth)
            Circle()
                .trim(from: 0, to: max(0.001, min(1, progress)))
                .stroke(tint, style: StrokeStyle(lineWidth: lineWidth, lineCap: .round))
                .rotationEffect(.degrees(-90))
        }
        .animation(.smooth, value: progress)
    }
}
