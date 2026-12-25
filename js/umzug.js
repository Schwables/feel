// ============================================================
// Umzug (Migration): bringt ältere gespeicherte Daten auf die aktuelle
// Datenstruktur (DATEN_VERSION in version.js).
//
// Datenversion 1–3 lagen im localStorage (ein Textspeicher im Browser).
// Ab Datenversion 4 liegt alles in IndexedDB. Der Umzug KOPIERT:
// Der alte localStorage bleibt unverändert stehen, als zweite Absicherung.
// Zusätzlich landet eine wörtliche Kopie im Bereich "sicherungen".
//
// Datenversion 5 bringt nur einen neuen Bereich für den Abendrückblick,
// Datenversion 6 nur ein zusätzliches Feld für neu sortierte Gedanken.
// Dabei wird kein vorhandener Datensatz geändert oder kopiert.
//
// Vor jedem Umzug zeigt app.js einen Bildschirm, auf dem zuerst eine
// Sicherung (JSON-Datei) gespeichert werden kann.
//
// Spätere Umbauten der Datenstruktur kommen als weiterer Schritt in
// umzugPruefen() und umzugAusfuehren() dazu, z. B. "von 6 auf 7".
// ============================================================
import {
  aufbauErneuern, aufbauVeraltet, BEREICHE, daten, einstellungen, vieleSpeichern, zaehlen,
} from "./speicher.js";
import { APP_VERSION, DATEN_VERSION } from "./version.js";
import { besprechungNormalisieren, leereBesprechung } from "./woerter.js";
import { jetztIso, neueId } from "./hilfen.js";

// Schlüssel im alten localStorage (bis App-Version 5)
const ALT = {
  eintraege: "feel.eintraege.v1",
  checks: "feel.checks.v1",
  entwurf: "feel.entwurf.v1",
  letztesBackup: "feel.letztesBackup",
};

// Liest alles, was Feel bis Version 5 im localStorage abgelegt hat
export function altdatenLesen() {
  const roh = {};
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k.startsWith("feel.") && k !== "feel.darstellung") roh[k] = localStorage.getItem(k);
    }
  } catch { /* kein localStorage: nichts Altes da */ }

  const json = (k, ersatz) => {
    if (roh[k] == null) return ersatz;
    try { return JSON.parse(roh[k]); } catch { return undefined; }   // undefined = unlesbar
  };
  const eintraege = json(ALT.eintraege, []);
  const checks = json(ALT.checks, []);
  return {
    roh,
    lesbar: Array.isArray(eintraege) && Array.isArray(checks),
    eintraege: Array.isArray(eintraege) ? eintraege.filter((x) => x && typeof x === "object") : [],
    checks: Array.isArray(checks) ? checks.filter((x) => x && typeof x === "object") : [],
    entwurf: json(ALT.entwurf, null),
    letztesBackup: roh[ALT.letztesBackup] ?? null,
    vorhanden: Object.keys(roh).length > 0,
  };
}

// Ist ein Umzug nötig? Liefert null (nichts zu tun) oder einen Plan.
export function umzugPruefen() {
  const version = einstellungen.datenVersion;
  if (version === DATEN_VERSION) return null;
  if (version === undefined) {
    const alt = altdatenLesen();
    // Frisch installiert: nichts umzuziehen, nur die Version vermerken
    return alt.vorhanden ? { art: "localStorage", alt } : { art: "neu" };
  }
  if (version > DATEN_VERSION) return { art: "zu-neu", version };
  // Version 4 oder 5: Es kommt nur etwas dazu, Vorhandenes bleibt, wie es ist
  return { art: "erweiterung", leer: BEREICHE.every((b) => daten[b].length === 0) };
}

// Sicherung des alten Stands im bisherigen Backup-Format 3.
// Diese Datei lässt sich in die alte UND in die neue Feel-Version laden.
export function altSicherung(alt) {
  return {
    app: "feel", format: 3, appVersion: APP_VERSION, exportiert: jetztIso(),
    hinweis: "Sicherung vor dem Umzug in den neuen Speicher (IndexedDB)",
    eintraege: alt.eintraege, checks: alt.checks,
  };
}

// Jeder Datensatz braucht eine id als Text – sonst kann IndexedDB ihn nicht ablegen
const mitId = (x) => (typeof x.id === "string" && x.id ? x : { ...x, id: neueId() });
const eindeutig = (liste) => new Set(liste.map((x) => x.id)).size;

