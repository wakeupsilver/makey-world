// MAKEY MAKEY WORLD — save.js
// Profiles + progress in localStorage (Architecture §6). Pure ES module, zero dependencies,
// importable in the browser and in Node 20 (tests inject a storage object).
//
// This is the persistence layer for kids' work on shared classroom devices. The rules it lives by:
//
//  1. Never lose work. Every change is a read-modify-write against the newest copy in storage, so the
//     world page and the Quest Runner iframe (two documents, one localStorage) can never overwrite each
//     other with a stale copy. A journal entry is never replaced by an empty one on completion.
//  2. Never throw at the caller. Corrupt, missing, blocked or full storage degrades to an in-memory save
//     and `save.persistent === false`, so the UI can say "copy your code before you close this tab".
//  3. Never trust what is in storage or in an import code. Everything read is normalized field by field.
//  4. No real names. Crew names come only from the word lists below; a name that is not from the lists
//     (hand-edited storage, a crafted import code) is replaced by a generated one.
//  5. Never write into a profile nobody chose. If no profile is current, the first write makes a new one.
//
//   import save from '../shared/save.js';          // bound to window.localStorage when there is one
//   import { createSave } from '../shared/save.js'; // createSave(storageLike) for tests

export const KEY = 'makeyworld.v1';
export const VERSION = 1;
export const BEATS = ['scene', 'build', 'play', 'remix', 'reflect'];
export const PATHWAY_SIZES = { start: 6, math: 10, ela: 10, sci: 10, finale: 1 };
export const PATHWAY_ORDER = ['start', 'math', 'ela', 'sci', 'finale'];
export const SUBJECTS = ['math', 'ela', 'sci'];
export const CODE_PREFIX = 'MMW1.';
export const JOURNAL_MAX = 4000;        // characters; use as the journal box maxlength
export const STORE_MAX = 32 * 1024;     // serialized characters per quest `store` (protects the quota)

const BACKUP_KEY = KEY + '.bak';        // the last known-good copy, refreshed about once a minute
const CORRUPT_KEY = KEY + '.corrupt';   // an unreadable save is parked here, never silently deleted
const PROBE_KEY = KEY + '.probe';
const BACKUP_EVERY_MS = 60 * 1000;
const IMPORT_MAX_CHARS = 2 * 1024 * 1024;

// ---------------------------------------------------------------------------------------------------
// Crew names: Adjective + Noun + number ("Neon Taco 42"). Every pairing must be fine to say out loud in
// a classroom, so both lists stay cheerful and neutral. Do not REMOVE words once shipped (an existing
// profile whose name is no longer in the lists would be renamed); adding is always safe.

export const ADJECTIVES = [
  'Neon', 'Cosmic', 'Turbo', 'Zippy', 'Fuzzy', 'Sparkly', 'Electric', 'Mighty', 'Jolly', 'Sunny',
  'Clever', 'Bouncy', 'Glowing', 'Super', 'Wiggly', 'Brave', 'Speedy', 'Golden', 'Crunchy', 'Breezy',
  'Snappy', 'Funky', 'Cheery', 'Stellar', 'Pixel', 'Disco', 'Mega', 'Zesty', 'Twinkly', 'Thunder',
  'Copper', 'Solar', 'Lunar', 'Jazzy', 'Wavy', 'Peppy', 'Nimble', 'Curious', 'Dazzling', 'Groovy',
  'Radiant', 'Swift', 'Humming', 'Blinking', 'Zigzag', 'Magnetic', 'Rainbow', 'Midnight',
];
export const NOUNS = [
  'Taco', 'Circuit', 'Banana', 'Robot', 'Comet', 'Spark', 'Pickle', 'Noodle', 'Rocket', 'Penguin',
  'Otter', 'Llama', 'Narwhal', 'Gecko', 'Mango', 'Waffle', 'Pretzel', 'Kazoo', 'Skater', 'Lantern',
  'Cactus', 'Dolphin', 'Falcon', 'Panda', 'Koala', 'Hedgehog', 'Firefly', 'Marble', 'Pebble', 'Button',
  'Kite', 'Drum', 'Banjo', 'Tuba', 'Pancake', 'Churro', 'Burrito', 'Tortilla', 'Lightbulb', 'Magnet',
  'Wire', 'Keycap', 'Joystick', 'Doodle', 'Gizmo', 'Widget', 'Sprocket', 'Gadget', 'Lemon', 'Avocado',
  'Jellyfish', 'Octopus', 'Turtle', 'Beetle', 'Dragon', 'Wizard',
];
// Two-digit numbers, minus a couple that carry meanings we do not want on a classroom screen.
const SKIP_NUMBERS = new Set([69, 88]);
// Emoji from 2015 or earlier so they draw on old Chromebooks.
export const AVATARS = [
  '🌮', '🤖', '🚀', '⚡', '🎸', '🌵', '🍌', '🐙', '🐢', '🦄', '🐝', '🌈',
  '🎧', '🔦', '🎈', '🍍', '🌟', '🐧', '🐬', '🎹', '🍉', '🔋', '💡', '🎨',
];

const pick = (list, random) => list[Math.min(list.length - 1, Math.floor(random() * list.length))];

/** A fresh crew name. `taken` (a Set or array of names) is avoided when possible. */
export function crewName(random = Math.random, taken = []) {
  const used = taken instanceof Set ? taken : new Set(taken);
  let name = '';
  for (let tries = 0; tries < 60; tries++) {
    let n = 10 + Math.min(89, Math.floor(random() * 90));
    while (SKIP_NUMBERS.has(n)) n = n === 99 ? 10 : n + 1;
    name = `${pick(ADJECTIVES, random)} ${pick(NOUNS, random)} ${n}`;
    if (!used.has(name)) break;
  }
  return name;
}

/** True only for names this module could have generated. */
export function isCrewName(name) {
  if (typeof name !== 'string') return false;
  const parts = name.split(' ');
  if (parts.length !== 3 || !/^[1-9][0-9]$/.test(parts[2])) return false;
  return ADJECTIVES.includes(parts[0]) && NOUNS.includes(parts[1]) && !SKIP_NUMBERS.has(Number(parts[2]));
}

// ---------------------------------------------------------------------------------------------------
// Quest ids and unlock rules (Architecture §2). Pure functions; quests.js re-uses them.

export const questId = (pathway, order) => `${pathway}-${String(order).padStart(2, '0')}`;

/** 'math-03' → { pathway: 'math', order: 3 }, or null when the id is not one of the 37 real quests. */
export function parseQuestId(id) {
  const m = typeof id === 'string' ? /^(start|math|ela|sci|finale)-(\d\d)$/.exec(id) : null;
  if (!m) return null;
  const order = Number(m[2]);
  return order >= 1 && order <= PATHWAY_SIZES[m[1]] ? { pathway: m[1], order } : null;
}

export function questIds(pathway) {
  const n = PATHWAY_SIZES[pathway] || 0;
  return Array.from({ length: n }, (_, i) => questId(pathway, i + 1));
}

