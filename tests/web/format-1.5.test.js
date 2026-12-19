// Tests for format 1.5 in the pack library, web/js/pack.js: the sky sets, a preset's sky, a scene's
// sky, light and ground, the sky mark, the predicates dawn, dusk and fair, and the costs and limits
// the weather adds (docs/worlds.md, Format 1.5). Run with: node --test tests/web/format-1.5.test.js
// The fixture in fixtures/world-1.5.json is a small world pack of format 1.5: one sky set, a copy of
// the code's medieval set (web/js/sky.js); a preset that names it and takes every other part from
// another pack; an outdoor scene with a sky, a light and a ground, the sky mark and the phase's
// predicates; a scene that sees its sky through a window; and a cellar with a light alone. Every
// refusal test changes one thing in a copy of it and reads it back.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const PK = require('../../web/js/pack.js');
const S = require('../../web/js/sky.js');

const WEB = path.join(__dirname, '../../web');
const FIXTURE = fs.readFileSync(path.join(__dirname, 'fixtures/world-1.5.json'), 'utf8');
const WORLD = () => JSON.parse(FIXTURE).pack;
const clone = v => JSON.parse(JSON.stringify(v));
const range = n => Array.from({ length: n }, (_, i) => i);
const plain = v => JSON.parse(JSON.stringify(v));
const load = pack => PK.read(JSON.stringify({ kwpack: 1, pack }), { allowUnsigned: true });
function edited(edit) { const p = WORLD(); edit(p); return p; }
function rejected(edit, step, want) {
  const r = load(edited(edit));
  assert.deepEqual([r.ok, r.step, r.reason], [false, step, want]);
  return r;
}
function accepted(edit) {
  const r = load(edited(edit));
  assert.equal(r.ok, true, r.reason);
  return r;
}

// ---- Shorthands into the fixture -------------------------------------------------------------------

const SKY = p => p.skies['sky.test'], WP = p => p.worlds['world.test'];
const field = p => p.scenes['scene.field'], tower = p => p.scenes['scene.tower'], cellar = p => p.scenes['scene.cellar'];
const SP = 'pack.skies["sky.test"]', PP = 'pack.worlds["world.test"]';
const FP = 'pack.scenes["scene.field"]', TP = 'pack.scenes["scene.tower"]', CP = 'pack.scenes["scene.cellar"]';
const MARK = { k: 'sky' };

// The worst the weather does over a scene, worked out with sky.js directly: every sky set of the pack
// and the code's.
function weatherOf(pack, name) {
  const parts = S.partsOf(pack.scenes[name], S.WIDE), out = { fills: 0, glows: 0, blits: 0, visits: 0 };
  for (const set of Object.values(pack.skies || {}).concat([S.MEDIEVAL])) {
    const c = S.costOf(set, parts);
    for (const k of Object.keys(out)) out[k] = Math.max(out[k], c[k]);
  }
  return out;
}
// A copy of the fixture as a pack of format 1.minor: no sky set, no sky, light or ground, no sky mark,
// no predicate of 1.5, the preset without its sky, and streaming in the preset's scenes before 1.4,
// where it has a scene of its own.
function older(minor) {
  const p = WORLD();
  p.format = [1, minor];
  delete p.skies;
  p.provides = ['scenes', 'worlds'];
  delete WP(p).sky;
  if (minor < 4) WP(p).scenes.for.streaming = 'kw.medieval/scene.house';
  for (const sc of Object.values(p.scenes)) {
    for (const k of ['sky', 'light', 'ground']) delete sc[k];
    for (const k of ['still', 'moving', 'over']) for (const l of sc[k]) {
      l.shapes = l.shapes.filter(s => s.k !== 'sky');
      if (l.when) l.when = l.when.filter(w => !['dawn', 'dusk', 'fair'].includes(w.replace(/^!/, '')));
      if (l.when && !l.when.length) delete l.when;
    }
  }
  return p;
}

// ---- The fixture --------------------------------------------------------------------------------------

test('the 1.5 fixture reads clean, and its scenes carry the weather\'s costs beside their own', () => {
  const p = WORLD(), r = load(p);
  assert.equal(r.ok, true, r.reason);
  assert.deepEqual([r.id, plain(r.format), plain(r.provides)], ['test.sky', [1, 5], ['scenes', 'worlds', 'skies']]);
  assert.deepEqual(plain(r.data.skies['sky.test']), plain(S.MEDIEVAL), 'the sky set is kept as data, as the code has it');
  for (const n of ['scene.field', 'scene.tower', 'scene.cellar']) {
    const f = r.world.scenes[n].frame, w = weatherOf(p, n);
    assert.deepEqual(plain(f.weather), { cost: w.fills, glows: w.glows }, n);
    assert.equal(f.blits, w.blits + f.glows, n + ': the weather\'s blits and one for each of the scene\'s own glows');
    assert.equal(f.visits, w.visits, n);
    assert.ok(f.cost + w.fills <= 16000 && f.glows + w.glows <= 24 && f.blits <= 256 && f.visits <= 4000000, n);
  }
  // a scene outdoors visits more than one that sees its sky through a window, and the cellar's sky is
  // none at all
  const s = r.world.scenes;
  assert.ok(s['scene.field'].frame.visits > s['scene.tower'].frame.visits && s['scene.cellar'].frame.visits === 0);
});

test('the library reads [1, 0] to [1, 11], refuses [1, 12] at the format step, and a pack of 1.1 to 1.4 reads as before', () => {
  assert.deepEqual(PK.FORMAT, [1, 11]);
  assert.deepEqual(plain(load(Object.assign(WORLD(), { format: [1, 12] }))), { ok: false, step: 'format', reason: 'pack.format: is 1.12, newer than this engine\'s 1.11', id: 'test.sky' });
  for (const m of [1, 2, 3, 4]) {
    const r = load(older(m));
    assert.equal(r.ok, true, m + ': ' + r.reason);
    // a scene of a pack before 1.5 carries no cost of the weather
    for (const n of Object.keys(r.world.scenes)) assert.deepEqual(Object.keys(r.world.scenes[n].frame), ['n', 'cost', 'glows'], m + ' ' + n);
  }
});

