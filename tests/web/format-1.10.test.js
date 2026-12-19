// Tests for format 1.10, the seasons' part of a pack (docs/packs.md, Lent decorations in format 1.10): a
// lent decoration, a lent decor place and its still mark, and a preset's seasons. Each is checked and
// refused at its step, and refused by name in a pack of 1.9; fitsPlace keeps an owner's item out of a
// lent place and a moving one out of a still place; a lent decoration and a scene's lent places are held
// to their limits at the edge and one past it; and the counts keep a lent place's own reserve. Run with:
// node --test tests/web/format-1.10.test.js
// The pack is the shipped medieval world's with its seasons' sets taken off, at format 1.9, made a pack
// of 1.10 by additions invented here; every refusal test changes one thing in a copy of it and reads it back.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const PK = require('../../web/js/pack.js');

const WEB = path.join(__dirname, '../../web');
// the shipped pack at format 1.9, with the seasons' sets taken off (fixtures/season-pack.js)
const { SHIPPED } = require('./fixtures/season-pack.js');
const plain = v => JSON.parse(JSON.stringify(v));
// the invented pack's parts, shared with the season's tests on the page (fixtures/season-pack.js)
const { rect, wreath, place, additions } = require('./fixtures/season-pack.js');

const WHOLE = (() => { const env = JSON.parse(SHIPPED); additions(env.pack); return JSON.stringify(env); })();

const read = env => PK.read(JSON.stringify(env), { allowUnsigned: true });
const edited = (edit, text) => { const env = JSON.parse(text || WHOLE); edit(env.pack); return env; };
function refused(edit, step, reason, text) {
  const r = read(edited(edit, text));
  assert.deepEqual([r.ok, r.step, r.reason], [false, step, reason]);
}
const ok = edit => { const r = read(edited(edit)); assert.equal(r.ok, true, r.reason); return r; };

const PRESET = p => p.worlds['world.medieval'], MID = p => PRESET(p).seasons.midwinter.layout, WREATH = p => p.decorations['season.wreath'];
const W = 'pack.worlds["world.medieval"]', LAY = W + '.seasons.midwinter.layout', DEC = 'pack.decorations["season.wreath"]';

// ---- The pack ----------------------------------------------------------------------------------------

test('a pack of 1.10 with every addition reads clean, and keeps what it lends as data', () => {
  const r = read(JSON.parse(WHOLE));
  assert.equal(r.ok, true, r.reason);
  assert.deepEqual([plain(r.data.format), plain(PK.FORMAT)], [[1, 10], [1, 11]]);
  assert.deepEqual(plain(PK.SEASONS), ['midwinter', 'halloween', 'anniversary', 'household', 'valentine', 'stpatrick', 'blossom', 'pride', 'solstice', 'harvest', 'bonfire']);
  assert.ok(Object.isFrozen(PK.SEASONS));
  // a compiled lent decoration says so, and nothing else does
  assert.deepEqual(Object.keys(r.decorations).filter(d => r.decorations[d].lent).sort(), ['season.candles', 'season.wreath']);
  assert.deepEqual([r.decorations['season.wreath'].movingCost, r.decorations['season.candles'].movingCost > 0], [0, true]);
  // the preset keeps its seasons as data, frozen, as it keeps its keep
  const seasons = r.data.worlds['world.medieval'].seasons;
  assert.deepEqual(plain(seasons.midwinter.layout.camp), { season1: 'season.wreath' });
  assert.ok(Object.isFrozen(seasons) && Object.isFrozen(seasons.midwinter.layout.battlement));
  // each season the page lays may have a layout, and a preset may give none
  ok(p => { for (const s of PK.SEASONS) PRESET(p).seasons[s] = { layout: {} }; });
  ok(p => { delete PRESET(p).seasons; });
});

test('each addition is refused by name in a pack of 1.9', () => {
  const in19 = (edit, reason) => refused(edit, 'fields', reason, SHIPPED);
  assert.deepEqual(JSON.parse(SHIPPED).pack.format, [1, 9]);
  in19(p => { p.decorations['season.wreath'] = wreath(); }, DEC + '.lent: is not a field here');
  in19(p => { p.scenes.camp.decor.season1 = place('hang', 200, 386, 64, 84); }, 'pack.scenes.camp.decor.season1.lent: is not a field here');
  in19(p => { p.scenes.camp.decor.season1 = { kind: 'hang', x: 200, y: 386, w: 64, h: 84, still: true }; }, 'pack.scenes.camp.decor.season1.still: is not a field here');
  in19(p => { PRESET(p).seasons = {}; }, W + '.seasons: is not a field here');
});

