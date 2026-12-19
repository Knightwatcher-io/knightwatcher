// Tests for the medieval world's lent places and what each season's layout lays in them (docs/worlds.md,
// Midwinter's set and The ten occasions' sets): that a layout fills each with an item that fits it, or
// leaves it empty on purpose (EMPTY), that each item hangs on, or stands on, the part of the scene named
// here with nothing behind it that shows but what is named, and that nothing the page draws in its scene lies over it but the passings named in PASSES: the
// knight on its patrol, at its work and at the swat of its flies, what moves in the scene, the goblin, the crate, the cat and its
// part in the stages, the devices up and gone with their question marks and poles, the television,
// the gear at rest, the decoration and trophy places, the tally, the lectern and the words. The
// creatures of the stages are held clear of every decor place's whole box, a lent one's among them, by
// stages-contact.test.js. Run with: node --test tests/web/season-places.test.js
//
// The lighter sweep of the Midwinter mock-up's: the knight is drawn by the engine through every act
// of every scene with the greatsword on the Classic build, and with every other weapon and build only
// where it stands still on its patrol, between the walks (STEP); the swat, which passes over some items
// for a moment, on every weapon and build from the stops, the television's place and every SWAT_EVERY
// pixels of the patrol between. The mock-up's full sweep, every weapon
// and build through every act, was run once when Midwinter's set landed and once when the ten occasions' did. What is drawn is kept as filled pixels:
// each shape of a scene's still layers drawn alone, with only what shows of it kept, each item drawn
// alone in its place, and what is compared is what the page paints, as in decor-places.test.js. The
// decoration places, the tally and the lectern are their whole boxes.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const L = require('../../tools/contact-sweep/lib.js');
const { once } = require('./fixtures/once.js');

const W = 960, H = 600;
const BASE_TEXT = fs.readFileSync(path.join(L.WEB, 'packs/base.pack.json'), 'utf8');
const PACK = JSON.parse(L.MEDIEVAL).pack, SCENES = PACK.scenes;
const LAYOUTS = Object.fromEntries(Object.entries(PACK.worlds['world.medieval'].seasons).map(([o, v]) => [o, v.layout]));
/* The lent places each season leaves empty, on purpose. The house's season1 is before the hearth, whose
   flames burn in front of whatever lies there: the Yule log is a thing to burn, and any other item would
   look as if it were on fire. St Patrick's Day and Pride Month have nothing that stands, Bonfire Night's
   wheel does not hang on the tent's canvas, and a string of bunting does not fit the bough over the fire.
   The tavern's sill takes nothing of the two months with nothing that stands. */
const HEARTH = 'house.season1';
const EMPTY = {
  midwinter: [], valentine: [HEARTH], stpatrick: ['battlement.season2', HEARTH, 'house.season3', 'tavern.season2'], blossom: [HEARTH], pride: ['battlement.season2', HEARTH, 'house.season3', 'tavern.season2'],
  solstice: [HEARTH], harvest: [HEARTH], halloween: [HEARTH], bonfire: ['camp.season1', HEARTH, 'house.season3'], household: ['camp.season2', HEARTH], anniversary: ['camp.season2', HEARTH]
};
/* Without the sky a scene is drawn as by a clear night, when every light of it burns. */
const SCRIPTS = [...fs.readFileSync(path.join(L.WEB, 'index.html'), 'utf8').matchAll(/<script src="([^"?]+)"><\/script>/g)].map(m => m[1])
  .filter(s => !s.startsWith('packs/') && !['js/settings.js', 'js/demo.js', 'js/main.js', 'js/sky.js'].includes(s));
const clone = o => JSON.parse(JSON.stringify(o));

/* What each lent place's item may have behind it, of what shows: the still shape painted last at each
   pixel, and any shape a condition adds, as '<layer>.<shape> <kind>'. on is what it hangs on or stands
   on, and behind what else may show round it. least is the smallest share, in per cent, of its item's
   pixels over on. A place marked floor has its foot within what it stands on, and not on its edge. */
