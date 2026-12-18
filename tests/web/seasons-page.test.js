// Tests for the settings screen's Seasons page (docs/display.md, Seasons; web/js/settings.js): the
// household's dates as the page cleans, saves and shows them, the form that writes one with and
// without a keyboard, what another display's news may not do to a form half written, the day the
// knight first went on watch, the switch of each season and holiday, and the words the Decorate and
// Status pages have for all eleven. Run with: node --test tests/web/seasons-page.test.js
//
// The page's scripts run under Node in a sandbox with a small document and a page date of 18 December
// 2026, over a server that keeps the settings in memory. The world is a pack of format 1.10 made for the
// tests (fixtures/season-pack.js) with a household's set added here. Every name and date is invented.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const SET = require('../../web/js/settings.js');
const { seasonPack } = require('./fixtures/season-pack.js');

const WEB = path.join(__dirname, '../../web');
const SCHEMA = JSON.parse(fs.readFileSync(path.join(__dirname, '../../collector/settings-schema.json'), 'utf8'));
const plain = v => JSON.parse(JSON.stringify(v));
const TODAY = new Date(2026, 11, 18, 10, 30).getTime();
const ADA = { name: 'Ada\'s birthday', day: '05-14' }, MOVE = { name: 'Moving-in day', day: '09-02', on: false };

/* ---- The dates as the page keeps them ------------------------------------------------------------ */

test('the dates are cleaned as the collector cleans them: a bad entry is dropped with a line, the rest kept in order', () => {
  const clean = raw => { const lines = []; return [SET.clean('dates', raw, 'shared', [], line => lines.push(line), null), lines]; };
  const good = { list: [ADA, MOVE, { name: 'x'.repeat(24), day: '02-29' }, { name: '\u{1F382}'.repeat(24), day: '12-31', on: true }], since: '2024-02-29' };
  // on is left out while it is true
  const [kept, none] = clean(good);
  assert.deepEqual(kept, { list: good.list.slice(0, 3).concat({ name: good.list[3].name, day: '12-31' }), since: '2024-02-29' });
  assert.deepEqual(none, []);
  const bad = [null, 'Ada', { day: '05-14' }, { name: '', day: '05-14' }, { name: 'x'.repeat(25), day: '05-14' }, { name: ' Ada', day: '05-14' }, { name: 'Ada ', day: '05-14' }, { name: 'A\nda', day: '05-14' }, { name: 'A\ud83d', day: '05-14' }, { name: '\ufeffAda', day: '05-14' },
    { name: 'Ada' }, { name: 'Ada', day: '5-14' }, { name: 'Ada', day: '02-30' }, { name: 'Ada', day: '13-01' }, { name: 'Ada', day: '04-31' }, { name: 'Ada', day: '2026-05-14' }, { name: 'Ada', day: '05-14', on: 'yes' },
    { name: 'Ada', day: '05-14', year: 1990 }];
  for (const e of bad) {
    const [c, lines] = clean({ list: [e, ADA] });
    assert.deepEqual([c, lines.length], [{ list: [ADA] }, 1], JSON.stringify(e));
    assert.match(lines[0], /^knightwatcher: settings: dates\.list [^]* in the settings saved on the server is ignored: /);
  }
  const many = Array.from({ length: 17 }, (_, i) => ({ name: 'Day ' + i, day: '01-01' }));
  assert.equal(clean({ list: many })[0].list.length, 16);
  for (const since of ['1999-12-31', '2023-02-29', '2024-13-01', '14-09-2026', 20260914, null]) assert.deepEqual(clean({ list: [ADA], since })[0], { list: [ADA] }, String(since));
  assert.deepEqual(clean({ list: 'Ada', first: 1 }), [{}, ['knightwatcher: settings: dates.first 1 in the settings saved on the server is ignored: not a key of the dates: list or since',
    'knightwatcher: settings: dates.list "Ada" in the settings saved on the server is ignored: not a list']]);
});

