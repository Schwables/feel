# Feel – Gefühlsprotokoll

Kleine Web-App (PWA) zum schnellen Festhalten von Gefühlen, Körperempfindungen und Gedanken,
mit Grübelaufschub und Experimenten (Vorhersage → Ergebnis).
Alles bleibt im Browser auf dem Handy. Es gibt keinen Server, kein Konto, kein Tracking und keine Anfragen nach außen.

## So wird Feel benutzt

- **Start**: große Knöpfe **Schnell-Check**, **Gedanken sortieren** und **Abendrückblick**, darunter der Tageszähler
  der geparkten Gedanken und alles von heute. Hinweiskarten erscheinen, wenn die Grübelzeit da ist oder ein
  Experiment ausgewertet werden kann. ⚙ oben rechts öffnet die Einstellungen.
- **Schnell-Check**: Gefühle antippen, für jedes eine Zahl 0–100 setzen (Pflicht – ohne Zahl kein Speichern),
  Körper-Chips, Situation, eingeklappt „Gedanke (wörtlich)“ und „Besprechung mit eigenem Punkt“
  (angesprochen ja/nein · Zeitpunkt · Vorbereitung). Die Zeit läuft mit, bis etwas eingegeben ist.
- **Gedanken sortieren**, Stufe 1 (Parken): ein Satz, optional ein Thema, optional Dauer und „konnte stoppen“.
  Danach **Später** oder **Jetzt sortieren**.
  Stufe 2 (Sortieren): sechs Schritte, je ein Bildschirm. Nur der Gedanke ist Pflicht, jede Eingabe wird sofort
  gespeichert, **Später weiter** hört auf und merkt sich die Stelle. Ein Durchgang pro Gedanke: Danach öffnet sich
  das Ergebnis (Schritt 4 und 5), ergänzbar bleibt „Wie ist es wirklich ausgegangen?“.
- **Grübelzeit** (Standard 18:00, 15 Minuten): die geparkten Gedanken des Tages und ältere, die noch warten.
  Pro Gedanke: Sortieren / noch wichtig / erledigt / hat sich erledigt / → Experiment.
  Fertig sortierte Gedanken warten nicht mehr; „noch wichtig“ holt sie zurück.
- **Abendrückblick**: einer pro Tag, fünf kurze Felder „Das habe ich heute getan / darauf bin ich stolz“ und eins
  „Dafür bin ich dankbar“. Ein ausgefülltes Feld reicht. Bis 4 Uhr nachts ist der Vortag vorgeschlagen, das Datum
  ist änderbar. **Woche ansehen** zeigt alle Punkte von Montag bis Sonntag untereinander.
  Keine Zähler, keine Hinweise auf Tage ohne Rückblick.
- **Experimente**: Was steht an, wann, Vorhersage auf einer oder mehreren Skalen (Zahl oder Spanne),
  optional ein Kriterium. Auswerten mit Ergebnis (optional vorher / erste Minuten / danach).
  Beim Anlegen zeigt die Karte „Deine letzten Experimente“ die letzten drei Ergebnisse.
  Mit einem vergangenen Datum lässt sich etwas nachtragen: Nach dem Speichern öffnet sich gleich das Auswerten.
  Die Übersicht zeigt offene Experimente oben, darunter Vorhersage, Ergebnis und Differenz. Der Satz „In X von Y
  Fällen war es leichter als erwartet“ zählt pro Experiment nur die erste Skala und nimmt an, dass eine hohe Zahl
  „schwer“ heißt. Leichter heißt: unter der Vorhersage (bei einer Spanne unter dem unteren Wert). Bei getrennter
  Auswertung zählt „erste Minuten“, sonst „danach“, nie „vorher“.
- **Sätze**: eigene Liste, nur in diesem Reiter.
- **Liste**: alles nach Tagen. Schnell-Checks und Gedanken lassen sich bearbeiten,
  alte Einträge und Kurz-Checks aus Version 1–5 nur noch ansehen und löschen.