const WALLS = {
  'battlement.season1': { on: ['3.3 tile', '3.0 bricks', '3.1 rect', '3.2 rect'], behind: [], least: 100 },
  'battlement.season2': { on: ['3.2 rect'], behind: ['0.1 ridge', '0.2 ridge'] },
  'camp.season1': { on: ['0.13 poly', '0.14 poly', '0.15 strip', '0.16 strip', '0.17 poly', '0.18 poly', '0.19 rect', '0.20 rect', '1.0 poly', '1.5 strip', '1.6 strip', '1.9 poly', '1.10 poly'], behind: ['0.1 pines', '0.2 pines'], least: 70 },
  'camp.season2': { on: ['0.26 strip', '0.27 strip'], behind: ['0.1 pines', '0.2 pines'], least: 1 },
  'yard.season1': { on: ['5.1 bricks'], behind: [], least: 100 },
  'house.season1': { on: ['0.40 rect', '0.43 tile'], behind: ['0.41 rect', '0.20 bricks', '0.23 rrect', '0.24 rrect', '0.26 strip', '0.27 strip', '0.28 ell', '0.32 rect'], floor: true },
  'house.season2': { on: ['0.33 rrect', '0.34 rect'], behind: ['0.20 bricks', '0.21 rect', '0.2 rect', '0.3 planks'], least: 15 },
  'house.season3': { on: ['0.17 rect'], behind: ['0.8 rrect', '0.10 rect', '0.11 rect', '0.16 rrect', '0.7 rrect'] },
  'smithy.season1': { on: ['0.59 bricks'], behind: [], least: 100 },
  'cellar.season1': { on: ['0.10 tile'], behind: ['0.0 bricks'], least: 50 },
  'court.season1': { on: ['0.0 bricks'], behind: [], least: 100 },
  // the tavern, a scene that is bought: the stone breast over the hearth, and the window's sill before its
  // frame, its lead and the plaster
  'tavern.season1': { on: ['0.8 rect', '0.9 bricks'], behind: [], least: 100 },
  'tavern.season2': { on: ['0.47 rrect', '0.48 rect'], behind: ['0.34 rrect', '0.35 rrect', '0.37 rect', '0.38 rect', '0.39 rect', '0.40 rect', '0.41 rect', '0.42 rect', '0.43 rect', '0.44 rect', '0.45 rect', '0.46 rect', '0.2 rect'] }
};
/* What else one item alone may have behind it: a thread of the cellar's cobweb shows past one end of the
   bunting, which is wider than the pillar it hangs on. */
const BESIDE = { 'cellar.season1 season.bunting': ['0.19 strip'] };
/* What may pass in front of an item, or stand before it, on purpose: [what, the most pixels of the item
   it may take, why]. Anything not named may take none. */
const MARK = 'a question mark shows only while that device is gone, and is there to be seen first', LEAP = 'the cat leaps past for a moment after a fly';
/* The swat's figures are of every weapon and build, from every place on the patrol it may begin, the
   most over any one item, all its frames together, rounded up to the next 50: its cut and its return cross an item for a quarter
   of a second at most, outdoors, and at most once in 30 seconds. */
const SWAT = 'the knight swings at its flies for a moment, outdoors';
const PASSES = {
  'battlement.season1': [['the pet\'s catch', 820, LEAP], ['the knight\'s swat', 2750, SWAT]],
  'battlement.season2': [['question mark g3', 1020, MARK], ['the knight\'s swat', 1450, SWAT]],
  'camp.season1': [['question mark g2', 545, MARK], ['what moves in the scene', 2500, 'the fireflies drift past, a few pixels each at a time'], ['the knight\'s swat', 1000, SWAT]],
  'camp.season2': [['the knight\'s swat', 1200, SWAT]],
  'yard.season1': [['the knight\'s swat', 3450, SWAT]],
  'house.season1': [['the pet\'s catch', 2800, LEAP], ['what moves in the scene', 45, 'the hearth\'s flames burn on the log']],
  'smithy.season1': [['the pet\'s catch', 900, LEAP], ['what moves in the scene', 170, 'embers fly up the chimney while the CPU runs hot']]
};

/* The page's scripts over the medieval pack, with paint(fn) the grid of pixels fn fills. A glow, the
   one drawImage scaled to a size, is light and is not counted. */
