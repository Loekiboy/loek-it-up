# "In this town" – Loek-it-up TikTok: onderzoek + sceneplan

Status: **concept ter goedkeuring**. Er is nog niets gebouwd of gedownload.

---

## 1. Wat het origineel precies is (zelf bekeken)

- **Bron:** @larpniverse, 13-11-2026, "While they are out partying🪩 #roblox #inthistown #fyp"
- **Bereik:** 16,6M likes, 235K reacties, 3,4M shares. Geluid: *original sound – larpniverse* (± 98M plays).
- **Formaat:** 1080×1920, **75 s**, één doorlopend verhaal. Er zit geen liedje onder: het geluid is de verteller met de "huss"-ademhaling.
- **Look:**
  - Blokkerige Roblox-figuren met stijve animatie.
  - Een lowpoly buitenwijk met een volle maan, nachtblauw licht, lampions en ballonnen.
  - Hoofdpersoon: blauwe hoodie en een blauwe beanie met een gele ster.
  - Hij stuitert een basketbal op een pleintje.
- **Montage:** ongeveer elke zin een nieuwe shot. Drone-shot over de wijk, close-up van het gezicht, close-ups van props (zwembad, goudvis in kom, scorebord), en het pleintje voor de huss-momenten.
- **Ondertitels:** precies één woord tegelijk, midden in beeld. Wit, vet, ronde sans, met een dunne zwarte rand en schaduw. Kleine letters ("town", "except", "night"), behalve **HUSS!** in hoofdletters.
- **Gezichten:**
  - De held is meestal deadpan.
  - Hij knipoogt bij "except me".
  - Hij trekt een sip golfmondje bij de clou ("free on a Friday night").
  - Anderen lachen met dichtgeknepen ogen (^^).
- **Tijdlijn origineel** (uit de captions gehaald):

| tijd | beat |
|---|---|
| 0.0 | In this town, everybody goes out partying except me. |
| 2.6–4.8 | huss ×6 |
| 5.3–14.8 | elke nacht feest… pool/pizza/goudvis… niemand oefent |
| 14.8–21.2 | Kevin / Linda / oma dinsdag… *but not me* |
| 21–27.5 | **geen tekst: trainingsmontage met huss** |
| 27.5–35.5 | grootste feest: basketbalwedstrijd, party hats, "who's the kid in the beanie?" |
| 35.5–38.8 | "Then I got the ball", huss ×6 |
| 38.8–49.4 | 50 points, stilte, Kevin vraagt, "while you were out partying" |
| 49.8–57.8 | volgende nacht geen muziek… huss uit elk raam |
| 59–68.6 | Kevin gitaar / Linda karate / oma push-ups, clou |
| 68.6–75 | feestje met de goudvis, huss ×3 |

- **Status van de trend (3 dec):** volgens Virlo **"fading"**. De piek lag rond 21 nov. Het format is nog steeds herkenbaar, maar snelheid telt: hoe eerder we posten, hoe beter.

## 2. Stem

- Niemand kan bevestigen wat voor stem het is (TTS, ElevenLabs of een echte persoon). Wel is overal hetzelfde beschreven:
  - kalm, vlak en deadpan
  - Amerikaans Engels
  - langzaam en gelijkmatig, met een korte pauze na elke zin
  - de stem gaat nooit omhoog, hoe absurd het ook wordt
- De grap is het contrast tussen die bijna verveelde verteller en de geforceerde "huss"-uitademingen: zes in ± 2,2 s.
- **Voorstel:** ElevenLabs met een rustige stock-stem. Ik test River, Jonathan en Brian, met stability ±0,75, style 0 en speed ±0,95, en laat je 3 proefzinnen horen. Een kloon van de originele stem gebruiken we bewust **niet**: dat is stemrecht van iemand anders en riskant voor een merk.
  - Alternatief: zelf inspreken met een deadpan stem. Dat is gratis en vaak nóg grappiger.
  - Terugvaloptie: macOS `say` (Eddy of Reed). Dat werkt, maar klinkt robotisch en is alleen geschikt als placeholder.
- **Uitspraak:** in de TTS-tekst schrijf ik letterlijk **"Look it up"** en **"Study Go"**. Ondertitels en beeld tonen gewoon "Loek-it-up" en "StudyGo". Dit is de betrouwbaarste methode; met phoneme-tags werkt het per model wisselend.
- **Huss:** het bestaande `sounds/huss-huss-huss.mp3` (0,76 s) gebruiken we op elk huss-moment, getimed zoals in het origineel.