test('a library of 1.9 refuses a pack of 1.10 at format, and this one reads the shipped pack as before and a copy of it at 1.10 alike', () => {
  const src = fs.readFileSync(path.join(WEB, 'js/pack.js'), 'utf8'), old = src.replace('const FORMAT = Object.freeze([1, 11]);', 'const FORMAT = Object.freeze([1, 9]);');
  assert.notEqual(old, src);
  const box = vm.createContext({ window: {} });
  vm.runInContext(old, box);
  const r = box.window.KW.pack.read(WHOLE, { allowUnsigned: true });
  assert.deepEqual([r.ok, r.step, r.reason], [false, 'format', 'pack.format: is 1.10, newer than this engine\'s 1.9']);
  // the shipped pack, of 1.9, has no lent item, no lent place and no lent part of a scene's reserve
  const a = read(JSON.parse(SHIPPED)), b = read(edited(p => { p.format = [1, 10]; }, SHIPPED));
  assert.deepEqual([a.ok, b.ok], [true, true]);
  assert.ok(Object.values(a.decorations).every(d => !('lent' in d)));
  assert.ok(Object.values(a.world.scenes).every(s => !('lent' in s.decor)));
  // the same pack at 1.10 compiles the same, and gives each scene's lent part, which is nothing
  assert.deepEqual(plain(b.decorations), plain(a.decorations));
  const none = { places: 0, still: { n: 0, cost: 0 }, frame: { n: 0, cost: 0 } }, was = plain(a.world);
  for (const s of Object.keys(was.scenes)) was.scenes[s].decor.lent = none;
  assert.deepEqual(plain(b.world), was);
});

// ---- A lent decoration --------------------------------------------------------------------------------

test('a lent decoration is marked lent: true alone, and is never sold, earned or hung as a trophy', () => {
  for (const v of [false, 1, 'yes', null]) refused(p => { WREATH(p).lent = v; }, 'fields', DEC + '.lent: must be true');
  refused(p => { WREATH(p).price = 40; }, 'rules', DEC + '.price: a lent decoration is never sold');
  refused(p => { WREATH(p).milestone = 'ghost.1'; WREATH(p).fits = ['trophy']; }, 'rules', DEC + '.milestone: a lent decoration is never earned');
  refused(p => { WREATH(p).fits = ['hang', 'trophy']; }, 'rules', DEC + '.fits: a lent decoration fits no trophy place');
  // it may fit hang, surface and floor, and keeps every rule of a decoration of 1.6
  ok(p => { WREATH(p).fits = ['hang', 'surface', 'floor']; });
  refused(p => { WREATH(p).box = [63, 72]; }, 'rules', DEC + '.box[0]: must be even');
  refused(p => { WREATH(p).shapes.push(rect(30, 0, 4, 4)); }, 'rules', DEC + '.shapes[2]: reaches outside the box (x 34 of 32)');
});

test('a lent decoration is given away by no preset: its keep neither lists nor places one', () => {
  refused(p => { PRESET(p).keep.free.push('season.wreath'); }, 'rules', W + '.keep.free[8]: names "season.wreath", which is lent');
  // a keep's layout places only what its free lists, so a lent decoration there is refused before
  refused(p => { PRESET(p).keep.layout.yard = { decor2: 'season.wreath' }; }, 'references', W + '.keep.layout.yard.decor2: names "season.wreath", which keep.free does not list');
  refused(p => { PRESET(p).keep.free.push('season.wreath'); PRESET(p).keep.layout.yard = { decor2: 'season.wreath' }; }, 'rules', W + '.keep.free[8]: names "season.wreath", which is lent');
});

