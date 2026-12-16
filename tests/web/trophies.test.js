// Tests for which trophies hang in the house, and where (docs/world-loading.md, The trophies;
// web/js/world.js, trophiesHung and useKeep): those earned in the order they were earned, what the
// owner hung or put away before them, the realm off, the trophies of another world, the moment a
// new one is hung, and its landing with the engine and the sky's backdrops. Run with:
// node --test tests/web/trophies.test.js
//
// The page's scripts run under Node in a sandbox with the medieval world's pack. What is earned is
// invented.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { once } = require('./fixtures/once.js');
const SIGN = require('../../tools/sign-pack.js');

const WEB = path.join(__dirname, '../../web');
const MEDIEVAL = SIGN.withoutSig(fs.readFileSync(path.join(WEB, 'packs/medieval.pack.json'), 'utf8'));
const SCRIPTS = ['js/draw.js', 'js/sprites.js', 'js/effects.js', 'js/props.js', 'js/cat.js', 'js/knight.js', 'js/scenes/battlement.js', 'js/scenes/camp.js', 'js/scenes/house.js',
  'js/scenes/yard.js', 'js/scenes/cellar.js', 'js/scenes/smithy.js', 'js/scenes/court.js', 'js/ed25519.js', 'js/pack.js', 'js/world.js', 'packs/base.pack.js', 'js/state.js'];
const plain = v => JSON.parse(JSON.stringify(v));
const M = id => 'kw.medieval/trophy.' + id, P = n => 'trophy' + n;

function load(packs = [MEDIEVAL]) {
  const ctx = new Proxy({}, { set: () => true, get: () => () => ({ addColorStop() {} }) });
  const box = vm.createContext({ window: {}, console: { info() {}, warn() {} }, document: { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) } });
  for (const f of SCRIPTS) { if (box.window.KW) box.KW = box.window.KW; vm.runInContext(fs.readFileSync(path.join(WEB, f), 'utf8'), box, { filename: f }); }
  const KW = once(box.window.KW);
  KW.knight.start([], false); KW.world.start(packs, true); KW.draw.setCtx(ctx);
  // the devices are the engine's, which is not loaded here
  KW.devices = KW.devices || { draw() {} };
  return KW;
}
const KW = load(), W = KW.world, MS = plain(KW.pack.MILESTONES);
/* An order the thirteen were earned in, not the list's. */
const ORDER = [...MS.slice(4), ...MS.slice(0, 4)];
const realm = (n, more) => Object.assign({ on: true, open: false, owned: [], knight: {}, trophies: ORDER.slice(0, n).map((id, i) => ({ id, at: '2026-0' + (1 + i % 9) + '-01T08:00:00Z' })) }, more);
/* What hangs in the trophy places of the house, with the entry and the realm. */
function wall(n, entry, more) { W.useKeep('medieval', entry || null, false, n === null ? null : realm(n, more)); return plain(W.keep.trophies); }

/* The engine's state for the house, with more over it. */
function stateIn(kw, more) {
  const sc = kw.scenes.house, o = kw.knight.pose('idle', 0, false); o.floor = kw.view.HFL; o.x = 570;
  return Object.assign({ w: kw.state.IDLE, devices: [], places: sc.places, tv: false, set: sc.tv || null, spot: 570, kx: 570, o, here: null, inBed: false, helmOff: true, strike: false, dx: 0, phase: 'night', fair: true, patron: { id: 'a', skin: null, hair: null, robe: null } }, more);
}
/* Hangs at once whatever is still to be hung, as a browser that asks for less motion does. */
const hangAll = () => KW.scenes.house.draw(0, stateIn(KW, { still: true }));

