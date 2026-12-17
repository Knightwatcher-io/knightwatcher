// Tests for format 1.9, the bestiary's part of a pack: the cast role creature (docs/cast.md, The cast),
// a scene's stages (docs/scenes.md, Stages), a trophy and its place (docs/packs.md, Format 1.9) and the
// lectern beside the tally (docs/scenes.md, The lectern). Each is checked and refused at its step, and
// refused by name in a pack of 1.8; the counts keep room for them; and the milestones are the
// collector's. Last, what the shipped pack has of it. Run with: node --test tests/web/format-1.9.test.js
// The pack is the medieval world's without its own parts of 1.9 (fixtures/before-1.9.js), made a pack
// of 1.9 by additions invented here; every refusal test changes one thing in a copy of it and reads it back.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const PK = require('../../web/js/pack.js');
const SIGN = require('../../tools/sign-pack.js');
const { before19 } = require('./fixtures/before-1.9.js');

const ROOT = path.join(__dirname, '../..'), WEB = path.join(ROOT, 'web');
const SHIPPED = SIGN.withoutSig(fs.readFileSync(path.join(WEB, 'packs/medieval.pack.json'), 'utf8')), MEDIEVAL = before19(SHIPPED);
const plain = v => JSON.parse(JSON.stringify(v));
const rect = (x, y, w, h, fill) => ({ k: 'rect', p: [x, y], w, h, fill: fill || '@base.k' });

/* ---- The invented pack ------------------------------------------------------------------------- */

const creature = (name, poses) => ({ role: 'creature', name, sprite: { size: [60, 40], feet: [30, 38] }, poses: Object.fromEntries(poses.map((p, i) => [p, [rect(-10 - i, -18, 20, 14)]])) });
const run = ['run0', 'run1', 140], R = c => ({ R: 1, c }), L = c => ({ L: 1, c });
const rat = more => Object.assign({ who: 'creature.rat',
  on: [[0, R(70), 590, run], [1500, 700, 590, 'sniff']],
  loop: { period: 16000, keys: [[0, 700, 590, 'sniff'], [8000, 640, 590, run, { flip: true, alpha: .5 }], [16000, 700, 590, ['sniff', 'run0', 400], { alpha: 1 }]] },
  off: [[0, 700, 590, 'sniff'], [1600, L(-70), 590, run]] }, more);
const crow = (when, more) => Object.assign({ who: 'creature.crow', when,
  on: [[0, R(100), 216, 'fly']], loop: { period: 1000, keys: [[0, R(100), 216, 'fly'], [1000, R(100), 216, 'fly']] }, off: [[0, 752, 232, 'fly']] }, more);
const trophy = (milestone, more) => Object.assign({ name: 'Trophy', milestone, fits: ['trophy'], box: [32, 40], shapes: [rect(-12, 6, 24, 28)] }, more);
const nail = i => ({ kind: 'trophy', x: 220 + 40 * i, y: 60, w: 32, h: 40 });

function additions(p) {
  p.format = [1, 9];
  p.cast['creature.rat'] = creature('Rat', ['run0', 'run1', 'sniff']);
  p.cast['creature.crow'] = creature('Crow', ['fly']);
  p.scenes.cellar.stages = { disk_full: { tv: false,
    players: [rat({ min: 1, front: true }), rat({ min: 5, behind: [[256, 350, 433], [-300, 100, 590]], bob: [4, 3600], glow: [0, -20, 96, '@base.g0', .16] })],
    pet: { on: [[0, 'rest'], [1900, 'alert0']], loop: { period: 16000, keys: [[0, ['alert0', 'alert1', 900]], [9000, 'rest'], [16000, 'alert0']] }, off: [[0, 'pleased']] } } };
  p.scenes.battlement.stages = { wan_down: { players: [crow('day'), crow('day'), crow('night', { glow: [0, 0, 8, '#c9d4ff', 1] }), rat()] }, attack: { players: [rat()] } };
  p.scenes.house.realm = { tally: { x: 750, y: 248 }, lectern: { x: 823, y: 598 } };
  for (let i = 0; i < 6; i++) p.scenes.house.decor['trophy' + i] = nail(i);
  PK.MILESTONES.forEach(m => { p.decorations['trophy.' + m] = trophy(m); });
  p.props['props.medieval'].lectern = { stand: [rect(0, 20, 54, 80)], books: Array.from({ length: 7 }, (_, i) => Array.from({ length: i + 1 }, () => rect(4, 0, 40, 20))) };
}
const WHOLE = (() => { const env = JSON.parse(MEDIEVAL); additions(env.pack); return JSON.stringify(env); })();

