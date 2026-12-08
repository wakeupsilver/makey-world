// MAKEY MAKEY WORLD — _audio-lab/lab.js
// The audio lab: play every theme, stinger and sound effect from docs/design/09-MUSIC-AND-SOUND.md.
// Also exposes window.lab.render(job) for tools/render-audio.mjs (OfflineAudioContext → WAV + measurements).
import { createEngine, STATES, MIX } from './engine.js';
import { SFX, TOP15 } from './sfx-bank.js';
import { THEMES, STINGERS, THEME_ORDER, scheduleOldMusic } from './themes.js';
import { analyze, shortTerm, toWav, toBase64 } from './analyze.js';

const SR = 44100;
const CAST = ['memo', 'tally', 'quill', 'ohm', 'wren', 'static'];
const KEYMAP = { ArrowLeft: 'left', ArrowUp: 'up', ArrowRight: 'right', ArrowDown: 'down', Space: 'space', KeyW: 'w', KeyA: 'a', KeyS: 's', KeyD: 'd', KeyF: 'f', KeyG: 'g' };

// ---- how each sound is demonstrated (lab buttons and the demo WAVs) ---------------------------------------------
function demo(e, name, t0) {
  const d = SFX[name].demo, at = (dt, o = {}) => e.sfx(name, { ...o, at: t0 + dt });
  if (d === 'keys') { ['left', 'up', 'right', 'up', 'click'].forEach((k, i) => at(i * 0.24, { key: k })); ['left', 'up', 'right', 'up', 'down'].forEach((k, i) => at(1.5 + i * 0.24, { key: k })); at(2.9, { key: 'space' }); at(3.3, { key: 'space' }); return 4.0; }
  if (d === 'scale') { for (let i = 0; i < 8; i++) at(i * 0.16, { i }); return 1.7; }
  if (d === 'walk') { for (let i = 0; i < 6; i++) at(i * 0.36); for (let i = 0; i < 4; i++) at(2.4 + i * 0.36, { surface: 'dock' }); for (let i = 0; i < 4; i++) at(4.1 + i * 0.36, { surface: 'grass' }); for (let i = 0; i < 4; i++) at(5.8 + i * 0.36, { surface: 'trace' }); return 7.4; }
  if (d === 'combo') { for (let i = 0; i < 7; i++) at(i * 0.22, { combo: i }); return 2.2; }
  if (d === 'talk') { let t = 0; for (const who of CAST) { for (let i = 0; i < 8; i++) { if (i === 4) t += 0.09; at(t, { who }); t += who === 'wren' ? 0.12 : who === 'static' ? 0.06 : 0.085; } t += 0.45; } return t; }
  if (d === 'type') { let t = 0; 'the gap is here'.split('').forEach((c) => { at(t, { k: c === ' ' ? 'space' : undefined }); t += 0.09 + (c === ' ' ? 0.05 : 0); }); at(t + 0.1, { k: 'enter' }); return t + 0.7; }
  if (d === 'once') { at(0); return (SFX[name].len || 1.4); }
  if (name === 'good') { for (let i = 0; i < 4; i++) at(i * 0.5, { streak: i }); return 2.4; }
  for (let i = 0; i < 3; i++) at(i * 0.42); return 1.5;
}

// ---- offline rendering ------------------------------------------------------------------------------------------
function offline(seconds) { return new OfflineAudioContext(2, Math.ceil(SR * seconds), SR); }
const mk = (ctx, extra = {}) => createEngine(ctx, { bank: SFX, seed: 7, ...extra });
function fadeTail(e, seconds, tail = 1.2) { e.buses.out.gain.setValueAtTime(1, seconds - tail); e.buses.out.gain.linearRampToValueAtTime(0, seconds - 0.02); }