test('a lent decoration costs at most 3000, and any other decoration still 8000', () => {
  assert.equal(PK.LIMITS.lentCost, 3000);
  assert.equal(PK.LIMITS.decorCost, 8000);
  // ten bars of 60 rows in five bands: 3000, and a nail more is 3001
  const five = [[0.2, '@base.g0'], [0.4, '@base.g1'], [0.6, '@base.g2'], [0.8, '@base.g3'], [1, '@base.k']];
  const bars = n => Array.from({ length: n }, () => ({ k: 'rrect', p: [-30, 0], w: 60, h: 60, r: 0, fill: five }));
  assert.equal(ok(p => { WREATH(p).shapes = bars(10); }).decorations['season.wreath'].cost, 3000);
  refused(p => { WREATH(p).shapes = bars(10).concat([rect(-2, 0, 4, 8)]); }, 'counts', DEC + ': costs up to 3001 fills, more than 3000, the most a lent decoration may cost');
  // the same drawing, not lent, is a decoration of 8000
  ok(p => { delete WREATH(p).lent; WREATH(p).shapes = bars(10).concat([rect(-2, 0, 4, 8)]); for (const s of Object.values(PRESET(p).seasons.midwinter.layout)) for (const k of Object.keys(s)) if (s[k] === 'season.wreath') delete s[k]; });
  refused(p => { WREATH(p).shapes = bars(27); }, 'counts', DEC + ': costs up to 8100 fills, more than 3000, the most a lent decoration may cost');
});

test('a pack has at most 48 lent decorations, counted apart from the 64 it may have of the rest', () => {
  assert.deepEqual([PK.LIMITS.decorations, PK.LIMITS.lentDecorations], [64, 48]);
  const rest = p => Object.keys(p.decorations).filter(d => !p.decorations[d].lent).length, lents = p => Object.keys(p.decorations).length - rest(p);
  const fill = (n, l) => p => {
    for (let i = rest(p); i < n; i++) { p.decorations['more' + i] = wreath(); delete p.decorations['more' + i].lent; }
    for (let i = lents(p); i < l; i++) p.decorations['season.more' + i] = wreath();
    assert.deepEqual([rest(p), lents(p)], [n, l]);
  };
  assert.equal(Object.keys(ok(fill(64, 48)).decorations).length, 112);
  refused(fill(65, 48), 'counts', 'pack.decorations: holds 65 decorations that are not lent, more than 64');
  refused(fill(64, 49), 'counts', 'pack.decorations: holds 49 lent decorations, more than 48');
  // neither count lends the other its room
  refused(fill(65, 2), 'counts', 'pack.decorations: holds 65 decorations that are not lent, more than 64');
  refused(fill(40, 49), 'counts', 'pack.decorations: holds 49 lent decorations, more than 48');
  // a pack of 1.9 has no lent decoration, and its count and its reason are as they were
  const old = n => p => { for (let i = rest(p); i < n; i++) { p.decorations['more' + i] = wreath(); delete p.decorations['more' + i].lent; } };
  assert.equal(read(edited(old(64), SHIPPED)).ok, true);
  refused(old(65), 'counts', 'pack.decorations: holds 65 decorations, more than 64', SHIPPED);
});

// ---- A lent place --------------------------------------------------------------------------------------

test('a lent place is marked lent: true alone, and still: true only beside it', () => {
  const S1 = 'pack.scenes.camp.decor.season1', camp = p => p.scenes.camp.decor.season1;
  for (const v of [false, 0, 'true']) refused(p => { camp(p).lent = v; }, 'fields', S1 + '.lent: must be true');
  for (const v of [false, 0, 'true']) refused(p => { camp(p).still = v; }, 'fields', S1 + '.still: must be true');
  refused(p => { delete camp(p).lent; }, 'fields', S1 + '.still: is given without lent');
  // an open lent place, with no still mark, reads
  ok(p => { delete camp(p).still; });
});

test('a lent place is a hang, surface or floor place, never a trophy place, held to every rule of a decor place, and a scene has four at most', () => {
  for (const kind of ['hang', 'surface', 'floor']) ok(p => { p.scenes.camp.decor.season1.kind = kind; MID(p).camp = {}; });
  refused(p => { p.scenes.house.decor.trophy1.lent = true; }, 'rules', 'pack.scenes.house.decor.trophy1.lent: a trophy place is never lent');
  // on the grid, of an even width and clear of the scene's other places, its tally and its lectern
  refused(p => { p.scenes.camp.decor.season1.w = 63; }, 'rules', 'pack.scenes.camp.decor.season1.w: must be even');
  refused(p => { p.scenes.camp.decor.season1.y = 517; }, 'rules', 'pack.scenes.camp.decor.season1: lies outside the grid');
  refused(p => { p.scenes.camp.decor.season1.x = 70; }, 'rules', 'pack.scenes.camp.decor.season1: overlaps decor1');
  refused(p => { p.scenes.house.decor.season1 = place('floor', 823, 598, 40, 40); }, 'rules', 'pack.scenes.house.realm.lectern: overlaps season1');
  refused(p => { p.scenes.camp.decor.season1 = place('hang', 874, 186, 40, 40); }, 'rules', 'pack.scenes.camp.realm.tally: overlaps season1');
  // four in the house, and a fifth refused; sixteen places in all, lent or not
  const lent = n => p => { for (let i = 0; i < n; i++) p.scenes.house.decor['season' + i] = place('hang', 100 + 60 * i, 20, 40, 40); };
  ok(lent(4));
  refused(lent(5), 'rules', 'pack.scenes.house.decor: must hold at most 4 lent places, not 5');
  assert.deepEqual([PK.DECOR_LIMITS.lent, PK.DECOR_LIMITS.places], [4, 16]);
  refused(p => { lent(4)(p); for (let i = 0; i < 7; i++) p.scenes.house.decor['more' + i] = { kind: 'hang', x: 100 + 60 * i, y: 80, w: 40, h: 40 }; }, 'fields', 'pack.scenes.house.decor: must hold 0 to 16 places, not 18');
});

