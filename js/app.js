// ============================================================
// App: der Startpunkt. Öffnet den Speicher, führt falls nötig den
// Umzug durch, richtet alle Module ein und meldet den Service Worker an.
// ============================================================
import { $, anzahlText, heuteIso, herunterladen, meldung } from "./hilfen.js";
import { allesLaden, dauerhaftAnfragen, speicherOeffnen } from "./speicher.js";
import { altSicherung, nachzueglerHolen, umzugAusfuehren, umzugPruefen } from "./umzug.js";
import { backupObjekt } from "./backup.js";
import { navigationStarten, zeigeAnsicht } from "./navigation.js";
import { startEinrichten } from "./start.js";
import { schnellcheckEinrichten } from "./schnellcheck.js";
import { gruebelnEinrichten } from "./gruebeln.js";
import { sortierenEinrichten } from "./sortieren.js";
import { experimenteEinrichten } from "./experimente.js";
import { saetzeEinrichten } from "./saetze.js";
import { rueckblickEinrichten } from "./rueckblick.js";
import { listeEinrichten } from "./liste.js";
import { exportEinrichten } from "./export.js";
import { bestandText, darstellungAnwenden, einstellungenEinrichten } from "./einstellungen.js";

// ---------- Umzug-Bildschirm ----------
// Wird gezeigt, bevor am Speicher etwas geändert wird: Erst eine Sicherung anbieten, dann
// umziehen (aus dem alten localStorage) bzw. erweitern (es kommt nur etwas dazu).
function umzugTexte(plan) {
  if (plan.art === "erweiterung") {
    return {
      titel: "Feel wird erweitert",
      text: "Gedanken lassen sich jetzt sortieren, dafür speichert Feel mehr als bisher. Deine vorhandenen Einträge "
        + "bleiben, wie sie sind. Leg zur Sicherheit trotzdem zuerst ein Backup an.",
      start: "2. Umbau starten",
      zahlen: `Gespeichert: ${bestandText()}.`,
      sicherung: backupObjekt(),
      bereit: "Sicherung gespeichert (Download-Ordner). Jetzt kann der Umbau starten.",
      ohne: "Ohne Sicherung umbauen? Deine vorhandenen Einträge werden dabei nicht verändert.",
      fertig: () => "Umbau fertig ✓",
      fehler: (grund) => `Der Umbau hat nicht geklappt: ${grund}`,
    };
  }
  return {
    zahlen: `Gefunden: ${anzahlText(plan.alt.eintraege.length, "Eintrag", "Einträge")}`
      + ` und ${anzahlText(plan.alt.checks.length, "Kurz-Check", "Kurz-Checks")}.`,
    sicherung: altSicherung(plan.alt),
    bereit: "Sicherung gespeichert (Download-Ordner). Jetzt kann der Umzug starten.",
    ohne: "Ohne Sicherung umziehen? Die alten Daten bleiben trotzdem im alten Speicher erhalten.",
    fertig: (ist) => `Umzug fertig ✓ ${anzahlText(ist.eintraege, "Eintrag", "Einträge")}, `
      + `${anzahlText(ist.kurzchecks, "Kurz-Check", "Kurz-Checks")}`,
    fehler: (grund) => `Der Umzug hat nicht geklappt: ${grund} Deine Daten liegen unverändert im alten Speicher.`,
  };
}

function umzugBildschirm(plan) {
  const t = umzugTexte(plan);
  return new Promise((fertig) => {
    document.body.classList.add("ohne-tabs");
    $(".tabs").hidden = true;
    $("#umzug").hidden = false;
    if (t.titel) $("#umzug-titel").textContent = t.titel;   // sonst gilt der Text aus index.html
    if (t.text) $("#umzug-text").textContent = t.text;
    if (t.start) $("#btn-umzug-start").textContent = t.start;
    $("#umzug-zahlen").textContent = t.zahlen;
    let gesichert = false;

    $("#btn-umzug-sicherung").addEventListener("click", () => {
      herunterladen(JSON.stringify(t.sicherung, null, 2), `feel-backup-vor-umzug_${heuteIso()}.json`, "application/json");
      gesichert = true;
      $("#btn-umzug-start").disabled = false;
      $("#umzug-status").textContent = t.bereit;
    });

    async function umziehen() {
      $("#btn-umzug-start").disabled = true;
      $("#umzug-status").textContent = "Einen Moment …";
      try {
        const ist = await umzugAusfuehren(plan, { sicherungGespeichert: gesichert });
        $("#umzug").hidden = true;
        $(".tabs").hidden = false;
        document.body.classList.remove("ohne-tabs");
        meldung(t.fertig(ist));
        fertig();
      } catch (fehler) {
        $("#umzug-status").textContent = t.fehler(fehler.message);
        $("#btn-umzug-start").disabled = false;
      }
    }
    $("#btn-umzug-start").addEventListener("click", umziehen);
    $("#btn-umzug-ohne").addEventListener("click", () => {
      if (confirm(t.ohne)) umziehen();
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
  if (plan?.art === "neu" || plan?.leer) await umzugAusfuehren(plan);   // nichts zu sichern
  else if (plan?.art === "localStorage" || plan?.art === "erweiterung") await umzugBildschirm(plan);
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
  sortierenEinrichten();
  experimenteEinrichten();
  saetzeEinrichten();
  rueckblickEinrichten();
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
