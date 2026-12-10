# Loek it Up voor Pebble

Oefen je Loek it Up-woordjes op je pols. De app haalt je lijsten via je telefoon op en laat je
ze oefenen met woordkaartjes:

- **Startscherm**: "Vandaag" (kaartjes van vandaag en je reeks in dagen) en al je lijsten met
  voortgang. De laatst geoefende lijst staat bovenaan. Lang SELECT = vernieuwen.
- **Lijstmenu**: Woordkaartjes, Moeilijke woorden (niet beheerst en minstens 1× fout),
  Woordenlijst, Richting (eerst het woord / eerst de vertaling / door elkaar) en Schudden.
- **Woordkaartjes**: SELECT (of UP/DOWN) draait het kaartje om. Daarna UP = ken ik,
  DOWN = nog niet. Lang SELECT = vorige kaart terug (ongedaan maken).
- **Eindscherm**: score, Loek-zin en "Fouten oefenen", "Opnieuw" of "Klaar".
- **Herinnering**: dagelijks op het tijdstip uit de instellingen.

Resultaten gaan via de telefoon naar je account op loek.oerlemans.tv, net als op de site.
Hoe horloge, telefoon en instellingenpagina samenwerken staat in [SPEC.md](SPEC.md).

## Bouwen

Je hebt de Pebble SDK nodig via `pebble-tool`. Die draait op Linux, macOS of Windows via WSL:

```sh
uv tool install pebble-tool
pebble sdk install latest
cd pebble
pebble build
```

Het resultaat is `build/pebble.pbw`.

Platforms: basalt, chalk, diorite, emery, flint en gabbro. **Aplite** (Pebble Classic en Steel)
zit er niet in, want dat platform heeft maar 24 KB voor code én geheugen. Met deze app blijft
daar te weinig over om woorden te laden.

## Installeren op je horloge

- Via de ontwikkelaarsverbinding van de Pebble-app op je telefoon:
  `pebble install --phone <ip-adres-van-je-telefoon>`
- Of open `build/pebble.pbw` op je telefoon met de Pebble-app.
- In de emulator: `pebble install --emulator basalt` (of chalk, emery, …).

## Instellingenpagina

De instellingen (inloggen, lijsten kiezen, herinnering, kleur) staan op
`pebble/config/index.html`. Die zet je online met de gewone deploy:

```sh
node deploy.mjs
```

Alleen `pebble/config/` gaat online. De rest van de map `pebble/` blijft lokaal.
