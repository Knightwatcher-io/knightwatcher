// Tests for format 1.7, the realm's part of a pack (docs/packs.md, The realm; docs/scenes.md, The
// counting corner): a decoration's price, a word set's currency, a scene's counting corner and a prop
// set's ledger and coffer, each checked and refused at its step, and the room a corner keeps in its
// scene's counts; then the engine's side in world.js and draw.js: the figures' font, the corner keyed,
// painted and drawn only while the realm is on, the coins that follow the purse, and the knight's
// placements under the owner's. Run with: node --test tests/web/format-1.7.test.js
// The pack is the medieval world's as it ships, with any signature taken off (a 'dev' page reads it
// unsigned), and every refusal test changes one thing in a copy of it and reads it back. The realm's
// figures are invented.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const PK = require('../../web/js/pack.js');
const SIGN = require('../../tools/sign-pack.js');

const WEB = path.join(__dirname, '../../web');
const MEDIEVAL = SIGN.withoutSig(fs.readFileSync(path.join(WEB, 'packs/medieval.pack.json'), 'utf8'));
const plain = v => JSON.parse(JSON.stringify(v));
const M = d => 'kw.medieval/' + d;
const read = env => PK.read(JSON.stringify(env), { allowUnsigned: true });
function edited(edit) { const env = JSON.parse(MEDIEVAL); edit(env.pack); return env; }
function refused(edit, step, reason) {
  const r = read(edited(edit));
  assert.deepEqual([r.ok, r.step, r.reason], [false, step, reason]);
}
const PRICED = { tankard: 40, horseshoe: 80, pennant: 150, birdcage: 300, hourglass: 600, antlers: 1200, swords: 2500, candelabrum: 5000, dragon: 10000, crown: 20000 };

// ---- The pack ----------------------------------------------------------------------------------------

test('the realm\'s part of the shipped pack reads clean: ten priced decorations, the currency, a corner in every scene and the drawings', () => {
  const r = read(JSON.parse(MEDIEVAL));
  assert.equal(r.ok, true, r.reason);
  assert.deepEqual(plain(r.data.format), [1, 7]);
  assert.deepEqual(Object.fromEntries(Object.entries(r.decorations).filter(([, d]) => d.price).map(([k, d]) => [k, d.price])), PRICED);
  assert.deepEqual(plain(r.data.words['words.medieval'].currency), { one: 'crown', many: 'crowns' });
  for (const [n, sc] of Object.entries(r.data.scenes)) assert.deepEqual(Object.keys(sc.realm), ['ledger', 'coffer'], n);
  // every scene with a corner keeps the corner's room, still and each frame, whatever it draws
  for (const n of Object.keys(r.data.scenes)) assert.deepEqual(plain(r.world.scenes[n].realm), { still: { n: 192, cost: 13300 }, frame: { n: 8, cost: 200 } }, n);
  assert.deepEqual(plain(PK.REALM.box), { ledger: [128, 60], coffer: [54, 40] });
});

test('a price is a whole number from 1 to 999,999, at format 1.7 and later, and never on an item its own world gives away', () => {
  for (const v of [0, 1.5, -3, '40', true]) refused(p => { p.decorations.tankard.price = v; }, 'fields', 'pack.decorations.tankard.price: must be a whole number from 1 to 999999');
  // the json step takes no number of a million or more, so 999,999 is the most a pack can ask
  refused(p => { p.decorations.tankard.price = 1000000; }, 'json', 'pack.decorations.tankard.price: a number must be finite, below 1,000,000 in size and have at most 3 decimals');
  assert.equal(read(edited(p => { p.decorations.tankard.price = 999999; })).decorations.tankard.price, 999999);
  refused(p => { p.format = [1, 6]; }, 'fields', 'pack.decorations.tankard.price: is not a field here');
  refused(p => { p.worlds['world.medieval'].keep.free.push('tankard'); }, 'rules', 'pack.decorations.tankard: is priced and free in world.medieval');
});

