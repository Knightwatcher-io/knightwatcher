// Tests for the scenes of the medieval world's pack, web/packs/medieval.pack.json, against what the
// page still reads from code, and the checks of the foe and the places run on them. Run with:
// node --test 'tests/web/**/*.test.js'
//
// Until worlds can be chosen the engine and the settings keep their own lists of which scenes take
// turns while all is quiet and which events each scene plays (TURNS and EVENTS in engine.js, the
// quiet scenes in settings.js), and the flies and the crate follow a scene's outdoors. A scene of
// the pack says the same in its quiet and hosts, which will replace those lists; the first tests
// hold the two to each other, so the pack's are right when the engine reads them.
//
// tests/web/foe.test.js and tests/web/places.test.js check the goblin's zone and way in, and the
// places of the devices, on the code scenes, and stay as they are. The rest of this file runs the
// same checks on each scene the pack gives, compiled from it as a 'dev' page compiles it, with the
// goblin from the pack's cast, and holds the foe's plan there to the plan in the code scene with the
// code's goblin, for every weapon and build. The contact standard and the hits are checked on the
// code scenes alone, in foe.test.js: what they measure is the plan, the knight and the goblin as
// drawn, and the plan here is the code scene's at every spot they measure, the knight the same base
// pack's, and the goblin's poses the code's call for call (world-cast.test.js).
// The page's scripts run under Node in a sandbox, as in those two files.
//
// The checks that each scene with an act acts as the code scene does, frame by frame, run in two
// processes of their own, each setting WORLD_SCENES_PART to the parts of scene it takes:
// tests/web/world-scenes-acts.test.js the yard's target and the smithy's anvil, and
// world-scenes-acts-house.test.js the house's bed and the court's seat. This file on its own runs
// every other test here.
'use strict';
const SPLIT = process.env.WORLD_SCENES_PART || '';
const test = SPLIT ? () => {} : require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { once } = require('./fixtures/once.js');
const PK = require('../../web/js/pack.js');
const SET = require('../../web/js/settings.js');

const WEB = path.join(__dirname, '../../web');
const SIGN = require('../../tools/sign-pack.js');
const { off, off11, before19 } = require('./fixtures/before-1.9.js');
/* The pack as it ships with any signature taken off: these tests check its scenes, and a 'dev' page
   reads it unsigned, so they hold whether or not it has had its signing run. */
const MEDIEVAL = SIGN.withoutSig(fs.readFileSync(path.join(WEB, 'packs/medieval.pack.json'), 'utf8'));
const READ = PK.read(MEDIEVAL, { allowUnsigned: true });
/* The scenes the pack gives with a copy in code, which these tests hold the pack's to, and of them those
   that host a foe. A scene that is bought (format 1.11), the tavern, has no code copy, and they pass over
   it: what is drawn of it is world.test.js's and the places' tests', its decor places are DECOR's below,
   and what it plays is the engine's by its own hosts. */
const BOUGHT = READ.ok ? Object.values(READ.upgrades).filter(u => u.opens).map(u => u.scene) : [];
const GIVEN = READ.ok ? Object.keys(READ.data.scenes).filter(n => !BOUGHT.includes(n)) : [];
const FOES = GIVEN.filter(n => READ.data.scenes[n].hosts.includes('foe'));
const plain = o => JSON.parse(JSON.stringify(o));

test('the medieval world\'s pack reads clean, and gives a scene that hosts a foe', () => {
  assert.equal(READ.ok, true, READ.reason);
  assert.ok(GIVEN.length > 0 && FOES.length > 0);
});

// ---- The engine's lists -------------------------------------------------------------------------

/* The page's scripts as index.html loads them, but the files that drive the page (demo, settings,
   main): the knight drawn from code, and the scenes the code scenes, since nothing is started. */
const PAGE = ['js/draw.js', 'js/sprites.js', 'js/effects.js', 'js/props.js', 'js/knight.js', 'js/scenes/battlement.js', 'js/scenes/camp.js', 'js/scenes/house.js',
  'js/scenes/yard.js', 'js/scenes/cellar.js', 'js/scenes/smithy.js', 'js/scenes/court.js', 'js/ed25519.js', 'js/pack.js', 'js/world.js', 'packs/base.pack.js', 'js/state.js', 'js/engine.js'];

/* What the scenes data says against what the engine and the settings say, scene by scene, for the
   scenes the pack gives: one line for each that differs. A scene is quiet when it takes turns in the
   engine (TURNS) and is a quiet scene the settings offer (SET.SCENES); it hosts the flies when the
   code scene is outdoors, which is where the engine lets the flies in, and each event whose list
   (EVENTS[...].where) names it, the event with a foe as "foe". */
function disagreements(KW, scenes) {
  const E = KW.engine, order = PK.WORLD_LISTS.HOSTS, out = [];
  for (const n of Object.keys(scenes)) {
    const sc = scenes[n], code = KW.scenes[n];
    if (!code || BOUGHT.includes(n)) continue;
    const quiet = [E.TURNS.includes(n), SET.SCENES.includes(n)];
    if (quiet[0] !== sc.quiet) out.push(`${n}: quiet is ${sc.quiet}, but the engine's TURNS ${quiet[0] ? 'lists' : 'does not list'} it`);
    if (quiet[1] !== sc.quiet) out.push(`${n}: quiet is ${sc.quiet}, but the settings' quiet scenes ${quiet[1] ? 'list' : 'do not list'} it`);
    const hosts = code.outdoors ? ['flies'] : [];
    for (const [type, e] of Object.entries(E.EVENTS)) if (e.where.includes(n)) hosts.push(e.foe ? 'foe' : type);
    const want = order.filter(h => hosts.includes(h)), got = order.filter(h => sc.hosts.includes(h));
    if (want.join() !== got.join()) out.push(`${n}: hosts is [${got.join(', ')}], but the engine plays [${want.join(', ')}] there`);
  }
  return out;
}

test('each scene the pack gives is quiet and hosts the events exactly as the engine\'s and the settings\' own lists say', () => {
  const box = vm.createContext({ window: {}, document: { createElement: () => fakeCanvas() }, console: { info() {}, warn() {} } });
  for (const f of PAGE) { if (box.window.KW) box.KW = box.window.KW; vm.runInContext(fs.readFileSync(path.join(WEB, f), 'utf8'), box, { filename: f }); }
  const KW = box.window.KW;
  // every event is one a scene can host
  for (const [type, e] of Object.entries(KW.engine.EVENTS)) assert.ok(PK.WORLD_LISTS.HOSTS.includes(e.foe ? 'foe' : type), type);
  assert.deepEqual(disagreements(KW, READ.data.scenes), []);
  // the engine lists the scenes that let in the crate when it loads, before the world is started,
  // from the code scenes: the compiled ones give outdoors as the code ones do
  KW.world.start([MEDIEVAL], true);
  for (const n of GIVEN) assert.equal(!!KW.scenes[n].outdoors, KW.engine.EVENTS.crate.where.includes(n), n);
  // the tavern, a scene that is bought, is quiet and in neither list: the page adds it to the end of the
  // rotation once it is open (main.js); it hosts the feast alone, which the engine plays there by its hosts
  assert.deepEqual(BOUGHT, ['tavern']);
  assert.deepEqual([READ.data.scenes.tavern.quiet, KW.engine.TURNS.includes('tavern'), SET.SCENES.includes('tavern')], [true, false, false]);
  assert.deepEqual(Object.keys(KW.engine.EVENTS).filter(e => KW.engine.hosts('tavern', e)), ['feast']);
  // and the check finds a scene that says otherwise
  const wrong = JSON.parse(JSON.stringify(READ.data.scenes));
  wrong.camp.quiet = false; wrong.camp.hosts = wrong.camp.hosts.filter(h => h !== 'feast');
  assert.deepEqual(disagreements(KW, wrong), [
    'camp: quiet is false, but the engine\'s TURNS lists it',
    'camp: quiet is false, but the settings\' quiet scenes list it',
    'camp: hosts is [flies, crate, foe], but the engine plays [flies, crate, feast, foe] there']);
});

