// WebAudio 合成的 8-bit 音效与背景音乐，没有音频文件。
(function (root) {
  const GM = root.GM;
  let ac = null, master = null, timer = null, nextAt = 0, step = 0;
  let muted = false;
  try { muted = localStorage.getItem('goldminer.muted') === '1'; } catch (e) { /* 隐私模式 */ }

  const hz = (n) => 440 * Math.pow(2, (n - 69) / 12); // MIDI 音高

  function note(freq, at, dur, type, vol, slideTo) {
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, at);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, at + dur);
    g.gain.setValueAtTime(vol, at);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    o.connect(g).connect(master);
    o.start(at);
    o.stop(at + dur + 0.02);
  }

  function noise(dur, vol) {
    const n = Math.floor(ac.sampleRate * dur), buf = ac.createBuffer(1, n, ac.sampleRate), d = buf.getChannelData(0);
    let v = 0;
    for (let i = 0; i < n; i++) {
      if (i % 12 === 0) v = Math.random() * 2 - 1; // 降采样得到颗粒感
      d[i] = v * Math.pow(1 - i / n, 2);
    }
    const s = ac.createBufferSource(), g = ac.createGain();
    s.buffer = buf; g.gain.value = vol;
    s.connect(g).connect(master);
    s.start();
  }

  const seq = (notes, gap, vol) => notes.forEach((n, i) => note(hz(n), ac.currentTime + i * gap, gap * 1.6, 'square', vol));

  const SFX = {
    start: () => seq([67, 72, 76], 0.08, 0.12),
    fire: () => note(520, ac.currentTime, 0.18, 'square', 0.08, 180),
    grab: () => note(160, ac.currentTime, 0.09, 'square', 0.14, 90),
    coin: () => seq([83, 88], 0.07, 0.12),
    rich: () => seq([76, 79, 84, 88, 91], 0.06, 0.13),
    poor: () => seq([52, 47], 0.1, 0.1),
    boom: () => noise(0.5, 0.5),
    tick: () => note(990, ac.currentTime, 0.05, 'square', 0.07),
    pick: () => note(660, ac.currentTime, 0.08, 'triangle', 0.18, 880),
    cry: () => [0, 0.28, 0.56].forEach((t) => note(700, ac.currentTime + t, 0.24, 'triangle', 0.2, 380)),
    loss: () => seq([60, 56, 51], 0.12, 0.12),
    combo: (e) => note(hz(76 + Math.min(e.n, 8) * 2), ac.currentTime + 0.12, 0.14, 'triangle', 0.16),
    // 宠物：Bumbie 汪汪，喔喔喵
    pet: (e) => (e.who === 'bumbie'
      ? [0, 0.17].forEach((t) => note(420, ac.currentTime + t, 0.1, 'sawtooth', 0.13, 190))
      : (note(520, ac.currentTime, 0.16, 'triangle', 0.2, 860), note(860, ac.currentTime + 0.15, 0.3, 'triangle', 0.18, 430))),
    buy: () => seq([79, 84, 91], 0.06, 0.12),
    deny: () => note(140, ac.currentTime, 0.15, 'square', 0.1),
    clear: () => seq([72, 76, 79, 84, 79, 84], 0.1, 0.13),
    over: () => seq([64, 62, 60, 55], 0.18, 0.12),
  };

  // 八分音符循环，0 为休止
  const LEAD = [72, 0, 76, 79, 81, 79, 76, 0, 74, 0, 77, 81, 79, 0, 74, 0, 72, 0, 76, 79, 84, 81, 79, 0, 77, 76, 74, 71, 72, 0, 0, 0];
  const BASS = [48, 55, 48, 55, 50, 57, 43, 55, 48, 55, 45, 52, 43, 50, 48, 43];
  const BEAT = 0.17;

  function schedule() {
    while (nextAt < ac.currentTime + 0.25) {
      const i = step % LEAD.length;
      if (LEAD[i]) note(hz(LEAD[i]), nextAt, BEAT * 1.1, 'square', 0.028);
      if (i % 2 === 0) note(hz(BASS[i / 2]), nextAt, BEAT * 1.8, 'triangle', 0.09);
      nextAt += BEAT;
      step++;
    }
  }

  GM.audio = {
    // 浏览器要求在用户手势里启动
    unlock() {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!ac && AC) {
        ac = new AC();
        master = ac.createGain();
        master.gain.value = muted ? 0 : 1;
        master.connect(ac.destination);
      }
      if (ac && ac.state === 'suspended') ac.resume();
    },
    play(name, e) { if (ac && !muted && SFX[name]) SFX[name](e); },
    music(on) {
      if (!ac || on === !!timer) return;
      if (on) { nextAt = ac.currentTime + 0.05; timer = setInterval(schedule, 80); }
      else { clearInterval(timer); timer = null; }
    },
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 1;
      try { localStorage.setItem('goldminer.muted', muted ? '1' : '0'); } catch (e) { /* 忽略 */ }
    },
    isMuted: () => muted,
  };
})(window);
