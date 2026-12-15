const CACHE_NAME = "leaplingo-v8";
const APP_FILES = [
  "./",
  "./index.html",
  "./style.css",
  "./lesson-data.js",
  "./library-data.js",
  "./script.js",
  "./studio.js",
  "./pwa.js",\n  "./supabase-config.js",\n  "./account-sync.js",\n  "./account-sync.css",
  "./learning-libraries.js",
  "./pwa.js",\n  "./supabase-config.js",\n  "./account-sync.js",\n  "./account-sync.css",
  "./manifest.webmanifest",
  "./images/leaplingo_mascot.png",
  "./images/leaplingo-about-banner.png"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_FILES))
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((names) => Promise.all(
      names
        .filter((name) => name !== CACHE_NAME)
        .map((name) => caches.delete(name))
    ))
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;

  event.respondWith(
    caches.match(event.request).then((cached) => {
      const network = fetch(event.request)
        .then((response) => {
          if (response && response.ok && response.type === "basic") {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
          }
          return response;
        })
        .catch(() => cached);

      return cached || network;
    })
  );
});
