#!/usr/bin/env node
// 反向漂移检测：arcade 里的游戏文件 vs GitHub 源仓库，逐文件比对内容哈希。
//
// 为什么需要它：arcade 是「迭代面」，而 TapTap 的包是从各自源仓库打的。
// 一旦两处各自改动而互不知情，就会出现「合集里修好了、上架的还是旧版」
// 或者反过来。这个脚本把这种漂移变成一条命令就能看到的清单。
//
// 用法：
//   node scripts/sync-check.mjs
// 依赖：gh 已登录（读取 GH_TOKEN），或环境里已有 GH_TOKEN。
import { readFileSync, readdirSync, statSync } from "node:fs";
import { createHash } from "node:crypto";
import { dirname, join, resolve, relative } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const TOKEN = process.env.GH_TOKEN || "";
if (!TOKEN) {
  console.error("需要 GH_TOKEN（先执行 export GH_TOKEN=\"$(gh auth token)\"）");
  process.exit(1);
}

/* arcade 内的目录  ↔  源仓库 */
const MAPS = [
  { dir: "games/starcore", repo: "cpufreestyle/starcore-merge-h5", ref: "HEAD" },
  { dir: "games/match3",   repo: "cpufreestyle/match3-game",       ref: "HEAD" }
];
// 源仓库里的对应子路径前缀（starcore 的 web 源码在仓库根）
const IGNORE = new Set(["node_modules", "dist", ".git"]);
/* ---------------- 已批准的差异 ----------------
 * arcade 有时必须与源仓库不同（例如合集不放真实广告，而正式渠道要放）。
 * 这类差异要显式登记，否则 sync-check 会一直误报、工具失去可信度。
 *
 * 关键：**两边哈希都记**。这样若只记 arcade 侧，源仓库将来更新了也会被
 * 白名单静默掉，反而漏掉「上游有新功能需要重新套用差异」这件真正要做的事。
 */
const SANCTIONED = {
  "cpufreestyle/match3-game:game.js": {
    arcade: "c9f2cdf6586d16c63fb932ca4c485d77",   // 关掉广告后的 arcade 副本
    repo:   "cd3fe2e17a2832fd626aab4350186ebb",   // 源仓库当时的 game.js
    why: "arcade 内 AD_CONFIG.provider='mock' / enabled=false；源仓库保留 GameDistribution 真实接入",
    doc: "TAPTAP_SYNC.md"
  },
  "cpufreestyle/starcore-merge-h5:js/shop.js": {
    arcade: "6f2f80fca2f598b15a015e4a95df1684",
    repo:   "523ceeb95967701e11dfa0b479cecad4",   // starcore-merge-h5/js/shop.js 实测值（源仓已同步关支付）
    why: "两侧均 PAY_ENABLED=false（无版号无支付资质，去掉假的「支付成功」弹窗）；唯一差异是 AD_ENABLED：arcade=false 关掉无上限的假广告刷币入口，源仓=true 保留独立发行版的激励广告",
    doc: "TAPTAP_SYNC.md"
  },
  "cpufreestyle/starcore-merge-h5:index.html": {
    arcade: "ae0fb214fec42d5a00235b0690194f82",
    repo:   "6d129ceefa544eb4fea4aa121267baae",
    why: "arcade 内移除对广告域 qzs.qq.com 的 dns-prefetch / preconnect（广告已关，避免无谓外联）",
    doc: "TAPTAP_SYNC.md"
  }
};


async function api(path) {
  const r = await fetch("https://api.github.com/" + path, {
    headers: { Authorization: `Bearer ${TOKEN}`, "User-Agent": "arcade-sync-check", Accept: "application/vnd.github+json" }
  });
  if (r.status === 404) return { notFound: true };
  if (!r.ok) throw new Error(`${r.status} ${path}: ${(await r.text()).slice(0, 160)}`);
  return r.json();
}
function md5(buf) { return createHash("md5").update(buf).digest("hex"); }
function localFiles(dir) {
  const out = [];
  const walk = (d) => {
    for (const n of readdirSync(d)) {
      if (IGNORE.has(n)) continue;
      const p = join(d, n);
      if (statSync(p).isDirectory()) walk(p);
      else out.push(relative(dir, p).split("\\").join("/"));
    }
  };
  walk(dir);
  return out.sort();
}

