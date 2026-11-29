# 糖果消消乐 · TapTap 商店素材（实际提交版）

对应 TapTap 应用 `909116`（糖果消消乐 / Android·iOS）。本轮整改后提交审核的素材。

| 文件 | 尺寸 | 对应后台槽位 | 平台审核要求（实测） |
|---|---|---|---|
| `promo-16x9-v1.png` | 1920×1080 | 游戏素材 → 宣传图（16:9） | **除游戏名外不得有任何文字**；标题需艺术化设计。旧图含「轻松三消 · 国风古韵」「CANDY MATCH」等 → 已废弃 |
| `icon-1024-square.png` | 1024×1024 | 基础信息 → 游戏图标 | **必须是四角 90° 直角的无透明原图**，系统自动加圆角遮罩；旧图自带圆角 → 被驳回 |

截图（`materials/match3/`，1440×2560）要求 3–10 张且**内容互不重复**——平台预审会逐张比对，
上一版就是因「第 2 张与第 6 张完全重复」被判不合格。本目录外的截图请用
`scripts/taptap/shoot.mjs` 重拍并用 `scripts/taptap/verify-shots.mjs` 做像素级去重校验。

## 重新生成

```bash
node scripts/taptap/gen-covers.mjs        # 输出到 materials/starcore/
```

配色/形状取自 `games/match3/style.css` 的 `.candy-*` 类。
