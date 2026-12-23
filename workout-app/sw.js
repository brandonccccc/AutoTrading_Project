const CACHE = 'workout-app';
const TIMEOUT = 3000;
const FILES = [
  './', 'styles.css', 'manifest.webmanifest', 'icons/icon-180.png', 'icons/icon-512.png',
  'js/app.js', 'js/dates.js', 'js/device.js', 'js/dom.js', 'js/progression.js', 'js/state.js', 'js/storage.js', 'js/timer.js',
  'js/views/calendar.js', 'js/views/home.js', 'js/views/settings.js', 'js/views/workout.js',
];

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(FILES)));
});
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

async function fromNetwork(request) {
  const response = await fetch(request, { cache: 'no-cache' });
  if (response.ok) await (await caches.open(CACHE)).put(request, response.clone());
  return response;
}

// 최신 버전을 먼저 받고, 연결이 없거나 느리면 보관한 파일을 사용한다.
async function respond(request) {
  const network = fromNetwork(request);
  network.catch(() => {});
  const cached = await (await caches.open(CACHE)).match(request);
  if (!cached) return network;
  const timeout = new Promise((resolve) => setTimeout(resolve, TIMEOUT, cached));
  return Promise.race([network.catch(() => cached), timeout]);
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;
  event.respondWith(respond(request));
});
