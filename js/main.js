// 入口：输入、主循环，以及把 core 的事件分发给画面和声音。
(function (root) {
  const GM = root.GM, C = GM.CFG;
  const canvas = document.getElementById('game');
  const game = (GM.game = new GM.Game());
  const STEP = 1 / 60;
  // best / bestRelay 单人和接力的最高纪录；save 为可以接着玩的存档
  const info = { best: 0, bestRelay: 0, isBest: false, save: null };
  try {
    info.best = Number(localStorage.getItem('goldminer.best')) || 0;
    info.bestRelay = Number(localStorage.getItem('goldminer.bestRelay')) || 0;
    const s = JSON.parse(localStorage.getItem('goldminer.save'));
    if (new GM.Game().restore(s)) info.save = s; // 先试读，坏存档当作没有
  } catch (e) { /* 隐私模式或存档损坏 */ }
  try { game.hero = GM.HEROES.find((h) => h.id === localStorage.getItem('goldminer.hero')) || game.hero; } catch (e) { /* 忽略 */ }
  GM.view.init(canvas);
  document.documentElement.style.background = GM.THEME.page; // 画面四周的留白

  // 手机竖着拿时把画面转 90° 铺满，不依赖系统的自动旋转；电脑窗口再窄也不转
  const phone = window.matchMedia('(pointer: coarse)');
  let turned = false;
  function layout() {
    const vw = window.innerWidth, vh = window.innerHeight;
    turned = phone.matches && vh > vw && vw < 700;
    const [aw, ah] = turned ? [vh, vw] : [vw, vh];
    const w = Math.min(aw, (ah * C.W) / C.H);
    canvas.style.width = w + 'px';
    canvas.style.height = (w * C.H) / C.W + 'px';
    canvas.style.transform = 'translate(-50%,-50%)' + (turned ? ' rotate(90deg)' : '');
  }
  function toGame(e) { // 屏幕坐标 → 逻辑坐标
    const dx = e.clientX - window.innerWidth / 2, dy = e.clientY - window.innerHeight / 2;
    const k = C.W / parseFloat(canvas.style.width);
    const [x, y] = turned ? [dy, -dx] : [dx, dy];
    return [x * k + C.W / 2, y * k + C.H / 2];
  }
  window.addEventListener('resize', layout);
  window.addEventListener('orientationchange', layout);
  layout();

  function saveBest() {
    const key = game.relay ? 'bestRelay' : 'best';
    info.isBest = game.money > info[key];
    if (!info.isBest) return;
    info[key] = game.money;
    try { localStorage.setItem('goldminer.' + key, String(info[key])); } catch (e) { /* 忽略 */ }
  }

  // 自动存档：对局中每 2 秒、每次过关 / 购买 / 暂停、以及离开页面时。失败后清除，首页和选人页不动存档。
  let sinceSave = 0;
  function autosave() {
    if (['title', 'select'].includes(game.state)) return;
    sinceSave = 0;
    info.save = game.state === 'over' ? null : game.snapshot();
    try {
      if (info.save) localStorage.setItem('goldminer.save', JSON.stringify(info.save));
      else localStorage.removeItem('goldminer.save');
    } catch (e) { /* 忽略 */ }
  }

  function dispatchEvents() {
    for (const e of game.drainEvents()) {
      if (e.type === 'clear' || e.type === 'over') saveBest();
      if (['start', 'clear', 'over', 'buy'].includes(e.type)) autosave();
      if (e.type === 'start' && !game.relay) { try { localStorage.setItem('goldminer.hero', game.hero.id); } catch (err) { /* 忽略 */ } }
      GM.view.onEvent(e);
      GM.audio.play(e.type === 'gain' ? e.grade : e.type, e);
    }
    GM.audio.music(game.state === 'play' || game.state === 'ready');
  }

  function act(id) {
    GM.audio.unlock();
    if (id === 'mute') GM.audio.toggleMute();
    else if (id === 'pause') { game.togglePause(); autosave(); }
    else if (id === 'dynamite') game.useDynamite();
    else if (id === 'finish') game.finishEarly();
    else if (id === 'home') game.goHome();
    else if (id === 'continue' || (id === 'primary' && game.state === 'title' && info.save)) game.restore(info.save);
    else if (id === 'relay') { if (game.state === 'select') game.startGame(true); }
    else if (id.startsWith('pet_')) { const who = id.slice(4); GM.view.onEvent({ type: 'petTap', who }); GM.audio.play('pet', { who }); }
    else if (id === 'select') game.goSelect();
    else if (id === 'prev') game.cycleHero(-1);
    else if (id === 'next') game.cycleHero(1);
    else if (id.startsWith('hero')) game.pickHero(Number(id.slice(4)));
    else if (id.startsWith('buy')) game.buy(Number(id.slice(3)));
    else game.primary();
    dispatchEvents();
    GM.view.draw(game, 0, info); // 立即更新按钮区域，紧接着的点击才能命中新页面
  }

  const KEYS = {
    Space: 'primary', Enter: 'primary', ArrowDown: 'primary', KeyS: 'primary',
    ArrowUp: 'dynamite', KeyW: 'dynamite', KeyP: 'pause', Escape: 'pause', KeyM: 'mute', KeyN: 'finish',
    ArrowLeft: 'prev', KeyA: 'prev', ArrowRight: 'next', KeyD: 'next',
  };
  window.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const num = /^(?:Digit|Numpad)([1-5])$/.exec(e.code);
    const id = num ? (game.state === 'select' ? 'hero' : 'buy') + (num[1] - 1)
      : e.code === 'Escape' && game.state === 'select' ? 'home' : KEYS[e.code];
    if (!id) return;
    e.preventDefault();
    if (!e.repeat) act(id);
  });

  canvas.addEventListener('pointerdown', (e) => {
    if (e.button) return;
    const id = GM.view.hit(...toGame(e));
    // 对局中点空白处等于放钩；首页、选人、商店和结算页只认按钮
    if (id) act(id);
    else if (['ready', 'play'].includes(game.state)) act('primary');
  });

  // iOS 只在抬手 / 点击时允许启动声音
  for (const t of ['pointerup', 'touchend', 'click']) window.addEventListener(t, () => GM.audio.unlock());
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  const autoPause = () => { if (game.state === 'play') { game.togglePause(); dispatchEvents(); } autosave(); };
  window.addEventListener('pagehide', autosave);
  window.addEventListener('blur', autoPause);
  document.addEventListener('visibilitychange', () => { if (document.hidden) autoPause(); });

  // 固定步长更新，结果与刷新率无关。GM.frame 也供调试时手动推进。
  let acc = 0, last = 0;
  GM.frame = function (dt) {
    acc += dt;
    while (acc >= STEP) { game.update(STEP); acc -= STEP; }
    dispatchEvents();
    if (game.state === 'play' && (sinceSave += dt) > 2) autosave();
    GM.view.draw(game, dt, info);
  };
  requestAnimationFrame(function loop(now) {
    const dt = Math.min(0.1, last ? (now - last) / 1000 : 0);
    last = now;
    GM.frame(dt);
    requestAnimationFrame(loop);
  });
})(window);
