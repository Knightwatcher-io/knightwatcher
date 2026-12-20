// Tests for the demo's devices, web/js/demo.js: the default set, the review bar's Devices panel (add
// by each kind a household can configure, name, remove, up and down, the page's limits of places, the set kept in this browser's
// storage and restored, Reset), device_down's words and the adverts' short count held to the
// collector's, the conditions up as the engine is told them, the Pi added for pi_silent, the address's dv= hook and the demo loop taking the set's
// place, nothing sent anywhere, nothing done once the demo has stopped for live mode, and the seasons
// the demo has on at a date. Run with:
// node --test 'tests/web/**/*.test.js'
//
// demo.js runs in a sandbox with the real KW.state, a small stand-in for the document (elements
// that keep their children, attributes, listeners and focus) and stand-ins for the engine, the
// words and the settings. Every name here is invented.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { execFileSync } = require('node:child_process');

const ROOT = path.join(__dirname, '../..');
const WEB = path.join(ROOT, 'web');
const STATE = fs.readFileSync(path.join(WEB, 'js/state.js'), 'utf8');
const DEMO = fs.readFileSync(path.join(WEB, 'js/demo.js'), 'utf8');
const KEY = 'knightwatcher.demo-devices';
const plain = v => JSON.parse(JSON.stringify(v));

/* ---- A small document -------------------------------------------------------------------------- */
class El {
  constructor(doc, tag) {
    Object.assign(this, { doc, tagName: tag.toUpperCase(), children: [], parent: null, dataset: {}, attrs: {}, listeners: {},
      className: '', id: '', value: '', disabled: false, title: '', own: '', style: {} });
  }
  set textContent(v) { for (const c of this.children) c.parent = null; this.children = []; this.own = String(v); }
  get textContent() { return this.own + this.children.map(c => c.textContent).join(''); }
  get lastChild() { return this.children[this.children.length - 1] || null; }
  get classList() { const el = this; return { toggle(c, on) { const s = new Set(el.className.split(' ').filter(Boolean)); if (on) s.add(c); else s.delete(c); el.className = [...s].join(' '); } }; }
  appendChild(c) { if (c.parent) c.parent.children.splice(c.parent.children.indexOf(c), 1); c.parent = this; this.children.push(c); return c; }
  insertBefore(c, ref) { this.appendChild(c); if (ref) { this.children.pop(); this.children.splice(this.children.indexOf(ref), 0, c); } return c; }
  setAttribute(k, v) { this.attrs[k] = String(v); }
  getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; }
  addEventListener(t, f) { (this.listeners[t] = this.listeners[t] || []).push(f); }
  fire(t) { for (const f of this.listeners[t] || []) f({ type: t, target: this, stopPropagation() {} }); }
  click() { if (!this.disabled) this.fire('click'); }
  focus() { this.doc.activeElement = this; }
  contains(e) { for (; e; e = e.parent) if (e === this) return true; return false; }
  all() { return this.children.flatMap(c => [c, ...c.all()]); }
  querySelectorAll(sel) {
    const key = /^\[data-key="([^"]*)"\]$/.exec(sel);
    if (key) return this.all().filter(e => e.dataset.key === key[1]);
    if (/^#conds button\[data-id\]$/.test(sel)) return this.doc.byId.conds.children.filter(e => e.dataset.id);
    if (/^[a-z]+$/.test(sel)) return this.all().filter(e => e.tagName === sel.toUpperCase());
    return [];
  }
  querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
}
function makeDocument() {
  const doc = { activeElement: null, byId: {} };
  const make = (tag, id) => { const e = new El(doc, tag); if (id) { e.id = id; doc.byId[id] = e; } return e; };
  const root = make('html'), body = root.appendChild(make('body')), rv = body.appendChild(make('div', 'rv'));
  for (const id of ['conds', 'evs']) rv.appendChild(make('div', id));
  for (const id of ['demo', 'full', 'hide']) rv.appendChild(make('button', id));
  rv.appendChild(make('details'));
  body.appendChild(make('div', 'surface'));
  Object.assign(doc, { body, documentElement: root, createElement: tag => make(tag), getElementById: id => doc.byId[id] || null,
    querySelectorAll: sel => root.querySelectorAll(sel), querySelector: sel => root.querySelector(sel) });
  return doc;
}

/* A storage like the browser's, over a Map, or one that refuses every call. */
function memoryStorage(seed) {
  const m = new Map(Object.entries(seed || {}));
  return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k), map: m };
}
const refusing = { getItem() { throw new Error('refused'); }, setItem() { throw new Error('refused'); }, removeItem() { throw new Error('refused'); } };

/* Starts the demo in a sandbox. o: { hash: the address's demo settings, dv: the dv= hook's text,
   readings: the readings' hooks as KW.state.readingsHooks reads them, review: whether a tap may
   bring the review bar back (true without it), visitors: the website's copy, storage }. Returns the
   sandbox's parts and what was sent. */
