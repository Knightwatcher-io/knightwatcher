// Tests for the settings, web/js/settings.js, and what they drive elsewhere: the four levels and
// their order (the address's hooks, this display's saved choices, the defaults in the state file,
// the page's own), the values each level may hold, the browser's storage and what happens when it
// refuses, the reset of a section, the look and the engine's input made from them, the 12-hour
// clock, the quiet rotation in web/js/engine.js, the monarch's skin in web/js/scenes/court.js,
// a knight drawn from the base pack in every combination the settings offer, and the keep: its
// cleaning, the store's setKeep, the Decorate page's writes and its build at three sizes.
// Run with: node --test 'tests/web/**/*.test.js'
//
// The pure part of settings.js loads under Node as it is. The engine, the court and the knight run
// in a sandbox as index.html loads them, drawing into a fake context that records what is filled.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const SET = require('../../web/js/settings.js');
const ST = require('../../web/js/state.js');
const PK = require('../../web/js/pack.js');
const SIGN = require('../../tools/sign-pack.js');

const WEB = path.join(__dirname, '../../web');
const PACK_TEXT = fs.readFileSync(path.join(WEB, 'packs/base.pack.json'), 'utf8');
const PACK = JSON.parse(PACK_TEXT).pack;
/* The base pack with only the builds named, as a base pack from before the three builds, or a
   fork's, may hold. */
const withBuilds = (...ids) => { const p = JSON.parse(JSON.stringify(PACK)); for (const b of Object.keys(p.builds)) if (!ids.includes(b)) delete p.builds[b]; return p; };
const plain = v => JSON.parse(JSON.stringify(v));
// A state file with a defaults section, as a new collector writes it.
const FIXTURE = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures/state-defaults.json'), 'utf8'));

/* A storage like the browser's, holding text by key; get or set may be made to throw. */
function storage(text, opts) {
  const o = opts || {}, m = new Map(text === undefined ? [] : [[SET.KEY, text]]);
  return { m, get: () => ({ getItem: k => { if (o.getThrows) throw new Error('SecurityError'); return m.has(k) ? m.get(k) : null; },
    setItem: (k, v) => { if (o.setThrows) throw new Error('QuotaExceededError'); m.set(k, v); } }) };
}
/* What the page's scenes can act and each condition's own scene, as the page reads them from the
   scenes and KW.state it loads (KW.settings.pageWorld), read once from the scripts in a sandbox. */
let pageWorld = null;
const WORLD = () => pageWorld || (pageWorld = plain(load().KW.settings.pageWorld()));
/* A store over a storage, with the base pack in use unless pack is null and the page's world unless
   world is given; lines holds the console. */
function store(opts) {
  const o = opts || {}, lines = [], st = o.storage || storage();
  const s = SET.create({ hooks: o.hooks, storage: o.storageFn || st.get, pack: () => (o.pack === undefined ? PACK : o.pack), say: l => lines.push(l),
    world: o.world === undefined ? WORLD : () => o.world });
  return { s, lines, st };
}
const saved = obj => JSON.stringify(Object.assign({ v: 1 }, obj));
/* Each condition's own scene, in the medieval world. A device down and a stream have none: they play
   in the quiet scene of the moment. */
const HOMES = { attack: 'battlement', wan_down: 'battlement', container_unhealthy: 'house', disk_full: 'cellar', backup_overdue: 'house', pi_silent: 'house',
  cpu_hot: 'yard', ssh_session: 'court', updating: 'smithy', night: 'house' };

/* The page's own switch for each season and holiday, in the order of the year: all on but Pride Month. */
const SWITCHES = { season_valentine: true, season_stpatrick: true, season_blossom: true, season_pride: false, season_solstice: true, season_harvest: true, season_halloween: true,
  season_bonfire: true, season_midwinter: true, season_anniversary: true, season_household: true };

/* ---- The levels ------------------------------------------------------------------------------- */

test('with nothing set, every value is the page\'s own and the knight\'s look is empty, so the knight is as before', () => {
  const { s, lines } = store();
  const r = s.now();
  assert.deepEqual(r.values, {
    look: { world: 'medieval', build: 'a', weapon: 'greatsword', skin: 'warm', hair: 'brown', hair_style: 'short', tabard: 'blue', plume: 'red',
      shield: 'heater', helmet: 'open', plume_style: 'crest', body: 'tabard', shoulders: 'plate', arms: 'plate', hands: 'plate', legs: 'plate', feet: 'leather', back: 'none',
      monarch: 'a', monarch_skin: 'warm', monarch_hair: null, monarch_robe: null, pet: 'cat', pet_coat: 'calico', foe: 'goblin', critter: 'fly', props: 'medieval', overlay: 'medieval', words: 'medieval', items: {}, devices: {} },
    display: { headline: 'medium', clock: 24, temperature: 'celsius', server_details: false, helmet_indoors: false, lightning: true, seasons: true, ...SWITCHES },
    quiet: { scenes: ['battlement', 'camp', 'house', 'yard', 'smithy'], minutes: 10 },
    scenes: { attack: 'battlement', disk_full: 'cellar', backup_overdue: 'house', pi_silent: 'house', cpu_hot: 'yard' },
    economy: { preset: 'normal', wage: 12, work_times: 2, sleep_times: 0.5, device_wage: 1, goblin_bounty: 2, crate_bounty: 5, flies_bounty: 5, backup_bounty: 20,
      update_bounty: 10, stream_bounty: 5, fix_reward: 15, day_bonus: 50, knight_shops: true } });
  for (const sec of Object.keys(r.from)) for (const k of Object.keys(r.from[sec])) if (!SET.TABLES[k]) assert.equal(r.from[sec][k], 'built-in', sec + '.' + k);
  assert.deepEqual([r.from.look.items, r.from.look.devices], [{}, {}]);
  assert.deepEqual(plain(r.world), { id: 'medieval', from: 'built-in', homes: HOMES });
  assert.deepEqual([r.masked, r.faults, r.ignored], [[], [], []]);
  assert.deepEqual(SET.knightLook(r), {});
  assert.deepEqual(plain(SET.engineInput(r, PACK, 60000)), { turns: ['battlement', 'camp', 'house', 'yard', 'smithy'], turnMs: 60000, patron: { id: 'a', skin: null, hair: null, robe: null }, pet: { id: 'cat', coat: 'calico' }, scenes: {},
    homes: HOMES, kinds: { pi: 'medieval', camera: 'medieval', machine: 'medieval', vm: 'medieval', box: 'medieval' },
    foe: 'goblin', critter: 'fly', words: 'medieval', overlay: 'medieval' });
  assert.deepEqual(lines, []);
});

/* The smithy joined the quiet scenes in the default list alone: a display that saved its own list
   of the four there were before keeps exactly those four, and the engine turns between them; the
   smithy is a choice it has not made. */
test('a saved list of the four quiet scenes there were before the smithy keeps exactly four', () => {
  const four = ['battlement', 'camp', 'house', 'yard'];
  const { s } = store({ storage: storage(saved({ quiet: { scenes: four } })) }), r = s.now();
  assert.deepEqual(plain(r.values.quiet.scenes), four);
  assert.equal(r.from.quiet.scenes, 'saved');
  assert.deepEqual(plain(SET.engineInput(r, PACK, 60000).turns), four);
  // with nothing saved the five take turns
  assert.deepEqual(plain(store().s.now().values.quiet.scenes), four.concat(['smithy']));
});

test('the page\'s own look is the base pack\'s defaults, read from the pack', () => {
  assert.deepEqual(SET.builtIn(PACK).look, { world: 'medieval', build: 'a', weapon: 'greatsword', skin: 'warm', hair: 'brown', hair_style: 'short', tabard: 'blue', plume: 'red',
    shield: 'heater', helmet: 'open', plume_style: 'crest', body: 'tabard', shoulders: 'plate', arms: 'plate', hands: 'plate', legs: 'plate', feet: 'leather', back: 'none',
    monarch: 'a', monarch_skin: 'warm', monarch_hair: null, monarch_robe: null, pet: 'cat', pet_coat: 'calico', foe: 'goblin', critter: 'fly', props: 'medieval', overlay: 'medieval', words: 'medieval', items: {}, devices: {} });
  const other = JSON.parse(JSON.stringify(PACK));
  Object.assign(other.defaults.swatches, { skin: 'deep', plume: 'gold' }); other.defaults.items.main = 'main.arming'; other.defaults.items.hair = 'hair.curls';
  const L = SET.builtIn(other).look;
  assert.deepEqual([L.skin, L.plume, L.weapon, L.hair_style], ['deep', 'gold', 'sword_and_shield', 'curls']);
  // a base pack whose defaults name other gear, as a fork's might: each key takes it, the mace as
  // mace_and_shield, a shield and a cloak among them; an item the contract has no value for leaves the
  // key at the schema's
  Object.assign(other.defaults.items, { main: 'main.mace', off: 'off.kite', helmet: 'helm.coif', torso: 'torso.gambeson', boots: 'boots.shoes', back: 'back.cloak', legs: 'legs.unknown' });
  const G = SET.builtIn(other).look;
  assert.deepEqual([G.weapon, G.shield, G.helmet, G.body, G.feet, G.back, G.legs, G.arms], ['mace_and_shield', 'kite', 'coif', 'gambeson', 'shoes', 'cloak', 'plate', 'plate']);
  assert.equal(SET.builtIn(null).look.build, null, 'with no base pack no build is ready');
});

test('each key comes from the highest level that sets it: the address, then saved, then the state file, then the page', () => {
  const st = storage(saved({ look: { skin: 'tan', hair: 'black' }, display: { clock: 12 }, quiet: { minutes: 30 } }));
  const { s } = store({ storage: st, hooks: { look: { skin: 'deep' } } });
  s.defaults({ look: { skin: 'fair', hair: 'silver', tabard: 'teal' }, display: { clock: 24, headline: 'large' }, quiet: { minutes: 5, scenes: ['camp'] } });
  const r = s.now();
  assert.deepEqual([r.values.look.skin, r.from.look.skin], ['deep', 'hook']);
  assert.deepEqual([r.values.look.hair, r.from.look.hair], ['black', 'saved']);
  assert.deepEqual([r.values.look.tabard, r.from.look.tabard], ['teal', 'defaults']);
  assert.deepEqual([r.values.look.plume, r.from.look.plume], ['red', 'built-in']);
  assert.deepEqual([r.values.display.clock, r.from.display.clock], [12, 'saved']);
  assert.deepEqual([r.values.display.headline, r.from.display.headline], ['large', 'defaults']);
  assert.deepEqual([r.values.quiet.minutes, r.from.quiet.minutes], [30, 'saved']);
  assert.deepEqual([r.values.quiet.scenes, r.from.quiet.scenes], [['camp'], 'defaults']);
  // the knight's look carries only what a level above the page's own sets
  assert.deepEqual(SET.knightLook(r), { swatches: { skin: 'kw.base/deep', hair: 'kw.base/black', tabard: 'kw.base/teal' } });
  // and the fallback leaves out the address and the saved choices
  const f = s.fallback();
  assert.deepEqual([f.values.look.skin, f.from.look.skin, f.values.display.clock], ['fair', 'defaults', 24]);
});

test('a value a level does not know is ignored at that level, the next level down used, and the console told once', () => {
  const st = storage(saved({ look: { skin: 'green', hair: 'auburn', cape: 'red' }, display: { clock: '12', headline: 'huge' }, quiet: { minutes: 0, scenes: ['moon', 'yard'] } }));
  const { s, lines } = store({ storage: st, hooks: { look: { tabard: 'orange', hair_style: 'tied' }, display: { helmet_indoors: 'yes' } }, pack: withBuilds('build.a') });
  s.defaults({ look: { skin: 'golden', tabard: 'wine', build: 'b', monarch: 'd' }, display: { clock: 12, helmet_indoors: true }, quiet: { minutes: 300 }, analytics: { on: true } });
  const r = s.now();
  assert.deepEqual([r.values.look.skin, r.from.look.skin], ['golden', 'defaults'], 'an unknown saved skin falls to the defaults');
  assert.deepEqual([r.values.look.hair, r.from.look.hair], ['auburn', 'saved']);
  assert.deepEqual([r.values.look.tabard, r.from.look.tabard], ['wine', 'defaults'], 'an unknown hook falls to the defaults');
  assert.deepEqual([r.values.look.hair_style, r.from.look.hair_style], ['tied', 'hook']);
  assert.deepEqual([r.values.look.build, r.from.look.build], ['a', 'built-in'], 'build b has no pack, so the page\'s own');
  assert.deepEqual([r.values.look.monarch, r.from.look.monarch], ['a', 'built-in']);
  assert.deepEqual([r.values.display.clock, r.from.display.clock], [12, 'defaults'], 'the text "12" is not the number 12');
  assert.deepEqual([r.values.display.headline, r.from.display.headline], ['medium', 'built-in']);
  assert.deepEqual([r.values.display.helmet_indoors, r.from.display.helmet_indoors], [true, 'defaults']);
  assert.deepEqual([r.values.quiet.minutes, r.from.quiet.minutes], [10, 'built-in'], '0 and 300 are outside 1 to 240');
  assert.deepEqual([r.values.quiet.scenes, r.from.quiet.scenes], [['yard'], 'saved'], 'an unknown scene is dropped from the list');
  const before = lines.length;
  for (let i = 0; i < 5; i++) s.now();
  assert.equal(lines.length, before, 'each line is said once');
  for (const want of ['look.skin "green" in this display\'s saved choices', 'look.cape', 'look.tabard "orange" in the address', 'display.helmet_indoors "yes" in the address',
    'look.build "b" in the defaults in state.json is ignored: no pack draws that build', 'look.monarch "d"', 'display.clock "12"', 'quiet.minutes 0', 'quiet.minutes 300',
    'quiet.scenes "moon"']) assert.ok(lines.some(l => l.includes(want)), want + ' in ' + lines.join('\n'));
  // a section the page does not know, such as one a later collector adds, is left alone silently
  assert.ok(!lines.some(l => l.includes('analytics')));
  assert.ok(lines.every(l => l.startsWith('knightwatcher: settings: ')));
});

test('a section that is not an object, or a list of scenes that names none, is ignored whole', () => {
  const { s, lines } = store({ storage: storage(saved({ look: 'warm', quiet: { scenes: [] } })) });
  s.defaults({ display: [1, 2], quiet: { scenes: 'camp' } });
  const r = s.now();
  assert.equal(r.from.look.skin, 'built-in');
  assert.equal(r.from.quiet.scenes, 'built-in');
  assert.equal(r.from.display.clock, 'built-in');
  assert.ok(lines.some(l => l.includes('look in this display\'s saved choices is not an object')));
  assert.ok(lines.some(l => l.includes('quiet.scenes a list in this display\'s saved choices is ignored: it names no quiet scene')));
});

test('the scenes take turns in the order given and lose repeats; minutes may be any number from 1 to 240', () => {
  const { s } = store();
  s.defaults({ quiet: { scenes: ['yard', 'camp', 'yard'], minutes: 7.5 } });
  assert.deepEqual(s.now().values.quiet, { scenes: ['yard', 'camp'], minutes: 7.5 });
  s.defaults({ quiet: { minutes: 240 } });
  assert.equal(s.now().values.quiet.minutes, 240);
  s.defaults({ quiet: { minutes: 1 } });
  assert.equal(s.now().values.quiet.minutes, 1);
});

test('the builds ready are those the base pack declares, and a build from a level stands only if ready', () => {
  assert.deepEqual(SET.buildsOf(PACK), ['a', 'b', 'c'], 'the base pack draws all three');
  assert.deepEqual(SET.buildsOf(null), []);
  const two = withBuilds('build.a', 'build.c');
  assert.deepEqual(SET.buildsOf(two), ['a', 'c']);
  const { s } = store({ pack: two });
  s.defaults({ look: { build: 'c' } });
  assert.deepEqual([s.now().values.look.build, s.now().from.look.build], ['c', 'defaults']);
  assert.deepEqual(SET.knightLook(s.now()), { build: 'kw.base/build.c' });
  assert.equal(s.choose('look', 'build', 'b'), false, 'b is not ready');
  // with no base pack in use no build is ready, and none is chosen
  const none = store({ pack: null });
  none.s.defaults({ look: { build: 'a' } });
  assert.deepEqual([none.s.now().values.look.build, none.s.now().from.look.build], [null, 'built-in']);
});

test('the build row names each build as the base pack does, and greys only a build the pack does not draw', () => {
  assert.deepEqual(SET.buildChoices(PACK, 'a'), [
    { id: 'a', chip: 'CLASSIC', kind: 'wide' },
    { id: 'b', chip: 'BROAD', kind: 'wide' },
    { id: 'c', chip: 'SLIM', kind: 'wide' }]);
  assert.deepEqual(['a', 'b', 'c'].map(id => SET.buildName(PACK, id)), ['Classic', 'Broad', 'Slim']);
  // the names are the pack's: a pack that names its builds otherwise is shown so
  const renamed = withBuilds('build.a', 'build.b', 'build.c'); renamed.builds['build.b'].name = 'Wide';
  assert.equal(SET.buildChoices(renamed, 'a')[1].chip, 'WIDE');
  // a base pack that draws build A alone: the others greyed by their letters, the note naming the
  // build shown by its name
  assert.deepEqual(SET.buildChoices(withBuilds('build.a'), 'a').slice(1), [
    { id: 'b', chip: 'BUILD B', name: 'Coming', kind: 'wide', off: true, offNote: 'Build B is not drawn yet. The knight stays as Classic.' },
    { id: 'c', chip: 'BUILD C', name: 'Coming', kind: 'wide', off: true, offNote: 'Build C is not drawn yet. The knight stays as Classic.' }]);
  assert.deepEqual(SET.buildChoices(null, null).map(c => [c.chip, c.off, c.offNote]), [
    ['BUILD A', true, 'Build A is not drawn yet.'], ['BUILD B', true, 'Build B is not drawn yet.'], ['BUILD C', true, 'Build C is not drawn yet.']]);
});

/* ---- Saved choices ----------------------------------------------------------------------------- */

test('a choice is saved under one key as version 1 with the contract\'s names, and read back by the next page', () => {
  const st = storage();
  const a = store({ storage: st });
  let told = 0; a.s.on(() => told++);
  assert.equal(a.s.choose('look', 'skin', 'deep'), true);
  assert.equal(a.s.choose('display', 'clock', 12), true);
  assert.equal(a.s.choose('quiet', 'scenes', ['house', 'battlement']), true);
  assert.equal(told, 3);
  assert.deepEqual(JSON.parse(st.m.get('knightwatcher.settings')), { v: 1, look: { skin: 'deep' }, display: { clock: 12 }, quiet: { scenes: ['house', 'battlement'] }, scenes: {}, economy: {}, keep: {}, wishes: {}, dates: {} });
  const b = store({ storage: st });
  assert.deepEqual([b.s.now().values.look.skin, b.s.now().from.look.skin], ['deep', 'saved']);
  assert.equal(b.s.now().values.display.clock, 12);
  assert.ok(b.s.own('look') && b.s.own('display') && b.s.own('quiet'));
});

test('the economy: each rate a number within the schema\'s range, the speed and the knight\'s shopping one of their values, saved, cleared key by key', () => {
  const st = storage(), { s } = store({ storage: st });
  const E = () => s.now().values.economy;
  assert.deepEqual([E().preset, E().wage, E().work_times, E().knight_shops], ['normal', 12, 2, true]);
  for (const [k, v] of [['preset', 'fast'], ['wage', 30], ['sleep_times', 0.25], ['knight_shops', false]]) assert.equal(s.choose('economy', k, v), true, k);
  for (const [k, v] of [['preset', 'ludicrous'], ['wage', 1001], ['work_times', 0.5], ['day_bonus', -1], ['knight_shops', 'no'], ['tax', 3]]) assert.equal(s.choose('economy', k, v), false, k);
  assert.deepEqual(JSON.parse(st.m.get(SET.KEY)).economy, { preset: 'fast', wage: 30, sleep_times: 0.25, knight_shops: false });
  s.clear('economy', 'wage');
  assert.deepEqual([E().wage, s.now().from.economy.wage, E().preset], [12, 'built-in', 'fast']);
});

test('the wish list: at most 64 items in its order and 128 struck off, each a long name of at most 80 characters, once; a bad list is refused whole', () => {
  const st = storage(), { s } = store({ storage: st });
  const T = d => 'kw.medieval/' + d;
  assert.equal(s.setWishes({ order: [T('crown'), T('tankard')], off: [T('dragon')] }), true);
  assert.deepEqual(plain(s.now().wishes), { order: [T('crown'), T('tankard')], off: [T('dragon')] });
  assert.deepEqual(JSON.parse(st.m.get(SET.KEY)).wishes, { order: [T('crown'), T('tankard')], off: [T('dragon')] });
  for (const bad of [{ order: [T('crown'), T('crown')] }, { order: ['crown'] }, { off: 'x' }, { order: ['kw.medieval/' + 'x'.repeat(70)] }, { rank: [] },
    { order: Array.from({ length: 65 }, (_, i) => T('item' + i)) }]) assert.equal(s.setWishes(bad), false, JSON.stringify(bad).slice(0, 60));
  assert.deepEqual(plain(s.now().wishes), { order: [T('crown'), T('tankard')], off: [T('dragon')] }, 'nothing refused is saved');
  assert.equal(s.setWishes({ order: Array.from({ length: 64 }, (_, i) => T('item' + i)), off: Array.from({ length: 128 }, (_, i) => T('gone' + i)) }), true);
  // a saved list from elsewhere is read as far as it is good
  const b = store({ storage: storage(saved({ wishes: { order: [T('crown'), 'nope', T('crown')], off: [T('dragon')] } })) });
  assert.deepEqual(plain(b.s.now().wishes), { order: [T('crown')], off: [T('dragon')] });
});

test('a value the page does not know is refused by choose, and nothing is saved', () => {
  const st = storage(), { s } = store({ storage: st });
  assert.equal(s.choose('look', 'skin', 'green'), false);
  assert.equal(s.choose('look', 'cape', 'red'), false);
  assert.equal(s.choose('quiet', 'minutes', 0), false);
  assert.equal(s.choose('analytics', 'on', true), false);
  assert.equal(st.m.size, 0);
});

test('a stored text that is not JSON, or not version 1, is ignored, and a stored value the page does not know is ignored alone', () => {
  for (const text of ['{nope', JSON.stringify({ v: 2, look: { skin: 'deep' } }), JSON.stringify([1]), JSON.stringify({ look: { skin: 'deep' } })]) {
    const { s, lines } = store({ storage: storage(text) });
    assert.equal(s.now().from.look.skin, 'built-in', text);
    assert.ok(lines.some(l => l.includes('not in a form this page reads')), text);
  }
  const { s } = store({ storage: storage(saved({ look: { skin: 'deep', hair: 'purple' } })) });
  assert.deepEqual([s.now().values.look.skin, s.now().values.look.hair, s.now().from.look.hair], ['deep', 'brown', 'built-in']);
});

test('a browser that refuses storage: the page works, the choices last in memory, and the console says so once', () => {
  const thrower = () => { throw new Error('SecurityError: access denied'); };
  for (const opts of [{ storageFn: thrower }, { storage: storage(undefined, { getThrows: true, setThrows: true }) }, { storage: storage(undefined, { setThrows: true }) }]) {
    const { s, lines } = store(opts);
    assert.equal(s.now().from.look.skin, 'built-in');
    assert.equal(s.choose('look', 'skin', 'deep'), true);
    assert.equal(s.choose('look', 'hair', 'black'), true);
    assert.deepEqual([s.now().values.look.skin, s.now().values.look.hair, s.now().from.look.skin], ['deep', 'black', 'saved']);
    s.reset('look');
    assert.equal(s.now().from.look.skin, 'built-in');
    const said = lines.filter(l => l.includes('refused to save') || l.includes('keeps no saved choices'));
    assert.ok(said.length >= 1 && said.length <= 2, lines.join('\n'));
    assert.equal(new Set(lines).size, lines.length, 'no line twice');
  }
});

test('the reset of a section clears only that section\'s saved choices, which then fall to the defaults', () => {
  const st = storage(saved({ look: { skin: 'deep', monarch: 'c' }, display: { clock: 12 }, quiet: { minutes: 60 } }));
  const { s } = store({ storage: st, hooks: { look: { plume: 'gold' } } });
  s.defaults({ look: { skin: 'tan' } });
  let told = 0; s.on(() => told++);
  s.reset('look');
  const r = s.now();
  assert.deepEqual([r.values.look.skin, r.from.look.skin], ['tan', 'defaults']);
  assert.deepEqual([r.values.look.monarch, r.from.look.monarch], ['a', 'built-in']);
  assert.deepEqual([r.values.look.plume, r.from.look.plume], ['gold', 'hook'], 'the address is not a saved choice');
  assert.equal(r.values.display.clock, 12);
  assert.equal(r.values.quiet.minutes, 60);
  assert.equal(told, 1);
  assert.equal(s.own('look'), false);
  assert.deepEqual(JSON.parse(st.m.get(SET.KEY)), { v: 1, look: {}, display: { clock: 12 }, quiet: { minutes: 60 }, scenes: {}, economy: {}, keep: {}, wishes: {}, dates: {} });
  s.reset('display'); s.reset('quiet');
  assert.deepEqual(JSON.parse(st.m.get(SET.KEY)), { v: 1, look: {}, display: {}, quiet: {}, scenes: {}, economy: {}, keep: {}, wishes: {}, dates: {} });
  assert.equal(told, 3);
});

test('a page\'s reset clears that page\'s choices alone: every key of the look is on one page, and each page leaves the others\'', () => {
  assert.deepEqual(Object.values(SET.LOOK_PAGES).flat().sort(), [...SET.KEYS.look].sort());
  const look = { tabard: 'wine', weapon: 'longsword', monarch: 'c', monarch_hair: 'red', pet_coat: 'ginger', devices: {} };
  const page = k => Object.keys(SET.LOOK_PAGES).find(p => SET.LOOK_PAGES[p].includes(k));
  assert.deepEqual(['tabard', 'items', 'monarch_hair', 'pet_coat', 'world', 'devices'].map(page), ['knight', 'knight', 'monarch', 'pet', 'world', 'world']);
  for (const p of ['knight', 'monarch', 'pet']) {
    const st = storage(saved({ look })), { s } = store({ storage: st });
    const kept = plain(s.sections().look);
    assert.equal(s.own('look', SET.LOOK_PAGES[p]), true);
    s.reset('look', SET.LOOK_PAGES[p]);
    assert.equal(s.own('look', SET.LOOK_PAGES[p]), false);
    for (const k of SET.LOOK_PAGES[p]) delete kept[k];
    assert.deepEqual(JSON.parse(st.m.get(SET.KEY)).look, kept, p);
  }
});

test('a reset is undone exactly, in one write, while nothing it changed has been chosen again', () => {
  const st = storage(saved({ look: { tabard: 'wine', monarch: 'c' }, display: { clock: 12 } })), { s } = store({ storage: st });
  const before = JSON.parse(JSON.stringify(s.sections()));
  let told = 0; s.on(() => told++);
  const u = s.undoable(() => s.reset('look', SET.LOOK_PAGES.knight));
  assert.equal(s.now().values.look.tabard, 'blue');
  // a choice of another key since is kept: the undo touches what the reset changed
  s.choose('look', 'monarch', 'b');
  told = 0;
  assert.equal(s.putBack(u), true);
  assert.equal(told, 1);
  assert.deepEqual(JSON.parse(JSON.stringify(s.sections())), Object.assign({}, before, { look: { tabard: 'wine', monarch: 'b' } }));
  // a newer choice of a key the reset changed wins: nothing is put back
  const v = s.undoable(() => s.reset('look', SET.LOOK_PAGES.knight));
  s.choose('look', 'tabard', 'forest');
  assert.equal(s.canPutBack(v), false);
  assert.equal(s.putBack(v), false);
  assert.equal(s.now().values.look.tabard, 'forest');
  // the keep is put back too; a reset with nothing to clear has no undo
  const entry = { placed: { camp: { decor2: D('cask') } }, away: [D('horn')] };
  s.setKeep('medieval', entry);
  const k = s.undoable(() => s.setKeep('medieval', null));
  assert.equal(s.putBack(k), true);
  assert.deepEqual(plain(s.now().keep), { medieval: entry });
  s.reset('quiet');
  assert.equal(s.undoable(() => s.reset('quiet')), null);
});

test('listeners hear of a change only when what the display shows changes', () => {
  const { s } = store();
  let told = 0; s.on(() => told++);
  s.defaults(null); s.defaults(undefined); s.defaults({});
  assert.equal(told, 0);
  s.defaults({ look: { skin: 'tan' } });
  s.defaults({ look: { skin: 'tan' } });
  assert.equal(told, 1);
  s.check();
  assert.equal(told, 1, 'nothing changed');
  // saving the value already shown changes where it comes from, which the screen shows
  s.choose('look', 'skin', 'tan');
  assert.equal(told, 2);
  s.choose('look', 'skin', 'tan');
  assert.equal(told, 2);
});

/* ---- The state file's defaults ------------------------------------------------------------------- */

test('the state file\'s defaults reach the store through KW.state.map, with its sources for the status page', () => {
  const v = ST.map(FIXTURE, Date.parse(FIXTURE.generated_at) + 5000);
  assert.equal(v.ok, true);
  assert.deepEqual(v.defaults, FIXTURE.defaults);
  assert.deepEqual(v.sources, [
    { name: 'containers', ok: true, at: Date.parse('2026-01-15T21:42:10Z'), error: '' },
    { name: 'adblock', ok: false, at: Date.parse('2026-01-15T21:40:40Z'), error: '401 from the DNS filter' }]);
  const { s } = store();
  s.defaults(v.defaults);
  const r = s.now();
  // a state file from before the gear keys sets none of them, so they are the page's own
  assert.deepEqual(r.values.look, { world: 'medieval', build: 'a', weapon: 'sword_and_shield', skin: 'deep', hair: 'black', hair_style: 'curls', tabard: 'sable', plume: 'gold',
    shield: 'heater', helmet: 'open', plume_style: 'crest', body: 'tabard', shoulders: 'plate', arms: 'plate', hands: 'plate', legs: 'plate', feet: 'leather', back: 'none',
    monarch: 'b', monarch_skin: 'brown', monarch_hair: 'silver', monarch_robe: 'teal', pet: 'cat', pet_coat: 'calico', foe: 'goblin', critter: 'fly', props: 'medieval', overlay: 'medieval', words: 'medieval', items: {}, devices: {} });
  for (const k of ['shield', 'helmet', 'plume_style', 'body', 'shoulders', 'arms', 'hands', 'legs', 'feet', 'back']) assert.equal(r.from.look[k], 'built-in', k);
  assert.deepEqual([r.values.scenes.cpu_hot, r.from.scenes.cpu_hot, r.values.scenes.pi_silent, r.from.scenes.pi_silent], ['camp', 'defaults', 'battlement', 'defaults']);
  assert.deepEqual(r.values.display, { headline: 'large', clock: 12, temperature: 'celsius', server_details: false, helmet_indoors: true, lightning: true, seasons: true, ...SWITCHES });
  assert.deepEqual(r.values.quiet, { scenes: ['battlement', 'yard'], minutes: 15 });
  assert.deepEqual(SET.knightLook(r), { build: 'kw.base/build.a', items: { main: 'kw.base/main.arming', off: 'kw.base/off.heater', hair: 'kw.base/hair.curls' },
    swatches: { skin: 'kw.base/deep', hair: 'kw.base/black', tabard: 'kw.base/sable', plume: 'kw.base/gold' } });
  // a file from an old collector has no defaults, and the page's own stand
  const old = Object.assign({}, FIXTURE); delete old.defaults;
  assert.equal(ST.map(old, Date.parse(FIXTURE.generated_at)).defaults, null);
  // a defaults section with only some keys sets only those
  const part = store(); part.s.defaults({ look: { plume: 'white' }, display: {}, quiet: { minutes: 60 } });
  assert.deepEqual([part.s.now().values.look.skin, part.s.now().values.look.plume, part.s.now().values.quiet.minutes], ['warm', 'white', 60]);
});

