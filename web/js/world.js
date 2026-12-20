/* Knightwatcher: the scene compiler (docs/world-loading.md). Turns a scene of a world pack, as the pack
   library (pack.js) has read and checked it, into an object with the scene interface of
   docs/page.md, and puts the scenes of kw.medieval in place of the code scenes of the same names;
   turns each kind of its prop set into a drawing of a device, which it puts in KW.kinds in place
   of the code's (KW.props.KINDS); and turns the members of its cast into the drawings the engine
   asks for, which it puts in KW.cast in place of the code's (KW.props.CRITTERS, FOES, PATRONS and
   PETS);
   and takes its words, which build the quiet line and the captions from the collector's parts, and
   its overlay's colours and font, which the page sets on the display. A part that throws while it
   is drawn gives way to its code copy alone (Drawing faults, below). Every other world pack's
   scenes, cast, words and overlays are compiled too and put in place under their long names, for
   the settings to choose (Other worlds, below).

   Nothing in a pack runs. A scene compiles into frozen records: each shape a kind from SHAPES, each
   mark one of MARKS, each predicate one the engine evaluates in holds(), each effect a name in
   KW.effects. The scene's paint, draw, over and key are the functions below, closing over those
   records. No function is made from data.

   The compiler builds what the scenes converted so far need, and refuses the rest of format 1.1 with
   a reason that says so: a scene that names something it does not build stays the code scene. What
   it builds:
   - terms: numbers, and term objects of c, the named values L, R, T and W (the screen's edges and
     width, from KW.view), x (a tile's x), h (a hash of the tile's x), wave (a sine of the scene's
     time) and the values the acts give (targetDx, spot and pump), added in the order they are written, so
     that a term gives the same bits as the code it replaces;
   - colours: hex, @base and the pack's own palettes, translucent colours spelt as the code spells
     them ('rgba(0,0,0,.3)'), and band lists of these;
   - shapes: rect, ell and rrect with or without a clip, poly, strip, glow, fx, pix, use, and tile
     with its picks; no shape takes only;
   - layers: still (painted into the cached backdrop), moving (in draw) and over (in over), each with
     its when; a moving or over layer's groups, and keyframes on a clock in ms with show tracks;
   - the things mark, where the devices behind the watcher are drawn, the rest mark, where the
     watcher's gear at rest is drawn at one of the scene's rests, the sleeper mark, and the patron
     and bubble marks, where the patron on the seat and its speech bubble are drawn;
   - the backdrop's key, worked out from what the still layers read: the predicates of their when,
     the gear they show at rest, the spot when a rest they show it at counts from the spot, and the
     patron they seat with its look;
   - hosts, as outdoors when a scene hosts both the flies and the crate, and from foe the foe's
     zone, foeZone, and with a wall the line it climbs over, wallAt;
   - the acts of the target (the yard's training), of the anvil (the smithy's hammer, with the hot
     tip of the blade on the anvil), of the bellows and the quench (the smithy's, format 1.3), of
     the bed and the screen (the house's) and of the seat (the court's talk);
   - the kinds of a prop set: their still and moving shapes in both states, the engine's lamp at a
     point, and a lamp of the kind's own from two stamps of pix shapes, as the pie's is;
   - the critters of the cast: their two frames and what falls, with a group's alpha; its foes:
     their poses, from parts shared between them, and their measures, with the pose aim and the
     muzzle and shot of a foe that fires; and its patrons: their still parts and mouths at their
     anchors, in the user's skin, hair and robe, with the colours mixed, chosen by contrast, and
     drawn and dressed; and its pets: each pose of each coat from a stamp of pix shapes, painted
     once, with the pet's spots and the measures of its pounce;
   - a scene's decor places (format 1.6), and in them the decorations the layout in use places,
     their still parts painted with the backdrop and their moving parts drawn with the scene's
     (Decorations, below), the trophies earned among them;
   - a scene's stages (format 1.9) and the creatures that play them, which stages.js plays, and the
     lectern beside the tally (The tally, below);
   - the layers that wait on an upgrade (format 1.11), and a scene that is bought, drawn from the
     pack alone and in no list until it is open (Upgrades, below).
   A scene that needs more adds its rows to these tables. */
