// Tests for the page's start-up, web/js/main.js: which calls it makes to the display's server in
// each mode, and the hash listener that opens the settings screen. Run with:
// node --test 'tests/web/**/*.test.js'
//
// main.js runs in a sandbox with the real KW.state and stand-ins for everything else: the drawing,
// the engine, the demo, the knight, the world and the settings are objects that take any call, and
// fetch, the timers and the address are recorded. Every timer main.js sets is then run once, so a
// call made on a timer is seen as well as one made at load.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const WEB = path.join(__dirname, '../../web');
const STATE = fs.readFileSync(path.join(WEB, 'js/state.js'), 'utf8');
const MAIN = fs.readFileSync(path.join(WEB, 'js/main.js'), 'utf8');

/* An object that takes anything: every property is itself, every call returns it, and it reads as
   the number 1 where a number is wanted. */
function anything() {
  const p = new Proxy(function () {}, {
    get(t, k) { if (k === Symbol.toPrimitive) return () => 1; if (k === Symbol.iterator) return undefined; return p; },
    set() { return true; },
    apply() { return p; },
    construct() { return p; }
  });
  return p;
}
/* anything(), with some properties of its own. */
const withOwn = own => new Proxy(own, { get: (t, k) => (k in t ? t[k] : anything()) });

/* The sky's clock with time frozen by t= and no tod=: 22:00 on 3 December 2026, local. */
const FROZEN = new Date(2026, 11, 3, 22).getTime();

/* Runs main.js at the address `href`, with the page's version `version`. o.now is the wall clock in
   ms, which rec.wall moves on; o.state a state file the page is given for data/state.json. Returns
   what it did: rec.frame(now) runs one frame, rec.sky() is the engine's input.sky after it,
   rec.warned the console's warnings and rec.hooks the settings hooks main.js gave the store. */
function run(href, version = 'dev', o = {}) {
  const u = new URL(href);
  const rec = { fetched: [], timers: [], listeners: {}, opened: [], connected: 0, replaced: [], warned: [], frames: [], wall: o.now || Date.UTC(2026, 11, 3, 14, 5) };
  class Clock extends Date { static now() { return rec.wall; } }
  const engine = withOwn({ input: {} });
  const location = { protocol: u.protocol, search: u.search, pathname: u.pathname, hash: u.hash, reload() {} };
  const screen = { open: page => rec.opened.push(page), isOpen: () => false, note() {}, cue() {} };
  const KW = {
    view: anything(), engine, demo: anything(), world: anything(), draw: anything(), sky: { frozenClock: () => FROZEN },
    knight: withOwn({ fetchPacks: f => { f('data/packs/index.json', {}); return anything(); } }),
    settings: withOwn({
      isLong: () => false,
      mount: () => screen,
      create: so => { rec.hooks = so.hooks; return anything(); },
      connect: o => { rec.connected += 1; return { poll: () => o.request('GET') }; }
    })
  };
  const ctx = {
    KW, location, console: { warn: line => rec.warned.push(line), info() {}, log() {}, error() {} },
    history: { replaceState: (s, t, url) => { rec.replaced.push(url); location.hash = new URL(url, href).hash; } },
    document: withOwn({
      querySelector: sel => (/kw-version/.test(sel) ? { content: version } : anything()),
      addEventListener: () => {}, visibilityState: 'visible', fullscreenEnabled: false
    }),
    navigator: {}, performance: { now: () => 0 }, crypto: { getRandomValues: a => a },
    getComputedStyle: () => anything(), requestAnimationFrame: f => { rec.frames.push(f); return 0; },
    fetch: url => { rec.fetched.push(url); return url === 'data/state.json' && o.state ? Promise.resolve({ ok: true, json: async () => o.state }) : new Promise(() => {}); },
    setInterval: (f, ms) => { rec.timers.push([f, ms]); return rec.timers.length; },
    setTimeout: (f, ms) => { rec.timers.push([f, ms]); return rec.timers.length; },
    clearTimeout: () => {}, clearInterval: () => {},
    AbortController, URLSearchParams, URL, Uint8Array, Promise, JSON, Math, Date: Clock
  };
  ctx.window = ctx;
  ctx.addEventListener = (type, fn) => { (rec.listeners[type] = rec.listeners[type] || []).push(fn); };
  vm.createContext(ctx);
  vm.runInContext(STATE, ctx, { filename: 'state.js' });
  vm.runInContext(MAIN, ctx, { filename: 'main.js' });
  // every timer once: the polls, the check-in and the version check
  for (const [f] of rec.timers.splice(0)) { try { f(); } catch (e) { /* a stand-in may refuse */ } }
  rec.hash = h => { location.hash = h; for (const fn of rec.listeners.hashchange || []) fn(); };
  rec.location = location;
  rec.KW = KW;
  rec.frame = now => rec.frames.filter(f => f.name === 'frame').pop()(now);
  rec.sky = () => JSON.parse(JSON.stringify(engine.input.sky));
  return rec;
}

