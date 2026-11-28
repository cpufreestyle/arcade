#!/usr/bin/env node
// 校验一组商店截图两两是否足够不同，防止被 TapTap 判「游戏截图存在重复图片」。
// （match3 上次提审就是被智能预审提示了这一项。）
//
// 做法：把图片在**同源**页面里画到 canvas 上取特征——跨域 drawImage 会污染 canvas
// 导致 getImageData 抛错，所以必须先把调试页面导航到素材所在的那个 http 源。
//
// 特征用两路，缺一不可：
//   · 结构差 (mad)：64x64 缩略的平均绝对差 —— 抓布局/界面类型不同
//   · 配色差 (col)：4x4x4 RGB 直方图的 L1 距离，且**剔除近黑背景像素** ——
//     深色美术的截图整页偏黑，光看结构差会误判（本次实测：两张不同模式的
//     对局图 mad 只有 1.1，靠配色差才能分开）
//
// 用法：
//   node scripts/taptap/verify-shots.mjs <serveBaseUrl> <urlPath>
//   例： node scripts/taptap/verify-shots.mjs http://127.0.0.1:8794 taptap-materials/starcore
import path from 'node:path';

const SERVE = process.argv[2] || 'http://127.0.0.1:8794';
const SUB = process.argv[3] || 'taptap-materials/starcore';
const DEBUG = process.env.CDP_URL || 'http://127.0.0.1:9222';

const targets = await (await fetch(`${DEBUG}/json/list`)).json();
const page = targets.find(t => t.type === 'page') || targets[0];
const ws = new WebSocket(page.webSocketDebuggerUrl);
let seq = 0; const pend = new Map();
ws.onmessage = e => {
  const m = JSON.parse(e.data);
  if (m.id && pend.has(m.id)) { const p = pend.get(m.id); pend.delete(m.id); m.error ? p.rej(new Error(JSON.stringify(m.error))) : p.res(m.result); }
};
await new Promise(r => ws.onopen = r);
const send = (method, params = {}) => new Promise((res, rej) => { const i = ++seq; pend.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method, params })); });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const ev = async x => { const r = await send('Runtime.evaluate', { expression: x, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.text); return r.result?.value; };

await send('Page.enable'); await send('Runtime.enable');
// 先落到素材所在的同源目录下（列页即可），保证后面 drawImage 不跨域
await send('Page.navigate', { url: `${SERVE}/${SUB}/` });
await sleep(1500);

const files = await ev(`(async () => {
  const r = await fetch(${JSON.stringify(SERVE + '/' + SUB + '/')});
  const t = await r.text();
  return [...t.matchAll(/href="([^"]+\\.png)"/g)].map(m => m[1]).sort();
})()`);
if (!files?.length) { console.error('没找到 png，检查 serve 路径'); process.exit(1); }

const feats = [];
for (const f of files) {
  const d = await ev(`(async () => {
    const img = new Image();
    await new Promise((res, rej) => { img.onload = res; img.onerror = () => rej(0); img.src = ${JSON.stringify(f)}; });
    const c = document.createElement('canvas'); c.width = 64; c.height = 64;
    const g = c.getContext('2d'); g.drawImage(img, 0, 0, 64, 64);
    const th = Array.from(g.getImageData(0, 0, 64, 64).data);
    const hist = new Array(64).fill(0); let tot = 0;
    for (let i = 0; i < th.length; i += 4) {
      const r = th[i], gg = th[i + 1], b = th[i + 2];
      if (Math.max(r, gg, b) < 40) continue;          // 丢弃近黑背景
      hist[((r >> 6) << 2) | ((gg >> 6) << 1) | (b >> 6)]++; tot++;
    }
    if (tot) for (let i = 0; i < 64; i++) hist[i] /= tot;
    return { th, hist, w: img.naturalWidth, h: img.naturalHeight };
  })()`);
  feats.push({ name: f, ...d });
}

const mad = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += Math.abs(a[i] - b[i]); return +(s / (a.length / 4)).toFixed(1); };
const col = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += Math.abs(a[i] - b[i]); return +(s * 50).toFixed(1); };

const dims = [...new Set(feats.map(f => f.w + 'x' + f.h))];
console.log(`共 ${feats.length} 张，尺寸：${dims.join(' / ')}`);
if (dims.length > 1) console.log('⚠ 尺寸不统一，TapTap 同组素材建议同尺寸');

const pairs = [];
for (let i = 0; i < feats.length; i++) for (let j = i + 1; j < feats.length; j++)
  pairs.push({ a: feats[i].name, b: feats[j].name, mad: mad(feats[i].th, feats[j].th), col: col(feats[i].hist, feats[j].hist) });
pairs.sort((x, y) => (x.mad + x.col) - (y.mad + y.col));

console.log('\n最接近的 5 对：');
for (const p of pairs.slice(0, 5))
  console.log(`  mad ${String(p.mad).padStart(5)} | col ${String(p.col).padStart(5)}  ${p.a} ↔ ${p.b}`);

// 判据：结构差与配色差**同时**很低才算重复（任一有明显差异，审核员就看得出的不同）
const dup = pairs.filter(p => p.mad < 6 && p.col < 8);
if (dup.length) {
  console.log(`\n✗ ${dup.length} 对过于相似，需换盘面/界面重拍：`);
  for (const d of dup) console.log(`   · ${d.a} ↔ ${d.b} (mad ${d.mad}, col ${d.col})`);
  process.exitCode = 1;
} else {
  console.log('\n✓ 无相似对，可作为一组多样化实机截图提交');
}
ws.close();
