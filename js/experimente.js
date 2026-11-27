// ============================================================
// Experimente: Vorhersage → Ergebnis.
//
// Ein Experiment:
// { id, was, termin, kriterium,
//   skalen: [{ name: "unangenehm",
//              vorhersage: { von: 80, bis: 90 | null },        (bis = null: eine Zahl)
//              ergebnis: null | { gesamt: 40 } | { vorher, ersteMinuten, danach } }],
//   erfuellt: null | "ja" | "teilweise" | "nein", notiz, ausgewertet: null | Zeitpunkt,
//   ausGedankeId (falls aus einem geparkten Gedanken), erstellt, geaendert }
//
// Offen = noch nicht ausgewertet. Die Differenz Ergebnis − Vorhersage wird nur
// nach Richtung eingefärbt (höher/niedriger), ohne Bewertung.
// ============================================================
import {
  $, $$, alsDatum, anzahlText, esc, jetztIso, lokalZeit, meldung, neueId,
  reglerBeobachten, reglerHtml, tagText, tagVon, uhrzeit,
} from "./hilfen.js";
import { daten, dauerhaftAnfragen, loeschen, speichern } from "./speicher.js";
import { ERFUELLT_TEXT, PHASE_TEXT } from "./woerter.js";
import { ansichtAnmelden, zeigeAnsicht, zurueck } from "./navigation.js";
import { gedankeAlsExperiment } from "./gruebeln.js";
import { startHinweis } from "./start.js";

const STANDARD_SKALEN = ["unangenehm", "langweilig"];
const PHASEN = Object.keys(PHASE_TEXT);   // vorher, ersteMinuten, danach

// ---------- Texte (auch für den Export) ----------
export const istOffen = (x) => !x.ausgewertet;
export const terminVorbei = (x) => alsDatum(x.termin) < new Date();
export const terminText = (x) => `${tagText(tagVon(x.termin), true)} ${uhrzeit(x.termin)}`;

// { von: 80, bis: 90 } -> "80–90", { von: 85, bis: null } -> "85"
export function vorhersageText(v) {
  if (v?.von == null) return "–";
  return v.bis != null && v.bis !== v.von ? `${v.von}–${v.bis}` : `${v.von}`;
}

// Liste der Ergebniswerte: [{ phase: null, wert: 40 }] oder [{ phase: "vorher", wert: 70 }, ...]
export function ergebnisWerte(e) {
  if (!e) return [];
  if ("gesamt" in e) return e.gesamt == null ? [] : [{ phase: null, wert: e.gesamt }];
  return PHASEN.filter((p) => e[p] != null).map((p) => ({ phase: p, wert: e[p] }));
}

// Ergebnis minus Vorhersage. Bei einer Spanne: 0, wenn das Ergebnis darin liegt.
export function differenz(v, wert) {
  if (v?.von == null) return null;
  const unten = Math.min(v.von, v.bis ?? v.von);
  const oben = Math.max(v.von, v.bis ?? v.von);
  if (wert < unten) return wert - unten;
  if (wert > oben) return wert - oben;
  return 0;
}
export const differenzText = (d) => (d > 0 ? `+${d}` : d < 0 ? `−${-d}` : "±0");
const differenzKlasse = (d) => (d > 0 ? "hoeher" : d < 0 ? "niedriger" : "gleich");

// "vorher 70, erste Minuten 50" bzw. "40"
export function ergebnisText(e, { kurz = false } = {}) {
  const werte = ergebnisWerte(e);
  if (!werte.length) return "–";
  const name = (p) => (kurz && p === "ersteMinuten" ? "erste Min." : PHASE_TEXT[p]);
  return werte.map((w) => (w.phase ? `${name(w.phase)} ${w.wert}` : `${w.wert}`)).join(kurz ? " · " : ", ");
}

// "Probetraining · unangenehm 80–90 → 40"
function bilanzZeile(x) {
  const skalen = x.skalen.map((s) => `${s.name} ${vorhersageText(s.vorhersage)} → ${ergebnisText(s.ergebnis, { kurz: true })}`);
  return `<li><b>${esc(x.was)}</b> · ${esc(skalen.join(" · "))}</li>`;
}

