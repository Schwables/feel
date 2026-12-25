// ============================================================
// Navigation: welche Ansicht gerade zu sehen ist.
//
// Jede Ansicht ist ein <section id="ansicht-NAME"> in index.html.
// Module melden ihre Ansicht hier an und sagen, was beim Zeigen
// passieren soll (meist: neu zeichnen).
//
// Jeder Wechsel wird im Verlauf des Browsers vermerkt. So führt die
// Zurück-Geste von Android zur vorigen Ansicht, statt Feel zu schließen.
// ============================================================
import { $$ } from "./hilfen.js";

const ansichten = {};   // name -> Funktion(parameter), die die Ansicht zeichnet
let aktuell = { ansicht: null, parameter: null };

// Unteransichten gehören zu einem Reiter (für die Markierung unten)
const REITER_VON = {
  check: "start", gruebeln: "start", sortieren: "start", rueckblick: "start", woche: "start", einstellungen: "start",
  experiment: "experimente", auswerten: "experimente",
};

export function ansichtAnmelden(name, zeichnen) {
  ansichten[name] = zeichnen;
}

function anzeigen(name, parameter) {
  if (!document.getElementById(`ansicht-${name}`)) name = "start";
  aktuell = { ansicht: name, parameter };
  for (const s of $$(".ansicht")) s.hidden = s.id !== `ansicht-${name}`;
  const reiter = REITER_VON[name] ?? name;
  for (const t of $$(".tab")) t.setAttribute("aria-current", t.dataset.ansicht === reiter ? "page" : "false");
  ansichten[name]?.(parameter);
  window.scrollTo(0, 0);
}

// Zu einer Ansicht wechseln (neuer Schritt im Verlauf)
export function zeigeAnsicht(name, parameter = null) {
  const tiefe = (history.state?.tiefe ?? 0) + 1;
  history.pushState({ ansicht: name, parameter, tiefe }, "");
  anzeigen(name, parameter);
}

// Einen Schritt zurück – z. B. nach dem Speichern eines Formulars.
// Gibt es keinen eigenen Schritt davor, geht es zu "ersatz".
export function zurueck(ersatz = "start") {
  if ((history.state?.tiefe ?? 0) > 0) history.back();
  else ersetzen(ersatz);
}

// Mehrere Schritte auf einmal zurück, bis zu einer bestimmten Tiefe im Verlauf –
// z. B. um ein mehrseitiges Formular ganz zu verlassen
export const aktuelleTiefe = () => history.state?.tiefe ?? 0;
export function zurueckBis(tiefe) {
  const schritte = aktuelleTiefe() - tiefe;
  if (tiefe < 0) ersetzen("start");
  else if (schritte > 0) history.go(-schritte);
  else neuZeichnen();
}

// Aktuellen Schritt ersetzen (ohne neuen Eintrag im Verlauf)
export function ersetzen(name, parameter = null) {
  history.replaceState({ ansicht: name, parameter, tiefe: history.state?.tiefe ?? 0 }, "");
  anzeigen(name, parameter);
}

// Die gerade sichtbare Ansicht neu zeichnen (nach einer Änderung in einem Dialog)
export function neuZeichnen() {
  if (aktuell.ansicht) ansichten[aktuell.ansicht]?.(aktuell.parameter);
}

export const aktuelleAnsicht = () => aktuell.ansicht;

export function navigationStarten(startAnsicht = "start") {
  history.scrollRestoration = "manual";
  window.addEventListener("popstate", (ev) => {
    const s = ev.state ?? { ansicht: "start" };
    anzeigen(s.ansicht, s.parameter);
  });
  document.querySelector(".tabs").addEventListener("click", (ev) => {
    const tab = ev.target.closest(".tab");
    if (!tab) return;
    if (tab.dataset.ansicht === aktuell.ansicht) window.scrollTo({ top: 0, behavior: "smooth" });
    else zeigeAnsicht(tab.dataset.ansicht);
  });
  history.replaceState({ ansicht: "start", parameter: null, tiefe: 0 }, "");
  anzeigen("start", null);
  if (startAnsicht !== "start") zeigeAnsicht(startAnsicht);
}