const read = env => PK.read(JSON.stringify(env), { allowUnsigned: true });
const edited = (edit, text) => { const env = JSON.parse(text || WHOLE); edit(env.pack); return env; };
function refused(edit, step, reason, text) {
  const r = read(edited(edit, text));
  assert.deepEqual([r.ok, r.step, r.reason], [false, step, reason]);
}
const ok = edit => { const r = read(edited(edit)); assert.equal(r.ok, true, r.reason); return r; };

const HOUSE = p => p.scenes.house, STAGE = p => p.scenes.cellar.stages.disk_full, ONE = p => STAGE(p).players[0], RAT = p => p.cast['creature.rat'];
const SET = p => p.props['props.medieval'], GHOST = p => p.decorations['trophy.ghost.1'], FREE = p => p.worlds['world.medieval'].keep.free;
const DISK = 'pack.scenes.cellar.stages.disk_full', P0 = DISK + '.players[0]', DEC = 'pack.decorations["trophy.ghost.1"]', SETP = 'pack.props["props.medieval"].lectern';

// ---- The pack ----------------------------------------------------------------------------------------

test('a pack of 1.9 with every addition reads clean, its preset complete with no creature', () => {
  const r = read(JSON.parse(WHOLE));
  assert.equal(r.ok, true, r.reason);
  assert.deepEqual([plain(r.data.format), plain(PK.FORMAT)], [[1, 9], [1, 10]]);
  // the roles a preset names a member of are as they were: a creature is chosen by the stages alone
  assert.deepEqual(plain(PK.WORLD_LISTS.ROLES), ['patron', 'foe', 'critter', 'pet']);
  assert.deepEqual(Object.keys(r.data.worlds['world.medieval'].cast).sort(), ['critter', 'foe', 'patron', 'pet']);
  refused(p => { p.worlds['world.medieval'].cast.creature = 'creature.rat'; }, 'fields', 'pack.worlds["world.medieval"].cast.creature: is not a field here');
  // a compiled trophy says what it is for, and nothing else does
  assert.deepEqual(Object.values(r.decorations).filter(d => d.milestone).map(d => d.milestone), plain(PK.MILESTONES));
  assert.deepEqual([r.decorations['trophy.ghost.1'].moving.length, r.decorations['trophy.ghost.1'].still.length], [0, 1]);
});

test('each addition is refused by name in a pack of 1.8', () => {
  const in18 = (edit, reason) => refused(edit, 'fields', reason, MEDIEVAL);
  in18(p => { p.cast['creature.rat'] = creature('Rat', ['sniff']); }, 'pack.cast["creature.rat"].role: "creature" is a cast role of format 1.9, and this pack is of format 1.8');
  in18(p => { p.scenes.cellar.stages = {}; }, 'pack.scenes.cellar.stages: is not a field here');
  in18(p => { p.decorations.horn.milestone = 'ghost.1'; }, 'pack.decorations.horn.milestone: is not a field here');
  in18(p => { p.decorations.horn.fits = ['trophy']; }, 'pack.decorations.horn.fits[0]: "trophy" is a place kind of format 1.9, and this pack is of format 1.8');
  in18(p => { HOUSE(p).decor.trophy0 = nail(0); }, 'pack.scenes.house.decor.trophy0.kind: "trophy" is a place kind of format 1.9, and this pack is of format 1.8');
  in18(p => { HOUSE(p).realm.lectern = { x: 823, y: 598 }; }, 'pack.scenes.house.realm.lectern: is not a field here');
  in18(p => { SET(p).lectern = { stand: [rect(0, 0, 1, 1)], books: [] }; }, SETP + ': is not a field here');
});