test('the first six earned hang in the order they were earned, one to a place, and the rest are in the stores, newest first', () => {
  for (let n = 0; n <= 13; n++) {
    const got = wall(n);
    assert.equal(got.scene, 'house');
    assert.deepEqual(got.hung, Object.fromEntries(ORDER.slice(0, Math.min(6, n)).map((id, i) => [P(i + 1), M(id)])), n + ' earned');
    assert.deepEqual(got.stores, ORDER.slice(6, Math.max(6, n)).map(M).reverse(), n + ' earned');
  }
  // the stores of what the shop sells list none, and neither does what may be placed elsewhere
  assert.ok(!plain(W.keep.stores).some(d => /trophy/.test(d)) && !plain(W.keep.free).some(d => /trophy/.test(d)));
  assert.deepEqual(wall(null), { scene: 'house', hung: {}, stores: [] });
  // the decorations of the world hang as they do without any
  assert.equal(plain(W.keep.placed).house.decor1, 'kw.medieval/shield');
});

test('a trophy earned later moves none that hangs, whatever the owner hung or put away', () => {
  const entries = [null, { placed: { house: { trophy2: M(ORDER[0]) } } }, { placed: { house: { trophy1: M(ORDER[3]), trophy4: M(ORDER[8]) } } }, { away: [M(ORDER[1])] },
    { away: [M(ORDER[0]), M(ORDER[5])], placed: { house: { trophy6: M(ORDER[2]) } } }];
  for (const e of entries) {
    // the owner hangs and puts away only what they have earned, so the entry stands from its last one
    const named = JSON.stringify(e), from = Math.max(0, ...ORDER.map((id, i) => (named.includes(M(id) + '"') ? i + 1 : 0)));
    let before = {};
    for (let n = from; n <= 13; n++) {
      const now = wall(n, e).hung;
      for (const p of Object.keys(before)) assert.equal(now[p], before[p], `${named}, ${n} earned, ${p}`);
      before = now;
    }
    assert.equal(Object.keys(before).length, 6, named);
  }
});

test('the owner\'s places and what they put away come first; a trophy whose own place is taken goes to the first free one', () => {
  // the third earned is hung first by hand: the first earned takes the next place that is free
  assert.deepEqual(wall(4, { placed: { house: { trophy1: M(ORDER[2]) } } }).hung, { trophy1: M(ORDER[2]), trophy2: M(ORDER[0]), trophy3: M(ORDER[1]), trophy4: M(ORDER[3]) });
  // put away: it hangs nowhere, its place stays free for one that has none of its own, and the rest keep theirs
  const away = { away: [M(ORDER[1])] };
  assert.deepEqual(wall(3, away), { scene: 'house', hung: { trophy1: M(ORDER[0]), trophy3: M(ORDER[2]) }, stores: [M(ORDER[1])] });
  assert.equal(wall(7, away).hung.trophy2, M(ORDER[6]));
  // one not earned is left out with its reason, as one in a place it does not fit, and one hung twice
  W.useKeep('medieval', { placed: { house: { trophy1: M(ORDER[5]), decor1: M(ORDER[0]), trophy3: M(ORDER[1]), trophy4: M(ORDER[1]) } } }, false, realm(2));
  assert.deepEqual(plain(W.keep.ignored).map(f => [f.place, f.reason]), [['trophy1', 'it is not earned'], ['decor1', 'it does not fit the place'], ['trophy4', 'it is placed already']]);
  assert.deepEqual(plain(W.keep.trophies.hung), { trophy1: M(ORDER[0]), trophy3: M(ORDER[1]) });
  // and an ordinary decoration fits no trophy place
  W.useKeep('medieval', { placed: { house: { trophy1: 'kw.medieval/horn' } } }, false, null);
  assert.equal(plain(W.keep.ignored)[0].reason, 'it does not fit the place');
});

test('trophies stay with the realm off, and dc= hangs none but those it names', () => {
  assert.deepEqual(wall(3, null, { on: false }).hung, { trophy1: M(ORDER[0]), trophy2: M(ORDER[1]), trophy3: M(ORDER[2]) });
  W.useKeep('medieval', { placed: { house: { decor1: 'kw.medieval/horn' } } }, true, realm(3));
  assert.deepEqual(plain(W.keep.trophies.hung), {});
  // the knight places none: an entry of theirs for a trophy place takes what is earned and no item
  W.useKeep('medieval', null, false, realm(0, { knight: { medieval: { house: { trophy1: 'kw.medieval/shield' } } } }));
  assert.equal('trophy1' in (plain(W.keep.placed).house || {}), false);
});

