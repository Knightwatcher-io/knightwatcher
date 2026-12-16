// The contact sweep of the creatures the medieval world's stages play (docs/tests.md, The creatures'
// contact sweep): every 50 ms of each stage's way on, its loop and its way off, by day and by night,
// with a way off begun at every whole second of the loop and every 300 ms of the way on, and one that
// another condition in the scene brings on, each creature's drawn pixels against what
// must stay to be seen: the knight with five weapons and three builds at both ends of the patrol and
// every 40 pixels between, the words and the clock at the default size, the devices up or gone, the
// decor places, the television, the pet, the tally, the lectern and the other creatures. None may
// touch another but for the passings named in LET, each with its most. Run with:
// node --test tests/web/stages-contact.test.js
//
// The page's scripts run under Node in a sandbox, the creatures placed by stages.js itself, as the
// engine asks it frame by frame. What is drawn is kept as filled pixels, not boxes, but for the
// places kept for something else: a decor place, a trophy place, the tally and the lectern are their
// whole boxes.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const L = require('../../tools/contact-sweep/lib.js');

const W = 960, H = 600, STEP = 50;
const BASE_TEXT = fs.readFileSync(path.join(L.WEB, 'packs/base.pack.json'), 'utf8');
const SCENES = JSON.parse(L.MEDIEVAL).pack.scenes;
const SCRIPTS = [...fs.readFileSync(path.join(L.WEB, 'index.html'), 'utf8').matchAll(/<script src="([^"?]+)"><\/script>/g)].map(m => m[1])
  .filter(s => !s.startsWith('packs/') && !['js/settings.js', 'js/demo.js', 'js/main.js'].includes(s));
const ARMS = Object.keys(L.ITEMS), LOOKS = ARMS.flatMap(a => Object.keys(L.BUILDS).map(b => [a, b]));

/* The page, with paint(fn) the grid of pixels fn fills. */
function load() {
  let grid = new Uint8Array(W * H);
  const fill = (x, y, w, h) => { for (let j = Math.max(0, Math.floor(y)); j < Math.min(H, y + h); j++) for (let i = Math.max(0, Math.floor(x)); i < Math.min(W, x + w); i++) grid[j * W + i] = 1; };
  const ctx = new Proxy({}, { set: () => true, get: (_, k) => (k === 'fillRect' ? fill : k === 'drawImage' ? (cv, x, y, w) => { if (w === undefined) fill(x, y, cv.width, cv.height); } : () => ({ addColorStop() {} })) });
  const box = vm.createContext({ window: {}, console: { info() {}, warn() {}, log() {} }, performance: { now: () => 0 }, setTimeout, clearTimeout, document: { createElement: () => L.fakeCanvas() } });
  for (const f of SCRIPTS) { if (box.window.KW) box.KW = box.window.KW; vm.runInContext(fs.readFileSync(path.join(L.WEB, f), 'utf8'), box, { filename: f }); }
  const KW = box.window.KW;
  KW.hooks = { frozen: true, t: 0 };
  KW.knight.start([BASE_TEXT, L.MEDIEVAL], true, { look: {} });
  KW.world.start([BASE_TEXT, L.MEDIEVAL], true);
  KW.draw.setCtx(ctx);
  const paint = fn => { grid = new Uint8Array(W * H); KW.draw.setCtx(ctx); fn(); return grid; };
  return { KW, paint, quiet: new Proxy({}, { set: () => true, get: () => () => ({ addColorStop() {} }) }) };
}
const M = load(), { KW, paint } = M, SG = KW.stages;
const STAGES = Object.keys(SCENES).flatMap(s => Object.keys(SCENES[s].stages || {}).map(c => [c, s]));
const state = id => (id === 'idle' ? KW.state.IDLE : Object.assign({ id, hl: '', sub: '', fifths: 5 }, KW.state.CONDITIONS[id]));

/* ---- What must stay to be seen ---------------------------------------------------------------- */
const boxed = (x0, y0, x1, y1) => { const g = new Uint8Array(W * H); for (let y = Math.max(0, y0); y < Math.min(H, y1); y++) g.fill(1, y * W + Math.max(0, x0), y * W + Math.min(W, x1)); return g; };
const placeBox = p => (KW.pack.hangs(p.kind) ? [p.x - p.w / 2, p.y, p.x + p.w / 2, p.y + p.h] : [p.x - p.w / 2, p.y - p.h, p.x + p.w / 2, p.y]);
/* Every pixel the knight fills in the condition id, in the five weapons and the three builds: the
   pose the engine gives it, drawn at its spot, and that shifted to both ends of the patrol and every
   40 pixels between. Where an act walks it, as the crates of a full disk do, its own walk is enough,
   and in bed it is the bed's. */
