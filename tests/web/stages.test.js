// Tests for the stages the scenes play while the knight acts a condition (docs/page.md, The
// creatures; web/js/stages.js): when a creature comes, plays its loop and goes, how its number and the
// light change it, what a way off holds and what ends it, where a creature is as it leaves, the pet's
// part, the television put away, less motion, frozen time, a stage that throws, a stage of a pack no
// longer in use, and what the engine asks of it. Run with: node --test tests/web/stages.test.js
//
// The page's scripts run under Node in a sandbox with the medieval world's pack, on a clock the tests
// give. Where each creature stands is read from stages.js; what it covers is stages-contact.test.js's.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { once } = require('./fixtures/once.js');
const SIGN = require('../../tools/sign-pack.js');

const WEB = path.join(__dirname, '../../web');
const TEXTS = ['base', 'medieval'].map(n => SIGN.withoutSig(fs.readFileSync(path.join(WEB, `packs/${n}.pack.json`), 'utf8')));
const SCRIPTS = [...fs.readFileSync(path.join(WEB, 'index.html'), 'utf8').matchAll(/<script src="([^"?]+)"><\/script>/g)].map(m => m[1])
  .filter(s => !s.startsWith('packs/') && !['js/settings.js', 'js/demo.js', 'js/main.js'].includes(s));
const plain = v => JSON.parse(JSON.stringify(v));

/* The page with the medieval world, or from code with code set; less, whether the browser asks for
   less motion; texts, the packs. images holds the poses of the creatures and the pet drawn in the
   frame, as { who, pose, x, y, alpha, flip }, and fills its rectangles, as { c, alpha, w }. */
function page({ code = false, less = false, texts = TEXTS } = {}) {
  const images = [], fills = [], lines = [], motion = { matches: less, now: 0 };
  const context = () => new Proxy({}, { set: () => true, get: () => () => ({ addColorStop() {} }) });
  const st = { x: 0, y: 0, alpha: 1, flip: false }, stack = [];
  const ctx = new Proxy({}, {
    set(_, k, v) { if (k === 'globalAlpha') st.alpha = v; if (k === 'fillStyle') st.c = v; return true; },
    get(_, k) {
      if (k === 'save') return () => stack.push(Object.assign({}, st));
      if (k === 'restore') return () => Object.assign(st, stack.pop());
      if (k === 'translate') return (x, y) => { st.x += x; st.y += y; };
      if (k === 'setTransform') return () => { st.x = 0; st.y = 0; st.flip = false; };
      if (k === 'scale') return x => { if (x < 0) st.flip = !st.flip; };
      if (k === 'fillRect') return (x, y, w) => { fills.push({ c: st.c, alpha: st.alpha, w }); };
      if (k === 'drawImage') return cv => { if (cv.who) images.push(Object.assign({ who: cv.who, pose: cv.pose }, st)); };
      return () => ({ addColorStop() {} });
    }
  });
  const box = vm.createContext({ window: { matchMedia: () => motion }, console: { info() {}, warn: l => lines.push(l), log() {} }, performance: { now: () => motion.now }, setTimeout, clearTimeout,
    document: { createElement: () => { const c = { width: 0, height: 0 }; c.getContext = context; return c; } } });
  for (const f of SCRIPTS) { if (box.window.KW) box.KW = box.window.KW; vm.runInContext(fs.readFileSync(path.join(WEB, f), 'utf8'), box, { filename: f }); }
  const KW = once(box.window.KW, SCRIPTS);
  KW.hooks = {};
  KW.knight.start(texts, true, { look: {} });
  if (!code) KW.world.start(texts, true);
  KW.ui = { caption() {} };
  // each creature's canvases say whose they are, and the pet's
  if (!code) for (const q of KW.pack.WORLD_LISTS.PET_POSES) Object.assign(KW.cast.pets[Object.keys(KW.cast.pets)[0]].pose(undefined, q), { who: 'pet', pose: q });
  if (!code) for (const n of Object.keys(KW.scenes)) for (const g of Object.values(KW.scenes[n].stages || {})) for (const p of g.players) for (const q of p.creature.poses) Object.assign(p.creature.pose(q), { who: p.who, pose: q });
  // the pet's poses drawn on the display in the frame
  const pets = () => images.filter(i => i.who === 'pet').map(i => i.pose);
  return { pets, KW, SG: KW.stages, E: KW.engine, images, fills, lines, ctx, motion };
}
const M = page(), { KW, SG } = M;
const state = (id, more) => (id === 'idle' ? KW.state.IDLE : Object.assign({ id, hl: '', sub: '' }, KW.state.CONDITIONS[id], more));
const SCENE = { disk_full: 'cellar', container_unhealthy: 'house', attack: 'battlement', wan_down: 'battlement' };
/* A clock that runs the stages alone: go(t, id, { acting, scene, n, light }) is one frame. */
function clock(m = M) {
  m.SG.reset(); m.KW.hooks = {};
  return (t, id, { acting = id === 'idle' ? [] : [id], scene = SCENE[id] || 'camp', n, light = 'night', frozen = false, still = false } = {}) => {
    const held = m.SG.step(t, state(id, n ? { fifths: n } : undefined), acting, scene, { frozen, still });
    m.SG.light(t, light);
    return held && { id: held.w.id, scene: held.scene };
  };
}
const cast = (t, m = M) => plain(m.SG.cast(t).map(({ p, k }) => ({ who: p.who.replace('creature.', ''), min: p.min, x: k.x, y: k.y, pose: k.pose, alpha: k.alpha })));
const stageOf = id => KW.scenes[SCENE[id]].stages[id];
const end = (p, part) => p[part][p[part].length - 1].ms;