/** Ids starting with "_" are test fixtures (e.g. _demo-01): always open, never counted as progress. */
export const isFixtureId = (id) => typeof id === 'string' && id[0] === '_';

/** The quests that must be done before `id` opens. [] for start-01, fixtures and unknown ids. */
export function prereqsOf(id) {
  const q = parseQuestId(id);
  if (!q) return [];
  if (q.pathway === 'finale') return SUBJECTS.flatMap(questIds);          // all 30
  if (q.order > 1) return [questId(q.pathway, q.order - 1)];             // quest N needs N−1
  return q.pathway === 'start' ? [] : questIds('start');                  // subject 01 needs all of start
}

// ---------------------------------------------------------------------------------------------------
// Small helpers

const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const isObj = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
const clone = (x) => JSON.parse(JSON.stringify(x));
const num = (x, fallback = 0) => (typeof x === 'number' && Number.isFinite(x) ? x : fallback);
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
// Keys that would reach Object.prototype if used as a property name on a plain object.
const BAD_KEYS = new Set(['__proto__', 'prototype', 'constructor']);
const validQuestId = (id) => typeof id === 'string' && /^[a-z0-9_][a-z0-9_-]{0,39}$/.test(id) && !BAD_KEYS.has(id);
const validProfileId = (id) => typeof id === 'string' && /^[a-z0-9_-]{1,24}$/i.test(id) && !BAD_KEYS.has(id);
const validStoreKey = (k) => typeof k === 'string' && k.length > 0 && k.length <= 64 && !BAD_KEYS.has(k);

function clipText(text, max) {
  if (text.length <= max) return text;
  let out = text.slice(0, max);
  const last = out.charCodeAt(out.length - 1);
  if (last >= 0xd800 && last <= 0xdbff) out = out.slice(0, -1);   // do not cut an emoji in half
  return out;
}

function hashString(str) {              // FNV-1a, only used to seed deterministic picks
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return h >>> 0;
}
function seeded(seed) {                 // mulberry32
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------------------------------------------------------------------------------------------------
// Shape: defaults + normalization. Whatever comes out of storage or an import code goes through here,
// so the rest of the module (and every caller) can rely on the exact §6 shape.

export const DEFAULT_SETTINGS = Object.freeze({ volume: 0.8, motion: 'full', quality: 'auto', readAloud: false });
const SETTING_CHOICES = { motion: ['full', 'reduced'], quality: ['auto', 'high', 'medium', 'low'] };

export function normalizeSettings(s) {
  const src = isObj(s) ? s : {};
  return {
    volume: clamp(num(src.volume, DEFAULT_SETTINGS.volume), 0, 1),
    motion: SETTING_CHOICES.motion.includes(src.motion) ? src.motion : DEFAULT_SETTINGS.motion,
    quality: SETTING_CHOICES.quality.includes(src.quality) ? src.quality : DEFAULT_SETTINGS.quality,
    readAloud: src.readAloud === true,
  };
}

function cleanStore(store) {
  const out = {};
  if (!isObj(store)) return out;
  for (const k of Object.keys(store)) {
    if (!validStoreKey(k)) continue;
    try {
      const json = JSON.stringify(store[k]);
      if (json !== undefined) out[k] = JSON.parse(json);
    } catch { /* not JSON-safe: drop this one key */ }
  }
  return out;
}

/** A complete quest record. `done` is 0 or the time (ms) the quest was first completed. */
export function normalizeQuest(q) {
  const src = isObj(q) ? q : {};
  const beats = {};
  for (const b of BEATS) beats[b] = isObj(src.beats) && src.beats[b] ? 1 : 0;
  const ticket = Array.isArray(src.ticket)
    ? src.ticket.slice(0, 12).map((n) => (Number.isInteger(n) && n >= 0 && n < 100 ? n : -1))   // −1 = no answer
    : [];
  return {
    beats,
    stars: clamp(Math.round(num(src.stars)), 0, 3),
    best: num(src.best),
    journal: typeof src.journal === 'string' ? clipText(src.journal, JOURNAL_MAX) : '',
    paper: src.paper === true,
    ticket,
    ticketScore: clamp(Math.round(num(src.ticketScore)), 0, 12),
    done: src.done === true ? 1 : Math.max(0, num(src.done)),
    ms: Math.max(0, Math.round(num(src.ms))),
    store: cleanStore(src.store),
  };
}

function cleanTags(list) {               // sparks / seen: unique short strings
  if (!Array.isArray(list)) return [];
  const seen = new Set();
  for (const t of list) if (typeof t === 'string' && t.length > 0 && t.length <= 64 && seen.size < 5000) seen.add(t);
  return [...seen];
}

export function normalizeProfile(p) {
  const src = isObj(p) ? p : {};
  const created = Math.max(0, num(src.created));
  // A bad name/avatar gets a replacement that is the same on every load (seeded by what was there),
  // so two documents reading the same broken data agree on what the profile is called.
  const random = seeded(hashString(`${String(src.name)}|${String(src.avatar)}|${created}`));
  const quests = {};
  if (isObj(src.quests)) {
    for (const id of Object.keys(src.quests)) if (validQuestId(id)) quests[id] = normalizeQuest(src.quests[id]);
  }
  return {
    name: isCrewName(src.name) ? src.name : crewName(random),
    avatar: AVATARS.includes(src.avatar) ? src.avatar : pick(AVATARS, random),
    created,
    quests,
    sparks: cleanTags(src.sparks),
    seen: cleanTags(src.seen),
    settings: normalizeSettings(src.settings),
  };
}

export function freshState() {
  return { v: VERSION, current: null, profiles: {}, teacher: { unlockAll: false } };
}

export function normalize(data) {
  const src = isObj(data) ? data : {};
  const profiles = {};
  if (isObj(src.profiles)) {
    for (const id of Object.keys(src.profiles)) {
      if (validProfileId(id) && isObj(src.profiles[id])) profiles[id] = normalizeProfile(src.profiles[id]);
    }
  }
  // An unknown `current` becomes null (the title screen asks again). It must NOT fall back to the
  // first profile: that would quietly put one kid's work into another kid's profile.
  const current = typeof src.current === 'string' && own(profiles, src.current) ? src.current : null;
  return { v: VERSION, current, profiles, teacher: { unlockAll: isObj(src.teacher) && src.teacher.unlockAll === true } };
}

// ---------------------------------------------------------------------------------------------------
// Schema migrations. MIGRATIONS[n] turns a v(n) object into v(n+1). To change the schema: bump VERSION,
// add one function here, add a test. Data without a `v` field counts as v0 (pre-release builds).

export const MIGRATIONS = {
  // v0 → v1: pre-release saves had the v1 layout but no version stamp, and marked finished quests with
  // `done: true`. normalize() turns that into a number, so stamping the version is all that is left.
  0: (data) => ({ ...data, v: 1 }),
};

/** Runs migrations up to `target`. Throws when a step is missing (the caller treats that as corrupt). */
export function migrate(data, migrations = MIGRATIONS, target = VERSION) {
  let out = data;
  let v = Number.isInteger(out.v) && out.v >= 0 ? out.v : 0;
  // A save from a NEWER build is read as-is (best effort): the storage key carries the major version,
  // so anything stored under makeyworld.v1 is meant to stay readable by v1 code.
  while (v < target) {
    const step = migrations[v];
    if (typeof step !== 'function') throw new Error(`save: no migration from v${v}`);
    out = step(out);
    if (!isObj(out)) throw new Error(`save: migration from v${v} returned nothing`);
    v += 1;
    out.v = v;
  }
  return out;
}

// ---------------------------------------------------------------------------------------------------
// Merging two copies of the same thing: used by import (same crew on two devices) and by the rare case
// where this document holds unsaved changes and another document wrote in the meantime.
// Progress only ever goes up. `preferB` says which side wins when two texts differ.

function pickText(a, b, preferB) {
  if (!b.trim()) return a;
  if (!a.trim()) return b;
  if (a === b) return a;
  if (preferB) return b;
  return b.length > a.length ? b : a;    // unknown which is newer: keep the one with more writing in it
}

export function mergeQuest(a, b, preferB = false) {
  const out = normalizeQuest(a);
  const inc = normalizeQuest(b);
  for (const beat of BEATS) out.beats[beat] = out.beats[beat] || inc.beats[beat] ? 1 : 0;
  out.stars = Math.max(out.stars, inc.stars);
  out.best = Math.max(out.best, inc.best);
  out.journal = pickText(out.journal, inc.journal, preferB);
  out.paper = out.paper || inc.paper;
  // ticket + ticketScore travel together; keep the better attempt.
  if (inc.ticket.length && (!out.ticket.length || inc.ticketScore > out.ticketScore
      || (preferB && inc.ticketScore === out.ticketScore))) {
    out.ticket = inc.ticket;
    out.ticketScore = inc.ticketScore;
  }
  if (inc.done && (!out.done || inc.done < out.done)) out.done = inc.done;   // first completion wins
  out.ms = Math.max(out.ms, inc.ms);     // max, not sum: importing the same code twice must not double it
  out.store = preferB ? { ...out.store, ...inc.store } : { ...inc.store, ...out.store };
  return out;
}

export function mergeProfile(a, b, preferB = false) {
  const out = normalizeProfile(a);
  const inc = normalizeProfile(b);
  if (preferB) { out.name = inc.name; out.avatar = inc.avatar; out.settings = inc.settings; }
  for (const id of Object.keys(inc.quests)) {
    out.quests[id] = own(out.quests, id) ? mergeQuest(out.quests[id], inc.quests[id], preferB) : inc.quests[id];
  }
  out.sparks = [...new Set([...out.sparks, ...inc.sparks])];
  out.seen = [...new Set([...out.seen, ...inc.seen])];
  return out;
}

function nextProfileId(profiles) {
  let max = 0;
  for (const id of Object.keys(profiles)) {
    const m = /^p(\d+)$/.exec(id);
    if (m) max = Math.max(max, Number(m[1]));
  }
  return `p${max + 1}`;
}

// Storage changed while we held unsaved changes: keep everything from both sides.
function mergeStates(disk, mem) {
  const out = clone(disk);
  let current = mem.current;
  for (const id of Object.keys(mem.profiles)) {
    const mine = mem.profiles[id];
    if (!own(out.profiles, id)) { out.profiles[id] = mine; continue; }
    if (out.profiles[id].created === mine.created) { out.profiles[id] = mergeProfile(out.profiles[id], mine, true); continue; }
    // Same id, different crew (both sides made "p3" while apart): ours moves to a new id.
    const moved = nextProfileId({ ...out.profiles, ...mem.profiles });
    out.profiles[moved] = mine;
    if (current === id) current = moved;
  }
  out.current = current && own(out.profiles, current) ? current : out.current;
  out.teacher = { unlockAll: mem.teacher.unlockAll };
  return out;
}

// ---------------------------------------------------------------------------------------------------
// Export / import codes:  MMW1.<base64url of UTF-8 JSON>.<crc32 as 8 hex digits>
// This is the LONG code: the teacher's full backup (journals included). Children copy the short code
// below (DR-28). One code = one crew (profile). Plain text on purpose: a kid can paste it into a doc, a teacher can
// print it, nothing leaves the device unless a person carries it.

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

function toBase64Url(bytes) {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const left = bytes.length - i;
    const n = (bytes[i] << 16) | ((left > 1 ? bytes[i + 1] : 0) << 8) | (left > 2 ? bytes[i + 2] : 0);
    out += B64[(n >> 18) & 63] + B64[(n >> 12) & 63];
    if (left > 1) out += B64[(n >> 6) & 63];
    if (left > 2) out += B64[n & 63];
  }
  return out;
}

