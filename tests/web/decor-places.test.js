// Tests for where the medieval world's pack puts its scenes' decor places (docs/worlds.md, The
// decorations): that every decoration of the pack that fits a place, and every lent one in the places a
// season lays it in, hangs or stands on the part of the scene named here, with no furniture, crate or
// opening behind it, and that nothing else the page draws covers it but a passing figure; and the same for each scene's tally (docs/scenes.md, The
// tally). Run with: node --test 'tests/web/**/*.test.js'
//
// Each shape of a scene's still layers is compiled in a scene of its own and drawn under Node into
// a context that marks each pixel painted, as each decoration is, so what is compared is pixels and
// not boxes. A trophy place (format 1.9) is held to the same. The places' boxes, their sizes and the reserve they take are format-1.6.test.js's.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const SIGN = require('../../tools/sign-pack.js');

const WEB = path.join(__dirname, '../../web');
const SCRIPTS = ['js/draw.js', 'js/sprites.js', 'js/effects.js', 'js/props.js', 'js/cat.js', 'js/knight.js', 'js/scenes/battlement.js', 'js/scenes/camp.js', 'js/scenes/house.js',
  'js/scenes/yard.js', 'js/scenes/cellar.js', 'js/scenes/smithy.js', 'js/scenes/court.js', 'js/ed25519.js', 'js/pack.js', 'js/world.js', 'packs/base.pack.js', 'js/state.js'];
const TEXT = SIGN.withoutSig(fs.readFileSync(path.join(WEB, 'packs/medieval.pack.json'), 'utf8'));
const W = 960, H = 600;
const clone = o => JSON.parse(JSON.stringify(o));

/* The yard's palisade and stone wall (format 1.11), which rise behind its merlons: the stakes, their lower
   rail and the stone lie behind an item there, and show in the merlons' gaps behind its top corners, as
   the sky did. */
const YARD_UPGRADES = ['1.0 tile', '1.3 rect', '1.4 rect', '2.0 bricks'];
/* The house's wall and its posts, and the dark under the roof, behind its beam. */
const HOUSE_WALL = ['0.0 rect', '0.1 rafters', '0.2 rect', '0.3 planks', '0.4 tile'];
/* What each place may have behind it, each shape of the scene's still layers as '<layer>.<shape>
   <kind>', and on, those of them the decoration hangs on or stands on: for a hang place its nail lies
   on one, and for any other the row under its foot does. least is the smallest share, in per cent, of
   any decoration's pixels over on; what is over the rest of behind is a trunk's or a pillar's
   edge, with the wood or the wall beyond it, or the sky beside a merlon. No limit for a place that
   stands, whose decoration rises over what is behind it. floor marks a place whose foot lies within
   what it stands on, and not on its top edge: the Yule log on the house's floor before the hearth. */