// Ein halb ausgefülltes Eintrag-Formular wird zum Entwurf eines Schnell-Checks.
// Felder, die es im Schnell-Check nicht gibt (Körper „Sonstiges“, „Getan“),
// wandern als eigene Zeilen in den Gedanken – so geht nichts verloren.
function entwurfUebernehmen(e) {
  if (!e || typeof e !== "object" || e.bearbeitetId) return undefined;   // Bearbeiten: Original existiert ja
  const text = (t) => (typeof t === "string" ? t.trim() : "");
  const gefuehle = Array.isArray(e.gefuehle) ? e.gefuehle.filter((g) => g && typeof g.wort === "string") : [];
  const koerper = Array.isArray(e.koerper) ? e.koerper.filter((k) => typeof k === "string") : [];
  const hatInhalt = text(e.situation) || text(e.gedanke) || gefuehle.length || koerper.length
    || text(e.koerperText) || text(e.getan) || e.besprechungAktiv;
  if (!hatInhalt) return undefined;

  const gedanke = [text(e.gedanke),
    text(e.koerperText) && `Körper: ${text(e.koerperText)}`,
    text(e.getan) && `Getan: ${text(e.getan)}`].filter(Boolean).join("\n");
  const besprechung = besprechungNormalisieren(e.besprechung) ?? leereBesprechung();
  if (besprechung.zeitpunkt === "spaeterAlt") besprechung.zeitpunkt = null;
  return {
    zeit: typeof e.zeit === "string" ? e.zeit : null,
    beruehrt: true,
    gefuehle: gefuehle.map((g) => ({ wort: g.wort, zahl: typeof g.staerke === "number" ? g.staerke : null })),
    koerper, situation: text(e.situation), gedanke, gedankeOffen: Boolean(gedanke),
    besprechungAktiv: Boolean(e.besprechungAktiv), besprechung, bearbeitetId: null,
  };
}

// Führt den Umzug aus. Wirft einen Fehler, wenn etwas nicht stimmt –
// dann ist in IndexedDB nichts verändert (eine einzige Transaktion).
export async function umzugAusfuehren(plan, { sicherungGespeichert = false } = {}) {
  const jetzt = jetztIso();
  if (plan.art === "erweiterung") {
    const vorher = JSON.stringify(daten);
    if (aufbauVeraltet()) await aufbauErneuern();
    if (JSON.stringify(daten) !== vorher) throw new Error("Die Daten sehen nach dem Umbau anders aus als vorher.");
    await vieleSpeichern({
      einstellungen: { datenVersion: DATEN_VERSION, ...(sicherungGespeichert ? { letztesBackup: jetzt } : {}) },
    });
    return null;
  }

  if (aufbauVeraltet()) await aufbauErneuern();
  if (plan.art === "neu") {
    await vieleSpeichern({ einstellungen: { datenVersion: DATEN_VERSION } });
    return { eintraege: 0, kurzchecks: 0 };
  }
  if (plan.art !== "localStorage") throw new Error("Unbekannter Umzug");

  const { alt } = plan;
  if (!alt.lesbar) {
    throw new Error("Die alten Daten sind nicht lesbar. Es wurde nichts verändert. Bitte die Sicherung aufbewahren.");
  }
  const eintraege = alt.eintraege.map(mitId);
  const kurzchecks = alt.checks.map(mitId);

  await vieleSpeichern({
    bereiche: { eintraege, kurzchecks },
    einstellungen: {
      datenVersion: DATEN_VERSION,
      migriertAm: jetzt,
      letztesBackup: sicherungGespeichert ? jetzt : alt.letztesBackup ?? undefined,
      entwurf: entwurfUebernehmen(alt.entwurf),
    },
    sicherungen: { [`localStorage ${jetzt}`]: alt.roh },
  });

  // Nachzählen: Liegt alles in der Datenbank?
  const soll = { eintraege: eindeutig(eintraege), kurzchecks: eindeutig(kurzchecks) };
  const ist = { eintraege: await zaehlen("eintraege"), kurzchecks: await zaehlen("kurzchecks") };
  if (ist.eintraege < soll.eintraege || ist.kurzchecks < soll.kurzchecks) {
    throw new Error(`Nachzählen stimmt nicht (Einträge ${ist.eintraege}/${soll.eintraege}, `
      + `Kurz-Checks ${ist.kurzchecks}/${soll.kurzchecks}). Der alte Speicher ist unverändert.`);
  }
  return ist;
}

// Nachzügler: Hat eine noch offene alte Version (z. B. ein zweiter Tab) nach dem
// Umzug weiter in den localStorage geschrieben, wird das hier übernommen.
// Gemerkt wird, was schon übernommen wurde, damit Gelöschtes nicht zurückkommt.
export async function nachzueglerHolen() {
  const seit = einstellungen.migriertAm;
  if (!seit) return 0;
  const alt = altdatenLesen();
  const geholt = { ...(einstellungen.nachgeholt ?? {}) };
  const stand = (x) => x.geaendert ?? x.erstellt ?? "";
  const neu = (x) => typeof x.id === "string" && stand(x) > seit && geholt[x.id] !== stand(x);

  const eintraege = alt.eintraege.filter(neu);
  const kurzchecks = alt.checks.filter(neu);
  if (!eintraege.length && !kurzchecks.length) return 0;
  for (const x of [...eintraege, ...kurzchecks]) geholt[x.id] = stand(x);
  await vieleSpeichern({ bereiche: { eintraege, kurzchecks }, einstellungen: { nachgeholt: geholt } });
  return eintraege.length + kurzchecks.length;
}
