// ============================================================
// Gedanken sortieren: einen geparkten Gedanken in sechs Schritten
// durchgehen und später das Ergebnis nachlesen.
//
// Die Antworten hängen als Zusatz am Gedanken selbst (Bereich "gedanken"):
// sortierung: {
//   schritt: 1–6,                     (wo es beim Weitermachen losgeht)
//   glaubeVorher: 0–100 | null, befuerchtung, rat, realistisch,
//   kannTun: "ja" | "nein" | null, naechsterSchritt, schrittDatum: "2026-12-28" | "",
//   glaubeNachher: 0–100 | null,
//   ausgang,                          (später ergänzbar)
//   begonnen, fertig: null | Zeitpunkt }
// Gedanken ohne "sortierung" sind einfach noch nicht sortiert.
//
// Jede Eingabe wird kurz nach dem Tippen gespeichert. Ist "fertig" gesetzt,
// zeigt die Ansicht nur noch das Ergebnis – ein Durchgang pro Gedanke.
// ============================================================
import { $, esc, heuteIso, jetztIso, meldung, reglerBeobachten, reglerHtml, tagText, tagVon } from "./hilfen.js";
import { daten, speichern } from "./speicher.js";
import { NICHTS_ZU_TUN } from "./woerter.js";
import { aktuelleTiefe, ansichtAnmelden, ersetzen, zeigeAnsicht, zurueck, zurueckBis } from "./navigation.js";
import { gedankeBearbeiten } from "./gruebeln.js";

const LETZTER_SCHRITT = 6;

const leereSortierung = () => ({
  schritt: 1, glaubeVorher: null, befuerchtung: "", rat: "", realistisch: "",
  kannTun: null, naechsterSchritt: "", schrittDatum: "", glaubeNachher: null,
  ausgang: "", begonnen: jetztIso(), fertig: null,
});

// Der Gedanke, der gerade sortiert wird: { id, text, s: sortierung, schritt, basis }
// basis = Tiefe im Verlauf, in der das Sortieren begonnen hat (zum Verlassen)
let form = null;

// ---------- Speichern ----------
let merkTimer = null;
let kette = Promise.resolve(true);   // Speichervorgänge laufen nacheinander

function merken() {
  clearTimeout(merkTimer);
  merkTimer = setTimeout(jetztSpeichern, 250);
}

function jetztSpeichern() {
  clearTimeout(merkTimer);
  merkTimer = null;
  const { id, text } = form;
  const sortierung = structuredClone(form.s);
  kette = kette.then(() => {
    const g = daten.gedanken.find((x) => x.id === id);
    if (!g) return false;
    const neu = { ...g, text: text.trim() || g.text, sortierung, geaendert: jetztIso() };
    // Beim Abschluss: Der Gedanke wartet nicht mehr auf die Grübelzeit
    if (sortierung.fertig && !g.sortierung?.fertig && (g.status === "offen" || g.status === "wichtig")) {
      neu.status = "sortiert";
      neu.geprueftAm = heuteIso();
    }
    return speichern("gedanken", neu);
  });
  return kette;
}

// ---------- Die sechs Schritte ----------
const textfeld = (feld, wert, extra = "") =>
  `<textarea rows="4" data-feld="${feld}" aria-labelledby="so-frage" ${extra}>${esc(wert)}</textarea>`;
const glaubeRegler = (feld, wert) =>
  reglerHtml({ beschriftung: "0 = gar nicht, 100 = ganz", wert, art: "eigen", daten: `data-feld="${feld}"` });