test('a keep places nothing in a lent place, and fitsPlace keeps an owner\'s item out of one and a moving item out of a still one', () => {
  refused(p => { PRESET(p).keep.layout.camp.season1 = 'horn'; }, 'rules', W + '.keep.layout.camp.season1: names a lent place, which takes lent decorations alone');
  const r = ok(() => {}), D = r.decorations, sc = r.data.scenes;
  const fits = (d, s, pl) => PK.fitsPlace(D[d], sc[s].decor[pl]);
  // a lent place takes lent decorations alone: the shield and the candlestick fit but for that
  assert.deepEqual([fits('season.wreath', 'camp', 'season1'), fits('shield', 'camp', 'season1')], [true, false]);
  assert.deepEqual([fits('season.candles', 'battlement', 'season2'), fits('candle', 'battlement', 'season2')], [true, false]);
  // a still one takes only a decoration with no moving part: the camp's is still, and the battlement's
  // open place made still takes the candles no longer
  const still = Object.assign({}, sc.battlement.decor.season2, { still: true });
  assert.deepEqual([sc.camp.decor.season1.still, PK.fitsPlace(D['season.candles'], still)], [true, false]);
  // a decoration place takes a lent decoration that fits it, as any other
  assert.deepEqual([fits('season.candles', 'battlement', 'decor1'), fits('season.wreath', 'yard', 'decor1')], [true, true]);
  // the kind and the size still hold first
  assert.deepEqual([fits('season.wreath', 'battlement', 'season2'), fits('season.candles', 'camp', 'season1')], [false, false]);
});

// ---- A preset's seasons ----------------------------------------------------------------------------------

test('a season\'s id is 1 to 24 lowercase letters, and a preset gives at most 16 seasons', () => {
  const keyed = (id, reason) => refused(p => { PRESET(p).seasons[id] = { layout: {} }; }, 'fields', reason), BAD = ': must be 1 to 24 lowercase letters';
  assert.equal(PK.SEASON_ID.source, '^[a-z]{1,24}$');
  ok(p => { PRESET(p).seasons.a = { layout: {} }; PRESET(p).seasons['a'.repeat(24)] = { layout: {} }; });
  keyed('Christmas', W + '.seasons.Christmas' + BAD);
  keyed('a'.repeat(25), W + '.seasons.' + 'a'.repeat(25) + BAD);
  keyed('', W + '.seasons[""]' + BAD);
  keyed('st-patrick', W + '.seasons["st-patrick"]' + BAD);
  keyed('season.yule', W + '.seasons["season.yule"]' + BAD);
  keyed('yule2', W + '.seasons.yule2' + BAD);
  keyed('no\u00ebl', W + '.seasons["no\u00ebl"]' + BAD);
  keyed('yule\n', W + '.seasons["yule\\n"]' + BAD);
  // a name of Object.prototype outside the pattern is refused as any other; the one inside it,
  // constructor, is refused before, as a key no pack may hold anywhere
  keyed('toString', W + '.seasons.toString' + BAD);
  refused(p => { PRESET(p).seasons.constructor = { layout: {} }; }, 'json', W + '.seasons.constructor: this key is not allowed anywhere in a pack');
  assert.equal(PK.LIMITS.seasons, 16);
  const many = n => p => { const s = PRESET(p).seasons; for (let i = Object.keys(s).length; i < n; i++) s['yule' + String.fromCharCode(97 + i)] = { layout: {} }; };
  assert.equal(Object.keys(ok(many(16)).data.worlds['world.medieval'].seasons).length, 16);
  refused(many(17), 'fields', W + '.seasons: must hold 0 to 16 seasons, not 17');
});

