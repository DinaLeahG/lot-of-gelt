// Background song (music/song.m4a or music/song.mp3) plus sound effects made live with the Web Audio API.
// Browsers only allow sound after a click or key press, so the first one unlocks it.
window.GeltSound = (function () {
  "use strict";
  let ctx = null, master = null, noise = null;
  let mode = "off";

  // The song loops the whole game while sound is on, and gets quieter while a team is thinking.
  const song = document.createElement("audio");
  song.loop = true; song.preload = "auto";
  song.innerHTML = '<source src="music/song.m4a" type="audio/mp4"><source src="music/song.mp3" type="audio/mpeg">';
  // The volume slider (0–1, saved) sets the song's volume; it's 35% of that while a team is thinking.
  // At 0 everything is muted, sound effects included.
  let musicVol = parseFloat(localStorage.getItem("gelt-music-vol"));
  if (!(musicVol >= 0 && musicVol <= 1)) musicVol = 0.7;
  const enabled = () => musicVol > 0;
  const songVolume = () => musicVol * (mode === "think" ? 0.35 : 1);
  function setMusicVolume(v) {
    const wasOn = enabled();
    musicVol = Math.min(1, Math.max(0, v));
    localStorage.setItem("gelt-music-vol", musicVol);
    if (enabled() !== wasOn) {
      if (master) master.gain.setTargetAtTime(enabled() ? 0.6 : 0, ctx.currentTime, 0.05);
      syncSong();
    } else song.volume = songVolume();
  }
  function syncSong() {
    song.volume = songVolume();
    if (enabled()) song.play().catch(() => {}); // refused until the first click: retried by unlock()
    else song.pause();
  }
  const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);


  function init() {
    if (ctx) return true;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = enabled() ? 0.6 : 0;
    master.connect(ctx.destination);
    noise = ctx.createBuffer(1, ctx.sampleRate * 0.5, ctx.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return true;
  }
  function unlock() {
    if (init() && ctx.state === "suspended") ctx.resume();
    if (enabled() && song.paused) syncSong();
  }
  ["pointerdown", "keydown"].forEach((ev) => document.addEventListener(ev, unlock, true));
  const ready = () => !!ctx && ctx.state === "running";
  const live = () => enabled() && ready();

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
    o.connect(g); g.connect(dest || master);
    o.start(t); o.stop(t + 0.32);
  }
  function hiss(t, dur, vol, highpass, dest) {
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noise;
    f.type = "highpass"; f.frequency.value = highpass;
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(dest || master);
    s.start(t); s.stop(t + dur + 0.02);
  }

  // ---------- public ----------
  function setMode(m) {
    if (m === mode) return;
    mode = m;
    song.volume = songVolume();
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
    setMode, unlock, select, lock, drumroll, correct, wrong, lifeline, tick, coins, fanfare,
    setMusicVolume, musicVolume: () => musicVol
  };
})();