test('the store saves the dates in one write, refuses what the server would, and tells its listeners without saying the display moved', () => {
  const m = new Map(), s = SET.create({ storage: () => ({ getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, v) }), pack: () => null, world: () => ({}), say() {} });
  const told = [];
  s.on((moved, news) => told.push([moved, news]));
  assert.deepEqual(plain(s.now().dates), {});
  assert.equal(s.setDates({ list: [ADA] }), true);
  assert.deepEqual([plain(s.now().dates), told], [{ list: [ADA] }, [[false, false]]]);
  for (const bad of [null, { list: [{ name: '', day: '05-14' }] }, { list: [ADA], since: '1999-01-01' }, { other: 1 }]) assert.equal(s.setDates(bad), false, JSON.stringify(bad));
  assert.deepEqual(JSON.parse(m.get(SET.KEY)).dates, { list: [ADA] });
  // a reset of any section leaves them, and they come back with an undo
  s.reset('display');
  const u = s.undoable(() => s.setDates({}));
  assert.deepEqual(plain(s.now().dates), {});
  assert.equal(s.putBack(u), true);
  assert.deepEqual(plain(s.now().dates), { list: [ADA] });
  // the shared settings of a server from before the dates have none
  assert.deepEqual(SET.sharedOf({ v: 1, look: {} }).dates, {});
  assert.equal(SET.sharedOf({ v: 1, dates: [] }), null);
});

/* ---- The screen in a small document ---------------------------------------------------------------- */
const quiet = () => new Proxy({}, { set() { return true; }, get: (_, k) => (k === 'createLinearGradient' ? () => ({ addColorStop() {} }) : k === 'getImageData' ? (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }) : () => {}) });
class El {
  constructor(tag) { Object.assign(this, { tag, children: [], parent: null, dataset: {}, attrs: {}, listeners: {}, style: {}, className: '', own: '', hidden: false, width: 0, height: 0, scrollTop: 0, ctx: quiet() }); }
  set textContent(v) { for (const c of this.children) c.parent = null; this.children = []; this.own = String(v); }
  get textContent() { return this.own + this.children.map(c => c.textContent).join(''); }
  get classes() { return this.className.split(' ').filter(Boolean); }
  get classList() { const at = (c, on) => { this.className = this.classes.filter(x => x !== c).concat(on ? [c] : []).join(' '); }; return { add: c => at(c, true), remove: c => at(c, false), toggle: at }; }
  appendChild(c) { c.parent = this; this.children.push(c); return c; }
  append(...cs) { for (const c of cs) this.appendChild(c); }
  prepend(c) { c.parent = this; this.children.unshift(c); }
  get parentNode() { return this.parent; }
  setAttribute(k, v) { this.attrs[k] = String(v); }
  removeAttribute(k) { delete this.attrs[k]; }
  addEventListener(t, f) { (this.listeners[t] = this.listeners[t] || []).push(f); }
  fire(type, e) { for (const f of this.listeners[type] || []) f(Object.assign({ type, target: this, preventDefault() {}, stopPropagation() {} }, e)); }
  focus() { El.active = this; }
  blur() { if (El.active === this) El.active = null; }
  contains(e) { for (; e; e = e.parent) if (e === this) return true; return false; }
  setSelectionRange(a, b) { this.selectionStart = a; this.selectionEnd = b; }
  getContext() { return this.ctx; }
  getBoundingClientRect() { return { left: 0, top: 0, width: 960, height: 600 }; }
  scrollIntoView() {}
  all() { return this.children.flatMap(c => [c, ...c.all()]); }
  querySelectorAll(sel) { const f = /^\[data-focus="(.*)"\]$/.exec(sel); return this.all().filter(e => (f ? e.dataset.focus === f[1] : sel[0] === '.' ? e.classes.includes(sel.slice(1)) : e.tag === sel)); }
  querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
}
/* The household's set, a wreath in the camp, and Halloween's the same, in the tests' pack. */
const PACK = seasonPack(p => { const W = p.worlds['world.medieval'].seasons, camp = { layout: { camp: { season1: 'season.wreath' } } }; W.household = camp; W.halloween = camp; });

