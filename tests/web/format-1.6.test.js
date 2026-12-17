// Tests for format 1.6 in the pack library, web/js/pack.js: a scene's decor places under the anchor
// rule, a decoration's four rules (its box's own space, an even width, every pixel in the box, the
// moving part last), a user's set refused in a decoration, a preset's keep, the room each decor place
// keeps in its scene's counts, a decoration compiled into its still and moving parts, and drawing
// them (docs/packs.md, Decorations). Run with: node --test tests/web/format-1.6.test.js
// The pack is the 1.5 fixture, fixtures/world-1.5.json, made a pack of format 1.6 here: two
// decorations of its own, a lantern whose flame bobs and goes out and whose glass warms, and a still
// shield; decor places in its field and its cellar; and a keep in its preset that hangs the lantern
// in the field and stands the shield in the cellar. Every refusal test changes one thing in a copy of
// it and reads it back.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const PK = require('../../web/js/pack.js');

const FIXTURE = fs.readFileSync(path.join(__dirname, 'fixtures/world-1.5.json'), 'utf8');
const clone = v => JSON.parse(JSON.stringify(v));
const range = n => Array.from({ length: n }, (_, i) => i);
const plain = v => JSON.parse(JSON.stringify(v));
const load = pack => PK.read(JSON.stringify({ kwpack: 1, pack }), { allowUnsigned: true });

// ---- The pack ----------------------------------------------------------------------------------------

const LAMP = { glass: '#806020', flame: '#ffc040', soot: '#302820' };
const lantern = () => ({
  name: 'Test lantern', fits: ['hang', 'surface'], box: [20, 32],
  groups: { flame: { pivot: [0, 20] } },
  shapes: [
    { k: 'rect', p: [-1, 0], w: 2, h: 4, fill: '@base.k' },
    { k: 'rrect', p: [-8, 4], w: 16, h: 26, r: 3, fill: '@base.n2' },
    { k: 'rect', p: [-6, 8], w: 12, h: 18, fill: '@lantern.glass' },
    { k: 'ell', p: [0, 20], rx: 2, ry: 4, fill: '@lantern.flame', g: 'flame' }],
  anim: { period: 2, loop: true, tracks: [
    { g: 'flame', ch: 'dy', ease: 'linear', keys: [[0, 0], [0.5, -1], [1, 0]] },
    { g: 'flame', ch: 'show', keys: [[0, 1], [0.9, 0]] },
    { pal: 'lantern.glass', ease: 'linear', keys: [[0, '#806020'], [1, '#c09040']] }] }
});
const shield = () => ({
  name: 'Test shield', fits: ['hang', 'floor'], box: [16, 20],
  shapes: [{ k: 'rrect', p: [-8, 0], w: 16, h: 20, r: 4, fill: '@base.s2' }, { k: 'ell', p: [0, 10], rx: 3, ry: 3, fill: '@base.g1' }]
});
function WORLD() {
  const p = JSON.parse(FIXTURE).pack;
  p.format = [1, 6];
  p.provides = ['palettes', 'decorations', 'scenes', 'worlds', 'skies'];
  p.palettes = { lantern: Object.assign({}, LAMP) };
  p.decorations = { lantern: lantern(), shield: shield() };
  p.scenes['scene.field'].decor = { decor1: { kind: 'hang', x: 480, y: 100, w: 40, h: 60 }, decor2: { kind: 'surface', x: 300, y: 400, w: 40, h: 60 } };
  p.scenes['scene.cellar'].decor = { decor1: { kind: 'floor', x: 200, y: 530, w: 32, h: 40 } };
  p.worlds['world.test'].keep = { free: ['lantern', 'shield'], layout: { 'scene.field': { decor1: 'lantern' }, 'scene.cellar': { decor1: 'shield' } } };
  return p;
}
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
// The same pack as format 1.5: no keep, and what 1.6 adds read and left alone.
function at15(edit) {
  const p = WORLD();
  p.format = [1, 5];
  delete p.worlds['world.test'].keep;
  if (edit) edit(p);
  return p;
}

// ---- Shorthands into the pack ------------------------------------------------------------------------

const L = p => p.decorations.lantern, field = p => p.scenes['scene.field'], keep = p => p.worlds['world.test'].keep;
const DP = 'pack.decorations.lantern', FP = 'pack.scenes["scene.field"]', KP = 'pack.worlds["world.test"].keep';

// ---- The pack read -----------------------------------------------------------------------------------

test('the 1.6 pack reads clean, at the format step and every step after it', () => {
  const r = load(WORLD());
  assert.equal(r.ok, true, r.reason);
  assert.deepEqual([r.id, plain(r.format)], ['test.sky', [1, 6]]);
  assert.deepEqual(PK.FORMAT, [1, 10]);
  assert.deepEqual(plain(load(Object.assign(WORLD(), { format: [1, 11] }))), { ok: false, step: 'format', reason: 'pack.format: is 1.11, newer than this engine\'s 1.10', id: 'test.sky' });
  assert.deepEqual(plain(r.data.worlds['world.test'].keep), plain(keep(WORLD())));
});

test('the limits of 1.6 are stated and frozen: the moving part, the places, the keep and the reserve', () => {
  // with format 1.10's lent places, at most 4 of a scene's 16
  assert.deepEqual(plain(PK.DECOR_LIMITS), { movingShapes: 16, movingCost: 400, places: 16, keepScenes: 32, lent: 4 });
  assert.deepEqual(plain(PK.DECOR_RESERVE), { still: { n: 64, cost: 8000 }, frame: { n: 16, cost: 400 } });
  assert.ok(Object.isFrozen(PK.DECOR_LIMITS) && Object.isFrozen(PK.DECOR_RESERVE) && Object.isFrozen(PK.DECOR_RESERVE.frame));
});