function load() {
  let grid = new Uint8Array(W * H);
  const fill = (x, y, w, h) => { if (!Number.isFinite(x + y + w + h)) return; /* a canvas draws nothing at NaN */ const x0 = Math.max(0, Math.floor(x)), x1 = Math.min(W, Math.ceil(x + w)); for (let j = Math.max(0, Math.floor(y)); j < Math.min(H, y + h); j++) if (x1 > x0) grid.fill(1, j * W + x0, j * W + x1); };
  const lay = (cv, x, y) => { const s = L.spriteOf(cv); for (let j = 0; j < s.h; j++) for (let i = 0; i < s.w; i++) if (s.px[j * s.w + i]) { const X = x + i, Y = y + j; if (X >= 0 && Y >= 0 && X < W && Y < H) grid[Y * W + X] = 1; } };
  const ctx = new Proxy({}, { set: () => true, get: (_, k) => (k === 'fillRect' ? fill : k === 'drawImage' ? (cv, x, y, w) => { if (w === undefined) { if (cv.fills && cv.fills.length) lay(cv, x, y); else fill(x, y, cv.width, cv.height); } } : () => ({ addColorStop() {} })) });
  const quiet = new Proxy({}, { set: () => true, get: () => () => ({ addColorStop() {} }) });
  const clock = { t: 0 };
  const box = vm.createContext({ window: {}, console: { info() {}, warn() {}, log() {} }, performance: { now: () => clock.t }, setTimeout, clearTimeout, document: { createElement: () => L.fakeCanvas() } });
  for (const f of SCRIPTS) { if (box.window.KW) box.KW = box.window.KW; vm.runInContext(fs.readFileSync(path.join(L.WEB, f), 'utf8'), box, { filename: f }); }
  const KW = once(box.window.KW, SCRIPTS);
  KW.ui = { caption() {} };
  KW.hooks = { frozen: true, t: 0 };
  KW.knight.start([BASE_TEXT, L.MEDIEVAL], true, { look: {} });
  KW.world.start([BASE_TEXT, L.MEDIEVAL], true);
  assert.equal(KW.world.status.source, 'pack');
  KW.draw.setCtx(ctx);
  const paint = fn => { const was = grid; grid = new Uint8Array(W * H); KW.draw.setCtx(ctx); fn(); const g = grid; grid = was; return g; };
  const R = KW.pack.read(L.MEDIEVAL, { allowUnsigned: true });
  assert.equal(R.ok, true, R.reason);
  return { KW, R, paint, quiet, time: clock };
}
const M = load(), { KW, R, paint, quiet, time } = M, LIB = KW.pack;
const or = (a, b) => { for (let i = 0; i < a.length; i++) a[i] |= b[i]; return a; };
const boxed = (x0, y0, x1, y1) => { const g = new Uint8Array(W * H); for (let y = Math.max(0, y0); y < Math.min(H, y1); y++) g.fill(1, y * W + Math.max(0, x0), y * W + Math.min(W, x1)); return g; };
const placeBox = p => (LIB.hangs(p.kind) ? [p.x - p.w / 2, p.y, p.x + p.w / 2, p.y + p.h] : [p.x - p.w / 2, p.y - p.h, p.x + p.w / 2, p.y]);
const mirrored = (g, x) => g.map((_, i) => { const X = 2 * x - 1 - i % W; return X >= 0 && X < W ? g[i - i % W + X] : 0; });
const count = (px, g) => px.reduce((n, i) => n + g[i], 0);
/* A creature's or the pet's pose canvas on the grid, its feet at X, Y. */
function layPose(g, cv, [ax, ay], X, Y, flip, shows) {
  const s = L.spriteOf(cv);
  for (let j = 0; j < s.h; j++) for (let i = 0; i < s.w; i++) if (s.px[j * s.w + i]) { const x = Math.round(X) + (flip ? ax - i - 1 : i - ax), y = Math.round(Y) + j - ay; if (x >= 0 && y >= 0 && x < W && y < H && (!shows || shows(x, y))) g[y * W + x] = 1; }
}
const LOOKS = Object.keys(L.ITEMS).flatMap(a => Object.keys(L.BUILDS).map(b => [a, b]));
/* The engine's frames the sweep draws, in ms: the greatsword on the Classic build every STEP.patrol of
   the patrol, every STEP.act of an act and STEP.long of the disk filling or a stream, which run longer,
   and every STEP.event of the goblin, the crate and the feast; every other weapon and build every
   STEP.stands, where it stands still; and the swat on every weapon and build every STEP.swat, since
   its cut is over in a few frames. The mock-up's full sweep drew them every 100, 120, 240 and 60. */
const STEP = { patrol: 200, act: 200, long: 600, event: 120, stands: 2000, swat: 30 };
/* How far apart, in pixels, the places on the patrol the swat is drawn from. */
const SWAT_EVERY = 100;
const compiled = v => KW.world.compile(Object.assign({}, R, { data: Object.assign({}, R.data, { scenes: { x: v } }) }), 'x');

/* The lent places, each once for every item a season lays there, with the seasons that do (of) and the
   index of every pixel the item paints, its moving part through a whole period among them. A place's
   first is Midwinter's. The zones of a scene are worked out once, so an item more costs a count alone. */
