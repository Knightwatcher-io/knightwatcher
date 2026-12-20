// Tests for the page's reading of the state file, web/js/state.js. Run with:
// node --test 'tests/web/**/*.test.js'
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ST = require('../../web/js/state.js');

// The example in docs/state.md, so that the contract and the page cannot drift apart unnoticed.
const doc = fs.readFileSync(path.join(__dirname, '../../docs/state.md'), 'utf8');
// The example from the docs, with its interval pinned: the times in these tests are worked out
// for a file written every 30 seconds, whatever interval the docs' example shows.
const BLOCKS = [...doc.matchAll(/```json\n([\s\S]*?)\n```/g)].map(m => JSON.parse(m[1]));
const EXAMPLE = Object.assign(BLOCKS[0], { interval_s: 30 });
// The second example in the docs: a NAS and a camera down, under one device_down.
const DOWN = Object.assign(BLOCKS[1], { interval_s: 30 });
// The fourth: a generic check that holds, acted as cpu_hot.
const CHECK = Object.assign(BLOCKS[3], { interval_s: 30 });
// The fifth: this host under strain, short of memory.
const STRAIN = Object.assign(BLOCKS[4], { interval_s: 30 });
const GEN = Date.parse(EXAMPLE.generated_at);

// A copy of the example with some fields replaced.
const file = over => Object.assign(JSON.parse(JSON.stringify(EXAMPLE)), over);
const cond = (id, level, headline = id.toUpperCase(), detail = 'detail of ' + id) => ({ id, level, since: EXAMPLE.generated_at, headline, detail });
const at = s => GEN + s * 1000;

test('the example in docs/state.md maps to the unhealthy container in the house', () => {
  const v = ST.map(EXAMPLE, at(10));
  assert.equal(v.ok, true);
  assert.equal(v.problem, '');
  assert.deepEqual(v.w, { id: 'container_unhealthy', file: 'container_unhealthy', lv: 3, level: 'warning', st: 'warn', scene: 'house', hl: 'RADARR UNWELL', sub: 'unhealthy for 12 min · restarted twice', mem: false });
  assert.deepEqual(v.more, { n: 0, crit: false });
  assert.equal(v.quietLine, EXAMPLE.quiet_line);
  assert.deepEqual(v.devices, [
    { place: 'pie', kind: 'pi', ok: true, alert: true }, { place: 'g1', kind: 'machine', ok: true, alert: true },
    { place: 'h1', kind: 'camera', ok: true, alert: true }, { place: 'g2', kind: 'machine', ok: false, alert: false }]);
  assert.equal(v.tv, true);
  assert.equal(v.maxSeq, 4411);
  // the ban's text and parts as the docs give them, the parts null while the example has none
  const ban = EXAMPLE.events.find(e => e.seq === 4411);
  assert.deepEqual(v.events, [
    { seq: 4410, type: 'ad_blocked', act: 'flies', count: 3, text: '', parts: null },
    { seq: 4411, type: 'ip_banned', act: 'goblin', count: 1, text: ban.text, parts: ban.parts || null }]);
  assert.match(ban.text, /^BANNED 203\.0\.113\.77 · /);
  assert.deepEqual(v.quietParts, EXAMPLE.quiet_parts || null);
});

test('every id maps to the scene and rank docs/design.md gives it', () => {
  const want = {
    attack: ['battlement', 4], wan_down: ['battlement', 4], container_unhealthy: ['house', 3], disk_full: ['cellar', 3],
    backup_overdue: ['house', 3], pi_silent: ['house', 3], device_down: [null, 3], cpu_hot: ['yard', 3],
    ssh_session: ['court', 2], updating: ['smithy', 2], streaming: [null, 2], night: ['house', 1] };
  assert.deepEqual(Object.keys(ST.CONDITIONS), Object.keys(want));
  for (const [id, [scene, lv]] of Object.entries(want)) {
    const v = ST.map(file({ conditions: [cond(id, 'warning')] }), at(0));
    assert.equal(v.w.scene, scene, id);
    assert.equal(v.w.lv, lv, id);
  }
});

test('a stream at night marks streaming with night, so the knight sleeps while the headline shows the stream', () => {
  const both = ST.map(file({ conditions: [cond('streaming', 'quiet', 'NOW SHOWING'), cond('night', 'sleep')] }), at(0));
  assert.deepEqual([both.w.id, both.w.hl, both.w.night, both.tv], ['streaming', 'NOW SHOWING', true, true]);
  const alone = ST.map(file({ conditions: [cond('streaming', 'quiet')] }), at(0));
  assert.equal(alone.w.night, undefined);
  // night first: the knight sleeps as ever, and the television is on behind it
  const night = ST.map(file({ conditions: [cond('night', 'sleep'), cond('streaming', 'quiet')] }), at(0));
  assert.deepEqual([night.w.id, night.w.night, night.tv], ['night', undefined, true]);
});

test('the level sets the colour, and a missing level takes the design\'s', () => {
  const colours = { critical: 'crit', warning: 'warn', work: 'info', quiet: 'ok', sleep: 'sleep' };
  for (const [level, st] of Object.entries(colours)) assert.equal(ST.map(file({ conditions: [cond('cpu_hot', level)] }), at(0)).w.st, st);
  assert.equal(ST.map(file({ conditions: [{ id: 'attack', headline: 'X', detail: '' }] }), at(0)).w.st, 'crit');
  assert.equal(ST.map(file({ conditions: [cond('night', 'toString')] }), at(0)).w.st, 'sleep');
});

test('an unknown id is skipped and the next one is used', () => {
  const v = ST.map(file({ conditions: [cond('volcano', 'critical'), cond('ssh_session', 'work', 'AT COURT', 'admin from 192.0.2.10')] }), at(0));
  assert.equal(v.w.id, 'ssh_session');
  assert.equal(v.w.hl, 'AT COURT');
  assert.equal(v.w.sub, 'admin from 192.0.2.10');
  assert.deepEqual(v.more, { n: 0, crit: false });
});

test('no known condition leaves the quiet line', () => {
  for (const conditions of [[], [cond('volcano', 'critical')], undefined, 'nonsense']) {
    const v = ST.map(file({ conditions, quiet_line: 'ALL QUIET · 12 up' }), at(0));
    assert.equal(v.ok, true);
    assert.equal(v.w, null);
    assert.equal(v.quietLine, 'ALL QUIET · 12 up');
  }
});

test('the badge counts the other conditions at warning or critical', () => {
  const v = ST.map(file({ conditions: [cond('attack', 'critical'), cond('disk_full', 'warning'), cond('ssh_session', 'work'),
    cond('volcano', 'critical'), cond('cpu_hot', 'warning')] }), at(0));
  assert.equal(v.w.id, 'attack');
  assert.deepEqual(v.more, { n: 2, crit: false });
  const w = ST.map(file({ conditions: [cond('ssh_session', 'work'), cond('wan_down', 'critical'), cond('night', 'sleep')] }), at(0));
  assert.equal(w.w.id, 'ssh_session');
  assert.deepEqual(w.more, { n: 1, crit: true });
});

test('every known condition is listed for the status page, in the file\'s order, with when it began', () => {
  const c = [cond('attack', 'critical'), cond('volcano', 'critical'), Object.assign(cond('disk_full', 'warning'), { since: '2026-01-14T03:00:00Z' }),
    Object.assign(cond('check:ups', 'warning', 'ON BATTERY'), { as: 'wan_down' }), Object.assign(cond('night', 'sleep', ''), { since: 'not a time' })];
  const v = ST.map(file({ conditions: c }), at(0));
  assert.deepEqual(v.active, [
    { file: 'attack', id: 'attack', level: 'critical', st: 'crit', hl: 'ATTACK', since: GEN },
    { file: 'disk_full', id: 'disk_full', level: 'warning', st: 'warn', hl: 'DISK_FULL', since: Date.parse('2026-01-14T03:00:00Z') },
    { file: 'check:ups', id: 'wan_down', level: 'warning', st: 'warn', hl: 'ON BATTERY', since: GEN },
    { file: 'night', id: 'night', level: 'sleep', st: 'sleep', hl: '', since: null }]);
  // the badge counts the ones after the first at warning or above, which the list names
  assert.deepEqual(v.more, { n: 2, crit: false });
  assert.deepEqual(ST.map(file({ conditions: [] }), at(0)).active, []);
});

test('a schema other than 1 is refused', () => {
  for (const schema of [2, 0, '1', undefined]) assert.equal(ST.map(file({ schema }), at(0)).problem, 'schema');
});

test('a file older than three intervals is stale', () => {
  assert.equal(ST.map(EXAMPLE, at(90)).ok, true);
  const v = ST.map(EXAMPLE, at(91));
  assert.equal(v.ok, false);
  assert.equal(v.problem, 'stale');
  assert.equal(v.generatedAt, GEN);
  assert.equal(ST.map(file({ interval_s: 5 }), at(16)).problem, 'stale');
  assert.equal(ST.map(EXAMPLE, at(-120)).ok, true);
});

test('a file the page cannot read is malformed', () => {
  for (const f of [null, [], 'text', 7]) assert.equal(ST.map(f, at(0)).problem, 'malformed');
  assert.equal(ST.map(file({ generated_at: 'yesterday' }), at(0)).problem, 'malformed');
  assert.equal(ST.map(file({ interval_s: 0 }), at(0)).problem, 'malformed');
  assert.equal(ST.map(file({ interval_s: '30' }), at(0)).problem, 'malformed');
});

// A copy of the example whose facts.devices is replaced (undefined leaves it out).
const withDevices = (devices, over) => {
  const f = file(over);
  f.facts = Object.assign({}, f.facts);
  if (devices === undefined) delete f.facts.devices; else f.facts.devices = devices;
  return f;
};
const PIE = (ok = true) => [{ place: 'pie', kind: 'pi', ok, alert: true }];
const entry = (kind, state = 'up', alert = true) => ({ name: kind + state, kind, state, alert, seen: true, since: null });
const drawn = list => ST.map(withDevices({ list }), at(0)).devices;

test('without a devices section the pie stands alone, gone while the Pi is down or silent', () => {
  const pi = (p, over) => { const f = withDevices(undefined, over); f.facts.pi = p; return ST.map(f, at(0)).devices; };
  assert.deepEqual(pi({ up: true }), PIE(true));
  assert.deepEqual(pi({ up: false }), PIE(false));
  assert.deepEqual(pi(null), PIE(true));
  assert.deepEqual(pi({ up: true }, { conditions: [cond('attack', 'critical'), cond('pi_silent', 'warning')] }), PIE(false));
  // an older file with neither section, and one with no facts at all
  assert.deepEqual(pi(undefined), PIE(true));
  assert.deepEqual(ST.map(file({ facts: null }), at(0)).devices, PIE(true));
});

test('a devices key of the wrong shape, or null, draws no device, and the conditions that look at one do not throw', () => {
  for (const bad of [null, 'list', 3, [], [{ kind: 'machine', state: 'down' }], { list: null }, { list: 'pi' }, { list: { 0: {} } }, { items: [] }]) {
    const f = withDevices(bad); f.facts.pi = { up: false };
    assert.deepEqual(ST.map(f, at(0)).devices, [], JSON.stringify(bad));
    const g = withDevices(bad, { conditions: [Object.assign(cond('device_down', 'warning'), { devices: [0] })] });
    assert.equal(ST.map(g, at(0)).w.place, null, JSON.stringify(bad));
    const h = withDevices(bad, { conditions: [cond('pi_silent', 'warning')] });
    assert.deepEqual(ST.map(h, at(0)).devices, [], JSON.stringify(bad));
  }
});

test('with a devices list the pie leaves only when the Pi is judged down, whatever facts.pi says', () => {
  const f1 = withDevices({ list: [entry('pi', 'up')] }); f1.facts.pi = { up: false };
  assert.deepEqual(ST.map(f1, at(0)).devices, PIE(true));
  const f2 = withDevices({ list: [entry('pi', 'down')] }); f2.facts.pi = { up: true };
  assert.deepEqual(ST.map(f2, at(0)).devices, PIE(false));
  // pi_silent no longer empties the dish once there is a list: the list carries the state
  assert.deepEqual(ST.map(withDevices({ list: [entry('pi')] }, { conditions: [cond('pi_silent', 'warning')] }), at(0)).devices, PIE(true));
  assert.deepEqual(drawn([]), []);
});

