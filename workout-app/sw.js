// 앱 파일을 바꾸면 VERSION도 바꿔야 새 버전이 배포된다. npm test가 새 값을 알려준다.
const VERSION = 'ec806c2bd5';
const PREFIX = 'workout-app-';
const CACHE = PREFIX + VERSION;
const FILES = [
  './', 'styles.css', 'manifest.webmanifest', 'icons/icon-180.png', 'icons/icon-512.png',
  'js/app.js', 'js/dates.js', 'js/device.js', 'js/dom.js', 'js/progression.js', 'js/state.js', 'js/storage.js', 'js/timer.js',
  'js/views/calendar.js', 'js/views/home.js', 'js/views/settings.js', 'js/views/workout.js',
];

self.addEventListener('install', (event) => {
  const requests = FILES.map((file) => new Request(file, { cache: 'reload' }));
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(requests)));
});

// 열려 있는 앱이 옛 파일과 새 파일을 섞어 읽지 않도록, 사용자가 업데이트를 누르거나 앱을 닫았을 때만 새 버전으로 바꾼다.
self.addEventListener('message', (event) => {
  if (event.data === 'update') self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const old = (await caches.keys()).filter((key) => key.startsWith(PREFIX) && key !== CACHE);
    await Promise.all(old.map((key) => caches.delete(key)));
    await self.clients.claim();
  })());
});

// 신호가 약한 곳에서도 바로 열리도록 보관한 파일을 먼저 사용한다.
async function respond(request) {
  const cache = await caches.open(CACHE);
  const cached = await cache.match(request.mode === 'navigate' ? './' : request, { ignoreSearch: true });
  return cached ?? fetch(request);
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;
  event.respondWith(respond(request));
});
