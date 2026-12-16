// Tests for the demo's frame on the website's home page, site/js/site.js: the frame covers the window
// while the demo's settings are open in a small window or under a finger, by the button or by a
// press and hold, goes back as they close, and stays where it is in a desktop's window. A window that
// narrows with them open is covered then, the page behind the frame is inert while it covers, and
// focus goes into the frame and, after the button, back to it.
// site.js runs in a sandbox with small stand-ins for the document, the frame and its own page.
// Run with: node --test 'tests/site/**/*.test.mjs'
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { ROOT } from '../../site/build.mjs';

const SITE = fs.readFileSync(path.join(ROOT, 'site/js/site.js'), 'utf8');
const CSS = fs.readFileSync(path.join(ROOT, 'site/css/site.css'), 'utf8');

/* A page of elements as site.js reads them: a parent, children, classes, attributes and a focus that
   is logged. */
function element(id, kids = [], log = []) {
  const classes = new Set(), attrs = new Set(), listeners = {};
  const el = { id, classes, attrs, style: {}, clientWidth: 346, children: kids, parentNode: null,
    classList: { contains: c => classes.has(c), toggle(c, on) { if (on) classes.add(c); else classes.delete(c); } },
    hasAttribute: a => attrs.has(a), setAttribute(a) { attrs.add(a); }, removeAttribute(a) { attrs.delete(a); },
    addEventListener(t, f) { (listeners[t] = listeners[t] || []).push(f); }, fire(t) { for (const f of listeners[t] || []) f({ type: t }); },
    focus() { log.push(id); } };
  for (const k of kids) k.parentNode = el;
  return el;
}
/* The window's media, as a query is read: the three limits of the cramped window's, the width and the
   height as the window is, and a finger. A list of the queries' listeners is kept to say when one changes. */
function media(win) {
  const lists = [];
  const test = q => q.split(', ').some(p => {
    const m = /^\((max-width|max-height|pointer): (\w+?)(?:px)?\)$/.exec(p);
    return m[1] === 'pointer' ? (m[2] === 'coarse') === win.coarse : win[m[1] === 'max-width' ? 'width' : 'height'] <= +m[2];
  });
  return { matchMedia(q) {
    const list = { media: q, listeners: [], last: test(q), get matches() { return test(q); } };
    const on = f => list.listeners.push(f);
    if (win.legacy) list.addListener = on; else list.addEventListener = (t, f) => { if (t === 'change') on(f); };
    lists.push(list);
    return list;
  },
  resize() { for (const l of lists) { const now = test(l.media); if (now !== l.last) { l.last = now; for (const f of l.listeners) f({ matches: now, media: l.media }); } } } };
}
/* The home page with the demo's frame in it, the window of the size given: { width, height, coarse }.
   The page is a nav, the tablet round the screen with the frame, the buttons, a footer and an aside, so
   what is inert while the frame covers can be told. load() gives the frame's page anew, its settings
   closed, and open(v) opens or closes them. size(w, h) moves the window. */
function home(win, seen = {}) {
  const log = [], hold = {};
  const mk = (id, kids) => (hold[id] = element(id, kids, log));
  const frame = mk('demoframe'), screen = mk('screen', [frame, mk('cable'), mk('torch')]);
  mk('b-full'); mk('b-set'); mk('b-dev');
  const body = mk('body', [mk('nav'), mk('wrap', [mk('tablet', [screen]), mk('buttons', [hold['b-full'], hold['b-set'], hold['b-dev']]), mk('footer')]), mk('aside')]);
  for (const id of Object.keys(hold)) if (seen[id]) seen[id](hold[id]);
  const root = element('html'), watched = new Set(), m = media(win);
  let kws;
  const page = () => { kws = { hidden: true }; frame.contentDocument = { getElementById: id => (id === 'kws' ? kws : null) }; };
  frame.contentWindow = { location: { hash: '#demo=1&bar=0' }, addEventListener() {} };
  page();
  const ctx = { document: { documentElement: root, body, getElementById: id => hold[id] || null }, addEventListener() {}, matchMedia: m.matchMedia,
    MutationObserver: class { constructor(f) { this.f = f; } observe(el) { this.el = el; watched.add(this); } disconnect() { watched.delete(this); } } };
  ctx.window = ctx;
  vm.runInNewContext(SITE, ctx, { filename: 'site.js' });
  const names = () => Object.keys(hold).filter(id => hold[id].attrs.has('inert'));
  return { state: () => [frame.classes.has('over'), root.classes.has('covered')], press: id => hold[id].fire('click'), hash: () => frame.contentWindow.location.hash,
    open(v) { kws.hidden = !v; for (const w of watched) if (w.el === kws) w.f(); }, load() { page(); frame.fire('load'); },
    size(w, h) { win.width = w; win.height = h; m.resize(); }, inert: names, log, hold,
    unreachable() { Object.defineProperty(frame, 'contentDocument', { get() { throw new Error('cross-origin'); } }); frame.fire('load'); } };
}
const DESKTOP = () => ({ width: 1280, height: 800, coarse: false });

