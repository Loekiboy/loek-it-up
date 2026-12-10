# Loek it Up voor Pebble — ontwerp en protocol

Dit document is de afspraak tussen de drie delen van de app:

| Deel | Waar | Taal |
|---|---|---|
| Horloge-app | `pebble/src/c/` | C (Pebble SDK 4.x, alle platforms) |
| Telefoon-deel (PebbleKit JS) | `pebble/src/pkjs/index.js` | JavaScript (ES5, geen modules nodig) |
| Instellingenpagina | `pebble/config/index.html` | Eén zelfstandig HTML-bestand, gehost op `https://loek.oerlemans.tv/loek-it-up/pebble/config/` |

Platforms: `aplite`, `basalt`, `chalk` (rond), `diorite`, `emery`, `flint`, `gabbro` (rond, groot).
Taal van alle tekst in de app: Nederlands.

## Huisstijl

- Loek-geel `#FFD93D` (Pebble: `GColorIcterine` / `GColorYellow`), oranje `#FF8C42` (`GColorChromeYellow`/`GColorOrange`),
  donkertekst `#2D2A26` (`GColorBlack`), goed `#4CAF50` (`GColorIslamicGreen`/`GColorGreen`), fout `#E53935` (`GColorRed`/`GColorFolly`).
- Zwart-wit (aplite, diorite, flint): zwarte tekst op wit, kaartjes met dikke zwarte rand; geen grijs dither-gedoe.
- Gebruiker kan een **accentkleur** kiezen (instelling `Accent`, 0xRRGGBB). Op kleur-horloges: `GColorFromHEX`.

## Server-API (al aanwezig)

Basis: `https://loek.oerlemans.tv/loek-it-up/api/?action=<naam>`. Body JSON, header `Content-Type: application/json`.
Ingelogde verzoeken sturen header `X-Loek-Token: <64 hex>` (geen cookies).

- `POST login` `{email, password, token: true}` → `{user:{id,email}, token}`; fout → `{error}` met 4xx.
- `POST signup` `{email, password, token: true}` → idem.
- `POST logout` (met token-header) → token vervalt.
- `GET lists` → `{lists:[List]}`; 401 = token ongeldig → uitloggen.
- `POST list_save` met volledige lijst → `{list}`. Zonder `id` = nieuwe lijst. **Let op:** overschrijft alle velden,
  dus altijd het hele object sturen (title, lang_from, lang_to, subject, icon, words, is_public, search_text,
  status, progress_pct, total_correct, total_wrong, last_studied).
- `GET public_search&q=…` → `{lists:[List]}` (max 20, met words).
- List: `{id, title, lang_from, lang_to, subject, icon, words:[{id, term, definition, stats:{correct,wrong}}], is_public, status, progress_pct, total_correct, total_wrong, last_studied, created_at, updated_at}`.
  Woorden kunnen `id` of `stats` missen: behandel als `{correct:0, wrong:0}`.

Voortgangsregels (zelfde als de site, `app.js` `calculateListProgress`):
- woord *beheerst* als `correct >= 5` en `correct/(correct+wrong) >= 0.8`; *nieuw* als `correct+wrong == 0`; anders *bezig*.
- `progress_pct = round(beheerst / totaal * 100)`; status `completed` als alles beheerst, `in_progress` als iets bezig/beheerst
  of `last_studied` gezet is, anders `not_started`. `search_text` = alle `term definition` met spatie, max 2000 tekens.

## AppMessage-protocol

Alle `messageKeys` (in `pebble/package.json`, deze volgorde):

```
Type, Index, Count, ListId, Text, Status, Known,
Direction, Shuffle, Vibrate, ReminderHour, ReminderMinute, Accent, Total
```

### Telefoon → horloge (`Type`)

