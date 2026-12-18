// Tests for the season on the page (docs/world-loading.md, The season; web/js/world.js, useSeason and
// the last step of useKeep): a decor place's lent and still marks reaching the page, the season laid
// last in each place still empty against every way of filling the decoration places, the realm off
// and dc=, a place it cannot use, nothing of it drawn with no season or in a world without one, and the
// frames across a change of season, none without its backdrop. Run with:
// node --test tests/web/world-seasons.test.js
//
// The page's scripts run under Node in a sandbox with a pack of format 1.10 that has a season
// (fixtures/season-pack.js), the shipped pack with its own lent items and places taken out and these
// put in. What is owned, placed and earned is invented.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { once } = require('./fixtures/once.js');
const { SHIPPED, seasonPack } = require('./fixtures/season-pack.js');
const SIGN = require('../../tools/sign-pack.js');

const WEB = path.join(__dirname, '../../web');
const SEASONED = seasonPack();
const SCRIPTS = ['js/draw.js', 'js/sprites.js', 'js/effects.js', 'js/props.js', 'js/cat.js', 'js/knight.js', 'js/scenes/battlement.js', 'js/scenes/camp.js', 'js/scenes/house.js',
  'js/scenes/yard.js', 'js/scenes/cellar.js', 'js/scenes/smithy.js', 'js/scenes/court.js', 'js/ed25519.js', 'js/pack.js', 'js/world.js', 'packs/base.pack.js', 'js/state.js'];
const plain = v => JSON.parse(JSON.stringify(v));
const M = d => 'kw.medieval/' + d;
const MID = ['midwinter', '2026-12-01', '2027-01-01'];
/* Midwinter's layout in the pack, by long name. */
const LAYOUT = { battlement: { season1: M('season.wreath'), season2: M('season.candles'), decor1: M('season.candles') }, camp: { season1: M('season.wreath') } };
const LENT_PLACES = { battlement: ['season1', 'season2'], camp: ['season1'] };
const SCENES = ['battlement', 'camp', 'yard', 'house', 'smithy', 'cellar', 'court'];

/* The page's scripts drawing into a context that writes one line per call, with the world started
   from the texts packs (the pack with a season when left out). calls(fn) gives the calls fn makes. */
function load(packs) {
  const log = [];
  const ctx = new Proxy({}, {
    set(_, k, v) { log.push(String(k) + ' ' + v); return true; },
    get(_, k) { return (...a) => { log.push([String(k), ...a].join(' ')); return { addColorStop() {} }; }; }
  });
  const box = vm.createContext({ window: {}, console: { info() {}, warn() {} }, document: { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) } });
  for (const f of SCRIPTS) { if (box.window.KW) box.KW = box.window.KW; vm.runInContext(fs.readFileSync(path.join(WEB, f), 'utf8'), box, { filename: f }); }
  const KW = once(box.window.KW);
  KW.knight.start([], false); KW.world.start(packs || [SEASONED], true); KW.draw.setCtx(ctx);
  KW.devices = KW.devices || { draw() {} };
  KW.knight.swing = () => log.push('swing');
  const calls = fn => { log.length = 0; fn(); return log.join('\n'); };
  return { KW, W: KW.world, calls };
}
const PAGE = load(), W = PAGE.W;

/* The engine's state for the scene name at t, the knight idle at the scene's spot. */
function stateIn(KW, name) {
  const sc = KW.scenes[name], V = KW.view, o = KW.knight.pose('idle', 0, false);
  o.floor = V.HFL; o.helmet = sc.helmet !== false; o.x = sc.spot * V.U;
  return { w: KW.state.IDLE, devices: [], places: sc.places, tv: false, set: sc.tv || null, spot: sc.spot * V.U, kx: o.x, o, here: null, inBed: false, helmOff: o.helmet === false, strike: false,
    phase: 'night', fair: true, patron: { id: 'a', skin: null, hair: null, robe: null } };
}
/* What every scene gives the engine: its key, its backdrop and its frame at two moments, its cost.
   Each drawing is asked for twice and the second kept, since a first call may make a canvas. */
