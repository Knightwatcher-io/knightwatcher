// Tests for the upgrades on the page (docs/world-loading.md, Upgrades; web/js/world.js): each layer that
// waits on an upgrade drawn exactly when it is up, owned and not put away; the backdrop's key for each
// mix; nothing owned drawing what the pack of 1.10 draws; withoutDecor() drawing the plain scene; a
// scene that is bought, compiled from the pack alone and in no list until it is open; the realm open,
// off, reset and restored; what waits for its moment and the line it is said in; and, with the engine
// and the sky, a purchase painted in slices with the old backdrop on screen, and the turn to a scene
// for a whole turn. Run with:
// node --test tests/web/world-upgrades.test.js
//
// The page's scripts run under Node in a sandbox with a pack of format 1.11 (fixtures/upgrade-pack.js),
// the shipped pack with its own upgrades taken off and five upgrades and a tavern added in memory, and
// beside it the shipped pack with its own taken off, of format 1.10, which draws the stored records of
// tests/web/scenes.test.js as the shipped pack does with nothing owned. What is owned is invented.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { once } = require('./fixtures/once.js');
const { SHIPPED, upgradePack } = require('./fixtures/upgrade-pack.js');
const SIGN = require('../../tools/sign-pack.js');

const WEB = path.join(__dirname, '../../web');
const UPGRADED = upgradePack();
const SCRIPTS = ['js/draw.js', 'js/sprites.js', 'js/effects.js', 'js/props.js', 'js/cat.js', 'js/knight.js', 'js/scenes/battlement.js', 'js/scenes/camp.js', 'js/scenes/house.js',
  'js/scenes/yard.js', 'js/scenes/cellar.js', 'js/scenes/smithy.js', 'js/scenes/court.js', 'js/ed25519.js', 'js/pack.js', 'js/world.js', 'packs/base.pack.js', 'js/state.js'];
const plain = v => JSON.parse(JSON.stringify(v));
const M = d => 'kw.medieval/' + d;
const SCENES = ['battlement', 'camp', 'yard', 'house', 'smithy', 'cellar', 'court'];
const [PALISADE, FLAG, CANOPY, WALL, TAVERN] = ['home.palisade', 'home.flag', 'home.canopy', 'home.stonewall', 'home.tavern'].map(M);
/* What each upgrade's layer draws first, as the context writes it: the fixture's rects. */
const MARK = { [PALISADE]: 'fillRect 300 150 420 40', [WALL]: 'fillRect 300 120 480 70', [FLAG]: 'fillRect 470 20 4 120', [CANOPY]: 'fillRect 80 330 8 150' };

/* The page's scripts drawing into a context that writes one line per call, with the world started
   from texts (the pack of 1.11 when left out). edit, when given, changes the data of kw.medieval as
   the library reads it, a copy the compiler then takes as it is, and sells, when given, adds to the
   upgrades the library gives, past its checks. calls(fn) gives the calls fn makes. */
function load(texts, edit, dev = true, sells) {
  const log = [], lines = [];
  const ctx = new Proxy({}, {
    set(_, k, v) { log.push(String(k) + ' ' + v); return true; },
    get(_, k) { return (...a) => { log.push([String(k), ...a].join(' ')); return { addColorStop() {} }; }; }
  });
  const box = vm.createContext({ window: {}, console: { info: l => lines.push(l), warn: l => lines.push(l) }, document: { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) } });
  for (const f of SCRIPTS) { if (box.window.KW) box.KW = box.window.KW; vm.runInContext(fs.readFileSync(path.join(WEB, f), 'utf8'), box, { filename: f }); }
  const KW = once(box.window.KW);
  if (edit || sells) {
    const lib = KW.pack, cache = new Map();
    KW.pack = Object.assign({}, lib, { read(t, o) {
      const r = lib.read(t, o);
      if (!r.ok || r.id !== 'kw.medieval') return r;
      if (!cache.has(t)) { const d = plain(r.data); if (edit) edit(d); cache.set(t, d); }
      return Object.assign({}, r, { data: cache.get(t) }, sells ? { upgrades: Object.assign({}, r.upgrades, sells) } : {});
    } });
  }
  KW.knight.start([], false); lines.length = 0;
  KW.world.start(texts || [UPGRADED], dev); KW.draw.setCtx(ctx);
  KW.devices = KW.devices || { draw() {} };
  KW.knight.swing = () => log.push('swing');
  const calls = fn => { log.length = 0; fn(); return log.join('\n'); };
  return { KW, W: KW.world, calls, lines };
}

/* The engine's state for the scene name, the knight idle at the scene's spot; picture for the
   settings screen's pictures, tv with the television on. */
