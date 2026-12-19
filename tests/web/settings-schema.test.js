// The page's settings lists against the settings schema, collector/settings-schema.json: the
// values each key may take, the page's own defaults, the quiet scenes and every scene, the
// conditions and their own scenes, and which scenes the page offers for each condition.
// Run with: node --test 'tests/web/**/*.test.js'
//
// The collector's side is checked by tests/collector/test_schema.py, and the copy of the schema
// in web/js/settings.js by tests/tools/settings-schema.test.js, so the three cannot drift apart.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const SET = require('../../web/js/settings.js');
const ST = require('../../web/js/state.js');

const ROOT = path.join(__dirname, '../..');
const WEB = path.join(ROOT, 'web');
const SCHEMA = JSON.parse(fs.readFileSync(path.join(ROOT, 'collector/settings-schema.json'), 'utf8'));
const table = name => SCHEMA.tables.find(t => t.table === name);
const settings = name => table(name).settings;
const plain = v => JSON.parse(JSON.stringify(v));

/* The page's scripts as index.html loads them, up to the settings, in a sandbox: what the loaded
   scenes can act and the engine's quiet turns. */
function page() {
  const SCRIPTS = [...fs.readFileSync(path.join(WEB, 'index.html'), 'utf8').matchAll(/<script src="([^"?]+)"><\/script>/g)].map(m => m[1])
    .filter(f => f !== 'js/main.js' && f !== 'js/demo.js');
  const quiet = new Proxy({}, { set() { return true; }, get: (_, k) => (k === 'createLinearGradient' ? () => ({ addColorStop() {} }) : () => {}) });
  const box = vm.createContext({ window: {}, console: { info() {}, warn() {} }, document: { createElement: () => ({ width: 0, height: 0, getContext: () => quiet }) } });
  for (const f of SCRIPTS) {
    if (box.window.KW) box.KW = box.window.KW;
    vm.runInContext(fs.readFileSync(path.join(WEB, f), 'utf8'), box, { filename: f });
  }
  return box.window.KW;
}

test('the values each key may take are the schema\'s', () => {
  for (const sec of ['look', 'display']) {
    assert.deepEqual(Object.keys(SET.ONE_OF[sec]), settings(sec).map(s => s.key), sec);
    for (const s of settings(sec)) assert.deepEqual(SET.ONE_OF[sec][s.key], s.type === 'boolean' ? [true, false] : s.values, sec + '.' + s.key);
  }
  assert.deepEqual(SET.KEYS.quiet, settings('quiet').map(s => s.key));
  const minutes = settings('quiet').find(s => s.key === 'minutes');
  assert.deepEqual(SET.MINUTES, { least: minutes.min, most: minutes.max });
});

test('a long name is the schema\'s long_name, and the keys that take one are the schema\'s', () => {
  assert.equal(SET.LONG.source, SCHEMA.long_name.replace('/', '\\/'));
  for (const sec of ['look', 'quiet']) for (const s of settings(sec)) assert.equal(!!(SET.SCHEMA[sec][s.key].long), !!s.long, sec + '.' + s.key);
  for (const s of settings('look').filter(x => x.type === 'table')) assert.deepEqual(SET.TABLES[s.key], s.keys, s.key);
  assert.deepEqual(SET.KINDS, settings('look').find(s => s.key === 'devices').keys);
});

test('the page\'s own defaults are the schema\'s', () => {
  for (const sec of ['look', 'display', 'quiet']) {
    const want = {};
    for (const s of settings(sec)) want[s.key] = s.page_default;
    assert.deepEqual(plain(SET.BUILT_IN[sec]), want, sec);
  }
  assert.deepEqual(SET.BUILT_IN.scenes, {}, 'the scenes section is filled from the world');
});

test('the quiet scenes and every scene are the schema\'s, and every scene has its file but a scene that is bought', () => {
  const quiet = settings('quiet').find(s => s.key === 'scenes');
  assert.deepEqual(SET.SCENES, SCHEMA.scenes.filter(s => s.quiet).map(s => s.id));
  assert.deepEqual(SET.SCENES, quiet.values);
  assert.deepEqual(SET.ALL_SCENES, SCHEMA.scenes.map(s => s.id));
  // a scene the medieval world's pack sells whole (format 1.11), the tavern, is drawn from the pack alone,
  // and the schema lists it as not quiet, so that no setting puts it in the rotation
  const ups = JSON.parse(fs.readFileSync(path.join(WEB, 'packs/medieval.pack.json'), 'utf8')).pack.upgrades;
  const bought = Object.values(ups).filter(u => u.opens).map(u => u.scene);
  assert.deepEqual(bought, ['tavern']);
  for (const n of bought) assert.deepEqual(SCHEMA.scenes.find(s => s.id === n), { id: n, name: 'Tavern', quiet: false });
  const files = fs.readdirSync(path.join(WEB, 'js/scenes')).filter(f => f.endsWith('.js')).map(f => f.slice(0, -3)).sort();
  assert.deepEqual(files, SET.ALL_SCENES.filter(n => !bought.includes(n)).sort());
  assert.deepEqual(plain(page().engine.TURNS), SET.SCENES, 'the engine turns between the same quiet scenes');
});

