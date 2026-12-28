// 运行：node --test
const test = require('node:test');
const assert = require('node:assert/strict');
require('../js/config.js');
require('../js/core.js');
const play = require('./bot.js');
const GM = globalThis.GM, C = GM.CFG, DT = 1 / 60;

const hero = (id) => GM.HEROES.find((h) => h.id === id);
function playing(seed = 1, id = 'jinzitong') {
  const g = new GM.Game(seed);
  g.hero = hero(id);
  g.startGame(); g.primary();
  g.petAt = -1; // 宠物随机出场会干扰其他测试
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

test('金子童：石头和黄金不论大小都和小金块一样快，其他东西不变', () => {
  const speed = (id, type) => {
    const g = playing(1, id);
    g.hook.item = item(type, 160, 150);
    return g.retractSpeed();
  };
  const fast = speed('weiyufei', 'goldS');
  for (const t of ['rockS', 'rockL', 'goldS', 'goldM', 'goldL']) assert.equal(speed('jinzitong', t), fast);
  assert.ok(fast > speed('weiyufei', 'goldL') * 4);
  for (const t of ['bag', 'mole', 'diamond']) assert.equal(speed('jinzitong', t), speed('weiyufei', t));
});

test('魏宇菲：宝石 3 倍，可与抛光剂叠加，黄金不变', () => {
  const g = playing(1, 'weiyufei');
  g.collect({ type: 'diamond' });
  assert.equal(g.money, 1800);
  g.combo = 0;
  g.buffs.polish = true;
  g.collect({ type: 'diamond' });
  assert.equal(g.money, 1800 + 2700);
  g.combo = 0;
  g.collect({ type: 'goldM' });
  assert.equal(g.money, 4600);
});

test('Freya：黄金钻石翻倍，拉石头会哭并按大小扣 200~500，不会扣成负数', () => {
  const g = playing(1, 'freya');
  g.collect({ type: 'goldL' });
  g.combo = 0;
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
    assert.ok(total >= Math.min(GM.goalStep(level) * 1.5, 4500), `第${level}关 seed${seed} 总价值 ${total}`);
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
    const g = playing(1, 'weiyufei');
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
  g.money = 2000; // 不计时间奖金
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

test('时间奖金：过关时剩余秒数换成钱，没达标没有', () => {
  const g = playing();
  g.money = 700; g.time = 20.7;
  assert.equal(g.timeBonus(), 20 * C.TIME_BONUS);
  g.finishEarly();
  assert.equal(g.money, 700 + 20 * C.TIME_BONUS);
  assert.deepEqual(g.bonus, { sec: 20, value: 20 * C.TIME_BONUS });
  const h = playing();
  h.items = []; // 挖空了但没达标
  h.update(DT);
  assert.equal(h.state, 'over');
  assert.equal(h.money, 0);
});

test('连击：逐件加成并封顶；石头和抓空中断，炸药和鼹鼠不中断', () => {
  const g = playing();
  const got = (type) => { const m = g.money; g.collect({ type }); return g.money - m; };
  assert.deepEqual(Array.from({ length: 8 }, () => got('goldM')), [100, 110, 120, 130, 140, 150, 150, 150]);
  assert.equal(got('mole'), 5);
  assert.equal(got('goldM'), 150);
  got('rockS');
  assert.equal(got('goldM'), 100);
  got('goldM');
  g.items = [item('rockS', 160, 120), item('goldS', 30, 180)];
  g.fire(); run(g, () => g.hook.item); g.useDynamite(); run(g, () => g.hook.mode === 'swing');
  assert.equal(g.combo, 2, '主动炸掉不断连击');
  g.items = [item('goldS', 30, 180)];
  g.hook.phase = 0; g.hook.angle = 0;
  g.fire(); run(g, () => g.hook.mode === 'swing');
  assert.equal(g.combo, 0, '抓空中断');
});

test('难度：第 5 关后目标涨得更快，出现会跑的石头怪', () => {
  const up = (l) => GM.goalStep(l + 1) - GM.goalStep(l);
  assert.ok(up(5) > up(4) * 2 && up(9) > up(5));
  assert.ok(!GM.generateLevel(4, GM.makeRng(1)).some((o) => o.type === 'golem'));
  const g = playing(1, 'freya');
  g.level = 6; g.setupLevel(); g.setState('play');
  const m = g.items.find((o) => o.type === 'golem'), x = m.x;
  g.update(0.1);
  assert.notEqual(m.x, x);
  g.money = 1000; g.collect(m);
  assert.ok(g.money <= 800 && g.money >= 500, 'Freya 拉到石头怪也会扣钱');
});

test('宠物：叼走最值钱的一件交给矿工，享受角色加成但不算连击', () => {
  const g = playing(1, 'weiyufei');
  g.items = [item('goldM', 60, 120), item('diamond', 250, 150), item('rockS', 30, 180)];
  g.petAt = 60; g.petWho = 'wowo';
  g.update(DT);
  assert.equal(g.pet.who, 'wowo');
  run(g, () => !g.pet);
  assert.equal(g.money, 1800);
  assert.equal(g.combo, 0);
  assert.deepEqual(g.items.map((o) => o.type), ['goldM', 'rockS']);
  // 只剩石头时不出场
  g.items = [item('rockS', 30, 180)]; g.petAt = 60;
  g.update(DT);
  assert.equal(g.pet, null);
});

test('全家接力：每关换人，再来一局从第一棒开始', () => {
  const g = new GM.Game(1);
  g.hero = hero('weiyufei');
  g.startGame(true);
  const order = [g.hero.id];
  for (let i = 0; i < 3; i++) { g.nextLevel(); order.push(g.hero.id); }
  assert.deepEqual(order, ['weiyufei', 'freya', 'jinzitong', 'weiyufei']);
  g.setState('shop'); // 下一棒是 Freya
  assert.ok(g.shopItems().find((s) => s.id === 'rockbook').useless);
  g.nextLevel(); g.setState('over'); g.update(1); g.primary();
  assert.equal(g.hero.id, 'weiyufei');
  assert.ok(g.relay);
  assert.equal(g.level, 1);
});

test('存档：对局、结算和商店都能原样接上，坏存档不影响当前局', () => {
  const g = playing(3, 'freya');
  g.level = 4; g.setupLevel(); g.setState('play');
  g.money = 1234; g.dynamite = 3; g.nextBuffs = { clover: true }; g.petAt = 60;
  g.fire();
  for (let i = 0; i < 100; i++) g.update(DT);
  const save = JSON.parse(JSON.stringify(g.snapshot()));
  const h = new GM.Game(9);
  assert.ok(h.restore(save));
  assert.equal(h.state, 'ready');
  assert.ok(h.resumed);
  assert.equal(h.hero.id, 'freya');
  for (const k of ['money', 'level', 'dynamite', 'goal', 'time']) assert.equal(h[k], g[k]);
  assert.deepEqual([h.items, h.hook, h.nextBuffs, h.pet], [g.items, g.hook, g.nextBuffs, g.pet]);
  h.primary();
  for (let i = 0; i < 60; i++) { g.update(DT); h.update(DT); }
  assert.deepEqual([h.money, h.items, h.hook], [g.money, g.items, g.hook], '接着玩的结果和没中断一样');

  g.setState('shop');
  assert.ok(h.restore(g.snapshot()));
  assert.equal(h.state, 'shop');
  const before = h.snapshot();
  for (const bad of [null, {}, { ...save, v: 0 }, { ...save, hero: 'x' }, { ...save, money: 'a' }, { ...save, items: [{ type: 'x' }] }, { ...save, hook: null }]) {
    assert.equal(h.restore(bad), false);
  }
  assert.deepEqual(h.snapshot(), before);
});

test('难度可行：机器人能打过前几关', () => {
  const N = 30;
  for (const { id, name } of GM.HEROES) {
    let cleared = 0;
    for (let seed = 0; seed < N; seed++) if (play(seed, id, { maxLevel: 4 }).level === 4) cleared++;
    console.log(`${name}：机器人通过前 3 关 ${cleared}/${N}`);
    assert.ok(cleared >= N * 0.8);
  }
});
