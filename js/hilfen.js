// ============================================================
// Hilfen: kleine Werkzeuge, die alle anderen Module benutzen
// (Datum und Uhrzeit, Text sicher anzeigen, kurze Meldungen).
// Dieses Modul kennt keine Daten und keine Ansichten.
// ============================================================

export const $ = (selektor, wurzel = document) => wurzel.querySelector(selektor);
export const $$ = (selektor, wurzel = document) => [...wurzel.querySelectorAll(selektor)];

// Verhindert, dass eingegebener Text als HTML interpretiert wird
export function esc(text) {
  return String(text ?? "").replace(/[&<>"']/g, (z) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[z]);
}

export const zweistellig = (n) => String(n).padStart(2, "0");

// Date-Objekt -> "2026-11-27"
export function datumIso(d) {
  return `${d.getFullYear()}-${zweistellig(d.getMonth() + 1)}-${zweistellig(d.getDate())}`;
}
export const heuteIso = () => datumIso(new Date());

// Date-Objekt -> "2026-11-27T21:05" (das Format des Datum/Uhrzeit-Felds)
export function lokalZeit(d) {
  return `${datumIso(d)}T${zweistellig(d.getHours())}:${zweistellig(d.getMinutes())}`;
}
export const jetztLokal = () => lokalZeit(new Date());

// "2026-11-27T21:05" -> Date-Objekt (Ortszeit)
export function alsDatum(zeit) {
  const [j, m, t] = zeit.slice(0, 10).split("-").map(Number);
  const [h, min] = (zeit.slice(11, 16) || "00:00").split(":").map(Number);
  return new Date(j, m - 1, t, h, min);
}

export const uhrzeit = (zeit) => zeit.slice(11, 16);          // "…T07:15" -> "07:15"
export const tagVon = (zeit) => zeit.slice(0, 10);            // "…T07:15" -> "2026-11-27"

const WOCHENTAGE = ["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"];
export const wochentag = (datum) => WOCHENTAGE[alsDatum(datum).getDay()];

// "2026-11-27" -> "Fr, 27.11.2026" bzw. kurz "Fr, 27.11."
export function tagText(datum, kurz = false) {
  const [j, m, t] = datum.split("-");
  return `${wochentag(datum)}, ${t}.${m}.${kurz ? "" : j}`;
}

// "2026-11-27T21:05" -> "27.11.2026, 21:05"
export function zeitText(zeit) {
  const [j, m, t] = tagVon(zeit).split("-");
  return `${t}.${m}.${j}, ${uhrzeit(zeit)}`;
}

// Alle Tage von "von" bis "bis" (einschließlich), z. B. für "Tage ohne Eintrag"
export function tageZwischen(von, bis) {
  const tage = [];
  for (let d = alsDatum(von); datumIso(d) <= bis; d.setDate(d.getDate() + 1)) tage.push(datumIso(d));
  return tage;
}

export function neueId() {
  return crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2);
}

export const jetztIso = () => new Date().toISOString();

// Zeilenumbrüche durch " / " ersetzen, damit ein Feld im Export eine Zeile bleibt
export const einzeilig = (text) => String(text ?? "").trim().replace(/\s*\n\s*/g, " / ");

// (3, "Eintrag", "Einträge") -> "3 Einträge"
export const anzahlText = (n, eins, mehr) => `${n} ${n === 1 ? eins : mehr}`;

// Sortierung nach Zeit, älteste zuerst
export const nachZeit = (a, b) => a.zeit.localeCompare(b.zeit);

// Mehrfachauswahl umschalten, bei der "nichts" (o. Ä.) alle anderen ausschließt und umgekehrt
export function auswahlUmschalten(liste, wort, nichts) {
  if (liste.includes(wort)) return liste.filter((w) => w !== wort);
  if (wort === nichts) return [nichts];
  return [...liste.filter((w) => w !== nichts), wort];
}

// Kurze Rückmeldung unten am Bildschirm ("Gespeichert ✓")
let meldungTimer;
export function meldung(text) {
  const el = $("#meldung");
  el.textContent = text;
  el.classList.add("sichtbar");
  clearTimeout(meldungTimer);
  meldungTimer = setTimeout(() => el.classList.remove("sichtbar"), 2400);
}

// Eine Datei erzeugen und in den Download-Ordner legen
export function herunterladen(text, name, typ = "text/markdown;charset=utf-8") {
  const url = URL.createObjectURL(new Blob([text], { type: typ }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// ---------- Schieberegler 0–100 ----------
// Ein Regler kann "ungesetzt" sein: Dann ist noch keine Zahl gewählt, er zeigt "Zahl?"
// und nur einen Ring. Erst Antippen oder Ziehen setzt die Zahl.
export function reglerHtml({ beschriftung, wert, daten = "", art = "", entfernen = "" }) {
  const gesetzt = typeof wert === "number";
  const v = gesetzt ? wert : 50;
  return `
    <div class="regler ${art}">
      <div class="regler-kopf">
        <span>${esc(beschriftung)}</span>
        <output class="${gesetzt ? "" : "fehlt"}">${gesetzt ? wert : "Zahl?"}</output>
        ${entfernen}
      </div>
      <input type="range" min="0" max="100" step="5" value="${v}" ${daten}
             class="${gesetzt ? "" : "ungesetzt"}" style="--prozent:${gesetzt ? v : 0}%"
             aria-label="${esc(beschriftung)}">
    </div>`;
}

// Nach einer Bewegung: Zahl anzeigen, Ring durch gefüllten Knopf ersetzen
export function reglerAnzeigen(eingabe) {
  const wert = Number(eingabe.value);
  eingabe.classList.remove("ungesetzt");
  eingabe.style.setProperty("--prozent", wert + "%");
  const ausgabe = eingabe.closest(".regler").querySelector("output");
  ausgabe.textContent = wert;
  ausgabe.className = "";
  return wert;
}

// Ruft "beiWert(eingabe, zahl)" auf, sobald ein Regler in "bereich" eine Zahl bekommt.
// Ein kurzes Antippen genau auf die Mitte ändert den Wert nicht und löst kein
// "input" aus – darum zählt auch ein Klick auf einen noch ungesetzten Regler.
export function reglerBeobachten(bereich, beiWert) {
  bereich.addEventListener("input", (ev) => {
    if (ev.target.type === "range") beiWert(ev.target, reglerAnzeigen(ev.target));
  });
  bereich.addEventListener("click", (ev) => {
    if (ev.target.type === "range" && ev.target.classList.contains("ungesetzt")) {
      beiWert(ev.target, reglerAnzeigen(ev.target));
    }
  });
}