function stateIn(KW, name, o = {}) {
  const sc = KW.scenes[name], V = KW.view, k = KW.knight.pose('idle', 0, false);
  k.floor = V.HFL; k.helmet = sc.helmet !== false; k.x = sc.spot * V.U;
  return Object.assign({ w: KW.state.IDLE, devices: [], places: sc.places, tv: !!o.tv, set: sc.tv || null, spot: sc.spot * V.U, kx: k.x, o: k, here: null, inBed: false, helmOff: k.helmet === false, strike: false,
    phase: 'night', fair: true, patron: { id: 'a', skin: null, hair: null, robe: null } }, o.picture ? { picture: true } : {});
}
/* What the scene name draws for the state: its backdrop, its frame at two moments and its over
   layers, each asked for twice and the second kept, since a first call may make a canvas. */
function drawn(m, name, o) {
  const sc = m.KW.scenes[name], s = stateIn(m.KW, name, o), twice = fn => { m.calls(fn); return m.calls(fn); };
  return { paint: sc.paint ? twice(() => sc.paint(s)) : '', draw: [0, 650].map(t => twice(() => sc.draw(t, s))), over: sc.over ? twice(() => sc.over(0, s)) : '' };
}
const all = d => [d.paint].concat(d.draw, d.over).join('\n');

/* A realm that owns owned, on and not open unless o says otherwise. */
const realm = (owned, o = {}) => Object.assign({ on: true, open: false, owned, knight: {}, trophies: [], admin: null }, o);
/* The subsets of list. */
const subsets = list => list.reduce((acc, x) => acc.concat(acc.map(s => s.concat([x]))), [[]]);
const FOUR = [PALISADE, FLAG, CANOPY, WALL];

// ---- What is drawn -----------------------------------------------------------------------------------

test('each layer that waits on an upgrade is drawn exactly while it is owned and not put away, on the wall and in a picture', () => {
  const m = load();
  // with time frozen nothing waits for its moment, so each mix is drawn as heard
  m.KW.hooks = { frozen: true };
  let n = 0;
  for (const owned of subsets(FOUR)) for (const away of subsets(owned)) {
    m.W.useKeep('medieval', { placed: {}, away }, false, realm(owned));
    const up = d => owned.includes(d) && !away.includes(d), says = 'owned ' + owned + ', away ' + away;
    for (const picture of [false, true]) {
      // each drawing once: what is asked is whether the layer's first shape is drawn
      const one = (n, fn, o) => { const sc = m.KW.scenes[n], st = stateIn(m.KW, n, Object.assign({ picture }, o)); return m.calls(() => fn(sc, st)); };
      const yard = one('yard', (sc, st) => sc.paint(st)), flag = one('battlement', (sc, st) => sc.draw(0, st));
      const house = one('house', (sc, st) => sc.draw(0, st)), tv = one('house', (sc, st) => sc.draw(0, st), { tv: true });
      assert.equal(yard.includes(MARK[PALISADE]), up(PALISADE) && !up(WALL), says);
      assert.equal(yard.includes(MARK[WALL]), up(WALL), says);
      assert.equal(flag.includes(MARK[FLAG]), up(FLAG), says);
      assert.equal(house.includes(MARK[CANOPY]), up(CANOPY), says);
      // the canopy's layer waits on the television being off as well
      assert.equal(tv.includes(MARK[CANOPY]), false, says);
    }
    n++;
  }
  assert.equal(n, 81);
  assert.deepEqual(plain(m.W.upgrades.held), []);
});

test('the backdrop\'s key is different for each mix the still layers read and the same for equal ones, and useKeep says when what is drawn changed', () => {
  const m = load();
  m.KW.hooks = { frozen: true };
  const keys = new Map(), others = new Set();
  let last = null;
  for (const owned of subsets(FOUR)) for (const away of subsets(owned)) {
    const changed = m.W.useKeep('medieval', { placed: {}, away }, false, realm(owned)), up = FOUR.filter(d => owned.includes(d) && !away.includes(d));
    // the yard's backdrop shows the palisade, the wall or neither: with the wall up the palisade
    // owned or not draws alike, so the two share a key
    const shows = String([up.includes(PALISADE) && !up.includes(WALL), up.includes(WALL)]), key = m.KW.scenes.yard.key(stateIn(m.KW, 'yard'));
    if (keys.has(shows)) assert.equal(keys.get(shows), key, shows); else keys.set(shows, key);
    for (const n of SCENES.filter(s => s !== 'yard')) others.add(n + ' ' + m.KW.scenes[n].key(stateIn(m.KW, n)));
    // a different set of upgrades up changes what is drawn; the same set heard again does not
    if (last !== null) assert.equal(changed, last !== String(up), String(up));
    assert.equal(m.W.useKeep('medieval', { placed: {}, away }, false, realm(owned)), false);
    last = String(up);
  }
  // three backdrops the yard's still layers draw, each its own key
  assert.equal(keys.size, 3);
  assert.equal(new Set(keys.values()).size, 3);
  // the other scenes' backdrops read no upgrade: one key each, whatever is owned
  assert.equal(others.size, SCENES.length - 1);
});

