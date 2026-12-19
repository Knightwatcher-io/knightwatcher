// Tests for the scene compiler, web/js/world.js, and the medieval world's pack that ships with the
// page, web/packs/medieval.pack.json: that the pack reads clean, where a page draws the battlement,
// the camp, the yard, the cellar and the smithy from (the pack on a 'dev' page, code on a deployed
// page until the pack is signed, code when the pack is refused, missing or fails to compile), the
// console lines and the status, the long names, and what the compiler builds and refuses. Run with:
// node --test 'tests/web/**/*.test.js'
//
// That each scene from the pack draws what the code draws, call for call, and keys its backdrop
// alike, is tests/web/scenes.test.js's; that its hosts and quiet agree with the engine's lists, and
// that the foe's plan and the places' checks hold on it, tests/web/world-scenes.test.js's. The page's scripts run under Node in a sandbox, as in
// tests/web/loading.test.js; a signed pack is signed with a key generated in memory for the run.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
// each pack is read once in the process, for every sandbox of the page's scripts (fixtures/once.js)
const { once } = require('./fixtures/once.js');
const PK = require('../../web/js/pack.js');
const SIGN = require('../../tools/sign-pack.js');
const { off, off11 } = require('./fixtures/before-1.9.js');

const WEB = path.join(__dirname, '../../web');
/* The pack as it ships, signed after its signing run, and an unsigned copy of it (any sig taken off),
   which the tests sign with a key of their own or leave unsigned. */
const SHIPPED = fs.readFileSync(path.join(WEB, 'packs/medieval.pack.json'), 'utf8');
const TEXT = SIGN.withoutSig(SHIPPED);
const INDEX = fs.readFileSync(path.join(WEB, 'index.html'), 'utf8');
/* The scripts index.html loads, in its order, but the files that drive the page (state, engine,
   demo, main): the drawing, the scenes, the pack library, the compiler and the carriers. */
const SCRIPTS = [...INDEX.matchAll(/<script src="([^"?]+)"><\/script>/g)].map(m => m[1])
  .filter(s => !['js/state.js', 'js/engine.js', 'js/demo.js', 'js/main.js'].includes(s));
const plain = v => JSON.parse(JSON.stringify(v));
const MISSING = 'sig: is missing, and this page accepts only signed packs';

/* The page's scripts in a sandbox, drawing into a context that writes one line per call, with the
   console's lines as [level, text]: { box, KW, W, log, lines, code }, code the code scenes as they
   were before anything was started. */
function sandbox() {
  const log = [], lines = [];
  const ctx = new Proxy({}, {
    set(_, k, v) { log.push((k === 'fillStyle' ? 's' : k === 'globalAlpha' ? 'a' : String(k)) + ' ' + v); return true; },
    get(_, k) {
      if (k === 'fillRect') return (x, y, w, h) => { log.push(`r ${x} ${y} ${w} ${h}`); };
      return (...a) => { log.push([String(k), ...a].join(' ')); };
    },
  });
  const box = vm.createContext({ window: {}, document: { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) },
    console: { info: l => lines.push(['info', l]), warn: l => lines.push(['warn', l]) } });
  for (const f of SCRIPTS) {
    if (box.window.KW) box.KW = box.window.KW;
    vm.runInContext(fs.readFileSync(path.join(WEB, f), 'utf8'), box, { filename: f });
  }
  const KW = once(box.window.KW, SCRIPTS);
  KW.devices = { draw() { log.push('devices'); } };
  KW.draw.setCtx(ctx);
  return { box, KW, W: KW.world, log, lines, code: Object.assign({}, KW.scenes) };
}

/* The pack's parts of formats 1.7 to 1.10 taken off, for a pack of an older format: each
   decoration's price, the words' currency, each scene's tally and the prop set's drawing of it, and what 1.9 and 1.10 added (fixtures/before-1.9.js). */
function before17(p) {
  off(p);
  for (const d of Object.values(p.decorations || {})) delete d.price;
  for (const w of Object.values(p.words || {})) delete w.currency;
  for (const sc of Object.values(p.scenes || {})) delete sc.realm;
  for (const x of Object.values(p.props || {})) delete x.tally;
  return p;
}
/* The pack's parts of format 1.5 taken off, for a pack of an older format: the sky set and the
   preset's sky, each scene's sky, light and ground, the sky mark, and the predicates 1.5 adds; and
   those of 1.7 to 1.9 (before17). */
function before15(p) {
  before17(p);
  delete p.skies; p.provides = p.provides.filter(k => k !== 'skies');
  for (const w of Object.values(p.worlds || {})) delete w.sky;
  for (const sc of Object.values(p.scenes || {})) {
    for (const k of ['sky', 'light', 'ground']) delete sc[k];
    for (const l of [].concat(sc.still, sc.moving, sc.over)) {
      l.shapes = l.shapes.filter(x => x.k !== 'sky');
      if (l.when) { l.when = l.when.filter(w => !['dawn', 'dusk', 'fair'].includes(w.replace(/^!/, ''))); if (!l.when.length) delete l.when; }
    }
  }
  return p;
}

/* The pack's text with its pack changed by edit. */
function edited(edit) {
  const env = JSON.parse(TEXT);
  edit(env.pack);
  // written without spaces: pretty-printed, the pack with its patrons passes the 1 MiB a pack may
  // weigh
  return JSON.stringify(env) + '\n';
}
/* The text signed with a key made for the run, under kid, and the keys option that knows it. */
const KEY = crypto.generateKeyPairSync('ed25519');
function signedText(text) {
  const value = crypto.sign(null, Buffer.from(PK.message(JSON.parse(text).pack)), KEY.privateKey).toString('base64');
  return SIGN.withSig(text, { alg: 'ed25519', kid: 'test1', value });
}
const keysIn = s => ({ test1: vm.runInContext(`new Uint8Array([${[...Buffer.from(KEY.publicKey.export({ format: 'jwk' }).x, 'base64url')]}])`, s.box) });

const CODE = 'knightwatcher: the scenes of kw.medieval are drawn from code: ';

// ---- The pack ---------------------------------------------------------------------------------------

