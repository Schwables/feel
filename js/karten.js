// ============================================================
// Karten: wie ein einzelner Datensatz auf dem Bildschirm aussieht.
// Start, Liste und Grübelzeit benutzen dieselben Bausteine.
// ============================================================
import { esc, uhrzeit } from "./hilfen.js";
import { artVon, besprechungText, DAUER_TEXT, STATUS_TEXT, WERT_ART, WERT_ZEICHEN } from "./woerter.js";

const zeile = (titel, wert) =>
  wert ? `<div class="karte-zeile"><span>${titel}:</span> ${esc(wert)}</div>` : "";

const gefuehlPills = (liste, zahlFeld) => {
  const pills = liste.map((g) =>
    `<span class="pill ${artVon(g.wort)}">${esc(g.wort)} <b>${g[zahlFeld]}</b></span>`).join("");
  return pills ? `<div class="pills">${pills}</div>` : "";
};

// Schnell-Check: { zeit, gefuehle: [{ wort, zahl }], koerper, situation, gedanke, besprechung }
export function schnellcheckKarte(s) {
  return `
    <button type="button" class="karte" data-schnellcheck-id="${esc(s.id)}">
      <div class="karte-kopf"><span class="karte-zeit">${uhrzeit(s.zeit)}</span>
        ${s.situation ? `<span class="karte-situation">${esc(s.situation)}</span>` : ""}</div>
      ${gefuehlPills(s.gefuehle, "zahl")}
      ${zeile("Körper", s.koerper.join(", "))}
      ${s.gedanke ? `<blockquote>„${esc(s.gedanke)}“</blockquote>` : ""}
      ${s.besprechung ? zeile("Besprechung", besprechungText(s.besprechung)) : ""}
    </button>`;
}

// Ausführlicher Eintrag aus App-Version 1–5 (nur noch ansehen und löschen)
export const koerperAlt = (e) => [...(e.koerper ?? []), e.koerperText].filter(Boolean).join(", ");

export function eintragKarte(e) {
  return `
    <div class="karte" data-eintrag-id="${esc(e.id)}" role="button" tabindex="0">
      <div class="karte-kopf"><span class="karte-zeit">${uhrzeit(e.zeit)}</span>
        <span class="marke">alter Eintrag</span></div>
      ${e.situation ? `<div class="karte-situation">${esc(e.situation)}</div>` : ""}
      ${e.gedanke ? `<blockquote>„${esc(e.gedanke)}“</blockquote>` : ""}
      ${gefuehlPills(e.gefuehle ?? [], "staerke")}
      ${zeile("Körper", koerperAlt(e))}
      ${zeile("Getan", e.getan)}
      ${e.besprechung ? zeile("Besprechung", besprechungText(e.besprechung)) : ""}
    </div>`;
}

// Kurz-Check +/0/− aus App-Version 2–5
export function kurzcheckChip(c) {
  const koerper = (c.koerper ?? []).join(", ");
  return `
    <button type="button" class="check-chip" data-kurzcheck-id="${esc(c.id)}">
      <span class="check-wert ${WERT_ART[c.wert]}">${WERT_ZEICHEN[c.wert]}</span>
      <span>${uhrzeit(c.zeit)}${c.stichwort ? " " + esc(c.stichwort) : ""}${
        koerper ? ` <small>· ${esc(koerper)}</small>` : ""}</span>
    </button>`;
}

// Geparkter Gedanke als Zeile
export function gedankeZeile(g) {
  const extra = [g.thema, STATUS_TEXT[g.status], g.sortierung && !g.sortierung.fertig ? "Sortieren angefangen" : "",
    DAUER_TEXT[g.dauer],
    g.konnteStoppen === true ? "konnte stoppen" : g.konnteStoppen === false ? "konnte nicht stoppen" : ""]
    .filter(Boolean).join(" · ");
  return `
    <button type="button" class="gedanke-zeile" data-gedanke-id="${esc(g.id)}">
      <span class="karte-zeit">${uhrzeit(g.zeit)}</span>
      <span>${esc(g.text)}<small>geparkt · ${esc(extra)}</small></span>
    </button>`;
}
