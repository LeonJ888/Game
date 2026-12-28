// 手绘素材：用「画笔」Pen 画出抖动的墨线和蜡笔填色，全部由代码生成，没有外部图片。
// 每个素材画 FRAMES 张略有不同的版本轮流显示，形成手绘动画的「线条在呼吸」效果。
(function (root) {
  const GM = root.GM, C = GM.CFG;
  const RES = 4;       // 每逻辑像素的实际像素数
  const FRAMES = 3;
  const INK = '#1e1830';

  const THEMES = {
    day: {
      subtitle: 'SUNNY GOLD MINE', page: '#3f8fcb', dim: 0.28,
      sky: ['#3fa4ea', '#86ccf6', '#dcf3fc'], skyLines: ['rgba(255,255,255,.17)', 'rgba(30,110,200,.07)'],
      hills: [['#93d48c', '#5fa868'], ['#6cc072', '#3f8f58']], tree: ['#8a5a3c', '#4aa858', '#b6ec9c'],
      soil: ['#cf935e', '#bb7d4a', '#a56a3d', '#8e5733', '#77472b'], soilInk: 'rgba(80,40,15,.4)',
      soilLines: ['rgba(255,235,190,.1)', 'rgba(70,30,8,.12)'], pebble: 'rgba(255,236,205,.35)',
      turf: '#5cbf5c', blades: ['#9be685', '#3f9a48'], stem: '#3f9a48',
      cloud: ['#ffffff', '#86aecd', 0.35], dust: ['#cf935e', '#a56a3d'],
    },
    night: {
      subtitle: 'MIDNIGHT GOLD MINE', page: '#120d1a', dim: 0.5,
      sky: ['#141a45', '#2a3470', '#5a5596'], skyLines: ['rgba(150,170,255,.07)', 'rgba(8,8,40,.1)'],
      hills: [['#333c78', '#5a66a8'], ['#264a66', '#4a7a90']], tree: ['#5a3c4a', '#2c6a68', '#7fc0a8'],
      soil: ['#75506a', '#61435f', '#503754', '#412c48', '#33223b'], soilInk: 'rgba(25,12,35,.4)',
      soilLines: ['rgba(255,215,235,.06)', 'rgba(18,6,28,.13)'], pebble: 'rgba(230,200,230,.22)',
      turf: '#3f8a68', blades: ['#6bbf88', '#2f7560'], stem: '#2f7560',
      cloud: ['#5d6bab', '#aab6ec', 0.8], dust: ['#75506a', '#61435f'],
    },
  };
  const T = (GM.THEME = THEMES[GM.SCENE]);

  function makeCanvas(w, h) {
    const c = document.createElement('canvas');
    c.width = Math.ceil(w); c.height = Math.ceil(h);
    return c;
  }

  class Pen {
    constructor(ctx, seed) { this.k = ctx; this.rng = GM.makeRng(seed); ctx.lineCap = ctx.lineJoin = 'round'; }
    j(a) { return (this.rng() - 0.5) * 2 * a; }

    trace(pts, { closed = true, smooth = true, jit = 0.3 } = {}) {
      const k = this.k, q = pts.map(([x, y]) => [x + this.j(jit), y + this.j(jit)]), n = q.length;
      const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      k.beginPath();
      if (smooth && closed) {
        k.moveTo(...mid(q[n - 1], q[0]));
        for (let i = 0; i < n; i++) k.quadraticCurveTo(...q[i], ...mid(q[i], q[(i + 1) % n]));
        k.closePath();
      } else if (smooth && n > 2) {
        k.moveTo(...q[0]);
        for (let i = 1; i < n - 1; i++) k.quadraticCurveTo(...q[i], ...(i === n - 2 ? q[n - 1] : mid(q[i], q[i + 1])));
      } else { // 直边也画得微微弯曲
        k.moveTo(...q[0]);
        for (let i = 1; i <= (closed ? n : n - 1); i++) {
          const a = q[i - 1], b = q[i % n], m = mid(a, b), bow = Math.min(0.8, Math.hypot(b[0] - a[0], b[1] - a[1]) * 0.02);
          k.quadraticCurveTo(m[0] + this.j(bow), m[1] + this.j(bow), ...b);
        }
        if (closed) k.closePath();
      }
    }

    // fill 填色；hatch 蜡笔纹浓度；ink 墨线颜色（null 不描边）；w 线宽
    shape(pts, o = {}) {
      const k = this.k, { fill, hatch = 1, ink = INK, w = 0.8 } = o;
      if (fill) {
        this.trace(pts, o);
        k.fillStyle = fill; k.fill();
        if (hatch) { k.save(); k.clip(); this.hatch(pts, hatch); k.restore(); }
      }
      if (ink) {
        k.strokeStyle = ink;
        k.lineWidth = w; this.trace(pts, o); k.stroke();
        k.globalAlpha = 0.45; k.lineWidth = w * 0.6; this.trace(pts, o); k.stroke(); k.globalAlpha = 1;
      }
    }

    hatch(pts, amount) { // 左上偏亮、右下偏暗的斜向蜡笔线
      const k = this.k, xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
      const x0 = Math.min(...xs) - 1, x1 = Math.max(...xs) + 1, y0 = Math.min(...ys) - 1, y1 = Math.max(...ys) + 1;
      const h = y1 - y0, w = x1 - x0, step = Math.max(0.9, (w + h) / 45);
      for (let x = x0 - h * 0.6; x < x1; x += step) {
        const f = (x - x0 + h * 0.3) / w;
        const light = this.rng() > f;
        k.strokeStyle = light ? `rgba(255,255,255,${0.2 * amount})` : `rgba(30,16,60,${0.2 * amount})`;
        k.lineWidth = step * (0.4 + this.rng() * 0.5);
        k.beginPath();
        k.moveTo(x + this.j(0.4), y1);
        k.lineTo(x + h * 0.6 + this.j(0.4), y0);
        k.stroke();
      }
    }

    ell(x, y, rx, ry, o = {}) {
      const n = 10, pts = [];
      for (let i = 0; i < n; i++) { const a = (i / n) * 6.283; pts.push([x + Math.cos(a) * rx * 1.05, y + Math.sin(a) * ry * 1.05]); }
      this.shape(pts, Object.assign({ jit: Math.min(0.3, rx * 0.08) }, o));
    }
    line(pts, color = INK, w = 0.8, jit = 0.2) {
      this.trace(pts, { closed: false, jit });
      this.k.strokeStyle = color; this.k.lineWidth = w; this.k.stroke();
    }
    limb(pts, color, w) { this.line(pts, INK, w + 1.3, 0.1); this.line(pts, color, w, 0.1); }
    dot(x, y, r, c) { this.k.fillStyle = c; this.k.beginPath(); this.k.arc(x, y, r, 0, 7); this.k.fill(); }
    word(s, x, y, size, c) {
      this.k.fillStyle = c; this.k.textAlign = 'center'; this.k.textBaseline = 'middle';
      this.k.font = `bold ${size}px ${GM.FONT}`;
      this.k.fillText(s, x, y);
    }
  }

  GM.FONT = '"YouYuan","Yuanti SC","PingFang SC","Microsoft YaHei","Noto Sans CJK SC","Noto Sans SC",sans-serif';
  GM.FONT_TITLE = '"HanziPen SC","Kaiti SC","STKaiti","KaiTi","PingFang SC","Microsoft YaHei","Noto Sans CJK SC",sans-serif';

  // 原点在 (ox, oy)，默认居中。zoom 用于需要放大显示的素材，避免发糊
  let nextSeed = 1;
  function sprite(w, h, draw, { ox = w / 2, oy = h / 2, zoom = 1, frames = FRAMES } = {}) {
    const list = [];
    for (let i = 0; i < frames; i++) {
      const c = makeCanvas(w * RES * zoom, h * RES * zoom), k = c.getContext('2d');
      k.scale(RES * zoom, RES * zoom);
      k.translate(ox, oy);
      draw(new Pen(k, nextSeed++ * 7919), i);
      list.push(c);
    }
    return { list, w: w * zoom, h: h * zoom, ox: ox * zoom, oy: oy * zoom };
  }

  // ---------- 矿物 ----------
  function lump(r, seed) { // 固定的不规则外形，抖动只发生在描线时
    const rng = GM.makeRng(seed), n = r > 8 ? 11 : 8, pts = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.283 + rng() * 0.25, d = r * (0.95 + rng() * 0.22);
      pts.push([Math.cos(a) * d, Math.sin(a) * d * 0.9]);
    }
    return pts;
  }
  const looks = (r, seed, draw) => [0, 1, 2].map((i) => sprite(r * 2 + 8, r * 2 + 8, (p) => draw(p, lump(r, seed + i * 31), r)));
  const gold = (p, pts, r) => {
    p.shape(pts, { fill: '#f7b92c', w: 0.9 });
    p.line([[-r * 0.6, -r * 0.05], [-r * 0.1, r * 0.2], [r * 0.5, -r * 0.15]], '#b8740f', 0.6);
    p.line([[-r * 0.1, r * 0.2], [0, r * 0.65]], '#b8740f', 0.6);
    p.line([[-r * 0.55, -r * 0.4], [-r * 0.2, -r * 0.62]], '#fffbe0', r > 8 ? 1.8 : 1.1);
  };
  const rock = (p, pts, r) => {
    p.shape(pts, { fill: '#8d90a6', w: 0.9 });
    p.line([[-r * 0.2, -r * 0.6], [r * 0.05, -r * 0.1], [-r * 0.15, r * 0.3]], '#4d4d66', 0.7);
    p.line([[r * 0.35, r * 0.1], [r * 0.6, r * 0.35]], '#4d4d66', 0.6);
    p.line([[-r * 0.6, -r * 0.25], [-r * 0.4, -r * 0.5]], '#dfe2f0', 1);
  };

  const S = (GM.sprites = {
    goldS: looks(5, 11, gold), goldM: looks(8, 23, gold), goldL: looks(14, 37, gold),
    rockS: looks(6, 41, rock), rockL: looks(11, 59, rock),
  });

  const ICONS = {
    diamond(p) {
      p.shape([[-5.5, -1.5], [-3, -4.5], [3, -4.5], [5.5, -1.5], [0, 5.5]], { fill: '#6fdcff', smooth: false });
      p.line([[-5, -1.5], [5, -1.5]], '#1c6f9c', 0.5); p.line([[-2, -1.5], [0, 5]], '#1c6f9c', 0.5); p.line([[2, -1.5], [0, 5]], '#1c6f9c', 0.5);
      p.line([[-3, -3.2], [-1, -3.4]], '#fff', 1);
    },
    console(p) { // 掌上游戏机
      p.shape([[-7, -3.4], [-5, -4.6], [5, -4.6], [7, -3.4], [7, 3.4], [5, 4.6], [-5, 4.6], [-7, 3.4]], { fill: '#8f7bf0' });
      p.shape([[-3.2, -3], [3.2, -3], [3.2, 2.8], [-3.2, 2.8]], { fill: '#9ff0d8', smooth: false, w: 0.6, hatch: 0.4, jit: 0.1 });
      p.line([[-5, -1.7], [-5, 1.3]], '#fff', 1, 0); p.line([[-6.3, -0.2], [-3.9, -0.2]], '#fff', 1, 0); // 十字键
      p.dot(4.9, -1.5, 0.85, '#ffd23f'); p.dot(5.3, 1, 0.85, '#ff6f7f');
      p.dot(-1, -0.8, 0.5, INK); p.dot(1, -0.8, 0.5, INK); p.line([[-1.2, 0.9], [0, 1.6], [1.2, 0.9]], INK, 0.5, 0); // 屏幕上的笑脸
    },
    handbag(p) { // 菱格手提包，不带任何品牌标志
      p.line([[-3.4, -1.4], [-3, -6], [0, -7.4], [3, -6], [3.4, -1.4]], INK, 2, 0.1);
      p.line([[-3.4, -1.4], [-3, -6], [0, -7.4], [3, -6], [3.4, -1.4]], '#ffd45c', 0.9, 0.1);
      p.shape([[-5.4, -2.2], [5.4, -2.2], [6.6, 5.6], [-6.6, 5.6]], { fill: '#f0628c', smooth: false, hatch: 0.6 });
      for (const x of [-3.6, 0, 3.6]) { p.line([[x - 1.8, 0.8], [x + 1.6, 5]], '#b53560', 0.4, 0.1); p.line([[x + 1.8, 0.8], [x - 1.6, 5]], '#b53560', 0.4, 0.1); }
      p.shape([[-5.4, -2.2], [5.4, -2.2], [4.6, 0.6], [0, 1.8], [-4.6, 0.6]], { fill: '#ff86a8', smooth: false, w: 0.6, hatch: 0.4 });
      p.ell(0, 1.4, 1.3, 1.1, { fill: '#ffd45c', w: 0.6, hatch: 0 });
    },
    bottle(p) { // 奶瓶
      p.shape([[-3.4, -1.8], [3.4, -1.8], [4, 0], [4, 6], [2.8, 7.2], [-2.8, 7.2], [-4, 6], [-4, 0]], { fill: '#d6f1ff', hatch: 0.3 });
      p.shape([[-3.2, 1.4], [3.2, 1.4], [3.2, 5.8], [2.2, 6.4], [-2.2, 6.4], [-3.2, 5.8]], { fill: '#fffaf0', ink: null, hatch: 0 });
      for (const y of [1.6, 3.4, 5.2]) p.line([[1.2, y], [3, y]], '#5aa9dc', 0.6, 0);
      p.shape([[-1.4, -4], [-1, -6.6], [0, -7.4], [1, -6.6], [1.4, -4]], { fill: '#ffcf9a', w: 0.7 });
      p.shape([[-3.8, -4.2], [3.8, -4.2], [3.8, -1.6], [-3.8, -1.6]], { fill: '#ff8fb4', smooth: false, hatch: 0.5, jit: 0.1 });
      p.line([[-2.6, 0], [-2.6, 1]], '#fff', 0.8);
    },
    bag(p) {
      p.shape([[-3, -4], [3, -4], [7, 1], [7, 6], [3, 8], [-3, 8], [-7, 6], [-7, 1]], { fill: '#c9975a' });
      p.shape([[-4, -8], [0, -7], [4, -8], [2, -4], [-2, -4]], { fill: '#dcae70', smooth: false });
      p.line([[-3, -4], [3, -4]], '#e2503f', 1.4);
      p.word('?', 0, 2.6, 8, INK);
    },
    tnt(p) {
      p.shape([[-6.5, -7], [6.5, -7], [7.2, 0], [6.5, 7.5], [-6.5, 7.5], [-7.2, 0]], { fill: '#df4636', smooth: false });
      p.shape([[-7, -2.8], [7, -2.8], [7, 3], [-7, 3]], { fill: '#fff4dc', smooth: false, hatch: 0.4, w: 0.6 });
      p.word('TNT', 0, 0.3, 5.4, INK);
      p.line([[0, -7], [1, -9.5], [3, -9.5]], '#d8c9a0', 0.8); p.dot(3.4, -9.6, 1, '#ffb020');
    },
    golem(p) { // 石头怪：长了脚、会跑的石头
      for (const x of [-3, 3]) p.limb([[x, 4], [x + 0.8, 7.6]], '#6c6f86', 1.6);
      p.shape([[-7.4, 1], [-6.4, -4.6], [-1.6, -7.4], [4, -6.4], [7.4, -1.6], [6.4, 4], [0, 5.8], [-5.6, 4.6]], { fill: '#8d90a6', w: 0.9 });
      p.line([[-5, -2.6], [-3.4, -4.8]], '#dfe2f0', 1);
      for (const x of [0.4, 4.6]) { p.dot(x, -1.4, 1.5, '#fff'); p.dot(x + 0.5, -1.2, 0.75, INK); }
      p.line([[-1.4, -3.8], [1.6, -3]], INK, 0.9, 0.1); p.line([[3.6, -3], [6.2, -3.8]], INK, 0.9, 0.1);
      p.line([[0.6, 2.4], [2, 1.6], [3.2, 2.4], [4.6, 1.6]], INK, 0.7, 0.1);
    },
    mole(p) {
      p.shape([[-8, 2], [-6, -4], [1, -5.5], [6, -2.5], [8.5, 1.5], [6, 4], [-5, 4.5]], { fill: '#94674a' });
      for (const x of [-4, 0, 4]) p.line([[x, 4], [x + 0.8, 5.6]], '#ff9fa8', 1.3);
      p.dot(8, 1.2, 1.4, '#ff9fa8'); p.dot(4.4, -0.8, 0.8, INK);
      p.line([[6, 1.4], [3.5, 2.6]], INK, 0.35); p.line([[6, 2], [4, 3.6]], INK, 0.35);
    },
    dynamite(p) {
      p.shape([[-2.4, -3], [2.4, -3], [2.4, 6], [-2.4, 6]], { fill: '#e2493a', smooth: false });
      p.line([[-2, 0.4], [2, 0.4]], '#fff4dc', 1);
      p.line([[0, -3], [0.4, -5], [2.4, -5.6]], '#d8c9a0', 0.8); p.dot(2.8, -5.8, 1.1, '#ffb020');
    },
    strength(p) {
      p.shape([[-1.5, -5], [1.5, -5], [1.6, -1.5], [5, 4], [4, 6], [-4, 6], [-5, 4], [-1.6, -1.5]], { fill: '#7ed957', smooth: false });
      p.shape([[-2, -7], [2, -7], [1.8, -5], [-1.8, -5]], { fill: '#b98350', smooth: false });
      p.dot(-1, 3, 0.8, '#fff'); p.dot(1.4, 1.4, 0.6, '#fff');
    },
    clover(p) {
      p.line([[0, 0], [1, 4], [3, 6.5]], '#2f8a4a', 1.2);
      for (const [x, y] of [[-2.8, -3], [2.8, -3], [-2.8, 1.8], [2.8, 1.8]]) p.ell(x, y, 2.7, 2.4, { fill: '#58c76a', w: 0.6 });
    },
    rockbook(p) {
      p.shape([[-5, -6], [5, -6], [5, 6], [-5, 6]], { fill: '#a274d8', smooth: false });
      p.line([[-4.4, 4.4], [4.6, 4.4]], '#fff4dc', 1.2);
      p.ell(0, -1.4, 2.6, 2.1, { fill: '#a9acc0', w: 0.6 });
    },
    polish(p) {
      p.shape([[-3.6, -2], [3.6, -2], [3.6, 6], [-3.6, 6]], { fill: '#5cc0f0', smooth: false });
      p.shape([[-1.6, -5.5], [1.6, -5.5], [1.6, -2], [-1.6, -2]], { fill: '#f7c948', smooth: false });
      p.line([[0, -0.4], [0, 4.4]], '#fff', 0.8); p.line([[-2.2, 2], [2.2, 2]], '#fff', 0.8);
    },
    bat(p) {
      p.shape([[-7, -2], [-3.5, -2.5], [-1, 0], [1, 0], [3.5, -2.5], [7, -2], [4, 0.6], [1, 2], [-1, 2], [-4, 0.6]], { fill: '#120f26', hatch: 0, ink: null });
    },
    batUp(p) {
      p.shape([[-6, 2.5], [-3.5, -0.6], [-1, 0], [1, 0], [3.5, -0.6], [6, 2.5], [3.4, 1.2], [1, 2], [-1, 2], [-3.4, 1.2]], { fill: '#120f26', hatch: 0, ink: null });
    },
    star(p) {
      p.line([[-1.6, 0], [1.6, 0]], '#fff3c4', 0.5); p.line([[0, -1.9], [0, 1.9]], '#fff3c4', 0.5);
      p.line([[-0.8, -0.8], [0.8, 0.8]], '#fff3c4', 0.35); p.line([[0.8, -0.8], [-0.8, 0.8]], '#fff3c4', 0.35);
    },
    sun(p) {
      for (let i = 0; i < 10; i++) {
        const a = i * 0.628, c = Math.cos(a), s = Math.sin(a);
        p.line([[c * 8.6, s * 8.6], [c * 11, s * 11]], '#f09a2a', 1.6);
      }
      p.ell(0, 0, 7, 7, { fill: '#ffd23f', ink: '#d98a1e', hatch: 0.6 });
      for (const x of [-2.4, 2.4]) { p.line([[x - 1, -0.6], [x, -1.6], [x + 1, -0.6]], INK, 0.7, 0.05); p.dot(x * 1.7, 1.4, 1, 'rgba(255,110,80,.55)'); }
      p.line([[-1.8, 1.6], [0, 3], [1.8, 1.6]], INK, 0.7, 0.05);
    },
    bird(p) { p.line([[-5, -2.6], [-2.6, -2.8], [0, 0.6], [2.6, -2.8], [5, -2.6]], '#3a4a6a', 1.1); },
    birdUp(p) { p.line([[-4.6, 1.8], [-2.4, -0.4], [0, 0.4], [2.4, -0.4], [4.6, 1.8]], '#3a4a6a', 1.1); },
    moon(p) {
      p.shape([[2, -11], [9, -7], [11.5, 1], [8, 9], [0, 11.5], [-7, 8], [-1, 6.5], [4, 1], [4, -5]], { fill: '#ffe9a0', ink: '#a98a4a' });
      p.line([[5.6, -1], [7, 0], [8.4, -0.8]], INK, 0.6); // 打瞌睡的月亮
      p.line([[4.4, 4], [5.6, 4.7], [6.8, 4]], INK, 0.6);
      p.dot(8.8, 1.8, 1, 'rgba(255,130,110,.55)');
    },
  };
  for (const k of Object.keys(ICONS)) S[k] = sprite(24, 26, ICONS[k]);
  for (const s of GM.SHOP) S['big_' + s.id] = sprite(16, 18, ICONS[s.id], { zoom: 1.35 });

  // 云：几个相连的圆弧
  const cloud = (w, h) => sprite(w + 6, h + 6, (p) => {
    const a = w / 2, b = h / 2;
    p.shape([[-a, b * 0.6], [-a * 0.9, -b * 0.2], [-a * 0.5, -b * 0.4], [-a * 0.3, -b * 1.2], [a * 0.25, -b * 1.3], [a * 0.4, -b * 0.4], [a * 0.8, -b * 0.6], [a * 1.05, b * 0.4], [a * 0.7, b], [-a * 0.7, b]],
      { fill: T.cloud[0], ink: T.cloud[1], w: 0.7, hatch: T.cloud[2] });
  });
  S.clouds = [cloud(50, 14), cloud(36, 11), cloud(24, 8)];

  // ---------- 宠物（朝右，原点在脚下）：约克夏 Bumbie 和灰白英短喔喔 ----------
  const PET_ART = {
    // 金棕色脸、竖耳朵、灰黑背毛、毛茸茸
    bumbie: {
      back: '#565a70', chest: '#e6b06c', leg: '#d99a55',
      tail(p, x, y) { p.line([[x, y], [x - 4, y - 2], [x - 5.4, y - 6]], INK, 4); p.line([[x, y], [x - 4, y - 2], [x - 5.4, y - 6]], '#565a70', 2.8); },
      head(p) {
        for (const s of [-1, 1]) {
          p.shape([[s * 6, -2.4], [s * 6.6, -10.4], [s * 1.4, -5.4]], { fill: '#c07a3c', smooth: false, jit: 0.2 });
          p.shape([[s * 5, -4.4], [s * 5.5, -8.2], [s * 2.8, -5.6]], { fill: '#f0a090', ink: null, smooth: false, hatch: 0 });
        }
        p.shape([[-4, -6], [-1.6, -7], [0, -5.8], [2, -7.2], [4.4, -5.8], [6.6, -2.6], [6, -0.4], [7.4, 1.8], [5.6, 3], [5.4, 5.4], [2.8, 5.2], [0.6, 7], [-2, 5.4], [-4.8, 5.4], [-5.2, 3], [-7.2, 1.8], [-6, -0.6], [-6.6, -3]], { fill: '#e2a65e', smooth: false, jit: 0.25 });
        p.ell(0.6, 2.6, 3.6, 2.6, { fill: '#f6d7a4', ink: null, hatch: 0.4 });
        for (const l of [[[-3.4, -5.6], [-4.2, -2.6]], [[3.8, -5.6], [4.8, -2.6]], [[0.2, -5.4], [0.4, -2.8]], [[-5, 1.6], [-4, 4.2]], [[5.4, 1.6], [4.6, 4.2]]]) p.line(l, '#b06d30', 0.6);
        for (const x of [-2.4, 3.4]) { p.dot(x, -0.6, 1.25, '#2a1712'); p.dot(x + 0.4, -1, 0.4, '#fff'); }
        p.ell(0.6, 1.5, 1.4, 1, { fill: INK, ink: null, hatch: 0 });
        p.line([[-1, 3.5], [0.6, 3.2], [2.2, 3.5]], INK, 0.6, 0.05);
        p.ell(0.7, 4.5, 0.9, 1.1, { fill: '#ff8f9c', w: 0.4, hatch: 0 });
      },
    },
    // 圆脸、全黑圆眼、鼻梁一道白、嘴下连着一块圆形深灰斑
    wowo: {
      back: '#6d7084', chest: '#f7f4f0', leg: '#f7f4f0',
      tail(p, x, y) { p.line([[x, y], [x - 5, y + 0.4], [x - 7.4, y - 3]], INK, 4.6); p.line([[x, y], [x - 5, y + 0.4], [x - 7.4, y - 3]], '#5d6074', 3.4); },
      head(p) {
        for (const s of [-1, 1]) {
          p.shape([[s * 7, -1.6], [s * 6.7, -10], [s * 1.2, -5.4]], { fill: '#6d7084', smooth: false, jit: 0.15 });
          p.shape([[s * 5.8, -4.2], [s * 5.7, -8], [s * 2.8, -5.5]], { fill: '#f3a9ac', ink: null, smooth: false, hatch: 0 });
        }
        p.ell(0, 0, 7.4, 6.2, { fill: '#6d7084', hatch: 0.7 });
        p.shape([[0.5, -5.2], [1.4, -1], [4.6, 1.4], [4.8, 4.6], [1.6, 6.2], [-0.8, 6.2], [-3.8, 4.6], [-3.6, 1.4], [-0.4, -1]], { fill: '#fbf8f4', ink: null, hatch: 0.3 });
        for (const x of [-3, 4]) { p.dot(x, -0.4, 1.6, '#17121f'); p.dot(x + 0.5, -1, 0.55, '#fff'); p.dot(x - 0.5, 0.3, 0.25, '#fff'); } // 全黑圆眼，两点高光
        p.dot(0.5, 4.5, 1.35, '#4d5064');
        p.dot(0.5, 1.5, 0.85, '#f08a94');
        for (const s of [-1, 1]) p.line([[0.5, 2.4], [0.5 + s * 1, 3.4], [0.5 + s * 2.1, 2.5]], INK, 0.6, 0.05);
        for (const x of [-4.4, 5.4]) p.dot(x, 1.8, 1, 'rgba(255,130,130,.45)');
        for (const s of [-1, 1]) for (const d of [0, 1.3]) p.line([[0.5 + s * 4, 2.2 + d], [0.5 + s * 8.4, 1.6 + d * 1.6]], '#e9e6f2', 0.35);
      },
    },
  };
  function drawPet(p, id, pose, frame) {
    const a = PET_ART[id], at = (x, y, f) => { p.k.save(); p.k.translate(x, y); f(); p.k.restore(); };
    if (pose === 'sit') {
      a.tail(p, -6.5, -2);
      p.shape([[-8.4, -0.4], [-9, -6], [-5.6, -12], [-0.6, -14.4], [4, -11], [3, 0]], { fill: a.back });
      p.shape([[-1.6, -13], [5, -12.6], [6.4, -7], [5.8, -0.6], [-0.8, -0.6], [-2.8, -6]], { fill: a.chest, hatch: 0.5 });
      p.ell(-5.2, -2.6, 3.4, 2.7, { fill: a.leg, hatch: 0.6 });
      for (const x of [0.4, 4.4]) { p.limb([[x, -6], [x, -1.6]], a.leg, 2); p.ell(x + 0.5, -0.8, 1.9, 1.1, { fill: a.leg, w: 0.6, hatch: 0 }); }
      at(1.6, -16.4, () => a.head(p));
    } else { // 跑：四条腿轮流前后摆
      const sw = [2.6, 0, -2.6][frame];
      a.tail(p, -8, -7);
      for (const [x, s] of [[-6, 1], [-3.6, -1], [4, -1], [6, 1]]) p.limb([[x, -4.6], [x + s * sw, -0.8]], a.leg, 1.7);
      p.shape([[-9, -5], [-8.4, -9], [-2, -10], [5, -9.6], [7.6, -6.4], [5, -3], [-6.6, -3]], { fill: a.back });
      p.shape([[-5, -3.6], [2, -5.4], [7.4, -7.6], [6.6, -3.2], [0, -2.6]], { fill: a.chest, ink: null, hatch: 0.4 });
      at(9, -11, () => { p.k.scale(0.82, 0.82); a.head(p); });
    }
  }
  const petCache = {};
  GM.petSprite = (id, pose, zoom = 1) => {
    const key = [id, pose, zoom].join();
    return petCache[key] || (petCache[key] = sprite(38, 32, (p, frame) => drawPet(p, id, pose, frame), { ox: 18, oy: 29, zoom }));
  };

  // ---------- 矿工角色（原点在两脚之间） ----------
  const SKIN = '#ffdcbc';
  // look：{ brow 眉色, browW 眉粗, lash 睫毛, lip 唇色 }；不传则是圆点眼（宝宝）
  function face(p, pose, look) {
    if (look) {
      for (const s of [-1, 1]) {
        const brow = pose === 'cry' ? [[s * 4.3, -20.2], [s * 1.5, -21.3]] : pose === 'pull' ? [[s * 4.3, -21], [s * 1.4, -20]] : [[s * 4.6, -20.5], [s * 3, -21.2], [s * 1.4, -20.8]];
        p.line(brow, look.brow, look.browW, 0.1);
      }
    }
    if (pose === 'cry') {
      for (const s of [-1, 1]) {
        p.line([[s * 3.8, -18.3], [s * 2.6, -17.3], [s * 1.3, -18.1]], INK, 0.8, 0.1);
        p.line([[s * 2.7, -16.6], [s * 3.2, -14.5], [s * 3.1, -12.6]], '#6cc8ff', 1.5, 0.2);
      }
      p.ell(0, -14.6, 1.7, 1.2, { fill: '#a83a4a', hatch: 0, w: 0.6 });
    } else if (pose === 'pull') {
      for (const s of [-1, 1]) p.line([[s * 3.7, -19], [s * 1.6, -18], [s * 3.7, -17]], INK, 0.75, 0.1);
      p.line([[-1.6, -14.8], [-0.6, -15.3], [0.5, -14.7], [1.6, -15.2]], INK, 0.8, 0.1);
    } else if (pose === 'happy') {
      for (const s of [-1, 1]) p.line([[s * 3.7, -17.4], [s * 2.5, -18.7], [s * 1.3, -17.4]], INK, 0.8, 0.1);
      p.shape([[-1.8, -15.6], [1.8, -15.6], [0, -13.2]], { fill: '#d6504f', hatch: 0, w: 0.6, jit: 0.1 });
    } else if (look) { // 细长眼：上眼皮一道弧线，下面露出瞳孔
      for (const s of [-1, 1]) {
        p.ell(s * 2.7, -17.8, look.lash ? 0.85 : 0.75, look.lash ? 1.05 : 0.9, { fill: '#33201c', ink: null, hatch: 0, jit: 0.05 });
        p.dot(s * 2.7 + 0.3, -18.15, 0.28, '#fff');
        p.line([[s * 4.2, -18.3], [s * 2.8, -19.7], [s * 1.3, -18.5]], INK, 0.6, 0.05);
        if (look.lash) p.line([[s * 4.1, -18.4], [s * 5, -19.2]], INK, 0.55, 0.05);
      }
      p.line([[-1.6, -15.2], [0, -14.3], [1.6, -15.2]], look.lip || INK, 0.8, 0.1);
    } else {
      p.dot(-2.5, -18, 0.85, INK); p.dot(2.5, -18, 0.85, INK);
      p.dot(-2.2, -18.3, 0.25, '#fff'); p.dot(2.8, -18.3, 0.25, '#fff');
      p.line([[-1.3, -15.2], [0, -14.4], [1.3, -15.2]], INK, 0.7, 0.1);
    }
    p.dot(-4.3, -16, 1.1, 'rgba(255,110,110,.45)'); p.dot(4.3, -16, 1.1, 'rgba(255,110,110,.45)');
  }

  const HERO_ART = {
    // 黑色侧梳短发、浓直眉、细长眼、深色连帽衫
    jinzitong: {
      arm: '#474d73', armW: 3.2, leg: '#55689c', shoe: '#f4f4fa', skin: '#fbd3ac', lift: 2.6,
      look: { brow: '#2a2230', browW: 1.35 },
      back(p) { p.ell(0, -12.2, 6.4, 2.9, { fill: '#3a3f60' }); }, // 垂在背后的帽子
      body(p) {
        p.shape([[-5.4, -12.6], [5.4, -12.6], [6.4, -8], [5.9, -3], [-5.9, -3], [-6.4, -8]], { fill: '#474d73' });
        p.shape([[-3.4, -6.6], [3.4, -6.6], [4.2, -3.6], [-4.2, -3.6]], { fill: '#3f4568', smooth: false, w: 0.5, hatch: 0.4 });
        p.line([[-1.5, -11.6], [-1.8, -8.2]], '#eef0fa', 0.6); p.line([[1.5, -11.6], [1.7, -8.6]], '#eef0fa', 0.6);
      },
      ears: true,
      hair(p) {
        p.shape([[-6.9, -17.4], [-7.7, -21.4], [-7.2, -24.8], [-5.4, -25.4], [-4.6, -27.4], [-2.4, -27], [-0.6, -28.8], [1.6, -27.7], [4.4, -28.2], [5.4, -26.2], [7.6, -24.6], [7.7, -20.6], [6.8, -17.4], [6, -20.6], [4.4, -22.8], [1.4, -22.4], [-1.2, -23.4], [-3, -21.6], [-5.6, -21.4]],
          { fill: '#2b2536', smooth: false, jit: 0.25 });
        for (const l of [[[-4.6, -23], [-2, -25.8], [1.4, -26.6]], [[-1, -24], [2, -26], [5, -25.2]], [[3.4, -23.6], [5.4, -24], [6.6, -22]]]) p.line(l, '#6f6888', 0.7); // 发丝高光
      },
    },
    // 深棕带暖光的大波浪长发、珍珠耳钉、米白针织衫；手里的金元宝呼应「财神附体」
    weiyufei: {
      arm: '#f6ead4', armW: 2.3, leg: '#c9a884', shoe: '#a8745a', lift: 1.4,
      look: { brow: '#6a4034', browW: 0.75, lash: true, lip: '#c8505a' },
      back(p) {
        p.shape([[-7, -22], [-8.8, -16.5], [-7.8, -12], [-10, -8.4], [-8, -5.4], [-8.4, -3.2], [-3, -4.6], [3, -4.6], [8.4, -3], [8, -5.6], [10.2, -9], [7.9, -12.4], [8.8, -16.5], [7, -22], [0, -26.6]], { fill: '#713a2c' });
        p.line([[7.6, -15], [7, -11.6], [8, -8]], '#c4775a', 0.7);
      },
      body(p) {
        p.shape([[-3.8, -5.6], [3.8, -5.6], [5.8, -2.4], [-5.8, -2.4]], { fill: '#cdae88', smooth: false });
        p.shape([[-4.4, -12.6], [4.4, -12.6], [5.4, -8], [4.7, -4.8], [-4.7, -4.8], [-5.4, -8]], { fill: '#f6ead4', hatch: 0.5 });
        for (const x of [-1.8, 0.4, 2.6]) p.line([[x, -11], [x + 0.7, -9.4], [x, -7.8], [x + 0.7, -6.2]], '#cdb793', 0.45); // 麻花针织纹
      },
      hair(p) {
        p.shape([[-6.2, -20], [-7.9, -15.6], [-6.4, -11.6], [-8, -8], [-5.8, -4.6], [-3.2, -6.6], [-4.3, -10], [-3.9, -12.8], [-5.2, -16]], { fill: '#713a2c' }); // 搭在肩前的一缕
        p.line([[-6.4, -16], [-5.4, -11.8], [-6.4, -8]], '#c4775a', 0.7);
        p.shape([[1.2, -23.2], [-1, -26], [-5, -25.4], [-7.6, -21.4], [-7, -15.8], [-5.3, -18.6], [-3, -21.6]], { fill: '#713a2c' });
        p.shape([[1.2, -23.2], [1, -26], [5, -25.2], [7.7, -21.2], [7, -15.4], [5.7, -18.8], [3.8, -21.8]], { fill: '#713a2c' });
        p.line([[-1, -24.4], [-4, -23], [-6, -19.8]], '#c4775a', 0.8); p.line([[2.6, -24.2], [5.2, -22.6], [6.4, -19.4]], '#c4775a', 0.8);
        p.dot(6.5, -14.2, 1.15, INK); p.dot(6.5, -14.2, 0.8, '#ffffff');
      },
      front(p, pose) {
        const [x, y] = pose === 'happy' ? [-10.6, -18.6] : [-10.2, -5.6];
        p.shape([[x - 4.4, y - 1.8], [x - 2.2, y - 0.6], [x + 2.2, y - 0.6], [x + 4.4, y - 1.8], [x + 2.8, y + 2.6], [x - 2.8, y + 2.6]], { fill: '#ffc83a', w: 0.7, jit: 0.1 });
        p.ell(x, y - 0.9, 2.1, 1.5, { fill: '#ffe27a', w: 0.6, hatch: 0.4 });
        p.line([[x - 2.4, y + 0.9], [x - 1, y + 1.4]], '#fffbe0', 0.7);
      },
    },
    // 会爬的女宝宝，体型和姿势都与大人不同，所以整只自己画（draw）
    freya: {
      arm: '#ffa9c6', armW: 2.5, dx: -4,
      // 头和右肩的位置随姿势变化，render.js 用来接手臂、放眼泪
      at: (pose) => (pose === 'cry' ? { head: [0, -14.6], shoulder: [4, -7.6] } : { head: [3.6, pose === 'happy' ? -13.4 : -12.4], shoulder: [4.6, -5.4] }),
      draw(p, pose, crank, frame) {
        const suit = '#ffa9c6', [hx, hy] = this.at(pose).head;
        const hand = (x, y) => p.ell(x, y, 1.5, 1.3, { fill: SKIN, hatch: 0, w: 0.6 });
        const foot = (x, y) => p.ell(x, y, 1.9, 1.5, { fill: SKIN, hatch: 0, w: 0.6 });
        if (pose === 'cry') { // 一屁股坐下，两腿往前伸
          p.ell(0, -6.2, 5.6, 5.6, { fill: suit });
          p.shape([[-5.6, -4.6], [0, -3.4], [5.6, -4.6], [4.6, -0.4], [0, 0.4], [-4.6, -0.4]], { fill: '#fffaf0', hatch: 0.4 });
          for (const s of [-1, 1]) { p.limb([[s * 3.4, -2], [s * 7, -1.4]], suit, 2.8); foot(s * 8.4, -1.8); }
          p.limb([[-4.4, -8.4], [-8, -7], [-9, -10.4]], suit, 2.5); hand(-9.2, -11.4);
          if (!crank) { p.limb([[4.4, -8.4], [8, -7], [9, -10.4]], suit, 2.5); hand(9.2, -11.4); }
        } else { // 手脚着地，三帧轮换迈步
          const k = [-1.3, 0, 1.3][frame % 3], lift = frame % 3 === 1 ? 0.7 : 0;
          p.limb([[-7, -4.6], [-5.6 - k, -1.3], [-10 - k, -1.2 - lift]], '#e78bab', 2.6); foot(-11.4 - k, -1.4 - lift); // 远侧腿
          p.limb([[1, -5], [1.4 - k, -1.4]], '#e78bab', 2.3); hand(1.8 - k, -0.9); // 远侧手
          p.shape([[-11, -7], [-9, -11], [-3, -11], [3, -9.6], [4.4, -6], [2, -3.4], [-5, -2.8], [-10, -3.4]], { fill: suit });
          p.shape([[-12, -7], [-9.6, -11.2], [-6, -10.6], [-5.4, -6], [-6.6, -2.8], [-10.4, -3]], { fill: '#fffaf0', hatch: 0.4 }); // 圆鼓鼓的尿布
          p.dot(-8.8, -7.2, 0.8, '#ff7fa8');
          p.limb([[-7.6, -4], [-5.4 + k, -1.2], [-10 + k, -0.9]], suit, 2.6); foot(-11.6 + k, -1);
          if (!crank) {
            if (pose === 'happy') { p.limb([[4.4, -5.6], [9, -6.2], [11.4, -9.4]], suit, 2.4); hand(12, -10.6); }
            else { p.limb([[4, -5.4], [5 + k, -1.4]], suit, 2.4); hand(5.6 + k, -0.9); }
          }
        }
        p.k.save();
        p.k.translate(hx, hy + 18); // face() 以 (0,-18) 为脸的中心
        p.ell(-6.6, -17.4, 1.3, 1.5, { fill: SKIN, hatch: 0, w: 0.6 }); p.ell(6.6, -17.4, 1.3, 1.5, { fill: SKIN, hatch: 0, w: 0.6 });
        p.ell(0, -18, 6.9, 6.3, { fill: SKIN, hatch: 0.3 });
        p.shape([[-5.8, -20.8], [-3.8, -24], [0, -24.9], [3.8, -24], [5.8, -20.8], [2.4, -22.4], [0, -21.4], [-2.6, -22.4]], { fill: '#8a5a3c', w: 0.6 }); // 稀疏的胎发
        p.line([[0, -24.4], [-0.6, -27], [1.4, -28], [2, -26.4], [0.8, -26]], '#8a5a3c', 1.1); // 小揪揪
        for (const s of [-1, 1]) p.shape([[0, -24.6], [s * 3.4, -26.8], [s * 3.6, -23]], { fill: '#ff6f9c', w: 0.6, smooth: false }); // 蝴蝶结
        p.dot(0, -24.7, 1, '#ffd6e4');
        face(p, pose);
        if (pose === 'idle') { p.ell(0, -14.8, 2.1, 1.5, { fill: '#7fd0ff', hatch: 0, w: 0.6 }); p.ell(0, -14.6, 0.9, 0.9, { fill: '#fff6c8', hatch: 0, w: 0.5 }); } // 奶嘴
        p.k.restore();
      },
    },
  };

  function drawHero(p, id, pose, crank, frame) {
    const a = HERO_ART[id];
    if (a.draw) return a.draw(p, pose, crank, frame);
    const lift = a.lift, skin = a.skin || SKIN, up = pose === 'happy'; // lift：腿更长，上半身整体抬高
    const raised = (draw) => { p.k.save(); p.k.translate(0, -lift); draw(); p.k.restore(); };
    raised(() => a.back(p));
    for (const s of [-1, 1]) { p.limb([[s * 2.5, -3.6 - lift], [s * 2.7, -1.4]], a.leg, 2.5); p.ell(s * 3.1, -0.6, 2.5, 1.3, { fill: a.shoe, w: 0.6 }); }
    raised(() => {
      a.body(p);
      for (const s of crank ? [-1] : [-1, 1]) {
        p.limb([[s * 4.8, -11], [s * 8.2, up ? -12.4 : -8.4], [s * 8.6, up ? -15 : -6.4]], a.arm, a.armW);
        p.ell(s * 8.7, up ? -16.6 : -5, 1.4, 1.4, { fill: skin, hatch: 0, w: 0.6 });
      }
      if (a.ears) for (const s of [-1, 1]) p.ell(s * 6.8, -17.6, 1.3, 1.7, { fill: skin, hatch: 0, w: 0.6 });
      p.ell(0, -18, 6.7, 6.1, { fill: skin, hatch: 0.3 });
      a.hair(p);
      face(p, pose, a.look);
      if (a.front) a.front(p, pose);
    });
  }
  const heroCache = {};
  // pose: idle | pull | cry | happy；crank=true 时右臂留给摇把，由 render.js 实时画
  GM.heroSprite = (id, pose, zoom = 1, crank = false) => {
    const key = [id, pose, zoom, crank].join();
    return heroCache[key] || (heroCache[key] = sprite(36, 38, (p, frame) => drawHero(p, id, pose, crank, frame), { oy: 35, zoom }));
  };
  GM.heroArt = (id, pose) => {
    const a = HERO_ART[id];
    return Object.assign({ dx: 0 }, a, a.at ? a.at(pose) : { head: [0, -18 - a.lift], shoulder: [4.6, -10.6 - a.lift] });
  };

  // 木台、绞盘架和提灯（原点是画面坐标 (0,0) 平移到地表中心）
  S.rig = sprite(84, 30, (p) => {
    p.shape([[-39, -2.5], [27, -2.5], [27, 1], [-39, 1]], { fill: '#b97f48', smooth: false });
    for (const x of [-30, -20, -9, 5, 16]) p.line([[x, -2.2], [x, 0.8]], '#6b4022', 0.6);
    p.limb([[-6.5, -2.5], [-5.5, -14]], '#8a5a34', 1.4); p.limb([[6.5, -2.5], [5.5, -14]], '#8a5a34', 1.4);
    p.limb([[-8, -14], [12, -14.4]], '#a86d3c', 1.4);
    p.shape([[-4.6, -11.4], [4.6, -11.4], [4.6, -5.4], [-4.6, -5.4]], { fill: '#e2c284', smooth: false });
    for (const x of [-2.6, 0, 2.6]) p.line([[x, -11], [x, -5.8]], '#a67f45', 0.5);
    p.line([[11, -14], [11, -12]], INK, 0.7);
    p.shape([[8.8, -12], [13.2, -12], [13.6, -6], [8.4, -6]], { fill: '#ffc04a', smooth: false, hatch: 0.3 });
    p.dot(11, -8.6, 1.3, '#fffbe0');
  }, { ox: 42, oy: 24 });

  // ---------- 背景 ----------
  // 天空、远山、树、土层；ground 是地表高度，首页与对局共用
  GM.paintScene = function (ground, seed) {
    const c = makeCanvas(C.W * RES, C.H * RES), k = c.getContext('2d');
    k.scale(RES, RES);
    const p = new Pen(k, seed), W = C.W, H = C.H, rnd = p.rng;
    const g = k.createLinearGradient(0, 0, 0, ground);
    [0, 0.6, 1].forEach((at, i) => g.addColorStop(at, T.sky[i]));
    k.fillStyle = g; k.fillRect(0, 0, W, ground + 2);
    for (let i = 0; i < ground * 7; i++) { // 蜡笔涂出的天空
      const x = rnd() * W, y = rnd() * ground, l = 12 + rnd() * 34;
      p.line([[x, y], [x + l / 2, y - 1 + p.j(1)], [x + l, y - 2.4]], rnd() < 0.5 ? T.skyLines[0] : T.skyLines[1], 0.8 + rnd());
    }
    const hill = (base, amp, f, ph, fill, ink) => {
      const pts = [[-8, ground + 8]];
      for (let x = -8; x <= W + 8; x += 12) pts.push([x, ground - base - amp * Math.sin(x * f + ph)]);
      pts.push([W + 8, ground + 8]);
      p.shape(pts, { fill, ink, w: 0.7, hatch: 0.5 });
    };
    hill(13, 5, 0.024, 1, ...T.hills[0]);
    hill(6, 3, 0.041, 4, ...T.hills[1]);
    const tree = (x, s) => {
      p.limb([[x, ground + 1], [x + 0.4, ground - 6 * s]], T.tree[0], 1.8 * s);
      p.shape([[-6, -6], [-7, -11], [-3, -16], [3, -16.5], [7, -11.5], [6, -6], [0, -4.6]].map(([a, b]) => [x + a * s, ground + b * s]), { fill: T.tree[1] });
      p.line([[x + 1 * s, ground - 13 * s], [x + 4 * s, ground - 11 * s]], T.tree[2], 0.8);
    };
    [[14, 0.9], [36, 0.7], [288, 0.8], [308, 1.05]].forEach(([x, s]) => tree(x, s));

    const soil = T.soil, d = (H - ground) / soil.length;
    soil.forEach((color, i) => {
      const y = ground + i * d, pts = [];
      for (let x = -10; x <= W + 10; x += 16) pts.push([x, y + (i ? Math.sin(x * 0.05 + i * 2) * 2.6 : 0)]);
      pts.push([W + 10, H + 10], [-10, H + 10]);
      p.shape(pts, { fill: color, hatch: 0, ink: i ? T.soilInk : null, w: 0.7 });
    });
    for (let i = 0; i < (H - ground) * 9; i++) { // 泥土的蜡笔纹
      const x = rnd() * W, y = ground + 5 + rnd() * (H - ground), l = 4 + rnd() * 12;
      p.line([[x, y], [x + l, y - l * 0.35]], rnd() < 0.5 ? T.soilLines[0] : T.soilLines[1], 0.7 + rnd());
    }
    for (let i = 0; i < 26; i++) p.ell(rnd() * W, ground + 13 + rnd() * (H - ground - 18), 1 + rnd() * 1.4, 0.8 + rnd() * 0.6, { ink: T.pebble, w: 0.5 });
    const turf = [[-5, ground - 1]];
    for (let x = 5; x < W + 6; x += 10) turf.push([x, ground - 1 + p.j(0.5)]);
    for (let x = W + 6; x > -6; x -= 6) turf.push([x, ground + 4 + rnd() * 3]);
    p.shape(turf, { fill: T.turf, w: 0.8 });
    for (let x = 1; x < W; x += 2.4) p.line([[x, ground], [x + p.j(1.4), ground - 2 - rnd() * 2.6]], rnd() < 0.5 ? T.blades[0] : T.blades[1], 0.7);
    for (const [x, col] of [[25, '#ff9cc4'], [56, '#fff0a8'], [84, '#c8b4ff'], [224, '#ff9cc4'], [250, '#fff0a8'], [272, '#c8b4ff']]) {
      p.line([[x, ground], [x + 0.5, ground - 4]], T.stem, 0.7);
      for (let a = 0; a < 5; a++) p.dot(x + 0.5 + Math.cos(a * 1.26) * 1.2, ground - 5 + Math.sin(a * 1.26) * 1.2, 0.85, col);
      p.dot(x + 0.5, ground - 5, 0.7, '#ffcf3a');
    }
    for (let i = 0; i < 5200; i++) { // 纸张颗粒
      k.fillStyle = rnd() < 0.5 ? 'rgba(255,255,255,.07)' : 'rgba(0,0,0,.1)';
      k.fillRect(rnd() * W, rnd() * H, 0.4, 0.4);
    }
    return c;
  };

  Object.assign(GM, { makeCanvas, makeSprite: sprite, Pen, RES, FRAMES, INK });
})(window);
