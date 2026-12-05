# Loek it Up — iOS-app

Een echte, native iOS-app in SwiftUI met het Liquid Glass-ontwerp van iOS 26.
Werkt volledig offline; met een account synchroniseren je lijsten met de website.

## Wat zit erin

| Tabblad | Inhoud |
|---|---|
| **Vandaag** | Dagdoel, reeks (streak), XP, verder waar je was, herhalen |
| **Lijsten** | Je woordenlijsten per vak, maken/bewerken/plakken uit tekst, delen |
| **Ontdek** | Grammatica-oefeningen (offline ingebouwd) en openbare lijsten |
| **Ik** | Statistieken, badges, account, instellingen, feedback |
| **Zoeken** | Zoeken in je lijsten, woorden en openbare lijsten |

Oefenmodi zoals op de site: **Leren**, **Typen**, **Woordkaartjes**, **Toets**, **Koppelrace** en **Noodstop**,
met dezelfde antwoordregels (/-alternatieven, haakjes, leestekens, accenten, kleine typfouten).

## Offline en synchroniseren

- Alles staat op het toestel (`Application Support/LoekItUp/`). Oefenen, lijsten maken en
  de grammatica-oefeningen werken zonder internet.
- Ingelogd? Wijzigingen gaan naar `https://loek.oerlemans.tv/loek-it-up/api/` zodra er weer
  internet is. Niet-verstuurde lokale wijzigingen winnen; verder is de server leidend.
- Delen en openbare lijsten zoeken hebben internet nodig.

## Projectindeling

```
ios/
├── LoekItUp.xcodeproj
├── copy-web.sh                 # kopieert de grammatica-subsites in de app (build-stap)
└── LoekItUp/
    ├── AppIcon.icon            # app-icoon voor Icon Composer (lagen: boekje, hoofd, gezicht)
    ├── Assets.xcassets         # opstartlogo, kleuren, Loek-logo (vector)
    ├── App/                    # app-start, opstartscherm, tabbladen, deep links
    ├── Core/                   # model, opslag + sync, API, antwoordcontrole, XP/badges
    ├── Screens/                # Lists, Practice, Discover, Profile
    ├── ExerciseWebView.swift   # toont de ingebouwde grammatica-oefeningen
    └── Resources/              # geluidjes
```

## App-icoon (Icon Composer)

`LoekItUp/AppIcon.icon` is een Icon Composer-bestand met drie lagen (SVG) zodat iOS 26 het
icoon in licht, donker, getint en "clear" kan tonen. Openen en aanpassen: dubbelklik het in
Finder (opent in Icon Composer, onderdeel van Xcode 26). Xcode gebruikt het automatisch als
app-icoon. Het opstartscherm toont hetzelfde icoon.

## Bouwen

1. Installeer **Xcode 26.1 of nieuwer** (App Store) en zet het als ontwikkelmap:
   `sudo xcode-select -s /Applications/Xcode.app/Contents/Developer`
2. Open `ios/LoekItUp.xcodeproj`, kies bij *Signing & Capabilities* je team.
3. Kies een iPhone (simulator of echt toestel met iOS 26.1+) en druk op ▶︎.

## Deep links

- `loekitup://share/<id>` opent een gedeelde lijst.
- Deellinks `https://loek.oerlemans.tv/loek-it-up/?share=…` openen nog in Safari. Om ze in de app
  te openen zijn *universal links* nodig (betaald Apple-account + `apple-app-site-association` op de server).