test('a condition that was up as the page came starts in its loop; one that comes later plays its way on first, every creature of it keeping one loop', () => {
  let go = clock();
  go(5000, 'disk_full', { n: 3 });
  assert.equal(SG.state(5000).phase, 'loop');
  assert.deepEqual(cast(5000).map(c => c.min), [1, 2, 3]);
  go = clock();
  go(0, 'idle'); go(1000, 'disk_full', { n: 3 });
  const on = Math.max(...stageOf('disk_full').players.filter(p => p.min <= 3).map(p => end(p, 'on')), 1900);
  assert.equal(SG.state(1000 + on - 1).phase, 'on');
  assert.equal(SG.state(1000 + on).phase, 'loop');
  // one whose way on is shorter waits at its end
  const second = stageOf('disk_full').players[1];
  assert.ok(end(second, 'on') < on);
  const at = cast(1000 + on - 1)[1], rest = second.on[second.on.length - 1];
  assert.deepEqual([at.x, at.y], [rest.x, rest.y]);
});

test('a rat more comes by itself while the rest go on with their loops, and a rat fewer goes by itself', () => {
  const go = clock();
  go(0, 'idle'); go(0, 'disk_full', { n: 2 }); go(6000, 'disk_full', { n: 2 });
  const before = cast(6500);
  go(6500, 'disk_full', { n: 3 });
  assert.deepEqual(cast(6500).slice(0, 2), before);
  const third = stageOf('disk_full').players[2];
  assert.deepEqual(cast(6500)[2].y, third.on[0].y);
  assert.equal(cast(6500 + end(third, 'on'))[2].y, third.loop.keys[0].y);
  go(12000, 'disk_full', { n: 1 });
  assert.equal(SG.state(12000).going, 2);
  go(12000 + 1500, 'disk_full', { n: 1 });
  assert.deepEqual(cast(13500).map(c => c.min), [1]);
  // no number in the state is one rat
  assert.equal(clock()(0, 'disk_full'), null);
  assert.equal(cast(0).length, 1);
});

test('day and night change who plays at the turn of the loop alone', () => {
  const go = clock(), day = stageOf('wan_down').players.find(p => p.when === 'day');
  go(0, 'wan_down', { light: 'day' });
  go(4000, 'wan_down', { light: 'dusk' });
  assert.equal(SG.cast(4000)[0].p, day, 'still the day\'s');
  go(day.loop.period - 1, 'wan_down', { light: 'night' });
  assert.equal(SG.cast(day.loop.period - 1)[0].p, day);
  go(day.loop.period, 'wan_down', { light: 'night' });
  const p = SG.cast(day.loop.period)[0];
  assert.deepEqual([p.p.when, p.k.pose], ['night', p.p.loop.keys[0].pose[0]]);
  assert.equal(SG.cast(day.loop.period).length, 1);
});

test('a condition that clears holds its scene for its way off, at most three seconds, and a warning ends the hold at once', () => {
  const go = clock();
  for (const id of Object.keys(SCENE)) {
    SG.reset(); go(0, id, { n: 5 });
    const players = stageOf(id).players.filter(p => !p.when || p.when === 'night'), off = Math.max(...players.map(p => end(p, 'off')));
    assert.ok(off <= SG.HOLD, id);
    assert.deepEqual(go(7000, 'idle'), { id, scene: SCENE[id] });
    assert.equal(SG.state(7000).phase, 'off');
    assert.deepEqual(go(7000 + off - 1, 'idle'), { id, scene: SCENE[id] });
    assert.equal(go(7000 + off, 'idle'), null, id);
    assert.equal(SG.state(7000 + off), null);
    // a warning, in the middle of it
    SG.reset(); go(0, id, { n: 5 }); go(7000, 'idle');
    assert.equal(go(7300, 'cpu_hot', { scene: 'yard' }), null, id);
    assert.deepEqual(cast(7300), []);
  }
});