test('a trophy hung is drawn as a decoration is: its key, its drawing in the still layers, and none in a picture with nothing placed', () => {
  // those the tests above left new to this page are hung (the moment, below)
  W.useKeep('medieval', null, false, realm(2)); hangAll();
  const sc = KW.scenes.house, s = stateIn(KW);
  assert.match(sc.key(s), new RegExp('trophy1=' + M(ORDER[0]).replace('.', '\\.') + ',trophy2='));
  const cost = sc.cost;
  assert.doesNotMatch(W.withoutDecor(() => sc.key(s)), /trophy/);
  wall(0);
  assert.doesNotMatch(sc.key(s), /trophy/);
  assert.equal(sc.cost, cost, 'a trophy adds nothing to a frame');
});

test('another world hangs its own trophy for a milestone and the medieval one for the rest, in its own scenes; with its pack gone the entry keeps', () => {
  // the medieval pack under another name, with one trophy
  const env = JSON.parse(MEDIEVAL), p = env.pack;
  p.id = 'kw.example';
  for (const d of Object.keys(p.decorations)) if (p.decorations[d].milestone && d !== 'trophy.ghost.1') delete p.decorations[d];
  const two = load([MEDIEVAL, JSON.stringify(env)]), w = two.world, world = 'kw.example/world.medieval', N = 'kw.example/trophy.ghost.1';
  const earned = { on: true, open: false, owned: [], knight: {}, trophies: ['rats.1', 'ghost.1'].map(id => ({ id, at: '2026-01-01T08:00:00Z' })) };
  assert.deepEqual([w.trophyOf('ghost.1', world), w.trophyOf('rats.1', world), w.trophyOf('ghost.1', 'medieval'), w.trophyOf('rats.2', world)], [N, M('rats.1'), M('ghost.1'), null]);
  w.useKeep(world, null, false, earned);
  assert.deepEqual(plain(w.keep.trophies), { scene: 'kw.example/house', hung: { trophy1: M('rats.1'), trophy2: N }, stores: [] });
  // the medieval drawing put away is the same trophy put away
  w.useKeep(world, { away: [M('ghost.1')] }, false, earned);
  assert.deepEqual(plain(w.keep.trophies), { scene: 'kw.example/house', hung: { trophy1: M('rats.1') }, stores: [N] });
  // the pack not loaded: the base world hangs its own, and the owner's entry is not used for it
  const gone = load();
  gone.world.useKeep(world, { away: [N] }, false, earned);
  assert.deepEqual(plain(gone.world.keep.trophies.hung), { trophy1: M('rats.1'), trophy2: M('ghost.1') });
  // scenes drawn from code hang none
  const code = load([]);
  code.world.useKeep('medieval', null, false, earned);
  assert.deepEqual(plain(code.world.keep.trophies), { scene: null, hung: {}, stores: [] });
});

/* ---- The moment a trophy is hung ---------------------------------------------------------------- */
/* A page with its own clock: earn(n) hears of n trophies, run(to, more) draws the house every 40 ms
   up to the time to, and what it drew is in seen: { t, y, glint, key }, y how far above (less than 0)
   or below its nail the trophy being hung was drawn, or null, glint whether its light showed, and key
   the trophies in the backdrop. */
function page(hooks) {
  const kw = load();
  kw.hooks = Object.assign({ frozen: false }, hooks);
  const nails = Object.fromEntries(Object.entries(plain(kw.scenes.house.decor)).map(([p, q]) => [p, q.y])), seen = [];
  let now = null;
  const draw = kw.pack.drawDecoration, rect = kw.draw.Rh;
  kw.pack.drawDecoration = (dec, part, x, y) => { if (now && part === 'still' && dec.milestone) { const n = y - (y > 220 ? nails.trophy4 : nails.trophy1); now.y = n; now.what = dec.milestone; } };
  kw.draw.Rh = (x, y, w, h, c) => { if (now && c === '#fff6cf') now.glint = true; };
  const p = { kw, seen, t: 0, earn(n, more) { kw.world.useKeep('medieval', (more || {}).entry || null, false, n === null ? null : realm(n, more)); },
    run(to, more, step = 40) {
      const from = seen.length;
      for (; p.t < to; p.t += step) {
        const s = stateIn(kw, more), key = kw.scenes.house.key(s);
        now = { t: p.t, y: null, glint: false, up: (key.match(/trophy\d=/g) || []).length };
        kw.scenes.house.draw(p.t, s);
        seen.push(now); now = null;
      }
      return seen.slice(from);
    } };
  after.push(() => { kw.pack.drawDecoration = draw; kw.draw.Rh = rect; });
  return p;
}
const after = [];
test.afterEach(() => { for (const f of after.splice(0)) f(); });
const ups = L => [...new Set(L.map(f => f.up))], moved = L => L.filter(f => f.y !== null), WARNING = { w: { id: 'container_unhealthy', lv: 3, level: 'warning' } };

