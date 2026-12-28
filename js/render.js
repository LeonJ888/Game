// 绘制。全部使用 320×200 的逻辑坐标，由画布变换放大 RES 倍。
(function (root) {
  const GM = root.GM, C = GM.CFG, S = GM.sprites, P = C.PIVOT, INK = GM.INK, RES = GM.RES, T = GM.THEME, NIGHT = GM.SCENE === 'night';
  const HERO_X = 139, FOOT_Y = C.GROUND_Y - 2.5;
  const HOME_GROUND = 146;
  const CREAM = '#fdf3da', DARK = '#3a2b4c';
  const calm = root.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const touch = root.matchMedia('(pointer: coarse)').matches;
  let g = null, clock = 0, buttons = [];
  let particles = [], popups = [], booms = [], shake = 0, cryUntil = 0, joyUntil = 0;
  const petJoy = { bumbie: 0, wowo: 0 }; // 首页点宠物时跳一跳

  const boil = (offset = 0) => (calm ? 0 : Math.floor(clock * 4.5 + offset) % GM.FRAMES);
  function draw(s, x, y, o = {}) {
    const img = s.list[boil(o.off) % s.list.length];
    if (!o.flip && !o.rot && !o.scale) return g.drawImage(img, x - s.ox, y - s.oy, s.w, s.h);
    g.save(); g.translate(x, y);
    if (o.rot) g.rotate(o.rot);
    g.scale((o.flip ? -1 : 1) * (o.scale || 1), o.scale || 1);
    g.drawImage(img, -s.ox, -s.oy, s.w, s.h);
    g.restore();
  }

  // ---------- 文字：逐字微微歪斜，像手写 ----------
  const cache = new Map();
  function lettering(str, size, color, outline, title) {
    const key = [str, size, color, outline, title].join('|');
    if (cache.has(key)) return cache.get(key);
    if (cache.size > 350) cache.clear();
    const font = `bold ${size}px ${title ? GM.FONT_TITLE : GM.FONT}`;
    const m = GM.makeCanvas(1, 1).getContext('2d');
    m.font = font;
    const chars = [...str], ws = chars.map((c) => m.measureText(c).width);
    const pad = size * 0.3 + 1, w = ws.reduce((a, b) => a + b, 0) + pad * 2, h = size * 1.5 + 2;
    const c = GM.makeCanvas(w * RES, h * RES), k = c.getContext('2d');
    k.scale(RES, RES);
    k.font = font; k.textBaseline = 'middle'; k.textAlign = 'center'; k.lineJoin = 'round';
    for (const pass of outline ? ['stroke', 'fill'] : ['fill']) {
      let x = pad;
      chars.forEach((ch, i) => {
        const r = Math.sin(ch.codePointAt(0) * 12.9 + i * 78.2); // 固定的伪随机，数字变化时不乱跳
        k.save();
        k.translate(x + ws[i] / 2, h / 2 + r * size * 0.035);
        k.rotate(r * 0.05);
        if (pass === 'stroke') { k.strokeStyle = outline; k.lineWidth = Math.max(1.5, size * 0.2); k.strokeText(ch, 0, 0); }
        else { k.fillStyle = color; k.fillText(ch, 0, 0); }
        k.restore();
        x += ws[i];
      });
    }
    const out = { c, w, h, pad };
    cache.set(key, out);
    return out;
  }
  // 默认浅色字配墨线描边（用于场景上）；ink:true 为纸面上的深色字
  function text(str, x, y, o = {}) {
    const t = lettering(String(str), o.size || 8.5, o.color || (o.ink ? DARK : '#fff'), o.ink ? '' : INK, !!o.title);
    const ax = o.align === 'center' ? t.w / 2 : o.align === 'right' ? t.w - t.pad : t.pad;
    g.drawImage(t.c, x - ax, y - t.h / 2, t.w, t.h);
  }

  // ---------- 纸片与按钮 ----------
  const papers = {};
  function paper(x, y, w, h, fill, o = {}) {
    const key = [w, h, fill].join();
    const s = papers[key] || (papers[key] = GM.makeSprite(w + 6, h + 6, (p) => {
      const a = w / 2, b = h / 2, box = [[-a, -b], [a, -b], [a, b], [-a, b]];
      p.shape(box.map(([i, j]) => [i + 1.4, j + 1.8]), { fill: 'rgba(15,8,30,.45)', ink: null, hatch: 0, smooth: false });
      p.shape(box, { fill, smooth: false, hatch: 0.35, w: 1, jit: 0.6 });
    }));
    draw(s, x + w / 2, y + h / 2, { off: o.still ? -clock * 4.5 : 0 });
  }
  // 命中范围比画面大一圈，方便手指点
  function button(id, label, x, y, w, h, o = {}) {
    paper(x, y, w, h, o.fill || '#7ed08a');
    if (label) text(label, x + w / 2, y + h / 2, { size: o.size || 9, align: 'center', ink: !o.light });
    const m = o.margin === undefined ? 3 : o.margin;
    buttons.push({ id, x: x - m, y: y - m, w: w + m * 2, h: h + m * 2 });
  }
  const GREY = '#a7a9c2', YELLOW = '#ffd45c', ORANGE = '#ff9d4d';
  const dim = (a) => { g.fillStyle = `rgba(16,10,36,${a})`; g.fillRect(-20, -20, C.W + 40, C.H + 40); };

  // ---------- 光 ----------
  function makeGlow(r, rgb, alpha) {
    const c = GM.makeCanvas(r * 4, r * 4), k = c.getContext('2d');
    const d = k.createRadialGradient(r * 2, r * 2, 0, r * 2, r * 2, r * 2);
    d.addColorStop(0, `rgba(${rgb},${alpha})`); d.addColorStop(0.5, `rgba(${rgb},${alpha * 0.4})`); d.addColorStop(1, `rgba(${rgb},0)`);
    k.fillStyle = d; k.fillRect(0, 0, r * 4, r * 4);
    return { c, r };
  }
  const GLOW = {
    sun: makeGlow(30, '255,244,190', 0.85), moon: makeGlow(36, '170,185,255', 0.5), lamp: makeGlow(42, '255,170,80', 0.5), hook: makeGlow(24, '255,200,130', 0.28),
    gem: makeGlow(14, '100,210,255', 0.55), gold: makeGlow(26, '255,190,60', 0.32), fly: makeGlow(5, '200,255,110', 0.8),
  };
  // soft：普通叠色。蓝天上用 lighter 会过曝发青
  function glow(o, x, y, soft) {
    if (!soft) g.globalCompositeOperation = 'lighter';
    g.drawImage(o.c, x - o.r, y - o.r, o.r * 2, o.r * 2);
    g.globalCompositeOperation = 'source-over';
  }

  // ---------- 天空 ----------
  const playScene = GM.paintScene(C.GROUND_Y, 2024);
  const homeScene = GM.paintScene(HOME_GROUND, 77);
  const stars = (() => {
    const rng = GM.makeRng(5);
    return Array.from({ length: 60 }, () => ({ x: rng() * C.W, y: rng(), ph: rng() * 6.28, v: 0.7 + rng() * 1.6, s: 0.35 + rng() * 0.75 }));
  })();
  function drawStars(home) {
    const depth = home ? 105 : 40;
    stars.forEach((s, i) => {
      g.globalAlpha = 0.35 + 0.65 * Math.max(0, Math.sin(clock * s.v + s.ph));
      draw(S.star, s.x, 2 + s.y * depth, { scale: s.s, off: i });
    });
    g.globalAlpha = 1;
    const t = clock % 9; // 每 9 秒一颗流星
    if (t > 3 && t < 3.8) {
      const f = (t - 3) / 0.8, x = 90 + ((Math.floor(clock / 9) * 67) % 120) + f * 70, y = 4 + f * 26;
      g.strokeStyle = `rgba(255,248,210,${1 - f})`; g.lineWidth = 0.9; g.lineCap = 'round';
      g.beginPath(); g.moveTo(x - 16, y - 6); g.lineTo(x, y); g.stroke();
      draw(S.star, x, y);
    }
  }
  function drawSky(home) {
    g.drawImage(home ? homeScene : playScene, 0, 0, C.W, C.H);
    if (NIGHT) drawStars(home);
    const mx = home ? 282 : 100, my = home ? 26 : 19;
    glow(NIGHT ? GLOW.moon : GLOW.sun, mx + (NIGHT ? 3 : 0), my, !NIGHT);
    draw(NIGHT ? S.moon : S.sun, mx, my, { rot: Math.sin(clock * 0.8) * 0.05 });
    for (const [i, x0, y, v] of home ? [[0, 20, 24, 3.4], [1, 150, 84, 2.4], [2, 240, 58, 1.6], [1, 320, 96, 2.9]] : [[2, 60, 30, 1.6], [1, 200, 12, 3], [0, 330, 27, 4]]) {
      const s = S.clouds[i], span = C.W + s.w;
      draw(s, ((x0 + clock * v) % span) - s.w / 2, y, { off: i });
    }
    for (let i = 0; i < 2; i++) {
      const x = ((clock * 16 + i * 20) % 430) - 30, y = (home ? 70 : 24) + i * 6 + Math.sin(clock * 2.3 + i * 2) * 3;
      const up = Math.floor(clock * (NIGHT ? 7 : 4) + i) % 2;
      draw(NIGHT ? (up ? S.bat : S.batUp) : up ? S.bird : S.birdUp, x, y, { scale: 0.8 });
    }
  }
  // 白天是蝴蝶，晚上是萤火虫
  function drawButterflies(ground) {
    [[30, '#ff9cc4'], [92, '#fff3a0'], [236, '#ffffff'], [290, '#ffb35c']].forEach(([home, color], i) => {
      const x = home + Math.sin(clock * 0.6 + i * 2.1) * 13, y = ground - 11 + Math.sin(clock * 1.3 + i * 1.7) * 5;
      const flap = calm ? 1 : 0.35 + 0.65 * Math.abs(Math.sin(clock * 9 + i));
      g.fillStyle = color; g.strokeStyle = INK; g.lineWidth = 0.4;
      for (const s of [-1, 1]) { g.beginPath(); g.ellipse(x + s * 1.3 * flap, y, 1.4 * flap, 1.8, s * 0.4, 0, 7); g.fill(); g.stroke(); }
      stroke([[x, y - 1.2], [x, y + 1.4]], INK, 0.6);
    });
  }
  function drawFireflies(ground) {
    if (!NIGHT) return drawButterflies(ground);
    [16, 40, 62, 84, 108, 214, 238, 268, 300].forEach((home, i) => {
      const b = Math.sin(clock * 1.8 + i * 2.6);
      if (b < -0.2) return;
      const x = home + Math.sin(clock * 0.7 + i * 2.1) * 9, y = ground - 10 + Math.sin(clock * 1.1 + i * 1.7) * 6;
      glow(GLOW.fly, x, y);
      g.fillStyle = '#f2ffb0'; g.beginPath(); g.arc(x, y, 0.7, 0, 7); g.fill();
    });
  }

  // ---------- 物件 ----------
  let gemArt = S.diamond; // 当前角色的宝贝，每帧在 draw() 里更新
  function drawItem(o, held) {
    const off = o.look + o.r;
    if (o.type === 'diamond') glow(GLOW.gem, o.x, o.y);
    if (o.type === 'moleGem') glow(GLOW.gem, o.x, o.y - 7);
    if (o.type === 'goldL') glow(GLOW.gold, o.x, o.y);
    if (GM.ITEMS[o.type].moves) {
      const bob = held ? 0 : Math.abs(Math.sin(clock * 9)) * 1.2;
      if (o.type === 'moleGem') draw(gemArt, o.x - o.dir * 1.5, o.y - 9 - bob, { scale: 0.85 });
      return draw(o.type === 'golem' ? S.golem : S.mole, o.x, o.y - bob, { flip: o.dir < 0 });
    }
    const s = o.type === 'diamond' ? gemArt : S[o.type];
    draw(Array.isArray(s) ? s[o.look] : s, o.x, o.y, { off });
    if (o.type.startsWith('gold') || o.type === 'diamond') { // 偶尔闪一下
      const t = (clock * 0.7 + o.look * 0.7 + ((o.r * 7) % 5) * 0.4 + o.x * 0.01) % 3;
      if (t < 0.45) draw(S.star, o.x - o.r * 0.4, o.y - o.r * 0.45, { scale: 0.6 + Math.sin((t / 0.45) * Math.PI) * 1.2 });
    }
  }

  function stroke(pts, color, w) {
    g.strokeStyle = color; g.lineWidth = w; g.lineCap = g.lineJoin = 'round';
    g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke();
  }
  const inked = (pts, color, w) => { stroke(pts, INK, w + 1.2); stroke(pts, color, w); };

  function drawHook(game) {
    const h = game.hook, t = game.tip(), dx = Math.sin(h.angle), dy = Math.cos(h.angle), px = dy, py = -dx;
    const bx = t.x - dx * 6, by = t.y - dy * 6;
    if (NIGHT) glow(GLOW.hook, t.x, t.y);
    const wob = Math.sin(clock * 5) * Math.min(1, h.len / 120); // 绳子轻微晃动
    g.strokeStyle = INK; g.lineCap = 'round';
    for (const [c, w] of [[INK, 2], ['#ecd6a2', 1]]) {
      g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(P.x, P.y - 5); g.lineTo(P.x, P.y);
      g.quadraticCurveTo((P.x + bx) / 2 + px * wob, (P.y + by) / 2 + py * wob, bx, by); g.stroke();
    }
    if (h.item) drawItem(h.item, true);
    const open = h.item ? Math.min(h.item.r, 7) : 4.5;
    for (const s of [-1, 1]) {
      inked([[bx, by], [bx + px * s * open + dx * 3, by + py * s * open + dy * 3], [t.x + px * s * (open - 2) + dx * 2, t.y + py * s * (open - 2) + dy * 2]], '#dfe5f4', 1.1);
    }
    g.fillStyle = INK; g.beginPath(); g.arc(bx, by, 2.1, 0, 7); g.fill();
    g.fillStyle = '#9aa3bd'; g.beginPath(); g.arc(bx, by, 1.4, 0, 7); g.fill();
  }

  const isRock = (o) => o && GM.ITEMS[o.type].rock;
  function heroPose(game) {
    const h = game.hook;
    if (game.hero.rockLoss && (isRock(h.item) || clock < cryUntil)) return 'cry';
    if (clock < joyUntil) return 'happy';
    return h.item && game.retractSpeed() < 60 ? 'pull' : 'idle';
  }
  function drawMiner(game) {
    const h = game.hook, id = game.hero.id, pose = heroPose(game), art = GM.heroArt(id, pose);
    draw(S.rig, P.x, C.GROUND_Y);
    const hx = HERO_X + art.dx + (pose === 'pull' && !calm ? Math.sin(clock * 38) * 0.5 : 0);
    draw(GM.heroSprite(id, pose, 1, true), hx, FOOT_Y);
    // 右臂握着随绳长转动的摇把
    const a = h.len * 0.16, cx = 153, cy = C.GROUND_Y - 8.5, ex = cx + Math.cos(a) * 3.6, ey = cy + Math.sin(a) * 3.6;
    inked([[cx, cy], [ex, ey]], '#9aa3bd', 1);
    inked([[hx + art.shoulder[0], FOOT_Y + art.shoulder[1]], [ex - 2, ey + 1], [ex, ey]], art.arm, art.armW * 0.85);
    g.fillStyle = '#ffdcbc'; g.beginPath(); g.arc(ex, ey, 1.5, 0, 7); g.fill();
    if (pose === 'pull' || pose === 'cry') for (let i = 0; i < (pose === 'cry' ? 4 : 2); i++) { // 汗滴 / 眼泪飞溅
      const f = (clock * 1.5 + i * 0.27) % 1, s = pose === 'cry' && i % 2 ? 1 : -1;
      g.fillStyle = '#8ad6ff'; g.beginPath();
      g.ellipse(hx + art.head[0] + s * (6 + f * 8), FOOT_Y + art.head[1] - 2 - Math.sin(f * 3.1) * 5 + f * 7, 0.9, 1.4, 0, 0, 7); g.fill();
    }
    if (NIGHT && (Math.sin(clock * 9) + Math.sin(clock * 23) > -1.7 || calm)) glow(GLOW.lamp, P.x + 11, C.GROUND_Y - 8.6);
  }

  // 宠物在地面上跑，嘴里叼着刚挖出来的东西
  function drawPet(game) {
    const p = game.pet;
    if (!p) return;
    const y = C.GROUND_Y + 1, hop = calm || p.phase === 'dig' ? 0 : Math.abs(Math.sin(clock * 14)) * 2;
    if (p.phase === 'dig') {
      draw(GM.petSprite(p.who, 'run'), p.x - p.dir * 6, y, { flip: p.dir < 0, rot: calm ? 0 : p.dir * (0.18 + Math.sin(clock * 30) * 0.06) });
      g.globalAlpha = 0.35 + p.t * 0.65; drawItem(p.item, true); g.globalAlpha = 1;
      if (Math.random() < 0.3) burst(p.x, C.GROUND_Y + 2, 2, T.dust, 30);
      return;
    }
    draw(GM.petSprite(p.who, 'run'), p.x, y - hop, { flip: p.dir < 0 });
    if (p.item) {
      const s = p.item.type === 'diamond' ? gemArt : S[p.item.type][p.item.look];
      draw(s, p.x + p.dir * 17, y - 9 - hop, { scale: Math.min(0.9, 6 / p.item.r) });
    }
    if (p.phase !== 'out') text(PET_NAME[p.who] + '来帮忙啦', Math.max(40, Math.min(280, p.x)), y - 29 - hop, { size: 7.5, align: 'center', color: '#ffe9a6' });
  }
  const PET_NAME = { bumbie: 'Bumbie', wowo: '喔喔' };

  // ---------- 特效 ----------
  function burst(x, y, n, colors, speed) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.28, v = speed * (0.3 + Math.random());
      particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - speed * 0.4, life: 0.4 + Math.random() * 0.5, c: colors[i % colors.length], s: 0.6 + Math.random() * 0.9 });
    }
  }
  const POP = { rich: '#ffe45c', coin: '#b6ff7a', poor: '#d5dbe6', loss: '#ff8f80' };
  function onEvent(e) {
    if (e.type === 'petTap') petJoy[e.who] = clock + 1.2;
    if (e.type === 'start') { particles = []; popups = []; booms = []; shake = cryUntil = joyUntil = 0; }
    if (e.type === 'grab') burst(e.x, e.y, 9, isRock({ type: e.item }) ? ['#a9acc0', T.dust[1]] : ['#ffdc4a', T.dust[0]], 35);
    if (e.type === 'gain') {
      popups.push({ label: e.label, life: 1.4, color: POP[e.grade], big: e.grade === 'rich' || e.grade === 'loss' });
      if (e.grade === 'loss') cryUntil = clock + 2;
      else if (e.grade !== 'poor') { joyUntil = clock + 1; burst(P.x, P.y - 8, e.grade === 'rich' ? 24 : 10, ['#ffdc4a', '#fffbd0', '#f6b81f'], 55); }
    }
    if (e.type === 'boom') {
      burst(e.x, e.y, e.r * 1.3, ['#fff3a0', '#ff8a2a', '#e2493a', '#4a4a65'], e.r * 2.2);
      booms.push({ x: e.x, y: e.y, r: e.r, t: 0, spin: Math.random() * 6 });
      shake = 0.35;
    }
  }
  function stepFx(dt) {
    shake = Math.max(0, shake - dt);
    for (const p of particles) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 130 * dt; p.life -= dt; }
    for (const p of popups) p.life -= dt;
    for (const b of booms) b.t += dt * 2;
    particles = particles.filter((p) => p.life > 0);
    popups = popups.filter((p) => p.life > 0);
    booms = booms.filter((b) => b.t < 1);
  }
  function drawFx() {
    for (const b of booms) { // 漫画式爆炸
      const rad = b.r * Math.min(1, 0.4 + b.t * 1.6);
      g.globalAlpha = Math.min(1, (1 - b.t) * 2);
      for (const [k, c] of [[1, '#e8503a'], [0.72, '#ffa63d'], [0.42, '#fff3b0']]) {
        g.beginPath();
        for (let i = 0; i < 22; i++) {
          const a = b.spin + (i / 22) * 6.283, d = rad * k * (i % 2 ? 0.68 : 0.95 + 0.12 * Math.sin(i * 5 + b.spin));
          g.lineTo(b.x + Math.cos(a) * d, b.y + Math.sin(a) * d);
        }
        g.closePath(); g.fillStyle = c; g.fill();
        if (k === 1) { g.strokeStyle = INK; g.lineWidth = 1.2; g.lineJoin = 'round'; g.stroke(); }
      }
      text('轰！', b.x, b.y, { size: b.r > 20 ? 18 : 10, align: 'center', title: true });
      g.globalAlpha = 1;
    }
    for (const p of particles) { g.fillStyle = p.c; g.beginPath(); g.arc(p.x, p.y, p.s, 0, 7); g.fill(); }
    popups.forEach((p, i) => text(p.label, 172, 34 - (1.4 - p.life) * 12 - i * 3, { size: p.big ? 13 : 10, color: p.color }));
  }

  // ---------- 界面 ----------
  function drawHud(game) {
    text('金钱', 6, 9); text('$' + game.money, 25, 9, { color: game.money >= game.goal ? '#b6ff7a' : '#ffe45c', size: 10 });
    text('目标', 6, 21); text('$' + game.goal, 25, 21, { color: '#ffc68a', size: 10 });
    text(game.hero.perk, 6, 32, { size: 7, color: '#ffd9ef' });
    if (game.relay) text('全家接力', 314, 32, { align: 'right', size: 7, color: '#ffd9ef' });
    if (game.combo > 1) text(`连击 ×${game.combo}　+${Math.round((game.comboMul() - 1) * 100)}%`, 6, 43, { size: 8.5, color: '#ffb35c' });
    let bx = 44;
    for (const id of Object.keys(game.buffs)) { draw(S[id], bx, 32, { scale: 0.75 }); bx += 11; }
    const hurry = game.time <= 10 && game.state === 'play';
    text('时间', 290, 9, { align: 'right' });
    text(Math.ceil(game.time), 314, 9, { align: 'right', size: hurry && Math.floor(clock * 4) % 2 ? 13 : 10, color: hurry ? '#ff8f80' : '#fff' });
    text('第 ' + game.level + ' 关', 314, 21, { align: 'right' });
    button('mute', '', 220, 5, 18, 15, { fill: GREY });
    stroke([[225, 11], [227, 11], [230, 8.5], [230, 16.5], [227, 14], [225, 14], [225, 11]], DARK, 1);
    if (GM.audio.isMuted()) stroke([[232, 10.5], [235, 14.5]], '#c43a3a', 1.2), stroke([[235, 10.5], [232, 14.5]], '#c43a3a', 1.2);
    else stroke([[232.5, 10.5], [233.6, 12.5], [232.5, 14.5]], DARK, 1);
    button('pause', '', 244, 5, 18, 15, { fill: GREY });
    stroke([[251, 9], [251, 16]], DARK, 1.8); stroke([[255, 9], [255, 16]], DARK, 1.8);
    button('dynamite', '', 194, 36, 36, 19, { fill: game.hook.item && game.dynamite > 0 ? ORANGE : GREY });
    draw(S.dynamite, 203, 45.5);
    text('×' + game.dynamite, 210, 45.5, { ink: true, size: 9.5 });
    if (game.canFinish()) button('finish', '过关 +$' + game.timeBonus(), 238, 36, 62, 19, { size: 8.5 });
  }

  const heroName = (id) => GM.HEROES.find((h) => h.id === id).name;
  function drawHome(info) {
    drawSky(true);
    drawFireflies(HOME_GROUND);
    const bounce = (i) => (calm ? 0 : Math.abs(Math.sin(clock * 2.4 + i * 0.9)) * 3);
    draw(S.goldL[0], 9, 138, { scale: 1.1 }); draw(S.goldL[2], 300, 137, { scale: 1.1 }); draw(S.goldM[1], 281, 142);
    // 两只宠物小小地挨着坐在一边，不写名字，免得像可选角色；点一下会叫
    [['wowo', 54], ['bumbie', 36]].forEach(([id, x], i) => {
      const hop = clock < petJoy[id] && !calm ? Math.abs(Math.sin(clock * 11)) * 5 : 0;
      draw(GM.petSprite(id, 'sit', 0.9), x, HOME_GROUND + 3 - hop, { off: i * 2 });
      buttons.push({ id: 'pet_' + id, x: x - 9, y: 118, w: 19, h: 34 });
    });
    GM.HEROES.forEach((h, i) => {
      const x = 98 + i * 64, s = GM.heroSprite(h.id, h.id === 'freya' ? 'idle' : 'happy', 1.75);
      if (h.id !== 'freya' || calm) return draw(s, x, HOME_GROUND + 2 - bounce(i), { off: i });
      // 宝宝在草地上来回爬
      draw(s, x - 3 + Math.sin(clock * 0.8) * 8, HOME_GROUND + 2, { flip: Math.cos(clock * 0.8) < 0 });
    });
    text('黄金矿工', 160, 29 + (calm ? 0 : Math.sin(clock * 1.5)), { size: 36, align: 'center', color: '#ffd23f', title: true });
    text(T.subtitle, 160, 56, { size: 9, align: 'center', color: '#ffe9b8' });
    const best = [info.best && '最高纪录 $' + info.best, info.bestRelay && '接力纪录 $' + info.bestRelay].filter(Boolean).join('　');
    if (best) text(best, 160, 68, { size: 8, align: 'center', color: '#b6ff7a' });
    const s = info.save;
    if (s) {
      text(`存档：${s.relay ? '全家接力' : heroName(s.hero)} · 第 ${s.level} 关 · $${s.money}`, 160, 79, { size: 8, align: 'center', color: '#fff3c4' });
      button('continue', '继续游戏', 82, 157, 92, 25, { size: 15, fill: YELLOW, margin: 4 });
      button('select', '新的一局', 184, 159, 58, 21, { size: 10, fill: GREY, margin: 4 });
    } else button('primary', '开始游戏', 114, 157, 92, 25, { size: 15, fill: YELLOW, margin: 5 });
    text(touch ? '点屏幕放钩子，点炸药炸掉重物' : '空格 / 点击 放钩子　↑ 用炸药　P 暂停　M 声音', 160, 191.5, { size: 7.5, align: 'center', color: '#f3e2ff' });
  }

  function drawSelect(game, info) {
    drawSky(true);
    dim(T.dim);
    text('选择你的矿工', 160, 13, { size: 15, align: 'center', color: '#ffd23f', title: true });
    GM.HEROES.forEach((h, i) => {
      const on = h === game.hero, x = 9 + i * 103, y = on ? 24 : 27, cx = x + 48;
      paper(x, y, 96, 138, on ? '#ffe9a6' : '#cfc6dc');
      draw(GM.heroSprite(h.id, on ? 'happy' : 'idle', 1.75), cx, y + 67, { off: i });
      draw(S[h.gem], x + 82, y + 17, { scale: 1.15, rot: 0.15 }); // 该角色的宝贝
      text(h.name, cx, y + 78, { size: 12, align: 'center', ink: true });
      paper(cx - 27, y + 87, 54, 13, on ? ORANGE : GREY);
      text(h.perk, cx, y + 93.5, { size: 9, align: 'center', ink: true });
      h.lines.forEach((l, n) => text(l, cx, y + 108 + n * 10.5, { size: 8, align: 'center', ink: true }));
      buttons.push({ id: 'hero' + i, x: x - 2, y: 22, w: 101, h: 144 });
    });
    if (info.save) text('开新局会覆盖存档', 312, 14, { size: 7, align: 'right', color: '#ffc68a' });
    button('home', '返回', 9, 173, 44, 19, { fill: GREY });
    button('primary', '出发挖矿！', 114, 171, 92, 23, { size: 13, fill: YELLOW });
    button('relay', '全家接力 每关换人', 218, 173, 93, 19, { size: 9, fill: ORANGE });
  }

  function drawReady(game) {
    paper(88, 86, 144, 78, CREAM);
    text('第 ' + game.level + ' 关', 160, 100, { size: 15, align: 'center', ink: true, title: true });
    text('目标金额 $' + game.goal, 160, 118, { size: 11.5, align: 'center', ink: true, color: '#b3541e' });
    text(game.resumed ? '接着挖，还剩 ' + Math.ceil(game.time) + ' 秒' : '限时 ' + C.LEVEL_TIME + ' 秒，早过关有奖金', 160, 134, { size: 8.5, align: 'center', ink: true });
    text(`${game.relay ? '这一棒：' : ''}${game.hero.name} · ${game.hero.perk}`, 160, 149, { size: 8.5, align: 'center', ink: true });
  }
  function drawResult(game, info) {
    const win = game.state === 'clear';
    dim(0.5);
    paper(58, 66, 204, 100, CREAM);
    draw(GM.heroSprite(game.hero.id, win ? 'happy' : 'cry', 1.75), 97, 143);
    text(win ? '过关！' : '时间到', 190, 82, { size: 20, align: 'center', ink: true, title: true, color: win ? '#2f8a4a' : '#c43a3a' });
    text('金钱 $' + game.money, 190, 103, { size: 11, align: 'center', ink: true, color: '#b3541e' });
    text(!win ? '还差 $' + (game.goal - game.money) : game.bonus && game.bonus.value ? `剩 ${game.bonus.sec} 秒，奖金 +$${game.bonus.value}` : '目标 $' + game.goal, 190, 117, { align: 'center', ink: true });
    if (win) button('primary', '去商店', 155, 136, 70, 20, { size: 11, fill: YELLOW });
    else {
      text(info.isBest ? '新纪录！' : (game.relay ? '接力纪录 $' + info.bestRelay : '最高纪录 $' + info.best), 190, 128, { size: 7.5, align: 'center', ink: true });
      button('primary', '再来一局', 136, 138, 58, 20, { size: 10, fill: YELLOW });
      button('select', '换矿工', 202, 138, 50, 20, { size: 10 });
    }
  }
  function drawShop(game) {
    dim(0.45);
    paper(6, 62, 308, 132, CREAM);
    text('矿工商店', 14, 75, { size: 14, ink: true, title: true });
    text('金钱 $' + game.money, 305, 71, { align: 'right', ink: true, color: '#b3541e' });
    text('下关目标 $' + GM.goalFor(game.level + 1), 305, 81.5, { align: 'right', size: 8, ink: true });
    if (game.relay) text('下一棒：' + game.nextHero().name, 90, 76, { size: 9, ink: true, color: '#2f6a8a' });
    game.shopItems().forEach((s, i) => {
      const x = 13 + i * 59.5, y = 91, w = 55, h = 70, ok = !s.owned && !s.useless && s.affordable;
      button('buy' + i, '', x, y, w, h, { fill: ok ? '#ffdf9a' : '#cdc6d2', margin: 1 });
      draw(S['big_' + s.id], x + w / 2, y + 14);
      text(s.name, x + w / 2, y + 34, { size: 9.5, align: 'center', ink: true });
      text(s.desc, x + w / 2, y + 46, { size: 7, align: 'center', ink: true });
      const tag = s.useless ? '用不上' : s.owned ? '已购买' : '$' + s.price;
      text(tag, x + w / 2, y + 59, { size: 9.5, align: 'center', ink: true, color: s.owned ? '#2f8a4a' : ok ? '#b3541e' : '#8a3a4a' });
    });
    text(touch ? '点一下就能购买' : '按 1-5 或点击购买', 14, 179, { size: 8, ink: true });
    text('炸药 ×' + game.dynamite, 178, 179, { align: 'right', ink: true });
    button('primary', '继续挖矿', 218, 168, 84, 20, { size: 11.5, fill: YELLOW });
  }
  function drawPause() {
    dim(0.5);
    paper(88, 76, 144, 72, CREAM);
    text('暂停', 160, 95, { size: 19, align: 'center', ink: true, title: true });
    button('primary', '继续', 98, 116, 58, 21, { size: 11, fill: YELLOW });
    button('home', '回首页', 166, 116, 56, 21, { size: 10, fill: GREY });
  }

  GM.view = {
    init(canvas) { g = canvas.getContext('2d'); },
    onEvent,
    draw(game, dt, info) {
      if (game.state !== 'pause') { clock += dt; stepFx(dt); }
      buttons = [];
      g.setTransform(RES, 0, 0, RES, 0, 0);
      if (game.state === 'title') return drawHome(info);
      if (game.state === 'select') return drawSelect(game, info);
      if (shake > 0 && !calm && game.state !== 'pause') {
        const j = () => (Math.random() - 0.5) * 10 * shake;
        g.drawImage(playScene, 0, 0, C.W, C.H); // 垫一层，抖动时边缘不露底
        g.translate(j(), j());
      }
      gemArt = S[game.hero.gem];
      const shop = game.state === 'shop';
      drawSky(false);
      if (!shop) for (const o of game.items) drawItem(o);
      drawMiner(game);
      if (!shop) drawPet(game);
      drawHook(game);
      drawFireflies(C.GROUND_Y);
      drawFx();
      g.setTransform(RES, 0, 0, RES, 0, 0);
      if (!shop) drawHud(game);
      if (game.state === 'ready') drawReady(game);
      else if (game.state !== 'play') {
        buttons = []; // 弹窗盖住时，下面的按钮不可点
        if (shop) drawShop(game);
        else if (game.state === 'pause') drawPause();
        else drawResult(game, info);
      }
    },
    // 后画的按钮在上层，所以倒序命中
    hit(x, y) {
      for (let i = buttons.length - 1; i >= 0; i--) {
        const b = buttons[i];
        if (x >= b.x && x < b.x + b.w && y >= b.y && y < b.y + b.h) return b.id;
      }
      return null;
    },
  };
})(window);