const lentPlaces = Object.keys(SCENES).flatMap(s => Object.entries(SCENES[s].decor).filter(([, pl]) => pl.lent).map(([p, pl]) => [s, p, pl]));
const seats = lentPlaces.flatMap(([s, p, pl]) => [...new Set(Object.values(LAYOUTS).map(l => (l[s] || {})[p]).filter(Boolean))].map(id => {
  const d = R.decorations[id], px = [];
  if (d) {
    const [x, y] = LIB.decorOrigin(d, pl);
    paint(() => { LIB.drawDecoration(d, 'still', x, y, 0, KW.draw); for (let t = 0; t < 3; t += 0.1) LIB.drawDecoration(d, 'moving', x, y, t, KW.draw); }).forEach((v, i) => { if (v) px.push(i); });
  }
  return { s, p, key: s + '.' + p, pl, id, px, of: Object.keys(LAYOUTS).filter(o => (LAYOUTS[o][s] || {})[p] === id) };
}));
/* The width and the height of what an item paints. */
const spanOf = px => { const xs = px.map(i => i % W), ys = px.map(i => Math.floor(i / W)); return [Math.max(...xs) - Math.min(...xs) + 1, Math.max(...ys) - Math.min(...ys) + 1]; };

/* The still shapes of a scene, each drawn alone, with only what shows of it kept: a later shape of a
   layer every condition shows hides what is under it. */
const stills = {};
function shapesOf(s) {
  if (stills[s]) return stills[s];
  const out = [], frame = { w: { id: 'idle' }, o: {}, devices: [], places: KW.scenes[s].places, set: null, tv: false, here: null, phase: 'night', fair: true, patron: { id: 'a', skin: null, hair: null, robe: null }, spot: SCENES[s].spot * 5, kx: SCENES[s].spot * 5 };
  SCENES[s].still.forEach((l, i) => l.shapes.forEach((sh, j) => {
    if (sh.k === 'sky' || sh.k === 'glow' || sh.k === 'rest' || sh.k === 'patron' || sh.fx === 'stars') return;
    const v = clone(SCENES[s]), layer = Object.assign(clone(l), { shapes: [sh] }); delete layer.when;
    for (const k of ['screen', 'bed', 'target', 'anvil', 'bellows', 'quench', 'decor', 'realm', 'stages']) delete v[k];
    Object.assign(v, { still: [layer], moving: [], over: [] });
    const sc = compiled(v), g = paint(() => sc.paint(frame));
    if (!l.when) { const on = []; g.forEach((q, k) => { if (q) on.push(k); }); for (const [, was, w] of out) if (!w) for (const k of on) was[k] = 0; }
    out.push([`${i}.${j} ${sh.fx || sh.k}`, g, !!l.when]);
  }));
  return (stills[s] = out);
}

/* What a scene must keep in view or clear, [name, grid]: the zones of the mock-up's sweep, with the
   knight drawn in full on the greatsword and the Classic build alone. */