function start(o = {}) {
  const doc = makeDocument(), sent = [], shown = [], hashes = [];
  const storage = o.storage || memoryStorage(o.seed);
  const engine = { input: null, addFly() {}, startSwat() {}, fireEvent() {}, restartTurns() {} };
  const ctx = {
    console, document: doc, navigator: { sendBeacon: u => { sent.push('beacon ' + u); return true; } },
    history: { replaceState: (s, t, url) => hashes.push(url) }, performance: { now: () => 0 }, Math, JSON, Set, Map, Object, Array, String, Number,
    setInterval: () => 1, clearInterval() {}, setTimeout: () => 1,
    fetch: u => { sent.push('fetch ' + u); return new Promise(() => {}); },
    XMLHttpRequest: function () { sent.push('xhr'); this.open = () => {}; this.send = () => {}; },
    WebSocket: function (u) { sent.push('socket ' + u); },
    EventSource: function (u) { sent.push('events ' + u); }
  };
  ctx.window = ctx;
  // the window's own listeners, and its address's hash, which hashTo changes as a browser does
  const listeners = {};
  ctx.addEventListener = (t, f) => (listeners[t] = listeners[t] || []).push(f);
  ctx.location = { hash: '' };
  Object.defineProperty(ctx, 'localStorage', { get: () => storage });
  vm.createContext(ctx);
  vm.runInContext(STATE, ctx, { filename: 'state.js' });
  const KW = ctx.KW;
  KW.opts = Object.assign({ on: '', is: 'auto', h: 'auto', hs: 'm', bar: '1', demo: '0' }, o.hash || {});
  KW.OPTS = {};
  KW.hooks = { hv: () => undefined, frozen: true, t: 0, dv: o.dv == null ? null : KW.state.listFromHook(o.dv), fixed: new Set(),
    review: o.review !== false, visitors: !!o.visitors, readings: o.readings || { temp: null, rain: null, texts: null, rg: null } };
  KW.engine = engine;
  // the sky's clock as main.js keeps it: tod= on the day of o.clock, noon on 3 December 2026 unless given
  const base = o.clock || new Date(2026, 11, 3, 12).getTime();
  KW.ui = { extras: () => ({}), show: t => shown.push(t), quietText() {}, pageDay: () => { const tod = KW.demo.sky().tod; return tod ? KW.state.todOf(tod, base) : base; } };
  // the readout's rain in words like the page's (KW.world.rainWords): a spell over now by its kind
  // with its end, rain likely, or the next spell, from the part KW.state.calmParts gives
  const caps = k => k.replace(/^now_/, '').replace(/_/g, ' ').toUpperCase();
  KW.world = { join: () => 'ALL QUIET', QUIET_MAX: 52, quietLine: (p, t) => t, caption: (t, p, x) => x,
    rainWords: p => (!p ? '' : p.until ? caps(p.k) + ' UNTIL ' + p.until : p.at ? caps(p.k) + ' ' + p.at : caps(p.k)) };
  vm.runInContext(DEMO, ctx, { filename: 'demo.js' });
  const D = KW.demo;
  D.start();
  const $ = sel => doc.querySelector(sel);
  const key = k => $('[data-key="' + k + '"]');
  return {
    KW, D, doc, storage, sent, engine, $, key, hashes,
    placed: () => Array.from(engine.input.devices, d => d.place + ':' + d.kind + (d.ok ? '' : '!')),
    words: () => { const t = shown[shown.length - 1]; return [t.hl, t.sub]; },
    // the readout's temperature and rain, and the quiet line's parts, as last shown: the rain as
    // main.js's readOf works it out from the weather shown, at the sky's clock on the 24-hour clock
    readings: () => {
      const t = shown[shown.length - 1], now = KW.ui.pageDay();
      const rain = t.weather ? KW.world.rainWords(KW.state.calmParts({ weather: t.weather(now), parts: null }, now, false).rain) : '';
      return [t.temp, rain, t.quiet.parts.map(p => p.k).join(' ')];
    },
    devs: () => doc.documentElement.all().find(e => e.id === 'devs'),
    stored: () => (storage.map && storage.map.has(KEY) ? JSON.parse(storage.map.get(KEY)) : null),
    names: () => Array.from(D.devices(), d => d.kind + ':' + d.name + (d.state === 'down' ? '!' : '')),
    cond: id => doc.byId.conds.children.find(b => b.dataset.id === id),
    clear: () => doc.byId.conds.children.find(b => b.textContent === 'Clear'),
    note: () => doc.documentElement.all().find(e => e.id === 'devs').lastChild.textContent,
    type(i, text) { const input = key('name:' + i); input.value = text; input.fire('input'); return input; },
    hashTo(h) { ctx.location.hash = h; for (const f of listeners.hashchange || []) f(); },
    // the head of a row shown alone: its title and its DONE button
    title: () => doc.documentElement.all().find(e => e.id === 'rowhead').children[0].textContent,
    done: () => doc.documentElement.all().find(e => e.id === 'rowhead').querySelector('button'),
    // which of the review bar's rows show, by their ids
    rows: () => doc.byId.rv.children.filter(c => c.style.display !== 'none').map(c => c.id || c.tagName.toLowerCase())
  };
}

// ---- The default set ---------------------------------------------------------------------------

test('the panel offers every kind a household can configure, each of which the page draws, and nothing else', () => {
  // the page's own drawings of the kinds, from props.js in a sandbox of the drawing scripts
  const ctx = new Proxy({}, { get: () => () => {}, set: () => true });
  const box = vm.createContext({ window: {}, document: { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) }, console });
  for (const f of ['js/draw.js', 'js/sprites.js', 'js/effects.js', 'js/props.js']) {
    if (box.window.KW) box.KW = box.window.KW;
    vm.runInContext(fs.readFileSync(path.join(WEB, f), 'utf8'), box, { filename: f });
  }
  // the kinds config.toml takes for a [[device]], from the settings' schema
  const schema = JSON.parse(fs.readFileSync(path.join(ROOT, 'collector/settings-schema.json'), 'utf8'));
  const configured = schema.tables.find(t => t.table === 'device').settings.find(x => x.key === 'kind').values;
  const s = start();
  assert.deepEqual(Object.keys(s.D.KINDS).sort(), configured.slice().sort());
  for (const k of Object.keys(s.D.KINDS)) assert.ok(Object.prototype.hasOwnProperty.call(box.window.KW.props.KINDS, k), k);
  assert.deepEqual(Object.keys(s.D.KINDS), ['machine', 'camera', 'vm', 'pi']);
  assert.deepEqual(Object.values(s.D.KINDS).map(k => k.name), ['NAS', 'Cam', 'VM', 'Pi']);
  // one add button for each, in that order, and none for the chest of a kind no configuration gives
  assert.deepEqual(s.devs().querySelectorAll('button').filter(b => /^add:/.test(b.dataset.key)).map(b => b.textContent), ['Machine', 'Camera', 'VM', 'Pi']);
  assert.ok(!/\bbox:|'Other'|Router/.test(DEMO), 'demo.js offers no other kind');
});

test('the demo starts with a NAS and a camera, the Pi absent, in two places', () => {
  const s = start();
  assert.deepEqual(plain(s.D.DEFAULT_SET), [{ kind: 'machine', name: 'NAS' }, { kind: 'camera', name: 'Cam' }]);
  assert.deepEqual(s.names(), ['machine:NAS', 'camera:Cam']);
  assert.deepEqual(s.placed(), ['g1:machine', 'h1:camera']);
  assert.deepEqual(s.words(), ['', '']);
  // nothing is stored until the visitor changes something
  assert.equal(s.stored(), null);
  // the panel: a chip for each, with its kind, its name and Down not pressed
  const chips = s.devs().children.filter(e => e.className.startsWith('dev'));
  assert.deepEqual(chips.map(c => [c.children[0].textContent, c.children[1].value, c.children[2].getAttribute('aria-pressed')]),
    [['Machine', 'NAS', 'false'], ['Camera', 'Cam', 'false']]);
});

test('device_down from the address names the NAS, which shows down, and the knight looks to it', () => {
  const s = start({ hash: { on: 'device' } });
  assert.deepEqual(s.words(), ['NAS DOWN', 'no answer for 6 min']);
  assert.deepEqual(s.placed(), ['g1:machine!', 'h1:camera']);
  assert.equal(s.engine.input.w.place, 'g1');
  // shown down for this page alone: nothing stored
  assert.equal(s.stored(), null);
});

test('the demo tells the engine every condition that is up, the winning one first', () => {
  const s = start({ hash: { on: 'disk,attack,ssh' } });
  assert.equal(s.engine.input.w.id, 'attack');
  assert.deepEqual(plain(s.engine.input.acting), ['attack', 'disk_full', 'ssh_session']);
  s.clear().click();
  assert.deepEqual(plain(s.engine.input.acting), []);
});

