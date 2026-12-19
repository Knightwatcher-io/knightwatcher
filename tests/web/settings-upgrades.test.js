// Tests for the home upgrades on the settings screen, web/js/settings.js (docs/display.md, The realm,
// Decorate and Quiet scenes): the Shop's rows and lines, the picture of each upgrade, the stone wall
// standing under the palisade, the answers bought and needs, BUY taking a name out of away, Owned and
// SEE IT; the Decorate page's switches with the realm on, off and open, and the tavern's on its
// picture; the Quiet scenes page's switch for the tavern and the rotation with a household's own
// list; the resets keeping or clearing what is put away; and the Status page's line for a scene that
// is left out. Run with:
// node --test tests/web/settings-upgrades.test.js
//
// The screen is mounted in a small document, as tests/web/settings.test.js mounts it, over the page's
// scripts with a pack of format 1.11 (fixtures/upgrade-pack.js): the shipped medieval pack with five
// upgrades and a tavern added in memory. What the realm owns is invented.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { once } = require('./fixtures/once.js');
const { SHIPPED, upgradePack, rect } = require('./fixtures/upgrade-pack.js');
const SET = require('../../web/js/settings.js');

const WEB = path.join(__dirname, '../../web');
const UPGRADED = upgradePack();
const plain = v => JSON.parse(JSON.stringify(v));
const M = d => 'kw.medieval/' + d;
const [PALISADE, FLAG, CANOPY, WALL, TAVERN] = ['home.palisade', 'home.flag', 'home.canopy', 'home.stonewall', 'home.tavern'].map(M);
/* What each upgrade's layer draws first, as a context writes it: the fixture's rects. */
const MARK = { [PALISADE]: 'fillRect 300 150 420 40', [WALL]: 'fillRect 300 120 480 70', [FLAG]: 'fillRect 470 20 4 120', [CANOPY]: 'fillRect 80 330 8 150' };

/* A context that keeps the rects filled in it, in log, and does nothing else. */
const rectCtx = log => new Proxy({}, { set() { return true; }, get: (_, k) => (k === 'createLinearGradient' || k === 'createRadialGradient' ? () => ({ addColorStop() {} })
  : k === 'fillRect' ? (...a) => { log.push('fillRect ' + a.join(' ')); } : k === 'getImageData' ? () => ({ data: new Uint8ClampedArray(4) }) : () => {}) });

/* ---- The screen mounted in a small document, as settings.test.js mounts it: elements that keep
   their children, classes, attributes and listeners, 960 by 600 each, with the selectors settings.js
   asks for. Each canvas keeps the rects filled in it, and El.made every canvas made. */
class El {
  constructor(tag) {
    Object.assign(this, { tag, children: [], parent: null, dataset: {}, attrs: {}, listeners: {}, style: {}, className: '', own: '', hidden: false, width: 0, height: 0, log: [] });
    this.ctx = rectCtx(this.log);
    if (tag === 'canvas') El.made.push(this);
  }
  set textContent(v) { for (const c of this.children) c.parent = null; this.children = []; this.own = String(v); }
  get textContent() { return this.own + this.children.map(c => c.textContent).join(''); }
  get classes() { return this.className.split(' ').filter(Boolean); }
  get classList() { const at = (c, on) => { this.className = this.classes.filter(x => x !== c).concat(on ? [c] : []).join(' '); }; return { add: c => at(c, true), remove: c => at(c, false), toggle: at, contains: c => this.classes.includes(c) }; }
  appendChild(c) { c.parent = this; this.children.push(c); return c; }
  append(...cs) { for (const c of cs) this.appendChild(typeof c === 'string' ? Object.assign(new El('#text'), { own: c }) : c); }
  prepend(c) { if (c.parent) c.parent.children = c.parent.children.filter(x => x !== c); c.parent = this; this.children.unshift(c); }
  get parentNode() { return this.parent; }
  insertBefore(c, next) { c.parent = this; this.children.splice(this.children.indexOf(next), 0, c); }
  setAttribute(k, v) { this.attrs[k] = String(v); }
  removeAttribute(k) { delete this.attrs[k]; }
  addEventListener(t, f) { (this.listeners[t] = this.listeners[t] || []).push(f); }
  click() { for (const f of this.listeners.click || []) f({ type: 'click', detail: 0 }); }
  get isConnected() { let e = this; while (e.parent) e = e.parent; return !!e.mounted; }
  focus() { El.active = this; }
  blur() { if (El.active === this) El.active = null; }
  contains(e) { for (; e; e = e.parent) if (e === this) return true; return false; }
  getContext() { return this.ctx; }
  getBoundingClientRect() { return { left: 0, top: 0, width: 960, height: 600, right: 960, bottom: 600 }; }
  // a canvas is shown at 176 by 110, as a quiet scene's is, so that the pictures are painted into it
  get clientWidth() { return 176; }
  get clientHeight() { return 110; }
  scrollIntoView() {}
  all() { return this.children.flatMap(c => [c, ...c.all()]); }
  querySelectorAll(sel) {
    const f = /^\[data-focus="([^"]*)"\]$/.exec(sel), d = /^(\w+)\[data-(\w+)\]$/.exec(sel);
    return this.all().filter(e => (f ? e.dataset.focus === f[1] : d ? e.tag === d[1] && e.dataset[d[2]] !== undefined : sel[0] === '.' ? e.classes.includes(sel.slice(1)) : e.tag === sel));
  }
  querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
}
El.made = [];