function zones(scene) {
  const E = KW.engine, K = KW.knight, P = KW.props, U = KW.view.U;
  const sc = KW.scenes[scene], v = SCENES[scene], out = [];
  const add = (name, g) => { if (g.some(q => q)) out.push([name, g]); };
  const state = id => (id === 'idle' ? KW.state.IDLE : Object.assign({ id, hl: '', sub: '', fifths: 5 }, KW.state.CONDITIONS[id]));
  const acts = v.can.filter(c => c !== 'memory_tight'), quietScene = v.quiet;

  /* The knight and what moves in the scene, from the engine's own frames: the pose it draws the knight
     in, and the state it draws the scene's moving layers with. stands keeps only the poses in which the
     knight stands still, for the other weapons and builds. The swat is kept apart, in swat, from kx,
     where the knight stands when it begins, to the frame it is over. */
  const knight = new Uint8Array(W * H), swat = new Uint8Array(W * H), moving = new Uint8Array(W * H), devices = KW.devices.draw, draw = K.draw;
  let clock = 0;
  const run = (id, end, step, { more, mem, moves, stands, kx, into = knight } = {}) => {
    const poses = new Map(); let state1 = null;
    K.draw = o => { if (!stands || !o.walk) { const p = Object.assign({}, o), k = JSON.stringify(p); if (!poses.has(k)) poses.set(k, p); } }; KW.devices.draw = (t, s) => { state1 = s; };
    KW.hooks = kx === undefined ? { frozen: true, t: 0 } : { frozen: true, t: 0, kx: kx / U };
    E.init(quiet); E.reset();
    E.input = { w: Object.assign({}, state(id), mem ? { mem: true } : {}), is: quietScene ? scene : 'auto', turnMs: 600000, devices: [], tv: id === 'streaming', helmet: 'auto', scenes: { [id]: scene } };
    // a scene's acts remember their last blow, so the time runs on from one run to the next; an event
    // starts by the page's clock, which is held at the frame's time
    const t0 = clock += 200000, at = t => { time.t = KW.hooks.t = t; };
    at(t0); E.draw(t0); assert.equal(E.scene(), scene, `${id} plays in ${E.scene()}`);
    if (more) { KW.hooks.frozen = false; more(t0); }
    for (let t = t0; t < t0 + end; t += step) { at(t); E.draw(t); if (state1 && moves) or(moving, paint(() => sc.draw(t, state1))); KW.draw.setCtx(quiet); if (into === swat && !E.shots.swat()) break; }
    K.draw = draw; KW.devices.draw = devices;
    or(into, paint(() => { for (const o of poses.values()) K.draw(o); }));
  };
  const cycle = (v.rounds || []).reduce((n, r) => n + r.dur * 1000 + 6000, 0);
  // where the knight stands or walks on its patrol, the television's place among them while something streams
  const xs = (v.rounds || []).map(r => r.x * U).concat([v.spot * U, ...(v.tv && v.tv.watch ? [v.tv.watch * U] : [])]), lo = Math.min(...xs), hi = Math.max(...xs);
  /* The swat: the knight swats its flies outdoors alone (the engine's funOK), and a scene is outdoors
     when it hosts the flies (world.js); the flies are no event, so E.hosts never names them. It may
     begin wherever the knight is on its patrol, so on every weapon and build it is drawn from each
     stop, the television's place and every SWAT_EVERY pixels between, eight flies four a side. */
  const swats = sc.outdoors && quietScene ? [...new Set([...xs, ...Array.from({ length: Math.floor((hi - lo) / SWAT_EVERY) + 1 }, (_, i) => lo + i * SWAT_EVERY)])] : [];
  try {
    for (const [arm, build] of LOOKS) {
      K.start([BASE_TEXT, L.MEDIEVAL], true, { look: Object.assign({ build: 'kw.base/build.' + build }, L.ITEMS[arm] ? { items: L.ITEMS[arm] } : {}) });
      if (arm === 'great' && build === 'a') {
        if (quietScene) run('idle', cycle, STEP.patrol, { moves: true });
        for (const id of acts) run(id, id === 'disk_full' || id === 'streaming' ? cycle + 40000 : 6000, id === 'disk_full' || id === 'streaming' ? STEP.long : STEP.act, { moves: true });
        if (acts.includes('cpu_hot')) run('cpu_hot', 6000, STEP.act, { mem: true, moves: true });
        for (const e of ['goblin', 'crate', 'feast']) if (E.hosts(scene, e)) run('idle', E.EVENTS[e].dur, STEP.event, { more: () => E.fireEvent(e), moves: true });
      } else if (quietScene) run('idle', cycle, STEP.stands, { stands: true });
      else for (const id of acts) run(id, 6000, STEP.stands, { stands: true });
      for (const x of swats) run('idle', 6000, STEP.swat, { more: t => { for (let i = 0; i < 8; i++) E.addFly(t - 5000 + i); E.startSwat(t); }, kx: x, into: swat, moves: arm === 'great' && build === 'a' && x === v.spot * U });
    }
  } finally { K.start([BASE_TEXT, L.MEDIEVAL], true, { look: {} }); KW.hooks = { frozen: true, t: 0 }; }
  add('the knight', knight); add('the knight\'s swat', swat); add('what moves in the scene', moving);

  if (E.hosts(scene, 'goblin')) {
    const g = new Uint8Array(W * H), m = { F: E.foe };
    for (let x = lo; x <= hi; x += 10) {
      const o = K.pose('idle', 20000); Object.assign(o, { floor: KW.view.HFL, x, helmet: true, bob: 0 });
      const pl = E.foe.plan('goblin', sc, { devices: [], places: sc.places }, o);
      if (!pl) continue; // no room for it with the knight there
      for (let el = 0; el < 3400; el += 40) { const b = L.goblinAt(m, pl, el); if (b) for (let j = 0; j < b.h; j++) for (let i = 0; i < b.w; i++) if (b.px[j * b.w + i]) { const X = b.x0 + i, Y = b.y0 + j; if (X >= 0 && Y >= 0 && X < W && Y < H) g[Y * W + X] = 1; } }
    }
    add('the goblin', g);
  }
  if (E.hosts(scene, 'crate')) add('the crate', paint(() => {
    for (let x = lo; x <= hi; x += 10) for (let q = 0; q <= 1.0001; q += 0.01) { const c = E.crateX(sc, x) + Math.sin(q * 0.6 * 14) * 15 * (1 - q), y = -130 + (KW.view.HFL - 50 + 130) * q; if (q < 1) P.chuteHD(c + 30, y); P.crateHD(c, y); }
  }));

  /* The pet at rest, and, apart, through a whole catch where it makes one. */
  const pet = KW.cast.pets[Object.keys(KW.cast.pets)[0]], sp = pet.spots[scene], pg = new Uint8Array(W * H);
  for (const at of [sp, ...(sp.bed ? [sp.bed] : [])]) for (const coat of ['calico', 'ginger']) layPose(pg, pet.pose(coat, 'rest'), pet.anchor, at.rest[0], at.rest[1], at.face < 0);
  add('the pet at rest', pg.slice()); pg.fill(0);
  if (scene !== 'cellar') for (const id of quietScene ? (scene === 'house' ? ['idle', 'night'] : ['idle']) : acts) {
    E.init(quiet); E.reset(); KW.hooks = { frozen: true, t: 0 };
    E.input = { w: state(id), is: quietScene ? scene : 'auto', turnMs: 600000, devices: [], tv: false, helmet: 'auto' };
    E.draw(0); if (sc.outdoors) E.fireEvent('feast');
    E.addFly(1);
    const c = E.pet.catches()[0]; assert.ok(c, 'no catch in ' + scene);
    for (let t = 0; t < c.end; t += 40) { const a = E.pet.at(c.sp, t); for (const coat of ['calico', 'ginger']) layPose(pg, pet.pose(coat, a.pose), pet.anchor, a.x, a.y, a.face < 0); }
  }
  add('the pet\'s catch', pg);

  /* The pet's part in the scene's stages. The creatures themselves are held clear of every decor
     place's whole box, a lent one's among them, by stages-contact.test.js. */
  for (const id of Object.keys(v.stages || {})) {
    for (const part of sc.stages[id].pet ? [v.stages[id].pet] : []) { const q = new Uint8Array(W * H); for (const k of [...part.on, ...part.loop.keys, ...part.off]) for (const n of Array.isArray(k[1]) ? k[1].slice(0, 2) : [k[1]]) layPose(q, pet.pose('calico', n), pet.anchor, sp.rest[0], sp.rest[1], sp.face < 0); add('the pet\'s part in ' + id, q); }
  }

  /* The devices, up and gone, with their question marks and poles. */
  for (const [p, pl] of Object.entries(sc.places)) {
    for (const k of { pie: ['pi'], high: ['camera'], ground: ['machine', 'vm', 'box'] }[pl.cls]) {
      const g = paint(() => { for (const ok of [true, false]) for (const t of [0, 250, 900, 1700, 2300, 3100]) for (const part of ['still', 'moving']) for (const D of [P.KINDS, KW.kinds]) if (D && D[k]) D[k].draw(pl.x, pl.y, t, ok, part); });
      add(`device ${p} (${k})`, pl.flip ? mirrored(g, pl.x) : g);
      add(`question mark ${p} (${k})`, paint(() => KW.sprites.mark(pl.x, pl.y - P.KINDS[k].mark, '?')));
    }
    if (pl.pole) add(`the pole of ${p}`, pl.flip ? boxed(pl.x - 34, pl.y - 40, pl.x - 21, pl.pole + 1) : boxed(pl.x + 21, pl.y - 40, pl.x + 34, pl.pole + 1));
  }
  if (sc.tv && sc.tv.stand !== 'none') add('the television', paint(() => { for (let t = 0; t < 4000; t += 400) (KW.tv || P.TV).draw(sc.tv.x, 530, t, sc.tv.stand); }));

  /* The gear at rest, whichever weapon and shield are put away. */
  const rests = l => ({ shapes: [{ k: 'rect', p: [-9, -9], w: 1, h: 1, fill: '#000000' }, ...l.flatMap(q => q.shapes.filter(x => x.k === 'rest'))] });
  if (v.rests) {
    const q = clone(v); for (const k of ['screen', 'bed', 'decor', 'realm', 'stages', 'anvil', 'bellows', 'quench']) delete q[k];
    Object.assign(q, { still: [rests(v.still)], moving: [rests(v.moving.concat(v.over || []))], over: [] });
    const gear = compiled(q), g = new Uint8Array(W * H);
    try {
      for (const arm of Object.keys(L.ITEMS)) {
        K.start([BASE_TEXT, L.MEDIEVAL], true, { look: L.ITEMS[arm] ? { items: L.ITEMS[arm] } : {} });
        const o = K.pose('idle', 0, false); Object.assign(o, { floor: 530, x: v.spot * U, helmet: false, sword: false });
        or(g, paint(() => { gear.paint({ w: KW.state.IDLE, o, devices: [], places: sc.places, set: null, tv: false, here: null, phase: 'night', fair: true, helmOff: true, spot: v.spot * U, kx: v.spot * U, patron: { id: 'a', skin: null, hair: null, robe: null } }); }));
      }
    } finally { K.start([BASE_TEXT, L.MEDIEVAL], true, { look: {} }); }
    for (const [r, b] of Object.entries(v.rests)) if (b.kind && r !== 'stool') or(g, boxed(...placeBox(b)));
    add('the gear at rest', g);
  }
  // the decoration and trophy places, which another's item may fill; a lent place is held apart, to its item
  for (const [p, pl] of Object.entries(v.decor)) if (!pl.lent) add(`${pl.kind === 'trophy' ? 'trophy' : 'decoration'} place ${p}`, boxed(...placeBox(pl)));
  const [tx, ty, tw, th] = sc.tally; add('the tally', boxed(tx, ty, tx + tw, ty + th));
  if (sc.lectern) { const [x, y, w, h] = sc.lectern; add('the lectern', boxed(x, y, x + w, y + h)); }
  // the words at the largest headline: the line under it ends at 166, and the badges under them at
  // 213, as far as 379 across (decor-places.test.js)
  add('the words', boxed(0, 0, W, 166)); add('the badges', boxed(0, 166, 379, 213));
  return out;
}

