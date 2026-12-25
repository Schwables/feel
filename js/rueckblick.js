// ============================================================
// Abendrückblick: ein Rückblick pro Tag und die Wochenübersicht.
//
// Ein Rückblick:
// { id: "rueckblick-2026-12-24", datum: "2026-12-24",
//   punkte: ["…", "…"],        (bis zu 5, nur ausgefüllte)
//   dankbar: "…", erstellt, geaendert }
// Die id folgt aus dem Datum. Darum kann es pro Tag nur einen geben.
//
// Wie beim Schnell-Check wird halb Ausgefülltes als "Entwurf" in den
// Einstellungen gemerkt und übersteht das Schließen der App.
//
// Bewusst nicht vorhanden: Zähler, Serien, Hinweise auf Tage ohne Rückblick.
// ============================================================
import { $, $$, alsDatum, datumIso, esc, heuteIso, jetztIso, meldung, tagText, wochentag } from "./hilfen.js";
import {
  daten, dauerhaftAnfragen, einstellungen, einstellungSetzen, loeschen, speichern, verschieben,
} from "./speicher.js";
import { ansichtAnmelden, ersetzen, neuZeichnen, zeigeAnsicht, zurueck } from "./navigation.js";

export const ANZAHL_FELDER = 5;
const TAGESWECHSEL = 4;   // bis 4 Uhr nachts gehört der Rückblick noch zum Vortag

export const rueckblickId = (datum) => `rueckblick-${datum}`;
const rueckblickVon = (datum) => daten.rueckblicke.find((r) => r.datum === datum);

// ---------- Datum ----------
const verschoben = (datum, tage) => {
  const d = alsDatum(datum);
  d.setDate(d.getDate() + tage);
  return datumIso(d);
};

// Um 23:30 der heutige Tag, um 0:30 noch der Vortag, ab 4:00 wieder der heutige
export function vorgeschlagenerTag(jetzt = new Date()) {
  const heute = datumIso(jetzt);
  return jetzt.getHours() < TAGESWECHSEL ? verschoben(heute, -1) : heute;
}

// "heute · Do, 24.12.2026"
function tagMitName(datum) {
  const heute = heuteIso();
  const name = datum === heute ? "heute · " : datum === verschoben(heute, -1) ? "gestern · " : "";
  return name + tagText(datum);
}

// ---------- Entwurf ----------
// bearbeitetId: null = neuer Rückblick, sonst die id des bearbeiteten
function formFuerTag(datum) {
  const r = rueckblickVon(datum);
  return {
    datum,
    felder: Array.from({ length: ANZAHL_FELDER }, (_, i) => r?.punkte[i] ?? ""),
    dankbar: r?.dankbar ?? "",
    bearbeitetId: r?.id ?? null,
    beruehrt: false,   // etwas eingegeben, das noch nicht gespeichert ist?
  };
}

let form = null;

let merkTimer = null;
function entwurfMerken() {
  form.beruehrt = true;
  knoepfeRendern();
  clearTimeout(merkTimer);
  merkTimer = setTimeout(entwurfJetztMerken, 250);
}
function entwurfJetztMerken() {
  clearTimeout(merkTimer);
  merkTimer = null;
  return einstellungSetzen("rueckblickEntwurf", structuredClone(form));
}
function entwurfVergessen() {
  clearTimeout(merkTimer);
  merkTimer = null;
  form.beruehrt = false;
  return einstellungSetzen("rueckblickEntwurf", undefined);
}

// ---------- Eingabe anzeigen ----------
function tagRendern() {
  const urspruenglich = daten.rueckblicke.find((r) => r.id === form.bearbeitetId)?.datum;
  $("#r-tag-text").textContent = tagMitName(form.datum)
    + (urspruenglich && urspruenglich !== form.datum ? ` (bisher ${tagText(urspruenglich, true)})` : "");
  $("#r-datum").value = form.datum;
  $("#r-datum").max = heuteIso();
}

function knoepfeRendern() {
  $("#btn-r-leeren").textContent = form.bearbeitetId ? "Abbrechen" : "Leeren";
  $("#btn-r-leeren").hidden = !form.beruehrt;
  $("#r-loeschen-feld").hidden = !form.bearbeitetId;
}

function formularFuellen() {
  for (const el of $$("#r-felder input")) el.value = form.felder[Number(el.dataset.index)];
  $("#r-dankbar").value = form.dankbar;
  $("#r-datum-zeile").hidden = true;
  tagRendern();
  knoepfeRendern();
}

const verwerfenFrage = (frage) =>
  confirm(`${frage}\n\nDeine Eingaben für ${tagText(form.datum)} sind noch nicht gespeichert und gehen dabei verloren.`);