function scenesOut(m) {
  const out = {};
  for (const n of SCENES) {
    const sc = m.KW.scenes[n], s = stateIn(m.KW, n), twice = fn => { m.calls(fn); return m.calls(fn); };
    out[n] = { key: sc.key(s), paint: twice(() => sc.paint(s)), draw: [0, 650].map(t => twice(() => sc.draw(t, s))), cost: sc.cost };
  }
  return out;
}

/* A realm with the knight's placements and trophies earned, invented, on or off. */
const realm = (on, knight, trophies = 0) => ({ on, open: false, owned: [M('cask'), M('tankard')], knight: { medieval: knight || {} },
  trophies: ['goblin.1', 'stream.1', 'rats.1'].slice(0, trophies).map((id, i) => ({ id, at: '2026-0' + (i + 1) + '-01T08:00:00Z' })) });
/* The ways the decoration places may be filled: [what it is, entry, only, realm]. */
const OWNED = ['banner', 'shield', 'horn', 'lantern', 'herbs', 'candle', 'cask', 'hanging'].map(M);
const FULL = { battlement: { decor1: M('cask') }, camp: { decor1: M('horn'), decor2: M('shield') }, yard: { decor1: M('banner'), decor2: M('hanging') }, house: { decor1: M('shield') },
  smithy: { decor1: M('herbs') }, cellar: { decor1: M('lantern'), decor2: M('candle') }, court: { decor1: M('hanging'), decor2: M('banner') } };
const FILLINGS = [
  ['the world\'s default', null, false, null],
  ['the owner\'s, every place full', { placed: FULL }, false, null],
  ['the owner\'s, the battlement\'s lantern moved to the camp', { placed: { camp: { decor2: M('lantern') } } }, false, null],
  ['everything put away', { placed: {}, away: OWNED }, false, null],
  ['the knight\'s, over the default', null, false, realm(true, { battlement: { decor1: M('cask') }, yard: { decor2: M('tankard') } })],
  ['the knight\'s, with the realm off', { placed: {}, away: OWNED }, false, realm(false, { battlement: { decor1: M('cask') } })],
  ['the trophies earned, with the realm off', null, false, realm(false, {}, 3)],
  ['dc=none', { placed: {} }, true, null],
  ['dc= every place full', { placed: FULL }, true, null],
  ['dc= in two of the lent places', { placed: { battlement: { season1: M('horn') }, camp: { season1: M('season.candles') } } }, true, null]
];
/* The keep with the season off and on, for one way of filling the places. */
function both(entry, only, r) {
  W.useSeason(null); W.useKeep('medieval', entry, only, r);
  const before = plain(W.keep);
  W.useSeason(...MID); W.useKeep('medieval', entry, only, r);
  const after = plain(W.keep);
  W.useSeason(null);
  return { before, after };
}

