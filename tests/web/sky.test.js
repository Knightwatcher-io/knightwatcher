// Tests for the sky, web/js/sky.js: the phase and the arcs from the sun times and the clock, the
// crossfades as functions of the clock, the slow state and wxa=, the flash, the code's copy of the
// medieval world's sky set against the pack's, and the frame budget: every scene of the medieval
// world in every phase, weather state and wind, from code and from kw.medieval, drawn by the
// engine and measured as the mock-up's meter measured it, under 16 000 fills, 24 glows and 256 blits
// in a frame (docs/worlds.md, Costs and limits). Run with: node --test 'tests/web/**/*.test.js'
//
// The frame budget runs in a process of its own, tests/web/sky-budget.test.js, which sets
// SKY_PART=budget; this file on its own runs every other test here.
'use strict';
const PART = process.env.SKY_PART || '';
const test = PART ? () => {} : require('node:test');
const budgetTest = PART === 'budget' ? require('node:test') : () => {};
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const WEB = path.join(__dirname, '../../web');
const S = require('../../web/js/sky.js');
const MIN = 60000, H = 60 * MIN;
const plain = v => JSON.parse(JSON.stringify(v));

/* A week of days, each [rise, set] in ms, from a rise and a set on the first day, UTC. */
const day0 = Date.UTC(2026, 11, 3);
const week = (rise, set, n) => Array.from({ length: n || 8 }, (_, i) => [day0 + (i - 1) * 24 * H + rise, day0 + (i - 1) * 24 * H + set]);
const LONDON = week(7 * H + 47 * MIN, 15 * H + 53 * MIN);
const RISE = day0 + 7 * H + 47 * MIN, SET = day0 + 15 * H + 53 * MIN;

// ---- The phase, the arcs and the crossfades ----------------------------------------------------------

test('the phase: dawn and dusk the 30 minutes either side of a rise and a set, to the second, day after a rise and night after a set', () => {
  const ev = S.events(LONDON), at = t => S.phaseAt(ev, t).phase, s = 1000;
  assert.deepEqual([at(RISE - 30 * MIN - s), at(RISE - 30 * MIN), at(RISE), at(RISE + 30 * MIN), at(RISE + 30 * MIN + s)], ['night', 'dawn', 'dawn', 'dawn', 'day']);
  assert.deepEqual([at(SET - 30 * MIN - s), at(SET - 30 * MIN), at(SET), at(SET + 30 * MIN), at(SET + 30 * MIN + s)], ['day', 'dusk', 'dusk', 'dusk', 'night']);
  assert.deepEqual([at(day0 + 12 * H), at(day0 + 22 * H), at(day0 + 2 * H)], ['day', 'night', 'night']);
  // usable only with an event at or before the clock and one after it
  assert.deepEqual(S.phaseAt(ev, LONDON[0][0] - 1), { phase: 'night', usable: false });
  assert.deepEqual(S.phaseAt(ev, LONDON[7][1]), { phase: 'night', usable: false });
  assert.deepEqual(S.phaseAt(ev, LONDON[7][1] - 1).usable, true);
});

test('the sun\'s arc: its fraction of the day from the rise to the set, shown from -0.07 to 1.07, and the moon\'s from the last set to the next rise, across midnight', () => {
  const f = t => S.sunFraction(LONDON, t), len = SET - RISE;
  assert.deepEqual([f(RISE), f(SET), f(RISE + len / 2)], [0, 1, 0.5]);
  assert.equal(f(RISE - 0.07 * len), -0.07);
  assert.equal(f(RISE - 0.071 * len), null, 'down before -0.07');
  assert.equal(f(SET + 0.071 * len), null, 'down after 1.07');
  const ev = S.events(LONDON), night = RISE + 24 * H - SET;
  // at 02:00 on the 4th, from the set on the 3rd to the rise on the 4th
  const two = day0 + 26 * H;
  assert.equal(S.moonFraction(ev, two), (two - SET) / night);
  assert.equal(S.moonFraction(ev, SET), 0);
  assert.equal(S.moonFraction(ev, SET + night * 1.05), 1.05);
  assert.equal(S.moonFraction(ev, SET + night * 1.06), null, 'gone past 1.05');
  assert.equal(S.moonFraction(S.events([[RISE, SET]]), SET - 1), null, 'no set before the clock');
  // the moon's phase from the date: near new on 9 December 2026, near full on 24 December
  assert.ok(S.moonPhase('2026-12-09') < 0.03 || S.moonPhase('2026-12-09') > 0.97, String(S.moonPhase('2026-12-09')));
  assert.ok(Math.abs(S.moonPhase('2026-12-24') - 0.5) < 0.04, String(S.moonPhase('2026-12-24')));
});