test('with nothing owned, or everything put away, every scene makes the calls the pack of 1.10 makes, which the stored records hold', () => {
  const up = load(), was = load([SHIPPED]);
  const everything = subsets(FOUR).pop().concat([TAVERN]);
  for (const [says, entry, r] of [['nothing owned, decorations bought', null, realm([M('tankard'), M('cask')])], ['everything owned and put away', { placed: {}, away: everything }, realm(everything)]]) {
    up.W.useKeep('medieval', entry, false, r); was.W.useKeep('medieval', entry, false, r);
    for (const n of SCENES) for (const tv of n === 'house' ? [false, true] : [false]) assert.deepEqual(drawn(up, n, { tv }), drawn(was, n, { tv }), says + ': ' + n + (tv ? ' with the television on' : ''));
    // the other scenes' keys are what they were
    for (const n of SCENES.filter(s => s !== 'yard')) assert.equal(up.KW.scenes[n].key(stateIn(up.KW, n)), was.KW.scenes[n].key(stateIn(was.KW, n)), n);
  }
});

test('withoutDecor() draws the plain scene: no upgrade and no decoration, whatever is owned', () => {
  const up = load(), was = load([SHIPPED]);
  up.KW.hooks = { frozen: true };
  up.W.useKeep('medieval', null, false, realm([], { open: true }));
  was.W.useKeep('medieval', null, false, null);
  assert.ok(all(drawn(up, 'yard')).includes(MARK[WALL]) && all(drawn(up, 'battlement')).includes(MARK[FLAG]));
  for (const n of SCENES) for (const picture of [false, true]) {
    assert.deepEqual(up.W.withoutDecor(() => drawn(up, n, { picture })), was.W.withoutDecor(() => drawn(was, n, { picture })), n);
    assert.equal(up.W.withoutDecor(() => up.KW.scenes[n].key(stateIn(up.KW, n, { picture }))), up.W.withoutDecor(() => up.KW.scenes[n].key(stateIn(up.KW, n))), n);
  }
  // and once out of it, the upgrades are drawn again
  assert.ok(all(drawn(up, 'yard')).includes(MARK[WALL]));
});

// ---- A scene that is bought ----------------------------------------------------------------------

test('a scene that is bought is compiled from the pack alone, and is in no list until its upgrade is owned and not put away', () => {
  const m = load(), K = m.KW, W = m.W;
  assert.equal(m.lines.pop(), 'knightwatcher: the scenes battlement, camp, yard, cellar, smithy, house, court and tavern are drawn from the pack kw.medieval 0.19.0, unsigned');
  assert.equal(W.status.scenes.tavern, 'pack');
  // by its name and its long name, neither of them listed
  assert.ok(K.scenes.tavern && K.scenes.tavern === K.scenes['kw.medieval/tavern']);
  assert.deepEqual(Object.keys(K.scenes).sort(), SCENES.slice().sort());
  assert.ok(W.decorPlaces('tavern'));
  assert.deepEqual(plain(W.upgradeOf(TAVERN)), { long: TAVERN, name: 'Tavern', scene: 'tavern', price: 12000, view: [0, 0, 900, 600], after: null, opens: true });
  assert.deepEqual(plain(W.upgradeOf(WALL)).after, PALISADE);
  const is = () => [W.closed('tavern'), plain(W.opened()), plain(W.opened(true))];
  // owned by nobody, owned and put away, with the realm on or off
  W.useKeep('medieval', null, false, null);
  assert.deepEqual(is(), [true, [], []]);
  W.useKeep('medieval', { placed: {}, away: [TAVERN] }, false, realm([TAVERN]));
  assert.deepEqual(is(), [true, [], []]);
  // owned at load: open at once
  W.useKeep('medieval', null, false, realm([TAVERN]));
  assert.deepEqual(is(), [false, ['tavern'], ['tavern']]);
  assert.deepEqual(Object.keys(K.scenes).sort(), SCENES.slice().sort());
  W.useKeep('medieval', null, false, realm([TAVERN], { on: false }));
  assert.deepEqual(is(), [false, ['tavern'], ['tavern']]);
  // a scene of the base world is never closed
  for (const n of SCENES) assert.equal(W.closed(n), false, n);
  // started again, nothing is up until the realm is heard again, and the tavern is again by its names alone
  W.start([UPGRADED], true);
  assert.ok(K.scenes.tavern && !Object.keys(K.scenes).includes('tavern'));
});

