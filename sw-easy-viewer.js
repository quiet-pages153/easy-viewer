// 쉬운뷰어 서비스워커. 버전은 build.py가 넣는다.
const APP = 'easy-viewer', CACHE = APP + '-5';
const FILES = ['./', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png', './icon-maskable-512.png', './apple-touch-icon.png'];

self.addEventListener('install', e => e.waitUntil((async () => {
  // 이 파일이 자기 폴더가 아닌 곳을 맡게 되면 설치하지 않는다.
  if (new URL('./', self.location.href).href !== self.registration.scope) throw new Error('scope가 다릅니다');
  // 다른 앱의 index.html이 잘못 올라와 있으면 설치하지 않는다(예전 판이 그대로 남는다).
  const page = await fetch(new Request('./index.html', { cache: 'reload' }));
  if (!page.ok) throw new Error('index.html을 받지 못했습니다');
  const head = (await page.clone().text()).slice(0, 600);
  if (head.indexOf('name="app-id" content="' + APP + '"') < 0) throw new Error('다른 앱의 파일입니다');
  const c = await caches.open(CACHE);
  // 깃허브가 10분 동안 예전 파일을 돌려주지 않도록 HTTP 캐시를 건너뛴다.
  await c.addAll(FILES.filter(f => f !== './index.html').map(f => new Request(f, { cache: 'reload' })));
  await c.put('./index.html', page);
  await self.skipWaiting();
})()));

self.addEventListener('activate', e => e.waitUntil(caches.keys()
  // 같은 계정의 다른 앱 캐시는 건드리지 않는다.
  .then(ks => Promise.all(ks.filter(k => k.indexOf(APP + '-') === 0 && k !== CACHE).map(k => caches.delete(k))))
  .then(() => self.clients.claim())));

self.addEventListener('fetch', e => {
  const req = e.request; if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin || url.href.indexOf(self.registration.scope) !== 0) return;
  if (url.pathname.endsWith('/version.json')) return;
  if (/\.(png|webmanifest)$/.test(url.pathname)) {
    e.respondWith(fetch(req, { cache: 'no-cache' }).then(res => {
      if (res.ok) { const c = res.clone(); caches.open(CACHE).then(x => x.put(req, c)); return res; }
      return caches.match(req, { ignoreSearch: true }).then(hit => hit || res);
    }).catch(() => caches.match(req, { ignoreSearch: true })));
    return;
  }
  const nav = req.mode === 'navigate';
  e.respondWith(caches.open(CACHE).then(c => c.match(nav ? './index.html' : req, { ignoreSearch: nav })).then(hit => hit || fetch(req).then(res => {
    if (res.ok && res.type === 'basic' && !nav) { const c = res.clone(); caches.open(CACHE).then(x => x.put(req, c)); }
    return res;
  }).catch(() => nav ? caches.match('./index.html') : undefined)));
});
