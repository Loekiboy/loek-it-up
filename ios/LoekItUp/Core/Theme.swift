import SwiftUI

/// Ontwerpbasis: Loek-geel, crème achtergrond en Liquid Glass-kaarten.
enum Theme {
    static let defaultAccentHex = "#FFD93D"

    /// De accentkleur die de gebruiker koos (standaard Loek-geel). Overal in de app
    /// wordt deze kleur gebruikt; bij een andere keuze wordt de interface opnieuw opgebouwd.
    static var loekYellow: Color { Color(hex: accentHex) }
    static var accentHex: String { UserDefaults.standard.string(forKey: "accentColor") ?? defaultAccentHex }

    /// Iets donkerdere tint van de accentkleur (voor de neus van Loek).
    static var accentShade: Color { Color(hex: accentHex).mix(with: .black, by: 0.12) }
    /// Achtergrond: crème (licht) / bijna zwart (donker), zelfde als de site.
    static let background = Color("LaunchBackground")

    static let accentPresets: [String] = ["#FFD93D", "#FF6B6B", "#4ECDC4", "#95E1D3", "#A8E6CF", "#FFB6B9", "#9DABE1", "#FFA07A"]

    static let cardRadius: CGFloat = 26
    static let smallRadius: CGFloat = 18

    /// iPad: maximale breedte van lees- en lijstinhoud (Vandaag, Lijsten, Zoeken, Ik, detailpagina).
    /// Op iPhone is het scherm smaller, dus daar verandert er niets.
    static let readableWidth: CGFloat = 760
    /// iPad: maximale breedte van de oefenschermen (vraag, kaartjes, resultaat).
    static let practiceWidth: CGFloat = 700
    /// iPad: maximale breedte voor rasters met veel tegels (Koppelrace).
    static let wideContentWidth: CGFloat = 960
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

    /// Centreert de inhoud met een maximale breedte, zodat die op een groot iPad-scherm niet
    /// van rand tot rand loopt. Op iPhone (smaller dan `maxWidth`) verandert er niets.
    func readableWidth(_ maxWidth: CGFloat = Theme.readableWidth) -> some View {
        frame(maxWidth: maxWidth)
            .frame(maxWidth: .infinity)
    }

    /// Voor een `List`: houdt de rijen in een gecentreerde kolom van maximaal `maxWidth` breed,
    /// terwijl de lijst zelf (scrollen, achtergrond) de hele breedte houdt. Voegt alleen extra
    /// veilige ruimte opzij toe als het venster breder is, dus op iPhone verandert er niets.
    func readableListMargins(_ maxWidth: CGFloat = Theme.readableWidth) -> some View {
        modifier(ReadableListMargins(maxWidth: maxWidth))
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

private struct ReadableListMargins: ViewModifier {
    let maxWidth: CGFloat
    @State private var width: CGFloat = 0

    func body(content: Content) -> some View {
        content
            .safeAreaPadding(.horizontal, max(0, (width - maxWidth) / 2))
            .onGeometryChange(for: CGFloat.self) { proxy in
                proxy.size.width
            } action: { newWidth in
                width = newWidth
            }
    }
}

/// Het Loek-logo in een glazen cirkel.
struct LoekAvatar: View {
    var size: CGFloat = 44
    var body: some View {
        LoekLogo()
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

/// Het Loek-logo, opgebouwd uit lagen zodat het hoofd de accentkleur krijgt.
struct LoekLogo: View {
    var body: some View {
        ZStack {
            Image("LoekPage").resizable()
            Image("LoekBodyFill").resizable().foregroundStyle(Theme.loekYellow)
            Image("LoekBodyStroke").resizable()
            Image("LoekNose").resizable().foregroundStyle(Theme.accentShade)
            Image("LoekFace").resizable()
        }
        .aspectRatio(176.0 / 208.0, contentMode: .fit)
        .accessibilityHidden(true)
    }
}

/// Het app-icoon (afgeronde tegel met Loek) in de huidige accentkleur.
struct LoekIconTile: View {
    var size: CGFloat = 180
    var body: some View {
        ZStack {
            RoundedRectangle(cornerRadius: size * 0.2237, style: .continuous)
                .fill(LinearGradient(colors: [Theme.loekYellow.mix(with: .white, by: 0.82),
                                              Theme.loekYellow.mix(with: .white, by: 0.6)],
                                     startPoint: .top, endPoint: .bottom))
            LoekLogo()
                .frame(height: size * 0.83)
                .offset(x: size * 0.004, y: size * 0.01)
        }
        .frame(width: size, height: size)
    }
}