function fromBase64Url(text) {           // → Uint8Array, or null when the text is not base64url
  if (text.length % 4 === 1) return null;
  const bytes = new Uint8Array(Math.floor((text.length * 3) / 4));
  let at = 0;
  for (let i = 0; i < text.length; i += 4) {
    const chunk = text.slice(i, i + 4);
    let n = 0;
    for (let j = 0; j < 4; j++) {
      const v = j < chunk.length ? B64.indexOf(chunk[j]) : 0;
      if (v < 0) return null;
      n = (n << 6) | v;
    }
    bytes[at++] = (n >> 16) & 255;
    if (chunk.length > 2) bytes[at++] = (n >> 8) & 255;
    if (chunk.length > 3) bytes[at++] = n & 255;
  }
  return bytes.subarray(0, at);
}

let crcTable = null;
function crc32(bytes) {
  if (!crcTable) {
    crcTable = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      crcTable[n] = c >>> 0;
    }
  }
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) crc = crcTable[(crc ^ bytes[i]) & 255] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

/** Any JSON value → code string. */
export function encodeCode(payload) {
  const bytes = new TextEncoder().encode(JSON.stringify(payload));
  return CODE_PREFIX + toBase64Url(bytes) + '.' + crc32(bytes).toString(16).padStart(8, '0');
}

// Messages are written for a 9-year-old reading them on the import screen.
const IMPORT_ERRORS = {
  empty: 'There is no code here yet. Paste your code and try again.',
  prefix: 'That does not look like a Makey Makey World code. A code starts with MMW1.',
  format: 'Part of the code is missing. Copy the whole code and try again.',
  checksum: 'The code got changed or cut off. Copy the whole code and try again.',
  data: 'That code could not be read. Ask for a fresh code and try again.',
  newer: 'That code comes from a newer Makey Makey World. Update this one, then try again.',
};
const fail = (error) => ({ ok: false, error, message: IMPORT_ERRORS[error] || IMPORT_ERRORS.data });