test('the new fields, the sky mark and the new predicates are refused by name in 1.1 to 1.4', () => {
  for (const m of [1, 2, 3, 4]) {
    const cases = [
      [p => { p.skies = clone(WORLD().skies); }, 'pack.skies: is not a field here'],
      [p => { WP(p).sky = 'sky.test'; }, PP + '.sky: is not a field here'],
      [p => { field(p).sky = clone(field(WORLD()).sky); }, FP + '.sky: is not a field here'],
      [p => { cellar(p).light = clone(cellar(WORLD()).light); }, CP + '.light: is not a field here'],
      [p => { field(p).ground = clone(field(WORLD()).ground); }, FP + '.ground: is not a field here'],
      [p => { field(p).still[0].shapes.splice(1, 0, MARK); }, FP + '.still[0].shapes[1].k: "sky" is a mark of format 1.5, and this pack is of format 1.' + m],
      [p => { field(p).still[1].when = ['!dawn']; }, FP + '.still[1].when[0]: "dawn" is a predicate of format 1.5, and this pack is of format 1.' + m],
      [p => { field(p).still[1].when = ['dusk']; }, FP + '.still[1].when[0]: "dusk" is a predicate of format 1.5, and this pack is of format 1.' + m],
      [p => { field(p).moving[1].when = ['fair']; }, FP + '.moving[1].when[0]: "fair" is a predicate of format 1.5, and this pack is of format 1.' + m]];
    for (const [edit, want] of cases) {
      const p = older(m); edit(p);
      const r = load(p);
      assert.deepEqual([r.step, r.reason], ['fields', want], '1.' + m);
    }
    // day and night are named, and accepted, in every format
    const p = older(m);
    field(p).still[1].when = ['!day', 'night']; field(p).still[2].when = ['day', '!night'];
    assert.equal(load(p).ok, true, '1.' + m);
    // an unknown predicate lists the format's own
    field(p).still[1].when = ['dawning'];
    assert.equal(load(p).reason, FP + '.still[1].when[0]: must be a predicate: cond:<condition>, "tv", "inBed", "helmOff", "strike", "day", "night", each after an optional "!"');
  }
});

test('the closed lists of 1.5 are the format\'s, and the sky library\'s', () => {
  const L = PK.WORLD_LISTS;
  assert.deepEqual(L.PREDICATES, ['tv', 'inBed', 'helmOff', 'strike', 'day', 'night', 'dawn', 'dusk', 'fair']);
  assert.deepEqual(L.PREDICATES_14, ['tv', 'inBed', 'helmOff', 'strike', 'day', 'night']);
  assert.deepEqual(L.MARKS, ['things', 'rest', 'patron', 'sleeper', 'target', 'bubble', 'sky']);
  assert.deepEqual(L.MARKS_14, ['things', 'rest', 'patron', 'sleeper', 'target', 'bubble']);
  assert.deepEqual([L.SKY_PHASES, L.SKY_STATES, L.SKY_WINDS, L.CLOUD_TONES, L.LIGHT_KINDS, L.FALL_KINDS], plain([S.PHASES, S.STATES, S.WINDS, S.TONES, S.KINDS, S.FALLS]));
  assert.deepEqual([L.WASH_TONES, L.FALL_LAYERS, L.SMOKE_KINDS], [['fair', 'storm', 'snow', 'fog'], ['far', 'near'], ['fire', 'torch']]);
  const W = PK.WORLD_LIMITS;
  assert.deepEqual([W.skies, W.blits, W.visits, W.frameCost, W.glows], [4, 256, 4000000, 16000, 24]);
  assert.deepEqual([W.blits, W.visits, W.frameCost, W.glows], [S.LIMITS.blits, S.LIMITS.visits, S.LIMITS.fills, S.LIMITS.glows]);
});

test('without the sky library, a scene with a sky or a light is read with its own costs alone, since no weather is drawn there', () => {
  const src = fs.readFileSync(path.join(WEB, 'js/pack.js'), 'utf8'), mod = { exports: {} };
  const req = p => { if (p.endsWith('sky.js')) throw new Error('not here'); return require(path.join(WEB, 'js', p)); };
  vm.runInContext(src, vm.createContext({ module: mod, require: req, console }), { filename: 'pack-no-sky.js' });
  const read = p => mod.exports.read(JSON.stringify({ kwpack: 1, pack: p }), { allowUnsigned: true });
  const r = read(WORLD());
  assert.equal(r.ok, true, r.reason);
  for (const n of Object.keys(r.world.scenes)) assert.equal(r.world.scenes[n].frame.weather, undefined, n + ': no weather is costed');
  assert.equal(read(older(4)).ok, true, 'a pack with no sky or light reads as before');
});

// ---- One refused copy for each rule of section 4 ------------------------------------------------------