| Type | Naam | Velden |
|---|---|---|
| 1 | `LISTS` | `Index` = startindex, `Count` = totaal aantal lijsten, `Text` = records. Meerdere berichten tot alle lijsten binnen zijn. `Count` 0 = geen lijsten. |
| 2 | `WORDS` | `ListId`, `Index` = startindex van dit stuk, `Count` = totaal aantal woorden, `Text` = records. |
| 3 | `STATUS` | `Status`: 0 = ok (gesynchroniseerd), 1 = niet ingelogd, 2 = offline (cache gebruikt), 3 = bezig met laden; optioneel `Text` = korte melding (≤ 60 bytes). |
| 4 | `SETTINGS` | `Direction` (0 woord→vertaling, 1 vertaling→woord, 2 door elkaar), `Shuffle` 0/1, `Vibrate` 0/1, `ReminderHour` (-1 = uit, 0–23), `ReminderMinute` 0–59, `Accent` 0xRRGGBB. |
| 5 | `ERROR` | `Text` = melding (≤ 60 bytes), optioneel `ListId`. |

Records in `Text`: velden gescheiden door `\x1f` (unit separator), records door `\x1e` (record separator). Een stuk is maximaal
**900 bytes** UTF-8 (past ook in de kleine aplite-inbox). Een record wordt nooit over twee berichten gesplitst.

- Lijst-record: `id \x1f titel \x1f ondertitel \x1f aantalWoorden \x1f voortgangPct \x1f vanTaal \x1f naarTaal`
  - titel ≤ 40 bytes, ondertitel ≤ 32 bytes (bijv. `24 woorden · 40%` wordt door het horloge zelf gemaakt; ondertitel is
    `Engels → Nederlands` of afgekort), talen ≤ 16 bytes.
- Woord-record: `term \x1f definitie \x1f goed \x1f fout`
  - term en definitie elk ≤ 100 bytes (aplite: ≤ 60), UTF-8-veilig afgekapt met `…`.
  - Volgorde = volgorde waarin het horloge ze opslaat; de **index** (startindex + positie) is het woordnummer dat het horloge
    terugstuurt. De telefoon onthoudt per `ListId` welke woord-id bij welke index hoort (snapshot op het moment van versturen).
  - Maximaal aantal woorden per lijst naar het horloge: aplite 150, overige 500 (telefoon kapt af; `Count` = verstuurd aantal).
- Telefoon stuurt berichten **na elkaar** (volgende pas na ACK), bij NACK tot 3× opnieuw met 300 ms pauze.

Lijstvolgorde: alleen lijsten waarvan de id in `loek_shown` staat worden gestuurd (whitelist); volgorde uit `loek_order`,
daarna laatst geoefend eerst, dan nieuwste.

### Horloge → telefoon (`Type`)

| Type | Naam | Velden |
|---|---|---|
| 10 | `GET_LISTS` | — (bij start en bij "vernieuwen") |
| 11 | `GET_WORDS` | `ListId` |
| 12 | `RESULT` | `ListId`, `Index` = woordnummer, `Known` 1 = ken ik / 0 = nog niet / -1 = "ken ik" ongedaan maken / -2 = "nog niet" ongedaan maken |
| 14 | `SET_PREFS` | `Direction`, `Shuffle` (gewijzigd in het lijstmenu op het horloge; telefoon bewaart ze) |
| 13 | `SESSION_END` | `ListId`, `Count` = aantal geoefende kaartjes, `Total` = aantal goed |

Het horloge stuurt `RESULT`s in een eigen wachtrij (niet laten vallen als de outbox bezet is) en `SESSION_END` als het
eindscherm verschijnt of de gebruiker halverwege terug gaat.

## Gedrag telefoon (PebbleKit JS)

- `localStorage`: `loek_token`, `loek_email`, `loek_settings` (JSON), `loek_shown` (whitelist: array lijst-ids die op het
  horloge staan, standaard `[]` = niets), `loek_order` (array lijst-ids, optioneel), `loek_local` (lokale lijsten zonder
  account: array volledige lijst-objecten in serverformaat `{id, title, lang_from, lang_to, subject, icon, words:[{id,term,definition,stats}], last_studied, created_at}`,
  ids beginnen met `local-`), `loek_lists` (cache van de laatste `lists`-respons), `loek_pending` (nog niet opgeslagen
  resultaten: `{listId: {wordId: {c: n, w: n}}, …}` + `lastStudied` per lijst).
