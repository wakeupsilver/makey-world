#!/usr/bin/env node
// THROWAWAY character lab — renders for docs/design/10-OVERWORLD-CHARACTER.md into shots/char-study/ (git-ignored).
//   export PATH=$HOME/.nvm/versions/node/v20.20.2/bin:$PATH
//   node web/_char-lab/shoot.mjs            everything        node web/_char-lab/shoot.mjs lab|live|compare [abc]
// "lab" renders come from web/_char-lab/index.html (a Lot slice). "live" renders load the REAL game, then swap
// player.avatar for the candidate walker at run time (nothing on disk changes) — the true game camera, HUD and Lot.
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { launch, sleep } from '../../tools/lib/cdp.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const OUT = path.join(ROOT, 'shots/char-study'), BASE = 'http://127.0.0.1:8151';
const what = process.argv[2] || 'all', only = process.argv[3] || 'abc';
const DESIGNS = what === 'compare' ? [] : ['a', 'b', 'c'].filter((d) => only.includes(d));
const NAME = { a: 'keycap', b: 'vinyl', c: 'clip' };
const enc = (o) => Object.entries(o).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&');
const report = {};

async function lab(browser) {
  const shot = async (file, q, size = [1280, 720]) => {
    const page = await browser.newPage(null, { width: size[0], height: size[1] });
    await page.goto(`${BASE}/_char-lab/index.html?${enc({ chrome: 0, ...q })}`);
    await page.waitFor('window.__lab && window.__lab.ready', 15000); await sleep(250);
    await page.screenshot(path.join(OUT, file));
    const st = await page.eval('window.__lab.stats()'); const errs = page.errors();
    if (errs.length) console.log(`  ! ${file}: ${errs.length} page error(s)`, errs[0]);
    await page.close(); console.log(`  ${file}`); return st;
  };
  for (const d of DESIGNS) {
    const n = `${d}-${NAME[d]}`;
    await shot(`${n}-1-hero.png`, { design: d, view: 'hero', anim: 'idle', t: 0.5 });
    await shot(`${n}-2-behind.png`, { design: d, view: 'behind', anim: 'walk', t: 0.22 });
    await shot(`${n}-3-walk.png`, { design: d, view: 'hero', anim: 'walk', t: 0.22, yaw: 62, dist: 8.6 });
    await shot(`${n}-4-press.png`, { design: d, view: 'mid', anim: 'press', t: 120, dist: 11 });
    await shot(`${n}-5-pop.png`, { design: d, view: 'hero', anim: 'pop', t: 300, yaw: 165, dist: 10.5 });
    await shot(`${n}-6-lineup.png`, { design: d, view: 'lineup', anim: 'idle', t: 0.5 });
    report[`lab ${d} medium`] = (await shot(`${n}-7-game-lab.png`, { design: d, view: 'game', anim: 'walk', t: 0.22 }, [1366, 768])).perWalker;
    report[`lab ${d} low`] = (await shot(`${n}-8-game-lab-low.png`, { design: d, view: 'game', anim: 'walk', t: 0.22, quality: 'low' }, [1366, 768])).perWalker;
  }
  if (only === 'abc' || what === 'compare') {
    report['lab capsule (today) low'] = (await shot('now-capsule-game-lab-low.png', { design: 'now', view: 'game', anim: 'idle', t: 0.5, quality: 'low' }, [1366, 768])).perWalker;
    await shot('compare-1-game-distance.png', { view: 'sheet', t: 0.5 }, [1366, 768]);
    await shot('compare-2-game-distance-1280.png', { view: 'sheet', t: 0.5 }, [1280, 720]);
    await shot('compare-3-zoom.png', { view: 'sheet', t: 0.5, zoom: 2.4 }, [1366, 768]);
    await shot('compare-4-game-distance-low.png', { view: 'sheet', t: 0.5, quality: 'low' }, [1366, 768]);
    await shot('compare-5-other-crew.png', { view: 'sheet', t: 0.5, zoom: 2.4, face: '🐙', color: 'banana', cable: 'orange' }, [1366, 768]);
  }
}

