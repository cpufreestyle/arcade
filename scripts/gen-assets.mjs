#!/usr/bin/env node
// 由 assets/icon.svg 生成站点图标与社交分享卡片（OG image）。
// 刻意不手放二进制文件：所有位图都能从这份 SVG 重新生成，改了图标一条命令同步。
//
// 用法：
//   node scripts/gen-assets.mjs [baseUrl]
//   baseUrl 需指向 arcade 根目录的静态服务，默认 http://127.0.0.1:8797
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const DEBUG = process.env.CDP_URL || 'http://127.0.0.1:9222';

/* ---------- 分享卡片模板（1200x630，深色配色与游戏内一致） ---------- */
const ogHtml = (iconDataUri) => `<!DOCTYPE html><meta charset="utf-8"><style>
*{margin:0;box-sizing:border-box}
body{width:1200px;height:630px;overflow:hidden;font-family:-apple-system,"PingFang SC","Microsoft YaHei",sans-serif;
  background:radial-gradient(900px 620px at 22% -18%,#1d2334 0%,#0e1016 62%);color:#e7ecf7;
  display:flex;align-items:center;gap:56px;padding:0 76px}
img.logo{width:224px;height:224px;border-radius:50px;box-shadow:0 24px 70px rgba(0,0,0,.55)}
.t{font-size:82px;font-weight:800;letter-spacing:3px;line-height:1.1}
.s{font-size:31px;color:#8b95ad;margin-top:16px}
.chips{display:flex;gap:14px;margin-top:30px;flex-wrap:wrap}
.chip{font-size:24px;padding:12px 22px;border-radius:14px;background:#171b26;border:1px solid #2b3348;color:#c3ccdf}
.u{font-size:25px;color:#5b8cff;margin-top:32px;letter-spacing:.5px}
</style>
<img class="logo" src="${iconDataUri}" alt="">
<div>
  <div class="t">工位抽屉</div>
  <div class="s">摸鱼小游戏合集 · 拉开抽屉，摸鱼十分钟</div>
  <div class="chips"><span class="chip">2048 深色版</span><span class="chip">合成星核</span><span class="chip">糖果消消乐</span></div>
  <div class="u">cpufreestyle.github.io/arcade</div>
</div>`;

const targets = await (await fetch(`${DEBUG}/json/list`)).json();
const free = targets.find(t => t.type === 'page');
if (!free) { console.error('调试 Chrome 里没有可用页面'); process.exit(1); }

const ws = new WebSocket(free.webSocketDebuggerUrl);
let seq = 0; const pend = new Map();
ws.onmessage = e => {
  const m = JSON.parse(e.data);
  if (m.id && pend.has(m.id)) { const p = pend.get(m.id); pend.delete(m.id); m.error ? p.rej(new Error(JSON.stringify(m.error))) : p.res(m.result); }
};
await new Promise(r => ws.onopen = r);
const send = (method, params = {}) => new Promise((res, rej) => { const i = ++seq; pend.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method, params })); });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const ev = async x => { const r = await send('Runtime.evaluate', { expression: x, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result?.value; };

await send('Page.enable'); await send('Runtime.enable');

/* 用一个空白页作为画布宿主（about:blank 允许 data: 图片，且不污染 canvas） */
await send('Page.navigate', { url: 'about:blank' });
await sleep(900);

const svg = fs.readFileSync(path.join(ROOT, 'assets', 'icon.svg'));
const svgUri = 'data:image/svg+xml;base64,' + svg.toString('base64');

/* ---------- 栅格化图标 ---------- */
const raster = async (size) => await ev(`(async () => {
  const img = new Image();
  await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = ${JSON.stringify(svgUri)}; });
  const c = document.createElement('canvas'); c.width = ${size}; c.height = ${size};
  const g = c.getContext('2d'); g.drawImage(img, 0, 0, ${size}, ${size});
  return c.toDataURL('image/png').split(',')[1];
})()`);

fs.mkdirSync(path.join(ROOT, 'assets'), { recursive: true });
for (const size of [180, 192, 512]) {
  const b = Buffer.from(await raster(size), 'base64');
  const name = size === 180 ? 'apple-touch-icon.png' : `icon-${size}.png`;
  fs.writeFileSync(path.join(ROOT, 'assets', name), b);
  console.log(`✓ assets/${name}  ${b.length} B`);
}
const iconSmall = 'data:image/png;base64,' + await raster(256);

/* ---------- 渲染 1200x630 分享卡 ---------- */
await send('Emulation.setDeviceMetricsOverride', { width: 1200, height: 630, deviceScaleFactor: 1, mobile: false });
await send('Page.navigate', { url: 'data:text/html;charset=utf-8,' + encodeURIComponent(ogHtml(iconSmall)) });
await sleep(2200);
const shot = await send('Page.captureScreenshot', { format: 'png' });
const ogBuf = Buffer.from(shot.data, 'base64');
fs.writeFileSync(path.join(ROOT, 'assets', 'og.png'), ogBuf);
console.log(`✓ assets/og.png  ${ogBuf.length} B  (1200x630)`);

await send('Emulation.clearDeviceMetricsOverride');
ws.close();
console.log('\n完成。og.png 需通过 https 公网 URL 引用才能被社交平台抓到。');
