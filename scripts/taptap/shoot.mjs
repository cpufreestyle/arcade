#!/usr/bin/env node
// 拍 TapTap 商店实机截图（零依赖，直连本机调试 Chrome 的 CDP）。
//
// 与 starcore-merge-h5/scripts/taptap/shoot-screenshots.mjs 同源思路，但修掉了
// 本次实测踩到的两个坑：
//   1) 本机是「有头」Chrome 152。那个脚本按无头经验传 fromSurface:false，
//      在有头上会返回 18KB 的冻结空白帧；这里用默认参数（实测能拿到实时帧）。
//   2) 点「开始游戏」后游戏会**异步** newGame()。若在此之前调用 __SC_DEBUG.setGrid()
//      铺盘，会被随后的重开清空 → 截出来棋盘是空的（本次就白拍了 8 张）。
//      因此固定「先开局 → 等 1.6s → 再铺盘 → 立刻截」。
//
// 用法：
//   node scripts/taptap/shoot.mjs [baseUrl] [outDir]
//   baseUrl 默认 http://127.0.0.1:8793 （arcade 本地服务）
import fs from 'node:fs';
import { M3_SOLVER } from './m3-solver.mjs';
import path from 'node:path';

const BASE = process.argv[2] || 'http://127.0.0.1:8793';
const OUT = process.argv[3] || path.resolve(process.argv[1] ? path.dirname(new URL(import.meta.url).pathname) : '.', '..', 'screenshots');
const DEBUG = process.env.CDP_URL || 'http://127.0.0.1:9222';
const ONLY = process.argv[4] || '';         // starcore / match3 / 空=全部
const W = 720, H = 1280, DSF = 2;          // 输出 1440x2560，与已过审素材同规格

fs.mkdirSync(OUT, { recursive: true });

const targets = await (await fetch(`${DEBUG}/json/list`)).json();
const page = targets.find(t => t.type === 'page' && t.url.includes(BASE))
          || targets.find(t => t.type === 'page' && t.url.includes('games/'))
          || targets.find(t => t.type === 'page');
if (!page) { console.error('没有可用的页面 target，请先在调试 Chrome 里打开任意页面'); process.exit(1); }

const ws = new WebSocket(page.webSocketDebuggerUrl);
let seq = 0;
const pend = new Map();
ws.onmessage = (e) => {
  const m = JSON.parse(e.data);
  if (m.id && pend.has(m.id)) {
    const p = pend.get(m.id); pend.delete(m.id);
    m.error ? p.rej(new Error(JSON.stringify(m.error))) : p.res(m.result);
  }
};
await new Promise(r => ws.onopen = r);
const send = (method, params = {}) => new Promise((res, rej) => {
  const i = ++seq; pend.set(i, { res, rej });
  ws.send(JSON.stringify({ id: i, method, params }));
});
const sleep = ms => new Promise(r => setTimeout(r, ms));
const ev = async expr => {
  const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.text);
  return r.result?.value;
};

/** 点一个「当前真的可见」的按钮。用 rect 判可见——fixed 容器里的元素 offsetParent 恒为 null，不能用来判可见性。 */
const clickText = (txt) => ev(`(() => {
  const b = [...document.querySelectorAll('button,.btn')].find(x => {
    const r = x.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && (x.textContent || '').trim().includes(${JSON.stringify(txt)});
  });
  if (!b) return false; b.click(); return true;
})()`);

const goto = async (url) => { await send('Page.navigate', { url }); await sleep(3200); };
const shoot = async (name) => {
  const r = await send('Page.captureScreenshot', { format: 'png' });
  const buf = Buffer.from(r.data, 'base64');
  fs.writeFileSync(path.join(OUT, name + '.png'), buf);
  return buf.length;
};

/**
 * 铺一个指定布局的盘面，返回实际生效的核心数。
 * rows 里的单元格写法：null=空格，4=4 级，[4,1]=4 级且为彩虹核心。
 * born 设成 2 秒前，跳过出生缩放动画，保证截到的是稳定形态。
 */
const setGrid = (rows) => {
  const conv = rows.map(row => row.map(v => v ? {
    level: Array.isArray(v) ? v[0] : v,
    born: Date.now() * 1000,            // 会被页面 performance.now 覆盖，见下
    pop: 0,
    rainbow: Array.isArray(v) ? !!v[1] : false
  } : null));
  return ev(`(() => {
    const conv = ${JSON.stringify(conv)};
    const t = performance.now() - 2000;
    conv.forEach(row => row.forEach(c => { if (c) c.born = t; }));
    window.__SC_DEBUG.setGrid(conv);
    return window.__SC_DEBUG.getGrid().flat().filter(Boolean).length;
  })()`);
};