test('what takes the scene over: a state below a warning waits when it was up already and does not when it is new, and a condition covered by another goes at once', () => {
  const go = clock();
  go(0, 'attack', { acting: ['attack', 'ssh_session'] });
  assert.deepEqual(go(5000, 'ssh_session', { scene: 'court' }), { id: 'attack', scene: 'battlement' });
  SG.reset(); go(0, 'attack');
  assert.equal(go(5000, 'ssh_session', { scene: 'court' }), null);
  assert.deepEqual(cast(5000), []);
  SG.reset(); go(0, 'disk_full', { n: 2 });
  assert.equal(go(5000, 'attack', { acting: ['attack', 'disk_full'] }), null);
  assert.deepEqual(cast(5000).map(c => c.who), ['troll', 'gate']);
  // and the one covered comes back as one that was up already: in its loop
  go(9000, 'disk_full', { acting: ['disk_full'], n: 2 });
  assert.equal(SG.state(9000).phase, 'loop');
});

test('a stage that follows another in the same scene starts beside its way off', () => {
  const go = clock();
  go(0, 'attack');
  assert.equal(go(5000, 'wan_down', { acting: ['wan_down'] }), null);
  assert.deepEqual(cast(5000).map(c => c.who), ['troll', 'gate', 'crow']);
  assert.equal(SG.tvAway('battlement'), true, 'the gate is still up');
  go(8000, 'wan_down');
  assert.deepEqual(cast(8000).map(c => c.who), ['crow']);
  assert.equal(SG.tvAway('battlement'), false);
});

// ---- Where a creature is as it leaves ----------------------------------------------------------------

test('a creature is not moved while its way off stands still: what it is from its first key runs out while the way off moves, and only its alpha at once', () => {
  const go = clock();
  // the floor rat at both its spots, its back to its way out at one and facing it at the other
  for (const [from, x] of [[6000, 632], [10500, 756]]) {
    SG.reset(); go(0, 'disk_full'); go(from, 'disk_full'); go(from, 'idle');
    const off = stageOf('disk_full').players[0].off;
    assert.equal(off[0].pose[0], 'fright');
    for (let ms = 0; ms <= off[1].ms; ms += 10) assert.deepEqual([cast(from + ms)[0].x, cast(from + ms)[0].y], [x, 590], `${ms} ms after ${from}`);
    let was = x;
    for (let ms = off[1].ms + 10; ms < off[2].ms; ms += 10) { const k = SG.cast(from + ms)[0].k; assert.ok(k.x > was && k.flip, `runs out to the right at ${ms} ms`); was = k.x; }
    assert.ok(was > KW.view.HR, 'and is past the edge at the end');
  }
  // and every player of every stage, caught at each second of its loop
  for (const id of Object.keys(SCENE)) for (const light of ['day', 'night']) {
    const players = stageOf(id).players.filter(p => !p.when || p.when === light);
    for (let from = 0; from < Math.max(...players.map(p => p.loop.period)); from += 1000) {
      SG.reset(); go(0, id, { n: 5, light }); go(from, id, { n: 5, light });
      const was = cast(from); go(from, 'idle', { light });
      for (const p of players) {
        let still = 0; while (still + 1 < p.off.length && p.off[still + 1].x === p.off[0].x && p.off[still + 1].y === p.off[0].y) still++;
        const n = players.indexOf(p);
        for (let ms = 0; ms <= p.off[still].ms; ms += 50) {
          const k = cast(from + ms).find(c => c.who === p.who.replace('creature.', '') && c.min === p.min);
          assert.ok(Math.abs(k.x - was[n].x) < 1e-9 && Math.abs(k.y - was[n].y) < 1e-9, `${id} ${p.who} ${p.min} from ${from} at ${ms} ms`);
        }
      }
    }
  }
  // the ghost, half faded in, fades from there, on its own in 300 ms
  SG.reset(); go(0, 'idle'); go(0, 'container_unhealthy');
  const half = cast(700)[0], off = stageOf('container_unhealthy').players.find(p => p.when === 'night').off;
  go(700, 'idle');
  assert.ok(half.alpha < 1 && Math.abs(cast(700)[0].alpha - half.alpha) < 1e-9);
  assert.equal(cast(700 + SG.RUN)[0].alpha, SG.at(off, SG.RUN).alpha);
});