// ---- Decor places ------------------------------------------------------------------------------------

test('a decor place: a hang place hangs from its nail and any other stands on its foot, and each lies on the grid', () => {
  // a hang place's box runs down from y: one 60 high at y 0 is on the grid, and at y 541 runs past its foot
  accepted(p => { field(p).decor.decor1.y = 0; });
  rejected(p => { field(p).decor.decor1.y = 541; }, 'rules', FP + '.decor.decor1: lies outside the grid');
  accepted(p => { field(p).decor.decor1.y = 540; });
  // a surface or floor place's box runs up from y: one 60 high at y 600 is on the grid, and at y 59 runs past its top
  accepted(p => { field(p).decor.decor2.y = 600; });
  rejected(p => { field(p).decor.decor2.y = 59; }, 'rules', FP + '.decor.decor2: lies outside the grid');
  accepted(p => { field(p).decor.decor2.y = 60; });
  // across, the box runs w / 2 either side of x
  rejected(p => { field(p).decor.decor2.x = 19; }, 'rules', FP + '.decor.decor2: lies outside the grid');
  accepted(p => { field(p).decor.decor2.x = 20; });
  accepted(p => { field(p).decor.decor2.x = 940; });
  rejected(p => { field(p).decor.decor2.x = 941; }, 'rules', FP + '.decor.decor2: lies outside the grid');
});

test('a decor place has an even width', () => {
  rejected(p => { field(p).decor.decor1.w = 41; }, 'rules', FP + '.decor.decor1.w: must be even');
  rejected(p => { p.scenes['scene.cellar'].decor.decor1.w = 1; }, 'rules', 'pack.scenes["scene.cellar"].decor.decor1.w: must be even');
});

test('no two decor places of a scene overlap, and two that touch are kept', () => {
  // decor1 is [460, 100) to [500, 160); a hang place just right of it touches it
  accepted(p => { field(p).decor.decor3 = { kind: 'hang', x: 520, y: 100, w: 40, h: 60 }; });
  rejected(p => { field(p).decor.decor3 = { kind: 'hang', x: 519, y: 100, w: 40, h: 60 }; }, 'rules', FP + '.decor.decor3: overlaps decor1');
  // a floor place whose foot is at the hang place's top edge touches it, one a pixel lower overlaps it
  accepted(p => { field(p).decor.decor3 = { kind: 'floor', x: 480, y: 100, w: 40, h: 60 }; });
  rejected(p => { field(p).decor.decor3 = { kind: 'floor', x: 480, y: 101, w: 40, h: 60 }; }, 'rules', FP + '.decor.decor3: overlaps decor1');
  // places of different scenes may share their boxes
  accepted(p => { p.scenes['scene.tower'].decor = clone(field(p).decor); });
});

test('a scene of 1.5 has its decor read as before: an odd width, a place off the grid and two that overlap all pass', () => {
  const r = load(at15(p => {
    field(p).decor = { decor1: { kind: 'hang', x: 480, y: 590, w: 41, h: 60 }, decor2: { kind: 'surface', x: 480, y: 10, w: 40, h: 60 }, decor3: { kind: 'hang', x: 480, y: 590, w: 40, h: 60 } };
  }));
  assert.equal(r.ok, true, r.reason);
});

// ---- A decoration's four rules -------------------------------------------------------------------------

test('rule 2: a decoration of 1.6 has an even width', () => {
  rejected(p => { L(p).box = [21, 32]; }, 'rules', DP + '.box[0]: must be even');
  // the box's limit is checked first, as before
  rejected(p => { L(p).box = [241, 32]; }, 'rules', DP + '.box: must be at most 240 by 240');
});

test('rules 1 and 3: every pixel stays in the box, its top middle at the origin', () => {
  // the frame's rrect reaches x from -10 to 10, the box's edges; one more is outside
  accepted(p => { L(p).shapes[1].p = [-10, 4]; L(p).shapes[1].w = 20; });
  rejected(p => { L(p).shapes[1].p = [-10, 4]; L(p).shapes[1].w = 21; }, 'rules', DP + '.shapes[1]: reaches outside the box (x 11 of 10)');
  rejected(p => { L(p).shapes[1].p = [-11, 4]; }, 'rules', DP + '.shapes[1]: reaches outside the box (x -11 of -10)');
  // down from the top: y runs from 0 to the box's height
  rejected(p => { L(p).shapes[0].p = [-1, -1]; }, 'rules', DP + '.shapes[0]: reaches outside the box (y -1 of 0)');
  accepted(p => { L(p).shapes[1].h = 28; });
  rejected(p => { L(p).shapes[1].h = 29; }, 'rules', DP + '.shapes[1]: reaches outside the box (y 33 of 32)');
  // a rect off the whole pixel may round a pixel past its lines
  rejected(p => { L(p).shapes[1].h = 27.5; }, 'rules', DP + '.shapes[1]: reaches outside the box (y 33 of 32)');
});