const PLACES = {
  'battlement.decor1': { on: ['3.2 rect'], behind: ['0.1 ridge', '0.2 ridge'] },
  'camp.decor1': { on: ['0.4 tree'], behind: ['0.1 pines', '0.2 pines'], least: 85 },
  'camp.decor2': { on: ['0.5 tree'], behind: ['0.1 pines'], least: 85 },
  'yard.decor1': { on: ['5.0 tile', '5.1 bricks'], behind: ['5.2 rect', '5.3 rect', ...YARD_UPGRADES], least: 85 },
  'yard.decor2': { on: ['5.0 tile', '5.1 bricks'], behind: ['5.2 rect', '5.3 rect', ...YARD_UPGRADES], least: 85 },
  'cellar.decor1': { on: ['0.0 bricks'], behind: [], least: 100 },
  'cellar.decor2': { on: ['0.3 rect'], behind: ['0.0 bricks'] },
  'smithy.decor1': { on: ['0.0 bricks'], behind: [], least: 100 },
  'house.decor1': { on: ['0.2 rect', '0.3 planks'], behind: [], least: 100 },
  // three trophies hang from the beam over the sword, and three on the wall and its post under it
  'house.trophy1': { on: ['0.5 rrect', '0.6 rect'], behind: HOUSE_WALL, least: 60 },
  'house.trophy2': { on: ['0.5 rrect', '0.6 rect'], behind: HOUSE_WALL, least: 60 },
  'house.trophy3': { on: ['0.5 rrect', '0.6 rect'], behind: HOUSE_WALL, least: 60 },
  'house.trophy4': { on: ['0.2 rect', '0.3 planks', '0.4 tile'], behind: [], least: 100 },
  'house.trophy5': { on: ['0.2 rect', '0.3 planks', '0.4 tile'], behind: [], least: 100 },
  'house.trophy6': { on: ['0.2 rect', '0.3 planks', '0.4 tile'], behind: [], least: 100 },
  'court.decor1': { on: ['0.0 bricks'], behind: [], least: 100 },
  'court.decor2': { on: ['0.1 tile'], behind: ['0.0 bricks'], least: 80 },
  // the tavern, a scene that is bought (format 1.11): two on the plaster, either side of the window's
  // timber and of the lantern's, and one on the left end of the bar, before the plaster and a timber
  'tavern.decor1': { on: ['0.2 rect'], behind: [], least: 100 },
  'tavern.decor2': { on: ['0.2 rect'], behind: [], least: 100 },
  'tavern.decor3': { on: ['0.90 rrect', '0.91 rrect', '0.92 rect'], behind: ['0.2 rect', '0.5 tile'] },
  // the lent places (format 1.10), each with the items the seasons lay there. Some of behind
  // lies under what the place hangs on and never shows: the ridges behind the merlon, the hood and
  // the back wall behind the chimney, the end of the cellar's shelf behind the pillar, and the
  // house's wall behind its floor, its mantel and its window
  'battlement.season1': { on: ['3.3 tile', '3.0 bricks', '3.1 rect', '3.2 rect'], behind: ['0.1 ridge', '0.2 ridge'], least: 100 }, // the second merlon and the parapet under it
  'battlement.season2': { on: ['3.2 rect'], behind: ['0.1 ridge', '0.2 ridge'] }, // the coping of the embrasure at the right
  'camp.season1': { on: ['0.13 poly', '0.14 poly', '0.15 strip', '0.16 strip', '0.17 poly', '0.18 poly', '0.19 rect', '0.20 rect', '1.0 poly', '1.5 strip', '1.6 strip', '1.9 poly', '1.10 poly'], behind: ['0.1 pines', '0.2 pines'], least: 70 }, // the tent's peak, over its door
  'camp.season2': { on: ['0.26 strip', '0.27 strip'], behind: ['0.1 pines', '0.2 pines'], least: 1 }, // the tip of the bough over the fire, the sprig hanging from it
  'yard.season1': { on: ['5.1 bricks'], behind: [], least: 100 }, // the curtain wall between the rack and the torch
  'house.season1': { on: ['0.40 rect', '0.43 tile'], behind: ['0.41 rect', '0.20 bricks', '0.23 rrect', '0.24 rrect', '0.26 strip', '0.27 strip', '0.28 ell', '0.32 rect', '0.2 rect', '0.3 planks'], floor: true }, // the floor before the hearth
  'house.season2': { on: ['0.33 rrect', '0.34 rect'], behind: ['0.20 bricks', '0.21 rect', '0.2 rect', '0.3 planks', '0.4 tile'], least: 15 }, // the edge of the mantel
  'house.season3': { on: ['0.17 rect'], behind: ['0.8 rrect', '0.10 rect', '0.11 rect', '0.16 rrect', '0.7 rrect', '0.2 rect', '0.3 planks'] }, // the window sill
  'smithy.season1': { on: ['0.59 bricks'], behind: ['0.0 bricks', '0.58 hood'], least: 100 }, // the chimney over the forge
  'cellar.season1': { on: ['0.10 tile'], behind: ['0.0 bricks', '0.2 shelf'], least: 50 }, // the pillar at the right
  'court.season1': { on: ['0.0 bricks'], behind: [], least: 100 }, // the wall right of the throne
  'tavern.season1': { on: ['0.8 rect', '0.9 bricks'], behind: ['0.2 rect'], least: 100 }, // the stone breast over the hearth, the plaster behind it
  'tavern.season2': { on: ['0.47 rrect', '0.48 rect'], behind: ['0.34 rrect', '0.35 rrect', '0.37 rect', '0.38 rect', '0.39 rect', '0.40 rect', '0.41 rect', '0.42 rect', '0.43 rect', '0.44 rect', '0.45 rect', '0.46 rect', '0.2 rect'] } // the window's sill
};
/* What else one item alone may have behind it in a place, as in season-places.test.js: a thread of the
   cellar's cobweb past one end of the bunting, which is wider than the pillar. */