await send('Page.enable');
await send('Runtime.enable');
await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: DSF, mobile: true });

const A = `${BASE}/games/starcore/index.html`;
const results = [];
const report = async (name, kb) => { results.push([name, kb]); console.log(`  ✓ ${name}.png  ${Math.round(kb / 1024)} KB`); };


/** 星核：用游戏自带的 findMergeablePair 连续真实合并，把分数攒起来 */
const playStarcore = async (n) => {
  for (let i = 0; i < n; i++) {
    const ok = await ev(`(() => { const p = window.__SC_DEBUG.findMergeablePair(); if (!p) return false; window.__SC_DEBUG.doMergeDebug(p[0], p[1]); return true; })()`);
    if (!ok) break;
    await sleep(260);
  }
  return await ev('window.__SC_DEBUG.score()');
};
/** 可信鼠标点击（CDP），比页面内 new PointerEvent 更接近玩家操作 */
const mouseAt = async (x, y) => {
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, button: 'none' });
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1, buttons: 1 });
  await sleep(70);
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1, buttons: 0 });
};
/** 连走 n 步「算法找到的合法交换」，返回最终分数 */
const playMatch3 = async (n) => {
  await ev(M3_SOLVER);
  let sc = 0;
  for (let i = 0; i < n; i++) {
    const mv = await ev('window.__m3find()');
    if (!mv) { console.log(`    第 ${i + 1} 步：无可解，重开盘面`); break; }
    const a = await ev(`window.__m3point(${mv.a.row},${mv.a.col})`);
    const b = await ev(`window.__m3point(${mv.b.row},${mv.b.col})`);
    if (!a || !b) continue;
    await mouseAt(a.x, a.y); await sleep(200);
    await mouseAt(b.x, b.y); await sleep(900);
    sc = +(await ev(`(document.getElementById('score-display')||{}).textContent`) || 0);
  }
  return sc;
};

/* ================= 合成星核 ================= */
if (!ONLY || ONLY === 'starcore') {
console.log('\n=== 合成星核 ===');

// 01 主菜单
await goto(A); await sleep(800);
await report('starcore-01-menu', await shoot('starcore-01-menu'));

// 通用：开局 → 等 newGame 跑完 → 铺盘 → 截
const startAndFill = async (modeLabel, rows, settle = 1600) => {
  await goto(A);
  if (!(await clickText(modeLabel))) throw new Error('找不到模式按钮: ' + modeLabel);
  await sleep(1500);
  await clickText('开始游戏');            // 关掉首次教程弹窗
  await sleep(settle);                    // ← 必须等，否则铺盘被 newGame 冲掉
  const n = await setGrid(rows);
  await sleep(220);
  return n;
};

const HIGH = [[7,7,6,6,5],[6,6,5,5,4],[5,5,4,4,3],[[7,1],6,5,4,3],[6,5,4,3,3]];
// 02 无尽 · 先真实合并若干次把分数攒起来
//     （只 setGrid 的话 HUD 仍是 0 分——商店截图里分数为 0 会显得像没在玩）
let n = await startAndFill('无尽模式', HIGH);
console.log(`  铺盘核心数 ${n}`);
await playStarcore(7);
console.log(`  合并后 分数=${await ev('window.__SC_DEBUG.score()')} 剩余核心=${await ev('window.__SC_DEBUG.getGrid().flat().filter(Boolean).length')}`);
await report('starcore-02-endless', await shoot('starcore-02-endless'));

// 03 爆发瞬间：重新铺一盘，做**一次**合并后立刻截。
//     之前截太晚——高等级合并会触发「星核共鸣」清空全场，画面变成纯黑棋盘（实测被判不合格）。
await startAndFill('无尽模式', HIGH);
await ev(`(() => { const p = window.__SC_DEBUG.findMergeablePair(); if (p) window.__SC_DEBUG.doMergeDebug(p[0], p[1]); return !!p; })()`);
await sleep(110);   // 特效最盛、盘面尚未清空
const burst = await ev(`({ score: window.__SC_DEBUG.score(), cores: window.__SC_DEBUG.getGrid().flat().filter(Boolean).length })`);
console.log('  爆发瞬间:', JSON.stringify(burst));
await report('starcore-03-burst', await shoot('starcore-03-burst'));

// 04 计时挑战 · 换一种盘面配色分布
const MID = [[4,5,[6,1],3,7],[7,3,4,5,2],[2,6,5,[4,1],6],[[5,1],4,3,[7,1],4],[6,[2,1],5,4,3]];
n = await startAndFill('计时挑战', MID);
await playStarcore(5);
console.log(`  盘面核心数 ${n} / mode=${await ev('window.__SC_DEBUG.mode()')} / 分数=${await ev('window.__SC_DEBUG.score()')}`);
await report('starcore-04-timed', await shoot('starcore-04-timed'));

// 05 暂停界面
await clickText('⏸'); await sleep(900);
await report('starcore-05-pause', await shoot('starcore-05-pause'));

// 06 道具商店 / 07 成就墙 / 08 生涯统计 —— 回主菜单逐个开面板
for (const [label, file] of [['道具商店','starcore-06-shop'], ['成就墙','starcore-07-achievements'], ['生涯统计','starcore-08-career']]) {
  await goto(A); await sleep(600);
  await clickText(label); await sleep(1100);
  await report(file, await shoot(file));
}
}   // end starcore