test('in a small window the frame covers it while the settings are open, however they were opened, and goes back as they close', () => {
  for (const byButton of [true, false]) {
    const h = home({ width: 390, height: 844, coarse: true });
    assert.deepEqual(h.state(), [false, false]);
    if (byButton) {
      h.press('b-set');
      assert.equal(h.hash(), 'demo=1&bar=0&set=knight');
      assert.deepEqual(h.state(), [false, false], 'not before the settings are open');
    }
    // a press and hold on the demo opens them with no press of the button
    h.open(true);
    assert.deepEqual(h.state(), [true, true], byButton ? 'the button' : 'a press and hold');
    h.open(false);
    assert.deepEqual(h.state(), [false, false]);
    // the page reloads as its settings close after a change, and the new page's are watched
    h.open(true); h.load();
    assert.deepEqual(h.state(), [false, false]);
    h.open(true);
    assert.deepEqual(h.state(), [true, true]);
  }
});

test('in a desktop\'s window the settings open in the frame, which stays where it is', () => {
  const h = home(DESKTOP());
  h.press('b-set'); h.open(true);
  assert.deepEqual(h.state(), [false, false]);
  assert.deepEqual(h.inert(), []);
});

test('each limit of the cramped window, at its edge and past it: 900 wide, 500 tall and a finger', () => {
  for (const [width, height, coarse, covered] of [
    [900, 800, false, true], [901, 800, false, false],
    [1280, 500, false, true], [1280, 501, false, false],
    [1280, 800, true, true], [1280, 800, false, false]]) {
    const h = home({ width, height, coarse });
    h.press('b-set'); h.open(true);
    assert.deepEqual(h.state(), [covered, covered], [width, height, coarse].join(' '));
  }
});

test('a window that becomes small with the settings open is covered then, and once covered stays so until they close', () => {
  for (const legacy of [false, true]) {
    const h = home({ ...DESKTOP(), legacy });
    h.press('b-set'); h.open(true);
    assert.deepEqual(h.state(), [false, false]);
    h.size(900, 800);
    assert.deepEqual(h.state(), [true, true], legacy ? 'the older listener' : 'the change event');
    h.size(1280, 800);
    assert.deepEqual(h.state(), [true, true], 'widened again, still covered');
    h.open(false);
    assert.deepEqual(h.state(), [false, false]);
    h.size(900, 800);
    assert.deepEqual(h.state(), [false, false], 'closed settings are not covered by a window that narrows');
  }
});

test('while the frame covers, everything outside it and its ancestors is inert, and only what the cover made so goes back', () => {
  const h = home({ width: 390, height: 844, coarse: true }, { footer: el => el.setAttribute('inert') });
  h.press('b-set'); h.open(true);
  // the siblings along the path up from the frame, not the frame, the screen, the tablet, the wrap or the body
  assert.deepEqual(h.inert().sort(), ['aside', 'buttons', 'cable', 'footer', 'nav', 'torch']);
  assert.ok(!h.hold.demoframe.hasAttribute('inert') && !h.hold.screen.hasAttribute('inert') && !h.hold.tablet.hasAttribute('inert') && !h.hold.wrap.hasAttribute('inert'));
  h.open(false);
  assert.deepEqual(h.inert(), ['footer'], 'what was inert before stays so');
});

test('the settings\' button takes focus back as they close, and a press and hold gives it nothing to take back to; focus goes into the frame as it covers', () => {
  const h = home({ width: 390, height: 844, coarse: true });
  h.press('b-set');
  h.log.length = 0;
  h.open(true);
  assert.deepEqual(h.log, ['demoframe']);
  h.open(false);
  assert.deepEqual(h.log, ['demoframe', 'b-set']);
  h.log.length = 0;
  h.open(true); h.open(false);
  assert.deepEqual(h.log, ['demoframe'], 'opened by a hold, closed with no button to go back to');
  // the page reloads as the settings close after a change
  h.press('b-set'); h.open(true); h.log.length = 0; h.load();
  assert.deepEqual(h.log, ['b-set']);
});

test('nothing stays inert when the frame reloads or cannot be read', () => {
  const h = home({ width: 390, height: 844, coarse: true });
  h.press('b-set'); h.open(true);
  assert.ok(h.inert().length);
  h.load();
  assert.deepEqual([h.state(), h.inert()], [[false, false], []]);
  h.open(true);
  assert.ok(h.inert().length);
  h.unreachable();
  assert.deepEqual([h.state(), h.inert()], [[false, false], []]);
});

test('the covering frame takes the whole window, unscaled, with nothing of the tablet about it to clip it', () => {
  assert.match(CSS, /\.screen iframe\.over \{ position: fixed; [^}]*inset: 0; transform: none !important; width: 100%; height: 100%; \}/);
  // a filter or a clip on what is around it would hold a fixed frame, or cut it, to the tablet's box
  for (const [cls, prop] of [['wrapshadow', 'filter'], ['tablet', 'clip-path']]) {
    assert.match(CSS, new RegExp(`^\\.${cls} \\{[^}]*${prop}: `, 'm'));
    assert.match(CSS, new RegExp(`^html\\.covered \\.${cls} \\{ ${prop}: none; \\}`, 'm'));
  }
});
