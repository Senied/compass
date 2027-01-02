const CACHE_NAME = 'compass-cache-v5.1.0';
const CORE_ASSETS = [
'./',
'./index.html',
'./styles.css?v=5',
'./i18n.js?v=5',
'./app.js?v=5',
'./privacy.html',
'./manifest.webmanifest',
'./icons/icon-64.png',
'./icons/icon-180.png',
'./icons/icon-192.png',
'./icons/icon-512.png'
];
self.addEventListener('install', (event) => {
event.waitUntil(
caches.open(CACHE_NAME).then((cache) => cache.addAll(CORE_ASSETS)).then(() => self.skipWaiting())
);
});
self.addEventListener('activate', (event) => {
event.waitUntil(
caches.keys()
.then((keys) => Promise.all(keys.filter((k) => k.startsWith('compass-cache-') && k !== CACHE_NAME).map((k) => caches.delete(k))))
.then(() => self.clients.claim())
);
});
self.addEventListener('fetch', (event) => {
if (event.request.method !== 'GET') return;
const url = new URL(event.request.url);
if (url.origin !== self.location.origin) return;
const isNetworkFirst =
event.request.mode === 'navigate' ||
url.pathname.endsWith('/') ||
url.pathname.endsWith('.html') ||
url.pathname.endsWith('/manifest.webmanifest');
if (isNetworkFirst) {
event.respondWith(
fetch(event.request)
.then((res) => {
if (res.ok && !res.redirected) {
const copy = res.clone();
caches.open(CACHE_NAME).then((c) => c.put(event.request, copy));
}
return res;
})
.catch(() =>
caches.match(event.request, { ignoreSearch: true }).then((hit) => hit || caches.match('./') || caches.match('./index.html'))
)
);
return;
}
event.respondWith(
caches.match(event.request).then((exact) => {
if (exact) return exact;
return caches.match(event.request, { ignoreSearch: true }).then((cached) => {
const network = fetch(event.request)
.then((res) => {
if (res.ok) {
const copy = res.clone();
caches.open(CACHE_NAME).then((c) => c.put(event.request, copy));
}
return res;
})
.catch(() => cached);
return cached || network;
});
})
);
});