test('the medieval world\'s pack reads clean: kw.medieval 0.19.0, format 1.11, the battlement, the camp, the yard, the cellar, the smithy, the house, the court, the tavern and their stamps, the words, the overlay, the preset, its decorations, the eleven seasons\' lent sets and the seven home upgrades', () => {
  const r = PK.read(TEXT, { allowUnsigned: true });
  assert.equal(r.ok, true, r.reason);
  assert.deepEqual([r.id, r.version, plain(r.format), r.signed], ['kw.medieval', '0.19.0', [1, 11], false]);
  assert.deepEqual(plain(r.provides), ['palettes', 'decorations', 'scenes', 'cast', 'props', 'words', 'overlays', 'stamps', 'worlds', 'skies', 'upgrades']);
  assert.deepEqual(Object.keys(r.data.skies), ['sky.medieval']);
  assert.equal(r.data.worlds['world.medieval'].sky, 'sky.medieval');
  assert.deepEqual(Object.keys(r.data.worlds), ['world.medieval']);
  assert.deepEqual(Object.keys(r.data.words), ['words.medieval']);
  assert.deepEqual(Object.keys(r.data.overlays), ['overlay.phosphor']);
  assert.deepEqual(Object.keys(r.data.scenes), ['battlement', 'camp', 'yard', 'cellar', 'smithy', 'house', 'court', 'tavern']);
  assert.deepEqual(Object.keys(r.data.stamps), ['sconce', 'barrel', 'barrel.tall', 'peg', 'pie.up.dark', 'pie.up.lit',
    'owl.up.dark', 'owl.up.lit', 'crystal.up.lit', 'crystal.up.dark', 'flask.up.lit', 'flask.up.dark',
    'chest.up.lit', 'chest.up.dark', 'stake'].concat(['calico', 'ginger'].flatMap(c => ['rest', 'settle', 'alert0', 'alert1', 'stalk0', 'stalk1', 'pounce', 'land', 'pleased', 'walk0', 'walk1'].map(n => 'cat.' + c + '.' + n))));
  // the creatures' and the trophies' own bands of colour, named where more than one shape has them
  const { bestiary, season, ...palettes } = plain(r.data.palettes);
  assert.equal(Object.keys(bestiary).length, 28);
  assert.deepEqual(palettes, { house: { screen: '#7fe9ff' }, decor: { glass: '#ffc95a', flame: '#ffd75e', eye: '#ff7a1f' } });
  // and, from format 1.10, the seasons': Midwinter's three greens, berry, wax, bark, ember and flame, and
  // the sixteen the ten occasions share, of the 32 entries a set may have
  assert.deepEqual(Object.keys(season), ['leaf', 'dark', 'rib', 'berry', 'wax', 'bark', 'ember', 'flame',
    'orange', 'yellow', 'green', 'violet', 'pink', 'rose', 'straw', 'reed', 'pumpkin', 'apple', 'clay', 'cloth', 'redfold', 'goldfold', 'bluefold', 'bat']);
  // from format 1.6, the starter set of decorations, each scene's decor places and the world's keep
  // (tests/web/world-scenes.test.js holds the places and the keep): each decoration's name, its
  // fill cost, and its moving part's shapes and fill cost, which the lantern's and the candle's
  // flames and the lantern's glass make
  assert.deepEqual(Object.fromEntries(Object.entries(r.decorations).map(([d, v]) => [d, [v.name, plain(v.fits), plain(v.box), v.cost, v.still.length, v.moving.length, v.movingCost]])), {
    shield: ['Round shield', ['hang'], [40, 44], 356, 1, 0, 0],
    banner: ['Tower banner', ['hang'], [44, 76], 448, 26, 0, 0],
    horn: ['Hunting horn', ['hang'], [56, 32], 289, 1, 0, 0],
    lantern: ['Lantern', ['hang', 'surface', 'floor'], [28, 48], 140, 14, 3, 67],
    candle: ['Candlestick', ['surface', 'floor'], [20, 40], 141, 11, 2, 33],
    cask: ['Small cask', ['floor', 'surface'], [32, 40], 229, 18, 0, 0],
    herbs: ['Drying herbs', ['hang'], [36, 48], 649, 1, 0, 0],
    hanging: ['Wall hanging', ['hang'], [56, 76], 615, 45, 0, 0],
    // and from format 1.7 the ten the shop sells, cheapest first
    tankard: ['Pewter tankard', ['surface', 'floor'], [24, 26], 165, 19, 0, 0],
    horseshoe: ['Horseshoe', ['hang'], [30, 34], 267, 20, 0, 0],
    pennant: ['Pennant', ['hang'], [44, 64], 272, 19, 0, 0],
    birdcage: ['Songbird cage', ['hang'], [36, 64], 134, 22, 8, 48],
    hourglass: ['Hourglass', ['surface', 'floor'], [26, 44], 196, 20, 6, 6],
    antlers: ['Stag antlers', ['hang'], [64, 52], 898, 36, 0, 0],
    swords: ['Crossed swords', ['hang'], [60, 72], 1238, 26, 0, 0],
    candelabrum: ['Candelabrum', ['surface', 'floor'], [44, 48], 648, 32, 12, 57],
    dragon: ['Dragon\'s head', ['hang'], [64, 64], 751, 30, 2, 6],
    crown: ['Royal crown', ['hang'], [56, 64], 681, 45, 6, 6],
    // and from format 1.9 a trophy for each of the thirteen milestones, which none may buy
    'trophy.goblin.1': ['Goblin\'s pot', ['trophy'], [32, 40], 237, 13, 0, 0],
    'trophy.stream.1': ['Player\'s mask', ['trophy'], [32, 40], 458, 18, 0, 0],
    'trophy.rats.1': ['Nibbled cheese', ['trophy'], [32, 40], 167, 16, 0, 0],
    'trophy.watch.100': ['Watcher\'s eye', ['trophy'], [32, 40], 209, 12, 0, 0],
    'trophy.ghost.1': ['Ghost\'s sheet', ['trophy'], [32, 40], 252, 17, 0, 0],
    'trophy.calm.month': ['Quiet sun', ['trophy'], [32, 40], 234, 25, 0, 0],
    'trophy.goblin.100': ['Golden goblin', ['trophy'], [32, 40], 328, 20, 0, 0],
    'trophy.troll.1': ['Troll\'s club', ['trophy'], [32, 40], 326, 17, 0, 0],
    'trophy.crates.1000': ['Gilded crate', ['trophy'], [32, 40], 302, 21, 0, 0],
    'trophy.crow.1': ['Crow\'s feather', ['trophy'], [32, 40], 217, 17, 0, 0],
    'trophy.backups.500': ['Sealed roll', ['trophy'], [32, 40], 291, 17, 0, 0],
    'trophy.flies.1m': ['Framed fly', ['trophy'], [32, 40], 265, 18, 0, 0],
    'trophy.backups.year': ['Laurel and key', ['trophy'], [32, 40], 625, 51, 0, 0],
    // and from format 1.10 Midwinter's seven, lent: none dearer than the 3000 fills a lent place keeps,
    // the log's embers and the candles' flames their only moving parts
    'season.wreath': ['Holly wreath', ['hang'], [64, 72], 1746, 60, 0, 0],
    'season.garland': ['Holly garland', ['hang'], [136, 54], 2102, 64, 0, 0],
    'season.arch': ['Holly arch', ['hang'], [64, 84], 1625, 54, 0, 0],
    'season.sprig': ['Holly sprig', ['hang'], [48, 46], 651, 26, 0, 0],
    'season.bough': ['Holly bough', ['hang'], [72, 88], 1779, 45, 0, 0],
    'season.log': ['Yule log', ['floor'], [96, 34], 549, 28, 3, 27],
    'season.candles': ['Midwinter candles', ['surface', 'floor'], [48, 48], 643, 28, 12, 84],
    // and the ten occasions' twenty-six, lent too: the flames of the brazier, the cake and the pie alone move
    'season.heart': ['Heart on a ribbon', ['hang'], [48, 46], 248, 16, 0, 0],
    'season.roses': ['Jug of roses', ['surface', 'floor'], [48, 48], 467, 26, 0, 0],
    'season.shamrock': ['Shamrock', ['hang'], [48, 46], 472, 19, 0, 0],
    'season.greenbunting': ['Green and gold bunting', ['hang'], [64, 40], 410, 14, 0, 0],
    'season.blossombough': ['Blossoming bough', ['hang'], [64, 72], 578, 37, 0, 0],
    'season.blossomsprig': ['Sprig of blossom', ['hang'], [48, 46], 274, 22, 0, 0],
    'season.flowers': ['Jug of flowers', ['surface', 'floor'], [48, 48], 574, 35, 0, 0],
    'season.blossomgarland': ['Blossom garland', ['hang'], [136, 54], 787, 43, 0, 0],
    'season.pridebanner': ['Rainbow banner', ['hang'], [64, 72], 153, 21, 0, 0],
    'season.pridebunting': ['Rainbow bunting', ['hang'], [136, 54], 852, 30, 0, 0],
    'season.pridepennant': ['Rainbow pennant', ['hang'], [48, 46], 89, 11, 0, 0],
    'season.sun': ['Straw sun', ['hang'], [48, 46], 485, 23, 0, 0],
    'season.harvestwreath': ['Harvest wreath', ['hang'], [64, 72], 1148, 39, 0, 0],
    'season.dolly': ['Corn dolly', ['hang'], [48, 46], 581, 23, 0, 0],
    'season.apples': ['Basket of apples', ['surface', 'floor'], [48, 48], 450, 30, 0, 0],
    'season.wheatgarland': ['Wheat garland', ['hang'], [136, 54], 1227, 33, 0, 0],
    'season.ghost': ['Cloth ghost', ['hang'], [48, 46], 287, 18, 0, 0],
    'season.bats': ['Paper bat', ['hang'], [64, 40], 373, 19, 0, 0],
    'season.pumpkin': ['Carved pumpkin', ['surface', 'floor'], [48, 48], 297, 16, 0, 0],
    'season.widebats': ['Long string of bats', ['hang'], [136, 54], 914, 43, 0, 0],
    'season.wheel': ['Catherine wheel', ['hang'], [48, 46], 289, 23, 0, 0],
    'season.brazier': ['Brazier', ['surface', 'floor'], [48, 48], 312, 13, 10, 159],
    'season.bunting': ['Bunting', ['hang'], [64, 40], 486, 16, 0, 0],
    'season.widebunting': ['Wide bunting', ['hang'], [136, 54], 1183, 30, 0, 0],
    'season.cake': ['Cake with candles', ['surface', 'floor'], [48, 48], 210, 17, 6, 57],
    'season.pie': ['Raspberry pie', ['surface', 'floor'], [48, 48], 168, 19, 2, 21] });
  // 31 of the 64 decorations a pack may have, and 33 of the 48 lent ones counted apart from them
  const all = Object.values(r.decorations);
  assert.deepEqual([all.filter(d => !d.lent).length, all.filter(d => d.lent).length], [31, 33]);
  // the lent ones are lent, and nothing else is
  assert.deepEqual(Object.keys(r.decorations).filter(d => r.decorations[d].lent), Object.keys(r.decorations).filter(d => d.startsWith('season.')));
  // the format takes a season under any id, and the page lays those it lists: one misspelt here would never show
  const seasons = Object.keys(r.data.worlds['world.medieval'].seasons);
  // and the pack has a set for every one of them
  assert.deepEqual(seasons.slice().sort(), plain(PK.SEASONS).sort(), 'the seasons of the pack are those the page lays');
  // the starter set is free and sells nothing; each of the ten has its price
  const priced = Object.keys(r.decorations).filter(d => r.decorations[d].price);
  assert.deepEqual(priced.map(d => r.decorations[d].price), [40, 80, 150, 300, 600, 1200, 2500, 5000, 10000, 20000]);
  assert.ok(priced.every(d => r.decorations[d].name.length <= 14));
  assert.deepEqual(plain(r.data.worlds['world.medieval'].keep.free).sort(), Object.keys(r.decorations).filter(d => !r.decorations[d].price && !r.decorations[d].milestone && !r.decorations[d].lent).sort());
  assert.deepEqual(Object.keys(r.data.scenes).filter(n => r.data.scenes[n].decor), ['battlement', 'camp', 'yard', 'cellar', 'smithy', 'house', 'court', 'tavern']);
  // and from format 1.11 the seven home upgrades, cheapest first, the stone wall after the palisade and
  // the tavern last, which opens its own scene, each with the part of its scene the Shop shows
  assert.deepEqual(Object.fromEntries(Object.entries(r.upgrades).map(([u, v]) => [u, [v.long, v.name, v.scene, v.price, plain(v.view), v.after, v.opens]])), {
    'home.banner': ['kw.medieval/home.banner', 'Great banner', 'battlement', 200, [184, 158, 150, 100], null, false],
    'home.pavilion': ['kw.medieval/home.pavilion', 'Striped pavilion', 'camp', 400, [40, 340, 300, 200], null, false],
    'home.palisade': ['kw.medieval/home.palisade', 'Palisade', 'yard', 800, [300, 100, 270, 180], null, false],
    'home.hood': ['kw.medieval/home.hood', 'Copper hood', 'smithy', 1500, [672, 168, 288, 192], null, false],
    'home.fourposter': ['kw.medieval/home.fourposter', 'Four-poster bed', 'house', 3000, [0, 150, 450, 300], null, false],
    'home.stonewall': ['kw.medieval/home.stonewall', 'Stone wall', 'yard', 4000, [450, 50, 330, 220], 'home.palisade', false],
    'home.tavern': ['kw.medieval/home.tavern', 'Tavern', 'tavern', 12000, [0, 0, 900, 600], null, true] });
  // the tavern is bought: quiet, and in no list of the preset's, nor in its keep's layout; its name
  // gives the moment's line, THE TAVERN IS OPEN (world.js, upgradeLine)
  const preset = r.data.worlds['world.medieval'];
  assert.deepEqual([r.data.scenes.tavern.name, r.data.scenes.tavern.quiet], ['Tavern', true]);
  assert.deepEqual([preset.scenes.quiet.includes('tavern'), Object.values(preset.scenes.for).includes('tavern'), Object.keys(preset.keep.layout).includes('tavern')], [false, false, false]);
  // the layers that wait on them, each in its list at its depth: the banner's pole over the wall and under
  // the bell's rope, its cloth before the things mark; the pavilion, the hood and the four-poster painted
  // over the rest (the four-poster under the television's two layers); and in the yard, between its sky
  // and the rest of its still layer, the palisade while the wall is not owned, then the wall and its
  // turret's window, lit but by day
  const waiting = [];
  for (const [n, sc] of Object.entries(r.data.scenes)) for (const k of ['still', 'moving', 'over']) (sc[k] || []).forEach((l, i) => { if ((l.when || []).some(w => w.includes('own:'))) waiting.push(`${n}.${k}[${i}] ${l.when.join(' ')}`); });
  assert.deepEqual(waiting, ['battlement.still[4] own:home.banner', 'battlement.moving[1] own:home.banner', 'camp.still[1] own:home.pavilion',
    'yard.still[1] own:home.palisade !own:home.stonewall', 'yard.still[2] own:home.stonewall', 'yard.still[3] own:home.stonewall !day', 'yard.still[4] own:home.stonewall day',
    'smithy.still[1] own:home.hood', 'house.still[1] own:home.fourposter']);
  assert.deepEqual(plain(r.data.scenes.yard.still[0]), { shapes: [{ k: 'sky' }] }, 'the yard\'s still layer is split after its sky');
  // the costs the counts step found, at the widest screen the checks assume, with every layer counted
  // whatever its when: from format 1.11 the five scenes with upgrades are counted with every one of them
  // drawn at once, the yard's palisade and wall together
  // and, from format 1.5, the weather over each scene with a sky or a light: its worst frame of
  // fills and glows through every fade, the blits of a frame, the pixels a repaint of its still
  // layers visits, and the fills of the snow, the wet ground and the haze it paints with them;
  // and, from format 1.6, the room its decor places keep: for each place 64 shapes and 8000 fills
  // of still part, and 16 shapes and 400 fills a frame of moving part; from format 1.10 a lent place
  // keeps 64 shapes and 3000 fills of still part, and its 16 and 400 a frame unless it is still, and
  // the lent places' part is given apart. Every scene has one lent place at least
  const indoors = (n, cost, glows, blits) => ({ n, cost, glows, weather: { cost: 0, glows: 0 }, blits, visits: 0 });
  const lent = (places, still) => ({ places, still: { n: 64 * places, cost: 3000 * places }, frame: { n: 16 * (places - still), cost: 400 * (places - still) } });
  const decor = (places, lents, still) => {
    const l = lent(lents, still);
    return { places: places + lents, still: { n: 64 * places + l.still.n, cost: 8000 * places + l.still.cost }, frame: { n: 16 * places + l.frame.n, cost: 400 * places + l.frame.cost }, lent: l };
  };
  // the tally's reserve (format 1.8): what its drawing and its figures may cost in the still layers,
  // kept in every scene that gives a realm whatever its drawing costs
  const REALM = { still: { n: 164, cost: 5132 } };
  // and, from format 1.9, the creatures a stage draws in one frame at its fullest, one shape each, and
  // the blits with the glow a ghost has; a trophy place keeps a decor place's still room and no
  // frame's, and the lectern 64 shapes and 2000 fills beside the tally
  const stages = (n, blits, glows) => ({ n, blits, glows });
  assert.deepEqual(plain(r.world.scenes.battlement), { still: { n: 348, cost: 9810, weather: 1080 }, frame: { n: 42, cost: 1050, glows: 1, weather: { cost: 13330, glows: 1 }, blits: 64, visits: 3149821 }, decor: decor(1, 2, 1), realm: REALM, stages: stages(3, 3, 0) });
  assert.deepEqual(plain(r.world.scenes.camp), { still: { n: 70, cost: 42535, weather: 1081 }, frame: { n: 7, cost: 718, glows: 8, weather: { cost: 13164, glows: 1 }, blits: 195, visits: 3314822 }, decor: decor(2, 2, 2), realm: REALM });
  assert.deepEqual(plain(r.world.scenes.yard), { still: { n: 895, cost: 39127, weather: 1115 }, frame: { n: 44, cost: 2086, glows: 1, weather: { cost: 11926, glows: 1 }, blits: 64, visits: 2176740 }, decor: decor(2, 1, 1), realm: REALM });
  assert.deepEqual(plain(r.world.scenes.cellar), { still: { n: 440, cost: 76769, weather: 0 }, frame: indoors(3, 120, 1, 33), decor: decor(2, 1, 1), realm: REALM, stages: stages(5, 5, 0) });
  assert.deepEqual(plain(r.world.scenes.smithy), { still: { n: 361, cost: 15757, weather: 0 }, frame: indoors(54, 2053, 4, 36), decor: decor(1, 1, 0), realm: REALM });
  assert.deepEqual(plain(r.world.scenes.house), { still: { n: 394, cost: 75065, weather: 0 }, frame: { n: 52, cost: 2146, glows: 9, weather: { cost: 1474, glows: 2 }, blits: 47, visits: 1076109 },
    decor: { places: 10, still: decor(7, 3, 0).still, frame: decor(1, 3, 0).frame, lent: lent(3, 0) }, realm: { still: { n: 164 + 64, cost: 5132 + 2000 } }, stages: stages(1, 2, 1) });
  assert.deepEqual(plain(r.world.scenes.court), { still: { n: 413, cost: 50743, weather: 0 }, frame: indoors(19, 904, 8, 40), decor: decor(2, 1, 1), realm: REALM });
  // the tavern's own drawing, under the 360 shapes and 75 000 fills still and 45 and 2000 a frame the
  // plan holds it to, its window's weather at a third of its size, three decoration places and two lent
  assert.deepEqual(plain(r.world.scenes.tavern), { still: { n: 341, cost: 68190, weather: 0 }, frame: { n: 17, cost: 722, glows: 2, weather: { cost: 1323, glows: 2 }, blits: 40, visits: 1141080 },
    decor: decor(3, 2, 1), realm: REALM });
  // what each scene keeps room for with every reserve counted, the lent places' among them
  // (docs/worlds.md, What each scene keeps room for): the shapes and fills of its still layers with
  // the weather's, and of one frame with the weather's and the creatures', against 2000 shapes and
  // 200 000 fills, and 400 shapes and 16 000 fills
  const room = Object.fromEntries(Object.entries(r.world.scenes).map(([n, o]) => {
    const st = o.stages || { n: 0 }, wx = o.frame.weather || { cost: 0 };
    return [n, [o.still.n + o.decor.still.n + o.realm.still.n, o.still.cost + (o.still.weather || 0) + o.decor.still.cost + o.realm.still.cost, o.frame.n + o.decor.frame.n + st.n, o.frame.cost + wx.cost + o.decor.frame.cost]];
  }));
  assert.deepEqual(room, { battlement: [704, 30022, 77, 15180], camp: [490, 70748, 39, 14682], yard: [1251, 64374, 76, 14812], cellar: [796, 100901, 40, 920],
    smithy: [653, 31889, 86, 2853], house: [1262, 147197, 117, 5220], court: [769, 74875, 51, 1704], tavern: [825, 103322, 81, 3645] });
  // the whole file, against the 1 MiB a pack may weigh: 828 000 bytes, with the cat's stamps, the sky
  // set of format 1.5, the decorations of 1.6 and 1.7, the tally of 1.8, the creatures, the trophies
  // and the lectern of 1.9, the eleven seasons' sets of 1.10 and the seven home upgrades of 1.11 with
  // the tavern. The line it must stay under is nine tenths of the limit
  assert.ok(Buffer.byteLength(SHIPPED) < 1024 * 1024 * 0.9, Buffer.byteLength(SHIPPED) + ' bytes');
  // a deployed page refuses it unsigned
  assert.deepEqual([PK.read(TEXT).ok, PK.read(TEXT).step, PK.read(TEXT).reason], [false, 'signature', MISSING]);
});