// ---- The layout -------------------------------------------------------------------------------------

test('every scene has a lent place, each season\'s layout fills every one but those it leaves empty on purpose, each with a lent item that fits it, a still one in the cellar, the court, the yard and the camp', () => {
  for (const s of Object.keys(SCENES)) assert.ok(lentPlaces.some(q => q[0] === s), s + ' has no lent place');
  assert.deepEqual(lentPlaces.map(([s, p]) => s + '.' + p).sort(), Object.keys(WALLS).sort());
  assert.deepEqual(Object.keys(LAYOUTS), Object.keys(EMPTY));
  for (const [o, layout] of Object.entries(LAYOUTS)) {
    assert.deepEqual(lentPlaces.filter(([s, p]) => !(layout[s] || {})[p]).map(([s, p]) => s + '.' + p).sort(), EMPTY[o].slice().sort(), o + ' leaves these empty');
    for (const s of Object.keys(SCENES)) assert.ok(seats.some(q => q.s === s && q.of.includes(o)), `${o} shows nothing sure in ${s}`);
    // what it lays in a decoration place while nothing is there fits it too
    for (const [s, ps] of Object.entries(layout)) for (const [p, id] of Object.entries(ps)) { const d = R.decorations[id]; assert.ok(d && d.lent && LIB.fitsPlace(d, SCENES[s].decor[p]), `${o}: ${id} does not fit ${s}.${p}`); }
    // the cellar and the court show only during an alert, and get their one lent item alone; they, the
    // yard and the camp take nothing that moves, the last two having the least room in a frame
    for (const s of ['cellar', 'court']) assert.deepEqual(Object.keys(layout[s]), ['season1'], `${o}: ${s}`);
    for (const s of ['cellar', 'court', 'yard', 'camp']) for (const [p, id] of Object.entries(layout[s])) assert.equal(R.decorations[id].movingCost, 0, `${o}: ${s}.${p}: ${id} moves`);
  }
});