// ---- The foe -------------------------------------------------------------------------------------
// As in tests/web/foe.test.js: the weapons and builds, the loader, the goblin's plan and the blade.

function fakeCanvas() {
  const cv = { width: 0, height: 0, fills: [] };
  const ctx = new Proxy({}, { set() { return true; }, get(_, k) { return k === 'fillRect' ? (x, y, w, h) => cv.fills.push([x, y, w, h]) : () => {}; } });
  cv.getContext = () => ctx;
  return cv;
}
const ONE = { look: { items: { main: 'kw.base/main.arming', off: 'kw.base/off.heater' } } };
const LONG = { look: { items: { main: 'kw.base/main.longsword' } } };
const MACE = { look: { items: { main: 'kw.base/main.mace', off: 'kw.base/off.round' } } };
const WEAPONS = [['the greatsword, from the base pack', true, null], ['the greatsword, from code', false, null], ['the arming sword', true, ONE], ['the longsword', true, LONG],
  ['the flanged mace', true, MACE]];
const BUILDS = { 'build.b': 'Broad', 'build.c': 'Slim' };
const BUILT = [];
for (const [b, name] of Object.entries(BUILDS)) {
  BUILT.push([`the greatsword, ${name}`, true, { look: { build: 'kw.base/' + b } }]);
  for (const [w, items] of [['the arming sword', ONE], ['the longsword', LONG], ['the flanged mace', MACE]]) BUILT.push([`${w}, ${name}`, true, { look: { build: 'kw.base/' + b, items: items.look.items } }]);
}

/* The page's scripts with the knight from the base pack (pack true) or from code, in the look opts
   asks for, and the scenes and the cast the pack gives compiled from it (from 'pack') or the code's. */
function load(from, pack, opts) {
  const box = vm.createContext({ window: {}, document: { createElement: () => fakeCanvas() }, console: { info() {}, warn() {} } });
  for (const f of PAGE) {
    if (box.window.KW) box.KW = box.window.KW;
    vm.runInContext(fs.readFileSync(path.join(WEB, f), 'utf8'), box, { filename: f });
  }
  // each pack is read once in the process, for every sandbox (fixtures/once.js)
  const KW = once(box.window.KW, PAGE);
  KW.knight.start(pack ? KW.packText : [], true, opts || undefined);
  assert.equal(KW.knight.source, pack ? 'pack' : 'code');
  if (opts && opts.look.items) assert.equal(KW.knight.rest.key('main'), opts.look.items.main, 'the weapon asked for is held');
  if (from === 'pack') {
    const st = KW.world.start([MEDIEVAL], true);
    for (const n of GIVEN) assert.equal(st.scenes[n], 'pack', `${n} is compiled from kw.medieval: ${st.note}`);
    assert.equal(KW.world.cast.members['foe.goblin'], 'pack', 'the goblin is compiled from kw.medieval');
  }
  KW.draw.setCtx(fakeCanvas().getContext('2d'));
  return { KW, E: KW.engine, F: KW.engine.foe, P: KW.props, K: KW.knight, V: KW.view };
}

const PIE = { place: 'pie', kind: 'pi', ok: true, alert: true };
const device = place => ({ place, kind: 'machine', ok: true, alert: false });
function pose(K, V, kx, el) { const o = K.pose('idle', 20000 + el); o.floor = V.HFL; o.x = kx; o.helmet = true; o.bob = 0; return o; }
function planFor(m, scene, kx, devices) {
  const sc = m.KW.scenes[scene];
  return m.F.plan('goblin', sc, { devices, places: sc.places }, pose(m.K, m.V, kx, 0));
}
function spots(m, scene) {
  const xs = m.KW.scenes[scene].rounds.map(r => r.x * m.V.U);
  const lo = Math.min(...xs), hi = Math.max(...xs), out = new Set(xs);
  for (let x = lo; x <= hi; x += 30) out.add(x);
  return [...out].sort((a, b) => a - b);
}
/* A plan as plain data: everything but the foe and lineAt, and the line the foe comes over at every
   whole x across the grid, where the contact standard clips the goblin drawn behind it. */
const planData = pl => pl && Object.assign(plain(Object.assign({}, pl, { F: null, lineAt: null })), { line: Array.from({ length: 961 }, (_, i) => pl.lineAt(i)) });
const SETS = [[PIE], [PIE, device('g3')], [PIE, device('g1'), device('g2')], [PIE, device('g1'), device('g2'), device('g3')], [device('g1')]];

test('the scenes from the pack that host a foe: the entrance runs in order and the poof is over within the event, wherever the knight stands, with either weapon', () => {
  const m = load('pack', true), { FOE } = m.F, N = FOE.enter, X = FOE.exits.poof, dur = m.E.EVENTS.goblin.dur;
  const code = load('code', true);
  for (const mm of [m, load('pack', true, ONE)]) for (const scene of FOES) {
    assert.notEqual(mm.KW.scenes[scene], code.KW.scenes[scene], `${scene} is the pack's`);
    for (const kx of spots(mm, scene)) {
      const pl = planFor(mm, scene, kx, [PIE]);
      assert.ok(pl, `${scene} ${kx}: there is room`);
      assert.ok(pl.q < 1, `${scene} ${kx}: the blade meets it`);
      assert.equal(pl.burrow, !code.KW.scenes[scene].wallAt, `${scene} ${kx}: it comes in as it does in the code scene`);
      assert.ok(pl.hit > N.brace + 100 && pl.hit < FOE.strike.at + FOE.strike.dur, `${scene} ${kx}: struck after it flinches (${pl.hit})`);
      assert.ok(pl.hit + X.cloud + m.P.CLOUD_MS <= dur, `${scene} ${kx}: the cloud is gone by the end`);
      assert.ok(pl.hit + X.sparkles + m.P.SPARKLE_MS <= dur, `${scene} ${kx}: the sparkles are gone by the end`);
      assert.ok(pl.hit + X.close[1] <= dur, `${scene} ${kx}: the hole is closed by the end`);
      assert.ok(pl.hit + FOE.strike.rebound + FOE.strike.recover <= dur, `${scene} ${kx}: the knight is back in the stance by the end`);
      const end = mm.F.at(dur - 1, pl);
      assert.equal(end.show, false); assert.equal(end.fx.length, 0, 'nothing left at the end');
      if (pl.burrow) assert.equal(end.hole, 0);
    }
  }
});

/* Where the goblin stands in a scene, as foe.test.js expects it in the code scene: the devices, the
   knight's x and the spot, or null for no room. */
const SPOTS = {
  battlement: [[[PIE], 460, { x: 290, side: -1 }], [[PIE, device('g1')], 480, { x: 290, side: -1 }]],
  camp: [[[PIE], 520, { x: 324, side: -1 }], [[PIE, device('g2')], 520, { x: 324, side: -1 }], [[PIE], 760, null]] };