/* A storage like the browser's, holding the saved choices. */
function storage(text) {
  const m = new Map(text === undefined ? [] : [[SET.KEY, text]]);
  return { m, get: () => ({ getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => { m.set(k, v); } }) };
}
const saved = obj => JSON.stringify(Object.assign({ v: 1 }, obj));

/* The page's scripts in a sandbox over the document doc, the world started from the pack text. */
function startPage(doc, globals, text) {
  const index = fs.readFileSync(path.join(WEB, 'index.html'), 'utf8');
  const page = [...index.matchAll(/<script src="([^"?]+)"><\/script>/g)].map(m => m[1]).filter(f => !f.startsWith('packs/') && !['js/demo.js', 'js/main.js'].includes(f));
  const box = vm.createContext(Object.assign({ window: Object.assign({}, globals), console: { info() {}, warn() {} }, document: doc }, globals));
  for (const f of page) { if (box.window.KW) box.KW = box.window.KW; vm.runInContext(fs.readFileSync(path.join(WEB, f), 'utf8'), box, { filename: f }); }
  const KW = once(box.window.KW);
  KW.knight.start([], false);
  KW.world.start([text || UPGRADED], true);
  return KW;
}

/* The settings screen over the medieval world with the realm given.now in use, the keep in a store of
   its own laid out again on each change of it, as main.js does. given.served false is a page from
   disk; given.buy answers an order with a status, 202 by default. info gives what the Status page and
   the Shop read of the state file. spied lists the upgrades each call of KW.world.withoutDecor named. */
function mounted(given, info) {
  const ids = {}, at = id => (ids[id] = new El('div'));
  const kws = at('kws'), cue = at('kws-cue'), main = at('kws-main'), part = (tag, cls) => Object.assign(new El(tag), { className: cls }), rail = part('nav', 'kws-rail'), frames = [];
  cue.appendChild(part('span', 'kws-cue-bar'));
  kws.append(part('div', 'kws-panel'), rail, main, at('kws-foot'), at('kws-scope'), at('kws-done'));
  El.active = null; kws.mounted = true;
  const doc = { createElement: t => new El(t), createTextNode: t => Object.assign(new El('#text'), { own: t }), getElementById: id => ids[id] || null,
    addEventListener() {}, hidden: false, get activeElement() { return El.active && kws.contains(El.active) ? El.active : null; } };
  const clock = { t: 0 };
  const KW = startPage(doc, { addEventListener() {}, performance: { now: () => clock.t }, requestAnimationFrame(f) { frames.push(f); },
    setInterval() {}, clearInterval() {}, setTimeout: () => 0, clearTimeout() {}, matchMedia: () => ({ matches: false }), localStorage: storage().get() }, given.text);
  const spied = [], real = KW.world.withoutDecor;
  KW.world.withoutDecor = (fn, up) => { spied.push(up === undefined ? undefined : plain(up)); return real(fn, up); };
  const local = storage(given.saved ? saved(given.saved) : undefined), store = KW.settings.create({ storage: local.get, pack: () => KW.knight.basePack(), say() {} });
  // what is owned is heard frozen, as a page loaded with it hears it: nothing waits for its moment
  KW.hooks = { frozen: true };
  const lay = () => { KW.world.useKeep('medieval', store.now().keep.medieval || null, false, given.now); KW.world.keep.world = 'medieval'; };
  store.on(lay); lay();
  const orders = [];
  const screen = KW.settings.mount({ store, surface: new El('div'), info: info || (() => ({ version: 'dev', mode: 'live', view: null })), time: () => 0, realm: () => given.now,
    served: () => given.served !== false, buy: async o => { orders.push(o); return given.buy || 202; } });
  const focus = f => main.querySelector('[data-focus="' + f + '"]');
  const texts = cls => main.querySelectorAll('.' + cls).map(e => e.textContent);
  return { KW, W: KW.world, store, screen, main, rail, lay, focus, press: f => focus(f).click(), texts, spied, orders,
    keep: () => plain(store.now().keep.medieval || null), frame: () => { for (const f of frames.splice(0)) f(); } };
}
const steps = (m, name) => { for (let i = 0; i < 9 && !m.main.querySelector('.kdc-name').textContent.startsWith(name); i++) m.press('dc|after'); };
const lineOf = m => m.main.querySelector('.kdc-note').children[0].textContent;
/* The realm on, with a purse and what it owns. */
const ON = (purse, owned, o) => Object.assign({ on: true, open: false, purse, owned, knight: {}, orders: [], renown: { score: 0 }, ledger: { rate: '+12/h' }, today: { crowns: 0, wages: 0 } }, o || {});
/* The rows of a list of the Shop, each [name, price line, the buttons' words]. */
const rowsOf = box => box.querySelectorAll('.krl-item').map(r => [r.querySelector('.name').textContent, r.querySelector('.price').textContent, r.querySelectorAll('button').map(b => b.textContent)]);
const listAfter = (m, heading) => { const kids = m.main.querySelector('.kws-list').children, i = kids.findIndex(e => e.classes.includes('krl-h') && e.textContent === heading); return i < 0 ? null : kids[i + 1]; };