test('cameras fill the high places and the other devices the ground places, each in the order of the list', () => {
  const places = list => drawn(list).map(t => t.place + ':' + t.kind);
  assert.deepEqual(places([entry('machine'), entry('camera'), entry('pi'), entry('vm'), entry('camera'), entry('box')]),
    ['g1:machine', 'h1:camera', 'pie:pi', 'g2:vm', 'h2:camera', 'g3:box']);
  // six cameras: three are drawn, the rest wait for a high place that never comes
  assert.deepEqual(places(Array.from({ length: 6 }, () => entry('camera'))), ['h1:camera', 'h2:camera', 'h3:camera']);
  // five machines and a camera: three machines on the ground, the camera high whatever its position
  assert.deepEqual(places([entry('machine'), entry('machine'), entry('machine'), entry('machine'), entry('machine'), entry('camera')]),
    ['g1:machine', 'g2:machine', 'g3:machine', 'h1:camera']);
  // kinds the page does not know are devices too, and stand on the ground
  assert.deepEqual(places([entry('printer'), entry('acme.devices/nas'), entry('camera'), entry(''), entry('__proto__')]),
    ['g1:printer', 'g2:acme.devices/nas', 'h1:camera', 'g3:']);
  // only the first pi has a place
  assert.deepEqual(places([entry('pi'), entry('pi'), entry('camera')]), ['pie:pi', 'h1:camera']);
});

test('a place depends only on the list, never on which devices are up', () => {
  const list = [entry('camera'), entry('machine'), entry('camera'), entry('vm'), entry('pi')];
  const where = l => drawn(l).map(t => t.place);
  const before = where(list);
  for (let i = 0; i < list.length; i++) for (const state of ['down', 'unknown', 'mystery']) {
    const l = list.map((e, j) => (j === i ? Object.assign({}, e, { state }) : e));
    assert.deepEqual(where(l), before, `${i} ${state}`);
  }
});

test('an entry the page cannot read takes no place, and the others keep their order', () => {
  const list = [null, 'NAS', entry('machine', 'down'), 7, [], entry('camera', 'up', false), { kind: 'vm' }];
  assert.deepEqual(drawn(list), [
    { place: 'g1', kind: 'machine', ok: false, alert: true }, { place: 'h1', kind: 'camera', ok: true, alert: false },
    { place: 'g2', kind: 'vm', ok: true, alert: false }]);
  // the page reads 32 entries at most
  const long = Array.from({ length: 40 }, () => entry('box')).concat([entry('camera')]);
  assert.deepEqual(drawn(long).map(t => t.place), ['g1', 'g2', 'g3']);
});

test('each field of an entry is read on its own, and only "down" draws a device gone', () => {
  const one = e => drawn([e])[0];
  assert.deepEqual(one({ kind: 'vm', state: 'unknown', alert: true }), { place: 'g1', kind: 'vm', ok: true, alert: true });
  assert.deepEqual(one({ kind: 'vm', state: 'DOWN', alert: 'true' }), { place: 'g1', kind: 'vm', ok: true, alert: false });
  assert.deepEqual(one({ kind: 'vm', alert: 1 }), { place: 'g1', kind: 'vm', ok: true, alert: false });
  assert.deepEqual(one({ state: 'down', alert: true }), { place: 'g1', kind: '', ok: false, alert: true });
  assert.deepEqual(one({ kind: 42, state: 'down' }), { place: 'g1', kind: '', ok: false, alert: false });
  assert.deepEqual(one({ kind: 'k'.repeat(200) }), { place: 'g1', kind: 'k'.repeat(200), ok: true, alert: false });
  assert.deepEqual(one({ kind: 'k'.repeat(201) }), { place: 'g1', kind: '', ok: true, alert: false });
  assert.equal(one({ kind: 'camera', state: 'down' }).place, 'h1');
});

test('device_down from the docs: the quiet scene, the words, and the place the knight looks to', () => {
  const v = ST.map(DOWN, Date.parse(DOWN.generated_at));
  assert.deepEqual(v.w, { id: 'device_down', file: 'device_down', lv: 3, level: 'warning', st: 'warn', scene: null, hl: '2 DOWN', sub: 'NAS, Gate cam', mem: false, place: 'g1' });
  assert.deepEqual(v.devices, [
    { place: 'pie', kind: 'pi', ok: true, alert: true }, { place: 'g1', kind: 'machine', ok: false, alert: true },
    { place: 'h1', kind: 'camera', ok: false, alert: true }, { place: 'g2', kind: 'machine', ok: true, alert: false }]);
  assert.deepEqual(v.more, { n: 0, crit: false });
});

test('the knight looks to the place of the first named device that is drawn, or straight ahead', () => {
  // positions: 0..3 machines (g1, g2, g3, none), 4 unreadable, 5 camera (h1), 6 pi (pie), 7 pi (none)
  const list = [entry('machine'), entry('machine'), entry('machine'), entry('machine'), 'x', entry('camera'), entry('pi'), entry('pi')];
  const place = (devices, l = list) => ST.map(withDevices({ list: l }, { conditions: [Object.assign(cond('device_down', 'warning'), devices === undefined ? {} : { devices })] }), at(0)).w.place;
  assert.equal(place([5, 0]), 'h1');
  assert.equal(place([3, 7, 2]), 'g3');
  assert.equal(place([4, 6]), 'pie');
  assert.equal(place([3]), null);
  assert.equal(place([4]), null);
  assert.equal(place([2.5, -1, '0', null, 1]), 'g2');
  assert.equal(place([40]), null);
  assert.equal(place([]), null);
  assert.equal(place(undefined), null);
  assert.equal(place('0'), null);
  // without a devices list the positions name nothing
  assert.equal(ST.map(withDevices(undefined, { conditions: [Object.assign(cond('device_down', 'warning'), { devices: [0] })] }), at(0)).w.place, null);
});

test('device_down counts once in the badge, and carries no place when it does not win', () => {
  const v = ST.map(file({ conditions: [cond('attack', 'critical'), Object.assign(cond('device_down', 'warning'), { devices: [1, 2, 3] }), cond('cpu_hot', 'warning')] }), at(0));
  assert.equal(v.w.id, 'attack');
  assert.equal('place' in v.w, false);
  assert.deepEqual(v.more, { n: 2, crit: false });
});

test('the dv= hook gives a list in the contract\'s shape, placed by the same rule', () => {
  assert.deepEqual(ST.listFromHook('pi,camera!,machine,vm-,x'), [
    { kind: 'pi', state: 'up', alert: false }, { kind: 'camera', state: 'down', alert: true }, { kind: 'machine', state: 'up', alert: false },
    { kind: 'vm', state: 'down', alert: false }, { kind: 'x', state: 'up', alert: false }]);
  assert.deepEqual(ST.listFromHook('pi,,my-kind,-'), [{ kind: 'pi', state: 'up', alert: false }, null, { kind: 'my-kind', state: 'up', alert: false }, null]);
  assert.deepEqual(ST.listFromHook('camera%21'), [{ kind: 'camera', state: 'down', alert: true }]);
  assert.deepEqual(ST.listFromHook('%zz'), [null]);
  assert.deepEqual(ST.listFromHook('a b,<x>'), [null, null]);
  const r = ST.arrange(ST.listFromHook('camera,pi,machine-,camera!'));
  assert.deepEqual(r.at, ['h1', 'pie', 'g1', 'h2']);
  assert.equal(ST.lookPlace([2, 3], r.at), 'g1');
});

test('a check from the docs is acted as the condition it borrows, with its own words', () => {
  const v = ST.map(CHECK, Date.parse(CHECK.generated_at));
  assert.equal(v.ok, true);
  assert.deepEqual(v.w, { id: 'cpu_hot', file: 'check:nas-temp', lv: 3, level: 'warning', st: 'warn', scene: 'yard', hl: 'NAS HOT', sub: 'disk at 71 C', mem: false });
  assert.deepEqual(v.more, { n: 0, crit: false });
});

test('Under strain from the docs is short of memory: the knight trains in the yard, bloated', () => {
  const v = ST.map(STRAIN, Date.parse(STRAIN.generated_at));
  assert.equal(v.ok, true);
  assert.deepEqual(v.w, { id: 'cpu_hot', file: 'cpu_hot', lv: 3, level: 'warning', st: 'warn', scene: 'yard', hl: 'HOST MEMORY 93%', sub: '93% for 12 min · CPU 41% · load 3.1', mem: true });
});

test('Under strain is bloated while any machine it lists is short of memory', () => {
  const pair = { pct: 93.4, threshold: 90, since: EXAMPLE.generated_at };
  const strain = machines => Object.assign(cond('cpu_hot', 'warning'), machines === undefined ? {} : { machines });
  const mem = machines => ST.map(file({ conditions: [strain(machines)] }), at(0)).w.mem;
  assert.equal(mem([{ name: 'Host', window_s: 30, cpu: pair }]), false);
  assert.equal(mem([{ name: 'Host', window_s: 30, memory: pair }]), true);
  assert.equal(mem([{ name: 'Host', window_s: 30, cpu: pair }, { name: 'NAS', window_s: 30, cpu: pair, memory: pair }]), true);
  // a collector from before, or an entry the page cannot read, trains without the bloat
  for (const bad of [undefined, null, [], 'NAS', [null], [{ name: 'NAS', memory: 'yes' }], { memory: pair }]) assert.equal(mem(bad), false, JSON.stringify(bad));
});

test('memory_tight from a collector from before is Under strain on memory, in cpu_hot\'s scene', () => {
  const v = ST.map(file({ conditions: [cond('memory_tight', 'warning', 'MEMORY TIGHT', '8% available for 30 s')] }), at(0));
  assert.deepEqual(v.w, { id: 'cpu_hot', file: 'memory_tight', lv: 3, level: 'warning', st: 'warn', scene: 'yard', hl: 'MEMORY TIGHT', sub: '8% available for 30 s', mem: true });
  assert.deepEqual(Object.keys(ST.RETIRED), ['memory_tight']);
  assert.equal(ST.CONDITIONS.memory_tight, undefined);
  // with cpu_hot from that collector too, the knight that trains for it is bloated for both
  const both = ST.map(file({ conditions: [cond('cpu_hot', 'warning', 'CPU HOT'), cond('memory_tight', 'warning')] }), at(0));
  assert.deepEqual([both.w.file, both.w.hl, both.w.mem], ['cpu_hot', 'CPU HOT', true]);
  assert.deepEqual(both.more, { n: 1, crit: false });
  const behind = ST.map(file({ conditions: [cond('attack', 'critical'), cond('cpu_hot', 'warning'), cond('memory_tight', 'warning')] }), at(0));
  assert.deepEqual([behind.w.id, behind.w.mem], ['attack', false]);
});

test('a check that borrows Under strain is never bloated, whichever id it borrows', () => {
  const check = (as, over = {}) => Object.assign({ id: 'check:nas-mem', as, level: 'warning', since: EXAMPLE.generated_at, headline: 'NAS MEMORY', detail: '' }, over);
  const pair = { pct: 93.4, threshold: 90, since: EXAMPLE.generated_at };
  for (const c of [check('cpu_hot', { machines: [{ name: 'NAS', window_s: 30, memory: pair }] }), check('memory_tight')]) {
    const v = ST.map(file({ conditions: [c] }), at(0));
    assert.deepEqual([v.w.id, v.w.file, v.w.scene, v.w.mem], ['cpu_hot', 'check:nas-mem', 'yard', false], c.as);
  }
});

test('a check borrows the scene and rank of any condition but device_down', () => {
  const check = (as, over = {}) => Object.assign({ id: 'check:nas', as, level: ST.CONDITIONS[as] ? ST.CONDITIONS[as].level : 'warning', since: EXAMPLE.generated_at, headline: 'NAS', detail: 'its words' }, over);
  for (const [as, k] of Object.entries(ST.CONDITIONS)) {
    const v = ST.map(file({ conditions: [check(as)] }), at(0));
    if (as === 'device_down') { assert.equal(v.w, null, as); continue; }
    assert.deepEqual(v.w, { id: as, file: 'check:nas', lv: k.lv, level: k.level, st: ST.LEVELS[k.level], scene: k.scene, hl: 'NAS', sub: 'its words', mem: false, ...(as === 'disk_full' ? { fifths: 1 } : {}) }, as);
  }
  // one the page cannot act is skipped, and the next condition is used
  for (const bad of [check('nas_hot'), check(undefined), check('cpu_hot', { id: 'check:NAS' }), check('cpu_hot', { id: 'check:' + 'x'.repeat(21) }), check('cpu_hot', { id: 'nas' }), check('__proto__')]) {
    const v = ST.map(file({ conditions: [bad, cond('ssh_session', 'work')] }), at(0));
    assert.equal(v.w.id, 'ssh_session', JSON.stringify(bad));
  }
  // its colour is the file's level, as for any condition
  assert.equal(ST.map(file({ conditions: [check('cpu_hot', { level: 'critical' })] }), at(0)).w.st, 'crit');
});

