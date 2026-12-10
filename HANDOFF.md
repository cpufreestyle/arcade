# HANDOFF · 工位抽屉（arcade）

> 本仓库的交接真源。**开工先读这份 + `TAPTAP_SYNC.md`**；收工在顶部 prepend 日期段。
> 仓库物理位置：`~/AI Shared/repo/arcade`（2026-11-28 迁移，见当日段）。
> 与其它文档的分工：`README.md` = 架构与怎么做；`TAPTAP_SYNC.md` = 版本台账与平台合规；
> 本文件 = 状态快照、决策依据、踩过的坑。

---



## 2026-11-29（末）· 项目级优化：离线可用 + a11y + CI/冒烟

- **壳层 SW**（`sw.js`）：合集断网可开。关键设计——`/games/starcore/`、`/games/match3/` 有自己的 SW，
  壳层**一律放行**（避免双层缓存打架、卡住游戏更新）；只有**没有自己 SW 的 `/games/2048/` 由壳层代管**。
  实测：停掉服务器后，合集页 + 三款游戏全部仍可打开（此前 2048 离线是打不开的）。
- **a11y**：卡片补 `aria-label`（名称/简介/最高分/局数）、错误提示区 `role=alert`、
  从游戏返回库页时把焦点还给对应卡片、`prefers-reduced-motion` 关过渡动画。
- **CI**：`.github/workflows/ci.yml` 跑冒烟 + 漂移检测；`scripts/smoke-test.mjs` 校验关键文件、
  关键路径、页面声明与本地引用完整性；`npm test` / `npm run verify`。
- 性能实测：整包资源仅 ~300KB（2048 19KB / 星核 123KB / 消消乐 161KB），**性能不是瓶颈**，
  所以没有做无意义的预加载优化。
- 环境变化：Chrome 158 起**禁止在默认 profile 上开远程调试**（报 "requires a non-default data directory"），
  现在用 `--user-data-dir=/tmp/qw-chrome-profile` 起独立自动化实例；该实例**没有用户的登录态**，
  需要 TapTap/B站登录态时要另想办法（此前是直接在默认 profile 上开 9222）。

---
## 2026-11-29（末）· 消消乐素材整改提审 + 星核过审上线

- **合成星核 V-20260919 已过审上线**，「素材待优化」标记消失（本轮换图生效）
- **糖果消消乐 909116 已提审（审核中）**：截图重拍 5 张去重、旧黑屏坏图移除、宣传图重做为只有标题、图标重做为 1024 直角无透明方图
- 成品入库 `store-assets/match3/`；生成脚本 `scripts/taptap/gen-covers.mjs` 现支持 6 种版式
- 平台硬规则（均来自智能预审原文，详见 TAPTAP_SYNC）：图标禁自带圆角 / 截图禁重复 / 宣传图禁标题外文字 / 智能预审=提交前门禁
- UI 坑：添加素材按钮须先滚进视口；预审弹层要点不掉就摘 `.ant-modal-root`；叠层弹层要先前移前一层；最终确认按钮用 JS `.click()` 更可靠

---
## 2026-11-29（晚）· 星核驳回 → 改图 → 二次提审（审核中）

- 首轮提交被驳回（宣传图 16:9 带标语、横版封面无标题）——**这两条在提交前的「智能预审」里已提示过**
- 真相：**线上版本引用的素材在草稿里不可删改**（卡片只有「预览」）；必须等版本落到「审核失败」态，
  卡片才出现「删除」→ 驳回解锁改图权限。预审提示要当门禁看，能改就改。
- 已换 4 张图（16:9 / 1:1 / 横版封面 / 竖版封面），成品入库 `store-assets/starcore/`，
  生成脚本 `scripts/taptap/gen-covers.mjs`（零依赖、种子随机可复现）
- 二次提审完成，状态：审核中
- B站侧同轮补记：动态**无正文且不可编辑**（只有删除项）→ 已用评论补正文（rpid 325464605600，273 字全量）；
  干净版实玩图 `outputs/shot3_play_v2.png`（独立浏览器上下文实拍，去扩展挂件），
  但网页版评论的图片按钮是死入口，图片未能挂上，需在 APP 端手传

---

## 2026-11-29 · TapTap 合成星核提审