- **Export**: Wochenexport als Markdown (Schnell-Checks, Kurzstatistik, Experimente, Grübelaufschub und,
  falls es im Zeitraum Rückblicke gibt, Abendrückblick) und das **Backup** als JSON-Datei.

## Aufbau

| Datei | Zweck |
|---|---|
| `index.html` | Aufbau aller Ansichten |
| `style.css` | Aussehen, hell und dunkel |
| `sw.js` | Service Worker: legt alle Dateien im Cache ab, damit Feel offline startet |
| `manifest.webmanifest`, `icon-*.png` | damit sich Feel als App installieren lässt |
| `js/app.js` | Startpunkt: Speicher öffnen, Umzug, Module einrichten |
| `js/speicher.js` | IndexedDB: laden, speichern, löschen |
| `js/umzug.js` | Migration der gespeicherten Daten (z. B. localStorage → IndexedDB) |
| `js/version.js` | App-Version und Datenversion |
| `js/navigation.js` | welche Ansicht sichtbar ist, Zurück-Geste |
| `js/start.js`, `js/schnellcheck.js`, `js/gruebeln.js`, `js/sortieren.js`, `js/rueckblick.js`, `js/experimente.js`, `js/saetze.js`, `js/liste.js`, `js/export.js`, `js/einstellungen.js` | je eine Ansicht bzw. ein Bereich |
| `js/backup.js` | JSON-Backup speichern und laden |
| `js/woerter.js` | Gefühls- und Körperlisten, Besprechungswörter, alte Formate übersetzen |
| `js/karten.js` | wie ein Datensatz in Listen aussieht |
| `js/hilfen.js` | Datum, Uhrzeit, Schieberegler, Meldungen |

## Gespeicherte Daten

Alles liegt in der IndexedDB-Datenbank **feel** (ab App-Version 6):

| Bereich | Inhalt |
|---|---|
| `schnellchecks` | `{ zeit, gefuehle: [{ wort, zahl }], koerper, situation, gedanke, besprechung }` |
| `gedanken` | `{ zeit, text, thema, status, geprueftAm, dauer, konnteStoppen, experimentId }`, ab Version 8 bei sortierten zusätzlich `sortierung: { schritt, glaubeVorher, befuerchtung, rat, realistisch, kannTun, naechsterSchritt, schrittDatum, glaubeNachher, ausgang, begonnen, fertig }` |
| `experimente` | `{ was, termin, kriterium, skalen: [{ name, vorhersage: { von, bis }, ergebnis }], erfuellt, notiz, ausgewertet }` |
| `saetze` | `{ text }` |
| `rueckblicke` | `{ datum, punkte: [bis zu 5], dankbar }`, höchstens einer pro Tag (ab Version 7) |
| `eintraege`, `kurzchecks` | ausführliche Einträge und Kurz-Checks aus Version 1–5, unverändert |
| `einstellungen` | eigene Wörter, Grübelzeit, Erinnerung, Darstellung, Entwürfe, Datenversion (6) |
| `sicherungen` | wörtliche Kopie des alten localStorage von vor dem Umzug |

Besprechungen aus älteren Versionen („ja/nein · früh/spät · Stellschraube 1/2/3“ bzw. „in den ersten 10 Minuten /
später / gar nicht“) bleiben unverändert gespeichert und werden beim Anzeigen und Exportieren in Wörter übersetzt.

Bis Version 5 lag alles im localStorage (`feel.eintraege.v1`, `feel.checks.v1`, …). Beim ersten Start von
Version 6 bietet Feel zuerst eine Sicherung an und kopiert dann alles nach IndexedDB. Der alte localStorage
bleibt als zusätzliche Absicherung stehen. Nur `feel.darstellung` wird weiter dort gespiegelt, damit die
Farbe beim Start nicht aufblitzt.