## 3. Muziek

- Het origineel heeft **geen liedje**. Het virale nummer is de remix **"Huss Huss Huss Phonk" van djfunkyehh**:
  - 139 BPM, ± 1:39, sinds 24 nov uitgebracht op Spotify/YouTube
  - YouTube: https://www.youtube.com/watch?v=h3iDqi6Hrw0
  - TikTok-sound: "HUSS HUSS HUSS PHONK X JERSEY" (20 s). Dat 20-secondenstuk is "het goede stukje".
- **Let op:** de originele vertelstem en huss zitten ín die remix gebakken. Onder onze eigen voice-over geeft dat een dubbele stem.
- **Aandachtspunten:**
  1. Downloaden van YouTube mag volgens de voorwaarden van YouTube niet, en levert geen rechten op.
  2. Een TikTok **Business-account** mag alleen nummers uit de Commercial Music Library gebruiken. Dit nummer zit daar vrijwel zeker niet in.
  3. Een **gewoon/creator-account** kan in de app "Use this sound" kiezen. Dan staat de video ook op de sound-pagina van de trend, en dat is juist goed voor viral gaan.
- **Mijn advies:** ik render de video **met** voice, huss en een zacht eigen phonk-achtig beatje (139 BPM, gesynthetiseerd zoals in `music.mjs`). Daarnaast maak ik een versie **zonder muziek**. Daaronder zet jij in TikTok de echte trending sound op ±10–15 % volume.

## 4. Productie

- **Gekozen route:** three.js-scènes, frame-voor-frame gerenderd met de bestaande puppeteer + ffmpeg-pipeline (`render.mjs`, `mux.sh`).
- **Waarom:**
  - Echte Loek-it-up-schermen op de telefoons. Ik bouw de UI na in HTML zoals in `promo.html`, met de demolijsten "Frans H3", "Duits Kapitel 4" en "English Unit 2".
  - De ondertitels staan exact op het woord.
  - Het is gratis en reproduceerbaar.
- **Eigen blokpoppetjes:** Roblox beschermt de R6/R15-avatars voor commercieel gebruik. Daarom bouw ik eigen blokpoppetjes in dezelfde vibe, zonder Roblox-logo of -naam.
- **Alternatief:** AI-video (Kling/Veo), ± €30–100. Daarbij lopen de personages per scène weg en worden telefoonschermen onleesbaar, dus dat raad ik af.
- **Nodig op deze Mac:**
  - `brew install node ffmpeg`
  - `render.mjs` en `shots.mjs` aanpassen: Chrome-pad staat nu op Windows.
  - Eventueel een ElevenLabs-account of API-key van jou.