test('the scenes from the pack that host a foe: the goblin stands in its zone, clear of the knight, the pie and every device on the ground', () => {
  const m = load('pack', true), [gMin, , gMax] = m.F.FOE.gap, G = m.KW.cast.foes.goblin;
  assert.ok(G.from, 'the goblin is the pack\'s');
  for (const scene of FOES) {
    const sc = m.KW.scenes[scene], seen = new Set();
    for (const devices of SETS) for (const kx of spots(m, scene)) {
      const spot = m.F.spot(G, sc, devices, sc.places, kx);
      if (!spot) continue;
      seen.add(devices.map(t => t.place).join() + '|' + kx);
      const d = Math.abs(spot.x - kx);
      assert.ok(d >= gMin && d <= gMax, `${scene} ${kx}: gap ${d}`);
      assert.equal(Math.sign(spot.x - kx), spot.side);
      assert.ok(sc.foeZone.spans.some(([a, b]) => spot.x >= a && spot.x <= b), `${scene} ${kx}: in the zone`);
      for (const dv of devices) {
        const pl = sc.places[dv.place];
        if (pl.cls !== 'pie' && pl.cls !== 'ground') continue;
        assert.ok(spot.x + 40 <= pl.x - pl.w / 2 || spot.x - 40 >= pl.x + pl.w / 2, `${scene} ${kx}: clear of ${dv.place}`);
      }
    }
    for (const r of sc.rounds) assert.ok(seen.has('pie|' + r.x * m.V.U), `${scene} ${r.x}: room with the pie alone`);
    assert.ok(SPOTS[scene], `${scene}: where the goblin stands is written down here as foe.test.js has it`);
    for (const [devices, kx, want] of SPOTS[scene]) assert.deepEqual(plain(m.F.spot(G, sc, devices, sc.places, kx)), want, `${scene} ${kx} ${devices.map(t => t.place)}`);
  }
});

/* The spots foe.test.js measures the contact standard at beyond the patrol's (spots): those the full
   sweep (tools/contact-sweep.sh) found hardest. */
const HARD = { battlement: [445, 448, 451, 453, 455, 459, 464, 467, 471, 474, 475, 479], camp: [493, 497, 501, 508, 513, 518] };

/* The plan foe.test.js holds to the contact standard and to its hits, on the code scenes, is the one
   the pack's scenes make: wherever the knight stands on its patrol with every set of devices, and at
   the spots the sweep found hardest and the scene's spot, where the hits are taken, with the devices
   foe.test.js measures there, the pie alone and the pie beside g3. */
test('the scenes from the pack that host a foe: the goblin\'s plan is the code scene\'s, for every weapon and build, wherever the knight stands', () => {
  let plans = 0;
  // the hardest spots are foe.test.js's own
  const foeHard = fs.readFileSync(path.join(__dirname, 'foe.test.js'), 'utf8').match(/^const HARD = (\{.*\});$/m);
  assert.ok(foeHard, 'foe.test.js writes down its hardest spots');
  assert.deepEqual(plain(vm.runInNewContext('(' + foeHard[1] + ')')), HARD);
  for (const [name, pack, opts] of WEAPONS.concat(BUILT)) {
    const p = load('pack', pack, opts), c = load('code', pack, opts);
    for (const scene of FOES) {
      assert.ok(HARD[scene], `${scene}: the hardest spots are written down here`);
      const patrol = spots(c, scene), more = [...new Set(HARD[scene].concat([READ.data.scenes[scene].spot * 5]))].filter(x => !patrol.includes(x));
      for (const [kx, sets] of patrol.map(x => [x, SETS]).concat(more.map(x => [x, SETS.slice(0, 2)]))) for (const devices of sets) {
        const a = planData(planFor(p, scene, kx, devices)), b = planData(planFor(c, scene, kx, devices));
        assert.deepEqual(a, b, `${name}, ${scene}, knight ${kx}, ${devices.map(t => t.place)}`);
        if (b) plans++;
      }
    }
  }
  assert.ok(plans > 50);
});

// ---- The places ----------------------------------------------------------------------------------
// As in tests/web/places.test.js: everything a place may show, as boxes on the grid.

/* The scripts that hold the kinds and the scenes, and the scenes the pack gives compiled from it,
   in a sandbox drawing into a context that grows one box over everything painted until it is read. */
function loadPlaces() {
  let bb = null;
  const grow = (x0, y0, x1, y1) => { bb = bb ? [Math.min(bb[0], x0), Math.min(bb[1], y0), Math.max(bb[2], x1), Math.max(bb[3], y1)] : [x0, y0, x1, y1]; };
  const ctx = new Proxy({}, {
    set() { return true; },
    get(_, k) {
      if (k === 'fillRect') return (x, y, w, h) => grow(x, y, x + w, y + h);
      if (k === 'drawImage') return (cv, x, y, w) => { if (w === undefined) grow(x, y, x + cv.width, y + cv.height); };
      return () => {};
    },
  });
  const quiet = new Proxy({}, { set() { return true; }, get: () => () => {} });
  const box = vm.createContext({ window: {}, console: { info() {}, warn() {} }, document: { createElement: () => ({ width: 0, height: 0, getContext: () => quiet }) } });
  for (const f of PAGE.slice(0, PAGE.indexOf('js/world.js') + 1)) {
    if (box.window.KW) box.KW = box.window.KW;
    vm.runInContext(fs.readFileSync(path.join(WEB, f), 'utf8'), box, { filename: f });
  }
  const KW = box.window.KW, code = Object.assign({}, KW.scenes);
  const st = KW.world.start([MEDIEVAL], true);
  for (const n of GIVEN) { assert.equal(st.scenes[n], 'pack', `${n} is compiled from kw.medieval: ${st.note}`); assert.notEqual(KW.scenes[n], code[n]); }
  KW.draw.setCtx(ctx);
  const take = f => { bb = null; f(); const r = bb; bb = null; return r; };
  return { KW, take, scenes: GIVEN.map(n => [n, KW.scenes[n]]) };
}

const KINDS_AT = { pie: ['pi'], high: ['camera'], ground: ['machine', 'vm', 'box'] };
const TIMES = [0, 250, 900, 1700, 2300, 3100];
function placeBoxes(KW, take, pl) {
  const P = KW.props, out = [];
  const mirror = b => (pl.flip ? [2 * pl.x - b[2], b[1], 2 * pl.x - b[0], b[3]] : b);
  for (const k of KINDS_AT[pl.cls]) {
    let dev = null;
    for (const ok of [true, false]) for (const t of TIMES) for (const part of ['still', 'moving']) {
      const b = take(() => P.KINDS[k].draw(pl.x, pl.y, t, ok, part));
      if (b) dev = dev ? [Math.min(dev[0], b[0]), Math.min(dev[1], b[1]), Math.max(dev[2], b[2]), Math.max(dev[3], b[3])] : b;
    }
    out.push({ what: k, box: mirror(dev) });
    out.push({ what: k + "'s question mark", box: take(() => KW.sprites.mark(pl.x, pl.y - P.KINDS[k].mark, '?')) });
  }
  if (pl.pole) out.push({ what: 'the pole', box: mirror([pl.x + 21, pl.y - 40, pl.x + 34, pl.pole + 1]) });
  return out;
}

test('the scenes from the pack: everything a place may show stands wholly on the 960 by 600 grid', () => {
  const { KW, take, scenes } = loadPlaces(), bad = [];
  for (const [name, sc] of scenes) for (const [p, pl] of Object.entries(sc.places)) {
    for (const { what, box: b } of placeBoxes(KW, take, pl)) if (b[0] < 0 || b[1] < 0 || b[2] > 960 || b[3] > 600) bad.push(`${name} ${p}: ${what} covers ${b.join(', ')}`);
  }
  assert.deepEqual(bad, []);
});

