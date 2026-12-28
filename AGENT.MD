# AGENT.MD

给在本仓库工作的 AI 编码助手（和人）看的说明。

## 项目

手绘风黄金矿工网页游戏（暗夜版）：月夜星空下，从三位矿工里选一位，借着提灯放钩挖金子。电脑和手机浏览器都能玩。原生 JavaScript + Canvas 2D，**零依赖、无构建、无图片和音频文件**：画面由代码绘制，声音由 WebAudio 合成。界面文字为简体中文。

## 运行与测试

- 玩：双击 `index.html`，或 `python -m http.server 8123 --bind 127.0.0.1` 后打开 <http://localhost:8123>。
- 测试：在根目录运行 `node --test`（需 Node 18+，无需安装依赖）。
- Claude 桌面端预览：`.claude/launch.json` 中的 `game`。

## 文件

| 文件 | 职责 |
| --- | --- |
| `index.html` / `style.css` | 画布、脚本加载、基础样式 |
| `js/config.js` | **所有数值**：速度、物品、角色特性、商店、关卡目标与物品数量 |
| `js/core.js` | 游戏规则与状态机（`GM.Game`）、关卡生成 |
| `js/sprites.js` | 手绘画笔 `Pen`，以及用它画的矿物、角色、图标和背景 |
| `js/audio.js` | 音效 `SFX` 与背景音乐 |
| `js/render.js` | 场景、特效、HUD、首页、选人页、弹窗、按钮命中区域 |
| `js/main.js` | 输入、横竖屏布局、固定步长主循环、事件分发、本地存储 |
| `tests/core.test.js` | 规则测试，含检验难度的机器人 |

## 必须遵守的约束

1. **保持 `file://` 可直接打开**：用普通 `<script>`，不要改成 ES module，不要用 `fetch` 读本地文件，不引入 CDN。模块都挂在全局 `GM` 上，`index.html` 里的加载顺序有依赖。
2. **`core.js` 不碰 DOM、Canvas、音频**，它要能在 Node 里跑。需要画面或声音反馈时调用 `this.emit(type, data)`，由 `main.js` 分发给 `GM.view.onEvent` 和 `GM.audio.play`。
3. **影响规则的随机数用 `this.rng`**，保证同一种子可复现；`Math.random()` 只用于新局种子和纯视觉特效。
4. **数值改 `config.js`**，不要散落在逻辑里。
5. **手绘感**：素材用 `sprites.js` 的 `Pen`（`shape` / `ell` / `line` / `limb`）画，自带抖动墨线和蜡笔纹；用 `sprite()` 缓存成 3 帧轮播，形成线条「呼吸」的效果。不要每帧现场画复杂图形，手机会卡。文字统一走 `text()`（逐字微歪），纸面上的深色字传 `ink: true`。
6. **夜景配色**：天空、植被、泥土用低饱和的蓝紫暗色，暖色留给提灯、金子和界面。发光用 `makeGlow()` + `glow()`，不用 `shadowBlur`。新物品要在最深的土层上也看得清。
7. **手机优先可玩**：每个操作都要有触屏按钮，不能只有快捷键；按钮高度至少约 15 逻辑像素，`button()` 会把命中区再外扩一圈；文字不小于 7。点击坐标必须经过 `main.js` 的 `toGame()`，因为竖屏时画布转了 90°。
8. 尊重系统的「减少动态效果」设置（`render.js` 的 `calm`）。

## 关键机制

状态流转：

```
title → select → ready → play ⇄ pause（可回 title）
                          ├─ 达标 → clear → shop → ready（下一关）
                          └─ 未达标 → over → ready（同一角色再来）或 select（换矿工）
```

