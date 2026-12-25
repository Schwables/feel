// ============================================================
// Gedanken parken (Stufe 1 von „Gedanken sortieren“) und zur festen
// Grübelzeit anschauen. Stufe 2, das Sortieren, steht in sortieren.js.
//
// Ein geparkter Gedanke:
// { id, zeit, text, thema, status, geprueftAm, dauer, konnteStoppen, experimentId, erstellt,
//   sortierung (nur wenn angefangen, siehe sortieren.js) }
//   status: "offen" (noch nicht angeschaut) | "wichtig" (noch wichtig) | "erledigt"
//           | "hatSich" (hat sich erledigt) | "experiment" (als Experiment angelegt)
//           | "sortiert" (fertig sortiert, wartet nicht mehr)
//   geprueftAm: Tag, an dem der Status zuletzt gesetzt wurde
//
// Zur Grübelzeit "warten": alle offenen Gedanken und die, die an einem
// früheren Tag auf "noch wichtig" gesetzt wurden.
// ============================================================
import {
  $, $$, alsDatum, anzahlText, esc, heuteIso, jetztIso, jetztLokal, meldung, neueId,
  tagText, tagVon, uhrzeit, zweistellig,
} from "./hilfen.js";
import { daten, dauerhaftAnfragen, einstellungen, einstellungSetzen, loeschen, speichern } from "./speicher.js";
import { DAUER_TEXT, STATUS_TEXT } from "./woerter.js";
import { ansichtAnmelden, neuZeichnen, zeigeAnsicht } from "./navigation.js";
import { einstellungenErweitern } from "./einstellungen.js";

// ---------- Grübelzeit und Zähler ----------
export const gruebelzeit = () => ({ uhrzeit: "18:00", dauer: 15, ...(einstellungen.gruebelzeit ?? {}) });

export function gruebelzeitErreicht() {
  return new Date() >= alsDatum(`${heuteIso()}T${gruebelzeit().uhrzeit}`);
}

export function wartendeGedanken() {
  const heute = heuteIso();
  return daten.gedanken.filter((g) =>
    g.status === "offen" || (g.status === "wichtig" && (g.geprueftAm ?? "") < heute));
}

// { gesamt: 3, themen: [["Arbeit", 2], ["Maike", 1]], ohneThema: 0 } für einen Tag
export function zaehlen(datum) {
  const amTag = daten.gedanken.filter((g) => tagVon(g.zeit) === datum);
  const themen = new Map();
  let ohneThema = 0;
  for (const g of amTag) {
    if (g.thema) themen.set(g.thema, (themen.get(g.thema) ?? 0) + 1);
    else ohneThema++;
  }
  return { gesamt: amTag.length, themen: [...themen].sort((a, b) => b[1] - a[1]), ohneThema };
}

// "Arbeit 2, Maike 1, ohne Thema 1"
export function themenText(z) {
  const teile = z.themen.map(([t, n]) => `${t} ${n}`);
  if (z.ohneThema && z.themen.length) teile.push(`ohne Thema ${z.ohneThema}`);
  return teile.join(", ");
}

// Zuletzt benutzte Themen, neuestes zuerst
function letzteThemen(max = 8) {
  const sortiert = [...daten.gedanken].sort((a, b) => b.zeit.localeCompare(a.zeit));
  return [...new Set(sortiert.map((g) => g.thema).filter(Boolean))].slice(0, max);
}

// Was der Knopf zum Sortieren bei diesem Gedanken anbietet
const sortierKnopfText = (g) =>
  (g.sortierung?.fertig ? "Ergebnis ansehen" : g.sortierung ? "Weiter sortieren" : "Sortieren");

// ---------- Dialog "Gedanke parken" ----------
// Nach dem Parken wechselt der Dialog vom Formular zur Frage „Später“ oder „Jetzt sortieren“.
// Der Gedanke ist da schon gespeichert – Schließen heißt einfach „Später“.
let bearbeitetId = null;
let auswahl = { dauer: null, konnteStoppen: null };

function parkOptionenRendern() {
  for (const k of $$("#park-dialog .option")) {
    const feld = k.parentElement.dataset.park;
    const wert = feld === "konnteStoppen" ? k.dataset.wert === "ja" : k.dataset.wert;
    k.setAttribute("aria-pressed", auswahl[feld] === wert);
  }
}