test('rule 3: an ell, a poly and a strip paint their last row and column, so their box is one wider and taller', () => {
  const at = (s, edit) => p => { L(p).shapes.splice(2, 0, s); if (edit) edit(p); };
  // an ell of radius 4 about x 5 reaches x 9, and paints the column at 9: it fits a box to 10 and no less
  accepted(at({ k: 'ell', p: [5, 10], rx: 4, ry: 4, fill: '@base.k' }));
  rejected(at({ k: 'ell', p: [6, 10], rx: 4, ry: 4, fill: '@base.k' }), 'rules', DP + '.shapes[2]: reaches outside the box (x 11 of 10)');
  accepted(at({ k: 'poly', dir: 'rows', pts: [[0, 2], [9, 2], [9, 31], [0, 31]], fill: '@base.k' }));
  rejected(at({ k: 'poly', dir: 'rows', pts: [[0, 2], [10, 2], [10, 31], [0, 31]], fill: '@base.k' }), 'rules', DP + '.shapes[2]: reaches outside the box (x 11 of 10)');
  rejected(at({ k: 'poly', dir: 'rows', pts: [[0, 2], [9, 2], [9, 32], [0, 32]], fill: '@base.k' }), 'rules', DP + '.shapes[2]: reaches outside the box (y 33 of 32)');
  accepted(at({ k: 'strip', p0: [0, 4], p1: [0, 28], hw0: 9, hw1: 9, fill: '@base.k' }));
  rejected(at({ k: 'strip', p0: [0, 4], p1: [0, 28], hw0: 10, hw1: 9, fill: '@base.k' }), 'rules', DP + '.shapes[2]: reaches outside the box (x 11 of 10)');
  // a pix shape paints exactly its rows and columns
  accepted(at({ k: 'pix', p: [-10, 28], rows: ['aaaaaaaaaaaaaaaaaaaa', 'aaaaaaaaaaaaaaaaaaaa', 'aaaaaaaaaaaaaaaaaaaa', 'aaaaaaaaaaaaaaaaaaaa'], key: { a: '@base.k' } }));
  rejected(at({ k: 'pix', p: [-10, 29], rows: ['aaaaaaaaaaaaaaaaaaaa', 'aaaaaaaaaaaaaaaaaaaa', 'aaaaaaaaaaaaaaaaaaaa', 'aaaaaaaaaaaaaaaaaaaa'], key: { a: '@base.k' } }), 'rules', DP + '.shapes[2]: reaches outside the box (y 33 of 32)');
});

test('rule 3: a shape is held in the box at its group\'s furthest move and greatest scale over the keyframes', () => {
  // the flame, an ell of radius 2 about x 0, reaches x 3 painted; moved 7 right it fits, 8 it does not
  const dx = d => p => { L(p).anim.tracks.push({ g: 'flame', ch: 'dx', ease: 'linear', keys: [[0, 0], [0.5, d], [1, 0]] }); };
  accepted(dx(7));
  rejected(dx(8), 'rules', DP + '.shapes[3]: reaches outside the box (x 11 of 10)');
  // dx is drawn rounded, so 7.375 is drawn at 7 and 7.5 at 8
  accepted(dx(7.375));
  rejected(dx(7.5), 'rules', DP + '.shapes[3]: reaches outside the box (x 11 of 10)');
  // the bob up by 1 is counted: the flame, of radius 4, fits with its middle 5 down from the top and
  // not 4
  rejected(p => { L(p).shapes[3].p = [0, 4]; L(p).groups.flame.pivot = [0, 4]; }, 'rules', DP + '.shapes[3]: reaches outside the box (y -1 of 0)');
  accepted(p => { L(p).shapes[3].p = [0, 5]; L(p).groups.flame.pivot = [0, 5]; });
  // scaled about its pivot, its own middle, by 2 the flame reaches 8 down to y 28 and paints 29; by 3
  // it reaches 32 and paints 33, past the box
  const scale = k => p => { L(p).anim.tracks.push({ g: 'flame', ch: 'scale', ease: 'smooth', keys: [[0, 1], [0.5, k], [1, 1]] }); };
  accepted(scale(2));
  rejected(scale(3), 'rules', DP + '.shapes[3]: reaches outside the box (y 33 of 32)');
  // the least scale counts too, about a pivot away from the shape: a quarter of the way from y 60 to
  // the flame's middle at 20 is 50, and its radius of 1 there reaches 51
  accepted(p => { L(p).groups.flame.pivot = [0, 30]; scale(0.5)(p); });
  rejected(p => { L(p).groups.flame.pivot = [0, 60]; scale(0.25)(p); }, 'rules', DP + '.shapes[3]: reaches outside the box (y 52 of 32)');
});

test('rule 4: the moving part comes last, at most 16 shapes and 400 fills', () => {
  // the ring moved to the end is a still shape after the moving glass and flame
  rejected(p => { L(p).shapes.push(L(p).shapes.shift()); }, 'rules', DP + '.shapes[3]: a still shape after a moving one');
  // a shape is moving by its group or by a palette entry a track drives, in a band list or a pix key too
  rejected(p => { L(p).shapes.push({ k: 'rect', p: [-1, 28], w: 2, h: 2, fill: '@lantern.soot' }); }, 'rules', DP + '.shapes[4]: a still shape after a moving one');
  accepted(p => { L(p).shapes.push({ k: 'rect', p: [-1, 28], w: 2, h: 2, fill: [[0.5, '@base.k'], [1, '@lantern.glass']] }); });
  accepted(p => { L(p).shapes.push({ k: 'pix', p: [-1, 28], rows: ['ab'], key: { a: '@base.k', b: '@lantern.glass' } }); });
  rejected(p => { L(p).shapes.splice(1, 0, { k: 'pix', p: [-1, 28], rows: ['ab'], key: { a: '@base.k', b: '@lantern.glass' } }); }, 'rules', DP + '.shapes[2]: a still shape after a moving one');
  // a group with only a show track is moving
  accepted(p => { L(p).anim.tracks.splice(0, 1); });
  // 16 moving shapes are kept, 17 refused
  const many = n => p => { L(p).shapes.splice(2, 2); for (const i of range(n)) L(p).shapes.push({ k: 'rect', p: [-1, 10 + i], w: 2, h: 1, fill: '@base.k', g: 'flame' }); };
  accepted(many(16));
  rejected(many(17), 'rules', DP + ': its moving part holds 17 shapes, more than 16');
  // two ells of 201 and 199 rows cost 400 fills; a rect more is 401
  const big = more => p => {
    p.decorations.big = { name: 'Big', fits: ['floor'], box: [40, 240], groups: { g: { pivot: [0, 0] } },
      shapes: [{ k: 'ell', p: [0, 110], rx: 10, ry: 100, fill: '@base.k', g: 'g' }, { k: 'ell', p: [0, 110], rx: 9, ry: 99, fill: '@base.k', g: 'g' }].concat(more ? [{ k: 'rect', p: [-1, 0], w: 2, h: 2, fill: '@base.k', g: 'g' }] : []),
      anim: { period: 1, loop: true, tracks: [{ g: 'g', ch: 'dy', ease: 'linear', keys: [[0, 0], [1, 1]] }] } };
  };
  assert.equal(accepted(big(false)).decorations.big.movingCost, 400);
  rejected(big(true), 'rules', 'pack.decorations.big: its moving part costs up to 401 fills, more than 400');
});