test('pi_silent puts the Pi in the pie\'s place, down, and moves nothing else', () => {
  const s = start({ hash: { on: 'pi' } });
  assert.deepEqual(s.placed(), ['pie:pi!', 'g1:machine', 'h1:camera']);
  assert.deepEqual(s.words(), ['PI SILENT', 'no heartbeat from the Raspberry Pi for 22 min']);
  // the silent Pi raises pi_silent alone, not device_down
  assert.equal(s.KW.opts.on, 'pi_silent');
  // with a Pi of the set's own, that Pi is the silent one, and no second is put in
  s.key('add:pi').click();
  assert.deepEqual(s.placed(), ['g1:machine', 'h1:camera', 'pie:pi!']);
  s.cond('pi_silent').click();
  assert.deepEqual(s.placed(), ['g1:machine', 'h1:camera', 'pie:pi']);
});

// ---- The panel ------------------------------------------------------------------------------------

test('a device is added by kind, named after its kind, placed at once and kept', () => {
  const s = start();
  s.key('add:camera').click();
  s.key('add:camera').click();
  s.key('add:vm').click();
  s.key('add:vm').click();
  assert.deepEqual(s.names(), ['machine:NAS', 'camera:Cam', 'camera:Cam 2', 'camera:Cam 3', 'vm:VM', 'vm:VM 2']);
  assert.deepEqual(s.placed(), ['g1:machine', 'h1:camera', 'h2:camera', 'h3:camera', 'g2:vm', 'g3:vm']);
  assert.deepEqual(plain(s.stored()), { v: 1, list: [
    { kind: 'machine', name: 'NAS', state: 'up' }, { kind: 'camera', name: 'Cam', state: 'up' },
    { kind: 'camera', name: 'Cam 2', state: 'up' }, { kind: 'camera', name: 'Cam 3', state: 'up' }, { kind: 'vm', name: 'VM', state: 'up' }, { kind: 'vm', name: 'VM 2', state: 'up' }] });
  // the focus stays on the add button while it is enabled, and goes to the new name when it is not
  assert.equal(s.doc.activeElement.dataset.key, 'name:5');
});

test('a name is typed in place, cleaned, and kept to the room its kind\'s word leaves in the headline', () => {
  const s = start();
  // the room: 16 characters less the word and a space; the pie's SILENT leaves 9
  assert.deepEqual(['machine', 'camera', 'vm', 'box', 'pi'].map(s.D.nameMax), [11, 11, 11, 11, 9]);
  // a kind the panel does not offer, from the address's dv=, is named as a device
  assert.deepEqual(plain(s.D.named([{ kind: 'box' }, { kind: 'x' }])).map(e => e.name), ['Device', 'Device 2']);
  assert.equal(s.key('name:0').maxLength, 11);
  const input = s.type(0, '  Store\u0007room \n NAS  ');
  assert.equal(s.D.devices()[0].name, 'Store room');
  // the panel is not built again under the caret
  assert.equal(s.key('name:0'), input);
  assert.equal(s.key('remove:0').getAttribute('aria-label'), 'Remove Store room');
  s.type(0, 'A very long name indeed');
  assert.equal(s.D.devices()[0].name, 'A very long');
  // an empty name is the kind's own, shown again when the field is left
  s.type(0, '   ');
  assert.equal(s.D.devices()[0].name, 'NAS');
  input.fire('change');
  assert.equal(input.value, 'NAS');
  s.type(0, 'NAS 2');
  assert.equal(s.stored().list[0].name, 'NAS 2');
  // the headline follows the name while the device is down
  s.key('down:0').click();
  assert.deepEqual(s.words(), ['NAS 2 DOWN', 'no answer for 6 min']);
  s.type(0, 'Archive');
  assert.deepEqual(s.words(), ['ARCHIVE DOWN', 'no answer for 6 min']);
});

test('a device is removed, and the focus goes to the next control left', () => {
  const s = start();
  s.key('add:vm').click();
  s.key('remove:1').click();
  assert.deepEqual(s.names(), ['machine:NAS', 'vm:VM']);
  assert.deepEqual(s.placed(), ['g1:machine', 'g2:vm']);
  assert.equal(s.doc.activeElement.dataset.key, 'remove:1');
  s.key('remove:1').click();
  assert.equal(s.doc.activeElement.dataset.key, 'remove:0');
  s.key('remove:0').click();
  assert.deepEqual(s.names(), []);
  assert.deepEqual(s.placed(), []);
  assert.equal(s.doc.activeElement.dataset.key, 'add:machine');
  assert.deepEqual(plain(s.stored()), { v: 1, list: [] });
  assert.equal(s.note(), 'No devices: add one to see it in the scene.');
});

test('a device set down raises device_down with the collector\'s words, and up again clears it', () => {
  const s = start();
  s.key('add:vm').click();
  s.key('down:1').click();
  assert.deepEqual(s.names(), ['machine:NAS', 'camera:Cam!', 'vm:VM']);
  assert.equal(s.KW.opts.on, 'device_down');
  assert.equal(s.cond('device_down').getAttribute('aria-pressed'), 'true');
  assert.deepEqual(s.words(), ['CAM DARK', 'no answer for 6 min']);
  assert.equal(s.engine.input.w.place, 'h1');
  assert.equal(s.key('down:1').getAttribute('aria-pressed'), 'true');
  assert.equal(s.doc.activeElement.dataset.key, 'down:1');
  s.key('down:2').click();
  assert.deepEqual(s.words(), ['2 DOWN', 'Cam, VM']);
  assert.deepEqual(s.placed(), ['g1:machine', 'h1:camera!', 'g2:vm!']);
  s.key('down:1').click();
  assert.deepEqual(s.words(), ['VM DOWN', 'no answer for 6 min']);
  s.key('down:2').click();
  assert.equal(s.KW.opts.on, '');
  assert.deepEqual(s.words(), ['', '']);
  assert.deepEqual(s.stored().list.map(d => d.state), ['up', 'up', 'up']);
});

test('the conditions\' Device down and Clear follow the set', () => {
  const s = start();
  // on with nothing down: the first device goes down
  s.cond('device_down').click();
  assert.deepEqual(s.names(), ['machine:NAS!', 'camera:Cam']);
  assert.deepEqual(s.words(), ['NAS DOWN', 'no answer for 6 min']);
  // off: every device up
  s.key('down:1').click();
  s.cond('device_down').click();
  assert.deepEqual(s.names(), ['machine:NAS', 'camera:Cam']);
  assert.equal(s.KW.opts.on, '');
  // Clear sets every device up with the conditions
  s.key('down:0').click(); s.cond('cpu_hot').click();
  assert.equal(s.KW.opts.on, 'device_down,cpu_hot');
  s.clear().click();
  assert.deepEqual([s.KW.opts.on, s.names().join(' ')], ['', 'machine:NAS camera:Cam']);
  // with no device at all, Device down says what it needs
  for (let i = 0; i < 2; i++) s.key('remove:0').click();
  s.cond('device_down').click();
  assert.equal(s.KW.opts.on, '');
  assert.equal(s.note(), 'Device down needs a device: add one first.');
});