test('another condition in the scene takes it from under the creatures: none stands still first, and a pair keeps step', () => {
  const go = clock(), crow = stageOf('wan_down').players.find(p => p.when === 'night'), [troll, gate] = stageOf('attack').players;
  go(0, 'wan_down'); go(3000, 'wan_down');
  assert.equal(go(5000, 'attack', { acting: ['wan_down', 'attack'] }), null);
  const bird = t => cast(t).find(c => c.who === 'crow');
  assert.deepEqual([bird(5000).x, bird(5000).y], [752, 232]);
  assert.match(bird(5010).pose, /^fly/, 'it is in the air 10 ms on');
  assert.equal(bird(5000 + end(crow, 'off') - 350 - 1) !== undefined, true);
  assert.equal(bird(5000 + end(crow, 'off') - 350), undefined);
  // the troll sinks at once, and the gate as long after it as ever
  SG.reset(); go(0, 'attack'); go(3000, 'attack'); go(5000, 'wan_down', { acting: ['wan_down'] });
  const who = (w, t) => cast(t).find(c => c.who === w);
  assert.equal(troll.off[1].ms, 800);
  assert.ok(who('troll', 5050).y > 464);
  assert.equal(who('gate', 5000 + gate.off[1].ms - 800).y, 464);
  assert.ok(who('gate', 5000 + gate.off[1].ms - 750).y > 464);
  assert.equal(who('troll', 5000 + 1100), undefined);
  // one that had begun to leave by itself, and still stood, goes at once too
  SG.reset(); go(0, 'wan_down'); go(5000, 'idle');
  assert.equal(go(5100, 'attack'), null);
  assert.match(bird(5110).pose, /^fly/);
});

test('a condition that clears during a way on: a creature in the air or half out of hiding turns back from where it is, and no higher', () => {
  const go = clock();
  go(0, 'idle'); go(0, 'wan_down'); go(700, 'wan_down');
  const x = cast(700)[0].x;
  assert.deepEqual(go(700, 'idle'), { id: 'wan_down', scene: 'battlement' });
  assert.equal(cast(700)[0].x, x);
  let was = x;
  for (let ms = 20; ms < 1300; ms += 20) { const c = cast(700 + ms)[0]; assert.ok(c.x > was && /^fly/.test(c.pose), `${ms} ms on`); was = c.x; }
  SG.reset(); go(0, 'idle'); go(0, 'attack'); go(1000, 'attack');
  const y = cast(1000)[0].y; let low = y;
  assert.ok(y > 464 && y < 690);
  go(1000, 'idle');
  for (let ms = 0; ms < 1100; ms += 50) { const c = cast(1000 + ms)[0]; assert.ok(c.y >= low); low = c.y; }
});

test('a rat that comes back during its way off comes on alone, and the pet\'s part ends with its last key', () => {
  const go = clock(), rest = { pose: 'rest', x: 1, y: 2, face: -1 };
  go(0, 'disk_full', { n: 2 }); go(6000, 'disk_full', { n: 1 });
  assert.deepEqual(cast(6100).map(c => c.min), [2, 1]);
  go(6200, 'disk_full', { n: 2 });
  assert.deepEqual(cast(6200).map(c => c.min), [1, 2], 'one second rat, not two');
  assert.equal(SG.state(6200).going, 0);
  assert.equal(cast(6200)[1].y, stageOf('disk_full').players[1].on[0].y);
  // the whole stage, back during its way off
  go(8000, 'idle'); go(8100, 'disk_full', { n: 2 });
  assert.equal(SG.state(8100).phase, 'on');
  assert.deepEqual(cast(8100).map(c => c.min), [1, 2]);
  const part = stageOf('disk_full').pet;
  assert.equal(SG.pet(rest, 8100).pose, part.on[0][1]);
  // the part's end, while the rats still run
  SG.reset(); go(0, 'disk_full', { n: 2 }); go(5000, 'idle', { scene: 'cellar' });
  const ends = part.off[part.off.length - 1][0];
  assert.ok(ends < end(stageOf('disk_full').players[0], 'off'));
  go(5000 + ends - 1, 'idle', { scene: 'cellar' }); assert.notEqual(SG.pet(rest, 5000 + ends - 1), rest);
  go(5000 + end(stageOf('disk_full').players[0], 'off'), 'idle', { scene: 'cellar' });
  assert.equal(SG.pet(rest, 7000), rest);
  // and beside a stage that goes on in the same scene
  SG.reset(); go(0, 'disk_full'); go(5000, 'cpu_hot', { scene: 'cellar' });
  go(5000 + ends - 1, 'cpu_hot', { scene: 'cellar' }); assert.notEqual(SG.pet(rest, 5000 + ends - 1), rest);
  go(5000 + ends, 'cpu_hot', { scene: 'cellar' }); assert.equal(SG.pet(rest, 5000 + ends), rest);
});