test('the pack as it ships: signed, a deployed page draws its scenes from it; unsigned, from code', () => {
  const s = sandbox(), st = s.W.start([SHIPPED], false);
  if (Object.prototype.hasOwnProperty.call(JSON.parse(SHIPPED), 'sig')) {
    assert.deepEqual(plain(st.pack), { id: 'kw.medieval', version: '0.19.0', signed: true }, st.note);
    assert.deepEqual(plain(st.scenes), { battlement: 'pack', camp: 'pack', yard: 'pack', cellar: 'pack', smithy: 'pack', house: 'pack', court: 'pack', tavern: 'pack' });
  } else {
    assert.deepEqual([st.source, st.refused.step], ['code', 'signature']);
  }
});

test('the page loads the compiler after the pack library and the medieval carrier after the base pack\'s, and starts the scenes after the knight', () => {
  const list = [...INDEX.matchAll(/<script src="([^"?]+)"><\/script>/g)].map(m => m[1]);
  const at = f => list.indexOf(f);
  assert.ok(at('js/pack.js') >= 0 && at('js/world.js') > at('js/pack.js') && at('js/world.js') < at('js/main.js'));
  assert.ok(at('js/scenes/cellar.js') < at('js/world.js'), 'the code scenes are in place before the compiler can replace them');
  assert.equal(at('packs/medieval.pack.js'), at('packs/base.pack.js') + 1);
  const main = fs.readFileSync(path.join(WEB, 'js/main.js'), 'utf8');
  assert.ok(main.indexOf('KW.world.start(KW.packText, ownVersion === \'dev\')') > main.indexOf('KW.knight.start(KW.packText'));
  const s = sandbox();
  assert.ok(s.KW.packText.includes(SHIPPED), 'the carrier pushes the pack file\'s text');
});

// ---- Where the scenes are drawn from ------------------------------------------------------------------

/* The scenes kw.medieval gives, in the pack's order. */
const GIVEN = ['battlement', 'camp', 'yard', 'cellar', 'smithy', 'house', 'court'];

test('a dev page draws every scene, the court among them, from kw.medieval unsigned, under their short names and their long ones, and says so', () => {
  const s = sandbox(), before = Object.keys(s.KW.scenes);
  const st = s.W.start([TEXT], true);
  assert.equal(s.W.status, st);
  assert.deepEqual(plain(st), { source: 'pack', pack: { id: 'kw.medieval', version: '0.19.0', signed: false }, refused: null,
    scenes: { battlement: 'pack', camp: 'pack', yard: 'pack', cellar: 'pack', smithy: 'pack', house: 'pack', court: 'pack', tavern: 'pack' }, faults: [],
    note: 'knightwatcher: the scenes battlement, camp, yard, cellar, smithy, house, court and tavern are drawn from the pack kw.medieval 0.19.0, unsigned' });
  assert.deepEqual(s.lines, [['info', st.note]]);
  for (const n of GIVEN) {
    const sc = s.KW.scenes[n];
    assert.notEqual(sc, s.code[n], n);
    assert.equal(s.KW.scenes['kw.medieval/' + n], sc, n);
  }
  // the long names are not listed, so the engine and the settings see the same seven scenes; nor is the
  // tavern, a scene that is bought (format 1.11), which the engine plays by its name once it is open
  assert.deepEqual(Object.keys(s.KW.scenes), before);
  assert.deepEqual(before.filter(n => !GIVEN.includes(n)), []);
  assert.equal(s.KW.scenes.tavern, s.KW.scenes['kw.medieval/tavern']);
  assert.equal(typeof s.KW.scenes.tavern.draw, 'function');
});