// Pro Skala: "unangenehm: 80–90 → 40 −40" (offene Experimente nur mit Vorhersage)
function vergleichHtml(x) {
  return `<ul class="vergleich">${x.skalen.map((s) => {
    const werte = ergebnisWerte(s.ergebnis);
    const ergebnis = werte.map((w) => {
      const d = differenz(s.vorhersage, w.wert);
      return `${w.phase ? esc(PHASE_TEXT[w.phase]) + " " : ""}${w.wert}${
        d == null ? "" : ` <span class="diff ${differenzKlasse(d)}">${differenzText(d)}</span>`}`;
    }).join(", ");
    const pfeil = werte.length ? ` → ${ergebnis}` : istOffen(x) ? "" : " → –";
    return `<li>${esc(s.name)}: ${vorhersageText(s.vorhersage)}${pfeil}</li>`;
  }).join("")}</ul>`;
}

// ---------- Übersicht ----------
function offenKarte(x) {
  const vorbei = terminVorbei(x);
  return `
    <div class="karte" data-experiment-id="${esc(x.id)}">
      <div class="karte-kopf"><span class="karte-zeit">${terminText(x)}</span>
        ${vorbei ? `<span class="marke warnung">Termin vorbei – noch auswerten</span>` : ""}</div>
      <div class="karte-situation">${esc(x.was)}</div>
      ${vergleichHtml(x)}
      ${x.kriterium ? `<div class="karte-zeile"><span>Kriterium:</span> ${esc(x.kriterium)}</div>` : ""}
      <div class="paar abstand-oben">
        <button type="button" class="knopf" data-aktion="bearbeiten">Bearbeiten</button>
        <button type="button" class="knopf haupt" data-aktion="auswerten">Auswerten</button>
      </div>
    </div>`;
}

function fertigKarte(x) {
  return `
    <div class="karte" role="button" tabindex="0" data-experiment-id="${esc(x.id)}" data-aktion="auswerten">
      <div class="karte-kopf"><span class="karte-zeit">${terminText(x)}</span></div>
      <div class="karte-situation">${esc(x.was)}</div>
      ${vergleichHtml(x)}
      ${x.kriterium || x.erfuellt ? `<div class="karte-zeile"><span>Kriterium:</span> ${esc(x.kriterium || "–")}${
        x.erfuellt ? ` · erfüllt: ${ERFUELLT_TEXT[x.erfuellt]}` : ""}</div>` : ""}
      ${x.notiz ? `<div class="karte-zeile"><span>Notiz:</span> ${esc(x.notiz)}</div>` : ""}
    </div>`;
}

function uebersichtZeichnen() {
  const offen = daten.experimente.filter(istOffen).sort((a, b) => a.termin.localeCompare(b.termin));
  const fertig = daten.experimente.filter((x) => !istOffen(x)).sort((a, b) => b.termin.localeCompare(a.termin));
  $("#x-offen").innerHTML = offen.length ? offen.map(offenKarte).join("")
    : `<p class="leise">Kein offenes Experiment.</p>`;
  $("#x-fertig").innerHTML = fertig.length ? fertig.map(fertigKarte).join("")
    : `<p class="leise">Noch nichts ausgewertet.</p>`;
}

// ---------- Anlegen und Bearbeiten ----------
let form = null;   // { id, was, termin, kriterium, skalen: [{ name, von, bis, spanne }], ausGedankeId }

const leereSkala = (name = "") => ({ name, von: null, bis: null, spanne: false });

function naechsteVolleStunde() {
  const d = new Date();
  d.setHours(d.getHours() + 1, 0, 0, 0);
  return lokalZeit(d);
}

function skalenVorschlaege() {
  const benutzt = daten.experimente.flatMap((x) => x.skalen.map((s) => s.name));
  const alle = [...new Set([...benutzt, ...STANDARD_SKALEN])];
  const imFormular = form.skalen.map((s) => s.name.trim().toLowerCase());
  return alle.filter((n) => !imFormular.includes(n.toLowerCase())).slice(0, 8);
}

function vorschlaegeRendern() {
  $("#x-vorschlaege").innerHTML = skalenVorschlaege().map((n) =>
    `<button type="button" class="chip" data-skala-name="${esc(n)}">+ ${esc(n)}</button>`).join("");
}