- 坐标和字号的单位都是逻辑像素（320×200），画布变换统一放大 4 倍。
- 竖屏手机上 `layout()` 会把画布转 90° 铺满，玩家把手机横过来看。只在触屏（`pointer: coarse`）且宽度小于 700 时转；电脑窄窗口保持正向。
- 钩子 `hook.mode`：`swing` → `extend` → `retract` → `swing`。只有 `retract` 且钩着东西时能用炸药。
- 角色特性由 `GM.HEROES` 的字段驱动，`core.js` 不按角色 id 写分支：

  | 角色 | 特性 | 规则 |
  | --- | --- | --- |
  | 金子童（黑色侧梳短发、浓直眉、细长眼、深色连帽衫） | 天生神力 | `rockSpeed`：拉石头的速度 ×2.5 |
  | 魏宇菲（深棕带暖光的大波浪长发、珍珠耳钉、米白针织衫、金元宝） | 财神附体 | `gemMul`：宝石（钻石、钻石鼹鼠）价值 ×3，可与抛光剂相乘 |
  | Freya（会爬的女宝宝） | 天使祝福 | `goldMul` / `gemMul`：黄金和宝石 ×2；`rockLoss`：拉到石头会哭，小石头扣 200、大石头扣 500，中间按半径插值，最多扣到 0 |

- 宝石（内部类型 `diamond` / `moleGem`）按角色换外观，由 `hero.gem` 指定：金子童是游戏机 `console`，魏宇菲是奢侈品包包 `handbag`（不画品牌标志），Freya 是奶瓶 `bottle`。价值、重量和碰撞不变；界面上统称「宝贝」。
- 三个角色的形象都由用户指定，改画时保留括号里的特征，不要擅自换发型、发色或服装。
- Freya 钩到石头后用炸药炸掉就不扣钱；石头书对该角色无用，商店里不可购买。
- 回收速度 = `RETRACT_SPEED / weight`，大力水再乘 `STRENGTH_MUL`，石头再乘角色的 `rockSpeed`，不超过空钩速度。
- `goalFor(n)` 是累计目标；商店花费会减少 `money`，因此也会影响下一关能否达标。
- 商店增益先进入 `nextBuffs`，下一关开始时变为 `buffs`，只生效一关。例外：炸药一直保留；神秘袋开出的大力水当关立即生效。
- 时间到时还没拉回来的东西不计钱。
- 规则按 1/60 秒固定步长更新，与屏幕刷新率无关；窗口失焦自动暂停。
- `localStorage`：`goldminer.best`（最高纪录）、`goldminer.muted`（静音）、`goldminer.hero`（上次选的角色）。读写都要包 `try/catch`。

## 常见改动

- **加物品**：`config.js` 的 `ITEMS` 加定义，`composition` 加数量 → `sprites.js` 的 `ICONS` 加同名画法 → 特殊效果写在 `core.js` 的 `collect()`。
- **加商店道具**：`SHOP` 加一项 → `ICONS` 加同 `id` 的图标 → 在 `core.js` 读取 `this.buffs.<id>`。商店面板按 5 件排版，超过要改 `drawShop()`，并扩展 `main.js` 的数字键。
- **加音效**：`SFX` 里加与事件同名的函数；`gain` 事件按 `grade`（`coin` / `rich` / `poor` / `loss`）取音效。
- **加角色**：`GM.HEROES` 加一项 → `sprites.js` 的 `HERO_ART` 加同 `id` 的画法、`ICONS` 加 `gem` 对应的宝贝（表情 `idle` / `pull` / `cry` / `happy` 由 `face()` 统一处理；体型特殊的像 Freya 那样自己实现 `draw()`，并用 `at()` 给出头和右肩位置）。选人页按 3 人排版，超过要改 `drawSelect()`。

## 改完检查

1. `node --test` 全部通过。改规则要补测试；改数值要看机器人测试的通关率输出。
2. 在浏览器里实际看一遍，控制台无报错；再用手机尺寸看竖屏（375×812）和横屏（740×360），并实际点一遍按钮。跳到指定状态可在控制台执行：
   ```js
   GM.game.startGame(); GM.game.level = 6; GM.game.setupLevel(); GM.game.setState('play'); // 第 6 关
   GM.game.money = 9999; GM.game.finishEarly(); // 直接过关
   ```
   过关或失败会改写最高纪录。测试前先记下 `localStorage.getItem('goldminer.best')`，测完写回原值并刷新，不要直接删除，那可能是用户的真实成绩。
3. 改了结构、机制或命令时，同步更新本文件。