test('the page\'s limits: one Pi, three cameras high, three other devices on the ground, and the panel says when full', () => {
  const s = start();
  const enabled = () => ['machine', 'camera', 'vm', 'pi'].filter(k => !s.key('add:' + k).disabled);
  s.key('add:pi').click();
  assert.deepEqual(enabled(), ['machine', 'camera', 'vm']);
  assert.equal(s.note(), 'Full: the pie\'s place, which holds one Pi.');
  s.key('add:camera').click(); s.key('add:camera').click();
  assert.deepEqual(enabled(), ['machine', 'vm']);
  assert.equal(s.note(), 'Full: the pie\'s place, which holds one Pi and the three high places for cameras.');
  s.key('add:vm').click(); s.key('add:vm').click();
  assert.deepEqual(enabled(), []);
  assert.equal(s.note(), 'Every place is full: one Pi, three cameras and three other devices are all a scene can show.');
  assert.deepEqual(s.placed(), ['g1:machine', 'h1:camera', 'pie:pi', 'h2:camera', 'h3:camera', 'g2:vm', 'g3:vm']);
  // a disabled button does nothing, and the rule is the page's own (KW.state.arrange)
  s.key('add:vm').click();
  assert.equal(s.D.devices().length, 7);
  for (const kind of Object.keys(s.D.KINDS)) assert.equal(s.D.fits(s.D.devices(), kind), false);
  // a stored set beyond the limits keeps what has a place, and drops the rest, a kind the panel
  // does not offer among them (a set kept while it offered the router's chest)
  const list = ['pi', 'pi', 'camera', 'camera', 'camera', 'camera', 'machine', 'box', 'vm', 'machine', 'vm', 'toaster'].map((kind, i) => ({ kind, name: 'D' + i, state: 'up' }));
  assert.deepEqual(plain(s.D.readSet(JSON.stringify({ v: 1, list }))).map(d => d.name), ['D0', 'D2', 'D3', 'D4', 'D6', 'D8', 'D9']);
});

test('a stored set of nothing but kinds the panel does not offer gives the default set, and one emptied on purpose stays empty', () => {
  const s = start(), stored = list => start({ seed: { [KEY]: JSON.stringify({ v: 1, list }) } }).names();
  assert.equal(s.D.readSet(JSON.stringify({ v: 1, list: [{ kind: 'box', name: 'Router', state: 'up' }] })), null);
  assert.deepEqual(plain(s.D.readSet(JSON.stringify({ v: 1, list: [] }))), []);
  assert.deepEqual(stored([{ kind: 'box', name: 'Router', state: 'up' }]), ['machine:NAS', 'camera:Cam']);
  assert.deepEqual(stored([]), []);
});

test('the set is kept in this browser and restored when the demo starts again', () => {
  const first = start();
  first.key('add:vm').click();
  first.type(2, 'Build box');
  first.key('down:2').click();
  const again = start({ storage: first.storage });
  assert.deepEqual(again.names(), ['machine:NAS', 'camera:Cam', 'vm:Build box!']);
  // restored down, so device_down is up with it
  assert.deepEqual(again.words(), ['BUILD BOX DOWN', 'no answer for 6 min']);
  assert.equal(again.key('name:2').value, 'Build box');
});

test('a stored text the panel cannot read is ignored, and refused storage changes nothing but keeping', () => {
  for (const text of ['not json', '{"v":2,"list":[]}', '{"v":1}', '[]', 'null']) {
    assert.deepEqual(start({ seed: { [KEY]: text } }).names(), ['machine:NAS', 'camera:Cam'], text);
  }
  // entries the panel cannot read are dropped one by one
  const s = start({ seed: { [KEY]: JSON.stringify({ v: 1, list: [null, { kind: 'printer', name: 'P' }, { kind: 'camera', name: 7 },
    { kind: 'camera', name: '  Gate\tcam ', state: 'down' }, { kind: 'vm', name: '', state: 'sideways' }, { kind: 'pi', name: 'Pie of the kitchen' }] }) } });
  assert.deepEqual(s.names(), ['camera:Gate cam!', 'vm:VM', 'pi:Pie of th']);
  // refused storage: the default set, and every control still works
  const r = start({ storage: refusing });
  assert.deepEqual(r.names(), ['machine:NAS', 'camera:Cam']);
  r.key('add:pi').click(); r.key('down:2').click();
  assert.deepEqual(r.words(), ['PI SILENT', 'no answer for 6 min']);
  r.key('reset').click();
  assert.deepEqual(r.names(), ['machine:NAS', 'camera:Cam']);
});

test('Reset goes back to the default set and forgets the stored one', () => {
  const s = start();
  s.key('remove:0').click(); s.key('add:pi').click(); s.key('down:0').click();
  assert.notEqual(s.stored(), null);
  s.key('reset').click();
  assert.deepEqual(s.names(), ['machine:NAS', 'camera:Cam']);
  assert.equal(s.stored(), null);
  assert.equal(s.KW.opts.on, '');
  assert.deepEqual(s.placed(), ['g1:machine', 'h1:camera']);
  assert.equal(s.doc.activeElement.dataset.key, 'reset');
});

test('every change from the panel stops the demo loop, which draws the set every device up', () => {
  const s = start({ hash: { demo: '1' } });
  // the loop's steps without devices of their own draw the set, every device up
  s.D.tick(0);
  assert.deepEqual(s.placed(), ['g1:machine', 'h1:camera']);
  assert.equal(s.note(), 'The demo loop draws every device up; a change here stops it.');
  // its device_down step brings its own devices, the machine named NAS
  let t = 0; while (s.KW.opts.on !== 'device_down') { t += 60000; s.D.tick(t); }
  assert.deepEqual(s.words(), ['NAS DOWN', 'no answer for 6 min']);
  assert.deepEqual(s.placed(), ['pie:pi', 'h1:camera', 'h2:camera', 'g1:machine!', 'g2:vm', 'g3:machine']);
  // its pi_silent step draws the set with the Pi put in
  while (s.KW.opts.on !== 'pi_silent') { t += 60000; s.D.tick(t); }
  assert.deepEqual(s.placed(), ['pie:pi!', 'g1:machine', 'h1:camera']);
  s.key('down:0').click();
  assert.equal(s.KW.opts.demo, '0');
  assert.deepEqual(s.placed(), ['pie:pi!', 'g1:machine!', 'h1:camera']);
  assert.equal(s.KW.opts.on, 'pi_silent,device_down');
});

test('the address\'s dv= hook takes the set\'s place: its devices named by kind, the panel shown but disabled', () => {
  const s = start({ dv: 'pi,camera,camera,machine!,vm,x', hash: { on: 'device' } });
  assert.deepEqual(s.placed(), ['pie:pi', 'h1:camera', 'h2:camera', 'g1:machine!', 'g2:vm', 'g3:x']);
  assert.deepEqual(s.words(), ['NAS DOWN', 'no answer for 6 min']);
  assert.ok(s.devs().all().filter(e => e.dataset.key).every(e => e.disabled));
  assert.equal(s.note(), 'The address\'s dv= sets the devices; open the page without it to change them here.');
  // the set is untouched, and device_down stays as the address has it
  assert.deepEqual(s.names(), ['machine:NAS', 'camera:Cam']);
  assert.equal(s.KW.opts.on, 'device_down');
  // names by kind, numbered where the kind repeats, for the words of several down; a kind the
  // panel does not offer is a device
  assert.deepEqual(plain(s.D.named(s.KW.state.listFromHook('camera!,camera!,x!,machine-,machine!'))).map(e => e.name), ['Cam', 'Cam 2', 'Device', 'NAS', 'NAS 2']);
  assert.deepEqual(plain(s.D.downWords(s.D.named(s.KW.state.listFromHook('camera!,camera!,x!,machine-,machine!')))), { hl: '4 DOWN', sub: 'Cam, Cam 2, Device, NAS 2' });
});