// ---- The Shop --------------------------------------------------------------------------------------

test('the Shop sells the upgrades beside the decorations: each row says where it goes, and the stone wall stands under the palisade with no BUY, in the list or struck off', () => {
  const given = { now: ON(2088, []) }, m = mounted(given);
  m.screen.open('shop');
  const rows = rowsOf(m.main.querySelector('.krl-wishes')), named = n => rows.find(r => r[0].startsWith(n));
  // "Four-poster bed, for the house. 3,000 crowns, 412 to go." in the fixture's words
  assert.deepEqual(named('Four-poster'), ['Four-poster, for the house', '2,500 crowns, 412 to go', ['▲', '▼', 'STRIKE']]);
  assert.deepEqual(named('Palisade'), ['Palisade, for the training yard', '800 crowns', ['BUY', '▲', '▼', 'STRIKE']]);
  assert.deepEqual(named('Great banner').slice(0, 2), ['Great banner, for the battlement', '1,500 crowns']);
  assert.deepEqual(named('Tavern').slice(0, 2), ['Tavern, a scene of its own', '12,000 crowns, 9,912 to go']);
  // the wall waits, right under the palisade, with no button at all
  const at = rows.findIndex(r => r[0].startsWith('Palisade'));
  assert.deepEqual(rows[at + 1], ['Stone wall', '4,000 crowns. Once the palisade is up.', []]);
  assert.ok(m.main.querySelectorAll('.krl-item')[at + 1].classes.includes('wait'));
  assert.equal(rows.filter(r => r[0].startsWith('Stone wall')).length, 1);
  // the palisade struck off: the wall goes with it, under it, still waiting
  m.press('strike|' + PALISADE);
  assert.equal(rowsOf(m.main.querySelector('.krl-wishes')).some(r => /Palisade|Stone wall/.test(r[0])), false);
  assert.deepEqual(rowsOf(listAfter(m, 'Struck off')), [['Palisade', '800 crowns. The knight won\'t buy it. Put it back to buy it yourself.', ['PUT BACK']], ['Stone wall', '4,000 crowns. Once the palisade is up.', []]]);
  // once the palisade is owned the wall is on the list as any item is, with BUY where the purse covers it
  given.now = ON(4100, [PALISADE]); m.press('back|' + PALISADE);
  const now = rowsOf(m.main.querySelector('.krl-wishes'));
  assert.deepEqual(now.find(r => r[0].startsWith('Stone wall')), ['Stone wall, for the training yard', '4,000 crowns', ['BUY', '▲', '▼', 'STRIKE']]);
  assert.equal(m.main.querySelectorAll('.wait').length, 0);
  // the wish list as the collector keeps it: the wall left out while it waits, whatever the order says
  given.now = ON(4100, []); m.store.setWishes({ order: [WALL, CANOPY], off: [] }); m.screen.open('shop');
  assert.match(m.main.querySelector('.krl-saving').textContent, /^Saving for: Four-poster, 2,500\./);
});

