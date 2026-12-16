/* Knightwatcher: the sky, the weather, the light and the shadows (docs/page.md, The sky). From the
   sun times the state file gives and the page's own clock it works out the phase (dawn, day, dusk
   or night), where the sun and the moon stand, and the crossfades; it keeps the slow state (snow
   lying, wet ground, the rainbow's timer); and it draws, for a scene that gives them:

   - the sky, painted once per state into a canvas of its own: a smooth gradient through the
     phase's stops with an ordered dither, the sun with its bloom, the moon lit by its phase with a
     halo, the rainbow, the stars, all written as pixels;
   - the backdrop, painted once per state: the scene's still layers with the phase's grade and the
     weather's, the sky's box cleared by the mark so the sky shows through, the haze, the wet ground
     and the snow lying, then a pass over its pixels for the golden light, the lamps' pools and the
     window's light;
   - the moving weather: clouds, what falls, splashes, fog banks, smoke, ripples, the flash;
   - the shadows: one layer of the scene's casters and the figures, multiplied over the floor.

   The still layers are painted ahead, in slices of at most SLICE_MS of work a frame, so a new
   state never hitches a frame (docs/page.md, The still layers). With time frozen (t=) every layer
   is painted at once.

   A scene gives its parts as data: sky (where its sky is, its night, its stars and moon, or its
   window), light (its floor, its lights and the shapes that cast shadows) and ground (where weather
   lands), in the form of pack format 1.5 (docs/worlds.md), scalars as numbers or term objects over
   the screen's edges. The code scenes carry the same data as the medieval world's pack. The world
   gives the sky set, sky.medieval here in code, which world.js replaces with the world's own.

   Everything above the drawing is pure and loads under Node, for pack.js's costs and the tests. */
