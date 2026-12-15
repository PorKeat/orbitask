/* Orbitask service worker: offline app shell and cached page reads. */

// Bump this whenever a deploy changes client chunks. Activation removes every
// cache that does not match the current version, preventing stale JS chunks
// from being paired with a newer server build.
const VERSION = "orbitask-v51";
const STATIC_CACHE = `${VERSION}-static`;
const PAGE_CACHE = `${VERSION}-pages`;
const OFFLINE_URL = "/offline";

let currentUser = null;

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(STATIC_CACHE)
      .then((cache) => cache.addAll([OFFLINE_URL, "/brand/orbitask-mark.png"]))
      .catch(() => undefined)
      .then(() => self.skipWaiting()),
  );
});

function staticCacheVersion(key) {
  const match = /^orbitask-v(\d+)-static$/.exec(key);
  return match ? Number(match[1]) : -1;
}

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => {
        // Keep the previous build's static chunks for open tabs whose lazy
        // imports may still reference the old hashes during an update.
        const previousStatic = keys
          .filter(
            (key) =>
              key !== STATIC_CACHE &&
              key.startsWith("orbitask-") &&
              key.endsWith("-static"),
          )
          .sort((a, b) => staticCacheVersion(a) - staticCacheVersion(b))
          .pop();
        return Promise.all(
          keys
            .filter(
              (key) =>
                key !== STATIC_CACHE &&
                key !== PAGE_CACHE &&
                key !== previousStatic &&
                !key.startsWith(`${VERSION}-pages-`),
            )
            .map((key) => caches.delete(key)),
        );
      })
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("message", (event) => {
  const data = event.data || {};
  if (data.type === "set-user" && typeof data.userId === "string") {
    currentUser = data.userId;
    event.waitUntil(
      caches
        .open(STATIC_CACHE)
        .then((cache) =>
          cache.put("/__tf_user", new Response(data.userId)),
        )
        .catch(() => undefined),
    );
  }
  if (data.type === "clear") {
    currentUser = null;
    event.waitUntil(
      Promise.all([
        caches
          .keys()
          .then((keys) =>
            Promise.all(
              keys
                .filter((key) => key.startsWith(`${VERSION}-pages`))
                .map((key) => caches.delete(key)),
            ),
          ),
        caches
          .open(STATIC_CACHE)
          .then((cache) => cache.delete("/__tf_user"))
          .catch(() => undefined),
      ]),
    );
  }
});

async function resolveUser() {
  if (currentUser) return currentUser;
  try {
    const stored = await caches.match("/__tf_user");
    if (stored) {
      currentUser = (await stored.text()) || null;
    }
  } catch {
    currentUser = null;
  }
  return currentUser;
}

function pageCacheName() {
  return currentUser ? `${VERSION}-pages-${currentUser}` : PAGE_CACHE;
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/")) return;

  if (request.mode === "navigate") {
    event.respondWith(
      (async () => {
        await resolveUser();
        const cache = await caches.open(pageCacheName());
        try {
          const response = await fetch(request);
          if (response.ok && response.headers.get("content-type")?.includes("text/html")) {
            cache.put(request, response.clone());
          }
          return response;
        } catch {
          const cached = await cache.match(request);
          if (cached) return cached;
          const offline = await caches.match(OFFLINE_URL);
          return (
            offline ||
            new Response("You are offline.", {
              status: 503,
              headers: { "content-type": "text/plain" },
            })
          );
        }
      })(),
    );
    return;
  }

  if (
    url.pathname.startsWith("/_next/static/") ||
    url.pathname.startsWith("/brand/") ||
    /\.(?:css|js|woff2?|png|jpg|jpeg|svg|webp|ico)$/.test(url.pathname)
  ) {
    event.respondWith(
      (async () => {
        const cached = await caches.match(request);
        if (cached) return cached;
        const response = await fetch(request);
        if (response.ok) {
          const cache = await caches.open(STATIC_CACHE);
          cache.put(request, response.clone());
        }
        return response;
      })(),
    );
  }
});
