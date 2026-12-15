const CACHE_NAME = "leaplingo-v9";
const APP_FILES = [
  "./",
  "./index.html",
  "./style.css",
  "./account-sync.css",
  "./lesson-data.js",
  "./library-data.js",
  "./learning-libraries.js",
  "./script.js",
  "./studio.js",
  "./pwa.js",
  "./supabase-config.js",
  "./account-sync.js",
  "./manifest.webmanifest",
  "./images/leaplingo_mascot.png",
  "./images/leaplingo-about-banner.png"
];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_FILES)));
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(caches.keys().then((names) => Promise.all(
    names.filter((name) => name.startsWith("leaplingo-") && name !== CACHE_NAME)
      .map((name) => caches.delete(name))
  )));
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  event.respondWith(caches.match(event.request).then((cached) => {
    const network = fetch(event.request).then((response) => {
      if (response && response.ok && response.type === "basic") {
        const copy = response.clone();
        caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
      }
      return response;
    }).catch(() => cached);
    return cached || network;
  }));
});