test('a check counts in the badge by its level, and sits where the file puts it', () => {
  const check = (name, as, level) => ({ id: 'check:' + name, as, level, since: EXAMPLE.generated_at, headline: name.toUpperCase(), detail: '' });
  const v = ST.map(file({ conditions: [cond('disk_full', 'warning'), check('raid', 'disk_full', 'warning'), check('ups', 'attack', 'critical'), check('door', 'ssh_session', 'work')] }), at(0));
  assert.equal(v.w.file, 'disk_full');
  assert.deepEqual(v.more, { n: 2, crit: true });
  const first = ST.map(file({ conditions: [check('raid', 'disk_full', 'warning'), cond('cpu_hot', 'warning')] }), at(0));
  assert.deepEqual([first.w.id, first.w.file, first.w.hl], ['disk_full', 'check:raid', 'RAID']);
});

test('a check never reads the facts of the condition it borrows', () => {
  const check = as => ({ id: 'check:x', as, level: ST.CONDITIONS[as].level, since: EXAMPLE.generated_at, headline: 'X', detail: 'its own' });
  // borrowing streaming: no television, no streams badge, and its own detail
  const noStreams = Object.assign({}, EXAMPLE.facts, { streams: { count: 0 } });
  let v = ST.map(file({ facts: noStreams, conditions: [check('streaming')] }), at(0));
  assert.deepEqual([v.w.id, v.w.file, v.w.sub, v.tv], ['streaming', 'check:x', 'its own', false]);
  v = ST.map(file({ facts: noStreams, conditions: [cond('attack', 'critical'), check('streaming')] }), at(0));
  assert.equal(v.streamsBehind, false);
  // borrowing pi_silent: the pie keeps its dish while the Pi answers
  const noDevices = Object.assign({}, EXAMPLE.facts, { pi: { up: true } });
  delete noDevices.devices;
  v = ST.map(file({ facts: noDevices, conditions: [check('pi_silent')] }), at(0));
  assert.deepEqual(v.devices, [{ place: 'pie', kind: 'pi', ok: true, alert: true }]);
  assert.equal(ST.map(file({ facts: noDevices, conditions: [cond('pi_silent', 'warning')] }), at(0)).devices[0].ok, false);
  // and one borrowing a condition with a place never carries one
  assert.equal('place' in ST.map(file({ conditions: [check('cpu_hot')] }), at(0)).w, false);
});

test('the television is on while something streams', () => {
  const facts = streams => Object.assign({}, EXAMPLE.facts, { streams });
  assert.equal(ST.map(file({ facts: facts({ count: 0, titles: [] }) }), at(0)).tv, false);
  assert.equal(ST.map(file({ facts: facts(null) }), at(0)).tv, false);
  assert.equal(ST.map(file({ facts: facts({ count: 2, titles: [] }) }), at(0)).tv, true);
  assert.equal(ST.map(file({ facts: facts(null), conditions: [cond('streaming', 'quiet')] }), at(0)).tv, true);
});

test('events of an unknown type count towards the highest seq but are not played', () => {
  const v = ST.map(file({ events: [
    { seq: 12, type: 'backup_done', at: EXAMPLE.generated_at, count: 1, text: 'BACKUP DONE · 2.1 GB' },
    { seq: 10, type: 'import', at: EXAMPLE.generated_at, count: 1, text: 'IMPORTED · Example Film' },
    { seq: 13, type: 'eclipse', at: EXAMPLE.generated_at, count: 1, text: '' },
    { seq: 11, type: 'ad_blocked', at: EXAMPLE.generated_at, count: 5000, text: '' },
    { seq: 'x', type: 'ad_blocked', count: 1 }, null] }), at(0));
  assert.equal(v.maxSeq, 13);
  assert.deepEqual(v.events.map(e => [e.seq, e.act, e.count]), [[10, 'crate', 1], [11, 'flies', ST.MAX_FLIES], [12, 'feast', 1]]);
  assert.equal(ST.map(file({ events: [] }), at(0)).maxSeq, null);
});

test('the first file adopts its events without playing them, later ones play what is new', () => {
  const v1 = ST.map(EXAMPLE, at(0));
  let r = ST.takeEvents(v1, null);
  assert.deepEqual(r, { play: [], lastSeq: 4411 });
  r = ST.takeEvents(v1, r.lastSeq);
  assert.deepEqual(r.play, []);
  const v2 = ST.map(file({ events: EXAMPLE.events.concat([
    { seq: 4413, type: 'import', at: EXAMPLE.generated_at, count: 1, text: 'IMPORTED · Example Film' },
    { seq: 4412, type: 'ad_blocked', at: EXAMPLE.generated_at, count: 2, text: '' }]) }), at(0));
  r = ST.takeEvents(v2, r.lastSeq);
  assert.deepEqual(r.play.map(e => e.seq), [4412, 4413]);
  assert.equal(r.lastSeq, 4413);
});

test('a seq that goes backwards is adopted without playing, as a restarted collector', () => {
  const v = ST.map(file({ events: [{ seq: 3, type: 'ip_banned', at: EXAMPLE.generated_at, count: 1, text: 'BANNED 198.51.100.4' }] }), at(0));
  assert.deepEqual(ST.takeEvents(v, 4411), { play: [], lastSeq: 3 });
  const none = ST.map(file({ events: [] }), at(0));
  assert.deepEqual(ST.takeEvents(none, 4411), { play: [], lastSeq: 4411 });
});

test('the quiet line\'s parts and an event\'s parts are read beside the text, as strings, or not at all', () => {
  const parts = [{ k: 'quiet' }, { k: 'up', n: '29' }, { k: 'backup', at: '03:12' }, { k: 'ads', n: '4,812', short: '4,812' }];
  assert.deepEqual(ST.map(file({ quiet_parts: parts }), at(0)).quietParts, parts);
  // a value of another kind, or too long, is left out of its part
  assert.deepEqual(ST.map(file({ quiet_parts: [{ k: 'up', n: 29 }, { k: 'backup', at: 'x'.repeat(201) }] }), at(0)).quietParts, [{ k: 'up' }, { k: 'backup' }]);
  // no parts, or a list the page cannot read: the quiet line as it is
  for (const bad of [undefined, null, 'ALL QUIET', {}, [], [{ n: '29' }], [{ k: '' }], [null], [{ k: 7 }], Array(17).fill({ k: 'quiet' })]) {
    assert.equal(ST.map(file({ quiet_parts: bad }), at(0)).quietParts, null, JSON.stringify(bad));
  }
  const v = ST.map(file({ events: [
    { seq: 1, type: 'ip_banned', at: EXAMPLE.generated_at, count: 1, text: 'BANNED 203.0.113.77 · sshd', parts: { addr: '203.0.113.77', jail: 'sshd' } },
    { seq: 2, type: 'import', at: EXAMPLE.generated_at, count: 1, text: 'IMPORTED · A Film', parts: { title: 'A Film', n: 3 } },
    { seq: 3, type: 'backup_done', at: EXAMPLE.generated_at, count: 1, text: 'BACKUP DONE 03:12', parts: 'at 03:12' },
    { seq: 4, type: 'ip_banned', at: EXAMPLE.generated_at, count: 1, text: 'BANNED 198.51.100.4' }] }), at(0));
  assert.deepEqual(v.events.map(e => [e.type, e.act, e.parts]), [
    ['ip_banned', 'goblin', { addr: '203.0.113.77', jail: 'sshd' }], ['import', 'crate', { title: 'A Film' }], ['backup_done', 'feast', null], ['ip_banned', 'goblin', null]]);
});

test('no signal keeps the knight\'s state under a red headline', () => {
  const w = ST.map(EXAMPLE, at(0)).w, n = ST.noSignal(w, 7 * 60 + 59);
  assert.equal(n.id, 'container_unhealthy');
  assert.equal(n.scene, 'house');
  assert.equal(n.st, 'crit');
  assert.equal(n.hl, 'NO SIGNAL');
  assert.equal(n.sub, 'collector silent for 7 min');
  assert.equal(w.hl, 'RADARR UNWELL');
  assert.equal(ST.noSignal(null, 30).id, 'idle');
  assert.equal(ST.noSignal(null, -30).sub, 'collector silent for 0 min');
});

test('no signal says the collector is silent only when it is: a report it wrote that the page cannot use is named as that', () => {
  const sub = problem => ST.noSignal(null, 425, problem).sub;
  assert.equal(sub('stale'), 'collector silent for 7 min');
  assert.equal(sub('unreachable'), 'collector silent for 7 min');
  assert.equal(sub('malformed'), 'the collector\'s report cannot be read');
  assert.equal(sub('schema'), 'the collector\'s report is of another version');
  // before any valid file, where the file does not say when it was written
  assert.equal(ST.noSignal(null, null, 'schema').sub, 'the collector\'s report is of another version');
});

test('a valid view carries the interval it was written at', () => {
  assert.equal(ST.map(EXAMPLE, at(0)).intervalS, 30);
  assert.equal(ST.map(file({ interval_s: 12.5 }), at(0)).intervalS, 12.5);
});

test('a valid file is shown; before the first one the page waits, and never starts the demo by itself', () => {
  const good = ST.map(EXAMPLE, at(0));
  assert.deepEqual(ST.judge(good, null, at(0)), { kind: 'live', ageS: 0 });
  assert.equal(ST.judge(ST.map(EXAMPLE, at(20)), good, at(20)).kind, 'live');
  // no file, or a fetch that failed: WAITING for the collector's first report
  assert.deepEqual(ST.judge({ ok: false, problem: 'unreachable', generatedAt: null }, null, at(0)), { kind: 'wait', ageS: null });
  // a file that was fetched but breaks the contract, or is not JSON: NO SIGNAL at once
  for (const v of [{ ok: false, problem: 'malformed', generatedAt: null }, ST.map(null, at(0)), ST.map(file({ interval_s: 0 }), at(0)), ST.map(file({ generated_at: 'soon' }), at(0))]) {
    assert.equal(v.problem, 'malformed');
    assert.equal(ST.judge(v, null, at(0)).kind, 'silent');
  }
  assert.deepEqual(JSON.parse(JSON.stringify(ST.WAITING)), { st: 'warn', hl: 'WAITING', sub: 'for the collector\'s first report' });
  assert.ok(Object.isFrozen(ST.WAITING));
  // no kind of first answer starts the demo
  for (const v of [{ ok: false, problem: 'unreachable', generatedAt: null }, ST.map(EXAMPLE, at(91)), ST.map(file({ schema: 2 }), at(0)), ST.map(null, at(0))]) {
    assert.notEqual(ST.judge(v, null, at(0)).kind, 'demo');
  }
});

test('a stale file or an unknown schema before any valid one is NO SIGNAL, with the file\'s own age', () => {
  // the collector stopped and the page reloaded: the file left behind, 7 minutes old
  const stale = ST.map(EXAMPLE, at(7 * 60 + 5));
  assert.equal(stale.problem, 'stale');
  assert.deepEqual(ST.judge(stale, null, at(7 * 60 + 5)), { kind: 'silent', ageS: 425 });
  assert.equal(ST.noSignal(null, 425).sub, 'collector silent for 7 min');
  assert.equal(ST.noSignal(null, 425).st, 'crit');
  // an unknown schema: its own age where it says when it was written, and none where it does not
  assert.deepEqual(ST.judge(ST.map(file({ schema: 2 }), at(130)), null, at(130)), { kind: 'silent', ageS: 130 });
  const none = ST.judge(ST.map(file({ schema: 2, generated_at: 'soon' }), at(0)), null, at(0));
  assert.deepEqual(none, { kind: 'silent', ageS: null });
});

test('a failed or unreadable fetch keeps the last valid state while that file is young enough', () => {
  const good = ST.map(EXAMPLE, at(0)), failed = { ok: false, problem: 'unreachable', generatedAt: null };
  assert.deepEqual(ST.judge(failed, good, at(5)), { kind: 'hold', ageS: 5 });
  assert.deepEqual(ST.judge(failed, good, at(90)), { kind: 'hold', ageS: 90 });
  assert.deepEqual(ST.judge(ST.map(file({ generated_at: 'soon' }), at(30)), good, at(30)), { kind: 'hold', ageS: 30 });
});

test('a failed fetch shows NO SIGNAL once the last valid file is older than three of its intervals', () => {
  const failed = { ok: false, problem: 'unreachable', generatedAt: null };
  assert.deepEqual(ST.judge(failed, ST.map(EXAMPLE, at(0)), at(91)), { kind: 'silent', ageS: 91 });
  const slow = ST.map(file({ interval_s: 300 }), at(0));
  assert.equal(ST.judge(failed, slow, at(899)).kind, 'hold');
  assert.deepEqual(ST.judge(failed, slow, at(901)), { kind: 'silent', ageS: 901 });
});