function themenRendern() {
  const aktuell = $("#p-thema").value.trim();
  $("#p-themen").innerHTML = letzteThemen().map((t) =>
    `<button type="button" class="chip" data-thema="${esc(t)}" aria-pressed="${t === aktuell}">${esc(t)}</button>`).join("");
}

// Öffnet den Dialog: ohne id zum Parken, mit id zum Bearbeiten
export function gedankeParken(id = null) {
  const g = id ? daten.gedanken.find((x) => x.id === id) : null;
  bearbeitetId = g?.id ?? null;
  auswahl = { dauer: g?.dauer ?? null, konnteStoppen: g?.konnteStoppen ?? null };
  $("#park-titel").textContent = g ? "Gedanke bearbeiten" : "Gedanke parken";
  $("#park-speichern").textContent = g ? "Speichern" : "Parken";
  $("#btn-park-loeschen").hidden = !g;
  $("#btn-park-sortieren").hidden = !g || Boolean(g.sortierung?.fertig);
  if (g) $("#btn-park-sortieren").textContent = sortierKnopfText(g);
  $("#park-formular").hidden = false;
  $("#park-danach").hidden = true;
  $("#park-hinweis").hidden = true;
  $("#p-text").value = g?.text ?? "";
  $("#p-thema").value = g?.thema ?? "";
  $("#p-mehr").open = Boolean(g && (g.dauer || g.konnteStoppen !== null));
  themenRendern();
  parkOptionenRendern();
  $("#park-dialog").showModal();
  if (!g) $("#p-text").focus();   // Tastatur geht sofort auf
}
export const gedankeBearbeiten = (id) => gedankeParken(id);

// Speichert den Inhalt des Dialogs. Gibt den Gedanken zurück oder null, wenn es nicht ging.
async function gedankeAusDialogSpeichern() {
  const text = $("#p-text").value.trim();
  if (!text) {
    $("#park-hinweis").hidden = false;   // eine Meldung unten wäre vom Dialog verdeckt
    $("#p-text").focus();
    return null;
  }
  const vorher = daten.gedanken.find((x) => x.id === bearbeitetId);
  const g = {
    ...(vorher ?? {}),                   // auch die Sortierung bleibt erhalten
    id: vorher?.id ?? neueId(),
    zeit: vorher?.zeit ?? jetztLokal(),
    text,
    thema: $("#p-thema").value.trim(),
    status: vorher?.status ?? "offen",
    geprueftAm: vorher?.geprueftAm ?? null,
    dauer: auswahl.dauer,
    konnteStoppen: auswahl.konnteStoppen,
    experimentId: vorher?.experimentId ?? null,
    erstellt: vorher?.erstellt ?? jetztIso(),
    ...(vorher ? { geaendert: jetztIso() } : {}),
  };
  if (!(await speichern("gedanken", g))) return null;
  dauerhaftAnfragen();
  return g;
}

let speichertGerade = false;   // doppeltes Antippen soll nicht zweimal parken
async function parkSpeichern() {
  if (speichertGerade) return;
  speichertGerade = true;
  const bearbeiten = Boolean(bearbeitetId);
  const g = await gedankeAusDialogSpeichern();
  speichertGerade = false;
  if (!g) return;
  neuZeichnen();
  if (bearbeiten) {
    $("#park-dialog").close();
    meldung("Gespeichert ✓");
    return;
  }
  bearbeitetId = g.id;
  document.activeElement?.blur();        // Tastatur schließen
  $("#park-formular").hidden = true;
  $("#park-danach").hidden = false;
  $("#park-danach-text").textContent = `„${g.text}“`;
}

function sortierenOeffnen(id) {
  $("#park-dialog").close();
  zeigeAnsicht("sortieren", { id });
}

// ---------- Ansicht "Grübelzeit" ----------
// Gilt ein Status als heute gewählt? "noch wichtig" von einem früheren Tag muss heute
// neu entschieden werden und erscheint darum nicht gedrückt.
const istGewaehlt = (g, status) => g.status === status && !(status === "wichtig" && g.geprueftAm !== heuteIso());

