/* Lectern service worker — keeps the whole app in the browser, so it opens with no internet at all.
   Generated from sw.template.js by make-sw.py (do not edit sw.js by hand). */
const CACHE = 'lectern-57aa708a17';
const CORE = [
  "./",
  "Lectern.html",
  "manifest.webmanifest",
  "LICENSE",
  "package.json",
  "api/report.js",
  "api/stat.js",
  "app/companion.js",
  "app/core.js",
  "app/drive.js",
  "app/errors.js",
  "app/extras.js",
  "app/fonts.css",
  "app/link.js",
  "app/list.js",
  "app/log.js",
  "app/presenter.js",
  "app/queue.js",
  "app/start.js",
  "app/style.css",
  "app/telemetry.js",
  "app/thumbs.js",
  "app/viewer-input.js",
  "app/viewer-queue.js",
  "app/viewer-timer.js",
  "app/viewer-ui.js",
  "app/viewers.js",
  "app/fonts/inter-cyrillic-ext-wght-normal.woff2",
  "app/fonts/inter-cyrillic-wght-normal.woff2",
  "app/fonts/inter-latin-ext-wght-normal.woff2",
  "app/fonts/inter-latin-wght-normal.woff2",
  "app/lib/UTIF.js",
  "app/lib/docx-preview.min.js",
  "app/lib/jszip.min.js",
  "app/lib/pako_inflate.min.js",
  "app/lib/peerjs.min.js",
  "app/lib/qrcode.js",
  "app/modules/fmt-archive.js",
  "app/modules/fmt-common.js",
  "app/modules/fmt-epub.js",
  "app/modules/fmt-images.js",
  "app/modules/fmt-media.js",
  "app/modules/fmt-odf.js",
  "app/modules/fmt-rtf.js",
  "app/modules/fmt-xlsx.js",
  "app/modules/ink.js",
  "app/modules/legacy.js",
  "app/modules/net.js",
  "app/modules/office.js",
  "app/modules/phone.js",
  "app/modules/selftest.js",
  "icons/apple-touch-icon.png",
  "icons/icon-192.png",
  "icons/icon-512.png",
  "icons/icon.svg",
  "icons/maskable-512.png",
  "icons/maskable.svg",
  "send/index.html"
];          // downloaded when the app is installed
const LATER = [
  "app/lib/emf-converter.min.js",
  "app/lib/heic2any.min.js",
  "app/lib/pdf.min.js",
  "app/lib/pdf.worker.min.js",
  "app/lib/pptx-preview.umd.js",
  "app/lib/xlsx.full.min.js",
  "app/modules/selftest-data.js"
];        // big libraries: fetched quietly one by one afterwards, or when first needed

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(CORE)).then(() => self.skipWaiting()));
});

// A new version: the big libraries that the old version already had are carried over (they hardly ever change), so a person who goes offline
// right after an update can still open a PDF. Whatever is missing is fetched later by fill().
async function carryOver() {
  const keys = (await caches.keys()).filter((k) => k.startsWith('lectern-') && k !== CACHE);
  const fresh = await caches.open(CACHE);
  for (const k of keys) {
    const old = await caches.open(k);
    for (const f of LATER) {
      try { if (!(await fresh.match(f))) { const hit = await old.match(f); if (hit) await fresh.put(f, hit); } } catch (e) { /* fill() will fetch it */ }
    }
  }
  await Promise.all(keys.map((k) => caches.delete(k)));
}
self.addEventListener('activate', (event) => {
  event.waitUntil(carryOver().then(() => self.clients.claim()));
});

// The page asks for this a few seconds after it has started: the rest of the app is stored for offline use, one file at a time
async function fill() {
  const cache = await caches.open(CACHE);
  for (const f of LATER) {
    try { if (!(await cache.match(f))) await cache.add(f); } catch (e) { /* no network now: next start tries again */ }
  }
}
self.addEventListener('message', (event) => { if (event.data === 'fill') event.waitUntil(fill()); });

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  if (new URL(req.url).pathname.startsWith('/send')) return;        // the phone's page is not part of the app: always from the network
  event.respondWith(
    caches.match(req, { ignoreSearch: true }).then((hit) => {
      if (hit) return hit;
      if (req.mode === 'navigate') return caches.match('Lectern.html');     // any address inside the app opens the app
      return fetch(req).then((res) => {                     // a big library asked for before the quiet fill reached it: keep it for next time
        if (res.ok && LATER.some((f) => req.url.endsWith('/' + f))) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
        return res;
      });
    })
  );
});