test('a decoration of 1.6 takes its colours from @base and the pack\'s own palettes, not from a set the user picks', () => {
  for (const set of ['skin.cheek', 'hair.brow', 'tabard.0', 'plume.3']) {
    const why = 'names the user\'s set "' + set.split('.')[0] + '", and a decoration of format 1.6 takes its colours from @base and the pack\'s own palettes';
    rejected(p => { L(p).shapes[0].fill = '@' + set; }, 'references', DP + '.shapes[0].fill: ' + why);
    rejected(p => { L(p).shapes[0].fill = [[0.5, '@base.k'], [1, '@' + set]]; }, 'references', DP + '.shapes[0].fill[1][1]: ' + why);
    rejected(p => { L(p).shapes[0] = { k: 'pix', p: [-1, 0], rows: ['ab'], key: { a: '@base.k', b: '@' + set } }; }, 'references', DP + '.shapes[0].key.b: ' + why);
  }
  // a pack of 1.5 may still name them, as before
  assert.equal(load(at15(p => { L(p).shapes[0].fill = '@tabard.0'; })).ok, true);
});

test('a decoration of 1.5 is read and checked as before, and compiles with no parts to draw', () => {
  // its width odd, a shape outside its box and a still shape after a moving one: all read
  const r = load(at15(p => { L(p).box = [21, 32]; L(p).shapes[0].p = [-30, -5]; L(p).shapes.push(L(p).shapes.shift()); }));
  assert.equal(r.ok, true, r.reason);
  const d = r.decorations.lantern;
  assert.deepEqual(Object.keys(d), ['name', 'fits', 'box', 'cost', 'groups', 'anim']);
  const calls = [];
  PK.drawDecoration(d, 'still', 100, 50, 0, recorder(calls));
  PK.drawDecoration(d, 'moving', 100, 50, 0, recorder(calls));
  assert.deepEqual(calls, []);
});

// ---- The keep ------------------------------------------------------------------------------------------

test('the keep, at fields: its shape, its ids and its counts', () => {
  const S = 'fields';
  rejected(p => { keep(p).owned = []; }, S, KP + '.owned: is not a field here');
  rejected(p => { delete keep(p).free; }, S, KP + '.free: is missing');
  rejected(p => { keep(p).free = 'lantern'; }, S, KP + '.free: must be an array');
  rejected(p => { keep(p).free = range(65).map(i => 'd' + i); }, S, KP + '.free: must hold 0 to 64 entries, not 65');
  rejected(p => { keep(p).free = ['lantern', 'Shield']; }, S, KP + '.free[1]: must be an id matching ^[a-z][a-z0-9.-]{0,47}$');
  rejected(p => { keep(p).free = ['lantern', 'shield', 'lantern']; }, S, KP + '.free[2]: appears twice');
  rejected(p => { keep(p).layout = []; }, S, KP + '.layout: must be an object');
  rejected(p => { keep(p).layout = Object.fromEntries(range(33).map(i => ['s' + i, {}])); }, S, KP + '.layout: must hold 0 to 32 scenes, not 33');
  rejected(p => { keep(p).layout['scene.field'] = Object.fromEntries(range(17).map(i => ['p' + i, 'lantern'])); }, S, KP + '.layout["scene.field"]: must hold 0 to 16 places, not 17');
  rejected(p => { keep(p).layout['scene.field'].decor1 = 7; }, S, KP + '.layout["scene.field"].decor1: must be an id matching ^[a-z][a-z0-9.-]{0,47}$');
  // a keep with nothing in it, and one with no layout, are kept
  accepted(p => { p.worlds['world.test'].keep = { free: [] }; });
  accepted(p => { delete keep(p).layout; });
  // a preset of 1.5 has no keep
  rejected(p => { p.format = [1, 5]; }, S, KP + ': is not a field here');
});

test('the keep, at references: the pack\'s own decorations, scenes and places', () => {
  const S = 'references';
  rejected(p => { keep(p).free.push('candle'); }, S, KP + '.free[2]: names a decoration, "candle", that the pack does not have');
  rejected(p => { keep(p).layout['scene.yard'] = {}; }, S, KP + '.layout["scene.yard"]: names a scene, "scene.yard", that the pack does not have');
  rejected(p => { keep(p).layout['scene.field'].decor9 = 'shield'; }, S, KP + '.layout["scene.field"].decor9: names a decor place, "decor9", that the scene does not have');
  rejected(p => { keep(p).layout['scene.tower'] = { decor1: 'shield' }; }, S, KP + '.layout["scene.tower"].decor1: names a decor place, "decor1", that the scene does not have');
  rejected(p => { keep(p).free = ['lantern']; }, S, KP + '.layout["scene.cellar"].decor1: names "shield", which keep.free does not list');
});