test('a trophy earned while the page is open drops onto its nail, sits past it, glints once, and is in the backdrop from then', () => {
  const H = load().world.HANG, p = page();
  p.earn(2); p.run(1000);
  assert.deepEqual([ups(p.seen), moved(p.seen).length], [[2], 0], 'those earned before the page heard are hung already');
  p.earn(3);
  const L = p.run(5000, null, 20), M1 = moved(L), t0 = M1[0].t;
  assert.equal(L[0].up, 2, 'the house is drawn without it until then');
  assert.deepEqual([...new Set(M1.map(f => f.what))], [ORDER[2]]);
  assert.equal(M1[0].y, -26);
  for (const f of M1) {
    const ms = f.t - t0, q = ms / H.land;
    assert.equal(f.y, ms < 420 ? Math.round(-26 * (1 - q * q)) : ms < 560 ? 2 : 0, ms + ' ms');
    assert.equal(f.glint, ms >= 420, ms + ' ms');
  }
  assert.equal(M1.at(-1).t - t0, 560);
  assert.deepEqual(ups(L), [2, 3]);
  const G = L.filter(f => f.glint);
  assert.deepEqual([G[0].t - t0, G.at(-1).t - t0], [420, 1280]);
  assert.equal(moved(p.run(20000)).length, 0, 'once');
});

test('the moment waits for an all clear, the end of the fade and a closed settings screen, and starts again when cut short before it lands', () => {
  for (const [what, more] of [['a warning', WARNING], ['a warning by its level alone', { w: { id: 'streaming', lv: 1, level: 'critical' } }], ['the fade', { fading: true }]]) {
    const p = page();
    p.earn(1); p.earn(2);
    assert.deepEqual([ups(p.run(4000, more)), moved(p.seen).length], [[1], 0], what);
    assert.ok(moved(p.run(8000)).length, what + ' over');
    assert.equal(p.seen.at(-1).up, 2);
  }
  const p = page();
  p.earn(1); p.earn(2); p.kw.world.covered = true;
  assert.equal(moved(p.run(3000)).length, 0);
  p.kw.world.covered = false;
  // a warning as it drops: it is gone, and drops from the top once more afterwards
  p.run(3000 + 600 + 200);
  assert.ok(moved(p.seen).length);
  assert.deepEqual([moved(p.run(6000, WARNING)).length, p.seen.at(-1).up], [0, 1]);
  assert.equal(moved(p.run(9000))[0].y, -26);
  assert.equal(p.seen.at(-1).up, 2);
  // a warning as it glints: it is hung, and that is all
  p.earn(3);
  p.run(9000 + 600 + 900);
  assert.ok(p.seen.at(-1).glint);
  const cut = p.run(12000, WARNING);
  assert.deepEqual([cut.some(f => f.glint), ups(cut)], [false, [3]]);
  assert.equal(moved(p.run(15000)).length, 0);
  // another scene on the wall for a while, the house drawn again after it: from the top
  p.earn(4); p.run(15000 + 600 + 100); p.t += 30000;
  assert.equal(moved(p.run(p.t + 2000))[0].y, -26);
});

