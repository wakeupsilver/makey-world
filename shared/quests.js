// MAKEY MAKEY WORLD — shared/quests.js
// The quest index + loader. Quest content lives in web/data/quests/<id>.json (one file per quest,
// Architecture §3); web/data/index.json (written by tools/build-index.mjs) lists what exists.
//
// Every URL here is built from THIS module's own address (import.meta.url), never from "/". That is
// what lets the same files work from /quest/, /play/, /board/, from the site root, and when the whole
// site is hosted under a sub-path (https://someone.github.io/makey-world/…).
//
//   import { loadQuest, loadIndex, pathways, nextQuest, questUrl } from '../shared/quests.js';
//   const quest = await loadQuest('math-03');
//
// Results are cached for the life of the page. A failed load is NOT cached, so a retry can succeed.

import { PATHWAY_ORDER, PATHWAY_SIZES, questIds, prereqsOf, parseQuestId, isFixtureId } from './save.js';

// JOYWAVE palette (brief: "Look and sound"). Districts get two accents; color is never the only cue,
// so every pathway also has its own keycap glyph and place name.
const C = { red: '#e8112d', amber: '#ffbf00', aqua: '#3fd0c9', pink: '#ff6caf', lime: '#a6ee70', magenta: '#c442dc',
  // the Makey Makey clip colors (brand.css --path-*): math orange, ELA banana, science green
  orange: '#ff6a13', banana: '#ffd21a', green: '#00b85c' };

/** Pathway metadata, keyed by id, in play order. `accent` is the main color, `accent2` its partner. */
export const pathways = Object.freeze({
  start: Object.freeze({
    id: 'start', name: 'Truck Stop Training', subject: 'How to Makey Makey', place: 'The Lot',
    guide: 'memo', guideName: 'Memo', accent: C.amber, accent2: C.amber, glyph: '★', total: PATHWAY_SIZES.start,
  }),
  math: Object.freeze({
    id: 'math', name: 'Math', subject: 'Math', place: 'Angle Park',
    guide: 'tally', guideName: 'Tally', accent: C.orange, accent2: C.red, glyph: '÷', total: PATHWAY_SIZES.math,
  }),
  ela: Object.freeze({
    id: 'ela', name: 'English', subject: 'English', place: 'Story Harbor',
    guide: 'quill', guideName: 'Quill', accent: C.banana, accent2: C.pink, glyph: '¶', total: PATHWAY_SIZES.ela,
  }),
  sci: Object.freeze({
    id: 'sci', name: 'Science', subject: 'Science', place: 'Spark Works',
    guide: 'ohm', guideName: 'Ohm', accent: C.green, accent2: C.magenta, glyph: 'Ω', total: PATHWAY_SIZES.sci,
  }),
  finale: Object.freeze({
    id: 'finale', name: 'Everything Is a Key', subject: 'Finale', place: 'The Ground Floor',
    guide: 'everyone', guideName: 'Everyone', accent: C.amber, accent2: C.magenta, glyph: '∞', total: PATHWAY_SIZES.finale,
  }),
});

/** ['start', 'math', 'ela', 'sci', 'finale'] */
export const pathwayOrder = PATHWAY_ORDER;
/** The same metadata as an array, in play order. */
export const pathwayList = Object.freeze(PATHWAY_ORDER.map((id) => pathways[id]));

// ---------------------------------------------------------------------------------------------------
// URLs

/** Absolute URL of a file inside web/, e.g. siteUrl('board/index.html'). No leading slash. */
export function siteUrl(path = '') {
  return new URL('../' + String(path).replace(/^\/+/, ''), import.meta.url).href;
}
/** The Quest Runner page for a quest. */
export function questUrl(id) {
  return siteUrl('quest/index.html') + '?id=' + encodeURIComponent(id);
}
/** The standalone mini-game page. extra: { mode: 'remix', level: 2 }. */
export function playUrl(game, quest, extra = {}) {
  const params = new URLSearchParams({ game, ...(quest ? { quest } : {}), ...extra });
  return siteUrl('play/index.html') + '?' + params;
}

// Only ids that can be file names: no dots, no slashes, so an id from a query string can never walk
// out of data/quests/.
const validId = (id) => typeof id === 'string' && /^[a-z0-9_][a-z0-9_-]{0,39}$/.test(id);

async function readJson(url) {
  // Node (tools and tests) cannot fetch file: URLs, so read from disk there. Browsers always fetch.
  if (url.protocol === 'file:' && typeof process !== 'undefined' && process.versions && process.versions.node) {
    const { readFile } = await import('node:fs/promises');
    return JSON.parse(await readFile(url, 'utf8'));
  }
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
  return res.json();
}

