// Tests for format 1.8, the tally (docs/scenes.md, The tally; docs/cast.md, The tally's drawing): a
// scene's nail and a prop set's drawing, each checked and refused at its step, and the room a tally
// keeps in the counts of its scene's still layers; then the engine's side in world.js: the board
// keyed and painted into the backdrop only while the realm is on, under the decorations, its figures
// changing at most once a minute and holding through an alert, and its contrast by day. Where each
// board hangs is decor-places.test.js's. Run with: node --test tests/web/format-1.8.test.js
// The pack is the medieval world's without what format 1.9 added (fixtures/before-1.9.js), with any
// signature taken off (a 'dev' page reads it unsigned), and every refusal test changes one thing in a copy of it and reads it back. The realm's
// figures are invented.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const PK = require('../../web/js/pack.js');
const SIGN = require('../../tools/sign-pack.js');
const { before19 } = require('./fixtures/before-1.9.js');

const WEB = path.join(__dirname, '../../web');
const MEDIEVAL = before19(SIGN.withoutSig(fs.readFileSync(path.join(WEB, 'packs/medieval.pack.json'), 'utf8')));
const CORNER = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures/worlds/corner-1.7.json'), 'utf8'));
const plain = v => JSON.parse(JSON.stringify(v));
const M = d => 'kw.medieval/' + d;
const read = env => PK.read(JSON.stringify(env), { allowUnsigned: true });
function edited(edit) { const env = JSON.parse(MEDIEVAL); edit(env.pack); return env; }
function refused(edit, step, reason) {
  const r = read(edited(edit));
  assert.deepEqual([r.ok, r.step, r.reason], [false, step, reason]);
}
/* The pack without its cast, the cat's stamps or the preset that names them. */
function uncast(p) {
  delete p.cast; delete p.worlds;
  for (const n of Object.keys(p.stamps)) if (n.startsWith('cat.')) delete p.stamps[n];
  p.provides = p.provides.filter(k => k !== 'cast' && k !== 'worlds');
}
const SET = p => p.props['props.medieval'], CAMP = p => p.scenes.camp;

// ---- The pack ----------------------------------------------------------------------------------------

test('the shipped pack gives a tally in every scene and one drawing for them all, and each scene keeps its room in its still layers alone', () => {
  const r = read(JSON.parse(MEDIEVAL));
  assert.equal(r.ok, true, r.reason);
  assert.deepEqual([plain(r.data.format), plain(PK.FORMAT)], [[1, 8], [1, 11]]);
  for (const [n, sc] of Object.entries(r.data.scenes)) {
    assert.deepEqual(Object.keys(sc.realm), ['tally'], n);
    assert.deepEqual(plain(r.world.scenes[n].realm), { still: { n: 164, cost: 5132 } }, n);
  }
  assert.deepEqual(plain(PK.TALLY), { box: [84, 54], drawing: { shapes: 32, cost: 5000 }, reserve: { still: { n: 164, cost: 5132 } } });
  assert.deepEqual(plain(r.world.props['props.medieval'].tally), { n: 12, cost: 75 });
});

test('a tally\'s nail is two whole numbers on the grid, its box inside it and over no decor place', () => {
  refused(p => { delete CAMP(p).realm.tally; }, 'fields', 'pack.scenes.camp.realm.tally: is missing');
  refused(p => { delete CAMP(p).realm.tally.y; }, 'fields', 'pack.scenes.camp.realm.tally.y: is missing');
  refused(p => { CAMP(p).realm.tally.x = 400.5; }, 'fields', 'pack.scenes.camp.realm.tally.x: must be a whole number from 0 to 960');
  refused(p => { CAMP(p).realm.tally.w = 84; }, 'fields', 'pack.scenes.camp.realm.tally.w: is not a field here');
  for (const [x, y] of [[41, 300], [919, 300], [400, 547]]) refused(p => { CAMP(p).realm.tally = { x, y }; }, 'rules', 'pack.scenes.camp.realm.tally: lies outside the grid');
  for (const [x, y] of [[42, 200], [918, 0], [400, 546]]) assert.equal(read(edited(p => { CAMP(p).realm.tally = { x, y }; })).ok, true, x + ', ' + y);
  // decor1 is 22 to 86 by 330 to 410
  refused(p => { CAMP(p).realm.tally = { x: 54, y: 277 }; }, 'rules', 'pack.scenes.camp.realm.tally: overlaps decor1');
  assert.equal(read(edited(p => { CAMP(p).realm.tally = { x: 54, y: 276 }; })).ok, true);
  // a scene with no realm reads, and keeps no room for a tally
  const r = read(edited(p => { delete CAMP(p).realm; }));
  assert.equal(r.ok, true, r.reason);
  assert.equal(r.world.scenes.camp.realm, undefined);
});