/* The settings screen over a server that keeps what is in saved, or with no server (o.local). o.refuse
   is the reason the server gives for refusing a write of the dates. */
async function mounted(saved, o = {}) {
  const ids = {}, at = id => (ids[id] = new El('div')), part = (tag, cls) => Object.assign(new El(tag), { className: cls });
  const kws = at('kws'), cue = at('kws-cue'), main = at('kws-main'), rail = part('nav', 'kws-rail'), docL = {}, win = {}, clock = { t: 0, timers: [], ticks: [] };
  cue.appendChild(part('span', 'kws-cue-bar'));
  kws.append(part('div', 'kws-panel'), rail, main, at('kws-foot'), at('kws-scope'), at('kws-done'));
  El.active = null;
  const doc = { createElement: t => new El(t), createTextNode: t => Object.assign(new El('#text'), { own: t }), getElementById: id => ids[id] || null, hidden: false,
    addEventListener(t, f) { (docL[t] = docL[t] || []).push(f); }, get activeElement() { return El.active && kws.contains(El.active) ? El.active : null; } };
  class Day extends Date { constructor(...a) { if (a.length) super(...a); else super(TODAY); } static now() { return TODAY; } }
  const globals = { Date: Day, addEventListener(t, f) { (win[t] = win[t] || []).push(f); }, performance: { now: () => clock.t }, requestAnimationFrame() {}, location: { reload() {} },
    setInterval: f => clock.ticks.push(f), clearInterval() {}, setTimeout: (f, ms) => clock.timers.push({ f, at: clock.t + ms }), clearTimeout(n) { if (clock.timers[n - 1]) clock.timers[n - 1].f = null; } };
  const box = vm.createContext(Object.assign({ window: Object.assign({}, globals), console: { info() {}, warn() {} }, document: doc }, globals));
  const scripts = [...fs.readFileSync(path.join(WEB, 'index.html'), 'utf8').matchAll(/<script src="([^"?]+)"><\/script>/g)].map(x => x[1]).filter(f => !f.startsWith('packs/') && !['js/demo.js', 'js/main.js'].includes(f));
  for (const f of scripts) { if (box.window.KW) box.KW = box.window.KW; vm.runInContext(fs.readFileSync(path.join(WEB, f), 'utf8'), box, { filename: f }); }
  const KW = box.window.KW, keptHere = new Map(), storage = () => ({ getItem: k => (keptHere.has(k) ? keptHere.get(k) : null), setItem: (k, v) => keptHere.set(k, v), removeItem: k => keptHere.delete(k) });
  KW.knight.start([], false); KW.world.start([PACK], true);
  const store = KW.settings.create({ storage, pack: () => null, say() {} }), srv = { data: Object.assign({ v: 1 }, plain(saved || {})), puts: [] };
  const screen = KW.settings.mount({ store, surface: new El('div'), info: () => ({ version: 'dev', mode: 'live', view: null }), time: () => 0, realm: () => null, served: () => true });
  const request = async (method, body) => {
    if (method === 'GET') return { status: 200, json: plain(srv.data) };
    srv.puts.push(plain(body));
    if (body.dates && o.refuse) return { status: 400, json: { error: o.refuse } };
    for (const k of Object.keys(body)) srv.data[k] = plain(body[k]);
    return { status: 200, json: plain(srv.data) };
  };
  const sync = o.local ? null : KW.settings.connect({ store, request, storage, reload() {}, holding: () => screen.isOpen(), note: t => screen.note(t), say() {} });
  const settle = async () => { for (let i = 0; i < 10; i++) await new Promise(r => setImmediate(r)); };
  // the page's timers and its idle count over ms
  const wait = ms => { for (const end = clock.t + ms; ;) { const x = clock.timers.filter(q => q.f && q.at <= end).sort((a, b) => a.at - b.at)[0]; if (!x) { clock.t = end; break; } clock.t = x.at; const f = x.f; x.f = null; f(); } for (const f of clock.ticks) f(); };
  const news = async data => { Object.assign(srv.data, plain(data)); await sync.poll(); await settle(); };
  if (sync) { await sync.poll(); await settle(); }
  screen.open('seasons');
  const focus = f => main.querySelector('[data-focus="' + f + '"]');
  // Enter on a button; a finger down on it and up again, after ms, with the browser's click
  const press = f => focus(f).fire('click', { detail: 0 });
  const tap = (f, ms = 40) => {
    const b = focus(f), e = { pointerId: 1, pointerType: 'touch', isPrimary: true, button: 0, currentTarget: b };
    kws.fire('pointerdown', e); b.fire('pointerdown', e); wait(ms);
    for (const g of win.pointerup || []) g(Object.assign({ type: 'pointerup' }, e));
    const now = focus(f) || b; for (const g of win.click || []) g({ type: 'click', detail: 1, target: now, preventDefault() {}, stopPropagation() {} });
    now.fire('click', { detail: 1 }); wait(1);
  };
  const key = k => { const a = doc.activeElement; if (a) a.fire('keydown', { key: k }); for (const f of docL.keydown || []) f({ type: 'keydown', key: k }); };
  // the name typed into the field at its cursor, key by key
  const type = text => { for (const c of text) { const i = focus('dates|name'); key(c); const v = i.value, s = i.selectionStart ?? v.length; i.value = v.slice(0, s) + c + v.slice(s); i.setSelectionRange(s + c.length, s + c.length); i.fire('input', {}); } };
  const rows = cls => main.querySelectorAll('.kws-date').filter(r => !cls || r.classes.includes(cls)).map(r => r.querySelector('.dname').textContent);
  const lines = () => main.querySelectorAll('p').map(p => p.textContent);
  return { KW, store, srv, screen, kws, main, rail, scope: ids['kws-scope'], foot: ids['kws-foot'], focus, press, tap, key, type, wait, news, settle, rows, lines, active: () => (doc.activeElement ? doc.activeElement.dataset.focus : null) };
}
const step = m => ['day', 'month', 'year'].map(k => m.focus('m|date.' + k)).filter(Boolean).map(b => b.parent.children[1].textContent);