const SCENES = {
  // A minute in the world: walk the Junction, grab sparks, find a lesson ring, read a card, hear Ohm, start the lesson.
  world: { seconds: 34, run(e) {
    const m = e.music; m.load(THEMES.junction, 0); m.setState('explore', 0, 0.01); m.start(0.1); m.scheduleUntil(7);
    for (let t = 0.6; t < 6.4; t += 0.36) e.sfx('step', { at: t });
    [3.0, 3.5, 4.0].forEach((t, i) => e.sfx('spark', { at: t, combo: i }));
    e.sfx('ringNear', { at: 6.6 }); m.setState('near', 7, 1); m.scheduleUntil(10.4);
    for (let t = 7.0; t < 9.2; t += 0.36) e.sfx('step', { at: t });
    e.sfx('portalEnter', { at: 9.3 }); e.sfx('cardOpen', { at: 10.4 });
    m.setState('reading', 10.4); m.scheduleUntil(19.5);
    e.sfx('pop', { at: 11.0 });
    m.duck(true, 11.2); let t = 11.3; for (let i = 0; i < 26; i++) { if (i % 7 === 6) t += 0.22; e.sfx('talk', { at: t, who: 'ohm' }); t += 0.09; } m.duck(false, t + 0.1);
    [15.4, 15.8, 16.2].forEach((x, i) => e.sfx('menuMove', { at: x, i })); e.sfx('menuSelect', { at: 16.9 });
    e.sfx('hint', { at: 17.8 });
    e.sfx('cardClose', { at: 19.3 }); m.setState('explore', 19.5, 0.8); m.scheduleUntil(21);
    e.stinger(STINGERS.lessonStart, 20.0); m.scheduleUntil(27);
    for (let x = 22; x < 25.5; x += 0.36) e.sfx('step', { at: x, surface: 'dock' });
    e.sfx('staticZap', { at: 25.8 });
    m.setState('bloom', 27, 0.4); e.stinger(STINGERS.finish, 27.2); m.scheduleUntil(34);
  } },
  // Half a minute in a math game: the focus bed grows with each level; presses, a kind "not yet", snaps, a clear.
  game: { seconds: 30, run(e) {
    const m = e.music; m.load(THEMES['focus-math'], 0); m.setState('game0', 0, 0.01); m.start(0.1); m.scheduleUntil(5);
    const sd = 60 / 104 / 4, beat = (b) => 0.1 + b * 4 * sd;
    ['left', 'up', 'right', 'up'].forEach((k, i) => e.sfx('press', { at: beat(2 + i), key: k }));
    e.sfx('tick', { at: beat(6.5) }); e.sfx('tick', { at: beat(7) }); e.sfx('place', { at: beat(8) });
    m.setState('game1', 5); m.scheduleUntil(11);
    e.sfx('press', { at: beat(9), key: 'space' }); e.sfx('notYet', { at: beat(9) + 0.12 });
    ['left', 'left', 'up'].forEach((k, i) => e.sfx('press', { at: beat(11 + i), key: k }));
    e.sfx('snap', { at: beat(14) }); e.sfx('good', { at: beat(14) + 0.1, streak: 0 });
    ['right', 'up'].forEach((k, i) => e.sfx('press', { at: beat(16 + i), key: k }));
    e.sfx('snap', { at: beat(18) }); e.sfx('good', { at: beat(18) + 0.1, streak: 1 });
    m.setState('game2', 11); m.scheduleUntil(17);
    for (let i = 0; i < 6; i++) e.sfx('count', { at: beat(20) + i * 0.07, i });
    ['down', 'left', 'up', 'right'].forEach((k, i) => e.sfx('press', { at: beat(22 + i * 0.5), key: k }));
    e.sfx('snap', { at: beat(24.5) }); e.sfx('good', { at: beat(24.5) + 0.1, streak: 2 });
    e.sfx('press', { at: beat(26), key: 'space' }); e.sfx('notYet', { at: beat(26) + 0.12 });
    e.sfx('press', { at: beat(28), key: 'click' }); e.sfx('snap', { at: beat(29) }); e.sfx('great', { at: beat(29) + 0.1 });
    m.setState('game3', 17); m.scheduleUntil(25);
    ['left', 'up', 'right', 'up', 'click'].forEach((k, i) => e.sfx('press', { at: beat(34 + i * 0.5), key: k }));
    e.sfx('star', { at: beat(38) });
    e.stinger(STINGERS.levelClear, beat(42)); m.setState('bloom', beat(42), 0.3); m.scheduleUntil(30);
  } },
  // Old vs new, back to back: old sound, then the new one.
  ab: { seconds: 15, run(e) {
    e.setKey(THEMES.title.key);
    let t = 0.2; const pair = (a, b, gap = 0.9, oa = {}, ob = {}) => { for (let i = 0; i < 2; i++) e.sfx(a, { ...oa, at: t + i * 0.3 }); t += gap; for (let i = 0; i < 2; i++) e.sfx(b, { ...ob, at: t + i * 0.3 }); t += gap + 0.3; };
    pair('oldTick', 'tick'); pair('oldBlip', 'menuMove'); pair('oldGood', 'good', 1.1); pair('oldMiss', 'notYet', 1.2); pair('oldKick', 'drumKick');
    e.sfx('oldWin', { at: t }); e.sfx('win', { at: t + 1.6 });
  } },
};