test('several new at once are hung one after another; one with no place, and one taken back, are not', () => {
  const p = page();
  p.earn(0); p.earn(3);
  const L = p.run(12000);
  assert.deepEqual([...new Set(moved(L).map(f => f.what))], ORDER.slice(0, 3));
  assert.deepEqual(ups(L), [0, 1, 2, 3]);
  // each starts HANG.gap after the one before has glinted out, to a frame of 40 ms
  const H = p.kw.world.HANG, from = ORDER.slice(0, 3).map(id => moved(L).find(f => f.what === id).t);
  for (const i of [1, 2]) assert.ok(Math.abs(from[i] - from[i - 1] - H.end - H.gap) <= 80, from.join(' '));
  // the seventh goes to the stores, and nothing moves
  p.earn(6); p.run(20000); p.earn(7);
  assert.deepEqual([moved(p.run(24000)).length, p.seen.at(-1).up], [0, 6]);
  // a reset of the realm takes them all, and earned again it is new again
  p.earn(0); p.run(24500); p.earn(1);
  assert.ok(moved(p.run(28000)).length);
  // the realm unheard of for a while, with the collector's file left alone, makes none new
  p.earn(null); p.kw.world.useKeep('medieval', null, false, { on: true, open: false, problem: 'left alone', purse: null }); p.run(28500); p.earn(1);
  assert.equal(moved(p.run(32000)).length, 0);
});

test('a trophy on its way down when the world is started again is drawn no more', () => {
  const p = page();
  p.earn(0); p.earn(1); p.run(600 + 200);
  assert.ok(moved(p.seen).length);
  p.kw.world.start([MEDIEVAL], true);
  assert.equal(moved(p.run(1000)).length, 0);
});

test('a frozen page and a browser that asks for less motion show it hung, and tn= holds the last that hangs at its moment', () => {
  const still = page(), cold = page({ frozen: true });
  still.earn(1); still.earn(2);
  assert.deepEqual([moved(still.run(3000, { still: true })).length, still.seen.at(-1).up], [0, 2]);
  cold.earn(1); cold.earn(2);
  assert.deepEqual([moved(cold.run(3000)).length, ups(cold.seen)], [0, [2]]);
  for (const [ms, y, glint, up] of [[0, -26, false, 5], [300, -13, false, 5], [420, 2, true, 5], [700, null, true, 6], [1300, null, false, 6]]) {
    const p = page({ frozen: true, hang: ms });
    p.earn(7);
    const [f] = p.run(20);
    assert.deepEqual([f.y, f.glint, f.up, f.what], [y, glint, up, y === null ? undefined : ORDER[5]], ms + ' ms');
  }
  // the settings screen's own pictures of the house have every trophy
  const q = page();
  q.earn(0); q.earn(2);
  assert.equal((q.kw.scenes.house.key(stateIn(q.kw, { picture: true })).match(/trophy\d=/g) || []).length, 2);
});

/* ---- The landing, on the engine ------------------------------------------------------------------
   The whole page's scripts with the engine and the sky, whose backdrops are painted in slices over
   many frames, as on a display. Each canvas holds the trophies drawn into it, and run(to, at) draws a
   frame every 50 ms and returns, for each frame, how much of each trophy shows and how far from its
   nail: { t, stale, up: { <milestone>: { <dy>: share } } }. at is { <ms>: function }. */
const ALL = [...fs.readFileSync(path.join(WEB, 'index.html'), 'utf8').matchAll(/<script src="([^"?]+)"><\/script>/g)].map(m => m[1])
  .filter(f => !f.startsWith('packs/') && !['js/settings.js', 'js/bestiary.js', 'js/demo.js', 'js/main.js'].includes(f));