/* ---- The household's dates ------------------------------------------------------------------------- */

test('a date typed for today is one write of the dates, and its row says the name, the day and what it can do', async () => {
  const m = await mounted();
  assert.ok(m.lines().includes('No dates yet.'));
  assert.ok(m.lines().some(t => /Anyone who can open this display can see them\./.test(t)));
  m.press('dates|add');
  assert.equal(m.active(), 'dates|name', 'the keyboard starts in the field');
  assert.deepEqual(step(m), ['18', 'December'], 'a new date starts on today');
  m.type('Ada\'s birthday');
  m.press('dates|save'); await m.settle();
  assert.deepEqual(m.srv.puts, [{ v: 1, dates: { list: [{ name: 'Ada\'s birthday', day: '12-18' }] } }]);
  assert.deepEqual(m.rows('own'), ['Ada\'s birthday18 December']);
  assert.deepEqual(['dates|on.0', 'dates|edit.0', 'dates|remove.0'].map(f => m.focus(f).attrs['aria-label']), ['Ada\'s birthday, 18 December', 'Edit: Ada\'s birthday, 18 December', 'Remove: Ada\'s birthday, 18 December']);
  assert.equal(m.active(), 'dates|add', 'and goes back to where it came from');
});

test('a wall with no keyboard sets a date by taps alone: a ready name, the day and the month stepped, each round its end', async () => {
  const m = await mounted();
  m.tap('dates|add');
  assert.equal(m.active(), 'dates|head', 'a finger brings up no keyboard');
  // nothing is saved without a name, and the form says why
  m.tap('dates|save');
  assert.ok(m.lines().includes('Give it a name first: type one, or tap one of the three.'));
  assert.deepEqual(['Birthday', 'Wedding anniversary', 'Moving-in day'].map(n => !!m.focus('dates.ready=' + n)), [true, true, true]);
  m.tap('dates.ready=Wedding anniversary');
  assert.equal(m.focus('dates|name').value, 'Wedding anniversary');
  // December goes round to January and on to February, whose 29th it offers; the 18th steps back by a hold
  m.tap('p|date.month'); m.tap('p|date.month');
  assert.deepEqual(step(m), ['18', 'February']);
  m.tap('p|date.day', 5000);
  const held = +step(m)[0];
  assert.ok(held >= 1 && held <= 29, 'a held step stays in the month: ' + held);
  for (let i = +step(m)[0]; i !== 29; i = i === 1 ? 29 : i - 1) m.tap('m|date.day');
  assert.deepEqual(step(m), ['29', 'February']);
  assert.ok(m.lines().some(t => t.startsWith('Every year on 29 February, or the 28th in other years.')));
  m.tap('p|date.day'); assert.deepEqual(step(m), ['1', 'February']);
  m.tap('m|date.day'); m.tap('p|date.month'); m.tap('m|date.month');
  assert.deepEqual(step(m), ['29', 'February'], 'a longer month between them leaves the day');
  assert.deepEqual(m.srv.puts, [], 'nothing is written until SAVE');
  m.tap('dates|save'); await m.settle();
  assert.deepEqual(m.srv.data.dates, { list: [{ name: 'Wedding anniversary', day: '02-29' }] });
});

