// Tests for format 1.11, the upgrades (docs/packs.md, Upgrades in format 1.11): a pack's section of
// upgrades, the predicate own:<upgrade> a layer may wait on, and a scene that is bought. Each field and
// each rule is refused at its step with its reason, and both additions by name in a pack of 1.10; a pack
// of 1.10 reads as before; the loaded pack gives each upgrade with its long name; and the counts add up
// every layer of a scene whatever its when, as they did. Run with:
// node --test tests/web/format-1.11.test.js
// The pack is the shipped medieval world's with its own upgrades taken off, at format 1.10, made a pack of
// 1.11 by the additions of fixtures/upgrade-pack.js; every refusal test changes one thing in a copy of it and reads it back.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const PK = require('../../web/js/pack.js');
const ED = require('../../web/js/ed25519.js');
const { SHIPPED, UPGRADES, rect, upgradePack } = require('./fixtures/upgrade-pack.js');

const WEB = path.join(__dirname, '../../web');
const WHOLE = upgradePack();
const plain = v => JSON.parse(JSON.stringify(v));

const read = env => PK.read(JSON.stringify(env), { allowUnsigned: true });
const edited = (edit, text) => { const env = JSON.parse(text || WHOLE); edit(env.pack); return env; };
function refused(edit, step, reason, text) {
  const r = read(edited(edit, text));
  assert.deepEqual([r.ok, r.step, r.reason], [false, step, reason]);
}
const ok = (edit, text) => { const r = read(edited(edit, text)); assert.equal(r.ok, true, r.reason); return r; };

const UP = 'pack.upgrades', U = id => UP + '["' + id + '"]', W = 'pack.worlds["world.medieval"]';
const PRESET = p => p.worlds['world.medieval'];
/* A layer of the scene that waits on the upgrade, one rect. */
const waits = (u, more) => ({ when: ['own:' + u].concat(more || []), shapes: [rect(10, 10, 8, 8)] });
/* An upgrade of the scene, priced, with the smallest view. */
const upgrade = (scene, price, more) => Object.assign({ name: 'Upgrade', scene, price, view: [0, 0, 144, 96] }, more);

// ---- The pack ----------------------------------------------------------------------------------------

test('a pack of 1.11 with upgrades reads clean, and gives each by its id, with its long name and every field', () => {
  const r = read(JSON.parse(WHOLE));
  assert.equal(r.ok, true, r.reason);
  assert.deepEqual([plain(r.data.format), plain(PK.FORMAT)], [[1, 11], [1, 11]]);
  assert.equal(PK.LIMITS.upgrades, 16);
  assert.deepEqual(plain(PK.UPGRADE_VIEW), { w: [144, 900], ratio: [3, 2] });
  assert.ok(Object.isFrozen(PK.UPGRADE_VIEW) && Object.isFrozen(PK.UPGRADE_VIEW.w));
  assert.deepEqual(plain(r.upgrades), {
    'home.palisade': { long: 'kw.medieval/home.palisade', name: 'Palisade', scene: 'yard', price: 800, view: [300, 110, 420, 280], after: null, opens: false },
    'home.flag': { long: 'kw.medieval/home.flag', name: 'Great banner', scene: 'battlement', price: 1500, view: [300, 0, 360, 240], after: null, opens: false },
    'home.canopy': { long: 'kw.medieval/home.canopy', name: 'Four-poster', scene: 'house', price: 2500, view: [60, 200, 360, 240], after: null, opens: false },
    'home.stonewall': { long: 'kw.medieval/home.stonewall', name: 'Stone wall', scene: 'yard', price: 4000, view: [300, 60, 480, 320], after: 'home.palisade', opens: false },
    'home.tavern': { long: 'kw.medieval/home.tavern', name: 'Tavern', scene: 'tavern', price: 12000, view: [0, 0, 900, 600], after: null, opens: true }
  });
  assert.ok(Object.isFrozen(r.upgrades) && Object.isFrozen(r.upgrades['home.flag'].view));
  // the section and the layers that wait on it stay in data, as read
  assert.deepEqual(plain(r.data.upgrades), UPGRADES);
  assert.deepEqual(plain(r.data.scenes.yard.still[1].when), ['own:home.palisade', '!own:home.stonewall']);
  // a pack of 1.11 may sell nothing: it then gives no upgrades, and provides does not list them
  const none = ok(p => { delete p.upgrades; p.provides = p.provides.filter(s => s !== 'upgrades'); for (const s of Object.values(p.scenes)) for (const k of ['still', 'moving', 'over']) s[k] = s[k].filter(l => !(l.when || []).some(w => w.includes('own:'))); });
  assert.deepEqual(plain(none.upgrades), {});
  ok(p => { p.upgrades = {}; p.provides = p.provides.filter(s => s !== 'upgrades'); for (const s of Object.values(p.scenes)) for (const k of ['still', 'moving', 'over']) s[k] = s[k].filter(l => !(l.when || []).some(w => w.includes('own:'))); });
  refused(p => { p.provides = p.provides.filter(s => s !== 'upgrades'); }, 'rules', 'pack.provides: must list "upgrades", which the pack holds');
});