function knightIn(id, scene) {
  const K = KW.knight, E = KW.engine, sc = KW.scenes[scene], U = KW.view.U, all = new Uint8Array(W * H), xs = [sc.spot * U, ...(sc.rounds || []).map(r => r.x * U)], at = [];
  if (id === 'container_unhealthy') return paint(() => { const s = frame(id, scene); for (let t = 0; t < 6000; t += 300) { if (sc.act) sc.act(t, s); sc.draw(t, s); } }).map((v, i) => (i % W < 420 ? v : 0));
  if (id === 'disk_full') at.push(0); else { for (let x = Math.min(...xs); x < Math.max(...xs); x += 40) at.push(x - sc.spot * U); at.push(Math.max(...xs) - sc.spot * U); }
  const end = id === 'disk_full' ? 60000 : 6000, every = id === 'disk_full' ? 400 : 120, draw = K.draw;
  for (const [arm, build] of LOOKS) {
    K.start([BASE_TEXT, L.MEDIEVAL], true, { look: Object.assign({ build: 'kw.base/build.' + build }, L.ITEMS[arm] ? { items: L.ITEMS[arm] } : {}) });
    const poses = [], keep = K.draw;
    K.draw = o => { poses.push(Object.assign({}, o)); };
    KW.hooks = { frozen: true, t: 0 };
    E.init(M.quiet); E.reset(); E.input = { w: state(id), is: 'auto', devices: [], tv: false, helmet: 'auto' };
    for (let t = 0; t < end; t += every) { KW.hooks.t = t; E.draw(t); }
    K.draw = keep;
    const g = paint(() => { for (const o of poses) K.draw(o); });
    for (const dx of at) for (let y = 0; y < H; y++) for (let x = Math.max(0, dx); x < Math.min(W, W + dx); x++) if (g[y * W + x - dx]) all[y * W + x] = 1;
  }
  K.draw = draw;
  return all;
}
const frame = (id, scene) => { const sc = KW.scenes[scene], w = state(id), inBed = id === 'container_unhealthy' && !!sc.bed, o = KW.knight.pose(id, 0, false); o.floor = KW.view.HFL; o.helmet = !inBed; o.x = sc.spot * KW.view.U;
  return { w, devices: [], places: sc.places, tv: false, set: sc.tv || null, spot: o.x, kx: o.x, o, here: null, inBed, helmOff: inBed, strike: false, dx: 0, phase: 'night', fair: true, patron: { id: 'a', skin: null, hair: null, robe: null } }; };
const mirrored = (g, x) => g.map((_, i) => { const X = 2 * x - 1 - i % W; return X >= 0 && X < W ? g[i - i % W + X] : 0; });
/* The words over a scene at the default size, with 6 pixels about them, measured on a 960 by 600
   wall: the headline and its detail line, the badges under them and the clock. */
const WORDS = [[7, 0, 565, 105], [7, 100, 954, 147], [7, 140, 191, 192], [751, 0, 952, 90]];
/* What the stage of the condition id must keep clear of: [name, its pixels]. */
function zones(id, scene) {
  const sc = KW.scenes[scene], v = SCENES[scene], P = KW.props, out = [];
  out.push(['the knight', knightIn(id, scene)]);
  for (const [i, b] of WORDS.entries()) out.push([i === 3 ? 'the clock' : 'the words', boxed(...b)]);
  for (const [p, pl] of Object.entries(sc.places)) for (const k of { pie: ['pi'], high: ['camera'], ground: ['machine', 'vm', 'box'] }[pl.cls]) {
    const g = paint(() => { for (const ok of [true, false]) for (const t of [0, 250, 900, 1700, 2300, 3100]) for (const part of ['still', 'moving']) P.KINDS[k].draw(pl.x, pl.y, t, ok, part); }), g2 = pl.flip ? mirrored(g, pl.x) : g;
    const q = paint(() => KW.sprites.mark(pl.x, pl.y - P.KINDS[k].mark, '?'));
    out.push(['device ' + p, g2.map((a, i) => a | q[i])]);
  }
  for (const [p, pl] of Object.entries(v.decor || {})) out.push(['decor place ' + p, boxed(...placeBox(pl))]);
  const [tx, ty, tw, th] = sc.tally; out.push(['the tally', boxed(tx, ty, tx + tw, ty + th)]);
  if (sc.lectern) { const [x, y, w, h] = sc.lectern; out.push(['the lectern', boxed(x, y, x + w, y + h)]); }
  if (sc.tv && sc.tv.stand !== 'none' && v.stages[id].tv !== false) out.push(['the television', paint(() => (KW.tv || P.TV).draw(sc.tv.x, 530, 0, sc.tv.stand))]);
  const pet = KW.cast.pets[Object.keys(KW.cast.pets)[0]], sp = pet && pet.spots[scene], rest = sp && (id === 'container_unhealthy' && sp.bed ? sp.bed : sp);
  if (rest) {
    const part = v.stages[id].pet, poses = new Set(['rest']);
    if (part) for (const k of [...part.on, ...part.loop.keys, ...part.off]) poses.add(k[1]);
    const g = new Uint8Array(W * H);
    for (const p of poses) lay(g, L.spriteOf(pet.pose(undefined, p)), pet.anchor, rest.rest[0], rest.rest[1], rest.face < 0);
    out.push(['the pet', g]);
  }
  return out;
}
/* The pixels of the widest figures a tally writes, in the scene. */
function figures(scene) {
  const F = KW.draw.font, wrote = [], sc = KW.scenes[scene], s = frame('idle', scene);
  KW.world.useRealm({ total: '88,888', rate: '+888/h', met: 6 });
  KW.draw.font = Object.assign({}, F, { text: (...a) => { wrote.push(a); } });
  try { paint(() => sc.paint(s)); } finally { KW.draw.font = F; KW.world.useRealm(null); }
  return paint(() => { for (const a of wrote) F.text(...a); });
}
function lay(g, s, [ax, ay], X, Y, flip) {
  for (let j = 0; j < s.h; j++) for (let i = 0; i < s.w; i++) if (s.px[j * s.w + i]) { const x = X + (flip ? ax - i - 1 : i - ax), y = Y + j - ay; if (x >= 0 && y >= 0 && x < W && y < H) g[y * W + x] = 1; }
}