const api = rec => rec.fetched.filter(u => /^api\//.test(u));

test('served without ?demo, the page asks for the state file, the shared settings and checks in', () => {
  const rec = run('http://192.0.2.5:8080/');
  assert.ok(rec.fetched.includes('data/state.json'), rec.fetched.join(' '));
  assert.ok(rec.fetched.includes('api/settings'));
  assert.ok(rec.fetched.includes('api/displays'));
  assert.equal(rec.connected, 1);
});

test('?demo makes no call to the display\'s server: no state file, nothing under api/', () => {
  for (const href of ['https://knightwatcher.io/demo/?demo#demo=1&bar=0', 'http://192.0.2.5:8080/?demo', 'http://192.0.2.5:8080/index.html?demo&o=1#set=knight']) {
    for (const version of ['dev', 'abc123def456']) {
      const rec = run(href, version);
      assert.deepEqual(api(rec), [], href);
      assert.ok(!rec.fetched.includes('data/state.json'), href);
      assert.equal(rec.connected, 0, 'the shared settings are not connected: ' + href);
      // what is left is static: the downloaded packs' list and, on a stamped page, version.json
      assert.deepEqual(rec.fetched.filter(u => u !== 'data/packs/index.json' && u !== 'version.json'), [], href);
      assert.equal(rec.fetched.includes('version.json'), version !== 'dev');
    }
  }
});

test('from disk the page fetches nothing', () => {
  assert.deepEqual(run('file:///srv/kw/web/index.html').fetched, []);
  assert.deepEqual(run('file:///srv/kw/web/index.html?demo').fetched, []);
});

test('the source keeps the forced demo off the server: one switch, talks, gates every call', () => {
  assert.match(MAIN, /const talks = !fromDisk && !forceDemo;/);
  assert.match(MAIN, /cache: talks \}\);/);
  assert.match(MAIN, /const sync = !talks \? null : KW\.settings\.connect\(/);
  assert.match(MAIN, /if \(talks\) ST\.start\(onView\);/);
  assert.doesNotMatch(MAIN, /setInterval\(sync\.poll/);
});

test('a change of the hash to one with set=<page> opens the settings screen there, again and again', () => {
  const rec = run('https://knightwatcher.io/demo/?demo#demo=1&bar=0');
  assert.deepEqual(rec.opened, []);
  rec.hash('#on=&is=battlement&bar=0&demo=1&set=knight');
  assert.deepEqual(rec.opened, ['knight']);
  // the set= is taken out of the hash, the rest left as it was
  assert.equal(rec.location.hash, '#on=&is=battlement&bar=0&demo=1');
  assert.deepEqual(rec.replaced, ['/demo/?demo#on=&is=battlement&bar=0&demo=1']);
  // so the same change opens it a second time
  rec.hash('#on=&is=battlement&bar=0&demo=1&set=knight');
  assert.deepEqual(rec.opened, ['knight', 'knight']);
  // any page, first in the hash too
  rec.hash('#set=pet&demo=1');
  assert.deepEqual(rec.opened, ['knight', 'knight', 'pet']);
  assert.equal(rec.location.hash, '#demo=1');
  // set= alone leaves no hash at all
  rec.hash('#set=status');
  assert.equal(rec.replaced[rec.replaced.length - 1], '/demo/?demo');
  // set=hold is the screenshots' cue at load and does nothing here, nor does a hash without set=
  const n = rec.opened.length;
  rec.hash('#demo=1&set=hold');
  rec.hash('#demo=1&is=camp');
  rec.hash('#demo=1&set=');
  assert.equal(rec.opened.length, n);
});

test('the hash listener works on a live display too, and set= at load still opens the screen once', () => {
  const rec = run('http://192.0.2.5:8080/#set=display');
  assert.deepEqual(rec.opened, ['display']);
  rec.hash('#set=world');
  assert.deepEqual(rec.opened, ['display', 'world']);
});

// ---- The sky's hooks ---------------------------------------------------------------------------------

const local = (...a) => new Date(...a).getTime();

test('tod= in its three forms: the sky\'s clock, staying there with t= and running on from there without', () => {
  const wall = local(2026, 11, 5, 9, 30);
  for (const [tod, want] of [['12:00', local(2026, 11, 5, 12)], ['15:53:20', local(2026, 11, 5, 15, 53, 20)], ['2026-06-21T04:43', local(2026, 5, 21, 4, 43)]]) {
    const rec = run('http://192.0.2.5:8080/#tod=' + encodeURIComponent(tod), 'dev', { now: wall });
    rec.frame(1000);
    assert.equal(rec.sky().clock, want, tod);
    rec.wall += 60000; rec.frame(2000);
    assert.equal(rec.sky().clock, want + 60000, tod + ' runs on');
    // with t=, it stays; a tod= with no date is on the frozen clock's date
    const frozen = run('http://192.0.2.5:8080/#t=0&tod=' + tod, 'dev', { now: wall });
    frozen.frame(1000); frozen.wall += 60000; frozen.frame(2000);
    assert.equal(frozen.sky().clock, tod.includes('T') ? want : want - local(2026, 11, 5) + local(2026, 11, 3), tod + ' with t=');
    // with no weather in the state file, tod= draws a clear, calm sky on the demo's sun day
    assert.deepEqual([rec.sky().off, rec.sky().now, rec.sky().wind, rec.sky().sun.length], [false, 'clear', 'calm', 9]);
    assert.deepEqual(rec.warned, []);
  }
  // t= alone freezes the sky's clock at 22:00 on 3 December 2026, and nothing else: no weather is off
  const t = run('http://192.0.2.5:8080/#t=2300', 'dev', { now: wall });
  t.frame(1000);
  assert.deepEqual(t.sky(), { off: true, sun: null, now: 'clear', wind: 'calm', clock: FROZEN, flash: true, ago: null });
  // without either, the wall clock
  const w = run('http://192.0.2.5:8080/', 'dev', { now: wall });
  w.frame(1000);
  assert.equal(w.sky().clock, wall);
});

test('wx=, wn=, wxa= and lt= reach the sky and the settings, and a value they do not know is ignored with a line', () => {
  const rec = run('http://192.0.2.5:8080/#wx=thunder&wn=strong&wxa=rain:0.75&lt=off');
  rec.frame(1000);
  assert.deepEqual(JSON.parse(JSON.stringify(rec.KW.hooks.sky)), { tod: null, wx: 'thunder', wn: 'strong', ago: { from: 'rain', min: 0.75 } });
  assert.deepEqual([rec.sky().off, rec.sky().now, rec.sky().wind, rec.sky().ago, rec.sky().sun], [false, 'thunder', 'strong', { from: 'rain', min: 0.75 }, null]);
  assert.equal(rec.hooks.display.lightning, false, 'lt=off is the address\'s level of display.lightning');
  assert.equal(run('http://192.0.2.5:8080/#lt=on').hooks.display.lightning, true);
  assert.equal(run('http://192.0.2.5:8080/').hooks.display.lightning, undefined);
  // wn= is calm when wx= comes without it, and wx=off is no weather whatever else is asked
  const calm = run('http://192.0.2.5:8080/#wx=rain'); calm.frame(1000);
  assert.equal(calm.sky().wind, 'calm');
  const off = run('http://192.0.2.5:8080/#wx=off&tod=12:00&wn=strong'); off.frame(1000);
  assert.equal(off.sky().off, true);
  // a value a hook does not know is ignored with a line; lt= goes to the settings, which say so
  const bad = run('http://192.0.2.5:8080/#tod=25:00&wx=hail&wn=gale&wxa=rain&lt=maybe');
  bad.frame(1000);
  assert.deepEqual(JSON.parse(JSON.stringify(bad.KW.hooks.sky)), { tod: null, wx: null, wn: null, ago: null });
  assert.equal(bad.warned.length, 4, bad.warned.join('\n'));
  assert.ok(['tod= "25:00"', 'wx= "hail"', 'wn= "gale"', 'wxa= "rain"'].every((w, i) => bad.warned[i].includes(w)), bad.warned.join('\n'));
  assert.equal(bad.sky().off, true);
  assert.equal(bad.hooks.display.lightning, 'maybe');
});

test('a live state file\'s weather reaches the sky, under the hooks', async () => {
  const doc = fs.readFileSync(path.join(__dirname, '../../docs/state.md'), 'utf8');
  const state = JSON.parse(doc.match(/```json\n([\s\S]*?)\n```/)[1]), wall = Date.UTC(2026, 11, 3, 14, 5);
  state.generated_at = new Date(wall).toISOString().slice(0, 19) + 'Z';
  state.facts.weather = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures/weather-facts.json'), 'utf8'));
  const live = async hash => { const rec = run('http://192.0.2.5:8080/' + hash, 'dev', { now: wall, state }); for (let i = 0; i < 5; i++) await new Promise(r => setImmediate(r)); rec.frame(1000); return rec.sky(); };
  const sky = await live('');
  assert.deepEqual([sky.off, sky.now, sky.wind, sky.clock, sky.sun.length, sky.sun[1][0]], [false, 'rain', 'breezy', wall, 8, Date.parse('2026-12-03T07:47:00Z')]);
  const hooked = await live('#wx=snow&tod=12:00');
  assert.deepEqual([hooked.now, hooked.wind, hooked.sun[1][0]], ['snow', 'calm', Date.parse('2026-12-03T07:47:00Z')], 'the file\'s sun times stand under tod=');
  assert.equal((await live('#wx=off')).off, true);
});

test('a forced demo with the sky\'s hooks still asks the display\'s server nothing', () => {
  const rec = run('https://knightwatcher.io/demo/?demo#demo=1&bar=0&tod=12:00&wx=rain&wn=breezy&wxa=snow:30&lt=off');
  assert.deepEqual(api(rec), []);
  assert.ok(!rec.fetched.includes('data/state.json'));
  assert.equal(rec.connected, 0);
  // the demo starts from the hooks, which its Sky row then sets
  assert.deepEqual([rec.KW.opts.tod, rec.KW.opts.wx, rec.KW.opts.wn], ['12:00', 'rain', 'breezy']);
});