function wallPage(phase = 22) {
  const clock = { now: 0 }, made = [], nails = {};
  let up = null, stale = false;
  function canvas() {
    const cv = { width: 0, height: 0, trophies: [] }, own = { globalAlpha: 1 }, at = { x: 0, y: 0 }, stack = [];
    const ctx = new Proxy(own, { get(o, k) {
      if (k in o) return o[k];
      if (k === 'canvas') return cv;
      if (k === 'at') return at;
      if (k === 'getTransform') return () => ({ a: 1, b: 0, c: 0, d: 1, e: at.x, f: at.y });
      if (k === 'setTransform') return (a, b, c, d, e, f) => { if (typeof a === 'object') [at.x, at.y] = [a.e, a.f]; else [at.x, at.y] = [e, f]; };
      if (k === 'translate') return (x, y) => { at.x += x; at.y += y; };
      if (k === 'save') return () => stack.push([at.x, at.y, o.globalAlpha]);
      if (k === 'restore') return () => { [at.x, at.y, o.globalAlpha] = stack.pop(); };
      if (k === 'drawImage') return (from, x, y, ...more) => {
        if (cv !== main || !up || more.length) return;
        const a = o.globalAlpha, whole = from.backdrop;
        if (whole) for (const u of Object.values(up)) for (const dy of Object.keys(u)) u[dy] *= 1 - a;
        for (const [id, py] of from.trophies || []) show(id, y + at.y + py, a, !whole);
      };
      return () => ({ addColorStop() {} });
    } });
    cv.getContext = () => ctx;
    made.push(cv);
    return cv;
  }
  const show = (id, y, a, over) => { const dy = y - nails[id], u = (up[id] = up[id] || {}); u[dy] = (u[dy] || 0) * (over ? 1 - a : 1) + a; };
  const box = vm.createContext({ window: {}, console: { info() {}, warn(l) { throw new Error(l); }, log() {} }, performance: { now: () => (clock.now += 5) }, setTimeout, clearTimeout, document: { createElement: canvas } });
  const main = canvas();
  for (const f of ALL) { if (box.window.KW) box.KW = box.window.KW; vm.runInContext(fs.readFileSync(path.join(WEB, f), 'utf8'), box, { filename: f }); }
  const kw = once(box.window.KW, ALL), E = kw.engine;
  kw.hooks = {}; kw.ui = { caption() {} };
  kw.knight.start([SIGN.withoutSig(fs.readFileSync(path.join(WEB, 'packs/base.pack.json'), 'utf8'))], true, { look: {} }); kw.world.start([MEDIEVAL], true);
  Object.assign(kw.view, { LW: 960, LH: 600, X0: 0, Y0: 0, HL: -16, HR: 976, HT: -2, SC: 1 });
  main.width = 960; main.height = 600; E.init(main.getContext('2d'));
  const decor = plain(kw.scenes.house.decor), draw = kw.pack.drawDecoration, house = kw.scenes.house.draw, paint = kw.scenes.house.paintLayer;
  kw.pack.drawDecoration = (dec, part, x, y, t, D) => {
    if (dec.milestone && part === 'still') { const c = D.getCtx(); if (c === main.getContext()) { if (up) { p.raw++; show(dec.milestone, y + c.at.y, 1, true); } } else c.canvas.trophies.push([dec.milestone, y + c.at.y]); }
    return draw(dec, part, x, y, t, D);
  };
  kw.scenes.house.paintLayer = (s, i) => { kw.draw.getCtx().canvas.backdrop = true; paint(s, i); };
  kw.scenes.house.draw = (t, s) => { stale = !!s.stale; house(t, s); };
  const sun = Array.from({ length: 3 }, (_, i) => [new Date(2026, 11, 3 + i, 7, 47).getTime(), new Date(2026, 11, 3 + i, 15, 53).getTime()]);
  const day = new Date(2026, 11, 4).getTime() + phase * 3600000, p = { kw, made, raw: 0, t: 0, now: 'clear', is: 'house',
    earn(n) { kw.world.useKeep('medieval', null, false, realm(n)); const h = plain(kw.world.keep.trophies.hung); for (const at of Object.keys(h)) nails[h[at].split('trophy.')[1]] = decor[at].y; },
    run(ms, at = {}) {
      const out = [], from = p.t;
      for (; p.t < from + ms; p.t += 50) {
        for (const k of Object.keys(at)) if (p.t - from >= +k) { at[k](); delete at[k]; }
        E.input.w = kw.state.IDLE; E.input.is = p.is; E.input.sky = { off: false, sun, now: p.now, wind: 'calm', clock: day + p.t, flash: false, ago: null };
        up = {}; stale = false; E.draw(p.t);
        out.push({ t: p.t - from, stale, house: p.is === 'house', up }); up = null;
      }
      return out;
    } };
  return p;
}
/* Holds that from its first frame the trophy id shows in every frame of L, whole and in one place. */
function whole(L, id, says) {
  const from = L.findIndex(f => f.up[id]);
  assert.ok(from >= 0, says + ': it comes');
  for (const f of L.slice(from)) if (f.house) {
    const at = Object.entries(f.up[id] || {}).filter(([, a]) => a > 1e-9);
    assert.ok(at.length === 1 && at[0][1] > 1 - 1e-9, `${says}, ${id}, ${f.t - L[from].t} ms after its first frame: ${JSON.stringify(f.up[id] || 'gone')}`);
  }
  return L.slice(from);
}