test('a stale file or an unknown schema shows NO SIGNAL at once', () => {
  const good = ST.map(EXAMPLE, at(0));
  assert.deepEqual(ST.judge(ST.map(file({ schema: 2 }), at(10)), good, at(10)), { kind: 'silent', ageS: 10 });
  // a stale file older than the last valid one: the age is the last valid file's
  const old = ST.map(file({ generated_at: new Date(GEN - 600e3).toISOString() }), at(10));
  assert.equal(old.problem, 'stale');
  assert.deepEqual(ST.judge(old, good, at(10)), { kind: 'silent', ageS: 10 });
  // the same file grown stale: its own age
  assert.deepEqual(ST.judge(ST.map(EXAMPLE, at(120)), good, at(120)), { kind: 'silent', ageS: 120 });
});

test('version.json names a version only as a plain string', () => {
  assert.equal(ST.versionOf({ version: 'd73439586760' }), 'd73439586760');
  for (const f of [null, [], 'd73439586760', {}, { version: 7 }, { version: '' }, { version: 'a b' }, { version: '<html>' }, { version: 'x'.repeat(65) }]) {
    assert.equal(ST.versionOf(f), null, JSON.stringify(f));
  }
});

test('a deployed page reloads when the deployed version differs from its own', () => {
  const now = 1e12;
  assert.equal(ST.reloadDue('aaaaaaaaaaaa', 'bbbbbbbbbbbb', null, now), true);
  assert.equal(ST.reloadDue('aaaaaaaaaaaa', 'aaaaaaaaaaaa', null, now), false);
  // a failed or malformed fetch does nothing
  for (const fetched of [null, undefined, '', 7, 'a b']) assert.equal(ST.reloadDue('aaaaaaaaaaaa', fetched, null, now), false);
});

test('the repository\'s own page never reloads', () => {
  const now = 1e12;
  for (const own of ['dev', '', null, undefined]) assert.equal(ST.reloadDue(own, 'bbbbbbbbbbbb', null, now), false, String(own));
  assert.equal(ST.reloadDue('aaaaaaaaaaaa', 'dev', null, now), false);
});

test('a reload for one version holds back another for 30 minutes', () => {
  const now = 1e12, G = ST.RELOAD_GUARD_MS, mark = at => ({ version: 'bbbbbbbbbbbb', at });
  assert.equal(G, 30 * 60 * 1000);
  // reloaded for this version and still not on it: wait out the 30 minutes
  assert.equal(ST.reloadDue('aaaaaaaaaaaa', 'bbbbbbbbbbbb', mark(now), now), false);
  assert.equal(ST.reloadDue('aaaaaaaaaaaa', 'bbbbbbbbbbbb', mark(now - G + 1), now), false);
  assert.equal(ST.reloadDue('aaaaaaaaaaaa', 'bbbbbbbbbbbb', mark(now - G), now), true);
  // a mark for another version holds nothing back
  assert.equal(ST.reloadDue('aaaaaaaaaaaa', 'cccccccccccc', mark(now), now), true);
  // a mark from the future, as after the clock was set back, holds nothing back
  assert.equal(ST.reloadDue('aaaaaaaaaaaa', 'bbbbbbbbbbbb', mark(now + 60e3), now), true);
  // a mark that cannot be read holds nothing back
  for (const last of ['junk', 7, [], { version: 'bbbbbbbbbbbb' }, { version: 'bbbbbbbbbbbb', at: 'now' }]) {
    assert.equal(ST.reloadDue('aaaaaaaaaaaa', 'bbbbbbbbbbbb', last, now), true, JSON.stringify(last));
  }
  // once on the new version, nothing to do whatever the mark says
  assert.equal(ST.reloadDue('bbbbbbbbbbbb', 'bbbbbbbbbbbb', mark(now), now), false);
});

// ---- The usage counts and the display's id ----------------------------------------------------

test('the file says whether the usage counts are on, and a file that does not say gives null', () => {
  assert.equal(ST.map(file({ analytics: { on: true } }), at(10)).analytics, true);
  assert.equal(ST.map(file({ analytics: { on: false } }), at(10)).analytics, false);
  for (const bad of [undefined, null, true, 'on', {}, { on: 'yes' }, { on: 1 }, [true]]) {
    const f = file({}); if (bad !== undefined) f.analytics = bad; else delete f.analytics;
    assert.equal(ST.map(f, at(10)).analytics, null, JSON.stringify(bad));
  }
});

/* A storage like the browser's; get or set may throw, and storage() itself may throw. */
function idStorage(held, o = {}) {
  const m = new Map(held === undefined ? [] : [[ST.DISPLAY_KEY, held]]);
  const st = { getItem: k => { if (o.getThrows) throw new Error('SecurityError'); return m.has(k) ? m.get(k) : null; },
    setItem: (k, v) => { if (o.setThrows) throw new Error('QuotaExceededError'); m.set(k, v); } };
  return { m, get: () => { if (o.none) throw new Error('SecurityError'); return st; } };
}
const bytes = n => Uint8Array.from({ length: n }, (_, i) => (i * 37 + 11) & 255);

test('a display makes its id once, 32 lowercase hex characters, and keeps it in its storage', () => {
  const s = idStorage();
  const id = ST.displayId(s.get, bytes);
  assert.match(id, /^[0-9a-f]{32}$/);
  assert.equal(id, Array.from(bytes(16), b => b.toString(16).padStart(2, '0')).join(''));
  assert.equal(s.m.get(ST.DISPLAY_KEY), id);
  // the next load finds it and makes none
  assert.equal(ST.displayId(s.get, () => { throw new Error('not called'); }), id);
  // a stored value of another form is replaced
  for (const held of ['', 'ABCDEF0123456789ABCDEF0123456789', 'a'.repeat(31), 'Robin']) {
    const t = idStorage(held), got = ST.displayId(t.get, bytes);
    assert.match(got, /^[0-9a-f]{32}$/); assert.equal(t.m.get(ST.DISPLAY_KEY), got, held);
  }
});

test('with no storage, or one that refuses, a display makes a fresh id each load', () => {
  let n = 0;
  const rnd = k => Uint8Array.from({ length: k }, () => n++ & 255);
  for (const o of [{ none: true }, { getThrows: true }, { setThrows: true }]) {
    const s = idStorage(undefined, o), a = ST.displayId(s.get, rnd), b = ST.displayId(s.get, rnd);
    assert.match(a, /^[0-9a-f]{32}$/); assert.match(b, /^[0-9a-f]{32}$/);
    assert.notEqual(a, b, JSON.stringify(o));
  }
  // a random source that fails still gives an id
  assert.match(ST.displayId(idStorage().get, () => { throw new Error('no crypto'); }), /^[0-9a-f]{32}$/);
});

test('the page posts its id to api/displays at load and every 30 minutes, and a failed post changes nothing', async () => {
  const posts = [], timers = [];
  const id = ST.reportDisplay({ storage: idStorage().get, random: bytes, every: (f, ms) => timers.push([f, ms]),
    fetch: (url, init) => { posts.push([url, init]); return Promise.reject(new Error('offline')); } });
  assert.equal(ST.DISPLAY_EVERY_MS, 30 * 60 * 1000);
  assert.equal(posts.length, 1);
  assert.deepEqual(posts[0], ['api/displays', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id }), cache: 'no-store' }]);
  assert.equal(timers.length, 1); assert.equal(timers[0][1], ST.DISPLAY_EVERY_MS);
  timers[0][0]();
  assert.equal(posts.length, 2); assert.equal(posts[1][1].body, posts[0][1].body);
  // the body holds the id alone, well inside the server's 256 bytes
  assert.deepEqual(Object.keys(JSON.parse(posts[0][1].body)), ['id']);
  // a fetch that throws at once is swallowed as well
  assert.doesNotThrow(() => ST.reportDisplay({ storage: idStorage().get, random: bytes, every: () => {}, fetch: () => { throw new Error('refused'); } }));
  await new Promise(r => setTimeout(r, 0));
});

// ---- The weather (facts.weather) and the sky -------------------------------------------------------

// The section of the weather draft's example (every place and figure invented), read 5 s after it was written.
const WEATHER = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures/weather-facts.json'), 'utf8'));
const AT = Date.parse(WEATHER.at), HOUR = 3600 * 1000;
const wx = over => Object.assign(JSON.parse(JSON.stringify(WEATHER)), over);
const ms = s => Date.parse(s);
const SUN = WEATHER.sun.map(d => [ms(d.rise), ms(d.set)]);
// The reading's temperature, rain on the way and spells, as the page reads them.
const RAIN = { what: 'rain', at: ms('2026-12-03T14:00:00Z') };
const SPELLS = [{ what: 'rain', from: ms('2026-12-03T13:00:00Z'), until: ms('2026-12-03T15:00:00Z') }, { what: 'sleet', from: ms('2026-12-03T17:00:00Z'), until: ms('2026-12-03T18:00:00Z') }];
const READ = { tempC: 7.4, rain: RAIN, rainKnown: true, spells: SPELLS, spellsKnown: true };

test('facts.weather is read into the view, a key the page does not know ignored, and no section is null', () => {
  const v = ST.map(file({ facts: Object.assign({}, EXAMPLE.facts, { weather: Object.assign(wx(), { pressure_hpa: 1012 }) }) }), at(5));
  assert.deepEqual(v.weather, Object.assign({ at: AT, now: 'rain', wind: 'breezy', code: 61, kmh: 22, sun: SUN }, READ));
  for (const facts of [EXAMPLE.facts, Object.assign({}, EXAMPLE.facts, { weather: null })]) assert.equal(ST.map(file({ facts }), at(5)).weather, null);
  assert.equal(ST.map(file({ facts: 'none' }), at(5)).weather, null);
  // a section given and refused for a breach is marked so, for the status page; none, or null, is not
  const refused = ST.map(file({ facts: Object.assign({}, EXAMPLE.facts, { weather: wx({ code: '61' }) }) }), at(5));
  assert.deepEqual([refused.weather, refused.weatherRefused], [null, true]);
  for (const facts of [EXAMPLE.facts, Object.assign({}, EXAMPLE.facts, { weather: null })]) assert.equal(ST.map(file({ facts }), at(5)).weatherRefused, false);
  assert.equal(v.weatherRefused, false);
});

test('a facts.weather that breaks section 2.1 reads as none, and a value the page does not know as null', () => {
  const none = { at: null, now: null, wind: null, code: null, wind_kmh: null };
  const refused = [[], 'rain', 5, ...['at', 'now', 'wind', 'code', 'wind_kmh', 'sun'].map(k => { const o = wx(); delete o[k]; return o; }),
    ...['2026-12-03 14:00:00Z', '2026-12-03T14:00:00+01:00', '2026-12-03T14:00:00.000Z', '2026-02-30T14:00:00Z', 1796306400000].map(a => wx({ at: a })),
    ...[100, -1, 1.5, '61'].map(code => wx({ code })), ...[501, -1, 2.5, '22'].map(k => wx({ wind_kmh: k })), wx({ now: 5 }), wx({ wind: true }),
    // at, wind, code and wind_kmh all null or all set, and now null whenever at is
    wx({ at: null }), wx({ code: null }), wx({ wind: null }), wx({ wind_kmh: null }), wx(Object.assign({}, none, { now: 'rain' }))];
  for (const sec of refused) assert.equal(ST.weatherOf(sec), null, JSON.stringify(sec).slice(0, 90));
  // no reading yet, an unknown code (now null) and values the page does not know are read
  assert.deepEqual(ST.weatherOf(wx(Object.assign(none, { rain: null, spells: [] }))), { at: null, now: null, wind: null, code: null, kmh: null, sun: SUN, tempC: null, rain: null, rainKnown: true, spells: null, spellsKnown: true });
  assert.equal(ST.weatherOf(wx({ now: null, code: 42 })).now, null);
  assert.deepEqual([ST.weatherOf(wx({ now: 'hail', wind: 'gale' })).now, ST.weatherOf(wx({ now: 'hail', wind: 'gale' })).wind], [null, null]);
  // a sun list that breaks its rules is no sun times, the reading kept
  const day = (rise, set) => ({ rise, set });
  for (const sun of [[], null, WEATHER.sun.concat(WEATHER.sun.slice(0, 2)), [5], [{ rise: WEATHER.sun[0].rise }], [day('2026-12-02T07:46:30Z', null)],
    [day(WEATHER.sun[0].set, WEATHER.sun[0].rise)], [WEATHER.sun[1], WEATHER.sun[0]], [day(WEATHER.sun[0].rise, WEATHER.sun[0].rise)], [day('07:46', null)]]) {
    const w = ST.weatherOf(wx({ sun }));
    assert.deepEqual([w.now, w.sun], ['rain', null], JSON.stringify(sun).slice(0, 90));
  }
  // a day the sun does not rise or set, one day alone, and nine
  assert.deepEqual(ST.weatherOf(wx({ sun: [day(null, null), day(null, '2026-12-03T10:02:00Z'), day('2026-12-04T09:58:00Z', null)] })).sun, [[null, null], [null, ms('2026-12-03T10:02:00Z')], [ms('2026-12-04T09:58:00Z'), null]]);
  assert.equal(ST.weatherOf(wx({ sun: WEATHER.sun.slice(0, 1) })).sun.length, 1);
  assert.equal(ST.weatherOf(wx({ sun: WEATHER.sun.concat([day('2026-12-10T07:55:00Z', '2026-12-10T15:51:00Z')]) })).sun.length, 9);
});

