// ============================================================
// Start: die erste Ansicht beim Öffnen.
// Hinweise (Grübelzeit, fällige Experimente), die großen Knöpfe,
// der Tageszähler der geparkten Gedanken und alles von heute.
// ============================================================
import { $, anzahlText, esc, heuteIso, nachZeit, tagText } from "./hilfen.js";
import { daten } from "./speicher.js";
import { eintragKarte, kurzcheckChip, schnellcheckKarte } from "./karten.js";
import { ansichtAnmelden, zeigeAnsicht } from "./navigation.js";
import { hatEntwurf } from "./schnellcheck.js";
import { gedankeParken, gruebelzeitErreicht, themenText, wartendeGedanken, zaehlen } from "./gruebeln.js";

// Andere Module (Experimente) können weitere Hinweise beisteuern: Funktion -> HTML oder ""
const hinweisQuellen = [];
export const startHinweis = (quelle) => hinweisQuellen.push(quelle);

function startZeichnen() {
  const heute = heuteIso();
  $("#start-datum").textContent = tagText(heute, true);
  $("#btn-schnellcheck small").textContent = hatEntwurf() ? "angefangenen Check fortsetzen" : "Gefühle mit Zahl, Körper";

  // Hinweiskarten
  const wartend = wartendeGedanken().length;
  const gruebel = gruebelzeitErreicht() && wartend
    ? `<button type="button" class="hinweis-karte" data-ziel="gruebeln"><span><b>Grübelzeit</b> · ${
      esc(anzahlText(wartend, "geparkter Gedanke wartet", "geparkte Gedanken warten"))}</span></button>`
    : "";
  $("#start-hinweise").innerHTML = gruebel + hinweisQuellen.map((q) => q()).join("");

  // Tageszähler
  const z = zaehlen(heute);
  $("#gedanken-zaehler").innerHTML = z.gesamt
    ? `Heute geparkt: <b>${z.gesamt}</b>${themenText(z) ? " · " + esc(themenText(z)) : ""}`
    : "Heute noch nichts geparkt · Grübelzeit ansehen";

  // Heute erfasst
  const amTag = (liste) => liste.filter((x) => x.zeit.startsWith(heute));
  const kurz = amTag(daten.kurzchecks).sort(nachZeit);
  const rest = [
    ...amTag(daten.schnellchecks).map((x) => ({ zeit: x.zeit, html: schnellcheckKarte(x) })),
    ...amTag(daten.eintraege).map((x) => ({ zeit: x.zeit, html: eintragKarte(x) })),
  ].sort(nachZeit);
  $("#heute").innerHTML = kurz.length || rest.length
    ? (kurz.length ? `<div class="check-chips">${kurz.map(kurzcheckChip).join("")}</div>` : "")
      + rest.map((x) => x.html).join("")
    : `<p class="leise">Heute noch kein Schnell-Check.</p>`;
}

export function startEinrichten() {
  ansichtAnmelden("start", startZeichnen);
  $("#btn-schnellcheck").addEventListener("click", () => zeigeAnsicht("check"));
  $("#btn-parken").addEventListener("click", () => gedankeParken());
  $("#btn-rueckblick").addEventListener("click", () => zeigeAnsicht("rueckblick"));
  $("#gedanken-zaehler").addEventListener("click", () => zeigeAnsicht("gruebeln"));
  $("#btn-einstellungen").addEventListener("click", () => zeigeAnsicht("einstellungen"));
  $("#start-hinweise").addEventListener("click", (ev) => {
    const karte = ev.target.closest("[data-ziel]");
    if (karte) zeigeAnsicht(karte.dataset.ziel, karte.dataset.id ? { id: karte.dataset.id } : null);
  });
  $("#heute").addEventListener("click", (ev) => {
    const karte = ev.target.closest("[data-schnellcheck-id]");
    if (karte) zeigeAnsicht("check", { id: karte.dataset.schnellcheckId });
  });
}