test('each addition is refused by name in a pack of 1.10', () => {
  const in110 = (edit, reason) => refused(edit, 'fields', reason, SHIPPED);
  assert.deepEqual(JSON.parse(SHIPPED).pack.format, [1, 10]);
  in110(p => { p.upgrades = { 'home.flag': UPGRADES['home.flag'] }; }, UP + ': is not a field here');
  in110(p => { p.upgrades = {}; }, UP + ': is not a field here');
  in110(p => { p.scenes.yard.still.push(waits('home.flag')); }, 'pack.scenes.yard.still[1].when[0]: "own:home.flag" is a predicate of format 1.11, and this pack is of format 1.10');
  in110(p => { p.scenes.house.moving[2].when = ['tv', '!own:home.canopy']; }, 'pack.scenes.house.moving[2].when[1]: "own:home.canopy" is a predicate of format 1.11, and this pack is of format 1.10');
  // what is not an upgrade's name after own: is refused as before, by the list of 1.10
  const list = PK.WORLD_LISTS.PREDICATES.map(n => '"' + n + '"').join(', ');
  in110(p => { p.scenes.yard.still[0].when = ['own:Flag']; }, 'pack.scenes.yard.still[0].when[0]: must be a predicate: cond:<condition>, ' + list + ', each after an optional "!"');
});

test('a library of 1.10 refuses a pack of 1.11 at format, and this one reads the shipped pack as before and a copy of it at 1.11 alike', () => {
  const src = fs.readFileSync(path.join(WEB, 'js/pack.js'), 'utf8'), old = src.replace('const FORMAT = Object.freeze([1, 11]);', 'const FORMAT = Object.freeze([1, 10]);');
  assert.notEqual(old, src);
  const box = vm.createContext({ window: {} });
  vm.runInContext(old, box);
  const r = box.window.KW.pack.read(WHOLE, { allowUnsigned: true });
  assert.deepEqual([r.ok, r.step, r.reason], [false, 'format', 'pack.format: is 1.11, newer than this engine\'s 1.10']);
  // the shipped pack, of 1.10, sells no upgrade and gives no upgrades
  const a = read(JSON.parse(SHIPPED)), b = read(edited(p => { p.format = [1, 11]; }, SHIPPED));
  assert.deepEqual([a.ok, b.ok], [true, true]);
  assert.ok(!('upgrades' in a));
  // the same pack at 1.11 compiles the same, and gives no upgrades
  assert.deepEqual(plain(b.decorations), plain(a.decorations));
  assert.deepEqual(plain(b.world), plain(a.world));
  assert.deepEqual(plain(b.upgrades), {});
  // and both packs that ship read, their signatures checked: the base pack, of 1.10 or before, gives no
  // upgrades, and the medieval world's, of 1.11, its seven home upgrades, the tavern last
  for (const f of ['medieval', 'base']) {
    const s = PK.read(fs.readFileSync(path.join(WEB, 'packs', f + '.pack.json'), 'utf8'), { verify: ED.verify });
    assert.equal(s.ok, true, f + ': ' + s.reason);
    if (f === 'base') assert.deepEqual([s.signed, s.data.format[1] <= 10, 'upgrades' in s], [true, true, false], f);
    else assert.deepEqual([s.signed, plain(s.data.format), Object.keys(s.upgrades)], [true, [1, 11], ['home.banner', 'home.pavilion', 'home.palisade', 'home.hood', 'home.fourposter', 'home.stonewall', 'home.tavern']], f);
  }
});