// ---- the real game with the walker swapped in at run time ----
const SWAP = (d, o) => `(async () => {
  const W = window.__world, scene = W.scene();
  const old = scene.children.find((c) => c.userData && c.userData.setFace && c.userData.shadow);
  const p = await new Promise((res) => { const u = old.userData.update; old.userData.update = (dt, pl) => { old.userData.update = u; res(pl); }; W.tick(0.0001, 1); });
  window.__player = p; window.__old = old;
  if (${JSON.stringify(d)} === 'now') return 'kept';
  const { makeWalker } = await import('/_char-lab/designs.js');
  const g = makeWalker(${JSON.stringify(d)}, { ...${JSON.stringify(o)}, low: W.state().quality === 'low', cancelHop: true });
  scene.remove(old, old.userData.shadow); p.avatar = g; scene.add(g, g.userData.shadow); p.syncAvatar(0);
  window.__walker = g; return 'swapped';
})()`;
const POSE = (x, z, yawDeg, anim, t) => `(() => {
  const W = window.__world, g = window.__walker, p = window.__player;
  W.freeze(true); W.place(${x}, 0, ${z}, ${(yawDeg * Math.PI) / 180}); p.placeCamera(0, true);
  if (g) { const m = g.userData.motion; m.t = 10; m.pressAt = m.popAt = m.wigAt = m.landAt = -9; m.moving = 0; m.phase = 0;
    if (${JSON.stringify(anim)} === 'walk') { m.moving = 1; m.phase = ${t} * Math.PI * 2; }
    if (${JSON.stringify(anim)} === 'press') m.pressAt = 10 - ${t} / 1000;
    if (${JSON.stringify(anim)} === 'idle') m.t = 10 + ${t}; }
  W.tick(0.0001, 1); const v = p.pos.clone(); v.y += 0.8; v.project(W.camera);
  return { ...W.stats(), sx: Math.round((v.x * 0.5 + 0.5) * innerWidth), sy: Math.round((-v.y * 0.5 + 0.5) * innerHeight) };
})()`;
const at = {};   // file → where the walker is on screen (for the cropped comparison)
async function live(browser) {
  for (const [w, h] of [[1366, 768], [1280, 720]]) for (const q of ['medium', 'low']) for (const d of ['now', ...DESIGNS]) {
    if (q === 'low' && w === 1280) continue;
    const page = await browser.newPage(null, { width: w, height: h });
    await page.goto(`${BASE}/index.html?profile=test&unlock=all&q=${q}#warp=lot`);
    await page.waitFor('window.__ready === true && window.__world && window.__world.state().mode === "world"', 20000); await sleep(5200);   // the zone banner leaves
    await page.eval(SWAP(d, { face: '🌮', color: 'red', cable: 'red' }), { awaitPromise: true });
    const tag = `${d === 'now' ? 'now-capsule' : `${d}-${NAME[d]}`}-live${q === 'low' ? '-low' : ''}-${w}`;
    const snap = async (name, pose) => { const st = await page.eval(pose); await sleep(200); await page.screenshot(path.join(OUT, `${tag}-${name}.png`)); at[`${tag}-${name}.png`] = [st.sx, st.sy]; console.log(`  ${tag}-${name}.png`); return st; };
    // walking up the way in (from behind, mid-stride) — the most common view in the game
    const st = await snap('walk', POSE(0.3, 11, 0, 'walk', 0.22));
    if (q === 'low' && w === 1366) report[`LIVE Lot low, ${d}`] = { calls: st.calls, triangles: st.triangles };
    if (q === 'medium') {
      await snap('stand', POSE(4.6, 4.9, 200, 'idle', 0.5));          // on the cross road, facing you
      await snap('press', POSE(-1.6, 1.7, 0, 'press', 120));          // on lime circle 3: the key press
      if (w === 1366) { await page.eval('window.__world.cam({ dist: 24, ahead: 1.5, bounds: null })'); await snap('close', POSE(1.2, 9.4, 150, 'walk', 0.22)); }   // the same Lot, camera pulled in
    }
    const errs = page.errors(); if (errs.length) console.log(`  ! ${tag}: page errors`, errs[0]);
    await page.close();
  }
}