test('a decor place keeps its lent and still marks on the page, so fitsPlace keeps the owner\'s items out of a lent place and a moving one out of a still place', () => {
  const D = PAGE.KW.scenes.battlement.decor, lib = PAGE.KW.pack;
  assert.deepEqual(plain(D.season1), { kind: 'hang', x: 160, y: 417, w: 64, h: 72, lent: true, still: true });
  assert.deepEqual(plain(D.season2), { kind: 'surface', x: 880, y: 464, w: 48, h: 48, lent: true });
  assert.deepEqual(plain(W.decorPlaces('camp').season1), { kind: 'hang', x: 200, y: 386, w: 64, h: 84, lent: true, still: true });
  // a decoration place carries neither mark, as before 1.10
  for (const n of SCENES) for (const p of Object.keys(W.decorPlaces(n)).filter(q => !/^season/.test(q))) assert.deepEqual(Object.keys(W.decorPlaces(n)[p]), ['kind', 'x', 'y', 'w', 'h'], n + '.' + p);
  assert.ok(Object.isFrozen(D.season1) && Object.isFrozen(D));
  // what the settings screen's Decorate page asks of each place (fitsPlace, as settings.js asks it)
  const fits = (d, s, p) => lib.fitsPlace(W.decorationOf(M(d)), W.decorPlaces(s)[p]);
  assert.deepEqual([fits('lantern', 'battlement', 'season2'), fits('herbs', 'battlement', 'season1'), fits('season.wreath', 'battlement', 'season1')], [false, false, true]);
  assert.deepEqual([fits('season.candles', 'battlement', 'season1'), fits('season.candles', 'battlement', 'season2'), fits('season.candles', 'battlement', 'decor1')], [false, true, true]);
  // and so does the layout: an owned item in a lent place does not fit, and a lent one is nobody's
  W.useSeason(null);
  W.useKeep('medieval', { placed: { battlement: { season2: M('candle') }, camp: { decor2: M('season.wreath') } } }, false, realm(true, { camp: { season1: M('cask') } }));
  assert.deepEqual(plain(W.keep.ignored), [
    { scene: 'battlement', place: 'season2', decoration: M('candle'), reason: 'it does not fit the place' },
    { scene: 'camp', place: 'decor2', decoration: M('season.wreath'), reason: 'the world does not own it' },
    { scene: 'camp', place: 'season1', decoration: M('cask'), reason: 'it does not fit the place', by: 'knight' }]);
  // a lent decoration the realm says is owned is still nobody's, and never in the stores
  W.useKeep('medieval', { placed: { camp: { decor2: M('season.wreath') } } }, false, { on: false, owned: [M('season.wreath')], knight: {} });
  assert.deepEqual([W.keep.ignored[0].reason, plain(W.keep.stores).filter(d => /season/.test(d))], ['the world does not own it', []]);
});

test('the season is laid last, in each place still empty: it moves nothing, replaces nothing, and its lent places always show it', () => {
  assert.deepEqual(plain(W.seasonsOf('medieval')), ['midwinter']);
  for (const [says, entry, only, r] of FILLINGS) {
    const { before, after } = both(entry, only, r);
    // nothing of the season with it off, and the rest as it was
    assert.equal('lent' in before, false, says);
    assert.deepEqual(Object.assign({}, after, { placed: before.placed, lent: undefined, stores: before.stores }), Object.assign({}, before, { lent: undefined }), says);
    // everything placed before is where it was
    for (const s of Object.keys(before.placed)) for (const p of Object.keys(before.placed[s])) assert.equal(after.placed[s][p], before.placed[s][p], `${says}: ${s}.${p}`);
    // what is new is exactly the layout's, in the places that were empty, and the keep says so
    const added = {};
    for (const s of Object.keys(LAYOUT)) for (const p of Object.keys(LAYOUT[s])) if (!(before.placed[s] && p in before.placed[s])) (added[s] = added[s] || {})[p] = LAYOUT[s][p];
    assert.deepEqual(after.lent, { season: 'midwinter', from: '2026-12-01', to: '2027-01-01', placed: added }, says);
    for (const s of Object.keys(after.placed)) for (const p of Object.keys(after.placed[s])) if (!(before.placed[s] && p in before.placed[s])) assert.equal(added[s][p], after.placed[s][p], `${says}: ${s}.${p}`);
    // nothing the owner or the knight has can go in a lent place, so the season shows in each one
    // that dc= leaves empty; and nothing of the season is in the stores
    for (const s of Object.keys(LENT_PLACES)) for (const p of LENT_PLACES[s]) if (!(only && entry.placed[s] && p in entry.placed[s])) assert.equal(after.placed[s][p], LAYOUT[s][p], `${says}: ${s}.${p}`);
    assert.deepEqual(after.stores, before.stores, says);
    assert.ok(Object.keys(LAYOUT).every(s => Object.keys(added[s] || {}).length), says + ': something of the season in every scene it lays');
  }
  // the order: the owner's, the knight's, the trophies, the world's default, then the season. The
  // battlement's decoration place takes the candles only when all four leave it empty.
  const at = (entry, r) => both(entry, false, r).after.placed.battlement.decor1;
  assert.deepEqual([at(null, null), at({ placed: { battlement: { decor1: M('cask') } } }, null), at({ placed: {}, away: [M('lantern')] }, realm(true, { battlement: { decor1: M('cask') } })),
    at({ placed: {}, away: [M('lantern')] }, null)], [M('lantern'), M('cask'), M('cask'), M('season.candles')]);
});