const BESIDE = { 'cellar.season1 season.bunting': ['0.19 strip'] };
/* The same for each scene's tally, whose nail lies on one of on. The tree of the camp is narrower than
   the board, which shows against the pines at each side of it. The house's hangs from the beam, over the
   post left of the sword. */
const TALLIES = {
  battlement: { on: ['3.3 tile'], behind: ['3.0 bricks', '3.1 rect', '3.2 rect', '0.1 ridge', '0.2 ridge'] },
  camp: { on: ['0.5 tree'], behind: ['0.1 pines'] },
  yard: { on: ['5.0 tile', '5.1 bricks'], behind: ['5.2 rect', '5.3 rect', ...YARD_UPGRADES] },
  cellar: { on: ['0.0 bricks'], behind: ['0.6 shelf'] },
  smithy: { on: ['0.0 bricks'], behind: [] },
  house: { on: ['0.5 rrect', '0.6 rect'], behind: HOUSE_WALL },
  court: { on: ['0.0 bricks'], behind: [] },
  // the tavern's, from a nail in the timber right of the window
  tavern: { on: ['0.5 tile'], behind: ['0.2 rect'] }
};

/* The page's scripts and the pack, in a sandbox whose drawing marks pixels: paint(fn) gives the grid
   fn fills. A glow is light and no part of what stands in a scene, and is the one drawImage scaled
   to a size, so it is not marked, as in places.test.js. */
function load() {
  let grid = new Uint8Array(W * H);
  const fill = (x, y, w, h) => { for (let j = Math.max(0, Math.floor(y)); j < Math.min(H, y + h); j++) for (let i = Math.max(0, Math.floor(x)); i < Math.min(W, x + w); i++) grid[j * W + i] = 1; };
  const ctx = new Proxy({}, {
    set() { return true; },
    get(_, k) {
      if (k === 'fillRect') return fill;
      if (k === 'drawImage') return (cv, x, y, w) => { if (w === undefined) fill(x, y, cv.width, cv.height); };
      return () => {};
    },
  });
  const quiet = new Proxy({}, { set() { return true; }, get: () => () => ({}) });
  const box = vm.createContext({ window: {}, console: { info() {}, warn() {} }, document: { createElement: () => ({ width: 0, height: 0, getContext: () => quiet }) } });
  for (const f of SCRIPTS) { if (box.window.KW) box.KW = box.window.KW; vm.runInContext(fs.readFileSync(path.join(WEB, f), 'utf8'), box, { filename: f }); }
  const KW = box.window.KW;
  KW.knight.start([], false);
  KW.world.start([TEXT], true);
  KW.devices = { draw() {}, placeX: () => null }; // engine.js's, whose drawing stands() checks apart
  KW.draw.setCtx(ctx);
  const paint = fn => { grid = new Uint8Array(W * H); fn(); return grid; };
  const R = KW.pack.read(TEXT, { allowUnsigned: true });
  assert.equal(R.ok, true, R.reason);
  return { KW, R, paint };
}
const M = load(), { KW, R, paint } = M, LIB = KW.pack, SCENES = JSON.parse(TEXT).pack.scenes;
const places = Object.keys(SCENES).flatMap(s => Object.keys(SCENES[s].decor).map(p => [s, p, SCENES[s].decor[p]]));
/* The lent decorations the seasons' layouts (format 1.10) lay in the place p of the scene s. */
const LAYOUTS = Object.values(JSON.parse(TEXT).pack.worlds['world.medieval'].seasons).map(o => o.layout);
const laidIn = (s, p) => [...new Set(LAYOUTS.map(l => (l[s] || {})[p]).filter(Boolean))];
const boxOf = p => [p.x - p.w / 2, LIB.hangs(p.kind) ? p.y : p.y - p.h, p.x + p.w / 2, LIB.hangs(p.kind) ? p.y + p.h : p.y];
const meet = (a, b) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];

/* A scene compiled from v, a scene's data changed for the test. */
const compiled = v => KW.world.compile(Object.assign({}, R, { data: Object.assign({}, R.data, { scenes: { x: v } }) }), 'x');
/* Each shape of a scene's still layers with the pixels it paints, whatever its layer's when says. The
   sky and its stars are behind everything. */
