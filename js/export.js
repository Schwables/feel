// ============================================================
// Export: Wochenexport als Markdown und das JSON-Backup.
//
// Der Wochenexport hat vier feste Abschnitte und einen, der nur erscheint, wenn es
// im Zeitraum etwas dafür gibt:
//   1. Schnell-Checks chronologisch (mit alten Einträgen und Kurz-Checks)
//   2. Kurzstatistik (nur Zählungen, keine Bewertung)
//   3. Experimente als Tabelle
//   4. Grübelaufschub
//   5. Abendrückblick (nur mit Rückblicken im Zeitraum – ältere Exporte bleiben so gleich)
// ============================================================
import {
  $, anzahlText, datumIso, einzeilig, herunterladen, meldung, nachZeit, tagText, tagVon,
  tageZwischen, uhrzeit,
} from "./hilfen.js";
import { daten } from "./speicher.js";
import { ansichtAnmelden } from "./navigation.js";
import { backupEinrichten, backupStandRendern } from "./backup.js";
import { besprechungText, DAUER_TEXT, ERFUELLT_TEXT, PHASE_TEXT, STATUS_TEXT, WERT_ZEICHEN } from "./woerter.js";
import { koerperAlt } from "./karten.js";
import { differenz, differenzText, ergebnisWerte, istOffen, terminText, vorhersageText } from "./experimente.js";
import { APP_VERSION } from "./version.js";

const oderStrich = (text) => einzeilig(text) || "–";
const zitat = (text) => (text ? `„${einzeilig(text)}“` : "–");
const kurzTag = (datum) => tagText(datum, true).replace(",", "");   // "Fr 27.11."
const prozent = (teil, ganz) => (ganz ? Math.round((teil / ganz) * 100) : 0);
const zelle = (text) => einzeilig(text).replace(/\|/g, "\\|") || "–";   // "|" würde die Tabelle zerteilen

// ---------- Zeitraum ----------
function zeitraum() {
  return { von: $("#e-von").value || "0000-01-01", bis: $("#e-bis").value || "9999-12-31" };
}
const imZeitraum = (z, { von, bis }) => tagVon(z) >= von && tagVon(z) <= bis;

function datenImZeitraum(zr) {
  const filter = (liste, feld = "zeit") => liste.filter((x) => imZeitraum(x[feld], zr)).sort((a, b) => a[feld].localeCompare(b[feld]));
  return {
    schnellchecks: filter(daten.schnellchecks),
    eintraege: filter(daten.eintraege),
    kurzchecks: filter(daten.kurzchecks),
    gedanken: filter(daten.gedanken),
    experimente: filter(daten.experimente, "termin"),
    rueckblicke: filter(daten.rueckblicke, "datum"),
  };
}

// Tage für "pro Tag": bei bis zu 31 Tagen alle (auch leere), sonst nur Tage mit Einträgen
function tageFuer(zr, mitDaten) {
  const echt = zr.von !== "0000-01-01" && zr.bis !== "9999-12-31";
  if (echt) {
    const alle = tageZwischen(zr.von, zr.bis);
    if (alle.length <= 31) return alle;
  }
  return [...new Set(mitDaten.map(tagVon))].sort();
}

// ---------- 1. Schnell-Checks ----------
function schnellcheckBlock(s) {
  const gefuehle = s.gefuehle.map((g) => `${g.wort} ${g.zahl}`).join(", ");
  const zeilen = [
    `**${uhrzeit(s.zeit)}** · ${gefuehle}`,
    `- Situation: ${oderStrich(s.situation)}`,
    `- Körper: ${oderStrich(s.koerper.join(", "))}`,
    `- Gedanke: ${zitat(s.gedanke)}`,
  ];
  if (s.besprechung) zeilen.push(`- Besprechung: ${besprechungText(s.besprechung)}`);
  return zeilen.join("\n");
}

