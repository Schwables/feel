// ============================================================
// Schnell-Check: die Erfassung.
// Pflicht: mindestens ein Gefühl, und jedes gewählte Gefühl braucht eine
// Zahl 0–100. Dazu optional Körper, Situation, Gedanke, Besprechung.
//
// Das halb Ausgefüllte heißt "Entwurf". Er wird bei jeder Eingabe in den
// Einstellungen gemerkt – schließt Android die App, ist er beim nächsten
// Öffnen noch da.
// ============================================================
import {
  $, $$, auswahlUmschalten, esc, heuteIso, jetztIso, jetztLokal, meldung, neueId,
  reglerBeobachten, reglerHtml, tagText, tagVon, uhrzeit,
} from "./hilfen.js";
import { daten, dauerhaftAnfragen, einstellungen, einstellungSetzen, loeschen, speichern } from "./speicher.js";
import {
  artVon, besprechungNormalisieren, leereBesprechung, NICHTS, VORBEREITUNG_TEXT, woerter,
} from "./woerter.js";
import { ansichtAnmelden, zurueck } from "./navigation.js";

// ---------- Entwurf ----------
function leererEntwurf() {
  return {
    zeit: null,               // null = "jetzt" (läuft mit, bis etwas eingegeben ist)
    beruehrt: false,          // schon etwas eingegeben?
    gefuehle: [],             // [{ wort: "Nervosität", zahl: 40 | null }] in Antipp-Reihenfolge
    koerper: [],
    situation: "",
    gedanke: "",
    gedankeOffen: false,
    besprechungAktiv: false,
    besprechung: leereBesprechung(),
    bearbeitetId: null,       // null = neuer Check, sonst die id des bearbeiteten
  };
}

let entwurf = leererEntwurf();
let zeitFeldOffen = false;

function entwurfLaden() {
  const gemerkt = einstellungen.entwurf;
  entwurf = gemerkt ? { ...leererEntwurf(), ...structuredClone(gemerkt) } : leererEntwurf();
  entwurf.besprechung = besprechungNormalisieren(entwurf.besprechung) ?? leereBesprechung();
}

// Speichern passiert gebündelt kurz nach der letzten Eingabe
let merkTimer = null;
function entwurfMerken() {
  entwurf.beruehrt = true;
  if (!entwurf.zeit) entwurf.zeit = jetztLokal();   // ab der ersten Eingabe bleibt die Zeit stehen
  clearTimeout(merkTimer);
  merkTimer = setTimeout(entwurfJetztMerken, 250);
}
function entwurfJetztMerken() {
  clearTimeout(merkTimer);
  merkTimer = null;
  return einstellungSetzen("entwurf", entwurf.beruehrt ? structuredClone(entwurf) : undefined);
}
// App geht in den Hintergrund: sofort merken
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden" && merkTimer) entwurfJetztMerken();
});

async function entwurfVerwerfen() {
  clearTimeout(merkTimer);
  merkTimer = null;
  entwurf = leererEntwurf();
  zeitFeldOffen = false;
  await einstellungSetzen("entwurf", undefined);
}

export const hatEntwurf = () => Boolean(einstellungen.entwurf?.beruehrt && !einstellungen.entwurf?.bearbeitetId);

// ---------- Anzeigen ----------
const form = () => $("#check-formular");

function zeitRendern() {
  const zeit = entwurf.zeit ?? jetztLokal();
  const tag = tagVon(zeit) === heuteIso() ? "heute" : tagText(tagVon(zeit));
  $("#check-zeit-text").textContent = `${entwurf.zeit ? "" : "jetzt · "}${tag}, ${uhrzeit(zeit)}`;
  $("#c-zeit").value = zeit;
  $("#c-zeit").hidden = !zeitFeldOffen;
  $("#btn-zeit-aendern").hidden = zeitFeldOffen;
}