test('the scenes from the pack: no two places draw over each other, but the court\'s accepted owl mark (places.test.js)', () => {
  const { KW, take, scenes } = loadPlaces(), bad = [];
  for (const [name, sc] of scenes) {
    const boxes = Object.entries(sc.places).map(([p, pl]) => [p, placeBoxes(KW, take, pl)]);
    for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
      for (const a of boxes[i][1]) for (const b of boxes[j][1]) {
        if (a.box[0] < b.box[2] && b.box[0] < a.box[2] && a.box[1] < b.box[3] && b.box[1] < a.box[3]) bad.push(`${name}: ${boxes[i][0]} (${a.what}) and ${boxes[j][0]} (${b.what})`);
      }
    }
  }
  assert.deepEqual(bad, ["court: h1 (camera) and h2 (camera's question mark)"]);
});

test('the scenes from the pack: a camera\'s question mark is never higher than y 172, clear of the headline', () => {
  const { KW, scenes } = loadPlaces(), mark = KW.props.KINDS.camera.mark;
  for (const [name, sc] of scenes) for (const [p, pl] of Object.entries(sc.places)) if (pl.cls === 'high') assert.ok(pl.y - mark >= 172, `${name} ${p}: the mark's top at ${pl.y - mark}`);
});

// ---- The acts ------------------------------------------------------------------------------------
// The call records draw a few moments of each state. A scene with an act (the yard's training, the
// smithy's hammer, bellows and quench, the house's bed and screen) changes the knight's pose and
// what it draws from one moment to the next, and the yard's keeps the time of its last blow from
// one frame for the next, so the scenes from the pack that have an act are also run frame by frame
// beside their code scenes, and every frame's calls (over's among them), changes to the pose,
// strike and the knight's move off the spot (s.dx) compared. The target's: every 10 ms for two of
// the yard's 5.6 s training rounds while all is quiet and while the CPU runs hot, and every 50 ms
// for six seconds under attack, where the act rests, and under strain short of memory, the knight
// bloated as it trains, and every 50 ms for the same two rounds while something streams. The
// smithy's: every 10 ms for the whole of the quench's 14.4 s loop at its stop while all is quiet,
// and every 50 ms while something streams, for five of the hammer's 1.4 s blows while updating, at the spot and at x 300, and
// for ten of the bellows' pumps of 200 pi ms while the CPU runs hot, and every 50 ms for six
// seconds with a device down, where no act plays, and under strain short of memory, bloated at the
// bellows.
// The bed's and the screen's: every 10 ms for
// 8.4 s, two of the television's figure's rounds, asleep at night and sick in bed, the television
// on while streaming, and off while all is quiet. The seat's: every 10 ms for 12.8 s, two of the
// court's rounds of talk, the patron's and the knight's turns, while a shell is open and while all
// is quiet; and the knight's pose after the scene's draw too, since the seat sets who talks there.

/* The page's scripts drawing into a context that writes one line per call, with the knight's swing
   written as one line, and the scenes the pack gives compiled from it (from 'pack') or from code. */
function loadDrawn(from) {
  const log = [];
  const ctx = new Proxy({}, {
    set(_, k, v) { log.push(String(k) + ' ' + v); return true; },
    get(_, k) { return (...a) => { log.push([String(k), ...a].join(' ')); }; },
  });
  const box = vm.createContext({ window: {}, document: { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) }, console: { info() {}, warn() {} } });
  for (const f of PAGE) { if (box.window.KW) box.KW = box.window.KW; vm.runInContext(fs.readFileSync(path.join(WEB, f), 'utf8'), box, { filename: f }); }
  const KW = box.window.KW;
  KW.knight.start([], false);
  if (from === 'pack') KW.world.start([MEDIEVAL], true);
  KW.knight.swing = (o, q, dir) => log.push(`swing ${q} ${dir}`);
  KW.devices.draw = () => log.push('devices');
  KW.draw.setCtx(ctx);
  return { KW, log };
}
/* The frame the engine makes for the condition id at t, the knight at kx (the scene's spot when left
   out) and, in a scene with rounds, on its patrol at the first of them (or the stop whose act is
   stop) from time 0, as tests/web/scenes.test.js makes it. */
function frameAt(KW, name, id, t, kx, stop) {
  // mem: Under strain short of memory, the knight bloated as it trains
  const mem = id === 'mem';
  if (mem) id = 'cpu_hot';
  const sc = KW.scenes[name], K = KW.knight, V = KW.view, ST = KW.state, k = ST.CONDITIONS[id];
  const w = k ? { id, lv: k.lv, st: ST.LEVELS[k.level], scene: k.scene, hl: '', sub: '', mem } : ST.IDLE;
  const o = K.pose(id === 'streaming' ? 'idle' : id, t, mem); o.floor = V.HFL; o.helmet = sc.helmet !== false; o.x = kx === undefined ? sc.spot * V.U : kx;
  if (sc.sword === false) o.sword = false;
  const inBed = !!sc.bed && (id === 'night' || id === 'container_unhealthy');
  const free = (id === 'idle' || id === 'disk_full' || id === 'streaming') && !inBed;
  return { w, devices: [], places: sc.places, tv: id === 'streaming', set: sc.tv || null, spot: sc.spot * V.U, kx: o.x, o, here: sc.rounds && free ? { act: stop || sc.rounds[0].act, el: t } : null, inBed,
    helmOff: inBed || o.helmet === false, strike: false };
}
/* The scenes with an act, and the runs each is compared in: [condition, every ms, until ms, kx]. */
const PART = sc => (sc.target ? 'target' : sc.anvil ? 'anvil' : sc.bed || sc.screen ? 'bed' : sc.seat ? 'seat' : null);
const ACTED = GIVEN.filter(n => PART(READ.data.scenes[n]));
const RUNS = {
  target: [['idle', 10, 11200], ['streaming', 50, 11200], ['cpu_hot', 10, 11200], ['attack', 50, 6000], ['mem', 50, 6000]],
  anvil: [['idle', 10, 14400, 650, 'quench'], ['streaming', 50, 14400, 650, 'quench'], ['updating', 10, 7000], ['updating', 10, 7000, 300], ['cpu_hot', 10, 6300], ['device_down', 50, 6000], ['mem', 50, 6000]],
  bed: [['night', 10, 8400], ['container_unhealthy', 10, 8400], ['streaming', 10, 8400], ['idle', 10, 8400]],
  seat: [['ssh_session', 10, 12800], ['idle', 10, 12800]]
};

test('each scene of the pack with an act is checked frame by frame in exactly one of the processes of acts', () => {
  const named = ['world-scenes-acts.test.js', 'world-scenes-acts-house.test.js']
    .flatMap(f => fs.readFileSync(path.join(__dirname, f), 'utf8').match(/WORLD_SCENES_PART = 'acts:([a-z,]+)'/)[1].split(','));
  assert.ok(ACTED.length >= 4, ACTED.join(' '));
  for (const n of ACTED) assert.equal(named.filter(p => p === PART(READ.data.scenes[n])).length, 1, n);
});