- `ready`: stuur `SETTINGS`, dan `STATUS` 3, dan lijsten uit cache (direct), haal vers op, stuur opnieuw als iets veranderde,
  stuur `STATUS` 0 (of 2 bij netwerkfout). Probeer openstaande `loek_pending` te versturen.
  Niets in `loek_shown` (of geen lijsten) maar wel ingelogd: `LISTS` met `Count` 0 + `STATUS` 0 (horloge toont "voeg lijsten toe").
  Zonder token: als er lokale lijsten zijn, stuur die (gefilterd op shown) + `STATUS` 0; zonder lokale lijsten `LISTS` Count 0 +
  `STATUS` 1. Een 401 wist het token maar niet `loek_local`/`loek_shown`.
- Lokale lijsten doen overal mee als gewone lijsten (lijsten sturen, `GET_WORDS`, sortering), ook als je ingelogd bent.
  `RESULT`/`SESSION_END` voor een `local-`-lijst werkt stats/`last_studied` direct bij in `loek_local` (undo ook, nooit < 0);
  geen server-opslag en geen `loek_pending`.
- Migratie: zodra er een token is (na `webviewclosed` of bij `ready`) en `loek_local` niet leeg is, wordt elke lokale lijst
  geüpload met `list_save` (zonder id, `is_public:false`, alle velden incl. stats/voortgang/last_studied). Gelukt: lijst uit
  `loek_local`, en de `local-…`-id vervangen door de server-id in `loek_shown`, `loek_order` en de index→woord-snapshot; daarna
  lijsten opnieuw ophalen en sturen. Mislukt: blijft lokaal, later opnieuw. Een vlag voorkomt dubbele uploads bij gelijktijdige starts.
- `RESULT`: tel op in `loek_pending` én in de cache (zodat woorden opnieuw ophalen meteen de nieuwe stats geeft).
  Opslaan naar server: 4 s na het laatste resultaat of meteen bij `SESSION_END`. Opslaan = eerst `lists` vers ophalen,
  de lijst zoeken, deltas per woord-id optellen bij de verse stats, voortgang opnieuw berekenen, `last_studied` = nu,
  `list_save` met het hele object. Gelukt → pending voor die lijst leegmaken. 401 → uitloggen. Mislukt → bewaren, later opnieuw.
- Woorden zonder `id` in de serverlijst: woord-index als sleutel gebruiken (`#<index>`), alleen als de lijst niet veranderd is.
- `showConfiguration`: `Pebble.openURL(CONFIG_URL + '#' + encodeURIComponent(JSON.stringify(state)))` met
  `state = {token, email, settings, shown, order, platform, version, local}` met
  `local = [{id, title, lang_from, lang_to, count, pct}]` (samenvatting zonder woorden, `pct` = beheerst-percentage). Gebruik `return_to` niet zelf; de pagina regelt dat.
- `webviewclosed`: `e.response` is JSON (of leeg = geannuleerd). Velden: `{token, email, settings, shown, order, changed, addLocal, removeLocal}`.
  `addLocal` = nieuwe volledige lokale lijsten (met words, ids `local-…`) → toevoegen aan `loek_local` (dedupe op id);
  `removeLocal` = ids → uit `loek_local`, `loek_shown` en `loek_order` halen. `shown`/`order` opslaan. Daarna `SETTINGS` sturen,
  migratie starten (als ingelogd), lijsten opnieuw ophalen en sturen.
- Standaard-instellingen: Direction 0, Shuffle 1, Vibrate 1, ReminderHour -1, ReminderMinute 0, Accent 0xFFD93D.

## Instellingenpagina

Eén HTML-bestand, geen externe scripts/fonts (CSP: alleen eigen domein). Mobiel, Loek-huisstijl (geel/crème, ronde
kaarten), licht en donker (`prefers-color-scheme`). Leest de state uit `location.hash`. Terugsturen:
`(query-param return_to || 'pebblejs://close#') + encodeURIComponent(JSON.stringify(result))`.
API-aanroepen naar `../../api/?action=…` (zelfde domein) met `X-Loek-Token`.

Onderdelen:
1. **Account** — inloggen / account maken (e-mail + wachtwoord, `token:true`), daarna "Ingelogd als …" + uitloggen.
2. **Mijn lijsten** — alle eigen lijsten (account én lokale uit `state.local`) met aantal woorden en voortgangsbalk,
   schakelaar "Op horloge" (whitelist `shown`: standaard uit), omhoog/omlaag voor volgorde, zoekveld om te filteren. "Vernieuwen".