function gedankeKarte(g) {
  const extra = [g.thema, `${tagVon(g.zeit) === heuteIso() ? "" : tagText(tagVon(g.zeit), true) + " "}${uhrzeit(g.zeit)}`,
    DAUER_TEXT[g.dauer], g.konnteStoppen === true ? "konnte stoppen" : g.konnteStoppen === false ? "konnte nicht stoppen" : ""]
    .filter(Boolean).join(" · ");
  const knopf = (status, text) =>
    `<button type="button" class="option" data-status="${status}" aria-pressed="${istGewaehlt(g, status)}"><strong>${text}</strong></button>`;
  return `
    <div class="gedanke-karte" data-gedanke-id="${esc(g.id)}">
      <p class="karte-text">${esc(g.text)}</p>
      <div class="karte-kopf"><span class="karte-zeit">${esc(extra)}</span>
        <button type="button" class="text-knopf" data-aktion="bearbeiten">bearbeiten</button></div>
      <div class="optionen">
        <button type="button" class="option breit" data-aktion="sortieren"><strong>${sortierKnopfText(g)}</strong></button>
        ${knopf("wichtig", "noch wichtig")}${knopf("erledigt", "erledigt")}
        ${knopf("hatSich", "hat sich erledigt")}
        ${g.status === "experiment"
          ? `<button type="button" class="option" aria-pressed="true" data-status="experiment"><strong>Experiment</strong></button>`
          : `<button type="button" class="option" data-aktion="experiment"><strong>→ Experiment</strong></button>`}
      </div>
    </div>`;
}

let timerTakt = null;

function timerRendern() {
  const start = einstellungen.gruebelStart;
  const { dauer } = gruebelzeit();
  clearInterval(timerTakt);
  if (!start) {
    $("#g-timer-text").textContent = `${dauer} Minuten`;
    $("#btn-g-timer").textContent = "Starten";
    return;
  }
  const ende = new Date(start).getTime() + dauer * 60000;
  const zeichnen = () => {
    const rest = Math.max(0, Math.round((ende - Date.now()) / 1000));
    $("#g-timer-text").textContent = rest > 0
      ? `noch ${Math.floor(rest / 60)}:${zweistellig(rest % 60)}`
      : `Die ${dauer} Minuten sind um.`;
    if (rest === 0) clearInterval(timerTakt);
  };
  zeichnen();
  $("#btn-g-timer").textContent = "Beenden";
  timerTakt = setInterval(() => {
    if ($("#ansicht-gruebeln").hidden) return clearInterval(timerTakt);
    zeichnen();
  }, 1000);
}

function gruebelnZeichnen() {
  const heute = heuteIso();
  const gz = gruebelzeit();
  $("#g-zeit").textContent = `${gz.uhrzeit} · ${gz.dauer} min`;
  timerRendern();

  const heutige = daten.gedanken.filter((g) => tagVon(g.zeit) === heute).sort((a, b) => a.zeit.localeCompare(b.zeit));
  // ältere Gedanken: die noch warten und die heute schon entschieden wurden
  const wartend = new Set(wartendeGedanken().map((g) => g.id));
  const frueher = daten.gedanken
    .filter((g) => tagVon(g.zeit) < heute && (wartend.has(g.id) || g.geprueftAm === heute))
    .sort((a, b) => a.zeit.localeCompare(b.zeit));
  const z = zaehlen(heute);
  $("#g-zaehler").textContent = z.gesamt
    ? `Heute geparkt: ${z.gesamt}${themenText(z) ? " · " + themenText(z) : ""}`
    : "Heute noch nichts geparkt.";
  $("#g-heute").innerHTML = heutige.map(gedankeKarte).join("");
  $("#g-frueher-titel").hidden = frueher.length === 0;
  $("#g-frueher").innerHTML = frueher.map(gedankeKarte).join("");

  // Verlauf der letzten 14 Tage mit Gedanken (ohne heute)
  const tage = [...new Set(daten.gedanken.map((g) => tagVon(g.zeit)))].filter((t) => t < heute).sort().reverse().slice(0, 14);
  $("#g-verlauf-titel").hidden = tage.length === 0;
  $("#g-verlauf").innerHTML = tage.map((t) => {
    const zt = zaehlen(t);
    return `<li>${tagText(t, true)}: <b>${zt.gesamt}</b>${themenText(zt) ? ` (${esc(themenText(zt))})` : ""}</li>`;
  }).join("");
}