test('a pet\'s pose of two goes by turns, as a creature\'s does, and with less motion shows its first', () => {
  const env = JSON.parse(TEXTS[1]); env.pack.scenes.cellar.stages.disk_full.pet.loop.keys[0][1] = ['stalk0', 'stalk1', 250];
  env.pack.scenes.cellar.stages.disk_full.pet.loop.keys.forEach(k => { if (k[0] === env.pack.scenes.cellar.stages.disk_full.pet.loop.period) k[1] = ['stalk0', 'stalk1', 250]; });
  env.pack.scenes.cellar.stages.disk_full.pet.on.slice(-1)[0][1] = ['stalk0', 'stalk1', 250];
  const m = page({ texts: [TEXTS[0], JSON.stringify(env)] }), go = clock(m), rest = { pose: 'rest', x: 1, y: 2, face: -1 };
  assert.ok(m.KW.scenes.cellar.stages.disk_full, 'the pack is read');
  go(0, 'disk_full');
  assert.deepEqual([0, 249, 250, 499, 500].map(t => m.SG.pet(rest, t).pose), ['stalk0', 'stalk0', 'stalk1', 'stalk1', 'stalk0']);
  go(0, 'disk_full', { still: true });
  m.KW.hooks = {};
  assert.deepEqual([0, 250].map(t => m.SG.pet(rest, t).pose), ['stalk0', 'stalk0']);
  // and the engine draws the cat in it
  const frame = engine(m); frame(0, 'disk_full'); frame(300, 'disk_full');
  assert.deepEqual(m.pets(), ['stalk1']);
});

// ---- What ends a stage -------------------------------------------------------------------------------

test('the level of what comes next is the higher of its own and the file\'s: a headline in red or amber never waits for a scene', () => {
  const go = clock();
  for (const level of ['warning', 'critical', 'work', 'quiet', undefined]) {
    SG.reset(); go(0, 'attack', { acting: ['attack', 'ssh_session'] });
    const held = SG.step(5000, state('ssh_session', { level }), ['ssh_session'], 'court', { frozen: false, still: false });
    assert.equal(!!held, !['warning', 'critical'].includes(level), String(level));
  }
  // and a condition of a warning of its own does not wait because the file calls it quiet
  SG.reset(); go(0, 'attack', { acting: ['attack', 'cpu_hot'] });
  assert.equal(SG.step(5000, state('cpu_hot', { level: 'quiet' }), ['cpu_hot'], 'yard', { frozen: false, still: false }), null);
});

test('a stage of a pack started again is dropped, with its way off, its pet\'s part and its hold, and the one given now starts in its loop', () => {
  const m = page(), go = clock(m), rest = { pose: 'rest', x: 1, y: 2, face: -1 }, again = () => m.KW.world.start(TEXTS, true);
  const of = t => m.SG.cast(t).map(c => c.stage);
  go(0, 'idle'); go(1000, 'disk_full', { n: 3 }); go(1500, 'disk_full', { n: 3 });
  const old = of(1500)[0]; assert.equal(m.SG.state(1500).phase, 'on');
  again(); go(1600, 'disk_full', { n: 3 });
  assert.notEqual(m.KW.scenes.cellar.stages.disk_full, old);
  assert.deepEqual([m.SG.state(1600).phase, of(1600).every(s => s === m.KW.scenes.cellar.stages.disk_full), of(1600).length], ['loop', true, 3]);
  // one on its way off, beside those that stay
  go(5000, 'disk_full', { n: 2 }); assert.equal(m.SG.state(5000).going, 1);
  again(); go(5100, 'disk_full', { n: 2 });
  assert.deepEqual([m.SG.state(5100).going, of(5100).length], [0, 2]);
  // a hold, and the pet's part with it
  assert.deepEqual(go(8000, 'idle'), { id: 'disk_full', scene: 'cellar' });
  assert.notEqual(m.SG.pet(rest, 8000), rest);
  again(); assert.equal(go(8100, 'idle', { scene: 'cellar' }), null);
  assert.deepEqual([of(8100).length, m.SG.pet(rest, 8100) === rest, m.SG.fade(8100)], [0, true, 1]);
  // a pack with no stage for it any more
  go(9000, 'disk_full');
  const env = JSON.parse(TEXTS[1]); delete env.pack.scenes.cellar.stages;
  m.KW.world.start([TEXTS[0], JSON.stringify(env)], true); go(9100, 'disk_full');
  assert.equal(m.SG.state(9100), null);
});