test('a season the page does not lay is kept as data, and held to every rule one it lays is', () => {
  assert.ok(!PK.SEASONS.includes('yule'));
  const YULE = W + '.seasons.yule', yule = layout => p => { PRESET(p).seasons.yule = { layout }; };
  const r = ok(yule({ camp: { season1: 'season.wreath' } })), kept = r.data.worlds['world.medieval'].seasons;
  assert.deepEqual(plain(kept.yule), { layout: { camp: { season1: 'season.wreath' } } });
  assert.ok(Object.isFrozen(kept.yule.layout.camp));
  refused(p => { PRESET(p).seasons.yule = {}; }, 'fields', YULE + '.layout: is missing');
  refused(p => { PRESET(p).seasons.yule = { layout: {}, from: '12-20' }; }, 'fields', YULE + '.from: is not a field here');
  refused(yule({ garden: {} }), 'references', YULE + '.layout.garden: names a scene, "garden", that the pack does not have');
  refused(yule({ camp: { season3: 'season.wreath' } }), 'references', YULE + '.layout.camp.season3: names a decor place, "season3", that the scene does not have');
  refused(yule({ camp: { season1: 'season.bough' } }), 'references', YULE + '.layout.camp.season1: names a decoration, "season.bough", that the pack does not have');
  refused(yule({ yard: { decor1: 'banner' } }), 'rules', YULE + '.layout.yard.decor1: names "banner", which is not lent');
  refused(yule({ camp: { season1: 'season.candles' } }), 'rules', YULE + '.layout.camp.season1: names "season.candles", which moves, and the place is still');
  refused(yule({ battlement: { season2: 'season.wreath' } }), 'rules', YULE + '.layout.battlement.season2: names "season.wreath", which does not fit this surface place of 48 by 48');
});

test('each season of a preset is { layout }, its layout as a keep\'s is written', () => {
  refused(p => { PRESET(p).seasons = []; }, 'fields', W + '.seasons: must be an object');
  refused(p => { delete PRESET(p).seasons.midwinter.layout; }, 'fields', W + '.seasons.midwinter.layout: is missing');
  refused(p => { PRESET(p).seasons.midwinter.from = '12-20'; }, 'fields', W + '.seasons.midwinter.from: is not a field here');
  refused(p => { PRESET(p).seasons.midwinter.layout = []; }, 'fields', LAY + ': must be an object');
  refused(p => { MID(p).camp.season1 = 7; }, 'fields', LAY + '.camp.season1: must be an id matching ' + /^[a-z][a-z0-9.-]{0,47}$/.source);
  refused(p => { MID(p).Camp = {}; }, 'fields', LAY + '.Camp: is not a valid id');
  // 32 scenes and 16 places are read, and checked against the pack at references; 33 and 17 are not
  const scenes = n => p => { for (let i = 0; i < n; i++) MID(p)['scene' + i] = {}; };
  const places = n => p => { for (let i = 0; i < n; i++) MID(p).camp['place' + i] = 'season.wreath'; };
  refused(scenes(30), 'references', LAY + '.scene0: names a scene, "scene0", that the pack does not have');
  refused(scenes(31), 'fields', LAY + ': must hold 0 to 32 scenes, not 33');
  refused(places(15), 'references', LAY + '.camp.place0: names a decor place, "place0", that the scene does not have');
  refused(places(16), 'fields', LAY + '.camp: must hold 0 to 16 places, not 17');
});

test('a season\'s layout names the pack\'s own scenes, their places and its own decorations', () => {
  refused(p => { MID(p).garden = {}; }, 'references', LAY + '.garden: names a scene, "garden", that the pack does not have');
  refused(p => { MID(p).camp.season3 = 'season.wreath'; }, 'references', LAY + '.camp.season3: names a decor place, "season3", that the scene does not have');
  refused(p => { MID(p).camp.season1 = 'season.bough'; }, 'references', LAY + '.camp.season1: names a decoration, "season.bough", that the pack does not have');
});