test('a tally\'s drawing lies in its box and within its caps', () => {
  refused(p => { SET(p).tally.name = 'Slate'; }, 'fields', 'pack.props["props.medieval"].tally.name: is not a field here');
  refused(p => { delete SET(p).tally.shapes; }, 'fields', 'pack.props["props.medieval"].tally.shapes: is missing');
  refused(p => { const s = SET(p).tally.shapes; while (s.length < 33) s.push({ k: 'rect', p: [0, 0], w: 1, h: 1, fill: '@base.k' }); }, 'fields',
    'pack.props["props.medieval"].tally.shapes: must hold 1 to 32 entries, not 33');
  refused(p => { SET(p).tally.shapes.push({ k: 'rect', p: [80, 50], w: 6, h: 6, fill: '@base.k' }); }, 'rules',
    'pack.props["props.medieval"].tally.shapes[12]: paints 80 50 86 56, outside the tally\'s box, 0 0 84 54, from its top left');
  // three chequers over most of the box, a fill a cell, in a pack with no cat, which leaves them the
  // pixels the whole pack may hold
  const dots = { k: 'pix', p: [0, 0], key: { k: '@base.k' }, rows: Array.from({ length: 54 }, (_, j) => (j % 2 ? 'k.' : '.k').repeat(32)) };
  refused(p => { uncast(p); SET(p).tally.shapes.push(dots, dots, dots); }, 'counts', 'pack.props["props.medieval"].tally: costs up to 5259 fills, more than 5000');
  // a set with no tally reads, and the page draws the base world's
  assert.equal(read(edited(p => { delete SET(p).tally; })).ok, true);
});

test('the counting corner of 1.7 is refused in a pack of 1.8, and the tally in one of 1.7', () => {
  refused(p => { CAMP(p).realm = CORNER.realm.camp; }, 'fields', 'pack.scenes.camp.realm.ledger: is not a field here');
  refused(p => { SET(p).ledger = CORNER.ledger; SET(p).coffer = CORNER.coffer; }, 'fields', 'pack.props["props.medieval"].ledger: is not a field here');
  refused(p => { SET(p).coffer = CORNER.coffer; }, 'fields', 'pack.props["props.medieval"].coffer: is not a field here');
  refused(p => { p.format = [1, 7]; }, 'fields', 'pack.scenes.battlement.realm.tally: is not a field here');
  refused(p => { p.format = [1, 7]; for (const n of Object.keys(p.scenes)) p.scenes[n].realm = CORNER.realm[n]; }, 'fields', 'pack.props["props.medieval"].tally: is not a field here');
});

test('a scene is refused at counts when its still layers leave no room for the tally', () => {
  // the smithy's still layers and its one decor place take 403 shapes of the 2 000: a row of 1 434
  // more fills them to the reserve's edge
  const more = n => p => { p.scenes.smithy.still.push({ shapes: Array.from({ length: n }, () => ({ k: 'rect', p: [9, 9], w: 1, h: 1, fill: '@base.k' })) }); uncast(p); };
  const r = read(edited(more(1433)));
  assert.equal(r.ok, true, r.reason);
  refused(more(1434), 'counts', 'pack.scenes.smithy.still: draws 2001 shapes with its decor places\' reserve and the tally\'s, tiles and stamps counted out, more than 2000');
});

test('a library of 1.7 refuses a pack of 1.8 at format', () => {
  const src = fs.readFileSync(path.join(WEB, 'js/pack.js'), 'utf8'), old = src.replace('const FORMAT = Object.freeze([1, 11]);', 'const FORMAT = Object.freeze([1, 7]);');
  assert.notEqual(old, src);
  const box = vm.createContext({ window: {} });
  vm.runInContext(old, box);
  const r = box.window.KW.pack.read(MEDIEVAL, { allowUnsigned: true });
  assert.deepEqual([r.ok, r.step, r.reason], [false, 'format', 'pack.format: is 1.8, newer than this engine\'s 1.7']);
});