test('a hold whose scene is no longer there is dropped before the engine looks for it', () => {
  const m = page(), frame = engine(m), cellar = m.KW.scenes.cellar;
  // the cellar under another world's long name, as a scene of a downloaded pack is
  const stage = Object.freeze(Object.assign({}, cellar.stages.disk_full, { scene: 'kw.test/cellar' }));
  Object.defineProperty(m.KW.scenes, 'kw.test/cellar', { value: Object.assign({}, cellar, { stages: { disk_full: stage } }), configurable: true, enumerable: false });
  const homes = { homes: { disk_full: 'kw.test/cellar' } };
  frame(0, 'disk_full', homes);
  assert.deepEqual(frame(100, 'idle', homes), ['rat']);
  assert.equal(m.E.scene(), 'kw.test/cellar');
  delete m.KW.scenes['kw.test/cellar'];
  assert.deepEqual(frame(200, 'idle', homes), []);
  assert.equal(m.E.scene(), 'camp');
});

test('NO SIGNAL, which keeps the state\'s condition, leaves the creature in its loop, and it goes when the collector is back with the condition gone', () => {
  const go = clock(), w = KW.state.noSignal(Object.assign(state('attack'), { file: 'attack' }), 60, '');
  go(0, 'attack'); go(3000, 'attack');
  assert.equal(w.id, 'attack');
  assert.equal(SG.step(3100, w, ['attack'], 'battlement', { frozen: false, still: false }), null);
  assert.equal(SG.state(3100).phase, 'loop');
  assert.deepEqual(go(60000, 'idle'), { id: 'attack', scene: 'battlement' });
});

test('with less motion asked for, and with time frozen, a stage is its loop\'s first moment and goes with its condition; cp= and rl= hold another', () => {
  const go = clock();
  go(0, 'idle');
  for (const o of [{ still: true }, { frozen: true }]) {
    go(1000, 'container_unhealthy', o);
    const a = cast(1000);
    go(2500, 'container_unhealthy', o);
    assert.deepEqual(cast(2500), a);
    const k = stageOf('container_unhealthy').players[0].loop.keys[0];
    assert.deepEqual([a[0].x, a[0].y, a[0].pose], [k.x, k.y, k.pose[0]]);
    assert.equal(go(3000, 'idle', o), null);
    assert.deepEqual(cast(3000), []);
  }
  KW.hooks = { stage: { phase: 'off', ms: 600 }, rats: 4 };
  SG.step(0, state('disk_full'), ['disk_full'], 'cellar', { frozen: true, still: false });
  assert.deepEqual(cast(0).map(c => c.min), [1, 2, 3, 4]);
  assert.equal(cast(0)[0].x, SG.at(stageOf('disk_full').players[0].off, 600).x);
  KW.hooks = {};
});

test('the pet takes its part while it rests and no more; a scene without a part leaves it', () => {
  const go = clock(), rest = { pose: 'rest', x: 1, y: 2, face: -1 }, hunt = { pose: 'pounce', x: 5, y: 2, face: 1 };
  go(0, 'idle'); go(0, 'disk_full');
  const part = stageOf('disk_full').pet;
  assert.equal(SG.pet(rest, 600).pose, 'alert0');
  assert.deepEqual(plain(SG.pet(rest, 600)), { pose: 'alert0', x: 1, y: 2, face: -1 });
  assert.equal(SG.pet(hunt, 600), hunt);
  go(1900, 'disk_full'); assert.equal(SG.pet(rest, 1900).pose, part.loop.keys[0][1]);
  assert.equal(part.on[part.on.length - 1][1], part.loop.keys[0][1]);
  assert.equal(part.loop.keys[part.loop.keys.length - 1][1], part.loop.keys[0][1]);
  go(5000, 'idle'); assert.equal(SG.pet(rest, 5450).pose, 'alert1');
  SG.reset(); go(0, 'attack'); assert.equal(SG.pet(rest, 100), rest);
  assert.equal(SG.pet(null, 100), null);
});

/* The engine on the sandbox's page: frame(t, id, more) draws one and gives the creatures drawn. */
function engine(m) {
  m.KW.hooks = { t: undefined }; m.E.init(m.ctx); m.E.reset();
  return (t, id, more) => { m.images.length = 0; m.fills.length = 0; m.E.input = Object.assign({ w: state(id), is: 'camp', devices: [], tv: false, helmet: 'auto', acting: id === 'idle' ? [] : [id] }, more); m.E.draw(t); return m.images.filter(i => i.who !== 'pet').map(i => i.who.replace('creature.', '')); };
}