// ---- An upgrade's fields --------------------------------------------------------------------------------

test('an upgrade gives name, scene, price and view, and may give after and opens, each to its rule', () => {
  const F = U('home.flag'), flag = p => p.upgrades['home.flag'];
  refused(p => { delete flag(p).name; }, 'fields', F + '.name: is missing');
  refused(p => { delete flag(p).scene; }, 'fields', F + '.scene: is missing');
  refused(p => { delete flag(p).price; }, 'fields', F + '.price: is missing');
  refused(p => { delete flag(p).view; }, 'fields', F + '.view: is missing');
  refused(p => { flag(p).fits = ['hang']; }, 'fields', F + '.fits: is not a field here');
  // name: 1 to 48 characters
  ok(p => { flag(p).name = 'x'.repeat(48); });
  refused(p => { flag(p).name = ''; }, 'fields', F + '.name: must be 1 to 48 characters, not 0');
  refused(p => { flag(p).name = 'x'.repeat(49); }, 'fields', F + '.name: must be 1 to 48 characters, not 49');
  // scene: a local id
  refused(p => { flag(p).scene = 'Battlement'; }, 'fields', F + '.scene: must be an id matching ' + /^[a-z][a-z0-9.-]{0,47}$/.source);
  // price: 1 to 999,999, as a decoration's
  for (const v of [1, 999999]) ok(p => { flag(p).price = v; });
  for (const v of [0, 1.5, '40']) refused(p => { flag(p).price = v; }, 'fields', F + '.price: must be a whole number from 1 to 999999');
  // view: [x, y, w, h], whole numbers, w from 144 to 900 and h from 96 to 600
  for (const v of [[300, 0, 360], [300, 0, 360, 240, 0], 'all']) refused(p => { flag(p).view = v; }, 'fields', F + '.view: must be [x, y, w, h]');
  refused(p => { flag(p).view = [-1, 0, 360, 240]; }, 'fields', F + '.view[0]: must be a whole number from 0 to 960');
  refused(p => { flag(p).view = [0, 0.5, 360, 240]; }, 'fields', F + '.view[1]: must be a whole number from 0 to 600');
  refused(p => { flag(p).view = [0, 0, 142, 96]; }, 'fields', F + '.view[2]: must be a whole number from 144 to 900');
  refused(p => { flag(p).view = [0, 0, 903, 602]; }, 'fields', F + '.view[2]: must be a whole number from 144 to 900');
  refused(p => { flag(p).view = [0, 0, 144, 95]; }, 'fields', F + '.view[3]: must be a whole number from 96 to 600');
  // after: a local id; opens: true alone
  refused(p => { flag(p).after = 7; }, 'fields', F + '.after: must be an id matching ' + /^[a-z][a-z0-9.-]{0,47}$/.source);
  for (const v of [false, 1, 'true']) refused(p => { flag(p).opens = v; }, 'fields', F + '.opens: must be true');
});

test('a pack has at most 16 upgrades, each under a local id', () => {
  const more = n => p => { for (let i = Object.keys(p.upgrades).length; i < n; i++) { p.upgrades['home.more' + i] = upgrade('tavern', 100 + i); p.scenes.tavern.still.push(waits('home.more' + i)); } };
  assert.equal(Object.keys(ok(more(16)).upgrades).length, 16);
  refused(more(17), 'fields', UP + ': must hold 0 to 16 upgrades, not 17');
  refused(p => { p.upgrades.Flag = upgrade('battlement', 100); }, 'fields', UP + '.Flag: is not a valid id');
  refused(p => { p.upgrades = []; }, 'fields', UP + ': must be an object');
});