const RULES = [
  // the sky set's fields
  [p => { SKY(p).extra = 1; }, 'fields', SP + '.extra: is not a field here'],
  [p => { delete SKY(p).name; }, 'fields', SP + '.name: is missing'],
  [p => { delete SKY(p).slow; }, 'fields', SP + '.slow: is missing'],
  [p => { p.skies.Sky = SKY(p); }, 'fields', 'pack.skies.Sky: is not a valid id'],
  [p => { delete SKY(p).phases.dusk; }, 'fields', SP + '.phases.dusk: is missing'],
  [p => { SKY(p).phases.noon = SKY(p).phases.day; }, 'fields', SP + '.phases.noon: is not a field here'],
  [p => { delete SKY(p).weather.thunder; }, 'fields', SP + '.weather.thunder: is missing'],
  [p => { SKY(p).weather.hail = {}; }, 'fields', SP + '.weather.hail: is not a field here'],
  [p => { delete SKY(p).wind.strong; }, 'fields', SP + '.wind.strong: is missing'],
  [p => { SKY(p).phases.day.stops = null; }, 'fields', SP + '.phases.day.stops: may be null only in night'],
  [p => { SKY(p).phases.day.stops = [[0, '#000000']]; }, 'fields', SP + '.phases.day.stops: must hold 2 to 8 entries, not 1'],
  [p => { SKY(p).phases.day.stops = range(9).map(i => [i / 8, '#000000']); }, 'fields', SP + '.phases.day.stops: must hold 2 to 8 entries, not 9'],
  [p => { SKY(p).phases.day.stops[0][0] = 0.1; }, 'fields', SP + '.phases.day.stops[0][0]: the first fraction must be 0'],
  [p => { SKY(p).phases.day.stops[2][0] = 0.9; }, 'fields', SP + '.phases.day.stops: the last fraction must be 1'],
  [p => { SKY(p).phases.dawn.stops[2][0] = 0.42; }, 'fields', SP + '.phases.dawn.stops[2][0]: the fractions must rise'],
  [p => { SKY(p).phases.day.stops[1] = [0.5, '#4F90DE']; }, 'fields', SP + '.phases.day.stops[1][1]: must be a hex colour'],
  [p => { SKY(p).phases.day.rain = '@base.k'; }, 'fields', SP + '.phases.day.rain: must be a hex colour'],
  [p => { SKY(p).phases.day.fog = { rgb: '#ffffff', a: 0.5 }; }, 'fields', SP + '.phases.day.fog: must be a hex colour'],
  [p => { SKY(p).phases.day.stars = 1.5; }, 'fields', SP + '.phases.day.stars: must be a number from 0 to 1'],
  [p => { SKY(p).phases.day.lamps = 1; }, 'fields', SP + '.phases.day.lamps: must be true or false'],
  [p => { SKY(p).phases.dawn.grade.gamma = 4; }, 'fields', SP + '.phases.dawn.grade.gamma: must be a number from 0.5 to 3'],
  [p => { SKY(p).phases.dawn.grade.gain = [1, 1]; }, 'fields', SP + '.phases.dawn.grade.gain: must be three gains [r, g, b]'],
  [p => { SKY(p).phases.dawn.grade.gain[2] = 1.6; }, 'fields', SP + '.phases.dawn.grade.gain[2]: must be a number from 0.5 to 1.5'],
  [p => { SKY(p).phases.dawn.grade.sat = 2.5; }, 'fields', SP + '.phases.dawn.grade.sat: must be a number from 0 to 2'],
  [p => { SKY(p).phases.dawn.grade.air = ['#e8b9a6']; }, 'fields', SP + '.phases.dawn.grade.air: must be [colour, strength]'],
  [p => { delete SKY(p).phases.day.cloud.snow; }, 'fields', SP + '.phases.day.cloud.snow: is missing'],
  [p => { SKY(p).phases.day.cloud.fair = ['#ffffff']; }, 'fields', SP + '.phases.day.cloud.fair: must be [light, shade], two hex colours'],
  [p => { SKY(p).phases.day.window[1] = 2; }, 'fields', SP + '.phases.day.window[1]: must be a number from 0 to 1'],
  [p => { delete SKY(p).phases.night.reflect; }, 'fields', SP + '.phases.night.reflect: is missing'],
  [p => { SKY(p).sun.high.r = 100; }, 'fields', SP + '.sun.high.r: must be a number from 4 to 96'],
  [p => { delete SKY(p).sun.low; }, 'fields', SP + '.sun.low: is missing'],
  [p => { SKY(p).sun.low.bloom[2] = 500; }, 'fields', SP + '.sun.low.bloom[2]: must be a number from 8 to 480'],
  [p => { SKY(p).sun.high.halo[2] = 5; }, 'fields', SP + '.sun.high.halo[2]: must be a number from 0.5 to 4'],
  [p => { SKY(p).sun.low.band = ['#ff9a50', 0.4, 1]; }, 'fields', SP + '.sun.low.band: must be [colour, strength]'],
  [p => { SKY(p).moon.lit.pop(); }, 'fields', SP + '.moon.lit: must be three hex colours'],
  [p => { SKY(p).moon.halo[2] = 0.5; }, 'fields', SP + '.moon.halo[2]: must be a number from 1 to 4'],
  [p => { SKY(p).moon.phase = 0.5; }, 'fields', SP + '.moon.phase: is not a field here'],
  [p => { SKY(p).light.rainbow = ['#ff4a3d']; }, 'fields', SP + '.light.rainbow: must hold 2 to 8 entries, not 1'],
  [p => { SKY(p).light.rays = []; }, 'fields', SP + '.light.rays: is not a field here'],
  [p => { SKY(p).weather.fog.sky = ['mist', 0.62]; }, 'fields', SP + '.weather.fog.sky[0]: must be one of "fair", "storm", "snow", "fog"'],
  [p => { SKY(p).weather.cloud.clouds.tone = 'fog'; }, 'fields', SP + '.weather.cloud.clouds.tone: must be one of "fair", "storm", "snow"'],
  [p => { SKY(p).weather.cloud.clouds.per = 17; }, 'fields', SP + '.weather.cloud.clouds.per: must be a number from 0 to 16'],
  [p => { SKY(p).weather.cloud.clouds.size[0] = 0.1; }, 'fields', SP + '.weather.cloud.clouds.size[0]: must be a number from 0.2 to 3'],
  [p => { SKY(p).weather.snow.grade.lift = 1.5; }, 'fields', SP + '.weather.snow.grade.lift: must be a number from 0 to 1'],
  [p => { SKY(p).weather.fog.haze = [0.62]; }, 'fields', SP + '.weather.fog.haze: must be [top, bottom]'],
  [p => { SKY(p).weather.fog.banks.far = 1.5; }, 'fields', SP + '.weather.fog.banks.far: must be a whole number from 0 to 16'],
  [p => { SKY(p).weather.rain.fall = range(5).map(() => clone(SKY(p).weather.rain.fall[0])); }, 'fields', SP + '.weather.rain.fall: must hold 0 to 4 entries, not 5'],
  [p => { SKY(p).weather.rain.fall[0].kind = 'hail'; }, 'fields', SP + '.weather.rain.fall[0].kind: must be one of "streak", "pellet", "flake"'],
  [p => { SKY(p).weather.rain.fall[0].layer = 'mid'; }, 'fields', SP + '.weather.rain.fall[0].layer: must be one of "far", "near"'],
  [p => { SKY(p).weather.rain.fall[0].speed = 0; }, 'fields', SP + '.weather.rain.fall[0].speed: must be a number from 1 to 1000'],
  [p => { delete SKY(p).weather.rain.fall[0].a; }, 'fields', SP + '.weather.rain.fall[0].a: is missing'],
  [p => { SKY(p).weather.rain.splash = 121; }, 'fields', SP + '.weather.rain.splash: must be a number from 0 to 120'],
  [p => { SKY(p).weather.rain.pane = 41; }, 'fields', SP + '.weather.rain.pane: must be a number from 0 to 40'],
  [p => { SKY(p).weather.rain.ambient = 0.51; }, 'fields', SP + '.weather.rain.ambient: must be a number from 0 to 0.5'],
  [p => { SKY(p).weather.rain.ambient = '0.2'; }, 'fields', SP + '.weather.rain.ambient: must be a number from 0 to 0.5'],
  [p => { SKY(p).weather.rain.wets = 'yes'; }, 'fields', SP + '.weather.rain.wets: must be true or false'],
  [p => { SKY(p).weather.thunder.flash.every = 1000; }, 'fields', SP + '.weather.thunder.flash.every: must be a whole number from 2000 to 60000'],
  [p => { SKY(p).weather.thunder.flash.jitter = 9001; }, 'fields', SP + '.weather.thunder.flash.jitter: must be a whole number from 0 to 9000'],
  [p => { SKY(p).weather.thunder.flash.bolt = 1001; }, 'fields', SP + '.weather.thunder.flash.bolt: must be a whole number from 0 to 1000'],
  [p => { SKY(p).weather.thunder.flash.keys = [[0, 0]]; }, 'fields', SP + '.weather.thunder.flash.keys: must hold 2 to 8 entries, not 1'],
  [p => { SKY(p).weather.thunder.flash.keys = range(9).map(i => [i * 10, i === 8 ? 0 : 1]); }, 'fields', SP + '.weather.thunder.flash.keys: must hold 2 to 8 entries, not 9'],
  [p => { SKY(p).weather.thunder.flash.keys[2][0] = 60; }, 'fields', SP + '.weather.thunder.flash.keys[2][0]: the times must rise'],
  [p => { SKY(p).weather.thunder.flash.keys[4][0] = 2001; }, 'fields', SP + '.weather.thunder.flash.keys[4][0]: must be a whole number from 0 to 2000'],
  [p => { SKY(p).weather.thunder.flash.keys[4][1] = 0.1; }, 'fields', SP + '.weather.thunder.flash.keys[4][1]: the last key must be 0, the flash over'],
  [p => { delete SKY(p).weather.thunder.flash.glow; }, 'fields', SP + '.weather.thunder.flash.glow: is missing'],
  [p => { SKY(p).weather.thunder.flash.core = '#F4F8FF'; }, 'fields', SP + '.weather.thunder.flash.core: must be a hex colour'],
  [p => { SKY(p).wind.calm.slant = 3; }, 'fields', SP + '.wind.calm.slant: must be a number from -2 to 2'],
  [p => { SKY(p).wind.strong.speed = 0.4; }, 'fields', SP + '.wind.strong.speed: must be a number from 0.5 to 2'],
  [p => { delete SKY(p).wind.calm.trees; }, 'fields', SP + '.wind.calm.trees: is missing'],
  [p => { SKY(p).wind.calm.cuts = [12, 39]; }, 'fields', SP + '.wind.calm.cuts: is not a field here'],
  [p => { SKY(p).slow.fade = 0.2; }, 'fields', SP + '.slow.fade: must be a number from 0.25 to 10'],
  [p => { SKY(p).slow.rainbow = 121; }, 'fields', SP + '.slow.rainbow: must be a number from 0 to 120'],
  [p => { p.provides = ['scenes', 'worlds']; }, 'rules', 'pack.provides: must list "skies", which the pack holds'],
  [p => { p.skies = {}; delete WP(p).sky; }, 'rules', 'pack.provides: lists "skies", which the pack does not hold'],
  [p => { for (const i of range(4)) p.skies['sky.x' + i] = clone(SKY(p)); }, 'counts', 'pack.skies: holds 5 sky sets, more than 4'],
  // the preset's sky
  [p => { WP(p).sky = 'sky.none'; }, 'references', PP + '.sky: names a sky set, "sky.none", that the pack does not have'],
  [p => { WP(p).sky = 'Sky set'; }, 'fields', PP + '.sky: must be a local id or "<pack id>/<id>"'],
  [p => { WP(p).sky = 'test.sky/sky.none'; }, 'references', PP + '.sky: names a sky set, "test.sky/sky.none", that the pack does not have'],
  // a scene's sky
  [p => { field(p).sky.extra = 1; }, 'fields', FP + '.sky.extra: is not a field here'],
  [p => { delete field(p).sky.box.h; }, 'fields', FP + '.sky.box.h: is missing'],
  [p => { delete field(p).sky.stars; }, 'fields', FP + '.sky.stars: is missing'],
  [p => { field(p).sky.box.p[0] = { x: 1 }; }, 'fields', FP + '.sky.box.p[0].x: is not a term here: a scalar of a scene\'s sky, light or ground takes c, L, R, T and W alone'],
  [p => { field(p).sky.horizon = { c: 470, wave: [4, 900, 0] }; }, 'fields', FP + '.sky.horizon.wave: is not a term here: a scalar of a scene\'s sky, light or ground takes c, L, R, T and W alone'],
  [p => { field(p).sky.horizon = { c: 470, h: [1, 4] }; }, 'fields', FP + '.sky.horizon.h: is not a term here: a scalar of a scene\'s sky, light or ground takes c, L, R, T and W alone'],
  [p => { field(p).sky.box.w = { W: 1, targetDx: 1 }; }, 'fields', FP + '.sky.box.w.targetDx: is not a term here: a scalar of a scene\'s sky, light or ground takes c, L, R, T and W alone'],
  [p => { field(p).sky.box.w = { W: 1.1 }; }, 'fields', FP + '.sky.box.w.W: must be a multiple of 1/8 from -8 to 8'],
  [p => { field(p).sky.horizon = 3000; }, 'fields', FP + '.sky.horizon: must be a multiple of 1/8 from -2048 to 2048'],
  [p => { field(p).sky.night = []; }, 'fields', FP + '.sky.night: must hold 1 to 8 entries, not 0'],
  [p => { field(p).sky.night = range(9).map(i => [i / 8, '#000000']); }, 'fields', FP + '.sky.night: must hold 1 to 8 entries, not 9'],
  [p => { field(p).sky.night[1][0] = 0.125; }, 'fields', FP + '.sky.night[1][0]: the fractions must rise'],
  [p => { field(p).sky.night[0][1] = '@base.k'; }, 'fields', FP + '.sky.night[0][1]: must be a hex colour'],
  [p => { delete field(p).sky.stars.p; }, 'fields', FP + '.sky.stars.p: is missing'],
  [p => { field(p).sky.stars.r = 2; }, 'fields', FP + '.sky.stars.r: is not a field of the effect "stars"'],
  [p => { field(p).sky.stars.n = 401; }, 'fields', FP + '.sky.stars.n: must be a whole number from 1 to 400'],
  [p => { field(p).sky.stars.of = ['@base.k', '#ffffff', '#ffffff']; }, 'fields', FP + '.sky.stars.of[0]: must be a hex colour'],
  [p => { field(p).sky.twinkle.colour = '@base.w'; }, 'fields', FP + '.sky.twinkle.colour: must be a hex colour'],
  [p => { field(p).sky.twinkle.p = [{ x: 1 }, 0]; }, 'fields', FP + '.sky.twinkle.p[0].x: is not a term here: a scalar of a scene\'s sky, light or ground takes c, L, R, T and W alone'],
  [p => { field(p).sky.moon = [780, 90]; }, 'fields', FP + '.sky.moon: must be [x, y, r]'],
  [p => { field(p).sky.moon[0] = 961; }, 'fields', FP + '.sky.moon[0]: must be a whole number from 0 to 960'],
  [p => { field(p).sky.moon[1] = 90.5; }, 'fields', FP + '.sky.moon[1]: must be a whole number from 0 to 600'],
  [p => { field(p).sky.moon[2] = 3; }, 'fields', FP + '.sky.moon[2]: must be a number from 4 to 64'],
  [p => { delete field(p).sky.horizon; }, 'rules', FP + '.sky.horizon: is required on a sky with no window'],
  [p => { field(p).sky.box.w = { W: 2 }; }, 'rules', FP + '.sky.box.w: the length reaches 5824 at its greatest, above 4096'],
  [p => { tower(p).sky.box.h = 0; }, 'rules', TP + '.sky.box.h: the length reaches 0 at its least, below 1'],
  [p => { field(p).sky.stars.p = [{ c: 1000, R: 1 }, 0]; }, 'rules', FP + '.sky.stars.p[0]: the offset reaches 2936 at its greatest, above 2048'],
  [p => { tower(p).sky.window.scale = 0.05; }, 'fields', TP + '.sky.window.scale: must be a number from 0.1 to 1'],
  [p => { delete tower(p).sky.window.scale; }, 'fields', TP + '.sky.window.scale: is missing'],
  [p => { tower(p).sky.window.panes = range(9).map(() => [400, 120, 10, 10]); }, 'fields', TP + '.sky.window.panes: must hold 1 to 8 entries, not 9'],
  [p => { tower(p).sky.window.panes[0][0] = 400.5; }, 'fields', TP + '.sky.window.panes[0][0]: must be a whole number from 0 to 960'],
  [p => { tower(p).sky.window.panes[1] = [400, 120, 76]; }, 'fields', TP + '.sky.window.panes[1]: must be [x, y, w, h], whole numbers on the grid'],
  [p => { tower(p).sky.window.panes[0] = [900, 120, 76, 60]; }, 'rules', TP + '.sky.window.panes[0]: the pane, 900 120 976 180, leaves the 960 by 600 grid'],
  // the sky mark
  [p => { field(p).still[0].shapes.splice(1, 1); }, 'rules', FP + ': a scene shows its sky through the backdrop once: it needs exactly one sky mark, not 0'],
  [p => { field(p).still[1].shapes.push(MARK); }, 'rules', FP + ': a scene shows its sky through the backdrop once: it needs exactly one sky mark, not 2'],
  [p => { field(p).moving[0].shapes.push(MARK); }, 'fields', FP + '.moving[0].shapes[1].k: the sky mark is painted into the backdrop, so it goes in a still layer'],
  [p => { field(p).still[0].shapes[1] = { k: 'sky', p: [0, 0] }; }, 'fields', FP + '.still[0].shapes[1].p: is not a field here'],
  [p => { field(p).still[0].shapes.push({ k: 'tile', step: 160, phase: 0, from: { L: 1 }, to: { R: 1 }, shapes: [MARK] }); }, 'fields', FP + '.still[0].shapes[4].shapes[0].k: "sky" is allowed only in a layer of a scene, outside tiles'],
  [p => { cellar(p).still[0].shapes.push(MARK); }, 'references', CP + '.still[0].shapes[1].k: the sky mark needs the scene\'s sky'],
  // a scene's light
  [p => { delete cellar(p).light.floor; }, 'fields', CP + '.light.floor: is missing'],
  [p => { cellar(p).light.floor = [520]; }, 'fields', CP + '.light.floor: must be [y0, y1]'],
  [p => { cellar(p).light.indoor = 'yes'; }, 'fields', CP + '.light.indoor: must be true or false'],
  [p => { cellar(p).light.lights = []; }, 'fields', CP + '.light.lights: must hold 1 to 8 entries, not 0'],
  [p => { cellar(p).light.lights = range(9).map(() => [300, 400, 'fire', 200]); }, 'fields', CP + '.light.lights: must hold 1 to 8 entries, not 9'],
  [p => { cellar(p).light.lights[0][2] = 'torch'; }, 'fields', CP + '.light.lights[0][2]: must be one of "lamp", "fire", "window"'],
  [p => { cellar(p).light.lights[0][3] = 39; }, 'fields', CP + '.light.lights[0][3]: must be a number from 40 to 1000'],
  [p => { cellar(p).light.lights[0] = [300, 400, 'fire']; }, 'fields', CP + '.light.lights[0]: must be [x, y, kind, reach]'],
  [p => { cellar(p).light.lights[0][0] = { c: 300, wave: [1, 100, 0] }; }, 'fields', CP + '.light.lights[0][0].wave: is not a term here: a scalar of a scene\'s sky, light or ground takes c, L, R, T and W alone'],
  [p => { cellar(p).light.casters = range(33).map(() => clone(cellar(WORLD()).light.casters[0])); }, 'fields', CP + '.light.casters: must hold 0 to 32 entries, not 33'],
  [p => { cellar(p).light.casters[0].pts = [[0, 0], [10, 0]]; }, 'fields', CP + '.light.casters[0].pts: must hold 3 to 12 entries, not 2'],
  [p => { cellar(p).light.casters[0].pts = range(13).map(i => [Math.round(100 * Math.cos(i / 2)), 50 + Math.round(40 * Math.sin(i / 2))]); }, 'fields', CP + '.light.casters[0].pts: must hold 3 to 12 entries, not 13'],
  [p => { cellar(p).light.casters[0].pts[2][1] = 601; }, 'fields', CP + '.light.casters[0].pts[2][1]: must be a number from 0 to 600'],
  [p => { delete cellar(p).light.casters[0].base; }, 'fields', CP + '.light.casters[0].base: is missing'],
  [p => { cellar(p).light.casters[0].every = { step: 3, phase: 0, from: 0, to: 960 }; }, 'fields', CP + '.light.casters[0].every.step: must be a whole number from 4 to 960'],
  [p => { cellar(p).light.casters[0].every = { step: 160, phase: 0, from: 0 }; }, 'fields', CP + '.light.casters[0].every.to: is missing'],
  [p => { cellar(p).light.casters[0].pts = [[600, 0], [640, 70], [640, 0], [600, 70]]; }, 'rules', CP + '.light.casters[0].pts: must be a convex polygon, its points in order'],
  [p => { cellar(p).light.casters[0].pts[1] = [600, 0]; }, 'rules', CP + '.light.casters[0].pts[1]: is the same point as the one before it'],
  [p => { cellar(p).light.floor[1] = { c: 0, W: 1 }; }, 'rules', CP + '.light.floor[1]: the offset reaches 2912 at its greatest, above 2048'],
  // a scene's ground
  [p => { tower(p).ground = { band: [540, 600] }; }, 'rules', TP + '.ground: is only for a scene outdoors, with a sky and no window'],
  [p => { cellar(p).ground = { band: [540, 600] }; }, 'rules', CP + '.ground: is only for a scene outdoors, with a sky and no window'],
  [p => { field(p).ground.extra = 1; }, 'fields', FP + '.ground.extra: is not a field here'],
  [p => { field(p).ground.band = 540; }, 'fields', FP + '.ground.band: must be [y0, y1]'],
  [p => { field(p).ground.ledges = range(65).map(() => [0, 400, 10, 2]); }, 'fields', FP + '.ground.ledges: must hold 0 to 64 entries, not 65'],
  [p => { field(p).ground.ledges[0][3] = 17; }, 'fields', FP + '.ground.ledges[0][3]: must be a whole number from 1 to 16'],
  [p => { field(p).ground.ledges[0] = 'roof'; }, 'fields', FP + '.ground.ledges[0]: must be [x, y, w, d], { "slope": [x0, y0, x1, y1] } or { "every", "at" }'],
  [p => { field(p).ground.ledges[1].slope.pop(); }, 'fields', FP + '.ground.ledges[1].slope: must be [x0, y0, x1, y1]'],
  [p => { field(p).ground.ledges[1].d = 2; }, 'fields', FP + '.ground.ledges[1].d: is not a field here'],
  [p => { field(p).ground.ledges[2].at = range(9).map(() => [0, 411, 80, 3]); }, 'fields', FP + '.ground.ledges[2].at: must hold 1 to 8 entries, not 9'],
  [p => { field(p).ground.ledges[2].at[0][3] = 0; }, 'fields', FP + '.ground.ledges[2].at[0][3]: must be a whole number from 1 to 16'],
  [p => { delete field(p).ground.ledges[2].every.phase; }, 'fields', FP + '.ground.ledges[2].every.phase: is missing'],
  [p => { field(p).ground.puddles = range(9).map(() => [400, 560, 30, 6]); }, 'fields', FP + '.ground.puddles: must hold 0 to 8 entries, not 9'],
  [p => { field(p).ground.puddles[0][3] = 0; }, 'rules', FP + '.ground.puddles[0][3]: the length reaches 0 at its least, below 1'],
  [p => { field(p).ground.sway = range(5).map(() => [200, 380, 60, 90]); }, 'fields', FP + '.ground.sway: must hold 0 to 4 entries, not 5'],
  [p => { field(p).ground.sway = [[0, 0, 60, 300], [100, 0, 60, { c: 301 }]]; }, 'rules', FP + '.ground.sway: holds 601 rows in all, more than 600'],
  [p => { field(p).ground.smoke = range(5).map(() => [500, 440, 'fire']); }, 'fields', FP + '.ground.smoke: must hold 0 to 4 entries, not 5'],
  [p => { field(p).ground.smoke[0][2] = 'candle'; }, 'fields', FP + '.ground.smoke[0][2]: must be one of "fire", "torch"'],
  [p => { field(p).ground.smoke[0] = [500, 440]; }, 'fields', FP + '.ground.smoke[0]: must be [x, y, kind]'],
  // the predicates
  [p => { field(p).still[1].when = ['!dawning']; }, 'fields', FP + '.still[1].when[0]: must be a predicate: cond:<condition>, "tv", "inBed", "helmOff", "strike", "day", "night", "dawn", "dusk", "fair", each after an optional "!"'],
  [p => { field(p).still[1].when = ['dawn', '!dawn']; }, 'fields', FP + '.still[1].when[1]: names a predicate already named']];