test('a date is switched off and on, edited and removed with UNDO, each one write of the whole list, the day of first watch kept', async () => {
  const m = await mounted({ dates: { list: [ADA, MOVE], since: '2026-09-14' } });
  assert.deepEqual(m.rows('own'), ['Ada\'s birthday14 May', 'Moving-in day2 September', '14 September 2026' + m.KW.settings.screen.dateLines.since]);
  m.press('dates|on.1'); await m.settle();
  assert.deepEqual(m.srv.puts.pop(), { v: 1, dates: { list: [ADA, { name: 'Moving-in day', day: '09-02' }], since: '2026-09-14' } });
  m.press('dates|on.1'); await m.settle();
  assert.deepEqual(m.srv.data.dates.list, [ADA, MOVE]);
  // an edit keeps its place in the list and its switch
  m.press('dates|edit.1');
  assert.deepEqual([m.focus('dates|name').value, step(m)], ['Moving-in day', ['2', 'September']]);
  m.press('p|date.day'); m.press('dates|save'); await m.settle();
  assert.deepEqual(m.srv.data.dates.list, [ADA, { name: 'Moving-in day', day: '09-03', on: false }]);
  assert.equal(m.active(), 'dates|edit.1');
  m.press('dates|remove.0'); await m.settle();
  assert.deepEqual(m.srv.data.dates.list, [{ name: 'Moving-in day', day: '09-03', on: false }]);
  assert.deepEqual([m.main.querySelector('.kws-undoline').textContent, m.active()], ['Ada\'s birthday is removed.UNDO', 'undo|dates|list']);
  m.press('undo|dates|list'); await m.settle();
  assert.deepEqual(m.srv.data.dates.list, [ADA, { name: 'Moving-in day', day: '09-03', on: false }]);
  assert.equal(m.active(), 'dates|add');
});