test('each scene has an item of Midwinter\'s in a lent place large enough to read across the room: 1800 pixels painted, and 64 the long way', () => {
  for (const s of Object.keys(SCENES)) {
    const best = seats.filter(q => q.s === s && q.of.includes('midwinter')).sort((a, b) => b.px.length - a.px.length)[0], [w, h] = spanOf(best.px);
    assert.ok(best.px.length >= 1800 && Math.max(w, h) >= 64, `${s}: its largest, ${best.id}, paints ${best.px.length} pixels, ${w} by ${h}`);
  }
});

/* The other seasons' items are smaller than Midwinter's, since each set shows for days or weeks and most
   of their items hang in places 48 wide: the least painted is the Catherine wheel, 838 pixels, and the
   shortest the long way the cloth ghost, 39. The floor is just under the two, so an item redrawn any
   smaller fails here. */
const FLOOR = { pixels: 830, long: 38 };
test('every item of the other seasons paints enough to be made out, and the smallest sets the floor', () => {
  const small = seats.filter(q => !q.of.includes('midwinter')).map(q => [q.key + ' ' + q.id, q.px.length, Math.max(...spanOf(q.px))]);
  assert.deepEqual(small.filter(([, n, long]) => n < FLOOR.pixels || long < FLOOR.long), []);
  // and no lower than it need be
  assert.deepEqual([Math.min(...small.map(q => q[1])) - FLOOR.pixels < 10, Math.min(...small.map(q => q[2])) - FLOOR.long < 2], [true, true]);
});
// ---- The wall -----------------------------------------------------------------------------------------