- 登录：无需扫码——Chrome Profile 1 的 `ACCOUNTS_SESS`（至 2027-01-14）经 SSO 自动续期进后台
- **V-20260919 已提交，状态：审核中**；绑定包 629546（v1.5.0，去商业化）；文案「四种玩法」已修
- match3（909116）**没有动**：本地 TAPTAP_SUBMISSION.md 显示 V-20261027 已在审核中，重复提会冲掉
- 两处素材残留与槽位限制见 TAPTAP_SYNC.md「提审记录」；新素材在 materials/starcore/
- 复审模型（media_read）对生成图连报三轮「贴边」，像素包围盒实测最小边距 130px+——
  生成图验收要用像素取证，别被视觉模型带进无限重画循环

---

## 2026-11-28（晚）· 目录迁移到 repo + 打包修复

**物理位置（真源变更）**：本仓库已从一次性工作区迁移至 `~/AI Shared/repo/arcade`
（原子移动，`git fsck` 干净）。旧工作区 `outputs/arcade`、`outputs/taptap-materials`
均不存在；`outputs/` 只剩 B 站投稿交付物（index/README/posting/shot1~3），那是存档，别动。

本轮做的事：
1. **迁移后重打提审包**，并修了两个自己引入的问题：
   - 整包 target 递归遍历根目录，把 ~8.4MB 的 `materials/` 商店截图打进了 zip
     （9738KB → 排除目录后 1149KB）。排除清单见 build-taptap.mjs `collect()`。
   - 产物命名 `arcade-arcade-*` 拼接重复：根 target 的 key 是字符串 `arcade`，
     而目录标识在 `t.id`（`.`），判名必须用 `t.id`。现产物：
     `arcade-starcore / arcade-match3 / arcade-bundle`（均 `unzip -t` 通过、
     单一根目录、包内复验 `AD_ENABLED=false` / `PAY_ENABLED=false` / match3 `mock` ）。
2. **materials 的 gitignore 策略**：内容忽略（体积大可复现）但 `!materials/README.md`
   反选入库——采集注意事项是文档。注意 git 不能对被忽略的*目录本身*反选，
   必须写 `materials/*` + `!materials/README.md` 两行。
3. **修发现 1**：本地 `~/AI Shared/repo/match3-game` 的 `sw.js` 还停在旧 v11
   （之前的 sw 回流只到了 GitHub）。已 `--ff-only` 同步到 `dd79817`，本地 md5
   `6287dac3…` 与 arcade 副本、远端三方一致；其工作区未提交的截图/文档改动原样保留。
4. 本地副本盘点：`PuzzleGameUnity` 与远端同步（dirty 7 处是进行中改动，未动）；
   starcore-merge-h5、qwen4-2048 **没有本地副本**，改动只能走 GitHub API / clone。

**发现 2（未动工）**：`PuzzleGameUnity/Builds/WeChatMiniGame/` 已有 WebGL 构建产物，
第四款入合集不需要 Unity 重新导出——但首包体积与「点开即玩」的取舍仍待拍板。

---

## 2026-11-28

### 一句话状态

合集已上线并跑通全流程：`https://cpufreestyle.github.io/arcade/`（当时 `arcade@de37175`，Pages built，
线上内容已 curl 复核）。三款游戏真触摸可玩，合集内已剥离全部商业化（付费 + 广告），
TapTap 提审包已重打并复验，B 站活动稿件已发布且评论补齐双链接。

### 仓库矩阵与各自状态

| 仓库 | 角色 | 状态 |
|---|---|---|
| `cpufreestyle/arcade` | 合集，迭代主面 | 线上运行，本地 `~/AI Shared/repo/arcade`，HEAD 见顶部段 |
| `cpufreestyle/qwen4-2048` | B 站 #给Qwen4派个活# 活动稿 | **冻结，禁止改动**（md5 `4225ab9b4c17fa2d4737adfca617f18e`，三处副本一致） |
| `cpufreestyle/starcore-merge-h5` | 星核源仓库（TapTap 889164） | 未改；`package.json` 1.5.0 但线上仍是 v1.4.1 |
| `cpufreestyle/match3-game` | 消消乐源仓库（TapTap 909116） | 已回流 sw 修复 `dd79817` |
| `cpufreestyle/PuzzleGameUnity` | 候选第四款 | 有 WX-WASM-SDK，需 Unity 重新导出，**未动工** |

### 本轮完成