test('without the pack a bought scene is left out: refused, or of format 1.10, nothing opens; one that cannot be compiled or throws is left out with its line', () => {
  // refused on a deployed page: the code scenes, and no tavern even with it owned
  const code = load([UPGRADED], null, false);
  code.W.useKeep('medieval', null, false, realm([TAVERN, PALISADE]));
  assert.equal(code.KW.scenes.tavern, undefined);
  assert.deepEqual(plain([code.W.opened(), code.W.opened(true), code.W.upgrades.up]), [[], [], []]);
  const was = load([SHIPPED]);
  was.W.useKeep('medieval', null, false, realm([TAVERN]));
  assert.deepEqual([was.KW.scenes.tavern, plain(was.W.opened(true)), plain(was.W.upgradeList())], [undefined, [], []]);
  // a tavern that does not compile
  const bad = load(undefined, d => { d.scenes.tavern.pole = { x: 1 }; });
  assert.equal(bad.KW.scenes.tavern, undefined);
  assert.ok(bad.lines.includes('knightwatcher: the scene tavern is left out: it could not be compiled: scenes.tavern.pole: the scene\'s pole is not built in this engine yet'), bad.lines.join('\n'));
  bad.W.useKeep('medieval', null, false, realm([TAVERN]));
  assert.deepEqual(plain(bad.W.opened(true)), []);
  // a tavern that throws while drawing goes from the next frame, and so leaves the rotation
  const BOMB = { k: 'fx', fx: 'horseshoe', p: [0, 0], r: null };
  const boom = load(undefined, d => { d.scenes.tavern.moving[0].shapes.push(BOMB); });
  boom.W.useKeep('medieval', null, false, realm([TAVERN]));
  assert.deepEqual(plain(boom.W.opened(true)), ['tavern']);
  const sc = boom.KW.scenes.tavern, changes = boom.W.changes;
  sc.draw(0, stateIn(boom.KW, 'tavern'));
  assert.equal(boom.KW.scenes.tavern, undefined);
  assert.equal(boom.KW.scenes['kw.medieval/tavern'], undefined);
  assert.deepEqual([plain(boom.W.opened(true)), boom.W.changes > changes], [[], true]);
  assert.match(boom.lines.pop(), /^knightwatcher: the scene tavern is left out: it threw while drawing: /);
  assert.equal(boom.W.catalogue().scenes['kw.medieval/tavern'], undefined);
});

// ---- Open, off, reset, restore, and what waits -----------------------------------------------------

test('the realm open puts every upgrade up for nothing, off keeps what was bought, a reset takes everything down and a restore puts its own up, none of them waiting', () => {
  const m = load(), W = m.W, up = () => [plain(W.upgrades.up).sort(), plain(W.upgrades.held), plain(W.opened(true))];
  // the realm's last admin answer: a later one with another id is a restore or a reset
  W.useKeep('medieval', null, false, realm([PALISADE], { admin: { id: 'e'.repeat(32), ok: true } }));
  assert.deepEqual(up(), [[PALISADE], [], []]);
  // open: every one, and the tavern in the rotation; turned off again, what was never bought goes
  W.useKeep('medieval', null, false, realm([PALISADE], { open: true }));
  assert.deepEqual(up(), [[CANOPY, FLAG, PALISADE, WALL, TAVERN].sort(), [], ['tavern']]);
  W.useKeep('medieval', { placed: {}, away: [FLAG] }, false, realm([PALISADE], { open: true }));
  assert.ok(!W.upgrades.up.includes(FLAG));
  W.useKeep('medieval', null, false, realm([PALISADE]));
  assert.deepEqual(up(), [[PALISADE], [], []]);
  // off: what was bought stays, and the switches work
  W.useKeep('medieval', null, false, realm([PALISADE, TAVERN], { admin: { id: 'c'.repeat(32), ok: true } }));
  W.useKeep('medieval', null, false, { on: false, owned: [PALISADE, TAVERN], knight: {}, trophies: [] });
  assert.deepEqual(up(), [[PALISADE, TAVERN].sort(), [], ['tavern']]);
  W.useKeep('medieval', { placed: {}, away: [TAVERN] }, false, { on: false, owned: [PALISADE, TAVERN], knight: {}, trophies: [] });
  assert.deepEqual(up(), [[PALISADE], [], []]);
  // a reset: nothing owned, the scenes plain and the tavern closed, what was put away kept in the keep
  W.useKeep('medieval', { placed: {}, away: [FLAG] }, false, realm([], { admin: { id: 'a'.repeat(32), ok: true } }));
  assert.deepEqual(up(), [[], [], []]);
  assert.equal(W.closed('tavern'), true);
  // a restore: what the file owns is up at once, with no moment
  W.useKeep('medieval', { placed: {}, away: [FLAG] }, false, realm([PALISADE, FLAG, TAVERN, CANOPY], { admin: { id: 'b'.repeat(32), ok: true } }));
  assert.deepEqual(up(), [[CANOPY, PALISADE, TAVERN].sort(), [], ['tavern']]);
  // the same answer heard again is no restore: a purchase after it waits
  W.useKeep('medieval', { placed: {}, away: [FLAG] }, false, realm([PALISADE, FLAG, TAVERN, CANOPY, WALL], { admin: { id: 'b'.repeat(32), ok: true } }));
  assert.deepEqual(up()[1], [WALL]);
});