/* The acts this process checks: those of the parts WORLD_SCENES_PART names, as acts:target,anvil. */
const ACTS = SPLIT.startsWith('acts:') ? SPLIT.slice(5).split(',') : [];
for (const name of ACTED.filter(n => ACTS.includes(PART(READ.data.scenes[n])))) {
  require('node:test')(`${name} from kw.medieval acts as the code scene does, frame by frame`, () => {
    let frames = 0;
    for (const [id, every, until, kx, stop] of RUNS[PART(READ.data.scenes[name])]) {
      const c = loadDrawn('code'), p = loadDrawn('pack');
      assert.notEqual(c.KW.scenes[name], p.KW.scenes[name]);
      for (let t = 0; t <= until; t += every) {
        const run = m => {
          const s = frameAt(m.KW, name, id, t, kx, stop), before = JSON.stringify(s.o);
          m.log.length = 0;
          if (m.KW.scenes[name].act) m.KW.scenes[name].act(t, s);
          m.log.push('o ' + (JSON.stringify(s.o) === before ? 'unchanged' : JSON.stringify(s.o)), 'strike ' + s.strike, 'dx ' + s.dx);
          m.KW.scenes[name].draw(t, s);
          m.log.push('o after draw ' + JSON.stringify(s.o));
          if (m.KW.scenes[name].over) { m.log.push('over'); m.KW.scenes[name].over(t, s); }
          return m.log.join('\n');
        };
        const a = run(c), b = run(p);
        if (a !== b) {
          const x = a.split('\n'), y = b.split('\n'); let i = 0; while (x[i] === y[i]) i++;
          assert.fail(`${name}, ${id}${kx === undefined ? '' : ' at ' + kx}, t ${t}: call ${i} is ${JSON.stringify(y[i])} from the pack and ${JSON.stringify(x[i])} from code`);
        }
        frames++;
      }
    }
    assert.ok(frames > 1000, frames + ' frames');
  });
}


// ---- The decorations ------------------------------------------------------------------------------
// Format 1.6: each scene's decor places, the layout in use that KW.world.useKeep works out from the
// world's keep, and what a compiled scene draws of it. With nothing placed a scene from the pack
// keys, paints and draws exactly as before, which tests/web/scenes.test.js holds against the code
// scenes call for call; these tests hold that it does so again with dc=none and inside
// withoutDecor, and that what is placed is drawn as pack.js's drawDecoration draws it, where its
// place puts it, and nowhere else.

/* The decor places of the seven scenes. What stands behind each is decor-places.test.js's. */
const DECOR = {
  battlement: { decor1: { kind: 'floor', x: 80, y: 464, w: 64, h: 48 } },
  camp: { decor1: { kind: 'hang', x: 54, y: 330, w: 64, h: 80 }, decor2: { kind: 'hang', x: 872, y: 420, w: 64, h: 64 } },
  yard: { decor1: { kind: 'hang', x: 126, y: 200, w: 64, h: 80 }, decor2: { kind: 'hang', x: 726, y: 194, w: 56, h: 96 } },
  cellar: { decor1: { kind: 'hang', x: 700, y: 168, w: 64, h: 80 }, decor2: { kind: 'surface', x: 402, y: 260, w: 48, h: 56 } },
  smithy: { decor1: { kind: 'hang', x: 536, y: 168, w: 64, h: 80 } },
  house: { decor1: { kind: 'hang', x: 140, y: 194, w: 48, h: 48 },
    ...Object.fromEntries([[699, 152], [738, 152], [777, 152], [706, 260], [742, 260], [778, 260]].map(([x, y], i) => ['trophy' + (i + 1), { kind: 'trophy', x, y, w: 32, h: 40 }])) },
  court: { decor1: { kind: 'hang', x: 227, y: 352, w: 64, h: 80 }, decor2: { kind: 'hang', x: 75, y: 349, w: 64, h: 80 } },
  // the tavern, a scene that is bought (format 1.11)
  tavern: { decor1: { kind: 'hang', x: 596, y: 192, w: 64, h: 80 }, decor2: { kind: 'hang', x: 362, y: 192, w: 64, h: 80 }, decor3: { kind: 'surface', x: 650, y: 424, w: 48, h: 56 } }
};
/* And the seasons' lent places (format 1.10), after each scene's decoration places, six of them still. */
const lent = (kind, x, y, w, h, still) => Object.assign({ kind, x, y, w, h, lent: true }, still ? { still: true } : {});
Object.assign(DECOR.battlement, { season1: lent('hang', 160, 417, 64, 72, true), season2: lent('surface', 880, 464, 48, 48) });
Object.assign(DECOR.camp, { season1: lent('hang', 200, 386, 64, 84, true), season2: lent('hang', 734, 408, 48, 46, true) });
Object.assign(DECOR.yard, { season1: lent('hang', 238, 318, 72, 88, true) });
Object.assign(DECOR.cellar, { season1: lent('hang', 797, 168, 64, 72, true) });
Object.assign(DECOR.smithy, { season1: lent('hang', 848, 168, 64, 72) });
Object.assign(DECOR.house, { season1: lent('floor', 899, 548, 96, 34), season2: lent('hang', 890, 322, 136, 54), season3: lent('surface', 336, 316, 48, 48) });
Object.assign(DECOR.court, { season1: lent('hang', 920, 190, 72, 88, true) });
Object.assign(DECOR.tavern, { season1: lent('hang', 72, 214, 64, 84, true), season2: lent('surface', 252, 318, 48, 48) });
const M = d => 'kw.medieval/' + d;
/* The world's default layout, one item in each quiet scene, and the full set the shot sheet places. */
const DEFAULT = { battlement: { decor1: M('lantern') }, camp: { decor1: M('horn') }, yard: { decor1: M('banner') }, house: { decor1: M('shield') }, smithy: { decor1: M('herbs') } };
const FULL = { battlement: { decor1: M('cask') }, camp: { decor1: M('horn'), decor2: M('shield') }, yard: { decor1: M('banner'), decor2: M('hanging') }, house: { decor1: M('shield') },
  smithy: { decor1: M('herbs') }, cellar: { decor1: M('lantern'), decor2: M('candle') }, court: { decor1: M('hanging'), decor2: M('banner') } };
/* What the layout says of the trophies with none earned, of a world with places for them and of one
   without (trophies.test.js holds the rest). */
const TROPHIES = { scene: 'house', hung: {}, stores: [] }, NO_WALL = { scene: null, hung: {}, stores: [] };
const OWNED = ['banner', 'shield', 'horn', 'lantern', 'herbs', 'candle', 'cask', 'hanging'].map(M);
/* Another pack of format 1.6, giving one decoration and no world. */
const URN = JSON.stringify({ kwpack: 1, pack: { id: 'kw.example', version: '1.0.0', name: 'Example', licence: 'CC BY-SA 4.0', format: [1, 6], provides: ['decorations'],
  decorations: { urn: { name: 'Urn', fits: ['floor', 'surface'], box: [20, 30], shapes: [{ k: 'rect', p: [-10, 0], w: 20, h: 30, fill: '@base.k' }] } } } });
/* The medieval pack as format 1.5 had it: no decorations, no decor places and no keep, and none of
   1.7's and 1.8's parts, the currency, the tallies and their drawing. */
function before16() {
  const env = JSON.parse(MEDIEVAL), p = off(env.pack);
  p.format = [1, 5]; delete p.decorations; delete p.palettes.decor; p.provides = p.provides.filter(k => k !== 'decorations');
  for (const w of Object.values(p.words)) delete w.currency;
  for (const x of Object.values(p.props)) delete x.tally;
  for (const sc of Object.values(p.scenes)) { delete sc.decor; delete sc.realm; }
  for (const w of Object.values(p.worlds)) delete w.keep;
  return JSON.stringify(env);
}

/* The page's scripts drawing into a context that writes one line per call, as loadDrawn's, with the
   world started from the texts packs (the shipped pack when left out) and the console's warnings.
   calls(fn) gives the calls fn makes, one a line. */