/* ---- What the engine and the clock take --------------------------------------------------------- */

test('the engine\'s input: the rotation\'s scenes, its length only when set, the monarch and the monarch\'s skin from the base pack, and the pet in its coat', () => {
  const { s } = store();
  assert.equal(SET.engineInput(s.now(), PACK, 60000).turnMs, 60000, 'the demo keeps its minute');
  assert.equal(SET.engineInput(s.now(), PACK, 600000).turnMs, 600000, 'live mode its ten');
  assert.deepEqual(plain(SET.engineInput(s.now(), PACK, 60000).pet), { id: 'cat', coat: 'calico' }, 'the cat, calico, by default');
  s.choose('quiet', 'minutes', 5); s.choose('quiet', 'scenes', ['camp', 'house']);
  s.choose('look', 'monarch', 'c'); s.choose('look', 'monarch_skin', 'deep'); s.choose('look', 'pet_coat', 'ginger');
  assert.equal(s.choose('look', 'pet_coat', 'tortoiseshell'), false, 'a coat the page does not know is refused');
  const e = SET.engineInput(s.now(), PACK, 60000);
  assert.deepEqual(plain(e), { turns: ['camp', 'house'], turnMs: 300000, patron: { id: 'c',
    skin: { id: 'deep', face: PACK.swatches.skin.deep.entries.face, cheek: PACK.swatches.skin.deep.entries.cheek }, hair: null, robe: null }, pet: { id: 'cat', coat: 'ginger' }, scenes: {}, homes: HOMES,
    kinds: { pi: 'medieval', camera: 'medieval', machine: 'medieval', vm: 'medieval', box: 'medieval' }, foe: 'goblin', critter: 'fly', words: 'medieval', overlay: 'medieval' });
  assert.equal(SET.engineInput(s.now(), null, 60000).patron.skin, null, 'no base pack, the court\'s own skin');
});

test('the 12-hour clock reads 9:42 PM, with midnight\'s hour 12 AM and noon\'s 12 PM; the 24-hour clock as before', () => {
  const c = (h, m, hrs) => { const x = SET.clock(h, m, hrs); return x.time + (x.half ? ' ' + x.half : ''); };
  assert.equal(c(21, 42, 12), '9:42 PM');
  assert.equal(c(0, 5, 12), '12:05 AM');
  assert.equal(c(12, 30, 12), '12:30 PM');
  assert.equal(c(11, 59, 12), '11:59 AM');
  assert.equal(c(13, 0, 12), '1:00 PM');
  assert.equal(c(23, 59, 12), '11:59 PM');
  assert.equal(c(9, 5, 24), '09:05');
  assert.equal(c(0, 0, 24), '00:00');
  assert.equal(c(21, 42, 24), '21:42');
  for (let h = 0; h < 24; h++) assert.match(c(h, 7, 12), /^(1[0-2]|[1-9]):07 (AM|PM)$/);
});

/* ---- The monarch's hair and robe ---------------------------------------------------------------- */

test('the monarch\'s hair and robe come from each level in turn, as drawn (null) when none sets them, and an unknown value is ignored with one line', () => {
  const L = k => { const r = k.now(); return [r.values.look.monarch_hair, r.from.look.monarch_hair, r.values.look.monarch_robe, r.from.look.monarch_robe]; };
  assert.deepEqual(L(store().s), [null, 'built-in', null, 'built-in']);
  const d = store(); d.s.defaults({ look: { monarch_hair: 'silver', monarch_robe: 'teal' } });
  assert.deepEqual(L(d.s), ['silver', 'defaults', 'teal', 'defaults']);
  const sv = store({ storage: storage(saved({ look: { monarch_hair: 'black' } })) }); sv.s.defaults({ look: { monarch_hair: 'silver', monarch_robe: 'teal' } });
  assert.deepEqual(L(sv.s), ['black', 'saved', 'teal', 'defaults']);
  const hk = store({ storage: storage(saved({ look: { monarch_hair: 'black', monarch_robe: 'wine' } })), hooks: { look: { monarch_hair: 'auburn', monarch_robe: 'sable' } } });
  assert.deepEqual(L(hk.s), ['auburn', 'hook', 'sable', 'hook']);
  // values the page does not know, at every level, the empty "as drawn" among them
  const bad = store({ storage: storage(saved({ look: { monarch_hair: 'green' } })), hooks: { look: { monarch_robe: 'red' } } });
  bad.s.defaults({ look: { monarch_hair: null, monarch_robe: '' } });
  assert.deepEqual(L(bad.s), [null, 'built-in', null, 'built-in']);
  for (const want of ['look.monarch_hair "green" in this display\'s saved choices is ignored', 'look.monarch_robe "red" in the address is ignored',
    'look.monarch_hair null in the defaults in state.json is ignored', 'look.monarch_robe "" in the defaults in state.json is ignored']) assert.ok(bad.lines.some(l => l.includes(want)), want + ' in ' + bad.lines.join('\n'));
  assert.equal(bad.s.choose('look', 'monarch_hair', 'green'), false);
  assert.equal(bad.s.choose('look', 'monarch_robe', null), false, '"As drawn" is a clear, never a value');
  // the knight's look is untouched by the monarch's
  assert.deepEqual(SET.knightLook(hk.s.now()), {});
});

test('"As drawn" clears this display\'s choice for that key alone, so the default from the state file or the page\'s own applies', () => {
  const st = storage(), { s } = store({ storage: st });
  let told = 0; s.on(() => told++);
  s.choose('look', 'monarch_hair', 'blonde'); s.choose('look', 'monarch_robe', 'forest'); s.choose('look', 'skin', 'tan');
  assert.equal(told, 3);
  s.clear('look', 'monarch_hair');
  assert.equal(told, 4);
  assert.deepEqual(JSON.parse(st.m.get(SET.KEY)).look, { monarch_robe: 'forest', skin: 'tan' });
  assert.deepEqual([s.now().values.look.monarch_hair, s.now().from.look.monarch_hair], [null, 'built-in']);
  assert.equal(s.now().values.look.monarch_robe, 'forest');
  // with a default in the state file, clearing falls to it
  s.defaults({ look: { monarch_robe: 'wine' } });
  s.clear('look', 'monarch_robe');
  assert.deepEqual([s.now().values.look.monarch_robe, s.now().from.look.monarch_robe], ['wine', 'defaults']);
  // clearing what is not saved does nothing and tells nobody
  const was = told;
  s.clear('look', 'monarch_robe'); s.clear('look', 'monarch_hair'); s.clear('analytics', 'on');
  assert.equal(told, was);
  assert.equal(s.own('look'), true, 'the skin is still this display\'s own');
});

test('the engine\'s input carries the monarch\'s hair and robe from the base pack\'s hair and tabard swatches, and null when as drawn or with no pack', () => {
  const { s } = store();
  s.choose('look', 'monarch_hair', 'auburn'); s.choose('look', 'monarch_robe', 'violet');
  const H = PACK.swatches.hair.auburn.entries, R = PACK.swatches.tabard.violet.entries, e = plain(SET.engineInput(s.now(), PACK, 60000));
  assert.deepEqual(e.patron.hair, { id: 'auburn', bands: [H['0'], H['1'], H['2']], brow: H.brow });
  assert.deepEqual(e.patron.robe, { id: 'violet', bands: [R['0'], R['1'], R['2'], R['3']] });
  const none = SET.engineInput(s.now(), null, 60000);
  assert.deepEqual([none.patron.hair, none.patron.robe], [null, null]);
  s.clear('look', 'monarch_hair');
  assert.equal(SET.engineInput(s.now(), PACK, 60000).patron.hair, null);
});

/* ---- The scene chosen for each condition --------------------------------------------------------- */

/* The scenes that can act each condition, as each scene declares it: the table docs/design.md
   gives. A change to a scene's can changes this on purpose or not at all. */
const CAN = {
  battlement: ['attack', 'wan_down', 'backup_overdue', 'pi_silent', 'device_down', 'cpu_hot', 'memory_tight', 'streaming'],
  camp: ['attack', 'backup_overdue', 'pi_silent', 'device_down', 'cpu_hot', 'memory_tight', 'streaming'],
  house: ['container_unhealthy', 'backup_overdue', 'pi_silent', 'device_down', 'cpu_hot', 'memory_tight', 'streaming', 'night'],
  yard: ['attack', 'disk_full', 'backup_overdue', 'device_down', 'cpu_hot', 'memory_tight', 'streaming'],
  cellar: ['disk_full', 'backup_overdue', 'cpu_hot'],
  smithy: ['device_down', 'cpu_hot', 'memory_tight', 'updating', 'streaming'],
  court: ['ssh_session'] };
const OFFERED = {
  attack: ['battlement', 'camp', 'yard'],
  disk_full: ['yard', 'cellar'],
  backup_overdue: ['battlement', 'camp', 'house', 'yard', 'cellar'],
  pi_silent: ['battlement', 'camp', 'house'],
  cpu_hot: ['battlement', 'camp', 'house', 'yard', 'cellar', 'smithy'] };

test('each scene declares the conditions it can act, every condition can be acted in its own scene, and five conditions are offered', () => {
  const w = WORLD();
  assert.deepEqual(w.can, CAN);
  for (const [c, home] of Object.entries(w.homes)) {
    assert.ok(c in ST.CONDITIONS, c);
    if (home) assert.ok(w.can[home].includes(c), c + ' in its own scene, ' + home);
    for (const k of Object.keys(w.can)) if (w.can[k].includes(c) && !home) assert.ok(SET.SCENES.includes(k), c + ' follows the quiet scene, so only quiet scenes list it');
  }
  // memory_tight, retired, is still listed by the scenes that could act it, and is no condition of
  // the page's: it is acted as Under strain
  for (const list of Object.values(w.can)) for (const c of list) assert.ok(c in ST.CONDITIONS || c in ST.RETIRED, c + ' is a condition');
  // every scene declares, but the tavern, a scene that is bought (format 1.11): it is drawn from the
  // medieval world's pack alone, which this page does not load, and is no quiet scene of the settings'
  assert.deepEqual(Object.keys(w.can).sort(), SET.ALL_SCENES.filter(n => n !== 'tavern').sort(), 'every scene declares');
  assert.deepEqual([SET.ALL_SCENES.includes('tavern'), SET.SCENES.includes('tavern')], [true, false]);
  assert.deepEqual(SET.offered(w), OFFERED);
  // night is never offered, whatever can act it; nor is a condition with no scene of its own
  const more = plain(w); more.can.camp.push('night');
  assert.ok(!('night' in SET.offered(more)));
  assert.ok(!('device_down' in SET.offered(w)) && !('memory_tight' in SET.offered(w)) && !('streaming' in SET.offered(w)));
  assert.deepEqual(SET.offered(null), {});
  assert.deepEqual(store().s.offered(), OFFERED);
});

test('the scene for a condition comes from each level in turn, and the engine is given only what a level above the page\'s own sets', () => {
  const st = storage(saved({ scenes: { cpu_hot: 'house', disk_full: 'yard' } }));
  const { s } = store({ storage: st, hooks: { scenes: { cpu_hot: 'cellar' } } });
  s.defaults({ scenes: { cpu_hot: 'camp', disk_full: 'cellar', attack: 'yard' } });
  const r = s.now();
  assert.deepEqual([r.values.scenes.cpu_hot, r.from.scenes.cpu_hot], ['cellar', 'hook']);
  assert.deepEqual([r.values.scenes.disk_full, r.from.scenes.disk_full], ['yard', 'saved']);
  assert.deepEqual([r.values.scenes.attack, r.from.scenes.attack], ['yard', 'defaults']);
  assert.deepEqual([r.values.scenes.pi_silent, r.from.scenes.pi_silent], ['house', 'built-in']);
  // the defaults' cellar for the disk is the scene's own, yet set by a level, so the engine is told
  assert.deepEqual(plain(SET.engineInput(r, PACK, 60000).scenes), { cpu_hot: 'cellar', disk_full: 'yard', attack: 'yard' });
  assert.deepEqual(plain(s.fallback().values.scenes), { attack: 'yard', disk_full: 'cellar', backup_overdue: 'house', pi_silent: 'house', cpu_hot: 'camp' });
});

test('a scene that cannot act its condition, a condition not offered and a name the page does not know are each ignored at their level with one line', () => {
  const { s, lines } = store({ storage: storage(saved({ scenes: { attack: 'house', moon: 'camp' } })), hooks: { scenes: { pi_silent: 'yard', cpu_hot: '' } } });
  s.defaults({ scenes: { attack: 'camp', night: 'camp', ssh_session: 'court', device_down: 'camp', cpu_hot: 'moon', disk_full: 7, backup_overdue: 'cellar' } });
  const r = s.now();
  assert.deepEqual([r.values.scenes.attack, r.from.scenes.attack], ['camp', 'defaults'], 'the house cannot act the attack, so the defaults\' camp');
  assert.deepEqual([r.values.scenes.pi_silent, r.from.scenes.pi_silent], ['house', 'built-in'], 'the pie stands left of the knight in the yard');
  assert.deepEqual([r.values.scenes.cpu_hot, r.from.scenes.cpu_hot], ['yard', 'built-in']);
  assert.deepEqual([r.values.scenes.disk_full, r.values.scenes.backup_overdue], ['cellar', 'cellar']);
  assert.ok(!('night' in r.values.scenes) && !('ssh_session' in r.values.scenes) && !('moon' in r.values.scenes));
  assert.deepEqual(plain(SET.engineInput(r, PACK, 60000).scenes), { attack: 'camp', backup_overdue: 'cellar' });
  const before = lines.length; s.now(); s.now();
  assert.equal(lines.length, before, 'each line once');
  for (const want of [
    'scenes.attack "house" in this display\'s saved choices is ignored: that scene cannot act it',
    'scenes.moon "camp" in this display\'s saved choices is ignored: not a condition the page knows',
    'scenes.pi_silent "yard" in the address is ignored: that scene cannot act it',
    'scenes.cpu_hot "" in the address is ignored: not a scene the page knows',
    'scenes.night "camp" in the defaults in state.json is ignored: the page offers no choice of scene for it',
    'scenes.ssh_session "court" in the defaults in state.json is ignored: the page offers no choice of scene for it',
    'scenes.device_down "camp" in the defaults in state.json is ignored: the page offers no choice of scene for it',
    'scenes.cpu_hot "moon" in the defaults in state.json is ignored: not a scene the page knows',
    'scenes.disk_full 7 in the defaults in state.json is ignored: not a scene the page knows'])
    assert.ok(lines.includes('knightwatcher: settings: ' + want), want + ' in ' + lines.join('\n'));
  assert.equal(s.choose('scenes', 'attack', 'house'), false);
  assert.equal(s.choose('scenes', 'night', 'house'), false);
  assert.equal(s.choose('scenes', 'cpu_hot', 'camp'), true);
});

test('a choice of scene is saved under scenes, read back, and reset; a text saved before there was a scenes section still loads', () => {
  const st = storage(), a = store({ storage: st });
  assert.equal(a.s.choose('scenes', 'cpu_hot', 'camp'), true);
  assert.equal(a.s.choose('scenes', 'pi_silent', 'battlement'), true);
  assert.deepEqual(JSON.parse(st.m.get(SET.KEY)), { v: 1, look: {}, display: {}, quiet: {}, scenes: { cpu_hot: 'camp', pi_silent: 'battlement' }, economy: {}, keep: {}, wishes: {}, dates: {} });
  const b = store({ storage: st });
  assert.deepEqual([b.s.now().values.scenes.cpu_hot, b.s.now().from.scenes.cpu_hot], ['camp', 'saved']);
  assert.ok(b.s.own('scenes'));
  b.s.reset('scenes');
  assert.equal(b.s.own('scenes'), false);
  assert.equal(b.s.now().from.scenes.cpu_hot, 'built-in');
  assert.deepEqual(JSON.parse(st.m.get(SET.KEY)).scenes, {});
  // a value saved by the page before this one, with look, display and quiet alone
  const old = store({ storage: storage(JSON.stringify({ v: 1, look: { skin: 'deep', monarch: 'c' }, display: { clock: 12 }, quiet: { minutes: 30 } })) });
  const r = old.s.now();
  assert.deepEqual([r.values.look.skin, r.values.look.monarch, r.values.display.clock, r.values.quiet.minutes], ['deep', 'c', 12, 30]);
  assert.ok(Object.values(r.from.scenes).every(f => f === 'built-in'));
  assert.deepEqual(old.lines, []);
  assert.equal(old.s.choose('scenes', 'attack', 'yard'), true);
  assert.deepEqual(JSON.parse(old.st.m.get(SET.KEY)), { v: 1, look: { skin: 'deep', monarch: 'c' }, display: { clock: 12 }, quiet: { minutes: 30 }, scenes: { attack: 'yard' }, economy: {}, keep: {}, wishes: {}, dates: {} });
});

/* ---- The engine, the court and the knight in a sandbox ------------------------------------------ */

const SCRIPTS = ['js/draw.js', 'js/sprites.js', 'js/effects.js', 'js/props.js', 'js/knight.js', 'js/scenes/battlement.js', 'js/scenes/camp.js', 'js/scenes/house.js',
  'js/scenes/yard.js', 'js/scenes/cellar.js', 'js/scenes/smithy.js', 'js/scenes/court.js', 'js/ed25519.js', 'js/pack.js', 'packs/base.pack.js', 'js/state.js', 'js/engine.js', 'js/settings.js'];
/* The page's scripts on a dev page, the base pack unsigned so that it is read there whether it
   ships signed or not. calls records every fill, as 'r x y w h colour', and every colour set. */
function load() {
  const calls = [];
  let fill = '';
  const ctx = new Proxy({}, {
    set(_, k, v) { if (k === 'fillStyle') fill = String(v); calls.push(k + ' ' + v); return true; },
    get(_, k) {
      if (k === 'fillRect') return (x, y, w, h) => calls.push(['r', x, y, w, h, fill].join(' '));
      if (k === 'createLinearGradient') return () => ({ addColorStop: (o, c) => calls.push('stop ' + c) });
      return (...a) => calls.push([String(k), ...a].join(' '));
    },
  });
  const quiet = new Proxy({}, { set() { return true; }, get: (_, k) => (k === 'createLinearGradient' ? () => ({ addColorStop() {} }) : () => {}) });
  const box = vm.createContext({ window: {}, console: { info() {}, warn() {} }, document: { createElement: () => ({ width: 0, height: 0, getContext: () => quiet }) } });
  for (const f of SCRIPTS) {
    if (box.window.KW) box.KW = box.window.KW;
    vm.runInContext(fs.readFileSync(path.join(WEB, f), 'utf8'), box, { filename: f });
  }
  const KW = box.window.KW;
  KW.hooks = { frozen: true, t: 0 };
  KW.view.LW = 960; KW.view.LH = 600;
  KW.knight.start([SIGN.withoutSig(PACK_TEXT)], true);
  KW.draw.setCtx(ctx);
  return { KW, K: KW.knight, E: KW.engine, V: KW.view, calls };
}

test('the engine\'s quiet rotation takes the input\'s scenes in turn for its length, and all five when it has none', () => {
  const { KW, E } = load();
  E.init(new Proxy({}, { set() { return true; }, get: () => () => {} }));
  const base = { w: KW.state.IDLE, is: 'auto', devices: [], tv: false, helmet: 'auto' };
  const at = (input, ts) => ts.map(t => { E.input = Object.assign({}, base, input); E.restartTurns(0); E.draw(t); return E.scene(); });
  assert.deepEqual(at({ turnMs: 1000 }, [0, 1000, 2000, 3000, 4000, 5000]), ['battlement', 'camp', 'house', 'yard', 'smithy', 'battlement']);
  assert.deepEqual(at({ turnMs: 1000, turns: [] }, [0, 1000, 2000, 3000, 4000]), ['battlement', 'camp', 'house', 'yard', 'smithy']);
  // a list saved before the smithy was a quiet scene, the old four, turns between those four alone
  assert.deepEqual(at({ turnMs: 1000, turns: ['battlement', 'camp', 'house', 'yard'] }, [0, 1000, 2000, 3000, 4000]), ['battlement', 'camp', 'house', 'yard', 'battlement']);
  assert.deepEqual(at({ turnMs: 1000, turns: ['camp', 'yard'] }, [0, 999, 1000, 2000, 3500]), ['camp', 'camp', 'yard', 'camp', 'yard']);
  assert.deepEqual(at({ turnMs: 300000, turns: ['house'] }, [0, 299999, 300000, 5e6]), ['house', 'house', 'house', 'house']);
  // a scene the address keeps (is=) wins over the rotation
  assert.deepEqual(at({ turnMs: 1000, turns: ['camp'], is: 'yard' }, [0, 5000]), ['yard', 'yard']);
});

test('the engine plays a condition in the scene the input chooses for it when that scene can act it, and in its own otherwise', () => {
  const { KW, E } = load();
  E.init(new Proxy({}, { set() { return true; }, get: () => () => {} }));
  const w = id => Object.assign({}, KW.state.CONDITIONS[id], { id, st: 'warn', hl: '', sub: '' });
  const at = (id, scenes) => { E.input = { w: w(id), is: 'auto', devices: [], tv: false, helmet: 'auto', turnMs: 1000, scenes }; E.restartTurns(0); E.draw(0); return E.scene(); };
  assert.equal(at('cpu_hot'), 'yard', 'nothing chosen: its own');
  assert.equal(at('cpu_hot', {}), 'yard');
  assert.equal(at('cpu_hot', { cpu_hot: 'camp' }), 'camp');
  assert.equal(at('pi_silent', { cpu_hot: 'camp' }), 'house', 'a choice for another condition changes nothing');
  assert.equal(at('attack', { attack: 'house' }), 'battlement', 'the house cannot act the attack');
  assert.equal(at('night', { night: 'camp' }), 'house');
  assert.equal(at('disk_full', { disk_full: 'moon' }), 'cellar', 'a scene the page does not have');
  assert.equal(at('device_down', { device_down: 'house' }), 'battlement', 'device_down follows the quiet scenes');
  for (const [c, list] of Object.entries(OFFERED)) for (const k of list) assert.equal(at(c, { [c]: k }), k, c + ' in the ' + k);
  // the input as the settings give it with nothing set changes no scene
  for (const c of Object.keys(KW.state.CONDITIONS)) assert.equal(at(c, plain(SET.engineInput(store().s.now(), PACK, 1000).scenes)), at(c), c);
  // sceneOf, which the events also ask, gives the same scene the frame draws
  E.input = { w: w('backup_overdue'), is: 'auto', devices: [], tv: false, helmet: 'auto', turnMs: 1000, scenes: { backup_overdue: 'yard' } };
  assert.equal(E.sceneOf(E.input.w, 0), 'yard');
});

/* The court's backdrop painted with the monarch, skin, hair and robe given, as the calls it makes.
   narrow paints only the right of the grid, where the throne stands, which is quicker. */
function court(m, mon, monSkin, monHair, monRobe, narrow) {
  const sc = m.KW.scenes.court, o = m.K.pose('ssh_session', 100);
  o.x = sc.spot * m.V.U; o.floor = m.V.HFL;
  Object.assign(m.V, { HL: narrow ? 700 : 0, HR: 960, HT: narrow ? 180 : 0 });
  m.calls.length = 0;
  sc.paint({ w: m.KW.state.IDLE, devices: [], places: sc.places, tv: false, kx: o.x, o, here: null, inBed: false, helmOff: false, strike: false, patron: { id: mon, skin: monSkin,
    hair: monHair || null, robe: monRobe || null } });
  return m.calls.slice();
}
const skinOf = id => ({ id, face: PACK.swatches.skin[id].entries.face, cheek: PACK.swatches.skin[id].entries.cheek });
const faceColours = id => PACK.swatches.skin[id].entries.face.map(b => b[1]).concat(PACK.swatches.skin[id].entries.cheek);

test('the monarch\'s skin: the court\'s own by default, the same calls for the warm swatch, and each other swatch in its own colours alone', () => {
  const m = load();
  const sc = m.KW.scenes.court, own = court(m, 'a', null);
  assert.deepEqual(court(m, 'a', skinOf('warm')), own, 'the warm swatch is the court\'s own skin');
  assert.equal(sc.key({ patron: { id: 'a', skin: null } }), 'a|');
  assert.equal(sc.key({ patron: { id: 'b', skin: skinOf('deep') } }), 'b|deep');
  // a skin that is not a face of three bands and a cheek is not drawn
  assert.deepEqual(court(m, 'a', { id: 'bad', face: [[1, 'red']], cheek: '#000000' }), own);
  assert.equal(sc.key({ patron: { id: 'a', skin: { id: 'bad' } } }), 'a|');
  const text = calls => calls.join('\n');
  for (const mon of ['a', 'b', 'c']) for (const id of Object.keys(PACK.swatches.skin)) {
    const got = text(court(m, mon, skinOf(id)));
    for (const c of faceColours(id)) assert.ok(got.includes(c), mon + ' ' + id + ' draws ' + c);
    for (const other of Object.keys(PACK.swatches.skin)) if (other !== id) for (const c of faceColours(other)) if (!faceColours(id).includes(c)) assert.ok(!got.includes(c), mon + ' ' + id + ' draws ' + other + '\'s ' + c);
  }
});

const hairOf = id => { const e = PACK.swatches.hair[id].entries; return { id, bands: [e['0'], e['1'], e['2']], brow: e.brow }; };
const robeOf = id => { const e = PACK.swatches.tabard[id].entries; return { id, bands: [e['0'], e['1'], e['2'], e['3']] }; };

test('the monarch\'s hair and robe: as drawn by default and for a shape the court cannot read, each swatch\'s bands where given, and both in the backdrop\'s key', () => {
  const m = load();
  const sc = m.KW.scenes.court;
  for (const mon of ['a', 'b', 'c']) {
    const own = court(m, mon, null), text = calls => calls.join('\n');
    assert.deepEqual(court(m, mon, null, null, null), own, mon + ': nothing given is as drawn');
    assert.deepEqual(court(m, mon, null, { id: 'x', bands: ['#000000'] }, { id: 'y', bands: ['red', 'green', 'blue', 'black'] }), own, mon + ': shapes it cannot read');
    const drawn = sc.drawn(mon), ownText = text(own);
    for (const c of drawn.hair.concat(drawn.robe)) assert.ok(ownText.includes(c), mon + ' as drawn has ' + c);
    for (const id of Object.keys(PACK.swatches.hair)) {
      const got = text(court(m, mon, null, hairOf(id), null));
      for (const c of hairOf(id).bands) assert.ok(got.includes(c), mon + ' hair ' + id + ' ' + c);
      for (const c of drawn.hair) if (!hairOf(id).bands.includes(c)) assert.ok(!got.includes(c), mon + ' hair ' + id + ' still draws its own ' + c);
      assert.ok(drawn.robe.every(c => got.includes(c)), mon + ' keeps its robe');
    }
    for (const id of Object.keys(PACK.swatches.tabard)) {
      const got = text(court(m, mon, null, null, robeOf(id)));
      for (const c of robeOf(id).bands) assert.ok(got.includes(c), mon + ' robe ' + id + ' ' + c);
      assert.ok(drawn.hair.every(c => got.includes(c)), mon + ' keeps its hair');
    }
  }
  // the banners and A's sceptre keep the court's red, whatever the robe
  assert.ok(text2(court(m, 'a', null, null, robeOf('teal'))).includes(m.KW.draw.C.R1));
  assert.equal(sc.key({ patron: { id: 'a', skin: null, hair: null, robe: null } }), 'a|');
  assert.equal(sc.key({ patron: { id: 'b', skin: skinOf('deep'), hair: hairOf('silver'), robe: null } }), 'b|deep|silver|');
  assert.equal(sc.key({ patron: { id: 'c', skin: null, hair: null, robe: robeOf('wine') } }), 'c|||wine');
  assert.equal(sc.key({ patron: { id: 'c', skin: null, hair: { id: 'bad', bands: [] }, robe: null } }), 'c|');
});
const text2 = calls => calls.join('\n');

test('KW.knight.look() draws a new look from the base pack in place, without reading the packs again', () => {
  const m = load();
  const was = m.K.status;
  const st = m.K.look({ swatches: { skin: 'kw.base/deep' }, items: { main: 'kw.base/main.arming', off: 'kw.base/off.heater' } });
  assert.equal(st.source, 'pack');
  assert.deepEqual(plain(st.fallbacks).filter(f => f.reason !== 'not set'), []);
  assert.equal(m.K.rest.key('off'), 'kw.base/off.heater');
  assert.equal(m.K.rest.reach().to, 175);
  m.K.look({});
  assert.equal(m.K.rest.key('off'), '');
  assert.equal(m.K.status, was, 'the same status object, updated in place');
  assert.equal(m.K.basePack().id, 'kw.base');
});

/* The knight drawn in a few poses that cover the look's lists: standing, the attack, a swing each
   way, the bare head in bed and the gear at rest. Returns the calls. */
function drawAll(m) {
  m.calls.length = 0;
  for (const [id, t] of [['idle', 2300], ['attack', 1200], ['cpu_hot', 2470]]) for (const helmet of [true, false]) {
    const o = m.K.pose(id, t); o.x = 480; o.floor = m.V.HFL; o.helmet = helmet; m.K.draw(o);
  }
  for (const dir of [1, -1]) { const o = m.K.pose('idle', 0); o.x = 480; o.floor = m.V.HFL; o.helmet = true; m.K.swing(o, .55, dir); m.K.draw(o); }
  m.K.head(360, 300, m.K.pose('container_unhealthy', 0));
  m.K.rest.draw('helmet', 460, 476); m.K.rest.draw('main', 618, 228, Math.PI / 2); m.K.rest.draw('off', 844, 164);
  return m.calls.join('\n');
}