// ---------------------------------------------------------------------------------------------------
// Index

let indexPromise = null;
let indexValue = null;        // the resolved index, for the synchronous helpers below

function cleanIndex(raw) {
  const out = { pathways: {}, quests: {}, fixtures: [] };
  const src = raw && typeof raw === 'object' ? raw : {};
  for (const p of PATHWAY_ORDER) {
    const list = src.pathways && Array.isArray(src.pathways[p]) ? src.pathways[p] : [];
    out.pathways[p] = list.filter(validId);
  }
  if (Array.isArray(src.fixtures)) out.fixtures = src.fixtures.filter(validId);
  if (src.quests && typeof src.quests === 'object') {
    for (const id of Object.keys(src.quests)) {
      if (validId(id) && src.quests[id] && typeof src.quests[id] === 'object') out.quests[id] = { id, ...src.quests[id] };
    }
  }
  return out;
}

/**
 * → { pathways: { start: [ids…], math: […], ela: […], sci: […], finale: […] },
 *     quests: { id: { id, title, tagline, minutes, pathway, order, game, keycap, standards: [codes] } },
 *     fixtures: [ids…] }
 * Only quests whose files exist are listed, so early in production a pathway may be short or empty.
 * `fixtures` is normally empty: test quests (_demo-01) appear there, and in `quests` with
 * `fixture: true`, only when the index was built with `--all`. They are never part of a pathway.
 */
export function loadIndex() {
  if (!indexPromise) {
    indexPromise = readJson(new URL('../data/index.json', import.meta.url)).then(
      (raw) => (indexValue = cleanIndex(raw)),
      (err) => {
        indexPromise = null;                       // let the next call try again
        throw new Error(`quests: could not load the quest index (${err.message})`);
      },
    );
  }
  return indexPromise;
}

// ---------------------------------------------------------------------------------------------------
// Quests

const questPromises = new Map();

/** The whole quest object (Architecture §3). Works for fixtures too (loadQuest('_demo-01')). */
export function loadQuest(id) {
  if (!validId(id)) return Promise.reject(new Error(`quests: "${id}" is not a quest id`));
  if (!questPromises.has(id)) {
    const promise = readJson(new URL(`../data/quests/${id}.json`, import.meta.url)).then(
      (quest) => {
        if (!quest || typeof quest !== 'object' || quest.id !== id) throw new Error('the file does not hold this quest');
        return quest;
      },
    ).catch((err) => {
      questPromises.delete(id);                    // do not cache a failure
      throw new Error(`quests: could not load quest "${id}" (${err.message})`);
    });
    questPromises.set(id, promise);
  }
  return questPromises.get(id);
}

/**
 * Every quest in the index, in play order (start, math, ela, sci, finale). A quest whose file fails to
 * load is skipped with a console warning, so one broken file cannot blank the Quest Board; pass
 * { strict: true } to reject instead.
 */
export async function loadAll({ strict = false } = {}) {
  const index = await loadIndex();
  const ids = PATHWAY_ORDER.flatMap((p) => index.pathways[p]);
  const results = await Promise.allSettled(ids.map(loadQuest));
  const quests = [];
  for (const r of results) {
    if (r.status === 'fulfilled') quests.push(r.value);
    else if (strict) throw r.reason;
    else if (typeof console !== 'undefined') console.warn(r.reason.message);
  }
  return quests;
}

// ---------------------------------------------------------------------------------------------------
// Order and gates (synchronous: the world calls these every time it redraws the Great Loop)

/** 'math-03' → 'math'. Fixtures and unknown ids → null (use the index entry's `pathway` for those). */
export function pathwayOf(id) {
  const q = parseQuestId(id);
  return q ? q.pathway : null;
}

/**
 * The ordered quest ids of a pathway: what the index lists once it has loaded (the quests that really
 * exist), and before that the full planned list from Architecture §2, so the Great Loop can be drawn
 * straight away.
 */
export function pathwayIds(pathway) {
  if (indexValue) return [...(indexValue.pathways[pathway] || [])];
  return questIds(pathway);
}

/** The quests that must be done before `id` opens (Architecture §2). [] for start-01 and fixtures. */
export function prereqs(id) {
  return prereqsOf(id);
}

/**
 * The next quest to do in a pathway: the first one, in order, that is not done. null when the pathway
 * is finished. It may still be locked (math-01 before the training is done) — ask save.isUnlocked(id).
 */
export function nextQuest(save, pathway) {
  for (const id of pathwayIds(pathway)) if (!save.isDone(id)) return id;
  return null;
}

export { isFixtureId };

/** For tests: forget everything that was loaded. */
export function clearCache() {
  indexPromise = null;
  indexValue = null;
  questPromises.clear();
}
