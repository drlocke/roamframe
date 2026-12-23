/* Cache only named public app assets. Journeys are never uploaded or cached.
 * Shared files use a temporary local queue, removed immediately on consumption. */
const VERSION = "roamframe-shell-v18";
const BASE = new URL("./", self.location).pathname;
const PUBLIC = [
  "",
  "index.html",
  "app.css",
  "media.css",
  "transport.css",
  "export.css",
  "import.css",
  "fonts.css",
  "app.js",
  "model.js",
  "transport.js",
  "i18n.js",
  "language.js",
  "locales/de.js",
  "media-source.js",
  "media-meta.js",
  "media-match.js",
  "media-library.js",
  "film-layers.js",
  "film-media.js",
  "transitions.js",
  "film-text.js",
  "film-type.js",
  "film-titles.js",
  "looks.js",
  "setting-groups.js",
  "film-time.js",
  "film-story.js",
  "media-panel.js",
  "transport-panel.js",
  "export-panel.js",
  "renderer.js",
  "road-map.js",
  "graphics.js",
  "map-provider.js",
  "atlas-style.js",
  "film-plan.js",
  "journey.js",
  "direct-path.js",
  "legs.js",
  "day-calendar.js",
  "trips.js",
  "gpx.js",
  "place-names.js",
  "place-labels.js",
  "town-labels.js",
  "road-fill.js",
  "film-style.js",
  "label-layout.js",
  "trip-stats.js",
  "overview-card.js",
  "country-data.js",
  "country-context.js",
  "country-layout.js",
  "data/countries.geojson",
  "data/flags-atlas.png",
  "map-snapshot.js",
  "route-clip.js",
  "vehicles.js",
  "vehicle-brush.js",
  "vehicle-originals.js",
  "vehicle-cars.js",
  "vehicle-travel.js",
  "garage.js",
  "mp4-export.js",
  "video-format.js",
  "video-frames.js",
  "clips.js",
  "share.js",
  "still.js",
  "vendor/maplibre-gl.mjs",
  "vendor/maplibre-gl-worker.mjs",
  "vendor/maplibre-gl-shared.mjs",
  "vendor/media-codecs.mjs",
  "storage.js",
  "guide.html",
  "guide.de.html",
  "guide.js",
  "privacy.html",
  "privacy.de.html",
  "manifest.webmanifest",
  "icons/icon.svg",
  "icons/icon-192.png",
  "icons/icon-512.png",
  "icons/maskable-512.png",
].map((path) => BASE + path);
self.addEventListener("install", (e) =>
  e.waitUntil(
    caches
      .open(VERSION)
      .then((c) =>
        c.addAll(PUBLIC.map((url) => new Request(url, { cache: "reload" }))),
      )
      .then(() => self.skipWaiting()),
  ),
);
self.addEventListener("activate", (e) =>
  e.waitUntil(
    Promise.all([
      caches
        .keys()
        .then((keys) =>
          Promise.all(
            keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)),
          ),
        ),
      self.clients.claim(),
      purgeShares().catch(() => {}),
    ]),
  ),
);
function db() {
  return new Promise((resolve, reject) => {
    const r = indexedDB.open("roamframe-share-queue", 1);
    r.onupgradeneeded = () => {
      r.result.createObjectStore("shares", { autoIncrement: true });
    };
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}
async function purgeShares() {
  const d = await db();
  await new Promise((resolve) => {
    const tx = d.transaction("shares", "readwrite"),
      s = tx.objectStore("shares"),
      r = s.openCursor();
    r.onsuccess = () => {
      const c = r.result;
      if (c) {
        if (
          !Number.isFinite(c.value.created) ||
          Date.now() - c.value.created < 0 ||
          Date.now() - c.value.created >= 3600000
        )
          c.delete();
        c.continue();
      }
    };
    tx.oncomplete = resolve;
    tx.onerror = resolve;
  });
  d.close();
}
async function receive(request) {
  try {
    if (Number(request.headers.get("content-length") || 0) > 52 * 1024 * 1024)
      throw new Error("File too large");
    let received = 0;
    const chunks = [],
      reader = request.body?.getReader();
    if (!reader) throw new Error("No shared file body");
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      received += value.byteLength;
      if (received > 52 * 1024 * 1024) {
        await reader.cancel();
        throw new Error("File too large");
      }
      chunks.push(value);
    }
    const form = await new Response(new Blob(chunks), {
        headers: { "Content-Type": request.headers.get("Content-Type") || "" },
      }).formData(),
      files = form.getAll("timeline");
    if (
      !files.length ||
      files.length > 20 ||
      files.some(
        (f) =>
          !(f instanceof File) ||
          // Some apps share a recording under a name without an extension.
          !(/\.(json|gpx)$/i.test(f.name) || /json|gpx|xml/i.test(f.type)),
      ) ||
      files.reduce((s, f) => s + f.size, 0) > 50 * 1024 * 1024
    )
      throw new Error("Choose JSON or GPX files totalling at most 50 MiB.");
    const d = await db();
    await new Promise((resolve, reject) => {
      const tx = d.transaction("shares", "readwrite"),
        s = tx.objectStore("shares");
      s.clear();
      for (const f of files)
        s.add({ name: f.name, blob: f, created: Date.now() });
      tx.oncomplete = resolve;
      tx.onerror = reject;
    });
    d.close();
    return Response.redirect(`${BASE}?shared=1`, 303);
  } catch {
    return new Response(
      "Could not receive that file. Open Roamframe and use Import Timeline with JSON or GPX files up to 50 MiB.",
      {
        status: 400,
        headers: { "Content-Type": "text/plain", "Cache-Control": "no-store" },
      },
    );
  }
}
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (u.origin !== self.location.origin) return;
  if (e.request.method === "POST" && u.pathname === `${BASE}share-target`) {
    e.respondWith(receive(e.request));
    return;
  }
  if (e.request.method !== "GET" || u.search || !PUBLIC.includes(u.pathname))
    return;
  e.respondWith(
    fetch(e.request)
      .then((response) => {
        if (response.ok) {
          const copy = response.clone();
          e.waitUntil(caches.open(VERSION).then((c) => c.put(e.request, copy)));
        }
        return response;
      })
      .catch(() => caches.match(e.request)),
  );
});