test('a scene keys and draws what the season placed as any decoration, and nothing of it once the season goes', () => {
  const m = load(), s = stateIn(m.KW, 'battlement'), sc = m.KW.scenes.battlement;
  m.W.useSeason(null);
  m.W.useKeep('medieval', { placed: {}, away: OWNED }, false, null);
  const bare = sc.key(s);
  assert.doesNotMatch(bare, /\|d:/);
  assert.equal(m.W.useSeason(...MID), true);
  assert.equal(m.W.useSeason(...MID), false, 'the same season again is no change');
  assert.equal(m.W.useKeep('medieval', { placed: {}, away: OWNED }, false, null), true, 'a change of season is a change of what is drawn');
  assert.equal(sc.key(s), bare + '|d:decor1=kw.medieval/season.candles,season1=kw.medieval/season.wreath,season2=kw.medieval/season.candles');
  // the candles' flames move, in each of the two places; the wreath is still
  assert.equal(sc.cost, m.W.withoutDecor(() => sc.cost) + 2 * m.W.decorationOf(M('season.candles')).movingCost);
  assert.match(m.calls(() => sc.paint(s)), /./);
  // the dates alone are a change of the season, and of nothing drawn
  assert.equal(m.W.useSeason('midwinter', '2027-12-01', '2028-01-01'), true);
  assert.equal(m.W.useKeep('medieval', { placed: {}, away: OWNED }, false, null), false);
  assert.deepEqual(plain(m.W.keep.lent).from, '2027-12-01');
  // gone: a season the page does not know is none
  assert.equal(m.W.useSeason('christmas'), true);
  assert.equal(m.W.useKeep('medieval', { placed: {}, away: OWNED }, false, null), true);
  assert.equal(sc.key(s), bare);
});

test('with no season, a season the world lays out none of, or a world with no seasons, every scene draws exactly as the pack of 1.9 draws it today', () => {
  const today = load([SHIPPED]);
  today.W.useKeep('medieval', null, false, null);
  const was = scenesOut(today), keep = plain(today.W.keep);
  assert.deepEqual(plain(today.W.seasonsOf('medieval')), []);
  // the pack of 1.9 with Midwinter on: it has no seasons, so nothing changes
  today.W.useSeason(...MID);
  assert.equal(today.W.useKeep('medieval', null, false, null), false);
  assert.deepEqual([plain(today.W.keep), scenesOut(today)], [keep, was]);
  // the pack of 1.10 with none, and with Halloween, which it lays out nothing for
  const m = load();
  for (const id of [null, 'halloween']) {
    m.W.useSeason(id, null, null);
    m.W.useKeep('medieval', null, false, null);
    assert.deepEqual([plain(m.W.keep), scenesOut(m)], [keep, was], String(id));
  }
  // another world with no seasons of its own takes nothing of the medieval world's
  const env = JSON.parse(SEASONED), p = env.pack;
  p.id = 'kw.example'; p.name = 'Example'; delete p.worlds['world.medieval'].seasons;
  const two = load([SEASONED, JSON.stringify(env)]);
  two.W.useSeason(...MID);
  two.W.useKeep('kw.example/world.medieval', null, false, null);
  assert.deepEqual([plain(two.W.seasonsOf('kw.example/world.medieval')), 'lent' in two.W.keep], [[], false]);
  assert.ok(!JSON.stringify(two.W.keep.placed).includes('season.'));
});