// ---- The predicate ----------------------------------------------------------------------------------------

test('own:<upgrade> is a predicate of any layer, after an optional "!", named once in a layer', () => {
  const list = PK.WORLD_LISTS.PREDICATES.map(n => '"' + n + '"').join(', '), BAD = ': must be a predicate: cond:<condition>, own:<upgrade>, ' + list + ', each after an optional "!"';
  // in a still, a moving and an over layer, beside other predicates
  ok(p => { p.scenes.house.over.push(waits('home.canopy', ['tv'])); p.scenes.house.still.push(waits('home.canopy', ['!day'])); });
  for (const w of ['own:', 'own:Flag', 'own: home.flag', 'own', 'owns:home.flag', '!!own:home.flag']) {
    refused(p => { p.scenes.battlement.moving[3].when = [w]; }, 'fields', 'pack.scenes.battlement.moving[3].when[0]' + BAD);
  }
  refused(p => { p.scenes.yard.still[2].when = ['own:home.stonewall', '!own:home.stonewall']; }, 'fields', 'pack.scenes.yard.still[2].when[1]: names a predicate already named');
});

// ---- References ---------------------------------------------------------------------------------------------

test('an upgrade changes a scene of the pack, and its id is no decoration\'s', () => {
  refused(p => { p.upgrades['home.flag'].scene = 'garden'; }, 'references', U('home.flag') + '.scene: names a scene, "garden", that the pack does not have');
  refused(p => { p.decorations['home.flag'] = plain(p.decorations.banner); }, 'references', U('home.flag') + ': is the name of a decoration too');
  refused(p => { p.upgrades.banner = p.upgrades['home.flag']; delete p.upgrades['home.flag']; p.scenes.battlement.moving[3].when = ['own:banner']; }, 'references', UP + '.banner: is the name of a decoration too');
});

test('after names another upgrade of the same scene', () => {
  const after = (v, reason) => refused(p => { p.upgrades['home.stonewall'].after = v; }, 'references', U('home.stonewall') + '.after: ' + reason);
  after('home.gate', 'names an upgrade, "home.gate", that the pack does not have');
  after('home.flag', 'names the upgrade "home.flag", which is the battlement\'s');
  after('home.tavern', 'names the upgrade "home.tavern", which is the tavern\'s');
});

test('a layer waits on an upgrade of its own scene, and never on the one that opens it', () => {
  refused(p => { p.scenes.yard.still[1].when[0] = 'own:home.flag'; }, 'references', 'pack.scenes.yard.still[1].when[0]: names the upgrade "home.flag", which is the battlement\'s');
  refused(p => { p.scenes.yard.still[2].when = ['!own:home.flag']; }, 'references', 'pack.scenes.yard.still[2].when[0]: names the upgrade "home.flag", which is the battlement\'s');
  refused(p => { p.scenes.camp.moving[0].when = ['own:home.gate']; }, 'references', 'pack.scenes.camp.moving[0].when[0]: names an upgrade, "home.gate", that the pack does not have');
  refused(p => { p.scenes.tavern.still.push(waits('home.tavern')); }, 'references', 'pack.scenes.tavern.still[1].when[0]: names the upgrade "home.tavern", which opens the scene');
  refused(p => { p.scenes.tavern.moving.push({ when: ['day', '!own:home.tavern'], shapes: [rect(0, 0, 4, 4)] }); }, 'references', 'pack.scenes.tavern.moving[2].when[1]: names the upgrade "home.tavern", which opens the scene');
  // a later upgrade of a bought scene may change it
  ok(p => { p.upgrades['home.sign'] = upgrade('tavern', 600); p.scenes.tavern.moving.push(waits('home.sign')); });
});

// ---- Rules -------------------------------------------------------------------------------------------------

