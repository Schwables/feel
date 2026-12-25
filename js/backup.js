// ============================================================
// Backup: alle Daten als JSON-Datei speichern und wieder laden.
//
// Format 6 (ab App-Version 8, Gedanken können eine "sortierung" haben):
// { app: "feel", format: 6, appVersion, exportiert,
//   schnellchecks: [...], gedanken: [...], experimente: [...], saetze: [...],
//   rueckblicke: [...],                             ← ab Format 5
//   eintraege: [...], kurzchecks: [...],            ← alte Daten aus Version 1–5
//   einstellungen: { eigeneWoerter, gruebelzeit, darstellung } }
//
// Laden versteht auch alle älteren Backups:
//   Format 5 (App-Version 7): wie oben, ohne sortierung
//   Format 4 (App-Version 6): zusätzlich ohne rueckblicke
//   { format: 2 oder 3, eintraege: [...], checks: [...] }
//   { eintraege: [...] }   (ohne Checks)
//   [ ... ]                (nur eine Liste von Einträgen)
// Beim Laden wird nur hinzugefügt, was fehlt (gleiche id = schon da).
// Vorhandenes wird nie überschrieben. Unbekannte Felder bleiben erhalten.
// ============================================================
import { $, anzahlText, heuteIso, herunterladen, jetztIso, meldung, tagText, datumIso } from "./hilfen.js";
import { BEREICHE, daten, einstellungen, einstellungSetzen, vieleSpeichern } from "./speicher.js";
import { APP_VERSION, DATEN_VERSION } from "./version.js";
import { BEREICH_NAMEN, DAUER_TEXT, ERFUELLT_TEXT, STATUS_TEXT } from "./woerter.js";
import { ANZAHL_FELDER, rueckblickId } from "./rueckblick.js";

const UEBERNOMMENE_EINSTELLUNGEN = ["eigeneWoerter", "gruebelzeit", "darstellung"];

// "format" ist die Version der gespeicherten Daten. Vor einem Umbau ist das noch die alte –
// so lässt sich die Sicherung auch in die bisherige Feel-Version wieder laden.
export function backupObjekt() {
  const einst = {};
  for (const k of UEBERNOMMENE_EINSTELLUNGEN) if (einstellungen[k] !== undefined) einst[k] = einstellungen[k];
  return {
    app: "feel", format: einstellungen.datenVersion ?? DATEN_VERSION, appVersion: APP_VERSION, exportiert: jetztIso(),
    ...Object.fromEntries(BEREICHE.map((b) => [b, daten[b]])),
    einstellungen: einst,
  };
}

export async function backupSpeichern() {
  herunterladen(JSON.stringify(backupObjekt(), null, 2), `feel-backup_${heuteIso()}.json`, "application/json");
  await einstellungSetzen("letztesBackup", jetztIso());
  backupStandRendern();
  meldung("Backup gespeichert ✓");
}

// ---------- Prüfen beim Laden ----------
const zeitOk = (z) => typeof z === "string" && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(z);
const datumOk = (d) => typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d);
const text = (t) => (typeof t === "string" ? t : "");
const textListe = (l) => (Array.isArray(l) ? l.filter((x) => typeof x === "string") : []);
const zahl = (z) => (typeof z === "number" && Number.isFinite(z) ? Math.min(100, Math.max(0, z)) : null);
const objektOderNull = (o) => (o && typeof o === "object" && !Array.isArray(o) ? o : null);
const hatId = (x) => x && typeof x === "object" && typeof x.id === "string" && x.id !== "";
const aus = (tabelle, wert, ersatz = null) => (Object.hasOwn(tabelle, wert) ? wert : ersatz);

function ergebnisPruefen(e) {
  if (!objektOderNull(e)) return null;
  if ("gesamt" in e) return { gesamt: zahl(e.gesamt) };
  return { vorher: zahl(e.vorher), ersteMinuten: zahl(e.ersteMinuten), danach: zahl(e.danach) };
}

function sortierungPruefen(s) {
  return {
    ...s,
    schritt: Number.isInteger(s.schritt) && s.schritt >= 1 && s.schritt <= 6 ? s.schritt : 1,
    glaubeVorher: zahl(s.glaubeVorher), glaubeNachher: zahl(s.glaubeNachher),
    befuerchtung: text(s.befuerchtung), rat: text(s.rat), realistisch: text(s.realistisch),
    kannTun: ["ja", "nein"].includes(s.kannTun) ? s.kannTun : null,
    naechsterSchritt: text(s.naechsterSchritt), schrittDatum: datumOk(s.schrittDatum) ? s.schrittDatum : "",
    ausgang: text(s.ausgang), fertig: typeof s.fertig === "string" ? s.fertig : null,
  };
}