/* ---- The creatures ------------------------------------------------------------------------------ */
/* The pixels of a creature's pose, from its feet, its shadow on the floor apart: a fill with an
   alpha of under a half. */
const solid = new WeakMap();
function pixels(C, name) {
  const cv = C.pose(name);
  if (!solid.has(cv)) {
    const s = L.spriteOf(cv), out = [];
    for (let j = 0; j < s.h; j++) for (let i = 0; i < s.w; i++) { const k = s.px[j * s.w + i], c = k ? s.cols[k - 1] : '', a = /^rgba\(.*,\s*([\d.]+)\)$/.exec(c); if (k && !(a && Number(a[1]) < 0.5)) out.push([i - C.anchor[0], j - C.anchor[1]]); }
    solid.set(cv, out);
  }
  return solid.get(cv);
}
/* The passings let through: [condition, the player, the zone's beginning, the phases, the most
   pixels]. A creature that goes by behind a device, the pet or its own gate is drawn under it. */
const LET = [
  ['disk_full', '', 'device ', 'on off', 2500],            // the rats run in and out behind the devices on the floor
  ['disk_full', '', 'another creature', 'on off', 2500],   // two run in, or out, past each other
  ['disk_full', 'creature.rat 2', 'the pet', 'off', 5],         // an ear over the cat's tail as it starts
  ['disk_full', 'creature.rat 2', 'the television', 'on off', 10], // its tail behind the set's crate
  ['wan_down', '', 'device h1', 'on off', 3200],           // the crow flies behind the owl on its post
  ['attack', 'creature.gate', 'the pet', 'on loop off', 140],   // its whiskers lie over the gate's left post
  ['attack', 'creature.troll', 'the pet', 'on loop off', 2000], // it sleeps on the wall before the troll
  ['attack', '', 'another creature', 'on loop off', 99999],     // the troll stands behind its gate
  ['container_unhealthy', '', 'device h1', 'on off', 200]       // its arm passes behind the owl as it fades
];