// ---- The engine ----------------------------------------------------------------------------------

/* The page's scripts drawing into a context that writes one line per call, the world started from
   the shipped pack as a 'dev' page starts it; calls(fn) gives the calls fn makes, one a line. */
const PAGE = ['js/draw.js', 'js/sprites.js', 'js/effects.js', 'js/props.js', 'js/knight.js', 'js/scenes/battlement.js', 'js/scenes/camp.js', 'js/scenes/house.js',
  'js/scenes/yard.js', 'js/scenes/cellar.js', 'js/scenes/smithy.js', 'js/scenes/court.js', 'js/sky.js', 'js/ed25519.js', 'js/pack.js', 'js/world.js', 'packs/base.pack.js', 'js/state.js', 'js/engine.js'];
function load() {
  const log = [], warned = [];
  const ctx = new Proxy({}, {
    set(_, k, v) { log.push(String(k) + ' ' + v); return true; },
    get(_, k) { return (...a) => { log.push([String(k), ...a].join(' ')); }; },
  });
  const box = vm.createContext({ window: {}, document: { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) }, console: { info() {}, warn: l => warned.push(l) } });
  for (const f of PAGE) { if (box.window.KW) box.KW = box.window.KW; vm.runInContext(fs.readFileSync(path.join(WEB, f), 'utf8'), box, { filename: f }); }
  const KW = box.window.KW;
  KW.knight.start([], false);
  KW.world.start([MEDIEVAL], true);
  KW.world.useKinds('kw.medieval/props.medieval');
  KW.devices.draw = () => {};
  KW.draw.setCtx(ctx);
  warned.length = 0;
  const calls = fn => { log.length = 0; fn(); return log.slice(); };
  // asked for twice and the second kept, since a glow's first call makes the canvas it keeps
  return { KW, W: KW.world, calls, warned, twice: fn => { calls(fn); return calls(fn); } };
}
const quiet = { w: { id: 'idle', lv: 0 } }, alarmed = { w: { id: 'container_unhealthy', lv: 3 } };
const ON = (total, rate) => ({ total, rate: rate || '+24/h' });

test('with the realm off a scene keys, paints and draws as one without a tally; on, its key names the figures and the board ends its last still layer, and nothing is added to a frame or its cost', () => {
  const m = load(), sc = m.KW.scenes.camp, cost = sc.cost, n = sc.stillLayers;
  const all = () => ({ key: sc.key(quiet), paint: m.twice(() => sc.paint(quiet)), layers: Array.from({ length: n }, (_, i) => m.twice(() => sc.paintLayer(quiet, i))), draw: m.twice(() => sc.draw(0, quiet)) });
  const off = all();
  assert.equal(m.W.useRealm(null), false);
  assert.equal(m.W.realm, null);
  assert.equal(m.W.useRealm(ON('12,480')), true);
  const on = all(), board = on.paint.slice(off.paint.length);
  assert.equal(on.key, off.key + '|r:12,480:+24/h:kw.medieval/props.medieval');
  assert.deepEqual(on.paint.slice(0, off.paint.length), off.paint);
  assert.ok(board.length > 60);
  assert.deepEqual(on.layers.slice(0, -1), off.layers.slice(0, -1));
  assert.deepEqual(on.layers[n - 1], off.layers[n - 1].concat(board));
  assert.deepEqual(on.draw, off.draw);
  assert.equal(sc.cost, cost);
  assert.deepEqual(plain(sc.tally), [832, 186, 84, 54]);
  assert.deepEqual(plain(m.W.realm), { shown: { total: '12,480', rate: '+24/h' }, set: 'kw.medieval/props.medieval', met: null });
  // both figures at twice the font's size, in their two inks, each centred on the board
  const inks = board.filter(l => l === 'fillStyle #c3c9d3' || l === 'fillStyle #9aa1ad');
  assert.deepEqual([inks.includes('fillStyle #c3c9d3'), inks.indexOf('fillStyle #9aa1ad') > inks.lastIndexOf('fillStyle #c3c9d3')], [true, true]);
  // and off again: as before, call for call
  assert.equal(m.W.useRealm({ on: false }), true);
  assert.deepEqual(all(), off);
});

