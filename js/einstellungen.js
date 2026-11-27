// ============================================================
// Einstellungen: eigene Wörter für die Listen, Grübelzeit,
// Erinnerung, Darstellung hell/dunkel, Überblick über den Speicher.
// ============================================================
import { $, $$, anzahlText, esc, meldung } from "./hilfen.js";
import { BEREICHE, daten, einstellungen, einstellungSetzen, istDauerhaft } from "./speicher.js";
import { eigeneWoerter, STANDARD, woerter } from "./woerter.js";
import { ansichtAnmelden } from "./navigation.js";
import { APP_VERSION } from "./version.js";

// ---------- Darstellung hell/dunkel ----------
// "system" = wie am Handy eingestellt. Zusätzlich im localStorage gespiegelt, damit
// index.html die Farbe schon vor dem ersten Zeichnen setzen kann (kein Aufblitzen).
export function darstellungAnwenden() {
  const wahl = einstellungen.darstellung ?? "system";
  if (wahl === "system") delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = wahl;
  try { localStorage.setItem("feel.darstellung", wahl); } catch { /* egal */ }
  const farbe = getComputedStyle(document.body).backgroundColor;
  document.querySelector('meta[name="theme-color"]').setAttribute("content", farbe);
}
matchMedia("(prefers-color-scheme: dark)").addEventListener("change", darstellungAnwenden);

// ---------- Wörter ----------
const ARTEN = { angenehm: "Angenehm", unangenehm: "Unangenehm", koerper: "Körper" };

function woerterRendern() {
  for (const art of Object.keys(ARTEN)) {
    const fest = STANDARD[art].map((w) => `<span class="wort">${esc(w)}</span>`).join("");
    const eigen = eigeneWoerter(art).map((w) => `
      <span class="wort eigenes">${esc(w)}
        <button type="button" class="entfernen" data-art="${art}" data-wort="${esc(w)}" aria-label="${esc(w)} entfernen">×</button>
      </span>`).join("");
    $(`#w-${art}`).innerHTML = fest + eigen;
  }
}

async function wortHinzufuegen(art, wort) {
  wort = wort.trim();
  if (!wort) return false;
  // Gefühlswörter dürfen in keiner der beiden Gefühlslisten schon vorkommen
  const vergleich = art === "koerper" ? woerter("koerper") : [...woerter("angenehm"), ...woerter("unangenehm")];
  if (vergleich.some((w) => w.toLowerCase() === wort.toLowerCase())) {
    meldung(`„${wort}“ steht schon in der Liste.`);
    return false;
  }
  const alle = structuredClone(einstellungen.eigeneWoerter ?? {});
  alle[art] = [...(alle[art] ?? []), wort];
  if (!(await einstellungSetzen("eigeneWoerter", alle))) return false;
  woerterRendern();
  meldung(`„${wort}“ hinzugefügt ✓`);
  return true;
}

async function wortEntfernen(art, wort) {
  if (!confirm(`„${wort}“ aus der Liste nehmen?\n\nGespeicherte Einträge mit diesem Wort bleiben, wie sie sind.`)) return;
  const alle = structuredClone(einstellungen.eigeneWoerter ?? {});
  alle[art] = (alle[art] ?? []).filter((w) => w !== wort);
  if (await einstellungSetzen("eigeneWoerter", alle)) woerterRendern();
}

// ---------- Darstellung und Speicher ----------
function darstellungRendern() {
  const wahl = einstellungen.darstellung ?? "system";
  for (const k of $$("#darstellung .option")) k.setAttribute("aria-pressed", k.dataset.wert === wahl);
}

const NAMEN = {
  schnellchecks: ["Schnell-Check", "Schnell-Checks"], gedanken: ["Gedanke", "Gedanken"],
  experimente: ["Experiment", "Experimente"], saetze: ["Satz", "Sätze"],
  eintraege: ["alter Eintrag", "alte Einträge"], kurzchecks: ["alter Kurz-Check", "alte Kurz-Checks"],
};

async function speicherRendern() {
  const teile = BEREICHE.filter((b) => daten[b].length).map((b) => anzahlText(daten[b].length, ...NAMEN[b]));
  const dauerhaft = await istDauerhaft();
  $("#speicher-info").textContent = `${teile.join(", ") || "Noch nichts gespeichert"}. `
    + (dauerhaft
      ? "Der Browser hat zugesagt, die Daten nicht von selbst aufzuräumen."
      : "Der Browser hat (noch) nicht zugesagt, die Daten dauerhaft zu behalten – das Backup bleibt wichtig.");
}

// Andere Module (Grübelzeit) hängen hier ihre Teile an
const weitereZeichner = [];
export const einstellungenErweitern = (zeichnen) => weitereZeichner.push(zeichnen);

function einstellungenZeichnen() {
  woerterRendern();
  darstellungRendern();
  speicherRendern();
  for (const z of weitereZeichner) z();
}

export function einstellungenEinrichten() {
  ansichtAnmelden("einstellungen", einstellungenZeichnen);
  $("#einst-version").textContent = `Feel · Version ${APP_VERSION}`;

  for (const formular of $$("form[data-wort-art]")) {
    formular.addEventListener("submit", async (ev) => {
      ev.preventDefault();
      const feld = formular.querySelector("input");
      if (await wortHinzufuegen(formular.dataset.wortArt, feld.value)) feld.value = "";
    });
  }
  $("#woerter").addEventListener("click", (ev) => {
    const knopf = ev.target.closest(".entfernen");
    if (knopf) wortEntfernen(knopf.dataset.art, knopf.dataset.wort);
  });
  $("#darstellung").addEventListener("click", async (ev) => {
    const knopf = ev.target.closest(".option");
    if (!knopf) return;
    await einstellungSetzen("darstellung", knopf.dataset.wert);
    darstellungAnwenden();
    darstellungRendern();
  });
}