const stills = {};
function still(s) {
  if (stills[s]) return stills[s];
  const out = [], frame = { w: { id: 'idle' }, o: {}, devices: [], places: KW.scenes[s].places, set: null, tv: false, here: null, phase: 'night', fair: true, patron: { id: 'a', skin: null, hair: null, robe: null }, spot: SCENES[s].spot * 5, kx: SCENES[s].spot * 5 };
  SCENES[s].still.forEach((l, i) => l.shapes.forEach((sh, j) => {
    if (sh.k === 'sky' || sh.k === 'glow' || sh.fx === 'stars') return;
    const v = clone(SCENES[s]), layer = Object.assign(clone(l), { shapes: [sh] });
    delete layer.when;
    for (const k of ['screen', 'bed', 'target', 'anvil', 'bellows', 'quench', 'decor', 'realm']) delete v[k];
    Object.assign(v, { still: [layer], moving: [], over: [] });
    const sc = compiled(v);
    out.push([`${i}.${j} ${sh.fx || sh.k}`, paint(() => sc.paint(frame))]);
  }));
  return (stills[s] = out);
}
/* The decorations that may stand in a place, each with the index of every pixel it paints there, its
   moving part's at six moments among them: every one that fits it, since the owner and the knight may
   put any of them there, but of the lent ones only those a season's layout names for it. A layout alone
   places a lent item, so a place it fits and no layout names, such as the yard's narrow merlons for a
   ghost, is one it never hangs in. */
const fitted = new Map();
const fitting = p => { if (!fitted.has(p)) fitted.set(p, drawnIn(p)); return fitted.get(p); };
const named = new Map(places.map(([s, p, pl]) => [pl, laidIn(s, p)]));
const drawnIn = p => Object.entries(R.decorations).filter(([id, d]) => LIB.fitsPlace(d, p) && (!d.lent || named.get(p).includes(id))).map(([id, d]) => {
  const [x, y] = LIB.decorOrigin(d, p);
  const g = paint(() => { LIB.drawDecoration(d, 'still', x, y, 0, KW.draw); for (const t of [0, 0.3, 0.6, 0.9, 1.2, 1.5]) LIB.drawDecoration(d, 'moving', x, y, t, KW.draw); });
  return [id, g.reduce((a, v, i) => (v && a.push(i), a), [])];
});
/* How many of a decoration's pixels lie over what the grid g marks. */
const count = (item, g) => item.reduce((n, i) => n + g[i], 0);
/* The index of every pixel the scene s's tally paints, with the widest figures there are, drawn in a
   scene of its own with one still shape, a pixel off the grid. */
const boards = {};
function boardOf(s) {
  if (boards[s]) return boards[s];
  const v = clone(SCENES[s]);
  for (const k of ['screen', 'bed', 'target', 'anvil', 'bellows', 'quench', 'decor']) delete v[k];
  Object.assign(v, { still: [{ shapes: [{ k: 'rect', p: [-9, -9], w: 1, h: 1, fill: '#000000' }] }], moving: [], over: [] });
  const sc = compiled(v);
  KW.world.useRealm({ total: '88,888', rate: '+888/h' });
  const g = paint(() => sc.paint(frameAt(s, 'idle', 0, 'night')));
  KW.world.useRealm(null);
  return (boards[s] = { box: sc.tally, item: g.reduce((a, q, i) => (q && a.push(i), a), []) });
}

test('every decor place is described here, and something fits it: four decorations that are not lent at least a decoration place, and lent ones alone a lent place, with every item a season lays in either', () => {
  assert.deepEqual(places.map(([s, p]) => s + '.' + p).sort(), Object.keys(PLACES).sort());
  for (const [s, p, pl] of places) {
    const ids = fitting(pl).map(([id]) => id), lent = ids.filter(id => R.decorations[id].lent), key = `${s}.${p}`;
    if (pl.lent) assert.ok(lent.length && lent.length === ids.length, `${key}: takes what is not lent, or nothing`);
    else assert.ok(ids.length - lent.length >= 4, `${key}: ${ids.length - lent.length} decorations fit it`);
    assert.deepEqual(lent.sort(), laidIn(s, p).sort(), `${key}: each item a season lays there fits it`);
  }
  // no lent decoration goes unseen by these tests for want of a layout that names it
  const laid = new Set(places.flatMap(([s, p]) => laidIn(s, p)));
  assert.deepEqual(Object.keys(R.decorations).filter(id => R.decorations[id].lent && !laid.has(id)), []);
});