function chipsHtml(liste, istGewaehlt, art) {
  return liste.map((w) =>
    `<button type="button" class="chip ${art ?? artVon(w)}" data-wort="${esc(w)}" aria-pressed="${istGewaehlt(w)}">${esc(w)}</button>`
  ).join("");
}

function chipsRendern() {
  const gewaehlt = (w) => entwurf.gefuehle.some((g) => g.wort === w);
  $("#c-angenehm").innerHTML = chipsHtml(woerter("angenehm"), gewaehlt, "angenehm");
  $("#c-unangenehm").innerHTML = chipsHtml(woerter("unangenehm"), gewaehlt, "unangenehm");
  // einmalige eigene Wörter (nicht in den Listen) – nur solange sie gewählt sind
  const eigene = entwurf.gefuehle.map((g) => g.wort).filter((w) => artVon(w) === "eigen");
  $("#c-eigene").innerHTML = chipsHtml(eigene, gewaehlt, "eigen");
  $("#c-eigene-titel").hidden = eigene.length === 0;
  $("#c-koerper").innerHTML = chipsHtml(woerter("koerper"), (w) => entwurf.koerper.includes(w), "koerper");
}

function zahlenRendern(markieren = false) {
  $("#c-zahlen").innerHTML = entwurf.gefuehle.map((g, i) => reglerHtml({
    beschriftung: g.wort, wert: g.zahl, art: artVon(g.wort), daten: `data-index="${i}"`,
    entfernen: `<button type="button" class="entfernen" data-index="${i}" aria-label="${esc(g.wort)} entfernen">×</button>`,
  })).join("");
  if (markieren) for (const o of $$("#c-zahlen output.fehlt")) o.classList.add("markiert");
}

function besprechungRendern() {
  const b = entwurf.besprechung;
  $("#c-besprechung").checked = entwurf.besprechungAktiv;
  $("#c-besprechung-details").hidden = !entwurf.besprechungAktiv;
  $("#c-zeitpunkt").hidden = b.angesprochen !== "ja";
  for (const knopf of $$("#c-besprechung-details .option")) {
    const frage = knopf.parentElement.dataset.besprechung;
    const wert = knopf.dataset.wert;
    const an = frage === "vorbereitung" ? b.vorbereitung.includes(wert) : b[frage] === wert;
    knopf.setAttribute("aria-pressed", an);
  }
}

function formularFuellen() {
  const bearbeiten = Boolean(entwurf.bearbeitetId);
  $("#check-titel").textContent = bearbeiten ? "Check bearbeiten" : "Schnell-Check";
  $("#btn-check-leeren").textContent = bearbeiten ? "Abbrechen" : "Leeren";
  $("#check-loeschen-feld").hidden = !bearbeiten;
  $("#c-situation").value = entwurf.situation;
  $("#c-gedanke").value = entwurf.gedanke;
  $("#c-gedanke-klappe").open = entwurf.gedankeOffen || Boolean(entwurf.gedanke);
  $("#eigenes-wort-zeile").hidden = true;
  zeitRendern();
  chipsRendern();
  zahlenRendern();
  besprechungRendern();
}

// Ansicht öffnen: parameter = { id } zum Bearbeiten, sonst neuer Check
async function checkZeigen(parameter) {
  const id = parameter?.id ?? null;
  if (id && entwurf.bearbeitetId !== id) {
    const s = daten.schnellchecks.find((x) => x.id === id);
    if (s) {
      if (entwurf.beruehrt && !entwurf.bearbeitetId
        && !confirm("Dein angefangener Schnell-Check wird dabei verworfen. Weiter?")) {
        zurueck();
        return;
      }
      entwurf = {
        ...leererEntwurf(),
        zeit: s.zeit, beruehrt: true,
        gefuehle: s.gefuehle.map((g) => ({ ...g })), koerper: [...s.koerper],
        situation: s.situation, gedanke: s.gedanke, gedankeOffen: Boolean(s.gedanke),
        besprechungAktiv: Boolean(s.besprechung),
        besprechung: besprechungNormalisieren(s.besprechung) ?? leereBesprechung(),
        bearbeitetId: s.id,
      };
      entwurfJetztMerken();
    }
  } else if (!id && entwurf.bearbeitetId) {
    if (confirm("Du bearbeitest gerade einen Check. Änderungen verwerfen und einen neuen beginnen?")) {
      await entwurfVerwerfen();
    }
  }
  formularFuellen();
}