test('a library of 1.8 refuses a pack of 1.9 at format, and this one reads the shipped pack and a copy of it at 1.9 alike', () => {
  const src = fs.readFileSync(path.join(WEB, 'js/pack.js'), 'utf8'), old = src.replace('const FORMAT = Object.freeze([1, 10]);', 'const FORMAT = Object.freeze([1, 8]);');
  assert.notEqual(old, src);
  const box = vm.createContext({ window: {} });
  vm.runInContext(old, box);
  const r = box.window.KW.pack.read(WHOLE, { allowUnsigned: true });
  assert.deepEqual([r.ok, r.step, r.reason], [false, 'format', 'pack.format: is 1.9, newer than this engine\'s 1.8']);
  const a = read(JSON.parse(MEDIEVAL)), b = read(edited(p => { p.format = [1, 9]; }, MEDIEVAL));
  assert.deepEqual([a.ok, b.ok], [true, true]);
  assert.deepEqual(plain(b.world), plain(a.world));
  assert.deepEqual(plain(b.decorations), plain(a.decorations));
});

test('the milestones are the collector\'s, in its order', () => {
  const py = fs.readFileSync(path.join(ROOT, 'collector/realm/bestiary.py'), 'utf8').match(/^MILESTONES = \(\n([\s\S]*?)^\)/m)[1];
  const ids = [...py.matchAll(/^ {4}\("([^"]+)", [\d_]+\),$/gm)].map(m => m[1]);
  assert.equal(ids.length, 13);
  assert.deepEqual(plain(PK.MILESTONES), ids);
});

// ---- The creature -----------------------------------------------------------------------------------

test('a creature has a name, a sprite with its feet in it and 1 to 12 poses, each a list of shapes the cast may draw, within its cost', () => {
  const C = 'pack.cast["creature.rat"]';
  refused(p => { RAT(p).h = 40; }, 'fields', C + '.h: is not a field here');
  for (const k of ['name', 'sprite', 'poses']) refused(p => { delete RAT(p)[k]; }, 'fields', C + '.' + k + ': is missing');
  refused(p => { RAT(p).name = ''; }, 'fields', C + '.name: must be 1 to 48 characters, not 0');
  refused(p => { RAT(p).sprite.size = [60, 257]; }, 'fields', C + '.sprite.size[1]: must be a whole number from 1 to 256');
  refused(p => { RAT(p).sprite.feet = [30.5, 38]; }, 'fields', C + '.sprite.feet[0]: must be a whole number from 0 to 256');
  refused(p => { RAT(p).sprite.feet = [30, 41]; }, 'rules', C + '.sprite.feet: must lie in the sprite');
  refused(p => { RAT(p).poses = {}; }, 'fields', C + '.poses: must hold 1 to 12 poses, not 0');
  refused(p => { for (let i = 0; i < 10; i++) RAT(p).poses['more' + i] = [rect(0, 0, 1, 1)]; }, 'fields', C + '.poses: must hold 1 to 12 poses, not 13');
  refused(p => { RAT(p).poses.Run = [rect(0, 0, 1, 1)]; }, 'fields', C + '.poses.Run: is not a valid id');
  refused(p => { RAT(p).poses.run0 = []; }, 'fields', C + '.poses.run0: must hold 1 to 128 entries, not 0');
  refused(p => { RAT(p).poses.run0[0].fill = '@skin.cheek'; }, 'references', C + '.poses.run0[0].fill: the cast names the user\'s colour sets only through its sets');
  refused(p => { RAT(p).poses.run0[0].w = { c: 4, L: 1 }; }, 'references', C + '.poses.run0[0].w.L: cannot be used in the cast');
  // nineteen ellipses 480 rows high: 19 times 481 fills, and one rectangle
  refused(p => { const s = RAT(p).poses.run0; for (let i = 0; i < 19; i++) s.push({ k: 'ell', p: [0, 0], rx: 4, ry: 240, fill: '@base.k' }); }, 'counts', C + '.poses.run0: costs up to 9140 fills, more than 8000');
  assert.deepEqual(plain(ok(() => {}).world.cast['creature.rat']), { poses: { run0: 1, run1: 1, sniff: 1 } });
});

// ---- The stages --------------------------------------------------------------------------------------

test('a stage is for a condition of the closed list, with 1 to 6 players, each of the fields and limits of the format', () => {
  assert.deepEqual(plain(PK.STAGE_LISTS.STAGED), ['attack', 'wan_down', 'container_unhealthy', 'disk_full']);
  refused(p => { p.scenes.cellar.stages.cpu_hot = STAGE(p); }, 'fields', 'pack.scenes.cellar.stages.cpu_hot: is not a field here');
  refused(p => { STAGE(p).scene = 'cellar'; }, 'fields', DISK + '.scene: is not a field here');
  refused(p => { delete STAGE(p).players; }, 'fields', DISK + '.players: is missing');
  refused(p => { STAGE(p).players = []; }, 'fields', DISK + '.players: must hold 1 to 6 entries, not 0');
  refused(p => { while (STAGE(p).players.length < 7) STAGE(p).players.push(rat()); }, 'fields', DISK + '.players: must hold 1 to 6 entries, not 7');
  refused(p => { STAGE(p).tv = true; }, 'fields', DISK + '.tv: must be false, or left out');
  refused(p => { ONE(p).side = 1; }, 'fields', P0 + '.side: is not a field here');
  for (const k of ['who', 'on', 'loop', 'off']) refused(p => { delete ONE(p)[k]; }, 'fields', P0 + '.' + k + ': is missing');
  for (const v of [0, 6, 1.5]) refused(p => { ONE(p).min = v; }, 'fields', P0 + '.min: must be a whole number from 1 to 5');
  refused(p => { ONE(p).when = 'dusk'; }, 'fields', P0 + '.when: must be one of "day", "night"');
  refused(p => { ONE(p).front = false; }, 'fields', P0 + '.front: must be true, or left out');
  refused(p => { ONE(p).behind = []; }, 'fields', P0 + '.behind: must hold 1 to 8 entries, not 0');
  refused(p => { ONE(p).behind = [[0, 10]]; }, 'fields', P0 + '.behind[0]: must be [x0, x1, y]');
  refused(p => { ONE(p).behind = [[0, 10.5, 5]]; }, 'fields', P0 + '.behind[0][1]: must be a whole number from -2048 to 2048');
  refused(p => { ONE(p).behind = [[10, 10, 5]]; }, 'rules', P0 + '.behind[0]: must run from left to right, x0 less than x1');
  refused(p => { ONE(p).bob = 4; }, 'fields', P0 + '.bob: must be [px, ms]');
  refused(p => { ONE(p).bob = [9, 3600]; }, 'fields', P0 + '.bob[0]: must be a whole number from 1 to 8');
  refused(p => { ONE(p).bob = [4, 499]; }, 'fields', P0 + '.bob[1]: must be a whole number from 500 to 10000');
  refused(p => { ONE(p).glow = [0, 0, 8]; }, 'fields', P0 + '.glow: must be [dx, dy, r, colour, alpha]');
  refused(p => { ONE(p).glow = [257, 0, 8, '#ffffff', 1]; }, 'fields', P0 + '.glow[0]: must be a whole number from -256 to 256');
  refused(p => { ONE(p).glow = [0, 0, 0, '#ffffff', 1]; }, 'fields', P0 + '.glow[2]: must be a whole number from 1 to 256');
  refused(p => { ONE(p).glow = [0, 0, 8, 'white', 1]; }, 'fields', P0 + '.glow[3]: must be a hex colour or a reference such as "@base.k"');
  refused(p => { ONE(p).glow = [0, 0, 8, '#ffffff', 1.5]; }, 'fields', P0 + '.glow[4]: must be a number from 0 to 1');
  refused(p => { ONE(p).glow = [0, 0, 8, '@skin.cheek', 1]; }, 'references', P0 + '.glow[3]: the cast names the user\'s colour sets only through its sets');
});

test('a key is a time, a place on the grid or from a screen edge, and a pose or two by turns', () => {
  const key = (k, reason, step) => refused(p => { ONE(p).on[0] = k; }, step || 'fields', P0 + '.on[0]' + reason);
  const FORM = ': must be [ms, x, y, pose] or [ms, x, y, pose, { flip, alpha }]', EDGE = '[1]: must be a whole number, or the screen\'s edge, { L: 1, c } or { R: 1, c }';
  key([0, 1, 1], FORM); key([0, 1, 1, 'sniff', {}, 1], FORM); key({}, FORM);
  key([.5, 1, 1, 'sniff'], '[0]: must be a whole number from 0 to 3000');
  for (const x of [1.5, '7', null, { R: 2, c: 0 }, { R: 1 }, { c: 5 }, { L: 1, R: 1, c: 0 }, { W: 1, c: 0 }]) key([0, x, 1, 'sniff'], EDGE);
  key([0, 1217, 1, 'sniff'], '[1]: must be a whole number from -256 to 1216');
  key([0, R(257), 1, 'sniff'], '[1].c: must be a whole number from -256 to 256');
  key([0, 1, 857, 'sniff'], '[2]: must be a whole number from -256 to 856');
  key([0, 1, 1, ['run0', 'run1']], '[3]: must be a pose, or two by turns, [a, b, ms]');
  key([0, 1, 1, ['run0', 'run1', 39]], '[3][2]: must be a whole number from 40 to 5000');
  key([0, 1, 1, 'sniff', { f: 1 }], '[4].f: is not a field here');
  key([0, 1, 1, 'sniff', { flip: false }], '[4].flip: must be true, or left out');
  key([0, 1, 1, 'sniff', { alpha: 2 }], '[4].alpha: must be a number from 0 to 1');
  key([0, 1, 1, 'hop'], '[3]: names "hop", which creature.rat has no pose for', 'references');
  key([0, 1, 1, ['run0', 'hop', 100]], '[3][1]: names "hop", which creature.rat has no pose for', 'references');
  refused(p => { ONE(p).who = 'creature.bat'; }, 'references', P0 + '.who: names "creature.bat", which is not a creature of this pack\'s cast');
  refused(p => { ONE(p).who = 'foe.goblin'; }, 'references', P0 + '.who: names "foe.goblin", which is not a creature of this pack\'s cast');
  refused(p => { ONE(p).on[1][0] = 3001; }, 'fields', P0 + '.on[1][0]: must be a whole number from 0 to 3000');
  for (const k of ['on', 'off']) refused(p => { ONE(p)[k] = []; }, 'fields', P0 + '.' + k + ': must hold 1 to 32 entries, not 0');
  refused(p => { ONE(p).loop.period = 999; }, 'fields', P0 + '.loop.period: must be a whole number from 1000 to 30000');
  refused(p => { ONE(p).loop.keys.length = 1; }, 'fields', P0 + '.loop.keys: must hold 2 to 32 entries, not 1');
});

test('the keys of a player run on from each other, the loop from its end to its start and the way on into the loop', () => {
  refused(p => { ONE(p).off[0][0] = 10; }, 'rules', P0 + '.off[0]: must be at 0, as the first key is');
  refused(p => { ONE(p).on[1][0] = 0; }, 'rules', P0 + '.on[1]: must come later than the key before it');
  const LOOP = P0 + '.loop.keys: must end at its period, 16000, where it starts', ON = P0 + '.on: must end where the loop starts';
  const last = p => ONE(p).loop.keys[2];
  for (const edit of [p => { last(p)[0] = 15000; }, p => { last(p)[1]++; }, p => { last(p)[2]--; }, p => { last(p)[3] = 'run0'; }, p => { last(p)[4] = { flip: true }; }, p => { last(p)[4].alpha = .9; }]) refused(edit, 'rules', LOOP);
  const end = p => ONE(p).on[1];
  for (const edit of [p => { end(p)[1] = R(0); }, p => { end(p)[2]--; }, p => { end(p)[3] = run; }, p => { end(p).push({ flip: true }); }, p => { end(p).push({ alpha: 0 }); }]) refused(edit, 'rules', ON);
});

test('a stage is for a condition the scene acts, and puts away only a television the engine stands', () => {
  refused(p => { p.scenes.cellar.stages.attack = { players: [rat()] }; }, 'rules', 'pack.scenes.cellar.stages.attack: the scene does not act attack: its can does not list it');
  refused(p => { delete p.scenes.cellar.tv; }, 'rules', DISK + '.tv: the scene has no television to put away');
  // the house's screen is the scene's own drawing, with a stand of none
  refused(p => { HOUSE(p).stages = { container_unhealthy: { tv: false, players: [rat()] } }; }, 'rules', 'pack.scenes.house.stages.container_unhealthy.tv: the scene has no television to put away');
});

test('the pet\'s part is keys of a time and one of the pet\'s poses, held to the same rules', () => {
  const PET = DISK + '.pet', pet = p => STAGE(p).pet;
  refused(p => { delete pet(p).off; }, 'fields', PET + '.off: is missing');
  refused(p => { pet(p).who = 'pet.cat'; }, 'fields', PET + '.who: is not a field here');
  refused(p => { pet(p).on[0] = [0, 10, 10, 'rest']; }, 'fields', PET + '.on[0]: must be [ms, pose]');
  refused(p => { pet(p).on[0] = [0, 'purr']; }, 'fields', PET + '.on[0][1]: must be one of ' + PK.WORLD_LISTS.PET_POSES.map(x => '"' + x + '"').join(', '));
  refused(p => { pet(p).on[1][0] = 0; }, 'rules', PET + '.on[1]: must come later than the key before it');
  refused(p => { pet(p).loop.keys[2][0] = 11000; }, 'rules', PET + '.loop.keys: must end at its period, 16000, where it starts');
  refused(p => { pet(p).on[1][1] = 'settle'; }, 'rules', PET + '.on: must end where the loop starts');
});

// ---- The trophies -----------------------------------------------------------------------------------

test('a trophy is a decoration with a milestone of the list: it fits a trophy place alone, has no price and no moving part, and is one to a milestone', () => {
  refused(p => { GHOST(p).milestone = 'ghost.9'; }, 'fields', DEC + '.milestone: must be one of ' + PK.MILESTONES.map(m => '"' + m + '"').join(', '));
  for (const f of [['hang'], ['trophy', 'hang']]) refused(p => { GHOST(p).fits = f; }, 'rules', DEC + '.fits: a trophy fits a trophy place and nothing else');
  refused(p => { p.decorations.horn.fits = ['hang', 'trophy']; }, 'rules', 'pack.decorations.horn.fits: fits a trophy place, which takes a decoration with a milestone');
  refused(p => { GHOST(p).price = 40; }, 'rules', DEC + '.price: a trophy is earned, so it has no price');
  refused(p => { Object.assign(GHOST(p), { groups: { a: { pivot: [0, 0] } }, anim: { period: 2, loop: true, tracks: [{ g: 'a', ch: 'dx', ease: 'linear', keys: [[0, 0]] }] } }); }, 'rules', DEC + '.anim: a trophy has no moving part');
  refused(p => { GHOST(p).groups = { a: { pivot: [0, 0] } }; }, 'rules', DEC + '.groups: a trophy has no moving part');
  refused(p => { p.decorations = Object.assign({ 'trophy.sheet': trophy('ghost.1') }, p.decorations); }, 'rules', DEC + '.milestone: ghost.1 already has a trophy, trophy.sheet');
  refused(p => { FREE(p).push('trophy.ghost.1'); }, 'rules', 'pack.worlds["world.medieval"].keep.free[8]: names "trophy.ghost.1", a trophy, which is earned');
  // any number of the thirteen, none among them
  ok(p => { for (const m of PK.MILESTONES) delete p.decorations['trophy.' + m]; });
});

test('the trophy places are six at most, in one scene, each hung from its nail and held to a place\'s rules', () => {
  refused(p => { p.scenes.court.decor.trophy1 = nail(0); }, 'rules', 'pack.scenes.court.decor.trophy1: the trophy places are in house already');
  refused(p => { HOUSE(p).decor.trophy6 = nail(6); }, 'rules', 'pack.scenes.house.decor: must hold at most 6 trophy places, not 7');
  // its box hangs from the nail: 562 to 602 lies off the grid, and 560 to 600 does not
  refused(p => { HOUSE(p).decor.trophy0.y = 561; }, 'rules', 'pack.scenes.house.decor.trophy0: lies outside the grid');
  ok(p => { HOUSE(p).decor.trophy0.y = 560; });
  refused(p => { HOUSE(p).decor.trophy0.x = 251; }, 'rules', 'pack.scenes.house.decor.trophy1: overlaps trophy0');
  assert.deepEqual(['hang', 'trophy', 'floor', 'surface'].map(PK.hangs), [true, true, false, false]);
  const dec = ok(() => {}).decorations['trophy.ghost.1'];
  assert.deepEqual(PK.decorOrigin(dec, nail(0)), [220, 60]);
  assert.deepEqual([PK.fitsPlace(dec, nail(0)), PK.fitsPlace(dec, { kind: 'hang', w: 64, h: 80 })], [true, false]);
});

// ---- The lectern -------------------------------------------------------------------------------------

test('the lectern stands on its foot beside the tally, on the grid and clear of the tally and of every decor place', () => {
  const at = (x, y) => p => { HOUSE(p).realm.lectern = { x, y }; }, P = 'pack.scenes.house.realm.lectern';
  refused(p => { delete HOUSE(p).realm.lectern.y; }, 'fields', P + '.y: is missing');
  refused(at(823, 598.5), 'fields', P + '.y: must be a whole number from 0 to 600');
  refused(p => { delete HOUSE(p).realm.tally; }, 'fields', 'pack.scenes.house.realm.tally: is missing');
  for (const [x, y] of [[26, 598], [934, 598], [823, 99]]) refused(at(x, y), 'rules', P + ': lies outside the grid');
  for (const [x, y] of [[27, 598], [933, 100], [500, 600]]) ok(at(x, y));
  // the tally is 708 to 792 by 248 to 302, and decor1 116 to 164 by 194 to 242
  refused(at(750, 302), 'rules', P + ': overlaps the tally');
  ok(at(750, 248)); ok(at(819, 302));
  refused(at(140, 242), 'rules', P + ': overlaps decor1');
  refused(at(400, 99 + 1), 'rules', P + ': overlaps trophy4');
});

test('a lectern\'s drawing is a stand and seven books, each inside its box and within its caps with the stand, and needs no other drawing', () => {
  const B = p => SET(p).lectern.books;
  refused(p => { delete SET(p).lectern.stand; }, 'fields', SETP + '.stand: is missing');
  refused(p => { SET(p).lectern.name = 'Book'; }, 'fields', SETP + '.name: is not a field here');
  refused(p => { B(p).pop(); }, 'fields', SETP + '.books: must hold 7 to 7 entries, not 6');
  refused(p => { B(p)[3] = []; }, 'fields', SETP + '.books[3]: must hold 1 to 64 entries, not 0');
  refused(p => { SET(p).lectern.stand = Array.from({ length: 65 }, () => rect(0, 0, 1, 1)); }, 'fields', SETP + '.stand: must hold 1 to 64 entries, not 65');
  refused(p => { B(p)[6][3] = rect(0, -4, 20, 16); }, 'rules', SETP + '.books[6][3]: paints 0 -4 20 12, outside the lectern\'s box, 0 0 54 100, from its top left');
  refused(p => { SET(p).lectern.stand.push(rect(50, 0, 5, 5)); }, 'rules', SETP + '.stand[1]: paints 50 0 55 5, outside the lectern\'s box, 0 0 54 100, from its top left');
  refused(p => { while (B(p)[6].length < 64) B(p)[6].push(rect(0, 0, 1, 1)); SET(p).lectern.stand = Array.from({ length: 6 }, () => rect(0, 0, 1, 1)); }, 'counts',
    SETP + '.books[6]: draws 70 shapes with the stand, tiles and stamps counted out, more than 64');
  // twenty ellipses of 101 rows with the stand's one fill
  refused(p => { B(p)[2] = Array.from({ length: 20 }, () => ({ k: 'ell', p: [20, 50], rx: 4, ry: 50, fill: '@base.k' })); }, 'counts', SETP + '.books[2]: costs up to 2021 fills with the stand, more than 2000');
  assert.deepEqual(plain(ok(() => {}).world.props['props.medieval'].lectern), { n: 8, cost: 8 });
  // a set with neither reads, and so does one with the lectern alone
  ok(p => { delete SET(p).lectern; });
  ok(p => { delete SET(p).tally; });
});

// ---- The counts -------------------------------------------------------------------------------------

test('the counts keep room for the trophies and the lectern in the still part alone, and add a stage\'s players to the frame', () => {
  const W = ok(() => {}).world.scenes, was = read(JSON.parse(MEDIEVAL)).world.scenes;
  assert.deepEqual(plain(PK.LECTERN), { box: [54, 100], books: 7, drawing: { shapes: 64, cost: 2000 }, reserve: { still: { n: 64, cost: 2000 } } });
  // one hang place and six trophy places; the tally's 164 and 5132 with the lectern's 64 and 2000
  assert.deepEqual(plain(W.house.decor), { places: 7, still: { n: 448, cost: 56000 }, frame: { n: 16, cost: 400 } });
  assert.deepEqual(plain(W.house.realm), { still: { n: 228, cost: 7132 } });
  assert.deepEqual(plain(W.camp), plain(was.camp));
  // two rats, one of them with a glow; by day two crows and a rat, by night one crow with a glow and
  // the rat, and the troll's part of another stage
  assert.deepEqual([plain(W.cellar.stages), plain(W.battlement.stages), W.house.stages], [{ n: 2, blits: 3, glows: 1 }, { n: 4, blits: 4, glows: 1 }, undefined]);
  for (const k of ['still', 'frame']) for (const n of ['house', 'cellar', 'battlement']) assert.deepEqual(plain(W[n][k]), plain(was[n][k]), n);
});

test('a scene is refused at counts when a stage, or the reserves, pass its caps', () => {
  // the house's still layers take 358 shapes, its places' reserve 448 and the realm's 228: 966 more
  // fill the 2 000
  const still = n => p => { HOUSE(p).still.push({ shapes: Array.from({ length: n }, () => rect(9, 9, 1, 1)) }); };
  ok(still(966));
  refused(still(967), 'counts', 'pack.scenes.house.still: draws 2001 shapes with its decor places\' reserve, the tally\'s and the lectern\'s, tiles and stamps counted out, more than 2000');
  // a frame of the cellar's is 3 shapes of its own, 32 kept for its two places and 2 players
  const over = (n, shape) => p => { p.scenes.cellar.over.push({ shapes: Array.from({ length: n }, () => shape) }); };
  ok(over(363, rect(9, 9, 1, 1)));
  refused(over(364, rect(9, 9, 1, 1)), 'counts', 'pack.scenes.cellar.stages: draws 401 shapes in one frame with the rest of the scene and its reserves, more than 400');
  // one glow of its own and one of a player's, of 24
  const glow = { k: 'glow', p: [9, 9], r: 8, colour: '@base.g0', a: .5 };
  ok(over(22, glow));
  refused(over(23, glow), 'counts', 'pack.scenes.cellar.stages: draws 25 glows in one frame with the rest of the scene, more than 24');
});

// ---- The shipped pack ----------------------------------------------------------------------------------

test('the shipped pack has thirteen trophies, one a milestone, six places for them round the sword, a stage for each of four conditions and one lectern', () => {
  const r = read(JSON.parse(SHIPPED)), p = r.data;
  assert.equal(r.ok, true, r.reason);
  const trophies = Object.entries(p.decorations).filter(([, d]) => d.milestone);
  assert.deepEqual(trophies.map(([, d]) => d.milestone).sort(), plain(PK.MILESTONES).sort());
  assert.ok(trophies.every(([id, d]) => id === 'trophy.' + d.milestone));
  const places = Object.entries(p.scenes).flatMap(([s, v]) => Object.entries(v.decor).filter(([, pl]) => pl.kind === 'trophy').map(([n, pl]) => [s + '.' + n, pl]));
  assert.deepEqual(places.map(([n]) => n), [1, 2, 3, 4, 5, 6].map(i => 'house.trophy' + i));
  for (const [id] of trophies) assert.deepEqual(places.filter(([, pl]) => PK.fitsPlace(r.decorations[id], pl)).length, 6, id);
  // no other decoration fits one, and no trophy fits another place
  for (const [id, d] of Object.entries(r.decorations)) if (!d.milestone) assert.ok(!places.some(([, pl]) => PK.fitsPlace(d, pl)), id);
  for (const [id] of trophies) for (const [s, v] of Object.entries(p.scenes)) for (const [n, pl] of Object.entries(v.decor)) if (pl.kind !== 'trophy') assert.ok(!PK.fitsPlace(r.decorations[id], pl), `${id} in ${s}.${n}`);
  assert.deepEqual(Object.entries(p.scenes).flatMap(([s, v]) => Object.keys(v.stages || {}).map(c => s + ' ' + c)).sort(), ['battlement attack', 'battlement wan_down', 'cellar disk_full', 'house container_unhealthy']);
  assert.deepEqual(Object.keys(p.cast).filter(k => p.cast[k].role === 'creature').sort(), ['creature.crow', 'creature.gate', 'creature.ghost', 'creature.rat', 'creature.troll']);
  assert.deepEqual(Object.entries(p.scenes).filter(([, v]) => v.realm.lectern).map(([s]) => s), ['house']);
  assert.ok(Buffer.byteLength(SHIPPED) < 0.9 * 1048576, 'room for a signature and for more');
});
