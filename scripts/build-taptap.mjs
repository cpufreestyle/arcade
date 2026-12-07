#!/usr/bin/env node
// 打 TapTap H5 包 —— 支持三款游戏分别打包，也支持整包合集打包。
//
// 沿用 starcore-merge-h5/scripts/build-taptap.mjs 中已踩过的坑（见其注释）：
//   · zip 内必须使用正斜杠路径 + 显式目录条目 + UTF-8 文件名标志，
//     否则 TapTap 解析报「压缩包根目录包含 N 个文件或目录」；
//   · 必须是**单一根目录**结构；
//   · 不得混入 APK / 录屏视频 / 宣传大图 / 商店截图素材（materials/，走「游戏素材」入口上传）。
//
// 用法：
//   node scripts/build-taptap.mjs                 # 打全部三个已登记目标
//   node scripts/build-taptap.mjs starcore        # 只打一个
//   node scripts/build-taptap.mjs --check         # 只跑合规扫描，不出包
import { readFileSync, writeFileSync, existsSync, mkdirSync, statSync } from 'node:fs';
import { dirname, join, resolve, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateRawSync } from 'node:zlib';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));

/* ---------------- 打包目标登记表 ----------------
 * prefix : TapTap 包内的单一根目录名（沿用各自已过审包的结构，不要随意改）
 * files  : 相对 games/<id>/ 的文件列表
 * app    : TapTap 应用 ID（用于版本台账与提审页定位）
 */
const TARGETS = {
  starcore: {
    id: "starcore", app: "889164", name: "合成星核",
    ver: "1.5.1", zip: "starcore-merge-h5-taptap",   // 1.5.0 已作为 V-20261130 上线；1.5.1 = 简体中文文案 + 去广告域外联
    prefix: "starcoremerge/",
    files: [
      "index.html", "manifest.json", "sw.js",
      "css/style.css",
      "js/ads.js", "js/audio.js", "js/game.js", "js/shop.js",
      "store/icon-192.png", "store/icon-512.png"
    ]
  },
  match3: {
    id: "match3", app: "909116", name: "糖果消消乐",
    ver: "1.0.0", zip: "candy-match-h5-taptap",
    prefix: "candymatch/",
    files: [
      "index.html", "manifest.json", "sw.js", "privacy.html",
      "style.css", "game.js",
      "icon-192.png", "icon-512.png"
    ]
  },
  arcade: {
    id: ".", app: "-", name: "工位抽屉（整包）",
    ver: null, zip: "arcade-bundle",
    prefix: "arcade/",
    // 整包：递归收全部 games/ 与根 index.html
    files: null
  }
};

/* ---------------- 零依赖 zip 写入 ---------------- */
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    t[n] = c >>> 0;
  }
  return t;
})();
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function dosDateTime(d = new Date()) {
  const time = ((d.getHours() & 0x1f) << 11) | ((d.getMinutes() & 0x3f) << 5) | ((d.getSeconds() / 2) & 0x1f);
  const date = (((d.getFullYear() - 1980) & 0x7f) << 9) | (((d.getMonth() + 1) & 0xf) << 5) | (d.getDate() & 0x1f);
  return { time, date };
}
const UTF8_FLAG = 0x0800;