let drift = 0;
for (const m of MAPS) {
  const base = join(root, m.dir);
  console.log(`\n===== ${m.dir}  ↔  ${m.repo} =====`);
  const files = localFiles(base);
  // 一次拿全仓库树，避免逐文件请求
  const tree = await api(`repos/${m.repo}/git/trees/${m.ref}?recursive=1`);
  if (tree.notFound) { console.log("⚠ 源仓库不存在或无权限"); drift++; continue; }
  const byPath = new Map(tree.tree.filter(t => t.type === "blob").map(t => [t.path, t]));
  const missing = [], same = [], changed = [], unexpected = [], upstream = [];
  const sanctioned = [];
  for (const rel of files) {
    const t = byPath.get(rel);
    if (!t) { missing.push(rel); continue; }
    const local = md5(readFileSync(join(base, rel)));
    // 源仓库 blob 的 git sha 无法直接和 md5 比，取内容再算
    const blob = await api(`repos/${m.repo}/git/blobs/${t.sha}`);
    const remote = md5(Buffer.from(blob.content || "", "base64"));
    if (remote === local) { same.push(rel); continue; }

    const key = `${m.repo}:${rel}`;
    const s = SANCTIONED[key];
    if (!s) { changed.push(rel); continue; }
    const EMPTY_MD5 = "d41d8cd98f00b204e9800998ecf8427e";   // 空字符串的 md5
    if (s.arcade === EMPTY_MD5 || s.repo === EMPTY_MD5) {
      console.log(`   ‼ ${rel} 的登记值是空内容哈希（当初取回失败留下的），无法判定，请重新登记`);
      unexpected.push(rel + "（登记值无效）");
      continue;
    }
    if (local === s.arcade && remote === s.repo) {
      sanctioned.push({ rel, why: s.why });
    } else if (remote !== s.repo) {
      // 上游动过：需要把 arcade 侧的差异重新套用一遍
      upstream.push({ rel, why: s.why, doc: s.doc });
    } else {
      // arcade 侧被额外改过，超出登记的差异范围
      unexpected.push(rel);
    }
  }
  // 源仓库里存在、arcade 没收进来的文件（仅统计该目录下同层的）
  console.log(`一致 ${same.length} · 意外差异 ${changed.length + unexpected.length} · 已批准差异 ${sanctioned.length} · 上游待合并 ${upstream.length} · arcade 独有 ${missing.length}`);
  if (sanctioned.length) {
    console.log("ℹ 已批准差异（刻意不同，不算问题）：");
    for (const x of sanctioned) console.log(`   · ${x.rel} —— ${x.why}`);
  }
  if (upstream.length) {
    drift++;
    console.log("⚠ 上游已更新，登记过的差异需要重新套用：");
    for (const x of upstream) console.log(`   · ${x.rel} —— ${x.why}（详见 ${x.doc}）`);
  }
  if (unexpected.length) {
    drift++;
    console.log("⚠ arcade 侧改动超出登记范围：");
    for (const x of unexpected) console.log(`   · ${x}`);
  }
  if (changed.length) {
    drift++;
    console.log("⚠ 双向漂移——同一文件两边不同，提审前必须挑定真源：");
    for (const c of changed) console.log(`   · ${c}`);
  }
  if (missing.length) {
    console.log("ℹ 仅存在于 arcade（源仓库没有，属于本合集新增）：");
    for (const x of missing) console.log(`   · ${x}`);
  }
}
console.log(drift ? "\n存在漂移，先决定哪边是真源再打 TapTap 包。" : "\n无漂移：arcade 与源仓库内容一致。");