test('the board is painted before what is placed in the scene, so a decoration is over it, and the key names both', () => {
  const m = load(), sc = m.KW.scenes.camp, bare = m.twice(() => sc.paint(quiet));
  m.W.useRealm(ON('12,480'));
  const board = m.twice(() => sc.paint(quiet)).slice(bare.length);
  m.W.useKeep('medieval', { placed: { camp: { decor1: M('horn') } } }, true);
  const both = m.twice(() => sc.paint(quiet));
  assert.deepEqual(both.slice(0, bare.length + board.length), bare.concat(board));
  assert.ok(both.length > bare.length + board.length);
  assert.match(sc.key(quiet), /\|r:12,480:\+24\/h:kw\.medieval\/props\.medieval\|d:decor1=kw\.medieval\/horn$/);
});

test('the figures\' font: 5 by 7 glyphs at whole sizes, one rectangle a run, and nothing for a character it lacks', () => {
  const m = load(), F = m.KW.draw.font;
  assert.equal(F.h, 7);
  assert.deepEqual(Object.keys(F.FONT).sort(), '+,./0123456789Mhk'.split('').sort());
  for (const [c, rows] of Object.entries(F.FONT)) assert.ok(rows.length === 7 && rows.every(r => /^[01]{5}$/.test(r)), c);
  assert.deepEqual([F.textW('4,812', 4), F.textW('+14/h', 3), F.textW('', 4)], [5 * 6 * 4 - 4, 5 * 6 * 3 - 3, 0]);
  for (const c of Object.keys(F.FONT)) {
    const runs = F.FONT[c].reduce((n, r) => n + (r.match(/1+/g) || []).length, 0), lines = m.calls(() => F.text(c, 0, 0, 1, '#000'));
    assert.ok(lines.every(l => /^(fillStyle|fillRect) /.test(l)), lines.join('\n'));
    assert.equal(lines.filter(l => l.startsWith('fillRect')).length, runs, c);
  }
  assert.equal(m.calls(() => F.text('?', 0, 0, 1, '#000')).filter(l => l.startsWith('fillRect')).length, 0);
});

test('the zero is open and at least 8 of its 35 pixels differ from the 8\'s', () => {
  const F = load().KW.draw.font.FONT, off = (a, b) => F[a].join('').split('').filter((v, i) => v !== F[b].join('')[i]).length;
  assert.ok(F[0].slice(2, 5).every(r => r === '10001') && [1, 5].every(y => F[0][y][2] === '0'), F[0].join(' '));
  assert.ok(off('0', '8') >= 8, String(off('0', '8')));
});

test('every figure the tally writes fits the slate, 76 wide, at twice the font\'s size, in glyphs the font has', () => {
  const { KW } = load(), F = KW.draw.font, ST = KW.state;
  for (const n of [0, 9, 412, 9999, 12480, 88888, 99999, 100000, 999999, 1400000, 99949999, 240000000, 9999999999]) {
    const s = ST.tallyCount(n);
    assert.ok(F.textW(s, 2) <= 76 && [...s].every(c => F.FONT[c]), s);
  }
  for (const n of [0, 14, 999, 1000, 99000]) { const s = ST.ledgerRate(n); assert.ok(F.textW(s, 2) <= 76 && [...s].every(c => F.FONT[c]), s); }
  // the reserve for the figures: the most runs two figures of six characters may take
  const runs = s => [...s].reduce((a, c) => a + F.RUNS[c].length, 0), most = Math.max(...'0123456789'.split('').map(d => runs(d)));
  assert.ok(5 * most + runs(',') + 3 * most + runs('+/h') <= PK.TALLY.reserve.still.n - PK.TALLY.drawing.shapes);
});

