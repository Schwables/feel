// ============================================================
// Wörter: die Listen für Gefühle und Körper und alle festen Texte,
// die gespeicherte Kürzel in Wörter übersetzen (Besprechung).
// Hier wird auch das alte Besprechungs-Format übersetzt.
// ============================================================
import { einstellungen } from "./speicher.js";

// ---------- Gefühle und Körper ----------
export const STANDARD = {
  angenehm: ["Freude", "Erleichterung", "Vorfreude", "Stolz", "Zuneigung", "Dankbarkeit", "Ruhe", "Neugier", "Sehnsucht"],
  unangenehm: ["Nervosität", "Anspannung", "Erwartungsangst", "Lampenfieber", "Unsicherheit", "Angst", "Scham",
    "Schuld", "Enttäuschung", "Traurigkeit", "Ärger", "Frust", "Leere", "Überforderung", "Einsamkeit", "Sorge",
    "Erschöpfung"],
  koerper: ["Brust", "Bauch", "Hals", "Kiefer", "Schultern", "Hände", "Kopf", "Herzklopfen", "blass", "Schweiß",
    "Energie hoch", "Energie niedrig", "Unruhe", "Schwere", "leicht", "nichts"],
};
export const NICHTS = "nichts";

// Eigene Wörter aus den Einstellungen: { angenehm: [...], unangenehm: [...], koerper: [...] }
export const eigeneWoerter = (art) => einstellungen.eigeneWoerter?.[art] ?? [];

// Feste Liste plus eigene Wörter. Beim Körper bleibt "nichts" immer am Ende.
export function woerter(art) {
  if (art === "koerper") {
    return [...STANDARD.koerper.filter((w) => w !== NICHTS), ...eigeneWoerter("koerper"), NICHTS];
  }
  return [...STANDARD[art], ...eigeneWoerter(art)];
}

// Farbgruppe eines Gefühlsworts. Wörter, die in keiner Liste (mehr) stehen, sind "eigen".
export function artVon(wort) {
  if (woerter("angenehm").includes(wort)) return "angenehm";
  if (woerter("unangenehm").includes(wort)) return "unangenehm";
  return "eigen";
}

// ---------- Besprechung mit eigenem Punkt ----------
// Aktuelles Format (ab App-Version 6):
//   { angesprochen: "ja" | "nein" | null,
//     zeitpunkt: "frueh" | "top" | "spaet" | null,      (nur bei "ja")
//     vorbereitung: ["tagesordnung", "platziert", "gemeldet"] (mehrere) | ["keine"] | [] }
// Gespeichert werden nur die Kürzel; angezeigt und exportiert werden immer die Wörter.
export const ANGESPROCHEN_TEXT = { ja: "ja", nein: "nein" };
export const ZEITPUNKT_TEXT = {
  frueh: "früh (erste 10 Minuten)",
  top: "beim passenden Tagesordnungspunkt",
  spaet: "spät (gegen Ende)",
  spaeterAlt: "später in der Sitzung",   // nur aus App-Version 5, im Formular nicht wählbar
};
export const VORBEREITUNG_TEXT = {
  tagesordnung: "Tagesordnung vorbereitet",
  platziert: "vorab platziert (TOP oder Mail)",
  gemeldet: "früh zu Wort gemeldet",
  keine: "keine",
};

export const leereBesprechung = () => ({ angesprochen: null, zeitpunkt: null, vorbereitung: [] });

// Ältere Formate, die in alten Einträgen stehen können:
//   App-Version 5:  { angesprochen: "erste10" | "spaeter" | "nicht", vorher: ["vorbereitet", "platziert"] | ["nichts"] }
//   bis Version 4:  { angesprochen: "ja" | "nein", zeitpunkt: "früh" | "spät", stellschraube: "1" | "2" | "3" | "keine" }
// Die alten Einträge bleiben unverändert gespeichert; diese Funktion übersetzt sie beim Anzeigen.
const V5_ANGESPROCHEN = {
  erste10: { angesprochen: "ja", zeitpunkt: "frueh" },
  spaeter: { angesprochen: "ja", zeitpunkt: "spaeterAlt" },
  nicht: { angesprochen: "nein", zeitpunkt: null },
};
const V5_VORHER = { vorbereitet: "tagesordnung", platziert: "platziert", nichts: "keine" };
const V4_ZEITPUNKT = { "früh": "frueh", "spät": "spaet" };
const V4_STELLSCHRAUBE = { "1": "tagesordnung", "2": "platziert", "3": "gemeldet", keine: "keine" };