function eintragBlock(e) {
  const gefuehle = (e.gefuehle ?? []).map((g) => `${g.wort} ${g.staerke}`).join(", ") || "–";
  const zeilen = [
    `**${uhrzeit(e.zeit)}** · Eintrag (alt) · ${gefuehle}`,
    `- Situation: ${oderStrich(e.situation)}`,
    `- Gedanke: ${zitat(e.gedanke)}`,
    `- Körper: ${oderStrich(koerperAlt(e))}`,
    `- Getan: ${oderStrich(e.getan)}`,
  ];
  if (e.besprechung) zeilen.push(`- Besprechung: ${besprechungText(e.besprechung)}`);
  return zeilen.join("\n");
}

function kurzcheckBlock(c) {
  const koerper = (c.koerper ?? []).join(", ");
  return `**${uhrzeit(c.zeit)}** · Kurz-Check (alt) · ${WERT_ZEICHEN[c.wert]}${c.stichwort ? " " + einzeilig(c.stichwort) : ""}`
    + (koerper ? ` · Körper: ${koerper}` : "");
}

function abschnitt1(d) {
  const alle = [
    ...d.schnellchecks.map((x) => ({ zeit: x.zeit, text: schnellcheckBlock(x) })),
    ...d.eintraege.map((x) => ({ zeit: x.zeit, text: eintragBlock(x) })),
    ...d.kurzchecks.map((x) => ({ zeit: x.zeit, text: kurzcheckBlock(x) })),
  ].sort(nachZeit);
  if (!alle.length) return "## 1. Schnell-Checks\n\n_Keine Schnell-Checks im Zeitraum._";
  const bloecke = [];
  let tag = null;
  for (const x of alle) {
    if (tagVon(x.zeit) !== tag) {
      tag = tagVon(x.zeit);
      bloecke.push(`### ${tagText(tag)}`);
    }
    bloecke.push(x.text);
  }
  return `## 1. Schnell-Checks\n\n${bloecke.join("\n\n")}`;
}

// ---------- 2. Kurzstatistik ----------
function abschnitt2(d, zr) {
  const erfasst = [...d.schnellchecks, ...d.eintraege, ...d.kurzchecks];
  const tage = tageFuer(zr, erfasst.map((x) => x.zeit));
  const proTag = new Map(tage.map((t) => [t, 0]));
  for (const x of erfasst) proTag.set(tagVon(x.zeit), (proTag.get(tagVon(x.zeit)) ?? 0) + 1);

  // Gefühle aus Schnell-Checks und alten Einträgen
  const werte = [
    ...d.schnellchecks.flatMap((s) => s.gefuehle.map((g) => ({ wort: g.wort, zahl: g.zahl, x: s, situation: s.situation }))),
    ...d.eintraege.flatMap((e) => (e.gefuehle ?? []).map((g) => ({ wort: g.wort, zahl: g.staerke, x: e, situation: e.situation }))),
  ];
  const haeufig = new Map();
  for (const w of werte) haeufig.set(w.wort, (haeufig.get(w.wort) ?? 0) + 1);
  const top = [...haeufig].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "de")).slice(0, 5);
  const max = werte.length ? Math.max(...werte.map((w) => w.zahl)) : null;
  const hoechste = werte.filter((w) => w.zahl === max).sort((a, b) => nachZeit(a.x, b.x)).slice(0, 3);

  const teile = [];
  if (d.schnellchecks.length) teile.push(anzahlText(d.schnellchecks.length, "Schnell-Check", "Schnell-Checks"));
  if (d.eintraege.length) teile.push(anzahlText(d.eintraege.length, "alter Eintrag", "alte Einträge"));
  if (d.kurzchecks.length) teile.push(anzahlText(d.kurzchecks.length, "alter Kurz-Check", "alte Kurz-Checks"));
  const tageMit = [...proTag.values()].filter((n) => n > 0).length;
  const ohne = [...proTag].filter(([, n]) => n === 0).map(([t]) => kurzTag(t));

  return [
    "## 2. Kurzstatistik",
    "",
    `- Einträge: ${erfasst.length} an ${tageMit} von ${proTag.size} Tagen${teile.length ? ` (${teile.join(", ")})` : ""}`,
    `- Häufigste Gefühle: ${top.map(([w, n]) => `${w} ${n}×`).join(", ") || "–"}`,
    `- Höchster Wert: ${hoechste.map((w) =>
      `${w.wort} ${w.zahl} – ${einzeilig(w.situation) || "ohne Situation"} (${tagText(tagVon(w.x.zeit), true)} ${uhrzeit(w.x.zeit)})`).join("; ") || "–"}`,
    `- Einträge pro Tag: ${[...proTag].map(([t, n]) => `${kurzTag(t)} ${n}`).join(" · ") || "–"}`,
    `- Tage ohne Eintrag: ${ohne.join(", ") || "keine"}`,
  ].join("\n");
}

