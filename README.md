# 工位抽屉 · 摸鱼小游戏合集

> **交接先读 [HANDOFF.md](HANDOFF.md)**（状态快照、命名与差异的决策依据、踩过的坑）。
> 平台合规与版本台账见 [TAPTAP_SYNC.md](TAPTAP_SYNC.md)。

> 商店展示名「工位抽屉」（已查 TapTap 站内无同名、且词区内无同类消除/合成游戏）。
> 仓库名保留 `arcade`——Pages 已上线且有外链，展示名与仓库名无需一致。

把三款单页小游戏合并在同一个仓库里持续迭代：

| 游戏 | 路径 | 玩法 | 来源 |
|---|---|---|---|
| 2048 · 深色版 | [`games/2048/`](games/2048/) | 数字合成，方向键 / WASD / 触屏滑动，支持撤销一步 | 由 **Qwen4-Max** 单次生成，未手动改过一行 |
| 合成星核 | [`games/starcore/`](games/starcore/) | 点击相邻同色核心合成星核，含金币 / 商店 / 皮肤 | `starcore-merge-h5` |
| 糖果消消乐 | [`games/match3/`](games/match3/) | 三消闯关，含关卡 / 任务 / 特殊糖 / 成就 | `match3-game` |

在线试玩：**https://cpufreestyle.github.io/arcade/**

每款游戏同时保留独立入口，可单独分享或单独迭代：
`/arcade/games/2048/` · `/arcade/games/starcore/` · `/arcade/games/match3/`

## 架构

根目录 `index.html` 是**零依赖单文件**的启动器（游戏库 + 路由 + 统计），
三款游戏各自放在 `games/<id>/` 下，通过 `<iframe>` 加载。

用 iframe 而不是把三份代码合并成一个文件，是因为这三款游戏各自有独立的
全局变量、DOM id、`requestAnimationFrame` 主循环和 Service Worker。
合并在一个作用域内会让命名冲突和定时器互相打架，且每改一处都要重新回归全部游戏；
隔离之后每款都可以独立替换、独立迭代，启动器不需要跟着改。

路由用 hash（`#/` 游戏库，`#/play/<id>` 游玩），纯静态托管不需要任何 rewrite 规则。

### 存档隔离

三款游戏的 `localStorage` 命名空间互不重叠，因此同域名部署不会互相覆盖存档：

- 2048 → `dark2048_*`
- 合成星核 → `starcore_*`
- 糖果消消乐 → `candyMatch_*`
- 合集自身 → `arcade_hub_v1`（记录最高分展示、局数、最近游玩）

新增游戏时请沿用「一个游戏一个前缀」的规则。

## 迭代方式

改任何文件都不会被 Service Worker 卡住——`match3/sw.js` 原先是「缓存优先 + 硬编码
`CACHE_NAME`，每次改完必须手动递增版本号」，已重写为与 starcore 一致的
「HTML 网络优先 + 静态资源 stale-while-revalidate」，保存后刷新即是新版。

本地预览：

```bash
python3 -m http.server 8792 --bind 127.0.0.1 --directory .
# 打开 http://127.0.0.1:8792/
```

### 新增一款游戏

1. 把游戏文件放进 `games/<新id>/`，确保它是**独立可访问**的（有自己的 `index.html`）。
2. 在根 `index.html` 的 `GAMES` 数组里加一项：

   ```js
   { id:"xxx", name:"游戏名", icon:"🎮",
     desc:"一句话玩法说明。",
     src:"games/xxx/index.html", scoreKeys:["xxx_best"] }   // 该游戏存最高分的 key
   ```

3. 若该游戏带 Service Worker，确认它用相对路径注册（`register('sw.js')`），
   这样作用域会自动收敛在 `/games/xxx/` 内，不与其他游戏冲突。

## 界面要点