test('the page lays a season of its own list alone: a layout under any other id is kept in the pack and never laid', () => {
  const yule = { layout: { camp: { season1: 'season.wreath' }, battlement: { season2: 'season.candles' } } };
  const m = load([seasonPack(p => { Object.assign(p.worlds['world.medieval'].seasons, { yule, bonfire: yule, stpatrick: yule }); })]);
  // those on the list, in its order and not the pack's
  assert.deepEqual(plain(m.W.seasonsOf('medieval')), ['midwinter', 'stpatrick', 'bonfire']);
  m.W.useSeason(null);
  m.W.useKeep('medieval', null, false, null);
  const keep = plain(m.W.keep);
  // put in use by name, as a collector that wrote it would ask, it is no season
  for (const id of ['yule', 'constructor', 'toString']) {
    assert.equal(m.W.useSeason(id, '2026-12-21', '2026-12-22'), false, id);
    assert.equal(m.W.useKeep('medieval', null, false, null), false, id);
    assert.deepEqual(plain(m.W.keep), keep, id);
  }
  // the same layout under an id of the list is laid
  assert.equal(m.W.useSeason('bonfire', '2026-11-05', '2026-11-05'), true);
  assert.equal(m.W.useKeep('medieval', null, false, null), true);
  assert.deepEqual(plain(m.W.keep.lent), { season: 'bonfire', from: '2026-11-05', to: '2026-11-05',
    placed: { camp: { season1: M('season.wreath') }, battlement: { season2: M('season.candles') } } });
});

test('a placement of the season the page cannot use is left out with its reason and by: \'season\', and the rest laid', () => {
  // a pack whose camp the page draws from code: its places are gone, so the season's wreath there is
  // left out; the battlement's are laid
  const m = load();
  m.W.useSeason(...MID);
  const camp = m.KW.scenes.camp;
  m.KW.scenes.camp = Object.assign({}, camp, { decor: undefined });
  m.W.useKeep('medieval', null, false, null);
  assert.deepEqual(plain(m.W.keep.ignored), [{ scene: 'camp', place: 'season1', decoration: M('season.wreath'), reason: 'the scene has no such place', by: 'season' }]);
  assert.deepEqual(plain(m.W.keep.lent.placed), { battlement: { season1: M('season.wreath'), season2: M('season.candles') } });
});

/* ---- The frames across a change of season -------------------------------------------------------
   The page's scripts with the engine and the sky, whose backdrops are painted in slices over many
   frames, as on a display. Each canvas says whether it is a backdrop and whether it holds the
   season's wreath; run(ms, at) draws a frame every 50 ms and returns, for each, whether a whole
   backdrop reached the screen and whether it had the wreath. at is { <ms>: function }. */
const ALL = [...fs.readFileSync(path.join(WEB, 'index.html'), 'utf8').matchAll(/<script src="([^"?]+)"><\/script>/g)].map(x => x[1])
  .filter(f => !f.startsWith('packs/') && !['js/settings.js', 'js/bestiary.js', 'js/demo.js', 'js/main.js'].includes(f));