test('the engine keeps the scene until the creature has gone, adds no fly meanwhile, and puts the television away until the gate is down', () => {
  const frame = engine(M), seen = [], set = KW.devices.draw;
  KW.devices.draw = (t, s) => { seen.push([s.tv, s.w.id]); return set(t, s); };
  try {
    frame(0, 'idle');
    assert.deepEqual(frame(100, 'streaming', { tv: true, acting: ['streaming'] }), []);
    assert.equal(seen.pop()[0], true);
    frame(200, 'attack', { tv: true, acting: ['attack', 'streaming'] });
    assert.deepEqual(frame(5000, 'attack', { tv: true, acting: ['attack', 'streaming'] }), ['troll', 'gate']);
    assert.equal(M.E.scene(), 'battlement');
    assert.deepEqual(seen.pop(), [false, 'attack']);
    assert.deepEqual(frame(5100, 'streaming', { tv: true, acting: ['streaming'] }), ['troll', 'gate']);
    assert.equal(M.E.scene(), 'battlement');
    assert.deepEqual(seen.pop(), [false, 'attack']);
    frame(5100 + 2600, 'streaming', { tv: true, acting: ['streaming'] });
    assert.equal(seen.pop()[0], true);
  } finally { KW.devices.draw = set; }
});

test('the engine tells a stage what the browser asks for, gives the pet its part and the stage the sky\'s phase, fades the attack\'s tint with the way off, and forgets it all at a reset', () => {
  const m = page({ less: true }), still = engine(m);
  still(0, 'idle'); still(100, 'attack');
  const k = stageOf('attack').players[0].loop.keys[0];
  assert.deepEqual([m.SG.state(100).phase, m.images.find(i => i.who === 'creature.troll').y], ['loop', k.y], 'less motion: the loop\'s first moment, at once');
  still(200, 'idle'); assert.equal(m.E.scene(), 'camp', 'and no way off');
  const n = page(), frame = engine(n);
  // the pet's part
  frame(0, 'idle'); frame(100, 'disk_full'); frame(700, 'disk_full');
  assert.deepEqual(n.pets(), ['alert0']);
  // the phase: the ghost of the day is the paler one
  const sky = tod => ({ sky: { tod, wx: 'clear', wn: 'calm' } });
  for (const [phase, when] of [['day', 'day'], ['night', 'night']]) {
    const was = n.SG.light, got = []; n.SG.light = (t, p) => { got.push(p); return was(t, p); };
    const frameOf = n.KW.sky.frame; n.KW.sky.frame = (...a) => { const s = frameOf(...a); return s && Object.assign({}, s, { phase }); };
    n.E.reset(); frame(0, 'container_unhealthy', sky('12:00'));
    assert.deepEqual([got, plain(n.SG.cast(0).map(c => c.p.when))], [[phase], [when]]);
    n.SG.light = was; n.KW.sky.frame = frameOf;
  }
  // the attack's tint, over the width of the screen, at the same moment of its beat
  const tint = () => n.fills.filter(f => f.c === n.KW.draw.C.R1 && f.w === n.KW.view.HR - n.KW.view.HL).map(f => f.alpha), beat = 2 * Math.PI * 220;
  n.E.reset(); frame(0, 'attack'); frame(5 * beat - 500, 'attack');
  const full = t => .08 + .07 * Math.sin(t / 220);
  assert.equal(tint().length, 1); assert.ok(Math.abs(tint()[0] - full(5 * beat - 500)) < 1e-9);
  frame(5 * beat, 'idle'); frame(5 * beat + 1200, 'idle');
  assert.ok(Math.abs(tint()[0] - full(5 * beat + 1200) * .5) < 1e-9, 'half gone, half way through its 2,400 ms');
  // a reset, as the page turns to live data: the condition is one that was up already
  n.E.reset(); assert.equal(n.SG.state(9000), null);
  frame(9000, 'attack'); assert.equal(n.SG.state(9000).phase, 'loop');
});

test('while a way off holds the scene no event plays and no fly comes, and the next frame after it both do', () => {
  const frame = engine(M), E = M.E, flies = () => E.pet.flies().length + E.pet.catches().length, draw = M.KW.knight.draw;
  // whether the feast plays at t: the knight has the pie
  const feast = (t, at = t + 100) => { let food = 0; M.motion.now = t; E.fireEvent('feast'); M.KW.knight.draw = o => { food = o.food; return draw(o); }; try { E.draw(at); } finally { M.KW.knight.draw = draw; } return food === 1; };
  frame(0, 'attack'); frame(5000, 'idle');
  assert.equal(E.scene(), 'battlement');
  E.addFly(5000);
  assert.deepEqual([flies(), feast(5000)], [0, false]);
  assert.equal(feast(7390, 7400), false); assert.equal(E.scene(), 'camp');
  E.addFly(7400);
  assert.deepEqual([flies(), feast(7400)], [1, true]);
  // one that comes in the last moment of a hold is not kept for what follows in the same scene
  E.reset(); frame(0, 'attack', { is: 'battlement' }); frame(5000, 'idle', { is: 'battlement' });
  assert.deepEqual([feast(7390, 7400), feast(7400)], [false, true]);
  M.motion.now = 0; E.reset();
});