test('the figures change at most once a minute, up or down, hold through a warning or a critical condition and catch up after it', () => {
  const m = load(), sc = m.KW.scenes.yard, shown = () => m.W.realm.shown.total, at = (t, s) => { sc.draw(t, s || quiet); return shown(); };
  m.W.useRealm(ON('400'));
  assert.equal(shown(), '400', 'the first figures show at once');
  assert.equal(at(1000), '400');
  assert.equal(m.W.useRealm(ON('412')), false);
  assert.deepEqual([at(30000), at(60999), at(61000)], ['400', '400', '412']);
  // a purchase waits its turn too, and the latest figure is the one shown
  m.W.useRealm(ON('386')); m.W.useRealm(ON('390'));
  assert.deepEqual([at(120999), at(121000)], ['412', '390']);
  // the same figures again are no change, and start no minute
  m.W.useRealm(ON('390'));
  at(300000);
  m.W.useRealm(ON('500'));
  assert.equal(at(300016), '500');
  // at warning or critical they hold, however long it lasts
  at(350000, alarmed);
  m.W.useRealm(ON('600'));
  for (const t of [370000, 500000, 900000]) assert.equal(at(t, alarmed), '500');
  m.W.useRealm(ON('640'));
  assert.equal(at(900016), '640', 'the alert clears: the latest figures');
  // the key changes with the figures and with nothing else
  const key = sc.key(quiet);
  m.W.useRealm(ON('700')); at(900032);
  assert.equal(sc.key(quiet), key);
  at(960016);
  assert.notEqual(sc.key(quiet), key);
});

test('a frozen shot shows the figures it is given at once', () => {
  const m = load();
  m.KW.hooks = { frozen: true };
  m.W.useRealm(ON('400'));
  assert.equal(m.W.useRealm(ON('12,480')), true);
  assert.equal(m.W.realm.shown.total, '12,480');
});

test('a tally that throws is left out from then on, in every scene, and said once, with the scene still the pack\'s', () => {
  const m = load(), sc = m.KW.scenes.camp, off = m.twice(() => sc.paint(quiet)), text = m.KW.draw.font;
  m.W.useRealm(ON('12,480'));
  m.KW.draw.font = Object.assign({}, text, { text() { throw new Error('no ink'); } });
  const changes = m.W.changes;
  m.calls(() => sc.paint(quiet));
  m.KW.draw.font = text;
  assert.equal(m.W.changes, changes + 1);
  assert.deepEqual(m.calls(() => sc.paint(quiet)), off);
  assert.deepEqual(plain(m.warned), ['knightwatcher: the tally is not drawn: it threw while drawing: no ink']);
  assert.deepEqual(plain(m.W.status.faults), [{ scene: 'camp', reason: 'the tally threw while drawing: no ink', step: 'tally' }]);
  assert.equal(m.W.status.source, 'pack');
});

/* The least contrast of the total and of the rate with the slate, to one, in each weather, over the
   four phases; the day's is the lowest. Clear, under cloud and overcast the total holds 4.5. Rain
   darkens the day and snow lifts its darks, and the floors there are just under what the inks keep.
   Fog, heavy rain and thunder lay a haze over the scene as well, which no grade gives. */
const FLOORS = { clear: [4.5, 4.3], cloud: [4.5, 4.3], overcast: [4.5, 3.5], rain: [4.3, 3.3], snow: [4.4, 3.5] };

test('the total and the rate keep their contrast with the slate as the sky grades all three, in every phase, clear, under cloud, overcast, in rain and in snow', () => {
  const { KW } = load(), sky = JSON.parse(MEDIEVAL).pack.skies['sky.medieval'], slate = SET(JSON.parse(MEDIEVAL).pack).tally.shapes.find(s => s.w === 76).fill;
  const lum = h => { const [r, g, b] = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(v => (v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4)); return .2126 * r + .7152 * g + .0722 * b; };
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + .05) / (y + .05); };
  // sky.js grades nothing for the phase at night and takes half the weather's grade then
  const half = w => w && { mul: w.mul === undefined ? undefined : 1 - (1 - w.mul) / 2, sat: w.sat === undefined ? undefined : 1 - (1 - w.sat) / 2, lift: (w.lift || 0) / 2 };
  for (const phase of ['dawn', 'day', 'dusk', 'night']) for (const [w, floors] of Object.entries(FLOORS)) {
    const night = phase === 'night', g = night ? null : sky.phases[phase].grade, wg = sky.weather[w].grade || null, seen = c => KW.sky.gradeOf(c, g, night ? half(wg) : wg);
    ['#c3c9d3', '#9aa1ad'].forEach((ink, i) => { const r = ratio(seen(ink), seen(slate)); assert.ok(r >= floors[i], `${i ? 'the rate' : 'the total'}, ${phase}, ${w}: ${r.toFixed(2)}, under ${floors[i]}`); });
  }
});