test('from disk the Shop lists the upgrades with no BUY, as it lists the decorations', () => {
  const m = mounted({ now: ON(50000, []), served: false });
  m.screen.open('shop');
  const rows = rowsOf(m.main.querySelector('.krl-wishes'));
  assert.ok(rows.some(r => r[0] === 'Four-poster, for the house'));
  assert.equal(m.main.querySelectorAll('button').filter(b => b.textContent === 'BUY').length, 0);
});

test('an upgrade\'s picture in the Shop is its scene drawn with it, and what it waits on, and no other upgrade, shrunk to 144 by 96 and drawn once', () => {
  const m = mounted({ now: ON(2088, [FLAG], {}), saved: { keep: { medieval: { placed: {}, away: [FLAG] } } } });
  m.screen.open('shop');
  // each upgrade's chip, by the upgrades its picture names
  const chips = m.main.querySelectorAll('canvas').filter(c => c.dataset.upgrade);
  assert.deepEqual(chips.map(c => [c.dataset.upgrade, c.width, c.height]).sort(), [[CANOPY, 144, 96], [PALISADE, 144, 96], [TAVERN, 144, 96], [WALL, 144, 96], [FLAG, 144, 96]].sort());
  const named = m.spied.filter(Array.isArray).map(a => a.join(','));
  for (const want of [[CANOPY], [PALISADE], [WALL, PALISADE], [TAVERN], [FLAG]]) assert.ok(named.includes(want.join(',')), want.join(','));
  // drawn once and kept: the page built again draws none anew
  const n = m.spied.length;
  m.screen.open('shop');
  assert.equal(m.spied.length, n);
});

test('each picture in the Shop draws its own upgrade, whatever is owned or put away, and the Decorate page\'s picture those up', () => {
  El.made = [];
  const m = mounted({ now: ON(2088, [PALISADE]), saved: { keep: { medieval: { placed: {}, away: [PALISADE] } } } });
  m.screen.open('shop');
  // the scene each was drawn in at the grid's size: the canvas of 960 by 600 holding a mark
  const big = El.made.filter(c => c.width === 960 && c.height === 600), holding = mark => big.filter(c => c.log.includes(mark));
  // the wall's picture has the wall and not the palisade, which the wall stands over; the palisade's,
  // put away and owned, has the palisade
  assert.equal(holding(MARK[WALL]).length, 1);
  assert.ok(!holding(MARK[WALL])[0].log.includes(MARK[PALISADE]));
  assert.equal(holding(MARK[PALISADE]).length, 1);
  assert.equal(holding(MARK[CANOPY]).length, 1);
  assert.equal(holding(MARK[FLAG]).length, 1);
  // the Decorate page's scene, drawn without its decorations, has the upgrades up: the canopy, and
  // not once it is put away. A picture is a canvas of the grid's size in no element; the stage's own
  // canvas, made anew each time the page is built, is in the page
  const pictures = () => El.made.filter(c => c.width === 960 && c.height === 600 && !c.parent);
  El.made = [];
  const n = mounted({ now: ON(0, [CANOPY]) });
  n.screen.open('decorate'); steps(n, 'THE HOUSE'); n.frame();
  assert.equal(pictures().filter(c => c.log.includes(MARK[CANOPY])).length, 1);
  El.made = [];
  n.press('dc|up.' + CANOPY); n.frame();
  // one picture painted anew for the new mix, drawn, and without the canopy
  assert.equal(pictures().length, 1);
  assert.ok(pictures()[0].log.length > 0);
  assert.equal(El.made.filter(c => c.log.includes(MARK[CANOPY])).length, 0);
});