async function render(job) {
  let ctx, e, seconds, extra = {};
  if (job.kind === 'theme') {
    seconds = job.seconds || 30; ctx = offline(seconds); e = mk(ctx, { reverb: job.reverb !== false });
    const th = THEMES[job.id], m = e.music; m.load(th, 0);
    // Scheduled 0.6 s ahead in 0.3 s hops, like the live engine, so the render speed is an honest CPU measure.
    const plan = job.id.startsWith('focus-')            // focus beds are shown as a level ramp
      ? [[6, 'game1'], [12, 'game2'], [18, 'game3']] : [];
    m.setState(job.id.startsWith('focus-') ? 'game0' : (job.state || 'explore'), 0, 0.01);
    if (job.solo != null) { plan.length = 0; m.setState('near', 0, 0.01); m.setLayers([0, 1, 2, 3, 4].map((k) => (k === job.solo ? 1 : 0)), 0, 0.01); }
    m.start(0.1); m.scheduleUntil(0.6);
    for (let t = 0.3; t < seconds; t += 0.3) ctx.suspend(t).then(() => { while (plan.length && plan[0][0] <= t + 0.3) { const [at, st] = plan.shift(); m.setState(st, at); } m.scheduleUntil(t + 0.6); ctx.resume(); });
    fadeTail(e, seconds);
  } else if (job.kind === 'tour') {           // exploring → near a lesson → reading (+ a voice) → exploring → success bloom
    seconds = 34; ctx = offline(seconds); e = mk(ctx); const m = e.music; m.load(THEMES[job.id], 0);
    m.setState('explore', 0, 0.01); m.start(0.1); m.scheduleUntil(8); m.setState('near', 8); m.scheduleUntil(14);
    e.sfx('cardOpen', { at: 13.9 }); m.setState('reading', 14); m.scheduleUntil(22); m.duck(true, 16.5); m.duck(false, 19.5);
    e.sfx('cardClose', { at: 21.9 }); m.setState('explore', 22); m.scheduleUntil(27); m.setState('bloom', 27, 0.3); e.stinger(STINGERS.levelClear, 27.1); m.scheduleUntil(seconds);
    fadeTail(e, seconds);
  } else if (job.kind === 'sfx') {
    const single = offline(2.6), se = mk(single, { reverb: true }); se.setKey(THEMES.title.key);
    se.sfx(job.name, { at: 0.02, ...(job.opts || {}) });
    const sb = await single.startRendering(); extra.single = analyze(sb); extra.voices = se.peakVoices(); extra.sources = se.stats.sources;
    ctx = offline(9); e = mk(ctx); e.setKey(THEMES.title.key);
    seconds = demo(e, job.name, 0.05) + 0.7;
  } else if (job.kind === 'stinger') {
    seconds = STINGERS[job.id].len + 1.2; ctx = offline(seconds); e = mk(ctx); e.setKey(THEMES[job.key || 'title'].key); e.stinger(STINGERS[job.id], 0.05);
  } else if (job.kind === 'scene') {
    const sc = SCENES[job.id]; seconds = sc.seconds; ctx = offline(seconds); e = mk(ctx); sc.run(e); if (job.id !== 'ab') fadeTail(e, seconds);
  } else if (job.kind === 'old') {
    seconds = job.seconds || 20; ctx = offline(seconds); scheduleOldMusic(ctx, job.id, seconds);
  } else if (job.kind === 'url') {            // measure an existing recording (web/trailer/gp/*/audio-*.webm)
    const ab = await (await fetch(job.url)).arrayBuffer(); const buf = await new OfflineAudioContext(2, SR, SR).decodeAudioData(ab);
    return { stats: analyze(buf), shortTerm: shortTerm(buf), wav: null };
  } else throw new Error(`unknown job kind ${job.kind}`);
  const t0 = performance.now();
  let buf = await ctx.startRendering();
  const ms = performance.now() - t0;
  if (seconds && buf.length > SR * seconds) {  // trim demo renders to their real length
    const n = Math.ceil(SR * seconds), cut = new AudioBuffer({ numberOfChannels: 2, length: n, sampleRate: SR });
    for (let c = 0; c < 2; c++) cut.copyToChannel(buf.getChannelData(c).subarray(0, n), c);
    buf = cut;
  }
  const stats = analyze(buf);
  if (e) { extra.peakVoices = e.peakVoices(); extra.sourcesPerSecond = Math.round(e.stats.sources / buf.duration); }
  extra.renderSpeed = Math.round(buf.duration * 1000 / ms);       // x realtime on this machine
  if (job.kind === 'tour' || job.kind === 'scene' || job.kind === 'theme') extra.shortTerm = shortTerm(buf);
  window.__wav = toBase64(toWav(buf)); window.__buf = buf;
  return { stats, ...extra, wavChars: window.__wav.length };
}

