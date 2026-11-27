// ============================================================
// Export: Wochenexport als Markdown und das JSON-Backup.
// ============================================================
import { $ } from "./hilfen.js";
import { ansichtAnmelden } from "./navigation.js";
import { backupEinrichten, backupStandRendern } from "./backup.js";
import { APP_VERSION } from "./version.js";

function exportZeichnen() {
  backupStandRendern();
}

export function exportEinrichten() {
  ansichtAnmelden("export", exportZeichnen);
  backupEinrichten(exportZeichnen);
  $("#app-version").textContent = `Feel · Version ${APP_VERSION}`;
}
