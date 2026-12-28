# AGENT.MD

给在本仓库工作的 AI 编码助手（和人）看的说明。

## 项目

像素风黄金矿工网页游戏（暗夜版）：月夜星空下，矿工借着提灯放钩挖金子。原生 JavaScript + Canvas 2D，**零依赖、无构建、无图片和音频文件**：画面由代码绘制，声音由 WebAudio 合成。界面文字为简体中文。

## 运行与测试

- 玩：双击 `index.html`，或 `python -m http.server 8123 --bind 127.0.0.1` 后打开 <http://localhost:8123>。
- 测试：在根目录运行 `node --test`（需 Node 18+，无需安装依赖）。
- Claude 桌面端预览：`.claude/launch.json` 中的 `game`。

## 文件

| 文件 | 职责 |
| --- | --- |
| `index.html` / `style.css` | 画布、脚本加载、等比缩放 |
| `js/config.js` | **所有数值**：速度、物品、商店、关卡目标与物品数量 |
| `js/core.js` | 游戏规则与状态机（`GM.Game`）、关卡生成 |
| `js/sprites.js` | 字符画精灵与调色板；程序生成的金块、石头、云 |
| `js/audio.js` | 音效 `SFX` 与背景音乐 |
| `js/render.js` | 场景、特效、HUD、弹窗、按钮命中区域 |
| `js/main.js` | 输入、固定步长主循环、事件分发、本地存储 |
| `tests/core.test.js` | 规则测试，含检验难度的机器人 |

## 必须遵守的约束

1. **保持 `file://` 可直接打开**：用普通 `<script>`，不要改成 ES module，不要用 `fetch` 读本地文件，不引入 CDN。模块都挂在全局 `GM` 上，`index.html` 里的加载顺序有依赖。
2. **`core.js` 不碰 DOM、Canvas、音频**，它要能在 Node 里跑。需要画面或声音反馈时调用 `this.emit(type, data)`，由 `main.js` 分发给 `GM.view.onEvent` 和 `GM.audio.play`。
3. **影响规则的随机数用 `this.rng`**，保证同一种子可复现；`Math.random()` 只用于新局种子和纯视觉特效。
4. **数值改 `config.js`**，不要散落在逻辑里。
5. **像素感**：场景只画在 320×200 的低清画布上（坐标取整，用 `rect` / `line` / `sprite`，不用带抗锯齿的 `arc` / `stroke`），再放大 4 倍。文字统一走 `text()`，不要直接 `fillText`。
6. **夜景配色**：天空、植被、泥土用低饱和的蓝紫暗色，暖色留给提灯、金子和界面。发光一律用 `makeGlow()` + `glow()`（分级抖动、叠加混合），不用平滑渐变或 `shadowBlur`。新物品要在最深的土层上也看得清。

## 关键机制

状态流转：

```
title → ready → play ⇄ pause
                 ├─ 达标 → clear → shop → ready（下一关）
                 └─ 未达标 → over → ready（重新开始）
```

- 坐标单位是逻辑像素（320×200）；`text()` 的 `size` 是**半个**逻辑像素。
- 钩子 `hook.mode`：`swing` → `extend` → `retract` → `swing`。只有 `retract` 且钩着东西时能用炸药。
- 回收速度 = `RETRACT_SPEED / weight`，大力水再乘 `STRENGTH_MUL`，不超过空钩速度。
- `goalFor(n)` 是累计目标；商店花费会减少 `money`，因此也会影响下一关能否达标。
- 商店增益先进入 `nextBuffs`，下一关开始时变为 `buffs`，只生效一关。例外：炸药一直保留；神秘袋开出的大力水当关立即生效。
- 时间到时还没拉回来的东西不计钱。
- 规则按 1/60 秒固定步长更新，与屏幕刷新率无关；窗口失焦自动暂停。
- `localStorage`：`goldminer.best`（最高纪录）、`goldminer.muted`（静音）。读写都要包 `try/catch`。

## 常见改动

- **加物品**：`config.js` 的 `ITEMS` 加定义，`composition` 加数量 → `sprites.js` 的 `ART` 加同名字符画 → 特殊效果写在 `core.js` 的 `collect()`。
- **加商店道具**：`SHOP` 加一项 → `ART` 加同 `id` 的图标 → 在 `core.js` 读取 `this.buffs.<id>`。商店面板按 5 件排版，超过要改 `drawShop()`，并扩展 `main.js` 的数字键。
- **加音效**：`SFX` 里加与事件同名的函数；`gain` 事件按 `grade`（`coin` / `rich` / `poor`）取音效。
- **字符画**：每行必须等宽，字符须在 `PAL` 中，`.` 为透明。

## 改完检查

1. `node --test` 全部通过。改规则要补测试；改数值要看机器人测试的通关率输出。
2. 在浏览器里实际看一遍，控制台无报错。跳到指定状态可在控制台执行：
   ```js
   GM.game.startGame(); GM.game.level = 6; GM.game.setupLevel(); GM.game.setState('play'); // 第 6 关
   GM.game.money = 9999; GM.game.finishEarly(); // 直接过关
   ```
   过关或失败会改写最高纪录。测试前先记下 `localStorage.getItem('goldminer.best')`，测完写回原值并刷新，不要直接删除，那可能是用户的真实成绩。
3. 改了结构、机制或命令时，同步更新本文件。