// ---- live page ---------------------------------------------------------------------------------------------------------
let live = null, timer = 0, themeId = null;
function eng() {
  if (live) { if (live.ctx.state !== 'running') live.ctx.resume(); return live; }
  const ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' });
  live = createEngine(ctx, { bank: SFX, seed: (Date.now() & 0xffff) || 7 });
  live.setKey(THEMES.title.key);
  timer = setInterval(() => live.music.tick(), 25);
  return live;
}
const $ = (s) => document.querySelector(s);
function caption(text) { const c = $('#cap'); if (!c) return; c.textContent = text ? `[${text}]` : ''; c.classList.toggle('on', !!text); clearTimeout(caption.t); caption.t = setTimeout(() => c.classList.remove('on'), 1400); }
function playTheme(id) {
  const e = eng();
  document.querySelectorAll('[data-theme]').forEach((b) => b.classList.toggle('on', b.dataset.theme === id));
  if (!id) { e.music.stop(); themeId = null; $('#now').textContent = 'Music off. Sounds use the key of C.'; return; }
  themeId = id; const th = THEMES[id];
  e.music.load(th); e.music.setState(curState(), e.ctx.currentTime, 0.05); e.music.start();
  $('#now').textContent = `${th.name} — ${th.place} · ${th.bpm} BPM · ${th.mood}`;
}
function curState() { const b = document.querySelector('[data-state].on'); return b ? b.dataset.state : 'explore'; }
function playSfx(name, opts) {
  const e = eng(), def = SFX[name];
  if (opts) e.sfx(name, opts); else demoLive(e, name);
  caption(def.cap);
}
function demoLive(e, name) { const d = SFX[name].demo; if (!d) e.sfx(name); else demo(e, name, e.ctx.currentTime + 0.02); }

