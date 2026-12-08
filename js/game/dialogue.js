// DOM speech bubbles anchored to 3D heads, with a name chip. Advance with Space, Click or →.
// Lines are { who, text }. A speaker is any Object3D whose userData has { head, say(seconds) } (characters.js),
// or nothing at all (the bubble docks at the bottom of the screen, e.g. for the player's own thoughts).
// Every line is captioned by being on screen; read-aloud (on-device speech) is optional.
import * as THREE from 'three';

export const NAMES = { memo: 'Memo', tally: 'Tally', quill: 'Quill', ohm: 'Ohm', static: 'Static', you: 'You', busker: 'Rita', sign: 'Sign', wren: 'Keeper Wren' };
/** Each friend's blip voice (shared/audio-bank.js `talk`, docs §3.4). You never speak: your pad press is your voice. */
const VOICE = { memo: 'memo', tally: 'tally', quill: 'quill', ohm: 'ohm', static: 'static', wren: 'wren', busker: 'quill' };
export const COLORS = { memo: '#e8112d', tally: '#0080a9', quill: '#5b0ecc', ohm: '#bf590e', static: '#9a47ff', busker: '#d63a83', you: '#1f1a2e', wren: '#26407a' };

export class Dialogue {
  constructor(root, { sfx, readAloud = () => false, reading = () => {} } = {}) {
    this.root = root; this.sfx = sfx; this.readAloud = readAloud; this.reading = reading; this.blipT = 0; this.blipToken = 0;
    this.el = document.createElement('div');
    this.el.className = 'bubble'; this.el.hidden = true;
    this.el.innerHTML = '<div class="who"></div><div class="text"></div><div class="next">▶ <span class="cap">SPACE</span></div>';
    root.appendChild(this.el);
    this.el.addEventListener('click', () => this.next());
    this.queue = []; this.cast = {}; this.speaker = null; this.resolve = null; this.v = new THREE.Vector3();
  }

  get active() { return !!this.resolve; }

  /** play([{who, text}], { cast: { memo: obj } }) → Promise that resolves when the last line is dismissed. */
  play(lines, { cast = {} } = {}) {
    if (this.resolve) this.finish();
    this.queue = lines.filter((l) => l && l.text).slice();
    this.cast = cast;
    if (this.queue.length) this.reading(true);   // bubbles are sentences to read: the music goes soft (reading mode)
    return new Promise((res) => { this.resolve = res; this.show(); });
  }

  show() {
    const line = this.queue.shift();
    if (!line) { this.finish(); return; }
    const who = line.who || '';
    this.el.querySelector('.who').textContent = NAMES[who] || who;
    this.el.querySelector('.who').style.background = COLORS[who] || '#5f5f6b';
    this.el.querySelector('.text').textContent = line.text;
    this.el.hidden = false;
    this.el.classList.remove('pop'); void this.el.offsetWidth; this.el.classList.add('pop');
    this.speaker = this.cast[who] || null;
    if (this.speaker && this.speaker.userData.say) this.speaker.userData.say(Math.min(3.5, 0.6 + line.text.length * 0.05));
    if (this.sfx) this.sfx.play('pop', { size: 1.15 });
    if (this.readAloud() && this.sfx) this.sfx.say(line.text); else this.blips(who, line.text);   // blips stop where real speech starts
    this.shownAt = performance.now();
  }

  next() {
    if (!this.resolve) return false;
    if (performance.now() - this.shownAt < 180) return true;   // swallow a double-tap from a held pad
    if (this.sfx) this.sfx.tick();
    this.show();
    return true;
  }

  /** Character blips: one per syllable-ish chunk, 60–120 ms apart, a rest at commas, at most ~1.6 s (docs §3.4). */
  blips(who, text) {
    clearTimeout(this.blipT); const token = ++this.blipToken;
    const voice = VOICE[who]; if (!voice || !this.sfx) return;
    const words = String(text).split(/\s+/).filter(Boolean);
    const beats = [];
    for (const w of words) {
      const syl = Math.max(1, Math.min(3, (w.toLowerCase().match(/[aeiouy]+/g) || []).length));
      for (let i = 0; i < syl; i++) beats.push(i === syl - 1 && /[,;:]$/.test(w) ? 170 : 75 + Math.random() * 40);
      if (/[.!?…]$/.test(w)) beats[beats.length - 1] += 160;
    }
    let n = 0, spent = 0;
    const step = () => {
      if (token !== this.blipToken || this.el.hidden || n >= beats.length || spent > 1600) return;
      this.sfx.play('talk', { who: voice });
      const gap = beats[n++]; spent += gap;
      this.blipT = setTimeout(step, gap);
    };
    this.blipT = setTimeout(step, 90);   // after the bubble's pop
  }

  finish() {
    const was = !!this.resolve;
    clearTimeout(this.blipT); this.blipToken++;
    this.el.hidden = true; this.queue = []; this.speaker = null;
    if (was) this.reading(false);
    if (this.sfx) this.sfx.stopSpeech();
    const r = this.resolve; this.resolve = null; if (r) r();
  }

  update(camera) {
    if (this.el.hidden) return;
    const s = this.speaker, head = s && (s.userData.head || s);
    if (!head) { this.el.classList.add('docked'); this.el.style.transform = ''; return; }
    head.getWorldPosition(this.v); this.v.y += 0.45;
    this.v.project(camera);
    if (this.v.z > 1 || Math.abs(this.v.x) > 1.2 || Math.abs(this.v.y) > 1.2) { this.el.classList.add('docked'); this.el.style.transform = ''; return; }
    this.el.classList.remove('docked');
    const W = innerWidth, H = innerHeight, bw = this.el.offsetWidth, bh = this.el.offsetHeight;
    const top = document.body.dataset.mode === 'lesson' ? 140 : 90;
    const hx = (this.v.x * 0.5 + 0.5) * W, hy = (-this.v.y * 0.5 + 0.5) * H;
    let x = Math.max(12, Math.min(W - bw - 12, hx - bw / 2));
    let y = Math.max(top, Math.min(H - bh - 110, hy - bh - 10));
    // no room above the head (close shots): stand beside the speaker instead of on their face (QA3 P1-3)
    if (hy - bh - 10 < top) {
      head.getWorldPosition(this.v); this.v.project(camera);
      const fx = (this.v.x * 0.5 + 0.5) * W, fy = (-this.v.y * 0.5 + 0.5) * H, gap = Math.max(70, W * 0.07);
      x = fx + gap + bw <= W - 12 || fx < W / 2 ? Math.min(W - bw - 12, fx + gap) : Math.max(12, fx - gap - bw);
      y = Math.max(top, Math.min(H - bh - 110, fy - bh * 0.6));
    }
    this.el.style.transform = `translate(${x | 0}px, ${y | 0}px)`;
  }
}
