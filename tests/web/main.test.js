// Tests for the page's start-up, web/js/main.js: which calls it makes to the display's server in
// each mode, the hash listener that opens the settings screen, and the hooks it reads from the
// address and passes on, the decorations' and the Decorate page's among them. Run with:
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
const PACK = require('../../web/js/pack.js');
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
   rec.warned the console's warnings, rec.hooks the settings hooks main.js gave the store and
   rec.mounted what it gave the settings screen.
   o.els gives elements of the page by id, each an object of its own over anything(); o.fonts the
   document's fonts; o.world stands in for KW.world beside anything(); o.display the display
   settings the store gives; and o.store what else the store's now() gives beside them (world,
   keep). o.respond() gives the answer to each fetch of data/state.json, in place of o.state; o.demo
   stands in for KW.demo beside anything(); o.opened() says whether the settings screen has been
   opened on this display (KW.settings.wasOpened); o.visitors gives the page the website's
   kw-visitors meta tag, o.style stands in for getComputedStyle and o.engine gives KW.engine
   properties of its own, o.settings KW.settings, and o.covered() says whether the settings screen is
   open. rec.perf is performance.now(), rec.reloads
   counts the page's reloads, rec.poll() runs the next fetch of the state file and rec.second() the
   page's once-a-second interval. */