/** Code string → { ok: true, payload } or { ok: false, error, message }. Never throws. */
export function decodeCode(input) {
  try {
    if (typeof input !== 'string') return fail('empty');
    if (input.length > IMPORT_MAX_CHARS) return fail('data');
    // Pasting from an email or a doc adds line breaks, spaces and invisible characters: drop them all.
    const text = input.replace(/[\s​-‍⁠﻿]+/g, '');
    if (!text) return fail('empty');
    if (!text.startsWith(CODE_PREFIX)) return fail('prefix');
    const parts = text.slice(CODE_PREFIX.length).split('.');
    if (parts.length !== 2 || !parts[0] || !/^[0-9a-f]{8}$/i.test(parts[1])) return fail('format');
    const bytes = fromBase64Url(parts[0]);
    if (!bytes) return fail('format');
    if (crc32(bytes).toString(16).padStart(8, '0') !== parts[1].toLowerCase()) return fail('checksum');
    const payload = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
    if (!isObj(payload)) return fail('data');
    return { ok: true, payload };
  } catch {
    return fail('data');
  }
}

// Leave defaults out of the code so it stays short; normalizeQuest() puts them back on import.
function packQuest(q) {
  const out = {};
  if (BEATS.some((b) => q.beats[b])) out.beats = q.beats;
  for (const k of ['stars', 'best', 'ticketScore', 'done', 'ms']) if (q[k]) out[k] = q[k];
  if (q.journal) out.journal = q.journal;
  if (q.paper) out.paper = true;
  if (q.ticket.length) out.ticket = q.ticket;
  if (Object.keys(q.store).length) out.store = q.store;
  return out;
}

// ---------------------------------------------------------------------------------------------------
// The short save code (DR-28): 12 characters a nine-year-old can copy, shown in three groups of four.
//
//   7KQX-M3AH-RP9C   11 data characters + 1 check character, from 28 characters with the look-alikes
//                    removed: no 0/O, no 1/I/L, and no B/S/Z (they pass for 8/5/2 — typed, they are read
//                    as 8/5/2). Lower case, spaces and dashes are fine when it is typed back in.
//
// Twelve characters cannot hold a whole save (one journal is thousands), so the code holds what a child
// needs to carry on somewhere else:
//   - the crew: its name (adjective, noun, number) and avatar;
//   - in each pathway, how many quests IN A ROW are done (quests unlock in order, so this is "how far");
//   - the total stars over those quests (spread evenly again on restore);
//   - the beats of one quest in progress (so a child who stopped after BUILD lands on PLAY).
// The long MMW1 code (exportCode) stays the full backup for a teacher: journals, tickets, times, games.
//
// Layout: one number in mixed radix (fields below, most significant first), scrambled by multiplying
// with an odd constant modulo 28^11 (so codes of similar crews do not look alike), written as 11 base-28
// digits, plus a weighted check digit that catches every single wrong character.

export const SHORT_ALPHABET = '23456789ACDEFGHJKMNPQRTUVWXY';
export const SHORT_LENGTH = 12;
const SHORT_BASE = BigInt(SHORT_ALPHABET.length);
const SHORT_SPACE = SHORT_BASE ** 11n;
const SHORT_WEIGHTS = [1, 3, 5, 9, 11, 13, 15, 17, 19, 23, 25];   // all coprime to 28
const SHORT_KEY = 3141592653589793n;                              // odd, not a multiple of 7
const SHORT_SLIPS = { B: '8', S: '5', Z: '2' };
const SHORT_PATHS = ['start', 'math', 'ela', 'sci'];               // which pathway the open quest is in
export const SHORT_FIELDS = Object.freeze([
  ['format', 2], ['adj', 64], ['noun', 64], ['num', 90], ['avatar', 32],
  ['start', PATHWAY_SIZES.start + 1], ['math', PATHWAY_SIZES.math + 1], ['ela', PATHWAY_SIZES.ela + 1],
  ['sci', PATHWAY_SIZES.sci + 1], ['finale', PATHWAY_SIZES.finale + 1],
  ['open', SHORT_PATHS.length + 1], ['beats', 32], ['stars', 3 * 37 + 1],
]);

function modInverse(a, m) {               // extended Euclid on BigInt
  let [r0, r1, s0, s1] = [a % m, m, 1n, 0n];
  while (r1) { const q = r0 / r1; [r0, r1] = [r1, r0 - q * r1]; [s0, s1] = [s1, s0 - q * s1]; }
  return ((s0 % m) + m) % m;
}
const SHORT_UNKEY = modInverse(SHORT_KEY, SHORT_SPACE);

const SHORT_ERRORS = {
  empty: 'There is no code here yet. Type your save code and try again.',
  length: 'A save code has 12 letters and numbers. Count them and try again.',
  chars: 'Save codes never use O, I, L, 0 or 1. Check that letter and try again.',
  checksum: 'One letter or number is not quite right. Check each group of four and try again.',
  data: 'That code could not be read. Check each group of four and try again.',
};
const shortFail = (error) => ({ ok: false, error, message: SHORT_ERRORS[error] || SHORT_ERRORS.data });
const checkDigit = (digits) => digits.reduce((sum, d, i) => sum + d * SHORT_WEIGHTS[i], 0) % SHORT_ALPHABET.length;

/** 'ABCDEFGHJKMN' → 'ABCD-EFGH-JKMN'. */
export const formatShortCode = (code) => String(code).replace(/(.{4})(?=.)/g, '$1-');

/** How far a profile has got, in the terms the short code can carry. */
export function shortProgress(profile) {
  const p = normalizeProfile(profile);
  const progress = {};
  let stars = 0;
  for (const path of PATHWAY_ORDER) {
    let n = 0;
    for (const id of questIds(path)) {
      const q = p.quests[id];
      if (!q || !q.done) break;
      n += 1;
      stars += q.stars;
    }
    progress[path] = n;
  }
  // The open quest: the next one in a pathway that has some beats done. Most beats wins.
  let open = null;
  for (const path of SHORT_PATHS) {
    if (progress[path] >= PATHWAY_SIZES[path]) continue;
    const id = questId(path, progress[path] + 1);
    const q = p.quests[id];
    if (!q) continue;
    const mask = BEATS.reduce((m, b, i) => m | (q.beats[b] ? 1 << i : 0), 0);
    const count = BEATS.filter((b) => q.beats[b]).length;
    if (mask && (!open || count > open.count)) open = { id, path, mask, count };
  }
  return { name: p.name, avatar: p.avatar, progress, stars, open: open && { id: open.id, beats: open.mask } };
}

/** A profile → its 12-character short code (no dashes), or '' when it cannot be coded. */
export function encodeShortCode(profile) {
  const s = shortProgress(profile);
  const [adj, noun, num] = s.name.split(' ');
  const values = {
    format: 0, adj: ADJECTIVES.indexOf(adj), noun: NOUNS.indexOf(noun), num: Number(num) - 10,
    avatar: AVATARS.indexOf(s.avatar), ...s.progress, stars: s.stars,
    open: s.open ? SHORT_PATHS.indexOf(parseQuestId(s.open.id).pathway) + 1 : 0, beats: s.open ? s.open.beats : 0,
  };
  let n = 0n;
  for (const [field, radix] of SHORT_FIELDS) {
    const v = values[field];
    if (!Number.isInteger(v) || v < 0 || v >= radix) return '';
    n = n * BigInt(radix) + BigInt(v);
  }
  n = (n * SHORT_KEY) % SHORT_SPACE;
  const digits = [];
  for (let i = 0; i < 11; i++) { digits.unshift(Number(n % SHORT_BASE)); n /= SHORT_BASE; }
  return [...digits, checkDigit(digits)].map((d) => SHORT_ALPHABET[d]).join('');
}

