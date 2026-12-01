#!/usr/bin/env node
// 生成《合成星核》TapTap 商店图（16:9 宣传图 v2 + 竖版封面）。
// 背景：V-20260906 素材审核反馈要求「宣传图（16:9）除游戏标题外不得有任何文字」，
// 且更早一轮指出标题用了默认字体、排版简单 —— 因此这里做艺术化标题，
// 且画面文字只有：游戏名「合成星核」+ 玩法方块上的等级数字（游戏元素，非宣传文案）。
// 刻意零外部依赖：全部 HTML/CSS/Canvas 程序化绘制，种子随机可复现。
//
// 用法：node scripts/taptap/gen-covers.mjs [outDir]
//   需要本机 9222 调试 Chrome（与 gen-assets.mjs 相同的前提）
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

// argv[2] 视为输出目录本身；缺省 = 仓库根下 materials/starcore
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const OUT = process.argv[2] ? path.resolve(process.argv[2]) : path.join(ROOT, 'materials', 'starcore');
const DEBUG = process.env.CDP_URL || 'http://127.0.0.1:9222';

// 与 games/starcore/js/game.js 的 COLORS 保持一致（1~8 级）
const LV = {
  1: '#5b8def', 2: '#4fd1c5', 3: '#68d391', 4: '#f6e05e',
  5: '#f6ad55', 6: '#fc8181', 7: '#b794f4', 8: '#f687b3',
};