test('the answers to a purchase of an upgrade: bought by hand with no PLACE IT, calm or not, and needs', async () => {
  const warning = { version: 'dev', mode: 'live', view: { active: [{ id: 'disk_full', level: 'warning' }] } };
  let info = { version: 'dev', mode: 'live', view: { active: [] } };
  const given = { now: ON(5000, []) }, m = mounted(given, () => info);
  const answer = async (d, result) => {
    m.screen.open('shop'); m.press('buy|' + d);
    await new Promise(r => setImmediate(r));
    given.now = Object.assign({}, given.now, { orders: [{ id: m.orders[m.orders.length - 1].id, result }] });
    m.screen.realm(); m.screen.open('shop');
    const box = m.main.querySelector('.krl-answer');
    return [box.children[0].textContent, box.querySelectorAll('button').map(b => b.textContent)];
  };
  assert.deepEqual(await answer(CANOPY, 'bought'), ['Bought. Close this screen to see it go up.', []]);
  info = warning;
  assert.deepEqual(await answer(CANOPY, 'bought'), ['Bought. It goes up when the wall is calm.', []]);
  // a decoration bought is still placed
  assert.deepEqual(await answer(M('tankard'), 'bought'), ['Bought. It is in the stores.', ['PLACE IT']]);
  // the knight's list leaves the wall out, but an order for it may still reach the collector
  given.now.owned = []; m.screen.open('shop');
  assert.equal(m.focus('buy|' + WALL), null);
  const needs = await (async () => {
    // pressed from the row as it stood with the palisade owned on another display
    given.now = ON(5000, [PALISADE]); m.screen.open('shop'); m.press('buy|' + WALL);
    given.now = ON(5000, []);
    await new Promise(r => setImmediate(r));
    given.now = Object.assign({}, given.now, { orders: [{ id: m.orders[m.orders.length - 1].id, result: 'needs' }] });
    m.screen.realm(); m.screen.open('shop');
    return m.main.querySelector('.krl-answer').textContent;
  })();
  assert.equal(needs, 'The stone wall waits for the palisade. Nothing was spent.');
});

test('the answer bought takes the upgrade\'s name out of every world\'s away, and owned, short and needs leave away as it was', async () => {
  const keep = { medieval: { placed: {}, away: [CANOPY, M('horn')] }, 'kw.acme/hall': { placed: {}, away: [CANOPY] } };
  for (const result of ['owned', 'short', 'needs', 'bought']) {
    const given = { now: ON(5000, []), saved: { keep } }, m = mounted(given);
    m.screen.open('shop'); m.press('buy|' + CANOPY);
    await new Promise(r => setImmediate(r));
    assert.deepEqual(m.orders.map(o => o.buy), [CANOPY]);
    // nothing changes while the order waits for its answer
    assert.deepEqual(plain(m.store.now().keep), keep, result);
    given.now = Object.assign({}, given.now, { orders: [{ id: m.orders[0].id, result }] });
    m.screen.realm();
    assert.deepEqual(plain(m.store.now().keep), result === 'bought' ? { medieval: { placed: {}, away: [M('horn')] } } : keep, result);
  }
});

/* The pack of 1.11 with a long bench sold for the tavern, which has no after: it waits on the tavern,
   the upgrade that opens its scene. */
const BENCH = M('home.bench');
const WITH_BENCH = upgradePack(p => {
  p.upgrades['home.bench'] = { name: 'Long bench', scene: 'tavern', price: 300, view: [0, 300, 450, 300] };
  p.scenes.tavern.moving.push({ when: ['own:home.bench'], shapes: [rect(100, 400, 200, 20)] });
});

test('an upgrade in a scene that is bought waits on the upgrade that opens it, as the collector says: under the tavern, struck off or not, and the needs line names it', async () => {
  const given = { now: ON(20000, []), text: WITH_BENCH }, m = mounted(given);
  assert.ok(m.W.upgradeOf(BENCH), 'the fixture sells the bench');
  m.screen.open('shop');
  const rows = rowsOf(m.main.querySelector('.krl-wishes')), at = rows.findIndex(r => r[0].startsWith('Tavern'));
  assert.deepEqual(rows[at + 1], ['Long bench', '300 crowns. Once the tavern is open.', []]);
  assert.equal(rows.filter(r => r[0].startsWith('Long bench')).length, 1);
  // with the tavern struck off the bench stands under it there
  m.press('strike|' + TAVERN);
  assert.deepEqual(rowsOf(listAfter(m, 'Struck off')).map(r => r[0]), ['Tavern', 'Long bench']);
  // an order for it all the same is answered needs, which names the tavern
  given.now = ON(20000, [TAVERN]); m.screen.open('shop'); m.press('buy|' + BENCH);
  given.now = ON(20000, []);
  await new Promise(r => setImmediate(r));
  given.now = Object.assign({}, given.now, { orders: [{ id: m.orders[0].id, result: 'needs' }] });
  m.screen.realm(); m.screen.open('shop');
  assert.equal(m.main.querySelector('.krl-answer').textContent, 'The long bench waits for the tavern. Nothing was spent.');
  // the tavern owned, the bench is on the list as any item is
  given.now = ON(20000, [TAVERN]); m.press('back|' + TAVERN);
  assert.deepEqual(rowsOf(m.main.querySelector('.krl-wishes')).find(r => r[0].startsWith('Long bench')), ['Long bench, for the tavern', '300 crowns', ['BUY', '▲', '▼', 'STRIKE']]);
});