test('a deployed page refuses kw.medieval unsigned and draws its scenes from code, with one line', () => {
  const s = sandbox(), st = s.W.start([TEXT], false);
  assert.deepEqual(plain(st), { source: 'code', pack: null, refused: { id: 'kw.medieval', step: 'signature', reason: MISSING }, scenes: {}, faults: [],
    note: CODE + 'the pack kw.medieval was refused at the signature step' });
  assert.deepEqual(s.lines, [['warn', st.note]]);
  for (const n of GIVEN) {
    assert.equal(s.KW.scenes[n], s.code[n], n);
    assert.equal(s.KW.scenes['kw.medieval/' + n], undefined, n);
  }
});

test('a deployed page draws every scene from kw.medieval once it is signed with a key it knows', () => {
  const s = sandbox(), st = s.W.start([signedText(TEXT)], false, { keys: keysIn(s) });
  assert.equal(st.source, 'pack', st.note);
  assert.deepEqual(plain(st.pack), { id: 'kw.medieval', version: '0.19.0', signed: true });
  assert.equal(st.note, 'knightwatcher: the scenes battlement, camp, yard, cellar, smithy, house, court and tavern are drawn from the pack kw.medieval 0.19.0, signed');
  for (const n of GIVEN) assert.notEqual(s.KW.scenes[n], s.code[n], n);
  // a signature that does not verify is refused, as for any pack
  const bad = s.W.start([signedText(TEXT).replace('"Cellar"', '"Cellars"')], false, { keys: keysIn(s) });
  assert.deepEqual([bad.source, bad.refused.step], ['code', 'signature']);
  for (const n of GIVEN) assert.equal(s.KW.scenes[n], s.code[n], n);
});

test('a compile that throws leaves that scene the code scene, with the reason in the status and the console, and the others from the pack', () => {
  const s = sandbox(), lib = s.KW.pack, real = lib.read(TEXT, { allowUnsigned: true });
  assert.equal(real.ok, true);
  // a read that gives a scene the compiler cannot take: here a shape of a kind it has never heard of
  const broken = JSON.parse(JSON.stringify(real.data));
  broken.scenes.cellar.still[0].shapes[3].k = 'zz';
  s.KW.pack = Object.assign({}, lib, { read: () => Object.assign({}, real, { data: broken }) });
  const st = s.W.start([TEXT], true);
  assert.equal(st.source, 'pack', 'the other scenes are still drawn from the pack');
  assert.deepEqual(plain(st.pack), { id: 'kw.medieval', version: '0.19.0', signed: false });
  assert.deepEqual(plain(st.scenes), { battlement: 'pack', camp: 'pack', yard: 'pack', cellar: 'code', smithy: 'pack', house: 'pack', court: 'pack', tavern: 'pack' });
  assert.deepEqual(plain(st.faults), [{ scene: 'cellar', reason: 'scenes.cellar.still[0].shapes[3].k: the shape kind "zz" is not built in this engine yet' }]);
  assert.deepEqual(s.lines, [['warn', 'knightwatcher: the scene cellar is drawn from code: it could not be compiled: ' + st.faults[0].reason],
    ['info', 'knightwatcher: the scenes battlement, camp, yard, smithy, house, court and tavern are drawn from the pack kw.medieval 0.19.0, unsigned']]);
  assert.equal(s.KW.scenes.cellar, s.code.cellar);
  assert.equal(s.KW.scenes['kw.medieval/cellar'], undefined);
  assert.notEqual(s.KW.scenes.camp, s.code.camp);
  // with every scene failing, none is drawn from the pack: the fourth shape of its first still layer
  // that has one, the yard's first holding its sky alone; the tavern, which has no code copy, is left out
  for (const n of GIVEN.concat('tavern')) broken.scenes[n].still.find(l => l.shapes.length > 3).shapes[3].k = 'zz';
  s.lines.length = 0;
  const all = s.W.start([TEXT], true);
  assert.deepEqual([all.source, plain(all.scenes), all.faults.length], ['code', { battlement: 'code', camp: 'code', yard: 'code', cellar: 'code', smithy: 'code', house: 'code', court: 'code', tavern: 'code' }, 8]);
  assert.deepEqual(s.lines.map(l => l[0]), ['warn', 'warn', 'warn', 'warn', 'warn', 'warn', 'warn', 'warn']);
  assert.match(s.lines[7][1], /^knightwatcher: the scene tavern is left out: it could not be compiled: /);
  for (const n of GIVEN) assert.equal(s.KW.scenes[n], s.code[n], n);
  // the same from a pack the library reads clean, naming a part of format 1.1 this engine does
  // not build yet (a dithered patch); this one changes when that part is built
  s.KW.pack = lib; s.lines.length = 0;
  const dith = edited(p => { p.scenes.cellar.still[0].shapes.push({ k: 'dith', p: [0, 0], w: 8, h: 8, colour: '#000000' }); });
  assert.equal(lib.read(dith, { allowUnsigned: true }).ok, true);
  const d = s.W.start([dith], true);
  assert.deepEqual(plain(d.scenes), { battlement: 'pack', camp: 'pack', yard: 'pack', cellar: 'code', smithy: 'pack', house: 'pack', court: 'pack', tavern: 'pack' });
  assert.match(d.faults[0].reason, /^scenes\.cellar\.still\[0\]\.shapes\[\d+\]\.k: the shape kind "dith" is not built in this engine yet$/);
  assert.equal(s.KW.scenes.cellar, s.code.cellar);
});

test('a read that throws, no kw.medieval among the texts, or no pack library: the scenes are drawn from code', () => {
  const s = sandbox(), lib = s.KW.pack;
  s.KW.pack = Object.assign({}, lib, { read: () => { throw new Error('boom'); } });
  let st = s.W.start([TEXT], true);
  assert.deepEqual(plain(st.refused), { id: 'kw.medieval', step: 'size', reason: 'the pack could not be read: boom' });
  assert.equal(st.note, CODE + 'the pack kw.medieval was refused at the size step');
  s.KW.pack = lib;
  st = s.W.start([s.KW.packText[0], 'not json'], true);
  assert.deepEqual([st.source, st.refused, st.note], ['code', null, CODE + 'no pack kw.medieval is loaded']);
  s.KW.pack = undefined;
  st = s.W.start([TEXT], true);
  assert.deepEqual([st.source, st.note], ['code', CODE + 'the pack library is not loaded']);
  for (const n of GIVEN) assert.equal(s.KW.scenes[n], s.code[n], n);
});

test('starting again puts the code scenes back first, and of two copies of kw.medieval the higher version is drawn', () => {
  const s = sandbox();
  s.W.start([TEXT], true);
  for (const n of GIVEN) assert.notEqual(s.KW.scenes[n], s.code[n], n);
  s.W.start([TEXT], false);
  for (const n of GIVEN) {
    assert.equal(s.KW.scenes[n], s.code[n], n);
    assert.equal(s.KW.scenes['kw.medieval/' + n], undefined, n);
  }
  const newer = edited(p => { p.version = '0.20.0'; });
  const st = s.W.start([TEXT, newer], true);
  assert.equal(st.pack.version, '0.20.0');
});

// ---- What the compiler builds ------------------------------------------------------------------------

/* The scene id (the cellar when left out) of the pack's text, compiled in a sandbox, with the view
   of a wide screen. */
function compiled(text, id) {
  const s = sandbox(), r = s.KW.pack.read(text, { allowUnsigned: true });
  assert.equal(r.ok, true, r.reason);
  Object.assign(s.KW.view, { HL: -236, HR: 1196, HT: -2 });
  return { s, sc: s.W.compile(r, id || 'cellar') };
}
const frameOf = over => Object.assign({ w: { id: 'idle' }, tv: false, inBed: false, helmOff: false, strike: false }, over);

test('a still layer\'s when chooses whether it is painted, and the backdrop\'s key follows every predicate the still layers read', () => {
  const text = edited(p => {
    const sc = p.scenes.cellar;
    sc.still.push({ when: ['helmOff', '!cond:disk_full'], shapes: [{ k: 'rect', p: [1, 2], w: 3, h: 4, fill: '#123456' }] });
    sc.still.push({ when: ['night'], shapes: [{ k: 'rect', p: [5, 6], w: 7, h: 8, fill: '#654321' }] });
    sc.still.push({ when: ['day'], shapes: [{ k: 'rect', p: [9, 9], w: 9, h: 9, fill: '#abcdef' }] });
  });
  const { s, sc } = compiled(text);
  const painted = f => { s.log.length = 0; sc.paint(frameOf(f)); return s.log.join('\n'); };
  assert.ok(painted({ helmOff: true }).includes('s #123456\nr 1 2 3 4'));
  assert.ok(!painted({ helmOff: true, w: { id: 'disk_full' } }).includes('#123456'));
  assert.ok(!painted({ helmOff: false }).includes('#123456'));
  // night always holds and day never does, in 1.1
  assert.ok(painted({}).includes('s #654321\nr 5 6 7 8') && !painted({}).includes('#abcdef'));
  // one place for each of helmOff, !cond:disk_full, night and day, in the order first named
  const keys = ['helmOff', 'idle', 'disk_full'].map(x => sc.key(frameOf(x === 'helmOff' ? { helmOff: true } : { w: { id: x } })));
  assert.deepEqual(keys, ['1110', '0110', '0010']);
});