// ---------- 3. Experimente ----------
function ergebnisZelle(s) {
  const werte = ergebnisWerte(s.ergebnis);
  if (!werte.length) return null;
  return werte.map((w) => {
    const d = differenz(s.vorhersage, w.wert);
    return `${w.phase ? PHASE_TEXT[w.phase] + " " : ""}${w.wert}${d == null ? "" : ` (${differenzText(d)})`}`;
  }).join(", ");
}

function abschnitt3(d) {
  if (!d.experimente.length) return "## 3. Experimente\n\n_Keine Experimente im Zeitraum._";
  const zeilen = d.experimente.map((x) => {
    const vorhersage = x.skalen.map((s) => `${s.name} ${vorhersageText(s.vorhersage)}`).join("; ");
    const ergebnis = istOffen(x) ? "offen"
      : x.skalen.map((s) => `${s.name} ${ergebnisZelle(s) ?? "–"}`).join("; ");
    const kriterium = `${einzeilig(x.kriterium) || "–"}${x.erfuellt ? ` – erfüllt: ${ERFUELLT_TEXT[x.erfuellt]}` : ""}`;
    return `| ${zelle(x.was)} | ${terminText(x)} | ${zelle(vorhersage)} | ${zelle(ergebnis)} | ${zelle(kriterium)} |`;
  });
  const notizen = d.experimente.filter((x) => x.notiz).map((x) => `- ${einzeilig(x.was)}: ${einzeilig(x.notiz)}`);
  return [
    "## 3. Experimente",
    "",
    "| Was | Datum | Vorhersage | Ergebnis | Kriterium |",
    "|---|---|---|---|---|",
    ...zeilen,
    ...(notizen.length ? ["", "Notizen:", ...notizen] : []),
  ].join("\n");
}

// ---------- 4. Grübelaufschub ----------
// Antworten eines sortierten Gedankens, eingerückt unter dem Gedanken; leere Felder als "–"
function sortierungZeilen(s) {
  let tun = "–";
  if (s.kannTun === "nein") tun = "nein";
  if (s.kannTun === "ja") {
    tun = `ja – ${oderStrich(s.naechsterSchritt)}${s.schrittDatum ? ` (${tagText(s.schrittDatum)})` : ""}`;
  }
  return [
    ...(s.fertig ? [] : ["Sortieren: noch nicht abgeschlossen"]),
    `Glaube ich: vorher ${s.glaubeVorher ?? "–"}, nachher ${s.glaubeNachher ?? "–"}`,
    `Befürchtung: ${oderStrich(s.befuerchtung)}`,
    `Rat an einen Freund: ${oderStrich(s.rat)}`,
    `Realistisch: ${oderStrich(s.realistisch)}`,
    `Kann ich etwas tun: ${tun}`,
    `Ausgang: ${oderStrich(s.ausgang)}`,
  ].map((z) => `  - ${z}`).join("\n");
}