test('an upgrade bought while the page is open waits for its moment, oldest first, left out on the wall and drawn in a picture; none for what was owned at load, a switch pressed or with time frozen', () => {
  const m = load(), W = m.W, K = m.KW, wall = n => all(drawn(m, n)), pic = n => all(drawn(m, n, { picture: true }));
  // the first realm heard: everything it owns is up, nothing waits
  W.useKeep('medieval', null, false, realm([PALISADE]));
  assert.deepEqual([plain(W.upgrades.wall), plain(W.upgrades.held), W.upgradeDue()], [[PALISADE], [], null]);
  // three bought at once, in the order the realm lists them, the tavern among them
  const yardKey = K.scenes.yard.key(stateIn(K, 'yard'));
  assert.equal(W.useKeep('medieval', null, false, realm([PALISADE, WALL, TAVERN, FLAG])), true);
  assert.deepEqual(plain(W.upgrades.held), [WALL, TAVERN, FLAG]);
  assert.deepEqual([W.closed('tavern'), plain(W.opened()), plain(W.opened(true))], [true, ['tavern'], []]);
  // on the wall the yard is as it was; a picture of it has the wall already
  assert.equal(K.scenes.yard.key(stateIn(K, 'yard')), yardKey);
  assert.ok(wall('yard').includes(MARK[PALISADE]) && !wall('yard').includes(MARK[WALL]));
  assert.ok(pic('yard').includes(MARK[WALL]) && !pic('yard').includes(MARK[PALISADE]));
  assert.ok(!wall('battlement').includes(MARK[FLAG]) && pic('battlement').includes(MARK[FLAG]));
  // the first: its line and its scene; then shown, and the yard's key moves
  const first = W.upgradeDue();
  assert.deepEqual([first.long, first.scene, first.line], [WALL, 'yard', 'NEW IN THE YARD · STONE WALL']);
  assert.equal(W.upgradeShown(WALL), true);
  assert.equal(W.upgradeShown(WALL), false);
  assert.notEqual(K.scenes.yard.key(stateIn(K, 'yard')), yardKey);
  assert.ok(wall('yard').includes(MARK[WALL]));
  assert.deepEqual([W.upgradeDue().long, W.upgradeDue().line], [TAVERN, 'THE TAVERN IS OPEN']);
  W.upgradeShown(TAVERN);
  assert.deepEqual([W.closed('tavern'), plain(W.opened(true))], [false, ['tavern']]);
  // the same realm heard again adds nothing
  W.useKeep('medieval', null, false, realm([PALISADE, WALL, TAVERN, FLAG]));
  assert.deepEqual(plain(W.upgrades.held), [FLAG]);
  // put away while it waits, it no longer waits, and brought back it is up at once: a switch is no purchase
  W.useKeep('medieval', { placed: {}, away: [FLAG] }, false, realm([PALISADE, WALL, TAVERN, FLAG]));
  assert.deepEqual([plain(W.upgrades.held), W.upgradeDue()], [[], null]);
  W.useKeep('medieval', null, false, realm([PALISADE, WALL, TAVERN, FLAG]));
  assert.deepEqual([plain(W.upgrades.held), wall('battlement').includes(MARK[FLAG])], [[], true]);
  // bought while put away (the Shop takes it out of away first): nothing to show
  W.useKeep('medieval', { placed: {}, away: [CANOPY] }, false, realm([PALISADE, WALL, TAVERN, FLAG, CANOPY]));
  assert.deepEqual(plain(W.upgrades.held), []);
  // a decoration bought waits for nothing here
  W.useKeep('medieval', null, false, realm([PALISADE, WALL, TAVERN, FLAG, CANOPY, M('tankard')]));
  assert.deepEqual(plain(W.upgrades.held), []);
  // with time frozen nothing waits, and what waited is drawn
  const f = load();
  f.W.useKeep('medieval', null, false, realm([]));
  f.W.useKeep('medieval', null, false, realm([FLAG]));
  assert.deepEqual(plain(f.W.upgrades.held), [FLAG]);
  f.KW.hooks = { frozen: true };
  f.W.useKeep('medieval', null, false, realm([FLAG, CANOPY]));
  assert.deepEqual([plain(f.W.upgrades.held), plain(f.W.upgrades.wall)], [[], [FLAG, CANOPY]]);
  // a realm not yet heard (no state file) is no first hearing: what the first file owns waits for nothing
  const w = load();
  w.W.useKeep('medieval', null, false, null);
  w.W.useKeep('medieval', null, false, realm([FLAG, TAVERN]));
  assert.deepEqual([plain(w.W.upgrades.held), plain(w.W.opened(true))], [[], ['tavern']]);
  // nor is a realm whose purse could not be read
  w.W.useKeep('medieval', null, false, { on: true, open: false, problem: 'damaged', admin: null, purse: null });
  w.W.useKeep('medieval', null, false, realm([FLAG, TAVERN, CANOPY]));
  assert.deepEqual(plain(w.W.upgrades.held), [CANOPY]);
});

