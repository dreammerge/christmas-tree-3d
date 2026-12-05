/* Service Worker — offline app shell for the 3D Christmas tree.
   Version bump in CACHE_NAME invalidates old caches on deploy. */
const CACHE_NAME = 'xmas-tree-v10';

const APP_SHELL = [
  './',
  './index.html',
  './manifest.webmanifest',
  './styles/main.css',
  './vendor/three.min.js',
  './vendor/workbuddy-cloud.js',
  './src/main.js',
  './src/cloud.js',
  './src/cloud-panel.js',
  './src/config.js',
  './src/state.js',
  './src/scene.js',
  './src/polaroids.js',
  './src/polaroid-art.js',
  './src/gallery-store.js',
  './src/gallery-editor.js',
  './src/audio.js',
  './src/gestures.js',
  './src/save-image.js',
  './src/demo.js',
  './src/stardust.js',
  './assets/bg/christmas_village.jpg',
  './assets/bg/nordic_aurora.jpg',
  './assets/brand/simplemkt-wordmark-reverse.png',
  './assets/icons/icon-192.png',
  './assets/icons/icon-512.png',
  './assets/photos/photo_01.jpg',
  './assets/photos/photo_02.jpg',
  './assets/photos/photo_03.jpg',
  './assets/photos/photo_04.jpg',
  './assets/photos/photo_05.jpg',
  './assets/photos/photo_06.jpg',
  './assets/photos/photo_07.jpg',
  './assets/photos/photo_08.jpg',
  './assets/photos/photo_09.jpg',
  './assets/photos/photo_10.jpg',
  './assets/photos/photo_11.jpg',
  './assets/photos/photo_12.jpg',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(APP_SHELL))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  // Never intercept cross-origin resources (e.g. MediaPipe CDN).
  if (url.origin !== self.location.origin) return;

  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) return cached;
      return fetch(request)
        .then((response) => {
          if (response && response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(() => {
          if (request.mode === 'navigate') return caches.match('./index.html');
          return Response.error();
        });
    })
  );
});