test('the page\'s conditions and their own scenes are the schema\'s, in its order', () => {
  assert.deepEqual(Object.keys(ST.CONDITIONS), SCHEMA.conditions.map(c => c.id));
  for (const c of SCHEMA.conditions) assert.equal(ST.CONDITIONS[c.id].scene, c.scene, c.id);
});

test('the conditions the page offers, and the scenes that can act each, are the schema\'s [scenes], the tavern among them only while it is open', () => {
  const KW = page(), want = {}, shut = {};
  for (const s of settings('scenes')) { want[s.key] = s.acts; shut[s.key] = s.acts.filter(n => n !== 'tavern'); }
  // the medieval world's pack, with the tavern owned and open, and then put away (format 1.11)
  KW.world.start([require('../../tools/sign-pack.js').withoutSig(fs.readFileSync(path.join(WEB, 'packs/medieval.pack.json'), 'utf8'))], true);
  const realm = { on: true, open: false, owned: ['kw.medieval/home.tavern'] };
  KW.world.useKeep('medieval', null, false, realm);
  assert.deepEqual(plain(SET.offered(KW.settings.pageWorld())), want);
  KW.world.useKeep('medieval', { placed: {}, away: ['kw.medieval/home.tavern'] }, false, realm);
  assert.deepEqual(plain(SET.offered(KW.settings.pageWorld())), shut);
  KW.world.useKeep('medieval', null, false, { on: true, open: false, owned: [] });
  assert.deepEqual(plain(SET.offered(KW.settings.pageWorld())), shut);
  for (const s of settings('scenes')) assert.deepEqual(s.values, SET.ALL_SCENES, s.key + ': the collector takes any scene');
});

test('every display setting is offered on the wall\'s Display page or, a season\'s own switch, its Seasons page, and in the admin page\'s Household display, under the schema\'s labels', () => {
  const wall = fs.readFileSync(path.join(WEB, 'js/settings.js'), 'utf8'), admin = fs.readFileSync(path.join(WEB, 'admin/admin.js'), 'utf8');
  const display = wall.slice(wall.indexOf("display: { label: 'Display'"), wall.indexOf("seasons: { label: 'Seasons'"));
  const card = admin.slice(admin.indexOf('function pageDisplay('), admin.indexOf('function pageQuiet('));
  // the seasons' switch over them all has one row, on both of the wall's pages
  const both = wall.slice(wall.indexOf('const seasonsRow = '), wall.indexOf('const datesNow = '));
  assert.equal(wall.split('seasonsRow(r)').length, 3);
  const season = s => s.key.startsWith('season_'), seasons = settings('display').filter(season);
  for (const s of settings('display')) assert.equal(s.gui.admin.section, 'Household display', s.key);
  // tests/web/seasons-page.test.js holds the Seasons page's rows to these labels, in this order; the
  // admin page builds its rows from the schema
  assert.equal(seasons.length, 11);
  for (const s of seasons) assert.equal(s.gui.wall.section, 'Seasons', s.key);
  assert.match(card, /TABLES\.display\.settings\.filter\(x => x\.key\.startsWith\('season_'\)\)\) c\.appendChild\(row\(D \+ s\.key\)\)/);
  for (const s of settings('display').filter(x => !season(x))) {
    const page = s.key === 'seasons' ? both : display;
    assert.equal(s.gui.wall.section, 'Display', s.key);
    assert.ok(page.includes("row('" + s.key + "', '" + s.gui.wall.label + "'"), 'the Display page offers ' + s.key);
    assert.ok(page.includes("choose('display', '" + s.key + "')"), 'the Display page saves ' + s.key);
    assert.ok(card.includes("row(D + '" + s.key + "'"), 'the admin page offers ' + s.key);
  }
  // the boolean ones are switches on the admin page that save the opposite of what they show
  for (const s of settings('display').filter(x => x.type === 'boolean' && !season(x))) assert.ok(card.includes("apply({ [D + '" + s.key + "']: !"), s.key);
});
