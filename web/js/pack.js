/* Knightwatcher: packs (docs/packs.md). read() checks the text of a pack file whole and either
   returns the pack, ready to draw from, or refuses it with the step and the field at fault.
   resolve() turns a look into lists of flat records, and draw() walks a list, calling the
   primitives of draw.js. A pack is data only: the compiler builds records and never makes code
   out of what a pack says. Nothing here touches the page, so the file loads under Node for the
   tests in tests/web/. */
(function (KW) {
  'use strict';

  /* ---- The format's constants -------------------------------------------------------------- */

  /* The newest format this library reads. It reads [1, 0] to [1, 11]: 1.1 adds the world sections
     (docs/worlds.md, Format 1.1), which are checked and kept as data; the scene compiler, world.js,
     draws from them. 1.2 adds the fields of a weapon that fires, on a main item, and of a foe that
     fires (docs/packs.md, Weapons that fire). 1.3 adds a scene's quench and bellows, and the named
     value pump the bellows give its moving and over layers (docs/worlds.md, Format 1.3). 1.4 adds a
     scene's television, the round act quench, a prop set's television, the taller ground class box
     and streaming as a condition of the quiet scene of the moment (docs/worlds.md, Format 1.4). 1.5
     adds the sky sets, a preset's sky, a scene's sky, light and ground, the sky mark and the
     predicates dawn, dusk and fair (docs/worlds.md, Format 1.5). 1.6 anchors a scene's decor places
     at a hang place's nail or another place's foot, holds a decoration to its box with its moving
     shapes last so that it can be drawn there, keeps room in each scene's counts for its places,
     and adds a preset's keep: the decorations a household owns from the start, and where they go
     (docs/packs.md, Decorations). 1.7 gives a decoration a price, a word set its currency, a scene
     its counting corner (where the ledger and the coffer stand) and a prop set the two drawings,
     and keeps room in each scene's counts for the corner (docs/packs.md, The realm). 1.8 takes the
     corner and its two drawings out and gives a scene a tally, the board with the purse on it that
     hangs in its still layers, and a prop set the tally's drawing (docs/scenes.md, The tally). 1.9
     adds the cast role creature (docs/cast.md), a scene's stages, where creatures play while a
     condition is acted, a trophy, the decoration with a milestone that goes in a trophy place, and
     the lectern beside the tally (docs/scenes.md). stages.js plays the stages, and world.js hangs
     the trophies and draws the lectern. 1.10 adds the seasons: a lent decoration, which is never sold,
     owned or earned and goes only where a season puts it; a lent decor place, which takes lent
     decorations alone, and its still mark; and a preset's seasons, the layout of each season's items
     (docs/packs.md, Lent decorations in format 1.10). 1.11 adds the upgrades: a pack's section of what
     is for sale to change a scene, and the predicate own:<upgrade>, which lets a layer of a scene wait
     on one being owned (docs/packs.md, Upgrades in format 1.11). Which are owned is the page's to say:
     nothing here evaluates a predicate. */
  const FORMAT = Object.freeze([1, 11]);
  /* Signed ahead of the pack's canonical form, so that a signature made for anything else cannot
     pass as a pack's. */
  const PREFIX = 'knightwatcher pack v1\n';
  /* The pack whose builds and defaults every look falls back on. */
  const BASE_ID = 'kw.base';
  const LIMITS = Object.freeze({
    text: 1024 * 1024, depth: 12, packs: 32, items: 256, parts: 16, partShapes: 128, itemShapes: 400,
    polyPoints: 16, pixSide: 64, pixShape: 4096, pixPack: 160000, pixKeys: 24, sets: 16, setEntries: 32,
    swatches: 32, bands: 8, builds: 4, decorations: 64, lentDecorations: 48, decorShapes: 64, groups: 8, tracks: 16, keys: 32,
    restShapes: 64, box: 240, lookShapes: 1200, itemCost: 8000, lookCost: 40000, decorCost: 8000, lentCost: 3000, seasons: 16,
    upgrades: 16, reason: 300, quote: 40 });
  /* Format 1.6's limits on a decoration and a preset's keep: the moving part of a decoration, its
     shapes and its cost in fills, which is what it adds to each frame; the decor places of a scene;
     and the scenes a keep's layout may name, which a season's layout of 1.10 may name too. From 1.10
     lent is the most lent places a scene may have, within its places. Each decor place of a scene
     reserves room for the largest decoration the format allows: still, LIMITS.decorShapes shapes and
     LIMITS.decorCost fills painted into the backdrop, and in each frame, the largest moving part. */
  const DECOR_LIMITS = Object.freeze({ movingShapes: 16, movingCost: 400, places: 16, keepScenes: 32, lent: 4 });
  const DECOR_RESERVE = Object.freeze({ still: Object.freeze({ n: LIMITS.decorShapes, cost: LIMITS.decorCost }),
    frame: Object.freeze({ n: DECOR_LIMITS.movingShapes, cost: DECOR_LIMITS.movingCost }) });
  /* Format 1.10's lent place keeps room for the largest lent decoration instead: LIMITS.decorShapes
     shapes and LIMITS.lentCost fills in the backdrop, and in each frame the largest moving part,
     unless the place is still, when it keeps nothing in a frame. */
  const LENT_RESERVE = Object.freeze({ still: Object.freeze({ n: LIMITS.decorShapes, cost: LIMITS.lentCost }), frame: DECOR_RESERVE.frame });
  /* Format 1.7's realm: a decoration's price, whole crowns from 1 to 999,999 (the json step takes
     no number of a million or more); the currency's two
     words, each 1 to 16 characters; and, for a pack of 1.7 alone, the boxes of the ledger and the
     coffer, w by h, each standing on its foot, the bottom middle, as a floor place does; their
     drawings in a prop set, at most so many shapes and fills; and what a scene with a counting corner
     keeps room for in its counts. The page reads them and draws neither. */
  const REALM = Object.freeze({
    price: Object.freeze([1, 999999]), currency: 16,
    box: Object.freeze({ ledger: Object.freeze([128, 60]), coffer: Object.freeze([54, 40]) }),
    drawing: Object.freeze({ ledger: Object.freeze({ shapes: 32, cost: 8000 }), coffer: Object.freeze({ shapes: 32, cost: 3000 }) }),
    reserve: Object.freeze({ still: Object.freeze({ n: 192, cost: 13300 }), frame: Object.freeze({ n: 8, cost: 200 }) })
  });
  /* Format 1.8's tally: its box, fixed by the engine, w by h, hanging from its nail, the box's top
     middle, as a hang place does; its drawing in a prop set, at most so many shapes and fills,
     painted once into the backdrop; and what a scene with a tally keeps room for in the counts of its
     still layers: the drawing, and the two figures the engine writes on it, at most 132 runs of
     pixels, a shape and a fill each. Nothing of it is drawn in a frame. */
  const TALLY = Object.freeze({ box: Object.freeze([84, 54]), drawing: Object.freeze({ shapes: 32, cost: 5000 }),
    reserve: Object.freeze({ still: Object.freeze({ n: 164, cost: 5132 }) }) });
  /* Format 1.9's lectern: its box, fixed by the engine, w by h, standing on its foot, the box's bottom
     middle, as a floor place does; how many drawings of its book a prop set gives, one for each
     number of creatures met, 0 to 6; the most shapes and fills the stand and any one book may take
     together; and what a scene with a lectern keeps room for in its still layers. */
  const LECTERN = Object.freeze({ box: Object.freeze([54, 100]), books: 7, drawing: Object.freeze({ shapes: 64, cost: 2000 }),
    reserve: Object.freeze({ still: Object.freeze({ n: 64, cost: 2000 }) }) });
  /* Format 1.9's milestones, each of which a pack may give one trophy: the collector's own list
     (collector/realm/bestiary.py), in its order. */
  const MILESTONES = Object.freeze(['goblin.1', 'stream.1', 'rats.1', 'ghost.1', 'troll.1', 'crow.1', 'goblin.100', 'flies.1m', 'crates.1000',
    'backups.500', 'backups.year', 'watch.100', 'calm.month']);
  /* The most trophy places a pack may have, all in one scene. */
  const TROPHY_PLACES = 6;
  /* The seasons the page lays, a preset's layout for each (format 1.10): the collector's own list
     (collector/seasons.py), in its order. It is no rule of the format, which takes a layout under any
     id of SEASON_ID; one not listed here is checked, kept and never laid. When a season is on is the
     collector's alone. */
  const SEASONS = Object.freeze(['midwinter', 'halloween', 'anniversary', 'household', 'valentine', 'stpatrick', 'blossom',
    'pride', 'solstice', 'harvest', 'bonfire']);
  /* Format 1.11's upgrade: view, the part of its scene the Shop shows, [x, y, w, h] on the grid, w
     from 144 to 900 and w to h as 3 to 2. LIMITS.upgrades is the most a pack may have. */
  const UPGRADE_VIEW = Object.freeze({ w: Object.freeze([144, 900]), ratio: Object.freeze([3, 2]) });
  /* The farthest apart two anchors of one frame may lie, which the cost of a shape spanning two
     anchors assumes. The rig in knight.js keeps them within 273 of each other in every pose. */
  const ANCHOR_SPAN = 400;
  const STEPS = Object.freeze(['size', 'json', 'envelope', 'signature', 'format', 'fields', 'references', 'rules', 'counts', 'compile']);

  const SLOTS = Object.freeze(['back', 'legs', 'boots', 'torso', 'head', 'hair', 'plume', 'helmet', 'pauldrons', 'arms', 'gauntlets', 'main', 'off', 'companion']);
  /* The slots a look chooses an item for, in drawing order. The head comes from the build. */
  const LOOK_SLOTS = Object.freeze(['back', 'legs', 'boots', 'torso', 'hair', 'plume', 'helmet', 'pauldrons', 'arms', 'gauntlets', 'main', 'off']);
  const DEFAULT_SLOTS = Object.freeze(['legs', 'boots', 'torso', 'hair', 'plume', 'helmet', 'pauldrons', 'arms', 'gauntlets', 'main']);

  /* The anchors the engine fills each frame. The anchors array holds x and y of each in this order,
     then the weapon frame's direction: sin(a) at FRAME_SX and -cos(a) at FRAME_SY. The plume's
     anchor is not here: the compiler folds the helmet's mount into the plume's offsets. */
  const ANCHORS = Object.freeze(['root', 'footL', 'footR', 'hipL', 'hipR', 'hem', 'belt', 'neck', 'shoulderL', 'shoulderR', 'head', 'handL', 'handR', 'main', 'off', 'rest']);
  const ANCHOR = Object.freeze(ANCHORS.reduce((o, n, i) => { o[n] = i; return o; }, {}));
  const FRAME_SX = ANCHORS.length * 2, FRAME_SY = FRAME_SX + 1, MAIN = ANCHOR.main;
  /* After the frame's direction, the flip: 1 while a weapon that fires is aimed to the left, which
     turns its drawing over its frame's line (a framed point's p is drawn as -p), so that a stock, a
     lever or a sight stays on the same side of the weapon whichever way it aims. 0 for everything
     else, which draws as it always has. */
  const FRAME_FL = FRAME_SY + 1;
  const SIDED = { foot: ['footL', 'footR'], hip: ['hipL', 'hipR'], shoulder: ['shoulderL', 'shoulderR'], hand: ['handL', 'handR'] };
  const BODY = ['root', 'footL', 'footR', 'hipL', 'hipR', 'hem', 'belt', 'neck', 'shoulderL', 'shoulderR', 'head', 'handL', 'handR'];
  const SLOT_AT = {
    back: BODY.concat(['foot', 'hip', 'shoulder', 'hand']), legs: ['hipL', 'hipR', 'hip'], boots: ['footL', 'footR', 'foot'],
    torso: ['neck', 'belt', 'hem'], head: ['head'], hair: ['head'], helmet: ['head'], plume: ['plume'],
    pauldrons: ['shoulderL', 'shoulderR', 'shoulder'], arms: ['shoulder', 'hand'], gauntlets: ['hand'], main: ['main'], off: ['off'],
    // not a slot: a weapon's stowed view (format 1.2) hangs on the neck, slung, or on a hip, holstered
    stowed: ['neck', 'hipL', 'hipR', 'hip'] };

  /* The named values. VALUES are those the engine sets each frame, in the order of the values
     array. The build's differences are folded into constants when a look is compiled. */
  const VALUES = Object.freeze(['drop', 'bloat', 'stepL', 'stepR', 'sway']);
  const VALUE = Object.freeze(VALUES.reduce((o, n, i) => { o[n] = i; return o; }, {}));
  /* name, the present knight's value, lowest, highest */
  const MEASURES = Object.freeze([['shoulder', 54, 40, 70], ['chest', 46, 32, 64], ['waist', 46, 28, 64], ['hip', 46, 32, 64],
    ['stance', 24, 16, 34], ['leg', 74, 60, 100], ['height', 132, 110, 160], ['head', 51, 42, 60]].map(Object.freeze));
  const DIFFS = MEASURES.map(m => 'd' + m[0][0].toUpperCase() + m[0].slice(1));
  /* The torso: a build's height less its leg, the shoulder line above the hip line, lowest and
     highest. The two measurements have ranges of their own, which alone would allow a torso from 10
     to 100; this keeps every build a plausible shape (the present knight's is 58). */
  const TORSO = Object.freeze([46, 74]);
  /* The range of every named value. The engine clamps drop and bloat into theirs when it fills the
     values array; the rest cannot leave theirs. Every scalar is checked over these ranges. */
  const RANGE = { drop: [0, 40], bloat: [0, 60], stepL: [0, 1], stepR: [0, 1], step: [0, 1], sway: [-4, 4] };
  MEASURES.forEach((m, i) => { RANGE[DIFFS[i]] = [m[2] - m[1], m[3] - m[1]]; });
  freeze(RANGE);

  /* The base palette: a frozen copy of KW.draw.C and its band lists, written into format 1. */
  const C = { k: '#1a1524', w: '#ffffff', s0: '#f6f9fc', s1: '#d8e0ea', s2: '#aab6c6', s3: '#7d899b', s4: '#525c6e',
    r0: '#ff8676', r1: '#ff4a3d', r2: '#cc352c', r3: '#8f231d', f0: '#ffe3c4', f1: '#f6cda4', f2: '#e2ad82',
    b0: '#6f9eff', b1: '#3f74e0', b2: '#2f59b6', b3: '#213f86', g0: '#ffe28a', g1: '#ffb000', g2: '#c98600', g3: '#8f5c00',
    n0: '#b98045', n1: '#96622f', n2: '#70461f', n3: '#4c2e12' };
  const BASE = freeze(Object.assign({}, C, {
    steel: [[0.12, C.s0], [0.58, C.s1], [0.84, C.s2], [1, C.s3]], steel2: [[0.14, C.s1], [0.6, C.s2], [1, C.s3]],
    steel3: [[0.2, C.s2], [0.7, C.s3], [1, C.s4]], gold: [[0.3, C.g0], [0.75, C.g1], [1, C.g2]],
    leather: [[0.2, C.n0], [0.65, C.n1], [1, C.n2]] }));
  /* The four sets the user picks swatches for, and what kind each entry is. */
  const USER_SETS = { skin: { face: 'bands', sick: 'bands', hot: 'bands', cheek: 'colour', puff: 'colour' },
    hair: { 0: 'colour', 1: 'colour', 2: 'colour', brow: 'colour' }, tabard: { 0: 'colour', 1: 'colour', 2: 'colour', 3: 'colour' },
    plume: { 0: 'colour', 1: 'colour', 2: 'colour', 3: 'colour' } };

  /* The public keys packs are signed with, by kid: 32 bytes each. A Uint8Array cannot be frozen, so
     each read decodes a fresh copy that nothing can have changed. */
  const KEYS = Object.freeze({ get kw1() { return base64('L6J33tuj/6eKJTc+T6hHVATAS0m1bJnsgdOSgYYtxf4='); } });

  /* The kinds of decor place. From format 1.10 a place of any of these may be lent, which is a mark
     on the place and not a kind of its own. */
  const FITS = ['hang', 'surface', 'floor'];
  /* Format 1.9 adds the trophy place, which a decoration with a milestone alone fits, and which is
     never lent. */
  const FITS_19 = FITS.concat(['trophy']);
  /* Whether a place of this kind is given by its nail, the top middle of its box, and what goes in it
     hangs from there; any other is given by its foot, the bottom middle. */
  const hangs = kind => kind === 'hang' || kind === 'trophy';
  const KINDS = ['rect', 'ell', 'rrect', 'poly', 'strip', 'pix'];
  const CHANNELS = ['dx', 'dy', 'scale', 'alpha', 'show'];
  const EASES = ['step', 'linear', 'smooth'];
  const PROVIDES = ['builds', 'items', 'palettes', 'swatches', 'decorations'];
  const FORBIDDEN = ['__proto__', 'constructor', 'prototype'];

  const PACK_ID = /^[a-z][a-z0-9-]{1,31}(\.[a-z0-9-]{1,31}){0,3}$/;
  const LOCAL_ID = /^[a-z][a-z0-9.-]{0,47}$/;
  const SET_NAME = /^[a-z][a-z0-9-]{0,31}$/;
  const ENTRY_NAME = /^[a-z0-9][a-z0-9-]{0,31}$/;
  /* A season's id, a key of a preset's seasons (format 1.10). */
  const SEASON_ID = /^[a-z]{1,24}$/;
  const VERSION = /^(0|[1-9][0-9]{0,2})\.(0|[1-9][0-9]{0,2})\.(0|[1-9][0-9]{0,2})$/;
  const KID = /^[a-z0-9][a-z0-9.-]{0,31}$/;
  const HEX = /^#[0-9a-f]{6}$/;
  const REF = /^@([a-z][a-z0-9-]{0,31})\.([a-z0-9][a-z0-9-]{0,31})$/;
  const PAL = /^([a-z][a-z0-9-]{0,31})\.([a-z0-9][a-z0-9-]{0,31})$/;
  const TERM_NAME = /^[A-Za-z][A-Za-z0-9]{0,15}$/;
  const ANCHOR_NAME = /^[A-Za-z]{1,16}$/;
  const PLAIN_KEY = /^[A-Za-z_][A-Za-z0-9_]*$/;
  const CONTROL = /[\u0000-\u001f\u007f-\u009f\u2028\u2029]/;
  const LONE = /[\ud800-\udfff]/u;

  /* ---- Small helpers -------------------------------------------------------------------------- */

  function freeze(v) {
    if (v !== null && typeof v === 'object' && !Object.isFrozen(v)) { Object.freeze(v); for (const k of Object.keys(v)) freeze(v[k]); }
    return v;
  }
  const isObj = v => v !== null && typeof v === 'object' && !Array.isArray(v);
  const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  /* Text from a pack that goes into a reason is cut to LIMITS.quote characters, and a reason to
     LIMITS.reason, each ending in three full stops when cut. */
  const cut = (s, n) => (s.length > n ? s.slice(0, n - 3) + '...' : s);
  const quote = s => '"' + cut(String(s), LIMITS.quote) + '"';
  function key(path, k) {
    const seg = PLAIN_KEY.test(k) && k.length <= LIMITS.quote ? k : '["' + cut(JSON.stringify(k).slice(1, -1), LIMITS.quote) + '"]';
    return !path ? seg : seg[0] === '[' ? path + seg : path + '.' + seg;
  }
  const idx = (path, i) => path + '[' + i + ']';

  /* A refusal. read() catches it and turns it into { ok: false, step, reason }. */
  function Reject(step, reason) { this.step = step; this.reason = cut(reason, LIMITS.reason); }
  let step = '';
  function fail(path, msg) { throw new Reject(step, path ? path + ': ' + msg : msg); }

  /* ---- Bytes: UTF-8, base64 ------------------------------------------------------------------- */

  function utf8Length(s) {
    let n = 0;
    for (let i = 0; i < s.length; i++) {
      const c = s.charCodeAt(i);
      if (c < 0x80) n += 1; else if (c < 0x800) n += 2;
      else if (c >= 0xd800 && c <= 0xdbff && i + 1 < s.length && (s.charCodeAt(i + 1) & 0xfc00) === 0xdc00) { n += 4; i++; } else n += 3;
    }
    return n;
  }
  function utf8(s) {
    const out = new Uint8Array(utf8Length(s));
    let o = 0;
    for (let i = 0; i < s.length; i++) {
      let c = s.charCodeAt(i);
      if (c >= 0xd800 && c <= 0xdbff && i + 1 < s.length && (s.charCodeAt(i + 1) & 0xfc00) === 0xdc00) { c = 0x10000 + ((c - 0xd800) << 10) + (s.charCodeAt(++i) - 0xdc00); }
      else if (c >= 0xd800 && c <= 0xdfff) c = 0xfffd;
      if (c < 0x80) out[o++] = c;
      else if (c < 0x800) { out[o++] = 0xc0 | (c >> 6); out[o++] = 0x80 | (c & 63); }
      else if (c < 0x10000) { out[o++] = 0xe0 | (c >> 12); out[o++] = 0x80 | ((c >> 6) & 63); out[o++] = 0x80 | (c & 63); }
      else { out[o++] = 0xf0 | (c >> 18); out[o++] = 0x80 | ((c >> 12) & 63); out[o++] = 0x80 | ((c >> 6) & 63); out[o++] = 0x80 | (c & 63); }
    }
    return out;
  }
  const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  const B64_FORM = /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/;
  /* Strict base64: padded, and with the unused bits of the last character zero, so each byte
     string has one spelling. Returns null for anything else. */
  function base64(s) {
    if (typeof s !== 'string' || !B64_FORM.test(s)) return null;
    const pad = s.endsWith('==') ? 2 : s.endsWith('=') ? 1 : 0, body = s.slice(0, s.length - pad);
    const last = body.length ? B64.indexOf(body[body.length - 1]) : 0;
    if ((pad === 2 && (last & 15)) || (pad === 1 && (last & 3))) return null;
    const out = new Uint8Array((s.length / 4) * 3 - pad);
    let bits = 0, n = 0, o = 0;
    for (let i = 0; i < body.length; i++) {
      bits = (bits << 6) | B64.indexOf(body[i]); n += 6;
      if (n >= 8) { n -= 8; out[o++] = (bits >> n) & 255; }
    }
    return out;
  }

  /* ---- The canonical form, and what is signed ------------------------------------------------ */

  /* RFC 8785 for the values a pack can hold: no whitespace, object keys sorted by UTF-16 code
     units at every level, strings and numbers written as JSON.stringify writes them. Throws a
     TypeError on anything JSON cannot hold. */
  function canonical(v) {
    if (v === null) return 'null';
    switch (typeof v) {
      case 'boolean': return v ? 'true' : 'false';
      case 'number': if (!Number.isFinite(v)) throw new TypeError('canonical: a number must be finite'); return JSON.stringify(v);
      case 'string': return JSON.stringify(v);
      case 'object': {
        if (Array.isArray(v)) { let s = '['; for (let i = 0; i < v.length; i++) s += (i ? ',' : '') + canonical(v[i]); return s + ']'; }
        const pr = Object.getPrototypeOf(v);
        if (pr !== null && Object.getPrototypeOf(pr) !== null) throw new TypeError('canonical: only plain objects, arrays, strings, finite numbers, booleans and null');
        const ks = Object.keys(v).sort();
        let s = '{';
        for (let i = 0; i < ks.length; i++) s += (i ? ',' : '') + JSON.stringify(ks[i]) + ':' + canonical(v[ks[i]]);
        return s + '}';
      }
    }
    throw new TypeError('canonical: not a JSON value');
  }
  /* The exact bytes a pack's signature covers: PREFIX, then the canonical form of the pack, in UTF-8. */
  const message = pack => utf8(PREFIX + canonical(pack));

  /* ---- Step 2: the text as JSON --------------------------------------------------------------- */

  /* Walks the raw text once before it is parsed: refuses nesting deeper than the limit and an
     object that names a key twice. Returns the problem, or '' to go on. Malformed JSON is left
     for JSON.parse to refuse. */
  function scan(text) {
    const stack = [];
    for (let i = 0, n = text.length; i < n; i++) {
      const c = text.charCodeAt(i);
      if (c === 0x22) {
        let j = i + 1;
        while (j < n) { const d = text.charCodeAt(j); if (d === 0x5c) j += 2; else if (d === 0x22) break; else j++; }
        if (j >= n) return '';
        const top = stack[stack.length - 1];
        if (top && top.keys && top.want) {
          let k;
          try { k = JSON.parse(text.slice(i, j + 1)); } catch (e) { return ''; }
          if (top.keys.has(k)) return 'the key ' + quote(k) + ' appears twice in one object';
          top.keys.add(k); top.want = false;
        }
        i = j;
      } else if (c === 0x7b || c === 0x5b) {
        if (stack.length >= LIMITS.depth) return 'nested deeper than ' + LIMITS.depth + ' levels';
        stack.push(c === 0x7b ? { keys: new Set(), want: true } : { keys: null, want: false });
      } else if (c === 0x7d || c === 0x5d) stack.pop();
      else if (c === 0x2c) { const top = stack[stack.length - 1]; if (top && top.keys) top.want = true; }
    }
    return '';
  }
  /* Every number finite, below 1,000,000 in size and with at most 3 decimals; every string and
     key well-formed UTF-16; no key that could reach an object's prototype. */
  function sweep(v, path) {
    if (typeof v === 'number') {
      if (!Number.isFinite(v) || Math.abs(v) >= 1e6 || Math.round(v * 1000) / 1000 !== v) fail(path || 'the file', 'a number must be finite, below 1,000,000 in size and have at most 3 decimals');
    } else if (typeof v === 'string') {
      if (LONE.test(v)) fail(path || 'the file', 'a string holds an unpaired surrogate');
    } else if (Array.isArray(v)) {
      for (let i = 0; i < v.length; i++) sweep(v[i], idx(path, i));
    } else if (v !== null && typeof v === 'object') {
      for (const k of Object.keys(v)) {
        if (FORBIDDEN.includes(k)) fail(key(path, k), 'this key is not allowed anywhere in a pack');
        if (LONE.test(k)) fail(path || 'the file', 'a key holds an unpaired surrogate');
        sweep(v[k], key(path, k));
      }
    }
  }

  /* ---- Step 5: every field against its table --------------------------------------------------- */

  function obj(v, path, allowed, required) {
    if (!isObj(v)) fail(path, 'must be an object');
    for (const k of Object.keys(v)) if (!allowed.includes(k)) fail(key(path, k), 'is not a field here');
    for (const k of required) if (!has(v, k)) fail(key(path, k), 'is missing');
    return v;
  }
  function arr(v, path, min, max) {
    if (!Array.isArray(v)) fail(path, 'must be an array');
    if (v.length < min || v.length > max) fail(path, 'must hold ' + min + ' to ' + max + ' entries, not ' + v.length);
    return v;
  }
  /* An object of entries whose keys match re: at least min, at most max. bad is the reason for a key
     that does not match. */
  function table(v, path, re, min, max, what, bad = 'is not a valid id') {
    if (!isObj(v)) fail(path, 'must be an object');
    const ks = Object.keys(v);
    if (ks.length < min || ks.length > max) fail(path, 'must hold ' + min + ' to ' + max + ' ' + what + ', not ' + ks.length);
    for (const k of ks) if (!re.test(k)) fail(key(path, k), bad);
    return ks;
  }
  function oneOf(v, path, list) { if (!list.includes(v)) fail(path, 'must be one of ' + list.map(quote).join(', ')); }
  function num(v, path, lo, hi) {
    if (typeof v !== 'number' || v < lo || v > hi) fail(path, 'must be a number from ' + lo + ' to ' + hi);
    return v;
  }
  function eighth(v, path, lo, hi) {
    if (typeof v !== 'number' || !Number.isInteger(v * 8) || v < lo || v > hi) fail(path, 'must be a multiple of 1/8 from ' + lo + ' to ' + hi);
    return v;
  }
  function int(v, path, lo, hi) {
    if (!Number.isInteger(v) || v < lo || v > hi) fail(path, 'must be a whole number from ' + lo + ' to ' + hi);
    return v;
  }
  function text(v, path, min, max) {
    if (typeof v !== 'string') fail(path, 'must be a string');
    const n = Array.from(v).length;
    if (n < min || n > max) fail(path, 'must be ' + min + ' to ' + max + ' characters, not ' + n);
    if (CONTROL.test(v)) fail(path, 'must be one line, with no control characters');
  }
  function id(v, path, re) { if (typeof v !== 'string' || !re.test(v)) fail(path, 'must be an id matching ' + re.source); }

  /* A scalar: a number, or a term object { c, name: coefficient, ... }. lo and hi bound c. */
  function scalar(v, path, lo, hi) {
    if (typeof v === 'number') { eighth(v, path, lo, hi); return; }
    if (!isObj(v)) fail(path, 'must be a number or a term object');
    for (const k of Object.keys(v)) {
      if (k === 'c') eighth(v.c, key(path, 'c'), lo, hi);
      else if (!TERM_NAME.test(k)) fail(key(path, k), 'is not a name');
      else eighth(v[k], key(path, k), -8, 8);
    }
  }
  /* A point. ctx 'worn' allows the anchored and framed forms; elsewhere only a pair. */
  function point(v, path, ctx) {
    if (Array.isArray(v)) {
      if (v.length !== 2) fail(path, 'must be a pair [x, y]');
      scalar(v[0], idx(path, 0), -512, 512); scalar(v[1], idx(path, 1), -512, 512);
      return;
    }
    if (!isObj(v)) fail(path, 'must be a point');
    if (ctx !== 'worn') fail(path, 'must be a pair [x, y] here');
    if (has(v, 'frame')) {
      obj(v, path, ['frame', 's', 'p', 'x', 'y'], ['frame', 's', 'p']);
      if (v.frame !== 'main') fail(key(path, 'frame'), 'must be "main"');
      eighth(v.s, key(path, 's'), -400, 400); eighth(v.p, key(path, 'p'), -400, 400);
      if (has(v, 'x')) scalar(v.x, key(path, 'x'), -512, 512);
      if (has(v, 'y')) scalar(v.y, key(path, 'y'), -512, 512);
      return;
    }
    obj(v, path, ['at', 'x', 'y'], ['at', 'x', 'y']);
    if (typeof v.at !== 'string' || !ANCHOR_NAME.test(v.at)) fail(key(path, 'at'), 'must be an anchor name');
    scalar(v.x, key(path, 'x'), -512, 512); scalar(v.y, key(path, 'y'), -512, 512);
  }
  /* A pair of plain numbers. */
  function pair(v, path, lo, hi) {
    if (!Array.isArray(v) || v.length !== 2) fail(path, 'must be a pair [x, y]');
    eighth(v[0], idx(path, 0), lo, hi); eighth(v[1], idx(path, 1), lo, hi);
  }
  function colour(v, path, literal) {
    if (typeof v === 'string') {
      if (HEX.test(v) || (!literal && REF.test(v))) return;
      fail(path, literal ? 'must be a hex colour such as "#3f74e0" or a translucent colour' : 'must be a hex colour, a reference such as "@base.k" or a translucent colour');
    }
    if (!isObj(v)) fail(path, 'must be a colour');
    obj(v, path, ['rgb', 'a'], ['rgb', 'a']);
    if (typeof v.rgb !== 'string' || !HEX.test(v.rgb)) fail(key(path, 'rgb'), 'must be a hex colour');
    num(v.a, key(path, 'a'), 0.01, 1);
  }
  function bands(v, path, literal) {
    arr(v, path, 1, LIMITS.bands);
    let prev = 0;
    for (let i = 0; i < v.length; i++) {
      const b = v[i], p = idx(path, i);
      if (!Array.isArray(b) || b.length !== 2) fail(p, 'must be a [fraction, colour] pair');
      if (typeof b[0] !== 'number' || !(b[0] > prev) || b[0] > 1) fail(idx(p, 0), 'fractions must rise from above 0 to 1');
      prev = b[0];
      colour(b[1], idx(p, 1), literal);
    }
    if (prev !== 1) fail(path, 'the last fraction must be 1');
  }
  function fill(v, path, literal) { if (Array.isArray(v)) bands(v, path, literal); else colour(v, path, literal); }
  function clip(v, path) {
    if (!Array.isArray(v) || v.length !== 2) fail(path, 'must be [top, bottom]');
    for (let i = 0; i < 2; i++) if (v[i] !== null) scalar(v[i], idx(path, i), -512, 512);
  }
  function box(v, path, hi) {
    if (!Array.isArray(v) || v.length !== 2) fail(path, 'must be [w, h]');
    int(v[0], idx(path, 0), 1, hi); int(v[1], idx(path, 1), 1, hi);
  }

  const SHAPE_KEYS = { rect: ['p', 'w', 'h', 'fill'], ell: ['p', 'rx', 'ry', 'fill', 'clip'], rrect: ['p', 'w', 'h', 'r', 'fill', 'clip'],
    poly: ['pts', 'fill', 'dir'], strip: ['p0', 'p1', 'hw0', 'hw1', 'fill'], pix: ['p', 'rows', 'key'] };
  const SHAPE_REQ = { rect: ['p', 'w', 'h', 'fill'], ell: ['p', 'rx', 'ry', 'fill'], rrect: ['p', 'w', 'h', 'r', 'fill'],
    poly: ['pts', 'fill', 'dir'], strip: ['p0', 'p1', 'hw0', 'hw1', 'fill'], pix: ['p', 'rows', 'key'] };
  /* A shape. ctx is 'worn' (a part of an item), 'rest' (a rest view) or 'decor' (a decoration). */
  function shape(s, path, ctx) {
    if (!isObj(s)) fail(path, 'must be an object');
    if (!KINDS.includes(s.k)) fail(key(path, 'k'), 'must be one of ' + KINDS.map(quote).join(', '));
    const extra = ctx === 'worn' ? ['at'] : ctx === 'decor' ? ['g'] : [];
    obj(s, path, ['k'].concat(SHAPE_KEYS[s.k], extra), ['k'].concat(SHAPE_REQ[s.k]));
    if (has(s, 'at') && (typeof s.at !== 'string' || !ANCHOR_NAME.test(s.at))) fail(key(path, 'at'), 'must be an anchor name');
    if (has(s, 'g')) id(s.g, key(path, 'g'), LOCAL_ID);
    if (has(s, 'p')) point(s.p, key(path, 'p'), ctx);
    if (has(s, 'w')) scalar(s.w, key(path, 'w'), 0, 512);
    if (has(s, 'h')) scalar(s.h, key(path, 'h'), 0, 512);
    if (has(s, 'r')) scalar(s.r, key(path, 'r'), 0, 256);
    if (has(s, 'rx')) scalar(s.rx, key(path, 'rx'), 0, 256);
    if (has(s, 'ry')) scalar(s.ry, key(path, 'ry'), 0, 256);
    if (has(s, 'clip')) clip(s.clip, key(path, 'clip'));
    if (has(s, 'p0')) point(s.p0, key(path, 'p0'), ctx);
    if (has(s, 'p1')) point(s.p1, key(path, 'p1'), ctx);
    if (has(s, 'hw0')) scalar(s.hw0, key(path, 'hw0'), 0, 64);
    if (has(s, 'hw1')) scalar(s.hw1, key(path, 'hw1'), 0, 64);
    if (has(s, 'fill')) fill(s.fill, key(path, 'fill'), false);
    if (s.k === 'poly') {
      arr(s.pts, key(path, 'pts'), 3, LIMITS.polyPoints);
      s.pts.forEach((q, i) => point(q, idx(key(path, 'pts'), i), ctx));
      oneOf(s.dir, key(path, 'dir'), ['rows', 'cols', 'frame']);
    }
    if (s.k === 'pix') pixFields(s, path, (v, p) => colour(v, p, false));
  }
  /* A pix shape's rows and key; col checks each colour of the key. A shape of a world section may
     give runs: true, and its rows in runs, each character after an optional count of how many
     times it repeats ("12a3b.c" is twelve a, three b, one "." and one c): a count of 1 or more,
     with no leading zero, and its key maps no digit. Its rows are checked as they expand, and
     expanded here, once, so that every later step and the drawing see plain rows. */
  function pixFields(s, path, col) {
    const rp = key(path, 'rows'), runs = has(s, 'runs') && s.runs === true;
    if (has(s, 'runs')) bool(s.runs, key(path, 'runs'));
    arr(s.rows, rp, 1, LIMITS.pixSide);
    s.rows.forEach((r, i) => {
      if (typeof r !== 'string' || !/^[\x21-\x7e]+$/.test(r)) fail(idx(rp, i), 'must be a string of printable characters');
    });
    if (runs) s.rows = s.rows.map((r, i) => expandRuns(r, idx(rp, i)));
    s.rows.forEach((r, i) => {
      if (r.length > LIMITS.pixSide) fail(idx(rp, i), (runs ? 'must expand to at most ' : 'must be at most ') + LIMITS.pixSide + ' characters');
      if (r.length !== s.rows[0].length) fail(idx(rp, i), runs ? 'must expand to as many characters as the first row' : 'must be as long as the first row');
    });
    if (s.rows.length * s.rows[0].length > LIMITS.pixShape) fail(rp, 'must hold at most ' + LIMITS.pixShape + ' pixels');
    const kp = key(path, 'key'), ks = isObj(s.key) ? Object.keys(s.key) : null;
    if (!ks) fail(kp, 'must be an object');
    if (ks.length < 1 || ks.length > LIMITS.pixKeys) fail(kp, 'must map 1 to ' + LIMITS.pixKeys + ' characters, not ' + ks.length);
    for (const k of ks) {
      if (!/^[\x21-\x7e]$/.test(k) || k === '.') fail(key(kp, k), 'must be one printable character other than "."');
      if (runs && /^[0-9]$/.test(k)) fail(key(kp, k), 'must not be a digit in a shape of runs, where a digit is a count');
      col(s.key[k], key(kp, k));
    }
    delete s.runs;
  }
  /* A row of runs as a plain row, failing at path as soon as it passes LIMITS.pixSide pixels, on a
     count of 0, a count with a leading zero, or a count with nothing after it. */
  function expandRuns(r, path) {
    let out = '', i = 0;
    while (i < r.length) {
      let j = i;
      while (j < r.length && r[j] >= '0' && r[j] <= '9') j++;
      if (j === r.length) fail(path, 'ends in a count, ' + quote(r.slice(i)) + ', with no character to repeat');
      const digits = r.slice(i, j);
      if (digits[0] === '0') fail(path, 'has a count, ' + quote(digits) + ', that is 0 or starts with 0');
      const n = digits ? Number(digits) : 1;
      if (out.length + n > LIMITS.pixSide) fail(path, 'must expand to at most ' + LIMITS.pixSide + ' characters');
      out += r[j].repeat(n);
      i = j + 1;
    }
    return out;
  }
  function parts(v, path) {
    arr(v, path, 1, LIMITS.parts);
    v.forEach((pt, i) => {
      const p = idx(path, i);
      obj(pt, p, ['at', 'side', 'shapes'], ['at', 'shapes']);
      if (typeof pt.at !== 'string' || !ANCHOR_NAME.test(pt.at)) fail(key(p, 'at'), 'must be an anchor name');
      if (has(pt, 'side')) oneOf(pt.side, key(p, 'side'), ['L', 'R']);
      arr(pt.shapes, key(p, 'shapes'), 1, LIMITS.partShapes);
      pt.shapes.forEach((s, j) => shape(s, idx(key(p, 'shapes'), j), 'worn'));
    });
  }
  function restView(v, path, slot) {
    if (slot === 'plume') obj(v, path, ['shapes'], ['shapes']);
    else {
      obj(v, path, slot === 'helmet' ? ['fits', 'box', 'mounts', 'shapes'] : ['fits', 'box', 'shapes'], ['fits', 'box', 'shapes']);
      oneOf(v.fits, key(path, 'fits'), FITS);
      box(v.box, key(path, 'box'), LIMITS.box);
      if (has(v, 'mounts')) { obj(v.mounts, key(path, 'mounts'), ['plume'], ['plume']); point(v.mounts.plume, key(key(path, 'mounts'), 'plume'), 'rest'); }
    }
    arr(v.shapes, key(path, 'shapes'), 1, LIMITS.restShapes);
    v.shapes.forEach((s, i) => shape(s, idx(key(path, 'shapes'), i), 'rest'));
  }
  const ITEM_KEYS = { helmet: ['mounts', 'rest'], hair: ['views'], plume: ['rest'], off: ['rest', 'hold', 'face'], main: ['grip', 'blade'] };
  const ITEM_REQ = { main: ['grip'], off: ['hold', 'face'] };
  /* Format 1.2's fields on a main item: how the weapon is used, where its barrel and muzzle lie, how
     far it shoots, its shot, and its view while put away. USES and SHOT_KINDS are their closed lists;
     FIRED are the fields a weapon that fires must give, and a weapon that only swings may not. */
  const FIRE_KEYS = ['use', 'barrel', 'muzzle', 'range', 'shot', 'stowed'];
  const USES = ['swing', 'fire', 'both'], SHOT_KINDS = ['bolt', 'tracer', 'beam'], STOWED_LAYERS = ['back', 'body'];
  const FIRED = ['barrel', 'muzzle', 'range', 'shot'];
  /* The shot of a weapon or a foe that fires: { kind, colour, flash }, flash optional (the engine's
     pale snap when left out). */
  function shotField(v, path) {
    obj(v, path, ['kind', 'colour', 'flash'], ['kind', 'colour']);
    oneOf(v.kind, key(path, 'kind'), SHOT_KINDS);
    for (const c of ['colour', 'flash']) if (has(v, c) && (typeof v[c] !== 'string' || !HEX.test(v[c]))) fail(key(path, c), 'must be a hex colour');
  }
  /* An item. m2 is whether the pack is of format 1.2, which alone takes the fields of FIRE_KEYS. */
  function item(v, path, m2) {
    if (!isObj(v)) fail(path, 'must be an object');
    if (!has(v, 'slot')) fail(key(path, 'slot'), 'is missing');
    oneOf(v.slot, key(path, 'slot'), SLOTS);
    if (v.slot === 'companion') return;
    obj(v, path, ['slot', 'name', 'parts'].concat(ITEM_KEYS[v.slot] || [], v.slot === 'main' && m2 ? FIRE_KEYS : []), ['slot', 'name', 'parts'].concat(ITEM_REQ[v.slot] || []));
    text(v.name, key(path, 'name'), 1, 48);
    parts(v.parts, key(path, 'parts'));
    if ((v.slot === 'arms' || v.slot === 'gauntlets')) v.parts.forEach((pt, i) => { if (!has(pt, 'side')) fail(key(idx(key(path, 'parts'), i), 'side'), 'is required in ' + v.slot); });
    if (has(v, 'mounts')) { const mp = key(path, 'mounts'); obj(v.mounts, mp, ['plume'], ['plume']); point(v.mounts.plume, key(mp, 'plume'), 'mount'); }
    if (has(v, 'views')) { const vp = key(path, 'views'); obj(v.views, vp, ['helmeted'], ['helmeted']); parts(v.views.helmeted, key(vp, 'helmeted')); }
    if (has(v, 'rest')) restView(v.rest, key(path, 'rest'), v.slot);
    if (has(v, 'grip')) {
      const gp = key(path, 'grip');
      obj(v.grip, gp, ['kind', 'hands'], ['kind', 'hands']);
      oneOf(v.grip.kind, key(gp, 'kind'), ['two', 'one']);
      arr(v.grip.hands, key(gp, 'hands'), 1, 2).forEach((s, i) => eighth(s, idx(key(gp, 'hands'), i), -400, 400));
    }
    if (has(v, 'blade')) {
      const bp = key(path, 'blade');
      obj(v.blade, bp, ['from', 'to', 'half'], ['from', 'to', 'half']);
      eighth(v.blade.from, key(bp, 'from'), -400, 400); eighth(v.blade.to, key(bp, 'to'), -400, 400); eighth(v.blade.half, key(bp, 'half'), 0, 400);
    }
    if (has(v, 'use')) oneOf(v.use, key(path, 'use'), USES);
    if (has(v, 'barrel')) {
      const bp = key(path, 'barrel');
      obj(v.barrel, bp, ['from', 'to', 'half'], ['from', 'to', 'half']);
      eighth(v.barrel.from, key(bp, 'from'), -400, 400); eighth(v.barrel.to, key(bp, 'to'), -400, 400); eighth(v.barrel.half, key(bp, 'half'), 0, 400);
    }
    if (has(v, 'muzzle')) {
      const mp = key(path, 'muzzle');
      obj(v.muzzle, mp, ['s', 'p'], ['s', 'p']);
      eighth(v.muzzle.s, key(mp, 's'), -400, 400); eighth(v.muzzle.p, key(mp, 'p'), -400, 400);
    }
    if (has(v, 'range')) int(v.range, key(path, 'range'), 200, 640);
    if (has(v, 'shot')) shotField(v.shot, key(path, 'shot'));
    if (has(v, 'stowed')) {
      const wp = key(path, 'stowed');
      obj(v.stowed, wp, ['layer', 'parts'], ['layer', 'parts']);
      oneOf(v.stowed.layer, key(wp, 'layer'), STOWED_LAYERS);
      parts(v.stowed.parts, key(wp, 'parts'));
    }
    if (has(v, 'hold')) pair(v.hold, key(path, 'hold'), -512, 512);
    if (has(v, 'face')) {
      const fp = key(path, 'face');
      if (!Array.isArray(v.face) || v.face.length !== 4) fail(fp, 'must be [x, y, w, h]');
      eighth(v.face[0], idx(fp, 0), -512, 512); eighth(v.face[1], idx(fp, 1), -512, 512);
      eighth(v.face[2], idx(fp, 2), 0, 512); eighth(v.face[3], idx(fp, 3), 0, 512);
    }
  }
  /* A track of keyframes. time checks a key's time: from 0 to 1 of the period unless given. */
  function track(t, path, time) {
    if (!isObj(t)) fail(path, 'must be an object');
    let vk;
    if (has(t, 'pal')) {
      obj(t, path, ['pal', 'ease', 'keys'], ['pal', 'ease', 'keys']);
      if (typeof t.pal !== 'string' || !PAL.test(t.pal)) fail(key(path, 'pal'), 'must name a palette entry as "set.entry"');
      oneOf(t.ease, key(path, 'ease'), EASES);
      vk = (v, p) => { if (typeof v !== 'string' || !HEX.test(v)) fail(p, 'must be a hex colour'); };
    } else {
      obj(t, path, ['g', 'ch', 'ease', 'keys'], ['g', 'ch', 'keys']);
      id(t.g, key(path, 'g'), LOCAL_ID);
      oneOf(t.ch, key(path, 'ch'), CHANNELS);
      if (t.ch === 'show') { if (has(t, 'ease') && t.ease !== 'step') fail(key(path, 'ease'), 'must be "step" on a show track'); }
      else if (!has(t, 'ease')) fail(key(path, 'ease'), 'is missing');
      else oneOf(t.ease, key(path, 'ease'), EASES);
      vk = t.ch === 'dx' || t.ch === 'dy' ? (v, p) => eighth(v, p, -512, 512)
        : t.ch === 'scale' ? (v, p) => num(v, p, 0.25, 4)
          : t.ch === 'alpha' ? (v, p) => num(v, p, 0, 1) : (v, p) => int(v, p, 0, 1);
    }
    const kp = key(path, 'keys');
    let prev = -1;
    arr(t.keys, kp, 1, LIMITS.keys).forEach((k, i) => {
      const p = idx(kp, i);
      if (!Array.isArray(k) || k.length !== 2) fail(p, 'must be a [time, value] pair');
      if (time) time(k[0], idx(p, 0)); else num(k[0], idx(p, 0), 0, 1);
      if (!(k[0] > prev)) fail(idx(p, 0), 'times must rise');
      prev = k[0];
      vk(k[1], idx(p, 1));
    });
  }
  /* A word of a closed list that format 1.9 adds, in a pack of an older one: refused by name. what
     says which list, such as 'a cast role'. */
  function since19(v, path, word, what, minor) {
    if (minor < 9 && v === word) fail(path, quote(v) + ' is ' + what + ' of format 1.9, and this pack is of format 1.' + minor);
  }
  /* The kind of a decor place, or of the place a decoration fits. */
  function placeKind(v, path, minor) {
    since19(v, path, 'trophy', 'a place kind', minor);
    oneOf(v, path, minor >= 9 ? FITS_19 : FITS);
  }
  /* A mark of format 1.10, lent or still: true, or left out. */
  function trueMark(v, path) { if (v !== true) fail(path, 'must be true'); }
  /* A decoration. minor is the pack's minor format: 1.7 or later alone takes price, and a decoration
     with one is for sale; 1.9 or later milestone, and a decoration with one is a trophy; 1.10 lent,
     and a decoration with it is lent for a season. */
  function decoration(v, path, minor) {
    obj(v, path, ['name', 'fits', 'box', 'groups', 'shapes', 'anim'].concat(minor >= 7 ? ['price'] : [], minor >= 9 ? ['milestone'] : [], minor >= 10 ? ['lent'] : []), ['name', 'fits', 'box', 'shapes']);
    text(v.name, key(path, 'name'), 1, 48);
    if (has(v, 'price')) int(v.price, key(path, 'price'), REALM.price[0], REALM.price[1]);
    if (has(v, 'milestone')) oneOf(v.milestone, key(path, 'milestone'), MILESTONES);
    if (has(v, 'lent')) trueMark(v.lent, key(path, 'lent'));
    const fp = key(path, 'fits');
    arr(v.fits, fp, 1, (minor >= 9 ? FITS_19 : FITS).length).forEach((f, i) => { placeKind(f, idx(fp, i), minor); if (v.fits.indexOf(f) !== i) fail(idx(fp, i), 'appears twice'); });
    box(v.box, key(path, 'box'), 512);
    if (has(v, 'groups')) {
      const gp = key(path, 'groups');
      for (const g of table(v.groups, gp, LOCAL_ID, 0, LIMITS.groups, 'groups')) {
        obj(v.groups[g], key(gp, g), ['pivot'], ['pivot']);
        pair(v.groups[g].pivot, key(key(gp, g), 'pivot'), -512, 512);
      }
    }
    arr(v.shapes, key(path, 'shapes'), 1, LIMITS.decorShapes).forEach((s, i) => shape(s, idx(key(path, 'shapes'), i), 'decor'));
    if (has(v, 'anim')) {
      const ap = key(path, 'anim'), a = v.anim;
      obj(a, ap, ['period', 'loop', 'phase', 'tracks'], ['period', 'loop', 'tracks']);
      num(a.period, key(ap, 'period'), 0.2, 600);
      if (typeof a.loop !== 'boolean') fail(key(ap, 'loop'), 'must be true or false');
      if (has(a, 'phase')) num(a.phase, key(ap, 'phase'), 0, 1);
      arr(a.tracks, key(ap, 'tracks'), 1, LIMITS.tracks).forEach((t, i) => track(t, idx(key(ap, 'tracks'), i)));
    }
  }

  const PACK_KEYS = ['id', 'name', 'version', 'format', 'licence', 'provides', 'palettes', 'swatches', 'builds', 'items', 'decorations', 'defaults', 'companions', 'ext'];
  /* Format 1.1's sections, each listed in provides when it holds anything. */
  const WORLD_SECTIONS = ['scenes', 'cast', 'props', 'words', 'overlays', 'worlds', 'sounds', 'stamps'];
  const PACK_KEYS_11 = PACK_KEYS.concat(WORLD_SECTIONS), PROVIDES_11 = PROVIDES.concat(WORLD_SECTIONS);
  /* Format 1.5's section, the sky sets, listed in provides as the others are. */
  const PACK_KEYS_15 = PACK_KEYS_11.concat(['skies']), PROVIDES_15 = PROVIDES_11.concat(['skies']);
  /* Format 1.11's section, the upgrades, listed in provides as the others are. */
  const PACK_KEYS_111 = PACK_KEYS_15.concat(['upgrades']), PROVIDES_111 = PROVIDES_15.concat(['upgrades']);
  /* Whether a pack is of format 1.1 or later, which the format step has already held to [1, 0] to [1, 11]. */
  const is11 = pack => pack.format[1] >= 1;
  /* Whether a pack is of format 1.2 or later, which adds the fields of weapons and foes that fire. */
  const is12 = pack => pack.format[1] >= 2;
  /* Whether a pack is of format 1.4, which adds a scene's television and the round act quench, a
     prop set's television and the taller ground class box, and plays streaming in the quiet scene
     of the moment. */
  const is14 = pack => pack.format[1] >= 4;
  /* Whether a pack is of format 1.5, which adds the sky sets, a preset's sky, a scene's sky, light
     and ground, the sky mark and the predicates dawn, dusk and fair. */
  const is15 = pack => pack.format[1] >= 5;
  /* Whether a pack is of format 1.6, which reads a scene's decor places, draws its decorations and
     adds a preset's keep. */
  const is16 = pack => pack.format[1] >= 6;
  /* Whether a pack is of format 1.7, which adds a decoration's price, a word set's currency, a
     scene's counting corner and a prop set's ledger and coffer. */
  const is17 = pack => pack.format[1] >= 7;
  /* Whether a pack is of format 1.8, which has a scene's tally and a prop set's drawing of it in
     place of 1.7's counting corner. */
  const is18 = pack => pack.format[1] >= 8;
  /* Whether a pack is of format 1.9, which adds the cast role creature, a scene's stages, trophies
     and their places, and the lectern. */
  const is19 = pack => pack.format[1] >= 9;
  /* Whether a pack is of format 1.10, which adds a lent decoration, a lent decor place and its still
     mark, and a preset's seasons. */
  const is110 = pack => pack.format[1] >= 10;
  /* Whether a pack is of format 1.11, which adds the upgrades and the predicate own:<upgrade>. */
  const is111 = pack => pack.format[1] >= 11;
  /* The sections a pack may provide, by its format. */
  const providable = pack => (is111(pack) ? PROVIDES_111 : is15(pack) ? PROVIDES_15 : is11(pack) ? PROVIDES_11 : PROVIDES);
  function fields(pack) {
    const P = 'pack', m1 = is11(pack), PV = providable(pack);
    obj(pack, P, is111(pack) ? PACK_KEYS_111 : is15(pack) ? PACK_KEYS_15 : m1 ? PACK_KEYS_11 : PACK_KEYS, ['id', 'name', 'version', 'format', 'licence', 'provides']);
    id(pack.id, key(P, 'id'), PACK_ID);
    text(pack.name, key(P, 'name'), 1, 48);
    if (typeof pack.version !== 'string' || !VERSION.test(pack.version)) fail(key(P, 'version'), 'must be major.minor.patch, each 0 to 999');
    text(pack.licence, key(P, 'licence'), 1, 200);
    const pp = key(P, 'provides');
    arr(pack.provides, pp, 0, PV.length).forEach((s, i) => { oneOf(s, idx(pp, i), PV); if (pack.provides.indexOf(s) !== i) fail(idx(pp, i), 'appears twice'); });
    if (has(pack, 'palettes')) {
      const sp = key(P, 'palettes');
      for (const s of table(pack.palettes, sp, SET_NAME, 0, LIMITS.sets, 'sets')) {
        if (s === 'base' || has(USER_SETS, s) || (m1 && WORLD_SETS.includes(s))) fail(key(sp, s), 'is a reserved set name');
        for (const e of table(pack.palettes[s], key(sp, s), ENTRY_NAME, 1, LIMITS.setEntries, 'entries')) fill(pack.palettes[s][e], key(key(sp, s), e), false);
      }
    }
    if (has(pack, 'swatches')) {
      const wp = key(P, 'swatches');
      obj(pack.swatches, wp, Object.keys(USER_SETS), []);
      for (const set of Object.keys(pack.swatches)) {
        const sp = key(wp, set), want = USER_SETS[set];
        for (const sw of table(pack.swatches[set], sp, LOCAL_ID, 1, LIMITS.swatches, 'swatches')) {
          const p = key(sp, sw), v = pack.swatches[set][sw];
          obj(v, p, ['name', 'entries'], ['name', 'entries']);
          text(v.name, key(p, 'name'), 1, 48);
          obj(v.entries, key(p, 'entries'), Object.keys(want), Object.keys(want));
          for (const e of Object.keys(want)) {
            if (want[e] === 'bands') { if (!Array.isArray(v.entries[e])) fail(key(key(p, 'entries'), e), 'must be a band list'); bands(v.entries[e], key(key(p, 'entries'), e), true); }
            else colour(v.entries[e], key(key(p, 'entries'), e), true);
          }
        }
      }
    }
    const base = pack.id === BASE_ID;
    if (has(pack, 'builds')) {
      const bp = key(P, 'builds');
      // from format 1.1 any pack may carry builds: a world's own bodies
      if (!base && !m1) fail(bp, 'only the base pack, ' + BASE_ID + ', may carry builds');
      for (const b of table(pack.builds, bp, LOCAL_ID, 1, LIMITS.builds, 'builds')) {
        const p = key(bp, b), v = pack.builds[b];
        obj(v, p, ['name', 'm', 'head'], ['name', 'm', 'head']);
        text(v.name, key(p, 'name'), 1, 32);
        const names = MEASURES.map(m => m[0]);
        obj(v.m, key(p, 'm'), names, names);
        for (const m of MEASURES) int(v.m[m[0]], key(key(p, 'm'), m[0]), m[2], m[3]);
        id(v.head, key(p, 'head'), LOCAL_ID);
      }
    }
    if (has(pack, 'defaults')) {
      const dp = key(P, 'defaults'), d = pack.defaults;
      if (!base) fail(dp, 'only the base pack, ' + BASE_ID + ', may carry defaults');
      obj(d, dp, ['build', 'items', 'swatches'], ['build', 'items', 'swatches']);
      id(d.build, key(dp, 'build'), LOCAL_ID);
      obj(d.items, key(dp, 'items'), DEFAULT_SLOTS.concat(['back', 'off']), DEFAULT_SLOTS);
      for (const s of Object.keys(d.items)) id(d.items[s], key(key(dp, 'items'), s), LOCAL_ID);
      obj(d.swatches, key(dp, 'swatches'), Object.keys(USER_SETS), Object.keys(USER_SETS));
      for (const s of Object.keys(d.swatches)) id(d.swatches[s], key(key(dp, 'swatches'), s), LOCAL_ID);
    }
    if (base && (!has(pack, 'builds') || !has(pack, 'defaults'))) fail(P, 'the base pack must carry builds and defaults');
    if (has(pack, 'items')) {
      const ip = key(P, 'items');
      for (const i of table(pack.items, ip, LOCAL_ID, 0, Infinity, 'items')) item(pack.items[i], key(ip, i), is12(pack));
    }
    if (has(pack, 'decorations')) {
      const dp = key(P, 'decorations');
      for (const d of table(pack.decorations, dp, LOCAL_ID, 0, Infinity, 'decorations')) decoration(pack.decorations[d], key(dp, d), pack.format[1]);
    }
    if (has(pack, 'companions') && !isObj(pack.companions)) fail(key(P, 'companions'), 'must be an object');
    if (has(pack, 'ext') && !isObj(pack.ext)) fail(key(P, 'ext'), 'must be an object');
    if (m1) worldFields(pack);
    if (has(pack, 'upgrades')) {
      const up = key(P, 'upgrades');
      for (const u of table(pack.upgrades, up, LOCAL_ID, 0, LIMITS.upgrades, 'upgrades')) upgrade(pack.upgrades[u], key(up, u));
    }
  }
  /* An upgrade (format 1.11): its name, the scene it changes, its price as a decoration's, the part of
     the scene the Shop shows, and optionally the upgrade that must be owned first and whether the
     scene itself is what is bought. Whether view is 3 to 2 and on the grid is held at rules. */
  function upgrade(v, path) {
    obj(v, path, ['name', 'scene', 'price', 'view', 'after', 'opens'], ['name', 'scene', 'price', 'view']);
    text(v.name, key(path, 'name'), 1, 48);
    id(v.scene, key(path, 'scene'), LOCAL_ID);
    int(v.price, key(path, 'price'), REALM.price[0], REALM.price[1]);
    const vp = key(path, 'view'), W = UPGRADE_VIEW.w, R = UPGRADE_VIEW.ratio;
    if (!Array.isArray(v.view) || v.view.length !== 4) fail(vp, 'must be [x, y, w, h]');
    int(v.view[0], idx(vp, 0), 0, 960); int(v.view[1], idx(vp, 1), 0, 600);
    int(v.view[2], idx(vp, 2), W[0], W[1]); int(v.view[3], idx(vp, 3), W[0] * R[1] / R[0], W[1] * R[1] / R[0]);
    if (has(v, 'after')) id(v.after, key(path, 'after'), LOCAL_ID);
    if (has(v, 'opens')) trueMark(v.opens, key(path, 'opens'));
  }

  /* ---- Walking what step 5 has passed ----------------------------------------------------------- */

  const live = items => Object.keys(items || {}).filter(i => items[i].slot !== 'companion');
  function eachPoint(s, fn, path) {
    for (const f of ['p', 'p0', 'p1']) if (has(s, f)) fn(s[f], key(path, f));
    if (s.k === 'poly') s.pts.forEach((q, i) => fn(q, idx(key(path, 'pts'), i)));
  }
  /* Calls fn(scalar, path) for every scalar in a shape. */
  function eachScalar(s, fn, path) {
    eachPoint(s, (q, p) => {
      if (Array.isArray(q)) { fn(q[0], idx(p, 0)); fn(q[1], idx(p, 1)); }
      else { if (has(q, 'x')) fn(q.x, key(p, 'x')); if (has(q, 'y')) fn(q.y, key(p, 'y')); }
    }, path);
    for (const f of ['w', 'h', 'r', 'rx', 'ry', 'hw0', 'hw1']) if (has(s, f)) fn(s[f], key(path, f));
    if (has(s, 'clip')) s.clip.forEach((c, i) => { if (c !== null) fn(c, idx(key(path, 'clip'), i)); });
  }
  /* Calls fn(colour, path, single) for every colour in a fill; single is true where the fill must
     be one colour (inside a band list). */
  function eachColour(f, fn, path) {
    if (Array.isArray(f)) f.forEach((b, i) => fn(b[1], idx(idx(path, i), 1), true));
    else fn(f, path, false);
  }

  /* ---- Step 6: references ---------------------------------------------------------------------- */

  /* The kind of an entry a reference names: 'colour', 'bands', or null when it does not exist. */
  function refKind(pack, set, entry) {
    if (set === 'base') return has(BASE, entry) ? (Array.isArray(BASE[entry]) ? 'bands' : 'colour') : null;
    if (has(USER_SETS, set)) return has(USER_SETS[set], entry) ? USER_SETS[set][entry] : null;
    if (pack.palettes && has(pack.palettes, set) && has(pack.palettes[set], entry)) {
      const v = pack.palettes[set][entry];
      if (Array.isArray(v)) return 'bands';
      if (typeof v === 'string' && v[0] === '@') { const m = REF.exec(v); return refKind(pack, m[1], m[2]); }
      return 'colour';
    }
    return null;
  }
  function refColour(pack, v, path, single, baseOnly) {
    if (typeof v !== 'string' || v[0] !== '@') return;
    const m = REF.exec(v), set = m[1];
    if (baseOnly && set !== 'base') fail(path, 'a palette of the pack may refer only to @base');
    if (set !== 'base' && !has(USER_SETS, set) && !(pack.palettes && has(pack.palettes, set))) fail(path, 'names a palette set, ' + quote(set) + ', that does not exist');
    const kind = refKind(pack, set, m[2]);
    if (kind === null) fail(path, 'names an entry, ' + quote(m[2]) + ', that set ' + quote(set) + ' does not have');
    if (single && kind === 'bands') fail(path, 'needs a single colour here, and ' + quote(v) + ' is a band list');
  }
  /* The anchor a name means in a part of this slot drawn for side (or no side), or null. */
  function anchorAllowed(slot, name, side) {
    if (!SLOT_AT[slot].includes(name)) return false;
    return !has(SIDED, name) || !!side;
  }
  function refShapes(pack, shapes, path, ctx) {
    shapes.forEach((s, i) => {
      const sp = idx(path, i);
      if (ctx.kind === 'worn') {
        if (has(s, 'at') && !anchorAllowed(ctx.slot, s.at, ctx.side)) fail(key(sp, 'at'), badAnchor(ctx, s.at));
        eachPoint(s, (q, p) => {
          if (isObj(q) && has(q, 'at') && !anchorAllowed(ctx.slot, q.at, ctx.side)) fail(key(p, 'at'), badAnchor(ctx, q.at));
          if (isObj(q) && has(q, 'frame') && ctx.slot !== 'main') fail(p, 'a framed point is allowed only in the main slot');
        }, sp);
      }
      // the weapon's frame exists only for the parts of a main item: not in rest views or decorations
      if (s.k === 'poly' && s.dir === 'frame' && !(ctx.kind === 'worn' && ctx.slot === 'main')) fail(key(sp, 'dir'), '"frame" is allowed only in a part of a main item');
      if (has(s, 'g') && !(ctx.groups && has(ctx.groups, s.g))) fail(key(sp, 'g'), 'names a group, ' + quote(s.g) + ', that the decoration does not declare');
      eachScalar(s, (v, p) => names(v, p, ctx), sp);
      if (has(s, 'fill')) eachColour(s.fill, (c, p, single) => { refColour(pack, c, p, single, false); ownColour(c, p, ctx); }, key(sp, 'fill'));
      if (s.k === 'pix') {
        for (const k of Object.keys(s.key)) { refColour(pack, s.key[k], key(key(sp, 'key'), k), true, false); ownColour(s.key[k], key(key(sp, 'key'), k), ctx); }
        s.rows.forEach((r, j) => { for (const ch of r) if (ch !== '.' && !has(s.key, ch)) fail(idx(key(sp, 'rows'), j), 'uses ' + quote(ch) + ', which the key does not map'); });
      }
    });
  }
  /* A decoration of format 1.6 is painted into its scene's backdrop, which does not change with the
     knight's look, so its colours come from @base and the pack's own palettes, never a set the user
     picks swatches for. */
  function ownColour(c, path, ctx) {
    if (!ctx.m6 || typeof c !== 'string' || c[0] !== '@') return;
    const set = REF.exec(c)[1];
    if (has(USER_SETS, set)) fail(path, 'names the user\'s set ' + quote(set) + ', and a decoration of format 1.6 takes its colours from @base and the pack\'s own palettes');
  }
  function badAnchor(ctx, name) {
    if (ctx.slot === 'stowed' && !SLOT_AT.stowed.includes(name)) return 'a stowed view hangs only on neck, hipL, hipR or hip, not on ' + quote(name);
    if (!SLOT_AT[ctx.slot].includes(name)) return 'the slot ' + ctx.slot + ' does not hang anything on ' + quote(name);
    return quote(name) + ' needs a part drawn for one side';
  }
  const WHERE = { decor: 'a decoration', rest: 'a rest view', mount: 'a mount point' };
  /* The names a scalar may lean on, by where it is: anything in a worn part, the build's
     differences in a rest view or a mount, nothing in a decoration. */
  function names(v, path, ctx) {
    if (!isObj(v)) return;
    for (const k of Object.keys(v)) {
      if (k === 'c') continue;
      const ok = DIFFS.includes(k) ? ctx.kind !== 'decor'
        : VALUES.includes(k) ? ctx.kind === 'worn'
          : k === 'step' ? ctx.kind === 'worn' && !!ctx.side : null;
      if (ok === null) fail(key(path, k), 'is not a named value');
      if (!ok) fail(key(path, k), ctx.kind === 'worn' ? '"step" needs a part drawn for one side' : 'cannot be used in ' + WHERE[ctx.kind]);
    }
  }
  function refParts(pack, list, path, slot) {
    list.forEach((pt, i) => {
      const p = idx(path, i);
      if (!anchorAllowed(slot, pt.at, pt.side)) fail(key(p, 'at'), badAnchor({ slot }, pt.at));
      refShapes(pack, pt.shapes, key(p, 'shapes'), { kind: 'worn', slot, side: pt.side, at: pt.at });
    });
  }
  function references(pack) {
    const P = 'pack';
    if (pack.palettes) for (const s of Object.keys(pack.palettes)) for (const e of Object.keys(pack.palettes[s]))
      eachColour(pack.palettes[s][e], (c, p, single) => refColour(pack, c, p, single, true), key(key(key(P, 'palettes'), s), e));
    const items = pack.items || {};
    for (const i of live(items)) {
      const v = items[i], ip = key(key(P, 'items'), i);
      refParts(pack, v.parts, key(ip, 'parts'), v.slot);
      if (v.views) refParts(pack, v.views.helmeted, key(key(ip, 'views'), 'helmeted'), v.slot);
      if (v.stowed) refParts(pack, v.stowed.parts, key(key(ip, 'stowed'), 'parts'), 'stowed');
      if (v.mounts) v.mounts.plume.forEach((c, j) => names(c, idx(key(key(ip, 'mounts'), 'plume'), j), { kind: 'mount' }));
      if (v.rest) {
        const rp = key(ip, 'rest');
        if (v.rest.mounts) v.rest.mounts.plume.forEach((c, j) => names(c, idx(key(key(rp, 'mounts'), 'plume'), j), { kind: 'mount' }));
        refShapes(pack, v.rest.shapes, key(rp, 'shapes'), { kind: 'rest' });
      }
    }
    if (pack.builds) for (const b of Object.keys(pack.builds)) {
      const h = pack.builds[b].head, hp = key(key(key(P, 'builds'), b), 'head');
      if (!has(items, h)) fail(hp, 'names an item, ' + quote(h) + ', that the pack does not have');
      if (items[h].slot !== 'head') fail(hp, 'names ' + quote(h) + ', whose slot is ' + items[h].slot + ', not head');
    }
    if (pack.defaults) {
      const d = pack.defaults, dp = key(P, 'defaults');
      if (!has(pack.builds, d.build)) fail(key(dp, 'build'), 'names a build, ' + quote(d.build) + ', that the pack does not have');
      for (const s of Object.keys(d.items)) {
        const it = d.items[s], p = key(key(dp, 'items'), s);
        if (!has(items, it)) fail(p, 'names an item, ' + quote(it) + ', that the pack does not have');
        if (items[it].slot !== s) fail(p, 'names ' + quote(it) + ', whose slot is ' + items[it].slot + ', not ' + s);
      }
      for (const s of Object.keys(d.swatches)) {
        const sw = d.swatches[s];
        if (!(pack.swatches && has(pack.swatches, s) && has(pack.swatches[s], sw))) fail(key(key(dp, 'swatches'), s), 'names a ' + s + ' swatch, ' + quote(sw) + ', that the pack does not have');
      }
    }
    if (pack.decorations) for (const d of Object.keys(pack.decorations)) {
      const v = pack.decorations[d], dp = key(key(P, 'decorations'), d);
      refShapes(pack, v.shapes, key(dp, 'shapes'), { kind: 'decor', groups: v.groups || {}, m6: is16(pack) });
      if (v.anim) v.anim.tracks.forEach((t, i) => {
        const tp = idx(key(key(dp, 'anim'), 'tracks'), i);
        if (has(t, 'g') && !(v.groups && has(v.groups, t.g))) fail(key(tp, 'g'), 'names a group, ' + quote(t.g) + ', that the decoration does not declare');
        if (has(t, 'pal')) {
          const m = PAL.exec(t.pal), own = pack.palettes && has(pack.palettes, m[1]) ? pack.palettes[m[1]] : null;
          if (!own) fail(key(tp, 'pal'), 'must name a palette set of this pack, and ' + quote(m[1]) + ' is not one');
          if (!has(own, m[2])) fail(key(tp, 'pal'), 'names an entry, ' + quote(m[2]) + ', that set ' + quote(m[1]) + ' does not have');
          if (typeof own[m[2]] !== 'string' || !HEX.test(own[m[2]])) fail(key(tp, 'pal'), 'must name an entry that is a hex colour');
        }
      });
    }
    if (is111(pack)) upgradeRefs(pack);
    if (is11(pack)) worldReferences(pack);
  }

  /* ---- Step 7: rules that span fields ---------------------------------------------------------- */

  /* A linear form { c, k: { name: coefficient } } of a scalar, and its bounds over RANGE. */
  /* Format 1.1's two terms that are not named values, h (a hash of the tile's x, from 0 to mod - 1)
     and wave (a sine, from -amp to amp), go into add, the least and greatest they can add. A 1.0
     pack never reaches here with either, since the references step refuses them as names. */
  function form(v) {
    if (typeof v === 'number') return { c: v, k: {} };
    const f = { c: has(v, 'c') ? v.c : 0, k: {} };
    for (const n of Object.keys(v)) {
      if (n === 'c') continue;
      if (n === 'h' && Array.isArray(v.h)) f.add = addTo(f.add, [0, v.h[1] - 1], 1);
      else if (n === 'wave' && Array.isArray(v.wave)) f.add = addTo(f.add, [-Math.abs(v.wave[0]), Math.abs(v.wave[0])], 1);
      else f.k[n] = v[n];
    }
    return f;
  }
  /* The span a, plus the span b times s. */
  const addTo = (a, b, s) => { const x = a || [0, 0], lo = s * b[0], hi = s * b[1]; return [x[0] + Math.min(lo, hi), x[1] + Math.max(lo, hi)]; };
  function plus(a, b, sb) {
    const f = { c: a.c + sb * b.c, k: Object.assign({}, a.k) };
    for (const n of Object.keys(b.k)) f.k[n] = (f.k[n] || 0) + sb * b.k[n];
    if (a.add || b.add) f.add = addTo(a.add, b.add || [0, 0], sb);
    return f;
  }
  /* The least (hi false) or greatest (hi true) value of a form over the ranges of its names; a name
     in fixed takes that one value. */
  function bound(f, hi, fixed, R) {
    const T = R || RANGE;
    let s = f.c + (f.add ? f.add[hi ? 1 : 0] : 0);
    for (const n of Object.keys(f.k)) {
      const k = f.k[n];
      if (k === 0) continue;
      const r = fixed && has(fixed, n) ? [fixed[n], fixed[n]] : has(T, n) ? T[n] : null;
      if (!r) return hi ? Infinity : -Infinity;
      s += hi ? Math.max(k * r[0], k * r[1]) : Math.min(k * r[0], k * r[1]);
    }
    return s;
  }
  /* A form with a shift folded in: a number, or another form. */
  const shifted = (f, d) => (typeof d === 'number' ? { c: f.c + d, k: f.k } : plus(f, d, 1));
  /* The face box, around the head anchor: no helmet may leave it uncovered by skin. */
  const FACE_BOX = [-28, -20, 28, 20];
  function coversFace(s) {
    if (s.fill !== '@skin.face' || !['rect', 'rrect', 'ell'].includes(s.k) || !Array.isArray(s.p)) return false;
    const px = form(s.p[0]), py = form(s.p[1]);
    let x0, x1, y0, y1;
    if (s.k === 'ell') {
      const rx = form(s.rx), ry = form(s.ry);
      x0 = plus(px, rx, -1); x1 = plus(px, rx, 1); y0 = plus(py, ry, -1); y1 = plus(py, ry, 1);
    } else {
      x0 = px; x1 = plus(px, form(s.w), 1); y0 = py; y1 = plus(py, form(s.h), 1);
    }
    let top = bound(y0, true), bottom = bound(y1, false);
    if (s.clip && s.clip[0] !== null) top = Math.max(top, bound(form(s.clip[0]), true));
    if (s.clip && s.clip[1] !== null) bottom = Math.min(bottom, bound(form(s.clip[1]), false));
    return bound(x0, true) <= FACE_BOX[0] && bound(x1, false) >= FACE_BOX[2] && top <= FACE_BOX[1] && bottom >= FACE_BOX[3];
  }

  /* The range each size takes, at both ends: name, least, greatest, what it is called. An ell's
     radii are at least 1, since draw.js divides by them. */
  const SIZE = { w: [0, 512, 'length'], h: [0, 512, 'length'], r: [0, 256, 'radius'], rx: [1, 256, 'radius'], ry: [1, 256, 'radius'], hw0: [0, 64, 'half-width'], hw1: [0, 64, 'half-width'] };
  function within(f, lo, hi, path, what, fixed, R) {
    const a = bound(f, false, fixed, R), b = bound(f, true, fixed, R);
    if (a < lo) fail(path, what + ' reaches ' + a + ' at its least, below ' + lo);
    if (b > hi) fail(path, what + ' reaches ' + b + ' at its greatest, above ' + hi);
  }
  /* Every scalar of a shape within its range at both ends. dx and dy are folded into its offsets
     first (a shield's hold point, a plume's mount), and folded names the fold in the reason. */
  function shapeRanges(s, path, dx, dy, folded, fixed) {
    const off = folded ? 'with ' + folded + ' folded in, the offset' : 'the offset';
    eachPoint(s, (q, p) => {
      if (Array.isArray(q)) { within(shifted(form(q[0]), dx), -512, 512, idx(p, 0), off, fixed); within(shifted(form(q[1]), dy), -512, 512, idx(p, 1), off, fixed); return; }
      const fr = has(q, 'frame'), ex = fr ? 0 : dx, ey = fr ? 0 : dy, o = fr ? 'the offset' : off;
      if (has(q, 'x')) within(shifted(form(q.x), ex), -512, 512, key(p, 'x'), o, fixed);
      if (has(q, 'y')) within(shifted(form(q.y), ey), -512, 512, key(p, 'y'), o, fixed);
    }, path);
    for (const f of Object.keys(SIZE)) if (has(s, f)) within(form(s[f]), SIZE[f][0], SIZE[f][1], key(path, f), 'the ' + SIZE[f][2], fixed);
    if (has(s, 'clip')) s.clip.forEach((c, i) => { if (c !== null) within(shifted(form(c), dy), -512, 512, idx(key(path, 'clip'), i), off, fixed); });
  }
  function ranges(pack) {
    const P = 'pack', items = pack.items || {};
    for (const i of live(items)) {
      const v = items[i], ip = key(key(P, 'items'), i);
      const dx = v.slot === 'off' ? -v.hold[0] : 0, dy = v.slot === 'off' ? -v.hold[1] : 0, fold = v.slot === 'off' ? 'the hold point' : '';
      v.parts.forEach((pt, j) => pt.shapes.forEach((s, k) => shapeRanges(s, idx(key(idx(key(ip, 'parts'), j), 'shapes'), k), dx, dy, fold)));
      if (v.views) v.views.helmeted.forEach((pt, j) => pt.shapes.forEach((s, k) => shapeRanges(s, idx(key(idx(key(key(ip, 'views'), 'helmeted'), j), 'shapes'), k), 0, 0, '')));
      if (v.stowed) v.stowed.parts.forEach((pt, j) => pt.shapes.forEach((s, k) => shapeRanges(s, idx(key(idx(key(key(ip, 'stowed'), 'parts'), j), 'shapes'), k), 0, 0, '')));
      if (v.mounts) v.mounts.plume.forEach((c, j) => within(form(c), -512, 512, idx(key(key(ip, 'mounts'), 'plume'), j), 'the offset'));
      if (v.rest) {
        const rp = key(ip, 'rest');
        v.rest.shapes.forEach((s, k) => shapeRanges(s, idx(key(rp, 'shapes'), k), 0, 0, ''));
        if (v.rest.mounts) v.rest.mounts.plume.forEach((c, j) => within(form(c), -512, 512, idx(key(key(rp, 'mounts'), 'plume'), j), 'the offset'));
      }
    }
    for (const d of Object.keys(pack.decorations || {})) pack.decorations[d].shapes.forEach((s, k) => shapeRanges(s, idx(key(key(key(P, 'decorations'), d), 'shapes'), k), 0, 0, ''));
  }
  /* Whether a plume hung on a helmet's mounts stays within 512 of the head, worn and at rest. The
     two items may come from different packs, so this is checked when a look is resolved. */
  function plumeProblem(plume, helmet, fixed) {
    try {
      if (helmet.mounts) {
        const m = helmet.mounts.plume.map(form);
        plume.parts.forEach((pt, j) => pt.shapes.forEach((s, k) => shapeRanges(s, 'the plume\'s parts[' + j + '].shapes[' + k + ']', m[0], m[1], 'the helmet\'s mount', fixed)));
      }
      if (helmet.rest && helmet.rest.mounts && plume.rest) {
        const m = helmet.rest.mounts.plume.map(form);
        plume.rest.shapes.forEach((s, k) => shapeRanges(s, 'the plume\'s rest.shapes[' + k + ']', m[0], m[1], 'the helmet\'s rest mount', fixed));
      }
    } catch (e) {
      if (e instanceof Reject) return e.reason;
      throw e;
    }
    return '';
  }
  /* Convex and simple: no two consecutive points the same, the turns all go one way, no edge
     doubling back on the last, and x and y each change direction at most twice round the loop.
     Pairs are taken with every named value at 0; framed points in their own frame. */
  function convex(pts) {
    let turn = 0;
    const n = pts.length, dx = [], dy = [];
    for (let i = 0; i < n; i++) { const a = pts[i], b = pts[(i + 1) % n]; if (a[0] === b[0] && a[1] === b[1]) return false; }
    for (let i = 0; i < n; i++) {
      const a = pts[i], b = pts[(i + 1) % n], c = pts[(i + 2) % n];
      const ux = b[0] - a[0], uy = b[1] - a[1], vx = c[0] - b[0], vy = c[1] - b[1], cr = ux * vy - uy * vx;
      if (cr === 0) { if (ux * vx + uy * vy < 0) return false; } else if (turn === 0) turn = Math.sign(cr); else if (Math.sign(cr) !== turn) return false;
      if (ux !== 0) dx.push(Math.sign(ux));
      if (uy !== 0) dy.push(Math.sign(uy));
    }
    const flips = d => d.reduce((m, s, i) => m + (s !== d[(i + 1) % d.length] ? 1 : 0), 0);
    return turn !== 0 && flips(dx) <= 2 && flips(dy) <= 2;
  }
  function polyRule(s, path) {
    const framed = s.pts.filter(q => isObj(q) && has(q, 'frame')).length, pairs = s.pts.filter(Array.isArray).length;
    if (framed !== s.pts.length && pairs !== s.pts.length) fail(key(path, 'pts'), 'must be all pairs or all framed points');
    if (framed && s.pts.some(q => has(q, 'x') || has(q, 'y'))) fail(key(path, 'pts'), 'framed points of a polygon cannot carry a screen offset');
    convexRule(framed ? s.pts.map(q => [q.p, -q.s]) : s.pts.map(q => [form(q[0]).c, form(q[1]).c]), key(path, 'pts'));
  }
  /* A polygon's points, at pts, each a pair of numbers: no point the same as the one before it, and
     the whole convex. */
  function convexRule(at0, pts) {
    for (let i = 0; i < at0.length; i++) {
      const a = at0[i], b = at0[(i + 1) % at0.length];
      if (a[0] === b[0] && a[1] === b[1]) fail(idx(pts, (i + 1) % at0.length), 'is the same point as the one before it');
    }
    if (!convex(at0)) fail(pts, 'must be a convex polygon, its points in order');
  }
  function eachShape(pack, fn) {
    const P = 'pack', items = pack.items || {};
    for (const i of live(items)) {
      const v = items[i], ip = key(key(P, 'items'), i);
      v.parts.forEach((pt, j) => pt.shapes.forEach((s, k) => fn(s, idx(key(idx(key(ip, 'parts'), j), 'shapes'), k))));
      if (v.views) v.views.helmeted.forEach((pt, j) => pt.shapes.forEach((s, k) => fn(s, idx(key(idx(key(key(ip, 'views'), 'helmeted'), j), 'shapes'), k))));
      if (v.stowed) v.stowed.parts.forEach((pt, j) => pt.shapes.forEach((s, k) => fn(s, idx(key(idx(key(key(ip, 'stowed'), 'parts'), j), 'shapes'), k))));
      if (v.rest) v.rest.shapes.forEach((s, k) => fn(s, idx(key(key(ip, 'rest'), 'shapes'), k)));
    }
    for (const d of Object.keys(pack.decorations || {})) pack.decorations[d].shapes.forEach((s, k) => fn(s, idx(key(key(key(P, 'decorations'), d), 'shapes'), k)));
  }
  function nonEmpty(v) { return isObj(v) && Object.keys(v).length > 0; }
  /* What each use asks of a main item (format 1.2; an item of 1.0 or 1.1 has no use and swings): one
     that fires gives its barrel, muzzle, range and shot, one that only swings gives none of them, and
     one that is both gives a blade too. A swung weapon with no blade stays allowed, as in 1.0. The
     muzzle lies on the barrel: along it between from and to, and across it within half. */
  function fireRules(v, ip) {
    const use = has(v, 'use') ? v.use : 'swing';
    for (const f of FIRED) {
      if (use !== 'swing' && !has(v, f)) fail(key(ip, f), 'is required on a weapon whose use is "' + use + '"');
      if (use === 'swing' && has(v, f)) fail(key(ip, f), 'is only for a weapon that fires, and this one only swings');
    }
    if (use === 'both' && !has(v, 'blade')) fail(key(ip, 'blade'), 'is required on a weapon that is both swung and fired');
    if (v.barrel && !(v.barrel.from < v.barrel.to)) fail(key(ip, 'barrel'), 'from must be below to');
    if (v.muzzle && v.barrel && (v.muzzle.s < v.barrel.from || v.muzzle.s > v.barrel.to || Math.abs(v.muzzle.p) > v.barrel.half))
      fail(key(ip, 'muzzle'), 'must lie on the barrel: s from its from to its to, and p within its half');
  }
  function rules(pack) {
    const P = 'pack', items = pack.items || {};
    const have = providable(pack).filter(s => nonEmpty(pack[s]));
    for (const s of have) if (!pack.provides.includes(s)) fail(key(P, 'provides'), 'must list "' + s + '", which the pack holds');
    for (const s of pack.provides) if (!have.includes(s)) fail(key(P, 'provides'), 'lists "' + s + '", which the pack does not hold');
    for (const i of live(items)) {
      const v = items[i], ip = key(key(P, 'items'), i);
      if (v.slot === 'arms' || v.slot === 'gauntlets') {
        const sides = v.parts.map(p => p.side).sort().join('');
        if (sides !== 'LR') fail(key(ip, 'parts'), v.slot + ' must have exactly one part for each side, L and R');
      }
      if (v.slot === 'helmet' && !v.parts.some(pt => pt.shapes.some(coversFace))) fail(key(ip, 'parts'), 'a helmet needs a shape filled with @skin.face whose box holds the face box, x from -28 to 28 and y from -20 to 20 around the head anchor, for every build');
      if (v.grip) {
        const want = v.grip.kind === 'two' ? 2 : 1;
        if (v.grip.hands.length !== want) fail(key(key(ip, 'grip'), 'hands'), 'a "' + v.grip.kind + '" grip has ' + want + ' station' + (want > 1 ? 's' : ''));
      }
      if (v.blade && !(v.blade.from < v.blade.to)) fail(key(ip, 'blade'), 'from must be below to');
      if (v.slot === 'main') fireRules(v, ip);
    }
    for (const b of Object.keys(pack.builds || {})) {
      const m = pack.builds[b].m, t = m.height - m.leg;
      if (t < TORSO[0] || t > TORSO[1]) fail(key(key(key(P, 'builds'), b), 'm'), 'height less leg must be ' + TORSO[0] + ' to ' + TORSO[1] + ', not ' + t);
    }
    ranges(pack);
    eachShape(pack, (s, p) => { if (s.k === 'poly') polyRule(s, p); });
    for (const d of Object.keys(pack.decorations || {})) {
      const v = pack.decorations[d], dp = key(key(P, 'decorations'), d);
      if (v.box[0] > LIMITS.box || v.box[1] > LIMITS.box) fail(key(dp, 'box'), 'must be at most ' + LIMITS.box + ' by ' + LIMITS.box);
      if (v.anim) {
        const seen = new Set();
        v.anim.tracks.forEach((t, i) => {
          const k = has(t, 'pal') ? 'pal ' + t.pal : t.g + ' ' + t.ch;
          if (seen.has(k)) fail(idx(key(key(dp, 'anim'), 'tracks'), i), 'drives what an earlier track already drives');
          seen.add(k);
        });
      }
      if (is16(pack)) decorRules(pack, v, dp);
    }
    if (is110(pack)) lentRules(pack);
    if (is19(pack)) trophyRules(pack);
    if (is11(pack)) worldRules(pack);
    if (is111(pack)) upgradeRules(pack);
  }

  /* ---- Step 8: counts, and what a shape costs -------------------------------------------------- */

  /* How many bands a fill paints a row in: 1 for a colour. A band list of the user's skin may hold
     up to LIMITS.bands. */
  function bandCount(pack, f) {
    if (Array.isArray(f)) return f.length;
    if (typeof f !== 'string' || f[0] !== '@') return 1;
    const m = REF.exec(f);
    if (m[1] === 'base') return Array.isArray(BASE[m[2]]) ? BASE[m[2]].length : 1;
    if (has(USER_SETS, m[1])) return USER_SETS[m[1]][m[2]] === 'bands' ? LIMITS.bands : 1;
    return bandCount(pack, pack.palettes[m[1]][m[2]]);
  }
  const span2 = (v, R) => { const f = form(v); return [bound(f, false, null, R), bound(f, true, null, R)]; };
  /* Where a point can be: its anchor's name, and the x and y it reaches from that anchor. A framed
     point can turn to any angle, so it reaches the length of (s, p) every way. */
  function reach(q, at, R) {
    if (Array.isArray(q)) return { a: at, x: span2(q[0], R), y: span2(q[1], R) };
    if (has(q, 'frame')) {
      const r = Math.hypot(q.s, q.p), x = has(q, 'x') ? span2(q.x) : [0, 0], y = has(q, 'y') ? span2(q.y) : [0, 0];
      return { a: 'main', x: [x[0] - r, x[1] + r], y: [y[0] - r, y[1] + r] };
    }
    return { a: q.at, x: span2(q.x), y: span2(q.y) };
  }
  /* How far a set of points can stretch along x or y, each grown by its own margin; points on more
     than one anchor add ANCHOR_SPAN. */
  function extent(rs, axis, grow) {
    let lo = Infinity, hi = -Infinity;
    const as = new Set();
    rs.forEach((r, i) => { const g = grow ? grow[i] : 0; lo = Math.min(lo, r[axis][0] - g); hi = Math.max(hi, r[axis][1] + g); as.add(r.a); });
    return hi - lo + (as.size > 1 ? ANCHOR_SPAN : 0);
  }
  const rowsOver = ext => Math.ceil(Math.max(0, ext)) + 1;
  function clipRows(s, R) {
    if (!s.clip || s.clip[0] === null || s.clip[1] === null) return Infinity;
    return Math.max(0, Math.ceil(span2(s.clip[1], R)[1] - span2(s.clip[0], R)[0]) + 1);
  }
  /* The most fillRect calls draw.js can make for a shape, at the extremes of every value it leans
     on: a row (or column) of an ell, rrect, poly or strip costs one call per band; a rect one call
     per band; a pix one call per run of a character in a row. R is the table of value ranges
     (RANGE unless given) and nb the bands of the fill (counted here unless given). */
  function shapeCost(pack, s, at, R, nbIn) {
    const nb = nbIn !== undefined ? nbIn : s.k === 'pix' ? 1 : bandCount(pack, s.fill);
    switch (s.k) {
      case 'rect': return nb;
      case 'ell': return Math.min(2 * Math.ceil(span2(s.ry, R)[1]) + 1, clipRows(s, R)) * nb;
      case 'rrect': return Math.min(Math.max(0, Math.round(span2(s.h, R)[1])), clipRows(s, R)) * nb;
      case 'poly': {
        const rs = s.pts.map(q => reach(q, at, R));
        const ext = s.dir === 'rows' ? extent(rs, 'y') : s.dir === 'cols' ? extent(rs, 'x') : Math.max(extent(rs, 'x'), extent(rs, 'y'));
        return rowsOver(ext) * nb;
      }
      case 'strip': {
        const rs = [reach(s.p0, at, R), reach(s.p1, at, R)], g = [span2(s.hw0, R)[1], span2(s.hw1, R)[1]];
        return rowsOver(Math.max(extent(rs, 'x', g), extent(rs, 'y', g))) * nb;
      }
      default: {
        let n = 0;
        for (const row of s.rows) for (let i = 0; i < row.length; i++) if (row[i] !== '.' && row[i] !== row[i - 1]) n++;
        return n;
      }
    }
  }
  /* The shapes and the cost of an item's parts, of hair's helmeted view and of its rest view, and of
     a weapon's stowed view (format 1.2) only when it has one, so that every item of 1.0 and 1.1
     sums as it always has. */
  function itemSums(pack, v) {
    const sum = list => { const o = { n: 0, cost: 0 }; for (const pt of list) for (const s of pt.shapes) { o.n++; o.cost += shapeCost(pack, s, has(s, 'at') ? s.at : pt.at); } return o; };
    const rest = { n: 0, cost: 0 };
    if (v.rest) for (const s of v.rest.shapes) { rest.n++; rest.cost += shapeCost(pack, s, 'rest'); }
    const out = { parts: sum(v.parts), view: v.views ? sum(v.views.helmeted) : { n: 0, cost: 0 }, rest };
    if (v.stowed) out.stowed = sum(v.stowed.parts);
    return out;
  }
  /* The largest scale each group of a decoration reaches, at least 1, by group name. */
  function decorScales(v) {
    const scale = {};
    if (v.anim) for (const t of v.anim.tracks) if (t.ch === 'scale') scale[t.g] = Math.max(1, ...t.keys.map(k => k[1]));
    return scale;
  }
  /* A decoration shape's cost, multiplied by the largest scale its group reaches. */
  const decorShapeCost = (pack, s, scale) => Math.ceil(shapeCost(pack, s, 'place') * (has(s, 'g') && has(scale, s.g) ? scale[s.g] : 1));
  /* A decoration's cost, each shape's multiplied by the largest scale its group reaches. */
  function decorCost(pack, v) {
    const scale = decorScales(v);
    return v.shapes.reduce((n, s) => n + decorShapeCost(pack, s, scale), 0);
  }

  /* ---- Format 1.6: a decoration's box, its still part and its moving part ------------------------- */

  /* What a decoration's tracks can do to each of its groups over the keyframes, dx and dy rounded as
     animate rounds them, and which of its groups and palette entries a track drives. */
  function decorMotion(v) {
    const groups = {}, pal = new Set();
    for (const g of Object.keys(v.groups || {})) groups[g] = { pivot: v.groups[g].pivot, dx: [0, 0], dy: [0, 0], scale: [1, 1], driven: false };
    if (v.anim) for (const t of v.anim.tracks) {
      if (has(t, 'pal')) { pal.add(t.pal); continue; }
      const g = groups[t.g], ks = t.keys.map(k => k[1]), lo = Math.min(...ks), hi = Math.max(...ks);
      g.driven = true;
      if (t.ch === 'dx' || t.ch === 'dy') g[t.ch] = [Math.round(lo), Math.round(hi)];
      else if (t.ch === 'scale') g.scale = [lo, hi];
    }
    return { groups, pal };
  }
  /* Whether a decoration shape is moving: in a group a track drives, or filled (a pix shape keyed)
     with a palette entry a track drives. */
  function decorMoving(s, m) {
    if (has(s, 'g') && m.groups[s.g].driven) return true;
    let hit = false;
    const look = c => { if (typeof c === 'string' && c[0] === '@' && m.pal.has(c.slice(1))) hit = true; };
    if (has(s, 'fill')) eachColour(s.fill, look, '');
    if (s.k === 'pix') for (const k of Object.keys(s.key)) look(s.key[k]);
    return hit;
  }
  /* A decoration's scalar: a number, or { c } (a decoration names no values). */
  const dval = v => (typeof v === 'number' ? v : has(v, 'c') ? v.c : 0);
  /* The lines that bound a decoration shape where it is written, [x0, y0, x1, y1], before rounding:
     a strip by the four corners draw.js fills between. */
  function decorLines(s) {
    const x = q => dval(q[0]), y = q => dval(q[1]);
    switch (s.k) {
      case 'rect': case 'rrect': return [x(s.p), y(s.p), x(s.p) + dval(s.w), y(s.p) + dval(s.h)];
      case 'ell': return [x(s.p) - dval(s.rx), y(s.p) - dval(s.ry), x(s.p) + dval(s.rx), y(s.p) + dval(s.ry)];
      case 'poly': { const xs = s.pts.map(x), ys = s.pts.map(y); return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]; }
      case 'strip': {
        const x0 = x(s.p0), y0 = y(s.p0), x1 = x(s.p1), y1 = y(s.p1), h0 = dval(s.hw0), h1 = dval(s.hw1);
        const dx = x1 - x0, dy = y1 - y0, n = Math.hypot(dx, dy) || 1, px = -dy / n, py = dx / n;
        const xs = [x0 - px * h0, x1 - px * h1, x1 + px * h1, x0 + px * h0], ys = [y0 - py * h0, y1 - py * h1, y1 + py * h1, y0 + py * h0];
        return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
      }
      default: return [x(s.p), y(s.p), x(s.p) + s.rows[0].length, y(s.p) + s.rows.length];
    }
  }
  /* The pixels a decoration shape can paint in its box's own space, [x0, y0, x1, y1) in whole
     pixels, over every move and scale its group's keyframes reach. A point goes about the group's
     pivot to px + (x - px) * scale + dx, as drawDecoration draws it; the bounding lines are taken at
     the least and the greatest scale, since each moves linearly with it, and a pix shape's size does
     not scale. The lines are then rounded outwards, and the far edges of an ell, a poly and a strip
     grow by one, as do those of a rect or rrect with a value off the whole pixel or a scale: the
     primitives paint the last row and column such shapes reach, or round past them. Values are
     taken to a millionth first, so that a scale's rounding error does not cost a pixel. */
  function decorReach(s, m) {
    const b = decorLines(s), g = has(s, 'g') ? m.groups[s.g] : null;
    const [px, py] = g ? g.pivot : [0, 0], sc = g ? g.scale : [1, 1], dx = g ? g.dx : [0, 0], dy = g ? g.dy : [0, 0];
    const pix = s.k === 'pix', w = b[2] - b[0], h = b[3] - b[1], out = [Infinity, Infinity, -Infinity, -Infinity];
    for (const k of sc) {
      const x0 = px + (b[0] - px) * k, y0 = py + (b[1] - py) * k;
      out[0] = Math.min(out[0], x0 + dx[0]); out[1] = Math.min(out[1], y0 + dy[0]);
      out[2] = Math.max(out[2], (pix ? x0 + w : px + (b[2] - px) * k) + dx[1]); out[3] = Math.max(out[3], (pix ? y0 + h : py + (b[3] - py) * k) + dy[1]);
    }
    const snap = v => Math.round(v * 1e6) / 1e6;
    const whole = s.k === 'rect' || s.k === 'rrect' ? sc[0] === 1 && sc[1] === 1 && b.every(Number.isInteger) : s.k === 'pix';
    const grow = whole ? 0 : 1;
    return [Math.floor(snap(out[0])), Math.floor(snap(out[1])), Math.ceil(snap(out[2])) + grow, Math.ceil(snap(out[3])) + grow];
  }
  /* Format 1.6's rules for a decoration (docs/packs.md, Decorations): its shapes in its box's own
     space, the top middle of the box at the origin; the box an even width; every pixel a shape can
     paint inside the box; and the moving part after the still part, at most DECOR_LIMITS.movingShapes
     shapes and DECOR_LIMITS.movingCost fills. */
  function decorRules(pack, v, dp) {
    const [bw, bh] = v.box, half = bw / 2, m = decorMotion(v), sp = key(dp, 'shapes'), scale = decorScales(v);
    if (bw % 2) fail(idx(key(dp, 'box'), 0), 'must be even');
    v.shapes.forEach((s, i) => {
      const e = decorReach(s, m), out = e[0] < -half ? 'x ' + e[0] + ' of ' + -half : e[2] > half ? 'x ' + e[2] + ' of ' + half
        : e[1] < 0 ? 'y ' + e[1] + ' of 0' : e[3] > bh ? 'y ' + e[3] + ' of ' + bh : '';
      if (out) fail(idx(sp, i), 'reaches outside the box (' + out + ')');
    });
    let n = 0, cost = 0, first = -1;
    v.shapes.forEach((s, i) => {
      if (decorMoving(s, m)) { if (first < 0) first = i; n++; cost += decorShapeCost(pack, s, scale); }
      else if (first >= 0) fail(idx(sp, i), 'a still shape after a moving one');
    });
    if (n > DECOR_LIMITS.movingShapes) fail(dp, 'its moving part holds ' + n + ' shapes, more than ' + DECOR_LIMITS.movingShapes);
    if (cost > DECOR_LIMITS.movingCost) fail(dp, 'its moving part costs up to ' + cost + ' fills, more than ' + DECOR_LIMITS.movingCost);
  }
  /* The trophies (format 1.9): a decoration with a milestone fits a trophy place alone, and nothing
     else fits one; it is earned, so it has no price, and it hangs still; and each milestone has one
     trophy at most. */
  function trophyRules(pack) {
    const dp = key('pack', 'decorations'), of = {};
    for (const d of Object.keys(pack.decorations || {})) {
      const v = pack.decorations[d], p = key(dp, d);
      if (!has(v, 'milestone')) {
        if (v.fits.includes('trophy')) fail(key(p, 'fits'), 'fits a trophy place, which takes a decoration with a milestone');
        continue;
      }
      if (v.fits.length !== 1 || v.fits[0] !== 'trophy') fail(key(p, 'fits'), 'a trophy fits a trophy place and nothing else');
      if (has(v, 'price')) fail(key(p, 'price'), 'a trophy is earned, so it has no price');
      for (const k of ['anim', 'groups']) if (has(v, k)) fail(key(p, k), 'a trophy has no moving part');
      if (has(of, v.milestone)) fail(key(p, 'milestone'), v.milestone + ' already has a trophy, ' + of[v.milestone]);
      of[v.milestone] = d;
    }
  }
  /* The lent decorations (format 1.10): lent for a season, so never sold and never earned, and never
     hung in a trophy place. That none is given away by a preset, and that a season names them alone,
     is held with the presets. */
  function lentRules(pack) {
    const dp = key('pack', 'decorations');
    for (const d of Object.keys(pack.decorations || {})) {
      const v = pack.decorations[d], p = key(dp, d);
      if (!v.lent) continue;
      if (has(v, 'price')) fail(key(p, 'price'), 'a lent decoration is never sold');
      if (has(v, 'milestone')) fail(key(p, 'milestone'), 'a lent decoration is never earned');
      if (v.fits.includes('trophy')) fail(key(p, 'fits'), 'a lent decoration fits no trophy place');
    }
  }
  /* Whether a decoration of the pack's data has a moving part, by rule 4 of 1.6: one without is what
     compileDecoration gives a movingCost of 0. */
  const decorMoves = v => { const m = decorMotion(v); return v.shapes.some(s => decorMoving(s, m)); };
  function counts(pack) {
    const P = 'pack', items = pack.items || {}, ids = Object.keys(items), sums = {};
    if (ids.length > LIMITS.items) fail(key(P, 'items'), 'holds ' + ids.length + ' items, more than ' + LIMITS.items);
    for (const i of live(items)) {
      const s = sums[i] = itemSums(pack, items[i]), ip = key(key(P, 'items'), i);
      const w = s.stowed || { n: 0, cost: 0 }, n = s.parts.n + s.view.n + s.rest.n + w.n, c = s.parts.cost + s.view.cost + s.rest.cost + w.cost;
      if (n > LIMITS.itemShapes) fail(ip, 'holds ' + n + ' shapes in its parts and views, more than ' + LIMITS.itemShapes);
      if (c > LIMITS.itemCost) fail(ip, 'costs up to ' + c + ' fills in its parts and views, more than ' + LIMITS.itemCost);
    }
    let px = 0;
    eachShape(pack, s => { if (s.k === 'pix') px += s.rows.length * s.rows[0].length; });
    if (is11(pack)) eachWorldShape(pack, s => { if (s.k === 'pix') px += s.rows.length * s.rows[0].length; });
    if (px > LIMITS.pixPack) fail(P, 'holds ' + px + ' pixels in pix shapes, more than ' + LIMITS.pixPack);
    const decs = Object.keys(pack.decorations || {}), decor = {};
    // the lent ones (format 1.10) are counted apart from the rest
    const lents = decs.filter(d => pack.decorations[d].lent).length, rest = decs.length - lents;
    if (rest > LIMITS.decorations) fail(key(P, 'decorations'), 'holds ' + rest + ' decorations' + (is110(pack) ? ' that are not lent' : '') + ', more than ' + LIMITS.decorations);
    if (lents > LIMITS.lentDecorations) fail(key(P, 'decorations'), 'holds ' + lents + ' lent decorations, more than ' + LIMITS.lentDecorations);
    for (const d of decs) {
      // a lent decoration (format 1.10) costs at most LIMITS.lentCost, the room a lent place keeps
      const c = decor[d] = decorCost(pack, pack.decorations[d]), lent = !!pack.decorations[d].lent, most = lent ? LIMITS.lentCost : LIMITS.decorCost;
      if (c > most) fail(key(key(P, 'decorations'), d), 'costs up to ' + c + ' fills, more than ' + most + (lent ? ', the most a lent decoration may cost' : ''));
    }
    if (pack.defaults) {
      const d = pack.defaults, it = s => (has(d.items, s) ? { item: items[d.items[s]], sum: sums[d.items[s]] } : null);
      for (const b of Object.keys(pack.builds)) {
        const h = pack.builds[b].head, t = lookTotals({ items: it, head: { item: items[h], sum: sums[h] } }), dp = key(P, 'defaults');
        if (t.n > LIMITS.lookShapes) fail(dp, 'the default look draws ' + t.n + ' shapes with build ' + quote(b) + ', more than ' + LIMITS.lookShapes);
        if (t.cost > LIMITS.lookCost) fail(dp, 'the default look costs up to ' + t.cost + ' fills with build ' + quote(b) + ', more than ' + LIMITS.lookCost);
      }
      const problem = plumeProblem(items[d.items.plume], items[d.items.helmet]);
      if (problem) fail(key(P, 'defaults'), 'the default plume on the default helmet: ' + problem);
    }
    return { sums, decor, world: is11(pack) ? worldCounts(pack) : null };
  }
  /* The most shapes, and the most fills, a look draws for the knight in one frame, over every grip
     mode and helmet state: the body, the larger head group, the pauldrons, both arms and gauntlets,
     and the weapon or its stowed view, whichever is larger, since the two are never drawn in one
     frame, with the shield when the grip is one-handed. c.items(slot) gives { item, sum }, c.head
     the build's head item. */
  function lookTotals(c) {
    const g = (s, part, what) => { const x = c.items(s); return x && x.sum[part] ? x.sum[part][what] : 0; };
    const helmet = c.items('helmet'), main = c.items('main'), plume = !!(helmet && helmet.item.mounts);
    const one = !!(main && main.item.grip.kind === 'one');
    const t = what => {
      const headOn = g('hair', 'view', what) + (plume ? g('plume', 'parts', what) : 0) + g('helmet', 'parts', what);
      const headOff = c.head.sum.parts[what] + g('hair', 'parts', what);
      return ['back', 'legs', 'boots', 'torso', 'pauldrons', 'arms', 'gauntlets'].reduce((a, s) => a + g(s, 'parts', what), 0) + Math.max(g('main', 'parts', what), g('main', 'stowed', what))
        + Math.max(headOn, headOff) + (one ? g('off', 'parts', what) : 0);
    };
    return { n: t('n'), cost: t('cost') };
  }

  /* ---- Format 1.1: the world sections ----------------------------------------------------------

     Scenes, the cast, props, stamps, words, overlays, presets (worlds) and the reserved sounds,
     checked by the same steps as the rest and kept as data. read() compiles none of them: the scene
     compiler, world.js, compiles the scenes, the cast, the props, the words and the overlays of a
     loaded pack and draws from them. The closed lists those parts own are fixed here, under the
     names the format gives them, and exported as WORLD_LISTS. An effect is checked against its
     table and costed by its cost function from the effects library. */

  /* The contract's condition ids. device_down and memory_tight have no scene of their own: they
     are acted in the quiet scene of the moment, and from format 1.4 so is streaming. */
  const CONDITIONS = ['attack', 'wan_down', 'container_unhealthy', 'disk_full', 'backup_overdue', 'pi_silent', 'device_down', 'cpu_hot', 'memory_tight', 'ssh_session', 'updating', 'streaming', 'night'];
  const QUIET_CONDITIONS = ['device_down', 'memory_tight'], QUIET_CONDITIONS_14 = QUIET_CONDITIONS.concat(['streaming']);
  const quietConditions = m4 => (m4 ? QUIET_CONDITIONS_14 : QUIET_CONDITIONS);
  /* The acts (the engine's): what a round does, the events a scene can host,
     the predicates a layer can wait on, the marks where the engine draws in a scene's order, and
     the two moments a clock can start from. */
  const ROUND_ACTS = ['guard', 'look', 'sniff', 'yawn', 'train'];
  /* Format 1.4 adds the quench as a round's act: one loop of the scene's quench, at its stop. */
  const ROUND_ACTS_14 = ROUND_ACTS.concat(['quench']);
  const HOSTS = ['flies', 'crate', 'feast', 'foe'];
  /* The crate's width, the least a scene's crate span may be. */
  const CRATE_W = 60;
  const PREDICATES_14 = ['tv', 'inBed', 'helmOff', 'strike', 'day', 'night'];
  const MARKS_14 = ['things', 'rest', 'patron', 'sleeper', 'target', 'bubble'];
  /* Format 1.5 adds the predicates of the sky's phase and the weather, dawn, dusk and fair (day and
     night are named in every format), and the sky mark, where the sky shows through the backdrop. */
  const PREDICATES = PREDICATES_14.concat(['dawn', 'dusk', 'fair']);
  const MARKS = MARKS_14.concat(['sky']);
  const TRIGGERS = ['hit', 'strike'];
  /* The sky's lists (format 1.5): a sky set's phases, weather states and wind strengths, which it
     gives all of; the tones of its clouds, and of a weather state's wash over the sky, which may also
     be the fog's; what falls and in which layer; the kinds of a scene's lights; and of its smoke. */
  const SKY_PHASES = ['dawn', 'day', 'dusk', 'night'];
  const SKY_STATES = ['clear', 'cloud', 'overcast', 'fog', 'drizzle', 'rain', 'heavy_rain', 'sleet', 'snow', 'thunder'];
  const SKY_WINDS = ['calm', 'breezy', 'strong'];
  const CLOUD_TONES = ['fair', 'storm', 'snow'], WASH_TONES = CLOUD_TONES.concat(['fog']);
  const FALL_LAYERS = ['far', 'near'], FALL_KINDS = ['streak', 'pellet', 'flake'];
  const LIGHT_KINDS = ['lamp', 'fire', 'window'], SMOKE_KINDS = ['fire', 'torch'];
  /* The effects: drawings the engine owns, each named here and given its table of fields, its cost
     and its drawing by the effects library, effects.js (KW.effects). The page loads that file before
     this one; under Node this file asks for it beside itself, the first time a pack names an
     effect. */
  const EFFECTS = ['sky', 'stars', 'ridge', 'bricks', 'pines', 'tree', 'arch', 'shelf', 'stacks', 'tufts', 'pebbles', 'planks', 'rafters', 'horseshoe', 'hood', 'flame', 'candle', 'twinkle', 'drift', 'wander', 'coals', 'steam', 'flutes', 'crust', 'fingers', 'fringe', 'flicker', 'picture', 'burst'];
  /* The cast: roles, the engine's exits (all of them cartoon ones), the poses the foe player asks
     for, the patron's anchors, the critter's frames and the pet's poses. */
  const ROLES = ['patron', 'foe', 'critter', 'pet'];
  /* Format 1.9's role, a creature that a scene's stages play. It is in no preset's cast, which names
     a member of each of ROLES: a world's creatures are those its scenes' stages name. */
  const ROLES_19 = ROLES.concat(['creature']);
  const EXITS = ['poof'];
  const FOE_POSES = ['stand', 'climb', 'taunt0', 'taunt1', 'brace', 'hit'];
  /* The seventh pose, of a foe that fires (format 1.2), which the engine plays in place of the taunt;
     a foe's poses are the six, and aim when it gives it. */
  const FOE_AIM = 'aim';
  const foePoses = v => (has(v.poses, FOE_AIM) ? FOE_POSES.concat([FOE_AIM]) : FOE_POSES);
  const PATRON_ANCHORS = ['seat', 'eyes', 'mouth'];
  const MOUTHS = ['shut', 'open'];
  const FLAPS = ['flap0', 'flap1'];
  /* The pet's poses, as the engine's catch asks for them (engine.js): resting, settling after a
     catch, alert (two frames), stalking (two), the pounce, the landing, pleased, walking (two). */
  const PET_POSES = ['rest', 'settle', 'alert0', 'alert1', 'stalk0', 'stalk1', 'pounce', 'land', 'pleased', 'walk0', 'walk1'];
  /* A scene's stages (format 1.9): the conditions a stage may be for, and the limits of one. players
     and keys are the most of each a stage and a list of keys hold; way is the longest a way on or off
     takes, in ms; period a loop's least and greatest; min the greatest number a player may wait for;
     behind the most ranges a player has; x, y and edge the range of a key's place on the grid and of
     its distance from a screen edge; and poses the most poses a creature has. */
  const STAGED = ['attack', 'wan_down', 'container_unhealthy', 'disk_full'];
  const STAGE_LIMITS = freeze({ players: 6, keys: 32, way: 3000, period: [1000, 30000], min: 5, behind: 8, x: [-256, 1216], y: [-256, 856], edge: 256, poses: 12 });
  /* The fonts the engine ships. No font data travels in a pack. */
  const FONTS = ['vt323'];
  /* The kinds of device, the class the engine gives each, and each class's box: the most any kind
     of it may paint, x0, y0, x1, y1 from its base, as measured on today's drawings. */
  const PROP_KINDS = ['pi', 'camera', 'machine', 'vm', 'box'];
  const CLASS_OF = { pi: 'pie', camera: 'high', machine: 'ground', vm: 'ground', box: 'ground' };
  const CLASS_BOX = { pie: [-46, -107, 45, 33], high: [-34, -64, 32, 0], ground: [-66, -93, 56, 2] };
  /* Format 1.4's boxes: the ground class's 24 taller, room for the scrying crystal on its stool. A
     pack of 1.0 to 1.3 keeps the boxes above, so that a world whose places only just clear them is
     not refused. */
  const CLASS_BOX_14 = { pie: CLASS_BOX.pie, high: CLASS_BOX.high, ground: [-66, -117, 56, 2] };
  const classBox = m4 => (m4 ? CLASS_BOX_14 : CLASS_BOX);
  /* The television (format 1.4): the stands a scene may set it on, the box the set and its stand
     may fill from the middle of the stand's foot on the floor, x0, y0, x1, y1, and how far either
     side of the watcher's middle its boots reach, which the set keeps clear of at the spot. */
  const TV_STANDS = ['table', 'crate'], TV_BOX = [-56, -176, 56, 2], BOOTS = 52;
  /* The floor line on the grid, which the television stands on. */
  const FLOOR = 530;
  /* Each class's place, w by h: the ground class's wide enough for its box either side of the base. */
  const PLACE_SIZE = { pie: [88, 112], high: [88, 112], ground: [132, 112] };
  const PLACE_CLASS = { pie: 'pie', h1: 'high', h2: 'high', h3: 'high', g1: 'ground', g2: 'ground', g3: 'ground' };
  /* Words: the settings screen's labels, and the placeholders each part of the quiet line and each
     caption may use. */
  const LABELS = ['watcher', 'patron', 'build', 'tabard', 'plume', 'helmet', 'foe', 'critter', 'pet'];
  const QUIET_PARTS = { quiet: [], up: ['n'], backup: ['at'], ads: ['n', 'short'] };
  const CAPTIONS = { ip_banned: ['addr', 'jail'], import: ['title'], backup_done: ['at'] };
  /* The status colours' bands: hue from and to in degrees (crit's runs through 0), and the least
     and greatest contrast on black. sleep must also be darker than ok. */
  const LEVELS = { ok: [110, 160, 6, 21], warn: [28, 55, 6, 21], crit: [345, 15, 6, 21], info: [180, 215, 6, 21], sleep: [110, 160, 3, 6] };
  /* The set names a 1.1 pack's own palettes may not take: a tile's picks and the down lamp's reds,
     its red, the red at two thirds and its highlight (@lamp.down, @lamp.downLo, @lamp.downHi). */
  const WORLD_SETS = ['pick', 'lamp'];
  const LAMP_REF = /^@lamp\.(down|downLo|downHi)$/;
  const PLACEHOLDER = /\{([a-z]{1,16})\}/g;
  const TEMPLATE = /^[\x20-\x7e·]+$/;
  /* The named values of a scene, the range the checks assume for each (the screen at most three
     grid widths by two grid heights), and the grid unit the spots count in. */
  const SCENE_RANGE = freeze({ L: [-976, -16], R: [976, 1936], T: [-602, -2], W: [992, 2912] });
  /* The named values a scene's acts give its moving and over layers, and their ranges: targetDx, the
     pixels the training act moves the target's group by when it is struck, in a scene with a
     target; spot, the x in pixels of the spot the watcher stands at by the anvil (its spot times
     U), which the anvil's places count from, in a scene with an anvil; and pump (format 1.3), how
     far the bellows are pressed, 0 open and 1 pressed, in a scene with bellows. The coefficients of
     targetDx and spot may have three decimals, as the yard's lean, 713 + targetDx * 0.8, needs;
     pump's is the travel of a point of the bellows, a multiple of 1/8 within an offset. ACT_PART
     names the part each needs, and the reason a scene without it is refused with. */
  const ACT_RANGE = freeze({ targetDx: [-15, 15], spot: [150, 810], pump: [0, 1] });
  /* How many times the engine draws the stamp a weapon's rest names: once under each end of the
     blade, as the house's pegs. */
  const REST_STAMPS = 2;
  const ACT_PART = freeze({ targetDx: ['target', 'is the target\'s dx, and needs the scene\'s target'], spot: ['anvil', 'is the watcher\'s x at the anvil, and needs the scene\'s anvil'],
    pump: ['bellows', 'is how far the bellows are pressed, and needs the scene\'s bellows'] });
  const U = 5;
  const WORLD_LIMITS = freeze({ scenes: 16, cast: 16, props: 8, overlays: 8, words: 8, worlds: 8, stamps: 64, stampShapes: 64,
    layers: 32, tiles: 64, effects: 48, tileShapes: 32, stillShapes: 2000, frameShapes: 400, stillCost: 200000, frameCost: 16000,
    glows: 24, patronStill: 16000, patronState: 400, poseCost: 8000, sprite: 256, critterFrame: 200, kindStill: 4000, kindMoving: 600, coats: 8, spots: 16, floors: 8,
    mark: 184, offset: 2048, length: 4096,
    // format 1.5: sky sets in a pack; blits in one frame and pixel visits to repaint one state's
    // still layers, at the widest screen; and how many of each a sky set and a scene's sky, light
    // and ground may hold
    skies: 4, blits: 256, visits: 4000000, laidLedges: 128, laidCasters: 96, ledgeWidth: 2912, stops: 8, fall: 4, flashKeys: 8, lights: 8, casters: 32, ledges: 64, puddles: 8, sway: 4, swayRows: 600, smoke: 4 });
  /* Where a shape of the world sections is, for the reasons. */
  const WWHERE = { still: 'a still layer', moving: 'a moving layer', over: 'an over layer', pole: 'a pole', stamp: 'a stamp', patron: 'the cast', foe: 'the cast', critter: 'the cast', pet: 'the cast', creature: 'the cast', prop: 'a prop' };
  const LAYERED = ['still', 'moving', 'over'];

  /* ---- Step 5 for 1.1: fields ---- */

  function bool(v, path) { if (typeof v !== 'boolean') fail(path, 'must be true or false'); }
  /* A list of values from a closed list, each once. */
  function setOf(v, path, list, max) {
    arr(v, path, 0, max || list.length).forEach((x, i) => { oneOf(x, idx(path, i), list); if (v.indexOf(x) !== i) fail(idx(path, i), 'appears twice'); });
  }
  /* A scalar of a world section: a number, or a term object of c, named values, h ([seed, mod]:
     the engine's hash of the tile's x, modulo mod) and wave ([amp, div, phase]: amp times the sine
     of the scene's time in ms over div, plus phase). lo and hi bound c. Coordinates are multiples of
     1/8, and so are the coefficients of named values but targetDx's and spot's, which may have
     three decimals (pump's is a multiple of 1/8 within an offset, the travel of a point); an alpha
     (alpha true) may have three decimals and takes only c and wave. */
  function wscalar(v, path, lo, hi, alpha) {
    const n = alpha ? num : eighth;
    if (typeof v === 'number') { n(v, path, lo, hi); return; }
    if (!isObj(v)) fail(path, 'must be a number or a term object');
    for (const k of Object.keys(v)) {
      const p = key(path, k);
      if (k === 'c') n(v.c, p, lo, hi);
      else if (k === 'wave') wave(v.wave, p);
      else if (alpha) fail(p, 'an alpha takes only c and wave');
      else if (k === 'h') { if (!Array.isArray(v.h) || v.h.length !== 2) fail(p, 'must be [seed, mod]'); int(v.h[0], idx(p, 0), 0, 999); int(v.h[1], idx(p, 1), 2, 960); }
      else if (k === 'pump') eighth(v[k], p, -WORLD_LIMITS.offset, WORLD_LIMITS.offset);
      else if (has(ACT_RANGE, k)) num(v[k], p, -8, 8);
      else if (!TERM_NAME.test(k)) fail(p, 'is not a name');
      else eighth(v[k], p, -8, 8);
    }
  }
  function wave(v, path) {
    if (!Array.isArray(v) || v.length !== 3) fail(path, 'must be [amp, div, phase]');
    num(v[0], idx(path, 0), -512, 512); num(v[1], idx(path, 1), 1, 100000); num(v[2], idx(path, 2), -100, 100);
  }
  function wpoint(v, path, o) {
    if (!Array.isArray(v) || v.length !== 2) fail(path, 'must be a pair [x, y]');
    wscalar(v[0], idx(path, 0), -o, o); wscalar(v[1], idx(path, 1), -o, o);
  }
  const isColourName = c => typeof c === 'string' && (HEX.test(c) || REF.test(c) || LAMP_REF.test(c));
  /* One opaque colour: hex, or a reference. */
  function plainColour(v, path) { if (!isColourName(v)) fail(path, 'must be a hex colour or a reference such as "@base.k"'); }
  /* A mix, { mix: [a, b], k }: each channel of a moved towards b's by k and rounded, a and b each a
     hex colour or a single reference. */
  function mixColour(v, path) {
    obj(v, path, ['mix', 'k'], ['mix', 'k']);
    const mp = key(path, 'mix');
    if (!Array.isArray(v.mix) || v.mix.length !== 2) fail(mp, 'must be [colour, colour]');
    v.mix.forEach((c, i) => plainColour(c, idx(mp, i)));
    num(v.k, key(path, 'k'), 0, 1);
  }
  /* A contrast, { contrast: [a, b], on, band }: whichever of a and b stands out more from on by the
     WCAG ratio, b on a tie. a and b are each a hex colour, a single reference or a mix; on is a hex
     colour or a reference, and band, from 0, picks one band of on where on names a band list. No
     contrast holds another. */
  function contrastColour(v, path) {
    obj(v, path, ['contrast', 'on', 'band'], ['contrast', 'on']);
    const cp = key(path, 'contrast');
    if (!Array.isArray(v.contrast) || v.contrast.length !== 2) fail(cp, 'must be [colour, colour]');
    v.contrast.forEach((c, i) => {
      const p = idx(cp, i);
      if (isObj(c)) { if (!has(c, 'mix')) fail(p, 'must be a hex colour, a reference such as "@base.k" or a mix'); mixColour(c, p); } else plainColour(c, p);
    });
    plainColour(v.on, key(path, 'on'));
    if (has(v, 'band')) int(v.band, key(path, 'band'), 0, LIMITS.bands - 1);
  }
  /* A colour of a world section: as in 1.0, a mix or a contrast. */
  function wcolour(v, path) {
    if (typeof v === 'string') {
      if (isColourName(v)) return;
      fail(path, 'must be a hex colour, a reference such as "@base.k", a translucent colour, a mix or a contrast');
    }
    if (!isObj(v)) fail(path, 'must be a colour');
    if (has(v, 'mix')) { mixColour(v, path); return; }
    if (has(v, 'contrast')) { contrastColour(v, path); return; }
    if (has(v, 'drawn')) fail(path, 'a colour drawn and dressed is allowed only as an entry of a patron\'s palettes');
    obj(v, path, ['rgb', 'a'], ['rgb', 'a']);
    if (typeof v.rgb !== 'string' || !HEX.test(v.rgb)) fail(key(path, 'rgb'), 'must be a hex colour');
    num(v.a, key(path, 'a'), 0.01, 1);
  }
  function wfill(v, path) {
    if (!Array.isArray(v)) { wcolour(v, path); return; }
    arr(v, path, 1, LIMITS.bands);
    let prev = 0;
    for (let i = 0; i < v.length; i++) {
      const b = v[i], p = idx(path, i);
      if (!Array.isArray(b) || b.length !== 2) fail(p, 'must be a [fraction, colour] pair');
      if (typeof b[0] !== 'number' || !(b[0] > prev) || b[0] > 1) fail(idx(p, 0), 'fractions must rise from above 0 to 1');
      prev = b[0];
      wcolour(b[1], idx(p, 1));
    }
    if (prev !== 1) fail(path, 'the last fraction must be 1');
  }
  /* [seed, mod]: a shape in a tile drawn only where the hash of the tile's x, modulo mod, is 0. */
  function seedMod(v, path) {
    if (!Array.isArray(v) || v.length !== 2) fail(path, 'must be [seed, mod]');
    int(v[0], idx(path, 0), 0, 999); int(v[1], idx(path, 1), 2, 960);
  }
  function groupTable(v, path, o) {
    for (const g of table(v, path, LOCAL_ID, 0, LIMITS.groups, 'groups')) {
      obj(v[g], key(path, g), ['pivot'], ['pivot']);
      pair(v[g].pivot, key(key(path, g), 'pivot'), -o, o);
    }
  }

  const WSHAPE_KEYS = Object.assign({}, SHAPE_KEYS, { pix: SHAPE_KEYS.pix.concat('runs'), glow: ['p', 'r', 'colour', 'a'], dith: ['p', 'w', 'h', 'colour'],
    tile: ['step', 'phase', 'from', 'to', 'pick', 'shapes'], use: ['stamp', 'p'] });
  const WSHAPE_REQ = Object.assign({}, SHAPE_REQ, { glow: ['p', 'r', 'colour', 'a'], dith: ['p', 'w', 'h', 'colour'],
    tile: ['step', 'phase', 'from', 'to', 'shapes'], use: ['stamp', 'p'] });
  const WKINDS = KINDS.concat(['glow', 'dith', 'fx', 'use']);
  /* A shape of a world section. ctx: where (a key of WWHERE), wide (a scene's own coordinates, on
     the grid and out to the screen's edges), layer (in a layer of a scene), tile (inside a tile),
     groups (a group may be named). Points are pairs. */
  function wshape(s, path, ctx) {
    if (!isObj(s)) fail(path, 'must be an object');
    const kp = key(path, 'k'), top = ctx.layer && !ctx.tile, marks = ctx.minor >= 5 ? MARKS : MARKS_14;
    if (s.k === 'tile' && ctx.tile) fail(kp, 'a tile cannot hold a tile');
    if (top && !marks.includes(s.k) && MARKS.includes(s.k)) fail(kp, quote(s.k) + ' is a mark of format 1.5, and this pack is of format 1.' + ctx.minor);
    if ((s.k === 'tile' || marks.includes(s.k)) && !top) fail(kp, quote(s.k) + ' is allowed only in a layer of a scene, outside tiles');
    if (!WKINDS.includes(s.k) && !(top && (s.k === 'tile' || marks.includes(s.k)))) fail(kp, 'must be one of ' + WKINDS.concat(top ? ['tile'].concat(marks) : []).map(quote).join(', '));
    if (marks.includes(s.k)) { mark(s, path, ctx); return; }
    if (s.k === 'fx') { effect(s, path, ctx); return; }
    const extra = [].concat(ctx.groups ? ['g'] : [], ctx.tile ? ['only'] : [], ctx.where === 'patron' ? ['at'] : []);
    obj(s, path, ['k'].concat(WSHAPE_KEYS[s.k], extra), ['k'].concat(WSHAPE_REQ[s.k]));
    const O = ctx.wide ? WORLD_LIMITS.offset : 512, Lg = ctx.wide ? WORLD_LIMITS.length : 512;
    if (has(s, 'g')) id(s.g, key(path, 'g'), LOCAL_ID);
    if (has(s, 'at') && (typeof s.at !== 'string' || !ANCHOR_NAME.test(s.at))) fail(key(path, 'at'), 'must be an anchor name');
    if (has(s, 'only')) seedMod(s.only, key(path, 'only'));
    for (const f of ['p', 'p0', 'p1']) if (has(s, f)) wpoint(s[f], key(path, f), O);
    for (const f of ['w', 'h']) if (has(s, f)) wscalar(s[f], key(path, f), 0, Lg);
    if (has(s, 'r')) wscalar(s.r, key(path, 'r'), 0, s.k === 'glow' ? 512 : 256);
    for (const f of ['rx', 'ry']) if (has(s, f)) wscalar(s[f], key(path, f), 0, 256);
    for (const f of ['hw0', 'hw1']) if (has(s, f)) wscalar(s[f], key(path, f), 0, 64);
    if (has(s, 'clip')) {
      const cp = key(path, 'clip');
      if (!Array.isArray(s.clip) || s.clip.length !== 2) fail(cp, 'must be [top, bottom]');
      for (let i = 0; i < 2; i++) if (s.clip[i] !== null) wscalar(s.clip[i], idx(cp, i), -O, O);
    }
    if (has(s, 'a')) wscalar(s.a, key(path, 'a'), 0, 1, true);
    if (has(s, 'colour')) plainColour(s.colour, key(path, 'colour'));
    if (has(s, 'fill')) wfill(s.fill, key(path, 'fill'));
    if (s.k === 'poly') {
      arr(s.pts, key(path, 'pts'), 3, LIMITS.polyPoints).forEach((q, i) => wpoint(q, idx(key(path, 'pts'), i), O));
      oneOf(s.dir, key(path, 'dir'), ['rows', 'cols']);
    }
    if (s.k === 'pix') pixFields(s, path, wcolour);
    if (s.k === 'use') id(s.stamp, key(path, 'stamp'), LOCAL_ID);
    if (s.k === 'tile') {
      int(s.step, key(path, 'step'), 4, 960);
      int(s.phase, key(path, 'phase'), -960, 960);
      wscalar(s.from, key(path, 'from'), -O, O); wscalar(s.to, key(path, 'to'), -O, O);
      if (has(s, 'pick')) {
        const pp = key(path, 'pick');
        for (const n of table(s.pick, pp, ENTRY_NAME, 1, 8, 'picks')) {
          const q = key(pp, n);
          obj(s.pick[n], q, ['seed', 'of'], ['seed', 'of']);
          int(s.pick[n].seed, key(q, 'seed'), 0, 999);
          arr(s.pick[n].of, key(q, 'of'), 2, 16).forEach((c, i) => { if (typeof c !== 'string' || !HEX.test(c)) fail(idx(key(q, 'of'), i), 'must be a hex colour'); });
        }
      }
      arr(s.shapes, key(path, 'shapes'), 1, WORLD_LIMITS.tileShapes).forEach((t, i) => wshape(t, idx(key(path, 'shapes'), i), Object.assign({}, ctx, { tile: true })));
    }
  }
  /* A mark: where in a scene's order the engine draws something of its own. The things, the
     sleeper, the target and the speech bubble change each frame, so they go in a moving or over
     layer; the patron and the gear at rest go in any layer. The sky (format 1.5) clears the sky's
     box in the backdrop as it is painted, so it goes in a still layer. */
  function mark(s, path, ctx) {
    if (s.k === 'rest') {
      obj(s, path, ['k', 'slot', 'at'], ['k', 'slot', 'at']);
      oneOf(s.slot, key(path, 'slot'), ['helmet', 'main', 'off']);
      id(s.at, key(path, 'at'), LOCAL_ID);
    } else obj(s, path, ['k'], ['k']);
    if (['things', 'sleeper', 'target', 'bubble'].includes(s.k) && ctx.where === 'still') fail(key(path, 'k'), 'the ' + s.k + ' mark is drawn each frame, so it goes in a moving or over layer');
    if (s.k === 'sky' && ctx.where !== 'still') fail(key(path, 'k'), 'the sky mark is painted into the backdrop, so it goes in a still layer');
  }
  /* The effects library, or null where it cannot be had. */
  function effectsLib() {
    if (!KW.effects && typeof module === 'object' && module.exports && typeof require === 'function') {
      try { KW.effects = require('./effects.js'); } catch (e) { return null; }
    }
    return KW.effects || null;
  }
  /* The table of an effect of the engine's list: { fields, cost, glows }. */
  function effectOf(name, path) {
    const lib = effectsLib();
    if (!lib || !lib[name]) fail(path, 'cannot be checked: the engine\'s effects library (effects.js) is not loaded');
    return lib[name];
  }
  /* The kinds of an effect's fields that are scalars of the scene, and so may be term objects. */
  const FX_SCALARS = ['offset', 'length', 'term'];
  /* An effect, named from the engine's list, with the fields of its table (effects.js): each one the
     table names, of its kind and in its range; a field without a default is required. g and only
     are taken where any shape takes them. */
  function effect(s, path, ctx) {
    if (!has(s, 'fx')) fail(key(path, 'fx'), 'is missing');
    oneOf(s.fx, key(path, 'fx'), EFFECTS);
    const F = effectOf(s.fx, key(path, 'fx')).fields;
    for (const k of Object.keys(s)) {
      const p = key(path, k);
      if (k === 'k' || k === 'fx') continue;
      if (k === 'g') { if (!ctx.groups) fail(p, 'is not a field here'); id(s.g, p, LOCAL_ID); continue; }
      if (k === 'only') { if (!ctx.tile) fail(p, 'is not a field here'); seedMod(s.only, p); continue; }
      if (!has(F, k)) fail(p, 'is not a field of the effect ' + quote(s.fx));
    }
    for (const k of Object.keys(F)) if (!has(F[k], 'def') && !has(s, k)) fail(key(path, k), 'is missing');
    for (const k of Object.keys(F)) if (has(s, k)) fxField(s[k], key(path, k), F[k], ctx);
  }
  /* One field of an effect against its entry in the table. A scalar's c is held to its range here;
     the whole scalar is, at both ends, at rules. */
  function fxField(v, path, f, ctx) {
    const O = ctx.wide ? WORLD_LIMITS.offset : 512, Lg = ctx.wide ? WORLD_LIMITS.length : 512;
    switch (f.kind) {
      case 'point': wpoint(v, path, O); return;
      case 'offset': wscalar(v, path, -O, O); return;
      case 'length': wscalar(v, path, 0, Lg); return;
      case 'term': wscalar(v, path, f.lo, f.hi); return;
      case 'num': num(v, path, f.lo, f.hi); return;
      case 'int': int(v, path, f.lo, f.hi); return;
      case 'pair':
        if (!Array.isArray(v) || v.length !== 2) fail(path, 'must be a pair of numbers');
        v.forEach((x, i) => (f.int ? int : num)(x, idx(path, i), f.of[i][0], f.of[i][1]));
        return;
      case 'colour': plainColour(v, path); return;
      case 'colours': arr(v, path, f.min, f.max).forEach((c, i) => plainColour(c, idx(path, i))); return;
      case 'ints': arr(v, path, f.min, f.max).forEach((x, i) => int(x, idx(path, i), f.lo, f.hi)); return;
      default: oneOf(v, path, f.of);
    }
  }
  function shapeList(v, path, min, max, ctx) {
    arr(v, path, min, max).forEach((s, i) => wshape(s, idx(path, i), ctx));
  }
  /* A predicate a layer waits on: cond:<id>, or one of PREDICATES, either after a "!", and from
     format 1.11 own:<upgrade>, which holds while the upgrade of that local id is owned. minor is the
     pack's minor format: before 1.5 dawn, dusk and fair are refused by name, and before 1.11 own:. */
  function predicate(v, path, minor) {
    const name = typeof v === 'string' ? v.replace(/^!/, '') : '', list = minor >= 5 ? PREDICATES : PREDICATES_14;
    if (!list.includes(name) && PREDICATES.includes(name)) fail(path, quote(name) + ' is a predicate of format 1.5, and this pack is of format 1.' + minor);
    const own = ownOf(name);
    if (own && minor < 11) fail(path, quote(name) + ' is a predicate of format 1.11, and this pack is of format 1.' + minor);
    if (!(own || list.includes(name) || (name.startsWith('cond:') && CONDITIONS.includes(name.slice(5))))) {
      fail(path, 'must be a predicate: cond:<condition>, ' + (minor >= 11 ? 'own:<upgrade>, ' : '') + list.map(quote).join(', ') + ', each after an optional "!"');
    }
    return name;
  }
  /* The upgrade a predicate's name (its "!" taken off) waits on, own:<upgrade> of format 1.11, or ''
     for any other predicate. */
  const ownOf = name => (typeof name === 'string' && name.startsWith('own:') && LOCAL_ID.test(name.slice(4)) ? name.slice(4) : '');
  function wanim(a, path) {
    obj(a, path, ['period', 'loop', 'phase', 'tracks', 'ms', 'trigger'], ['period', 'loop', 'tracks']);
    if (has(a, 'ms')) bool(a.ms, key(path, 'ms'));
    const ms = a.ms === true;
    if (ms) int(a.period, key(path, 'period'), 200, 600000); else num(a.period, key(path, 'period'), 0.2, 600);
    bool(a.loop, key(path, 'loop'));
    if (has(a, 'phase')) num(a.phase, key(path, 'phase'), 0, 1);
    if (has(a, 'trigger')) {
      oneOf(a.trigger, key(path, 'trigger'), TRIGGERS);
      if (a.loop) fail(key(path, 'loop'), 'must be false: a triggered clock plays once');
    }
    const tp = key(path, 'tracks');
    arr(a.tracks, tp, 1, LIMITS.tracks).forEach((t, i) => {
      const p = idx(tp, i);
      if (isObj(t) && has(t, 'wave')) {
        obj(t, p, ['g', 'ch', 'wave', 'round'], ['g', 'ch', 'wave']);
        id(t.g, key(p, 'g'), LOCAL_ID);
        oneOf(t.ch, key(p, 'ch'), ['dx', 'dy']);
        wave(t.wave, key(p, 'wave'));
        if (has(t, 'round')) bool(t.round, key(p, 'round'));
      } else track(t, p, ms ? (v, q) => int(v, q, 0, a.period) : null);
    });
  }
  /* A layer of a scene; minor is the pack's minor format. */
  function layer(v, path, kind, minor) {
    const still = kind === 'still';
    obj(v, path, still ? ['when', 'shapes'] : ['when', 'groups', 'anim', 'shapes'], ['shapes']);
    if (has(v, 'when')) {
      const wp = key(path, 'when'), seen = [];
      arr(v.when, wp, 1, 8).forEach((w, i) => { const n = predicate(w, idx(wp, i), minor); if (seen.includes(n)) fail(idx(wp, i), 'names a predicate already named'); seen.push(n); });
    }
    if (has(v, 'groups')) groupTable(v.groups, key(path, 'groups'), WORLD_LIMITS.offset);
    if (has(v, 'anim')) wanim(v.anim, key(path, 'anim'));
    shapeList(v.shapes, key(path, 'shapes'), 1, still ? WORLD_LIMITS.stillShapes : WORLD_LIMITS.frameShapes, { where: kind, wide: true, layer: true, groups: !still, minor });
  }
  function gridPair(v, path) { pair(v, path, -WORLD_LIMITS.offset, WORLD_LIMITS.offset); }
  function ms(v, path) { int(v, path, 1, 600000); }
  function thingPlace(v, path) {
    obj(v, path, ['cls', 'kind', 'x', 'y', 'w', 'h', 'front', 'flip', 'pole'], ['cls', 'kind', 'x', 'y', 'w', 'h']);
    oneOf(v.cls, key(path, 'cls'), ['pie', 'high', 'ground']);
    oneOf(v.kind, key(path, 'kind'), FITS);
    int(v.x, key(path, 'x'), 0, 960); int(v.y, key(path, 'y'), 0, 600);
    const size = PLACE_SIZE[v.cls];
    if (v.w !== size[0]) fail(key(path, 'w'), 'must be ' + size[0] + ': a ' + v.cls + ' place is ' + size[0] + ' by ' + size[1]);
    if (v.h !== size[1]) fail(key(path, 'h'), 'must be ' + size[1] + ': a ' + v.cls + ' place is ' + size[0] + ' by ' + size[1]);
    for (const f of ['front', 'flip']) if (has(v, f)) bool(v[f], key(path, f));
    if (has(v, 'pole')) int(v.pole, key(path, 'pole'), 0, 600);
  }
  /* A rest: a place a rest view fits ({ kind, x, y, w, h }), or a frame the weapon lies on
     ({ x, y, a }, a the angle: "upright", "flat" or a number of radians), which may name a stamp
     of the pack, the scene's own pegs or rack drawn under the weapon. Either may count its x from
     the watcher's spot. */
  function restPlace(v, path) {
    if (isObj(v) && has(v, 'kind')) {
      obj(v, path, ['kind', 'x', 'y', 'w', 'h', 'from'], ['kind', 'x', 'y', 'w', 'h']);
      oneOf(v.kind, key(path, 'kind'), FITS);
      int(v.w, key(path, 'w'), 1, LIMITS.box); int(v.h, key(path, 'h'), 1, LIMITS.box);
    } else {
      obj(v, path, ['x', 'y', 'a', 'from', 'stamp'], ['x', 'y', 'a']);
      if (typeof v.a !== 'number' && v.a !== 'upright' && v.a !== 'flat') fail(key(path, 'a'), 'must be "upright", "flat" or a number of radians');
      if (has(v, 'stamp')) id(v.stamp, key(path, 'stamp'), LOCAL_ID);
      if (typeof v.a === 'number') num(v.a, key(path, 'a'), -3.142, 3.142);
    }
    int(v.x, key(path, 'x'), -960, 960); int(v.y, key(path, 'y'), 0, 600);
    if (has(v, 'from') && v.from !== 'spot') fail(key(path, 'from'), 'must be "spot"');
  }
  const SCENE_KEYS = ['name', 'spot', 'rounds', 'quiet', 'can', 'hosts', 'helmet', 'weapon', 'still', 'moving', 'over', 'things', 'rests', 'decor',
    'bed', 'screen', 'seat', 'anvil', 'target', 'foe', 'crate', 'pole', 'sound', 'companion'];
  const SCENE_REQ = ['name', 'spot', 'rounds', 'quiet', 'can', 'hosts', 'helmet', 'weapon', 'still', 'moving', 'over', 'things'];
  /* The parts of a scene format 1.3 adds: the quench, the quiet act at a forge and a water barrel,
     and the bellows, the act of the CPU running hot. */
  const SCENE_KEYS_13 = ['quench', 'bellows'];
  /* The part of a scene format 1.4 adds: where the television stands while something streams. */
  const SCENE_KEYS_14 = ['tv'];
  /* The parts of a scene format 1.5 adds: where its sky shows, what lights it and casts shadows,
     and where the weather lands. */
  const SCENE_KEYS_15 = ['sky', 'light', 'ground'];
  /* The part of a scene format 1.7 adds: the realm's, which holds its counting corner in 1.7, where
     the ledger and the coffer stand, and its tally's nail from 1.8. */
  const SCENE_KEYS_17 = ['realm'];
  /* The part of a scene format 1.9 adds: the creatures that play in it, by condition. */
  const SCENE_KEYS_19 = ['stages'];
  /* A scene's stages (format 1.9), by condition: the creatures that play while the scene acts it, each
     with a way on, a loop and a way off; tv false, which puts the scene's television away meanwhile;
     and the pet's part. Whether the keys run on from each other, and whom and what they name, is
     checked at rules and at references. */
  function sceneStages(v, path) {
    const L = STAGE_LIMITS, one = (x, p, want) => { if (x !== want) fail(p, 'must be ' + want + ', or left out'); };
    obj(v, path, STAGED, []);
    // a pose, or two of them by turns, [a, b, ms]
    const pose = (x, p, named) => {
      if (!Array.isArray(x)) { named(x, p); return; }
      if (x.length !== 3) fail(p, 'must be a pose, or two by turns, [a, b, ms]');
      named(x[0], idx(p, 0)); named(x[1], idx(p, 1)); int(x[2], idx(p, 2), 40, 5000);
    };
    // a place across the screen: a column of the grid, or a distance from an edge of the screen
    const across = (x, p) => {
      if (Number.isInteger(x)) { int(x, p, L.x[0], L.x[1]); return; }
      const ks = isObj(x) ? Object.keys(x) : [], e = has(isObj(x) ? x : {}, 'L') ? 'L' : 'R';
      if (ks.length !== 2 || !ks.includes('c') || x[e] !== 1) fail(p, 'must be a whole number, or the screen\'s edge, { L: 1, c } or { R: 1, c }');
      int(x.c, key(p, 'c'), -L.edge, L.edge);
    };
    // a key of a creature's, and of the pet's, its time at most max
    const placed = max => (k, p) => {
      if (!Array.isArray(k) || k.length < 4 || k.length > 5) fail(p, 'must be [ms, x, y, pose] or [ms, x, y, pose, { flip, alpha }]');
      int(k[0], idx(p, 0), 0, max); across(k[1], idx(p, 1)); int(k[2], idx(p, 2), L.y[0], L.y[1]); pose(k[3], idx(p, 3), (x, q) => id(x, q, LOCAL_ID));
      if (k.length < 5) return;
      const q = idx(p, 4);
      obj(k[4], q, ['flip', 'alpha'], []);
      if (has(k[4], 'flip')) one(k[4].flip, key(q, 'flip'), true);
      if (has(k[4], 'alpha')) num(k[4].alpha, key(q, 'alpha'), 0, 1);
    };
    const posed = max => (k, p) => {
      if (!Array.isArray(k) || k.length !== 2) fail(p, 'must be [ms, pose]');
      int(k[0], idx(p, 0), 0, max); pose(k[1], idx(p, 1), (x, q) => oneOf(x, q, PET_POSES));
    };
    // the way on, the loop and the way off
    const part = (x, p, form) => {
      for (const k of ['on', 'off']) arr(x[k], key(p, k), 1, L.keys).forEach((z, i) => form(L.way)(z, idx(key(p, k), i)));
      const lp = key(p, 'loop'), kp = key(lp, 'keys');
      obj(x.loop, lp, ['period', 'keys'], ['period', 'keys']);
      int(x.loop.period, key(lp, 'period'), L.period[0], L.period[1]);
      arr(x.loop.keys, kp, 2, L.keys).forEach((z, i) => form(L.period[1])(z, idx(kp, i)));
    };
    for (const c of Object.keys(v)) {
      const st = v[c], sp = key(path, c), pp = key(sp, 'players');
      obj(st, sp, ['players', 'tv', 'pet'], ['players']);
      if (has(st, 'tv')) one(st.tv, key(sp, 'tv'), false);
      arr(st.players, pp, 1, L.players).forEach((a, i) => {
        const p = idx(pp, i);
        obj(a, p, ['who', 'on', 'loop', 'off', 'min', 'when', 'front', 'behind', 'bob', 'glow'], ['who', 'on', 'loop', 'off']);
        id(a.who, key(p, 'who'), LOCAL_ID);
        part(a, p, placed);
        if (has(a, 'min')) int(a.min, key(p, 'min'), 1, L.min);
        if (has(a, 'when')) oneOf(a.when, key(p, 'when'), ['day', 'night']);
        if (has(a, 'front')) one(a.front, key(p, 'front'), true);
        if (has(a, 'behind')) arr(a.behind, key(p, 'behind'), 1, L.behind).forEach((b, j) => tuple(b, idx(key(p, 'behind'), j), '[x0, x1, y]', [gridInt, gridInt, gridInt]));
        if (has(a, 'bob')) tuple(a.bob, key(p, 'bob'), '[px, ms]', [inInt(1, 8), inInt(500, 10000)]);
        if (has(a, 'glow')) tuple(a.glow, key(p, 'glow'), '[dx, dy, r, colour, alpha]', [inInt(-256, 256), inInt(-256, 256), inInt(1, 256), plainColour, inNum(0, 1)]);
      });
      if (has(st, 'pet')) { obj(st.pet, key(sp, 'pet'), ['on', 'loop', 'off'], ['on', 'loop', 'off']); part(st.pet, key(sp, 'pet'), posed); }
    }
  }
  /* A scene. minor is the pack's minor format: 1.3 or later alone takes the parts of SCENE_KEYS_13,
     1.4 SCENE_KEYS_14 and the round act quench, 1.5 SCENE_KEYS_15, 1.7 SCENE_KEYS_17, whose realm is
     the tally's nail from 1.8 and may give the lectern's foot from 1.9, and 1.9 SCENE_KEYS_19. */
  function scene(v, path, minor) {
    const m4 = minor >= 4;
    obj(v, path, SCENE_KEYS.concat(minor >= 3 ? SCENE_KEYS_13 : [], m4 ? SCENE_KEYS_14 : [], minor >= 5 ? SCENE_KEYS_15 : [], minor >= 7 ? SCENE_KEYS_17 : [], minor >= 9 ? SCENE_KEYS_19 : []), SCENE_REQ);
    const f = k => key(path, k);
    if (has(v, 'realm')) {
      // format 1.8: the tally's nail, the top middle of its box on the grid, as a hang place's; from
      // 1.9 the lectern's foot beside it, which a scene may leave out; 1.7: the foot of each of the
      // corner's two, its bottom middle, as a floor place's
      const p = f('realm'), ks = minor >= 8 ? ['tally'] : ['ledger', 'coffer'];
      obj(v.realm, p, minor >= 9 ? ks.concat(['lectern']) : ks, ks);
      for (const k of Object.keys(v.realm)) {
        const q = key(p, k);
        obj(v.realm[k], q, ['x', 'y'], ['x', 'y']);
        int(v.realm[k].x, key(q, 'x'), 0, 960); int(v.realm[k].y, key(q, 'y'), 0, 600);
      }
    }
    if (has(v, 'stages')) sceneStages(v.stages, f('stages'));
    if (has(v, 'sky')) sceneSky(v.sky, f('sky'));
    if (has(v, 'light')) sceneLight(v.light, f('light'));
    if (has(v, 'ground')) sceneGround(v.ground, f('ground'));
    text(v.name, f('name'), 1, 32);
    int(v.spot, f('spot'), 30, 162);
    arr(v.rounds, f('rounds'), 1, 6).forEach((r, i) => {
      const p = idx(f('rounds'), i);
      obj(r, p, ['x', 'act', 'dur'], ['x', 'act', 'dur']);
      int(r.x, key(p, 'x'), 30, 162); oneOf(r.act, key(p, 'act'), m4 ? ROUND_ACTS_14 : ROUND_ACTS); int(r.dur, key(p, 'dur'), 2, 120);
    });
    if (has(v, 'tv')) {
      // the television's middle on the grid, what it stands on (none where the scene draws its own
      // set, as the house's screen), and the watcher's spot while watching it, as spot; without
      // watch the watcher never goes to it
      const p = f('tv');
      obj(v.tv, p, ['x', 'stand', 'watch'], ['x', 'stand']);
      int(v.tv.x, key(p, 'x'), 0, 960); oneOf(v.tv.stand, key(p, 'stand'), TV_STANDS.concat(['none']));
      if (has(v.tv, 'watch')) int(v.tv.watch, key(p, 'watch'), 30, 162);
    }
    bool(v.quiet, f('quiet'));
    setOf(v.can, f('can'), CONDITIONS);
    setOf(v.hosts, f('hosts'), HOSTS);
    oneOf(v.helmet, f('helmet'), ['on', 'off']);
    oneOf(v.weapon, f('weapon'), ['held', 'away']);
    for (const k of LAYERED) arr(v[k], f(k), 0, WORLD_LIMITS.layers).forEach((l, i) => layer(l, idx(f(k), i), k, minor));
    obj(v.things, f('things'), Object.keys(PLACE_CLASS), Object.keys(PLACE_CLASS));
    for (const k of Object.keys(PLACE_CLASS)) thingPlace(v.things[k], key(f('things'), k));
    if (has(v, 'rests')) for (const r of table(v.rests, f('rests'), LOCAL_ID, 0, 8, 'rests')) restPlace(v.rests[r], key(f('rests'), r));
    if (has(v, 'decor')) for (const d of table(v.decor, f('decor'), LOCAL_ID, 0, DECOR_LIMITS.places, 'places')) {
      const p = key(f('decor'), d), x = v.decor[d];
      obj(x, p, ['kind', 'x', 'y', 'w', 'h'].concat(minor >= 10 ? ['lent', 'still'] : []), ['kind', 'x', 'y', 'w', 'h']);
      placeKind(x.kind, key(p, 'kind'), minor);
      int(x.x, key(p, 'x'), 0, 960); int(x.y, key(p, 'y'), 0, 600); int(x.w, key(p, 'w'), 1, LIMITS.box); int(x.h, key(p, 'h'), 1, LIMITS.box);
      // format 1.10: a lent place takes lent decorations alone, and a still one those with no moving part
      if (has(x, 'lent')) trueMark(x.lent, key(p, 'lent'));
      if (has(x, 'still')) { trueMark(x.still, key(p, 'still')); if (!has(x, 'lent')) fail(key(p, 'still'), 'is given without lent'); }
    }
    if (has(v, 'bed')) {
      obj(v.bed, f('bed'), ['head', 'blanket', 'zeds'], ['head', 'blanket', 'zeds']);
      gridPair(v.bed.head, key(f('bed'), 'head')); id(v.bed.blanket, key(f('bed'), 'blanket'), LOCAL_ID); gridPair(v.bed.zeds, key(f('bed'), 'zeds'));
    }
    if (has(v, 'screen')) {
      const p = f('screen');
      // glow is reserved, and not read: the screen's light is a glow of the scene's own
      obj(v.screen, p, ['group', 'glow'], ['group']);
      id(v.screen.group, key(p, 'group'), LOCAL_ID);
      if (has(v.screen, 'glow')) {
        if (!Array.isArray(v.screen.glow) || v.screen.glow.length !== 3) fail(key(p, 'glow'), 'must be [x, y, r]');
        gridPair(v.screen.glow.slice(0, 2), key(p, 'glow')); eighth(v.screen.glow[2], idx(key(p, 'glow'), 2), 1, 512);
      }
    }
    if (has(v, 'seat')) {
      const p = f('seat');
      obj(v.seat, p, ['x', 'y', 'bubble', 'turn', 'mouth'], ['x', 'y', 'bubble', 'turn', 'mouth']);
      int(v.seat.x, key(p, 'x'), 0, 960); int(v.seat.y, key(p, 'y'), 0, 600);
      gridPair(v.seat.bubble, key(p, 'bubble')); ms(v.seat.turn, key(p, 'turn')); ms(v.seat.mouth, key(p, 'mouth'));
    }
    if (has(v, 'anvil')) {
      // spark is reserved, and not read: the hammer's sparks are a burst of the scene's own
      obj(v.anvil, f('anvil'), ['rest', 'spark'], ['rest']);
      id(v.anvil.rest, key(f('anvil'), 'rest'), LOCAL_ID);
      if (has(v.anvil, 'spark')) gridPair(v.anvil.spark, key(f('anvil'), 'spark'));
    }
    if (has(v, 'quench')) {
      // where the blade goes into the water, its y the water's face, and where the watcher stands
      // at the fire and at the water
      const p = f('quench');
      obj(v.quench, p, ['water', 'stand'], ['water', 'stand']);
      if (!Array.isArray(v.quench.water) || v.quench.water.length !== 2) fail(key(p, 'water'), 'must be a pair [x, y]');
      int(v.quench.water[0], idx(key(p, 'water'), 0), 0, 960); int(v.quench.water[1], idx(key(p, 'water'), 1), 0, 600);
      if (!Array.isArray(v.quench.stand) || v.quench.stand.length !== 2) fail(key(p, 'stand'), 'must be a pair [fire, water]');
      int(v.quench.stand[0], idx(key(p, 'stand'), 0), 0, 960); int(v.quench.stand[1], idx(key(p, 'stand'), 1), 0, 960);
    }
    if (has(v, 'bellows')) {
      // where the watcher stands, the middle of the handle's crossbar open, how far it travels down
      // pressed, and the pump's period, 2 pi times div ms, the period of a wave of that div
      const p = f('bellows');
      obj(v.bellows, p, ['stand', 'handle', 'travel', 'div'], ['stand', 'handle', 'travel', 'div']);
      int(v.bellows.stand, key(p, 'stand'), 0, 960);
      if (!Array.isArray(v.bellows.handle) || v.bellows.handle.length !== 2) fail(key(p, 'handle'), 'must be a pair [x, y]');
      int(v.bellows.handle[0], idx(key(p, 'handle'), 0), 0, 960); int(v.bellows.handle[1], idx(key(p, 'handle'), 1), 0, 600);
      int(v.bellows.travel, key(p, 'travel'), 1, 120); int(v.bellows.div, key(p, 'div'), 32, 10000);
    }
    if (has(v, 'target')) {
      const p = f('target');
      obj(v.target, p, ['group', 'hitAt', 'every'], ['group', 'hitAt', 'every']);
      id(v.target.group, key(p, 'group'), LOCAL_ID); int(v.target.hitAt, key(p, 'hitAt'), 0, 600000); ms(v.target.every, key(p, 'every'));
    }
    if (has(v, 'crate')) {
      // the stretch of floor an import's crate may land on, 60 wide at the least, the crate's width
      const p = f('crate');
      obj(v.crate, p, ['span'], ['span']);
      const sp = key(p, 'span');
      if (!Array.isArray(v.crate.span) || v.crate.span.length !== 2) fail(sp, 'must be [from, to]');
      int(v.crate.span[0], idx(sp, 0), 0, 960); int(v.crate.span[1], idx(sp, 1), 0, 960);
      if (v.crate.span[1] - v.crate.span[0] < CRATE_W) fail(sp, 'must be ' + CRATE_W + ' wide at the least, the crate\'s width, from ' + v.crate.span[0] + ' to ' + v.crate.span[1]);
    }
    if (has(v, 'foe')) {
      const p = f('foe'), z = v.foe;
      obj(z, p, ['side', 'spans', 'wall'], ['side', 'spans']);
      if (z.side !== 1 && z.side !== -1) fail(key(p, 'side'), 'must be 1 or -1');
      arr(z.spans, key(p, 'spans'), 1, 4).forEach((s, i) => {
        const q = idx(key(p, 'spans'), i);
        if (!Array.isArray(s) || s.length !== 2) fail(q, 'must be [from, to]');
        int(s[0], idx(q, 0), 0, 960); int(s[1], idx(q, 1), 0, 960);
      });
      if (has(z, 'wall')) {
        const w = key(p, 'wall');
        obj(z.wall, w, ['period', 'offset', 'high', 'low'], ['period', 'offset', 'high', 'low']);
        int(z.wall.period, key(w, 'period'), 2, 960); int(z.wall.offset, key(w, 'offset'), -960, 960);
        if (!Array.isArray(z.wall.high) || z.wall.high.length !== 2) fail(key(w, 'high'), 'must be [width, y]');
        int(z.wall.high[0], idx(key(w, 'high'), 0), 1, 960); int(z.wall.high[1], idx(key(w, 'high'), 1), 0, 600);
        int(z.wall.low, key(w, 'low'), 0, 600);
      }
    }
    if (has(v, 'pole')) shapeList(v.pole, f('pole'), 1, 16, { where: 'pole' });
    for (const k of ['sound', 'companion']) if (has(v, k) && !isObj(v[k])) fail(f(k), 'must be an object');
  }
  /* ---- Step 5 for 1.5: the sky set, and a scene's sky, light and ground ----

     Nothing here runs: every field is a number, a hex colour, a pair or a word from a closed list.
     The engine's sky library, sky.js (KW.sky), works out what a sky set draws over a scene at the
     counts step; the page loads it before this file, and under Node this file asks for it beside
     itself, the first time a pack gives a scene a sky or a light. */
  function skyLib() {
    if (!KW.sky && typeof module === 'object' && module.exports && typeof require === 'function') {
      try { KW.sky = require('./sky.js'); } catch (e) { return null; }
    }
    return KW.sky || null;
  }
  function hexColour(v, path) { if (typeof v !== 'string' || !HEX.test(v)) fail(path, 'must be a hex colour'); }
  /* A fixed list of values, as form says it, each checked by its own function. */
  function tuple(v, path, form, checks) {
    if (!Array.isArray(v) || v.length !== checks.length) fail(path, 'must be ' + form);
    checks.forEach((c, i) => c(v[i], idx(path, i)));
  }
  const inNum = (lo, hi) => (v, p) => num(v, p, lo, hi), inInt = (lo, hi) => (v, p) => int(v, p, lo, hi);
  const gridInt = inInt(-WORLD_LIMITS.offset, WORLD_LIMITS.offset);
  /* [colour, strength]: a hex colour and how strong it is, 0 to 1. */
  const tint = (v, path) => tuple(v, path, '[colour, strength]', [hexColour, inNum(0, 1)]);
  /* A scalar of a scene's sky, light or ground: a number, or a term object of c and the screen's
     edges L, R, T and W, each a multiple of 1/8. lo and hi bound c here; the whole scalar is held to
     its range at both ends at rules. */
  function sscalar(v, path, lo, hi) {
    if (typeof v === 'number') { eighth(v, path, lo, hi); return; }
    if (!isObj(v)) fail(path, 'must be a number or a term object');
    for (const k of Object.keys(v)) {
      const p = key(path, k);
      if (k === 'c') eighth(v.c, p, lo, hi);
      else if (has(SCENE_RANGE, k)) eighth(v[k], p, -8, 8);
      else fail(p, 'is not a term here: a scalar of a scene\'s sky, light or ground takes c, L, R, T and W alone');
    }
  }
  const soff = (v, p) => sscalar(v, p, -WORLD_LIMITS.offset, WORLD_LIMITS.offset), slen = (v, p) => sscalar(v, p, 0, WORLD_LIMITS.length);
  const spair = (v, p) => tuple(v, p, 'a pair [x, y]', [soff, soff]);
  /* Stops [f, colour], f from 0 to 1 and rising; whole, a sky's stops from top to bottom, the first
     at 0 and the last at 1. */
  function stops(v, path, min, whole) {
    arr(v, path, min, WORLD_LIMITS.stops);
    let prev = -1;
    v.forEach((s, i) => {
      const p = idx(path, i);
      tuple(s, p, 'a [fraction, colour] pair', [inNum(0, 1), hexColour]);
      if (!(s[0] > prev)) fail(idx(p, 0), 'the fractions must rise');
      prev = s[0];
    });
    if (whole && v[0][0] !== 0) fail(idx(idx(path, 0), 0), 'the first fraction must be 0');
    if (whole && prev !== 1) fail(path, 'the last fraction must be 1');
  }
  /* Each listed field of an object, if given, by its own function. */
  function each(v, path, checks) { for (const k of Object.keys(checks)) if (has(v, k)) checks[k](v[k], key(path, k)); }
  const orNull = fn => (v, p) => { if (v !== null) fn(v, p); };

  const PHASE_KEYS = ['stops', 'stars', 'starsTop', 'moon', 'sun', 'lamps', 'fire', 'grade', 'cloud', 'rain', 'snow', 'lying', 'fog', 'shadow', 'reflect', 'window'];
  const PHASE_REQ = ['stops', 'cloud', 'rain', 'snow', 'lying', 'fog', 'shadow', 'reflect', 'window'];
  const STATE_KEYS = ['stars', 'moon', 'sun', 'ambient', 'sky', 'grade', 'clouds', 'haze', 'banks', 'fall', 'splash', 'pane', 'wets', 'settle', 'flash'];
  /* A wind strength's fields and the range of each: the rain's slant, the snow's drift and sway,
     the clouds' speed, the flames' lean, the smoke's push, the fall's speed factor, the trees' sway. */
  const WIND_RANGE = { slant: [-2, 2], drift: [0, 4], sway: [0, 16], cloud: [0, 60], lean: [0, 1], push: [0, 120], speed: [0.5, 2], trees: [0, 12] };
  /* The slow changes, in minutes of the wall's own time. */
  const SLOW_RANGE = { fade: [0.25, 10], snowBuild: [1, 600], snowMelt: [1, 600], wet: [1, 120], dry: [1, 600], rainbow: [0, 120] };
  function skyPhase(v, path, phase) {
    obj(v, path, PHASE_KEYS, PHASE_REQ);
    if (v.stops === null) { if (phase !== 'night') fail(key(path, 'stops'), 'may be null only in night'); } else stops(v.stops, key(path, 'stops'), 2, true);
    each(v, path, { stars: inNum(0, 1), starsTop: inNum(0, 1), moon: inNum(0, 1), sun: bool, lamps: bool, fire: inNum(0, 1),
      grade: orNull((g, p) => {
        obj(g, p, ['gamma', 'gain', 'sat', 'air'], ['gamma', 'gain', 'sat']);
        num(g.gamma, key(p, 'gamma'), 0.5, 3);
        tuple(g.gain, key(p, 'gain'), 'three gains [r, g, b]', [inNum(0.5, 1.5), inNum(0.5, 1.5), inNum(0.5, 1.5)]);
        num(g.sat, key(p, 'sat'), 0, 2);
        if (has(g, 'air')) tint(g.air, key(p, 'air'));
      }),
      cloud: (c, p) => { obj(c, p, CLOUD_TONES, CLOUD_TONES); for (const t of CLOUD_TONES) tuple(c[t], key(p, t), '[light, shade], two hex colours', [hexColour, hexColour]); },
      rain: hexColour, snow: hexColour, lying: hexColour, fog: hexColour, shadow: hexColour, reflect: hexColour, window: tint });
  }
  function sunAt(v, path) {
    obj(v, path, ['r', 'core', 'rim', 'bloom', 'halo', 'band'], ['r', 'core', 'rim', 'bloom', 'halo']);
    num(v.r, key(path, 'r'), 4, 96);
    hexColour(v.core, key(path, 'core')); hexColour(v.rim, key(path, 'rim'));
    tuple(v.bloom, key(path, 'bloom'), '[colour, strength, reach]', [hexColour, inNum(0, 1), inNum(8, 480)]);
    tuple(v.halo, key(path, 'halo'), '[colour, strength, size]', [hexColour, inNum(0, 1), inNum(0.5, 4)]);
    if (has(v, 'band')) tint(v.band, key(path, 'band'));
  }
  function weatherState(v, path) {
    obj(v, path, STATE_KEYS, []);
    // ambient: the strength of the faint, soft shadow the open sky's light leaves under everything
    // outdoors, where no sun, moon, lamp or flash throws a stronger one
    each(v, path, { stars: inNum(0, 1), moon: inNum(0, 1), sun: inNum(0, 1), ambient: inNum(0, 0.5),
      sky: orNull((s, p) => tuple(s, p, '[tone, strength]', [(t, q) => oneOf(t, q, WASH_TONES), inNum(0, 1)])),
      grade: orNull((g, p) => { obj(g, p, ['mul', 'sat', 'lift'], []); each(g, p, { mul: inNum(0, 1.5), sat: inNum(0, 2), lift: inNum(0, 1) }); }),
      clouds: orNull((c, p) => {
        obj(c, p, ['per', 'tone', 'size'], ['per', 'tone', 'size']);
        num(c.per, key(p, 'per'), 0, 16); oneOf(c.tone, key(p, 'tone'), CLOUD_TONES);
        tuple(c.size, key(p, 'size'), '[least, greatest]', [inNum(0.2, 3), inNum(0.2, 3)]);
      }),
      haze: orNull((h, p) => tuple(h, p, '[top, bottom]', [inNum(0, 1), inNum(0, 1)])),
      banks: orNull((b, p) => { obj(b, p, ['far', 'near'], ['far', 'near']); int(b.far, key(p, 'far'), 0, 16); int(b.near, key(p, 'near'), 0, 16); }),
      fall: (l, p) => arr(l, p, 0, WORLD_LIMITS.fall).forEach((x, i) => {
        const q = idx(p, i), all = ['layer', 'kind', 'per', 'len', 'speed', 'a'];
        obj(x, q, all, all);
        oneOf(x.layer, key(q, 'layer'), FALL_LAYERS); oneOf(x.kind, key(q, 'kind'), FALL_KINDS);
        num(x.per, key(q, 'per'), 0, 10); num(x.len, key(q, 'len'), 1, 32); num(x.speed, key(q, 'speed'), 1, 1000); num(x.a, key(q, 'a'), 0, 1);
      }),
      splash: inNum(0, 120), pane: inNum(0, 40), wets: bool, settle: bool,
      flash: (x, p) => {
        const all = ['every', 'jitter', 'bolt', 'keys', 'colour', 'core', 'glow'];
        obj(x, p, all, all);
        int(x.every, key(p, 'every'), 2000, 60000); int(x.jitter, key(p, 'jitter'), 0, x.every); int(x.bolt, key(p, 'bolt'), 0, 1000);
        const kp = key(p, 'keys');
        let prev = -1;
        arr(x.keys, kp, 2, WORLD_LIMITS.flashKeys).forEach((k, i) => {
          tuple(k, idx(kp, i), '[ms, strength]', [inInt(0, 2000), inNum(0, 1)]);
          if (!(k[0] > prev)) fail(idx(idx(kp, i), 0), 'the times must rise');
          prev = k[0];
        });
        if (x.keys[x.keys.length - 1][1] !== 0) fail(idx(idx(kp, x.keys.length - 1), 1), 'the last key must be 0, the flash over');
        for (const c of ['colour', 'core', 'glow']) hexColour(x[c], key(p, c));
      } });
  }
  /* A sky set (format 1.5): the sky, the sun, the moon, the weather, the wind and the slow changes of
     a world. Each phase, weather state and wind strength is required; a field of a phase or a state
     with a default may be left out. */
  function skySet(v, path) {
    const all = ['name', 'phases', 'sun', 'moon', 'light', 'weather', 'wind', 'slow'], f = k => key(path, k);
    obj(v, path, all, all);
    text(v.name, f('name'), 1, 48);
    obj(v.phases, f('phases'), SKY_PHASES, SKY_PHASES);
    for (const ph of SKY_PHASES) skyPhase(v.phases[ph], key(f('phases'), ph), ph);
    obj(v.sun, f('sun'), ['high', 'low'], ['high', 'low']);
    for (const k of ['high', 'low']) sunAt(v.sun[k], key(f('sun'), k));
    obj(v.moon, f('moon'), ['lit', 'halo'], ['lit', 'halo']);
    tuple(v.moon.lit, key(f('moon'), 'lit'), 'three hex colours', [hexColour, hexColour, hexColour]);
    tuple(v.moon.halo, key(f('moon'), 'halo'), '[colour, strength, size]', [hexColour, inNum(0, 1), inNum(1, 4)]);
    obj(v.light, f('light'), ['gold', 'pool', 'rainbow'], ['gold', 'pool', 'rainbow']);
    tint(v.light.gold, key(f('light'), 'gold')); tint(v.light.pool, key(f('light'), 'pool'));
    arr(v.light.rainbow, key(f('light'), 'rainbow'), 2, 8).forEach((c, i) => hexColour(c, idx(key(f('light'), 'rainbow'), i)));
    obj(v.weather, f('weather'), SKY_STATES, SKY_STATES);
    for (const s of SKY_STATES) weatherState(v.weather[s], key(f('weather'), s));
    obj(v.wind, f('wind'), SKY_WINDS, SKY_WINDS);
    const wk = Object.keys(WIND_RANGE);
    for (const w of SKY_WINDS) { const p = key(f('wind'), w); obj(v.wind[w], p, wk, wk); for (const k of wk) num(v.wind[w][k], key(p, k), WIND_RANGE[k][0], WIND_RANGE[k][1]); }
    const sk = Object.keys(SLOW_RANGE);
    obj(v.slow, f('slow'), sk, sk);
    for (const k of sk) num(v.slow[k], key(f('slow'), k), SLOW_RANGE[k][0], SLOW_RANGE[k][1]);
  }
  /* The stars or the twinkle of a scene's sky: the fields of that effect's table (effects.js), each
     of its kind, its scalars a scene's sky's and its colours hex. */
  function skyEffect(v, path, name) {
    const F = effectOf(name, path).fields;
    if (!isObj(v)) fail(path, 'must be an object');
    for (const k of Object.keys(v)) if (!has(F, k)) fail(key(path, k), 'is not a field of the effect ' + quote(name));
    for (const k of Object.keys(F)) if (!has(F[k], 'def') && !has(v, k)) fail(key(path, k), 'is missing');
    for (const k of Object.keys(F)) {
      if (!has(v, k)) continue;
      const fk = F[k], p = key(path, k);
      if (fk.kind === 'point') spair(v[k], p);
      else if (fk.kind === 'offset') soff(v[k], p);
      else if (fk.kind === 'length') slen(v[k], p);
      else if (fk.kind === 'term') sscalar(v[k], p, fk.lo, fk.hi);
      else if (fk.kind === 'colour') hexColour(v[k], p);
      else if (fk.kind === 'colours') arr(v[k], p, fk.min, fk.max).forEach((c, i) => hexColour(c, idx(p, i)));
      else fxField(v[k], p, fk, { wide: true });
    }
  }
  /* A row, as a tile runs one: every step from from to to, shifted by phase. */
  function sceneRow(v, path) {
    obj(v, path, ['step', 'phase', 'from', 'to'], ['step', 'phase', 'from', 'to']);
    int(v.step, key(path, 'step'), 4, 960); int(v.phase, key(path, 'phase'), -960, 960);
    soff(v.from, key(path, 'from')); soff(v.to, key(path, 'to'));
  }
  /* A scene's sky (format 1.5): where the sky is painted, the scene's own night, its stars, its
     twinkle, its moon, its horizon, or the window it is seen through. */
  function sceneSky(v, path) {
    obj(v, path, ['box', 'night', 'stars', 'twinkle', 'moon', 'horizon', 'window'], ['box', 'night', 'stars', 'moon']);
    const f = k => key(path, k);
    obj(v.box, f('box'), ['p', 'w', 'h'], ['p', 'w', 'h']);
    spair(v.box.p, key(f('box'), 'p')); slen(v.box.w, key(f('box'), 'w')); slen(v.box.h, key(f('box'), 'h'));
    stops(v.night, f('night'), 1, false);
    skyEffect(v.stars, f('stars'), 'stars');
    if (has(v, 'twinkle')) skyEffect(v.twinkle, f('twinkle'), 'twinkle');
    tuple(v.moon, f('moon'), '[x, y, r]', [inInt(0, 960), inInt(0, 600), inNum(4, 64)]);
    if (has(v, 'horizon')) soff(v.horizon, f('horizon'));
    if (has(v, 'window')) {
      const p = f('window');
      obj(v.window, p, ['panes', 'scale'], ['panes', 'scale']);
      arr(v.window.panes, key(p, 'panes'), 1, 8).forEach((q, i) => tuple(q, idx(key(p, 'panes'), i), '[x, y, w, h], whole numbers on the grid', [inInt(0, 960), inInt(0, 600), inInt(1, 960), inInt(1, 600)]));
      num(v.window.scale, key(p, 'scale'), 0.1, 1);
    }
  }
  /* A scene's light (format 1.5): the band shadows fall on, whether its lights burn by day as well,
     its lights, and its own shapes that cast shadows, each a convex outline of [x, height] above its
     base, repeated along a row with every. */
  function sceneLight(v, path) {
    obj(v, path, ['floor', 'indoor', 'lights', 'casters'], ['floor', 'lights']);
    const f = k => key(path, k);
    tuple(v.floor, f('floor'), '[y0, y1]', [soff, soff]);
    if (has(v, 'indoor')) bool(v.indoor, f('indoor'));
    arr(v.lights, f('lights'), 1, WORLD_LIMITS.lights).forEach((l, i) => tuple(l, idx(f('lights'), i), '[x, y, kind, reach]', [soff, soff, (k, p) => oneOf(k, p, LIGHT_KINDS), inNum(40, 1000)]));
    if (has(v, 'casters')) arr(v.casters, f('casters'), 0, WORLD_LIMITS.casters).forEach((c, i) => {
      const p = idx(f('casters'), i);
      obj(c, p, ['pts', 'base', 'every'], ['pts', 'base']);
      arr(c.pts, key(p, 'pts'), 3, 12).forEach((q, j) => tuple(q, idx(key(p, 'pts'), j), '[x, h]', [soff, inNum(0, 600)]));
      soff(c.base, key(p, 'base'));
      if (has(c, 'every')) sceneRow(c.every, key(p, 'every'));
    });
  }
  /* A scene's ground (format 1.5): where splashes land, the ledges snow settles on, the puddles, the
     parts that sway and the smoke. */
  function sceneGround(v, path) {
    obj(v, path, ['band', 'ledges', 'puddles', 'sway', 'smoke'], []);
    const f = k => key(path, k), depth = inInt(1, 16);
    if (has(v, 'band')) tuple(v.band, f('band'), '[y0, y1]', [soff, soff]);
    if (has(v, 'ledges')) arr(v.ledges, f('ledges'), 0, WORLD_LIMITS.ledges).forEach((l, i) => {
      const p = idx(f('ledges'), i);
      if (Array.isArray(l)) { tuple(l, p, '[x, y, w, d]', [soff, soff, slen, depth]); return; }
      if (isObj(l) && has(l, 'slope')) { obj(l, p, ['slope'], ['slope']); tuple(l.slope, key(p, 'slope'), '[x0, y0, x1, y1]', [soff, soff, soff, soff]); return; }
      if (!isObj(l) || !has(l, 'every')) fail(p, 'must be [x, y, w, d], { "slope": [x0, y0, x1, y1] } or { "every", "at" }');
      obj(l, p, ['every', 'at'], ['every', 'at']);
      sceneRow(l.every, key(p, 'every'));
      arr(l.at, key(p, 'at'), 1, 8).forEach((q, j) => tuple(q, idx(key(p, 'at'), j), '[dx, y, w, d]', [soff, soff, slen, depth]));
    });
    if (has(v, 'puddles')) arr(v.puddles, f('puddles'), 0, WORLD_LIMITS.puddles).forEach((q, i) => tuple(q, idx(f('puddles'), i), '[x, y, rx, ry]', [soff, soff, slen, slen]));
    if (has(v, 'sway')) arr(v.sway, f('sway'), 0, WORLD_LIMITS.sway).forEach((q, i) => tuple(q, idx(f('sway'), i), '[x, y, w, h]', [soff, soff, slen, slen]));
    if (has(v, 'smoke')) arr(v.smoke, f('smoke'), 0, WORLD_LIMITS.smoke).forEach((q, i) => tuple(q, idx(f('smoke'), i), '[x, y, kind]', [soff, soff, (k, p) => oneOf(k, p, SMOKE_KINDS)]));
  }

  /* The entries of one of the user's sets, as a swatch gives them: literal colours, band lists
     where the set has them. */
  function setEntries(v, path, set) {
    const want = USER_SETS[set];
    obj(v, path, Object.keys(want), Object.keys(want));
    for (const e of Object.keys(want)) {
      if (want[e] === 'bands') { if (!Array.isArray(v[e])) fail(key(path, e), 'must be a band list'); bands(v[e], key(path, e), true); }
      else colour(v[e], key(path, e), true);
    }
  }
  /* An entry of a patron's own palettes: a fill, or a colour drawn and dressed, { drawn, dressed,
     set }: drawn while the user has chosen nothing for the bound set it names, dressed once they
     have. drawn is a hex colour or a single reference; dressed a colour, a mix or a contrast, as a
     world shape takes them. */
  function patronEntry(x, path, sets) {
    if (!(isObj(x) && has(x, 'drawn'))) { wfill(x, path); return; }
    obj(x, path, ['drawn', 'dressed', 'set'], ['drawn', 'dressed', 'set']);
    plainColour(x.drawn, key(path, 'drawn'));
    wcolour(x.dressed, key(path, 'dressed'));
    if (typeof x.set !== 'string' || !(isObj(sets) && has(sets, x.set))) fail(key(path, 'set'), 'must name a set this figure binds in sets');
  }
  const CAST_KEYS = { patron: ['role', 'name', 'box', 'anchors', 'sets', 'own', 'palettes', 'still', 'states'],
    foe: ['role', 'name', 'sprite', 'h', 'w', 'mid', 'crown', 'exit', 'parts', 'poses'], critter: ['role', 'name', 'groups', 'alpha', 'frames', 'dead'],
    pet: ['role', 'name', 'sprite', 'coats', 'spots', 'paw', 'take', 'land', 'lift'], creature: ['role', 'name', 'sprite', 'poses'] };
  const CAST_REQ = { patron: ['role', 'name', 'box', 'anchors', 'still', 'states'],
    foe: ['role', 'name', 'sprite', 'h', 'w', 'mid', 'crown', 'exit', 'parts', 'poses'], critter: ['role', 'name', 'frames', 'dead'],
    pet: ['role', 'name', 'sprite', 'coats', 'spots', 'paw', 'take', 'land', 'lift'], creature: ['role', 'name', 'sprite', 'poses'] };
  /* A sprite's size and its feet, the point in it that stands on the floor. */
  function spriteField(v, path) {
    obj(v, path, ['size', 'feet'], ['size', 'feet']);
    box(v.size, key(path, 'size'), WORLD_LIMITS.sprite);
    const fp = key(path, 'feet');
    if (!Array.isArray(v.feet) || v.feet.length !== 2) fail(fp, 'must be a pair [x, y]');
    int(v.feet[0], idx(fp, 0), 0, WORLD_LIMITS.sprite); int(v.feet[1], idx(fp, 1), 0, WORLD_LIMITS.sprite);
  }
  /* A pet's spot in a scene: where it rests and faces, the floors it walks near its spot and the
     lane elsewhere, and the point a fly comes down to for the catch; and in a scene with a bed, the
     same while the watcher is in bed. Each on the 960 by 600 grid, in whole pixels. */
  function petSpot(v, path, inner) {
    const f = k => key(path, k);
    obj(v, path, ['rest', 'face', 'floors', 'lane', 'fly'].concat(inner ? [] : ['bed']), ['rest', 'face', 'floors', 'lane', 'fly']);
    for (const k of ['rest', 'fly']) {
      if (!Array.isArray(v[k]) || v[k].length !== 2) fail(f(k), 'must be a pair [x, y]');
      int(v[k][0], idx(f(k), 0), 0, 960); int(v[k][1], idx(f(k), 1), 0, 600);
    }
    if (v.face !== 1 && v.face !== -1) fail(f('face'), 'must be 1, facing right, or -1, facing left');
    arr(v.floors, f('floors'), 0, WORLD_LIMITS.floors).forEach((x, i) => {
      const p = idx(f('floors'), i);
      if (!Array.isArray(x) || x.length !== 3) fail(p, 'must be [x0, x1, y]');
      int(x[0], idx(p, 0), 0, 960); int(x[1], idx(p, 1), 0, 960); int(x[2], idx(p, 2), 0, 600);
    });
    int(v.lane, f('lane'), 0, 600);
    if (has(v, 'bed')) petSpot(v.bed, f('bed'), true);
  }
  /* A cast member. minor is the pack's minor format: from 1.2 alone a foe may fire, with its fires and
     its pose aim, and from 1.9 alone a member may be a creature. */
  function castMember(v, path, minor) {
    const m2 = minor >= 2;
    if (!isObj(v)) fail(path, 'must be an object');
    if (!has(v, 'role')) fail(key(path, 'role'), 'is missing');
    since19(v.role, key(path, 'role'), 'creature', 'a cast role', minor);
    oneOf(v.role, key(path, 'role'), minor >= 9 ? ROLES_19 : ROLES);
    obj(v, path, CAST_KEYS[v.role].concat(v.role === 'foe' && m2 ? ['fires'] : []), CAST_REQ[v.role]);
    const f = k => key(path, k), where = { where: v.role };
    text(v.name, f('name'), 1, 48);
    if (v.role === 'patron') {
      if (!Array.isArray(v.box) || v.box.length !== 2) fail(f('box'), 'must be [w, h]');
      int(v.box[0], idx(f('box'), 0), 1, 200); int(v.box[1], idx(f('box'), 1), 1, 360);
      obj(v.anchors, f('anchors'), PATRON_ANCHORS, PATRON_ANCHORS);
      for (const a of PATRON_ANCHORS) pair(v.anchors[a], key(f('anchors'), a), -512, 512);
      if (has(v, 'sets')) for (const s of table(v.sets, f('sets'), SET_NAME, 1, 4, 'sets')) {
        oneOf(v.sets[s], key(f('sets'), s), Object.keys(USER_SETS));
        if (s === 'base' || WORLD_SETS.includes(s)) fail(key(f('sets'), s), 'is a reserved set name');
        if (has(USER_SETS, s) && v.sets[s] !== s) fail(key(f('sets'), s), 'a set named for one of the user\'s sets must bind that set');
      }
      if (has(v, 'own')) for (const s of table(v.own, f('own'), SET_NAME, 1, 4, 'sets')) {
        if (!(v.sets && has(v.sets, s))) fail(key(f('own'), s), 'is not a set this figure binds in sets');
        setEntries(v.own[s], key(f('own'), s), v.sets[s]);
      }
      if (has(v, 'palettes')) for (const s of table(v.palettes, f('palettes'), SET_NAME, 1, 8, 'sets')) {
        const sp = key(f('palettes'), s);
        if (s === 'base' || has(USER_SETS, s) || WORLD_SETS.includes(s) || (v.sets && has(v.sets, s))) fail(sp, 'is a reserved set name, or one this figure binds');
        for (const e of table(v.palettes[s], sp, ENTRY_NAME, 1, LIMITS.setEntries, 'entries')) patronEntry(v.palettes[s][e], key(sp, e), v.sets);
      }
      arr(v.still, f('still'), 1, LIMITS.parts).forEach((pt, i) => {
        const p = idx(f('still'), i);
        obj(pt, p, ['at', 'shapes'], ['at', 'shapes']);
        if (typeof pt.at !== 'string' || !ANCHOR_NAME.test(pt.at)) fail(key(p, 'at'), 'must be an anchor name');
        shapeList(pt.shapes, key(p, 'shapes'), 1, LIMITS.partShapes, where);
      });
      obj(v.states, f('states'), MOUTHS, MOUTHS);
      for (const m of MOUTHS) shapeList(v.states[m], key(f('states'), m), 1, LIMITS.partShapes, where);
    } else if (v.role === 'foe') {
      spriteField(v.sprite, f('sprite'));
      int(v.h, f('h'), 1, WORLD_LIMITS.sprite); int(v.w, f('w'), 1, WORLD_LIMITS.sprite); int(v.mid, f('mid'), 0, WORLD_LIMITS.sprite);
      arr(v.crown, f('crown'), 1, 32).forEach((q, i) => pair(q, idx(f('crown'), i), -WORLD_LIMITS.sprite, WORLD_LIMITS.sprite));
      oneOf(v.exit, f('exit'), EXITS);
      if (has(v, 'fires')) {
        const fp = f('fires');
        obj(v.fires, fp, ['muzzle', 'shot'], ['muzzle', 'shot']);
        pair(v.fires.muzzle, key(fp, 'muzzle'), -WORLD_LIMITS.sprite, WORLD_LIMITS.sprite);
        shotField(v.fires.shot, key(fp, 'shot'));
      }
      for (const n of table(v.parts, f('parts'), LOCAL_ID, 0, 16, 'parts')) shapeList(v.parts[n], key(f('parts'), n), 1, LIMITS.partShapes, where);
      obj(v.poses, f('poses'), m2 ? FOE_POSES.concat([FOE_AIM]) : FOE_POSES, FOE_POSES);
      for (const n of foePoses(v)) {
        const p = key(f('poses'), n), pose = v.poses[n];
        obj(pose, p, ['parts', 'shapes'], ['parts', 'shapes']);
        arr(pose.parts, key(p, 'parts'), 0, 16).forEach((x, i) => { id(x, idx(key(p, 'parts'), i), LOCAL_ID); if (pose.parts.indexOf(x) !== i) fail(idx(key(p, 'parts'), i), 'appears twice'); });
        shapeList(pose.shapes, key(p, 'shapes'), 0, LIMITS.partShapes, where);
      }
    } else if (v.role === 'pet') {
      spriteField(v.sprite, f('sprite'));
      for (const c of table(v.coats, f('coats'), LOCAL_ID, 1, WORLD_LIMITS.coats, 'coats')) {
        const cp = key(f('coats'), c);
        obj(v.coats[c], cp, ['name', 'poses'], ['name', 'poses']);
        text(v.coats[c].name, key(cp, 'name'), 1, 32);
        obj(v.coats[c].poses, key(cp, 'poses'), PET_POSES, PET_POSES);
        for (const n of PET_POSES) id(v.coats[c].poses[n], key(key(cp, 'poses'), n), LOCAL_ID);
      }
      for (const n of table(v.spots, f('spots'), LOCAL_ID, 1, WORLD_LIMITS.spots, 'spots')) petSpot(v.spots[n], key(f('spots'), n), false);
      pair(v.paw, f('paw'), -WORLD_LIMITS.sprite, WORLD_LIMITS.sprite);
      for (const k of ['take', 'land', 'lift']) eighth(v[k], f(k), 0, WORLD_LIMITS.sprite);
    } else if (v.role === 'creature') {
      spriteField(v.sprite, f('sprite'));
      for (const n of table(v.poses, f('poses'), LOCAL_ID, 1, STAGE_LIMITS.poses, 'poses')) shapeList(v.poses[n], key(f('poses'), n), 1, LIMITS.partShapes, where);
    } else {
      if (has(v, 'groups')) groupTable(v.groups, f('groups'), 512);
      if (has(v, 'alpha')) for (const g of table(v.alpha, f('alpha'), LOCAL_ID, 1, LIMITS.groups, 'groups')) num(v.alpha[g], key(f('alpha'), g), 0, 1);
      obj(v.frames, f('frames'), FLAPS, FLAPS);
      for (const n of FLAPS) shapeList(v.frames[n], key(f('frames'), n), 1, 64, { where: 'critter', groups: true });
      shapeList(v.dead, f('dead'), 1, 64, where);
    }
  }
  function propState(v, path, gone) {
    obj(v, path, ['still', 'moving', 'lamp'], ['still']);
    shapeList(v.still, key(path, 'still'), 1, LIMITS.partShapes, { where: 'prop' });
    if (has(v, 'moving')) shapeList(v.moving, key(path, 'moving'), 1, LIMITS.partShapes, { where: 'prop' });
    const lp = key(path, 'lamp');
    // a state with no lamp shows no light: a device dark while it is down
    if (!has(v, 'lamp')) return;
    if (Array.isArray(v.lamp)) { pair(v.lamp, lp, -512, 512); return; }
    // a gone lamp's light is the engine's red, so it takes no colour of its own
    obj(v.lamp, lp, gone ? ['at', 'box', 'lit', 'dark'] : ['at', 'box', 'lit', 'dark', 'light'], ['at', 'box', 'lit', 'dark']);
    pair(v.lamp.at, key(lp, 'at'), -512, 512);
    box(v.lamp.box, key(lp, 'box'), 64);
    id(v.lamp.lit, key(lp, 'lit'), LOCAL_ID); id(v.lamp.dark, key(lp, 'dark'), LOCAL_ID);
    if (has(v.lamp, 'light') && (typeof v.lamp.light !== 'string' || !HEX.test(v.lamp.light))) fail(key(lp, 'light'), 'must be a hex colour');
  }
  /* The drawings of the realm a prop set may give, tally from format 1.8 and ledger and coffer in 1.7;
     and each one's box and its drawing's limits. */
  const PANELS = ['tally', 'ledger', 'coffer'];
  const panel = k => (k === 'tally' ? TALLY : { box: REALM.box[k], drawing: REALM.drawing[k] });
  /* A prop set. m4 is whether the pack is of format 1.4, which alone takes the television, tv:
     { name, still, moving, stands }, the set's drawing from the middle of its foot, its picture in
     moving, and stands, each of table and crate { h, still }, the stand's drawing from the middle
     of its foot on the floor and h, how high above the floor it holds the set's foot. m8 is whether
     it is of format 1.8, which takes the tally's drawing, tally, { shapes } in its box (TALLY.box)
     from the box's top left; m7 is whether it is of 1.7, which alone takes the counting corner's two,
     ledger and coffer, each { shapes } in its box (REALM.box); a set gives both or neither. m9 is
     whether it is of format 1.9, which takes the lectern's, lectern, { stand, books } in its box
     (LECTERN.box): the stand, and over it the book as it is with 0 to 6 creatures met. */
  function propSet(v, path, m4, m7, m8, m9) {
    obj(v, path, ['name', 'kinds'].concat(m4 ? ['tv'] : [], m8 ? ['tally'] : m7 ? ['ledger', 'coffer'] : [], m9 ? ['lectern'] : []), ['name', 'kinds']);
    text(v.name, key(path, 'name'), 1, 48);
    for (const k of PANELS) {
      if (!has(v, k)) continue;
      const q = key(path, k);
      obj(v[k], q, ['shapes'], ['shapes']);
      shapeList(v[k].shapes, key(q, 'shapes'), 1, panel(k).drawing.shapes, { where: 'prop' });
    }
    if (has(v, 'ledger') !== has(v, 'coffer')) fail(key(path, has(v, 'ledger') ? 'ledger' : 'coffer'), 'is given without the ' + (has(v, 'ledger') ? 'coffer' : 'ledger') + ': a prop set gives the counting corner\'s two drawings together');
    if (has(v, 'lectern')) {
      const q = key(path, 'lectern'), bp = key(q, 'books'), n = LECTERN.drawing.shapes;
      obj(v.lectern, q, ['stand', 'books'], ['stand', 'books']);
      shapeList(v.lectern.stand, key(q, 'stand'), 1, n, { where: 'prop' });
      arr(v.lectern.books, bp, LECTERN.books, LECTERN.books).forEach((b, i) => shapeList(b, idx(bp, i), 1, n, { where: 'prop' }));
    }
    if (has(v, 'tv')) {
      const tp = key(path, 'tv'), x = v.tv;
      obj(x, tp, ['name', 'still', 'moving', 'stands'], ['name', 'still', 'stands']);
      text(x.name, key(tp, 'name'), 1, 48);
      shapeList(x.still, key(tp, 'still'), 1, LIMITS.partShapes, { where: 'prop' });
      if (has(x, 'moving')) shapeList(x.moving, key(tp, 'moving'), 1, LIMITS.partShapes, { where: 'prop' });
      obj(x.stands, key(tp, 'stands'), TV_STANDS, TV_STANDS);
      for (const k of TV_STANDS) {
        const sp = key(key(tp, 'stands'), k);
        obj(x.stands[k], sp, ['h', 'still'], ['h', 'still']);
        int(x.stands[k].h, key(sp, 'h'), 0, 120);
        shapeList(x.stands[k].still, key(sp, 'still'), 1, LIMITS.partShapes, { where: 'prop' });
      }
    }
    const kp = key(path, 'kinds');
    obj(v.kinds, kp, PROP_KINDS, []);
    if (!Object.keys(v.kinds).length) fail(kp, 'must give at least one kind');
    for (const k of Object.keys(v.kinds)) {
      const p = key(kp, k), x = v.kinds[k];
      obj(x, p, ['name', 'mark', 'up', 'gone'], ['name', 'mark', 'up', 'gone']);
      text(x.name, key(p, 'name'), 1, 48);
      int(x.mark, key(p, 'mark'), 1, WORLD_LIMITS.mark);
      propState(x.up, key(p, 'up'), false); propState(x.gone, key(p, 'gone'), true);
    }
  }
  /* A template: 1 to 32 characters of printable ASCII and the middle dot, every brace part of a
     placeholder such as {n}. */
  function template(v, path) {
    text(v, path, 1, 32);
    if (!TEMPLATE.test(v)) fail(path, 'must be printable ASCII and "·" only');
    if (/[{}]/.test(v.replace(PLACEHOLDER, ''))) fail(path, 'must close every placeholder it opens, as in {n}');
  }
  function templates(v, path, parts) {
    obj(v, path, Object.keys(parts), []);
    for (const k of Object.keys(v)) arr(v[k], key(path, k), 1, 8).forEach((t, i) => template(t, idx(key(path, k), i)));
  }
  /* A word set. m7 is whether the pack is of format 1.7, which alone takes currency: { one, many },
     what the world's money is called, one of it and more than one. */
  function wordsSet(v, path, m7) {
    obj(v, path, ['name', 'watcher', 'labels', 'quiet', 'captions'].concat(m7 ? ['currency'] : []), ['name', 'watcher']);
    text(v.name, key(path, 'name'), 1, 48);
    text(v.watcher, key(path, 'watcher'), 1, 32);
    if (has(v, 'currency')) {
      const p = key(path, 'currency');
      obj(v.currency, p, ['one', 'many'], ['one', 'many']);
      for (const k of ['one', 'many']) text(v.currency[k], key(p, k), 1, REALM.currency);
    }
    if (has(v, 'labels')) { obj(v.labels, key(path, 'labels'), LABELS, []); for (const k of Object.keys(v.labels)) text(v.labels[k], key(key(path, 'labels'), k), 1, 32); }
    if (has(v, 'quiet')) templates(v.quiet, key(path, 'quiet'), QUIET_PARTS);
    if (has(v, 'captions')) templates(v.captions, key(path, 'captions'), CAPTIONS);
  }
  function overlay(v, path) {
    const all = ['name', 'font', 'levels', 'outline', 'scrim', 'caption'];
    obj(v, path, all, all);
    text(v.name, key(path, 'name'), 1, 48);
    oneOf(v.font, key(path, 'font'), FONTS);
    const lp = key(path, 'levels');
    obj(v.levels, lp, Object.keys(LEVELS), Object.keys(LEVELS));
    for (const l of Object.keys(LEVELS)) {
      const c = v.levels[l];
      if (!Array.isArray(c) || c.length !== 2 || !c.every(x => typeof x === 'string' && HEX.test(x))) fail(key(lp, l), 'must be [colour, second colour], two hex colours');
    }
    for (const k of ['outline', 'scrim']) if (typeof v[k] !== 'string' || !HEX.test(v[k])) fail(key(path, k), 'must be a hex colour');
    colour(v.caption, key(path, 'caption'), true);
  }
  /* A name in a preset: a local id, or "<pack id>/<local id>". */
  function wname(v, path) {
    const s = split(v);
    if (!(typeof v === 'string' && (LOCAL_ID.test(v) || (s && PACK_ID.test(s[0]) && LOCAL_ID.test(s[1]))))) fail(path, 'must be a local id or "<pack id>/<id>"');
  }
  /* A preset. m5 is whether the pack is of format 1.5, which alone takes sky, the sky set the world
     uses; m6 whether it is of format 1.6, which alone takes keep; m10 whether it is of format 1.10,
     which alone takes seasons. */
  function preset(v, path, m5, m6, m10) {
    obj(v, path, ['name', 'body', 'outfit', 'scenes', 'cast', 'props', 'overlay', 'words', 'picture', 'sound', 'companion'].concat(m5 ? ['sky'] : [], m6 ? ['keep'] : [], m10 ? ['seasons'] : []), []);
    const f = k => key(path, k);
    if (has(v, 'name')) text(v.name, f('name'), 1, 48);
    for (const k of ['body', 'props', 'overlay', 'words', 'picture', 'sky']) if (has(v, k)) wname(v[k], f(k));
    if (has(v, 'outfit')) {
      const op = f('outfit');
      obj(v.outfit, op, ['items', 'swatches'], []);
      if (has(v.outfit, 'items')) { obj(v.outfit.items, key(op, 'items'), DEFAULT_SLOTS.concat(['back', 'off']), []); for (const s of Object.keys(v.outfit.items)) wname(v.outfit.items[s], key(key(op, 'items'), s)); }
      if (has(v.outfit, 'swatches')) { obj(v.outfit.swatches, key(op, 'swatches'), Object.keys(USER_SETS), []); for (const s of Object.keys(v.outfit.swatches)) wname(v.outfit.swatches[s], key(key(op, 'swatches'), s)); }
    }
    if (has(v, 'scenes')) {
      const sp = f('scenes');
      obj(v.scenes, sp, ['quiet', 'for'], []);
      if (has(v.scenes, 'quiet')) arr(v.scenes.quiet, key(sp, 'quiet'), 1, WORLD_LIMITS.scenes).forEach((n, i) => { wname(n, idx(key(sp, 'quiet'), i)); if (v.scenes.quiet.indexOf(n) !== i) fail(idx(key(sp, 'quiet'), i), 'appears twice'); });
      if (has(v.scenes, 'for')) { obj(v.scenes.for, key(sp, 'for'), CONDITIONS, []); for (const c of Object.keys(v.scenes.for)) wname(v.scenes.for[c], key(key(sp, 'for'), c)); }
    }
    if (has(v, 'cast')) { obj(v.cast, f('cast'), ROLES, []); for (const r of Object.keys(v.cast)) wname(v.cast[r], key(f('cast'), r)); }
    for (const k of ['sound', 'companion']) if (has(v, k) && !isObj(v[k])) fail(f(k), 'must be an object');
    if (has(v, 'keep')) keepField(v.keep, f('keep'));
    if (has(v, 'seasons')) seasonsField(v.seasons, f('seasons'));
  }
  /* A preset's keep (format 1.6): free, the pack's own decorations a household owns from the start,
     each once, in the order the stores show them; and layout, where they go before anyone moves
     them: { <scene>: { <decor place>: <decoration> } }, every name local to the pack. */
  function keepField(v, path) {
    obj(v, path, ['free', 'layout'], ['free']);
    const fp = key(path, 'free');
    arr(v.free, fp, 0, LIMITS.decorations).forEach((d, i) => { id(d, idx(fp, i), LOCAL_ID); if (v.free.indexOf(d) !== i) fail(idx(fp, i), 'appears twice'); });
    if (has(v, 'layout')) layoutField(v.layout, key(path, 'layout'));
  }
  /* A layout of a keep (format 1.6) or a season (1.10): { <scene>: { <decor place>: <decoration> } },
     up to DECOR_LIMITS.keepScenes scenes of up to DECOR_LIMITS.places places, every name local. */
  function layoutField(v, path) {
    for (const s of table(v, path, LOCAL_ID, 0, DECOR_LIMITS.keepScenes, 'scenes')) {
      for (const pl of table(v[s], key(path, s), LOCAL_ID, 0, DECOR_LIMITS.places, 'places')) id(v[s][pl], key(key(path, s), pl), LOCAL_ID);
    }
  }
  /* A preset's seasons (format 1.10): for each season it gives, up to LIMITS.seasons of them under any
     id of SEASON_ID, { layout }, where the season's lent decorations go. One the page does not lay
     (SEASONS) is held to every rule all the same. The dates are the collector's, never the pack's. */
  function seasonsField(v, path) {
    for (const n of table(v, path, SEASON_ID, 0, LIMITS.seasons, 'seasons', 'must be 1 to 24 lowercase letters')) {
      const p = key(path, n);
      obj(v[n], p, ['layout'], ['layout']);
      layoutField(v[n].layout, key(p, 'layout'));
    }
  }
  function worldFields(pack) {
    const P = 'pack', sec = (k, fn, what) => {
      if (!has(pack, k)) return;
      for (const n of table(pack[k], key(P, k), LOCAL_ID, 0, Infinity, what)) fn(pack[k][n], key(key(P, k), n));
    };
    // how many each section may hold is checked at counts, as for items and decorations
    sec('stamps', (v, p) => shapeList(v, p, 1, WORLD_LIMITS.stampShapes, { where: 'stamp' }), 'stamps');
    sec('skies', skySet, 'sky sets');
    sec('scenes', (v, p) => scene(v, p, pack.format[1]), 'scenes');
    sec('cast', (v, p) => castMember(v, p, pack.format[1]), 'members');
    sec('props', (v, p) => propSet(v, p, is14(pack), is17(pack), is18(pack), is19(pack)), 'prop sets');
    sec('words', (v, p) => wordsSet(v, p, is17(pack)), 'word sets');
    sec('overlays', overlay, 'overlays');
    sec('worlds', (v, p) => preset(v, p, is15(pack), is16(pack), is110(pack)), 'worlds');
    if (has(pack, 'sounds') && !isObj(pack.sounds)) fail(key(P, 'sounds'), 'must be an object');
  }

  /* ---- Walking the world sections ---- */

  /* Calls fn(shapes, path, i) for the lists of a prop set's lectern: its stand, i -1, and each book. */
  function eachLecternList(v, path, fn) {
    if (!v.lectern) return;
    const p = key(path, 'lectern');
    fn(v.lectern.stand, key(p, 'stand'), -1);
    v.lectern.books.forEach((b, i) => fn(b, idx(key(p, 'books'), i), i));
  }
  /* Calls fn(shape, path, ctx) for every shape of the world sections, a tile's own shapes after
     it. ctx: { where, scene, layer, groups, tile, member, kind }. */
  function eachWorldShape(pack, fn) {
    const P = 'pack';
    const list = (shapes, path, ctx) => shapes.forEach((s, i) => {
      const p = idx(path, i);
      fn(s, p, ctx);
      if (s.k === 'tile') list(s.shapes, key(p, 'shapes'), Object.assign({}, ctx, { tile: s }));
    });
    for (const n of Object.keys(pack.stamps || {})) list(pack.stamps[n], key(key(P, 'stamps'), n), { where: 'stamp' });
    for (const n of Object.keys(pack.scenes || {})) {
      const v = pack.scenes[n], sp = key(key(P, 'scenes'), n);
      for (const k of LAYERED) v[k].forEach((l, i) => list(l.shapes, key(idx(key(sp, k), i), 'shapes'), { where: k, scene: v, layer: l, groups: l.groups || {} }));
      if (v.pole) list(v.pole, key(sp, 'pole'), { where: 'pole', scene: v });
    }
    for (const n of Object.keys(pack.cast || {})) {
      const v = pack.cast[n], cp = key(key(P, 'cast'), n), c = { where: v.role, member: v };
      if (v.role === 'patron') {
        v.still.forEach((pt, i) => list(pt.shapes, key(idx(key(cp, 'still'), i), 'shapes'), c));
        for (const m of MOUTHS) list(v.states[m], key(key(cp, 'states'), m), c);
      } else if (v.role === 'foe') {
        for (const x of Object.keys(v.parts)) list(v.parts[x], key(key(cp, 'parts'), x), c);
        for (const x of foePoses(v)) list(v.poses[x].shapes, key(key(key(cp, 'poses'), x), 'shapes'), c);
      } else if (v.role === 'critter') {
        for (const x of FLAPS) list(v.frames[x], key(key(cp, 'frames'), x), Object.assign({ groups: v.groups || {} }, c));
        list(v.dead, key(cp, 'dead'), c);
      } else if (v.role === 'creature') {
        for (const x of Object.keys(v.poses)) list(v.poses[x], key(key(cp, 'poses'), x), c);
      }
      // a pet's poses are stamps, walked with the stamps
    }
    for (const n of Object.keys(pack.props || {})) for (const k of Object.keys(pack.props[n].kinds)) for (const st of ['up', 'gone']) {
      const v = pack.props[n].kinds[k][st], p = key(key(key(key(key(P, 'props'), n), 'kinds'), k), st);
      list(v.still, key(p, 'still'), { where: 'prop', kind: k });
      if (v.moving) list(v.moving, key(p, 'moving'), { where: 'prop', kind: k });
    }
    for (const n of Object.keys(pack.props || {})) {
      const v = pack.props[n].tv, p = key(key(key(P, 'props'), n), 'tv');
      if (!v) continue;
      list(v.still, key(p, 'still'), { where: 'prop', kind: 'tv' });
      if (v.moving) list(v.moving, key(p, 'moving'), { where: 'prop', kind: 'tv' });
      for (const k of TV_STANDS) list(v.stands[k].still, key(key(key(p, 'stands'), k), 'still'), { where: 'prop', kind: 'tv' });
    }
    // the tally's drawing (format 1.8), or the counting corner's two (1.7)
    for (const n of Object.keys(pack.props || {})) for (const k of PANELS) {
      const v = pack.props[n][k];
      if (v) list(v.shapes, key(key(key(key(P, 'props'), n), k), 'shapes'), { where: 'prop', kind: k });
    }
    // the lectern's stand and its books (format 1.9)
    for (const n of Object.keys(pack.props || {})) eachLecternList(pack.props[n], key(key(P, 'props'), n), (shapes, p) => list(shapes, p, { where: 'prop', kind: 'lectern' }));
  }
  /* Calls fn(scalar, path, alpha) for every scalar of a world shape. */
  function eachWScalar(s, fn, path) {
    if (s.k === 'fx') {
      // an effect's scalars, as its table gives them
      const F = effectOf(s.fx, key(path, 'fx')).fields;
      for (const k of Object.keys(F)) {
        if (!has(s, k)) continue;
        if (F[k].kind === 'point') { fn(s[k][0], idx(key(path, k), 0)); fn(s[k][1], idx(key(path, k), 1)); } else if (FX_SCALARS.includes(F[k].kind)) fn(s[k], key(path, k));
      }
      return;
    }
    for (const f of ['p', 'p0', 'p1']) if (has(s, f)) { fn(s[f][0], idx(key(path, f), 0)); fn(s[f][1], idx(key(path, f), 1)); }
    if (s.k === 'poly') s.pts.forEach((q, i) => { fn(q[0], idx(idx(key(path, 'pts'), i), 0)); fn(q[1], idx(idx(key(path, 'pts'), i), 1)); });
    for (const f of ['w', 'h', 'r', 'rx', 'ry', 'hw0', 'hw1', 'from', 'to']) if (has(s, f)) fn(s[f], key(path, f));
    if (has(s, 'clip')) s.clip.forEach((c, i) => { if (c !== null) fn(c, idx(key(path, 'clip'), i)); });
    if (has(s, 'a')) fn(s.a, key(path, 'a'));
  }
  /* Calls fn(colour, path, single) for every colour of a world shape. */
  function eachWColour(s, fn, path) {
    if (has(s, 'fill')) eachColour(s.fill, fn, key(path, 'fill'));
    if (has(s, 'colour')) fn(s.colour, key(path, 'colour'), true);
    if (s.k === 'pix') for (const k of Object.keys(s.key)) fn(s.key[k], key(key(path, 'key'), k), true);
    if (s.k === 'fx') {
      // an effect's colours, as its table gives them
      const F = effectOf(s.fx, key(path, 'fx')).fields;
      for (const k of Object.keys(F)) {
        if (!has(s, k)) continue;
        if (F[k].kind === 'colour') fn(s[k], key(path, k), true);
        else if (F[k].kind === 'colours') s[k].forEach((v, i) => fn(v, idx(key(path, k), i), true));
      }
    }
  }
  /* The groups declared in a scene's layers, by name. */
  function sceneGroups(sc) {
    const out = {};
    for (const k of LAYERED) for (const l of sc[k]) for (const g of Object.keys(l.groups || {})) out[g] = l.groups[g];
    return out;
  }
  const frameRest = r => !has(r, 'kind');

  /* ---- Step 6 for 1.1: references ---- */

  /* The named values a world scalar may lean on: the screen's edges in a layer of a scene, the
     tile's x and its hash inside a tile, and a wave and the values an act gives (ACT_RANGE, each in
     a scene with the part ACT_PART names) in a moving or over layer. Nothing elsewhere. */
  function wnames(v, path, ctx) {
    if (!isObj(v)) return;
    for (const k of Object.keys(v)) {
      if (k === 'c') continue;
      const p = key(path, k), layer = LAYERED.includes(ctx.where);
      let ok;
      if (has(SCENE_RANGE, k)) ok = layer;
      else if (k === 'x' || k === 'h') { if (layer && !ctx.tile) fail(p, (k === 'x' ? 'is the tile\'s x' : 'hashes the tile\'s x') + ', and cannot be used outside a tile'); ok = !!ctx.tile; }
      else if (k === 'wave') ok = ctx.where === 'moving' || ctx.where === 'over';
      else if (has(ACT_RANGE, k)) {
        ok = ctx.where === 'moving' || ctx.where === 'over';
        if (ok && !(ctx.scene && ctx.scene[ACT_PART[k][0]])) fail(p, ACT_PART[k][1]);
      } else if (DIFFS.includes(k) || VALUES.includes(k) || k === 'step') ok = false;
      else fail(p, 'is not a named value');
      if (!ok) fail(p, 'cannot be used in ' + WWHERE[ctx.where]);
    }
  }
  /* The kind of an entry a reference inside a cast member names: through its sets, its own
     palettes, or as anywhere else. */
  function memberKind(pack, m, set, entry) {
    if (m.sets && has(m.sets, set)) { const u = USER_SETS[m.sets[set]]; return has(u, entry) ? u[entry] : null; }
    if (m.palettes && has(m.palettes, set)) {
      if (!has(m.palettes[set], entry)) return null;
      const v = m.palettes[set][entry];
      if (Array.isArray(v)) return 'bands';
      if (typeof v === 'string' && v[0] === '@') { const r = REF.exec(v); return r ? memberKind(pack, m, r[1], r[2]) : 'colour'; }
      return 'colour';
    }
    return refKind(pack, set, entry);
  }
  /* The kind of colour a reference names where ctx is: 'colour', 'bands' or null. */
  function wrefKind(pack, c, ctx) {
    if (typeof c !== 'string' || c[0] !== '@' || LAMP_REF.test(c)) return 'colour';
    const m = REF.exec(c), mem = ctx.member;
    if (m[1] === 'pick') return 'colour';
    if (mem && ((mem.sets && has(mem.sets, m[1])) || (mem.palettes && has(mem.palettes, m[1])))) return memberKind(pack, mem, m[1], m[2]);
    return refKind(pack, m[1], m[2]);
  }
  /* A contrast's colour on: a single colour, or with band a band list. */
  function contrastOn(pack, c, path, ctx, ref) {
    ref(c.on, key(path, 'on'), !has(c, 'band'));
    if (has(c, 'band') && wrefKind(pack, c.on, ctx) !== 'bands') fail(key(path, 'band'), 'picks a band of a band list, and ' + quote(c.on) + ' is a single colour');
  }
  function wrefColour(pack, c, path, single, ctx) {
    if (isObj(c) && has(c, 'mix')) { c.mix.forEach((x, i) => wrefColour(pack, x, idx(key(path, 'mix'), i), true, ctx)); return; }
    if (isObj(c) && has(c, 'contrast')) {
      c.contrast.forEach((x, i) => wrefColour(pack, x, idx(key(path, 'contrast'), i), true, ctx));
      contrastOn(pack, c, path, ctx, (x, p, one) => wrefColour(pack, x, p, one, ctx));
      return;
    }
    if (typeof c !== 'string' || c[0] !== '@') return;
    if (LAMP_REF.test(c)) { if (ctx.where !== 'stamp') fail(path, quote(c) + ' is the engine\'s down lamp, and may be named only in a stamp'); return; }
    const m = REF.exec(c), set = m[1];
    if (set === 'pick') {
      if (!(ctx.tile && ctx.tile.pick && has(ctx.tile.pick, m[2]))) fail(path, 'names a pick, ' + quote(m[2]) + ', that no tile around it declares');
      return;
    }
    const mem = ctx.member;
    if (mem) {
      if (has(USER_SETS, set) && !(mem.sets && has(mem.sets, set))) fail(path, 'the cast names the user\'s colour sets only through its sets');
      if ((mem.sets && has(mem.sets, set)) || (mem.palettes && has(mem.palettes, set))) {
        const kind = memberKind(pack, mem, set, m[2]);
        if (kind === null) fail(path, 'names an entry, ' + quote(m[2]) + ', that set ' + quote(set) + ' does not have');
        if (single && kind === 'bands') fail(path, 'needs a single colour here, and ' + quote(c) + ' is a band list');
        return;
      }
    }
    refColour(pack, c, path, single, false);
  }
  function worldShapeRefs(pack, s, path, ctx) {
    eachWScalar(s, (v, p) => wnames(v, p, ctx), path);
    eachWColour(s, (c, p, single) => wrefColour(pack, c, p, single, ctx), path);
    if (has(s, 'g') && !(ctx.groups && has(ctx.groups, s.g))) fail(key(path, 'g'), 'names a group, ' + quote(s.g) + ', that the ' + (ctx.where === 'critter' ? 'critter' : 'layer') + ' does not declare');
    if (s.k !== 'rest' && has(s, 'at') && !PATRON_ANCHORS.includes(s.at)) fail(key(path, 'at'), 'names an anchor, ' + quote(s.at) + ', that the patron does not have');
    if (s.k === 'pix') s.rows.forEach((r, j) => { for (const ch of r) if (ch !== '.' && !has(s.key, ch)) fail(idx(key(path, 'rows'), j), 'uses ' + quote(ch) + ', which the key does not map'); });
    if (s.k === 'use' && !(pack.stamps && has(pack.stamps, s.stamp))) fail(key(path, 'stamp'), 'names a stamp, ' + quote(s.stamp) + ', that the pack does not have');
    const sc = ctx.scene;
    if (s.k === 'rest') {
      const r = sc.rests && has(sc.rests, s.at) ? sc.rests[s.at] : null;
      if (!r) fail(key(path, 'at'), 'names a rest, ' + quote(s.at) + ', that the scene does not have');
      if (s.slot === 'main' && !frameRest(r)) fail(key(path, 'at'), 'the weapon lies on a frame, { x, y, a }, and ' + quote(s.at) + ' is a place');
      if (s.slot !== 'main' && frameRest(r)) fail(key(path, 'at'), 'a rest view goes in a place, { kind, x, y, w, h }, and ' + quote(s.at) + ' is a frame');
    }
    const part = { patron: 'seat', bubble: 'seat', sleeper: 'bed', target: 'target', sky: 'sky' }[s.k];
    if (part && !has(sc, part)) fail(key(path, 'k'), 'the ' + s.k + ' mark needs the scene\'s ' + part);
  }
  /* Whom a scene's stages name, a creature of the pack's cast, the poses of its keys, and the colour
     of its glow, which is named as in a shape of the creature's. */
  function stageRefs(pack, v, path) {
    for (const c of Object.keys(v)) v[c].players.forEach((a, i) => {
      const p = idx(key(key(path, c), 'players'), i), m = pack.cast && has(pack.cast, a.who) ? pack.cast[a.who] : null;
      if (!m || m.role !== 'creature') fail(key(p, 'who'), 'names ' + quote(a.who) + ', which is not a creature of this pack\'s cast');
      const pose = (x, q) => { if (!has(m.poses, x)) fail(q, 'names ' + quote(x) + ', which ' + a.who + ' has no pose for'); };
      const keys = (ks, q) => ks.forEach((k, j) => {
        const r = idx(idx(q, j), 3);
        if (Array.isArray(k[3])) { pose(k[3][0], idx(r, 0)); pose(k[3][1], idx(r, 1)); } else pose(k[3], r);
      });
      keys(a.on, key(p, 'on')); keys(a.loop.keys, key(key(p, 'loop'), 'keys')); keys(a.off, key(p, 'off'));
      if (a.glow) wrefColour(pack, a.glow[3], idx(key(p, 'glow'), 3), true, { where: 'creature', member: m });
    });
  }
  function worldReferences(pack) {
    const P = 'pack';
    eachWorldShape(pack, (s, p, ctx) => worldShapeRefs(pack, s, p, ctx));
    for (const n of Object.keys(pack.scenes || {})) {
      const v = pack.scenes[n], sp = key(key(P, 'scenes'), n), groups = sceneGroups(v);
      const group = (g, p) => { if (!has(groups, g)) fail(p, 'names a group, ' + quote(g) + ', that no layer of the scene declares'); };
      if (v.stages) stageRefs(pack, v.stages, key(sp, 'stages'));
      if (v.bed) group(v.bed.blanket, key(key(sp, 'bed'), 'blanket'));
      if (v.screen) group(v.screen.group, key(key(sp, 'screen'), 'group'));
      if (v.target) group(v.target.group, key(key(sp, 'target'), 'group'));
      if (v.anvil && !(v.rests && has(v.rests, v.anvil.rest))) fail(key(key(sp, 'anvil'), 'rest'), 'names a rest, ' + quote(v.anvil.rest) + ', that the scene does not have');
      for (const r of Object.keys(v.rests || {})) {
        const st = v.rests[r].stamp;
        if (st !== undefined && !(pack.stamps && has(pack.stamps, st))) fail(key(key(key(sp, 'rests'), r), 'stamp'), 'names a stamp, ' + quote(st) + ', that the pack does not have');
      }
      const needs = { tv: 'screen', inBed: 'bed', strike: 'anvil' };
      for (const k of LAYERED) v[k].forEach((l, i) => {
        const lp = idx(key(sp, k), i);
        if (l.when) l.when.forEach((w, j) => {
          const nm = w.replace(/^!/, ''), wp = idx(key(lp, 'when'), j), u = ownOf(nm);
          if (has(needs, nm) && !has(v, needs[nm])) fail(wp, quote(nm) + ' needs the scene\'s ' + needs[nm]);
          // own:<upgrade> (format 1.11) names an upgrade of this scene, and not the one that opens it
          if (u) { upgradeRef(pack, u, wp, n); if (pack.upgrades[u].opens) fail(wp, 'names the upgrade ' + quote(u) + ', which opens the scene'); }
        });
        if (!l.anim) return;
        const ap = key(lp, 'anim');
        if (l.anim.trigger) { const want = l.anim.trigger === 'hit' ? 'target' : 'anvil'; if (!has(v, want)) fail(key(ap, 'trigger'), quote(l.anim.trigger) + ' needs the scene\'s ' + want); }
        l.anim.tracks.forEach((t, j) => {
          const tp = idx(key(ap, 'tracks'), j);
          if (has(t, 'g') && !(l.groups && has(l.groups, t.g))) fail(key(tp, 'g'), 'names a group, ' + quote(t.g) + ', that the layer does not declare');
          if (has(t, 'pal')) {
            const m = PAL.exec(t.pal), own = pack.palettes && has(pack.palettes, m[1]) ? pack.palettes[m[1]] : null;
            if (!own) fail(key(tp, 'pal'), 'must name a palette set of this pack, and ' + quote(m[1]) + ' is not one');
            if (!has(own, m[2])) fail(key(tp, 'pal'), 'names an entry, ' + quote(m[2]) + ', that set ' + quote(m[1]) + ' does not have');
            if (typeof own[m[2]] !== 'string' || !HEX.test(own[m[2]])) fail(key(tp, 'pal'), 'must name an entry that is a hex colour');
          }
        });
      });
    }
    for (const n of Object.keys(pack.cast || {})) {
      const v = pack.cast[n], cp = key(key(P, 'cast'), n);
      if (v.role === 'patron') {
        v.still.forEach((pt, i) => { if (!PATRON_ANCHORS.includes(pt.at)) fail(key(idx(key(cp, 'still'), i), 'at'), 'names an anchor, ' + quote(pt.at) + ', that the patron does not have'); });
        // a palette of the figure refers only to @base and the sets it binds
        const one = (x, p, single) => {
          if (typeof x !== 'string' || x[0] !== '@') return;
          const m = REF.exec(x);
          if (!m || !(m[1] === 'base' || (v.sets && has(v.sets, m[1])))) fail(p, 'a palette of the cast may refer only to @base and the sets the figure binds');
          wrefColour(pack, x, p, single, { member: v });
        };
        const ctx = { member: v };
        const ref = (c, p, single) => {
          if (isObj(c) && has(c, 'drawn')) { one(c.drawn, key(p, 'drawn'), true); ref(c.dressed, key(p, 'dressed'), true); return; }
          if (isObj(c) && has(c, 'mix')) { c.mix.forEach((x, i) => one(x, idx(key(p, 'mix'), i), true)); return; }
          if (isObj(c) && has(c, 'contrast')) { c.contrast.forEach((x, i) => ref(x, idx(key(p, 'contrast'), i), true)); contrastOn(pack, c, p, ctx, one); return; }
          one(c, p, single);
        };
        if (v.palettes) for (const s of Object.keys(v.palettes)) for (const e of Object.keys(v.palettes[s])) {
          const x = v.palettes[s][e];
          if (isObj(x) && has(x, 'drawn')) ref(x, key(key(key(cp, 'palettes'), s), e), true);
          else eachColour(x, ref, key(key(key(cp, 'palettes'), s), e));
        }
      }
      if (v.role === 'foe') for (const x of foePoses(v)) v.poses[x].parts.forEach((q, i) => { if (!has(v.parts, q)) fail(idx(key(key(key(cp, 'poses'), x), 'parts'), i), 'names a part, ' + quote(q) + ', that the foe does not have'); });
      if (v.role === 'critter' && v.alpha) for (const g of Object.keys(v.alpha)) if (!(v.groups && has(v.groups, g))) fail(key(key(cp, 'alpha'), g), 'names a group, ' + quote(g) + ', that the critter does not declare');
      if (v.role === 'pet') {
        for (const c of Object.keys(v.coats)) for (const x of PET_POSES) {
          const st = v.coats[c].poses[x];
          if (!(pack.stamps && has(pack.stamps, st))) fail(key(key(key(key(cp, 'coats'), c), 'poses'), x), 'names a stamp, ' + quote(st) + ', that the pack does not have');
        }
        for (const n of Object.keys(v.spots)) {
          const sp = key(key(cp, 'spots'), n);
          if (!(pack.scenes && has(pack.scenes, n))) fail(sp, 'is a spot in a scene, ' + quote(n) + ', that the pack does not have');
          if (has(v.spots[n], 'bed') && !pack.scenes[n].bed) fail(key(sp, 'bed'), 'is a spot by the bed, in a scene, ' + quote(n) + ', that has no bed');
        }
      }
    }
    for (const n of Object.keys(pack.props || {})) for (const k of Object.keys(pack.props[n].kinds)) for (const st of ['up', 'gone']) {
      const lamp = pack.props[n].kinds[k][st].lamp, lp = key(key(key(key(key(key(P, 'props'), n), 'kinds'), k), st), 'lamp');
      if (lamp && !Array.isArray(lamp)) for (const f of ['lit', 'dark']) if (!(pack.stamps && has(pack.stamps, lamp[f]))) fail(key(lp, f), 'names a stamp, ' + quote(lamp[f]) + ', that the pack does not have');
    }
    for (const n of Object.keys(pack.words || {})) {
      const v = pack.words[n], wp = key(key(P, 'words'), n);
      for (const [sec, parts] of [['quiet', QUIET_PARTS], ['captions', CAPTIONS]]) if (v[sec]) for (const k of Object.keys(v[sec])) v[sec][k].forEach((t, i) => {
        for (const m of t.matchAll(PLACEHOLDER)) if (!parts[k].includes(m[1])) fail(idx(key(key(wp, sec), k), i), 'uses {' + cut(m[1], LIMITS.quote) + '}, which ' + k + ' does not give' + (parts[k].length ? ': it gives ' + parts[k].map(x => '{' + x + '}').join(', ') : ''));
      });
    }
    for (const n of Object.keys(pack.worlds || {})) presetRefs(pack, pack.worlds[n], key(key(P, 'worlds'), n));
  }
  /* An upgrade named by a layer's own:<upgrade> or an upgrade's after, at path, in a scene of the pack:
     one of the pack's upgrades, and one of that scene's (format 1.11). */
  function upgradeRef(pack, u, path, scene) {
    if (!(pack.upgrades && has(pack.upgrades, u))) fail(path, 'names an upgrade, ' + quote(u) + ', that the pack does not have');
    const of = pack.upgrades[u].scene;
    if (of !== scene) fail(path, 'names the upgrade ' + quote(u) + ', which is the ' + cut(of, LIMITS.quote) + '\'s');
  }
  /* The upgrades (format 1.11): each changes a scene of the pack; one that must be owned first is
     another of the same scene's; and no id is both an upgrade's and a decoration's, so that a long
     name means one thing to the wish list, the purchase and the keep. */
  function upgradeRefs(pack) {
    const up = key('pack', 'upgrades');
    for (const u of Object.keys(pack.upgrades || {})) {
      const v = pack.upgrades[u], p = key(up, u);
      if (!(pack.scenes && has(pack.scenes, v.scene))) fail(key(p, 'scene'), 'names a scene, ' + quote(v.scene) + ', that the pack does not have');
      if (has(v, 'after')) upgradeRef(pack, v.after, key(p, 'after'), v.scene);
      if (pack.decorations && has(pack.decorations, u)) fail(p, 'is the name of a decoration too');
    }
  }
  /* A preset's name, resolved in this pack when it is local or names this pack: the local id, or
     null when it names another pack. */
  function localOf(pack, v) {
    const s = split(v);
    if (!s) return v;
    return s[0] === pack.id ? s[1] : null;
  }
  function presetRefs(pack, v, path) {
    const f = k => key(path, k);
    const look = (name, p, sec, what, test) => {
      const l = localOf(pack, name);
      if (l === null) return;
      if (!(pack[sec] && has(pack[sec], l))) fail(p, 'names ' + what + ', ' + quote(name) + ', that the pack does not have');
      const why = test ? test(pack[sec][l]) : '';
      if (why) fail(p, 'names ' + quote(name) + ', ' + why);
    };
    if (has(v, 'body')) look(v.body, f('body'), 'builds', 'a build');
    if (v.outfit && v.outfit.items) for (const s of Object.keys(v.outfit.items)) look(v.outfit.items[s], key(key(f('outfit'), 'items'), s), 'items', 'an item', it => (it.slot !== s ? 'whose slot is ' + it.slot + ', not ' + s : ''));
    if (v.outfit && v.outfit.swatches) for (const s of Object.keys(v.outfit.swatches)) {
      const name = v.outfit.swatches[s], l = localOf(pack, name), p = key(key(f('outfit'), 'swatches'), s);
      if (l !== null && !(pack.swatches && has(pack.swatches, s) && has(pack.swatches[s], l))) fail(p, 'names a ' + s + ' swatch, ' + quote(name) + ', that the pack does not have');
    }
    if (v.scenes) {
      if (v.scenes.quiet) v.scenes.quiet.forEach((n, i) => look(n, idx(key(f('scenes'), 'quiet'), i), 'scenes', 'a scene'));
      if (v.scenes.for) for (const c of Object.keys(v.scenes.for)) look(v.scenes.for[c], key(key(f('scenes'), 'for'), c), 'scenes', 'a scene');
    }
    if (v.cast) for (const r of Object.keys(v.cast)) look(v.cast[r], key(f('cast'), r), 'cast', 'a cast member', m => (m.role !== r ? 'whose role is ' + m.role + ', not ' + r : ''));
    if (has(v, 'props')) look(v.props, f('props'), 'props', 'a prop set');
    if (has(v, 'overlay')) look(v.overlay, f('overlay'), 'overlays', 'an overlay');
    if (has(v, 'words')) look(v.words, f('words'), 'words', 'a word set');
    if (has(v, 'picture')) look(v.picture, f('picture'), 'scenes', 'a scene');
    if (has(v, 'sky')) look(v.sky, f('sky'), 'skies', 'a sky set');
    const ownDecoration = (d, p) => { if (!(pack.decorations && has(pack.decorations, d))) fail(p, 'names a decoration, ' + quote(d) + ', that the pack does not have'); };
    // each scene of a layout is the pack's own and each place one of the scene's; then each name is
    // held by the test of the keep or the season
    const layoutRefs = (layout, lp, test) => {
      for (const s of Object.keys(layout || {})) {
        const sp = key(lp, s), sc = pack.scenes && has(pack.scenes, s) ? pack.scenes[s] : null;
        if (!sc) fail(sp, 'names a scene, ' + quote(s) + ', that the pack does not have');
        for (const pl of Object.keys(layout[s])) {
          const pp = key(sp, pl);
          if (!(sc.decor && has(sc.decor, pl))) fail(pp, 'names a decor place, ' + quote(pl) + ', that the scene does not have');
          test(layout[s][pl], pp);
        }
      }
    };
    if (v.keep) {
      // the keep names the pack's own decorations, scenes and places
      const kp = f('keep'), fp = key(kp, 'free');
      v.keep.free.forEach((d, i) => ownDecoration(d, idx(fp, i)));
      layoutRefs(v.keep.layout, key(kp, 'layout'), (d, pp) => { if (!v.keep.free.includes(d)) fail(pp, 'names ' + quote(d) + ', which keep.free does not list'); });
    }
    // and each season's layout (format 1.10) the pack's own decorations, scenes and places too
    if (v.seasons) for (const n of Object.keys(v.seasons)) layoutRefs(v.seasons[n].layout, key(key(f('seasons'), n), 'layout'), ownDecoration);
  }

  /* ---- Step 7 for 1.1: rules ---- */

  /* The x a tile's shapes are drawn at, least and greatest: from the first repeat, at or before
     its from, to the last, before its to. */
  function tileX(t) {
    const fr = form(t.from), to = form(t.to);
    return [bound(fr, false, null, SCENE_RANGE) - t.step + t.phase, bound(to, true, null, SCENE_RANGE)];
  }
  /* The ranges a world shape's scalars are taken over: the screen's edges, and a tile's x. */
  const rangesOf = ctx => Object.assign(ctx.tile ? { x: tileX(ctx.tile) } : {}, SCENE_RANGE, ACT_RANGE);
  const W_SIZE = { w: [0, 'length'], h: [0, 'length'], r: [0, 'radius'], rx: [1, 'radius'], ry: [1, 'radius'], hw0: [0, 'half-width'], hw1: [0, 'half-width'] };
  function worldShapeRanges(s, path, ctx) {
    const R = rangesOf(ctx), wide = LAYERED.includes(ctx.where), O = wide ? WORLD_LIMITS.offset : 512, Lg = wide ? WORLD_LIMITS.length : 512;
    if (s.k === 'fx') {
      // an effect's scalars, in the ranges its table gives them
      const F = effectOf(s.fx, key(path, 'fx')).fields;
      for (const k of Object.keys(F)) {
        if (!has(s, k)) continue;
        const f = F[k], p = key(path, k);
        if (f.kind === 'point') s[k].forEach((v, i) => within(form(v), -O, O, idx(p, i), 'the offset', null, R));
        else if (f.kind === 'offset') within(form(s[k]), -O, O, p, 'the offset', null, R);
        else if (f.kind === 'length') within(form(s[k]), f.lo || 0, Lg, p, 'the length', null, R);
        else if (f.kind === 'term') within(form(s[k]), f.lo, f.hi, p, 'the value', null, R);
      }
      return;
    }
    const top = { w: Lg, h: Lg, r: s.k === 'glow' ? 512 : 256, rx: 256, ry: 256, hw0: 64, hw1: 64 };
    const lo = { w: 0, h: 0, r: s.k === 'glow' ? 1 : 0, rx: 1, ry: 1, hw0: 0, hw1: 0 };
    for (const f of ['p', 'p0', 'p1']) if (has(s, f)) s[f].forEach((v, i) => within(form(v), -O, O, idx(key(path, f), i), 'the offset', null, R));
    if (s.k === 'poly') s.pts.forEach((q, i) => q.forEach((v, j) => within(form(v), -O, O, idx(idx(key(path, 'pts'), i), j), 'the offset', null, R)));
    if (s.k === 'tile') { within(form(s.from), -O, O, key(path, 'from'), 'the offset', null, SCENE_RANGE); within(form(s.to), -O, O, key(path, 'to'), 'the offset', null, SCENE_RANGE); }
    for (const f of Object.keys(W_SIZE)) if (has(s, f)) within(form(s[f]), lo[f], top[f], key(path, f), 'the ' + W_SIZE[f][1], null, R);
    if (has(s, 'clip')) s.clip.forEach((c, i) => { if (c !== null) within(form(c), -O, O, idx(key(path, 'clip'), i), 'the offset', null, R); });
    if (has(s, 'a')) within(form(s.a), 0, 1, key(path, 'a'), 'the alpha', null, R);
  }
  /* The box a world shape paints, [x0, y0, x1, y1], at the ends of its values; a glow (soft light
     off the grid, as the class boxes were measured without) and an effect's own drawing (which
     its table will give) are not counted, an effect's point is. */
  function wextent(pack, s) {
    const sp = v => span2(v), box4 = (x, y, w, h) => [x[0], y[0], x[1] + w[1], y[1] + h[1]];
    switch (s.k) {
      case 'rect': case 'rrect': case 'dith': return box4(sp(s.p[0]), sp(s.p[1]), sp(s.w), sp(s.h));
      case 'ell': { const x = sp(s.p[0]), y = sp(s.p[1]), rx = sp(s.rx)[1], ry = sp(s.ry)[1]; return [x[0] - rx, y[0] - ry, x[1] + rx, y[1] + ry]; }
      case 'poly': return s.pts.map(q => [sp(q[0]), sp(q[1])]).reduce((b, q) => [Math.min(b[0], q[0][0]), Math.min(b[1], q[1][0]), Math.max(b[2], q[0][1]), Math.max(b[3], q[1][1])], [Infinity, Infinity, -Infinity, -Infinity]);
      case 'strip': {
        const g = Math.max(sp(s.hw0)[1], sp(s.hw1)[1]), a = [sp(s.p0[0]), sp(s.p0[1])], b = [sp(s.p1[0]), sp(s.p1[1])], h0 = sp(s.hw0), h1 = sp(s.hw1);
        // a strip whose ends and widths are fixed is the polygon of its four corners, filled as
        // draw.js fills it: in whole columns from the first to the last its corners span when it
        // runs more across than down (whole rows otherwise), each from and to the nearest pixel; so,
        // from a base on a whole pixel, it paints from its first pixel to its last as a polygon of
        // whole points is measured, and as the class boxes were measured on the drawings. A strip
        // with a value that can vary (none in a prop, whose values are all fixed) reaches its widest
        // either way round both ends.
        if ([a[0], a[1], b[0], b[1], h0, h1].every(q => q[0] === q[1])) {
          const x0 = a[0][0], y0 = a[1][0], x1 = b[0][0], y1 = b[1][0], dx = x1 - x0, dy = y1 - y0, n = Math.hypot(dx, dy) || 1, px = -dy / n, py = dx / n;
          const cs = [[x0 - px * h0[0], y0 - py * h0[0]], [x1 - px * h1[0], y1 - py * h1[0]], [x1 + px * h1[0], y1 + py * h1[0]], [x0 + px * h0[0], y0 + py * h0[0]]];
          const xs = cs.map(c => c[0]), ys = cs.map(c => c[1]), cols = Math.abs(dx) > Math.abs(dy);
          const along = v => [Math.ceil(Math.min(...v)), Math.floor(Math.max(...v))], across = v => [Math.round(Math.min(...v)), Math.round(Math.max(...v))];
          const ex = cols ? along(xs) : across(xs), ey = cols ? across(ys) : along(ys);
          return [ex[0], ey[0], ex[1], ey[1]];
        }
        return [Math.min(a[0][0], b[0][0]) - g, Math.min(a[1][0], b[1][0]) - g, Math.max(a[0][1], b[0][1]) + g, Math.max(a[1][1], b[1][1]) + g];
      }
      case 'pix': { const x = sp(s.p[0]), y = sp(s.p[1]); return [x[0], y[0], x[1] + s.rows[0].length, y[1] + s.rows.length]; }
      case 'fx': return Array.isArray(s.p) && s.p.length === 2 && s.p.every(v => typeof v === 'number' || isObj(v)) ? [sp(s.p[0])[0], sp(s.p[1])[0], sp(s.p[0])[1], sp(s.p[1])[1]] : null;
      case 'use': {
        const st = pack.stamps[s.stamp], x = sp(s.p[0]), y = sp(s.p[1]);
        let b = null;
        for (const t of st) { const e = wextent(pack, t); if (e) b = b ? [Math.min(b[0], e[0]), Math.min(b[1], e[1]), Math.max(b[2], e[2]), Math.max(b[3], e[3])] : e; }
        return b && [b[0] + x[0], b[1] + y[0], b[2] + x[1], b[3] + y[1]];
      }
      default: return null;
    }
  }
  const overlaps = (a, b) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];
  /* What a scene lacks to act a condition, or '' when it has it all. */
  function lacks(sc, c) {
    switch (c) {
      case 'attack': return sc.weapon === 'held' ? '' : 'the weapon held';
      case 'wan_down': return LAYERED.some(k => sc[k].some(l => l.when && l.when.includes('cond:wan_down'))) ? '' : 'a layer whose when names cond:wan_down';
      case 'container_unhealthy': case 'night': return sc.bed ? '' : 'a bed';
      case 'disk_full': return new Set(sc.rounds.map(r => r.x)).size >= 2 ? '' : 'rounds at two different spots, to carry the crate between';
      case 'pi_silent': return sc.things.pie.x > sc.spot * U ? '' : 'the pie\'s place to the right of the spot';
      case 'device_down': case 'memory_tight': return sc.quiet ? '' : 'quiet true';
      // from format 1.4 streaming plays in the quiet scene of the moment, which shows the set
      case 'streaming14': return !sc.quiet ? 'quiet true' : sc.screen || sc.tv ? '' : 'a screen, or a television (tv)';
      case 'ssh_session': return sc.seat ? '' : 'a seat';
      case 'updating': return sc.anvil && frameRest(sc.rests[sc.anvil.rest]) ? '' : 'an anvil, with a rest for the weapon';
      case 'streaming': return sc.screen ? '' : 'a screen';
      default: return '';
    }
  }
  /* A scene's rules. m4 is whether the pack is of format 1.4, whose ground class box is taller and
     whose scenes may give a television. */
  function sceneRules(sc, sp, m4) {
    const things = key(sp, 'things'), boxes = {}, CB = classBox(m4);
    for (const k of Object.keys(PLACE_CLASS)) {
      const pl = sc.things[k], p = key(things, k);
      if (pl.cls !== PLACE_CLASS[k]) fail(key(p, 'cls'), 'must be ' + quote(PLACE_CLASS[k]) + ' for the place ' + k);
      const e = CB[pl.cls], x0 = pl.flip ? -e[2] : e[0], x1 = pl.flip ? -e[0] : e[2];
      const b = boxes[k] = [pl.x + x0, pl.y + e[1], pl.x + x1, pl.y + e[3]];
      if (b[0] < 0 || b[2] > 960 || b[1] < 0 || b[3] > 600) fail(p, 'its class box, ' + b.join(' ') + ', leaves the 960 by 600 grid');
      if (pl.cls === 'high' && pl.y < 300) fail(key(p, 'y'), 'a high place\'s base must be at y 300 or lower, clear of the headline');
      if (pl.cls === 'ground' && (pl.y < 500 || pl.y > 598)) fail(key(p, 'y'), 'a ground place\'s base must be from 500 to 598');
    }
    const ks = Object.keys(boxes);
    for (let i = 0; i < ks.length; i++) for (let j = i + 1; j < ks.length; j++) if (overlaps(boxes[ks[i]], boxes[ks[j]])) fail(things, 'the class boxes of ' + ks[i] + ' and ' + ks[j] + ' overlap');
    sc.can.forEach((c, i) => { const why = lacks(sc, m4 && c === 'streaming' ? 'streaming14' : c); if (why) fail(idx(key(sp, 'can'), i), 'the scene cannot act ' + quote(c) + ': it needs ' + why); });
    // a round that quenches plays the scene's quench
    sc.rounds.forEach((r, i) => { if (r.act === 'quench' && !sc.quench) fail(key(idx(key(sp, 'rounds'), i), 'act'), 'a round quenches only in a scene with a quench'); });
    if (sc.tv && sc.tv.stand !== 'none') {
      // the set on its stand keeps clear of every place's class box and of the watcher's boots at
      // the spot and where it watches
      const tp = key(sp, 'tv'), b = [sc.tv.x + TV_BOX[0], FLOOR + TV_BOX[1], sc.tv.x + TV_BOX[2], FLOOR + TV_BOX[3]];
      if (b[0] < 0 || b[2] > 960) fail(key(tp, 'x'), 'the television\'s box, ' + b.join(' ') + ', leaves the 960 by 600 grid');
      for (const k of ks) if (overlaps(b, boxes[k])) fail(key(tp, 'x'), 'the television\'s box, ' + b[0] + ' to ' + b[2] + ', overlaps the class box of ' + k);
      for (const [n, at] of [['spot', sc.spot]].concat(has(sc.tv, 'watch') ? [['watch', sc.tv.watch]] : [])) {
        const x = at * U;
        if (x + BOOTS > b[0] && x - BOOTS < b[2]) fail(key(tp, 'x'), 'the television\'s box, ' + b[0] + ' to ' + b[2] + ', reaches the watcher\'s boots at its ' + n + ', ' + (x - BOOTS) + ' to ' + (x + BOOTS));
      }
    }
    if (sc.hosts.includes('foe') && !sc.foe) fail(key(sp, 'hosts'), 'a scene hosts a foe only with a foe zone, foe');
    if (sc.hosts.includes('crate') && !sc.crate) fail(key(sp, 'hosts'), 'a scene hosts the crate only with the stretch of floor it lands on, crate');
    if (sc.crate) {
      // the crate lands clear of every device on the ground and of the pie, whatever stands there
      const [a, b] = sc.crate.span;
      for (const k of ['pie', 'g1', 'g2', 'g3']) if (boxes[k][0] < b && a < boxes[k][2]) fail(key(key(sp, 'crate'), 'span'), 'from ' + a + ' to ' + b + ' reaches into the class box of ' + k + ', ' + boxes[k][0] + ' to ' + boxes[k][2]);
    }
    let marks = 0;
    const seen = {};
    for (const k of LAYERED) sc[k].forEach((l, i) => {
      const lp = idx(key(sp, k), i);
      for (const s of l.shapes) if (s.k === 'things') marks++;
      for (const g of Object.keys(l.groups || {})) { if (has(seen, g)) fail(key(key(lp, 'groups'), g), 'a group of this name is declared in another layer of the scene'); seen[g] = true; }
      if (l.anim) {
        const done = new Set();
        l.anim.tracks.forEach((t, j) => {
          const d = has(t, 'pal') ? 'pal ' + t.pal : t.g + ' ' + t.ch;
          if (done.has(d)) fail(idx(key(key(lp, 'anim'), 'tracks'), j), 'drives what an earlier track already drives');
          done.add(d);
        });
      }
    });
    if (marks !== 1) fail(sp, 'a scene draws the devices once: it needs exactly one things mark, not ' + marks);
    if (sc.foe) sc.foe.spans.forEach((s, i) => { if (!(s[0] < s[1])) fail(idx(key(key(sp, 'foe'), 'spans'), i), 'from must be below to'); });
    if (sc.foe && sc.foe.wall && !(sc.foe.wall.high[0] < sc.foe.wall.period)) fail(key(key(key(sp, 'foe'), 'wall'), 'high'), 'the width must be less than the period');
    if (sc.target && !(sc.target.hitAt < sc.target.every)) fail(key(key(sp, 'target'), 'hitAt'), 'must be less than every');
  }
  /* A scene's stages (format 1.9): each for a condition the scene acts, tv only where the engine stands
     a television, and the keys of every part running on from each other: each list starts at 0 and its
     times rise, a loop ends at its period as it starts, and the way on ends as the loop starts, so
     that nothing jumps. The way off may end anywhere, since the creature is taken away after it. */
  function stageRules(sc, sp) {
    // what a key shows, its time and the second of two poses left out: its place, its flip and its
    // alpha for a creature, and the pose alone for the pet
    const first = x => (Array.isArray(x) ? x[0] : x);
    const placed = k => canonical([k[1], k[2], first(k[3]), !!(k[4] && k[4].flip), k[4] && has(k[4], 'alpha') ? k[4].alpha : 1]), posed = k => first(k[1]);
    const times = (ks, p) => ks.forEach((k, i) => {
      if (!i && k[0] !== 0) fail(idx(p, 0), 'must be at 0, as the first key is');
      if (i && !(k[0] > ks[i - 1][0])) fail(idx(p, i), 'must come later than the key before it');
    });
    const part = (a, p, shows) => {
      const ks = a.loop.keys, kp = key(key(p, 'loop'), 'keys'), last = x => x[x.length - 1];
      times(a.on, key(p, 'on')); times(ks, kp); times(a.off, key(p, 'off'));
      if (last(ks)[0] !== a.loop.period || shows(last(ks)) !== shows(ks[0])) fail(kp, 'must end at its period, ' + a.loop.period + ', where it starts');
      if (shows(last(a.on)) !== shows(ks[0])) fail(key(p, 'on'), 'must end where the loop starts');
    };
    for (const c of Object.keys(sc.stages || {})) {
      const st = sc.stages[c], p = key(key(sp, 'stages'), c);
      if (!sc.can.includes(c)) fail(p, 'the scene does not act ' + c + ': its can does not list it');
      // a set with no stand is the scene's own drawing, which the engine cannot take away
      if (has(st, 'tv') && !(sc.tv && sc.tv.stand !== 'none')) fail(key(p, 'tv'), 'the scene has no television to put away');
      st.players.forEach((a, i) => {
        const q = idx(key(p, 'players'), i);
        part(a, q, placed);
        (a.behind || []).forEach((b, j) => { if (!(b[0] < b[1])) fail(idx(key(q, 'behind'), j), 'must run from left to right, x0 less than x1'); });
      });
      if (st.pet) part(st.pet, key(p, 'pet'), posed);
    }
  }
  /* The trophy places (format 1.9): in one scene of the pack alone, and no more than the engine hangs. */
  function trophyPlaceRules(pack) {
    let home = null;
    for (const n of Object.keys(pack.scenes || {})) {
      const D = pack.scenes[n].decor || {}, dp = key(key(key('pack', 'scenes'), n), 'decor'), ks = Object.keys(D).filter(d => D[d].kind === 'trophy');
      if (!ks.length) continue;
      if (home !== null) fail(key(dp, ks[0]), 'the trophy places are in ' + home + ' already');
      if (ks.length > TROPHY_PLACES) fail(dp, 'must hold at most ' + TROPHY_PLACES + ' trophy places, not ' + ks.length);
      home = n;
    }
  }
  /* A scene's lent places (format 1.10): none a trophy place, and at most DECOR_LIMITS.lent of them. */
  function lentPlaceRules(sc, sp) {
    const D = sc.decor || {}, dp = key(sp, 'decor'), ks = Object.keys(D).filter(d => D[d].lent);
    for (const d of ks) if (D[d].kind === 'trophy') fail(key(key(dp, d), 'lent'), 'a trophy place is never lent');
    if (ks.length > DECOR_LIMITS.lent) fail(dp, 'must hold at most ' + DECOR_LIMITS.lent + ' lent places, not ' + ks.length);
  }
  /* A decor place's box on the grid, [x0, y0, x1, y1]: x and y are the nail of a hang or a trophy
     place, the top middle of the place, and any other place's foot, its bottom middle (format 1.6). */
  const placeBox = pl => (hangs(pl.kind) ? [pl.x - pl.w / 2, pl.y, pl.x + pl.w / 2, pl.y + pl.h] : [pl.x - pl.w / 2, pl.y - pl.h, pl.x + pl.w / 2, pl.y]);
  /* A scene's decor places under format 1.6: each an even width, so that its middle is a whole
     pixel, and its box on the grid; and no two of them overlapping. */
  function decorPlaceRules(sc, sp) {
    const dp = key(sp, 'decor'), ks = Object.keys(sc.decor || {}), boxes = {};
    for (const d of ks) {
      const pl = sc.decor[d], p = key(dp, d), b = boxes[d] = placeBox(pl);
      if (pl.w % 2) fail(key(p, 'w'), 'must be even');
      if (b[0] < 0 || b[1] < 0 || b[2] > 960 || b[3] > 600) fail(p, 'lies outside the grid');
    }
    for (let i = 0; i < ks.length; i++) for (let j = i + 1; j < ks.length; j++) if (overlaps(boxes[ks[i]], boxes[ks[j]])) fail(key(dp, ks[j]), 'overlaps ' + ks[i]);
  }
  /* The box of the counting corner's ledger or coffer (format 1.7) standing on its foot { x, y },
     [x0, y0, x1, y1] on the grid, its size the engine's (REALM.box). */
  const realmBox = (k, at) => { const [w, h] = REALM.box[k]; return [at.x - w / 2, at.y - h, at.x + w / 2, at.y]; };
  /* A scene's tally under format 1.8: its box on the grid, over no decor place; and from 1.9 its
     lectern's likewise, over the tally neither. */
  function tallyRules(sc, sp) {
    if (!sc.realm) return;
    const p = key(key(sp, 'realm'), 'tally'), t = sc.realm.tally, [w, h] = TALLY.box, b = [t.x - w / 2, t.y, t.x + w / 2, t.y + h];
    if (b[0] < 0 || b[1] < 0 || b[2] > 960 || b[3] > 600) fail(p, 'lies outside the grid');
    for (const d of Object.keys(sc.decor || {})) if (overlaps(b, placeBox(sc.decor[d]))) fail(p, 'overlaps ' + d);
    if (!sc.realm.lectern) return;
    const lp = key(key(sp, 'realm'), 'lectern'), q = sc.realm.lectern, [lw, lh] = LECTERN.box, l = [q.x - lw / 2, q.y - lh, q.x + lw / 2, q.y];
    if (l[0] < 0 || l[1] < 0 || l[2] > 960 || l[3] > 600) fail(lp, 'lies outside the grid');
    if (overlaps(l, b)) fail(lp, 'overlaps the tally');
    for (const d of Object.keys(sc.decor || {})) if (overlaps(l, placeBox(sc.decor[d]))) fail(lp, 'overlaps ' + d);
  }
  /* A scene's counting corner under format 1.7: the ledger's box and the coffer's on the grid,
     apart, and over no decor place. */
  function realmRules(sc, sp) {
    if (!sc.realm) return;
    const rp = key(sp, 'realm'), L = realmBox('ledger', sc.realm.ledger), C = realmBox('coffer', sc.realm.coffer);
    for (const b of [L, C]) if (b[0] < 0 || b[1] < 0 || b[2] > 960 || b[3] > 600) fail(rp, 'lies outside the grid');
    if (overlaps(L, C)) fail(key(rp, 'coffer'), 'overlaps the ledger');
    for (const d of Object.keys(sc.decor || {})) for (const [k, b] of [['ledger', L], ['coffer', C]]) if (overlaps(b, placeBox(sc.decor[d]))) fail(key(rp, k), 'overlaps ' + d);
  }
  /* Calls fn(scalar, path, what, lo, hi) for every scalar of a scene's sky, light and ground, what
     'the offset' or 'the length', lo and hi its range: a length of the sky's box, a puddle's radius
     or a part that sways is at least 1, and an effect's lengths take the least its table gives. */
  function eachPartScalar(sc, sp, fn) {
    const O = WORLD_LIMITS.offset, Lg = WORLD_LIMITS.length;
    const off = (v, p) => fn(v, p, 'the offset', -O, O), len = (v, p, lo) => fn(v, p, 'the length', lo, Lg);
    const pr = (q, p) => { off(q[0], idx(p, 0)); off(q[1], idx(p, 1)); };
    const row = (e, p) => { off(e.from, key(p, 'from')); off(e.to, key(p, 'to')); };
    if (sc.sky) {
      const s = sc.sky, p = key(sp, 'sky'), bp = key(p, 'box');
      pr(s.box.p, key(bp, 'p')); len(s.box.w, key(bp, 'w'), 1); len(s.box.h, key(bp, 'h'), 1);
      for (const name of ['stars', 'twinkle']) {
        if (!s[name]) continue;
        const F = effectOf(name, key(p, name)).fields, q = key(p, name);
        for (const k of Object.keys(F)) {
          if (!has(s[name], k)) continue;
          if (F[k].kind === 'point') pr(s[name][k], key(q, k));
          else if (F[k].kind === 'offset') off(s[name][k], key(q, k));
          else if (F[k].kind === 'length') len(s[name][k], key(q, k), F[k].lo || 0);
          else if (F[k].kind === 'term') fn(s[name][k], key(q, k), 'the value', F[k].lo, F[k].hi);
        }
      }
      if (has(s, 'horizon')) off(s.horizon, key(p, 'horizon'));
    }
    if (sc.light) {
      const l = sc.light, p = key(sp, 'light');
      l.floor.forEach((y, i) => off(y, idx(key(p, 'floor'), i)));
      l.lights.forEach((L, i) => pr(L, idx(key(p, 'lights'), i)));
      (l.casters || []).forEach((c, i) => {
        const q = idx(key(p, 'casters'), i);
        c.pts.forEach((pt, j) => off(pt[0], idx(idx(key(q, 'pts'), j), 0)));
        off(c.base, key(q, 'base'));
        if (c.every) row(c.every, key(q, 'every'));
      });
    }
    if (sc.ground) {
      const g = sc.ground, p = key(sp, 'ground');
      if (g.band) g.band.forEach((y, i) => off(y, idx(key(p, 'band'), i)));
      (g.ledges || []).forEach((l, i) => {
        const q = idx(key(p, 'ledges'), i);
        if (Array.isArray(l)) { pr(l, q); len(l[2], idx(q, 2), 1); } else if (l.slope) l.slope.forEach((x, j) => off(x, idx(key(q, 'slope'), j)));
        else { row(l.every, key(q, 'every')); l.at.forEach((a, j) => { pr(a, idx(key(q, 'at'), j)); len(a[2], idx(idx(key(q, 'at'), j), 2), 1); }); }
      });
      (g.puddles || []).forEach((x, i) => { const q = idx(key(p, 'puddles'), i); pr(x, q); len(x[2], idx(q, 2), 1); len(x[3], idx(q, 3), 1); });
      (g.sway || []).forEach((x, i) => { const q = idx(key(p, 'sway'), i); pr(x, q); len(x[2], idx(q, 2), 1); len(x[3], idx(q, 3), 1); });
      (g.smoke || []).forEach((x, i) => pr(x, idx(key(p, 'smoke'), i)));
    }
  }
  /* A scene's rules for its sky, light and ground (format 1.5): every scalar in its range at both
     ends over the screen's edges; a sky with no window gives its horizon, and its window's panes lie
     on the grid; a scene with a sky has exactly one sky mark; the ground is for a scene outdoors; the
     parts that sway are 600 rows high at most in all; and each caster's outline is convex. */
  function partRules(sc, sp) {
    eachPartScalar(sc, sp, (v, p, what, lo, hi) => within(form(v), lo, hi, p, what, null, SCENE_RANGE));
    const s = sc.sky;
    if (s && !s.window && !has(s, 'horizon')) fail(key(key(sp, 'sky'), 'horizon'), 'is required on a sky with no window');
    if (s && s.window) s.window.panes.forEach((q, i) => {
      const b = [q[0], q[1], q[0] + q[2], q[1] + q[3]];
      if (b[2] > 960 || b[3] > 600) fail(idx(key(key(key(sp, 'sky'), 'window'), 'panes'), i), 'the pane, ' + b.join(' ') + ', leaves the 960 by 600 grid');
    });
    let marks = 0;
    for (const l of sc.still) for (const x of l.shapes) if (x.k === 'sky') marks++;
    if (s && marks !== 1) fail(sp, 'a scene shows its sky through the backdrop once: it needs exactly one sky mark, not ' + marks);
    if (sc.ground && (!s || s.window)) fail(key(sp, 'ground'), 'is only for a scene outdoors, with a sky and no window');
    if (sc.ground && sc.ground.sway) {
      const rows = sc.ground.sway.reduce((n, b) => n + bound(form(b[3]), true, null, SCENE_RANGE), 0);
      if (rows > WORLD_LIMITS.swayRows) fail(key(key(sp, 'ground'), 'sway'), 'holds ' + rows + ' rows in all, more than ' + WORLD_LIMITS.swayRows);
    }
    if (sc.light && sc.light.casters) sc.light.casters.forEach((c, i) => convexRule(c.pts.map(q => [form(q[0]).c, q[1]]), key(idx(key(key(sp, 'light'), 'casters'), i), 'pts')));
  }
  /* Whether every colour a list of shapes uses is one of the down lamp's reds, @lamp.down,
     @lamp.downLo or @lamp.downHi. */
  function downRedOnly(list) {
    let ok = true;
    for (const s of list) eachWColour(s, c => { if (!(typeof c === 'string' && LAMP_REF.test(c))) ok = false; }, '');
    return ok;
  }
  function propRules(pack, v, path, m4) {
    if (v.tv) {
      // the set on each stand lies inside the television's box, from the middle of the stand's foot
      const tp = key(path, 'tv');
      for (const k of TV_STANDS) {
        const S = v.tv.stands[k], sp = key(key(tp, 'stands'), k);
        const check = (e, q, dy) => { if (e && (e[0] < TV_BOX[0] || e[1] - dy < TV_BOX[1] || e[2] > TV_BOX[2] || e[3] - dy > TV_BOX[3])) fail(q, 'paints ' + [e[0], e[1] - dy, e[2], e[3] - dy].join(' ') + ' on the ' + k + ', outside the television\'s box, ' + TV_BOX.join(' ') + ', from the middle of the stand\'s foot'); };
        S.still.forEach((s, i) => check(wextent(pack, s), idx(key(sp, 'still'), i), 0));
        for (const part of ['still', 'moving']) if (v.tv[part]) v.tv[part].forEach((s, i) => check(wextent(pack, s), idx(key(tp, part), i), S.h));
      }
    }
    for (const k of Object.keys(v.kinds)) for (const st of ['up', 'gone']) {
      const x = v.kinds[k][st], p = key(key(key(path, 'kinds'), k), st), cb = classBox(m4)[CLASS_OF[k]];
      const check = (e, q) => { if (e && (e[0] < cb[0] || e[1] < cb[1] || e[2] > cb[2] || e[3] > cb[3])) fail(q, 'paints ' + e.join(' ') + ', outside the ' + CLASS_OF[k] + ' class box, ' + cb.join(' ') + ', from the base'); };
      for (const part of ['still', 'moving']) if (x[part]) x[part].forEach((s, i) => check(wextent(pack, s), idx(key(p, part), i)));
      const L = x.lamp, lp = key(p, 'lamp');
      if (!L) continue;
      if (Array.isArray(L)) check([L[0] - 6, L[1] - 6, L[0] + 6, L[1] + 6], lp);
      else {
        check([L.at[0] - L.box[0] / 2, L.at[1] - L.box[1] / 2, L.at[0] + L.box[0] / 2, L.at[1] + L.box[1] / 2], lp);
        for (const f of ['lit', 'dark']) if (!pack.stamps[L[f]].every(s => s.k === 'pix')) fail(key(lp, f), 'a lamp\'s ' + f + ' drawing is a stamp of pix shapes only');
        if (st === 'gone' && !downRedOnly(pack.stamps[L.lit])) fail(key(lp, 'lit'), 'a gone lamp\'s lit drawing uses only the down lamp\'s reds, @lamp.down, @lamp.downLo and @lamp.downHi, so a device that is down blinks red in every world');
      }
    }
  }
  /* WCAG's relative luminance of a hex colour, its contrast on black and its hue in degrees. */
  function luminance(h) {
    const c = rgb(h).map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); });
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  }
  const contrast = h => (luminance(h) + 0.05) / 0.05;
  function hue(h) {
    const [r, g, b] = rgb(h).map(v => v / 255), mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
    if (d === 0) return null;
    const x = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return (x * 60 + 360) % 360;
  }
  function overlayRules(v, path) {
    const lp = key(path, 'levels');
    for (const l of Object.keys(LEVELS)) v.levels[l].forEach((c, i) => {
      const [h0, h1, c0, c1] = LEVELS[l], h = hue(c), k = contrast(c), p = idx(key(lp, l), i);
      const inHue = h !== null && (h0 <= h1 ? h >= h0 && h <= h1 : h >= h0 || h <= h1);
      if (!inHue) fail(p, 'the ' + l + ' colour must keep a hue from ' + h0 + ' to ' + h1 + ', not ' + (h === null ? 'none' : Math.round(h)));
      if (k < c0 || k > c1) fail(p, 'the ' + l + ' colour must have a contrast on black from ' + c0 + ' to ' + c1 + ', not ' + Math.round(k * 10) / 10);
    });
    const dimmest = Math.min(...v.levels.ok.map(luminance));
    v.levels.sleep.forEach((c, i) => { if (!(luminance(c) < dimmest)) fail(idx(key(lp, 'sleep'), i), 'the sleep colour must be darker than the ok colours'); });
  }
  function presetRules(pack, v, path) {
    const f = k => key(path, k), missing = p => fail(p, 'is missing, and a preset must be complete');
    for (const k of ['name', 'body', 'outfit', 'scenes', 'cast', 'props', 'overlay', 'words', 'picture']) if (!has(v, k)) missing(f(k));
    for (const k of ['items', 'swatches']) if (!has(v.outfit, k)) missing(key(f('outfit'), k));
    for (const s of DEFAULT_SLOTS) if (!has(v.outfit.items, s)) missing(key(key(f('outfit'), 'items'), s));
    for (const s of Object.keys(USER_SETS)) if (!has(v.outfit.swatches, s)) missing(key(key(f('outfit'), 'swatches'), s));
    for (const k of ['quiet', 'for']) if (!has(v.scenes, k)) missing(key(f('scenes'), k));
    for (const r of ROLES) if (!has(v.cast, r)) missing(key(f('cast'), r));
    const fp = key(f('scenes'), 'for'), QUIET = quietConditions(is14(pack));
    for (const c of CONDITIONS) {
      if (QUIET.includes(c)) { if (has(v.scenes.for, c)) fail(key(fp, c), 'has no scene of its own: it is acted in the quiet scene of the moment'); }
      else if (!has(v.scenes.for, c)) missing(key(fp, c));
    }
    const local = n => { const l = localOf(pack, n); return l === null ? null : pack.scenes[l]; };
    v.scenes.quiet.forEach((n, i) => {
      const sc = local(n), p = idx(key(f('scenes'), 'quiet'), i);
      if (!sc) return;
      if (!sc.quiet) fail(p, 'names ' + quote(n) + ', a scene that is not quiet');
      for (const c of QUIET) if (!sc.can.includes(c)) fail(p, 'names ' + quote(n) + ', a quiet scene that cannot act ' + quote(c) + ', which plays in the quiet scene of the moment');
    });
    for (const c of Object.keys(v.scenes.for)) { const sc = local(v.scenes.for[c]); if (sc && !sc.can.includes(c)) fail(key(fp, c), 'names ' + quote(v.scenes.for[c]) + ', a scene whose can does not list ' + quote(c)); }
    const unfit = (d, place) => 'names ' + quote(d) + ', which does not fit this ' + place.kind + ' place of ' + place.w + ' by ' + place.h;
    // the keep's layout: each decoration fits its place, which is not lent (1.10), and goes in one place
    // of the whole layout
    if (v.keep && v.keep.layout) {
      const lp = key(key(path, 'keep'), 'layout'), at = {};
      for (const s of Object.keys(v.keep.layout)) for (const pl of Object.keys(v.keep.layout[s])) {
        const d = v.keep.layout[s][pl], p = key(key(lp, s), pl), dec = pack.decorations[d], place = pack.scenes[s].decor[pl];
        if (place.lent) fail(p, 'names a lent place, which takes lent decorations alone');
        if (!fitsPlace(dec, place)) fail(p, unfit(d, place));
        if (has(at, d)) fail(p, 'names ' + quote(d) + ', which the layout already places at ' + at[d]);
        at[d] = s + '.' + pl;
      }
    }
    // each season's layout (format 1.10): lent decorations alone, each fitting its place, and one with
    // no moving part in a still place; a decoration may go in more than one place
    if (v.seasons) for (const n of Object.keys(v.seasons)) {
      const L = v.seasons[n].layout, lp = key(key(key(path, 'seasons'), n), 'layout');
      for (const s of Object.keys(L)) for (const pl of Object.keys(L[s])) {
        const d = L[s][pl], p = key(key(lp, s), pl), dec = pack.decorations[d], place = pack.scenes[s].decor[pl];
        if (!dec.lent) fail(p, 'names ' + quote(d) + ', which is not lent');
        if (place.still && decorMoves(dec)) fail(p, 'names ' + quote(d) + ', which moves, and the place is still');
        if (!fitsPlace(dec, place)) fail(p, unfit(d, place));
      }
    }
  }
  /* A pet's sprite holds its feet, and each pose is a stamp of pix shapes alone, each at a whole
     point and inside the sprite from its feet, since the pose is painted once into the sprite's
     canvas; and each floor of a spot runs from left to right. */
  function petRules(pack, v, cp) {
    const [w, h] = v.sprite.size, [fx, fy] = v.sprite.feet;
    if (fx > w || fy > h) fail(key(key(cp, 'sprite'), 'feet'), 'must lie in the sprite');
    for (const c of Object.keys(v.coats)) for (const x of PET_POSES) {
      const st = v.coats[c].poses[x], pp = key(key(key(key(cp, 'coats'), c), 'poses'), x);
      pack.stamps[st].forEach((s, i) => {
        if (s.k !== 'pix') fail(pp, 'names a stamp, ' + quote(st) + ', whose shape ' + i + ' is not a pix shape, and a pose is drawn with pix shapes alone');
        if (!Number.isInteger(s.p[0]) || !Number.isInteger(s.p[1])) fail(pp, 'names a stamp, ' + quote(st) + ', whose shape ' + i + ' is not at a whole point');
        const x0 = s.p[0] + fx, y0 = s.p[1] + fy;
        if (x0 < 0 || y0 < 0 || x0 + s.rows[0].length > w || y0 + s.rows.length > h) fail(pp, 'names a stamp, ' + quote(st) + ', whose shape ' + i + ' reaches outside the sprite from its feet');
      });
    }
    const floors = (s, p) => s.floors.forEach((x, i) => { if (!(x[0] < x[1])) fail(idx(key(p, 'floors'), i), 'must run from left to right, x0 less than x1'); });
    for (const n of Object.keys(v.spots)) {
      const sp = key(key(cp, 'spots'), n);
      floors(v.spots[n], sp);
      if (v.spots[n].bed) floors(v.spots[n].bed, key(sp, 'bed'));
    }
  }
  function worldRules(pack) {
    const P = 'pack';
    eachWorldShape(pack, (s, p, ctx) => {
      worldShapeRanges(s, p, ctx);
      if (s.k === 'poly') polyRule(s, p);
    });
    for (const n of Object.keys(pack.scenes || {})) {
      sceneRules(pack.scenes[n], key(key(P, 'scenes'), n), is14(pack));
      partRules(pack.scenes[n], key(key(P, 'scenes'), n));
      if (is16(pack)) decorPlaceRules(pack.scenes[n], key(key(P, 'scenes'), n));
      if (is110(pack)) lentPlaceRules(pack.scenes[n], key(key(P, 'scenes'), n));
      if (is17(pack)) (is18(pack) ? tallyRules : realmRules)(pack.scenes[n], key(key(P, 'scenes'), n));
      stageRules(pack.scenes[n], key(key(P, 'scenes'), n));
    }
    trophyPlaceRules(pack);
    for (const n of Object.keys(pack.cast || {})) {
      const v = pack.cast[n], cp = key(key(P, 'cast'), n);
      if (v.role === 'patron') for (const a of PATRON_ANCHORS) {
        const q = v.anchors[a];
        if (q[0] < -v.box[0] / 2 || q[0] > v.box[0] / 2 || q[1] < -v.box[1] || q[1] > 0) fail(key(key(cp, 'anchors'), a), 'must lie in the patron\'s box, x within half its width and y up to its height above the seat');
      }
      if (v.role === 'pet') petRules(pack, v, cp);
      if (v.role === 'creature' && (v.sprite.feet[0] > v.sprite.size[0] || v.sprite.feet[1] > v.sprite.size[1])) fail(key(key(cp, 'sprite'), 'feet'), 'must lie in the sprite');
      if (v.role === 'foe') {
        const [w, h] = v.sprite.size, [fx, fy] = v.sprite.feet;
        if (fx > w || fy > h) fail(key(key(cp, 'sprite'), 'feet'), 'must lie in the sprite');
        v.crown.forEach((q, i) => { if (q[0] + fx < 0 || q[0] + fx > w || q[1] + fy < 0 || q[1] + fy > h) fail(idx(key(cp, 'crown'), i), 'must lie in the sprite, from its feet'); });
        // a foe that fires (format 1.2) aims in a pose of its own, from a muzzle inside its sprite
        if (v.fires) {
          const q = v.fires.muzzle;
          if (!has(v.poses, FOE_AIM)) fail(key(cp, 'poses'), 'a foe that fires must give the pose "' + FOE_AIM + '"');
          if (q[0] + fx < 0 || q[0] + fx > w || q[1] + fy < 0 || q[1] + fy > h) fail(key(key(cp, 'fires'), 'muzzle'), 'must lie in the sprite, from its feet');
        }
      }
    }
    for (const n of Object.keys(pack.props || {})) propRules(pack, pack.props[n], key(key(P, 'props'), n), is14(pack));
    // the tally's drawing (format 1.8), or the counting corner's two (1.7), and the lectern's (1.9) lie
    // in their boxes, from the box's top left; and what a world gives away is neither for sale nor
    // earned, so no keep.free holds a priced decoration (1.7) or a trophy (1.9); nor, since it is only
    // ever lent, a lent decoration (1.10)
    const boxed = (shapes, p, k, [w, h]) => shapes.forEach((s, i) => {
      const e = wextent(pack, s);
      if (e && (e[0] < 0 || e[1] < 0 || e[2] > w || e[3] > h)) fail(idx(p, i), 'paints ' + e.join(' ') + ', outside the ' + k + '\'s box, 0 0 ' + w + ' ' + h + ', from its top left');
    });
    for (const n of Object.keys(pack.props || {})) {
      const v = pack.props[n], p = key(key(P, 'props'), n);
      for (const k of PANELS) if (v[k]) boxed(v[k].shapes, key(key(p, k), 'shapes'), k, panel(k).box);
      eachLecternList(v, p, (shapes, q) => boxed(shapes, q, 'lectern', LECTERN.box));
    }
    for (const n of Object.keys(pack.worlds || {})) {
      const kp = pack.worlds[n].keep;
      if (kp) for (const d of kp.free) if (pack.decorations && has(pack.decorations, d) && has(pack.decorations[d], 'price')) fail(key(key(P, 'decorations'), d), 'is priced and free in ' + n);
      if (kp) kp.free.forEach((d, i) => { if (has(pack.decorations[d], 'milestone')) fail(idx(key(key(key(key(P, 'worlds'), n), 'keep'), 'free'), i), 'names ' + quote(d) + ', a trophy, which is earned'); });
      if (kp) kp.free.forEach((d, i) => { if (pack.decorations[d].lent) fail(idx(key(key(key(key(P, 'worlds'), n), 'keep'), 'free'), i), 'names ' + quote(d) + ', which is lent'); });
    }
    for (const n of Object.keys(pack.overlays || {})) overlayRules(pack.overlays[n], key(key(P, 'overlays'), n));
    for (const n of Object.keys(pack.words || {})) {
      const v = pack.words[n], wp = key(key(P, 'words'), n);
      // longest first, by the text a template writes itself: what fills a placeholder is the
      // collector's, and {short} is shorter than {n} by its nature
      const fixed = t => Array.from(t.replace(PLACEHOLDER, '')).length;
      for (const sec of ['quiet', 'captions']) if (v[sec]) for (const k of Object.keys(v[sec])) v[sec][k].forEach((t, i) => {
        if (i && fixed(t) > fixed(v[sec][k][i - 1])) fail(idx(key(key(wp, sec), k), i), 'the templates of a part run longest first, by their text outside the placeholders');
      });
    }
    for (const n of Object.keys(pack.worlds || {})) presetRules(pack, pack.worlds[n], key(key(P, 'worlds'), n));
  }

  /* The upgrades (format 1.11). An upgrade changes the drawing of its scene and nothing else, so a
     layer that waits on one declares no group that the scene's bed, screen or target moves, holds no
     mark, and is not the layer that lets the scene act wan_down: the sky, the devices, the gear at rest,
     the sleeper, the monarch and the parts the acts move are drawn in every mix of upgrades. Each
     upgrade's view is 3 to 2 and on the grid; one that must be owned first costs less; one that opens
     its scene opens a quiet one, alone, and no preset lists that scene among its quiet ones, for a
     condition or in its keep's layout; and a layer of its scene waits on every other. A preset's
     seasons may lay out a scene that is bought, and its layout lies unused until the scene is open. */
  function upgradeRules(pack) {
    const P = 'pack', up = key(P, 'upgrades'), U = pack.upgrades || {}, waited = new Set(), opener = {};
    for (const n of Object.keys(pack.scenes || {})) {
      const sc = pack.scenes[n], sp = key(key(P, 'scenes'), n), moved = {};
      if (sc.bed) moved[sc.bed.blanket] = 'the bed\'s';
      if (sc.screen) moved[sc.screen.group] = 'the screen\'s';
      if (sc.target) moved[sc.target.group] = 'the target\'s';
      for (const k of LAYERED) sc[k].forEach((l, i) => {
        const owns = (l.when || []).map(w => ownOf(w.replace(/^!/, ''))).filter(u => u);
        if (!owns.length) return;
        const lp = idx(key(sp, k), i);
        for (const u of owns) waited.add(u);
        for (const g of Object.keys(l.groups || {})) if (has(moved, g)) fail(key(lp, 'groups'), quote(g) + ' is ' + moved[g] + ', and may not wait on an upgrade');
        for (const s of l.shapes) if (MARKS.includes(s.k)) fail(lp, 'waits on an upgrade and holds the mark ' + quote(s.k));
        if (l.when.includes('cond:wan_down')) fail(lp, 'waits on an upgrade and names "cond:wan_down", which lets the scene act it');
      });
    }
    const R = UPGRADE_VIEW.ratio;
    for (const u of Object.keys(U)) {
      const v = U[u], p = key(up, u), vp = key(p, 'view'), [x, y, w, h] = v.view;
      if (w * R[1] !== h * R[0]) fail(vp, 'must be ' + R[0] + ' to ' + R[1] + ', width to height, not ' + w + ' by ' + h);
      if (x + w > 960 || y + h > 600) fail(vp, 'lies outside the grid');
      if (v.opens && has(v, 'after')) fail(key(p, 'after'), 'may not be given to an upgrade that opens its scene, which every other upgrade of that scene waits on');
      if (has(v, 'after') && !(U[v.after].price < v.price)) fail(key(p, 'after'), 'must cost less than the upgrade that needs it');
      if (v.opens) {
        if (!pack.scenes[v.scene].quiet) fail(key(p, 'opens'), 'opens ' + quote(v.scene) + ', a scene that is not quiet');
        if (has(opener, v.scene)) fail(key(p, 'opens'), 'opens ' + quote(v.scene) + ', which ' + quote(opener[v.scene]) + ' opens already');
        opener[v.scene] = u;
      } else if (!waited.has(u)) fail(p, 'no layer of ' + cut(v.scene, LIMITS.quote) + ' waits on it');
    }
    for (const w of Object.keys(pack.worlds || {})) {
      const v = pack.worlds[w], wp = key(key(P, 'worlds'), w), sp = key(wp, 'scenes');
      const no = (name, p) => { const l = localOf(pack, name); if (l !== null && has(opener, l)) fail(p, 'names ' + quote(name) + ', which is bought'); };
      v.scenes.quiet.forEach((n, i) => no(n, idx(key(sp, 'quiet'), i)));
      for (const c of Object.keys(v.scenes.for)) no(v.scenes.for[c], key(key(sp, 'for'), c));
      if (v.keep && v.keep.layout) for (const s of Object.keys(v.keep.layout)) no(s, key(key(key(wp, 'keep'), 'layout'), s));
    }
  }

  /* ---- Step 8 for 1.1: counts and costs ---- */

  /* How many bands a world fill paints a row in: a pick, a mix and the down lamp are one colour,
     a set a cast member binds is the user's, and its own palettes are read like the pack's. */
  function wbands(pack, f, ctx) {
    if (Array.isArray(f)) return f.length;
    if (typeof f !== 'string' || f[0] !== '@' || LAMP_REF.test(f)) return 1;
    const m = REF.exec(f), mem = ctx.member;
    if (m[1] === 'pick') return 1;
    if (mem && ((mem.sets && has(mem.sets, m[1])) || (mem.palettes && has(mem.palettes, m[1])))) {
      if (mem.sets && has(mem.sets, m[1])) return USER_SETS[mem.sets[m[1]]][m[2]] === 'bands' ? LIMITS.bands : 1;
      return wbands(pack, mem.palettes[m[1]][m[2]], ctx);
    }
    return bandCount(pack, f);
  }
  /* What a world shape costs and adds to the counts: { cost, n, glows, effects, tiles }, a tile
     with its repeats and a stamp with its shapes counted out. An effect costs what its own cost
     function gives for its fields at the ends of the ranges they lean on, its glows among them. */
  function wcost(pack, s, ctx) {
    const R = rangesOf(ctx), one = { cost: 0, n: 1, glows: 0, effects: 0, tiles: 0 };
    switch (s.k) {
      case 'glow': return Object.assign(one, { cost: 3, glows: 1 });
      case 'dith': return Object.assign(one, { cost: Math.ceil(Math.max(0, span2(s.h, R)[1]) / 2) * Math.ceil(Math.max(0, span2(s.w, R)[1]) / 4) });
      case 'fx': {
        const fx = effectOf(s.fx, 'fx'), b = fxBounds(s, fx.fields, R), c = fx.cost(b), g = fx.glows(b);
        return Object.assign(one, { cost: Number.isFinite(c) ? Math.ceil(c) : Infinity, glows: Number.isFinite(g) ? g : Infinity, effects: 1 });
      }
      case 'use': {
        const t = { cost: 0, n: 0, glows: 0, effects: 0, tiles: 0 };
        for (const x of pack.stamps[s.stamp]) addCost(t, wcost(pack, x, { where: 'stamp' }), 1);
        return t;
      }
      case 'tile': {
        const xs = tileX(s), reps = Math.max(0, Math.floor((xs[1] - xs[0]) / s.step) + 1), t = { cost: 0, n: 0, glows: 0, effects: 0, tiles: 1 };
        const inner = { cost: 0, n: 0, glows: 0, effects: 0, tiles: 0 }, c = Object.assign({}, ctx, { tile: s });
        for (const x of s.shapes) addCost(inner, wcost(pack, x, c), 1);
        addCost(t, inner, reps);
        return t;
      }
      default:
        // the weapon at a rest that names a stamp: the stamp twice, under each end of the blade
        if (s.k === 'rest' && s.slot === 'main' && ctx.scene && ctx.scene.rests && ctx.scene.rests[s.at] && ctx.scene.rests[s.at].stamp !== undefined) {
          const t = zero();
          for (const x of pack.stamps[ctx.scene.rests[s.at].stamp]) addCost(t, wcost(pack, x, { where: 'stamp' }), REST_STAMPS);
          return t;
        }
        if (MARKS.includes(s.k)) return one;
        return Object.assign(one, { cost: shapeCost(pack, s, 'scene', R, s.k === 'pix' ? 1 : wbands(pack, s.fill, ctx)) });
    }
  }
  /* An effect's fields as its cost function takes them (effects.js): each scalar its least and
     greatest over the ranges R, a point two of those, any other field its value, a field left out
     its default, and the screen's edges in view. */
  function fxBounds(s, F, R) {
    const b = { view: { L: R.L, R: R.R, T: R.T, W: R.W } };
    for (const k of Object.keys(F)) {
      const v = has(s, k) ? s[k] : F[k].def, kind = F[k].kind;
      b[k] = kind === 'point' ? [span2(v[0], R), span2(v[1], R)] : FX_SCALARS.includes(kind) ? span2(v, R) : v;
    }
    return b;
  }
  function addCost(t, c, times) { for (const k of ['cost', 'n', 'glows', 'effects']) t[k] += c[k] * times; t.tiles += c.tiles; }
  const zero = () => ({ cost: 0, n: 0, glows: 0, effects: 0, tiles: 0 });
  function listCost(pack, list, ctx) { const t = zero(); for (const s of list) addCost(t, wcost(pack, s, ctx), 1); return t; }
  function worldCounts(pack) {
    const P = 'pack', L = WORLD_LIMITS, out = { scenes: {}, cast: {}, props: {}, stamps: {} };
    // fail at path when got passes lim: "<before> <got> <after>, more than <lim>"
    const cap = (p, got, lim, before, after) => { if (got > lim) fail(p, before + ' ' + got + ' ' + after + ', more than ' + lim); };
    for (const [sec, lim, what] of [['stamps', L.stamps, 'stamps'], ['scenes', L.scenes, 'scenes'], ['cast', L.cast, 'cast members'], ['props', L.props, 'prop sets'],
      ['words', L.words, 'word sets'], ['overlays', L.overlays, 'overlays'], ['worlds', L.worlds, 'worlds'], ['skies', L.skies, 'sky sets']]) cap(key(P, sec), Object.keys(pack[sec] || {}).length, lim, 'holds', what);
    // a scene can be drawn under any world's sky: its costs are the worst of the pack's sky sets
    // and the code's
    const skies = Object.keys(pack.skies || {}).map(k => pack.skies[k]);
    // and each sky set is costed over the sky library's reference scenes, whatever scenes its own pack
    // gives, since a preset's sky is drawn over the base world's scenes too: what it draws must leave
    // room for a scene's own moving layers
    if (skyLib()) for (const id of Object.keys(pack.skies || {})) {
      const S = skyLib(), c = S.setCost(pack.skies[id]), R = S.SET_ROOM, sp = key(key(P, 'skies'), id), over = 'over the reference scenes';
      cap(sp, c.fills, R.fills, 'costs up to', 'fills in one frame ' + over);
      cap(sp, c.glows, R.glows, 'draws', 'glows in one frame ' + over);
      cap(sp, c.blits, R.blits, 'draws', 'blits in one frame ' + over);
      cap(sp, c.visits, R.visits, 'visits', 'pixels to repaint the still layers ' + over);
    }
    for (const n of Object.keys(pack.stamps || {})) out.stamps[n] = listCost(pack, pack.stamps[n], { where: 'stamp' }).cost;
    for (const n of Object.keys(pack.scenes || {})) {
      const v = pack.scenes[n], sp = key(key(P, 'scenes'), n);
      cap(sp, v.still.length + v.moving.length + v.over.length, L.layers, 'holds', 'layers');
      const still = zero(), frame = zero();
      for (const l of v.still) addCost(still, listCost(pack, l.shapes, { where: 'still', scene: v }), 1);
      for (const k of ['moving', 'over']) for (const l of v[k]) addCost(frame, listCost(pack, l.shapes, { where: k, scene: v }), 1);
      // the pole, once under each of the three high places
      if (v.pole) addCost(frame, listCost(pack, v.pole, { where: 'pole' }), 3);
      cap(sp, still.tiles + frame.tiles, L.tiles, 'holds', 'tiles');
      cap(sp, still.effects + frame.effects, L.effects, 'draws', 'effects, tiles counted out');
      cap(key(sp, 'still'), still.n, L.stillShapes, 'draws', 'shapes, tiles and stamps counted out');
      cap(key(sp, 'still'), still.cost, L.stillCost, 'costs up to', 'fills');
      cap(sp, frame.n, L.frameShapes, 'draws', 'shapes in one frame of its moving and over layers, tiles and stamps counted out');
      cap(sp, frame.cost, L.frameCost, 'costs up to', 'fills in one frame of its moving and over layers');
      cap(sp, frame.glows, L.glows, 'draws', 'glows in one frame');
      out.scenes[n] = { still: { n: still.n, cost: still.cost }, frame: { n: frame.n, cost: frame.cost, glows: frame.glows } };
      let wx = null;
      if ((v.sky || v.light) && skyLib()) {
        // format 1.5: the weather over the scene, its worst frame at every state and wind and its
        // worst repaint of the still layers, at the widest screen. The weather is drawn by the
        // engine's sky library, sky.js, which costs it; a page without it draws no weather, and so
        // reads the scene's own costs alone, as the admin page does
        const S = skyLib(), parts = S.partsOf(v, S.WIDE);
        wx = { fills: 0, glows: 0, blits: 0, visits: 0, still: 0 };
        // the ledges and casters the scene's rows lay out, at the widest screen the checks assume, and
        // the widest ledge: the snow and the shadows repaint every one of them
        const R = SCENE_RANGE, widest = S.laidOut(v, { HL: R.L[0], HR: R.R[1], HT: R.T[0] });
        cap(key(sp, 'ground'), widest.ledges, L.laidLedges, 'lays out', 'ledges at the widest screen');
        cap(key(sp, 'light'), widest.casters, L.laidCasters, 'lays out', 'casters at the widest screen');
        cap(key(sp, 'ground'), widest.width, L.ledgeWidth, 'has a ledge', 'wide at the widest screen');
        for (const set of skies.concat([S.MEDIEVAL])) { const c = S.costOf(set, parts); for (const k of Object.keys(wx)) wx[k] = Math.max(wx[k], c[k]); }
        // the snow lying, the wet ground and the haze, painted into the backdrop with its still layers
        cap(key(sp, 'still'), still.cost + wx.still, L.stillCost, 'costs up to', 'fills with the weather\'s');
        out.scenes[n].still.weather = wx.still;
        const blits = wx.blits + frame.glows;
        cap(sp, frame.cost + wx.fills, L.frameCost, 'costs up to', 'fills in one frame of its moving and over layers and the weather');
        cap(sp, frame.glows + wx.glows, L.glows, 'draws', 'glows in one frame');
        cap(sp, blits, L.blits, 'draws', 'blits in one frame');
        cap(sp, wx.visits, L.visits, 'visits', 'pixels to repaint its still layers');
        Object.assign(out.scenes[n].frame, { weather: { cost: wx.fills, glows: wx.glows }, blits, visits: wx.visits });
      }
      if (is16(pack)) {
        // format 1.6: each decor place keeps room for the largest decoration the format allows, its
        // still part in the backdrop and its moving part in every frame, the weather's counted too;
        // from 1.8 a scene with a tally keeps room for its drawing and its figures in the backdrop;
        // and in 1.7 one with a counting corner kept room for that, in the backdrop and every frame.
        // From 1.9 a trophy place keeps room in the backdrop alone, since a trophy has no moving part,
        // and a scene with a lectern keeps room for it there too. From 1.10 a lent place keeps room for
        // the largest lent decoration (LENT_RESERVE) in place of the largest decoration, and nothing in a
        // frame when it is still
        const D = v.decor || {}, ks = Object.keys(D), R = DECOR_RESERVE, LR = LENT_RESERVE;
        const lent = ks.filter(d => D[d].lent), kl = lent.length, kls = lent.filter(d => D[d].still).length, k = ks.length;
        const kf = ks.filter(d => D[d].kind !== 'trophy' && !D[d].lent).length;
        const m8 = is18(pack), corner = is17(pack) && !!v.realm, C = m8 ? TALLY.reserve : REALM.reserve, lect = corner && !!v.realm.lectern, Q = lect ? LECTERN.reserve.still : { n: 0, cost: 0 };
        const ls = { n: kl * LR.still.n, cost: kl * LR.still.cost }, lf = { n: (kl - kls) * LR.frame.n, cost: (kl - kls) * LR.frame.cost };
        const rs = { n: (k - kl) * R.still.n + ls.n, cost: (k - kl) * R.still.cost + ls.cost }, rf = { n: kf * R.frame.n + lf.n, cost: kf * R.frame.cost + lf.cost };
        const cs = corner ? { n: C.still.n + Q.n, cost: C.still.cost + Q.cost } : { n: 0, cost: 0 }, cf = corner && C.frame ? C.frame : { n: 0, cost: 0 };
        const by = (k ? 'its decor places\' reserve' : '') + (k && corner ? (lect ? ', ' : ' and ') : '') + (corner ? (m8 ? 'the tally\'s' : 'the counting corner\'s') : '') + (lect ? ' and the lectern\'s' : '');
        if (k || corner) {
          cap(key(sp, 'still'), still.n + rs.n + cs.n, L.stillShapes, 'draws', 'shapes with ' + by + ', tiles and stamps counted out');
          cap(key(sp, 'still'), still.cost + (wx ? wx.still : 0) + rs.cost + cs.cost, L.stillCost, 'costs up to', 'fills with ' + (wx ? 'the weather\'s and ' : '') + by);
          cap(sp, frame.n + rf.n + cf.n, L.frameShapes, 'draws', 'shapes in one frame of its moving and over layers and ' + by + ', tiles and stamps counted out');
          cap(sp, frame.cost + (wx ? wx.fills : 0) + rf.cost + cf.cost, L.frameCost, 'costs up to', 'fills in one frame of its moving and over layers' + (wx ? ', the weather and ' : ' and ') + by);
        }
        out.scenes[n].decor = { places: k, still: rs, frame: rf };
        // the lent places' part of it, from 1.10
        if (is110(pack)) out.scenes[n].decor.lent = { places: kl, still: ls, frame: lf };
        if (corner) out.scenes[n].realm = m8 ? { still: { n: cs.n, cost: cs.cost } } : { still: { n: cs.n, cost: cs.cost }, frame: { n: cf.n, cost: cf.cost } };
        if (v.stages) {
          // format 1.9: each player of a stage is one shape and one blit in a frame, and one glow and a
          // blit more with a glow; of its day and its night players the larger number counts, and the
          // stages are added together, since one may leave while another comes
          const st = { n: 0, blits: 0, glows: 0 }, tp = key(sp, 'stages');
          for (const c of Object.keys(v.stages)) {
            const at = l => v.stages[c].players.filter(a => !a.when || a.when === l), lit = l => at(l).filter(a => a.glow).length;
            const n = Math.max(at('day').length, at('night').length), g = Math.max(lit('day'), lit('night'));
            st.n += n; st.glows += g; st.blits += Math.max(at('day').length + lit('day'), at('night').length + lit('night'));
          }
          cap(tp, frame.n + rf.n + cf.n + st.n, L.frameShapes, 'draws', 'shapes in one frame with the rest of the scene and its reserves');
          cap(tp, frame.glows + (wx ? wx.glows : 0) + st.glows, L.glows, 'draws', 'glows in one frame with the rest of the scene');
          cap(tp, frame.glows + (wx ? wx.blits : 0) + st.blits, L.blits, 'draws', 'blits in one frame with the rest of the scene');
          out.scenes[n].stages = st;
        }
      }
    }
    for (const n of Object.keys(pack.cast || {})) {
      const v = pack.cast[n], cp = key(key(P, 'cast'), n), c = { where: v.role, member: v };
      if (v.role === 'patron') {
        const still = v.still.reduce((t, pt) => t + listCost(pack, pt.shapes, c).cost, 0);
        cap(key(cp, 'still'), still, L.patronStill, 'costs up to', 'fills');
        const states = {};
        for (const m of MOUTHS) { states[m] = listCost(pack, v.states[m], c).cost; cap(key(key(cp, 'states'), m), states[m], L.patronState, 'costs up to', 'fills'); }
        out.cast[n] = { still, states };
      } else if (v.role === 'foe') {
        const poses = {};
        for (const x of foePoses(v)) {
          poses[x] = v.poses[x].parts.reduce((t, q) => t + listCost(pack, v.parts[q], c).cost, 0) + listCost(pack, v.poses[x].shapes, c).cost;
          cap(key(key(cp, 'poses'), x), poses[x], L.poseCost, 'costs up to', 'fills');
        }
        out.cast[n] = { poses };
      } else if (v.role === 'pet') {
        const coats = {};
        for (const k of Object.keys(v.coats)) {
          coats[k] = {};
          for (const x of PET_POSES) {
            coats[k][x] = listCost(pack, pack.stamps[v.coats[k].poses[x]], { where: 'stamp' }).cost;
            cap(key(key(key(key(cp, 'coats'), k), 'poses'), x), coats[k][x], L.poseCost, 'costs up to', 'fills');
          }
        }
        out.cast[n] = { coats };
      } else if (v.role === 'creature') {
        const poses = {};
        for (const x of Object.keys(v.poses)) { poses[x] = listCost(pack, v.poses[x], c).cost; cap(key(key(cp, 'poses'), x), poses[x], L.poseCost, 'costs up to', 'fills'); }
        out.cast[n] = { poses };
      } else {
        const frames = {};
        for (const x of FLAPS) { frames[x] = listCost(pack, v.frames[x], c).cost; cap(key(key(cp, 'frames'), x), frames[x], L.critterFrame, 'costs up to', 'fills'); }
        frames.dead = listCost(pack, v.dead, c).cost;
        cap(key(cp, 'dead'), frames.dead, L.critterFrame, 'costs up to', 'fills');
        out.cast[n] = { frames };
      }
    }
    for (const n of Object.keys(pack.props || {})) {
      out.props[n] = {};
      for (const k of Object.keys(pack.props[n].kinds)) {
        out.props[n][k] = {};
        for (const st of ['up', 'gone']) {
          const x = pack.props[n].kinds[k][st], p = key(key(key(key(key(P, 'props'), n), 'kinds'), k), st), c = { where: 'prop', kind: k };
          const still = listCost(pack, x.still, c).cost;
          // a lamp of the kind's own, its lit and dark drawings, moves with the lamp's loop
          const moving = (x.moving ? listCost(pack, x.moving, c).cost : 0) + (!x.lamp || Array.isArray(x.lamp) ? 0 : out.stamps[x.lamp.lit] + out.stamps[x.lamp.dark]);
          cap(key(p, 'still'), still, L.kindStill, 'costs up to', 'fills');
          cap(p, moving, L.kindMoving, 'costs up to', 'fills in its moving part and its own lamp');
          out.props[n][k][st] = { still, moving };
        }
      }
      // the television: its set and each stand painted once, its picture each frame
      const tv = pack.props[n].tv;
      if (tv) {
        const tp = key(key(key(P, 'props'), n), 'tv'), c = { where: 'prop', kind: 'tv' };
        const set = listCost(pack, tv.still, c).cost, moving = tv.moving ? listCost(pack, tv.moving, c).cost : 0;
        for (const k of TV_STANDS) cap(key(key(key(tp, 'stands'), k), 'still'), set + listCost(pack, tv.stands[k].still, c).cost, L.kindStill, 'costs up to', 'fills with the set on it');
        cap(key(tp, 'moving'), moving, L.kindMoving, 'costs up to', 'fills');
        out.props[n].tv = { still: set, moving };
      }
      // the tally's drawing (format 1.8), painted once into the backdrop, or the counting corner's two (1.7)
      for (const k of PANELS) {
        const x = pack.props[n][k];
        if (!x) continue;
        const kp = key(key(key(P, 'props'), n), k), cost = listCost(pack, x.shapes, { where: 'prop', kind: k });
        cap(kp, cost.n, panel(k).drawing.shapes, 'draws', 'shapes, tiles and stamps counted out');
        cap(kp, cost.cost, panel(k).drawing.cost, 'costs up to', 'fills');
        out.props[n][k] = { n: cost.n, cost: cost.cost };
      }
      // the lectern's (format 1.9): the stand with each book, and the most of any
      let stand = null;
      eachLecternList(pack.props[n], key(key(P, 'props'), n), (shapes, p, i) => {
        const c = listCost(pack, shapes, { where: 'prop', kind: 'lectern' }), d = LECTERN.drawing;
        if (i < 0) { stand = c; out.props[n].lectern = { n: 0, cost: 0 }; return; }
        cap(p, stand.n + c.n, d.shapes, 'draws', 'shapes with the stand, tiles and stamps counted out');
        cap(p, stand.cost + c.cost, d.cost, 'costs up to', 'fills with the stand');
        const most = out.props[n].lectern;
        most.n = Math.max(most.n, stand.n + c.n); most.cost = Math.max(most.cost, stand.cost + c.cost);
      });
    }
    return freeze(out);
  }

  /* ---- Step 9 and looks: compiling to records --------------------------------------------------- */

  const RH = 0, RV = 1, ELL = 2, RRECT = 3, POLY = 4, STRIP = 5, PIX = 6;
  const rgba = c => 'rgba(' + parseInt(c.rgb.slice(1, 3), 16) + ',' + parseInt(c.rgb.slice(3, 5), 16) + ',' + parseInt(c.rgb.slice(5, 7), 16) + ',' + c.a + ')';
  /* A literal colour or band list (no references) as the primitives take it. */
  function literal(v) {
    if (Array.isArray(v)) return freeze(v.map(b => [b[0], literal(b[1])]));
    return typeof v === 'string' ? v : rgba(v);
  }
  /* A colour or fill, references resolved against pal: { base, skin, hair, tabard, plume, own }. */
  function resolveFill(v, pal) {
    if (Array.isArray(v)) return freeze(v.map(b => [b[0], resolveFill(b[1], pal)]));
    if (isObj(v)) return rgba(v);
    if (v[0] !== '@') return v;
    const m = REF.exec(v), set = m[1];
    const sets = set === 'base' ? BASE : has(USER_SETS, set) ? pal[set] : pal.own[set];
    return sets[m[2]];
  }
  /* The pack's own palettes, with their references to @base resolved. */
  function ownPalettes(pack) {
    const out = {};
    for (const s of Object.keys(pack.palettes || {})) {
      out[s] = {};
      for (const e of Object.keys(pack.palettes[s])) out[s][e] = resolveFill(pack.palettes[s][e], { own: {} });
    }
    return freeze(out);
  }

  /* A scalar compiled: a number, or [c, value index, coefficient, ...] for the named values the
     engine sets each frame. The build's differences are folded into c here. */
  function cscalar(v, env, side, shift) {
    if (typeof v === 'number') return v + shift;
    let c = (has(v, 'c') ? v.c : 0) + shift;
    const t = [];
    for (const n of Object.keys(v)) {
      if (n === 'c' || v[n] === 0) continue;
      if (has(env.diffs, n)) c += v[n] * env.diffs[n];
      else t.push(VALUE[n === 'step' ? (side === 'L' ? 'stepL' : 'stepR') : n], v[n]);
    }
    return t.length ? [c].concat(t) : c;
  }
  /* Where a named anchor is: its index, and the offset folded into points hung on it (the helmet's
     mount for the plume, the shield's hold point for the off hand). */
  function place(name, side, env) {
    if (name === 'plume') return env.plume;
    if (name === 'off') return { a: ANCHOR.off, dx: -env.hold[0], dy: -env.hold[1] };
    if (name === 'rest') return env.rest;
    const n = has(SIDED, name) ? SIDED[name][side === 'L' ? 0 : 1] : name;
    return { a: ANCHOR[n], dx: 0, dy: 0 };
  }
  function cpoint(v, at, side, env) {
    if (Array.isArray(v)) return { m: 0, a: at.a, x: cscalar(v[0], env, side, at.dx), y: cscalar(v[1], env, side, at.dy), s: 0, p: 0 };
    if (has(v, 'frame')) return { m: 1, a: MAIN, x: has(v, 'x') ? cscalar(v.x, env, side, 0) : 0, y: has(v, 'y') ? cscalar(v.y, env, side, 0) : 0, s: v.s, p: v.p };
    const q = place(v.at, side, env);
    return { m: 0, a: q.a, x: cscalar(v.x, env, side, q.dx), y: cscalar(v.y, env, side, q.dy), s: 0, p: 0 };
  }
  function record(k, a) {
    return { k, a, f: null, sf: false, p: null, w: 0, h: 0, r: 0, rx: 0, ry: 0, c0: null, c1: null, pts: null, buf: null, dir: 0, p0: null, p1: null, hw0: 0, hw1: 0, pw: 0, ph: 0, pf: null };
  }
  function cshape(s, at, side, env) {
    const an = has(s, 'at') ? place(s.at, side, env) : at;
    const r = record(0, an.a), sc = v => cscalar(v, env, side, 0), pt = v => cpoint(v, an, side, env);
    if (has(s, 'fill')) { r.f = resolveFill(s.fill, env.pal); r.sf = s.fill === '@skin.face'; }
    if (has(s, 'clip')) { r.c0 = s.clip[0] === null ? null : cscalar(s.clip[0], env, side, an.dy); r.c1 = s.clip[1] === null ? null : cscalar(s.clip[1], env, side, an.dy); }
    switch (s.k) {
      case 'rect': r.k = typeof r.f === 'string' ? RH : RV; r.p = pt(s.p); r.w = sc(s.w); r.h = sc(s.h); break;
      case 'ell': r.k = ELL; r.p = pt(s.p); r.rx = sc(s.rx); r.ry = sc(s.ry); break;
      case 'rrect': r.k = RRECT; r.p = pt(s.p); r.w = sc(s.w); r.h = sc(s.h); r.r = sc(s.r); break;
      case 'poly': r.k = POLY; r.pts = s.pts.map(pt); r.buf = s.pts.map(() => [0, 0]); r.dir = s.dir === 'rows' ? 0 : s.dir === 'cols' ? 1 : 2; break;
      case 'strip': r.k = STRIP; r.p0 = pt(s.p0); r.p1 = pt(s.p1); r.hw0 = sc(s.hw0); r.hw1 = sc(s.hw1); break;
      case 'pix': {
        r.k = PIX; r.p = pt(s.p); r.pw = s.rows[0].length; r.ph = s.rows.length;
        const km = {}, w = r.pw, grid = [];
        for (const ch of Object.keys(s.key)) km[ch] = resolveFill(s.key[ch], env.pal);
        for (const row of s.rows) for (const ch of row) grid.push(ch === '.' ? null : km[ch]);
        r.pf = (i, j) => grid[j * w + i];
        break;
      }
    }
    return r;
  }
  function cparts(list, env, out) {
    for (const pt of list) {
      const at = place(pt.at, pt.side, env);
      for (const s of pt.shapes) out.push(cshape(s, at, pt.side, env));
    }
    return out;
  }
  function cshapes(list, at, env, out) { for (const s of list) out.push(cshape(s, at, undefined, env)); return out; }

  /* The constant offset of a mount point, its build terms folded. */
  function mount(v, env) { return [cscalar(v[0], env, undefined, 0), cscalar(v[1], env, undefined, 0)]; }

  /* Every list a look draws. c: { build, diffs, pal (per pack id), items: slot -> { pack, item } }. */
  function compileLists(c) {
    const env = (x, extra) => Object.assign({ diffs: c.diffs, pal: c.pal(x.pack), hold: [0, 0], plume: null, rest: { a: ANCHOR.rest, dx: 0, dy: 0 } }, extra);
    const L = { body: [], headOn: [], headOff: [], pauldrons: [], armL: [], armR: [], gauntL: [], gauntR: [], main: [], off: [], restHelmet: [], restOff: [] };
    const it = s => c.items[s] || null;
    for (const s of ['back', 'legs', 'boots', 'torso']) if (it(s)) cparts(it(s).item.parts, env(it(s)), L.body);
    const helmet = it('helmet'), plume = it('plume'), hair = it('hair');
    if (hair && hair.item.views) cparts(hair.item.views.helmeted, env(hair), L.headOn);
    if (helmet && plume && helmet.item.mounts) {
      const m = mount(helmet.item.mounts.plume, env(helmet));
      cparts(plume.item.parts, env(plume, { plume: { a: ANCHOR.head, dx: m[0], dy: m[1] } }), L.headOn);
    }
    if (helmet) cparts(helmet.item.parts, env(helmet), L.headOn);
    const head = { pack: c.build.pack, item: c.build.pack.items[c.build.b.head] };
    cparts(head.item.parts, env(head), L.headOff);
    if (hair) cparts(hair.item.parts, env(hair), L.headOff);
    if (it('pauldrons')) cparts(it('pauldrons').item.parts, env(it('pauldrons')), L.pauldrons);
    for (const [s, l, r] of [['arms', L.armL, L.armR], ['gauntlets', L.gauntL, L.gauntR]]) {
      if (!it(s)) continue;
      for (const pt of it(s).item.parts) cparts([pt], env(it(s)), pt.side === 'L' ? l : r);
    }
    if (it('main')) cparts(it('main').item.parts, env(it('main')), L.main);
    const off = it('off');
    if (off) cparts(off.item.parts, env(off, { hold: off.item.hold }), L.off);
    if (helmet && helmet.item.rest) {
      // the plume first, behind the helmet, as on the worn helmet
      if (plume && plume.item.rest && helmet.item.rest.mounts) {
        const m = mount(helmet.item.rest.mounts.plume, env(helmet)), at = { a: ANCHOR.rest, dx: m[0], dy: m[1] };
        cshapes(plume.item.rest.shapes, at, env(plume, { rest: at }), L.restHelmet);
      }
      cshapes(helmet.item.rest.shapes, { a: ANCHOR.rest, dx: 0, dy: 0 }, env(helmet), L.restHelmet);
    }
    if (off && off.item.rest) cshapes(off.item.rest.shapes, { a: ANCHOR.rest, dx: 0, dy: 0 }, env(off), L.restOff);
    // a weapon with a stowed view (format 1.2) gets bodyStowed, the body with the view drawn in it:
    // after the back slot when slung (layer back), after the torso when holstered (layer body). The
    // knight draws it in place of body while the weapon is put away. A look without one has no such
    // list, so every look of 1.0 and 1.1 compiles as before
    const main = it('main');
    if (main && main.item.stowed) {
      const view = [], back = main.item.stowed.layer === 'back';
      cparts(main.item.stowed.parts, env(main), view);
      L.bodyStowed = [];
      for (const sl of ['back', 'legs', 'boots', 'torso']) {
        if (it(sl)) cparts(it(sl).item.parts, env(it(sl)), L.bodyStowed);
        if (sl === (back ? 'back' : 'torso')) L.bodyStowed.push(...view);
      }
    }
    return L;
  }

  /* Placeholder colours for compiling a pack on its own, with no look chosen. */
  const NEUTRAL = (() => {
    const out = {}, g = '#808080', b = [[1, g]];
    for (const set of Object.keys(USER_SETS)) { out[set] = {}; for (const e of Object.keys(USER_SETS[set])) out[set][e] = USER_SETS[set][e] === 'bands' ? b : g; }
    return freeze(out);
  })();
  const ZERO_DIFFS = freeze(DIFFS.reduce((o, n) => { o[n] = 0; return o; }, {}));

  const EASE = { step: 0, linear: 1, smooth: 2 };
  const rgb = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  function compileAnim(a) {
    return freeze({ period: a.period, loop: a.loop, phase: has(a, 'phase') ? a.phase : 0,
      tracks: a.tracks.map(t => ({ g: has(t, 'g') ? t.g : null, ch: has(t, 'ch') ? t.ch : null, pal: has(t, 'pal') ? t.pal : null,
        ease: t.ch === 'show' ? 0 : EASE[t.ease], times: t.keys.map(k => k[0]), values: t.keys.map(k => (has(t, 'pal') ? rgb(k[1]) : k[1])) })) });
  }
  /* A decoration compiled. One of format 1.6 has its shapes too, as records in the form draw uses,
     split by rule 4 into still, painted once into the backdrop, and moving, drawn each frame, with
     movingCost, the moving part's cost as counted. Each record keeps g, its group's index or -1,
     and what of its fill a track drives: fk, the palette entry of a fill that names one; fb, for a
     band list, each band's driven entry or null; pk and rows, for a pix shape, each key's driven
     entry or null, and its rows. One of format 1.7 that is for sale has its price, a trophy of
     format 1.9 its milestone, and a lent decoration of format 1.10 lent. A decoration of a pack
     before 1.6 has no shapes compiled and is not drawn. */
  function compileDecoration(v, cost, pack, own) {
    const out = { name: v.name, fits: v.fits.slice(), box: v.box.slice(), cost,
      groups: Object.keys(v.groups || {}).map(n => ({ name: n, pivot: v.groups[n].pivot.slice() })), anim: v.anim ? compileAnim(v.anim) : null };
    if (!pack || !is16(pack)) return freeze(out);
    // a price (format 1.7): the decoration is for sale
    if (is17(pack) && has(v, 'price')) out.price = v.price;
    if (is19(pack) && has(v, 'milestone')) out.milestone = v.milestone;
    // lent for a season (format 1.10): never sold, owned or earned, and placed by a season alone
    if (is110(pack) && v.lent) out.lent = true;
    const m = decorMotion(v), at = { a: 0, dx: 0, dy: 0 }, gi = {}, scale = decorScales(v);
    const env = { diffs: ZERO_DIFFS, pal: Object.assign({ own }, NEUTRAL), hold: [0, 0], plume: at, rest: at };
    const drv = c => (typeof c === 'string' && c[0] === '@' && m.pal.has(c.slice(1)) ? c.slice(1) : null);
    out.groups.forEach((g, i) => { gi[g.name] = i; });
    out.still = []; out.moving = []; out.movingCost = 0;
    for (const s of v.shapes) {
      const r = cshape(s, at, undefined, env), moving = decorMoving(s, m);
      r.g = has(s, 'g') ? gi[s.g] : -1;
      r.fk = has(s, 'fill') && !Array.isArray(s.fill) ? drv(s.fill) : null;
      r.fb = has(s, 'fill') && Array.isArray(s.fill) && s.fill.some(b => drv(b[1])) ? s.fill.map(b => drv(b[1])) : null;
      r.pk = null; r.rows = null;
      if (s.k === 'pix') {
        r.pk = {}; r.rows = s.rows.slice();
        for (const ch of Object.keys(s.key)) r.pk[ch] = { c: resolveFill(s.key[ch], env.pal), d: drv(s.key[ch]) };
      }
      (moving ? out.moving : out.still).push(r);
      if (moving) out.movingCost += decorShapeCost(pack, s, scale);
    }
    return freeze(out);
  }

  /* Step 9: compiles every item of the pack with placeholder colours and the reference build, and
     every decoration's keyframes, then returns the loaded pack. */
  function compileItem(v, pal) {
    const at0 = { a: ANCHOR.rest, dx: 0, dy: 0 };
    const env = { diffs: ZERO_DIFFS, pal, hold: v.hold || [0, 0], plume: { a: ANCHOR.head, dx: 0, dy: 0 }, rest: at0 }, out = [];
    cparts(v.parts, env, out);
    if (v.views) cparts(v.views.helmeted, env, out);
    if (v.stowed) cparts(v.stowed.parts, env, out);
    if (v.mounts) mount(v.mounts.plume, env);
    if (v.rest) { cshapes(v.rest.shapes, at0, env, out); if (v.rest.mounts) mount(v.rest.mounts.plume, env); }
    return out;
  }
  /* The upgrades of a pack of format 1.11: { <id>: { long, name, scene, price, view, after, opens } },
     long the long name "<pack id>/<id>", scene the scene's local id, after the local id of the upgrade
     that must be owned first or null, and opens true for the upgrade that opens its scene, else false. */
  function compileUpgrades(pack) {
    const out = {};
    for (const u of Object.keys(pack.upgrades || {})) {
      const v = pack.upgrades[u];
      out[u] = { long: pack.id + '/' + u, name: v.name, scene: v.scene, price: v.price, view: v.view.slice(),
        after: has(v, 'after') ? v.after : null, opens: v.opens === true };
    }
    return out;
  }
  function load(pack, signed, c) {
    const own = ownPalettes(pack), items = pack.items || {}, pal = Object.assign({ own }, NEUTRAL);
    for (const i of live(items)) compileItem(items[i], pal);
    const swatches = {};
    for (const set of Object.keys(pack.swatches || {})) {
      swatches[set] = {};
      for (const s of Object.keys(pack.swatches[set])) {
        const e = pack.swatches[set][s].entries, out = {};
        for (const n of Object.keys(e)) out[n] = literal(e[n]);
        swatches[set][s] = { name: pack.swatches[set][s].name, entries: out };
      }
    }
    const decorations = {};
    for (const d of Object.keys(pack.decorations || {})) decorations[d] = compileDecoration(pack.decorations[d], c.decor[d], pack, own);
    const out = { ok: true, id: pack.id, version: pack.version, name: pack.name, licence: pack.licence, format: pack.format.slice(),
      provides: pack.provides.slice(), signed, data: freeze(pack), own, swatches, decorations, sums: freeze(c.sums) };
    // a 1.1 pack's world sections are kept as data, in data, with what the counts step found; nothing
    // of them is compiled yet
    if (c.world) out.world = c.world;
    // a 1.11 pack's upgrades, by local id, each with its long name and every field given, for the Shop
    // and the page; the layers that wait on one stay in data, as every layer does
    if (is111(pack)) out.upgrades = compileUpgrades(pack);
    return freeze(out);
  }

  /* ---- read() ----------------------------------------------------------------------------------- */

  /* Checks the text of a pack file, in the order of docs/packs.md, and stops at the first failure.
     opts: allowUnsigned (accept a pack with no sig; a dev page only), keys (kid -> 32-byte
     Uint8Array; KEYS by default), verify(publicKey, message, signature) -> boolean (KW.ed25519.verify
     by default). Returns the loaded pack, or { ok: false, step, reason, id } where id is the pack's
     id when it could be read. Never throws. */
  function read(textIn, opts) {
    let pid;
    try {
      step = 'size';
      const o = isObj(opts) ? opts : {};
      if (typeof textIn !== 'string') fail('', 'a pack must be given as text');
      if (textIn.length > LIMITS.text || utf8Length(textIn) > LIMITS.text) fail('', 'the file is larger than 1 MiB');
      step = 'json';
      const problem = scan(textIn);
      if (problem) fail('', problem);
      let env;
      try { env = JSON.parse(textIn); } catch (e) { fail('', 'the file is not valid JSON'); }
      sweep(env, '');
      step = 'envelope';
      if (!isObj(env)) fail('', 'the file must hold a JSON object, the envelope');
      obj(env, '', ['kwpack', 'pack', 'sig'], ['kwpack', 'pack']);
      if (env.kwpack !== 1) fail('kwpack', 'must be 1');
      if (!isObj(env.pack)) fail('pack', 'must be an object');
      if (typeof env.pack.id === 'string' && PACK_ID.test(env.pack.id)) pid = env.pack.id;
      if (has(env, 'sig') && !isObj(env.sig)) fail('sig', 'must be an object');
      step = 'signature';
      const signed = signature(env, o);
      step = 'format';
      const f = env.pack.format;
      if (!Array.isArray(f) || f.length !== 2 || !Number.isInteger(f[0]) || !Number.isInteger(f[1]) || f[1] < 0) fail('pack.format', 'must be [major, minor], two whole numbers');
      if (f[0] !== FORMAT[0]) fail('pack.format', 'is major version ' + f[0] + ', and this engine reads major version ' + FORMAT[0]);
      if (f[1] > FORMAT[1]) fail('pack.format', 'is ' + f[0] + '.' + f[1] + ', newer than this engine\'s ' + FORMAT.join('.'));
      step = 'fields'; fields(env.pack);
      step = 'references'; references(env.pack);
      step = 'rules'; rules(env.pack);
      step = 'counts'; const c = counts(env.pack);
      step = 'compile';
      return load(env.pack, signed, c);
    } catch (e) {
      const out = e instanceof Reject ? { ok: false, step: e.step, reason: e.reason } : { ok: false, step: step || 'size', reason: 'the pack could not be checked' };
      if (pid) out.id = pid;
      return out;
    }
  }
  /* read(), with each text read once: a text read before on the same terms gives the result it gave
     then, so the knight and the world share one read of each pack at a start. The terms are whether an
     unsigned pack is allowed, the keys object, the verifier and the sky library in use and the read
     KW.pack holds, so a page that changes any of them for another is never handed a result from
     before. Only the same text matches, so a changed file is always read. KEPT results are kept, the
     oldest let go first: room for the LIMITS.packs files an index may name and the packs that ship
     with the page. A text too long to read is refused each time and not kept. */
  const KEPT = LIMITS.packs + 8, once = [];
  function readOnce(textIn, opts) {
    const o = isObj(opts) ? opts : {}, by = KW.pack ? KW.pack.read : read;
    const terms = [textIn, by, o.allowUnsigned === true, o.keys, typeof o.verify === 'function' ? o.verify : KW.ed25519 && KW.ed25519.verify, skyLib()];
    const was = once.find(e => e.terms.every((v, i) => v === terms[i]));
    if (was) return was.result;
    const result = Object.freeze(by(textIn, opts));
    if (typeof textIn !== 'string' || textIn.length > LIMITS.text) return result;
    if (once.length >= KEPT) once.shift();
    once.push({ terms, result });
    return result;
  }
  function signature(env, o) {
    if (!has(env, 'sig')) {
      if (o.allowUnsigned === true) return false;
      fail('sig', 'is missing, and this page accepts only signed packs');
    }
    const sig = obj(env.sig, 'sig', ['alg', 'kid', 'value'], ['alg', 'kid', 'value']);
    if (sig.alg !== 'ed25519') fail('sig.alg', 'must be "ed25519"');
    if (typeof sig.kid !== 'string' || !KID.test(sig.kid)) fail('sig.kid', 'must be a key id');
    const keys = isObj(o.keys) ? o.keys : KEYS, pub = has(keys, sig.kid) ? keys[sig.kid] : null;
    if (!(pub instanceof Uint8Array) || pub.length !== 32) fail('sig.kid', 'names a key this page does not know, ' + quote(sig.kid));
    const bytes = base64(sig.value);
    if (!bytes || bytes.length !== 64) fail('sig.value', 'must be 64 bytes in base64');
    const verify = typeof o.verify === 'function' ? o.verify : KW.ed25519 && typeof KW.ed25519.verify === 'function' ? KW.ed25519.verify : null;
    if (!verify) fail('sig', 'cannot be checked: no verifier is loaded');
    let good = false;
    try { good = verify(pub, message(env.pack), bytes) === true; } catch (e) { good = false; }
    step = 'signature';
    if (!good) fail('sig.value', 'does not verify for this pack with key ' + quote(sig.kid));
    return true;
  }

  /* ---- Many packs, and looks -------------------------------------------------------------------- */

  function cmpVersion(a, b) {
    const x = a.split('.').map(Number), y = b.split('.').map(Number);
    for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] - y[i];
    return 0;
  }
  /* Gathers the results of read() into the set of packs in use: the higher version of two with one
     id, and at most LIMITS.packs packs. The base pack is taken first, so the cap never turns it
     away. Returns { packs: Map(id -> pack), rejected, superseded }. */
  function gather(results) {
    const packs = new Map(), rejected = [], superseded = [], list = Array.isArray(results) ? results : [];
    const ordered = list.filter(r => r && r.ok === true && r.id === BASE_ID).concat(list.filter(r => !(r && r.ok === true && r.id === BASE_ID)));
    for (const r of ordered) {
      if (!r || r.ok !== true) { rejected.push(r); continue; }
      const old = packs.get(r.id);
      if (old) {
        if (cmpVersion(r.version, old.version) > 0) { packs.set(r.id, r); superseded.push(old); } else superseded.push(r);
        continue;
      }
      if (packs.size >= LIMITS.packs) { rejected.push({ ok: false, id: r.id, step: 'counts', reason: 'more than ' + LIMITS.packs + ' packs are loaded at once' }); continue; }
      packs.set(r.id, r);
    }
    return { packs, rejected, superseded };
  }
  function packMap(lib) {
    if (lib instanceof Map) return lib;
    if (lib && lib.packs instanceof Map) return lib.packs;
    if (Array.isArray(lib)) return gather(lib).packs;
    return new Map();
  }
  /* "<pack id>/<local id>" split, or null. */
  function split(name) {
    if (typeof name !== 'string') return null;
    const i = name.indexOf('/');
    if (i < 0 || name.indexOf('/', i + 1) >= 0) return null;
    return [name.slice(0, i), name.slice(i + 1)];
  }

  /* Turns a look { build, items: { slot: "<pack>/<item>" }, swatches: { set: "<pack>/<swatch>" } }
     into the lists the engine draws, falling back to the base pack's defaults for anything that is
     missing or unusable, for a shield without a one-handed weapon, for a plume that would leave its
     helmet's reach, and for a look over the shape cap or the cost cap. Returns { ok: false, reason: 'no base pack' } when the
     base pack is not loaded. Otherwise { ok: true, look, fallbacks, ignored, m, diffs, colours,
     grip, blade, plumeShown, shapes, cost, lists }; each fallback is { kind, key, wanted, used, reason }. */
  function resolve(lib, lookIn) {
    const packs = packMap(lib), base = packs.get(BASE_ID);
    if (!base) return { ok: false, reason: 'no base pack', fallbacks: [], ignored: [] };
    const look = isObj(lookIn) ? lookIn : {}, D = base.data.defaults, fallbacks = [], ignored = [];
    const asked = (o, k) => (isObj(o) && has(o, k) ? o[k] : undefined);
    const why = (name, find) => {
      if (name === undefined) return 'not set';
      const s = split(name);
      if (!s) return 'not a "<pack>/<id>" name';
      const p = packs.get(s[0]);
      if (!p) return 'pack not loaded';
      return find(p, s[1]);
    };
    // the build: the base pack's, or from format 1.1 a body of any loaded pack, with its own head
    let build = null, bp = base;
    const wantB = asked(look, 'build');
    const rb = why(wantB, (p, b) => {
      if (!(isObj(p.data.builds) && has(p.data.builds, b))) return 'no such build';
      build = b; bp = p;
      return '';
    });
    if (rb) { build = D.build; bp = base; fallbacks.push({ kind: 'build', key: 'build', wanted: wantB === undefined ? null : wantB, used: BASE_ID + '/' + build, reason: rb }); }
    // the items
    const chosen = {}, defaults = {};
    for (const slot of LOOK_SLOTS) {
      defaults[slot] = has(D.items, slot) ? { pack: base, id: D.items[slot] } : null;
      const want = asked(look.items, slot);
      let got = null;
      const r = why(want, (p, i) => {
        const items = p.data.items || {};
        if (!has(items, i) || items[i].slot === 'companion') return 'no such item';
        if (items[i].slot !== slot) return 'the item is for the ' + items[i].slot + ' slot';
        got = { pack: p, id: i };
        return '';
      });
      if (r && !(want === undefined && !defaults[slot])) fallbacks.push({ kind: 'item', key: slot, wanted: want === undefined ? null : want, used: defaults[slot] ? BASE_ID + '/' + defaults[slot].id : null, reason: r });
      chosen[slot] = r ? defaults[slot] : got;
    }
    if (isObj(look.items)) for (const k of Object.keys(look.items)) if (!LOOK_SLOTS.includes(k)) ignored.push({ key: k, reason: k === 'head' ? 'the head comes from the build' : k === 'companion' ? 'reserved' : 'not a slot' });
    // the swatches
    const sw = {}, swName = {};
    for (const set of Object.keys(USER_SETS)) {
      const want = asked(look.swatches, set);
      const r = why(want, (p, s) => {
        if (!(p.swatches[set] && has(p.swatches[set], s))) return 'no such swatch';
        sw[set] = p.swatches[set][s].entries; swName[set] = p.id + '/' + s;
        return '';
      });
      if (r) {
        sw[set] = base.swatches[set][D.swatches[set]].entries; swName[set] = BASE_ID + '/' + D.swatches[set];
        fallbacks.push({ kind: 'swatch', key: set, wanted: want === undefined ? null : want, used: swName[set], reason: r });
      }
    }
    if (isObj(look.swatches)) for (const k of Object.keys(look.swatches)) if (!has(USER_SETS, k)) ignored.push({ key: k, reason: 'not a swatch set' });
    const palCache = new Map();
    const pal = p => { if (!palCache.has(p.id)) palCache.set(p.id, Object.assign({ own: p.own }, sw)); return palCache.get(p.id); };
    const itemOf = c => c.pack.data.items[c.id];
    const same = (a, b) => !!(a && b && a.pack === b.pack && a.id === b.id);
    const name = c => (c ? c.pack.id + '/' + c.id : null);
    const diffsOf = () => {
      const b = bp.data.builds[build], diffs = {};
      MEASURES.forEach((m, i) => { diffs[DIFFS[i]] = b.m[m[0]] - m[1]; });
      return diffs;
    };
    const totals = () => lookTotals({ items: s => (chosen[s] ? { item: itemOf(chosen[s]), sum: chosen[s].pack.sums[chosen[s].id] } : null),
      head: { item: bp.data.items[bp.data.builds[build].head], sum: bp.sums[bp.data.builds[build].head] } });
    const drop = (slot, reason) => {
      fallbacks.push({ kind: 'item', key: slot, wanted: name(chosen[slot]), used: name(defaults[slot]), reason });
      chosen[slot] = defaults[slot];
    };
    /* Fall back until a shield goes only with a one-handed weapon, the plume stays within reach of
       its helmet's mount and the look is within the shape cap and the cost cap: the shield for the
       first, the plume and then the helmet for the second, slot by slot in drawing order and then
       the build for the caps. Each step puts one more thing back to its default, and the base
       pack's default look passes all three, so the loop ends. */
    let t;
    for (let guard = 0; guard < 64; guard++) {
      if (chosen.off && !(chosen.main && itemOf(chosen.main).grip.kind === 'one')) { drop('off', 'a shield is carried only with a one-handed weapon'); continue; }
      const h = chosen.helmet, pl = chosen.plume;
      const problem = h && pl ? plumeProblem(itemOf(pl), itemOf(h), diffsOf()) : '';
      if (problem) {
        if (!same(pl, defaults.plume)) drop('plume', 'does not fit the helmet: ' + problem);
        else if (!same(h, defaults.helmet)) drop('helmet', 'its mount carries the plume out of range: ' + problem);
        else break;
        continue;
      }
      t = totals();
      const over = t.n > LIMITS.lookShapes ? 'over the ' + LIMITS.lookShapes + '-shape cap' : t.cost > LIMITS.lookCost ? 'over the cost cap of ' + LIMITS.lookCost + ' fills' : '';
      if (!over) break;
      const slot = LOOK_SLOTS.find(s => chosen[s] && !same(chosen[s], defaults[s]));
      if (slot) { drop(slot, over); continue; }
      if (build === D.build && bp === base) break;
      fallbacks.push({ kind: 'build', key: 'build', wanted: bp.id + '/' + build, used: BASE_ID + '/' + D.build, reason: over });
      build = D.build; bp = base;
    }
    t = totals();
    const b = bp.data.builds[build], diffs = diffsOf(), items = {};
    for (const slot of LOOK_SLOTS) if (chosen[slot]) items[slot] = { pack: chosen[slot].pack.data, item: itemOf(chosen[slot]), id: chosen[slot].pack.id };
    const byId = new Map(Array.from(packs.values()).map(p => [p.data, p]));
    const lists = compileLists({ diffs, build: { pack: bp.data, b }, items, pal: data => pal(byId.get(data)) });
    const used = { build: bp.id + '/' + build, items: {}, swatches: swName };
    for (const slot of LOOK_SLOTS) if (chosen[slot]) used.items[slot] = name(chosen[slot]);
    const main = items.main ? items.main.item : null, m = {};
    MEASURES.forEach(x => { m[x[0]] = b.m[x[0]]; });
    return { ok: true, look: used, fallbacks, ignored, m, diffs, shapes: t.n, cost: t.cost,
      colours: { face: sw.skin.face, sick: sw.skin.sick, hot: sw.skin.hot, cheek: sw.skin.cheek, puff: sw.skin.puff, brow: sw.hair.brow },
      grip: main ? main.grip : null, blade: main && main.blade ? main.blade : null, plumeShown: !!(items.helmet && items.helmet.item.mounts && items.plume), lists,
      // a weapon that fires (format 1.2) adds how it is used, its barrel, muzzle, range and shot, and
      // whether it has a stowed view; a weapon that only swings adds nothing, so it resolves as before
      ...(main && has(main, 'use') && main.use !== 'swing' ? { use: main.use, barrel: main.barrel, muzzle: main.muzzle, range: main.range, shot: main.shot, stowed: !!main.stowed } : {}) };
  }

  /* ---- Drawing ---------------------------------------------------------------------------------- */

  function sv(t, V) {
    if (typeof t === 'number') return t;
    let s = t[0];
    for (let i = 1; i < t.length; i += 2) s += t[i + 1] * V[t[i]];
    return s;
  }
  /* A point: the anchor plus the whole offset, in one addition. A framed point as the greatsword
     computes it: gx + sx * s + px * p, then the screen offset; with the frame flipped (FRAME_FL),
     its p is drawn as -p. */
  function ptx(q, A, V) {
    if (q.m === 1) return A[2 * MAIN] + A[FRAME_SX] * q.s + -A[FRAME_SY] * (A[FRAME_FL] ? -q.p : q.p) + sv(q.x, V);
    return A[2 * q.a] + sv(q.x, V);
  }
  function pty(q, A, V) {
    if (q.m === 1) return A[2 * MAIN + 1] + A[FRAME_SY] * q.s + A[FRAME_SX] * (A[FRAME_FL] ? -q.p : q.p) + sv(q.y, V);
    return A[2 * q.a + 1] + sv(q.y, V);
  }
  /* Draws a compiled list. A: the anchors array (ANCHORS order, then the frame's direction and flip), V: the
     values array (VALUES order), P: the primitives, face: the skin ramp for @skin.face this frame
     (the list's own when left out). Allocates nothing of its own. */
  function draw(list, A, V, P, face) {
    for (let i = 0; i < list.length; i++) {
      const r = list[i], f = r.sf && face !== undefined ? face : r.f;
      const c0 = r.c0 === null ? undefined : A[2 * r.a + 1] + sv(r.c0, V), c1 = r.c1 === null ? undefined : A[2 * r.a + 1] + sv(r.c1, V);
      switch (r.k) {
        case RH: P.Rh(ptx(r.p, A, V), pty(r.p, A, V), sv(r.w, V), sv(r.h, V), f); break;
        case RV: P.Rv(ptx(r.p, A, V), pty(r.p, A, V), sv(r.w, V), sv(r.h, V), f); break;
        case ELL: P.ell(ptx(r.p, A, V), pty(r.p, A, V), sv(r.rx, V), sv(r.ry, V), f, c0, c1); break;
        case RRECT: P.rrect(ptx(r.p, A, V), pty(r.p, A, V), sv(r.w, V), sv(r.h, V), sv(r.r, V), f, c0, c1); break;
        case POLY: {
          const b = r.buf, q = r.pts;
          for (let j = 0; j < q.length; j++) { b[j][0] = ptx(q[j], A, V); b[j][1] = pty(q[j], A, V); }
          P.poly(b, f, r.dir === 1 || (r.dir === 2 && Math.abs(A[FRAME_SX]) > Math.abs(A[FRAME_SY])));
          break;
        }
        case STRIP: P.strip(ptx(r.p0, A, V), pty(r.p0, A, V), ptx(r.p1, A, V), pty(r.p1, A, V), sv(r.hw0, V), sv(r.hw1, V), f); break;
        case PIX: P.pix(ptx(r.p, A, V), pty(r.p, A, V), r.pw, r.ph, r.pf); break;
      }
    }
  }
  const newAnchors = () => new Float64Array(ANCHORS.length * 2 + 3);
  const newValues = () => new Float64Array(VALUES.length);

  /* The drawing order of one frame for each grip mode, as names: the lists of a resolved look, and
     the engine's own steps (crates, face, drumstick, hammer, effects). twoR and twoL are the
     two-handed grip leaning right and left: both arms before the blade, the one on the side it
     leans to first, and the gauntlets after it, the upper hand's first. The one-handed sword is in
     the right hand: one draws the shield's group first and then the sword's; oneCrossed, when the
     sword hand crosses to the shield's side, draws both arms first, then the shield, then the blade
     and last the sword hand's gauntlet, so the sword arm stays behind the shield and the blade
     passes in front of it. The off gauntlet lies behind the shield in every pose. hammer is the
     smith's tool in the right hand, between the right arm and its gauntlet; tool2 the smith's tool
     in both hands (the tongs, the bellows' handle), both arms before it and both gauntlets after.
     In every mode the crates go after the pauldrons and before the hands group, so the arms lie
     over them. */
  const HANDS = { none: ['armL', 'gauntL', 'armR', 'gauntR'], hammer: ['armL', 'gauntL', 'armR', 'hammer', 'gauntR'],
    tool2: ['armL', 'armR', 'hammer', 'gauntL', 'gauntR'],
    twoR: ['armR', 'armL', 'main', 'gauntR', 'gauntL'], twoL: ['armL', 'armR', 'main', 'gauntL', 'gauntR'],
    one: ['armL', 'gauntL', 'off', 'armR', 'main', 'gauntR'], oneCrossed: ['armL', 'gauntL', 'armR', 'off', 'main', 'gauntR'] };
  const ORDERS = freeze(Object.keys(HANDS).reduce((o, m) => {
    const seq = head => ['body', head, 'face', 'drumstick', 'pauldrons', 'crates'].concat(HANDS[m], ['effects']);
    o[m] = { on: seq('headOn'), off: seq('headOff') };
    return o;
  }, {}));
  function sequence(mode, helmet) { return has(ORDERS, mode) ? ORDERS[mode][helmet === false ? 'off' : 'on'] : null; }

  /* ---- Keyframes -------------------------------------------------------------------------------- */

  function sample(tr, u) {
    const T = tr.times, V = tr.values, n = T.length;
    if (n === 1 || u <= T[0]) return V[0];
    if (u >= T[n - 1]) return V[n - 1];
    let i = 0;
    while (T[i + 1] <= u) i++;
    if (tr.ease === 0) return V[i];
    let q = (u - T[i]) / (T[i + 1] - T[i]);
    if (tr.ease === 2) q = q * q * (3 - 2 * q);
    const a = V[i], b = V[i + 1];
    if (Array.isArray(a)) return [0, 1, 2].map(j => Math.round(a[j] + (b[j] - a[j]) * q));
    return a + (b - a) * q;
  }
  const hex2 = n => (n < 16 ? '0' : '') + n.toString(16);
  /* Where a decoration's clock is at t seconds, from 0 to 1 of its keyframes. */
  function clock(a, t) {
    const tt = Number.isFinite(t) && t > 0 ? t : 0;
    let u;
    if (a.loop) {
      // below 2^52 periods the quotient keeps its fraction; past that, the remainder does
      const q = tt / a.period, x = a.phase + (q < 4503599627370496 ? q - Math.floor(q) : (tt % a.period) / a.period);
      u = x - Math.floor(x);
    } else u = Math.min(1, a.phase + tt / a.period);
    return u >= 0 && u <= 1 ? u : 0;
  }
  /* A decoration's groups and palette entries at t seconds after it appeared: { groups: { name:
     { dx, dy, scale, alpha, show } }, pal: { "set.entry": "#rrggbb" } }. A pure function of t; a t
     that is not a finite number counts as 0, and a negative one as 0. A vast t on a looping clock
     still lands inside one period. */
  function animate(dec, t) {
    const out = { groups: {}, pal: {} }, a = dec && dec.anim;
    for (const g of (dec && dec.groups) || []) out.groups[g.name] = { dx: 0, dy: 0, scale: 1, alpha: 1, show: 1 };
    if (!a) return out;
    const u = clock(a, t);
    for (const tr of a.tracks) {
      const v = sample(tr, u);
      if (tr.pal) out.pal[tr.pal] = '#' + hex2(v[0]) + hex2(v[1]) + hex2(v[2]);
      else out.groups[tr.g][tr.ch] = tr.ch === 'dx' || tr.ch === 'dy' ? Math.round(v) + 0 : v;
    }
    return out;
  }
  /* Whether a decoration may go in a scene's place { kind, w, h }: of a kind it fits and no larger;
     and, from format 1.10, a lent place takes a lent decoration alone, and a still one only a
     decoration with no moving part. */
  const fitsPlace = (dec, pl) => !!(dec && pl && dec.fits.includes(pl.kind) && dec.box[0] <= pl.w && dec.box[1] <= pl.h
    && (!pl.lent || dec.lent === true) && (!pl.still || !dec.movingCost));
  /* Where a decoration's box has its top middle in a place { kind, x, y } of format 1.6: on the nail of
     a hang or a trophy place, and with its bottom middle on any other place's foot. */
  const decorOrigin = (dec, pl) => (hangs(pl.kind) ? [pl.x, pl.y] : [pl.x, pl.y - dec.box[1]]);

  /* A track's value at u: channel j (0 to 2) of a palette track's colour, or a group track's number
     when j is -1; as sample has it, without making an array. */
  function sampleAt(tr, u, j) {
    const T = tr.times, V = tr.values, n = T.length;
    if (n === 1 || u <= T[0]) return j < 0 ? V[0] : V[0][j];
    if (u >= T[n - 1]) return j < 0 ? V[n - 1] : V[n - 1][j];
    let i = 0;
    while (T[i + 1] <= u) i++;
    if (tr.ease === 0) return j < 0 ? V[i] : V[i][j];
    let q = (u - T[i]) / (T[i + 1] - T[i]);
    if (tr.ease === 2) q = q * q * (3 - 2 * q);
    if (j < 0) return V[i] + (V[i + 1] - V[i]) * q;
    return Math.round(V[i][j] + (V[i + 1][j] - V[i][j]) * q);
  }
  /* What drawDecoration keeps for each compiled decoration, made on its first call and reused after:
     the groups' state, the driven palette colours, and each record's point buffer, band list and
     pix lookup, since the compiled decoration is frozen. */
  const DECOR_SCRATCH = new WeakMap();
  function decorScratch(dec) {
    let x = DECOR_SCRATCH.get(dec);
    if (x) return x;
    const tracks = dec.anim ? dec.anim.tracks : [], gi = {};
    dec.groups.forEach((g, i) => { gi[g.name] = i; });
    const each = r => {
      const o = { buf: r.k === POLY ? r.pts.map(() => [0, 0]) : null, bands: r.fb ? r.f.map(b => [b[0], b[1]]) : null, km: null, pf: null, dk: null };
      if (r.k === PIX) {
        const km = o.km = {}, rows = r.rows;
        for (const ch of Object.keys(r.pk)) km[ch] = r.pk[ch].c;
        o.dk = Object.keys(r.pk).filter(ch => r.pk[ch].d !== null);
        o.pf = (i, j) => { const ch = rows[j][i]; return ch === '.' ? null : km[ch]; };
      }
      return o;
    };
    x = { gi, gs: dec.groups.map(() => ({ dx: 0, dy: 0, scale: 1, alpha: 1, show: 1 })), pal: {}, rgb: tracks.map(() => [-1, -1, -1]),
      still: dec.still.map(each), moving: dec.moving.map(each) };
    DECOR_SCRATCH.set(dec, x);
    return x;
  }
  /* animate, into the scratch: each group's state and each driven palette entry's colour at t. A
     colour's text is made again only when the colour changes. */
  function animateInto(dec, t, x) {
    for (let i = 0; i < x.gs.length; i++) { const g = x.gs[i]; g.dx = 0; g.dy = 0; g.scale = 1; g.alpha = 1; g.show = 1; }
    const a = dec.anim;
    if (!a) return;
    const u = clock(a, t);
    for (let i = 0; i < a.tracks.length; i++) {
      const tr = a.tracks[i];
      if (tr.pal) {
        const c = x.rgb[i], r = sampleAt(tr, u, 0), g = sampleAt(tr, u, 1), b = sampleAt(tr, u, 2);
        if (r !== c[0] || g !== c[1] || b !== c[2]) { c[0] = r; c[1] = g; c[2] = b; x.pal[tr.pal] = '#' + hex2(r) + hex2(g) + hex2(b); }
      } else {
        const v = sampleAt(tr, u, -1);
        x.gs[x.gi[tr.g]][tr.ch] = tr.ch === 'dx' || tr.ch === 'dy' ? Math.round(v) + 0 : v;
      }
    }
  }
  /* Draws part ('still' or 'moving') of a decoration compiled from a pack of format 1.6, with its
     box's top middle at (ox, oy) on the grid, t seconds into its clock, through the primitives P
     (KW.draw). A shape in a group goes about the group's pivot (px, py): a point (x, y) to
     (ox + px + (x - px) * scale + dx, oy + py + (y - py) * scale + dy), dx and dy whole pixels, and
     every length times the scale; a pix shape's size does not scale. A group whose show or alpha is
     0 draws nothing, and an alpha under 1 draws through P.alpha. A fill naming a driven palette
     entry takes its colour at t. A decoration of an older pack draws nothing. After its first call
     for a decoration it allocates nothing but a driven colour's text when that colour changes. */
  function drawDecoration(dec, part, ox, oy, t, P) {
    const list = dec ? (part === 'still' ? dec.still : part === 'moving' ? dec.moving : null) : null;
    if (!list || !list.length) return;
    const x = decorScratch(dec), xs = part === 'still' ? x.still : x.moving;
    animateInto(dec, t, x);
    for (let i = 0; i < list.length; i++) {
      const r = list[i], o = xs[i];
      let k = 1, px = 0, py = 0, mx = ox, my = oy, al = 1;
      if (r.g >= 0) {
        const g = x.gs[r.g], pv = dec.groups[r.g].pivot;
        if (!g.show || g.alpha <= 0) continue;
        k = g.scale; px = pv[0]; py = pv[1]; mx = ox + px + g.dx; my = oy + py + g.dy; al = g.alpha;
      }
      let f = r.f;
      if (r.fk !== null) f = x.pal[r.fk];
      else if (r.fb !== null) { const b = o.bands; for (let j = 0; j < b.length; j++) if (r.fb[j] !== null) b[j][1] = x.pal[r.fb[j]]; f = b; }
      if (al < 1) P.alpha(al);
      const c0 = r.c0 === null ? undefined : my + (r.c0 - py) * k, c1 = r.c1 === null ? undefined : my + (r.c1 - py) * k;
      switch (r.k) {
        case RH: P.Rh(mx + (r.p.x - px) * k, my + (r.p.y - py) * k, r.w * k, r.h * k, f); break;
        case RV: P.Rv(mx + (r.p.x - px) * k, my + (r.p.y - py) * k, r.w * k, r.h * k, f); break;
        case ELL: P.ell(mx + (r.p.x - px) * k, my + (r.p.y - py) * k, r.rx * k, r.ry * k, f, c0, c1); break;
        case RRECT: P.rrect(mx + (r.p.x - px) * k, my + (r.p.y - py) * k, r.w * k, r.h * k, r.r * k, f, c0, c1); break;
        case POLY: {
          const b = o.buf, q = r.pts;
          for (let j = 0; j < q.length; j++) { b[j][0] = mx + (q[j].x - px) * k; b[j][1] = my + (q[j].y - py) * k; }
          P.poly(b, f, r.dir === 1);
          break;
        }
        case STRIP: P.strip(mx + (r.p0.x - px) * k, my + (r.p0.y - py) * k, mx + (r.p1.x - px) * k, my + (r.p1.y - py) * k, r.hw0 * k, r.hw1 * k, f); break;
        case PIX: {
          for (let j = 0; j < o.dk.length; j++) o.km[o.dk[j]] = x.pal[r.pk[o.dk[j]].d];
          P.pix(mx + (r.p.x - px) * k, my + (r.p.y - py) * k, r.pw, r.ph, o.pf);
          break;
        }
      }
      if (al < 1) P.alpha(1);
    }
  }

  /* The closed lists format 1.1 names, which the engine takes over as it is built. */
  const WORLD_LISTS = freeze({ CONDITIONS: CONDITIONS.slice(), ROUND_ACTS: ROUND_ACTS.slice(), ROUND_ACTS_14: ROUND_ACTS_14.slice(),
    QUIET_CONDITIONS: QUIET_CONDITIONS.slice(), QUIET_CONDITIONS_14: QUIET_CONDITIONS_14.slice(), CLASS_BOX_14: JSON.parse(JSON.stringify(CLASS_BOX_14)),
    TV_STANDS: TV_STANDS.slice(), TV_BOX: TV_BOX.slice(), BOOTS, FLOOR, HOSTS: HOSTS.slice(), PREDICATES: PREDICATES.slice(), MARKS: MARKS.slice(),
    TRIGGERS: TRIGGERS.slice(), EFFECTS: EFFECTS.slice(), ROLES: ROLES.slice(), EXITS: EXITS.slice(), FOE_POSES: FOE_POSES.slice(), PET_POSES: PET_POSES.slice(), FONTS: FONTS.slice(),
    PROP_KINDS: PROP_KINDS.slice(), CLASS_OF: Object.assign({}, CLASS_OF), CLASS_BOX: JSON.parse(JSON.stringify(CLASS_BOX)), PLACE_SIZE: JSON.parse(JSON.stringify(PLACE_SIZE)), CRATE_W, LABELS: LABELS.slice(),
    QUIET_PARTS: JSON.parse(JSON.stringify(QUIET_PARTS)), CAPTIONS: JSON.parse(JSON.stringify(CAPTIONS)), LEVELS: JSON.parse(JSON.stringify(LEVELS)),
    // format 1.5's: the predicates and marks before it, and the sky's lists
    PREDICATES_14: PREDICATES_14.slice(), MARKS_14: MARKS_14.slice(), SKY_PHASES: SKY_PHASES.slice(), SKY_STATES: SKY_STATES.slice(), SKY_WINDS: SKY_WINDS.slice(),
    CLOUD_TONES: CLOUD_TONES.slice(), WASH_TONES: WASH_TONES.slice(), FALL_LAYERS: FALL_LAYERS.slice(), FALL_KINDS: FALL_KINDS.slice(), LIGHT_KINDS: LIGHT_KINDS.slice(), SMOKE_KINDS: SMOKE_KINDS.slice() });
  /* The closed lists format 1.2 adds, for weapons and foes that fire. */
  const FIRE_LISTS = freeze({ USES: USES.slice(), SHOT_KINDS: SHOT_KINDS.slice(), STOWED_LAYERS: STOWED_LAYERS.slice(), STOWED_AT: SLOT_AT.stowed.slice(), FOE_AIM });
  /* The closed lists format 1.9 adds, and the limits of a stage: the conditions a scene may stage, and
     the cast's roles with creature. WORLD_LISTS.ROLES stays the roles a preset names a member of. */
  const STAGE_LISTS = freeze({ STAGED: STAGED.slice(), ROLES_19: ROLES_19.slice(), FITS_19: FITS_19.slice(), LIMITS: JSON.parse(JSON.stringify(STAGE_LIMITS)) });
  const api = { FORMAT, PREFIX, BASE_ID, LIMITS, ANCHOR_SPAN, RANGE, STEPS, SLOTS, ANCHORS, ANCHOR, FRAME_SX, FRAME_SY, FRAME_FL, VALUES, VALUE, MEASURES, TORSO, BASE, KEYS, ORDERS,
    WORLD_LIMITS, WORLD_LISTS, FIRE_LISTS, SCENE_RANGE, ACT_RANGE,
    read, readOnce, canonical, message, gather, resolve, draw, sequence, animate, fitsPlace, newAnchors, newValues,
    // format 1.6's decorations: the limits on a decoration's moving part and on a preset's keep, the
    // room each decor place keeps in its scene's counts, where a decoration goes in a place, and
    // drawing its still or moving part
    DECOR_LIMITS, DECOR_RESERVE, decorOrigin, drawDecoration,
    // format 1.7's realm: the price's range, the currency's length, and, for a pack of 1.7, the sizes
    // of the ledger and the coffer, their drawings' limits and the counting corner's reserve in a
    // scene's counts; and format 1.8's tally: its size, its drawing's limits and its reserve
    REALM, TALLY,
    // format 1.9's: the lectern's size, its drawing's limits and its reserve; the milestones a trophy
    // may be for, and the most places for them; the lists and limits of the stages; and whether what
    // goes in a place of a kind hangs from it
    LECTERN, MILESTONES, TROPHY_PLACES, STAGE_LISTS, hangs,
    // format 1.10's: the seasons the page lays, what a season's id in a preset must match, and the room
    // a lent place keeps in its scene's counts (LIMITS.lentCost, LIMITS.lentDecorations, LIMITS.seasons
    // and DECOR_LIMITS.lent are its limits)
    SEASONS, SEASON_ID, LENT_RESERVE,
    // format 1.11's: the shape of an upgrade's view (LIMITS.upgrades is the most a pack may have)
    UPGRADE_VIEW,
    // the box a scene's shape paints, [x0, y0, x1, y1], at the ends of its values: for a pack's data
    // and a shape of it (the scene compiler takes the middle of a target's group from it)
    shapeBox: wextent };
  KW.pack = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? (window.KW = window.KW || {}) : {});
