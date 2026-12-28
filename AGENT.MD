# AGENT.MD

给在本仓库工作的 AI 编码助手（和人）看的说明。

## 项目

手绘风黄金矿工网页游戏：蓝天白云下，从三位矿工里选一位放钩挖金子（另保留一套月夜配色）。电脑和手机浏览器都能玩。原生 JavaScript + Canvas 2D，**零依赖、无构建、无图片和音频文件**：画面由代码绘制，声音由 WebAudio 合成。界面文字为简体中文。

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
| `tests/core.test.js` | 规则测试 |
| `tests/bot.js` | 检验难度的机器人；`node tests/bot.js` 输出各角色能打到第几关 |

## 必须遵守的约束

1. **保持 `file://` 可直接打开**：用普通 `<script>`，不要改成 ES module，不要用 `fetch` 读本地文件，不引入 CDN。模块都挂在全局 `GM` 上，`index.html` 里的加载顺序有依赖。
2. **`core.js` 不碰 DOM、Canvas、音频**，它要能在 Node 里跑。需要画面或声音反馈时调用 `this.emit(type, data)`，由 `main.js` 分发给 `GM.view.onEvent` 和 `GM.audio.play`。
3. **影响规则的随机数用 `this.rng`**，保证同一种子可复现；`Math.random()` 只用于新局种子和纯视觉特效。
4. **数值改 `config.js`**，不要散落在逻辑里。
5. **手绘感**：素材用 `sprites.js` 的 `Pen`（`shape` / `ell` / `line` / `limb`）画，自带抖动墨线和蜡笔纹；用 `sprite()` 缓存成 3 帧轮播，形成线条「呼吸」的效果。不要每帧现场画复杂图形，手机会卡。文字统一走 `text()`（逐字微歪），纸面上的深色字传 `ink: true`。
6. **两套场景**：`config.js` 的 `GM.SCENE` 决定，默认 `'day'`（蓝天白云、太阳、小鸟、蝴蝶），`'night'` 是月夜星空（月亮、星星、蝙蝠、萤火虫、提灯光）。配色只写在 `sprites.js` 的 `THEMES`，不要在别处写死场景颜色；改场景后两套都要看一遍。发光用 `makeGlow()` + `glow()`，不用 `shadowBlur`。新物品要在最深的土层上也看得清。
7. **手机优先可玩**：每个操作都要有触屏按钮，不能只有快捷键；按钮高度至少约 15 逻辑像素，`button()` 会把命中区再外扩一圈；文字不小于 7。点击坐标必须经过 `main.js` 的 `toGame()`，因为竖屏时画布转了 90°。
8. 尊重系统的「减少动态效果」设置（`render.js` 的 `calm`）。

## 关键机制

状态流转：

```
title → select → ready → play ⇄ pause（可回 title）
title ──（有存档，继续游戏）→ ready / clear / shop
                          ├─ 达标 → clear → shop → ready（下一关）
                          └─ 未达标 → over → ready（同一角色再来）或 select（换矿工）
```

- 坐标和字号的单位都是逻辑像素（320×200），画布变换统一放大 4 倍。
- 竖屏手机上 `layout()` 会把画布转 90° 铺满，玩家把手机横过来看。只在触屏（`pointer: coarse`）且宽度小于 700 时转；电脑窄窗口保持正向。
- 钩子 `hook.mode`：`swing` → `extend` → `retract` → `swing`。只有 `retract` 且钩着东西时能用炸药。
- 角色特性由 `GM.HEROES` 的字段驱动，`core.js` 不按角色 id 写分支：

  | 角色 | 特性 | 规则 |
  | --- | --- | --- |
  | 金子童（黑色侧梳短发、浓直眉、细长眼、深色连帽衫） | 天生神力 | `pullWeight`：拉石头和黄金时重量最多按 1.4（小金块）算，所以不论大小都一样快 |
  | 魏宇菲（深棕带暖光的大波浪长发、珍珠耳钉、米白针织衫、金元宝） | 财神附体 | `gemMul`：宝石（钻石、钻石鼹鼠）价值 ×3，可与抛光剂相乘 |
  | Freya（会爬的女宝宝） | 天使祝福 | `goldMul` / `gemMul`：黄金和宝石 ×2；`rockLoss`：拉到石头会哭，小石头扣 200、大石头扣 500，中间按半径插值，最多扣到 0 |