test('the line says what went up in the page\'s own words, within the 44 characters of a caption, each scene IN THE or ON THE', () => {
  const m = load([upgradePack(p => { p.upgrades['home.canopy'].name = 'Four-poster bed'; p.upgrades['home.palisade'].name = 'A palisade of sharpened oak stakes all round'; })]);
  const W = m.W;
  assert.equal(W.upgradeLine(CANOPY), 'NEW IN THE HOUSE · FOUR-POSTER BED');
  assert.equal(W.upgradeLine(FLAG), 'NEW ON THE BATTLEMENT · GREAT BANNER');
  assert.equal(W.upgradeLine(TAVERN), 'THE TAVERN IS OPEN');
  const long = W.upgradeLine(PALISADE);
  assert.equal([...long].length, W.CAPTION_MAX);
  assert.ok(long.startsWith('NEW IN THE YARD · A PALISADE OF') && long.endsWith('…'), long);
  assert.equal(W.upgradeLine(M('tankard')), '');
});

// ---- With the engine and the sky ----------------------------------------------------------------
/* The page's scripts with the engine and the sky, whose backdrops are painted in slices over many
   frames, as on a display. A backdrop canvas says whether it holds the stone wall; run(ms, at)
   draws a frame every 50 ms and returns, for each, whether a whole backdrop reached the screen, with
   the wall or not, and the scene on the wall. at is { <ms>: function }. */
const ALL = [...fs.readFileSync(path.join(WEB, 'index.html'), 'utf8').matchAll(/<script src="([^"?]+)"><\/script>/g)].map(x => x[1])
  .filter(f => !f.startsWith('packs/') && !['js/settings.js', 'js/bestiary.js', 'js/demo.js', 'js/main.js'].includes(f));
function wall(hour) {
  let seen = null, clock = 0, main = null;
  function canvas() {
    const cv = { width: 0, height: 0, backdrop: false, stone: false }, own = { globalAlpha: 1 }, stack = [];
    const ctx = new Proxy(own, { get(o, k) {
      if (k in o) return o[k];
      if (k === 'canvas') return cv;
      if (k === 'save') return () => stack.push(o.globalAlpha);
      if (k === 'restore') return () => { o.globalAlpha = stack.pop(); };
      if (k === 'fillRect') return (x, y, w, h) => { if ([x, y, w, h].join(' ') === '300 120 480 70') cv.stone = true; };
      if (k === 'drawImage') return from => { if (cv === main && seen && from.backdrop && o.globalAlpha > 0.999) { seen.backdrop = true; seen.stone = seen.stone || from.stone; } };
      return () => ({ addColorStop() {} });
    } });
    cv.getContext = () => ctx;
    return cv;
  }
  const box = vm.createContext({ window: {}, console: { info() {}, warn() {}, log() {} }, performance: { now: () => (clock += 5) }, setTimeout, clearTimeout, document: { createElement: canvas } });
  main = canvas();
  for (const f of ALL) { if (box.window.KW) box.KW = box.window.KW; vm.runInContext(fs.readFileSync(path.join(WEB, f), 'utf8'), box, { filename: f }); }
  const kw = once(box.window.KW, ALL), E = kw.engine;
  kw.hooks = {}; kw.ui = { caption() {} };
  kw.knight.start([SIGN.withoutSig(fs.readFileSync(path.join(WEB, 'packs/base.pack.json'), 'utf8'))], true, { look: {} });
  kw.world.start([UPGRADED], true);
  Object.assign(kw.view, { LW: 960, LH: 600, X0: 0, Y0: 0, HL: -16, HR: 976, HT: -2, SC: 1 });
  main.width = 960; main.height = 600; E.init(main.getContext('2d'));
  const paint = kw.scenes.yard.paintLayer;
  kw.scenes.yard.paintLayer = (s, i) => { kw.draw.getCtx().canvas.backdrop = true; paint(s, i); };
  kw.world.useKeep('medieval', null, false, realm([PALISADE]));
  const sun = Array.from({ length: 3 }, (_, i) => [new Date(2026, 11, 19 + i, 8, 4).getTime(), new Date(2026, 11, 19 + i, 15, 53).getTime()]);
  const day = new Date(2026, 11, 20).getTime() + hour * 3600000, p = { kw, t: 0, input: { is: 'yard' },
    run(ms, at = {}) {
      const out = [], from = p.t;
      for (; p.t < from + ms; p.t += 50) {
        for (const k of Object.keys(at)) if (p.t - from >= +k) { at[k](); delete at[k]; }
        Object.assign(E.input, { w: kw.state.IDLE, sky: { off: false, sun, now: 'clear', wind: 'calm', clock: day + p.t, flash: false, ago: null } }, p.input);
        seen = { t: p.t - from, backdrop: false, stone: false }; E.draw(p.t);
        seen.scene = E.scene();
        out.push(seen); seen = null;
      }
      return out;
    } };
  return p;
}
const shown = L => L.map(f => (f.backdrop ? (f.stone ? 'S' : 'b') : '-')).join('');

