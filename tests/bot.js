// 会瞄准的简单机器人：钩子当前方向上最先碰到的是值钱的东西才放钩；没有值钱的东西了就提前过关。
// 被 core.test.js 使用；也可直接运行 `node tests/bot.js` 看各角色能打到第几关。
require('../js/config.js');
require('../js/core.js');
const GM = globalThis.GM, C = GM.CFG;

function play(seed, heroId, { relay = false, maxLevel = 30 } = {}) {
  const g = new GM.Game(seed);
  g.hero = GM.HEROES.find((h) => h.id === heroId);
  g.startGame(relay);
  while (g.level < maxLevel && g.state !== 'over') {
    if (g.state === 'play') {
      if (g.hook.mode === 'swing') {
        if (g.canFinish() && !g.items.some((o) => GM.ITEMS[o.type].value >= 50)) { g.finishEarly(); continue; }
        const x = Math.sin(g.hook.angle), y = Math.cos(g.hook.angle);
        const on = g.items.map((o) => {
          const dx = o.x - C.PIVOT.x, dy = o.y - C.PIVOT.y;
          return { o, along: dx * x + dy * y, off: Math.abs(dx * y - dy * x) };
        }).filter((h) => h.off < h.o.r + 2).sort((a, b) => a.along - b.along)[0];
        if (on && GM.ITEMS[on.o.type].value >= 50) g.fire();
      }
      g.update(1 / 60);
    } else if (g.state === 'ready') g.primary();
    else { g.update(1); g.primary(); }
  }
  return g;
}
module.exports = play;

if (require.main === module) {
  const N = 60;
  const show = (name, id, opt) => {
    const lv = Array.from({ length: N }, (_, s) => play(s, id, opt).level).sort((a, b) => a - b);
    console.log(`${name}：止步关卡 最低 ${lv[0]}，四分位 ${lv[N / 4]} / ${lv[N / 2]} / ${lv[(N * 3) / 4]}，最高 ${lv[N - 1]}`);
  };
  for (const h of GM.HEROES) show(h.name, h.id);
  show('全家接力', GM.HEROES[0].id, { relay: true });
}