function loadDecor(packs) {
  const log = [], warned = [];
  const ctx = new Proxy({}, {
    set(_, k, v) { log.push(String(k) + ' ' + v); return true; },
    get(_, k) { return (...a) => { log.push([String(k), ...a].join(' ')); }; },
  });
  const box = vm.createContext({ window: {}, document: { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) }, console: { info() {}, warn: l => warned.push(l) } });
  for (const f of PAGE) { if (box.window.KW) box.KW = box.window.KW; vm.runInContext(fs.readFileSync(path.join(WEB, f), 'utf8'), box, { filename: f }); }
  const KW = box.window.KW;
  KW.knight.start([], false);
  KW.world.start(packs || [MEDIEVAL], true);
  KW.knight.swing = (o, q, dir) => log.push(`swing ${q} ${dir}`);
  KW.devices.draw = () => log.push('devices');
  KW.draw.setCtx(ctx);
  // the lines of the start, the knight's among them, are not these tests'
  warned.length = 0;
  const calls = fn => { log.length = 0; fn(); return log.join('\n'); };
  return { KW, W: KW.world, log, warned, calls };
}
/* What a scene gives the engine in the condition id at t: its key, its backdrop painted whole and a
   still layer at a time, its frame and its cost. Each is asked for twice and the second kept, since
   the first call of a glow or a stamp makes the canvas it keeps. */
function sceneOut(m, name, id, t) {
  const sc = m.KW.scenes[name], s = frameAt(m.KW, name, id, t);
  const twice = fn => { m.calls(fn); return m.calls(fn); };
  const out = { key: sc.key(s), paint: twice(() => sc.paint(s)), draw: twice(() => sc.draw(t, s)), cost: sc.cost };
  out.layers = Array.from({ length: sc.stillLayers }, (_, i) => twice(() => sc.paintLayer(s, i)));
  return out;
}
const RUNS_DECOR = [['idle', 0], ['idle', 650], ['night', 2300], ['streaming', 1300]];
const label = (n, id, t) => n + ', ' + id + ' at ' + t;

test('the pack\'s decor places are the ones listed here, and its world owns the eight items, one placed in each quiet scene by default', () => {
  assert.deepEqual(plain(Object.fromEntries(GIVEN.concat(BOUGHT).map(n => [n, READ.data.scenes[n].decor]))), DECOR);
  assert.deepEqual(plain(READ.data.worlds['world.medieval'].keep), {
    free: ['banner', 'shield', 'horn', 'lantern', 'herbs', 'candle', 'cask', 'hanging'],
    layout: { battlement: { decor1: 'lantern' }, camp: { decor1: 'horn' }, yard: { decor1: 'banner' }, house: { decor1: 'shield' }, smithy: { decor1: 'herbs' } } });
  assert.equal(READ.decorations.hanging.name, 'Wall hanging');
  const m = loadDecor();
  // the compiled scenes give their places, frozen; a code scene, an unknown name and a scene of
  // kw.medieval by its long name give none
  for (const n of GIVEN.concat(BOUGHT)) { assert.deepEqual(plain(m.W.decorPlaces(n)), DECOR[n], n); assert.ok(Object.isFrozen(m.W.decorPlaces(n)), n); }
  for (const n of ['kw.medieval/camp', 'nowhere', null]) assert.equal(m.W.decorPlaces(n), null, String(n));
  assert.equal(loadDecor([]).W.decorPlaces('camp'), null);
  assert.equal(loadDecor([before16()]).W.decorPlaces('camp'), null);
  // the compiled decoration a long name names, which the Decorate page draws and names; none for a
  // name no pack the page has loaded gives, a short name, or a pack before 1.6
  assert.deepEqual([m.W.decorationOf(M('hanging')).name, plain(m.W.decorationOf(M('lantern')).box)], ['Wall hanging', [28, 48]]);
  for (const n of [M('urn'), 'kw.example/urn', 'horn', null]) assert.equal(m.W.decorationOf(n), null, String(n));
  assert.equal(loadDecor([before16()]).W.decorationOf(M('horn')), null);
  // nothing is placed until a layout is put in use, and then, with no keep, the default
  assert.equal(m.W.keep, null);
  assert.equal(m.W.useKeep('medieval', null, false), true);
  assert.deepEqual(plain(m.W.keep), { world: 'medieval', free: OWNED, placed: DEFAULT, knight: [], stores: [M('candle'), M('cask'), M('hanging')], ignored: [], trophies: TROPHIES });
  // the same layout again is no change
  assert.equal(m.W.useKeep('medieval', null, false), false);
  assert.equal(m.W.useKeep('medieval', { placed: {}, away: [] }, false), false);
});

test('with nothing placed a scene from the pack keys, paints, draws and costs as before a layout was put in use: under dc=none, and inside withoutDecor', () => {
  const m = loadDecor(), before = {};
  for (const n of GIVEN) for (const [id, t] of RUNS_DECOR) before[label(n, id, t)] = sceneOut(m, n, id, t);
  m.W.useKeep('medieval', null, false);
  let differs = 0;
  for (const n of GIVEN) for (const [id, t] of RUNS_DECOR) {
    if (JSON.stringify(sceneOut(m, n, id, t)) !== JSON.stringify(before[label(n, id, t)])) differs++;
    assert.deepEqual(m.W.withoutDecor(() => sceneOut(m, n, id, t)), before[label(n, id, t)], label(n, id, t) + ', inside withoutDecor');
  }
  // the default layout changes the five quiet scenes, in every run, and nothing else
  assert.equal(differs, 5 * RUNS_DECOR.length);
  assert.equal(m.W.useKeep('medieval', { placed: {} }, true), true);
  assert.deepEqual(plain(m.W.keep), { world: 'medieval', free: OWNED, placed: {}, knight: [], stores: OWNED, ignored: [], trophies: TROPHIES });
  for (const n of GIVEN) for (const [id, t] of RUNS_DECOR) assert.deepEqual(sceneOut(m, n, id, t), before[label(n, id, t)], label(n, id, t) + ', under dc=none');
  // withoutDecor gives what fn gives, and puts the layout back even when fn throws
  m.W.useKeep('medieval', null, false);
  assert.equal(m.W.withoutDecor(() => 7), 7);
  assert.throws(() => m.W.withoutDecor(() => { throw new Error('boom'); }), /boom/);
  assert.match(m.KW.scenes.camp.key(frameAt(m.KW, 'camp', 'idle', 0)), /\|d:decor1=kw\.medieval\/horn$/);
});