test('under Owned an upgrade is in its scene or put away, and SEE IT opens the Decorate page on it, at its switch', () => {
  const given = { now: ON(10, [CANOPY, FLAG, TAVERN]), saved: { keep: { medieval: { placed: {}, away: [FLAG] } } } }, m = mounted(given);
  m.screen.open('shop');
  const own = rowsOf(listAfter(m, 'Owned'));
  assert.deepEqual(own, [['Tavern', 'In the rotation.', ['SEE IT']], ['Great banner', 'Put away.', ['SEE IT']], ['Four-poster', 'In the house.', ['SEE IT']]]);
  m.press('see|' + CANOPY);
  assert.ok(m.main.querySelector('.kdc-name').textContent.startsWith('THE HOUSE'));
  assert.equal(m.focus('dc|up.' + CANOPY).textContent, 'Four-poster: up');
  // the tavern put away is on no Decorate page: SEE IT opens the Quiet scenes page, at its switch
  m.store.setKeep('medieval', { placed: {}, away: [FLAG, TAVERN] });
  m.screen.open('shop'); m.press('see|' + TAVERN);
  assert.equal(m.main.dataset.page, 'quiet');
  assert.ok(m.focus('scene|tavern'));
});

// ---- The Decorate page ---------------------------------------------------------------------------

test('on the Decorate page each upgrade owned in the scene has its switch over the tray, which puts it away and back and changes the picture, with the realm on, off and open', () => {
  for (const realm of [ON(0, [CANOPY, PALISADE]), { on: false, owned: [CANOPY, PALISADE], knight: {} }, ON(0, [], { open: true })]) {
    const given = { now: realm }, m = mounted(given), says = JSON.stringify(realm);
    m.screen.open('decorate'); steps(m, 'THE HOUSE');
    const sw = () => m.main.querySelector('.kdc-ups').children.map(b => [b.textContent, b.attrs['aria-checked']]);
    assert.deepEqual(sw(), [['Four-poster: up', 'true']], says);
    assert.ok(plain(m.W.upgrades.up).includes(CANOPY), says);
    m.press('dc|up.' + CANOPY);
    assert.deepEqual(m.keep(), { placed: {}, away: [CANOPY] }, says);
    assert.deepEqual(sw(), [['Four-poster: put away', 'false']], says);
    assert.equal(lineOf(m), 'Four-poster is put away.', says);
    assert.equal(plain(m.W.upgrades.up).includes(CANOPY), false, says);
    // the picture is the scene with the upgrades up now, without the canopy
    m.frame();
    assert.equal(m.spied[m.spied.length - 1].includes(CANOPY), false, says);
    m.press('dc|up.' + CANOPY);
    assert.equal(m.keep(), null, says);
    assert.equal(lineOf(m), 'Four-poster is up in the house.', says);
    m.frame();
    assert.ok(m.spied[m.spied.length - 1].includes(CANOPY), says);
    // the yard: one switch for each upgrade owned there
    steps(m, 'THE TRAINING YARD');
    assert.deepEqual(sw().map(x => x[0]), realm.open ? ['Palisade: up', 'Stone wall: up'] : ['Palisade: up'], says);
    // a scene with no upgrade owned has no switches
    steps(m, 'THE CELLAR');
    assert.equal(m.main.querySelector('.kdc-ups'), null, says);
  }
  // nothing owned, no switch
  const m = mounted({ now: ON(0, []) });
  m.screen.open('decorate'); steps(m, 'THE HOUSE');
  assert.equal(m.main.querySelector('.kdc-ups'), null);
});