test('a view is 3 to 2 and on the grid', () => {
  const view = (v, step, reason) => refused(p => { p.upgrades['home.flag'].view = v; }, step, U('home.flag') + '.view: ' + reason);
  for (const v of [[0, 0, 144, 96], [60, 0, 900, 600], [816, 504, 144, 96], [0, 0, 300, 200]]) ok(p => { p.upgrades['home.flag'].view = v; });
  view([0, 0, 420, 281], 'rules', 'must be 3 to 2, width to height, not 420 by 281');
  view([0, 0, 145, 96], 'rules', 'must be 3 to 2, width to height, not 145 by 96');
  view([61, 0, 900, 600], 'rules', 'lies outside the grid');
  view([816, 505, 144, 96], 'rules', 'lies outside the grid');
});

test('an upgrade that must be owned first costs less than the one that needs it', () => {
  refused(p => { p.upgrades['home.stonewall'].price = 700; }, 'rules', U('home.stonewall') + '.after: must cost less than the upgrade that needs it');
  refused(p => { p.upgrades['home.stonewall'].price = 800; }, 'rules', U('home.stonewall') + '.after: must cost less than the upgrade that needs it');
  refused(p => { p.upgrades['home.palisade'].after = 'home.palisade'; }, 'rules', U('home.palisade') + '.after: must cost less than the upgrade that needs it');
  ok(p => { p.upgrades['home.stonewall'].price = 801; });
});

test('an upgrade that opens its scene needs nothing first', () => {
  const sign = p => { p.upgrades['home.sign'] = upgrade('tavern', 600); p.scenes.tavern.moving.push({ when: ['own:home.sign'], shapes: [rect(0, 0, 4, 4)] }); };
  ok(sign);
  refused(p => { sign(p); p.upgrades['home.tavern'].after = 'home.sign'; }, 'rules', U('home.tavern') + '.after: may not be given to an upgrade that opens its scene, which every other upgrade of that scene waits on');
});

test('a layer of its scene waits on every upgrade but the one that opens a scene', () => {
  refused(p => { p.upgrades['home.hood'] = upgrade('smithy', 1200); }, 'rules', U('home.hood') + ': no layer of smithy waits on it');
  // a layer that waits on it not being owned waits on it too
  ok(p => { p.upgrades['home.hood'] = upgrade('smithy', 1200); p.scenes.smithy.moving.push({ when: ['!own:home.hood'], shapes: [rect(0, 0, 4, 4)] }); });
  refused(p => { p.scenes.battlement.moving.pop(); }, 'rules', U('home.flag') + ': no layer of battlement waits on it');
});

test('an upgrade that opens a scene opens a quiet one, alone', () => {
  refused(p => { p.upgrades['home.tavern'].scene = 'cellar'; }, 'rules', U('home.tavern') + '.opens: opens "cellar", a scene that is not quiet');
  refused(p => { p.upgrades['home.inn'] = upgrade('tavern', 9000, { opens: true }); }, 'rules', U('home.inn') + '.opens: opens "tavern", which "home.tavern" opens already');
  // a scene listed nowhere needs no upgrade to open it, and one that opens needs no layer
  ok(p => { delete p.upgrades['home.tavern']; });
});

test('a layer that waits on an upgrade declares no group the bed, the screen or the target moves', () => {
  refused(p => { p.scenes.house.moving[5].when = ['inBed', 'own:home.canopy']; }, 'rules', 'pack.scenes.house.moving[5].groups: "blanket" is the bed\'s, and may not wait on an upgrade');
  refused(p => { p.scenes.house.moving[1].when = ['tv', 'own:home.canopy']; }, 'rules', 'pack.scenes.house.moving[1].groups: "tv" is the screen\'s, and may not wait on an upgrade');
  refused(p => { p.scenes.yard.moving[1].when = ['!own:home.palisade']; }, 'rules', 'pack.scenes.yard.moving[1].groups: "dummy" is the target\'s, and may not wait on an upgrade');
  // a group of its own it may declare and drive
  ok(p => { p.scenes.battlement.moving[3].groups = { flag: { pivot: [470, 20] } }; p.scenes.battlement.moving[3].shapes[1].g = 'flag'; });
});

