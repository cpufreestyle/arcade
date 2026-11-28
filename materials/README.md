# TapTap 商店素材（实机截图）

由 `arcade/scripts/taptap/shoot.mjs` 自动采集，全部 **1440×2560**（720×1280 @dpr2），
与已过审的历史素材同规格。采集方式是通过 CDP 真实输入事件驱动游戏，非摆拍、非合成。

校验命令（两两差异，防「截图重复」驳回）：

```bash
node scripts/taptap/verify-shots.mjs http://127.0.0.1:8794 materials/starcore
node scripts/taptap/verify-shots.mjs http://127.0.0.1:8794 materials/match3
```

## starcore/ — 合成星核（app 889164）

| 文件 | 内容 | 校验 |
|---|---|---|
| `starcore-01-menu.png` | 主菜单（四种模式入口可见） | 与其余各图 mad ≥ 29 |
| `starcore-02-endless.png` | 无尽模式，真实合并 7 次，分数 2246，含连击与爆发飘字 | 视觉判定合格 |
| `starcore-03-burst.png` | 爆发瞬间，分数 4228，大范围特效 + 盘面仍有约 13 核心 | 视觉判定合格 |
| `starcore-04-timed.png` | 计时挑战，满盘 25 核心 + 连锁特效，分数 293 | 视觉判定合格 |
| `starcore-05-pause.png` | 暂停界面 | — |
| `starcore-06-shop.png` | 道具商店（闪电/炸弹/洗牌/提示 + 皮肤） | — |
| `starcore-07-achievements.png` | 成就墙 | — |
| `starcore-08-career.png` | 生涯统计 | — |

## match3/ — 糖果消消乐（app 909116）

| 文件 | 内容 |
|---|---|
| `match3-01-start.png` | 开始界面（经典/每日挑战/关卡地图等入口） |
| `match3-02-play.png` | 关卡 1 对局，算法求解连走 5 步后的真实盘面 |
| `match3-03-daily.png` | 每日挑战模式（顶部位移倒计时，分数 630） |
| `match3-04-pause.png` | 暂停界面 |
| `match3-05-levelmap.png` | 关卡地图 |
| `match3-07-quests.png` | 每日任务 |
| `match3-08-achievements.png` | 成就 |
| `match3-09-stats.png` | 生涯统计 |

注：`match3-06-checkin.png`（签到）未采集——该版本 DOM 中无 `checkin-btn` 入口，
需在设置或主界面另找触发点。

## 采集踩到的坑（已固化进 shoot.mjs）

1. **有头 Chrome 不能用 `fromSurface:false`**。你 starcore 那份脚本是按无头经验写的，
   在有头上会返回 18KB 的冻结空白帧。本机（Chrome 152 有头）要用默认参数才拿实时帧。
2. **点「开始游戏」后 `newGame()` 是异步的**。若在它跑完前 `setGrid()` 铺盘，会被随后的
   重开清空 → 截出来棋盘是空的（本次白拍了 8 张）。必须「开局 → 等 1.6s → 再铺盘」。
3. **爆发不要截晚**：高等级合并触发的「星核共鸣」会清空全场，晚截得到的是纯黑棋盘。
   合并后约 110ms 是特效最盛且盘面未清空的窗口。
4. **消消乐需要算法找合法走法**：随机点相邻对 40 次全部无效（分数一直 0）。
   颜色信息本身在 DOM 上（`.candy-red` + `data-row/col`），所以 `m3-solver.mjs` 直接读盘面求解。
5. **页面内 `new PointerEvent(...)` 不会被游戏接受**，必须用 CDP 的可信输入事件。

## 发现的产品问题

**国风主题不适合做商店素材**：实测该主题整盘对比度过低（暗暖底 + 暗淡糖果），
视觉判定为「像显示 Bug / 加了重滤镜，会伤转化率」。若要用它做宣传点，需先调亮配色。
