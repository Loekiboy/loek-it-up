# Loek it Up — eigen backend (PHP + MySQL op Webreus)

Vervangt Supabase. Draait op het bestaande Webreus-hostingpakket, dus **geen extra kosten**.

| Functie            | Endpoint (`api/?action=…`)                    |
|--------------------|-----------------------------------------------|
| Inloggen/registreren | `login`, `signup`, `logout`, `session`      |
| Eigen lijsten      | `lists`, `list_save`, `list_delete`           |
| Openbare lijsten   | `public_search`, `public_list`                |
| Deellinks (`?share=`) | `share_create`, `share_get`                |
| Feedback (+ mail via PHP `mail()`) | `feedback`                    |
| Check              | `health`                                      |

Inloggen gebruikt een HttpOnly-cookie (geen tokens in de browser-JS).

## Eenmalige installatie

1. **Database aanmaken** — Webreus-controlepaneel → MySQL-databases → nieuwe database + gebruiker.
2. **Config** — kopieer `api/config.sample.php` naar `api/config.php` en vul de databasegegevens,
   een lange willekeurige `admin_key` en je e-mailadres bij `feedback_to` in.
3. **FTP** — kopieer `.deploy.env.example` naar `.deploy.env` en vul je FileZilla-gegevens in.
4. **Uploaden** — `node deploy.mjs` (eerste keer alles, daarna alleen wijzigingen).
5. **Tabellen aanmaken** — open `https://loek.oerlemans.tv/loek-it-up/api/install.php?key=<admin_key>`.
6. **Check** — `https://loek.oerlemans.tv/loek-it-up/api/?action=health` moet `{"ok":true,…}` geven.

## Data overzetten uit Supabase (accounts blijven werken mét hun wachtwoord)

1. Supabase Dashboard → SQL Editor → plak `tools/supabase-export.sql` → Run.
2. Kopieer de waarde uit de kolom `export` en sla op als `api/supabase-export.json`.
3. Upload dat ene bestand (FileZilla, of tijdelijk via `curl`), want het deployscript slaat het bewust over.
4. Open `…/api/import-supabase.php?key=<admin_key>`.
5. **Verwijder `api/supabase-export.json`** van de server en van je pc.

Daarna kun je het Supabase-project pauzeren of verwijderen.
