// ============================================================
// Eigene Sätze: eine Liste, die du selbst pflegst (z. B. Sätze, die sich
// bewährt haben). Sie erscheint nur in diesem Reiter – nie als Pop-up.
// Ein Satz: { id, text, erstellt, geaendert }
// ============================================================
import { $, esc, jetztIso, meldung, neueId } from "./hilfen.js";
import { daten, loeschen, speichern } from "./speicher.js";
import { ansichtAnmelden } from "./navigation.js";

let bearbeitetId = null;

function saetzeZeichnen() {
  const liste = [...daten.saetze].sort((a, b) => a.erstellt.localeCompare(b.erstellt));
  $("#s-liste").innerHTML = liste.length
    ? liste.map((s) => (s.id === bearbeitetId
      ? `<div class="satz-bearbeiten" data-satz-id="${esc(s.id)}">
          <textarea rows="3" aria-label="Satz bearbeiten">${esc(s.text)}</textarea>
          <div class="paar">
            <button type="button" class="knopf" data-aktion="abbrechen">Abbrechen</button>
            <button type="button" class="knopf haupt" data-aktion="speichern">Speichern</button>
          </div>
          <button type="button" class="text-knopf gefahr" data-aktion="loeschen">Satz löschen</button>
        </div>`
      : `<button type="button" class="satz" data-satz-id="${esc(s.id)}">${esc(s.text)}</button>`)).join("")
    : `<p class="leise">Noch keine eigenen Sätze.</p>`;
  $("#s-liste textarea")?.focus();
}

export function saetzeEinrichten() {
  ansichtAnmelden("saetze", () => { bearbeitetId = null; saetzeZeichnen(); });

  $("#s-formular").addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const text = $("#s-neu").value.trim();
    if (!text) return;
    if (!(await speichern("saetze", { id: neueId(), text, erstellt: jetztIso() }))) return;
    $("#s-neu").value = "";
    saetzeZeichnen();
    meldung("Satz gespeichert ✓");
  });

  $("#s-liste").addEventListener("click", async (ev) => {
    const el = ev.target.closest("[data-satz-id]");
    if (!el) return;
    const id = el.dataset.satzId;
    const aktion = ev.target.closest("[data-aktion]")?.dataset.aktion;
    if (!aktion) {               // Satz angetippt: bearbeiten
      bearbeitetId = id;
      return saetzeZeichnen();
    }
    if (aktion === "speichern") {
      const text = el.querySelector("textarea").value.trim();
      if (!text) return meldung("Ein leerer Satz lässt sich nicht speichern – ggf. löschen.");
      const s = daten.saetze.find((x) => x.id === id);
      if (!(await speichern("saetze", { ...s, text, geaendert: jetztIso() }))) return;
    }
    if (aktion === "loeschen") {
      if (!confirm("Diesen Satz löschen?")) return;
      if (!(await loeschen("saetze", id))) return;
    }
    bearbeitetId = null;
    saetzeZeichnen();
  });
}