test('at sixteen dates there is no more to add; two on one day say which shows; a name is text, never markup', async () => {
  const list = Array.from({ length: 16 }, (_, i) => ({ name: 'Day ' + (i + 1), day: '01-' + String(i + 1).padStart(2, '0') }));
  list[1] = { name: '<b>Ben</b>', day: '01-01' };
  const m = await mounted({ dates: { list } });
  assert.equal(m.focus('dates|add'), null);
  assert.ok(m.lines().includes('16 dates is the most. Remove one to add another.'));
  assert.equal(m.rows('own')[1], '<b>Ben</b>1 January. Day 1 shows that day.');
  m.press('dates|remove.0'); await m.settle();
  assert.ok(m.focus('dates|add'));
  assert.equal(m.rows('own')[0], '<b>Ben</b>1 January');
});

test('the name: cut at 24 characters as they are counted, spaces tidied, and Enter goes on to the day, saving nothing', async () => {
  const m = await mounted();
  m.press('dates|add'); m.type('\u{1F382}'.repeat(19) + ' a  b ');
  assert.equal(Array.from(m.focus('dates|name').value).length, 24);
  m.key('Enter');
  assert.equal(m.active(), 'm|date.day');
  m.press('dates|save'); await m.settle();
  assert.deepEqual(m.srv.puts.length, 1);
  assert.equal(m.srv.data.dates.list[0].name, '\u{1F382}'.repeat(19) + ' a b');
});

test('news from another display leaves a name being written alone, field, cursor and all, and shows once it is written', async () => {
  const m = await mounted({ dates: { list: [ADA] } });
  m.press('dates|add'); m.type('Grandad');
  const field = m.focus('dates|name');
  field.setSelectionRange(3, 3);
  await m.news({ display: { clock: 12 }, dates: { list: [ADA, MOVE] } });
  m.wait(5000);
  assert.ok(m.focus('dates|name') === field, 'the same field');
  assert.deepEqual([field.value, field.selectionStart, m.active()], ['Grandad', 3, 'dates|name']);
  // with the keyboard on a step the page is built again at once, and the form is as it was
  m.press('p|date.day'); m.focus('p|date.day').focus();
  await m.news({ display: { clock: 24 } });
  m.wait(1000);
  assert.ok(m.focus('dates|name') !== field);
  assert.deepEqual([m.focus('dates|name').value, step(m), m.active()], ['Grandad', ['19', 'December'], 'p|date.day']);
  // and what the other display added is still there beside what is saved here
  m.press('dates|save'); await m.settle();
  assert.deepEqual(m.srv.data.dates.list, [ADA, MOVE, { name: 'Grandad', day: '12-19' }]);
});

test('a date edited here and removed on another display meanwhile is saved as a new one', async () => {
  const m = await mounted({ dates: { list: [ADA, MOVE] } });
  m.press('dates|edit.0'); m.press('p|date.day');
  await m.news({ dates: { list: [MOVE] } });
  m.wait(1000); m.press('dates|save'); await m.settle();
  assert.deepEqual(m.srv.data.dates.list, [MOVE, { name: 'Ada\'s birthday', day: '05-15' }]);
});

test('Escape cancels the form and then closes the screen; each key typed starts the idle minute again; leaving by the rail drops the form', async () => {
  const m = await mounted({ dates: { list: [ADA] } });
  m.press('dates|edit.0'); m.type('!');
  m.key('Escape');
  assert.deepEqual([m.screen.isOpen(), m.active(), m.rows('own')[0]], [true, 'dates|edit.0', 'Ada\'s birthday14 May']);
  m.press('dates|add');
  for (let i = 0; i < 4; i++) { m.wait(40000); m.type('a'); }
  assert.equal(m.screen.isOpen(), true, '160 seconds of typing');
  m.rail.children.find(b => b.dataset.page === 'display').fire('click', { detail: 1 });
  m.rail.children.find(b => b.dataset.page === 'seasons').fire('click', { detail: 1 });
  assert.equal(m.focus('dates|name'), null);
  m.key('Escape');
  assert.equal(m.screen.isOpen(), false);
  assert.deepEqual(m.srv.puts, []);
});