test('a word set\'s currency is one and many, each 1 to 16 characters, at format 1.7 and later', () => {
  const W = p => p.words['words.medieval'];
  refused(p => { W(p).currency.one = ''; }, 'fields', 'pack.words["words.medieval"].currency.one: must be 1 to 16 characters, not 0');
  refused(p => { W(p).currency.many = 'x'.repeat(17); }, 'fields', 'pack.words["words.medieval"].currency.many: must be 1 to 16 characters, not 17');
  refused(p => { W(p).currency.few = 'x'; }, 'fields', 'pack.words["words.medieval"].currency.few: is not a field here');
  // a set with no currency reads, and the page says "gold"
  assert.equal(read(edited(p => { delete W(p).currency; })).ok, true);
});

test('a scene\'s counting corner stands on the grid, the ledger and the coffer clear of each other and of every decor place', () => {
  const R = p => p.scenes.camp.realm;
  refused(p => { R(p).ledger.x = 20; }, 'rules', 'pack.scenes.camp.realm: lies outside the grid');
  refused(p => { R(p).coffer = Object.assign({}, R(p).ledger); }, 'rules', 'pack.scenes.camp.realm.coffer: overlaps the ledger');
  refused(p => { R(p).ledger = { x: 884, y: 470 }; }, 'rules', 'pack.scenes.camp.realm.ledger: overlaps decor2');
  refused(p => { R(p).coffer = { x: 884, y: 470 }; }, 'rules', 'pack.scenes.camp.realm.coffer: overlaps decor2');
  refused(p => { delete R(p).coffer; }, 'fields', 'pack.scenes.camp.realm.coffer: is missing');
  // a scene with no corner reads, and keeps no room for one
  const r = read(edited(p => { delete p.scenes.camp.realm; }));
  assert.equal(r.ok, true, r.reason);
  assert.equal(r.world.scenes.camp.realm, undefined);
});

test('a prop set gives the ledger and the coffer together, each within its box and its caps, and costs what the docs say', () => {
  const S = p => p.props['props.medieval'];
  refused(p => { delete S(p).coffer; }, 'fields', 'pack.props["props.medieval"].ledger: is given without the coffer: a prop set gives the counting corner\'s two drawings together');
  refused(p => { delete S(p).ledger; }, 'fields', 'pack.props["props.medieval"].coffer: is given without the ledger: a prop set gives the counting corner\'s two drawings together');
  refused(p => { S(p).ledger.shapes.push({ k: 'rect', p: [120, 50], w: 20, h: 20, fill: '@base.k' }); }, 'rules',
    'pack.props["props.medieval"].ledger.shapes[20]: paints 120 50 140 70, outside the ledger\'s box, 0 0 128 60, from its top left');
  refused(p => { const s = S(p).ledger.shapes; while (s.length < 33) s.push({ k: 'rect', p: [0, 0], w: 1, h: 1, fill: '@base.k' }); }, 'fields',
    'pack.props["props.medieval"].ledger.shapes: must hold 1 to 32 entries, not 33');
  const r = read(JSON.parse(MEDIEVAL));
  assert.deepEqual([plain(r.world.props['props.medieval'].ledger), plain(r.world.props['props.medieval'].coffer)], [{ n: 20, cost: 372 }, { n: 25, cost: 254 }]);
});

test('older packs and older pages: a pack of 1.6 has none of it, and a library of 1.6 refuses a pack of 1.7 at format', () => {
  refused(p => { p.format = [1, 6]; for (const d of Object.values(p.decorations)) delete d.price; }, 'fields', 'pack.scenes.battlement.realm: is not a field here');
  const src = fs.readFileSync(path.join(WEB, 'js/pack.js'), 'utf8'), old = src.replace('const FORMAT = Object.freeze([1, 7]);', 'const FORMAT = Object.freeze([1, 6]);');
  assert.notEqual(old, src);
  const box = vm.createContext({ window: {} });
  vm.runInContext(old, box);
  const r = box.window.KW.pack.read(MEDIEVAL, { allowUnsigned: true });
  assert.deepEqual([r.ok, r.step], [false, 'format']);
});

// ---- The engine ----------------------------------------------------------------------------------

/* The page's scripts drawing into a context that writes one line per call, the world started from
   the shipped pack as a 'dev' page starts it; calls(fn) gives the calls fn makes, one a line. */