function wall(hour) {
  const made = [];
  // each reading of the clock takes 5 ms, so a backdrop is painted over several frames, as on a display
  let seen = null, clock = 0;
  function canvas() {
    const cv = { width: 0, height: 0, backdrop: false, wreath: false }, own = { globalAlpha: 1 }, stack = [];
    const ctx = new Proxy(own, { get(o, k) {
      if (k in o) return o[k];
      if (k === 'canvas') return cv;
      if (k === 'save') return () => stack.push(o.globalAlpha);
      if (k === 'restore') return () => { o.globalAlpha = stack.pop(); };
      if (k === 'drawImage') return from => { if (cv === main && seen && from.backdrop && o.globalAlpha > 0.999) { seen.backdrop = true; seen.wreath = seen.wreath || from.wreath; } };
      return () => ({ addColorStop() {} });
    } });
    cv.getContext = () => ctx;
    made.push(cv);
    return cv;
  }
  const box = vm.createContext({ window: {}, console: { info() {}, warn() {}, log() {} }, performance: { now: () => (clock += 5) }, setTimeout, clearTimeout, document: { createElement: canvas } });
  const main = canvas();
  for (const f of ALL) { if (box.window.KW) box.KW = box.window.KW; vm.runInContext(fs.readFileSync(path.join(WEB, f), 'utf8'), box, { filename: f }); }
  const kw = once(box.window.KW, ALL), E = kw.engine;
  kw.hooks = {}; kw.ui = { caption() {} };
  kw.knight.start([SIGN.withoutSig(fs.readFileSync(path.join(WEB, 'packs/base.pack.json'), 'utf8'))], true, { look: {} });
  kw.world.start([SEASONED], true);
  Object.assign(kw.view, { LW: 960, LH: 600, X0: 0, Y0: 0, HL: -16, HR: 976, HT: -2, SC: 1 });
  main.width = 960; main.height = 600; E.init(main.getContext('2d'));
  // a backdrop is a canvas the scene's still layers are painted into, and has the wreath once the
  // wreath's still part is painted there
  const draw = kw.pack.drawDecoration, paint = kw.scenes.battlement.paintLayer;
  kw.pack.drawDecoration = (dec, part, x, y, t, D) => { if (dec.lent && dec.movingCost === 0 && part === 'still') D.getCtx().canvas.wreath = true; return draw(dec, part, x, y, t, D); };
  kw.scenes.battlement.paintLayer = (s, i) => { kw.draw.getCtx().canvas.backdrop = true; paint(s, i); };
  kw.world.useKeep('medieval', null, false, null);
  const sun = Array.from({ length: 3 }, (_, i) => [new Date(2026, 11, 19 + i, 8, 4).getTime(), new Date(2026, 11, 19 + i, 15, 53).getTime()]);
  const day = new Date(2026, 11, 20).getTime() + hour * 3600000, p = { kw, t: 0,
    run(ms, at = {}) {
      const out = [], from = p.t;
      for (; p.t < from + ms; p.t += 50) {
        for (const k of Object.keys(at)) if (p.t - from >= +k) { at[k](); delete at[k]; }
        E.input.w = kw.state.IDLE; E.input.is = 'battlement'; E.input.sky = { off: false, sun, now: 'clear', wind: 'calm', clock: day + p.t, flash: false, ago: null };
        seen = { t: p.t - from, backdrop: false, wreath: false }; E.draw(p.t);
        out.push(seen); seen = null;
      }
      return out;
    } };
  return p;
}

test('a change of season paints the new backdrop in slices while the old one stays on screen, with no frame without one: settle() alone, never E.invalidate()', () => {
  // as main.js's settle() lays it: the season, then the layout
  const lay = kw => () => { kw.world.useSeason(...MID); kw.world.useKeep('medieval', null, false, null); };
  const shown = L => L.map(f => (f.backdrop ? (f.wreath ? 'W' : 'b') : '-')).join('');
  for (const [says, hour] of [['night', 22], ['day', 12], ['the turn to dusk', 15.6]]) {
    const p = wall(hour);
    // the scene's own fade in from black is over well within two seconds
    p.run(2000);
    // the season comes at 500 ms, the eleventh frame
    const L = p.run(4000, { 500: lay(p.kw) }), first = L.findIndex(f => f.wreath);
    assert.ok(L.every(f => f.backdrop), says + ': a frame without its backdrop: ' + shown(L));
    assert.ok(first > 11, says + ': the old backdrop stands in while the new one is painted: ' + shown(L));
    assert.ok(L.slice(first).every(f => f.wreath), says + ': once in, the season stays: ' + shown(L));
  }
  // the same change with E.invalidate(), which forgets the backdrop standing in, paints the new one
  // whole in the frame of the change, the hitch the slices are there to spare: the test sees it
  const q = wall(22);
  q.run(2000);
  const L = q.run(2000, { 500: () => { lay(q.kw)(); q.kw.engine.invalidate(); } });
  assert.equal(L.findIndex(f => f.wreath), 10, shown(L));
});
