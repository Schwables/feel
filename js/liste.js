// ============================================================
// Liste: alles nach Tagen, neuester Tag oben.
// Pro Tag: alte Kurz-Checks als kleine Chips, darunter Schnell-Checks,
// geparkte Gedanken und alte Einträge nach Uhrzeit.
// Schnell-Checks und Gedanken lassen sich antippen und bearbeiten,
// alte Einträge und Kurz-Checks nur noch löschen.
// ============================================================
import { $, anzahlText, nachZeit, tagText, tagVon, zeitText } from "./hilfen.js";
import { daten, loeschen } from "./speicher.js";
import { eintragKarte, gedankeZeile, kurzcheckChip, schnellcheckKarte } from "./karten.js";
import { ansichtAnmelden, neuZeichnen, zeigeAnsicht } from "./navigation.js";
import { gedankeBearbeiten } from "./gruebeln.js";

function tagHtml(datum) {
  const amTag = (liste) => liste.filter((x) => x.zeit.startsWith(datum));
  const kurz = amTag(daten.kurzchecks).sort(nachZeit);
  const rest = [
    ...amTag(daten.schnellchecks).map((x) => ({ zeit: x.zeit, html: schnellcheckKarte(x) })),
    ...amTag(daten.gedanken).map((x) => ({ zeit: x.zeit, html: gedankeZeile(x) })),
    ...amTag(daten.eintraege).map((x) => ({ zeit: x.zeit, html: eintragKarte(x) })),
  ].sort(nachZeit);
  return `
    <section class="tag">
      <h2 class="tag-kopf">${tagText(datum)}</h2>
      ${kurz.length ? `<div class="check-chips">${kurz.map(kurzcheckChip).join("")}</div>` : ""}
      ${rest.map((x) => x.html).join("")}
    </section>`;
}

function listeZeichnen() {
  const alle = [...daten.schnellchecks, ...daten.gedanken, ...daten.eintraege, ...daten.kurzchecks];
  const tage = [...new Set(alle.map((x) => tagVon(x.zeit)))].sort().reverse();
  const alt = daten.eintraege.length + daten.kurzchecks.length;
  $("#liste-anzahl").textContent = [
    anzahlText(daten.schnellchecks.length, "Check", "Checks"),
    anzahlText(daten.gedanken.length, "Gedanke", "Gedanken"),
    alt ? `${alt} alt` : "",
  ].filter(Boolean).join(" · ");
  $("#liste").innerHTML = tage.length
    ? tage.map(tagHtml).join("")
    : `<p class="leer">Noch nichts erfasst.<br>Auf „Start“ beginnst du mit einem Schnell-Check.</p>`;
}

async function altesLoeschen(bereich, id, was) {
  const x = daten[bereich].find((y) => y.id === id);
  if (!x) return;
  if (!confirm(`${was} vom ${zeitText(x.zeit)} löschen?\n\nDas lässt sich nur über ein Backup rückgängig machen.`)) return;
  if (await loeschen(bereich, id)) neuZeichnen();
}

export function listeEinrichten() {
  ansichtAnmelden("liste", listeZeichnen);
  $("#liste").addEventListener("click", (ev) => {
    const ziel = ev.target.closest("[data-schnellcheck-id], [data-gedanke-id], [data-eintrag-id], [data-kurzcheck-id]");
    if (!ziel) return;
    const d = ziel.dataset;
    if (d.schnellcheckId) zeigeAnsicht("check", { id: d.schnellcheckId });
    else if (d.gedankeId) {   // fertig sortiert: Ergebnis zeigen, sonst bearbeiten
      const g = daten.gedanken.find((x) => x.id === d.gedankeId);
      if (g?.sortierung?.fertig) zeigeAnsicht("sortieren", { id: g.id }); else gedankeBearbeiten(d.gedankeId);
    }
    else if (d.eintragId) altesLoeschen("eintraege", d.eintragId, "Diesen alten Eintrag");
    else if (d.kurzcheckId) altesLoeschen("kurzchecks", d.kurzcheckId, "Diesen alten Kurz-Check");
  });
}