test('terms add up in the order they are written, a translucent colour is spelt as the scenes spell it, and a glow\'s alpha follows its wave', () => {
  const { s, sc } = compiled(TEXT);
  s.log.length = 0;
  sc.draw(1234, frameOf({}));
  const a = .09 + .025 * Math.sin(1234 / 150);
  // a glow is one smooth sprite, made for the level of alpha at or above its own in 64ths
  // (draw.js), and drawn at the alpha that brings that level down to its own
  const n = Math.max(1, Math.ceil(a * 64 - 1e-9));
  assert.deepEqual(s.log.slice(0, 2), ['imageSmoothingEnabled true', 'a ' + Math.min(1, a / (n / 64))]);
  assert.equal(s.log[s.log.length - 1], 'devices', 'the things mark draws the devices');
  s.log.length = 0;
  sc.paint(frameOf({}));
  assert.ok(s.log.includes('s rgba(0,0,0,.3)') && s.log.includes('s rgba(200,200,220,.18)') && s.log.includes('s rgba(30,15,5,.45)'));
  assert.ok(!s.log.some(l => /rgba\(.*,0\./.test(l)));
});

/* The battlement's layer of the rope's sparks, in a pack being edited. */
const sparks = p => p.scenes.battlement.moving[3];

test('what the compiler does not build yet it refuses by name, and the reason names the field', () => {
  const cases = [
    // keyframes: a clock in ms with show, dx, dy, wave and palette tracks, stepped, is built, and
    // nothing else of them yet
    ['a clock in seconds', p => { sparks(p).anim = { period: 0.45, loop: true, tracks: [{ g: 'sparks', ch: 'show', keys: [[0, 1], [0.333, 0]] }] }; }, 'scenes.battlement.moving[3].anim: a clock in seconds is not built in this engine yet', 'battlement'],
    ['an ease but step', p => { sparks(p).anim.tracks[0] = { g: 'sparks', ch: 'dy', ease: 'linear', keys: [[0, 0], [150, -2]] }; }, 'scenes.battlement.moving[3].anim.tracks[0].ease: the ease "linear" is not built in this engine yet', 'battlement'],
    ['a channel but show, dx and dy', p => { sparks(p).anim.tracks[0] = { g: 'sparks', ch: 'alpha', ease: 'step', keys: [[0, 1], [150, 0.5]] }; }, 'scenes.battlement.moving[3].anim.tracks[0].ch: the channel "alpha" is not built in this engine yet', 'battlement'],
    ['"only" on a shape', p => { p.scenes.cellar.still[0].shapes[5].shapes[0].only = [31, 5]; }, 'scenes.cellar.still[0].shapes[5].shapes[0].only: "only" on a shape is not built in this engine yet'],
    ['a pole', p => { p.scenes.cellar.pole = [{ k: 'rect', p: [0, 0], w: 4, h: 8, fill: '#000000' }]; }, 'scenes.cellar.pole: the scene\'s pole is not built in this engine yet'],
    // a triggered effect runs on the clock of the scene's one act
    ['straw on the hammer\'s blow', p => { p.scenes.smithy.moving[3].shapes[0].piece = 'straw'; }, 'scenes.smithy.moving[3].shapes[0].piece: a burst of straw on the hammer\'s blow is not built in this engine yet', 'smithy'],
    ['a target and an anvil', p => { p.scenes.smithy.target = { group: 'fire', hitAt: 420, every: 5600 }; p.scenes.smithy.moving[0].groups = { fire: { pivot: [840, 410] } }; },
      'scenes.smithy: a scene with both a target and an anvil is not built in this engine yet', 'smithy'],
    // the flies and the crate follow the one flag outdoors, so a scene hosts both or neither
    ['the flies alone', p => { p.scenes.cellar.hosts = ['flies']; }, 'scenes.cellar.hosts: hosting the flies without the crate is not built in this engine yet'],
    ['the crate alone', p => { p.scenes.camp.hosts = ['crate', 'feast', 'foe']; }, 'scenes.camp.hosts: hosting the crate without the flies is not built in this engine yet', 'camp'],
  ];
  for (const [what, edit, reason, id] of cases) {
    const text = edited(edit), s = sandbox(), r = s.KW.pack.read(text, { allowUnsigned: true });
    assert.equal(r.ok, true, what + ': ' + r.reason);
    assert.throws(() => s.W.compile(r, id || 'cellar'), e => e.message === reason, what);
  }
});

test('hosts and the foe: the camp, hosting the flies and the crate, is outdoors and gives the foe\'s zone; the cellar, hosting nothing, neither', () => {
  const camp = compiled(TEXT, 'camp').sc, cellar = compiled(TEXT).sc, code = sandbox().code;
  assert.equal(camp.outdoors, true);
  assert.deepEqual(plain(camp.foeZone), plain(code.camp.foeZone));
  assert.deepEqual(plain(camp.foeZone), { side: -1, spans: [[324, 470]] });
  assert.ok(Object.isFrozen(camp.foeZone) && Object.isFrozen(camp.foeZone.spans[0]));
  assert.equal(camp.wallAt, undefined, 'with no wall the goblin digs out of the ground');
  // where the crate lands, as the code's camp gives it, frozen
  assert.deepEqual(plain(camp.crate), plain(code.camp.crate));
  assert.deepEqual(plain(camp.crate), { span: [298, 436] });
  assert.ok(Object.isFrozen(camp.crate) && Object.isFrozen(camp.crate.span));
  for (const k of ['outdoors', 'foeZone', 'wallAt', 'crate']) assert.equal(k in cellar, false, k);
  // the feast and the foe are played where the engine's lists say, so hosting them alone changes
  // nothing the compiled scene gives
  const feast = compiled(edited(p => { p.scenes.cellar.hosts = ['feast']; })).sc;
  assert.equal('outdoors' in feast, false);
  // the camp's moving layer draws the fire, the embers, the devices and the fireflies, in that order
  const { s, sc } = compiled(TEXT, 'camp');
  s.log.length = 0;
  sc.draw(0, frameOf({}));
  const at = s.log.indexOf('devices');
  assert.ok(at > 0 && at < s.log.length - 1, 'the fireflies are drawn after the devices');
});

test('a foe\'s wall gives the code scene\'s wallAt, x by x, and a foe zone with no wall gives none', () => {
  const bat = compiled(TEXT, 'battlement').sc, code = sandbox().code.battlement;
  assert.equal(typeof bat.wallAt, 'function');
  assert.deepEqual(plain(bat.foeZone), plain(code.foeZone));
  for (let x = -1200; x <= 2400; x++) assert.equal(bat.wallAt(x), code.wallAt(x), 'x ' + x);
  for (const x of [-0.5, 9.75, 10, 89.999, 90, 1e6 + 0.25]) assert.equal(bat.wallAt(x), code.wallAt(x), 'x ' + x);
  // the same rule with other numbers: high where x + offset falls in the first width of each period
  const other = compiled(edited(p => { p.scenes.camp.foe.wall = { period: 100, offset: -30, high: [40, 400], low: 450 }; }), 'camp').sc;
  assert.deepEqual([0, 29, 30, 69, 70, 129, 130, -1, -61, -71].map(other.wallAt), [450, 450, 400, 400, 450, 450, 400, 450, 400, 450]);
});

test('a layer\'s keyframes: a show track on a clock in ms hides its group\'s shapes as the code\'s blink does, and the layer\'s when still holds first', () => {
  const { s, sc } = compiled(TEXT, 'battlement');
  const drawn = (t, id) => { s.log.length = 0; sc.draw(t, frameOf({ w: { id } })); return s.log.includes('r 740 290 4 4'); };
  for (let t = 0; t <= 4000; t += 25) assert.equal(drawn(t, 'wan_down'), Math.floor(t / 150) % 3 === 0, 't ' + t);
  for (const t of [0, 149, 149.5, 150, 449, 450, 599, 600, 2300, 1e7]) assert.equal(drawn(t, 'wan_down'), Math.floor(t / 150) % 3 === 0, 't ' + t);
  assert.equal(drawn(0, 'idle'), false, 'no sparks without the cut rope');
  // all three sparks, white the last
  s.log.length = 0; sc.draw(0, frameOf({ w: { id: 'wan_down' } }));
  assert.deepEqual(s.log.slice(-6), ['s #fff3a0', 'r 740 290 4 4', 's #fff3a0', 'r 760 300 3 3', 's #ffffff', 'r 748 306 3 3']);
  // a clock that starts at a phase, and one that plays once and holds its last key
  const shifted = compiled(edited(p => { sparks(p).anim.phase = 0.5; }), 'battlement'), once = compiled(edited(p => { sparks(p).anim.loop = false; }), 'battlement');
  const shows = (c, t) => { c.s.log.length = 0; c.sc.draw(t, frameOf({ w: { id: 'wan_down' } })); return c.s.log.includes('r 740 290 4 4'); };
  assert.deepEqual([0, 224, 225, 374, 375].map(t => shows(shifted, t)), [false, false, true, true, false]);
  assert.deepEqual([0, 149, 150, 450, 5000].map(t => shows(once, t)), [true, true, false, false, false]);
});

test('the compiled cellar and camp give paint, draw and key, and neither over nor act, having no over layers and no acts', () => {
  const { sc } = compiled(TEXT);
  for (const k of ['paint', 'draw', 'key']) assert.equal(typeof sc[k], 'function', k);
  assert.equal(sc.over, undefined, 'no over layers, so no over');
  assert.equal(sc.act, undefined);
  assert.deepEqual(plain(sc.places), plain(sandbox().code.cellar.places));
  const camp = compiled(TEXT, 'camp').sc;
  for (const k of ['paint', 'draw', 'key']) assert.equal(typeof camp[k], 'function', 'camp ' + k);
  assert.equal(camp.over, undefined); assert.equal(camp.act, undefined);
  assert.equal(camp.key(frameOf({})), '0', 'the camp\'s still layers wait on the pavilion alone, so with nothing owned its backdrop has one key');
  assert.equal(compiled(edited(p => { off11(p); }), 'camp').sc.key(frameOf({})), '', 'without the pavilion the camp\'s still layer waits on nothing, and its key is empty');
  // the battlement's rope is painted while the WAN is down, so its key has one place for it
  const bat = compiled(TEXT, 'battlement'), painted = id => { bat.s.log.length = 0; bat.sc.paint(frameOf({ w: { id } })); return bat.s.log.length; };
  // and the keep's windows, lit unless it is day and dark by day: '!day', 'day', then the banner's pole,
  // not owned, then the rope
  assert.deepEqual(['idle', 'wan_down', 'attack'].map(id => bat.sc.key(frameOf({ w: { id } }))), ['1000', '1001', '1000']);
  assert.equal(bat.sc.key(frameOf({ w: { id: 'idle' }, phase: 'day' })), '0100');
  assert.ok(painted('wan_down') > painted('idle'));
});

// ---- The yard's pieces: clips, picks, the target's act --------------------------------------------

/* The camp of the pack's text given a target and a training round, and a moving layer of the target's
   group: a rect in the group, the lean of a post (713 + targetDx * 0.8) and the straw the target sheds. */
const trained = extra => edited(p => {
  const sc = p.scenes.camp;
  sc.rounds[0].act = 'train';
  sc.target = { group: 'dummy', hitAt: 420, every: 5600 };
  sc.moving.push({ groups: { dummy: { pivot: [713, 400] } }, shapes: [
    { k: 'rect', g: 'dummy', p: [700, 340], w: 26, h: 2, fill: '#123456' },
    { k: 'strip', p0: [713, 450], p1: [{ c: 713, targetDx: 0.8 }, 330], hw0: 4, hw1: 4, fill: '#654321' },
    { k: 'fx', fx: 'burst', p: [670, 380], n: 5, piece: 'straw', of: ['#f0d27a', '#d8b45a'] }] });
  if (extra) extra(sc, p);
});

test('the pack library reads targetDx, the target\'s, with three decimals on its coefficient, only in a moving or over layer of a scene with a target', () => {
  assert.equal(PK.read(trained(), { allowUnsigned: true }).ok, true, PK.read(trained(), { allowUnsigned: true }).reason);
  const no = (text, step, reason) => { const r = PK.read(text, { allowUnsigned: true }); assert.deepEqual([r.ok, r.step, r.reason], [false, step, reason]); };
  no(trained(sc => { delete sc.target; sc.rounds[0].act = 'sniff'; sc.moving[2].shapes = sc.moving[2].shapes.slice(1, 2); delete sc.moving[2].groups; }),
    'references', 'pack.scenes.camp.moving[2].shapes[0].p1[0].targetDx: is the target\'s dx, and needs the scene\'s target');
  no(trained(sc => { sc.still[0].shapes.push({ k: 'rect', p: [{ c: 1, targetDx: 1 }, 1], w: 1, h: 1, fill: '#000000' }); }),
    'references', 'pack.scenes.camp.still[0].shapes[56].p[0].targetDx: cannot be used in a still layer');
  no(trained(sc => { sc.moving[2].shapes[1].p1[0].targetDx = 9; }), 'fields', 'pack.scenes.camp.moving[2].shapes[1].p1[0].targetDx: must be a number from -8 to 8');
  // the costs bound the lean over targetDx's range, ACT_RANGE
  assert.deepEqual(plain(PK.ACT_RANGE), { targetDx: [-15, 15], spot: [150, 810], pump: [0, 1] });
});

test('the target\'s act trains as yard.js does: a blow 420 ms into the round, the group moved by the wobble, the post leaning by 0.8 of it, and the straw from the blow', () => {
  const { s, sc } = compiled(trained(), 'camp');
  assert.equal(typeof sc.act, 'function');
  const swings = [];
  s.KW.knight.swing = (o, q, dir) => swings.push([q, dir]);
  const frame = (t, id) => frameOf({ w: { id: id || 'idle', lv: id === 'cpu_hot' ? 2 : 0 }, o: {}, here: { act: 'train', el: t } });
  const drawn = t => { s.log.length = 0; sc.draw(t, frame(t)); return s.log; };
  // before any blow: the group where it was drawn, the post upright, no straw
  assert.ok(drawn(0).includes('r 700 340 26 2'));
  // a swing while the round is under 900 ms in; the blow counts once it is past 420
  for (const t of [0, 300, 420, 430, 1000]) sc.act(t, frame(t));
  assert.deepEqual(swings, [[0, 1], [300 / 900, 1], [420 / 900, 1], [430 / 900, 1]]);
  // struck at 430: at 530 the wobble is Math.round(Math.sin(100 / 60) * 15 * (1 - 100 / 900))
  const w = Math.round(Math.sin(100 / 60) * 15 * (1 - 100 / 900)), log = drawn(530);
  assert.ok(w !== 0 && log.includes(`r ${700 + w} 340 26 2`), 'the group moves by the wobble');
  assert.ok(log.some(l => l === 's #f0d27a') && log.some(l => l === 's #d8b45a'), 'the straw flies');
  assert.ok(!drawn(1500).some(l => l === 's #f0d27a'), 'and is gone after 500 ms');
  assert.ok(drawn(1500).includes('r 700 340 26 2'), 'the wobble dies away by 900 ms');
  // while the CPU runs hot: a swing every second, the eyes half shut, bobbing
  const o = {}; sc.act(2210, { w: { id: 'cpu_hot', lv: 2 }, o, here: null });
  assert.deepEqual([swings[swings.length - 1], o.eyes, o.bob], [[210 / 1000, 1], 'half', 1]);
});

test('an ell\'s clip keeps the rows between its ys, and a tile\'s pick takes a colour at each x by the tile\'s hash', () => {
  const text = edited(p => {
    p.scenes.cellar.still[0].shapes.push({ k: 'ell', p: [100, 100], rx: 10, ry: 10, fill: '#abcdef', clip: [null, 100] });
    p.scenes.cellar.still[0].shapes.push({ k: 'tile', step: 23, phase: 0, from: 0, to: 230, pick: { pebble: { seed: 6, of: ['#2e2619', '#3a3020'] } },
      shapes: [{ k: 'rect', p: [{ x: 1 }, 50], w: 1, h: 1, fill: '@pick.pebble' }] });
  });
  const { s, sc } = compiled(text);
  s.log.length = 0; sc.paint(frameOf({}));
  const at = s.log.indexOf('s #abcdef'), rows = [];
  for (let i = at; i < s.log.length && /^(s #abcdef|r )/.test(s.log[i]); i++) if (s.log[i][0] === 'r') rows.push(+s.log[i].split(' ')[2]);
  assert.deepEqual([Math.min(...rows), Math.max(...rows)], [90, 100], 'the ellipse from 90 to its clip at 100');
  const hsh = s.KW.draw.hsh, picked = [];
  for (let i = 0; i < s.log.length; i++) { const m = /^r (\d+) 50 1 1$/.exec(s.log[i]); if (m) picked.push([+m[1], s.log[i - 1].slice(2)]); }
  assert.deepEqual(picked, Array.from({ length: 10 }, (_, i) => [i * 23, ['#2e2619', '#3a3020'][hsh(i * 23, 6) % 2]]));
});

test('the yard\'s pieces refuse what they do not build by name', () => {
  const cases = [
    ['a burst without a target', p => { p.scenes.cellar.moving[0].shapes.push({ k: 'fx', fx: 'burst', p: [1, 1], piece: 'straw' }); }, 'cellar', /^scenes\.cellar\.moving\[0\]\.shapes\[3\]\.fx: the triggered effect "burst" in a scene without a target or an anvil is not built in this engine yet$/],
    ['sparks on the target\'s hit', null, 'camp', /^scenes\.camp\.moving\[2\]\.shapes\[2\]\.piece: a burst of sparks on the target's hit is not built in this engine yet$/, sc => { sc.moving[2].shapes[2].piece = 'spark'; }],
    ['"g" on an effect', null, 'camp', /^scenes\.camp\.moving\[2\]\.shapes\[2\]\.g: "g" on an effect is not built in this engine yet$/, sc => { sc.moving[2].shapes[2].g = 'dummy'; }],
    ['a pick in a band list', p => { const t = p.scenes.cellar.still[0].shapes[5]; t.pick = { wood: { seed: 1, of: ['#000000', '#111111'] } }; t.shapes[0].fill = [[0.5, '@pick.wood'], [1, '#222222']]; }, 'cellar', /^scenes\.cellar\.still\[0\]\.shapes\[5\]\.shapes\[0\]\.fill\[0\]\[1\]: a pick inside a band list is not built in this engine yet$/],
  ];
  for (const [what, edit, id, reason, camp] of cases) {
    const text = camp ? trained(camp) : edited(edit), s = sandbox(), r = s.KW.pack.read(text, { allowUnsigned: true });
    assert.equal(r.ok, true, what + ': ' + r.reason);
    assert.throws(() => s.W.compile(r, id), e => reason.test(e.message), what);
  }
});

// ---- The smithy's pieces: rests, the rest mark, the anvil's act ---------------------------------------

/* The smithy compiled, with the knight's calls at rest written as lines: { s, sc, K, lines }. */
function smithy(text) {
  const c = compiled(text || TEXT, 'smithy'), K = c.s.KW.knight;
  K.rest.draw = (...a) => c.s.log.push(['rest.draw', ...a].join(' '));
  return Object.assign(c, { K });
}
const at440 = (t, over) => frameOf(Object.assign({ kx: 440, o: {} }, over));

test('rests compile to the code scenes\' form: "flat" and "upright" as angles, a number as it is, and "from": "spot" kept out of the interface', () => {
  const { sc } = smithy(), code = sandbox().code.smithy;
  assert.deepEqual(plain(sc.rests), plain(code.rests));
  assert.equal(sc.rests.anvil.a, Math.PI / 2);
  const other = smithy(edited(p => { Object.assign(p.scenes.smithy.rests, { up: { x: 10, y: 20, a: 'upright' }, slant: { x: 30, y: 40, a: 0.7 } }); })).sc;
  assert.deepEqual([other.rests.up.a, other.rests.slant.a], [0, 0.7]);
  // a scene with no rests gives none; from format 1.4 a scene with an anvil gives the stops of its
  // patrol, as the code scene does
  assert.equal('rests' in compiled(TEXT).sc, false);
  assert.deepEqual(plain(sc.rounds), plain(code.rounds));
  assert.deepEqual(plain(code.rounds), [{ x: 88, act: 'look', dur: 12 }, { x: 130, act: 'quench', dur: 15 }]);
});

test('the rest mark paints the gear at rest into the backdrop, counted from the spot where its rest says so, and the key follows the gear and the spot', () => {
  const { s, sc, K } = smithy();
  const painted = kx => { s.log.length = 0; sc.paint(frameOf({ kx })); return s.log.filter(l => l.startsWith('rest.draw')); };
  assert.deepEqual(painted(440), ['rest.draw off 145 312', 'rest.draw main 490 425 ' + Math.PI / 2]);
  assert.deepEqual(painted(300), ['rest.draw off 145 312', 'rest.draw main 350 425 ' + Math.PI / 2]);
  // the key: the copper hood's predicate, not owned, then the spot, then the shield's and the weapon's names
  assert.equal(sc.key(frameOf({ kx: 440 })), '0|440|code|code');
  assert.equal(sc.key(frameOf({ kx: 299.6 })), '0|300|code|code');
  K.rest.key = slot => (slot === 'main' ? 'kw.base/main.arming' : '');
  assert.equal(sc.key(frameOf({ kx: 440 })), '0|440||kw.base/main.arming');
  // a scene without gear in its still layers keys as before, by its predicates alone: the pavilion's
  assert.equal(compiled(TEXT, 'camp').sc.key(frameOf({ kx: 440 })), '0');
});

test('a rest mark in a moving layer draws the gear each frame, at a place or on a frame, and its layer\'s when still holds first', () => {
  const text = edited(p => {
    const sc = p.scenes.cellar;
    sc.rests = { stool: { kind: 'surface', x: 460, y: 476, w: 76, h: 80 }, pegs: { x: 618, y: 228, a: 'flat' } };
    sc.moving.push({ when: ['helmOff'], shapes: [{ k: 'rest', slot: 'helmet', at: 'stool' }, { k: 'rest', slot: 'main', at: 'pegs' }] });
  });
  const { s, sc } = compiled(text), lines = [];
  s.KW.knight.rest.draw = (...a) => lines.push(a.join(' '));
  sc.draw(0, frameOf({ helmOff: false }));
  assert.deepEqual(lines, []);
  sc.draw(0, frameOf({ helmOff: true }));
  assert.deepEqual(lines, ['helmet 460 476', 'main 618 228 ' + Math.PI / 2]);
  // drawn each frame, so the backdrop's key does not follow it
  assert.equal(sc.key(frameOf({ helmOff: true })), '');
});

test('the anvil\'s act hammers as smithy.js does, the sparks fly only while it strikes, and the hot tip lies on the blade while updating', () => {
  const { s, sc, K } = smithy(), code = sandbox().code.smithy, up = { w: { id: 'updating' } };
  assert.equal(typeof sc.act, 'function');
  for (let t = 0; t <= 9100; t += 10) {
    const a = at440(t, up), b = at440(t, up);
    sc.act(t, a); code.act(t, b);
    assert.deepEqual([plain(a.o), a.strike], [plain(b.o), b.strike], 't ' + t);
  }
  const drawn = (t, over) => { const f = at440(t, Object.assign({}, up, over)); sc.act(t, f); s.log.length = 0; sc.draw(t, f); return s.log; };
  // struck for the first tenth of each 1 400 ms blow: the sparks' glow, 44 across, where the
  // hammer's face meets the greatsword's top edge, at the spot plus 148 and at 412
  const glowAt = (log, x, y) => { const R = 44 * 1.03; return log.some(l => l.startsWith(`drawImage [object Object] ${x - R} ${y - R} ${R * 2} ${R * 2}`)); };
  assert.ok(glowAt(drawn(0), 588, 412) && glowAt(drawn(2804), 588, 412), 'the sparks\' glow at the spot plus 148');
  assert.ok(!glowAt(drawn(300), 588, 412) && !glowAt(drawn(1000), 588, 412), 'no sparks while the hammer rises and falls');
  assert.ok(glowAt(drawn(0, { kx: 300 }), 448, 412), 'the sparks follow the spot');
  // the hot tip: its bands start 73, 57 and 43 short of the greatsword's point, 263 along the blade from 490
  const tip = drawn(300);
  for (const [x0, c] of [[73, '#8f231d'], [57, '#cc352c'], [43, '#ff5a1e']]) assert.ok(tip.includes('s ' + c) && tip.some(l => l.startsWith(`r ${490 + 263 - x0} 410 `)), c);
  // none while all is quiet, nor running hot, when the hammer does not work the blade
  for (const id of ['idle', 'cpu_hot']) { const f = at440(300, { w: { id } }); sc.act(300, f); s.log.length = 0; sc.draw(300, f); assert.ok(!s.log.includes('s #8f231d'), id); }
  K.rest.reach = () => null;
  const none = drawn(300);
  assert.ok(!none.includes('s #8f231d') && !none.includes('s #7a2a1d'), 'no hot tip for a weapon without a blade');
  assert.equal(none[none.length - 1], 'devices');
});

test('the bellows\' act pumps as smithy.js does while the CPU runs hot, and gives its layers pump; the quench walks as smithy.js does while all is quiet', () => {
  const { s, sc } = smithy(), code = sandbox().code.smithy;
  // all quiet, at the patrol's quench stop, arrived at time 0
  const stop = t => ({ act: 'quench', el: t });
  for (const [id, until] of [['cpu_hot', 1900], ['idle', 14400]]) for (let t = 0; t <= until; t += 10) {
    const a = at440(t, { w: { id }, dx: 0, here: id === 'idle' ? stop(t) : null }), b = at440(t, { w: { id }, dx: 0, here: id === 'idle' ? stop(t) : null });
    sc.act(t, a); code.act(t, b);
    assert.deepEqual([plain(a.o), a.dx], [plain(b.o), b.dx], `${id} t ${t}`);
  }
  // running hot the knight stands at the bellows, 612, whatever its spot
  const hot = at440(239, { w: { id: 'cpu_hot' }, dx: 0 }); sc.act(239, hot);
  assert.equal(440 + hot.dx, 612);
  assert.equal(hot.o.tool.kind, 'lever');
  // all is quiet: at the forge at 600, at the barrel at 6600, walking back at 11500
  for (const [t, x, walk] of [[600, 650, false], [6600, 228, false], [11500, 350, true]]) {
    const f = at440(t, { dx: 0, here: stop(t) }); sc.act(t, f);
    assert.deepEqual([440 + f.dx, f.o.walk], [x, walk], 't ' + t);
  }
  // the steam over the knight while the blank is in the water, and the rings on the water before
  // the devices
  const over = t => { const f = at440(t, { here: stop(t) }); sc.act(t, f); s.log.length = 0; sc.over(t, f); return s.log.slice(); };
  assert.ok(over(5950).includes('s #e9eef8'), 'the steam at 5 950');
  assert.deepEqual(over(3000), [], 'no steam while the blank is carried');
  const f = at440(6000, { here: stop(6000) }); sc.act(6000, f); s.log.length = 0; sc.draw(6000, f);
  // away from the stop, and past the loop's end at it, no quench
  for (const h of [null, { act: 'look', el: 600 }, stop(14400)]) { const g = at440(600, { dx: 0, here: h }); sc.act(600, g); assert.equal(g.o.tool, undefined, JSON.stringify(h)); }
  assert.ok(s.log.indexOf('s #cfe6ff') >= 0 && s.log.indexOf('s #cfe6ff') < s.log.indexOf('devices'), 'the rings before the devices');
});

test('the pack library reads spot, the watcher\'s x at the anvil, only in a moving or over layer of a scene with an anvil', () => {
  const no = (text, step, reason) => { const r = PK.read(text, { allowUnsigned: true }); assert.deepEqual([r.ok, r.step, r.reason], [false, step, reason]); };
  no(edited(p => { p.scenes.camp.moving[0].shapes.push({ k: 'rect', p: [{ spot: 1, c: 10 }, 400], w: 2, h: 2, fill: '#000000' }); }),
    'references', 'pack.scenes.camp.moving[0].shapes[' + JSON.parse(TEXT).pack.scenes.camp.moving[0].shapes.length + '].p[0].spot: is the watcher\'s x at the anvil, and needs the scene\'s anvil');
  no(edited(p => { p.scenes.smithy.still[0].shapes.push({ k: 'rect', p: [{ spot: 1 }, 400], w: 2, h: 2, fill: '#000000' }); }),
    'references', 'pack.scenes.smithy.still[0].shapes[' + JSON.parse(TEXT).pack.scenes.smithy.still[0].shapes.length + '].p[0].spot: cannot be used in a still layer');
  // the sparks' point is costed and bounded over the spot's range
  const far = edited(p => { p.scenes.smithy.moving[3].shapes[0].p[0] = { spot: 2, c: 600 }; });
  const r = PK.read(far, { allowUnsigned: true });
  assert.deepEqual([r.ok, r.step], [false, 'rules']);
  assert.match(r.reason, /^pack\.scenes\.smithy\.moving\[3\]\.shapes\[0\]\.p\[0\]: the offset reaches 2220 at its greatest, above 2048$/);
});

test('format 1.3: a scene\'s bellows and quench, and pump, read in 1.3 alone, pump only in a moving or over layer of a scene with bellows', () => {
  const no = (text, step, reason) => { const r = PK.read(text, { allowUnsigned: true }); assert.deepEqual([r.ok, r.step, r.reason], [false, step, reason]); };
  const sm = JSON.parse(TEXT).pack.scenes.smithy;
  assert.deepEqual(plain(sm.bellows), { stand: 612, handle: [682, 414], travel: 30, div: 100 });
  assert.deepEqual(plain(sm.quench), { water: [172, 452], stand: [650, 228] });
  assert.equal(PK.read(TEXT, { allowUnsigned: true }).ok, true);
  // refused by name in 1.2 and 1.1, each part on its own
  // (with the parts of 1.4 taken off, which a pack of 1.2 or 1.1 refuses first)
  const before14 = (p, f) => { before15(p); p.format = f; for (const n of Object.keys(p.scenes)) delete p.scenes[n].tv; };
  for (const f of [[1, 2], [1, 1]]) {
    no(edited(p => { before14(p, f); delete p.scenes.smithy.quench; }), 'fields', 'pack.scenes.smithy.bellows: is not a field here');
    no(edited(p => { before14(p, f); delete p.scenes.smithy.bellows; }), 'fields', 'pack.scenes.smithy.quench: is not a field here');
  }
  // pump leans on the bellows: refused in a scene without them, and in a still layer
  no(edited(p => { p.scenes.camp.moving[0].shapes.push({ k: 'rect', p: [10, { c: 400, pump: 30 }], w: 2, h: 2, fill: '#000000' }); }),
    'references', 'pack.scenes.camp.moving[0].shapes[' + JSON.parse(TEXT).pack.scenes.camp.moving[0].shapes.length + '].p[1].pump: is how far the bellows are pressed, and needs the scene\'s bellows');
  no(edited(p => { p.scenes.smithy.still[0].shapes.push({ k: 'rect', p: [10, { c: 400, pump: 30 }], w: 2, h: 2, fill: '#000000' }); }),
    'references', 'pack.scenes.smithy.still[0].shapes[' + sm.still[0].shapes.length + '].p[1].pump: cannot be used in a still layer');
  // its coefficient is the travel of a point, a multiple of 1/8
  no(edited(p => { p.scenes.smithy.moving[2].shapes[0].p[1] = { c: 400, pump: 0.3 }; }), 'fields', 'pack.scenes.smithy.moving[2].shapes[0].p[1].pump: must be a multiple of 1/8 from -2048 to 2048');
  // the parts' fields
  no(edited(p => { p.scenes.smithy.bellows.div = 10; }), 'fields', 'pack.scenes.smithy.bellows.div: must be a whole number from 32 to 10000');
  no(edited(p => { p.scenes.smithy.bellows.speed = 2; }), 'fields', 'pack.scenes.smithy.bellows.speed: is not a field here');
  no(edited(p => { p.scenes.smithy.quench.stand = [650]; }), 'fields', 'pack.scenes.smithy.quench.stand: must be a pair [fire, water]');
  no(edited(p => { delete p.scenes.smithy.quench.water; }), 'fields', 'pack.scenes.smithy.quench.water: is missing');
});

// ---- The house's pieces: tracks, the screen, the bed, the pegs, rest views that fit ---------------------

/* The camp of the pack's text with a moving layer of three rects: one in a group a track drives,
   one in no group, and one in the group that a palette track's colour fills. */
const tracked = (tracks, extra) => edited(p => {
  p.palettes = Object.assign({}, p.palettes, { camp: { glow: '#111111' } });
  if (!p.provides.includes('palettes')) p.provides = ['palettes'].concat(p.provides);
  p.scenes.camp.moving.push({ groups: { pot: { pivot: [500, 400] } }, anim: { ms: true, period: 1000, loop: true, tracks }, shapes: [
    { k: 'rect', g: 'pot', p: [500, 400], w: 4, h: 4, fill: '#123456' },
    { k: 'rect', p: [600, 400], w: 4, h: 4, fill: '#654321' },
    { k: 'rect', p: [700, 400], w: 4, h: 4, fill: '@camp.glow' },
    { k: 'glow', g: 'pot', p: [500, 300], r: 10, colour: '#000000', a: 0.5 }] });
  if (extra) extra(p);
});
const rectsAt = (log, w) => log.filter(l => l.startsWith('r ') && l.endsWith(` ${w} ${w}`));

test('keyframes move a group by a step track and a wave track, rounded where it asks, and a palette track colours the shapes that name its entry', () => {
  const steps = compiled(tracked([{ g: 'pot', ch: 'dx', ease: 'step', keys: [[0, 0], [400, 6]] }, { g: 'pot', ch: 'dy', ease: 'step', keys: [[0, 0], [700, -2]] },
    { pal: 'camp.glow', ease: 'step', keys: [[0, '#aa0000'], [500, '#00bb00']] }]), 'camp');
  const at = t => { steps.s.log.length = 0; steps.sc.draw(t, frameOf({})); return steps.s.log; };
  assert.ok(at(0).includes('r 500 400 4 4') && at(399).includes('r 500 400 4 4'));
  assert.ok(at(400).includes('r 506 400 4 4') && at(700).includes('r 506 398 4 4') && at(1399).includes('r 500 400 4 4') && at(1400).includes('r 506 400 4 4'), 'the clock is t % 1000');
  assert.ok(at(700).includes('r 600 400 4 4'), 'a shape in no group stays');
  const fillOf = (log, r) => log[log.indexOf(r) - 1];
  assert.deepEqual([fillOf(at(0), 'r 700 400 4 4'), fillOf(at(500), 'r 700 400 4 4'), fillOf(at(1250), 'r 700 400 4 4')], ['s #aa0000', 's #00bb00', 's #aa0000']);
  // a wave track: 1.5 * sin(t / 190) rounded, as the candle's tip sways, and one left as it is; a
  // glow's sprite is drawn where it falls, unrounded, 1.03 of its radius either side (draw.js)
  const wave = compiled(tracked([{ g: 'pot', ch: 'dx', wave: [1.5, 190, 0], round: true }, { g: 'pot', ch: 'dy', wave: [2, 100, 0] }]), 'camp');
  for (const t of [0, 100, 300, 600, 1234.5]) {
    wave.s.log.length = 0; wave.sc.draw(t, frameOf({}));
    const R = 10 * 1.03, want = `drawImage [object Object] ${500 + Math.round(Math.sin(t / 190) * 1.5) - R} ${300 + 2 * Math.sin(t / 100) - R} ${R * 2} ${R * 2}`;
    assert.ok(wave.s.log.some(l => l.startsWith(want)), `t ${t}: ${want}`);
  }
  // a palette track's colour inside a band list is not built
  const band = tracked([{ pal: 'camp.glow', ease: 'step', keys: [[0, '#aa0000']] }], p => { p.scenes.camp.moving[2].shapes[2].fill = [[0.5, '@camp.glow'], [1, '#000000']]; });
  const s = sandbox();
  assert.throws(() => s.W.compile(s.KW.pack.read(band, { allowUnsigned: true }), 'camp'), /^Error: scenes\.camp\.moving\[2\]\.shapes\[2\]\.fill\[0\]\[1\]: a colour a palette track drives, inside a band list is not built in this engine yet$/);
});

test('the house\'s screen: its group is drawn only while the television is on, and its picture takes the palette track\'s colour every 400 ms', () => {
  const { s, sc } = compiled(TEXT, 'house');
  const at = (t, tv, inBed) => { s.log.length = 0; sc.draw(t, frameOf({ tv, inBed: !!inBed, o: {} })); return s.log; };
  const colours = ['#7fe9ff', '#e8f0ff', '#6f9eff', '#ff8fb0', '#fff3a0', '#8fe07a'];
  for (const t of [0, 399, 400, 1999, 2000, 2399, 2400, 5000]) assert.ok(at(t, true).includes('s ' + colours[Math.floor(t / 400) % 6]), 't ' + t);
  const off = at(0, false);
  assert.ok(!off.includes('s #7fe9ff') && !off.some(l => l.startsWith('arc 764 396 130 ')), 'no picture and no light while the television is off');
  // the figure crosses the picture 6 pixels every 700 ms
  for (const t of [0, 700, 3500, 4200]) assert.ok(at(t, true).includes(`r ${745 + (Math.floor(t / 700) % 6) * 6} 407 3 5`), 't ' + t);
});

test('the bed: the sleeper\'s head where the bed puts it, shaken by headDx, the ice bag while unwell, the blanket breathing, and the Zs over everything at night', () => {
  const { s, sc } = compiled(TEXT, 'house'), heads = [];
  s.KW.knight.head = (x, y) => heads.push([x, y]);
  const drawn = (t, o) => { s.log.length = 0; sc.draw(t, frameOf({ inBed: true, o })); return s.log.slice(); };
  drawn(0, {}); drawn(0, { headDx: -1, icebag: 1 });
  assert.deepEqual(heads, [[-15, 262], [-20, 262]]);
  const bag = drawn(0, { icebag: 1 }), plain_ = drawn(0, {});
  assert.ok(bag.includes('r 78 277 10 3') && !plain_.includes('r 78 277 10 3'), 'the ice bag only while unwell');
  // the blanket's top rises 3 pixels for every other 1.9 seconds
  assert.ok(drawn(0, {}).includes('r 160 401 2 64') && drawn(1900, {}).includes('r 160 398 2 67') && drawn(3800, {}).includes('r 160 401 2 64'));
  // the Zs: three, only at night
  const zeds = [];
  s.KW.sprites.zed = (x, y, n) => zeds.push([x, y, n]);
  sc.over(1300, frameOf({ w: { id: 'night' } }));
  sc.over(1300, frameOf({ w: { id: 'container_unhealthy' } }));
  assert.deepEqual(zeds, [0, 1, 2].map(i => { const ph = ((1300 / 2600) + i / 3) % 1; return [150 + ph * 110, 270 - ph * 140, Math.round(16 + ph * 16)]; }));
  assert.equal(sc.bed, true);
  assert.equal(sc.act, undefined, 'the house has no act of its own');
});

test('a frame that names a stamp draws it under each end of the weapon\'s blade, the greatsword\'s for a weapon that gives none', () => {
  const { s, sc } = compiled(TEXT, 'house'), K = s.KW.knight;
  const pegs = () => { s.log.length = 0; sc.paint(frameOf({})); return s.log.filter(l => /^r \d+ 254 14 1$/.test(l)).map(l => +l.split(' ')[1] + 7); };
  assert.deepEqual([...new Set(pegs())], [680, 836]);
  K.rest.reach = () => ({ from: 34, to: 175, half: 10 });
  assert.deepEqual([...new Set(pegs())], [680, 748]);
  K.rest.reach = () => null;
  assert.deepEqual([...new Set(pegs())], [680, 836]);
  // the stamp a rest names must be the pack's, and it is costed twice
  const r = PK.read(edited(p => { p.scenes.house.rests.pegs.stamp = 'nails'; }), { allowUnsigned: true });
  assert.deepEqual([r.ok, r.step, r.reason], [false, 'references', 'pack.scenes.house.rests.pegs.stamp: names a stamp, "nails", that the pack does not have']);
  const without = PK.read(edited(p => { delete p.scenes.house.rests.pegs.stamp; }), { allowUnsigned: true });
  const peg = PK.read(TEXT, { allowUnsigned: true }).world;
  assert.equal(peg.scenes.house.still.cost - without.world.scenes.house.still.cost, 2 * peg.stamps.peg);
});

test('the rest mark draws a helmet or a shield only where its rest view fits the place, by KW.knight.rest.fits', () => {
  const { s, sc } = compiled(TEXT, 'house'), K = s.KW.knight, drawn = [], asked = [];
  K.rest.draw = (...a) => drawn.push(a[0]);
  K.rest.fits = (slot, pl) => { asked.push([slot, pl.kind, pl.w, pl.h]); return slot !== 'off'; };
  sc.paint(frameOf({}));
  sc.draw(0, frameOf({ helmOff: true, o: {} }));
  assert.deepEqual(drawn, ['main', 'helmet']);
  assert.deepEqual(asked, [['off', 'hang', 100, 140], ['helmet', 'surface', 76, 80]]);
});