test('polar nights and days: a day with no rise or set gives no event, and the phase stays where the last event left it', () => {
  // a polar night: three days without sun, between a set and a rise
  const polar = [[day0 - 24 * H + 11 * H, day0 - 24 * H + 12 * H], [null, null], [null, null], [null, null], [day0 + 3 * 24 * H + 11 * H, day0 + 3 * 24 * H + 12 * H]];
  const ev = S.events(polar);
  assert.equal(ev.length, 4);
  assert.deepEqual(S.phaseAt(ev, day0 + 36 * H), { phase: 'night', usable: true });
  assert.equal(S.sunFraction(polar, day0 + 36 * H), null);
  // a midnight sun: risen two days ago, setting in two days, so day the whole time, the sun on one
  // long arc
  const sun = [[day0 - 2 * 24 * H, day0 + 2 * 24 * H]], ev2 = S.events(sun);
  assert.deepEqual(S.phaseAt(ev2, day0), { phase: 'day', usable: true });
  assert.equal(S.sunFraction(sun, day0), 0.5);
  // nothing at all: night
  assert.deepEqual(S.phaseAt(S.events([]), day0), { phase: 'night', usable: false });
  assert.deepEqual(S.phaseAt(S.events([[null, null]]), day0), { phase: 'night', usable: false });
});

test('a phase\'s crossfade is a function of the clock: the new phase comes in over slow.fade from its boundary', () => {
  const ev = S.events(LONDON), fade = S.MEDIEVAL.slow.fade * MIN, b = RISE - 30 * MIN;
  assert.deepEqual(S.phaseFade(ev, b - 1, fade), { phase: 'night', usable: true, from: null, q: 1 });
  assert.deepEqual(S.phaseFade(ev, b, fade), { phase: 'dawn', usable: true, from: 'night', q: 0 });
  assert.deepEqual(S.phaseFade(ev, b + fade / 2, fade), { phase: 'dawn', usable: true, from: 'night', q: 0.5 });
  assert.deepEqual(S.phaseFade(ev, b + fade, fade), { phase: 'dawn', usable: true, from: null, q: 1 });
  // into day, into dusk and back into night, each from its own boundary
  assert.equal(S.phaseFade(ev, RISE + 30 * MIN + 1 + fade / 4, fade).from, 'dawn');
  assert.equal(S.phaseFade(ev, SET - 30 * MIN + fade / 4, fade).from, 'day');
  assert.equal(S.phaseFade(ev, SET + 30 * MIN + 1 + fade / 4, fade).from, 'dusk');
  // with no usable times, night and no fade
  assert.deepEqual(S.phaseFade(S.events([]), day0, fade), { phase: 'night', usable: false, from: null, q: 1 });
});

// ---- The slow state -------------------------------------------------------------------------------------