// ---- Nothing sent, nothing in live mode -----------------------------------------------------------

test('the panel sends nothing anywhere, and demo.js names no way to', () => {
  const s = start({ hash: { on: 'pi,device' } });
  for (const k of ['add:camera', 'add:vm', 'add:pi', 'down:0', 'down:4', 'remove:1', 'reset']) s.key(k).click();
  s.type(0, 'Anything');
  s.cond('device_down').click(); s.clear().click();
  assert.deepEqual(s.sent, []);
  for (const word of ['fetch(', 'XMLHttpRequest', 'sendBeacon', 'WebSocket', 'EventSource', 'import(', 'postMessage']) assert.ok(!DEMO.includes(word), word);
});

test('once the demo has stopped for live mode, the panel changes nothing', () => {
  const s = start();
  s.key('add:camera').click();
  const before = JSON.stringify(s.stored()), input = s.engine.input;
  s.D.stop();
  for (const k of ['add:vm', 'down:0', 'remove:1', 'reset']) s.key(k).click();
  s.type(0, 'Live');
  s.cond('device_down').click();
  assert.equal(JSON.stringify(s.stored()), before);
  assert.equal(s.engine.input, input);
  assert.deepEqual(s.names(), ['machine:NAS', 'camera:Cam', 'camera:Cam 2']);
});

// ---- Held to the collector --------------------------------------------------------------------------

test('device_down\'s words are the collector\'s for the same devices', t => {
  let python;
  try { python = execFileSync('python3', ['--version'], { encoding: 'utf8' }); } catch (e) { python = null; }
  if (!python) { t.skip('python3 is not on the path'); return; }
  const s = start();
  const cases = [[['machine', 'NAS']], [['camera', 'Gate cam']], [['pi', 'Pi']], [['vm', 'Build box']], [['box', 'Router']],
    [['camera', 'Gatehouse camera']], [['pi', 'Pie of the kitchen']], [['machine', 'NAS'], ['camera', 'Gate cam']],
    [['camera', 'Back garden cam 0'], ['camera', 'Back garden cam 1'], ['camera', 'Back garden cam 2'], ['camera', 'Back garden cam 3'], ['camera', 'Back garden cam 4'], ['camera', 'Back garden cam 5']]];
  const script = 'import json, sys\nsys.path.insert(0, sys.argv[1])\nfrom collector import conditions as c, text\n' +
    'out = []\nfor down in json.loads(sys.argv[2]):\n' +
    '    if len(down) > 1: out.append([f"{len(down)} DOWN", c._names([n for k, n in down], text.DETAIL_MAX)])\n' +
    '    else:\n        k, n = down[0]\n        w = c.KIND_WORDS.get(k, c.OTHER_KIND_WORD)\n' +
    '        cut = len(n) > text.HEADLINE_MAX - len(w) - 1\n        out.append([c._named(n, w), f"{n}{text.SEP}no answer for 6 min" if cut else "no answer for 6 min"])\n' +
    'print(json.dumps(out, ensure_ascii=False))';
  const collector = JSON.parse(execFileSync('python3', ['-I', '-c', script, ROOT, JSON.stringify(cases)], { encoding: 'utf8' }));
  const page = cases.map(down => { const w = s.D.downWords(down.map(([kind, name]) => ({ kind, name, state: 'down', alert: true }))); return [w.hl, w.sub]; });
  assert.deepEqual(page, collector);
});

test('the adverts\' short count is the collector\'s, a figure rounding up to 100 in the next form', t => {
  let python;
  try { python = execFileSync('python3', ['--version'], { encoding: 'utf8' }); } catch (e) { python = null; }
  if (!python) { t.skip('python3 is not on the path'); return; }
  const s = start();
  const cases = [9999, 10000, 11349, 99949, 99950, 99999, 100000, 240512, 999999, 1000000, 1449999, 99949999, 99950000, 240000000];
  const script = 'import json, sys\nsys.path.insert(0, sys.argv[1])\nfrom collector import text\n' +
    'print(json.dumps([text.short_count(n) for n in json.loads(sys.argv[2])]))';
  const collector = JSON.parse(execFileSync('python3', ['-I', '-c', script, ROOT, JSON.stringify(cases)], { encoding: 'utf8' }));
  const page = cases.map(n => s.D.quietFor(n).parts.find(p => p.k === 'ads').short);
  assert.deepEqual(page, collector);
  assert.deepEqual([page[4], page[12]], ['100k', '100M']);
});

// ---- Under strain in the demo -------------------------------------------------------------------

test('Under strain has four entries of one id, in the collector\'s words, the memory ones bloated', () => {
  const shown = on => { const s = start({ hash: { on } }); return [s.engine.input.w.id, s.engine.input.w.mem, ...s.words()]; };
  assert.deepEqual(shown('cpu'), ['cpu_hot', false, 'HOST CPU 96%', '96% for 9 min · memory 61% · load 14.2']);
  assert.deepEqual(shown('cpu_hot'), shown('cpu'));
  assert.deepEqual(shown('mem'), ['cpu_hot', true, 'NAS MEMORY 93%', '93% for 6 min · CPU 41%']);
  // swap and memory_tight, the older names, show memory under strain
  assert.deepEqual(shown('swap'), shown('mem'));
  assert.deepEqual(shown('memory_tight'), shown('mem'));
  assert.deepEqual(shown('cpumem'), ['cpu_hot', true, 'NAS UNDER STRAIN', 'memory 93% and CPU 97% for 12 min']);
  assert.deepEqual(shown('strained'), ['cpu_hot', true, '3 UNDER STRAIN', 'NAS memory 93%, Host CPU 97%, Buildbox CPU 91%']);
  // two of them given: the first shows, and counts once
  const s = start({ hash: { on: 'cpu,mem' } });
  assert.deepEqual([s.engine.input.w.hl, s.engine.input.w.mem], ['HOST CPU 96%', false]);
  // the headlines are the collector's: at most 16 characters, in capitals
  for (const on of ['cpu', 'mem', 'cpumem', 'strained']) { const [, , hl, sub] = shown(on); assert.ok(hl.length <= 16 && hl === hl.toUpperCase() && sub.length <= 60, on); }
});

test('turning one of Under strain\'s buttons on turns the others off', () => {
  const s = start({ hash: { on: 'attack,cpu_hot' } });
  s.cond('mem').click();
  assert.equal(s.KW.opts.on, 'attack,mem');
  assert.deepEqual([s.cond('cpu_hot').getAttribute('aria-pressed'), s.cond('mem').getAttribute('aria-pressed')], ['false', 'true']);
  s.cond('strained').click();
  assert.equal(s.KW.opts.on, 'attack,strained');
  s.cond('strained').click();
  assert.equal(s.KW.opts.on, 'attack');
  assert.deepEqual(s.doc.byId.conds.children.filter(b => b.dataset.id).map(b => b.textContent).filter(t => t.startsWith('Strain')),
    ['Strain: CPU', 'Strain: memory', 'Strain: both', 'Strain: several']);
});

