// Easier controls for the 3D world: the same settings the games use (web/play/README.md "Easier controls"),
// stored per device in localStorage 'makeyworld.a11y.v1' so a choice made in a game also holds in the world and
// back. The world honors: latch (a key an activity HOLDS toggles: tap = down, tap again = up; walking: a tap
// on an arrow keeps walking that way until you tap it again), easyInput (walking: a short tap still walks a
// full stride), slower (toasts, captions and test windows ×1.5; never a required hold) and less motion (the
// profile's motion setting). Test / teacher-link overrides, not saved: ?latch=1 ?easy=1 ?slower=1 ?motion=reduced.
export const A11Y_STORE_KEY = 'makeyworld.a11y.v1';
const DEFAULTS = { latch: false, easyInput: false, oneSwitch: false, slower: false, motion: 'full' };
const url = new URLSearchParams(location.search);

function read() {
  let s = {};
  try { s = JSON.parse(localStorage.getItem(A11Y_STORE_KEY) || '{}') || {}; } catch { s = {}; }
  return { ...DEFAULTS, ...s };
}
let cur = read();
const over = {};
if (url.get('latch') === '1') over.latch = true;
if (url.get('slower') === '1') over.slower = true;
if (url.get('easy') === '1') over.easyInput = true;

export const a11y = {
  get(k) { return k in over ? over[k] : cur[k]; },
  set(k, v) { cur = { ...read(), [k]: v }; try { localStorage.setItem(A11Y_STORE_KEY, JSON.stringify(cur)); } catch { /* private mode */ } delete over[k]; },
  get timeScale() { return this.get('slower') ? 1.5 : 1; },
};
addEventListener('storage', (e) => { if (e.key === A11Y_STORE_KEY) cur = read(); });