test('the slow state: steady at the weather now, then snow building and melting, the ground wetting and drying, the rainbow after rain, and wxa= as if the change had happened', () => {
  const W = S.complete(S.MEDIEVAL);
  assert.deepEqual(plain(S.steady(W, 'snow')), { sd: 1, wet: 0, since: null });
  assert.deepEqual(plain(S.steady(W, 'rain')), { sd: 0, wet: 1, since: null });
  // an hour of snow lays it in full, two hours of clear melt it
  assert.equal(S.advance(W, S.steady(W, 'cloud'), 'snow', 30 * MIN).sd, 0.5);
  assert.equal(S.advance(W, S.steady(W, 'snow'), 'clear', 60 * MIN).sd, 0.5);
  // ten minutes of rain wet the ground, forty-five dry it
  assert.equal(S.advance(W, S.steady(W, 'clear'), 'rain', 5 * MIN).wet, 0.5);
  assert.ok(Math.abs(S.advance(W, S.steady(W, 'rain'), 'clear', 15 * MIN).wet - 2 / 3) < 1e-12);
  // wxa=rain:5 with clear now: the ground five minutes into drying, the rainbow at eight tenths by day
  const a = S.after(W, 'rain', 'clear', 5);
  assert.ok(Math.abs(a.wet - (1 - 5 / 45)) < 1e-12);
  assert.equal(a.since, 5 * MIN);
  assert.deepEqual(['day', 'dawn', 'dusk', 'night'].map(p => S.rainbow(W, p, 'clear', a.since)), [0.8, 0.8, 0.8, 0]);
  assert.equal(S.rainbow(W, 'day', 'overcast', a.since), 0, 'only in clear or broken cloud');
  assert.equal(S.rainbow(W, 'day', 'clear', 20 * MIN), 0, 'gone after slow.rainbow minutes');
  // wxa=cloud:30 with snow now: snow half settled
  assert.equal(S.after(W, 'cloud', 'snow', 30).sd, 0.5);
});

/* The page's scripts in a sandbox with a canvas that can give pixels or not, for the frame. */
function canvas(pixels, counts) {
  let w = 300, h = 150;
  const cv = { get width() { return w; }, set width(v) { w = v; }, get height() { return h; }, set height(v) { h = v; } };
  const tr = { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 };
  const ctx = new Proxy({ canvas: cv }, {
    get(o, k) {
      if (k in o) return o[k];
      if (k === 'getTransform') return () => Object.assign({}, tr);
      if (k === 'setTransform') return (a, b, c, d, e, f) => { if (typeof a === 'object') Object.assign(tr, a); else Object.assign(tr, { a, b, c, d, e, f }); };
      if (k === 'fillRect') return () => { counts.fills++; };
      if (k === 'fill') return () => { counts.fills++; };
      if (k === 'drawImage') return () => { counts.blits++; };
      // as a browser does, a size under a pixel is refused
      if (k === 'createImageData' || k === 'getImageData') {
        const size = (W, H) => { if (!(Math.floor(Math.abs(W)) >= 1 && Math.floor(Math.abs(H)) >= 1)) throw new RangeError('IndexSizeError: the source width or height is 0'); };
        if (k === 'createImageData') return (W, H) => { size(W, H); return pixels ? { width: W, height: H, data: new Uint8ClampedArray(W * H * 4) } : undefined; };
        return (x, y, W, H) => { size(W, H); return pixels ? { width: W, height: H, data: new Uint8ClampedArray(W * H * 4).fill(255) } : undefined; };
      }
      return () => {};
    },
    set(o, k, v) { o[k] = v; return true; },
  });
  cv.getContext = () => ctx;
  return cv;
}
const INDEX = fs.readFileSync(path.join(WEB, 'index.html'), 'utf8');
const SCRIPTS = [...INDEX.matchAll(/<script src="([^"?]+)"><\/script>/g)].map(m => m[1]).filter(s => !['js/demo.js', 'js/settings.js', 'js/main.js'].includes(s));
const MEDIEVAL = fs.readFileSync(path.join(WEB, 'packs/medieval.pack.json'), 'utf8');
function page(from, pixels, text) {
  const counts = { fills: 0, blits: 0 };
  const box = vm.createContext({ window: {}, document: { createElement: () => canvas(pixels, counts) }, console: { info() {}, warn() {}, log() {} }, performance: { now: () => 0 } });
  for (const f of SCRIPTS) { if (box.window.KW) box.KW = box.window.KW; vm.runInContext(fs.readFileSync(path.join(WEB, f), 'utf8'), box, { filename: f }); }
  const KW = box.window.KW;
  KW.knight.start([], false);
  KW.hooks = { frozen: true, t: 0 };
  if (from === 'pack') { const st = KW.world.start([text || MEDIEVAL], true); assert.equal(st.scenes.battlement, 'pack', st.note); KW.world.useSky('medieval'); }
  const V = KW.view;
  Object.assign(V, { LW: 1400, LH: 600, X0: 220, Y0: 0, HL: -236, HR: 1196, HT: -2, SC: 1 });
  const main = canvas(pixels, counts); main.width = V.LW; main.height = V.LH;
  KW.engine.init(main.getContext('2d'));
  return { KW, counts, main };
}
/* The clock of each phase in the demo's sun day, local. */
const CLOCK = { dawn: [7, 47], day: [12, 0], dusk: [15, 53], night: [22, 0] };
const sunDay = () => Array.from({ length: 9 }, (_, i) => [new Date(2026, 11, 2 + i, 7, 47).getTime(), new Date(2026, 11, 2 + i, 15, 53).getTime()]);
/* What the engine is given to play the scene name: a quiet scene by name, or the condition whose
   scene it is. */