test('facts.weather\'s temperature, rain on the way and spells: nine keys, the six and the eight of older collectors, and each broken alone', () => {
  const six = wx(); delete six.temp_c; delete six.rain; delete six.spells;
  const sky = w => [w.at, w.now, w.wind, w.code, w.kmh, w.sun];
  // a collector from before them: none, and no rain to speak of
  assert.deepEqual(ST.weatherOf(six), { at: AT, now: 'rain', wind: 'breezy', code: 61, kmh: 22, sun: SUN, tempC: null, rain: null, rainKnown: false, spells: null, spellsKnown: false });
  // one from before the spells: rain on the way alone
  const eight = wx(); delete eight.spells;
  assert.deepEqual([ST.weatherOf(eight).rain, ST.weatherOf(eight).spells, ST.weatherOf(eight).spellsKnown], [RAIN, null, false]);
  // spells: none, an end not given, four, and each that breaks its rules set aside alone
  const spell = (what, from, until) => ({ what, from: '2026-12-03T' + from + ':00Z', until: until && '2026-12-03T' + until + ':00Z' });
  assert.deepEqual(ST.weatherOf(wx({ rain: null, spells: [] })).spells, []);
  assert.deepEqual(ST.weatherOf(wx({ spells: [spell('rain', '13:00', null)] })).spells, [{ what: 'rain', from: ms('2026-12-03T13:00:00Z'), until: null }]);
  assert.equal(ST.weatherOf(wx({ spells: [spell('rain', '13:00', '14:00'), spell('snow', '14:00', '15:00'), spell('sleet', '16:00', '17:00'), spell('rain', '18:00', null)] })).spells.length, 4);
  for (const spells of [null, 'rain', [5], [spell('hail', '13:00', '14:00')], [spell('rain', '13:00', '13:00')], [spell('rain', '14:00', '13:00')], [{ what: 'rain', from: '2026-12-03T13:00:00Z' }],
    [spell('rain', '13:00:30', '14:00')], [spell('rain', '13:00', '15:00'), spell('snow', '14:00', '16:00')], [spell('rain', '13:00', null), spell('snow', '14:00', '15:00')],
    [spell('rain', '13:00', '14:00'), spell('rain', '15:00', '16:00'), spell('rain', '17:00', '18:00'), spell('rain', '19:00', '20:00'), spell('rain', '21:00', '22:00')]]) {
    const w = ST.weatherOf(wx({ spells }));
    assert.deepEqual([w.spells, w.spellsKnown, w.rain, ...sky(w)], [null, true, RAIN, AT, 'rain', 'breezy', 61, 22, SUN], JSON.stringify(spells));
  }
  // each kind of rain, a dry day and no temperature
  for (const what of ST.RAIN_KINDS) assert.deepEqual(ST.weatherOf(wx({ rain: { what, at: '2026-12-03T16:00:00Z' } })).rain, { what, at: ms('2026-12-03T16:00:00Z') });
  assert.deepEqual([ST.weatherOf(wx({ rain: null })).rain, ST.weatherOf(wx({ rain: null })).rainKnown], [null, true]);
  assert.equal(ST.weatherOf(wx({ temp_c: null })).tempC, null);
  for (const t of [-100, 100, 0, -0.4, 31.6]) assert.equal(ST.weatherOf(wx({ temp_c: t })).tempC, t);
  // a value that breaks its rule is read as none, alone: the sky's reading still stands
  for (const temp_c of [-100.1, 100.1, '7.4', true, [7.4], { c: 7.4 }]) {
    const w = ST.weatherOf(wx({ temp_c }));
    assert.deepEqual([w.tempC, w.rain, ...sky(w)], [null, RAIN, AT, 'rain', 'breezy', 61, 22, SUN], JSON.stringify(temp_c));
  }
  for (const rain of ['rain', 18, [], { what: 'hail', at: '2026-12-03T16:00:00Z' }, { what: 'rain' }, { at: '2026-12-03T16:00:00Z' },
    { what: 'rain', at: '2026-12-03T16:00Z' }, { what: 'rain', at: '2026-12-03T16:00:30Z' }, { what: 'rain', at: 1796313600000 }, { what: 'Rain', at: '2026-12-03T16:00:00Z' }]) {
    const w = ST.weatherOf(wx({ rain }));
    assert.deepEqual([w.rain, w.tempC, ...sky(w)], [null, 7.4, AT, 'rain', 'breezy', 61, 22, SUN], JSON.stringify(rain));
  }
});

test('the docs\' weather example is read whole, with its temperature, rain on the way and the unit\'s default', () => {
  const ex = BLOCKS.find(b => b.facts && b.facts.weather);
  const v = ST.map(ex, Date.parse(ex.generated_at) + 5000);
  assert.deepEqual(v.weather, Object.assign({ at: AT, now: 'rain', wind: 'breezy', code: 61, kmh: 22, sun: SUN }, READ));
  assert.deepEqual(ex.facts.weather, WEATHER, 'tests/web/fixtures/weather-facts.json is the example\'s section');
  assert.equal(v.quietParts[1].k, 'rain');
  assert.equal(v.defaults.display.temperature, 'fahrenheit');
});

test('the temperature now: the reading\'s while it is within two hours of the page\'s clock either way', () => {
  const view = sec => ({ weather: ST.weatherOf(sec) });
  for (const t of [AT, AT - 2 * HOUR, AT + 2 * HOUR]) assert.equal(ST.tempNow(view(wx()), t), 7.4, String(t - AT));
  for (const t of [AT - 2 * HOUR - 1, AT + 2 * HOUR + 1]) assert.equal(ST.tempNow(view(wx()), t), null, String(t - AT));
  for (const v of [null, {}, { weather: null }, view(wx({ temp_c: null })), view(wx({ at: null, now: null, wind: null, code: null, wind_kmh: null }))]) assert.equal(ST.tempNow(v, AT), null);
  assert.equal(ST.tempNow(view(wx({ temp_c: -0.4 })), AT), -0.4);
});

test('the temperature\'s words: the nearest whole degree, a half away from zero, in Celsius or Fahrenheit, never -0', () => {
  const TABLE = [[7.4, '7°', '45°'], [2.5, '3°', '37°'], [-0.4, '0°', '31°'], [-0.5, '-1°', '31°'], [-40, '-40°', '-40°'], [31.6, '32°', '89°'],
    [0, '0°', '32°'], [-17.8, '-18°', '0°'], [-17.7, '-18°', '0°'], [-17.5, '-18°', '1°'], [-100, '-100°', '-148°'], [100, '100°', '212°']];
  for (const [c, cel, fah] of TABLE) assert.deepEqual([ST.temperature(c, 'celsius'), ST.temperature(c, 'fahrenheit')], [cel, fah], String(c));
  // Celsius for any unit but Fahrenheit
  for (const unit of [undefined, null, 'kelvin', 'f']) assert.equal(ST.temperature(7.4, unit), '7°');
  for (let c = -2; c <= 2; c += 0.1) for (const unit of ['celsius', 'fahrenheit']) assert.ok(!ST.temperature(c, unit).startsWith('-0'), c + ' ' + unit);
});

test('the readout under the clock: the temperature and the rain, calm or under a headline alike, and none at a warning', () => {
  const R = (st, temp, rain, unit = 'celsius') => ST.readout({ st, temp, rain }, unit);
  // all quiet, a condition at a quiet level (streaming), at work or asleep: the temperature and the
  // rain, either alone; the calm screen has no weather line, so the readout is the same there
  for (const st of ['info', 'ok', 'sleep']) {
    assert.equal(R(st, 7.4, 'RAIN 18:00'), '7° · RAIN 18:00', st);
    assert.equal(R(st, null, 'SNOW 16:00'), 'SNOW 16:00', st);
    assert.equal(R(st, -2, ''), '-2°', st);
    assert.equal(R(st, null, ''), '', st);
  }
  assert.equal(R('ok', 7.4, ' RAIN UNTIL 00:00 '), '7° · RAIN UNTIL 00:00');
  assert.equal(R('sleep', -2.4, 'SLEET 23:00', 'fahrenheit'), '28° · SLEET 23:00');
  // a headline makes no difference: the key is not read
  assert.equal(ST.readout({ st: 'ok', headline: false, temp: 7.4, rain: 'RAIN 18:00' }, 'celsius'), '7° · RAIN 18:00');
  // a warning or a critical condition, NO SIGNAL among them, and a level the page does not know: none
  for (const st of ['warn', 'crit', 'unknown', undefined]) assert.equal(R(st, 7.4, 'RAIN 18:00'), '', String(st));
  // a temperature that is no number, and no readout at all
  for (const temp of [NaN, Infinity, '7', undefined]) assert.equal(R('info', temp, 'RAIN 18:00'), 'RAIN 18:00', String(temp));
  for (const o of [null, undefined, 'ok']) assert.equal(ST.readout(o, 'celsius'), '');
});

test('the readings\' hooks: tc=, rn=, rd=, rg= and wc=, and a value the page cannot read ignored with a line', () => {
  const lines = [], hooks = h => ST.readingsHooks(k => h[k], l => lines.push(l));
  const NONE = { temp: null, rain: null, spells: null, texts: null, rg: null, code: null };
  assert.deepEqual(hooks({}), NONE);
  assert.deepEqual(hooks({ tc: '7', rn: 'rain:18:00', rd: '212W,68% tank', rg: '1' }),
    { temp: 7, rain: { k: 'rain', at: '18:00' }, spells: [{ k: 'rain', from: '18:00', until: null }], texts: ['212W', '68% tank'], rg: true, code: null });
  assert.deepEqual(hooks({ tc: '-3.6', rn: 'sleet:23:00', rd: ' 212W ', rg: '0', wc: '56' }),
    { temp: -3.6, rain: { k: 'sleet', at: '23:00' }, spells: [{ k: 'sleet', from: '23:00', until: null }], texts: ['212W'], rg: false, code: 56 });
  // rn= takes an end, and up to four spells; the quiet line's part is the first's
  assert.deepEqual(hooks({ rn: 'rain:13:00-16:00,snow:21:00-02:00' }).spells, [{ k: 'rain', from: '13:00', until: '16:00' }, { k: 'snow', from: '21:00', until: '02:00' }]);
  assert.deepEqual(hooks({ rn: 'rain:13:00-16:00,snow:21:00' }).rain, { k: 'rain', at: '13:00' });
  assert.equal(hooks({ rn: 'rain:01:00,rain:03:00,rain:05:00,rain:07:00' }).spells.length, 4);
  for (const wc of ['0', '99', '7']) assert.equal(hooks({ wc }).code, Number(wc));
  for (const tc of ['60', '-60', '0', '12.25']) assert.equal(hooks({ tc }).temp, Number(tc));
  assert.equal(hooks({ rn: 'snow:00:00' }).rain.k, 'snow');
  assert.deepEqual(hooks({ rd: '21.53°C loft,  a   b ' }).texts, ['21.53°C loft', 'a b']);
  assert.deepEqual(hooks({ rd: 'x'.repeat(20) }).texts, ['x'.repeat(20)]);
  assert.deepEqual(hooks({ rd: '212W,68% tank,21°C loft,PV 1kW' }).texts, ['212W', '68% tank', '21°C loft', 'PV 1kW'], 'up to four, as the collector sends');
  assert.deepEqual(lines, []);
  const bad = [{ tc: '61' }, { tc: '-60.5' }, { tc: '' }, { tc: 'warm' }, { rn: 'hail:18:00' }, { rn: 'rain:24:00' }, { rn: 'rain:18:0' }, { rn: 'rain' },
    { rn: 'rain:18:00-' }, { rn: 'rain:18:00-25:00' }, { rn: 'rain:18:00,' }, { rn: 'rain:01:00,rain:03:00,rain:05:00,rain:07:00,rain:09:00' },
    { rd: 'a,b,c,d,e' }, { rd: '' }, { rd: 'a,,b' }, { rd: 'x'.repeat(21) }, { rg: '2' }, { rg: 'on' }, { wc: '100' }, { wc: '-1' }, { wc: 'rain' }, { wc: '' }];
  for (const h of bad) assert.deepEqual(hooks(h), NONE, JSON.stringify(h));
  assert.equal(lines.length, bad.length);
  assert.ok(lines.every(l => l.startsWith('knightwatcher: readings: ') && l.includes('in the address is ignored')), lines.join('\n'));
  assert.ok(lines[0].includes('tc= "61"'));
});