async function statusSetzen(id, status) {
  const g = daten.gedanken.find((x) => x.id === id);
  if (!g) return;
  const ohne = g.sortierung?.fertig ? "sortiert" : "offen";
  const neu = istGewaehlt(g, status) ? ohne : status;      // nochmal antippen hebt auf
  await speichern("gedanken", { ...g, status: neu, geprueftAm: neu === "offen" ? null : heuteIso(), geaendert: jetztIso() });
  gruebelnZeichnen();
}

// Ein Experiment wurde aus einem Gedanken angelegt (Aufruf aus experimente.js)
export async function gedankeAlsExperiment(gedankeId, experimentId) {
  const g = daten.gedanken.find((x) => x.id === gedankeId);
  if (!g) return;
  await speichern("gedanken", { ...g, status: "experiment", experimentId, geprueftAm: heuteIso(), geaendert: jetztIso() });
}

// ---------- Erinnerung ----------
// Eine Benachrichtigung zur festen Uhrzeit bei GESCHLOSSENER App bräuchte einen Push-Dienst
// im Internet – den gibt es hier bewusst nicht. Feel erinnert darum nur, solange es offen
// ist oder noch im Hintergrund läuft. Beim Öffnen erscheint zusätzlich die Hinweiskarte.
let erinnerungTimer = null;

export const benachrichtigungMoeglich = () => "Notification" in window && "serviceWorker" in navigator;

export function erinnerungPlanen() {
  clearTimeout(erinnerungTimer);
  if (!einstellungen.erinnerung || !benachrichtigungMoeglich() || Notification.permission !== "granted") return;
  const ms = alsDatum(`${heuteIso()}T${gruebelzeit().uhrzeit}`) - Date.now();
  if (ms > 0) erinnerungTimer = setTimeout(erinnern, ms);
}

async function erinnern() {
  if (einstellungen.letzteErinnerung === heuteIso()) return;
  const anzahl = wartendeGedanken().length;
  if (!anzahl) return;
  try {
    const reg = await navigator.serviceWorker.ready;
    await reg.showNotification("Feel · Grübelzeit", {
      body: `${anzahlText(anzahl, "geparkter Gedanke wartet", "geparkte Gedanken warten")}.`,
      tag: "gruebelzeit", icon: "icon-192.png",
    });
    await einstellungSetzen("letzteErinnerung", heuteIso());
  } catch { /* dann eben nur die Hinweiskarte */ }
}

// ---------- Teil in den Einstellungen ----------
function einstellungenRendern() {
  const gz = gruebelzeit();
  $("#e-gruebel-uhrzeit").value = gz.uhrzeit;
  for (const k of $$("#e-gruebel-dauer .option")) k.setAttribute("aria-pressed", Number(k.dataset.wert) === gz.dauer);

  const el = $("#e-erinnerung");
  const schalter = $("#e-erinnerung-schalter");
  schalter.hidden = true;
  $("#btn-erlauben").hidden = true;
  if (!benachrichtigungMoeglich()) {
    el.textContent = "Dieser Browser kann hier keine Benachrichtigungen zeigen. Feel zeigt die Grübelzeit beim Öffnen an.";
  } else if (Notification.permission === "denied") {
    el.textContent = "Benachrichtigungen sind für Feel blockiert. Ändern lässt sich das in den Chrome-Einstellungen unter Website-Einstellungen.";
  } else if (Notification.permission === "default") {
    el.textContent = "Feel kann zur Grübelzeit eine Benachrichtigung zeigen – nur solange es offen ist oder im Hintergrund läuft.";
    $("#btn-erlauben").hidden = false;
  } else {
    el.textContent = "Kommt nur, solange Feel offen ist oder im Hintergrund läuft. Verlässlicher ist ein täglicher Wecker am Handy.";
    schalter.hidden = false;
    $("#e-erinnerung-an").checked = Boolean(einstellungen.erinnerung);
  }
}

// Änderungen nacheinander speichern, damit eine schnelle zweite die erste nicht überschreibt
let gruebelzeitKette = Promise.resolve();
function gruebelzeitSetzen(teil) {
  gruebelzeitKette = gruebelzeitKette.then(async () => {
    await einstellungSetzen("gruebelzeit", { ...gruebelzeit(), ...teil });
    erinnerungPlanen();
    einstellungenRendern();
  });
  return gruebelzeitKette;
}