function localHeader(name, m) {
  const nb = Buffer.from(name, "utf8");
  const h = Buffer.alloc(30);
  h.writeUInt32LE(0x04034b50, 0);
  h.writeUInt16LE(20, 4);
  h.writeUInt16LE(UTF8_FLAG, 6);
  h.writeUInt16LE(m.method, 8);
  h.writeUInt16LE(m.time, 10);
  h.writeUInt16LE(m.date, 12);
  h.writeUInt32LE(m.crc, 14);
  h.writeUInt32LE(m.csize, 18);
  h.writeUInt32LE(m.usize, 22);
  h.writeUInt16LE(nb.length, 26);
  h.writeUInt16LE(0, 28);
  return Buffer.concat([h, nb]);
}
function centralHeader(name, offset, attrs, m) {
  const nb = Buffer.from(name, "utf8");
  const h = Buffer.alloc(46);
  h.writeUInt32LE(0x02014b50, 0);
  h.writeUInt16LE(20, 4);
  h.writeUInt16LE(20, 6);
  h.writeUInt16LE(UTF8_FLAG, 8);
  h.writeUInt16LE(m.method, 10);
  h.writeUInt16LE(m.time, 12);
  h.writeUInt16LE(m.date, 14);
  h.writeUInt32LE(m.crc, 16);
  h.writeUInt32LE(m.csize, 20);
  h.writeUInt32LE(m.usize, 24);
  h.writeUInt16LE(nb.length, 28);
  h.writeUInt32LE(attrs, 38);
  h.writeUInt32LE(offset, 42);
  return Buffer.concat([h, nb]);
}
function eocd(n, cdSize, cdOff) {
  const h = Buffer.alloc(22);
  h.writeUInt32LE(0x06054b50, 0);
  h.writeUInt16LE(n, 8);
  h.writeUInt16LE(n, 10);
  h.writeUInt32LE(cdSize, 12);
  h.writeUInt32LE(cdOff, 16);
  return h;
}
function buildZip(entries, outPath) {
  const { time, date } = dosDateTime();
  const chunks = [], centrals = [];
  let offset = 0;
  for (const e of entries) {
    const data = e.data;
    const isDir = e.name.endsWith("/");
    const method = isDir || data.length < 64 ? 0 : 8;
    const payload = method === 8 ? deflateRawSync(data) : data;
    const m = { crc: data.length ? crc32(data) : 0, csize: payload.length, usize: data.length, method, time, date };
    const lh = localHeader(e.name, m);
    chunks.push(lh, payload);
    centrals.push(centralHeader(e.name, offset, isDir ? 0x10 : 0, m));
    offset += lh.length + payload.length;
  }
  const cd = Buffer.concat(centrals);
  chunks.push(cd, eocd(centrals.length, cd.length, offset));
  writeFileSync(outPath, Buffer.concat(chunks));
  return centrals.length;
}

/* ---------------- 合规扫描 ----------------
 * 依据：TapTap 大陆上架要求简体中文图文素材；社区实录里连 Canvas fillText
 * 里残留的英文提示都会被判「外文过多」而驳回。这里在打包前自动体检。
 */
const AD_PATTERNS = [
  [/qzs\.qq\.com|adnet\.qq\.com|ylh/i, "优量汇(GDT)激励视频 SDK"],
  [/doubleclick|googleads/i, "Google Ads / AdMob 配置"],
  [/gamedistribution/i, "GameDistribution SDK"]
];
/* 判定一段文本是否「真正会显示给玩家看的英文」。
 * 宁可漏报也不误报：JS 里的类名、CSS 值、模板拼接都会长得像英文，
 * 一旦被当成文案报警，这个检查就没人看了。 */