- 宝石（内部类型 `diamond` / `moleGem`）按角色换外观，由 `hero.gem` 指定：金子童是游戏机 `console`，魏宇菲是奢侈品包包 `handbag`（不画品牌标志），Freya 是奶瓶 `bottle`。价值、重量和碰撞不变；界面上统称「宝贝」。
- 三个角色的形象都由用户指定，改画时保留括号里的特征，不要擅自换发型、发色或服装。
- Freya 钩到石头后用炸药炸掉就不扣钱；石头书对该角色无用，商店里不可购买。
- 回收速度 = `RETRACT_SPEED / weight`（石头和黄金的重量不超过角色的 `pullWeight`），大力水再乘 `STRENGTH_MUL`，不超过空钩速度。
- `goalFor(n)` 是累计目标；商店花费会减少 `money`，因此也会影响下一关能否达标。
- 商店增益先进入 `nextBuffs`，下一关开始时变为 `buffs`，只生效一关。例外：炸药一直保留；神秘袋开出的大力水当关立即生效。
- 时间到时还没拉回来的东西不计钱。
- 规则按 1/60 秒固定步长更新，与屏幕刷新率无关；窗口失焦自动暂停。
- **时间奖金**：达标过关时，剩余每整秒奖 `TIME_BONUS`，在 `endLevel()` 里入账并记到 `game.bonus`。
- **连击** `game.combo`：黄金、宝贝、神秘袋每件 +1，从第 2 件起每件多 10%，最多 +50%；拉到石头或抓空清零，用炸药炸掉和普通鼹鼠不影响；每关重新算。
- **难度**：前 5 关目标平缓，之后加速上涨（`goalStep`），而场上总价值的保底有上限（`fieldValue`），所以后期会越来越紧。第 5 关起出现会跑的石头怪 `golem`，按石头处理。真人比机器人差得多，机器人大约止步第 20~30 关是合适的。
- **宠物**：每关有 `PET_CHANCE` 的概率，Bumbie（约克夏：金棕色脸、竖耳朵、灰黑背毛）或喔喔（灰白英短：全黑圆眼、稍大的耳朵、鼻梁一道白、嘴下连着圆形深灰斑）跑来，把最值钱且不会动的一件叼给矿工，享受角色加成但不算连击。形象由用户指定，画法在 `PET_ART`。首页上两只缩小、挨着坐在左边且不写名字（用户要求：不能看起来像可选角色），点一下会叫。
- **全家接力** `game.relay`：从选中的矿工开始，每关按 `GM.HEROES` 顺序换人，金钱和道具共用。涉及下一关的判断要用 `nextHero()`，不要用 `hero`。
- **自动存档**：`core.js` 的 `snapshot()` / `restore()` 负责数据，`main.js` 的 `autosave()` 负责时机（对局中每 2 秒、开关、过关、购买、暂停、离开页面）。只有一个存档位；失败后清除。给 `Game` 加会影响对局的新字段时，要加进 `SAVED`；改了结构导致旧存档不能用时，把版本号 `v` 加一。
- `localStorage`：`goldminer.best`（单人最高纪录）、`goldminer.bestRelay`（接力最高纪录）、`goldminer.save`（存档）、`goldminer.muted`（静音）、`goldminer.hero`（上次选的角色）。读写都要包 `try/catch`。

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
   测试会改写最高纪录和存档。开始前先记下所有 `goldminer.*` 的值，测完写回原值，不要直接删除，那可能是用户的真实成绩和进度。对局中刷新页面会再次自动存档，所以要先 `GM.game.setState('title')` 再还原。
3. 改了结构、机制或命令时，同步更新本文件。
