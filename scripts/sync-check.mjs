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
  const missing = [], same = [];
  const changed = [];
  for (const rel of files) {
    const t = byPath.get(rel);
    if (!t) { missing.push(rel); continue; }
    const local = md5(readFileSync(join(base, rel)));
    // 源仓库 blob 的 git sha 无法直接和 md5 比，取内容再算
    const blob = await api(`repos/${m.repo}/git/blobs/${t.sha}`);
    const remote = md5(Buffer.from(blob.content || "", "base64"));
    (remote === local ? same : changed).push(rel);
  }
  // 源仓库里存在、arcade 没收进来的文件（仅统计该目录下同层的）
  console.log(`一致 ${same.length} · 有差异 ${changed.length} · arcade 独有 ${missing.length}`);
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