const PLAYS = { cellar: 'disk_full', smithy: 'updating', court: 'ssh_session' };
function setScene(KW, name) {
  const E = KW.engine, ST = KW.state, id = PLAYS[name];
  if (id) { const k = ST.CONDITIONS[id]; E.input.w = { id, lv: k.lv, st: ST.LEVELS[k.level], scene: k.scene, hl: '', sub: '', mem: false }; E.input.is = 'auto'; }
  else { E.input.w = ST.IDLE; E.input.is = name; }
}

test('flash off: thunder draws its fall and its clouds with no flash and no bolt', () => {
  const { KW } = page('code');
  setScene(KW, 'battlement');
  const F = S.MEDIEVAL.weather.thunder.flash, t = S.strikes(10000, 40000, F)[0] + 20;
  for (const flash of [true, false]) {
    KW.engine.input.sky = { off: false, sun: sunDay(), now: 'thunder', wind: 'strong', clock: new Date(2026, 11, 3, 22, 0).getTime(), flash, ago: null };
    KW.sky.reset(); KW.engine.draw(t);
    const fl = KW.sky.flashAt(t);
    assert.equal(fl.a > 0, flash, 'flash ' + flash);
    assert.equal(!!fl.bolt, flash);
  }
});

test('the medieval world\'s sky set in code is the pack\'s, value for value', () => {
  const pack = JSON.parse(MEDIEVAL).pack;
  assert.deepEqual(plain(pack.skies['sky.medieval']), plain(S.MEDIEVAL));
  assert.equal(pack.worlds['world.medieval'].sky, 'sky.medieval');
});

test('with no weather, every scene is drawn at night, clear and calm, the moon in its place', () => {
  const { KW } = page('pack');
  for (const name of ['battlement', 'camp', 'yard', 'house']) {
    setScene(KW, name); KW.engine.input.sky = undefined; KW.sky.reset(); KW.engine.draw(0);
    const { B, A } = KW.sky.state();
    assert.deepEqual([B.phase, B.weather, B.wind, B.usable, A], ['night', 'clear', 'calm', false, null], name);
  }
});

// ---- The frame budget ---------------------------------------------------------------------------------

/* The worst frame of each scene, every phase, state and wind, from code and from the pack: fills and
   blits as the meter counts them in the sky's own drawing and the scene's moving layers (the knight,
   the pet and the devices are the engine's, and counted as before), glows as draw.js draws them. */