test('the sky follows section 2.4: off without weather, the reading while within 2 hours either way, clear and calm otherwise', () => {
  const view = sec => ({ weather: ST.weatherOf(sec) });
  const OFF = { off: true, sun: null, now: 'clear', wind: 'calm', at: null, stale: false, fresh: false };
  for (const v of [null, {}, { weather: null }]) assert.deepEqual(ST.skyOf(v, AT), OFF);
  // exactly 2 hours from the clock is fresh, either way; 2 hours and 1 ms is stale, the sun times kept,
  // and the clear and calm it then draws is no fresh reading, so no change of weather
  for (const t of [AT, AT - 2 * HOUR, AT + 2 * HOUR]) assert.deepEqual(ST.skyOf(view(wx()), t), { off: false, sun: SUN, now: 'rain', wind: 'breezy', at: AT, stale: false, fresh: true }, String(t - AT));
  for (const t of [AT - 2 * HOUR - 1, AT + 2 * HOUR + 1]) assert.deepEqual(ST.skyOf(view(wx()), t), { off: false, sun: SUN, now: 'clear', wind: 'calm', at: AT, stale: true, fresh: false }, String(t - AT));
  // no reading yet; an unknown code or state is clear, and a wind the page does not know calm; a
  // state not known is no fresh reading either
  assert.deepEqual(ST.skyOf(view(wx({ at: null, now: null, wind: null, code: null, wind_kmh: null })), AT), { off: false, sun: SUN, now: 'clear', wind: 'calm', at: null, stale: false, fresh: false });
  assert.deepEqual([ST.skyOf(view(wx({ now: null })), AT).now, ST.skyOf(view(wx({ now: 'hail', wind: 'gale' })), AT).wind], ['clear', 'calm']);
  assert.deepEqual([ST.skyOf(view(wx({ now: null })), AT).fresh, ST.skyOf(view(wx({ wind: 'gale' })), AT).fresh], [false, true]);
  assert.equal(ST.skyOf(view(wx({ now: 'thunder', wind: 'strong' })), AT).now, 'thunder');
});

test('the sky\'s hooks: tod= in its three forms, wx=, wn= and wxa=, and a value the page does not know ignored with a line', () => {
  const lines = [], hooks = h => ST.skyHooks(k => h[k], l => lines.push(l));
  assert.deepEqual(hooks({}), { tod: null, wx: null, wn: null, ago: null });
  assert.deepEqual(hooks({ tod: '12:00', wx: 'off', wn: 'strong', wxa: 'rain:0.75' }), { tod: '12:00', wx: 'off', wn: 'strong', ago: { from: 'rain', min: 0.75 } });
  for (const s of ST.SKY_STATES) assert.equal(hooks({ wx: s }).wx, s);
  assert.deepEqual(lines, []);
  const day = new Date(2026, 11, 3, 9, 30).getTime();
  assert.equal(ST.todOf('07:47', day), new Date(2026, 11, 3, 7, 47).getTime());
  assert.equal(ST.todOf('15:53:20', day), new Date(2026, 11, 3, 15, 53, 20).getTime());
  assert.equal(ST.todOf('2026-06-21T04:43', day), new Date(2026, 5, 21, 4, 43).getTime());
  assert.equal(ST.todOf('2026-06-21T04:43:07', day), new Date(2026, 5, 21, 4, 43, 7).getTime());
  for (const t of ['24:00', '12:60', '12:00:60', '1200', '7:47', '2026-02-30T12:00', '2026-6-21T04:43', '12:00Z']) assert.equal(ST.todOf(t, day), null, t);
  const bad = hooks({ tod: '25:00', wx: 'hail', wn: 'gale', wxa: 'rain' });
  assert.deepEqual(bad, { tod: null, wx: null, wn: null, ago: null });
  assert.deepEqual([hooks({ wxa: 'hail:5' }).ago, hooks({ wxa: 'rain:-1' }).ago, hooks({ wxa: 'off:5' }).ago], [null, null, null]);
  assert.equal(lines.length, 7);
  assert.match(lines[0], /^knightwatcher: sky: tod= "25:00" in the address is ignored: /);
  assert.ok(['wx= "hail"', 'wn= "gale"', 'wxa= "rain"'].every((w, i) => lines[i + 1].includes(w)), lines.join('\n'));
});

test('input.sky: the file\'s weather, the hooks over it, the demo\'s sun day, and nothing asked for is off', () => {
  const base = ST.skyOf({ weather: ST.weatherOf(wx()) }, AT), clock = new Date(2026, 11, 3, 12).getTime(), off = ST.skyOf(null, AT);
  const sky = (b, spec, demo) => ST.skyInput({ base: b, spec, clock, demo, flash: false, ago: { from: 'cloud', min: 30 } });
  const OFF = { off: true, sun: null, now: 'clear', wind: 'calm', clock, flash: false, ago: null };
  assert.deepEqual(sky(base, {}), { off: false, sun: SUN, fresh: true, now: 'rain', wind: 'breezy', clock, flash: false, ago: { from: 'cloud', min: 30 } });
  // a stale reading is no fresh one, unless the address gives the weather
  const stale = ST.skyOf({ weather: ST.weatherOf(wx()) }, AT + 3 * HOUR);
  assert.deepEqual([sky(stale, {}).fresh, sky(stale, { wx: 'rain' }).fresh, sky(null, { tod: '12:00' }, true).fresh], [false, true, true]);
  for (const [b, spec, demo] of [[off, {}], [null, {}, true], [base, { wx: 'off', tod: '12:00' }], [null, { wn: 'strong' }, true], [off, { wn: 'strong' }]]) assert.deepEqual(sky(b, spec, demo), OFF);
  // wx= and wn= over the file's; wn= is calm when wx= comes without it
  assert.deepEqual([sky(base, { wx: 'snow' }).now, sky(base, { wx: 'snow' }).wind, sky(base, { wx: 'snow', wn: 'strong' }).wind, sky(base, { wn: 'strong' }).now], ['snow', 'calm', 'strong', 'rain']);
  // with no weather in the file, tod= draws a clear, calm sky on the demo's sun day, and wx= alone one with no sun times
  const days = ST.sunDay(clock);
  assert.deepEqual(sky(off, { tod: '12:00' }), { off: false, sun: days, fresh: true, now: 'clear', wind: 'calm', clock, flash: false, ago: { from: 'cloud', min: 30 } });
  assert.deepEqual([sky(off, { wx: 'rain' }).sun, sky(off, { wx: 'rain' }).now], [null, 'rain']);
  assert.deepEqual(sky(base, { tod: '12:00' }).sun, SUN, 'the file\'s sun times stand');
  assert.equal(sky(null, { wx: 'fog' }, true).sun, days);
  // the demo's sun day: 07:47 to 15:53, local, from the day before the clock's to a week after
  assert.equal(days.length, 9);
  days.forEach(([r, s], i) => assert.deepEqual([r, s], [new Date(2026, 11, 2 + i, 7, 47).getTime(), new Date(2026, 11, 2 + i, 15, 53).getTime()]));
  assert.equal(ST.sunDay(clock + 3600 * 1000), days, 'the same day gives the same list');
});

// ---- What the creatures go by --------------------------------------------------------------------

test('a full disk says how full in fifths, 1 to 5, and 1 where the file does not say; no other condition and no check does', () => {
  const of = (c, id = 'disk_full') => ST.map(Object.assign({}, EXAMPLE, { conditions: [Object.assign({ id, level: 'warning', headline: 'DISK', detail: '', since: EXAMPLE.generated_at }, c)] }), Date.parse(EXAMPLE.generated_at)).w;
  for (const n of [1, 2, 3, 4, 5]) assert.equal(of({ fifths: n }).fifths, n);
  for (const n of [undefined, null, 0, 6, 2.5, '3', true]) assert.equal(of({ fifths: n }).fifths, 1, String(n));
  assert.equal(of({ as: 'disk_full' }, 'check:disk').fifths, 1);
  assert.equal('fifths' in of({ fifths: 3 }, 'attack'), false);
});

test('the view gives every condition up by the id it is acted as, the one shown first; none while all is quiet', () => {
  const view = conditions => ST.map(Object.assign({}, EXAMPLE, { conditions }), Date.parse(EXAMPLE.generated_at)), c = (id, level, more) => Object.assign({ id, level, headline: 'X', detail: '', since: EXAMPLE.generated_at }, more);
  const v = view([c('attack', 'critical'), c('disk_full', 'warning'), c('memory_tight', 'warning'), c('check:nas', 'warning', { as: 'wan_down' }), c('of a later collector', 'warning')]);
  assert.equal(v.w.id, 'attack');
  assert.deepEqual(v.acting, ['attack', 'disk_full', 'cpu_hot', 'wan_down']);
  assert.deepEqual(view([]).acting, []);
});

// ---- The realm ------------------------------------------------------------------------------------

test('the realm section: as the example gives it, off, a collector with no purse yet, none at all, and what the page refuses in it', () => {
  const v = ST.map(EXAMPLE, Date.parse(EXAMPLE.generated_at));
  assert.equal(v.ok, true);
  assert.deepEqual(v.realm, {
    on: true, open: false, purse: 412, earned: 1532, rate: 8, ledger: { rate: '+8/h' }, renown: { score: 32, days: 3, fixes: 2 },
    owned: ['kw.medieval/tankard', 'kw.medieval/birdcage', 'kw.medieval/pennant'],
    knight: { medieval: { camp: { decor2: 'kw.medieval/tankard' }, court: { decor1: 'kw.medieval/pennant' } } },
    wish: { item: 'kw.medieval/hourglass', price: 600 }, today: { crowns: 131, wages: 118 },
    orders: [{ id: '6f1c0b9e2d4a47e88a3e1c5d7b9f0a12', result: 'bought' }], admin: null, problem: null,
    bestiary: EXAMPLE.realm.bestiary, trophies: EXAMPLE.realm.trophies });
  // a collector from before the realm writes none; with the realm off, what is owned, the
  // knight's placements and the trophies alone, empty where the file gives none, and put right by the same rules
  assert.equal(ST.realmOf(undefined), null);
  assert.equal(ST.realmOf({ purse: 3 }), null);
  assert.deepEqual(ST.realmOf({ on: false, purse: 3 }), { on: false, owned: [], knight: {}, trophies: [] });
  assert.deepEqual(ST.realmOf(Object.assign({}, EXAMPLE.realm, { on: false, open: true })), { on: false, owned: v.realm.owned, knight: v.realm.knight, trophies: v.realm.trophies });
  assert.deepEqual(ST.realmOf({ on: false, owned: ['kw.medieval/horn', 7], knight: { medieval: { camp: { decor2: 7, decor1: 'kw.medieval/horn' }, yard: 3 }, other: [] } }),
    { on: false, owned: ['kw.medieval/horn'], knight: { medieval: { camp: { decor1: 'kw.medieval/horn' } } }, trophies: [] });
  // on, with no purse: the realm file could not be read, and the problem says why
  assert.deepEqual(ST.realmOf({ on: true, purse: null, problem: 'the realm file is not valid JSON' }), { on: true, open: false, problem: 'the realm file is not valid JSON', admin: null, purse: null });
  // the bestiary and the trophies: none from a collector of before, and each entry of an id the page
  // does not know, of a wrong type or given twice left out
  const was = Object.assign({}, EXAMPLE.realm); delete was.bestiary; delete was.trophies;
  assert.deepEqual([ST.realmOf(was).bestiary, ST.realmOf(was).trophies], [null, []]);
  assert.deepEqual([ST.realmOf(Object.assign({}, was, { bestiary: [], trophies: {} })).bestiary, ST.realmOf(Object.assign({}, was, { bestiary: { met: 3 } })).bestiary], [null, null]);
  const at = '2026-01-13T03:11:50Z', b = ST.realmOf(Object.assign({}, was, {
    bestiary: { since: 'then', met: [{ id: 'ghost', first: at, count: 2, more: 1 }, { id: 'ghost', first: at, count: 3 }, { id: 'dragon', first: at, count: 1 }, { id: 'rat', first: 7, count: 1 }, { id: 'fly', first: at, count: 0 }, null],
      ahead: [{ id: 'troll.1', have: 0, of: 1, reach: true, more: 1 }, { id: 'troll.2', have: 0, of: 1, reach: true }, { id: 'crow.1', have: -1, of: 1, reach: true }, { id: 'rats.1', have: 0, of: 1, reach: 1 }] },
    trophies: [{ id: 'ghost.1', at, more: 1 }, { id: 'ghost.1', at }, { id: 'ghost.2', at }, { id: 'rats.1' }, 'troll.1'] }));
  assert.deepEqual([b.bestiary, b.trophies], [{ since: null, met: [{ id: 'ghost', first: at, count: 2 }], ahead: [{ id: 'troll.1', have: 0, of: 1, reach: true }] }, [{ id: 'ghost.1', at }]]);
  // the creatures are the collector's, in its order
  assert.deepEqual(ST.CREATURES, /^CREATURES = \(([^)]*)\)/m.exec(fs.readFileSync(path.join(__dirname, '../../collector/realm/bestiary.py'), 'utf8'))[1].match(/\w+/g));
  // ledger text the font cannot draw, a knight's placement that is not a name, and an order id that
  // is not 32 hex digits are each left out
  const r = ST.realmOf(Object.assign({}, EXAMPLE.realm, { ledger: { total: '412', rate: '<b>' }, knight: { medieval: { camp: { decor2: 7, decor1: 'kw.medieval/horn' } } },
    orders: [{ id: 'x', result: 'bought' }, { id: 'a'.repeat(32), result: 'short' }] }));
  assert.deepEqual([r.ledger, r.knight, r.orders], [{ rate: '' }, { medieval: { camp: { decor1: 'kw.medieval/horn' } } }, [{ id: 'a'.repeat(32), result: 'short' }]]);
});

