// 运行：node --test
const test = require('node:test');
const assert = require('node:assert/strict');
require('../js/config.js');
require('../js/core.js');
const GM = globalThis.GM, C = GM.CFG, DT = 1 / 60;

const hero = (id) => GM.HEROES.find((h) => h.id === id);
function playing(seed = 1, id = 'jinzitong') {
  const g = new GM.Game(seed);
  g.hero = hero(id);
  g.startGame(); g.primary();
  return g;
}
const item = (type, x, y) => ({ type, x, y, r: GM.ITEMS[type].r, dir: 1, x0: x - 45, x1: x + 45, look: 0 });
function run(g, until, max = 60 * 90) {
  let n = 0;
  while (!until(g)) { g.update(DT); assert.ok(++n < max, '等待超时'); }
  return n * DT;
}

test('首页 → 选角色 → 开局，失败后可换角色', () => {
  const g = new GM.Game(1);
  g.primary();
  assert.equal(g.state, 'select');
  g.pickHero(2);
  assert.equal(g.hero.name, 'Freya');
  g.cycleHero(1);
  assert.equal(g.hero.name, '金子童');
  g.update(1); g.primary();
  assert.equal(g.state, 'ready');
  assert.equal(g.pickHero(1), false, '开局后不能换');
  g.setState('over');
  g.goSelect();
  assert.equal(g.state, 'select');
});

test('每位角色都有自己的宝贝外观', () => {
  assert.deepEqual(GM.HEROES.map((h) => h.gem), ['console', 'handbag', 'bottle']);
});

test('金子童：只有石头拉得更快', () => {
  const speed = (id, type) => {
    const g = playing(1, id);
    g.hook.item = item(type, 160, 150);
    return g.retractSpeed();
  };
  for (const t of ['rockS', 'rockL']) assert.ok(speed('jinzitong', t) > speed('weiyufei', t) * 2);
  for (const t of ['goldL', 'diamond']) assert.equal(speed('jinzitong', t), speed('weiyufei', t));
});

test('魏宇菲：宝石 3 倍，可与抛光剂叠加，黄金不变', () => {
  const g = playing(1, 'weiyufei');
  g.collect({ type: 'diamond' });
  assert.equal(g.money, 1800);
  g.buffs.polish = true;
  g.collect({ type: 'diamond' });
  assert.equal(g.money, 1800 + 2700);
  g.collect({ type: 'goldM' });
  assert.equal(g.money, 4600);
});

test('Freya：黄金钻石翻倍，拉石头会哭并按大小扣 200~500，不会扣成负数', () => {
  const g = playing(1, 'freya');
  g.collect({ type: 'goldL' });
  g.collect({ type: 'diamond' });
  assert.equal(g.money, 1000 + 1200);
  g.collect({ type: 'rockS' });
  assert.equal(g.money, 2000);
  g.collect({ type: 'rockL' });
  assert.equal(g.money, 1500);
  g.money = 50;
  g.collect({ type: 'rockL' });
  assert.equal(g.money, 0);
  g.drainEvents();
  g.items = [item('rockS', 160, 120), item('goldS', 30, 180)];
  g.fire();
  run(g, () => g.hook.item);
  assert.ok(g.drainEvents().some((e) => e.type === 'cry'));
  // 炸掉石头就不扣钱
  g.money = 1000;
  g.useDynamite();
  run(g, () => g.hook.mode === 'swing');
  assert.equal(g.money, 1000);
  g.setState('shop');
  assert.equal(g.buy(3), false, '石头书对 Freya 无用');
});

test('生成的关卡：总价值够、无重叠、够得着、在边界内', () => {
  for (let level = 1; level <= 15; level++) for (let seed = 0; seed < 60; seed++) {
    const items = GM.generateLevel(level, GM.makeRng(seed));
    const total = items.reduce((s, o) => s + GM.ITEMS[o.type].value, 0);
    assert.ok(total >= GM.goalStep(level) * 1.5, `第${level}关 seed${seed} 总价值 ${total}`);
    items.forEach((a, i) => {
      assert.ok(a.x - a.r >= 0 && a.x + a.r <= C.W && a.y + a.r <= C.H);
      assert.ok(Math.atan2(Math.abs(a.x - C.PIVOT.x), a.y - C.PIVOT.y) < C.SWING_MAX);
      for (const b of items.slice(i + 1)) assert.ok(Math.hypot(a.x - b.x, a.y - b.y) >= a.r + b.r);
    });
  }
});

