// ============================================================
// Service Worker: legt die App-Dateien im Cache (Zwischenspeicher) ab,
// damit Feel auch ohne Internet startet.
//
// Jede Version wird KOMPLETT auf einmal geladen und unter eigenem Namen
// abgelegt ("feel-7", "feel-8", …). So laufen nie alte und neue Dateien
// gemischt. Die App startet immer aus dem Cache.
//
// Woher weiß das Handy von einer neuen Version? Beim Öffnen fragt der
// Browser bei GitHub nach, ob sich diese Datei (sw.js) geändert hat.
// Darum: Bei JEDER neuen Version VERSION hochzählen (gleiche Nummer wie
// APP_VERSION in js/version.js) und neue Dateien in DATEIEN eintragen.
//
// Deine Einträge liegen NICHT hier, sondern in IndexedDB (siehe js/speicher.js).
// ============================================================

const VERSION = "8";
const CACHE = `feel-${VERSION}`;
const DATEIEN = [
  "./", "index.html", "style.css", "manifest.webmanifest", "icon-192.png", "icon-512.png",
  "js/app.js", "js/hilfen.js", "js/speicher.js", "js/version.js", "js/woerter.js", "js/navigation.js",
  "js/umzug.js", "js/backup.js", "js/karten.js", "js/start.js", "js/liste.js", "js/export.js",
  "js/schnellcheck.js", "js/einstellungen.js", "js/gruebeln.js", "js/experimente.js", "js/saetze.js",
  "js/rueckblick.js", "js/sortieren.js",
];

// Neue Version: alle Dateien frisch vom Server holen und ablegen.
// cache: "reload" umgeht den Zwischenspeicher des Browsers.
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) =>
      cache.addAll(DATEIEN.map((datei) => new Request(datei, { cache: "reload" }))))
  );
  self.skipWaiting();   // nicht warten, bis alle Fenster zu sind
});

// Allen offenen Feel-Fenstern eine Nachricht schicken
async function fensterBenachrichtigen(nachricht) {
  const fenster = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
  for (const f of fenster) f.postMessage(nachricht);
}

// Alte Versionen aufräumen. Gab es eine alte, laufen offene Fenster noch mit ihr:
// Bescheid geben, damit dort "Neue Version geladen" erscheint.
self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const alte = (await caches.keys()).filter((n) => n !== CACHE);
    await Promise.all(alte.map((n) => caches.delete(n)));
    await self.clients.claim();
    if (alte.length) await fensterBenachrichtigen("neue-version");
  })());
});

// Jede Anfrage der App: zuerst aus dem Cache, nur falls dort nicht vorhanden aus dem Netz
self.addEventListener("fetch", (event) => {
  const anfrage = event.request;
  if (anfrage.method !== "GET" || new URL(anfrage.url).origin !== self.location.origin) return;
  event.respondWith(
    caches.open(CACHE)
      .then((cache) => cache.match(anfrage, { ignoreSearch: true }))
      .then((treffer) => treffer || fetch(anfrage))
  );
});

// Tippen auf die Benachrichtigung "Grübelzeit": Feel öffnen bzw. nach vorne holen
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil((async () => {
    const fenster = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    if (fenster.length) {
      fenster[0].postMessage("gruebelzeit");
      return fenster[0].focus();
    }
    return self.clients.openWindow("./#gruebeln");
  })());
});