function build() {
  const themes = $('#themes');
  THEME_ORDER.forEach((id, i) => {
    const th = THEMES[id], b = document.createElement('button'); b.className = 'btn theme'; b.dataset.theme = id;
    b.innerHTML = `<kbd>${(i + 1) % 10}</kbd><b>${th.name}</b><small>${th.place}</small>`; b.onclick = () => playTheme(themeId === id ? null : id); themes.appendChild(b);
  });
  const states = $('#states');
  for (const s of Object.keys(STATES)) {
    const b = document.createElement('button'); b.className = 'chip' + (s === 'explore' ? ' on' : ''); b.dataset.state = s; b.textContent = s;
    b.onclick = () => { states.querySelectorAll('.chip').forEach((x) => x.classList.remove('on')); b.classList.add('on'); eng().music.setState(s); };
    states.appendChild(b);
  }
  const st = $('#stingers');
  for (const s of Object.values(STINGERS)) {
    const b = document.createElement('button'); b.className = 'btn'; b.innerHTML = `<b>${s.name}</b><small>${s.when}</small>`;
    b.onclick = () => { const e = eng(); e.stinger(s, e.music.running ? e.music.nextGrid(2) : undefined); }; st.appendChild(b);
  }
  const groups = [
    ['Top 15 — heard most', TOP15],
    ['Keys, rewards, travel', ['release', 'hold', 'latchOn', 'latchOff', 'count', 'spark', 'star', 'unlock', 'bridgePlank', 'ringNear', 'portalEnter', 'ride', 'whooshUp', 'whooshDown', 'bump']],
    ['The cast and typing', ['talk', 'staticZap', 'staticGiggle', 'type']],
    ['World props', ['jackInBox', 'seesaw', 'duck', 'bell', 'buoyBell', 'horn', 'wheelSpin', 'splash']],
    ['Drums for rhythm games', ['drumKick', 'drumSnare', 'drumHat', 'drumClap', 'drumBlock']],
    ['The old sounds (for comparison)', ['oldTick', 'oldBlip', 'oldGood', 'oldMiss', 'oldWin', 'oldKick']],
  ];
  const grid = $('#sfx');
  for (const [title, names] of groups) {
    const h = document.createElement('h3'); h.textContent = title; grid.appendChild(h);
    const row = document.createElement('div'); row.className = 'row'; grid.appendChild(row);
    for (const n of names) {
      const b = document.createElement('button'); b.className = 'btn sfx' + (n.startsWith('old') ? ' old' : ''); b.innerHTML = `<b>${n}</b><small>${SFX[n].feel}</small>`;
      b.onclick = () => playSfx(n); row.appendChild(b);
    }
  }
  const cast = $('#cast');
  for (const who of CAST) { const b = document.createElement('button'); b.className = 'chip'; b.textContent = who; b.onclick = () => { const e = eng(); let t = e.ctx.currentTime + 0.02; for (let i = 0; i < 9; i++) { if (i === 5) t += 0.1; e.sfx('talk', { who, at: t }); t += who === 'wren' ? 0.12 : who === 'static' ? 0.06 : 0.085; } }; cast.appendChild(b); }

  const bind = (id, fn) => { const el = $(id); el.oninput = () => fn(+el.value / 10); };
  bind('#vMaster', (v) => eng().buses.out.gain.setTargetAtTime(v, live.ctx.currentTime, 0.03));
  bind('#vMusic', (v) => eng().buses.musicVol.gain.setTargetAtTime(MIX.music * v / 0.6, live.ctx.currentTime, 0.03));
  bind('#vSfx', (v) => eng().buses.sfxVol.gain.setTargetAtTime(MIX.sfx * v / 0.8, live.ctx.currentTime, 0.03));
  $('#duck').onchange = (ev) => eng().music.duck(ev.target.checked);
  $('#quiet').onchange = (ev) => { eng().setQuiet(ev.target.checked); if (ev.target.checked) live.music.setState('quiet'); else live.music.setState(curState()); };

  const held = new Set();
  addEventListener('keydown', (ev) => {
    if (ev.target.tagName === 'INPUT' && ev.target.type !== 'range' && ev.target.type !== 'checkbox') return;
    if (/^Digit\d$/.test(ev.code)) { const i = (+ev.code.slice(5) + 9) % 10; playTheme(themeId === THEME_ORDER[i] ? null : THEME_ORDER[i]); return; }
    const k = KEYMAP[ev.code]; if (!k || held.has(ev.code)) return;
    held.add(ev.code); ev.preventDefault();
    eng().sfx('press', { key: k }); caption(`plink: ${k}`);
    const pad = document.querySelector(`[data-pad="${k}"]`); if (pad) { pad.classList.remove('hit'); void pad.offsetWidth; pad.classList.add('hit'); }
  });
  addEventListener('keyup', (ev) => { if (held.delete(ev.code) && KEYMAP[ev.code]) eng().sfx('release'); });
  document.querySelectorAll('[data-pad]').forEach((p) => { p.onclick = () => { eng().sfx('press', { key: p.dataset.pad }); p.classList.remove('hit'); void p.offsetWidth; p.classList.add('hit'); }; });
}