test('a placed decoration is drawn where its place puts it: its still part after the scene\'s still layers, its moving part before the scene\'s moving layers', () => {
  const m = loadDecor(), lib = m.KW.pack, P = m.KW.draw, R = lib.read(MEDIEVAL, { allowUnsigned: true }), bare = {};
  for (const n of GIVEN) for (const [id, t] of RUNS_DECOR) bare[label(n, id, t)] = sceneOut(m, n, id, t);
  // the full set, as the shot sheet places it: every place full, a decoration in two scenes
  assert.equal(m.W.useKeep('medieval', { placed: FULL }, true), true);
  assert.deepEqual(plain(m.W.keep).placed, FULL);
  assert.deepEqual(plain(m.W.keep).ignored, []);
  for (const n of GIVEN) for (const [id, t] of RUNS_DECOR) {
    const was = bare[label(n, id, t)], now = sceneOut(m, n, id, t), places = Object.keys(FULL[n]), L = label(n, id, t);
    const dec = p => R.decorations[FULL[n][p].slice(M('').length)], at = p => lib.decorOrigin(dec(p), DECOR[n][p]);
    const part = (k, tt) => places.map(p => m.calls(() => lib.drawDecoration(dec(p), k, at(p)[0], at(p)[1], tt, P))).filter(Boolean).join('\n');
    const still = part('still', 0), moving = part('moving', t / 1000);
    assert.ok(still.length > 0, L);
    assert.equal(now.key, was.key + '|d:' + places.map(p => p + '=' + FULL[n][p]).join(','), L);
    assert.equal(now.paint, [was.paint, still].filter(Boolean).join('\n'), L);
    assert.deepEqual(now.layers.slice(0, -1), was.layers.slice(0, -1), L);
    assert.equal(now.layers[now.layers.length - 1], [was.layers[was.layers.length - 1], still].filter(Boolean).join('\n'), L);
    assert.equal(now.draw, [moving, was.draw].filter(Boolean).join('\n'), L);
    assert.equal(now.cost, was.cost + places.reduce((a, p) => a + dec(p).movingCost, 0), L);
  }
  // the lantern and the candle move in the cellar, each on its clock, in seconds
  const s = frameAt(m.KW, 'cellar', 'idle', 0);
  assert.notEqual(m.calls(() => m.KW.scenes.cellar.draw(0, s)), m.calls(() => m.KW.scenes.cellar.draw(350, s)));
  // the battlement's own frame costs 171 and the great banner's cloth 879, counted whether owned or not
  assert.deepEqual([m.KW.scenes.cellar.cost, m.KW.scenes.battlement.cost], [120 + 67 + 33, 171 + 879]);
  // a hang place puts the box's top middle on its nail, any other its bottom middle on the place's foot
  assert.deepEqual(plain(lib.decorOrigin(R.decorations.lantern, DECOR.cellar.decor1)), [700, 168]);
  assert.deepEqual(plain(lib.decorOrigin(R.decorations.candle, DECOR.cellar.decor2)), [402, 260 - 40]);
});

test('the layout: the owner\'s placements first, each item once, then the world\'s default in each place left empty, but what was put away', () => {
  const m = loadDecor();
  // an invented household's keep: the lantern moved to the camp, the wall hanging in the yard and
  // the house's shield put away
  const entry = { placed: { camp: { decor2: M('lantern') }, yard: { decor2: M('hanging') } }, away: [M('shield')] };
  assert.equal(m.W.useKeep('medieval', entry, false), true);
  assert.deepEqual(plain(m.W.keep), { world: 'medieval', free: OWNED,
    placed: { camp: { decor2: M('lantern'), decor1: M('horn') }, yard: { decor2: M('hanging'), decor1: M('banner') }, smithy: { decor1: M('herbs') } },
    knight: [], stores: [M('shield'), M('candle'), M('cask')], ignored: [], trophies: TROPHIES });
  // each scene keys its places in the order it gives them
  assert.match(m.KW.scenes.camp.key(frameAt(m.KW, 'camp', 'idle', 0)), /\|d:decor1=kw\.medieval\/horn,decor2=kw\.medieval\/lantern$/);
  assert.doesNotMatch(m.KW.scenes.battlement.key(frameAt(m.KW, 'battlement', 'idle', 0)), /\|d:/);
  // the owner's item in a default's place takes it, and the default stays in the stores; an item the
  // owner placed is not placed again by the default
  m.W.useKeep('medieval', { placed: { house: { decor1: M('herbs') } } }, false);
  assert.deepEqual(plain(m.W.keep).placed, { house: { decor1: M('herbs') }, battlement: { decor1: M('lantern') }, camp: { decor1: M('horn') }, yard: { decor1: M('banner') } });
  assert.deepEqual(plain(m.W.keep).stores, [M('shield'), M('candle'), M('cask'), M('hanging')]);
  // a world no pack the page has loaded gives is the base world, with no entry of its own
  m.W.useKeep('kw.gone/world.lost', entry, false);
  assert.deepEqual(plain(m.W.keep), { world: 'medieval', free: OWNED, placed: DEFAULT, knight: [], stores: [M('candle'), M('cask'), M('hanging')], ignored: [], trophies: TROPHIES });
});

test('an entry the layout cannot use is left out with its reason, and the rest placed', () => {
  const m = loadDecor([MEDIEVAL, URN]);
  const entry = { placed: {
    nowhere: { decor1: M('horn') },
    'kw.medieval/camp': { decor2: M('horn') },
    court: { decor9: M('horn'), decor1: M('urn'), decor2: 'kw.gone/urn' },
    cellar: { decor2: 'kw.example/urn' },
    house: { decor1: M('hanging') },
    battlement: { decor1: M('horn') },
    yard: { decor2: M('lantern') },
    camp: { decor2: M('lantern') }
  } };
  m.W.useKeep('medieval', entry, false);
  const k = plain(m.W.keep);
  assert.deepEqual(k.ignored, [
    { scene: 'nowhere', place: 'decor1', decoration: M('horn'), reason: 'no such scene' },
    { scene: 'kw.medieval/camp', place: 'decor2', decoration: M('horn'), reason: 'no such scene' },
    { scene: 'court', place: 'decor9', decoration: M('horn'), reason: 'the scene has no such place' },
    { scene: 'court', place: 'decor1', decoration: M('urn'), reason: 'no pack the page has loaded gives it' },
    { scene: 'court', place: 'decor2', decoration: 'kw.gone/urn', reason: 'no pack the page has loaded gives it' },
    { scene: 'cellar', place: 'decor2', decoration: 'kw.example/urn', reason: 'the world does not own it' },
    { scene: 'house', place: 'decor1', decoration: M('hanging'), reason: 'it does not fit the place' },
    { scene: 'battlement', place: 'decor1', decoration: M('horn'), reason: 'it does not fit the place' },
    { scene: 'camp', place: 'decor2', decoration: M('lantern'), reason: 'it is placed already' }]);
  // the lantern went to the yard, so the battlement's default does not bring it back
  assert.deepEqual(k.placed, { yard: { decor2: M('lantern'), decor1: M('banner') }, camp: { decor1: M('horn') }, house: { decor1: M('shield') }, smithy: { decor1: M('herbs') } });
  // under dc= the same holds, but a decoration may go in more than one place and no default is laid
  m.W.useKeep('medieval', entry, true);
  assert.deepEqual(plain(m.W.keep).placed, { yard: { decor2: M('lantern') }, camp: { decor2: M('lantern') } });
  assert.deepEqual(plain(m.W.keep).ignored.map(x => x.reason), k.ignored.slice(0, -1).map(x => x.reason));
  // a pack before format 1.6, and the scenes from code with the pack refused: nothing is placed, and
  // nothing owned
  for (const texts of [[before16()], []]) {
    const o = loadDecor(texts);
    assert.equal(o.W.useKeep('medieval', { placed: { camp: { decor2: M('lantern') } } }, false), false);
    assert.deepEqual(plain(o.W.keep), { world: 'medieval', free: [], placed: {}, knight: [], stores: [], ignored: [{ scene: 'camp', place: 'decor2', decoration: M('lantern'), reason: 'the scene has no such place' }], trophies: NO_WALL });
  }
});