function skalenRendern() {
  vorschlaegeRendern();
  $("#x-skalen").innerHTML = form.skalen.map((s, i) => `
    <div class="skala">
      <div class="skala-kopf">
        <input type="text" value="${esc(s.name)}" data-index="${i}" data-feld="name" maxlength="40"
               placeholder="Name, z. B. unangenehm" aria-label="Name der Skala">
        ${form.skalen.length > 1
          ? `<button type="button" class="entfernen" data-aktion="weg" data-index="${i}" aria-label="Skala entfernen">×</button>` : ""}
      </div>
      ${reglerHtml({ beschriftung: s.spanne ? "von" : "Vorhersage", wert: s.von, daten: `data-index="${i}" data-teil="von"` })}
      ${s.spanne ? reglerHtml({ beschriftung: "bis", wert: s.bis, daten: `data-index="${i}" data-teil="bis"` }) : ""}
      <label class="schalter klein">
        <span>Spanne (von–bis)</span>
        <input type="checkbox" role="switch" data-aktion="spanne" data-index="${i}" ${s.spanne ? "checked" : ""}>
      </label>
    </div>`).join("");
}

function experimentZeigen(parameter) {
  const x = parameter?.id ? daten.experimente.find((e) => e.id === parameter.id) : null;
  const gedanke = parameter?.gedankeId ? daten.gedanken.find((g) => g.id === parameter.gedankeId) : null;
  form = x
    ? {
      id: x.id, was: x.was, termin: x.termin, kriterium: x.kriterium,
      skalen: x.skalen.map((s) => ({ name: s.name, von: s.vorhersage.von, bis: s.vorhersage.bis, spanne: s.vorhersage.bis != null })),
      ausGedankeId: x.ausGedankeId ?? null,
    }
    : { id: null, was: gedanke?.text ?? "", termin: naechsteVolleStunde(), kriterium: "", skalen: [leereSkala()],
      ausGedankeId: gedanke?.id ?? null };

  $("#x-titel").textContent = x ? "Experiment bearbeiten" : "Neues Experiment";
  $("#x-loeschen-feld").hidden = !x;
  $("#x-was").value = form.was;
  $("#x-termin").value = form.termin;
  $("#x-kriterium").value = form.kriterium;

  // Bilanz-Karte: nur beim Anlegen, die letzten 5 abgeschlossenen – nur Daten
  const letzte = daten.experimente.filter((e) => !istOffen(e))
    .sort((a, b) => b.termin.localeCompare(a.termin)).slice(0, 5);
  $("#bilanz").hidden = Boolean(x) || letzte.length === 0;
  $("#bilanz-liste").innerHTML = letzte.map(bilanzZeile).join("");
  skalenRendern();
}

async function experimentSpeichern(ev) {
  ev.preventDefault();
  form.was = $("#x-was").value.trim();
  form.termin = $("#x-termin").value;
  form.kriterium = $("#x-kriterium").value.trim();
  if (!form.was) { $("#x-was").focus(); return meldung("Bitte eintragen, was ansteht."); }
  if (!form.termin) return meldung("Bitte Datum und Uhrzeit angeben.");

  const skalen = [];
  for (const s of form.skalen) {
    const name = s.name.trim();
    if (!name && s.von == null) continue;                                  // ganz leer: weglassen
    if (!name) return meldung("Bitte jeder Skala einen Namen geben.");
    if (s.von == null) return meldung(`Bitte eine Zahl für „${name}“ setzen.`);
    let von = s.von;
    let bis = s.spanne ? s.bis : null;
    if (bis != null && bis < von) [von, bis] = [bis, von];
    skalen.push({ name, vorhersage: { von, bis } });
  }
  if (!skalen.length) return meldung("Bitte mindestens eine Vorhersage mit Namen und Zahl.");

  const vorher = daten.experimente.find((e) => e.id === form.id);
  const x = {
    ...(vorher ?? {}),
    id: vorher?.id ?? neueId(),
    was: form.was, termin: form.termin, kriterium: form.kriterium,
    // bei bereits ausgewerteten Skalen das Ergebnis behalten
    skalen: skalen.map((s) => ({ ...s, ergebnis: vorher?.skalen.find((a) => a.name === s.name)?.ergebnis ?? null })),
    erfuellt: vorher?.erfuellt ?? null, notiz: vorher?.notiz ?? "", ausgewertet: vorher?.ausgewertet ?? null,
    ausGedankeId: form.ausGedankeId,
    erstellt: vorher?.erstellt ?? jetztIso(),
    ...(vorher ? { geaendert: jetztIso() } : {}),
  };
  if (!(await speichern("experimente", x))) return;
  if (!vorher && form.ausGedankeId) await gedankeAlsExperiment(form.ausGedankeId, x.id);
  dauerhaftAnfragen();
  zurueck("experimente");
  meldung(vorher ? "Gespeichert ✓" : "Experiment angelegt ✓");
}