// Ansicht öffnen: parameter = { datum } für einen bestimmten Tag, sonst der vorgeschlagene
async function rueckblickZeigen(parameter) {
  const gewuenscht = parameter?.datum ?? null;
  if (form?.beruehrt) {
    if (gewuenscht && gewuenscht !== form.datum) {
      if (!verwerfenFrage(`${tagText(gewuenscht)} öffnen?`)) return zurueck();
      await entwurfVergessen();
      form = formFuerTag(gewuenscht);
    }
  } else {
    form = formFuerTag(gewuenscht ?? vorgeschlagenerTag());
  }
  formularFuellen();
}

// ---------- Datum ändern ----------
async function tagOeffnen(datum) {
  if (form.beruehrt) await entwurfVergessen();
  form = formFuerTag(datum);
  ersetzen("rueckblick", { datum });
}

// Eingaben bleiben stehen, nur das Datum wechselt
function tagWechseln(datum) {
  form.datum = datum;
  if (form.beruehrt) entwurfMerken();
  ersetzen("rueckblick", { datum });
}

function datumGeaendert(neu) {
  if (!neu || neu < "2000-01-01" || neu === form.datum) return;
  if (neu > heuteIso()) {
    meldung("Dieser Tag liegt noch in der Zukunft.");
    return tagRendern();
  }
  const ziel = rueckblickVon(neu);
  if (ziel && ziel.id !== form.bearbeitetId) {      // dort steht schon einer: öffnen
    if (form.beruehrt && !verwerfenFrage(`Für ${tagText(neu)} gibt es schon einen Rückblick. Öffnen?`)) return tagRendern();
    return tagOeffnen(neu);
  }
  if (ziel || !form.bearbeitetId) return tagWechseln(neu);
  // Ein gespeicherter Rückblick ist offen und der andere Tag ist frei: Was ist gemeint?
  $("#btn-r-verschieben").textContent = `Diesen Rückblick auf ${tagText(neu)} verschieben`;
  $("#btn-r-neu").textContent = `Neuen Rückblick für ${tagText(neu)} beginnen`;
  $("#r-datum-dialog").dataset.datum = neu;
  $("#r-datum-dialog").showModal();
}

// ---------- Speichern ----------
async function rueckblickSpeichern(ev) {
  ev.preventDefault();
  const punkte = form.felder.map((t) => t.trim()).filter(Boolean);
  const dankbar = form.dankbar.trim();
  if (!punkte.length && !dankbar) return meldung("Bitte mindestens ein Feld ausfüllen.");

  const id = rueckblickId(form.datum);
  if (id !== form.bearbeitetId && rueckblickVon(form.datum)) {
    return meldung(`Für ${tagText(form.datum)} gibt es schon einen Rückblick.`);
  }
  const vorher = daten.rueckblicke.find((r) => r.id === form.bearbeitetId);
  const r = {
    ...(vorher ?? {}),
    id, datum: form.datum, punkte, dankbar,
    erstellt: vorher?.erstellt ?? jetztIso(),
    ...(vorher ? { geaendert: jetztIso() } : {}),
  };
  const geklappt = vorher && vorher.id !== id
    ? await verschieben("rueckblicke", vorher.id, r)
    : await speichern("rueckblicke", r);
  if (!geklappt) return;
  dauerhaftAnfragen();
  await entwurfVergessen();
  zurueck();
  meldung(vorher ? "Änderung gespeichert ✓" : "Gespeichert ✓");
}

// ---------- Wochenübersicht ----------
// Montag der Woche, in der ein Datum liegt
export const wochenbeginn = (datum) => verschoben(datum, -((alsDatum(datum).getDay() + 6) % 7));

// "21.12. – 27.12.2026", über den Jahreswechsel "28.12.2026 – 03.01.2027"
function wochenTitel(montag) {
  const sonntag = verschoben(montag, 6);
  const ohneWochentag = (datum, kurz) => tagText(datum, kurz).slice(4);
  return `${ohneWochentag(montag, montag.slice(0, 4) === sonntag.slice(0, 4))} – ${ohneWochentag(sonntag)}`;
}

let nachbarwochen = { frueher: null, spaeter: null };

function wocheZeigen(parameter) {
  const montag = wochenbeginn(parameter?.datum ?? vorgeschlagenerTag());
  const sonntag = verschoben(montag, 6);
  const woche = daten.rueckblicke.filter((r) => r.datum >= montag && r.datum <= sonntag)
    .sort((a, b) => a.datum.localeCompare(b.datum));

  // Geblättert wird nur zu Wochen, in denen etwas steht, und zur aktuellen
  const wochen = [...new Set([...daten.rueckblicke.map((r) => wochenbeginn(r.datum)), wochenbeginn(vorgeschlagenerTag())])].sort();
  nachbarwochen = {
    frueher: wochen.filter((w) => w < montag).pop() ?? null,
    spaeter: wochen.find((w) => w > montag) ?? null,
  };
  $("#w-titel").textContent = wochenTitel(montag);
  $("#btn-w-frueher").disabled = !nachbarwochen.frueher;
  $("#btn-w-spaeter").disabled = !nachbarwochen.spaeter;

  // Alle Punkte untereinander; der Wochentag steht nur bei der ersten Zeile eines Tages
  const block = (titel, texteVon) => {
    const zeilen = woche.flatMap((r) => texteVon(r).map((text, i) => `
      <button type="button" class="woche-zeile" data-datum="${r.datum}" aria-label="${esc(`${tagText(r.datum)}: ${text}`)}">
        <span class="woche-tag">${i === 0 ? wochentag(r.datum) : ""}</span><span>${esc(text)}</span>
      </button>`));
    return zeilen.length ? `<h2 class="abschnitt">${titel}</h2><div class="woche-block">${zeilen.join("")}</div>` : "";
  };
  $("#w-inhalt").innerHTML = block("Getan / stolz", (r) => r.punkte)
    + block("Dankbar", (r) => (r.dankbar ? [r.dankbar] : []))
    || `<p class="leer">In dieser Woche steht noch nichts.</p>`;
}