test('each item hangs on, or stands on, what is named for its place, with nothing else behind it that shows', () => {
  const bad = [];
  for (const q of seats) {
    const want = WALLS[q.key], shapes = shapesOf(q.s);
    for (const n of want.on.concat(want.behind)) if (!shapes.some(x => x[0] === n)) bad.push(`${q.key}: the scene has no still shape ${n}`);
    const g = new Uint8Array(W * H); for (const [n, x] of shapes) if (want.on.includes(n)) or(g, x);
    for (const [n, x] of shapes) if (!want.on.includes(n) && !want.behind.includes(n) && !(BESIDE[q.key + ' ' + q.id] || []).includes(n)) { const c = count(q.px, x); if (c) bad.push(`${q.key}: ${c} pixels of ${q.id} lie over ${n}`); }
    const at = (x, y) => g[y * W + x];
    if (LIB.hangs(q.pl.kind)) {
      if (!at(q.pl.x, q.pl.y)) bad.push(`${q.key}: its nail at ${q.pl.x}, ${q.pl.y} is on nothing`);
      const share = 100 * count(q.px, g) / q.px.length; if (share < want.least) bad.push(`${q.key}: ${share.toFixed(1)} per cent of ${q.id} is on what it hangs on`);
    } else for (let x = q.pl.x - q.pl.w / 2; x < q.pl.x + q.pl.w / 2; x++) if (!at(x, q.pl.y) || (!want.floor && at(x, q.pl.y - 1))) { bad.push(`${q.key}: its foot at ${x}, ${q.pl.y} is not on what it stands on`); break; }
  }
  assert.deepEqual(bad, []);
});

test('no lent place lies in a part of a scene that sways in the wind, nor has its box over another place', () => {
  const hit = (a, b) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3], bad = [];
  for (const [s, p, pl] of lentPlaces) {
    const b = placeBox(pl), key = s + '.' + p;
    for (const [x, , w, h] of (SCENES[s].ground || {}).sway || []) { const x0 = typeof x === 'number' ? x : -1e4, x1 = typeof x === 'number' ? (typeof w === 'number' ? x + w : 1e4) : (w.c || 0); if (hit(b, [x0, -1e4, x1, h])) bad.push(`${key} sways`); }
    for (const [n, o] of Object.entries(SCENES[s].decor)) if (n !== p && hit(b, placeBox(o))) bad.push(`${key} overlaps ${n}`);
  }
  assert.deepEqual(bad, []);
});

// ---- The action -------------------------------------------------------------------------------------

for (const s of Object.keys(SCENES)) {
  test(`${s}: no item of a lent place lies where the knight patrols or works, the goblin climbs, the crate falls, the cat leaps, or the devices, the television, the gear at rest, the tally, the lectern, the trophies, the decoration places and the words stand, but for the passings named`, () => {
    const bad = [];
    const z = zones(s);
    for (const q of seats.filter(x => x.s === s)) {
      const lets = PASSES[q.key] || [], used = new Set();
      for (const [name, g] of z) {
        const c = count(q.px, g); if (!c) continue;
        const a = lets.find(r => name.startsWith(r[0])); used.add(a);
        if (!a || c > a[1]) bad.push(`${q.key}: ${name} takes ${c} of ${q.id}'s ${q.px.length} pixels${a ? `, more than ${a[1]}` : ''}`);
      }
      // Midwinter's item set each exception, so it goes when nothing passes that item any more
      if (q.of.includes('midwinter')) for (const r of lets) if (!used.has(r)) bad.push(`${q.key}: ${r[0]} no longer passes it, so its exception goes`);
    }
    assert.deepEqual(bad, []);
  });
}