3. **Lijsten zoeken** — openbare lijsten zoeken (`public_search`), resultaat uitklappen om woorden te zien, knop
   "Toevoegen" (ingelogd: `list_save` zonder id, `is_public:false`, stats op 0, status `not_started`; zonder account: lokale
   lijst via `addLocal`). Toegevoegd = meteen in Mijn lijsten.
4. **Nieuwe lijst** — titel, taal van/naar, woorden plakken (één per regel: `woord = vertaling`, `woord<TAB>vertaling`,
   `woord - vertaling` of `woord;vertaling`), live voorbeeld met aantal, opslaan via `list_save` (zonder account: lokale lijst via `addLocal`).
5. **Oefenen op je horloge** — richting, schudden, trillen, dagelijkse herinnering (uit / tijd), accentkleur
   (8 rondjes: `#FFD93D #FF6B6B #4ECDC4 #95E1D3 #A8E6CF #FFB6B9 #9DABE1 #FFA07A`; verborgen op zwart-wit-platforms).
6. Vaste knop onderaan: **Opslaan op horloge**.

## Horloge-app

Schermen:
1. **Start / lijsten** — `MenuLayer`. Kop met "Loek it Up" en status (laden / offline / bijgewerkt). Eerste rij: "Vandaag"
   met aantal geoefende kaartjes vandaag en reeks (dagen op rij), opgeslagen in `persist`. Daarna de lijsten
   (titel + `24 woorden · 40%`). Lege staten: niet ingelogd → uitleg "Open de Pebble-app op je telefoon → Loek it Up →
   Instellingen en log in"; geen lijsten → "Voeg lijsten toe via de instellingen op je telefoon"; geen verbinding en geen
   cache → "Telefoon niet bereikbaar". Laatst geoefende lijst bovenaan gemarkeerd.
2. **Lijstmenu** (na kiezen van een lijst) — "Woordkaartjes", "Moeilijke woorden" (alleen als er bezig/foute woorden
   zijn), "Woordenlijst", "Richting: …" (wisselt ter plekke), "Schudden: aan/uit". Woorden worden geladen met een
   voortgangsindicator; time-out 8 s → foutmelding of cache.
3. **Woordkaartjes** — groot kaartje midden op het scherm, voortgangsbalkje + "5/24" bovenaan.
   Voorkant: taal-label klein, woord groot (lettergrootte past zich aan aan de lengte). SELECT (of UP/DOWN) = omdraaien
   met een flip-animatie. Achterkant: vertaling groot, woord klein erboven. Dan UP = "Ken ik" (groen ✓),
   DOWN = "Nog niet" (rood ✗), met duidelijke knop-hints rechts (getekend, ook op ronde schermen goed). Kaartje schuift
   weg naar boven (goed) of beneden (fout). Korte trilling bij fout (als Vibrate aan). Na de laatste kaart
   volgt het eindscherm, dat "Fouten oefenen" aanbiedt. Lang SELECT op een kaartje = vorige kaart terug (ongedaan maken).
4. **Eindscherm** — score groot (`18/24`), percentage-ring (kleur) of balk (z/w), een passende Loek-zin
   ("Super gedaan!", "Goed bezig!", "Blijven oefenen!"), menu: "Fouten oefenen (6)", "Opnieuw", "Klaar". Dubbele trilling.
5. **Woordenlijst** — `MenuLayer` met term als titel, vertaling als subtitel en een bolletje voor beheersing
   (nieuw/bezig/beheerst). SELECT → detailscherm (`ScrollLayer`) met term, vertaling en "5× goed · 1× fout".
6. **Herinnering** — `wakeup`-API, dagelijks op `ReminderHour:ReminderMinute` (opnieuw plannen na elke wakeup en bij
   wijziging). Bij opstarten door wakeup: trillen en kaart "Tijd voor je woordjes!" met knop naar de laatst geoefende lijst.

Opslag op het horloge (`persist`, ≤ 4 KB totaal, ≤ 256 bytes per sleutel): instellingen, vandaag-teller + reeks,
laatst geoefende lijst-id, en een cache van de lijst-records (zodat het startscherm direct iets toont).
Geheugen: aplite heeft ±24 KB; woorden en strings dynamisch alloceren en netjes vrijgeven bij het laden van een andere lijst.