/* ================= 糖果消消乐 =================
 * 这款游戏没有暴露调试钩子（game 实例是模块作用域的），所以全部走真实 DOM 点击：
 * 好处是截出来的必然是玩家真能看到的界面，坏处是要靠界面状态断言来确认没拍空。
 */
if (!ONLY || ONLY === 'match3') {
console.log('\n=== 糖果消消乐 ===');
const M = `${BASE}/games/match3/index.html`;
const clickId = (id) => ev(`(() => { const b=document.getElementById(${JSON.stringify(id)}); if(!b) return false; const r=b.getBoundingClientRect(); if(r.width<1) return false; b.click(); return true; })()`);
// 实测 id：#score-display / #moves-display / #level-display，棋盘容器是 #board（不是 .board）
const hud = () => ev(`(() => { const t=(id)=>{const e=document.getElementById(id); return e?(e.textContent||'').trim():'-';};
  const b=document.getElementById('board');
  return { score:t('score-display'), moves:t('moves-display'), level:t('level-display'),
           cells: b?b.querySelectorAll('.cell').length:0,
           candies: b?b.querySelectorAll('.candy').length:0,
           boardW: b?Math.round(b.getBoundingClientRect().width):0 }; })()`);

if (ONLY !== 'probe') {
// 01 开始界面
await goto(M); await sleep(1200);
await report('match3-01-start', await shoot('match3-01-start'));

// 进对局
await clickId('start-btn'); await sleep(1800);
console.log('  开局:', JSON.stringify(await hud()));
const s2 = await playMatch3(5);
console.log('  算法走 5 步后分数:', s2);
await report('match3-02-play', await shoot('match3-02-play'));

// 03 每日挑战：全网同一盘面，HUD 与常规对局不同（结构差异明显）
//     注：原先这里拍的是「用锤子」，但锤子需 50⭐ 而新开档星数为 0，点击无效果，
//     与第 2 张配色差仅 2 —— 属于擦边重复，不能拿去做素材。
await goto(M); await sleep(900);
if (await clickId('daily-btn')) {
  await sleep(1600);
  await clickText('开始挑战'); await sleep(1200);
  await clickText('开始游戏'); await sleep(1200);
  const sd = await playMatch3(4);
  console.log('  每日挑战分数:', sd, JSON.stringify(await hud()));
  await report('match3-03-daily', await shoot('match3-03-daily'));
} else console.log('  ⚠ 无 daily-btn，跳过每日挑战');

// 04 暂停
await clickId('pause-btn'); await sleep(900);
await report('match3-04-pause', await shoot('match3-04-pause'));
await clickId('resume-btn'); await sleep(700);

// 05~08 各面板：回主菜单逐个开
for (const [id, file, label] of [
  ['level-map-btn', 'match3-05-levelmap', '关卡地图'],
  ['checkin-btn', 'match3-06-checkin', '签到'],
  ['daily-panel-btn', 'match3-07-quests', '每日任务'],
  ['achievements-btn', 'match3-08-achievements', '成就'],
  ['stats-btn', 'match3-09-stats', '统计']
]) {
  await goto(M); await sleep(900);
  const ok = await clickId(id);
  await sleep(1200);
  if (!ok) { console.log(`  ⚠ 找不到 ${id}，跳过 ${label}`); continue; }
  await report(file, await shoot(file));
}

/* 国风主题刻意不采集：实测该主题整盘对比度过低（近黑底 + 暗糖果），
   视觉判定为「像显示 Bug、不适合商店素材」。要用作素材需先调亮主题配色。 */

}   // end normal match3 capture
}   // end match3

await send('Emulation.clearDeviceMetricsOverride');
ws.close();
console.log(`\n完成 ${results.length} 张 → ${OUT}`);
console.log('下一步：node scripts/taptap/verify-shots.mjs <serveBase> <urlPath>  做两两差异校验。');