test('a decoration that throws while drawing is not drawn again in any scene until the world starts again, and says so once; its scene stays the pack\'s', () => {
  const m = loadDecor(), lib = m.KW.pack, draw = lib.drawDecoration;
  m.W.useKeep('medieval', { placed: { battlement: { decor1: M('lantern') }, cellar: { decor1: M('lantern'), decor2: M('candle') } } }, true);
  assert.equal(plain(m.W.keep).placed.battlement.decor1, M('lantern'));
  let tries = 0;
  lib.drawDecoration = (dec, part, x, y, t, P) => { if (dec.name === 'Lantern') { tries++; P.alpha(0.5); throw new Error('boom'); } return draw(dec, part, x, y, t, P); };
  const changes = m.W.changes, s = frameAt(m.KW, 'battlement', 'idle', 0), c = frameAt(m.KW, 'cellar', 'idle', 0);
  const first = m.calls(() => m.KW.scenes.battlement.draw(650, s));
  assert.equal(tries, 1);
  // the context's alpha is put back, and the scene's own moving layers drawn after it
  assert.match(first, /^globalAlpha 0\.5\nglobalAlpha 1\n/);
  assert.equal(m.W.changes, changes + 1);
  const line = 'knightwatcher: the decoration kw.medieval/lantern is not drawn: it threw while drawing: boom';
  assert.deepEqual(m.warned, [line]);
  assert.equal(m.W.status.note, line);
  assert.deepEqual(plain(m.W.status.faults), [{ scene: 'battlement', decoration: M('lantern'), reason: 'the decoration kw.medieval/lantern threw while drawing: boom', step: 'decor' }]);
  assert.equal(m.W.status.scenes.battlement, 'pack');
  // from then on it is drawn nowhere, and costs nothing; the candle beside it is drawn
  m.KW.scenes.battlement.paint(s); m.KW.scenes.cellar.paint(c); m.KW.scenes.cellar.draw(650, c);
  assert.equal(tries, 1);
  assert.deepEqual([m.KW.scenes.battlement.cost, m.KW.scenes.cellar.cost], [171 + 879, 120 + 33]);
  assert.notEqual(m.calls(() => m.KW.scenes.cellar.draw(0, c)), m.calls(() => m.KW.scenes.cellar.draw(350, c)));
  assert.deepEqual(m.warned, [line]);
  assert.equal(m.W.status.faults.length, 1);
  // the world started again draws it again, once a layout is put in use
  m.W.start([MEDIEVAL], true);
  assert.equal(m.W.keep, null);
  assert.equal(m.W.useKeep('medieval', { placed: { battlement: { decor1: M('lantern') } } }, true), true);
  lib.drawDecoration = draw;
  assert.notEqual(m.calls(() => m.KW.scenes.battlement.draw(0, s)), m.W.withoutDecor(() => m.calls(() => m.KW.scenes.battlement.draw(0, s))));
});

// ---- What format 1.9 adds to a scene: the trophy places, the stages and the lectern ------------------

const FIGURES = met => Object.assign({ total: '12,480', rate: '+24/h' }, met === undefined ? {} : { met });

test('with no trophy earned and no bestiary in the state every scene keys, paints, draws and costs as the same pack without creatures, trophies and lectern does', () => {
  // the shipped pack with its upgrades of 1.11 taken off, which before19 takes off too: what nothing
  // owned draws is world-upgrades.test.js's and scenes.test.js's
  const now = loadDecor([JSON.stringify((env => (off11(env.pack), env))(JSON.parse(MEDIEVAL)))]), was = loadDecor([before19(MEDIEVAL)]);
  for (const r of [null, FIGURES()]) {
    for (const m of [now, was]) { m.W.useRealm(r); m.W.useKeep('medieval', null, false); }
    for (const n of GIVEN) for (const [id, t] of RUNS_DECOR.concat([['disk_full', 900], ['wan_down', 900]])) assert.deepEqual(sceneOut(now, n, id, t), sceneOut(was, n, id, t), label(n, id, t) + (r ? ', realm on' : ''));
  }
});

test('the lectern is in the house\'s key and paint while the realm is on and a bestiary is given, its book by the number met, under the tally and no part of a frame', () => {
  const m = loadDecor(), sc = m.KW.scenes.house, f = frameAt(m.KW, 'house', 'idle', 0), out = () => sceneOut(m, 'house', 'idle', 0);
  const bare = out();
  assert.deepEqual(plain(sc.lectern), [796, 498, 54, 100]);
  assert.equal(m.W.useRealm(FIGURES()), true);
  const board = out();
  assert.doesNotMatch(board.key, /\|b:/);
  const seen = new Set(), books = new Set();
  for (let n = 0; n <= 6; n++) {
    assert.equal(m.W.useRealm(FIGURES(n)), true, n + ' met');
    assert.equal(m.W.useRealm(FIGURES(n)), false, n + ' met, said again');
    assert.deepEqual([m.W.realm.met, m.W.realm.shown.total], [n, '12,480']);
    const now = out();
    // the key gains the number met, beside the board's own part, and the frame nothing
    assert.equal(now.key, board.key.replace(/(\|r:)/, '|b:' + n + ':kw.medieval/props.medieval$1'));
    assert.deepEqual([now.draw, now.cost], [bare.draw, bare.cost]);
    // painted after the scene's still layers and before the board
    const tally = board.paint.slice(bare.paint.length);
    assert.ok(now.paint.startsWith(bare.paint) && now.paint.endsWith(tally) && now.paint.length > board.paint.length, n + ' met');
    assert.deepEqual(now.layers.slice(0, -1), bare.layers.slice(0, -1));
    assert.equal(now.layers.join('').length - board.layers.join('').length, now.paint.length - board.paint.length);
    seen.add(now.key); books.add(now.paint);
  }
  assert.deepEqual([seen.size, books.size], [7, 7]);
  // more than the book holds is the full book; what is no number, and a realm that is off, is no lectern
  m.W.useRealm(FIGURES(9));
  assert.equal(m.W.realm.met, 6);
  for (const bad of ['3', -1, 2.5, null]) { m.W.useRealm(FIGURES(bad)); assert.equal(m.W.realm.met, null); assert.doesNotMatch(sc.key(f), /\|b:/); }
  m.W.useRealm(FIGURES(4));
  assert.equal(m.W.useRealm(Object.assign({ on: false }, FIGURES(4))), true);
  assert.deepEqual(out(), bare);
  assert.equal(m.W.realm, null);
  // no other scene has one
  m.W.useRealm(FIGURES(4));
  for (const n of GIVEN) if (n !== 'house') { assert.equal(m.KW.scenes[n].lectern, undefined, n); assert.doesNotMatch(m.KW.scenes[n].key(frameAt(m.KW, n, 'idle', 0)), /\|b:/, n); }
});

test('a lectern that throws while drawing is not drawn again, says so once, and the house stays the pack\'s with its tally', () => {
  const m = loadDecor(), sc = m.KW.scenes.house, f = frameAt(m.KW, 'house', 'idle', 0), twice = fn => { m.calls(fn); return m.calls(fn); };
  m.W.useRealm(FIGURES());
  const board = twice(() => sc.paint(f)), draw = m.KW.draw.rrect;
  m.W.useRealm(FIGURES(3));
  // the first shape of the stand, 7 in from the left of the lectern's box and 10 above its foot
  let tries = 0;
  m.KW.draw.rrect = (...a) => { if (a[0] === 803 && a[1] === 588) { tries++; throw new Error('no wood'); } return draw(...a); };
  const changes = m.W.changes;
  // the context's alpha is put back, and the rest painted as without a lectern
  assert.equal(m.calls(() => sc.paint(f)).replace('\nglobalAlpha 1', ''), board.replace('\nglobalAlpha 1', ''));
  assert.equal(m.calls(() => sc.paint(f)), board);
  m.KW.draw.rrect = draw;
  assert.equal(tries, 1);
  assert.equal(m.W.changes, changes + 1);
  assert.deepEqual(plain(m.warned), ['knightwatcher: the lectern is not drawn: it threw while drawing: no wood']);
  assert.deepEqual(plain(m.W.status.faults), [{ scene: 'house', reason: 'the lectern threw while drawing: no wood', step: 'lectern' }]);
  assert.equal(m.W.status.scenes.house, 'pack');
  // the world started again draws it again
  m.W.start([MEDIEVAL], true); m.W.useRealm(FIGURES(3));
  assert.notEqual(twice(() => m.KW.scenes.house.paint(f)), board);
});