// ---------- Einrichten ----------
export function gruebelnEinrichten() {
  ansichtAnmelden("gruebeln", gruebelnZeichnen);
  einstellungenErweitern(einstellungenRendern);

  // Dialog
  const dialog = $("#park-dialog");
  $("#park-formular").addEventListener("submit", (ev) => { ev.preventDefault(); parkSpeichern(); });
  $("#btn-park-abbrechen").addEventListener("click", () => dialog.close());
  $("#btn-park-spaeter").addEventListener("click", () => dialog.close());
  $("#btn-park-jetzt").addEventListener("click", () => sortierenOeffnen(bearbeitetId));
  $("#btn-park-sortieren").addEventListener("click", async () => {
    const g = await gedankeAusDialogSpeichern();   // Änderungen im Dialog nicht verlieren
    if (g) sortierenOeffnen(g.id);
  });
  $("#p-text").addEventListener("keydown", (ev) => {
    if (ev.key === "Enter" && !ev.shiftKey) { ev.preventDefault(); parkSpeichern(); }
  });
  $("#p-thema").addEventListener("keydown", (ev) => {
    if (ev.key === "Enter") { ev.preventDefault(); parkSpeichern(); }
  });
  $("#p-thema").addEventListener("input", themenRendern);
  $("#p-themen").addEventListener("click", (ev) => {
    const chip = ev.target.closest("[data-thema]");
    if (!chip) return;
    $("#p-thema").value = $("#p-thema").value.trim() === chip.dataset.thema ? "" : chip.dataset.thema;
    themenRendern();
  });
  $("#p-mehr").addEventListener("click", (ev) => {
    const k = ev.target.closest(".option");
    if (!k) return;
    const feld = k.parentElement.dataset.park;
    const wert = feld === "konnteStoppen" ? k.dataset.wert === "ja" : k.dataset.wert;
    auswahl[feld] = auswahl[feld] === wert ? null : wert;
    parkOptionenRendern();
  });
  $("#btn-park-loeschen").addEventListener("click", async () => {
    if (!confirm("Diesen Gedanken löschen?")) return;
    if (!(await loeschen("gedanken", bearbeitetId))) return;
    dialog.close();
    neuZeichnen();
    meldung("Gedanke gelöscht");
  });

  // Ansicht
  $("#ansicht-gruebeln").addEventListener("click", (ev) => {
    const karte = ev.target.closest("[data-gedanke-id]");
    if (!karte) return;
    const id = karte.dataset.gedankeId;
    const ziel = ev.target.closest("[data-status], [data-aktion]");
    if (!ziel) return;
    if (ziel.dataset.aktion === "bearbeiten") gedankeParken(id);
    else if (ziel.dataset.aktion === "sortieren") zeigeAnsicht("sortieren", { id });
    else if (ziel.dataset.aktion === "experiment") zeigeAnsicht("experiment", { gedankeId: id });
    else if (ziel.dataset.status && ziel.dataset.status !== "experiment") statusSetzen(id, ziel.dataset.status);
  });
  $("#btn-g-timer").addEventListener("click", async () => {
    await einstellungSetzen("gruebelStart", einstellungen.gruebelStart ? undefined : jetztIso());
    timerRendern();
  });

  // Einstellungen
  $("#e-gruebel-uhrzeit").addEventListener("change", (ev) => {
    if (/^\d{2}:\d{2}$/.test(ev.target.value)) gruebelzeitSetzen({ uhrzeit: ev.target.value });
  });
  $("#e-gruebel-dauer").addEventListener("click", (ev) => {
    const k = ev.target.closest(".option");
    if (k) gruebelzeitSetzen({ dauer: Number(k.dataset.wert) });
  });
  $("#btn-erlauben").addEventListener("click", async () => {
    const antwort = await Notification.requestPermission();
    if (antwort === "granted") await einstellungSetzen("erinnerung", true);
    erinnerungPlanen();
    einstellungenRendern();
  });
  $("#e-erinnerung-an").addEventListener("change", async (ev) => {
    await einstellungSetzen("erinnerung", ev.target.checked);
    erinnerungPlanen();
  });

  erinnerungPlanen();
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") erinnerungPlanen();
  });
}