(function (KW) {
  'use strict';
  const D = KW.draw || {}, V = KW.view || {};
  const has = (o, k) => o !== null && typeof o === 'object' && Object.prototype.hasOwnProperty.call(o, k);
  const isObj = v => v !== null && typeof v === 'object' && !Array.isArray(v);
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const freeze = v => { if (v && typeof v === 'object' && !Object.isFrozen(v)) { Object.values(v).forEach(freeze); Object.freeze(v); } return v; };

  /* ---- The lists and the engine's constants ----------------------------------------------------- */
  const PHASES = Object.freeze(['dawn', 'day', 'dusk', 'night']);
  const STATES = Object.freeze(['clear', 'cloud', 'overcast', 'fog', 'drizzle', 'rain', 'heavy_rain', 'sleet', 'snow', 'thunder']);
  const WINDS = Object.freeze(['calm', 'breezy', 'strong']);
  const TONES = Object.freeze(['fair', 'storm', 'snow']);
  const KINDS = Object.freeze(['lamp', 'fire', 'window']);
  const FALLS = Object.freeze(['streak', 'pellet', 'flake']);
  /* Dawn and dusk are the WINDOW minutes either side of a sunrise and a sunset: the owner's choice,
     not world data. */
  const WINDOW = 30 * 60000;
  const MIN = 60000;
  /* A step of the clock past which the slow state starts again rather than catching up. */
  const JUMP = 10 * MIN;
  /* With time frozen and no tod=, the sky's clock stands at 22:00 on 3 December 2026, local, so a
     shot's moon is the same whatever day it is taken. */
  const FROZEN = { y: 2026, m: 11, d: 3, h: 22 };
  /* The most work a frame gives to painting still layers ahead, in ms. */
  const SLICE_MS = 4;
  /* The most canvases kept of each kind: now, fading out, painted ahead, one spare. */
  const KEEP = 4;
  /* The limits of format 1.5 (docs/worlds.md, Costs and limits): blits in one frame, and pixel
     visits to repaint one state's still layers, at the widest screen the checks assume. */
  const LIMITS = Object.freeze({ blits: 256, visits: 4000000, fills: 16000, glows: 24, ledges: 128, casters: 96, ledgeWidth: 2912, stillFills: 200000 });
  /* The screen the costs are worked out at: 1 400 by 600, the widest the caps allow, its canvas
     1 432 wide with the 32 of sway. */
  const WIDE = Object.freeze({ HL: -236, HR: 1196, HT: -2, HW: 960, HH: 600, HFL: 530, LW: 1400, LH: 600, X0: 220, Y0: 0 });

  /* ---- The medieval world's sky set, in code ---------------------------------------------------
     As web/packs/medieval.pack.json gives it in skies["sky.medieval"]: the approved look of the
     mock-up (plan/weather), every value as it was approved. tests/web/sky.test.js holds the two
     equal. */
  const MEDIEVAL = freeze({
    name: 'Medieval',
    phases: {
      dawn: { stops: [[0, '#22336c'], [0.42, '#6a68a4'], [0.74, '#d695a6'], [1, '#f8d2a0']], stars: 0.3, starsTop: 0.4, moon: 0.45, sun: true, lamps: true, fire: 0.8,
        grade: { gamma: 1.5, gain: [1.06, 1, 1.02], sat: 0.9, air: ['#e8b9a6', 0.07] },
        cloud: { fair: ['#ffd2bd', '#a77d97'], storm: ['#8a7d8f', '#564b60'], snow: ['#e8d3d0', '#b29ba3'] },
        rain: '#e6cfd2', snow: '#ffe9e4', lying: '#dcc8cc', fog: '#cdb1ae', window: ['#ffb08a', 0.22], shadow: '#6a4a78', reflect: '#c792a6' },
      day: { stops: [[0, '#1c58c0'], [0.55, '#4f90de'], [1, '#b3d8f5']], stars: 0, moon: 0, sun: true, lamps: false, fire: 0.45,
        grade: { gamma: 2, gain: [1.06, 1.04, 0.95], sat: 0.95, air: ['#9cc6ee', 0.16] },
        cloud: { fair: ['#ffffff', '#c6d3e2'], storm: ['#8a929d', '#5f6772'], snow: ['#dde2e8', '#aeb7c2'] },
        rain: '#dfe8f4', snow: '#ffffff', lying: '#eef2f8', fog: '#c2c8cf', window: ['#fff1cc', 0.26], shadow: '#4c5f94', reflect: '#9cc3ea' },
      dusk: { stops: [[0, '#0f1744'], [0.38, '#392e66'], [0.72, '#a24c6c'], [1, '#f27a3a']], stars: 0.4, starsTop: 0.45, moon: 0.45, sun: true, lamps: true, fire: 0.8,
        grade: { gamma: 1.3, gain: [1.14, 0.95, 0.95], sat: 0.95 },
        cloud: { fair: ['#ffae86', '#6f4a74'], storm: ['#6d5868', '#3d3246'], snow: ['#a8929f', '#6d5a6c'] },
        rain: '#cdb0c4', snow: '#f2dcec', lying: '#b8a2b8', fog: '#9c88a0', window: ['#ff9a6a', 0.22], shadow: '#5a3a6a', reflect: '#b25a6a' },
      night: { stops: null, stars: 1, moon: 1, sun: false, lamps: true, fire: 1, grade: null,
        cloud: { fair: ['#2c3552', '#1a2038'], storm: ['#1e2333', '#10131d'], snow: ['#2c3245', '#1b2030'] },
        rain: '#8494b4', snow: '#cdd5e6', lying: '#7a85a2', fog: '#2e3445', window: ['#6f9eff', 0.16], shadow: '#3c4266', reflect: '#1b2850' }
    },
    sun: {
      high: { r: 34, core: '#ffffff', rim: '#fff0b8', bloom: ['#fff3c8', 0.75, 210], halo: ['#ffffff', 0.9, 2.1] },
      low: { r: 46, core: '#fff6d8', rim: '#ff9e4c', bloom: ['#ff8a40', 0.75, 300], halo: ['#ffd8a0', 0.8, 1.8], band: ['#ff9a50', 0.4] }
    },
    moon: { lit: ['#fffbe6', '#fff3a8', '#e6d47e'], halo: ['#cfdcff', 0.2, 2.6] },
    light: { gold: ['#ffb060', 0.26], pool: ['#ffb048', 0.2], rainbow: ['#ff4a3d', '#ff9a3d', '#ffe05a', '#6fd06a', '#5a8cff', '#9a6aff'] },
    weather: {
      clear: { stars: 1, moon: 1, sun: 1, ambient: 0.15 },
      cloud: { stars: 0.6, moon: 1, sun: 1, ambient: 0.2, clouds: { per: 6, tone: 'fair', size: [0.8, 1.25] } },
      overcast: { ambient: 0.22, sky: ['storm', 0.85], grade: { mul: 0.8, sat: 0.7 }, clouds: { per: 8, tone: 'storm', size: [1.1, 1.6] } },
      fog: { stars: 0.15, moon: 0.3, sun: 0.35, ambient: 0.12, sky: ['fog', 0.62], grade: { mul: 0.95, sat: 0.6 }, haze: [0.62, 0.12], banks: { far: 7, near: 6 } },
      drizzle: { ambient: 0.2, sky: ['storm', 0.75], grade: { mul: 0.84, sat: 0.72 }, clouds: { per: 6, tone: 'storm', size: [1.1, 1.5] }, pane: 6, wets: true,
        fall: [{ layer: 'far', kind: 'streak', per: 1.6, len: 4, speed: 200, a: 0.28 }, { layer: 'near', kind: 'streak', per: 2.2, len: 6, speed: 260, a: 0.42 }] },
      rain: { ambient: 0.18, sky: ['storm', 0.85], grade: { mul: 0.76, sat: 0.66 }, clouds: { per: 7, tone: 'storm', size: [1.2, 1.7] }, pane: 12, splash: 30, wets: true,
        fall: [{ layer: 'far', kind: 'streak', per: 3.8, len: 8, speed: 420, a: 0.3 }, { layer: 'near', kind: 'streak', per: 4.2, len: 13, speed: 540, a: 0.5 }] },
      heavy_rain: { ambient: 0.16, sky: ['storm', 0.92], grade: { mul: 0.66, sat: 0.58 }, clouds: { per: 8, tone: 'storm', size: [1.3, 1.8] }, pane: 20, splash: 60, haze: [0.22, 0.04], wets: true,
        fall: [{ layer: 'far', kind: 'streak', per: 6.5, len: 11, speed: 560, a: 0.32 }, { layer: 'near', kind: 'streak', per: 7.5, len: 19, speed: 700, a: 0.52 }] },
      sleet: { ambient: 0.18, sky: ['storm', 0.85], grade: { mul: 0.8, sat: 0.6 }, clouds: { per: 7, tone: 'storm', size: [1.2, 1.6] }, pane: 8, splash: 14, wets: true,
        fall: [{ layer: 'far', kind: 'pellet', per: 2.6, len: 2, speed: 330, a: 0.5 }, { layer: 'near', kind: 'streak', per: 2.6, len: 9, speed: 480, a: 0.45 }, { layer: 'near', kind: 'pellet', per: 2.2, len: 3, speed: 400, a: 0.85 }] },
      snow: { ambient: 0.2, sky: ['snow', 0.82], grade: { mul: 0.95, sat: 0.6, lift: 0.08 }, clouds: { per: 6, tone: 'snow', size: [1.2, 1.6] }, settle: true,
        fall: [{ layer: 'far', kind: 'flake', per: 6, len: 2, speed: 34, a: 0.75 }, { layer: 'near', kind: 'flake', per: 5, len: 3, speed: 52, a: 0.95 }] },
      thunder: { ambient: 0.16, sky: ['storm', 0.94], grade: { mul: 0.6, sat: 0.55 }, clouds: { per: 8, tone: 'storm', size: [1.4, 1.9] }, pane: 20, splash: 60, haze: [0.18, 0.04], wets: true,
        fall: [{ layer: 'far', kind: 'streak', per: 6, len: 11, speed: 560, a: 0.32 }, { layer: 'near', kind: 'streak', per: 7, len: 19, speed: 700, a: 0.52 }],
        flash: { every: 9000, jitter: 4000, bolt: 200, keys: [[0, 1], [60, 0.15], [120, 0.8], [200, 0.5], [650, 0]], colour: '#eef4ff', core: '#f4f8ff', glow: '#cfe0ff' } }
    },
    wind: {
      calm: { slant: 0, drift: 0.08, sway: 7, cloud: 3, lean: 0, push: 0, speed: 1, trees: 0.6 },
      breezy: { slant: 0.3, drift: 0.6, sway: 5, cloud: 10, lean: 0.16, push: 22, speed: 1.08, trees: 1.8 },
      strong: { slant: 0.75, drift: 1.7, sway: 3, cloud: 26, lean: 0.34, push: 60, speed: 1.2, trees: 4 }
    },
    slow: { fade: 1.5, snowBuild: 60, snowMelt: 120, wet: 10, dry: 45, rainbow: 20 }
  });

  /* A sky set with every field a phase or a weather state leaves out at its default (docs/worlds.md,
     A sky set), so the drawing reads each field without asking. */
  const PHASE_DEF = { stars: 0, starsTop: 1, moon: 0, sun: false, lamps: false, fire: 1, grade: null };
  const STATE_DEF = { stars: 0, moon: 0, sun: 0, ambient: 0, sky: null, grade: null, clouds: null, haze: null, banks: null, fall: [], splash: 0, pane: 0, wets: false, settle: false };
  function complete(set) {
    const out = { name: set.name, phases: {}, sun: set.sun, moon: set.moon, light: set.light, weather: {}, wind: set.wind, slow: set.slow };
    for (const p of PHASES) out.phases[p] = Object.assign({}, PHASE_DEF, set.phases[p]);
    for (const s of STATES) out.weather[s] = Object.assign({}, STATE_DEF, set.weather[s]);
    return freeze(out);
  }

  /* ---- Terms ------------------------------------------------------------------------------------
     A scalar of a scene's sky, light or ground is a number, or a term object of c and the screen's
     edges L, R, T and W, added up in the order written, as world.js adds them, so a term gives the
     same bits as the code it replaces. v is the view: { HL, HR, HT }. */
  function val(q, v) {
    if (typeof q === 'number') return q;
    let s = 0, first = true;
    for (const k of Object.keys(q)) {
      let x;
      if (k === 'c') x = q.c;
      else if (q[k] === 0) continue;
      else x = q[k] * (k === 'L' ? v.HL : k === 'R' ? v.HR : k === 'T' ? v.HT : v.HR - v.HL);
      s = first ? x : s + x; first = false;
    }
    return s;
  }
  const pt = (p, v) => [val(p[0], v), val(p[1], v)];
  /* The xs of a row, as a tile of a scene runs them: from Math.floor(from / step) * step + phase while
     below to. */
  function rowXs(e, v) {
    const from = val(e.from, v), to = val(e.to, v), out = [];
    for (let x = Math.floor(from / e.step) * e.step + e.phase; x < to && out.length < 512; x += e.step) out.push(x);
    return out;
  }

  /* How many ledges and casters a scene's rows lay out on the view v, before any cap, and the widest
     ledge: what the pack library holds to LIMITS.ledges, LIMITS.casters and LIMITS.ledgeWidth, at
     the extremes of the screens its checks assume (pack.js). */
  function laidOut(sc, v) {
    const out = { ledges: 0, casters: 0, width: 0 };
    for (const c of (sc && sc.light && sc.light.casters) || []) out.casters += c.every ? rowXs(c.every, v).length : 1;
    for (const l of (sc && sc.ground && sc.ground.ledges) || []) {
      if (Array.isArray(l)) { out.ledges++; out.width = Math.max(out.width, val(l[2], v)); }
      else if (l.slope) out.ledges++;
      else { out.ledges += rowXs(l.every, v).length * l.at.length; for (const a of l.at) out.width = Math.max(out.width, val(a[2], v)); }
    }
    return out;
  }

  /* The parts of a scene worked out on the view v: its sky, light and ground with every scalar a
     number and every row (a caster's or a ledge's every) laid out. null for a part it does not give. */
  function partsOf(sc, v) {
    v = v || V;
    const out = { sky: null, light: null, ground: null };
    if (sc && sc.sky) {
      const s = sc.sky, b = s.box;
      out.sky = {
        box: { p: pt(b.p, v), w: val(b.w, v), h: val(b.h, v) },
        night: s.night,
        stars: Object.assign({}, s.stars, { p: pt(s.stars.p, v), w: val(s.stars.w, v), h: val(s.stars.h, v) }),
        twinkle: s.twinkle ? Object.assign({}, s.twinkle, { p: pt(s.twinkle.p, v), w: val(s.twinkle.w, v), h: val(s.twinkle.h, v) }) : null,
        moon: s.moon, horizon: has(s, 'horizon') ? val(s.horizon, v) : null,
        window: s.window ? { panes: s.window.panes, scale: s.window.scale } : null
      };
    }
    if (sc && sc.light) {
      const l = sc.light, casters = [];
      for (const c of l.casters || []) {
        const base = val(c.base, v), pts = c.pts.map(p => [val(p[0], v), p[1]]);
        if (c.every) for (const x of rowXs(c.every, v)) { if (casters.length < LIMITS.casters) casters.push({ pts: pts.map(p => [p[0] + x, p[1]]), base }); }
        else if (casters.length < LIMITS.casters) casters.push({ pts, base });
      }
      out.light = { floor: [val(l.floor[0], v), val(l.floor[1], v)], indoor: l.indoor === true, lights: (l.lights || []).map(L => [val(L[0], v), val(L[1], v), L[2], L[3]]), casters };
    }
    if (sc && sc.ground) {
      const g = sc.ground, ledges = [];
      // the ledges laid out, at most LIMITS.ledges of them, each at most LIMITS.ledgeWidth wide, as
      // the pack library holds a pack to (pack.js)
      const ledge = (x, y, w, d) => { if (ledges.length < LIMITS.ledges) ledges.push([x, y, Math.min(w, LIMITS.ledgeWidth), d]); };
      for (const l of g.ledges || []) {
        if (Array.isArray(l)) ledge(val(l[0], v), val(l[1], v), val(l[2], v), l[3]);
        else if (l.slope) { if (ledges.length < LIMITS.ledges) ledges.push({ slope: l.slope.map(q => val(q, v)) }); }
        else for (const x of rowXs(l.every, v)) for (const a of l.at) ledge(x + val(a[0], v), val(a[1], v), val(a[2], v), a[3]);
      }
      out.ground = {
        band: g.band ? [val(g.band[0], v), val(g.band[1], v)] : null, ledges,
        puddles: (g.puddles || []).map(p => p.map(q => val(q, v))),
        sway: (g.sway || []).map(p => p.map(q => val(q, v))),
        smoke: (g.smoke || []).map(p => [val(p[0], v), val(p[1], v), p[2]])
      };
    }
    return out;
  }

  /* ---- The clock ----------------------------------------------------------------------------------
     sun is the state file's days as [rise, set] pairs of ms since the epoch, null for a day the sun
     does not rise or set. Pure functions of the clock, so every display, and a still taken with the
     hooks, agree. */
  function events(sun) {
    const out = [];
    for (const d of Array.isArray(sun) ? sun : []) {
      if (!Array.isArray(d)) continue;
      if (Number.isFinite(d[0])) out.push({ t: d[0], rise: true });
      if (Number.isFinite(d[1])) out.push({ t: d[1], rise: false });
    }
    return out.sort((a, b) => a.t - b.t);
  }
  /* The phase at clock from the events: dawn within WINDOW of a rise, dusk within WINDOW of a set,
     otherwise day after a rise and night after a set; night when no event lies at or before the
     clock, or none after it. usable says which. */
  function phaseAt(ev, clock) {
    let before = null, after = null;
    for (const e of ev) { if (e.t <= clock) before = e; else if (!after) after = e; }
    if (!before || !after) return { phase: 'night', usable: false };
    for (const e of ev) if (e.rise && Math.abs(clock - e.t) <= WINDOW) return { phase: 'dawn', usable: true };
    for (const e of ev) if (!e.rise && Math.abs(clock - e.t) <= WINDOW) return { phase: 'dusk', usable: true };
    return { phase: before.rise ? 'day' : 'night', usable: true };
  }
  /* The phase now and, while one is fading in, the phase before it and how far the new one has come:
     the new phase comes in over fade ms from its boundary, a rise or a set less or plus WINDOW. */
  function phaseFade(ev, clock, fade) {
    const now = phaseAt(ev, clock);
    if (!now.usable) return { phase: 'night', usable: false, from: null, q: 1 };
    let bound = -Infinity;
    for (const e of ev) for (const b of [e.t - WINDOW, e.t + WINDOW]) if (b <= clock && b > bound) bound = b;
    if (clock - bound < fade) {
      const was = phaseAt(ev, bound - 1);
      if (was.usable && was.phase !== now.phase) return { phase: now.phase, usable: true, from: was.phase, q: (clock - bound) / fade };
    }
    return { phase: now.phase, usable: true, from: null, q: 1 };
  }
  /* How far the sun is through the day it is shown in, from -0.07 to 1.07, or null while it is not. */
  function sunFraction(sun, clock) {
    for (const d of Array.isArray(sun) ? sun : []) {
      if (!Array.isArray(d) || !Number.isFinite(d[0]) || !Number.isFinite(d[1]) || d[1] <= d[0]) continue;
      const f = (clock - d[0]) / (d[1] - d[0]);
      if (f >= -0.07 && f <= 1.07) return f;
    }
    return null;
  }
  /* How far the moon is through the night, from the last set to the next rise, or null when it is
     past 1.05 or no set lies before the clock. */
  function moonFraction(ev, clock) {
    let set = null;
    for (const e of ev) if (!e.rise && e.t <= clock) set = e;
    if (!set) return null;
    const rise = ev.find(e => e.rise && e.t > set.t);
    if (!rise) return null;
    const f = (clock - set.t) / (rise.t - set.t);
    return f <= 1.05 ? f : null;
  }
  /* The moon's phase on the local date of the clock, 0 new and 0.5 full: a mean synodic month after
     the new moon of 6 January 2000. */
  function dateOf(clock) { const d = new Date(clock); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function moonPhase(date) {
    const days = (Date.parse(date + 'T22:00:00Z') - Date.parse('2000-01-06T18:14:00Z')) / 864e5;
    return ((days / 29.530589) % 1 + 1) % 1;
  }
  /* The clock with time frozen and no tod=. */
  const frozenClock = () => new Date(FROZEN.y, FROZEN.m, FROZEN.d, FROZEN.h, 0, 0, 0).getTime();

  /* ---- The slow state ---------------------------------------------------------------------------
     sd snow lying, wet the ground's wetness, both 0 to 1, and since the ms since rain stopped. */
  const steady = (W, w) => ({ sd: W.weather[w].settle ? 1 : 0, wet: W.weather[w].wets ? 1 : 0, since: Infinity });
  function advance(W, slow, w, dt) {
    const S = W.slow, st = W.weather[w];
    return {
      sd: clamp(slow.sd + (st.settle ? dt / (S.snowBuild * MIN) : -dt / (S.snowMelt * MIN)), 0, 1),
      wet: clamp(slow.wet + (st.wets ? dt / (S.wet * MIN) : -dt / (S.dry * MIN)), 0, 1),
      since: st.wets ? Infinity : slow.since + dt
    };
  }
  /* The rainbow's strength, in tenths: by day or at dawn or dusk, in clear or broken cloud, for
     slow.rainbow minutes after rain stops. */
  function rainbow(W, phase, w, since) {
    const R = W.slow.rainbow * MIN;
    if (phase === 'night' || (w !== 'clear' && w !== 'cloud') || !(since < R)) return 0;
    return Math.round((1 - since / R) * 10) / 10;
  }
  /* The slow state wxa= asks for: the steady state of the weather before, then min minutes of the
     weather now, with the ground drying from the moment it changed. */
  function after(W, from, now, min) {
    const s0 = steady(W, from), s = advance(W, s0, now, min * MIN);
    if (W.weather[from].wets && !W.weather[now].wets) s.since = min * MIN;
    return s;
  }

  /* ---- Colour ------------------------------------------------------------------------------------ */
  function rgb(c) {
    if (typeof c !== 'string') return [0, 0, 0];
    let m = /^#([0-9a-f]{6})$/i.exec(c);
    if (m) { const n = parseInt(m[1], 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; }
    m = /^#([0-9a-f]{3})$/i.exec(c);
    if (m) return [0, 1, 2].map(i => parseInt(m[1][i] + m[1][i], 16));
    m = /^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)/i.exec(c);
    return m ? [+m[1], +m[2], +m[3]] : [0, 0, 0];
  }
  function rgba(c) {
    const m = typeof c === 'string' ? /^rgba\(\s*[\d.]+\s*,\s*[\d.]+\s*,\s*[\d.]+\s*,\s*([\d.]+)\s*\)$/i.exec(c) : null;
    return rgb(c).concat(m ? +m[1] : 1);
  }
  const mix = (a, b, q) => a.map((x, i) => x + (b[i] - x) * q);
  const hex = x => '#' + x.map(y => Math.max(0, Math.min(255, Math.round(y))).toString(16).padStart(2, '0')).join('');
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(v => (v + 0.5) / 16);
  /* A colour graded as a still layer is painted: the phase's grade (gamma lifting the darks, a gain
     on each channel, a saturation and a veil of air) and the weather's (darkened, desaturated,
     lifted). Band lists and anything that is not a colour pass unchanged. */
  const grades = new Map();
  function gradeOf(c, g, w, gk) {
    if (typeof c !== 'string') return c;
    const k = c + '|' + (gk === undefined ? JSON.stringify(g) + JSON.stringify(w) : gk);
    if (grades.has(k)) return grades.get(k);
    if (grades.size > 4000) grades.clear();
    if (!/^(#|rgb)/i.test(c)) { grades.set(k, c); return c; }
    const v = rgba(c), a = v[3];
    const sat = (x, s) => { const L = 0.3 * x[0] + 0.59 * x[1] + 0.11 * x[2]; return x.map(y => L + (y - L) * s); };
    let x = v.slice(0, 3);
    if (g) {
      const L = (0.3 * x[0] + 0.59 * x[1] + 0.11 * x[2]) / 255;
      x = x.map((y, i) => (y + (255 * Math.pow(y / 255, 1 / g.gamma) - y) * (1 - L * 0.8)) * g.gain[i]);
      x = sat(x, g.sat);
      if (g.air) { const h = rgb(g.air[0]); x = x.map((y, i) => y + (h[i] - y) * g.air[1]); }
    }
    if (w) {
      if (w.mul !== undefined) x = x.map(y => y * w.mul);
      if (w.sat !== undefined) x = sat(x, w.sat);
      if (w.lift) x = x.map(y => y + (255 - y) * w.lift);
    }
    x = x.map(y => Math.max(0, Math.min(255, Math.round(y))));
    const out = a === 1 ? hex(x) : 'rgba(' + x.join(',') + ',' + a + ')';
    grades.set(k, out); return out;
  }
  /* The weather's grade, half as strong at night. */
  function weatherGrade(st, phase) {
    const w = st.grade; if (!w) return null;
    if (phase !== 'night') return w;
    return { mul: w.mul === undefined ? undefined : 1 - (1 - w.mul) * 0.5, sat: w.sat === undefined ? undefined : 1 - (1 - w.sat) * 0.5, lift: w.lift ? w.lift * 0.5 : 0 };
  }

  /* ---- The places of things in a scene ---------------------------------------------------------- */
  /* The sun's place [x, y] and its height e in the sky, 0 at the horizon to about 1 at the top; null
     while it is down, in a window, or with no usable sun times. */
  function sunPlace(P, sky, S, v) {
    if (!sky || sky.window || !P.sun || S.sunF === null || sky.horizon === null) return null;
    const f = S.sunF, top = sky.box.p[1] + 30, hz = sky.horizon;
    const e = Math.max(0, Math.sin(Math.PI * clamp(f, 0, 1)));
    return { x: v.HL + (v.HR - v.HL) * (0.06 + 0.88 * f), y: hz + 14 - e * (hz - top) * 0.92, e: e * 0.92 + (f < 0 || f > 1 ? -0.05 : 0) };
  }
  /* The moon's place [x, y], its radius and its height: on its arc through the night with usable sun
     times, otherwise at the scene's own place, and always there in a window. */
  function moonPlace(sky, S, v) {
    if (!sky) return null;
    if (!sky.window && S.moonF !== undefined && S.usable && sky.horizon !== null) {
      if (S.moonF === null) return null;
      const f = S.moonF, top = sky.box.p[1] + 40, hz = sky.horizon, e = Math.sin(Math.PI * clamp(f, 0, 1));
      return { x: v.HL + (v.HR - v.HL) * (0.06 + 0.88 * f), y: hz + 10 - e * (hz - top) * 0.85, r: 30, e };
    }
    return { x: sky.moon[0], y: sky.moon[1], r: sky.moon[2], e: 0.7 };
  }

  /* ---- The costs ------------------------------------------------------------------------------------
     The most a sky set draws over a scene in one frame, every weather state at every wind strength,
     in fills (each fillRect, three for a glow, as effects.js counts), glows and blits; and the most
     pixels it visits to repaint one state's still layers. parts is partsOf(scene, WIDE). The scene's
     own layers are not counted here: pack.js adds them. A fall's count is fixed at the grid's size. */
  const grid = (w, h) => Math.min(w, 960) * Math.min(h, 600);
  /* draw.js's hash, here too so the costs load under Node: each count below is the drawing's own,
     worked out from the same hashes, so it holds at every moment. */
  function hash(n) { n = (n ^ 61) ^ (n >>> 16); n = n + (n << 3); n = n ^ (n >>> 4); n = Math.imul(n, 0x27d4eb2d); n = n ^ (n >>> 15); return n >>> 0; }
  const hsh = (a, b) => hash(Math.round(a) * 7919 + b * 104729 + 13);
  /* The fills of one layer of what falls: a streak is one fill for each pixel it runs across and
     one more, a flake one (two in a wind that drives it sideways), a pellet one. */
  /* The fills of the first m particles of a fall layer, for every m up to the whole layer: field()
     draws round(raw * weight) of them while a fade weighs the layer. */
  function fallPrefix(f, w, h, wd, scale, seed) {
    const raw = f.per * grid(w, h) / 10000, n = Math.round(raw), k = scale || 1, pre = [0];
    const len = f.len * Math.max(0.5, k), sl = wd.slant, ldx = len * sl / Math.sqrt(1 + sl * sl), each = f.kind === 'flake' && wd.drift > 1 ? 2 : 1;
    for (let i = 0; i < n; i++) pre.push(pre[i] + (f.kind === 'streak' ? Math.abs(Math.round(ldx * (0.8 + (hsh(i, seed + 2) % 40) / 100))) + 1 : each));
    return { raw, pre };
  }
  const fallAt = (L, w) => L.pre[Math.min(L.pre.length - 1, Math.round(L.raw * w))];
  function fallCost(f, w, h, wd, scale, seed) { const L = fallPrefix(f, w, h, wd, scale, seed); return L.pre[L.pre.length - 1]; }
  /* The rows a strip of draw.js fills from (x0, y0) to (x1, y1), its half-widths at most hw. */
  const stripRows = (dx, dy, hw) => Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) + 2 * hw) + 2;
  const ellRows = ry => 2 * Math.ceil(ry) + 1;
  function cloudCount(spec, w, scale) { return Math.max(2, Math.round(spec.per * Math.min(w, 960) / 1000 * ((scale || 1) < 1 ? 1.6 : 1))); }
  /* The fills of the clouds: each puff two ells, the shade and the light, worked out from the same
     hashes the clouds are drawn from. */
  function cloudPrefix(spec, w, scale, seed) {
    const k = scale || 1, n = cloudCount(spec, w, scale), pre = [0];
    for (let j = 0; j < n; j++) {
      const size = (spec.size[0] + (hsh(j, seed + 1) % 100) / 100 * (spec.size[1] - spec.size[0])) * k, np = 4 + hsh(j, seed + 4) % 3;
      let c = 0;
      for (let i = 0; i < np; i++) { const f = i / (np - 1), mid = 1 - Math.abs(f - 0.5) * 1.3, r = (12 + mid * 16 + hsh(j * 7 + i, seed + 6) % 6) * size; c += ellRows(r * 0.72) + ellRows(r * 0.66); }
      pre.push(pre[j] + c);
    }
    return pre;
  }
  /* How many of n clouds are drawn at weight w: all of them at 1, and while a fade or the thinning
     weighs them, the first ceil(n * w), so two states' clouds fading together cost no more than the
     larger. */
  const cloudsAt = (n, w) => (w >= 1 ? n : Math.ceil(n * Math.max(0, w)));
  function cloudFills(spec, w, scale, seed) { const pre = cloudPrefix(spec, w, scale, seed); return pre[pre.length - 1]; }
  /* The blits the shadow layer makes at most: the scene's shapes copied in, the layer laid over the
     floor, the contact shadows of the knight, the pet, the foe and the three devices in front, and
     for each of the four figures its silhouette, its shadow (a soft one laid at three offsets round
     its core) and its blit as itself. */
  const SHADOW_BLITS = 2 + 6 + 4 * (1 + 4 + 1);
  /* What the weather of one state at one wind draws over a scene in a frame, apart: the fall (which
     a fade scales by each state's weight, so the two together cost no more than the larger), the
     clouds (drawn whole for both states while a fade runs, each at its own strength), the splashes,
     the drops on a window, the flash, and the blits of the banks and the clouds. */
  function stateCost(W, parts, name, wn) {
    const sky = parts.sky, light = parts.light, ground = parts.ground, v = WIDE, st = W.weather[name], wd = W.wind[wn];
    const win = !!sky.window, box = sky.box, k = win ? sky.window.scale : 1;
    const c = { layers: [], clouds: [0], splash: 0, pane: 0, flash: 0, glows: 0, blits: 0, flashBlits: 0 };
    if (st.clouds) c.clouds = cloudPrefix(st.clouds, box.w, k, 101);
    st.fall.forEach((f, i) => {
      if (f.layer === 'far' || win) c.layers.push(fallPrefix(f, box.w, box.h, wd, win ? k * 1.4 : 1, 211 + i * 17));
      else c.layers.push(fallPrefix(f, v.HR - v.HL, v.HH - v.HT, wd, 1, 311 + i * 17));
    });
    if (win && st.pane) c.pane = Math.round(st.pane * box.w * box.h / 10000) * (2 + Math.ceil(box.h / 3));
    if (!win && st.splash) c.splash = st.splash * Math.min(v.HR - v.HL, 960) / 1000;
    if (!win && st.banks && ground) c.blits += st.banks.far + st.banks.near;
    if (!win && st.clouds && light) c.blits += cloudCount(st.clouds, box.w, 1);
    if (st.flash) {
      const y1 = box.p[1] + (win ? box.h * 0.9 : box.h * 0.78), dy = (y1 - box.p[1]) / 7;
      c.flash = 1 + 7 * stripRows(20 * k, dy, 1.6 * k) + 3 * stripRows(12 * k, dy * 0.7, k) + 3;
      c.glows = 1; c.flashBlits = 1;
      if (win) { c.glows += 1; c.flash += 3; c.flashBlits += 1; for (const p of sky.window.panes) c.flash += stripRows(6, p[3] * 0.5 + 6, 0); }
    }
    return c;
  }
  /* The fills of one state's weather at weight w: its fall, its clouds and its splashes, as the
     drawing weighs them. */
  const weighed = (c, w) => c.layers.reduce((n, L) => n + fallAt(L, w), 0) + c.clouds[cloudsAt(c.clouds.length - 1, w)] + Math.round(c.splash * w) * 3;
  /* The fills the still layers' weather passes make in one repaint, at the most: the haze, the wet
     ground and its puddles, and the snow lying on every ledge and slope and the ground. A ledge's
     fills grow with its width, and the ledges with the rows laid out, both capped (LIMITS). */
  function stillFills(W, parts) {
    const sky = parts.sky, ground = parts.ground, v = WIDE;
    if (!sky || sky.window) return 0;
    let n = Math.ceil((v.HFL + 70 - v.HT) / 2) + 2; // the haze, in bands of two rows
    if (parts.light) {
      n += 1 + 26;
      if (ground) for (const p of ground.puddles) n += ellRows(p[3] + 1) + ellRows(p[3]) + 1;
    }
    if (ground) {
      for (const l of ground.ledges) {
        if (!Array.isArray(l)) { const [xa, ya, xb, yb] = l.slope; n += stripRows(xb - xa, yb - ya, 2.5); continue; }
        n += 2 + Math.ceil(Math.min(Math.max(0, l[2]), LIMITS.ledgeWidth) / 7);
      }
      n += 150 + 1;
    }
    return n;
  }
  function costOf(set, parts) {
    const W = complete(set), sky = parts.sky, light = parts.light, ground = parts.ground;
    const out = { fills: 0, glows: 0, blits: 0, visits: 0, still: 0 };
    if (!sky && !light) return out;
    if (!sky) { out.blits = SHADOW_BLITS; return out; }
    const win = !!sky.window;
    let base = 0, baseBlits = (light ? SHADOW_BLITS : 0) + 2 + 2; // the sky and the backdrop, two of each while a fade runs
    if (sky.twinkle) base += sky.twinkle.n || 14;
    if (!win) base += 40 * 2 + 10; // twinkling and shooting stars
    if (!win && ground) base += ground.puddles.length * (3 * 3 + (light ? light.lights.length : 0) * 8);
    if (!win && ground) for (const s of ground.smoke) baseBlits += s[2] === 'fire' ? 9 : 5;
    if (!win && ground) for (const b of ground.sway) baseBlits += Math.ceil(b[3] / 4) + 1;
    for (const wn of WINDS) {
      const cs = STATES.map(name => stateCost(W, parts, name, wn));
      // every state alone, and every pair a weather fade may run between, at every twentieth of the
      // way: the state faded out at 1 - q, the one faded in at q, its drops on the glass and its
      // flash whole
      for (const A of cs) for (const B of cs) {
        let worst = 0;
        if (A === B) worst = weighed(B, 1);
        else for (let i = 0; i <= 20; i++) { const q = i / 20; worst = Math.max(worst, weighed(A, 1 - q) + weighed(B, q)); }
        const fills = base + worst + B.pane + B.flash;
        const blits = baseBlits + B.blits + (A !== B ? A.blits : 0) + B.flashBlits;
        out.fills = Math.max(out.fills, fills); out.glows = Math.max(out.glows, B.glows); out.blits = Math.max(out.blits, blits);
      }
    }
    out.visits = visitsOf(W, parts, WIDE);
    out.still = stillFills(W, parts);
    return out;
  }
  /* The light a window throws on the floor, a quad for each pane, as lightPass builds it: the panes
     laid on the floor from y0, sheared by sh, the phase's shift. */
  function paneQuads(sky, y0, sh) {
    const b = sky.box, cx = b.p[0] + b.w / 2;
    return sky.window.panes.map(([px, py, pw, ph]) => {
      const top = y0 + 2 + (py - b.p[1]) * 0.5, bot = top + ph * 0.5 + 6, sk = sh + (px - cx) * 0.2;
      return [[px + sk, top], [px + pw + sk, top], [px + pw + sk * 1.6, bot], [px + sk * 1.6, bot]];
    });
  }
  const WINDOW_SHIFT = { dawn: 70, dusk: -70, day: 30, night: 10 };
  /* The pixels one repaint of a state's still layers visits, at its worst: the sky pass over its box,
     the low sun's band over the box again, its bloom, the moon's halo and the rainbow; and the
     backdrop's light pass over each light's reach (a pool on the wall and one on the floor), the
     golden wash, the window's light and its panes on the floor, each over the box the pass runs. */
  function visitsOf(W, parts, v) {
    const sky = parts.sky, light = parts.light, cw = v.LW + 32, ch = v.LH;
    if (!sky) return 0;
    let n = 0;
    const win = !!sky.window, bw = win ? sky.box.w : cw, bh = win ? sky.box.h : clamp(sky.box.p[1] + sky.box.h - v.HT, 0, ch);
    n += bw * bh;
    const area = (w, h) => Math.min(bw, Math.ceil(w)) * Math.min(bh, Math.ceil(h));
    const span = (a, b, lim) => Math.max(0, Math.min(lim, Math.ceil(b)) - Math.max(0, Math.floor(a)));
    if (!win) {
      const lo = W.sun.low, hi = W.sun.high;
      if (lo.band) n += bw * bh;
      n += Math.max(area(lo.bloom[2] * 3, lo.bloom[2] * 3), area(hi.bloom[2] * 3, hi.bloom[2] * 3));
      n += area(30 * W.moon.halo[2] * 3.2, 30 * W.moon.halo[2] * 3.2);
      n += area(2 * (360 + 26), 260);
    } else n += area(sky.moon[2] * W.moon.halo[2] * 3.2, sky.moon[2] * W.moon.halo[2] * 3.2);
    if (light) {
      if (!win) n += cw * ch; // the golden wash
      for (const L of light.lights) {
        if (L[2] === 'window') continue;
        n += Math.min(cw, L[3] * 0.42 * 3.2) * Math.min(ch, L[3] * 0.36 * 3.2) + Math.min(cw, L[3] * 0.4 * 3.2) * Math.min(ch, 34 * 3.2);
      }
      if (win) {
        n += Math.min(cw, 170 * 3.2) * Math.min(ch, 160 * 3.2);
        let panes = 0;
        for (const sh of Object.values(WINDOW_SHIFT)) {
          let a = 0;
          for (const q of paneQuads(sky, light.floor[0], sh)) {
            const xs = q.map(p => p[0] + v.X0 + 16), ys = q.map(p => p[1] + v.Y0);
            a += span(Math.min(...xs) - 2, Math.max(...xs) + 2, cw) * span(Math.min(...ys) - 2, Math.max(...ys) + 2, ch);
          }
          panes = Math.max(panes, a);
        }
        n += panes;
      }
    }
    return Math.round(n);
  }
  /* The scenes a sky set of any pack is costed against, whatever scenes its own pack gives, since a
     world's sky is drawn over every scene of the base world (useSky in world.js): an outdoor scene
     with the largest sky of the medieval world's (the battlement's, down to 470), its puddles and a
     fire, and a window as large as the house's at the full scale. The set's frame over them must
     leave room for a scene's own moving layers (SET_ROOM). */
  const REFERENCE = freeze([
    { sky: { box: { p: [{ L: 1 }, { T: 1 }], w: { W: 1 }, h: { c: 470, T: -1 } }, night: [[0, '#000000'], [1, '#000000']], stars: { p: [{ L: 1 }, { T: 1 }], w: { W: 1 }, h: 400 },
      twinkle: { p: [{ L: 1 }, { T: 1 }], w: { W: 1 }, h: 300, n: 14 }, moon: [480, 150, 64], horizon: 470 },
      light: { floor: [530, 620], lights: [[480, 400, 'fire', 520]], casters: [] },
      ground: { band: [534, 596], ledges: [[{ L: 1 }, 530, { W: 1 }, 16]], puddles: [[300, 562, 64, 8], [610, 578, 64, 8], [872, 552, 64, 8], [150, 586, 64, 8]], sway: [], smoke: [] } },
    { sky: { box: { p: [248, 208], w: 104, h: 94 }, night: [[0, '#000000'], [1, '#000000']], stars: { p: [250, 210], w: 98, h: 86, n: 9 }, moon: [326, 236, 11],
      window: { panes: [[248, 208, 46, 41], [306, 208, 46, 41], [248, 261, 46, 41], [306, 261, 46, 41]], scale: 1 } },
      light: { floor: [530, 620], indoor: true, lights: [[300, 255, 'window', 520]], casters: [] } }
  ]);
  /* What a sky set may draw over the reference scenes, leaving room for a scene's own moving layers:
     2 100 fills (the medieval world's outdoor scenes' own cost at most 2 086, the yard's), 20 glows
     and 64 blits. A mix of worlds past that is thinned at run time (thinFor). */
  const SET_ROOM = freeze({ fills: LIMITS.fills - 2100, glows: 4, blits: LIMITS.blits - 64, visits: LIMITS.visits });
  /* The worst a sky set draws over the reference scenes: { fills, glows, blits, visits }. */
  function setCost(set) {
    const out = { fills: 0, glows: 0, blits: 0, visits: 0 };
    for (const sc of REFERENCE) { const c = costOf(set, partsOf(sc, WIDE)); for (const k of Object.keys(out)) out[k] = Math.max(out[k], c[k]); }
    return out;
  }

  /* ==== The drawing, on the page alone ==================================================================== */

  /* The transform of a context, or the grid's own where a context cannot say (a canvas of the tests). */
  const trOf = c => (c && typeof c.getTransform === 'function' && c.getTransform()) || { a: 1, b: 0, c: 0, d: 1, e: V.X0, f: V.Y0 };
  const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  const now = () => (typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now());

  /* The sky set in use: the world's, which world.js gives with use(), or the code's. */
  let SET = complete(MEDIEVAL), setId = 'code';
  /* The meter, for the tests: fills, glows, blits and pixel visits, counted while on. */
  const meter = { on: false, fills: 0, glows: 0, blits: 0, px: 0 };
  const counting = new Set();
  function counted(ctx, f) {
    if (!meter.on || !ctx || counting.has(ctx)) return f();
    const fr = ctx.fillRect, fl = ctx.fill, di = ctx.drawImage;
    counting.add(ctx);
    ctx.fillRect = function () { meter.fills++; return fr.apply(this, arguments); };
    ctx.fill = function () { meter.fills++; return fl.apply(this, arguments); };
    ctx.drawImage = function () { meter.blits++; return di.apply(this, arguments); };
    try { return f(); } finally { delete ctx.fillRect; delete ctx.fill; delete ctx.drawImage; counting.delete(ctx); }
  }

  /* ---- The state of the sky, frame by frame ---------------------------------------------------------
     A state is what one still layer is painted for: { phase, weather, wind, clock, sunF, moonF,
     usable, date, sd, wet, rb }. B is now; A, while one fades into the next, the one before, at
     weight 1 - q. */
  const st = {
    input: null, ev: [], B: null, A: null, q: 1,
    wx: null, wxPrev: null, wxAt: -Infinity, slow: null, lastClock: null, scene: '', sc: null, parts: null, partsKey: '', t: 0, flash: true, outdoors: false, frozen: false
  };
  const inputOf = () => (KW.engine && KW.engine.input && KW.engine.input.sky) || null;
  function clockNow(inp) {
    if (inp && Number.isFinite(inp.clock)) return inp.clock;
    return frozenClock();
  }
  function snapshot(phase, weather, wind, clock, slow, inp, usable) {
    const sun = inp && !inp.off && usable ? inp.sun : null, ev = st.ev;
    return {
      phase, weather, wind, clock, usable, date: dateOf(clock),
      sunF: sun ? sunFraction(sun, clock) : null,
      moonF: usable ? moonFraction(ev, clock) : undefined,
      sd: slow.sd, wet: slow.wet, rb: rainbow(SET, phase, weather, slow.since)
    };
  }
  /* Works out the state now from the engine's input: the phase from the clock, the weather from the
     input (night, clear and calm with none), the slow state advanced by the clock's step, and the
     crossfades. */
  function update(inp) {
    const clock = clockNow(inp), off = !inp || inp.off;
    const weather = off ? 'clear' : STATES.includes(inp.now) ? inp.now : 'clear';
    const wind = off ? 'calm' : WINDS.includes(inp.wind) ? inp.wind : 'calm';
    // the events, sorted once for each list of sun times the input gives
    if (off) { st.ev = []; st.sunRef = null; } else if (inp.sun !== st.sunRef) { st.ev = events(inp.sun); st.sunRef = inp.sun; }
    const pf = off ? { phase: 'night', usable: false, from: null, q: 1 } : phaseFade(st.ev, clock, SET.slow.fade * MIN);
    // the weather and the slow state: wxa= sets both as if the change had happened min minutes ago;
    // otherwise the first state seen starts steady, and a change fades in from when it is seen
    const ago = inp && !off && inp.ago && STATES.includes(inp.ago.from) && Number.isFinite(inp.ago.min) ? inp.ago : null;
    const agoKey = ago ? ago.from + ':' + ago.min : '';
    // a jump of the clock by more than JUMP (the demo's Sky row, a tod=, a wall woken from sleep)
    // starts again from the steady state of the weather now, as a page that has just loaded does
    const jumped = st.lastClock !== null && Math.abs(clock - st.lastClock) > JUMP;
    // a reading gone stale, or one whose weather is not known, draws clear and calm and changes
    // nothing that lasts: the weather changing (the fade, the drying, the rainbow) is a change
    // between two fresh readings, so going stale, and coming back fresh, start again from the
    // steady state, as the sky with no weather does
    const held = !off && inp.fresh === false;
    if (st.wx === null || st.agoKey !== agoKey || jumped || st.off !== off || st.held !== held) {
      st.agoKey = agoKey; st.off = off; st.held = held;
      if (ago) { st.slow = after(SET, ago.from, weather, ago.min); st.wxPrev = ago.from; st.wxAt = clock - ago.min * MIN; }
      else { st.slow = steady(SET, weather); st.wxPrev = null; st.wxAt = -Infinity; }
      st.wx = weather; st.lastClock = clock;
    } else if (weather !== st.wx) {
      st.wxPrev = st.wx; st.wxAt = clock; st.wx = weather;
      if (SET.weather[st.wxPrev].wets && !SET.weather[weather].wets) st.slow.since = 0;
    }
    const dt = st.lastClock === null ? 0 : clamp(clock - st.lastClock, 0, 10 * MIN);
    st.lastClock = clock;
    if (dt > 0) st.slow = advance(SET, st.slow, weather, dt);
    st.B = snapshot(pf.phase, weather, wind, clock, st.slow, inp, pf.usable);
    st.A = null; st.q = 1;
    const fade = SET.slow.fade * MIN;
    if (pf.from) { st.A = Object.assign({}, st.B, { phase: pf.from, rb: rainbow(SET, pf.from, weather, st.slow.since) }); st.q = pf.q; }
    else if (st.wxPrev && clock - st.wxAt < fade && st.wxPrev !== weather) {
      st.A = Object.assign({}, st.B, { weather: st.wxPrev, rb: rainbow(SET, pf.phase, st.wxPrev, st.slow.since) });
      st.q = clamp((clock - st.wxAt) / fade, 0, 1);
    }
    st.flash = !inp || inp.flash !== false;
  }
  const layers = () => (st.A ? [[st.A, 1 - st.q], [st.B, st.q]] : [[st.B, 1]]);
  const fadeWx = () => !!st.A && st.A.weather !== st.B.weather;
  const phaseOf = S => SET.phases[S.phase];
  const weatherOf = S => SET.weather[S.weather];
  const windOf = S => SET.wind[S.wind];

  /* The parts of the scene on screen, worked out again when the screen changes shape. */
  function partsNow(sc, name) {
    const k = name + '|' + V.HL + '|' + V.HR + '|' + V.HT + '|' + (KW.world && KW.world.changes || 0);
    if (st.partsKey !== k || st.sc !== sc) { st.parts = partsOf(sc, V); st.partsKey = k; st.sc = sc; }
    return st.parts;
  }

  /* ---- Sprites: smooth shapes made once, as pixels with a dither ------------------------------------ */
  const sprites = new Map();
  function sprite(kind, colour) {
    const k = kind + '|' + (colour || '');
    if (sprites.has(k)) return sprites.get(k);
    const W0 = 128, H0 = kind === 'bank' ? 48 : 128, cv = mk(W0, H0), c = cv.getContext('2d'), img = c.createImageData ? c.createImageData(W0, H0) : null;
    if (img && img.data) {
      const px = img.data, col = colour ? rgb(colour) : [0, 0, 0];
      for (let y = 0; y < H0; y++) for (let x = 0; x < W0; x++) {
        const u = (x + 0.5) / W0 * 2 - 1, v = (y + 0.5) / H0 * 2 - 1, d2 = u * u + v * v;
        const a = kind === 'bank' ? Math.max(0, 1 - d2) ** 1.5 : kind === 'blot' ? Math.max(0, 1 - d2) ** 1.2 : Math.max(0, 1 - d2) ** 2;
        const p = (y * W0 + x) * 4, t = BAYER[(y & 3) * 4 + (x & 3)];
        px[p] = col[0]; px[p + 1] = col[1]; px[p + 2] = col[2]; px[p + 3] = clamp(Math.floor(a * 255 + t), 0, 255);
      }
      c.putImageData(img, 0, 0);
    }
    sprites.set(k, cv); return cv;
  }
  function blit(cv, x, y, w, h, a, op) {
    const c = D.getCtx(); if (!(a > 0)) return;
    const s0 = c.imageSmoothingEnabled, g0 = c.globalAlpha, o0 = c.globalCompositeOperation;
    c.imageSmoothingEnabled = true; c.globalAlpha = Math.min(1, a); if (op) c.globalCompositeOperation = op;
    c.drawImage(cv, x, y, w, h);
    c.imageSmoothingEnabled = s0; c.globalAlpha = g0; c.globalCompositeOperation = o0;
  }

  /* ---- The still layers, painted ahead in slices --------------------------------------------------
     Each still layer is a job: a generator that paints a canvas and yields when it has done a slice
     of work. Finished canvases are kept by key, the KEEP most recent of each kind. A job runs for
     at most SLICE_MS a frame, unless a frame needs its canvas now (the first of a scene, or time
     frozen), when it runs to the end. */
  const kept = { sky: new Map(), bg: new Map() };
  const jobs = [];
  function keep(kind, key, cv, inUse) {
    const m = kept[kind];
    m.delete(key); m.set(key, cv);
    for (const k of m.keys()) { if (m.size <= KEEP) break; if (!inUse.has(k)) m.delete(k); }
  }
  function cached(kind, key) { const m = kept[kind]; if (!m.has(key)) return null; const v = m.get(key); m.delete(key); m.set(key, v); return v; }
  function queue(kind, key, make) {
    if (kept[kind].has(key) || jobs.some(j => j.key === key && j.kind === kind)) return;
    jobs.push({ kind, key, make, gen: null, cv: null });
  }
  /* Runs the queued jobs: all of them to the end when all is true, else until SLICE_MS has passed. */
  function work(all, inUse) {
    const t0 = now();
    while (jobs.length) {
      const j = jobs[0];
      if (!j.gen) { const r = j.make(); j.gen = r.gen; j.cv = r.cv; }
      let done = false;
      while (!done) {
        done = j.gen.next().done;
        if (!done && !all && now() - t0 > SLICE_MS) return;
      }
      jobs.shift(); keep(j.kind, j.key, j.cv, inUse);
      if (!all && now() - t0 > SLICE_MS) return;
    }
  }
  /* Runs the job for one key at once, ahead of the queue. */
  function paintNow(kind, key, make, inUse) {
    const i = jobs.findIndex(j => j.key === key && j.kind === kind);
    const j = i >= 0 ? jobs.splice(i, 1)[0] : { kind, key, make, gen: null };
    if (!j.gen) { const r = j.make(); j.gen = r.gen; j.cv = r.cv; }
    while (!j.gen.next().done) { /* to the end */ }
    keep(kind, key, j.cv, inUse);
    return j.cv;
  }

  /* ---- The sky's still layer ---------------------------------------------------------------------- */
  const step = (clock, m) => Math.floor(clock / (m * MIN)) * m * MIN;
  /* The state the sky is painted for: the clock to a step of 4 minutes. */
  const skyState = S => Object.assign({}, S, { clock: step(S.clock, 4), sunF: S.sunF === null ? null : sunFraction(st.input && !st.input.off ? st.input.sun : null, step(S.clock, 4)), moonF: S.usable ? moonFraction(st.ev, step(S.clock, 4)) : undefined });
  function skyKey(name, S) {
    const P = SET.phases[S.phase];
    return ['sky', setId, name, S.phase, S.weather, P.sun && S.sunF !== null ? step(S.clock, 4) : '', S.moonF === undefined ? 'f' : S.moonF === null ? 'n' : step(S.clock, 4), S.date,
      S.rb, SET.weather[S.weather].settle ? Math.round(S.sd * 8) : '', V.LW, V.LH, V.X0, (KW.world && KW.world.changes) || 0].join('|');
  }
  function stopsOf(sky, S) {
    const P = phaseOf(S), W = weatherOf(S);
    let stops = (S.phase === 'night' || !P.stops ? sky.night : P.stops).map(([f, c]) => [f, rgb(c)]);
    if (sky.window && S.phase !== 'night' && P.stops) stops = stops.map(([f, c]) => [(f - 0.4) / 0.6, c]);
    if (W.sky) {
      const [tone, k] = W.sky, t = tone === 'fog' ? [rgb(P.fog), rgb(P.fog)] : [rgb(P.cloud[tone][1]), rgb(P.cloud[tone][0])];
      stops = stops.map(([f, c]) => [f, mix(c, mix(t[0], t[1], clamp(f, 0, 1)), k)]);
    }
    return stops;
  }
  function stopAt(stops, f) {
    if (f <= stops[0][0]) return stops[0][1];
    for (let i = 1; i < stops.length; i++) if (f <= stops[i][0]) { const [f0, c0] = stops[i - 1], [f1, c1] = stops[i]; const q = f1 > f0 ? (f - f0) / (f1 - f0) : 1; return mix(c0, c1, q * q * (3 - 2 * q)); }
    return stops[stops.length - 1][1];
  }
  function makeSky(parts, S0) {
    const S = skyState(S0), cv = mk(V.LW + 32, V.LH);
    return { cv, gen: paintSky(cv, parts, S) };
  }
  function* paintSky(cv, parts, S) {
    const sky = parts.sky, P = phaseOf(S), W = weatherOf(S), c = cv.getContext('2d'), ox = V.X0 + 16, oy = V.Y0, win = !!sky.window, b = sky.box;
    // whole pixels, within the canvas: a box under a pixel paints nothing
    const x0 = win ? clamp(Math.floor(b.p[0] + ox), 0, cv.width) : 0, y0 = win ? clamp(Math.floor(b.p[1] + oy), 0, cv.height) : 0;
    const w = Math.floor(win ? Math.min(b.w, cv.width - x0) : cv.width), h = Math.floor(win ? Math.min(b.h, cv.height - y0) : clamp(b.p[1] + b.h + oy, 0, cv.height));
    if (!(w >= 1 && h >= 1)) return;
    const stops = stopsOf(sky, S), img = c.createImageData(w, h), px = img && img.data;
    const sun = sunPlace(P, sky, S, V), moon = moonPlace(sky, S, V), ma = P.moon * W.moon;
    const low = sun && (S.phase !== 'day' || sun.e < 0.3), SN = sun ? (low ? SET.sun.low : SET.sun.high) : null, sa = W.sun;
    // the sun, the moon and the rainbow, in the canvas's own pixels
    const sx = sun ? sun.x + ox - x0 : 0, sy = sun ? sun.y + oy - y0 : 0;
    const band = sun && sa > 0 && low && SN.band ? rgb(SN.band[0]) : null, bloomR = SN ? SN.bloom[2] * 1.5 : 0;
    const bc = SN && rgb(SN.bloom[0]), hc = SN && rgb(SN.halo[0]), core = SN && rgb(SN.core), rim = SN && rgb(SN.rim);
    const mp = moon && ma > 0 ? { x: moon.x + ox - x0, y: moon.y + oy - y0, r: moon.r } : null;
    const ph = moonPhase(S.date), cs = Math.cos(ph * 2 * Math.PI), waxing = ph < 0.5, M = SET.moon, lit = M.lit.map(rgb), halo = rgb(M.halo[0]), full = 1 - Math.abs(ph - 0.5) * 2;
    const mR = mp ? mp.r * M.halo[2] : 0, mRB = mR * 1.6;
    const rbOn = S.rb > 0 && sun && !win, RBC = SET.light.rainbow.map(rgb);
    const rcx = rbOn ? (V.HL + V.HR) - sun.x + ox - x0 : 0, rcy = rbOn ? sky.horizon + 190 + oy - y0 : 0, R0 = 360, BW = 26;
    const row = new Float32Array(w * 3);
    const screen = (o, col, k) => { for (let ch = 0; ch < 3; ch++) row[o + ch] = 255 - (255 - row[o + ch]) * (1 - col[ch] / 255 * k); };
    const over = (o, col, k) => { for (let ch = 0; ch < 3; ch++) row[o + ch] += (col[ch] - row[o + ch]) * k; };
    let t0 = now();
    // a canvas that gives no pixels (the tests') is painted the stars alone
    for (let j = 0; px && j < h; j++) {
      const col = stopAt(stops, (y0 + j - oy - b.p[1]) / b.h);
      for (let i = 0, o = 0; i < w; i++, o += 3) { row[o] = col[0]; row[o + 1] = col[1]; row[o + 2] = col[2]; }
      if (sun && sa > 0) {
        if (band) { const dy = (j - sy) / 120, ey = Math.exp(-dy * dy) * SN.band[1] * sa; if (ey > 0.004) for (let i = 0; i < w; i++) { const dx = (i - sx) / (w * 0.55), k = Math.exp(-dx * dx) * ey; if (k > 0.004) screen(i * 3, band, k); } }
        if (Math.abs(j - sy) < bloomR) {
          const R = SN.bloom[2], r = SN.r, hr = r * SN.halo[2];
          for (let i = Math.max(0, Math.floor(sx - bloomR)); i < Math.min(w, sx + bloomR); i++) {
            const dd = Math.hypot(i - sx, j - sy), o = i * 3;
            const kb = Math.exp(-(dd / R) * (dd / R) * 3) * SN.bloom[1] * sa, kh = Math.exp(-(dd / hr) * (dd / hr)) * SN.halo[1] * sa;
            if (kb > 0.003) screen(o, bc, kb);
            if (kh > 0.003) screen(o, hc, kh);
            if (dd < r + 1) { const q = clamp(dd / r, 0, 1), cc = mix(core, rim, q * q), e = clamp(r + 0.5 - dd, 0, 1); over(o, cc, e * sa); }
          }
        }
      }
      if (mp && Math.abs(j - mp.y) < mRB) {
        for (let i = Math.max(0, Math.floor(mp.x - mRB)); i < Math.min(w, mp.x + mRB); i++) {
          const dx = i - mp.x, dy = j - mp.y, dd = Math.hypot(dx, dy), o = i * 3, r = mp.r;
          const kh = Math.exp(-(dd / mR) * (dd / mR) * 2.5) * M.halo[1] * (0.3 + 0.7 * full) * ma; if (kh > 0.003) screen(o, halo, kh);
          if (dd < r + 1) {
            const nx = dx / r, ny = dy / r, lim = Math.sqrt(Math.max(0, 1 - ny * ny)), xt = lim * cs;
            const isLit = waxing ? nx > xt : nx < -xt, e = clamp(r + 0.5 - dd, 0, 1);
            over(o, isLit ? mix(lit[0], lit[2], clamp((nx + ny * 0.3 + 1) / 2, 0, 1)) : mix([row[o], row[o + 1], row[o + 2]], lit[2], 0.1), e * ma);
          }
        }
      }
      if (rbOn && j < rcy) {
        const up = clamp((rcy - j) / 260, 0, 1);
        for (let i = Math.max(0, Math.floor(rcx - R0 - BW)); i < Math.min(w, rcx + R0 + BW); i++) {
          const dd = Math.hypot(i - rcx, j - rcy), u = (R0 + BW / 2 - dd) / BW; if (u < 0 || u >= 1) continue;
          const k = S.rb * 0.32 * Math.sin(Math.PI * u) * up;
          if (k > 0.003) screen(i * 3, RBC[Math.min(RBC.length - 1, Math.floor(u * RBC.length))], k);
        }
      }
      // dithered down to 8 bits a channel
      for (let i = 0, o = 0, p = j * w * 4; i < w; i++, o += 3, p += 4) {
        const t = BAYER[((y0 + j) & 3) * 4 + ((x0 + i) & 3)];
        px[p] = clamp(Math.floor(row[o] + t), 0, 255); px[p + 1] = clamp(Math.floor(row[o + 1] + t), 0, 255); px[p + 2] = clamp(Math.floor(row[o + 2] + t), 0, 255); px[p + 3] = 255;
      }
      if (now() - t0 > 1) { yield; t0 = now(); }
    }
    if (px) { c.putImageData(img, x0, y0); meter.px += w * h; }
    yield;
    // the stars, fainter at dawn and dusk and only high up then, kept off the moon
    const keep0 = D.getCtx();
    D.setCtx(c); c.setTransform(1, 0, 0, 1, ox, oy);
    try {
      const sa2 = P.stars * W.stars;
      if (sa2 > 0 && KW.effects) {
        const mb = mp ? [Math.max(0, Math.floor(mp.x + x0 - mp.r - 2)), Math.max(0, Math.floor(mp.y + y0 - mp.r - 2)), Math.ceil(mp.r * 2 + 5)] : null;
        const hold = mb && px ? c.getImageData(mb[0], mb[1], mb[2], mb[2]) : null;
        if (win) { c.save(); c.beginPath(); c.rect(b.p[0], b.p[1], b.w, b.h); c.clip(); }
        D.alpha(sa2);
        const sb = sky.stars;
        KW.effects.stars.draw(P.starsTop < 1 ? Object.assign({}, sb, { h: Math.round(sb.h * P.starsTop) }) : sb);
        D.alpha(1);
        if (win) c.restore();
        if (hold && hold.data) c.putImageData(hold, mb[0], mb[1]);
      }
      // snow settled in the window's panes
      if (win && W.settle && S.sd > 0) {
        const k = S.sd;
        for (const [px0, py, pw, ph2] of sky.window.panes) { const by = py + ph2; D.poly([[px0, by - 10 * k], [px0 + 10, by - 4 * k], [px0 + pw - 13, by - 3 * k], [px0 + pw, by - 9 * k], [px0 + pw, by], [px0, by]], P.lying); D.Rh(px0, by - 2, pw, 2, P.lying); }
      }
    } finally { c.setTransform(1, 0, 0, 1, 0, 0); D.setCtx(keep0); }
  }

  /* ---- The backdrop's still layer ------------------------------------------------------------------ */
  const bgState = S => Object.assign({}, S, { clock: step(S.clock, 10), sunF: S.sunF === null ? null : sunFraction(st.input && !st.input.off ? st.input.sun : null, step(S.clock, 10)) });
  function bgKey(key, S) {
    const P = SET.phases[S.phase], W = SET.weather[S.weather];
    // the world's count of changes, as the engine's own backdrop takes it: a part that gave way to its
    // code copy while this was painted paints it again (docs/world-loading.md)
    return ['bg', setId, key, S.phase, S.weather, P.sun && S.sunF !== null ? step(S.clock, 10) : '', Math.round(S.wet * 6), W.settle || S.sd > 0 ? Math.round(S.sd * 8) : '', V.LW, V.LH, V.X0, (KW.world && KW.world.changes) || 0].join('|');
  }
  /* The frame a still layer is painted with: the scene's frame, with the phase and the weather of the
     state it is painted for. */
  const frameFor = (s, S) => Object.assign({}, s, { phase: S.phase, fair: fair(S) });
  const fair = S => (S.weather === 'clear' || S.weather === 'cloud') && S.wind !== 'strong';
  function makeBg(sc, parts, s, S0) {
    const S = bgState(S0), cv = mk(V.LW + 32, V.LH);
    return { cv, gen: paintBg(cv, sc, parts, frameFor(s, S), S) };
  }
  const FS = typeof CanvasRenderingContext2D !== 'undefined' ? Object.getOwnPropertyDescriptor(CanvasRenderingContext2D.prototype, 'fillStyle') : null;
  /* The backdrop's job, in slices: each still layer of a compiled scene (paintLayer), or a code
     scene's paint whole, with the phase's grade and the weather's on every colour it paints (none in
     a window's room); then the haze, the wet ground, the snow lying a few ledges at a time, and
     the light pass. Each slice paints into the backdrop's canvas and puts the context back, since the
     frame draws between them. at is where the canvas's corner lies in a backdrop's, for a canvas of a
     part of it (lit). */
  function* paintBg(cv, sc, parts, s, S, at = [0, 0]) {
    const c = cv.getContext('2d'), P = phaseOf(S), W = weatherOf(S), win = !!parts.sky.window;
    const g = win || S.phase === 'night' ? null : P.grade, wg = win ? null : weatherGrade(W, S.phase), gk = JSON.stringify(g) + JSON.stringify(wg);
    const graded = (g || wg) && FS;
    const into = (f, grade) => {
      const keep0 = D.getCtx();
      D.setCtx(c); c.setTransform(1, 0, 0, 1, V.X0 + 16 - at[0], V.Y0 - at[1]);
      if (grade && graded) Object.defineProperty(c, 'fillStyle', { configurable: true, get() { return FS.get.call(this); }, set(v) { FS.set.call(this, gradeOf(v, g, wg, gk)); } });
      try { f(); } finally { if (grade && graded) delete c.fillStyle; c.setTransform(1, 0, 0, 1, 0, 0); D.setCtx(keep0); }
    };
    if (typeof sc.paintLayer === 'function' && sc.stillLayers > 0) for (let i = 0; i < sc.stillLayers; i++) { into(() => sc.paintLayer(s, i), true); yield; }
    else { into(() => sc.paint(s), true); yield; }
    if (!win) {
      if (W.haze) {
        into(() => {
          const [a0, a1] = W.haze, top = V.HT, bot = V.HFL + 70, n = Math.ceil((bot - top) / 2);
          for (let i = 0; i < n; i++) { const q = i / (n - 1), ya = Math.round(top + (bot - top) * i / n), yb = Math.round(top + (bot - top) * (i + 1) / n); D.alpha(a0 + (a1 - a0) * q); D.Rh(V.HL, ya, V.HR - V.HL, yb - ya, P.fog); }
          D.alpha(1);
        });
        yield;
      }
      if (S.wet > 0 && parts.light) { into(() => wetGround(parts, S, P, W)); yield; }
      if (S.sd > 0 && parts.ground) {
        const ledges = parts.ground.ledges;
        for (let i = 0; i < ledges.length; i += 16) { into(() => settle(ledges.slice(i, i + 16), P, S.sd)); yield; }
        into(() => snowGround(P, S.sd)); yield;
      }
    }
    yield* lightPass(cv, parts, S, at);
  }
  /* Draws what paint draws in the box w by h from (x, y) of the scene's grid, dy below it, as the
     backdrop would have it now: graded, lit and blended alike, so that a thing drawn here and then
     painted in the backdrop does not change. held is a Map of the caller's, which keeps the canvases
     under id and is emptied by it. Returns false, with nothing drawn, for a scene without a sky. */
  function lit(held, id, x, y, w, h, dy, paint) {
    const parts = st.parts; if (!parts || !parts.sky) return false;
    const main = D.getCtx(), a0 = main.globalAlpha;
    layers().forEach(([S0, wgt], i) => {
      const S = bgState(S0), key = id + bgKey('', S);
      if (!held.has(key)) {
        const cv = mk(w, h), job = paintBg(cv, { paint }, parts, null, S, [x + V.X0 + 16, y + V.Y0]);
        // what follows the painting falls on what was painted alone
        job.next(); cv.getContext('2d').globalCompositeOperation = 'source-atop';
        while (!job.next().done) { /* to the end */ }
        held.set(key, cv);
      }
      main.globalAlpha = i ? wgt : 1; main.drawImage(held.get(key), x, y + dy);
    });
    main.globalAlpha = a0;
    return true;
  }
  /* Snow lying: a cap on each ledge as deep as the snow, at most LIMITS.ledgeWidth wide, and a
     slope's along its length. */
  function settle(ledges, P, sd) {
    const col = P.lying, shade = hex(mix(rgb(P.lying), [40, 46, 70], 0.25)), hs = hsh;
    for (const l of ledges) {
      if (!Array.isArray(l)) { const [xa, ya, xb, yb] = l.slope; D.strip(xa, ya, xb, yb, 1 + 1.5 * sd, 1 + sd, col); continue; }
      const [x, y, w0, d] = l, w = Math.min(w0, LIMITS.ledgeWidth), deep = Math.max(1, Math.round((d || 3) * (0.4 + 0.9 * sd)));
      D.Rh(x, y - deep, w, deep, col); D.Rh(x, y - 1, w, 1, shade);
      for (let i = 0; i < w; i += 7) { const bb = Math.round((hs(x + i, 611) % 3) * sd); if (bb) D.Rh(x + i, y - deep - bb, 4 + hs(x + i, 613) % 5, bb, col); }
    }
  }
  /* The ground whitening under snow: flecks, and a veil once it lies deep. */
  function snowGround(P, sd) {
    const col = P.lying, hs = hsh, n = Math.round(150 * sd);
    for (let i = 0; i < n; i++) { const x = V.HL + hs(i, 621) % (V.HR - V.HL), y = V.HFL + 6 + hs(i, 622) % 60; D.Rh(x, y, 3 + hs(i, 623) % 6 + Math.round(sd * 6), 2, col); }
    if (sd > 0.7) { D.alpha((sd - 0.7) / 0.3 * 0.5); D.Rh(V.HL, V.HFL, V.HR - V.HL, 40, col); D.alpha(1); }
  }
  /* Wet ground: the floor a shade darker with streaks of the sky's light on it, and puddles that hold
     the sky's colour, shrinking as the ground dries. */
  function wetGround(parts, S, P, W) {
    const floor = parts.light.floor, w = S.wet, hs = hsh;
    D.alpha(0.16 * w); D.Rh(V.HL, floor[0], V.HR - V.HL, V.HH - floor[0] + 20, '#0a0c18'); D.alpha(1);
    const refl = W.sky && W.sky[0] !== 'fog' ? hex(mix(rgb(P.reflect), rgb(P.cloud[W.sky[0]][0]), W.sky[1])) : P.reflect;
    for (let i = 0; i < 26; i++) { const x = V.HL + hs(i, 731) % (V.HR - V.HL), y = floor[0] + 8 + hs(i, 732) % 60; D.alpha(0.18 * w); D.Rh(x, y, 10 + hs(i, 733) % 30, 1, refl); }
    D.alpha(1);
    const k = Math.sqrt(w);
    if (k >= 0.15 && parts.ground) for (const [x, y, rx, ry] of parts.ground.puddles) {
      D.ell(x, y, rx * k + 2, ry * k + 1, '#121420'); D.ell(x, y, rx * k, ry * k, refl); D.Rh(x - rx * k * 0.5, y - 1, rx * k * 0.6, 1, hex(mix(rgb(refl), [255, 255, 255], 0.4)));
    }
  }
  /* How golden the light is: 1 near the horizon at dawn or dusk, nothing once the sun is high. */
  function goldOf(parts, S) {
    if (S.phase === 'night') return 0;
    const sun = sunPlace(phaseOf(S), parts.sky, S, V); if (!sun) return 0;
    return clamp(1 - sun.e / 0.45, 0, 1) * weatherOf(S).sun;
  }
  /* The lights painted into the backdrop as pixels, screen-blended and dithered: the golden wash, the
     lamps' pools on the walls and the floor, and the window's light with its panes on the floor. */
  function* lightPass(cv, parts, S, at) {
    const sky = parts.sky, light = parts.light, P = phaseOf(S), W = weatherOf(S), ox = V.X0 + 16 - at[0], oy = V.Y0 - at[1], list = [], win = !!sky.window;
    const gold = goldOf(parts, S), sun = sunPlace(P, sky, S, V), G = SET.light;
    if (!win && gold > 0 && sun) list.push({ kind: 'wash', x: sun.x + ox, col: rgb(G.gold[0]), k: G.gold[1] * gold });
    const indoor = light && light.indoor;
    if (light) for (const [lx, ly, kind, reach] of light.lights) {
      if (kind === 'window' || (kind === 'lamp' && !P.lamps)) continue;
      const k = (kind === 'fire' ? G.pool[1] : G.pool[1] * 0.85) * (indoor ? 1 : S.phase === 'day' ? 0 : S.phase === 'night' ? 1 : 0.6);
      if (k > 0) {
        list.push({ kind: 'radial', x: lx + ox, y: ly + oy, rx: reach * 0.42, ry: reach * 0.36, col: rgb(G.pool[0]), k });
        list.push({ kind: 'radial', x: lx + ox, y: V.HFL + 26 + oy, rx: reach * 0.4, ry: 34, col: rgb(G.pool[0]), k: k * 0.9, floor: true });
      }
    }
    if (win) {
      const b = sky.box, [col, a] = P.window, kk = S.phase === 'night' ? W.moon : (W.sun ? 1 : 0.55), cx = b.p[0] + b.w / 2, cy = b.p[1] + b.h / 2 + 3;
      if (kk > 0) list.push({ kind: 'radial', x: cx + ox, y: cy + oy, rx: 170, ry: 160, col: rgb(col), k: a * kk });
      if (kk > 0 && light) {
        const sh = S.phase === 'dawn' ? 70 : S.phase === 'dusk' ? -70 : S.phase === 'day' ? 30 : 10, kn = S.phase === 'night' ? 0.45 : 1.3;
        for (const [px, py, pw, ph] of sky.window.panes) {
          const top = light.floor[0] + 2 + (py - b.p[1]) * 0.5, bot = top + ph * 0.5 + 6, sk = sh + (px - cx) * 0.2;
          list.push({ kind: 'quad', pts: [[px + sk + ox, top + oy], [px + pw + sk + ox, top + oy], [px + pw + sk * 1.6 + ox, bot + oy], [px + sk * 1.6 + ox, bot + oy]], col: rgb(col), k: a * kk * kn });
        }
      }
    }
    if (!list.length) return;
    const c = cv.getContext('2d'), w = cv.width, h = cv.height, img = c.getImageData(0, 0, w, h), px = img && img.data;
    if (!px) return;
    const inQuad = (q, x, y) => { for (let i = 0; i < 4; i++) { const [ax, ay] = q[i], [bx, by] = q[(i + 1) % 4]; if ((bx - ax) * (y - ay) - (by - ay) * (x - ax) < 0) return false; } return true; };
    let t0 = now();
    for (const L of list) {
      let xa = 0, xb = w, ya = 0, yb = h;
      if (L.kind === 'radial') { xa = L.x - L.rx * 1.6; xb = L.x + L.rx * 1.6; ya = L.y - L.ry * 1.6; yb = L.y + L.ry * 1.6; }
      if (L.kind === 'quad') { xa = Math.min(...L.pts.map(p => p[0])) - 2; xb = Math.max(...L.pts.map(p => p[0])) + 2; ya = Math.min(...L.pts.map(p => p[1])) - 2; yb = Math.max(...L.pts.map(p => p[1])) + 2; }
      for (let y = Math.max(0, Math.floor(ya)); y < Math.min(h, yb); y++) {
        if (L.floor && y < V.HFL + oy) continue;
        for (let x = Math.max(0, Math.floor(xa)); x < Math.min(w, xb); x++) {
          const p = (y * w + x) * 4; if (px[p + 3] === 0) continue;
          let k;
          if (L.kind === 'wash') { const u = 1 - Math.min(1, Math.abs(x - L.x) / ((V.LW + 32) * 0.9)); k = L.k * u * u; }
          else if (L.kind === 'radial') { const dx = (x - L.x) / L.rx, dy = (y - L.y) / L.ry; k = L.k * Math.exp(-(dx * dx + dy * dy) * 1.6); }
          else k = inQuad(L.pts, x, y) ? L.k : 0;
          if (k < 0.004) continue;
          const t = BAYER[((y + at[1]) & 3) * 4 + ((x + at[0]) & 3)] - 0.5;
          for (let ch = 0; ch < 3; ch++) px[p + ch] = clamp(Math.round(255 - (255 - px[p + ch]) * (1 - L.col[ch] / 255 * k) + t), 0, 255);
        }
        meter.px += Math.max(0, Math.min(w, xb) - Math.max(0, Math.floor(xa)));
        if (now() - t0 > 1) { yield; t0 = now(); }
      }
    }
    c.putImageData(img, 0, 0);
  }

  /* ---- The moving weather ----------------------------------------------------------------------- */
  const mod = (a, n) => ((a % n) + n) % n;
  /* A streak of rain from (x, y) back along (dx, dy), in whole pixels. */
  function streak(x, y, dx, dy, col) {
    const n = Math.abs(Math.round(dx)) + 1, s = dy / n;
    for (let i = 0; i < n; i++) D.Rh(x - dx * (i + 1) / n, y - s * (i + 1), 1, Math.max(1, Math.ceil(s)), col);
  }
  /* What falls, its count fixed at the grid's size and spread over the box, scaled by weight while
     one state fades into another, and thinned to cap. */
  function field(f, box, t, S, scale, seed, weight, thin) {
    const P = phaseOf(S), wd = windOf(S), k = scale || 1, n = Math.round(f.per * grid(box.w, box.h) / 10000 * (weight === undefined ? 1 : weight) * (thin || 1));
    const flake = f.kind === 'flake', sp = f.speed * k * wd.speed, slant = flake ? wd.drift : wd.slant;
    const u = sp * slant, pad = Math.abs(slant) * box.h + 20, hs = hsh;
    const col = flake || f.kind === 'pellet' ? P.snow : P.rain;
    const len = f.len * Math.max(0.5, k), norm = Math.sqrt(1 + slant * slant), ldx = len * slant / norm, ldy = len / norm;
    D.alpha(f.a);
    for (let i = 0; i < n; i++) {
      const h1 = hs(i, seed), h2 = hs(i, seed + 1), h3 = hs(i, seed + 2), v = 0.8 + (h3 % 40) / 100;
      const y = box.p[1] + mod(h2 % box.h + sp * v * t / 1000, box.h);
      let x = box.p[0] - pad + mod(h1 % (box.w + 2 * pad) + u * v * t / 1000, box.w + 2 * pad);
      if (f.kind === 'streak') streak(x, y, ldx * v, ldy * v, col);
      else if (flake) {
        x += Math.sin(t / (900 + h3 % 700) + i) * wd.sway * k; const sz = Math.max(1, Math.round(f.len * Math.max(0.6, k))); D.Rh(x, y, sz, sz, col);
        if (slant > 1) { D.alpha(f.a * 0.45); D.Rh(x - sz * 2, y - 1, sz * 2, Math.max(1, sz - 1), col); D.alpha(f.a); }
      } else { const sz = Math.max(1, Math.round(f.len * Math.max(0.6, k))); D.Rh(x, y, sz, sz, col); }
    }
    D.alpha(1);
  }
  /* The clouds' places, shared by the clouds and their shadows. */
  function cloudList(spec, box, t, S, scale, seed, part) {
    const wd = windOf(S), k = scale || 1, span = box.w + 400 * k, out = [], hs = hsh;
    const n = cloudsAt(cloudCount(spec, box.w, scale), part === undefined ? 1 : part);
    for (let j = 0; j < n; j++) {
      const hj = hs(j, seed), size = (spec.size[0] + (hs(j, seed + 1) % 100) / 100 * (spec.size[1] - spec.size[0])) * k, v = 0.7 + (hs(j, seed + 2) % 60) / 100;
      const x = box.p[0] - 200 * k + mod(hj % span + wd.cloud * k * v * t / 1000, span);
      out.push({ j, x, size, wdt: (90 + hs(j, seed + 5) % 80) * size, np: 4 + hs(j, seed + 4) % 3, yq: (hs(j, seed + 3) % 1000) / 1000 });
    }
    return out;
  }
  /* The clouds of a state, at strength a: while a fade weighs them, the first of them are drawn, as
     many as their share of a, each at a; thin thins them further to keep the frame in budget. */
  function clouds(spec, box, t, S, scale, seed, h0, h1, a, thin) {
    const P = phaseOf(S), k = scale || 1, pal = P.cloud[spec.tone];
    if (a < 1) D.alpha(a);
    for (const cl of cloudList(spec, box, t, S, scale, seed, a * (thin || 1))) {
      const y = box.p[1] + (h0 + cl.yq * (h1 - h0)) * box.h, puffs = [];
      for (let i = 0; i < cl.np; i++) { const f = i / (cl.np - 1), mid = 1 - Math.abs(f - 0.5) * 1.3; puffs.push([cl.x - cl.wdt / 2 + f * cl.wdt, (12 + mid * 16 + hsh(cl.j * 7 + i, seed + 6) % 6) * cl.size]); }
      for (const [px, r] of puffs) D.ell(px, y - r * 0.45 + 3 * k, r * 1.08, r * 0.72, pal[1], null, y + 2 * k);
      for (const [px, r] of puffs) D.ell(px, y - r * 0.55, r, r * 0.66, pal[0], null, y - 2 * k);
    }
    D.alpha(1);
  }
  /* The flash at time t: its strength a, the strike k and whether the bolt shows. Each key holds
     until the next, and the last stretch fades to the last key's value. */
  function flashAt(t, S) {
    const F = weatherOf(S || st.B).flash; if (!F || !st.flash) return { a: 0, k: -1, bolt: false };
    const k0 = Math.floor(t / F.every), ks = F.keys, end = ks[ks.length - 1][0];
    for (const k of [k0, k0 - 1]) {
      const t0 = k * F.every + (F.jitter ? hsh(k, 401) % F.jitter : 0), el = t - t0;
      if (el >= 0 && el < end) {
        let a = 0;
        for (let i = 0; i < ks.length - 1; i++) { const [ta, va] = ks[i], [tb, vb] = ks[i + 1]; if (el >= ta && el < tb) a = i === ks.length - 2 ? va + (vb - va) * (el - ta) / (tb - ta) : va; }
        return { a, k, bolt: el < F.bolt, F };
      }
    }
    return { a: 0, k: -1, bolt: false };
  }
  /* The times strikes begin from from to to, for the shots. */
  function strikes(from, to, F) {
    const out = [];
    for (let k = Math.floor(from / F.every) - 1; k * F.every < to; k++) { const t0 = k * F.every + (F.jitter ? hsh(k, 401) % F.jitter : 0); if (t0 >= from && t0 < to) out.push(t0); }
    return out;
  }
  const boltX = (k, box) => box.p[0] + box.w * (0.15 + (hsh(k, 403) % 70) / 100);
  function bolt(k, box, y1, scale, F) {
    const sc = scale || 1, x0 = boltX(k, box), pts = [[x0, box.p[1] + 4 * sc]];
    const n = 7, dy = (y1 - pts[0][1]) / n;
    for (let i = 1; i <= n; i++) pts.push([pts[i - 1][0] + ((hsh(k * 13 + i, 405) % 41) - 20) * sc, pts[0][1] + dy * i]);
    D.glow(pts[2][0], pts[2][1], 70 * sc, F.glow, 0.16);
    for (let i = 0; i < n; i++) D.strip(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], 1.6 * sc, 1.2 * sc, F.core);
    const fx = pts[3][0], fy = pts[3][1], sg = hsh(k, 407) % 2 ? 1 : -1;
    for (let i = 0; i < 3; i++) D.strip(fx + i * 12 * sc * sg, fy + i * dy * 0.7, fx + (i + 1) * 12 * sc * sg, fy + (i + 1) * dy * 0.7, sc, 0.7 * sc, F.core);
  }
  /* Twinkling stars: forty of the field's stars brighten and dim in turn; a shooting star every 25 to
     55 seconds crosses the upper sky in 700 ms. */
  function starsMoving(t, sky, sa) {
    const sb = sky.stars, seed = sb.seed === undefined ? 1 : sb.seed, hs = hsh;
    for (let i = 0; i < 40; i++) {
      const j = hs(i, 51) % (sb.n || 190), x = sb.p[0] + hs(j, seed) % sb.w, y = sb.p[1] + hs(j, seed + 1) % Math.max(1, sb.h), q = Math.sin(t / (500 + hs(i, 52) % 900) + i);
      if (q > 0.55) { D.alpha(sa * (q - 0.55) * 2.2); D.Rh(x - 1, y, 4, 2, '#ffffff'); D.Rh(x, y - 1, 2, 4, '#ffffff'); D.alpha(1); }
    }
    const P0 = 40000, k = Math.floor(t / P0), t0 = k * P0 + hs(k, 61) % 15000, el = t - t0;
    if (el >= 0 && el < 700) {
      const x0 = sb.p[0] + sb.w * (0.15 + (hs(k, 62) % 60) / 100), y0 = sb.p[1] + 30 + hs(k, 63) % 90, dir = hs(k, 64) % 2 ? 1 : -1, q = el / 700;
      for (let i = 0; i < 10; i++) { const u = q - i * 0.025; if (u < 0) continue; D.alpha(sa * (1 - i / 10) * (1 - q * 0.6)); D.Rh(x0 + dir * u * 260, y0 + u * 90, 2, 2, '#ffffff'); }
      D.alpha(1);
    }
  }
  /* Drops on the window: beads that hang, then run down in wandering rivulets that leave a wet trail
     that fades. */
  function pane(sky, per, t, P) {
    const bx = sky.box, n = Math.round(per * bx.w * bx.h / 10000), hs = hsh;
    for (let i = 0; i < n; i++) {
      const per0 = 2600 + hs(i, 701) % 3000, ph = mod(t + hs(i, 702) % per0, per0) / per0;
      const x0 = bx.p[0] + 2 + hs(i, 703) % (bx.w - 4), y0 = bx.p[1] + hs(i, 704) % (bx.h * 0.6);
      const run = ph < 0.55 ? 0 : (ph - 0.55) / 0.45, y = y0 + run * run * (bx.h - (y0 - bx.p[1]));
      const wig = yy => Math.round(Math.sin(yy / 6 + i) * 1.5 + Math.sin(yy / 17 + i * 3) * 1.2);
      if (run > 0) for (let yy = y0; yy < y; yy += 3) { D.alpha(0.45 * (1 - (y - yy) / (bx.h * 1.2))); D.Rh(x0 + wig(yy), yy, 1, 3, P.rain); }
      D.alpha(0.9); D.Rh(x0 + wig(y), y, 2, 3, P.rain); D.alpha(1); D.Rh(x0 + wig(y), y, 1, 1, '#ffffff');
    }
  }
  /* Fog banks: soft sprites in the fog's colour drifting with the wind. */
  function banks(t, P, S, speed, y0, h, n, seed) {
    const wd = windOf(S), span = V.HR - V.HL + 700, hs = hsh;
    for (let j = 0; j < n; j++) {
      const w = 260 + hs(j, seed) % 260, hh = 30 + hs(j, seed + 1) % 30, y = y0 + hs(j, seed + 2) % h;
      const x = V.HL - 350 + mod(hs(j, seed + 3) % span + (wd.cloud * 0.6 + 4) * speed * t / 1000, span);
      blit(sprite('bank', P.fog), x - w / 2, y - hh / 2, w, hh, speed < 1 ? 0.42 : 0.22);
    }
  }
  function splashes(ground, per, t, P) {
    if (!ground.band) return;
    const n = Math.round(per * Math.min(V.HR - V.HL, V.HW) / 1000), [y0, y1] = ground.band, hs = hsh;
    D.alpha(0.6);
    for (let i = 0; i < n; i++) {
      const cyc = 500 + hs(i, 801) % 500, c = mod(t + hs(i, 802) % cyc, cyc); if (c > 140) continue;
      const k = Math.floor((t + hs(i, 802) % cyc) / cyc), x = V.HL + hs(i * 31 + k, 803) % (V.HR - V.HL), y = y0 + hs(i * 31 + k, 804) % Math.max(1, y1 - y0), up = c < 70 ? 2 : 1;
      D.Rh(x - 2, y - up, 1, 1, P.rain); D.Rh(x + 2, y - up, 1, 1, P.rain); D.Rh(x - 1, y, 3, 1, P.rain);
    }
    D.alpha(1);
  }

  /* ---- The frame -------------------------------------------------------------------------------------
     The engine calls, in its draw order (docs/page.md, The draw order): frame() first, then under()
     before the backdrop, backdrop() in its place, mid() after it, shadows() before the figures,
     figure() for each figure, and over() after the flies and the events. */
  let main = null, curName = '', inUse = new Set(), fallback = { sky: null, bg: null }, flashNow = { a: 0, k: -1, bolt: false };

  /* The state of the sky for the scene name, sc, in the frame at engine time t. Returns { phase,
     fair, lamps, fire, sky, light } for the engine and the scene's frame. */
  function frame(t, name, sc) {
    if (failedNow(name)) { st.parts = null; return null; }
    const inp = inputOf();
    st.input = inp; st.t = t; st.frozen = !!(KW.hooks && KW.hooks.frozen);
    update(inp);
    const parts = partsNow(sc, name);
    st.scene = name; st.outdoors = !!(parts.sky && !parts.sky.window);
    // a new scene: nothing painted for the last stands in, and nothing queued for it is painted
    if (name !== curName) { curName = name; fallback = { sky: null, bg: null }; jobs.length = 0; }
    flashNow = parts.sky ? flashAt(t) : { a: 0, k: -1, bolt: false };
    st.thin = thinFor(parts, sc);
    const P = phaseOf(st.B);
    return { phase: st.B.phase, fair: fair(st.B), lamps: P.lamps, fire: st.outdoors ? P.fire : 1, sky: !!parts.sky, light: !!parts.light };
  }
  /* The scenes whose sky threw while drawing, by name, with the world's count of changes then: their
     sky is not drawn until the world changes again (fail). */
  const failed = new Map();
  const changes = () => (KW.world && KW.world.changes) || 0;
  function failedNow(name) {
    if (!failed.has(name)) return false;
    if (failed.get(name) === changes()) return true;
    failed.delete(name); return false;
  }
  /* The sky of the scene on screen threw while drawing: it is not drawn from now on, the frame's
     figures are drawn by the engine as before, and the world reports it (KW.world.skyFell). */
  function fail(name, e) {
    for (const k in figReady) delete figReady[k];
    jobs.length = 0; st.parts = null;
    if (KW.world && typeof KW.world.skyFell === 'function') KW.world.skyFell(name, e);
    else if (typeof console !== 'undefined') console.warn('knightwatcher: the sky of the scene ' + name + ' is not drawn: it threw while drawing: ' + (e && e.message));
    failed.set(name, changes());
  }
  /* How much of the fall to draw, so the frame stays within the 16 000 fills a frame may cost
     whatever the mix of worlds (docs/worlds.md, Costs and limits): the fills the weather of each
     state drawn now costs, with the scene's own frame cost (a compiled scene's cost, 0 for a code
     scene, which the tests hold within it), against the limit. 1 draws all of it. */
  const stateCosts = new Map();
  function thinFor(parts, sc) {
    if (!parts.sky) return 1;
    const own = sc && Number.isFinite(sc.cost) ? sc.cost : 0;
    let all = 0;
    for (const [S0, wgt] of layers()) {
      // what each state draws, worked out once for each state, wind and screen
      const key = setId + '|' + st.partsKey + '|' + S0.weather + '|' + S0.wind;
      if (!stateCosts.has(key)) { if (stateCosts.size > 64) stateCosts.clear(); stateCosts.set(key, stateCost(SET, parts, S0.weather, S0.wind)); }
      const c = stateCosts.get(key), w0 = fadeWx() ? wgt : 1;
      all += weighed(c, w0) + c.pane;
    }
    const room = LIMITS.fills - own - 1000;
    return all > room ? clamp(room / all, 0.05, 1) : 1;
  }
  /* The canvas of kind for state S: kept, painted at once when it must be, or queued with the last
     one shown standing in. */
  function canvasFor(kind, key, make, must) {
    inUse.add(key);
    const got = cached(kind, key);
    if (got) return got;
    if (must || st.frozen || !fallback[kind]) return paintNow(kind, key, make, inUse);
    queue(kind, key, make);
    return null;
  }
  /* Before the backdrop: the sky canvas of each state drawn, then the moving sky. */
  function under(t, s) {
    const parts = st.parts; if (!parts || !parts.sky) return;
    main = D.getCtx(); inUse = new Set();
    const tr = trOf(main), sway = tr.e - V.X0, L = layers(), sky = parts.sky, win = !!sky.window;
    const B = st.B, P = phaseOf(B), W = weatherOf(B), bx = sky.box, k = win ? sky.window.scale : 1;
    counted(main, () => {
      main.setTransform(1, 0, 0, 1, 0, 0);
      L.forEach(([S0, wgt], i) => {
        const key = skyKey(curName, skyState(S0));
        let cv = canvasFor('sky', key, () => makeSky(parts, S0), false);
        if (!cv) cv = fallback.sky; else if (i === L.length - 1) fallback.sky = cv;
        if (!cv) return;
        const g0 = main.globalAlpha; main.globalAlpha = i ? wgt : 1; main.drawImage(cv, sway - 16, 0); main.globalAlpha = g0;
      });
      main.setTransform(tr);
      // a window's weather inside its glass; the clip is taken off again whatever happens
      if (win) { main.save(); main.beginPath(); main.rect(bx.p[0], bx.p[1], bx.w, bx.h); main.clip(); }
      try {
        const sa = P.stars * W.stars;
        if (sky.twinkle && sa > 0.05 && KW.effects) { D.alpha(sa); KW.effects.twinkle.draw(sky.twinkle, t); D.alpha(1); }
        if (sa > 0.25 && !win) starsMoving(t, sky, sa);
        for (const [S0, wgt] of fadeWx() ? layers() : [[B, 1]]) {
          const W0 = weatherOf(S0), w0 = fadeWx() ? wgt : 1;
          if (W0.clouds) clouds(W0.clouds, bx, t, S0, k, 101, win ? -0.1 : 0.05, win ? 0.55 : 0.42, w0, st.thin);
          W0.fall.forEach((f, i) => { if (f.layer === 'far' || win) field(win ? Object.assign({}, f, { a: Math.min(1, f.a * 1.7) }) : f, bx, t, S0, win ? k * 1.4 : 1, 211 + i * 17, w0, st.thin); });
        }
        if (W.pane && win) pane(sky, W.pane * st.thin, t, P);
        const fl = flashNow;
        if (fl.a > 0) { D.alpha(fl.a * 0.85); D.Rh(bx.p[0], bx.p[1], bx.w, bx.h, fl.F.colour); D.alpha(1); if (fl.bolt) bolt(fl.k, bx, bx.p[1] + (win ? bx.h * 0.9 : bx.h * 0.78), k, fl.F); }
      } finally { if (win) main.restore(); }
    });
  }
  /* The backdrop, painted per state with its grade, two blended while a fade runs, the boxes that
     sway redrawn in bands. Where the last one shown stands in for one still being painted, s.stale is
     set. Returns false for a scene without a sky, whose backdrop the engine paints as before. */
  function backdrop(key, sc, s, sway) {
    const parts = st.parts; if (!parts || !parts.sky || failedNow(curName)) return false;
    main = D.getCtx();
    const L = layers(), ground = parts.ground, swayOn = st.outdoors && ground && ground.sway.length;
    counted(main, () => {
      main.setTransform(1, 0, 0, 1, 0, 0);
      L.forEach(([S0, wgt], i) => {
        const k = bgKey(key, bgState(S0));
        let cv = canvasFor('bg', k, () => makeBg(sc, parts, s, S0), false);
        if (!cv) { cv = fallback.bg; s.stale = true; } else if (i === L.length - 1) fallback.bg = cv;
        if (!cv) return;
        const g0 = main.globalAlpha, top = i === L.length - 1;
        main.globalAlpha = i ? wgt : 1;
        if (swayOn && top) {
          // the backdrop less the boxes that sway, then each box in bands of 4 rows, each band taken
          // from further along the higher it is, so the canopy bends and no gap opens at its edge
          main.save(); main.beginPath(); main.rect(0, 0, V.LW, V.LH);
          for (const [x, y, w, h] of ground.sway) main.rect(x + V.X0 + sway, y + V.Y0, w, h);
          main.clip('evenodd'); main.drawImage(cv, sway - 16, 0); main.restore();
          // bands next to each other that move alike are drawn as one, so a calm canopy, which
          // hardly moves, costs a few blits
          const wd = windOf(st.B);
          for (const [x, y, w, h] of ground.sway) {
            const X = x + V.X0 + 16, Y = Math.max(0, y + V.Y0);
            let from = 0, was = null;
            for (let j = 0; ; j += 4) {
              const u = 1 - j / h, dx = j < h ? Math.round(wd.trees * u * u * (Math.sin(st.t / (1700 - wd.trees * 120) + x) + 0.5 * Math.sin(st.t / 640 + j / 40))) : null;
              if (dx !== was) {
                const to = Math.min(j, h);
                if (was !== null) main.drawImage(cv, X - was, Y + from, w, to - from, X + sway - 16, Y + from, w, to - from);
                from = j; was = dx;
              }
              if (j >= h) break;
            }
          }
        } else main.drawImage(cv, sway - 16, 0);
        main.globalAlpha = g0;
      });
    });
    // paint ahead: the state the clock will reach next, and whatever is queued
    if (!st.frozen) {
      const ahead = Object.assign({}, st.B, { clock: st.B.clock + 4 * MIN });
      ahead.sunF = ahead.sunF === null ? null : sunFraction(st.input && !st.input.off ? st.input.sun : null, ahead.clock);
      if (ahead.moonF !== undefined) ahead.moonF = moonFraction(st.ev, ahead.clock);
      queue('sky', skyKey(curName, skyState(ahead)), () => makeSky(parts, ahead));
      queue('bg', bgKey(key, bgState(ahead)), () => makeBg(sc, parts, s, ahead));
      work(false, inUse);
    }
    return true;
  }
  /* After the backdrop, before the scene's moving layers: what lies behind the knight. */
  function mid(t) {
    const parts = st.parts; if (!parts || !parts.sky || parts.sky.window) return;
    main = D.getCtx();
    const sky = parts.sky, light = parts.light, ground = parts.ground;
    counted(main, () => {
      const B = st.B, P = phaseOf(B), W = weatherOf(B), sun = sunPlace(P, sky, B, V);
      // cloud shadows: soft dark blots on the floor under each cloud, moving with it
      if (W.clouds && W.sun > 0 && sun && light) {
        main.save(); main.beginPath(); main.rect(V.HL, light.floor[0], V.HR - V.HL, V.HH - light.floor[0] + 20); main.clip();
        for (const cl of cloudList(W.clouds, sky.box, t, B, 1, 101)) { const x = cl.x + (cl.x - sun.x) * 0.25; blit(sprite('blot'), x - cl.wdt * 0.7, light.floor[0] + 4 + cl.yq * 40, cl.wdt * 1.4, 34 + 20 * cl.size, 0.22); }
        main.restore();
      }
      // ripples on the puddles while it rains, and the lamps' light shaking in them
      if (B.wet > 0.1 && ground && ground.puddles.length) {
        const raining = W.fall.some(f => f.kind === 'streak'), k = Math.sqrt(B.wet), hs = hsh;
        for (const [x, y, rx, ry] of ground.puddles) {
          if (raining) for (let i = 0; i < 3; i++) {
            const per = 900 + hs(x + i, 741) % 700, ph = mod(t + hs(x + i, 742) % per, per) / per, cx = x + ((hs(x * 7 + i + Math.floor((t + hs(x + i, 742) % per) / per), 743) % 100) / 100 - 0.5) * rx * k, r = 2 + ph * 10;
            D.alpha(0.55 * (1 - ph)); D.Rh(cx - r, y - 1, r * 0.7, 1, '#e8f0ff'); D.Rh(cx + r * 0.3, y - 1, r * 0.7, 1, '#e8f0ff'); D.Rh(cx - r * 0.6, y + 1, r * 1.2, 1, '#e8f0ff'); D.alpha(1);
          }
          if (P.lamps && light) for (const [lx, , kind] of light.lights) if (kind !== 'window' && Math.abs(lx - x) < rx * k + 30) {
            for (let j = 0; j < 4; j++) { const wob = Math.round(Math.sin(t / 120 + j * 1.7) * 2), len = 4 + (hs(j, 751) % 5); D.alpha(0.55 - j * 0.1); D.Rh(lx - 3 + wob, y - ry * k * 0.6 + j * 2, 6 + (j % 2) * 2, 1, kind === 'fire' ? '#ffb000' : '#ffd070'); D.Rh(lx - len / 2 + wob, y - ry * k * 0.6 + j * 2 + 1, len, 1, '#ff8a3d'); }
            D.alpha(1);
          }
        }
      }
      // fog banks behind the knight, slower than the near ones, for depth
      if (W.banks) banks(t, P, B, 0.5, 160, 380, W.banks.far, 911);
      // smoke from the fire and the lit torches, bent by the wind
      if (ground) for (const [x, y, kind] of ground.smoke) {
        if (kind === 'torch' && !P.lamps) continue;
        const n = kind === 'fire' ? 9 : 5, wd = windOf(B), rise = kind === 'fire' ? 230 : 120;
        for (let i = 0; i < n; i++) {
          const per = kind === 'fire' ? 5200 : 3400, ph = mod(t / per + i / n, 1), r = (kind === 'fire' ? 10 : 5) + ph * (kind === 'fire' ? 34 : 14);
          const px = x + Math.sin(ph * 5 + i) * 6 * (1 - ph) + (wd.push * 2.2 + 6) * ph * ph, py = y - ph * rise;
          blit(sprite('puff', B.phase === 'night' ? '#4a4e5a' : '#8a8a94'), px - r, py - r, r * 2, r * 2, (kind === 'fire' ? 0.55 : 0.3) * (1 - ph) * Math.min(1, ph * 6));
        }
      }
    });
  }

  /* ---- Shadows ------------------------------------------------------------------------------------
     One layer, multiplied over the floor before the figures are drawn, so the knight is never
     darkened and two shadows that overlap are no darker than one. Each caster (the knight, the pet,
     the foe, the devices in front, and the scene's shapes) is cast by the light strongest where it
     stands: the sun, the moon, a lamp or fire that is lit, a window, or a flash of lightning. A
     strong light throws the caster's silhouette along the floor, sheared away from the light and
     longer the lower the light. Under it all lies the open sky's faint, soft shadow outdoors: the
     weather's ambient strength times the phase's share of it, which the sun, the moon, a lamp, a
     fire or the flash win wherever they are stronger. */
  let mask = null, propMask = null, propKey = '', propBox = null;
  /* Boxes [x0, y0, x1, y1] in the layer's pixels: one grown to hold a point, and one holding none. */
  const grow = (b, x, y) => { if (x < b[0]) b[0] = x; if (y < b[1]) b[1] = y; if (x > b[2]) b[2] = x; if (y > b[3]) b[3] = y; return b; };
  const none = () => [Infinity, Infinity, -Infinity, -Infinity];
  /* A box as whole pixels within the layer, LW by H, a pixel more round it for smoothing, as
     [x, y, w, h]; null when nothing is left. */
  function cut(b, LW, H) {
    if (!b || !(b[0] <= b[2])) return null;
    const x0 = clamp(Math.floor(b[0]) - 1, 0, LW), y0 = clamp(Math.floor(b[1]) - 1, 0, H), x1 = clamp(Math.ceil(b[2]) + 1, 0, LW), y1 = clamp(Math.ceil(b[3]) + 1, 0, H);
    return x1 > x0 && y1 > y0 ? [x0, y0, x1 - x0, y1 - y0] : null;
  }
  const figCv = {}, figReady = {};
  /* The shadow pass's canvases are made once, at the largest size they are used at, and made again
     only when the screen grows past it: a canvas resized every frame has its whole backing made
     anew, which on a GPU is a new texture each frame. Each frame clears only the part it uses. */
  function held(cv, w, h) {
    if (cv && cv.width >= w && cv.height >= h) return cv;
    return mk(Math.max(w, cv ? cv.width : 0), Math.max(h, cv ? cv.height : 0));
  }
  /* The open sky's light outdoors, under diffuse light: a faint, soft shadow under everything, the
     weather's ambient strength times the phase's share of it here, falling nearly straight down,
     AMBIENT_FALL of a caster's height towards the viewer. It is a floor under the other lights: the
     sun, the moon, a lamp, a fire or the flash win wherever they are stronger. */
  const AMBIENT_PHASE = Object.freeze({ day: 1, dawn: 0.7, dusk: 0.7, night: 0.3 });
  const AMBIENT_FALL = 0.1;
  function lightAt(parts, S, x, flash) {
    const sky = parts.sky, light = parts.light, P = phaseOf(S), W = weatherOf(S), out = [], outdoor = !!(sky && !sky.window);
    if (outdoor) {
      const sun = sunPlace(P, sky, S, V);
      if (sun && W.sun > 0 && sun.e > -0.04) { const L = clamp(1 / Math.tan(clamp(sun.e, 0.06, 1) * 1.25), 0.35, 3.2); out.push({ k: 0.55 * W.sun * clamp((sun.e + 0.06) * 6, 0, 1), ax: L * clamp((x - sun.x) / 380, -1, 1), ay: 0.16 + 0.1 * L, tint: P.shadow }); }
      const moon = moonPlace(sky, S, V);
      if (moon && S.phase === 'night' && W.moon > 0) out.push({ k: 0.22 * W.moon * (0.4 + 0.6 * (1 - Math.abs(moonPhase(S.date) - 0.5) * 2)), ax: 1.1 * clamp((x - moon.x) / 380, -1, 1), ay: 0.2, tint: P.shadow });
      if (W.ambient > 0) out.push({ k: W.ambient * AMBIENT_PHASE[S.phase], ax: 0, ay: AMBIENT_FALL, tint: P.shadow, soft: true });
    }
    const indoor = light.indoor;
    for (const [lx, ly, kind, reach] of light.lights) {
      let base;
      if (kind === 'window') base = S.phase === 'night' ? 0.14 * W.moon : (S.phase === 'day' ? 0.55 : 0.42) * (W.sun ? 1 : 0.45);
      else if (kind === 'lamp') base = (indoor && !sky) || P.lamps ? 0.8 : 0;
      else base = 0.9 * (indoor ? 1 : P.fire);
      if (!outdoor && !indoor) continue;
      const dx = x - lx, q = clamp(1 - Math.abs(dx) / reach, 0, 1), k = base * Math.pow(q, 0.8) * (outdoor && S.phase === 'day' ? 0.3 : 1);
      if (k <= 0) continue;
      const H = Math.max(40, V.HFL - ly), L = clamp(Math.abs(dx) / H, 0.25, 2.4);
      out.push({ k, ax: Math.sign(dx || 1) * L, ay: 0.12 + 0.07 * L, tint: kind === 'window' ? P.shadow : '#24161c' });
    }
    if (flash && flash.a > 0 && sky) { const bx = boltX(flash.k, sky.box); out.push({ k: 0.7 * flash.a, ax: clamp((x - bx) / 260, -1.4, 1.4), ay: 0.2, tint: '#4a5070' }); }
    let best = null; for (const l of out) if (!best || l.k > best.k) best = l;
    return best;
  }
  const shade = (tint, k) => hex(mix([255, 255, 255], rgb(tint), clamp(k, 0, 1)));
  const project = (pts, base, L) => pts.map(([x, h]) => [x + h * L.ax, base + h * L.ay]);
  function hull(p) {
    const q = p.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]), cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
    const lo = [], up = [];
    for (const x of q) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], x) <= 0) lo.pop(); lo.push(x); }
    for (let i = q.length - 1; i >= 0; i--) { const x = q[i]; while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], x) <= 0) up.pop(); up.push(x); }
    return lo.slice(0, -1).concat(up.slice(0, -1));
  }
  /* The shadow layer. F gives the figures as functions that draw them into a canvas: knight, pet (at
     petAt), foe and front (the devices in front), each null where it is not drawn; kx the knight's
     x. A figure drawn into its canvas here is blitted by figure() in its place in the engine's
     order, so it is drawn once, except with time frozen (see SIL_MS). Returns false for a scene
     without light. */
  /* The box of the canvas each figure is drawn into, in the canvas's own pixels, [x, y, w, h]: the
     knight across 720 round where it stands and from the top down to below its feet; the pet a box
     of its own round its spot; the foe, whose place its plan gives, and the devices in front, the
     width of the screen, the devices in their band at the foot, high enough for the question mark
     over a device gone. Within it, only the part the figure draws on is tinted and blitted. */
  function figBox(who, x, base, LW, LH) {
    const ox = V.X0 + 16, oy = V.Y0, cut = (bx, by, bw, bh) => { const x0 = clamp(Math.floor(bx), 0, LW), y0 = clamp(Math.floor(by), 0, LH); return [x0, y0, clamp(Math.ceil(bx + bw), 0, LW) - x0, clamp(Math.ceil(by + bh), 0, LH) - y0]; };
    if (who === 'knight') return cut(x + ox - 360, 0, 720, base + oy + 60);
    if (who === 'pet') return cut(x + ox - 120, base + oy - 200, 240, 240);
    if (who === 'front') return cut(0, 594 + oy - 300, LW, LH);
    return cut(0, 0, LW, LH);
  }
  const figAt = {}, scratchOf = {};
  /* A figure is drawn into its canvas, and its silhouette made from it, only once SIL_MS of the
     engine's time has passed since the last (the devices in front, which hardly change, once a
     second), one figure a frame, and at once when it has none for the scene and the screen.
     Between, its shadow is laid from the silhouette as it was, moved with the figure, and the
     engine draws the figure itself. A figure drawn into a canvas of its own has the browser paint
     its thousands of fills there and then, inside the frame, where the screen's own canvas paints
     them after it; done every frame, that costs several milliseconds.
     With time frozen (t=) a figure is never blitted: the engine draws it itself every frame, its
     silhouette made as above. A blit and a drawing of the same figure can differ by a level of a
     channel where its translucent parts overlap, since the blit has them laid on a clear canvas
     first, and a still is taken of whichever frame the browser last showed, which a remake of the
     silhouettes (the first frame, or the first after the layers are made again) can be. So every
     frozen frame draws the same pixels, whatever frames came before it. */
  const SIL_MS = { knight: 250, pet: 250, foe: 250, front: 1000 }, sil = {};
  /* Runs f, which draws into c, and returns the part of c's pixels it drew on, [x0, y0, x1, y1]:
     each fillRect and drawImage through the transform it is drawn at, and a pixel more round it
     for smoothing. A clip only makes a drawing smaller, so it is left out; any other way of drawing
     counts as the whole canvas, as does a context that cannot say its transform. */
  const MOVES = ['setTransform', 'resetTransform', 'transform', 'translate', 'scale', 'rotate', 'restore'];
  function inked(c, f) {
    const all = [0, 0, c.canvas ? c.canvas.width : Infinity, c.canvas ? c.canvas.height : Infinity];
    if (typeof c.getTransform !== 'function') { f(); return all; }
    const b = [Infinity, Infinity, -Infinity, -Infinity], fr = c.fillRect, di = c.drawImage, fl = c.fill;
    // the transform is asked for again only after a call that can change it
    let whole = false, m = c.getTransform(), moved = false;
    const add = (x, y, w, h) => {
      if (moved) { m = c.getTransform(); moved = false; }
      if (m.b === 0 && m.c === 0) {
        const X0 = m.a * x + m.e, X1 = m.a * (x + w) + m.e, Y0 = m.d * y + m.f, Y1 = m.d * (y + h) + m.f;
        if (X0 < b[0]) b[0] = X0; if (X1 < b[0]) b[0] = X1; if (X0 > b[2]) b[2] = X0; if (X1 > b[2]) b[2] = X1;
        if (Y0 < b[1]) b[1] = Y0; if (Y1 < b[1]) b[1] = Y1; if (Y0 > b[3]) b[3] = Y0; if (Y1 > b[3]) b[3] = Y1;
        return;
      }
      for (const px of [x, x + w]) for (const py of [y, y + h]) {
        const X = m.a * px + m.c * py + m.e, Y = m.b * px + m.d * py + m.f;
        if (X < b[0]) b[0] = X; if (Y < b[1]) b[1] = Y; if (X > b[2]) b[2] = X; if (Y > b[3]) b[3] = Y;
      }
    };
    const own = {};
    for (const k of MOVES) if (typeof c[k] === 'function') { const g = c[k]; own[k] = c[k] = function () { moved = true; return g.apply(this, arguments); }; }
    c.fillRect = function (x, y, w, h) {
      if (moved) { m = c.getTransform(); moved = false; }
      // the common case, a transform that only moves and scales, kept short
      if (m.b === 0 && m.c === 0 && m.a > 0 && m.d > 0 && w >= 0 && h >= 0) {
        const X0 = m.a * x + m.e, Y0 = m.d * y + m.f, X1 = X0 + m.a * w, Y1 = Y0 + m.d * h;
        if (X0 < b[0]) b[0] = X0; if (Y0 < b[1]) b[1] = Y0; if (X1 > b[2]) b[2] = X1; if (Y1 > b[3]) b[3] = Y1;
      } else add(x, y, w, h);
      fr.call(c, x, y, w, h);
    };
    c.drawImage = function (im) {
      const n = arguments.length, a = arguments;
      if (n >= 5) add(a[n - 4], a[n - 3], a[n - 2], a[n - 1]); else add(a[1], a[2], im.width, im.height);
      return di.apply(this, arguments);
    };
    c.fill = function () { whole = true; return fl.apply(this, arguments); };
    try { f(); } finally { delete c.fillRect; delete c.drawImage; delete c.fill; for (const k in own) delete c[k]; }
    if (whole) return all;
    return [Math.floor(b[0]) - 1, Math.floor(b[1]) - 1, Math.ceil(b[2]) + 1, Math.ceil(b[3]) + 1];
  }
  /* The rings of a soft shadow, [offset in pixels, share of its strength], outermost first, and the
     offsets a figure's soft shadow is laid at, around its core. */
  const SOFT_RINGS = [[4, 0.35], [2, 0.65], [0, 1]];
  const SOFT_FIGURE = [[-3, 0], [3, 0], [0, 2]];
  /* A contact shadow under diffuse light: a soft blot w wide at (x, y) on the floor, in grid pixels,
     at strength k, laid into the shadow layer mc whose top is f0. */
  function blotAt(mc, x, y, w, k, f0, box) {
    mc.globalCompositeOperation = 'multiply'; mc.globalAlpha = k; mc.imageSmoothingEnabled = true;
    const bx = x + V.X0 + 16 - w * 0.62, by = y + V.Y0 - f0 - w * 0.1;
    grow(grow(box, bx, by), bx + w * 1.24, by + w * 0.26);
    mc.drawImage(sprite('blot'), bx, by, w * 1.24, w * 0.26);
    mc.globalAlpha = 1; mc.globalCompositeOperation = 'source-over';
  }
  function shadows(t, F) {
    for (const k in figReady) delete figReady[k];
    const parts = st.parts; if (!parts || !parts.light || failedNow(curName)) return false;
    main = D.getCtx();
    const light = parts.light, B = st.B, W = weatherOf(B), fl = flashNow;
    const LW = V.LW + 32, LH = V.LH, f0 = clamp(Math.floor(light.floor[0] + V.Y0 - 1), 0, LH), H = LH - f0;
    if (H < 1) return false;
    counted(main, () => {
      const tr = trOf(main);
      // the layer and the scene's shapes cover the floor's band alone, from f0 down, where the
      // shadows fall
      if (!mask || mask.width < LW || mask.height < H) { mask = held(mask, LW, H); propMask = held(propMask, LW, H); propKey = ''; }
      const mc = mask.getContext('2d');
      // the scene's shapes, cached until the light moves
      const pk = [curName, setId, B.phase, B.weather, step(B.clock, 6), V.LW, V.LH, st.partsKey, fl.a > 0 ? fl.k + ':' + Math.round(fl.a * 8) : ''].join('|');
      if (pk !== propKey) {
        const pc = propMask.getContext('2d'), keep0 = D.getCtx();
        pc.setTransform(1, 0, 0, 1, 0, 0); pc.globalAlpha = 1; pc.globalCompositeOperation = 'source-over';
        pc.clearRect(0, 0, propMask.width, propMask.height); pc.fillStyle = '#fff'; pc.fillRect(0, 0, LW, H);
        pc.setTransform(1, 0, 0, 1, V.X0 + 16, V.Y0 - f0); D.setCtx(pc);
        const pb = none();
        try {
          for (const cs of light.casters) {
            const cx = cs.pts.reduce((a, p) => a + p[0], 0) / cs.pts.length, L = lightAt(parts, B, cx, fl);
            if (!L || L.k < 0.06) continue;
            const foot = cs.pts.filter(p => p[1] === 0), h = hull(project(cs.pts, cs.base, L).concat(foot.map(([x]) => [x, cs.base])));
            for (const [x, y] of h) grow(pb, x + V.X0 + 16 - 4, y + V.Y0 - f0), grow(pb, x + V.X0 + 16 + 4, y + V.Y0 - f0 + 4);
            pc.globalCompositeOperation = 'darken';
            // a soft light's shadow is laid in rings, fainter the further out, its edge soft; the
            // darkest of the overlapping draws stands, so the rings never darken each other
            for (const [d, f] of L.soft ? SOFT_RINGS : [[0, 1]]) for (const [ox, oy] of d ? [[-d, 0], [d, 0], [0, d]] : [[0, 0]]) D.poly(h.map(([x, y]) => [x + ox, y + oy]), shade(L.tint, L.k * f));
            pc.globalCompositeOperation = 'source-over';
          }
        } finally { D.setCtx(keep0); }
        propKey = pk; propBox = pb[0] <= pb[2] ? pb : null;
      }
      // the layer is emptied and starts as the shapes' layer
      mc.setTransform(1, 0, 0, 1, 0, 0); mc.globalAlpha = 1; mc.globalCompositeOperation = 'source-over'; mc.imageSmoothingEnabled = true;
      mc.clearRect(0, 0, mask.width, mask.height); mc.drawImage(propMask, 0, 0, LW, H, 0, 0, LW, H);
      // where this frame draws on it, which is all that is multiplied over the floor
      const box = propBox ? propBox.slice() : none();
      const figs = [];
      if (F.knight) figs.push([F.knight, F.kx, V.HFL, 70, 'knight']);
      if (F.pet && F.petAt) figs.push([F.pet, F.petAt.x, F.petAt.y, 26, 'pet']);
      if (F.foe) figs.push([F.foe, F.foeAt ? F.foeAt.x : F.kx, V.HFL, 0, 'foe']);
      if (F.front) figs.push([F.front, 0, 594, 0, 'front']);
      // under diffuse light outdoors (the open sky's the strongest where it stands, or none) the foe
      // standing on the floor and the devices in front get a contact shadow too, as the knight and
      // the pet always have
      const diffuse = xx => { const L = lightAt(parts, B, xx, fl); return !L || L.soft; };
      const outdoor = !!(parts.sky && !parts.sky.window), blotK = 0.3 + (W.sun > 0 || light.indoor || B.phase === 'night' ? 0 : 0.1);
      if (outdoor) {
        if (F.foeAt && diffuse(F.foeAt.x)) blotAt(mc, F.foeAt.x, V.HFL, 50, blotK, f0, box);
        for (const [px, py, pw] of F.fronts || []) if (diffuse(px)) blotAt(mc, px, py, pw * 0.7, blotK, f0, box);
      }
      let fresh = false;
      for (const [fn, x, base, contact, who] of figs) {
        const L = lightAt(parts, B, who === 'front' ? 480 : x, fl);
        if (contact) blotAt(mc, x, base, contact, blotK, f0, box);
        if (!L || L.k < 0.06) continue;
        // where the figure stands, in the canvas's pixels: its silhouette is kept relative to it
        const ax = x + V.X0 + 16, ay = base + V.Y0, key = [curName, LW, LH, V.X0, V.Y0].join('|');
        let c = sil[who];
        if (!c || c.key !== key || (!fresh && (t - c.at >= SIL_MS[who] || t < c.at))) {
          if (c && c.key === key) fresh = true;
          // the figure, drawn into a canvas of its own box: its silhouette, and blitted by figure()
          // as itself this frame, so it is drawn once
          const [bx, by, bw, bh] = figBox(who, x, base, LW, LH);
          if (bw < 1 || bh < 1) continue;
          // emptied whole, and only the part the figure draws on is worked on and blitted
          const fcv = figCv[who] = held(figCv[who], bw, bh), fc = fcv.getContext('2d');
          fc.setTransform(1, 0, 0, 1, 0, 0); fc.clearRect(0, 0, fcv.width, fcv.height);
          fc.save();
          fc.imageSmoothingEnabled = false;
          fc.setTransform(1, 0, 0, 1, V.X0 + 16 - bx, V.Y0 - by);
          const m0 = meter.on; meter.on = false;
          let ink;
          try { ink = inked(fc, () => fn(fc)); } finally { meter.on = m0; fc.restore(); }
          ink = [clamp(ink[0], 0, bw), clamp(ink[1], 0, bh), clamp(ink[2], 0, bw), clamp(ink[3], 0, bh)];
          const [ix, iy] = ink, iw = ink[2] - ix, ih = ink[3] - iy;
          // blitted by figure() in its place, unless time is frozen
          if (!st.frozen) { figReady[who] = tr.e - V.X0; figAt[who] = [bx + ix, by + iy, ix, iy, iw, ih]; }
          c = sil[who] = { key, at: t, ink: [ix, iy, iw, ih], dx: bx + ix - ax, dy: by + iy - ay, tints: {}, bw, bh };
        }
        const [ix, iy, iw, ih] = c.ink, fcv = figCv[who];
        if (iw < 1 || ih < 1) continue;
        const px = ax + c.dx, py = ay + c.dy;
        // its silhouette in a tint, made again only when the silhouette or the tint changes. Each
        // tint has a canvas of its own, so that none is changed after it has been drawn from in a
        // frame, which would have the browser copy it whole
        const tint = (n, k) => {
          const colour = shade(L.tint, Math.round(k * 64) / 64), cv = scratchOf[who + n] = held(scratchOf[who + n], c.bw, c.bh);
          if (c.tints[n] === colour) return cv;
          const xc = cv.getContext('2d');
          xc.setTransform(1, 0, 0, 1, 0, 0); xc.globalAlpha = 1; xc.globalCompositeOperation = 'source-over';
          xc.clearRect(0, 0, cv.width, cv.height); xc.drawImage(fcv, ix, iy, iw, ih, 0, 0, iw, ih);
          xc.globalCompositeOperation = 'source-in'; xc.fillStyle = colour; xc.fillRect(0, 0, iw, ih);
          xc.globalCompositeOperation = 'source-over';
          c.tints[n] = colour;
          return cv;
        };
        // sheared from its base away from the light
        const yb = base + V.Y0;
        for (const X of [px - 3, px + iw + 3]) for (const Y of [py, py + ih + 2]) grow(box, X - L.ax * Y + L.ax * yb, -L.ay * Y + yb * (1 + L.ay) - f0);
        mc.setTransform(1, 0, -L.ax, -L.ay, L.ax * yb, yb * (1 + L.ay) - f0);
        mc.globalCompositeOperation = 'darken';
        // a soft light's shadow: the silhouette laid fainter at a few offsets round its core, which
        // softens its edge with blits alone
        if (L.soft) { const sc = tint(' soft', L.k * 0.45); for (const [ox, oy] of SOFT_FIGURE) mc.drawImage(sc, 0, 0, iw, ih, px + ox, py + oy, iw, ih); }
        mc.drawImage(tint('', L.k), 0, 0, iw, ih, px, py, iw, ih);
        mc.globalCompositeOperation = 'source-over';
        mc.setTransform(1, 0, 0, 1, 0, 0);
      }
      // multiplied over the floor
      const sway = tr.e - V.X0;
      main.setTransform(1, 0, 0, 1, 0, 0);
      const o0 = main.globalCompositeOperation; main.globalCompositeOperation = 'multiply';
      const on = cut(box, LW, H);
      if (on) main.drawImage(mask, on[0], on[1], on[2], on[3], sway - 16 + on[0], f0 + on[1], on[2], on[3]);
      main.globalCompositeOperation = o0; main.setTransform(tr);
      D.setCtx(main);
    });
    return true;
  }
  /* Draws the figure who by blitting the canvas the shadow pass drew it into, when there is one.
     Returns false when there is none, and the engine draws it as before. */
  function figure(who) {
    if (!(who in figReady) || failedNow(curName)) return false;
    const c = D.getCtx(), tr = trOf(c), sway = figReady[who], [x, y, ix, iy, iw, ih] = figAt[who]; delete figReady[who];
    if (iw >= 1 && ih >= 1) counted(c, () => { c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(figCv[who], ix, iy, iw, ih, sway - 16 + x, y, iw, ih); c.setTransform(tr); });
    return true;
  }
  /* After the knight, the flies and the events: the near fall, the splashes, the near fog banks; in a
     window's room, the flash's light on the window and the floor. */
  function over(t) {
    const parts = st.parts; if (!parts || !parts.sky) return;
    main = D.getCtx();
    const sky = parts.sky, fl = flashNow;
    counted(main, () => {
      const B = st.B, P = phaseOf(B), W = weatherOf(B);
      if (sky.window) {
        if (fl.a > 0) {
          const b = sky.box, cx = b.p[0] + b.w / 2, cy = b.p[1] + b.h / 2 + 15, floor = parts.light ? parts.light.floor[0] : V.HFL;
          D.glow(cx, cy, 170, fl.F.glow, 0.1 * fl.a);
          for (const [px, py, pw, ph] of sky.window.panes) { const top = floor + 2 + (py - b.p[1]) * 0.5; D.alpha(0.25 * fl.a); D.poly([[px + 10, top], [px + pw + 10, top], [px + pw + 16, top + ph * 0.5 + 6], [px + 16, top + ph * 0.5 + 6]], fl.F.colour); D.alpha(1); }
        }
        return;
      }
      const view = { p: [V.HL, V.HT], w: V.HR - V.HL, h: V.HH - V.HT };
      for (const [S0, wgt] of fadeWx() ? layers() : [[B, 1]]) {
        const W0 = weatherOf(S0), w0 = fadeWx() ? wgt : 1;
        W0.fall.forEach((f, i) => { if (f.layer === 'near') field(f, view, t, S0, 1, 311 + i * 17, w0, st.thin); });
        if (W0.splash && parts.ground) splashes(parts.ground, W0.splash * w0 * st.thin, t, phaseOf(S0));
      }
      if (W.banks) banks(t, P, B, 1, 300, 260, W.banks.near, 921);
    });
  }

  /* ---- The interface ------------------------------------------------------------------------------- */
  const api = {
    PHASES, STATES, WINDS, TONES, KINDS, FALLS, WINDOW, LIMITS, WIDE, MEDIEVAL, FROZEN,
    // pure: the clock, the slow state, the scene's parts and the costs
    events, phaseAt, phaseFade, sunFraction, moonFraction, moonPhase, dateOf, frozenClock, steady, advance, after, rainbow, partsOf, val, costOf, setCost, complete, gradeOf, strikes,
    REFERENCE, SET_ROOM, laidOut,
    /* The sky set in use: the world's (set, its long name id), or the code's with none. Forgets every
       canvas painted for another. */
    use(set, id) {
      const next = set ? complete(set) : complete(MEDIEVAL), nid = set ? id || 'world' : 'code';
      if (nid === setId && set) return;
      SET = next; setId = nid; api.invalidate();
    },
    set: () => SET, setId: () => setId,
    /* The mark of a scene's still layer (docs/scenes.md): clears the sky's box in the backdrop being
       painted, so the sky painted beneath shows through it. sky is the scene's sky data. */
    mark(sky) {
      const b = sky.box, x = val(b.p[0], V), y = val(b.p[1], V);
      D.getCtx().clearRect(Math.round(x), Math.round(y), Math.round(val(b.w, V)), Math.round(val(b.h, V)));
    },
    // the frame
    frame, under, backdrop, lit, mid, shadows, figure, over, counted, meter, fail,
    /* The light that casts a shadow at x in the state S of the scene's parts, for the tests: the
       strongest of the sun, the moon, the open sky's (soft), the lamps and fires, and the flash. */
    lightOf: (parts, S, x) => lightAt(parts, S, x, null), AMBIENT_PHASE,
    /* Whether the sky of the scene name is drawn: false once it threw, until the world changes. */
    on: name => !failedNow(name),
    /* The state now, for the tests and the scenes: B and, while fading, A and q. */
    state: () => ({ B: st.B, A: st.A, q: st.q, slow: st.slow }),
    flashAt: t => flashAt(t),
    /* The wind's pull on the flames and the embers: the lean and the push of the wind now outdoors, 0
       indoors (effects.js). */
    lean: () => (st.outdoors && st.B ? windOf(st.B).lean : 0),
    push: () => (st.outdoors && st.B ? windOf(st.B).push : 0),
    /* Forgets every canvas painted, after the screen changes shape or the world changes, and the
       weather seen, so the next frame starts from the steady state. */
    invalidate() { kept.sky.clear(); kept.bg.clear(); jobs.length = 0; propKey = ''; st.partsKey = ''; fallback = { sky: null, bg: null }; for (const k in sil) delete sil[k]; },
    reset() { st.wx = null; st.agoKey = null; api.invalidate(); },
    /* Runs every queued paint to the end, for the tests and the shots. */
    settle() { work(true, inUse); },
    /* Thins the fall to cap fills a frame: 1 draws it all. */
    thin(q) { st.thin = q > 0 && q < 1 ? q : 1; }
  };
  st.thin = 1;
  KW.sky = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? (window.KW = window.KW || {}) : {});
