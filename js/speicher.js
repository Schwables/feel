// ============================================================
// Speicher: alles rund um IndexedDB.
//
// IndexedDB ist eine kleine Datenbank im Browser. Sie besteht aus
// "Bereichen" (object stores), ähnlich wie Tabellen. Jeder Datensatz
// hat eine id und wird einzeln gespeichert.
//
// Beim Start lädt Feel alle Datensätze in eine Arbeitskopie im
// Arbeitsspeicher (das Objekt "daten"). Die Ansichten lesen nur aus
// dieser Kopie. Jede Änderung wird zuerst in die Datenbank geschrieben
// und erst danach in die Kopie übernommen – schlägt das Schreiben fehl,
// bleibt alles, wie es war.
// ============================================================

const DB_NAME = "feel";
const DB_AUFBAU = 1;   // Version des Datenbank-Aufbaus (welche Bereiche es gibt) – nicht der Daten

// Bereiche mit Datensätzen (jeder hat eine id)
export const BEREICHE = ["schnellchecks", "gedanken", "experimente", "saetze", "eintraege", "kurzchecks"];
// Dazu kommen "einstellungen" (Schlüssel → Wert) und "sicherungen" (Kopien vor einem Umzug)

export const daten = Object.fromEntries(BEREICHE.map((b) => [b, []]));
export const einstellungen = {};

let db = null;

export function speicherOeffnen() {
  return new Promise((fertig, fehler) => {
    if (!("indexedDB" in window)) return fehler(new Error("Dieser Browser hat keine IndexedDB."));
    const anfrage = indexedDB.open(DB_NAME, DB_AUFBAU);
    // Läuft nur beim allerersten Öffnen (oder wenn DB_AUFBAU steigt): Bereiche anlegen
    anfrage.onupgradeneeded = () => {
      const d = anfrage.result;
      for (const b of BEREICHE) {
        if (!d.objectStoreNames.contains(b)) d.createObjectStore(b, { keyPath: "id" });
      }
      if (!d.objectStoreNames.contains("einstellungen")) d.createObjectStore("einstellungen");
      if (!d.objectStoreNames.contains("sicherungen")) d.createObjectStore("sicherungen");
    };
    anfrage.onsuccess = () => {
      db = anfrage.result;
      // Eine neuere Feel-Version in einem anderen Fenster will den Aufbau ändern: Platz machen
      db.onversionchange = () => { db.close(); location.reload(); };
      fertig();
    };
    anfrage.onerror = () => fehler(anfrage.error);
  });
}

// Führt "arbeit" in einer Transaktion aus. Eine Transaktion ist ein Paket von
// Änderungen, das ganz oder gar nicht gespeichert wird.
function transaktion(bereiche, modus, arbeit) {
  return new Promise((fertig, fehler) => {
    const t = db.transaction(bereiche, modus);
    arbeit(t);
    t.oncomplete = () => fertig();
    t.onerror = () => fehler(t.error);
    t.onabort = () => fehler(t.error ?? new Error("Speichern abgebrochen"));
  });
}

// Alles aus der Datenbank in die Arbeitskopie laden
export async function allesLaden() {
  const anfragen = {};
  let schluessel, werte;
  await transaktion([...BEREICHE, "einstellungen"], "readonly", (t) => {
    for (const b of BEREICHE) anfragen[b] = t.objectStore(b).getAll();
    schluessel = t.objectStore("einstellungen").getAllKeys();
    werte = t.objectStore("einstellungen").getAll();
  });
  for (const b of BEREICHE) daten[b] = anfragen[b].result;
  for (const k of Object.keys(einstellungen)) delete einstellungen[k];
  schluessel.result.forEach((k, i) => { einstellungen[k] = werte.result[i]; });
}

function fehlerMelden(fehler) {
  alert("Speichern fehlgeschlagen: " + (fehler?.message ?? fehler));
  return false;
}

// Einen Datensatz neu anlegen oder ersetzen (gleiche id). Gibt true/false zurück.
export async function speichern(bereich, datensatz) {
  try {
    await transaktion([bereich], "readwrite", (t) => t.objectStore(bereich).put(datensatz));
  } catch (fehler) { return fehlerMelden(fehler); }
  const liste = daten[bereich];
  const i = liste.findIndex((x) => x.id === datensatz.id);
  if (i >= 0) liste[i] = datensatz; else liste.push(datensatz);
  return true;
}

export async function loeschen(bereich, id) {
  try {
    await transaktion([bereich], "readwrite", (t) => t.objectStore(bereich).delete(id));
  } catch (fehler) { return fehlerMelden(fehler); }
  daten[bereich] = daten[bereich].filter((x) => x.id !== id);
  return true;
}

// Eine Einstellung setzen; undefined löscht sie
export async function einstellungSetzen(schluessel, wert) {
  try {
    await transaktion(["einstellungen"], "readwrite", (t) => {
      const s = t.objectStore("einstellungen");
      if (wert === undefined) s.delete(schluessel); else s.put(wert, schluessel);
    });
  } catch (fehler) { return fehlerMelden(fehler); }
  if (wert === undefined) delete einstellungen[schluessel]; else einstellungen[schluessel] = wert;
  return true;
}

// Viele Änderungen in EINER Transaktion – für Umzug und Backup-Import.
// Entweder landet alles in der Datenbank oder nichts.
//   { bereiche: { eintraege: [...], ... }, einstellungen: { schluessel: wert }, sicherungen: { schluessel: wert } }
// Danach wird die Arbeitskopie neu geladen. Fehler werden weitergereicht (kein alert).
export async function vieleSpeichern({ bereiche = {}, einstellungen: einst = {}, sicherungen = {} }) {
  const namen = [...Object.keys(bereiche)];
  if (Object.keys(einst).length) namen.push("einstellungen");
  if (Object.keys(sicherungen).length) namen.push("sicherungen");
  if (!namen.length) return;
  await transaktion(namen, "readwrite", (t) => {
    for (const [b, liste] of Object.entries(bereiche)) {
      const s = t.objectStore(b);
      for (const x of liste) s.put(x);
    }
    for (const [k, v] of Object.entries(einst)) {
      if (v === undefined) t.objectStore("einstellungen").delete(k);
      else t.objectStore("einstellungen").put(v, k);
    }
    for (const [k, v] of Object.entries(sicherungen)) t.objectStore("sicherungen").put(v, k);
  });
  await allesLaden();
}

// Wie viele Datensätze liegen wirklich in der Datenbank? (zum Nachzählen nach dem Umzug)
export async function zaehlen(bereich) {
  let anfrage;
  await transaktion([bereich], "readonly", (t) => { anfrage = t.objectStore(bereich).count(); });
  return anfrage.result;
}

// Bittet den Browser, die Daten nicht automatisch aufzuräumen, wenn der Speicher knapp wird
export async function dauerhaftAnfragen() {
  try {
    if (navigator.storage?.persist && !(await navigator.storage.persisted())) await navigator.storage.persist();
  } catch { /* nicht schlimm, wenn es nicht klappt */ }
}

export async function istDauerhaft() {
  try { return Boolean(await navigator.storage?.persisted?.()); } catch { return false; }
}