/** Clean up what a child typed: case, spaces, dashes, and the B/S/Z slips. */
export function cleanShortCode(input) {
  return String(input == null ? '' : input).toUpperCase()
    .replace(/[\s\-‐-—_.·​-‍⁠﻿]+/g, '')
    .replace(/[BSZ]/g, (ch) => SHORT_SLIPS[ch]);
}

/**
 * Short code → { ok: true, name, avatar, progress: {start, math, ela, sci, finale}, stars, open: {id, beats}|null }
 * or { ok: false, error, message } (message is kid-readable). Never throws.
 */
export function decodeShortCode(input) {
  try {
    if (typeof input !== 'string') return shortFail('empty');
    const text = cleanShortCode(input);
    if (!text) return shortFail('empty');
    if (text.length !== SHORT_LENGTH) return shortFail('length');
    const digits = [...text].map((ch) => SHORT_ALPHABET.indexOf(ch));
    if (digits.some((d) => d < 0)) return shortFail('chars');
    if (checkDigit(digits.slice(0, 11)) !== digits[11]) return shortFail('checksum');
    let n = digits.slice(0, 11).reduce((acc, d) => acc * SHORT_BASE + BigInt(d), 0n);
    n = (n * SHORT_UNKEY) % SHORT_SPACE;
    const v = {};
    for (const [field, radix] of [...SHORT_FIELDS].reverse()) { v[field] = Number(n % BigInt(radix)); n /= BigInt(radix); }
    if (n !== 0n || v.format !== 0) return shortFail('data');
    const name = `${ADJECTIVES[v.adj]} ${NOUNS[v.noun]} ${v.num + 10}`;
    if (!isCrewName(name) || v.avatar >= AVATARS.length) return shortFail('data');
    const progress = {};
    let done = 0;
    for (const path of PATHWAY_ORDER) { progress[path] = v[path]; done += v[path]; }
    if (v.stars > 3 * done) return shortFail('data');
    let open = null;
    if (v.open) {
      const path = SHORT_PATHS[v.open - 1];
      if (progress[path] >= PATHWAY_SIZES[path] || !v.beats) return shortFail('data');
      open = { id: questId(path, progress[path] + 1), beats: v.beats };
    } else if (v.beats) return shortFail('data');
    return { ok: true, name, avatar: AVATARS[v.avatar], progress, stars: v.stars, open };
  } catch {
    return shortFail('data');
  }
}

/** A decoded short code → the quest records it stands for (stars spread evenly over the done quests). */
function shortQuests(decoded, doneAt) {
  const ids = PATHWAY_ORDER.flatMap((path) => questIds(path).slice(0, decoded.progress[path]));
  const quests = {};
  const each = ids.length ? Math.floor(decoded.stars / ids.length) : 0;
  let extra = ids.length ? decoded.stars % ids.length : 0;
  for (const id of ids) {
    const beats = Object.fromEntries(BEATS.map((b) => [b, 1]));
    quests[id] = normalizeQuest({ beats, stars: Math.min(3, each + (extra-- > 0 ? 1 : 0)), done: doneAt });
  }
  if (decoded.open) {
    const beats = Object.fromEntries(BEATS.map((b, i) => [b, decoded.open.beats & (1 << i) ? 1 : 0]));
    quests[decoded.open.id] = normalizeQuest({ beats });
  }
  return quests;
}

// ---------------------------------------------------------------------------------------------------
// The save object

/**
 * @param {Storage|null} storage  anything with getItem/setItem/removeItem (window.localStorage, a test
 *                                double). null/undefined/unusable → an in-memory save.
 * @param {{now?: () => number, random?: () => number}} [opts]  injectable clock and dice for tests.
 */