test('the keep, at rules: each decoration fits its place and is placed once', () => {
  const S = 'rules';
  // the lantern fits a hang or surface place, not the cellar's floor place
  rejected(p => { keep(p).layout['scene.cellar'].decor1 = 'lantern'; delete keep(p).layout['scene.field']; }, S, KP + '.layout["scene.cellar"].decor1: names "lantern", which does not fit this floor place of 32 by 40');
  // nor a place narrower or lower than its box
  rejected(p => { field(p).decor.decor1.w = 18; }, S, KP + '.layout["scene.field"].decor1: names "lantern", which does not fit this hang place of 18 by 60');
  rejected(p => { field(p).decor.decor1.h = 31; }, S, KP + '.layout["scene.field"].decor1: names "lantern", which does not fit this hang place of 40 by 31');
  accepted(p => { field(p).decor.decor1.w = 20; field(p).decor.decor1.h = 32; });
  rejected(p => { keep(p).layout['scene.field'].decor2 = 'lantern'; }, S, KP + '.layout["scene.field"].decor2: names "lantern", which the layout already places at scene.field.decor1');
});

// ---- The counts' reserve -------------------------------------------------------------------------------

test('each decor place keeps room in its scene for the largest decoration, still and in every frame', () => {
  const r = load(WORLD()), was = load(at15()).world.scenes;
  assert.equal(r.ok, true, r.reason);
  const s = r.world.scenes;
  assert.deepEqual(plain(s['scene.field'].decor), { places: 2, still: { n: 128, cost: 16000 }, frame: { n: 32, cost: 800 } });
  assert.deepEqual(plain(s['scene.cellar'].decor), { places: 1, still: { n: 64, cost: 8000 }, frame: { n: 16, cost: 400 } });
  assert.deepEqual(plain(s['scene.tower'].decor), { places: 0, still: { n: 0, cost: 0 }, frame: { n: 0, cost: 0 } });
  // the scene's own counts are as 1.5 counts them, the reserve beside them; a 1.5 scene has no reserve
  for (const n of Object.keys(s)) {
    assert.deepEqual(plain(s[n].still), plain(was[n].still), n);
    assert.deepEqual(plain(s[n].frame), plain(was[n].frame), n);
    assert.equal('decor' in was[n], false, n);
  }
});

test('a frame of 16 000 fills, the scene\'s own, the weather\'s and its places\' reserve, is accepted, and past it refused', () => {
  // the field's weather leaves room for a few places: as many as fit are kept, one more is refused
  const f = load(WORLD()).world.scenes['scene.field'].frame, room = 16000 - f.cost - f.weather.cost, k = Math.floor(room / 400);
  assert.ok(k >= 2 && k < 16, 'the field leaves room for ' + k + ' places');
  const places = n => p => { field(p).decor = Object.fromEntries(range(n).map(i => ['decor' + (i + 1), { kind: 'hang', x: 30 + 60 * i, y: 10, w: 40, h: 40 }])); delete keep(p).layout['scene.field']; };
  assert.equal(accepted(places(k)).world.scenes['scene.field'].decor.frame.cost, 400 * k);
  rejected(places(k + 1), 'counts', FP + ': costs up to ' + (f.cost + f.weather.cost + 400 * (k + 1)) + ' fills in one frame of its moving and over layers, the weather and its decor places\' reserve, more than 16000');
  // a scene with no weather, the cellar without its light, says so in its reason: its moving layers
  // are given 48 ells of 201 rows first, so that 15 places fit and 16 do not
  const heavy = q => {
    const c = q.scenes['scene.cellar'];
    delete c.light;
    c.moving.push({ shapes: range(48).map(i => ({ k: 'ell', p: [10 + 19 * i, 300], rx: 8, ry: 100, fill: '#404040' })) });
  };
  const h = load(edited(heavy)).world.scenes['scene.cellar'].frame;
  assert.equal(h.weather, undefined);
  const n = Math.floor((16000 - h.cost) / 400);
  assert.equal(n, 15);
  const fill = m => q => { heavy(q); q.scenes['scene.cellar'].decor = Object.fromEntries(range(m).map(i => ['decor' + (i + 1), { kind: 'hang', x: 30 + 60 * i, y: 10, w: 40, h: 40 }])); delete keep(q).layout['scene.cellar']; };
  assert.equal(accepted(fill(n)).world.scenes['scene.cellar'].decor.frame.cost, 400 * n);
  rejected(fill(n + 1), 'counts', 'pack.scenes["scene.cellar"]: costs up to ' + (h.cost + 400 * (n + 1)) + ' fills in one frame of its moving and over layers and its decor places\' reserve, more than 16000');
});