test('a trophy that lands stays in sight, whole and in one place, until the backdrop that has it is on the wall', () => {
  // at night, by day, and as the day turns to dusk, with two backdrops blended
  for (const [says, hour] of [['night', 22], ['day', 12], ['a fade', 15.39]]) {
    const p = wallPage(hour);
    p.earn(1); p.run(3000); p.earn(2);
    const L = whole(p.run(4000), ORDER[1], says), rest = L.filter(f => f.up[ORDER[1]][0]);
    assert.ok(rest.filter(f => f.stale).length > 3, says + ': the backdrop takes its time');
    assert.deepEqual([L[0], L.find(f => f.up[ORDER[1]][2])].map(f => Object.keys(f.up[ORDER[1]])), [['-26'], ['2']], says + ': it drops, and sits past its nail');
    assert.equal(p.raw, 0, says + ': always in the light of the backdrop');
    assert.ok(!rest.at(-1).stale && L.at(-1).up[ORDER[0]], says);
  }
  // the light changes as it drops, as it lands and as it glints
  for (const ms of [800, 1200, 1500]) {
    const p = wallPage();
    p.earn(1); p.run(3000); p.earn(2);
    whole(p.run(5000, { [ms]: () => { p.now = 'rain'; } }), ORDER[1], 'rain at ' + ms);
  }
  // three in a row, none lost as the next one's backdrop is painted
  const q = wallPage();
  q.earn(1); q.run(3000); q.earn(4);
  const M3 = q.run(8000);
  for (const id of ORDER.slice(1, 4)) whole(M3, id, 'three in a row');
  // the house left just after it landed, and come back to
  const r = wallPage();
  r.earn(1); r.run(3000); r.earn(2);
  whole(r.run(6000, { 1300: () => { r.is = 'camp'; }, 2500: () => { r.is = 'house'; } }), ORDER[1], 'left');
});

test('with nothing to hang a frame asks the sky for no trophy, and after a landing no canvas is made or kept for one', () => {
  // as the day turns to dusk, when a trophy is laid twice, the second time in part
  const p = wallPage(15.39), lit = p.kw.sky.lit;
  let held = null, asked = 0;
  p.kw.sky.lit = (m, ...a) => { held = m; asked++; const ok = lit(m, ...a); assert.equal(p.kw.draw.getCtx().globalAlpha, 1); return ok; };
  p.earn(2); p.run(3000);
  assert.equal(asked, 0);
  p.earn(3); p.run(4000);
  assert.ok(asked > 0);
  assert.equal(held.size, 0);
  const was = [asked, p.made.length];
  p.run(2000);
  assert.deepEqual([asked, p.made.length], was);
  // held by tn= it is drawn as a moving part is
  p.kw.hooks.hang = 200; p.raw = 0; p.run(100);
  assert.ok(p.raw > 0);
  assert.equal(asked, was[0]);
});

test('a scene whose sky is not drawn hangs a trophy the same, and one slow frame past the glint does not lose it', () => {
  const p = wallPage();
  p.earn(1); p.run(3000);
  p.kw.world.skyFell = () => {}; p.kw.sky.fail('house', new Error('a test'));
  p.earn(2);
  whole(p.run(4000), ORDER[1], 'no sky');
  assert.ok(p.raw > 0);
  const q = wallPage();
  q.earn(1); q.run(3000); q.earn(2);
  const L = q.run(1000); q.t += 930;
  whole(L.concat(q.run(3000)), ORDER[1], 'a slow frame');
});
