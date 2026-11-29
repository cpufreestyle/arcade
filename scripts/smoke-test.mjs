#!/usr/bin/env node
// 工位抽屉 · 冒烟测试
// 起一个临时静态服务，检查「合集壳 + 三款游戏 + 商店素材」是否都在、
// 关键路径是否可访问、页面里声明的资源是否真的存在。
//
// 用法：node scripts/smoke-test.mjs [baseUrl]
//   默认自起本地服务（无需外部依赖），也可传外部地址测线上。
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/* 关键文件清单：缺任何一个都算冒烟失败 */
const REQUIRED = [
  'index.html', 'sw.js', 'manifest.webmanifest', '404.html',
  'assets/icon-192.png', 'assets/icon-512.png', 'assets/og.png',
  'games/2048/index.html',
  'games/starcore/index.html', 'games/starcore/js/game.js', 'games/starcore/js/shop.js',
  'games/match3/index.html', 'games/match3/game.js'
];

/* 页面里承诺要有的东西（防止改了 index.html 却忘了同步资源） */
const PAGE_CHECKS = [
  ['index.html', /rel="manifest"/, '缺少 manifest 引用'],
  ['index.html', /og:image/, '缺少 og:image 分享图'],
  ['index.html', /serviceWorker\.register\("sw\.js"\)/, '未注册壳层 Service Worker'],
  ['sw.js', /arcade-shell-v\d+/, 'SW 缺少版本化缓存名']
];

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.mp4': 'video/mp4', '.zip': 'application/zip' };

let fails = 0;
const ok = (m) => console.log('  ✓ ' + m);
const bad = (m) => { fails++; console.log('  ✗ ' + m); };

function startServer() {
  return new Promise(res => {
    const srv = http.createServer((req, rep) => {
      let p = decodeURIComponent(req.url.split('?')[0]);
      if (p.endsWith('/')) p += 'index.html';
      const f = path.join(ROOT, p);
      if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) {
        rep.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' });
        rep.end('<!doctype html><title>404</title>');
        return;
      }
      rep.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' });
      rep.end(fs.readFileSync(f));
    });
    srv.listen(0, '127.0.0.1', () => res({ srv, base: `http://127.0.0.1:${srv.address().port}` }));
  });
}

const external = process.argv[2];
const { srv, base } = external ? { srv: null, base: external.replace(/\/$/, '') } : await startServer();
console.log(`冒烟测试目标：${base}`);

console.log('\n[1] 关键文件存在性');
for (const rel of REQUIRED) {
  if (external) {
    try {
      const r = await fetch(`${base}/${rel}`, { method: 'GET' });
      r.ok ? ok(`${rel} → ${r.status}`) : bad(`${rel} → ${r.status}`);
    } catch (e) { bad(`${rel} → ${e.message}`); }
  } else {
    fs.existsSync(path.join(ROOT, rel)) ? ok(rel) : bad(`缺少 ${rel}`);
  }
}

console.log('\n[2] 页面声明与资源一致性');
for (const [rel, re, msg] of PAGE_CHECKS) {
  if (external) {
    try {
      const t = await (await fetch(`${base}/${rel}`)).text();
      re.test(t) ? ok(`${rel} ${msg} 未触发`) : bad(`${rel} ${msg}`);
    } catch (e) { bad(`${rel} → ${e.message}`); }
  } else {
    const t = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    re.test(t) ? ok(`${rel} 检查通过`) : bad(`${rel} ${msg}`);
  }
}

console.log('\n[3] 关键路径可访问');
for (const p of ['/', '/index.html', '/games/2048/index.html', '/games/starcore/index.html', '/games/match3/index.html']) {
  try {
    const r = await fetch(`${base}${p}`);
    const ct = r.headers.get('content-type') || '';
    r.ok && ct.includes('text/html') ? ok(`${p} → ${r.status} ${ct.split(';')[0]}`) : bad(`${p} → ${r.status} ${ct}`);
  } catch (e) { bad(`${p} → ${e.message}`); }
}

console.log('\n[4] 引用完整性：index.html 里的本地路径都要存在');
const html = external ? await (await fetch(`${base}/index.html`)).text() : fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const refs = [...html.matchAll(/(?:src|href)="([^"#:]+)"/g)].map(m => m[1]).filter(u => !u.startsWith('http'));
let missing = 0;
for (const u of new Set(refs)) {
  const rel = u.replace(/^\.?\//, '');
  const exists = external
    ? (await fetch(`${base}/${rel}`, { method: 'GET' })).ok
    : fs.existsSync(path.join(ROOT, rel));
  if (!exists) { bad(`引用了不存在的 ${u}`); missing++; }
}
if (!missing) ok(`${new Set(refs).size} 个本地引用全部存在`);

if (srv) srv.close();
console.log(fails ? `\n冒烟测试失败：${fails} 项` : '\n冒烟测试全部通过');
process.exit(fails ? 1 : 0);