for (const [id, scene] of STAGES) {
  test(`${id} in the ${scene}: no creature covers what must stay to be seen, in its way on, its loop and a way off begun at any second of it`, () => {
    const Z = zones(id, scene), bits = [new Uint32Array(W * H), new Uint32Array(W * H)], most = new Map(), w = state(id), idle = state('idle'), taker = state('cpu_hot');
    assert.ok(Z[0][1].some(v => v), 'the knight is there to be kept clear of');
    assert.ok(Z.length <= 64);
    Z.forEach(([, g], z) => { for (let i = 0; i < g.length; i++) if (g[i]) bits[z >> 5][i] |= 1 << (z & 31); });
    /* One frame: every creature cast at t, counted against each zone and the other creatures. */
    const look = (t, phase, ms) => {
      const who = new Uint8Array(W * H), hits = new Uint32Array(64);
      SG.cast(t).forEach(({ p, k }, n) => {
        if (k.alpha <= 0) return;
        hits.fill(0); let other = 0;
        const X = Math.round(k.x), Y = Math.round(k.y);
        for (const [dx, dy] of pixels(p.creature, k.pose)) {
          const x = X + (k.flip ? -dx - 1 : dx), y = Y + dy;
          if (x < 0 || y < 0 || x >= W || y >= H || (p.behind && !p.behind.some(([a, b, top]) => x >= a && x < b && y < top))) continue;
          const i = y * W + x;
          for (let b = 0; b < 2; b++) for (let v = bits[b][i]; v; v &= v - 1) hits[b * 32 + 31 - Math.clz32(v & -v)]++;
          if (who[i] && who[i] !== n + 1) other++; else who[i] = n + 1;
        }
        const note = (z, c) => { const key = [p.who, p.min, z, phase].join('|'), q = most.get(key); if (!q || c > q.n) most.set(key, { n: c, who: p.who, min: p.min, z, phase, ms, x: X, y: Y }); };
        Z.forEach(([z], j) => { if (hits[j]) note(z, hits[j]); });
        if (other) note('another creature', other);
      });
    };
    const stage = KW.scenes[scene].stages[id], on = Math.max(...stage.players.map(p => p.on[p.on.length - 1].ms)), off = Math.max(...stage.players.map(p => p.off[p.off.length - 1].ms)), turn = Math.max(...stage.players.map(p => p.loop.period));
    const go = (t, s, acting) => { SG.step(t, s, acting, scene, { frozen: false, still: false }); };
    for (const light of ['day', 'night']) {
      SG.reset(); go(0, idle, []);
      for (let t = STEP; t <= STEP + on + turn; t += STEP) { go(t, w, [id]); SG.light(t, light); look(t, t < STEP + on ? 'on' : 'loop', t < STEP + on ? t - STEP : t - STEP - on); }
      // the way off: left alone, or with the scene taken over by another condition, which it goes on
      // beside
      const leaves = (t, name, next, acting) => { for (let ms = 0; ms <= off; ms += STEP) { go(t + ms, next, acting); look(t + ms, 'off', name + '+' + ms); } };
      for (let from = 0; from < turn; from += 1000) for (const [next, acting] of [[idle, []], [taker, ['cpu_hot']]]) {
        SG.reset(); go(0, w, [id]); SG.light(0, light); go(from, w, [id]); SG.light(from, light);
        leaves(from, from, next, acting);
      }
      for (let from = STEP; from < on; from += 300) {
        SG.reset(); go(0, idle, []); go(STEP, w, [id]); SG.light(STEP, light); go(STEP + from, w, [id]);
        leaves(STEP + from, 'on ' + from, idle, []);
      }
    }
    const bad = [];
    for (const q of most.values()) {
      const a = LET.find(r => r[0] === id && (q.who + ' ' + q.min).startsWith(r[1]) && q.z.startsWith(r[2]) && r[3].split(' ').includes(q.phase));
      if (!a || q.n > a[4]) bad.push(`${q.who} ${q.min}, ${q.phase}, over ${q.z}: ${q.n} px at ${q.ms} ms, its feet at ${q.x}, ${q.y}`);
    }
    assert.deepEqual(bad.sort(), []);
  });
}

test('a creature that stands behind something shows no pixel before it rises, nor once it has gone', () => {
  let n = 0;
  for (const [id, scene] of STAGES) for (const p of KW.scenes[scene].stages[id].players) {
    if (!p.behind) continue;
    for (const [part, k] of [['on', p.on[0]], ['off', p.off[p.off.length - 1]]]) for (const name of k.pose.slice(0, 2)) {
      n++;
      // its shadow and its softest pixels too, all that is drawn
      const s = L.spriteOf(p.creature.pose(name)), [ax, ay] = p.creature.anchor; let shown = 0;
      for (let j = 0; j < s.h; j++) for (let i = 0; i < s.w; i++) if (s.px[j * s.w + i]) {
        const x = k.x + (k.flip ? ax - i - 1 : i - ax), y = k.y + j - ay;
        if (p.behind.some(([a, b, top]) => x >= a && x < b && y < top)) shown++;
      }
      assert.equal(shown, 0, `${p.who} ${p.min}, the ${part === 'on' ? 'first' : 'last'} of its way ${part}`);
    }
  }
  assert.equal(n, 10);
});

test('a pet\'s part on a stage keeps it off the tally\'s figures for the whole of its loop', () => {
  let parts = 0;
  for (const [id, scene] of STAGES) {
    const part = SCENES[scene].stages[id].pet;
    if (!part) continue;
    parts++;
    const ink = figures(scene), pet = KW.cast.pets[Object.keys(KW.cast.pets)[0]], at = pet.spots[scene];
    assert.ok(ink.reduce((n, v) => n + v, 0) > 300, 'the figures are there');
    for (const pose of new Set(part.loop.keys.map(k => k[1]))) {
      const g = new Uint8Array(W * H);
      lay(g, L.spriteOf(pet.pose(undefined, pose)), pet.anchor, at.rest[0], at.rest[1], at.face < 0);
      assert.equal(g.reduce((n, v, i) => n + (v & ink[i]), 0), 0, `${id}: the pet in ${pose}`);
    }
  }
  assert.equal(parts, 1);
});
