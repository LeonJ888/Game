// 像素素材：全部由代码生成，没有外部图片。
(function (root) {
  const GM = (root.GM = root.GM || {});

  const PAL = {
    k: '#2b1a12', h: '#f7c531', H: '#c98a14', y: '#fff3a0', s: '#f2b98a', S: '#d98e62',
    w: '#ffffff', W: '#d5dbe6', b: '#3b6fd1', B: '#274d9c', r: '#d8432f', R: '#97261c',
    n: '#6b4022', t: '#c99a5b', T: '#95683a', c: '#8ff0ff', d: '#3aa9e0', m: '#8a5a3c',
    M: '#64402a', p: '#ff9fa8', g: '#58c24a', G: '#2f8a34', v: '#a55bd6', V: '#6f3799', o: '#ff8a2a',
  };

  // 字符画：'.' 透明，其余字符查 PAL
  const ART = {
    miner: [
      '......kkkkkk......', '.....khhhhhhk.....', '....khhhyyhhhk....', '...kHHHHyyHHHHk...',
      '..kkkkkkkkkkkkkk..', '....kssssssssk....', '....ksskssksSk....', '....ksssSSsssk....',
      '....kwwwwwwwwk....', '....kwwkkkkwwk....', '.....kwwwwwwk.....', '....krkwwwwkrk....',
      '...krrbkwwkbrrk...', '..krrrbbkkbbrrrk..', '..krrkbbbbbbkrrk..', '..kssbbbyybbbssk..',
      '...kkbbbbbbbbkk...', '....kbbBkkBbbk....', '....kbbk..kbbk....', '...knnnk..knnnk...',
      '...kkkkk..kkkkk...',
    ],
    diamond: [
      '..kkkkkkk..', '.kwwccccdk.', 'kwwccccccdk', 'kcwccccdcdk', '.kcwcccddk.',
      '..kcwcddk..', '...kccdk...', '....kdk....', '.....k.....',
    ],
    bag: [
      '....kkkkkk....', '....kttttk....', '.....kyyk.....', '....kttttk....', '...kttkkttk...',
      '..kTtkttktTk..', '.kTtttttkttTk.', '.kTttttkkttTk.', 'kTttttkktttttk', 'kTttttttttttTk',
      'kTttttkktttTTk', 'kTTttttttttTTk', '.kTTTTTTTTTTk.', '..kkkkkkkkkk..',
    ],
    tnt: [
      '..kkkkkkkkkk..', '.krrrrrrrrrRk.', 'kkkkkkkkkkkkkk', 'krrrrrrrrrrRRk', 'kwwwwwwwwwwwwk',
      'kkkkwkwwkwkkkk', 'kwkwwkkwkwwkwk', 'kwkwwkwkkwwkwk', 'kwkwwkwwkwwkwk', 'kwwwwwwwwwwwwk',
      'krrrrrrrrrrRRk', 'kkkkkkkkkkkkkk', '.krrrrrrrrrRk.', '..kkkkkkkkkk..',
    ],
    mole: [
      '....kkkkkkk.....', '..kkmmmmmmmkk...', '.kmmmmmmmmmmmk..', 'kmmmmmmmmmkwmmk.',
      'kmmmmmmmmmkkmmpk', 'kmmmmmmmmmmmmppk', 'kMMmmmmmmmmmmmk.', '.kMMMMMMMMMMkk..',
      '..kpk.kpk.kpk...', '...k...k...k....',
    ],
    dynamite: ['....o', '...y.', '..k..', '.kkk.', 'krrRk', 'krwRk', 'krwRk', 'krrRk', 'krrRk', '.kkk.'],
    strength: [
      '..kkkk..', '..kTtk..', '..kkkk..', '...kk...', '..kggk..', '.kgwggk.', 'kgwgggGk',
      'kgggggGk', 'kggggGGk', '.kkkkkk.',
    ],
    clover: [
      '..kk.kk..', '.kggkggk.', 'kgwgkgwgk', 'kggggggGk', '.kkgggkk.', 'kggggggGk', 'kgggkggGk',
      '.kGkGkGk.', '..k.kGk..', '.....kk..',
    ],
    rockbook: [
      'kkkkkkkkk.', 'kvvvvvvvkk', 'kvvkkkvvkk', 'kvkWWwkvkk', 'kvkWWWkvkk', 'kvvkkkvvkk',
      'kvvvvvvvkk', 'kVVVVVVVkk', 'kwwwwwwwwk', 'kkkkkkkkkk',
    ],
    polish: [
      '...kkk...', '...khk...', '..kkkkk..', '.kddcddk.', '.kdcwcdk.', '.kcwwwck.', '.kdcwcdk.',
      '.kddcddk.', '.kddddBk.', '.kkkkkkk.',
    ],
  };
  GM.ART = ART;
  if (typeof document === 'undefined') return; // Node 测试只检查 ART

  function canvas(w, h) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    return c;
  }

  function fromArt(rows) {
    const c = canvas(rows[0].length, rows.length), g = c.getContext('2d');
    rows.forEach((row, y) => [...row].forEach((ch, x) => {
      if (ch === '.') return;
      g.fillStyle = PAL[ch];
      g.fillRect(x, y, 1, 1);
    }));
    return c;
  }

  // 不规则团块（金块、石头）：左上受光，分五阶上色并描边
  function blob(r, colors, seed) {
    const rng = GM.makeRng(seed), size = r * 2 + 4, mid = size / 2;
    const c = canvas(size, size), g = c.getContext('2d');
    const p1 = rng() * 6.28, p2 = rng() * 6.28;
    const inside = (x, y) => {
      const dx = x + 0.5 - mid, dy = (y + 0.5 - mid) * 1.12, a = Math.atan2(dy, dx);
      const edge = r * (0.94 + 0.09 * Math.sin(a * 3 + p1) + 0.06 * Math.sin(a * 5 + p2));
      return Math.hypot(dx, dy) <= edge;
    };
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      if (!inside(x, y)) continue;
      const rim = !inside(x - 1, y) || !inside(x + 1, y) || !inside(x, y - 1) || !inside(x, y + 1);
      const lit = (-(x - mid) - (y - mid) * 1.3) / r + (rng() - 0.5) * 0.45;
      let i = lit > 1.0 ? 4 : lit > 0.4 ? 3 : lit > -0.55 ? 2 : 1;
      if (rim) i = 0;
      g.fillStyle = colors[i];
      g.fillRect(x, y, 1, 1);
    }
    // 高光
    g.fillStyle = colors[4];
    const hx = Math.round(mid - r * 0.45), hy = Math.round(mid - r * 0.45);
    g.fillRect(hx, hy, Math.max(1, Math.round(r / 4)), 1);
    g.fillRect(hx, hy, 1, Math.max(1, Math.round(r / 4)));
    return c;
  }

  // 云：若干圆相并，顶边有月光，底部是暗影
  function cloud(w, h, puffs) {
    const c = canvas(w, h), g = c.getContext('2d');
    const inside = (x, y) => y < h && puffs.some(([px, py, pr]) => Math.hypot(x + 0.5 - px, y + 0.5 - py) < pr);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (!inside(x, y)) continue;
      g.fillStyle = !inside(x, y + 1) ? '#2a3264' : !inside(x, y + 3) || y > h - 4 ? '#3a447c' : !inside(x, y - 1) ? '#8a96cc' : '#525e9a';
      g.fillRect(x, y, 1, 1);
    }
    return c;
  }

  const GOLD = ['#7d4a0c', '#cf8512', '#f6b81f', '#ffdc4a', '#fffbd0'];
  const ROCK = ['#33333d', '#5f606e', '#858796', '#a9acb9', '#d9dce4'];
  const looks = (r, colors, s) => [0, 1, 2].map((i) => blob(r, colors, s + i * 97));

  const S = (GM.sprites = {
    goldS: looks(5, GOLD, 11), goldM: looks(8, GOLD, 23), goldL: looks(14, GOLD, 37),
    rockS: looks(6, ROCK, 41), rockL: looks(11, ROCK, 59),
    clouds: [
      cloud(54, 18, [[11, 13, 8], [22, 9, 9], [34, 10, 9], [45, 14, 7], [28, 15, 10]]),
      cloud(38, 13, [[8, 10, 6], [17, 7, 7], [27, 9, 6], [32, 11, 5], [21, 11, 6]]),
      cloud(26, 9, [[6, 7, 4], [13, 5, 5], [20, 7, 4]]),
    ],
  });
  for (const k of Object.keys(ART)) S[k] = fromArt(ART[k]);
  GM.makeCanvas = canvas;
})(typeof window !== 'undefined' ? window : globalThis);