// ---------- Einrichten ----------
export function rueckblickEinrichten() {
  const gemerkt = einstellungen.rueckblickEntwurf;
  form = gemerkt?.beruehrt ? structuredClone(gemerkt) : null;

  $("#r-felder").innerHTML = Array.from({ length: ANZAHL_FELDER }, (_, i) => `
    <input type="text" data-index="${i}" maxlength="200" enterkeyhint="next" aria-label="Punkt ${i + 1} von ${ANZAHL_FELDER}">`).join("");

  ansichtAnmelden("rueckblick", rueckblickZeigen);
  ansichtAnmelden("woche", wocheZeigen);

  const f = $("#r-formular");
  f.addEventListener("submit", rueckblickSpeichern);
  f.addEventListener("input", (ev) => {
    if (ev.target.dataset.index) form.felder[Number(ev.target.dataset.index)] = ev.target.value;
    else if (ev.target.id === "r-dankbar") form.dankbar = ev.target.value;
    else return;
    entwurfMerken();
  });
  // Enter springt ins nächste Feld, statt zu speichern
  f.addEventListener("keydown", (ev) => {
    if (ev.key !== "Enter" || ev.target.type !== "text") return;
    ev.preventDefault();
    const felder = $$('input[type="text"]', f);
    const naechstes = felder[felder.indexOf(ev.target) + 1];
    if (naechstes) naechstes.focus(); else ev.target.blur();
  });

  $("#btn-r-datum").addEventListener("click", () => {
    $("#r-datum-zeile").hidden = false;
    $("#r-datum").focus();
  });
  $("#r-datum").addEventListener("change", (ev) => datumGeaendert(ev.target.value));

  const dialog = $("#r-datum-dialog");
  $("#btn-r-verschieben").addEventListener("click", () => {
    dialog.close();
    form.beruehrt = true;
    tagWechseln(dialog.dataset.datum);
  });
  $("#btn-r-neu").addEventListener("click", () => {
    dialog.close();
    if (form.beruehrt && !verwerfenFrage("Neuen Rückblick beginnen?")) return tagRendern();
    tagOeffnen(dialog.dataset.datum);
  });
  $("#btn-r-doch-nicht").addEventListener("click", () => { dialog.close(); tagRendern(); });
  dialog.addEventListener("close", tagRendern);   // Zurück-Geste: Datumsfeld ebenfalls zurücksetzen

  $("#btn-r-leeren").addEventListener("click", async () => {
    if (!confirm(form.bearbeitetId ? "Deine Änderungen verwerfen?" : "Alle Eingaben in diesem Rückblick verwerfen?")) return;
    const datum = daten.rueckblicke.find((r) => r.id === form.bearbeitetId)?.datum ?? form.datum;
    await tagOeffnen(datum);
  });
  $("#btn-r-loeschen").addEventListener("click", async () => {
    const r = daten.rueckblicke.find((x) => x.id === form.bearbeitetId);
    if (!r || !confirm(`Den Rückblick vom ${tagText(r.datum)} löschen?`)) return;
    if (!(await loeschen("rueckblicke", r.id))) return;
    await entwurfVergessen();
    zurueck();
    meldung("Rückblick gelöscht");
  });

  $("#btn-r-woche").addEventListener("click", () => zeigeAnsicht("woche", { datum: form.datum }));
  $("#btn-w-frueher").addEventListener("click", () => ersetzen("woche", { datum: nachbarwochen.frueher }));
  $("#btn-w-spaeter").addEventListener("click", () => ersetzen("woche", { datum: nachbarwochen.spaeter }));
  $("#w-inhalt").addEventListener("click", (ev) => {
    const zeile = ev.target.closest("[data-datum]");
    if (zeile) zeigeAnsicht("rueckblick", { datum: zeile.dataset.datum });
  });

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") {
      if (merkTimer) entwurfJetztMerken();
    } else if (!$("#ansicht-rueckblick").hidden && !form.beruehrt) {
      neuZeichnen();   // vielleicht ist inzwischen ein neuer Tag
    }
  });
}