test('a server from before the dates refuses them in the usual line and the list is as it was; with no server there is no form', async () => {
  const m = await mounted({}, { refuse: 'dates: unknown table' });
  m.press('dates|add'); m.type('Ada'); m.press('dates|save'); await m.settle(); m.wait(1000);
  assert.equal(m.scope.textContent, 'Not saved: dates: unknown table');
  assert.deepEqual(m.rows('own'), []);
  const n = await mounted({}, { local: true });
  assert.deepEqual([n.focus('dates|add'), n.focus('dates|since')], [null, null]);
  assert.ok(n.lines().some(t => /This page has no server, so none can be set here\./.test(t)));
  assert.equal(n.rows().length, 11, 'the switches are there all the same');
});

/* ---- On watch since -------------------------------------------------------------------------------- */

test('the day the knight first went on watch: stepped from today, never later, and back to the collector\'s own with UNDO', async () => {
  const m = await mounted({ dates: { list: [ADA] } });
  m.press('dates|since');
  assert.deepEqual(step(m), ['18', 'December', '2026']);
  assert.equal(m.focus('p|date.year').disabled, true);
  m.press('p|date.day');
  assert.deepEqual(step(m), ['18', 'December', '2026'], 'not after today');
  m.press('m|date.year'); m.press('m|date.month');
  assert.ok(m.lines().includes('The first anniversary is on 18 November 2026.'));
  m.press('dates|save'); await m.settle();
  assert.deepEqual(m.srv.data.dates, { list: [ADA], since: '2025-11-18' });
  assert.match(m.rows('own')[1], /^18 November 2025/);
  m.press('dates|own'); await m.settle();
  assert.deepEqual(m.srv.data.dates, { list: [ADA] });
  m.press('undo|dates|since'); await m.settle();
  assert.deepEqual(m.srv.data.dates, { list: [ADA], since: '2025-11-18' });
});

/* ---- The switches ------------------------------------------------------------------------------------ */

test('a switch for each season and holiday under the schema\'s label, in the order of the year, dimmed and still working while the seasons are off', async () => {
  const want = SCHEMA.tables.find(t => t.table === 'display').settings.filter(s => s.key.startsWith('season_'));
  assert.deepEqual(SET.SEASON_IDS, want.map(s => s.key.slice(7)));
  assert.deepEqual([...SET.SEASON_IDS].sort(), [...require('../../web/js/pack.js').SEASONS].sort());
  const m = await mounted(), S = m.KW.settings.screen;
  assert.deepEqual(SET.SEASON_IDS.map(S.seasonLabel), want.map(s => s.gui.wall.label));
  assert.deepEqual(m.rows(), SET.SEASON_IDS.map(id => S.seasonLabel(id) + S.seasonLines.about(id)));
  const on = () => SET.SEASON_IDS.filter(id => m.focus('season|' + id).attrs['aria-checked'] === 'true');
  assert.deepEqual(on(), SET.SEASON_IDS.filter(id => id !== 'pride'));
  m.press('season|pride'); m.press('seasons=false'); await m.settle();
  assert.deepEqual(m.srv.data.display, { season_pride: true, seasons: false });
  assert.ok(m.lines().includes('The seasons are off. Each choice here waits for them.'));
  assert.equal(m.main.querySelectorAll('.kws-date').filter(r => r.classes.includes('dim')).length, 11);
  m.press('season|halloween'); await m.settle();
  assert.deepEqual(m.srv.data.display, { season_pride: true, seasons: false, season_halloween: false });
  // the page's reset clears its own keys alone, and the Display page's leaves the switches of this one
  m.store.choose('display', 'clock', 12); await m.settle();
  m.press('reset|display|seasons'); await m.settle();
  assert.deepEqual(m.srv.data.display, { clock: 12 });
  m.press('season|halloween');
  m.screen.open('display'); m.press('reset|display|display'); await m.settle();
  assert.deepEqual(m.srv.data.display, { season_halloween: false });
  assert.equal(S.seasonsWords(SET.BUILT_IN.display), 'the seasons on, with Pride Month off');
});