const SCENES = ['battlement', 'camp', 'yard', 'house', 'cellar', 'smithy', 'court'];
/* The states that draw the most: what a fade between two of them draws is the worst a fade draws. */
const HEAVY = ['heavy_rain', 'thunder', 'sleet', 'snow'];
budgetTest('the frame budget: every scene of the medieval world, in every phase, weather state and wind, and through the fades between the heaviest states and between the phases, from code and from kw.medieval, within 16 000 fills, 24 glows and 256 blits', () => {
  const worst = {};
  for (const from of ['code', 'pack']) {
    const { KW } = page(from), SK = KW.sky, D = KW.draw;
    const F = S.MEDIEVAL.weather.thunder.flash, bolt = S.strikes(10000, 40000, F)[0] + 20;
    for (const name of SCENES) {
      setScene(KW, name);
      const indoor = !KW.scenes[name].sky;
      const measure = (sky, t, label) => {
        // with time frozen the still layers are painted at once, into canvases of their own, in the
        // frame that is measured, so the frame needs no frame before it
        KW.engine.input.sky = sky; SK.reset();
        SK.meter.on = true; SK.meter.fills = 0; SK.meter.blits = 0; const g0 = D.stats.glows;
        KW.engine.draw(t);
        SK.meter.on = false;
        const got = { fills: SK.meter.fills, glows: D.stats.glows - g0, blits: SK.meter.blits };
        const w = worst[name] = worst[name] || { fills: 0, glows: 0, blits: 0, at: {} };
        for (const k of ['fills', 'glows', 'blits']) if (got[k] > w[k]) { w[k] = got[k]; w.at[k] = from + ' ' + label + ' ' + t; }
      };
      const at = (h, m, s) => new Date(2026, 11, 3, h, m, s || 0).getTime();
      // every steady state
      for (const phase of indoor ? ['night'] : S.PHASES) for (const now of indoor ? ['clear'] : S.STATES) for (const wind of indoor ? ['calm'] : S.WINDS) {
        const [h, m] = CLOCK[phase];
        for (const t of now === 'thunder' ? [6000, bolt] : [6000]) measure({ off: false, sun: sunDay(), now, wind, clock: at(h, m), flash: true, ago: null }, t, [phase, now, wind].join(' '));
      }
      if (indoor) continue;
      // the weather fading between the heaviest states, a quarter, half and three quarters of the way
      // through the 90 s fade (wxa=), in a strong wind by day and by night
      for (const [h, m] of [CLOCK.day, CLOCK.night]) for (const was of HEAVY) for (const now of HEAVY) if (was !== now) for (const min of [0.375, 0.75, 1.125]) {
        for (const t of now === 'thunder' ? [6000, bolt] : [6000]) measure({ off: false, sun: sunDay(), now, wind: 'strong', clock: at(h, m), flash: true, ago: { from: was, min } }, t, ['fade', was, now, min].join(' '));
      }
      // a phase fading in at each of its four boundaries, half way, in thunder in a strong wind
      for (const [h, m, s] of [[7, 17, 45], [8, 17, 46], [15, 23, 45], [16, 23, 46]]) for (const t of [6000, bolt]) measure({ off: false, sun: sunDay(), now: 'thunder', wind: 'strong', clock: at(h, m, s), flash: true, ago: null }, t, 'phase fade ' + h + ':' + m);
    }
  }
  // the meter counts: rain is thousands of fills in the scenes with a sky, blits at least the sky and
  // the backdrop
  for (const name of ['battlement', 'camp', 'yard']) assert.ok(worst[name].fills > 1000 && worst[name].blits >= 2, name + ': ' + JSON.stringify(worst[name]));
  for (const name of SCENES) {
    const w = worst[name];
    assert.ok(w.fills <= 16000, `${name}: ${w.fills} fills in a frame (${w.at.fills}), more than 16 000`);
    assert.ok(w.glows <= 24, `${name}: ${w.glows} glows in a frame (${w.at.glows}), more than 24`);
    assert.ok(w.blits <= 256, `${name}: ${w.blits} blits in a frame (${w.at.blits}), more than 256`);
  }
  if (process.env.SKY_COSTS) console.log(JSON.stringify(worst, null, 1));
});

test('the pixels one repaint of the still layers visits stay within 4 000 000, at the widest screen, in the costliest state of each scene with a sky', () => {
  const worst = {};
  for (const name of ['battlement', 'camp', 'yard', 'house']) {
    const { KW } = page('pack', true), SK = KW.sky;
    setScene(KW, name);
    for (const phase of ['dawn', 'dusk']) {
      const [h, m] = CLOCK[phase];
      KW.engine.input.sky = { off: false, sun: sunDay(), now: 'clear', wind: 'calm', clock: new Date(2026, 11, 3, h, m).getTime(), flash: true, ago: { from: 'rain', min: 5 } };
      SK.reset(); SK.meter.px = 0;
      KW.engine.draw(6000);
      worst[name] = Math.max(worst[name] || 0, SK.meter.px);
    }
    assert.ok(worst[name] > 0 && worst[name] <= 4000000, `${name}: ${worst[name]} pixels visited`);
  }
  if (process.env.SKY_COSTS) console.log(JSON.stringify(worst));
});

// ---- Faults -------------------------------------------------------------------------------------------