// ---- One row alone, for the website's Your devices and Sky and weather buttons -------------------

test('bar=dev and bar=sky show one row of the review bar alone with its DONE, at load or on a change of the hash', () => {
  const all = ['conds', 'evs', 'demo', 'full', 'hide', 'sky', 'devs', 'details'];
  for (const [bar, row, title, press] of [['dev', 'devs', 'Your devices', 'add:camera'], ['sky', 'sky', 'Sky and weather', 'wx:snow']]) {
    const s = start({ hash: { bar: '0', demo: '1' } });
    const open = () => [s.KW.opts.bar, s.doc.body.dataset.bar, s.doc.body.className, /\bone\b/.test(s.doc.byId.rv.className)];
    assert.deepEqual([open(), s.rows()], [['0', '0', 'nobar', false], all]);
    // the website sets the frame's hash; the demo takes up bar= and keeps the rest
    s.hashTo('#on=&is=auto&bar=' + bar + '&demo=1');
    assert.deepEqual([open(), s.rows()], [[bar, bar, '', true], ['rowhead', row]]);
    assert.equal(s.title(), title);
    assert.equal(s.KW.opts.demo, '1', 'the demo loop goes on');
    // the row works as ever, and DONE outlives the change that draws the row again, its focus too
    const done = s.done();
    s.key(press).click();
    assert.equal(s.KW.opts.demo, '0');
    done.focus(); s.cond('attack').click();
    assert.deepEqual([s.done() === done, s.doc.activeElement === done, s.rows()], [true, true, ['rowhead', row]]);
    // DONE hides the bar, in the page and in the address
    done.click();
    assert.deepEqual(open(), ['0', '0', 'nobar', false]);
    assert.match(s.hashes[s.hashes.length - 1], /&bar=0(&|$)/);
    // bar=1 shows all of the bar, without DONE, and the other row takes the place of this one
    s.hashTo('#bar=1');
    assert.deepEqual([open(), s.rows()], [['1', '1', '', false], all]);
    s.hashTo('#bar=' + (bar === 'dev' ? 'sky' : 'dev'));
    assert.deepEqual(s.rows(), ['rowhead', bar === 'dev' ? 'sky' : 'devs']);
    // a value it does not know, or none, changes nothing
    s.hashTo('#bar=1'); s.hashTo('#bar=devices'); s.hashTo('#demo=1');
    assert.equal(s.KW.opts.bar, '1');
    // given at load, as the address
    assert.deepEqual(start({ hash: { bar } }).rows(), ['rowhead', row]);
    // nothing once the demo has stopped for live mode
    const live = start({ hash: { bar: '0' } });
    live.D.stop();
    live.hashTo('#bar=' + bar);
    assert.equal(live.KW.opts.bar, '0');
  }
});

test('the Devices row is built again only for a change of its own, and keeps its place in the scroll when it is', () => {
  const s = start({ hash: { bar: 'dev', demo: '1' } }), name = s.key('name:0');
  name.focus();
  // the demo loop's steps leave the row as it stands, so that a phone's keyboard stays up over a name
  s.D.tick(0); s.D.tick(60000);
  assert.ok(s.key('name:0') === name, 'not built again');
  // a browser drops the scroll of an element it empties
  let top = 0; const devs = s.devs();
  Object.defineProperty(devs, 'scrollTop', { get: () => top, set: v => { top = v; } });
  Object.defineProperty(devs, 'textContent', { set() { for (const c of this.children) c.parent = null; this.children = []; top = 0; } });
  top = 120;
  s.key('down:1').click();
  assert.ok(s.key('name:0') !== name, 'built again');
  assert.equal(top, 120);
});