export function createSave(storage, opts = {}) {
  const now = typeof opts.now === 'function' ? opts.now : Date.now;
  const random = typeof opts.random === 'function' ? opts.random : Math.random;

  let store = null;           // the storage we can at least READ from, or null
  let persistent = false;     // did the last write (or the start-up probe) reach storage?
  let state = freshState();
  let lastRaw = null;         // exactly what storage held when we last looked / wrote
  let lastGoodRaw = null;     // the newest raw string known to parse — the only thing we ever back up
  let lastBackupRaw = null;
  let lastBackupAt = 0;
  let dirty = false;          // memory has changes that storage does not
  let loadNote = null;        // null | 'recovered-backup' | 'reset-corrupt'
  let remoteQueued = false;
  const listeners = new Set();

  // --- storage plumbing ---------------------------------------------------------------------------

  if (storage && typeof storage.getItem === 'function' && typeof storage.setItem === 'function') {
    try {
      storage.getItem(KEY);   // throws when storage is blocked (some privacy modes, sandboxed frames)
      store = storage;
    } catch { store = null; }
  }
  if (store) {
    try {
      store.setItem(PROBE_KEY, '1');   // fails right away when the quota is already full
      store.removeItem(PROBE_KEY);
      persistent = true;
    } catch { persistent = false; }
  }

  function notify(evt) {
    for (const fn of [...listeners]) {
      try { fn(evt); } catch (err) {
        // A broken listener must not stop a save or the other listeners.
        if (typeof console !== 'undefined') console.error('save: onChange listener threw', err);
      }
    }
  }

  function setPersistent(value) {
    if (persistent === value) return;
    persistent = value;
    notify({ type: 'persist', persistent, source: 'local' });
  }

  function decodeState(raw) {            // throws on anything we cannot use
    const data = JSON.parse(raw);
    if (!isObj(data)) throw new Error('save: not an object');
    return normalize(migrate(data));
  }

  // Turn what storage holds into a state. An unreadable save is parked under CORRUPT_KEY (so a grown-up
  // can still recover it by hand) and we fall back to the backup copy, then to an empty save.
  function loadRaw(raw) {
    if (raw === null) return { next: freshState(), rewrite: false };
    try {
      const next = decodeState(raw);
      lastGoodRaw = raw;
      return { next, rewrite: false };
    } catch { /* fall through to recovery */ }
    try { store.setItem(CORRUPT_KEY, raw); } catch { /* best effort */ }
    try {
      const backup = store.getItem(BACKUP_KEY);
      if (backup) {
        const next = decodeState(backup);
        lastGoodRaw = backup;
        loadNote = 'recovered-backup';
        return { next, rewrite: true };
      }
    } catch { /* the backup is unreadable too */ }
    loadNote = 'reset-corrupt';
    return { next: freshState(), rewrite: false };
  }

  // Look at storage before every read and write. A string compare is cheap; parsing only happens when
  // another document (the runner iframe, a second tab) actually changed something.
  function sync(initial = false) {
    if (!store) return;
    let raw;
    try { raw = store.getItem(KEY); } catch { setPersistent(false); return; }
    if (raw === lastRaw) return;
    const { next, rewrite } = loadRaw(raw);
    lastRaw = raw;
    if (dirty) {
      state = mergeStates(next, state);  // ours could not be written yet: keep both sides
    } else {
      state = next;
      if (rewrite) persist(true);        // put the recovered backup back where every document reads it
    }
    if (!initial) queueRemote();
  }

  // Listeners hear about outside changes once, after the current call finishes — whether we noticed
  // through the `storage` event or because a read happened to look first.
  function queueRemote() {
    if (remoteQueued) return;
    remoteQueued = true;
    Promise.resolve().then(() => {
      remoteQueued = false;
      notify({ type: 'remote', source: 'remote' });
    });
  }

  function backup(force) {
    if (!lastGoodRaw || lastGoodRaw === lastBackupRaw) return;
    if (!force && lastBackupAt && now() - lastBackupAt < BACKUP_EVERY_MS) return;
    try {
      store.setItem(BACKUP_KEY, lastGoodRaw);
      lastBackupRaw = lastGoodRaw;
      lastBackupAt = now();
    } catch { /* a failed backup must never block the real write */ }
  }

  // Write the whole state. On failure the state stays in memory (dirty) and every later change tries
  // again, so a save that was full or blocked heals itself as soon as storage works.
  function persist(forceBackup = false) {
    if (!store) { dirty = true; return false; }
    let raw;
    try { raw = JSON.stringify(state); } catch { dirty = true; setPersistent(false); return false; }
    backup(forceBackup);                 // keeps the PREVIOUS good copy, taken before we overwrite it
    let written = false;
    try { store.setItem(KEY, raw); written = true; } catch { /* probably the quota */ }
    if (!written) {
      // Our own backup is the only space we may free. Give it up for the live save and retry once.
      try { store.removeItem(BACKUP_KEY); lastBackupRaw = null; store.setItem(KEY, raw); written = true; } catch { /* still full */ }
    }
    if (!written) { dirty = true; setPersistent(false); return false; }
    lastRaw = raw;
    lastGoodRaw = raw;
    dirty = false;
    setPersistent(true);
    return true;
  }

  function commit(evt, forceBackup = false) {
    persist(forceBackup);
    notify({ ...evt, source: 'local' });
  }

  // --- profile + quest access (callers below must have called sync() first) -----------------------

  const currentProfile = () => (state.current && own(state.profiles, state.current) ? state.profiles[state.current] : null);

  function summary(id) {
    const p = state.profiles[id];
    return { id, name: p.name, avatar: p.avatar, created: p.created, current: state.current === id };
  }

  function addProfile(profile, use) {
    const id = nextProfileId(state.profiles);
    state.profiles[id] = profile;
    if (use) state.current = id;
    return id;
  }

  function newProfile(avatar) {
    const taken = Object.values(state.profiles).map((p) => p.name);
    return {
      name: crewName(random, taken),
      avatar: AVATARS.includes(avatar) ? avatar : pick(AVATARS, random),
      created: now(),
      quests: {},
      sparks: [],
      seen: [],
      settings: normalizeSettings(),
    };
  }

  // Rule 5: a write with no current profile makes a new crew instead of touching someone else's.
  function ensureProfile() {
    let p = currentProfile();
    if (!p) { addProfile(newProfile(), true); p = currentProfile(); }
    return p;
  }

  // The stored record for a quest; with `create`, made on demand (and a profile too if needed).
  function record(id, create) {
    const p = create ? ensureProfile() : currentProfile();
    if (!p) return null;
    if (!own(p.quests, id)) {
      if (!create) return null;
      p.quests[id] = normalizeQuest();
    }
    return p.quests[id];
  }

  const done = (id) => { const q = record(id, false); return !!(q && q.done); };

  function pathwayProgress(pathway) {
    const ids = questIds(pathway);
    return { done: ids.filter(done).length, total: ids.length };
  }

  // --- time tracking --------------------------------------------------------------------------------

  function addTime(id, ms) {
    if (!validQuestId(id) || !(num(ms) > 0)) return 0;
    sync();
    const q = record(id, true);
    // One call can add at most an hour: a laptop that slept with the timer running must not log a night.
    q.ms += Math.round(Math.min(ms, 60 * 60 * 1000));
    commit({ type: 'time', id });
    return q.ms;
  }

  // --- the public surface ---------------------------------------------------------------------------

  const api = {
    /** false when changes are only in memory (storage blocked, missing or full). Tell the player. */
    get persistent() { return persistent; },
    /** null | 'recovered-backup' | 'reset-corrupt' — what happened if the stored save was unreadable. */
    get loadNote() { return loadNote; },

    // ----- profiles -----
    /** [{ id, name, avatar, created, current }] oldest first. */
    profiles() {
      sync();
      return Object.keys(state.profiles).map(summary).sort((a, b) => a.created - b.created);
    },
    /** The current profile's summary, or null when nobody is picked yet. */
    current() {
      sync();
      return currentProfile() ? summary(state.current) : null;
    },
    /** A deep copy of a whole profile (default: current) for the passport / teacher pages, or null. */
    profile(id) {
      sync();
      const pid = id === undefined ? state.current : id;
      return pid && own(state.profiles, pid) ? clone(state.profiles[pid]) : null;
    },
    /** Switch to a profile. Returns false for an unknown id. use(null) = nobody (title screen). */
    use(id) {
      sync();
      if (id !== null && !own(state.profiles, id)) return false;
      if (state.current !== id) { state.current = id; commit({ type: 'profile', profile: id }); }
      return true;
    },
    /** Make a new crew (generated name, no typing) and switch to it unless { use: false }. */
    create(options = {}) {
      sync();
      const id = addProfile(newProfile(options.avatar), options.use !== false);
      commit({ type: 'profile', profile: id });
      return summary(id);
    },
    /** Roll a different generated name for a profile (default: current). Returns the new name or null. */
    rerollName(id) {
      sync();
      const pid = id === undefined ? state.current : id;
      if (!pid || !own(state.profiles, pid)) return null;
      state.profiles[pid].name = crewName(random, Object.values(state.profiles).map((p) => p.name));
      commit({ type: 'profile', profile: pid });
      return state.profiles[pid].name;
    },
    /** Pick an avatar from AVATARS for a profile (default: current). */
    setAvatar(avatar, id) {
      sync();
      const pid = id === undefined ? state.current : id;
      if (!pid || !own(state.profiles, pid) || !AVATARS.includes(avatar)) return false;
      state.profiles[pid].avatar = avatar;
      commit({ type: 'profile', profile: pid });
      return true;
    },
    /** Clear one profile's progress (quests, sparks, seen). Name, avatar and settings stay. */
    reset(id) {
      sync();
      const pid = id === undefined ? state.current : id;
      if (!pid || !own(state.profiles, pid)) return false;
      Object.assign(state.profiles[pid], { quests: {}, sparks: [], seen: [] });
      commit({ type: 'reset', profile: pid }, true);
      return true;
    },
    /** Delete a profile completely. If it was current, nobody is current afterwards. */
    remove(id) {
      sync();
      if (!id || !own(state.profiles, id)) return false;
      delete state.profiles[id];
      if (state.current === id) state.current = null;
      commit({ type: 'reset', profile: id }, true);
      return true;
    },
    /** Wipe every profile and the teacher switch on this device. */
    resetAll() {
      sync();
      state = freshState();
      commit({ type: 'reset', profile: null }, true);
      return true;
    },

    // ----- quests -----
    /** A copy of the quest record with every field present (defaults when untouched). Never null. */
    quest(id) {
      sync();
      const q = validQuestId(id) ? record(id, false) : null;
      return q ? clone(q) : normalizeQuest();
    },
    /** Mark one beat done (value 1) or not done (0). Returns the updated record, or null if invalid. */
    setBeat(id, beat, value = 1) {
      if (!validQuestId(id) || !BEATS.includes(beat)) return null;
      sync();
      const q = record(id, true);
      const next = value ? 1 : 0;
      if (q.beats[beat] !== next) { q.beats[beat] = next; commit({ type: 'beat', id, beat }); }
      return clone(q);
    },
    /** The mini-game called ctx.complete(): play beat done, best stars and best score kept. */
    recordPlay(id, result = {}) {
      if (!validQuestId(id)) return null;
      sync();
      const q = record(id, true);
      q.beats.play = 1;
      q.stars = Math.max(q.stars, clamp(Math.round(num(result.stars, 1)), 1, 3));
      q.best = Math.max(q.best, num(result.score, q.best));
      commit({ type: 'beat', id, beat: 'play' });
      return clone(q);
    },
    /** Save the journal text as typed (call on every pause in typing). Returns what was stored. */
    setJournal(id, text, options = {}) {
      if (!validQuestId(id)) return '';
      sync();
      const q = record(id, true);
      q.journal = clipText(String(text == null ? '' : text), JOURNAL_MAX);
      if (typeof options.paper === 'boolean') q.paper = options.paper;
      commit({ type: 'journal', id });
      return q.journal;
    },
    /**
     * REFLECT was submitted: the quest is complete. data: { stars?, score?, journal?, paper?, ticket?,
     * ticketScore? }. Marks the reflect beat, stamps `done` the first time, keeps the best stars/score.
     * An empty journal here never erases one that is already saved (use setJournal to really clear it).
     * The runner decides WHEN this may be called (PLAY first); the save does not second-guess it.
     */
    completeQuest(id, data = {}) {
      if (!validQuestId(id)) return null;
      sync();
      const input = isObj(data) ? data : {};
      const q = record(id, true);
      const first = !q.done;
      q.beats.reflect = 1;
      if (input.stars != null) q.stars = Math.max(q.stars, clamp(Math.round(num(input.stars)), 0, 3));
      const score = input.score != null ? input.score : input.best;
      q.best = Math.max(q.best, num(score, q.best));
      if (typeof input.journal === 'string' && input.journal.trim()) q.journal = clipText(input.journal, JOURNAL_MAX);
      if (typeof input.paper === 'boolean') q.paper = input.paper;
      if (Array.isArray(input.ticket)) {
        q.ticket = normalizeQuest({ ticket: input.ticket }).ticket;
        q.ticketScore = clamp(Math.round(num(input.ticketScore)), 0, q.ticket.length);
      }
      if (first) q.done = Math.max(1, now());
      commit({ type: 'complete', id, first });
      return clone(q);
    },
    isDone(id) {
      sync();
      return validQuestId(id) && done(id);
    },
    /** Architecture §2 unlock rules. The teacher switch opens everything; fixtures are always open. */
    isUnlocked(id) {
      sync();
      if (isFixtureId(id)) return validQuestId(id);
      if (!parseQuestId(id)) return false;
      return state.teacher.unlockAll || prereqsOf(id).every(done);
    },
    /** → { done, total } for 'start' | 'math' | 'ela' | 'sci' | 'finale'. */
    pathwayProgress(pathway) {
      sync();
      return pathwayProgress(pathway);
    },
    /** Every pathway at once, plus `all`. */
    progress() {
      sync();
      const out = { all: { done: 0, total: 0 } };
      for (const p of PATHWAY_ORDER) {
        out[p] = pathwayProgress(p);
        out.all.done += out[p].done;
        out.all.total += out[p].total;
      }
      return out;
    },
    /**
     * Per-quest, per-profile storage for a mini-game (this is ctx.store): { get, set, remove, keys }.
     * Values must be JSON data. set() returns false (and stores nothing) for a value that is not JSON
     * or that would push this quest's store past STORE_MAX.
     */
    store(id) {
      const ok = validQuestId(id);
      return {
        get(key, fallback) {
          sync();
          const q = ok ? record(id, false) : null;
          return q && validStoreKey(key) && own(q.store, key) ? clone(q.store[key]) : fallback;
        },
        set(key, value) {
          if (!ok || !validStoreKey(key)) return false;
          let json;
          try { json = JSON.stringify(value); } catch { return false; }
          if (json === undefined) return false;
          sync();
          const q = record(id, true);
          const had = own(q.store, key);
          const before = q.store[key];
          q.store[key] = JSON.parse(json);
          if (JSON.stringify(q.store).length > STORE_MAX) {
            if (had) q.store[key] = before; else delete q.store[key];
            return false;
          }
          commit({ type: 'store', id, key });
          return true;
        },
        remove(key) {
          sync();
          const q = ok ? record(id, false) : null;
          if (!q || !validStoreKey(key) || !own(q.store, key)) return false;
          delete q.store[key];
          commit({ type: 'store', id, key });
          return true;
        },
        keys() {
          sync();
          const q = ok ? record(id, false) : null;
          return q ? Object.keys(q.store) : [];
        },
      };
    },

    // ----- time -----
    /** Add time-on-task to a quest. Returns the new total in ms. */
    addTime,
    /**
     * Start a clock for a quest: adds time every `every` ms while the page is visible, and once more on
     * stop. Returns stop(). The runner calls this when a quest opens and stop() when it closes.
     */
    trackTime(id, every = 15000) {
      let last = now();
      const visible = () => typeof document === 'undefined' || document.visibilityState !== 'hidden';
      const flush = () => {
        const t = now();
        if (visible()) addTime(id, t - last);
        last = t;
      };
      const onVisibility = () => { if (visible()) last = now(); else addTime(id, now() - last); };
      const timer = setInterval(flush, Math.max(1000, every));
      if (timer && typeof timer.unref === 'function') timer.unref();   // never keep a Node test alive
      const hasDoc = typeof document !== 'undefined' && typeof document.addEventListener === 'function';
      if (hasDoc) document.addEventListener('visibilitychange', onVisibility);
      let stopped = false;
      return function stop() {
        if (stopped) return;
        stopped = true;
        clearInterval(timer);
        if (hasDoc) document.removeEventListener('visibilitychange', onVisibility);
        flush();
      };
    },

    // ----- sparks, seen, settings, teacher -----
    sparks() { sync(); const p = currentProfile(); return p ? [...p.sparks] : []; },
    hasSpark(tag) { sync(); const p = currentProfile(); return !!p && p.sparks.includes(tag); },
    /** Collect a spark. Returns true the first time, false if it was already collected. */
    addSpark(tag) {
      if (typeof tag !== 'string' || !tag || tag.length > 64) return false;
      sync();
      const p = ensureProfile();
      if (p.sparks.includes(tag)) return false;
      p.sparks.push(tag);
      commit({ type: 'spark', id: tag });
      return true;
    },
    hasSeen(tag) { sync(); const p = currentProfile(); return !!p && p.seen.includes(tag); },
    /** Remember a one-time thing (a cinematic, a tip). Returns true the first time. */
    markSeen(tag) {
      if (typeof tag !== 'string' || !tag || tag.length > 64) return false;
      sync();
      const p = ensureProfile();
      if (p.seen.includes(tag)) return false;
      p.seen.push(tag);
      commit({ type: 'seen', id: tag });
      return true;
    },
    /** { volume, motion, quality, readAloud } for the current profile (defaults when nobody is picked). */
    settings() {
      sync();
      const p = currentProfile();
      return p ? { ...p.settings } : { ...DEFAULT_SETTINGS };
    },
    /** Change one setting. Bad values are replaced by that setting's default. false when nobody is picked. */
    setSetting(key, value) {
      sync();
      const p = currentProfile();
      if (!p || !own(DEFAULT_SETTINGS, key)) return false;
      p.settings = normalizeSettings({ ...p.settings, [key]: value });
      commit({ type: 'settings', key });
      return true;
    },
    teacher() { sync(); return { ...state.teacher }; },
    /** The teacher switch: "unlock everything". Device-wide, not per profile. */
    setUnlockAll(on) {
      sync();
      state.teacher.unlockAll = on === true;
      commit({ type: 'teacher' });
      return state.teacher.unlockAll;
    },

    // ----- export / import -----
    /** A copy-pasteable code for one crew (default: current). '' when there is no such profile. */
    exportCode(id) {
      sync();
      const pid = id === undefined ? state.current : id;
      if (!pid || !own(state.profiles, pid)) return '';
      const p = state.profiles[pid];
      const quests = {};
      for (const qid of Object.keys(p.quests)) quests[qid] = packQuest(p.quests[qid]);
      return encodeCode({ v: VERSION, t: now(), p: { ...p, quests } });
    },
    /**
     * Bring a crew in from a code. Never throws: → { ok: true, id, name, avatar, merged } or
     * { ok: false, error, message } (message is kid-readable). The same crew imported twice is merged
     * (progress only goes up), never duplicated. Switches to the crew unless { use: false }.
     */
    importCode(code, options = {}) {
      try {
        const decoded = decodeCode(code);
        if (!decoded.ok) return decoded;
        const { payload } = decoded;
        if (Number.isInteger(payload.v) && payload.v > VERSION) return fail('newer');
        if (!isObj(payload.p)) return fail('data');
        // Run the profile through the same migrate + normalize path as a stored save.
        const wrapped = normalize(migrate({ v: payload.v, profiles: { p1: payload.p } }));
        const incoming = wrapped.profiles.p1;
        if (!incoming) return fail('data');
        sync();
        let id = Object.keys(state.profiles).find((pid) => {
          const p = state.profiles[pid];
          return p.name === incoming.name && p.created === incoming.created;
        });
        const merged = !!id;
        if (merged) state.profiles[id] = mergeProfile(state.profiles[id], incoming, false);
        else id = addProfile(incoming, false);
        if (!isObj(options) || options.use !== false) state.current = id;
        commit({ type: 'import', profile: id }, true);
        return { ok: true, id, name: state.profiles[id].name, avatar: state.profiles[id].avatar, merged };
      } catch {
        return fail('data');
      }
    },
    /**
     * The short save code for a crew (default: current), as 'ABCD-EFGH-JKMN', or '' when there is no
     * such crew. It carries the crew and how far it got; journals stay in the long code (exportCode).
     */
    shortCode(id) {
      sync();
      const pid = id === undefined ? state.current : id;
      if (!pid || !own(state.profiles, pid)) return '';
      const code = encodeShortCode(state.profiles[pid]);
      return code ? formatShortCode(code) : '';
    },
    /**
     * Bring a crew back from a short code. Never throws: → { ok: true, id, name, avatar, merged } or
     * { ok: false, error, message }. A crew with the same name on this device is merged (progress only
     * goes up); otherwise a new crew is made. Switches to the crew unless { use: false }.
     */
    importShortCode(code, options = {}) {
      try {
        const decoded = decodeShortCode(code);
        if (!decoded.ok) return decoded;
        sync();
        const incoming = normalizeProfile({ name: decoded.name, avatar: decoded.avatar, created: now(),
          quests: shortQuests(decoded, Math.max(1, now())) });
        let id = Object.keys(state.profiles).find((pid) => state.profiles[pid].name === decoded.name);
        const merged = !!id;
        if (merged) state.profiles[id] = mergeProfile(state.profiles[id], incoming, false);
        else id = addProfile(incoming, false);
        if (!isObj(options) || options.use !== false) state.current = id;
        commit({ type: 'import', profile: id }, true);
        return { ok: true, id, name: state.profiles[id].name, avatar: state.profiles[id].avatar, merged };
      } catch {
        return shortFail('data');
      }
    },
    /** Either kind of code: a long one (starts with MMW1) or a short one. Same results as above. */
    importAnyCode(code, options = {}) {
      const text = typeof code === 'string' ? code.trim() : '';
      return /^mmw1/i.test(text) ? api.importCode(code, options) : api.importShortCode(code, options);
    },

    // ----- change notifications -----
    /**
     * fn(event) runs after every change: { type, source: 'local' | 'remote', id?, beat?, profile?, … }.
     * 'local' = made through this object (same document). 'remote' = another document on this device
     * changed the save (the world hears the runner iframe this way). Types: profile, beat, journal,
     * complete, store, time, spark, seen, settings, teacher, import, reset, persist, remote.
     * Returns a function that removes the listener.
     */
    onChange(fn) {
      if (typeof fn !== 'function') return () => {};
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    /** Look at storage now (normally automatic). */
    refresh() { sync(); },
  };

  sync(true);

  // Other documents on this origin (the runner iframe, a second tab) announce their writes with a
  // `storage` event; sync() picks the change up and queues one 'remote' notification.
  if (store && typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
    window.addEventListener('storage', (e) => {
      if (e.storageArea && e.storageArea !== store) return;
      if (e.key !== null && e.key !== KEY) return;      // key === null means storage.clear()
      sync();
    });
  }

  return api;
}

function defaultStorage() {
  try {
    if (typeof window !== 'undefined' && window.localStorage) return window.localStorage;
  } catch { /* reading window.localStorage itself can throw when storage is blocked */ }
  return null;
}

/** The save for this page: window.localStorage when there is one, in-memory otherwise (Node, blocked). */
export const save = createSave(defaultStorage());
export default save;