test('the reserve counts shapes too: 64 in the still part and 16 in the frame for each place', () => {
  // the tower's layers filled up to the cap less the reserve of one place are kept, and one shape more
  // is not; with no place, the same scene is kept
  const tower = q => q.scenes['scene.tower'], was = load(WORLD()).world.scenes['scene.tower'];
  const shapes = (k, n, places) => q => {
    tower(q)[k].push(...range(Math.ceil(n / 100)).map(j => ({ shapes: range(Math.min(100, n - 100 * j)).map(i => ({ k: 'rect', p: [i, j], w: 1, h: 1, fill: '#202020' })) })));
    if (places) tower(q).decor = { decor1: { kind: 'hang', x: 480, y: 10, w: 40, h: 40 } };
  };
  const n = 400 - 16 - was.frame.n;
  assert.equal(accepted(shapes('moving', n, true)).world.scenes['scene.tower'].frame.n, 400 - 16);
  rejected(shapes('moving', n + 1, true), 'counts', 'pack.scenes["scene.tower"]: draws 401 shapes in one frame of its moving and over layers and its decor places\' reserve, tiles and stamps counted out, more than 400');
  accepted(shapes('moving', n + 1, false));
  const m = 2000 - 64 - was.still.n;
  assert.equal(accepted(shapes('still', m, true)).world.scenes['scene.tower'].still.n, 2000 - 64);
  rejected(shapes('still', m + 1, true), 'counts', 'pack.scenes["scene.tower"].still: draws 2001 shapes with its decor places\' reserve, tiles and stamps counted out, more than 2000');
  accepted(shapes('still', m + 1, false));
});

// ---- Compiling and drawing -----------------------------------------------------------------------------

// A primitives object that records each call, as the canvas would be drawn: the colour as given, a
// band list as its colours, a pix shape as its pixels; and the point buffer of each poly, in bufs.
function recorder(calls, bufs) {
  const fill = f => (Array.isArray(f) ? f.map(b => b[0] + ':' + b[1]).join(' ') : f);
  return {
    Rh: (x, y, w, h, f) => calls.push(['Rh', x, y, w, h, fill(f)]),
    Rv: (x, y, w, h, f) => calls.push(['Rv', x, y, w, h, fill(f)]),
    ell: (x, y, rx, ry, f, c0, c1) => calls.push(['ell', x, y, rx, ry, fill(f), c0, c1]),
    rrect: (x, y, w, h, r, f, c0, c1) => calls.push(['rrect', x, y, w, h, r, fill(f), c0, c1]),
    poly: (pts, f, cols) => { if (bufs) bufs.push(pts); calls.push(['poly', pts.map(q => q.join(',')).join(' '), fill(f), cols]); },
    strip: (x0, y0, x1, y1, hw0, hw1, f) => calls.push(['strip', x0, y0, x1, y1, hw0, hw1, fill(f)]),
    pix: (x, y, w, h, pf) => { const px = []; for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) px.push(pf(i, j)); calls.push(['pix', x, y, w, h, px.join(' ')]); },
    alpha: a => calls.push(['alpha', a])
  };
}
const drawn = (dec, part, ox, oy, t) => { const calls = []; PK.drawDecoration(dec, part, ox, oy, t, recorder(calls)); return calls; };
const B = PK.BASE;

test('a decoration of 1.6 compiles into its still part and its moving part, with the moving part\'s cost', () => {
  const r = load(WORLD()), d = r.decorations.lantern, s = r.decorations.shield;
  assert.deepEqual([d.still.length, d.moving.length], [2, 2]);
  assert.deepEqual([d.still.map(x => x.g), d.moving.map(x => x.g)], [[-1, -1], [-1, 0]]);
  // the glass, a rect, costs 1 fill; the flame, an ell of radius 4, 9 rows
  assert.equal(d.movingCost, 10);
  assert.equal(d.cost, 1 + 26 + 1 + 9);
  assert.deepEqual([s.still.length, s.moving.length, s.movingCost], [2, 0, 0]);
  assert.ok(Object.isFrozen(d.still) && Object.isFrozen(d.moving[0]));
});

test('drawDecoration: the still part where the box\'s top middle is put, the moving part at its time', () => {
  const d = load(WORLD()).decorations.lantern;
  assert.deepEqual(drawn(d, 'still', 100, 50, 0), [['Rh', 99, 50, 2, 4, B.k], ['rrect', 92, 54, 16, 26, 3, B.n2, undefined, undefined]]);
  // the still part is the same at any time
  assert.deepEqual(drawn(d, 'still', 100, 50, 1.3), drawn(d, 'still', 100, 50, 0));
  // at 0 the glass is its first colour and the flame where it is written
  assert.deepEqual(drawn(d, 'moving', 100, 50, 0), [['Rh', 94, 58, 12, 18, '#806020'], ['ell', 100, 70, 2, 4, LAMP.flame, undefined, undefined]]);
  // at 1 s, halfway through its period of 2, the flame is up 1 and the glass halfway to its warm colour
  assert.deepEqual(drawn(d, 'moving', 100, 50, 1), [['Rh', 94, 58, 12, 18, '#a07830'], ['ell', 100, 69, 2, 4, LAMP.flame, undefined, undefined]]);
  // past 0.9 of the period the flame is out, and the glass still drawn
  assert.deepEqual(drawn(d, 'moving', 100, 50, 1.85).map(c => c[0]), ['Rh']);
  // and on the next loop it is back
  assert.deepEqual(drawn(d, 'moving', 100, 50, 2), drawn(d, 'moving', 100, 50, 0));
  // anything but 'still' or 'moving', and no decoration, draw nothing
  assert.deepEqual([drawn(d, 'both', 100, 50, 0), drawn(null, 'still', 100, 50, 0)], [[], []]);
});