test('the tavern is on the Decorate page\'s list only while it is open, with its switch on its picture', () => {
  const scenes = m => { const seen = []; for (let i = 0; i < 9; i++) { seen.push(m.main.querySelector('.kdc-name').children[0].textContent); m.press('dc|after'); } return [...new Set(seen)]; };
  const none = mounted({ now: ON(0, []) });
  none.screen.open('decorate');
  assert.equal(scenes(none).includes('THE TAVERN'), false);
  const m = mounted({ now: ON(0, [TAVERN]) });
  m.screen.open('decorate');
  assert.equal(scenes(m).slice(-1)[0], 'THE TAVERN');
  steps(m, 'THE TAVERN');
  const sw = m.focus('dc|up.' + TAVERN);
  assert.equal(sw.textContent, 'Tavern: open');
  assert.equal(sw.parent, m.main.querySelector('.kdc-pic'));
  assert.equal(m.main.querySelector('.kdc-ups'), null);
  // put away, it stays on screen with its switch until the page leaves it
  m.press('dc|up.' + TAVERN);
  assert.deepEqual(m.keep(), { placed: {}, away: [TAVERN] });
  assert.deepEqual(plain(m.W.opened()), []);
  assert.equal(m.focus('dc|up.' + TAVERN).textContent, 'Tavern: put away');
  m.press('dc|after');
  assert.equal(scenes(m).includes('THE TAVERN'), false);
});

test('AS THE WORLD SETS IT leaves what is put away; EVERY SCENE asks whether to bring it back up, and does', () => {
  const entry = { placed: { house: { decor1: M('candle') } }, away: [CANOPY] }, m = mounted({ now: ON(0, [CANOPY]), saved: { keep: { medieval: entry } } });
  m.screen.open('decorate'); steps(m, 'THE HOUSE');
  m.press('dc|reset');
  assert.deepEqual(m.keep(), { placed: {}, away: [CANOPY] });
  assert.equal(m.focus('dc|up.' + CANOPY).textContent, 'Four-poster: put away');
  m.press('dc|every');
  assert.equal(lineOf(m), 'Every scene back to the world\'s layout, and the four-poster back up?');
  m.press('dc|yes');
  assert.equal(m.keep(), null);
  assert.equal(m.focus('dc|up.' + CANOPY).textContent, 'Four-poster: up');
  // with nothing of it owned, the question is as it was
  const n = mounted({ now: ON(0, []), saved: { keep: { medieval: { placed: { house: { decor1: M('candle') } }, away: [CANOPY] } } } });
  n.screen.open('decorate'); n.press('dc|every');
  assert.equal(lineOf(n), 'Every scene back to the world\'s layout?');
});

// ---- The Quiet scenes page -----------------------------------------------------------------------

test('the Quiet scenes page has the tavern\'s switch, which writes the same away as the Decorate page; one of the settings\' own scenes still stays', () => {
  const given = { now: ON(0, [TAVERN]), saved: { quiet: { scenes: ['house'] } } }, m = mounted(given);
  m.screen.open('quiet');
  const row = () => m.focus('scene|tavern').parent;
  assert.equal(row().querySelector('.sname').textContent, 'TavernIn the rotation, after the rest');
  // the house is in the rotation, not the only scene on screen while the tavern is open
  assert.equal(m.focus('scene|house').parent.querySelector('small').textContent, 'In the rotation');
  m.press('scene|tavern');
  assert.deepEqual(m.keep(), { placed: {}, away: [TAVERN] });
  assert.deepEqual(plain(m.store.now().values.quiet.scenes), ['house']);
  assert.equal(row().querySelector('.sname').textContent, 'TavernPut away');
  assert.deepEqual(plain(m.W.opened()), []);
  // the Decorate page's switch reads it
  m.store.setKeep('medieval', null); m.screen.open('decorate'); steps(m, 'THE TAVERN');
  assert.equal(m.focus('dc|up.' + TAVERN).textContent, 'Tavern: open');
  m.press('dc|up.' + TAVERN);
  m.screen.open('quiet');
  assert.equal(m.focus('scene|tavern').attrs['aria-checked'], 'false');
  m.press('scene|tavern');
  assert.equal(m.keep(), null);
  // the household's own list stays the engine's: the page adds the tavern at its end (main.js)
  assert.deepEqual(plain(KWinput(m).turns), ['house']);
  assert.deepEqual(plain(m.W.opened(true)), ['tavern']);
  // the house cannot leave the rotation: the tavern is not one of the settings' own
  m.press('scene|house');
  assert.ok(m.texts('kws-note').includes('One scene at least stays in the rotation.'));
  assert.deepEqual(plain(m.store.now().values.quiet.scenes), ['house']);
});
const KWinput = m => m.KW.settings.engineInput(m.store.now(), m.KW.knight.basePack(), 0);

