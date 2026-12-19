/* Knightwatcher: the settings. Works out what the display shows from four levels, highest first:
   the address's hooks, the saved settings, the defaults in the state file (from config.toml), and
   the page's own. Served by the Knightwatcher server, the saved settings are the deployment's,
   shared by every display (connect() keeps them in step with the server); with no server they are
   this browser's own, kept in its storage. Also draws the settings screen, which a press and hold
   of two seconds anywhere on the display opens. Everything above the screen is pure and loads
   under Node for the tests in tests/web/; the screen is built only by mount(), which main.js
   calls. docs/display.md describes the levels, the shared settings and the screen. */
(function (KW) {
  'use strict';

  /* ---- The choices --------------------------------------------------------------------------------
     The four sections of the contract's defaults (docs/state.md), with the values each key may
     take. A value outside these, at any level, is ignored and the next level down is used. They
     come from the settings schema, collector/settings-schema.json, which the collector checks
     config.toml against; the page carries the part it reads. */
  // settings-schema:start
  /* Written by tools/settings-schema.js from collector/settings-schema.json: change the schema and
     run the tool, never these lines. */
  const SCHEMA = {
    look: {
      world: { values: ['medieval'], long: true, page: 'medieval' },
      build: { values: ['a', 'b', 'c'], long: true, page: null },
      weapon: { values: ['greatsword', 'sword_and_shield', 'longsword', 'mace_and_shield', 'crossbow'], page: 'greatsword' },
      skin: { values: ['fair', 'warm', 'golden', 'tan', 'brown', 'deep'], long: true, page: 'warm' },
      hair: { values: ['black', 'dark', 'brown', 'auburn', 'blonde', 'silver'], long: true, page: 'brown' },
      hair_style: { values: ['short', 'tied', 'curls', 'long', 'close', 'buzz'], page: 'short' },
      tabard: { values: ['blue', 'forest', 'violet', 'wine', 'teal', 'sable'], long: true, page: 'blue' },
      plume: { values: ['red', 'white', 'gold', 'royal', 'green', 'violet'], long: true, page: 'red' },
      shield: { values: ['heater', 'round', 'kite'], page: 'heater' },
      helmet: { values: ['open', 'kettle', 'coif', 'bascinet'], page: 'open' },
      plume_style: { values: ['crest', 'feather', 'horsehair'], page: 'crest' },
      body: { values: ['tabard', 'cuirass', 'gambeson'], page: 'tabard' },
      shoulders: { values: ['plate', 'lames', 'leather'], page: 'plate' },
      arms: { values: ['plate', 'mail', 'padded'], page: 'plate' },
      hands: { values: ['plate', 'leather', 'mail'], page: 'plate' },
      legs: { values: ['plate', 'mail', 'hose'], page: 'plate' },
      feet: { values: ['leather', 'sabatons', 'shoes'], page: 'leather' },
      back: { values: ['none', 'cloak', 'cape'], page: 'none' },
      monarch: { values: ['a', 'b', 'c'], long: true, page: 'a' },
      monarch_skin: { values: ['fair', 'warm', 'golden', 'tan', 'brown', 'deep'], long: true, page: 'warm' },
      monarch_hair: { values: ['black', 'dark', 'brown', 'auburn', 'blonde', 'silver'], long: true, page: null },
      monarch_robe: { values: ['blue', 'forest', 'violet', 'wine', 'teal', 'sable'], long: true, page: null },
      pet: { values: ['cat'], long: true, page: 'cat' },
      pet_coat: { values: ['calico', 'ginger'], long: true, page: 'calico' },
      foe: { values: ['goblin'], long: true, page: 'goblin' },
      critter: { values: ['fly'], long: true, page: 'fly' },
      props: { values: ['medieval'], long: true, page: 'medieval' },
      overlay: { values: ['medieval'], long: true, page: 'medieval' },
      words: { values: ['medieval'], long: true, page: 'medieval' },
      items: { values: [], long: true, keys: ['main', 'off', 'helmet', 'plume', 'hair', 'torso', 'pauldrons', 'arms', 'gauntlets', 'legs', 'boots', 'back'], page: {} },
      devices: { values: ['medieval'], long: true, keys: ['pi', 'camera', 'machine', 'vm', 'box'], page: {} }
    },
    display: {
      headline: { values: ['small', 'medium', 'large'], page: 'medium' },
      clock: { values: [24, 12], page: 24 },
      temperature: { values: ['celsius', 'fahrenheit'], page: 'celsius' },
      server_details: { values: [true, false], page: false },
      helmet_indoors: { values: [true, false], page: false },
      lightning: { values: [true, false], page: true },
      seasons: { values: [true, false], page: true },
      season_valentine: { values: [true, false], page: true },
      season_stpatrick: { values: [true, false], page: true },
      season_blossom: { values: [true, false], page: true },
      season_pride: { values: [true, false], page: false },
      season_solstice: { values: [true, false], page: true },
      season_harvest: { values: [true, false], page: true },
      season_halloween: { values: [true, false], page: true },
      season_bonfire: { values: [true, false], page: true },
      season_midwinter: { values: [true, false], page: true },
      season_anniversary: { values: [true, false], page: true },
      season_household: { values: [true, false], page: true }
    },
    quiet: {
      scenes: { values: ['battlement', 'camp', 'house', 'yard', 'smithy'], long: true, page: ['battlement', 'camp', 'house', 'yard', 'smithy'] },
      minutes: { min: 1, max: 240, page: 10 }
    },
    economy: {
      preset: { values: ['slow', 'normal', 'fast'], page: 'normal' },
      wage: { min: 0, max: 1000, page: 12 },
      work_times: { min: 1, max: 10, page: 2 },
      sleep_times: { min: 0, max: 1, page: 0.5 },
      device_wage: { min: 0, max: 100, page: 1 },
      goblin_bounty: { min: 0, max: 1000, page: 2 },
      crate_bounty: { min: 0, max: 1000, page: 5 },
      flies_bounty: { min: 0, max: 1000, page: 5 },
      backup_bounty: { min: 0, max: 1000, page: 20 },
      update_bounty: { min: 0, max: 1000, page: 10 },
      stream_bounty: { min: 0, max: 1000, page: 5 },
      fix_reward: { min: 0, max: 1000, page: 15 },
      day_bonus: { min: 0, max: 10000, page: 50 },
      knight_shops: { values: [true, false], page: true }
    },
    scenes: ['battlement', 'camp', 'house', 'yard', 'cellar', 'smithy', 'court', 'tavern']
  };
  // settings-schema:end
  /* KEY holds this browser's own choices when no server keeps them; SHARED_KEY a copy of the last
     shared settings the server gave, which a page served by it starts from until the server
     answers. */
  const KEY = 'knightwatcher.settings', SHARED_KEY = 'knightwatcher.shared', VERSION = 1;
  /* The source of the page, the collector and the server, which the AGPL offers to everyone who uses
     them over a network: the status page and the admin page link to it. A fork that changes them
     points this at its own repository. */
  const SOURCE = 'https://github.com/knightwatcher-io/knightwatcher';
  const pick = (sec, field) => { const o = {}; for (const k of Object.keys(SCHEMA[sec])) o[k] = SCHEMA[sec][k][field]; return o; };
  /* The quiet scenes, and every scene the page draws in the order the settings screen lists them:
     the files of web/js/scenes/. The collector's QUIET_SCENES and PAGE_SCENES follow the same
     schema. */
  const SCENES = SCHEMA.quiet.scenes.values;
  const ALL_SCENES = SCHEMA.scenes;
  const ONE_OF = { look: pick('look', 'values'), display: pick('display', 'values') };
  /* The scenes section's keys are condition ids, and which of them take part depends on what the
     scenes can act (see offered); KEYS.scenes is filled per store from the world it is given. */
  const KEYS = { look: Object.keys(ONE_OF.look), display: Object.keys(ONE_OF.display), quiet: Object.keys(SCHEMA.quiet), scenes: [], economy: Object.keys(SCHEMA.economy) };
  /* The sections the levels set, config.toml's tables, which resolve() works out; and the sections
     saved, in this browser and on the server: those and the keep, the household's decorations in
     each world, the wish list, what the knight buys first and never, and the dates, the household's
     own and the day the knight first went on watch (docs/display.md, The shared settings). The three
     have no key of the contract, no default and no level but the saved one; the address's dc= says
     what is placed in the keep's stead (main.js). KEEP, WISHES and DATES hold their limits,
     server/store.py's and, for the dates, collector/seasons.py's. */
  const LEVEL_SECTIONS = Object.keys(KEYS);
  const SECTIONS = LEVEL_SECTIONS.concat('keep', 'wishes', 'dates');
  const KEEP = { worlds: 16, scenes: 32, places: 16, away: 128 };
  const WISHES = { order: 64, off: 128, long: 80 };
  const DATES = { list: 16, name: 24, first: '2000-01-01' };
  const MINUTES = { least: SCHEMA.quiet.minutes.min, most: SCHEMA.quiet.minutes.max };
  /* A long name, "<pack>/<id>", which a key marked long takes besides its short names: the
     schema's long_name, which tests/web/settings-schema.test.js holds this equal to. The look's two
     tables, items and devices, and the keys each may hold. */
  const LONG = /^[a-z][a-z0-9-]{1,31}(\.[a-z0-9-]{1,31}){0,3}\/[a-z][a-z0-9.-]{0,47}$/;
  const isLong = v => typeof v === 'string' && LONG.test(v);
  /* An id within a pack, as pack.js takes it: a scene's or a decor place's. */
  const LOCAL = /^[a-z][a-z0-9.-]{0,47}$/;
  const TABLES = {};
  for (const k of KEYS.look) if (SCHEMA.look[k].keys) TABLES[k] = SCHEMA.look[k].keys;
  /* The parts a world sets (docs/display.md, Worlds): every key of the look but the world itself, the
     quiet scenes and every key of the scenes section. The display's preferences and the quiet
     scenes' length are not parts. */
  const isPart = (sec, k) => (sec === 'look' ? k !== 'world' : sec === 'quiet' ? k === 'scenes' : sec === 'scenes');
  /* The look's keys by the settings page that chooses each, which that page's reset clears: the
     world's, the monarch's, the cast's (pet), and the knight's, every other key. */
  const LOOK_PAGES = { world: ['world', 'props', 'devices', 'overlay', 'words'], monarch: ['monarch', 'monarch_skin', 'monarch_hair', 'monarch_robe'], pet: ['pet', 'pet_coat', 'foe', 'critter'] };
  LOOK_PAGES.knight = KEYS.look.filter(k => !Object.values(LOOK_PAGES).some(ks => ks.includes(k)));
  /* The seasons' ids in the order of the year, as the schema lists their switches, display.season_<id>;
     and the display's keys by the page that chooses each, as the look's are above. The seasons'
     switch over them all is on both. */
  const SEASON_IDS = KEYS.display.filter(k => k.indexOf('season_') === 0).map(k => k.slice(7));
  const DISPLAY_PAGES = { display: KEYS.display.filter(k => k.indexOf('season_') !== 0), seasons: ['seasons'].concat(SEASON_IDS.map(id => 'season_' + id)) };
  /* The base world: the medieval world the page ships with, whose names are the schema's short
     names, and the page's own level. Its name and its card's scene when kw.medieval gives no
     preset. */
  const BASE_WORLD = 'medieval', BASE_PICTURE = 'camp', BASE_NAME = 'Medieval';
  /* The kinds of device a prop set draws, as the contract names them. */
  const KINDS = SCHEMA.look.devices.keys;
  /* The keys of the look that name a part of a world by name, short or long. */
  const PART_KINDS = ['world', 'monarch', 'pet', 'foe', 'critter', 'props', 'overlay', 'words'];
  /* The levels above the page's own, highest first, their rank with the page's own below them, and
     how the console names each. */
  const LEVELS = ['hook', 'saved', 'defaults'];
  const RANK = { hook: 0, saved: 1, defaults: 2, 'built-in': 3 };
  const WHERE = { hook: 'the address', saved: 'this display\'s saved choices', shared: 'the settings saved on the server', defaults: 'the defaults in state.json' };

  /* The page's own defaults, below every other level, from the schema: the base pack's defaults for
     the knight (read from the pack in use, see builtIn; the schema's are used without one), the
     first monarch with the court's own skin and each monarch's own hair and robe (null: as drawn),
     a medium headline, a 24-hour clock, the helmet off indoors, the lightning flash on, the seasons on
     and each of them but Pride Month, all five quiet scenes for ten minutes each, each condition in its own scene (filled from the world, see builtIn), and the
     economy's page defaults, the normal speed at a wage of 12 with the knight shopping. The demo
     keeps its own minute while no level above this one sets the length. */
  const BUILT_IN = { look: pick('look', 'page'), display: pick('display', 'page'), quiet: pick('quiet', 'page'), scenes: {}, economy: pick('economy', 'page') };

  const isObj = v => v !== null && typeof v === 'object' && !Array.isArray(v);
  const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  const show = v => (typeof v === 'string' ? '"' + v.slice(0, 40) + '"' : Array.isArray(v) ? 'a list' : isObj(v) ? 'an object' : String(v));

  /* The builds a base pack makes ready, as the contract's letters: build.a is 'a'. */
  function buildsOf(pack) {
    if (!isObj(pack) || !isObj(pack.builds)) return [];
    return Object.keys(pack.builds).map(b => /^build\.([abc])$/.exec(b)).filter(Boolean).map(m => m[1]).sort();
  }
  /* A build's name as the base pack gives it (build.a is "Classic"), or "Build A" from the letter
     where the pack has no such build. */
  const buildName = (pack, id) => (isObj(pack) && isObj(pack.builds) && isObj(pack.builds['build.' + id]) ? pack.builds['build.' + id].name : 'Build ' + id.toUpperCase());
  /* The settings screen's build row, one choice for each of the contract's builds: its name from the
     base pack on the chip, or, for a build the pack does not draw, greyed and saying Coming, its
     note naming the build the knight stays as (cur, the build shown). */
  function buildChoices(pack, cur) {
    const ready = buildsOf(pack), name = id => buildName(pack, id);
    return ONE_OF.look.build.map(id => (ready.includes(id)
      ? { id, chip: name(id).toUpperCase(), kind: 'wide' }
      : { id, chip: name(id).toUpperCase(), name: 'Coming', kind: 'wide', off: true, offNote: name(id) + ' is not drawn yet.' + (cur ? ' The knight stays as ' + name(cur) + '.' : '') }));
  }

  /* The world the settings are checked against and resolved in: what the page has loaded. In the
     page it comes from the loaded scenes, KW.state and KW.world (see pageWorld); under Node a test
     gives its own. Every field may be left out:
       can     each scene's list of the conditions it can act, by its short name (its can field),
               a scene that is bought (format 1.11) among them whether it is open or not
       shut    the scenes of can that are bought and not open now (owned and not put away,
               KW.world.opened()): offered for no condition, though a choice of one is kept, and
               the engine then plays the condition in its own scene (main.js)
       homes   each condition's own scene in the base world, or null for one that plays in the quiet
               scene of the moment: the medieval preset's scenes.for, or KW.state.CONDITIONS
               without it
       quiet   the base world's quiet scenes, in the order they take turns: the medieval preset's,
               or SCENES without it
       scenes  each scene of a loaded pack by its long name, { can, quiet, hosts }
       names   for each kind of part (PART_KINDS, and scene), the long names the page has loaded and
               the name each stands for: kw.medieval/props.medieval stands for 'medieval'. The
               schema's short names are always loaded, and so is every long name in scenes, worlds
               and sets, standing for itself.
       worlds  each loaded world by its name, { name, pack, version, signed, picture, preset,
               words }: pack the pack's id, version and signed the pack's, picture the scene its
               card shows, preset the pack's preset as it reads, words its word set's labels. The
               base world, 'medieval', is always there, drawn from code while its pack gives no
               preset (preset null).
       sets    each loaded prop set by its name, { name, kinds }; the base world's, 'medieval',
               draws every kind
       items   each item the knight can wear by its long name, and the slot it fills: the base
               pack's, see itemsOf, and those of the other packs the page has loaded
       builds  each build of a pack other than the base pack, by its long name, and its name
       swatches  for each of the user's sets (skin, hair, tabard, plume), each swatch of a pack
               other than the base pack by its long name, and its name
       titles  the name of each part of another pack, by its long name, for the screen
       coats   each pet of another pack by its long name, and its coats, each "<pack>/<coat>"
               and its name, the pet's default first
       binds   each patron of another pack by its long name, and the sets it binds: skin, hair
               and robe, or fewer; one that binds none is drawn in its own colours
       gear    each item by its long name, { grip, plume, rest }: grip 'one' or 'two' for a
               weapon, null otherwise; whether it has a plume mount; and whether it has a rest
               view. The base pack's are added by the store (see gearOf)
       hosts   each of the base world's scenes and the events it hosts (KW.scenes' hosts: the
               flies, the crate, the feast, the foe); another world's scene gives its own in scenes */
  function worldOf(w) {
    const src = isObj(w) ? w : {};
    if (src.normal === true) return src;
    const out = { normal: true, can: {}, shut: [], homes: {}, quiet: SCENES.slice(), scenes: {}, names: {}, worlds: {}, sets: {}, items: {}, builds: {}, swatches: {}, titles: {}, coats: {}, binds: {}, gear: {}, hosts: {} };
    if (isObj(src.can)) for (const k of ALL_SCENES) if (Array.isArray(src.can[k])) out.can[k] = src.can[k].filter(c => typeof c === 'string');
    if (Array.isArray(src.shut)) out.shut = src.shut.filter(k => has(out.can, k));
    if (isObj(src.homes)) for (const c of Object.keys(src.homes)) out.homes[c] = typeof src.homes[c] === 'string' ? src.homes[c] : null;
    if (Array.isArray(src.quiet) && src.quiet.some(s => typeof s === 'string')) out.quiet = src.quiet.filter(s => typeof s === 'string');
    if (isObj(src.scenes)) for (const n of Object.keys(src.scenes)) {
      const s = src.scenes[n];
      if (isLong(n) && isObj(s) && Array.isArray(s.can)) out.scenes[n] = { can: s.can.filter(c => typeof c === 'string'), quiet: s.quiet === true, hosts: Array.isArray(s.hosts) ? s.hosts.filter(h => typeof h === 'string') : null };
    }
    for (const kind of PART_KINDS.concat('scene')) {
      const m = out.names[kind] = {};
      for (const v of kind === 'scene' ? ALL_SCENES : SCHEMA.look[kind].values) m[v] = v;
      const given = isObj(src.names) && isObj(src.names[kind]) ? src.names[kind] : {};
      for (const n of Object.keys(given)) if (isLong(n) && typeof given[n] === 'string') m[n] = given[n];
    }
    for (const n of Object.keys(out.scenes)) if (!has(out.names.scene, n)) out.names.scene[n] = n;
    out.worlds[BASE_WORLD] = { name: BASE_NAME, pack: null, version: null, signed: false, picture: BASE_PICTURE, preset: null, words: null };
    if (isObj(src.worlds)) for (const n of Object.keys(src.worlds)) {
      const x = src.worlds[n];
      if (!((n === BASE_WORLD || isLong(n)) && isObj(x))) continue;
      out.worlds[n] = { name: typeof x.name === 'string' ? x.name : n, pack: typeof x.pack === 'string' ? x.pack : null, version: typeof x.version === 'string' ? x.version : null,
        signed: x.signed === true, picture: typeof x.picture === 'string' ? x.picture : BASE_PICTURE, preset: isObj(x.preset) ? x.preset : null, words: isObj(x.words) ? x.words : null };
      out.names.world[n] = n;
    }
    out.sets[BASE_WORLD] = { name: 'Medieval devices', kinds: KINDS.slice() };
    if (isObj(src.sets)) for (const n of Object.keys(src.sets)) {
      const x = src.sets[n];
      if (!((n === BASE_WORLD || isLong(n)) && isObj(x))) continue;
      out.sets[n] = { name: typeof x.name === 'string' ? x.name : n, kinds: Array.isArray(x.kinds) ? x.kinds.filter(k => KINDS.includes(k)) : [] };
      out.names.props[n] = n;
    }
    if (isObj(src.items)) for (const n of Object.keys(src.items)) if (isLong(n) && TABLES.items.includes(src.items[n])) out.items[n] = src.items[n];
    if (isObj(src.builds)) for (const n of Object.keys(src.builds)) if (isLong(n) && typeof src.builds[n] === 'string') out.builds[n] = src.builds[n];
    for (const set of SWATCH_KEYS) {
      out.swatches[set] = {};
      const g = isObj(src.swatches) && isObj(src.swatches[set]) ? src.swatches[set] : {};
      for (const n of Object.keys(g)) if (isLong(n) && typeof g[n] === 'string') out.swatches[set][n] = g[n];
    }
    if (isObj(src.titles)) for (const n of Object.keys(src.titles)) if (isLong(n) && typeof src.titles[n] === 'string') out.titles[n] = src.titles[n];
    if (isObj(src.coats)) for (const n of Object.keys(src.coats)) {
      if (!(isLong(n) && isObj(src.coats[n]))) continue;
      out.coats[n] = {};
      for (const c of Object.keys(src.coats[n])) if (isLong(c) && typeof src.coats[n][c] === 'string') out.coats[n][c] = src.coats[n][c];
    }
    if (isObj(src.binds)) for (const n of Object.keys(src.binds)) if (isLong(n) && Array.isArray(src.binds[n])) out.binds[n] = src.binds[n].filter(b => ['skin', 'hair', 'robe'].includes(b));
    if (isObj(src.gear)) for (const n of Object.keys(src.gear)) {
      const g = src.gear[n];
      if (isLong(n) && isObj(g)) out.gear[n] = { grip: g.grip === 'one' || g.grip === 'two' ? g.grip : null, plume: g.plume === true, rest: g.rest === true };
    }
    // the events each of the base world's scenes hosts, where the page knows it (KW.scenes' hosts)
    if (isObj(src.hosts)) for (const k of ALL_SCENES) if (Array.isArray(src.hosts[k])) out.hosts[k] = src.hosts[k].filter(h => typeof h === 'string');
    return out;
  }
  /* The look's keys that choose one of the user's swatches, each its own set; and the monarch's,
     each the set it takes its colours from. */
  const SWATCH_KEYS = ['skin', 'hair', 'tabard', 'plume'];
  const PATRON_SETS = { monarch_skin: 'skin', monarch_hair: 'hair', monarch_robe: 'tabard' };
  /* The coats of a pet: the code's cat's by their short names, another pack's pet's by their long
     names (see worldOf), the default first; empty for a pet the page has not loaded. */
  const coatsOf = (W, pet) => (isLong(pet) ? Object.keys(W.coats[pet] || {}) : pet === 'cat' ? ONE_OF.look.pet_coat.slice() : []);
  /* Each base pack item's grip, plume mount and rest view, by its long name (see worldOf, gear). */
  function gearOf(pack) {
    const out = {}, items = isObj(pack) && isObj(pack.items) ? pack.items : {};
    for (const id of Object.keys(items)) {
      const it = items[id];
      if (!isObj(it)) continue;
      out['kw.base/' + id] = { grip: isObj(it.grip) && (it.grip.kind === 'one' || it.grip.kind === 'two') ? it.grip.kind : null, plume: isObj(it.mounts) && !!it.mounts.plume, rest: isObj(it.rest) };
    }
    return out;
  }
  /* The items of a base pack, by their long names, and the slot each fills. */
  function itemsOf(pack) {
    const out = {}, items = isObj(pack) && isObj(pack.items) ? pack.items : {};
    for (const id of Object.keys(items)) if (isObj(items[id]) && TABLES.items.includes(items[id].slot)) out['kw.base/' + id] = items[id].slot;
    return out;
  }
  /* The conditions whose scene may be chosen, in the order of homes (the conditions' priority),
     each with the scenes that can act it, in the order of ALL_SCENES, a scene that is bought only
     while it is open (shut, in worldOf). A condition takes part when
     it has a scene of its own and more than one scene can act it; night never does, since only the
     house has the bed and the knight sleeps where the bed is. These are the base world's, which
     the page's own level holds a scene for (builtIn); with all set to true, the scenes of every
     other loaded world count too, by their long names after the base world's, which is what the
     settings screen offers and what a level may choose (clean). */
  function offered(w, all) {
    const W = worldOf(w), out = {}, more = all ? Object.keys(W.scenes).filter(n => W.names.scene[n] === n) : [];
    for (const c of Object.keys(W.homes)) {
      if (c === 'night' || !W.homes[c]) continue;
      const list = ALL_SCENES.filter(k => W.can[k] && W.can[k].includes(c) && !W.shut.includes(k)).concat(more.filter(n => W.scenes[n].can.includes(c)));
      if (list.length > 1 && list.includes(W.homes[c])) out[c] = list;
    }
    return out;
  }

  /* The look's gear, in the contract's names: each weapon and the base pack's item it carries, the
     one-handed ones with the shield the shield key chooses; and each key that chooses one item, the
     slot it fills and the prefix of the base pack's ids for it, so that hair_style "long" is
     kw.base/hair.long and feet "shoes" kw.base/boots.shoes. back "none" fills nothing. */
  const WEAPONS = { greatsword: 'main.greatsword', sword_and_shield: 'main.arming', longsword: 'main.longsword', mace_and_shield: 'main.mace', crossbow: 'main.crossbow' };
  const ONE_HANDED = ['sword_and_shield', 'mace_and_shield'];
  /* Each weapon as the settings screen and the admin page show it: its name and how it is held. */
  const WEAPON_CHIPS = { greatsword: ['Greatsword', 'Two hands'], sword_and_shield: ['Sword and shield', 'One hand each'], longsword: ['Longsword', 'Two hands'],
    mace_and_shield: ['Mace and shield', 'One hand each'], crossbow: ['Crossbow', 'Two hands'] };
  const ITEMS = { shield: ['off', 'off'], hair_style: ['hair', 'hair'], helmet: ['helmet', 'helm'], plume_style: ['plume', 'plume'], body: ['torso', 'torso'],
    shoulders: ['pauldrons', 'pauldrons'], arms: ['arms', 'arms'], hands: ['gauntlets', 'gauntlets'], legs: ['legs', 'legs'], feet: ['boots', 'boots'], back: ['back', 'back'] };
  const itemId = (k, v) => ITEMS[k][1] + '.' + v;

  /* The look keys for a knight given as a base pack's defaults give it, { build, items, swatches },
     in the base pack's own ids ('build.a', 'main.greatsword', 'warm'): the build, null for one the
     contract has no letter for, and each other key whose value the contract knows; back is 'none'
     where nothing fills the back. */
  function lookOf(d) {
    const L = {}, items = isObj(d.items) ? d.items : {}, sw = isObj(d.swatches) ? d.swatches : {};
    const b = /^build\.([abc])$/.exec(d.build || '');
    L.build = b ? b[1] : null;
    for (const w of ONE_OF.look.weapon) if (items.main === WEAPONS[w]) L.weapon = w;
    for (const k of Object.keys(ITEMS)) {
      const [slot, prefix] = ITEMS[k], id = typeof items[slot] === 'string' ? items[slot] : '';
      const v = id.startsWith(prefix + '.') ? id.slice(prefix.length + 1) : null;
      if (v !== null && ONE_OF.look[k].includes(v)) L[k] = v;
      else if (k === 'back' && !id) L.back = 'none';
    }
    for (const k of ['skin', 'hair', 'tabard', 'plume']) if (ONE_OF.look[k].includes(sw[k])) L[k] = sw[k];
    return L;
  }

  /* The page's own level, the base world: the knight from the base pack's defaults where there is
     one (its default build, weapon, gear and swatches, each as the contract names it), the base
     world's quiet scenes, and each condition that takes part in its own scene. */
  function builtIn(pack, world) {
    const out = JSON.parse(JSON.stringify(BUILT_IN)), d = isObj(pack) && isObj(pack.defaults) ? pack.defaults : null;
    const W = worldOf(world);
    for (const c of Object.keys(offered(W))) out.scenes[c] = W.homes[c];
    out.quiet.scenes = W.quiet.slice();
    if (d) Object.assign(out.look, lookOf(d));
    return out;
  }

  /* The slot each of the look's item keys fills, the weapon's included: main is the weapon's. */
  const SLOT_KEY = { main: 'weapon' };
  for (const k of Object.keys(ITEMS)) SLOT_KEY[ITEMS[k][0]] = k;
  /* A name of the pack packId, local or long, as a long name. */
  const longOf = (packId, n) => (typeof n !== 'string' ? '' : n.indexOf('/') < 0 ? packId + '/' + n : n);
  const sceneCan = (W, s) => (has(W.can, s) ? W.can[s] : has(W.scenes, s) ? W.scenes[s].can : []);
  const sceneQuiet = (W, s) => W.quiet.includes(s) || (has(W.scenes, s) && W.scenes[s].quiet);

  /* What the world id sets, in the contract's names: { look, quiet, scenes, homes, faults }. The base
     world sets base, the page's own. Another world's preset is read part by part: its outfit as the
     look's keys, with each item no key can name in items; its patron, pet, foe and critter, props,
     overlay and words by the names the page has loaded; its quiet scenes; and its scene for each
     condition. A part the page has not loaded, or cannot draw, keeps the base world's and is listed
     in faults as { part, value, why }. homes holds the world's scene for every condition with one,
     the base world's where the world's cannot be used. */
  function worldParts(world, id, base) {
    const W = worldOf(world), x = W.worlds[id], out = { look: {}, quiet: { scenes: base.quiet.scenes.slice() }, scenes: Object.assign({}, base.scenes), homes: {}, faults: [] };
    for (const k of KEYS.look) if (k !== 'world') out.look[k] = isObj(base.look[k]) ? Object.assign({}, base.look[k]) : base.look[k];
    for (const c of Object.keys(W.homes)) if (W.homes[c]) out.homes[c] = W.homes[c];
    if (id === BASE_WORLD || !x || !x.preset) return out;
    const p = x.preset, pack = x.pack, fault = (part, value, why) => out.faults.push({ part, value, why });
    const name = (kind, n) => { const l = longOf(pack, n); return has(W.names[kind], l) ? W.names[kind][l] : null; };
    // the knight: the base pack's build, items and swatches by the contract's keys, other items by name
    const o = isObj(p.outfit) ? p.outfit : {}, d = { items: {}, swatches: {} }, B = 'kw.base/';
    // the body and the swatches of another pack by their long names, once the page has loaded them
    let body = null;
    const sw0 = {};
    if (typeof p.body === 'string') {
      const l = longOf(pack, p.body);
      if (l.startsWith(B)) d.build = l.slice(B.length); else if (has(W.builds, l)) body = l; else fault('look.build', l, 'not loaded');
    }
    const items = isObj(o.items) ? o.items : {}, sw = isObj(o.swatches) ? o.swatches : {};
    for (const s of Object.keys(items)) { const l = longOf(pack, items[s]); if (l.startsWith(B)) d.items[s] = l.slice(B.length); }
    for (const s of Object.keys(sw)) {
      const l = longOf(pack, sw[s]);
      if (l.startsWith(B)) d.swatches[s] = l.slice(B.length); else if (SWATCH_KEYS.includes(s) && has(W.swatches[s], l)) sw0[s] = l; else fault('look.' + s, l, 'not loaded');
    }
    if (!has(d, 'build')) d.build = 'build.' + base.look.build;
    const L = lookOf(d);
    for (const k of Object.keys(L)) if (L[k] !== null) out.look[k] = L[k];
    if (body) out.look.build = body;
    Object.assign(out.look, sw0);
    // an item no key names: the base pack's with a value the contract lacks, or another pack's
    for (const s of Object.keys(items)) {
      const k = SLOT_KEY[s], l = longOf(pack, items[s]);
      if (k && has(L, k) && l.startsWith(B)) continue;
      if (has(W.items, l)) out.look.items[s] = l; else fault('look.items.' + s, l, 'not loaded');
    }
    // the cast, the devices, the overlay and the words
    const parts = [['monarch', isObj(p.cast) ? p.cast.patron : undefined], ['pet', isObj(p.cast) ? p.cast.pet : undefined], ['foe', isObj(p.cast) ? p.cast.foe : undefined],
      ['critter', isObj(p.cast) ? p.cast.critter : undefined],
      ['props', p.props], ['overlay', p.overlay], ['words', p.words]];
    for (const [k, n] of parts) {
      if (n === undefined) continue;
      const c = name(k, n);
      if (c === null) fault('look.' + k, longOf(pack, n), 'not loaded'); else out.look[k] = c;
    }
    // the pet's coat: its first, the world naming the pet and not the coat
    const coats = coatsOf(W, out.look.pet);
    if (coats.length && !coats.includes(out.look.pet_coat)) out.look.pet_coat = coats[0];
    // the scenes: the quiet scenes in turn, and the scene of each condition
    const sc = isObj(p.scenes) ? p.scenes : {};
    if (Array.isArray(sc.quiet)) {
      const list = [];
      for (const n of sc.quiet) {
        const c = name('scene', n);
        if (c === null) fault('quiet.scenes', longOf(pack, n), 'not loaded');
        else if (!sceneQuiet(W, c)) fault('quiet.scenes', longOf(pack, n), 'not a quiet scene');
        else if (!list.includes(c)) list.push(c);
      }
      if (list.length) out.quiet.scenes = list;
    }
    if (isObj(sc.for)) for (const cond of Object.keys(sc.for)) {
      if (!has(W.homes, cond) || !W.homes[cond]) continue;
      const c = name('scene', sc.for[cond]);
      if (c === null) fault('scenes.' + cond, longOf(pack, sc.for[cond]), 'not loaded');
      else if (!sceneCan(W, c).includes(cond)) fault('scenes.' + cond, longOf(pack, sc.for[cond]), 'that scene cannot act it');
      else { out.homes[cond] = c; if (has(out.scenes, cond)) out.scenes[cond] = c; }
    }
    return out;
  }

  /* The keep, cleaned by the rules server/store.py checks it by: at most 16 worlds, each 'medieval'
     or a preset's long name, holding placed, { <scene>: { <place>: <pack>/<decoration> } }, of at
     most 32 scenes (a scene as KW.scenes names it) and 16 places each, and away, a list of at most
     128 long names; a decoration placed once in a world, and never both placed and away. What
     breaks a rule is left out, entry by entry, with no(key, value, why); the rest is kept in the
     order given, each world as { placed, away }. Whether a pack the page has loaded gives what is
     named is for KW.world.useKeep to say. */
  function cleanKeep(raw, no) {
    const out = {};
    const notLong = 'not a decoration\'s long name, "<pack>/<decoration>"';
    for (const w of Object.keys(raw)) {
      const e = raw[w];
      if (Object.keys(out).length >= KEEP.worlds) { no(w, e, 'more than ' + KEEP.worlds + ' worlds'); continue; }
      if (w !== BASE_WORLD && !isLong(w)) { no(w, e, 'not a world: medieval or "<pack>/<world>"'); continue; }
      if (!isObj(e)) { no(w, e, 'not an object'); continue; }
      for (const k of Object.keys(e)) if (k !== 'placed' && k !== 'away') no(w + '.' + k, e[k], 'not a key of the keep: placed or away');
      const one = { placed: {}, away: [] }, used = new Set(), placed = has(e, 'placed') ? e.placed : {}, away = has(e, 'away') ? e.away : [];
      if (!isObj(placed)) no(w + '.placed', placed, 'not an object');
      else for (const s of Object.keys(placed)) {
        const at = w + '.placed.' + s, m = placed[s];
        if (Object.keys(one.placed).length >= KEEP.scenes) { no(at, m, 'more than ' + KEEP.scenes + ' scenes'); continue; }
        if (!LOCAL.test(s) && !isLong(s)) { no(at, m, 'not a scene\'s name'); continue; }
        if (!isObj(m)) { no(at, m, 'not an object'); continue; }
        const o = {};
        for (const p of Object.keys(m)) {
          const d = m[p];
          if (Object.keys(o).length >= KEEP.places) no(at + '.' + p, d, 'more than ' + KEEP.places + ' places');
          else if (!LOCAL.test(p)) no(at + '.' + p, d, 'not a place\'s id');
          else if (!isLong(d)) no(at + '.' + p, d, notLong);
          else if (used.has(d)) no(at + '.' + p, d, 'it is placed already');
          else { o[p] = d; used.add(d); }
        }
        if (Object.keys(o).length) one.placed[s] = o;
      }
      if (!Array.isArray(away)) no(w + '.away', away, 'not a list');
      else for (const d of away) {
        if (one.away.length >= KEEP.away) no(w + '.away', d, 'more than ' + KEEP.away + ' decorations');
        else if (!isLong(d)) no(w + '.away', d, notLong);
        else if (one.away.includes(d)) no(w + '.away', d, 'it is listed twice');
        else if (used.has(d)) no(w + '.away', d, 'it is placed');
        else one.away.push(d);
      }
      out[w] = one;
    }
    return out;
  }

  /* The wish list, cleaned by the rules server/store.py checks it by: { order, off }, each a list of
     long names, at most 64 and 128, each of at most 80 characters and named once in its list. What
     breaks a rule is left out with no(key, value, why); the rest is kept in the order given. Whether
     a pack sells what is named is the collector's to say. */
  function cleanWishes(raw, no) {
    const out = {};
    for (const k of Object.keys(raw)) if (!has(WISHES, k) || k === 'long') no(k, raw[k], 'not a key of the wish list: order or off');
    for (const k of ['order', 'off']) {
      if (!has(raw, k)) continue;
      const v = raw[k];
      if (!Array.isArray(v)) { no(k, v, 'not a list'); continue; }
      const list = [];
      for (const d of v) {
        if (list.length >= WISHES[k]) no(k, d, 'more than ' + WISHES[k] + ' items');
        else if (!isLong(d) || d.length > WISHES.long) no(k, d, 'not an item\'s long name, "<pack>/<item>"');
        else if (list.includes(d)) no(k, d, 'it is listed twice');
        else list.push(d);
      }
      out[k] = list;
    }
    return out;
  }

  /* ---- The household's dates
     A date of the list is { name, day, on }: day a day of any year as MM-DD, 29 February among them, and
     on left out while it is on. since is the day the knight first went on watch, as YYYY-MM-DD. */
  const MONTH_DAYS = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  /* Whether v is a day of a leap year, as MM-DD. */
  function isYearDay(v) {
    const m = typeof v === 'string' ? /^(\d\d)-(\d\d)$/.exec(v) : null;
    return !!m && +m[1] >= 1 && +m[1] <= 12 && +m[2] >= 1 && +m[2] <= MONTH_DAYS[+m[1] - 1];
  }
  const isLeap = y => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
  /* How many days the month m, 1 to 12, has in the year y, or in a leap year without one. */
  const daysIn = (m, y) => (m === 2 && y !== undefined && !isLeap(y) ? 28 : MONTH_DAYS[m - 1]);
  /* Whether v is a date, as YYYY-MM-DD, from DATES.first on. */
  const isSince = v => typeof v === 'string' && /^\d{4}-\d\d-\d\d$/.test(v) && isYearDay(v.slice(5)) && +v.slice(8) <= daysIn(+v.slice(5, 7), +v.slice(0, 4)) && v >= DATES.first;
  /* Why e is no date of the list, or '' for one that is; a name is counted in code points, as the
     collector counts it. */
  function dateFault(e) {
    if (!isObj(e)) return 'not an object';
    const k = Object.keys(e).find(x => x !== 'name' && x !== 'day' && x !== 'on');
    if (k !== undefined) return 'it has an unknown key ' + show(k);
    if (typeof e.name !== 'string' || !e.name || Array.from(e.name).length > DATES.name) return 'its name is not 1 to ' + DATES.name + ' characters';
    if (/[\u0000-\u001f\u007f-\u009f\ud800-\udfff]/u.test(e.name)) return 'its name holds a control character or half of a character';
    if (e.name !== e.name.trim()) return 'its name has a space at an end';
    if (!isYearDay(e.day)) return 'its day is not a day of the year, MM-DD';
    return has(e, 'on') && typeof e.on !== 'boolean' ? 'its on is not true or false' : '';
  }
  /* The dates, cleaned by the rules the server checks them by: { list, since }, each there only if
     saved. What breaks a rule is left out with no(key, value, why); the rest is kept in the order
     given. */
  function cleanDates(raw, no) {
    const out = {};
    for (const k of Object.keys(raw)) if (k !== 'list' && k !== 'since') no(k, raw[k], 'not a key of the dates: list or since');
    if (has(raw, 'list')) {
      if (!Array.isArray(raw.list)) no('list', raw.list, 'not a list');
      else {
        out.list = [];
        for (const e of raw.list) {
          const why = out.list.length >= DATES.list ? 'more than ' + DATES.list + ' dates' : dateFault(e);
          if (why) no('list', isObj(e) && has(e, 'name') ? e.name : e, why);
          else out.list.push(Object.assign({ name: e.name, day: e.day }, e.on === false ? { on: false } : {}));
        }
      }
    }
    if (has(raw, 'since')) { if (isSince(raw.since)) out.since = raw.since; else no('since', raw.since, 'not a date from ' + DATES.first + ' on, YYYY-MM-DD'); }
    return out;
  }

  /* One section of one level, with only the keys and values the page knows. say(line, fault) is
     told of each thing left out, fault being { section, key, value, where, why }. ready is the list
     of builds the packs make ready: a build outside it is left out as well. world is what the page
     has loaded (see worldOf): a long name it has not loaded is left out, and so is a scene that
     cannot act the condition it is given. A long name the page has loaded is kept as the name it
     stands for, kw.medieval/props.medieval as 'medieval'. The keep is cleaned by cleanKeep, the wish
     list by cleanWishes and the dates by cleanDates. */
  function clean(section, raw, where, ready, say, world) {
    const out = {};
    if (raw === undefined || raw === null) return out;
    if (!isObj(raw)) { say('knightwatcher: settings: ' + section + ' in ' + WHERE[where] + ' is not an object, so it is ignored', { section, key: null, value: raw, where, why: 'not an object' }); return out; }
    const no = (k, v, why) => say('knightwatcher: settings: ' + section + '.' + k + ' ' + show(v) + ' in ' + WHERE[where] + ' is ignored: ' + why, { section, key: k, value: v, where, why });
    if (section === 'keep') return cleanKeep(raw, no);
    if (section === 'wishes') return cleanWishes(raw, no);
    if (section === 'dates') return cleanDates(raw, no);
    if (section === 'economy') {
      // a number within the schema's range, or one of its values
      for (const k of Object.keys(raw)) {
        const v = raw[k], f = has(SCHEMA.economy, k) ? SCHEMA.economy[k] : null;
        if (!f) no(k, v, 'not a setting the page knows');
        else if (f.values) { if (f.values.includes(v)) out[k] = v; else no(k, v, 'not a value the page knows'); }
        else if (typeof v !== 'number' || !Number.isFinite(v) || v < f.min || v > f.max) no(k, v, 'not a number from ' + f.min + ' to ' + f.max);
        else out[k] = v;
      }
      return out;
    }
    const W = worldOf(world), named = (kind, v) => (typeof v === 'string' && has(W.names[kind], v) ? W.names[kind][v] : null);
    const unknown = (v, what) => (isLong(v) ? 'no pack the page has loaded gives ' + what : 'not ' + (what === 'it' ? 'a value' : what.replace(/^that/, 'a')) + ' the page knows');
    if (section === 'scenes') {
      const offer = offered(W, true);
      for (const k of Object.keys(raw)) {
        const v = raw[k], s = named('scene', v), other = s !== null && isLong(s) && has(W.scenes, s);
        if (!has(W.homes, k)) no(k, v, 'not a condition the page knows');
        // a scene of another world may be given any condition with a scene of its own, offered or not
        else if (!has(offer, k) && !(other && W.homes[k])) no(k, v, 'the page offers no choice of scene for it');
        else if (s === null) no(k, v, unknown(v, 'that scene'));
        // a scene that is bought and not open now keeps its choice, which plays in the condition's own
        // scene until it opens (main.js)
        else if (!((has(offer, k) && offer[k].includes(s)) || (has(W.scenes, s) && W.scenes[s].can.includes(k)) || (W.shut.includes(s) && W.can[s].includes(k)))) no(k, v, 'that scene cannot act it');
        else out[k] = s;
      }
      return out;
    }
    for (const k of Object.keys(raw)) {
      const v = raw[k];
      if (!KEYS[section].includes(k)) { no(k, v, 'not a setting the page knows'); continue; }
      if (section === 'quiet' && k === 'scenes') {
        if (!Array.isArray(v)) { no(k, v, 'not a list of scenes'); continue; }
        const list = [];
        for (const x of v) {
          const s = named('scene', x);
          if (s === null && isLong(x)) no(k, x, unknown(x, 'that scene'));
          else if (s === null || !sceneQuiet(W, s)) no(k, x, 'not a quiet scene');
          // in the order given, the first of any repeat kept
          else if (!list.includes(s)) list.push(s);
        }
        if (!list.length) { no(k, v, 'it names no quiet scene'); continue; }
        out.scenes = list;
      } else if (section === 'quiet') {
        if (typeof v !== 'number' || !Number.isFinite(v) || v < MINUTES.least || v > MINUTES.most) { no(k, v, 'not a number of minutes from 1 to 240'); continue; }
        out.minutes = v;
      } else if (section === 'look' && has(TABLES, k)) {
        if (!isObj(v)) { no(k, v, 'not a table'); continue; }
        const o = {};
        for (const sub of Object.keys(v)) {
          const x = v[sub], kk = k + '.' + sub;
          if (!TABLES[k].includes(sub)) no(kk, x, k === 'items' ? 'not a slot' : 'not a kind of device');
          else if (k === 'devices') { const c = named('props', x); if (c === null) no(kk, x, unknown(x, 'that prop set')); else o[sub] = c; }
          else if (!isLong(x)) no(kk, x, 'not an item\'s long name, "<pack>/<item>"');
          else if (!has(W.items, x)) no(kk, x, 'no pack the page has loaded gives that item');
          else if (W.items[x] !== sub) no(kk, x, 'the item is for the ' + W.items[x] + ' slot');
          else o[sub] = x;
        }
        if (Object.keys(o).length) out[k] = o;
      } else if (section === 'look' && PART_KINDS.includes(k)) {
        const c = named(k, v);
        if (c === null) no(k, v, unknown(v, 'it'));
        else out[k] = c;
      } else if (section === 'look' && (k === 'build' || SWATCH_KEYS.includes(k) || has(PATRON_SETS, k)) && isLong(v)) {
        // a body or a swatch of another pack, by its long name, once the page has loaded it; the
        // monarch's colours from the set each takes them from
        if (k === 'build' ? has(W.builds, v) : has(W.swatches[PATRON_SETS[k] || k], v)) out[k] = v;
        else no(k, v, unknown(v, k === 'build' ? 'that build' : 'that swatch'));
      } else if (section === 'look' && k === 'pet_coat' && isLong(v)) {
        // a coat of another pack's pet, which counts while that pet is in use (see resolve)
        if (Object.keys(W.coats).some(n => has(W.coats[n], v))) out[k] = v;
        else no(k, v, unknown(v, 'that coat'));
      } else if (!ONE_OF[section][k].includes(v)) no(k, v, 'not a value the page knows');
      else if (section === 'look' && k === 'build' && !(ready || []).includes(v)) no(k, v, 'no pack draws that build');
      else out[k] = v;
    }
    return out;
  }

  /* What the display shows: { values, from, world, masked, faults }, values and from each with the
     four sections. values holds every key, and items and devices each sub-key that is set; from
     says where each came from: 'hook', 'saved', 'defaults', 'built-in', or 'world' for a part the
     world in use gave. levels holds the cleaned sections of each level, { hook, saved, defaults },
     and base the page's own. world is what the page has loaded (see worldOf).

     The world counts as setting every part at the level it was chosen at (docs/display.md, Worlds): a
     part a level at or above the world's sets is that level's, one only a level below sets gives
     way to the world's, and is listed in masked as { section, key, level, value }. With no level
     choosing a world, the base world is the page's own, and every part is as before. world says
     { id, from, homes }: the world in use, the level it was chosen at, and its scene for each
     condition. faults lists the world's parts the page could not use (see worldParts).

     Two rules fit the parts together. A slot's item named in items gives way to the key that
     chooses that slot's item (helmet for the helmet, weapon for main) when a level above the
     item's sets the key, or the item is the world's and the key is set at the world's level or
     above: so the open helm chosen on a display is drawn in a world whose preset names another
     helmet. And the pet's coat is a coat of the pet in use: one that is not, from another pet, gives
     the pet's first, counted from where the pet is. grip says how the weapon in use is held, 'one'
     or 'two': from the item in items.main when it names one the page knows, from the weapon key
     otherwise. */
  function resolve(levels, base, world) {
    const values = {}, from = {}, masked = [];
    const at = (sec, k, sub) => LEVELS.find(l => levels[l] && isObj(levels[l][sec]) && has(levels[l][sec], k) && (sub === undefined || (isObj(levels[l][sec][k]) && has(levels[l][sec][k], sub))));
    const wl = at('look', 'world') || null, id = wl ? levels[wl].look.world : base.look.world;
    const parts = worldParts(world, id, base), wr = wl ? RANK[wl] : RANK['built-in'];
    // the world gives a part a level below it leaves to it; a part set by such a level is masked
    const pick = (sec, k, sub, own, given) => {
      const lv = at(sec, k, sub), value = lv ? (sub === undefined ? levels[lv][sec][k] : levels[lv][sec][k][sub]) : undefined;
      if (lv && RANK[lv] <= wr) return [value, lv];
      if (lv) masked.push({ section: sec, key: sub === undefined ? k : k + '.' + sub, level: lv, value });
      return wl ? [given, 'world'] : [own, 'built-in'];
    };
    for (const sec of LEVEL_SECTIONS) {
      values[sec] = {}; from[sec] = {};
      // the scenes section has a key for each condition that takes part, which the page's own holds,
      // and for each a level gives another world's scene
      const extra = sec === 'scenes' ? LEVELS.reduce((a, l) => a.concat(levels[l] && isObj(levels[l].scenes) ? Object.keys(levels[l].scenes) : []), []).filter(k => !has(base.scenes || {}, k)) : [];
      for (const k of sec === 'scenes' ? Object.keys(base.scenes || {}).concat(extra.filter((k, i) => extra.indexOf(k) === i)) : KEYS[sec]) {
        if (sec === 'look' && has(TABLES, k)) {
          values.look[k] = {}; from.look[k] = {};
          for (const sub of TABLES[k]) {
            const [v, f] = pick('look', k, sub, undefined, parts.look[k][sub]);
            if (v !== undefined) { values.look[k][sub] = v; from.look[k][sub] = f; }
          }
        } else if (isPart(sec, k)) {
          const [v, f] = pick(sec, k, undefined, base[sec][k], parts[sec][k]);
          if (v !== undefined) { values[sec][k] = v; from[sec][k] = f; }
        }
        else {
          const lv = at(sec, k);
          values[sec][k] = lv ? levels[lv][sec][k] : base[sec][k];
          from[sec][k] = lv || 'built-in';
        }
      }
    }
    // a key set above a slot's item, or at or above the world's level for the world's item, wins
    const W = worldOf(world), rankOf = f => (f === 'world' ? wr : has(RANK, f) ? RANK[f] : RANK['built-in']);
    for (const k of Object.keys(SLOT_KEY).map(sl => [SLOT_KEY[sl], sl])) {
      const [key, slot] = k;
      if (!has(values.look.items, slot) || !LEVELS.includes(from.look[key])) continue;
      const f = from.look.items[slot], rk = RANK[from.look[key]], ri = rankOf(f);
      if (rk < ri || (f === 'world' && rk <= ri)) { delete values.look.items[slot]; delete from.look.items[slot]; }
    }
    // the coat of the pet in use
    const coats = coatsOf(W, values.look.pet);
    if (coats.length && !coats.includes(values.look.pet_coat)) {
      values.look.pet_coat = coats.includes(base.look.pet_coat) ? base.look.pet_coat : coats[0];
      from.look.pet_coat = from.look.pet;
    }
    const main = values.look.items.main, g = typeof main === 'string' && has(W.gear, main) ? W.gear[main].grip : null;
    const grip = g || (ONE_HANDED.includes(values.look.weapon) ? 'one' : 'two');
    return { values, from, world: { id, from: wl || 'built-in', homes: parts.homes }, masked, faults: parts.faults, grip };
  }

  /* The look for KW.knight.look(), in the shape the pack library resolves: only what a level above
     the page's own sets, so that with nothing set the knight is the base pack's defaults exactly
     as before there were settings. A part another world gives counts as set, and so its outfit is
     drawn; the base world's is the page's own. An item named in items is drawn in its slot over
     the key that would choose it. */
  function knightLook(r) {
    const v = r.values.look, F = r.from.look, other = isObj(r.world) && r.world.id !== BASE_WORLD;
    const set = k => F[k] !== 'built-in' && (F[k] !== 'world' || other), B = 'kw.base/', look = {};
    const item = (slot, id) => { (look.items = look.items || {})[slot] = B + id; };
    // a build or a swatch of another pack is named by its long name, the base pack's by its short one
    const named0 = (x, short) => (isLong(x) ? x : B + short);
    if (set('build') && v.build) look.build = named0(v.build, 'build.' + v.build);
    // a weapon set carries its shield, the one the shield key gives, when it is one-handed; a shield
    // set alone matters only beside a one-handed weapon. A weapon named in items, chosen on a level,
    // is held as its grip says (r.grip), and carries the shield as the weapon key's would; a world's
    // own weapon carries one only where a level sets the shield
    const mainIt = isObj(v.items) && typeof v.items.main === 'string' && (F.items.main !== 'world' || other) ? F.items.main : null;
    const one = mainIt && (r.grip === 'one' || r.grip === 'two') ? r.grip === 'one' : ONE_HANDED.includes(v.weapon);
    const armed = mainIt ? mainIt !== 'world' : set('weapon');
    if (set('weapon') && !mainIt) item('main', WEAPONS[v.weapon]);
    if (armed && one) item('off', itemId('shield', v.shield));
    else if (set('shield') && one) item('off', itemId('shield', v.shield));
    for (const k of SWATCH_KEYS) if (set(k)) (look.swatches = look.swatches || {})[k] = named0(v[k], v[k]);
    for (const k of Object.keys(ITEMS)) if (k !== 'shield' && set(k) && v[k] !== 'none') item(ITEMS[k][0], itemId(k, v[k]));
    const named = isObj(v.items) ? v.items : {};
    for (const slot of Object.keys(named)) if (F.items[slot] !== 'world' || other) (look.items = look.items || {})[slot] = named[slot];
    return look;
  }
  /* What the settings screen greys, from what the look shows: the shield with a two-handed weapon,
     which carries none; and the plume with a helmet that has no plume mount, such as the mail coif,
     its colour too unless the long cloak, which takes the plume's colours, is worn. The weapon and
     the helmet are those drawn: an item named in items.main or items.helmet over the key, its grip
     and mount from cat (what the page has loaded, see worldOf: gear and titles) where it is not the
     base pack's. Each is the line said when a greyed choice is tapped, or '' when the row is live. */
  function greyed(v, pack, cat) {
    const out = { shield: '', plume_style: '', plume: '' }, C = isObj(cat) ? cat : {}, items = isObj(v.items) ? v.items : {}, B = 'kw.base/';
    const base = id => (isObj(pack) && isObj(pack.items) && typeof id === 'string' && id.startsWith(B) && isObj(pack.items[id.slice(B.length)]) ? pack.items[id.slice(B.length)] : null);
    const nameOf = id => { const b = base(id); return b ? b.name : isObj(C.titles) && typeof C.titles[id] === 'string' ? C.titles[id] : id; };
    const gear = id => (base(id) ? { grip: isObj(base(id).grip) ? base(id).grip.kind : null, plume: isObj(base(id).mounts) && !!base(id).mounts.plume } : isObj(C.gear) && isObj(C.gear[id]) ? C.gear[id] : null);
    const main = typeof items.main === 'string' ? gear(items.main) : null;
    if (main && main.grip) { if (main.grip !== 'one') out.shield = 'The ' + nameOf(items.main).toLowerCase() + ' is held in both hands, so no shield is carried.'; }
    else if (!ONE_HANDED.includes(v.weapon)) out.shield = 'A shield is carried only with a one-handed weapon: the sword and shield or the mace and shield.';
    const hid = typeof items.helmet === 'string' ? items.helmet : B + itemId('helmet', v.helmet), helm = gear(hid);
    if (helm && !helm.plume) {
      out.plume_style = 'The ' + nameOf(hid).toLowerCase() + ' has no plume mount, so no plume is drawn with it.';
      if (v.back !== 'cloak') out.plume = out.plume_style;
    }
    return out;
  }
  /* The choices of a gear key the base pack in use draws, in the schema's order, each { id, name }
     with the item's name from the pack; back's "none" is named Nothing. The weapons are those whose
     item the pack holds, named as WEAPON_CHIPS names them. */
  function itemChoices(pack, k) {
    const items = isObj(pack) && isObj(pack.items) ? pack.items : {};
    if (k === 'weapon') return ONE_OF.look.weapon.filter(w => isObj(items[WEAPONS[w]])).map(w => ({ id: w, name: WEAPON_CHIPS[w][0], sub: WEAPON_CHIPS[w][1] }));
    return ONE_OF.look[k].filter(v => v === 'none' || isObj(items[itemId(k, v)])).map(v => ({ id: v, name: v === 'none' ? 'Nothing' : items[itemId(k, v)].name }));
  }

  /* What the engine takes from the settings (docs/page.md): the quiet scenes in turn and how long
     each lasts, ownMs while no level above the page's own sets the length (the demo's minute, or
     live mode's ten); the patron, the monarch, as { id, skin, hair, robe }, the skin, hair and robe
     from the base pack's skin, hair and tabard swatches, or another pack's by its long name from
     swatchOf(set, name) (KW.world.swatchOf when it is left out), each null for the court's own while
     nothing sets it or there is no base pack; the pet, as { id, coat }, the coat by its own id
     within the pet (a long name's part after the slash); the scene chosen for each condition, holding only what a level above the page's own sets; homes, the world's own scene
     for each condition; kinds, the prop set each kind of device is drawn from; the foe and the
     critter, each by the name KW.cast knows it by (a long name for another pack's); and the words
     and the overlay in use, 'medieval' or a long name, which main.js puts in use
     (KW.world.useWords, useOverlay). */
  function engineInput(r, pack, ownMs, swatchOf) {
    const q = r.values.quiet, L = r.values.look;
    // a swatch of another pack by its long name, from what the world has read (KW.world.swatchOf)
    const other = typeof swatchOf === 'function' ? swatchOf : KW.world && typeof KW.world.swatchOf === 'function' ? KW.world.swatchOf : () => null;
    const swatch = (set, id) => { if (isLong(id)) { const e = other(set, id); return isObj(e) ? e : null; } const sw = isObj(pack) && isObj(pack.swatches) && isObj(pack.swatches[set]) ? pack.swatches[set][id] : null; return isObj(sw) && isObj(sw.entries) ? sw.entries : null; };
    const set = k => r.from.look[k] !== 'built-in' && r.from.look[k] !== 'world' && L[k] !== null;
    const sk = set('monarch_skin') ? swatch('skin', L.monarch_skin) : null, hr = set('monarch_hair') ? swatch('hair', L.monarch_hair) : null, rb = set('monarch_robe') ? swatch('tabard', L.monarch_robe) : null;
    const patron = { id: L.monarch, skin: sk ? { id: L.monarch_skin, face: sk.face, cheek: sk.cheek } : null,
      hair: hr ? { id: L.monarch_hair, bands: [hr['0'], hr['1'], hr['2']], brow: hr.brow } : null,
      robe: rb ? { id: L.monarch_robe, bands: [rb['0'], rb['1'], rb['2'], rb['3']] } : null };
    const scenes = {};
    for (const c of Object.keys(r.values.scenes || {})) if (LEVELS.includes(r.from.scenes[c])) scenes[c] = r.values.scenes[c];
    const kinds = {}, by = isObj(L.devices) ? L.devices : {};
    for (const k of KINDS) kinds[k] = typeof by[k] === 'string' ? by[k] : typeof L.props === 'string' ? L.props : BASE_WORLD;
    const homes = isObj(r.world) && isObj(r.world.homes) ? Object.assign({}, r.world.homes) : {};
    return { turns: q.scenes.slice(), turnMs: r.from.quiet.minutes === 'built-in' ? ownMs : q.minutes * 60000, patron, pet: { id: L.pet, coat: isLong(L.pet_coat) ? L.pet_coat.slice(L.pet_coat.indexOf('/') + 1) : L.pet_coat }, scenes, homes, kinds,
      foe: L.foe, critter: L.critter, words: L.words, overlay: L.overlay };
  }

  /* The status page's entry for the collector's usage counts, from the last valid state file as
     KW.state.map reads it (view, or null before one) and the page's mode: lines of [class, text].
     It is read only: KW_ANALYTICS in the collector's .env is the one control, and the display has
     no switch for it. */
  function usageLines(view, mode) {
    if (!view) return [['quiet', mode === 'demo' ? 'Not known. The display is showing the demo.' : 'Not known yet.']];
    if (view.analytics === true) return [['', 'On. The collector sends a few counts every six hours.'], ['quiet', 'KW_ANALYTICS=off in .env turns them off.']];
    if (view.analytics === false) return [['', 'Off. The collector sends nothing.'], ['quiet', 'KW_ANALYTICS=on in .env turns them on.']];
    return [['quiet', 'Not known: the state file does not say.']];
  }

  /* The status page's entry for the server's figures, which the wall shows only with Server
     details on, from the last valid state file as KW.state.map reads it (view, or null before one),
     the page's mode, the display's clock (24 or 12) and the time nowMs: lines of [class, text], the
     last backup in the display's local time, with its date when that is not today's, the
     containers running and the adverts blocked today, each while the collector has the reading. */
  function serverLines(view, mode, hours, nowMs) {
    if (!view) return [['quiet', mode === 'demo' ? 'Not known. The display is showing the demo.' : 'Not known yet.']];
    const s = isObj(view.server) ? view.server : {}, out = [], n = v => v.toLocaleString('en-GB');
    if (typeof s.backup === 'number') out.push(['', 'Last backup ' + whenWords(s.backup, hours, nowMs) + '.']);
    if (typeof s.running === 'number') out.push(['', n(s.running) + (s.running === 1 ? ' container' : ' containers') + ' running.']);
    if (typeof s.blocked === 'number') out.push(['', n(s.blocked) + (s.blocked === 1 ? ' advert' : ' adverts') + ' blocked today.']);
    return out.length ? out : [['quiet', 'Nothing to show yet.']];
  }

  /* The last line of the status page: where the docs say what to do when something is off. */
  const HELP_LINE = 'When something is off: knightwatcher.io/docs/install/#when-something-is-off';

  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  /* A moment in the display's local time, with the date when that is not nowMs's. */
  function whenWords(ms, hours, nowMs) {
    const now = new Date(nowMs), d = new Date(ms), c = clock(d.getHours(), d.getMinutes(), hours), t = c.time + (c.half ? ' ' + c.half : '');
    const today = d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth() && d.getDate() === now.getDate();
    return today ? t : d.getDate() + ' ' + MONTHS[d.getMonth()] + ', ' + t;
  }
  /* Whether the page shows its last valid file as current: not once a later answer was anything
     else, while that file is held as well as under NO SIGNAL. */
  const isCurrent = last => !last || last.kind === 'live';
  /* The status page's first entry, the conditions active now, from the last valid state file as
     KW.state.map reads it (view, or null before one), the page's mode, the display's clock (24 or
     12), the time nowMs and last, the last answer for the state file as main.js keeps it ({ kind,
     problem, at }, or null for none): { lines, items }. lines are [class, text] said of the whole:
     first, unless the page is live on that file, when the report was written, then None, or why
     none is known. items are [class, text], one for each condition in the file's order, which
     is highest first: its headline (or its id, for one without) and when it began in the
     display's local time, with the date when that is not today's. The class is the level's colour
     on the display (KW.state.LEVELS). The page's +N MORE counts some of them; this is where they
     can be read. */
  function activeLines(view, mode, hours, nowMs, last) {
    if (!view) {
      const why = { stale: 'Not known: the last report is stale.', malformed: 'Not known: the last report cannot be read.', schema: 'Not known: the last report is of another version.' }[last ? last.problem : ''];
      return { lines: [['quiet', mode === 'demo' ? 'Not known. The display is showing the demo.' : why || 'None known yet.']], items: [] };
    }
    const list = Array.isArray(view.active) ? view.active : [], current = isCurrent(last), lines = [];
    if (!current) lines.push(['quiet', 'As of ' + whenWords(view.generatedAt, hours, nowMs) + ', the last report.']);
    if (!list.length) lines.push([current ? 'ok' : 'quiet', 'None.']);
    return { lines, items: list.map(c => [c.st, (c.hl || c.file) + (typeof c.since === 'number' ? ', since ' + whenWords(c.since, hours, nowMs) : '')]) };
  }

  /* The status page's words on the state file beside how long ago the last valid one was written,
     from the same arguments: lines of [class, text], how often the collector writes it and what was
     wrong with the last answer, or, before a valid file, what was read if anything. */
  function fileLines(view, mode, hours, nowMs, last) {
    const problem = last ? last.problem : '';
    if (!view) {
      if (mode === 'demo') return [['quiet', 'None. The display is showing the demo, on invented data.']];
      if (problem === 'stale') return [['warn', 'Read, but stale: last written ' + whenWords(last.at, hours, nowMs) + '.']];
      if (problem === 'malformed') return [['warn', 'Fetched, but it cannot be read.']];
      if (problem === 'schema') return [['warn', 'Read, but it is of another version than this page knows.']];
      return [['warn', 'None read yet.']];
    }
    const every = view.intervalS + (view.intervalS === 1 ? ' second.' : ' seconds.');
    if (isCurrent(last)) return [['quiet', 'The collector writes it every ' + every]];
    return [['warn', { stale: 'It is stale.', malformed: 'The last one fetched cannot be read.', schema: 'The last one fetched is of another version than this page knows.' }[problem] || 'The last fetch of it failed.'],
      ['quiet', 'The collector was writing it every ' + every]];
  }

  /* Whether the settings screen has ever been opened on this display, kept in the browser's
     storage under OPENED_KEY as the display's id is (KW.state.DISPLAY_KEY), and in memory for this
     page where the storage refuses. Until it has, a tap shows how to reach it (main.js). */
  const OPENED_KEY = 'kw-settings-opened';
  let openedHere = false;
  function wasOpened(storage) {
    if (openedHere) return true;
    try { const s = storage(); return !!s && s.getItem(OPENED_KEY) === '1'; } catch (e) { return false; }
  }
  function markOpened(storage) {
    openedHere = true;
    try { const s = storage(); if (s) s.setItem(OPENED_KEY, '1'); } catch (e) { /* refused: the page remembers it until it is reloaded */ }
  }

  /* The status page's entry for the weather, from the last valid state file as KW.state.map reads
     it (view, or null before one), the page's mode, the display's clock (24 or 12), sky, what
     KW.state.skyOf makes of view now (for its stale) at nowMs, and the display's temperature unit
     (celsius or fahrenheit): lines of [class, text]. The reading's line gives the temperature in
     that unit, with its letter; while the reading is fresh a line says when rain, snow or sleet is
     on the way, in the display's clock, unless the collector is from before rain on the way. The
     credit the source asks for, WEATHER_CREDIT, follows them whenever the source is on
     (weatherOn); the source's own failure is listed under Sources. */
  const WEATHER_WORDS = { clear: 'Clear', cloud: 'Cloud', overcast: 'Overcast', fog: 'Fog', drizzle: 'Drizzle', rain: 'Rain', heavy_rain: 'Heavy rain', sleet: 'Sleet', snow: 'Snow', thunder: 'Thunder' };
  const WIND_WORDS = { calm: 'calm', breezy: 'breezy', strong: 'strong' };
  const WEATHER_CREDIT = { text: 'Weather data by ', name: 'Open-Meteo.com', url: 'https://open-meteo.com/', licence: 'CC BY 4.0', licenceUrl: 'https://creativecommons.org/licenses/by/4.0/' };
  const weatherOn = view => isObj(view) && isObj(view.weather);
  /* Whether the credit is shown: whenever the source is on, its reading drawn or refused. */
  const creditOn = view => weatherOn(view) || (isObj(view) && view.weatherRefused === true);
  /* KW.state, which state.js sets on the page; under Node, state.js itself. */
  const stateApi = () => KW.state || (typeof require === 'function' ? require('./state.js') : null);
  const RAIN_WORDS = { rain: 'Rain', snow: 'Snow', sleet: 'Sleet' };
  function weatherLines(view, mode, hours, sky, nowMs, unit) {
    if (!view) return [['quiet', mode === 'demo' ? 'Not known. The display is showing the demo.' : 'Not known yet.']];
    if (!weatherOn(view) && view.weatherRefused) return [['warn', 'Refused: the state file\'s weather breaks the contract, so the sky is night.']];
    if (!weatherOn(view)) return [['', 'Off. The sky is night, as the collector reads no weather.']];
    const wx = view.weather, out = [];
    const hm = ms => { const d = new Date(ms), c = clock(d.getHours(), d.getMinutes(), hours); return c.time + (c.half ? ' ' + c.half : ''); };
    if (wx.at === null) out.push(['quiet', 'No reading of the weather yet.']);
    else {
      const now = wx.now ? WEATHER_WORDS[wx.now] : 'Not known (weather code ' + wx.code + ')', wind = wx.wind ? WIND_WORDS[wx.wind] : 'wind not known';
      const f = unit === 'fahrenheit', temp = typeof wx.tempC === 'number' ? ', ' + stateApi().temperature(wx.tempC, unit) + (f ? 'F' : 'C') : '';
      out.push(['', now + ', ' + wind + ' (' + wx.kmh + ' km/h)' + temp + ', as of ' + hm(wx.at) + '.']);
      if (sky && sky.stale) out.push(['warn', 'Weather from more than two hours ago is not drawn, and its temperature is not shown.']);
      else if (wx.rainKnown) out.push(['', wx.rain ? RAIN_WORDS[wx.rain.what] + ' on the way at ' + hm(wx.rain.at) + '.' : 'No rain, snow or sleet on the way today.']);
    }
    // today's sun times: the sun list holds one day after another, so today's is found from any day
    // with a time, even when today's own has none (a polar night or day)
    const dayOf = ms => { const d = new Date(ms); return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5; };
    const sun = Array.isArray(wx.sun) ? wx.sun : [], first = sun.findIndex(p => p[0] !== null || p[1] !== null);
    const i = first < 0 ? -1 : first + dayOf(nowMs) - dayOf(sun[first][0] !== null ? sun[first][0] : sun[first][1]), today = i >= 0 && i < sun.length ? sun[i] : null;
    if (!today) out.push(['quiet', 'No sun times for today, so the sky is night.']);
    else if (today[0] === null && today[1] === null) out.push(['', 'The sun does not rise or set today.']);
    else out.push(['', (today[0] === null ? 'No sunrise today' : 'Sunrise ' + hm(today[0])) + ', ' + (today[1] === null ? 'no sunset today.' : 'sunset ' + hm(today[1]) + '.')]);
    return out;
  }

  /* The clock's words for a time: { time, half }. On the 24-hour clock '09:42' and no half; on the
     12-hour clock '9:42' and 'AM' or 'PM', midnight's hour being 12 AM and noon's 12 PM. */
  function clock(h, m, hours) {
    const two = n => String(n).padStart(2, '0');
    if (hours !== 12) return { time: two(h) + ':' + two(m), half: '' };
    return { time: (h % 12 || 12) + ':' + two(m), half: h < 12 ? 'AM' : 'PM' };
  }

  /* ---- This display's saved choices ------------------------------------------------------------
     One key in the browser's storage, KEY, holding { "v": 1, "look": {...}, "display": {...},
     "quiet": {...}, "scenes": {...}, "keep": {...} } with the contract's names and values; a text
     saved before there was a scenes section, or a keep, reads as it did. Every read and write is wrapped, since
     a browser may refuse storage outright; the choices then last until the page is reloaded. */
  function load(storage, say) {
    let text = null;
    try { text = storage().getItem(KEY); } catch (e) { say('knightwatcher: settings: this browser keeps no saved choices, so choices last until the page is reloaded'); return {}; }
    if (text === null || text === undefined) return {};
    let j = null;
    try { j = JSON.parse(text); } catch (e) { /* not JSON */ }
    if (!isObj(j) || j.v !== VERSION) { say('knightwatcher: settings: the saved choices are not in a form this page reads, so they are ignored'); return {}; }
    const out = {};
    for (const sec of SECTIONS) if (has(j, sec)) out[sec] = j[sec];
    return out;
  }
  function save(storage, saved, say) {
    const j = { v: VERSION };
    for (const sec of SECTIONS) j[sec] = isObj(saved[sec]) ? saved[sec] : {};
    try { storage().setItem(KEY, JSON.stringify(j)); return true; } catch (e) {
      say('knightwatcher: settings: this browser refused to save the choices, so they last until the page is reloaded');
      return false;
    }
  }

  /* ---- The shared settings ------------------------------------------------------------------------
     The server's answer at api/settings, { "v": 1, "look": {...}, "display": {...}, "quiet": {...},
     "scenes": {...}, "keep": {...} } with only the keys saved (docs/server.md), as { v, look,
     display, quiet, scenes, keep } with every section an object, or null when it is not in that
     form. A server from before the keep gives none, and the keep reads as empty. */
  function sharedOf(j) {
    if (!isObj(j) || j.v !== VERSION) return null;
    for (const sec of SECTIONS) if (has(j, sec) && !isObj(j[sec])) return null;
    const out = { v: VERSION };
    for (const sec of SECTIONS) out[sec] = isObj(j[sec]) ? JSON.parse(JSON.stringify(j[sec])) : {};
    return out;
  }
  const emptyShared = j => SECTIONS.every(sec => !Object.keys(j[sec]).length);
  /* The copy of the last shared settings, or null. Says nothing when storage is refused: load()
     says it. */
  function loadCache(storage) {
    try { const t = storage().getItem(SHARED_KEY); return t === null || t === undefined ? null : sharedOf(JSON.parse(t)); } catch (e) { return null; }
  }

  /* ---- The store -----------------------------------------------------------------------------------
     create(o) holds the levels and answers what the display shows. o: hooks, the address's hooks in
     the contract's shape ({ look, display, quiet }); storage, a function returning the browser's
     storage (it may throw); pack, a function returning the base pack in use or null; world, a
     function returning what the scenes can act ({ can, homes }, see worldOf), which in the page
     defaults to what the loaded scenes and KW.state declare; say, where the console lines go (each
     said once). The store tells each listener on() added whenever what the display shows or the
     keep changes, with true when what the display shows changed apart from the keep, which applies
     in place (main.js gives it to KW.world.useKeep). */
  function create(o) {
    o = isObj(o) ? o : {};
    const said = new Set(), sayTo = typeof o.say === 'function' ? o.say : line => { if (typeof console !== 'undefined') console.warn(line); };
    const say = line => { if (!said.has(line)) { said.add(line); sayTo(line); } };
    const storage = typeof o.storage === 'function' ? o.storage : () => null;
    const pack = typeof o.pack === 'function' ? o.pack : () => null;
    const hooks = isObj(o.hooks) ? o.hooks : {};
    const world = typeof o.world === 'function' ? o.world : pageWorld;
    /* Where the saved level comes from: 'local', this browser's choices under KEY; 'cache', the
       copy of the shared settings, until the server answers (only with o.cache, which main.js sets
       when the page is served); 'server', the shared settings the server gave. */
    const cached = o.cache ? loadCache(storage) : null;
    let src = cached ? 'cache' : 'local', saved = cached ? cached : load(storage, say), defaults = null, last = '', lastShown = '', sender = null;
    const listeners = [];
    /* A value as text with its tables' keys in order, so that two copies of it compare equal. */
    const sorted = v => JSON.stringify(v, (_, x) => (isObj(x) ? Object.fromEntries(Object.keys(x).sort().map(k => [k, x[k]])) : x));
    const sections = () => { const out = {}; for (const sec of SECTIONS) out[sec] = isObj(saved[sec]) ? JSON.parse(JSON.stringify(saved[sec])) : {}; return out; };
    /* A choice made on this display: kept in the browser with no server, sent to the server
       (through the function sending() was given) with one, naming the sections it changed. */
    const commit = secs => { if (src === 'local') save(storage, saved, say); else if (sender) sender(secs); };
    /* What the page has loaded (see worldOf), with the base pack's items. */
    const loaded = () => { const w = worldOf(world()); return Object.assign({}, w, { items: Object.assign(itemsOf(pack()), w.items), gear: Object.assign(gearOf(pack()), w.gear) }); };
    const levelOf = (raw, where, ready, w, note) => {
      const out = {};
      for (const sec of LEVEL_SECTIONS) out[sec] = clean(sec, isObj(raw) ? raw[sec] : undefined, where, ready, note, w);
      return out;
    };
    const cleanSaved = (sec, raw, quiet) => clean(sec, raw, 'saved', buildsOf(pack()), quiet ? () => {} : say, loaded());
    /* The levels resolved (see resolve), with ignored, what the levels set that the page left out:
       each { section, key, value, where, why }, as the console was told. */
    function resolved(own, rest) {
      const p = pack(), ready = buildsOf(p), w = loaded(), ignored = [];
      const note = (line, f) => { say(line); if (f) ignored.push(f); };
      const levels = { defaults: levelOf(defaults, 'defaults', ready, w, note) };
      if (own) Object.assign(levels, { hook: levelOf(hooks, 'hook', ready, w, note), saved: levelOf(saved, src === 'local' ? 'saved' : 'shared', ready, w, note) });
      else if (rest) levels.saved = levelOf(rest, src === 'local' ? 'saved' : 'shared', ready, w, () => {});
      return Object.assign(resolve(levels, builtIn(p, w), w), { ignored });
    }
    /* The saved keep, cleaned (see cleanKeep): each world's entry, { placed, away }. */
    const keepOf = quiet => clean('keep', saved.keep, src === 'local' ? 'saved' : 'shared', [], quiet ? () => {} : say, null);
    /* The saved wish list, cleaned (see cleanWishes): { order, off }, each present only if saved. */
    const wishesOf = quiet => clean('wishes', saved.wishes, src === 'local' ? 'saved' : 'shared', [], quiet ? () => {} : say, null);
    /* The household's saved dates, cleaned (see cleanDates): { list, since }, each there only if saved. */
    const datesOf = quiet => clean('dates', saved.dates, src === 'local' ? 'saved' : 'shared', [], quiet ? () => {} : say, null);
    /* What the display shows, and keep, wishes and dates, the saved keep, wish list and dates. */
    const now = () => Object.assign(resolved(true), { keep: keepOf(false), wishes: wishesOf(false), dates: datesOf(false) });
    /* What the display shows apart from the keep, as text to compare: what was ignored, and where,
       changes nothing on screen. */
    const shownKey = () => { const r = resolved(true); delete r.ignored; return JSON.stringify(r); };
    /* What the display would show with no hooks and no saved choices: the defaults over the page's
       own. With a section and some of its keys, with no hooks and those choices alone cleared, which
       is what a page's reset falls back to. */
    const without = (section, keys) => { const left = {}; for (const k of Object.keys(saved[section])) if (!keys.includes(k)) left[k] = saved[section][k]; return left; };
    const fallback = (section, keys) => resolved(false, keys && has(KEYS, section) ? Object.assign({}, saved, isObj(saved[section]) ? { [section]: without(section, keys) } : {}) : null);
    /* Tells the listeners, when what they hear of changed: moved, whether what the display shows did, and
       news, true when it came from outside this page (another display, the state file, the packs)
       and not by a choice made here. */
    /* The keep, the wish list, the dates and whether this browser keeps the choices, as text to compare:
       the display shows nothing of them but through its keep, and the settings screen shows them all. */
    const apartKey = () => [keepOf(true), wishesOf(true), datesOf(true), src === 'local'].map(x => '\n' + JSON.stringify(x)).join('');
    function changed(news) {
      const shown = shownKey(), key = shown + apartKey();
      if (key === last) return;
      const moved = shown !== lastShown;
      last = key; lastShown = shown;
      for (const fn of listeners) fn(moved, news === true);
    }
    /* How many times a world has been chosen, here or on another display, and whether choosing one sets
       the key k of a section (chooseWorld): what was reset before a world was chosen is not put back over
       it, though the key itself is as the reset left it. */
    let worlds = 0;
    const ofWorld = (sec, k) => sec === 'look' || sec === 'scenes' || (sec === 'quiet' && k === 'scenes');
    const savedWorld = () => (isObj(saved.look) ? saved.look.world : undefined);
    lastShown = shownKey(); last = lastShown + apartKey();
    return {
      now, fallback,
      /* Saves value for section.key on this display. A value the page does not know is refused
         and false returned. */
      choose(section, k, value) {
        if (!has(KEYS, section)) return false;
        const one = cleanSaved(section, { [k]: value });
        if (!has(one, k)) return false;
        saved = Object.assign({}, saved, { [section]: Object.assign(cleanSaved(section, saved[section], true), one) });
        commit([section]); changed();
        return true;
      },
      /* Saves the world id on this display and clears every part this display has chosen (docs/display.md,
         Worlds): the look's other keys, the quiet scenes and the scene of each condition, in one
         write. The display's preferences and the quiet scenes' length stay. Returns what was
         cleared, each as 'section.key', or null, saving nothing, for a world the page has not
         loaded. */
      chooseWorld(id) {
        const one = cleanSaved('look', { world: id });
        if (!has(one, 'world')) return null;
        const look = isObj(saved.look) ? saved.look : {}, quiet = isObj(saved.quiet) ? Object.assign({}, saved.quiet) : {}, sc = isObj(saved.scenes) ? saved.scenes : {};
        const cleared = Object.keys(look).filter(k => k !== 'world').map(k => 'look.' + k);
        if (has(quiet, 'scenes')) { cleared.push('quiet.scenes'); delete quiet.scenes; }
        for (const k of Object.keys(sc)) cleared.push('scenes.' + k);
        saved = Object.assign({}, saved, { look: { world: one.world }, quiet, scenes: {} });
        worlds++;
        commit(['look', 'quiet', 'scenes']); changed();
        return cleared;
      },
      /* Saves the world's entry of the keep ({ placed, away }, or null to remove it, which puts the
         world's own layout back) on this display, in one write naming the keep. Each world keeps
         its own entry: choosing another world leaves it as it is. Returns false, saving nothing,
         for a world that is neither 'medieval' nor a long name, or an entry the keep would not hold
         as it is (see cleanKeep). */
      setKeep(world, entry) {
        if (world !== BASE_WORLD && !isLong(world)) return false;
        const keep = keepOf(true);
        if (entry === null || entry === undefined) {
          if (!has(keep, world)) return true;
          delete keep[world];
        } else {
          let left = 0;
          const one = clean('keep', { [world]: entry }, 'saved', [], () => { left++; }, null);
          if (left || !has(one, world) || (!has(keep, world) && Object.keys(keep).length >= KEEP.worlds)) return false;
          keep[world] = one[world];
        }
        saved = Object.assign({}, saved, { keep });
        commit(['keep']); changed();
        return true;
      },
      /* Saves the wish list ({ order, off }, either left out for none) on this display, in one write
         naming the wish list. Returns false, saving nothing, for a list the server would not hold
         as it is (see cleanWishes). */
      setWishes(entry) {
        let left = 0;
        const one = clean('wishes', isObj(entry) ? entry : {}, 'saved', [], () => { left++; }, null);
        if (left || !isObj(entry)) return false;
        saved = Object.assign({}, saved, { wishes: one });
        commit(['wishes']); changed();
        return true;
      },
      /* Saves the household's dates ({ list, since }, either left out for none) on this display, in one
         write naming the dates. Returns false, saving nothing, for dates the server would not hold as
         they are (see cleanDates). */
      setDates(entry) {
        let left = 0;
        const one = clean('dates', isObj(entry) ? entry : {}, 'saved', [], () => { left++; }, null);
        if (left || !isObj(entry)) return false;
        saved = Object.assign({}, saved, { dates: one });
        commit(['dates']); changed();
        return true;
      },
      /* Saves the part id for the key k on this display, in one write naming the look: an item of
         any loaded pack for the slot k chooses (helmet, weapon for main and the rest) goes into
         items for that slot, and the key's own choice leaves it, so that what is chosen is what is
         drawn. Returns false, saving nothing, for a value the page does not know. */
      choosePart(k, id) {
        const slot = k === 'weapon' ? 'main' : has(ITEMS, k) ? ITEMS[k][0] : null, w = loaded();
        const look = Object.assign({}, cleanSaved('look', saved.look, true)), items = Object.assign({}, look.items || {});
        if (slot && isLong(id) && w.items[id] === slot) { items[slot] = id; delete look[k]; }
        else {
          const one = cleanSaved('look', { [k]: id });
          if (!has(one, k)) return false;
          look[k] = one[k];
          if (slot) delete items[slot];
        }
        if (Object.keys(items).length) look.items = items; else delete look.items;
        saved = Object.assign({}, saved, { look });
        commit(['look']); changed();
        return true;
      },
      /* Clears what this display chose for the key k and, for a key that chooses an item, the
         item it named for that slot, in one write: the part is the world's again. */
      clearPart(k) {
        const slot = k === 'weapon' ? 'main' : has(ITEMS, k) ? ITEMS[k][0] : null, look = Object.assign({}, isObj(saved.look) ? saved.look : {});
        const had = has(look, k) || (slot && isObj(look.items) && has(look.items, slot));
        if (!had) return;
        delete look[k];
        if (slot && isObj(look.items)) { const items = Object.assign({}, look.items); delete items[slot]; if (Object.keys(items).length) look.items = items; else delete look.items; }
        saved = Object.assign({}, saved, { look });
        commit(['look']); changed();
      },
      /* Clears this display's choice for one key, which then falls back to the defaults: the
         monarch's hair and robe "As drawn". */
      clear(section, k) {
        if (!has(KEYS, section) || !isObj(saved[section]) || !has(saved[section], k)) return;
        const rest = Object.assign({}, saved[section]); delete rest[k];
        saved = Object.assign({}, saved, { [section]: rest });
        commit([section]); changed();
      },
      /* Clears this display's choices for a section, or for its keys named in keys alone, which then
         fall back to the defaults. */
      reset(section, keys) {
        if (!has(KEYS, section) || !has(saved, section)) return;
        saved = Object.assign({}, saved);
        if (keys && isObj(saved[section])) saved[section] = without(section, keys); else delete saved[section];
        commit([section]); changed();
      },
      /* Whether this display has choices of its own in a section, or for its keys named in keys. */
      own: (section, keys) => isObj(saved[section]) && Object.keys(cleanSaved(section, saved[section], true)).some(k => !keys || keys.includes(k)),
      /* Runs fn, a change of what is saved, and returns what putBack() needs to undo it: each key fn
         changed, its value before and after, and where choices were kept; null when nothing changed. */
      undoable(fn) {
        const was = sections();
        fn();
        const is = sections(), parts = [];
        for (const sec of SECTIONS) for (const k of new Set(Object.keys(was[sec]).concat(Object.keys(is[sec])))) if (sorted(was[sec][k]) !== sorted(is[sec][k])) parts.push({ sec, k, was: was[sec][k], is: is[sec][k] });
        return parts.length ? { level: src === 'local', worlds, parts } : null;
      },
      /* Whether the change is still as it was made: kept at the same level, with nothing it changed
         chosen again since, here or on another display, a world that sets it included, and not refused
         by the server. */
      canPutBack: u => isObj(u) && u.level === (src === 'local') && u.parts.every(p => (u.worlds === worlds || !ofWorld(p.sec, p.k)) && sorted(isObj(saved[p.sec]) ? saved[p.sec][p.k] : undefined) === sorted(p.is)),
      /* Puts back exactly what was saved before the change, in one write. Returns false, saving
         nothing, when canPutBack() is false. */
      putBack(u) {
        if (!this.canPutBack(u)) return false;
        const next = sections();
        for (const p of u.parts) if (p.was === undefined) delete next[p.sec][p.k]; else next[p.sec][p.k] = p.was;
        saved = Object.assign({}, saved, next);
        commit([...new Set(u.parts.map(p => p.sec))]); changed();
        return true;
      },
      /* The conditions whose scene may be chosen, each with the scenes that can act it. */
      offered: () => offered(loaded(), true),
      /* What the page has loaded: the worlds, the prop sets, the scenes and the names (see worldOf). */
      catalogue: loaded,
      /* What the world id sets, in the contract's names (see worldParts). */
      parts(id) { const w = loaded(); return worldParts(w, id, builtIn(pack(), w)); },
      /* The look of the knight in the world id as it comes, with nothing changed from it, for
         KW.knight.look(): {} for the base world. */
      worldLook(id) {
        const w = loaded(), lv = { saved: { look: { world: id }, display: {}, quiet: {}, scenes: {} } };
        return knightLook(resolve(lv, builtIn(pack(), w), w));
      },
      /* The defaults section of the latest valid state file, raw, or null. */
      defaults(raw) {
        const next = isObj(raw) ? raw : null;
        if (JSON.stringify(next) === JSON.stringify(defaults)) return;
        defaults = next; changed(true);
      },
      /* Tells the store that what it reads may have changed (the packs in use). */
      check() { changed(true); },
      on(fn) { if (typeof fn === 'function') listeners.push(fn); },
      /* Where choices are kept: 'server', the shared settings (the server has answered, or the
         page starts from their copy), or 'local', this browser. */
      mode: () => (src === 'local' ? 'local' : 'server'),
      /* The saved level, every section an object, as a write to the server sends it. */
      sections,
      /* Takes the shared settings (as sharedOf gives them) as the saved level, from now on
         choices are sent to the server, and returns whether what the display shows changed apart
         from the keep: a change of the keep alone is applied in place, with no reload, since the
         scenes' keys hold what is placed (KW.world.useKeep). The listeners hear of either. */
      shared(j) {
        const before = shownKey(), world = savedWorld();
        src = 'server'; saved = {};
        for (const sec of SECTIONS) saved[sec] = isObj(j[sec]) ? JSON.parse(JSON.stringify(j[sec])) : {};
        if (savedWorld() !== undefined && savedWorld() !== world) worlds++;
        changed(true);
        return shownKey() !== before;
      },
      /* Back to this browser's own choices, when no server keeps them after all. */
      local() {
        if (src === 'local') return;
        src = 'local'; saved = load(storage, say); changed(true);
      },
      /* This browser's own choices under KEY, each section cleaned quietly and only those with
         something in them, for the carry-over to the server; or null when there are none. */
      carry() {
        const old = load(storage, () => {}), out = {};
        for (const sec of SECTIONS) { if (!isObj(old[sec])) continue; const c = cleanSaved(sec, old[sec], true); if (Object.keys(c).length) out[sec] = c; }
        return Object.keys(out).length ? out : null;
      },
      /* fn(sections) is called with the names of the sections a choice changed, while the
         choices are the server's. */
      sending(fn) { sender = typeof fn === 'function' ? fn : null; }
    };
  }

  /* ---- Keeping the shared settings in step with the server -----------------------------------------
     connect(o) ties a store to the server's api/settings. o: store; request(method, body), which
     resolves to { status, json } (json null unless the answer was JSON) or rejects when the server
     cannot be reached; storage, as for create; reload(), to start the page again; holding(),
     whether the settings screen is open; note(text), the screen's line ('' clears it); say, the
     console. It returns { poll, state }. poll() asks for the settings: main.js calls it at start and
     with every fetch of the state file.

     - The first answer in the shared form makes the settings the server's. When it holds nothing
       and this browser has choices of its own under KEY, they are sent once and the key removed;
       when it holds something, the key is removed unsent. Either way the browser's choices are
       not used again while the server answers.
     - Each answer is copied under SHARED_KEY, where the next load starts from. An answer that
       changes the settings, a choice made on another display, reloads the page, so that
       everything drawn starts again from them; while the screen is open the screen reloads it as
       it closes. Where the copy cannot be kept the page is not reloaded, since it would start
       from something else every time, and the settings apply in place.
     - A 404, or an answer that is not the shared form, means no server keeps the settings: the
       store goes back to this browser's choices and the copy is removed, and nothing more is
       asked. A server that cannot be reached is asked again at the next poll.
     - A choice is sent with PUT, naming the sections it changed, one write at a time. A refused or
       failed write puts the settings back to the server's and shows "Not saved: " and the
       server's reason on the screen. An answer to a poll sent before the latest choice is
       dropped, so a choice is never undone by an older answer. */
  function connect(o) {
    const store = o.store, storage = typeof o.storage === 'function' ? o.storage : () => null;
    const say = typeof o.say === 'function' ? o.say : line => { if (typeof console !== 'undefined') console.warn(line); };
    const st = { answered: false, stopped: false, getting: false, putting: false, gen: 0, last: null, dirty: new Set() };
    const remove = k => { try { storage().removeItem(k); } catch (e) { /* refused: nothing kept to remove */ } };
    const keep = j => { try { const t = JSON.stringify(j); storage().setItem(SHARED_KEY, t); return storage().getItem(SHARED_KEY) === t; } catch (e) { return false; } };
    const ask = async (method, body) => { try { return await o.request(method, body); } catch (e) { return null; } };
    /* Takes the server's settings; reload says whether a change may reload the page. */
    function adopt(j, reload) {
      st.last = j;
      const kept = keep(j), differs = store.shared(j);
      if (differs && reload && kept && !o.holding()) o.reload();
    }
    async function poll() {
      if (st.stopped || st.getting || st.putting) return;
      st.getting = true;
      const gen = st.gen, r = await ask('GET');
      st.getting = false;
      if (gen !== st.gen || st.putting) return;
      const j = r && r.status === 200 ? sharedOf(r.json) : null;
      if (!j) {
        if (r && (r.status < 500 || r.status === 501)) {
          // no server keeps the settings here: a static server, or the website
          st.stopped = true;
          if (!st.answered) { remove(SHARED_KEY); store.local(); }
        }
        return;
      }
      const first = !st.answered;
      st.answered = true;
      if (first) {
        const mine = store.carry();
        if (mine && emptyShared(j)) {
          st.putting = true;
          const w = await ask('PUT', Object.assign({ v: VERSION }, mine));
          st.putting = false;
          const back = w && w.status === 200 ? sharedOf(w.json) : null;
          if (back) { remove(KEY); say('knightwatcher: settings: this browser\'s choices were sent to the server, which now keeps them for every display'); adopt(back, true); return; }
          say('knightwatcher: settings: this browser\'s choices could not be sent to the server (' + reason(w) + '), so they are tried again when the page next loads');
        } else if (mine) remove(KEY);
      }
      adopt(j, true);
    }
    const reason = w => (w && isObj(w.json) && typeof w.json.error === 'string' ? w.json.error : w ? 'the server answered ' + w.status : 'the server did not answer');
    async function flush() {
      if (st.putting || !st.dirty.size) return;
      const now = store.sections(), body = { v: VERSION };
      for (const sec of st.dirty) body[sec] = now[sec];
      st.dirty.clear();
      st.putting = true;
      const w = await ask('PUT', body);
      st.putting = false;
      const back = w && w.status === 200 ? sharedOf(w.json) : null;
      if (!back) {
        st.dirty.clear(); st.gen++;
        o.note('Not saved: ' + reason(w));
        if (st.last) adopt(st.last, false);
        return;
      }
      st.last = back; keep(back);
      if (st.dirty.size) { flush(); return; }
      o.note('');
      store.shared(back);
    }
    store.sending(secs => { st.gen++; for (const sec of secs) st.dirty.add(sec); flush(); });
    return { poll, state: () => ({ answered: st.answered, stopped: st.stopped, mode: store.mode() }) };
  }

  /* The Display page's defaults in words, for its reset button: a medium headline, a 24-hour
     clock, the helmet off indoors, the lightning flash on, the seasons on, the temperature in
     Celsius and the server details off. */
  function displayWords(d) {
    return (d.headline === 'medium' ? 'a medium' : 'a ' + d.headline) + ' headline, a ' + d.clock + '-hour clock, the helmet ' + (d.helmet_indoors ? 'on' : 'off')
      + ' indoors, the lightning flash ' + (d.lightning ? 'on' : 'off') + ', the seasons ' + (d.seasons ? 'on' : 'off') + ', the temperature in ' + (d.temperature === 'fahrenheit' ? 'Fahrenheit' : 'Celsius')
      + ' and the server details ' + (d.server_details ? 'on' : 'off');
  }

  /* What the page has loaded (see worldOf): each loaded scene's can and hosts, and each condition's own scene
     from KW.state.CONDITIONS; over them what KW.world has loaded (KW.world.catalogue), the base
     world's homes and quiet scenes among it when kw.medieval gives its preset. A scene that is bought
     (format 1.11) is in no list of KW.scenes: each the base world sells is added by its name, and
     those of them not open now (KW.world.opened(), owned and not put away) are shut. Empty under
     Node, where KW holds none of them. */
  function pageWorld() {
    const can = {}, hosts = {}, homes = {}, sc = isObj(KW.scenes) ? KW.scenes : {}, cond = isObj(KW.state) && isObj(KW.state.CONDITIONS) ? KW.state.CONDITIONS : {};
    const take = k => { if (isObj(sc[k]) && Array.isArray(sc[k].can)) { can[k] = sc[k].can; if (Array.isArray(sc[k].hosts)) hosts[k] = sc[k].hosts; } };
    for (const k of Object.keys(sc)) take(k);
    const W = isObj(KW.world) ? KW.world : {}, open = typeof W.opened === 'function' ? W.opened() : [];
    const bought = typeof W.upgradeList === 'function' ? W.upgradeList().filter(u => u.opens && u.scene.indexOf('/') < 0 && has(sc, u.scene)).map(u => u.scene) : [];
    for (const k of bought) take(k);
    const shut = bought.filter(k => !(Array.isArray(open) && open.includes(k)));
    for (const c of Object.keys(cond)) homes[c] = cond[c].scene;
    const cat = typeof W.catalogue === 'function' ? W.catalogue() : {};
    return Object.assign({ can, hosts, homes, shut }, cat);
  }

  const api = { SCHEMA, KEY, SHARED_KEY, VERSION, SOURCE, SCENES, ALL_SCENES, ONE_OF, KEYS, LOOK_PAGES, DISPLAY_PAGES, SEASON_IDS, SECTIONS, LEVEL_SECTIONS, KEEP, WISHES, DATES, BUILT_IN, MINUTES, WEAPONS, ONE_HANDED, WEAPON_CHIPS, ITEMS, TABLES, KINDS, BASE_WORLD, LONG,
    isLong, isPart, itemId, itemChoices, itemsOf, buildsOf, buildName, buildChoices, lookOf, builtIn, worldOf, worldParts, offered, clean, resolve, knightLook, greyed, engineInput, clock, usageLines, serverLines, activeLines, fileLines, HELP_LINE, OPENED_KEY, wasOpened, markOpened,
    WEATHER_WORDS, WIND_WORDS, RAIN_WORDS, WEATHER_CREDIT, weatherOn, creditOn, weatherLines, displayWords,
    load, save, sharedOf, create, connect, pageWorld };
  KW.settings = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (typeof document === 'undefined') return;

  /* ---- The screen ----------------------------------------------------------------------------------
     Built over the display by mount(o), from the markup in index.html (#kws and #kws-cue). o: store,
     the store above; surface, the display, where a press and hold opens the screen; info(), what the
     status page reads: { version, mode, view, last }, view being the last valid state file as
     KW.state.map gives it, or null, and last the last answer for the file (main.js); time(), the time the knight's preview is drawn at. Nothing here is drawn
     until the screen opens, so a page whose screen stays closed looks as it did before. */

  /* The hold, the tap and the idle close. A press lifted before TAP_MS is a tap. After CUE_AFTER_MS
     the cue shows over the press, and at HOLD_MS the screen opens. Moving more than MOVE_PX
     cancels. The screen closes after IDLE_S seconds without a touch, counting down the last WARN_S. */
  const HOLD_MS = 2000, CUE_AFTER_MS = 250, TAP_MS = 500, MOVE_PX = 24, IDLE_S = 60, WARN_S = 10, BLOCKS = 10;
  const MINUTE_CHOICES = [5, 10, 15, 30, 60];
  const SCENE_NAMES = { battlement: 'Battlement', camp: 'Camp', house: 'House', yard: 'Training yard', cellar: 'Cellar', smithy: 'Smithy', court: 'Court', tavern: 'Tavern' };
  /* Each condition by a plain name, after the headline the page shows for it. */
  const CONDITION_NAMES = { attack: 'Under attack', wan_down: 'WAN down', container_unhealthy: 'Unwell', disk_full: 'Disk full', backup_overdue: 'Backup overdue',
    pi_silent: 'Pi silent', cpu_hot: 'Under strain', ssh_session: 'At court', updating: 'Updating', streaming: 'Now showing', night: 'Night watch' };
  /* The gear rows under the colours, grouped as Armour, in the order the screen shows them. */
  const ARMOUR = [['shield', 'Shield'], ['helmet', 'Helmet'], ['plume_style', 'Plume style'], ['body', 'Body'], ['shoulders', 'Shoulders'], ['arms', 'Arms'],
    ['hands', 'Hands'], ['legs', 'Legs'], ['feet', 'Feet'], ['back', 'Back']];
  const SETS = { skin: 'skin', hair: 'hair', tabard: 'tabard', plume: 'plume', monarch_skin: 'skin', monarch_hair: 'hair', monarch_robe: 'tabard' };
  const HEADLINES = [['small', 'Small', 20], ['medium', 'Medium', 27], ['large', 'Large', 36]];
  /* The pets and their coats by name, as the code's cat gives them (cat.js). */
  const PET_NAMES = { cat: 'Mouser cat' }, COAT_NAMES = { calico: 'Calico', ginger: 'Ginger tabby' };
  /* The line under the title on the pages that save: where choices are kept. */
  const SCOPE = { server: 'Saved on the Knightwatcher server, for every display.', local: 'Kept in this browser only: no Knightwatcher server.' };

  /* ---- The worlds on the screen ----------------------------------------------------------------
     What the World page, its device rows and the status page's world entries show, worked out
     apart from the drawing so that the tests can read it (KW.settings.screen). labels are the
     words in use's labels (KW.world.words.labels), or null for the screen's own. */
  /* The kinds of device as the device rows name them. */
  const DEVICE_KINDS = [['pi', 'Pi'], ['camera', 'Camera'], ['machine', 'Host'], ['vm', 'VM'], ['box', 'Other']];
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const lowerFirst = s => s.charAt(0).toLowerCase() + s.slice(1);
  const upperFirst = s => s.charAt(0).toUpperCase() + s.slice(1);
  const listed = a => (a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1]);
  /* A label of the world's words, or own. */
  const labelOf = (labels, k, own) => (isObj(labels) && typeof labels[k] === 'string' && labels[k] ? labels[k] : own);
  /* The level a part came from; for a table, the highest of its keys'. */
  function fromOf(r, sec, k) {
    const f = r.from[sec][k];
    if (!isObj(f)) return f;
    const ls = Object.values(f);
    return LEVELS.find(l => ls.includes(l)) || (ls.includes('world') ? 'world' : 'built-in');
  }
  /* The slot each key that chooses an item fills, the weapon's main among them, and what is drawn
     there: the item items names for the slot, over the key's own choice. */
  const slotOf = k => (k === 'weapon' ? 'main' : has(ITEMS, k) ? ITEMS[k][0] : null);
  function drawnValue(look, k) {
    const slot = slotOf(k);
    return slot && isObj(look.items) && typeof look.items[slot] === 'string' ? look.items[slot] : look[k];
  }
  /* The parts the World page compares with the world's own, [section, key]: the look's keys but
     the world, the devices, which have rows of their own, and items, whose slots are compared
     under the keys that choose them; the quiet scenes; and each condition with a scene. */
  function partKeys(r) {
    const out = KEYS.look.filter(k => k !== 'world' && k !== 'devices' && k !== 'items').map(k => ['look', k]);
    out.push(['quiet', 'scenes']);
    for (const c of Object.keys(r.values.scenes)) out.push(['scenes', c]);
    return out;
  }
  /* The parts whose value differs from the world's own (own, as the store's parts() gives it):
     each { sec, k, v, own, from }, an item key by what its slot draws, so another pack's helmet
     shows as the helmet it is. */
  function changedParts(r, own) {
    const out = [];
    for (const [sec, k] of partKeys(r)) {
      const slot = sec === 'look' ? slotOf(k) : null, item = slot && isObj(r.values.look.items) && typeof r.values.look.items[slot] === 'string';
      const v = slot ? drawnValue(r.values.look, k) : r.values[sec][k], w = slot ? drawnValue(own.look, k) : own[sec][k];
      if (v === undefined && sec === 'scenes') continue;
      if (!same(v, w)) out.push({ sec, k, v, own: w, from: item ? r.from.look.items[slot] : fromOf(r, sec, k) });
    }
    return out;
  }
  /* A part's name on the screen. */
  function partLabel(sec, k, labels) {
    if (sec === 'quiet') return k === 'scenes' ? 'Quiet scenes' : 'Each shows for';
    if (sec === 'scenes') return CONDITION_NAMES[k] || k;
    if (sec === 'display') return { headline: 'Headline size', clock: 'Clock', temperature: 'Temperature', server_details: 'Server details', helmet_indoors: 'Helmet indoors', lightning: 'Lightning flash', seasons: 'Seasons' }[k] || (k.indexOf('season_') === 0 ? seasonLabel(k.slice(7)) : k);
    const sub = k.indexOf('.') > 0 ? k.split('.') : null;
    if (sub) return partLabel(sec, sub[0], labels) + ', ' + (sub[0] === 'devices' ? (DEVICE_KINDS.find(d => d[0] === sub[1]) || [0, sub[1]])[1] : sub[1]);
    const patron = labelOf(labels, 'patron', 'The monarch').replace(/^The (.)/, (m, c) => c.toUpperCase());
    const own = { world: 'World', build: 'Build', weapon: 'Weapon', skin: 'Skin tone', hair: 'Hair colour', hair_style: 'Hair style', tabard: 'Tabard', plume: 'Plume',
      monarch: patron, monarch_skin: patron + '\'s skin', monarch_hair: patron + '\'s hair', monarch_robe: patron + '\'s robe', foe: labelOf(labels, 'foe', 'Foe'),
      critter: labelOf(labels, 'critter', 'Pest'), props: 'Devices', overlay: 'Overlay', words: 'Words', items: 'Items', devices: 'Devices by kind' };
    const pet = labelOf(labels, 'pet', 'The pet').replace(/^The (.)/, (m, c) => c.toUpperCase());
    own.pet = pet; own.pet_coat = pet + '\'s coat';
    for (const [a, b] of ARMOUR) own[a] = b;
    return own[k] || k;
  }
  /* A part's value in words, from the base pack's names and what the page has loaded (cat, as the
     store's catalogue() gives it). */
  function valueName(sec, k, v, pack, cat) {
    const name = n => (typeof n === 'string' && n ? n.charAt(0).toUpperCase() + n.slice(1) : String(n));
    // a part of another pack by its long name: its own name, as the catalogue gives it
    const title = x => (isLong(x) && isObj(cat) && isObj(cat.titles) && typeof cat.titles[x] === 'string' ? cat.titles[x] : null);
    // the quiet scenes in a sentence: the first's name as it is, the rest's in lower case
    if (sec === 'quiet') return k === 'minutes' ? v + ' minutes' : same(v, SCENES) ? 'All five' : listed(v.map((x, i) => { const n = SCENE_NAMES[x] || title(x) || x; return i ? lowerFirst(n) : n; }));
    if (sec === 'scenes') return SCENE_NAMES[v] || title(v) || v;
    if (v === null) return 'As drawn';
    if (typeof v === 'string' && k !== 'world' && k !== 'props' && title(v)) return title(v);
    if (k === 'build') return isObj(pack) ? buildName(pack, v) : 'Build ' + v.toUpperCase();
    if (k === 'weapon') return WEAPON_CHIPS[v] ? WEAPON_CHIPS[v][0] : v;
    if (k === 'monarch') return /^[abc]$/.test(v) ? 'Monarch ' + v.toUpperCase() : v;
    if (k === 'pet') return has(PET_NAMES, v) ? PET_NAMES[v] : v;
    if (k === 'pet_coat') {
      if (has(COAT_NAMES, v)) return COAT_NAMES[v];
      // a coat of another pack's pet, by the pet's coats in the catalogue
      const pet = isObj(cat) && isObj(cat.coats) ? Object.keys(cat.coats).find(n => isObj(cat.coats[n]) && typeof cat.coats[n][v] === 'string') : null;
      return pet ? cat.coats[pet][v] : name(v);
    }
    if (k === 'world') return isObj(cat) && isObj(cat.worlds[v]) ? cat.worlds[v].name : v;
    if (k === 'props') return isObj(cat) && isObj(cat.sets[v]) ? cat.sets[v].name : v;
    if (k === 'items') return Object.keys(v).length ? listed(Object.keys(v).map(s => v[s])) : 'Nothing named';
    if (k === 'devices') return Object.keys(v).length ? listed(Object.keys(v).map(s => s + ' ' + v[s])) : 'All from the devices';
    if (SETS[k]) { const s = isObj(pack) && pack.swatches[SETS[k]] && pack.swatches[SETS[k]][v]; return s ? s.name : v; }
    if (v === 'none') return 'Nothing';
    if (ITEMS[k]) { const it = isObj(pack) && pack.items[itemId(k, v)]; return it ? it.name : v; }
    return name(v);
  }
  const partWords = (d, pack, cat, labels) => (d.sec === 'scenes' ? lowerFirst(partLabel(d.sec, d.k, labels)) + ' in the ' + lowerFirst(valueName(d.sec, d.k, d.v, pack, cat))
    : 'the ' + lowerFirst(partLabel(d.sec, d.k, labels)) + ' (' + lowerFirst(valueName(d.sec, d.k, d.v, pack, cat)) + ')');
  /* The line under the world's row once a world is chosen: name the world chosen; cleared, what
     this display had chosen, each { sec, k, v }; under, what config.toml sets that now gives way,
     each { sec, k, v }; shared, whether the choice is for every display. */
  function chosenLine(name, cleared, under, shared, pack, cat, labels) {
    let line = name + ' chosen' + (shared ? ' for every display' : '') + ': every part is now the world\'s.';
    if (cleared.length) line += ' Cleared what was chosen here: ' + listed(cleared.map(d => partWords(d, pack, cat, labels))) + '.';
    if (under.length) line += ' ' + listed(under.map(d => partWords(d, pack, cat, labels))).replace(/^the/, 'The') + ' from config.toml ' + (under.length === 1 ? 'gives' : 'give') + ' way to it.';
    if (!cleared.length && !under.length) line += ' Nothing had been changed from it.';
    return line + ' A part changed after this is kept over the world.';
  }
  /* The device rows, or null while fewer than two prop sets are loaded: { world, rows }, world the
     prop set the world in use brings (its props), and a row for each kind, { kind, label, cur,
     from, choices }, cur the set the kind is drawn from, from where that choice was made ('world'
     or 'built-in' when nothing chose it), and choices each set that draws the kind, { id, name },
     the world's first. */
  function deviceRows(cat, r) {
    const sets = isObj(cat) && isObj(cat.sets) ? cat.sets : {}, ids = Object.keys(sets);
    if (ids.length < 2) return null;
    const world = r.values.look.props, by = r.values.look.devices || {}, from = isObj(r.from.look.devices) ? r.from.look.devices : {};
    const short = id => sets[id].name.replace(/ devices$/i, '');
    return { world, rows: DEVICE_KINDS.map(([kind, label]) => ({ kind, label, cur: typeof by[kind] === 'string' ? by[kind] : world, from: from[kind] || fromOf(r, 'look', 'props'),
      choices: ids.filter(id => sets[id].kinds.includes(kind)).sort((a, b) => (b === world) - (a === world)).map(id => ({ id, name: short(id) + (id === world ? ', the world\'s' : '') })) })) };
  }
  /* The devices table to save once set is chosen for kind on its row: the table the levels give,
     with that kind's choice; the world's set leaves the kind out where this display chose it, so
     that it follows the world again. Returns the table, which may be empty. */
  function devicesAfter(r, kind, set) {
    const next = Object.assign({}, r.values.look.devices || {}), from = isObj(r.from.look.devices) ? r.from.look.devices[kind] : undefined;
    if (set === r.values.look.props && (from === undefined || from === 'saved' || from === 'world')) delete next[kind];
    else next[kind] = set;
    return next;
  }
  const ASKS = { hook: 'The page\'s address', saved: 'This screen', shared: 'The saved settings', defaults: 'config.toml' };
  /* Every fallback, with its reason, for the status page: [what, why]. r is what the store gives
     (its ignored and faults), w KW.world (its status, props, cast, devices), kn KW.knight.status. */
  function fallbackLines(r, w, kn, pack, cat, labels) {
    const out = [], W = isObj(w) ? w : {};
    const show2 = v => (typeof v === 'string' ? '"' + v.slice(0, 48) + '"' : Array.isArray(v) ? listed(v.map(show2)) : isObj(v) ? 'a table' : String(v));
    for (const f of Array.isArray(r.ignored) ? r.ignored : []) {
      const what = f.key === null ? f.section : partLabel(f.section, f.key, labels), asks = ASKS[f.where] || f.where;
      if (f.section === 'scenes' && f.why === 'that scene cannot act it' && has(r.values.scenes, f.key)) {
        const now = r.values.scenes[f.key], whose = r.from.scenes[f.key] === 'world' || r.from.scenes[f.key] === 'built-in' ? ', the world\'s own' : '';
        const sn = x => lowerFirst(valueName('scenes', f.key, x, pack, cat)) + (isLong(x) ? ' of ' + x.slice(0, x.indexOf('/')) : '');
        out.push([what, ': ' + asks + ' asks for the ' + sn(f.value) + ', which cannot act it. Shown in the ' + sn(now) + whose + '.']);
      } else out.push([what, ': ' + asks + ' asks for ' + show2(f.value) + ', which is ignored: ' + f.why + '.']);
    }
    for (const f of Array.isArray(r.faults) ? r.faults : []) {
      const [sec, k] = f.part.split('.');
      out.push([partLabel(sec, k, labels), ': the world names ' + show2(f.value) + ', which is ' + (f.why === 'not loaded' ? 'not loaded' : 'not used: ' + f.why) + ', so the ' + lowerFirst(valueName('look', 'world', 'medieval', pack, cat)) + ' world\'s is shown.']);
    }
    const st = W.status || {};
    // a part that threw while drawing says so in a sentence of its own, "The scene camp threw while
    // drawing: ..."; a compile fault's reason is the path the compiler names, as it is. A scene's
    // fault says what is lost by its step: a sky that threw leaves the scene without its sky, and a
    // decoration, a creature's stage, the tally or the lectern that threw leaves the scene without it;
    // the rest send the scene to the code's.
    const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
    const why = f => (f.step === 'draw' ? cap(f.reason) : f.reason);
    const lost = { sky: ': drawn without its sky. ', decor: ': drawn without a decoration. ', stage: ': plays no creature for a condition. ',
      tally: ': drawn without its tally. ', lectern: ': drawn without its lectern. ' };
    // a scene with no code copy, such as one that is bought (format 1.11), is left out rather than
    // drawn from code: it is then in no entry of KW.scenes (world.js, Where the scenes are drawn from)
    const leftOut = f => isObj(KW.scenes) && !has(KW.scenes, f.scene);
    for (const f of st.faults || []) out.push([SCENE_NAMES[f.scene] || f.scene, has(lost, f.step) ? lost[f.step] + cap(f.reason) : (leftOut(f) ? ': left out. ' : ': drawn from code. ') + why(f)]);
    for (const f of (W.props || {}).faults || []) out.push([f.kind, ': drawn from code. ' + why(f)]);
    for (const f of (W.devices || {}).faults || []) out.push([f.kind, ': the base world\'s drawing, not ' + f.set + '\'s: ' + f.reason + '.']);
    for (const f of (W.cast || {}).faults || []) out.push([f.member, ': drawn from code. ' + why(f)]);
    for (const f of (W.words || {}).faults || []) out.push([f.set, ': the collector\'s words are shown. ' + why(f)]);
    for (const f of (W.overlay || {}).faults || []) out.push([f.overlay, ': display.css\'s colours are shown. ' + f.reason]);
    // a part of another world that could not be compiled, or threw while drawing
    for (const f of (W.others || {}).faults || []) out.push([f.part, ': not drawn, so the base world\'s is used. ' + why(f)]);
    if (st.refused) out.push([st.refused.id, ': refused at the ' + st.refused.step + ' step, so every scene, device and member of the cast is drawn from code.']);
    for (const f of (isObj(kn) && Array.isArray(kn.fallbacks) ? kn.fallbacks : [])) {
      if (f.reason === 'not set' || f.wanted === null) continue;
      out.push([f.key, ': ' + show2(f.wanted) + ' is not drawn (' + f.reason + '), so ' + (f.used ? f.used : 'nothing') + ' is.']);
    }
    return out;
  }

  /* ---- Parts from every loaded world -----------------------------------------------------------
     The part pages (the knight, the monarch, the cast, the scenes and the quiet scenes) and the admin
     page's household look list every loaded world's parts, the world in use's first and each other
     world's after its name. What they list is worked out here, apart from the drawing, as rows:
     { key, sec, k, label, groups, cur, curName, own, ownName, changed, warn }. groups is each world's
     choices, [{ world, name, choices }], the world in use's first; a choice is { id, name, chip,
     sub, kind, set, off, offNote }, kind saying how it is drawn ('swatch' with the user's set it
     comes from, 'text', 'wide', 'pic' for a patron, 'pet', 'foe', 'critter', 'scene'). cur is what
     is drawn, own the world in use's own (own as the store's parts() gives it), and changed whether
     they differ; warn is the line said in amber when the part cannot be used where it is chosen, or
     ''. cat is what the page has loaded (the store's catalogue()). */
  /* The world a part comes from: the world of the pack another pack's part is named in, or the
     base world for a short name and for kw.base's and kw.medieval's parts; a pack with parts and
     no world of its own stands for itself. */
  function worldOfValue(v, cat) {
    if (!isLong(v)) return BASE_WORLD;
    const p = v.slice(0, v.indexOf('/')), W = isObj(cat) && isObj(cat.worlds) ? cat.worlds : {};
    if (p === 'kw.base' || p === 'kw.medieval') return BASE_WORLD;
    return Object.keys(W).find(id => id !== BASE_WORLD && W[id].pack === p) || p;
  }
  const worldTitle = (id, cat) => (isObj(cat) && isObj(cat.worlds) && isObj(cat.worlds[id]) ? cat.worlds[id].name : id === BASE_WORLD ? 'Medieval' : id);
  /* The roles' labels as the screen shows them: the words in use's own while the part in that
     role comes from the words' world, and the plain name of the role otherwise, so that another
     world's patron is never called the monarch. */
  const PLAIN = { patron: 'The patron', pet: 'The pet', foe: 'Foe', critter: 'Pest' }, ROLE_KEYS = { patron: 'monarch', pet: 'pet', foe: 'foe', critter: 'critter' };
  function roleLabels(labels, look, cat) {
    const out = Object.assign({}, isObj(labels) ? labels : {}), words = worldOfValue(look.words, cat);
    for (const role of Object.keys(PLAIN)) if (worldOfValue(look[ROLE_KEYS[role]], cat) !== words) out[role] = PLAIN[role];
    return out;
  }
  /* Choices grouped by world, the world in use's first, then the base world's, then the rest in
     the catalogue's order; a world with no choice is left out. */
  function grouped(choices, cat, cur) {
    const by = new Map(), order = [cur, BASE_WORLD].concat(Object.keys(isObj(cat) && isObj(cat.worlds) ? cat.worlds : {}));
    for (const c of choices) { const w = c.id === null ? BASE_WORLD : worldOfValue(c.id, cat); if (!by.has(w)) by.set(w, []); by.get(w).push(c); }
    for (const w of by.keys()) if (!order.includes(w)) order.push(w);
    return order.filter((w, i) => order.indexOf(w) === i && by.has(w)).map(w => ({ world: w, name: worldTitle(w, cat), choices: by.get(w) }));
  }
  /* One row: its groups, what is drawn and the world's own, and whether they differ. */
  function partRow(o, cat, r, pack) {
    const cur = o.cur, own = o.own, nm = v => (o.nameOf ? o.nameOf(v) : valueName(o.sec, o.k, v, pack, cat));
    const choices = o.warn ? o.choices.map(c => Object.assign({}, c, { off: true, offNote: o.warn })) : o.choices;
    return { key: o.key, sec: o.sec, k: o.k, label: o.label, groups: grouped(choices, cat, r.values.look.world), cur, curName: nm(cur),
      own, ownName: own === undefined ? '' : nm(own), changed: own !== undefined && !same(cur, own), warn: o.warn || '' };
  }
  /* The line under a row whose part differs from the world in use's own. */
  const changedLine = (row, r, cat) => 'Changed from the ' + worldTitle(r.values.look.world, cat) + ' world\'s own: ' + lowerFirst(row.ownName) + '.';
  const titleOf = (cat, id) => (isObj(cat) && isObj(cat.titles) && typeof cat.titles[id] === 'string' ? cat.titles[id] : id);
  const listOf = (o, f) => Object.keys(isObj(o) ? o : {}).filter(f || (() => true));
  /* The knight page's rows: the build, the weapon, the swatches, the hair style and the armour,
     each with every loaded pack's choices. kn is KW.knight.status: a build of another pack the
     knight could not draw (its pack refused, or a part of it failing) is greyed "Coming". */
  function knightRows(r, own, pack, cat, kn) {
    const v = r.values.look, C = isObj(cat) ? cat : {}, grey = greyed(v, pack, C), out = [];
    const fell = isObj(kn) && Array.isArray(kn.fallbacks) ? kn.fallbacks.filter(f => f.reason !== 'not set').map(f => f.wanted) : [];
    const builds = (pack ? buildChoices(pack, v.build) : ONE_OF.look.build.map(id => ({ id, chip: 'BUILD ' + id.toUpperCase(), kind: 'wide' }))).concat(listOf(C.builds).map(id => {
      const name = titleOf(C, id), off = fell.includes(id);
      return off ? { id, chip: name.toUpperCase(), name: 'Coming', kind: 'wide', off: true, offNote: name + ' is not drawn yet.' + (v.build ? ' The knight stays as ' + valueName('look', 'build', v.build, pack, C) + '.' : '') }
        : { id, chip: name.toUpperCase(), kind: 'wide' };
    }));
    const others = (slot, k) => listOf(C.items, id => C.items[id] === slot && !id.startsWith('kw.base/')).map(id => {
      const g = isObj(C.gear) && isObj(C.gear[id]) ? C.gear[id].grip : null;
      return { id, chip: titleOf(C, id), name: k === 'weapon' ? (g === 'one' ? 'One hand' : 'Two hands') : undefined, kind: 'text' };
    });
    // with no base pack (a deployed copy whose pack is unsigned) the base world's values by name,
    // as the admin page lists them while the knight is drawn from code
    const byName = k => ONE_OF.look[k].map(id => (k === 'weapon' ? { id, chip: WEAPON_CHIPS[id][0], name: WEAPON_CHIPS[id][1], kind: 'text' } : { id, chip: id.charAt(0).toUpperCase() + id.slice(1), kind: 'text' }));
    const sw = k => (pack ? ONE_OF.look[k].filter(id => pack.swatches[SETS[k]] && pack.swatches[SETS[k]][id]).map(id => ({ id, name: pack.swatches[SETS[k]][id].name, set: SETS[k], kind: 'swatch' })) : byName(k))
      .concat(listOf(C.swatches && C.swatches[SETS[k]]).map(id => ({ id, name: C.swatches[SETS[k]][id], set: SETS[k], kind: 'swatch' })));
    const add = (k, label, choices, warn) => out.push(partRow({ key: k, sec: 'look', k, label, choices, cur: drawnValue(v, k), own: drawnValue(own.look, k), warn: warn || '' }, C, r, pack));
    add('build', 'Build', builds);
    add('weapon', 'Weapon', (pack ? itemChoices(pack, 'weapon').map(c => ({ id: c.id, chip: c.name, name: c.sub, kind: 'text' })) : byName('weapon')).concat(others('main', 'weapon')));
    add('skin', 'Skin tone', sw('skin'));
    add('hair', 'Hair colour', sw('hair'));
    add('hair_style', 'Hair style', (pack ? itemChoices(pack, 'hair_style').map(c => ({ id: c.id, chip: c.name, kind: 'text' })) : byName('hair_style')).concat(others('hair')));
    add('tabard', 'Tabard', sw('tabard'));
    add('plume', 'Plume', sw('plume'), grey.plume);
    out.push({ intro: 'Armour: each piece from its world\'s pack, worn on every build.' });
    for (const [k, label] of ARMOUR) add(k, label, (pack ? itemChoices(pack, k).map(c => ({ id: c.id, chip: c.name, kind: 'text' })) : byName(k)).concat(others(slotOf(k))), grey[k]);
    return out;
  }
  /* The monarch's page's rows: every loaded world's patrons, and the patron's skin, hair and robe
     from every loaded pack's swatches, "As drawn" first. A patron that binds a set draws it in the
     colours chosen; one that does not is drawn in its own, and that row is greyed. */
  function patronRows(r, own, pack, cat, labels) {
    const v = r.values.look, C = isObj(cat) ? cat : {}, L = roleLabels(labels, v, C), out = [];
    const pats = ONE_OF.look.monarch.map(id => ({ id, name: 'Monarch ' + id.toUpperCase(), kind: 'pic' }))
      .concat(listOf(C.names && C.names.monarch, n => isLong(n) && C.names.monarch[n] === n).map(id => ({ id, name: titleOf(C, id), kind: 'pic' })));
    out.push(partRow({ key: 'monarch', sec: 'look', k: 'monarch', label: partLabel('look', 'monarch', L), choices: pats, cur: v.monarch, own: own.look.monarch }, C, r, pack));
    const binds = isLong(v.monarch) && isObj(C.binds) && Array.isArray(C.binds[v.monarch]) ? C.binds[v.monarch] : ['skin', 'hair', 'robe'];
    const own0 = 'The ' + lowerFirst(valueName('look', 'monarch', v.monarch, pack, C)) + ' is drawn in its own colours, so none is chosen for it.';
    const sw = (k, asDrawn) => (asDrawn ? [{ id: null, name: 'As drawn', kind: 'swatch', set: SETS[k], drawn: true }] : [])
      .concat(pack ? ONE_OF.look[k].filter(id => pack.swatches[SETS[k]] && pack.swatches[SETS[k]][id]).map(id => ({ id, name: pack.swatches[SETS[k]][id].name, set: SETS[k], kind: 'swatch' }))
        : ONE_OF.look[k].map(id => ({ id, chip: id.charAt(0).toUpperCase() + id.slice(1), kind: 'text' })))
      .concat(listOf(C.swatches && C.swatches[SETS[k]]).map(id => ({ id, name: C.swatches[SETS[k]][id], set: SETS[k], kind: 'swatch' })));
    for (const [k, label, bind, asDrawn] of [['monarch_skin', 'Skin tone', 'skin', false], ['monarch_hair', 'Hair colour', 'hair', true], ['monarch_robe', 'Robe', 'robe', true]])
      out.push(partRow({ key: k, sec: 'look', k, label, choices: sw(k, asDrawn), cur: v[k], own: own.look[k], warn: binds.includes(bind) ? '' : own0 }, C, r, pack));
    return out;
  }
  /* Whether a scene hosts a foe: the base world's by its hosts (worldOf's hosts), another world's
     by its own in scenes; a scene the page does not know is taken to. */
  function hostsFoe(W, s) {
    if (isLong(s) && isObj(W.scenes) && isObj(W.scenes[s]) && Array.isArray(W.scenes[s].hosts)) return W.scenes[s].hosts.includes('foe');
    if (isObj(W.hosts) && Array.isArray(W.hosts[s])) return W.hosts[s].includes('foe');
    return true;
  }
  /* The scene the knight acts an attack in: the one a level chose, or the world's own. */
  const attackScene = r => (r.values.scenes && typeof r.values.scenes.attack === 'string' ? r.values.scenes.attack : r.world && r.world.homes ? r.world.homes.attack : null);
  /* The amber line for a foe that cannot come where attacks play, or ''. */
  function noFoeLine(r, cat, pack) {
    const at = attackScene(r);
    if (!at || hostsFoe(worldOf(cat), at)) return '';
    return 'Attacks play in the ' + lowerFirst(valueName('scenes', 'attack', at, pack, cat)) + ', which has no room for a foe, so none comes there and the caption shows alone. The Scenes page chooses where attacks play.';
  }
  /* The cast page's rows: the pet and the pet's coats, the foe and the pest, each with every loaded
     world's members. The coats are the pet in use's, and the coat row has no world of its own. */
  function castRows(r, own, pack, cat, labels) {
    const v = r.values.look, C = isObj(cat) ? cat : {}, L = roleLabels(labels, v, C), out = [];
    const members = (kind, base, nameOf, k) => base.map(id => ({ id, name: nameOf(id), kind: k }))
      .concat(listOf(C.names && C.names[kind], n => isLong(n) && C.names[kind][n] === n).map(id => ({ id, name: titleOf(C, id), kind: k })));
    const role = k => partLabel('look', k, L);
    out.push(partRow({ key: 'pet', sec: 'look', k: 'pet', label: role('pet'), choices: members('pet', ONE_OF.look.pet, id => PET_NAMES[id] || id, 'pet'), cur: v.pet, own: own.look.pet }, C, r, pack));
    const coats = isLong(v.pet) ? listOf(C.coats && C.coats[v.pet]).map(id => ({ id, name: C.coats[v.pet][id], kind: 'pet' })) : ONE_OF.look.pet_coat.map(id => ({ id, name: COAT_NAMES[id] || id, kind: 'pet' }));
    const coat = partRow({ key: 'pet_coat', sec: 'look', k: 'pet_coat', label: 'Coat', choices: coats, cur: v.pet_coat }, C, r, pack);
    coat.groups = [{ world: null, name: '', choices: coats }];
    out.push(coat);
    out.push(partRow({ key: 'foe', sec: 'look', k: 'foe', label: role('foe'), choices: members('foe', ONE_OF.look.foe, id => (id === 'goblin' ? 'Goblin' : id), 'foe'), cur: v.foe, own: own.look.foe }, C, r, pack));
    out[out.length - 1].warn = noFoeLine(r, C, pack);
    out.push(partRow({ key: 'critter', sec: 'look', k: 'critter', label: role('critter'), choices: members('critter', ONE_OF.look.critter, id => (id === 'fly' ? 'Fly' : id), 'critter'), cur: v.critter, own: own.look.critter }, C, r, pack));
    return out;
  }
  /* The scenes page's rows: for each condition any loaded world offers a choice of scene for, every
     world's scenes that can act it. dflt is the scene each falls back to (the store's fallback()).
     A scene a level asked for that cannot act it is named in amber, with the scene shown instead,
     and so is an attack's scene with no room for a foe. */
  function sceneRows(r, own, offer, dflt, pack, cat) {
    const C = isObj(cat) ? cat : {}, out = [];
    for (const c of Object.keys(offer)) {
      const cur = typeof r.values.scenes[c] === 'string' ? r.values.scenes[c] : r.world.homes[c], mine = typeof own.scenes[c] === 'string' ? own.scenes[c] : own.homes[c];
      const warn = [], ig = (r.ignored || []).find(f => f.section === 'scenes' && f.key === c);
      const sn = x => lowerFirst(valueName('scenes', c, x, pack, C)) + (isLong(x) ? ', from ' + worldTitle(worldOfValue(x, C), C) + ',' : '');
      if (ig) warn.push((ASKS[ig.where] || ig.where) + ' asks for the ' + sn(ig.value).replace(/,$/, '') + (ig.why === 'that scene cannot act it' ? ', which cannot act it' : ', which is ignored: ' + ig.why) + '. Shown in the ' + lowerFirst(valueName('scenes', c, cur, pack, C)) + '.');
      if (worldOf(C).shut.includes(cur)) warn.push('The ' + lowerFirst(valueName('scenes', c, cur, pack, C)) + ' is not open, so this plays in the ' + lowerFirst(valueName('scenes', c, r.world.homes[c], pack, C)) + ' until it is.');
      if (c === 'attack' && !hostsFoe(worldOf(C), cur)) warn.push('The ' + lowerFirst(valueName('scenes', c, cur, pack, C)) + ' has no room for a foe, so none comes and the caption shows alone.');
      const row = partRow({ key: 'scene:' + c, sec: 'scenes', k: c, label: CONDITION_NAMES[c] || c,
        choices: offer[c].map(k => ({ id: k, name: valueName('scenes', c, k, pack, C), sub: k === dflt[c] ? 'Default' : '', kind: 'scene' })), cur, own: mine }, C, r, pack);
      row.warn = warn.join(' ');
      out.push(row);
    }
    return out;
  }
  /* The quiet scenes of every loaded world, grouped by world, the world in use's first: [{ world,
     name, scenes }]. */
  function quietGroups(r, cat) {
    const C = isObj(cat) ? cat : {}, W = worldOf(C), base = SCENES.slice();
    const more = listOf(W.scenes, n => W.names.scene[n] === n && W.scenes[n].quiet);
    return grouped(base.concat(more).map(id => ({ id })), C, r.values.look.world).map(g => ({ world: g.world, name: g.name, scenes: g.choices.map(c => c.id) }));
  }

  /* ---- The Decorate page's working ---------------------------------------------------------------
     A world's decorations, w: { free, layout, knight, fits }. free is the long names the world owns,
     in its order, what the realm has bought included; layout is where the world itself puts them,
     { <scene>: { <place>: <long name> } }, each scene as KW.scenes names it; knight is where the
     knight has put what it bought, in the same form, or left out for nothing; fits(d, scene, place)
     says whether the decoration d may go in the place, and with no fits every place takes every
     item. An entry is the world's entry of the keep, { placed, away }, or null.

     With trophies (format 1.9), free lists the trophies earned too, isTrophy(d) says which of it they
     are, and trophies(entry) gives those that hang by themselves with the entry, { <scene>: { <place>:
     <long name> } } (KW.world.trophiesHung). A trophy place takes trophies alone and a trophy no other
     place, so the two kinds never touch. */
  const DECOR_ORDER = ['battlement', 'camp', 'house', 'yard', 'cellar', 'smithy', 'court', 'tavern'];
  /* What stands in each place with the entry over the world's layout, as KW.world.useKeep works it
     out: { <scene>: { <place>: <long name> } }. The entry's placements first, each decoration once
     and only one the world owns and the place takes; then the knight's, but for a decoration the
     owner placed or put away, or a place the owner took; then the trophies that hang by themselves;
     then the layout's, in each place still empty, but for a decoration placed already or put away. */
  function decorLayout(entry, w) {
    const W = isObj(w) ? w : {}, owned = new Set(Array.isArray(W.free) ? W.free : []), fits = typeof W.fits === 'function' ? W.fits : () => true;
    const L = isObj(W.layout) ? W.layout : {}, K = isObj(W.knight) ? W.knight : {}, e = isObj(entry) ? entry : {}, mine = isObj(e.placed) ? e.placed : {};
    const out = {}, used = new Set(), away = new Set(Array.isArray(e.away) ? e.away : []);
    const ok = (s, p, d) => owned.has(d) && !used.has(d) && fits(d, s, p);
    const put = (s, p, d) => { (out[s] = out[s] || {})[p] = d; used.add(d); };
    for (const s of Object.keys(mine)) for (const p of Object.keys(isObj(mine[s]) ? mine[s] : {})) if (ok(s, p, mine[s][p])) put(s, p, mine[s][p]);
    for (const s of Object.keys(K)) for (const p of Object.keys(isObj(K[s]) ? K[s] : {})) {
      const d = K[s][p];
      if (!(out[s] && has(out[s], p)) && !away.has(d) && ok(s, p, d)) put(s, p, d);
    }
    const T = typeof W.trophies === 'function' ? W.trophies({ placed: JSON.parse(JSON.stringify(out)), away: Array.from(away) }) : {};
    for (const s of Object.keys(T)) for (const p of Object.keys(T[s])) if (!(out[s] && has(out[s], p)) && ok(s, p, T[s][p])) put(s, p, T[s][p]);
    for (const s of Object.keys(L)) for (const p of Object.keys(isObj(L[s]) ? L[s] : {})) {
      const d = L[s][p];
      if (!(out[s] && has(out[s], p)) && !away.has(d) && ok(s, p, d)) put(s, p, d);
    }
    return out;
  }
  /* Where the layout puts d: [scene, place], or null when it is in the stores. */
  function decorWhere(lay, d) {
    for (const s of Object.keys(lay)) for (const p of Object.keys(lay[s])) if (lay[s][p] === d) return [s, p];
    return null;
  }
  /* The stores: what the world owns that the layout puts nowhere, in free's order. */
  const decorStores = (lay, w) => (isObj(w) && Array.isArray(w.free) ? w.free : []).filter(d => !decorWhere(lay, d));
  /* The entry after one change, op: { place: [scene, place, d] }, d put up in the place, from the
     stores. The page writes what the owner sees, so nothing comes out of the stores by itself: an
     item of the world's layout or the knight's placements goes into away when it goes to the
     stores, and so does any the change would bring out of them by freeing its place; an item put
     up leaves away. Returns the
     new entry, { placed, away }, away in order. An entry with both empty is a real entry: it holds
     the world's layout back (docs/display.md, the settings screen's Decorate).

     A trophy changes places by { swap: [scene, place, d] }: d goes up in the place, and what hung
     there to the place d came from, or to the stores when d came from them. One put away goes into
     away, whoever hung it, so that it does not hang itself again, and { earned: true } puts every
     trophy back as it was earned and changes nothing else; the entry is then null when nothing of the
     owner's is left (trophyOp). */
  function decorate(entry, op, w) {
    if (isObj(op) && (Array.isArray(op.swap) || op.earned === true || (typeof op.away === 'string' && isTrophyOf(w)(op.away)))) return trophyOp(entry, op, w);
    const W = isObj(w) ? w : {}, L = isObj(W.layout) ? W.layout : {}, free = Array.isArray(W.free) ? W.free : [];
    const e = isObj(entry) ? entry : {}, before = decorLayout(entry, W);
    const keep = { placed: isObj(e.placed) ? JSON.parse(JSON.stringify(e.placed)) : {}, away: Array.isArray(e.away) ? e.away.slice() : [] };
    const K = isObj(W.knight) ? W.knight : {}, inOf = M => d => Object.keys(M).some(s => isObj(M[s]) && Object.keys(M[s]).some(p => M[s][p] === d));
    const byLayout = d => inOf(L)(d) || inOf(K)(d);
    const mine = d => Object.keys(keep.placed).some(s => Object.keys(keep.placed[s]).some(p => keep.placed[s][p] === d));
    const unplace = d => { for (const s of Object.keys(keep.placed)) for (const p of Object.keys(keep.placed[s])) if (keep.placed[s][p] === d) delete keep.placed[s][p]; };
    if (isObj(op) && Array.isArray(op.place) && op.place.length === 3) {
      const [s, p, d] = op.place, was = before[s] ? before[s][p] : undefined;
      unplace(d);
      keep.away = keep.away.filter(n => n !== d);
      if (was && was !== d) { unplace(was); if (byLayout(was)) keep.away.push(was); }
      (keep.placed[s] = keep.placed[s] || {})[p] = d;
    } else if (isObj(op) && typeof op.away === 'string') {
      unplace(op.away);
      if (byLayout(op.away)) keep.away.push(op.away);
    }
    for (;;) {
      const after = decorLayout(keep, W), back = free.filter(d => decorWhere(after, d) && !decorWhere(before, d) && !mine(d) && !keep.away.includes(d));
      if (!back.length) break;
      keep.away.push(...back);
    }
    for (const s of Object.keys(keep.placed)) if (!Object.keys(keep.placed[s]).length) delete keep.placed[s];
    keep.away = keep.away.filter((d, i) => keep.away.indexOf(d) === i).sort();
    return keep;
  }
  const NO_TROPHY = () => false, isTrophyOf = w => (isObj(w) && typeof w.isTrophy === 'function' ? w.isTrophy : NO_TROPHY);
  /* The part of an entry that is about the trophies, or with of false the rest: { placed, away }. */
  function partOf(entry, w, of) {
    const e = isObj(entry) ? entry : {}, is = isTrophyOf(w), placed = {};
    for (const s of Object.keys(isObj(e.placed) ? e.placed : {})) for (const p of Object.keys(isObj(e.placed[s]) ? e.placed[s] : {})) if (is(e.placed[s][p]) === of) (placed[s] = placed[s] || {})[p] = e.placed[s][p];
    return { placed, away: (Array.isArray(e.away) ? e.away : []).filter(d => is(d) === of) };
  }
  /* Two parts of an entry as one. */
  function joined(a, b) {
    const placed = JSON.parse(JSON.stringify(a.placed));
    for (const s of Object.keys(b.placed)) placed[s] = Object.assign(placed[s] || {}, b.placed[s]);
    return { placed, away: a.away.concat(b.away).filter((d, i, all) => all.indexOf(d) === i).sort() };
  }
  /* One change of the trophies, op (see decorate): what hangs afterwards is what hung before but for
     what the change says, so a trophy that would move into the place set free is named where it
     hangs, and one that would come out of the stores goes into away. */
  function trophyOp(entry, op, w) {
    const rest = partOf(entry, w, false), keep = partOf(entry, w, true);
    if (op.earned) return rest.away.length || Object.keys(rest.placed).length ? rest : null;
    const is = isTrophyOf(w), layout = k => { const all = decorLayout(k, w), out = {}; for (const s of Object.keys(all)) for (const p of Object.keys(all[s])) if (is(all[s][p])) (out[s] = out[s] || {})[p] = all[s][p]; return out; };
    const want = layout(keep), at = x => decorWhere(want, x), d = op.swap ? op.swap[2] : op.away, from = at(d);
    let down = op.swap ? null : d;
    if (from) delete want[from[0]][from[1]];
    if (op.swap) {
      const [s, p] = op.swap, was = isObj(want[s]) ? want[s][p] : undefined;
      if (was && from) want[from[0]][from[1]] = was; else if (was) down = was;
      (want[s] = want[s] || {})[p] = d;
    }
    const unplace = x => { for (const s of Object.keys(keep.placed)) for (const p of Object.keys(keep.placed[s])) if (keep.placed[s][p] === x) delete keep.placed[s][p]; };
    const name = (s, p, x) => { unplace(x); keep.away = keep.away.filter(y => y !== x); (keep.placed[s] = keep.placed[s] || {})[p] = x; };
    const away = x => { unplace(x); if (!keep.away.includes(x)) keep.away.push(x); };
    if (op.swap) name(op.swap[0], op.swap[1], d);
    if (down) away(down);
    // a few rounds settle it; the limit keeps a fault here from holding up the page
    for (let more = true, n = 0; more && n < 50; n++) {
      const now = layout(keep);
      more = false;
      for (const s of Object.keys(now)) for (const p of Object.keys(now[s])) if (!at(now[s][p])) { away(now[s][p]); more = true; }
      for (const s of Object.keys(want)) for (const p of Object.keys(want[s])) if (!isObj(now[s]) || now[s][p] !== want[s][p]) { name(s, p, want[s][p]); more = true; }
    }
    for (const s of Object.keys(keep.placed)) if (!Object.keys(keep.placed[s]).length) delete keep.placed[s];
    return joined(rest, keep);
  }
  /* The entry that puts one scene back to the world's own layout and leaves every other scene as it
     is, and the trophies too, or null when that leaves nothing of the owner's. In the scene stand the
     knight's placements and then the world's, as with no entry, but for an item in use in another
     scene, which stays there; what else was up in the scene goes to the stores. Nothing moves
     elsewhere: an item the change would bring up in another scene goes into away, and one it would
     take from there is placed by name. w.own is the world's layout where w.layout is left empty (the address's dc=). */
  function decorSceneBack(entry, scene, w) {
    if (isTrophyOf(w) !== NO_TROPHY) {
      const mine = partOf(entry, w, true), back = decorSceneBack(partOf(entry, w, false), scene, Object.assign({}, w, { isTrophy: undefined, trophies: undefined, free: (w.free || []).filter(d => !w.isTrophy(d)) }));
      return mine.away.length || Object.keys(mine.placed).length ? joined(back || { placed: {}, away: [] }, mine) : back;
    }
    const W = isObj(w) ? w : {}, owned = new Set(Array.isArray(W.free) ? W.free : []), fits = typeof W.fits === 'function' ? W.fits : () => true;
    const e = isObj(entry) ? entry : {}, want = decorLayout(entry, W), here = {}, up = new Set();
    delete want[scene];
    for (const s of Object.keys(want)) for (const d of Object.values(want[s])) up.add(d);
    for (const M of [W.knight, isObj(W.own) ? W.own : W.layout]) {
      const L = isObj(M) && isObj(M[scene]) ? M[scene] : {};
      for (const p of Object.keys(L)) if (!has(here, p) && owned.has(L[p]) && !up.has(L[p]) && fits(L[p], scene, p)) { here[p] = L[p]; up.add(L[p]); }
    }
    if (Object.keys(here).length) want[scene] = here;
    const keep = { placed: isObj(e.placed) ? JSON.parse(JSON.stringify(e.placed)) : {}, away: (Array.isArray(e.away) ? e.away : []).filter(d => !Object.values(here).includes(d)) };
    delete keep.placed[scene];
    const at = (M, s, p) => (isObj(M[s]) ? M[s][p] : undefined);
    const unplace = d => { for (const s of Object.keys(keep.placed)) for (const p of Object.keys(keep.placed[s])) if (keep.placed[s][p] === d) delete keep.placed[s][p]; };
    // two or three rounds settle it; the limit keeps a fault here from holding up the page
    for (let more = true, n = 0; more && n < 50; n++) {
      const now = decorLayout(keep, W);
      more = false;
      for (const s of Object.keys(now)) for (const p of Object.keys(now[s])) {
        const d = now[s][p];
        if (at(want, s, p) === d) continue;
        const mine = at(keep.placed, s, p) === d;
        unplace(d);
        if (!mine) keep.away.push(d);
        more = true;
      }
      for (const s of Object.keys(want)) for (const p of Object.keys(want[s])) {
        const d = want[s][p];
        if (at(now, s, p) === d) continue;
        unplace(d); keep.away = keep.away.filter(x => x !== d);
        (keep.placed[s] = keep.placed[s] || {})[p] = d;
        more = true;
      }
    }
    for (const s of Object.keys(keep.placed)) if (!Object.keys(keep.placed[s]).length) delete keep.placed[s];
    keep.away = keep.away.filter((d, i) => keep.away.indexOf(d) === i).sort();
    return keep.away.length || Object.keys(keep.placed).length ? keep : null;
  }
  /* The places of a scene this page fills: every one but the trophy places (format 1.9), which take
     what is earned and fill by themselves (KW.world.useKeep), and the lent places (format 1.10), which
     take a season's items alone. */
  const openPlaces = places => (isObj(places) ? Object.fromEntries(Object.entries(places).filter(([, pl]) => pl.kind !== 'trophy' && !pl.lent)) : {});
  /* What a scene has for the item in hand: 'free', a free place takes it; 'full', one would but every
     place is taken; 'taken', one would, but it is taken and the free ones do not take it; 'none', no
     place there takes it. fits(place) says whether a place takes the item. A trophy place counts for
     nothing here. */
  function decorRoom(places, lay, fits) {
    const ids = Object.keys(openPlaces(places)), takes = ids.filter(fits);
    return takes.some(p => !lay[p]) ? 'free' : !takes.length ? 'none' : ids.every(p => lay[p]) ? 'full' : 'taken';
  }
  /* The scenes the Decorate page steps through: those of names that placesOf(scene) gives places
     for, trophy places aside, the base world's in the order battlement, camp, house, yard, cellar, smithy,
     court and tavern (a scene that is bought, while it is open), then any other in the order given. */
  function decorScenes(names, placesOf) {
    const all = Array.isArray(names) ? names : [];
    const order = DECOR_ORDER.filter(s => all.includes(s)).concat(all.filter(s => !DECOR_ORDER.includes(s)));
    return order.filter(s => Object.keys(openPlaces(placesOf(s))).length > 0);
  }
  /* A decor place's box on the grid, [x0, y0, x1, y1]: an item hangs from the middle of a hang
     place's top, and stands on the middle of any other's foot (pack.js, decorOrigin). */
  const placeBox = pl => (KW.pack.hangs(pl.kind) ? [pl.x - pl.w / 2, pl.y, pl.x + pl.w / 2, pl.y + pl.h] : [pl.x - pl.w / 2, pl.y - pl.h, pl.x + pl.w / 2, pl.y]);
  /* A place's button over the scene drawn at s CSS pixels to the grid pixel: at least TOUCH by
     TOUCH about the box's middle, with the box itself, inner, inside it; in CSS pixels. */
  const TOUCH = 48;
  function touchArea(pl, s) {
    const b = placeBox(pl), w = (b[2] - b[0]) * s, h = (b[3] - b[1]) * s, W = Math.max(TOUCH, w), H = Math.max(TOUCH, h);
    return { left: b[0] * s - (W - w) / 2, top: b[1] * s - (H - h) / 2, width: W, height: H, inner: { left: (W - w) / 2, top: (H - h) / 2, width: w, height: h } };
  }
  /* The free place nearest the point g on the grid that takes the item of box [w, h], measured from
     the middle of the item as it would stand there to g; open(place) says whether a place is free
     and takes it. null when none does. */
  function snapPlace(places, box, g, open) {
    let best = null, bd = Infinity;
    for (const p of Object.keys(places)) {
      if (!open(p)) continue;
      const pl = places[p], top = KW.pack.hangs(pl.kind) ? pl.y : pl.y - box[1], d = Math.hypot(pl.x - g[0], top + box[1] / 2 - g[1]);
      if (d < bd) { bd = d; best = p; }
    }
    return best;
  }
  /* The screen's layouts, by the window: settings.css's queries, word for word. PHONE is the phone's,
     one column with the sections above it, and FLAT that of a phone on its side, with the sections
     in a column at the left; SMALL is the small window's, full size the rest. layoutOf gives the
     name of the one that applies, is(query) saying whether the window matches. */
  const LAYOUTS = { small: '(max-width: 1200px), (max-height: 760px)', phone: '(max-width: 780px), (max-height: 450px)', flat: '(max-height: 450px)' };
  const layoutOf = is => ['flat', 'phone', 'small'].find(k => is(LAYOUTS[k])) || 'full';
  /* The tray's tile, its chip and the gap between two, in CSS pixels, as settings.css has them. */
  const TRAY = { full: { tile: 132, chip: 88, gap: 10 }, small: { tile: 116, chip: 64, gap: 8 }, phone: { tile: 106, chip: 64, gap: 6 } };
  /* The tray's tiles a page shows: as many tiles of width tile, gap apart, as avail holds, or with
     more than that, as many as it holds beside the two arrows, each arrow wide. At least one. */
  function trayPer(n, avail, tile, gap, arrow) {
    const per = Math.max(1, Math.floor((avail + gap) / (tile + gap)));
    return n > per ? Math.max(1, Math.floor((avail - 2 * (arrow + gap) + gap) / (tile + gap))) : per;
  }
  /* ---- The Decorate page's words. dec is a compiled decoration ({ name, fits, box }). */
  /* How it goes up: 'hangs', 'stands' or 'hangs or stands'; an item that fits a surface or a floor
     stands, and a trophy hangs. */
  function decorKinds(fits) {
    const f = Array.isArray(fits) ? fits : [], h = f.some(KW.pack.hangs), s = f.includes('floor') || f.includes('surface');
    return h && s ? 'hangs or stands' : h ? 'hangs' : 'stands';
  }
  const sizeWords = (w, h) => w + ' wide, ' + h + ' tall';
  const boxWords = box => sizeWords(box[0], box[1]);
  const PLACE_TAKES = { trophy: 'a trophy', hang: 'an item that hangs', floor: 'an item that stands on the floor', surface: 'an item that stands on a surface' };
  /* A place in a refusal, by its kind. */
  const PLACE_NAMES = { trophy: 'nail', hang: 'hook', floor: 'spot on the floor', surface: 'ledge' };
  /* A scene's title, the page's own name for it, 'The camp'; another pack's scene by its name. */
  function sceneTitle(scene, cat) {
    if (has(SCENE_NAMES, scene)) return 'The ' + lowerFirst(SCENE_NAMES[scene]);
    const t = isObj(cat) && isObj(cat.titles) && typeof cat.titles[scene] === 'string' ? cat.titles[scene] : '';
    return t ? 'The ' + lowerFirst(t) : scene;
  }
  const onIn = scene => (scene === 'battlement' ? 'on ' : 'in ');
  /* The lines of the page, each by what it says. */
  const decorLines = {
    /* a place for a screen reader, n counting the scene's places from 1 */
    place: (title, n, pl, dec) => title + ', place ' + n + ': ' + (dec ? 'the ' + lowerFirst(dec.name) + '.' : 'free. Takes ' + (PLACE_TAKES[pl.kind] || 'an item') + ', up to ' + sizeWords(pl.w, pl.h) + '.'),
    chosen: dec => dec.name + ': it ' + decorKinds(dec.fits) + ', ' + boxWords(dec.box) + '. Tap a lit place, or drag it there.',
    // a placed item in hand; stores, whether anything is there to swap it for
    picked: (dec, stores) => dec.name + ': drag it elsewhere' + (stores ? ', put it away, or tap an item below to swap it.' : ' or put it away.'),
    // an item stands on the battlement, and is in any other scene
    up: (dec, title, scene) => dec.name + ' is up ' + onIn(scene) + lowerFirst(title) + '.',
    swapped: (dec, was, title, scene) => dec.name + ' is up ' + onIn(scene) + lowerFirst(title) + '. The ' + lowerFirst(was.name) + ' is in the stores.',
    away: dec => dec.name + ' is in the stores.',
    // no place for the item in hand, by what the scene has for it (decorRoom)
    room: (room, dec, title) => (room === 'full' ? title + ' is full: put something away first.'
      : room === 'taken' ? 'No free place here takes the ' + lowerFirst(dec.name) + ': put something away first.'
        : 'Nothing here takes the ' + lowerFirst(dec.name) + ': it ' + decorKinds(dec.fits) + ', ' + boxWords(dec.box) + '.'),
    // why a place does not take an item: how it goes up, or the size that is too much
    refused(dec, pl) {
      const it = 'The ' + lowerFirst(dec.name), noun = 'this ' + (PLACE_NAMES[pl.kind] || 'place');
      if (!dec.fits.includes(pl.kind)) return it + ' ' + decorKinds(dec.fits) + (dec.fits.length > 1 || dec.fits[0] === 'hang' ? '' : dec.fits[0] === 'floor' ? ' on the floor' : ' on a surface') + ', and ' + noun + ' takes ' + (PLACE_TAKES[pl.kind] || 'another kind of item') + '.';
      const w = dec.box[0] > pl.w, h = dec.box[1] > pl.h;
      return it + ' is ' + (w && h ? dec.box[0] + ' wide and ' + dec.box[1] + ' tall' : w ? dec.box[0] + ' wide' : dec.box[1] + ' tall') + ' and ' + noun + ' takes ' + (w && h ? pl.w + ' and ' + pl.h : w ? pl.w : pl.h) + '.';
    },
    // one scene back to the world's layout: what of its own stays up elsewhere, or how much came
    // down, short enough for two lines beside UNDO
    sceneBack: (title, stays, down) => title + (stays || down ? ' is reset.' : ' is as the world sets it.') + (stays ? ' Still ' + onIn(stays.scene) + lowerFirst(stays.title) + ': ' + lowerFirst(stays.dec.name) + '.'
      : down ? ' ' + down + (down === 1 ? ' item' : ' items') + ' went to the stores.' : ''),
    sceneSame: title => title + ' is already as the world sets it.',
    everyAsk: 'Every scene back to the world\'s layout?',
    // the same two where the owner has chosen trophies, which go back as well
    everyAskWon: 'Every scene back, and the trophies as earned?',
    everyWon: 'Every scene is as the world sets it, and the trophies are as earned.',
    // the same two where upgrades owned are put away, which come back up: names, their names
    everyAskUp: (won, names) => (won ? 'Every scene back, the trophies as earned, and ' : 'Every scene back to the world\'s layout, and ') + listed(names.map(n => 'the ' + n.toLowerCase())) + ' back up?',
    every: 'Every scene is as the world sets it, with what the knight has put up.',
    unsaved: 'That could not be saved.',
    back: 'Put back as it was.',
    everySame: 'Every scene is already as the world sets it.',
    empty: 'Everything you own is up. Drag an item here to put it away.',
    code: 'The medieval pack could not be used, so the scenes have no decorations (see Status).',
    bare: 'This world\'s scenes have no places for decorations.',
    hook: 'Set by the address: not saved.'
  };
  /* ---- The seasons' words. A season (format 1.10) lends the household a world's decorations for a
     few days a year (KW.world.keep.lent: { season, from, to, name, placed }, name the household's own
     for a date of its own). The page names each season in its own words, not a word set's, and never
     calls an item lent: it is here for the season. */
  const SEASON_NAMES = { midwinter: 'Midwinter', halloween: 'Halloween', anniversary: 'the anniversary of the watch', household: 'the household\'s day',
    valentine: 'Valentine\'s Day', stpatrick: 'St Patrick\'s Day', blossom: 'the blossom', pride: 'Pride Month', solstice: 'midsummer', harvest: 'the harvest', bonfire: 'Bonfire Night' };
  /* What a season puts up, for the page's line and the Seasons page. */
  const SEASON_THINGS = { midwinter: 'holly and candles', halloween: 'pumpkins, a ghost and bats', anniversary: 'a raspberry pie and bunting', household: 'bunting and a cake',
    valentine: 'hearts and roses', stpatrick: 'shamrocks and bunting', blossom: 'blossom and flowers', pride: 'rainbow banners and bunting', solstice: 'a straw sun and flowers',
    harvest: 'wheat, apples and a corn dolly', bonfire: 'a Catherine wheel and a brazier' };
  /* When each is on, for the Seasons page: the collector's calendar (collector/seasons.py), with the
     other half of the world's dates where they differ. */
  const SEASON_WHEN = { midwinter: '1 December to 1 January', halloween: '24 to 31 October', anniversary: 'on the day the knight first went on watch, each year after the first',
    household: 'on each of your own dates', valentine: '10 to 14 February', stpatrick: '13 to 17 March', blossom: 'in April, or in October south of the equator', pride: 'all through June',
    solstice: '18 to 24 June, or 18 to 24 December south of the equator', harvest: '20 September to 19 October, or 20 March to 19 April south of the equator', bonfire: '1 to 5 November' };
  /* A season's name on its switch, the schema's label for it. */
  const seasonLabel = id => (id === 'household' ? 'Your dates' : has(SEASON_NAMES, id) ? upperFirst(SEASON_NAMES[id]) : id);
  const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  /* A day as YYYY-MM-DD in the page's words, '1 January', or '' for anything else. */
  function dayWords(day) {
    const m = typeof day === 'string' ? /^(\d{4})-(\d\d)-(\d\d)$/.exec(day) : null;
    return m && +m[2] >= 1 && +m[2] <= 12 && +m[3] >= 1 && +m[3] <= 31 ? +m[3] + ' ' + MONTH_NAMES[+m[2] - 1] : '';
  }
  /* The name the household gave the date laid, or '' for a season that is none of its dates. */
  const ownName = lent => (isObj(lent) && lent.season === 'household' && typeof lent.name === 'string' ? lent.name : '');
  const seasonName = lent => ownName(lent) || (isObj(lent) && has(SEASON_NAMES, lent.season) ? SEASON_NAMES[lent.season] : 'the season');
  /* When it goes: ' until 1 January', ' today' for a season of one day, and '' without dates. */
  const oneDay = lent => isObj(lent) && !!dayWords(lent.to) && lent.from === lent.to;
  const until = lent => (oneDay(lent) ? ' today' : isObj(lent) && dayWords(lent.to) ? ' until ' + dayWords(lent.to) : '');
  const seasonLines = {
    // the page's line while the scene has items of the season and nothing else is said:
    // 'Here for Midwinter: holly and candles until 1 January', 'Here for Ada's birthday: bunting and a cake, today'
    here(lent) {
      const what = isObj(lent) && has(SEASON_THINGS, lent.season) ? ': ' + SEASON_THINGS[lent.season] : '';
      return 'Here for ' + seasonName(lent) + what + (what && oneDay(lent) ? ',' : '') + until(lent);
    },
    // a tap on one; free, whether its place is a decoration place, which takes the household's own
    tap: (lent, free) => 'Here for ' + seasonName(lent) + until(lent) + '.' + (free ? ' Put something of yours here and it takes its place.' : ''),
    // the Status page: the season laid, with its days, or its one day, where the page has them
    status: lent => (ownName(lent) || upperFirst(seasonName(lent))) + (oneDay(lent) ? ', ' + dayWords(lent.to)
      : dayWords(lent.from) && dayWords(lent.to) ? ', from ' + dayWords(lent.from) + ' to ' + dayWords(lent.to) : '') + '.',
    // the Seasons page: what a season puts up and when
    about: id => upperFirst(SEASON_THINGS[id]) + ', ' + SEASON_WHEN[id] + '.'
  };
  /* The Seasons page's defaults in words, for its reset: 'the seasons on, with Pride Month off'. */
  function seasonsWords(d) {
    const off = SEASON_IDS.filter(id => d['season_' + id] === false).map(id => (id === 'household' ? 'your dates' : SEASON_NAMES[id]));
    return 'the seasons ' + (d.seasons ? 'on' : 'off') + ', with ' + (off.length === SEASON_IDS.length ? 'each of them off' : off.length ? listed(off) + ' off' : 'each of them on');
  }
  /* ---- The household's dates in words, and the steps of their form. A day here is { month, day }. */
  const two = n => String(n).padStart(2, '0');
  const yearDayWords = day => dayWords('2000-' + day);
  /* A day of any year, '14 May', and for 29 February when it falls in a year without one. */
  const eachYear = day => yearDayWords(day) + (day === '02-29' ? ', or the 28th in other years' : '');
  const sinceWords = since => dayWords(since) + ' ' + since.slice(0, 4);
  /* The names ready to tap, so that a wall with no keyboard can set a date, and the page's lines. */
  const READY_NAMES = ['Birthday', 'Wedding anniversary', 'Moving-in day'];
  const dateLines = {
    off: 'The seasons are off. Each choice here waits for them.',
    local: 'Dates of your own, such as a birthday, and the day the knight first went on watch are kept by the Knightwatcher server, where the collector reads them. This page has no server, so none can be set here.',
    what: 'Bunting and a cake on each date, for that day alone. Anyone who can open this display can see them.',
    none: 'No dates yet.',
    waits: 'Your dates are switched off below, so none of them shows.',
    full: DATES.list + ' dates is the most. Remove one to add another.',
    unnamed: 'Give it a name first: type one, or tap one of the three.',
    since: 'The day the knight first went on watch, as set here. Its anniversary shows on this day each year after the first.',
    own: 'The collector keeps its own record of the day the knight first went on watch. Set the day here where that record is wrong.',
    unsaved: 'That could not be saved.'
  };
  /* A typed name as it is kept: control characters, halves of a surrogate pair and runs of spaces as one
     space, none at either end, and at most DATES.name characters, in code points. */
  const clipName = s => Array.from(s).slice(0, DATES.name).join('');
  const tidyName = s => clipName(String(s).replace(/[\s\u0000-\u001f\u007f-\u009f\ud800-\udfff]+/gu, ' ').trim()).trim();
  /* The dates that show on their day but for an earlier one of the list on the same day: for each entry
     the entry that shows in its stead, or null. */
  const shadowed = list => list.map((e, i) => (e.on === false ? null : list.slice(0, i).find(x => x.on !== false && x.day === e.day) || null));
  /* The Status page's lines for the keep's entries left out (KW.world.keep.ignored): [what, why],
     'The camp, place decor1' and ': kw.medieval/urn. No pack the page has loaded gives it.'; one of
     the season's says whose it is, lent being KW.world.keep.lent: ': kw.medieval/season.arch, for Midwinter. ...' */
  function keepLines(ignored, cat, lent) {
    return (Array.isArray(ignored) ? ignored : []).map(f => [sceneTitle(f.scene, cat) + ', place ' + f.place, ': ' + f.decoration + (f.by === 'season' ? ', for ' + seasonName(lent) : '') + '. ' + upperFirst(f.reason) + '.']);
  }
  api.screen = { DEVICE_KINDS, partKeys, changedParts, partLabel, valueName, chosenLine, deviceRows, devicesAfter, fallbackLines,
    slotOf, drawnValue, worldOfValue, roleLabels, grouped, changedLine, knightRows, patronRows, castRows, sceneRows, quietGroups, noFoeLine, hostsFoe,
    DECOR_ORDER, TOUCH, LAYOUTS, TRAY, layoutOf, decorLayout, decorWhere, decorStores, decorate, decorSceneBack, openPlaces, decorRoom, decorScenes, placeBox, touchArea, snapPlace, trayPer, decorKinds, sceneTitle, decorLines, keepLines,
    SEASON_NAMES, seasonLabel, dayWords, seasonLines, seasonsWords, eachYear, sinceWords, READY_NAMES, dateLines, tidyName, shadowed };

  function mount(o) {
    const store = o.store, K = KW.knight, D = KW.draw, V = KW.view, P = KW.props, U = V.U;
    const $ = id => document.getElementById(id);
    const kws = $('kws'), main = $('kws-main'), foot = $('kws-foot'), scope = $('kws-scope'), cue = $('kws-cue');
    if (!kws || !main || !cue || !o.surface) return null;
    const cueBar = cue.querySelector('.kws-cue-bar');
    const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined && text !== null) e.textContent = text; return e; };
    for (let i = 0; i < BLOCKS; i++) cueBar.appendChild(el('i'));
    const st = { open: false, page: 'knight', lastTouch: 0, notes: {}, unsaved: '', undos: {}, world: '', fingers: new Map(), liftedAt: -1e9, scrollAt: -1e9, due: 0 };

    /* ---- Undoing a reset, or the choice of a world
       Each reset, and each choice of a world that changed anything, keeps what it changed for
       UNDO_MS, under a key of its own: { text, the message;
       ok(), whether it can still be put back; back(), which puts it back; until }. One whose
       choices have changed since, here or on another display, or that the server refused, loses its
       UNDO early, so that it never undoes a newer choice. A page's reset loses it too once that page
       has choices of its own again (gone), for its words are then no longer true, and a world's once
       any part is chosen over it. A world chosen is a choice of every part it sets (the store's
       canPutBack). */
    const UNDO_MS = 20000, WORLD_UNDO = 'world';
    /* Runs fn, a reset of what the store keeps, and keeps its undo under key with the message text;
       gone, if given, says when it no longer stands whatever else holds. Returns whether it changed
       anything. The undo is kept before the screen is drawn again for the change. */
    function keepUndo(key, text, fn, gone) {
      let u = null;
      st.undos[key] = { text, gone, ok: () => u === null || store.canPutBack(u), back: () => store.putBack(u), until: performance.now() + UNDO_MS };
      u = store.undoable(fn);
      if (!u) delete st.undos[key];
      return !!u;
    }
    /* The undo kept under key while it stands, or null. Its time is not over under a finger or the
       mouse's button, which may be on its way to the UNDO itself. */
    function undoOf(key) {
      const u = st.undos[key];
      if (u && ((performance.now() >= u.until && !pressing()) || !u.ok() || (u.gone && u.gone()))) { delete st.undos[key]; return null; }
      return u || null;
    }
    /* Puts back what the reset under key changed. */
    function undo(key) { const u = undoOf(key); delete st.undos[key]; if (u) { if (key.indexOf('keep|') === 0) dropNote(decorLines.back); u.back(); } render(); }
    function undoButton(key) {
      const b = el('button', 'kws-btn kws-undo', 'UNDO');
      b.type = 'button'; b.dataset.focus = 'undo|' + key; b.setAttribute('aria-label', key === WORLD_UNDO ? 'Undo: put back the world and the parts as they were' : key.indexOf('dates|') === 0 ? 'Undo: put back what was there' : 'Undo: put back what was reset');
      b.addEventListener('click', () => undo(key));
      return b;
    }
    /* The message of the reset under key with its UNDO, or null. */
    function undoLine(key) {
      const u = undoOf(key);
      if (!u) return null;
      const r = el('div', 'kws-undoline'), p = el('span', '', u.text);
      p.setAttribute('role', 'status'); r.dataset.undo = key; r.append(p, undoButton(key));
      return r;
    }
    /* The keyboard goes on from the button of a reset, or from a world's card, to its UNDO. */
    function toUndo(key) { const b = main.querySelector('[data-focus="undo|' + key + '"]'); if (b) b.focus({ preventScroll: true }); }
    /* Focuses the first of the controls named (by data-focus) that is there and can take it; returns
       whether one did. */
    function focusFirst(keys) {
      for (const k of keys) {
        const f = main.querySelector('[data-focus="' + k + '"]');
        if (f && !f.disabled && !f.hidden) { f.focus({ preventScroll: true }); return true; }
      }
      return false;
    }
    /* Where the keyboard goes when the control at key is gone: an UNDO or the answer to the question
       goes back to the button that started the reset, or the card of the world chosen, or else to the
       nearest control of its row (a rate's minus, the scene's arrow). */
    function focusAfter(key) {
      const m = /^undo\|(.*)$/.exec(key), k = m ? m[1] : key;
      if (k.indexOf('rate|') === 0) return ['r|' + k.slice(5), 'm|' + k.slice(5), 'p|' + k.slice(5)];
      if (k.indexOf('reset|') === 0) return [k];
      // the household's dates: from an UNDO to the buttons beside it, and into their form to its heading
      if (m && k.indexOf('dates|') === 0) return [k === 'dates|since' ? k : 'dates|add'];
      if (k.indexOf('dates|') === 0) return dt.form ? ['dates|head'] : ['dates|add'];
      if (m && k === WORLD_UNDO) return ['world=' + st.world];
      if (k.indexOf('keep|') === 0 || key === 'dc|yes' || key === 'dc|no') return [dc.from, 'dc|every', 'dc|reset', 'dc|earned', 'dc|after', 'dc|before'];
      // in and out of the trophy wall: its door, its BACK, and the trophy HANG IT put in hand
      if (key === 'dc|back') return ['dc|wall'];
      if (key === 'dc|wall' || key === 'dc|away' || key.indexOf('bs|') === 0) return [dc.pick ? 'dc|tile.' + dc.pick.id : '', 'dc|back'];
      return [];
    }
    /* Takes an UNDO away once it no longer stands, and nothing is pressed. */
    function undoTick() {
      if (!pressing() && !writing() && Array.from(main.querySelectorAll('.kws-undoline')).some(r => !undoOf(r.dataset.undo))) render();
    }

    /* ---- Drawing into canvases of the screen's own
       The primitives draw into whatever KW.draw.setCtx() last set, and the engine sets its own at
       the start of every frame; each drawing here puts back what it found. A scene is drawn on the
       bare 960 by 600 grid, so the view's edges are set to the grid's while it draws. */
    function onGrid(ctx, fn) {
      const was = D.getCtx(), edges = { HL: V.HL, HR: V.HR, HT: V.HT };
      V.HL = 0; V.HR = V.HW; V.HT = 0; D.setCtx(ctx);
      try { fn(); } finally { D.setCtx(was); Object.assign(V, edges); }
    }
    const sceneState = (sc, o2, patron) => ({ w: KW.state.IDLE, devices: [{ place: 'pie', kind: 'pi', ok: true, alert: true }], places: sc.places || null, tv: false,
      kx: sc.spot * U, o: o2, here: null, inBed: false, helmOff: o2.helmet === false, strike: false, patron, picture: true });
    /* Pictures that do not move, kept until the look or the helmet changes: the quiet scenes with the
       knight at its arrival spot, and the monarchs cropped from the court's own drawing. */
    const pics = new Map();
    let picKey = '';
    function picture(key, paint) {
      if (!pics.has(key)) { const cv = document.createElement('canvas'); cv.width = V.HW; cv.height = V.HH; onGrid(cv.getContext('2d'), () => paint(cv)); pics.set(key, cv); }
      return pics.get(key);
    }
    /* What is placed in the scene name, as text for a picture's key, so that a picture of a scene
       is painted again when what is placed in it changes (KW.world.useKeep); '' with nothing. */
    const placedKey = name => {
      const k = KW.world && KW.world.keep, m = k && isObj(k.placed) && typeof name === 'string' ? k.placed[name] : null;
      return m ? '|d:' + Object.keys(m).map(p => p + '=' + m[p]).join(',') : '';
    };
    /* What the tally and the lectern show, as text for a picture's key: '' with the realm off. */
    const tallyKey = () => { const R = KW.world && KW.world.realm; return R && R.shown ? '|r:' + R.shown.total + ':' + R.shown.rate + (R.met === null ? '' : '|b:' + R.met) : ''; };
    /* The upgrades up in a picture of a scene (KW.world.upgrades.up), which a picture's key holds. */
    const upNow = () => { const u = KW.world && KW.world.upgrades; return u && Array.isArray(u.up) ? u.up.slice() : []; };
    function scenePicture(name, helmetIndoors) {
      return picture('scene|' + name + placedKey(name) + '|u:' + upNow().join(',') + tallyKey(), () => {
        const sc = KW.scenes[name], o2 = K.pose('idle', 2300);
        o2.x = sc.spot * U; o2.floor = V.HFL; o2.helmet = helmetIndoors ? true : sc.helmet !== false; if (sc.sword === false) o2.sword = false;
        const s = sceneState(sc, o2, { id: 'a', skin: null, hair: null, robe: null });
        if (sc.paint) sc.paint(s); sc.draw(2300, s); K.draw(o2);
      });
    }
    /* The throne and whoever sits it, from the court drawn on the grid: the throne stands at x 770
       with its armrests from 660 to 880 and its finial's tip at 160, and the dais's lowest step ends
       at 532. The frame is centred on the throne with 10 pixels to spare at each side and 12 over
       the finial, so every monarch's crown and every patron on the same throne show whole. 240 by
       384 halves and thirds to whole pixels, which the picture choices are drawn at (blitWhole). */
    const CROP = { x: 650, y: 148, w: 240, h: 384 };
    function monarchPicture(mon, e) {
      const p = e.patron, key = 'court|' + mon + '|' + [p.skin, p.hair, p.robe].map(x => (x ? x.id : '')).join('|');
      if (pics.has(key)) return pics.get(key);
      const big = document.createElement('canvas'); big.width = V.HW; big.height = V.HH;
      const sc = KW.scenes.court, o2 = K.pose('ssh_session', 100);
      o2.x = sc.spot * U; o2.floor = V.HFL;
      onGrid(big.getContext('2d'), () => { const s = sceneState(sc, o2, Object.assign({}, p, { id: mon })); sc.paint(s); sc.draw(100, s); });
      const out = document.createElement('canvas'); out.width = CROP.w; out.height = CROP.h;
      out.getContext('2d').drawImage(big, CROP.x, CROP.y, CROP.w, CROP.h, 0, 0, CROP.w, CROP.h);
      pics.set(key, out);
      return out;
    }
    /* The pet the settings name, from the cast (KW.cast.pets, which the world's cast fills) or the
       code's (KW.props.PETS), the first where it names none; null on a page with none. */
    function petOf(id) {
      const all = (KW.cast && KW.cast.pets) || P.PETS || {}, ids = Object.keys(all);
      return has(all, id) ? all[id] : ids.length ? all[ids[0]] : null;
    }
    /* A pet sitting up, alert, in a coat, cropped about its drawing from the feet, for a card. */
    const PET_CROP = { x: -54, y: -94, w: 108, h: 100 };
    /* A coat by its id within the pet: another pack's coat, "<pack>/<coat>", by the part after the slash. */
    const coatId = c => (isLong(c) ? c.slice(c.indexOf('/') + 1) : c);
    function petPicture(id, coat0) {
      const coat = coatId(coat0), key = 'pet|' + id + '|' + coat;
      if (!pics.has(key)) {
        const pet = petOf(id), cv = document.createElement('canvas'); cv.width = PET_CROP.w; cv.height = PET_CROP.h;
        if (pet) { const [ax, ay] = pet.anchor; cv.getContext('2d').drawImage(pet.pose(coat, 'alert0'), ax + PET_CROP.x, ay + PET_CROP.y, PET_CROP.w, PET_CROP.h, 0, 0, PET_CROP.w, PET_CROP.h); }
        pics.set(key, cv);
      }
      return pics.get(key);
    }
    /* The pet resting at its spot in the house, beside the hearth, cropped from the scene drawn with
       the knight at its arrival spot; a pet with no spot in the house, another world's, at its spot
       in the first of its own world's scenes it has one in, cropped about its spot. */
    const HOME_CROP = { x: 700, y: 400, w: 260, h: 200 };
    function petHome(id, coat0, helmetIndoors) {
      const coat = coatId(coat0), pet0 = petOf(id), home = pet0 && pet0.spots && !has(pet0.spots, 'house') ? Object.keys(pet0.spots).find(n => KW.scenes[n]) : null, at = home || 'house';
      const key = 'pethome|' + id + '|' + coat + '|' + helmetIndoors + placedKey(at);
      if (!pics.has(key)) {
        const big = document.createElement('canvas'); big.width = V.HW; big.height = V.HH;
        const pet = pet0, sc = KW.scenes[at], o2 = K.pose('idle', 2300);
        o2.x = sc.spot * U; o2.floor = V.HFL; o2.helmet = helmetIndoors ? true : sc.helmet !== false; if (sc.sword === false) o2.sword = false;
        onGrid(big.getContext('2d'), () => {
          const s = sceneState(sc, o2, { id: 'a', skin: null, hair: null, robe: null });
          if (sc.paint) sc.paint(s); sc.draw(2300, s); K.draw(o2);
          const sp = pet && pet.spots && has(pet.spots, at) ? pet.spots[at] : null;
          if (sp) {
            const c = D.getCtx(), [ax, ay] = pet.anchor;
            c.save(); c.translate(sp.rest[0], sp.rest[1]); if (sp.face < 0) c.scale(-1, 1); c.drawImage(pet.pose(coat, 'rest'), -ax, -ay); c.restore();
          }
        });
        const out = document.createElement('canvas'); out.width = HOME_CROP.w; out.height = HOME_CROP.h;
        const sp = home ? pet.spots[home].rest : null, cx = sp ? Math.max(0, Math.min(V.HW - HOME_CROP.w, Math.round(sp[0] - HOME_CROP.w / 2))) : HOME_CROP.x;
        const cy = sp ? Math.max(0, Math.min(V.HH - HOME_CROP.h, Math.round(sp[1] - HOME_CROP.h + 10))) : HOME_CROP.y;
        out.getContext('2d').drawImage(big, cx, cy, HOME_CROP.w, HOME_CROP.h, 0, 0, HOME_CROP.w, HOME_CROP.h);
        pics.set(key, out);
      }
      return pics.get(key);
    }
    /* Draws src into the canvas dst at its size on screen, by whole steps where it is twice as big
       or more, the bottom edges together. */
    function blit(dst, src, smooth) {
      const dpr = window.devicePixelRatio || 1, w = Math.round(dst.clientWidth * dpr), h = Math.round(dst.clientHeight * dpr);
      if (!w || !h) return;
      if (dst.width !== w) dst.width = w; if (dst.height !== h) dst.height = h;
      const c = dst.getContext('2d'); c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, w, h);
      c.imageSmoothingEnabled = !!smooth; c.imageSmoothingQuality = 'high';
      const f = Math.min(w / src.width, h / src.height), s = f >= 2 ? Math.floor(f) : f, dw = src.width * s, dh = src.height * s;
      c.drawImage(src, Math.round((w - dw) / 2), Math.round(h - dh), Math.round(dw), Math.round(dh));
    }
    /* Draws src into dst by whole steps only, larger (twice, three times) or smaller (a half, a
       third), the bottom edges together, so that no pixel of the art is smeared over two: a half is
       an even average of each two by two, a third every third pixel. For the monarchs' cards, half
       the crop where a CSS pixel is one device pixel and the crop itself where it is two, and the
       devices' cards, the frame's own size or twice it. */
    function blitWhole(dst, src) {
      const dpr = window.devicePixelRatio || 1, w = Math.round(dst.clientWidth * dpr), h = Math.round(dst.clientHeight * dpr);
      if (!w || !h) return;
      if (dst.width !== w) dst.width = w; if (dst.height !== h) dst.height = h;
      const c = dst.getContext('2d'); c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, w, h);
      const f = Math.min(w / src.width, h / src.height), s = f >= 1 ? Math.floor(f) : 1 / Math.ceil(1 / f - 1e-9);
      c.imageSmoothingEnabled = s < 1; c.imageSmoothingQuality = 'low';
      const dw = Math.round(src.width * s), dh = Math.round(src.height * s);
      c.drawImage(src, Math.round((w - dw) / 2), h - dh, dw, dh);
    }
    /* The knight's preview: helmet on and helmet off side by side on a plain wall, drawn by the
       knight's own code every frame while the page is open, so the blink and the bob show. */
    const PV = { w: 500, h: 380, floor: 345, at: [[118, true], [362, false]] };
    const WALL = ['#1a1622', '#1d1826', '#17131e', '#201a29'];
    function drawKnights(cv, t) {
      const dpr = window.devicePixelRatio || 1, w = Math.round(cv.clientWidth * dpr), h = Math.round(cv.clientHeight * dpr);
      if (!w || !h) return;
      if (cv.width !== w) cv.width = w; if (cv.height !== h) cv.height = h;
      const c = cv.getContext('2d'), f = Math.min(w / PV.w, h / PV.h), s = f >= 2 ? Math.floor(f) : f;
      c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = '#0e0b13'; c.fillRect(0, 0, w, h);
      c.setTransform(s, 0, 0, s, Math.round((w - PV.w * s) / 2), Math.round(h - PV.h * s));
      const was = D.getCtx(); D.setCtx(c);
      try {
        P.bricksHD(-400, -400, PV.w + 800, PV.floor + 400, 70, 26, WALL, '#0e0b13', 11);
        D.Rh(-400, PV.floor, PV.w + 800, 200, '#2b2333'); D.Rh(-400, PV.floor, PV.w + 800, 2, '#5d5670');
        for (const [x, helm] of PV.at) { const o2 = K.pose('idle', t + (helm ? 0 : 1700)); o2.x = x; o2.floor = PV.floor; o2.helmet = helm; K.draw(o2); }
      } finally { D.setCtx(was); }
    }

    /* ---- The rows ----------------------------------------------------------------------------------
       A row of choices. Each choice: { id, name, fill, chip (text), html, node (an element for the
       chip), kind ('text', 'wide', 'pic'), label, off (greyed, with offNote said when tapped).
       The choices sit in an even grid (settings.css) whose cells the row's kind sets: words in two
       or three equal columns, by the room the row has; swatches, a choice with no kind, in equal
       cells a little wider than the chip; and pictures in equal cells the width of their kind's
       chip. A row of mixed kinds wraps as it comes. */
    const TEXT_KINDS = ['text', 'wide'];
    function gridOf(choices) {
      const kinds = [...new Set(choices.map(c => c.kind || 'swatch'))];
      if (kinds.every(k => TEXT_KINDS.includes(k))) return 'kws-grid g-text';
      if (kinds.length > 1) return 'kws-grid g-mixed';
      return kinds[0] === 'swatch' ? 'kws-grid g-swatch' : 'kws-grid g-pic k-' + kinds[0];
    }
    function row(key, label, choices, cur, pick, hookNote) {
      const r = el('div', 'kws-row'), box = el('div', 'kws-opts'), opts = el('div', gridOf(choices)), note = el('div', 'kws-note', st.notes[key] || hookNote || '');
      box.appendChild(opts);
      r.appendChild(el('div', 'kws-label', label));
      for (const c of choices) {
        const on = c.id === cur, b = el('button', 'kws-opt' + (c.kind ? ' ' + c.kind : '') + (on ? ' on' : '') + (c.off ? ' off' : ''));
        b.type = 'button'; b.dataset.focus = key + '=' + c.id;
        b.setAttribute('aria-pressed', String(on));
        if (c.off) b.setAttribute('aria-disabled', 'true');
        const chip = el('span', 'chip');
        if (c.fill) chip.style.background = c.fill;
        if (c.chip) chip.textContent = c.chip;
        if (c.html) chip.appendChild(c.html);
        if (c.node) chip.appendChild(c.node);
        b.appendChild(chip);
        if (c.name) b.appendChild(el('span', 'name', c.name));
        if (c.sub) b.appendChild(el('span', 'sub', c.sub));
        b.setAttribute('aria-label', label + ': ' + (c.label || c.chip || c.name) + (c.chip && c.name ? ', ' + c.name : '') + (c.sub ? ', ' + c.sub : '') + (c.off ? ', not drawn yet' : ''));
        b.addEventListener('click', () => {
          if (c.off) { st.notes[key] = c.offNote; note.textContent = c.offNote; return; }
          st.notes[key] = ''; pick(c.id);
        });
        opts.appendChild(b);
      }
      r.appendChild(box); r.appendChild(note);
      return r;
    }
    function toggle(label, on, flip, focus) {
      const b = el('button', 'kws-switch'); b.type = 'button'; b.dataset.focus = focus;
      b.setAttribute('role', 'switch'); b.setAttribute('aria-checked', String(on)); b.setAttribute('aria-label', label);
      const tr = el('span', 'track'); tr.appendChild(el('span', 'knob')); b.appendChild(tr); b.appendChild(el('span', 'word', on ? 'ON' : 'OFF'));
      b.addEventListener('click', flip);
      return b;
    }
    /* The reset at the end of an editable page, with the line saying what it does: the page's
       section, or the keys of it the page chooses. o: what, the choices in a word ("look"); said,
       what is back to the default, for the message; words, the default; fromConfig, whether any of
       it comes from config.toml; hooked, whether the address sets any of it. For UNDO_MS after
       it is pressed, its message and an UNDO stand in the button's place. */
    function reset(section, o2, keys) {
      const key = 'reset|' + section + (keys ? '|' + st.page : ''), r = el('div', 'kws-reset'), b = el('button', 'kws-btn', 'USE THE CONFIG DEFAULT'), p = el('p'), said = undoLine(key);
      b.type = 'button'; b.dataset.focus = key;
      const own = store.own(section, keys), shared = store.mode() === 'server';
      const lead = el('b', '', !own ? 'Showing the default.' : shared ? 'Saved for every display.' : 'This display has its own ' + o2.what + '.');
      p.appendChild(lead);
      p.appendChild(document.createTextNode(' The default' + (o2.fromConfig ? ', from config.toml,' : '') + ' is ' + o2.words + '.' +
        (!own ? '' : shared ? ' The button clears what is saved on this page, on every display.' : ' The button clears this display\'s choices on this page.')));
      if (o2.hooked) p.appendChild(document.createTextNode(' The page\'s address sets some of these, and the address wins until the page is opened without it.'));
      b.addEventListener('click', () => { st.notes = {}; if (keepUndo(key, o2.said + ' back to the default.', () => store.reset(section, keys), () => store.own(section, keys))) toUndo(key); });
      r.appendChild(said || b); r.appendChild(p);
      return r;
    }
    const HOOK_NOTE = 'The page\'s address sets this for now.';
    const hookNote = (r, sec, k) => (r.from[sec][k] === 'hook' ? HOOK_NOTE : '');
    /* A swatch's chip: its bands left to right, as the pack lays them across a shape. */
    function bandsCss(entries) {
      let list = entries.face;
      if (!list) { const ks = Object.keys(entries).filter(k => /^\d$/.test(k)); list = ks.map((k, i) => [(i + 1) / ks.length, entries[k]]); }
      let p = 0;
      return 'linear-gradient(90deg,' + list.map(([f, c]) => { const s = c + ' ' + (p * 100).toFixed(1) + '% ' + (f * 100).toFixed(1) + '%'; p = f; return s; }).join(',') + ')';
    }
    const swatches = (pack, k) => ONE_OF.look[k].filter(id => pack.swatches[SETS[k]] && pack.swatches[SETS[k]][id])
      .map(id => ({ id, name: pack.swatches[SETS[k]][id].name, fill: bandsCss(pack.swatches[SETS[k]][id].entries) }));
    const lower = s => s.charAt(0).toLowerCase() + s.slice(1);
    /* The look in words, from the base pack's names, a page's part each: the knight, the monarch
       and the cast. */
    function lookNames(pack) {
      const cat = store.catalogue(), title = id => (isLong(id) && cat.titles[id] ? cat.titles[id] : null);
      return { cat, title, sw: (set, id) => (title(id) ? lower(title(id)) : pack && pack.swatches[set] && pack.swatches[set][id] ? lower(pack.swatches[set][id].name) : id) };
    }
    function knightWords(v, pack) {
      const { title, sw } = lookNames(pack);
      const style = pack && pack.items['hair.' + v.hair_style] ? lower(pack.items['hair.' + v.hair_style].name) : v.hair_style;
      const name = (k, id) => (pack && pack.items[itemId(k, id)] ? lower(pack.items[itemId(k, id)].name) : id);
      // the weapon, with its shield when it is one-handed; the heater shield as it always read
      const arm = ONE_HANDED.includes(v.weapon) ? (v.weapon === 'mace_and_shield' ? 'mace' : 'sword') + ' and ' + (v.shield === 'heater' ? 'shield' : name('shield', v.shield)) : v.weapon;
      // the gear that differs from the base pack's own, after the plume
      const own = builtIn(pack).look, gear = ARMOUR.map(([k]) => k).filter(k => k !== 'shield' && v[k] !== own[k] && v[k] !== 'none').map(k => 'a ' + name(k, v[k]));
      return (v.build ? 'the ' + (title(v.build) || buildName(pack, v.build)) + ' build, ' : '') + 'the ' + arm + ', ' + sw('skin', v.skin) + ' skin, ' +
        sw('hair', v.hair) + ' hair (' + style + '), a ' + sw('tabard', v.tabard) + ' tabard, a ' + sw('plume', v.plume) + ' plume' + (gear.length ? ', with ' + gear.join(', ') : '');
    }
    function monarchWords(v, pack) {
      const { title, sw } = lookNames(pack), mh = v.monarch_hair ? sw('hair', v.monarch_hair) + ' hair' : '', mr = v.monarch_robe ? 'a ' + sw('tabard', v.monarch_robe) + ' robe' : '';
      const dress = mh && mr ? mh + ', ' + mr : mh ? mh + ', the robe as drawn' : mr ? 'the hair as drawn, ' + mr : 'hair and robe as drawn';
      return (title(v.monarch) ? 'the ' + lower(title(v.monarch)) : 'monarch ' + v.monarch.toUpperCase()) + ', ' + sw('skin', v.monarch_skin) + ' skin, ' + dress;
    }
    const castWords = v => 'the ' + lower(named('look', 'pet', v.pet)) + ', ' + lower(named('look', 'pet_coat', v.pet_coat)) + '; the ' + lower(named('look', 'foe', v.foe)) + '; and the ' + lower(named('look', 'critter', v.critter));
    /* What a section, or the keys of it a page chooses, falls back to when this display's choices
       there are cleared, the defaults in the state file over the page's own, and whether any of it
       comes from config.toml. */
    function defaultsOf(section, keys) {
      const f = store.fallback(section, keys || KEYS[section]);
      return { values: f.values[section], fromConfig: (keys || KEYS[section]).some(k => fromOf(f, section, k) === 'defaults') };
    }
    const hooked = (r, sec, keys) => Object.keys(r.from[sec]).some(k => (!keys || keys.includes(k)) && fromOf(r, sec, k) === 'hook');
    /* The reset of a look page: its own keys alone. */
    const lookReset = (r, page, what, said, words) => { const keys = LOOK_PAGES[page], d = defaultsOf('look', keys); return reset('look', { what, said, words: words(d.values, K.basePack()), fromConfig: d.fromConfig, hooked: hooked(r, 'look', keys) }, keys); };

    /* ---- The World page
       The worlds loaded as cards, each drawn by its own picture scene with the world's own knight,
       as it comes; then each part that differs from the chosen world's, beside the world's own; the
       devices kind by kind once a second prop set is loaded; and the reset of the look. Choosing a
       world saves it and clears every part chosen on this display (the store's chooseWorld), and
       the line under the cards names what was cleared, with UNDO beside it for UNDO_MS. */
    /* The words in use's labels, each role's plain name where the part in that role comes from
       another world (KW.settings.screen.roleLabels). */
    const wordLabels = () => { const w = KW.world && KW.world.words; return roleLabels(w && w.source === 'pack' ? w.labels : null, store.now().values.look, store.catalogue()); };
    const PAGE_LABELS = { knight: ['watcher', 'The knight'], monarch: ['patron', 'The monarch'], pet: ['pet', 'The pet'] };
    const pageLabel = k => labelOf(wordLabels(), PAGE_LABELS[k][0], PAGE_LABELS[k][1]);
    const worldNamed = id => valueName('look', 'world', id, null, store.catalogue());
    const named = (sec, k, v) => valueName(sec, k, v, K.basePack(), store.catalogue());
    /* The page a part is chosen on, as the line under a changed part names it. */
    const pageOf = (sec, k) => (sec === 'quiet' ? 'quiet scenes' : sec === 'scenes' ? 'scenes' : /^monarch/.test(k) ? lower(pageLabel('monarch').replace(/^The /, ''))
      : /^pet/.test(k) || k === 'foe' || k === 'critter' ? 'cast' : sec === 'look' && ['props', 'overlay', 'words'].includes(k) ? 'world' : lower(pageLabel('knight').replace(/^The /, '')));
    /* Whether the world id is this display's only choice of what a world sets: while it is, the line
       that says so is true. */
    const worldAlone = id => { const s = store.sections(); return same(s.look, { world: id }) && !has(s.quiet, 'scenes') && !Object.keys(s.scenes).length; };
    function worldTap(id) {
      // the world chosen a moment ago, tapped again: nothing changes, and its UNDO stays
      const stands = undoOf(WORLD_UNDO);
      if (stands && st.world === id) { st.notes.world = stands.text; return; }
      // the parts cleared are named as they were named before the choice, in the words then in use
      const before = store.sections(), cat = store.catalogue(), shared = store.mode() === 'server', labels = wordLabels();
      let cleared = null;
      const inUse = before.look.world || store.now().world.id;
      const kept = keepUndo(WORLD_UNDO, '', () => { cleared = store.chooseWorld(id); }, () => !worldAlone(id));
      if (cleared === null) return;
      const r = store.now(), own = store.parts(id), pack = K.basePack();
      const was = cleared.map(p => { const [sec, k] = p.split('.'); return { sec, k, v: before[sec][k] }; });
      const under = r.masked.filter(m => m.level === 'defaults' && m.key.indexOf('.') < 0 && !same(m.value, own[m.section][m.key])).map(m => ({ sec: m.section, k: m.key, v: m.value }));
      st.world = id;
      st.notes.world = chosenLine(worldNamed(id), was, under, shared, pack, cat, labels);
      // the world in use chosen with nothing to clear or to give way is as it was: the first choice of
      // it on this display is saved, and there is nothing to undo
      const changed = kept && (cleared.length > 0 || under.length > 0 || inUse !== id);
      if (changed) st.undos[WORLD_UNDO].text = st.notes.world; else delete st.undos[WORLD_UNDO];
      render();
      if (!changed) return;
      toUndo(WORLD_UNDO);
      // the line is under all the cards and may be long: the page scrolls as far as shows the whole of it
      main.querySelector('.kws-undoline').scrollIntoView({ block: 'nearest' });
    }
    /* Puts one part back to the world's: clears what this display saved for it, and saves the
       world's own over a level below that still sets it. */
    function backToWorld(sec, k) {
      // a key that chooses an item: what this display chose for it and for its slot go, together
      if (sec === 'look' && slotOf(k)) {
        store.clearPart(k);
        const r0 = store.now(), own0 = drawnValue(store.parts(r0.world.id).look, k);
        if (!same(drawnValue(r0.values.look, k), own0) && fromOf(r0, sec, k) !== 'hook' && own0 !== null) store.choosePart(k, own0);
        return;
      }
      const own = store.parts(store.now().world.id)[sec][k];
      if (fromOf(store.now(), sec, k) === 'saved') store.clear(sec, k);
      const r = store.now();
      if (!same(r.values[sec][k], own) && fromOf(r, sec, k) !== 'hook' && own !== null && !isObj(own)) store.choose(sec, k, own);
    }
    /* A part's value as a chip of the row it has on its own page. */
    function chipOf(sec, k, v, extra) {
      const pack = K.basePack(), name = named(sec, k, v);
      if (sec === 'scenes') { const cv = el('canvas'); cv.dataset.scene = v; return Object.assign({ node: cv, name, kind: 'scene' }, extra); }
      if (SETS[k] && v !== null) { const fill = swatchFill(SETS[k], v); if (fill) return Object.assign({ fill, name }, extra); }
      if (SETS[k] && v === null) { const drawn = KW.scenes.court.drawn(store.now().values.look.monarch)[k === 'monarch_hair' ? 'hair' : 'robe']; return Object.assign({ fill: bandsCss(Object.assign({}, drawn)), name }, extra); }
      return Object.assign({ chip: name, kind: 'text' }, extra);
    }
    /* A world's card: its picture scene, with the knight in the world's own look, painted once. */
    function worldPicture(id, helmetIndoors) {
      const cat = store.catalogue(), w = cat.worlds[id] || {}, s = cat.names.scene[w.picture], name = s && KW.scenes[s] ? s : KW.scenes[w.picture] ? w.picture : BASE_PICTURE;
      return picture('world|' + id + '|' + helmetIndoors + placedKey(name), () => {
        const look = store.worldLook(id), now = knightLook(store.now()), swap = !same(look, now);
        if (swap) K.look(look);
        try {
          const sc = KW.scenes[name], o2 = K.pose('idle', 2300);
          o2.x = sc.spot * U; o2.floor = V.HFL; o2.helmet = helmetIndoors ? true : sc.helmet !== false; if (sc.sword === false) o2.sword = false;
          const s2 = sceneState(sc, o2, { id: 'a', skin: null, hair: null, robe: null });
          if (sc.paint) sc.paint(s2); sc.draw(2300, s2); K.draw(o2);
        } finally { if (swap) K.look(now); }
      });
    }
    /* A device of one kind as the set draws it, up and still, in a frame of 130 by 104 grid pixels
       about the drawing, so that every kind shows at the same scale. The largest drawings, the
       medieval crystal (95 tall with its glow) and the test world's host (100 wide), fit it with a
       margin; the card is the frame's size and drawn by whole steps (blitWhole). */
    const DEV = { w: 130, h: 104, big: 300 };
    function devicePicture(set, kind) {
      const key = 'dev|' + set + '|' + kind;
      if (!pics.has(key)) {
        const got = KW.world && KW.world.drawingOf ? KW.world.drawingOf(set, kind).kind : null, k = got || P.KINDS[kind] || P.KINDS.box;
        const N = DEV.big, big = document.createElement('canvas'); big.width = N; big.height = N;
        const bc = big.getContext('2d');
        onGrid(bc, () => k.draw(N / 2, N * 0.7, 1200, true));
        const px = bc.getImageData(0, 0, N, N).data;
        let x0 = N, y0 = N, x1 = 0, y1 = 0;
        for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (px[(y * N + x) * 4 + 3] > 8) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
        const W = DEV.w, H = DEV.h, cx = Math.round((x0 + x1) / 2), cy = Math.round((y0 + y1) / 2);
        const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
        cv.getContext('2d').drawImage(big, cx - W / 2, cy - H / 2, W, H, 0, 0, W, H);
        pics.set(key, cv);
      }
      return pics.get(key);
    }
    function buildWorld(list, prev, r) {
      // the line of the world chosen goes with the choice it tells of, and after its UNDO stays without it
      const said = undoLine(WORLD_UNDO);
      if (st.notes.world && !worldAlone(st.world)) st.notes.world = '';
      const cat = store.catalogue(), pack = K.basePack(), labels = wordLabels(), ids = Object.keys(cat.worlds), cur = r.values.look.world, dflt = store.fallback().values.look.world;
      list.appendChild(el('p', 'kws-intro', 'A world sets every part at once: ' + lower(pageLabel('knight')) + ', ' + lower(pageLabel('monarch')) +
        ', the scenes, the cast, the devices and the words. A part changed on a later page is kept over the world.'));
      const wr = row('world', 'World', ids.map(id => {
        const cv = el('canvas'); cv.dataset.world = id;
        return { id, node: cv, name: cat.worlds[id].name, sub: id === dflt ? 'Default' : '', kind: 'world', label: cat.worlds[id].name + ' world' };
      }), cur, worldTap, hookNote(r, 'look', 'world'));
      wr.classList.add('kws-worlds');
      if (said) { const note = wr.querySelector('.kws-note'); note.textContent = ''; note.appendChild(said); }
      list.appendChild(wr);
      if (ids.length === 1) list.appendChild(el('p', 'kws-intro kws-after', 'More worlds show here once their packs are loaded.'));

      const diff = changedParts(r, store.parts(cur));
      list.appendChild(el('p', 'kws-intro kws-head2', 'Changed from the ' + worldNamed(cur) + ' world'));
      if (!diff.length) list.appendChild(el('p', 'kws-line kws-calm', 'Nothing: every part is the world\'s.'));
      for (const d of diff) {
        const note = d.from === 'hook' ? HOOK_NOTE : d.from === 'defaults' ? '' : 'Chosen on the ' + pageOf(d.sec, d.k) + ' page.';
        const rr = row('part:' + d.sec + '.' + d.k, partLabel(d.sec, d.k, labels), [
          chipOf(d.sec, d.k, d.v, { id: 'now', sub: d.from === 'defaults' ? 'Default' : '' }),
          chipOf(d.sec, d.k, d.own, { id: 'own', sub: 'The world\'s' })
        ], 'now', id => { if (id === 'own') backToWorld(d.sec, d.k); }, note);
        rr.classList.add('kws-diff');
        list.appendChild(rr);
      }
      const dev = deviceRows(cat, r);
      if (dev) {
        list.appendChild(el('p', 'kws-intro kws-head2', 'Devices, kind by kind'));
        list.appendChild(el('p', 'kws-intro', 'The world brings ' + named('look', 'props', dev.world) + '. Each kind may come from any device set loaded.'));
        for (const x of dev.rows) {
          list.appendChild(row('kind:' + x.kind, x.label, x.choices.map(c => {
            const cv = el('canvas'); cv.dataset.device = c.id + '|' + x.kind;
            return { id: c.id, node: cv, name: c.name, kind: 'device' };
          }), x.cur, set => {
            const next = devicesAfter(store.now(), x.kind, set);
            if (Object.keys(next).length) store.choose('look', 'devices', next); else store.clear('look', 'devices');
          }, x.from === 'hook' ? HOOK_NOTE : ''));
        }
      }
      // the world the page falls back to, with what config.toml sets on this page beside it
      const f = store.fallback('look', LOOK_PAGES.world), fd = changedParts(f, store.parts(f.values.look.world)).filter(d => d.from === 'defaults' && d.sec === 'look' && LOOK_PAGES.world.includes(d.k));
      const words = 'the ' + worldNamed(f.values.look.world) + ' world' + (fd.length ? ' with ' + listed(fd.map(d => partWords(d, pack, cat, labels))) : '') + '. A part chosen on another page stays as it is';
      list.appendChild(lookReset(r, 'world', 'world', 'The world is', () => words));
    }

    /* ---- A part row from every loaded world
       The row of a part as knightRows and the others give it (KW.settings.screen): each world's
       choices after the world's name, the world in use's first and with no name; a mark by the
       label and a line in blue when the part is not the world in use's own; and the amber line of
       a part that cannot be used where it is chosen, or the address's note. */
    /* A swatch's colours: the base pack's by its short name, another pack's by its long name. */
    function swatchFill(set, id) {
      const pack = K.basePack(), e = isLong(id) ? (KW.world && KW.world.swatchOf ? KW.world.swatchOf(set, id) : null)
        : pack && pack.swatches[set] && pack.swatches[set][id] ? pack.swatches[set][id].entries : null;
      return e ? bandsCss(e) : '';
    }
    function partRowEl(x, r, pick, note) {
      const v = r.values.look, flat = [];
      for (const g of x.groups) for (const c of g.choices) {
        const o = { id: c.id, name: c.name, sub: c.sub, off: c.off, offNote: c.offNote };
        if (c.kind === 'swatch') {
          if (c.drawn) { const own = KW.scenes.court.drawn(v.monarch)[x.k === 'monarch_hair' ? 'hair' : 'robe']; o.fill = own.length ? bandsCss(Object.assign({}, own)) : ''; }
          else o.fill = swatchFill(c.set, c.id);
        } else if (c.kind === 'pic') { const cv = el('canvas'); cv.dataset.mon = c.id; Object.assign(o, { node: cv, kind: 'pic' }); }
        else if (c.kind === 'pet') { const cv = el('canvas'); cv.dataset.pet = x.k === 'pet_coat' ? v.pet + '|' + c.id : c.id + '|' + (c.id === v.pet ? v.pet_coat : ''); Object.assign(o, { node: cv, kind: 'pet' }); }
        else if (c.kind === 'foe' || c.kind === 'critter') { const cv = el('canvas'); cv.dataset[c.kind] = c.id; Object.assign(o, { node: cv, kind: c.kind }); }
        else if (c.kind === 'scene') { const cv = el('canvas'); cv.dataset.scene = c.id; Object.assign(o, { node: cv, kind: 'scene' }); }
        else Object.assign(o, { chip: c.chip, kind: c.kind });
        flat.push(o);
      }
      const rr = row(x.key, x.label, flat, x.cur, pick, x.warn || note);
      // each other world's choices after its name
      for (const g of x.groups) {
        if (g.world === null || g.world === v.world || !g.choices.length) continue;
        const b = rr.querySelector('[data-focus="' + x.key + '=' + g.choices[0].id + '"]');
        if (b) b.parentNode.insertBefore(el('span', 'kws-wtag', g.name), b);
      }
      if (x.changed) { rr.classList.add('kws-changed'); rr.appendChild(el('div', 'kws-note kws-differs', changedLine(x, r, store.catalogue()))); }
      return rr;
    }
    /* A foe standing and a pest hovering, from the cast, for their rows. */
    function foePicture(id) {
      const key = 'foe|' + id;
      if (!pics.has(key)) {
        // 168 by 252, the card's shape, with room for the goblin's club, which reaches 82 left of its feet
        const set = (KW.cast && KW.cast.foes) || P.FOES || {}, f = set[id] || set.goblin, cv = document.createElement('canvas'); cv.width = 168; cv.height = 252;
        if (f) { const sp = f.pose('stand'); cv.getContext('2d').drawImage(sp, 84 - f.anchor[0], 244 - f.anchor[1]); }
        pics.set(key, cv);
      }
      return pics.get(key);
    }
    function critterPicture(id) {
      const key = 'critter|' + id;
      if (!pics.has(key)) {
        const set = (KW.cast && KW.cast.critters) || P.CRITTERS || {}, c = set[id] || set.fly, cv = document.createElement('canvas'); cv.width = 40; cv.height = 30;
        if (c) onGrid(cv.getContext('2d'), () => c.draw(20, 17, 0));
        pics.set(key, cv);
      }
      return pics.get(key);
    }

    /* ---- The Decorate page --------------------------------------------------------------------------
       The household's decorations in the world in use (docs/display.md, The Decorate page): a scene
       with its decor places, under it the scene's name between two arrows, the two resets
       and the tray of the stores; over it the line that says what to do and what was done. An item is dragged from the tray to a place, from a place to another or off the scene
       to the stores; or chosen by a tap, and put up by a tap on a lit place. Each change is one write
       of the keep (store.setKeep); with the address's dc=, one change of what it places, which this
       display alone shows (o.keep: entry(world) and set(world, entry)). o.decorate holds the
       address's ds=, dp= and dg=, taken the first time the page is built. */
    const DRAG_PX = 8, NOTE_MS = 4000;
    const keepHook = isObj(o.keep) ? o.keep : null;
    // show asks the tray for the page that has what is in hand; by says what of the Bestiary tab opened
    // the trophy wall, { key, top }, and is null when the scene's door did; pressed holds the pointers
    // down on an item or a place, and handledAt is when the last one lifted had been dealt with
    const dc = { scene: null, wall: false, by: null, key: '', pick: null, show: false, drag: null, press: null, pressed: new Set(), handledAt: -1e9, page: 0, note: '', noteAt: 0, ask: '', from: '', hooks: isObj(o.decorate) ? o.decorate : null, P: null, renders: 0 };
    const ghost = el('canvas', 'kdc-ghost'); ghost.hidden = true; kws.appendChild(ghost);
    const layoutNow = () => layoutOf(q => !!(window.matchMedia && window.matchMedia(q).matches)), onPhone = () => ['phone', 'flat'].includes(layoutNow());
    const decOf = d => (KW.world && KW.world.decorationOf ? KW.world.decorationOf(d) : null);
    /* The world in use's decorations: { world, pack, free, layout, knight, own, fits, isTrophy,
       trophies, first } (see decorate). free is what the world owns, what the realm bought first, newest first; own is the
       layout its pack gives, each scene as KW.scenes names it and each item by its long name;
       layout is own, or none with dc=, which places exactly what it names; knight is where the
       knight has put what it bought in this world. With the realm off, what was bought is owned
       and placed all the same. The trophies earned are in free too, after the rest, by the drawing the
       world or the owner's entry has of each; first is those that hang with nothing of the owner's,
       and with dc= none hang by themselves. */
    function decorWorld() {
      const W = KW.world, k = W.keep, wd = store.catalogue().worlds[k.world] || {}, pack = typeof wd.pack === 'string' ? wd.pack : 'kw.medieval';
      const pre = isObj(wd.preset) && isObj(wd.preset.keep) && isObj(wd.preset.keep.layout) ? wd.preset.keep.layout : {}, own = {};
      for (const s of Object.keys(pre)) {
        const scene = pack === 'kw.medieval' ? s : pack + '/' + s;
        for (const p of Object.keys(isObj(pre[s]) ? pre[s] : {})) (own[scene] = own[scene] || {})[p] = pack + '/' + pre[s][p];
      }
      const fits = (d, s, p) => { const pl = W.decorPlaces(s); return !!(pl && has(pl, p) && KW.pack.fitsPlace(decOf(d), pl[p])); };
      const R = typeof o.realm === 'function' ? o.realm() : null;
      // a season's item (format 1.10) is never owned, whatever a realm says
      const bought = !R ? [] : (R.on && R.open === true ? W.priced() : (R.owned || []).slice().reverse()).filter(d => !k.free.includes(d) && decOf(d) && !decOf(d).lent);
      const knight = R && isObj(R.knight) && isObj(R.knight[k.world]) ? R.knight[k.world] : {};
      const isTrophy = d => { const dec = decOf(d); return !!(dec && typeof dec.milestone === 'string'); }, at = k.trophies ? k.trophies.scene : null;
      const won = at && typeof W.trophyOf === 'function' && R && Array.isArray(R.trophies) ? R.trophies.map(m => ({ id: m.id, long: W.trophyOf(m.id, k.world) })) : [];
      const wall = at ? { scene: at, places: Object.keys(W.decorPlaces(at)).filter(p => W.decorPlaces(at)[p].kind === 'trophy') } : null;
      const trophies = entry => { const h = wall ? W.trophiesHung(won, wall, entry) : {}; return Object.keys(h).length ? { [at]: h } : {}; };
      const e = entryOf(k.world) || {}, named = Object.values(isObj(e.placed) ? e.placed : {}).flatMap(x => Object.values(x)).concat(e.away || []).filter(d => isTrophy(d) && won.some(m => m.id === decOf(d).milestone));
      const mine = won.map(m => m.long).filter(Boolean).concat(named).filter((d, i, a) => a.indexOf(d) === i);
      return { world: k.world, pack, free: bought.concat(k.free, mine), layout: keepHook ? {} : own, knight, own, fits,
        isTrophy, trophies: keepHook ? () => ({}) : trophies, first: trophies(null) };
    }
    const entryOf = world => (keepHook ? keepHook.entry(world) : store.now().keep[world] || null);
    function dropNote(text) { dc.note = text; dc.noteAt = performance.now(); dc.ask = false; }
    /* Runs fn, which may change the keep and so render the page through the store's listener, and
       renders it when it did not. */
    function thenRender(fn) { const n = dc.renders; fn(); if (dc.renders === n) render(); }
    /* One change, op (see decorate), with the line that says what it did. */
    function decorWrite(op, line) {
      const w = decorWorld(), next = decorate(entryOf(w.world), op, w);
      let kept = true;
      dropNote(line);
      thenRender(() => { if (keepHook) keepHook.set(w.world, next); else kept = store.setKeep(w.world, next) !== false; });
      if (!kept) { dropNote(decorLines.unsaved); render(); }
    }
    /* The key of the undo of the world's reset: each world keeps its own. */
    const keepKey = world => 'keep|' + world;
    /* A reset of the keep to next, the world's entry or null, with the line that says what it did
       and its UNDO, which puts back the entry that was there. A reset the store refuses says so. */
    function decorReset(next, line) {
      const w = decorWorld(), was = entryOf(w.world), key = keepKey(w.world);
      let kept = true;
      dc.pick = null; dropNote('');
      if (same(was, next) || (!was && !next)) { render(); return; }
      thenRender(() => {
        if (!keepHook) { keepUndo(key, line, () => { kept = store.setKeep(w.world, next) !== false; }); return; }
        st.undos[key] = { text: line, ok: () => same(keepHook.entry(w.world), next), back: () => keepHook.set(w.world, was), until: performance.now() + UNDO_MS };
        keepHook.set(w.world, next);
      });
      if (!kept) { dropNote(decorLines.unsaved); render(); return; }
      toUndo(key);
    }
    /* Puts the scene on screen back to the world's layout, every other scene left as it is. */
    function decorScene() {
      const P = dc.P, w = decorWorld(), was = entryOf(w.world), next = decorSceneBack(was, P.scene, w) || (keepHook ? { placed: {}, away: [] } : null);
      dc.from = 'dc|reset';
      const before = P.lay, lay = decorLayout(next, w), after = Object.fromEntries(Object.entries(lay[P.scene] || {}).filter(([, d]) => !w.isTrophy(d))), up = Object.values(after);
      if (same(before, after) && same(was || null, next)) { dc.pick = null; dropNote(decorLines.sceneSame(P.title)); render(); return; }
      // what of the scene's own is up in another scene, where it stays
      const away = Object.values(w.own[P.scene] || {}).filter(d => !up.includes(d)).map(d => ({ d, at: decorWhere(lay, d) })).find(x => x.at);
      const stays = away ? { dec: decOf(away.d), scene: away.at[0], title: sceneTitle(away.at[0], store.catalogue()) } : null;
      decorReset(next, decorLines.sceneBack(P.title, stays, Object.values(before).filter(d => !decorWhere(lay, d)).length));
    }
    /* The trophies as earned, whatever the owner hung or put away; every other decoration stays as it
       is. Where dc= sets the layout, those that would hang by themselves are placed by name. */
    function decorEarned() {
      const w = decorWorld(), was = entryOf(w.world), P = dc.P, left = decorate(was, { earned: true }, w), T = KW.bestiaryPage.WORDS;
      const next = keepHook ? joined(left || { placed: {}, away: [] }, { placed: w.first, away: [] }) : left, then = w.first[P.scene] || {};
      dc.from = 'dc|earned';
      if (same(Object.assign({}, then, P.lay), then) && Object.keys(P.lay).length === Object.keys(then).length && same(was || null, next)) { dc.pick = null; dropNote(undoOf(keepKey(w.world)) ? '' : T.earnedSame); render(); return; }
      decorReset(next, T.earned(Object.keys(then).length));
    }
    /* Every scene as the world sets it, with dc=, and the trophies as earned. */
    const everyEntry = w => ({ placed: joined({ placed: w.own, away: [] }, { placed: w.first, away: [] }).placed });
    const ownTrophies = w => { const t = partOf(entryOf(w.world), w, true); return t.away.length > 0 || Object.keys(t.placed).length > 0; };
    /* Asks whether to put every scene back, unless each is as the world sets it already. */
    function decorAsk() {
      const w = decorWorld(), was = entryOf(w.world);
      dc.pick = null; dc.from = 'dc|every'; dc.askWon = ownTrophies(w);
      // the upgrades owned and put away in this world, which the reset brings back up
      dc.askUp = upgrades().filter(u => ownsUp(u) && was && Array.isArray(was.away) && was.away.includes(u.long)).map(u => u.name);
      if (keepHook ? same(was, everyEntry(w)) : !was) dropNote(decorLines.everySame); else { dropNote(''); dc.ask = w.world; }
      render();
      // the safe answer takes the keyboard
      if (dc.ask) focusFirst(['dc|no']);
    }
    const decorEvery = () => { const w = decorWorld(); decorReset(keepHook ? everyEntry(w) : null, ownTrophies(w) ? decorLines.everyWon : decorLines.every); };
    /* The line for the item d in hand from the stores: where it may go, or why it may not. */
    const decorHand = (dec, title, places, lay) => { const room = decorRoom(places, lay, p => KW.pack.fitsPlace(dec, places[p])); return room === 'free' ? decorLines.chosen(dec) : decorLines.room(room, dec, title); };
    /* The scene without its decorations, as the Scenes page draws it, with the upgrades up in a
       picture (KW.world.upgrades.up: owned, or the realm open, and not put away), painted once for
       each mix of them and kept. */
    function barePicture(name, helmetIndoors) {
      const up = upNow();
      return picture('bare|' + name + '|' + helmetIndoors + '|u:' + up.join(',') + tallyKey(), () => KW.world.withoutDecor(() => {
        const sc = KW.scenes[name], o2 = K.pose('idle', 2300);
        o2.x = sc.spot * U; o2.floor = V.HFL; o2.helmet = helmetIndoors ? true : sc.helmet !== false; if (sc.sword === false) o2.sword = false;
        const s = sceneState(sc, o2, { id: 'a', skin: null, hair: null, robe: null });
        if (sc.paint) sc.paint(s); sc.draw(2300, s); K.draw(o2);
      }, up));
    }
    /* The scenes that are bought the Decorate page lists beside the rest: each open in a picture
       (KW.world.opened), and the one on screen while it is owned and put away, so that its switch
       stays under the finger that pressed it. */
    function boughtShown() {
      const open = openedNow(), here = openerOf(dc.scene);
      return here && ownsUp(here) && has(KW.scenes, here.scene) && !open.includes(here.scene) ? open.concat([here.scene]) : open;
    }
    /* A switch for the upgrade u, owned: "Four-poster bed: up" or "put away", or for a scene that is
       bought, "Tavern: open" or "put away". It writes the world's away (setUp), and the picture over
       it changes with it. */
    function upSwitch(u, cls, title) {
      const on = !awayNow().has(u.long), b = el('button', 'kws-btn kdc-up ' + cls + (on ? ' on' : ''), u.name + ': ' + (on ? (u.opens ? 'open' : 'up') : 'put away'));
      b.type = 'button'; b.dataset.focus = 'dc|up.' + u.long;
      b.setAttribute('role', 'switch'); b.setAttribute('aria-checked', String(on));
      b.addEventListener('click', () => {
        const line = on ? u.name + ' is put away.' : u.opens ? u.name + ' is open.' : u.name + ' is up ' + onIn(u.scene) + lowerFirst(title) + '.';
        let kept = true;
        dc.pick = null; dropNote(line);
        thenRender(() => { kept = setUp(u.long, !on); });
        if (!kept) { dropNote(decorLines.unsaved); render(); }
      });
      return b;
    }
    function buildDecorate(box, _prev, r, head) {
      const W = KW.world;
      dc.P = null;
      if (!W || !W.status || !W.status.pack || !W.keep || typeof W.decorPlaces !== 'function') { box.appendChild(el('p', 'kws-line', decorLines.code)); return; }
      const scenes = decorScenes(Object.keys(KW.scenes).concat(boughtShown()), n => W.decorPlaces(n)), walled = hasWall();
      // the trophy wall: the scene's trophy places closer to, with the trophies alone in the tray
      if (!walled) leaveWall();
      const wall = dc.wall, BP = KW.bestiaryPage, won = wall || walled ? W.keep.trophies : null;
      if (!scenes.length && !wall) { box.appendChild(el('p', 'kws-line', decorLines.bare)); return; }
      const hooks = dc.hooks, w = decorWorld(), long = id => (typeof id === 'string' && id.indexOf('/') < 0 ? w.pack + '/' + id : id);
      dc.hooks = null;
      if (hooks && scenes.includes(hooks.scene)) dc.scene = hooks.scene;
      if (wall) dc.scene = won.scene;
      else if (!scenes.includes(dc.scene)) { const shown = KW.engine && KW.engine.scene ? KW.engine.scene() : ''; dc.scene = scenes.includes(shown) ? shown : scenes[0]; }
      // on the page itself a trophy place has no button, one door standing for them all, and on the
      // wall no other place has; what is in those is drawn and stays as it is
      const scene = dc.scene, inScene = W.decorPlaces(scene), places = wall ? Object.fromEntries(Object.entries(inScene).filter(([, pl]) => pl.kind === 'trophy')) : openPlaces(inScene);
      const ids = Object.keys(places), title = wall ? 'The trophy wall' : sceneTitle(scene, store.catalogue()), all = W.keep.placed[scene] || {};
      // what the season put up (KW.world.keep.lent) is none of the household's: it is drawn lighter, and
      // a decoration place that holds it is free, its button a free place's
      const season = isObj(W.keep.lent) ? W.keep.lent : null, lentIn = season && isObj(season.placed[scene]) ? season.placed[scene] : {};
      const lay = {}, others = [], lent = {};
      for (const p of Object.keys(all)) {
        if (lentIn[p] === all[p]) lent[p] = { d: all[p], pl: inScene[p], free: has(places, p) };
        else if (has(places, p)) lay[p] = all[p]; else others.push({ d: all[p], pl: inScene[p] });
      }
      const stores = (wall ? won.stores : W.keep.stores).filter(d => decOf(d)), at = d => ids.find(p => lay[p] === d) || null;
      dc.key = keepNow();
      // what is in hand, where it is now: another display may have moved it
      const nameOf = d => decOf(d).name;
      // the line for the item d in hand, from the place from or from the stores
      const handLine = (d, from) => (wall ? (from ? BP.WORDS.picked(nameOf(d), stores.length > 0) : BP.WORDS.chosen(nameOf(d))) : from ? decorLines.picked(decOf(d), stores.length > 0) : decorHand(decOf(d), title, places, lay));
      const take = (d, from) => { dc.pick = { id: d, from }; dc.show = true; dropNote(handLine(d, from)); };
      if (dc.pick) {
        const from = at(dc.pick.id);
        if (!from && !stores.includes(dc.pick.id)) { dc.pick = null; dc.note = ''; } else if (from !== dc.pick.from) take(dc.pick.id, from);
      }
      // dp= chooses an item, as a tap would: one in the stores, or one up in this scene
      if (hooks && typeof hooks.pick === 'string') { const d = long(hooks.pick), from = at(d); if (from || stores.includes(d)) take(d, from); }
      // over the scene, beside the realm's tabs where there are any, the line that says what to do or
      // what was done, so that it covers no place; its row is there whether or not it says anything
      if (!head) { head = el('div', 'kdc-head'); box.appendChild(head); }
      const note = el('div', 'kdc-note'), said = el('span'), undoB = undoButton(keepKey(w.world));
      said.setAttribute('role', 'status'); note.appendChild(said); head.appendChild(note);
      const answer = (text, fn) => { const b = el('button', 'kws-btn', text); b.type = 'button'; b.dataset.focus = 'dc|' + text.toLowerCase(); b.addEventListener('click', fn); note.appendChild(b); };
      if (dc.ask) { answer('YES', decorEvery); answer('NO', () => { dc.ask = false; render(); }); } else note.appendChild(undoB);
      // the scene, at the largest size the stage holds, centred, its top at the stage's top
      const stage = el('div', 'kdc-stage' + (wall ? ' kbs-wall' : '')), pic = el('div', 'kdc-pic'), cv = el('canvas');
      cv.width = V.HW; cv.height = V.HH;
      // a tap on the picture itself, not on a place, may be on an item of the season (lentTap)
      cv.addEventListener('click', lentTap);
      pic.appendChild(cv); stage.appendChild(pic); box.appendChild(stage);
      // the upgrades owned in the scene, each with its switch: over the tray, and for a scene that is
      // bought, its own on its picture
      const ups = wall ? [] : upgrades().filter(u => u.scene === scene && ownsUp(u));
      for (const u of ups.filter(x => x.opens)) pic.appendChild(upSwitch(u, 'kdc-upon', title));
      if (ups.some(x => !x.opens)) {
        const upRowEl = el('div', 'kdc-ups');
        for (const u of ups.filter(x => !x.opens)) upRowEl.appendChild(upSwitch(u, '', title));
        box.appendChild(upRowEl);
      }
      // the bar: the scene's name between the arrows, the two resets under them, the tray beside
      const bar = el('div', 'kdc-bar' + (wall ? ' kbs-wallbar' : '')), step = el('div', 'kdc-step'), row = el('div', 'kdc-steprow');
      const button = (cls, text, focus, label) => { const b = el('button', cls, text); b.type = 'button'; b.dataset.focus = 'dc|' + focus; if (label) b.setAttribute('aria-label', label); return b; };
      const turn = d => { dc.scene = scenes[(scenes.indexOf(scene) + d + scenes.length) % scenes.length]; dc.pick = null; dc.page = 0; dc.ask = false; dc.note = ''; render(); };
      const before = button('kws-btn', '◀', 'before', 'The scene before'), after = button('kws-btn', '▶', 'after', 'The next scene');
      before.addEventListener('click', () => turn(-1)); after.addEventListener('click', () => turn(1));
      const name = el('div', 'kdc-name');
      name.appendChild(el('span', null, wall ? 'TROPHY WALL' : title.toUpperCase()));
      name.appendChild(el('small', null, ids.filter(p => !has(lay, p)).length + ' of ' + ids.length + ' free'));
      const back = button('kws-btn kbs-back', '◀ BACK', 'back', 'Back to ' + (dc.by ? 'the bestiary' : lower(sceneTitle(scene, store.catalogue()))));
      back.addEventListener('click', backFromWall);
      if (wall) row.append(back, name); else row.append(before, name, after);
      const resets = el('div', 'kdc-resets'), one = button('kws-btn kdc-reset', 'AS THE WORLD SETS IT', 'reset', title + ' as the world sets it'), every = button('kws-btn kdc-reset kdc-every', 'EVERY SCENE', 'every', 'Every scene as the world sets it');
      one.addEventListener('click', decorScene); every.addEventListener('click', decorAsk);
      const earned = button('kws-btn kdc-reset', 'AS EARNED', 'earned', 'The trophies as earned, the first six up');
      earned.addEventListener('click', decorEarned);
      if (wall) resets.appendChild(earned); else resets.append(one, every);
      step.append(row, resets);
      const tray = el('div', 'kdc-tray'), tl = el('div', 'kdc-tlabel'), tiles = el('div', 'kdc-tiles');
      tray.append(tl, tiles); bar.append(step, tray); box.appendChild(bar);
      // the places: a button each, its touch area about the place's box (fitScene)
      const btns = {};
      ids.forEach((p, i) => {
        const pl = places[p], b = button('kdc-place', null, 'place.' + p), ring = el('i');
        b.appendChild(ring);
        const what = () => (lay[p] ? { id: lay[p], from: p } : { place: p });
        b.addEventListener('pointerdown', e => press(e, what()));
        b.addEventListener('click', () => tap(what()));
        pic.appendChild(b); btns[p] = { b, ring, i, pl };
      });
      const P = { wall, scene, places, stage, pic, btns, door: walled && !wall && scene === won.scene ? wallDoor(inScene, button) : null };
      if (P.door) pic.appendChild(P.door.b);
      fitScene(P);
      // the tray: the stores' label, or the button that puts a chosen placed item away; the tiles,
      // a page at a time, with arrows when they do not fit
      if (dc.pick && dc.pick.from) {
        const away = button('kws-btn kdc-away', 'PUT AWAY', 'away');
        away.addEventListener('click', () => { const d = dc.pick.id; dc.pick = null; decorWrite({ away: d }, wall ? BP.WORDS.away(nameOf(d)) : decorLines.away(decOf(d))); });
        tl.classList.add('wide'); tl.appendChild(away);
        if (stores.length) tl.appendChild(el('span', null, 'or swap for'));
      } else {
        tl.appendChild(el('b', null, 'IN THE STORES'));
        tl.appendChild(document.createTextNode(stores.length ? stores.length + (stores.length === 1 ? ' item' : ' items') : 'empty'));
      }
      // on a phone the arrows stand in the label's line, which leaves the tiles the tray's whole width
      const phone = onPhone(), { tile, chip, gap } = traySizes(), per = trayPer(stores.length, tiles.getBoundingClientRect().width, tile, gap, phone ? -gap : TOUCH), arrows = phone ? tl : tiles;
      const pages = Math.max(1, Math.ceil(stores.length / per));
      // what has just been taken in hand from elsewhere is on the page shown
      if (dc.show && dc.pick && !dc.pick.from) dc.page = Math.floor(stores.indexOf(dc.pick.id) / per);
      dc.show = false;
      dc.page = Math.max(0, Math.min(dc.page, pages - 1));
      const arrow = (text, focus, label, d, off) => { const b = button('kws-btn kdc-page', text, focus, label); b.disabled = off; b.addEventListener('click', () => { dc.page += d; render(); }); return b; };
      if (pages > 1) arrows.appendChild(arrow('◀', 'less', 'The items before', -1, dc.page === 0));
      // everything up: said only of a world that owns something
      if (wall && !stores.length) tiles.appendChild(el('p', 'kws-line', Object.keys(lay).length ? BP.WORDS.empty : BP.WORDS.nothing));
      else if (!stores.length && w.free.some(d => !w.isTrophy(d))) tiles.appendChild(el('p', 'kws-line', decorLines.empty));
      const tileEls = {};
      for (const d of stores.slice(dc.page * per, dc.page * per + per)) {
        const dec = decOf(d), t = button('kws-opt kdc-tile', null, 'tile.' + d), ch = el('span', 'chip'), c = el('canvas'), on = !!(dc.pick && dc.pick.id === d && !dc.pick.from);
        ch.appendChild(c); t.append(ch, el('span', 'name', dec.name));
        t.setAttribute('aria-label', wall ? dec.name + '.' : dec.name + ': it ' + decorKinds(dec.fits) + ', ' + boxWords(dec.box) + '.');
        t.setAttribute('aria-pressed', String(on)); if (on) t.classList.add('on');
        // with a placed item in hand, a tap on a tile swaps the two: one its place does not take is dimmed
        if (dc.pick && dc.pick.from && !w.fits(d, scene, dc.pick.from)) t.classList.add('nofit');
        t.addEventListener('pointerdown', e => press(e, { id: d, from: null }));
        t.addEventListener('click', () => tap({ id: d, from: null }));
        tiles.appendChild(t); tileEls[d] = { t, c };
      }
      if (pages > 1) arrows.appendChild(arrow('▶', 'more', 'The next items', 1, dc.page === pages - 1));
      dc.P = Object.assign(P, { title, lay, others, lent, season: wall || !Object.keys(lent).length ? '' : seasonLines.here(season), lentLine: p => seasonLines.tap(season, lent[p].free),
        tiles: tileEls, tray, cv, note, said, undoB, world: w.world, chip, handLine, helmet: r.values.display.helmet_indoors, fits: w.fits });
      // dg= holds an item at a point of the grid, as a drag would: one up in this scene, lifted from
      // its place, or one in the stores; a point off the grid is off the scene
      if (hooks && isObj(hooks.drag)) {
        const d = long(hooks.drag.id), from = at(d);
        if (from || stores.includes(d)) { const pr = pic.getBoundingClientRect(); dc.pick = null; dc.drag = { id: d, from, target: undefined }; dragTo(pr.left + (hooks.drag.x - P.view.x) * P.s, pr.top + (hooks.drag.y - P.view.y) * P.s); }
      }
      decorClasses(); sayDecor();
    }
    const traySizes = () => TRAY[onPhone() ? 'phone' : layoutNow()];
    /* Sizes the scene to the room its stage has now, with the buttons over it: P.view is the part of
       the grid shown, all of it or the trophy wall's, and P.s its scale. */
    function fitScene(P) {
      const rs = P.stage.getBoundingClientRect(), whole = { x: 0, y: 0, w: V.HW, h: V.HH, s: Math.max(0.1, Math.min(rs.width / V.HW, rs.height / V.HH)) };
      const v = P.wall ? KW.bestiaryPage.viewOf(P.scene, Object.values(P.places).map(placeBox), rs.width, rs.height, TOUCH, [V.HW, V.HH]) : whole, s = v.s;
      const put = (e, left, top, width, height) => Object.assign(e.style, { left: left + 'px', top: top + 'px', width: width + 'px', height: height + 'px' });
      P.view = v; P.s = s;
      put(P.pic, (rs.width - v.w * s) / 2, 0, v.w * s, v.h * s);
      for (const { b, ring, pl } of Object.values(P.btns)) {
        const a = touchArea(pl, s);
        put(b, a.left - v.x * s, a.top - v.y * s, a.width, a.height);
        put(ring, a.inner.left, a.inner.top, a.inner.width, a.inner.height);
      }
      if (P.door) put(P.door.b, ...P.door.area(s));
    }
    /* The window's new size while an item is pressed: the scene and its buttons are sized in place, so
       that the button pressed stays in the page, and the page is built again once the press ends. Where
       the pointer was says nothing of where it is in a window that has turned, so a press counts its way
       from the next move (x is null until then). */
    function refit() {
      const P = dc.P;
      if (!P) return;
      fitScene(P); P.chip = traySizes().chip; dc.press.x = null;
      if (dc.drag) dragTo(dc.drag.x, dc.drag.y);
    }
    /* What the keep in use gives the Decorate page, as text, with the upgrades up: it is built again
       when that changes by something other than the keep's own writes, such as a trophy earned or an
       upgrade bought. */
    const keepNow = () => { const k = KW.world && KW.world.keep; return k ? JSON.stringify([k.world, k.placed, k.stores, k.trophies, k.lent || null, upNow(), upgrades().filter(ownsUp).map(u => u.long)]) : ''; };
    /* Whether the world in use has a trophy wall to show: places for them, and a household that has a
       bestiary or has earned one. */
    const hasWall = () => {
      const R = realmIn(), k = KW.world && KW.world.keep;
      return !!(KW.bestiaryPage && k && k.trophies && k.trophies.scene && R && (R.bestiary || (R.trophies || []).length));
    };
    /* Leaves the wall for the page itself, with nothing in hand. */
    function leaveWall() { if (dc.wall) { dc.wall = false; dc.by = null; dc.pick = null; dc.page = 0; dc.note = ''; } }
    /* BACK: to the Bestiary tab where that opened the wall, as it was scrolled and on the button that
       did, and else to the scene. */
    function backFromWall() {
      const by = realmOn() ? dc.by : null;
      leaveWall();
      if (by) rl.tab = 'bestiary';
      render();
      if (!by) return;
      const list = main.querySelector('.kws-list');
      if (list) list.scrollTop = by.top;
      focusFirst([by.key, 'bs|wall']);
    }
    /* Opens the Decorate page on the trophy wall, with the trophy d in hand or none; from says whether
       the Bestiary tab did. */
    function openWall(d, from) {
      const list = main.querySelector('.kws-list'), mile = d ? (decOf(d) || {}).milestone : null;
      dc.by = from ? { key: 'bs|' + (mile || 'wall'), top: list ? list.scrollTop : 0 } : null;
      rl.tab = 'decorate'; dc.wall = true; dc.hooks = d ? { pick: d } : null; dc.pick = null; dc.page = 0; dc.ask = ''; dc.note = '';
      render();
      if (d) focusFirst(['dc|tile.' + d]);
    }
    /* The one button over the scene's trophy places, which are too small and too close together there
       for a finger: the way to the trophy wall. { b, area(s) }, area its left, top, width and height at
       the scale s. */
    function wallDoor(inScene, button) {
      const boxes = Object.values(inScene).filter(pl => pl.kind === 'trophy').map(placeBox), b = button('kdc-place kbs-door', null, 'wall', 'The trophy wall: choose which six hang');
      const area = s => {
        const side = (i, f) => f(...boxes.map(q => q[i])) * s, x0 = side(0, Math.min) - 8, y0 = side(1, Math.min) - 4;
        return [x0, y0, Math.max(TOUCH, side(2, Math.max) + 8 - x0), Math.max(TOUCH, side(3, Math.max) + 4 - y0)];
      };
      b.append(el('i'), el('span', null, 'TROPHY WALL ▸'));
      b.addEventListener('click', () => openWall(null));
      return { b, area };
    }
    /* Each place's outline as what is in hand makes it (docs/display.md), its name for a screen reader, and
       the tray lit while a placed item is held off the scene. */
    function decorClasses() {
      const P = dc.P;
      if (!P) return;
      const hand = dc.drag || dc.pick, id = hand ? hand.id : null;
      for (const p of Object.keys(P.btns)) {
        const { b, i, pl } = P.btns[p], lifted = !!(dc.drag && dc.drag.from === p), free = !P.lay[p] || lifted, chosen = !dc.drag && dc.pick && dc.pick.from === p;
        b.className = 'kdc-place ' + (free ? 'free' : 'full');
        // on the trophy wall a full place takes the trophy in hand too
        if (id && (free || (P.wall && hand.from !== p))) b.classList.add(P.fits(id, P.scene, p) ? 'lit' : 'dim');
        if (dc.drag && dc.drag.target === p) b.classList.add('target');
        if (chosen) b.classList.add('picked');
        b.setAttribute('aria-label', decorLines.place(P.title, i + 1, pl, free ? null : decOf(P.lay[p])));
      }
      for (const d of Object.keys(P.tiles)) P.tiles[d].t.classList.toggle('lifted', !!(dc.drag && dc.drag.id === d && !dc.drag.from));
      P.tray.classList.toggle('over', !!(dc.drag && dc.drag.from && dc.drag.target === 'away'));
    }
    /* ---- Pressing, dragging and tapping. A press becomes a drag past DRAG_PX; lifted before, it is
       a tap. The pointer is followed on the window, so that the press's own button may be built
       again under it. A second finger is ignored while the first is down. The browser's click comes
       after a press was handled and the page built again, so it would land on whatever is there by
       then: it is stopped (handled, and the window's click listener below). A click with no press
       before it, a keyboard's or a screen reader's, reaches its button and is a tap. */
    const HANDLED_MS = 500;
    const handled = e => e.detail !== 0 && performance.now() - dc.handledAt < HANDLED_MS;
    function press(e, what) {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      e.preventDefault();
      dc.pressed.add(e.pointerId);
      if (dc.press && dc.press.pid !== e.pointerId && st.fingers.has(dc.press.pid)) return;
      dc.press = Object.assign({ x: e.clientX, y: e.clientY, pid: e.pointerId }, what);
      try { e.currentTarget.setPointerCapture(e.pointerId); } catch (err) { /* capture is a nicety */ }
    }
    /* The drag's item at the point (x, y) of the window: the nearest free place that takes it, from
       the middle of the item as it would stand there, anywhere on the scene; off the scene, 'away';
       on the scene with no place that takes it, null. On the trophy wall the nearest place, free or
       full. On a phone, where a swipe to scroll the page may begin on an item, only the tray puts it
       away, and anywhere else off the scene is 'back', which leaves it where it was. */
    const within = (box, x, y) => { const q = box.getBoundingClientRect(); return x >= q.left && x < q.right && y >= q.top && y < q.bottom; };
    function dragTo(x, y) {
      const P = dc.P, g = dc.drag;
      if (!P || !g) return;
      g.x = x; g.y = y;
      const rc = P.pic.getBoundingClientRect(), gx = P.view.x + (x - rc.left) / P.s, gy = P.view.y + (y - rc.top) / P.s, dec = decOf(g.id), v = P.view;
      const t = gx >= v.x && gy >= v.y && gx < v.x + v.w && gy < v.y + v.h ? snapPlace(P.places, dec.box, [gx, gy], p => (P.wall || !P.lay[p] || p === g.from) && P.fits(g.id, P.scene, p)) : !onPhone() || within(P.tray, x, y) ? 'away' : 'back';
      if (t !== g.target) { g.target = t; decorClasses(); }
    }
    window.addEventListener('pointermove', e => {
      const pr = dc.press;
      if (!pr || e.pointerId !== pr.pid) return;
      if (pr.x === null) { pr.x = e.clientX; pr.y = e.clientY; }
      if (!dc.drag && pr.id && Math.hypot(e.clientX - pr.x, e.clientY - pr.y) > DRAG_PX) { dc.drag = { id: pr.id, from: pr.from, target: undefined }; dc.pick = null; dc.note = ''; }
      if (dc.drag) { touch(); dragTo(e.clientX, e.clientY); }
    });
    function letUp(e) {
      const pr = dc.press;
      const ours = dc.pressed.delete(e.pointerId);
      if (pr && e.pointerId === pr.pid) {
        dc.press = null;
        if (e.type === 'pointercancel') { dc.drag = null; render(); }
        else if (dc.drag) { if (pr.x === null) dragTo(e.clientX, e.clientY); drop(); } else tap(pr);
      }
      // from the end of the work, since the click waits for it and a slow display takes a while
      if (ours) dc.handledAt = performance.now();
    }
    window.addEventListener('pointerup', letUp);
    window.addEventListener('pointercancel', letUp);
    function drop() {
      const g = dc.drag, P = dc.P, dec = decOf(g.id);
      dc.drag = null;
      if (g.target === 'back') { render(); return; }
      if (g.target === 'away') { if (g.from) { decorWrite({ away: g.id }, P.wall ? KW.bestiaryPage.WORDS.away(dec.name) : decorLines.away(dec)); return; } }
      else if (P.wall) { if (g.target && g.target !== g.from) { hangAt(g, g.target); return; } }
      else if (g.target) { if (g.target !== g.from) { decorWrite({ place: [P.scene, g.target, g.id] }, decorLines.up(dec, P.title, P.scene)); return; } }
      else dropNote(decorLines.room(decorRoom(P.places, P.lay, p => P.fits(g.id, P.scene, p)), dec, P.title));
      render();
    }
    function tap(pr) {
      const P = dc.P;
      if (!P) return;
      if (P.wall) { tapWall(pr); return; }
      if (pr.place) {
        // a free place: the item chosen goes up there, if the place takes it, over anything of the
        // season's; with nothing in hand, what the season has there says whose it is
        if (dc.pick) {
          const d = dc.pick.id, dec = decOf(d);
          if (P.fits(d, P.scene, pr.place)) { dc.pick = null; decorWrite({ place: [P.scene, pr.place, d] }, decorLines.up(dec, P.title, P.scene)); return; }
          dropNote(decorLines.refused(dec, P.places[pr.place]));
        } else if (has(P.lent, pr.place)) dropNote(P.lentLine(pr.place));
        render();
        return;
      }
      // a placed item in hand and a tap on a tile: the tile's item takes its place, if it fits
      if (dc.pick && dc.pick.from && !pr.from) {
        const at = dc.pick.from, dec = decOf(pr.id);
        if (P.fits(pr.id, P.scene, at)) { const was = decOf(dc.pick.id); dc.pick = null; decorWrite({ place: [P.scene, at, pr.id] }, decorLines.swapped(dec, was, P.title, P.scene)); return; }
        dropNote(decorLines.refused(dec, P.places[at]));
      } else if (dc.pick && dc.pick.id === pr.id && dc.pick.from === pr.from) { dc.pick = null; dc.note = ''; }
      else { dc.pick = { id: pr.id, from: pr.from }; dropNote(P.handLine(pr.id, pr.from)); }
      render();
    }
    /* A click on the scene's picture where no place's button is: on an item of the season's, the line
       that says whose it is, and nothing taken in hand. Its place, a lent one, has no button; a
       decoration place's button may not cover all of what the season put there. With an item in hand
       or a question asked, the line they have stays. */
    function lentTap(e) {
      const P = dc.P;
      if (!P || dc.drag || dc.pick || dc.ask || !Number.isFinite(e.clientX)) return;
      const rc = P.pic.getBoundingClientRect(), gx = P.view.x + (e.clientX - rc.left) / P.s, gy = P.view.y + (e.clientY - rc.top) / P.s;
      const p = Object.keys(P.lent).find(q => {
        const { d, pl } = P.lent[q], dec = decOf(d), o2 = dec && KW.pack.decorOrigin(dec, pl);
        return !!o2 && gx >= o2[0] - dec.box[0] / 2 && gx < o2[0] + dec.box[0] / 2 && gy >= o2[1] && gy < o2[1] + dec.box[1];
      });
      if (p === undefined) return;
      dropNote(P.lentLine(p)); render();
    }
    /* Hangs the trophy in hand, { id, from }, in the place p of the wall, and says where each went: what
       hung there goes to the place it came from, or to the stores. */
    function hangAt(hand, p) {
      const P = dc.P, T = KW.bestiaryPage.WORDS, now = decOf(hand.id).name, was = P.lay[p] ? decOf(P.lay[p]).name : '';
      decorWrite({ swap: [P.scene, p, hand.id] }, !was ? T.up(now) : hand.from ? T.changed(now, was) : T.swapped(now, was));
    }
    /* A tap on the trophy wall: a trophy is taken in hand, and the next place tapped, free or full,
       has it; with a hanging one in hand a trophy of the tray takes its place. The same one again is
       put down. */
    function tapWall(pr) {
      const P = dc.P, at = pr.from || pr.place || null, hand = dc.pick;
      if (at ? hand && hand.from !== at : hand && hand.from) { dc.pick = null; if (at) hangAt(hand, at); else hangAt({ id: pr.id, from: null }, hand.from); return; }
      if (hand && (hand.from === at && (at || hand.id === pr.id))) { dc.pick = null; dc.note = ''; }
      else if (pr.id) { dc.pick = { id: pr.id, from: pr.from }; dropNote(P.handLine(pr.id, pr.from)); }
      render();
    }
    /* Lets go of what is in hand: the drag, the item chosen, or the question asked. Returns whether
       anything was. */
    function letGo() {
      const had = !!(dc.drag || dc.pick || dc.ask);
      dc.press = null; dc.ask = false;
      if (!had) return false;
      // the note was about the item in hand, so it goes with it
      dc.drag = null; dc.pick = null; dc.note = ''; render();
      return true;
    }
    /* ---- Painting, every frame: the scene with what is up in it, the item a drag would put in a
       place at six tenths, the tiles and the item under the pointer. An item is drawn at one to the
       grid into a canvas of its own, then scaled. */
    const scratch = document.createElement('canvas'), zoom = document.createElement('canvas');
    function drawItem(dec, x, y, t) { KW.pack.drawDecoration(dec, 'still', x, y, t, D); KW.pack.drawDecoration(dec, 'moving', x, y, t, D); }
    function itemCanvas(dec, t) {
      const [w, h] = dec.box;
      if (scratch.width !== w || scratch.height !== h) { scratch.width = w; scratch.height = h; }
      const c = scratch.getContext('2d');
      c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, w, h);
      onGrid(c, () => { try { drawItem(dec, w / 2, 0, t); } catch (e) { /* an item that throws is the scene's to report */ } });
      return scratch;
    }
    /* The line: the question, what is said of the item in hand for as long as it is held, what was
       done for NOTE_MS, and else the last reset's, with its UNDO; nothing while an item is dragged.
       With none of those, what the season has put up in the scene, if anything, unboxed. */
    function sayDecor() {
      const P = dc.P;
      const note = dc.ask ? (dc.askUp && dc.askUp.length ? decorLines.everyAskUp(dc.askWon, dc.askUp) : dc.askWon ? decorLines.everyAskWon : decorLines.everyAsk) : dc.note && (dc.pick || performance.now() - dc.noteAt < NOTE_MS) ? dc.note : '', u = note || dc.drag ? null : undoOf(keepKey(P.world)), said = note || (u ? u.text : '');
      const text = said || (dc.drag ? '' : P.season);
      if (P.said.textContent !== text) { P.said.textContent = text; P.note.classList.toggle('on', !!said); }
      if (P.undoB.hidden !== !u) {
        P.undoB.hidden = !u;
        // a button that goes takes the keyboard's place with it
        if (!u && document.activeElement === P.undoB) focusFirst(focusAfter('undo|' + keepKey(P.world)));
      }
    }
    function paintDecor(ms) {
      const P = dc.P;
      if (!P || !P.cv.isConnected) { ghost.hidden = true; return; }
      // the wall is the same picture, drawn whole and its part then enlarged, so that no seam shows
      const t = ms / 1000, g = dc.drag, dpr = window.devicePixelRatio || 1, big = P.wall ? zoom : P.cv, c = big.getContext('2d');
      if (P.wall && (big.width !== V.HW || big.height !== V.HH)) { big.width = V.HW; big.height = V.HH; }
      c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, V.HW, V.HH);
      c.drawImage(barePicture(P.scene, P.helmet), 0, 0);
      // what the season put up, at half its alpha, as a whole so that its own alpha holds: none where a
      // drag would put something of the household's
      for (const p of Object.keys(P.lent)) {
        const { d, pl } = P.lent[p], dec = decOf(d);
        if (!dec || (g && g.target === p)) continue;
        const o2 = KW.pack.decorOrigin(dec, pl);
        c.globalAlpha = 0.5;
        try { c.drawImage(itemCanvas(dec, t), Math.round(o2[0] - dec.box[0] / 2), Math.round(o2[1])); } finally { c.globalAlpha = 1; }
      }
      onGrid(c, () => {
        for (const { d, pl } of P.others) {
          const dec = decOf(d), o2 = dec && KW.pack.decorOrigin(dec, pl);
          if (dec) try { drawItem(dec, o2[0], o2[1], t); } catch (e) { /* an item that throws is the scene's to report */ }
        }
        for (const p of Object.keys(P.lay)) {
          const dec = decOf(P.lay[p]);
          if ((g && (g.from === p || g.target === p)) || !dec || !has(P.places, p)) continue;
          const o2 = KW.pack.decorOrigin(dec, P.places[p]);
          try { drawItem(dec, o2[0], o2[1], t); } catch (e) { /* as above */ }
        }
        if (g && has(P.places, g.target)) {
          const dec = decOf(g.id), o2 = KW.pack.decorOrigin(dec, P.places[g.target]);
          D.alpha(0.6);
          try { drawItem(dec, o2[0], o2[1], t); } catch (e) { /* as above */ } finally { D.alpha(1); }
        }
      });
      if (P.wall) {
        const v = P.view, cw = Math.max(1, Math.round(v.w * v.s * dpr)), ch = Math.max(1, Math.round(v.h * v.s * dpr)), z = P.cv.getContext('2d');
        if (P.cv.width !== cw || P.cv.height !== ch) { P.cv.width = cw; P.cv.height = ch; }
        z.imageSmoothingEnabled = false; z.drawImage(big, v.x, v.y, v.w, v.h, 0, 0, cw, ch);
      }
      const n = Math.round(P.chip * dpr);
      for (const d of Object.keys(P.tiles)) {
        const cv = P.tiles[d].c, dec = decOf(d), [w, h] = dec.box, k = Math.min(1, (P.chip - 8) / Math.max(w, h));
        if (cv.width !== n) { cv.width = n; cv.height = n; cv.style.width = P.chip + 'px'; cv.style.height = P.chip + 'px'; }
        const c2 = cv.getContext('2d'), dw = Math.round(w * k * dpr), dh = Math.round(h * k * dpr);
        c2.setTransform(1, 0, 0, 1, 0, 0); c2.clearRect(0, 0, n, n);
        c2.imageSmoothingEnabled = k < 1; c2.imageSmoothingQuality = 'high';
        c2.drawImage(itemCanvas(dec, t), Math.round((n - dw) / 2), Math.round((n - dh) / 2), dw, dh);
      }
      if (g && g.x !== undefined) {
        const dec = decOf(g.id), [w, h] = dec.box;
        if (ghost.width !== w || ghost.height !== h) { ghost.width = w; ghost.height = h; }
        const c3 = ghost.getContext('2d');
        c3.clearRect(0, 0, w, h); c3.drawImage(itemCanvas(dec, t), 0, 0);
        Object.assign(ghost.style, { width: w * P.s + 'px', height: h * P.s + 'px', left: g.x - w * P.s / 2 + 'px', top: g.y - h * P.s / 2 + 'px' });
        ghost.hidden = false;
      } else ghost.hidden = true;
      sayDecor();
    }

    /* ---- The Realm entry: Decorate, Shop, Bestiary and Economy (docs/display.md, The Realm)
       While the collector keeps a realm, the Decorate entry is the Realm, with four tabs: Decorate,
       the Decorate page as it was; Shop, the purse, the wish list, what is owned and what is struck
       off; Bestiary, the creatures met and the trophies earned (bestiary.js); and Economy, the speed, whether the knight shops and every rate. With no realm it is
       Decorate alone, as before. o.realm() gives the realm in use (KW.state.realmOf's form), o.served()
       whether the bundled server keeps the settings, and o.buy({ id, buy }) posts an order, giving
       the server's status. */
    const rl = { tab: 'decorate', answer: null, adv: false, held: null, step: null, key: '' };
    const realmIn = () => (typeof o.realm === 'function' ? o.realm() : null);
    const realmOn = () => { const R = realmIn(); return !!(R && R.on); };
    const realmTab = () => (realmOn() ? rl.tab : 'decorate');
    const commaOf = n => Math.round(n).toLocaleString('en-GB');
    /* The money's name: the word set's currency, or "gold" where it gives none. */
    const money = n => { const w = KW.world && KW.world.words, c = w && w.currency ? w.currency : { one: 'gold', many: 'gold' }; return commaOf(n) + ' ' + (n === 1 ? c.one : c.many); };
    const moneyMany = () => { const w = KW.world && KW.world.words; return w && w.currency ? w.currency.many : 'gold'; };
    /* The home upgrades the packs loaded sell (format 1.11, KW.world.upgradeList): each { long, name,
       scene, price, view, after, opens }, and the one a long name names, or null. */
    const upgrades = () => (KW.world && typeof KW.world.upgradeList === 'function' ? KW.world.upgradeList() : []);
    const upOf = d => upgrades().find(u => u.long === d) || null;
    /* The upgrade that opens the scene, or null; a pack has at most one for each scene. */
    const openerOf = scene => upgrades().find(u => u.opens && u.scene === scene) || null;
    /* The bought scenes open in a picture (KW.world.opened). */
    const openedNow = () => (KW.world && typeof KW.world.opened === 'function' ? KW.world.opened() : []);
    /* What the shop sells: each priced decoration of the packs loaded, then each upgrade, { long,
       name, price }, an upgrade's with up, the upgrade itself. */
    const forSale = () => (KW.world && typeof KW.world.priced === 'function' ? KW.world.priced() : []).map(d => { const x = decOf(d); return x ? { long: d, name: x.name, price: x.price } : null; }).filter(Boolean)
      .concat(upgrades().map(u => ({ long: u.long, name: u.name, price: u.price, up: u })));
    const saleOf = d => forSale().find(x => x.long === d) || null;
    /* An upgrade is up while the realm owns it, or is on and open, and the world in use's entry of the
       keep has not put it away: its long name in away, as KW.world.useKeep reads it. The switches of
       the Decorate page and of the Quiet scenes page write that away, one write of the keep each, as
       PUT AWAY does for a decoration; the page then draws it, or not, with no moment. */
    const keepWorld = () => (KW.world && KW.world.keep ? KW.world.keep.world : BASE_WORLD);
    const ownsUp = u => { const R = realmIn(); return !!R && ((R.on !== false && R.open === true) || (Array.isArray(R.owned) && R.owned.includes(u.long))); };
    /* What the realm R owns, as a set of long names. */
    const ownedOf = R => new Set(R && Array.isArray(R.owned) ? R.owned : []);
    const awayNow = () => { const e = entryOf(keepWorld()); return new Set(e && Array.isArray(e.away) ? e.away : []); };
    /* The upgrade long put up (up true) or away in the world in use's entry; whether it was kept. An
       entry left with nothing in it is removed, as EVERY SCENE removes it. */
    function setUp(long, up) {
      const world = keepWorld(), e = entryOf(world) || {}, placed = isObj(e.placed) ? JSON.parse(JSON.stringify(e.placed)) : {};
      const away = (Array.isArray(e.away) ? e.away : []).filter(d => d !== long).concat(up ? [] : [long]);
      if (keepHook) { keepHook.set(world, { placed, away }); return true; }
      return store.setKeep(world, away.length || Object.keys(placed).length ? { placed, away } : null) !== false;
    }
    /* What an upgrade waits on, as the collector works it out (collector/realm/catalogue.py, _needs):
       its after, and the upgrade that opens its scene when that is another, as long names. */
    const needsOf = u => {
      const out = u.after ? [u.after] : [], opener = openerOf(u.scene);
      if (opener && opener.long !== u.long && !out.includes(opener.long)) out.push(opener.long);
      return out;
    };
    /* The first upgrade the item x for sale waits on that is not owned yet, or null: while there is
       one the knight passes x over, and the Shop stands it under that one. */
    const waitOn = (x, owned) => (x && x.up ? needsOf(x.up).find(n => !owned.has(n)) || null : null);
    /* The wish list, as the collector keeps it (collector/realm/shop.py, wish_list): every item for
       sale not owned, not struck off and not waiting on an upgrade, those the order names first in
       its order, then the rest by price, then by long name. */
    function wishList(R, wishes) {
      const owned = ownedOf(R), off = new Set(wishes.off || []);
      const left = forSale().filter(x => !owned.has(x.long) && !off.has(x.long) && !waitOn(x, owned)), by = new Map(left.map(x => [x.long, x]));
      const up = (wishes.order || []).filter(d => by.has(d)).map(d => by.get(d));
      const rest = left.filter(x => !up.includes(x)).sort((a, b) => a.price - b.price || (a.long < b.long ? -1 : a.long > b.long ? 1 : 0));
      return up.concat(rest);
    }
    const wishesNow = () => { const w = store.now().wishes || {}; return { order: (w.order || []).slice(), off: (w.off || []).slice() }; };
    /* Moves d to position i of the list as shown: the list as shown becomes the order, down to the item
       moved or the last item the order named before, whichever is lower, so no named item loses its place. */
    function moveTo(d, i) {
      const R = realmIn(), w = wishesNow(), list = wishList(R, w).map(x => x.long).filter(x => x !== d), at = Math.max(0, Math.min(i, list.length));
      list.splice(at, 0, d);
      // the order runs down to the item moved, or to the last item the order named, whichever is lower
      const named = new Set(w.order);
      let end = at;
      list.forEach((x, j) => { if (named.has(x)) end = Math.max(end, j); });
      const order = list.slice(0, end + 1).slice(0, WISHES.order);
      store.setWishes({ order, off: w.off });
    }
    /* Lets go of the row of the list held by its grip, which goes back to its place with nothing
       written. Returns whether one was held. */
    function letRow() { if (!rl.held) return false; rl.held = null; render(); return true; }
    const strike = d => { const w = wishesNow(); store.setWishes({ order: w.order.filter(x => x !== d), off: w.off.concat([d]).slice(-WISHES.off) }); };
    const putBack = d => { const w = wishesNow(); store.setWishes({ order: w.order, off: w.off.filter(x => x !== d) }); };
    /* A decoration drawn into a canvas of its own, at whole times its size, as large as fits the chip. */
    function drawnItem(d, most) {
      const dec = decOf(d), cv = document.createElement('canvas');
      if (!dec) return cv;
      const [w, h] = dec.box, z = Math.max(1, Math.min(3, Math.floor((most || 96) / Math.max(w, h))));
      cv.width = w; cv.height = h; cv.style.width = w * z + 'px'; cv.style.height = h * z + 'px';
      try { onGrid(cv.getContext('2d'), () => drawItem(dec, w / 2, 0, 0)); } catch (e) { /* drawn as far as it went */ }
      return cv;
    }
    /* An upgrade and what it waits on, in turn, as long names: the upgrades its picture draws up. */
    const upChain = u => { const out = []; for (let x = u; x && !out.includes(x.long); x = x.after ? upOf(x.after) : null) out.push(x.long); return out; };
    /* An upgrade's picture in the Shop: its view of its scene with the upgrade drawn, and what it
       waits on, and no other, whatever is owned or put away; without the knight, the devices or the
       decorations (KW.world.withoutDecor, given the upgrades to draw); shrunk to 144 by 96. It is
       drawn once and kept with the other pictures, until the look changes. */
    const UP_CHIP = [144, 96];
    function upgradeChip(u) {
      const key = 'up|' + u.long + tallyKey(), [cw, ch] = UP_CHIP;
      if (!pics.has(key)) {
        const small = document.createElement('canvas'), sc = KW.scenes[u.scene];
        small.width = cw; small.height = ch;
        if (sc && KW.world && typeof KW.world.withoutDecor === 'function') {
          const big = document.createElement('canvas');
          big.width = V.HW; big.height = V.HH;
          try {
            onGrid(big.getContext('2d'), () => KW.world.withoutDecor(() => {
              const o2 = K.pose('idle', 2300);
              o2.x = sc.spot * U; o2.floor = V.HFL; o2.helmet = sc.helmet !== false;
              const s = Object.assign(sceneState(sc, o2, { id: 'a', skin: null, hair: null, robe: null }), { devices: [] });
              if (sc.paint) sc.paint(s);
              sc.draw(2300, s);
            }, upChain(u)));
          } catch (e) { /* drawn as far as it went: a scene that throws is the wall's to report */ }
          const [vx, vy, vw, vh] = u.view, k = Math.min(cw / vw, ch / vh), dw = Math.round(vw * k), dh = Math.round(vh * k), c = small.getContext('2d');
          c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high';
          c.drawImage(big, vx, vy, vw, vh, Math.round((cw - dw) / 2), Math.round((ch - dh) / 2), dw, dh);
        }
        pics.set(key, small);
      }
      const cv = document.createElement('canvas');
      cv.width = cw; cv.height = ch; cv.dataset.upgrade = u.long;
      cv.getContext('2d').drawImage(pics.get(key), 0, 0);
      return cv;
    }
    /* The chip of a row of the Shop: an upgrade's picture, or the decoration drawn. */
    function shopChip(d) {
      const u = upOf(d), chip = el('span', u ? 'chip up' : 'chip');
      chip.appendChild(u ? upgradeChip(u) : drawnItem(d));
      return chip;
    }
    /* Where an upgrade goes, after its name in the Shop: "for the house", or for one that opens its
       scene, "a scene of its own". */
    const upFor = u => (u.opens ? 'a scene of its own' : 'for ' + lowerFirst(upScene(u)));
    /* The title of an upgrade's scene: the page's own, or for a scene that is bought and named by none,
       the name of the upgrade that opens it, "The tavern". */
    const upScene = u => {
      const t = sceneTitle(u.scene, store.catalogue()), opener = openerOf(u.scene);
      return t === u.scene && opener ? 'The ' + lowerFirst(opener.name) : t;
    };
    const realmLines = {
      disk: 'Buying needs the bundled server. The list still reorders here.',
      old: 'The collector does not keep a purse yet; update it to the release with the realm.',
      open: 'Every item is free to place. Earning carries on.',
      noShop: 'The knight does not shop: buy from the list yourself.',
      none: 'Everything on the list is bought.',
      renown: 'Renown is ten for each full day on watch and one for each fault fixed. It is never spent.'
    };
    /* The answer to the last purchase as a line: { text, kind, place }. calm() says whether nothing at
       warning or above shows, from the last state file, so that a purchase goes up once the screen is
       shut (docs/page.md, Something new going up). */
    const LATE_MS = 120000;
    const calm = () => { const i = typeof o.info === 'function' ? o.info() : null, act = i && i.view && Array.isArray(i.view.active) ? i.view.active : []; return !act.some(c => c && (c.level === 'warning' || c.level === 'critical')); };
    function answerLine(a) {
      const x = saleOf(a.item), nm = x ? x.name.toLowerCase() : a.item, R = realmIn();
      if (a.state === 'buying') return performance.now() - a.at > LATE_MS ? { text: 'The collector has not answered. The order may still go through.', kind: 'poor' } : { text: 'Buying the ' + nm + '…', kind: 'buying' };
      // an upgrade is never placed: it goes up on the wall once the screen is shut and all is calm
      if (a.state === 'bought' && x && x.up) return { text: calm() ? 'Bought. Close this screen to see it go up.' : 'Bought. It goes up when the wall is calm.', kind: 'bought' };
      if (a.state === 'bought') return { text: 'Bought. It is in the stores.', kind: 'bought', place: true };
      if (a.state === 'needs') { const w2 = waitOn(x, ownedOf(R)), n = w2 ? saleOf(w2) : null; return { text: 'The ' + nm + ' waits for the ' + (n ? n.name.toLowerCase() : 'upgrade before it') + '. Nothing was spent.', kind: 'poor' }; }
      if (a.state === 'short') return { text: 'Not enough ' + moneyMany() + ': ' + commaOf(x ? x.price : 0) + ' needed, ' + commaOf(R && Number.isInteger(R.purse) ? R.purse : 0) + ' in the purse.', kind: 'poor' };
      if (a.state === 'owned') return { text: 'The ' + nm + ' is owned already.', kind: 'buying' };
      if (a.state === 'open') return { text: realmLines.open, kind: 'buying' };
      if (a.state === 'unknown') return { text: 'No pack the collector reads sells the ' + nm + '.', kind: 'poor' };
      if (a.state === 'off') return { text: 'The realm is off. Nothing was spent.', kind: 'poor' };
      if (a.state === 'busy') return { text: 'The server is not taking orders just now. Nothing was spent.', kind: 'poor' };
      return { text: 'The order did not reach the server. Nothing was spent.', kind: 'poor' };
    }
    /* An upgrade bought again after a reset is up once bought: when its order is answered bought, its
       name leaves every world's away (docs/display.md, The realm), or with the address's dc= the
       world in use's entry it sets, as setUp writes. */
    function clearAway(d) {
      const off = e => ({ placed: isObj(e.placed) ? e.placed : {}, away: e.away.filter(x => x !== d) });
      const has2 = e => isObj(e) && Array.isArray(e.away) && e.away.includes(d);
      if (keepHook) { const world = keepWorld(), e = keepHook.entry(world); if (has2(e)) keepHook.set(world, off(e)); return; }
      const keep = store.now().keep || {};
      for (const world of Object.keys(keep)) if (has2(keep[world])) { const next = off(keep[world]); store.setKeep(world, next.away.length || Object.keys(next.placed).length ? next : null); }
    }
    /* A purchase: the order posted with an id of its own, the collector's answer from the state file. */
    async function buyItem(d) {
      if (typeof o.buy !== 'function') return;
      const b = new Uint8Array(16);
      (typeof crypto !== 'undefined' && crypto.getRandomValues ? crypto.getRandomValues(b) : b.forEach((_, i) => { b[i] = Math.floor(Math.random() * 256); }));
      const id = Array.from(b, x => x.toString(16).padStart(2, '0')).join('');
      rl.answer = { id, item: d, state: 'buying', at: performance.now() };
      render();
      const status = await o.buy({ id, buy: d });
      if (!rl.answer || rl.answer.id !== id) return;
      if (status === 202) setTimeout(() => { if (st.open && rl.answer && rl.answer.id === id) render(); }, LATE_MS + 50);
      else rl.answer.state = status === 503 ? 'busy' : 'lost';
      realmHeard();
    }
    /* A new state file: the answer to the order waited on, from realm.orders. */
    function realmHeard() {
      const a = rl.answer, R = realmIn();
      if (a && a.state === 'buying' && R && Array.isArray(R.orders)) {
        const got = R.orders.find(x => x.id === a.id);
        if (got) { a.state = got.result; if (a.state === 'bought' && upOf(a.item)) clearAway(a.item); }
      }
      if (!st.open || st.page !== 'decorate') return;
      // only when what the page shows has changed, and never under a finger
      if (decorOn() ? dc.P && dc.key !== keepNow() : rl.key !== realmKey()) redraw();
    }
    const realmKey = () => JSON.stringify([realmIn(), rl.answer && rl.answer.state]);
    /* Builds the page again for news from outside it (another display's choice, the server's word on a
       save, a new state file), once nothing is pressed: a button rebuilt between a press and its click
       would lose the click, and a list rebuilt as it scrolls would stop. Nor while a name is being written
       (writing): the field would be a new one under the keyboard. st.due is the timer of news
       that waits, which any building of the page takes up (render), and a click as it lands. */
    const SCROLL_MS = 300;
    const holding = () => st.fingers.size > 0 || !!(dc.press || rl.held || rl.step);
    /* Whether a press is down, or was lifted so lately that its click may still be to come. */
    const CLICK_MS = 300, pressing = () => holding() || performance.now() - st.liftedAt < CLICK_MS;
    function redraw() {
      if (!st.open) return;
      const left = holding() || writing() ? SCROLL_MS : Math.max(st.liftedAt + CLICK_MS, st.scrollAt + SCROLL_MS) - performance.now();
      if (left <= 0) { render(); return; }
      if (!st.due) st.due = setTimeout(() => { st.due = 0; redraw(); }, left);
    }
    function realmTabs(box) {
      const bar = el('div', 'krl-tabs');
      bar.setAttribute('role', 'tablist');
      for (const [k, text] of [['decorate', 'DECORATE'], ['shop', 'SHOP'], ['bestiary', 'BESTIARY'], ['economy', 'ECONOMY']]) {
        if (k === 'bestiary' && !KW.bestiaryPage) continue;
        const b = el('button', 'kws-btn krl-tab' + (rl.tab === k ? ' on' : ''), text);
        b.type = 'button'; b.dataset.focus = 'rt|' + k; b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', String(rl.tab === k));
        b.addEventListener('click', () => { rl.tab = k; leaveWall(); render(); });
        bar.appendChild(b);
      }
      box.appendChild(bar);
    }
    /* An upgrade owned, under Owned: up in its scene or put away, with SEE IT. */
    function upRow(u, away) {
      const row = el('div', 'krl-item own'), info = el('div', 'krl-info'), acts = el('div', 'krl-acts'), b = el('button', 'kws-btn', 'SEE IT');
      const where = onIn(u.scene) + lowerFirst(upScene(u));
      info.append(el('div', 'name', u.name), el('div', 'price', away ? 'Put away.' : u.opens ? 'In the rotation.' : where.charAt(0).toUpperCase() + where.slice(1) + '.'));
      b.type = 'button'; b.dataset.focus = 'see|' + u.long; b.setAttribute('aria-label', 'See the ' + u.name.toLowerCase());
      b.addEventListener('click', () => seeUp(u));
      acts.appendChild(b); row.append(shopChip(u.long), info, acts);
      return row;
    }
    /* SEE IT: the Decorate page on the upgrade's scene, where its switch is; for a scene that is
       bought and put away, which the Decorate page does not list, the Quiet scenes page. */
    function seeUp(u) {
      if (u.opens && !openedNow().includes(u.scene)) { st.page = 'quiet'; st.notes = {}; render(); focusFirst(['scene|' + u.scene]); return; }
      dc.hooks = { scene: u.scene, pick: null, drag: null }; rl.tab = 'decorate'; dc.wall = false; dc.pick = null; dc.page = 0; dc.note = ''; render();
      focusFirst(['dc|up.' + u.long]);
    }
    function buildShop(list, r) {
      const R = realmIn(), w = r.wishes || {}, wishes = wishList(R, w), served = typeof o.served === 'function' && o.served();
      if (!R || R.purse === null || !Number.isInteger(R.purse)) { list.appendChild(el('p', 'kws-line', R && R.problem ? R.problem : realmLines.old)); return; }
      const shops = r.values.economy.knight_shops !== false, head = wishes[0] || null;
      const top = el('div', 'krl-purse'), figs = el('div', 'krl-figs');
      figs.appendChild(el('div', 'krl-total', money(R.purse)));
      figs.appendChild(el('div', 'krl-saving', R.open ? realmLines.open : !shops ? realmLines.noShop : !head ? realmLines.none
        : 'Saving for: ' + head.name + ', ' + commaOf(head.price) + (head.price > R.purse ? '. ' + commaOf(head.price - R.purse) + ' to go.' : '.')));
      figs.appendChild(el('div', 'krl-fame', realmLines.renown));
      top.append(figs, el('div', 'krl-renown', 'RENOWN ' + commaOf(R.renown.score)));
      list.appendChild(top);
      if (!served) list.appendChild(el('p', 'kws-line', realmLines.disk));
      if (rl.answer) {
        const a = answerLine(rl.answer), box = el('div', 'krl-answer ' + a.kind);
        box.appendChild(el('span', '', a.text));
        if (a.place) {
          const b = el('button', 'kws-btn krl-place', 'PLACE IT'), d = rl.answer.item;
          b.type = 'button'; b.dataset.focus = 'place|' + d;
          b.addEventListener('click', () => { rl.answer = null; placeIt(d); });
          box.appendChild(b);
        }
        list.appendChild(box);
      }
      // an upgrade that waits on another not owned yet stands under it, with no BUY, in the wish list
      // or under Struck off, until that one is owned: "Stone wall, 4,000 crowns. Once the palisade is
      // up." The knight passes it over (wishList)
      const have = ownedOf(R), waiting = forSale().filter(x => !have.has(x.long) && waitOn(x, have)), stood = new Set();
      const under = (box, d) => {
        for (const x of waiting.filter(y => waitOn(y, have) === d && !stood.has(y.long))) {
          const row = el('div', 'krl-item own wait'), info = el('div', 'krl-info'), n = saleOf(d);
          stood.add(x.long);
          info.append(el('div', 'name', x.name), el('div', 'price', money(x.price) + '. Once the ' + (n ? n.name.toLowerCase() : 'one before it') + (n && n.up && n.up.opens ? ' is open.' : ' is up.')));
          row.append(shopChip(x.long), info);
          box.appendChild(row);
          under(box, x.long);
        }
      };
      // the wish list
      list.appendChild(el('p', 'krl-h', 'The wish list'));
      list.appendChild(el('p', 'krl-note', 'The knight saves for the first and buys it once the purse covers it, never while a warning is up. Move an item up, or strike it off.' + (served && !R.open ? ' BUY shows on each item the purse covers.' : '')));
      const rows = el('div', 'krl-wishes'), buying = !!(rl.answer && rl.answer.state === 'buying' && performance.now() - rl.answer.at <= LATE_MS);
      wishes.forEach((x, i) => {
        const first = i === 0 && shops && !R.open, row = el('div', 'krl-item' + (first ? ' head' : '')), grip = el('span', 'krl-grip', '≡'), chip = shopChip(x.long), info = el('div', 'krl-info'), acts = el('div', 'krl-acts');
        grip.setAttribute('aria-hidden', 'true');
        // an upgrade says where it goes: "Four-poster bed, for the house"
        const nm = el('div', 'name', x.up ? x.name + ', ' + upFor(x.up) : x.name), low = x.name.toLowerCase();
        if (first) nm.appendChild(el('small', '', 'SAVING FOR'));
        const far = !R.open && x.price > R.purse;
        info.append(nm, el('div', 'price' + (far ? ' far' : ''), money(x.price) + (far ? ', ' + commaOf(x.price - R.purse) + ' to go' : '')));
        const btn = (text, label, fn, off, cls, key) => { const b = el('button', 'kws-btn' + (cls ? ' ' + cls : ''), text); b.type = 'button'; b.disabled = !!off; b.dataset.focus = key + '|' + x.long; b.setAttribute('aria-label', label); b.addEventListener('click', fn); acts.appendChild(b); };
        if (served && !R.open && x.price <= R.purse) btn('BUY', 'Buy the ' + low + ' for ' + money(x.price), () => buyItem(x.long), buying, 'krl-buy', 'buy');
        btn('▲', 'Move the ' + low + ' up', () => moveTo(x.long, i - 1), i === 0, '', 'up');
        btn('▼', 'Move the ' + low + ' down', () => moveTo(x.long, i + 1), i === wishes.length - 1, '', 'down');
        btn('STRIKE', 'Strike the ' + low + ' off the list', () => strike(x.long), false, '', 'strike');
        // a drag by the grip, with the mouse or a finger
        grip.addEventListener('pointerdown', e => {
          if (e.pointerType === 'mouse' && e.button !== 0) return;
          e.preventDefault();
          const q = row.getBoundingClientRect(); rl.held = { id: x.long, by: (e.clientY - q.top) / q.height, at: i, moved: false };
          row.classList.add('held'); if (grip.setPointerCapture) grip.setPointerCapture(e.pointerId);
        });
        // the row under the pointer, held at by, a part of its height, from where it stands in the list
        // now: the window may be turned meanwhile, and a press that had not moved yet counts from then
        const follow = e => {
          if (!rl.held || rl.held.id !== x.long) return;
          row.style.transform = '';
          const q = row.getBoundingClientRect();
          if (rl.held.by === null) rl.held.by = (e.clientY - q.top) / q.height;
          const dy = e.clientY - q.top - rl.held.by * q.height;
          if (Math.abs(dy) > DRAG_PX) rl.held.moved = true;
          rl.held.at = Math.max(0, Math.min(rows.children.length - 1, i + Math.round(dy / (q.height + 8))));
          row.style.transform = 'translateY(' + dy + 'px)';
        };
        grip.addEventListener('pointermove', follow);
        grip.addEventListener('pointerup', e => {
          follow(e);
          if (!rl.held || rl.held.id !== x.long) return;
          const at = rl.held.at; rl.held = null;
          thenRender(() => { if (at !== i) moveTo(x.long, at); });
        });
        grip.addEventListener('pointercancel', letRow);
        // a capture lost with no pointerup at once: the hold is over, as a rate's is (lostStep)
        grip.addEventListener('lostpointercapture', () => { const h = rl.held; setTimeout(() => { if (h && rl.held === h) letRow(); }, 0); });
        row.append(grip, chip, info, acts);
        rows.appendChild(row);
        under(rows, x.long);
      });
      if (!wishes.length) rows.appendChild(el('p', 'kws-line', 'Nothing left to buy.'));
      list.appendChild(rows);
      // what is owned, newest first, and where it stands; a season's item never is (decorWorld). An
      // upgrade is up in its scene, or put away, with SEE IT
      const owned = (R.open ? [] : R.owned.slice().reverse()).filter(d => (decOf(d) && !decOf(d).lent) || upOf(d)), away = awayNow();
      if (owned.length) {
        list.appendChild(el('p', 'krl-h', 'Owned'));
        const own = el('div', 'krl-owned'), K = KW.world && KW.world.keep ? KW.world.keep.placed : {};
        for (const d of owned) {
          const u = upOf(d);
          if (u) { own.appendChild(upRow(u, away.has(d))); continue; }
          const row = el('div', 'krl-item own'), chip = el('span', 'chip'), info = el('div', 'krl-info'), dec = decOf(d);
          let at = null;
          for (const s of Object.keys(K || {})) for (const p of Object.keys(K[s])) if (K[s][p] === d) at = sceneTitle(s, store.catalogue());
          chip.appendChild(drawnItem(d));
          info.append(el('div', 'name', dec.name), el('div', 'price', at ? 'Placed in ' + lower(at) + '.' : 'In the stores.'));
          row.append(chip, info);
          if (!at) {
            const acts = el('div', 'krl-acts'), b = el('button', 'kws-btn krl-place', 'PLACE IT');
            b.type = 'button'; b.dataset.focus = 'own|' + d; b.setAttribute('aria-label', 'Place the ' + dec.name.toLowerCase());
            b.addEventListener('click', () => placeIt(d));
            acts.appendChild(b); row.appendChild(acts);
          }
          own.appendChild(row);
        }
        list.appendChild(own);
      }
      // struck off
      const off = (w.off || []).map(saleOf).filter(x => x && !waiting.some(y => y.long === x.long));
      if (off.length) {
        list.appendChild(el('p', 'krl-h', 'Struck off'));
        const box = el('div', 'krl-owned');
        for (const x of off) {
          const row = el('div', 'krl-item own struck'), chip = shopChip(x.long), info = el('div', 'krl-info'), acts = el('div', 'krl-acts');
          info.append(el('div', 'name', x.name), el('div', 'price', money(x.price) + '. The knight won\'t buy it. Put it back to buy it yourself.'));
          const b = el('button', 'kws-btn', 'PUT BACK'); b.type = 'button'; b.dataset.focus = 'back|' + x.long; b.setAttribute('aria-label', 'Put the ' + x.name.toLowerCase() + ' back on the list');
          b.addEventListener('click', () => putBack(x.long));
          acts.appendChild(b); row.append(chip, info, acts);
          box.appendChild(row);
          under(box, x.long);
        }
        list.appendChild(box);
      }
    }
    /* The Bestiary tab: bestiary.js builds it, from the realm and what is drawn here. */
    function buildBestiary(box, r) {
      const W = KW.world, k = W && W.keep, look = r.values.look, wd = k ? store.catalogue().worlds[k.world] || {} : {}, pack = typeof wd.pack === 'string' ? wd.pack : 'kw.medieval', BP = KW.bestiaryPage;
      const T = k && k.trophies ? k.trophies : { scene: null, hung: {}, stores: [] }, up = new Set(Object.values(T.hung).map(d => (decOf(d) || {}).milestone));
      BP.build(box, realmIn(), {
        el, decOf, drawnItem, pack, canHang: !!T.scene, trophy: id => (W && W.trophyOf ? W.trophyOf(id) : null), up: id => up.has(id),
        foe: named('look', 'foe', look.foe), critter: named('look', 'critter', look.critter), foePicture: foePicture(look.foe), critterPicture: critterPicture(look.critter), own: id => BP.ownOf(pack, id),
        kept(key, make) { const kk = key + '|' + look.foe + '|' + look.critter; if (!pics.has(kk)) pics.set(kk, make()); return pics.get(kk); },
        lectern(cv) { let there = false; onGrid(cv.getContext('2d'), () => { there = !!(W && W.drawLectern && W.drawLectern(4, 4)); }); return there; },
        wall: d => openWall(d, true)
      });
    }
    /* The Decorate tab with d in hand, on the scene shown when a free place there takes d, or else on
       the first scene, in the page's order, that has one; with none free, on the scene shown. */
    function placeIt(d) {
      const W = KW.world, placed = W && W.keep ? W.keep.placed : {}, w = W && W.keep ? decorWorld() : null;
      const scenes = W && typeof W.decorPlaces === 'function' ? decorScenes(Object.keys(KW.scenes).concat(boughtShown()), n => W.decorPlaces(n)) : [];
      const shown = KW.engine && KW.engine.scene ? KW.engine.scene() : '';
      // a place that holds the season's item is free (buildDecorate)
      const lent = W && W.keep && isObj(W.keep.lent) ? W.keep.lent.placed : {};
      const room = sc => { const pl = W.decorPlaces(sc) || {}, lay = placed[sc] || {}, lt = lent[sc] || {}; return Object.keys(pl).some(p => (!lay[p] || lt[p] === lay[p]) && w.fits(d, sc, p)); };
      const order = scenes.includes(shown) ? [shown].concat(scenes.filter(sc => sc !== shown)) : scenes;
      dc.hooks = { scene: w ? order.find(room) || null : null, pick: d, drag: null }; rl.tab = 'decorate'; dc.wall = false; render();
    }
    /* The rates of the economy section: each its step, the source it is paid for, what it changes in
       plain words, and whether it multiplies the wage. */
    const RATES = [
      ['wage', 'Wage, an hour', 1, '', 'Paid for each hour on patrol.'],
      ['work_times', 'At work, times the wage', 0.5, '', 'Multiplies the wage while the knight is at the smithy or at court.', true],
      ['sleep_times', 'Asleep, times the wage', 0.25, '', 'Multiplies the wage while the knight sleeps.', true],
      ['device_wage', 'Each device on watch, an hour', 1, 'device', 'Added to the hour\'s wage for each device watched, up or down.'],
      ['goblin_bounty', 'Each goblin banished', 1, 'security', 'Paid for each address banned.'],
      ['crate_bounty', 'Each crate delivered', 1, 'imports', 'Paid for each film, episode or album that arrives.'],
      ['flies_bounty', 'Each hundred flies', 1, 'adblock', 'Paid for each hundred adverts blocked.'],
      ['backup_bounty', 'Each backup done', 5, 'backup', 'Paid each time a backup finishes.'],
      ['update_bounty', 'Each update run finished', 5, 'updates', 'Paid each time a run of updates finishes.'],
      ['stream_bounty', 'Each stream finished', 1, 'streams', 'Paid each time somebody stops watching.'],
      ['fix_reward', 'Each fault fixed', 5, '', 'Paid each time a warning clears.'],
      ['day_bonus', 'Each full day on watch', 10, '', 'Paid after each whole day on watch, at midnight.']
    ];
    const NO_SOURCE = {
      security: 'Nothing tells the knight of banned addresses, so no goblins come.',
      imports: 'No media library is watched, so no crates come.',
      adblock: 'No ad blocker is watched, so no flies come.',
      backup: 'No backup is watched, so none is paid for.',
      updates: 'No updates are watched, so none are paid for.',
      streams: 'No media server is watched, so no streams finish.',
      device: 'No device is watched, so none is paid for.'
    };
    /* A rate's button held down: the rate steps at once, again after HOLD_FIRST, then every
       HOLD_SLOW, and faster from the HOLD_QUICK-th step on. Nothing is saved until it is let go, so a
       hold is one write; while it is held the page is not built again. The button captures the
       pointer where the browser allows, and a hold whose pointer is lost, or whose window loses the
       focus or is hidden, ends as a cancelled one does: nothing is saved. */
    const HOLD_FIRST = 450, HOLD_SLOW = 220, HOLD_FAST = 60, HOLD_QUICK = 8;
    const rateText = (v, times) => (times ? 'x' : '') + numText(v);
    function holdRate(e, h) {
      if (rl.step || (e.pointerType === 'mouse' && e.button !== 0)) return;
      e.preventDefault();
      try { (e.currentTarget || e.target).setPointerCapture(e.pointerId); } catch (x) { /* no capture: the window's events end it */ }
      rl.step = Object.assign(h, { pid: e.pointerId, n: 0, was: h.v });
      const again = () => {
        const next = h.to(h.v);
        if (next === h.v) return;
        h.v = next; h.n++; h.val.textContent = h.say(h.v); touch();
        h.timer = setTimeout(again, h.n === 1 ? HOLD_FIRST : h.n < HOLD_QUICK ? HOLD_SLOW : HOLD_FAST);
      };
      again();
    }
    function letStep(e) {
      const h = rl.step;
      if (!h || (e && e.pointerId !== h.pid)) return;
      clearTimeout(h.timer); rl.step = null;
      const n = dc.renders;
      if (h.v !== h.was && (!e || e.type === 'pointerup')) h.save(h.v);
      if (st.open && dc.renders === n) render();
    }
    /* Ends the hold without saving it. */
    function dropStep() { const h = rl.step; if (h) letStep({ type: 'pointercancel', pointerId: h.pid }); }
    /* The capture was lost. A pointerup that comes after it (in whichever order the browser sends
       the two) still saves, so the hold is dropped only if none comes at once. */
    function lostStep(e) {
      const h = rl.step;
      if (h && e.pointerId === h.pid) setTimeout(() => { if (rl.step === h) dropStep(); }, 0);
    }
    window.addEventListener('pointerup', letStep);
    window.addEventListener('pointercancel', letStep);
    const dropHeld = () => { dropStep(); letRow(); };
    window.addEventListener('blur', dropHeld);
    document.addEventListener('visibilitychange', () => { if (document.hidden) dropHeld(); });
    /* A value between − and +, each held down as holdRate says. x: key, the two's names for the keyboard;
       v, the value; say(v), its words; less and more, each [its label, the value a step on]; and
       save(v), told the value let go of, or a key's. One whose step changes nothing is greyed. */
    function stepper(x) {
      const box = el('div', 'krl-step'), minus = el('button', 'kws-btn', '−'), plus = el('button', 'kws-btn', '+'), val = el('span', 'krl-val', x.say(x.v));
      minus.dataset.focus = 'm|' + x.key; plus.dataset.focus = 'p|' + x.key;
      for (const [b, [label, to]] of [[minus, x.less], [plus, x.more]]) {
        b.type = 'button'; b.setAttribute('aria-label', label); b.disabled = to(x.v) === x.v;
        b.addEventListener('pointerdown', e => holdRate(e, { v: x.v, val, to, say: x.say, save: x.save }));
        b.addEventListener('lostpointercapture', lostStep);
        b.addEventListener('contextmenu', e => e.preventDefault());
        // Enter or Space: a click no pointer made
        b.addEventListener('click', e => { if (e.detail === 0) x.save(to(x.v)); });
      }
      box.append(minus, val, plus);
      return box;
    }
    const SPEED = { slow: ['Slow', 'Half', 'Slow halves every wage and bounty.'], normal: ['Normal', 'As set', 'Normal pays every wage and bounty as set below.'], fast: ['Fast', 'Double', 'Fast doubles every wage and bounty.'] };
    /* Whether the state file's sources read what pays the rate: null when there is no state file. */
    function sourceRead(src) {
      const v = o.info ? o.info().view : null;
      if (!src || !v || !Array.isArray(v.sources)) return true;
      const names = v.sources.map(s => s.name);
      if (src === 'imports') return names.some(n => ['sonarr', 'radarr', 'lidarr'].includes(n) || /^imports(:|$)/.test(n));
      if (src === 'device') return names.some(n => n.indexOf('device:') === 0);
      return names.includes(src);
    }
    const numText = v => (Number.isInteger(v) ? commaOf(v) : String(v));
    function toggleRow(key, label, on, flip, line) {
      // one column, the label over the switch, for a label longer than the label column holds
      const r = el('div', 'kws-row krl-one'), box = el('div', 'kws-opts');
      r.appendChild(el('div', 'kws-label', label));
      box.appendChild(toggle(label, on, flip, key));
      r.appendChild(box); r.appendChild(el('div', 'kws-note', line));
      return r;
    }
    /* The section just opened, brought up under the tabs. */
    function showAdv() {
      const list = main.querySelector('.kws-list'), b = list && list.querySelector('.krl-adv'), bar = list && list.querySelector('.krl-tabs');
      if (b && bar) list.scrollTop += b.getBoundingClientRect().top - bar.getBoundingClientRect().bottom - 4;
    }
    function buildEconomy(list, r) {
      const R = realmIn(), E = r.values.economy, S = SCHEMA.economy, dv = defaultsOf('economy');
      if (R && R.on && Number.isInteger(R.purse)) list.appendChild(el('p', 'krl-today', 'Today: ' + money(R.today.crowns) + ', ' + commaOf(R.today.wages) + ' of them wages, at ' + (R.ledger.rate || '+' + R.rate + '/h') + ' now.'));
      list.appendChild(row('economy.preset', 'Speed', Object.keys(SPEED).map(k => ({ id: k, chip: SPEED[k][0], name: SPEED[k][1], kind: 'wide' })), E.preset, choose('economy', 'preset'), hookNote(r, 'economy', 'preset') || SPEED[E.preset][2]));
      const shops = E.knight_shops !== false;
      list.appendChild(toggleRow('economy.knight_shops', 'The knight buys from the wish list', shops, () => store.choose('economy', 'knight_shops', !shops),
        shops ? 'The knight buys the first item on the wish list once the purse covers it.' : 'The knight saves and buys nothing: buy from the Shop yourself.'));
      const adv = el('button', 'kws-btn krl-adv', (rl.adv ? '▾' : '▸') + ' ADVANCED: EVERY RATE');
      adv.type = 'button'; adv.dataset.focus = 'adv'; adv.setAttribute('aria-expanded', String(rl.adv));
      adv.addEventListener('click', () => { rl.adv = !rl.adv; render(); if (rl.adv) showAdv(); });
      list.appendChild(adv);
      if (!rl.adv) list.appendChild(el('p', 'krl-note', 'Twelve rates: the wage, the work and sleep factors, each device, the six bounties, the reward for a fault fixed and the bonus for a full day. Each is the normal speed\'s; the speed above multiplies it.'));
      else for (const [k, label, step, src, says, times] of RATES) {
        const v = E[k], f = S[k], read = sourceRead(src), mine = r.from.economy[k] === 'saved', rowEl = el('div', 'krl-rate' + (read ? '' : ' grey'));
        const to = d1 => n => Math.max(f.min, Math.min(f.max, Math.round((n + d1) * 100) / 100));
        const stepEl = stepper({ key: k, v, say: n => rateText(n, times), less: ['Less: ' + label, to(-step)], more: ['More: ' + label, to(step)], save: n => store.choose('economy', k, n) });
        const rs = el('button', 'kws-btn krl-reset', 'RESET'), key = 'rate|' + k, dflt = dv.values[k]; rs.type = 'button'; rs.dataset.focus = 'r|' + k; rs.disabled = !mine;
        rs.setAttribute('aria-label', 'Reset: ' + label);
        rs.addEventListener('click', () => { if (keepUndo(key, 'Back to ' + rateText(dflt, times) + '.', () => store.clear('economy', k))) toUndo(key); });
        rowEl.append(el('div', 'krl-rlabel', label), stepEl, rs, el('div', 'krl-help', read ? says + ' Default ' + rateText(dflt, times) + '.' : NO_SOURCE[src] + ' The rate can still be set.'));
        const said = undoLine(key);
        if (said) rowEl.appendChild(said);
        list.appendChild(rowEl);
      }
      list.appendChild(reset('economy', { what: 'rates', said: 'Every rate is', words: 'the ' + dv.values.preset + ' speed at a wage of ' + numText(dv.values.wage) + ' an hour', fromConfig: dv.fromConfig, hooked: false }));
    }
    /* Whether the Decorate page itself is shown: the entry, on its Decorate tab. */
    const decorOn = () => st.page === 'decorate' && realmTab() === 'decorate';
    function buildRealm(box, prev, r) {
      if (!realmOn()) { buildDecorate(box, prev, r); return; }
      // the Decorate tab's line stands beside the tabs
      const head = rl.tab === 'decorate' ? el('div', 'kdc-head') : null;
      if (head) box.appendChild(head);
      realmTabs(head || box);
      rl.key = realmKey();
      if (rl.tab === 'bestiary' && KW.bestiaryPage) { buildBestiary(box, r); return; }
      if (rl.tab === 'shop') buildShop(box, r);
      else if (rl.tab === 'economy') buildEconomy(box, r);
      else buildDecorate(box, prev, r, head);
    }

    const choose = (sec, k) => v => store.choose(sec, k, v);

    /* ---- The Seasons page ---------------------------------------------------------------------------
       The switch over them all, the household's dates, the day the knight first went on watch, and a
       switch for each season and holiday in the order of the year (docs/display.md, Seasons). dt.form
       is the date being written, in the page's place until it is saved or cancelled:
       { kind: 'date', was, at, name, month, day, note }, was the date it changes and at its place in
       the list, or null for a new one; or { kind: 'since', year, month, day, note }. The page is built
       from it, so that a page built again loses nothing written. dt.field is its text field, and dt.by
       the button that opened it and how far the page was scrolled. */
    const dt = { form: null, field: null, by: null };
    /* Whether a name is being written. */
    const writing = () => !!(dt.form && dt.field && document.activeElement === dt.field);
    /* The switch over them all, on the Display page and at the head of the Seasons page. */
    const seasonsRow = r => row('seasons', 'Seasons', [{ id: true, chip: 'On', name: 'Seasonal decorations in their season', kind: 'text' }, { id: false, chip: 'Off', name: 'No seasonal decorations', kind: 'text' }],
      r.values.display.seasons, choose('display', 'seasons'), hookNote(r, 'display', 'seasons'));
    const datesNow = () => store.now().dates, listNow = () => datesNow().list || [];
    /* Saves the dates with next laid over them, in one write; an empty list, and a key of next that is
       undefined, are left out. */
    function putDates(next) {
      const d = Object.assign({}, datesNow(), next);
      for (const k of Object.keys(d)) if (d[k] === undefined || (Array.isArray(d[k]) && !d[k].length)) delete d[k];
      return store.setDates(d);
    }
    /* Where the date e, shown at i, is in the list now: another display may have changed the list since
       the page was built. -1 once it is gone. */
    function dateAt(list, e, i) {
      const is = x => !!x && x.name === e.name && x.day === e.day;
      return is(list[i]) ? i : list.findIndex(is);
    }
    /* Puts to in the place of the date e, or takes e off the list with null. */
    function changeDate(e, i, to) {
      const list = listNow().slice(), at = dateAt(list, e, i);
      if (at < 0) { render(); return; }
      list.splice(at, 1, ...(to ? [to] : []));
      if (!putDates({ list })) { st.notes.dates = dateLines.unsaved; render(); }
    }
    const dateOf = (name, day, on) => Object.assign({ name, day }, on ? {} : { on: false });
    /* A name, a line under it and what may be done with it, beside them or under them. */
    function itemRow(cls, name, line, acts) {
      const r = el('div', 'kws-date' + cls), nm = el('div', 'dname', name), box = el('div', 'dacts');
      nm.appendChild(el('small', '', line));
      box.append(...acts); r.append(nm, box);
      return r;
    }
    function button(text, label, focus, cls, fn) {
      const b = el('button', 'kws-btn' + cls, text);
      b.type = 'button'; b.dataset.focus = focus; if (label) b.setAttribute('aria-label', label);
      b.addEventListener('click', fn);
      return b;
    }
    function buildSeasons(list, prev, r) {
      dt.field = null;
      // a server that has gone leaves nothing to save a date to
      if (dt.form && store.mode() !== 'server') dropForm();
      if (dt.form) { buildDateForm(list); return; }
      const v = r.values.display, dates = r.dates || {}, mine = dates.list || [], served = store.mode() === 'server', off = v.seasons === false;
      list.appendChild(seasonsRow(r));
      if (off) list.appendChild(el('p', 'kws-line', dateLines.off));
      list.appendChild(el('p', 'kws-intro kws-head2', 'Your dates'));
      if (!served) list.appendChild(el('p', 'kws-intro', dateLines.local));
      else {
        list.appendChild(el('p', 'kws-intro', dateLines.what));
        if (mine.length && !off && v.season_household === false) list.appendChild(el('p', 'kws-line', dateLines.waits));
        const hid = shadowed(mine);
        mine.forEach((e, i) => {
          const on = e.on !== false, says = e.name + ', ' + yearDayWords(e.day);
          list.appendChild(itemRow(' own' + (on ? '' : ' out') + (off || v.season_household === false ? ' dim' : ''), e.name, eachYear(e.day) + (hid[i] ? '. ' + hid[i].name + ' shows that day.' : ''), [
            toggle(says, on, () => changeDate(e, i, dateOf(e.name, e.day, !on)), 'dates|on.' + i),
            button('EDIT', 'Edit: ' + says, 'dates|edit.' + i, '', x => openForm({ kind: 'date', was: e, at: i, name: e.name, month: +e.day.slice(0, 2), day: +e.day.slice(3), note: '' }, 'dates|edit.' + i, x)),
            button('REMOVE', 'Remove: ' + says, 'dates|remove.' + i, '', () => { if (keepUndo('dates|list', e.name + ' is removed.', () => changeDate(e, i, null))) toUndo('dates|list'); })
          ]));
        });
        const gone = undoLine('dates|list');
        if (gone) list.appendChild(gone);
        else if (!mine.length) list.appendChild(el('p', 'kws-intro', dateLines.none));
        if (st.notes.dates) list.appendChild(el('p', 'kws-line', st.notes.dates));
        if (mine.length >= DATES.list) list.appendChild(el('p', 'kws-intro', dateLines.full));
        else {
          const add = el('div', 'kws-add'), now = new Date();
          add.appendChild(button('ADD A DATE', '', 'dates|add', '', x => openForm({ kind: 'date', was: null, at: -1, name: '', month: now.getMonth() + 1, day: now.getDate(), note: '' }, 'dates|add', x)));
          list.appendChild(add);
        }
        // the day the knight first went on watch, which only the household can tell the page: the collector's
        // own record is not in the state file
        list.appendChild(el('p', 'kws-intro kws-head2', 'On watch since'));
        const set = dates.since, now = new Date();
        const from = set ? { year: +set.slice(0, 4), month: +set.slice(5, 7), day: +set.slice(8) } : { year: now.getFullYear(), month: now.getMonth() + 1, day: now.getDate() };
        const edit = button(set ? 'EDIT' : 'SET THE DAY', set ? 'Edit: on watch since ' + sinceWords(set) : '', 'dates|since', '', x => openForm(Object.assign({ kind: 'since', note: '' }, from), 'dates|since', x));
        if (set) {
          list.appendChild(itemRow(' own', sinceWords(set), dateLines.since, [edit, button('USE THE COLLECTOR\'S', 'Use the collector\'s own record', 'dates|own', '',
            () => { if (keepUndo('dates|since', 'The collector\'s own record is used again.', () => putDates({ since: undefined }))) toUndo('dates|since'); })]));
        } else {
          list.appendChild(el('p', 'kws-intro', dateLines.own));
          const back = undoLine('dates|since'), add = el('div', 'kws-add');
          if (back) list.appendChild(back);
          add.appendChild(edit); list.appendChild(add);
        }
      }
      list.appendChild(el('p', 'kws-intro kws-head2', 'Seasons and holidays'));
      for (const id of SEASON_IDS) {
        const k = 'season_' + id, on = v[k] === true, x = itemRow((on ? '' : ' out') + (off ? ' dim' : ''), seasonLabel(id), seasonLines.about(id), [toggle(seasonLabel(id), on, () => store.choose('display', k, !on), 'season|' + id)]);
        const note = hookNote(r, 'display', k);
        if (note) x.appendChild(el('div', 'kws-note', note));
        list.appendChild(x);
      }
      const keys = DISPLAY_PAGES.seasons, d = defaultsOf('display', keys);
      list.appendChild(reset('display', { what: 'choices', said: 'The seasons are', words: seasonsWords(d.values) + (served ? '. Your dates stay as they are' : ''), fromConfig: d.fromConfig, hooked: hooked(r, 'display', keys) }, keys));
    }
    /* Opens the form in the page's place. With the keyboard the first field takes the focus; a finger
       leaves it to the heading, so that no keyboard comes up over the form unasked. */
    function openForm(form, key, e) {
      const list = main.querySelector('.kws-list');
      dt.by = { key, top: list ? list.scrollTop : 0 }; dt.form = form; st.notes = {};
      render();
      focusFirst(e && e.detail === 0 ? [form.kind === 'date' ? 'dates|name' : 'm|date.day'] : ['dates|head']);
    }
    /* Closes the form, keeping nothing of it, and goes back to where it was opened. Returns whether
       one was open. */
    function leaveForm() {
      if (!dt.form) return false;
      dropStep();
      const by = dt.by;
      dropForm(); render();
      const list = main.querySelector('.kws-list');
      if (list) list.scrollTop = by.top;
      focusFirst([by.key, 'dates|add', 'dates|since']);
      return true;
    }
    const dropForm = () => { dt.form = dt.field = dt.by = null; };
    const round = (n, most) => (n < 1 ? most : n > most ? 1 : n);
    /* The form's day held to one there is, and the watch's to today at the latest. */
    function holdDay(f) {
      f.day = Math.min(f.day, daysIn(f.month, f.year));
      const now = new Date(), t = [now.getFullYear(), now.getMonth() + 1, now.getDate()];
      if (f.kind === 'since' && f.year + two(f.month) + two(f.day) > t[0] + two(t[1]) + two(t[2])) [f.year, f.month, f.day] = t;
    }
    function buildDateForm(list) {
      const f = dt.form, since = f.kind === 'since', head = el('p', 'kws-intro kws-head2 kws-formhead', since ? 'On watch since' : f.was ? 'Change a date' : 'A new date');
      head.tabIndex = -1; head.dataset.focus = 'dates|head';
      list.appendChild(head);
      const line = (label, node) => { const r = el('div', 'kws-row'), box = el('div', 'kws-opts'); box.appendChild(node); r.append(el('div', 'kws-label', label), box); list.appendChild(r); };
      if (!since) {
        const field = dt.field = el('input', 'kws-text');
        Object.assign(field, { type: 'text', value: f.name, autocomplete: 'off', spellcheck: false, enterKeyHint: 'next', placeholder: 'Such as Grandma\'s birthday' });
        field.dataset.focus = 'dates|name'; field.setAttribute('aria-label', 'Name, at most ' + DATES.name + ' characters');
        const wrote = e => {
          touch();
          if (e.isComposing) return;
          const cut = clipName(field.value);
          if (cut !== field.value) { const at = Math.min(field.selectionStart, cut.length); field.value = cut; field.setSelectionRange(at, at); }
          f.name = field.value; f.note = '';
          const is = tidyName(f.name);
          sayLine();
          READY_NAMES.forEach(n => { const b = main.querySelector('[data-focus="dates.ready=' + n + '"]'); if (b) { b.classList.toggle('on', n === is); b.setAttribute('aria-pressed', String(n === is)); } });
        };
        field.addEventListener('input', wrote); field.addEventListener('compositionend', () => wrote({}));
        // Enter goes on to the day, and saves nothing by itself
        field.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); focusFirst(['m|date.day']); } });
        line('Name', field);
        const ready = row('dates.ready', 'Or tap one', READY_NAMES.map(n => ({ id: n, chip: n, kind: 'wide' })), tidyName(f.name), n => { f.name = n; f.note = ''; render(); });
        ready.classList.add('kws-ready'); list.appendChild(ready);
      }
      const steps = el('div', 'kws-dates'), step = (k, name, say, to) => steps.appendChild(stepper({ key: 'date.' + k, v: f[k], say, less: [name + ' before', to(-1)], more: [name + ' after', to(1)],
        save: n => { f[k] = n; f.note = ''; holdDay(f); render(); } }));
      step('day', 'The day', String, d1 => n => round(n + d1, daysIn(f.month, f.year)));
      step('month', 'The month', n => MONTH_NAMES[n - 1], d1 => n => round(n + d1, 12));
      if (since) step('year', 'The year', String, d1 => n => Math.max(+DATES.first.slice(0, 4), Math.min(new Date().getFullYear(), n + d1)));
      line('Day', steps);
      const day = two(f.month) + '-' + two(f.day), next = f.year + 1;
      // what the day comes to, or in its place why it is not saved
      const says = el('p'), sayLine = () => {
        says.className = f.note ? 'kws-line kws-formline' : 'kws-intro kws-formline';
        says.textContent = f.note || (since ? 'The first anniversary is on ' + dayWords(next + '-' + (day === '02-29' ? '02-28' : day)) + ' ' + next + '.' : 'Every year on ' + eachYear(day) + '. Anyone who can open this display can see it.');
      };
      sayLine(); says.setAttribute('role', 'status'); list.appendChild(says);
      const acts = el('div', 'kws-add');
      acts.append(button('SAVE', '', 'dates|save', ' kws-save', saveForm), button('CANCEL', '', 'dates|cancel', '', leaveForm));
      list.appendChild(acts);
    }
    function saveForm() {
      const f = dt.form, say = text => { f.note = text; render(); };
      let next;
      if (f.kind === 'since') next = { since: f.year + '-' + two(f.month) + '-' + two(f.day) };
      else {
        const name = tidyName(f.name), list = listNow().slice(), at = f.was ? dateAt(list, f.was, f.at) : -1;
        if (!name) { say(dateLines.unnamed); return; }
        // one taken off the list meanwhile, on another display, is put on again
        if (at < 0 && list.length >= DATES.list) { say(dateLines.full); return; }
        const one = dateOf(name, two(f.month) + '-' + two(f.day), at < 0 || list[at].on !== false);
        if (at < 0) list.push(one); else list[at] = one;
        next = { list };
      }
      if (!putDates(next)) { say(dateLines.unsaved); return; }
      leaveForm();
    }

    /* ---- The pages ---------------------------------------------------------------------------------- */
    /* Each page, in the rail's order; a label as a function takes the words of the world in use. */
    const PAGES = {
      world: { label: 'World', build: buildWorld },
      // the whole page, a scene that takes the room it has: no list that scrolls and no preview;
      // while the collector keeps a realm, the Realm, whose other three tabs are lists
      decorate: { label: () => (realmOn() ? 'Realm' : 'Decorate'), whole: () => realmTab() === 'decorate',
        scope: () => (realmTab() === 'shop' ? 'Prices are the packs\'. Bought is owned for good, in every world.' : realmTab() === 'bestiary' && !st.unsaved ? KW.bestiaryPage.WORDS.scope : realmTab() === 'decorate' && keepHook ? decorLines.hook : ''), build: buildRealm },
      knight: { label: () => pageLabel('knight'), build(list, prev, r) {
        const pack = K.basePack(), cat = store.catalogue();
        if (!pack) list.appendChild(el('p', 'kws-line', 'The knight is drawn from code, which has only the default look: the base pack could not be used (see Status). Choices made here are kept and show once it can.'));
        else {
          const rows = knightRows(r, store.parts(r.values.look.world), pack, cat, K.status), many = Object.keys(cat.worlds).length > 1;
          for (const x of rows) {
            // the armour's line says where its pieces come from: the base pack alone, or each world's
            if (x.intro) { list.appendChild(el('p', 'kws-intro', many ? x.intro : 'Armour: each piece from the base pack, worn on every build.')); continue; }
            list.appendChild(partRowEl(x, r, id => store.choosePart(x.k, id), hookNote(r, 'look', x.k)));
          }
        }
        list.appendChild(lookReset(r, 'knight', 'look', pageLabel('knight') + ' is', knightWords));
        prev.appendChild(el('h2', '', 'As the knight will look'));
        const cv = el('canvas'); cv.id = 'kws-knights'; prev.appendChild(cv);
        const caps = el('div', 'caps'); caps.appendChild(el('span', '', 'Helmet on')); caps.appendChild(el('span', '', 'Helmet off')); prev.appendChild(caps);
        prev.appendChild(el('h2', 'home', 'At home, gear at rest'));
        const home = el('canvas', 'scene'); home.dataset.scene = 'house'; prev.appendChild(home);
        // a helmet with no rest view is not drawn at rest, and the line under the house says so
        const helm = drawnValue(r.values.look, 'helmet'), hid = isLong(helm) ? helm : 'kw.base/' + itemId('helmet', helm), g = cat.gear[hid];
        if (g && !g.rest) prev.appendChild(el('p', 'kws-prevnote home', 'The ' + lower(named('look', 'helmet', helm)) + ' has no resting place drawn, so the stool stays bare.'));
      } },
      monarch: { label: () => pageLabel('monarch'), build(list, prev, r) {
        const pack = K.basePack(), v = r.values.look, e = monOf(r), cat = store.catalogue();
        const rows = patronRows(r, store.parts(v.world), pack, cat, wordLabels());
        list.appendChild(partRowEl(rows[0], r, choose('look', 'monarch'), hookNote(r, 'look', 'monarch')));
        if (pack) {
          // the first choice of hair and robe is the monarch's own colours, which saves nothing for the key
          const pickOr = k => id => (id === null ? store.clear('look', k) : store.choose('look', k, id));
          for (const x of rows.slice(1)) list.appendChild(partRowEl(x, r, x.k === 'monarch_skin' ? choose('look', x.k) : pickOr(x.k), hookNote(r, 'look', x.k)));
        } else list.appendChild(el('p', 'kws-line', 'The monarch\'s skin tones and colours come from the base pack, which could not be used (see Status), so the monarch keeps the court\'s own.'));
        list.appendChild(lookReset(r, 'monarch', 'choices', pageLabel('monarch') + ' is', monarchWords));
        prev.appendChild(el('h2', '', 'At court'));
        const cv = el('canvas', 'court'); cv.id = 'kws-court'; cv.dataset.skin = e.patron.skin ? e.patron.skin.id : ''; prev.appendChild(cv);
      } },
      /* The cast: the pet and its coat, the foe and the pest, from every loaded world. */
      pet: { label: 'The cast', build(list, prev, r) {
        const cat = store.catalogue(), rows = castRows(r, store.parts(r.values.look.world), K.basePack(), cat, wordLabels());
        list.appendChild(el('p', 'kws-intro', 'Who shares the scenes with the knight: the pet that catches the flies the knight cannot, indoors and while the knight is busy; the foe that comes when an address is banned; and the pest a blocked advert turns into.'));
        const dcoat = store.fallback().values.look.pet_coat;
        for (const x of rows) {
          if (x.k === 'pet_coat') for (const c of x.groups[0].choices) c.sub = c.id === dcoat ? 'Default' : '';
          list.appendChild(partRowEl(x, r, choose('look', x.k), hookNote(r, 'look', x.k)));
        }
        list.appendChild(lookReset(r, 'pet', 'cast', 'The cast is', castWords));
        prev.appendChild(el('h2', '', 'At home'));
        const cv = el('canvas', 'pethome'); cv.id = 'kws-pethome'; prev.appendChild(cv);
      } },
      display: { label: 'Display', build(list, prev, r) {
        const v = r.values.display;
        list.appendChild(row('headline', 'Headline size', HEADLINES.map(([id, name, px]) => {
          const s = el('span', 'hl', 'AT COURT'); s.style.fontSize = px + 'px';
          return { id, html: s, name, label: name, kind: 'text' };
        }), v.headline, choose('display', 'headline'), hookNote(r, 'display', 'headline')));
        const twelve = el('span', '', '9:42'); twelve.appendChild(el('small', '', 'PM'));
        list.appendChild(row('clock', 'Clock', [{ id: 24, chip: '21:42', name: '24 hour', kind: 'text' }, { id: 12, html: twelve, name: '12 hour', label: '9:42 PM', kind: 'text' }],
          v.clock, choose('display', 'clock'), hookNote(r, 'display', 'clock')));
        list.appendChild(row('temperature', 'Temperature', [{ id: 'celsius', chip: '7\u00b0C', name: 'Celsius', kind: 'text' }, { id: 'fahrenheit', chip: '45\u00b0F', name: 'Fahrenheit', kind: 'text' }],
          v.temperature, choose('display', 'temperature'), hookNote(r, 'display', 'temperature')));
        list.appendChild(row('server_details', 'Server details', [{ id: false, chip: 'Off', name: 'The time and the weather alone', kind: 'text' },
          { id: true, chip: 'On', name: 'Also the last backup, the containers and the blocked adverts', kind: 'text' }],
          v.server_details, choose('display', 'server_details'), hookNote(r, 'display', 'server_details')));
        list.appendChild(row('helmet_indoors', 'Helmet indoors', [{ id: false, chip: 'Off', name: 'In the house and smithy', kind: 'text' }, { id: true, chip: 'On', name: 'Kept on everywhere', kind: 'text' }],
          v.helmet_indoors, choose('display', 'helmet_indoors'), hookNote(r, 'display', 'helmet_indoors')));
        list.appendChild(row('lightning', 'Lightning flash', [{ id: true, chip: 'On', name: 'The sky flashes in a storm', kind: 'text' }, { id: false, chip: 'Off', name: 'The storm without the flash', kind: 'text' }],
          v.lightning, choose('display', 'lightning'), hookNote(r, 'display', 'lightning')));
        list.appendChild(seasonsRow(r));
        const keys = DISPLAY_PAGES.display, d = defaultsOf('display', keys);
        list.appendChild(reset('display', { what: 'choices', said: 'The display is', words: displayWords(d.values), fromConfig: d.fromConfig, hooked: hooked(r, 'display', keys) }, keys));
      } },
      seasons: { label: 'Seasons', build: buildSeasons },
      quiet: { label: 'Quiet scenes', build(list, prev, r) {
        const on = r.values.quiet.scenes, mins = r.values.quiet.minutes, cat = store.catalogue(), groups = quietGroups(r, cat), sn = k => named('scenes', '', k);
        // a scene that is bought and owned (format 1.11) stands after the base world's scenes, with a
        // switch that puts it away or brings it back: the world's away, which the Decorate page's
        // switch writes too. It is no part of the rotation the settings give; the page adds it at the
        // end while it is open (docs/page.md, The engine's input), so the one scene that must stay is
        // one of the settings' own
        const bought = upgrades().filter(u => u.opens && ownsUp(u) && has(KW.scenes, u.scene)), away = awayNow(), alsoUp = bought.some(u => !away.has(u.long));
        const home = groups.find(g => g.scenes.includes(SCENES[0])) || groups[0] || null;
        const boughtRows = () => {
          for (const u of bought) {
            const up = !away.has(u.long), row2 = el('div', 'kws-scene' + (up ? '' : ' out')), cv = el('canvas'); cv.dataset.scene = u.scene;
            const nm = el('div', 'sname', u.name); nm.appendChild(el('small', '', up ? 'In the rotation, after the rest' : 'Put away'));
            row2.append(cv, nm, toggle(u.name + ' in the rotation', up, () => {
              st.notes.quiet = setUp(u.long, !up) ? '' : 'That could not be saved.';
              render();
            }, 'scene|' + u.scene));
            list.appendChild(row2);
          }
        };
        for (const g of groups) {
          // the scenes under their world's name once another world gives quiet scenes
          if (groups.length > 1) list.appendChild(el('p', 'kws-intro kws-head2', g.name));
          for (const k of g.scenes) {
            const inIt = on.includes(k), row2 = el('div', 'kws-scene' + (inIt ? '' : ' out')), cv = el('canvas'); cv.dataset.scene = k;
            const nm = el('div', 'sname', sn(k)); nm.appendChild(el('small', '', inIt ? (on.length === 1 && !alsoUp ? 'The only scene: it stays on screen' : 'In the rotation') : 'Left out'));
            row2.appendChild(cv); row2.appendChild(nm);
            row2.appendChild(toggle(sn(k) + ' in the rotation', inIt, () => {
              // the rotation as it is now: another display may have changed it under this press
              const was = store.now().values.quiet.scenes, rest = was.filter(x => x !== k);
              if (inIt && !rest.length) { st.notes.quiet = 'One scene at least stays in the rotation.'; render(); return; }
              st.notes.quiet = '';
              // a scene switched back on joins the end of the rotation
              store.choose('quiet', 'scenes', inIt ? rest : was.includes(k) ? was : was.concat(k));
            }, 'scene|' + k));
            list.appendChild(row2);
          }
          if (g === home) boughtRows();
        }
        if (!home) boughtRows();
        const ownQ = store.parts(r.values.look.world).quiet.scenes;
        if (!same(on, ownQ)) list.appendChild(el('div', 'kws-note kws-differs kws-wide', 'Changed from the ' + worldNamed(r.values.look.world) + ' world\'s own: ' + lower(named('quiet', 'scenes', ownQ)) + '.'));
        if (st.notes.quiet) list.appendChild(el('div', 'kws-note kws-wide', st.notes.quiet));
        const choices = MINUTE_CHOICES.includes(mins) ? MINUTE_CHOICES : MINUTE_CHOICES.concat(mins).sort((a, b) => a - b);
        list.appendChild(row('minutes', 'Each shows for', choices.map(m => ({ id: m, chip: String(m), name: 'min', kind: 'text', label: m + ' minutes' })), mins, choose('quiet', 'minutes'),
          (r.from.quiet.minutes === 'built-in' && o.info().mode === 'demo' ? 'The demo shows each scene for a minute until a length is chosen here or in config.toml.' : hookNote(r, 'quiet', 'minutes'))));
        const d = defaultsOf('quiet').values, n = d.scenes.length;
        const dw = (same(d.scenes, SCENES) ? 'all five scenes' : n === 1 ? 'the ' + lower(sn(d.scenes[0])) + ' alone' : d.scenes.map(x => lower(sn(x))).join(', ').replace(/, ([^,]*)$/, ' and $1')) + ', ' + d.minutes + (d.minutes === 1 ? ' minute' : ' minutes') + ' each';
        list.appendChild(reset('quiet', { what: 'choices', said: 'The quiet scenes are', words: dw + '. These scenes show only while all is quiet; anything the knight has to act out comes first', fromConfig: defaultsOf('quiet').fromConfig, hooked: hooked(r, 'quiet') }));
      } },
      scenes: { label: 'Scenes', build(list, prev, r) {
        const offer = store.offered(), conds = Object.keys(offer), f = store.fallback(), cat = store.catalogue(), dflt = {};
        for (const c of conds) dflt[c] = typeof f.values.scenes[c] === 'string' ? f.values.scenes[c] : f.world.homes[c];
        list.appendChild(el('p', 'kws-intro', 'Where the knight acts out each of these. ' +
          'A condition only one scene can act, and the night, which needs the bed, keep their own scene.'));
        if (!conds.length) list.appendChild(el('p', 'kws-line', 'No condition has more than one scene that can act it.'));
        for (const x of sceneRows(r, store.parts(r.values.look.world), offer, dflt, K.basePack(), cat)) list.appendChild(partRowEl(x, r, choose('scenes', x.k), hookNote(r, 'scenes', x.k)));
        const set = conds.filter(c => f.from.scenes[c] === 'defaults');
        const dw = set.length ? set.map(c => lower(CONDITION_NAMES[c] || c) + ' in the ' + lower(named('scenes', c, f.values.scenes[c]))).join(', ').replace(/, ([^,]*)$/, ' and $1') + ', and the rest in their own scenes'
          : 'each condition in its own scene';
        list.appendChild(reset('scenes', { what: 'choices', said: 'The scenes are', words: dw, fromConfig: set.length > 0, hooked: hooked(r, 'scenes') }));
      } },
      status: { label: 'Status', scope: 'What this display knows. Read only.', build(list) {
        const s = K.status || { base: null, refused: [], source: 'code', note: '' }, info = o.info(), view = info.view;
        st.said = saidOf(info);
        const stat = (label, fill) => { const d = el('dl', 'kws-stat'); d.appendChild(el('dt', '', label)); const dd = el('dd'); fill(dd); d.appendChild(dd); list.appendChild(d); };
        const line = (dd, cls, text) => { const p = el('div', cls, text); dd.appendChild(p); return p; };
        const hhmm = ms => { const d = new Date(ms), c = clock(d.getHours(), d.getMinutes(), store.now().values.display.clock); return c.time + (c.half ? ' ' + c.half : ''); };
        // first, what is active now: the headline and the conditions its +N MORE counts
        stat('Active now', dd => {
          const a = activeLines(view, info.mode, store.now().values.display.clock, Date.now(), info.last);
          for (const [cls, text] of a.lines) line(dd, cls, text);
          if (!a.items.length) return;
          const ul = el('ul', 'kws-active'); dd.appendChild(ul);
          for (const [cls, text] of a.items) ul.appendChild(el('li', cls, text));
        });
        stat('Version', dd => {
          const p = line(dd, '', 'Page '); p.appendChild(el('code', '', info.version));
          line(dd, 'quiet', info.version === 'dev' ? 'The repository\'s own copy, which never checks for a new version.' : 'It reloads by itself when a new version is deployed.');
          const src = el('a', '', 'Source code (AGPL-3.0)'); src.href = SOURCE; src.target = '_blank'; src.rel = 'noopener noreferrer'; src.style.color = 'inherit';
          line(dd, 'quiet', '').appendChild(src);
        });
        stat('State file', dd => {
          if (view) { const p = line(dd, isCurrent(info.last) ? 'ok' : 'warn', ''); p.id = 'kws-fresh'; fresh(); }
          for (const [cls, text] of fileLines(view, info.mode, store.now().values.display.clock, Date.now(), info.last)) line(dd, cls, text);
        });
        stat('Sources', dd => {
          const src = view ? view.sources : [];
          if (!src.length) { line(dd, 'quiet', view ? 'The state file lists none.' : 'None known.'); return; }
          // a report that is not current says how the sources were, not how they are
          const bad = src.filter(x => !x.ok), now = isCurrent(info.last), then = now ? '' : ' at the last report';
          if (!bad.length) { line(dd, now ? 'ok' : 'quiet', 'All ' + src.length + ' working' + then + '.'); return; }
          line(dd, 'warn', (src.length - bad.length) + ' of ' + src.length + ' working' + then + '. Failing:');
          const ul = el('ul'); dd.appendChild(ul);
          for (const x of bad) {
            const li = el('li'); li.appendChild(el('code', '', x.name));
            li.appendChild(document.createTextNode(': ' + (x.error || 'no reason given') + (x.at !== null ? ', last read at ' + hhmm(x.at) : '')));
            ul.appendChild(li);
          }
        });
        stat('Server', dd => { for (const [cls, text] of serverLines(view, info.mode, store.now().values.display.clock, Date.now())) line(dd, cls, text); });
        stat('Weather', dd => {
          const now = Date.now(), sky = view && KW.state ? KW.state.skyOf(view, now) : null;
          const shown = store.now().values.display;
          for (const [cls, text] of weatherLines(view, info.mode, shown.clock, sky, now, shown.temperature)) line(dd, cls, text);
          if (!creditOn(view)) return;
          // the credit the source's licence asks for, its links opened beside the display as the source code's is
          const C = WEATHER_CREDIT, link = (text, href) => { const a = el('a', '', text); a.href = href; a.target = '_blank'; a.rel = 'noopener noreferrer'; a.style.color = 'inherit'; return a; };
          const p = line(dd, 'quiet', C.text); p.appendChild(link(C.name, C.url)); p.appendChild(document.createTextNode(', ')); p.appendChild(link(C.licence, C.licenceUrl));
        });
        stat('Usage counts', dd => { for (const [cls, text] of usageLines(view, info.mode)) line(dd, cls, text); });
        // the world in use, where each part comes from, and every fallback with its reason
        const r = store.now(), cat = store.catalogue(), pack = K.basePack(), labels = wordLabels(), WK = KW.world || {}, med = WK.status ? WK.status.pack : null;
        const w = cat.worlds[r.world.id] || { name: r.world.id, pack: null };
        const code = (p, text) => { p.appendChild(el('code', '', text)); return p; };
        const txt = (p, text) => { p.appendChild(document.createTextNode(text)); return p; };
        const packTxt = pk => (pk ? pk.id + ' ' + pk.version : 'code');
        const WHERE_SET = { hook: 'Set by the page\'s address.', saved: store.mode() === 'server' ? 'Chosen on this screen, for every display.' : 'Chosen on this screen, for this display.',
          defaults: 'Set in config.toml.', 'built-in': 'Nothing chooses a world, so the page uses its own.' };
        stat('World', dd => {
          // the base world's pack is the one KW.world drew from; another world's, as the catalogue read it
          const pk = r.world.id === BASE_WORLD ? med : w.pack ? { id: w.pack, version: w.version, signed: w.signed } : null;
          const p = line(dd, '', w.name + ', from '); code(p, packTxt(pk)); txt(p, pk ? (pk.signed ? ', signed.' : ', unsigned.') : '.');
          line(dd, 'quiet', WHERE_SET[r.world.from]);
        });
        stat('Parts', dd => {
          const diff = changedParts(r, store.parts(r.world.id)), mine = test => diff.filter(test);
          const part = (label, src, rest) => { const p = el('div', 'kws-part'); p.appendChild(el('span', 'pl', label + ': ')); code(p, src); if (rest) txt(p, rest); dd.appendChild(p); return p; };
          const changed = ds => (ds.length ? '; ' + listed(ds.map(d => partWords(d, pack, cat, labels) + (d.from === 'defaults' ? ' from config.toml' : d.from === 'hook' ? ' from the address' : ' chosen here'))) : '') + '.';
          const kb = s.base;
          // a part of another pack named by its long name comes from that pack, as the world reads it
          const OP = (WK.others && WK.others.packs) || [], packOf = n => (isLong(n) ? OP.find(x => x.id === n.split('/')[0]) || null : null);
          const srcOf = (names, own) => { const ps = names.map(packOf).filter(Boolean).filter((x, i, a) => a.indexOf(x) === i); return ps.length ? ps.map(packTxt).join(', ') : own; };
          if (!kb) line(dd, 'warn', pageLabel('knight') + ' is drawn from code: ' + (String(s.note).split('drawn from code: ')[1] || 'the base pack could not be used') + '.');
          const L0 = r.values.look, gear = [L0.build, L0.skin, L0.hair, L0.tabard, L0.plume].concat(Object.values(L0.items || {}));
          part(pageLabel('knight'), kb ? srcOf(gear, kb.id + ' ' + kb.version) : 'code', ', as the world has it' + changed(mine(d => d.sec === 'look' && !/^(monarch|pet)/.test(d.k) && !['foe', 'critter', 'props', 'overlay', 'words'].includes(d.k))));
          const masked = r.masked.filter(m => m.key.indexOf('.') < 0 && m.level === 'defaults');
          if (masked.length) line(dd, 'quiet kws-sub', listed(masked.map(m => partWords({ sec: m.section, k: m.key, v: m.value }, pack, cat, labels))).replace(/^the/, 'The') +
            ' in config.toml ' + (masked.length === 1 ? 'gives' : 'give') + ' way to the world chosen ' + (r.world.from === 'hook' ? 'by the address.' : 'here.'));
          const cast = WK.cast && WK.cast.source === 'pack' ? packTxt(med) : 'code';
          part(pageLabel('monarch'), srcOf([r.values.look.monarch], cast), ', ' + lower(named('look', 'monarch', r.values.look.monarch)) + changed(mine(d => d.sec === 'look' && /^monarch/.test(d.k))));
          // a scene that is bought counts only while it is open on the wall
          const sc0 = WK.status ? WK.status.scenes : {}, sc = {};
          for (const k of Object.keys(sc0)) if (!(typeof WK.closed === 'function' && WK.closed(k) === true)) sc[k] = sc0[k];
          const fromCode = Object.keys(sc).filter(k => sc[k] === 'code'), n = Object.keys(sc).length;
          const NUM = ['none', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];
          const inUse = r.values.quiet.scenes.concat(Object.values(r.world.homes || {}), Object.values(r.values.scenes || {}));
          part('Scenes', srcOf(inUse, WK.status && WK.status.source === 'pack' ? packTxt(med) : 'code'), (fromCode.length ? ', ' + listed(fromCode.map(k => 'the ' + lower(SCENE_NAMES[k] || k))) + ' from code' : ', all ' + (NUM[n] || n)) +
            changed(mine(d => d.sec === 'quiet' || d.sec === 'scenes')));
          part('Cast', srcOf([r.values.look.foe, r.values.look.critter, r.values.look.pet], cast), ', the ' + lower(named('look', 'foe', r.values.look.foe)) + ', the ' + lower(named('look', 'critter', r.values.look.critter)) + ' and the ' +
            lower(named('look', 'pet', r.values.look.pet)) + ', ' + lower(named('look', 'pet_coat', r.values.look.pet_coat)) + changed(mine(d => d.k === 'foe' || d.k === 'critter' || /^pet/.test(d.k))));
          const dv = WK.devices || { kinds: {} }, setName = id => named('look', 'props', id), props = r.values.look.props, others = Object.keys(dv.kinds).filter(k => dv.kinds[k] !== props);
          const KIND_WORDS = { pi: 'the Pi', camera: 'the cameras', machine: 'the hosts', vm: 'the VMs', box: 'the other devices' };
          const src = props === BASE_WORLD ? (WK.props && WK.props.source === 'pack' ? packTxt(med) : 'code') : props.split('/')[0];
          part('Devices', src, ', ' + setName(props) + (others.length ? '; ' + listed(others.map(k => (KIND_WORDS[k] || k) + ' from ' + setName(dv.kinds[k]))) : '') + '.');
          part('Words', WK.words && WK.words.source === 'pack' ? srcOf([WK.words.set], packTxt(med)) : 'the collector\'s', WK.overlay && WK.overlay.source === 'pack' ? ', with the ' + WK.overlay.name + ' overlay.' : '.');
        });
        stat('Fallbacks', dd => {
          const out = fallbackLines(r, WK, s, pack, cat, labels);
          if (!out.length) { line(dd, 'ok', 'None. Every part is drawn from where it is set.'); return; }
          line(dd, 'warn', out.length === 1 ? 'One part falls back:' : out.length + ' parts fall back:');
          const ul = el('ul'); dd.appendChild(ul);
          for (const [what, why] of out) { const li = el('li'); li.appendChild(el('code', '', what)); li.appendChild(document.createTextNode(why)); ul.appendChild(li); }
        });
        // the season laid, only while one is (KW.world.keep.lent)
        if (WK.keep && isObj(WK.keep.lent)) stat('Season', dd => line(dd, '', seasonLines.status(WK.keep.lent)));
        // what the keep places that the page cannot use, kept in the store until it can (KW.world.useKeep),
        // and what the season would put up and cannot
        const left = WK.keep && Array.isArray(WK.keep.ignored) ? keepLines(WK.keep.ignored, cat, WK.keep.lent) : [];
        if (left.length) stat('Decorations left out', dd => {
          line(dd, 'warn', left.length === 1 ? 'One placement is left out:' : left.length + ' placements are left out:');
          const ul = el('ul'); dd.appendChild(ul);
          for (const [what, why] of left) { const li = el('li'); li.appendChild(el('code', '', what)); li.appendChild(document.createTextNode(why)); ul.appendChild(li); }
        });
        stat('Refused packs', dd => {
          if (!s.refused.length) { line(dd, 'ok', 'None.'); return; }
          line(dd, 'warn', s.refused.length === 1 ? 'One pack was refused:' : s.refused.length + ' packs were refused:');
          const ul = el('ul'); dd.appendChild(ul);
          for (const x of s.refused) {
            const li = el('li'); li.appendChild(el('code', '', x.file || x.id || 'a pack with no name'));
            if (x.file && x.id) li.appendChild(document.createTextNode(' (' + x.id + ')'));
            li.appendChild(document.createTextNode(': refused at the ' + x.step + ' step. ' + x.reason));
            ul.appendChild(li);
          }
        });
        // where to look when something is off, as plain text: a wall's browser opens nothing
        list.appendChild(el('p', 'kws-line kws-calm', HELP_LINE));
      } }
    };
    function fresh() {
      const p = $('kws-fresh'), view = o.info().view;
      if (!p || !view) return;
      const n = Math.max(0, Math.round((Date.now() - view.generatedAt) / 1000));
      const text = 'Written ' + (n < 120 ? n + (n === 1 ? ' second' : ' seconds') : Math.round(n / 60) + ' minutes') + ' ago.';
      if (p.textContent !== text) p.textContent = text;
    }
    /* What the status page says of the state file, beside its age: the last answer and the
       conditions. The page is built again when it changes while open, so that conditions are not
       shown as current after the signal is lost. */
    const saidOf = i => JSON.stringify([i.last ? [i.last.kind, i.last.problem, i.last.kind === 'live' ? null : i.last.at] : null, i.view ? i.view.active : null]);
    function statusTick() { if (st.page === 'status' && st.said !== saidOf(o.info())) render(); }
    const monOf = r => engineInput(r, K.basePack(), 0);

    /* The rail, built once. */
    const rail = kws.querySelector('.kws-rail');
    const labelText = p => (typeof p.label === 'function' ? p.label() : p.label);
    for (const [k, p] of Object.entries(PAGES)) {
      const b = el('button', '', labelText(p)); b.type = 'button'; b.dataset.page = k;
      b.addEventListener('click', () => { st.page = k; st.notes = {}; leaveWall(); dropForm(); render(); });
      rail.appendChild(b);
    }

    /* The line under the title: a failed save says so until the next one succeeds; otherwise where
       choices are kept. */
    function scopeLine() {
      const page = PAGES[st.page], own = typeof page.scope === 'function' ? page.scope() : page.scope;
      scope.textContent = own || (st.unsaved || SCOPE[store.mode()]);
      scope.style.color = !own && st.unsaved ? '#ffb000' : '';
    }
    function render() {
      // a rate held down, or a row of the Shop's list, is drawn by the hold alone, and the page built
      // again as it is let go
      if (rl.step || rl.held) return;
      clearTimeout(st.due); st.due = 0;
      // what scrolls keeps its place while the same page, tab or wall is built again
      const r = store.now(), page = PAGES[st.page], view = [st.page, st.page === 'decorate' ? realmTab() : '', decorOn() && dc.wall ? 'wall' : dt.form ? 'form' : ''].join('|'), same = main.dataset.view === view;
      const scrolls = () => ['.kws-list', '.kdc', '.kdc-bar'].map(q => main.querySelector(q)), tops = scrolls().map(e => (e ? e.scrollTop : 0));
      const focus = document.activeElement && main.contains(document.activeElement) ? document.activeElement.dataset.focus : null;
      // where the cursor is in a name being written
      const cursor = writing() ? [dt.field.selectionStart, dt.field.selectionEnd] : null;
      // the pictures are painted again when the look changes, and when what the world draws does
      // (KW.world.changes: it started again with the downloaded packs, or a part gave way to code)
      const pk = JSON.stringify(knightLook(r)) + '|' + r.values.display.helmet_indoors + '|' + (KW.world ? KW.world.changes : 0);
      if (pk !== picKey) { picKey = pk; pics.clear(); }
      main.textContent = ''; main.dataset.page = st.page; main.dataset.view = view; dc.renders++;
      const whole = typeof page.whole === 'function' ? page.whole() : page.whole;
      if (!decorOn()) dc.P = null;
      // the question is of the page and the world it was asked in
      if (dc.ask && (!decorOn() || dc.ask !== (KW.world && KW.world.keep ? KW.world.keep.world : ''))) dc.ask = '';
      main.dataset.tab = st.page === 'decorate' ? realmTab() : '';
      const list = el('div', whole ? 'kdc' : 'kws-list'); main.appendChild(list);
      let prev = null;
      if (st.page === 'knight' || st.page === 'monarch' || st.page === 'pet') { prev = el('div', 'kws-prev'); main.appendChild(prev); }
      page.build(list, prev, r);
      // a phone on its side has no height for a preview over the options: it scrolls with them, first
      st.layout = layoutNow();
      if (prev && st.layout === 'flat') list.prepend(prev);
      if (same) scrolls().forEach((e, i) => { if (e && tops[i]) e.scrollTop = tops[i]; });
      scopeLine();
      rail.querySelectorAll('button').forEach(b => {
        const text = labelText(PAGES[b.dataset.page]);
        if (b.textContent !== text) b.textContent = text;
        if (b.dataset.page === st.page) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
      });
      if (focus && !focusFirst([focus])) focusFirst(focusAfter(focus));
      if (cursor && writing()) dt.field.setSelectionRange(...cursor);
      paintStill(r); idleTick();
    }
    /* What does not move: the monarchs, the pets and the scenes. */
    function paintStill(r) {
      const e = monOf(r);
      main.querySelectorAll('canvas[data-mon]').forEach(cv => blitWhole(cv, monarchPicture(cv.dataset.mon, e)));
      main.querySelectorAll('canvas[data-scene]').forEach(cv => blit(cv, scenePicture(cv.dataset.scene, r.values.display.helmet_indoors), true));
      main.querySelectorAll('canvas[data-world]').forEach(cv => blit(cv, worldPicture(cv.dataset.world, r.values.display.helmet_indoors), true));
      main.querySelectorAll('canvas[data-device]').forEach(cv => { const [set, kind] = cv.dataset.device.split('|'); blitWhole(cv, devicePicture(set, kind)); });
      const ct = $('kws-court'); if (ct) blit(ct, monarchPicture(r.values.look.monarch, e), false);
      main.querySelectorAll('canvas[data-foe]').forEach(cv => blit(cv, foePicture(cv.dataset.foe), false));
      main.querySelectorAll('canvas[data-critter]').forEach(cv => blit(cv, critterPicture(cv.dataset.critter), false));
      main.querySelectorAll('canvas[data-pet]').forEach(cv => { const [id, coat] = cv.dataset.pet.split('|'); blit(cv, petPicture(id, coat), false); });
      const ph = $('kws-pethome'); if (ph) blit(ph, petHome(r.values.look.pet, r.values.look.pet_coat, r.values.display.helmet_indoors), false);
    }
    /* What moves: the knights, every frame while the screen is open. */
    function loop() {
      requestAnimationFrame(loop);
      if (!st.open) return;
      const kn = $('kws-knights'); if (kn) drawKnights(kn, o.time());
      if (decorOn()) paintDecor(o.time()); else ghost.hidden = true;
      statusTick(); fresh();
    }
    requestAnimationFrame(loop);
    // changed says whether a choice was made while the screen was open; closing then reloads the
    // page, so that everything it draws starts again from the new settings
    let changed = false;
    // a change of the keep alone (moved false) is applied in place, and needs no reload; while an
    // item is pressed the page waits, and is built again as it is let go. A choice made here shows at
    // once, and news from outside once nothing is pressed (redraw). An UNDO that a change ends is ended
    // there and then, whichever page it is on
    store.on((moved, news) => {
      if (!st.open) return;
      if (moved !== false) changed = true;
      for (const k of Object.keys(st.undos)) undoOf(k);
      if (news) redraw(); else if (!dc.press) render();
    });
    // built again for the window's new size where the page is measured, and for a new layout, as when a
    // phone is turned or the website gives the demo the whole window; with an item or a row of the
    // Shop's list held, once it is let go
    window.addEventListener('resize', () => {
      if (!st.open) return;
      if (dc.press) refit(); else if (rl.held) { if (!rl.held.moved) rl.held.by = null; } else if (writing()) redraw(); else if (decorOn() || st.layout !== layoutNow()) render();
    });

    /* ---- Opening, closing, the idle close */
    let idleTimer = 0;
    // a trophy waits to be hung until the wall can be seen (KW.world, the moment a trophy is hung)
    const covered = on => { if (KW.world) KW.world.covered = on; };
    const touch = () => { st.lastTouch = performance.now(); };
    function open(page) {
      // set=shop, set=bestiary and set=economy open the Realm entry on that tab, and set=wall its
      // Decorate page on the trophy wall
      if (page === 'shop' || page === 'economy' || (page === 'bestiary' && KW.bestiaryPage)) { st.page = 'decorate'; rl.tab = page; }
      else if (page === 'wall') { st.page = 'decorate'; rl.tab = 'decorate'; } else if (page && PAGES[page]) st.page = page;
      // the Decorate page opens on the scene shown, nothing in hand
      Object.assign(dc, { scene: null, wall: page === 'wall', by: null, pick: null, drag: null, press: null, page: 0, note: '', ask: false });
      rl.held = null; st.fingers.clear(); dc.pressed.clear(); dropForm();
      st.notes = {}; st.undos = {}; st.open = true; changed = false; covered(true); kws.hidden = false; hideCue(); touch(); render();
      // once opened on this display, a tap no longer says how to reach the screen (main.js)
      markOpened(() => window.localStorage);
      clearInterval(idleTimer); idleTimer = setInterval(idleTick, 250);
      // the dialog takes the focus, so that the keyboard starts inside it, without a ring
      kws.querySelector('.kws-panel').focus({ preventScroll: true });
    }
    function close() {
      letStep(); rl.held = null; dc.drag = null; dc.press = null; ghost.hidden = true; st.fingers.clear(); dc.pressed.clear(); dropForm();
      st.open = false; kws.hidden = true; covered(false); clearInterval(idleTimer); if (kws.contains(document.activeElement)) document.activeElement.blur();
      if (changed) { changed = false; location.reload(); }
    }
    function idleTick() {
      if (!st.open) return;
      const left = Math.ceil(IDLE_S - (performance.now() - st.lastTouch) / 1000);
      if (left <= 0) { close(); return; }
      const soon = left <= WARN_S, text = soon ? 'Closing in ' + left + (left === 1 ? ' second' : ' seconds') + '. Touch anywhere to keep it open.' : 'Closes by itself after a minute without a touch.';
      undoTick();
      foot.className = 'kws-foot' + (soon ? ' soon' : '');
      if (foot.textContent !== text) foot.textContent = text;
    }
    $('kws-done').addEventListener('click', close);
    kws.addEventListener('pointerdown', touch, true);
    kws.addEventListener('wheel', touch, { passive: true, capture: true });
    kws.addEventListener('scroll', () => { touch(); st.scrollAt = performance.now(); }, true);
    // whether a finger or the mouse's button is down on the screen (redraw): a finger that scrolls has
    // its pointer taken by the browser and is lifted with its touch
    // (st.fingers, each pointer by its id with its type, so that one finger lifted leaves the other). A
    // first finger means that no other is down, whatever became of the last one's pointerup
    const noTouch = () => { for (const [id, type] of st.fingers) if (type === 'touch') st.fingers.delete(id); };
    // another button of the mouse makes no click, and the menu it opens may keep its release from the page
    kws.addEventListener('pointerdown', e => { if (e.pointerType === 'touch' && e.isPrimary) noTouch(); if (!(e.button > 0)) st.fingers.set(e.pointerId, e.pointerType); }, true);
    window.addEventListener('pointerup', e => { if (st.fingers.delete(e.pointerId)) st.liftedAt = performance.now(); });
    window.addEventListener('pointercancel', e => { if (e.pointerType !== 'touch') st.fingers.delete(e.pointerId); });
    for (const ev of ['touchend', 'touchcancel']) window.addEventListener(ev, e => { if (!e.touches || !e.touches.length) noTouch(); });
    // the click has landed: the press is over, and the news that waited for it is shown, once the click
    // has been dealt with (a click of the keyboard's has no press before it)
    window.addEventListener('click', e => { if (e.detail) setTimeout(() => { st.liftedAt = -1e9; if (st.due) redraw(); }, 0); }, true);
    // Escape lets go of an item in hand on the Decorate page or a row held in the Shop, or cancels the form
    // of a date, and else closes the screen; one that ends a word still being composed is the keyboard's
    document.addEventListener('keydown', e => { if (!st.open) return; touch(); if (e.key === 'Escape' && !e.isComposing && !letRow() && !leaveForm() && !(decorOn() && letGo())) close(); });
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (st.open) redraw(); });

    /* ---- The hold
       A press on the display starts it. The cue shows above the press after CUE_AFTER_MS and
       fills until HOLD_MS, when the screen opens. Lifting, leaving or moving more than MOVE_PX
       cancels it. A press lifted within TAP_MS is a tap and its click goes through, which in live
       mode toggles full screen. The click of any other press is swallowed: a press that moved, one
       held past TAP_MS, and the one whose hold opened the screen, so that the screen that has just
       opened under the finger is not tapped by its release. */
    let hold = null, swallow = false;
    function showCue(x, y, q) {
      cue.hidden = false;
      cue.style.left = Math.max(170, Math.min(window.innerWidth - 170, x)) + 'px';
      cue.style.top = Math.max(110, y - 56) + 'px';
      const lit = Math.max(1, Math.min(BLOCKS, Math.ceil(q * BLOCKS)));
      cueBar.querySelectorAll('i').forEach((b, i) => b.classList.toggle('lit', i < lit));
    }
    function hideCue() { cue.hidden = true; }
    function holdTick() {
      if (!hold || hold.done || hold.moved) return;
      const t = performance.now() - hold.t0;
      if (t >= HOLD_MS) { hold.done = true; swallow = true; open('knight'); return; }
      if (t >= CUE_AFTER_MS) showCue(hold.x, hold.y, (t - CUE_AFTER_MS) / (HOLD_MS - CUE_AFTER_MS));
      requestAnimationFrame(holdTick);
    }
    const surface = o.surface;
    window.addEventListener('pointerdown', () => { swallow = false; dc.handledAt = -1e9; }, true);
    // and so is the click of a press the Decorate page has handled already (handled, above)
    window.addEventListener('click', e => { if (swallow || handled(e)) { swallow = false; dc.handledAt = -1e9; e.stopPropagation(); e.preventDefault(); } }, true);
    surface.addEventListener('pointerdown', e => {
      if (st.open || hold || (e.pointerType === 'mouse' && e.button !== 0)) return;
      hold = { id: e.pointerId, t0: performance.now(), x: e.clientX, y: e.clientY, moved: false, done: false };
      requestAnimationFrame(holdTick);
    });
    surface.addEventListener('pointermove', e => {
      if (!hold || e.pointerId !== hold.id || hold.done) return;
      if (Math.hypot(e.clientX - hold.x, e.clientY - hold.y) > MOVE_PX) { hold.moved = true; hideCue(); }
    });
    const lift = e => {
      if (!hold || e.pointerId !== hold.id) return;
      const h = hold; hold = null; hideCue();
      if (h.done || h.moved || performance.now() - h.t0 >= TAP_MS) swallow = true;
    };
    for (const ev of ['pointerup', 'pointercancel']) window.addEventListener(ev, lift);
    surface.addEventListener('pointerleave', e => { if (hold && e.pointerId === hold.id && !hold.done) { hold.moved = true; hideCue(); } });
    // a long press asks for no menu and selects nothing
    surface.addEventListener('contextmenu', e => e.preventDefault());

    return {
      open, close, isOpen: () => st.open,
      /* The line that says a choice was not saved, "Not saved: ..." with the server's reason, or ''
         once a save succeeds. */
      note(text) { st.unsaved = text || ''; if (st.open && writing()) scopeLine(); redraw(); },
      /* The cue as it looks part way through a hold (q from 0 to 1) at (x, y), held there, for
         the screenshots. */
      cue(x, y, q) { showCue(x, y, q); },
      /* A new state file: the realm's figures, and the answer to an order (the Shop). */
      realm() { realmHeard(); }
    };
  }
  api.mount = mount;
})(typeof window !== 'undefined' ? (window.KW = window.KW || {}) : {});