const SCHRITTE = {
  1: {
    frage: "Was denke ich gerade?",
    hilfe: "So, wie es mir durch den Kopf geht.",
    html: () => `${textfeld("text", form.text, 'maxlength="300"')}
      <p class="frage">Wie sehr glaube ich das?</p>${glaubeRegler("glaubeVorher", form.s.glaubeVorher)}`,
  },
  2: {
    frage: "Was befürchte ich, wie es ausgeht?",
    hilfe: "Was genau würde dann passieren?",
    html: () => textfeld("befuerchtung", form.s.befuerchtung),
  },
  3: {
    frage: "Was würde ich einem Freund raten, der das denkt?",
    hilfe: "Angenommen, er erzählt mir genau diesen Satz.",
    html: () => textfeld("rat", form.s.rat),
  },
  4: {
    frage: "Was ist realistisch?",
    hilfe: "Was weiß ich sicher, was vermute ich nur?",
    html: () => textfeld("realistisch", form.s.realistisch),
  },
  5: {
    frage: "Kann ich gerade etwas tun?",
    hilfe: "Nur das, was ich selbst in der Hand habe.",
    html: () => {
      const { kannTun, naechsterSchritt, schrittDatum } = form.s;
      const knopf = (wert) =>
        `<button type="button" class="option" data-kann="${wert}" aria-pressed="${kannTun === wert}"><strong>${wert}</strong></button>`;
      return `
        <div class="optionen nebeneinander" role="group" aria-labelledby="so-frage">${knopf("ja")}${knopf("nein")}</div>
        ${kannTun === "ja" ? `
          <div class="abstand-oben"><label for="so-tun">Nächster Schritt</label>
            <input type="text" id="so-tun" data-feld="naechsterSchritt" maxlength="200" enterkeyhint="done" value="${esc(naechsterSchritt)}"></div>
          <div class="abstand-oben"><label for="so-datum">Datum</label>
            <input type="date" id="so-datum" data-feld="schrittDatum" value="${esc(schrittDatum)}"></div>` : ""}
        ${kannTun === "nein" ? `<p class="so-satz">${NICHTS_ZU_TUN}</p>` : ""}`;
    },
  },
  6: {
    frage: "Wie sehr glaube ich den Gedanken vom Anfang jetzt?",
    hilfe: "Die Zahl darf auch gleich bleiben.",
    html: () => `<blockquote class="so-zitat">„${esc(form.text)}“</blockquote>${glaubeRegler("glaubeNachher", form.s.glaubeNachher)}`,
  },
};

function schrittRendern() {
  const { frage, hilfe, html } = SCHRITTE[form.schritt];
  $("#so-nummer").textContent = `Schritt ${form.schritt} von ${LETZTER_SCHRITT}`;
  $("#so-frage").textContent = frage;
  $("#so-hilfe").textContent = hilfe;
  $("#so-eingabe").innerHTML = html();
  $("#btn-so-zurueck").hidden = form.schritt === 1;
  $("#btn-so-weiter").textContent = form.schritt === LETZTER_SCHRITT ? "Fertig" : "Weiter";
}

// ---------- Ergebnis ----------
function tunHtml(s) {
  if (s.kannTun === "nein") return `Nein. ${NICHTS_ZU_TUN}`;
  if (s.kannTun !== "ja") return "–";
  return `Ja${s.naechsterSchritt.trim() ? `: ${esc(s.naechsterSchritt.trim())}` : ""}`
    + (s.schrittDatum ? `<br><span class="leise">${tagText(s.schrittDatum)}</span>` : "");
}

function ergebnisRendern(g) {
  $("#so-gedanke").innerHTML = `
    <div class="karte-kopf"><span class="karte-zeit">${esc([tagText(tagVon(g.zeit)), g.thema].filter(Boolean).join(" · "))}</span></div>
    <blockquote>„${esc(g.text)}“</blockquote>`;
  $("#so-realistisch").textContent = g.sortierung.realistisch.trim() || "–";
  $("#so-tun-text").innerHTML = tunHtml(g.sortierung);
  $("#so-ausgang").value = g.sortierung.ausgang;
}

// Ansicht öffnen: parameter = { id, schritt?, basis?, weiter? }
async function sortierenZeigen(parameter) {
  if (merkTimer) jetztSpeichern();
  await kette;
  const g = daten.gedanken.find((x) => x.id === parameter?.id);
  if (!g) return zurueck();   // inzwischen gelöscht
  const s = { ...leereSortierung(), ...structuredClone(g.sortierung ?? {}) };
  form = { id: g.id, text: g.text, s, schritt: parameter.schritt ?? s.schritt, basis: parameter.basis ?? aktuelleTiefe() };
  const fertig = Boolean(s.fertig);
  $("#so-formular").hidden = fertig;
  $("#so-ergebnis").hidden = !fertig;
  $("#btn-so-spaeter").hidden = fertig;
  if (fertig) ergebnisRendern({ ...g, sortierung: s }); else schrittRendern();
  wechselt = false;
}

