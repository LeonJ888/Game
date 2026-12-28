// 纯游戏规则：不碰 DOM / Canvas / 音频，可直接在 Node 里测试。
// 对外发生的事写进 game.events，由 main.js 取走后播放音效与特效。
(function (root) {
  const GM = root.GM;
  const C = GM.CFG;

  GM.makeRng = function (seed) { // mulberry32
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };

  // 钩子摆到最大角度也要能够到
  function reachable(x, y) {
    const a = Math.atan2(Math.abs(x - C.PIVOT.x), y - C.PIVOT.y);
    return a < C.SWING_MAX - 0.04;
  }

  GM.generateLevel = function (level, rng) {
    const items = [];
    const F = C.FIELD;
    function place(type) {
      const d = GM.ITEMS[type];
      for (let n = 0; n < 300; n++) {
        const x = F.x0 + d.r + rng() * (F.x1 - F.x0 - 2 * d.r);
        // 大金块、钻石埋得更深
        const deep = type === 'goldL' || type === 'diamond' ? 0.35 : 0;
        const y = F.y0 + d.r + (deep + rng() * (1 - deep)) * (F.y1 - F.y0 - 2 * d.r);
        if (!reachable(x, y)) continue;
        if (items.some((o) => Math.hypot(o.x - x, o.y - y) < o.r + d.r + 4)) continue;
        items.push({
          type, x, y, r: d.r, dir: rng() < 0.5 ? -1 : 1,
          x0: Math.max(F.x0, x - 45), x1: Math.min(F.x1, x + 45),
          look: Math.floor(rng() * 3),
        });
        return true;
      }
      return false;
    }
    const comp = GM.composition(level);
    for (const type of Object.keys(comp)) for (let i = 0; i < comp[type]; i++) place(type);
    // 保底：场上总价值必须明显高于本关新增目标
    const total = () => items.reduce((s, o) => s + GM.ITEMS[o.type].value, 0);
    for (let n = 0; total() < GM.goalStep(level) * 1.7 && n < 12; n++) place(n % 2 ? 'goldM' : 'diamond');
    return items;
  };

  class Game {
    constructor(seed) {
      this.rng = GM.makeRng(seed === undefined ? (Math.random() * 2 ** 32) : seed);
      this.events = [];
      this.hero = GM.HEROES[0];
      this.state = 'title'; // title → select → ready → play ⇄ pause → clear → shop → ready … / over
      this.reset();
    }

    emit(type, data) { this.events.push(Object.assign({ type }, data)); }
    drainEvents() { const e = this.events; this.events = []; return e; }

    reset() {
      this.money = 0;
      this.level = 1;
      this.dynamite = 1;
      this.buffs = {};
      this.nextBuffs = {};
      this.setupLevel();
    }

    setupLevel() {
      this.buffs = this.nextBuffs;
      this.nextBuffs = {};
      this.goal = GM.goalFor(this.level);
      this.time = C.LEVEL_TIME;
      this.items = GM.generateLevel(this.level, this.rng);
      this.hook = { mode: 'swing', phase: 0, angle: 0, len: C.ROPE_MIN, item: null };
      this.stateTime = 0;
    }

    setState(s) { this.state = s; this.stateTime = 0; }

    pickHero(index) {
      if (this.state !== 'select' || !GM.HEROES[index]) return false;
      this.hero = GM.HEROES[index];
      this.emit('pick');
      return true;
    }
    cycleHero(step) {
      const n = GM.HEROES.length;
      return this.pickHero((GM.HEROES.indexOf(this.hero) + step + n) % n);
    }
    goHome() { if (['select', 'pause', 'over'].includes(this.state)) this.setState('title'); }
    goSelect() { if (['title', 'over'].includes(this.state)) { this.setState('select'); this.emit('pick'); } }

    startGame() { this.reset(); this.setState('ready'); this.emit('start'); }

    nextLevel() { this.level++; this.setupLevel(); this.setState('ready'); this.emit('start'); }

    tip(len = this.hook.len) {
      const h = this.hook;
      return { x: C.PIVOT.x + Math.sin(h.angle) * len, y: C.PIVOT.y + Math.cos(h.angle) * len };
    }

    // 主操作键：在不同状态下含义不同
    primary() {
      switch (this.state) {
        case 'title': this.goSelect(); break;
        case 'select': if (this.stateTime > 0.25) this.startGame(); break;
        case 'ready': this.setState('play'); break;
        case 'play': this.fire(); break;
        case 'pause': this.togglePause(); break;
        // 结算页留一点保护时间，避免连按误跳过
        case 'clear': if (this.stateTime > 0.6) this.setState('shop'); break;
        case 'shop': if (this.stateTime > 0.4) this.nextLevel(); break;
        case 'over': if (this.stateTime > 0.8) this.startGame(); break;
      }
    }

    fire() {
      if (this.state !== 'play' || this.hook.mode !== 'swing') return false;
      this.hook.mode = 'extend';
      this.emit('fire');
      return true;
    }

    useDynamite() {
      const h = this.hook;
      if (this.state !== 'play' || h.mode !== 'retract' || !h.item || this.dynamite < 1) return false;
      this.dynamite--;
      this.emit('boom', { x: h.item.x, y: h.item.y, r: 14 });
      h.item = null;
      return true;
    }

    togglePause() {
      if (this.state === 'play') this.setState('pause');
      else if (this.state === 'pause') this.setState('play');
    }

    canFinish() { return this.state === 'play' && this.money >= this.goal; }
    finishEarly() { if (this.canFinish()) this.endLevel(); }

    endLevel() {
      const ok = this.money >= this.goal;
      this.setState(ok ? 'clear' : 'over');
      this.emit(ok ? 'clear' : 'over');
    }

    shopItems() {
      return GM.SHOP.map((s) => {
        const price = s.price(this.level);
        const owned = s.id !== 'dynamite' && !!this.nextBuffs[s.id];
        // 拉石头要扣钱的角色买石头书没有意义，直接不卖
        const useless = s.id === 'rockbook' && !!this.hero.rockLoss;
        return { useless, id: s.id, name: s.name, desc: s.desc, price, owned, affordable: this.money >= price };
      });
    }

    buy(index) {
      if (this.state !== 'shop') return false;
      const s = this.shopItems()[index];
      if (!s || s.owned || s.useless || !s.affordable) { this.emit('deny'); return false; }
      this.money -= s.price;
      if (s.id === 'dynamite') this.dynamite++;
      else this.nextBuffs[s.id] = true;
      this.emit('buy');
      return true;
    }

    explode(barrel) {
      const queue = [barrel];
      this.items = this.items.filter((o) => o !== barrel);
      while (queue.length) {
        const b = queue.shift();
        this.emit('boom', { x: b.x, y: b.y, r: C.BLAST_RADIUS });
        this.items = this.items.filter((o) => {
          if (Math.hypot(o.x - b.x, o.y - b.y) > C.BLAST_RADIUS + o.r * 0.5) return true;
          if (o.type === 'tnt') queue.push(o); // 连锁爆炸
          return false;
        });
      }
    }

    collect(item) {
      const d = GM.ITEMS[item.type];
      if (item.type === 'bag') return this.openBag();
      if (d.rock && this.hero.rockLoss) return this.lose(this.rockLossFor(d));
      let v = d.value;
      if (d.rock && this.buffs.rockbook) v *= 8;
      if (d.gold) v *= this.hero.goldMul || 1;
      if (d.gem) v *= (this.hero.gemMul || 1) * (this.buffs.polish ? 1.5 : 1);
      v = Math.round(v);
      this.gain(v, d.rock ? 'poor' : v >= 500 ? 'rich' : 'coin');
    }

    rockLossFor(d) {
      const [min, max] = this.hero.rockLoss, a = GM.ITEMS.rockS.r, b = GM.ITEMS.rockL.r;
      return Math.round(min + ((max - min) * (d.r - a)) / (b - a));
    }

    lose(v) { // 最多扣到 0
      const real = Math.min(v, this.money);
      this.money -= real;
      this.emit('gain', { label: '-$' + real, value: -real, grade: 'loss' });
    }

    openBag() {
      const lucky = !!this.buffs.clover;
      const roll = this.rng();
      if (roll < 0.2) {
        this.dynamite++;
        this.emit('gain', { label: '炸药 +1', grade: 'coin' });
      } else if (roll < 0.35 && !this.buffs.strength) {
        this.buffs.strength = true;
        this.emit('gain', { label: '大力水！', grade: 'rich' });
      } else {
        const v = lucky ? 300 + Math.floor(this.rng() * 11) * 50 : 20 + Math.floor(this.rng() * 39) * 10;
        this.gain(v, v >= 300 ? 'rich' : 'coin');
      }
    }

    gain(v, grade) {
      this.money += v;
      this.emit('gain', { label: '+$' + v, value: v, grade });
    }

    retractSpeed() {
      const it = this.hook.item;
      let s = C.RETRACT_SPEED;
      if (it) {
        const d = GM.ITEMS[it.type];
        s = (s / d.weight) * (this.buffs.strength ? C.STRENGTH_MUL : 1) * ((d.rock && this.hero.rockSpeed) || 1);
      }
      return Math.min(s, C.RETRACT_SPEED);
    }

    update(dt) {
      this.stateTime += dt;
      if (this.state === 'ready' && this.stateTime > 2.5) this.setState('play');
      if (this.state !== 'play') return;

      const before = Math.ceil(this.time);
      this.time = Math.max(0, this.time - dt);
      const now = Math.ceil(this.time);
      if (now !== before && now <= 10 && now > 0) this.emit('tick');

      for (const o of this.items) {
        if (!GM.ITEMS[o.type].moves) continue;
        o.x += o.dir * C.MOLE_SPEED * dt;
        if (o.x < o.x0 + o.r) { o.x = o.x0 + o.r; o.dir = 1; }
        if (o.x > o.x1 - o.r) { o.x = o.x1 - o.r; o.dir = -1; }
      }

      this.updateHook(dt);

      const left = this.items.some((o) => o.type !== 'tnt');
      if (this.time <= 0 || (!left && this.hook.mode === 'swing')) this.endLevel();
    }

    updateHook(dt) {
      const h = this.hook;
      if (h.mode === 'swing') {
        h.phase += C.SWING_SPEED * dt;
        h.angle = Math.sin(h.phase) * C.SWING_MAX;
        return;
      }
      if (h.mode === 'extend') {
        h.len += C.EXTEND_SPEED * dt;
        const t = this.tip();
        const hit = this.items.find((o) => Math.hypot(o.x - t.x, o.y - t.y) < o.r + 3);
        if (hit) {
          h.mode = 'retract';
          if (hit.type === 'tnt') this.explode(hit);
          else {
            this.items = this.items.filter((o) => o !== hit);
            h.item = hit;
            this.emit('grab', { x: t.x, y: t.y, item: hit.type });
            if (GM.ITEMS[hit.type].rock && this.hero.rockLoss) this.emit('cry');
          }
        } else if (t.x < 3 || t.x > C.W - 3 || t.y > C.H - 5) h.mode = 'retract';
      } else {
        h.len -= this.retractSpeed() * dt;
        if (h.len <= C.ROPE_MIN) {
          h.len = C.ROPE_MIN;
          h.mode = 'swing';
          const it = h.item;
          h.item = null;
          if (it) this.collect(it);
        }
      }
      if (h.item) {
        const p = this.tip(h.len + h.item.r - 1);
        h.item.x = p.x;
        h.item.y = p.y;
      }
    }
  }

  GM.Game = Game;
})(typeof window !== 'undefined' ? window : globalThis);