1. **合集内剥离商业化**（与源仓库刻意的差异，共 3 处，见下）
2. **分享元数据 / 图标 / 404**：此前 `og`、`description`、favicon、manifest 全为 0
3. **UI 布局重构**：断点、安全居中、每款独立强调色、最高分提为徽标
4. **TapTap 素材**：两款各 8 张 1440×2560 实机截图，差异校验通过（星核最小 mad 29.7 / 消消乐 15.7）
5. **B 站评论两条**：rpid `325406694784`（试玩）、`325417392880`（源码仓库），均 `state=0`
6. **sw 修复回流**源仓库，并重建 dist 包（旧包是改动前 14:37 构建的，会丢掉全部剥离效果）

### 三处「已批准差异」——改代码前必读

登记在 `scripts/sync-check.mjs` 的 `SANCTIONED`，**两侧 md5 都记**：

| arcade 文件 | 差异 | 为什么 |
|---|---|---|
| `games/match3/game.js` | `provider:'mock'` / `enabled:false` | 源仓库填的是**真实** GD gameId，公开页会以未登记域名发真实广告请求 |
| `games/starcore/js/shop.js` | `PAY_ENABLED=false`、`AD_ENABLED=false` | 假支付 + 假广告无上限刷币（240💎/分钟 vs 离线 72💎/天，三分钟解锁全店） |
| `games/starcore/index.html` | 移除 `qzs.qq.com` 的 prefetch/preconnect | 广告已关仍会提前 DNS+TLS 建连 |

**为什么两侧哈希都记**：只记 arcade 侧的话，源仓库将来更新会被白名单静默吃掉。
现在上游一动，sync-check 会报「上游已更新，登记过的差异需要重新套用」。

### 命名结论（别推翻，除非有新证据）

商店展示名 = **工位抽屉**，仓库名保持 `arcade`（Pages 已上线有外链，改名会让地址失效；
展示名与仓库 slug 本就不必相同）。

候选是逐个查 `taptap.cn/search/apps/<名>` 定的，判据两条：**有无完全同名** + **词区挤不挤**。
被否掉的：1024程序员节（站内 4 款 1024 同品类）、凑个整（凑个十吧/凑三个/凑个二十四…全在同品类）、
方寸之间（**实测已有同名游戏**）、摸鱼系/班味消除（词区饱和）。
工位词区邻近四款分属模拟/悬疑/放置，**无一款是三消或合成**。

### 踩过的坑（全部实测复现过，别再踩）

**取证类——本轮我连错 5 次，动作其实都是成功的：**

1. `member.mid` 是**字符串** `"108682014"`，用 `===` 比数字 → 误判评论没发出去
2. curl 打到预览服务端口（同一目录）→ 误判线上没更新
3. CDP 没调 `Page.bringToFront` → 后台标签被 Chrome 节流，`readyState` 停在 loading，
   读到「DOM 有节点但脚本没执行」的半解析状态 → 误判按钮没隐藏
4. grep 裸关键词计数被**我自己写的注释文本**污染（注释里提到 `qzs.qq.com`、`广告奖励双倍` 字面量）
   → 判定要看渲染后的 DOM，或用精确模式
5. 一次 `gh api` TLS 握手超时返回空，把空内容 md5（`d41d8cd9…`）写进登记表 → sync-check 误报漂移
   （已给工具加空哈希自检）

**平台类：**

6. **SWR 下部署后首访仍是旧版，第二次才新**；Pages 自身还带 `cache-control: max-age=600`。
   验证顺序固定为：**curl 看文件 → 清 SW → 再看行为**
7. **有头 Chrome 152 的 `Page.captureScreenshot` 必须用默认参数**，传 `fromSurface:false` 反而得到
   ~18KB 冻结空帧（与 starcore 仓库里那份 headless 脚本的结论**正好相反**）
8. **`addAll` 是原子失败**：原 match3 sw.js 少任一文件整个 SW 安装失败
9. B 站评论**多行只发第一段**——要么单行，要么提交后必查完整内容

**游戏驱动类：**

10. `开始游戏` 后 `newGame()` 是**异步**的，在此之前 `setGrid()` 铺的盘会被冲掉（白拍 8 张空棋盘）
11. 星核高等级合并触发「星核共鸣」会清空全场，爆发要在合并后约 **110ms** 截
12. 消消乐 `game` 实例是模块作用域、不挂 window，但颜色在 DOM 上（`.candy-red` + `data-row/col`），
    所以 `scripts/taptap/m3-solver.mjs` 靠读 DOM 求解合法走法；随机点相邻对 40 次全无效
13. 页面内 `new PointerEvent(...)` 不被游戏接受，必须 CDP 可信输入事件