/* ---- The words --------------------------------------------------------------------------------------- */

test('the words for all eleven: what each puts up, until its last day, today for a season of one day, and a household\'s date by its own name', async () => {
  const L = (await mounted()).KW.settings.screen.seasonLines, span = { from: '2026-10-24', to: '2026-10-31' }, day = { from: '2027-03-14', to: '2027-03-14' };
  const here = { valentine: 'Valentine\'s Day: hearts and roses', stpatrick: 'St Patrick\'s Day: shamrocks and bunting', blossom: 'the blossom: blossom and flowers', pride: 'Pride Month: rainbow banners and bunting',
    solstice: 'midsummer: a straw sun and flowers', harvest: 'the harvest: wheat, apples and a corn dolly', halloween: 'Halloween: pumpkins, a ghost and bats', bonfire: 'Bonfire Night: a Catherine wheel and a brazier',
    midwinter: 'Midwinter: holly and candles', anniversary: 'the anniversary of the watch: a raspberry pie and bunting', household: 'the household\'s day: bunting and a cake' };
  assert.deepEqual(Object.keys(here), SET.SEASON_IDS);
  for (const season of SET.SEASON_IDS) {
    assert.equal(L.here({ season, ...span }), 'Here for ' + here[season] + ' until 31 October');
    assert.equal(L.here({ season, ...day }), 'Here for ' + here[season] + ', today');
  }
  const ada = { season: 'household', name: 'ada\'s birthday', ...day };
  assert.deepEqual([L.here(ada), L.tap(ada, true), L.status(ada)], ['Here for ada\'s birthday: bunting and a cake, today', 'Here for ada\'s birthday today. Put something of yours here and it takes its place.', 'ada\'s birthday, 14 March.']);
  assert.deepEqual([L.status({ season: 'anniversary', ...day }), L.status({ season: 'halloween', ...span })], ['The anniversary of the watch, 14 March.', 'Halloween, from 24 October to 31 October.']);
  // a name belongs to a date of the household's alone
  assert.equal(L.status({ season: 'halloween', name: 'Ada', ...span }), 'Halloween, from 24 October to 31 October.');
});

test('a household\'s date laid by the world is named on the Decorate and Status pages', async () => {
  const m = await mounted(), W = m.KW.world;
  assert.equal(W.useSeason('household', '2026-12-18', '2026-12-18', 'Ada\'s birthday'), true);
  W.useKeep('medieval', null, false, null);
  assert.deepEqual(plain(W.keep.lent), { season: 'household', from: '2026-12-18', to: '2026-12-18', name: 'Ada\'s birthday', placed: { camp: { season1: 'kw.medieval/season.wreath' } } });
  m.screen.open('decorate');
  for (let i = 0; i < 7 && !/THE CAMP/.test(m.main.querySelector('.kdc-name').textContent); i++) m.press('dc|after');
  assert.equal(m.main.querySelector('.kdc-note').children[0].textContent, 'Here for Ada\'s birthday: bunting and a cake, today');
  m.screen.open('status');
  assert.equal(m.main.querySelectorAll('dl').find(d => d.children[0].textContent === 'Season').children[1].textContent, 'Ada\'s birthday, 18 December.');
  // another name is another season, and no other season keeps one
  assert.equal(W.useSeason('household', '2026-12-18', '2026-12-18', 'Ben\'s birthday'), true);
  W.useSeason('halloween', '2026-10-24', '2026-10-31', 'Ada');
  W.useKeep('medieval', null, false, null);
  assert.equal('name' in W.keep.lent, false);
});