test('drawDecoration: a group scales about its pivot, its lengths with it, and a pix shape\'s size does not', () => {
  const r = accepted(p => {
    p.decorations.beacon = { name: 'Beacon', fits: ['floor'], box: [40, 48], groups: { g: { pivot: [0, 20] } },
      shapes: [{ k: 'ell', p: [0, 20], rx: 4, ry: 4, fill: '@base.k', g: 'g' }, { k: 'pix', p: [-2, 18], rows: ['ab', 'b.'], key: { a: '@base.k', b: '@lantern.flame' }, g: 'g' },
        { k: 'strip', p0: [-2, 16], p1: [2, 24], hw0: 1, hw1: 2, fill: '@base.k', g: 'g' }, { k: 'poly', dir: 'cols', pts: [[-2, 22], [2, 22], [0, 26]], fill: '@base.k', g: 'g' },
        { k: 'rect', p: [-4, 12], w: 8, h: 2, fill: '@base.k', g: 'g' }, { k: 'rrect', p: [-4, 26], w: 8, h: 4, r: 2, fill: '@base.k', g: 'g', clip: [27, null] }],
      anim: { period: 2, loop: false, tracks: [{ g: 'g', ch: 'scale', ease: 'linear', keys: [[0, 1], [1, 2]] }] } };
  });
  const d = r.decorations.beacon;
  // at 1 s of 2 the scale is 1.5: about the pivot (0, 20), at (200, 100) on the grid
  assert.deepEqual(drawn(d, 'moving', 200, 100, 1), [
    ['ell', 200, 120, 6, 6, B.k, undefined, undefined],
    ['pix', 197, 117, 2, 2, B.k + ' ' + LAMP.flame + ' ' + LAMP.flame + ' '],
    ['strip', 197, 114, 203, 126, 1.5, 3, B.k],
    ['poly', '197,123 203,123 200,129', B.k, true],
    ['Rh', 194, 108, 12, 3, B.k],
    ['rrect', 194, 129, 12, 6, 3, B.k, 130.5, undefined]]);
  // it plays once, and holds its end
  assert.deepEqual(drawn(d, 'moving', 200, 100, 9)[0], ['ell', 200, 120, 8, 8, B.k, undefined, undefined]);
});

test('drawDecoration: a group at alpha under 1 draws through alpha and puts it back; at show 0 or alpha 0 it draws nothing', () => {
  const alpha = keys => p => { L(p).anim.tracks = [{ g: 'flame', ch: 'alpha', ease: 'linear', keys }]; };
  const d = accepted(alpha([[0, 0.5], [1, 0]])).decorations.lantern;
  // the glass, its palette no longer driven, is in the still part
  assert.deepEqual(drawn(d, 'moving', 100, 50, 0).map(c => c[0] === 'alpha' ? 'alpha ' + c[1] : c[0]), ['alpha 0.5', 'ell', 'alpha 1']);
  // a flame whose alpha is 0 draws nothing
  const e = accepted(p => { alpha([[0, 0]])(p); }).decorations.lantern;
  assert.deepEqual([e.still.length, e.moving.length], [3, 1]);
  assert.deepEqual(drawn(e, 'moving', 100, 50, 0), []);
});

test('drawDecoration: a palette track colours every fill that names its entry, in a band list and a pix key too', () => {
  const d = accepted(p => {
    L(p).shapes.push({ k: 'rect', p: [-6, 26], w: 12, h: 2, fill: [[0.5, '@base.k'], [1, '@lantern.glass']] }, { k: 'pix', p: [-1, 28], rows: ['ab'], key: { a: '@base.k', b: '@lantern.glass' } });
  }).decorations.lantern;
  const at = t => drawn(d, 'moving', 0, 0, t);
  assert.deepEqual(at(0).slice(2), [['Rv', -6, 26, 12, 2, '0.5:' + B.k + ' 1:#806020'], ['pix', -1, 28, 2, 1, B.k + ' #806020']]);
  assert.deepEqual(at(1).slice(2), [['Rv', -6, 26, 12, 2, '0.5:' + B.k + ' 1:#a07830'], ['pix', -1, 28, 2, 1, B.k + ' #a07830']]);
  // and back at the start of the next loop
  assert.deepEqual(at(2).slice(2), [['Rv', -6, 26, 12, 2, '0.5:' + B.k + ' 1:#806020'], ['pix', -1, 28, 2, 1, B.k + ' #806020']]);
});

test('drawDecoration reuses its buffers from one frame to the next, and a decoration\'s pieces are its own', () => {
  const r = accepted(p => {
    L(p).shapes.push({ k: 'poly', dir: 'rows', pts: [[-2, 24], [2, 24], [0, 28]], fill: '@base.k', g: 'flame' });
    p.decorations.twin = clone(L(p));
  });
  const bufs = [], P = recorder([], bufs);
  PK.drawDecoration(r.decorations.lantern, 'moving', 100, 50, 0, P);
  PK.drawDecoration(r.decorations.lantern, 'moving', 100, 50, 1, P);
  PK.drawDecoration(r.decorations.twin, 'moving', 100, 50, 0, P);
  assert.equal(bufs.length, 3);
  assert.equal(bufs[0], bufs[1], 'one point buffer for the poly, used again');
  assert.equal(bufs[0][2], bufs[1][2], 'and its points');
  assert.notEqual(bufs[2], bufs[0], 'another decoration has its own');
  // the second frame's points, the flame up 1 at 1 s
  assert.deepEqual(plain(bufs[1]), [[98, 73], [102, 73], [100, 77]]);
});

