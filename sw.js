/* Service worker del índice. CACHE_VERSION se actualiza al construir o actualizar el sitio. */
const CACHE_VERSION = "c9a053a65a2d";
const CACHE_SHELL = "bfl-shell-" + CACHE_VERSION;
const CACHE_DATOS = "bfl-datos-" + CACHE_VERSION;

const SHELL = [
  "./",
  "./index.html",
  "./css/estilo.css",
  "./js/app.js",
  "./js/buscar.js",
  "./js/instalar.js",
  "./manifest.webmanifest",
  "./iconos/icon-192.png",
  "./iconos/icon-512.png",
  "./iconos/icon-192-maskable.png",
  "./iconos/icon-512-maskable.png",
  "./iconos/apple-touch-icon.png",
];

const DATOS = [
  "./datos/meta.json",
  "./datos/clips.json",
  "./datos/vecinos.json",
  "./datos/transcripciones.json",
  "./datos/palabras.json",
  "./datos/embeddings.i8",
  "./datos/embeddings_escalas.f32",
  "./datos/palabras_embeddings.i8",
  "./datos/palabras_escalas.f32",
  "./datos/palabras_idf.f32",
];

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const shell = await caches.open(CACHE_SHELL);
    await shell.addAll(SHELL);
    // Los datos pesan unos 24 MiB: se guardan en segundo plano y no bloquean
    // la instalación si fallan; la primera visita en línea los termina de cubrir.
    const datos = await caches.open(CACHE_DATOS);
    await Promise.allSettled(DATOS.map((u) => datos.add(u)));
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const keep = new Set([CACHE_SHELL, CACHE_DATOS]);
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => !keep.has(k)).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

function esDato(url) {
  return url.pathname.includes("/datos/");
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  event.respondWith((async () => {
    const cacheName = esDato(url) ? CACHE_DATOS : CACHE_SHELL;
    const cache = await caches.open(cacheName);
    const guardado = await cache.match(req, { ignoreSearch: true });
    if (guardado) return guardado;
    try {
      const red = await fetch(req);
      if (red && red.ok) {
        cache.put(req, red.clone());
      }
      return red;
    } catch (err) {
      if (req.mode === "navigate") {
        const inicio = await cache.match("./index.html") || await cache.match("./");
        if (inicio) return inicio;
      }
      throw err;
    }
  })());
});
