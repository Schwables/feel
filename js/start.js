// ============================================================
// Start: die erste Ansicht beim Öffnen.
// Zeigt die großen Knöpfe und alles, was heute erfasst wurde.
// ============================================================
import { $, heuteIso, nachZeit, tagText } from "./hilfen.js";
import { daten } from "./speicher.js";
import { eintragKarte, kurzcheckChip, schnellcheckKarte } from "./karten.js";
import { ansichtAnmelden, zeigeAnsicht } from "./navigation.js";
import { hatEntwurf } from "./schnellcheck.js";

function startZeichnen() {
  const heute = heuteIso();
  $("#start-datum").textContent = tagText(heute, true);
  $("#btn-schnellcheck small").textContent = hatEntwurf() ? "angefangenen Check fortsetzen" : "Gefühle mit Zahl, Körper";

  const amTag = (liste) => liste.filter((x) => x.zeit.startsWith(heute));
  const kurz = amTag(daten.kurzchecks).sort(nachZeit);
  const rest = [
    ...amTag(daten.schnellchecks).map((x) => ({ zeit: x.zeit, html: schnellcheckKarte(x) })),
    ...amTag(daten.eintraege).map((x) => ({ zeit: x.zeit, html: eintragKarte(x) })),
  ].sort(nachZeit);
  $("#heute").innerHTML = kurz.length || rest.length
    ? (kurz.length ? `<div class="check-chips">${kurz.map(kurzcheckChip).join("")}</div>` : "")
      + rest.map((x) => x.html).join("")
    : `<p class="leise">Heute noch nichts erfasst.</p>`;
}

export function startEinrichten() {
  ansichtAnmelden("start", startZeichnen);
  $("#btn-schnellcheck").addEventListener("click", () => zeigeAnsicht("check"));
  $("#btn-einstellungen").addEventListener("click", () => zeigeAnsicht("einstellungen"));
  $("#heute").addEventListener("click", (ev) => {
    const karte = ev.target.closest("[data-schnellcheck-id]");
    if (karte) zeigeAnsicht("check", { id: karte.dataset.schnellcheckId });
  });
}