test('each decoration in each place has behind it only the wall, the trunk or the view named for the place, never furniture, a crate or an opening', () => {
  const bad = [];
  for (const [s, p, pl] of places) {
    const key = s + '.' + p, want = PLACES[key], shapes = still(s);
    for (const n of [...want.on, ...want.behind]) assert.ok(shapes.some(q => q[0] === n), `${key}: the scene has no still shape ${n}`);
    for (const [id, item] of fitting(pl)) for (const [name, g] of shapes) {
      if (want.on.includes(name) || want.behind.includes(name) || (BESIDE[`${key} ${id}`] || []).includes(name)) continue;
      const n = count(item, g);
      if (n) bad.push(`${key}: ${n} pixels of ${id} lie over ${name}`);
    }
  }
  assert.deepEqual(bad, []);
});

test('a hanging decoration\'s nail is on what its place hangs on, with the most of it there, and a standing one\'s foot is on the edge it stands on', () => {
  const bad = [];
  for (const [s, p, pl] of places) {
    const key = s + '.' + p, want = PLACES[key], g = new Uint8Array(W * H);
    for (const [name, q] of still(s)) if (want.on.includes(name)) for (let i = 0; i < g.length; i++) g[i] |= q[i];
    if (LIB.hangs(pl.kind)) {
      if (!g[pl.y * W + pl.x]) bad.push(`${key}: its nail at ${pl.x}, ${pl.y} is on nothing`);
      for (const [id, item] of fitting(pl)) { const share = 100 * count(item, g) / item.length; if (share < want.least) bad.push(`${key}: ${share.toFixed(1)} per cent of ${id} is on what it hangs on`); }
    } else {
      for (let x = pl.x - pl.w / 2; x < pl.x + pl.w / 2; x++) if (!g[pl.y * W + x] || (!want.floor && g[(pl.y - 1) * W + x])) { bad.push(`${key}: its foot at ${x}, ${pl.y} is not on ${want.floor ? 'what' : 'the top of what'} it stands on`); break; }
    }
  }
  assert.deepEqual(bad, []);
});

// ---- What is drawn after a decoration ----------------------------------------------------------------

/* The frame the engine makes for the condition id at t, the knight at the scene's spot, or at its
   patrol's first stop, as world-scenes.test.js makes it. */
function frameAt(name, id, t, phase) {
  const sc = KW.scenes[name], ST = KW.state, V = KW.view, k = ST.CONDITIONS[id];
  const w = k ? { id, lv: k.lv, st: ST.LEVELS[k.level], scene: k.scene, hl: '', sub: '', mem: false } : ST.IDLE;
  const o = KW.knight.pose(id === 'streaming' ? 'idle' : id, t, false); o.floor = V.HFL; o.helmet = sc.helmet !== false; o.x = sc.spot * V.U;
  const inBed = !!sc.bed && (id === 'night' || id === 'container_unhealthy');
  return { w, devices: [], places: sc.places, tv: id === 'streaming', set: sc.tv || null, spot: o.x, kx: o.x, o, here: null, inBed, helmOff: inBed || o.helmet === false, strike: false,
    phase, fair: true, patron: { id: 'a', skin: null, hair: null, robe: null } };
}

/* What moves in a scene that may pass over a lent place's items, with the most pixels of any of them
   it may take, as the Midwinter mock-up allowed: the camp's fireflies drift past the arch a few
   pixels at a time, the house's hearth burns on the log, and the smithy's embers fly up the chimney
   while the CPU runs hot. A lent place takes known items alone, so it is held to their pixels and
   not to its box. */
const PASSING = { 'camp.season1': 2500, 'house.season1': 45, 'smithy.season1': 170 };