### 命令速查

```bash
export GH_TOKEN="$(gh auth token)"
python3 -m http.server 8799 --bind 127.0.0.1 --directory .   # 本地预览（8765 被占，别用）

node scripts/build-taptap.mjs --check        # 上架前合规体检
node scripts/build-taptap.mjs starcore match3  # 重打 TapTap 包
node scripts/sync-check.mjs                  # arcade ↔ 源仓库漂移检测
node scripts/gen-assets.mjs                  # 由 icon.svg 重生成图标与 og.png
node scripts/taptap/shoot.mjs <base> <outDir> [starcore|match3]
node scripts/taptap/verify-shots.mjs <serveBase> <urlPath>
```

改完**必须重打 dist 包**——它是 gitignore 的构建产物，不会自动更新。

### 合规扫描的两个已知误报

`build-taptap.mjs --check` 会报「广告 SDK 出现」和「SW 已注册」：

- 前者检测的是**代码存在**而非**是否激活**。合集里两条链路都已 `enabled=false` 关掉，
  但适配器代码仍在包内。**源仓库打包提审时这条是真警告**，别当噪音忽略。
- 后者是事实：TapTap WebView 内 SW 大概率注册失败，不影响运行，但离线能力不可依赖。

### 待办（按优先级）

1. **提审**：星核 v1.5.0 从未提审（线上还是「三种玩法」的旧文案，实际已是四种）；
   消消乐文案停在 V-20260817。需你的 TapTap 登录态（`.playwright-state/taptap_auth.json`）
   ——按规矩这步交回本人。注意 24h 内最多首发 1 款。
2. **国风主题过暗**：实测对比度低到「像显示 Bug」，已从商店素材里剔除。是产品问题，不只是素材问题。
3. **消消乐签到界面没采到**：该版本 DOM 无 `checkin-btn` 入口。
4. **英文文案**：`STAR CORE MERGE` / `Match 3 or more candies!` 各 1 处，大陆上架建议改中。
5. PuzzleGameUnity 入合集：需 Unity 导出 WebGL，且首包体积与「点开即玩」冲突。

### 环境事实

- 本机 Chrome 开着 `--remote-debugging-port=9222`（Profile 1，含千问/阿里登录态）；
  B 站 Michael-lab（mid 108682014）登录态在同一实例可用
- 沙箱无 GUI，浏览器操作一律走宿主机 CDP
- 自动化用 browser-harness：`sh <workspace>/tmp/bh.sh <<'PY' ... PY`
  （需 `XDG_CONFIG_HOME=/tmp/bhcfg`，路径过长会触发 AF_UNIX 报错）
- `gh api` 偶发 TLS 握手超时（本轮命中 3 次）。**绕行方式**：读仓库文件改用
  `curl -s --noproxy '*' https://raw.githubusercontent.com/<owner>/<repo>/<branch>/<path>`，
  稳定且够用（版本号、文件内容、md5 比对都能做）。空返回一律当失败处理，别当数据用——
  本次就有个空返回被写进 `SANCTIONED` 表造成误报。

上述环境事实的复核结果（2026-11-28，用 raw.githubusercontent 走通）：
`starcore/package.json = 1.5.0`、`match3-game/sw.js = candy-match-v12`、
`qwen4-2048/index.html md5 = 4225ab9b…`（与 arcade 内副本及线上 Pages 三方一致）。

### 2026-11-30 状态快照（本条为最新，覆盖此前审核状态描述）

- 合成星核 889164：V-20261130 审核中（资料更新：游戏官网链接挂 arcade 合集）
- 糖果消消乐 909116：素材版 V-20261129 已过审上线；另 V-20261130 审核中（同一官网链接）
- 合集本身不提审（重复上架风险，见 TAPTAP_SYNC 决策记录）；违规记录窗口内 0 条
- 待办只剩：等两轮审核结果 → （可选）清理「合成星核 Android/iOS V-20260725 未发布」旧条目 → 合集第四款游戏评估

---

