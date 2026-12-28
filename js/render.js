// 绘制。场景先画到 320×200 的低清画布，再 4 倍放大到主画布；
// 文字在主画布上按 2 倍像素绘制，中文才能既有颗粒感又看得清。
(function (root) {
  const GM = root.GM, C = GM.CFG, S = GM.sprites, P = C.PIVOT;
  const SCALE = 4, TEXT_PX = 2;
  const low = GM.makeCanvas(C.W, C.H), g = low.getContext('2d');
  g.imageSmoothingEnabled = false;
  let out = null;
  let clock = 0;
  let buttons = [];      // 本帧可点击区域 {id,x,y,w,h}
  let texts = [];        // 本帧文字，场景放大后再画
  let particles = [], popups = [], rings = [], shake = 0;

  const rect = (x, y, w, h, c, ctx = g) => { ctx.fillStyle = c; ctx.fillRect(Math.round(x), Math.round(y), w, h); };
  const sprite = (s, cx, cy, flip) => {
    const x = Math.round(cx - s.width / 2), y = Math.round(cy - s.height / 2);
    if (!flip) return g.drawImage(s, x, y);
    g.save(); g.translate(x + s.width, y); g.scale(-1, 1); g.drawImage(s, 0, 0); g.restore();
  };
  function line(x0, y0, x1, y1, c) { // 无抗锯齿直线
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))));
    g.fillStyle = c;
    for (let i = 0; i <= n; i++) g.fillRect(Math.round(x0 + ((x1 - x0) * i) / n), Math.round(y0 + ((y1 - y0) * i) / n), 1, 1);
  }

  // ---------- 文字 ----------
  const cache = new Map();
  function glyphs(str, size, color, outline) {
    const key = [str, size, color, outline].join('|');
    if (cache.has(key)) return cache.get(key);
    if (cache.size > 400) cache.clear();
    const font = `bold ${size}px "Microsoft YaHei","PingFang SC","Noto Sans CJK SC","Noto Sans SC",sans-serif`;
    const m = GM.makeCanvas(1, 1).getContext('2d');
    m.font = font;
    const w = Math.ceil(m.measureText(str).width) + 4, h = Math.ceil(size * 1.4) + 4;
    const c = GM.makeCanvas(w, h), t = c.getContext('2d', { willReadFrequently: true });
    t.font = font; t.textBaseline = 'middle';
    t.fillText(str, 2, h / 2);
    const src = t.getImageData(0, 0, w, h).data;
    t.clearRect(0, 0, w, h);
    const on = (x, y) => x >= 0 && y >= 0 && x < w && y < h && src[(y * w + x) * 4 + 3] > 115; // 二值化去掉抗锯齿
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (on(x, y)) t.fillStyle = color;
      else if (outline && (on(x - 1, y) || on(x + 1, y) || on(x, y - 1) || on(x, y + 1) || on(x - 1, y - 1) || on(x + 1, y + 1) || on(x + 1, y - 1) || on(x - 1, y + 1))) t.fillStyle = outline;
      else continue;
      t.fillRect(x, y, 1, 1);
    }
    cache.set(key, c);
    return c;
  }
  // x,y 为逻辑坐标（y 是文字中线）；size 单位是半个逻辑像素
  function text(str, x, y, o = {}) {
    texts.push({ str: String(str), x, y, size: o.size || 16, color: o.color || '#fff', outline: o.outline === undefined ? '#2b1a12' : o.outline, align: o.align || 'left' });
  }
  function flushTexts() {
    for (const t of texts) {
      const c = glyphs(t.str, t.size, t.color, t.outline);
      const w = c.width * TEXT_PX, h = c.height * TEXT_PX;
      const x = t.x * SCALE - (t.align === 'center' ? w / 2 : t.align === 'right' ? w : 0);
      out.drawImage(c, Math.round(x / 2) * 2, Math.round((t.y * SCALE - h / 2) / 2) * 2, w, h);
    }
    texts = [];
  }

  // ---------- 背景 ----------
  function hills(ctx, base, amp, color, light, f, ph) {
    for (let x = 0; x < C.W; x++) {
      const h = Math.round(base + amp * (Math.sin(x * f + ph) + 0.5 * Math.sin(x * f * 2.3 + ph * 2)));
      rect(x, C.GROUND_Y - h, 1, h, color, ctx);
      rect(x, C.GROUND_Y - h, 1, 2, light, ctx);
    }
  }
  function tree(ctx, x, h) {
    const y = C.GROUND_Y;
    rect(x - 1, y - h, 3, h, '#33233a', ctx);
    rect(x + 1, y - h, 1, h, '#20162a', ctx);
    [[-6, -h - 5, 13, 8], [-4, -h - 9, 9, 5], [-2, -h - 11, 5, 3]].forEach(([dx, dy, w, hh]) => rect(x + dx, y + dy, w, hh, '#12323f', ctx));
    rect(x - 1, y - h - 5, 7, 4, '#1d4a52', ctx); // 月亮在右，受光面朝右
    rect(x - 1, y - h - 9, 5, 3, '#1d4a52', ctx);
    rect(x + 1, y - h - 10, 2, 1, '#4f8a8c', ctx);
  }
  const sky = GM.makeCanvas(C.W, C.GROUND_Y);
  const land = GM.makeCanvas(C.W, C.H);
  (function buildBackground() {
    const k = sky.getContext('2d');
    const bands = ['#0b1030', '#10183f', '#18224f', '#232d61', '#333a74', '#494784'];
    const bh = C.GROUND_Y / bands.length;
    for (let y = 0; y < C.GROUND_Y; y++) for (let x = 0; x < C.W; x++) {
      const f = y / bh, i = Math.floor(f);
      // 色带交界处用棋盘抖动过渡
      const next = f - i > 0.8 && (x + y) % 2 === 0;
      rect(x, y, 1, 1, bands[Math.min(bands.length - 1, i + (next ? 1 : 0))], k);
    }
    const l = land.getContext('2d'), rng = GM.makeRng(2024);
    hills(l, 13, 5, '#222c54', '#33406e', 0.021, 1);
    hills(l, 6, 3, '#172844', '#24405a', 0.037, 4);
    tree(l, 22, 9); tree(l, 45, 6); tree(l, 262, 7); tree(l, 292, 10);

    const soil = ['#5c4150', '#4c3547', '#3e2b3e', '#312235', '#261a2c'];
    const top = C.GROUND_Y, sh = (C.H - top) / soil.length;
    for (let x = 0; x < C.W; x++) for (let y = top; y < C.H; y++) {
      const wave = Math.sin(x * 0.05 + y * 0.02) * 3 + Math.sin(x * 0.13) * 1.5;
      const f = Math.max(0, (y - top + wave) / sh), i = Math.floor(f);
      const next = f - i > 0.86 && (x + y) % 2 === 0;
      rect(x, y, 1, 1, soil[Math.min(soil.length - 1, i + (next ? 1 : 0))], l);
    }
    for (let i = 0; i < 420; i++) { // 土里的碎粒
      const x = Math.floor(rng() * C.W), y = top + 8 + Math.floor(rng() * (C.H - top - 8));
      rect(x, y, rng() < 0.3 ? 2 : 1, 1, rng() < 0.5 ? 'rgba(200,180,230,.16)' : 'rgba(40,18,8,.28)', l);
    }
    for (let i = 0; i < 26; i++) { // 小石子
      const x = Math.floor(rng() * C.W), y = top + 14 + Math.floor(rng() * (C.H - top - 20));
      rect(x, y, 3, 2, 'rgba(50,26,14,.4)', l);
      rect(x, y, 2, 1, 'rgba(200,180,230,.2)', l);
    }
    for (let x = 0; x < C.W; x++) { // 草皮
      const d = 4 + Math.floor(rng() * 3);
      rect(x, top, 1, d, '#1f5a4a', l);
      rect(x, top, 1, 2, '#3d8a66', l);
      rect(x, top + d, 1, 1, '#143a36', l);
      if (rng() < 0.3) rect(x, top - 1 - Math.floor(rng() * 2), 1, 2, '#2f7558', l);
    }
    for (const [x, c] of [[12, '#a05a94'], [34, '#9aa6d6'], [70, '#b39a5e'], [88, '#a05a94'], [214, '#9aa6d6'], [233, '#b39a5e'], [276, '#a05a94'], [308, '#9aa6d6']]) {
      rect(x, top - 3, 1, 3, '#1d4a42', l);
      rect(x - 1, top - 4, 3, 1, c, l); rect(x, top - 5, 1, 3, c, l);
      rect(x, top - 4, 1, 1, '#d9c27a', l);
    }
  })();

  // ---------- 夜光 ----------
  // 分级 + 棋盘抖动的光晕，叠加混合；保持像素感，不用平滑渐变
  function makeGlow(r, rgb, alpha) {
    const c = GM.makeCanvas(r * 2 + 1, r * 2 + 1), k = c.getContext('2d'), levels = 4;
    for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) {
      const f = (1 - Math.hypot(x, y) / r) * levels;
      if (f <= 0) continue;
      const lv = Math.floor(f) + (f % 1 > 0.7 && (x + y) % 2 === 0 ? 1 : 0);
      if (lv > 0) rect(x + r, y + r, 1, 1, `rgba(${rgb},${(alpha * lv) / levels})`, k);
    }
    return c;
  }
  const GLOW = {
    moon: makeGlow(34, '150,175,255', 0.32),
    lamp: makeGlow(38, '255,160,60', 0.36),
    hook: makeGlow(26, '255,190,110', 0.2),
    gem: makeGlow(13, '90,200,255', 0.38),
    gold: makeGlow(24, '255,180,40', 0.2),
    fly: makeGlow(4, '190,255,90', 0.5),
  };
  function glow(c, x, y) {
    g.globalCompositeOperation = 'lighter';
    g.drawImage(c, Math.round(x - c.width / 2), Math.round(y - c.height / 2));
    g.globalCompositeOperation = 'source-over';
  }

  const stars = (() => {
    const rng = GM.makeRng(77);
    return Array.from({ length: 75 }, () => ({
      x: Math.floor(rng() * C.W), y: Math.floor(rng() * 44), ph: rng() * 6.28, v: 0.8 + rng() * 2,
      big: rng() < 0.12, c: rng() < 0.2 ? '#ffe9b8' : rng() < 0.3 ? '#a9c4ff' : '#ffffff',
    }));
  })();
  function drawStars() {
    for (const s of stars) {
      const b = Math.sin(clock * s.v + s.ph);
      g.globalAlpha = b > 0.3 ? 1 : b > -0.5 ? 0.6 : 0.25;
      rect(s.x, s.y, 1, 1, s.c);
      if (s.big && b > 0.3) { g.globalAlpha = 0.45; rect(s.x - 1, s.y, 3, 1, s.c); rect(s.x, s.y - 1, 1, 3, s.c); }
    }
    g.globalAlpha = 1;
    const t = clock % 9; // 每 9 秒一颗流星
    if (t > 3 && t < 3.7) {
      const f = (t - 3) / 0.7, x = 60 + (Math.floor(clock / 9) * 67) % 130 + f * 70, y = 4 + f * 26;
      for (let i = 0; i < 14; i++) { g.globalAlpha = (1 - i / 14) * (1 - f * 0.6); rect(x - i, y - i * 0.37, 1, 1, '#e6efff'); }
      g.globalAlpha = 1;
    }
  }
  function drawMoon() {
    const x = 226, y = 19;
    glow(GLOW.moon, x, y);
    for (let dy = -10; dy <= 10; dy++) for (let dx = -10; dx <= 10; dx++) {
      if (Math.hypot(dx, dy) > 10.3) continue;
      const lit = Math.hypot(dx + 5, dy + 3) > 9.6; // 被错位的圆切出月牙
      if (lit) rect(x + dx, y + dy, 1, 1, Math.hypot(dx + 4, dy + 2.4) < 10.4 ? '#d9d3b4' : '#fff6d0');
    }
    rect(x + 6, y + 2, 2, 1, '#d9d3b4'); rect(x + 4, y + 7, 1, 1, '#d9d3b4');
  }
  function drawSky() {
    g.drawImage(sky, 0, 0);
    drawStars();
    drawMoon();
    // [精灵, 起始x, y, 速度]：远处的小云更慢
    for (const [i, x0, y, v] of [[2, 100, 24, 1.5], [2, 280, 32, 1.8], [1, 20, 32, 3], [1, 190, 5, 3.4], [0, 90, 6, 4.2]]) {
      const s = S.clouds[i], span = C.W + s.width;
      g.drawImage(s, Math.round(((x0 + clock * v) % span) - s.width), y);
    }
    for (let i = 0; i < 2; i++) { // 蝙蝠
      const x = Math.round((clock * 17 + i * 18) % 420) - 30, y = 22 + i * 6 + Math.round(Math.sin(clock * 2.3 + i * 2) * 3);
      const up = Math.floor(clock * 9 + i) % 2 ? -1 : 1, c = '#0a0a1c';
      rect(x - 1, y, 3, 2, c); rect(x - 1, y - 1, 1, 1, c); rect(x + 1, y - 1, 1, 1, c);
      rect(x - 3, y + (up < 0 ? -1 : 0), 2, 1, c); rect(x + 2, y + (up < 0 ? -1 : 0), 2, 1, c);
      rect(x - 4, y + up, 1, 1, c); rect(x + 4, y + up, 1, 1, c);
    }
  }
  function drawFireflies() {
    for (let i = 0; i < 9; i++) {
      const home = [16, 40, 62, 84, 108, 206, 238, 268, 300][i];
      const x = home + Math.sin(clock * 0.7 + i * 2.1) * 9, y = 50 + Math.sin(clock * 1.1 + i * 1.7) * 6;
      if (Math.sin(clock * 1.8 + i * 2.6) < -0.2) continue; // 忽明忽暗
      glow(GLOW.fly, x, y);
      rect(x, y, 1, 1, '#eaff9a');
    }
  }
  // 挂在绞盘架右侧的提灯，是地面的主光源
  function drawLantern() {
    const x = 171, y = 49;
    line(167, y - 3, x, y - 3, '#6b4022');
    rect(x, y - 3, 1, 2, '#2b1a12');
    rect(x - 2, y - 1, 5, 7, '#2b1a12');
    rect(x - 1, y, 3, 5, '#ffb13d'); rect(x, y + 1, 1, 3, '#fff6c4');
    if (Math.sin(clock * 9) + Math.sin(clock * 23) > -1.5) glow(GLOW.lamp, x, y + 2); // 偶尔闪烁
  }

  // ---------- 物件 ----------
  function drawItem(o, held) {
    if (o.type === 'diamond') glow(GLOW.gem, o.x, o.y);
    if (o.type === 'moleGem') glow(GLOW.gem, o.x, o.y - 6);
    if (o.type === 'goldL') glow(GLOW.gold, o.x, o.y);
    const s = S[o.type === 'moleGem' ? 'mole' : o.type];
    if (GM.ITEMS[o.type].moves) {
      const bob = !held && Math.floor(clock * 8) % 2 ? 1 : 0;
      sprite(s, o.x, o.y - bob, o.dir < 0);
      if (o.type === 'moleGem') sprite(S.diamond, o.x - o.dir * 2, o.y - 6 - bob);
      return;
    }
    sprite(Array.isArray(s) ? s[o.look] : s, o.x, o.y);
    // 金子和钻石不时闪一下
    if (o.type.startsWith('gold') || o.type === 'diamond') {
      const t = (clock * 0.8 + o.look * 0.7 + (o.r * 7 % 5) * 0.4) % 3;
      if (t < 0.3) {
        const x = Math.round(o.x - o.r * 0.4), y = Math.round(o.y - o.r * 0.45);
        rect(x - 2, y, 5, 1, '#fff'); rect(x, y - 2, 1, 5, '#fff');
      }
    }
  }

  function drawHook(game) {
    const h = game.hook, t = game.tip(), dx = Math.sin(h.angle), dy = Math.cos(h.angle), px = dy, py = -dx;
    const bx = t.x - dx * 6, by = t.y - dy * 6;
    glow(GLOW.hook, t.x, t.y);
    line(P.x + 1, P.y, bx + 1, by, '#3b2415');
    line(P.x, P.y, bx, by, '#e8d2a0');
    if (h.item) drawItem(h.item, true);
    const open = h.item ? Math.min(h.item.r, 6) : 4;
    for (const s of [-1, 1]) {
      const ex = bx + px * s * open + dx * 4, ey = by + py * s * open + dy * 4;
      const fx = t.x + px * s * (open - 2) + dx * 2, fy = t.y + py * s * (open - 2) + dy * 2;
      line(bx + 1, by + 1, ex + 1, ey + 1, '#2b2b36'); line(ex + 1, ey + 1, fx + 1, fy + 1, '#2b2b36');
      line(bx, by, ex, ey, '#dfe5ee'); line(ex, ey, fx, fy, '#dfe5ee');
    }
    rect(bx - 1, by - 1, 3, 3, '#8d95a5');
  }

  function drawMiner(game) {
    const h = game.hook, y = C.GROUND_Y;
    const pulling = h.mode === 'retract', heavy = pulling && h.item && game.retractSpeed() < 50;
    // 木台与绞盘
    rect(126, y - 2, 60, 3, '#2b1a12'); rect(127, y - 2, 58, 2, '#c08347'); rect(127, y - 1, 58, 1, '#8a5a30');
    for (const x of [136, 150, 164, 178]) rect(x, y - 2, 1, 2, '#6b4022');
    rect(153, y - 13, 2, 11, '#6b4022'); rect(166, y - 13, 2, 11, '#6b4022');
    rect(152, y - 14, 17, 2, '#8a5a30');
    rect(155, y - 11, 11, 7, '#2b1a12'); rect(156, y - 10, 9, 5, '#d9b877');
    const roll = Math.floor(h.len / 2) % 3;
    for (let x = 156 + roll; x < 165; x += 3) rect(x, y - 10, 1, 5, '#a67f45');
    rect(P.x, y - 5, 1, 5, '#e8d2a0');
    // 矿工；拉重物时身体抖动
    const wob = heavy ? Math.floor(clock * 10) % 2 : 0;
    g.drawImage(S.miner, 130 - wob, y - 2 - S.miner.height);
    // 摇把随绳长转动
    const a = h.len * 0.16, cx = 152, cy = y - 8, hx = cx + Math.cos(a) * 4, hy = cy + Math.sin(a) * 4;
    line(142 - wob, y - 10, hx, hy, '#2b1a12'); line(142 - wob, y - 9, hx, hy + 1, '#d8432f');
    line(cx, cy, hx, hy, '#8d95a5');
    rect(hx - 1, hy - 1, 3, 3, '#f2b98a');
    if (heavy) for (let i = 0; i < 2; i++) { // 汗滴
      const f = (clock * 1.6 + i * 0.5) % 1;
      rect(131 - f * 5 - i * 2, y - 19 - Math.sin(f * 3.1) * 4, 1, 2, '#bff0ff');
    }
  }

  // ---------- 特效 ----------
  function burst(x, y, n, colors, speed) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.28, v = speed * (0.3 + Math.random());
      particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - speed * 0.4, life: 0.4 + Math.random() * 0.5, c: colors[i % colors.length], s: Math.random() < 0.4 ? 2 : 1 });
    }
  }
  function onEvent(e) {
    if (e.type === 'start') { particles = []; popups = []; rings = []; shake = 0; }
    if (e.type === 'grab') burst(e.x, e.y, 8, e.item.startsWith('rock') ? ['#a9acb9', '#5f606e'] : ['#ffdc4a', '#a06535'], 35);
    if (e.type === 'gain') {
      popups.push({ label: e.label, life: 1.3, color: e.grade === 'rich' ? '#ffe45c' : e.grade === 'poor' ? '#d5dbe6' : '#b6ff7a', big: e.grade === 'rich' });
      if (e.grade !== 'poor') burst(P.x, P.y - 8, e.grade === 'rich' ? 24 : 10, ['#ffdc4a', '#fffbd0', '#f6b81f'], 55);
    }
    if (e.type === 'boom') {
      burst(e.x, e.y, e.r * 1.6, ['#fff3a0', '#ff8a2a', '#d8432f', '#4a4a55'], e.r * 2.2);
      rings.push({ x: e.x, y: e.y, r: e.r, t: 0 });
      shake = 0.35;
    }
  }
  function stepFx(dt) {
    shake = Math.max(0, shake - dt);
    for (const p of particles) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 130 * dt; p.life -= dt; }
    for (const p of popups) p.life -= dt;
    for (const r of rings) r.t += dt * 3.2;
    particles = particles.filter((p) => p.life > 0);
    popups = popups.filter((p) => p.life > 0);
    rings = rings.filter((r) => r.t < 1);
  }
  function drawFx() {
    for (const r of rings) {
      const rad = r.r * Math.sqrt(r.t), c = r.t < 0.35 ? '#fff9c4' : r.t < 0.7 ? '#ff9a3c' : '#8a5a4a';
      for (let dy = -Math.ceil(rad); dy <= rad; dy++) for (let dx = -Math.ceil(rad); dx <= rad; dx++) {
        const d = Math.hypot(dx, dy);
        if (d < rad && d > rad * r.t && (r.t < 0.35 || (dx + dy) % 2 === 0)) rect(r.x + dx, r.y + dy, 1, 1, c);
      }
    }
    for (const p of particles) rect(p.x, p.y, p.s, p.s, p.c);
    popups.forEach((p, i) => text(p.label, 176, 38 - (1.3 - p.life) * 10 - i * 2, { size: p.big ? 24 : 18, color: p.color }));
  }

  // ---------- 界面 ----------
  function panel(x, y, w, h) {
    rect(x, y, w, h, '#2b1a12');
    rect(x + 1, y + 1, w - 2, h - 2, '#d99a56');
    rect(x + 2, y + 2, w - 4, h - 4, '#8a5a30');
    rect(x + 3, y + 3, w - 6, h - 6, '#5a3820');
    for (const [cx, cy] of [[x + 3, y + 3], [x + w - 5, y + 3], [x + 3, y + h - 5], [x + w - 5, y + h - 5]]) rect(cx, cy, 2, 2, '#f7c531');
  }
  function button(id, label, x, y, w, h, o = {}) {
    rect(x, y, w, h, '#2b1a12');
    rect(x + 1, y + 1, w - 2, h - 2, o.dark || '#2f8a34');
    rect(x + 1, y + 1, w - 2, h - 4, o.fill || '#58c24a');
    if (label) text(label, x + w / 2, y + h / 2 - 0.5, { size: o.size || 16, align: 'center' });
    buttons.push({ id, x, y, w, h });
  }
  const GREY = { fill: '#7c8597', dark: '#525b6d' };

  function drawHud(game) {
    text('金钱', 6, 9); text('$' + game.money, 26, 9, { color: game.money >= game.goal ? '#b6ff7a' : '#ffe45c', size: 18 });
    text('目标', 6, 21); text('$' + game.goal, 26, 21, { color: '#ffc27a', size: 18 });
    const low10 = game.time <= 10 && game.state === 'play';
    text('时间', 291, 9, { align: 'right' });
    text(Math.ceil(game.time), 314, 9, { align: 'right', size: low10 && Math.floor(clock * 4) % 2 ? 22 : 18, color: low10 ? '#ff6b57' : '#fff' });
    text('第 ' + game.level + ' 关', 314, 21, { align: 'right' });
    button('mute', '', 285, 29, 13, 12, GREY);
    rect(288, 34, 2, 2, '#fff'); rect(290, 33, 1, 4, '#fff'); rect(291, 32, 1, 6, '#fff');
    if (GM.audio.isMuted()) line(287, 38, 295, 31, '#ff6b57'); else { rect(293, 34, 1, 2, '#fff'); rect(295, 33, 1, 4, '#fff'); }
    button('pause', '', 301, 29, 13, 12, GREY);
    rect(305, 32, 2, 5, '#fff'); rect(308, 32, 2, 5, '#fff');
    const usable = game.hook.item && game.dynamite > 0;
    button('dynamite', '', 189, 45, 26, 14, usable ? { fill: '#ff8a2a', dark: '#b5521a' } : GREY);
    g.drawImage(S.dynamite, 192, 47);
    text('×' + game.dynamite, 199, 51.5, { size: 15 });
    if (game.canFinish()) button('finish', '下一关', 220, 45, 36, 14, { size: 15 });
    // 生效中的增益
    let bx = 8;
    for (const id of Object.keys(game.buffs)) { g.drawImage(S[id], bx, 29); bx += 13; }
  }

  const dim = (a) => rect(0, 0, C.W, C.H, `rgba(24,14,30,${a})`);

  function drawTitle(best) {
    panel(66, 68, 188, 112);
    text('黄金矿工', 160, 88, { size: 56, align: 'center', color: '#ffd93b' });
    text('MIDNIGHT GOLD MINE', 160, 107, { size: 16, align: 'center', color: '#ffc27a' });
    text('空格 / ↓ / 点击  放钩子', 160, 122, { size: 15, align: 'center' });
    text('↑ / 点炸药图标  炸掉重物', 160, 132, { size: 15, align: 'center' });
    text('P 暂停    M 声音', 160, 142, { size: 15, align: 'center' });
    button('primary', '开始游戏', 125, 150, 70, 16, { size: 18 });
    if (best) text('最高纪录 $' + best, 160, 172.5, { size: 14, align: 'center', color: '#b6ff7a' });
  }
  function drawReady(game) {
    panel(90, 90, 140, 54);
    text('第 ' + game.level + ' 关', 160, 104, { size: 24, align: 'center' });
    text('目标金额 $' + game.goal, 160, 120, { size: 20, align: 'center', color: '#ffe45c' });
    text('限时 ' + C.LEVEL_TIME + ' 秒', 160, 134, { size: 15, align: 'center', color: '#ffc27a' });
  }
  function drawResult(game, best, isBest) {
    const win = game.state === 'clear';
    dim(0.45);
    panel(80, 72, 160, 84);
    text(win ? '过关！' : '时间到', 160, 90, { size: 34, align: 'center', color: win ? '#b6ff7a' : '#ff8a73' });
    text('金钱 $' + game.money, 160, 109, { size: 19, align: 'center', color: '#ffe45c' });
    text(win ? '目标 $' + game.goal : '还差 $' + (game.goal - game.money), 160, 121, { size: 16, align: 'center' });
    if (!win) text(isBest ? '新纪录！' : '最高纪录 $' + best, 160, 131, { size: 14, align: 'center', color: '#ffc27a' });
    button('primary', win ? '去商店' : '再来一局', 125, 137, 70, 15, { size: 17 });
  }
  function drawShop(game) {
    dim(0.45);
    panel(8, 66, 304, 118);
    text('矿工商店', 18, 78, { size: 24, color: '#ffd93b' });
    text('金钱 $' + game.money, 302, 74.5, { align: 'right', color: '#ffe45c' });
    text('下关目标 $' + GM.goalFor(game.level + 1), 302, 84.5, { align: 'right', size: 15, color: '#ffc27a' });
    game.shopItems().forEach((s, i) => {
      const x = 14 + i * 59, y = 92, w = 56, h = 66;
      const ok = !s.owned && s.affordable;
      button('buy' + i, '', x, y, w, h, ok ? { fill: '#b98350', dark: '#8a5a30' } : { fill: '#6f5a4c', dark: '#4f3f35' });
      const icon = S[s.id];
      g.drawImage(icon, Math.round(x + w / 2 - icon.width), y + 4, icon.width * 2, icon.height * 2);
      text(s.name, x + w / 2, y + 31, { size: 17, align: 'center' });
      text(s.desc, x + w / 2, y + 42, { size: 12, align: 'center', color: '#ffe9c4' });
      text(s.owned ? '已购买' : '$' + s.price, x + w / 2, y + 53, { size: 17, align: 'center', color: s.owned ? '#b6ff7a' : s.affordable ? '#ffe45c' : '#ff9a85' });
    });
    text('按 1-5 或点击购买', 18, 170, { size: 15, color: '#ffe9c4' });
    text('炸药 ×' + game.dynamite, 180, 170, { size: 15, align: 'right' });
    button('primary', '继续挖矿', 226, 162, 76, 16, { size: 18 });
  }

  GM.view = {
    init(canvas) { out = canvas.getContext('2d'); },
    onEvent,
    draw(game, dt, info) {
      if (game.state !== 'pause') { clock += dt; stepFx(dt); }
      buttons = [];
      g.setTransform(1, 0, 0, 1, 0, 0);
      drawSky();
      g.drawImage(land, 0, 0);
      const playing = game.state !== 'title' && game.state !== 'shop';
      if (playing) for (const o of game.items) drawItem(o);
      drawMiner(game);
      drawLantern();
      drawFireflies();
      drawHook(game);
      drawFx();
      if (playing) drawHud(game);
      // 全屏弹窗出现时丢弃 HUD 的文字和按钮，避免盖住弹窗或被误点
      const modal = !['play', 'ready'].includes(game.state);
      if (modal && game.state !== 'title') { texts = []; buttons = []; }
      if (game.state === 'title') drawTitle(info.best);
      else if (game.state === 'ready') drawReady(game);
      else if (game.state === 'clear' || game.state === 'over') drawResult(game, info.best, info.isBest);
      else if (game.state === 'shop') drawShop(game);
      else if (game.state === 'pause') {
        dim(0.45);
        panel(95, 86, 130, 56);
        text('暂停', 160, 102, { size: 32, align: 'center' });
        button('primary', '继续', 125, 118, 70, 16, { size: 18 });
      }
      out.imageSmoothingEnabled = false;
      out.drawImage(low, 0, 0, C.W * SCALE, C.H * SCALE);
      if (shake > 0 && game.state !== 'pause') { // 叠在原画面上抖动，边缘不会露底
        const jitter = () => Math.round((Math.random() - 0.5) * 10 * shake) * SCALE;
        out.drawImage(low, jitter(), jitter(), C.W * SCALE, C.H * SCALE);
      }
      flushTexts();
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
