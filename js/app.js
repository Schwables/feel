// ============================================================
// App: der Startpunkt. Öffnet den Speicher, führt falls nötig den
// Umzug durch, richtet alle Module ein und meldet den Service Worker an.
// ============================================================
import { $, anzahlText, heuteIso, herunterladen, meldung } from "./hilfen.js";
import { allesLaden, dauerhaftAnfragen, speicherOeffnen } from "./speicher.js";
import { altSicherung, nachzueglerHolen, umzugAusfuehren, umzugPruefen } from "./umzug.js";
import { navigationStarten, zeigeAnsicht } from "./navigation.js";
import { startEinrichten } from "./start.js";
import { schnellcheckEinrichten } from "./schnellcheck.js";
import { gruebelnEinrichten } from "./gruebeln.js";
import { experimenteEinrichten } from "./experimente.js";
import { saetzeEinrichten } from "./saetze.js";
import { listeEinrichten } from "./liste.js";
import { exportEinrichten } from "./export.js";
import { darstellungAnwenden, einstellungenEinrichten } from "./einstellungen.js";

// ---------- Umzug-Bildschirm ----------
// Wird gezeigt, bevor Daten aus dem alten Speicher kopiert werden.
// Erst eine Sicherung anbieten, dann umziehen.
function umzugBildschirm(plan) {
  return new Promise((fertig) => {
    document.body.classList.add("ohne-tabs");
    $(".tabs").hidden = true;
    $("#umzug").hidden = false;
    $("#umzug-zahlen").textContent = `Gefunden: ${anzahlText(plan.alt.eintraege.length, "Eintrag", "Einträge")}`
      + ` und ${anzahlText(plan.alt.checks.length, "Kurz-Check", "Kurz-Checks")}.`;
    let gesichert = false;

    $("#btn-umzug-sicherung").addEventListener("click", () => {
      herunterladen(JSON.stringify(altSicherung(plan.alt), null, 2),
        `feel-backup-vor-umzug_${heuteIso()}.json`, "application/json");
      gesichert = true;
      $("#btn-umzug-start").disabled = false;
      $("#umzug-status").textContent = "Sicherung gespeichert (Download-Ordner). Jetzt kann der Umzug starten.";
    });

    async function umziehen() {
      $("#btn-umzug-start").disabled = true;
      $("#umzug-status").textContent = "Umzug läuft …";
      try {
        const ist = await umzugAusfuehren(plan, { sicherungGespeichert: gesichert });
        $("#umzug").hidden = true;
        $(".tabs").hidden = false;
        document.body.classList.remove("ohne-tabs");
        meldung(`Umzug fertig ✓ ${anzahlText(ist.eintraege, "Eintrag", "Einträge")}, `
          + `${anzahlText(ist.kurzchecks, "Kurz-Check", "Kurz-Checks")}`);
        fertig();
      } catch (fehler) {
        $("#umzug-status").textContent = "Der Umzug hat nicht geklappt: " + fehler.message
          + " Deine Daten liegen unverändert im alten Speicher.";
        $("#btn-umzug-start").disabled = false;
      }
    }
    $("#btn-umzug-start").addEventListener("click", umziehen);
    $("#btn-umzug-ohne").addEventListener("click", () => {
      if (confirm("Ohne Sicherung umziehen? Die alten Daten bleiben trotzdem im alten Speicher erhalten.")) umziehen();
    });
  });
}

// ---------- Service Worker ----------
// Ein Service Worker ist ein kleines Programm, das der Browser neben der App laufen
// lässt. Er legt die App-Dateien in einen Zwischenspeicher, damit Feel offline startet
// (siehe sw.js). Hat er eine neue Version geladen, erscheint der Hinweis unten.
function serviceWorkerAnmelden() {
  if (!("serviceWorker" in navigator)) return;
  const hatteSteuerung = Boolean(navigator.serviceWorker.controller);
  const neueVersion = () => { $("#update-hinweis").hidden = false; };

  navigator.serviceWorker.register("sw.js").then((reg) => {
    // Beim Zurückkehren in die App nachsehen, ob es eine neue Version gibt
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") reg.update().catch(() => {});
    });
  }).catch(() => { /* offline oder lokal geöffnet: kein Problem */ });

  navigator.serviceWorker.addEventListener("controllerchange", () => { if (hatteSteuerung) neueVersion(); });
  navigator.serviceWorker.addEventListener("message", (ev) => {
    if (ev.data === "neue-version") neueVersion();
    if (ev.data === "gruebelzeit") zeigeAnsicht("gruebeln");   // Benachrichtigung angetippt
  });
  $("#update-hinweis").addEventListener("click", () => location.reload());
}

// ---------- Start ----------
async function start() {
  try {
    await speicherOeffnen();
    await allesLaden();
  } catch (fehler) {
    $("#umzug").hidden = false;
    $("#umzug").innerHTML = `<h1>Feel kann den Speicher nicht öffnen</h1><p>${fehler.message}</p>`;
    return;
  }

  const plan = umzugPruefen();
  if (plan?.art === "neu") await umzugAusfuehren(plan);
  if (plan?.art === "localStorage") await umzugBildschirm(plan);
  if (plan?.art === "zu-neu") {
    alert("Die gespeicherten Daten stammen aus einer neueren Feel-Version. Bitte die App aktualisieren.");
  }
  try {
    const nachgeholt = await nachzueglerHolen();
    if (nachgeholt) meldung(`${anzahlText(nachgeholt, "Datensatz", "Datensätze")} aus dem alten Speicher nachgeholt`);
  } catch { /* nicht schlimm, beim nächsten Start nochmal */ }

  darstellungAnwenden();
  startEinrichten();
  schnellcheckEinrichten();
  gruebelnEinrichten();
  experimenteEinrichten();
  saetzeEinrichten();
  listeEinrichten();
  exportEinrichten();
  einstellungenEinrichten();
  // "#gruebeln" in der Adresse: Feel wurde über die Benachrichtigung geöffnet
  const ziel = location.hash === "#gruebeln" ? "gruebeln" : "start";
  if (location.hash) history.replaceState(null, "", location.pathname);
  navigationStarten(ziel);
  dauerhaftAnfragen();
}

serviceWorkerAnmelden();
start();