test('one refused copy of the 1.5 fixture for each rule of section 4, with its step and reason', () => {
  const wrong = [];
  for (const [edit, step, want] of RULES) {
    const r = load(edited(edit));
    if (r.ok || r.step !== step || r.reason !== want) wrong.push({ want: [step, want], got: [r.ok, r.step, r.reason] });
  }
  assert.deepEqual(wrong, []);
});

// ---- Each count at its edge ------------------------------------------------------------------------------

test('each count of 1.5 is accepted at its edge', () => {
  accepted(p => { for (const i of range(3)) p.skies['sky.x' + i] = clone(SKY(p)); });
  accepted(p => { SKY(p).phases.day.stops = range(8).map(i => [i / 7 === 1 ? 1 : Math.round(i / 7 * 1000) / 1000, '#4f90de']); });
  accepted(p => { field(p).sky.night = range(8).map(i => [i / 8, '#0b0f24']); });
  accepted(p => { SKY(p).weather.rain.fall = range(4).map(i => ({ layer: i % 2 ? 'near' : 'far', kind: 'pellet', per: 0.1, len: 2, speed: 300, a: 0.5 })); });
  accepted(p => { SKY(p).weather.thunder.flash.keys = range(8).map(i => [i * 250, i === 7 ? 0 : 1]); });
  accepted(p => { SKY(p).weather.thunder.flash.jitter = SKY(p).weather.thunder.flash.every; });
  accepted(p => { SKY(p).light.rainbow = range(8).map(() => '#ffffff'); });
  // the open sky's shadow, from none to 0.5, and a state that gives none
  accepted(p => { SKY(p).weather.overcast.ambient = 0.5; SKY(p).weather.clear.ambient = 0; delete SKY(p).weather.fog.ambient; });
  accepted(p => { tower(p).sky.window.panes = range(8).map(i => [400 + 20 * i, 120, 20, 124]); });
  accepted(p => { tower(p).sky.window.panes = [[0, 0, 960, 600]]; });
  accepted(p => { cellar(p).light.lights = range(8).map(i => [100 * i, 400, 'fire', 200]); });
  accepted(p => { cellar(p).light.casters = range(32).map(i => ({ pts: [[20 * i, 0], [20 * i + 10, 0], [20 * i + 5, 40]], base: 530 })); });
  accepted(p => { cellar(p).light.casters[0].pts = range(12).map(i => [Math.round(600 + 50 * Math.cos(i * Math.PI / 6)), Math.round(60 + 50 * Math.sin(i * Math.PI / 6))]); });
  accepted(p => { field(p).ground.ledges = range(64).map(i => [15 * i, 400, 10, 16]); });
  // eight at each place of a row, the row short enough that the 128 ledges laid out hold
  accepted(p => { field(p).ground.ledges[2] = { every: { step: 160, phase: 0, from: 0, to: 960 }, at: range(8).map(i => [10 * i, 411, 8, 1]) }; });
  accepted(p => { field(p).ground.puddles = range(8).map(i => [100 * i, 560, 30, 6]); });
  accepted(p => { field(p).ground.sway = [[0, 0, 60, 150], [100, 0, 60, 150], [200, 0, 60, 150], [300, 0, 60, { c: 150 }]]; });
  accepted(p => { field(p).ground.smoke = range(4).map(i => [100 * i, 440, 'torch']); });
  // a preset may name a sky set of another pack, which is looked for where the world is put together
  accepted(p => { WP(p).sky = 'kw.medieval/sky.medieval'; });
  // and need not name one at all, and then takes the base world's
  accepted(p => { delete WP(p).sky; });
  // a sky with a window needs no horizon, and does not read one
  accepted(p => { tower(p).sky.horizon = 100; });
  // the night alone may give null stops; dawn, dusk, day, night and fair are each a predicate of 1.5
  accepted(p => { field(p).still[1].when = ['dawn', '!dusk', 'night', '!fair']; });
});