test('a tap brings back a hidden review bar, but on the website\'s copy only once bar=1 was asked for', () => {
  const tap = s => { s.doc.byId.surface.fire('click'); return s.KW.opts.bar; };
  assert.equal(tap(start({ hash: { bar: '0' } })), '1');
  const s = start({ hash: { bar: '0', demo: '1' }, review: false, visitors: true });
  const inHash = () => /[#&]bar=(\w+)/.exec(s.hashes[s.hashes.length - 1])[1];
  assert.deepEqual([tap(s), tap(s), s.doc.body.className], ['0', '0', 'nobar']);
  // a row alone is shown, and a tap neither adds to it nor brings the bar once it is put away, by
  // the website's button or by DONE
  for (const [bar, row] of [['dev', 'devs'], ['sky', 'sky']]) {
    s.hashTo('#bar=' + bar);
    assert.deepEqual([tap(s), s.rows()], [bar, ['rowhead', row]]);
    s.hashTo('#bar=0');
    assert.equal(tap(s), '0');
    s.hashTo('#bar=' + bar); s.done().click();
    assert.deepEqual([tap(s), inHash(), s.KW.hooks.review], ['0', '0', false]);
  }
  // a developer's bar=1, in the hash, gives the bar and its tap
  s.hashTo('#bar=1');
  assert.deepEqual([s.KW.opts.bar, s.doc.body.className], ['1', '']);
  s.doc.byId.hide.click();
  assert.equal(s.KW.opts.bar, '0');
  assert.equal(tap(s), '1');
});

test('on the website\'s copy an address that asked for the bar keeps bar=1 once the bar is hidden, for a reload', () => {
  const inHash = s => /[#&]bar=(\w+)/.exec(s.hashes[s.hashes.length - 1])[1];
  for (const button of ['hide', 'full']) {
    const s = start({ hash: { bar: '1' }, visitors: true });
    s.doc.byId[button].click();
    assert.deepEqual([s.KW.opts.bar, s.doc.body.className, inHash(s)], ['0', 'nobar', '1'], button);
    // the demo's next writing of the address keeps it, and another key put beside it brings no bar
    s.D.refresh();
    s.hashTo('#bar=1&set=knight');
    assert.deepEqual([s.KW.opts.bar, inHash(s)], ['0', '1'], button);
    // an address that asks for none, or for a row, is taken at its word
    s.hashTo('#bar=0');
    assert.deepEqual([s.KW.opts.bar, inHash(s)], ['0', '0'], button);
    s.hashTo('#bar=1'); s.doc.byId[button].click(); s.hashTo('#bar=sky'); s.done().click();
    assert.deepEqual([s.KW.opts.bar, inHash(s)], ['0', '0'], button);
    // every other copy writes bar=0, and so does a visitor's whose address never asked
    for (const o of [{}, { visitors: true, review: false }]) {
      const t = start(Object.assign({ hash: { bar: '1' } }, o));
      t.doc.byId[button].click();
      assert.deepEqual([t.KW.opts.bar, inHash(t)], ['0', '0'], button);
    }
  }
});

// ---- The Sky row, and the demo loop's skies --------------------------------------------------------

test('the Sky row sets the time, the weather and the wind, Off by default, and writes them into the address', () => {
  const s = start(), row = s.doc.documentElement.all().find(e => e.id === 'sky');
  const pressed = () => row.all().filter(b => b.attrs['aria-pressed'] === 'true').map(b => b.dataset.key);
  assert.deepEqual(row.all().filter(e => e.tagName === 'SPAN').map(e => e.textContent), ['Time', 'Weather', 'Wind', 'Readings']);
  assert.deepEqual(row.all().filter(e => e.tagName === 'BUTTON').map(e => e.textContent), ['Off', 'Dawn', 'Day', 'Dusk', 'Night', 'Live clock',
    'Clear', 'Cloud', 'Overcast', 'Fog', 'Drizzle', 'Rain', 'Heavy rain', 'Sleet', 'Snow', 'Thunder', 'Calm', 'Breezy', 'Strong', 'Off', 'On']);
  // the Readings group is pressed apart from the sky's: Off throughout below
  const sky = () => plain(s.D.sky()), hash = () => s.hashes[s.hashes.length - 1];
  const pressedSky = () => pressed().filter(k => !k.startsWith('rg:'));
  assert.deepEqual([sky(), pressed()], [{ tod: null, wx: null, wn: null }, ['time:off', 'rg:0']]);
  assert.doesNotMatch(hash(), /tod=|wx=|wn=/);
  // each time on the display's date, clear and calm until chosen
  for (const [k, tod] of [['dawn', '07:47'], ['day', '12:00'], ['dusk', '15:53'], ['night', '22:00']]) {
    s.key('time:' + k).click();
    assert.deepEqual([sky(), pressedSky()], [{ tod, wx: null, wn: null }, ['time:' + k, 'wx:clear', 'wn:calm']]);
    assert.match(hash(), new RegExp('&tod=' + tod + '$'));
  }
  s.key('wx:heavy_rain').click(); s.key('wn:strong').click();
  assert.deepEqual([sky(), pressedSky()], [{ tod: '22:00', wx: 'heavy_rain', wn: 'strong' }, ['time:night', 'wx:heavy_rain', 'wn:strong']]);
  assert.match(hash(), /&tod=22:00&wx=heavy_rain&wn=strong$/);
  s.key('time:live').click();
  assert.deepEqual([sky(), pressedSky()], [{ tod: null, wx: 'heavy_rain', wn: 'strong' }, ['time:live', 'wx:heavy_rain', 'wn:strong']]);
  s.key('time:off').click();
  assert.deepEqual([sky(), pressedSky()], [{ tod: null, wx: null, wn: null }, ['time:off']]);
  assert.doesNotMatch(hash(), /tod=|wx=|wn=/);
  // a weather chosen while Off brings in the night; Live clock from Off is clear
  s.key('wx:snow').click();
  assert.deepEqual(sky(), { tod: '22:00', wx: 'snow', wn: null });
  s.key('time:off').click(); s.key('time:live').click();
  assert.deepEqual(sky(), { tod: null, wx: 'clear', wn: null });
  // wx=off from the address is Off, and a time chosen then is clear
  const a = start({ hash: { tod: '12:00', wx: 'off' } });
  assert.deepEqual(plain(a.D.sky()), { tod: '12:00', wx: 'off', wn: null });
  a.key('time:dusk').click();
  assert.deepEqual(plain(a.D.sky()), { tod: '15:53', wx: null, wn: null });
  // nothing once the demo has stopped for live mode
  a.D.stop(); a.key('time:off').click();
  assert.equal(a.KW.opts.tod, '15:53');
});

test('the Readings group shows invented readings by the sky\'s weather, stops the loop, and writes rg= into the address', () => {
  const s = start(), row = s.doc.documentElement.all().find(e => e.id === 'sky'), hash = () => s.hashes[s.hashes.length - 1];
  const pressed = () => row.all().filter(b => b.attrs['aria-pressed'] === 'true').map(b => b.dataset.key).filter(k => k.startsWith('rg:'));
  // off by default: no temperature, no rain on the way and no readings, as a wall without them
  assert.deepEqual([s.readings(), pressed(), s.D.readings()], [[null, '', 'quiet backup up ads'], ['rg:0'], null]);
  s.key('rg:1').click();
  // at noon the invented rain comes two hours on, an hour long
  assert.deepEqual([s.readings(), pressed(), s.KW.opts.rg], [[7, 'RAIN 14:00', 'quiet rain reading reading backup up ads'], ['rg:1'], '1']);
  assert.match(hash(), /&rg=1$/);
  const at = h => new Date(2026, 11, 3, h).getTime();
  assert.deepEqual(plain(s.D.readings()), { temp: 7, rain: { k: 'rain', at: '14:00' }, texts: ['212W', '68% tank'], spells: [{ what: 'rain', from: at(14), until: at(15) }] });
  // by the weather chosen, at noon (the Sky row's Night, chosen with the first weather, puts the clock at 22:00); under a sky with
  // something falling the invented spell is under way, from the hour now until two hours on
  s.key('time:day').click();
  for (const [wx, temp, rain] of [['clear', 9, 'RAIN 14:00'], ['fog', 4, 'RAIN 14:00'], ['thunder', 12, 'RAIN UNTIL 14:00'], ['sleet', 1, 'SLEET UNTIL 14:00'], ['snow', -2, 'SNOW UNTIL 14:00']]) {
    s.key('wx:' + wx).click();
    assert.deepEqual(s.readings().slice(0, 2), [temp, rain], wx);
  }
  assert.deepEqual(plain(s.D.readings().spells), [{ what: 'snow', from: at(12), until: at(14) }]);
  s.key('time:off').click();
  assert.deepEqual(s.readings().slice(0, 2), [7, 'RAIN 14:00']);
  s.key('rg:0').click();
  assert.deepEqual([s.readings(), pressed(), s.KW.opts.rg], [[null, '', 'quiet backup up ads'], ['rg:0'], '']);
  assert.doesNotMatch(hash(), /rg=/);
  // the address's rg= and the readings' hooks: tc=, rn= and rd= set what they name, the group the rest
  const a = start({ hash: { rg: '1', wx: 'snow', tod: '12:00' } });
  assert.deepEqual(a.readings(), [-2, 'SNOW UNTIL 14:00', 'quiet snow reading reading backup up ads']);
  // the invented rain at 23:00 at the latest, and none once that hour has come
  for (const [tod, rain] of [['20:59', 'RAIN 22:00'], ['21:30', 'RAIN 23:00'], ['22:59', 'RAIN 23:00'], ['23:00', ''], ['23:40', '']]) {
    assert.deepEqual(start({ hash: { rg: '1', tod, wx: 'cloud' } }).readings().slice(0, 2), [8, rain], tod);
  }
  const b = start({ readings: { temp: -3.6, rain: null, texts: ['5W'], rg: null } });
  assert.deepEqual(b.readings(), [-3.6, '', 'quiet reading backup up ads']);
  const c = start({ readings: { temp: null, rain: { k: 'sleet', at: '23:00' }, spells: [{ k: 'sleet', from: '23:00', until: null }], texts: null, rg: true }, hash: { rg: '1' } });
  assert.deepEqual(c.readings(), [7, 'SLEET 23:00', 'quiet sleet reading reading backup up ads']);
  // rn='s spells at the sky's clock: a spell's start until it has started, then its end alone, as
  // the readout words them (KW.state.calmParts), never a start that has passed
  const rn = (tod, list, code) => start({ hash: { tod }, readings: { temp: 7, rain: { k: list[0].k, at: list[0].from }, spells: list, texts: null, rg: null, code } }).readings().slice(0, 2);
  const night = [{ k: 'rain', from: '22:00', until: '00:00' }], two = [{ k: 'rain', from: '13:00', until: '16:00' }, { k: 'rain', from: '21:00', until: '23:00' }];
  assert.deepEqual([rn('21:30', night, 3), rn('22:30', night, 53)], [[7, 'RAIN 22:00'], [7, 'RAIN UNTIL 00:00']]);
  assert.deepEqual([rn('14:00', two, 61), rn('17:00', two, 3), rn('14:00', two, 3)], [[7, 'RAIN UNTIL 16:00'], [7, 'RAIN 21:00'], [7, 'RAIN LIKELY']]);
  // a press stops the loop, as the sky's do
  const d = start({ hash: { demo: '1' } });
  d.key('rg:1').click();
  assert.equal(d.KW.opts.demo, '0');
});

test('the demo loop shows four skies, each with its own time and weather, and the weather throughout, a clear, calm night in its other steps', () => {
  const s = start({ hash: { demo: '1', tod: '12:00', wx: 'fog' } }), seen = [];
  for (let t = 0, i = 0; i < s.D.DEMO.length; i++, t += 60000) {
    s.D.tick(t); const k = plain(s.D.sky());
    // the readings throughout, as the Readings group would show them; the steps with no sky draw
    // none: a clear, calm night with no sun times, whose day line has the date alone
    if (k.tod || k.wx) seen.push([s.KW.opts.is, k.tod, k.wx, k.wn, ...s.readings().slice(0, 2)]);
    else {
      assert.deepEqual(k, { tod: null, wx: null, wn: null });
      assert.deepEqual(s.readings().slice(0, 2), [7, 'RAIN 14:00']);
      assert.deepEqual([s.D.weather().code, s.D.weather().sun, s.D.weather().kmh], [0, null, 4]);
    }
  }
  assert.deepEqual(seen, [['battlement', '12:00', 'clear', null, 9, 'RAIN 14:00'], ['camp', '15:53', 'rain', 'breezy', 7, 'RAIN UNTIL 17:00'], ['yard', '12:00', 'snow', null, -2, 'SNOW UNTIL 14:00'],
    ['battlement', '22:00', 'thunder', 'strong', 12, 'RAIN UNTIL 00:00']]);
  // a press of the Sky row stops the loop and shows the row's own
  s.key('wn:breezy').click();
  assert.equal(s.KW.opts.demo, '0');
  assert.deepEqual(plain(s.D.sky()), { tod: '12:00', wx: 'fog', wn: 'breezy' });
});

test('the demo\'s weather for the readout and the day line: none without a sky or readings, each sky\'s code and wind, wc=, and the spells of rn=', () => {
  const at = (h, m = 0, d = 3) => new Date(2026, 11, d, h, m).getTime();
  // no sky and no readings: a wall with no weather, which shows the date alone
  assert.equal(start().D.weather(), null);
  // the readings with the sky off: a clear, calm night with no sun times, as the sky draws it
  const night = plain(start({ hash: { rg: '1' } }).D.weather());
  assert.deepEqual([night.code, night.kmh, night.sun, night.at, night.tempC], [0, 4, null, at(12), 7]);
  // a sky: its code, its wind and the demo's sun day; wc= in place of the code
  for (const [wx, code] of Object.entries({ clear: 0, cloud: 2, overcast: 3, fog: 45, drizzle: 53, rain: 61, heavy_rain: 65, sleet: 66, snow: 73, thunder: 95 })) {
    assert.equal(start({ hash: { tod: '12:00', wx } }).D.weather().code, code, wx);
  }
  const strong = start({ hash: { tod: '12:00', wx: 'rain', wn: 'strong' }, readings: { temp: null, rain: null, spells: null, texts: null, rg: null, code: 82 } }).D.weather();
  assert.deepEqual([strong.code, strong.kmh, strong.sun.length, strong.tempC, plain(strong.spells)], [82, 45, 9, null, []]);
  // rn='s spells: on the sky's clock's date, an hour long without an end, the next day once over, in order
  const hooked = rn => plain(start({ hash: { tod: '14:20', wx: 'rain' }, readings: { temp: 7, rain: { k: rn[0].k, at: rn[0].from }, spells: rn, texts: null, rg: null } }).D.weather().spells);
  assert.deepEqual(hooked([{ k: 'rain', from: '13:00', until: '16:00' }, { k: 'rain', from: '21:00', until: '23:00' }]),
    [{ what: 'rain', from: at(13), until: at(16) }, { what: 'rain', from: at(21), until: at(23) }]);
  assert.deepEqual(hooked([{ k: 'snow', from: '18:00', until: null }]), [{ what: 'snow', from: at(18), until: at(19) }]);
  assert.deepEqual(hooked([{ k: 'rain', from: '09:00', until: null }]), [{ what: 'rain', from: at(9, 0, 4), until: at(10, 0, 4) }], 'over by the clock: the next such hour');
  assert.deepEqual(hooked([{ k: 'sleet', from: '23:30', until: '00:30' }, { k: 'sleet', from: '21:00', until: '22:30' }]),
    [{ what: 'sleet', from: at(21), until: at(22, 30) }, { what: 'sleet', from: at(23, 30), until: at(0, 30, 4) }]);
  assert.deepEqual(hooked([{ k: 'rain', from: '13:00', until: '16:00' }, { k: 'snow', from: '15:00', until: '17:00' }]), [{ what: 'rain', from: at(13), until: at(16) }], 'one that starts before the last has ended');
  // the night alone has no headline in the demo either, as on a wall
  const n = start({ hash: { on: 'night' } });
  assert.deepEqual(n.words(), ['', 'quiet hours until 07:00']);
});

test('the demo\'s seasons are those the collector would write for the page\'s date, which main.js takes from the sky\'s clock', () => {
  const s = start(), on = (y, m, d) => plain(s.D.seasons(new Date(y, m - 1, d, 12).getTime()));
  // 3 December 2026, where the sky's clock stands with t= alone: Midwinter, so a frozen shot shows it unless its address says sn=none
  assert.deepEqual(on(2026, 12, 3), [{ id: 'midwinter', from: '2026-12-01', to: '2027-01-01' }]);
  for (const [y, m, d] of [[2026, 12, 1], [2026, 12, 31], [2027, 1, 1]]) assert.deepEqual(on(y, m, d), [{ id: 'midwinter', from: '2026-12-01', to: '2027-01-01' }], [y, m, d].join('-'));
  assert.deepEqual([on(2026, 11, 30), on(2027, 1, 2)], [[], []]);
});