test('no moving or over layer of a scene reaches a decor place or the tally, in any condition the scene is drawn in, by day and by night, nor the items of a lent place but what passes on purpose', () => {
  const bad = new Set(), over = [];
  for (const s of Object.keys(SCENES)) {
    const sc = KW.scenes[s], here = places.filter(q => q[0] === s), at = here.filter(q => !q[2].lent).map(([, p, pl]) => [p, boxOf(pl)]), [tx, ty, tw, th] = sc.tally;
    const lent = here.filter(q => q[2].lent), seen = new Uint8Array(W * H);
    at.push(['the tally', [tx, ty, tx + tw, ty + th]]);
    for (const id of ['idle', 'night', 'streaming', ...SCENES[s].can]) for (const phase of ['day', 'night']) for (let t = 0; t < 6000; t += 150) {
      const f = frameAt(s, id, t, phase);
      const g = paint(() => { if (sc.act) sc.act(t, f); sc.draw(t, f); if (sc.over) sc.over(t, f); });
      for (const [p, b] of at) {
        for (let y = b[1]; y < b[3]; y++) for (let x = b[0]; x < b[2]; x++) if (g[y * W + x]) { bad.add(`${s}.${p}, ${id}`); y = H; break; }
      }
      if (lent.length) for (let i = 0; i < g.length; i++) seen[i] |= g[i];
    }
    for (const [, p, pl] of lent) for (const [id, item] of fitting(pl)) { const n = count(item, seen); if (n > (PASSING[s + '.' + p] || 0)) over.push(`${s}.${p}: ${n} pixels of ${id}`); }
  }
  assert.deepEqual([...bad], []);
  assert.deepEqual(over, []);
});

/* What each class of place may hold, a device up or gone with its question mark and its pole, the
   television with its aerials, and the gear at rest: each [what, its box, the grid of its pixels],
   the grid for a device alone. */
const mirrored = (g, x) => g.map((_, i) => { const X = 2 * x - 1 - i % W; return X >= 0 && X < W ? g[i - i % W + X] : 0; });
function stands(s) {
  const sc = KW.scenes[s], P = KW.props, out = [];
  const boxed = g => { let b = null; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (g[y * W + x]) b = b ? [Math.min(b[0], x), b[1], Math.max(b[2], x + 1), y + 1] : [x, y, x + 1, y + 1]; return b; };
  for (const [p, pl] of Object.entries(sc.places)) {
    for (const k of { pie: ['pi'], high: ['camera'], ground: ['machine', 'vm', 'box'] }[pl.cls]) {
      const drawn = paint(() => { for (const ok of [true, false]) for (const t of [0, 250, 900, 1700, 2300, 3100]) for (const part of ['still', 'moving']) P.KINDS[k].draw(pl.x, pl.y, t, ok, part); });
      const g = pl.flip ? mirrored(drawn, pl.x) : drawn;
      out.push([`${p} (${k})`, boxed(g), g]);
      out.push([`${p} (${k}'s question mark)`, boxed(paint(() => KW.sprites.mark(pl.x, pl.y - P.KINDS[k].mark, '?')))]);
    }
    if (pl.pole) out.push([p + ' (the pole)', pl.flip ? [pl.x - 34, pl.y - 40, pl.x - 21, pl.pole + 1] : [pl.x + 21, pl.y - 40, pl.x + 34, pl.pole + 1]]);
  }
  if (sc.tv && sc.tv.stand !== 'none') out.push(['the television', boxed(paint(() => (KW.tv || P.TV).draw(sc.tv.x, 530, 0, sc.tv.stand)))]);
  for (const [r, q] of Object.entries(SCENES[s].rests || {})) if (q.kind) out.push([`the gear at rest on the ${r}`, boxOf(q)]);
  return out;
}

/* The question marks that may stand over a decor place, kept on purpose: a mark shows only while the
   device under it is gone and alerts, and it is there to be seen first. */
const MARKED = ['battlement.decor1: g1', 'battlement.season2: g3', 'camp.decor2: g3', 'camp.season1: g2', 'court.decor1: g3', 'court.decor2: g1'];
/* The device that stands in front of a decoration, with the most pixels of it that device may cover:
   the third machine's crystal at the camp, the last of the ground places to fill, before the foot of
   the birdcage. Higher, the horn on the same trunk would lie over the cat's bough. */
const COVERED = { 'camp.decor2: g3 (machine)': { birdcage: 15 } };

/* The pixels of a box, as a grid. */
const boxGrid = ([x0, y0, x1, y1]) => { const g = new Uint8Array(W * H); for (let y = Math.max(0, y0); y < Math.min(H, y1); y++) for (let x = Math.max(0, x0); x < Math.min(W, x1); x++) g[y * W + x] = 1; return g; };