test('a sky box under a pixel tall paints no sky and throws nothing, every frame', () => {
  // the battlement's box from 100 above the grid, 100.125 tall: a hair of it on a screen whose top is 2
  // above the grid, which the pack library allows
  const env = JSON.parse(MEDIEVAL);
  env.pack.scenes.battlement.sky.box = { p: [{ L: 1 }, -100], w: { W: 1 }, h: 100.125 };
  // the edit voids a signature the shipped pack carries, so the copy goes in unsigned
  delete env.sig;
  const { KW } = page('pack', true, JSON.stringify(env));
  setScene(KW, 'battlement');
  KW.engine.input.sky = { off: false, sun: sunDay(), now: 'rain', wind: 'calm', clock: new Date(2026, 11, 3, 12, 0).getTime(), flash: true, ago: null };
  for (const t of [0, 100, 200]) KW.engine.draw(t);
  assert.equal(KW.sky.on('battlement'), true, 'the sky is still drawn');
  assert.deepEqual(plain(KW.world.status.faults), []);
});

test('a throw in the sky turns the sky off for that scene, reported as a drawing fault, and the knight is drawn that frame and after', () => {
  const { KW } = page('pack');
  setScene(KW, 'battlement');
  KW.engine.input.sky = { off: false, sun: sunDay(), now: 'clear', wind: 'calm', clock: new Date(2026, 11, 3, 12, 0).getTime(), flash: true, ago: null };
  KW.engine.draw(0);
  let knights = 0;
  const draw = KW.knight.draw;
  KW.knight.draw = o => { knights++; return draw(o); };
  KW.sky.under = () => { throw new Error('a fault for the test'); };
  for (const t of [100, 200]) assert.doesNotThrow(() => KW.engine.draw(t));
  assert.equal(knights, 2, 'the knight is drawn in both frames');
  assert.equal(KW.sky.on('battlement'), false);
  const f = KW.world.status.faults.filter(x => x.step === 'sky');
  assert.deepEqual(plain(f.map(x => [x.scene, x.reason])), [['battlement', 'the sky of the scene battlement threw while drawing: a fault for the test']]);
  // the other scenes keep their sky
  assert.equal(KW.sky.on('camp'), true);
});

test('a reading going stale draws clear and calm and changes nothing that lasts; a change between two fresh readings fades and starts the drying and the rainbow', () => {
  const { KW } = page('code');
  setScene(KW, 'battlement');
  const noon = new Date(2026, 11, 3, 12, 0).getTime();
  const at = (now, fresh, dt) => { KW.engine.input.sky = { off: false, sun: sunDay(), now, wind: 'calm', clock: noon + dt, flash: true, ago: null, fresh }; KW.engine.draw(0); return KW.sky.state(); };
  KW.sky.reset();
  at('rain', true, 0);
  // stale: clear and calm, steady, no fade, no drying, no rainbow
  let s = at('clear', false, 60000);
  assert.deepEqual([s.B.weather, s.A, s.B.wet, s.B.rb], ['clear', null, 0, 0]);
  // fresh again: the reading's weather, steady
  s = at('rain', true, 120000);
  assert.deepEqual([s.B.weather, s.A, s.B.wet], ['rain', null, 1]);
  // a fresh change: the fade from rain begins, the ground dries from wet and a rainbow shows
  s = at('clear', true, 180000);
  assert.deepEqual([s.B.weather, s.A && s.A.weather, s.B.rb], ['clear', 'rain', 1]);
  assert.ok(s.B.wet > 0.95 && s.B.wet < 1, 'drying: ' + s.B.wet);
});

