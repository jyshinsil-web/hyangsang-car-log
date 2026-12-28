/* 차량 운행일지 서비스 워커 — 네트워크 우선(network-first)
 *
 *  · 온라인일 때는 항상 인터넷에서 최신 파일을 받아 쓰고(업데이트가 바로 반영됨),
 *    받은 사본을 캐시에 덮어 둡니다.
 *  · 지하 주차장처럼 인터넷이 끊겼을 때만 캐시의 마지막 사본으로 앱 껍데기를 엽니다.
 *  · 구글 시트(Apps Script) 같은 다른 주소(origin) 요청은 건드리지 않습니다.
 *  · 상대 경로만 사용하므로 GitHub Pages 하위 경로(/vehicle-log/)에서도 그대로 동작합니다.
 */
const CACHE = 'vehicle-log-v4';
const SHELL = ['./', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png', './apple-touch-icon.png', './start-notice.mp3'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) =>
      Promise.all(SHELL.map((u) => cache.add(new Request(u, { cache: 'reload' })).catch(() => {})))
    ).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  let url;
  try { url = new URL(req.url); } catch (e) { return; }
  if (url.origin !== self.location.origin) return; // Apps Script 등 외부 요청은 그대로 지나가게 둔다

  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res && res.ok && res.type === 'basic') {
          const copy = res.clone();
          caches.open(CACHE).then((cache) => cache.put(req, copy)).catch(() => {});
        }
        return res;
      })
      .catch(() =>
        caches.match(req, { ignoreSearch: req.mode === 'navigate' }).then((hit) => {
          if (hit) return hit;
          if (req.mode === 'navigate') return caches.match('./index.html');
          return Response.error();
        })
      )
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const data = event.notification.data || {};
  const target = data.carId ? ('./?car=' + encodeURIComponent(data.carId)) : './';
  const targetUrl = new URL(target, self.registration.scope).href;
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      for (const client of list) {
        if (client.url.startsWith(self.registration.scope) && 'focus' in client) {
          return client.navigate(targetUrl).catch(() => client).then((c) => c && c.focus ? c.focus() : undefined);
        }
      }
      if (self.clients.openWindow) return self.clients.openWindow(targetUrl);
    })
  );
});
