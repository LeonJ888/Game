// 手绘素材：用「画笔」Pen 画出抖动的墨线和蜡笔填色，全部由代码生成，没有外部图片。
// 每个素材画 FRAMES 张略有不同的版本轮流显示，形成手绘动画的「线条在呼吸」效果。
(function (root) {
  const GM = root.GM, C = GM.CFG;
  const RES = 4;       // 每逻辑像素的实际像素数
  const FRAMES = 3;
  const INK = '#1e1830';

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
      draw(new Pen(k, nextSeed++ * 7919));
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
      { fill: '#5d6bab', ink: '#aab6ec', w: 0.7, hatch: 0.8 });
  });
  S.clouds = [cloud(50, 14), cloud(36, 11), cloud(24, 8)];

  // ---------- 矿工角色（原点在两脚之间） ----------
  const SKIN = '#ffdcbc';
  function face(p, pose) {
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
    } else {
      p.dot(-2.5, -18, 0.85, INK); p.dot(2.5, -18, 0.85, INK);
      p.dot(-2.2, -18.3, 0.25, '#fff'); p.dot(2.8, -18.3, 0.25, '#fff');
      p.line([[-1.3, -15.2], [0, -14.4], [1.3, -15.2]], INK, 0.7, 0.1);
    }
    p.dot(-4.3, -16, 1.1, 'rgba(255,110,110,.45)'); p.dot(4.3, -16, 1.1, 'rgba(255,110,110,.45)');
  }

  const HERO_ART = {
    jinzitong: {
      arm: SKIN, armW: 3.4, leg: '#4a5bb0',
      back(p) { p.ell(0, -27.6, 2.4, 2.2, { fill: '#352a48' }); },
      body(p) { // 红肚兜，正中一个「金」字
        p.shape([[-5, -12.5], [5, -12.5], [6.4, -7], [5.6, -3.4], [-5.6, -3.4], [-6.4, -7]], { fill: SKIN, hatch: 0.6 });
        p.shape([[-3, -12.4], [3, -12.4], [5.6, -7], [0, -2.6], [-5.6, -7]], { fill: '#e23c36', smooth: false });
        p.word('金', 0, -7.8, 5, '#ffe15a');
      },
      hair(p) {
        p.shape([[-6.8, -18], [-7.2, -22.5], [-3.5, -26], [3.5, -26], [7.2, -22.5], [6.8, -18], [4, -21.2], [0, -20.4], [-4, -21.2]], { fill: '#352a48' });
        p.line([[-6.6, -21.4], [0, -22.4], [6.6, -21.4]], '#ffcf3a', 1.7, 0.1);
        p.dot(0, -22.4, 1.4, '#e23c36');
      },
    },
    weiyufei: {
      arm: '#fff0d8', armW: 2.2, leg: '#2b7f7a',
      back(p) { p.shape([[-7.6, -21], [-8.2, -14], [-5, -11.8], [5, -11.8], [8.2, -14], [7.6, -21], [0, -26]], { fill: '#6b4032' }); },
      body(p) {
        p.shape([[-4.4, -12.5], [4.4, -12.5], [5.6, -3.4], [-5.6, -3.4]], { fill: '#fff0d8', smooth: false, hatch: 0.5 });
        p.shape([[-3, -9.6], [3, -9.6], [5.2, -7], [5.6, -3.2], [-5.6, -3.2], [-5.2, -7]], { fill: '#35a79f', smooth: false });
        p.line([[-3, -9.6], [-3.4, -12.4]], '#35a79f', 1.2); p.line([[3, -9.6], [3.4, -12.4]], '#35a79f', 1.2);
      },
      hair(p) {
        p.shape([[-7, -17], [-7, -22], [0, -24], [7, -22], [7, -17], [4.6, -20.4], [0, -19.8], [-4.6, -20.4]], { fill: '#6b4032' });
        p.shape([[-7.6, -21.6], [-6, -26], [0, -28.6], [6, -26], [7.6, -21.6], [0, -22.6]], { fill: '#f0b52e' });
        p.dot(0, -24.8, 1.9, INK); p.dot(0, -24.8, 1.3, '#fffbd8');
      },
      front(p) { // 圆眼镜 + 小算盘
        for (const s of [-1, 1]) p.ell(s * 2.6, -17.9, 2.2, 2.1, { ink: '#4a2f6b', w: 0.6, jit: 0.1 });
        p.line([[-0.5, -18], [0.5, -18]], '#4a2f6b', 0.6, 0);
        p.shape([[-12.4, -10], [-6.4, -10], [-6.4, -4.4], [-12.4, -4.4]], { fill: '#a8683a', smooth: false, w: 0.6, jit: 0.15 });
        for (const y of [-8.4, -6.2]) { p.line([[-12, y], [-6.8, y]], INK, 0.35, 0); for (const x of [-11, -9.4, -7.8]) p.dot(x, y, 0.65, '#ffe15a'); }
      },
    },
    freya: {
      arm: '#ffffff', armW: 2, leg: '#ffdcbc',
      back(p) {
        for (const s of [-1, 1]) {
          p.shape([[s * 3, -11], [s * 8, -17.5], [s * 14, -19], [s * 14.6, -14], [s * 12, -10.5], [s * 9.6, -7.6], [s * 4, -7]], { fill: '#f4f6ff', ink: '#6f78b8' });
          p.line([[s * 6, -10], [s * 12, -14.6]], '#a9b4e4', 0.6); p.line([[s * 6, -8.6], [s * 10.4, -10.4]], '#a9b4e4', 0.6);
        }
        p.shape([[-7, -22], [-8.6, -14], [-8, -6.6], [-3, -8], [3, -8], [8, -6.6], [8.6, -14], [7, -22], [0, -27]], { fill: '#f9d35e' });
      },
      body(p) {
        p.shape([[-3.4, -12.5], [3.4, -12.5], [6.8, -3], [3.4, -2], [0, -3], [-3.4, -2], [-6.8, -3]], { fill: '#ffffff', hatch: 0.5 });
        p.line([[-4.2, -8.4], [0, -7.6], [4.2, -8.4]], '#7fb2ff', 1.2);
        p.dot(0, -7.8, 1, '#ffcf3a');
      },
      hair(p) {
        p.shape([[-7.2, -15.5], [-7.6, -22], [-3.5, -26], [3.5, -26], [7.6, -22], [7.2, -15.5], [5.4, -20], [1.6, -21.6], [-2, -20], [-5.4, -20]], { fill: '#f9d35e' });
        p.ell(0, -29.6, 5.2, 1.6, { ink: '#c9962a', w: 2 }); p.ell(0, -29.6, 5.2, 1.6, { ink: '#fff08a', w: 1.1, jit: 0.1 });
      },
    },
  };

  function drawHero(p, id, pose, crank) {
    const a = HERO_ART[id];
    a.back(p);
    for (const s of [-1, 1]) { p.limb([[s * 2.4, -4], [s * 2.6, -1.4]], a.leg, 2.2); p.ell(s * 3, -0.6, 2.4, 1.3, { fill: '#7a4a34', w: 0.6 }); }
    a.body(p);
    const up = pose === 'happy';
    p.limb([[-4.8, -11], [-8.2, up ? -12.4 : -8.4], [-8.6, up ? -16 : -5.8]], a.arm, a.armW);
    if (!crank) p.limb([[4.8, -11], [8.2, up ? -12.4 : -8.4], [8.6, up ? -16 : -5.8]], a.arm, a.armW);
    p.ell(0, -18, 6.7, 6.1, { fill: SKIN, hatch: 0.35 });
    a.hair(p);
    face(p, pose);
    if (a.front) a.front(p);
  }
  const heroCache = {};
  // pose: idle | pull | cry | happy；crank=true 时右臂留给摇把，由 render.js 实时画
  GM.heroSprite = (id, pose, zoom = 1, crank = false) => {
    const key = [id, pose, zoom, crank].join();
    return heroCache[key] || (heroCache[key] = sprite(36, 38, (p) => drawHero(p, id, pose, crank), { oy: 35, zoom }));
  };
  GM.heroArm = (id) => HERO_ART[id];

  // 木台、绞盘架和提灯（原点是画面坐标 (0,0) 平移到地表中心）
  S.rig = sprite(74, 30, (p) => {
    p.shape([[-34, -2.5], [27, -2.5], [27, 1], [-34, 1]], { fill: '#b97f48', smooth: false });
    for (const x of [-22, -9, 5, 16]) p.line([[x, -2.2], [x, 0.8]], '#6b4022', 0.6);
    p.limb([[-6.5, -2.5], [-5.5, -14]], '#8a5a34', 1.4); p.limb([[6.5, -2.5], [5.5, -14]], '#8a5a34', 1.4);
    p.limb([[-8, -14], [12, -14.4]], '#a86d3c', 1.4);
    p.shape([[-4.6, -11.4], [4.6, -11.4], [4.6, -5.4], [-4.6, -5.4]], { fill: '#e2c284', smooth: false });
    for (const x of [-2.6, 0, 2.6]) p.line([[x, -11], [x, -5.8]], '#a67f45', 0.5);
    p.line([[11, -14], [11, -12]], INK, 0.7);
    p.shape([[8.8, -12], [13.2, -12], [13.6, -6], [8.4, -6]], { fill: '#ffc04a', smooth: false, hatch: 0.3 });
    p.dot(11, -8.6, 1.3, '#fffbe0');
  }, { ox: 37, oy: 24 });

  // ---------- 背景 ----------
  // 夜空、远山、树、土层；ground 是地表高度，首页与对局共用
  GM.paintScene = function (ground, seed) {
    const c = makeCanvas(C.W * RES, C.H * RES), k = c.getContext('2d');
    k.scale(RES, RES);
    const p = new Pen(k, seed), W = C.W, H = C.H, rnd = p.rng;
    const g = k.createLinearGradient(0, 0, 0, ground);
    g.addColorStop(0, '#141a45'); g.addColorStop(0.6, '#2a3470'); g.addColorStop(1, '#5a5596');
    k.fillStyle = g; k.fillRect(0, 0, W, ground + 2);
    for (let i = 0; i < ground * 7; i++) { // 蜡笔涂出的天空
      const x = rnd() * W, y = rnd() * ground, l = 12 + rnd() * 34;
      p.line([[x, y], [x + l / 2, y - 1 + p.j(1)], [x + l, y - 2.4]], rnd() < 0.5 ? 'rgba(150,170,255,.07)' : 'rgba(8,8,40,.1)', 0.8 + rnd());
    }
    const hill = (base, amp, f, ph, fill, ink) => {
      const pts = [[-8, ground + 8]];
      for (let x = -8; x <= W + 8; x += 12) pts.push([x, ground - base - amp * Math.sin(x * f + ph)]);
      pts.push([W + 8, ground + 8]);
      p.shape(pts, { fill, ink, w: 0.7, hatch: 0.5 });
    };
    hill(13, 5, 0.024, 1, '#333c78', '#5a66a8');
    hill(6, 3, 0.041, 4, '#264a66', '#4a7a90');
    const tree = (x, s) => {
      p.limb([[x, ground + 1], [x + 0.4, ground - 6 * s]], '#5a3c4a', 1.8 * s);
      p.shape([[-6, -6], [-7, -11], [-3, -16], [3, -16.5], [7, -11.5], [6, -6], [0, -4.6]].map(([a, b]) => [x + a * s, ground + b * s]), { fill: '#2c6a68' });
      p.line([[x + 1 * s, ground - 13 * s], [x + 4 * s, ground - 11 * s]], '#7fc0a8', 0.8);
    };
    [[14, 0.9], [36, 0.7], [288, 0.8], [308, 1.05]].forEach(([x, s]) => tree(x, s));

    const soil = ['#75506a', '#61435f', '#503754', '#412c48', '#33223b'], d = (H - ground) / soil.length;
    soil.forEach((color, i) => {
      const y = ground + i * d, pts = [];
      for (let x = -10; x <= W + 10; x += 16) pts.push([x, y + (i ? Math.sin(x * 0.05 + i * 2) * 2.6 : 0)]);
      pts.push([W + 10, H + 10], [-10, H + 10]);
      p.shape(pts, { fill: color, hatch: 0, ink: i ? 'rgba(25,12,35,.4)' : null, w: 0.7 });
    });
    for (let i = 0; i < (H - ground) * 9; i++) { // 泥土的蜡笔纹
      const x = rnd() * W, y = ground + 5 + rnd() * (H - ground), l = 4 + rnd() * 12;
      p.line([[x, y], [x + l, y - l * 0.35]], rnd() < 0.5 ? 'rgba(255,215,235,.06)' : 'rgba(18,6,28,.13)', 0.7 + rnd());
    }
    for (let i = 0; i < 26; i++) p.ell(rnd() * W, ground + 13 + rnd() * (H - ground - 18), 1 + rnd() * 1.4, 0.8 + rnd() * 0.6, { ink: 'rgba(230,200,230,.22)', w: 0.5 });
    const turf = [[-5, ground - 1]];
    for (let x = 5; x < W + 6; x += 10) turf.push([x, ground - 1 + p.j(0.5)]);
    for (let x = W + 6; x > -6; x -= 6) turf.push([x, ground + 4 + rnd() * 3]);
    p.shape(turf, { fill: '#3f8a68', w: 0.8 });
    for (let x = 1; x < W; x += 2.4) p.line([[x, ground], [x + p.j(1.4), ground - 2 - rnd() * 2.6]], rnd() < 0.5 ? '#6bbf88' : '#2f7560', 0.7);
    for (const [x, col] of [[25, '#ff9cc4'], [56, '#fff0a8'], [84, '#c8b4ff'], [224, '#ff9cc4'], [250, '#fff0a8'], [272, '#c8b4ff']]) {
      p.line([[x, ground], [x + 0.5, ground - 4]], '#2f7560', 0.7);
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