test('every upgrade is up and the tavern in the rotation while the realm is open, each with its switch; none without the realm', () => {
  const m = mounted({ now: ON(0, [], { open: true }) });
  m.screen.open('quiet');
  assert.ok(m.focus('scene|tavern'));
  m.screen.open('decorate');
  for (const [scene, ups] of [['THE BATTLEMENT', [FLAG]], ['THE HOUSE', [CANOPY]], ['THE TRAINING YARD', [PALISADE, WALL]], ['THE TAVERN', [TAVERN]]]) {
    steps(m, scene);
    for (const u of ups) assert.equal(m.focus('dc|up.' + u).attrs['aria-checked'], 'true', u);
  }
  const n = mounted({ now: null });
  n.screen.open('quiet');
  assert.equal(n.focus('scene|tavern'), null);
});

// ---- The Scenes page -----------------------------------------------------------------------------

test('the Scenes page offers the tavern only while it is open, and a choice of it is kept when it closes, played in the condition\'s own scene', () => {
  const choicesOf = (m, c) => m.store.offered()[c] || [];
  // not owned: no choice of the tavern
  const none = mounted({ now: ON(0, []) });
  assert.equal(choicesOf(none, 'pi_silent').includes('tavern'), false);
  none.screen.open('scenes');
  assert.equal(none.focus('scene:pi_silent=tavern'), null);
  // owned and open: the tavern is offered last for each condition it can act, and may be chosen
  const m = mounted({ now: ON(0, [TAVERN]) });
  assert.equal(choicesOf(m, 'pi_silent').slice(-1)[0], 'tavern');
  assert.equal(choicesOf(m, 'backup_overdue').slice(-1)[0], 'tavern');
  m.screen.open('scenes');
  m.press('scene:pi_silent=tavern');
  assert.deepEqual([m.store.now().values.scenes.pi_silent, m.store.now().from.scenes.pi_silent], ['tavern', 'saved']);
  assert.equal(m.KW.settings.engineInput(m.store.now(), m.KW.knight.basePack(), 0).scenes.pi_silent, 'tavern');
  // put away, it is offered no more, but the choice is kept and the page says where the condition plays
  m.store.setKeep('medieval', { placed: {}, away: [TAVERN] });
  assert.deepEqual(plain(m.W.opened()), []);
  assert.equal(choicesOf(m, 'pi_silent').includes('tavern'), false);
  assert.equal(m.store.now().values.scenes.pi_silent, 'tavern');
  m.screen.open('scenes');
  assert.equal(m.focus('scene:pi_silent=tavern'), null);
  assert.ok(m.texts('kws-note').includes('The tavern is not open, so this plays in the house until it is.'), plain(m.texts('kws-note')));
  // open again, the choice is the tavern once more
  m.store.setKeep('medieval', null);
  m.screen.open('scenes');
  assert.equal(m.focus('scene:pi_silent=tavern').attrs['aria-pressed'], 'true');
});

// ---- The Status page -----------------------------------------------------------------------------

test('the Status page counts the tavern among the scenes only while it is open', () => {
  const scenes = m => { m.screen.open('status'); return m.main.querySelectorAll('.kws-part').map(e => e.textContent).find(t => t.startsWith('Scenes: ')); };
  assert.match(scenes(mounted({ now: ON(0, []) })), /, all seven\.?$/);
  const m = mounted({ now: ON(0, [TAVERN]) });
  assert.match(scenes(m), /, all eight\.?$/);
  m.store.setKeep('medieval', { placed: {}, away: [TAVERN] });
  assert.match(scenes(m), /, all seven\.?$/);
});

test('the Status page says a scene with no code copy is left out, and one with a code copy is drawn from code', () => {
  // the shipped pack of 1.10 has no tavern, which is then in no entry of KW.scenes, as one left out is
  const m = mounted({ now: null, text: SHIPPED });
  const S = m.KW.settings.screen, r = m.store.now();
  const faults = [{ scene: 'tavern', reason: 'The scene tavern threw while drawing: no', step: 'draw' }, { scene: 'camp', reason: 'The scene camp threw while drawing: no', step: 'draw' }];
  assert.deepEqual(plain(S.fallbackLines(r, { status: { faults } }, null)), [['Tavern', ': left out. The scene tavern threw while drawing: no'], ['Camp', ': drawn from code. The scene camp threw while drawing: no']]);
});