// Pro Bereich: gibt den bereinigten Datensatz zurück oder null (unlesbar)
const PRUEFEN = {
  eintraege: (e) => hatId(e) && zeitOk(e.zeit) && {
    ...e,
    situation: text(e.situation), gedanke: text(e.gedanke),
    gefuehle: (Array.isArray(e.gefuehle) ? e.gefuehle : [])
      .filter((g) => g && typeof g.wort === "string")
      .map((g) => ({ wort: g.wort, staerke: Number(g.staerke) || 0 })),
    koerper: textListe(e.koerper), koerperText: text(e.koerperText), getan: text(e.getan),
    besprechung: objektOderNull(e.besprechung),
    checkId: typeof e.checkId === "string" ? e.checkId : null,
  },
  kurzchecks: (c) => hatId(c) && zeitOk(c.zeit) && ["+", "0", "-"].includes(c.wert) && {
    ...c, stichwort: text(c.stichwort), koerper: textListe(c.koerper),
  },
  schnellchecks: (s) => hatId(s) && zeitOk(s.zeit) && Array.isArray(s.gefuehle) && {
    ...s,
    gefuehle: s.gefuehle.filter((g) => g && typeof g.wort === "string" && zahl(g.zahl) !== null)
      .map((g) => ({ wort: g.wort, zahl: zahl(g.zahl) })),
    koerper: textListe(s.koerper), situation: text(s.situation), gedanke: text(s.gedanke),
    besprechung: objektOderNull(s.besprechung),
  },
  gedanken: (g) => {
    if (!hatId(g) || !zeitOk(g.zeit) || typeof g.text !== "string") return null;
    const { sortierung, ...rest } = g;
    return {
      ...rest,
      thema: text(g.thema), status: aus(STATUS_TEXT, g.status, "offen"), dauer: aus(DAUER_TEXT, g.dauer),
      konnteStoppen: typeof g.konnteStoppen === "boolean" ? g.konnteStoppen : null,
      experimentId: typeof g.experimentId === "string" ? g.experimentId : null,
      geprueftAm: typeof g.geprueftAm === "string" ? g.geprueftAm : null,
      ...(objektOderNull(sortierung) ? { sortierung: sortierungPruefen(sortierung) } : {}),
    };
  },
  experimente: (x) => hatId(x) && typeof x.was === "string" && zeitOk(x.termin) && Array.isArray(x.skalen) && {
    ...x,
    kriterium: text(x.kriterium), notiz: text(x.notiz),
    skalen: x.skalen.filter((s) => s && typeof s.name === "string").map((s) => ({
      name: s.name,
      vorhersage: { von: zahl(s.vorhersage?.von), bis: zahl(s.vorhersage?.bis) },
      ergebnis: ergebnisPruefen(s.ergebnis),
    })),
    erfuellt: aus(ERFUELLT_TEXT, x.erfuellt),
    ausgewertet: typeof x.ausgewertet === "string" ? x.ausgewertet : null,
  },
  saetze: (s) => hatId(s) && typeof s.text === "string" && { ...s },
  // Die id folgt aus dem Datum: So bleibt es auch nach dem Laden bei einem Rückblick pro Tag
  rueckblicke: (r) => {
    if (!hatId(r) || !datumOk(r.datum)) return null;
    const punkte = textListe(r.punkte).map((p) => p.trim()).filter(Boolean).slice(0, ANZAHL_FELDER);
    const dankbar = text(r.dankbar).trim();
    return (punkte.length > 0 || dankbar !== "") && { ...r, id: rueckblickId(r.datum), punkte, dankbar };
  },
};

// Liest ein Backup (schon als JavaScript-Objekt) und prüft jeden Datensatz
export function backupLesen(inhalt) {
  let roh;   // { bereich: [...] }
  let einst = {};
  if (Array.isArray(inhalt)) {
    roh = { eintraege: inhalt };
  } else if (inhalt && typeof inhalt === "object" && (Array.isArray(inhalt.eintraege) || inhalt.app === "feel")) {
    if (Number(inhalt.format) > DATEN_VERSION) {
      return { fehler: "Dieses Backup stammt aus einer neueren Version von Feel. Bitte zuerst die App aktualisieren." };
    }
    roh = Object.fromEntries(BEREICHE.map((b) => [b, Array.isArray(inhalt[b]) ? inhalt[b] : []]));
    if (Array.isArray(inhalt.checks)) roh.kurzchecks = [...roh.kurzchecks, ...inhalt.checks];   // bis Format 3
    einst = objektOderNull(inhalt.einstellungen) ?? {};
  } else {
    return { fehler: "Diese Datei ist kein Feel-Backup." };
  }

  const ergebnis = { bereiche: {}, einstellungen: einst, uebersprungen: 0 };
  for (const b of BEREICHE) {
    ergebnis.bereiche[b] = [];
    for (const x of roh[b] ?? []) {
      const gut = PRUEFEN[b](x);
      if (gut) ergebnis.bereiche[b].push(gut); else ergebnis.uebersprungen++;
    }
  }
  return ergebnis;
}

