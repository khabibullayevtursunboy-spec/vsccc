const CACHE_NAME = "oila-budjet-v1";
const ASSETS = [
  "./",
  "./index.html",
  "./styles.css",
  "./app.js",
  "./manifest.json",
  "./icon.svg",
  "./icon-192.png",
  "./icon-512.png",
  "./icon-maskable-512.png",
  "./apple-touch-icon.png"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  if (event.request.url.includes("api.groq.com")) return;
  event.respondWith(
    fetch(event.request)
      .then((res) => {
        if (res.ok) {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
        }
        return res;
      })
      .catch(() => caches.match(event.request).then((cached) => cached || caches.match("./index.html")))
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clients) => {
      if (clients.length) {
        clients[0].focus();
        return clients[0].navigate("./index.html?tab=home");
      }
      return self.clients.openWindow("./index.html?tab=home");
    })
  );
});

self.addEventListener("periodicsync", (event) => {
  if (event.tag === "daily-budget-report") {
    event.waitUntil(
      self.registration.showNotification("Oila Budjet", {
        body: "Kunlik moliyaviy hisobot tayyor. Ilovani ochib AI maslahatchidan so'rang.",
        icon: "./icon-192.png",
        badge: "./icon-192.png",
        tag: "daily-budget-report"
      })
    );
  }
});
