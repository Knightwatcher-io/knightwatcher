/* Knightwatcher: start-up. Reads the address, starts the knight from the packs the page ships with
   and adds the downloaded ones from data/packs/, applies the settings and mounts their screen, sizes
   the canvas to the screen, keeps the clock and the words over the scene, runs the frames, chooses
   between the demo (from disk or ?demo alone), waiting for the state file and live data, says once
   how to reach the settings, keeps the shared settings in step with the server, and reloads
   the page when a new version of it has been deployed. A forced demo, ?demo in the address, asks
   the display's server nothing.
   docs/display.md describes the modes, the settings and the address's test hooks. */
(function (KW) {
  'use strict';
  const V = KW.view, ST = KW.state, E = KW.engine, Demo = KW.demo;
  const H0 = location.hash;

  /* ---- The address: display options and the test hooks ------------------------------------- */
  /* The website's copy of the page carries the kw-visitors meta tag (site/build.mjs). There the review
     bar, a developer's panel, is hidden unless the address asks for it with bar=1, and only then does
     a tap bring it back once hidden: KW.hooks.review. KW.hooks.visitors says whether this is that
     copy, where the demo keeps an address's bar=1 once the bar is hidden. */
  const visitors = !!document.querySelector('meta[name="kw-visitors"]');
  /* S holds the demo's settings and the display options the engine and the words read. The helmet
     (h) and the headline size (hs) come from the settings below unless the address names them;
     fixed holds those it names with a value in OPTS, and the review bar adds to it when one of its
     buttons sets them, so that the demo writes them back into the address. */
  const BAR = visitors ? '0' : '1';
  const S = KW.opts = { on: '', is: 'auto', h: 'auto', hs: 'm', bar: BAR, demo: '0' };
  const OPTS = KW.OPTS = { is: { auto: 'Take turns', battlement: 'Battlement', camp: 'Camp', house: 'House', yard: 'Training yard', smithy: 'Smithy' }, h: { auto: 'Off indoors', on: 'On', off: 'Off' }, hs: { s: 'S', m: 'M', l: 'L' } };
  const given = {};
  H0.slice(1).split('&').forEach(kv => { const [k, v] = kv.split('='); if (k in S && v != null) S[k] = given[k] = decodeURIComponent(v); });
  for (const k of Object.keys(OPTS)) if (!(S[k] in OPTS[k])) S[k] = Object.keys(OPTS[k])[0];
  /* is= may also name a scene that is bought (format 1.11), which plays only while it is open on the
     wall (KW.world.opened): isBought holds such a name, which settle() puts in S.is or takes out. */
  const isBought = given.is !== undefined && !(given.is in OPTS.is) && /^[a-z][a-z0-9-]{0,31}$/.test(given.is) ? given.is : null;
  // a bar= the demo does not know is as none: it never gives a visitor the whole bar
  if (!['0', '1', 'dev', 'sky'].includes(S.bar)) S.bar = BAR;
  const fixed = new Set(['h', 'hs'].filter(k => given[k] !== undefined && given[k] in OPTS[k]));
  // a value may be a long name, "<pack>/<id>", so it may hold a slash
  const hv = k => (H0.match(new RegExp('[#&]' + k + '=([\\w./-]+)')) || [])[1];
  /* t=<ms> freezes time for screenshots, t=0 included, kx=<x> places the knight (in units of
     U), and pt=<ms> starts the knight's patrol that many ms before the frozen time. frozen says whether the address holds a t= with a number, and t is the frozen time, or 0
     without one. pl=1 outlines the scene's places for devices. dv= sets the demo's
     devices: kinds separated by commas, each followed by - for down or ! for down and alerting; dv
     is the list in the contract's shape, or null without the hook. set= opens the settings screen
     at load on a page (world, decorate, shop, bestiary, economy, wall for the trophy wall, knight,
     monarch, pet for the cast, display, seasons, quiet, scenes, status), or shows the hold's cue (hold). */
  const tHook = hv('t') == null ? NaN : +hv('t');
  const dvHook = (H0.match(/[#&]dv=([^&]*)/) || [])[1];
  KW.hooks = { hv, frozen: Number.isFinite(tHook), t: Number.isFinite(tHook) ? tHook : 0, kx: hv('kx'), pt: hv('pt'),
    pl: hv('pl') === '1', fl: ST.failedFromHook(decodeURIComponent((H0.match(/[#&]fl=([^&]*)/) || [])[1] || '')), dv: dvHook == null ? null : ST.listFromHook(dvHook), fixed, visitors, review: !visitors || given.bar === '1' };
  const freeze = KW.hooks.frozen;
  /* The sky's hooks, in both modes: tod= the sky's clock, HH:MM, HH:MM:SS or YYYY-MM-DDTHH:MM[:SS]
     in the display's local time, which stays there with t= and runs on from there without it; wx=
     the weather now, off (no weather at all) or one of the ten states; wn= the wind, calm, breezy
     or strong, calm when wx= comes without it; and wxa=<state>:<minutes>, the weather before and
     how many minutes ago it changed, so that the slow changes and the fade are as if it had. With
     tod= or wx= the sky is drawn where the state file has no weather, and with tod= on the demo's
     sun day where it has no sun times. t= alone freezes the knight's time and leaves the weather
     as it is; the sky's clock is then 22:00 on 3 December 2026 (KW.sky.frozenClock). KW.hooks.sky
     holds them as KW.state.skyHooks reads them; the demo starts from tod=, wx= and wn= in S, which
     its Sky row then sets, and writes them back into the address. */
  const rawHook = k => { const m = H0.match(new RegExp('[#&]' + k + '=([^&]*)')); if (!m) return undefined; try { return decodeURIComponent(m[1]); } catch (e) { return m[1]; } };
  const skyHook = KW.hooks.sky = ST.skyHooks(rawHook, line => console.warn(line));
  Object.assign(S, { tod: skyHook.tod || '', wx: skyHook.wx || '', wn: skyHook.wn || '' });
  // the sky's clock as tod= set it last (skyClock, below), which the season reads from the first
  // settle() on
  let todKey = null, todMs = null, todAt = 0;
  /* The readings' hooks, for the demo alone: tc= the temperature now in degrees Celsius, rn= rain
     on the way (<rain|snow|sleet>:<HH:MM>), rd= up to two readings, separated by commas, and rg=
     the review bar's Readings group (1 or 0). KW.hooks.readings holds them as KW.state.readingsHooks
     reads them; live mode leaves them alone, since a wall's readings are its state file's. */
  KW.hooks.readings = ST.readingsHooks(rawHook, line => console.warn(line));
  S.rg = KW.hooks.readings.rg ? '1' : '';

  /* The page's own version, from the meta tag tools/deploy.sh stamps. The repository's own page
     says 'dev'. */
  const ownVersion = (document.querySelector('meta[name="kw-version"]') || {}).content || 'dev';

  /* ---- The knight: from the base pack, or from code ------------------------------------------
     The packs that ship with the page come in through their carriers, before the first frame. Only
     a 'dev' page accepts an unsigned pack; a deployed page refuses one at the signature step. With
     no usable base pack the knight is drawn from code, the full knight. KW.knight writes one line
     to the console for each refused pack and one for where the knight is drawn from. The
     downloaded packs in data/packs/ are added below, once the page knows it is served. The knight starts
     in the base pack's defaults, and the settings then choose its look. */
  KW.knight.start(KW.packText, ownVersion === 'dev', { look: {} });

  /* ---- The world: from the medieval world's pack, or from code -------------------------------
     The scenes, devices and cast kw.medieval gives are compiled from it and take the place of the
     code's, under the knight's rule: a 'dev' page accepts the pack unsigned, a deployed page only
     signed. Refused, missing or failing to compile, each stays the code's. Its words build the quiet
     line and the captions from the collector's parts, and its overlay gives the colours and the
     font of the words over the scene, set below; without them the page shows the collector's text
     and display.css's colours. KW.world writes one line to the console about where the scenes are
     drawn from (docs/world-loading.md). A part that throws while drawing gives way to its code copy
     alone. The world starts again below once the downloaded packs have come. */
  if (KW.world) KW.world.start(KW.packText, ownVersion === 'dev');

  /* ---- The settings ------------------------------------------------------------------------------
     What the display shows comes from four levels, highest first: the address's hooks, the saved
     settings (the deployment's, shared by every display, when the Knightwatcher server serves the
     page; this browser's own otherwise), the defaults in the state file and the page's own
     (KW.settings). The
     hooks, in the contract's names: wd= the world ('medieval' or a loaded world's long name); bd= the
     build (a, b or c, or a loaded build's long name); arm=one the sword and shield and
     arm=two the greatsword, or any weapon by its contract name (arm=longsword), or a loaded pack's
     weapon by its long name, <pack>/<item>, as sh= takes a loaded pack's shield; sk=, hc=, tb= and
     pm= the skin, hair, tabard and plume swatches; hy= the hair style; the gear: sh= the shield,
     hm= the helmet, ps= the plume's style, bo= the body, so= the shoulders, am= the arms, hn= the
     hands, lg= the legs, ft= the feet and bk= the back; mon= the monarch, ms= the monarch's skin,
     mh= the monarch's hair (a hair swatch) and mr= the monarch's robe (a tabard swatch); pc= the
     pet's coat (calico or ginger); fo= the foe (goblin), cr= the critter (fly), and pr= the prop
     set, wo= the words and ov= the overlay (medieval), or a loaded world's by its long name; hs= the
     headline size (s, m, l), h= the helmet (on, or auto and off for the helmet off indoors; off
     also takes it off outdoors), ck= the clock (12 or 24), tu= the temperature's unit (c or f),
     sd= the server details (on or off) and
     lt= the lightning flash (on or off), se= the seasons (on or off)
     and oc=<season>:<on or off>, separated by commas, the switch of each season named;
     and sc=<condition>:<scene>,
     separated by commas, the scene each condition plays in. A value a level does not know is ignored, with a line in the console. */
  /* The seasons the page knows, by id (KW.pack.SEASONS). */
  const SEASONS = KW.pack && KW.pack.SEASONS ? KW.pack.SEASONS : [];
  // The helmet and the headline size are read from S each time, since the review bar may set
  // them as the address does.
  /* oc='s switches, read once, as the settings name them: season_<id>. An item that names no season, or
     neither on nor off, is ignored, with a line. */
  const ocIs = {};
  for (const item of (rawHook('oc') || '').split(',').filter(Boolean)) {
    const [id, v, more] = item.split(':');
    if (!SEASONS.includes(id) || (v !== 'on' && v !== 'off') || more !== undefined) { console.warn('knightwatcher: oc=' + item + ' is ignored: it is not <season>:<on or off>'); continue; }
    ocIs['season_' + id] = v === 'on';
  }
  const HOOK = { look: {}, quiet: {}, scenes: {}, get display() {
    const d = Object.assign({}, ocIs);
    if (hv('ck') !== undefined) d.clock = { 12: 12, 24: 24 }[hv('ck')] || hv('ck');
    if (hv('tu') !== undefined) d.temperature = { c: 'celsius', f: 'fahrenheit' }[hv('tu')] || hv('tu');
    if (hv('sd') !== undefined) d.server_details = hv('sd') === 'on' ? true : hv('sd') === 'off' ? false : hv('sd');
    if (hv('lt') !== undefined) d.lightning = hv('lt') === 'on' ? true : hv('lt') === 'off' ? false : hv('lt');
    if (hv('se') !== undefined) d.seasons = hv('se') === 'on' ? true : hv('se') === 'off' ? false : hv('se');
    if (fixed.has('hs')) d.headline = { s: 'small', m: 'medium', l: 'large' }[S.hs];
    if (fixed.has('h')) d.helmet_indoors = S.h === 'on';
    return d;
  } };
  // a loaded pack's weapon or shield, by its long name, is the item for its slot
  const items = {};
  if (hv('arm') !== undefined) { if (KW.settings.isLong(hv('arm'))) items.main = hv('arm'); else HOOK.look.weapon = { one: 'sword_and_shield', two: 'greatsword' }[hv('arm')] || hv('arm'); }
  if (KW.settings.isLong(hv('sh'))) items.off = hv('sh');
  if (Object.keys(items).length) HOOK.look.items = items;
  if (hv('wd') !== undefined) HOOK.look.world = hv('wd');
  for (const [h, k] of [['bd', 'build'], ['sk', 'skin'], ['hc', 'hair'], ['hy', 'hair_style'], ['tb', 'tabard'], ['pm', 'plume'], ['mon', 'monarch'], ['ms', 'monarch_skin'],
    ['mh', 'monarch_hair'], ['mr', 'monarch_robe'], ['pc', 'pet_coat'], ['sh', 'shield'], ['hm', 'helmet'], ['ps', 'plume_style'], ['bo', 'body'], ['so', 'shoulders'], ['am', 'arms'],
    ['hn', 'hands'], ['lg', 'legs'], ['ft', 'feet'], ['bk', 'back'], ['fo', 'foe'], ['cr', 'critter'], ['pr', 'props'], ['wo', 'words'], ['ov', 'overlay']]) if (hv(h) !== undefined && !(h === 'sh' && items.off)) HOOK.look[k] = hv(h);
  const scHook = (H0.match(/[#&]sc=([^&]*)/) || [])[1];
  if (scHook !== undefined) for (const item of scHook.split(',').filter(Boolean)) { const [c, v] = item.split(':'); HOOK.scenes[c] = v === undefined ? '' : v; }
  /* dc= says what is placed in the scenes' decor places, whatever is saved: dc=none nothing, and
     dc=<scene>.<place>:<decoration>, separated by commas, exactly those placements with no default
     under them, a decoration in as many places as named (KW.world.useKeep with only). A scene is
     named as the settings name it, a decoration by its long name or by its id in the pack of the
     world in use. An item without a scene, a place and a decoration is ignored, with a line. dcItems
     holds the rest as [scene, place, decoration], or is null without the hook. */
  const dcHook = rawHook('dc');
  const dcItems = dcHook === undefined ? null : [];
  if (dcHook !== undefined && dcHook !== 'none') {
    for (const item of dcHook.split(',').filter(Boolean)) {
      const c = item.indexOf(':'), at = c < 0 ? -1 : item.lastIndexOf('.', c), d = c < 0 ? '' : item.slice(c + 1);
      if (at <= 0 || at === c - 1 || !d) { console.warn('knightwatcher: dc=' + item + ' is ignored: it is not <scene>.<place>:<decoration>'); continue; }
      dcItems.push([item.slice(0, at), item.slice(at + 1, c), d]);
    }
  }
  /* The keep entry dc= gives for the world world: its placements, each decoration by its long name;
     or, once the Decorate page has changed them on this display, what it made of them (dcOwn),
     which is not saved. */
  const dcOwn = {};
  function dcEntry(world) {
    if (Object.prototype.hasOwnProperty.call(dcOwn, world)) return dcOwn[world];
    const own = typeof world === 'string' && world.indexOf('/') > 0 ? world.slice(0, world.indexOf('/')) : 'kw.medieval', placed = {};
    for (const [scene, place, d] of dcItems) (placed[scene] = placed[scene] || {})[place] = d.indexOf('/') > 0 ? d : own + '/' + d;
    return { placed };
  }
  /* The realm's hooks, laid over the realm the state file or the demo gives: rp=<crowns> sets the
     purse, turning the realm on; rp=off turns it off, with what
     that realm owns still in place, and takes no ro= or rk=; ro=<long>,... says what is owned, a
     decoration by its long name or its id in kw.medieval; and rk=<scene>:<place>:<decoration>,...
     what the knight has placed, in the world in use, the decoration named as in ro=. */
  const rpHook = rawHook('rp'), roHook = rawHook('ro'), rkHook = rawHook('rk');
  const longOf = d => (d.indexOf('/') > 0 ? d : 'kw.medieval/' + d);
  const rpN = rpHook !== undefined && /^\d{1,10}$/.test(rpHook) ? Number(rpHook) : null;
  if (rpHook !== undefined && rpHook !== 'off' && rpN === null) console.warn('knightwatcher: rp=' + rpHook + ' is ignored: it is not a whole number of crowns or off');
  // rk='s placements, read once: { scene: { place: long name } }
  const rkPlaced = {};
  for (const item of (rkHook || '').split(',').filter(Boolean)) {
    const [scene, place, d] = item.split(':');
    if (!scene || !place || !d) { console.warn('knightwatcher: rk=' + item + ' is ignored: it is not <scene>:<place>:<decoration>'); continue; }
    (rkPlaced[scene] = rkPlaced[scene] || {})[place] = longOf(d);
  }
  /* A hook that is a whole number from lo to hi, or null; another value is ignored, with a line. */
  function wholeHook(k, lo, hi) {
    const v = rawHook(k), n = v !== undefined && /^\d{1,5}$/.test(v) ? Number(v) : NaN;
    if (v === undefined) return null;
    if (n >= lo && n <= hi) return n;
    console.warn('knightwatcher: ' + k + '=' + v + ' is ignored: it is not a whole number from ' + lo + ' to ' + hi);
    return null;
  }
  /* The creatures' hooks: cp=<on, loop or off>:<ms> holds the stage of the condition at that moment
     of its way on, its loop or its way off, where t= alone holds its loop's start; and rl=<1 to 5>
     is the number of rats, in place of the condition's fifths. KW.hooks.stage is { phase, ms } or
     null, and KW.hooks.rats the number or null (stages.js). bm=<0 to 6> is how many creatures are
     met, in the order of KW.state.CREATURES, and bt=<0 to 13> how many trophies are earned, in the
     demo's order; both turn the realm on as rp= does. tn=<ms> holds the last of the trophies that
     hang that long into being hung (KW.hooks.hang, world.js), and turns the realm on too. */
  const cpHook = rawHook('cp'), cpIs = (cpHook || '').match(/^(on|loop|off):(\d{1,5})$/);
  if (cpHook !== undefined && !cpIs) console.warn('knightwatcher: cp=' + cpHook + ' is ignored: it is not <on, loop or off>:<ms>');
  KW.hooks.stage = cpIs ? { phase: cpIs[1], ms: Number(cpIs[2]) } : null;
  KW.hooks.rats = wholeHook('rl', 1, 5);
  const bmN = wholeHook('bm', 0, ST.CREATURES.length), btN = wholeHook('bt', 0, KW.pack ? KW.pack.MILESTONES.length : 0);
  const tnN = wholeHook('tn', 0, 9999);
  KW.hooks.hang = tnN;
  /* The realm in use, as KW.state.realmOf gives it, or null for none: the state file's in live mode,
     the demo's in the demo, with the hooks over it. */
  function realmNow(world) {
    const base = mode === 'live' && lastGood ? lastGood.realm : mode === 'demo' && Demo.realm ? Demo.realm() : null;
    if (rpHook === 'off') return { on: false, owned: (base && base.owned) || [], knight: (base && base.knight) || {}, trophies: (base && base.trophies) || [] };
    if (rpN === null && roHook === undefined && rkHook === undefined && bmN === null && btN === null && tnN === null) return base;
    const r = base && base.on && base.purse !== null ? JSON.parse(JSON.stringify(base))
      : { on: true, open: false, purse: 0, earned: 0, rate: 14, ledger: { rate: '+14/h' }, renown: { score: 0, days: 0, fixes: 0 }, owned: [], knight: {}, wish: null, today: { crowns: 0, wages: 0 }, orders: [], admin: null, problem: null, bestiary: null, trophies: [] };
    if (rpN !== null) { r.purse = rpN; r.ledger = { rate: ST.ledgerRate(r.rate) }; }
    if (roHook !== undefined) r.owned = roHook.split(',').filter(Boolean).map(longOf);
    if (rkHook !== undefined) r.knight = { [world || 'medieval']: JSON.parse(JSON.stringify(rkPlaced)) };
    if (bmN !== null) r.bestiary = Demo.bestiary(bmN, btN === null ? (r.trophies || []).length : btN);
    if (btN !== null) { r.trophies = Demo.trophies(btN); if (bmN === null && r.bestiary) r.bestiary = Demo.bestiary(r.bestiary.met.length, btN); }
    return r;
  }
  /* Puts the realm in use into the world: the tally's figures and how many creatures are in the
     lectern's book (KW.world.useRealm). Returns whether what is owned, earned or placed by the knight
     changed, with the realm on or off, which useKeep must
     hear. */
  let realmKey = '';
  function realmSync(world) {
    const r = realmNow(world);
    if (KW.world && KW.world.useRealm) {
      const fig = r && r.on && Number.isInteger(r.purse) && r.ledger && r.ledger.rate ? { total: ST.tallyCount(r.purse), rate: r.ledger.rate, met: r.bestiary ? r.bestiary.met.length : null } : null;
      KW.world.useRealm(fig);
    }
    const k = r ? JSON.stringify([r.on && r.open, r.owned, r.knight, (r.trophies || []).map(m => m.id)]) : '';
    if (k === realmKey) return false;
    realmKey = k;
    return true;
  }
  /* The season: which is on comes from the state file in live mode (KW.state.map's seasons) and from
     the page's own date in the demo (KW.demo.seasons), and none while the page waits. The address's
     sn=<season> puts that season on in its place, in every mode, with the dates of the one about
     the page's date (KW.state.seasonAbout), the anniversary and a date of the household's being the
     page's date itself, and sn=none puts none on; another value is ignored, with a line. The world in
     use lays the first season on whose own switch is on (display.season_<id>, oc=) and that its preset
     lays out, so that one switched off gives way to the next, and none while the seasons setting
     (display.seasons, se=) is off, sn='s among them (KW.world.useSeason, before useKeep). The season
     is taken up by settle() alone, from the next state file or within a second of the page's
     midnight in the demo, and never by E.invalidate(), which would forget the backdrop the sky
     library keeps on screen while the new one is painted. */
  const snHook = rawHook('sn');
  const snIs = snHook === undefined || snHook === 'none' || SEASONS.includes(snHook) ? snHook : undefined;
  if (snHook !== undefined && snIs === undefined) console.warn('knightwatcher: sn=' + snHook + ' is ignored: it is not a season or none');
  /* The seasons on now, each { id, from, to }, with name, the household's own, on a date of its own; the
     first the one to show. */
  function seasonsNow() {
    if (snIs === 'none') return [];
    if (snIs !== undefined) {
      const e = ST.seasonAbout(snIs, pageDay());
      // the two no calendar holds: today, whatever day that is
      if (e && e.from === null && (snIs === 'household' || snIs === 'anniversary')) {
        const c = new Date(pageDay()), day = c.getFullYear() + '-' + String(c.getMonth() + 1).padStart(2, '0') + '-' + String(c.getDate()).padStart(2, '0');
        return [{ id: e.id, from: day, to: day }];
      }
      return [e];
    }
    const list = mode === 'live' && lastGood ? lastGood.seasons : mode === 'demo' ? Demo.seasons(pageDay()) : [];
    return Array.isArray(list) ? list : [];
  }
  /* The season the world world lays now with the display settings d, an entry of seasonsNow(), or null. */
  function seasonFor(world, d) {
    if (!KW.world || !KW.world.seasonsOf || d.seasons === false) return null;
    const ids = KW.world.seasonsOf(world);
    return (Array.isArray(ids) && seasonsNow().find(e => e && d['season_' + e.id] !== false && ids.includes(e.id))) || null;
  }
  /* Lays the season again when the one due is not the one laid: true when it did. */
  let seasonKey = 'null';
  function seasonSync() {
    const r = store.now();
    if (JSON.stringify(seasonFor(r.world ? r.world.id : 'medieval', r.values.display)) === seasonKey) return false;
    settle();
    return true;
  }
  /* The Decorate page's hooks: ds=<scene> opens it on that scene, dp=<decoration> chooses an item as
     a tap would, and dg=<decoration>:<x>,<y> holds one at that point of the grid as a drag would,
     for the screenshots. A decoration is named by its long name or its id in the world's pack. */
  const dgHook = (rawHook('dg') || '').match(/^([\w./-]+):(-?\d+),(-?\d+)$/);
  const decorHooks = { scene: hv('ds'), pick: hv('dp'), drag: dgHook ? { id: dgHook[1], x: +dgHook[2], y: +dgHook[3] } : null };
  /* Served, the page starts from its copy of the shared settings, if it has one, until the server
     answers; from disk there is no server to ask. ?demo in the address forces the demo, which asks
     the server nothing either: no state file, no shared settings and no display check-in, so the
     choices made on its screen stay in this browser, as from disk. The website's demo runs so.
     talks says whether the page talks to the display's server. */
  const fromDisk = location.protocol === 'file:';
  const forceDemo = new URLSearchParams(location.search).has('demo');
  const talks = !fromDisk && !forceDemo;
  const store = KW.settings.create({ hooks: HOOK, storage: () => window.localStorage, pack: () => KW.knight.basePack(), cache: talks });
  let lookKey = '{}', kindsKey = '', wordsKey = '', ovReady = false, twelve = false, flash = true, unit = 'celsius', serverOn = false;
  let mode = 'wait', lastGood = null, lastSeq = null, shown = '', wakeLock = null, asking = false;
  /* Puts what the settings say into the knight, the options and the clock. Returns whether the
     knight's look changed. */
  function settle() {
    const r = store.now(), d = r.values.display, look = KW.settings.knightLook(r), key = JSON.stringify(look);
    // the devices, each kind from the prop set the settings choose for it (KW.world.useKinds)
    if (KW.world) {
      const inp = KW.settings.engineInput(r, null, 0), kinds = inp.kinds, kk = JSON.stringify(kinds);
      if (kk !== kindsKey) { kindsKey = kk; KW.world.useKinds(kinds); E.invalidate(); }
      // the words and the overlay the settings choose (KW.world.useWords and useOverlay)
      const wk = inp.words + '|' + inp.overlay;
      if (wk !== wordsKey) { wordsKey = wk; KW.world.useWords(inp.words); KW.world.useOverlay(inp.overlay); if (ovReady) overlay(); }
      // the sky set of the world chosen (KW.world.useSky): its preset's, or the base world's
      if (KW.world.useSky) KW.world.useSky(r.world ? r.world.id : null);
      // what is placed in the scenes' decor places (KW.world.useKeep): dc='s placements, or the
      // world's entry of the saved keep, where the store holds one, over the world's default; a
      // change paints the backdrop again, since each scene's key holds what is placed in it
      if (KW.world.useKeep) {
        const world = r.world ? r.world.id : 'medieval', saved = r.keep && typeof r.keep === 'object' ? r.keep[world] || null : null;
        // the season, laid last by useKeep
        const sn = seasonFor(world, d);
        seasonKey = JSON.stringify(sn);
        if (KW.world.useSeason) KW.world.useSeason(sn ? sn.id : null, sn ? sn.from : null, sn ? sn.to : null, (sn && sn.name) || null);
        realmSync(world);
        KW.world.useKeep(world, dcItems ? dcEntry(world) : saved, !!dcItems, realmNow(world));
      }
      // is= naming a scene that is bought: played while it is open on the wall, and otherwise the turns
      if (isBought && typeof KW.world.opened === 'function') {
        const opened = KW.world.opened(true), open = Array.isArray(opened) && opened.includes(isBought);
        if (open && S.is === 'auto') S.is = isBought; else if (!open && S.is === isBought) S.is = 'auto';
      }
    }
    if (!fixed.has('h')) S.h = d.helmet_indoors ? 'on' : 'auto';
    if (!fixed.has('hs')) S.hs = { small: 's', medium: 'm', large: 'l' }[d.headline];
    twelve = d.clock === 12;
    unit = d.temperature === 'fahrenheit' ? 'fahrenheit' : 'celsius';
    serverOn = d.server_details === true;
    flash = d.lightning !== false;
    if (key === lookKey) return false;
    lookKey = key; KW.knight.look(look);
    return true;
  }
  settle();
  /* ---- The words over the scene ------------------------------------------------------------- */
  const $ = id => document.getElementById(id);
  const cv = $('cv'), surface = $('surface'), hl = $('hl'), sub = $('sub'), more = $('more'), streamsEl = $('streams'), quiet = $('quiet'), cap = $('cap'), ov = $('ov'), clock = $('clock'),
    corner = $('corner'), read = $('read'), dayEl = $('weather'), readingsEl = $('day');
  E.init(cv.getContext('2d'));
  /* The overlay's colours and font, as CSS custom properties that display.css reads, each a value
     KW.world has checked. With no overlay none is set, and display.css's own values stand. Set
     again when the world starts again, taking off what the overlay no longer sets. */
  let ovSet = [];
  function overlay() {
    const ovProps = KW.world && KW.world.overlay ? KW.world.overlay.props : {};
    for (const k of ovSet) if (!Object.prototype.hasOwnProperty.call(ovProps, k)) surface.style.removeProperty(k);
    ovSet = Object.keys(ovProps);
    for (const k of Object.keys(ovProps)) surface.style.setProperty(k, ovProps[k]);
  }
  overlay(); ovReady = true;
  /* The calm screen, while nothing is wrong, and an event's caption. The calm screen is three
     lines, each in a box of its own, index.html's three .calm boxes in order: the day (the date
     and the next sunrise or sunset, in #weather) and the household's readings (in #day), from the
     parts KW.state.calmParts gives at the page's clock (pageDay(), the sky's clock), and the third
     line (#quiet), with a source that has failed, NOTHING IS WATCHED, or with Server details on the
     server's parts (KW.world.dayLine, readingsLine and serverLine). The weather is the readout's
     under the clock (readOf). Its source is given as
     { parts, own, failed, weather, nothing }: the collector's parts and its own line, the sources
     that have failed (KW.state.failedSources), of which the one whose turn it is, failedAt, is
     named, the reading of the weather (KW.state.weatherOf's, or a function of the page's clock
     that gives one, as the demo's), and whether the wall watches nothing. Each line is fitted to its
     box (fitQuiet, below); an absent line is empty and takes no room. A text is shown as it is, as
     the third line. The caption is built from the collector's parts in the world's words, or is
     the collector's own text (KW.world.caption). */
  let failedAt = 0;
  const failedNow = () => ST.failedTurn((quietSrc && quietSrc.failed || []).length, streamClock());
  const quietOf = v => ({ parts: v.quietParts, own: v.quietLine, failed: failed.list, weather: v.weather, nothing: ST.nothingWatched(v) });
  /* The calm lines of q at the page's clock, each as it is written within limit characters: a
     function of the line (0 the day, 1 the readings, 2 the third) and the limit. */
  function calmOf(q) {
    if (typeof q === 'string' || !q) return (i, limit) => (i === 2 ? q || '' : '');
    const now = pageDay(), wx = typeof q.weather === 'function' ? q.weather(now) : q.weather;
    const parts = ST.calmParts({ weather: wx, parts: q.parts }, now, twelve), x = (q.failed || [])[failedAt];
    const third = { parts: q.parts, own: q.own, failed: x ? ST.failedWords(x) : '', nothing: !!q.nothing };
    // with no world to word them, the third line alone: the collector's own line, or the failed source
    if (!KW.world) return i => (i !== 2 ? '' : serverOn ? ST.withFailed({ parts: null, own: q.own }, x).own || '' : third.failed);
    return (i, limit) => (i === 0 ? KW.world.dayLine(parts.day, limit) : i === 1 ? KW.world.readingsLine(parts.readings, limit) : KW.world.serverLine(third, serverOn, limit));
  }
  const captionOf = e => (KW.world ? KW.world.caption(e.type, e.parts, e.text) : e.text);
  /* The readout under the clock for t, as KW.ui.show takes it (KW.state.readout), the one place
     the weather is put in words: its temperature and the rain, snow or sleet at the page's clock
     (pageDay()), the rain KW.state.calmParts gives from t's weather (a reading, or a function of
     the page's clock that gives one, as the demo's) in the page's words (KW.world.rainWords), the
     same calm or under a headline. So the readout names a spell's start until it has started and
     then its end alone, RAIN 22:00 and then RAIN UNTIL 00:00, and never a start that has passed. */
  function readOf(t) {
    const now = pageDay(), wx = typeof t.weather === 'function' ? t.weather(now) : t.weather;
    const rain = KW.world && wx ? KW.world.rainWords(ST.calmParts({ weather: wx, parts: null }, now, twelve).rain) : '';
    return ST.readout({ st: t.st, temp: t.temp, rain }, unit);
  }
  /* The streams' words (KW.state.streamWords): the detail line while streaming is shown, each
     stream in turn by the clock, the frozen time of t= for screenshots and the wall clock
     otherwise, so that every display shows the same stream; and the badge while a higher
     condition hides streaming. Without sessions the detail is the collector's. */
  const streamClock = () => (freeze ? KW.hooks.t : Date.now());
  /* How to reach the settings: on a display where the settings screen has never been opened, a
     tap shows HINT for HINT_MS in the quiet line, or in the waiting screen's second line, and never
     in place of a condition's headline or NO SIGNAL. Once the screen has been opened here
     (KW.settings.wasOpened), never again. */
  const HINT = 'HOLD ANYWHERE FOR SETTINGS', HINT_MS = 60 * 1000;
  let hintUntil = -1, hintShown = false;
  const hintOn = () => performance.now() < hintUntil && !KW.settings.wasOpened(() => window.localStorage);
  const subOf = t => (t.wait && hintOn() ? HINT : t.id === 'streaming' && t.streams ? ST.streamWords(t.streams, streamClock()).line || t.sub : t.sub);
  let capTimer = 0, lastShow = null, quietSrc = '', calmKey = ''; if (freeze) cap.style.transition = 'none';
  const lineEls = [dayEl, readingsEl, quiet];
  /* What the calm lines say in full now, which streamTick() compares each second. */
  const calmNow = () => { failedAt = failedNow(); const at = calmOf(quietSrc); return JSON.stringify([hintOn(), at(0), at(1), at(2)]); };
  /* The calm lines fitted to their boxes: each built at the most characters that fit its width, so
     that the words drop whole parts rather than the box cutting one. The hint takes the first box,
     with the others empty while it shows. */
  function fitQuiet() {
    hintShown = hintOn();
    failedAt = failedNow();
    const at = calmOf(quietSrc), full = [at(0), at(1), at(2)];
    calmKey = JSON.stringify([hintShown, ...full]);
    if (hintShown) { lineEls.forEach((el, i) => { el.textContent = i ? '' : HINT; }); return; }
    lineEls.forEach((el, i) => {
      let shownText = full[i];
      el.textContent = shownText;
      if (!surface.classList.contains('quiet') || !el.clientWidth) return;
      for (let n = KW.world ? KW.world.QUIET_MAX - 1 : 0; n > 0 && el.scrollWidth > el.clientWidth; n--) {
        const text = at(i, n);
        if (text !== shownText) { shownText = text; el.textContent = text; }
      }
    });
  }
  /* The scenes that are bought (format 1.11) in the engine's input inp: one open on the wall joins the
     end of the rotation the settings give, after their own list, whatever the household chose
     (docs/page.md, The engine's input), and one that is not is taken out of the rotation and out of
     the scenes chosen for the conditions, which then play in their own. The settings keep the choice.
     KW.world.opened and closed say which (world.js, Upgrades). */
  function withOpen(inp) {
    const W = KW.world;
    if (!W || typeof W.opened !== 'function' || !inp || !Array.isArray(inp.turns)) return inp;
    const open = W.opened(true), shut = n => !!W.closed(n);
    inp.turns = inp.turns.filter(n => !shut(n)).concat((Array.isArray(open) ? open : []).filter(n => !inp.turns.includes(n)));
    if (inp.scenes && typeof inp.scenes === 'object') for (const c of Object.keys(inp.scenes)) if (shut(inp.scenes[c])) delete inp.scenes[c];
    return inp;
  }
  /* The rotation again, after what is open changed: the engine's input takes the scenes open now. */
  let openKey = '';
  function rotation() {
    openKey = openNow();
    if (mode === 'demo') Demo.refresh();
    else Object.assign(E.input, KW.ui.extras(LIVE_TURN_MS));
  }
  /* The bought scenes open on the wall now, as one string; and the rotation again, checked every
     second, when they changed by another way than the settings or the realm: a scene with no code
     copy that threw while drawing and was left out (world.js). */
  const openNow = () => { const u = KW.world && KW.world.upgrades; return u && Array.isArray(u.openWall) ? u.openWall.join(',') : ''; };
  function openSync() { if (openNow() !== openKey) rotation(); }
  KW.ui = {
    /* t: { st, hl, sub, quiet, more: { n, crit } }, and with a condition shown its id, the file's
       own (check:<name> for a check acted as streaming, whose detail is its own), the streams the
       file reports (KW.state.map's streams) and behind, whether streaming is up behind it.
       With no headline the screen is quiet and shows the calm lines instead of the detail: quiet
       is { parts, own, failed, weather, nothing } (quietOf) or a text. temp, the temperature now in
       degrees Celsius, and weather, the reading (KW.state.weatherOf's, or the demo's function of
       the page's clock), make the readout under the clock (readOf), calm or under a headline,
       which has none at a warning or a critical level. */
    show(t) {
      lastShow = t;
      surface.className = 'st-' + t.st + ' hs-' + S.hs + (t.hl ? '' : ' quiet');
      // the readout first: it widens the clock's corner, and with it narrows the calm lines' boxes
      read.textContent = readOf(t);
      read.className = read.textContent ? 'on' : '';
      // a headline takes the calm lines away, the date with them: it shows only while all is calm
      hl.textContent = t.hl; if (!t.hl) { quietSrc = t.quiet; fitQuiet(); } else { sub.textContent = subOf(t); quietSrc = ''; lineEls.forEach(el => { el.textContent = ''; }); }
      more.style.display = t.more.n ? 'inline-block' : 'none'; more.textContent = '+' + t.more.n + ' MORE'; more.className = t.more.crit ? 'crit' : '';
      streamsEl.style.display = t.behind ? 'inline-block' : 'none'; streamsEl.textContent = ST.streamWords(t.streams || null, 0).badge; streamsEl.className = t.more.n ? 'after' : '';
      requestAnimationFrame(fit);
    },
    /* Moves the readout on to the rain of the moment, and the detail line on to the stream of the
       moment or the calm lines on to the failed source, the date and the sun of the moment, and
       puts the hint up or takes it down; called every second. A line is written again only when
       its words change, so midnight, a sunset, the start of a spell and its end each show within a
       second. A readout that changes changes the corner's width, so the headline, or the calm
       lines, are fitted again. */
    streamTick() {
      const r = lastShow ? readOf(lastShow) : read.textContent, moved = read.textContent !== r;
      if (moved) { read.textContent = r; read.className = r ? 'on' : ''; }
      if (lastShow && lastShow.hl) {
        const t = subOf(lastShow);
        if (sub.textContent !== t) sub.textContent = t;
        if (moved) requestAnimationFrame(fit);
      } else if (moved || calmNow() !== calmKey) fitQuiet();
    },
    /* A tap on the display: the hint, on a display that has never opened the settings. */
    hint() {
      if (KW.settings.wasOpened(() => window.localStorage)) return;
      hintUntil = performance.now() + HINT_MS; KW.ui.streamTick();
    },
    /* Shows the last state again, after the headline size changed. */
    again() { if (lastShow) KW.ui.show(lastShow); },
    /* What the engine's input takes from the settings, with ownMs the length of each quiet scene
       while nothing sets one (KW.settings.engineInput), with the scenes that are bought as the
       world has them open (withOpen). */
    extras: ownMs => withOpen(KW.settings.engineInput(store.now(), KW.knight.basePack(), ownMs)),
    quietText(q) { quietSrc = q; fitQuiet(); },
    /* The page's date and time as the calm lines read them, the sky's clock (pageDay). */
    pageDay: () => pageDay(),
    caption(text, ms) { cap.textContent = text; cap.classList.add('on'); clearTimeout(capTimer); if (!freeze) capTimer = setTimeout(() => cap.classList.remove('on'), ms); }
  };

  /* ---- The clock, and a slow drift of the words against burn-in ------------------------------
     The 24-hour clock reads 21:42 and the 12-hour clock 9:42 with a small PM. */
  let shownTime = '';
  function tick() {
    const d = new Date(), c = KW.settings.clock(d.getHours(), d.getMinutes(), twelve ? 12 : 24);
    if (c.time + c.half !== shownTime) {
      shownTime = c.time + c.half; clock.textContent = c.time;
      if (c.half) { const sm = document.createElement('small'); sm.textContent = c.half; clock.appendChild(sm); }
    }
    if (!freeze) { const t = performance.now(); ov.style.transform = 'translate(' + (Math.sin(t / 97000) * surface.clientWidth * .012).toFixed(1) + 'px,' + (Math.cos(t / 131000) * surface.clientHeight * .012).toFixed(1) + 'px)'; }
  }
  setInterval(() => { tick(); KW.ui.streamTick(); seasonSync(); openSync(); moment(); }, 1000); tick();

  /* ---- Sizing: the scene cut to the screen's own shape ---------------------------------------
     From twice the grid's size upwards the canvas is scaled by a whole number of device pixels, which
     is what the tablet gets (three). A smaller window is scaled by a fraction and smoothed, for
     looking at the page on a desk. */
  const capnote = $('capnote');
  function fit() {
    const dpr = window.devicePixelRatio || 1, wpx = surface.clientWidth, hpx = surface.clientHeight; if (!wpx || !hpx) return;
    const dW = Math.round(wpx * dpr), dH = Math.round(hpx * dpr), f = Math.min(dW / V.HW, dH / V.HH), s = f >= 2 ? Math.floor(f) : f;
    V.LW = Math.ceil(dW / s); V.LH = Math.ceil(dH / s); if (cv.width !== V.LW) cv.width = V.LW; if (cv.height !== V.LH) cv.height = V.LH;
    cv.style.width = V.LW * s / dpr + 'px'; cv.style.height = V.LH * s / dpr + 'px'; cv.style.imageRendering = f >= 2 || Math.abs(f - 1) < .01 ? 'pixelated' : 'auto';
    cv.style.left = Math.round((dW - V.LW * s) / 2) / dpr + 'px'; cv.style.top = (dH - V.LH * s) / dpr + 'px';
    V.X0 = Math.floor((V.LW - V.HW) / 2); V.Y0 = V.LH - V.HH; V.HL = -V.X0 - 16; V.HR = V.LW - V.X0 + 16; V.HT = -V.Y0 - 2;
    V.SC = s / dpr; E.invalidate();
    // beside the clock, or in an upright window, where display.css puts the clock below, the whole width
    hl.style.fontSize = ''; const row = hl.closest('.hrow'), stacked = getComputedStyle(row).display === 'contents';
    const room = stacked ? hl.parentElement.clientWidth : row.clientWidth - corner.offsetWidth - row.clientWidth * .04;
    if (hl.offsetWidth > room) hl.style.fontSize = parseFloat(getComputedStyle(hl).fontSize) * room / hl.offsetWidth + 'px';
    fitQuiet();
    const mc = document.createElement('canvas').getContext('2d'), mm = px => Math.round(px / hpx * 196.5);
    const capOf = el => { mc.font = parseFloat(getComputedStyle(el).fontSize) + 'px VT323'; return mc.measureText('H').actualBoundingBoxAscent; };
    capnote.textContent = 'Full screen on the target tablet (196 mm tall): the headline\'s capitals are about ' + (hl.offsetWidth ? mm(capOf(hl)) : 0) + ' mm tall, the clock\'s digits ' + mm(capOf(clock)) + ' mm and the knight ' + mm(270 * V.SC) + ' mm. One pixel of the knight is ' + (s / dpr * 196.5 / hpx).toFixed(2) + ' mm.';
  }
  /* Fitted again on a resize, and when a font finishes loading: VT323 is swapped in after the first
     paint (font-display: swap), and a world's overlay may name another font later, so the
     headline's size and the quiet line's parts are worked out again in the font drawn. */
  window.addEventListener('resize', fit);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(fit);
  if (document.fonts && document.fonts.addEventListener) document.fonts.addEventListener('loadingdone', fit);

  /* ---- Modes ---------------------------------------------------------------------------------
     wait: served over HTTP, until the first valid state file. The plain idle scene, with no words
           before the first answer, then WAITING for the collector's first report (KW.state.WAITING)
           while there is no file or the fetch fails, and NO SIGNAL with the reason for a file that is
           stale, of an unknown schema or not readable. Served, the page never starts the demo by
           itself.
     demo: opened from disk, or ?demo in the address. It asks nothing (talks, above).
     live: a valid state file has arrived. A fetch that fails, or a file that cannot be read, keeps
           the last valid state until that file is older than three of its intervals. From then,
           and at once for a stale file or an unknown schema, the last scene stays under NO SIGNAL
           until a valid file comes back.
     Served (wait and live), a tap on the display toggles full screen, and the page keeps the
     screen awake where the browser allows. */
  /* How long each quiet scene lasts while they take turns in live mode. */
  const LIVE_TURN_MS = 10 * 60 * 1000;

  function showOnce(t) { const key = JSON.stringify(t); if (key !== shown) { shown = key; KW.ui.show(t); } }
  /* The engine's input while waiting: the plain idle scene, with no devices, since none is known. */
  const waitInput = () => Object.assign({ w: ST.IDLE, is: 'auto', turnMs: LIVE_TURN_MS, devices: [], tv: false, helmet: S.h }, KW.ui.extras(LIVE_TURN_MS));
  /* Shows a valid view's state; its events are played separately. The night, first by the file's
     own id, has no headline of its own: the calm lines show in its dim colours, the knight asleep
     (KW.state.calmNight); a check that borrows it, or a badge over it, keeps the headline. */
  function showLive(v) {
    E.input = Object.assign({ w: v.w || ST.IDLE, is: 'auto', turnMs: LIVE_TURN_MS, devices: v.devices, tv: v.tv, acting: v.acting, helmet: S.h }, KW.ui.extras(LIVE_TURN_MS));
    const temp = ST.tempNow(v, Date.now()), weather = v.weather;
    showOnce(v.w && !ST.calmNight(v.w, v.more) ? { st: v.w.st, hl: v.w.hl, sub: v.w.sub, quiet: '', more: v.more, id: v.w.file, streams: v.streams, behind: v.streamsBehind, temp, weather }
      : { st: v.w ? v.w.st : 'ok', hl: '', sub: '', quiet: quietOf(v), more: { n: 0, crit: false }, temp, weather });
  }
  /* The last answer for the state file, for the status page: { kind, problem, at }, judge's kind,
     the view's problem ('' for none) and when that file was written in ms, or null where it does
     not say; null before the first answer and in the demo. */
  let last = null;
  /* The sources that have failed, of the last valid state file (KW.state.failedSources). */
  let failed = { list: [], since: {} };
  function onView(v) {
    if (sync) sync.poll();
    const j = ST.judge(v, lastGood, Date.now());
    last = { kind: j.kind, problem: v.problem, at: v.generatedAt };
    if (j.kind === 'live') {
      if (mode !== 'live') { mode = 'live'; E.reset(); document.body.classList.add('nobar'); keepAwake(); }
      lastGood = v; failed = ST.failedSources(v, failed.since); store.defaults(v.defaults); showLive(v);
      // the realm: the tally's figures, and what is owned and placed by the knight, through settle()
      // alone: each scene's key holds what is placed and drawn in it, so the backdrop that changed is
      // painted again while the old one stays on screen, with no E.invalidate()
      if (realmSync(store.now().world ? store.now().world.id : 'medieval')) { settle(); rotation(); moment(); }
      // the season, at the first file after the collector's midnight: settle() alone, no E.invalidate()
      else seasonSync();
      if (screen && typeof screen.realm === 'function') screen.realm();
      const r = ST.takeEvents(v, lastSeq); lastSeq = r.lastSeq;
      for (const e of r.play) {
        if (e.act === 'flies') { const t = performance.now(); for (let i = 0; i < e.count; i++) E.addFly(t + i * 40); }
        else E.fireEvent(e.act, captionOf(e));
      }
    } else if (j.kind === 'wait') {
      const W = ST.WAITING;
      showOnce({ st: W.st, hl: W.hl, sub: W.sub, quiet: '', more: { n: 0, crit: false }, wait: true });
    } else if (j.kind === 'hold') {
      showLive(lastGood);
    } else {
      const w = ST.noSignal(lastGood ? lastGood.w : null, j.ageS, v.problem);
      E.input = Object.assign({}, E.input, { w, is: E.scene() || 'auto' });
      showOnce({ st: w.st, hl: w.hl, sub: w.sub, quiet: '', more: { n: 0, crit: false } });
    }
  }

  /* ---- The moment something new goes up -------------------------------------------------------
     An upgrade bought while the page is open (format 1.11) waits, out of the wall's drawing, until
     nothing at warning or above shows, the knight is not in bed for the night (the night, or a
     stream at night) and the settings screen is shut (docs/page.md, Something new going up). Then, for the first
     that waits (KW.world.upgradeDue): the wall draws it (KW.world.upgradeShown), a scene it opens
     joins the rotation, and while all is quiet the quiet scenes turn to its scene, through the fade
     between scenes when another is on the wall, for a whole turn from then (E.turnTo); while
     something streams, an update runs or a shell is open the wall does not turn, and the scene is
     seen at its turn. The caption says what went up for MOMENT_MS, in the page's own words
     (KW.world.upgradeLine), and the next that waits follows after it. Checked every second and at
     each state file that changes the realm. What waits is the world's: nothing does for what the
     page found owned when it first heard the realm, for a switch pressed, after a restore, or with
     time frozen, where moment() does nothing either. Each display plays its own. */
  const MOMENT_MS = 20000;
  let momentUntil = -Infinity;
  function moment() {
    const W = KW.world;
    if (freeze || !W || typeof W.upgradeDue !== 'function' || (mode !== 'live' && mode !== 'demo')) return;
    const now = performance.now();
    if (now < momentUntil || !W.upgrades || !W.upgrades.held || !W.upgrades.held.length) return;
    const w = E.input.w || ST.IDLE, bed = w.id === 'night' || (w.id === 'streaming' && !!w.night);
    if ((lastShow && (lastShow.st === 'warn' || lastShow.st === 'crit')) || w.lv >= 3 || bed || (screen && screen.isOpen())) return;
    const next = W.upgradeDue();
    if (!next || typeof next.long !== 'string') return;
    W.upgradeShown(next.long);
    rotation();
    if (!(w.lv > 0)) E.turnTo(next.scene, now);
    KW.ui.caption(next.line, MOMENT_MS);
    momentUntil = now + MOMENT_MS;
  }

  /* ---- A served wall: full screen on a tap, and the screen kept awake -------------------------
     Both fail quietly where the browser refuses, as it does outside a secure context. */
  function keepAwake() {
    if (mode === 'demo' || wakeLock || asking || document.visibilityState !== 'visible' || !navigator.wakeLock) return;
    asking = true;
    try {
      navigator.wakeLock.request('screen').then(l => { wakeLock = l; l.addEventListener('release', () => { wakeLock = null; }); }, () => {})
        .then(() => { asking = false; });
    } catch (e) { asking = false; }
  }
  function toggleFullScreen() {
    const d = document; if (!d.fullscreenEnabled) return;
    try {
      const p = d.fullscreenElement ? d.exitFullscreen() : d.documentElement.requestFullscreen();
      if (p && p.catch) p.catch(() => {});
    } catch (e) { /* refused */ }
  }
  // Only a real tap may ask for full screen; a scripted click would be refused by the browser. A
  // tap also says how to reach the settings, in every mode, until they have been opened here.
  surface.addEventListener('click', e => {
    if (!e.isTrusted) return;
    KW.ui.hint();
    if (mode !== 'demo') { toggleFullScreen(); keepAwake(); }
  });
  document.addEventListener('visibilitychange', keepAwake);

  /* ---- New versions of the page ---------------------------------------------------------------
     A deployed copy carries its version in a meta tag, and version.json beside it names the one
     deployed now. Served over HTTP, in every mode, the page reads version.json five minutes after
     load and every five minutes after, and reloads at once when the versions differ. A failed or
     malformed fetch does nothing. KW.state.reloadDue() decides, from the mark the last reload left
     in sessionStorage, or in memory where sessionStorage is refused. The repository's own page
     says 'dev' and never checks. */
  const VERSION_CHECK_MS = 5 * 60 * 1000, MARK_KEY = 'kw-reload';
  let markInMemory = null;
  function readMark() {
    try { const s = sessionStorage.getItem(MARK_KEY); return s ? JSON.parse(s) : markInMemory; } catch (e) { return markInMemory; }
  }
  function writeMark(m) {
    markInMemory = m;
    try { sessionStorage.setItem(MARK_KEY, JSON.stringify(m)); } catch (e) { /* refused: the mark in memory stands */ }
  }
  async function checkVersion() {
    let fetched = null;
    const ctl = new AbortController(), cut = setTimeout(() => ctl.abort(), 4000);
    try {
      const r = await fetch('version.json', { cache: 'no-store', signal: ctl.signal });
      if (r.ok) fetched = ST.versionOf(await r.json());
    } catch (e) { /* unreachable or unreadable: nothing to do */ }
    clearTimeout(cut);
    const now = Date.now();
    if (ST.reloadDue(ownVersion, fetched, readMark(), now)) { writeMark({ version: fetched, at: now }); location.reload(); }
  }
  if (/^https?:$/.test(location.protocol) && ownVersion !== 'dev') setInterval(checkVersion, VERSION_CHECK_MS);

  /* ---- The sky -------------------------------------------------------------------------------
     The engine's input.sky, set every frame for KW.sky (docs/page.md): live, from the last valid
     state file (KW.state.skyOf), the night while there is none and under NO SIGNAL the last valid
     file's, the sky moving on by the clock; in the demo, from its Sky row and its loop
     (KW.demo.sky()). The hooks above apply in both. The sky's clock is the wall clock, or tod=; with
     t= it stays at tod=, or at KW.sky.frozenClock() without tod=. A tod= with no date is on the
     display's date, the frozen clock's with t=. A page without KW.sky draws no sky and is given
     none. */
  function skyClock(tod) {
    const wall = Date.now();
    if (tod !== todKey) { todKey = tod; todAt = wall; todMs = tod ? ST.todOf(tod, freeze ? KW.sky.frozenClock() : wall) : null; }
    if (todMs !== null) return freeze ? todMs : todMs + (wall - todAt);
    return freeze ? KW.sky.frozenClock() : wall;
  }
  /* The page's date, as the sky's clock gives it: the demo's from its Sky row, tod= over it in both
     modes, and with t= 3 December 2026 (KW.sky.frozenClock). The wall clock on a page without KW.sky. */
  function pageDay() { return KW.sky ? skyClock((mode === 'demo' ? Demo.sky() : skyHook).tod || null) : Date.now(); }
  function skyNow() {
    const demo = mode === 'demo', spec = demo ? Demo.sky() : skyHook;
    const base = !demo && lastGood ? ST.skyOf(lastGood, Date.now()) : null;
    return ST.skyInput({ base, spec, clock: skyClock(spec.tod || null), demo, flash, ago: skyHook.ago });
  }

  /* ---- Go ----------------------------------------------------------------------------------- */
  let lastT = -1e9;
  function frame(now) {
    requestAnimationFrame(frame);
    if (now - lastT < 48) return; lastT = now;
    if (freeze) now = KW.hooks.t;
    if (mode === 'demo') Demo.tick(now);
    if (KW.sky) E.input.sky = skyNow();
    // a scene that is bought and held by is= or under NO SIGNAL, which has closed or could not be drawn
    if (E.input.is !== 'auto' && KW.world && typeof KW.world.closed === 'function' && KW.world.closed(E.input.is) === true) E.input.is = 'auto';
    E.draw(now);
    if (mode === 'demo') Demo.note(E.note);
  }
  E.input = waitInput();
  if (fromDisk || forceDemo) { mode = 'demo'; Demo.start(); settle(); }
  else { document.body.classList.add('nobar'); showOnce({ st: 'ok', hl: '', sub: '', quiet: '', more: { n: 0, crit: false } }); }
  fit();
  if (mode === 'demo') Demo.hooks();

  /* ---- The settings screen ---------------------------------------------------------------------
     Opened by a press and hold on the display. Every choice it makes is saved by the store, which
     tells settle() and the screen; the scene behind shows it at once. */
  store.on(() => {
    if (settle()) E.invalidate();
    if (mode === 'demo') Demo.refresh();
    else { Object.assign(E.input, KW.ui.extras(LIVE_TURN_MS), { helmet: S.h }); KW.ui.again(); }
    shownTime = ''; tick(); fit();
  });
  /* With dc=, the Decorate page changes what the address placed, on this display alone (dcOwn). */
  const keepHook = !dcItems ? null : {
    entry: world => dcEntry(world),
    set(world, entry) { dcOwn[world] = entry; settle(); E.invalidate(); rotation(); }
  };
  const screen = KW.settings.mount({ store, surface, info: () => ({ version: ownVersion, mode, view: lastGood, last }), time: () => (freeze ? KW.hooks.t : performance.now()),
    keep: keepHook, decorate: decorHooks,
    realm: () => realmNow(store.now().world ? store.now().world.id : 'medieval'), served: () => talks && store.mode() === 'server', buy: buyRequest });

  /* ---- The shared settings ------------------------------------------------------------------------
     Served, the page asks api/settings beside it at start and with every fetch of the state file,
     and sends each choice made on the screen there (KW.settings.connect). The Knightwatcher server
     keeps them for every display; with any other server the page finds none there and keeps the
     choices in this browser, as from disk. A GET revalidates the browser's copy, which the server
     answers with 304 while nothing has changed. A forced demo asks nothing (talks). */
  /* A purchase from the Shop: POST api/realm/buy { id, buy }, the order's id and the decoration's
     long name. The server answers 202 once the order is queued for the collector, whose answer comes
     in the state file's realm.orders; 503 while it cannot take orders. Gives the status, or 0 when
     the request did not reach it. */
  async function buyRequest(body) {
    const ctl = new AbortController(), cut = setTimeout(() => ctl.abort(), 4000);
    try {
      const r = await fetch('api/realm/buy', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), cache: 'no-store', signal: ctl.signal });
      return r.status;
    } catch (e) { return 0; } finally { clearTimeout(cut); }
  }
  async function settingsRequest(method, body) {
    const ctl = new AbortController(), cut = setTimeout(() => ctl.abort(), 4000);
    try {
      const r = await fetch('api/settings', method === 'PUT'
        ? { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), cache: 'no-store', signal: ctl.signal }
        : { cache: 'no-cache', signal: ctl.signal });
      let json = null;
      if (/^application\/json\b/i.test(r.headers.get('Content-Type') || '')) { try { json = await r.json(); } catch (e) { /* not JSON after all */ } }
      return { status: r.status, json };
    } finally { clearTimeout(cut); }
  }
  const sync = !talks ? null : KW.settings.connect({ store, request: settingsRequest, storage: () => window.localStorage, reload: () => location.reload(),
    holding: () => !!(screen && screen.isOpen()), note: text => { if (screen) screen.note(text); } });
  if (sync) sync.poll();
  // the cue as it looks seven tenths of the way through a hold, over the knight's head
  if (screen && hv('set') === 'hold') { const b = surface.getBoundingClientRect(); screen.cue(b.left + b.width * .52, b.top + b.height * .42, .7); }
  else if (screen && hv('set')) screen.open(hv('set'));
  /* The settings screen opened from outside the page: a change of the hash to one holding
     set=<page> opens the screen at that page without a reload, as the website's Open the settings
     button does to the demo in its frame. set=hold is for screenshots at load and does nothing
     here. The set= is taken out of the hash again, so that the same change opens the screen the
     next time too. */
  window.addEventListener('hashchange', () => {
    const page = (location.hash.match(/[#&]set=([\w-]+)/) || [])[1];
    if (!screen || !page || page === 'hold') return;
    const rest = location.hash.slice(1).split('&').filter(kv => kv && !kv.startsWith('set='));
    history.replaceState(null, '', location.pathname + location.search + (rest.length ? '#' + rest.join('&') : ''));
    screen.open(page);
  });
  requestAnimationFrame(frame);
  // Browsers refuse to fetch from disk, so a page opened from disk does not try.
  if (talks) ST.start(onView);
  /* Served, the page tells the server it is showing, by a random id of its own, at load and every
     30 minutes, so that the collector can count the displays (KW.state.reportDisplay). A forced
     demo does not. */
  if (talks) {
    ST.reportDisplay({ fetch: (url, init) => fetch(url, init), every: (f, ms) => setInterval(f, ms), storage: () => window.localStorage,
      random: n => crypto.getRandomValues(new Uint8Array(n)) });
  }
  /* The downloaded packs, those placed in data/packs/, fetched once at load in every mode while
     served. From disk the page shows the packs it ships with. The knight adds them, and when any
     came the world starts again at once with every text, those the page ships with and the
     downloaded ones (a downloaded kw.medieval of a higher version takes the place of the shipped
     one, and a pack holding presets or prop sets joins the catalogue); the overlay is set again
     and the devices chosen again. A page whose packs changed paints its backdrops again, since a
     scene may paint the knight's gear into one. A refused pack is the knight's to report. */
  if (!fromDisk) {
    KW.knight.fetchPacks((url, init) => fetch(url, init)).then(got => {
      if (!got.files.length && !got.refused.length) return;
      KW.knight.add(got);
      if (KW.world && got.files.length) { KW.world.start(KW.packText.concat(got.files.map(f => f.text)), ownVersion === 'dev'); wordsKey = ''; overlay(); kindsKey = ''; settle(); }
      E.invalidate(); store.check();
    }, () => {});
  }
})(window.KW);