// ---- The costs and the limits ------------------------------------------------------------------------------

// A dith of the scene's own, in a moving layer, costing n fills: ceil(h / 2) of them, w 4 wide.
const dith = n => ({ k: 'dith', p: [0, 0], w: 4, h: 2 * n, colour: '#000000' });
const glowAt = i => ({ k: 'glow', p: [20 * i, 300], r: 8, colour: '#ffb000', a: 0.5 });

test('a frame of 16 000 fills, its own and the weather\'s, is accepted, and 16 001 refused', () => {
  const p = WORLD(), base = load(p).world.scenes['scene.field'].frame, w = weatherOf(p, 'scene.field');
  let need = 16000 - base.cost - w.fills;
  assert.ok(need > 0 && need < 4096);
  const fill = q => { const a = Math.min(need, 2048); field(q).moving.push({ shapes: [dith(a)].concat(need > a ? [dith(need - a)] : []) }); };
  const r = accepted(fill);
  assert.equal(r.world.scenes['scene.field'].frame.cost + r.world.scenes['scene.field'].frame.weather.cost, 16000);
  rejected(q => { fill(q); field(q).moving.push({ shapes: [{ k: 'rect', p: [0, 0], w: 1, h: 1, fill: '#000000' }] }); }, 'counts',
    FP + ': costs up to 16001 fills in one frame of its moving and over layers and the weather, more than 16000');
  // the weather is the worst of every sky set of the pack, and of the code's
  need = 0;
  const heavy = q => { const s = clone(SKY(q)); s.weather.rain.fall = range(4).map(() => ({ layer: 'far', kind: 'streak', per: 10, len: 32, speed: 1000, a: 1 })); q.skies['sky.heavy'] = s; };
  const h = edited(heavy), hw = weatherOf(h, 'scene.field');
  assert.ok(hw.fills > w.fills);
  // so heavy a set is refused first on its own, over the reference scenes (below)
  rejected(heavy, 'counts', 'pack.skies["sky.heavy"]: costs up to ' + S.setCost(h.skies['sky.heavy']).fills + ' fills in one frame over the reference scenes, more than ' + S.SET_ROOM.fills);
});

