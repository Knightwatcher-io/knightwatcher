// Tests for the demo's frame on the website's home page, site/js/site.js: the frame covers the window
// while the demo's settings, or its Devices or Sky row, are open in a small window or under a finger,
// by the button or by a press and hold, goes back as they close, and stays where it is in a desktop's
// window. A window that narrows with them open is covered then, the page behind the frame is inert
// while it covers, and focus goes into the frame and, after the button, back to it. The two rows'
// buttons open one row at a time and say which is open.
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
  const classes = new Set(), attrs = new Map(), listeners = {};
  const el = { id, classes, attrs, style: {}, clientWidth: 346, children: kids, parentNode: null,
    classList: { contains: c => classes.has(c), toggle(c, on) { if (on) classes.add(c); else classes.delete(c); } },
    hasAttribute: a => attrs.has(a), setAttribute(a, v) { attrs.set(a, v); }, getAttribute: a => (attrs.has(a) ? attrs.get(a) : null), removeAttribute(a) { attrs.delete(a); },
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
   closed and its row the hash's, and open(v) opens or closes them. row(v) is the page taking up a
   bar= of its own: its hash rewritten, as history.replaceState does, with no event, and its body's
   data-bar after it; with no v, the hash's bar=, as after a press of the website's button.
   size(w, h) moves the window. */
function home(win, seen = {}) {
  const log = [], hold = {};
  const mk = (id, kids) => (hold[id] = element(id, kids, log));
  const frame = mk('demoframe'), screen = mk('screen', [frame, mk('cable'), mk('torch')]);
  mk('b-full'); mk('b-set'); mk('b-dev'); mk('b-sky');
  const body = mk('body', [mk('nav'), mk('wrap', [mk('tablet', [screen]), mk('buttons', [hold['b-full'], hold['b-set'], hold['b-dev'], hold['b-sky']]), mk('footer')]), mk('aside')]);
  for (const id of Object.keys(hold)) if (seen[id]) seen[id](hold[id]);
  const root = element('html'), watched = new Set(), m = media(win);
  let kws, inner;
  const loc = { hash: '#demo=1&bar=0' }, inHash = () => /[#&]?bar=(\w+)/.exec(loc.hash)[1];
  const page = () => { kws = { hidden: true }; inner = element('inner'); inner.setAttribute('data-bar', inHash()); frame.contentDocument = { body: inner, getElementById: id => (id === 'kws' ? kws : null) }; };
  const told = (el, attr) => { for (const w of [...watched]) if ((w.els.get(el) || []).includes(attr)) w.f(); };
  frame.contentWindow = { location: loc, addEventListener() {} };
  page();
  const doc = { documentElement: root, body, getElementById: id => hold[id] || null, fullscreenElement: null };
  const ctx = { document: doc, addEventListener() {}, matchMedia: m.matchMedia,
    MutationObserver: class { constructor(f) { this.f = f; this.els = new Map(); watched.add(this); } observe(el, o) { this.els.set(el, o.attributeFilter); } disconnect() { this.els.clear(); } } };
  ctx.window = ctx;
  vm.runInNewContext(SITE, ctx, { filename: 'site.js' });
  const names = () => Object.keys(hold).filter(id => hold[id].attrs.has('inert'));
  return { state: () => [frame.classes.has('over'), root.classes.has('covered')], press: id => hold[id].fire('click'), hash: () => frame.contentWindow.location.hash,
    open(v) { kws.hidden = !v; told(kws, 'hidden'); },
    row(v) { if (v) loc.hash = '#demo=1&bar=' + v; inner.setAttribute('data-bar', inHash()); told(inner, 'data-bar'); },
    pressed: () => ['b-dev', 'b-sky'].map(id => hold[id].getAttribute('aria-pressed')), full(on) { doc.fullscreenElement = on ? frame : null; }, load() { page(); frame.fire('load'); },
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

test('a window that becomes small with the settings open is covered then, and uncovered when it is wide again, the settings still open', () => {
  for (const legacy of [false, true]) {
    const h = home({ ...DESKTOP(), legacy });
    h.press('b-set'); h.open(true);
    assert.deepEqual(h.state(), [false, false]);
    h.size(900, 800);
    assert.deepEqual(h.state(), [true, true], legacy ? 'the older listener' : 'the change event');
    assert.ok(h.inert().length);
    h.log.length = 0;
    h.size(1280, 800);
    assert.deepEqual([h.state(), h.inert(), h.log], [[false, false], [], ['b-set']], 'widened again: the page is back and focus is on the button');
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

test('each row\'s button opens its row alone, closes the other\'s, and says what is open, however it was closed', () => {
  const h = home(DESKTOP()), bar = () => /bar=(\w+)/.exec(h.hash())[1];
  assert.deepEqual(h.pressed(), ['false', 'false']);
  for (const [id, value, pressed] of [['b-dev', 'dev', ['true', 'false']], ['b-sky', 'sky', ['false', 'true']], ['b-dev', 'dev', ['true', 'false']], ['b-dev', '0', ['false', 'false']]]) {
    h.press(id); h.row();
    assert.deepEqual([bar(), h.pressed()], [value, pressed], id);
  }
  // DONE in the row, which the page writes into its hash with no event
  h.press('b-sky'); h.row(); h.row('0');
  assert.deepEqual(h.pressed(), ['false', 'false']);
  h.press('b-sky');
  assert.equal(bar(), 'sky', 'the next press opens it');
  // the whole bar is neither row, and a page opened with a row says so from its load
  h.row('1');
  assert.deepEqual(h.pressed(), ['false', 'false']);
  h.row('dev'); h.load();
  assert.deepEqual([h.pressed(), h.state()], [['true', 'false'], [false, false]]);
});

test('in a small window the frame covers it while a row is open too, and focus goes back to the row\'s button', () => {
  for (const [id, other] of [['b-dev', 'sky'], ['b-sky', 'dev']]) {
    const h = home({ width: 390, height: 844, coarse: true });
    h.press(id);
    assert.deepEqual(h.state(), [false, false], 'not before the row is open');
    h.row();
    assert.deepEqual([h.state(), h.inert().length > 0, h.log], [[true, true], true, ['demoframe']]);
    // the demo opening the other row leaves the frame where it is
    h.row(other);
    assert.deepEqual([h.state(), h.log], [[true, true], ['demoframe']]);
    h.row('0');
    assert.deepEqual([h.state(), h.inert(), h.log], [[false, false], [], ['demoframe', id]]);
  }
  // a window that becomes small with a row open, and wide again
  const h = home(DESKTOP());
  h.press('b-sky'); h.row();
  assert.deepEqual([h.state(), h.log], [[false, false], []]);
  h.size(390, 844); h.size(844, 390);
  assert.deepEqual([h.state(), h.log], [[true, true], ['demoframe']]);
  h.size(1280, 800);
  assert.deepEqual([h.state(), h.inert(), h.log, h.pressed()], [[false, false], [], ['demoframe', 'b-sky'], ['false', 'true']], 'the row stays open');
  h.row('0');
  assert.deepEqual([h.state(), h.log], [[false, false], ['demoframe', 'b-sky', 'b-sky']]);
});

test('a phone or a tablet stays covered however it is turned, and only a window that was widened goes back', () => {
  for (const [from, to] of [[[390, 844], [844, 390]], [[844, 390], [1024, 768]], [[820, 1180], [1180, 820]]]) {
    const h = home({ width: from[0], height: from[1], coarse: true });
    h.press('b-set'); h.open(true);
    h.size(...to);
    assert.deepEqual(h.state(), [true, true], from + ' to ' + to);
    h.open(false);
    assert.deepEqual(h.state(), [false, false]);
  }
});

test('with the settings and a row both open the frame covers until both are closed, and each gives focus back to its own button', () => {
  // on a phone the settings open over the row by a press and hold, and the page reloads as they close
  const h = home({ width: 390, height: 844, coarse: true });
  h.press('b-dev'); h.row(); h.open(true);
  assert.deepEqual([h.state(), h.pressed()], [[true, true], ['true', 'false']]);
  h.open(false); h.load();
  assert.deepEqual([h.state(), h.pressed(), h.log], [[true, true], ['true', 'false'], ['demoframe']]);
  h.row('0');
  assert.deepEqual([h.state(), h.inert(), h.log], [[false, false], [], ['demoframe', 'b-dev']]);
  // on a desktop both buttons are in reach, in either order, and the window may narrow before they close
  for (const narrow of [false, true]) {
    const d = home(DESKTOP());
    d.press('b-set'); d.open(true); d.press('b-sky'); d.row();
    if (narrow) d.size(390, 844);
    d.log.length = 0;
    d.open(false);
    assert.deepEqual([d.state(), d.log], narrow ? [[true, true], []] : [[false, false], ['b-set']], 'no focus for a button behind the frame');
    d.row('0');
    assert.deepEqual([d.state(), d.log[d.log.length - 1]], [[false, false], 'b-sky']);
  }
});

test('a row closed while the frame has the whole screen leaves the focus in it', () => {
  const h = home(DESKTOP());
  h.press('b-dev'); h.row(); h.full(true); h.row('0');
  assert.deepEqual([h.log, h.pressed()], [[], ['false', 'false']]);
  h.full(false); h.press('b-dev'); h.row(); h.row('0');
  assert.deepEqual(h.log, ['b-dev']);
});

test('the windows the frame covers are those in which the page gives a row alone its larger controls', () => {
  const page = fs.readFileSync(path.join(ROOT, 'web/css/display.css'), 'utf8');
  assert.ok(page.includes('@media ' + /CRAMPED = '([^']+)'/.exec(SITE)[1] + ' {\n  .rv.one {'));
});

test('the covering frame takes the whole window, unscaled, with nothing of the tablet about it to clip it', () => {
  assert.match(CSS, /\.screen iframe\.over \{ position: fixed; [^}]*inset: 0; transform: none !important; width: 100%; height: 100%; \}/);
  // a filter or a clip on what is around it would hold a fixed frame, or cut it, to the tablet's box
  for (const [cls, prop] of [['wrapshadow', 'filter'], ['tablet', 'clip-path']]) {
    assert.match(CSS, new RegExp(`^\\.${cls} \\{[^}]*${prop}: `, 'm'));
    assert.match(CSS, new RegExp(`^html\\.covered \\.${cls} \\{ ${prop}: none; \\}`, 'm'));
  }
});