test('放钩抓到金块并入账', () => {
  const g = playing();
  g.items = [item('goldM', 160, 120), item('rockS', 30, 180)];
  assert.ok(g.fire());
  assert.equal(g.fire(), false, '出钩途中不能再放');
  run(g, () => g.hook.item);
  run(g, () => g.hook.mode === 'swing');
  assert.equal(g.money, 100);
  assert.equal(g.items.length, 1);
});

test('空钩碰到边界会收回', () => {
  const g = playing();
  g.items = [item('rockS', 30, 100)];
  g.fire();
  run(g, () => g.hook.mode === 'retract');
  run(g, () => g.hook.mode === 'swing');
  assert.equal(g.money, 0);
});

test('越重越慢，大力水加速', () => {
  const time = (type, strength) => {
    const g = playing();
    g.buffs = { strength };
    g.items = [item(type, 160, 150), item('rockS', 30, 180)];
    g.fire();
    run(g, () => g.hook.item);
    return run(g, () => g.hook.mode === 'swing');
  };
  assert.ok(time('goldL') > time('goldS') * 2);
  assert.ok(time('goldL', true) < time('goldL'));
});

test('手动炸药只在钩着东西时消耗', () => {
  const g = playing();
  g.items = [item('rockL', 160, 120), item('goldS', 30, 180)];
  assert.equal(g.useDynamite(), false);
  g.fire();
  run(g, () => g.hook.item);
  assert.ok(g.useDynamite());
  assert.equal(g.dynamite, 0);
  run(g, () => g.hook.mode === 'swing');
  assert.equal(g.money, 0);
});

test('炸药桶连锁爆炸，只波及范围内', () => {
  const g = playing();
  g.items = [item('tnt', 160, 110), item('tnt', 160, 145), item('goldS', 160, 180), item('goldS', 40, 180)];
  g.fire();
  run(g, () => g.hook.mode === 'swing');
  assert.deepEqual(g.items.map((o) => o.x), [40]);
  assert.equal(g.drainEvents().filter((e) => e.type === 'boom').length, 2);
});

test('时间到：达标进入结算，未达标失败', () => {
  for (const [money, state] of [[650, 'clear'], [649, 'over']]) {
    const g = playing();
    g.money = money;
    run(g, () => g.state !== 'play');
    assert.equal(g.state, state);
  }
});

test('达标后可提前过关，暂停时时间不走', () => {
  const g = playing();
  g.finishEarly();
  assert.equal(g.state, 'play');
  g.togglePause();
  const t = g.time;
  g.update(1);
  assert.equal(g.time, t);
  g.togglePause();
  g.money = 700;
  g.finishEarly();
  assert.equal(g.state, 'clear');
});

test('商店：扣款、不重复购买、增益只管一关', () => {
  const g = playing();
  g.money = 2000;
  g.finishEarly();
  g.update(1); g.primary();
  assert.equal(g.state, 'shop');
  const price = g.shopItems()[3].price;
  assert.ok(g.buy(3));
  assert.equal(g.money, 2000 - price);
  assert.equal(g.buy(3), false);
  assert.ok(g.buy(0) && g.buy(0), '炸药可多次购买');
  assert.equal(g.dynamite, 3);
  g.money = 0;
  assert.equal(g.buy(1), false);
  g.update(1); g.primary();
  assert.equal(g.level, 2);
  assert.ok(g.buffs.rockbook);
  g.collect({ type: 'rockS' });
  assert.equal(g.money, 80);
  g.nextLevel();
  assert.equal(g.buffs.rockbook, undefined);
});

// 会瞄准的简单机器人：直接朝最划算且当前角度命中的物品放钩
test('难度可行：机器人能打过前几关', () => {
  const N = 30;
  for (const { id, name } of GM.HEROES) {
  let cleared = 0;
  for (let seed = 0; seed < N; seed++) {
    const g = playing(seed, id);
    while (g.level < 4 && g.state !== 'over') {
      if (g.state === 'play') {
        if (g.hook.mode === 'swing') {
          const dir = { x: Math.sin(g.hook.angle), y: Math.cos(g.hook.angle) };
          const on = g.items.map((o) => {
            const dx = o.x - C.PIVOT.x, dy = o.y - C.PIVOT.y;
            return { o, along: dx * dir.x + dy * dir.y, off: Math.abs(dx * dir.y - dy * dir.x) };
          }).filter((h) => h.off < h.o.r + 2).sort((a, b) => a.along - b.along)[0];
          if (on && GM.ITEMS[on.o.type].value >= 50) g.fire();
        }
        g.update(DT);
      } else if (g.state === 'ready') g.primary();
      else { g.update(1); g.primary(); }
    }
    if (g.level === 4) cleared++;
  }
  console.log(`${name}：机器人通过前 3 关 ${cleared}/${N}`);
  assert.ok(cleared >= N * 0.5);
  }
});