test('a condition the owner plays in another scene has that scene\'s stage, or none', () => {
  const frame = engine(M);
  assert.deepEqual(frame(0, 'disk_full'), ['rat']);
  assert.deepEqual(frame(100, 'disk_full', { scenes: { disk_full: 'yard' } }), []);
  assert.deepEqual([M.E.scene(), SG.state(100)], ['yard', null]);
  // and back: it was up already, so it is in its loop
  assert.deepEqual(frame(200, 'disk_full'), ['rat']);
  assert.equal(SG.state(200).phase, 'loop');
  // a warning cleared in the scene chosen holds nothing
  frame(300, 'disk_full', { scenes: { disk_full: 'yard' } }); frame(400, 'idle');
  assert.equal(M.E.scene(), 'camp');
});

test('the rats on the near floor are drawn after the scene, and a picture of a scene has no creature', () => {
  const frame = engine(M);
  frame(0, 'disk_full', { w: state('disk_full', { fifths: 5 }) });
  const who = frame(50, 'disk_full', { w: state('disk_full', { fifths: 5 }) });
  assert.deepEqual(who, ['rat', 'rat', 'rat', 'rat', 'rat']);
  const rats = M.images.filter(i => i.who !== 'pet');
  assert.equal(rats.slice(0, 3).every(i => i.y < 530) && rats.slice(3).every(i => i.y > 530), true);
  M.images.length = 0;
  const sc = KW.scenes.cellar, o = KW.knight.pose('disk_full', 0, false); o.floor = KW.view.HFL; o.x = sc.spot * KW.view.U;
  sc.draw(0, { w: state('disk_full'), devices: [], places: sc.places, tv: false, set: sc.tv || null, spot: o.x, kx: o.x, o, here: null, inBed: false, helmOff: false, strike: false, dx: 0, phase: 'night', fair: true, patron: { id: 'a', skin: null, hair: null, robe: null } });
  assert.deepEqual(M.images, []);
});

test('a creature that comes from the side is past the screen\'s edge at the start of its way on and the end of its way off, at every width', () => {
  const V = KW.view, was = [V.HL, V.HR];
  try {
    for (const [l, r] of [[-8, 968], [-61, 1021], [-228, 1188]]) {
      V.HL = l; V.HR = r;
      let n = 0;
      for (const id of Object.keys(SCENE)) for (const p of stageOf(id).players) for (const [part, i] of [['on', 0], ['off', p.off.length - 1]]) {
        if (!Array.isArray(p[part][i].x)) continue;
        n++;
        const k = SG.at(p[part], p[part][i].ms);
        assert.ok(p[part][i].x[0] === 'R' ? k.x >= r + 60 : k.x <= l - 60, `${id} ${part}: ${k.x}`);
      }
      assert.equal(n, 8);
    }
  } finally { [V.HL, V.HR] = was; }
});

test('a stage that throws while it is drawn is not played again, with one line and one fault, and the scene goes on', () => {
  const m = page(), frame = engine(m), C = m.KW.scenes.battlement.stages.attack.players[0].creature;
  const faults = () => m.KW.world.status.faults.filter(f => f.step === 'stage');
  m.lines.length = 0;
  // the pose's canvas, which the context refuses
  let asked = 0;
  const cv = C.pose('up'); Object.defineProperty(cv, 'who', { get() { asked++; throw new Error('no such picture'); } });
  frame(0, 'attack'); frame(50, 'attack'); frame(100, 'attack');
  assert.deepEqual(m.lines.filter(l => /stage/.test(l)), ['knightwatcher: the stage of attack in the scene battlement is not played: it threw while drawing: no such picture']);
  assert.deepEqual(plain(faults()).map(f => [f.scene, f.stage]), [['battlement', 'attack']]);
  assert.deepEqual(frame(200, 'attack'), []);
  // it is dropped: not drawn again, no creature and no gate in the way of the television, and nothing
  // to wait for when the condition clears
  assert.deepEqual([asked, m.SG.state(200), m.SG.tvAway('battlement')], [1, null, false]);
  frame(250, 'idle'); assert.equal(m.E.scene(), 'camp');
  // another stage of the scene plays
  assert.deepEqual(frame(300, 'wan_down'), ['crow']);
  // the packs started again: it stays off
  m.KW.world.start(TEXTS, true);
  assert.equal('attack' in m.KW.scenes.battlement.stages, false);
  assert.equal('wan_down' in m.KW.scenes.battlement.stages, true);
});

test('a page drawn from code plays no stage', () => {
  const m = page({ code: true }), frame = engine(m);
  for (const id of Object.keys(SCENE)) { frame(0, 'idle'); assert.deepEqual(frame(100, id), []); assert.equal(m.SG.state(100), null); }
});
