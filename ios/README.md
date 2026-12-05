# Loek it Up — iOS-app

Een SwiftUI-app die de website uit deze repository ingebouwd meeneemt.

## Hoe het werkt

- **Site in de app**: bij elke build kopieert `copy-web.sh` de site (index.html, app.js, css,
  fonts, de oefen-subsites du/fa/la/en/aoristus …) in de app. Wijzig je de site, dan neemt
  de volgende build die wijziging vanzelf mee. De app werkt daardoor ook offline.
- **Eigen adres `loekitup://app/`**: de site wordt door `LocalSchemeHandler.swift` geserveerd.
  Verzoeken naar `api/…` gaan door naar `https://loek.oerlemans.tv/loek-it-up/api/`, dus
  inloggen, cloud-sync, openbare lijsten en deellinks werken zoals op de site. De inlogcookie
  blijft native bewaard.
- **Native koppelingen** (`bridge.js` + `NativeBridge.swift`):
  - trillen (`triggerHaptic` / `navigator.vibrate`) → echte iPhone-haptics
  - `alert()`, `confirm()`, `prompt()` → iOS-meldingen
  - kopiëren naar klembord → `UIPasteboard`
  - `navigator.share` → iOS-deelmenu
  - deellinks wijzen naar de echte website, niet naar `loekitup://`
  - externe links openen in Safari (in de app); links naar loek.oerlemans.tv/loek-it-up blijven in de app
  - terugswipen vanaf de linkerrand (handig in de oefen-subsites)
- **Deep links**: `loekitup://share/<id>` opent een gedeelde lijst in de app.
- In de site is `html.ios-app` beschikbaar als je iets alleen in de app anders wilt stylen.

## Bouwen

1. Installeer **Xcode** (App Store) en kies het als ontwikkelmap:
   `sudo xcode-select -s /Applications/Xcode.app/Contents/Developer`
2. Open `ios/LoekItUp.xcodeproj`.
3. Kies bij *Signing & Capabilities* je eigen team (gratis Apple-ID werkt voor je eigen iPhone).
4. Kies een simulator of je iPhone en druk op ▶︎.

## Naar de App Store

Nodig: een betaald Apple Developer-account (€ 99/jaar). Daarna *Product → Archive* en uploaden
naar App Store Connect. Let op: Apple weigert apps die "alleen een website" zijn (richtlijn 4.2).
Offline werken, haptics en het deelmenu helpen; meer native onderdelen (meldingen/herinneringen
om te oefenen, een widget) maken de kans op goedkeuring groter.

## Bekende beperkingen

- Gegevens die alleen lokaal in Safari staan (zonder cloud-account) komen niet vanzelf mee naar
  de app; met inloggen + cloud-sync wel.
- Deellinks (`https://loek.oerlemans.tv/loek-it-up/?share=…`) openen nog in Safari, niet in de
  app. Daarvoor zijn *universal links* nodig (betaald account + bestand op de server).