function abschnitt4(d, zr) {
  const g = d.gedanken;
  if (!g.length) return "## 4. Grübelaufschub\n\n_Keine geparkten Gedanken im Zeitraum._";
  const zaehle = (liste, schluessel) => {
    const m = new Map();
    for (const x of liste) m.set(schluessel(x), (m.get(schluessel(x)) ?? 0) + 1);
    return m;
  };
  const tage = tageFuer(zr, g.map((x) => x.zeit));
  const proTag = zaehle(g, (x) => tagVon(x.zeit));
  const themen = [...zaehle(g, (x) => x.thema || "ohne Thema")].sort((a, b) => b[1] - a[1]);
  const proTagThema = tage.filter((t) => proTag.get(t)).map((t) => {
    const amTag = [...zaehle(g.filter((x) => tagVon(x.zeit) === t), (x) => x.thema || "ohne Thema")]
      .sort((a, b) => b[1] - a[1]).map(([th, n]) => `${th} ${n}`).join(", ");
    return `${kurzTag(t)}: ${amTag}`;
  });
  const status = zaehle(g, (x) => x.status);
  const stand = ["erledigt", "wichtig", "hatSich", "experiment", "sortiert", "offen"].filter((s) => status.get(s))
    .map((s) => `${STATUS_TEXT[s]} ${status.get(s)} (${prozent(status.get(s), g.length)} %)`);
  const dauer = zaehle(g, (x) => x.dauer ?? "ohne");
  const stoppen = zaehle(g, (x) => (x.konnteStoppen === true ? "ja" : x.konnteStoppen === false ? "nein" : "ohne"));
  const mitAngabe = (m, texte) => [...Object.entries(texte).filter(([k]) => m.get(k)).map(([k, t]) => `${t} ${m.get(k)}`),
    ...(m.get("ohne") ? [`ohne Angabe ${m.get("ohne")}`] : [])].join(" · ");

  const liste = g.map((x) => `- ${kurzTag(tagVon(x.zeit))} ${uhrzeit(x.zeit)}${x.thema ? ` · ${einzeilig(x.thema)}` : ""} · ${
    zitat(x.text)} → ${STATUS_TEXT[x.status]}${x.sortierung ? `\n${sortierungZeilen(x.sortierung)}` : ""}`);

  return [
    "## 4. Grübelaufschub",
    "",
    `- Geparkt: ${anzahlText(g.length, "Gedanke", "Gedanken")}`,
    `- Pro Tag: ${tage.map((t) => `${kurzTag(t)} ${proTag.get(t) ?? 0}`).join(" · ")}`,
    `- Pro Thema: ${themen.map(([t, n]) => `${t} ${n}`).join(" · ")}`,
    `- Pro Tag und Thema: ${proTagThema.join(" · ")}`,
    `- Stand: ${stand.join(" · ")}`,
    `- Dauer: ${mitAngabe(dauer, DAUER_TEXT)}`,
    `- Konnte stoppen: ${mitAngabe(stoppen, { ja: "ja", nein: "nein" })}`,
    "",
    "Gedanken:",
    ...liste,
  ].join("\n");
}

// ---------- 5. Abendrückblick ----------
// Nach Tagen sortiert, nur ausgefüllte Felder. Tage ohne Rückblick werden nicht erwähnt.
function abschnitt5(d) {
  const tage = d.rueckblicke.map((r) => [
    `### ${tagText(r.datum)}`,
    r.punkte.length ? `Getan / stolz:\n${r.punkte.map((p) => `- ${einzeilig(p)}`).join("\n")}` : "",
    r.dankbar ? `Dankbar: ${einzeilig(r.dankbar)}` : "",
  ].filter(Boolean).join("\n\n"));
  return `## 5. Abendrückblick\n\n${tage.join("\n\n")}`;
}

// ---------- Zusammensetzen ----------
export function exportText(zr = zeitraum()) {
  const d = datenImZeitraum(zr);
  const kopf = (t) => (t === "0000-01-01" || t === "9999-12-31" ? "…" : tagText(t).slice(4));
  return [
    `# Feel-Export ${kopf(zr.von)} – ${kopf(zr.bis)}`,
    abschnitt1(d),
    abschnitt2(d, zr),
    abschnitt3(d),
    abschnitt4(d, zr),
    ...(d.rueckblicke.length ? [abschnitt5(d)] : []),
  ].join("\n\n") + "\n";
}