// ---------- Auswerten ----------
let auswertung = null;   // { id, skalen: [{ getrennt, gesamt, vorher, ersteMinuten, danach }], erfuellt, notiz }

function auswertungSkalenRendern() {
  const x = daten.experimente.find((e) => e.id === auswertung.id);
  $("#a-skalen").innerHTML = x.skalen.map((s, i) => {
    const a = auswertung.skalen[i];
    const regler = a.getrennt
      ? PHASEN.map((p) => reglerHtml({ beschriftung: PHASE_TEXT[p], wert: a[p], daten: `data-index="${i}" data-teil="${p}"` })).join("")
      : reglerHtml({ beschriftung: "Ergebnis", wert: a.gesamt, daten: `data-index="${i}" data-teil="gesamt"` });
    return `
      <div class="skala">
        <div class="skala-kopf"><strong>${esc(s.name)}</strong>
          <span class="leise">Vorhersage ${vorhersageText(s.vorhersage)}</span></div>
        ${regler}
        <label class="schalter klein">
          <span>getrennt: vorher / erste Minuten / danach</span>
          <input type="checkbox" role="switch" data-aktion="getrennt" data-index="${i}" ${a.getrennt ? "checked" : ""}>
        </label>
      </div>`;
  }).join("");
  for (const k of $$("#a-erfuellt .option")) k.setAttribute("aria-pressed", k.dataset.wert === auswertung.erfuellt);
}

function auswertenZeigen(parameter) {
  const x = daten.experimente.find((e) => e.id === parameter?.id);
  if (!x) return zurueck("experimente");
  auswertung = {
    id: x.id,
    skalen: x.skalen.map((s) => {
      const e = s.ergebnis ?? {};
      const getrennt = Boolean(s.ergebnis) && !("gesamt" in e);
      return { getrennt, gesamt: e.gesamt ?? null, vorher: e.vorher ?? null, ersteMinuten: e.ersteMinuten ?? null, danach: e.danach ?? null };
    }),
    erfuellt: x.erfuellt, notiz: x.notiz,
  };
  $("#a-kopf").innerHTML = `
    <div class="karte-kopf"><span class="karte-zeit">${terminText(x)}</span></div>
    <div class="karte-situation">${esc(x.was)}</div>
    ${x.kriterium ? `<div class="karte-zeile"><span>Kriterium:</span> ${esc(x.kriterium)}</div>` : ""}`;
  $("#a-notiz").value = x.notiz;
  auswertungSkalenRendern();
}

async function auswertungSpeichern(ev) {
  ev.preventDefault();
  const x = daten.experimente.find((e) => e.id === auswertung.id);
  auswertung.notiz = $("#a-notiz").value.trim();
  const skalen = x.skalen.map((s, i) => {
    const a = auswertung.skalen[i];
    let ergebnis = null;
    if (a.getrennt && PHASEN.some((p) => a[p] != null)) {
      ergebnis = Object.fromEntries(PHASEN.map((p) => [p, a[p]]));
    } else if (!a.getrennt && a.gesamt != null) {
      ergebnis = { gesamt: a.gesamt };
    }
    return { ...s, ergebnis };
  });
  if (!skalen.some((s) => s.ergebnis) && !auswertung.erfuellt) {
    return meldung("Bitte mindestens eine Zahl setzen oder das Kriterium beantworten.");
  }
  const neu = { ...x, skalen, erfuellt: auswertung.erfuellt, notiz: auswertung.notiz,
    ausgewertet: x.ausgewertet ?? jetztIso(), geaendert: jetztIso() };
  if (!(await speichern("experimente", neu))) return;
  zurueck("experimente");
  meldung("Auswertung gespeichert ✓");
}