// 确定性伪随机，保证同输入同输出
function mulberry(seed) {
  return function () {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function stars(w, h, n, seed) {
  const r = mulberry(seed);
  let s = '';
  for (let i = 0; i < n; i++) {
    const x = (r() * w).toFixed(1), y = (r() * h).toFixed(1);
    const rad = (r() * 1.7 + 0.4).toFixed(2), op = (r() * 0.55 + 0.15).toFixed(2);
    s += `<circle cx="${x}" cy="${y}" r="${rad}" fill="white" opacity="${op}"/>`;
  }
  return `<svg width="${w}" height="${h}" style="position:absolute;left:0;top:0">${s}</svg>`;
}

// 艺术化标题：渐变填充 + 深色描边 + 外发光 + 斜切，避免「默认字体临时排版」观感
const titleCss = `
.title{position:absolute;font-family:"PingFang SC","Hiragino Sans GB","Microsoft YaHei",sans-serif;
  font-weight:900;font-style:italic;letter-spacing:.06em;
  background:linear-gradient(115deg,#ffe9a8 0%,#f6ad55 30%,#fc8181 55%,#b794f4 100%);
  -webkit-background-clip:text;background-clip:text;color:transparent;
  -webkit-text-stroke:6px rgba(10,12,20,.85);paint-order:stroke fill;
  filter:drop-shadow(0 0 34px rgba(246,173,85,.45)) drop-shadow(0 10px 24px rgba(0,0,0,.6));
  transform:skewY(-2deg);white-space:nowrap}
.title-under{position:absolute;height:10px;border-radius:8px;
  background:linear-gradient(90deg,transparent,#f6ad55 25%,#4fd1c5 70%,transparent);
  filter:blur(2px);opacity:.85}`;
// 星核方块：等级圆球（带高光与描环），数字是玩法元素
function orb(lv, size, x, y) {
  const c = LV[lv], n = Math.pow(2, lv - 1);
  return `<div style="position:absolute;left:${x}px;top:${y}px;width:${size}px;height:${size}px;border-radius:50%;
    background:radial-gradient(circle at 32% 28%, ${c}f2, ${c} 62%, ${c}88 100%);
    border:3px solid ${c};box-shadow:0 0 ${size / 5}px ${c}66, inset 0 -${size / 10}px ${size / 6}px rgba(0,0,0,.35);
    display:flex;align-items:center;justify-content:center">
    <span style="font-family:-apple-system,sans-serif;font-weight:800;color:#0d1117;font-size:${size * 0.42}px">${n}</span></div>`;
}

const body = (w, h, inner, seed) => `<!DOCTYPE html><meta charset="utf-8"><style>
*{margin:0;box-sizing:border-box}
html,body{width:${w}px;height:${h}px;overflow:hidden}
body{position:relative;background:radial-gradient(${w * 0.7}px ${h * 0.9}px at 78% 18%,#1c2740 0%,#0b0e17 58%,#070910 100%);${titleCss}}
</style><body>${stars(w, h, Math.round(w * h / 9000), seed)}${inner}</body>`;

// ---- 16:9 宣传图 1920×1080 ----
const promo169 = (() => {
  // 视觉复核反馈 v1：球体溢边被裁、排版杂乱 → 全部元素收进 ≥60px 安全边距，
  // 合并轨迹走整齐的左下→右上对角线（4→5→6→7 递增），轨道环完整在画布内。
  // 复核 v2：峰值球整体下移避免贴顶、发光被裁；左侧补两颗球呼应，消除大片空白
  const orbs =
    orb(2, 90, 830, 810) +     // 对角线起点
    orb(4, 140, 1050, 700) +
    orb(5, 170, 1270, 530) +
    orb(6, 210, 1490, 350) +
    orb(7, 240, 1540, 130) +   // 峰值：顶 130 下移后仍留 130px 空间
    orb(3, 115, 300, 800) +    // 左下呼应球（标题下方填充）
    orb(1, 100, 1240, 870) +   // 底部中线小球
    orb(8, 120, 300, 210);     // 左上点缀（加大左边距）
  return body(1920, 1080, `
    <div style="position:absolute;left:1150px;top:230px;width:660px;height:660px;border-radius:50%;border:2px solid rgba(183,148,244,.22)"></div>
    <div style="position:absolute;left:1250px;top:330px;width:460px;height:460px;border-radius:50%;border:2px solid rgba(79,209,197,.16)"></div>
    ${orbs}
    <div class="title" style="left:250px;top:410px;font-size:180px">合成星核</div>
    <div class="title-under" style="left:262px;top:635px;width:530px"></div>
  `, 20261129);
})();

// ---- 竖版游戏封面 1080×1620（≥600×900 要求）----
const coverV = body(1080, 1620, `
  <div style="position:absolute;left:90px;top:520px;width:900px;height:900px;border-radius:50%;border:2px solid rgba(183,148,244,.22)"></div>
  <div style="position:absolute;left:200px;top:640px;width:680px;height:680px;border-radius:50%;border:2px solid rgba(79,209,197,.16)"></div>
  ${orb(8, 300, 390, 830)}
  ${orb(6, 170, 140, 1180)} ${orb(5, 140, 780, 1210)} ${orb(4, 110, 300, 640)} ${orb(7, 130, 800, 640)} ${orb(2, 90, 150, 850)}
  <div class="title" style="left:50%;top:250px;font-size:150px;transform:translateX(-50%) skewY(-2deg)">合成星核</div>
  <div class="title-under" style="left:50%;top:455px;width:430px;transform:translateX(-50%)"></div>
`, 20261130);

// ---- 1:1 宣传图 1440×1440：与 16:9 同款艺术化标题（审核要求「标题需美术设计」） ----
const promo11 = body(1440, 1440, `
  <div style="position:absolute;left:820px;top:520px;width:700px;height:700px;border-radius:50%;border:2px solid rgba(183,148,244,.20)"></div>
  <div style="position:absolute;left:900px;top:600px;width:540px;height:540px;border-radius:50%;border:2px solid rgba(79,209,197,.14)"></div>
  ${orb(7, 250, 950, 700)} ${orb(6, 190, 1080, 980)} ${orb(5, 150, 800, 1040)} ${orb(4, 120, 1020, 1150)} ${orb(3, 100, 760, 860)} ${orb(2, 90, 1180, 1150)}
  <div class="title" style="left:150px;top:300px;font-size:170px">合成星核</div>
  <div class="title-under" style="left:162px;top:520px;width:500px"></div>
`, 20261132);

// ---- 横版游戏封面 1840×860（≥460×215，比例约2.14）：规则要求封面必须含完整游戏标题 ----
const coverH = body(1840, 860, `
  <div style="position:absolute;left:1150px;top:110px;width:600px;height:600px;border-radius:50%;border:2px solid rgba(183,148,244,.22)"></div>
  ${orb(7, 220, 1330, 150)} ${orb(6, 170, 1180, 420)} ${orb(5, 130, 1560, 470)} ${orb(3, 110, 1080, 190)} ${orb(1, 90, 1620, 180)}
  <div class="title" style="left:180px;top:300px;font-size:170px">合成星核</div>
  <div class="title-under" style="left:192px;top:512px;width:500px"></div>
`, 20261131);

/* ================= 糖果消消乐 16:9 宣传图 =================
 * 平台规则：宣传图除游戏标题外不得有任何文字（标语/玩法说明/英文都要去掉）
 * 旧版宣传图含「轻松三消 · 国风古韵」「CANDY MATCH」等 → 必被驳回
 * 配色与形状取自 games/match3/style.css 的 .candy-* 类
 */
const CANDY = {
  red:    { bg: 'radial-gradient(circle at 30% 30%, #ff6b6b, #ee0a0a)', r: '50%', sh: '0 0 40px rgba(238,10,10,.45)' },
  blue:   { bg: 'linear-gradient(135deg, #6bb6ff, #0a6eee)', r: '22%', sh: '0 0 40px rgba(10,110,238,.45)' },
  green:  { bg: 'linear-gradient(135deg, #6bff9e, #0aaa3a)', r: '18%', sh: '0 0 40px rgba(10,170,58,.42)' },
  yellow: { bg: 'linear-gradient(135deg, #ffe66b, #eeb00a)', r: '50%', sh: '0 0 40px rgba(238,176,10,.45)' },
  purple: { bg: 'linear-gradient(135deg, #c46bff, #7a0aee)', r: '30%', sh: '0 0 40px rgba(122,10,238,.45)' },
  orange: { bg: 'linear-gradient(135deg, #ffb36b, #ee6a0a)', r: '50%', sh: '0 0 40px rgba(238,106,10,.45)' }
};
function candy(x, y, s, color) {
  const c = CANDY[color];
  return `<div style="position:absolute;left:${x}px;top:${y}px;width:${s}px;height:${s}px;border-radius:${c.r};
    background:${c.bg};box-shadow:${c.sh}, inset 0 -6px 12px rgba(0,0,0,.28), inset 0 6px 12px rgba(255,255,255,.3)"></div>`;
}
const promoM3 = body(1920, 1080, `
  <div style="position:absolute;left:1240px;top:180px;width:620px;height:620px;border-radius:50%;border:2px solid rgba(196,107,255,.16)"></div>
  ${candy(1290, 300, 150, 'red')}${candy(1450, 250, 110, 'blue')}${candy(1330, 520, 120, 'green')}
  ${candy(1520, 470, 90, 'yellow')}${candy(1420, 640, 130, 'purple')}
  <div style="position:absolute;left:170px;top:330px;font-family:'PingFang SC','Hiragino Sans GB','Microsoft YaHei',sans-serif;
    font-size:178px;font-weight:900;font-style:italic;letter-spacing:.05em;
    background:linear-gradient(115deg,#fff3c4 0%,#ffb36b 28%,#ff6b6b 58%,#c46bff 100%);
    -webkit-background-clip:text;background-clip:text;color:transparent;
    -webkit-text-stroke:6px rgba(20,10,26,.85);paint-order:stroke fill;
    filter:drop-shadow(0 0 34px rgba(255,140,90,.5)) drop-shadow(0 12px 26px rgba(0,0,0,.6));
    transform:skewY(-2deg);white-space:nowrap">糖果消消乐</div>
  <div style="position:absolute;left:182px;top:560px;height:10px;width:600px;border-radius:8px;
    background:linear-gradient(90deg,transparent,#ff6b6b 30%,#c46bff 70%,transparent);filter:blur(2px);opacity:.9"></div>
`, 20261133);

/* ---- 游戏图标（消消乐）：1024×1024 直角方图，禁止自带圆角/遮罩 ---- */
const iconM3 = body(1024, 1024, `
  ${candy(182, 182, 180, 'red')}${candy(422, 182, 180, 'blue')}${candy(662, 182, 180, 'green')}
  ${candy(182, 422, 180, 'yellow')}${candy(422, 422, 180, 'purple')}${candy(662, 422, 180, 'orange')}
  ${candy(182, 662, 180, 'purple')}${candy(422, 662, 180, 'orange')}${candy(662, 662, 180, 'red')}
`, 20261134);

/* ---------- 星核收集（app 889543）1:1 宣传图 ----------
   须与该应用现行 16:9 保持主体统一（审核文档要求），配色取自该图实测：
   背景 #0D113A→#2B254E，星与尾迹 #78C5FF/#54A0FF，星球 #8E3A36/#5E2221，标题白字浅蓝辉光。 */
const SC = { bg1: '#0D113A', bg2: '#2B254E', star: '#78C5FF', star2: '#54A0FF', pla1: '#8E3A36', pla2: '#5E2221' };
const scTitleCss = `
.sc-title{position:absolute;font-family:"PingFang SC","Hiragino Sans GB","Microsoft YaHei",sans-serif;
  font-weight:900;font-style:italic;letter-spacing:.10em;
  background:linear-gradient(180deg,#ffffff 0%,#eaf6ff 42%,#78c5ff 100%);
  -webkit-background-clip:text;background-clip:text;color:transparent;
  -webkit-text-stroke:7px rgba(9,13,38,.9);paint-order:stroke fill;
  filter:drop-shadow(0 0 40px rgba(110,190,255,.55)) drop-shadow(0 12px 26px rgba(0,0,0,.65));
  transform:skewY(-2deg);white-space:nowrap}`;
// 五角星（发光 + 中心高光），玩法主体就是收集这种星核
function star5(cx, cy, R, color, glow) {
  let pts = '';
  for (let i = 0; i < 10; i++) {
    const rad = i % 2 === 0 ? R : R * 0.44;
    const a = -Math.PI / 2 + i * Math.PI / 5;
    pts += `${(cx + rad * Math.cos(a)).toFixed(1)},${(cy + rad * Math.sin(a)).toFixed(1)} `;
  }
  return `<polygon points="${pts}" fill="${color}" stroke="rgba(255,255,255,.75)" stroke-width="${(R / 14).toFixed(1)}"
    style="filter:drop-shadow(0 0 ${glow}px ${color})"/>`;
}
function planet(cx, cy, r) {
  return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="radial-gradient()" style="fill:url(#pg${Math.round(r)})"/>` +
    `<circle cx="${cx - r * .3}" cy="${cy - r * .25}" r="${r * .17}" fill="${SC.pla2}" opacity=".55"/>` +
    `<circle cx="${cx + r * .32}" cy="${cy + r * .2}" r="${r * .12}" fill="${SC.pla2}" opacity=".5"/>`;
}
// 火箭：机身 + 舷窗 + 蓝色尾迹（与 16:9 的左下火箭同源，但为方形构图重新摆放）
function rocket(x, y, s, rot) {
  return `<div style="position:absolute;left:${x}px;top:${y}px;width:${s}px;height:${s * 2.1}px;transform:rotate(${rot}deg)">
    <div style="position:absolute;left:${s * .18}px;top:0;width:${s * .64}px;height:${s * 1.15}px;border-radius:50% 50% 22% 22%/62% 62% 38% 38%;
      background:linear-gradient(100deg,#f1f5fa 0%,#cddbe8 55%,#9abad6 100%);box-shadow:0 ${s * .06}px ${s * .2}px rgba(0,0,0,.5)"></div>
    <div style="position:absolute;left:${s * .34}px;top:${s * .34}px;width:${s * .32}px;height:${s * .32}px;border-radius:50%;
      background:radial-gradient(circle at 34% 30%,#9fd4ff,#0b1a2a 78%);border:${s * .05}px solid #5f7d99"></div>
    <div style="position:absolute;left:0;top:${s * .78}px;width:${s * .3}px;height:${s * .5}px;background:${SC.pla1};clip-path:polygon(100% 0,100% 100%,0 62%);border-radius:6px"></div>
    <div style="position:absolute;left:${s * .7}px;top:${s * .78}px;width:${s * .3}px;height:${s * .5}px;background:${SC.pla1};clip-path:polygon(0 0,0 100%,100% 62%);border-radius:6px"></div>
    <div style="position:absolute;left:${s * .3}px;top:${s * 1.1}px;width:${s * .4}px;height:${s * .95}px;
      background:linear-gradient(180deg,#eaf6ff 0%,${SC.star} 26%,${SC.star2}66 62%,transparent 100%);
      clip-path:polygon(0 0,100% 0,58% 74%,50% 100%,42% 74%);filter:blur(${s * .02}px);opacity:.95"></div>
  </div>`;
}
const scBody = (w, h, inner, seed) => `<!DOCTYPE html><meta charset="utf-8"><style>
*{margin:0;box-sizing:border-box}
html,body{width:${w}px;height:${h}px;overflow:hidden}
body{position:relative;background:radial-gradient(${w * .95}px ${h * .8}px at 72% 16%,${SC.bg2} 0%,${SC.bg1} 56%,#070a1e 100%);${scTitleCss}}
</style><body>${stars(w, h, Math.round(w * h / 8200), seed)}${inner}</body>`;

// 1440×1440（文档要求 ≥1440×1440）
// v2：视觉复审判 v1「下半部大面积死黑、元素孤立像素材拼凑」→ 用运动轨迹建立叙事：
// 火箭从左下起飞，沿发光航迹冲向中央主星；右下用大星球+地平线弧压住底部，星云补下方层次。
const promoSC11 = (() => {
  // 航迹上的渐隐小星，把视线从火箭引到主星
  const trail = [[430, 968], [520, 880], [610, 800], [690, 730]].map(([x, y], i) =>
    star5(x, y, 30 - i * 4, i % 2 ? SC.star2 : SC.star, 12)).join('');
  return scBody(1440, 1440, `
<svg width="1440" height="1440" style="position:absolute;left:0;top:0">
  <defs>
    <radialGradient id="neb"><stop offset="0" stop-color="#4a3f8f" stop-opacity=".55"/><stop offset="1" stop-color="#4a3f8f" stop-opacity="0"/></radialGradient>
    <radialGradient id="halo"><stop offset="0" stop-color="#9fd4ff" stop-opacity=".8"/><stop offset="1" stop-color="#9fd4ff" stop-opacity="0"/></radialGradient>
    <radialGradient id="pg104"><stop offset="0" stop-color="#a9514a"/><stop offset="1" stop-color="#5E2221"/></radialGradient>
    <linearGradient id="arc" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${SC.star2}" stop-opacity="0"/><stop offset=".5" stop-color="${SC.star}" stop-opacity=".85"/><stop offset="1" stop-color="#eaf6ff" stop-opacity=".2"/></linearGradient>
  </defs>
  <ellipse cx="700" cy="760" rx="620" ry="520" fill="url(#neb)"/>
  <path d="M300 1090 Q 620 800 900 640" stroke="url(#arc)" stroke-width="14" fill="none" stroke-linecap="round" opacity=".75" stroke-dasharray="2 34"/>
  <circle cx="760" cy="700" r="300" fill="url(#halo)"/>
  <circle cx="1180" cy="1240" r="300" fill="radial-gradient()" style="fill:url(#neb)" opacity=".5"/>
  <circle cx="1150" cy="1215" r="240" fill="${SC.pla1}"/>
  <circle cx="1080" cy="1140" r="46" fill="${SC.pla2}" opacity=".6"/>
  <circle cx="1230" cy="1290" r="30" fill="${SC.pla2}" opacity=".5"/>
  <ellipse cx="1150" cy="1215" rx="240" ry="240" fill="none" stroke="rgba(255,255,255,.18)" stroke-width="10"/>
  ${planet(1246, 392, 104)}
  ${star5(760, 700, 168, SC.star, 44)}
  ${star5(760, 700, 78, '#eaf6ff', 24)}
  <circle cx="760" cy="700" r="214" fill="none" stroke="${SC.star}" stroke-width="6" opacity=".45"/>
  <circle cx="760" cy="700" r="244" fill="none" stroke="${SC.star2}" stroke-width="3" opacity=".3"/>
  ${trail}
  ${star5(300, 470, 34, SC.star, 12)}
  ${star5(1085, 880, 26, SC.star2, 10)}
</svg>
${rocket(232, 964, 116, 38)}
<div class="sc-title" style="left:720px;top:214px;transform:translate(-50%,-50%) skewY(-2deg);font-size:152px">星核收集</div>
<div style="position:absolute;left:720px;top:330px;width:600px;height:12px;border-radius:9px;transform:translateX(-50%);
  background:linear-gradient(90deg,transparent,${SC.star} 28%,#eaf6ff 52%,${SC.star} 74%,transparent);filter:blur(3px);opacity:.9"></div>
`, 20261201);
})();

/* ---------- 经 9222 Chrome 渲染截图（专用标签，不动用户现有页面） ---------- */
const ONLY = process.argv[3] || '';
const JOBS = [
  ['promo-16x9-v2.png', promo169, 1920, 1080],
  ['cover-portrait-v1.png', coverV, 1080, 1620],
  ['cover-horizontal-v1.png', coverH, 1840, 860],
  ['promo-1x1-v2.png', promo11, 1440, 1440],
  ['promo-m3-16x9-v2.png', promoM3, 1920, 1080],
  ['icon-m3-square-v1.png', iconM3, 1024, 1024],
  ['sc-promo-1x1-v1.png', promoSC11, 1440, 1440],
];
const browser = await (await fetch(`${DEBUG}/json/version`)).json();
const ws = new WebSocket(browser.webSocketDebuggerUrl);
let seq = 0; const pend = new Map();
const selfTargets = new Set();
ws.onmessage = e => {
  const m = JSON.parse(e.data);
  if (m.method === 'Target.targetCreated') selfTargets.add(m.params.targetInfo.targetId);
  if (m.method === 'Target.receivedMessageFromTarget') {
    const inner = JSON.parse(m.params.message);
    if (inner.id && pend.has(inner.id)) { const p = pend.get(inner.id); pend.delete(inner.id); inner.error ? p.rej(new Error(JSON.stringify(inner.error))) : p.res(inner.result); }
  }
  if (m.id && pend.has(m.id)) { const p = pend.get(m.id); pend.delete(m.id); m.error ? p.rej(new Error(JSON.stringify(m.error))) : p.res(m.result); }
};
await new Promise(r => ws.onopen = r);
const send = (method, params = {}) => new Promise((res, rej) => { const i = ++seq; pend.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method, params })); });
const sleep = ms => new Promise(r => setTimeout(r, ms));

const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
// 先挂监听再 attach —— 否则 attachedToTarget 事件可能在注册前到达（事件竞态）
const tsendP = new Promise(res => { ws.addEventListener('message', function on(e) { const m = JSON.parse(e.data); if (m.method === 'Target.attachedToTarget' && m.params.targetInfo.targetId === targetId) { ws.removeEventListener('message', on); res(m.params.sessionId); } }); });
await send('Target.attachToTarget', { targetId, flatten: true });
const sid = await Promise.race([tsendP, new Promise((_,r)=>setTimeout(()=>r(new Error('attach 事件超时')),10000))]);
const tsend = (method, params = {}) => new Promise((res, rej) => { const i = ++seq; pend.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method, params, sessionId: sid })); });

fs.mkdirSync(OUT, { recursive: true });
for (const [name, html, w, h] of (ONLY ? JOBS.filter(j => j[0].startsWith(ONLY)) : JOBS)) {
  await tsend('Page.navigate', { url: 'data:text/html;charset=utf-8,' + encodeURIComponent(html) });
  await sleep(1400);
  await tsend('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false });
  await sleep(300);
  const shot = await tsend('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width: w, height: h, scale: 1 } });
  fs.writeFileSync(path.join(OUT, name), Buffer.from(shot.data, 'base64'));
  console.log('→', path.join(OUT, name), fs.statSync(path.join(OUT, name)).size, 'B');
}
await send('Target.closeTarget', { targetId });
ws.close();