test('a season\'s layout places lent decorations alone, each where it fits and one that moves in no still place, any number of times', () => {
  refused(p => { MID(p).yard = { decor1: 'banner' }; }, 'rules', LAY + '.yard.decor1: names "banner", which is not lent');
  refused(p => { MID(p).camp.season1 = 'season.candles'; }, 'rules', LAY + '.camp.season1: names "season.candles", which moves, and the place is still');
  refused(p => { MID(p).battlement.season2 = 'season.wreath'; }, 'rules', LAY + '.battlement.season2: names "season.wreath", which does not fit this surface place of 48 by 48');
  refused(p => { p.scenes.camp.decor.season1.h = 70; }, 'rules', LAY + '.camp.season1: names "season.wreath", which does not fit this hang place of 64 by 70');
  // the wreath in four places, a lent place or a decoration place of each of four scenes
  ok(p => { MID(p).yard = { decor1: 'season.wreath' }; MID(p).smithy = { decor1: 'season.wreath' }; });
});

// ---- The counts -----------------------------------------------------------------------------------------

test('a lent place keeps 64 shapes and 3000 fills in the still layers, and 16 and 400 in a frame unless it is still', () => {
  assert.deepEqual(plain(PK.LENT_RESERVE), { still: { n: 64, cost: 3000 }, frame: { n: 16, cost: 400 } });
  assert.ok(Object.isFrozen(PK.LENT_RESERVE) && Object.isFrozen(PK.LENT_RESERVE.still));
  const S = ok(() => {}).world.scenes, was = read(JSON.parse(SHIPPED)).world.scenes;
  // the battlement: a decoration place, a still lent place and an open one
  assert.deepEqual(plain(S.battlement.decor), { places: 3, still: { n: 192, cost: 14000 }, frame: { n: 32, cost: 800 },
    lent: { places: 2, still: { n: 128, cost: 6000 }, frame: { n: 16, cost: 400 } } });
  // the camp: two decoration places and one still lent place, which adds nothing to a frame
  assert.deepEqual(plain(S.camp.decor), { places: 3, still: { n: 192, cost: 19000 }, frame: { n: 32, cost: 800 },
    lent: { places: 1, still: { n: 64, cost: 3000 }, frame: { n: 0, cost: 0 } } });
  assert.deepEqual(plain(S.camp.decor.frame), plain(was.camp.decor.frame));
  // a scene with none keeps what it kept, and its lent part is nothing
  assert.deepEqual(plain(S.yard.decor.lent), { places: 0, still: { n: 0, cost: 0 }, frame: { n: 0, cost: 0 } });
  for (const k of ['still', 'frame', 'realm']) for (const n of Object.keys(S)) assert.deepEqual(plain(S[n][k]), plain(was[n][k]), n + ' ' + k);
});

test('a scene is refused at counts when it cannot hold its lent places\' reserve, and a still place keeps none in a frame', () => {
  // the yard's frame, its weather and its two decoration places come to 14 812 of 16 000: room for two
  // open lent places and not three, and for four still ones
  const f = read(JSON.parse(SHIPPED)).world.scenes.yard, used = f.frame.cost + f.frame.weather.cost + f.decor.frame.cost;
  assert.equal(used, 14812);
  const lent = (n, still) => p => { for (let i = 0; i < n; i++) p.scenes.yard.decor['season' + i] = place('hang', 450 + 70 * i, 10, 40, 40, still); };
  assert.equal(ok(lent(2)).world.scenes.yard.decor.frame.cost, f.decor.frame.cost + 800);
  refused(lent(3), 'counts', 'pack.scenes.yard: costs up to 16012 fills in one frame of its moving and over layers, the weather and its decor places\' reserve and the tally\'s, more than 16000');
  assert.deepEqual(plain(ok(lent(4, true)).world.scenes.yard.decor.lent), { places: 4, still: { n: 256, cost: 12000 }, frame: { n: 0, cost: 0 } });
  // and the still layers: the yard's own, its places' and its tally's shapes, with one lent place's 64,
  // fill the 2000 with so many more, and one past them is refused
  const m = 2000 - (f.still.n + f.decor.still.n + f.realm.still.n + 64);
  const fill = n => p => { lent(1, true)(p); p.scenes.yard.still.push({ shapes: Array.from({ length: n }, () => rect(9, 9, 1, 1)) }); };
  ok(fill(m));
  refused(fill(m + 1), 'counts', 'pack.scenes.yard.still: draws 2001 shapes with its decor places\' reserve and the tally\'s, tiles and stamps counted out, more than 2000');
});