test('a sky set is costed over the reference scenes whatever scenes its pack gives, none included, and the medieval set fits them', () => {
  const m = S.setCost(S.MEDIEVAL);
  for (const k of ['fills', 'glows', 'blits', 'visits']) assert.ok(m[k] <= S.SET_ROOM[k], k + ': ' + m[k] + ' over ' + S.SET_ROOM[k]);
  // a pack of a sky set and a preset naming it, with no scene at all: its set would be drawn over
  // the base world's scenes, so a set past the room is refused
  const heavy = s => { s.weather.rain.fall = range(4).map(() => ({ layer: 'far', kind: 'streak', per: 10, len: 32, speed: 1000, a: 1 })); return s; };
  const skiesOnly = edit => {
    const p = WORLD(), set = clone(SKY(p));
    const q = { id: p.id, name: p.name, version: p.version, format: p.format, licence: p.licence, provides: ['skies', 'worlds'], skies: { 'sky.test': edit ? edit(set) : set },
      worlds: { 'world.test': Object.assign(clone(WP(p)), { sky: 'sky.test' }) } };
    return PK.read(JSON.stringify({ kwpack: 1, pack: q }), { allowUnsigned: true });
  };
  assert.equal(skiesOnly().ok, true, skiesOnly().reason);
  const r = skiesOnly(heavy), c = S.setCost(heavy(clone(SKY(WORLD()))));
  assert.ok(c.fills > S.SET_ROOM.fills);
  assert.deepEqual([r.ok, r.step, r.reason], [false, 'counts', 'pack.skies["sky.test"]: costs up to ' + c.fills + ' fills in one frame over the reference scenes, more than ' + S.SET_ROOM.fills]);
});