const PAGE = ['js/draw.js', 'js/sprites.js', 'js/effects.js', 'js/props.js', 'js/knight.js', 'js/scenes/battlement.js', 'js/scenes/camp.js', 'js/scenes/house.js',
  'js/scenes/yard.js', 'js/scenes/cellar.js', 'js/scenes/smithy.js', 'js/scenes/court.js', 'js/ed25519.js', 'js/pack.js', 'js/world.js', 'packs/base.pack.js', 'js/state.js', 'js/engine.js'];
function load() {
  const log = [];
  const ctx = new Proxy({}, {
    set(_, k, v) { log.push(String(k) + ' ' + v); return true; },
    get(_, k) { return (...a) => { log.push([String(k), ...a].join(' ')); }; },
  });
  const box = vm.createContext({ window: {}, document: { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) }, console: { info() {}, warn() {} } });
  for (const f of PAGE) { if (box.window.KW) box.KW = box.window.KW; vm.runInContext(fs.readFileSync(path.join(WEB, f), 'utf8'), box, { filename: f }); }
  const KW = box.window.KW;
  KW.knight.start([], false);
  KW.world.start([MEDIEVAL], true);
  KW.world.useKinds('kw.medieval/props.medieval');
  KW.knight.swing = () => {};
  KW.devices.draw = () => {};
  KW.draw.setCtx(ctx);
  const calls = fn => { log.length = 0; fn(); return log.slice(); };
  return { KW, W: KW.world, calls };
}
const quiet = { w: { id: 'idle', lv: 0 } }, alarmed = { w: { id: 'container_unhealthy', lv: 3 } };
const ON = (purse, total, rate) => ({ purse, total, rate });

test('the figures\' font: 5 by 7 glyphs at whole sizes, one rectangle a run, and nothing for a character it lacks', () => {
  const m = load(), F = m.KW.draw.font;
  assert.equal(F.h, 7);
  assert.deepEqual(Object.keys(F.FONT).sort(), '+,./0123456789Mhk'.split('').sort());
  // each glyph 5 columns and a column between, at k times
  assert.deepEqual([F.textW('4,812', 4), F.textW('+14/h', 3), F.textW('', 4)], [5 * 6 * 4 - 4, 5 * 6 * 3 - 3, 0]);
  const runs = m.calls(() => F.text('0', 0, 0, 1, '#000'));
  assert.ok(runs.length > 0 && runs.every(l => /^(fillStyle|fillRect) /.test(l)), runs.join('\n'));
  assert.equal(m.calls(() => F.text('?', 0, 0, 1, '#000')).filter(l => l.startsWith('fillRect')).length, 0);
});

test('with the realm off a scene keys, paints, draws and costs as before; on, its key names the figures, and its paint and paintTop add the corner', () => {
  const m = load(), sc = m.KW.scenes.camp, cost = sc.cost;
  // each asked for twice and the second kept, since a glow's first call makes the canvas it keeps
  const twice = fn => { m.calls(fn); return m.calls(fn); };
  const before = { key: sc.key(quiet), paint: twice(() => sc.paint(quiet)), draw: twice(() => sc.draw(0, quiet)) };
  assert.equal(m.W.useRealm(null), false);
  assert.equal(m.calls(() => sc.paintTop(quiet)).length, 0, 'nothing on top with the realm off');
  assert.equal(m.W.useRealm(ON(4812, '4,812', '+14/h')), true);
  assert.match(sc.key(quiet), /\|r:4,812:\+14\/h:kw\.medieval\/props\.medieval$/);
  assert.equal(sc.key(quiet).replace(/\|r:.*$/, ''), before.key);
  const paint = m.calls(() => sc.paint(quiet)), top = m.calls(() => sc.paintTop(quiet));
  assert.deepEqual(paint.slice(0, before.paint.length), before.paint);
  assert.deepEqual(paint.slice(before.paint.length), top, 'paint ends with what paintTop paints');
  assert.ok(top.length > 40);
  assert.equal(sc.cost, cost + 200);
  assert.deepEqual(plain(sc.realm), { ledger: [446, 538, 128, 60], coffer: [608, 556, 54, 40] });
  assert.deepEqual(plain(m.W.realm), { shown: { total: '4,812', rate: '+14/h' }, set: 'kw.medieval/props.medieval' });
  // and off again: as before, call for call
  assert.equal(m.W.useRealm({ on: false }), true);
  assert.deepEqual({ key: sc.key(quiet), paint: twice(() => sc.paint(quiet)), draw: twice(() => sc.draw(0, quiet)) }, before);
  assert.equal(sc.cost, cost);
});