// ---------- Vor, zurück, verlassen ----------
// Während ein Wechsel läuft, zählt weiteres Antippen nicht – sonst würde
// ein Doppeltippen zwei Schritte auf einmal springen.
let wechselt = false;
const einmal = (aktion) => async (ev) => {
  ev.preventDefault();
  if (wechselt) return;
  wechselt = true;
  if (!(await aktion())) wechselt = false;   // kein Wechsel: gleich wieder frei
};

// Die Aktionen geben true zurück, wenn gleich eine andere Ansicht erscheint
async function weiter() {
  if (form.schritt === 1 && !form.text.trim()) {
    meldung("Der Gedanke darf nicht leer sein.");
    return false;
  }
  const { id, schritt, basis } = form;
  if (schritt === LETZTER_SCHRITT) {
    form.s.fertig = jetztIso();
    if (!(await jetztSpeichern())) { form.s.fertig = null; return false; }
    zurueckBis(basis);          // alle Schritte aus dem Verlauf nehmen, dort erscheint das Ergebnis
    meldung("Sortiert ✓");
    return true;
  }
  form.s.schritt = schritt + 1;
  if (!(await jetztSpeichern())) return false;
  zeigeAnsicht("sortieren", { id, schritt: schritt + 1, basis, weiter: true });
  return true;
}

function einenZurueck() {
  if (history.state?.parameter?.weiter) zurueck();
  // beim Weitermachen eingestiegen: Der vorige Schritt steht nicht im Verlauf
  else ersetzen("sortieren", { id: form.id, schritt: form.schritt - 1, basis: form.basis });
  return true;
}

async function spaeterWeiter() {
  const angefangen = merkTimer || daten.gedanken.find((x) => x.id === form.id)?.sortierung;
  if (angefangen) {
    form.s.schritt = form.schritt;
    if (!(await jetztSpeichern())) return false;
    meldung("Zwischenstand gespeichert ✓");
  }
  zurueckBis(form.basis - 1);
  return true;
}

// ---------- Einrichten ----------
export function sortierenEinrichten() {
  ansichtAnmelden("sortieren", sortierenZeigen);

  const eingabe = $("#so-eingabe");
  $("#so-formular").addEventListener("submit", einmal(weiter));
  $("#btn-so-zurueck").addEventListener("click", einmal(einenZurueck));
  $("#btn-so-spaeter").addEventListener("click", einmal(spaeterWeiter));

  // Text und Datum
  eingabe.addEventListener("input", (ev) => {
    const { feld } = ev.target.dataset;
    if (!feld || ev.target.type === "range") return;
    if (feld === "text") form.text = ev.target.value; else form.s[feld] = ev.target.value;
    merken();
  });
  reglerBeobachten(eingabe, (el, zahl) => {
    form.s[el.dataset.feld] = zahl;
    merken();
  });
  // "Kann ich etwas tun?" – nochmal antippen hebt die Antwort auf
  eingabe.addEventListener("click", (ev) => {
    const wert = ev.target.closest("[data-kann]")?.dataset.kann;
    if (!wert) return;
    form.s.kannTun = form.s.kannTun === wert ? null : wert;
    merken();
    schrittRendern();
  });
  eingabe.addEventListener("keydown", (ev) => {
    if (ev.key === "Enter" && ev.target.tagName === "INPUT") { ev.preventDefault(); ev.target.blur(); }
  });

  // Ergebnis
  $("#so-ausgang").addEventListener("input", (ev) => {
    form.s.ausgang = ev.target.value;
    merken();
  });
  $("#btn-so-bearbeiten").addEventListener("click", () => gedankeBearbeiten(form.id));

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden" && merkTimer) jetztSpeichern();
  });
}
