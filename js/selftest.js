// In-page self-test (index.html?profile=test#selftest). Drives the real game through window.__world and the
// real input path (keys.press → the same router a Makey Makey uses), then publishes
// window.__selftest = { done, ok, results: [{ name, ok, detail }], fps }.
// tools/test-world.mjs and tools/selftest.mjs run it headlessly; you can also open the URL and watch.
//
// The walk: title → crew picker → the Lot → walk onto a training pad (start-01: SCENE in 3D, BUILD in the
// runner overlay, PLAY at the counter with W A S D released to the activity, REMIX card, REFLECT in the runner)
// → the rest of Truck Stop Training → the secret knock → washer dive → the Junction → ride to Angle Park →
// walk into a portal ring → the Quest Runner overlay (world frozen, keys inside the frame) → complete → the
// Great Loop segment lights → every district loads → G menu, F hint → a frame-rate sanity check.

export async function run(W) {
  const results = [];
  const out = (window.__selftest = { done: false, ok: false, results, fps: null });
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (fn, ms = 8000, step = 50) => { const t0 = performance.now(); while (performance.now() - t0 < ms) { try { if (fn()) return true; } catch { /* keep waiting */ } await sleep(step); } try { return !!fn(); } catch { return false; } };
  const check = (name, ok, detail = '') => { results.push({ name, ok: !!ok, detail: String(detail) }); console.log(`[selftest] ${ok ? 'ok  ' : 'FAIL'} ${name} ${detail}`); };
  const S = () => W.state();
  const $ = (s) => document.querySelector(s);
  /** Stand 3.4 m down-screen of a station and hold ↑ (movement is screen-relative: ↑ walks up the screen). */
  const walkInto = async (id, ms = 1100) => {
    const st = W.stations().find((x) => x.id === id); if (!st) return false;
    W.place(st.pos[0], st.pos[1], st.pos[2] + 3.4, 0); await sleep(150);
    await W.press('up', ms); return true;
  };

  /** The Quest Runner inside the overlay: wait until it is ready on the right quest, then speak for it. */
  async function runnerFrame(id) {
    const ok = await until(() => { const f = W.overlayFrame(); return f && f.contentWindow && f.contentWindow.__ready === true && f.contentWindow.__runner; }, 15000);
    const f = W.overlayFrame();
    const st = ok && f.contentWindow.__runner.state ? f.contentWindow.__runner.state() : null;
    return { ok: !!(ok && st && st.id === id), st, src: f ? f.getAttribute('src') : '', send(msg) { f.contentWindow.Function('m', 'parent.postMessage(m, location.origin)')(msg); } };
  }

  /**
   * Drives a running in-world lesson to the end. BUILD and REFLECT really load the runner (beat=build /
   * beat=reflect) and are answered with the runner's own messages; PLAY is played by the activity's bot.
   */
  async function driveLesson(id, notes = {}) {
    await until(() => S().lesson, 6000);
    let played = false;
    const t0 = performance.now();
    while (performance.now() - t0 < 180000) {
      const s = S();
      if (!s.lesson) break;
      if (W.activity && W.activity.inst && W.activity.inst.state) notes.lastState = W.activity.inst.state;
      if (s.activity && !played && W.activity && W.activity.inst && W.activity.inst.bot) {
        played = true;
        if (notes.wasd) {   // W A S D belong to the activity: the avatar must not move
          const p0 = S().pos.join();
          for (const k of ['w', 'a', 's', 'd']) await W.press(k, 120);
          notes.wasdStill = S().pos.join() === p0;
        }
        W.activity.inst.bot();
      } else if (s.overlay && !s.overlayCard) {
        const beat = s.lesson.beat;
        const r = await runnerFrame(id);
        notes[beat] = r;
        if (beat === 'build') { r.send({ type: 'mmw:quest', id, event: 'beat', beat: 'build' }); r.send({ type: 'mmw:quest', id, event: 'close' }); }
        else {   // 'complete' saves at once but leaves the reward screen up; 'close' brings the child back
          r.send({ type: 'mmw:quest', id, event: 'complete', stars: 1 });
          await sleep(300);
          notes.savedBeforeClose = W.save.isDone(id); notes.stayedOpen = S().overlay;
          r.send({ type: 'mmw:quest', id, event: 'close' });
        }
        await until(() => !S().overlay, 6000);
      } else if (s.dialogue || (s.card && !(played && s.activity)) || s.overlay) { await sleep(120); W.advance(); }   // cards inside an activity are the bot's to answer
      await sleep(80);
    }
    await until(() => !S().lesson, 3000);
    return W.save.isDone(id);
  }

  try {
    // ---- 0. title → crew picker → the Lot ----
    await until(() => S().mode === 'title', 10000);
    check('title screen shows', S().mode === 'title' && !$('#title').hidden, $('#title h1').textContent.trim());
    const labels = () => [...document.querySelectorAll('#titleMenu .btn')].map((b) => b.textContent.trim());
    const navTo = async (text) => { for (let n = 0; n < 6; n++) { const on = document.querySelector('#titleMenu .btn.nav-on'); if (on && on.textContent.includes(text)) return true; await W.press('down'); await sleep(60); } return false; };
    check('title never says "Continue as" a crew nobody picked', !/Continue as/i.test($('#titleMenu').textContent) && /I have a code/i.test($('#titleMenu').textContent), labels().join(' | '));
    await navTo('Start'); await W.press('space'); await sleep(150);
    check('crew picker: "Start" shows your crew', /You are/.test($('#titleMenu').textContent), labels().join(' | '));
    const face0 = W.save.current().avatar;
    await navTo('Different face'); await W.press('space'); await sleep(150);
    check('crew picker: "Different face" changes the avatar', W.save.current().avatar !== face0, `${face0} → ${W.save.current().avatar}`);
    await navTo('Start'); await W.press('space');
    const entered = await until(() => S().mode === 'world' && S().world === 'lot', 10000);
    check('Start! enters the Lot', entered, `${S().mode} ${S().world}`);
    check('HUD crew chip names the crew', ($('#crew').textContent || '').includes(W.save.current().name), $('#crew').textContent);
    await until(() => !S().dialogue, 3000);
    check('a goal line says where to go', /circle 1/i.test($('#goal').textContent) && !$('#goal').hidden, $('#goal').textContent);

    // ---- 1. walking + sparks ----
    // the Lot keeps every station where the night Lot had it (lessons, bots and warps rely on these)
    { const want = { 'start-01': [-4.2, 0, 1.7], 'start-02': [-2.9, 0, 1.7], 'start-03': [-1.6, 0, 1.7], 'start-04': [-0.3, 0, 1.7], 'start-05': [1, 0, 1.7], 'start-06': [2.4, 0.5, -1.75] };
      const got = W.stations().filter((x) => want[x.id]);
      check('Lot stations stand where they always stood', got.length === 6 && got.every((x) => x.pos.every((v, i) => Math.abs(v - want[x.id][i]) < 1e-6)), got.map((x) => `${x.id}@${x.pos.map((v) => Math.round(v * 100) / 100)}`).join(' ')); }
    W.place(0, 0, 12, 0); await sleep(100);
    const z0 = S().pos[2], cam0 = S().cam;
    await W.press('up', 900); await sleep(150);
    check('walk up the screen with ↑', S().pos[2] < z0 - 2, `z ${z0} → ${S().pos[2]}`);
    { const p0 = S().pos; await W.press('left', 600); await sleep(120); const p1 = S().pos;
      check('walk left with ← (screen-relative, no turning)', p1[0] < p0[0] - 1.5 && Math.abs(p1[2] - p0[2]) < 0.4, `${p0} → ${p1}`);
      check('the avatar faces where it walks', Math.abs(S().yaw - Math.PI / 2) < 0.35, `yaw ${S().yaw}`);
      check('no key turns the camera', S().cam === cam0, `${cam0} → ${S().cam}`); }
    { const p0 = S().pos; await W.press('d', 500); await sleep(120); const p1 = S().pos; await W.press('s', 400); await sleep(120); const p2 = S().pos;
      check('W A S D mirror the arrows (D right, S down)', p1[0] > p0[0] + 1.2 && p2[2] > p1[2] + 0.9, `${p0} → ${p1} → ${p2}`); }
    { // Easier controls: Tap to latch keeps walking after a tap; a second tap stops. Easier input: a tap walks a stride.
      const { a11y } = await import('./game/a11y.js');
      const was = { latch: a11y.get('latch'), easyInput: a11y.get('easyInput') };
      W.place(0, 0, 12, 0); a11y.set('latch', true); await sleep(100);
      await W.press('right', 60); await sleep(700); const pA = S().pos;
      await W.press('right', 60); await sleep(300); const pB = S().pos; await sleep(300); const pC = S().pos;
      check('Tap to latch: one tap keeps walking, a second tap stops', pA[0] > 2 && Math.abs(pC[0] - pB[0]) < 0.15, `x ${pA[0]} · stopped ${pB[0]} → ${pC[0]}`);
      a11y.set('latch', false); a11y.set('easyInput', true); W.place(0, 0, 12, 0); await sleep(100);
      await W.press('down', 60); await sleep(600);
      check('Easier input: a short tap walks a full stride', S().pos[2] > 13.4, `z 12 → ${S().pos[2]}`);
      a11y.set('latch', was.latch); a11y.set('easyInput', was.easyInput);
    }
    const before = S().sparks; W.place(-12, 0, 8, 0); await sleep(300);
    check('collect a spark', S().sparks === before + 1, `${before} → ${S().sparks}`);

    // ---- 2. walk onto the first training pad ----
    const st1 = W.stations().find((s) => s.id === 'start-01');
    check('start-01 pad is the pulsing next lesson', st1 && st1.kind === 'pad' && st1.next, JSON.stringify(st1 && { kind: st1.kind, state: st1.state, next: st1.next }));
    // QA #2: the avatar stopped half on the ring after coming in at an angle (-3.3, 2.3): that must start it too
    W.place(st1.pos[0] + 0.3, 0, st1.pos[2] + 0.6, -0.4); await sleep(150);
    const onPad = await until(() => S().lesson && S().lesson.id === 'start-01', 4000);
    check('standing half on pad 1 (entered at an angle) starts the lesson', onPad, JSON.stringify(S().lesson));
    const notes = { wasd: true };
    const ok1 = await driveLesson('start-01', notes);
    check('BUILD opens the Quest Runner overlay (beat=build)', notes.build && notes.build.ok && /beat=build/.test(notes.build.src), notes.build && notes.build.src);
    check('PLAY: W A S D do not move the avatar during an activity', notes.wasdStill === true);
    check('REFLECT opens the Quest Runner overlay (beat=reflect)', notes.reflect && notes.reflect.ok && /beat=reflect/.test(notes.reflect.src), notes.reflect && notes.reflect.src);
    check(`training start-01 (${W.QX.title('start-01')}) saved`, ok1);
    check("REFLECT 'complete' saves at once and keeps the runner's reward screen open", notes.savedBeforeClose && notes.stayedOpen);
    await sleep(200);
    const st2 = W.stations().find((s) => s.id === 'start-02');
    check('after start-01 the start-02 pad pulses next', st2 && st2.next, JSON.stringify(W.stations().map((s) => `${s.id}:${s.state}${s.next ? '*' : ''}`)));

    // ---- 3. the rest of Truck Stop Training (bots play the activities through the real input path) ----
    for (const id of ['start-02', 'start-03', 'start-04', 'start-05']) {
      const p = W.openQuest(id);
      const ok = await driveLesson(id); await p;
      check(`training ${id} (${W.QX.title(id)})`, ok);
    }
    // QA #5: walk straight in through the truck's door onto circle 6
    W.place(2.45, 0, 3.2, 0); await sleep(200);
    await W.press('up', 1800);
    const onKnock = await until(() => S().lesson && S().lesson.id === 'start-06', 4000);
    check('walking in the truck door reaches the knock pad', onKnock, `pos ${S().pos}`);
    { const knock = await driveLesson('start-06'); check('secret knock (start-06)', knock); }

    // ---- 4. washer → slide → Junction ----
    W.place(1.0, 0.5, -2.2, Math.PI * 0.2); await sleep(300);
    W.dive();
    const slid = await until(() => S().world === 'junction' && S().mode === 'world', 12000);
    check('washer dive + slide ride → Junction', slid, S().world);
    await sleep(700);
    check('the Junction says which gate to take next', /Take the ANGLE PARK gate/i.test($('#goal').textContent), $('#goal').textContent);

    // ---- 5. ride to Angle Park, walk into the first portal ring ----
    await W.travel('anglepark', 'junction');
    const rode = await until(() => S().world === 'anglepark' && S().mode === 'world', 10000);
    check('gate ride → Angle Park', rode, S().world);
    const fake = !W.QX.exists('math-01');
    if (fake) W.QX.index.quests['math-01'] = { id: 'math-01', title: 'Test Quest', pathway: 'math', order: 1 };
    await W.warp('anglepark', 's1'); await sleep(300);
    const portal = W.stations().find((s) => s.id === 'math-01');
    check('math-01 is a portal ring and pulses next', portal && portal.kind === 'portal' && portal.next, JSON.stringify(portal && { kind: portal.kind, state: portal.state, next: portal.next }));
    await walkInto('math-01');
    const opened = await until(() => S().overlay, 6000);
    check('walking into the ring opens the lesson overlay', opened, JSON.stringify(S().lesson));
    const r = await runnerFrame('math-01');
    check('the overlay runs the Quest Runner for math-01', r.ok, `${r.src} · ${JSON.stringify(r.st)}`);
    const pos0 = S().pos.join();
    for (const k of ['w', 'a', 's', 'd', 'up']) await W.press(k, 120);
    check('the world is frozen while the overlay is open', S().pos.join() === pos0 && S().mode === 'lesson');
    check('the runner gets ?profile=test (shares the in-memory test save)', /profile=test/.test(r.src) && (() => { try { return W.overlayFrame().contentWindow.__mmwTestSave === undefined && window.__mmwTestSave === W.save; } catch { return false; } })(), r.src);
    r.send({ type: 'mmw:quest', id: 'math-01', event: 'complete', stars: 2 });
    await sleep(400);
    check("runner 'complete' saves at once and the loop segment lights", W.save.isDone('math-01') && W.loopState(0) === 2, `state ${W.loopState(0)}`);
    check('…while the overlay stays open on the reward screen', S().overlay && S().lesson);
    r.send({ type: 'mmw:quest', id: 'math-01', event: 'close' });
    const closed = await until(() => !S().overlay && !S().lesson, 8000);
    check("runner 'close' hands back the world", closed && S().mode === 'world', S().mode);
    check('lesson complete → saved', W.save.isDone('math-01'));
    const lit = await until(() => document.querySelector('.ring[data-p="math"] span').textContent === '1/10', 3000);
    check('HUD loop ring shows 1/10', lit, document.querySelector('.ring[data-p="math"] span').textContent);
    check('Great Loop segment 1 lit in Angle Park', await until(() => W.loopState(0) === 2, 2000), `state ${W.loopState(0)}`);
    if (fake) delete W.QX.index.quests['math-01'];

    // ---- 5b. the next rings: math-02 here (its game is still being built: the world must not mind) ----
    { const m2 = W.stations().find((s) => s.id === 'math-02'); check('math-02 portal ring stands in Angle Park', m2 && m2.kind === 'portal' && m2.state !== 'missing', JSON.stringify(m2 && { kind: m2.kind, state: m2.state, next: m2.next })); }

    // ---- 5c. Story Harbor: walk onto the ela-02 pad, Plot Mountain end to end ----
    W.save.completeQuest('ela-01', { stars: 1 });
    await W.warp('storyharbor', 's2'); await sleep(400);
    const e2 = W.stations().find((s) => s.id === 'ela-02');
    check('ela-02 is a floor pad and pulses next in Story Harbor', e2 && e2.kind === 'pad' && e2.next, JSON.stringify(e2 && { kind: e2.kind, state: e2.state, next: e2.next }));
    await walkInto('ela-02');
    const onE2 = await until(() => S().lesson && S().lesson.id === 'ela-02', 4000);
    check('stepping on the ela-02 pad starts Plot Mountain', onE2, JSON.stringify(S().lesson));
    const n2 = {};
    const okE2 = await driveLesson('ela-02', n2);
    check('Plot Mountain: BUILD and REFLECT in the runner overlay', n2.build && n2.build.ok && n2.reflect && n2.reflect.ok, `${n2.build && n2.build.src} · ${n2.reflect && n2.reflect.src}`);
    check('Plot Mountain: pages placed, proof found, five lanterns lit on the retell', n2.lastState && n2.lastState.pinned >= 13 && n2.lastState.proofFound === 3 && n2.lastState.lanterns.every((x) => x > 0), JSON.stringify(n2.lastState));
    check('ela-02 (Plot Mountain) saved', okE2);
    check('Story Harbor loop segment 2 lit', await until(() => W.loopState(1) === 2, 2000), `state ${W.loopState(1)}`);

    // ---- 5c2. Story Harbor: the ela-04 pad, Two Sides of the Story end to end ----
    for (const id of ['ela-03']) W.save.completeQuest(id, { stars: 1 });
    await W.warp('storyharbor', 's4'); await sleep(400);
    const e4 = W.stations().find((x) => x.id === 'ela-04');
    check('ela-04 is a floor pad and pulses next', e4 && e4.kind === 'pad' && e4.next, JSON.stringify(e4 && { kind: e4.kind, state: e4.state, next: e4.next }));
    await walkInto('ela-04');
    check('stepping on the ela-04 pad starts Two Sides of the Story', await until(() => S().lesson && S().lesson.id === 'ela-04', 4000), JSON.stringify(S().lesson));
    const n4 = {};
    const okE4 = await driveLesson('ela-04', n4);
    check('Two Sides: all six levels played, a narrator chosen', n4.lastState && n4.lastState.done && n4.lastState.narrator, JSON.stringify(n4.lastState));
    check('ela-04 saved, Story Harbor segment 4 lit', okE4 && await until(() => W.loopState(3) === 2, 2000), `state ${W.loopState(3)}`);

    // ---- 5d. Spark Works: rings 01-03 in order, then walk into the 03 ring end to end ----
    for (const id of ['sci-01', 'sci-02']) W.save.completeQuest(id, { stars: 1 });
    await W.warp('sparkworks', 's3'); await sleep(400);
    const sci = W.stations().filter((x) => /^sci-0[123]$/.test(x.id)).map((x) => `${x.id}:${x.kind}:${x.state}${x.next ? '*' : ''}`).join(' ');
    check('Spark Works rings 01-03: done, done, next', sci === 'sci-01:portal:done sci-02:portal:done sci-03:portal:open*', sci);
    { const s4 = W.stations().find((x) => x.id === 'sci-04'); check('sci-04 portal ring stands (locked until sci-03)', s4 && s4.kind === 'portal' && s4.state === 'locked', JSON.stringify(s4 && { kind: s4.kind, state: s4.state })); }
    check('Spark Works loop segments 1-2 lit, 3 waiting', W.loopState(0) === 2 && W.loopState(1) === 2 && W.loopState(2) === 1, [0, 1, 2].map((i) => W.loopState(i)).join(','));
    await walkInto('sci-03');
    await until(() => S().overlay, 6000);
    const r3 = await runnerFrame('sci-03');
    check('walking into the sci-03 ring opens the runner on sci-03', r3.ok, `${r3.src} · ${JSON.stringify(r3.st)}`);
    r3.send({ type: 'mmw:quest', id: 'sci-03', event: 'complete', stars: 1 });
    await sleep(400);
    check('sci-03 complete → saved, segment 3 lit', W.save.isDone('sci-03') && W.loopState(2) === 2, `state ${W.loopState(2)}`);
    r3.send({ type: 'mmw:quest', id: 'sci-03', event: 'close' });
    check('…and back in Spark Works', await until(() => !S().overlay && S().mode === 'world', 6000), S().mode);
    { await W.warp('anglepark', 's1'); await sleep(300); const ap = W.stations().filter((x) => /^math-0[1234]$/.test(x.id)).map((x) => `${x.id}:${x.kind}:${x.state}`).join(' ');
      check('Angle Park rings 01-04 are portals in order', /^math-01:portal:done math-02:portal:open math-03:portal:locked( math-04:portal:locked)?$/.test(ap) && W.stations().some((x) => x.id === 'math-04' && x.kind === 'portal' && x.state === 'locked'), ap); }

    // ---- 5e. Angle Park: the math-05 pad, The Fraction Rail at the grind rail end to end ----
    {
      const q5 = await W.QX.load('math-05');
      const core = await import('./world/activities/railhop-core.js');
      const rules = q5 && q5.play ? core.selfTest(q5.play.config) : [{ name: 'math-05 loads', ok: false }];
      const bad = rules.filter((r) => !r.ok);
      check(`Fraction Rail content passes its rules (${rules.length} checks)`, !bad.length, bad.map((r) => `${r.name} ${r.detail}`).join(' · '));
      for (const id of ['math-02', 'math-03', 'math-04']) W.save.completeQuest(id, { stars: 1 });
      await W.warp('anglepark', 's5'); await sleep(400);
      const m5 = W.stations().find((x) => x.id === 'math-05');
      check('math-05 is a floor pad and pulses next in Angle Park', m5 && m5.kind === 'pad' && m5.next, JSON.stringify(m5 && { kind: m5.kind, state: m5.state, next: m5.next }));
      await walkInto('math-05');
      check('stepping on the math-05 pad starts The Fraction Rail', await until(() => S().lesson && S().lesson.id === 'math-05', 4000), JSON.stringify(S().lesson));
      const n5 = {};
      const t5 = performance.now();
      const ok5 = await driveLesson('math-05', n5);
      const s5 = n5.lastState || {};
      check('Fraction Rail: BUILD and REFLECT in the runner overlay', n5.build && n5.build.ok && n5.reflect && n5.reflect.ok, `${n5.build && n5.build.src} · ${n5.reflect && n5.reflect.src}`);
      check('Fraction Rail: six levels, the long rail lit, lamps past 1 lit', s5.done && s5.finale && s5.litTotal >= 20, `${JSON.stringify(s5)} in ${Math.round((performance.now() - t5) / 1000)} s`);
      check('Fraction Rail remix: three lamps hung, lit by the partner, saved in myLamps', s5.remix === 'done' && (W.save.store('math-05').get('myLamps', []) || []).length >= 1, JSON.stringify(W.save.store('math-05').get('myLamps', null)));
      check('math-05 (The Fraction Rail) saved, Angle Park segment 5 lit', ok5 && await until(() => W.loopState(4) === 2, 2000), `state ${W.loopState(4)}`);
    }

    // ---- 6. every world builds and is reachable ----
    for (const id of ['lot', 'junction', 'anglepark', 'storyharbor', 'sparkworks']) {
      await W.warp(id); await sleep(250);
      check(`world ${id} loads`, S().world === id && S().mode === 'world');
    }
    { const s2 = W.stations().find((s) => s.id === 'sci-02'); check('sci-02 portal ring stands in Spark Works', s2 && s2.kind === 'portal' && s2.state !== 'missing', JSON.stringify(s2 && { kind: s2.kind, state: s2.state })); }
    // ---- 7. menu with G, hint with F ----
    await W.press('g'); await sleep(150);
    check('G opens the menu', S().menu);
    await W.press('g'); await sleep(150);
    check('G closes the menu', !S().menu);
    await W.press('f'); await sleep(150);
    check('F gives a hint', $('#toast').textContent.includes('Static'));

    // ---- 7a. the round mute key in the header band: always visible, one setting with Settings → Mute ----
    { const mk = $('#mute'), mset = () => !!(W.audio() && W.audio().settings.muted), was = mset();
      const r = mk && mk.getBoundingClientRect(), hit = r && document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      check('Header band has a round mute key: a visible button, tab-reachable, clickable, no words', !!mk && mk.tagName === 'BUTTON' && r.width > 30 && r.height > 30 && (hit === mk || mk.contains(hit)) && mk.tabIndex >= 0 && !mk.textContent.trim(), mk && JSON.stringify(r));
      mk.click(); await sleep(150);
      check('Mute key flips the shared mute setting and shows it (pressed, "Sound is off")', mset() === !was && mk.getAttribute('aria-pressed') === String(!was), `muted=${mset()}`);
      await W.press('g'); await sleep(150); document.querySelector('#settings [data-act=more]').click(); await sleep(150);
      { const row = document.querySelector('#settings [data-act="snd:muted:flip"]');
        check('Settings → Mute row agrees with the header mute key', !!row && row.getAttribute('aria-pressed') === String(mset()), row && row.getAttribute('aria-pressed')); }
      await W.press('g'); await sleep(150);
      if (S().menu) { await W.press('g'); await sleep(150); }
      mk.click(); await sleep(150);
      check('Mute key flips it back; the header and the setting stay in sync', mset() === was && mk.getAttribute('aria-pressed') === String(was), `muted=${mset()}`); }

    // ---- 7b. save code in the world: G → My save code, then a fresh crew → G → Enter a save code ----
    const code0 = W.save.shortCode(), name0 = W.save.current().name;
    await W.press('g'); await sleep(150);
    // docs/design/12: page one is only KEEP PLAYING, the places, QUEST BOARD and one quiet SETTINGS row
    check('G menu opens on "Keep playing"', /Keep playing/.test((document.querySelector('#settings .nav-on') || {}).textContent || ''), (document.querySelector('#settings .nav-on') || {}).textContent);
    { const acts = [...document.querySelectorAll('#settings [data-nav]')].map((b) => b.dataset.act || b.dataset.set);
      check('G menu page one: Keep playing, places, Quest board, Settings and nothing else', acts[0] === 'close' && acts.includes('board') && acts[acts.length - 1] === 'more' && acts.every((a) => a === 'close' || a === 'board' || a === 'more' || a.startsWith('go:')) && !/Tap to latch|Mute|save code/i.test($('#settings').textContent), acts.join(' ')); }
    document.querySelector('#settings [data-act=more]').click(); await sleep(150);
    check('Settings page: "Back" is focused and leads back to page one', /Back/.test((document.querySelector('#settings .nav-on') || {}).textContent || ''), (document.querySelector('#settings .nav-on') || {}).textContent);
    // docs/design/12, round two: SETTINGS is the short list (sound, mute, read aloud, slower, tap to latch) + one MORE row
    { const acts = [...document.querySelectorAll('#settings [data-nav]')].map((b) => b.dataset.act || b.dataset.set);
      check('G menu → Settings is the short list: Back, Sound, Mute, Read aloud, Slower, Tap to latch, More', acts.join(' ') === 'back vol- vol+ snd:muted:flip readAloud slower latch all', acts.join(' ')); }
    document.querySelector('#settings [data-act=all]').click(); await sleep(150);
    check('Settings → More keeps the rest (Less motion, Easier input, Quality, Music, Quiet classroom, crew and codes)', ['Less motion', 'Easier input', 'Quality', 'Music', 'Quiet classroom', 'Fewer sounds', 'Switch crew', 'My save code', 'Enter a code'].every((t) => $('#settings').textContent.includes(t)) && !/Mute/.test($('#settings').textContent), $('#settings').textContent.replace(/\s+/g, ' ').slice(0, 200));
    document.querySelector('#settings [data-act=back]').click(); await sleep(150);
    check('More → Back returns to Settings with MORE focused', $('#settings').dataset.page === 'more' && (document.querySelector('#settings .nav-on') || {}).dataset?.act === 'all', $('#settings').dataset.page);
    document.querySelector('#settings [data-act=all]').click(); await sleep(150);
    document.querySelector('#settings [data-act=mycode]').click(); await sleep(200);
    check('G → "My save code" shows the code', ($('#card .cc-code') || {}).textContent === code0.replace(/-/g, ''), code0);
    W.advance(); await sleep(150);
    W.save.create(); await sleep(50);
    await W.press('g'); await sleep(150);
    document.querySelector('#settings [data-act=more]').click(); await sleep(150);
    document.querySelector('#settings [data-act=all]').click(); await sleep(150);
    document.querySelector('#settings [data-act=entercode]').click(); await sleep(200);
    for (const ch of code0.replace(/-/g, '')) { document.querySelector(`.codepad [data-ch="${ch}"]`).click(); }
    document.querySelector('.codepad [data-act=ok]').click(); await sleep(300);
    check('G → "Enter a save code" brings the crew back (keys-only keypad)', W.save.current().name === name0 && document.querySelector('.codepad').hidden, `${W.save.current().name} vs ${name0}`);

    // ---- 8. frame-rate sanity (rAF frames in 1.5 s in the Junction) ----
    await W.warp('junction'); await sleep(400);
    const fps = await new Promise((res) => { let n = 0; const t0 = performance.now(); const f = () => { n++; if (performance.now() - t0 < 1500) requestAnimationFrame(f); else res(Math.round(n / ((performance.now() - t0) / 1000))); }; requestAnimationFrame(f); });
    out.fps = { tier: S().quality, fps, calls: W.stats().calls };
    check(`frame rate on ${S().quality} tier`, fps >= 24, `${fps} fps, ${W.stats().calls} draw calls`);
    if (S().quality === 'low') check('low tier stays under 100 draw calls', W.stats().calls <= 100, W.stats().calls);
  } catch (e) {
    check('selftest threw', false, e && e.stack || e);
  }
  out.ok = results.every((r) => r.ok);
  out.done = true;
  console.log(`[selftest] ${out.ok ? 'PASS' : 'FAIL'} ${results.filter((r) => r.ok).length}/${results.length}`);
}