function anzahlImZeitraum() {
  const d = datenImZeitraum(zeitraum());
  const alt = d.eintraege.length + d.kurzchecks.length;
  return [
    anzahlText(d.schnellchecks.length, "Schnell-Check", "Schnell-Checks"),
    anzahlText(d.gedanken.length, "Gedanke", "Gedanken"),
    anzahlText(d.experimente.length, "Experiment", "Experimente"),
    d.rueckblicke.length ? anzahlText(d.rueckblicke.length, "Abendrückblick", "Abendrückblicke") : "",
    alt ? `${alt} alte` : "",
  ].filter(Boolean).join(" · ") + " im Zeitraum";
}

function exportDateiname() {
  return `feel-export_${$("#e-von").value || "anfang"}_bis_${$("#e-bis").value || "heute"}.md`;
}

function zeitraumSetzen(tage) {
  const heute = datumIso(new Date());
  if (tage === "alle") {
    const alle = [...daten.schnellchecks, ...daten.eintraege, ...daten.kurzchecks, ...daten.gedanken]
      .map((x) => tagVon(x.zeit)).concat(daten.experimente.map((x) => tagVon(x.termin)), daten.rueckblicke.map((r) => r.datum)).sort();
    $("#e-von").value = alle[0] ?? heute;
    $("#e-bis").value = alle.length && alle[alle.length - 1] > heute ? alle[alle.length - 1] : heute;
  } else {
    const von = new Date();
    von.setDate(von.getDate() - (tage - 1));   // "7 Tage" = heute und die 6 Tage davor
    $("#e-von").value = datumIso(von);
    $("#e-bis").value = heute;
  }
  vorschauZeichnen();
}

function vorschauZeichnen() {
  $("#e-anzahl").textContent = anzahlImZeitraum();
  $("#e-vorschau").textContent = exportText();
}

function exportZeichnen() {
  if (!$("#e-von").value) zeitraumSetzen(7);
  else vorschauZeichnen();
  backupStandRendern();
}

export function exportEinrichten() {
  ansichtAnmelden("export", exportZeichnen);
  backupEinrichten(exportZeichnen);
  $("#app-version").textContent = `Feel · Version ${APP_VERSION}`;

  $("#e-von").addEventListener("change", vorschauZeichnen);
  $("#e-bis").addEventListener("change", vorschauZeichnen);
  $(".schnellwahl").addEventListener("click", (ev) => {
    const knopf = ev.target.closest("[data-tage]");
    if (knopf) zeitraumSetzen(knopf.dataset.tage === "alle" ? "alle" : Number(knopf.dataset.tage));
  });

  $("#btn-kopieren").addEventListener("click", async () => {
    const text = exportText();
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // Ersatzweg für ältere Browser
      const feld = document.createElement("textarea");
      feld.value = text;
      document.body.append(feld);
      feld.select();
      document.execCommand("copy");
      feld.remove();
    }
    meldung("Kopiert ✓");
  });

  $("#btn-laden").addEventListener("click", () => herunterladen(exportText(), exportDateiname()));

  // Teilen-Menü des Handys. Chrome auf Android nimmt .md-Dateien eventuell nicht –
  // dann wird dieselbe Datei als .txt geteilt.
  $("#btn-teilen").addEventListener("click", async () => {
    const text = exportText();
    const name = exportDateiname();
    const varianten = [
      new File([text], name, { type: "text/markdown" }),
      new File([text], name.replace(/\.md$/, ".txt"), { type: "text/plain" }),
    ];
    const datei = varianten.find((d) => navigator.canShare?.({ files: [d] }));
    try {
      if (datei) await navigator.share({ files: [datei], title: "Feel-Export" });
      else if (navigator.share) await navigator.share({ title: "Feel-Export", text });
      else {
        herunterladen(text, name);
        meldung("Teilen nicht verfügbar – Datei heruntergeladen.");
      }
    } catch (fehler) {
      if (fehler.name !== "AbortError") meldung("Teilen hat nicht geklappt.");   // AbortError = selbst abgebrochen
    }
  });
}