test('the tally\'s figures: the purse in full up to 99,999 and in short above, at most six characters; the rate as the collector writes it, value for value', () => {
  const COUNTS = [[0, '0'], [7, '7'], [999, '999'], [1000, '1,000'], [4812, '4,812'], [9999, '9,999'], [10000, '10,000'], [12480, '12,480'], [99950, '99,950'], [99999, '99,999'],
    [100000, '100k'], [240000, '240k'], [999999, '999k'], [1000000, '1.0M'], [1400000, '1.4M'], [99949999, '99.9M'], [99950000, '100M'], [9999999999, '9999M']];
  for (const [n, want] of COUNTS) { assert.equal(ST.tallyCount(n), want, String(n)); assert.ok(want.length <= 6); }
  // the collector's own answers (collector/realm/shop.py ledger_rate)
  for (const [n, want] of [[0, '+0/h'], [14, '+14/h'], [999, '+999/h'], [1000, '+1k/h'], [25000, '+25k/h']]) assert.equal(ST.ledgerRate(n), want, String(n));
});

// ---- What the wall cannot read ------------------------------------------------------------------------

test('a source counts as failed once it has failed for five minutes by the file\'s clock, and no longer once it reads', () => {
  const T = Date.parse('2026-12-16T12:00:00Z'), MIN = 60000;
  const view = (min, ...sources) => ({ generatedAt: T + min * MIN, sources: sources.map(([name, ok, at]) => ({ name, ok, at: T + at * MIN, error: ok ? '' : 'timed out' })) });
  let was = {};
  const names = (...a) => { const r = ST.failedSources(view(...a), was); was = r.since; return r.list.map(x => x.name); };
  // one read that went wrong says nothing; each later failed read has a later time, and the start stands
  assert.deepEqual(names(0, ['sonarr', false, 0], ['radarr', true, 0]), []);
  assert.deepEqual(names(4.9, ['sonarr', false, 4.9], ['radarr', true, 4.9]), []);
  assert.deepEqual(names(5, ['sonarr', false, 5], ['radarr', true, 5]), ['Sonarr']);
  // a read that works starts it again
  assert.deepEqual(names(6, ['sonarr', true, 6], ['radarr', true, 6]), []);
  assert.deepEqual(names(7, ['sonarr', false, 7], ['radarr', false, 7]), []);
  assert.deepEqual(names(12, ['sonarr', false, 12], ['radarr', false, 12]), ['Sonarr', 'Radarr']);
  // a source taken out of the file is forgotten
  assert.deepEqual(names(13, ['radarr', false, 13]), ['Radarr']);
  assert.deepEqual(Object.keys(was), ['radarr']);
});

test('a page just opened counts a source that gave up long ago at once, and never one whose first read is still running', () => {
  const T = Date.parse('2026-12-16T12:00:00Z'), one = s => ST.failedSources({ generatedAt: T, sources: [Object.assign({ name: 'constructor', ok: false, at: T, error: '' }, s)] }, {});
  assert.equal(one({ at: T - 3600e3, error: 'HTTP 500' }).list.length, 1);
  assert.equal(one({ at: T - 3600e3, error: 'first read still running' }).list.length, 0);
  assert.equal(one({ at: T }).list.length, 0);
  // no time, or one yet to come, counts from now
  for (const at of [null, T + 3600e3]) assert.deepEqual({ ...one({ at }).since }, { constructor: T });
});

test('what is wrong is told from the collector\'s own texts, which the collector still writes', () => {
  const of = (id, error) => ST.faultOf(id, error);
  for (const [fault, ...errors] of [
    ['nokey', 'KW_SONARR_API_KEY missing', 'KW_ADGUARD_USER and KW_ADGUARD_PASSWORD missing'],
    ['badkey', 'HTTP 401: credentials refused', 'HTTP 403: credentials refused; paused until 14:20'],
    ['config', 'not a valid web address', 'no fail2ban database at sources.security.database', 'not a fail2ban database'],
    // 429 is a service that asks for fewer requests, whatever the collector's text says
    ['service', 'HTTP 429: credentials refused; paused until 14:20', 'HTTP 502', 'timed out', 'previous read still running', 'connection refused', 'no route to host', 'name not resolved'],
    ['file', 'cannot read the backup log (No such file or directory)', 'cannot open the fail2ban database (see the read ACL in configuration.md)', 'fail2ban database busy'],
    ['reply', 'HTTP 404', 'response is not JSON', 'nothing at $.data', 'TLS error', 'something new', '']
  ]) for (const t of errors) assert.equal(of('sonarr', t), fault, t);
  // a check that failed says so, never that the machine it asks after is down
  for (const id of ['device:NAS', 'pi', 'wan', 'dns']) assert.equal(of(id, 'timed out'), 'check', id);
  const py = f => fs.readFileSync(path.join(__dirname, '../../collector', f), 'utf8');
  for (const [f, ...texts] of [['net.py', '{exc.code}: credentials refused', '"timed out"', '"not a valid web address"', '"connection refused"', '"name not resolved"', '"name lookup timed out"'],
    ['conditions.py', 'FIRST_READ = "first read still running"'], ['runner.py', '"previous read still running"'], ['sources/__init__.py', "{' and '.join(self.variables)} missing"],
    ['providers/fail2ban.py', '"no fail2ban database at sources.security.database"', '"sources.security.database is a folder', '"not a fail2ban database"'],
    ['kinds/usage.py', 'the provider reads several machines;', 'the provider reads one machine;'], ['sources/backup.py', 'cannot read the backup log']]) for (const t of texts) assert.ok(py(f).includes(t), f + ': ' + t);
});

test('failed sources are named as the owner knows them, what only they can mend first, and take turns of eight seconds', () => {
  const T = Date.parse('2026-12-16T12:00:00Z'), bad = (name, error) => ({ name, ok: false, at: T - 3600e3, error });
  const { list } = ST.failedSources({ generatedAt: T, sources: [bad('streams', 'timed out'), bad('device:NAS', 'timed out'), bad('sonarr', 'HTTP 401: credentials refused'), bad('json:tank', 'HTTP 404'), bad('lidarr', 'KW_LIDARR_API_KEY missing')] }, {});
  const q = { parts: [{ k: 'quiet' }, { k: 'up', n: '29' }], own: 'ALL QUIET · 29 up' };
  // the fault stands where ALL QUIET was, in the parts and the collector's own line alike
  assert.deepEqual(list.map(x => ST.withFailed(q, x).own), ['Sonarr: key refused', 'Lidarr: key missing', 'Stream server: service down', 'NAS: check failed', 'tank: unexpected reply'].map(t => t + ' · 29 up'));
  assert.deepEqual(list.map(ST.failedWords), ['Sonarr: key refused', 'Lidarr: key missing', 'Stream server: service down', 'NAS: check failed', 'tank: unexpected reply']);
  assert.deepEqual(ST.withFailed(q, list[0]).parts, [{ k: 'failed', text: 'Sonarr: key refused' }, { k: 'up', n: '29' }]);
  assert.deepEqual([0, 7999, 8000, 39999, 40000].map(t => ST.failedTurn(5, t)), [0, 0, 1, 4, 0]);
  assert.deepEqual([ST.failedTurn(0, 9000), ST.failedTurn(1, 9000)], [0, 0]);
  // none failed, a file with no parts, and one with no line either
  assert.equal(ST.withFailed(q, undefined), q);
  assert.deepEqual(ST.withFailed({ parts: null, own: '' }, list[0]), { parts: null, own: 'Sonarr: key refused' });
  // every source of the collector's own has a name, and the address's fl= takes each fault
  const own = ST.map(EXAMPLE, at(10)).sources.map(s => s.name);
  for (const id of own.concat(['host', 'wan', 'dns', 'weather', 'backup', 'updates', 'ssh', 'streams', 'security', 'sonarr', 'radarr', 'lidarr'])) assert.notEqual(ST.sourceName(id), id, id);
  assert.deepEqual(ST.failedFromHook('sonarr/badkey,json:tank/reply,x,pi/constructor,<b>/file'), [{ name: 'Sonarr', fault: 'badkey' }, { name: 'tank', fault: 'reply' }]);
  assert.deepEqual(ST.failedFromHook(''), []);
});

// ---- The seasons ----------------------------------------------------------------------------------

const PK = require('../../web/js/pack.js');
const SEASONS_TABLE = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures/seasons.json'), 'utf8')).days;

test('the seasons: as the example gives them, none from a collector of before, and each entry the page cannot read left out', () => {
  const ex = BLOCKS.find(b => Array.isArray(b.seasons)), v = ST.map(ex, Date.parse(ex.generated_at));
  assert.equal(v.ok, true);
  assert.deepEqual(v.seasons, [{ id: 'midwinter', from: '2026-12-01', to: '2027-01-01' }]);
  // a collector from before the seasons writes none, and a file with none on an empty list
  assert.deepEqual([ST.map(EXAMPLE, at(10)).seasons, ST.map(file({ seasons: [] }), at(10)).seasons], [[], []]);
  // a key the page cannot read is none, and of a list each entry of an id the page does not know,
  // given twice, with a date that is not YYYY-MM-DD or that ends before it starts, is left out
  for (const bad of [{}, 'midwinter', 7, null]) assert.deepEqual(ST.seasonsOf(bad), [], JSON.stringify(bad));
  const mid = { id: 'midwinter', from: '2026-12-01', to: '2027-01-01' };
  assert.deepEqual(ST.seasonsOf([{ id: 'christmas', from: '2026-12-24', to: '2026-12-26' }, { id: 'halloween', from: '2026-10-31', to: '2026-10-30' }, { id: 'household', from: '2026-12-20T00:00', to: '2026-12-21' },
    { id: 'anniversary', from: '2026-12-20', to: 20261221 }, null, Object.assign({ name: 'later' }, mid), mid, { id: 'anniversary', from: '2026-12-20', to: '2026-12-20' }]),
  [mid, { id: 'anniversary', from: '2026-12-20', to: '2026-12-20' }]);
  // a date of the household's own keeps its name, and stands without one the page cannot read
  const day = { id: 'household', from: '2026-12-20', to: '2026-12-20' }, named = name => ST.seasonsOf([Object.assign({ name }, day), mid]);
  for (const name of ["Ada's birthday", '誕生日', '\u{1f382}'.repeat(24)]) assert.deepEqual(named(name), [Object.assign({ name }, day), mid], name);
  for (const name of ['', ' Ada', 'A'.repeat(25), 'Ada\nB', '\ud83d', 7, null, undefined]) assert.deepEqual(named(name), [day, mid], JSON.stringify(name));
});