test('the rows a scene lays out are held at the widest screen: 128 ledges, 96 casters, a ledge 2 912 wide, and the snow and wet ground costed with the still layers', () => {
  const widest = q => S.laidOut(field(q), { HL: -976, HR: 1936, HT: -602 });
  const ledges = q => { field(q).ground.ledges.push({ every: { step: 4, phase: 0, from: { L: 1 }, to: { R: 1 } }, at: [[0, 411, 2, 3]] }); };
  rejected(ledges, 'counts', FP + '.ground: lays out ' + widest(edited(ledges)).ledges + ' ledges at the widest screen, more than 128');
  const casters = q => { field(q).light.casters.push({ pts: [[0, 0], [4, 0], [2, 9]], base: 530, every: { step: 8, phase: 0, from: { L: 1 }, to: { R: 1 } } }); };
  rejected(casters, 'counts', FP + '.light: lays out ' + widest(edited(casters)).casters + ' casters at the widest screen, more than 96');
  const wide = q => { field(q).ground.ledges.push([{ L: 1 }, 400, { W: 1, c: 100 }, 3]); };
  rejected(wide, 'counts', FP + '.ground: has a ledge 3012 wide at the widest screen, more than 2912');
  accepted(q => { field(q).ground.ledges.push([{ L: 1 }, 400, { W: 1 }, 3]); });
  // the medieval scenes lay out well within them
  const med = JSON.parse(fs.readFileSync(path.join(WEB, 'packs/medieval.pack.json'), 'utf8')).pack;
  for (const n of ['battlement', 'camp', 'yard']) { const w = S.laidOut(med.scenes[n], { HL: -976, HR: 1936, HT: -602 }); assert.ok(w.ledges <= 96 && w.casters <= 64, n + ': ' + JSON.stringify(w)); }
  // the snow lying, the wet ground and the haze are counted with the still layers' fills
  const r = load(WORLD()), still = r.world.scenes['scene.field'].still;
  const sets = Object.values(WORLD().skies).concat([S.MEDIEVAL]), parts = S.partsOf(field(WORLD()), S.WIDE);
  assert.ok(still.weather > 150);
  assert.equal(still.weather, Math.max(...sets.map(set => S.costOf(set, parts).still)));
});

