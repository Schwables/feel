// Version der App – bei jeder Änderung hochzählen. Sie steht unten unter "Export",
// so siehst du, welche Version auf dem Handy läuft.
// Wichtig: In sw.js steht dieselbe Nummer (VERSION). Nur wenn sich sw.js ändert,
// merkt das Handy, dass es eine neue Version gibt.
export const APP_VERSION = "8 · 25.12.2026";

// Version der Datenstruktur. Steigt nur, wenn sich der Aufbau der gespeicherten
// Daten ändert – dann läuft beim Start ein Umzug (siehe umzug.js).
//   1–3: localStorage (bis App-Version 5)
//   4:   IndexedDB, neue Bereiche für Schnell-Checks, Gedanken, Experimente, Sätze
//   5:   neuer Bereich für den Abendrückblick (alles andere unverändert)
//   6:   Gedanken können zusätzlich eine "sortierung" haben (vorhandene bleiben unverändert)
export const DATEN_VERSION = 6;