test('rule 3 holds for what is drawn: random decorations the rules keep, painted at twelve moments, stay in their boxes', () => {
  // a small seeded generator: shapes of every kind at whole and eighth values, in groups that move
  // and scale, read; each one the rules keep is painted through draw.js, loaded with a stub window,
  // at twelve moments
  const sb = vm.createContext({ window: {} });
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../../web/js/draw.js'), 'utf8'), sb);
  const KD = sb.window.KW.draw;
  let seed = 11;
  const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
  const pick = a => a[Math.floor(rnd() * a.length)];
  const v8 = (lo, hi) => Math.round((lo + rnd() * (hi - lo)) * 8) / 8, vi = (lo, hi) => Math.round(lo + rnd() * (hi - lo));
  function shape() {
    const v = rnd() < 0.5 ? vi : v8, k = pick(['rect', 'ell', 'rrect', 'poly', 'strip', 'pix']), fill = pick(['@base.k', '@lantern.glass', [[0.5, '@base.g0'], [1, '@lantern.glass']]]);
    if (k === 'rect') return { k, p: [v(-20, 10), v(0, 30)], w: v(1, 16), h: v(1, 16), fill };
    if (k === 'ell') return { k, p: [v(-12, 12), v(8, 30)], rx: v(1, 9), ry: v(1, 9), fill };
    if (k === 'rrect') return { k, p: [v(-20, 10), v(0, 30)], w: v(2, 16), h: v(2, 16), r: v(0, 4), fill };
    if (k === 'poly') { const cx = v(-8, 8), cy = v(10, 28), r = v(1, 8); return { k, dir: pick(['rows', 'cols']), pts: [[cx - r, cy], [cx, cy - v(1, 8)], [cx + r, cy + v(0, 3)], [cx + v(-3, 3), cy + v(1, 8)]], fill }; }
    if (k === 'strip') return { k, p0: [v(-16, 16), v(4, 36)], p1: [v(-16, 16), v(4, 36)], hw0: v(0, 4), hw1: v(0, 4), fill };
    const w = vi(1, 6), h = vi(1, 6);
    return { k, p: [v(-16, 10), v(0, 30)], rows: range(h).map(() => range(w).map(() => pick(['a', 'b', '.'])).join('')), key: { a: '@lantern.glass', b: '@base.k' } };
  }
  let kept = 0, fills = 0;
  for (let n = 0; n < 400; n++) {
    const tracks = [{ g: 'a', ch: 'scale', ease: pick(['linear', 'smooth', 'step']), keys: [[0, Math.round((0.5 + rnd()) * 1000) / 1000], [0.5, Math.round((0.5 + rnd()) * 1000) / 1000], [1, 1]] },
      { g: 'a', ch: 'dx', ease: 'linear', keys: [[0, v8(-3, 3)], [1, v8(-3, 3)]] }, { g: 'b', ch: 'dy', ease: 'smooth', keys: [[0, v8(-3, 3)], [0.6, v8(-3, 3)]] },
      { pal: 'lantern.glass', ease: 'linear', keys: [[0, '#102030'], [1, '#a0b0c0']] }];
    const shapes = range(vi(1, 6)).map(() => { const s = shape(), g = pick([null, 'a', 'b']); if (g) s.g = g; return s; });
    if (shapes.some(s => s.k === 'poly' && new Set(s.pts.map(String)).size < s.pts.length)) continue;
    const moving = s => !!s.g || JSON.stringify(s.k === 'pix' ? s.key : s.fill).includes('@lantern.glass');
    const box = [2 * vi(10, 26), vi(30, 48)];
    const dec = { name: 'Random', fits: ['hang'], box, groups: { a: { pivot: [vi(-6, 6), vi(10, 30)] }, b: { pivot: [vi(-6, 6), vi(10, 30)] } },
      shapes: shapes.filter(s => !moving(s)).concat(shapes.filter(moving)), anim: { period: 2, loop: true, tracks } };
    const r = load({ id: 'test.random', name: 'Random', version: '1.0.0', format: [1, 6], licence: 'Invented for the tests.', provides: ['palettes', 'decorations'], palettes: { lantern: Object.assign({}, LAMP) }, decorations: { x: dec } });
    if (!r.ok) { assert.match(r.reason, /reaches outside the box|convex|moving part/, r.reason); continue; }
    kept++;
    const out = [], ctx = { fillStyle: '', globalAlpha: 1, fillRect(x, y, w, h) { if (w > 0 && h > 0) { fills++; if (x < 100 - box[0] / 2 || y < 50 || x + w > 100 + box[0] / 2 || y + h > 50 + box[1]) out.push([x - 100, y - 50, w, h]); } } };
    KD.setCtx(ctx);
    for (const t of [0, 0.1, 0.25, 0.33, 0.5, 0.61, 0.77, 0.9, 1, 1.13, 1.5, 1.9]) for (const part of ['still', 'moving']) PK.drawDecoration(r.decorations.x, part, 100, 50, t, KD);
    assert.deepEqual(out, [], JSON.stringify(dec));
  }
  assert.ok(kept > 100 && fills > 10000, kept + ' kept, ' + fills + ' fills');
});

test('decorOrigin: a box\'s top middle on a hang place\'s nail, its bottom middle on any other place\'s foot', () => {
  const d = load(WORLD()).decorations.lantern;
  assert.deepEqual(PK.decorOrigin(d, { kind: 'hang', x: 480, y: 100, w: 40, h: 60 }), [480, 100]);
  assert.deepEqual(PK.decorOrigin(d, { kind: 'surface', x: 300, y: 400, w: 40, h: 60 }), [300, 368]);
  assert.deepEqual(PK.decorOrigin(d, { kind: 'floor', x: 200, y: 530, w: 32, h: 40 }), [200, 498]);
  // fitsPlace is as before
  assert.equal(PK.fitsPlace(d, { kind: 'floor', w: 40, h: 60 }), false);
  assert.equal(PK.fitsPlace(d, { kind: 'surface', w: 20, h: 32 }), true);
});