// Draw the last render as a picture (log-frequency spectrogram, 60 Hz – 12 kHz) for tools/render-audio.mjs --spectro.
function spectro(w = 1200, h = 360) {
  const buf = window.__buf; if (!buf) return false;
  let cv = document.querySelector('#spectro'); if (!cv) { cv = document.createElement('canvas'); cv.id = 'spectro'; cv.style.cssText = 'position:fixed;left:0;top:0;z-index:99;background:#14121c'; document.body.appendChild(cv); }
  cv.width = w; cv.height = h; const g = cv.getContext('2d'), img = g.createImageData(w, h), a = buf.getChannelData(0), b = buf.getChannelData(1), N = 2048, fs = buf.sampleRate;
  const lo = Math.log(60), hi = Math.log(12000);
  for (let x = 0; x < w; x++) {
    const c = Math.floor(x / w * (a.length - N)), re = new Float64Array(N), im = new Float64Array(N);
    for (let i = 0; i < N; i++) re[i] = (a[c + i] + b[c + i]) * 0.5 * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / N));
    fftLite(re, im);
    for (let y = 0; y < h; y++) {
      const hz = Math.exp(hi - (y / h) * (hi - lo)), k = Math.min(N / 2 - 1, Math.max(1, Math.round(hz * N / fs)));
      const db = 10 * Math.log10(re[k] * re[k] + im[k] * im[k] + 1e-12) - 20 * Math.log10(N / 4), v = Math.max(0, Math.min(1, (db + 80) / 62)), o = (y * w + x) * 4;
      img.data[o] = 255 * Math.min(1, v * 1.6); img.data[o + 1] = 255 * Math.max(0, v * 1.5 - 0.35); img.data[o + 2] = 60 + 120 * (1 - v) * v * 2; img.data[o + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0); g.fillStyle = '#fff'; g.font = '12px sans-serif';
  for (const hz of [100, 250, 1000, 4000, 8000]) { const y = (hi - Math.log(hz)) / (hi - lo) * h; g.fillRect(0, y, 8, 1); g.fillText(hz >= 1000 ? `${hz / 1000}k` : `${hz}`, 10, y + 4); }
  return true;
}
function fftLite(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) { let bit = n >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; } }
  for (let len = 2; len <= n; len <<= 1) { const ang = -2 * Math.PI / len, wr = Math.cos(ang), wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) { let cr = 1, ci = 0; for (let k = 0; k < len / 2; k++) { const p = i + k, q = p + len / 2, vr = re[q] * cr - im[q] * ci, vi = re[q] * ci + im[q] * cr; re[q] = re[p] - vr; im[q] = im[p] - vi; re[p] += vr; im[p] += vi; const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t; } } }
}
window.lab = { render, spectro, THEMES, STINGERS, SFX, TOP15, THEME_ORDER, SCENES: Object.keys(SCENES), eng };
if (document.querySelector('#themes')) build();
window.labReady = true;