test('the open sky leaves a faint, soft shadow outdoors under diffuse light, the weather\'s ambient strength by the phase; the sun, the moon and the lamps win where stronger, and indoors nothing changes', () => {
  const { KW } = page('code'), SK = KW.sky, W = S.complete(S.MEDIEVAL);
  const lit = (name, now, phase, x) => {
    const [h, m] = CLOCK[phase];
    setScene(KW, name); KW.engine.input.sky = { off: false, sun: sunDay(), now, wind: 'calm', clock: new Date(2026, 11, 3, h, m).getTime(), flash: true, ago: null };
    SK.reset(); KW.engine.draw(0);
    return SK.lightOf(S.partsOf(KW.scenes[name], KW.view), SK.state().B, x);
  };
  // overcast noon: the open sky's, nearly straight down and soft, at the weather's strength
  const o = lit('battlement', 'overcast', 'day', 200);
  assert.deepEqual([o.soft, o.ax, o.ay, Math.round(o.k * 1000) / 1000], [true, 0, 0.1, W.weather.overcast.ambient]);
  // less at dawn and dusk, little at night, where the torch near it wins
  assert.equal(Math.round(lit('battlement', 'overcast', 'dawn', 200).k * 1000) / 1000, Math.round(W.weather.overcast.ambient * 0.7 * 1000) / 1000);
  assert.equal(Math.round(lit('battlement', 'overcast', 'night', 200).k * 1000) / 1000, Math.round(W.weather.overcast.ambient * 0.3 * 1000) / 1000);
  assert.ok(!lit('battlement', 'overcast', 'night', 650).soft, 'the torch wins near it');
  // clear noon: the sun wins, as before
  assert.ok(!lit('battlement', 'clear', 'day', 200).soft);
  // every state's strength from 0 to 0.5, and the phases' shares
  for (const st of S.STATES) assert.ok(W.weather[st].ambient > 0 && W.weather[st].ambient <= 0.5, st);
  assert.deepEqual(plain(SK.AMBIENT_PHASE), { day: 1, dawn: 0.7, dusk: 0.7, night: 0.3 });
  // indoors, no open sky: the cellar's torch alone
  const c = lit('cellar', 'overcast', 'day', 478);
  assert.ok(c && !c.soft);
});

// ---- The shadows with time frozen ------------------------------------------------------------------

/* A canvas whose context writes each call into its own log, a canvas drawn with drawImage named by
   its size, so that a frame's calls can be compared with another's. */
function recording() {
  let w = 300, h = 150;
  const log = [], tr = { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 };
  const cv = { log, get width() { return w; }, set width(v) { w = v; }, get height() { return h; }, set height(v) { h = v; } };
  const ctx = new Proxy({ canvas: cv }, {
    get(o, k) {
      if (k in o) return o[k];
      if (k === 'getTransform') return () => Object.assign({}, tr);
      if (k === 'setTransform') return (a, b, c, d, e, f) => { if (typeof a === 'object') Object.assign(tr, a); else Object.assign(tr, { a, b, c, d, e, f }); log.push(['setTransform', tr.a, tr.b, tr.c, tr.d, tr.e, tr.f].join(' ')); };
      if (k === 'drawImage') return (im, ...a) => { log.push(['drawImage', (im && im.width) + 'x' + (im && im.height), ...a].join(' ')); };
      if (k === 'createImageData' || k === 'getImageData') return () => undefined;
      return (...a) => { log.push([String(k), ...a].join(' ')); };
    },
    set(o, k, v) { o[k] = v; if (typeof v !== 'function') log.push(String(k) + ' ' + v); return true; },
  });
  cv.getContext = () => ctx;
  return cv;
}