test('a layer that waits on an upgrade holds no mark, and does not let its scene act wan_down', () => {
  const marked = (scene, k, i, when, mark) => refused(p => { p.scenes[scene][k][i].when = when; }, 'rules', 'pack.scenes.' + scene + '.' + k + '[' + i + ']: waits on an upgrade and holds the mark "' + mark + '"');
  marked('house', 'moving', 4, ['own:home.canopy'], 'things');
  marked('yard', 'still', 0, ['!own:home.stonewall'], 'sky');
  marked('house', 'moving', 7, ['helmOff', 'own:home.canopy'], 'rest');
  refused(p => { p.upgrades['home.throne'] = upgrade('court', 3000); p.scenes.court.still[0].when = ['own:home.throne']; }, 'rules', 'pack.scenes.court.still[0]: waits on an upgrade and holds the mark "patron"');
  refused(p => { p.scenes.battlement.still[4].when = ['cond:wan_down', 'own:home.flag']; }, 'rules', 'pack.scenes.battlement.still[4]: waits on an upgrade and names "cond:wan_down", which lets the scene act it');
  // a layer that waits on wan_down not being acted may wait on an upgrade
  ok(p => { p.scenes.battlement.moving[3].when.push('!cond:wan_down'); });
});

test('no preset lists a scene that is bought among its quiet ones, for a condition or in its keep\'s layout; a season may lay it out', () => {
  refused(p => { PRESET(p).scenes.quiet.push('tavern'); }, 'rules', W + '.scenes.quiet[5]: names "tavern", which is bought');
  refused(p => { PRESET(p).scenes.quiet.push('kw.medieval/tavern'); }, 'rules', W + '.scenes.quiet[5]: names "kw.medieval/tavern", which is bought');
  refused(p => { PRESET(p).scenes.for.attack = 'tavern'; }, 'rules', W + '.scenes.for.attack: names "tavern", which is bought');
  refused(p => { const L = PRESET(p).keep.layout; L.tavern = L.camp; delete L.camp; }, 'rules', W + '.keep.layout.tavern: names "tavern", which is bought');
  ok(p => { const L = PRESET(p).seasons.midwinter.layout; L.tavern = plain(L.camp); });
  // a scene listed nowhere, and not bought, reads as before
  ok(p => { delete p.upgrades['home.tavern']; PRESET(p).scenes.quiet.push('tavern'); });
});

// ---- The counts ------------------------------------------------------------------------------------------

test('the counts add up every layer of a scene whatever its when, and no rule is added for upgrades', () => {
  const r = read(JSON.parse(WHOLE)), was = read(JSON.parse(SHIPPED)).world.scenes, S = r.world.scenes;
  // the yard's two walls and the battlement's banner are counted, still and in a frame
  assert.equal(S.yard.still.n, was.yard.still.n + 2);
  assert.equal(S.battlement.frame.n, was.battlement.frame.n + 2);
  // and the counts are those of the same layers with no own: in their when
  const bare = ok(p => { for (const s of Object.values(p.scenes)) for (const k of ['still', 'moving', 'over']) for (const l of s[k]) if (l.when) { l.when = l.when.filter(w => !w.includes('own:')); if (!l.when.length) delete l.when; } delete p.upgrades; p.provides = p.provides.filter(s => s !== 'upgrades'); });
  assert.deepEqual(plain(r.world), plain(bare.world));
  // two layers that are never drawn together are counted together: the palisade's and the wall's fill
  // the yard's still layers to the 2000, and one shape more is refused, as one layer's would be
  const f = S.yard, m = 2000 - (f.still.n + f.decor.still.n + f.realm.still.n);
  const fill = n => p => { const [a, b] = [p.scenes.yard.still[1], p.scenes.yard.still[2]]; for (let i = 0; i < n; i++) (i % 2 ? a : b).shapes.push(rect(9, 9, 1, 1)); };
  ok(fill(m));
  refused(fill(m + 1), 'counts', 'pack.scenes.yard.still: draws 2001 shapes with its decor places\' reserve and the tally\'s, tiles and stamps counted out, more than 2000');
});