// ---------- Eingaben ----------
function gefuehlUmschalten(wort) {
  const i = entwurf.gefuehle.findIndex((g) => g.wort === wort);
  if (i >= 0) entwurf.gefuehle.splice(i, 1);
  else entwurf.gefuehle.push({ wort, zahl: null });
  entwurfMerken();
  chipsRendern();
  zahlenRendern();
}

function eigenesWortHinzufuegen() {
  const feld = $("#c-eigenes-wort");
  const wort = feld.value.trim();
  if (!wort) return;
  const vorhanden = [...woerter("angenehm"), ...woerter("unangenehm"), ...entwurf.gefuehle.map((g) => g.wort)]
    .find((w) => w.toLowerCase() === wort.toLowerCase());
  if (!entwurf.gefuehle.some((g) => g.wort === (vorhanden ?? wort))) gefuehlUmschalten(vorhanden ?? wort);
  feld.value = "";
  $("#eigenes-wort-zeile").hidden = true;
}

async function checkSpeichern(ev) {
  ev.preventDefault();
  const e = entwurf;
  if (!e.gefuehle.length) {
    $("#c-gefuehle").scrollIntoView({ behavior: "smooth", block: "center" });
    return meldung("Bitte mindestens ein Gefühl wählen.");
  }
  const ohneZahl = e.gefuehle.filter((g) => g.zahl === null);
  if (ohneZahl.length) {
    zahlenRendern(true);
    $("#c-zahlen output.fehlt")?.closest(".regler").scrollIntoView({ behavior: "smooth", block: "center" });
    return meldung(`Bitte eine Zahl setzen: ${ohneZahl.map((g) => g.wort).join(", ")}`);
  }
  const zeit = e.zeit ?? jetztLokal();
  const vorhanden = daten.schnellchecks.find((x) => x.id === e.bearbeitetId);
  const datensatz = {
    id: vorhanden?.id ?? neueId(),
    zeit,
    gefuehle: e.gefuehle.map((g) => ({ wort: g.wort, zahl: g.zahl })),
    koerper: [...e.koerper],
    situation: e.situation.trim(),
    gedanke: e.gedanke.trim(),
    besprechung: e.besprechungAktiv
      ? { angesprochen: e.besprechung.angesprochen, zeitpunkt: e.besprechung.angesprochen === "ja" ? e.besprechung.zeitpunkt : null,
        vorbereitung: [...e.besprechung.vorbereitung] }
      : null,
    erstellt: vorhanden?.erstellt ?? jetztIso(),
    ...(vorhanden ? { geaendert: jetztIso() } : {}),
  };
  if (!(await speichern("schnellchecks", datensatz))) return;
  dauerhaftAnfragen();
  await entwurfVerwerfen();
  zurueck();
  meldung(vorhanden ? "Änderung gespeichert ✓" : "Gespeichert ✓");
}