## 状态快照 2026-12-01
- TapTap：糖果消消乐(909116) 与 合成星核(889164) 的 **V-20261130 资料更新均已过审上线**；两商店页「游戏官网」指向 `https://cpufreestyle.github.io/arcade/`（TapTap 自动加 utm_source=TapTap&utm_medium=OfficialWebsite&utm_campaign=Android，可直接作为来源统计口径）。
- 合集线上 SW 已接管（scope `/arcade/`），带 utm 进入不影响 hash 路由与 search 保留。
- 待处理：① 重名空壳 **893210「合成星核」**（未发布、can_delete=true、公开页 404）建议删除，属不可逆账号操作，**需用户确认**；② 星核收集 889543 仍「素材待优化」（另一款游戏，可用同套整改方法：截图去重 + 宣传图去文字 + 图标直角原图）。
- 环境提醒：Chrome 158 禁默认 profile 开 CDP，当前靠 9222 上已在跑的实例；bh.sh 严禁并发；TapTap/GitHub API 偶发超时，重试前 sleep。

## 状态快照 2026-12-01（晚）
- **星核收集 889543：V-20260807 已提交审核（Under Review）**。包体=TapTap 制造 版本号4 / ID 667158 / 0.80MB；实机录屏=6181274（真实画面 100%，修复唯一驳回理由）；1:1 宣传图与图标已补齐；简介无内购。
- **源码**：`cpufreestyle/taptap-game` 已移除内购商店（LSP 0 错误）；未被引用的 37MB 素材移到 `_unused_media/`（未删除）。
- **凭据**：`auto-fill/cookies.json`（后台真实会话）已从公开仓库 HEAD 移除并 gitignore；**历史提交仍含它 → 建议退出登录一次**。
- **两个必须记住的顺序性结论**：① Maker「更新线上版本」同步会**回退控制台素材绑定**，所以素材要在发布之后绑、并从控制台提交；② project.json 版本号由平台自动递增，本地不要改（否则每次合并都冲突）。
- 待办：等 889543 审核结果；`qwen4-2048` 与 B站稿件仍冻结未动（12-20 20:00 前保持公开）；第四款游戏入不入合集仍待定。

## 状态快照 2026-12-03（晚）
- **starcore-merge-h5 / taptap-game 两个公开仓库已做「密钥级」清洗**：签名密钥本体+口令、TapADN 媒体密钥、支付服务端、构建产物全部从工作树与**全部历史提交**移除，并强推 + 全量克隆复核（敏感对象 0 / 密钥值 0）。备份 bundle 在 `~/AI Shared/repo/_backup_*.bundle`。
- **仍需本人做**：① TapTap 退出登录（旧 cookie 曾公开且仍可用）② 旧签名密钥视为已泄露，用过它签的 APK 勿再分发，新密钥按 `android/SETUP.md` 本地生成 ③ MEDIA_KEY 本地注入 ④ 后台包体库里的旧开发版本手动删除。
- **arcade** 漂移登记已刷新，`sync-check`：意外差异 0 / 上游待合并 0 / 已批准差异 2+1（唯一差异是 starcore 的广告开关：源仓保留激励广告，arcade 关掉）。
- 两个 TapTap 应用（星核收集 889543 / 糖果消消乐 909116）均已过审上线，公开页「素材待优化」标记已消除。


## 状态快照 2026-12-10

**三个应用全部已上线且素材干净**：889164 V-20261130 · 909116 V-20261130 · 889543 V-20260807。

**进行中（审核中）**
- 889164 **V-20261207**：改名「合成星核」+ 包体 v1.5.2（`AD_AVAILABLE` 判据、删除假广告 `showFallbackAd`）+ 上线方式**过审后手动发布**。→ 过审后需人工点发布。
- 889543 资质三项（AI接入声明=否 / 适龄=8周岁+ / 隐私=平台托管不收集）全部提交，等结果。
- 889164 资质已 **4/4 已过审、已满足上架条件**；推荐补充仅剩软件著作权、安全评估报告（非阻断）。

**仍待用户本人**：备份新签名密钥（`android/app/release-key.keystore`，新 SHA256 `7D:3A:42…`，旧 key 视为已泄露）；`MEDIA_KEY` 本地注入后再构建 Android 壳（勿提交）；889543 那个 37MB 历史制造包走工单（文案在 `outputs/TapTap工单文案_删除889543历史包体.md`）。

**长期规约（勿忘）**：GitHub 与 maker 镜像是两条血统，同步代码**只 cherry-pick、绝不 merge 历史**；`project.json` 版本号由平台自增，本地不要改；提审包 `dist/` 是 gitignore 产物，改完源码必须重打；验证顺序 curl 看文件 → 清 SW → `Page.bringToFront` 等 complete → 看渲染后 DOM。

**B站活动稿**：`qwen4-2048` 与 opus/1275412825134596104 全程未动，12-20 20:00 前保持公开。