test('the figures follow the purse with a coin, at most one a minute; a fall shows at once; an alert holds them, and its end drops three coins', () => {
  const m = load(), sc = m.KW.scenes.yard, shown = () => plain(m.W.realm.shown);
  m.W.useRealm(ON(400, '400', '+14/h'));
  assert.deepEqual(shown(), { total: '400', rate: '+14/h' }, 'the first figures show at once');
  // a rise waits for its coin, which lands 400 ms after it starts
  assert.equal(m.W.useRealm(ON(412, '412', '+14/h')), false);
  sc.draw(1000, quiet);
  assert.equal(shown().total, '400');
  const falling = m.calls(() => sc.draw(1200, quiet));
  assert.ok(falling.some(l => l.startsWith('ellipse') || l.startsWith('fillRect')));
  sc.draw(1400, quiet);
  assert.equal(shown().total, '412');
  // a second rise within the minute waits for the minute
  m.W.useRealm(ON(426, '426', '+14/h'));
  sc.draw(30000, quiet);
  assert.equal(shown().total, '412');
  sc.draw(61000, quiet); sc.draw(61500, quiet);
  assert.equal(shown().total, '426');
  // a fall changes the figures at once, with no coin
  m.W.useRealm(ON(386, '386', '+14/h'));
  assert.equal(shown().total, '386');
  // at warning or critical nothing moves and the figures hold
  sc.draw(130000, alarmed);
  m.W.useRealm(ON(500, '500', '+14/h'));
  for (const t of [130500, 200000, 260000]) sc.draw(t, alarmed);
  assert.equal(shown().total, '386');
  // the alert clears: the figures at once, and three coins 250 ms apart
  sc.draw(300000, quiet);
  assert.equal(shown().total, '500');
  // against a twin whose realm has just come on, so drops no coin, drawn at the same times
  const twin = load();
  twin.W.useRealm(ON(500, '500', '+14/h'));
  const n = (x, t) => { x.calls(() => x.KW.scenes.yard.draw(t, quiet)); return x.calls(() => x.KW.scenes.yard.draw(t, quiet)).length; };
  assert.ok(n(m, 300600) > n(twin, 300600), 'coins fall');
  assert.equal(n(m, 301200), n(twin, 301200), 'and are gone after the last glint');
});

test('a frozen shot shows the figures at once, and with rc=1 one coin caught mid-drop, but none under an alert', () => {
  const m = load(), sc = m.KW.scenes.house;
  m.KW.hooks = { frozen: true };
  m.W.useRealm(ON(400, '400', '+14/h'));
  m.W.useRealm(ON(4812, '4,812', '+14/h'));
  assert.equal(m.W.realm.shown.total, '4,812');
  const none = m.calls(() => sc.draw(0, quiet)).length;
  m.W.useRealm(Object.assign(ON(4812, '4,812', '+14/h'), { coin: true }));
  assert.ok(m.calls(() => sc.draw(0, quiet)).length > none);
  assert.equal(m.calls(() => sc.draw(0, alarmed)).length, m.calls(() => { m.W.useRealm(ON(4812, '4,812', '+14/h')); sc.draw(0, alarmed); }).length);
});