export function schnellcheckEinrichten() {
  entwurfLaden();
  ansichtAnmelden("check", checkZeigen);
  const f = form();

  $("#btn-zeit-aendern").addEventListener("click", () => {
    zeitFeldOffen = true;
    zeitRendern();
    $("#c-zeit").focus();
  });
  $("#c-zeit").addEventListener("change", (ev) => {
    if (!ev.target.value) return;
    entwurf.zeit = ev.target.value;
    entwurfMerken();
    zeitRendern();
  });

  // Textfelder (data-feld) direkt in den Entwurf
  f.addEventListener("input", (ev) => {
    const feld = ev.target.dataset.feld;
    if (!feld) return;
    entwurf[feld] = ev.target.value;
    entwurfMerken();
  });
  $("#c-gedanke-klappe").addEventListener("toggle", (ev) => { entwurf.gedankeOffen = ev.target.open; });

  // Enter in einzeiligen Feldern soll nicht speichern
  f.addEventListener("keydown", (ev) => {
    if (ev.key !== "Enter" || ev.target.tagName !== "INPUT") return;
    ev.preventDefault();
    if (ev.target.id === "c-eigenes-wort") eigenesWortHinzufuegen();
    else ev.target.blur();
  });

  $("#c-gefuehle").addEventListener("click", (ev) => {
    const chip = ev.target.closest(".chip");
    if (chip) gefuehlUmschalten(chip.dataset.wort);
  });
  $("#btn-eigenes-wort").addEventListener("click", () => {
    $("#eigenes-wort-zeile").hidden = false;
    $("#c-eigenes-wort").focus();
  });
  $("#btn-eigenes-wort-dazu").addEventListener("click", eigenesWortHinzufuegen);

  // Zahlen: Regler bewegt oder angetippt
  reglerBeobachten($("#c-zahlen"), (eingabe, zahl) => {
    entwurf.gefuehle[Number(eingabe.dataset.index)].zahl = zahl;
    entwurfMerken();
  });
  $("#c-zahlen").addEventListener("click", (ev) => {
    const knopf = ev.target.closest(".entfernen");
    if (knopf) gefuehlUmschalten(entwurf.gefuehle[Number(knopf.dataset.index)].wort);
  });

  $("#c-koerper").addEventListener("click", (ev) => {
    const chip = ev.target.closest(".chip");
    if (!chip) return;
    entwurf.koerper = auswahlUmschalten(entwurf.koerper, chip.dataset.wort, NICHTS);
    entwurfMerken();
    chipsRendern();
  });

  $("#c-besprechung").addEventListener("change", (ev) => {
    entwurf.besprechungAktiv = ev.target.checked;
    entwurfMerken();
    besprechungRendern();
  });
  // "Angesprochen?" und "Wann?": eine Antwort, nochmal antippen hebt sie auf.
  // "Vorbereitung": mehrere möglich, "keine" schließt die anderen aus.
  $("#c-besprechung-details").addEventListener("click", (ev) => {
    const knopf = ev.target.closest(".option");
    if (!knopf) return;
    const frage = knopf.parentElement.dataset.besprechung;
    const wert = knopf.dataset.wert;
    const b = entwurf.besprechung;
    if (frage === "vorbereitung") {
      const auswahl = auswahlUmschalten(b.vorbereitung, wert, "keine");
      b.vorbereitung = Object.keys(VORBEREITUNG_TEXT).filter((v) => auswahl.includes(v));
    } else {
      b[frage] = b[frage] === wert ? null : wert;
      if (frage === "angesprochen" && b.angesprochen !== "ja") b.zeitpunkt = null;
    }
    entwurfMerken();
    besprechungRendern();
  });

  $("#btn-check-leeren").addEventListener("click", async () => {
    if (entwurf.bearbeitetId) {
      if (!confirm("Bearbeiten abbrechen? Deine Änderungen gehen verloren.")) return;
      await entwurfVerwerfen();
      zurueck();
      return;
    }
    if (entwurf.beruehrt && !confirm("Alle Eingaben in diesem Check verwerfen?")) return;
    await entwurfVerwerfen();
    formularFuellen();
  });

  $("#btn-check-loeschen").addEventListener("click", async () => {
    if (!confirm("Diesen Schnell-Check löschen?")) return;
    if (!(await loeschen("schnellchecks", entwurf.bearbeitetId))) return;
    await entwurfVerwerfen();
    zurueck();
    meldung("Check gelöscht");
  });

  f.addEventListener("submit", checkSpeichern);

  // Zurück aus dem Hintergrund: "jetzt" auffrischen, solange nichts eingegeben ist
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible" && !$("#ansicht-check").hidden) zeitRendern();
  });
}