/** The real game at the real camera distance, cropped around the walker and shown at 3× pixels: today, A, B, C. */
async function liveCompare(browser) {
  const CW = 200, CH = 150, K = 3, rows = [['walk', 'walking away (the usual view)'], ['stand', 'standing, facing you'], ['press', 'on lime circle 3: key press'], ['low-walk', 'quality = low (Chromebook)']];
  const cols = [['now-capsule', 'TODAY'], ...DESIGNS.map((d) => [`${d}-${NAME[d]}`, `${d.toUpperCase()} · ${NAME[d].toUpperCase()}`])];
  const cell = (c, r) => {
    const f = r === 'low-walk' ? `${c}-live-low-1366-walk.png` : `${c}-live-1366-${r}.png`, p = at[f]; if (!p) return '<td></td>';
    const x = Math.max(0, Math.min(1366 - CW, p[0] - CW / 2)), y = Math.max(0, Math.min(768 - CH, p[1] - CH / 2));
    return `<td><div style="width:${CW * K}px;height:${CH * K}px;overflow:hidden;border:4px solid #1f1a2e;border-radius:14px"><img src="file://${path.join(OUT, f)}" style="width:${1366 * K}px;margin:${-y * K}px 0 0 ${-x * K}px;image-rendering:pixelated;display:block"></div></td>`;
  };
  const html = `<body style="margin:0;background:#fff8f6;font:700 20px 'Arial Black',sans-serif;color:#1f1a2e;padding:18px"><div style="font-size:26px;color:#e8112d;margin:0 0 4px 6px">THE REAL LOT, REAL CAMERA DISTANCE (1366×768) — cropped around the walker, 3× pixels</div><table style="border-spacing:10px"><tr><th></th>${
    cols.map((c) => `<th>${c[1]}</th>`).join('')}</tr>${rows.map((r) => `<tr><th style="width:150px;font:700 15px sans-serif;text-align:right">${r[1]}</th>${cols.map((c) => cell(c[0], r[0])).join('')}</tr>`).join('')}</table></body>`;
  const tmp = path.join(OUT, '_live.html'); fs.writeFileSync(tmp, html);
  const page = await browser.newPage(null, { width: 200 + cols.length * (CW * K + 20), height: 100 });
  await page.goto(`file://${tmp}`); await sleep(500);
  await page.screenshot(path.join(OUT, 'compare-0-LIVE-game-distance.png'), { fullPage: true }); await page.close(); fs.unlinkSync(tmp); console.log('  compare-0-LIVE-game-distance.png');
}

/** One PNG of many PNGs (a contact sheet), for looking at a batch at once. */
async function sheet(browser, name, files, cols, cellW = 640) {
  const html = `<body style="margin:0;background:#1f1a2e;display:grid;grid-template-columns:repeat(${cols},${cellW}px);gap:6px;padding:6px;font:700 13px sans-serif;color:#fff">${
    files.map((f) => `<figure style="margin:0"><img src="file://${path.join(OUT, f)}" style="width:${cellW}px;display:block"><figcaption style="padding:3px 6px">${f}</figcaption></figure>`).join('')}</body>`;
  const tmp = path.join(OUT, `_${name}.html`); fs.writeFileSync(tmp, html);
  const rows = Math.ceil(files.length / cols), page = await browser.newPage(null, { width: cols * (cellW + 6) + 6, height: 100 });
  await page.goto(`file://${tmp}`); await sleep(400);
  await page.screenshot(path.join(OUT, `${name}.png`), { fullPage: true }); await page.close(); fs.unlinkSync(tmp); console.log(`  ${name}.png (${rows} rows)`);
}

const browser = await launch({ width: 1366, height: 768 });
try {
  fs.mkdirSync(OUT, { recursive: true });
  if (what === 'all' || what === 'lab' || what === 'compare') await lab(browser);
  if (what === 'all' || what === 'live') await live(browser);
  if (what === 'all' || what === 'sheet' || what === 'lab') {
    for (const d of DESIGNS) await sheet(browser, `contact-${d}`, fs.readdirSync(OUT).filter((f) => f.startsWith(`${d}-${NAME[d]}-`) && /-[1-6]-/.test(f)).sort(), 3);
  }
  if (what === 'all' || what === 'live') await liveCompare(browser);
  console.log(JSON.stringify(report, null, 1));
} finally { await browser.close(); }