const reihenfolge = (liste) => Object.keys(VORBEREITUNG_TEXT).filter((k) => liste.includes(k));

export function besprechungNormalisieren(b) {
  if (!b || typeof b !== "object") return null;

  if (Array.isArray(b.vorbereitung)) {   // aktuelles Format – unbekannte Werte aussortieren
    const angesprochen = Object.hasOwn(ANGESPROCHEN_TEXT, b.angesprochen) ? b.angesprochen : null;
    return {
      angesprochen,
      zeitpunkt: angesprochen !== "nein" && Object.hasOwn(ZEITPUNKT_TEXT, b.zeitpunkt) ? b.zeitpunkt : null,
      vorbereitung: reihenfolge(b.vorbereitung),
    };
  }

  if (Array.isArray(b.vorher)) {         // App-Version 5
    const a = V5_ANGESPROCHEN[b.angesprochen] ?? { angesprochen: null, zeitpunkt: null };
    return { ...a, vorbereitung: reihenfolge(b.vorher.map((v) => V5_VORHER[v]).filter(Boolean)) };
  }

  // bis App-Version 4
  let angesprochen = b.angesprochen === "nein" ? "nein" : b.angesprochen === "ja" ? "ja" : null;
  const zeitpunkt = angesprochen === "nein" ? null : V4_ZEITPUNKT[b.zeitpunkt] ?? null;
  if (zeitpunkt && !angesprochen) angesprochen = "ja";   // ein Zeitpunkt heißt: angesprochen
  const stellschraube = V4_STELLSCHRAUBE[b.stellschraube];
  return { angesprochen, zeitpunkt, vorbereitung: stellschraube ? [stellschraube] : [] };
}

// -> "angesprochen, früh (erste 10 Minuten) · Vorbereitung: Tagesordnung vorbereitet, vorab platziert (TOP oder Mail)"
export function besprechungText(b) {
  const n = besprechungNormalisieren(b) ?? leereBesprechung();
  let teil1 = "angesprochen: –";
  if (n.angesprochen === "nein") teil1 = "nicht angesprochen";
  if (n.angesprochen === "ja") teil1 = "angesprochen" + (n.zeitpunkt ? ", " + ZEITPUNKT_TEXT[n.zeitpunkt] : "");
  const vorbereitung = n.vorbereitung.map((v) => VORBEREITUNG_TEXT[v]).join(", ") || "–";
  return `${teil1} · Vorbereitung: ${vorbereitung}`;
}

// ---------- Bereiche des Speichers: Einzahl und Mehrzahl ----------
export const BEREICH_NAMEN = {
  schnellchecks: ["Schnell-Check", "Schnell-Checks"], gedanken: ["Gedanke", "Gedanken"],
  experimente: ["Experiment", "Experimente"], saetze: ["Satz", "Sätze"],
  rueckblicke: ["Abendrückblick", "Abendrückblicke"],
  eintraege: ["alter Eintrag", "alte Einträge"], kurzchecks: ["alter Kurz-Check", "alte Kurz-Checks"],
};

// ---------- alte Kurz-Checks (+/0/−) ----------
export const WERT_ZEICHEN = { "+": "+", "0": "0", "-": "−" };
export const WERT_ART = { "+": "angenehm", "0": "neutral", "-": "unangenehm" };

// ---------- geparkte Gedanken ----------
export const STATUS_TEXT = {
  offen: "offen",
  wichtig: "noch wichtig",
  erledigt: "erledigt",
  hatSich: "hat sich erledigt",
  experiment: "als Experiment angelegt",
  sortiert: "sortiert",
};
// Antwort „Nein“ auf „Kann ich gerade etwas tun?“ (dein eigener Satz)
export const NICHTS_ZU_TUN = "Es ist gerade so. Ich muss es nicht gut finden.";
export const DAUER_TEXT = { kurz: "kurz", bis5: "bis 5 min", laenger: "länger" };

// ---------- Experimente ----------
export const ERFUELLT_TEXT = { ja: "ja", teilweise: "teilweise", nein: "nein" };
export const PHASE_TEXT = { vorher: "vorher", ersteMinuten: "erste Minuten", danach: "danach" };