test('an upgrade going up on the scene on the wall paints the new backdrop in slices while the old one stays on screen, with no frame without one and no fade', () => {
  for (const [says, hour] of [['night', 22], ['day', 12]]) {
    const p = wall(hour), W = p.kw.world;
    p.run(2000);
    // bought at 300 ms, its moment at 500 ms, as main.js plays it: no E.invalidate()
    const L = p.run(4000, { 300: () => W.useKeep('medieval', null, false, realm([PALISADE, WALL])), 500: () => W.upgradeShown(WALL) }), first = L.findIndex(f => f.stone);
    assert.ok(L.every(f => f.backdrop), says + ': a frame without its backdrop: ' + shown(L));
    assert.ok(first > 11, says + ': the old backdrop stands in while the new one is painted: ' + shown(L));
    assert.ok(L.slice(first).every(f => f.stone), says + ': once up, the wall stays: ' + shown(L));
  }
});

test('the turn to a scene: from the next frame, for a whole turn, then the rest in their order; nothing while the scenes do not take turns or the scene is not among them', () => {
  const p = wall(22), E = p.kw.engine, turns = ['battlement', 'camp', 'house', 'yard', 'smithy', 'tavern'];
  p.kw.world.useKeep('medieval', null, false, realm([PALISADE, TAVERN]));
  p.kw.world.upgradeShown(TAVERN);
  p.input = { is: 'auto', turns, turnMs: 1000 };
  p.run(1500);
  assert.equal(E.scene(), 'camp');
  let L = p.run(400, { 100: () => assert.equal(E.turnTo('tavern', p.t), true) });
  assert.deepEqual(L.map(f => f.scene).join(' '), 'camp camp tavern tavern tavern tavern tavern tavern');
  // a whole turn of the tavern from the frame it came in, 20 frames of 50 ms, then the first scene again
  L = L.concat(p.run(1400));
  assert.equal(L.filter(f => f.scene === 'tavern').length, 20);
  assert.equal(L.at(-1).scene, 'battlement');
  // a scene not in the rotation, or a scene held by is=, turns nothing
  assert.equal(E.turnTo('court', p.t), false);
  Object.assign(E.input, { is: 'yard' });
  assert.equal(E.turnTo('tavern', p.t), false);
  // part way through another scene's turn
  p.input = { is: 'auto', turns, turnMs: 1000 };
  p.run(300);
  const before = E.scene();
  E.turnTo('smithy', p.t);
  L = p.run(1100);
  assert.notEqual(before, 'smithy');
  assert.deepEqual([L.filter(f => f.scene === 'smithy').length, L.at(-1).scene], [20, 'tavern']);
});

test('every scene with no code copy is in no list, bought or not; an upgrade that opens a scene with a code copy opens nothing and closes nothing', () => {
  const m = load([upgradePack(p => { p.scenes.hall = Object.assign(plain(p.scenes.camp), { name: 'Hall' }); })]);
  assert.ok(m.KW.scenes.hall && m.KW.scenes.hall === m.KW.scenes['kw.medieval/hall']);
  assert.deepEqual(Object.keys(m.KW.scenes).sort(), SCENES.slice().sort());
  assert.equal(m.W.closed('hall'), false);
  // the smithy "opened" by an upgrade: never closed, owned or not, and never in opened()
  const forge = { 'home.forge': { long: M('home.forge'), name: 'Forge', scene: 'smithy', price: 900, view: [0, 0, 900, 600], after: null, opens: true } };
  const s = load(undefined, null, true, forge);
  for (const r of [null, realm([]), realm([M('home.forge')])]) {
    s.W.useKeep('medieval', null, false, r);
    assert.deepEqual([s.W.closed('smithy'), s.W.closed('tavern'), plain(s.W.opened())], [false, true, []]);
  }
  assert.ok(Object.keys(s.KW.scenes).includes('smithy'));
});