Version 7 legt nur den Bereich `rueckblicke` neu an und bietet vorher ebenfalls eine Sicherung an. Danach kann
Version 6 die Datenbank nicht mehr öffnen; die Sicherung lässt sich aber in beide Versionen laden.

Version 8 ergänzt nur das Feld `sortierung`; bereits geparkte Gedanken bleiben unverändert.

## Einrichtung auf GitHub Pages (einmalig)

1. Auf **github.com** einloggen, oben rechts **+** → **New repository**.
2. **Repository name:** `feel` · **Public** (für kostenloses GitHub Pages nötig; öffentlich ist nur der Code, nicht deine Einträge) · **Create repository**.
3. Alle Dateien und den Ordner `js` hochladen (der Ordner `.claude` wird nicht gebraucht).
4. Im Repo **Settings** → **Pages** → Source = **Deploy from a branch**, Branch = **main**, Ordner = **/ (root)** → **Save**.
5. Nach 1–2 Minuten steht dort **Your site is live at `https://DEINNAME.github.io/feel/`**.

## Auf dem Pixel installieren

1. Die Adresse in **Chrome** öffnen.
2. Menü **⋮** → **Zum Startbildschirm hinzufügen** → **Installieren**.
3. Ab jetzt über das **Feel-Icon** öffnen. Offline-Test: Flugmodus an, Feel öffnen.

## Eine neue Version hochladen

1. In `js/version.js` **APP_VERSION** hochzählen und in `sw.js` **VERSION** auf dieselbe Nummer setzen.
   Nur wenn sich `sw.js` ändert, merkt das Handy die neue Version.
2. Neue Dateien in `sw.js` unter **DATEIEN** eintragen – fehlt eine, startet Feel offline nicht vollständig.
3. Committen und `git push origin main`.

Beim nächsten Öffnen lädt Feel die neue Version im Hintergrund komplett und zeigt
**„Neue Version geladen – tippen zum Aktualisieren“**. Deine Daten bleiben dabei erhalten.
Welche Version läuft, steht unter **Export** ganz unten.

## Erinnerung zur Grübelzeit

Ohne Server kann eine Web-App bei geschlossener App keine Benachrichtigung zu einer festen Uhrzeit schicken.
Feel zeigt darum beim Öffnen eine Hinweiskarte und – wenn in den Einstellungen erlaubt – eine Benachrichtigung,
solange Feel noch im Hintergrund läuft. Verlässlich ist ein täglicher Wecker oder Kalendereintrag am Handy.

## Wo Daten verloren gehen können (Android / Chrome)

Alles liegt in IndexedDB von Chrome für die Adresse `DEINNAME.github.io`. Es geht verloren, wenn …

- in Chrome **Browserdaten löschen** mit „Cookies und Websitedaten“ ausgeführt wird;
- unter Android-Einstellungen → Apps → Chrome → Speicher **Speicher leeren** gedrückt wird;
- Chrome deinstalliert oder das Handy zurückgesetzt wird;
- die **Feel-App deinstalliert** wird: Das kann die Daten mitlöschen, deshalb vorher ein Backup machen;
- du ein **neues Handy** einrichtest: Die Daten wandern nicht automatisch mit;
- du die App im **Inkognito-Tab** benutzt;
- sich die **Adresse ändert**, z. B. durch einen neuen GitHub-Benutzernamen.

**Schutz:** **Export → Backup → Speichern** erzeugt eine JSON-Datei mit allem (alle Bereiche, eigene Wörter,
Grübelzeit). Regelmäßig speichern und z. B. in Google Drive ablegen; Feel färbt den Hinweis rot, wenn das letzte
Backup länger als 14 Tage her ist. **Backup → Laden** fügt nur hinzu, was fehlt – Vorhandenes wird nie
überschrieben. Auch alle älteren Backups (Version 1–5) lassen sich laden.