test('a frame of 24 glows, the scene\'s and the weather\'s, is accepted, and 25 refused', () => {
  const p = WORLD(), base = load(p).world.scenes['scene.field'].frame, w = weatherOf(p, 'scene.field'), n = 24 - base.glows - w.glows;
  const add = k => q => { field(q).moving.push({ shapes: range(k).map(glowAt) }); };
  const r = accepted(add(n));
  assert.equal(r.world.scenes['scene.field'].frame.glows + r.world.scenes['scene.field'].frame.weather.glows, 24);
  rejected(add(n + 1), 'counts', FP + ': draws 25 glows in one frame, more than 24');
});

test('a frame of 256 blits, the weather\'s and one for each glow of the scene\'s own, is accepted, and 257 refused', () => {
  // the fog's banks at their most, four fires smoking and the scene's glows raise the blits, and the
  // parts that sway, one blit for each four rows and one more, bring them to the edge
  const heavy = q => {
    const s = clone(SKY(q)); s.weather.fog.banks = { far: 16, near: 16 }; q.skies['sky.fog'] = s;
    field(q).ground.smoke = range(4).map(i => [100 * i, 440, 'fire']);
    field(q).ground.sway = [];
    field(q).moving.push({ shapes: range(18).map(glowAt) });
  };
  const p = edited(heavy), b0 = weatherOf(p, 'scene.field').blits + load(p).world.scenes['scene.field'].frame.glows;
  const need = 256 - b0;
  assert.ok(need > 8 && need <= 4 + 150, 'the sway can make up the rest: ' + need);
  // four boxes, each ceil(h / 4) + 1 blits
  const rows = range(4).map(i => 4 * (Math.floor((need - 4) / 4) + (i < (need - 4) % 4 ? 1 : 0)));
  const sway = extra => q => { heavy(q); field(q).ground.sway = rows.map((h, i) => [100 * i, 0, 60, h + (i === 0 ? extra : 0)]); };
  assert.ok(rows.reduce((a, b) => a + b, 0) + 1 <= 600);
  assert.equal(accepted(sway(0)).world.scenes['scene.field'].frame.blits, 256);
  rejected(sway(1), 'counts', FP + ': draws 257 blits in one frame, more than 256');
});

test('a repaint of 4 000 000 pixel visits is accepted, and one past it refused', () => {
  // a lamp at its widest reach, and a second whose reach is found to the thousandth so that the
  // visits come to the limit
  const lit = r => q => { field(q).light.lights.push([600, 450, 'lamp', 1000], [700, 450, 'lamp', r / 1000]); };
  const visits = r => weatherOf(edited(lit(r)), 'scene.field').visits;
  let lo = 40000, hi = 1000000;
  while (lo < hi) { const m = (lo + hi + 1) >> 1; if (visits(m) <= 4000000) lo = m; else hi = m - 1; }
  const at = visits(lo), past = visits(lo + 1);
  assert.ok(at <= 4000000 && past > 4000000 && at > 3999990, at + ' ' + past);
  assert.equal(accepted(lit(lo)).world.scenes['scene.field'].frame.visits, at);
  rejected(lit(lo + 1), 'counts', FP + ': visits ' + past + ' pixels to repaint its still layers, more than 4000000');
});