test('a file with no realm.admin says nothing of one: only an id after another id is a restore, and a purchase across a null is kept', () => {
  const m = load(), W = m.W, admin = id => (id ? { admin: { id: id.repeat(32), ok: true } } : { admin: null });
  W.useKeep('medieval', null, false, realm([PALISADE], admin('a')));
  W.useKeep('medieval', null, false, realm([PALISADE], admin(null)));
  W.useKeep('medieval', null, false, realm([PALISADE, FLAG], admin('a')));
  assert.deepEqual(plain(W.upgrades.held), [FLAG]);
  W.useKeep('medieval', null, false, realm([PALISADE, FLAG, CANOPY], admin(null)));
  assert.deepEqual(plain(W.upgrades.held), [FLAG, CANOPY]);
  // from one id to another: a restore, nothing new waits
  W.useKeep('medieval', null, false, realm([PALISADE, FLAG, CANOPY, WALL], admin('b')));
  assert.deepEqual(plain(W.upgrades.held), [FLAG, CANOPY]);
  // a page that heard no id yet: the first is no restore
  const n = load();
  n.W.useKeep('medieval', null, false, realm([PALISADE], admin(null)));
  n.W.useKeep('medieval', null, false, realm([PALISADE, FLAG], admin('c')));
  assert.deepEqual(plain(n.W.upgrades.held), [FLAG]);
});

test('the engine\'s turns leave out a scene not loaded and a bought scene that is closed, and keep the rest of the household\'s list; TURNS only when none is left', () => {
  const p = wall(22), E = p.kw.engine;
  p.kw.world.useKeep('medieval', null, false, realm([]));
  const seen = turns => { p.input = { is: 'auto', turns, turnMs: 100 }; return [...new Set(p.run(1500).map(f => f.scene))].sort(); };
  assert.deepEqual(seen(['yard', 'tavern', 'nowhere', 'camp']), ['camp', 'yard']);
  assert.deepEqual(seen(['tavern', 'nowhere']), ['battlement', 'camp', 'house', 'smithy', 'yard']);
  // open, the tavern takes its turn, and turnTo counts it among them
  p.kw.world.useKeep('medieval', null, false, realm([TAVERN]));
  p.kw.world.upgradeShown(TAVERN);
  assert.deepEqual(seen(['yard', 'tavern', 'camp']), ['camp', 'tavern', 'yard']);
  p.kw.world.useKeep('medieval', { placed: {}, away: [TAVERN] }, false, realm([TAVERN]));
  Object.assign(E.input, { turns: ['yard', 'tavern', 'camp'] });
  assert.equal(E.turnTo('tavern', p.t), false);
});

test('withoutDecor(fn, up) draws exactly the upgrades up names and no decoration, whatever is owned, put away or waiting, and the backdrop\'s key tells the sets apart', () => {
  const m = load(), W = m.W, K = m.KW, was = load([SHIPPED]);
  W.useKeep('medieval', null, false, realm([PALISADE]));
  // the wall bought while the page is open waits; the flag is put away; the canopy is not owned
  W.useKeep('medieval', { placed: {}, away: [FLAG] }, false, realm([PALISADE, FLAG, WALL]));
  assert.deepEqual(plain(W.upgrades.held), [WALL]);
  const pic = (n, up) => W.withoutDecor(() => all(drawn(m, n, { picture: true })), up);
  const key = (n, up) => W.withoutDecor(() => K.scenes[n].key(stateIn(K, n, { picture: true })), up);
  assert.ok(pic('yard', [WALL]).includes(MARK[WALL]) && !pic('yard', [WALL]).includes(MARK[PALISADE]));
  assert.ok(pic('yard', [PALISADE]).includes(MARK[PALISADE]) && !pic('yard', [PALISADE]).includes(MARK[WALL]));
  assert.ok(pic('battlement', [FLAG]).includes(MARK[FLAG]) && pic('house', [CANOPY, FLAG]).includes(MARK[CANOPY]));
  // none named, or left out: the plain scene, as the pack of 1.10 draws it
  for (const n of SCENES) {
    const plainPic = was.W.withoutDecor(() => drawn(was, n, { picture: true }));
    assert.deepEqual(W.withoutDecor(() => drawn(m, n, { picture: true }), []), plainPic, n);
    assert.deepEqual(W.withoutDecor(() => drawn(m, n, { picture: true })), plainPic, n);
  }
  // a key for each backdrop the yard's still layers draw, the same for sets they draw alike: the
  // wall with or without the palisade, and the flag, which no still layer of the yard reads
  const keys = [[], [PALISADE], [WALL], [PALISADE, WALL], [FLAG], undefined].map(up => key('yard', up));
  assert.equal(new Set(keys.slice(0, 3)).size, 3);
  assert.deepEqual([keys[3], keys[4], keys[5]], [keys[2], keys[0], keys[0]]);
  // and once out of it, the wall draws what it drew
  assert.ok(all(drawn(m, 'yard')).includes(MARK[PALISADE]) && !all(drawn(m, 'yard')).includes(MARK[WALL]));
  assert.ok(!all(drawn(m, 'battlement')).includes(MARK[FLAG]));
});