test('no device, pole, television or gear at rest covers a decoration in its place but the one named, and no question mark but the accepted ones', () => {
  const bad = [], marks = new Set();
  for (const [s, p, pl] of places) for (const [what, b, g] of stands(s)) {
    if (!b || !meet(boxOf(pl), b)) continue;
    const key = `${s}.${p}: ${what}`;
    // a lent place takes the season's items alone, so a mark stands over it when it stands over one of them
    if (what.endsWith("question mark)")) { if (!pl.lent || fitting(pl).some(([, item]) => count(item, boxGrid(b)))) marks.add(`${s}.${p}: ${what.split(' ')[0]}`); }
    else if (!g) bad.push(`${key} at ${b.join(', ')}`);
    else for (const [id, item] of fitting(pl)) { const n = count(item, g); if (n > ((COVERED[key] || {})[id] || 0)) bad.push(`${key} covers ${n} pixels of ${id}`); }
  }
  assert.deepEqual(bad, []);
  assert.deepEqual([...marks], MARKED);
});

test('every hang place is clear of the words over the scene, at the largest headline, and the trophies over the sword at the default', () => {
  // the line under the headline ends at 166 on the grid with the headline large (hs=l), on a 960 by 600 wall,
  // and at 147 at the default size; three trophies hang from the house's beam, whose top is at 152
  for (const [s, p, pl] of places) assert.ok(boxOf(pl)[1] >= (pl.kind === 'trophy' ? 147 : 166), `${s}.${p}: its top at ${boxOf(pl)[1]}`);
});

/* The foot of a peg under a weapon on the house's wall reaches behind the cord of the trophy below it:
   the pixels of the place's box it takes. The weapon itself is clear. */
const PEGGED = { 'kw.base/main.arming': { trophy5: 82 }, 'kw.base/main.longsword': { trophy6: 35 }, 'kw.base/main.mace': { trophy4: 82 }, 'kw.base/main.crossbow': { trophy4: 82 } };
test('the gear at rest on the house\'s wall clears the trophies, the tally and the lectern, whichever weapon is put away, but for the foot of a peg behind a trophy\'s cord', () => {
  const K = KW.knight, texts = [fs.readFileSync(path.join(WEB, 'packs/base.pack.json'), 'utf8')], sc = KW.scenes.house, [tx, ty, tw, th] = sc.tally, [lx, ly, lw, lh] = sc.lectern;
  const at = places.filter(q => q[0] === 'house').map(([, p, pl]) => [p, boxOf(pl)]).concat([['the tally', [tx, ty, tx + tw, ty + th]], ['the lectern', [lx, ly, lx + lw, ly + lh]]]);
  // the house with nothing in it but what it shows of the gear
  const v = clone(SCENES.house), only = l => ({ shapes: [{ k: 'rect', p: [-9, -9], w: 1, h: 1, fill: '#000000' }, ...l.flatMap(q => q.shapes.filter(x => x.k === 'rest'))] });
  for (const k of ['screen', 'bed', 'decor', 'realm', 'stages']) delete v[k];
  Object.assign(v, { still: [only(v.still.concat(v.moving, v.over || []))], moving: [], over: [] });
  const gear = compiled(v);
  const inside = (g, b) => { let n = 0; for (let y = b[1]; y < b[3]; y++) for (let x = b[0]; x < b[2]; x++) n += g[y * W + x]; return n; };
  const over = [];
  try {
    for (const items of [undefined, { main: 'kw.base/main.arming', off: 'kw.base/off.heater' }, { main: 'kw.base/main.longsword' }, { main: 'kw.base/main.mace', off: 'kw.base/off.round' }, { main: 'kw.base/main.crossbow' }]) {
      K.start(texts, true, { look: items ? { items } : {} });
      const g = paint(() => gear.paint(frameAt('house', 'idle', 0, 'night'))), name = items ? items.main : 'the greatsword';
      assert.ok(inside(g, [540, 150, 900, 310]) > 400, name + ' is on the wall');
      for (const [p, b] of at) { const n = inside(g, b); if (n > ((PEGGED[name] || {})[p] || 0)) over.push(`${name} over ${p}: ${n}`); }
    }
  } finally { K.start([], false); }
  assert.deepEqual(over, []);
});

// ---- The tally -----------------------------------------------------------------------------------------

