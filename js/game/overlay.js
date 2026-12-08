// Hosts lesson pages (the Quest Runner) in a full-viewport iframe over the frozen world (Engine Notes §9.5).
//  - Focus hand-off: the frame gets keyboard focus on load (a Makey Makey types into whatever has focus);
//    on close the frame is blurred and blanked and the world canvas takes focus back.
//  - Key relay: Esc inside the frame closes it (same-origin, so we can listen on the frame's window).
//    Never required: the big "Back to the world" button always works with a click.
//  - Messages: { type: 'mmw:quest', id, event: 'beat'|'complete'|'close'|'crew', beat?, stars?, profile? }, accepted only from
//    ('complete' saves through onComplete but keeps the overlay open for the reward screen),
//    this frame's window and this origin.
//  - Race guard: a close during an async open cancels the open (no invisible page loading behind the world).
//  - If the Quest Runner page is not there yet, a minimal placeholder card stands in for it.

const RUNNER = 'quest/index.html';
let runnerProbe = null;   // Promise<boolean>, asked once per page

export function runnerAvailable() {
  if (!runnerProbe) runnerProbe = fetch(RUNNER, { method: 'HEAD', cache: 'no-store' }).then((r) => r.ok, () => false);
  return runnerProbe;
}

export class Overlay {
  constructor(root, { onOpen, onClose, onCrew, onComplete, canvas, query = '' } = {}) {
    this.root = root; this.onOpenCb = onOpen; this.onCloseCb = onClose; this.onCrewCb = onCrew; this.onCompleteCb = onComplete; this.canvas = canvas;
    this.query = query;   // extra runner URL params, e.g. '&profile=test'
    // A slim strip above the runner (which has its own red header with the lesson title): only the way back.
    root.innerHTML = `<div class="ov-bar"><span class="ov-title" aria-hidden="true"></span><button class="ov-back" data-nav>⟵ Back to the world</button></div>
      <iframe class="ov-frame" title="Lesson" referrerpolicy="same-origin"></iframe><div class="ov-card" hidden></div>`;
    this.frame = root.querySelector('iframe'); this.card = root.querySelector('.ov-card');
    this.titleEl = root.querySelector('.ov-title');
    root.querySelector('.ov-back').addEventListener('click', () => this.close('back'));
    this.token = 0; this.current = null; this.isOpen = false;
    addEventListener('message', (e) => this.onMessage(e));
    this.frame.addEventListener('load', () => this.onFrameLoad());
  }

  /**
   * open({ id, beat, title, color, placeholder }) → Promise<{ completed, closedBy, beats }>
   * placeholder: { heading, body (html), doneLabel } used when the runner page is missing.
   */
  async open({ id, beat = null, title = '', color = '#ffbf00', placeholder = null, url = null }) {
    if (this.isOpen) this.close('replaced');
    const token = ++this.token;
    this.isOpen = true;
    this.current = { id, beat, completed: false, beats: [], resolve: null };
    const done = new Promise((r) => { this.current.resolve = r; });
    this.root.style.setProperty('--c', color);
    this.titleEl.textContent = title;
    this.root.hidden = false; this.root.classList.add('open');
    if (this.onOpenCb) this.onOpenCb();
    const ok = url ? true : await runnerAvailable();
    if (token !== this.token) return done;        // closed (or replaced) while we were checking
    if (ok) {
      this.card.hidden = true; this.frame.hidden = false;
      this.frame.src = url || `${RUNNER}?id=${encodeURIComponent(id)}${beat ? `&beat=${beat}` : ''}${this.query}`;
    } else this.showPlaceholder(placeholder || { heading: title, body: '<p>This page is still being built.</p>' });
    return done;
  }

  showPlaceholder({ heading, body, doneLabel = 'I did it ✓' }) {
    this.frame.hidden = true; this.frame.removeAttribute('src');
    this.card.hidden = false;
    this.card.innerHTML = `<h2>${heading}</h2><div class="body">${body}</div><div class="btns"><button class="btn big" data-nav data-v="done">${doneLabel}</button><button class="btn" data-nav data-v="back">Back to the world</button></div>`;
    this.card.querySelector('[data-v=done]').addEventListener('click', () => { this.markComplete(); this.close('done'); });
    this.card.querySelector('[data-v=back]').addEventListener('click', () => this.close('back'));
    this.cardIndex = 0; this.focusCard(0);
  }

  focusCard(i) {
    const bs = [...this.card.querySelectorAll('button')]; if (!bs.length) return;
    this.cardIndex = (i + bs.length) % bs.length;
    bs.forEach((b, k) => b.classList.toggle('nav-on', k === this.cardIndex)); bs[this.cardIndex].focus({ preventScroll: true });
  }

  /** Keys that reach the HOST page while open (placeholder card, or the bar has focus). */
  key(name) {
    if (!this.isOpen) return false;
    if (!this.card.hidden) {
      if (['up', 'left', 'w', 'a'].includes(name)) this.focusCard(this.cardIndex - 1);
      else if (['down', 'right', 's', 'd'].includes(name)) this.focusCard(this.cardIndex + 1);
      else if (name === 'space' || name === 'click') this.card.querySelectorAll('button')[this.cardIndex]?.click();
    }
    return true;
  }

  onFrameLoad() {
    if (!this.isOpen || this.frame.hidden || !this.frame.src) return;
    try {
      const w = this.frame.contentWindow;
      w.focus();
      w.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); this.close('esc'); } });
    } catch { /* not same-origin: nothing to relay */ }
  }

  onMessage(e) {
    if (!this.isOpen || e.origin !== location.origin || e.source !== this.frame.contentWindow) return;
    const d = e.data;
    if (!d || d.type !== 'mmw:quest' || (this.current && d.id && d.id !== this.current.id)) return;
    if (d.event === 'beat' && d.beat) this.current.beats.push(d.beat);
    else if (d.event === 'complete') {
      // The lesson is done: the world saves it and lights the loop right away, but the overlay stays open so the
      // child can read the runner's reward and save-code screen. 'close' or "Back to the world" returns.
      const first = !this.current.completed;
      this.markComplete(d.stars);
      this.root.classList.add('is-complete');
      if (first && this.onCompleteCb) try { this.onCompleteCb({ id: this.current.id, stars: d.stars, beat: this.current.beat }); } catch (err) { console.error(err); }
    } else if (d.event === 'crew') {
      // A save code was restored inside the runner: the crew (and its progress) changed under the world.
      if (this.onCrewCb) try { this.onCrewCb(d); } catch (err) { console.error(err); }
    } else if (d.event === 'close') this.close('runner');
  }

  markComplete(stars) { if (this.current) { this.current.completed = true; this.current.stars = stars; } }

  close(by = 'back') {
    if (!this.isOpen) return;
    this.token++;
    const cur = this.current;
    this.isOpen = false; this.current = null;
    try { this.frame.contentWindow && this.frame.contentWindow.blur(); } catch { /* ignore */ }
    this.frame.removeAttribute('src'); this.frame.src = 'about:blank';
    this.root.classList.remove('open', 'is-complete'); this.root.hidden = true; this.card.hidden = true;
    if (this.canvas) this.canvas.focus({ preventScroll: true });
    if (this.onCloseCb) this.onCloseCb();
    if (cur && cur.resolve) cur.resolve({ completed: cur.completed, stars: cur.stars, closedBy: by, beats: cur.beats });
  }
}