- **Huisstijl:**
  - Held: gele beanie (#FFD93D) met een klein Loek-gezichtje in plaats van de ster.
  - StudyGo-wereld: **paars schijnsel** (zoals in het script). Loek-it-up-wereld: **geel schijnsel**.
  - Ondertitels zoals het origineel: wit, vet, één woord.

## 5. Sceneplan (± 70 s, 9:16, 30 fps)

Volgt het ritme van het origineel bijna 1-op-1, zodat het meteen herkenbaar is.

| # | ± tijd | Voice-over (EN) | Beeld |
|---|---|---|---|
| 1 | 0–3 | In this town, everybody uses StudyGo… except me. | Drone over de nachtelijke wijk. Uit **elk raam paars telefoonlicht**. Cut naar een close-up van de held in gele beanie: **knipoog** op "except me". |
| 2 | 3–4.5 | I use Loek-it-up. | Hij houdt zijn telefoon omhoog: geel Loek-it-up-scherm met Loek-mascotte. |
| 3 | 4.5–7 | *huss ×6* | Pleintje bij volle maan. In plaats van dribbelen **swipet hij woordkaartjes**: elke huss is één kaart. **HUSS!** in hoofdletters. |
| 4 | 7–13 | You see, every single night everybody uses StudyGo to practice for their test… even the mayor's goldfish. | Langs ramen: kind met paarse telefoon, nog een kind, en dan een **goudvis in een kom met een mini-telefoon met paars scherm**. |
| 5 | 13–15.5 | But nobody around here gets any good grades. | Schoolprikbord met cijferlijst: 4,2 · 5,1 · 3,8 in rood. |
| 6 | 15.5–22 | My best friend Adam always uses StudyGo. My sister uses StudyGo to learn. Even my grandma uses StudyGo on Tuesdays. But not me. | 3 snelle shots: Adam op de bank, zus in bed, oma met leesbril en een kalender op "TUESDAY", allemaal met paars licht. Dan de held deadpan. |
| 7 | 22–27 | *(geen tekst)* huss-montage | Trainingsmontage op huss: typen in Loek-it-up, **Noodstop** (rood), **Koppelrace** (turquoise), een streakteller die oploopt, de klok van 21:00 naar 23:30. |
| 8 | 27–33 | Then came the biggest tests of the year: the final tests. Everybody used StudyGo to practice. | Gymzaal met spandoek **"FINAL TESTS"** (zoals "SUMMER PARTY GAME"), rijen tafeltjes, iedereen met een paarse telefoon. |
| 9 | 33–36 | But when I said I used Loek-it-up, everybody laughed. "Who uses Loek-it-up?" | Klasgenoot lacht in een close-up met ^^-ogen (spiegel van "who's the kid in the beanie?"). |
| 10 | 36–39 | Then I took the test. *huss ×6* | Close-up op een pen die razendsnel schrijft, elke huss één antwoord. |
| 11 | 39–42 | 10/10 on all of my tests. All by myself. | **Scorebord-shot** zoals "50 points": groot geel **10** naast "GUEST 4". Confetti. |
| 12 | 42–47 | Everybody went silent. Adam walked up to me and asked: "How did you get such good grades?" | Klas bevroren. Adam loopt naar de held toe. |
| 13 | 47–50 | I told him the truth: "While you used StudyGo… I used Loek-it-up." | Held deadpan, en een **knipoog** op "Loek-it-up". |
| 14 | 50–57 | The night before the next test, something was wrong. No purple glow. No crashing out. Then I heard it from every single window… *huss ×6* | Zelfde drone-shot als scène 1, maar de ramen kleuren **één voor één geel**. Huss klinkt uit elk raam. |
| 15 | 57–62 | Adam was practicing French. Linda was practicing German. Kevin was learning English. | 3 kamers, elk met een telefoon in beeld: "Frans H3", "Duits Kapitel 4", "English Unit 2". |
| 16 | 62–67 | Nobody uses StudyGo anymore. Everybody is grinding with Loek-it-up. Which is great… except now I'm not the only one getting a 10. | Prikbord nu vol **10's**. Held met het **sippe golfmondje** (spiegel van "free on a Friday night"). |
| 17 | 67–71 | So I'm happy everybody gets good grades now. Even the mayor's goldfish got a ten. | Goudviskom, mini-telefoon nu geel met **"10"** en confetti. Goudvis "danst". |
| 18 | 71–73 | *huss ×3* | Held op het pleintje, armen omhoog, gele beanie. |
| 19 | 73–75 | – | Eindkaart: Loek it **Up** logo, "Gratis woordjes leren. Geen account nodig.", loek.oerlemans.tv/loek-it-up |

TikTok-tekst: `While they were on StudyGo 📚 #inthistown #husshusshuss #school #toets #fyp`. Op vrijdagavond posten, zoals het origineel ("free on a Friday night").

## 6. Voorgestelde scriptaanpassingen

Kleine taalfixes en strakkere clous; jij beslist.

- In `script.txt` staat nog een oude regel: *"I told him the truth: 'While you were out partying.'"* Die zou ik schrappen.
- Taalfixes:
  - "mayors's" → **mayor's**
  - "get's" → **gets**
  - "so good grades" → **such good grades**
  - "Then I made the test" → **Then I took the test** ("made" is een Nederlandse vertaling)
- "…I used loek-it-up BTW" → **"While you used StudyGo… I used Loek-it-up."** Zonder BTW komt de clou harder aan.
- Slot: "But I am happy that everybody gets good grades now!" is wat vlak. Ik stel een goudvis-callback voor: *"Even the mayor's goldfish got a ten."* Die sluit de cirkel net als in het origineel.
- **StudyGo bij naam noemen:** vergelijkende reclame mag, maar niet kleinerend of onware claims. "Nobody gets any good grades" met StudyGo is een feitelijke claim. Het blijft wel duidelijk een grap, en we tonen geen StudyGo-logo, alleen "paars". Wil je het veiliger: "the purple app".

## 7. Wat ik van jou nodig heb

1. Akkoord op het sceneplan en de scriptaanpassingen.
2. Stem: ElevenLabs (jouw account of API-key), zelf inspreken, of `say` als placeholder?
3. Muziek: trending sound zelf in TikTok toevoegen (advies), of toch het YouTube-nummer downloaden en inmixen?
4. Akkoord dat ik `node` en `ffmpeg` via Homebrew installeer.