// Nur hinzufügen, was es noch nicht gibt (gleiche id = schon vorhanden)
function nurNeue(vorhanden, neu) {
  const ids = new Set(vorhanden.map((x) => x.id));
  return neu.filter((x) => !ids.has(x.id) && ids.add(x.id));   // add: doppelte im Backup selbst nur einmal
}

// Einstellungen: eigene Wörter werden zusammengeführt, alles andere nur übernommen,
// wenn es hier noch nicht eingestellt ist
function einstellungenZusammenfuehren(aus) {
  const neu = {};
  const woerter = objektOderNull(aus.eigeneWoerter);
  if (woerter) {
    const hier = einstellungen.eigeneWoerter ?? {};
    const zusammen = {};
    let geaendert = false;
    for (const art of ["angenehm", "unangenehm", "koerper"]) {
      const liste = [...(hier[art] ?? [])];
      for (const w of textListe(woerter[art])) if (!liste.includes(w)) { liste.push(w); geaendert = true; }
      zusammen[art] = liste;
    }
    if (geaendert) neu.eigeneWoerter = zusammen;
  }
  if (einstellungen.gruebelzeit === undefined && objektOderNull(aus.gruebelzeit)) neu.gruebelzeit = aus.gruebelzeit;
  if (einstellungen.darstellung === undefined && ["hell", "dunkel", "system"].includes(aus.darstellung)) {
    neu.darstellung = aus.darstellung;
  }
  return neu;
}

// Spielt ein gelesenes Backup ein. fragen=false nur für Tests.
// Rückgabe: { hinzugefuegt: Anzahl } oder { fehler }
export async function backupEinspielen(inhalt, { fragen = true } = {}) {
  const backup = backupLesen(inhalt);
  if (backup.fehler) return backup;

  const neue = {};
  for (const b of BEREICHE) {
    const liste = nurNeue(daten[b], backup.bereiche[b]);
    if (liste.length) neue[b] = liste;
  }
  const neueEinstellungen = einstellungenZusammenfuehren(backup.einstellungen);
  const anzahl = Object.values(neue).reduce((s, l) => s + l.length, 0);
  if (!anzahl && !Object.keys(neueEinstellungen).length) return { fehler: "Alles aus diesem Backup ist schon vorhanden." };

  if (fragen) {
    const zeilen = Object.entries(neue).map(([b, l]) => `– ${anzahlText(l.length, ...BEREICH_NAMEN[b])}`);
    if (neueEinstellungen.eigeneWoerter) zeilen.push("– eigene Wörter für die Listen");
    if (neueEinstellungen.gruebelzeit || neueEinstellungen.darstellung) zeilen.push("– Einstellungen");
    const frage = `Aus dem Backup hinzufügen:\n${zeilen.join("\n")}`
      + (backup.uebersprungen
        ? `\n\n${anzahlText(backup.uebersprungen, "unlesbarer Datensatz wird", "unlesbare Datensätze werden")} übersprungen.`
        : "")
      + "\n\nVorhandene Daten bleiben unverändert.";
    if (!confirm(frage)) return { abgebrochen: true };
  }
  await vieleSpeichern({ bereiche: neue, einstellungen: neueEinstellungen });
  return { hinzugefuegt: anzahl, uebersprungen: backup.uebersprungen };
}

// ---------- Anzeige unter "Export" ----------
export function backupStandRendern() {
  const el = $("#backup-stand");
  if (!el) return;
  const letztes = einstellungen.letztesBackup;
  if (!letztes) {
    el.textContent = "Noch kein Backup gespeichert.";
    el.classList.add("warnung");
    return;
  }
  const datum = datumIso(new Date(letztes));
  const tage = Math.round((new Date(heuteIso()) - new Date(datum)) / 86400000);
  const wann = tage === 0 ? "heute" : tage === 1 ? "gestern" : `vor ${tage} Tagen`;
  el.textContent = `Letztes Backup: ${tagText(datum)} (${wann})`;
  el.classList.toggle("warnung", tage > 14);
}

export function backupEinrichten(nachDemLaden) {
  $("#btn-backup").addEventListener("click", backupSpeichern);
  $("#btn-import").addEventListener("click", () => $("#import-datei").click());
  $("#import-datei").addEventListener("change", async (ev) => {
    const datei = ev.target.files[0];
    ev.target.value = "";   // damit dieselbe Datei später nochmal gewählt werden kann
    if (!datei) return;
    let inhalt;
    try {
      inhalt = JSON.parse(await datei.text());
    } catch {
      return alert("Diese Datei ist kein Feel-Backup (kein gültiges JSON).");
    }
    try {
      const ergebnis = await backupEinspielen(inhalt);
      if (ergebnis.fehler) return alert(ergebnis.fehler);
      if (ergebnis.abgebrochen) return;
      nachDemLaden?.();
      meldung("Backup geladen ✓");
    } catch (fehler) {
      alert("Laden fehlgeschlagen, es wurde nichts verändert: " + fehler.message);
    }
  });
}