(function (KW) {
  'use strict';
  const D = KW.draw, V = KW.view;
  const MEDIEVAL = 'kw.medieval';
  const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  const isObj = v => v !== null && typeof v === 'object' && !Array.isArray(v);
  const freeze = v => { if (v && typeof v === 'object' && !Object.isFrozen(v)) { Object.values(v).forEach(freeze); Object.freeze(v); } return v; };
  const quote = s => '"' + String(s) + '"';
  const idx = (path, i) => path + '[' + i + ']';
  const at = (path, k) => path + '.' + k;

  /* A part of format 1.1 this engine does not draw yet. */
  function notBuilt(path, what) { return new Error(path + ': ' + what + ' is not built in this engine yet'); }

  /* ---- Terms ------------------------------------------------------------------------------------
     A scalar compiles to its number, or to a list of steps, one for each key of its term object in
     the order written: [CONST, c], [NAMED, name, coefficient], [HASH, seed, mod] or [WAVE, amp, div,
     phase]. val() adds them up from the first, so { "x": 1, "c": 178 } is x + 178 and { "c": 0.09,
     "wave": [0.025, 150, 0] } is 0.09 + 0.025 * sin(t / 150), as the code writes them. E holds the
     named values of the moment: L, R, T, W, x, t, in a scene with a target targetDx (the pixels the
     training act moves the target by), in a scene with an anvil spot (the x of the spot the watcher
     works at, which the anvil's places count from), and in a scene with bellows pump (how far they
     are pressed, 0 open and 1 pressed), all below. */
  const CONST = 0, NAMED = 1, HASH = 2, WAVE = 3;
  const NAMES = ['L', 'R', 'T', 'W', 'x', 'targetDx', 'spot', 'pump'];
  function term(v, path) {
    if (typeof v === 'number') return v;
    if (!isObj(v)) throw new Error(path + ': is not a term');
    const steps = [];
    for (const k of Object.keys(v)) {
      if (k === 'c') steps.push([CONST, v.c]);
      else if (k === 'h') steps.push([HASH, v.h[0], v.h[1]]);
      else if (k === 'wave') steps.push([WAVE, v.wave[0], v.wave[1], v.wave[2]]);
      else if (NAMES.includes(k)) { if (v[k] !== 0) steps.push([NAMED, k, v[k]]); }
      else throw notBuilt(at(path, k), 'the named value ' + quote(k));
    }
    return steps.length ? steps : 0;
  }
  function val(q, E) {
    if (typeof q === 'number') return q;
    let s = 0;
    for (let i = 0; i < q.length; i++) {
      const o = q[i];
      const v = o[0] === CONST ? o[1] : o[0] === NAMED ? o[2] * E[o[1]] : o[0] === HASH ? D.hsh(E.x, o[1]) % o[2] : o[1] * Math.sin(E.t / o[2] + o[3]);
      s = i ? s + v : v;
    }
    return s;
  }
  const point = (v, path) => [term(v[0], idx(path, 0)), term(v[1], idx(path, 1))];
  /* The named values of the screen now, at scene time t, with s the frame. */
  /* The x of the scene's spot in the frame s, which a scene's places that count from the spot count
     from: s.spot, or where the watcher stands, s.kx, in a frame that gives no spot. */
  const spotOf = s => (s && s.spot !== undefined ? s.spot : s.kx);
  const named = (t, s) => ({ L: V.HL, R: V.HR, T: V.HT, W: V.HR - V.HL, x: 0, t, s, targetDx: 0, spot: 0, pump: 0, since: Infinity, dx: null, picks: null, off: null, mv: null, pal: null });

  /* ---- Colours ----------------------------------------------------------------------------------
     A colour resolves once, at compile, to what the primitives take: a string, or a band list. A
     tile's pick, "@pick.<name>", is the one colour chosen at each x as the tile is drawn: it compiles
     to { pick: name }, which hue() reads from the tile's picks of the moment. An entry of the pack's
     palettes that a palette track of the layer drives compiles to { pal: "set.entry" }, which hue()
     reads from the layer's keyframes of the moment. */
  const REF = /^@([a-z][a-z0-9-]{0,31})\.([a-z0-9][a-z0-9-]{0,31})$/;
  const LAMP_RED = /^@lamp\.(down|downLo|downHi)$/;
  /* A translucent colour as the scenes spell it, 'rgba(0,0,0,.3)': the alpha without its 0. */
  const rgba = c => 'rgba(' + parseInt(c.rgb.slice(1, 3), 16) + ',' + parseInt(c.rgb.slice(3, 5), 16) + ',' + parseInt(c.rgb.slice(5, 7), 16) + ',' + String(c.a).replace(/^0\./, '.') + ')';
  function colour(v, path, env, depth) {
    if (typeof v === 'string') {
      if (v[0] === '#') return v;
      const m = REF.exec(v);
      if (m && m[1] === 'base' && has(KW.pack.BASE, m[2])) return KW.pack.BASE[m[2]];
      // the down lamp's reds, which a stamp may name, as the engine spells them
      const lamp = LAMP_RED.exec(v);
      if (lamp && env.stamp && KW.props && has(KW.props.LAMP_REDS, lamp[1])) return KW.props.LAMP_REDS[lamp[1]];
      // a set a patron binds, or a palette of its own, in the look it is compiled for
      if (m && env.member && env.member.names(m[1])) return env.member.ref(m[1], m[2], path);
      if (m && m[1] === 'pick' && env.picks && has(env.picks, m[2])) {
        if (env.inBand || env.inEffect) throw notBuilt(path, env.inBand ? 'a pick inside a band list' : 'a pick in an effect');
        return { pick: m[2] };
      }
      const own = env.pack.data.palettes;
      if (m && env.animPal && env.animPal.includes(m[1] + '.' + m[2])) {
        // an entry a palette track of the layer drives: chosen as the layer is drawn
        if (env.inBand || env.inEffect || depth) throw notBuilt(path, 'a colour a palette track drives, ' + (env.inBand ? 'inside a band list' : env.inEffect ? 'in an effect' : 'named through another entry'));
        return { pal: m[1] + '.' + m[2] };
      }
      if (m && own && has(own, m[1]) && has(own[m[1]], m[2]) && (depth || 0) < 2) return fill(own[m[1]][m[2]], path, env, (depth || 0) + 1);
      throw notBuilt(path, 'the colour ' + quote(v));
    }
    if (isObj(v) && has(v, 'rgb')) return rgba(v);
    if (env.member && isObj(v) && (has(v, 'mix') || has(v, 'contrast'))) return env.member.colour(v, path);
    throw notBuilt(path, isObj(v) && has(v, 'contrast') ? 'a contrast colour' : 'a mixed colour');
  }
  function fill(v, path, env, depth) {
    if (!Array.isArray(v)) return colour(v, path, env, depth);
    const inner = Object.assign({}, env, { inBand: true });
    return v.map((b, i) => [b[0], colour(b[1], idx(idx(path, i), 1), inner, depth)]);
  }
  const hue = (f, E) => (f !== null && typeof f === 'object' && !Array.isArray(f) ? (has(f, 'pal') ? E.pal[f.pal] : E.picks[f.pick]) : f);

  /* ---- Shapes -----------------------------------------------------------------------------------
     Each kind compiles a shape to a record and draws a record. draw(r, E, ox, oy) draws it moved by
     (ox, oy), which is where a stamp is put; a layer's shapes are drawn at (0, 0). An ell's or an
     rrect's clip, [top, bottom], keeps the rows between its two ys, each counted from the same
     anchor as the shape's point, either null for no bound. */
  const clipOf = (s, path) => (has(s, 'clip') ? s.clip.map((c, i) => (c === null ? null : term(c, idx(at(path, 'clip'), i)))) : null);
  const clipAt = (r, i, E, oy) => (r.clip && r.clip[i] !== null ? oy + val(r.clip[i], E) : null);
  const SHAPES = {
    rect: {
      compile: (s, path, env) => ({ p: point(s.p, at(path, 'p')), w: term(s.w, at(path, 'w')), h: term(s.h, at(path, 'h')), f: fill(s.fill, at(path, 'fill'), env) }),
      draw(r, E, ox, oy) { const f = hue(r.f, E); (typeof f === 'string' ? D.Rh : D.Rv)(ox + val(r.p[0], E), oy + val(r.p[1], E), val(r.w, E), val(r.h, E), f); }
    },
    ell: {
      compile: (s, path, env) => ({ p: point(s.p, at(path, 'p')), rx: term(s.rx, at(path, 'rx')), ry: term(s.ry, at(path, 'ry')), f: fill(s.fill, at(path, 'fill'), env), clip: clipOf(s, path) }),
      draw(r, E, ox, oy) { D.ell(ox + val(r.p[0], E), oy + val(r.p[1], E), val(r.rx, E), val(r.ry, E), hue(r.f, E), clipAt(r, 0, E, oy), clipAt(r, 1, E, oy)); }
    },
    rrect: {
      compile: (s, path, env) => ({ p: point(s.p, at(path, 'p')), w: term(s.w, at(path, 'w')), h: term(s.h, at(path, 'h')), r: term(s.r, at(path, 'r')), f: fill(s.fill, at(path, 'fill'), env), clip: clipOf(s, path) }),
      draw(r, E, ox, oy) { D.rrect(ox + val(r.p[0], E), oy + val(r.p[1], E), val(r.w, E), val(r.h, E), val(r.r, E), hue(r.f, E), clipAt(r, 0, E, oy), clipAt(r, 1, E, oy)); }
    },
    poly: {
      compile: (s, path, env) => ({ pts: s.pts.map((q, i) => point(q, idx(at(path, 'pts'), i))), cols: s.dir === 'cols', f: fill(s.fill, at(path, 'fill'), env) }),
      draw(r, E, ox, oy) { D.poly(r.pts.map(q => [ox + val(q[0], E), oy + val(q[1], E)]), hue(r.f, E), r.cols); }
    },
    strip: {
      compile: (s, path, env) => ({ p0: point(s.p0, at(path, 'p0')), p1: point(s.p1, at(path, 'p1')), hw0: term(s.hw0, at(path, 'hw0')), hw1: term(s.hw1, at(path, 'hw1')), f: fill(s.fill, at(path, 'fill'), env) }),
      draw(r, E, ox, oy) { D.strip(ox + val(r.p0[0], E), oy + val(r.p0[1], E), ox + val(r.p1[0], E), oy + val(r.p1[1], E), val(r.hw0, E), val(r.hw1, E), hue(r.f, E)); }
    },
    glow: {
      compile: (s, path, env) => ({ p: point(s.p, at(path, 'p')), r: term(s.r, at(path, 'r')), c: colour(s.colour, at(path, 'colour'), env), a: term(s.a, at(path, 'a')) }),
      draw(r, E, ox, oy) { D.glow(ox + val(r.p[0], E), oy + val(r.p[1], E), val(r.r, E), hue(r.c, E), val(r.a, E)); }
    },
    /* An effect of KW.effects, its fields compiled by the kinds its table gives: scalars as terms,
       colours resolved, the rest as written. It is drawn with the scene's time when it moves. A
       triggered one (burst) is drawn only in a scene with a target or an anvil: with the ms since
       the target was last struck, which is the straw the dummy sheds, or with the progress of the
       hammer's blow, which is the sparks it throws, and not at all while the hammer is not
       striking. */
    fx: {
      compile(s, path, env) {
        if (env.stamp) throw notBuilt(path, 'an effect in a stamp');
        const lib = KW.effects && KW.effects[s.fx];
        if (!lib) throw new Error(at(path, 'fx') + ': the effects library has no ' + quote(s.fx));
        if (lib.clock === 'trigger') {
          if (!env.target && !env.anvil) throw notBuilt(at(path, 'fx'), 'the triggered effect ' + quote(s.fx) + ' in a scene without a target or an anvil');
          // sparks run on the progress of a hammer's blow, which a target does not give, and straw
          // on the ms since a blow, which the hammer does not give
          if (env.target && s.piece !== 'straw') throw notBuilt(at(path, 'piece'), 'a burst of sparks on the target\'s hit');
          if (env.anvil && s.piece === 'straw') throw notBuilt(at(path, 'piece'), 'a burst of straw on the hammer\'s blow');
        }
        const F = lib.fields, fields = [], inner = Object.assign({}, env, { inEffect: true });
        // a prop is drawn at its place's base and a cast member where the engine puts it, which
        // moves an effect's points; a field placed on the screen alone, as a row of pebbles' y,
        // would not move with it
        if (env.placed) for (const k of Object.keys(F)) if (F[k].kind === 'offset') throw notBuilt(at(path, 'fx'), 'the effect ' + quote(s.fx) + ', placed on the screen by its field ' + quote(k) + ', in ' + env.placed);
        for (const k of Object.keys(s)) {
          if (k === 'k' || k === 'fx') continue;
          const p = at(path, k), kind = has(F, k) ? F[k].kind : null;
          if (!kind) throw notBuilt(p, 'the field ' + quote(k) + ' of an effect');
          const how = kind === 'point' ? 'point' : kind === 'offset' || kind === 'length' || kind === 'term' ? 'term' : 'plain';
          const v = how === 'point' ? point(s[k], p) : how === 'term' ? term(s[k], p) : kind === 'colour' ? colour(s[k], p, inner) : kind === 'colours' ? s[k].map((c, i) => colour(c, idx(p, i), inner)) : s[k];
          fields.push([k, how, v]);
        }
        return { fx: s.fx, clock: lib.clock, fields };
      },
      draw(r, E, ox, oy) {
        const f = {}, mx = ox || 0, my = oy || 0;
        for (const [k, how, v] of r.fields) f[k] = how === 'point' ? [mx ? mx + val(v[0], E) : val(v[0], E), my ? my + val(v[1], E) : val(v[1], E)] : how === 'term' ? val(v, E) : v;
        if (r.clock === 'time') KW.effects[r.fx].draw(f, E.t);
        else if (r.clock === 'trigger') { if (E.since !== null) KW.effects[r.fx].draw(f, E.since); }
        else KW.effects[r.fx].draw(f);
      }
    },
    /* A shape given pixel by pixel: its rows, each character a colour of its key and "." clear,
       painted in one pass from p, as the pie's lamp is. */
    pix: {
      compile(s, path, env) {
        const key = {};
        for (const c of Object.keys(s.key)) {
          const v = colour(s.key[c], at(at(path, 'key'), c), env);
          if (typeof v !== 'string') throw notBuilt(at(at(path, 'key'), c), 'a pix colour chosen as it is drawn');
          key[c] = v;
        }
        return { p: point(s.p, at(path, 'p')), rows: s.rows.slice(), w: s.rows[0].length, h: s.rows.length, key };
      },
      draw(r, E, ox, oy) {
        D.pix(ox + val(r.p[0], E), oy + val(r.p[1], E), r.w, r.h, (i, j) => { const c = r.rows[j][i]; return c === '.' ? null : r.key[c]; });
      }
    },
    /* A stamp of the pack, its shapes drawn moved to p. */
    use: {
      compile(s, path, env) {
        if (env.using.includes(s.stamp)) throw new Error(at(path, 'stamp') + ': the stamp ' + quote(s.stamp) + ' uses itself');
        const st = env.pack.data.stamps[s.stamp], inner = Object.assign({}, env, { stamp: true, using: env.using.concat([s.stamp]) });
        return { p: point(s.p, at(path, 'p')), shapes: st.map((t, i) => shape(t, 'stamps.' + s.stamp + '[' + i + ']', inner)) };
      },
      draw(r, E, ox, oy) {
        const px = ox + val(r.p[0], E), py = oy + val(r.p[1], E);
        for (const t of r.shapes) drawShape(t, E, px, py);
      }
    },
    /* A tile: its shapes drawn at each x from the step-aligned x at or before from, plus phase, to
       before to, as the scenes' loops run. Each pick chooses one of its colours at each x, of[hsh(x,
       seed) % of.length], as the yard's pebbles take hsh(x, 6) % 2. */
    tile: {
      compile(s, path, env) {
        const picks = has(s, 'pick') ? Object.keys(s.pick).map(n => [n, s.pick[n].seed, s.pick[n].of.slice()]) : null;
        const inner = picks ? Object.assign({}, env, { picks: s.pick }) : env;
        return { step: s.step, phase: s.phase, from: term(s.from, at(path, 'from')), to: term(s.to, at(path, 'to')), picks,
          shapes: s.shapes.map((t, i) => shape(t, idx(at(path, 'shapes'), i), inner)) };
      },
      draw(r, E, ox, oy) {
        const to = val(r.to, E), was = E.picks;
        for (let x = Math.floor(val(r.from, E) / r.step) * r.step + r.phase; x < to; x += r.step) {
          E.x = x;
          if (r.picks) { E.picks = {}; for (const [n, seed, of] of r.picks) E.picks[n] = of[D.hsh(x, seed) % of.length]; }
          for (const t of r.shapes) drawShape(t, E, ox, oy);
        }
        E.picks = was;
      }
    }
  };
  /* The marks: where in the scene's order the engine draws something of its own. things draws the
     devices behind the watcher. rest draws the watcher's gear of a slot at one of the scene's rests
     (below) through KW.knight.rest, which draws what is equipped on either of the knight's paths:
     the weapon on a frame, { x, y, a }, the helmet or the shield in a place, { kind, x, y, w, h }.
     A rest that counts from the spot has its x counted from the scene's spot, s.spot (where the
     watcher stands, s.kx, in a frame that gives no spot). In a
     still layer the gear is painted into the backdrop, which the key then follows. At the rest the
     scene's anvil names, the weapon lies in the backdrop and the hammer works it: there a rest mark
     for the weapon in a moving or over layer draws, each frame, the anvil act's hot tip on the
     blade (hotTip, below), and not the weapon again. The helmet or the shield is drawn only when its
     rest view fits the place, KW.knight.rest.fits: its fits the place's kind and its box within the
     place's w by h. A frame that names a stamp has the stamp drawn under the weapon first, as the
     house's pegs, at PEGS from the blade (pegsAt, below). sleeper draws the watcher's head in bed,
     with the ice bag while unwell, where the scene's bed puts it (sleeperAt, below). What a mark
     draws of the engine's own (the devices, the gear and its hot tip, the sleeper, the patron and
     the bubble) is drawn outside() the scene, so that a throw there is not put down to the pack
     (Drawing faults, below). */
  const MARKS = {
    /* The sky (format 1.5): where it stands in a still layer the backdrop's sky box is cleared, so
       the sky sky.js paints beneath shows through; what the layer draws after it lies over the sky. */
    sky: {
      compile: (s, path, env) => { if (!env.sky) throw notBuilt(at(path, 'k'), 'the mark "sky" in a scene without a sky'); return { sky: env.sky }; },
      draw(r) { if (KW.sky) KW.sky.mark(r.sky); }
    },
    things: {
      compile: (s, path, env) => ({ quench: env.quench }),
      draw(r, E) {
        // the rings on the water while the quench's blank is in it, then the devices
        const q = r.quench, tq = q ? quenchClock(q, E.t, E.s) : null;
        if (tq !== null && wetAt(tq)) outside(() => ringsAt(q, tq));
        outside(() => KW.devices.draw(E.t, E.s));
      }
    },
    rest: {
      compile(s, path, env) {
        const hot = s.slot === 'main' && !!env.anvil && env.anvil.rest === s.at && env.where !== 'still';
        const stamp = s.slot === 'main' && !hot ? env.restStamps[s.at] || null : null;
        return { slot: s.slot, at: env.rests[s.at], hot, stamp, always: hot && only(env.v, 'updating') };
      },
      draw(r, E) {
        // the gear and the hot tip are the engine's drawing, and the pegs' stamp the scene's
        const R = KW.knight.rest, x = r.at.spot ? spotOf(E.s) + r.at.x : r.at.x, y = r.at.y;
        // the hot tip is the anvil's act's, and shows while the act plays
        if (r.hot) { if (plays(r, 'updating', E.s)) outside(() => hotTip(x, y, heated(), E.t)); }
        else if (r.slot === 'main') {
          if (r.stamp) for (const px of outside(() => pegsAt(x, R.reach()))) for (const t of r.stamp) drawShape(t, E, px, y);
          outside(() => R.draw('main', x, y, r.at.a));
        } else if (outside(() => typeof R.fits !== 'function' || R.fits(r.slot, r.at))) outside(() => R.draw(r.slot, x, y));
      }
    },
    sleeper: { compile: (s, path, env) => ({ bed: env.bed }), draw(r, E) { outside(() => sleeperAt(r.bed, E.s.o)); } },
    /* The patron on the scene's seat: in a still layer the patron itself, in a moving or over layer
       its mouth, open or shut as the seat's act has it (seatAt, below). */
    patron: {
      compile: (s, path, env) => ({ seat: env.seat, still: env.where === 'still' }),
      draw(r, E) {
        outside(() => {
          const P = patronOf(E.s), look = patronLook(E.s);
          if (r.still) P.draw(r.seat.x, r.seat.y, look);
          else P.mouth(r.seat.x, r.seat.y, seatNow(r.seat, E.t, E.s).open, look);
        });
      }
    },
    /* The speech bubble over the patron while it talks, through KW.knight.speech. */
    bubble: { compile: (s, path, env) => ({ seat: env.seat }), draw(r, E) { if (seatNow(r.seat, E.t, E.s).talks) outside(() => KW.knight.speech(r.seat.bubble[0], r.seat.bubble[1], E.t, true)); } }
  };
  /* The seat's act, the court's talk: the patron and the watcher take turns of seat.turn ms, the
     patron first silent, and while the patron talks its mouth opens and shuts every seat.mouth ms
     and its speech bubble shows; as court.js has it. */
  const seatAt = (seat, t) => { const talks = Math.floor(t / seat.turn) % 2 === 1; return { talks, open: talks && Math.floor(t / seat.mouth) % 2 === 1 }; };
  /* An act plays while its condition is up (the seat's while a shell is open, the anvil's while
     updating), and always in a scene that can act nothing else, as the court and the smithy can
     act one condition each; so a scene that holds both a seat and an anvil plays each in its own
     condition. While the seat's act does not play the patron sits silent, with no bubble. */
  const plays = (part, cond, s) => part.always || !!(s && s.w && s.w.id === cond);
  const SILENT = Object.freeze({ talks: false, open: false });
  const seatNow = (seat, t, s) => (plays(seat, 'ssh_session', s) ? seatAt(seat, t) : SILENT);
  /* The patron s.patron names, 'a' when it names none the cast has: from KW.cast, or from the code's
     own, KW.props.PATRONS, on a page whose cast is not loaded. */
  const patronSet = () => (KW.cast && KW.cast.patrons) || (KW.props && KW.props.PATRONS) || {};
  const patronId = s => { const id = s && s.patron ? s.patron.id : null; return typeof id === 'string' && has(patronSet(), id) ? id : 'a'; };
  const patronOf = s => patronSet()[patronId(s)];
  /* The look the patron is drawn in, s.patron's skin, hair and robe where each can be read, and null
     for the patron's own otherwise, checked as court.js checks them: a face of three bands and a
     cheek, three hair bands, four robe bands, all hex colours. */
  const isHex = c => typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c);
  const bandsOk = (b, n) => Array.isArray(b) && b.length === n && b.every(isHex);
  function patronLook(s) {
    const p = (s && s.patron) || {}, sk = p.skin;
    const skinOk = !!sk && Array.isArray(sk.face) && sk.face.length === 3 && isHex(sk.cheek) && sk.face.every(b => Array.isArray(b) && typeof b[0] === 'number' && isHex(b[1]));
    return { skin: skinOk ? sk : null, hair: p.hair && bandsOk(p.hair.bands, 3) ? p.hair : null, robe: p.robe && bandsOk(p.robe.bands, 4) ? p.robe : null };
  }
  /* The part of the backdrop's key the patron adds where a still layer paints it, as court.js keys
     it: the patron's id, with where it comes from when that is a pack, and its skin, hair and robe. */
  function patronKey(s) {
    const id = patronId(s), P = patronOf(s), L = patronLook(s);
    const k = (P && P.from ? id + '@' + P.from : id) + '|' + (L.skin ? L.skin.id : ''), h = L.hair ? L.hair.id : '', r = L.robe ? L.robe.id : '';
    return h || r ? k + '|' + h + '|' + r : k;
  }
  /* The xs of a frame's stamp, from the reach of the weapon lying on it with its grip's middle at x
     (its blade, or the barrel of one that fires, KW.knight.rest.reach): PEGS.from past where it
     starts and PEGS.to short of its end, as the house's pegs, which a weapon that gives neither gets
     for the greatsword's, PEGS.blade. */
  const PEGS = { from: 28, to: 45, blade: { from: 34, to: 263 } };
  function pegsAt(x, b) {
    const d = b || PEGS.blade;
    return [x + d.from + PEGS.from, x + d.to - PEGS.to];
  }
  /* The sleeper: the watcher's bare head with the corner of its box at the bed's head, moved by
     SLEEPER.shake pixels for each unit of the pose's headDx, and while the pose holds the ice bag
     (o.icebag), the bag on the brow at SLEEPER.bag from the head's corner, all from house.js. */
  const SLEEPER = { shake: 5, bag: [[[83, 8], 70, 30, 12, 'k'], [[86, 11], 64, 24, 10, [[.2, '#d4f6ff'], [.6, '#9fdcf0'], [1, '#6fb6d4']]], [[109, -4], 18, 16, 4, 'k'], [[112, -1], 12, 11, 3, 'w']], glint: [[93, 15], 10, 3, 'w'] };
  function sleeperAt(bed, o) {
    const [hx, hy] = bed.head, C = D.C, c = v => (v === 'k' ? C.K : v === 'w' ? C.W : v);
    KW.knight.head(hx + (o.headDx || 0) * SLEEPER.shake, hy, o);
    if (!o.icebag) return;
    for (const [[dx, dy], w, h, r, f] of SLEEPER.bag) D.rrect(hx + dx, hy + dy, w, h, r, c(f));
    const [[gx, gy], gw, gh, gc] = SLEEPER.glint;
    D.Rh(hx + gx, hy + gy, gw, gh, c(gc));
  }
  /* The sleeper's Zs, over everything while the watcher sleeps at night: ZEDS.n of them, each
     rising from the bed's zeds over ZEDS.period ms a third of the way after the last, ZEDS.rise
     across and up, growing from ZEDS.size[0] to ZEDS.size[0] + ZEDS.size[1] pixels and fading out
     over the last fifth, as house.js draws them. */
  const ZEDS = { n: 3, period: 2600, rise: [110, 140], size: [16, 16], fade: [.8, 5] };
  function zedsAt(bed, t) {
    const [x, y] = bed.zeds, A = D.alpha;
    for (let i = 0; i < ZEDS.n; i++) {
      const ph = ((t / ZEDS.period) + i / ZEDS.n) % 1;
      A(ph > ZEDS.fade[0] ? (1 - ph) * ZEDS.fade[1] : 1); KW.sprites.zed(x + ph * ZEDS.rise[0], y - ph * ZEDS.rise[1], Math.round(ZEDS.size[0] + ph * ZEDS.size[1])); A(1);
    }
  }

  function shape(s, path, env) {
    const kind = has(SHAPES, s.k) ? SHAPES[s.k] : has(MARKS, s.k) ? MARKS[s.k] : null;
    if (!kind) throw notBuilt(at(path, 'k'), (env.marks.includes(s.k) ? 'the mark ' : 'the shape kind ') + quote(s.k));
    if (env.placed && (has(MARKS, s.k) || s.k === 'tile')) throw notBuilt(at(path, 'k'), (s.k === 'tile' ? 'a tile' : 'the mark ' + quote(s.k)) + ' in ' + env.placed);
    if (has(s, 'only')) throw notBuilt(at(path, 'only'), '"only" on a shape');
    if (has(s, 'g') && !(env.groups && has(env.groups, s.g))) throw notBuilt(at(path, 'g'), '"g" outside its layer\'s groups');
    if (has(s, 'g') && (s.k === 'fx' || has(MARKS, s.k) || env.marks.includes(s.k))) throw notBuilt(at(path, 'g'), '"g" on ' + (s.k === 'fx' ? 'an effect' : 'a mark'));
    return { k: s.k, g: has(s, 'g') ? s.g : null, r: kind.compile(s, path, env) };
  }
  /* Draws a shape, unless its group is hidden in this frame (E.off, from its layer's keyframes and
     the screen), moved along by its group's dx (E.dx, which the training act gives the target's
     group) and by its group's dx and dy from its layer's keyframes (E.mv, [dx, dy]). */
  function drawShape(c, E, ox, oy) {
    if (c.g !== null && E.off && E.off[c.g]) return;
    let dx = c.g !== null && E.dx && has(E.dx, c.g) ? E.dx[c.g] : 0, dy = 0;
    if (c.g !== null && E.mv && has(E.mv, c.g)) { dx += E.mv[c.g][0]; dy = E.mv[c.g][1]; }
    (has(SHAPES, c.k) ? SHAPES[c.k] : MARKS[c.k]).draw(c.r, E, dx ? ox + dx : ox, dy ? oy + dy : oy);
  }

  /* ---- Predicates and layers -------------------------------------------------------------------
     A predicate compiles to { n, id, neg, sky }: n a name of PREDICATES or 'cond', with id the
     condition, and sky whether the pack is of format 1.5 or later. There dawn, day, dusk and night
     hold in that phase of the sky, for the state being drawn (the frame's phase, 'night' when it
     gives none), and fair while the weather is clear or broken cloud short of a strong wind (the
     frame's fair, true when it gives none). Before 1.5 the medieval world was drawn at night, so
     night always holds and day never does. From 1.11 own (with id the upgrade's local id and long
     its long name, <pack>/<id>) holds while that upgrade is up (Upgrades, below): on the wall
     while it is owned, not put away and not waiting for its moment, and in a picture of a scene
     (s.picture, the settings screen's) whether or not it waits; inside withoutDecor() never, or
     with its up exactly for the upgrades up names. */
  const FROM_FRAME = { tv: 'tv', inBed: 'inBed', helmOff: 'helmOff', strike: 'strike' };
  const PHASES = ['dawn', 'day', 'dusk', 'night'];
  function predicate(v, sky, packId) {
    const neg = v[0] === '!', name = neg ? v.slice(1) : v;
    if (name.startsWith('own:')) return { n: 'own', id: name.slice(4), long: packId + '/' + name.slice(4), neg, sky };
    return name.startsWith('cond:') ? { n: 'cond', id: name.slice(5), neg, sky } : { n: name, id: null, neg, sky };
  }
  function holds(p, s) {
    let v;
    if (p.n === 'cond') v = !!(s.w && s.w.id === p.id);
    else if (p.n === 'own') v = onlyUp ? onlyUp.has(p.long) : !bare && (s && s.picture ? ups.all : ups.wall).has(p.long);
    else if (PHASES.includes(p.n)) v = p.sky ? (typeof s.phase === 'string' ? s.phase : 'night') === p.n : p.n === 'night';
    else if (p.n === 'fair') v = s.fair !== false;
    else v = !!s[FROM_FRAME[p.n]];
    return p.neg ? !v : v;
  }
  /* ---- Groups and keyframes ---------------------------------------------------------------------
     A moving or over layer may declare groups, name one on a shape with "g", and drive them with
     keyframes. What is built: a clock in whole milliseconds ("ms": true), looping or not, started at
     phase, with four kinds of track. A show track hides its group's shapes while its value is 0; a
     dx or a dy track moves them by its value; a palette track ("pal": "set.entry") gives the pack's
     palette entry its colour, for the shapes of the layer that name it. Each of those holds a key
     from its time until the next one's, as 1.0's step ease does, the first key's value before it.
     A wave track ({ g, ch, wave: [amp, div, phase], round }) moves its group by amp * sin(t / div +
     phase) of the scene's time t, rounded to whole pixels when round is true, as Math.round(
     Math.sin(t / 190) * 1.5) is. The clock is the scene's time modulo the period, both in ms, so a
     show track of [[0, 1], [150, 0]] over 450 shows its group from 0 to before 150 of every 450 ms,
     the code's Math.floor(t / 150) % 3 === 0. (Dividing first, as (t / period) % 1, would put 600 ms
     of a 450 ms clock a hair before the key at 150.) */
  const SHOW = 0, MOVE = 1, WAVE_MOVE = 2, PAL = 3;
  function keyframes(a, path) {
    if (a.ms !== true) throw notBuilt(path, 'a clock in seconds');
    if (has(a, 'trigger')) throw notBuilt(at(path, 'trigger'), 'a triggered clock');
    const tracks = a.tracks.map((t, i) => {
      const p = idx(at(path, 'tracks'), i), axis = t.ch === 'dy' ? 1 : 0;
      if (has(t, 'wave')) return { kind: WAVE_MOVE, g: t.g, axis, wave: t.wave.slice(), round: t.round === true };
      if (has(t, 'ease') && t.ease !== 'step') throw notBuilt(at(p, 'ease'), 'the ease ' + quote(t.ease));
      const times = t.keys.map(k => k[0]), values = t.keys.map(k => k[1]);
      if (has(t, 'pal')) return { kind: PAL, pal: t.pal, times, values };
      if (t.ch !== 'show' && t.ch !== 'dx' && t.ch !== 'dy') throw notBuilt(at(p, 'ch'), 'the channel ' + quote(t.ch));
      return { kind: t.ch === 'show' ? SHOW : MOVE, g: t.g, axis, times, values };
    });
    return { period: a.period, loop: a.loop, phase: (a.phase || 0) * a.period, tracks };
  }
  /* The palette entries a layer's keyframes drive, as "set.entry". */
  const palsOf = a => (a ? a.tracks.filter(t => t.kind === PAL).map(t => t.pal) : []);
  /* The value of a step track at u ms into the clock. */
  function stepAt(tr, u) {
    const T = tr.times, n = T.length;
    if (n === 1 || u <= T[0]) return tr.values[0];
    if (u >= T[n - 1]) return tr.values[n - 1];
    let i = 0;
    while (T[i + 1] <= u) i++;
    return tr.values[i];
  }
  /* What the keyframes a do at scene time t: the groups hidden, by name (off); each group's move,
     [dx, dy] (mv); and the colours of the palette entries they drive (pal). */
  function animate(a, t) {
    const tt = t > 0 ? t : 0, P = a.period;
    const u = a.loop ? ((tt + a.phase) % P + P) % P : Math.min(P, a.phase + tt);
    const off = {}, mv = {}, pal = {};
    const move = (g, axis, d) => { if (!has(mv, g)) mv[g] = [0, 0]; mv[g][axis] += d; };
    for (const tr of a.tracks) {
      if (tr.kind === SHOW) { if (stepAt(tr, u) === 0) off[tr.g] = true; }
      else if (tr.kind === MOVE) move(tr.g, tr.axis, stepAt(tr, u));
      else if (tr.kind === WAVE_MOVE) { const v = tr.wave[0] * Math.sin(t / tr.wave[1] + tr.wave[2]); move(tr.g, tr.axis, tr.round ? Math.round(v) : v); }
      else pal[tr.pal] = stepAt(tr, u);
    }
    return { off, mv, pal };
  }

  function layer(l, path, env) {
    const when = (l.when || []).map(v => predicate(v, env.skyFormat, env.pack.id));
    for (const p of when) if (p.n !== 'cond' && !PHASES.includes(p.n) && !(p.n === 'fair' && env.skyFormat) && !(p.n === 'own' && env.pack.format[1] >= 11) && !has(FROM_FRAME, p.n)) throw notBuilt(at(path, 'when'), 'the predicate ' + quote(p.n));
    const anim = has(l, 'anim') ? keyframes(l.anim, at(path, 'anim')) : null, inner = Object.assign({}, env, { groups: l.groups || null, animPal: palsOf(anim) });
    const screen = env.screen && l.groups && has(l.groups, env.screen) ? env.screen : null;
    return { when, anim, screen, shapes: l.shapes.map((s, i) => shape(s, idx(at(path, 'shapes'), i), inner)) };
  }
  /* Draws the layers whose when holds, each with its keyframes of the moment, and with the screen's
     group (the scene's screen.group) hidden while the television is off. */
  function drawLayers(list, E) {
    for (const l of list) {
      if (!l.when.every(p => holds(p, E.s))) continue;
      const a = l.anim ? animate(l.anim, E.t) : null;
      E.off = a ? a.off : null; E.mv = a ? a.mv : null; E.pal = a ? a.pal : null;
      if (l.screen && !E.s.tv) E.off = Object.assign({}, E.off, { [l.screen]: true });
      for (const c of l.shapes) drawShape(c, E, 0, 0);
      E.off = null; E.mv = null; E.pal = null;
    }
  }

  /* ---- Scenes ---------------------------------------------------------------------------------- */

  /* The fields of a scene this engine does not build yet: the pole drawn under a high place. sound
     and companion are not read: they are reserved slots. decor is read from format 1.6
     (Decorations, below). The compiled scene leaves out quiet and name, which catalogue() reads
     from the pack's data for the settings (the quiet scenes on offer, and each scene's name on the
     screen). Nor are the anvil's spark, the bed's blanket and the
     screen's glow, which say what the scene's own shapes draw (the hammer's sparks, the blanket over
     the sleeper and the television's light). */
  const LATER = ['pole'];

  /* The rests of a scene: where the watcher's gear is set down (docs/rig.md, Gear at rest). A frame,
     { x, y, a }, is where the weapon lies, its grip's middle at (x, y) and a its angle, "upright" 0
     and "flat" pi/2 or a number of radians; a place, { kind, x, y, w, h }, is where a rest view
     goes. Each compiles to the code scenes' own form, with spot true when its x counts from the
     spot ("from": "spot"). */
  const ANGLES = { upright: 0, flat: Math.PI / 2 };
  function restOf(r) {
    const spot = r.from === 'spot';
    return has(r, 'kind') ? { kind: r.kind, x: r.x, y: r.y, w: r.w, h: r.h, spot } : { x: r.x, y: r.y, a: typeof r.a === 'number' ? r.a : ANGLES[r.a], spot };
  }
  /* The rests as the scene interface gives them, as the code scenes' RESTS: without spot. */
  function restsOut(rests) {
    const out = {};
    for (const n of Object.keys(rests)) { const { spot, ...r } = rests[n]; out[n] = r; }
    return out;
  }
  /* The shapes of the stamp each frame of the scene names, compiled as a stamp's, by rest. */
  function restStamps(v, env) {
    const out = {};
    for (const n of Object.keys(v.rests || {})) {
      const st = v.rests[n].stamp;
      if (st === undefined) continue;
      const inner = Object.assign({}, env, { stamp: true, using: [st] });
      out[n] = freeze(env.pack.data.stamps[st].map((t, i) => shape(t, 'stamps.' + st + '[' + i + ']', inner)));
    }
    return out;
  }

  /* What a scene hosts: the scene gives its hosts as they are, which the engine plays its events
     by (KW.engine.hosts), and the flies and the crate both follow the one flag outdoors too, so a
     scene gives outdoors when it hosts both, and one that hosts either alone cannot be drawn as it
     says. A foe needs the scene's foe zone, foeZone, which the field foe gives. */
  function outdoors(hosts, path) {
    const flies = hosts.includes('flies'), crate = hosts.includes('crate');
    if (flies !== crate) throw notBuilt(path, flies ? 'hosting the flies without the crate' : 'hosting the crate without the flies');
    return flies;
  }
  /* The foe's zone, { side, spans }, as a code scene gives it, and with a wall the line the foe
     climbs over, wallAt(x): high[1] where x + offset falls in the first high[0] of each period, low
     elsewhere, with the battlement's own arithmetic, ((x + 70) % 160 + 160) % 160 < 80. Without a
     wall there is no wallAt, and the foe digs out of the ground. */
  function foeOf(z) {
    const zone = { side: z.side, spans: z.spans.map(s => [s[0], s[1]]) };
    if (!has(z, 'wall')) return { zone, wallAt: null };
    const { period, offset, low } = z.wall, width = z.wall.high[0], high = z.wall.high[1];
    return { zone, wallAt: x => ((((x + offset) % period) + period) % period < width ? high : low) };
  }

  /* ---- Acts -----------------------------------------------------------------------------------
     The acts the engine plays in a scene through its act(t, s), which the engine calls each frame
     after strolling (engine.js). Until the engine plays them from a scene's act parts itself, the
     compiler builds act from the part, with the numbers of the act as the code scenes have them, so
     that the engine reads a compiled scene as it reads a code one.

     The target: the watcher trains on it. At the spot whose round's act is train, while all is
     quiet, a swing of TRAIN.swing ms every target.every ms, the target struck target.hitAt ms in;
     while the CPU runs hot, a swing every second, struck 470 ms in, the eyes half shut and the body
     bobbing. A blow counts once, and is not counted again within TRAIN.rest ms (TRAIN.hot.rest while
     hot). Struck, the target's group wobbles for TRAIN.wobble.ms, by a sine that dies away, rounded
     to whole pixels: the named value targetDx, and the group's dx. A triggered effect counts its time
     from the blow. Each compiled scene keeps the time of its last blow, as yard.js keeps dummyHit.
     With a weapon that fires the watcher shoots instead, on the same beats, from where the engine
     puts it (KW.engine.shots.practiceX), at the middle of the target's group, at, and the blow is
     the moment the shot lands (KW.engine.shots.practice); running hot, it shoots once it has walked
     there. */
  const TRAIN = { swing: 900, rest: 2000, hot: { every: 1000, at: 470, rest: 600, bob: 170 }, wobble: { ms: 900, div: 60, amp: 15 } };
  /* Whether the watcher trains at a round whose act is train: while all is quiet, and while
     something streams, which the watcher patrols through too, as yard.js has it. */
  const trains = s => s.w.lv === 0 || s.w.id === 'streaming';
  function trainOn(part, at) {
    let hit = -1e9;
    const H = TRAIN.hot, Wb = TRAIN.wobble;
    function act(t, s) {
      const o = s.o, here = s.here, K = KW.knight;
      if (outside(() => K.fired())) {
        const shot = (t0, len) => { const l = outside(() => KW.engine.shots.practice(o, t, t0, len, at)); if (l !== null && hit < l - 1) hit = l; };
        if (here && here.act === 'train' && trains(s)) { const c = here.el % part.every; if (c < TRAIN.swing) shot(t - c, TRAIN.swing); }
        if (s.w.id === 'cpu_hot') { o.eyes = 'half'; o.bob = Math.floor(t / H.bob) % 2; if (!o.walk) shot(t - t % H.every, H.every); }
        return;
      }
      if (here && here.act === 'train' && trains(s)) { const c = here.el % part.every; if (c < TRAIN.swing) { outside(() => K.swing(o, c / TRAIN.swing, 1)); if (c > part.hitAt && t - hit > TRAIN.rest) hit = t; } }
      if (s.w.id === 'cpu_hot') { const c = t % H.every; outside(() => K.swing(o, c / H.every, 1)); if (c > H.at && t - hit > H.rest) hit = t; o.eyes = 'half'; o.bob = Math.floor(t / H.bob) % 2; }
    }
    /* The frame's values at t: the wobble, the time since the blow, and the group it moves. */
    function frame(E, t) {
      const a = t - hit, w = a < Wb.ms ? Math.round(Math.sin(a / Wb.div) * Wb.amp * (1 - a / Wb.ms)) : 0;
      E.targetDx = w; E.since = a; E.dx = { [part.group]: w };
      return E;
    }
    return { act, frame, struck: () => hit };
  }

  /* The middle of the box the shapes of the target's group paint, [x, y] rounded, from the scene's
     moving and over layers, where the group is: where a shot at the target aims. A target of format
     1.1 has no aim point of its own, and is shot here. */
  function targetMid(data, v, group) {
    let b = null;
    for (const k of ['moving', 'over']) for (const l of v[k]) for (const sh of l.shapes || []) {
      if (sh.g !== group) continue;
      const e = KW.pack.shapeBox(data, sh);
      if (e) b = b ? [Math.min(b[0], e[0]), Math.min(b[1], e[1]), Math.max(b[2], e[2]), Math.max(b[3], e[3])] : e;
    }
    return b ? freeze([Math.round((b[0] + b[2]) / 2), Math.round((b[1] + b[3]) / 2)]) : null;
  }

  /* Keyframes of the smith's acts: rows of numbers, the first the time, the last a row's ease into
     it by name (smooth when a row names none). seg() finds the two rows around t and how far
     between them it is, eased, as smithy.js does. */
  const SMITH_EASES = { smooth: q => q * q * (3 - 2 * q), ease: D.ease, line: q => q, fall: q => Math.pow(q, 2.5) };
  function seg(keys, t) {
    let i = 0;
    while (i < keys.length - 2 && t >= keys[i + 1][0]) i++;
    const k0 = keys[i], k1 = keys[i + 1], q = D.clamp01((t - k0[0]) / Math.max(1, k1[0] - k0[0]));
    return [k0, k1, SMITH_EASES[typeof k1[k1.length - 1] === 'string' ? k1[k1.length - 1] : 'smooth'](q)];
  }

  /* The anvil: the watcher hammers the weapon that lies on it, while updating. It is hammer() in
     smithy.js with the smithy's numbers in ANVIL: one blow every ANVIL.period ms, the cycle starting
     at the blow on the blade, the hammer bouncing up, rising over the right shoulder, hanging at the
     top and falling fast through its arc, the body leaning into the blow and sinking at the knees,
     each row of ANVIL.keys the part of the cycle, the hammer's angle, the right hand's distance and
     angle from its shoulder, how far it is pinned to the point that lays the hammer's face on the
     blade, the lean, the crouch and the head's dy. The face meets the blade's top edge ANVIL.at past
     the middle of the weapon's grip at the anvil's rest; the left hand holds the grip. The weapon is
     the one lying in the backdrop; the scene's weapon says whether it is put away. strike holds
     through the first ANVIL.strike of the cycle, the eyes shut, and a triggered effect is drawn at
     the blow's progress, from 0 to 1 over it, which is the sparks the hammer throws; a progress bar
     fills over ANVIL.progress ms. The anvil's places count from the spot the watcher works at: the
     act gives its layers that x as the named value spot. The hot tip on the blade is drawn by the
     rest mark at the anvil's rest, below. */
  const ANVIL = { period: 1400, strike: .1, at: 98, progress: 9000, notch: 12,
    keys: [[0, 1.66, 40, 1.16, 1, 8, 7, .4],
      [.12, 1.26, 46, 1.16, .45, 4, 3, .2, 'ease'],
      [.55, -.12, 70, .32, 0, -4, 0, -.2, 'smooth'],
      [.66, -.24, 72, .27, 0, -5, 0, -.2, 'smooth'],
      [1, 1.66, 40, 1.16, 1, 8, 7, .4, 'fall']] };
  function anvilOn(rest, always) {
    const A = ANVIL;
    function act(t, s) {
      // the hammer plays once the engine has walked the watcher back to the spot the anvil counts from
      if (!plays({ always }, 'updating', s) || (rest.spot && Math.abs(s.kx - spotOf(s)) > 2)) return;
      const o = s.o, K = KW.knight, c = (t % A.period) / A.period, [k0, k1, e] = seg(A.keys, c), v = i => D.lerp(k0[i], k1[i], e);
      const r = v(2), th = v(3), gx = rest.spot ? spotOf(s) + rest.x : rest.x, gy = rest.y;
      // the hammer's face on the blade's top at the blow's angle, and the hand that lays it there
      const b = outside(() => K.rest.reach()), H = outside(() => K.tool.hammer), a = A.keys[0][1], ux = Math.sin(a), uy = -Math.cos(a), nx = Math.cos(a), ny = Math.sin(a);
      const fx = gx + A.at, fy = gy - (b ? b.half : A.notch), f = H.face + 2;
      o.bob = 0; o.lean = Math.round(v(5)); o.crouch = Math.round(v(6)) / 5; o.headDy = v(7);
      o.tool = { kind: 'hammer', a: v(1), R: { off: [Math.sin(th) * r, -Math.cos(th) * r], at: [fx - H.handle * ux - f * nx, fy - H.handle * uy - f * ny], pin: v(4) }, L: { at: [gx - 5, gy + 1] } };
      s.strike = c < A.strike;
      o.progress = (t % A.progress) / A.progress;
      o.mouth = 'smile';
      if (s.strike) o.eyes = 'closed'; else if (c < A.keys[2][0]) o.eyes = 'happy'; else { o.eyes = 'open'; o.look = 1; }
    }
    /* The frame's values at t: the spot's x, and the blow's progress while the hammer strikes. */
    function frame(E, t) {
      E.spot = spotOf(E.s);
      E.since = E.s.strike ? (t % A.period) / A.period / A.strike : null;
      return E;
    }
    return { act, frame };
  }

  /* The bellows (format 1.3): the watcher pumps them while the CPU runs hot. It is bellows() in
     smithy.js with its numbers in BELLOWS: standing at the part's stand, once every 2 pi times the
     part's div ms, so that a glow's wave of that div keeps time with it, pressed with a push that
     gathers pace through BELLOWS.press of the period and let up through the rest. The named value
     pump, 0 open and 1 pressed, is given to the moving and over layers, so that each point of the
     bellows' moving shapes is its open point plus pump times its travel. The handle's crossbar, its
     middle at the part's handle open, goes down the part's travel pressed, and the hands hold it at
     BELLOWS.R and BELLOWS.L from its middle; the body leans in by BELLOWS.lean and sinks
     BELLOWS.crouch pixels with each push. */
  const BELLOWS = { press: .38, lean: [1, 6], crouch: 7, R: [17, 0], L: [-5, 1] };
  function bellowsOn(part) {
    const B = BELLOWS, P = 2 * Math.PI * part.div;
    const pumpAt = t => { const c = (t % P) / P; return c < B.press ? Math.pow(c / B.press, 3) : 1 - SMITH_EASES.smooth((c - B.press) / (1 - B.press)); };
    function act(t, s) {
      if (!plays(part, 'cpu_hot', s)) return;
      const o = s.o, p = pumpAt(t), hx = part.handle[0], hy = part.handle[1] + part.travel * p;
      o.bob = 0; o.lean = Math.round(B.lean[0] + B.lean[1] * p); o.crouch = Math.round(B.crouch * p) / 5; o.look = 1;
      s.dx = part.stand - s.kx;
      o.tool = { kind: 'lever', two: true, a: 0, R: { at: [hx + B.R[0], hy + B.R[1]] }, L: { at: [hx + B.L[0], hy + B.L[1]] } };
    }
    /* The frame's values at t: how far the bellows are pressed, while they work. */
    function frame(E, t) { E.pump = plays(part, 'cpu_hot', E.s) ? pumpAt(t) : 0; return E; }
    return { act, frame };
  }

  /* The quench (format 1.3): while all is quiet, the watcher heats a blank in the fire, carries it to
     the water and quenches it, looks it over and carries it back. It is quench() in smithy.js with
     its numbers in QUENCH, over a loop of QUENCH.period ms: each row of QUENCH.keys the time, the
     stand the watcher is counted from (0 at the fire, 1 at the water, the part's stand) and its
     offset from there, the right hand on the tongs (dx from the watcher, y on the grid), the tongs'
     angle and the blank's heat; the left hand holds them QUENCH.along nearer the jaws. The watcher
     walks between the stands by s.dx, the spot staying where it is. The blank is in the water
     through QUENCH.wet, cut at the water's face, the part's water y, where its rings spread (drawn
     before the devices, at the things mark); over everything the steam rises from the water at
     QUENCH.steam, the drips fall from the blank's point through QUENCH.drip and a glint runs along
     it through QUENCH.glint (quenchOver, below). */
  const QUENCH = { period: 14400, along: 16, wet: [5560, 7560], steam: 5650, shut: 400, drip: [7700, 8400], glint: [8500, 9300], smile: [7950, 10500], nod: [9500, 9900, .6], fire: [2200, 13300],
    keys: [[0, 0, 0, 46, 420, 1.62, .75],
      [1000, 0, 0, 46, 420, 1.62, 1],
      [1700, 0, -80, 20, 420, 1.62, 1],
      [2200, 0, -80, 34, 402, .6, 1],
      [5000, 1, 0, 34, 402, .6, .92, 'line'],
      [5250, 1, 0, 46, 394, 1.57, .9],
      [5450, 1, 0, 22, 382, 2.6, .9],
      [5600, 1, 0, -46, 386, 3.3, .9],
      [5800, 1, 0, -46, 394, 3.3, .9],
      [6400, 1, 0, -46, 394, 3.3, 0],
      [7300, 1, 0, -46, 392, 3.36, 0],
      [7650, 1, 0, -52, 380, 4.4, 0],
      [7950, 1, 0, -44, 392, 5.75, 0],
      [10200, 1, 0, -42, 388, 5.82, 0],
      [10500, 1, 0, -40, 396, 5.8, 0],
      [13300, 0, -80, -40, 396, 5.8, 0, 'line'],
      [13500, 0, -80, -46, 392, 4.71, 0],
      [13650, 0, -80, -10, 382, 3.3, 0],
      [13800, 0, -80, 22, 386, 2.4, 0],
      [14000, 0, -60, 30, 418, 1.62, 0],
      [14400, 0, 0, 46, 420, 1.62, .75, 'line']] };
  /* Where the quench of the part q is at tq ms into its loop: the watcher's x, whether it walks
     and which way, the right hand, the tongs' angle and the blank's heat. */
  function quenchAt(q, tq) {
    const [k0, k1, e] = seg(QUENCH.keys, tq), x0 = q.stand[k0[1]] + k0[2], x1 = q.stand[k1[1]] + k1[2], v = i => D.lerp(k0[i], k1[i], e);
    const x = Math.round(D.lerp(x0, x1, e));
    return { x, walk: x0 !== x1 ? Math.sign(x1 - x0) : 0, R: [x + v(3), v(4)], a: v(5), heat: v(6) };
  }
  const wetAt = tq => tq >= QUENCH.wet[0] && tq < QUENCH.wet[1];
  function quenchOn(part) {
    const Q = QUENCH;
    function act(t, s) {
      const tq = quenchClock(part, t, s);
      if (tq === null) return;
      const o = s.o, q = quenchAt(part, tq), wet = wetAt(tq);
      o.bob = 0; o.walk = q.walk !== 0;
      s.dx = q.x - s.kx;
      o.tool = { kind: 'tongs', two: true, a: q.a, heat: q.heat, cut: wet ? part.water[1] : null, R: { at: q.R }, L: { along: Q.along } };
      o.mouth = 'flat';
      o.look = q.walk || (tq < Q.fire[0] || tq >= Q.fire[1] ? 1 : -1);
      if (tq >= Q.steam && tq < Q.steam + Q.shut) o.eyes = 'closed';
      if (tq >= Q.smile[0] && tq < Q.smile[1]) { o.mouth = 'smile'; if (tq >= Q.nod[0] && tq < Q.nod[1]) o.headDy = Q.nod[2]; }
    }
    return { act, frame: E => E };
  }
  /* The rings on the water while the blank is in it, from where it went in, as smithy.js draws them:
     two at a time, each spreading and fading over RINGS.ms. */
  const RINGS = { ms: 700, n: 2, a: .55, outer: [5, 12, 1, 2, '#cfe6ff'], inner: [3, 12, 0, 2, '#2b5ea8'], dy: 2 };
  function ringsAt(q, tq) {
    const a = tq - QUENCH.wet[0], [wx, wy] = q.water, R = RINGS, O = R.outer, I = R.inner;
    for (let i = 0; i < R.n; i++) {
      const k = ((a / R.ms) + i / R.n) % 1;
      D.alpha(R.a * (1 - k)); D.ell(wx, wy + R.dy, O[0] + k * O[1], O[2] + k * O[3], O[4]); D.ell(wx, wy + R.dy, I[0] + k * I[1], I[2] + k * I[3], I[4]); D.alpha(1);
    }
  }
  /* Over everything while the quench plays, as smithy.js draws it: the steam off the water, a burst
     of STEAM.big puffs as the blank goes in and a thinner plume while it cools; the drips off the
     blank's point as it comes out; and the glint that runs along it as it is looked over. */
  const STEAM = { ms: 3000, n: 14, big: 6, start: [50, 300, 180], life: [1300, 1500], spread: [29, 34, 17], sway: [4, 10], rise: [4, 150, 120, 3, 4],
    r: [12, 30, 8, 18], a: [.9, .5, .7, .35], colours: ['#e9eef8', '#ffffff'], drip: { ms: 420, n: 3, fall: [50, 60], colour: '#9fd0ff' }, glint: { inset: [10, 20], size: [8, 4], colour: '#ffffff' } };
  function quenchOver(q, tq) {
    const S = STEAM, [wx, wy] = q.water, a = tq - QUENCH.steam, A = D.alpha;
    if (a >= 0 && a < S.ms) {
      for (let i = 0; i < S.n; i++) {
        const big = i < S.big, st = big ? i * S.start[0] : S.start[1] + (i - S.big) * S.start[2], k = (a - st) / (big ? S.life[0] : S.life[1]);
        if (k < 0 || k > 1) continue;
        const x = wx + ((i * S.spread[0]) % S.spread[1]) - S.spread[2] + Math.sin(k * S.sway[0] + i) * S.sway[1] * k, y = wy - S.rise[0] - k * (big ? S.rise[1] : S.rise[2]) - (i % S.rise[3]) * S.rise[4];
        const r = (big ? S.r[0] : S.r[2]) + k * (big ? S.r[1] : S.r[3]);
        A((big ? S.a[0] : S.a[2]) * (1 - k)); D.ell(x, y, r, r * .8, S.colours[0]); A((big ? S.a[1] : S.a[3]) * (1 - k)); D.ell(x - r * .3, y - r * .25, r * .5, r * .4, S.colours[1]); A(1);
      }
    }
    const G = KW.knight.tool.tongs, B = KW.knight.tool.blank, Dr = S.drip, Gl = S.glint;
    if (tq >= QUENCH.drip[0] && tq < QUENCH.drip[1]) {
      const qa = quenchAt(q, tq), s0 = G.len + B.len, tx = qa.R[0] + Math.sin(qa.a) * s0, ty = qa.R[1] - Math.cos(qa.a) * s0;
      for (let i = 0; i < Dr.n; i++) { const k = ((tq - QUENCH.drip[0]) / Dr.ms + i / Dr.n) % 1; if (ty + k * Dr.fall[0] > wy) continue; D.Rh(tx - 1 + i * 2, ty + k * k * Dr.fall[1], 2, 3, Dr.colour); }
    }
    if (tq >= QUENCH.glint[0] && tq < QUENCH.glint[1]) {
      const qa = quenchAt(q, tq), k = (tq - QUENCH.glint[0]) / (QUENCH.glint[1] - QUENCH.glint[0]), along = G.len + Gl.inset[0] + k * (B.len - Gl.inset[1]);
      KW.sprites.spark(qa.R[0] + Math.sin(qa.a) * along, qa.R[1] - Math.cos(qa.a) * along, Gl.size[0] + Math.round(Gl.size[1] * Math.sin(k * Math.PI)), Gl.colour);
    }
  }
  /* The acts of a scene with an anvil, bellows or a quench, each in its own condition, as one act
     and one frame: the anvil's while updating, the bellows' while the CPU runs hot, the quench's
     while all is quiet. */
  function smithOn(v) {
    const parts = [];
    if (has(v, 'anvil')) parts.push(anvilOn(restOf(v.rests[v.anvil.rest]), only(v, 'updating')));
    if (has(v, 'bellows')) parts.push(bellowsOn(freeze({ stand: v.bellows.stand, handle: v.bellows.handle.slice(), travel: v.bellows.travel, div: v.bellows.div, always: only(v, 'cpu_hot') })));
    if (has(v, 'quench')) parts.push(quenchOn(quenchPart(v)));
    if (parts.length === 1) return parts[0];
    return { act(t, s) { for (const p of parts) p.act(t, s); }, frame(E, t) { for (const p of parts) p.frame(E, t); return E; } };
  }
  /* The quench part of a scene, as the act and its drawings read it. In a scene with a round whose
     act is quench (format 1.4) it plays at that stop of the watcher's patrol, one loop from the
     stop's start, as smithy.js plays it; otherwise it plays while all is quiet, on the scene's time. */
  const quenchPart = v => freeze({ water: v.quench.water.slice(), stand: v.quench.stand.slice(), always: false, stop: v.rounds.some(r => r.act === 'quench') });
  /* The quench's clock at t in the frame s: ms into its loop, or null while it does not play. */
  function quenchClock(q, t, s) {
    if (q.stop) return s.here && s.here.act === 'quench' && s.here.el < QUENCH.period ? s.here.el : null;
    return plays(q, 'idle', s) ? t % QUENCH.period : null;
  }
  /* The blade's hot tip, part of the anvil's act, on the weapon lying with its grip's middle at
     (x, y): at its point (b.to along the blade) and between its edges (b.half either side), a glow
     that flickers, a dithered patch where the heat starts, three bands of red to orange that start
     TIP.bands[i][0] short of the point, the point white-hot and two lines of shine and shade, all
     from smithy.js. A weapon that gives no blade (b null) shows none, and so does one that only
     fires, which has no blade to heat (heated). */
  const heated = () => { const K = KW.knight, f = K.fired(); return f && f.use === 'fire' ? null : K.rest.reach(); };
  const TIP = {
    glow: { back: 31, r: 56, colour: '#ff8a3d', a: [.14, .03, 120] }, dith: { back: 87, w: 14, colour: '#7a2a1d' },
    bands: [[73, 57, '#8f231d'], [57, 43, '#cc352c'], [43, 30, '#ff5a1e']],
    point: { back: 30, colour: '#ffb000' }, core: { back: 27, to: 11, inset: 7, colour: '#fff3a0' },
    lines: { back: 71, w: 42, shine: [3, 'rgba(255,240,180,.55)'], shade: [6, 'rgba(60,10,0,.35)'] }
  };
  function hotTip(gx, gy, b, t) {
    if (!b) return;
    const to = b.to, h = b.half, G = TIP.glow, Q = TIP.dith, P = TIP.point, C = TIP.core, Ln = TIP.lines;
    D.glow(gx + (to - G.back), gy, G.r, G.colour, G.a[0] + G.a[1] * Math.sin(t / G.a[2]));
    D.dith(gx + (to - Q.back), gy - (h - 1), Q.w, 2 * h - 1, Q.colour);
    for (const [x0, x1, c] of TIP.bands) D.Rh(gx + (to - x0), gy - h, x0 - x1, 2 * h + 1, c);
    D.poly([[gx + (to - P.back), gy - h], [gx + to, gy], [gx + (to - P.back), gy + h]], P.colour); D.poly([[gx + (to - C.back), gy - (h - C.inset)], [gx + (to - C.to), gy], [gx + (to - C.back), gy + (h - C.inset)]], C.colour);
    D.Rh(gx + (to - Ln.back), gy - (h - Ln.shine[0]), Ln.w, 2, Ln.shine[1]); D.Rh(gx + (to - Ln.back), gy + (h - Ln.shade[0]), Ln.w, 2, Ln.shade[1]);
  }

  /* The watcher's side of the seat's act, after the moving layers are drawn as court.js does it: the
     watcher talks while the patron is silent and listens, mouth flat, while it talks. */
  function seatTalk(seat, t, s) { if (!plays(seat, 'ssh_session', s)) return; const talks = seatAt(seat, t).talks; s.o.mouth = talks ? 'flat' : 'talk'; s.o.speak = !talks; }

  /* Whether a scene can act nothing but cond. */
  const only = (v, cond) => v.can.every(c => c === cond);
  /* The scene id of the loaded pack (a read() result of format 1.1) compiled to an object with the
     scene interface. Throws when the scene names something this engine does not build. */
  function compile(pack, id) {
    const v = pack.data.scenes[id], path = 'scenes.' + id;
    if (!isObj(v)) throw new Error(path + ': the pack has no such scene');
    for (const k of LATER) if (has(v, k)) throw notBuilt(at(path, k), 'the scene\'s ' + k);
    if (has(v, 'target') && has(v, 'anvil')) throw notBuilt(path, 'a scene with both a target and an anvil');
    for (const k of ['bellows', 'quench']) if (has(v, 'target') && has(v, k)) throw notBuilt(path, 'a scene with both a target and ' + (k === 'bellows' ? 'bellows' : 'a quench'));
    const out = outdoors(v.hosts, at(path, 'hosts')), foe = has(v, 'foe') ? foeOf(v.foe) : null;
    const rests = {};
    if (has(v, 'rests')) for (const n of Object.keys(v.rests)) rests[n] = freeze(restOf(v.rests[n]));
    const bed = has(v, 'bed') ? freeze({ head: v.bed.head.slice(), zeds: v.bed.zeds.slice() }) : null;
    // the sky, the light and the ground (format 1.5): plain data, which sky.js reads as the code
    // scenes give it
    const skyFormat = pack.format[1] >= 5, partOf = k => (skyFormat && has(v, k) ? freeze(JSON.parse(JSON.stringify(v[k]))) : null);
    const skyPart = partOf('sky'), lightPart = partOf('light'), groundPart = partOf('ground');
    const env = { pack, v, stamp: false, using: [], marks: KW.pack.WORLD_LISTS.MARKS, target: has(v, 'target'), anvil: has(v, 'anvil') ? v.anvil : null, rests, restStamps: {}, skyFormat, sky: skyPart,
      bed, screen: has(v, 'screen') ? v.screen.group : null, picks: null,
      seat: has(v, 'seat') ? freeze({ x: v.seat.x, y: v.seat.y, bubble: v.seat.bubble.slice(), turn: v.seat.turn, mouth: v.seat.mouth, always: only(v, 'ssh_session') }) : null,
      quench: has(v, 'quench') ? quenchPart(v) : null };
    env.restStamps = restStamps(v, env);
    // the act, the target's or the smith's (the anvil's, the bellows' and the quench's), and the
    // frame's values it gives the moving and over layers
    const aim = has(v, 'target') ? targetMid(pack.data, v, v.target.group) : null;
    const acted = has(v, 'target') ? trainOn(v.target, aim) : ['anvil', 'bellows', 'quench'].some(k => has(v, k)) ? smithOn(v) : null;
    const frameAt = (t, s) => (acted ? acted.frame(named(t, s), t) : named(t, s));
    const lists = {};
    for (const k of ['still', 'moving', 'over']) lists[k] = freeze(v[k].map((l, i) => layer(l, idx(at(path, k), i), Object.assign({}, env, { where: k }))));
    // the backdrop's key: each predicate the still layers wait on, once, in the order first named,
    // but a layer that waits on an upgrade (own:, format 1.11) counts as a whole, holding or not, so
    // that the predicates of a layer that is not drawn cannot part what is painted alike; then, when
    // they show gear at rest, the spot's x (rounded) if any of its rests counts from the spot, and
    // the name of each slot's equipped item, KW.knight.rest.key(slot), once
    const keyed = [], seen = new Set(), slots = [];
    let bySpot = false, seated = false;
    const nameOf = p => (p.neg ? '!' : '') + p.n + (p.id ? ':' + p.id : '');
    for (const l of lists.still) {
      if (l.when.some(p => p.n === 'own')) {
        const n = l.when.map(nameOf).join('&');
        if (!seen.has(n)) { seen.add(n); const all = l.when; keyed.push({ all }); }
      } else for (const p of l.when) { const n = nameOf(p); if (!seen.has(n)) { seen.add(n); keyed.push(p); } }
      for (const c of l.shapes) if (c.k === 'rest') { if (!slots.includes(c.r.slot)) slots.push(c.r.slot); if (c.r.at.spot) bySpot = true; }
      if (l.shapes.some(c => c.k === 'patron')) seated = true;
    }
    freeze(keyed); freeze(slots);
    // a predicate of the key holds as holds() says, and a whole layer's when while each of it holds
    const held = (p, s) => (p.all ? p.all.every(q => holds(q, s)) : holds(p, s));
    // the gear at rest the still layers paint, and the patron they seat, with its look
    const gear = s => outside(() => (bySpot ? '|' + Math.round(spotOf(s)) : '') + slots.map(n => '|' + KW.knight.rest.key(n)).join('') + (seated ? '|' + patronKey(s) : ''));
    const places = {};
    for (const n of Object.keys(v.things)) places[n] = Object.assign({}, v.things[n]);
    const sc = {
      spot: v.spot, places, can: v.can.slice(), hosts: v.hosts.slice(),
      key: slots.length || seated ? s => keyed.map(p => (held(p, s) ? '1' : '0')).join('') + gear(s) : s => keyed.map(p => (held(p, s) ? '1' : '0')).join(''),
      draw(t, s) { drawLayers(lists.moving, frameAt(t, s)); if (env.seat) seatTalk(env.seat, t, s); }
    };
    // the seat's act holds the watcher at the patron, so a scene with a seat gives no rounds to patrol
    // between, as court.js gives none; nor, before format 1.4, does a scene with an anvil, whose act
    // held the watcher there. From 1.4 the engine walks the watcher back to the spot for the hammer,
    // and the smithy patrols, as smithy.js does
    if (!has(v, 'seat') && (pack.format[1] >= 4 || !has(v, 'anvil'))) sc.rounds = v.rounds.map(r => ({ x: r.x, act: r.act, dur: r.dur }));
    // where the television stands while something streams (format 1.4), as the code scenes give it
    if (has(v, 'tv')) sc.tv = freeze(has(v.tv, 'watch') ? { x: v.tv.x, stand: v.tv.stand, watch: v.tv.watch } : { x: v.tv.x, stand: v.tv.stand });
    // the colours each patron is drawn in, for the settings screen's "As drawn", as court.js gives them
    if (env.seat) sc.drawn = mon => { const P = patronSet(), p = P[has(P, mon) ? mon : 'a']; return { hair: p.drawn.hair.slice(), robe: p.drawn.robe.slice() }; };
    if (has(v, 'rests')) sc.rests = restsOut(rests);
    if (lists.still.length) {
      sc.paint = s => drawLayers(lists.still, named(0, s));
      // one still layer at a time, for the sky's backdrop, which paints them a slice at a time
      // (sky.js); a scene of format 1.5 alone
      if (skyFormat) { sc.stillLayers = lists.still.length; sc.paintLayer = (s, i) => drawLayers(lists.still.slice(i, i + 1), named(0, s)); }
    }
    // the over layers, the sleeper's Zs over everything at night in a scene with a bed, and the
    // steam, the drips and the glint while the quench plays
    const q = env.quench;
    if (lists.over.length || bed || q) sc.over = (t, s) => {
      drawLayers(lists.over, frameAt(t, s));
      if (bed && s.w && s.w.id === 'night') outside(() => zedsAt(bed, t));
      const tq = q ? quenchClock(q, t, s) : null;
      if (tq !== null) outside(() => quenchOver(q, tq));
    };
    if (bed) sc.bed = true;
    if (acted) sc.act = acted.act;
    // where a shot at the target aims: the middle of the box of its group's shapes
    if (aim) { sc.target = aim; sc.struck = acted.struck; }
    if (v.weapon === 'away') sc.sword = false;
    if (v.helmet === 'off') sc.helmet = false;
    if (out) sc.outdoors = true;
    if (foe) { sc.foeZone = freeze(foe.zone); if (foe.wallAt) sc.wallAt = foe.wallAt; }
    // the stretch of floor an import's crate lands on, which the engine reads (crateX)
    if (has(v, 'crate')) sc.crate = freeze({ span: [v.crate.span[0], v.crate.span[1]] });
    // the scene's own frame cost, from the pack's counts, which the weather's thinning leaves room for
    if (skyFormat && pack.world && pack.world.scenes && pack.world.scenes[id] && pack.world.scenes[id].frame) sc.cost = pack.world.scenes[id].frame.cost;
    if (skyPart) sc.sky = skyPart;
    if (lightPart) sc.light = lightPart;
    if (groundPart) sc.ground = groundPart;
    // the stages its conditions play (format 1.9), which stages.js plays
    if (pack.format[1] >= 9 && has(v, 'stages')) sc.stages = stagesOf(pack, id, v.stages);
    // the tally (format 1.8) and the lectern (1.9), under the decorations: a counting corner of 1.7 is
    // read and not drawn
    if (pack.format[1] >= 8 && has(v, 'realm')) hangTally(sc, pack.id === MEDIEVAL ? id : pack.id + '/' + id, v.realm);
    // the decor places (format 1.6), and what the layout in use places in them
    if (pack.format[1] >= 6 && has(v, 'decor')) decorate(sc, pack.id === MEDIEVAL ? id : pack.id + '/' + id, v.decor);
    return sc;
  }

  /* ---- Props ----------------------------------------------------------------------------------
     The prop set props.medieval gives the drawing of each kind of device (docs/cast.md, The
     devices). A kind compiles to { draw, mark, from } with the interface of KW.props.KINDS:
     draw(x, y, t, ok, part) draws it standing on the base (x, y), up (ok) or gone, its still part
     (part 'still'), its moving part ('moving') or both, and mark is the height above the base of the
     top of the question mark the engine draws over it. Its shapes are drawn moved to the base. The
     lamp is the engine's: a pair is where the engine's own lamp stands, its rim painted with the
     still part and its light (KW.props.lampHD) in the moving part, after the kind's own shapes. A
     lamp of the kind's own, { at, box, lit, dark, light }, is two stamps of pix shapes, each painted
     once into a canvas of its own the size of the two together, the lit drawing laid over the dark
     one, so that where the lit drawing is clear the dark one shows in both; each frame it is drawn
     as the pie's is (ownLampHD in props.js): a soft light of radius LAMP_GLOW at at, in light
     while up (the engine's green when it gives none) and the down lamp's red while gone, as
     strongly as the loop is bright, the dark canvas, and the lit canvas over it at the loop's
     level. Its drawings must lie inside its box, each pix shape at a whole point. */
  const PROPS = 'props.medieval', LAMP_GLOW = 24;
  let compiles = 0;
  /* The compiling of shapes that are drawn where the engine puts them, a prop's or a cast member's:
     placed says which, for the reasons, and refuses the marks, the tiles and an effect placed on the
     screen by a field of its own. */
  const placedEnv = (pack, placed) => ({ pack, stamp: false, using: [], marks: KW.pack.WORLD_LISTS.MARKS, target: false, anvil: null, rests: {}, restStamps: {}, bed: null, screen: null, picks: null, placed });
  /* A canvas of w by h painted once from cells, a colour or null for each pixel, row by row. */
  function paintCells(cells, w, h) {
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    const was = D.getCtx();
    D.setCtx(cv.getContext('2d')); D.pix(0, 0, w, h, (i, j) => cells[j * w + i]); D.setCtx(was);
    return cv;
  }
  /* A state's lamp: { at, own }, own null for the engine's lamp, or the kind's own lamp compiled. */
  function lampOf(L, path, env, ok) {
    if (Array.isArray(L)) return { at: [L[0], L[1]], own: null };
    const inner = Object.assign({}, env, { stamp: true, using: [] }), layers = {};
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const f of ['dark', 'lit']) {
      const sp = 'stamps.' + L[f];
      layers[f] = env.pack.data.stamps[L[f]].map((t, i) => {
        const q = idx(sp, i);
        if (t.k !== 'pix') throw notBuilt(at(q, 'k'), 'a lamp drawn with a shape other than pix');
        if (!Number.isInteger(t.p[0]) || !Number.isInteger(t.p[1])) throw notBuilt(at(q, 'p'), 'a lamp\'s pix shape at a point that is not a whole pixel');
        const r = SHAPES.pix.compile(t, q, inner);
        x0 = Math.min(x0, t.p[0]); y0 = Math.min(y0, t.p[1]); x1 = Math.max(x1, t.p[0] + r.w); y1 = Math.max(y1, t.p[1] + r.h);
        return r;
      });
    }
    const bx = L.box[0] / 2, by = L.box[1] / 2;
    if (x0 < -bx || y0 < -by || x1 > bx || y1 > by) throw new Error(at(path, 'box') + ': the lamp\'s drawings reach ' + [x0, y0, x1, y1].join(' ') + ' from its middle, outside its box, ' + [-bx, -by, bx, by].join(' '));
    const w = x1 - x0, h = y1 - y0;
    const cells = f => {
      const out = new Array(w * h).fill(null);
      for (const r of layers[f]) for (let j = 0; j < r.h; j++) for (let i = 0; i < r.w; i++) { const c = r.rows[j][i]; if (c !== '.') out[(r.p[1] - y0 + j) * w + (r.p[0] - x0 + i)] = r.key[c]; }
      return out;
    };
    const dark = cells('dark'), lit = cells('lit').map((c, i) => (c !== null ? c : dark[i])), P = KW.props;
    const glow = ok ? (has(L, 'light') ? L.light : 'rgb(' + P.LAMP.up.rgb.join(',') + ')') : P.LAMP_REDS.down;
    // painted the first time it is drawn, and kept
    const sprites = {}, sprite = f => sprites[f] || (sprites[f] = paintCells(f === 'lit' ? lit : dark, w, h));
    return { at: [L.at[0], L.at[1]], own: { x0, y0, glow, sprite } };
  }
  /* The lamp of one's own at time t, for a device standing on (x, y). */
  function ownLamp(L, x, y, t, ok) {
    const o = L.own, a = outside(() => KW.props.lampLevel(t, ok)), ctx = D.getCtx(), lx = x + L.at[0], ly = y + L.at[1], px = Math.round(lx) + o.x0, py = Math.round(ly) + o.y0;
    D.glow(lx, ly, LAMP_GLOW, o.glow, .3 * a);
    ctx.drawImage(o.sprite('dark'), px, py);
    D.alpha(a); ctx.drawImage(o.sprite('lit'), px, py); D.alpha(1);
  }
  /* The kind of device kind of the loaded pack's prop set, compiled. Throws when it names something
     this engine does not build. */
  function compileKind(pack, set, kind) {
    const sets = pack.data.props, path = 'props.' + set + '.kinds.' + kind;
    const v = isObj(sets) && isObj(sets[set]) && isObj(sets[set].kinds) ? sets[set].kinds[kind] : null;
    if (!isObj(v)) throw new Error(path + ': the pack has no such kind');
    const env = placedEnv(pack, 'a prop'), states = {};
    for (const st of ['up', 'gone']) {
      const x = v[st], p = at(path, st);
      states[st] = {
        still: freeze(x.still.map((t, i) => shape(t, idx(at(p, 'still'), i), env))),
        moving: freeze((x.moving || []).map((t, i) => shape(t, idx(at(p, 'moving'), i), env))),
        lamp: has(x, 'lamp') ? lampOf(x.lamp, at(p, 'lamp'), env, st === 'up') : null
      };
    }
    const P = KW.props;
    function draw(x, y, t, ok, part) {
      const S = ok ? states.up : states.gone, L = S.lamp, E = named(t, null);
      if (part !== 'moving') {
        for (const c of S.still) drawShape(c, E, x, y);
        if (L && !L.own) outside(() => P.lampRim(x + L.at[0], y + L.at[1]));
      }
      if (part !== 'still') {
        for (const c of S.moving) drawShape(c, E, x, y);
        // a state with no lamp shows no light
        if (L && L.own) ownLamp(L, x, y, t, ok); else if (L) outside(() => P.lampHD(x + L.at[0], y + L.at[1], t, ok));
      }
    }
    return Object.freeze({ draw, mark: v.mark, from: pack.id + '#' + (++compiles) });
  }
  /* KW.kinds: the drawing of each kind of device the engine draws, by the contract's kind, as
     KW.props.KINDS gives them in code. baseKinds holds the base world's: those the medieval prop set
     gives once start() has compiled them, and the code's for the rest. useKinds() puts in KW.kinds
     the drawing of each kind from the prop set chosen for it, and the base world's where that set
     cannot give it. */
  const kinds = KW.kinds = {}, baseKinds = {};
  function restoreKinds() {
    for (const o of [kinds, baseKinds]) {
      for (const k of Object.keys(o)) delete o[k];
      Object.assign(o, (KW.props && KW.props.KINDS) || {});
    }
    baseTv = KW.tv = (KW.props && KW.props.TV) || null;
  }

  /* The television a prop set gives (format 1.4), compiled to the interface of KW.props.TV:
     draw(x, y, t, stand, part) draws it with the middle of the stand's foot at (x, y) on the floor,
     the stand (table or crate) and the set on it, h above the floor, in the still part, and the
     picture in the moving part; stands gives each stand's h. */
  function compileTv(pack, set) {
    const sets = pack.data.props, path = 'props.' + set + '.tv';
    const v = isObj(sets) && isObj(sets[set]) ? sets[set].tv : null;
    if (!isObj(v)) throw new Error(path + ': the prop set has no television');
    const env = placedEnv(pack, 'a prop'), list = (l, p) => freeze((l || []).map((t, i) => shape(t, idx(p, i), env)));
    const still = list(v.still, at(path, 'still')), moving = list(v.moving, at(path, 'moving')), stands = {};
    for (const k of ['table', 'crate']) stands[k] = freeze({ h: v.stands[k].h, still: list(v.stands[k].still, at(at(at(path, 'stands'), k), 'still')) });
    function draw(x, y, t, stand, part) {
      const S = stands[stand] || stands.table, fy = y - S.h, E = named(t, null);
      if (part !== 'moving') { for (const c of S.still) drawShape(c, E, x, y); for (const c of still) drawShape(c, E, x, fy); }
      if (part !== 'still') for (const c of moving) drawShape(c, E, x, fy);
    }
    return Object.freeze({ name: v.name, stands: freeze({ table: stands.table.h, crate: stands.crate.h }), draw, from: pack.id + '#' + (++compiles) });
  }
  /* KW.tv: the television the engine stands in a scene while something streams. baseTv is the base
     world's: the medieval prop set's once start() has compiled it, and the code's, KW.props.TV,
     until then or where it cannot. useKinds() puts in KW.tv the television of the prop set most of
     the kinds are chosen from, and the base world's where that set gives none. */
  let baseTv = null;
  restoreKinds();

  /* ---- The cast --------------------------------------------------------------------------------
     The cast of kw.medieval gives the drawings of the engine's supporting cast (docs/cast.md, The
     cast). A member whose id is its role, a dot and a name, as critter.fly, takes the place of the
     code's member of that name in its role's set of KW.cast, critters.fly; a member of a name the
     engine does not know is not compiled. Its shapes are compiled as a prop's and drawn moved to
     where the engine puts it. The engine keeps the motion: where a critter hovers, the swat, the
     poof and the fall.

     A critter compiles to { draw, dead, from } with the interface of KW.props.CRITTERS: draw(x, y,
     flap) draws its frame flap0 (flap 0) or flap1 at (x, y), and dead(x, y) what falls. A shape in a
     group the critter gives an alpha is drawn at that alpha: the canvas's alpha is set as the first
     of a run of such shapes is drawn, and set back to 1 at the first shape after it, which gives the
     calls the code makes (alpha(.85) before the fly's wings, alpha(1) after them).

     A foe compiles to { pose, poses, anchor, size, h, w, mid, crown, exit, from } with the interface
     of KW.props.FOES: pose(name) is a canvas of sprite.size with the pose painted once, its feet at
     sprite.feet (anchor), the first time it is asked for, as foeSprites() in props.js paints them;
     a name that is not a pose gives stand. A pose is its parts, each a list of shapes shared between
     poses and compiled once, in the order it lists them, then its own shapes. The measures and the
     crown are the pack's, and exit names one of the engine's exits, which the foe player keeps. A foe
     of format 1.2 that gives the pose aim has it compiled and painted as the six are, and listed in
     poses after them; one that fires also gives fires, { muzzle, shot }, as the pack does, which the
     foe player plays (engine.js). */
  const ROLE_SETS = { critter: 'critters', foe: 'foes', patron: 'patrons', pet: 'pets' };
  function compileCritter(pack, id, v) {
    const path = 'cast.' + id, env = Object.assign(placedEnv(pack, 'the cast'), { groups: v.groups || null });
    const alphaOf = g => (g !== null && isObj(v.alpha) && has(v.alpha, g) ? v.alpha[g] : 1);
    const list = (shapes, p) => freeze(shapes.map((s, i) => { const c = shape(s, idx(p, i), env); c.a = alphaOf(c.g); return c; }));
    const frames = [list(v.frames.flap0, at(at(path, 'frames'), 'flap0')), list(v.frames.flap1, at(at(path, 'frames'), 'flap1'))], dead = list(v.dead, at(path, 'dead'));
    function drawList(cs, x, y) {
      const E = named(0, null);
      let a = 1;
      for (const c of cs) { if (c.a !== a) { D.alpha(c.a); a = c.a; } drawShape(c, E, x, y); }
      if (a !== 1) D.alpha(1);
    }
    return Object.freeze({ draw(x, y, flap) { drawList(frames[flap ? 1 : 0], x, y); }, dead(x, y) { drawList(dead, x, y); }, from: pack.id + '#' + (++compiles) });
  }
  function compileFoe(pack, id, v) {
    const path = 'cast.' + id, env = placedEnv(pack, 'the cast');
    // the seventh pose, of a foe that fires (format 1.2), after the six when the foe gives it; a
    // library of format 1.1 has no such pose and reads none
    const AIM = KW.pack.FIRE_LISTS ? KW.pack.FIRE_LISTS.FOE_AIM : null;
    const FOE_POSES = KW.pack.WORLD_LISTS.FOE_POSES.concat(AIM && has(v.poses, AIM) ? [AIM] : []);
    const parts = {};
    for (const n of Object.keys(v.parts)) parts[n] = freeze(v.parts[n].map((s, i) => shape(s, idx(at(at(path, 'parts'), n), i), env)));
    const lists = {};
    for (const n of FOE_POSES) {
      const pp = at(at(path, 'poses'), n), own = v.poses[n].shapes.map((s, i) => shape(s, idx(at(pp, 'shapes'), i), env));
      lists[n] = freeze(v.poses[n].parts.map(q => parts[q]).reduce((a, l) => a.concat(l), []).concat(own));
    }
    const [w, h] = v.sprite.size, [ax, ay] = v.sprite.feet, cache = {};
    function pose(name) {
      const n = has(lists, name) ? name : 'stand';
      if (!cache[n]) {
        const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
        const was = D.getCtx(), E = named(0, null);
        D.setCtx(cv.getContext('2d'));
        for (const c of lists[n]) drawShape(c, E, ax, ay);
        D.setCtx(was);
        cache[n] = cv;
      }
      return cache[n];
    }
    // a foe that fires (format 1.2) gives its muzzle and its shot, which the foe player fires
    const fires = has(v, 'fires') ? { fires: freeze({ muzzle: [v.fires.muzzle[0], v.fires.muzzle[1]], shot: Object.assign({}, v.fires.shot) }) } : {};
    return Object.freeze(Object.assign({ pose, poses: Object.freeze(FOE_POSES.slice()), anchor: Object.freeze([ax, ay]), size: Object.freeze([w, h]), h: v.h, w: v.w, mid: v.mid,
      crown: freeze(v.crown.map(q => [q[0], q[1]])), exit: v.exit }, fires, { from: pack.id + '#' + (++compiles) }));
  }
  /* A patron compiles to { draw, mouth, drawn, from } with the interface of KW.props.PATRONS, which
     court.js gives: draw(x, by, look) draws its still parts with the seat at (x, by), mouth(x, by,
     open, look) its state open or shut, and drawn is its own hair and robe colours, from its own of
     the sets bound to the user's hair and tabard. Each shape is drawn moved to the anchor its at
     names, or its part's (a state's: the seat). look is { skin, hair, robe }, as the court has
     checked them from s.patron, each null for the patron's own. A look is compiled once, the first
     time it is drawn, and kept: each bound set takes the user's colours where the look gives the
     user's set, its own otherwise, and the patron's palettes resolve against them, a colour drawn
     and dressed to its dressed colour while the look gives the set it names and to its drawn one
     otherwise, a mix as toward() in court.js mixes, a contrast as browOn() chooses. */
  const LOOKS_MAX = 16;
  /* The user's colours a look gives a set of each kind, by entry, or null. */
  const USER_PICK = {
    skin: L => (L.skin ? { face: L.skin.face, cheek: L.skin.cheek } : null),
    hair: L => (L.hair ? { 0: L.hair.bands[0], 1: L.hair.bands[1], 2: L.hair.bands[2], brow: L.hair.brow } : null),
    tabard: L => (L.robe ? { 0: L.robe.bands[0], 1: L.robe.bands[1], 2: L.robe.bands[2], 3: L.robe.bands[3] } : null),
    plume: () => null
  };
  const hexOf = n => '#' + n.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
  const rgbOf = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
  const mixHex = (a, b, k) => { const to = rgbOf(b); return hexOf(rgbOf(a).map((v, i) => v + (to[i] - v) * k)); };
  /* The contrast of two colours, as WCAG reckons it, from 1 to 21, as court.js reckons it. */
  const lum = c => { const [r, g, b] = rgbOf(c).map(v => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }); return .2126 * r + .7152 * g + .0722 * b; };
  const wcag = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
  /* What colour() asks of a patron in the look L: the names of its bound sets and palettes, a
     reference to one of them, and a mix or a contrast. */
  function memberOf(v, L) {
    const sets = isObj(v.sets) ? v.sets : {}, pal = isObj(v.palettes) ? v.palettes : {}, vals = {}, chosen = {};
    for (const n of Object.keys(sets)) {
      const pick = has(USER_PICK, sets[n]) ? USER_PICK[sets[n]](L) : null, own = Object.assign({}, v.own[n]);
      chosen[n] = !!pick;
      if (pick) for (const e of Object.keys(pick)) if (pick[e] !== undefined) own[e] = pick[e];
      vals[n] = own;
    }
    const copy = x => (Array.isArray(x) ? x.map(b => [b[0], b[1]]) : x);
    function ref(set, entry, path) {
      if (has(vals, set)) {
        if (!has(vals[set], entry)) throw new Error(path + ': the bound set ' + quote(set) + ' gives no ' + quote(entry));
        return copy(vals[set][entry]);
      }
      if (!has(pal[set], entry)) throw new Error(path + ': the palette ' + quote(set) + ' gives no ' + quote(entry));
      const x = pal[set][entry];
      if (isObj(x) && has(x, 'drawn')) return chosen[x.set] ? one(x.dressed, at(path, 'dressed')) : one(x.drawn, at(path, 'drawn'));
      if (Array.isArray(x)) return x.map((b, i) => [b[0], one(b[1], idx(path, i))]);
      return one(x, path);
    }
    /* One colour: hex, a reference to @base or a bound set, a mix or a contrast. */
    function one(c, path) {
      if (typeof c === 'string') {
        if (c[0] === '#') return c;
        const m = REF.exec(c);
        if (m && m[1] === 'base' && has(KW.pack.BASE, m[2])) return KW.pack.BASE[m[2]];
        if (m && (has(vals, m[1]) || has(pal, m[1]))) return ref(m[1], m[2], path);
        throw notBuilt(path, 'the colour ' + quote(c));
      }
      if (isObj(c) && has(c, 'rgb')) return rgba(c);
      if (isObj(c) && has(c, 'mix')) return mixHex(one(c.mix[0], path), one(c.mix[1], path), c.k);
      if (isObj(c) && has(c, 'contrast')) {
        const a = one(c.contrast[0], path), b = one(c.contrast[1], path), o = one(c.on, path);
        const on = Array.isArray(o) ? o[Math.min(has(c, 'band') ? c.band : 0, o.length - 1)][1] : o;
        return wcag(a, on) > wcag(b, on) ? a : b;
      }
      throw notBuilt(path, 'the colour ' + JSON.stringify(c));
    }
    return { names: n => has(vals, n) || has(pal, n), ref, colour: one };
  }
  const lookKey = L => JSON.stringify([L.skin ? [L.skin.face, L.skin.cheek] : null, L.hair ? [L.hair.bands, L.hair.brow] : null, L.robe ? L.robe.bands : null]);
  function compilePatron(pack, id, v) {
    const path = 'cast.' + id, sets = isObj(v.sets) ? v.sets : {}, A = v.anchors;
    for (const n of Object.keys(sets)) if (!(isObj(v.own) && has(v.own, n))) throw notBuilt(at(at(path, 'own'), n), 'a bound set without colours of its own');
    const looks = new Map();
    function compiled(look) {
      const L = isObj(look) ? look : {}, k = lookKey(L);
      let c = looks.get(k);
      if (!c) {
        const env = Object.assign(placedEnv(pack, 'the cast'), { member: memberOf(v, L) });
        const list = (shapes, p, part) => freeze(shapes.map((s, i) => ({ c: shape(s, idx(p, i), env), at: A[has(s, 'at') ? s.at : part] })));
        c = { still: v.still.map((pt, i) => list(pt.shapes, at(idx(at(path, 'still'), i), 'shapes'), pt.at)),
          shut: list(v.states.shut, at(at(path, 'states'), 'shut'), 'seat'), open: list(v.states.open, at(at(path, 'states'), 'open'), 'seat') };
        if (looks.size >= LOOKS_MAX) looks.clear();
        looks.set(k, c);
      }
      return c;
    }
    // the patron's own look, compiled now, so that what this engine does not build is found at start
    compiled({ skin: null, hair: null, robe: null });
    const drawList = (list, x, by) => { const E = named(0, null); for (const r of list) drawShape(r.c, E, x + r.at[0], by + r.at[1]); };
    const ownOf = (kind, n) => { const s = Object.keys(sets).find(k => sets[k] === kind); return s ? Array.from({ length: n }, (_, i) => v.own[s][i]) : []; };
    return Object.freeze({
      draw(x, by, look) { for (const l of compiled(look).still) drawList(l, x, by); },
      mouth(x, by, open, look) { drawList(compiled(look)[open ? 'open' : 'shut'], x, by); },
      drawn: Object.freeze({ hair: Object.freeze(ownOf('hair', 3)), robe: Object.freeze(ownOf('tabard', 4)) }), from: pack.id + '#' + (++compiles)
    });
  }
  /* A pet compiles to { name, coats, poses, size, anchor, pose, spots, paw, take, land, lift, from }
     with the interface of KW.props.PETS (cat.js): coats is each coat's name by its id, in the pack's
     order; pose(coat, name) is a canvas of sprite.size with the pose painted once from its stamp,
     the feet at sprite.feet (anchor), the first time it is asked for, as cat.js paints the code's,
     one call per run of a colour in a row; a coat or a pose the pet lacks gives its first. The
     stamps are pix shapes at whole points inside the sprite (pack.js checks), worked out into cells
     here, at start, so that a colour this engine cannot draw is found then. spots and the measures
     are the pack's, which the engine's catch reads. */
  function compilePet(pack, id, v) {
    const path = 'cast.' + id, env = Object.assign(placedEnv(pack, 'the cast'), { stamp: true }), POSES = KW.pack.WORLD_LISTS.PET_POSES;
    const [w, h] = v.sprite.size, [ax, ay] = v.sprite.feet, coats = Object.keys(v.coats), cells = {}, cache = {};
    for (const c of coats) for (const n of POSES) {
      const st = v.coats[c].poses[n], out = new Array(w * h).fill(null);
      pack.data.stamps[st].forEach((t, i) => {
        const q = 'stamps.' + st + '[' + i + ']';
        if (t.k !== 'pix') throw notBuilt(at(q, 'k'), 'a pose drawn with a shape other than pix');
        const r = SHAPES.pix.compile(t, q, env), x0 = t.p[0] + ax, y0 = t.p[1] + ay;
        for (let j = 0; j < r.h; j++) for (let k = 0; k < r.w; k++) { const ch = r.rows[j][k]; if (ch !== '.') out[(y0 + j) * w + x0 + k] = r.key[ch]; }
      });
      cells[c + '|' + n] = out;
    }
    function pose(coat, name) {
      const c = has(v.coats, coat) ? coat : coats[0], n = POSES.includes(name) ? name : POSES[0], k = c + '|' + n;
      return cache[k] || (cache[k] = paintCells(cells[k], w, h));
    }
    const names = {};
    for (const c of coats) names[c] = v.coats[c].name;
    // the spots by the name the engine knows each scene by: kw.medieval's by their short names, and
    // another pack's by their long names, <pack>/<scene>, under which start() puts its scenes
    const spots = {}, pre = pack.id === MEDIEVAL ? '' : pack.id + '/';
    for (const n of Object.keys(v.spots)) spots[pre + n] = JSON.parse(JSON.stringify(v.spots[n]));
    return Object.freeze({ name: v.name, coats: freeze(names), poses: freeze(POSES.slice()), size: freeze([w, h]), anchor: freeze([ax, ay]), pose,
      spots: freeze(spots), paw: freeze([v.paw[0], v.paw[1]]), take: v.take, land: v.land, lift: v.lift, from: pack.id + '#' + (++compiles) });
  }
  /* A creature (format 1.9) compiles to { pose, poses, anchor, size, name, from }: pose(name) is a
     canvas of sprite.size with the pose painted once, its feet at sprite.feet (anchor), as a foe's
     is, the first time it is asked for. Its shapes are compiled then too, so a pose this engine
     cannot build takes off the stage that asks for it and leaves the scene as it is. The engine has
     no creature of its own: a scene's stages name theirs (stagesOf), and stages.js moves them. */
  function compileCreature(pack, id, v) {
    const path = 'cast.' + id, [w, h] = v.sprite.size, [ax, ay] = v.sprite.feet, cache = {};
    function pose(name) {
      if (!cache[name]) {
        if (!has(v.poses, name)) throw new Error(path + ': has no pose ' + quote(name));
        const env = placedEnv(pack, 'the cast'), pp = at(at(path, 'poses'), name), list = v.poses[name].map((s, i) => shape(s, idx(pp, i), env));
        const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
        const was = D.getCtx(), E = named(0, null);
        D.setCtx(cv.getContext('2d'));
        try { for (const c of list) drawShape(c, E, ax, ay); } finally { D.setCtx(was); }
        cache[name] = cv;
      }
      return cache[name];
    }
    return Object.freeze({ pose, poses: Object.freeze(Object.keys(v.poses)), anchor: Object.freeze([ax, ay]), size: Object.freeze([w, h]), name: v.name, from: pack.id + '#' + (++compiles) });
  }
  /* The stages of the scene id of the loaded pack, by condition, as stages.js plays them:
     { key, scene, cond, tv, players, pet }. tv is false where the scene's television is put away.
     A player is { who, min, when, front, behind, bob, glow, on, loop, off, creature }, min 1 and
     when '' where the pack gives none, with its creature compiled, each shared by the pack's
     stages. A key is { ms, x, y, pose, flip, alpha }: x a number, or [edge, c] from the screen's
     edge L or R, which moves with the screen, and pose [name] or [a, b, ms]. The pet's part is
     { on, loop, off } of keys [ms, pose]. A stage that threw while drawing in this version of the
     pack is left out. */
  const creatures = new WeakMap();
  function stagesOf(pack, id, stages) {
    if (!creatures.has(pack)) creatures.set(pack, {});
    const made = creatures.get(pack), out = {}, env = placedEnv(pack, 'the cast');
    const keyOf = k => { const o = k[4] || {}, x = k[1]; return { ms: k[0], x: isObj(x) ? [has(x, 'L') ? 'L' : 'R', x.c] : x, y: k[2], pose: Array.isArray(k[3]) ? k[3].slice() : [k[3]], flip: o.flip === true, alpha: has(o, 'alpha') ? o.alpha : 1 }; };
    for (const cond of Object.keys(stages)) {
      const g = stages[cond], path = at('scenes.' + id + '.stages', cond), key = threwKey(pack, 'stage:' + id + '/' + cond);
      if (threw.has(key)) continue;
      const players = g.players.map((p, i) => {
        if (!made[p.who]) made[p.who] = compileCreature(pack, p.who, pack.data.cast[p.who]);
        const q = { who: p.who, min: p.min || 1, when: p.when || '', front: p.front === true, behind: p.behind ? p.behind.map(b => b.slice()) : null, bob: p.bob ? p.bob.slice() : null,
          glow: p.glow ? { dx: p.glow[0], dy: p.glow[1], r: p.glow[2], c: colour(p.glow[3], at(idx(at(path, 'players'), i), 'glow'), env), a: p.glow[4] } : null,
          on: p.on.map(keyOf), loop: { period: p.loop.period, keys: p.loop.keys.map(keyOf) }, off: p.off.map(keyOf), creature: made[p.who] };
        return freeze(q);
      });
      const pet = g.pet ? { on: g.pet.on, loop: g.pet.loop, off: g.pet.off } : null;
      out[cond] = Object.freeze({ key, scene: pack.id === MEDIEVAL ? id : pack.id + '/' + id, cond, tv: g.tv !== false, players: Object.freeze(players), pet: pet && freeze(JSON.parse(JSON.stringify(pet))) });
    }
    return Object.freeze(out);
  }
  /* A stage threw while it was drawn (stages.js): it is not played from then on, in this version of
     the pack, and the scene goes on without it. The fault goes into the status with step 'stage', and
     a line to the console. */
  function stageFell(stage, e) {
    if (threw.has(stage.key)) return;
    const msg = cutTo(message(e), 120), what = 'the stage of ' + stage.cond + ' in the scene ' + stage.scene;
    threw.set(stage.key, msg);
    if (api.status) api.status.faults.push({ scene: stage.scene, stage: stage.cond, reason: what + ' threw while drawing: ' + msg, step: 'stage' });
    const ln = 'knightwatcher: ' + what + ' is not played: it threw while drawing: ' + msg;
    if (api.status) api.status.note = ln;
    say('warn', ln);
  }
  const CAST_COMPILERS = { critter: compileCritter, foe: compileFoe, patron: compilePatron, pet: compilePet, creature: compileCreature };
  /* The member id of the loaded pack's cast, compiled. Throws when it names something this engine
     does not build. */
  function compileMember(pack, id) {
    const sec = pack.data.cast, v = isObj(sec) && isObj(sec[id]) ? sec[id] : null, path = 'cast.' + id;
    if (!v) throw new Error(path + ': the pack has no such cast member');
    if (!has(CAST_COMPILERS, v.role)) throw notBuilt(at(path, 'role'), 'the role ' + quote(v.role));
    return CAST_COMPILERS[v.role](pack, id, v);
  }
  /* Where a member of the cast goes in KW.cast, [set, name], or null when the engine has no member
     there: the id's role and name. */
  function slotOf(id, v) {
    if (!isObj(v) || !has(ROLE_SETS, v.role) || !id.startsWith(v.role + '.')) return null;
    const set = ROLE_SETS[v.role], name = id.slice(v.role.length + 1);
    return has(cast[set], name) ? [set, name] : null;
  }
  /* KW.cast: the engine's supporting cast, by role, as the code gives it (the critters of
     KW.props.CRITTERS, the foes of KW.props.FOES, the patrons of KW.props.PATRONS, which court.js
     gives, and the pets of KW.props.PETS, which cat.js gives): the members the pack's cast gives
     once start() has compiled them, and the code's for the rest. */
  const cast = KW.cast = { critters: {}, foes: {}, patrons: {}, pets: {} };
  function restoreCast() {
    const P = KW.props || {};
    for (const [set, code] of [['critters', P.CRITTERS], ['foes', P.FOES], ['patrons', P.PATRONS], ['pets', P.PETS]]) {
      // the long names of other packs' members are not enumerable, and go too
      for (const k of Object.getOwnPropertyNames(cast[set])) delete cast[set][k];
      Object.assign(cast[set], code || {});
    }
  }
  restoreCast();

  /* ---- The words and the overlay -------------------------------------------------------------
     The word set words.medieval gives the templates the page builds the quiet line and the events'
     captions from, out of the parts the collector sends beside its own text; the overlay
     overlay.phosphor gives the colours of the words over the scene and their font, which main.js
     sets as CSS custom properties on the display (docs/worlds.md, Words and the overlay).
     Without them the page shows the collector's text as it comes, and display.css's own colours,
     which are the same as the overlay's. These two are the base world's, read by name; another
     pack's word set or overlay is put in use by useWords() and useOverlay() (Other worlds, below)
     when the settings choose it. */
  const WORDS = 'words.medieval', OVERLAY = 'overlay.phosphor';
  /* The collector's separator, its ellipsis, and the longest quiet line and caption it writes. */
  const SEP = ' · ', ELLIPSIS = '…', QUIET_MAX = 52, CAPTION_MAX = 44;
  const HOLE = /\{([a-z]{1,16})\}/g;
  /* The characters of a text, counted by code point, as the collector counts them. */
  const chars = s => Array.from(s);
  const single = s => s.trim().split(/\s+/).join(' ');
  /* The collector's text.clip(): the text with its runs of white space made single, cut to at most
     limit characters, and ending in an ellipsis when cut. */
  function clip(text, limit) {
    const t = single(String(text)), c = chars(t);
    return c.length <= limit ? t : c.slice(0, limit - 1).join('').trimEnd() + ELLIPSIS;
  }
  /* A template with its placeholders filled from a part's values, or null when it names a value
     the part lacks or gives empty. */
  function fillIn(t, part) {
    let lacks = false;
    const s = t.replace(HOLE, (m, k) => {
      const v = k !== 'k' && has(part, k) ? part[k] : null;
      if (typeof v !== 'string' || !v.trim()) { lacks = true; return ''; }
      return v;
    });
    return lacks ? null : single(s);
  }
  /* The line a list of parts makes, [{ k, ...values }], in the templates sets gives for each kind
     k, within limit characters; null when sets gives no templates for a kind sent, or no part can
     be written. Each part takes the first of its templates, the longest, whose values it has, and
     a part with none is passed over. The parts are joined with " · ", and while the line is too
     long the last part takes its next template, and with none left is dropped, then the part
     before it the same way: the rule of the collector's quiet_line() and text.join_fitting(). The
     first part is never dropped, and alone and too long it is cut with an ellipsis, as the
     collector cuts a caption. */
  function join(parts, sets, limit) {
    if (!Array.isArray(parts) || !parts.length || !isObj(sets)) return null;
    const forms = [];
    for (const p of parts) {
      if (!isObj(p) || typeof p.k !== 'string' || !has(sets, p.k) || !Array.isArray(sets[p.k])) return null;
      const f = sets[p.k].map(t => (typeof t === 'string' ? fillIn(t, p) : null)).filter(s => s);
      if (f.length) forms.push(f);
    }
    if (!forms.length) return null;
    const pick = forms.map(() => 0), line = () => forms.map((f, i) => f[pick[i]]).join(SEP);
    for (let n = forms.length - 1; chars(line()).length > limit;) {
      if (pick[n] < forms[n].length - 1) pick[n]++;
      else if (n > 0) { forms.pop(); pick.pop(); n--; }
      else break;
    }
    return clip(line(), limit);
  }
  const text = v => (typeof v === 'string' ? v : '');
  /* The parts of the quiet line no word set can word, since a pack's quiet templates are for the
     four kinds of QUIET_PARTS alone (KW.pack): rain on the way and the household's readings, in
     the collector's own words, and a source that has failed, which the page adds itself
     (KW.state.withFailed), the page's for every world. A word set's templates for a kind come
     first, should a later format allow them. */
  const PAGE_QUIET = { rain: ['RAIN {at}'], snow: ['SNOW {at}'], sleet: ['SLEET {at}'], reading: ['{text}'],
    failed: ['{text}'] };
  const RAIN_KINDS = ['rain', 'snow', 'sleet'];
  /* The calm screen's words, the page's own and the same in every world (docs/display.md): the
     parts KW.state.calmParts gives the weather line and the day line, and NOTHING IS WATCHED for
     the third line, and the readout's rain (rainWords). The weather now is named by its kind,
     now_<name>, with its end when it has one (LIGHT RAIN UNTIL 16:00); rain on the way later in the
     day is PAGE_QUIET's, RAIN 21:00. They go through join() with a word set's quiet templates
     first, so that a later format can word them in a world's terms with no change to the lines. */
  const NOW_WORDS = { sunny: 'SUNNY', clear: 'CLEAR', partly_cloudy: 'PARTLY CLOUDY', cloudy: 'CLOUDY', fog: 'FOG', freezing_fog: 'FREEZING FOG',
    drizzle: 'DRIZZLE', freezing_drizzle: 'FREEZING DRIZZLE', light_rain: 'LIGHT RAIN', rain: 'RAIN', heavy_rain: 'HEAVY RAIN', freezing_rain: 'FREEZING RAIN',
    light_snow: 'LIGHT SNOW', snow: 'SNOW', heavy_snow: 'HEAVY SNOW', snow_showers: 'SNOW SHOWERS', showers: 'SHOWERS', heavy_showers: 'HEAVY SHOWERS',
    thunderstorm: 'THUNDERSTORM', thunder_hail: 'THUNDER AND HAIL' };
  const PAGE_CALM = { rain_likely: ['RAIN LIKELY'], snow_likely: ['SNOW LIKELY'], sleet_likely: ['SLEET LIKELY'], windy: ['WINDY'], gale: ['GALE'],
    date: ['{day} {date} {month}'], sunrise: ['SUNRISE {at}'], sunset: ['SUNSET {at}'], nothing: ['NOTHING IS WATCHED'] };
  for (const k of Object.keys(NOW_WORDS)) PAGE_CALM['now_' + k] = [NOW_WORDS[k] + ' UNTIL {until}', NOW_WORDS[k]];
  /* The readout's word for a spell of sleet over now (KW.state.calmParts' rain, which names a
     spell by its kind: RAIN, SNOW or SLEET UNTIL 00:00). No code names the weather now sleet
     (NOW_OF), so the weather line never has it. */
  PAGE_CALM.now_sleet = ['SLEET UNTIL {until}', 'SLEET'];
  /* The templates of the page's own lines: its own words, under a word set's quiet templates. */
  const pageSets = () => Object.assign({}, PAGE_QUIET, PAGE_CALM, (api.words && api.words.quiet) || {});
  const limitOf = limit => (Number.isInteger(limit) && limit > 0 ? Math.min(limit, QUIET_MAX) : QUIET_MAX);
  /* The quiet line the page shows: built from the collector's quiet_parts in the words in use, or
     the collector's quiet_line as it is. limit is how many characters the line's box holds, at
     most QUIET_MAX, its length without one: join() drops whole parts from the end until the line
     fits, so the box never cuts a part. The collector's own line is not fitted. */
  function quietLine(parts, own, limit) {
    const n = limitOf(limit);
    const sets = api.words && api.words.quiet, s = sets ? filled(parts, pageSets(), n) : null;
    return s === null ? text(own) : s;
  }
  /* The calm screen's weather line from its parts (KW.state.calmParts), within limit characters
     as quietLine's: the wind goes first, then the next rain, then the end of the weather now,
     whose name always stays. '' with no parts. */
  function weatherLine(parts, limit) {
    return (Array.isArray(parts) && parts.length && filled(parts, pageSets(), limitOf(limit))) || '';
  }
  /* The calm screen's day line from its parts: the date, the sun and up to two readings, shown in
     that order and given up in another, the second reading first, then the sun, then the first
     reading, so that the sun goes before the one figure nothing else on the wall gives. The date
     always stays. */
  function dayLine(parts, limit) {
    if (!Array.isArray(parts) || !parts.length) return '';
    const n = limitOf(limit), [date, ...rest] = parts, sun = rest.find(p => isObj(p) && p.k !== 'reading'), reads = rest.filter(p => isObj(p) && p.k === 'reading');
    for (const tried of [[date, sun, ...reads], [date, sun, reads[0]], [date, reads[0]]]) {
      const line = filled(tried.filter(Boolean), pageSets(), Infinity);
      if (line !== null && chars(line).length <= n) return line;
    }
    return filled([date], pageSets(), n) || '';
  }
  /* The calm screen's third line: o is { parts, own, failed, nothing }, the collector's quiet_parts
     and quiet_line, the failed source whose turn it is in the wall's words or '', and whether the
     wall watches nothing. Its first part is the failed source, or with none NOTHING IS WATCHED
     where nothing is watched; off (on false) the line is that part alone, or '' with neither. On,
     the server's parts follow it, the backup, the containers and the adverts, in the words in use,
     after ALL QUIET where there is no first part: rain on the way and the readings are the other
     lines'. Without words for them, it is the collector's own line, the first part in place of its
     ALL QUIET. The first part is never dropped, and alone and too long it is cut with an ellipsis. */
  function serverLine(o, on, limit) {
    const n = limitOf(limit), q = isObj(o) ? o : {}, first = q.failed ? { k: 'failed', text: q.failed } : q.nothing ? { k: 'nothing' } : null;
    if (!on) return first ? filled([first], pageSets(), n) || '' : '';
    const kept = Array.isArray(q.parts) ? q.parts.filter(p => isObj(p) && !RAIN_KINDS.includes(p.k) && p.k !== 'reading') : null;
    const parts = kept && first ? [first].concat(kept.filter(p => p.k !== 'quiet')) : kept;
    const own = text(q.own).split(SEP).filter(Boolean);
    if (first) own.splice(0, 1, first.text || PAGE_CALM.nothing[0]);
    return quietLine(parts, own.join(SEP), n);
  }
  /* The readout's rain, snow or sleet under a headline, in the page's words: part is the rain
     KW.state.calmParts gives (a spell over now by its kind with its end, rain likely, or the next
     spell), worded through join() with the weather line's templates, RAIN UNTIL 00:00,
     RAIN LIKELY or RAIN 21:00, or '' for none. */
  function rainWords(part) {
    return (isObj(part) && typeof part.k === 'string' && filled([part], pageSets(), QUIET_MAX)) || '';
  }
  /* An event's caption: built from its parts in the words in use for its type, or its text as it
     is. */
  function caption(type, parts, own) {
    const sets = api.words && api.words.captions;
    const s = sets && typeof type === 'string' && isObj(parts) ? filled([Object.assign({}, parts, { k: type })], sets, CAPTION_MAX) : null;
    return s === null ? text(own) : s;
  }
  /* join() for the words in use, which should never throw: one that does is put down to the word
     set, which gives way to the collector's own words from then on (wordsFell, below), and this
     line is the collector's too. */
  function filled(parts, sets, limit) {
    try { return join(parts, sets, limit); } catch (e) { wordsFell(e); return null; }
  }
  /* The word set id of the loaded pack, compiled: its name, watcher and labels as written, its
     templates for the quiet line's parts and for the captions, each null when the set gives none,
     and its currency, { one, many }, or null. */
  function compileWords(pack, id) {
    const sec = pack.data.words, v = isObj(sec) && isObj(sec[id]) ? sec[id] : null, path = 'words.' + id;
    if (!v) throw new Error(path + ': the pack has no such word set');
    const sets = k => {
      if (!has(v, k)) return null;
      const o = {};
      for (const p of Object.keys(v[k])) {
        if (!Array.isArray(v[k][p]) || !v[k][p].every(t => typeof t === 'string')) throw new Error(at(at(path, k), p) + ': is not a list of templates');
        o[p] = v[k][p].slice();
      }
      return o;
    };
    // the money's name (format 1.7), one of it and more than one, or null for the page's "gold"
    const currency = isObj(v.currency) && typeof v.currency.one === 'string' && typeof v.currency.many === 'string' ? freeze({ one: v.currency.one, many: v.currency.many }) : null;
    return freeze({ name: v.name, watcher: v.watcher, labels: isObj(v.labels) ? Object.assign({}, v.labels) : {}, quiet: sets('quiet'), captions: sets('captions'), currency });
  }
  /* The fonts the engine ships, by the id an overlay names, as the display's font-family. */
  const FONTS = { vt323: '"VT323", "DejaVu Sans Mono", monospace' };
  const LEVEL_IDS = ['ok', 'warn', 'crit', 'info', 'sleep'];
  const HEX = /^#[0-9a-f]{6}$/i;
  /* The overlay id of the loaded pack, compiled to the CSS custom properties main.js sets on the
     display: --kw-<level> and --kw-<level>2, the colours of the words and of the smaller line at
     each level; --kw-outline, the outline of the words; --kw-scrim, the scrim's colour as "r,g,b",
     since its alphas stay in display.css; --kw-caption, the caption's background; and --kw-font. The
     library has checked the values and their bands; they are checked again for their form, so that
     nothing but a colour or a font of FONTS reaches the style. */
  function compileOverlay(pack, id) {
    const sec = pack.data.overlays, v = isObj(sec) && isObj(sec[id]) ? sec[id] : null, path = 'overlays.' + id;
    if (!v) throw new Error(path + ': the pack has no such overlay');
    const hex = (c, p) => { if (typeof c !== 'string' || !HEX.test(c)) throw new Error(p + ': is not a hex colour'); return c; };
    if (!has(FONTS, v.font)) throw notBuilt(at(path, 'font'), 'the font ' + quote(v.font));
    const props = {};
    for (const l of LEVEL_IDS) {
      const c = isObj(v.levels) ? v.levels[l] : null, p = at(at(path, 'levels'), l);
      if (!Array.isArray(c) || c.length !== 2) throw new Error(p + ': is not two colours');
      props['--kw-' + l] = hex(c[0], idx(p, 0)); props['--kw-' + l + '2'] = hex(c[1], idx(p, 1));
    }
    props['--kw-outline'] = hex(v.outline, at(path, 'outline'));
    props['--kw-scrim'] = rgbOf(hex(v.scrim, at(path, 'scrim'))).join(',');
    const cap = v.caption, cp = at(path, 'caption');
    if (typeof cap === 'string') props['--kw-caption'] = hex(cap, cp);
    else if (isObj(cap) && typeof cap.a === 'number' && cap.a > 0 && cap.a <= 1) props['--kw-caption'] = rgba({ rgb: hex(cap.rgb, at(cp, 'rgb')), a: cap.a });
    else throw new Error(cp + ': is not a colour');
    props['--kw-font'] = FONTS[v.font];
    return freeze({ name: v.name, font: v.font, props });
  }

  /* ---- Worlds as presets, and the devices by kind ----------------------------------------------
     A world pack's worlds section holds presets: a world's every part at once (docs/worlds.md,
     Worlds as presets). kw.medieval's world.medieval is the base world, which the settings call 'medieval';
     the preset of another pack is called by its long name, <pack>/<id>. catalogue() lists for the
     settings what the page has loaded: the presets, the prop sets, the scenes under their long
     names, and each long name of kw.medieval with the short name it stands for, and each part of
     another pack by its long name (Other worlds, below). The settings resolve which world and
     which parts are in use (KW.settings), and a part they name that the page has not loaded gives
     way to the base world's.

     The devices mix per kind: the settings choose a prop set for each kind, and useKinds() puts
     that set's drawing of the kind in KW.kinds, compiled the first time it is asked for. A kind
     whose set is not loaded, does not draw it or fails to compile takes the base world's drawing,
     and KW.world.devices lists it with the reason. A kind no set draws at all is drawn as box by
     the engine. */
  const BASE_PACK = 'kw.base', BASE = 'medieval', BASE_WORLD = 'world.medieval';
  const KIND_NAMES = ['pi', 'camera', 'machine', 'vm', 'box'];
  let medieval = null;
  const others = new Map(), built = new Map();
  /* The prop set a name chooses: { pack, set }, or null when no pack read gives it. */
  function setOf(name) {
    if (name === BASE) return medieval && isObj(medieval.data.props) && has(medieval.data.props, PROPS) ? { pack: medieval, set: PROPS } : null;
    const i = typeof name === 'string' ? name.indexOf('/') : -1, id = i > 0 ? name.slice(0, i) : '', local = i > 0 ? name.slice(i + 1) : '';
    const p = id === MEDIEVAL ? medieval : others.get(id);
    return p && isObj(p.data.props) && has(p.data.props, local) && isObj(p.data.props[local].kinds) ? { pack: p, set: local } : null;
  }
  /* Puts in KW.kinds the drawing of each kind from the prop set choice names for it ({ pi: name,
     ... }, a kind left out taking the base world's), and keeps what it did in KW.world.devices:
     { choice, kinds, faults }, kinds naming the set each kind is drawn from and faults listing
     { kind, set, reason } for each kind that took the base world's instead. */
  function useKinds(choice) {
    const st = api.devices = { choice: {}, kinds: {}, faults: [] }, count = new Map();
    for (const k of Object.keys(baseKinds)) {
      const want = isObj(choice) && typeof choice[k] === 'string' ? choice[k] : BASE, d = drawingOf(want, k);
      st.choice[k] = want;
      kinds[k] = d.kind || baseKinds[k];
      st.kinds[k] = d.kind ? want : BASE;
      if (d.why) st.faults.push(d.draw ? { kind: k, set: want, reason: d.why, step: 'draw' } : { kind: k, set: want, reason: d.why });
      count.set(want, (count.get(want) || 0) + 1);
    }
    // the television: from the set most kinds are chosen from, the first of them on a tie
    let most = BASE, n = 0;
    for (const [name, c] of count) if (c > n) { most = name; n = c; }
    const tv = tvOf(most);
    // a set that gives none, or cannot, leaves the base world's in place: a television is optional
    KW.tv = tv.tv || baseTv;
    if (api.tv) api.tv.set = tv.tv ? most : BASE;
    // the tally's drawing, from the same set, or the base world's where it gives none
    const board = tallyOf(most);
    tallyArt = board.art || tallyOf(BASE).art;
    const desk = lecternOf(most);
    lecternArt = desk.art || lecternOf(BASE).art;
    publish();
    return st;
  }
  /* The television of the prop set name, as useKinds would put it in KW.tv: { tv, why }, tv null
     with why saying why the set cannot give one. */
  function tvOf(name) {
    if (name === BASE) return { tv: baseTv, why: '' };
    const s = setOf(name);
    if (!s) return { tv: null, why: 'the prop set ' + name + ' is not loaded' };
    if (!has(s.pack.data.props[s.set], 'tv')) return { tv: null, why: 'the prop set ' + name + ' gives no television' };
    const key = s.pack.id + '/' + s.set + '|tv', tk = threwKey(s.pack, 'tv:' + s.set);
    if (!built.has(key)) {
      if (threw.has(tk)) built.set(key, { threw: threw.get(tk) });
      else {
        try {
          const part = { key: tk, gen, bad: false, code: () => baseTv,
            fall: msg => { built.set(key, { threw: msg }); useKinds(api.devices ? api.devices.choice : null); return 'knightwatcher: the television of the prop set ' + name + ' is drawn from the base world\'s: it threw while drawing: ' + msg; } };
          built.set(key, guard(compileTv(s.pack, s.set), part, ['draw'], []));
        } catch (e) { built.set(key, new Error(message(e))); }
      }
    }
    const b = built.get(key);
    if (b instanceof Error) return { tv: null, why: b.message };
    if (b && b.threw) return { tv: null, why: 'it threw while drawing: ' + b.threw };
    return { tv: b, why: '' };
  }
  /* The drawing of one kind from the prop set name chooses, as useKinds would put it in KW.kinds:
     { kind, why }, kind the drawing (the base world's for 'medieval'), or null with why saying why
     the set cannot give it. The settings screen draws the devices' rows from it. */
  function drawingOf(name, k) {
    if (name === BASE) return { kind: baseKinds[k] || null, why: baseKinds[k] ? '' : 'the base world does not draw it' };
    const s = setOf(name);
    if (!s) return { kind: null, why: 'the prop set ' + name + ' is not loaded' };
    if (!has(s.pack.data.props[s.set].kinds, k)) return { kind: null, why: 'the prop set ' + name + ' does not draw it' };
    const key = s.pack.id + '/' + s.set + '|' + k, tk = threwKey(s.pack, 'kind:' + s.set + '/' + k);
    if (!built.has(key)) {
      if (threw.has(tk)) built.set(key, { threw: threw.get(tk) });
      else {
        try {
          // guarded: a throw while drawing gives the kind the base world's drawing from then on
          const part = { key: tk, gen, bad: false, code: () => baseKinds[k],
            fall: msg => { built.set(key, { threw: msg }); useKinds(api.devices ? api.devices.choice : null); return 'knightwatcher: the device kind ' + k + ' of the prop set ' + name + ' is drawn from the base world\'s: it threw while drawing: ' + msg; } };
          built.set(key, guard(compileKind(s.pack, s.set, k), part, ['draw'], []));
        } catch (e) { built.set(key, new Error(message(e))); }
      }
    }
    const got = built.get(key);
    if (got instanceof Error) return { kind: null, why: 'it could not be compiled: ' + cutTo(got.message, 120) };
    if (has(got, 'threw')) return { kind: null, why: 'it threw while drawing: ' + got.threw, draw: true };
    return { kind: got, why: '' };
  }
  /* The entries of a swatch of another pack by its long name, "<pack>/<swatch>", in the user's set
     set (skin, hair, tabard or plume), or null when no pack the world has read gives it. The
     settings take the patron's skin, hair and robe from it (KW.settings.engineInput). */
  function swatchOf(set, long) {
    const i = typeof long === 'string' ? long.indexOf('/') : -1;
    if (i < 0) return null;
    const p = others.get(long.slice(0, i)), sw = p && isObj(p.data.swatches) && isObj(p.data.swatches[set]) ? p.data.swatches[set][long.slice(i + 1)] : null;
    return isObj(sw) && isObj(sw.entries) ? sw.entries : null;
  }
  /* What the page has loaded, for the settings (KW.settings.pageWorld, which worldOf there
     describes): { names, worlds, sets, scenes }, and with kw.medieval's preset the base world's
     homes and quiet scenes. For the settings screen's rows it also gives, of the other packs: each
     pet's coats, by the pet's long name, each coat named "<pack>/<coat>"; each patron's bound sets
     (binds), the keys of its sets, skin, hair and robe; and each item's grip ('one', 'two', or null
     for an item that is not a weapon), whether it has a plume mount and whether it has a rest view
     (gear). Each scene says which events it hosts. */
  function catalogue() {
    const names = { world: {}, monarch: {}, foe: {}, critter: {}, pet: {}, props: {}, overlay: {}, words: {}, scene: {} };
    const out = { names, worlds: {}, sets: {}, scenes: {}, titles: {}, builds: {}, swatches: {}, items: {}, coats: {}, binds: {}, gear: {} };
    const ROLE_KINDS = { patron: 'monarch', foe: 'foe', critter: 'critter', pet: 'pet' };
    const labelsOf = (p, n) => (isObj(p.data.words) && isObj(p.data.words[n]) && isObj(p.data.words[n].labels) ? Object.assign({}, p.data.words[n].labels) : null);
    const local = (p, n) => (typeof n === 'string' && n.startsWith(p.id + '/') ? n.slice(p.id.length + 1) : n);
    for (const p of [medieval].concat(Array.from(others.values()))) {
      if (!p) continue;
      const base = p === medieval, d = p.data;
      for (const n of Object.keys(isObj(d.worlds) ? d.worlds : {})) {
        const v = d.worlds[n], name = base && n === BASE_WORLD ? BASE : p.id + '/' + n;
        if (base && n === BASE_WORLD) names.world[p.id + '/' + n] = BASE;
        const words = typeof v.words === 'string' ? labelsOf(p, local(p, v.words)) : null;
        out.worlds[name] = { name: v.name, pack: p.id, version: p.version, signed: p.signed === true, picture: base ? local(p, v.picture) : (v.picture.indexOf('/') < 0 ? p.id + '/' + v.picture : v.picture), preset: v, words };
      }
      for (const n of Object.keys(isObj(d.props) ? d.props : {})) {
        const v = d.props[n], name = base && n === PROPS ? BASE : p.id + '/' + n;
        if (base && n === PROPS) names.props[p.id + '/' + n] = BASE;
        out.sets[name] = { name: v.name, kinds: Object.keys(isObj(v.kinds) ? v.kinds : {}).filter(k => KIND_NAMES.includes(k)) };
      }
    }
    // other packs' parts in use under their long names, each standing for itself, with its name;
    // and their builds, swatches and items, which the knight may wear
    const st = api.others || { parts: {} }, inUse = n => st.parts[n] === 'pack';
    for (const p of others.values()) {
      const d = p.data, long = n => p.id + '/' + n;
      for (const n of Object.keys(isObj(d.scenes) ? d.scenes : {})) {
        const l = long(n); out.titles[l] = d.scenes[n].name;
        if (inUse(l) && KW.scenes[l]) { names.scene[l] = l; out.scenes[l] = { can: KW.scenes[l].can.slice(), quiet: d.scenes[n].quiet === true, hosts: (KW.scenes[l].hosts || []).slice() }; }
      }
      for (const n of Object.keys(isObj(d.cast) ? d.cast : {})) {
        const l = long(n), v = d.cast[n]; out.titles[l] = v.name;
        if (inUse(l) && has(ROLE_KINDS, v.role)) names[ROLE_KINDS[v.role]][l] = l;
        if (inUse(l) && v.role === 'pet' && isObj(v.coats)) { out.coats[l] = {}; for (const c of Object.keys(v.coats)) out.coats[l][long(c)] = v.coats[c].name; }
        if (inUse(l) && v.role === 'patron') out.binds[l] = Object.keys(isObj(v.sets) ? v.sets : {});
      }
      for (const [sec, kind] of [['words', 'words'], ['overlays', 'overlay']]) for (const n of Object.keys(isObj(d[sec]) ? d[sec] : {})) {
        const l = long(n); out.titles[l] = d[sec][n].name;
        if (inUse(l)) names[kind][l] = l;
      }
      for (const n of Object.keys(isObj(d.props) ? d.props : {})) out.titles[long(n)] = d.props[n].name;
      for (const n of Object.keys(isObj(d.builds) ? d.builds : {})) { out.builds[long(n)] = d.builds[n].name; out.titles[long(n)] = d.builds[n].name; }
      for (const set of Object.keys(isObj(d.swatches) ? d.swatches : {})) for (const n of Object.keys(d.swatches[set])) {
        (out.swatches[set] = out.swatches[set] || {})[long(n)] = d.swatches[set][n].name; out.titles[long(n)] = d.swatches[set][n].name;
      }
      for (const n of Object.keys(isObj(d.items) ? d.items : {})) {
        const it = d.items[n];
        if (!(isObj(it) && typeof it.slot === 'string')) continue;
        out.items[long(n)] = it.slot; out.titles[long(n)] = it.name;
        out.gear[long(n)] = { grip: isObj(it.grip) && (it.grip.kind === 'one' || it.grip.kind === 'two') ? it.grip.kind : null, plume: isObj(it.mounts) && has(it.mounts, 'plume'), rest: isObj(it.rest) };
      }
    }
    if (medieval) {
      const d = medieval.data, id = medieval.id;
      // the long names of kw.medieval's parts, each standing for the short name the page draws it by
      for (const n of Object.keys(isObj(d.cast) ? d.cast : {})) { const s = slotOf(n, d.cast[n]); if (s) names[ROLE_KINDS[d.cast[n].role]][id + '/' + n] = s[1]; }
      if (isObj(d.words) && has(d.words, WORDS)) names.words[id + '/' + WORDS] = BASE;
      if (isObj(d.overlays) && has(d.overlays, OVERLAY)) names.overlay[id + '/' + OVERLAY] = BASE;
      for (const n of LONG) { const short = n.slice(id.length + 1); names.scene[n] = short; out.scenes[n] = { can: KW.scenes[n].can.slice(), quiet: d.scenes[short].quiet === true, hosts: (KW.scenes[n].hosts || []).slice() }; }
      // the base world's own scenes, from its preset
      const pre = isObj(d.worlds) ? d.worlds[BASE_WORLD] : null;
      if (isObj(pre) && isObj(pre.scenes)) {
        const cond = KW.state && isObj(KW.state.CONDITIONS) ? KW.state.CONDITIONS : {}, f = isObj(pre.scenes.for) ? pre.scenes.for : {};
        out.homes = {};
        for (const c of Object.keys(cond)) out.homes[c] = typeof f[c] === 'string' ? local(medieval, f[c]) : null;
        if (Array.isArray(pre.scenes.quiet)) out.quiet = pre.scenes.quiet.map(n => local(medieval, n));
      }
    }
    return out;
  }
  /* ---- Loading ---------------------------------------------------------------------------------
     start() reads kw.medieval, and every other pack but the base pack, from the texts of the packs
     that ship with the page (the page passes KW.packText, as it does to the knight), and again
     with the downloaded packs from data/packs/ once they have come, with the knight's rule: a 'dev'
     page accepts a pack unsigned, a deployed page only signed. Of two copies of one pack the
     higher version is used, as gather() chooses. Another pack
     read cleanly is kept for its presets and prop sets (see catalogue and useKinds). Each of its scenes is
     compiled; one whose id names a code scene takes that scene's place in KW.scenes, and is also put under its long name,
     kw.medieval/<id>, which is not enumerable, so that the engine and the settings, which list the
     scenes by their short names, see no more of them than before. A scene that fails to compile,
     and every scene when the pack is refused, missing or the library is not loaded, stays the code
     scene. A scene with no code copy is put under its id as well, not enumerable, so that it is in
     no list of the base world's scenes (a scene that is bought among them, Upgrades, below), and is
     left out where another would fall back. The refusal itself is the knight's to report, since the knight reads the same texts;
     start() writes one line about where the scenes are drawn from, and one for each scene, kind of
     device, member of the cast, word set or overlay that failed to compile or, in this version of
     the pack, threw while drawing (Drawing faults, above). */
  const CODE = {}, LONG = [], OTHER = [], OWN = [];
  const cutTo = (s, n) => (s.length > n ? s.slice(0, n - 3) + '...' : s);
  const say = (level, line) => { const c = typeof console !== 'undefined' ? console : null; if (c && typeof c[level] === 'function') c[level](line); };
  const message = e => { try { return String(e && e.message !== undefined ? e.message : e); } catch (e2) { return 'something that cannot be named'; } };
  /* The id a pack's text gives, or null. */
  function idOf(text) {
    try { const env = JSON.parse(text); return isObj(env) && isObj(env.pack) && typeof env.pack.id === 'string' ? env.pack.id : null; } catch (e) { return null; }
  }
  /* Puts the code scenes back, and takes the long names away, and the scenes of kw.medieval that
     have no code copy (OWN). */
  function restore() {
    for (const n of Object.keys(CODE)) KW.scenes[n] = CODE[n];
    for (const n of LONG.splice(0).concat(OTHER.splice(0), OWN.splice(0))) delete KW.scenes[n];
  }
  const listed = ids => (ids.length === 1 ? 'the scene ' + ids[0] + ' is' : 'the scenes ' + ids.slice(0, -1).join(', ') + ' and ' + ids[ids.length - 1] + ' are');

  /* ---- Drawing faults ------------------------------------------------------------------------
     A compiled part should never throw while it is drawn: the checks and the compiler see to that.
     One that does anyway (a scene, a kind of device or a member of the cast) is caught for that
     frame, and from then on that part alone is drawn from its code copy, the rest of the pack
     staying in use, as a part that fails to compile is (docs/world-loading.md, When a part throws). Its
     fault goes into the status with step 'draw' and to the console once. A word set whose
     templates throw while filling gives way to the collector's own words the same way (filled,
     above).

     start() puts each part in place behind guard(): a copy of it whose functions note the part
     being drawn in cur while they run. A throw is the part's only when cur still names it: what a
     part asks of the engine (the devices, the gear at rest, the sleeper, the patron, the lamps)
     runs outside(), with cur null, so that a throw there is not put down to the pack, and goes on
     as it always has. A part already on code is not guarded, and throws as it always has.

     A part that threw is remembered by its pack's id and version (threw): start() again with the
     same version keeps it on code, and a different version of the pack is tried afresh.
     api.changes goes up at each start() and each part that gives way, which tells the engine and
     the settings screen to paint again the backdrops and pictures they keep. */
  let cur = null, gen = 0;
  const threw = new Map();
  /* fn(), with no part noted as being drawn: the engine's own drawing, inside a part's. */
  function outside(fn) { const was = cur; cur = null; const r = fn(); cur = was; return r; }
  /* A copy of the compiled part obj whose functions named in draws (drawing, which give nothing
     back) and values (whose result the engine uses) are guarded. part is { key, gen, code, fall,
     bad }: key the name it is remembered by in threw, code() its code copy, which the copy's
     functions call once it has given way, and fall(message) what giving way changes. On the call
     that throws, a drawing function draws no more and a value is the code copy's. */
  function guard(obj, part, draws, values) {
    const out = {};
    // a value read through a getter stays one: a scene's cost follows what is placed in it
    for (const k of Object.keys(obj)) {
      const d = Object.getOwnPropertyDescriptor(obj, k);
      if (d.get) Object.defineProperty(out, k, { get: d.get, enumerable: true, configurable: true }); else out[k] = obj[k];
    }
    const viaCode = (k, args) => { const c = part.code(); return c && typeof c[k] === 'function' ? c[k].apply(c, args) : undefined; };
    const wrap = (k, value) => {
      const fn = obj[k];
      if (typeof fn !== 'function') return;
      out[k] = function () {
        if (part.bad) return viaCode(k, arguments);
        const was = cur, ctx = D.getCtx();
        cur = part;
        try { const r = fn.apply(obj, arguments); cur = was; return r; } catch (e) {
          // a throw in the engine's own drawing, or in a part inside this one, goes on
          if (cur !== part) throw e;
          cur = was;
          // put back the context a sprite's painting may have left set, at full strength
          if (ctx) { D.setCtx(ctx); try { D.alpha(1); } catch (e2) { /* a context that refuses it keeps its own */ } }
          fell(part, e);
          return value ? viaCode(k, arguments) : undefined;
        }
      };
    };
    for (const k of draws) wrap(k, false);
    for (const k of values) wrap(k, true);
    return Object.isFrozen(obj) ? Object.freeze(out) : out;
  }
  const throwLine = (what, msg) => 'knightwatcher: ' + what + ' is drawn from code: it threw while drawing: ' + msg;
  /* The same for a scene that has no code copy, which is left out. */
  const leftLine = (what, msg) => 'knightwatcher: ' + what + ' is left out: it threw while drawing: ' + msg;
  /* A guarded part threw: it gives way from now on, is remembered, and, while it is still one the
     last start() put in place, says so. */
  function fell(part, e) {
    const msg = cutTo(message(e), 120);
    part.bad = true; api.changes++;
    if (part.key) threw.set(part.key, msg);
    if (part.gen !== gen) return;
    const ln = part.fall(msg);
    if (api.status) api.status.note = ln;
    say('warn', ln);
  }
  /* The sky of the scene name threw while drawing (sky.js): the sky, the weather and the shadows of
     that scene are not drawn from then on, until the world starts again, and the scene is drawn as
     a scene without them; the fault goes into the status with step 'sky' and to the console once,
     as a part's that threw. */
  function skyFell(name, e) {
    const msg = cutTo(message(e), 120), reason = 'the sky of the scene ' + name + ' threw while drawing: ' + msg;
    api.changes++;
    if (api.status) {
      if (api.status.faults.some(f => f.step === 'sky' && f.scene === name)) return;
      api.status.faults.push({ scene: name, reason, step: 'sky' });
    }
    const ln = 'knightwatcher: the sky of the scene ' + name + ' is not drawn: it threw while drawing: ' + msg;
    if (api.status) api.status.note = ln;
    say('warn', ln);
  }
  /* The name a part of the pack p is remembered by in threw. */
  const threwKey = (p, what) => p.id + '@' + p.version + '|' + what;
  const anyPack = o => (Object.keys(o).some(k => o[k] === 'pack') ? 'pack' : 'code');
  /* The word set in use threw while filling: the collector's own words from now on. */
  let wordsKey = null;
  function wordsFell(e) {
    const w = api.words;
    if (!w || w.source !== 'pack') return;
    const msg = cutTo(message(e), 120), set = w.set, k = w === baseWords ? wordsKey : wordKeys.get(w);
    if (k) threw.set(k, msg);
    Object.assign(w, { source: 'code', set: null, name: null, watcher: null, labels: null, quiet: null, captions: null });
    w.faults.push({ set, reason: 'the word set ' + set + ' threw while filling: ' + msg, step: 'draw' });
    api.changes++;
    const ln = 'knightwatcher: the words are the collector\'s: the word set ' + set + ' threw while filling: ' + msg;
    if (api.status) api.status.note = ln;
    say('warn', ln);
  }

  /* Starts the scenes from the texts of the packs that ship with the page, at start-up, as
     KW.knight.start does the knight, and again with the downloaded packs added. opts may hold keys, which replaces KEYS in read() and is for
     the tests only. Returns, and keeps in KW.world.status, { source, pack, refused, scenes, faults,
     note }: source is 'pack' when any scene is drawn from kw.medieval and 'code' otherwise, pack is
     { id, version, signed } of the pack in use or null, refused { id, step, reason } when it was
     turned away, scenes says for each scene the pack gives whether it is drawn from the 'pack' or
     from 'code', faults lists { scene, reason } for each scene that failed to compile, and note is
     the last line written to the console. What it found for the devices, the cast, the words and
     the overlay it keeps in KW.world.props, KW.world.cast, KW.world.words and KW.world.overlay.
     Each part it puts in place is guarded (guard, above), and a fault while drawing is added to
     these, with step 'draw'. Nothing is placed in the decor places until useKeep() is called. */
  function start(texts, allowUnsigned, opts) {
    const o = isObj(opts) ? opts : {}, lib = KW.pack && typeof KW.pack.read === 'function' ? KW.pack : null;
    restore(); restoreKinds(); restoreCast(); medieval = null; others.clear(); built.clear(); otherWords.clear(); otherOverlays.clear(); wordKeys.clear();
    gen++; api.changes++; wordsKey = null;
    // nothing placed until useKeep() says what is, and every decoration drawn again
    placedIn.clear(); shownIn.clear(); fallen.clear(); hang.list = []; layoutKey = ''; api.keep = null; tallyArt = null; tallyFallen = ''; lecternArt = null; lecternFallen = '';
    const status = api.status = { source: 'code', pack: null, refused: null, scenes: {}, faults: [], note: '' };
    const props = api.props = { source: 'code', set: null, kinds: {}, faults: [] };
    // the television: whether the base world's is the medieval prop set's or the code's, and why
    const tvs = api.tv = { source: 'code', set: BASE, fault: null };
    const castStatus = api.cast = { source: 'code', members: {}, faults: [] };
    const words = api.words = { source: 'code', set: null, name: null, watcher: null, labels: null, quiet: null, captions: null, faults: [] };
    const over = api.overlay = { source: 'code', id: null, name: null, font: null, props: {}, faults: [] };
    const lines = [];
    const line = (level, text) => { lines.push([level, text]); status.note = text; };
    let pack = null;
    if (!lib) line('warn', 'knightwatcher: the scenes of ' + MEDIEVAL + ' are drawn from code: the pack library is not loaded');
    else {
      const readOpts = { allowUnsigned: allowUnsigned === true };
      if (isObj(o.keys)) readOpts.keys = o.keys;
      const results = [];
      // every pack but the base pack, which the knight reads: kw.medieval, and any other pack
      // whose presets and prop sets may be chosen
      for (const t of Array.isArray(texts) ? texts : []) {
        const id = idOf(t);
        if (id === null || id === BASE_PACK) continue;
        let r;
        try { r = lib.readOnce(t, readOpts); } catch (e) { r = { ok: false, id, step: 'size', reason: 'the pack could not be read: ' + message(e) }; }
        results.push(r);
      }
      const g = lib.gather(results);
      pack = g.packs.get(MEDIEVAL) || null;
      // every other pack read cleanly: its world's parts, its builds, swatches and items
      for (const [id, p] of g.packs) if (id !== MEDIEVAL && isObj(p.data)) others.set(id, p);
      if (!pack) {
        const no = results.filter(r => !(r && r.ok === true) && (!r || r.id === MEDIEVAL)).pop();
        if (no) status.refused = { id: MEDIEVAL, step: String(no.step || 'size'), reason: String(no.reason || '') };
        line('warn', 'knightwatcher: the scenes of ' + MEDIEVAL + ' are drawn from code: ' + (no ? 'the pack ' + MEDIEVAL + ' was refused at the ' + status.refused.step + ' step' : 'no pack ' + MEDIEVAL + ' is loaded'));
      }
    }
    if (pack) {
      status.pack = { id: pack.id, version: pack.version, signed: pack.signed };
      // the devices, from the prop set: each kind it gives that the engine draws, and the code's
      // drawing for a kind that fails to compile, with a line of its own
      const sets = pack.data && isObj(pack.data.props) ? pack.data.props : {};
      if (has(sets, PROPS) && isObj(sets[PROPS].kinds)) {
        props.set = PROPS;
        for (const k of Object.keys(sets[PROPS].kinds)) {
          if (!has(baseKinds, k)) continue;
          const tk = threwKey(pack, 'kind:' + PROPS + '/' + k), what = 'the device kind ' + k;
          if (threw.has(tk)) {
            props.kinds[k] = 'code'; props.faults.push({ kind: k, reason: what + ' threw while drawing: ' + threw.get(tk), step: 'draw' });
            line('warn', throwLine(what, threw.get(tk)));
            continue;
          }
          try {
            const code = baseKinds[k];
            const part = { key: tk, gen, bad: false, code: () => code, fall: msg => {
              baseKinds[k] = code; props.kinds[k] = 'code'; props.source = anyPack(props.kinds);
              props.faults.push({ kind: k, reason: what + ' threw while drawing: ' + msg, step: 'draw' });
              useKinds(api.devices ? api.devices.choice : null);
              return throwLine(what, msg);
            } };
            baseKinds[k] = guard(compileKind(pack, PROPS, k), part, ['draw'], []); props.kinds[k] = 'pack'; props.source = 'pack';
          } catch (e) {
            const reason = message(e);
            props.kinds[k] = 'code'; props.faults.push({ kind: k, reason });
            line('warn', 'knightwatcher: the device kind ' + k + ' is drawn from code: it could not be compiled: ' + cutTo(reason, 120));
          }
        }
      }
      // the television the medieval prop set gives, as the base world's, and the code's where it
      // fails to compile or throws while drawing
      if (has(sets, PROPS) && isObj(sets[PROPS].tv)) {
        const tk = threwKey(pack, 'tv:' + PROPS), what = 'the television';
        if (threw.has(tk)) { tvs.fault = { reason: what + ' threw while drawing: ' + threw.get(tk), step: 'draw' }; line('warn', throwLine(what, threw.get(tk))); }
        else {
          try {
            const code = baseTv;
            const part = { key: tk, gen, bad: false, code: () => code, fall: msg => {
              baseTv = code; tvs.source = 'code';
              tvs.fault = { reason: what + ' threw while drawing: ' + msg, step: 'draw' };
              useKinds(api.devices ? api.devices.choice : null);
              return throwLine(what, msg);
            } };
            baseTv = guard(compileTv(pack, PROPS), part, ['draw'], []); tvs.source = 'pack';
          } catch (e) {
            const reason = message(e);
            tvs.fault = { reason };
            line('warn', 'knightwatcher: the television is drawn from code: it could not be compiled: ' + cutTo(reason, 120));
          }
        }
      }
      // the cast: each member that takes the place of one the engine has, and the code's for a
      // member that fails to compile, with a line of its own
      const members = pack.data && isObj(pack.data.cast) ? pack.data.cast : {};
      for (const id of Object.keys(members)) {
        const slot = slotOf(id, members[id]);
        if (!slot) continue;
        const tk = threwKey(pack, 'member:' + id), what = 'the cast member ' + id, code = cast[slot[0]][slot[1]];
        if (threw.has(tk)) {
          castStatus.members[id] = 'code'; castStatus.faults.push({ member: id, reason: what + ' threw while drawing: ' + threw.get(tk), step: 'draw' });
          line('warn', throwLine(what, threw.get(tk)));
          continue;
        }
        // what the engine calls each member to draw: a critter's frames, a patron's still parts and
        // mouth, and the canvas of a foe's or a pet's pose
        const role = members[id].role, draws = role === 'critter' ? ['draw', 'dead'] : role === 'patron' ? ['draw', 'mouth'] : [], values = role === 'foe' || role === 'pet' ? ['pose'] : [];
        const part = { key: tk, gen, bad: false, code: () => code, fall: msg => {
          cast[slot[0]][slot[1]] = code; castStatus.members[id] = 'code'; castStatus.source = anyPack(castStatus.members);
          castStatus.faults.push({ member: id, reason: what + ' threw while drawing: ' + msg, step: 'draw' });
          return throwLine(what, msg);
        } };
        try { cast[slot[0]][slot[1]] = guard(compileMember(pack, id), part, draws, values); castStatus.members[id] = 'pack'; castStatus.source = 'pack'; } catch (e) {
          const reason = message(e);
          castStatus.members[id] = 'code'; castStatus.faults.push({ member: id, reason });
          line('warn', 'knightwatcher: the cast member ' + id + ' is drawn from code: it could not be compiled: ' + cutTo(reason, 120));
        }
      }
      // the words and the overlay, each by its name: the collector's text and display.css's colours
      // when the pack gives none, and when one fails to compile, with a line of its own
      const wk = threwKey(pack, 'words:' + WORDS);
      if (isObj(pack.data && pack.data.words) && has(pack.data.words, WORDS) && threw.has(wk)) {
        words.faults.push({ set: WORDS, reason: 'the word set ' + WORDS + ' threw while filling: ' + threw.get(wk), step: 'draw' });
        line('warn', 'knightwatcher: the words are the collector\'s: the word set ' + WORDS + ' threw while filling: ' + threw.get(wk));
      } else if (isObj(pack.data && pack.data.words) && has(pack.data.words, WORDS)) {
        try { Object.assign(words, compileWords(pack, WORDS), { source: 'pack', set: WORDS }); wordsKey = wk; } catch (e) {
          const reason = message(e);
          words.faults.push({ set: WORDS, reason });
          line('warn', 'knightwatcher: the words are the collector\'s: the word set ' + WORDS + ' could not be compiled: ' + cutTo(reason, 120));
        }
      }
      if (isObj(pack.data && pack.data.overlays) && has(pack.data.overlays, OVERLAY)) {
        try { Object.assign(over, compileOverlay(pack, OVERLAY), { source: 'pack', id: OVERLAY }); } catch (e) {
          const reason = message(e);
          over.faults.push({ overlay: OVERLAY, reason });
          line('warn', 'knightwatcher: the overlay is drawn from code: the overlay ' + OVERLAY + ' could not be compiled: ' + cutTo(reason, 120));
        }
      }
      const drawn = [], data = pack.data && isObj(pack.data.scenes) ? pack.data.scenes : {};
      for (const id of Object.keys(data)) {
        // a scene with a code copy, which is its fallback, or one the pack alone draws (a scene that
        // is bought among them), which is left out when it cannot be drawn
        const coded = has(KW.scenes, id) || has(CODE, id), long = MEDIEVAL + '/' + id;
        if (coded && !has(CODE, id)) CODE[id] = KW.scenes[id];
        const tk = threwKey(pack, 'scene:' + id), what = 'the scene ' + id;
        if (threw.has(tk)) {
          status.scenes[id] = 'code'; status.faults.push({ scene: id, reason: what + ' threw while drawing: ' + threw.get(tk), step: 'draw' });
          line('warn', coded ? throwLine(what, threw.get(tk)) : leftLine(what, threw.get(tk)));
          continue;
        }
        // what the engine calls a scene for: its drawing, its act, its backdrop's key, the foe's
        // wall and the patrons' own colours
        let sc = null;
        const part = { key: tk, gen, bad: false, code: () => CODE[id], fall: msg => {
          if (coded) {
            KW.scenes[id] = CODE[id];
            Object.defineProperty(KW.scenes, long, { value: CODE[id], enumerable: false, configurable: true, writable: false });
          } else {
            if (KW.scenes[id] === sc) { delete KW.scenes[id]; delete KW.scenes[long]; }
            const i = LONG.indexOf(long);
            if (i >= 0) LONG.splice(i, 1);
            upgradesOpen();
          }
          status.scenes[id] = 'code'; status.source = anyPack(status.scenes);
          status.faults.push({ scene: id, reason: what + ' threw while drawing: ' + msg, step: 'draw' });
          return coded ? throwLine(what, msg) : leftLine(what, msg);
        } };
        try {
          sc = guard(compile(pack, id), part, ['paint', 'paintLayer', 'draw', 'over', 'act'], ['key', 'wallAt', 'drawn']);
          // a scene with no code copy is in no list of the base world's scenes: the engine plays it
          // by its name, a scene that is bought once it is open (Upgrades, below)
          if (coded) KW.scenes[id] = sc; else hide(KW.scenes, id, sc);
          if (!coded) OWN.push(id);
          Object.defineProperty(KW.scenes, long, { value: sc, enumerable: false, configurable: true, writable: false });
          LONG.push(long);
          status.scenes[id] = 'pack'; drawn.push(id);
        } catch (e) {
          const reason = message(e);
          status.scenes[id] = 'code'; status.faults.push({ scene: id, reason });
          line('warn', 'knightwatcher: the scene ' + id + (coded ? ' is drawn from code' : ' is left out') + ': it could not be compiled: ' + cutTo(reason, 120));
        }
      }
      if (drawn.length) { status.source = 'pack'; line('info', 'knightwatcher: ' + listed(drawn) + ' drawn from the pack ' + pack.id + ' ' + pack.version + (pack.signed ? ', signed' : ', unsigned')); }
      else if (!status.faults.length) line('warn', 'knightwatcher: the scenes of ' + MEDIEVAL + ' are drawn from code: the pack ' + MEDIEVAL + ' gives none of them');
    }
    medieval = pack;
    baseWords = words; baseOverlay = over;
    startOthers(line);
    useKinds(null); useWords(null); useOverlay(null); api.sky = null; useSky(null);
    // the scenes that are bought, in the packs read now; what is up stays until useKeep() hears again
    upgradesSaw();
    for (const [level, text] of lines) say(level, text);
    return status;
  }

  /* ---- Other worlds -------------------------------------------------------------------------
     Every other world pack read cleanly gives its parts under their long names, <pack>/<id>
     (docs/worlds.md, Other worlds): each scene is compiled and put in KW.scenes under its long
     name, which is not enumerable, so that the engine plays it wherever the settings name it and
     every list of the base world's scenes stays as it was; each member of its cast in its role's
     set of KW.cast under its long name, likewise; and each word set and overlay is compiled, for
     useWords() and useOverlay() to put in use when the settings choose it. A part that fails to
     compile is left out and listed in KW.world.others.faults, so the settings find it not loaded
     and the base world's part is used; a part that throws while drawing is taken out from the
     next frame the same way, as a part of kw.medieval gives way to its code copy, and the engine
     uses the base world's in its place: the condition's own scene, the goblin, the fly, the cat,
     monarch A. KW.world.others holds { packs, parts, faults }: each pack, each part by its long
     name ('pack', or 'code' once it has given way), and each fault as { part, reason, step }. */
  const otherWords = new Map(), otherOverlays = new Map(), wordKeys = new Map();
  let baseWords = null, baseOverlay = null;
  /* The base world's member of each role, which the engine draws when the one named is not there. */
  const ROLE_BASE = { critters: 'fly', foes: 'goblin', patrons: 'a', pets: 'cat' };
  const hide = (o, k, v) => Object.defineProperty(o, k, { value: v, enumerable: false, configurable: true, writable: true });
  function startOthers(line) {
    const st = api.others = { packs: [], parts: {}, faults: [] };
    const gone = (long, what, msg) => {
      st.parts[long] = 'code'; st.faults.push({ part: long, reason: what + ' threw while drawing: ' + msg, step: 'draw' });
      return 'knightwatcher: ' + what + ' is not drawn, and the base world\'s is used: it threw while drawing: ' + msg;
    };
    const failed = (long, what, e) => {
      const reason = message(e);
      st.parts[long] = 'code'; st.faults.push({ part: long, reason });
      line('warn', 'knightwatcher: ' + what + ' is not drawn, and the base world\'s is used: it could not be compiled: ' + cutTo(reason, 120));
    };
    const remembered = (long, what, tk) => {
      if (!threw.has(tk)) return false;
      st.parts[long] = 'code'; st.faults.push({ part: long, reason: what + ' threw while drawing: ' + threw.get(tk), step: 'draw' });
      line('warn', 'knightwatcher: ' + what + ' is not drawn, and the base world\'s is used: it threw while drawing: ' + threw.get(tk));
      return true;
    };
    for (const p of others.values()) {
      const d = p.data;
      st.packs.push({ id: p.id, version: p.version, signed: p.signed === true });
      for (const id of Object.keys(isObj(d.scenes) ? d.scenes : {})) {
        const long = p.id + '/' + id, what = 'the scene ' + long, tk = threwKey(p, 'scene:' + id);
        if (remembered(long, what, tk)) continue;
        const part = { key: tk, gen, bad: false, code: () => null, fall: msg => { if (KW.scenes[long] === held) delete KW.scenes[long]; return gone(long, what, msg); } };
        let held = null;
        try { held = guard(compile(p, id), part, ['paint', 'paintLayer', 'draw', 'over', 'act'], ['key', 'wallAt', 'drawn']); } catch (e) { failed(long, what, e); continue; }
        hide(KW.scenes, long, held); OTHER.push(long); st.parts[long] = 'pack';
      }
      for (const id of Object.keys(isObj(d.cast) ? d.cast : {})) {
        const v = d.cast[id], set = isObj(v) ? ROLE_SETS[v.role] : null;
        // as for kw.medieval, a page without the code's pet (cat.js) has no pet to draw
        if (!set || (v.role === 'pet' && !Object.keys(cast.pets).length)) continue;
        const long = p.id + '/' + id, what = 'the cast member ' + long, tk = threwKey(p, 'member:' + id);
        if (remembered(long, what, tk)) continue;
        const role = v.role, draws = role === 'critter' ? ['draw', 'dead'] : role === 'patron' ? ['draw', 'mouth'] : [], values = role === 'foe' || role === 'pet' ? ['pose'] : [];
        const part = { key: tk, gen, bad: false, code: () => cast[set][ROLE_BASE[set]], fall: msg => { if (cast[set][long] === held) delete cast[set][long]; return gone(long, what, msg); } };
        let held = null;
        try { held = guard(compileMember(p, id), part, draws, values); } catch (e) { failed(long, what, e); continue; }
        hide(cast[set], long, held); st.parts[long] = 'pack';
      }
      for (const id of Object.keys(isObj(d.words) ? d.words : {})) {
        const long = p.id + '/' + id, what = 'the word set ' + long, tk = threwKey(p, 'words:' + id);
        if (threw.has(tk)) { st.parts[long] = 'code'; st.faults.push({ part: long, reason: what + ' threw while filling: ' + threw.get(tk), step: 'draw' }); continue; }
        try {
          const w = Object.assign({ source: 'pack', set: long }, compileWords(p, id), { faults: [] });
          otherWords.set(long, w); wordKeys.set(w, tk); st.parts[long] = 'pack';
        } catch (e) { failed(long, what, e); }
      }
      for (const id of Object.keys(isObj(d.overlays) ? d.overlays : {})) {
        const long = p.id + '/' + id, what = 'the overlay ' + long;
        try { otherOverlays.set(long, Object.assign({ source: 'pack', id: long }, compileOverlay(p, id), { faults: [] })); st.parts[long] = 'pack'; } catch (e) { failed(long, what, e); }
      }
    }
    return st;
  }
  /* Puts in use the word set name names, as the settings choose it: 'medieval' or anything not
     loaded for the base world's, words.medieval (the collector's words while that is not in use),
     or another pack's by its long name. KW.world.words then holds it, as start() describes. */
  function useWords(name) {
    const w = typeof name === 'string' && name !== BASE ? otherWords.get(name) : null;
    api.words = w && w.source === 'pack' ? w : baseWords;
    return api.words;
  }
  /* Puts in use the overlay name names: 'medieval' or anything not loaded for the base world's,
     overlay.phosphor (display.css's own colours while that is not in use), or another pack's by its
     long name. KW.world.overlay then holds it; main.js sets its properties on the display. */
  function useOverlay(name) {
    const o = typeof name === 'string' && name !== BASE ? otherOverlays.get(name) : null;
    api.overlay = o || baseOverlay;
    return api.overlay;
  }

  /* ---- The sky set ----------------------------------------------------------------------------
     The sky set in use is the chosen world's (docs/worlds.md, Format 1.5): its preset's sky, or,
     where the preset names none or is of a format before 1.5, the base world's, which kw.medieval's
     world.medieval names; and the code's copy in sky.js where kw.medieval is not loaded or gives
     none. A sky set is plain data the pack library has checked, so nothing compiles; sky.js draws
     it. useSky() puts the set of the world name ('medieval' or a preset's long name) in use, and
     KW.world.sky says which: { source, set }, the set's long name with its pack. */
  function skyIn(p, ref) {
    if (!p || typeof ref !== 'string' || !isObj(p.data) || p.data.format && p.data.format[1] < 5) return null;
    const slash = ref.indexOf('/');
    const q = slash < 0 ? p : ref.slice(0, slash) === MEDIEVAL ? medieval : others.get(ref.slice(0, slash)) || null, id = slash < 0 ? ref : ref.slice(slash + 1);
    return q && isObj(q.data.skies) && isObj(q.data.skies[id]) ? { pack: q, id, set: q.data.skies[id] } : null;
  }
  function presetSky(p, preset) {
    const w = p && isObj(p.data) && isObj(p.data.worlds) ? p.data.worlds[preset] : null;
    return isObj(w) && typeof w.sky === 'string' ? skyIn(p, w.sky) : null;
  }
  function useSky(name) {
    let got = null;
    if (typeof name === 'string' && name !== BASE && name.indexOf('/') > 0) got = presetSky(others.get(name.slice(0, name.indexOf('/'))), name.slice(name.indexOf('/') + 1));
    if (!got) got = presetSky(medieval, BASE_WORLD);
    const was = api.sky;
    api.sky = got ? { source: 'pack', set: got.pack.id + '/' + got.id } : { source: 'code', set: null };
    if (KW.sky && (!was || was.set !== api.sky.set)) KW.sky.use(got ? got.set : null, api.sky.set);
    return api.sky;
  }

  /* ---- Decorations -----------------------------------------------------------------------------
     A scene of format 1.6 has decor places, where a household's decorations hang or stand
     (docs/worlds.md, Format 1.6), and its compiled scene draws what the layout in use places in
     them. Its decor is its places, { <place>: { kind, x, y, w, h } }, a lent place of format 1.10
     with lent: true and a still one with still: true as well. While something is placed,
     its key gains '|d:' and, for each place in the order the scene gives them, '<place>=<pack>/<id>',
     separated by commas; its paint, and its paintLayer with the last still layer, paint each placed
     decoration's still part after the scene's own; its draw draws each one's moving part before the
     scene's own, t / 1000 seconds into the decoration's clock; and its cost, which the weather is
     thinned by (sky.js), takes in each one's movingCost. With nothing placed a scene keys, paints
     and draws exactly as before.

     Each decoration is drawn outside the scene's guard, in a try of its own, so one that throws never
     sends its scene to the code copy. It is handled as a sky that throws (skyFell): it is not drawn
     from then on, in any scene, until the world starts again; { scene, decoration, reason, step:
     'decor' } goes into the status, and a line to the console, once; and changes goes up, so the
     backdrop is painted again without it.

     useKeep() works out the layout, and KW.world.keep holds it: { world, free, placed, stores,
     ignored }, the world whose layout it is, the long names that world owns, what is placed as
     { <scene>: { <place>: <pack>/<id> } }, the owned names placed nowhere in free's order, and each
     entry of the keep left out as { scene, place, decoration, reason }; and lent, what the season in
     use placed, while one is laid (useSeason). A scene is named as KW.scenes holds it: a scene of
     kw.medieval by its own id, any other pack's by its long name. */
  const placedIn = new Map(), shownIn = new Map(), fallen = new Set(), NONE = Object.freeze([]);
  // onlyUp: inside withoutDecor(fn, up), the long names up, which alone are drawn there (Upgrades, below)
  let layoutKey = '', bare = false, onlyUp = null;
  /* What is drawn in the scene name for the state s: its placements, each { place, long, dec, x, y },
     the box's top middle at (x, y). Nothing inside withoutDecor(). On the wall a trophy whose moment
     has not come is left out (hang, below); a picture of a scene (s.picture, the settings screen's)
     has it. */
  const drawnIn = (name, s) => (bare ? NONE : (s && s.picture ? placedIn : shownIn).get(name) || NONE);
  function decorKey(name, s) {
    const L = drawnIn(name, s);
    if (!L.length) return '';
    let k = '|d:';
    for (let i = 0; i < L.length; i++) k += (i ? ',' : '') + L[i].place + '=' + L[i].long;
    return k;
  }
  function movingCostIn(name) {
    const L = drawnIn(name);
    let n = 0;
    for (let i = 0; i < L.length; i++) if (!fallen.has(L[i].long)) n += L[i].dec.movingCost;
    return n;
  }
  /* Draws part ('still' or 'moving') of each decoration placed in the scene name, outside its
     guard (as outside() does, without making a function each frame). */
  function decorParts(name, part, t, s) {
    const L = drawnIn(name, s);
    for (let i = 0; i < L.length; i++) decorPart(name, L[i], part, t, 0);
  }
  /* Draws part of the placement p, dy below its place. */
  function decorPart(name, p, part, t, dy) {
    if (fallen.has(p.long)) return;
    const was = cur;
    cur = null;
    try { KW.pack.drawDecoration(p.dec, part, p.x, p.y + dy, t, D); } catch (e) {
      try { D.alpha(1); } catch (e2) { /* a context that refuses it keeps its own */ }
      decorFell(name, p.long, e);
    } finally { cur = was; }
  }
  /* The decoration long threw while drawing in the scene name. */
  function decorFell(name, long, e) {
    const msg = cutTo(message(e), 120);
    fallen.add(long); api.changes++;
    if (api.status) api.status.faults.push({ scene: name, decoration: long, reason: 'the decoration ' + long + ' threw while drawing: ' + msg, step: 'decor' });
    const ln = 'knightwatcher: the decoration ' + long + ' is not drawn: it threw while drawing: ' + msg;
    if (api.status) api.status.note = ln;
    say('warn', ln);
  }
  /* Gives the compiled scene sc, named name, its decor places, from the scene's decor in the pack: each
     { kind, x, y, w, h }, with format 1.10's lent and still marks where the place has them, which
     fitsPlace reads. */
  function decorate(sc, name, places) {
    const own = {};
    for (const p of Object.keys(places)) {
      const q = places[p];
      own[p] = freeze(Object.assign({ kind: q.kind, x: q.x, y: q.y, w: q.w, h: q.h }, q.lent === true ? { lent: true } : {}, q.still === true ? { still: true } : {}));
    }
    sc.decor = freeze(own);
    const key = sc.key, paint = sc.paint, layer = sc.paintLayer, n = sc.stillLayers, draw = sc.draw;
    sc.key = s => key(s) + decorKey(name, s);
    sc.paint = s => { if (paint) paint(s); decorParts(name, 'still', 0, s); };
    if (layer) sc.paintLayer = (s, i) => { layer(s, i); if (i === n - 1) decorParts(name, 'still', 0, s); };
    sc.draw = (t, s) => { if (hang.live.size && !bare && !(s && s.picture)) hangLive(name, t, s); decorParts(name, 'moving', t / 1000, s); hangTick(name, t, s); draw(t, s); };
    if (Number.isFinite(sc.cost)) { const cost = sc.cost; Object.defineProperty(sc, 'cost', { get: () => cost + movingCostIn(name), enumerable: true, configurable: true }); }
  }

  /* ---- The moment a trophy is hung ---------------------------------------------------------------
     A trophy earned while the page is open, and that hangs, is not simply there: it drops HANG.drop
     pixels onto its nail in HANG.land ms, sits HANG.past pixels below it until HANG.rest, and glints
     until HANG.end, once. The moment waits until the scene with the trophy places is on the wall,
     its fade over and HANG.lead ms behind it, with nothing at warning or above and the settings
     screen closed (KW.world.covered); until it has landed the wall is drawn without that trophy.
     Several are hung one after another, in the order earned. One cut short before it landed starts
     again the next time, and one cut short after that is hung. Trophies earned when the page first
     hears of any hang at once, and so do all with time frozen or where the browser asks for less
     motion. Each display plays its own.

     sky.js paints the backdrop that has a new trophy over many frames, and the one before stands in
     meanwhile (s.stale). So one that has landed is drawn here as well, under the moving layers, until
     no backdrop stands in for another. It is drawn in the backdrop's own light all the way
     (KW.sky.lit), so that nothing shows as the backdrop takes it over.

     known holds the ids of the trophies earned when useKeep() last heard, null until it first does,
     and queue those whose moment is still to come; list is what hangs in the trophy places, in the
     order earned, each { id, scene, p }, p as placedIn has it. t0 is when the first of the queue
     begins to drop, often a time to come, and null while it waits; landed is whether it is on its
     nail, live holds the ids of those that have landed and are still drawn here, lit what KW.sky.lit
     keeps for them, and seen is the last frame's time. The address's tn=, KW.hooks.hang, holds the
     last trophy that hangs at that many ms. */
  const HANG = Object.freeze({ drop: 26, land: 420, past: 2, rest: 560, end: 1300, lead: 600, gap: 250, glint: 13, arms: [[-19, 2, 1], [20, 16, 0.75], [-15, 34, 0.6]] });
  const hang = { known: null, queue: [], list: [], t0: null, landed: false, live: new Set(), lit: new Map(), seen: -Infinity };
  const heldAt = () => (KW.hooks && Number.isFinite(KW.hooks.hang) ? KW.hooks.hang : null);
  /* The trophies earned now, by id and in order: the new ones join the queue. */
  function hangHeard(ids) {
    const fresh = hang.known === null ? [] : ids.filter(id => !hang.known.has(id));
    hang.known = new Set(ids);
    hang.queue = hang.queue.filter(id => hang.known.has(id) && !fresh.includes(id)).concat(fresh);
  }
  /* What the wall draws: everything placed but the trophies still to be hung. Those of the queue that
     hang nowhere leave it, and all of them where nothing is to move. */
  function hangShow(still) {
    const first = hang.queue[0], at = id => hang.list.find(x => x.id === id);
    hang.queue = still || (KW.hooks && KW.hooks.frozen) ? [] : hang.queue.filter(at);
    if (hang.queue[0] !== first) { hang.t0 = null; hang.landed = false; }
    const ms = heldAt(), last = hang.list[hang.list.length - 1];
    const off = new Set((ms !== null ? (last && ms < HANG.rest ? [last] : []) : hang.queue.slice(hang.landed ? 1 : 0).map(at)).map(x => x.p));
    shownIn.clear();
    for (const [scene, L] of placedIn) shownIn.set(scene, off.size ? freeze(L.filter(p => !off.has(p))) : L);
  }
  /* The trophy x, dy below its nail: its still part in the backdrop's light, 8 pixels of room round
     its box, or as it was drawn where tn= holds it or the scene has no sky. */
  function drawNailed(x, t, dy) {
    const { p } = x, w = 2 * Math.ceil(p.dec.box[0] / 2) + 16, still = y => decorPart(x.scene, p, 'still', t / 1000, y);
    if (fallen.has(p.long) || (heldAt() === null && KW.sky && KW.sky.lit(hang.lit, p.place + '=' + p.long, p.x - w / 2, p.y - 8, w, p.dec.box[1] + 16, dy, () => still(0)))) return;
    still(dy);
  }
  /* The trophy x, ms into being hung, in its scene: on its way down, and the glint as it takes the
     nail, three arms that open and close. One that has landed is in the backdrop. */
  function drawHang(x, ms, t, up) {
    const { scene, p } = x;
    if (up) {
      const q = Math.max(0, Math.min(1, ms / HANG.land)), dy = ms < HANG.land ? Math.round(-HANG.drop * (1 - q * q)) : ms < HANG.rest ? HANG.past : 0;
      drawNailed(x, t, dy); decorPart(scene, p, 'moving', t / 1000, dy);
    }
    if (ms < HANG.land || ms >= HANG.end || fallen.has(p.long)) return;
    const r = Math.round(HANG.glint * Math.sin((ms - HANG.land) / (HANG.end - HANG.land) * Math.PI));
    for (const [dx, dy, k] of HANG.arms) {
      const a = Math.max(1, Math.round(r * k)), gx = p.x + dx, gy = p.y + dy;
      D.Rh(gx - a, gy, 2 * a + 1, 1, '#fff6cf'); D.Rh(gx, gy - a, 1, 2 * a + 1, '#fff6cf'); D.Rh(gx - 1, gy - 1, 3, 3, '#ffffff');
    }
  }
  /* The trophies of the scene name that have landed, on their nails until the backdrop has them. */
  function hangLive(name, t, s) {
    for (const id of hang.live) {
      const x = hang.list.find(q => q.id === id);
      if (x && x.scene !== name) continue;
      if (x && s && s.stale) drawNailed(x, t, 0); else hang.live.delete(id);
    }
    if (!hang.live.size) hang.lit.clear();
  }
  const grave = w => !!w && (w.lv >= 3 || w.level === 'warning' || w.level === 'critical');
  /* Each frame of the scene name at t in the engine's state s: the moment of the first trophy of the
     queue, when that is the scene it hangs in. */
  function hangTick(name, t, s) {
    const held = heldAt(), last = hang.list[hang.list.length - 1];
    if (bare || !s || s.picture) return;
    if (held !== null) { if (last && last.scene === name) drawHang(last, held, t, held < HANG.rest); return; }
    if (!hang.queue.length) return;
    const x = hang.list.find(q => q.id === hang.queue[0]);
    if (!x || x.scene !== name) return;
    if (s.still) { hangShow(true); return; }
    const on = !s.fading && !grave(s.w) && !api.covered, away = t < hang.seen || t - hang.seen > 1000;
    hang.seen = t;
    if (!on || away) {
      if (!hang.live.size) hang.lit.clear();
      if (hang.landed) hang.queue.shift();
      if (hang.t0 !== null || hang.landed) { hang.t0 = null; hang.landed = false; hangShow(); }
      if (!on) return;
    }
    if (!hang.queue.length) return;
    if (hang.t0 === null) hang.t0 = t + HANG.lead;
    const ms = t - hang.t0;
    if (ms < 0) return;
    // the backdrop of this frame is painted already, so the frame it lands in still draws it here,
    // a slow one that is past the glint as well
    const lands = ms >= HANG.rest && !hang.landed;
    drawHang(x, ms, t, !hang.landed);
    if (lands) { hang.landed = true; hang.live.add(x.id); }
    if (ms >= HANG.end) { hang.queue.shift(); hang.landed = false; hang.t0 = hang.queue.length ? t + HANG.gap : null; }
    if (lands || ms >= HANG.end) hangShow();
  }

  /* The decor places of the scene name, as KW.scenes holds it, or null where it draws none: a code
     scene, a scene of a pack before 1.6, or a scene of kw.medieval by its long name, which the keep
     does not use. */
  function decorPlaces(scene) {
    if (typeof scene !== 'string' || !has(KW.scenes, scene) || scene.indexOf(MEDIEVAL + '/') === 0) return null;
    const sc = KW.scenes[scene];
    return sc && isObj(sc.decor) ? sc.decor : null;
  }
  /* The compiled decoration a long name names, from a pack the page has loaded at format 1.6 or
     later, or null. */
  function decorationOf(long) {
    const i = typeof long === 'string' ? long.indexOf('/') : -1;
    if (i <= 0) return null;
    const p = long.slice(0, i) === MEDIEVAL ? medieval : others.get(long.slice(0, i)) || null, d = long.slice(i + 1);
    const dec = p && isObj(p.decorations) && has(p.decorations, d) ? p.decorations[d] : null;
    return dec && Array.isArray(dec.still) ? dec : null;
  }
  /* The world world names ('medieval' or a preset's long name) as { world, pack, keep, seasons }: its
     name, its preset's pack, the preset's keep and its seasons (format 1.10), each null for none. A
     world no pack the page has loaded gives is the base world, as the sky set's is (useSky). */
  function keepOf(world) {
    const slash = typeof world === 'string' && world !== BASE ? world.indexOf('/') : -1;
    const of = (name, p, w) => ({ world: name, pack: p, keep: isObj(w) && isObj(w.keep) ? w.keep : null, seasons: isObj(w) && isObj(w.seasons) ? w.seasons : null });
    if (slash > 0) {
      const pk = world.slice(0, slash), p = pk === MEDIEVAL ? medieval : others.get(pk), w = p && isObj(p.data.worlds) ? p.data.worlds[world.slice(slash + 1)] : null;
      if (isObj(w)) return of(world, p, w);
    }
    return of(BASE, medieval, medieval && isObj(medieval.data.worlds) ? medieval.data.worlds[BASE_WORLD] : null);
  }
  /* The milestone a decoration is the trophy of (format 1.9), or '' for any other decoration. */
  const milestoneOf = d => { const dec = decorationOf(d); return dec && typeof dec.milestone === 'string' ? dec.milestone : ''; };
  /* The long name of the trophy of the milestone id: that of the pack of the world in use, or of the
     world world where it is given, else kw.medieval's, else null. */
  function trophyOf(id, world) {
    const pack = keepOf(world === undefined ? (api.keep ? api.keep.world : BASE) : world).pack;
    for (const p of pack === medieval ? [medieval] : [pack, medieval]) {
      if (!p || !isObj(p.decorations)) continue;
      for (const d of Object.keys(p.decorations)) if (p.decorations[d].milestone === id && Array.isArray(p.decorations[d].still)) return p.id + '/' + d;
    }
    return null;
  }
  /* The trophy places of a world's own scenes, which at most one scene of a pack has: { scene, places },
     places their ids in the scene's order, or null. */
  function trophyPlaces(w) {
    const scenes = w.pack && isObj(w.pack.data.scenes) ? Object.keys(w.pack.data.scenes) : [];
    for (const s of scenes) {
      const scene = w.pack.id === MEDIEVAL ? s : w.pack.id + '/' + s, pl = decorPlaces(scene), ids = pl ? Object.keys(pl).filter(p => pl[p].kind === 'trophy') : [];
      if (ids.length) return { scene, places: ids };
    }
    return null;
  }
  /* Which trophies hang by themselves, and where: { <place>: <long name> }. list is the trophies
     earned, oldest first, each { id, long } (long null for one nothing draws), places { scene,
     places } as trophyPlaces gives them or null, and entry the owner's placements that stand,
     { placed, away }. The first trophy earned goes to the first place, the second to the second, and
     so on, while that place is free; any other goes to the first free place, and with none free to the
     stores. One the owner placed anywhere or put away is passed over, whichever pack's drawing of it
     the entry names. So a trophy's place follows from those earned before it and from the entry, and a
     new one moves none. */
  function trophiesHung(list, places, entry) {
    const out = {}, e = isObj(entry) ? entry : {}, placed = isObj(e.placed) ? e.placed : {}, theirs = new Set();
    const mark = d => { theirs.add(d); const m = milestoneOf(d); if (m) theirs.add('#' + m); };
    for (const s of Object.keys(placed)) if (isObj(placed[s])) for (const p of Object.keys(placed[s])) mark(placed[s][p]);
    for (const d of Array.isArray(e.away) ? e.away : []) mark(d);
    if (!places) return out;
    const here = isObj(placed[places.scene]) ? placed[places.scene] : {}, free = p => !has(here, p) && !has(out, p);
    list.forEach((t, i) => {
      if (!t.long || theirs.has(t.long) || theirs.has('#' + t.id)) return;
      const own = places.places[i], p = own !== undefined && free(own) ? own : places.places.find(free);
      if (p !== undefined) out[p] = t.long;
    });
    return out;
  }
  /* ---- The season ------------------------------------------------------------------------------
     A world's preset of format 1.10 may give seasons: for each season it lays out, { layout }, its lent
     decorations by scene and place, as keep.layout is written, one decoration in as many places as it
     names. The page lays those of KW.pack.SEASONS alone, whatever else the preset gives. Which season is
     on is the collector's, or the demo's clock's (docs/state.md, seasons); main.js chooses the first on
     whose own switch is on and that the world in use lays out, or none while the seasons setting is off,
     and gives it here. useKeep then lays it last, in each place still empty. season is the one in use,
     { id, from, to, name }, id null for none and name the household's own for a date of its own. */
  const NO_SEASON = { id: null, from: null, to: null, name: null };
  let season = NO_SEASON;
  /* The seasons of KW.pack.SEASONS the world world ('medieval' or a preset's long name) lays out, by
     id, in that order: none for a world whose preset gives none, or of a pack before 1.10. */
  function seasonsOf(world) {
    const v = keepOf(world).seasons;
    return v ? KW.pack.SEASONS.filter(id => has(v, id) && isObj(v[id]) && isObj(v[id].layout)) : [];
  }
  /* Puts in use the season id, one of KW.pack.SEASONS or null for none, with its first and last day,
     from and to, as YYYY-MM-DD or null, which the Decorate page's words name, and name, what the
     household calls a date of its own, kept for the season household alone. Returns whether it
     changed; useKeep lays it out. */
  function useSeason(id, from, to, name) {
    const text = v => (typeof v === 'string' && v ? v : null);
    const next = typeof id === 'string' && KW.pack.SEASONS.includes(id) ? { id, from: text(from), to: text(to), name: id === 'household' ? text(name) : null } : NO_SEASON;
    const changed = Object.keys(NO_SEASON).some(k => next[k] !== season[k]);
    season = next;
    return changed;
  }
  /* Puts in use the layout of the world world ('medieval' or a preset's long name), from entry, that
     world's entry of the shared keep, { placed, away }, or null, and realm, the realm the collector
     keeps ({ on, owned, open, knight }, state.json's realm section) or null for none. A realm that
     is off still owns what it bought and keeps the knight's placements; open counts only while it is
     on. Each placement is taken only if its scene draws decorations and has the place, a pack the
     page has loaded gives the decoration at format 1.6 or later, the world owns it, and it fits the
     place; one left out goes into KW.world.keep.ignored with its reason. The world owns its preset's
     keep.free and what the realm owns, bought in any world (realm.owned, or while the realm is on
     and open every priced decoration of the packs the page has loaded). First the owner's, from placed, each decoration
     once; then the knight's, realm.knight[world], each skipped as 'under owner' where the owner
     placed that decoration, put it away or took the place; then, for each place still empty, the
     world's default (its preset's keep.layout), but a decoration placed already or named in away.
     With only true, as the address's dc= asks, the owner's and the knight's are the whole layout,
     with no default under them, and the owner may place a decoration in more than one place.
     A trophy (format 1.9) is owned once its milestone is in realm.trophies, with the realm on or
     off. The owner may place or put away one as any decoration; the rest hang in the world's trophy
     places (trophiesHung), after the knight's placements and before the world's default. KW.world.keep
     gives them apart, in trophies: { scene, hung, stores }, the scene that has the places or null,
     what hangs in them by place, and the long names of those earned that hang nowhere, newest first;
     stores itself lists none.
     Last, the season in use (useSeason), where the world's preset lays it out: each of its
     placements in its place while that place is still empty, under dc= too, where the scene draws
     decorations, a pack the page has loaded gives the decoration and it fits the place; a place
     taken already is passed over, as the default's are, and a placement left out for another reason
     goes into ignored with by: 'season'. Nothing of a season is owned: a lent decoration (format 1.10) is
     never the owner's or the knight's to place and never in the stores. KW.world.keep gives what the
     season placed in lent: { season, from, to, placed: { <scene>: { <place>: <long name> } } }, with
     name for a date of the household's that has one, which is left out while no season is in use or the world lays out none; placed holds it as well.
     Returns whether what is drawn changed: each scene's key says so to the engine, which paints its
     backdrop again. */
  function useKeep(world, entry, only, realmNow) {
    const w = keepOf(world), all = only === true, given = w.world === (typeof world === 'string' ? world : BASE) && isObj(entry) ? entry : null;
    const free = w.keep && Array.isArray(w.keep.free) ? w.keep.free.map(d => w.pack.id + '/' + d) : [], owned = new Set(free);
    // what the realm owns, oldest first: bought, or every priced decoration while it is on and open
    const r = isObj(realmNow) ? realmNow : null;
    const bought = !r ? [] : r.on !== false && r.open === true ? priced() : Array.isArray(r.owned) ? r.owned.filter((d, i, a) => typeof d === 'string' && a.indexOf(d) === i) : [];
    for (const d of bought) owned.add(d);
    const won = (r && Array.isArray(r.trophies) ? r.trophies : []).filter((m, i, a) => isObj(m) && typeof m.id === 'string' && a.findIndex(n => isObj(n) && n.id === m.id) === i)
      .map(m => ({ id: m.id, long: trophyOf(m.id, w.world) })), earned = new Set(won.map(m => m.id));
    const placed = {}, ignored = [], used = new Set();
    const reason = (scene, place, d, by) => {
      if (typeof scene !== 'string' || !has(KW.scenes, scene) || scene.indexOf(MEDIEVAL + '/') === 0) return 'no such scene';
      const pl = decorPlaces(scene);
      if (!pl || !has(pl, place)) return 'the scene has no such place';
      const dec = decorationOf(d);
      if (!dec) return 'no pack the page has loaded gives it';
      const m = milestoneOf(d);
      // the season's own placements are lent, and owned by no one
      if (by !== 'season' && (m ? !earned.has(m) : dec.lent || !owned.has(d))) return m ? 'it is not earned' : 'the world does not own it';
      return KW.pack.fitsPlace(dec, pl[place]) ? '' : 'it does not fit the place';
    };
    const put = (scene, place, d) => { (placed[scene] = placed[scene] || {})[place] = d; used.add(d); };
    // the owner's
    const mine = given && isObj(given.placed) ? given.placed : {};
    for (const scene of Object.keys(mine)) {
      if (!isObj(mine[scene])) continue;
      for (const place of Object.keys(mine[scene])) {
        const d = mine[scene][place], why = reason(scene, place, d) || (!all && used.has(d) ? 'it is placed already' : '');
        if (why) ignored.push({ scene, place, decoration: d, reason: why }); else put(scene, place, d);
      }
    }
    // the knight's, under the owner's
    const away = new Set(given && Array.isArray(given.away) ? given.away : []), knight = [], owners = new Set(used), took = s => Object.assign({}, placed[s]);
    const mineIn = {};
    for (const sc of Object.keys(placed)) mineIn[sc] = took(sc);
    const theirs = r && isObj(r.knight) && isObj(r.knight[w.world]) ? r.knight[w.world] : {};
    for (const scene of Object.keys(theirs)) {
      if (!isObj(theirs[scene])) continue;
      for (const place of Object.keys(theirs[scene])) {
        const d = theirs[scene][place];
        // under the owner: an item the owner placed anywhere or put away, or a place the owner took
        const why = reason(scene, place, d) || (owners.has(d) || away.has(d) || (has(mineIn, scene) && has(mineIn[scene], place)) ? 'under owner' : '')
          || (used.has(d) ? 'it is placed already' : '');
        if (why) ignored.push({ scene, place, decoration: d, reason: why, by: 'knight' }); else { put(scene, place, d); knight.push({ scene, place, decoration: d }); }
      }
    }
    // the trophies that hang by themselves, in the places the owner left free
    const wall = trophyPlaces(w);
    if (!all && wall) {
      const hung = trophiesHung(won, wall, { placed, away: given ? given.away : null });
      for (const place of Object.keys(hung)) if (!reason(wall.scene, place, hung[place])) put(wall.scene, place, hung[place]);
    }
    // the world's default, in each place still empty
    if (!all && w.keep && isObj(w.keep.layout)) {
      const L = w.keep.layout;
      for (const s of Object.keys(L)) {
        const scene = w.pack.id === MEDIEVAL ? s : w.pack.id + '/' + s;
        for (const place of Object.keys(L[s])) {
          const d = w.pack.id + '/' + L[s][place];
          if (used.has(d) || away.has(d) || (placed[scene] && has(placed[scene], place)) || reason(scene, place, d)) continue;
          put(scene, place, d);
        }
      }
    }
    // the season, last, in each place still empty, dc='s among them
    const lay = season.id && w.seasons && has(w.seasons, season.id) && isObj(w.seasons[season.id]) ? w.seasons[season.id].layout : null, lent = {};
    if (isObj(lay)) {
      for (const s of Object.keys(lay)) {
        const scene = w.pack.id === MEDIEVAL ? s : w.pack.id + '/' + s;
        if (!isObj(lay[s])) continue;
        for (const place of Object.keys(lay[s])) {
          const d = w.pack.id + '/' + lay[s][place], why = reason(scene, place, d, 'season');
          if (why) { ignored.push({ scene, place, decoration: d, reason: why, by: 'season' }); continue; }
          if (has(placed[scene] || {}, place)) continue;
          put(scene, place, d); (lent[scene] = lent[scene] || {})[place] = d;
        }
      }
    }
    // what each scene draws, in the order of its places
    const next = new Map();
    for (const scene of Object.keys(placed)) {
      const pl = decorPlaces(scene), list = [];
      for (const place of Object.keys(pl)) {
        if (!has(placed[scene], place)) continue;
        const d = placed[scene][place], dec = decorationOf(d), at = KW.pack.decorOrigin(dec, pl[place]);
        list.push(freeze({ place, long: d, dec, x: at[0], y: at[1] }));
      }
      next.set(scene, freeze(list));
    }
    placedIn.clear();
    for (const [scene, list] of next) placedIn.set(scene, list);
    // the trophies that hang, for the moment of each new one (hang, above)
    if (r && Array.isArray(r.trophies)) hangHeard(won.map(m => m.id));
    hang.list = !wall ? [] : (next.get(wall.scene) || []).filter(p => wall.places.includes(p.place)).map(p => ({ id: milestoneOf(p.long), scene: wall.scene, p }))
      .sort((a, b) => won.findIndex(m => m.id === a.id) - won.findIndex(m => m.id === b.id));
    hangShow();
    const key = Array.from(next.keys()).sort().map(s => s + '|' + next.get(s).map(p => p.place + '=' + p.long).join(',')).join(';'), changed = key !== layoutKey;
    layoutKey = key;
    // the upgrades that are up, and those that wait for their moment (Upgrades, below)
    const raised = upgradesHeard(r, given);
    // the stores: what is bought, newest first, then what the world gives, in its order
    const stores = bought.slice().reverse().filter(d => !free.includes(d) && decorationOf(d) && !decorationOf(d).lent).concat(free).filter(d => !used.has(d));
    const upAs = new Set(Array.from(used).map(milestoneOf)), onWall = {};
    if (wall) for (const p of wall.places) if (placed[wall.scene] && has(placed[wall.scene], p)) onWall[p] = placed[wall.scene][p];
    const trophies = { scene: wall ? wall.scene : null, hung: onWall, stores: won.filter(m => m.long && !upAs.has(m.id)).map(m => m.long).reverse() };
    api.keep = { world: w.world, free, placed, knight, stores, ignored, trophies };
    // with no season laid the keep is as it was before the seasons
    if (isObj(lay)) api.keep.lent = Object.assign({ season: season.id, from: season.from, to: season.to }, season.name ? { name: season.name } : {}, { placed: lent });
    return changed || raised;
  }
  /* The long name of every decoration for sale (format 1.7) in the packs the page has loaded, the
     base world's first, each pack's in its own order. */
  function priced() {
    const out = [];
    for (const p of [medieval].concat(Array.from(others.values()))) {
      if (!p || !isObj(p.decorations)) continue;
      for (const d of Object.keys(p.decorations)) if (Number.isInteger(p.decorations[d].price) && Array.isArray(p.decorations[d].still)) out.push(p.id + '/' + d);
    }
    return out;
  }
  /* ---- Upgrades ----------------------------------------------------------------------------------
     A pack of format 1.11 sells upgrades (docs/packs.md, Upgrades in format 1.11): more drawing in a
     scene that exists, in the layers that wait on one (own:<upgrade>, in holds() above), or, for an
     upgrade that opens its scene, the scene itself. useKeep() hears what is owned and put away each
     time the settings or the realm change, and works out what is up: each upgrade of a loaded pack
     that the realm owns (realm.owned, with the realm on or off, or every one while it is on and
     open), and that the world's entry of the keep has not put away (away, by long name). The
     scenes' keys hold the layers' predicates, so a different mix paints the backdrop again and an
     equal one does not, and nothing need tell the engine.

     The wall does not draw an upgrade bought while the page is open at once: it waits for its moment,
     which main.js plays once all is calm (docs/page.md, Something new going up), and asks for here with
     upgradeDue() and upgradeShown(). Until then it is left out on the wall and drawn in a picture of
     its scene (s.picture, the settings screen's). New is what the realm owns that it did not when
     useKeep() last heard it, in the order bought, and that is up. Nothing is new the first time the
     realm is heard, after a restore or a reset (a realm.admin with another id than the last one;
     a file with none says nothing), or with time frozen; and one put
     away while it waits is no longer waited for. ups holds it all: all and wall the long names up in
     a picture and on the wall, known what the realm owned when last heard (null before), admin the
     last realm.admin's id, queue those waiting, oldest first, sold the scenes upgrades open that
     have no code copy, open
     and openWall those of them open in a picture and on the wall, and key what useKeep compares.

     A scene that is bought is in no list until it is open: start() puts it in KW.scenes under its
     name and its long name, neither enumerable, as every scene with no code copy, and closed() says it is not to be played, which
     main.js heeds for the rotation, is= and the scenes chosen for the conditions. Once open on the
     wall main.js adds it to the end of the rotation; opened() gives the list. A scene with no code
     copy that cannot be drawn is left out, so a bought scene is never open without the pack. Only a
     scene with no code copy is bought on the page: an upgrade that opens one with a code copy opens
     nothing, and that scene is never closed. */
  const ups = { all: new Set(), wall: new Set(), known: null, admin: undefined, queue: [], sold: [], open: [], openWall: [], key: '' };
  /* Every upgrade the packs the page has loaded sell, the base world's first and each pack's in its
     own order: { long, name, scene, price, view, after, opens }, scene as KW.scenes names it (the
     local id for kw.medieval's, <pack>/<id> for another pack's) and after the long name of the one
     that must be owned first, or null. */
  function upgradeList() {
    const out = [];
    for (const p of [medieval].concat(Array.from(others.values()))) {
      if (!p || !isObj(p.upgrades)) continue;
      for (const id of Object.keys(p.upgrades)) {
        const u = p.upgrades[id];
        out.push({ long: u.long, name: u.name, scene: p.id === MEDIEVAL ? u.scene : p.id + '/' + u.scene, price: u.price, view: u.view.slice(), after: u.after ? p.id + '/' + u.after : null, opens: u.opens === true });
      }
    }
    return out;
  }
  /* The upgrade a long name names, as upgradeList() gives it, or null. */
  function upgradeOf(long) { return upgradeList().find(u => u.long === long) || null; }
  /* The scenes that are bought, and those of them open, from what is up. */
  function upgradesOpen() {
    // only a scene with no code copy is bought on the page: one that has a code copy is never closed
    const list = upgradeList().filter(u => u.opens && !has(CODE, u.scene));
    ups.sold = list.map(u => u.scene);
    const open = set => list.filter(u => set.has(u.long) && has(KW.scenes, u.scene)).map(u => u.scene);
    ups.open = open(ups.all); ups.openWall = open(ups.wall);
    api.upgrades = freeze({ up: Array.from(ups.all), wall: Array.from(ups.wall), held: ups.queue.slice(), open: ups.open.slice(), openWall: ups.openWall.slice() });
  }
  /* Hears the realm r and the world's entry of the keep given, from useKeep(): what is up, what is
     new, and what waits. Returns whether what is drawn changed. */
  function upgradesHeard(r, given) {
    const owned = r && Array.isArray(r.owned) ? r.owned.filter((d, i, a) => typeof d === 'string' && a.indexOf(d) === i) : [];
    const open = !!r && r.on !== false && r.open === true, away = new Set(given && Array.isArray(given.away) ? given.away : []);
    const up = upgradeList().filter(u => (open || owned.includes(u.long)) && !away.has(u.long)).map(u => u.long);
    const frozen = !!(KW.hooks && KW.hooks.frozen);
    if (r && Array.isArray(r.owned)) {
      const admin = isObj(r.admin) && typeof r.admin.id === 'string' ? r.admin.id : null;
      // a file with no admin says nothing of one: only an id after another id is a restore or a reset
      const restored = r.on !== false && admin !== null && typeof ups.admin === 'string' && admin !== ups.admin;
      if (r.on !== false && admin !== null) ups.admin = admin;
      const fresh = ups.known === null || restored || frozen ? [] : owned.filter(d => !ups.known.has(d) && !ups.queue.includes(d));
      ups.known = new Set(owned);
      ups.queue = ups.queue.concat(fresh);
    }
    ups.queue = frozen ? [] : ups.queue.filter(d => up.includes(d));
    ups.all = new Set(up); ups.wall = new Set(up.filter(d => !ups.queue.includes(d)));
    return upgradesSaw();
  }
  /* What is up and what waits, after a change: whether what is drawn changed. */
  function upgradesSaw() {
    upgradesOpen();
    const key = Array.from(ups.all).join(',') + '|' + Array.from(ups.wall).join(','), changed = key !== ups.key;
    ups.key = key;
    return changed;
  }
  /* The page's own words for an upgrade's moment (docs/page.md, The line): NEW IN THE HOUSE ·
     FOUR-POSTER BED, or, for one that opens its scene, THE TAVERN IS OPEN, each within the 44
     characters of a caption. Each scene is IN THE or ON THE, by its local id: the battlement's is ON
     THE, and every other scene's IN THE. */
  const PAGE_NEW = { upgrade: ['NEW {at} {scene} · {name}'], opens: ['THE {scene} IS OPEN'] };
  const SCENE_AT = { battlement: 'ON THE' };
  function upgradeLine(long) {
    const u = upgradeOf(long);
    if (!u) return '';
    const slash = u.scene.indexOf('/'), local = slash < 0 ? u.scene : u.scene.slice(slash + 1);
    const p = slash < 0 ? medieval : others.get(u.scene.slice(0, slash)), sc = p && isObj(p.data.scenes) && isObj(p.data.scenes[local]) ? p.data.scenes[local] : null;
    const scene = String(sc && typeof sc.name === 'string' ? sc.name : local).toUpperCase();
    return join([{ k: u.opens ? 'opens' : 'upgrade', at: has(SCENE_AT, local) ? SCENE_AT[local] : 'IN THE', scene, name: String(u.name).toUpperCase() }], PAGE_NEW, CAPTION_MAX) || '';
  }
  /* The first upgrade waiting for its moment, as upgradeList() gives it with its line, or null. */
  function upgradeDue() {
    const u = ups.queue.length ? upgradeOf(ups.queue[0]) : null;
    return u ? Object.assign(u, { line: upgradeLine(u.long) }) : null;
  }
  /* The moment of the upgrade long has come: the wall draws it from now. Returns whether it was
     waiting. */
  function upgradeShown(long) {
    const i = ups.queue.indexOf(long);
    if (i < 0) return false;
    ups.queue.splice(i, 1);
    if (ups.all.has(long)) ups.wall.add(long);
    upgradesSaw();
    return true;
  }
  /* The scenes that are bought and open, as KW.scenes names them, in the order of their upgrades: on
     the wall (onWall true), leaving out one whose moment is still to come, or as a picture shows
     them. */
  function opened(onWall) { return (onWall ? ups.openWall : ups.open).slice(); }
  /* Whether the scene name is one that is bought and is not open on the wall, so that the engine
     must not play it. */
  function closed(name) { return ups.sold.includes(name) && !ups.openWall.includes(name); }

  /* fn(), with nothing placed in any scene and no upgrade drawn, and what it returns: for a picture
     of a scene as its own pack draws it. Given up, an array of upgrades' long names, the upgrades it
     names are drawn, and only they, whatever the realm owns, the keep puts away or waits for its
     moment: for the Shop's picture of an upgrade. The backdrop's key holds what the still layers read
     of them, so a picture painted for one set is not taken for another's. */
  function withoutDecor(fn, up) {
    const was = bare, wasOnly = onlyUp;
    bare = true; onlyUp = Array.isArray(up) ? new Set(up.filter(d => typeof d === 'string')) : null;
    try { return fn(); } finally { bare = was; onlyUp = wasOnly; }
  }

  /* ---- The tally and the lectern --------------------------------------------------------------
     A scene of format 1.8 may give its tally's nail, realm { tally: { x, y } }, the top middle of
     the tally's box on the grid (docs/scenes.md, The tally). There the engine hangs a small board, in
     a box of 84 by 54, with the purse written on it and the hourly rate under it. The board's drawing
     is pack data, a prop set's tally (docs/cast.md), drawn from the box's top left: that of the set
     the television comes from (useKinds), or the base world's where that set gives none. The figures
     are the engine's, in D.font at twice its size, each centred on the board: the purse in chalk, the
     rate in a fainter chalk.

     The board is painted into the backdrop after the scene's own still layers and before its
     decorations, so it takes the scene's grade, weather and light, and everything that moves or
     stands in the scene is drawn over it. While the realm is on (useRealm) and there is a drawing, the
     scene's key gains '|r:', the figures shown and the drawing's origin, and its paint, and its
     paintLayer with the last still layer, paint the board. Its draw only keeps the time, so the
     scene's cost is its own. With the realm off a scene keys, paints and draws exactly as without one.

     The figures change at most once in TALLY_EVERY, so that the backdrop is not painted again at
     every poll, and hold while a warning or a critical condition shows (lv 3 or more), catching up
     after it. A frozen shot (t=) shows them at once.

     A scene of format 1.9 may give the lectern's foot beside the nail, realm.lectern (docs/scenes.md,
     The lectern): a stand with a book that fills as the household meets the creatures, in a box of
     54 by 100 on the foot. Its drawing is the same prop set's lectern, or the base world's where that
     set gives none: the stand, and over it the book for the number met. It is furniture: it is painted
     into the backdrop as the tally is, just before it, and the scene's key then gains '|b:', the
     number met and the drawing's origin. It stands while the realm is on and the state gives a
     bestiary (useRealm's met). */
  const BOARD = KW.pack.TALLY.box, TALLY_EVERY = 60000;
  const FIG = Object.freeze({ k: 2, top: 15, gap: 4, total: '#c3c9d3', rate: '#9aa1ad' });
  let tallyArt = null, tallyFallen = '', lecternArt = null, lecternFallen = '';
  const DESK = KW.pack.LECTERN.box, BOOKS = KW.pack.LECTERN.books;
  // latest is the figures last given, shown those on the board, last when they changed, null until
  // the first frame after they came on, and t the last frame's time
  const realm = { on: false, shown: null, latest: null, last: null, t: -Infinity, met: null };
  /* The tally's drawing of the prop set name: { art, why }, art { shapes, from } or null with why
     saying why the set gives none. */
  function tallyOf(name) {
    const s = setOf(name);
    if (!s) return { art: null, why: 'the prop set ' + name + ' is not loaded' };
    const v = s.pack.data.props[s.set];
    if (!isObj(v.tally)) return { art: null, why: 'the prop set ' + name + ' gives no tally' };
    const key = s.pack.id + '/' + s.set + '|tally';
    if (!built.has(key)) {
      try {
        const env = placedEnv(s.pack, 'a prop'), p = at(at('props.' + s.set, 'tally'), 'shapes');
        built.set(key, freeze({ from: s.pack.id + '/' + s.set, shapes: freeze(v.tally.shapes.map((t, i) => shape(t, idx(p, i), env))) }));
      } catch (e) { built.set(key, new Error(message(e))); }
    }
    const b = built.get(key);
    return b instanceof Error ? { art: null, why: b.message } : { art: b, why: '' };
  }
  /* The lectern's drawing of the prop set name, as tallyOf gives the tally's: art { stand, books,
     from }, books by the number of creatures met. */
  function lecternOf(name) {
    const s = setOf(name);
    if (!s) return { art: null, why: 'the prop set ' + name + ' is not loaded' };
    const v = s.pack.data.props[s.set];
    if (!isObj(v.lectern)) return { art: null, why: 'the prop set ' + name + ' gives no lectern' };
    const key = s.pack.id + '/' + s.set + '|lectern';
    if (!built.has(key)) {
      try {
        const env = placedEnv(s.pack, 'a prop'), p = at('props.' + s.set, 'lectern'), list = (l, q) => freeze(l.map((t, i) => shape(t, idx(q, i), env)));
        built.set(key, Object.freeze({ from: s.pack.id + '/' + s.set, stand: list(v.lectern.stand, at(p, 'stand')), books: Object.freeze(v.lectern.books.map((l, i) => list(l, idx(at(p, 'books'), i)))) }));
      } catch (e) { built.set(key, new Error(message(e))); }
    }
    const b = built.get(key);
    return b instanceof Error ? { art: null, why: b.message } : { art: b, why: '' };
  }
  /* The figures as the tally shows them now, with the drawing's origin. */
  const shownKey = () => (realm.on && tallyArt ? '|r:' + realm.shown.total + ':' + realm.shown.rate + ':' + tallyArt.from : '');
  /* The lectern's part of the key: how many creatures are met, with the drawing's origin. */
  const deskUp = () => realm.on && realm.met !== null && lecternArt !== null;
  const deskKey = () => (deskUp() ? '|b:' + realm.met + ':' + lecternArt.from : '');
  /* Puts the realm r in use: null, or the realm off, for none; otherwise { total, rate, met }, the two
     figures as the tally writes them (KW.state.tallyCount and state.json's realm.ledger.rate) and how
     many creatures the household has met, or null, or nothing, for a state without a bestiary. The
     first figures show at once and later ones when tallyTick finds them due; a creature more is in
     the book at once. Returns whether what the tally or the lectern shows changed. */
  function useRealm(r) {
    const was = shownKey() + deskKey();
    if (!isObj(r) || r.on === false || typeof r.total !== 'string' || typeof r.rate !== 'string') {
      realm.on = false; realm.shown = realm.latest = realm.last = realm.met = null;
    } else {
      realm.latest = freeze({ total: r.total, rate: r.rate });
      if (!realm.on || (KW.hooks && KW.hooks.frozen)) { realm.shown = realm.latest; realm.last = null; }
      realm.on = true;
      realm.met = Number.isInteger(r.met) && r.met >= 0 ? Math.min(r.met, BOOKS - 1) : null;
    }
    publish();
    return shownKey() + deskKey() !== was;
  }
  /* KW.world.realm: what the tally shows now and how many creatures the lectern's book has, { shown,
     set, met }, met null with no bestiary, or null with the realm off. */
  function publish() { api.realm = realm.on ? freeze({ shown: realm.shown, set: tallyArt ? tallyArt.from : null, met: realm.met }) : null; }
  /* Each frame of a scene with a tally, at the page's time t, in the state s: shows the latest
     figures once they are due. */
  function tallyTick(t, s) {
    if (!realm.on || (KW.hooks && KW.hooks.frozen) || t < realm.t) return;
    realm.t = t;
    if (realm.last === null) realm.last = t;
    if ((s && s.w && s.w.lv >= 3) || t - realm.last < TALLY_EVERY) return;
    if (realm.shown.total === realm.latest.total && realm.shown.rate === realm.latest.rate) return;
    realm.shown = realm.latest; realm.last = t;
    publish();
  }
  /* The board and its figures from the box's top left at (x, y), outside the scene's guard: a tally
     that throws is not drawn again until the world starts. */
  function paintTally(name, x, y) {
    if (!realm.on || !tallyArt || tallyFallen) return;
    const was = cur;
    cur = null;
    try {
      const E = named(0, null), F = D.font, f = realm.shown, mid = s => x + Math.round((BOARD[0] - F.textW(s, FIG.k)) / 2);
      for (const c of tallyArt.shapes) drawShape(c, E, x, y);
      F.text(f.total, mid(f.total), y + FIG.top, FIG.k, FIG.total);
      F.text(f.rate, mid(f.rate), y + FIG.top + F.h * FIG.k + FIG.gap, FIG.k, FIG.rate);
    } catch (e) {
      try { D.alpha(1); } catch (e2) { /* a context that refuses it keeps its own */ }
      const msg = cutTo(message(e), 120), ln = 'knightwatcher: the tally is not drawn: it threw while drawing: ' + msg;
      tallyFallen = msg; api.changes++;
      if (api.status) { api.status.faults.push({ scene: name, reason: 'the tally threw while drawing: ' + msg, step: 'tally' }); api.status.note = ln; }
      say('warn', ln);
    } finally { cur = was; }
  }
  /* Draws the lectern as it stands now into the context in use (KW.draw.setCtx), its box's top left at
     (x, y), and returns whether there is one: for the Bestiary tab's banner. */
  function drawLectern(x, y) {
    if (!deskUp() || lecternFallen) return false;
    paintLectern('', x, y);
    return !lecternFallen;
  }
  /* The lectern from its box's top left at (x, y), outside the scene's guard as the tally is. */
  function paintLectern(name, x, y) {
    if (!deskUp() || lecternFallen) return;
    const was = cur;
    cur = null;
    try {
      const E = named(0, null);
      for (const c of lecternArt.stand) drawShape(c, E, x, y);
      for (const c of lecternArt.books[realm.met]) drawShape(c, E, x, y);
    } catch (e) {
      try { D.alpha(1); } catch (e2) { /* a context that refuses it keeps its own */ }
      const msg = cutTo(message(e), 120), ln = 'knightwatcher: the lectern is not drawn: it threw while drawing: ' + msg;
      lecternFallen = msg; api.changes++;
      if (api.status) { api.status.faults.push({ scene: name, reason: 'the lectern threw while drawing: ' + msg, step: 'lectern' }); api.status.note = ln; }
      say('warn', ln);
    } finally { cur = was; }
  }
  /* Hangs the tally of the compiled scene sc, named name, from its nail, the pack's realm.tally, and
     stands the lectern on its foot, realm.lectern, where the scene gives one. */
  function hangTally(sc, name, where) {
    const x = where.tally.x - BOARD[0] / 2, y = where.tally.y, key = sc.key, paint = sc.paint, layer = sc.paintLayer, n = sc.stillLayers, draw = sc.draw;
    const foot = has(where, 'lectern') ? where.lectern : null, lx = foot ? foot.x - DESK[0] / 2 : 0, ly = foot ? foot.y - DESK[1] : 0;
    const both = () => { if (foot) paintLectern(name, lx, ly); paintTally(name, x, y); };
    sc.tally = freeze([x, y, BOARD[0], BOARD[1]]);
    if (foot) sc.lectern = freeze([lx, ly, DESK[0], DESK[1]]);
    sc.key = s => key(s) + (foot ? deskKey() : '') + shownKey();
    sc.paint = s => { if (paint) paint(s); both(); };
    if (layer) sc.paintLayer = (s, i) => { layer(s, i); if (i === n - 1) both(); };
    sc.draw = (t, s) => { draw(t, s); tallyTick(t, s); };
  }

  const api = KW.world = { MEDIEVAL, PROPS, WORDS, OVERLAY, QUIET_MAX, CAPTION_MAX, compile, compileKind, compileMember, compileWords, compileOverlay, join, quietLine, caption,
    PAGE_QUIET, PAGE_CALM, NOW_WORDS, weatherLine, dayLine, serverLine, rainWords, start, catalogue, swatchOf, useKinds, useWords, useOverlay, useSky, skyFell, drawingOf, tvOf, useKeep, useSeason, seasonsOf, decorPlaces, decorationOf, withoutDecor, upgradeList, upgradeOf, upgradeLine, upgradeDue, upgradeShown, opened, closed, useRealm, tallyOf, lecternOf, priced, trophyOf, trophiesHung, drawLectern, stageFell, HANG,
    status: null, others: null, props: null, tv: null, cast: null, words: null, overlay: null, devices: null, sky: null, keep: null, upgrades: null, realm: null, covered: false, changes: 0 };
})(window.KW);