test('each scene\'s tally hangs from a nail in its wall, its tree or its parapet, with nothing else behind it: no furniture, crate, window, opening or part a condition shows', () => {
  const bad = [];
  assert.deepEqual(Object.keys(TALLIES).sort(), Object.keys(SCENES).sort());
  for (const s of Object.keys(SCENES)) {
    const { item, box: [x, y] } = boardOf(s), want = TALLIES[s], shapes = still(s);
    assert.ok(item.length > 3800 && item.every(i => i % W >= x && i % W < x + 84 && i >= y * W && i < (y + 54) * W), s + ': the board fills its box and leaves nothing outside it');
    for (const n of [...want.on, ...want.behind]) assert.ok(shapes.some(q => q[0] === n), `${s}: the scene has no still shape ${n}`);
    if (!shapes.some(([n, g]) => want.on.includes(n) && g[y * W + x + 42])) bad.push(`${s}: its nail at ${x + 42}, ${y} is on nothing`);
    for (const [n, g] of shapes) if (!want.on.includes(n) && !want.behind.includes(n) && count(item, g)) bad.push(`${s}: ${count(item, g)} pixels lie over ${n}`);
  }
  assert.deepEqual(bad, []);
});

/* What may stand before a tally: at the court the owl of a camera gone, which hangs under its bracket
   over the cords and not the board, the pie's steam, and the question marks of the camp's owl and of
   the court's pie. The board's frame starts FRAME rows under the nail. */
const BEFORE = { 'court: h3 (camera)': 54, 'court: pie (pi)': 175 }, FRAME = 8;
const MARK_BEFORE = ['camp: h1', 'court: pie'];

test('no device, pole, television or gear at rest stands before a tally but an owl hanging from its bracket and the pie\'s steam', () => {
  const bad = [], marks = [];
  for (const s of Object.keys(SCENES)) {
    const { item, box: [x, y] } = boardOf(s);
    for (const [what, b, g] of stands(s)) {
      if (!b || !meet([x, y, x + 84, y + 54], b)) continue;
      if (what.endsWith("question mark)")) marks.push(`${s}: ${what.split(' ')[0]}`);
      else if (!g) bad.push(`${s}: ${what} at ${b.join(', ')}`);
      else if (count(item, g) > (BEFORE[`${s}: ${what}`] || 0)) bad.push(`${s}: ${what} covers ${count(item, g)} pixels`);
    }
  }
  assert.deepEqual(bad, []);
  assert.deepEqual(marks, MARK_BEFORE);
  // the owl at the court clears the frame by two rows
  const { item, box: [, y] } = boardOf('court'), owl = stands('court').find(([what]) => what === 'h3 (camera)')[2];
  assert.equal(count(item.filter(i => Math.floor(i / W) >= y + FRAME).flatMap(i => [i, i - W, i - 2 * W]), owl), 0);
});

test('every tally is clear of the words over the scene at the largest headline, and of the badges under them', () => {
  // the line under the headline ends at 166 and the badges under it, whose right end is at 379, at 213
  for (const s of Object.keys(SCENES)) { const [x, y] = KW.scenes[s].tally; assert.ok(y >= (x < 379 ? 213 : 166), `${s}: its nail at ${y}`); }
});

// ---- The upgrades (format 1.11) ------------------------------------------------------------------------

test('the four-poster leaves the house\'s window open: no pixel of it over the panes, where the sky shows, the frame or the sill', () => {
  const at = SCENES.house.still.findIndex(l => (l.when || []).includes('own:home.fourposter')), shapes = still('house');
  assert.ok(at > 0, 'a still layer of the house waits on the four-poster');
  const bed = new Uint8Array(W * H), grid = n => shapes.find(q => q[0] === n)[1];
  for (const [n, g] of shapes) if (n.startsWith(at + '.')) for (let i = 0; i < g.length; i++) bed[i] |= g[i];
  assert.ok(bed.reduce((n, v) => n + v, 0) > 20000, 'the four-poster paints');
  const panes = boxGrid([0, 0, 0, 0]);
  for (const [x, y, w, h] of SCENES.house.sky.window.panes) { const b = boxGrid([x, y, x + w, y + h]); for (let i = 0; i < b.length; i++) panes[i] |= b[i]; }
  const over = g => { let n = 0; for (let i = 0; i < g.length; i++) n += g[i] & bed[i]; return n; };
  // the frame's dark edge holds its wood and its mullion, and the sill's its board
  assert.deepEqual({ panes: over(panes), frame: over(grid('0.7 rrect')), sill: over(grid('0.16 rrect')) }, { panes: 0, frame: 0, sill: 0 });
});
