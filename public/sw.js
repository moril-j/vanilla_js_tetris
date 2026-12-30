// Service worker: precaches the whole app, then serves cache-first with
// background network updates so the game works offline after the first visit.
//
// The two markers below are filled in at build time by the plugin in
// vite.config.js: the build id gives every deploy its own cache (old ones are
// deleted on activate) and the asset list adds the hashed JS/CSS files.

const CACHE = 'tetris-cache-__BUILD_ID__';
const PRECACHE = [
    './',
    './index.html',
    './manifest.webmanifest',
    './icons/icon-192.png',
    './icons/icon-512.png',
    './icons/apple-touch-icon.png',
    /* __BUILD_ASSETS__ */
];

self.addEventListener('install', event => {
    event.waitUntil(
        caches.open(CACHE)
            .then(cache => cache.addAll(PRECACHE))
            .then(() => self.skipWaiting())
    );
});

self.addEventListener('activate', event => {
    event.waitUntil(
        caches.keys()
            .then(keys => Promise.all(keys.filter(key => key !== CACHE).map(key => caches.delete(key))))
            .then(() => self.clients.claim())
    );
});

self.addEventListener('fetch', event => {
    const request = event.request;
    if (request.method !== 'GET') return;
    if (new URL(request.url).origin !== self.location.origin) return;

    event.respondWith(
        // ignoreVary: the precached entries were fetched by the worker, so a
        // server that sends `Vary: Origin` would otherwise make them miss for
        // the page's own <script crossorigin> / <link crossorigin> requests.
        caches.match(request, { ignoreVary: true }).then(cached => {
            const network = fetch(request)
                .then(response => {
                    if (response && response.ok) {
                        const copy = response.clone();
                        caches.open(CACHE).then(cache => cache.put(request, copy));
                    }
                    return response;
                })
                .catch(() => cached);
            return cached || network;
        })
    );
});
