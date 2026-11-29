// Music and sound effects, made live with the Web Audio API (no audio files, all original).
// Browsers only allow sound after a click or key press, so the first one unlocks it.
window.GeltSound = (function () {
  "use strict";
  let ctx = null, master = null, music = null, noise = null;
  let enabled = localStorage.getItem("gelt-sound") !== "off";
  let mode = "off", timer = null, step = 0, next = 0;
  const listeners = [];
  const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);

  // "party": a bouncy Chanukah-flavoured groove in D minor (Dm – Gm – A – Dm), for setup and the win screen.
  // "think": a quiet pulse with a heartbeat, while a team is thinking.
  const PARTY_STEP = 60 / 128 / 2;
  const THINK_STEP = 60 / 70 / 2;
  const PROG = [[62, [0, 3, 7]], [67, [0, 3, 7]], [69, [0, 4, 7]], [62, [0, 3, 7]]];
  const TUNE = [ // semitones above D5 per eighth note, null = rest (one bar per chord)
    [0, null, 3, 2, 0, null, -2, null],
    [-2, null, 0, -2, -4, null, -5, null],
    [-5, -1, 2, null, 5, 4, 2, null],
    [0, null, 7, null, 0, null, null, null]
  ];

  function init() {
    if (ctx) return true;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = enabled ? 0.6 : 0;
    master.connect(ctx.destination);
    music = ctx.createGain();
    music.gain.value = 0.45;
    music.connect(master);
    noise = ctx.createBuffer(1, ctx.sampleRate * 0.5, ctx.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    ctx.onstatechange = () => listeners.forEach((fn) => fn());
    return true;
  }
  function unlock() { if (init() && ctx.state === "suspended") ctx.resume(); }
  ["pointerdown", "keydown"].forEach((ev) => document.addEventListener(ev, unlock, true));
  const ready = () => !!ctx && ctx.state === "running";
  const live = () => enabled && ready();

  function tone(freq, t, dur, type, vol, dest, attack) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + (attack || 0.01));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(dest || master);
    o.start(t); o.stop(t + dur + 0.05);
    return o;
  }
  function thump(t, vol, dest, from, to) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.setValueAtTime(from || 140, t);
    o.frequency.exponentialRampToValueAtTime(to || 42, t + 0.14);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.28);
    o.connect(g); g.connect(dest || music);
    o.start(t); o.stop(t + 0.32);
  }
  function hiss(t, dur, vol, highpass, dest) {
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noise;
    f.type = "highpass"; f.frequency.value = highpass;
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(dest || music);
    s.start(t); s.stop(t + dur + 0.02);
  }

  function playParty(s, t) {
    const bar = Math.floor(s / 8) % 4, b = s % 8, [root, shape] = PROG[bar];
    if (b % 2 === 0) tone(mtof(root - 24 + (b === 4 ? 7 : 0)), t, PARTY_STEP * 1.7, "triangle", 0.3, music);
    if (b === 1 || b === 3 || b === 5 || b === 7) shape.forEach((x) => tone(mtof(root + x), t, PARTY_STEP * 0.6, "square", 0.025, music));
    if (b === 0 || b === 4) thump(t, 0.6);
    if (b === 2 || b === 6) hiss(t, 0.1, 0.18, 1800);
    hiss(t, 0.03, 0.05, 8000);
    const n = TUNE[bar][b];
    if (n != null) tone(mtof(74 + n), t, PARTY_STEP * 1.6, "triangle", 0.09, music);
  }
  function playThink(s, t) {
    const b = s % 8;
    if (b === 0) { thump(t, 0.5, music, 90, 40); thump(t + 0.18, 0.35, music, 80, 38); }      // heartbeat
    if (b % 2 === 1) tone(mtof(62 + (Math.floor(s / 16) % 2 ? 1 : 0)), t, THINK_STEP * 0.5, "sine", 0.05, music);
    if (b === 0) [50, 57, 62].forEach((m) => tone(mtof(m + (Math.floor(s / 16) % 2 ? 1 : 0)), t, THINK_STEP * 8, "sine", 0.03, music, 0.4));
  }
  function schedule() {
    if (!ready()) return;
    const len = mode === "think" ? THINK_STEP : PARTY_STEP;
    if (next < ctx.currentTime) next = ctx.currentTime + 0.05;
    while (next < ctx.currentTime + 0.2) {
      (mode === "think" ? playThink : playParty)(step, next);
      next += len; step++;
    }
  }

  // ---------- public ----------
  function setMode(m) {
    if (m === mode) return;
    mode = m;
    step = 0; next = 0;
    if (m === "off") { clearInterval(timer); timer = null; return; }
    if (!timer) timer = setInterval(schedule, 40);
  }
  function toggle() {
    enabled = !enabled;
    localStorage.setItem("gelt-sound", enabled ? "on" : "off");
    unlock();
    if (master) master.gain.setTargetAtTime(enabled ? 0.6 : 0, ctx.currentTime, 0.05);
    listeners.forEach((fn) => fn());
    return enabled;
  }
  const now = () => ctx.currentTime;

  function select() { if (!live()) return; tone(880, now(), 0.08, "triangle", 0.15); }
  function lock() {
    if (!live()) return;
    const t = now();
    tone(mtof(62), t, 0.5, "sawtooth", 0.06); tone(mtof(69), t, 0.5, "triangle", 0.15); thump(t, 0.6, master);
  }
  function drumroll(seconds) {
    if (!live()) return;
    const t = now(), n = Math.floor(seconds / 0.045);
    for (let i = 0; i < n; i++) hiss(t + i * 0.045, 0.04, 0.04 + 0.2 * (i / n), 2500, master);
  }
  function correct() {
    if (!live()) return;
    const t = now();
    [74, 78, 81, 86].forEach((m, i) => tone(mtof(m), t + i * 0.09, 0.5, "triangle", 0.22));
    tone(mtof(86), t + 0.36, 1.2, "sine", 0.18);
    coins(0.4);
  }
  function wrong() {
    if (!live()) return;
    const t = now();
    tone(196, t, 0.25, "sawtooth", 0.12); tone(185, t + 0.25, 0.6, "sawtooth", 0.12);
  }
  function lifeline() {
    if (!live()) return;
    const t = now(), o = tone(300, t, 0.4, "triangle", 0.2);
    o.frequency.exponentialRampToValueAtTime(1200, t + 0.3);
  }
  function tick(last) { if (!live()) return; tone(last ? 1600 : 1100, now(), 0.06, "square", last ? 0.12 : 0.06); }
  // A shower of little coin "pings".
  function coins(delay) {
    if (!live()) return;
    const t = now() + (delay || 0);
    for (let i = 0; i < 14; i++) tone(2000 + Math.random() * 1800, t + i * 0.05 + Math.random() * 0.03, 0.18, "sine", 0.06);
  }
  function fanfare() {
    if (!live()) return;
    const t = now();
    [62, 66, 69, 74].forEach((m, i) => tone(mtof(m + 12), t + i * 0.14, 0.32, "triangle", 0.25));
    [62, 66, 69, 74, 78].forEach((m) => { tone(mtof(m), t + 0.6, 2, "sawtooth", 0.03, master, 0.05); tone(mtof(m + 12), t + 0.6, 2, "triangle", 0.08); });
    thump(t + 0.6, 0.8, master);
    coins(0.8);
  }

  return {
    setMode, toggle, unlock, select, lock, drumroll, correct, wrong, lifeline, tick, coins, fanfare,
    enabled: () => enabled, ready, onchange: (fn) => listeners.push(fn)
  };
})();
