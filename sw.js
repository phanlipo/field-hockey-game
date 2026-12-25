// Offline-Speicher der Web-Version (D52). Unity setzt beim Build Version und Dateinamen ein, dadurch ändert sich diese
// Datei mit jeder Version und der Browser richtet den neuen Speicher ein.
//
// - Startseite: zuerst aus dem Netz (sofort die neue Version), sonst aus dem Speicher.
// - Build/: zuerst aus dem Speicher, denn die Namen tragen eine Prüfsumme und ihr Inhalt ändert sich nie.
// - Logo und Manifest: ebenfalls zuerst aus dem Speicher, sie werden mit jeder Version erneuert.
// - Der Speicher wird nur beim Einrichten gefüllt, immer mit allen Dateien genau einer Version. So passen Startseite und
//   Spieldateien offline immer zusammen.

const buildFiles = [
  "Build/b7112d8dce17e30ec0252143a8287ff5.loader.js",
  "Build/4f5cf9178b3d1ca19b7f06ae4341f88d.data.unityweb",
  "Build/36a2cee47db91361aca9f6fce6af6d8f.framework.js.unityweb",
  "Build/d1dd9120d82d8b9d211995f11e618901.wasm.unityweb",
];
const pageFiles = ["manifest.webmanifest", "TemplateData/logo.png"];

const scope = self.registration.scope;
// Der Speicher gilt für die ganze Domain (github.io): Der Pfad im Namen trennt uns von anderen Seiten desselben Besitzers
const cachePrefix = "field-hockey|" + scope + "|";
const cacheName = cachePrefix + "0.4.3" + "|" + buildFiles.join("|");
const networkTimeout = 4000; // ms: bei sehr schlechtem Netz lieber aus dem Speicher starten

async function install() {
  // Startseite am Zwischenspeicher vorbei holen. Passt sie nicht zu diesem Build (GitHub Pages verteilt gerade erst),
  // brechen wir ab: Der alte Speicher bleibt, der Browser versucht es beim nächsten Start wieder.
  const page = await fetch(scope, { cache: "reload" });
  if (!page.ok || !(await page.clone().text()).includes("b7112d8dce17e30ec0252143a8287ff5.loader.js"))
    throw new Error("Startseite passt nicht zu diesem Build");

  const cache = await caches.open(cacheName);
  try {
    // Die großen Dateien hat das Spiel gerade geladen, sie kommen meist ohne zweiten Download aus dem Browser
    await cache.addAll(buildFiles);
    await cache.addAll(pageFiles.map(file => new Request(file, { cache: "reload" })));
    await cache.put(scope, page);
  } catch (error) {
    await caches.delete(cacheName);
    throw error;
  }
  await self.skipWaiting();
}

async function activate() {
  for (const name of await caches.keys())
    if (name.startsWith(cachePrefix) && name !== cacheName)
      await caches.delete(name);
}

async function fromCache(key) {
  return (await caches.open(cacheName)).match(key);
}

async function cacheFirst(request) {
  return (await fromCache(request.url)) || fetch(request);
}

async function startPage(request) {
  const cached = await fromCache(scope);
  if (!cached) return fetch(request);
  const timeout = new Promise(resolve => setTimeout(resolve, networkTimeout));
  const response = await Promise.race([fetch(request).catch(() => null), timeout]);
  return response && response.ok ? response : cached;
}

self.addEventListener("install", event => event.waitUntil(install()));
self.addEventListener("activate", event => event.waitUntil(activate()));
self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET" || !request.url.startsWith(scope)) return;
  const path = new URL(request.url).pathname.slice(new URL(scope).pathname.length);
  if (path === "" || path === "index.html") event.respondWith(startPage(request));
  else if (path.startsWith("Build/") || pageFiles.includes(path)) event.respondWith(cacheFirst(request));
});