test('with time frozen, a frame draws the same calls whatever frames came before it, and live a figure is still drawn once a frame', () => {
  const box = vm.createContext({ window: {}, document: { createElement: () => recording() }, console: { info() {}, warn() {}, log() {} }, performance: { now: () => 0 } });
  for (const f of SCRIPTS) { if (box.window.KW) box.KW = box.window.KW; vm.runInContext(fs.readFileSync(path.join(WEB, f), 'utf8'), box, { filename: f }); }
  const KW = box.window.KW, E = KW.engine;
  KW.knight.start([], false);
  KW.hooks = { frozen: true, t: 3450 };
  Object.assign(KW.view, { LW: 1400, LH: 600, X0: 220, Y0: 0, HL: -236, HR: 1196, HT: -2, SC: 1 });
  const main = recording(); main.width = KW.view.LW; main.height = KW.view.LH;
  E.init(main.getContext('2d'));
  // ev-ssh's picture: the court, the flask on the ground in front of the knight, three cameras high
  setScene(KW, 'court');
  E.input.devices = [['h1', 'camera'], ['h2', 'camera'], ['h3', 'camera'], ['g1', 'vm']].map(([place, kind]) => ({ place, kind, ok: true, alert: true }));
  E.input.sky = { off: false, sun: sunDay(), now: 'clear', wind: 'calm', clock: new Date(2026, 11, 3, 22, 0).getTime(), flash: true, ago: null };
  let knights = 0;
  const draw = KW.knight.draw;
  KW.knight.draw = o => { knights++; return draw(o); };
  const frame = t => { main.log.length = 0; knights = 0; E.draw(t); return { calls: main.log.slice(), knights }; };
  // the first frame makes every silhouette, the next keeps them, and the first after the layers are
  // made again (as a change of the screen's size or of the world does) makes them anew; a still is
  // taken of whichever the browser last showed
  const first = frame(3450), next = frame(3450);
  KW.sky.invalidate();
  const again = frame(3450);
  assert.ok(first.calls.length > 100 && first.calls.some(l => l.startsWith('drawImage 144x168 ')), 'the frame draws the devices');
  assert.deepEqual(next.calls, first.calls, 'the frame after the first');
  assert.deepEqual(again.calls, first.calls, 'the first frame after the layers are made again');
  // the knight drawn into the silhouette's canvas and again by the engine where a silhouette is made
  assert.deepEqual([first.knights, next.knights, again.knights], [2, 1, 2]);
  // with time running, a figure drawn into its canvas for its silhouette is blitted from it, so it
  // is drawn once a frame, the silhouettes made again every 250 ms of the engine's time
  KW.hooks.frozen = false; KW.sky.reset();
  assert.deepEqual([100000, 100048, 100300].map(t => frame(t).knights), [1, 1, 1]);
});

// ---- A new scene's fade in ----------------------------------------------------------------------------

test('a new scene fades in from black timed from the frame after its first, so a slow first frame never cuts the fade to a black blink', () => {
  const box = vm.createContext({ window: {}, document: { createElement: () => recording() }, console: { info() {}, warn() {}, log() {} }, performance: { now: () => 0 } });
  for (const f of SCRIPTS) { if (box.window.KW) box.KW = box.window.KW; vm.runInContext(fs.readFileSync(path.join(WEB, f), 'utf8'), box, { filename: f }); }
  const KW = box.window.KW, E = KW.engine;
  KW.knight.start([], false);
  KW.hooks = {};
  Object.assign(KW.view, { LW: 1400, LH: 600, X0: 220, Y0: 0, HL: -236, HR: 1196, HT: -2, SC: 1 });
  const main = recording(); main.width = KW.view.LW; main.height = KW.view.LH;
  E.init(main.getContext('2d'));
  E.input.sky = { off: false, sun: sunDay(), now: 'overcast', wind: 'calm', clock: new Date(2026, 11, 4, 12, 0).getTime(), flash: true, ago: null };
  // the alpha the black is laid at over the scene, or null where none is laid
  const black = t => {
    main.log.length = 0; E.draw(t);
    const i = main.log.lastIndexOf('fillStyle #000');
    if (i < 0 || !main.log[i + 1].startsWith('fillRect ' + KW.view.HL + ' ')) return null;
    const a = main.log.slice(0, i).reverse().find(l => l.startsWith('globalAlpha '));
    return a ? +a.split(' ')[1] : 1;
  };
  setScene(KW, 'battlement');
  assert.equal(black(1000), null, 'the first scene comes in at once');
  setScene(KW, 'camp');
  assert.equal(black(2000), 1, 'the first frame of the new scene is black');
  // the next frame 700 ms later, as after a first frame that painted the sky and the backdrop slowly:
  // the fade has only begun, where timed from the first frame it would be over
  assert.ok(Math.abs(black(2700) - (1 - 48 / 420)) < 1e-9);
  assert.ok(Math.abs(black(2900) - (1 - 248 / 420)) < 1e-9);
  assert.equal(black(2700 - 48 + 420), null, 'the fade is over 420 ms after it began');
  // with no slow frame the fade runs as before, a frame of 50 ms in
  setScene(KW, 'battlement');
  assert.equal(black(5000), 1);
  assert.ok(Math.abs(black(5050) - (1 - 48 / 420)) < 1e-9);
});