test('the knight\'s placements go under the owner\'s, over the world\'s default, and what the realm owns is the world\'s too', () => {
  const m = load();
  const realm = { owned: [M('tankard'), M('birdcage'), M('pennant')], open: false,
    knight: { medieval: { camp: { decor2: M('birdcage') }, yard: { decor2: M('pennant') }, battlement: { decor1: M('tankard') } } } };
  // the owner hung the pennant in the cellar, so the knight's pennant in the yard is under the owner;
  // the knight's tankard takes the battlement's place over the world's default lantern
  assert.equal(m.W.useKeep('medieval', { placed: { cellar: { decor1: M('pennant') } } }, false, realm), true);
  const k = plain(m.W.keep);
  assert.deepEqual(k.knight, [{ scene: 'camp', place: 'decor2', decoration: M('birdcage') }, { scene: 'battlement', place: 'decor1', decoration: M('tankard') }]);
  assert.deepEqual(k.ignored, [{ scene: 'yard', place: 'decor2', decoration: M('pennant'), reason: 'under owner', by: 'knight' }]);
  assert.deepEqual([k.placed.battlement, k.placed.cellar], [{ decor1: M('tankard') }, { decor1: M('pennant') }]);
  // the stores: nothing bought is left over, and the lantern the tankard displaced waits there
  assert.deepEqual(k.stores, [M('lantern'), M('candle'), M('cask'), M('hanging')]);
  // a place the owner took, or an item put away, is the owner's too
  m.W.useKeep('medieval', { placed: { camp: { decor2: M('horn') } }, away: [M('tankard')] }, false, realm);
  assert.deepEqual(plain(m.W.keep.ignored).map(x => [x.scene, x.decoration, x.reason]), [['camp', M('birdcage'), 'under owner'], ['battlement', M('tankard'), 'under owner']]);
  assert.deepEqual(plain(m.W.keep.placed.yard).decor2, M('pennant'));
  // bought items wait in the stores newest first, before what the world gives
  m.W.useKeep('medieval', { placed: {} }, true, { owned: realm.owned, knight: {} });
  assert.deepEqual(plain(m.W.keep.stores).slice(0, 4), [M('pennant'), M('birdcage'), M('tankard'), M('banner')]);
  // an item not owned is not placed, and with the realm open every priced item is owned
  const dragon = { owned: [], knight: { medieval: { court: { decor1: M('dragon') } } } };
  m.W.useKeep('medieval', null, false, dragon);
  assert.deepEqual(plain(m.W.keep.ignored), [{ scene: 'court', place: 'decor1', decoration: M('dragon'), reason: 'the world does not own it', by: 'knight' }]);
  m.W.useKeep('medieval', null, false, Object.assign({}, dragon, { open: true }));
  assert.deepEqual(plain(m.W.keep.placed.court), { decor1: M('dragon') });
  assert.deepEqual(plain(m.W.priced()), Object.keys(PRICED).map(M));
});

test('with the realm off what was bought stays drawn where the knight or the owner put it, and the rest waits in the stores; an item that was only open does not', () => {
  const m = load(), drawn = scene => m.KW.scenes[scene].key(quiet);
  const owned = [M('tankard'), M('birdcage'), M('pennant')], knight = { medieval: { camp: { decor2: M('birdcage') } } };
  // the pennant hung by the owner, and the dragon, put up while everything was open
  const entry = { placed: { cellar: { decor1: M('pennant') }, court: { decor1: M('dragon') } }, away: [] };
  const lay = realm => { m.W.useKeep('medieval', entry, false, realm); return plain(m.W.keep); };
  const on = lay({ on: true, open: false, owned, knight }), keys = [drawn('camp'), drawn('cellar')];
  const off = lay({ on: false, owned, knight });
  assert.deepEqual(off, on);
  assert.deepEqual([drawn('camp'), drawn('cellar')], keys);
  assert.deepEqual([off.placed.camp.decor2, off.placed.cellar.decor1, off.stores[0]], [M('birdcage'), M('pennant'), M('tankard')]);
  assert.deepEqual(off.knight, [{ scene: 'camp', place: 'decor2', decoration: M('birdcage') }]);
  // open counts only while the realm is on
  assert.equal(lay({ on: true, open: true, owned, knight }).placed.court.decor1, M('dragon'));
  const shut = lay({ on: false, open: true, owned, knight });
  assert.deepEqual(shut, off);
  assert.deepEqual(shut.ignored, [{ scene: 'court', place: 'decor1', decoration: M('dragon'), reason: 'the world does not own it' }]);
  // off with nothing said of what is owned, as a collector of 0.7.0 writes it: nothing bought
  assert.deepEqual([lay({ on: false }).knight, plain(m.W.keep.placed.camp).decor2], [[], undefined]);
});