- 断点：手机 1 列 / ≥620px 2 列 / ≥1000px 3 列（容器放宽到 1180，避免三列时每张过窄）
- 库页用 `margin:auto 0` 做**安全居中**：内容不足时垂直居中消除桌面大片空白，
  内容超高时自动退回顶部对齐——比 `justify-content:center` 可靠，后者在溢出时
  会把顶部推出可滚动区域，用户够不到最上面那张卡。
  实测 320×420 下 `scrollable=true / innerTop=18`（顶部对齐），1440×900 下上下间隙 239/241。
- 每款游戏有自己的强调色（蓝/金/品红），同时作用于图标底色、最高分数字与悬停描边，
  让三张卡片既统一又可区分
- 最高分从脚注提到右侧徽标（游戏合集的核心驱动数据）；无记录时显示「暂无」并用
  低饱和灰色，避免一条孤零零的「—」被误读成渲染缺陷或被当成很小的分数
- 局数、最近游玩属次要信息，压到一行小字
- 悬停抬升只作用于 `@media(hover:hover)` 的真鼠标设备，触屏不会出现残留 hover 态
- `/games/...` 直达路径收进「关于」`<details>`，玩家看不到技术细节，开发者仍能找到

## 站点资源

图标与社交分享图都从 `assets/icon.svg` 生成，不手放二进制文件：

```bash
node scripts/gen-assets.mjs      # 产出 icon-192/512.png、apple-touch-icon.png、og.png
```

`og.png`（1200×630）供微信/QQ/B站/Telegram 等抓取分享卡片；
`meta` 里的 `og:image` 必须是**绝对 https 地址**，相对路径爬虫抓不到。

## TapTap 同步

合成星核、糖果消消乐两款同时上架 TapTap，本仓库是它们的迭代面。
同步规则、各款线上版本状态、合规风险清单见 **[TAPTAP_SYNC.md](TAPTAP_SYNC.md)**。

```bash
export GH_TOKEN="$(gh auth token)"
node scripts/build-taptap.mjs --check           # 上架前合规体检
node scripts/build-taptap.mjs starcore match3   # 产出 dist/taptap/*.zip
node scripts/sync-check.mjs                     # arcade ↔ 源仓库 逐文件漂移检测
```

## 已验证项

在 320×568 / 393×852 / 430×932 / 1280×800 四档视口、真触摸事件模拟下：

- 三款游戏均可从游戏库进入、退出，退出后 iframe 被卸载（动画与音频停止）
- 2048：触屏滑动、键盘方向键、撤销（分数正确回退且最高分保留）全部生效
- 合成星核：进入无尽模式后 canvas 逐帧变化，物理循环正常
- 糖果消消乐：真实触摸交换糖果得分生效（关卡 1，步数 30→29）
- 全部可点击目标 ≥44×44px；四档视口均无横向溢出
- 合集代码自身零 JS 异常

## 离线与自动化（2026-11-29 新增）

- **壳层 Service Worker**（`sw.js`）：缓存合集壳（HTML / 图标 / OG 图 / manifest），
  断网也能打开合集；导航走 network-first（线上更新及时生效），静态资源走 stale-while-revalidate。
  - `sw.js` **不碰** `/games/starcore/`、`/games/match3/`——它们各有独立作用域的 SW；
  - 但**代管 `/games/2048/`**（这款没有自己的 SW，否则断网就打不开）。
  - 实测：服务器完全下线时，合集页与三款游戏均可打开。
- **冒烟测试**：`node scripts/smoke-test.mjs`（或 `npm test`）——校验关键文件齐全、
  关键路径可访问、页面声明与资源一致、index.html 的本地引用无缺失。可传地址测线上：`node scripts/smoke-test.mjs https://cpufreestyle.github.io/arcade/`。
- **CI**（`.github/workflows/ci.yml`）：push / PR 自动跑冒烟 + 漂移检测（`scripts/sync-check.mjs`，
  用仓库自带的 `GITHUB_TOKEN` 读源仓库）。
- 本地全量校验：`npm run verify`（冒烟 + 漂移检测，需 `GH_TOKEN`）。