const CODE_TOKENS = /\b(function|const|let|var|return|null|undefined|true|false|typeof|querySelector|getElementById|classList|document|window|localStorage|Math|array|Array|length|toFixed|rgba?|hsla?|px|vh|vw|dvh|var\(|calc\(|translate|rotate|scale|linear|radial)\b/;
function visibleEnglish(raw) {
  const t = String(raw).replace(/\s+/g, " ").trim();
  if (t.length < 6 || t.length > 140) return null;
  if (/[一-鿿]/.test(t)) return null;                  // 含中文即已本地化
  if (CODE_TOKENS.test(t)) return null;                // 含代码关键字
  if (/[{}$;=<>|\\`_]|=>|\.\.\./.test(t)) return null; // 含代码符号
  // 只允许「句子级」字符：字母数字空格和常见标点
  if (!/^[A-Za-z0-9 ,.!?'"%:\-+·…()\/&]+$/.test(t)) return null;
  const words = t.split(/[^A-Za-z]+/).filter(w => w.length >= 2);
  if (words.length < 3) return null;                   // 至少三个词才算成句文案
  if (new Set(words).size < 3) return null;            // 且不能是同一个词重复（类名列表）
  return t;
}
function scan(target, files) {
  const issues = [];
  const adHits = new Set();
  const enHits = [];
  for (const f of files) {
    if (/\.(png|jpe?g|mp4|zip)$/.test(f.rel)) continue;
    const txt = f.text;
    for (const [re, label] of AD_PATTERNS) if (re.test(txt)) adHits.add(label);

    const push = (s, where) => {
      const v = visibleEnglish(s);
      if (v) enHits.push(`${f.rel}${where ? " (" + where + ")" : ""}: ${v.slice(0, 60)}`);
    };
    // ① HTML 可见文本节点
    if (f.rel.endsWith(".html"))
      for (const m of txt.matchAll(/>([^<>]{6,})</g)) push(m[1], "可见文本");
    // ② JS/HTML 里明确会显示出去的字符串
    for (const m of txt.matchAll(/(?:fillText|textContent|innerText|innerHTML|alert|prompt)\s*[=(]\s*(['"`])([^'"`\n]{6,})\1/g)) push(m[2], "绘制/写入");
    for (const m of txt.matchAll(/\b(?:title|subtitle|label|desc|description|name|hint|tip)\s*:\s*(['"])([^'"\n]{6,})\1/g)) push(m[2], "配置字段");
  }
  for (const a of adHits) issues.push(`广告 SDK：包体内出现「${a}」——上架需在后台如实申报广告信息；无版号不得内购计费`);
  if (enHits.length) issues.push(`英文文案：发现 ${enHits.length} 处会显示给玩家的纯英文文案（TapTap 大陆上架要求简体中文图文，含 Canvas 绘制文本）\n      · ` + enHits.slice(0, 8).join("\n      · ") + (enHits.length > 8 ? `\n      · …另 ${enHits.length - 8} 处` : ""));
  const hasSW = files.some(f => !/\.(png|jpe?g|mp4|zip)$/.test(f.rel) && /serviceWorker\s*\.\s*register/.test(f.text));
  if (hasSW) issues.push("Service Worker：包体内注册了 sw.js —— TapTap WebView 容器常以非 https/localhost 协议加载，SW 大概率注册失败（有 catch 不影响运行），但离线缓存能力在 TapTap 内不可依赖");
  return issues;
}

/* ---------------- 收集文件 ---------------- */
function collect(target) {
  const base = target.id === "." ? root : join(root, "games", target.id);
  const out = [];
  if (target.files) {
    for (const rel of target.files) {
      const p = join(base, rel);
      if (!existsSync(p)) { console.error(`[build-taptap] 缺少文件: ${p}`); process.exit(1); }
      out.push({ rel, data: readFileSync(p), text: /\.(png|jpg|mp4|zip)$/.test(rel) ? "" : readFileSync(p, "utf8") });
    }
  } else {
    const walk = (d) => {
      for (const name of require_readdir(d)) {
        // 素材与构建产物不打进游戏包：materials/ 是商店截图（~8MB），迁移进仓库后
        // 若不排除，整包 target 会把它们全部塞进 TapTap 提审 zip。
        if (["node_modules","dist",".git","materials","screenshots"].includes(name)) continue;
        const p = join(d, name);
        if (statSync(p).isDirectory()) walk(p);
        else {
          const rel = relative(root, p);
          out.push({ rel, data: readFileSync(p), text: /\.(png|jpg|mp4|zip)$/.test(rel) ? "" : readFileSync(p, "utf8") });
        }
      }
    };
    walk(root);
  }
  return out;
}
import { readdirSync } from "node:fs";
const require_readdir = (d) => readdirSync(d);

/* ---------------- 主流程 ---------------- */
const argv = process.argv.slice(2);
const checkOnly = argv.includes("--check");
const picks = argv.filter(a => !a.startsWith("--"));
const keys = picks.length ? picks : Object.keys(TARGETS);

const distDir = join(root, "dist", "taptap");
if (!checkOnly) mkdirSync(distDir, { recursive: true });

let bad = 0;
for (const k of keys) {
  const t = TARGETS[k];
  if (!t) { console.error(`未知目标: ${k}（可选 ${Object.keys(TARGETS).join(" / ")}）`); bad++; continue; }
  const files = collect(t);
  const issues = scan(t, files);
  console.log(`\n===== ${t.name}  [app ${t.app}] =====`);
  console.log(`文件 ${files.length} 个，解压后 ${Math.round(files.reduce((s, f) => s + f.data.length, 0) / 1024)} KB`);
  if (!issues.length) console.log("合规扫描：通过");
  else { for (const i of issues) console.log("⚠ " + i); bad++; }
  if (checkOnly) continue;

  // 单一根目录 + 显式目录条目
  const dirs = new Set([t.prefix]);
  const entries = [];
  for (const f of files) {
    let acc = "";
    for (const seg of f.rel.split("/").slice(0, -1)) { acc += seg + "/"; dirs.add(t.prefix + acc); }
    entries.push({ name: t.prefix + f.rel, data: f.data });
  }
  const zipEntries = [...[...dirs].sort().map(d => ({ name: d, data: Buffer.alloc(0) })), ...entries];
  const ver = t.ver || pkg.version;
  const out = join(distDir, `${t.zip}-v${ver}.zip`);
  const n = buildZip(zipEntries, out);
  console.log(`→ ${relative(root, out)}  (${n} 条目, ${statSync(out).size} B)`);
  console.log("  提审位置：游戏包管理 → 小游戏管理 上传 zip；再回「游戏下载和获取 → H5小游戏」选中该包体（两步都不能漏）");
}
console.log(bad ? `\n${bad} 个项目需要处理后再提审。` : "\n全部目标可打包。");
