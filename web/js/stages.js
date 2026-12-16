/* Knightwatcher: the stages. While the knight acts a condition, the scene may play a stage for it
   (format 1.9, docs/scenes.md): one or more creatures of the pack's cast, each with a way on, a loop
   and a way off, and a part for the pet. world.js compiles them (KW.scenes[name].stages); this keeps
   their clock and draws them, and the engine asks once a frame what plays (step), draws what is
   behind the devices and the figures and then what is in front (draw), and takes the pet's pose
   (pet). docs/page.md, The creatures, says how it plays.

   A stage is pack data alone: a scene drawn from code plays none, and neither does a scene whose
   pack stages nothing for the condition. */
(function (KW) {
  'use strict';
  const D = KW.draw, V = KW.view;
  /* RUN: how long the difference in alpha between where a way off finds a creature and its first key
     takes to run out, in ms, and the difference in place where its way off never moves. HOLD: the
     longest a way off holds its scene. WARN: the level from which what comes next takes the scene at
     once, and RANKS the levels of the state file that reach it. */
  const RUN = 300, HOLD = 3000, WARN = 3, RANKS = { warning: 3, critical: 4 };
  const last = keys => keys[keys.length - 1];

  /* What plays. cur is the stage of the condition acted, or null: { stage, w, n, t0, loop0, lamp,
     turn0, turn, cast }, n the condition's number, t0 and loop0 when its way on and its loop began, lamp
     the light its players with a when are chosen for ('day' or 'night', null until the first frame
     says), turn0 when that light's loop began and turn which turn of it this is; cast is its players, each { p, t0, loop0 }.
     going holds the players on their way off, each { stage, p, left, t0, from, run }: left when it
     left, t0 when its way off would have begun from its first key, and run when the difference in
     place runs out, [from, to] in ms of its way off. petOff is the pet's part on its way off,
     { stage, t0 }. hold is the state a way off holds, { w, stage, scene, from, to }, or null. was is
     the last frame's acting. */
  let cur = null, going = [], petOff = null, hold = null, was = null, still = null;

  const num = w => { const n = KW.hooks && KW.hooks.rats ? KW.hooks.rats : w.fifths; return Number.isInteger(n) && n >= 1 && n <= 5 ? n : 1; };
  const stageOf = (scene, id) => {
    const sc = scene && KW.scenes[scene], g = sc && sc.stages && Object.prototype.hasOwnProperty.call(sc.stages, id) ? sc.stages[id] : null;
    return g && !fallen.has(g.key) ? g : null;
  };
  const fallen = new Set();
  /* Whether the stage g is one no longer given: it threw, or its world's packs were started again or
     are no longer in use. */
  const stale = g => stageOf(g.scene, g.cond) !== g;
  /* The longest way on or off, part, of players, with the pet's. */
  const longest = (players, pet, part) => Math.max(0, pet ? last(pet[part])[0] : 0, ...players.map(p => last(p[part]).ms));

  /* ---- Where a creature is ---------------------------------------------------------------------- */
  const edge = x => (Array.isArray(x) ? (x[0] === 'L' ? V.HL : V.HR) + x[1] : x);
  /* The spot at ms into keys: { x, y, pose, flip, alpha }. The place and the alpha run straight from
     one key to the next, and the pose and the flip hold; a pose of two goes by turns, or with stay
     shows its first. */
  function at(keys, ms, stay) {
    let i = 0;
    while (i + 1 < keys.length && keys[i + 1].ms <= ms) i++;
    const k = keys[i], n = keys[i + 1], q = n ? (ms - k.ms) / (n.ms - k.ms) : 0, x = edge(k.x);
    return { x: n ? x + (edge(n.x) - x) * q : x, y: n ? k.y + (n.y - k.y) * q : k.y, flip: k.flip, alpha: n ? k.alpha + (n.alpha - k.alpha) * q : k.alpha,
      pose: k.pose.length === 3 && !stay ? k.pose[Math.floor(ms / k.pose[2]) % 2] : k.pose[0] };
  }
  /* The pet's pose at ms into its keys; a pose of two goes by turns. */
  function poseAt(keys, ms) {
    let p = keys[0][1];
    for (const k of keys) if (k[0] <= ms) p = k[1];
    return Array.isArray(p) ? p[Math.floor(ms / p[2]) % 2] : p;
  }
  /* The player p at ms into its phase, with its bob on the loop, which began up ms ago. */
  function spot(p, phase, ms, stay, up) {
    if (phase !== 'loop') return at(p[phase], ms, stay);
    const k = at(p.loop.keys, ms % p.loop.period, stay);
    if (p.bob && !stay) k.y += Math.sin((up === undefined ? ms : up) / p.bob[1] * 2 * Math.PI) * p.bob[0];
    return k;
  }
  const lit = p => !p.when || p.when === (cur.lamp || 'night');
  /* Where a player of cur stands at t: its way on, waiting at its last key until its loop begins,
     and then its loop, which for a player with a when began with the light it is chosen for. */
  function castAt(c, t) {
    if (t < c.loop0) return spot(c.p, 'on', Math.max(0, t - c.t0));
    return spot(c.p, 'loop', t - (c.p.when ? Math.max(c.loop0, cur.turn0) : c.loop0), false, t - c.loop0);
  }
  /* When a way off first moves and stops again, [from, to] in ms: the creature stands still until
     from. null for one that never moves. */
  function moving(keys) {
    const moves = i => i + 1 < keys.length && (edge(keys[i].x) !== edge(keys[i + 1].x) || keys[i].y !== keys[i + 1].y);
    let i = 0;
    while (i + 1 < keys.length && !moves(i)) i++;
    if (!moves(i)) return null;
    let j = i + 1;
    while (moves(j)) j++;
    return [keys[i].ms, keys[j].ms];
  }
  /* A player on its way off at t. The difference in place from where the stage had it holds while its
     way off stands still and runs out while it moves, so nothing slides with its feet planted: along
     each axis in step with the way it goes there, from where it was to where the moving ends, so that
     it turns neither back nor past its own path, and evenly where the way off keeps to one x or y. The
     difference in alpha runs out from the moment it left. */
  function goingAt(g, t) {
    const ms = t - g.t0, k = at(g.p.off, ms), [a, b] = g.run, left = (n, of) => Math.max(0, Math.min(1, 1 - n / of));
    if (ms < b) {
      const q = left(ms - a, b - a), o = at(g.p.off, a), e = at(g.p.off, b);
      for (const c of ['x', 'y']) k[c] = ms <= a || o[c] === e[c] ? k[c] + g.from[c] * q : e[c] + (k[c] - e[c]) * (o[c] + g.from[c] - e[c]) / (o[c] - e[c]);
    }
    k.alpha = Math.max(0, Math.min(1, k.alpha + g.from.alpha * left(t - g.left, RUN)));
    return k;
  }

  /* ---- The changes -------------------------------------------------------------------------------- */
  function start(stage, w, t, on) {
    const n = num(w), players = stage.players.filter(p => p.min <= n), loop0 = on ? t + longest(players, stage.pet, 'on') : t;
    cur = { stage, w, n, t0: t, loop0, lamp: null, turn0: loop0, turn: 0, cast: players.map(p => ({ p, t0: t, loop0 })) };
    // a stage that comes back while it was going plays its way on alone
    going = going.filter(g => g.stage !== stage);
    if (petOff && petOff.stage === stage) petOff = null;
  }
  /* The player c of cur begins its way off at t, skip ms into it. */
  function leave(c, t, skip) {
    const k = castAt(c, t), o = at(c.p.off, skip);
    going.push({ stage: cur.stage, p: c.p, left: t, t0: t - skip, run: moving(c.p.off) || [skip, skip + RUN], from: { x: k.x - o.x, y: k.y - o.y, alpha: k.alpha - o.alpha } });
  }
  /* The earliest moment any of players moves in its way off, 0 when none does. */
  const firstMove = players => { const m = players.map(p => moving(p.off)).filter(Boolean).map(r => r[0]); return m.length ? Math.min(...m) : 0; };
  /* Every player of cur, and the pet's part, begin their way off at t; returns how long that takes.
     With at once, when another condition takes the scene and what the stage stood by has gone, and for
     a stage still on its way on, whose creatures may be in the air, they do not stand still first: all
     begin at the earliest moment any of them moves, so that a pair stays in step. */
  function leaveAll(t, atOnce) {
    const st = cur.stage, up = cur.cast.filter(c => lit(c.p)), players = up.map(c => c.p), skip = atOnce || t < cur.loop0 ? firstMove(players) : 0;
    for (const c of up) leave(c, t, skip);
    if (st.pet) petOff = { stage: st, t0: t };
    cur = null;
    return Math.max(longest(players, null, 'off') - skip, longest([], st.pet, 'off'));
  }
  /* Those on their way off at t that still stand go now, the pair of them in step, as leaveAll's at
     once has it: the scene they were held in has gone to another condition. */
  function hurry(t) {
    const d = going.length ? Math.min(...going.map(g => g.run[0] - (t - g.t0))) : 0;
    if (d > 0) for (const g of going) g.t0 -= d;
  }
  /* The condition's number went from cur's to n at t: a player more comes on by itself, and keeps a
     loop of its own; a player fewer goes. */
  function count(n, t) {
    if (n === cur.n) return;
    const st = cur.stage;
    for (const c of cur.cast.slice()) if (c.p.min > n) { if (lit(c.p)) leave(c, t, t < c.loop0 ? firstMove([c.p]) : 0); cur.cast.splice(cur.cast.indexOf(c), 1); }
    for (const p of st.players) if (p.min <= n && !cur.cast.some(c => c.p === p)) {
      going = going.filter(g => g.p !== p);
      cur.cast.push({ p, t0: t, loop0: t + last(p.on).ms });
    }
    cur.cast.sort((a, b) => st.players.indexOf(a.p) - st.players.indexOf(b.p));
    cur.n = n;
  }
  function clear() { cur = null; going = []; petOff = null; hold = null; }

  /* Once a frame, before the engine chooses the scene: the state w to act at t, the ids of every
     condition up (acting, KW.state.map's, or none from a caller that does not say), and the scene w
     plays in. o: { frozen, still }, still whether the browser asks for less motion. Returns the state
     a way off holds in place of w, { w, scene }, or null.

     With time frozen, or the moment held by the address's cp=, and for less motion, the stage is
     shown at one moment: its loop's start, or cp='s. */
  function step(t, w, acting, scene, o) {
    const ids = Array.isArray(acting) ? acting : w.id && w.id !== 'idle' ? [w.id] : [], before = was, held = KW.hooks && KW.hooks.stage;
    was = ids;
    const stage = stageOf(scene, w.id);
    if (o.frozen || held || o.still) {
      clear();
      still = stage ? { stage, w, phase: held ? held.phase : 'loop', ms: held ? held.ms : 0, n: num(w), lamp: 'night', stay: !held && o.still && !o.frozen } : null;
      return null;
    }
    still = null;
    const known = !before || before.includes(w.id), gone = id => !ids.includes(id);
    // a stage, a way off, a pet's part and a hold of a pack or a world no longer in use are dropped,
    // and the stage given now starts in its loop
    if (cur && stale(cur.stage)) cur = null;
    going = going.filter(g => !stale(g.stage));
    if (petOff && stale(petOff.stage)) petOff = null;
    if (hold && stale(hold.stage)) hold = null;
    // what may take its time: nothing, or a state below a warning that was up already. The level is
    // the higher of the condition's own and the file's, which is the headline's colour
    const rank = Math.max(w.lv, Object.prototype.hasOwnProperty.call(RANKS, w.level) ? RANKS[w.level] : 0), calm = w.id === 'idle' || (rank < WARN && known);
    if (hold) {
      if (calm && t < hold.to) return { w: hold.w, scene: hold.scene };
      if (t >= hold.to || scene !== hold.scene) { going = []; petOff = null; }
      else hurry(t);
      hold = null;
    }
    if (cur && (cur.stage.cond !== w.id || cur.stage.scene !== scene)) {
      const st = cur.stage, old = cur.w;
      if (gone(st.cond) && calm) {
        const ms = Math.min(HOLD, leaveAll(t));
        if (ms > 0) { hold = { w: old, stage: st, scene: st.scene, from: t, to: t + ms }; return { w: old, scene: st.scene }; }
        clear();
      } else if (st.scene === scene) leaveAll(t, true);
      else clear();
    }
    if (going.length && going[0].stage.scene !== scene) { going = []; petOff = null; }
    if (stage && !cur) start(stage, w, t, !known);
    if (cur) {
      cur.w = w;
      count(num(w), t);
    }
    going = going.filter(g => t - g.t0 < last(g.p.off).ms);
    if (petOff && t - petOff.t0 >= last(petOff.stage.pet.off)[0]) petOff = null;
    return null;
  }
  /* The phase of the day in the frame, which chooses between the players of a stage with a when: at
     its start, and then at the start of each turn of their loop, so that none changes part way. Dawn
     and dusk are night. */
  function light(t, phase) {
    const now = phase === 'day' ? 'day' : 'night';
    if (still) still.lamp = now;
    if (!cur) return;
    if (cur.lamp === null) { cur.lamp = now; return; }
    if (t < cur.loop0) return;
    const by = cur.stage.players.filter(p => p.when), p = by.find(q => q.when === cur.lamp) || by[0];
    if (!p) return;
    const turn = Math.floor((t - cur.turn0) / p.loop.period);
    if (turn === cur.turn) return;
    cur.turn = turn;
    if (cur.lamp !== now) { cur.turn0 += turn * p.loop.period; cur.turn = 0; cur.lamp = now; }
  }

  /* ---- The drawing --------------------------------------------------------------------------------- */
  /* Who is drawn at t, bottom up, as { p, k }: those on their way off under those that play. */
  function cast(t) {
    if (still) {
      const S = still;
      return S.stage.players.filter(p => p.min <= S.n && (!p.when || p.when === S.lamp)).map(p => ({ stage: S.stage, p, k: spot(p, S.phase, S.ms, S.stay) }));
    }
    const out = going.filter(g => t - g.t0 < last(g.p.off).ms).map(g => ({ stage: g.stage, p: g.p, k: goingAt(g, t) }));
    if (cur) for (const c of cur.cast) if (lit(c.p)) out.push({ stage: cur.stage, p: c.p, k: castAt(c, t) });
    return out;
  }
  /* One creature: its glow, and its pose at whole pixels, cut off below what it stands behind. */
  function blit(p, k) {
    const C = p.creature, cv = C.pose(k.pose), x = Math.round(k.x), y = Math.round(k.y), ctx = D.getCtx();
    if (p.glow) D.glow(x + p.glow.dx, y + p.glow.dy, p.glow.r, p.glow.c, p.glow.a * k.alpha);
    ctx.save();
    try {
      if (p.behind) { ctx.beginPath(); for (const [x0, x1, y0] of p.behind) ctx.rect(x0, V.HT, x1 - x0, y0 - V.HT); ctx.clip(); }
      ctx.globalAlpha = k.alpha; ctx.translate(x, y); if (k.flip) ctx.scale(-1, 1);
      ctx.drawImage(cv, -C.anchor[0], -C.anchor[1]);
    } finally { ctx.restore(); }
  }
  /* Draws the players behind the devices and the figures, or with front those before the shadows'
     layer and under the figures. A stage that throws is not played again (KW.world.stageFell). */
  function draw(t, front) {
    for (const { stage, p, k } of cast(t)) {
      if (p.front !== !!front || k.alpha <= 0 || fallen.has(stage.key)) continue;
      try { blit(p, k); } catch (e) {
        fallen.add(stage.key);
        if (KW.world && KW.world.stageFell) KW.world.stageFell(stage, e);
      }
    }
  }
  /* The pet's place a, { pose, x, y, face }, with its part's pose while it is at rest, or a as it was. */
  function pet(a, t) {
    if (!a || a.pose !== 'rest') return a;
    let part = null, phase = 'loop', ms = 0;
    if (still) { part = still.stage.pet; phase = still.phase; ms = still.ms; }
    else if (cur && cur.stage.pet) { part = cur.stage.pet; if (t < cur.loop0) { phase = 'on'; ms = t - cur.t0; } else ms = t - cur.loop0; }
    else if (petOff) { part = petOff.stage.pet; phase = 'off'; ms = t - petOff.t0; }
    if (!part) return a;
    return Object.assign({}, a, { pose: phase === 'loop' ? poseAt(part.loop.keys, ms % part.loop.period) : poseAt(part[phase], ms) });
  }

  KW.stages = {
    RUN, HOLD, step, light, draw, pet, cast, at,
    /* Whether a stage that plays in the scene, or is on its way off there, puts the television away. */
    tvAway(scene) { return [still && still.stage, cur && cur.stage].concat(going.map(g => g.stage)).some(g => g && g.scene === scene && !g.tv); },
    /* How much of the held condition is left at t: 1 while nothing goes, then down to 0 over a way off
       that holds its scene. */
    fade(t) { return hold ? Math.max(0, Math.min(1, (hold.to - t) / (hold.to - hold.from))) : 1; },
    /* Forgets what plays, so that the next state starts as a page just loaded does. */
    reset() { clear(); was = null; still = null; },
    /* What plays: { cond, scene, phase, players, going }, phase 'on', 'loop' or 'off', and null for
       nothing. For the tests. */
    state(t) {
      if (still) return { cond: still.stage.cond, scene: still.stage.scene, phase: still.phase, players: cast(t).map(c => c.p.who), going: 0 };
      const g = cur ? cur.stage : going.length ? going[0].stage : hold ? { cond: hold.w.id, scene: hold.scene } : null;
      return g ? { cond: g.cond, scene: g.scene, phase: !cur ? 'off' : t < cur.loop0 ? 'on' : 'loop', players: cur ? cur.cast.filter(c => lit(c.p)).map(c => c.p.who) : [], going: going.length } : null;
    }
  };
})(window.KW);
