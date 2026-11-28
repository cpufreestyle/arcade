// 糖果消消乐 Service Worker
// 策略与「合成星核」保持一致：HTML 走网络优先（保证迭代后立刻生效），
// 静态资源走 stale-while-revalidate（先给缓存、后台回源更新，下次访问即最新）。
// 相比原先的「缓存优先 + 硬编码 CACHE_NAME 版本」，改了 game.js / style.css
// 重新部署后不再需要手动递增版本号、也不再需要玩家清缓存才能看到新版。
const CACHE = 'candy-match-v12';

const ASSETS = [
  './',
  './index.html',
  './privacy.html',
  './style.css',
  './game.js',
  './manifest.json',
  './icon-192.png',
  './icon-512.png'
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE).then((c) =>
      // 逐个添加：个别资源缺失不会让整次安装失败（原先的 addAll 是原子失败）
      Promise.all(ASSETS.map((u) => c.add(u).catch(() => {})))
    ).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  // 跨域（统计、广告等）保持实时联网，不纳入缓存
  if (url.origin !== self.location.origin) return;

  const isHTML = req.mode === 'navigate' ||
                 url.pathname.endsWith('.html') ||
                 url.pathname.endsWith('/');

  if (isHTML) {
    // 网络优先：拿到就用最新并回写缓存；离线时回退到缓存页
    e.respondWith(
      fetch(req).then((res) => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put('./index.html', copy));
        }
        return res;
      }).catch(() => caches.match('./index.html'))
    );
    return;
  }

  // 静态资源：stale-while-revalidate
  e.respondWith(
    caches.match(req).then((hit) => {
      const network = fetch(req).then((res) => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy));
        }
        return res;
      }).catch(() => hit);
      return hit || network;
    })
  );
});