/* Every combination of weapon, skin, hair colour and hair style resolves from the base pack with
   nothing missing and within the caps, the build, the tabard and the plume turning with them; the
   knight is drawn from a sample of them in which every build, weapon, skin, hair colour and hair
   style meets each of the others at least once, which the test counts. Each choice draws from lists
   of its own (the weapon's, the skin's ramp, the hair's bands on its style's shapes), so a fault
   between two of them shows in a pair, and the caps, which add them all up, are held for every
   combination. */
test('every combination resolves within the caps, and a sample meeting every pair of choices renders: weapon, skin, hair, hair style and build, the tabard and the plume cycled, from the base pack', () => {
  const m = load(), lib = [PK.read(SIGN.withoutSig(PACK_TEXT), { allowUnsigned: true })];
  const O = SET.ONE_OF.look, D = ['build', 'weapon', 'skin', 'hair', 'hair_style'];
  let n = 0, drawnN = 0, most = 0;
  const seen = new Set();
  for (const [wi, weapon] of O.weapon.entries()) for (const [si, skin] of O.skin.entries()) for (const [hi, hair] of O.hair.entries()) for (const [yi, hair_style] of O.hair_style.entries()) {
    const build = O.build[(si + hi + yi + wi) % 3], tabard = O.tabard[n % 6], plume = O.plume[(n * 5 + 1) % 6];
    const { s } = store();
    for (const [k, v] of Object.entries({ build, weapon, skin, hair, hair_style, tabard, plume })) assert.equal(s.choose('look', k, v), true);
    const look = SET.knightLook(s.now()), what = JSON.stringify(look);
    const L = PK.resolve(lib, look);
    assert.deepEqual(L.fallbacks.filter(f => f.reason !== 'not set'), [], what);
    assert.ok(L.shapes <= PK.LIMITS.lookShapes && L.cost <= PK.LIMITS.lookCost, what + ' within the caps');
    most = Math.max(most, L.cost);
    n++;
    // drawn: the weapon that turns with the skin, the hair and the style, so that each weapon meets
    // every skin, hair and style, and the build with them
    if (wi !== (si + hi + yi) % O.weapon.length) continue;
    const pick = { build, weapon, skin, hair, hair_style };
    for (let i = 0; i < D.length; i++) for (let j = i + 1; j < D.length; j++) seen.add(`${D[i]} ${pick[D[i]]} ${D[j]} ${pick[D[j]]}`);
    const st = m.K.look(look);
    assert.equal(st.source, 'pack', what);
    // the knight is rigged on the build chosen: its right shoulder where the build's measurements put it
    const bm = PACK.builds['build.' + build].m, o = Object.assign(m.K.pose('idle', 0), { x: 480, floor: 500, bob: 0 });
    assert.deepEqual(plain(m.K.rig(o).anchors.shoulderR), [480 + bm.shoulder, 500 - bm.height], what + ' is rigged on its build');
    assert.deepEqual(plain(st.refused), [], what);
    assert.deepEqual(plain(st.fallbacks).filter(f => f.reason !== 'not set'), [], what);
    const drawn = drawAll(m);
    assert.equal(m.K.source, 'pack', what + ': nothing threw while drawing');
    for (const [set, id] of [['skin', skin], ['tabard', tabard], ['plume', plume]]) {
      const e = PACK.swatches[set][id].entries, c = set === 'skin' ? e.face[1][1] : e['1'];
      assert.ok(drawn.includes(c), what + ' draws its ' + set + ' ' + c);
    }
    drawnN++;
  }
  assert.equal(n, 5 * 6 * 6 * 6);
  assert.equal(drawnN, 6 * 6 * 6);
  // every pair of choices drawn: of the five, each value with each value of every other
  let pairs = 0;
  for (let i = 0; i < D.length; i++) for (let j = i + 1; j < D.length; j++) pairs += O[D[i]].length * O[D[j]].length;
  assert.equal(seen.size, pairs, 'every build, weapon, skin, hair colour and hair style drawn with each of the others');
  assert.ok(most <= PK.LIMITS.lookCost);
});

test('every monarch renders in every skin, hair and robe, as drawn among them, from the base pack\'s swatches, through the engine\'s input', () => {
  const m = load(), O = SET.ONE_OF.look;
  let n = 0;
  for (const monarch of O.monarch) for (const monarch_skin of O.monarch_skin) for (const monarch_hair of [null].concat(O.monarch_hair)) for (const monarch_robe of [null].concat(O.monarch_robe)) {
    const { s } = store(); s.choose('look', 'monarch', monarch); s.choose('look', 'monarch_skin', monarch_skin);
    if (monarch_hair) assert.equal(s.choose('look', 'monarch_hair', monarch_hair), true);
    if (monarch_robe) assert.equal(s.choose('look', 'monarch_robe', monarch_robe), true);
    const e = SET.engineInput(s.now(), m.K.basePack(), 600000), what = [monarch, monarch_skin, monarch_hair, monarch_robe].join(' ');
    assert.equal(e.patron.id, monarch);
    const got = court(m, e.patron.id, e.patron.skin, e.patron.hair, e.patron.robe, true).join('\n'), own = m.KW.scenes.court.drawn(monarch);
    assert.ok(got.length > 0);
    for (const c of faceColours(monarch_skin)) assert.ok(got.includes(c), what + ' skin ' + c);
    for (const c of monarch_hair ? hairOf(monarch_hair).bands : own.hair) assert.ok(got.includes(c), what + ' hair ' + c);
    for (const c of monarch_robe ? robeOf(monarch_robe).bands : own.robe) assert.ok(got.includes(c), what + ' robe ' + c);
    assert.ok(!/NaN|undefined/.test(got), what + ' draws no broken colour');
    n++;
  }
  assert.equal(n, 3 * 6 * 7 * 7);
});

/* ---- The gear --------------------------------------------------------------------------------- */

/* The gear keys and the slot each fills, with the base pack's prefix: the contract's value "long"
   of hair_style is kw.base/hair.long, "shoes" of feet kw.base/boots.shoes. */
const GEAR = { hair_style: 'hair.', helmet: 'helm.', plume_style: 'plume.', body: 'torso.', shoulders: 'pauldrons.', arms: 'arms.', hands: 'gauntlets.', legs: 'legs.', feet: 'boots.', back: 'back.' };
const SLOT = { hair_style: 'hair', helmet: 'helmet', plume_style: 'plume', body: 'torso', shoulders: 'pauldrons', arms: 'arms', hands: 'gauntlets', legs: 'legs', feet: 'boots', back: 'back' };

test('every gear value names an item of the base pack in its slot, and the page\'s own are the base pack\'s defaults', () => {
  const O = SET.ONE_OF.look, own = SET.builtIn(PACK).look;
  for (const k of Object.keys(GEAR)) {
    for (const v of O[k]) {
      if (v === 'none') { assert.equal(k, 'back'); continue; }
      const it = PACK.items[GEAR[k] + v];
      assert.ok(it, k + ' ' + v + ' is an item of the base pack');
      assert.equal(it.slot, SLOT[k], k + ' ' + v);
    }
    // the page's own is the pack's default, and back nothing, which the pack's defaults leave out
    assert.equal(k === 'back' ? 'none' : GEAR[k] + own[k], k === 'back' ? own.back : PACK.defaults.items[SLOT[k]], k);
    // and every item of the slot is offered
    const ids = Object.keys(PACK.items).filter(id => PACK.items[id].slot === SLOT[k]).map(id => id.slice(GEAR[k].length)).sort();
    assert.deepEqual(O[k].filter(v => v !== 'none').slice().sort(), ids, k + ': every item of the slot');
  }
  for (const v of O.shield) assert.equal(PACK.items['off.' + v].slot, 'off');
  assert.deepEqual(O.shield, ['heater', 'round', 'kite']);
  assert.deepEqual(Object.keys(SET.WEAPONS), O.weapon);
  for (const w of O.weapon) assert.equal(PACK.items[SET.WEAPONS[w]].grip.kind === 'one', SET.ONE_HANDED.includes(w), w);
});

test('the look carries each gear choice to its slot, the shield only beside a one-handed weapon, and nothing for no back', () => {
  const look = (choices, hooks) => { const { s } = store({ hooks }); for (const [k, v] of Object.entries(choices)) assert.equal(s.choose('look', k, v), true, k + ' ' + v); return SET.knightLook(s.now()); };
  const B = 'kw.base/';
  assert.deepEqual(look({ helmet: 'kettle', plume_style: 'feather', body: 'cuirass', shoulders: 'lames', arms: 'mail', hands: 'leather', legs: 'hose', feet: 'sabatons', back: 'cloak', hair_style: 'long' }),
    { items: { hair: B + 'hair.long', helmet: B + 'helm.kettle', plume: B + 'plume.feather', torso: B + 'torso.cuirass', pauldrons: B + 'pauldrons.lames', arms: B + 'arms.mail',
      gauntlets: B + 'gauntlets.leather', legs: B + 'legs.hose', boots: B + 'boots.sabatons', back: B + 'back.cloak' } });
  // no back, chosen, puts nothing on the back, as the base pack's defaults have nothing there
  assert.deepEqual(look({ back: 'none' }), {});
  // the weapons, each with its shield when one-handed
  assert.deepEqual(look({ weapon: 'longsword' }), { items: { main: B + 'main.longsword' } });
  assert.deepEqual(look({ weapon: 'mace_and_shield' }), { items: { main: B + 'main.mace', off: B + 'off.heater' } });
  assert.deepEqual(look({ weapon: 'mace_and_shield', shield: 'round' }), { items: { main: B + 'main.mace', off: B + 'off.round' } });
  assert.deepEqual(look({ weapon: 'sword_and_shield', shield: 'kite' }), { items: { main: B + 'main.arming', off: B + 'off.kite' } });
  assert.deepEqual(look({ weapon: 'sword_and_shield' }), { items: { main: B + 'main.arming', off: B + 'off.heater' } });
  assert.deepEqual(look({ weapon: 'crossbow' }), { items: { main: B + 'main.crossbow' } });
  // a shield chosen beside a two-handed weapon is kept, carried nowhere, and carried again once the
  // weapon is one-handed
  assert.deepEqual(look({ shield: 'kite' }), {});
  assert.deepEqual(look({ weapon: 'longsword', shield: 'kite' }), { items: { main: B + 'main.longsword' } });
  assert.deepEqual(look({ weapon: 'crossbow', shield: 'kite' }), { items: { main: B + 'main.crossbow' } });
  assert.deepEqual(look({ shield: 'kite' }, { look: { weapon: 'mace_and_shield' } }), { items: { main: B + 'main.mace', off: B + 'off.kite' } });
  // a value the page does not know is refused, and a hook's is ignored with its line
  const { s, lines } = store({ hooks: { look: { helmet: 'great', back: 'wings' } } });
  assert.equal(s.choose('look', 'helmet', 'great'), false);
  assert.equal(s.choose('look', 'shield', 'buckler'), false);
  assert.equal(s.choose('look', 'weapon', 'falchion'), false);
  assert.deepEqual([s.now().values.look.helmet, s.now().values.look.back], ['open', 'none']);
  assert.ok(lines.includes('knightwatcher: settings: look.helmet "great" in the address is ignored: not a value the page knows'));
});

test('the settings screen greys the shield beside a two-handed weapon, and the plume with the mail coif, its colour too unless the long cloak is worn', () => {
  const v = o => Object.assign({}, SET.builtIn(PACK).look, o);
  assert.deepEqual(SET.greyed(v({ weapon: 'sword_and_shield' }), PACK), { shield: '', plume_style: '', plume: '' });
  assert.deepEqual(SET.greyed(v({ weapon: 'mace_and_shield', helmet: 'kettle' }), PACK), { shield: '', plume_style: '', plume: '' });
  const SHIELD = 'A shield is carried only with a one-handed weapon: the sword and shield or the mace and shield.';
  for (const weapon of ['greatsword', 'longsword', 'crossbow']) assert.equal(SET.greyed(v({ weapon }), PACK).shield, SHIELD);
  for (const helmet of ['open', 'kettle', 'bascinet']) assert.equal(SET.greyed(v({ helmet }), PACK).plume_style, '', helmet);
  const COIF = 'The mail coif has no plume mount, so no plume is drawn with it.';
  assert.deepEqual(SET.greyed(v({ weapon: 'mace_and_shield', helmet: 'coif' }), PACK), { shield: '', plume_style: COIF, plume: COIF });
  for (const back of ['none', 'cape']) assert.equal(SET.greyed(v({ helmet: 'coif', back }), PACK).plume, COIF, back);
  assert.deepEqual(SET.greyed(v({ weapon: 'mace_and_shield', helmet: 'coif', back: 'cloak' }), PACK), { shield: '', plume_style: COIF, plume: '' });
  // with no base pack nothing is known of the helmets, and only the shield's rule holds
  assert.deepEqual(SET.greyed(v({ helmet: 'coif' }), null), { shield: SHIELD, plume_style: '', plume: '' });
});

test('the screen\'s and the admin page\'s choices of gear are the base pack\'s, named as it names them', () => {
  assert.deepEqual(SET.itemChoices(PACK, 'weapon'), [{ id: 'greatsword', name: 'Greatsword', sub: 'Two hands' }, { id: 'sword_and_shield', name: 'Sword and shield', sub: 'One hand each' },
    { id: 'longsword', name: 'Longsword', sub: 'Two hands' }, { id: 'mace_and_shield', name: 'Mace and shield', sub: 'One hand each' }, { id: 'crossbow', name: 'Crossbow', sub: 'Two hands' }]);
  const names = k => SET.itemChoices(PACK, k).map(c => c.name);
  assert.deepEqual(names('shield'), ['Heater shield of the watch', 'Round shield', 'Kite shield']);
  assert.deepEqual(names('helmet'), ['Open helm', 'Kettle hat', 'Mail coif', 'Bascinet']);
  assert.deepEqual(names('plume_style'), ['Crest', 'Tall feather', 'Horsehair']);
  assert.deepEqual(names('body'), ['Tabard of the watch', 'Breastplate', 'Quilted gambeson']);
  assert.deepEqual(names('shoulders'), ['Plate pauldrons', 'Layered spaulders', 'Leather pauldrons']);
  assert.deepEqual(names('arms'), ['Plate arms', 'Mail sleeves', 'Padded sleeves']);
  assert.deepEqual(names('hands'), ['Plate gauntlets', 'Leather gloves', 'Mail mittens']);
  assert.deepEqual(names('legs'), ['Plate greaves', 'Mail chausses', 'Padded hose']);
  assert.deepEqual(names('feet'), ['Riding boots', 'Sabatons', 'Turnshoes']);
  assert.deepEqual(names('back'), ['Nothing', 'Long cloak', 'Short cape']);
  assert.deepEqual(names('hair_style'), ['Short crop', 'Tied back', 'Curls', 'Long', 'Close crop', 'Buzzcut']);
  // a base pack without an item offers only what it draws, as a fork's might
  const fewer = JSON.parse(JSON.stringify(PACK)); delete fewer.items['helm.coif']; delete fewer.items['main.mace'];
  assert.deepEqual(SET.itemChoices(fewer, 'helmet').map(c => c.id), ['open', 'kettle', 'bascinet']);
  assert.deepEqual(SET.itemChoices(fewer, 'weapon').map(c => c.id), ['greatsword', 'sword_and_shield', 'longsword', 'crossbow']);
  assert.deepEqual(SET.itemChoices(null, 'back').map(c => c.id), ['none']);
});

test('every gear choice renders on every build with each kind of weapon, from the base pack, through the settings, within the caps', () => {
  const m = load(), lib = [PK.read(SIGN.withoutSig(PACK_TEXT), { allowUnsigned: true })], O = SET.ONE_OF.look;
  let n = 0;
  for (const build of O.build) for (const k of ['shield', 'helmet', 'plume_style', 'body', 'shoulders', 'arms', 'hands', 'legs', 'feet', 'back', 'hair_style']) for (const v of O[k]) {
    // with a two-handed weapon and a one-handed one in turn; a shield beside the mace, the long cloak
    // with a gold plume to show its colour
    const weapon = k === 'shield' ? 'mace_and_shield' : n % 2 ? 'longsword' : 'mace_and_shield', plume = 'gold';
    const { s } = store();
    for (const [kk, vv] of Object.entries({ build, weapon, plume, [k]: v })) assert.equal(s.choose('look', kk, vv), true, kk + ' ' + vv);
    const look = SET.knightLook(s.now()), what = JSON.stringify(look), st = m.K.look(look);
    assert.equal(st.source, 'pack', what);
    assert.deepEqual(plain(st.refused), [], what);
    assert.deepEqual(plain(st.fallbacks).filter(f => f.reason !== 'not set'), [], what);
    const drawn = drawAll(m);
    assert.equal(m.K.source, 'pack', what + ': nothing threw while drawing');
    assert.ok(!/NaN|undefined/.test(drawn), what + ' draws no broken number or colour');
    if (k === 'back' && v === 'cloak') assert.ok(drawn.includes(PACK.swatches.plume.gold.entries['2']), what + ': the cloak in the plume\'s colour');
    const L = PK.resolve(lib, look);
    assert.ok(L.shapes <= PK.LIMITS.lookShapes && L.cost <= PK.LIMITS.lookCost, what + ' within the caps');
    n++;
  }
  assert.equal(n, 3 * (3 + 4 + 3 + 3 + 3 + 3 + 3 + 3 + 3 + 3 + 6));
});

test('the status page links to the source, as the AGPL asks of a page used over a network', () => {
  assert.equal(SET.SOURCE, 'https://github.com/knightwatcher-io/knightwatcher');
  // the Version entry ends with the link, opened beside the display rather than in its place
  const text = fs.readFileSync(path.join(WEB, 'js/settings.js'), 'utf8');
  const version = text.slice(text.indexOf("stat('Version'"), text.indexOf("stat('State file'"));
  assert.match(version, /const src = el\('a', '', 'Source code \(AGPL-3\.0\)'\); src\.href = SOURCE; src\.target = '_blank'; src\.rel = 'noopener noreferrer';/);
  assert.match(version, /line\(dd, 'quiet', ''\)\.appendChild\(src\);/);
});

test('the status page says whether the usage counts are on, read only, and how .env changes it', () => {
  const on = SET.usageLines({ analytics: true }, 'live'), off = SET.usageLines({ analytics: false }, 'live');
  assert.match(on[0][1], /^On\./); assert.match(on[1][1], /KW_ANALYTICS=off in \.env/);
  assert.match(off[0][1], /^Off\./); assert.match(off[1][1], /KW_ANALYTICS=on in \.env/);
  assert.deepEqual(SET.usageLines({ analytics: null }, 'live'), [['quiet', 'Not known: the state file does not say.']]);
  assert.deepEqual(SET.usageLines(null, 'demo'), [['quiet', 'Not known. The display is showing the demo.']]);
  assert.deepEqual(SET.usageLines(null, 'wait'), [['quiet', 'Not known yet.']]);
  // the store has no setting for it: no switch on the display
  const { s } = store();
  assert.equal(s.choose('analytics', 'on', false), false);
  assert.ok(!Object.keys(SET.SCHEMA).includes('analytics'));
});

test('the status page\'s Server entry gives the last backup in the display\'s clock, the containers and the adverts, which the wall shows only with Server details on', () => {
  const now = new Date(2026, 11, 3, 14, 5).getTime(), at = (d, h, m) => new Date(2026, 11, d, h, m).getTime();
  const lines = (server, hours = 24) => SET.serverLines({ server }, 'live', hours, now);
  assert.deepEqual(lines({ backup: at(3, 3, 12), running: 29, blocked: 4812 }), [['', 'Last backup 03:12.'], ['', '29 containers running.'], ['', '4,812 adverts blocked today.']]);
  // the backup in the 12-hour clock, and its date when that is not today's; one of each
  assert.deepEqual(lines({ backup: at(2, 3, 12), running: 1, blocked: 1 }, 12), [['', 'Last backup 2 Dec, 3:12 AM.'], ['', '1 container running.'], ['', '1 advert blocked today.']]);
  // each line while the collector has the reading, and a word when it has none
  assert.deepEqual(lines({ backup: null, running: 0, blocked: null }), [['', '0 containers running.']]);
  assert.deepEqual(lines({ backup: null, running: null, blocked: null }), [['quiet', 'Nothing to show yet.']]);
  assert.deepEqual(SET.serverLines(null, 'demo', 24, now), [['quiet', 'Not known. The display is showing the demo.']]);
  assert.deepEqual(SET.serverLines(null, 'wait', 24, now), [['quiet', 'Not known yet.']]);
  // after Sources, before the weather
  const text = fs.readFileSync(path.join(WEB, 'js/settings.js'), 'utf8');
  assert.ok(text.indexOf("stat('Sources'") < text.indexOf("stat('Server'") && text.indexOf("stat('Server'") < text.indexOf("stat('Weather'"));
});

test('the status page lists the conditions active now first, worst first, with when each began, and ends with where to look when something is off', () => {
  const now = new Date(2026, 11, 3, 14, 5).getTime(), at = (d, h, m) => new Date(2026, 11, d, h, m).getTime();
  const view = { active: [
    { file: 'wan_down', id: 'wan_down', level: 'critical', st: 'crit', hl: 'WAN DOWN', since: at(3, 13, 58) },
    { file: 'disk_full', id: 'disk_full', level: 'warning', st: 'warn', hl: 'VAULT FULL', since: at(1, 21, 30) },
    { file: 'check:ups', id: 'cpu_hot', level: 'warning', st: 'warn', hl: '', since: null },
    { file: 'night', id: 'night', level: 'sleep', st: 'sleep', hl: 'NIGHT', since: at(3, 0, 4) }] };
  assert.deepEqual(plain(SET.activeLines(view, 'live', 24, now)), { lines: [], items: [
    ['crit', 'WAN DOWN, since 13:58'], ['warn', 'VAULT FULL, since 1 Dec, 21:30'], ['warn', 'check:ups'], ['sleep', 'NIGHT, since 00:04']] });
  assert.deepEqual(plain(SET.activeLines(view, 'live', 12, now)).items[0], ['crit', 'WAN DOWN, since 1:58 PM']);
  assert.deepEqual(plain(SET.activeLines({ active: [] }, 'live', 24, now)), { lines: [['ok', 'None.']], items: [] });
  assert.deepEqual(plain(SET.activeLines(null, 'wait', 24, now)), { lines: [['quiet', 'None known yet.']], items: [] });
  assert.deepEqual(plain(SET.activeLines(null, 'demo', 24, now)), { lines: [['quiet', 'Not known. The display is showing the demo.']], items: [] });
  // from a real file: the order and the words map gives
  const v = ST.map(Object.assign(JSON.parse(JSON.stringify(FIXTURE)), { generated_at: new Date(now).toISOString(), interval_s: 30,
    conditions: [{ id: 'attack', level: 'critical', since: new Date(at(3, 14, 1)).toISOString(), headline: 'UNDER ATTACK', detail: '' },
      { id: 'disk_full', level: 'warning', since: new Date(at(3, 9, 0)).toISOString(), headline: 'VAULT FULL', detail: '' }] }), now);
  assert.deepEqual(plain(SET.activeLines(v, 'live', 24, now)).items, [['crit', 'UNDER ATTACK, since 14:01'], ['warn', 'VAULT FULL, since 09:00']]);
  // not live on that file, held or under NO SIGNAL: when the report was written comes first, quietly
  const old = Object.assign({ generatedAt: at(3, 13, 59), intervalS: 10 }, view);
  for (const last of [{ kind: 'silent', problem: 'stale', at: at(3, 13, 59) }, { kind: 'hold', problem: 'unreachable', at: null }]) {
    const a = plain(SET.activeLines(old, 'live', 24, now, last));
    assert.deepEqual(a.lines, [['quiet', 'As of 13:59, the last report.']]);
    assert.equal(a.items.length, 4);
  }
  const silent = { kind: 'silent', problem: 'stale', at: at(2, 21, 30) };
  assert.deepEqual(plain(SET.activeLines({ generatedAt: at(2, 21, 30), active: [] }, 'live', 12, now, silent)).lines, [['quiet', 'As of 2 Dec, 9:30 PM, the last report.'], ['quiet', 'None.']]);
  assert.deepEqual(plain(SET.activeLines(old, 'live', 24, now, { kind: 'live', problem: '', at: old.generatedAt })).lines, []);
  // a first answer that was read but not usable is not "none yet"
  assert.deepEqual(plain(SET.activeLines(null, 'wait', 24, now, silent)).lines, [['quiet', 'Not known: the last report is stale.']]);
  assert.deepEqual(plain(SET.activeLines(null, 'wait', 24, now, { kind: 'wait', problem: 'unreachable', at: null })).lines, [['quiet', 'None known yet.']]);
  const said = (v, last, mode) => plain(SET.fileLines(v, mode || 'wait', 24, now, last));
  assert.deepEqual(said(null, silent), [['warn', 'Read, but stale: last written 2 Dec, 21:30.']]);
  assert.deepEqual(said(null, { kind: 'silent', problem: 'malformed', at: null }), [['warn', 'Fetched, but it cannot be read.']]);
  assert.deepEqual(said(null, { kind: 'silent', problem: 'schema', at: null }), [['warn', 'Read, but it is of another version than this page knows.']]);
  assert.deepEqual(said(null, null), [['warn', 'None read yet.']]);
  assert.deepEqual(said(null, null, 'demo'), [['quiet', 'None. The display is showing the demo, on invented data.']]);
  assert.deepEqual(said(old, { kind: 'live', problem: '', at: old.generatedAt }), [['quiet', 'The collector writes it every 10 seconds.']]);
  assert.deepEqual(said(old, { kind: 'silent', problem: 'stale', at: old.generatedAt }), [['warn', 'It is stale.'], ['quiet', 'The collector was writing it every 10 seconds.']]);
  assert.equal(said(old, { kind: 'hold', problem: 'unreachable', at: null })[0][1], 'The last fetch of it failed.');
  // first on the page, and the help line last, as plain text that opens nothing
  const text = fs.readFileSync(path.join(WEB, 'js/settings.js'), 'utf8'), page = text.slice(text.indexOf("status: { label: 'Status'"), text.indexOf('function fresh()'));
  assert.ok(page.indexOf("stat('Active now'") < page.indexOf("stat('Version'"));
  assert.equal(SET.HELP_LINE, 'When something is off: knightwatcher.io/docs/install/#when-something-is-off');
  assert.match(page, /list\.appendChild\(el\('p', 'kws-line kws-calm', HELP_LINE\)\);\n {6}\} \}/);
});

test('whether the settings have been opened on this display is kept in its storage, and in memory where that refuses', () => {
  // each page its own copy of settings.js, as each load of the page has
  const page = () => { const box = vm.createContext({ window: {}, console }); vm.runInContext(fs.readFileSync(path.join(WEB, 'js/settings.js'), 'utf8'), box); return box.window.KW.settings; };
  const st = storage(), first = page();
  assert.equal(first.OPENED_KEY, 'kw-settings-opened');
  assert.equal(first.wasOpened(st.get), false);
  first.markOpened(st.get);
  assert.equal(st.m.get('kw-settings-opened'), '1');
  assert.equal(first.wasOpened(st.get), true);
  // the next load of the page in the same browser reads it from the storage; another browser has not
  assert.equal(page().wasOpened(st.get), true);
  assert.equal(page().wasOpened(storage().get), false);
  // refused storage: false until it is opened, then true for the rest of that page
  const refused = page(), no = storage(undefined, { getThrows: true, setThrows: true }).get;
  assert.equal(refused.wasOpened(no), false);
  refused.markOpened(no);
  assert.equal(refused.wasOpened(no), true);
  assert.equal(page().wasOpened(no), false);
});

/* ---- The weather: the lightning flash and the status page ----------------------------------------- */

