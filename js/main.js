// 入口：输入、主循环，以及把 core 的事件分发给画面和声音。
(function (root) {
  const GM = root.GM, C = GM.CFG;
  const canvas = document.getElementById('game');
  const game = (GM.game = new GM.Game());
  const STEP = 1 / 60;
  const info = { best: 0, isBest: false };
  try { info.best = Number(localStorage.getItem('goldminer.best')) || 0; } catch (e) { /* 隐私模式 */ }
  GM.view.init(canvas);

  function saveBest() {
    info.isBest = game.money > info.best;
    if (!info.isBest) return;
    info.best = game.money;
    try { localStorage.setItem('goldminer.best', String(info.best)); } catch (e) { /* 忽略 */ }
  }

  function dispatchEvents() {
    for (const e of game.drainEvents()) {
      if (e.type === 'clear' || e.type === 'over') saveBest();
      GM.view.onEvent(e);
      GM.audio.play(e.type === 'gain' ? e.grade : e.type);
    }
    GM.audio.music(game.state === 'play' || game.state === 'ready');
  }

  function act(id) {
    GM.audio.unlock();
    if (id === 'mute') GM.audio.toggleMute();
    else if (id === 'pause') game.togglePause();
    else if (id === 'dynamite') game.useDynamite();
    else if (id === 'finish') game.finishEarly();
    else if (id.startsWith('buy')) game.buy(Number(id.slice(3)));
    else game.primary();
    dispatchEvents();
  }

  const KEYS = {
    Space: 'primary', Enter: 'primary', ArrowDown: 'primary', KeyS: 'primary',
    ArrowUp: 'dynamite', KeyW: 'dynamite', KeyP: 'pause', Escape: 'pause', KeyM: 'mute', KeyN: 'finish',
  };
  window.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const num = /^(?:Digit|Numpad)([1-5])$/.exec(e.code);
    const id = num ? 'buy' + (num[1] - 1) : KEYS[e.code];
    if (!id) return;
    e.preventDefault();
    if (!e.repeat) act(id);
  });

  canvas.addEventListener('pointerdown', (e) => {
    if (e.button) return;
    const r = canvas.getBoundingClientRect();
    const id = GM.view.hit(((e.clientX - r.left) / r.width) * C.W, ((e.clientY - r.top) / r.height) * C.H);
    // 对局中点空白处等于放钩；商店和结算页只认按钮
    if (id) act(id);
    else if (['title', 'ready', 'play', 'pause'].includes(game.state)) act('primary');
  });

  const autoPause = () => { if (game.state === 'play') { game.togglePause(); dispatchEvents(); } };
  window.addEventListener('blur', autoPause);
  document.addEventListener('visibilitychange', () => { if (document.hidden) autoPause(); });

  // 固定步长更新，结果与刷新率无关。GM.frame 也供调试时手动推进。
  let acc = 0, last = 0;
  GM.frame = function (dt) {
    acc += dt;
    while (acc >= STEP) { game.update(STEP); acc -= STEP; }
    dispatchEvents();
    GM.view.draw(game, dt, info);
  };
  requestAnimationFrame(function loop(now) {
    const dt = Math.min(0.1, last ? (now - last) / 1000 : 0);
    last = now;
    GM.frame(dt);
    requestAnimationFrame(loop);
  });
})(window);
