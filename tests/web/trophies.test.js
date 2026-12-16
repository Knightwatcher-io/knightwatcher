// Tests for which trophies hang in the house, and where (docs/world-loading.md, The trophies;
// web/js/world.js, trophiesHung and useKeep): those earned in the order they were earned, what the
// owner hung or put away before them, the realm off, and the trophies of another world. Run with:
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
  return KW;
}
const KW = load(), W = KW.world, MS = plain(KW.pack.MILESTONES);
/* An order the thirteen were earned in, not the list's. */
const ORDER = [...MS.slice(4), ...MS.slice(0, 4)];
const realm = (n, more) => Object.assign({ on: true, open: false, owned: [], knight: {}, trophies: ORDER.slice(0, n).map((id, i) => ({ id, at: '2026-0' + (1 + i % 9) + '-01T08:00:00Z' })) }, more);
/* What hangs in the trophy places of the house, with the entry and the realm. */
function wall(n, entry, more) { W.useKeep('medieval', entry || null, false, n === null ? null : realm(n, more)); return plain(W.keep.trophies); }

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
  wall(2);
  const sc = KW.scenes.house, o = KW.knight.pose('idle', 0, false); o.floor = KW.view.HFL; o.x = 570;
  const s = { w: KW.state.IDLE, devices: [], places: sc.places, tv: false, set: sc.tv || null, spot: 570, kx: 570, o, here: null, inBed: false, helmOff: true, strike: false, dx: 0, phase: 'night', fair: true, patron: { id: 'a', skin: null, hair: null, robe: null } };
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
