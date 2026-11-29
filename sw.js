/* 工位抽屉 · 壳层 Service Worker
 *
 * 定位：**只缓存合集自己的壳**（HTML / 图标 / OG 图 / manifest），
 * 不碰 /games/ 下的资源——三款游戏各自有独立作用域的 SW（/games/<id>/），
 * 由更精确的作用域优先接管，双层缓存会打架、也会让游戏更新推不下去。
 *
 * 策略：
 *   · 导航请求（合集首页）：network-first → 回落缓存 → 回落离线页
 *     （保证线上更新能及时生效，断网时仍能打开）
 *   · 静态资源：stale-while-revalidate（秒开，同时后台更新）
 *
 * 版本号变更即触发旧缓存清理；改动本文件请同步 bump CACHE。
 */
const CACHE = 'arcade-shell-v2';

/* 没有自己 Service Worker 的游戏：由壳层 SW 代管（否则断网时打不开）。
 * 合成星核 / 糖果消消乐各自有独立作用域的 SW（/games/<id>/），一律放行、不缓存，
 * 避免双层缓存互相覆盖、也免得游戏更新推不下去。 */
const NO_SW_GAMES = ['/games/2048/'];

const SHELL = [
  './',
  './index.html',
  './manifest.webmanifest',
  './assets/icon-192.png',
  './assets/icon-512.png',
  './assets/icon-180.png',
  './assets/og.png'
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE)
      // 单个资源 404 不应让整次安装失败
      .then(c => Promise.allSettled(SHELL.map(u => c.add(u))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;   // 第三方资源不代理
  // /games/ 下：只有「没有自己 SW 的那款」由壳层代管，其余交给游戏自己的 SW
  if (url.pathname.startsWith('/games/')) {
    const managed = NO_SW_GAMES.some(p => url.pathname.startsWith(p));
    if (!managed) return;
  }

  // 页面导航：优先网络，断网回落缓存
  if (req.mode === 'navigate') {
    const isManagedGame = NO_SW_GAMES.some(p => url.pathname.startsWith(p));
    e.respondWith(
      fetch(req)
        .then(res => {
          const copy = res.clone();
          caches.open(CACHE).then(c => c.put(req, copy));
          return res;
        })
        .catch(() => caches.match(req).then(r => r || (isManagedGame ? Response.error() : caches.match('./index.html'))))
    );
    return;
  }

  // 静态资源：先给缓存，后台顺手更新
  e.respondWith(
    caches.match(req).then(cached => {
      const net = fetch(req).then(res => {
        if (res && res.status === 200 && res.type === 'basic') {
          const copy = res.clone();
          caches.open(CACHE).then(c => c.put(req, copy));
        }
        return res;
      }).catch(() => cached);
      return cached || net;
    })
  );
});