async function experimentLoeschen(id) {
  if (!confirm("Dieses Experiment löschen?")) return;
  if (!(await loeschen("experimente", id))) return;
  zurueck("experimente");
  meldung("Experiment gelöscht");
}

// ---------- Einrichten ----------
export function experimenteEinrichten() {
  ansichtAnmelden("experimente", uebersichtZeichnen);
  ansichtAnmelden("experiment", experimentZeigen);
  ansichtAnmelden("auswerten", auswertenZeigen);

  // Hinweis auf Start, wenn ein Termin vorbei ist
  startHinweis(() => {
    const faellig = daten.experimente.filter((x) => istOffen(x) && terminVorbei(x));
    return faellig.length
      ? `<button type="button" class="hinweis-karte" data-ziel="experimente"><span><b>Experimente</b> · ${
        esc(anzahlText(faellig.length, "Termin vorbei, noch nicht ausgewertet", "Termine vorbei, noch nicht ausgewertet"))}</span></button>`
      : "";
  });

  $("#btn-x-neu").addEventListener("click", () => zeigeAnsicht("experiment"));
  $("#ansicht-experimente").addEventListener("click", (ev) => {
    const karte = ev.target.closest("[data-experiment-id]");
    const aktion = ev.target.closest("[data-aktion]")?.dataset.aktion;
    if (!karte || !aktion) return;
    zeigeAnsicht(aktion === "bearbeiten" ? "experiment" : "auswerten", { id: karte.dataset.experimentId });
  });

  // Formular "Experiment"
  $("#x-formular").addEventListener("submit", experimentSpeichern);
  $("#btn-x-abbrechen").addEventListener("click", () => zurueck("experimente"));
  $("#btn-x-loeschen").addEventListener("click", () => experimentLoeschen(form.id));
  $("#btn-x-skala").addEventListener("click", () => { form.skalen.push(leereSkala()); skalenRendern(); });
  $("#x-vorschlaege").addEventListener("click", (ev) => {
    const chip = ev.target.closest("[data-skala-name]");
    if (!chip) return;
    const leer = form.skalen.find((s) => !s.name.trim());
    if (leer) leer.name = chip.dataset.skalaName;
    else form.skalen.push(leereSkala(chip.dataset.skalaName));
    skalenRendern();
  });
  $("#x-skalen").addEventListener("input", (ev) => {
    if (ev.target.dataset.feld !== "name") return;
    form.skalen[Number(ev.target.dataset.index)].name = ev.target.value;
    vorschlaegeRendern();
  });
  $("#x-skalen").addEventListener("click", (ev) => {
    const ziel = ev.target.closest("[data-aktion]");
    if (!ziel) return;
    const i = Number(ziel.dataset.index);
    if (ziel.dataset.aktion === "weg") form.skalen.splice(i, 1);
    if (ziel.dataset.aktion === "spanne") form.skalen[i].spanne = ziel.checked;
    skalenRendern();
  });
  reglerBeobachten($("#x-skalen"), (eingabe, zahl) => {
    form.skalen[Number(eingabe.dataset.index)][eingabe.dataset.teil] = zahl;
  });

  // Formular "Auswerten"
  $("#a-formular").addEventListener("submit", auswertungSpeichern);
  $("#btn-a-abbrechen").addEventListener("click", () => zurueck("experimente"));
  $("#btn-a-loeschen").addEventListener("click", () => experimentLoeschen(auswertung.id));
  reglerBeobachten($("#a-skalen"), (eingabe, zahl) => {
    auswertung.skalen[Number(eingabe.dataset.index)][eingabe.dataset.teil] = zahl;
  });
  $("#a-skalen").addEventListener("change", (ev) => {
    if (ev.target.dataset.aktion !== "getrennt") return;
    auswertung.skalen[Number(ev.target.dataset.index)].getrennt = ev.target.checked;
    auswertungSkalenRendern();
  });
  $("#a-erfuellt").addEventListener("click", (ev) => {
    const k = ev.target.closest(".option");
    if (!k) return;
    auswertung.erfuellt = auswertung.erfuellt === k.dataset.wert ? null : k.dataset.wert;
    auswertungSkalenRendern();
  });
}