test('the lightning flash comes from each level in turn: lt= in the address, the saved choice, the state file, the page\'s own on', () => {
  const level = (hook, own, file) => {
    const st = storage(own === undefined ? undefined : saved({ display: { lightning: own } }));
    const { s, lines } = store({ storage: st, hooks: hook === undefined ? undefined : { display: { lightning: hook } } });
    if (file !== undefined) s.defaults({ display: { lightning: file } });
    const r = s.now();
    return [r.values.display.lightning, r.from.display.lightning, lines.length];
  };
  assert.deepEqual(level(), [true, 'built-in', 0]);
  assert.deepEqual(level(undefined, undefined, false), [false, 'defaults', 0]);
  assert.deepEqual(level(undefined, true, false), [true, 'saved', 0]);
  assert.deepEqual(level(false, true, true), [false, 'hook', 0]);
  // a value a level does not know falls to the next, with a line: "off" is lt=off only once main.js reads it
  assert.deepEqual(level('maybe', 'off', false), [false, 'defaults', 2]);
  const { s, lines } = store({ hooks: { display: { lightning: 'maybe' } } });
  s.now();
  assert.ok(lines.some(l => l.includes('display.lightning "maybe" in the address')), lines.join('\n'));
  // chosen on the screen, it is saved as the other display settings are
  const st = storage(), a = store({ storage: st });
  assert.equal(a.s.choose('display', 'lightning', false), true);
  assert.equal(a.s.choose('display', 'lightning', 'off'), false);
  assert.deepEqual(JSON.parse(st.m.get(SET.KEY)).display, { lightning: false });
  // the Display page offers it beside the helmet, under the schema's label
  const text = fs.readFileSync(path.join(WEB, 'js/settings.js'), 'utf8');
  assert.match(text, /row\('lightning', 'Lightning flash', \[\{ id: true, chip: 'On'/);
  assert.match(text, /choose\('display', 'lightning'\), hookNote\(r, 'display', 'lightning'\)/);
});

test('the seasons come from each level in turn: se= in the address, the saved choice, the state file, the page\'s own on', () => {
  const level = (hook, own, file) => {
    const st = storage(own === undefined ? undefined : saved({ display: { seasons: own } }));
    const { s, lines } = store({ storage: st, hooks: hook === undefined ? undefined : { display: { seasons: hook } } });
    if (file !== undefined) s.defaults({ display: { seasons: file } });
    const r = s.now();
    return [r.values.display.seasons, r.from.display.seasons, lines.length];
  };
  assert.deepEqual(level(), [true, 'built-in', 0]);
  assert.deepEqual(level(undefined, undefined, false), [false, 'defaults', 0]);
  assert.deepEqual(level(undefined, true, false), [true, 'saved', 0]);
  assert.deepEqual(level(false, true, true), [false, 'hook', 0]);
  assert.deepEqual(level('maybe', 'off', false), [false, 'defaults', 2]);
  // chosen on the screen, it is saved as the other display settings are
  const st = storage(), a = store({ storage: st });
  assert.equal(a.s.choose('display', 'seasons', false), true);
  assert.equal(a.s.choose('display', 'seasons', 'off'), false);
  assert.deepEqual(JSON.parse(st.m.get(SET.KEY)).display, { seasons: false });
  // the Display page offers it after the lightning flash, under the schema's label
  const text = fs.readFileSync(path.join(WEB, 'js/settings.js'), 'utf8');
  assert.match(text, /row\('seasons', 'Seasons', \[\{ id: true, chip: 'On'/);
  assert.match(text, /choose\('display', 'seasons'\), hookNote\(r, 'display', 'seasons'\)/);
});

test('the temperature\'s unit comes from each level in turn: tu= in the address, the saved choice, the state file, the page\'s own Celsius', () => {
  const level = (hook, own, file) => {
    const st = storage(own === undefined ? undefined : saved({ display: { temperature: own } }));
    const { s, lines } = store({ storage: st, hooks: hook === undefined ? undefined : { display: { temperature: hook } } });
    if (file !== undefined) s.defaults({ display: { temperature: file } });
    const r = s.now();
    return [r.values.display.temperature, r.from.display.temperature, lines.length];
  };
  assert.deepEqual(level(), ['celsius', 'built-in', 0]);
  assert.deepEqual(level(undefined, undefined, 'fahrenheit'), ['fahrenheit', 'defaults', 0]);
  assert.deepEqual(level(undefined, 'celsius', 'fahrenheit'), ['celsius', 'saved', 0]);
  assert.deepEqual(level('fahrenheit', 'celsius', 'celsius'), ['fahrenheit', 'hook', 0]);
  // a value a level does not know falls to the next, with a line: "f" is tu=f only once main.js reads it
  assert.deepEqual(level('kelvin', 'f', 'fahrenheit'), ['fahrenheit', 'defaults', 2]);
  const { s, lines } = store({ hooks: { display: { temperature: 'kelvin' } } });
  s.now();
  assert.ok(lines.some(l => l.includes('display.temperature "kelvin" in the address')), lines.join('\n'));
  // chosen on the screen, it is saved as the other display settings are
  const st = storage(), a = store({ storage: st });
  assert.equal(a.s.choose('display', 'temperature', 'fahrenheit'), true);
  assert.equal(a.s.choose('display', 'temperature', 'kelvin'), false);
  assert.deepEqual(JSON.parse(st.m.get(SET.KEY)).display, { temperature: 'fahrenheit' });
  // the Display page offers it after the clock, under the schema's label, and its reset button names it
  const text = fs.readFileSync(path.join(WEB, 'js/settings.js'), 'utf8');
  assert.match(text, /row\('temperature', 'Temperature', \[\{ id: 'celsius', chip: '7\\u00b0C', name: 'Celsius', kind: 'text' \}, \{ id: 'fahrenheit', chip: '45\\u00b0F', name: 'Fahrenheit', kind: 'text' \}\]/);
  assert.match(text, /choose\('display', 'temperature'\), hookNote\(r, 'display', 'temperature'\)/);
  assert.ok(text.indexOf("row('clock', 'Clock'") < text.indexOf("row('temperature', 'Temperature'") && text.indexOf("row('temperature', 'Temperature'") < text.indexOf("row('helmet_indoors'"));
  assert.match(text, /reset\('display', \{[^}]*displayWords\(/);
  const own = { headline: 'medium', clock: 24, temperature: 'celsius', server_details: false, helmet_indoors: false, lightning: true, seasons: true, ...SWITCHES };
  assert.equal(SET.displayWords(own), 'a medium headline, a 24-hour clock, the helmet off indoors, the lightning flash on, the seasons on, the temperature in Celsius and the server details off');
  assert.equal(SET.displayWords(Object.assign({}, own, { headline: 'large', clock: 12, temperature: 'fahrenheit', helmet_indoors: true, lightning: false, seasons: false, server_details: true })),
    'a large headline, a 12-hour clock, the helmet on indoors, the lightning flash off, the seasons off, the temperature in Fahrenheit and the server details on');
});

test('Server details comes from each level in turn, off by default, and has its row after the temperature and a word in the reset', () => {
  const level = (hook, own, file) => {
    const st = storage(own === undefined ? undefined : saved({ display: { server_details: own } }));
    const { s, lines } = store({ storage: st, hooks: hook === undefined ? undefined : { display: { server_details: hook } } });
    if (file !== undefined) s.defaults({ display: { server_details: file } });
    const r = s.now();
    return [r.values.display.server_details, r.from.display.server_details, lines.length];
  };
  assert.deepEqual(level(), [false, 'built-in', 0]);
  assert.deepEqual(level(undefined, undefined, true), [true, 'defaults', 0]);
  assert.deepEqual(level(undefined, false, true), [false, 'saved', 0]);
  assert.deepEqual(level(true, false, false), [true, 'hook', 0]);
  // sd= with a value main.js cannot read reaches the store as it is, which refuses it with a line
  assert.deepEqual(level('maybe', undefined, true), [true, 'defaults', 1]);
  const st = storage(), a = store({ storage: st });
  assert.equal(a.s.choose('display', 'server_details', true), true);
  assert.deepEqual(JSON.parse(st.m.get(SET.KEY)).display, { server_details: true });
  // the Display page offers it after the temperature, Off then On, in the draft's words
  const text = fs.readFileSync(path.join(WEB, 'js/settings.js'), 'utf8'), at = text.indexOf("row('server_details', 'Server details'");
  assert.ok(text.indexOf("row('temperature', 'Temperature'") < at && at < text.indexOf("row('helmet_indoors'"));
  assert.match(text.slice(at), /^row\('server_details', 'Server details', \[\{ id: false, chip: 'Off', name: 'The time and the weather alone', kind: 'text' \},\s+\{ id: true, chip: 'On', name: 'Also the last backup, the containers and the blocked adverts', kind: 'text' \}\]/);
  assert.match(text, /choose\('display', 'server_details'\), hookNote\(r, 'display', 'server_details'\)/);
  assert.deepEqual(SET.DISPLAY_PAGES.display.slice(0, 4), ['headline', 'clock', 'temperature', 'server_details']);
});

test('the status page\'s Weather entry gives the temperature in the display\'s unit and rain on the way in its clock, while the reading is fresh', () => {
  const at = new Date(2026, 11, 3, 14).getTime(), now = at + 5 * 60000, rainAt = new Date(2026, 11, 3, 16).getTime();
  const view = over => ({ weather: Object.assign({ at, now: 'rain', wind: 'breezy', code: 61, kmh: 22, sun: ST.sunDay(at), tempC: 7.4, rain: { what: 'rain', at: rainAt }, rainKnown: true }, over) });
  const lines = (v, hours = 24, unit = 'celsius', t = now) => SET.weatherLines(v, 'live', hours, ST.skyOf(v, t), t, unit).map(l => l[1]);
  assert.deepEqual(lines(view()), ['Rain, breezy (22 km/h), 7°C, as of 14:00.', 'Rain on the way at 16:00.', 'Sunrise 07:47, sunset 15:53.']);
  assert.deepEqual(lines(view(), 12, 'fahrenheit'), ['Rain, breezy (22 km/h), 45°F, as of 2:00 PM.', 'Rain on the way at 4:00 PM.', 'Sunrise 7:47 AM, sunset 3:53 PM.']);
  for (const what of ['snow', 'sleet']) assert.equal(lines(view({ rain: { what, at: rainAt } }), 12)[1], SET.RAIN_WORDS[what] + ' on the way at 4:00 PM.');
  assert.deepEqual(plain(SET.RAIN_WORDS), { rain: 'Rain', snow: 'Snow', sleet: 'Sleet' });
  assert.equal(lines(view({ rain: null }))[1], 'No rain, snow or sleet on the way today.');
  // no temperature in the reading, and a collector from before both: the lines as they were
  assert.equal(lines(view({ tempC: null }))[0], 'Rain, breezy (22 km/h), as of 14:00.');
  assert.deepEqual(lines(view({ tempC: null, rain: null, rainKnown: false })), ['Rain, breezy (22 km/h), as of 14:00.', 'Sunrise 07:47, sunset 15:53.']);
  assert.equal(lines(view({ tempC: -0.4 }), 24, 'fahrenheit')[0], 'Rain, breezy (22 km/h), 31°F, as of 14:00.');
  // stale either way: the temperature not shown and no rain on the way
  for (const t of [at + 2 * 3600000 + 1, at - 2 * 3600000 - 1]) {
    const l = SET.weatherLines(view(), 'live', 24, ST.skyOf(view(), t), t, 'celsius');
    assert.deepEqual(l.slice(1, 2), [['warn', 'Weather from more than two hours ago is not drawn, and its temperature is not shown.']]);
    assert.equal(l.length, 3);
  }
  // the entry is given the display's unit beside its clock
  const text = fs.readFileSync(path.join(WEB, 'js/settings.js'), 'utf8');
  assert.match(text, /weatherLines\(view, info\.mode, shown\.clock, sky, now, shown\.temperature\)/);
});

test('the status page\'s Weather entry: off, the reading in the display\'s clock, the sun times, the stale line and the credit', () => {
  const at = new Date(2026, 11, 3, 14).getTime(), now = at + 5 * 60000;
  const view = over => ({ weather: Object.assign({ at, now: 'rain', wind: 'breezy', code: 61, kmh: 22, sun: ST.sunDay(at) }, over) });
  const lines = (v, hours = 24, t = now, mode = 'live') => SET.weatherLines(v, mode, hours, v ? ST.skyOf(v, t) : null, t);
  assert.deepEqual(lines(null, 24, now, 'demo'), [['quiet', 'Not known. The display is showing the demo.']]);
  assert.deepEqual(lines(null, 24, now, 'wait'), [['quiet', 'Not known yet.']]);
  assert.deepEqual(lines({ weather: null }), [['', 'Off. The sky is night, as the collector reads no weather.']]);
  // a section the page refused for a breach of the contract is not said to be off
  assert.deepEqual(lines({ weather: null, weatherRefused: true }), [['warn', 'Refused: the state file\'s weather breaks the contract, so the sky is night.']]);
  assert.deepEqual(lines(view()), [['', 'Rain, breezy (22 km/h), as of 14:00.'], ['', 'Sunrise 07:47, sunset 15:53.']]);
  assert.deepEqual(lines(view(), 12), [['', 'Rain, breezy (22 km/h), as of 2:00 PM.'], ['', 'Sunrise 7:47 AM, sunset 3:53 PM.']]);
  // more than two hours from the display's clock, either way
  assert.deepEqual(lines(view(), 24, at + 2 * 3600000).length, 2);
  for (const t of [at + 2 * 3600000 + 1, at - 2 * 3600000 - 1]) assert.deepEqual(lines(view(), 24, t)[1], ['warn', 'Weather from more than two hours ago is not drawn, and its temperature is not shown.']);
  // an unknown code, a wind the page does not know, and no reading yet
  assert.equal(lines(view({ now: null, code: 42 }))[0][1], 'Not known (weather code 42), breezy (22 km/h), as of 14:00.');
  assert.equal(lines(view({ wind: null }))[0][1], 'Rain, wind not known (22 km/h), as of 14:00.');
  assert.deepEqual(lines(view({ at: null, now: null, wind: null, code: null, kmh: null }))[0], ['quiet', 'No reading of the weather yet.']);
  // a day the sun does not rise or set is found by its place in the list; a list that has run out, or none, is night
  const days = ST.sunDay(at).map(p => p.slice());
  days[1] = [null, null]; assert.equal(lines(view({ sun: days }))[1][1], 'The sun does not rise or set today.');
  days[1] = [null, days[2][1] - 864e5]; assert.equal(lines(view({ sun: days }))[1][1], 'No sunrise today, sunset 15:53.');
  days[1] = [days[2][0] - 864e5, null]; assert.equal(lines(view({ sun: days }))[1][1], 'Sunrise 07:47, no sunset today.');
  for (const sun of [null, ST.sunDay(at - 10 * 864e5)]) assert.deepEqual(lines(view({ sun }))[1], ['quiet', 'No sun times for today, so the sky is night.']);
  // the words for every state and wind the page knows
  assert.deepEqual(Object.keys(SET.WEATHER_WORDS), ST.SKY_STATES);
  assert.deepEqual(Object.values(SET.WEATHER_WORDS), ['Clear', 'Cloud', 'Overcast', 'Fog', 'Drizzle', 'Rain', 'Heavy rain', 'Sleet', 'Snow', 'Thunder']);
  assert.deepEqual(Object.values(SET.WIND_WORDS), ['calm', 'breezy', 'strong']);
  // the credit, shown whenever the source is on, its links opened beside the display as the source code's is
  assert.deepEqual([SET.weatherOn(view()), SET.weatherOn({ weather: null }), SET.weatherOn(null)], [true, false, false]);
  assert.deepEqual(plain(SET.WEATHER_CREDIT), { text: 'Weather data by ', name: 'Open-Meteo.com', url: 'https://open-meteo.com/', licence: 'CC BY 4.0', licenceUrl: 'https://creativecommons.org/licenses/by/4.0/' });
  const text = fs.readFileSync(path.join(WEB, 'js/settings.js'), 'utf8'), entry = text.slice(text.indexOf("stat('Weather'"), text.indexOf("stat('Usage counts'"));
  assert.ok(text.indexOf("stat('Sources'") < text.indexOf("stat('Weather'") && entry.length > 0, 'after Sources, before Usage counts');
  assert.match(entry, /if \(!creditOn\(view\)\) return;/);
  assert.deepEqual([SET.creditOn(view()), SET.creditOn({ weather: null, weatherRefused: true }), SET.creditOn({ weather: null }), SET.creditOn(null)], [true, true, false, false]);
  assert.match(entry, /a\.target = '_blank'; a\.rel = 'noopener noreferrer';/);
  assert.match(entry, /p\.appendChild\(link\(C\.name, C\.url\)\); p\.appendChild\(document\.createTextNode\(', '\)\); p\.appendChild\(link\(C\.licence, C\.licenceUrl\)\);/);
});

/* ---- The keep: the household's decorations in each world ----------------------------------------- */

/* The screen's parts, KW.settings.screen, from settings.js run with a document, each result made a
   plain value of this realm. */
const SCREEN = (() => {
  const box = vm.createContext({ window: {}, document: {}, console: { info() {}, warn() {} } });
  // pack.js before it, as the page loads them: it says which places hang what they hold
  for (const f of ['js/pack.js', 'js/settings.js']) vm.runInContext(fs.readFileSync(path.join(WEB, f), 'utf8'), box, { filename: f });
  const scr = box.window.KW.settings.screen;
  return new Proxy(scr, { get: (o, k) => (typeof o[k] === 'function' ? (...a) => { const v = o[k](...a); return v === undefined ? v : plain(v); } : o[k]) });
})();
const D = d => 'kw.medieval/' + d;
/* The medieval world's decorations as its pack gives them: the eight it owns and its layout. */
const OWNS = ['banner', 'shield', 'horn', 'lantern', 'herbs', 'candle', 'cask', 'hanging'].map(D);
const LAYOUT = { battlement: { decor1: D('lantern') }, camp: { decor1: D('horn') }, yard: { decor1: D('banner') }, house: { decor1: D('shield') }, smithy: { decor1: D('herbs') } };
const MEDIEVAL_W = { free: OWNS, layout: LAYOUT };

test('the keep is cleaned by the server\'s rules, entry by entry, each thing left out with a line and the rest kept', () => {
  const lines = [], clean = raw => { lines.length = 0; return plain(SET.clean('keep', raw, 'saved', [], l => lines.push(l), null)); };
  const ok = { medieval: { placed: { camp: { decor2: D('cask') }, 'kw.example/lodge': { decor1: D('horn') } }, away: [D('shield')] }, 'kw.example/world.winter': {} };
  assert.deepEqual(clean(ok), { medieval: ok.medieval, 'kw.example/world.winter': { placed: {}, away: [] } });
  assert.deepEqual(lines, []);
  // a world that is not one; an entry that is not an object; a key of neither kind
  assert.deepEqual(clean({ 'World X': {}, medieval: 3 }), {});
  assert.equal(lines.length, 2);
  assert.match(lines[0], /keep\.World X .* is ignored: not a world: medieval or "<pack>\/<world>"/);
  assert.deepEqual(clean({ medieval: { layout: {}, away: [] } }), { medieval: { placed: {}, away: [] } });
  assert.match(lines[0], /keep\.medieval\.layout .* is ignored: not a key of the keep: placed or away/);
  // a scene or a place that is not a name, a value that is not a long name: that entry alone
  assert.deepEqual(clean({ medieval: { placed: { 'Camp!': { decor1: D('horn') }, camp: { 'Decor 1': D('horn'), decor1: 'horn', decor2: D('banner') } } } }),
    { medieval: { placed: { camp: { decor2: D('banner') } }, away: [] } });
  assert.deepEqual(lines.map(l => l.replace(/^.* is ignored: /, '')), ['not a scene\'s name', 'not a place\'s id', 'not a decoration\'s long name, "<pack>/<decoration>"']);
  // placed twice, listed twice, both placed and away: the first kept
  assert.deepEqual(clean({ medieval: { placed: { camp: { decor1: D('horn') }, yard: { decor2: D('horn') } }, away: [D('banner'), D('banner'), D('horn')] } }),
    { medieval: { placed: { camp: { decor1: D('horn') } }, away: [D('banner')] } });
  assert.deepEqual(lines.map(l => l.replace(/^.* is ignored: /, '')), ['it is placed already', 'it is listed twice', 'it is placed']);
  // the limits: 16 worlds, 32 scenes, 16 places, 128 away
  const many = (n, f) => Object.fromEntries(Array.from({ length: n }, (_, i) => f(i)));
  assert.equal(Object.keys(clean(many(17, i => ['kw.example/world.w' + i, {}]))).length, 16);
  assert.equal(Object.keys(clean({ medieval: { placed: many(33, i => ['s' + i, { decor1: D('d' + i) }]) } }).medieval.placed).length, 32);
  assert.equal(Object.keys(clean({ medieval: { placed: { camp: many(17, i => ['p' + i, D('d' + i)]) } } }).medieval.placed.camp).length, 16);
  assert.equal(clean({ medieval: { away: Array.from({ length: 129 }, (_, i) => D('d' + i)) } }).medieval.away.length, 128);
  assert.deepEqual(SET.KEEP, { worlds: 16, scenes: 32, places: 16, away: 128 });
  assert.deepEqual(SET.SECTIONS, ['look', 'display', 'quiet', 'scenes', 'economy', 'keep', 'wishes', 'dates']);
  assert.deepEqual(SET.LEVEL_SECTIONS, ['look', 'display', 'quiet', 'scenes', 'economy']);
});

test('the store gives the saved keep, cleaned, beside what the display shows; a change of the keep alone tells the listeners with false', () => {
  const st = storage(saved({ look: { skin: 'deep' }, keep: { medieval: { placed: { camp: { decor2: D('cask') } }, away: [] }, 'Nowhere': {} } }));
  const { s, lines } = store({ storage: st });
  assert.deepEqual(plain(s.now().keep), { medieval: { placed: { camp: { decor2: D('cask') } }, away: [] } });
  assert.equal(lines.filter(l => l.includes('keep.Nowhere')).length, 1);
  // the keep is no level: it changes nothing the display shows, and the address cannot set it
  assert.equal(s.now().values.look.skin, 'deep');
  assert.equal(Object.hasOwn(s.now().values, 'keep'), false);
  const told = [];
  s.on(moved => told.push(moved));
  assert.equal(s.setKeep('medieval', { placed: { camp: { decor1: D('hanging') } }, away: [D('horn')] }), true);
  assert.deepEqual(told, [false]);
  assert.deepEqual(JSON.parse(st.m.get(SET.KEY)).keep, { medieval: { placed: { camp: { decor1: D('hanging') } }, away: [D('horn')] } });
  // the same entry again changes nothing; a choice of look is a change of what the display shows
  s.setKeep('medieval', { placed: { camp: { decor1: D('hanging') } }, away: [D('horn')] });
  assert.equal(s.choose('look', 'skin', 'tan'), true);
  assert.deepEqual(told, [false, true]);
  // an entry the keep would not hold, or a world that is not one, saves nothing
  for (const [w, e] of [['medieval', { placed: { camp: { decor1: 'horn' } } }], ['medieval', { away: 'horn' }], ['World X', {}], ['medieval', 3]]) assert.equal(s.setKeep(w, e), false, JSON.stringify([w, e]));
  assert.deepEqual(told, [false, true]);
  // an entry with both empty is kept: it holds the world's own layout back
  assert.equal(s.setKeep('medieval', { placed: {}, away: [] }), true);
  assert.deepEqual(plain(s.now().keep), { medieval: { placed: {}, away: [] } });
  // null removes the world's entry, which puts its own layout back
  assert.equal(s.setKeep('medieval', null), true);
  assert.deepEqual(plain(s.now().keep), {});
  assert.deepEqual(told, [false, true, false, false]);
  assert.deepEqual(JSON.parse(st.m.get(SET.KEY)).keep, {});
});

test('each world keeps its own entry of the keep: choosing a world, and the reset of a section, leave it as it is', () => {
  const st = storage(), { s } = store({ storage: st });
  s.setKeep('medieval', { placed: { camp: { decor2: D('cask') } }, away: [] });
  s.setKeep('kw.example/world.winter', { placed: {}, away: [D('horn')] });
  const keep = plain(s.now().keep);
  assert.deepEqual(s.chooseWorld('medieval'), []);
  s.reset('look'); s.reset('scenes');
  assert.deepEqual(plain(s.now().keep), keep);
  assert.deepEqual(Object.keys(keep), ['medieval', 'kw.example/world.winter']);
  // the seventeenth world is refused, the sixteen kept
  for (let i = 0; i < 14; i++) assert.equal(s.setKeep('kw.example/world.w' + i, {}), true);
  assert.equal(s.setKeep('kw.example/world.w14', {}), false);
  assert.equal(s.setKeep('medieval', {}), true, 'a world already kept may change');
});

test('decorate writes what the owner sees: a change puts one item up or away, and nothing comes out of the stores by itself', () => {
  const dec = (entry, op) => SCREEN.decorate(entry, op, MEDIEVAL_W);
  const shown = entry => SCREEN.decorLayout(entry, MEDIEVAL_W);
  // from the stores to a free place
  assert.deepEqual(dec(null, { place: ['camp', 'decor2', D('cask')] }), { placed: { camp: { decor2: D('cask') } }, away: [] });
  // into a place that shows an item of the layout: that item goes to the stores, and stays there
  const e1 = dec(null, { place: ['camp', 'decor1', D('hanging')] });
  assert.deepEqual(e1, { placed: { camp: { decor1: D('hanging') } }, away: [D('horn')] });
  assert.equal(SCREEN.decorWhere(shown(e1), D('horn')), null);
  // an item of the layout moved to another place, and its own place left empty
  const e2 = dec(null, { place: ['camp', 'decor2', D('lantern')] });
  assert.deepEqual(e2, { placed: { camp: { decor2: D('lantern') } }, away: [] });
  assert.deepEqual(shown(e2).battlement, undefined);
  // an item of the layout put away, and put back up, where it leaves away
  const e3 = dec(null, { away: D('horn') });
  assert.deepEqual(e3, { placed: {}, away: [D('horn')] });
  assert.deepEqual(dec(e3, { place: ['camp', 'decor1', D('horn')] }), { placed: { camp: { decor1: D('horn') } }, away: [] });
  // an item of the stores put away again: an empty entry, which is kept, not the layout
  const e4 = dec({ placed: { camp: { decor2: D('cask') } }, away: [] }, { away: D('cask') });
  assert.deepEqual(e4, { placed: {}, away: [] });
  assert.deepEqual(SCREEN.decorStores(shown(e4), MEDIEVAL_W), [D('candle'), D('cask'), D('hanging')]);
  // a place the owner filled, filled again: the item there goes to the stores, not to away
  assert.deepEqual(dec({ placed: { camp: { decor2: D('hanging') } }, away: [] }, { place: ['camp', 'decor2', D('cask')] }), { placed: { camp: { decor2: D('cask') } }, away: [] });
  // an item of the layout the change would bring out of the stores, its place freed, goes to away
  assert.deepEqual(dec({ placed: { camp: { decor1: D('hanging') } }, away: [] }, { place: ['yard', 'decor2', D('hanging')] }),
    { placed: { yard: { decor2: D('hanging') } }, away: [D('horn')] });
  // a move from a place to another, within the owner's placements; away in order, each once
  assert.deepEqual(dec({ placed: { camp: { decor2: D('cask') } }, away: [D('shield'), D('banner')] }, { place: ['cellar', 'decor2', D('cask')] }),
    { placed: { cellar: { decor2: D('cask') } }, away: [D('banner'), D('shield')] });
  // what decorate is given is not changed
  const given = { placed: { camp: { decor2: D('cask') } }, away: [] }, copy = plain(given);
  dec(given, { away: D('cask') });
  assert.deepEqual(given, copy);
});

test('one scene put back: the world\'s and the knight\'s placements return to it, every other scene stays as it was, over 400 layouts', () => {
  let seed = 7;
  const rnd = n => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor(seed / 65536) % n; };
  const places = [];
  for (const s of ['battlement', 'camp', 'house', 'yard', 'cellar', 'smithy', 'court']) for (const p of ['decor1', 'decor2', 'decor3']) places.push([s, p]);
  const W = withMedieval().world, fits = (d, s, p) => { const pl = W.decorPlaces(s); return !!(pl && pl[p] && withMedieval().pack.fitsPlace(W.decorationOf(d), pl[p])); };
  let nulls = 0, stayed = 0;
  for (let i = 0; i < 400; i++) {
    const items = OWNS.slice(), entry = { placed: {}, away: [] }, knight = {};
    for (const d of items) {
      const [s, p] = places[rnd(places.length)], o = rnd(5);
      if (o < 2 && fits(d, s, p) && !(entry.placed[s] || {})[p]) (entry.placed[s] = entry.placed[s] || {})[p] = d;
      else if (o === 2) entry.away.push(d);
      const [ks, kp] = places[rnd(places.length)];
      if (o % 2 && fits(d, ks, kp) && !(knight[ks] || {})[kp]) (knight[ks] = knight[ks] || {})[kp] = d;
    }
    const w = Object.assign({ fits, knight }, MEDIEVAL_W), given = i % 9 ? entry : null, scene = places[rnd(places.length)][0], at = JSON.stringify([given, knight, scene]);
    const was = SCREEN.decorLayout(given, w), next = SCREEN.decorSceneBack(given, scene, w), now = SCREEN.decorLayout(next, w);
    const others = L => Object.fromEntries(Object.entries(L).filter(([s, m]) => s !== scene && Object.keys(m).length));
    assert.deepEqual(others(now), others(was), at);
    // in the scene: only what the knight or the world puts there, each in its place, and all of it
    // that is not up elsewhere
    const here = now[scene] || {}, K = knight[scene] || {}, L = LAYOUT[scene] || {}, up = new Set(Object.values(others(now)).flatMap(m => Object.values(m)));
    for (const [p, d] of Object.entries(here)) assert.ok(K[p] === d || L[p] === d, at);
    for (const [p, d] of Object.entries(K)) if (up.has(d)) stayed++; else assert.ok(Object.values(here).includes(d), at);
    for (const [p, d] of Object.entries(L)) if (up.has(d)) stayed++; else if (!here[p]) assert.ok(Object.values(here).includes(d), at);
    // the server takes it: nothing placed twice, nor both placed and away
    if (!next) { nulls++; continue; }
    const all = Object.values(next.placed).flatMap(m => Object.values(m)).concat(next.away);
    assert.equal(new Set(all).size, all.length, at);
    assert.deepEqual(plain(SET.clean('keep', { medieval: next }, 'saved', [], l => assert.fail(l), null)), { medieval: next });
    assert.deepEqual(SCREEN.decorLayout(SCREEN.decorSceneBack(next, scene, w), w), now, 'once is enough');
  }
  assert.ok(nulls > 20 && stayed > 20, nulls + ' ' + stayed);
});

/* The page's scripts as index.html loads them, but the carriers and the files that drive the page,
   with the medieval pack started, in the document doc, with globals what else the page finds about
   it: its KW. */
const quietCtx = () => new Proxy({}, { set() { return true; }, get: (_, k) => (k === 'createLinearGradient' ? () => ({ addColorStop() {} }) : () => {}) });
function startMedieval(doc, globals) {
  const index = fs.readFileSync(path.join(WEB, 'index.html'), 'utf8');
  const page = [...index.matchAll(/<script src="([^"?]+)"><\/script>/g)].map(m => m[1]).filter(f => !f.startsWith('packs/') && !['js/demo.js', 'js/main.js'].includes(f));
  const box = vm.createContext(Object.assign({ window: Object.assign({}, globals), console: { info() {}, warn() {} }, document: doc }, globals));
  for (const f of page) { if (box.window.KW) box.KW = box.window.KW; vm.runInContext(fs.readFileSync(path.join(WEB, f), 'utf8'), box, { filename: f }); }
  const KW = box.window.KW;
  KW.knight.start([], false);
  KW.world.start([SIGN.withoutSig(fs.readFileSync(path.join(WEB, 'packs/medieval.pack.json'), 'utf8'))], true);
  return KW;
}
/* The same in a document that makes canvases alone, built once. */
let pageKW = null;
function withMedieval() {
  const quiet = quietCtx();
  if (!pageKW) pageKW = startMedieval({ createElement: () => ({ width: 0, height: 0, getContext: () => quiet }) });
  return pageKW;
}

test('the layout decorate works from is the one the page draws: KW.world.useKeep\'s, for the same entry', () => {
  const KW = withMedieval(), W = KW.world, fits = (d, s, p) => { const pl = W.decorPlaces(s); return !!(pl && pl[p] && KW.pack.fitsPlace(W.decorationOf(d), pl[p])); };
  const w = { free: OWNS, layout: LAYOUT, fits };
  const entries = [null, { placed: {}, away: [] }, { placed: { camp: { decor1: D('hanging') } }, away: [D('horn')] }, { placed: { camp: { decor1: D('hanging') } }, away: [] },
    { placed: { battlement: { decor1: D('horn') }, cellar: { decor2: D('cask') } }, away: [D('shield')] }, { placed: { house: { decor1: D('banner') }, nowhere: { decor1: D('cask') } }, away: [] }];
  for (const e of entries) {
    W.useKeep('medieval', e, false);
    assert.deepEqual(SCREEN.decorLayout(e, w), plain(W.keep.placed), JSON.stringify(e));
    assert.deepEqual(SCREEN.decorStores(SCREEN.decorLayout(e, w), w), plain(W.keep.stores), JSON.stringify(e));
  }
});

/* ---- The screen mounted in a small document ------------------------------------------------------
   Elements that keep their children, classes, attributes and listeners, 960 by 600 each (El.box), with the
   selectors settings.js asks for: .class, tag, [data-focus="..."] and canvas[data-...], which the
   page tested here never holds. */
class El {
  constructor(tag) { Object.assign(this, { tag, children: [], parent: null, dataset: {}, attrs: {}, listeners: {}, style: {}, className: '', own: '', hidden: false, width: 0, height: 0, ctx: quietCtx() }); }
  set textContent(v) { for (const c of this.children) c.parent = null; this.children = []; this.own = String(v); }
  get textContent() { return this.own + this.children.map(c => c.textContent).join(''); }
  get classes() { return this.className.split(' ').filter(Boolean); }
  get classList() { const at = (c, on) => { this.className = this.classes.filter(x => x !== c).concat(on ? [c] : []).join(' '); }; return { add: c => at(c, true), remove: c => at(c, false), toggle: at }; }
  appendChild(c) { c.parent = this; this.children.push(c); return c; }
  append(...cs) { for (const c of cs) this.appendChild(c); }
  prepend(c) { if (c.parent) c.parent.children = c.parent.children.filter(x => x !== c); c.parent = this; this.children.unshift(c); }
  get parentNode() { return this.parent; }
  insertBefore(c, next) { c.parent = this; this.children.splice(this.children.indexOf(next), 0, c); }
  setAttribute(k, v) { this.attrs[k] = String(v); }
  removeAttribute(k) { delete this.attrs[k]; }
  addEventListener(t, f) { (this.listeners[t] = this.listeners[t] || []).push(f); }
  // Enter or Space on a button: a click no pointer made
  click() { for (const f of this.listeners.click || []) f({ type: 'click', detail: 0 }); }
  // the focus is the page's, one element at a time, kept only while it is still in the document
  // in the page while its top is the screen
  get isConnected() { let e = this; while (e.parent) e = e.parent; return !!e.mounted; }
  focus(o) { El.active = this; El.scrolled = !(o && o.preventScroll); }
  blur() { if (El.active === this) El.active = null; }
  contains(e) { for (; e; e = e.parent) if (e === this) return true; return false; }
  getContext() { return this.ctx; }
  getBoundingClientRect() { return { left: 0, top: 0, width: El.box[0], height: El.box[1] }; }
  scrollIntoView() { El.shown = this; }
  all() { return this.children.flatMap(c => [c, ...c.all()]); }
  querySelectorAll(sel) {
    const f = /^\[data-focus="([^"]*)"\]$/.exec(sel);
    return this.all().filter(e => (f ? e.dataset.focus === f[1] : sel[0] === '.' ? e.classes.includes(sel.slice(1)) : e.tag === sel));
  }
  querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
}
/* The settings screen over the medieval world, with the realm given.now in use and the keep in a
   store of its own, the scenes laid out again on each change of it, as main.js does. */
function mounted(given, info, globals) {
  const ids = {}, at = id => (ids[id] = new El('div'));
  const kws = at('kws'), cue = at('kws-cue'), main = at('kws-main'), part = (tag, cls) => Object.assign(new El(tag), { className: cls }), rail = part('nav', 'kws-rail'), frames = [];
  cue.appendChild(part('span', 'kws-cue-bar'));
  kws.append(part('div', 'kws-panel'), rail, main, at('kws-foot'), at('kws-scope'), at('kws-done'));
  El.active = null; El.box = [960, 600]; kws.mounted = true;
  let docHidden = false;
  const docL = {}, doc = { createElement: t => new El(t), createTextNode: t => Object.assign(new El('#text'), { own: t }), getElementById: id => ids[id] || null,
    addEventListener(t, f) { (docL[t] = docL[t] || []).push(f); }, get hidden() { return docHidden; }, get activeElement() { return El.active && kws.contains(El.active) ? El.active : null; } };
  // the page's clock and its timers, which wait(ms) runs, and the window's listeners
  const win = {}, clock = { t: 0, timers: [], ticks: [] };
  const KW = startMedieval(doc, { ...globals, addEventListener(t, f) { (win[t] = win[t] || []).push(f); }, performance: { now: () => clock.t }, requestAnimationFrame(f) { frames.push(f); },
    setInterval: f => clock.ticks.push(f), clearInterval() {}, setTimeout: (f, ms) => { clock.timers.push({ f, at: clock.t + ms }); return clock.timers.length; }, clearTimeout(n) { if (clock.timers[n - 1]) clock.timers[n - 1].f = null; } });
  const wait = ms => { for (const end = clock.t + ms; ;) { const x = clock.timers.filter(q => q.f && q.at <= end).sort((a, b) => a.at - b.at)[0]; if (!x) { clock.t = end; break; } clock.t = x.at; const f = x.f; x.f = null; f(); } for (const f of clock.ticks) f(); };
  const pointer = (type, el) => { for (const f of (el ? el.listeners[type] : win[type]) || []) f({ type, pointerId: 1, pointerType: 'touch', button: 0, preventDefault() {}, target: el }); };
  const local = storage(given.saved ? saved(given.saved) : undefined), store = KW.settings.create({ storage: local.get, pack: () => KW.knight.basePack(), say() {} });
  let world = 'medieval';
  // a world the page has not loaded is laid out as the base world and named as it is, which is all the screen reads of it
  const lay = () => { KW.world.useKeep(world, store.now().keep[world] || null, false, given.now); KW.world.keep.world = world; };
  // a season laid from the start, [id, from, to], as main.js gives it before the layout
  if (given.season) KW.world.useSeason(...given.season);
  store.on(lay); lay();
  const screen = KW.settings.mount({ store, surface: new El('div'), info: info || (() => ({ version: 'dev', mode: 'live', view: null })), time: () => 0, realm: () => given.now, served: () => true,
    decorate: given.decorate });
  const focus = f => main.querySelector('[data-focus="' + f + '"]');
  const frame = () => { for (const f of frames.splice(0)) f(); };
  // the world in use changes, as a choice of world does, and the page is drawn again
  const useWorld = w => { world = w; lay(); store.choose('display', 'clock', store.now().values.display.clock === 12 ? 24 : 12); };
  const active = () => (El.active && main.contains(El.active) ? El.active.dataset.focus : null);
  const resize = () => { for (const f of win.resize || []) f({ type: 'resize' }); };
  // an event given whole to an element's listeners, or with none to the window's
  const send = (type, e, el) => { for (const f of (el ? el.listeners[type] : win[type]) || []) f(Object.assign({ type }, e)); };
  const key = k => { for (const f of docL.keydown || []) f({ type: 'keydown', key: k }); };
  return { KW, kws, send, key, done: ids['kws-done'], scope: ids['kws-scope'], blur: () => { for (const f of win.blur || []) f({ type: 'blur' }); }, W: KW.world, store, wait, pointer, resize, lay, screen, useWorld, active, hide: v => { docHidden = v; for (const f of docL.visibilitychange || []) f({ type: 'visibilitychange' }); }, rail, main, focus, frame, press: f => focus(f).click(), keep: () => plain(store.now().keep.medieval || null) };
}

test('with the realm off the Decorate page stands alone, with no Shop and no Economy, and still lists and moves what was bought', () => {
  const owned = [D('tankard'), D('birdcage'), D('pennant')], knight = { medieval: { camp: { decor2: D('birdcage') } } };
  const given = { now: { on: true, open: false, purse: 412, owned, knight, orders: [], ledger: { rate: '+14/h' }, today: { crowns: 0, wages: 0 } } };
  const m = mounted(given), tabs = () => m.main.querySelectorAll('.krl-tab').map(b => b.textContent), entry = () => m.rail.children[1].textContent;
  m.screen.open('decorate');
  assert.deepEqual([entry(), tabs()], ['Realm', ['DECORATE', 'SHOP', 'BESTIARY', 'ECONOMY']]);
  given.now = { on: false, owned, knight };
  m.lay();
  // on the Shop's tab, as set=shop opens it
  m.screen.open('shop');
  assert.deepEqual([entry(), tabs(), m.main.querySelectorAll('.krl-purse').length], ['Decorate', [], 0]);
  // the stores: what was bought and hangs nowhere, the newest first
  const tiles = () => m.main.querySelectorAll('.kdc-tile').map(b => b.dataset.focus);
  assert.deepEqual(tiles().slice(0, 2), ['dc|tile.' + D('pennant'), 'dc|tile.' + D('tankard')]);
  // in the camp, the knight's birdcage put away: it goes to the stores and stays there
  for (let i = 0; i < 7 && !m.main.querySelector('.kdc-name').textContent.startsWith('THE CAMP'); i++) m.press('dc|after');
  assert.equal(m.focus('dc|place.decor2').attrs['aria-label'], 'The camp, place 2: the songbird cage.');
  m.press('dc|place.decor2'); m.press('dc|away');
  assert.deepEqual(m.keep(), { placed: {}, away: [D('birdcage')] });
  assert.equal((plain(m.W.keep.placed).camp || {}).decor2, undefined);
  assert.ok(tiles().includes('dc|tile.' + D('birdcage')));
  // and the pennant from the stores put up in its place
  m.press('dc|tile.' + D('pennant')); m.press('dc|place.decor2');
  assert.deepEqual(m.keep(), { placed: { camp: { decor2: D('pennant') } }, away: [D('birdcage')] });
  assert.equal(plain(m.W.keep.placed.camp).decor2, D('pennant'));
});

const OFF = { on: false, owned: [], knight: {} };
const steps = (m, name) => { for (let i = 0; i < 7 && !m.main.querySelector('.kdc-name').textContent.startsWith(name); i++) m.press('dc|after'); };
const lineOf = m => m.main.querySelector('.kdc-note').children[0].textContent;

test('the knight\'s reset puts back the knight alone and shows UNDO for 20 seconds, which puts back exactly what was there', () => {
  const look = { weapon: 'longsword', tabard: 'wine', monarch: 'c', pet_coat: 'ginger' }, m = mounted({ now: OFF, saved: { look } }), own = () => plain(m.store.sections().look);
  const key = 'reset|look|knight', undo = 'undo|' + key;
  m.screen.open('knight');
  m.press(key);
  assert.deepEqual(own(), { monarch: 'c', pet_coat: 'ginger' });
  assert.equal(m.main.querySelector('.kws-undoline').textContent, 'The knight is back to the default.UNDO');
  m.press(undo);
  assert.deepEqual(own(), look);
  assert.equal(m.focus(undo), null);
  // it goes after 20 seconds, and the button it stood in for comes back
  m.press(key); m.wait(19900);
  assert.ok(m.focus(undo));
  m.wait(200);
  assert.equal(m.focus(undo), null);
  assert.ok(m.focus(key));
  // the monarch's and the cast's, each its own; a newer choice of what a reset cleared retires its UNDO
  m.screen.open('monarch'); m.press('reset|look|monarch');
  assert.deepEqual(own(), { pet_coat: 'ginger' });
  m.store.choose('look', 'monarch', 'b'); m.wait(250);
  assert.equal(m.focus('undo|reset|look|monarch'), null);
  m.screen.open('pet'); m.press('reset|look|pet');
  assert.deepEqual(own(), { monarch: 'b' });
});

test('the Decorate page\'s resets: the scene shown alone, every scene only once asked, each with UNDO', () => {
  const entry = { placed: { battlement: { decor1: D('candle') }, yard: { decor2: D('hanging') } }, away: [] }, m = mounted({ now: OFF, saved: { keep: { medieval: entry } } });
  m.screen.open('decorate'); steps(m, 'THE TRAINING YARD');
  m.press('dc|reset');
  assert.equal(lineOf(m), 'The training yard is reset. 1 item went to the stores.');
  assert.deepEqual(m.keep(), { placed: { battlement: { decor1: D('candle') } }, away: [] });
  m.press('undo|keep|medieval');
  assert.deepEqual(m.keep(), entry);
  assert.equal(lineOf(m), 'Put back as it was.');
  m.press('dc|every');
  assert.equal(lineOf(m), 'Every scene back to the world\'s layout?');
  assert.deepEqual(m.keep(), entry, 'asking changes nothing');
  m.press('dc|no');
  assert.deepEqual([m.keep(), m.focus('dc|yes')], [entry, null]);
  m.press('dc|every'); m.press('dc|yes');
  assert.equal(m.keep(), null);
  m.press('undo|keep|medieval');
  assert.deepEqual(m.keep(), entry);
});

test('the Decorate page says why: a full scene, a size that is too much, and a swap in one tap', () => {
  const entry = { placed: { battlement: { decor1: D('candle') } }, away: [] }, m = mounted({ now: OFF, saved: { keep: { medieval: entry } } });
  m.screen.open('decorate'); steps(m, 'THE BATTLEMENT');
  m.press('dc|tile.' + D('cask'));
  assert.equal(lineOf(m), 'The battlement is full: put something away first.');
  m.press('dc|tile.' + D('cask'));
  // the item up there in hand: a tap on one in the tray swaps them
  m.press('dc|place.decor1');
  m.press('dc|tile.' + D('hanging'));
  assert.match(lineOf(m), /^The wall hanging /);
  assert.deepEqual(m.keep(), entry, 'a refusal changes nothing');
  m.press('dc|tile.' + D('cask'));
  assert.equal(lineOf(m), 'Small cask is up on the battlement. The candlestick is in the stores.');
  assert.deepEqual(m.keep(), { placed: { battlement: { decor1: D('cask') } }, away: [] });
  steps(m, 'THE CAMP');
  m.press('dc|tile.' + D('hanging')); m.press('dc|place.decor2');
  assert.equal(lineOf(m), 'The wall hanging is 76 tall and this hook takes 64.');
});

test('the Shop with 2 crowns: each price in grey with what is missing, no BUY, and what renown is; a rate held steps faster and is saved once', () => {
  const given = { now: { on: true, open: false, purse: 2, owned: [], knight: {}, orders: [], renown: { score: 0 }, ledger: { rate: '+12/h' }, today: { crowns: 2, wages: 2 } } }, m = mounted(given);
  m.screen.open('shop');
  assert.equal(m.main.querySelector('.krl-fame').textContent, 'Renown is ten for each full day on watch and one for each fault fixed. It is never spent.');
  // every item on the list has its price in grey with what is missing; an upgrade that waits on another
  // (the stone wall on the palisade) stands under it saying so, with no price to make up
  const rows = m.main.querySelectorAll('.krl-item'), on = rows.filter(r => !r.classes.includes('wait'));
  const far = on.map(r => r.querySelector('.price')).map(e => [e.classes.includes('far'), e.textContent]);
  assert.deepEqual(far[0], [true, '40 crowns, 38 to go']);
  assert.ok(far.every(x => x[0]));
  assert.ok(rows.filter(r => r.classes.includes('wait')).every(r => / Once the [a-z -]+ is (up|open)\.$/.test(r.querySelector('.price').textContent)));
  assert.deepEqual(m.main.querySelectorAll('button').filter(b => b.textContent === 'BUY').length, 0);
  given.now.purse = 40; m.screen.open('shop');
  assert.deepEqual(m.main.querySelectorAll('button').filter(b => b.textContent === 'BUY').length, 1);
  // the rates, in plain words
  m.screen.open('economy'); m.press('adv');
  assert.doesNotMatch(m.main.textContent, /\[[a-z.]+\]|sources\./);
  let writes = 0; m.store.on(() => writes++);
  const wage = () => m.store.now().values.economy.wage;
  m.pointer('pointerdown', m.focus('p|wage'));
  m.wait(400); assert.equal(m.main.querySelector('.krl-val').textContent, '13');
  m.wait(2600);
  assert.ok(+m.main.querySelector('.krl-val').textContent > 25);
  assert.deepEqual([wage(), writes], [12, 0], 'nothing is saved while it is held');
  m.pointer('pointerup');
  assert.equal(writes, 1);
  const held = wage();
  assert.ok(held > 25);
  // its RESET has an UNDO of its own
  m.press('r|wage'); assert.equal(wage(), 12);
  m.press('undo|rate|wage'); assert.equal(wage(), held);
});

test('the status page left open as the signal is lost stops showing the conditions as current, and says the file is stale', () => {
  const at = Date.now() - 600 * 1000, live = { version: 'dev', mode: 'live', last: { kind: 'live', problem: '', at },
    view: { ok: true, generatedAt: at, intervalS: 10, analytics: true, sources: [{ name: 'dns', ok: true, error: '', at }], weather: null, active: [{ file: 'disk_full', id: 'disk_full', level: 'warning', st: 'warn', hl: 'VAULT FULL', since: at }] } };
  let info = live;
  const m = mounted({ now: { on: false, owned: [], knight: {} } }, () => info);
  const stat = label => { const d = m.main.querySelectorAll('.kws-stat').find(e => e.children[0].textContent === label); return d.children[1].textContent; };
  m.screen.open('status'); m.frame();
  assert.match(stat('Active now'), /^VAULT FULL, since /);
  assert.match(stat('State file'), /The collector writes it every 10 seconds\.$/);
  assert.equal(stat('Sources'), 'All 1 working.');
  info = Object.assign({}, live, { last: { kind: 'silent', problem: 'stale', at } });
  m.frame();
  assert.match(stat('Active now'), /^As of .*, the last report\.VAULT FULL, since /);
  assert.match(stat('State file'), /It is stale\.The collector was writing it every 10 seconds\.$/);
  assert.equal(stat('Sources'), 'All 1 working at the last report.');
  // loaded onto a stale file: read, and stale
  info = { version: 'dev', mode: 'wait', view: null, last: { kind: 'silent', problem: 'stale', at } };
  m.frame();
  assert.equal(stat('Active now'), 'Not known: the last report is stale.');
  assert.match(stat('State file'), /^Read, but stale: last written /);
});

/* The settings screen at the four sizes the Decorate page is drawn for, as measured in a headless
   browser: the rail's height, and the scene's picture as the page draws it, at the scale
   min(W / 960, H / 600) of the room above the bar, under the row of the realm's tabs. */
const SIZES = [
  { size: '960 by 600', small: true, low: true, rail: 493, scene: [485, 303] },
  { size: '1480 by 924, the tablet', small: false, rail: 748, scene: [834, 521] },
  { size: '1920 by 1080', small: false, rail: 904, scene: [1084, 677] },
  { size: '800 by 1280, a tablet upright', small: true, rail: 1147, scene: [563, 351] }
];

/* Whether a window w by h matches a media query of widths and heights, as a browser says. */
const matches = (w, h) => q => q.split(', ').some(p => { const [, side, n] = /^\(max-(width|height): (\d+)px\)$/.exec(p); return (side === 'width' ? w : h) <= +n; });

test('the screen\'s layout by the window: a phone\'s upright and on its side, the small window\'s and the full one, the queries settings.css\'s own', () => {
  const at = (w, h) => SCREEN.layoutOf(matches(w, h));
  for (const [w, h] of [[390, 844], [360, 740], [390, 664], [768, 1024]]) assert.equal(at(w, h), 'phone', w + ' by ' + h);
  for (const [w, h] of [[844, 390], [740, 360], [1280, 450]]) assert.equal(at(w, h), 'flat', w + ' by ' + h);
  for (const [w, h] of [[960, 600], [1024, 600], [1200, 800], [800, 1280], [800, 480]]) assert.equal(at(w, h), 'small', w + ' by ' + h);
  for (const [w, h] of [[1280, 800], [1480, 924], [1920, 1080]]) assert.equal(at(w, h), 'full', w + ' by ' + h);
  // each is a block of settings.css, in the order in which the later overrides the earlier: the small window's,
  // the phone's, the upright tablet's (the phone's one column with larger targets) and the phone on its side's
  const css = fs.readFileSync(path.join(WEB, 'css/settings.css'), 'utf8');
  const { small, phone, flat } = plain(SCREEN.LAYOUTS);
  const upright = '(min-width: 600px) and (min-height: 451px) and (max-width: 780px)';
  assert.deepEqual([...css.matchAll(/^@media (.*max-.*) \{$/gm)].map(m => m[1]).slice(-4), [small, phone, upright, flat]);
  const block = q => { const from = css.indexOf('@media ' + q + ' {'); return css.slice(from, css.indexOf('\n}\n', from)); };
  const sizes = text => [...text.matchAll(/^ {2}([^{}\n]+) \{([^}]*)\}/gm)].flatMap(([, sel, body]) =>
    [...body.matchAll(/(min-height|min-width|width): (\d+)px/g)].map(d => ({ sel, prop: d[1], px: +d[2] })));
  // on a phone every button, choice and tile is at least 40 pixels tall
  const tall = [...block(phone).matchAll(/min-height: (\d+)px/g)].map(m => +m[1]).filter(n => n);
  assert.ok(tall.length > 5 && Math.min(...tall) >= 40, tall.join());
  // a tablet upright, from 600 wide: the targets the phone's block makes smaller than 48 are 48 again,
  // and the block says no other size; the grip is a target by its width
  const RAISED = ['.kws-rail button', '.kws-stat a', '.krl-grip', '.kws .krl-acts .kws-btn', '.kdc-steprow .kws-btn', '.kdc-step .kdc-reset', '.kdc-tlabel', '.kdc-page', '.kdc-away'];
  const under = sizes(block(phone)).filter(d => d.px < 48 && (d.prop !== 'width' || d.sel === '.krl-grip')).map(d => d.sel);
  assert.deepEqual([...new Set(under)].sort(), [...RAISED].sort());
  const raised = sizes(block(upright));
  assert.ok(raised.every(d => d.px >= 48), raised.map(d => d.sel + ' ' + d.px).join());
  assert.deepEqual([...new Set(raised.flatMap(d => d.sel.split(', ')))].sort(), [...RAISED].sort());
  // and it applies to a window of 600 to 780 wide and over 450 tall, not to a phone upright or on its side
  const fits = (w, h, q) => q.split(' and ').every(c => { const [, kind, side, n] = /^\((max|min)-(width|height): (\d+)px\)$/.exec(c), v = side === 'width' ? w : h; return kind === 'max' ? v <= +n : v >= +n; });
  for (const [w, h, on] of [[390, 844, false], [599, 844, false], [600, 844, true], [744, 1133, true], [768, 1024, true], [780, 1133, true], [781, 1133, false], [700, 451, true], [700, 450, false], [844, 390, false]]) {
    assert.equal(fits(w, h, upright), on, w + ' by ' + h);
  }
});

test('on a phone on its side the preview scrolls with the options, first of them; turning it builds the page again', () => {
  const window = { size: [844, 390] };
  const m = mounted({ now: OFF }, null, { matchMedia: q => ({ matches: matches(...window.size)(q) }) });
  const list = () => m.main.querySelector('.kws-list'), prev = () => m.main.querySelector('.kws-prev');
  for (const page of ['knight', 'monarch', 'pet']) {
    window.size = [844, 390]; m.screen.open(page); m.resize();
    assert.ok(prev().parent === list() && list().children[0] === prev(), page);
    for (const size of [[390, 844], [960, 600], [1280, 800]]) {
      window.size = size; m.resize();
      assert.ok(prev().parent === m.main && !list().contains(prev()), page + ' ' + size);
    }
  }
});

test('the Decorate page at the four sizes: the rail\'s ten entries fit it, no button reaches under the footer, every place\'s touch area is at least 48 by 48 about its box, and the tray\'s page fits', () => {
  // the rail: ten entries, Decorate second after World and Seasons after Display, spaced as settings.css spaces them
  const src = fs.readFileSync(path.join(WEB, 'js/settings.js'), 'utf8'), css = fs.readFileSync(path.join(WEB, 'css/settings.css'), 'utf8');
  const pages = [...src.match(/const PAGES = \{([\s\S]*?)\n {4}\};/)[1].matchAll(/^ {6}([a-z]+): \{/gm)].map(m => m[1]);
  assert.deepEqual(pages.slice(0, 3), ['world', 'decorate', 'knight']);
  assert.equal(pages.length, 10);
  assert.equal(pages[pages.indexOf('display') + 1], 'seasons');
  const px = (re, text) => +(text.match(re) || [])[1];
  const small = css.slice(css.indexOf('@media (max-width: 1200px), (max-height: 760px)'));
  const full = { button: px(/\.kws-rail button \{[^}]*min-height: (\d+)px/, css), gap: px(/\.kws-rail \{[^}]*gap: (\d+)px/, css), pad: 2 * px(/--gap: (\d+)px/, css) };
  const sm = { button: px(/\.kws-rail button \{[^}]*min-height: (\d+)px/, small), gap: px(/\.kws-rail \{[^}]*gap: (\d+)px/, small),
    pad: px(/\.kws-rail \{[^}]*padding-top: (\d+)px/, small) + px(/\.kws-rail \{[^}]*padding-bottom: (\d+)px/, small) };
  // a window no taller than 650, which the small window's entries would not fit, spaces them closer still, and
  // a full-size one lower than 800 has them 52 tall
  const of = q => css.slice(css.indexOf('@media ' + q + ' {'), css.indexOf('\n}\n', css.indexOf('@media ' + q + ' {'))), low = of('(max-height: 650px)');
  const lo = { button: sm.button, gap: px(/\.kws-rail \{[^}]*gap: (\d+)px/, low), pad: px(/\.kws-rail \{[^}]*padding-top: (\d+)px/, low) + px(/\.kws-rail \{[^}]*padding-bottom: (\d+)px/, low) };
  const mid = { ...full, button: px(/\.kws-rail button \{[^}]*min-height: (\d+)px/, of('(max-height: 794px)')) };
  assert.deepEqual([full, mid, sm, lo], [{ button: 56, gap: 3, pad: 32 }, { button: 52, gap: 3, pad: 32 }, { button: 48, gap: 2, pad: 12 }, { button: 48, gap: 1, pad: 4 }]);
  const stack = r => pages.length * r.button + (pages.length - 1) * r.gap + r.pad;
  assert.deepEqual([full, mid, sm, lo].map(stack), [619, 579, 510, 493]);
  // the 1280 by 800 of the settings shot has 624 for the rail, and the lowest window of each layout what is
  // left of it under the frame, the head and the foot: 176 pixels in full, 133 in the small window's
  for (const z of SIZES.concat({ size: '1280 by 800', small: false, rail: 624 })) assert.ok(stack(z.low ? lo : z.small ? sm : full) <= z.rail, z.size);
  assert.ok(stack(full) <= 795 - 176 && stack(mid) <= 761 - 176 && stack(sm) <= 651 - 133);

  // the bar: its left column, the scene's name on two lines with the count under it between the
  // arrows and the two resets below, is no taller than the bar, which the page ends with, so every
  // button of it is above the footer; each is at least TOUCH tall
  const sizes = text => ({ bar: px(/\.kdc-bar \{[^}]*height: (\d+)px/, text), gap: px(/\.kdc-step \{[^}]*gap: (\d+)px/, text), arrow: px(/\.kdc-steprow \.kws-btn \{[^}]*min-height: (\d+)px/, text),
    reset: px(/\.kdc-step \.kdc-reset \{[^}]*min-height: (\d+)px/, text), name: px(/\.kdc-name \{[^}]*font-size: (\d+)px/, text) });
  const bars = [sizes(css), sizes(small)], counts = [px(/--t-name: (\d+)px/, css) + px(/\.kdc-name small \{[^}]*margin-top: (\d+)px/, css), px(/\.kdc-name small \{[^}]*font-size: (\d+)px/, small)];
  assert.deepEqual(bars, [{ bar: 132, gap: 8, arrow: 56, reset: 52, name: 25 }, { bar: 110, gap: 6, arrow: 48, reset: 48, name: 20 }]);
  assert.match(css, /\.kdc-name > span \{[^}]*-webkit-line-clamp: 2; overflow: hidden/);
  for (const [i, b] of bars.entries()) {
    const row = b.bar - b.gap - b.reset;
    assert.ok(b.arrow <= row && b.arrow >= SCREEN.TOUCH && b.reset >= SCREEN.TOUCH, JSON.stringify(b));
    assert.ok(2 * b.name * .95 + counts[i] <= row, JSON.stringify([b, row, counts[i]]));
  }

  // a box hangs from the nail of a hang place and of a trophy place, and stands on any other's foot
  const boxOf = kind => SCREEN.placeBox({ kind, x: 100, y: 200, w: 32, h: 40 });
  assert.deepEqual(['hang', 'trophy', 'floor', 'surface'].map(boxOf), [[84, 200, 116, 240], [84, 200, 116, 240], [84, 160, 116, 200], [84, 160, 116, 200]]);

  // the places: at the scene's scale at each size, min(W / 960, H / 600), every place of every
  // scene has a touch area of at least TOUCH both ways, its box inside it at the scale, centred,
  // and within one scene no two touch areas overlap
  const W = withMedieval().world, scenes = SCREEN.decorScenes(Object.keys(withMedieval().scenes), n => W.decorPlaces(n));
  assert.deepEqual(scenes, ['battlement', 'camp', 'house', 'yard', 'cellar', 'smithy', 'court']);
  for (const z of SIZES) {
    const s = Math.min(z.scene[0] / 960, z.scene[1] / 600);
    for (const scene of scenes) {
      const areas = Object.entries(SCREEN.openPlaces(W.decorPlaces(scene))).map(([id, pl]) => {
        const a = SCREEN.touchArea(pl, s), b = SCREEN.placeBox(pl), at = z.size + ': ' + scene + '.' + id;
        assert.ok(a.width >= SCREEN.TOUCH && a.height >= SCREEN.TOUCH, at);
        assert.ok(Math.abs(a.inner.width - (b[2] - b[0]) * s) < 1e-9 && Math.abs(a.inner.height - (b[3] - b[1]) * s) < 1e-9, at);
        assert.ok(Math.abs(a.left + a.inner.left - b[0] * s) < 1e-9 && Math.abs(a.top + a.inner.top - b[1] * s) < 1e-9, at);
        assert.ok(Math.abs(2 * a.inner.left + a.inner.width - a.width) < 1e-9 && Math.abs(2 * a.inner.top + a.inner.height - a.height) < 1e-9, at);
        return [at, a];
      });
      for (const [i, [n1, a]] of areas.entries()) for (const [n2, c] of areas.slice(i + 1)) {
        assert.ok(a.left + a.width <= c.left || c.left + c.width <= a.left || a.top + a.height <= c.top || c.top + c.height <= a.top, n1 + ' against ' + n2);
      }
    }
  }
  // the house's 48 by 48 place is 22 pixels across at 960 by 600, and its touch area 48
  const house = SCREEN.touchArea(W.decorPlaces('house').decor1, Math.min(442 / 960, 276 / 600));
  assert.deepEqual([Math.round(house.inner.width), house.width], [22, 48]);

  // the tray: whatever the count, a page's tiles, and the arrows when there is more than a page,
  // fit the room the tiles have, with at least one tile a page
  // the sizes TRAY holds are settings.css's own, as each layout's block leaves them: the last rule before the next block
  const lastPx = (upTo, sel, prop) => +[...css.slice(0, upTo).matchAll(new RegExp('^\\s*' + sel.replace(/\./g, '\\.') + ' \\{[^}]*?(?<![-\\w])' + prop + ': (\\d+)px', 'gm'))].at(-1)[1];
  const at = q => css.indexOf('@media ' + q + ' {'), smallAt = at('(max-width: 1200px), (max-height: 760px)'), phoneAt = at('(max-width: 780px), (max-height: 450px)'), flatAt = at('(max-height: 450px)');
  const inCss = upTo => ({ tile: lastPx(upTo, '.kdc-tile', 'width'), chip: lastPx(upTo, '.kdc-tile .chip', 'width'), gap: lastPx(upTo, '.kdc-tiles', 'gap') });
  assert.deepEqual(plain(SCREEN.TRAY), { full: inCss(smallAt), small: inCss(phoneAt), phone: inCss(flatAt) });
  for (const [tile, gap] of [[116, 8], [132, 10]]) {
    for (let avail = 120; avail <= 1400; avail += 7) {
      for (let n = 0; n <= 16; n++) {
        const per = SCREEN.trayPer(n, avail, tile, gap, SCREEN.TOUCH), used = per * tile + (per - 1) * gap + (n > per ? 2 * (SCREEN.TOUCH + gap) : 0);
        assert.ok(per >= 1, [tile, avail, n].join());
        if (per > 1) assert.ok(used <= avail, [tile, avail, n, per, used].join());
      }
    }
  }
});

test('the Decorate page\'s words: each item by its name, how it goes up and its size, each place by what it takes', () => {
  const W = withMedieval().world, dec = d => W.decorationOf(D(d)), L = SCREEN.decorLines;
  assert.equal(SCREEN.sceneTitle('yard', {}), 'The training yard');
  assert.equal(SCREEN.sceneTitle('kw.example/scene.glade', { titles: { 'kw.example/scene.glade': 'Glade' } }), 'The glade');
  assert.equal(L.chosen(dec('lantern')), 'Lantern: it hangs or stands, 28 wide, 48 tall. Tap a lit place, or drag it there.');
  assert.equal(L.picked(dec('horn'), true), 'Hunting horn: drag it elsewhere, put it away, or tap an item below to swap it.');
  assert.equal(L.picked(dec('horn'), false), 'Hunting horn: drag it elsewhere or put it away.');
  assert.equal(L.swapped(dec('cask'), dec('candle'), 'The battlement', 'battlement'), 'Small cask is up on the battlement. The candlestick is in the stores.');
  // no place for the item in hand: full only when a place would take it and every place is taken
  const hang = p => p[0] === 'h', room = (places, lay) => SCREEN.decorRoom(places, lay, hang);
  assert.deepEqual([room({ h1: 1, f1: 1 }, {}), room({ h1: 1, f1: 1 }, { h1: 'x', f1: 'y' }), room({ h1: 1, f1: 1 }, { h1: 'x' }), room({ f1: 1 }, { f1: 'y' })], ['free', 'full', 'taken', 'none']);
  // a trophy place (format 1.9) is none of the page's: it keeps no scene from being full, makes none
  // one to decorate, and takes a trophy that hangs
  const T = { h1: { kind: 'hang' }, trophy1: { kind: 'trophy' } };
  assert.deepEqual([room(T, { h1: 'x' }), room({ trophy1: T.trophy1 }, {})], ['full', 'none']);
  assert.deepEqual(Object.keys(SCREEN.openPlaces(W.decorPlaces('house'))), ['decor1']);
  assert.deepEqual(SCREEN.decorScenes(['house', 'camp'], n => (n === 'house' ? { trophy1: T.trophy1 } : T)), ['camp']);
  assert.equal(SCREEN.decorKinds(dec('trophy.ghost.1').fits), 'hangs');
  assert.equal(L.room('full', dec('cask'), 'The battlement'), 'The battlement is full: put something away first.');
  assert.equal(L.room('taken', dec('hanging'), 'The camp'), 'No free place here takes the wall hanging: put something away first.');
  assert.equal(L.room('none', dec('hanging'), 'The camp'), 'Nothing here takes the wall hanging: it hangs, 56 wide, 76 tall.');
  // a place that refuses an item gives the size that is too much, or how the item goes up
  assert.equal(L.refused(dec('hanging'), W.decorPlaces('camp').decor2), 'The wall hanging is 76 tall and this hook takes 64.');
  assert.equal(L.refused({ name: 'Tapestry', fits: ['hang'], box: [90, 80] }, { kind: 'hang', w: 64, h: 64 }), 'The tapestry is 90 wide and 80 tall and this hook takes 64 and 64.');
  assert.match(L.refused(dec('cask'), W.decorPlaces('camp').decor2), /^The small cask stands.*, and this hook takes an item that hangs\.$/);
  // a scene put back: what came down, or what of its own stays up elsewhere
  assert.equal(L.sceneBack('The training yard', null, 0), 'The training yard is as the world sets it.');
  assert.equal(L.sceneBack('The training yard', null, 1), 'The training yard is reset. 1 item went to the stores.');
  assert.equal(L.sceneBack('The cellar', { dec: dec('shield'), scene: 'camp', title: 'The camp' }, 2), 'The cellar is reset. Still in the camp: round shield.');
  assert.equal(L.up(dec('hanging'), 'The cellar', 'cellar'), 'Wall hanging is up in the cellar.');
  assert.equal(L.up(dec('candle'), 'The battlement', 'battlement'), 'Candlestick is up on the battlement.');
  assert.equal(L.away(dec('shield')), dec('shield').name + ' is in the stores.');
  const camp = W.decorPlaces('camp');
  assert.equal(L.place('The camp', 2, camp.decor2, null), 'The camp, place 2: free. Takes an item that hangs, up to 64 wide, 64 tall.');
  assert.equal(L.place('The camp', 1, camp.decor1, dec('horn')), 'The camp, place 1: the hunting horn.');
  assert.equal(L.place('The cellar', 2, W.decorPlaces('cellar').decor2, null), 'The cellar, place 2: free. Takes an item that stands on a surface, up to 48 wide, 56 tall.');
  assert.deepEqual(SCREEN.keepLines([{ scene: 'camp', place: 'decor1', decoration: 'kw.medieval/urn', reason: 'no pack the page has loaded gives it' }], {}),
    [['The camp, place decor1', ': kw.medieval/urn. No pack the page has loaded gives it.']]);
});

/* ---- The season on the Decorate page (format 1.10) ---------------------------------------------
   Midwinter lays its items last, in each place still empty: in the training yard, with the world's
   banner in decor1, its sprig in decor2 and its bough in the yard's own place for it, season1. */
const MIDWINTER = ['midwinter', '2026-12-20', '2027-01-01'];
const HERE = 'Here for Midwinter: holly and candles until 1 January';
const TAPPED = 'Here for Midwinter until 1 January. Put something of yours here and it takes its place.';
/* How many elements of the class cls also have the class mark (the small document reads one class a selector). */
const marked = (m, cls, mark) => m.main.querySelectorAll('.' + cls).filter(e => e.classes.includes(mark)).length;
/* Whether anything of the season's is named anywhere in the shared keep. */
const noneLent = m => assert.doesNotMatch(JSON.stringify(m.store.now().keep), /season\./, 'nothing of the season is written in the keep');

test('the season\'s words: each season by the page\'s own name, its end as the page writes a day, and the Status page\'s lines', () => {
  const L = SCREEN.seasonLines, lent = { season: 'midwinter', from: '2026-12-20', to: '2027-01-01', placed: {} };
  assert.deepEqual(Object.keys(SCREEN.SEASON_NAMES), plain(withMedieval().pack.SEASONS), 'a name for each season the format knows, in its order');
  assert.deepEqual(['2027-01-01', '2026-12-20', '2026-10-31', '2026-13-01', '1 January', null].map(SCREEN.dayWords), ['1 January', '20 December', '31 October', '', '', '']);
  assert.equal(L.here(lent), HERE);
  assert.equal(L.tap(lent, true), TAPPED);
  // in a place of the season's own nothing of the household's can go
  assert.equal(L.tap(lent, false), 'Here for Midwinter until 1 January.');
  assert.equal(L.status(lent), 'Midwinter, from 20 December to 1 January.');
  // a season with no dates, as the address's sn= gave Halloween before the page knew its days
  const bare = { season: 'halloween', from: null, to: null, placed: {} };
  assert.deepEqual([L.here(bare), L.tap(bare, true), L.status(bare)], ['Here for Halloween: pumpkins, a ghost and bats', 'Here for Halloween. Put something of yours here and it takes its place.', 'Halloween.']);
  // a placement of the season's left out says whose it is; the keep's own as before
  assert.deepEqual(SCREEN.keepLines([{ scene: 'camp', place: 'season1', decoration: D('season.arch'), reason: 'it does not fit the place', by: 'season' },
    { scene: 'camp', place: 'decor1', decoration: D('horn'), reason: 'under owner', by: 'knight' }], {}, lent),
  [['The camp, place season1', ': kw.medieval/season.arch, for Midwinter. It does not fit the place.'], ['The camp, place decor1', ': kw.medieval/horn. Under owner.']]);
  // no page line says the word the format uses
  for (const t of [L.here(lent), L.tap(lent, true), L.tap(lent, false), L.status(lent)]) assert.doesNotMatch(t, /\blent\b/i);
});

test('the season on the Decorate page: its items lighter, a decoration place that holds one free, and a tap, a key or a drag on one takes nothing in hand', () => {
  const m = mounted({ now: OFF, season: MIDWINTER }), F = fingers(m), pic = () => m.main.querySelector('.kdc-pic');
  m.screen.open('decorate'); steps(m, 'THE TRAINING YARD');
  assert.deepEqual(plain(m.W.keep.lent.placed.yard), { season1: D('season.bough'), decor2: D('season.sprig') });
  // the line says whose they are, unboxed; the sprig's place counts as free and is drawn as one; the
  // season's own place has no button
  assert.equal(lineOf(m), HERE);
  assert.equal(m.main.querySelector('.kdc-note').classes.includes('on'), false);
  assert.equal(m.main.querySelector('.kdc-name').children[1].textContent, '1 of 2 free');
  assert.equal(m.focus('dc|place.decor2').className, 'kdc-place free');
  assert.equal(m.focus('dc|place.decor2').attrs['aria-label'], 'The training yard, place 2: free. Takes an item that hangs, up to 56 wide, 96 tall.');
  assert.equal(m.focus('dc|place.season1'), null);
  // a tap, a key, a drag onto the scene and a drag off it: the line, and nothing in hand or written
  const ways = [['a tap', () => F.tap('dc|place.decor2')], ['a key', () => m.press('dc|place.decor2')], ['a drag to the other place', () => F.drag('dc|place.decor2', 126, 240)],
    ['a drag off the scene', () => F.drag('dc|place.decor2', 600, 900)]];
  for (const [how, go] of ways) {
    m.wait(5000);
    go();
    assert.equal(lineOf(m), TAPPED, how);
    assert.deepEqual([m.focus('dc|away'), marked(m, 'kdc-place', 'picked'), marked(m, 'kdc-place', 'target'), m.keep()], [null, 0, 0, null], how);
  }
  // a tap on the bough, in a place with no button, and beside it on nothing of the season's
  m.wait(5000);
  m.send('click', { clientX: 480, clientY: 100, detail: 1 }, pic().children[0]); m.frame();
  assert.equal(lineOf(m), HERE);
  m.send('click', { clientX: 238, clientY: 360, detail: 1 }, pic().children[0]);
  assert.equal(lineOf(m), 'Here for Midwinter until 1 January.');
  // with an item in hand, a tap on the season's item leaves the line of what is in hand
  m.wait(5000); m.press('dc|tile.' + D('hanging'));
  const holding = lineOf(m);
  m.send('click', { clientX: 238, clientY: 360, detail: 1 }, pic().children[0]);
  assert.equal(lineOf(m), holding, 'the line of the item in hand stays');
  m.press('dc|tile.' + D('hanging'));
  // with a tile chosen first, a tap on the season's item takes the tile and leaves the sprig: no swap
  m.press('dc|tile.' + D('hanging'));
  assert.ok(m.focus('dc|place.decor2').classes.includes('lit'), 'an item that fits lights the place');
  m.wait(5000); m.press('dc|tile.' + D('hanging'));
  m.press('dc|place.decor2'); m.press('dc|tile.' + D('hanging'));
  assert.deepEqual([marked(m, 'kdc-tile', 'on'), m.keep()], [1, null]);
  // and put up there it takes the sprig's place: the household's own, the sprig no longer laid there
  m.press('dc|place.decor2');
  assert.equal(lineOf(m), 'Wall hanging is up in the training yard.');
  assert.deepEqual(m.keep(), { placed: { yard: { decor2: D('hanging') } }, away: [] });
  assert.deepEqual(plain(m.W.keep.lent.placed.yard), { season1: D('season.bough') });
  assert.equal(m.main.querySelector('.kdc-name').children[1].textContent, '0 of 2 free');
  // put away, it goes to the stores and the sprig comes back
  F.drag('dc|place.decor2', 600, 900);
  assert.deepEqual(m.keep(), { placed: {}, away: [] });
  assert.deepEqual(plain(m.W.keep.lent.placed.yard), { season1: D('season.bough'), decor2: D('season.sprig') });
  // the scene's reset and every scene's, each with the hanging up there, bring the sprig back and
  // write nothing of the season's either
  for (const [reset, line] of [[() => m.press('dc|reset'), 'The training yard is reset. 1 item went to the stores.'],
    [() => { m.press('dc|every'); m.press('dc|yes'); }, 'Every scene is as the world sets it, with what the knight has put up.']]) {
    m.press('dc|tile.' + D('hanging')); m.press('dc|place.decor2');
    reset();
    assert.equal(lineOf(m), line);
    assert.deepEqual(plain(m.W.keep.lent.placed.yard), { season1: D('season.bough'), decor2: D('season.sprig') });
    noneLent(m);
  }
});

test('the season\'s items are drawn over the scene at half their alpha, none where a drag would put the household\'s', () => {
  const m = mounted({ now: OFF, season: MIDWINTER });
  m.screen.open('decorate'); steps(m, 'THE TRAINING YARD');
  const cv = m.main.querySelector('.kdc-pic').children[0], log = [];
  let alpha = 1;
  cv.ctx = new Proxy({}, { set(_, k, v) { if (k === 'globalAlpha') alpha = v; return true; }, get: (_, k) => (k === 'drawImage' ? (img, x, y) => log.push([x, y, alpha]) : k === 'createLinearGradient' ? () => ({ addColorStop() {} }) : () => {}) });
  m.frame();
  // the scene's picture, then the bough from (202, 318) and the sprig from (702, 194), the top left of each box
  assert.deepEqual(log, [[0, 0, 1], [202, 318, 0.5], [702, 194, 0.5]]);
  assert.equal(alpha, 1, 'the alpha is put back');
  // the wall hanging dragged over the sprig's place: the sprig is not drawn under it
  const F = fingers(m);
  F.down(1, 'dc|tile.' + D('hanging')); F.move(1, 40, 40); F.move(1, 726, 240);
  assert.ok(m.focus('dc|place.decor2').classes.includes('target'));
  log.length = 0; m.frame();
  assert.deepEqual(log.filter(x => x[2] === 0.5), [[202, 318, 0.5]]);
  F.up(1, 726, 240);
  assert.deepEqual(m.keep(), { placed: { yard: { decor2: D('hanging') } }, away: [] });
  noneLent(m);
});

test('nothing of the season is ever the household\'s: not in the tray or the Shop\'s owned, not by the address\'s dp= or dg=, and not from the knight', () => {
  // a realm that names the season's sprig as bought and as the knight's, which no collector writes
  const now = { on: true, open: false, purse: 40, owned: [D('season.sprig'), D('tankard')], knight: { medieval: { yard: { decor2: D('season.sprig') } } }, orders: [], renown: { score: 0 },
    ledger: { rate: '+12/h' }, today: { crowns: 0, wages: 0 } };
  for (const decorate of [{ scene: 'yard', pick: 'season.sprig' }, { scene: 'yard', drag: { id: 'season.sprig', x: 126, y: 240 } }, { scene: 'yard', pick: 'season.bough' }]) {
    const m = mounted({ now, season: MIDWINTER, decorate });
    m.screen.open('decorate');
    assert.ok(m.main.querySelector('.kdc-name').textContent.startsWith('THE TRAINING YARD'));
    const tiles = m.main.querySelectorAll('.kdc-tile').map(b => b.dataset.focus);
    assert.ok(tiles.includes('dc|tile.' + D('tankard')) && !tiles.some(t => /season\./.test(t)), JSON.stringify(tiles));
    assert.deepEqual([lineOf(m), m.focus('dc|away'), marked(m, 'kdc-place', 'target')], [HERE, null, 0], JSON.stringify(decorate));
    assert.equal(plain(m.W.keep.placed.yard).decor2, D('season.sprig'), 'laid by the season, not by the knight');
    assert.ok(m.W.keep.ignored.some(f => f.by === 'knight' && f.decoration === D('season.sprig') && f.reason === 'the world does not own it'));
    // the Shop lists the tankard as owned and has no PLACE IT for the sprig
    m.screen.open('shop');
    assert.ok(m.focus('own|' + D('tankard')));
    assert.equal(m.focus('own|' + D('season.sprig')), null);
    noneLent(m);
  }
});

test('the Status page says which season is laid and lists a placement of it left out; with none laid it says nothing of seasons', () => {
  const info = () => ({ version: 'dev', mode: 'demo', view: null });
  const stat = (m, name) => { const d = m.main.querySelectorAll('dl').find(x => x.children[0].textContent === name); return d ? d.children[1].textContent : null; };
  const m = mounted({ now: OFF, season: MIDWINTER }, info);
  m.W.keep.ignored.push({ scene: 'camp', place: 'season1', decoration: D('season.arch'), reason: 'it does not fit the place', by: 'season' });
  m.screen.open('status');
  assert.equal(stat(m, 'Season'), 'Midwinter, from 20 December to 1 January.');
  assert.equal(stat(m, 'Decorations left out'), 'One placement is left out:The camp, place season1: kw.medieval/season.arch, for Midwinter. It does not fit the place.');
  const n = mounted({ now: OFF }, info);
  n.screen.open('status');
  assert.deepEqual([stat(n, 'Season'), stat(n, 'Decorations left out')], [null, null]);
});

/* ---- Resets, the question and the held stepper: what the cold reader found ----------------------- */
const ENTRY = { placed: { battlement: { decor1: D('candle') }, yard: { decor2: D('hanging') } }, away: [] };
const ON = { on: true, open: false, purse: 40, owned: [], knight: {}, orders: [], renown: { score: 0 }, ledger: { rate: '+12/h' }, today: { crowns: 0, wages: 0 } };
const TABARD = { weapon: 'longsword', tabard: 'wine' };

test('a page\'s reset line goes once that page has choices of its own again; a rate\'s RESET and the Decorate resets keep their rule', () => {
  const m = mounted({ now: ON, saved: { look: TABARD, economy: { wage: 20, fix_reward: 30 } } }), key = 'reset|look|knight', undo = 'undo|' + key;
  m.screen.open('knight'); m.press(key);
  assert.ok(m.focus(undo));
  // a choice of a key the reset did not change, on the same page
  m.store.choose('look', 'hair', 'black');
  assert.equal(m.focus(undo), null);
  assert.ok(m.focus(key));
  assert.doesNotMatch(m.main.textContent, /back to the default/);
  // a choice on another page leaves it
  m.press(key); m.store.choose('look', 'monarch', 'b');
  assert.ok(m.focus(undo));
  // the economy's whole-section reset, and a rate's own, which stays while another rate is chosen
  m.screen.open('economy'); m.press('adv');
  m.press('r|wage');
  m.store.choose('economy', 'day_bonus', 60);
  assert.ok(m.focus('undo|rate|wage'));
  m.press('reset|economy');
  m.store.choose('economy', 'wage', 15);
  assert.equal(m.focus('undo|reset|economy'), null);
  // the Decorate page's reset stays through a choice elsewhere
  const d = mounted({ now: OFF, saved: { keep: { medieval: ENTRY } } });
  d.screen.open('decorate'); steps(d, 'THE TRAINING YARD'); d.press('dc|reset');
  d.store.choose('look', 'hair', 'black'); d.frame();
  assert.equal(lineOf(d), 'The training yard is reset. 1 item went to the stores.');
});

/* A second world, Hall, beside the medieval one, with the medieval world's parts. */
const withHall = m => { const cat = m.KW.world.catalogue; m.KW.world.catalogue = () => { const c = cat(); return Object.assign({}, c, { worlds: Object.assign({}, c.worlds, { 'kw.acme/hall': Object.assign({}, c.worlds.medieval, { name: 'Hall' }) }) }); }; return m; };

test('a world chosen shows UNDO beside the line of what it cleared, which puts back the world and every part; neither outlives what it says', () => {
  const was = { look: TABARD, quiet: { scenes: ['camp'], minutes: 30 }, scenes: { disk_full: 'yard' }, display: { clock: 12 } }, HALL = 'kw.acme/hall', cards = ['world=medieval', 'world=' + HALL];
  const m = withHall(mounted({ now: OFF, saved: was })), all = () => { const s = plain(m.store.sections()); return { look: s.look, quiet: s.quiet, scenes: s.scenes, display: s.display }; };
  const line = () => m.main.querySelector('.kws-worlds').querySelector('.kws-note').textContent, undo = () => m.focus('undo|world'), tap = c => { m.focus(c).focus(); m.press(c); };
  const CLEARED = 'Cleared what was chosen here: the weapon (longsword), the tabard (wine), the quiet scenes (camp) and disk full in the training yard.', only = id => ({ look: { world: id }, quiet: { minutes: 30 }, scenes: {}, display: { clock: 12 } });
  m.screen.open('world');
  let writes = 0; m.store.on(() => { writes++; });
  tap(cards[0]);
  assert.deepEqual(all(), only('medieval'));
  assert.equal(line(), 'Medieval chosen: every part is now the world\'s. ' + CLEARED + ' A part changed after this is kept over the world.UNDO');
  assert.equal(undo().attrs['aria-label'], 'Undo: put back the world and the parts as they were');
  assert.equal(m.active(), 'undo|world'); assert.ok(El.shown.contains(undo()), 'brought into sight');
  // the same card again changes nothing and leaves the UNDO
  const kept = line(); tap(cards[0]);
  assert.deepEqual([line(), all()], [kept, only('medieval')]);
  // UNDO, in one write, with the keyboard back on the card
  undo().focus(); writes = 0; m.press('undo|world');
  assert.deepEqual([all(), writes, line(), undo(), m.active()], [was, 1, '', null, cards[0]]);
  // it runs out: the line stays while it is true, and goes with the next part chosen
  tap(cards[0]); m.wait(19900); assert.ok(undo()); m.wait(200);
  assert.deepEqual([undo(), line(), m.active()], [null, kept.slice(0, -4), cards[0]]);
  m.store.choose('look', 'plume', 'gold');
  assert.equal(line(), '');
  // a second world while the first's UNDO stands: its own alone, back to the first
  m.store.clear('look', 'plume'); m.store.choose('look', 'tabard', 'wine');
  tap(cards[0]); tap(cards[1]);
  assert.match(line(), /^Hall chosen: .* Nothing had been changed from it\./);
  m.press('undo|world');
  assert.deepEqual([all(), undo(), m.active()], [only('medieval'), null, cards[1]]);
  // the world chosen already with nothing to clear: the line, and no UNDO
  tap(cards[0]);
  assert.match(line(), /^Medieval chosen: .* Nothing had been changed from it\./);
  assert.deepEqual([undo(), m.active()], [null, cards[0]]);
  // any part chosen over the world ends both, one it had not cleared included, on another page too
  for (const part of [['look', 'plume', 'gold'], ['quiet', 'scenes', ['house']], ['scenes', 'disk_full', 'yard']]) {
    tap(cards[1]); assert.ok(undo()); m.store.choose(...part);
    assert.deepEqual([line(), undo(), m.active()], ['', null, cards[1]], part[1]);
  }
  tap(cards[1]); m.store.choose('quiet', 'minutes', 45); assert.ok(undo(), 'a preference does not');
  m.screen.open('world'); assert.deepEqual([line(), undo()], ['', null], 'opening the screen ends it');
  // the server's answers: a refused write is back as it was, and another display's choice stands
  const server = look => m.store.shared({ look, display: {}, quiet: {}, scenes: {}, economy: {}, keep: {}, wishes: {}, dates: {} });
  for (const now of [TABARD, { world: 'medieval' }, { world: HALL, tabard: 'teal' }]) {
    server(TABARD); tap(cards[1]);
    assert.match(line(), /^Hall chosen for every display: .*UNDO$/);
    server({ world: HALL }); assert.ok(undo(), 'saved');
    server(now);
    assert.deepEqual([line(), undo(), m.active()], ['', null, cards[1]], JSON.stringify(now));
  }
});

test('a world chosen takes away the UNDO of each page\'s reset that would put parts back over it, and leaves the others', () => {
  const was = { look: Object.assign({ monarch: 'b', pet_coat: 'ginger' }, TABARD), quiet: { scenes: ['camp'], minutes: 30 }, scenes: { disk_full: 'yard' }, display: { clock: 12 }, economy: { wage: 20 } }, HALL = 'kw.acme/hall';
  const pages = { knight: 'reset|look|knight', monarch: 'reset|look|monarch', pet: 'reset|look|pet', quiet: 'reset|quiet', scenes: 'reset|scenes', display: 'reset|display|display', economy: 'reset|economy' };
  const go = (m, page) => { m.rail.children.find(b => b.dataset.page === (page === 'economy' ? 'decorate' : page)).click(); if (page === 'economy') m.press('rt|economy'); };
  const stands = (m, page) => { go(m, page); return !!m.focus('undo|' + pages[page]); };
  const made = saved => withHall(mounted({ now: ON, saved: saved || was }));
  for (const [page, after] of [['knight', false], ['monarch', false], ['pet', false], ['quiet', false], ['scenes', false], ['display', true], ['economy', true]]) {
    for (const id of ['medieval', HALL]) {
      const m = made(); m.screen.open(page); m.press(pages[page]); assert.ok(m.focus('undo|' + pages[page]), page);
      go(m, 'world'); m.press('world=' + id);
      const chosen = plain(m.store.sections().look);
      assert.equal(stands(m, page), after, page + ', ' + id);
      if (after) { m.press('undo|' + pages[page]); assert.deepEqual(plain(m.store.sections()[page]), was[page]); }
      assert.deepEqual(plain(m.store.sections().look), chosen, page);
      assert.deepEqual(chosen, { world: id }, page);
    }
  }
  // a reset that cleared the length of the quiet scenes alone changed nothing a world sets
  const q = made({ quiet: { minutes: 30 } }); q.screen.open('quiet'); q.press('reset|quiet'); go(q, 'world'); q.press('world=' + HALL);
  assert.ok(stands(q, 'quiet'));
  // the world chosen a moment ago, chosen again after a part was set over it and reset
  const t = made(); t.screen.open('world'); t.press('world=' + HALL); go(t, 'knight'); t.store.choose('look', 'plume', 'gold'); t.press(pages.knight);
  go(t, 'world'); t.press('world=' + HALL); assert.equal(stands(t, 'knight'), false);
  // a world reset to the default is no choice of one: the knight's UNDO stays
  const w = made(); w.store.chooseWorld(HALL); w.store.choose('look', 'plume', 'gold'); w.screen.open('knight'); w.press(pages.knight); go(w, 'world'); w.press('reset|look|world');
  assert.ok(stands(w, 'knight'));
});

test('on a display where no world was chosen, the card of the world in use has no UNDO unless something gives way to it, and another\'s has', () => {
  const line = m => m.main.querySelector('.kws-worlds').querySelector('.kws-note').textContent, undo = m => m.focus('undo|world'), tap = (m, c) => { m.focus(c).focus(); m.press(c); };
  const a = withHall(mounted({ now: OFF })); a.screen.open('world'); tap(a, 'world=medieval');
  assert.match(line(a), /^Medieval chosen: .* Nothing had been changed from it\. .*world\.$/);
  assert.deepEqual([undo(a), a.active(), plain(a.store.sections().look)], [null, 'world=medieval', { world: 'medieval' }]);
  const b = withHall(mounted({ now: OFF })); b.screen.open('world'); tap(b, 'world=kw.acme/hall');
  assert.ok(undo(b)); b.press('undo|world');
  assert.deepEqual(plain(b.store.sections().look), {});
  // a part config.toml sets gives way, so the display changes and can be put back
  const c = withHall(mounted({ now: OFF })); c.store.defaults({ look: { tabard: 'forest' } }); c.screen.open('world'); tap(c, 'world=medieval');
  assert.match(line(c), /from config\.toml gives way to it/);
  c.press('undo|world');
  assert.equal(c.store.now().values.look.tabard, 'forest');
});

test('the Decorate undo is the world\'s own: a reset in one world shows no line and no UNDO in another, and is there again on coming back', () => {
  const m = mounted({ now: OFF, saved: { keep: { medieval: ENTRY } } });
  m.screen.open('decorate'); steps(m, 'THE TRAINING YARD'); m.press('dc|reset'); m.frame();
  assert.ok(m.focus('undo|keep|medieval'));
  m.useWorld('kw.acme/hall'); m.frame();
  assert.equal(m.focus('undo|keep|medieval'), null);
  assert.equal(lineOf(m), '');
  assert.equal(m.main.querySelectorAll('button').filter(b => b.dataset.focus === 'undo|keep|kw.acme/hall' && !b.hidden).length, 0);
  m.useWorld('medieval'); m.frame();
  assert.equal(lineOf(m), 'The training yard is reset. 1 item went to the stores.');
  m.press('undo|keep|medieval');
  assert.deepEqual(m.keep(), ENTRY);
});

test('the question of every scene is of the page and the world it was asked in, and puts the keyboard on NO', () => {
  const m = mounted({ now: ON, saved: { keep: { medieval: ENTRY } } }), page = k => m.rail.children.find(b => b.dataset.page === k).click();
  m.screen.open('decorate'); m.press('dc|every');
  assert.equal(m.active(), 'dc|no');
  assert.equal(lineOf(m), 'Every scene back to the world\'s layout?');
  // another page, and back
  page('knight'); page('decorate');
  assert.equal(m.focus('dc|yes'), null);
  assert.deepEqual(m.keep(), ENTRY);
  // another tab of the Realm, and back
  m.press('dc|every'); m.press('rt|shop'); m.press('rt|decorate');
  assert.equal(m.focus('dc|yes'), null);
  // another world, and back
  m.press('dc|every'); m.useWorld('kw.acme/hall'); m.useWorld('medieval');
  assert.equal(m.focus('dc|yes'), null);
  assert.deepEqual(m.keep(), ENTRY);
  // another scene already put it away
  m.press('dc|every'); m.press('dc|after');
  assert.equal(m.focus('dc|yes'), null);
});

test('the keyboard goes back to the button that started a reset when its UNDO is pressed or runs out, and after YES or NO', () => {
  const m = mounted({ now: ON, saved: { look: TABARD, economy: { wage: 20 }, keep: { medieval: ENTRY } } }), key = 'reset|look|knight';
  m.screen.open('knight'); m.press(key);
  assert.equal(m.active(), 'undo|' + key);
  m.press('undo|' + key);
  assert.equal(m.active(), key);
  m.press(key); m.wait(20500);
  assert.equal(m.active(), key);
  // a rate: its RESET, and its minus where RESET is greyed
  m.screen.open('economy'); m.press('adv'); m.press('r|wage');
  assert.equal(m.active(), 'undo|rate|wage');
  m.press('undo|rate|wage');
  assert.equal(m.active(), 'r|wage');
  m.press('r|wage'); m.wait(20500);
  assert.equal(m.active(), 'm|wage');
  // Decorate: the scene's reset, and the whole question
  m.screen.open('decorate'); m.press('rt|decorate'); steps(m, 'THE TRAINING YARD'); m.press('dc|reset'); m.frame();
  assert.equal(m.active(), 'undo|keep|medieval');
  m.press('undo|keep|medieval'); m.frame();
  assert.equal(m.active(), 'dc|reset');
  m.press('dc|reset'); m.wait(20500); m.frame();
  assert.equal(m.active(), 'dc|reset');
  m.press('dc|every'); m.press('dc|no');
  assert.equal(m.active(), 'dc|every');
  m.press('dc|every'); m.press('dc|yes'); m.frame();
  assert.equal(m.active(), 'undo|keep|medieval');
  assert.equal(m.keep(), null);
  m.press('undo|keep|medieval'); m.frame(); m.wait(20500); m.frame();
  assert.equal(m.active(), 'dc|every');
});

test('a reset the store refuses says so in the Decorate line, and keeps no UNDO', () => {
  const m = mounted({ now: OFF, saved: { keep: { medieval: ENTRY } } });
  m.store.setKeep = () => false;
  m.screen.open('decorate'); steps(m, 'THE TRAINING YARD'); m.press('dc|reset'); m.frame();
  assert.equal(lineOf(m), 'That could not be saved.');
  assert.deepEqual(m.keep(), ENTRY);
  assert.equal(m.main.querySelectorAll('button').filter(b => b.dataset.focus === 'undo|keep|medieval' && !b.hidden).length, 0);
  m.press('dc|every'); m.press('dc|yes'); m.frame();
  assert.equal(lineOf(m), 'That could not be saved.');
  assert.equal(m.active(), 'dc|every');
});

test('a held stepper lets go, saving nothing, when the pointer is lost, the window loses focus or the page is hidden; a normal release saves once in either order', () => {
  const m = mounted({ now: ON }), wage = () => m.store.now().values.economy.wage, shown = () => m.main.querySelector('.krl-val').textContent;
  m.screen.open('economy'); m.press('adv');
  let writes = 0, captured = []; m.store.on(() => writes++);
  const hold = () => { const b = m.focus('p|wage'); b.setPointerCapture = id => captured.push(id); m.pointer('pointerdown', b); m.wait(400); return b; };
  let b = hold();
  assert.deepEqual(captured, [1]);
  assert.equal(shown(), '13');
  // the capture is lost with no pointerup
  m.pointer('lostpointercapture', b); m.wait(10);
  const stopped = shown();
  m.wait(3000);
  assert.deepEqual([shown(), writes, wage()], [stopped, 0, 12].map(String).map((x, i) => (i ? Number(x) : x)));
  assert.equal(m.main.querySelector('.krl-val').textContent, '12', 'drawn again from what is saved');
  // the window loses the focus
  hold(); m.pointer('blur'); m.wait(3000);
  assert.deepEqual([wage(), writes, shown()], [12, 0, '12']);
  // the page is hidden
  hold(); m.hide(true); m.hide(false); m.wait(3000);
  assert.deepEqual([wage(), writes, shown()], [12, 0, '12']);
  // pointerup, then the capture released: one write
  b = hold(); m.pointer('pointerup'); m.pointer('lostpointercapture', b); m.wait(100);
  assert.deepEqual([wage(), writes], [13, 1]);
  // the capture released first, then pointerup: one write
  b = hold(); m.pointer('lostpointercapture', b); m.pointer('pointerup'); m.wait(100);
  assert.deepEqual([wage(), writes], [14, 2]);
});

test('every scene back says what stays: the knight\'s own placements', () => {
  assert.equal(SCREEN.decorLines.every, 'Every scene is as the world sets it, with what the knight has put up.');
});

/* ---- The bestiary and the trophy wall ------------------------------------------------------------
   An invented household: a realm with the first met creatures met and the first earned of these
   milestones earned, the rest ahead and in reach but for those named in out. */
const MET_AT = [['goblin', '2026-03-14T12:02:31Z', 137], ['fly', '2026-03-14T12:00:14Z', 612430], ['rat', '2026-06-02T12:40:12Z', 3], ['ghost', '2026-08-09T12:11:50Z', 11], ['troll', '2026-09-21T12:37:05Z', 1], ['crow', '2026-10-30T12:20:44Z', 2]];
const WON_AT = [['goblin.1', '2026-03-14', 0, 1], ['stream.1', '2026-03-15', 0, 1], ['rats.1', '2026-06-02', 0, 1], ['watch.100', '2026-06-22', 71, 100], ['ghost.1', '2026-08-09', 0, 1], ['calm.month', '2026-08-14', 19, 30], ['goblin.100', '2026-09-03', 64, 100],
  ['troll.1', '2026-09-21', 0, 1], ['crates.1000', '2026-10-02', 842, 1000], ['crow.1', '2026-10-30', 0, 1], ['backups.500', '2026-11-11', 268, 500], ['flies.1m', '2026-12-01', 612430, 1000000], ['backups.year', '2026-12-14', 206, 365]];
const trophiesOf = n => WON_AT.slice(0, n).map(([id, day]) => ({ id, at: day + 'T12:00:00Z' }));
const beasts = (met, earned, out = []) => Object.assign({}, ON, { bestiary: { since: '2026-03-14T12:00:04Z', met: MET_AT.slice(0, met).map(([id, first, count]) => ({ id, first, count })),
  ahead: WON_AT.slice(earned).map(([id, , have, of]) => ({ id, have, of, reach: !out.includes(id) })) }, trophies: trophiesOf(earned) });
const T = id => D('trophy.' + id), TAB = { scope: 'Met and earned by the household, in every world.', unmet: 'Not met yet' };
const text = (e, sel) => e.querySelectorAll(sel).map(x => x.textContent);
/* The tab's cards under the heading h, each as its own lines of text. */
const cards = (m, cls) => m.main.querySelectorAll('.' + cls).map(c => c.querySelector('.krl-info').children.filter(x => x.textContent).map(x => x.textContent));
const heads = m => text(m.main, '.krl-h');

test('the Bestiary tab with nothing met, with 4 and 7, and with all: the banner, each creature, the trophies newest first and what is ahead in its order', () => {
  const given = { now: beasts(0, 0) }, m = mounted(given);
  m.screen.open('bestiary');
  const figures = () => [m.main.querySelector('.krl-total').textContent, m.main.querySelector('.krl-saving').textContent];
  assert.deepEqual(text(m.main, '.krl-tab'), ['DECORATE', 'SHOP', 'BESTIARY', 'ECONOMY']);
  assert.deepEqual(figures(), ['0 of 6 creatures met', '0 of 13 trophies earned.']);
  assert.deepEqual(heads(m), ['The creatures', 'The trophies', 'Still ahead']);
  assert.ok(cards(m, 'kbs-entry').every(c => c.length === 2 && c[0] === TAB.unmet));
  assert.equal(cards(m, 'kbs-entry')[0][1], 'Small, and fond of doors that are not its own.');
  assert.ok(m.main.textContent.includes('None yet. The first will hang itself in the house, beside the sword.'));
  assert.equal(cards(m, 'kbs-trophy').length, 13);

  given.now = beasts(4, 7); m.lay(); m.screen.open('bestiary');
  assert.deepEqual(figures(), ['4 of 6 creatures met', '7 of 13 trophies earned, 6 on the wall.']);
  assert.deepEqual(cards(m, 'kbs-entry'), [
    ['Goblin', 'Someone banned after failed logins.', 'First seen 14 March 2026', '137 visits'],
    ['Fly', 'An advert blocked.', 'First seen 14 March 2026', '612,430 blocked'],
    ['Rats', 'A disk nearly full. More come as it fills.', 'First seen 2 June 2026', '3 visits'],
    ['Ghost', 'A container unhealthy, failed or stuck restarting.', 'First seen 9 August 2026', '11 visits'],
    [TAB.unmet, 'Something heavy is said to live beyond the wall.'], [TAB.unmet, 'It likes the look of the long rope.']]);
  const all = cards(m, 'kbs-trophy'), name = id => m.W.decorationOf(T(id)).name;
  assert.deepEqual(all.slice(0, 2), [['The 100th goblin', name('goblin.100'), '3 September 2026'], ['A month with no critical condition', name('calm.month'), '14 August 2026']]);
  assert.deepEqual(all[6], ['The first goblin', name('goblin.1'), '14 March 2026']);
  // ahead in the milestones' order, whatever order the state file has them in
  assert.deepEqual(all.slice(7), [['The first troll', 'Comes with the first visit.'], ['The first crow', 'Comes with the first visit.'], ['A million flies', '612,430 of 1,000,000 flies'], ['The 1,000th crate', '842 of 1,000 crates'],
    ['The 500th backup', '268 of 500 backups'], ['A year without a failed backup', 'Never once overdue.', '206 of 365 days']]);
  const bar = m.main.querySelectorAll('.kbs-bar')[1];
  assert.deepEqual(bar.attrs, { role: 'progressbar', 'aria-valuemin': '0', 'aria-valuenow': '842', 'aria-valuemax': '1000', 'aria-label': 'The 1,000th crate' });
  assert.equal(bar.children[0].style.width, '84%');
  // six hang, and the seventh can be hung
  assert.equal(text(m.main, '.kbs-tag').length, 6);
  assert.deepEqual(m.main.querySelectorAll('button').filter(b => (b.dataset.focus || '').startsWith('bs|')).map(b => [b.dataset.focus, b.textContent, b.attrs['aria-label'] || '']),
    [['bs|wall', 'TROPHY WALL', ''], ['bs|goblin.100', 'HANG IT', 'Hang the trophy: ' + name('goblin.100')]]);

  given.now = beasts(6, 13); m.lay(); m.screen.open('bestiary');
  assert.deepEqual(figures(), ['6 of 6 creatures met', '13 of 13 trophies earned, 6 on the wall.']);
  assert.deepEqual(heads(m), ['The creatures', 'The trophies'], 'nothing is ahead');
  assert.deepEqual(cards(m, 'kbs-entry')[4], ['Troll', 'An attack: a flood of failed logins.', 'First seen 21 September 2026', '1 visit']);
});

test('a creature is named by the pack that draws it: the foe and the pest chosen, and the one a world stages of its own', () => {
  const KW = withMedieval(), BP = KW.bestiaryPage, imp = { name: 'Imp', size: [40, 60], anchor: [20, 60], pose: () => ({}) };
  KW.scenes['test.hall/vault'] = { stages: { disk_full: { players: [{ who: 'creature.imp', creature: imp, loop: { period: 1000, keys: [{ pose: ['sit', 'stand'] }] } }] } } };
  try {
    const own = id => BP.ownOf('test.hall', id), api = { trophy: () => null, decOf: () => null, up: () => false, foe: 'Bandit', critter: 'Moth', own };
    assert.deepEqual([own('rat').name, own('rat').pose, own('ghost'), own('goblin'), BP.ownOf('kw.medieval', 'rat')], ['Imp', 'sit', null, null, null]);
    assert.deepEqual(plain(BP.model(beasts(4, 0), api).creatures.map(c => c.name)), ['Bandit', 'Moth', 'Imp', 'Ghost', TAB.unmet, TAB.unmet]);
    // a medieval scene that stages each of the four, with the creature the picture is made of
    for (const [id, c] of Object.entries(BP.CREATURES)) if (c.stage) assert.ok(Object.entries(KW.scenes).some(([n, sc]) => !n.includes('/') && sc.stages && sc.stages[c.stage] && sc.stages[c.stage].players.some(p => p.who === 'creature.' + id)), id);
    // the words cover every creature and every milestone there is
    assert.deepEqual(Object.keys(BP.CREATURES), plain(KW.state.CREATURES));
    assert.deepEqual(Object.keys(BP.MILESTONES).sort(), plain(KW.pack.MILESTONES).slice().sort());
  } finally { delete KW.scenes['test.hall/vault']; }
});

test('a milestone out of reach says why, one line for each, and so does the creature it would bring', () => {
  const ids = WON_AT.map(x => x[0]).filter(id => id !== 'watch.100'), m = mounted({ now: beasts(0, 0, ids) }), rows = () => m.main.querySelectorAll('.kbs-trophy');
  m.screen.open('bestiary');
  const said = Object.fromEntries(rows().map(r => [r.querySelector('.name').textContent, [r.classes.includes('out'), r.querySelector('.krl-info').children.at(-1).textContent]]));
  const want = { 'The first goblin': 'No ban list is read, so no goblins come (see [sources.security]).', 'The 100th goblin': 'No ban list is read, so no goblins come (see [sources.security]).',
    'The first troll': 'No ban list is read, so no troll comes (see [sources.security]).', 'The first stream': 'No media server is read, so no streams start (see [sources.streams]).',
    'The first rats': 'No disk is read, so no rats come (see [sources.host]).', 'The first ghost': 'No containers are read, so no ghost comes (see [sources.containers]).',
    'The first crow': 'The internet is not watched, so no crow comes (see [sources.wan]).', 'A million flies': 'No ad blocker is read, so no flies come (see [sources.adblock]).',
    'The 1,000th crate': 'No library is read, so no crates come (see [sources.sonarr], [sources.radarr], [sources.lidarr] or [sources.imports]).',
    'The 500th backup': 'No backup is read, so none is counted (see [sources.backup]).', 'A year without a failed backup': 'No backup is read, so none is counted (see [sources.backup]).',
    'A month with no critical condition': 'Nothing that could turn critical is read, so a calm month cannot be told (see [sources.wan] or [sources.security]).' };
  for (const k of Object.keys(want)) assert.deepEqual(said[k], [true, want[k]], k);
  assert.deepEqual(said['100 days on watch without a gap'], [false, '71 of 100 days']);
  assert.equal(m.main.querySelectorAll('.kbs-bar').length, 7, 'each bar is kept');
  assert.deepEqual(cards(m, 'kbs-entry').map(c => c[1]), ['The first goblin', 'A million flies', 'The first rats', 'The first ghost', 'The first troll', 'The first crow'].map(k => want[k]));
});

test('the Bestiary tab with a collector that keeps no bestiary, with the realm\'s file left alone, and with the realm off', () => {
  const given = { now: Object.assign({}, ON, { bestiary: null, trophies: [] }) }, m = mounted(given), lines = () => text(m.main, '.kws-line');
  m.screen.open('bestiary');
  assert.deepEqual(lines(), ['This collector keeps no bestiary yet. Update it to see one here.']);
  given.now = { on: true, open: false, problem: 'The realm file is of a later release and is left alone.', admin: null, purse: null };
  m.lay(); m.screen.open('bestiary');
  assert.deepEqual(lines(), ['The realm file is of a later release and is left alone.']);
  // off: the Decorate page alone, which keeps the door to the wall since the trophies stay
  given.now = { on: false, owned: [], knight: {}, trophies: trophiesOf(2) };
  m.lay(); m.screen.open('bestiary');
  assert.equal(m.main.querySelectorAll('.krl-tab').length, 0);
  steps(m, 'THE HOUSE'); m.press('dc|wall');
  assert.equal(m.focus('dc|place.trophy1').attrs['aria-label'], 'The trophy wall, place 1: ' + lowerOf(m, T('goblin.1')) + '.');
});
const lowerOf = (m, d) => { const n = m.W.decorationOf(d).name; return 'the ' + n.charAt(0).toLowerCase() + n.slice(1); };

const hungNow = m => plain(m.W.keep.trophies.hung), storesNow = m => plain(m.W.keep.trophies.stores);
const SIX = { trophy1: T('goblin.1'), trophy2: T('stream.1'), trophy3: T('rats.1'), trophy4: T('watch.100'), trophy5: T('ghost.1'), trophy6: T('calm.month') };
const nameOf = (m, d) => m.W.decorationOf(d).name;

test('the trophy wall by taps and by keys: one hung from the stores, two changed over, one put away, and as earned with UNDO, every other decoration left as it is', () => {
  const entry = { placed: { battlement: { decor1: D('candle') } }, away: [D('horn')] }, m = mounted({ now: beasts(4, 7), saved: { keep: { medieval: entry } } });
  m.screen.open('decorate'); steps(m, 'THE HOUSE');
  // one door stands for the six, and the page's tray lists no trophy
  assert.deepEqual(m.main.querySelectorAll('.kdc-place').map(b => b.dataset.focus), ['dc|place.decor1', 'dc|wall']);
  assert.ok(!m.main.querySelectorAll('.kdc-tile').some(b => /trophy/.test(b.dataset.focus)));
  m.focus('dc|wall').focus(); m.press('dc|wall'); m.frame();
  assert.equal(m.active(), 'dc|back');
  assert.deepEqual(m.main.querySelectorAll('.kdc-place').map(b => b.dataset.focus), [1, 2, 3, 4, 5, 6].map(n => 'dc|place.trophy' + n));
  assert.deepEqual(m.main.querySelectorAll('.kdc-tile').map(b => b.dataset.focus), ['dc|tile.' + T('goblin.100')]);
  assert.deepEqual([m.focus('dc|reset'), m.focus('dc|every'), m.focus('dc|after')], [null, null, null]);
  assert.deepEqual(hungNow(m), SIX);

  m.press('dc|tile.' + T('goblin.100'));
  assert.equal(lineOf(m), nameOf(m, T('goblin.100')) + ': tap a place to hang it, or drag it there.');
  assert.ok(m.main.querySelectorAll('.kdc-place').every(b => b.classes.includes('lit')), 'a full place takes it too');
  m.press('dc|place.trophy5'); m.frame();
  assert.equal(lineOf(m), nameOf(m, T('goblin.100')) + ' is on the wall. ' + nameOf(m, T('ghost.1')) + ' is in the stores.');
  assert.deepEqual([hungNow(m), storesNow(m)], [Object.assign({}, SIX, { trophy5: T('goblin.100') }), [T('ghost.1')]]);
  // two that hang change places
  m.press('dc|place.trophy1'); m.press('dc|place.trophy6');
  assert.deepEqual(hungNow(m), Object.assign({}, SIX, { trophy5: T('goblin.100'), trophy1: T('calm.month'), trophy6: T('goblin.1') }));
  // with one that hangs in hand, one of the tray takes its place
  m.press('dc|place.trophy2'); m.press('dc|tile.' + T('ghost.1'));
  assert.deepEqual([hungNow(m).trophy2, storesNow(m)], [T('ghost.1'), [T('stream.1')]]);
  // put away, its place stays free, and nothing hangs itself there
  m.press('dc|place.trophy3'); m.press('dc|away');
  assert.equal(lineOf(m), nameOf(m, T('rats.1')) + ' is in the stores.');
  assert.deepEqual([hungNow(m).trophy3, storesNow(m)], [undefined, [T('rats.1'), T('stream.1')]]);
  const battlement = () => [m.keep().placed.battlement, m.keep().away.filter(d => !/trophy/.test(d))];
  assert.deepEqual(battlement(), [entry.placed.battlement, entry.away]);
  // as earned, and back
  const was = m.keep();
  m.press('dc|earned');
  assert.equal(lineOf(m), 'The first six earned are up again.');
  assert.deepEqual([m.keep(), hungNow(m)], [entry, SIX]);
  m.press('undo|keep|medieval');
  assert.deepEqual(m.keep(), was);
  m.press('dc|earned'); m.press('dc|earned');
  // pressed again, it leaves the UNDO in sight, and says so once that has gone
  assert.equal(lineOf(m), 'The first six earned are up again.');
  assert.ok(m.focus('undo|keep|medieval'));
  m.wait(21000); m.press('dc|earned');
  assert.equal(lineOf(m), 'The wall is already as earned.');
  assert.deepEqual(m.keep(), entry);
  m.focus('dc|back').focus(); m.press('dc|back'); m.frame();
  assert.equal(m.active(), 'dc|wall');
});

test('the trophy wall by a drag: to a free place, to a full one, and off the wall', () => {
  const m = mounted({ now: beasts(4, 2) }), P = m.W.decorPlaces('house');
  m.screen.open('wall');
  assert.deepEqual(hungNow(m), { trophy1: T('goblin.1'), trophy2: T('stream.1') });
  // the document's elements are all 960 by 600 at the corner, so the wall's 304 by 190 fills it
  const view = plain(m.KW.bestiaryPage.viewOf('house', [1, 2, 3, 4, 5, 6].map(n => SCREEN.placeBox(P['trophy' + n])), 960, 600, SCREEN.TOUCH, [960, 600]));
  assert.deepEqual([view.x, view.y, view.w, view.h], [588, 132, 304, 190]);
  const at = p => [(P[p].x - view.x) * view.s, (P[p].y + 20 - view.y) * view.s];
  const dragged = (from, [x, y]) => { const el = m.focus(from); const ev = (type, px, py) => ({ type, pointerId: 1, pointerType: 'mouse', isPrimary: true, button: 0, clientX: px, clientY: py, preventDefault() {}, stopPropagation() {}, target: el });
    m.send('pointerdown', ev('pointerdown', 5, 5), el); m.send('pointermove', ev('pointermove', 40, 40)); m.send('pointermove', ev('pointermove', x, y)); m.send('pointerup', ev('pointerup', x, y)); };
  dragged('dc|place.trophy1', at('trophy6'));
  assert.deepEqual(hungNow(m), { trophy6: T('goblin.1'), trophy2: T('stream.1') });
  dragged('dc|place.trophy6', at('trophy2'));
  assert.deepEqual(hungNow(m), { trophy2: T('goblin.1'), trophy6: T('stream.1') });
  dragged('dc|place.trophy2', [-50, -50]);
  assert.deepEqual([hungNow(m), storesNow(m)], [{ trophy6: T('stream.1') }, [T('goblin.1')]]);
});

test('HANG IT opens the wall with that trophy in hand; another display\'s change and a poll are shown, never under a finger, and the keyboard stays where it was', () => {
  const given = { now: beasts(4, 7) }, m = mounted(given);
  m.screen.open('bestiary'); m.press('bs|goblin.100');
  assert.equal(lineOf(m), nameOf(m, T('goblin.100')) + ': tap a place to hang it, or drag it there.');
  m.press('rt|bestiary');
  // a poll with nothing new leaves the page's elements alone
  const row = () => m.main.querySelector('.kbs-entry'), first = row();
  given.now = beasts(4, 7); m.lay(); m.screen.realm();
  assert.equal(row(), first);
  m.focus('bs|wall').focus();
  given.now = beasts(5, 8); m.wait(1000); m.lay(); m.screen.realm(); m.frame();
  assert.equal(m.main.querySelector('.krl-total').textContent, '5 of 6 creatures met');
  assert.equal(m.active(), 'bs|wall');
  // a finger down: the page waits for it
  const held = row();
  m.send('pointerdown', { pointerType: 'touch' }, m.kws);
  given.now = beasts(6, 9); m.lay(); m.screen.realm(); m.wait(2000);
  assert.equal(row(), held);
  m.send('pointerup', { pointerType: 'touch' }); m.wait(400);
  assert.equal(m.main.querySelector('.krl-total').textContent, '6 of 6 creatures met');
  // the wall, as another display has set it since
  m.press('bs|wall');
  m.store.setKeep('medieval', { placed: { house: { trophy1: T('crates.1000') } }, away: [T('goblin.1')] });
  m.wait(400);
  assert.equal(m.focus('dc|place.trophy1').attrs['aria-label'], 'The trophy wall, place 1: ' + lowerOf(m, T('crates.1000')) + '.');
  // a refusal is said, and changes nothing
  const was = m.keep(); m.store.setKeep = () => false;
  m.press('dc|place.trophy1'); m.press('dc|away'); m.frame();
  assert.equal(lineOf(m), 'That could not be saved.');
  assert.deepEqual(m.keep(), was);
});

/* Fingers on the mounted screen: down(id, focus, x, y), move and up, as the browser sends them, and
   click(el, detail), which returns whether the click reached the element. */
function fingers(m) {
  const ev = (id, x, y, el, type = 'touch') => ({ pointerId: id, pointerType: type, isPrimary: id === 1, button: 0, clientX: x, clientY: y, preventDefault() {}, stopPropagation() {}, target: el, currentTarget: el });
  const down = (id, focus, x = 5, y = 5) => { const el = m.focus(focus), e = ev(id, x, y, el); m.send('pointerdown', e); m.send('pointerdown', e, m.kws); m.send('pointerdown', e, el); };
  const move = (id, x, y) => m.send('pointermove', ev(id, x, y)), up = (id, x = 5, y = 5) => m.send('pointerup', ev(id, x, y));
  const click = (el, detail) => { let on = true; const e = { detail, preventDefault() {}, stopPropagation() { on = false; }, target: el }; m.send('click', e); if (on) m.send('click', e, el); return on; };
  const drag = (focus, x, y) => { down(1, focus); move(1, 40, 40); move(1, x, y); up(1, x, y); };
  return { down, move, up, click, drag, tap: f => { down(1, f); up(1); } };
}
const phoneSize = { matchMedia: q => ({ matches: matches(390, 664)(q) }) };

test('a tap on an item keeps the page where it was scrolled, and the click that follows it presses nothing; a click with no press before it is a tap', () => {
  for (const [page, item, below] of [['wall', 'dc|tile.' + T('goblin.1'), 'dc|earned'], ['decorate', 'dc|tile.' + D('tankard'), 'dc|reset']]) {
    const entry = page === 'wall' ? { away: [T('goblin.1')] } : { placed: { house: { decor1: D('candle') } } };
    const m = mounted({ now: Object.assign(beasts(4, 7), { owned: [D('tankard')] }), saved: { keep: { medieval: entry } } }), F = fingers(m), was = m.keep(), box = () => m.main.querySelector('.kdc');
    m.screen.open(page); if (page === 'decorate') steps(m, 'THE HOUSE');
    if (!m.focus(item)) m.press('dc|more');
    box().scrollTop = 140; const old = box();
    F.tap(item);
    assert.notEqual(box(), old, 'the page was built again');
    assert.equal(box().scrollTop, 140, page);
    assert.ok(m.focus(item).classes.includes('on'), page);
    // the browser's click, on the button that is there now
    assert.equal(F.click(m.focus(below), 1), false, page);
    assert.deepEqual(m.keep(), was);
    // the next one is not stopped: after a press of its own, or later, or a key's
    F.tap(item); assert.equal(F.click(m.focus('dc|back') || m.focus('dc|after'), 0), true);
    // a display that takes 700 ms to build the page: the click waits for that, and is stopped all the same
    m.screen.open(page); if (page === 'decorate') steps(m, 'THE HOUSE');
    if (!m.focus(item)) m.press('dc|more');
    F.down(1, item);
    const find = m.main.querySelector; let slow = true;
    m.main.querySelector = function (q) { if (slow) { slow = false; m.wait(700); } return find.call(this, q); };
    F.up(1); delete m.main.querySelector;
    assert.equal(slow, false);
    assert.equal(F.click(m.focus(below), 1), false, page);
    // and a quick second tap on another button is its own
    F.tap(item); F.down(1, 'dc|' + (page === 'wall' ? 'back' : 'after')); F.up(1);
    assert.equal(F.click(m.focus('dc|' + (page === 'wall' ? 'back' : 'after')), 1), true, page);
    m.screen.open(page); if (page === 'decorate') steps(m, 'THE HOUSE');
    if (!m.focus(item)) m.press('dc|more');
    F.tap(item); m.wait(600);
    // a screen reader's click says it is a first click, with no press before it
    assert.equal(F.click(m.focus(item), 1), true);
    assert.ok(!m.focus(item).classes.includes('on'), 'and taps the item: here it is let go');
    // the wall and the scenes are two pages, and each starts at its top
    if (page === 'wall') { box().scrollTop = 140; m.press('dc|back'); assert.ok(m.focus('dc|after') && !box().scrollTop); }
  }
});

test('HANG IT shows the page of the tray that has the trophy, the focus on it and nothing scrolled; BACK returns to where the wall was opened', () => {
  const m = mounted({ now: beasts(4, 13) });
  m.screen.open('bestiary');
  // the tray lists the newest first, so the seventh earned is on its last page
  const id = T(WON_AT[6][0]);
  m.main.querySelector('.kws-list').scrollTop = 300;
  m.press('bs|' + WON_AT[6][0]);
  assert.ok(m.focus('dc|tile.' + id).classes.includes('on'));
  assert.equal(m.focus('dc|more').disabled, true);
  assert.deepEqual([m.active(), El.scrolled], ['dc|tile.' + id, false]);
  m.press('dc|back');
  assert.deepEqual([m.main.querySelectorAll('.kbs-entry').length, m.main.querySelector('.kws-list').scrollTop, m.active()], [6, 300, 'bs|' + WON_AT[6][0]]);
  m.press('bs|wall');
  assert.equal(m.focus('dc|back').attrs['aria-label'], 'Back to the bestiary');
  m.press('dc|back');
  assert.ok(m.focus('bs|wall'));
  // opened by the house's own door, it goes back to the house
  m.press('rt|decorate'); steps(m, 'THE HOUSE'); m.press('dc|wall');
  assert.equal(m.focus('dc|back').attrs['aria-label'], 'Back to the house');
  m.press('dc|back');
  assert.ok(m.focus('dc|wall'));
  // a change of tab or of page leaves the wall, with nothing in hand
  for (const away of [['rt|shop', 'rt|decorate'], ['rail|knight', 'rail|decorate']]) {
    m.press('dc|wall'); m.press('dc|place.trophy1');
    const go = f => (f.startsWith('rail|') ? m.rail.children.find(b => b.dataset.focus === f || b.dataset.page === f.slice(5)) : m.focus(f)).click();
    go(away[0]); go(away[1]);
    assert.ok(m.focus('dc|wall') || m.main.querySelector('.kdc-name').textContent, away[0]);
    assert.equal(m.focus('dc|back'), null, away[0]);
    assert.equal(m.focus('dc|away'), null, away[0]);
    steps(m, 'THE HOUSE');
  }
});

test('on a phone only the tray puts an item away: a swipe that began on one leaves it, on the wall and in a scene', () => {
  for (const [globals, puts] of [[phoneSize, false], [undefined, true]]) for (const [page, place, item] of [['wall', 'dc|place.trophy1', T('goblin.1')], ['decorate', 'dc|place.decor1', D('shield')]]) {
    const m = mounted({ now: beasts(4, 2) }, null, globals), F = fingers(m), says = page + (puts ? ' wide' : ' phone');
    const up = () => Object.assign({}, hungNow(m), plain(m.W.keep.placed).house), key = place.split('.')[1];
    m.screen.open(page); if (page === 'decorate') steps(m, 'THE HOUSE');
    // the line of the change before is not told during a drag
    F.tap(place); assert.notEqual(lineOf(m), '', says);
    F.down(1, place); F.move(1, 40, 40); F.move(1, 30, -300); m.frame();
    assert.equal(lineOf(m), '', says);
    F.up(1, 30, -300);
    assert.equal(up()[key] === item, !puts, says);
    if (puts) continue;
    m.frame(); assert.equal(lineOf(m), '', says);
    // every box is the stage's here, so the tray is put under it
    const tray = m.main.querySelector('.kdc-tray'); tray.getBoundingClientRect = () => ({ left: 0, right: 960, top: 700, bottom: 800, width: 960, height: 100 });
    F.down(1, place); F.move(1, 40, 40);
    m.main.querySelector('.kdc-tray').getBoundingClientRect = tray.getBoundingClientRect;
    F.move(1, 30, 750); F.up(1, 30, 750);
    assert.notEqual(up()[key], item, says + ' on the tray');
  }
});

test('one finger lifted leaves the page unbuilt under another, a second one takes nothing over, and opening or closing the screen forgets them all', () => {
  const given = { now: beasts(4, 2) }, m = mounted(given), F = fingers(m), row = () => m.main.querySelector('.kbs-entry');
  let n = 2; const heard = () => { given.now = beasts(4, ++n); m.lay(); m.screen.realm(); m.wait(400); };
  m.screen.open('bestiary'); m.wait(400);
  const finger = (id, primary) => m.send('pointerdown', { pointerId: id, pointerType: 'touch', isPrimary: primary }, m.kws);
  const first = row(); finger(1, true); finger(2, false);
  m.send('pointerup', { pointerId: 1, pointerType: 'touch' }); heard();
  assert.equal(row(), first);
  m.send('pointerup', { pointerId: 2, pointerType: 'touch' }); m.wait(400);
  assert.notEqual(row(), first);
  // a finger whose pointerup never came: the screen closed and opened again is free of it, and so is
  // one that a new first finger is put down on
  finger(3, true); m.screen.close(); m.screen.open('bestiary'); m.wait(400);
  const second = row(); heard();
  assert.notEqual(row(), second);
  finger(4, true); finger(5, true); m.send('pointerup', { pointerId: 5, pointerType: 'touch' });
  const third = row(); heard();
  assert.notEqual(row(), third);
  // a drag and a second finger on another trophy
  m.press('bs|wall');
  const was = hungNow(m);
  F.down(1, 'dc|place.trophy1'); F.move(1, 40, 40); F.down(2, 'dc|place.trophy2'); F.move(2, -50, -50); F.up(2, -50, -50);
  assert.deepEqual(hungNow(m), was);
  F.move(1, -50, -50); F.up(1, -50, -50);
  assert.deepEqual(Object.values(hungNow(m)).includes(was.trophy1), false);
  assert.equal(hungNow(m).trophy2, was.trophy2);
});

test('the window turned while an item is pressed or dragged: the scene is sized anew under it, and the item goes where the pointer then is', () => {
  const globals = { matchMedia: q => ({ matches: matches(...El.box)(q) }) }, turn = (m, w, h) => { El.box = [w, h]; m.resize(); };
  for (const page of ['wall', 'decorate']) {
    const [from, to] = page === 'wall' ? ['trophy1', 'trophy6'] : ['decor1', 'decor2'], at = 'dc|place.' + from;
    const made = () => { const m = mounted({ now: beasts(4, 2) }, null, globals), F = fingers(m); m.screen.open(page); if (page === 'decorate') steps(m, 'THE CAMP'); return { m, F, P: m.W.decorPlaces(page === 'wall' ? 'house' : 'camp') }; };
    const here = m => (page === 'wall' ? hungNow(m) : plain(m.W.keep.placed).camp || {});
    // the point of the window over the middle of a place, at the size the window has now
    const over = (m, P, p) => { const b = SCREEN.placeBox(P[p]), v = page === 'wall' ? plain(m.KW.bestiaryPage.viewOf('house', [1, 2, 3, 4, 5, 6].map(n => SCREEN.placeBox(P['trophy' + n])), ...El.box, SCREEN.TOUCH, [960, 600])) : { x: 0, y: 0, s: Math.min(El.box[0] / 960, El.box[1] / 600) };
      return [((b[0] + b[2]) / 2 - v.x) * v.s, ((b[1] + b[3]) / 2 - v.y) * v.s]; };
    const styles = m => JSON.stringify([m.main.querySelector('.kdc-pic').style].concat(m.main.querySelectorAll('.kdc-place').map(b => [b.style, b.children[0].style])));
    for (const dragging of [true, false]) {
      const { m, F, P } = made(), item = here(m)[from], pressed = m.focus(at), says = page + (dragging ? ', dragging' : ', pressed');
      assert.ok(item, says);
      F.down(1, at); if (dragging) { F.move(1, 40, 40); F.move(1, 300, 200); }
      turn(m, 480, 900);
      assert.equal(m.focus(at), pressed, says + ': the button pressed stays in the page');
      const sized = styles(m), [x, y] = over(m, P, to);
      F.move(1, x - 20, y); F.move(1, x, y);
      assert.ok(m.focus('dc|place.' + to).classes.includes('target'), says);
      F.up(1, x, y);
      assert.deepEqual([here(m)[to], here(m)[from]], [item, undefined], says);
      // the page as it is built for that size is the one the drag was over
      assert.equal(styles(m), sized, says);
    }
    // lifted with no move after the turn: where it is lifted counts
    const a = made(), item = here(a.m)[from];
    a.F.down(1, at); a.F.move(1, 40, 40); turn(a.m, 480, 900); a.F.up(1, ...over(a.m, a.P, to));
    assert.equal(here(a.m)[to], item, page);
    // a finger that keeps still is elsewhere in the window once it has turned, and is a tap all the same
    const b = made(), was = JSON.stringify(here(b.m));
    b.F.down(1, at); turn(b.m, 480, 900); b.F.move(1, 300, 700); b.F.up(1, 302, 701);
    assert.deepEqual([JSON.stringify(here(b.m)), b.m.focus(at).classes.includes('picked')], [was, true], page);
    // the pointer taken by the browser as it turns: the item is back, and the page is the new size's
    const c = made();
    c.F.down(1, at); c.F.move(1, 300, 200); turn(c.m, 480, 900); c.m.send('pointercancel', { pointerId: 1, pointerType: 'touch' });
    assert.deepEqual([JSON.stringify(here(c.m)), c.m.main.querySelectorAll('.kdc-place').some(q => q.classes.includes('lit'))], [was, false], page);
  }
});

/* The Shop with its rows as they stand in the window: 100 tall, 108 apart, then 60 and 68 from 500
   down once turned, and nowhere while the screen is shut; ev sends an event to the fourth row's grip. */
function shopRows() {
  const m = mounted({ now: ON }), grips = () => m.main.querySelectorAll('.krl-grip');
  m.sizes = [0, 108, 100];
  const placed = () => grips().forEach((g, i) => { const row = g.parent; row.getBoundingClientRect = () => { const [top, step, height] = m.kws.hidden ? [0, 0, 0] : m.sizes, moved = /\((.*)px/.exec(row.style.transform || '(0px'); return { left: 0, top: top + i * step + (m.kws.hidden ? 0 : +moved[1]), width: 300, height }; }; });
  const open = () => { m.screen.open('shop'); placed(); };
  open();
  return Object.assign(m, { open, placed, grips, turn: () => { m.sizes = [500, 68, 60]; m.resize(); },
    ev: (type, y, grip = grips()[3]) => m.send(type, { pointerId: 1, pointerType: 'mouse', button: 0, clientY: y, preventDefault() {} }, grip) });
}
const wishNames = m => m.main.querySelector('.krl-wishes').querySelectorAll('.name').map(n => n.own);

test('a row of the wish list dragged by its grip goes where the pointer is, turned window or not; a press that kept still, and a cancelled one, leave it', () => {
  const names = wishNames, made = shopRows;
  const moved = (m, was) => names(m).indexOf(was[3]);
  const a = made(), was = names(a);
  a.ev('pointerdown', 374); a.ev('pointermove', 480); a.ev('pointermove', 590); a.ev('pointerup', 590);
  assert.equal(moved(a, was), 5);
  // turned: half way down the row of 500 + 5 * 68 is 870
  const b = made(); b.ev('pointerdown', 374); b.ev('pointermove', 400); b.turn(); b.ev('pointermove', 870); b.ev('pointerup', 870);
  assert.equal(moved(b, was), 5);
  // and lifted with no move after the turn
  const l = made(); l.ev('pointerdown', 374); l.ev('pointermove', 400); l.turn(); l.ev('pointerup', 870);
  assert.equal(moved(l, was), 5);
  const c = made(); c.ev('pointerdown', 374); c.turn(); c.ev('pointermove', 600); c.ev('pointerup', 602);
  assert.equal(moved(c, was), 3);
  const d = made(); d.ev('pointerdown', 374); d.ev('pointermove', 590); d.ev('pointercancel', 0);
  assert.equal(moved(d, was), 3);
});

test('a row held by its grip: Escape lets go of it and then closes the screen; closing it any way, or losing the pointer, writes nothing, then or at the release', () => {
  const none = m => assert.deepEqual(plain(m.store.sections().wishes), {});
  const m = shopRows(), was = wishNames(m);
  // a hover with no button down, on the page as it is now
  const still = says => { m.placed(); none(m); m.ev('pointermove', 900); m.ev('pointerup', 900); none(m); assert.deepEqual([wishNames(m), m.grips()[3].parent.style.transform], [was, undefined], says); };
  for (const [says, leave, shut] of [['DONE', () => m.done.click(), true], ['Escape', () => m.key('Escape'), false], ['a minute without a touch', () => m.wait(61000), true], ['opened again under it', () => m.screen.open('shop'), false],
    ['the window left', () => m.blur(), false], ['the capture lost', () => { m.ev('lostpointercapture'); m.wait(1); }, false]]) {
    const grip = m.grips()[3];
    m.ev('pointerdown', 374); m.ev('pointermove', 590); leave();
    assert.equal(!m.screen.isOpen(), shut, says);
    m.ev('pointerup', 590, grip); none(m);
    if (shut) m.open();
    still(says);
  }
  m.key('Escape');
  assert.equal(m.screen.isOpen(), false, 'with nothing held it closes');
});

test('what lands while a row of the wish list is held waits for it: a save, and the line that says one failed', () => {
  const m = shopRows(), was = wishNames(m);
  for (const lands of [() => m.store.choose('display', 'clock', m.store.now().values.display.clock === 12 ? 24 : 12), () => m.screen.note(''), () => m.screen.note('Not saved: the disk is full')]) {
    const grip = m.grips()[3], before = wishNames(m), x = before[3];
    m.ev('pointerdown', 374); m.ev('pointermove', 480); lands(); m.wait(400);
    assert.ok(m.grips()[3] === grip, 'the row held stays in the page');
    m.ev('pointermove', 590); m.ev('pointerup', 590);
    assert.equal(wishNames(m).indexOf(x), 5);
    assert.ok(m.grips()[3] !== grip, 'and the page is built again once it is let go');
    m.placed();
  }
  // put down where it was, with the list already in that order: built again all the same
  const grip = m.grips()[3]; m.ev('pointerdown', 374); m.store.choose('display', 'clock', 12); m.ev('pointerup', 374);
  assert.ok(m.grips()[3] !== grip);
});

test('an UNDO whose time runs out under a finger or the mouse\'s button waits for it to lift and for its click', () => {
  for (const type of ['touch', 'mouse']) {
    const m = mounted({ now: OFF, saved: { look: TABARD } }), key = 'reset|look|knight', undo = () => m.focus('undo|' + key), at = { pointerId: 1, pointerType: type, isPrimary: true };
    const down = () => m.send('pointerdown', at, m.kws), up = () => m.send('pointerup', at);
    m.screen.open('knight'); m.press(key); m.wait(19900);
    const pressed = undo();
    down(); m.wait(400);
    assert.ok(undo() === pressed, type + ': the button pressed stays in the page');
    // the click comes a little after the lift, a tick between them
    up(); m.wait(40); assert.ok(undo() === pressed, type);
    pressed.click();
    assert.deepEqual(plain(m.store.sections().look), TABARD, type);
    // and with nothing pressed it goes
    m.press(key); m.wait(19900); down(); m.wait(400); up(); m.wait(400);
    assert.ok(!undo(), type);
    // one that can no longer be put back leaves the page alone under a press too
    m.store.choose('look', 'tabard', 'wine'); m.press(key); m.wait(400); const last = undo(); assert.ok(last);
    down(); m.store.canPutBack = () => false; m.wait(400); assert.ok(undo() === last, type);
    up(); m.wait(400); assert.ok(!undo(), type);
  }
});

/* What another display chose, as the server gives it at a poll: the settings whole, over what is saved here. */
const elsewhere = (m, o) => m.store.shared(Object.assign({ v: 1 }, plain(m.store.sections()), o));

test('a choice made on another display waits for the press that is down and its click, and shows straight after; one made here shows at once', () => {
  const opt = (m, f) => m.focus(f).attrs['aria-pressed'] === 'true';
  for (const type of ['touch', 'mouse']) {
    const m = mounted({ now: OFF }), F = fingers(m), at = { pointerId: 1, pointerType: type, isPrimary: true, button: 0 };
    const down = f => { const el = m.focus(f); m.send('pointerdown', at, m.kws); return el; }, up = () => m.send('pointerup', at);
    elsewhere(m, {}); m.screen.open('display'); m.wait(1000);
    for (const [says, news, shown] of [['a choice', () => elsewhere(m, { display: { clock: 12 } }), () => opt(m, 'clock=12')],
      ['the server\'s word on a save', () => m.screen.note('Not saved: the disk is full'), () => m.scope.textContent === 'Not saved: the disk is full']]) {
      const pressed = down('temperature=fahrenheit');
      news(); m.wait(700);
      assert.ok(pressed.isConnected, type + ', ' + says + ': the button pressed stays in the page');
      up(); m.wait(40);
      assert.ok(pressed.isConnected, type + ', ' + says + ': and for its click, a little after the lift');
      F.click(pressed, 1); m.wait(1);
      assert.deepEqual([m.store.sections().display.temperature, opt(m, 'temperature=fahrenheit'), shown()], ['fahrenheit', true, true], type + ', ' + says);
      m.store.clear('display', 'temperature');
    }
    // a click that changes nothing lets the change in as soon; a press with no click, once its click is out of the question
    const same = down('temperature=celsius'); elsewhere(m, { display: { clock: 24, temperature: 'celsius' } }); up(); F.click(same, 1); m.wait(1);
    assert.ok(opt(m, 'clock=24') && !same.isConnected, type);
    const none = down('temperature=celsius'); elsewhere(m, { display: { clock: 12 } }); up(); m.wait(290); assert.ok(none.isConnected, type);
    m.wait(20); assert.ok(opt(m, 'clock=12') && !none.isConnected, type);
    // and it is shown once: nothing builds the page again under the next press
    const next = down('headline=large'); m.wait(1000); assert.ok(next.isConnected, type); up(); F.click(next, 1);
  }
  // the right button makes no click, and a menu may keep its release from the page: it holds nothing back
  const m = mounted({ now: OFF }); m.screen.open('display'); m.send('pointerdown', { pointerId: 1, pointerType: 'mouse', button: 2 }, m.kws);
  elsewhere(m, { display: { clock: 12 } }); assert.ok(opt(m, 'clock=12'));
});

test('a scene switched in the rotation under another display\'s change of it: both stand, and the last scene still stays', () => {
  const m = mounted({ now: OFF }), F = fingers(m), scenes = () => plain(m.store.now().values.quiet.scenes);
  const during = (k, list) => { const el = m.focus('scene|' + k); F.down(1, 'scene|' + k); elsewhere(m, { quiet: { scenes: list } }); F.up(1); F.click(el, 1); m.wait(1); };
  elsewhere(m, { quiet: { scenes: ['house', 'camp', 'yard'] } }); m.screen.open('quiet');
  during('camp', ['house', 'camp', 'smithy']);
  assert.deepEqual(scenes(), ['house', 'smithy']);
  during('yard', ['house']);
  assert.deepEqual(scenes(), ['house', 'yard']);
  during('yard', ['yard']);
  assert.deepEqual(scenes(), ['yard']);
  assert.match(m.main.textContent, /One scene at least stays in the rotation\./);
});

test('another display\'s change during a drag, on the Decorate page and on the trophy wall: the drag goes on, and the drop and the change both stand', () => {
  for (const [page, scene, from, to] of [['decorate', 'THE CAMP', 'decor1', 'decor2'], ['wall', '', 'trophy1', 'trophy6']]) {
    const globals = { matchMedia: q => ({ matches: matches(...El.box)(q) }) }, m = mounted({ now: beasts(4, 2) }, null, globals), F = fingers(m), at = 'dc|place.' + from;
    elsewhere(m, {}); m.screen.open(page); if (scene) steps(m, scene);
    const here = () => (scene ? plain(m.W.keep.placed).camp : hungNow(m)), item = here()[from], pressed = m.focus(at), P = m.W.decorPlaces(scene ? 'camp' : 'house');
    const box = p => SCREEN.placeBox(P[p]), v = scene ? { x: 0, y: 0, s: 1 } : plain(m.KW.bestiaryPage.viewOf('house', [1, 2, 3, 4, 5, 6].map(n => box('trophy' + n)), 960, 600, SCREEN.TOUCH, [960, 600]));
    const x = ((box(to)[0] + box(to)[2]) / 2 - v.x) * v.s, y = ((box(to)[1] + box(to)[3]) / 2 - v.y) * v.s;
    F.down(1, at); F.move(1, 40, 40);
    elsewhere(m, { display: { clock: 12 }, keep: { medieval: { placed: { battlement: { decor1: D('candle') } }, away: [] } } }); m.wait(700);
    assert.ok(pressed.isConnected, page);
    F.move(1, x, y); F.up(1, x, y);
    assert.deepEqual([here()[to], here()[from], plain(m.W.keep.placed).battlement.decor1, m.store.now().values.display.clock], [item, undefined, D('candle'), 12], page);
  }
});

test('what is in hand when another display moves it: the line follows, and goes with the hand', () => {
  const given = { now: beasts(4, 7) }, m = mounted(given), id = T('goblin.100'), set = e => { m.store.setKeep('medieval', e); m.wait(400); }, says = nameOf(m, id);
  m.screen.open('wall'); m.press('dc|tile.' + id);
  assert.equal(lineOf(m), says + ': tap a place to hang it, or drag it there.');
  set({ placed: { house: { trophy1: id } }, away: [T('goblin.1')] });
  assert.equal(lineOf(m), says + ': tap another place, or one below to swap.');
  assert.ok(m.focus('dc|place.trophy1').classes.includes('picked'));
  set({ away: [id] });
  assert.equal(lineOf(m), says + ': tap a place to hang it, or drag it there.');
  given.now = beasts(4, 6); m.lay(); m.screen.realm(); m.wait(400);
  assert.equal(lineOf(m), '');
});

test('the page is not built again while it is scrolled, nor when nothing it shows has changed', () => {
  const given = { now: beasts(4, 2) }, m = mounted(given), row = () => m.main.querySelector('.kbs-entry');
  m.screen.open('bestiary'); m.wait(1000);
  const first = row();
  m.send('scroll', {}, m.kws);
  given.now = beasts(4, 3); m.lay(); m.screen.realm(); m.wait(200);
  assert.equal(row(), first);
  m.wait(400);
  assert.notEqual(row(), first);
  m.press('rt|decorate'); steps(m, 'THE HOUSE');
  const place = m.focus('dc|place.decor1');
  m.lay(); m.screen.realm(); m.wait(1000);
  assert.equal(m.focus('dc|place.decor1'), place);
});

test('a world with no places for the trophies has no wall: no button, no HANG IT, and an open wall closes when the world becomes one', () => {
  const m = mounted({ now: beasts(4, 7) });
  m.screen.open('wall');
  assert.ok(m.focus('dc|back'));
  const house = m.KW.scenes.house;
  house.decor = Object.fromEntries(Object.entries(house.decor).filter(([, p]) => p.kind !== 'trophy'));
  m.lay(); m.screen.realm(); m.wait(400);
  assert.deepEqual([m.focus('dc|back'), m.focus('dc|wall')], [null, null]);
  assert.ok(m.main.querySelector('.kdc-name'));
  m.press('rt|bestiary');
  assert.deepEqual([m.focus('bs|wall'), text(m.main, '.krl-place').includes('HANG IT')], [null, false]);
});

test('a trophy earned while the settings are open waits behind them, and is hung once they have closed', () => {
  const given = { now: beasts(4, 2) }, m = mounted(given), house = m.KW.scenes.house, long = T('rats.1'), o = m.KW.knight.pose('idle', 0, false), pack = m.KW.pack, draw = pack.drawDecoration;
  o.floor = m.KW.view.HFL; o.x = house.spot; m.KW.draw.setCtx(quietCtx());
  const s = () => ({ w: m.KW.state.IDLE, devices: [], places: house.places, tv: false, set: null, spot: house.spot, kx: house.spot, o, phase: 'night', fair: true, fading: false, still: false, patron: { id: 'a', skin: null, hair: null, robe: null } });
  let t = 0, drops = [];
  // each frame of the house behind the screen: whether it hangs there, and where it is drawn as it drops
  pack.drawDecoration = (dec, part, x, y, ...more) => { if (part === 'still' && dec.milestone === 'rats.1') drops.push(y); return draw(dec, part, x, y, ...more); };
  const run = ms => { for (const to = t + ms; t < to; t += 50) house.draw(t, s()); return house.key(s()).includes(long); };
  try {
    run(1000); m.screen.open('wall');
    given.now = beasts(4, 3); m.lay(); m.screen.realm(); m.wait(400); drops = [];
    assert.ok(Object.values(hungNow(m)).includes(long), 'the screen shows it');
    assert.deepEqual([run(5000), drops.length], [false, 0], 'the house does not');
    m.screen.close();
    assert.equal(run(500), false, 'nor at once');
    assert.equal(run(2000), true);
    assert.ok(drops.length > 8 && drops[0] < drops.at(-1), 'it drops on to its nail');
  } finally { pack.drawDecoration = draw; }
});

test('the page behind is told that the settings cover it, for as long as they do', () => {
  const m = mounted({ now: beasts(4, 2) });
  assert.equal(m.W.covered, false);
  m.screen.open('wall');
  assert.equal(m.W.covered, true);
  m.screen.close();
  assert.equal(m.W.covered, false);
});

test('the Decorate page\'s own resets and the trophies: by scene they stay, and every scene asks first and puts them back as earned', () => {
  const entry = { placed: { house: { trophy1: T('goblin.100'), decor1: D('hanging') } }, away: [T('goblin.1')] }, m = mounted({ now: beasts(4, 7), saved: { keep: { medieval: entry } } });
  m.screen.open('decorate'); steps(m, 'THE HOUSE'); m.press('dc|reset');
  assert.deepEqual(m.keep(), { placed: { house: { trophy1: T('goblin.100') } }, away: [T('goblin.1')] });
  m.press('dc|every');
  assert.equal(lineOf(m), 'Every scene back, and the trophies as earned?');
  m.press('dc|yes');
  assert.equal(lineOf(m), 'Every scene is as the world sets it, and the trophies are as earned.');
  assert.deepEqual([m.keep(), hungNow(m)], [null, SIX]);
});

test('the two changes of the trophies, over 400 in a row: what the wall shows is what was asked for and nothing else moves', () => {
  const KW = withMedieval(), W = KW.world, has6 = W.decorPlaces('house'), scene = 'house', places = Object.keys(has6).filter(p => has6[p].kind === 'trophy'), mine = WON_AT.slice(0, 9).map(x => x[0]);
  const won = mine.map(id => ({ id, long: T(id) })), w = { free: OWNS.concat(mine.map(T)), layout: LAYOUT, fits: (d, s, p) => { const pl = W.decorPlaces(s); return !!(pl && pl[p] && KW.pack.fitsPlace(W.decorationOf(d), pl[p])); },
    isTrophy: d => /trophy/.test(d), trophies: e => { const h = W.trophiesHung(won, { scene, places }, e); return Object.keys(h).length ? { [scene]: h } : {}; } };
  const all = e => plain(SCREEN.decorLayout(e, w)), hung = e => Object.fromEntries(Object.entries(all(e).house || {}).filter(([, d]) => w.isTrophy(d)));
  const others = e => JSON.stringify(Object.entries(all(e)).map(([s, ps]) => [s, Object.entries(ps).filter(([, d]) => !w.isTrophy(d)).sort()]).filter(x => x[1].length).sort());
  let seed = 7; const pick = a => a[(seed = (seed * 1103515245 + 12345) % 2147483648) % a.length];
  const start = { placed: { battlement: { decor1: D('candle') } }, away: [D('horn')] }, still = others(start);
  let e = start;
  for (let i = 0; i < 400; i++) {
    const want = hung(e), d = T(pick(mine)), p = pick(places), from = Object.keys(want).find(k => want[k] === d);
    if (i % 5 === 4) { if (!from) continue; delete want[from]; e = plain(SCREEN.decorate(e, { away: d }, w)); } else {
      if (from === p) continue;
      const was = want[p]; if (from) delete want[from]; if (from && was) want[from] = was; want[p] = d;
      e = plain(SCREEN.decorate(e, { swap: [scene, p, d] }, w));
    }
    assert.deepEqual(hung(e), want, String(i));
    assert.equal(others(e), still, String(i));
    // the page itself hangs the same from the same entry
    if (i % 40 === 0) { W.useKeep('medieval', e, false, { on: true, owned: [], knight: {}, trophies: trophiesOf(9) }); assert.deepEqual(plain(W.keep.trophies.hung), want); }
    // one scene put back leaves the trophies, and so do the trophies as earned the rest
    if (i % 40 === 20) assert.deepEqual(hung(plain(SCREEN.decorSceneBack(e, 'battlement', w))), want);
  }
  assert.deepEqual(plain(SCREEN.decorate(e, { earned: true }, w)), start);
  assert.equal(SCREEN.decorate({ placed: {}, away: [T('goblin.1')] }, { earned: true }, w), null);
  W.useKeep('medieval', null, false, null);
});

// the stages measured in a headless browser at 390 by 844, 360 by 740, 320 by 568, 844 by 390, 740 by 360, 667 by 375 and 780 by 1000, after the four sizes'
test('the trophy wall\'s places at every size: 48 pixels or more, no two meeting and none cut off; and its controls and the tab\'s in settings.css', () => {
  const KW = withMedieval(), W = KW.world, P = W.decorPlaces('house'), BP = KW.bestiaryPage, trophy = Object.values(P).filter(p => p.kind === 'trophy');
  const stages = SIZES.map(z => z.scene).concat([[368, 200], [338, 200], [298, 200], [374, 239], [270, 209], [197, 224], [758, 341]]);
  const worlds = [['house', trophy], ['hall', [[100, 80], [150, 80], [200, 80], [100, 180], [150, 180], [200, 180]].map(([x, y]) => ({ kind: 'trophy', x, y, w: 32, h: 40 }))], ['edge', [[20, 4], [930, 540]].map(([x, y]) => ({ kind: 'trophy', x, y, w: 32, h: 40 }))]];
  for (const [scene, places] of worlds) for (const [w, h] of stages) {
    const v = BP.viewOf(scene, places.map(SCREEN.placeBox), w, h, SCREEN.TOUCH, [960, 600]), at = scene + ' ' + w + ' by ' + h;
    assert.ok(v.x >= 0 && v.y >= 0 && v.x + v.w <= 960.001 && v.y + v.h <= 600.001 && v.w * v.s <= w + .001 && v.h * v.s <= h + .001, at + ' ' + JSON.stringify(v));
    const areas = places.map(p => SCREEN.touchArea(p, v.s));
    for (const [i, a] of areas.entries()) {
      const b = SCREEN.placeBox(places[i]);
      assert.ok(b[0] >= v.x && b[1] >= v.y && b[2] <= v.x + v.w && b[3] <= v.y + v.h, at + ': place ' + i + ' is cut off');
      assert.ok(a.width >= SCREEN.TOUCH && a.height >= SCREEN.TOUCH, at);
      for (const c of areas.slice(i + 1)) assert.ok(a.left + a.width <= c.left + .5 || c.left + c.width <= a.left + .5 || a.top + a.height <= c.top + .5 || c.top + c.height <= a.top + .5, at);
    }
  }
  const css = fs.readFileSync(path.join(WEB, 'css/settings.css'), 'utf8');
  const heights = sel => [...css.matchAll(new RegExp('^ *(?:[^{}\\n]*, )?' + sel.replace(/\./g, '\\.') + '(?:,[^{}\\n]*)? \\{[^}]*min-height: (\\d+)px', 'gm'))].map(x => +x[1]);
  for (const sel of ['.kws .kbs-trophy .kws-btn', '.kbs-wallbar .kws-btn.kbs-back', '.kbs-wallbar .kdc-step .kdc-reset', '.kbs-wallbar .kdc-away']) assert.ok(heights(sel).length && heights(sel).every(n => n >= SCREEN.TOUCH), sel + ' ' + heights(sel));
});

test('a rate for imports counts as read with any source of imports, a named one included', () => {
  const read = names => { const m = mounted({ now: ON }, () => ({ version: 'dev', mode: 'live', view: { ok: true, sources: names.map(name => ({ name, ok: true, error: '', at: 0 })) } })); m.screen.open('economy'); m.press('adv'); return !m.main.textContent.includes('No media library is watched'); };
  assert.deepEqual([['host'], ['host', 'sonarr'], ['host', 'imports'], ['host', 'imports:books'], ['host', 'importsx']].map(read), [false, true, true, true, false]);
});