function run(href, version = 'dev', o = {}) {
  const u = new URL(href);
  const rec = { KW: null, fetched: [], timers: [], listeners: {}, opened: [], connected: 0, replaced: [], warned: [], frames: [], intervals: [], wall: o.now || Date.UTC(2026, 11, 3, 14, 5), perf: 0, reloads: 0 };
  class Clock extends Date { static now() { return rec.wall; } }
  const engine = withOwn(Object.assign({ input: {} }, o.engine || {}));
  const location = { protocol: u.protocol, search: u.search, pathname: u.pathname, hash: u.hash, reload() { rec.reloads += 1; } };
  const screen = { open: page => rec.opened.push(page), isOpen: () => !!(o.covered && o.covered()), note() {}, cue() {} };
  const own = o.display ? withOwn({ now: () => withOwn(Object.assign({ values: withOwn({ display: withOwn(o.display) }) }, o.store || {})) }) : null;
  const KW = {
    view: anything(), engine, demo: o.demo ? withOwn(o.demo) : anything(), world: o.world ? withOwn(o.world) : anything(), draw: anything(), sky: { frozenClock: () => FROZEN }, pack: PACK,
    knight: withOwn({ fetchPacks: f => { f('data/packs/index.json', {}); return anything(); } }),
    settings: withOwn({
      isLong: () => false,
      ...(o.opened ? { wasOpened: () => o.opened() } : {}),
      mount: mo => { rec.mounted = mo; return screen; },
      create: so => { rec.hooks = so.hooks; return own || anything(); },
      connect: o => { rec.connected += 1; return { poll: () => o.request('GET') }; },
      ...(o.settings || {})
    })
  };
  rec.KW = KW;
  const ctx = {
    KW, location, console: { warn: line => rec.warned.push(line), info() {}, log() {}, error() {} },
    history: { replaceState: (s, t, url) => { rec.replaced.push(url); location.hash = new URL(url, href).hash; } },
    document: withOwn(Object.assign({
      querySelector: sel => (/kw-version/.test(sel) ? { content: version } : /kw-visitors/.test(sel) ? (o.visitors ? { content: '1' } : null) : anything()),
      addEventListener: () => {}, visibilityState: 'visible', fullscreenEnabled: false
    }, o.els ? { getElementById: id => (o.els[id] ? withOwn(o.els[id]) : anything()) } : {}, o.fonts ? { fonts: o.fonts } : {})),
    navigator: {}, performance: { now: () => rec.perf }, crypto: { getRandomValues: a => a },
    getComputedStyle: o.style || (() => anything()), requestAnimationFrame: f => { rec.frames.push(f); return 0; },
    fetch: url => {
      rec.fetched.push(url);
      if (url === 'data/state.json' && o.respond) return Promise.resolve(o.respond());
      return url === 'data/state.json' && o.state ? Promise.resolve({ ok: true, json: async () => o.state }) : new Promise(() => {});
    },
    setInterval: (f, ms) => { rec.timers.push([f, ms]); rec.intervals.push([f, ms]); return rec.timers.length; },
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
  rec.poll = () => { const due = rec.timers.filter(([, ms]) => ms === 5000); rec.timers = rec.timers.filter(([, ms]) => ms !== 5000); for (const [f] of due) f(); };
  rec.second = () => { for (const [f, ms] of rec.intervals) if (ms === 1000) f(); };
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
  // the Realm's Bestiary tab and the trophy wall, at load and from the hash
  for (const page of ['bestiary', 'wall']) {
    const r = run('http://192.0.2.5:8080/#set=' + page);
    r.hash('#set=' + page);
    assert.deepEqual(r.opened, [page, page]);
  }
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
  assert.equal(run('http://192.0.2.5:8080/#se=off').hooks.display.seasons, false, 'se=off is the address\'s level of display.seasons');
  assert.equal(run('http://192.0.2.5:8080/#se=on').hooks.display.seasons, true);
  assert.equal(run('http://192.0.2.5:8080/').hooks.display.seasons, undefined);
  assert.equal(run('http://192.0.2.5:8080/#se=maybe').hooks.display.seasons, 'maybe');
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

// ---- The readout under the clock, the calm lines' fit and the readings' hooks -------------------------

/* The page's elements the readout and the calm lines are written to: the surface, whose classes say
   whether the calm lines show; #read; and #day, #readings and #quiet, each of which holds `room`
   characters before it overflows, one character a pixel. */
function readEls(room = 100) {
  const surface = { className: '' }, read = { textContent: '', className: '' };
  surface.classList = { contains: c => surface.className.split(' ').includes(c) };
  const box = () => ({ textContent: '', clientWidth: room, get scrollWidth() { return [...this.textContent].length; } });
  return { surface, read, day: box(), readings: box(), quiet: box() };
}
/* A stand-in for KW.world's calm lines: each part's words (its text, or its kind in capitals with its
   values), joined and the last dropped while the line is longer than limit, as join() drops them,
   each call's line and limit kept in calls; the third line's first part is the failed source or
   NOTHING IS WATCHED, alone with Server details off; and the readout's rain, the words of the part
   KW.state.calmParts gives it. The readings line drops its first part too, as readingsLine does. */
const wordOf = p => p.text || (p.k === 'date' ? [p.day, p.date, p.month].join(' ') : p.k.toUpperCase() + (p.at ? ' ' + p.at : '') + (p.until ? ' UNTIL ' + p.until : ''));
const fitted = (t, limit) => { while (t.length > 1 && t.join(' · ').length > (limit || 52)) t.pop(); return t.join(' · '); };
const WORLD = calls => ({
  QUIET_MAX: 52,
  dayLine(parts, limit) { calls.push(['day', limit]); return fitted(parts.map(wordOf), limit); },
  readingsLine(parts, limit) { calls.push(['readings', limit]); const t = fitted(parts.map(wordOf), limit); return t.length > (limit || 52) ? '' : t; },
  serverLine(o, on, limit) {
    calls.push(['server', limit]);
    const first = o.failed || (o.nothing ? 'NOTHING IS WATCHED' : '');
    if (!on) return first;
    return fitted([first || 'QUIET'].concat((o.parts || []).filter(p => !['quiet', 'rain', 'snow', 'sleet', 'reading'].includes(p.k)).map(wordOf)), limit);
  },
  rainWords: p => (p ? wordOf(p) : '')
});
/* What the calm lines say, [day, readings, third]. */
const lines = els => [els.day.textContent, els.readings.textContent, els.quiet.textContent];
/* A time of the display's clock, and its date as the day line writes it, in the zone the tests run in. */
const hm = iso => ST.clockAt(Date.parse(iso), false);
const dateOf = ms => { const p = ST.calmParts(null, ms, false).day[0]; return [p.day, p.date, p.month].join(' '); };
/* The docs' first example as a live file at wall, with the weather fixture's reading and the given
   conditions and quiet parts. */
function liveState(wall, conditions, parts) {
  const doc = fs.readFileSync(path.join(__dirname, '../../docs/state.md'), 'utf8');
  const state = JSON.parse(doc.match(/```json\n([\s\S]*?)\n```/)[1]);
  state.generated_at = new Date(wall).toISOString().slice(0, 19) + 'Z';
  state.facts.weather = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures/weather-facts.json'), 'utf8'));
  state.conditions = conditions;
  state.quiet_parts = parts;
  // its sources' reads are months before the wall's clock: none is failing, but where a test says so
  for (const k of Object.keys(state.sources)) Object.assign(state.sources[k], { ok: true, error: '' });
  return state;
}
const settled = async () => { for (let i = 0; i < 5; i++) await new Promise(r => setImmediate(r)); };
const PARTS = [{ k: 'quiet' }, { k: 'rain', at: '18:00' }, { k: 'reading', text: '212W' }, { k: 'reading', text: '68% tank' }, { k: 'backup', at: '03:12' }];

test('a live state file\'s temperature and rain reach the readout: calm, at night, and under a quiet-level or a work condition alike, none at a warning', async () => {
  const wall = Date.UTC(2026, 11, 3, 14, 5);
  const shown = async (conditions, o = {}) => {
    const els = readEls(), calls = [];
    const state = liveState(wall, conditions, PARTS);
    if (o.at) state.facts.weather.at = o.at;
    if (o.temp === null) state.facts.weather.temp_c = null;
    run('http://192.0.2.5:8080/' + (o.hash || ''), 'dev', { now: wall, state, els, world: WORLD(calls), display: o.display || { clock: 24 } });
    await settled();
    return [els.read.textContent, els.read.className, els.surface.className.includes('quiet')];
  };
  const cond = (id, level) => [{ id, level, since: '2026-12-03T13:00:00Z', headline: id.toUpperCase(), detail: 'detail of ' + id }];
  // the fixture's reading of 14:00, light rain in a spell of rain until 15:00: calm or under a
  // headline its end, the spell named by its kind, in the display's clock, never the collector's
  // RAIN 18:00 of quiet_parts
  const until = ' · NOW_RAIN UNTIL ' + hm('2026-12-03T15:00:00Z');
  assert.deepEqual(await shown([]), ['7°' + until, 'on', true]);
  assert.deepEqual(await shown([], { display: { clock: 24, temperature: 'fahrenheit' } }), ['45°' + until, 'on', true]);
  assert.deepEqual(await shown(cond('streaming', 'quiet')), ['7°' + until, 'on', false]);
  assert.deepEqual(await shown(cond('ssh_session', 'work')), ['7°' + until, 'on', false]);
  assert.deepEqual(await shown(cond('ssh_session', 'work'), { display: { clock: 12 } }), ['7° · NOW_RAIN UNTIL ' + ST.clockAt(Date.parse('2026-12-03T15:00:00Z'), true), 'on', false]);
  // the night alone is calm: no headline, and the same readout
  assert.deepEqual(await shown(cond('night', 'sleep')), ['7°' + until, 'on', true]);
  for (const c of [cond('disk_full', 'warning'), cond('wan_down', 'critical')]) assert.deepEqual(await shown(c), ['', '', false], c[0].id);
  // with no temperature in the reading, the rain alone
  assert.deepEqual(await shown(cond('ssh_session', 'work'), { temp: null }), [until.slice(3), 'on', false]);
  assert.deepEqual(await shown([], { temp: null }), [until.slice(3), 'on', true]);
  // a reading more than two hours from the display's clock, in a fresh file: no temperature and,
  // no rain either
  assert.deepEqual(await shown(cond('ssh_session', 'work'), { at: '2026-12-03T12:00:00Z' }), ['', '', false]);
  assert.deepEqual(await shown([], { at: '2026-12-03T12:00:00Z' }), ['', '', true]);
  // the demo's hooks do nothing on a live display: its readings are its file's
  assert.deepEqual(await shown([], { hash: '#tc=30&rd=1W' }), ['7°' + until, 'on', true]);
});

test('the readout names a spell\'s start until it has started, then its end alone, calm or under a headline, by the page\'s clock with no new report', async () => {
  const local = (h, m = 0, sec = 0, d = 3) => new Date(2026, 11, d, h, m, sec).getTime(), iso = ms => new Date(ms).toISOString().slice(0, 19) + 'Z';
  const work = [{ id: 'ssh_session', level: 'work', since: '2026-12-03T13:00:00Z', headline: 'SSH', detail: 'a shell' }];
  /* The wall at now under a headline (conditions) or calm: a reading of five minutes before, of
     code (drizzle unless given), the spells given, and the collector's rain on the way at the
     first spell's start, which may have passed and which the readout no longer takes. */
  const wallAt = async (now, conditions, spells, code = 53, calls = []) => {
    const { els } = wallEls(), state = liveState(now, conditions, PARTS);
    Object.assign(state.facts.weather, { at: iso(now - 5 * 60000), code, wind_kmh: 5,
      spells: spells.map(([what, from, until]) => ({ what, from: iso(from), until: until === null ? null : iso(until) })), rain: { what: spells[0][0], at: iso(spells[0][1]) } });
    const rec = run('http://192.0.2.5:8080/', 'dev', { now, state, els, world: WORLD(calls), display: { clock: 24 } });
    await settled();
    return { els, rec };
  };
  const spell = [['rain', local(22), local(0, 0, 0, 4)]];
  // dry before the spell: its start; once it has started: its end, and 22:00 nowhere, calm or not
  for (const conditions of [work, []]) {
    assert.equal((await wallAt(local(21, 30), conditions, spell, 3)).els.read.textContent, '7° · RAIN 22:00');
    assert.equal((await wallAt(local(22, 30), conditions, spell)).els.read.textContent, '7° · NOW_RAIN UNTIL 00:00');
  }
  // the calm lines say nothing of the weather: the day, the readings and no third line
  const calm = await wallAt(local(21, 30), [], spell);
  assert.match(lines(calm.els)[0], new RegExp('^' + dateOf(local(21, 30)) + ' · SUNRISE \\d\\d:\\d\\d$'));
  assert.deepEqual(lines(calm.els).slice(1), ['212W · 68% tank', '']);
  // on an open page, by the tick of every second, with the same dry reading: the start goes as the
  // spell starts, and on the calm screen the lines are fitted again, as the wider readout narrows
  // their boxes
  for (const conditions of [work, []]) {
    const calls = [], { els, rec } = await wallAt(local(21, 59, 58), conditions, spell, 3, calls);
    const before = els.read.textContent;
    calls.length = 0;
    rec.wall = local(22, 0, 1); rec.second();
    assert.deepEqual([before, els.read.textContent, els.read.className], ['7° · RAIN 22:00', '7° · RAIN_LIKELY', 'on']);
    assert.equal(calls.some(c => c[0] === 'day'), !conditions.length, 'the calm lines fitted again on the calm screen alone');
  }
  // raining now with a separate spell later: the end alone, and the later start once the first is over
  const two = [['rain', local(13), local(16)], ['rain', local(21), local(23)]];
  const at = async (h, conditions, code) => (await wallAt(local(h), conditions, two, code)).els.read.textContent;
  for (const conditions of [work, []]) {
    assert.equal(await at(14, conditions, 61), '7° · NOW_RAIN UNTIL 16:00');
    assert.equal(await at(17, conditions, 3), '7° · RAIN 21:00');
    // nothing falling under a spell over now: rain likely, with no time
    assert.equal(await at(14, conditions, 3), '7° · RAIN_LIKELY');
  }
  // something falling with no end known, or before the forecast's spell: the kind alone, never a
  // time, and the later spell not named
  const open = [['rain', local(13), null]];
  for (const conditions of [work, []]) {
    assert.equal((await wallAt(local(14), conditions, open, 61)).els.read.textContent, '7° · NOW_RAIN');
    assert.equal((await wallAt(local(21, 30), conditions, spell, 53)).els.read.textContent, '7° · NOW_RAIN');
    assert.equal(await at(17, conditions, 61), '7° · NOW_RAIN');
  }
});

test('a live wall names what it cannot read while all is quiet, each in turn, and not over a condition', async () => {
  const wall = Date.UTC(2026, 11, 3, 14, 5);
  const shown = async (bad, conditions, now = wall) => {
    const els = readEls(), state = liveState(wall, conditions || [], [{ k: 'quiet' }, { k: 'backup', at: '03:12' }]);
    for (const [k, [min, error]] of Object.entries(bad)) state.sources[k] = { ok: false, at: new Date(wall - min * 60000).toISOString().slice(0, 19) + 'Z', error };
    run('http://192.0.2.5:8080/', 'dev', { now, state, els, world: WORLD([]), display: { clock: 24 } });
    await settled();
    return els.quiet.textContent;
  };
  const key = 'HTTP 401: credentials refused';
  // the third line is there only for a failed source, which stands alone with Server details off
  assert.equal(await shown({}), '');
  assert.equal(await shown({ adblock: [2, key] }), '', 'two minutes is too soon');
  assert.equal(await shown({ adblock: [9, key] }), 'Ad blocker: key refused');
  const two = { containers: [30, 'timed out'], adblock: [9, key] }, seen = [];
  for (const s of [0, 8, 16]) seen.push(await shown(two, [], wall + s * 1000));
  assert.deepEqual(new Set(seen), new Set(['Ad blocker: key refused', 'Docker: service down']));
  assert.notEqual(seen[0], seen[1]); assert.equal(seen[0], seen[2]);
  // and on an open page, with no new report, by the tick of every second
  const els = readEls(), state = liveState(wall, [], [{ k: 'quiet' }]);
  for (const k of ['containers', 'adblock']) state.sources[k] = { ok: false, at: new Date(wall - 9 * 60000).toISOString().slice(0, 19) + 'Z', error: key };
  const rec = run('http://192.0.2.5:8080/', 'dev', { now: wall, state, els, world: WORLD([]), display: { clock: 24 } }), tick = rec.intervals.find(([, ms]) => ms === 1000)[0];
  await settled();
  const first = els.quiet.textContent; rec.wall += 8000; tick(); const second = els.quiet.textContent; rec.wall += 8000; tick();
  assert.deepEqual([first, second].sort(), ['Ad blocker: key refused', 'Docker: key refused']);
  assert.equal(els.quiet.textContent, first);
  // a source read again at each report, and failing each time, counts from the first
  const els2 = readEls(), live = liveState(wall, [], [{ k: 'quiet' }]), iso = ms => new Date(ms).toISOString().slice(0, 19) + 'Z';
  const report = ms => { live.generated_at = iso(ms); live.sources.adblock = { ok: false, at: iso(ms), error: key }; };
  report(wall);
  const page = run('http://192.0.2.5:8080/', 'dev', { now: wall, state: live, els: els2, world: WORLD([]), display: { clock: 24 } }), said = [];
  await settled();
  for (const min of [0, 4, 6]) {
    if (min) { page.wall = wall + min * 60000; report(page.wall); const polls = page.timers.filter(([, ms]) => ms === 5000); polls[polls.length - 1][0](); await settled(); }
    said.push(els2.quiet.textContent);
  }
  assert.deepEqual(said, ['', '', 'Ad blocker: key refused']);
  assert.equal(await shown({ adblock: [9, key] }, [{ id: 'disk_full', level: 'warning', since: '2026-12-03T13:00:00Z', headline: 'DISK', detail: 'd' }]), '');
});

test('the calm lines are fitted each to its box when shown, again on a resize, and again when a font finishes loading', async () => {
  const wall = Date.UTC(2026, 11, 3, 14, 5), els = readEls(100), calls = [], fonts = { ready: [], loading: [] };
  const docFonts = { ready: { then: f => fonts.ready.push(f) }, addEventListener: (type, f) => { if (type === 'loadingdone') fonts.loading.push(f); } };
  const rec = run('http://192.0.2.5:8080/', 'dev', { now: wall, state: liveState(wall, [], PARTS), els, world: WORLD(calls), fonts: docFonts, display: { clock: 24 } });
  await settled();
  // the fixture's reading of 14:00: the day with the sunset at 15:53, then the readings; the rain
  // is the readout's alone
  const full = [dateOf(wall) + ' · SUNSET ' + hm('2026-12-03T15:53:00Z'), '212W · 68% tank', ''];
  assert.deepEqual(lines(els), full);
  assert.ok(!lines(els).join(' ').includes('RAIN'), 'no weather on the calm lines');
  // the fit is set for a resize, for the fonts' first load and for every load after it
  assert.equal((rec.listeners.resize || []).length, 1);
  assert.deepEqual([fonts.ready.length, fonts.loading.length], [1, 1]);
  assert.ok(rec.listeners.resize[0] === fonts.ready[0] && fonts.ready[0] === fonts.loading[0], 'the same fit');
  // narrower boxes, as a resize or a wider font leaves them: whole parts dropped from the end, each line to its own box
  for (const k of ['day', 'readings', 'quiet']) els[k].clientWidth = 12;
  calls.length = 0;
  rec.listeners.resize[0]();
  assert.deepEqual(lines(els), [full[0].split(' · ')[0], '212W', '']);
  const day = calls.filter(c => c[0] === 'day').map(c => c[1]);
  assert.deepEqual(day.slice(0, 3), [undefined, 51, 50], 'the whole line first, then a character fewer each time');
  // the boxes wider again, when the font comes: the whole lines back
  for (const k of ['day', 'readings', 'quiet']) els[k].clientWidth = 100;
  fonts.loading[0]();
  assert.deepEqual(lines(els), full);
  // the source fits the lines on each show, and the headline against the whole corner
  assert.match(MAIN, /hl\.textContent = t\.hl; if \(!t\.hl\) \{ quietSrc = t\.quiet; fitQuiet\(\); \}/);
  assert.match(MAIN, /row\.clientWidth - corner\.offsetWidth - row\.clientWidth \* \.04;/);
});

test('the headline is fitted beside the clock, and in an upright window, where the clock stands below it, to the whole width', () => {
  const size = (stacked, width) => {
    const hl = { style: {}, offsetWidth: width, parentElement: { clientWidth: 360 }, closest: () => ({ clientWidth: 400 }) };
    run('http://192.0.2.5:8080/?demo', 'dev', { els: { hl, corner: { offsetWidth: 184 } }, style: () => ({ display: stacked ? 'contents' : 'flex', fontSize: '40px', getPropertyValue: () => '' }) });
    return hl.style.fontSize;
  };
  // 400 wide, the corner 184 and 16 between: 200 for the headline
  assert.deepEqual([size(false, 200), size(false, 400)], ['', '20px']);
  assert.deepEqual([size(true, 360), size(true, 400)], ['', '36px']);
  // the layout it reads is display.css's, in an upright window alone
  const css = fs.readFileSync(path.join(WEB, 'css/display.css'), 'utf8'), at = css.indexOf('@container (orientation: portrait)');
  assert.ok(at > 0);
  assert.match(css.slice(at), /\.hrow \{ display: contents; \}/);
  assert.doesNotMatch(css.slice(0, at), /\.hrow \{[^}]*display: contents/);
});

test('the night shows the calm lines in its dim colours with no headline, but for a badge, a check that borrows it and a stream over it', async () => {
  const wall = Date.UTC(2026, 11, 3, 14, 5);
  const cond = (id, level, extra) => Object.assign({ id, level, since: '2026-12-03T13:00:00Z', headline: id === 'night' ? 'NIGHT' : id.toUpperCase(), detail: 'quiet hours until 07:00' }, extra);
  const shown = async (conditions, bad) => {
    const { els } = wallEls(), state = liveState(wall, conditions, PARTS);
    if (bad) state.sources.containers = { ok: false, at: '2026-12-03T13:00:00Z', error: 'timed out' };
    const rec = run('http://192.0.2.5:8080/', 'dev', { now: wall, state, els, world: WORLD([]), display: { clock: 24 } });
    await settled();
    return { words: words(els), lines: lines(els), read: els.read.textContent, w: rec.KW.engine.input.w };
  };
  // the night alone: the calm lines, dim, the knight asleep in its scene, the readout as any calm screen's
  const calm = await shown([cond('night', 'sleep')]);
  assert.deepEqual(calm.words.slice(2), ['st-sleep', true]);
  assert.equal(calm.words[0], '');
  assert.ok(calm.lines[0].startsWith(dateOf(wall)), calm.lines.join(' | '));
  assert.deepEqual([calm.read, calm.w.id, calm.w.st], ['7° · NOW_RAIN UNTIL ' + hm('2026-12-03T15:00:00Z'), 'night', 'sleep']);
  // a source that fails overnight is named
  assert.equal((await shown([cond('night', 'sleep')], true)).lines[2], 'Docker: service down');
  // the night put above a warning: its headline, since the badge would otherwise be hidden
  const over = await shown([cond('night', 'sleep'), cond('disk_full', 'warning')]);
  assert.deepEqual([over.words, over.lines], [['NIGHT', 'quiet hours until 07:00', 'st-sleep', false], ['', '', '']]);
  // a check that borrows the night keeps its own headline
  const lamp = await shown([cond('check:lamp', 'sleep', { as: 'night', headline: 'LAMP ON', detail: 'hall lamp at 3%' })]);
  assert.deepEqual([lamp.words, lamp.read], [['LAMP ON', 'hall lamp at 3%', 'st-sleep', false], '7° · NOW_RAIN UNTIL ' + hm('2026-12-03T15:00:00Z')]);
  // a stream at night: the stream's headline, the knight asleep with the set playing
  const stream = await shown([cond('streaming', 'quiet'), cond('night', 'sleep')]);
  assert.deepEqual([stream.words[0], stream.words[3], stream.w.night], ['STREAMING', false, true]);
});

test('the calm lines need a live report: no date under NO SIGNAL, and NOTHING IS WATCHED with no source or the weather alone', async () => {
  const wall = Date.UTC(2026, 11, 3, 14, 5);
  const live = async (edit, o = {}) => {
    const { els } = wallEls(), state = liveState(wall, [], PARTS);
    edit(state);
    const rec = run('http://192.0.2.5:8080/' + (o.hash || ''), 'dev', { now: o.now || wall, els, respond: () => ({ ok: true, json: async () => state }), world: WORLD([]), display: Object.assign({ clock: 24 }, o.display) });
    await settled();
    return { els, rec, state };
  };
  // a stale report at load: NO SIGNAL, and no date
  const stale = await live(() => {}, { now: wall + 600 * 1000 });
  assert.deepEqual([words(stale.els)[0], lines(stale.els)], ['NO SIGNAL', ['', '', '']]);
  // live, then stale: the lines go with the calm
  const was = await live(() => {});
  assert.notEqual(lines(was.els)[0], '');
  was.rec.wall += 600 * 1000; was.rec.poll(); await settled();
  assert.deepEqual([words(was.els)[0], lines(was.els)], ['NO SIGNAL', ['', '', '']]);
  // nothing watched: no source at all, or the weather alone; one more and it goes
  const NOTHING = 'NOTHING IS WATCHED';
  assert.equal(lines((await live(st => { st.sources = {}; })).els)[2], NOTHING);
  assert.equal(lines((await live(st => { st.sources = { weather: { ok: true, at: '2026-12-03T14:02:31Z', error: '' } }; })).els)[2], NOTHING);
  assert.equal(lines((await live(st => { st.sources = { weather: { ok: true, at: '2026-12-03T14:02:31Z', error: '' }, backup: { ok: true, at: '2026-12-03T14:05:00Z', error: '' } }; })).els)[2], '');
  assert.equal(lines((await live(st => { st.sources = {}; st.quiet_parts = [{ k: 'quiet' }]; }, { display: { server_details: true } })).els)[2], NOTHING);
});

test('Server details brings the server\'s line back under the calm two, sd= at the address\'s level', async () => {
  const wall = Date.UTC(2026, 11, 3, 14, 5);
  assert.deepEqual([run('http://192.0.2.5:8080/#sd=on').hooks.display.server_details, run('http://192.0.2.5:8080/#sd=off').hooks.display.server_details,
    run('http://192.0.2.5:8080/').hooks.display.server_details, run('http://192.0.2.5:8080/#sd=1').hooks.display.server_details], [true, false, undefined, '1']);
  const third = async (display, bad) => {
    const els = readEls(), state = liveState(wall, [], PARTS.concat([{ k: 'up', n: '29' }]));
    if (bad) state.sources.containers = { ok: false, at: '2026-12-03T13:00:00Z', error: 'HTTP 401: credentials refused' };
    run('http://192.0.2.5:8080/', 'dev', { now: wall, state, els, world: WORLD([]), display });
    await settled();
    return lines(els)[2];
  };
  assert.equal(await third({ clock: 24 }), '');
  assert.equal(await third({ clock: 24, server_details: false }), '');
  assert.equal(await third({ clock: 24, server_details: true }), 'QUIET · BACKUP 03:12 · UP');
  assert.equal(await third({ clock: 24, server_details: true }, true), 'Docker: key refused · BACKUP 03:12 · UP');
  assert.equal(await third({ clock: 24 }, true), 'Docker: key refused');
});

test('the calm lines are written again within a second of a change in their words: midnight, the sun and the end of a spell', async () => {
  const wall = new Date(2026, 11, 3, 23, 59, 58).getTime(), els = readEls(), state = liveState(wall, [], PARTS);
  state.facts.weather.at = new Date(2026, 11, 3, 23, 45).toISOString().slice(0, 19) + 'Z';
  state.facts.weather.rain = null; state.facts.weather.spells = [];
  const rec = run('http://192.0.2.5:8080/', 'dev', { now: wall, state, els, world: WORLD([]), display: { clock: 24 } });
  await settled();
  assert.ok(lines(els)[0].startsWith(dateOf(wall)));
  const written = [];
  const day = els.day;
  let text = day.textContent;
  Object.defineProperty(day, 'textContent', { get: () => text, set: v => { written.push(v); text = v; } });
  rec.wall += 1000; rec.second();
  assert.deepEqual(written, [], 'the same words are not written again');
  rec.wall += 2000; rec.second();
  assert.ok(text.startsWith(dateOf(rec.wall)) && dateOf(rec.wall) !== dateOf(wall), text);
});

test('on the website\'s copy the review bar is hidden, and a tap does not bring it, unless the address has bar=1', () => {
  const bar = (hash, visitors) => { const { opts, hooks } = run('https://example.test/demo/?demo' + hash, 'abc123def456', { visitors }).KW; return [opts.bar, hooks.review, hooks.visitors]; };
  // a value the demo does not know is as none
  for (const odd of ['#bar=x', '#bar=', '#bar=DEV', '#bar=2']) assert.deepEqual([bar(odd, true), bar(odd, false)], [['0', false, true], ['1', true, false]], odd);
  assert.deepEqual(bar('', true), ['0', false, true]);
  assert.deepEqual(bar('#demo=1&bar=0', true), ['0', false, true], 'the frame on the home page');
  for (const row of ['dev', 'sky']) assert.deepEqual(bar('#bar=' + row, true), [row, false, true], row);
  assert.deepEqual(bar('#bar=1', true), ['1', true, true]);
  // every other copy, the repository's own and a server's, as ever
  assert.deepEqual([bar(''), bar('#bar=0')], [['1', true, false], ['0', true, false]]);
});

// ---- The waiting screen, NO SIGNAL at load, and the hint of the hold ---------------------------------

/* The page's elements for the words over the scene, readEls's with the headline and the detail, and
   tap(), a real tap on the display. */
function wallEls() {
  const els = readEls(100), clicks = [];
  els.surface.addEventListener = (type, fn) => { if (type === 'click') clicks.push(fn); };
  Object.assign(els, { hl: { textContent: '' }, sub: { textContent: '' } });
  return { els, tap: () => clicks.forEach(f => f({ isTrusted: true })) };
}
const NOT_FOUND = { ok: false, status: 404, json: async () => ({}) };
const words = els => [els.hl.textContent, els.sub.textContent, els.surface.className.split(' ')[0], els.surface.className.includes('quiet')];

test('served with no state file the page waits in amber over the idle scene, never the demo, and goes live with no reload', async () => {
  const wall = Date.UTC(2026, 11, 3, 14, 5), { els } = wallEls(), demo = { started: 0 };
  let answer = NOT_FOUND;
  const rec = run('http://192.0.2.5:8080/', 'dev', { now: wall, els, respond: () => answer, world: WORLD([]), display: { clock: 24 }, demo: { start() { demo.started += 1; } } });
  await settled();
  assert.deepEqual(words(els), ['WAITING', 'for the collector\'s first report', 'st-warn', false]);
  assert.equal(rec.mounted.info().mode, 'wait');
  // the plain idle scene: no devices, no television, no readings in the corner
  const input = rec.KW.engine.input;
  assert.deepEqual([input.w.id, input.devices.length, input.tv, els.read.textContent], ['idle', 0, false, '']);
  // a fetch that fails, and one cut off while its body is read, wait too
  for (const bad of [{ ok: false, json: async () => null }, { ok: true, json: async () => { throw new TypeError('network'); } }]) {
    answer = bad;
    rec.poll(); await settled();
    assert.equal(els.hl.textContent, 'WAITING');
  }
  assert.equal(demo.started, 0, 'the demo never starts');
  // the first good file: live at once, with no reload
  // no date and no calm line while it waits
  assert.deepEqual(lines(els), ['', '', '']);
  answer = { ok: true, json: async () => liveState(wall, [], PARTS) };
  rec.poll(); await settled();
  assert.deepEqual(words(els), ['', 'for the collector\'s first report', 'st-ok', true]);
  assert.deepEqual(lines(els).map(t => t.split(' · ')[0]), [dateOf(wall), '212W', '']);
  assert.deepEqual([rec.mounted.info().mode, rec.reloads, demo.started], ['live', 0, 0]);
});

test('reloaded while the collector is stopped, the page shows NO SIGNAL with the file\'s own age, never the demo', async () => {
  const wall = Date.UTC(2026, 11, 3, 14, 5), { els } = wallEls(), demo = { started: 0 };
  const stale = liveState(wall - (7 * 60 + 5) * 1000, [], PARTS);
  const rec = run('http://192.0.2.5:8080/', 'dev', { now: wall, els, respond: () => ({ ok: true, json: async () => stale }), world: WORLD([]), display: { clock: 24 }, demo: { start() { demo.started += 1; } } });
  await settled();
  assert.deepEqual(words(els), ['NO SIGNAL', 'collector silent for 7 min', 'st-crit', false]);
  assert.equal(demo.started, 0);
  // an unknown schema at load: NO SIGNAL as well
  const { els: e2 } = wallEls(), later = Object.assign(liveState(wall - 125 * 1000, [], PARTS), { schema: 2 });
  run('http://192.0.2.5:8080/', 'dev', { now: wall, els: e2, respond: () => ({ ok: true, json: async () => later }), world: WORLD([]), display: { clock: 24 } });
  await settled();
  assert.deepEqual(words(e2), ['NO SIGNAL', 'the collector\'s report is of another version', 'st-crit', false]);
  // from disk or with ?demo, the demo still starts, and asks nothing
  for (const href of ['file:///srv/kw/web/index.html', 'http://192.0.2.5:8080/?demo', 'https://knightwatcher.io/demo/?demo#demo=1&bar=0']) {
    const d = { started: 0 }, r = run(href, 'dev', { demo: { start() { d.started += 1; } } });
    assert.equal(d.started, 1, href);
    assert.ok(!r.fetched.includes('data/state.json'), href);
  }
});

test('a fetched file the page cannot use is NO SIGNAL with its reason, and the status page hears of every answer', async () => {
  const wall = Date.UTC(2026, 11, 3, 14, 5), notJson = { ok: true, json: async () => { throw new SyntaxError('not JSON'); } };
  const plain = v => JSON.parse(JSON.stringify(v)), of = file => ({ ok: true, json: async () => file }), good = liveState(wall, [], PARTS);
  const CANNOT = ['NO SIGNAL', 'the collector\'s report cannot be read', 'st-crit', false], OTHER = ['NO SIGNAL', 'the collector\'s report is of another version', 'st-crit', false];
  // at load: not JSON, or JSON that breaks the contract
  for (const bad of [notJson, of([]), of(Object.assign({}, good, { interval_s: 0 }))]) {
    const { els } = wallEls(), rec = run('http://192.0.2.5:8080/', 'dev', { now: wall, els, respond: () => bad, world: WORLD([]), display: { clock: 24 } });
    await settled();
    assert.deepEqual(words(els), CANNOT);
    const { kind, problem } = rec.mounted.info().last;
    assert.deepEqual([kind, problem], ['silent', 'malformed']);
  }
  // after a good file: held while that one is young, as a failed fetch is, and the status page told
  const { els } = wallEls();
  let answer = of(good);
  const rec = run('http://192.0.2.5:8080/', 'dev', { now: wall, els, respond: () => answer, world: WORLD([]), display: { clock: 24 } });
  assert.equal(rec.mounted.info().last, null);
  await settled();
  assert.equal(rec.mounted.info().last.kind, 'live');
  for (const [bad, problem] of [[notJson, 'malformed'], [NOT_FOUND, 'unreachable']]) {
    answer = bad;
    rec.poll(); await settled();
    assert.equal(els.hl.textContent, '');
    assert.deepEqual(plain(rec.mounted.info().last), { kind: 'hold', problem, at: null });
  }
  // an unknown schema after it: at once, though the collector is writing
  answer = of(Object.assign({}, good, { schema: 2 }));
  rec.poll(); await settled();
  assert.deepEqual(words(els), OTHER);
  // a file that has gone stale: the last valid view still there for the status page, beside the answer
  answer = of(liveState(wall - 600 * 1000, [], PARTS));
  rec.poll(); await settled();
  assert.deepEqual([words(els)[0], rec.mounted.info().last.problem, rec.mounted.info().view.generatedAt], ['NO SIGNAL', 'stale', wall]);
});

test('a tap shows how to reach the settings for a minute, over the calm lines or in the waiting screen\'s, never over a condition, and never once opened', async () => {
  const wall = Date.UTC(2026, 11, 3, 14, 5), HINT = 'HOLD ANYWHERE FOR SETTINGS';
  let opened = false, answer = { ok: true, json: async () => liveState(wall, [], PARTS) };
  const { els, tap } = wallEls();
  const rec = run('http://192.0.2.5:8080/', 'dev', { now: wall, els, respond: () => answer, world: WORLD([]), display: { clock: 24 }, opened: () => opened });
  await settled();
  const calm = lines(els);
  assert.ok(calm[0].startsWith(dateOf(wall)) && calm[1], calm.join(' | '));
  // the hint takes the first line, the others away for its minute
  tap();
  assert.deepEqual(lines(els), [HINT, '', '']);
  rec.perf = 59000; rec.second();
  assert.deepEqual(lines(els), [HINT, '', '']);
  rec.perf = 60001; rec.second();
  assert.deepEqual(lines(els), calm, 'gone after a minute');
  // a condition's headline and detail stay as they are
  answer = { ok: true, json: async () => liveState(wall, [{ id: 'disk_full', level: 'warning', since: '2026-12-03T13:00:00Z', headline: 'VAULT FULL', detail: '/data 97%' }], PARTS) };
  rec.poll(); await settled();
  tap(); rec.second();
  assert.deepEqual(words(els), ['VAULT FULL', '/data 97%', 'st-warn', false]);
  // once the settings have been opened on this display, a tap shows nothing
  answer = { ok: true, json: async () => liveState(wall, [], PARTS) };
  rec.poll(); await settled();
  opened = true; rec.perf = 100000; tap(); rec.second();
  assert.deepEqual(lines(els), calm);
  // the waiting screen takes it in its second line, and gives it back after the minute
  const w = wallEls();
  const waiting = run('http://192.0.2.5:8080/', 'dev', { now: wall, els: w.els, respond: () => NOT_FOUND, world: WORLD([]), display: { clock: 24 }, opened: () => false });
  await settled();
  w.tap();
  assert.deepEqual(words(w.els), ['WAITING', HINT, 'st-warn', false]);
  waiting.perf = 60001; waiting.second();
  assert.deepEqual(words(w.els), ['WAITING', 'for the collector\'s first report', 'st-warn', false]);
});

test('tu= sets the temperature\'s unit, and the demo\'s tc=, rn=, rd= and rg= are read, a bad one warned, with nothing asked of the server', () => {
  assert.equal(run('http://192.0.2.5:8080/#tu=c').hooks.display.temperature, 'celsius');
  assert.equal(run('http://192.0.2.5:8080/#tu=f').hooks.display.temperature, 'fahrenheit');
  assert.equal(run('http://192.0.2.5:8080/').hooks.display.temperature, undefined);
  // a value it does not know goes to the settings as it is, which refuse it with a line
  assert.equal(run('http://192.0.2.5:8080/#tu=k').hooks.display.temperature, 'k');
  const rec = run('https://knightwatcher.io/demo/?demo#demo=1&bar=0&tc=-3.6&rn=sleet:23:00&rd=212W,68%25%20tank&rg=1&tu=f&wc=56');
  assert.deepEqual(JSON.parse(JSON.stringify(rec.KW.hooks.readings)), { temp: -3.6, rain: { k: 'sleet', at: '23:00' }, spells: [{ k: 'sleet', from: '23:00', until: null }], texts: ['212W', '68% tank'], rg: true, code: 56 });
  assert.equal(rec.KW.opts.rg, '1');
  assert.equal(rec.hooks.display.temperature, 'fahrenheit');
  assert.deepEqual(rec.warned, []);
  assert.deepEqual(api(rec), []);
  assert.ok(!rec.fetched.includes('data/state.json'));
  assert.equal(rec.connected, 0);
  // none given: none read, and the Readings group off
  const none = run('https://knightwatcher.io/demo/?demo#demo=1');
  assert.deepEqual(JSON.parse(JSON.stringify(none.KW.hooks.readings)), { temp: null, rain: null, spells: null, texts: null, rg: null, code: null });
  assert.equal(none.KW.opts.rg, '');
  const bad = run('https://knightwatcher.io/demo/?demo#tc=hot&rn=hail:18:00&rd=a,b,c,d,e&rg=yes');
  assert.deepEqual(JSON.parse(JSON.stringify(bad.KW.hooks.readings)), { temp: null, rain: null, spells: null, texts: null, rg: null, code: null });
  assert.equal(bad.warned.length, 4, bad.warned.join('\n'));
  assert.ok(['tc= "hot"', 'rn= "hail:18:00"', 'rd= "a,b,c,d,e"', 'rg= "yes"'].every((w, i) => bad.warned[i].includes(w)), bad.warned.join('\n'));
});

// ---- The decorations' hook ------------------------------------------------------------------------

/* Runs main.js at href with a store in the world world, its saved keep keep, and returns the calls
   main.js made to KW.world.useKeep, each [world, entry, only], with the console's warnings. */
function keepCalls(href, world, keep) {
  const calls = [];
  const rec = run(href, 'dev', { world: { useKeep: (w, e, only) => { calls.push(JSON.parse(JSON.stringify([w, e, only]))); return false; } }, display: { clock: 24 },
    store: Object.assign({ world: { id: world } }, keep === undefined ? {} : { keep }) });
  return { calls, warned: rec.warned, mounted: rec.mounted };
}

test('without dc= the layout is the world\'s own: its entry of the saved keep where the store holds one, the default under it', () => {
  assert.deepEqual(keepCalls('http://192.0.2.5:8080/', 'medieval').calls, [['medieval', null, false]]);
  const entry = { placed: { camp: { decor2: 'kw.medieval/lantern' } }, away: ['kw.medieval/shield'] };
  assert.deepEqual(keepCalls('http://192.0.2.5:8080/', 'medieval', { medieval: entry, 'kw.example/world.forest': { placed: {} } }).calls, [['medieval', entry, false]]);
  assert.deepEqual(keepCalls('http://192.0.2.5:8080/', 'kw.example/world.forest', { medieval: entry }).calls, [['kw.example/world.forest', null, false]]);
});

test('dc=none places nothing, and dc=<scene>.<place>:<decoration> exactly those, by long name, whatever is saved', () => {
  const saved = { medieval: { placed: { camp: { decor2: 'kw.medieval/lantern' } } } };
  assert.deepEqual(keepCalls('http://192.0.2.5:8080/#t=0&dc=none', 'medieval', saved).calls, [['medieval', { placed: {} }, true]]);
  // a decoration by its id is the world's pack's, and may repeat; a scene of another pack keeps its dots
  const full = 'camp.decor1:horn,camp.decor2:shield,cellar.decor1:lantern,court.decor1:kw.medieval/hanging,court.decor2:hanging,kw.example/scene.glade.decor1:kw.example/urn';
  const got = keepCalls('http://192.0.2.5:8080/#is=camp&dc=' + full + '&t=0', 'medieval', saved);
  assert.deepEqual(got.calls, [['medieval', { placed: {
    camp: { decor1: 'kw.medieval/horn', decor2: 'kw.medieval/shield' }, cellar: { decor1: 'kw.medieval/lantern' },
    court: { decor1: 'kw.medieval/hanging', decor2: 'kw.medieval/hanging' }, 'kw.example/scene.glade': { decor1: 'kw.example/urn' } } }, true]]);
  assert.deepEqual(got.warned, []);
  // in another world, an id is that world's pack's
  assert.deepEqual(keepCalls('http://192.0.2.5:8080/#dc=kw.example/scene.glade.decor1:urn', 'kw.example/world.forest').calls,
    [['kw.example/world.forest', { placed: { 'kw.example/scene.glade': { decor1: 'kw.example/urn' } } }, true]]);
  // written escaped, as a browser may give it
  assert.deepEqual(keepCalls('http://192.0.2.5:8080/#dc=camp.decor1%3Ahorn%2Cyard.decor2%3Ahanging', 'medieval').calls,
    [['medieval', { placed: { camp: { decor1: 'kw.medieval/horn' }, yard: { decor2: 'kw.medieval/hanging' } } }, true]]);
});

test('a dc= item without a scene, a place and a decoration is left out with a line, and the rest kept', () => {
  const got = keepCalls('http://192.0.2.5:8080/#dc=camp:horn,camp.decor1,.decor1:horn,camp.:horn,camp.decor1:,yard.decor2:hanging', 'medieval');
  assert.deepEqual(got.calls, [['medieval', { placed: { yard: { decor2: 'kw.medieval/hanging' } } }, true]]);
  assert.deepEqual(got.warned, ['camp:horn', 'camp.decor1', '.decor1:horn', 'camp.:horn', 'camp.decor1:'].map(i => 'knightwatcher: dc=' + i + ' is ignored: it is not <scene>.<place>:<decoration>'));
  // dc= with nothing in it places nothing, as dc=none does
  assert.deepEqual(keepCalls('http://192.0.2.5:8080/#dc=', 'medieval').calls, [['medieval', { placed: {} }, true]]);
});

test('the Decorate page\'s hooks: ds= its scene, dp= the item chosen, dg=<decoration>:<x>,<y> the item held mid-drag', () => {
  const plain = v => JSON.parse(JSON.stringify(v));
  assert.deepEqual(plain(keepCalls('http://192.0.2.5:8080/#set=decorate&ds=cellar&dp=hanging', 'medieval').mounted.decorate), { scene: 'cellar', pick: 'hanging', drag: null });
  assert.deepEqual(plain(keepCalls('http://192.0.2.5:8080/#set=decorate&ds=camp&dg=horn:480,690', 'medieval').mounted.decorate), { scene: 'camp', drag: { id: 'horn', x: 480, y: 690 } });
  assert.deepEqual(plain(keepCalls('http://192.0.2.5:8080/#dg=kw.medieval/candle:-20,300', 'medieval').mounted.decorate.drag), { id: 'kw.medieval/candle', x: -20, y: 300 });
  // a dg= that is not <decoration>:<x>,<y> holds nothing
  for (const dg of ['horn', 'horn:480', 'horn:a,b', ':480,690']) assert.equal(keepCalls('http://192.0.2.5:8080/#dg=' + dg, 'medieval').mounted.decorate.drag, null, dg);
});

// ---- The realm's hooks -----------------------------------------------------------------------------

/* Runs main.js at href, and returns what it gave KW.world.useRealm and the realm it gave useKeep,
   with the console's warnings and what it gave the settings screen. */
function realmCalls(href, demo) {
  const figures = [], realms = [];
  const rec = run(href, 'dev', { demo, display: { clock: 24 }, store: { world: { id: 'medieval' } }, world: {
    useRealm: r => { figures.push(JSON.parse(JSON.stringify(r))); return false; },
    useKeep: (w, e, only, realm) => { realms.push(realm === undefined ? undefined : JSON.parse(JSON.stringify(realm))); return false; } } });
  return { figures, realms, warned: rec.warned, mounted: rec.mounted, hooks: rec.KW.hooks };
}

test('rp= sets the purse and the tally from it, ro= what is owned and rk= the knight\'s placements; rp=off turns the realm off', () => {
  const got = realmCalls('http://192.0.2.5:8080/#t=0&rp=12480&ro=tankard,kw.example/urn&rk=camp:decor2:birdcage,battlement:decor1:kw.medieval/tankard');
  assert.deepEqual(got.figures.pop(), { total: '12,480', rate: '+14/h', met: null });
  const r = got.realms.pop();
  assert.deepEqual([r.on, r.purse, r.owned, r.knight], [true, 12480, ['kw.medieval/tankard', 'kw.example/urn'],
    { medieval: { camp: { decor2: 'kw.medieval/birdcage' }, battlement: { decor1: 'kw.medieval/tankard' } } }]);
  assert.deepEqual(got.warned, []);
  // a purse past five figures is written short
  assert.equal(realmCalls('http://192.0.2.5:8080/#rp=240000').figures.pop().total, '240k');
  // off: no figures, and a realm the keep reads as off, which owns nothing with no realm under it,
  // whatever ro= says
  const off = realmCalls('http://192.0.2.5:8080/#rp=off&ro=tankard');
  assert.deepEqual([off.figures.pop(), off.realms.pop()], [null, { on: false, owned: [], knight: {}, trophies: [] }]);
  // without a hook and with no state file yet, no realm at all
  const none = realmCalls('http://192.0.2.5:8080/');
  assert.deepEqual([none.figures.pop(), none.realms.pop()], [null, null]);
});

test('with the realm off in a live state file the keep hears what is owned, earned and placed, at once as it goes off and on each change, and no figures; rp=off does the same to a realm that is on', async () => {
  const wall = Date.UTC(2026, 11, 3, 14, 5), state = liveState(wall, [], PARTS), figures = [], realms = [];
  const world = Object.assign(WORLD([]), { useRealm: r => { figures.push(r === null ? null : r.total); return false; },
    useKeep: (w, e, only, realm) => { realms.push(realm ? JSON.parse(JSON.stringify(realm)) : realm); return false; } });
  const o = { now: wall, state, els: readEls(), world, display: { clock: 24 }, store: { world: { id: 'medieval' } } };
  const rec = run('http://192.0.2.5:8080/', 'dev', o);
  // the state file as it stands, read again
  const poll = async () => { for (const [f] of rec.timers.splice(0)) { try { f(); } catch (e) { /* a stand-in may refuse */ } } await settled(); return [figures.at(-1), realms.at(-1)]; };
  await settled();
  const { owned, knight, trophies } = state.realm;
  assert.ok(owned.length && Object.keys(knight).length && trophies.length);
  assert.deepEqual([figures.at(-1), realms.at(-1).on, realms.at(-1).owned], ['412', true, owned]);
  state.realm = { on: false, owned, knight, trophies };
  realms.push('before');
  const off = await poll();
  // the same items in the same places: the keep is not told again, and the tally goes
  assert.deepEqual(off, [null, 'before']);
  assert.deepEqual(JSON.parse(JSON.stringify(rec.mounted.realm())), { on: false, owned, knight, trophies });
  state.realm = { on: false, owned: owned.slice(0, 1), knight: {}, trophies };
  assert.deepEqual(await poll(), [null, { on: false, owned: owned.slice(0, 1), knight: {}, trophies }]);
  // one trophy fewer, and the same items: the keep is told
  state.realm = { on: false, owned: owned.slice(0, 1), knight: {}, trophies: trophies.slice(1) };
  assert.deepEqual(await poll(), [null, { on: false, owned: owned.slice(0, 1), knight: {}, trophies: trophies.slice(1) }]);
  // a collector that says nothing of what is owned or earned: nothing bought or earned is drawn
  state.realm = { on: false };
  assert.deepEqual(await poll(), [null, { on: false, owned: [], knight: {}, trophies: [] }]);
  // a page opened with the realm off already
  state.realm = { on: false, owned, knight, trophies };
  run('http://192.0.2.5:8080/', 'dev', o); await settled();
  assert.deepEqual([figures.at(-1), realms.at(-1)], [null, { on: false, owned, knight, trophies }]);
  // rp=off over a realm that is on
  state.realm = liveState(wall, [], PARTS).realm;
  run('http://192.0.2.5:8080/#rp=off', 'dev', o); await settled();
  assert.deepEqual([figures.at(-1), realms.at(-1)], [null, { on: false, owned, knight, trophies }]);
});

test('bm= and bt= say how many creatures are met and trophies earned and turn the realm on, cp= and rl= hold the creatures; a value that cannot be read is ignored with a line', () => {
  // the demo's order, as demo.js gives it
  const demo = { bestiary: (met, earned) => ({ since: null, met: ['goblin', 'fly', 'rat', 'ghost', 'troll', 'crow'].slice(0, met).map(id => ({ id })), ahead: PACK.MILESTONES.slice(earned).map(id => ({ id })) }),
    trophies: n => PACK.MILESTONES.slice(0, n).map(id => ({ id })) };
  const got = realmCalls('http://192.0.2.5:8080/#t=0&bm=3&bt=2&cp=off:750&rl=4', demo);
  assert.deepEqual(got.figures.pop().met, 3);
  const r = got.realms.pop();
  assert.equal(r.on, true);
  assert.deepEqual([r.bestiary.met.map(e => e.id), r.trophies.map(e => e.id), r.bestiary.ahead.length], [['goblin', 'fly', 'rat'], ['goblin.1', 'stream.1'], 11]);
  assert.deepEqual(JSON.parse(JSON.stringify([got.hooks.stage, got.hooks.rats])), [{ phase: 'off', ms: 750 }, 4]);
  assert.deepEqual(got.warned, []);
  const bad = realmCalls('http://192.0.2.5:8080/#t=0&bm=7&bt=14&cp=loop&rl=9');
  assert.deepEqual(bad.warned, ['knightwatcher: cp=loop is ignored: it is not <on, loop or off>:<ms>', 'knightwatcher: rl=9 is ignored: it is not a whole number from 1 to 5',
    'knightwatcher: bm=7 is ignored: it is not a whole number from 0 to 6', 'knightwatcher: bt=14 is ignored: it is not a whole number from 0 to 13']);
  assert.deepEqual([bad.figures.pop(), bad.realms.pop(), bad.hooks.stage, bad.hooks.rats], [null, null, null, null]);
  // a whole number alone, and nothing after the ms
  const odd = realmCalls('http://192.0.2.5:8080/#t=0&cp=loop:700x&rl=2.5');
  assert.deepEqual(odd.warned, ['knightwatcher: cp=loop:700x is ignored: it is not <on, loop or off>:<ms>', 'knightwatcher: rl=2.5 is ignored: it is not a whole number from 1 to 5']);
  assert.deepEqual([odd.hooks.stage, odd.hooks.rats], [null, null]);
  // rp=off stays off, whatever they say
  assert.equal(realmCalls('http://192.0.2.5:8080/#rp=off&bm=3&bt=2', demo).realms.pop().on, false);
});

test('tn= holds the trophy being hung at a moment and turns the realm on; what is no moment is ignored with a line', () => {
  const demo = { bestiary: () => ({ since: null, met: [], ahead: [] }), trophies: () => [] };
  for (const [v, ms] of [['0', 0], ['420', 420], ['1300', 1300]]) {
    const got = realmCalls('http://192.0.2.5:8080/#t=0&tn=' + v, demo);
    assert.deepEqual([got.hooks.hang, got.realms.pop().on, got.warned], [ms, true, []]);
  }
  for (const v of ['-1', '10000', '4.2', 'now']) {
    const bad = realmCalls('http://192.0.2.5:8080/#t=0&tn=' + v, demo);
    assert.deepEqual([bad.hooks.hang, bad.realms.pop(), bad.warned], [null, null, ['knightwatcher: tn=' + v + ' is ignored: it is not a whole number from 0 to 9999']]);
  }
  assert.equal(realmCalls('http://192.0.2.5:8080/#t=0', demo).hooks.hang, null);
});

test('over a live realm bm= and bt= each keep the other\'s count, and the engine is told every condition that is up', async () => {
  const wall = Date.UTC(2026, 11, 3, 14, 5), M = PACK.MILESTONES, CREATURES = ['goblin', 'fly', 'rat', 'ghost', 'troll', 'crow'];
  const demo = { bestiary: (met, earned) => ({ since: null, met: CREATURES.slice(0, met).map(id => ({ id })), ahead: M.slice(earned).map(id => ({ id })) }), trophies: n => M.slice(0, n).map(id => ({ id })) };
  const up = (id, level) => ({ id, level, since: '2026-12-03T13:00:00Z', headline: id, detail: '' });
  const state = liveState(wall, [up('attack', 'critical'), up('disk_full', 'warning'), up('ssh_session', 'work')], PARTS), { bestiary, trophies } = state.realm;
  assert.ok(bestiary.met.length > 0 && trophies.length > 0);
  const live = async hash => {
    const realms = [], world = Object.assign(WORLD([]), { useRealm: () => false, useKeep: (w, e, only, realm) => { realms.push(realm ? JSON.parse(JSON.stringify(realm)) : realm); return false; } });
    const rec = run('http://192.0.2.5:8080/' + hash, 'dev', { now: wall, state, els: readEls(), world, demo, display: { clock: 24 }, store: { world: { id: 'medieval' } } });
    await settled();
    const r = JSON.parse(JSON.stringify(rec.mounted.realm()));
    return { met: r.bestiary.met.length, trophies: r.trophies.length, ahead: r.bestiary.ahead.length, acting: JSON.parse(JSON.stringify(rec.KW.engine.input.acting)) };
  };
  const same = { met: bestiary.met.length, trophies: trophies.length, ahead: M.length - trophies.length }, acting = ['attack', 'disk_full', 'ssh_session'];
  for (const n of [0, 5]) assert.deepEqual(await live('#bm=' + n), Object.assign({}, same, { met: n, acting }));
  for (const n of [0, 5]) assert.deepEqual(await live('#bt=' + n), Object.assign({}, same, { trophies: n, ahead: M.length - n, acting }));
  assert.deepEqual(await live('#bm=2&bt=4'), { met: 2, trophies: 4, ahead: M.length - 4, acting });
});

test('an rp= or rk= the page cannot read is ignored with a line; the settings screen is given the realm, whether it is served and the order', () => {
  const got = realmCalls('http://192.0.2.5:8080/#rp=lots&rk=camp:decor2,yard:decor1:banner');
  assert.deepEqual(got.warned, ['knightwatcher: rp=lots is ignored: it is not a whole number of crowns or off',
    'knightwatcher: rk=camp:decor2 is ignored: it is not <scene>:<place>:<decoration>']);
  assert.deepEqual(got.realms.pop().knight, { medieval: { yard: { decor1: 'kw.medieval/banner' } } });
  assert.equal(typeof got.mounted.realm, 'function');
  assert.equal(typeof got.mounted.buy, 'function');
  assert.equal(got.mounted.realm().knight.medieval.yard.decor1, 'kw.medieval/banner');
});

test('without dc= the settings screen is given no keep hook; with it, the page changes what dc= placed on this display alone', () => {
  assert.equal(keepCalls('http://192.0.2.5:8080/', 'medieval').mounted.keep, null);
  const saved = { medieval: { placed: { camp: { decor2: 'kw.medieval/lantern' } } } };
  const got = keepCalls('http://192.0.2.5:8080/#dc=camp.decor1:horn', 'medieval', saved);
  const hook = got.mounted.keep;
  assert.deepEqual(JSON.parse(JSON.stringify(hook.entry('medieval'))), { placed: { camp: { decor1: 'kw.medieval/horn' } } });
  // set() keeps the entry for that world and lays the scenes out again from it, the saved keep untouched
  hook.set('medieval', { placed: { yard: { decor1: 'kw.medieval/shield' } } });
  assert.deepEqual(got.calls, [['medieval', { placed: { camp: { decor1: 'kw.medieval/horn' } } }, true], ['medieval', { placed: { yard: { decor1: 'kw.medieval/shield' } } }, true]]);
  assert.deepEqual(JSON.parse(JSON.stringify(hook.entry('medieval'))), { placed: { yard: { decor1: 'kw.medieval/shield' } } });
  // another world's entry is still dc='s
  assert.deepEqual(JSON.parse(JSON.stringify(hook.entry('kw.example/world.forest'))), { placed: { camp: { decor1: 'kw.example/horn' } } });
});

// ---- The season ------------------------------------------------------------------------------------

const ST = require('../../web/js/state.js');
const MIDWINTER = { id: 'midwinter', from: '2026-12-01', to: '2027-01-01' };
/* Runs main.js at href with a world whose preset lays out the seasons laid (Midwinter alone when left
   out) and the display settings display, and records in order each call main.js made to
   KW.world.useSeason, each to useKeep and each E.invalidate(). o is run()'s, laid over these. */
function seasonCalls(href, o = {}, laid = ['midwinter'], display = {}) {
  const calls = [];
  const world = Object.assign(WORLD([]), { useRealm: () => false, seasonsOf: () => laid,
    useSeason: (id, from, to, name) => { calls.push(['season', id, from, to].concat(name ? [name] : [])); return false; }, useKeep: w => { calls.push(['keep', w]); return false; } });
  const rec = run(href, 'dev', Object.assign({ world, display: Object.assign({ clock: 24 }, display), store: { world: { id: 'medieval' } }, engine: { invalidate: () => calls.push(['invalidate']) } }, o));
  const last = () => calls.filter(c => c[0] === 'season').pop().slice(1);
  return { calls, rec, last };
}
const iso = ms => new Date(ms).toISOString().slice(0, 19) + 'Z';

test('in live mode the season is the state file\'s, laid before the layout, and the first file after midnight brings it in through settle() alone, with no E.invalidate()', async () => {
  const wall = Date.UTC(2026, 10, 30, 23, 59, 50), state = liveState(wall, [], PARTS);
  state.seasons = [];
  const got = seasonCalls('http://192.0.2.5:8080/', { now: wall, state, els: readEls() });
  await settled();
  assert.deepEqual(got.last(), [null, null, null]);
  // the collector's first poll after its midnight
  const from = got.calls.length;
  got.rec.wall = wall + 20000; state.generated_at = iso(got.rec.wall); state.seasons = [MIDWINTER];
  got.rec.poll(); await settled();
  assert.deepEqual(got.calls.slice(from), [['season', 'midwinter', '2026-12-01', '2027-01-01'], ['keep', 'medieval']]);
  // the same season in the next file, and the page's own second, change nothing
  got.rec.wall += 5000; state.generated_at = iso(got.rec.wall);
  got.rec.poll(); await settled(); got.rec.second();
  assert.equal(got.calls.length, from + 2);
  // the season over: none again, the same way
  got.rec.wall += 5000; state.generated_at = iso(got.rec.wall); state.seasons = [];
  got.rec.poll(); await settled();
  assert.deepEqual(got.calls.slice(from + 2), [['season', null, null, null], ['keep', 'medieval']]);
  // a world that lays out none, the seasons setting off, and a collector of before give none
  const none = async (laid, display, seasons) => {
    const st = liveState(wall, [], PARTS);
    if (seasons) st.seasons = seasons;
    const g = seasonCalls('http://192.0.2.5:8080/', { now: wall, state: st, els: readEls() }, laid, display);
    await settled();
    return g.last();
  };
  assert.deepEqual(await none(['midwinter'], {}, [MIDWINTER]), ['midwinter', '2026-12-01', '2027-01-01']);
  assert.deepEqual(await none([], {}, [MIDWINTER]), [null, null, null]);
  assert.deepEqual(await none(['midwinter'], { seasons: false }, [MIDWINTER]), [null, null, null]);
  assert.deepEqual(await none(['midwinter'], {}, null), [null, null, null]);
  // the first season the world lays out, when more than one is on
  assert.deepEqual(await none(['midwinter'], {}, [{ id: 'household', from: '2026-12-25', to: '2026-12-25' }, MIDWINTER]), ['midwinter', '2026-12-01', '2027-01-01']);
});

test('the demo takes its date from the sky\'s clock: Midwinter with t= alone (3 December 2026), none on a tod= in November, and within a second of the page\'s midnight with no E.invalidate()', () => {
  const demo = tod => ({ seasons: ms => ST.seasonsOn(ms), sky: () => ({ tod }) });
  assert.deepEqual(seasonCalls('file:///srv/kw/web/index.html#t=0', { demo: demo(null) }).last(), ['midwinter', '2026-12-01', '2027-01-01']);
  assert.deepEqual(seasonCalls('file:///srv/kw/web/index.html#t=0&tod=2026-11-24T12:00', { demo: demo('2026-11-24T12:00') }).last(), [null, null, null]);
  assert.deepEqual(seasonCalls('file:///srv/kw/web/index.html#t=0&tod=2026-12-24T12:00', { demo: demo('2026-12-24T12:00') }).last(), ['midwinter', '2026-12-01', '2027-01-01']);
  // the wall clock: the turn of the day into Midwinter, the page's once-a-second check
  const eve = new Date(2026, 10, 30, 23, 59, 59).getTime(), got = seasonCalls('file:///srv/kw/web/index.html', { demo: demo(null), now: eve });
  assert.deepEqual(got.last(), [null, null, null]);
  const from = got.calls.length;
  got.rec.second();
  assert.equal(got.calls.length, from);
  got.rec.wall = eve + 2000;
  got.rec.second();
  assert.deepEqual(got.calls.slice(from), [['season', 'midwinter', '2026-12-01', '2027-01-01'], ['keep', 'medieval']]);
});

test('sn= puts a season on in place of the state file\'s or the demo\'s, in every mode, with the dates about the page\'s date; sn=none puts none on; another value is ignored with a line', async () => {
  const wall = Date.UTC(2026, 11, 3, 14, 5), live = async (hash, seasons, display) => {
    const state = liveState(wall, [], PARTS);
    state.seasons = seasons;
    const g = seasonCalls('http://192.0.2.5:8080/' + hash, { now: wall, state, els: readEls() }, ['midwinter', 'halloween'], display);
    await settled();
    return [g.last(), g.rec.warned];
  };
  assert.deepEqual(await live('#sn=midwinter', []), [['midwinter', '2026-12-01', '2027-01-01'], []]);
  // the one about the page's date, where the page knows its days
  const about = ST.seasonAbout('halloween', wall);
  assert.deepEqual(await live('#sn=halloween', [MIDWINTER]), [['halloween', about.from, about.to], []]);
  assert.deepEqual(await live('#sn=none', [MIDWINTER]), [[null, null, null], []]);
  assert.deepEqual(await live('#sn=christmas', [MIDWINTER]), [['midwinter', '2026-12-01', '2027-01-01'], ['knightwatcher: sn=christmas is ignored: it is not a season or none']]);
  // the seasons setting off, as se=off sets it at the address's level, is no season whatever sn= says
  assert.deepEqual((await live('#sn=midwinter&se=off', [MIDWINTER], { seasons: false }))[0], [null, null, null]);
  // waiting for the first file, and in the demo, frozen on 3 December
  assert.deepEqual(seasonCalls('http://192.0.2.5:8080/#sn=midwinter', { now: wall }).last(), ['midwinter', '2026-12-01', '2027-01-01']);
  assert.deepEqual(seasonCalls('file:///srv/kw/web/index.html#t=0&sn=midwinter', { demo: { seasons: () => [], sky: () => ({ tod: null }) } }).last(), ['midwinter', '2026-12-01', '2027-01-01']);
  // the dates of the Midwinter about the page's date: on 1 January, the one that ends that day
  assert.deepEqual(seasonCalls('http://192.0.2.5:8080/#sn=midwinter&tod=2027-01-01T09:00', { now: wall }).last(), ['midwinter', '2026-12-01', '2027-01-01']);
});

test('with several seasons on, the page lays the first whose own switch is on and that the world lays out, and none with the seasons off', async () => {
  const wall = Date.UTC(2026, 9, 28, 12), ADA = { id: 'household', from: '2026-10-28', to: '2026-10-28', name: 'Ada\'s birthday' };
  const HALLOWEEN = { id: 'halloween', from: '2026-10-24', to: '2026-10-31' }, BLOSSOM = { id: 'blossom', from: '2026-10-01', to: '2026-10-31' };
  const all = ['household', 'halloween', 'blossom', 'pride'], live = async (display, laid = all, seasons = [ADA, HALLOWEEN, BLOSSOM]) => {
    const state = liveState(wall, [], PARTS);
    state.seasons = seasons;
    const g = seasonCalls('http://192.0.2.5:8080/', { now: wall, state, els: readEls() }, laid, display);
    await settled();
    return g.last();
  };
  // whether the state file's reader keeps the name is KW.state.seasonsOf's to say
  const named = ST.seasonsOf([ADA])[0].name;
  assert.deepEqual(await live({}), ['household', ADA.from, ADA.to].concat(named ? [named] : []));
  assert.deepEqual(await live({ season_household: false }), ['halloween', HALLOWEEN.from, HALLOWEEN.to]);
  assert.deepEqual(await live({ season_household: false, season_halloween: false }), ['blossom', BLOSSOM.from, BLOSSOM.to]);
  assert.deepEqual(await live({}, ['blossom']), ['blossom', BLOSSOM.from, BLOSSOM.to]);
  assert.deepEqual(await live({ season_household: false, season_halloween: false, season_blossom: false }), [null, null, null]);
  assert.deepEqual(await live({ seasons: false }), [null, null, null]);
  assert.deepEqual(await live({ season_pride: false }, all, [{ id: 'pride', from: '2027-06-01', to: '2027-06-30' }]), [null, null, null]);
});

test('oc= sets a season\'s own switch at the address\'s level, beside se=, and an item it cannot read is ignored with a line', () => {
  const display = hash => { const rec = run('http://192.0.2.5:8080/' + hash); return [{ ...rec.hooks.display }, rec.warned]; };
  assert.deepEqual(display(''), [{}, []]);
  assert.deepEqual(display('#oc=pride:on,halloween:off&se=on'), [{ season_pride: true, season_halloween: false, seasons: true }, []]);
  assert.deepEqual(display('#oc=pride%3Aon'), [{ season_pride: true }, []]);
  assert.deepEqual(display('#oc=christmas:on,pride,midwinter:maybe,pride:on:off,bonfire:off'), [{ season_bonfire: false },
    ['christmas:on', 'pride', 'midwinter:maybe', 'pride:on:off'].map(x => 'knightwatcher: oc=' + x + ' is ignored: it is not <season>:<on or off>')]);
});

test('sn= answers to the season\'s own switch as to the one over them all, and gives the anniversary and a household\'s date today alone', () => {
  const at = (id, display) => seasonCalls('http://192.0.2.5:8080/#sn=' + id, { now: Date.UTC(2026, 11, 3, 14, 5) }, [id], display).last();
  assert.deepEqual(at('pride', { season_pride: false }), [null, null, null]);
  assert.equal(at('pride', { season_pride: true })[0], 'pride');
  // both days are the page's own, and no name is known
  for (const id of ['household', 'anniversary']) assert.deepEqual(at(id, {}), [id, '2026-12-03', '2026-12-03'], id);
});

// ---- The moment something new goes up ----------------------------------------------------------------

const { once } = require('./fixtures/once.js');
const { upgradePack } = require('./fixtures/upgrade-pack.js');
const UPGRADED = upgradePack();
const WORLD_SCRIPTS = ['js/draw.js', 'js/sprites.js', 'js/effects.js', 'js/props.js', 'js/cat.js', 'js/knight.js', 'js/scenes/battlement.js', 'js/scenes/camp.js', 'js/scenes/house.js',
  'js/scenes/yard.js', 'js/scenes/cellar.js', 'js/scenes/smithy.js', 'js/scenes/court.js', 'js/ed25519.js', 'js/pack.js', 'js/world.js', 'packs/base.pack.js', 'js/state.js'];
const [FLAG, CANOPY, TAVERN, PALISADE] = ['home.flag', 'home.canopy', 'home.tavern', 'home.palisade'].map(d => 'kw.medieval/' + d);
const TURNS = ['battlement', 'camp', 'house', 'yard', 'smithy'];
/* The real KW.world, in a sandbox of its own, started from the pack of 1.11 with upgrades
   (fixtures/upgrade-pack.js). Its KW is returned. */
function realWorld() {
  const box = vm.createContext({ window: {}, console: { info() {}, warn() {} }, document: { createElement: () => ({ width: 0, height: 0, getContext: () => anything() }) } });
  for (const f of WORLD_SCRIPTS) { if (box.window.KW) box.KW = box.window.KW; vm.runInContext(fs.readFileSync(path.join(WEB, f), 'utf8'), box, { filename: f }); }
  const KW = once(box.window.KW);
  KW.knight.start([], false); KW.world.start([UPGRADED], true);
  return KW;
}
/* main.js at href with the real world (realWorld) under it, but for the words, which are WORLD's,
   and with nothing started again; an engine that records each turn and each E.invalidate() in
   calls; settings whose rotation is the five quiet scenes and whose scenes for the conditions are
   scenes; and, served, the docs' state file at wall with the conditions given, which buy() changes
   to own more and serves at the next poll. */
async function momentPage(href, o = {}) {
  const KWW = realWorld(), W = KWW.world, calls = [], wall = Date.UTC(2026, 11, 3, 14, 5), state = liveState(wall, o.conditions || [], PARTS);
  state.realm.owned = state.realm.owned.concat(o.owned || []);
  // upgradeDue() counted, to see the moment read the queue only once nothing holds it
  const due = { n: 0 };
  const world = Object.assign(Object.create(W), WORLD([]), { start() {}, useKinds() {}, useWords() {}, useOverlay() {}, useSky() {}, upgradeDue() { due.n++; return W.upgradeDue(); } });
  const { els } = wallEls();
  els.cap = { textContent: '', classList: { add() {}, remove() {} } };
  const engine = { input: {}, turnTo: n => { calls.push(['turn', n]); return true; }, invalidate: () => calls.push(['invalidate']), scene: () => '' };
  const settings = { engineInput: () => ({ turns: TURNS.slice(), turnMs: 600000, scenes: Object.assign({}, o.scenes), homes: {}, kinds: {}, words: 'medieval', overlay: 'medieval' }) };
  const rec = run(href, 'dev', Object.assign({ now: wall, state, els, world, engine, settings, display: { clock: 24 }, store: { world: { id: 'medieval' } } }, o.run));
  await settled();
  const page = { rec, W, KWW, els, calls, state, due,
    // the next state file, with more owned and the conditions given
    async poll(more, conditions) {
      rec.wall += 5000; state.generated_at = new Date(rec.wall).toISOString().slice(0, 19) + 'Z';
      if (more) state.realm.owned = state.realm.owned.concat(more);
      if (conditions) state.conditions = conditions;
      rec.poll(); await settled();
    },
    // the page's once-a-second interval, ms after the last
    second(ms = 1000) { rec.perf += ms; rec.second(); },
    turns: () => calls.filter(c => c[0] === 'turn').map(c => c[1]),
    shown: () => JSON.parse(JSON.stringify([W.upgrades.wall, W.upgrades.held])) };
  return page;
}
const cond = (id, level, extra) => [Object.assign({ id, level, since: '2026-12-03T13:00:00Z', headline: id.toUpperCase(), detail: 'detail of ' + id }, extra)];

test('the moment: none for what is owned at load; a purchase turns the wall to its scene and says the line for 20 seconds, with no E.invalidate()', async () => {
  const p = await momentPage('http://192.0.2.5:8080/', { owned: [PALISADE] });
  assert.deepEqual([p.turns(), p.els.cap.textContent, p.shown()], [[], '', [[PALISADE], []]]);
  const was = p.calls.length;
  await p.poll([FLAG]);
  assert.deepEqual([p.turns(), p.els.cap.textContent, p.shown()], [['battlement'], 'NEW ON THE BATTLEMENT · GREAT BANNER', [[PALISADE, FLAG], []]]);
  assert.deepEqual(p.calls.slice(was).filter(c => c[0] === 'invalidate'), []);
  // the caption is taken down 20 seconds on
  assert.ok(p.rec.timers.some(([, ms]) => ms === 20000));
  // the same file again: nothing more
  await p.poll(); p.second();
  assert.deepEqual(p.turns(), ['battlement']);
});

test('the moment: several bought together go up one after another, oldest first, 20 seconds each; the tavern then joins the end of the rotation', async () => {
  const p = await momentPage('http://192.0.2.5:8080/', { scenes: { attack: 'tavern' } });
  const input = () => p.rec.KW.engine.input;
  assert.deepEqual([JSON.parse(JSON.stringify(input().turns)), input().scenes.attack], [TURNS, undefined]);
  await p.poll([CANOPY, TAVERN]);
  assert.deepEqual([p.turns(), p.els.cap.textContent, p.shown()[1]], [['house'], 'NEW IN THE HOUSE · FOUR-POSTER', [TAVERN]]);
  // the tavern waits: out of the rotation, and the condition that chose it plays in its own
  assert.deepEqual([JSON.parse(JSON.stringify(input().turns)), input().scenes.attack], [TURNS, undefined]);
  p.second(1000); p.second(18000);
  assert.deepEqual(p.turns(), ['house']);
  p.second(1000);
  assert.deepEqual([p.turns(), p.els.cap.textContent, p.shown()[1]], [['house', 'tavern'], 'THE TAVERN IS OPEN', []]);
  assert.deepEqual([JSON.parse(JSON.stringify(input().turns)), input().scenes.attack], [TURNS.concat('tavern'), 'tavern']);
  // a reset closes it again at the next file
  p.state.realm.owned = []; p.state.realm.admin = { id: 'a'.repeat(32), ok: true };
  await p.poll();
  assert.deepEqual([JSON.parse(JSON.stringify(input().turns)), input().scenes.attack], [TURNS, undefined]);
});

test('the moment waits while a warning shows, while the knight sleeps for the night and while the settings screen is open; the wall does not turn while a stream plays', async () => {
  for (const [says, conditions] of [['a warning', cond('disk_full', 'warning')], ['a critical', cond('wan_down', 'critical')], ['the night', cond('night', 'sleep')],
    ['a stream at night', cond('streaming', 'quiet').concat(cond('night', 'sleep'))]]) {
    const p = await momentPage('http://192.0.2.5:8080/', { conditions });
    await p.poll([FLAG]); p.second(); p.second(30000);
    assert.deepEqual([p.turns(), p.els.cap.textContent, p.shown()], [[], '', [[], [FLAG]]], says);
    // the queue is not read while something holds the moment
    assert.equal(p.due.n, 0, says);
    // calm again: at the next second, not at the file, which changes nothing that is owned
    await p.poll(null, []);
    assert.deepEqual(p.shown()[1], [FLAG], says);
    p.second();
    assert.deepEqual([p.turns(), p.els.cap.textContent, p.shown()], [['battlement'], 'NEW ON THE BATTLEMENT · GREAT BANNER', [[FLAG], []]], says);
  }
  let open = true;
  const s = await momentPage('http://192.0.2.5:8080/', { run: { covered: () => open } });
  await s.poll([FLAG]);
  assert.deepEqual([s.turns(), s.shown()[1]], [[], [FLAG]]);
  open = false; s.second();
  assert.deepEqual([s.turns(), s.shown()[1]], [['battlement'], []]);
  // while something streams, an update runs or a shell is open: drawn and said, with no turn
  for (const c of [cond('streaming', 'quiet'), cond('updating', 'work'), cond('ssh_session', 'work')]) {
    const p = await momentPage('http://192.0.2.5:8080/', { conditions: c });
    await p.poll([FLAG]);
    assert.deepEqual([p.turns(), p.els.cap.textContent, p.shown()], [[], 'NEW ON THE BATTLEMENT · GREAT BANNER', [[FLAG], []]], c[0].id);
  }
});

test('the moment: none with time frozen, the upgrade drawn at once; is= plays a bought scene only while it is open', async () => {
  const p = await momentPage('http://192.0.2.5:8080/#t=0');
  p.KWW.hooks = { frozen: true };
  await p.poll([FLAG]); p.second();
  assert.deepEqual([p.turns(), p.els.cap.textContent, p.shown()], [[], '', [[FLAG], []]]);
  // is= in the demo: the tavern while ro= owns it, the turns otherwise
  const demo = { realm: () => null, seasons: () => [], sky: () => ({ tod: null }) };
  const is = async hash => (await momentPage('file:///srv/kw/web/index.html' + hash, { run: { demo } })).rec.KW.opts.is;
  assert.equal(await is('#is=tavern&ro=home.tavern'), 'tavern');
  assert.equal(await is('#is=tavern&ro=kw.medieval/home.tavern,home.palisade'), 'tavern');
  assert.equal(await is('#is=tavern'), 'auto');
  assert.equal(await is('#is=court'), 'auto');
  assert.equal(await is('#is=yard'), 'yard');
  // a bought scene the engine is held to that is closed, or could not be drawn, gives way to the turns
  const live = await momentPage('http://192.0.2.5:8080/');
  live.rec.KW.engine.input.is = 'tavern'; live.rec.frame(1000);
  assert.equal(live.rec.KW.engine.input.is, 'auto');
  live.rec.KW.engine.input.is = 'yard'; live.rec.frame(2000);
  assert.equal(live.rec.KW.engine.input.is, 'yard');
});

test('the rotation follows what is open: a bought scene put away on a dc= display leaves it, and so does one that throws while drawing, at the next second', async () => {
  const input = () => JSON.parse(JSON.stringify(p.rec.KW.engine.input.turns));
  let p = await momentPage('http://192.0.2.5:8080/#dc=none', { owned: [TAVERN] });
  assert.deepEqual(input(), TURNS.concat('tavern'));
  p.rec.mounted.keep.set('medieval', { placed: {}, away: [TAVERN] });
  assert.deepEqual(input(), TURNS);
  p.rec.mounted.keep.set('medieval', { placed: {} });
  assert.deepEqual(input(), TURNS.concat('tavern'));
  // the tavern throws as it paints: it is left out, and the next second takes it out of the turns
  p = await momentPage('http://192.0.2.5:8080/', { owned: [TAVERN] });
  assert.deepEqual(input(), TURNS.concat('tavern'));
  const K = p.KWW, sc = K.scenes.tavern;
  K.draw.setCtx(new Proxy({}, { set(_, k) { if (k === 'fillStyle') throw new Error('trap'); return true; }, get: () => () => {} }));
  sc.paint({ w: K.state.IDLE, devices: [], places: sc.places, tv: false, o: K.knight.pose('idle', 0, false), phase: 'night', fair: true, patron: { id: 'a' } });
  assert.equal(K.scenes.tavern, undefined);
  p.second();
  assert.deepEqual(input(), TURNS);
});