test('the seasons are the collector\'s, in its order, and the page\'s own rule for the demo agrees with the collector\'s on the shared table of dates', () => {
  const py = /^SEASONS = \(([^)]*)\)/m.exec(fs.readFileSync(path.join(__dirname, '../../collector/seasons.py'), 'utf8'))[1].match(/"(\w+)"/g).map(s => s.slice(1, -1));
  assert.deepEqual(Array.from(PK.SEASONS), py);
  assert.ok(SEASONS_TABLE.length >= 10);
  // each day at its first and last moment, local, as the sky's clock gives it
  for (const { day, seasons } of SEASONS_TABLE) {
    const [y, m, d] = day.split('-').map(Number);
    for (const [h, mi] of [[0, 0], [12, 0], [23, 59]]) assert.deepEqual(ST.seasonsOn(new Date(y, m - 1, d, h, mi).getTime()), seasons, day + ' ' + h + ':' + mi);
  }
  // the ends of the calendar, as the collector has them
  const at = (y, m, d) => { const c = new Date(2000, m - 1, d); c.setFullYear(y); return c.getTime(); };
  assert.deepEqual([ST.seasonsOn(at(9999, 12, 1)), ST.seasonsOn(at(1, 1, 1))], [[], []]);
  // sn='s dates: the Midwinter about the page's date, this year's from July and the last one before;
  // for the rest of the year's, those of the date's year; none for the two with no dates of their
  // own; and nothing for a season the page does not know
  const mid = y => ({ id: 'midwinter', from: y + '-12-01', to: (y + 1) + '-01-01' });
  assert.deepEqual([ST.seasonAbout('midwinter', new Date(2026, 11, 3, 22).getTime()), ST.seasonAbout('midwinter', new Date(2027, 0, 1).getTime()), ST.seasonAbout('midwinter', new Date(2027, 5, 30).getTime()),
    ST.seasonAbout('midwinter', new Date(2027, 6, 1).getTime())], [mid(2026), mid(2026), mid(2026), mid(2027)]);
  const dec = new Date(2026, 11, 3, 22).getTime();
  assert.deepEqual(['halloween', 'valentine', 'blossom'].map(id => ST.seasonAbout(id, dec)),
    [{ id: 'halloween', from: '2026-10-24', to: '2026-10-31' }, { id: 'valentine', from: '2026-02-10', to: '2026-02-14' }, { id: 'blossom', from: '2026-04-01', to: '2026-04-30' }]);
  for (const id of PK.SEASONS) {
    const s = ST.seasonAbout(id, dec);
    assert.deepEqual(s.from === null, id === 'anniversary' || id === 'household', id);
    if (s.from !== null) assert.ok(ST.seasonsOn(new Date(s.from + 'T12:00').getTime()).some(e => e.id === id && e.to === s.to), id);
  }
  assert.deepEqual([ST.seasonAbout('household', dec), ST.seasonAbout('christmas', dec)], [{ id: 'household', from: null, to: null }, null]);
});

// ---- The calm screen ------------------------------------------------------------------------------

test('the calm screen\'s day: the date by the display\'s clock, turning at its midnight, and the next sunrise or sunset within a day, on either clock', () => {
  const local = (d, h, m = 0) => new Date(2026, 11, d, h, m).getTime(), sun = ST.sunDay(local(18, 12));
  const day = (now, o = {}) => ST.calmParts({ weather: o.weather === undefined ? { at: now, code: 3, kmh: 0, sun, spells: [], rain: null } : o.weather, parts: o.parts || null }, now, !!o.twelve).day;
  const words = ps => ps.map(p => (p.k === 'date' ? [p.day, p.date, p.month].join(' ') : p.k + (p.at ? ' ' + p.at : p.text ? ' ' + p.text : '')));
  assert.deepEqual(words(day(local(18, 14, 20))), ['FRI 18 DEC', 'sunset 15:53']);
  assert.deepEqual(words(day(local(18, 23, 59))), ['FRI 18 DEC', 'sunrise 07:47']);
  assert.deepEqual(words(day(local(19, 0, 0))), ['SAT 19 DEC', 'sunrise 07:47']);
  assert.deepEqual(words(day(local(19, 7, 47))), ['SAT 19 DEC', 'sunset 15:53']);
  assert.deepEqual(words(day(local(18, 14, 20), { twelve: true })), ['FRI 18 DEC', 'sunset 3:53 PM']);
  assert.deepEqual(words(day(local(18, 2), { twelve: true })), ['FRI 18 DEC', 'sunrise 7:47 AM']);
  assert.deepEqual(words(day(new Date(2027, 0, 1, 0, 5).getTime(), { weather: null })), ['FRI 1 JAN']);
  // a stale reading's sun times still count, as a reading holds a week of them; a polar night, or no weather, gives none
  assert.deepEqual(words(day(local(18, 14, 20), { weather: { at: local(15, 9), code: 3, kmh: 0, sun, spells: [], rain: null } })), ['FRI 18 DEC', 'sunset 15:53']);
  assert.deepEqual(words(day(local(18, 14, 20), { weather: { at: local(18, 14), code: 3, kmh: 0, sun: [[null, null], [null, null], [null, null]], spells: [], rain: null } })), ['FRI 18 DEC']);
  assert.deepEqual(words(day(local(18, 14, 20), { weather: null })), ['FRI 18 DEC']);
  // a sun time more than a day off is none, however far the list runs
  assert.deepEqual(words(day(local(18, 14, 20), { weather: { at: local(18, 14), code: 3, kmh: 0, sun: [[local(17, 7), local(17, 16)], [local(19, 16), null]], spells: [], rain: null } })), ['FRI 18 DEC']);
  // the readings, from the collector's parts, a line of their own in the collector's order, every
  // one of them; none, an empty line
  const parts = [{ k: 'quiet' }, { k: 'rain', at: '14:00' }, { k: 'reading', text: '212W' }, { k: 'reading', text: '68% tank' }, { k: 'backup', at: '03:12' }, { k: 'reading', text: '21°C loft' }];
  const calm = ST.calmParts({ weather: { at: local(18, 14), code: 3, kmh: 0, sun, spells: [], rain: null }, parts }, local(18, 14, 20), false);
  assert.deepEqual(Object.keys(calm), ['day', 'readings', 'rain']);
  assert.deepEqual(words(calm.day), ['FRI 18 DEC', 'sunset 15:53']);
  assert.deepEqual(words(calm.readings), ['reading 212W', 'reading 68% tank', 'reading 21°C loft']);
  for (const q of [null, { weather: null, parts: null }, { weather: null, parts: [{ k: 'quiet' }, { k: 'reading', text: 5 }, { k: 'reading' }] }]) assert.equal(ST.calmParts(q, local(18, 14, 20), false).readings.length, 0, JSON.stringify(q));
  // the clock's words for any moment, as the clock writes them
  assert.deepEqual([[0, 5], [9, 7], [12, 0], [23, 59]].map(([h, m]) => [ST.clockAt(local(18, h, m), false), ST.clockAt(local(18, h, m), true)]),
    [['00:05', '12:05 AM'], ['09:07', '9:07 AM'], ['12:00', '12:00 PM'], ['23:59', '11:59 PM']]);
});

test('the readout\'s rain, snow or sleet, at the page\'s clock: a spell\'s start until it has started, then its end alone, named by its kind, and what falls with no time known', () => {
  const local = (h, m = 0, d = 3) => new Date(2026, 11, d, h, m).getTime();
  const spell = (what, from, until) => ({ what, from, until });
  /* The readout's part at now, of a fresh reading of code with spells, or with rain alone (spells
     null) as a collector from before the spells gives. */
  const at = (now, code, spells, rain = null) => {
    const p = ST.calmParts({ weather: { at: now, code, kmh: 0, sun: null, spells, rain }, parts: null }, now, false).rain;
    return p && p.k + (p.until ? ' until ' + p.until : '') + (p.at ? ' ' + p.at : '');
  };
  const night = [spell('rain', local(22), local(0, 0, 4))], two = [spell('rain', local(13), local(16)), spell('rain', local(21), local(23))];
  assert.equal(at(local(21, 30), 3, night), 'rain 22:00');
  assert.equal(at(local(22, 30), 53, night), 'now_rain until 00:00');
  assert.equal(at(local(14), 61, two), 'now_rain until 16:00');
  assert.equal(at(local(17), 3, two), 'rain 21:00');
  assert.equal(at(local(14), 3, two), 'rain_likely');
  // something falling with no end known: a spell over now with no end, one of another kind, or
  // none over now as the forecast has it: the kind alone, and no later spell while it falls
  assert.equal(at(local(17), 61, two), 'now_rain');
  assert.equal(at(local(14), 61, [spell('rain', local(13), null)]), 'now_rain');
  assert.equal(at(local(14), 73, two), 'now_snow');
  assert.equal(at(local(14), 66, []), 'now_sleet');
  // a code that is neither wet nor dry: nothing, under a spell over now or before one
  assert.equal(at(local(14), 42, two), null);
  assert.equal(at(local(17), 42, two), null);
  // the spell named by its kind, whatever falls now: snow and sleet as rain
  assert.equal(at(local(14), 75, [spell('snow', local(13), local(16))]), 'now_snow until 16:00');
  assert.equal(at(local(14), 56, [spell('sleet', local(13), local(16))]), 'now_sleet until 16:00');
  // a collector from before the spells: rain on the way while it starts after now, none once it has
  for (const [now, want] of [[local(21, 30), 'rain 22:00'], [local(22), null], [local(22, 30), null]]) {
    assert.equal(at(now, 3, null, { what: 'rain', at: local(22) }), want, ST.clockAt(now, false));
  }
  // and while something falls, the kind alone, never a start
  assert.equal(at(local(21, 30), 61, null, { what: 'rain', at: local(22) }), 'now_rain');
});

test('the calm screen stays up through the night, by the file\'s own id and with no badge, and nothing is watched with the weather alone', () => {
  const night = { id: 'night', file: 'night' }, more = n => ({ n, crit: false });
  assert.equal(ST.calmNight(night, more(0)), true);
  assert.equal(ST.calmNight({ id: 'night' }, more(0)), true, 'the demo\'s, which has no file id');
  assert.equal(ST.calmNight(night, more(1)), false, 'the badge is up');
  assert.equal(ST.calmNight({ id: 'night', file: 'check:lamp' }, more(0)), false, 'a check that borrows the night');
  for (const w of [{ id: 'streaming', file: 'streaming', night: true }, { id: 'ssh_session', file: 'ssh_session' }, null]) assert.equal(ST.calmNight(w, more(0)), false);
  // as map() reads the file: the night alone, the night over a warning, a check that borrows it
  const cond = (id, level, extra) => Object.assign({ id, level, since: '2026-01-15T21:00:00Z', headline: id.toUpperCase(), detail: '' }, extra);
  const view = conditions => ST.map(file({ conditions }), at(5));
  assert.equal(ST.calmNight(view([cond('night', 'sleep')]).w, view([cond('night', 'sleep')]).more), true);
  const over = view([cond('night', 'sleep'), cond('disk_full', 'warning')]);
  assert.deepEqual([over.w.id, over.more.n, ST.calmNight(over.w, over.more)], ['night', 1, false]);
  const borrowed = view([cond('check:lamp', 'sleep', { as: 'night' })]);
  assert.deepEqual([borrowed.w.id, ST.calmNight(borrowed.w, borrowed.more)], ['night', false]);
  // nothing is watched while the sources hold no entry but the weather
  const sources = list => ({ sources: list.map(name => ({ name, ok: true, at: 0, error: '' })) });
  assert.deepEqual([[], ['weather'], ['weather', 'backup'], ['host']].map(l => ST.nothingWatched(sources(l))), [true, true, false, false]);
  assert.equal(ST.nothingWatched(ST.map(file({ sources: {} }), at(5))), true);
  assert.equal(ST.nothingWatched(ST.map(file({}), at(5))), false);
});

test('the server\'s figures for the status page: the last backup, the containers running and the queries blocked, each where the file gives it', () => {
  const v = facts => ST.map(file({ facts }), at(5)).server;
  assert.deepEqual((v({ backup: { last_ok: '2026-01-15T03:12:00Z', age_h: 18.5 }, containers: { running: 29 }, adblock: { blocked_today: 4812 } })),
    { backup: Date.parse('2026-01-15T03:12:00Z'), running: 29, blocked: 4812 });
  assert.deepEqual((v({ backup: { last_ok: null, age_h: null }, containers: null })), { backup: null, running: null, blocked: null });
  assert.deepEqual((v({ backup: { last_ok: 'yesterday' }, containers: { running: -1 }, adblock: { blocked_today: 1.5 } })), { backup: null, running: null, blocked: null });
});
