// Tests for the medieval world's words and overlay: the word set words.medieval and the overlay
// overlay.phosphor of web/packs/medieval.pack.json, as web/js/world.js compiles them; the rule that
// builds the quiet line and the captions from the collector's parts (KW.world.join, quietLine and
// caption), held to the collector's quiet_line() and text.join_fitting(); where the words and the
// overlay come from on a 'dev' page and a deployed one; the overlay's CSS custom properties against
// the values web/css/display.css keeps as its fallback; how main.js writes the words; and the demo's
// quiet line and captions. Run with: node --test 'tests/web/**/*.test.js'
//
// The page's scripts run under Node in a sandbox, as in tests/web/world.test.js; a signed pack is
// signed with a key generated in memory for the run.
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

const WEB = path.join(__dirname, '../../web');
const TEXT = SIGN.withoutSig(fs.readFileSync(path.join(WEB, 'packs/medieval.pack.json'), 'utf8'));
const INDEX = fs.readFileSync(path.join(WEB, 'index.html'), 'utf8');
const CSS = fs.readFileSync(path.join(WEB, 'css/display.css'), 'utf8');
const MAIN = fs.readFileSync(path.join(WEB, 'js/main.js'), 'utf8');
/* The scripts index.html loads, in its order, but the engine, the settings and main.js: the
   drawing, the scenes, the pack library, the compiler, the carriers, the state and the demo. */
const SCRIPTS = [...INDEX.matchAll(/<script src="([^"?]+)"><\/script>/g)].map(m => m[1])
  .filter(s => !['js/engine.js', 'js/settings.js', 'js/main.js'].includes(s));
const plain = v => JSON.parse(JSON.stringify(v));

/* The page's scripts in a sandbox, with the console's lines as [level, text]: { box, KW, W, lines }. */
function sandbox() {
  const lines = [];
  const ctx = new Proxy({}, { get: () => () => {}, set: () => true });
  const box = vm.createContext({ window: {}, document: { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) },
    console: { info: l => lines.push(['info', l]), warn: l => lines.push(['warn', l]), log() {} } });
  for (const f of SCRIPTS) {
    if (box.window.KW) box.KW = box.window.KW;
    vm.runInContext(fs.readFileSync(path.join(WEB, f), 'utf8'), box, { filename: f });
  }
  const KW = once(box.window.KW, SCRIPTS);
  return { box, KW, W: KW.world, lines };
}
/* A sandbox started from the pack as a 'dev' page reads it. */
function started() { const s = sandbox(); s.W.start([TEXT], true); return s; }
/* The pack's text with its pack changed by edit. */
function edited(edit) { const env = JSON.parse(TEXT); edit(env.pack); return JSON.stringify(env) + '\n'; }
const KEY = crypto.generateKeyPairSync('ed25519');
function signedText(text) {
  const value = crypto.sign(null, Buffer.from(PK.message(JSON.parse(text).pack)), KEY.privateKey).toString('base64');
  return SIGN.withSig(text, { alg: 'ed25519', kid: 'test1', value });
}
const keysIn = s => ({ test1: vm.runInContext(`new Uint8Array([${[...Buffer.from(KEY.publicKey.export({ format: 'jwk' }).x, 'base64url')]}])`, s.box) });

/* The quiet line's parts as the collector sends them, for n ads blocked written whole and short. */
const quiet = (n, short, more) => [{ k: 'quiet' }, { k: 'backup', at: '03:12' }, { k: 'up', n: '29' }, Object.assign({ k: 'ads', n, short }, more)];
const len = s => Array.from(s).length;

// ---- The words in the pack ---------------------------------------------------------------------------

test('kw.medieval gives the word set words.medieval as designed', () => {
  const r = PK.read(TEXT, { allowUnsigned: true });
  assert.equal(r.ok, true, r.reason);
  assert.deepEqual(plain(r.data.words), { 'words.medieval': {
    name: 'Medieval', watcher: 'the knight', currency: { one: 'crown', many: 'crowns' },
    labels: { watcher: 'The knight', patron: 'The monarch', build: 'Build', tabard: 'Tabard', plume: 'Plume', helmet: 'Helmet', foe: 'Foe', critter: 'Pest', pet: 'The cat' },
    quiet: { quiet: ['ALL QUIET'], up: ['{n} up'], backup: ['backup {at}'], ads: ['{n} ads slain', '{short} ads slain', '{short} slain'] },
    captions: { ip_banned: ['BANISHED {addr} · {jail}', 'BANISHED {addr}'], import: ['DELIVERED · {title}'], backup_done: ['BACKUP SAFE {at}'] } } });
  const s = started(), w = s.W.words;
  assert.deepEqual(plain(w), Object.assign({ source: 'pack', set: 'words.medieval', faults: [] }, plain(r.data.words['words.medieval'])));
});

test('the quiet line from the medieval words: ads slain, shortened and dropped as the line needs', () => {
  const s = started(), Q = (parts, own) => s.W.quietLine(parts, own === undefined ? 'OWN' : own);
  assert.equal(Q(quiet('4,812', '4,812')), 'ALL QUIET · backup 03:12 · 29 up · 4,812 ads slain');
  // 51 characters with the count whole; one more digit takes the short form
  assert.equal(Q(quiet('12,345', '12.3k')), 'ALL QUIET · backup 03:12 · 29 up · 12,345 ads slain');
  assert.equal(Q(quiet('123,456', '123k')), 'ALL QUIET · backup 03:12 · 29 up · 123,456 ads slain');
  assert.equal(Q(quiet('1,234,567', '1.2M')), 'ALL QUIET · backup 03:12 · 29 up · 1.2M ads slain');
  assert.equal(Q(quiet('1,234,567,890', '12345.6M')), 'ALL QUIET · backup 03:12 · 29 up · 12345.6M slain');
  // after a longer backup part the count takes its shortest form, then is dropped, then the
  // containers are, and then the backup is
  const long = [{ k: 'quiet' }, { k: 'backup', at: '03:12 Sun' }, { k: 'up', n: '29' }, { k: 'ads', n: '1,234,567', short: '1.2M' }];
  assert.equal(Q(long), 'ALL QUIET · backup 03:12 Sun · 29 up · 1.2M slain');
  long[1].at = '03:12 on Sunday';
  assert.equal(Q(long), 'ALL QUIET · backup 03:12 on Sunday · 29 up');
  long[1].at = 'x'.repeat(31);
  assert.equal(Q(long), 'ALL QUIET · backup ' + 'x'.repeat(31));
  long[1].at = 'x'.repeat(40);
  assert.equal(Q(long), 'ALL QUIET');
  // the parts the collector had readings for, and no more
  assert.equal(Q([{ k: 'quiet' }, { k: 'up', n: '29' }]), 'ALL QUIET · 29 up');
  assert.equal(Q([{ k: 'quiet' }]), 'ALL QUIET');
});

test('the quiet line with rain on the way and the household\'s readings, in the page\'s words for every world', () => {
  const s = started(), Q = (parts, limit) => s.W.quietLine(parts, 'OWN', limit);
  const R = [{ k: 'quiet' }, { k: 'rain', at: '18:00' }, { k: 'reading', text: '212W' }, { k: 'backup', at: '03:12' }, { k: 'up', n: '29' }, { k: 'ads', n: '4,812', short: '4,812' }];
  // the medieval words for the parts they have, the page's for the rest; ads slain the first dropped
  assert.equal(Q(R), 'ALL QUIET · RAIN 18:00 · 212W · backup 03:12 · 29 up');
  assert.equal(Q(R.slice(0, 2).concat(R.slice(5))), 'ALL QUIET · RAIN 18:00 · 4,812 ads slain');
  for (const k of ['snow', 'sleet']) assert.equal(Q([{ k: 'quiet' }, { k, at: '16:00' }]), 'ALL QUIET · ' + k.toUpperCase() + ' 16:00');
  assert.equal(Q([{ k: 'quiet' }, { k: 'reading', text: '212W' }, { k: 'reading', text: '68% tank' }]), 'ALL QUIET · 212W · 68% tank');
  // a part with no value for its template is passed over, as for every kind
  assert.equal(Q([{ k: 'quiet' }, { k: 'rain' }, { k: 'reading' }, { k: 'up', n: '29' }]), 'ALL QUIET · 29 up');
  assert.deepEqual(plain(s.W.PAGE_QUIET), { rain: ['RAIN {at}'], snow: ['SNOW {at}'], sleet: ['SLEET {at}'], reading: ['{text}'],
    failed: ['{text}'] });
  // a word set cannot give templates for them: the pack library refuses one
  const refused = PK.read(edited(p => { p.words['words.medieval'].quiet.rain = ['STORM AT {at}']; }), { allowUnsigned: true });
  assert.equal(refused.ok, false);
  assert.match(refused.reason, /rain/);
  // a kind neither the words nor the page know still gives the collector's line
  assert.equal(Q([{ k: 'quiet' }, { k: 'rain', at: '18:00' }, { k: 'hail', at: '18:00' }]), 'OWN');
  // with no words, the collector's line as it is
  assert.equal(sandbox().W.quietLine(R, 'ALL QUIET · RAIN 18:00 · 212W · backup 03:12 · 29 up'), 'ALL QUIET · RAIN 18:00 · 212W · backup 03:12 · 29 up');
});

test('a failed source stands right after all quiet, the last part to be dropped, and its name is text alone', () => {
  const s = started(), Q = (text, limit) => s.W.quietLine([{ k: 'quiet' }, { k: 'failed', text }, { k: 'rain', at: '18:00' }, { k: 'reading', text: '212W' }], 'OWN', limit);
  assert.equal(Q('Sonarr: key refused'), 'ALL QUIET · Sonarr: key refused · RAIN 18:00 · 212W');
  assert.deepEqual([50, 31, 30].map(n => Q('Sonarr: key refused', n)), ['ALL QUIET · Sonarr: key refused · RAIN 18:00', 'ALL QUIET · Sonarr: key refused', 'ALL QUIET']);
  assert.equal(Q('{at}: key refused', 30), 'ALL QUIET · {at}: key refused');
});

test('the quiet line fitted to its box: whole parts dropped from the end, down to the first, which alone is cut', () => {
  const s = started(), Q = limit => s.W.quietLine(parts, 'OWN', limit);
  const parts = [{ k: 'quiet' }, { k: 'rain', at: '18:00' }, { k: 'reading', text: '212W' }, { k: 'reading', text: '68% tank' },
    { k: 'backup', at: '03:12' }, { k: 'up', n: '29' }, { k: 'ads', n: '4,812', short: '4,812' }];
  // at most QUIET_MAX whatever the box holds, and the same with no limit or one that is no whole number
  for (const limit of [undefined, 52, 53, 120, 0, -4, 40.5, '30', null]) assert.equal(Q(limit), 'ALL QUIET · RAIN 18:00 · 212W · 68% tank', String(limit));
  // the order the parts go in as the box narrows
  const steps = [];
  for (let n = 52, last = null; n >= 1; n--) { const l = Q(n); if (l !== last) steps.push([n, l]); last = l; }
  assert.deepEqual(steps, [[52, 'ALL QUIET · RAIN 18:00 · 212W · 68% tank'], [39, 'ALL QUIET · RAIN 18:00 · 212W'], [28, 'ALL QUIET · RAIN 18:00'],
    [21, 'ALL QUIET'], [8, 'ALL QUI…'], [7, 'ALL QU…'], [6, 'ALL Q…'], [5, 'ALL…'], [3, 'AL…'], [2, 'A…'], [1, '…']]);
  // join() alone, past the cap: the blocked count shortens first, then the containers, the backup
  // and each reading go, the last first
  const J = n => s.W.join(parts, Object.assign({}, s.W.PAGE_QUIET, s.W.words.quiet), n);
  assert.deepEqual([81, 80, 76, 62, 54].map(J), ['ALL QUIET · RAIN 18:00 · 212W · 68% tank · backup 03:12 · 29 up · 4,812 ads slain',
    'ALL QUIET · RAIN 18:00 · 212W · 68% tank · backup 03:12 · 29 up · 4,812 slain', 'ALL QUIET · RAIN 18:00 · 212W · 68% tank · backup 03:12 · 29 up',
    'ALL QUIET · RAIN 18:00 · 212W · 68% tank · backup 03:12', 'ALL QUIET · RAIN 18:00 · 212W · 68% tank']);
  // the collector's own line is never fitted: the box cuts it
  assert.equal(sandbox().W.quietLine(parts, 'A LINE OF THE COLLECTOR\'S OWN THAT IS LONG', 10), 'A LINE OF THE COLLECTOR\'S OWN THAT IS LONG');
});

test('the readout\'s rain in the page\'s words: a spell over now with its end, rain likely, or the next spell, and \'\' for none', () => {
  const s = started();
  assert.equal(s.W.rainWords({ k: 'now_rain', until: '00:00' }), 'RAIN UNTIL 00:00');
  assert.equal(s.W.rainWords({ k: 'now_snow', until: '16:00' }), 'SNOW UNTIL 16:00');
  assert.equal(s.W.rainWords({ k: 'now_sleet', until: '10:30 PM' }), 'SLEET UNTIL 10:30 PM');
  assert.equal(s.W.rainWords({ k: 'rain_likely' }), 'RAIN LIKELY');
  assert.equal(s.W.rainWords({ k: 'rain', at: '22:00' }), 'RAIN 22:00');
  assert.equal(s.W.rainWords({ k: 'snow', at: '16:00' }), 'SNOW 16:00');
  assert.equal(s.W.rainWords({ k: 'sleet', at: '7:00 AM' }), 'SLEET 7:00 AM');
  for (const p of [null, undefined, 'RAIN 18:00', [{ k: 'rain', at: '18:00' }], {}, { k: 'rain' }, { k: 5 }, { k: 'reading_x', text: 'RAIN' }]) assert.equal(s.W.rainWords(p), '', JSON.stringify(p));
  // the same words before any world has started, since they are the page's
  assert.equal(sandbox().W.rainWords({ k: 'rain', at: '18:00' }), 'RAIN 18:00');
});

test('each caption from the medieval words', () => {
  const s = started(), C = (type, parts) => s.W.caption(type, parts, 'OWN');
  assert.equal(C('ip_banned', { addr: '203.0.113.77', jail: 'sshd' }), 'BANISHED 203.0.113.77 · sshd');
  assert.equal(C('import', { title: 'The Gull Ledger S02E04' }), 'DELIVERED · The Gull Ledger S02E04');
  assert.equal(C('backup_done', { at: '03:12' }), 'BACKUP SAFE 03:12');
  // a ban with no jail passes over the template that needs one
  assert.equal(C('ip_banned', { addr: '203.0.113.77' }), 'BANISHED 203.0.113.77');
  assert.equal(C('ip_banned', { addr: '203.0.113.77', jail: '' }), 'BANISHED 203.0.113.77');
  // an address too long for the jail as well takes the shorter template
  const v6 = '2001:db8:85a3:1234::8a2e:370:7334';
  assert.equal(C('ip_banned', { addr: v6, jail: 'sshd' }), 'BANISHED ' + v6);
  // a title too long is cut at 44 with the collector's ellipsis
  const cut = C('import', { title: 'An Extraordinarily Long Film Title: The Sequel' });
  assert.equal(cut, 'DELIVERED · An Extraordinarily Long Film Ti…');
  assert.equal(len(cut), 44);
});

// ---- The rule ----------------------------------------------------------------------------------------

test('join: the parts joined with " · ", each in the first template it has the values for', () => {
  const s = sandbox(), J = s.W.join;
  const sets = { a: ['A {x} long', 'A {x}', 'A'], b: ['B {y}', 'B'], c: ['C'] };
  assert.equal(J([{ k: 'a', x: '1' }, { k: 'b', y: '2' }, { k: 'c' }], sets, 52), 'A 1 long · B 2 · C');
  // a template whose value the part lacks is passed over for the next
  assert.equal(J([{ k: 'a' }, { k: 'b', y: '2' }], sets, 52), 'A · B 2');
  // a part whose every template lacks a value is passed over
  assert.equal(J([{ k: 'a', x: '1' }, { k: 'd' }], { a: ['A {x}'], d: ['D {z}'] }, 52), 'A 1');
  assert.equal(J([{ k: 'd' }], { d: ['D {z}'] }, 52), null);
  // a value that is not a string, or is empty, is lacking
  assert.equal(J([{ k: 'a', x: 3 }], sets, 52), 'A');
  assert.equal(J([{ k: 'a', x: '  ' }], sets, 52), 'A');
  // a kind the sets give no templates for: the whole line is the collector's
  assert.equal(J([{ k: 'a', x: '1' }, { k: 'new' }], sets, 52), null);
  for (const bad of [null, [], 'parts', [null], [{ x: '1' }]]) assert.equal(J(bad, sets, 52), null, JSON.stringify(bad));
  assert.equal(J([{ k: 'a' }], null, 52), null);
});

test('join: the last part shortens, then drops, then the one before it, and the first is cut', () => {
  const s = sandbox(), J = s.W.join;
  const sets = { a: ['AAAAAAAAAA'], b: ['BBBBBBBBBB', 'BBBBB'], c: ['CCCCCCCCCC', 'CCC'] };
  const parts = [{ k: 'a' }, { k: 'b' }, { k: 'c' }];
  assert.equal(J(parts, sets, 36), 'AAAAAAAAAA · BBBBBBBBBB · CCCCCCCCCC'); // 36 exactly
  assert.equal(J(parts, sets, 35), 'AAAAAAAAAA · BBBBBBBBBB · CCC');
  assert.equal(J(parts, sets, 28), 'AAAAAAAAAA · BBBBBBBBBB'); // c dropped before b shortens
  assert.equal(J(parts, sets, 22), 'AAAAAAAAAA · BBBBB');
  assert.equal(J(parts, sets, 17), 'AAAAAAAAAA');
  // the first part alone, too long: its shortest form, cut with an ellipsis
  assert.equal(J([{ k: 'b' }], sets, 4), 'BBB…');
  assert.equal(J([{ k: 'b' }], sets, 5), 'BBBBB');
  // the cut drops white space before the ellipsis, as text.clip() does
  assert.equal(J([{ k: 'a', x: 'one two' }], { a: ['{x}'] }, 5), 'one…');
});

test('join: the limits are the collector\'s, 52 for the quiet line and 44 for a caption', () => {
  const s = started();
  assert.deepEqual([s.W.QUIET_MAX, s.W.CAPTION_MAX], [52, 44]);
  // the quiet line at 52 and at 53
  const at = n => [{ k: 'quiet' }, { k: 'backup', at: 'x'.repeat(n) }];
  assert.equal(len(s.W.quietLine(at(33), '')), 52);
  assert.equal(s.W.quietLine(at(34), ''), 'ALL QUIET');
  // a caption at 44 and at 45
  assert.equal(s.W.caption('backup_done', { at: 'y'.repeat(32) }, ''), 'BACKUP SAFE ' + 'y'.repeat(32));
  assert.equal(s.W.caption('backup_done', { at: 'y'.repeat(33) }, ''), 'BACKUP SAFE ' + 'y'.repeat(31) + '…');
});

test('join: characters are counted by code point, and runs of white space are made single, as the collector does', () => {
  const s = sandbox(), J = s.W.join;
  // an astral character is one character, not two
  assert.equal(J([{ k: 'a', x: '\u{1F3AC}'.repeat(4) }], { a: ['{x}'] }, 4), '\u{1F3AC}'.repeat(4));
  assert.equal(J([{ k: 'a', x: '\u{1F3AC}'.repeat(5) }], { a: ['{x}'] }, 4), '\u{1F3AC}'.repeat(3) + '…');
  assert.equal(J([{ k: 'a', x: ' The   Gull\tLedger ' }], { a: ['DELIVERED · {x}'] }, 44), 'DELIVERED · The Gull Ledger');
});

test('join: a value is text, never markup, and main.js writes the words with textContent', () => {
  const s = started();
  assert.equal(s.W.caption('import', { title: '<b>Bold</b> & "quoted"' }, ''), 'DELIVERED · <b>Bold</b> & "quoted"');
  assert.ok(!/innerHTML|insertAdjacentHTML|outerHTML/.test(MAIN), 'main.js writes no markup');
  assert.ok(MAIN.includes('el.textContent = shownText'));
  assert.ok(MAIN.includes('el.textContent = text'));
  assert.ok(MAIN.includes("el.textContent = i ? '' : HINT"));
  assert.ok(MAIN.includes('read.textContent = readOf(t)'));
  assert.ok(MAIN.includes('read.textContent = r;'));
  assert.ok(MAIN.includes('cap.textContent = text'));
  // the live calm lines and the captions go through the words, each line fitted to its box
  assert.ok(MAIN.includes('const quietOf = v => ({ parts: v.quietParts, own: v.quietLine, failed: failed.list, weather: v.weather, nothing: ST.nothingWatched(v) });'));
  assert.ok(MAIN.includes('KW.world.weatherLine(parts.weather, limit)'));
  assert.ok(MAIN.includes('KW.world.dayLine(parts.day, limit)'));
  assert.ok(MAIN.includes('KW.world.serverLine(third, serverOn, limit)'));
  assert.ok(MAIN.includes('KW.world.rainWords(ST.calmParts({ weather: wx, parts: null }, now, twelve).rain)'));
  assert.ok(MAIN.includes('KW.world.caption(e.type, e.parts, e.text)'));
  assert.ok(MAIN.includes('E.fireEvent(e.act, captionOf(e))'));
});

test('with no parts, or no words for them, the collector\'s own text is shown as it is', () => {
  const s = started();
  assert.equal(s.W.quietLine(null, 'ALL QUIET · 12 up'), 'ALL QUIET · 12 up');
  assert.equal(s.W.quietLine([], 'ALL QUIET · 12 up'), 'ALL QUIET · 12 up');
  assert.equal(s.W.quietLine(undefined, undefined), '');
  // a kind of part the words do not know
  assert.equal(s.W.quietLine([{ k: 'quiet' }, { k: 'streams', n: '2' }], 'OWN'), 'OWN');
  assert.equal(s.W.caption('ip_banned', null, 'BANNED 203.0.113.77'), 'BANNED 203.0.113.77');
  assert.equal(s.W.caption('import', {}, 'IMPORTED · A Film'), 'IMPORTED · A Film');
  assert.equal(s.W.caption('ad_blocked', { n: '3' }, ''), '');
  // words without captions, or without a quiet line
  const noCaptions = sandbox();
  noCaptions.W.start([edited(p => { delete p.words['words.medieval'].captions; })], true);
  assert.equal(noCaptions.W.caption('backup_done', { at: '03:12' }, 'BACKUP DONE 03:12'), 'BACKUP DONE 03:12');
  assert.equal(noCaptions.W.quietLine(quiet('4,812', '4,812'), 'OWN'), 'ALL QUIET · backup 03:12 · 29 up · 4,812 ads slain');
  // a pack without words, and so without the preset that names them: the collector's text, and no
  // line in the console of its own
  const none = sandbox();
  none.W.start([edited(p => { delete p.words; delete p.worlds; p.provides = p.provides.filter(x => x !== 'words' && x !== 'worlds'); })], true);
  assert.deepEqual(plain(none.W.words), { source: 'code', set: null, name: null, watcher: null, labels: null, quiet: null, captions: null, faults: [] });
  assert.equal(none.W.quietLine(quiet('4,812', '4,812'), 'OWN'), 'OWN');
  assert.equal(none.W.caption('backup_done', { at: '03:12' }, 'BACKUP DONE 03:12'), 'BACKUP DONE 03:12');
  assert.deepEqual(none.lines.map(l => l[0]), ['info']);
  // before start, the collector's text too
  assert.equal(sandbox().W.quietLine(quiet('4,812', '4,812'), 'OWN'), 'OWN');
});

// ---- The overlay ----------------------------------------------------------------------------------------

/* The fallback display.css gives each --kw- property, from its var(--kw-..., fallback) forms. Each
   property must have one fallback, the same wherever it is read. */
function cssFallbacks() {
  const out = {};
  for (const m of CSS.matchAll(/var\((--kw-[a-z0-9]+), ((?:[^()]|\([^()]*\))+)\)/g)) {
    const v = m[2].trim();
    if (out[m[1]] !== undefined) assert.equal(v, out[m[1]], m[1] + ' has two fallbacks');
    out[m[1]] = v;
  }
  return out;
}
/* A colour as six hex digits, from #rgb, #rrggbb or rgba(r,g,b,a) (then with its alpha). */
const norm = c => {
  const m = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/i.exec(c);
  return (m ? '#' + m[1] + m[1] + m[2] + m[2] + m[3] + m[3] : c).toLowerCase().replace(/\s+/g, '');
};

test('the overlay overlay.phosphor holds display.css\'s own colours and font, as the custom properties main.js sets', () => {
  const r = PK.read(TEXT, { allowUnsigned: true });
  assert.deepEqual(plain(r.data.overlays), { 'overlay.phosphor': { name: 'Phosphor', font: 'vt323',
    levels: { ok: ['#39ff6a', '#2fd95a'], warn: ['#ffb000', '#f0a400'], crit: ['#ff4a3d', '#ff6a5e'], info: ['#3fd0ff', '#3fc4f0'], sleep: ['#1c8a3a', '#1c8a3a'] },
    outline: '#000000', scrim: '#000000', caption: { rgb: '#000000', a: 0.66 } } });
  const s = started(), o = s.W.overlay, css = cssFallbacks();
  assert.deepEqual([o.source, o.id, o.name, o.font, plain(o.faults)], ['pack', 'overlay.phosphor', 'Phosphor', 'vt323', []]);
  assert.deepEqual(Object.keys(o.props).sort(), Object.keys(css).sort(), 'every property the overlay sets is read by display.css, and every one it reads is set');
  for (const k of Object.keys(css)) assert.equal(norm(o.props[k]), norm(css[k]), k);
  // the values themselves
  assert.deepEqual(plain(o.props), {
    '--kw-ok': '#39ff6a', '--kw-ok2': '#2fd95a', '--kw-warn': '#ffb000', '--kw-warn2': '#f0a400', '--kw-crit': '#ff4a3d', '--kw-crit2': '#ff6a5e',
    '--kw-info': '#3fd0ff', '--kw-info2': '#3fc4f0', '--kw-sleep': '#1c8a3a', '--kw-sleep2': '#1c8a3a', '--kw-outline': '#000000', '--kw-scrim': '0,0,0',
    '--kw-caption': 'rgba(0,0,0,.66)', '--kw-font': '"VT323", "DejaVu Sans Mono", monospace' });
});

test('display.css reads the overlay only through custom properties: each level, the badge, the outline, the scrim and the caption', () => {
  // the status colours, each level's pair
  for (const l of ['ok', 'warn', 'crit', 'info', 'sleep']) {
    assert.match(CSS, new RegExp('#surface\\.st-' + l + ' +\\{ --fg: var\\(--kw-' + l + ', #[0-9a-f]{6}\\); --fg2: var\\(--kw-' + l + '2, #[0-9a-f]{6}\\); \\}'), l);
  }
  // the badge in the warn and crit colours, the caption's background, the scrim's three stops
  assert.match(CSS, /#more \{[^}]*background: var\(--kw-warn, #ffb000\)/);
  assert.match(CSS, /#more\.crit \{ background: var\(--kw-crit, #ff4a3d\); \}/);
  assert.match(CSS, /#cap \{[^}]*background: var\(--kw-caption, rgba\(0,0,0,\.66\)\)/);
  assert.equal((CSS.match(/rgba\(var\(--kw-scrim, 0,0,0\),/g) || []).length, 5);
  // no colour of the overlay is left written out in the rules it styles
  const ov = CSS.slice(CSS.indexOf('/* ---- The display'));
  const bare = ov.replace(/rgba\(var\(--kw-scrim, 0,0,0\),[.\d]+\)/g, '').replace(/var\(--kw-[a-z0-9]+, (?:[^()]|\([^()]*\))+\)/g, '').replace(/#surface \{[^}]*\}/, '').replace(/#more \{[^}]*\}/, m => m.replace('color: #000;', ''));
  assert.deepEqual(bare.match(/#[0-9a-f]{3,6}\b|rgba?\(/gi), null);
});

test('main.js sets the overlay\'s properties on the display, after the world has started', () => {
  assert.ok(MAIN.indexOf('KW.world.start(KW.packText') < MAIN.indexOf('surface.style.setProperty(k, ovProps[k])'));
  assert.ok(MAIN.includes('const ovProps = KW.world && KW.world.overlay ? KW.world.overlay.props : {};'));
});

test('compileOverlay takes only colours and a font the engine ships, and makes the properties from them', () => {
  const s = sandbox(), r = s.KW.pack.read(TEXT, { allowUnsigned: true }), v = r.data.overlays['overlay.phosphor'];
  const with_ = edit => { const o = JSON.parse(JSON.stringify(v)); edit(o); return { data: { overlays: { x: o } } }; };
  const fails = (edit, reason) => assert.throws(() => s.W.compileOverlay(with_(edit), 'x'), e => e.message === reason);
  fails(o => { o.font = 'comic'; }, 'overlays.x.font: the font "comic" is not built in this engine yet');
  fails(o => { o.levels.ok[0] = 'red;}body{'; }, 'overlays.x.levels.ok[0]: is not a hex colour');
  fails(o => { o.outline = '#000'; }, 'overlays.x.outline: is not a hex colour');
  fails(o => { o.caption = { rgb: '#000000', a: 2 }; }, 'overlays.x.caption: is not a colour');
  fails(o => { delete o.levels.sleep; }, 'overlays.x.levels.sleep: is not two colours');
  assert.throws(() => s.W.compileOverlay({ data: {} }, 'x'), /overlays\.x: the pack has no such overlay/);
  // a caption given as a hex colour, and a scrim of another colour
  const o = s.W.compileOverlay(with_(x => { x.caption = '#102030'; x.scrim = '#0a0b0c'; }), 'x');
  assert.deepEqual([o.props['--kw-caption'], o.props['--kw-scrim']], ['#102030', '10,11,12']);
});

// ---- Where the words and the overlay come from -------------------------------------------------------

test('a dev page takes the words and the overlay from kw.medieval unsigned, and adds no line for them', () => {
  const s = started();
  assert.deepEqual([s.W.words.source, s.W.overlay.source], ['pack', 'pack']);
  assert.deepEqual(s.lines, [['info', 'knightwatcher: the scenes battlement, camp, yard, cellar, smithy, house, court and tavern are drawn from the pack kw.medieval 0.19.0, unsigned']]);
});

test('a deployed page refuses kw.medieval unsigned: the collector\'s text and display.css\'s colours, until it is signed', () => {
  const s = sandbox();
  s.W.start([TEXT], false);
  assert.deepEqual(plain(s.W.words), { source: 'code', set: null, name: null, watcher: null, labels: null, quiet: null, captions: null, faults: [] });
  assert.deepEqual(plain(s.W.overlay), { source: 'code', id: null, name: null, font: null, props: {}, faults: [] });
  assert.equal(s.W.quietLine(quiet('4,812', '4,812'), 'ALL QUIET · backup 03:12 · 29 up · 4,812 ads blocked'), 'ALL QUIET · backup 03:12 · 29 up · 4,812 ads blocked');
  assert.equal(s.W.caption('ip_banned', { addr: '203.0.113.77', jail: 'sshd' }, 'BANNED 203.0.113.77 · sshd'), 'BANNED 203.0.113.77 · sshd');
  // signed with a key it knows
  s.W.start([signedText(TEXT)], false, { keys: keysIn(s) });
  assert.deepEqual([s.W.words.source, s.W.overlay.source], ['pack', 'pack']);
  assert.equal(s.W.caption('ip_banned', { addr: '203.0.113.77', jail: 'sshd' }, 'BANNED 203.0.113.77 · sshd'), 'BANISHED 203.0.113.77 · sshd');
  // and starting again from a refused pack puts the code's back
  s.W.start([TEXT], false);
  assert.deepEqual([s.W.words.source, s.W.overlay.source, Object.keys(s.W.overlay.props).length], ['code', 'code', 0]);
});

test('words or an overlay that fail to compile are the code\'s, each with a line of its own before the scenes\' line', () => {
  const s = sandbox(), lib = s.KW.pack, real = lib.read(TEXT, { allowUnsigned: true });
  const broken = JSON.parse(JSON.stringify(real.data));
  broken.overlays['overlay.phosphor'].font = 'comic';
  broken.words['words.medieval'].quiet.ads = 'not a list';
  s.KW.pack = Object.assign({}, lib, { read: () => Object.assign({}, real, { data: broken }) });
  s.W.start([TEXT], true);
  assert.equal(s.W.words.source, 'code');
  assert.deepEqual(plain(s.W.words.faults), [{ set: 'words.medieval', reason: 'words.words.medieval.quiet.ads: is not a list of templates' }]);
  assert.deepEqual(plain(s.W.overlay.faults), [{ overlay: 'overlay.phosphor', reason: 'overlays.overlay.phosphor.font: the font "comic" is not built in this engine yet' }]);
  assert.deepEqual([s.W.overlay.source, Object.keys(s.W.overlay.props).length], ['code', 0]);
  assert.deepEqual(s.lines, [
    ['warn', 'knightwatcher: the words are the collector\'s: the word set words.medieval could not be compiled: words.words.medieval.quiet.ads: is not a list of templates'],
    ['warn', 'knightwatcher: the overlay is drawn from code: the overlay overlay.phosphor could not be compiled: overlays.overlay.phosphor.font: the font "comic" is not built in this engine yet'],
    ['info', 'knightwatcher: the scenes battlement, camp, yard, cellar, smithy, house, court and tavern are drawn from the pack kw.medieval 0.19.0, unsigned']]);
  assert.equal(s.W.quietLine(quiet('4,812', '4,812'), 'OWN'), 'OWN');
});

// ---- The demo -----------------------------------------------------------------------------------------

test('the demo sends the quiet line\'s parts as the collector does, and its quiet_line in the collector\'s words', () => {
  const s = started(), D = s.KW.demo;
  const q = D.quietFor(4812);
  assert.deepEqual(plain(q.parts), [{ k: 'quiet' }, { k: 'backup', at: '03:12' }, { k: 'up', n: '29' }, { k: 'ads', n: '4,812', short: '4,812' }]);
  assert.equal(q.text, 'ALL QUIET · backup 03:12 · 29 up · 4,812 ads blocked');
  assert.equal(s.W.quietLine(q.parts, q.text), 'ALL QUIET · backup 03:12 · 29 up · 4,812 ads slain');
  // the collector's short counts, and its line at each
  const at = n => { const x = D.quietFor(n); return [x.parts[3].n, x.parts[3].short, x.text, s.W.quietLine(x.parts, x.text)]; };
  assert.deepEqual(at(9999), ['9,999', '9,999', 'ALL QUIET · backup 03:12 · 29 up · 9,999 ads blocked', 'ALL QUIET · backup 03:12 · 29 up · 9,999 ads slain']);
  assert.deepEqual(at(11283), ['11,283', '11.3k', 'ALL QUIET · backup 03:12 · 29 up · 11.3k ads blocked', 'ALL QUIET · backup 03:12 · 29 up · 11,283 ads slain']);
  assert.deepEqual(at(240512), ['240,512', '240k', 'ALL QUIET · backup 03:12 · 29 up · 240k ads blocked', 'ALL QUIET · backup 03:12 · 29 up · 240,512 ads slain']);
  assert.deepEqual(at(1412345), ['1,412,345', '1.4M', 'ALL QUIET · backup 03:12 · 29 up · 1.4M ads blocked', 'ALL QUIET · backup 03:12 · 29 up · 1.4M ads slain']);
});

test('the demo with readings sends them as the collector does: rain on the way and the readings after all quiet, in its words', () => {
  const s = started(), D = s.KW.demo;
  const q = D.quietFor(4812, { temp: 7, rain: { k: 'rain', at: '18:00' }, texts: ['212W', '68% tank'] });
  assert.deepEqual(plain(q.parts), [{ k: 'quiet' }, { k: 'rain', at: '18:00' }, { k: 'reading', text: '212W' }, { k: 'reading', text: '68% tank' },
    { k: 'backup', at: '03:12' }, { k: 'up', n: '29' }, { k: 'ads', n: '4,812', short: '4,812' }]);
  assert.equal(q.text, 'ALL QUIET · RAIN 18:00 · 212W · 68% tank');
  assert.equal(D.quietFor(4812, { temp: null, rain: { k: 'snow', at: '16:00' }, texts: [] }).text, 'ALL QUIET · SNOW 16:00 · backup 03:12 · 29 up');
  assert.equal(D.quietFor(4812, { temp: 1, rain: null, texts: ['212W'] }).text, 'ALL QUIET · 212W · backup 03:12 · 29 up');
  assert.equal(D.quietFor(999, { temp: 1, rain: null, texts: ['5W'] }).text, 'ALL QUIET · 5W · backup 03:12 · 29 up · 999 blocked');
  assert.deepEqual(plain(D.quietFor(4812, null).parts), plain(D.quietFor(4812).parts));
  // the Readings group's invented values, by the sky's weather: the temperature and what falls
  assert.deepEqual(plain(D.READ_BY_WEATHER), { off: [7, 'rain'], clear: [9, 'rain'], cloud: [8, 'rain'], overcast: [7, 'rain'],
    fog: [4, 'rain'], drizzle: [8, 'rain'], rain: [7, 'rain'], heavy_rain: [6, 'rain'], thunder: [12, 'rain'],
    sleet: [1, 'sleet'], snow: [-2, 'snow'] });
  assert.deepEqual(plain(Object.keys(D.READ_BY_WEATHER).slice(1)), plain(s.KW.state.SKY_STATES));
  assert.deepEqual(plain(D.READ_TEXTS), ['212W', '68% tank']);
});

test('the demo\'s three events carry the collector\'s text and parts, and show the medieval captions', () => {
  const s = started(), D = s.KW.demo;
  assert.deepEqual(plain(D.EVENTS), {
    goblin: { name: 'IP banned', type: 'ip_banned', text: 'BANNED 203.0.113.77 · sshd', parts: { addr: '203.0.113.77', jail: 'sshd' } },
    crate: { name: 'Import', type: 'import', text: 'IMPORTED · Saltmarsh Wardens S02E04', parts: { title: 'Saltmarsh Wardens S02E04' } },
    feast: { name: 'Backup done', type: 'backup_done', text: 'BACKUP DONE 03:12', parts: { at: '03:12' } } });
  assert.deepEqual(['goblin', 'crate', 'feast'].map(D.captionOf), ['BANISHED 203.0.113.77 · sshd', 'DELIVERED · Saltmarsh Wardens S02E04', 'BACKUP SAFE 03:12']);
  // the demo's events are types the state file maps to the same acts
  for (const [act, e] of Object.entries(D.EVENTS)) assert.equal(s.KW.state.EVENTS[e.type], act);
  // without the words, as on a deployed page before the signing run, the collector's text
  const d = sandbox();
  d.W.start([TEXT], false);
  assert.deepEqual(['goblin', 'crate', 'feast'].map(d.KW.demo.captionOf), ['BANNED 203.0.113.77 · sshd', 'IMPORTED · Saltmarsh Wardens S02E04', 'BACKUP DONE 03:12']);
  const q = d.KW.demo.quietFor(4812);
  assert.equal(d.W.quietLine(q.parts, q.text), 'ALL QUIET · backup 03:12 · 29 up · 4,812 ads blocked');
});

// ---- The calm screen ------------------------------------------------------------------------------

/* The calm screen's words, as KW.state.calmParts works the lines out and KW.world words and fits
   them, in a sandbox started from the pack. A day of the draft's examples: Friday 18 December 2026,
   in the zone the tests run in, the demo's sun day (sunrise 07:47, sunset 15:53). */
const DAY = (h, m = 0, d = 18) => new Date(2026, 11, d, h, m).getTime();
const calm = () => {
  const s = started(), ST = s.KW.state, W = s.W;
  const sun = ST.sunDay(DAY(12));
  const wx = over => Object.assign({ at: DAY(14, 20), now: 'rain', wind: 'calm', code: 61, kmh: 0, sun, tempC: 7, rain: null, rainKnown: true, spells: [], spellsKnown: true }, over);
  const spell = (what, from, until) => ({ what, from, until });
  const parts = (weather, now = DAY(14, 20), twelve = false, quiet = null) => ST.calmParts({ weather, parts: quiet }, now, twelve);
  const weatherLine = (weather, now, limit = 52, twelve = false) => W.weatherLine(parts(weather, now, twelve).weather, limit);
  return { s, ST, W, sun, wx, spell, parts, weatherLine };
};
/* The word of each code in the draft's table, by day: 0 and 1 are CLEAR otherwise. */
const WORDS = { 0: 'SUNNY', 1: 'SUNNY', 2: 'PARTLY CLOUDY', 3: 'CLOUDY', 45: 'FOG', 48: 'FREEZING FOG', 51: 'DRIZZLE', 53: 'DRIZZLE', 55: 'DRIZZLE',
  56: 'FREEZING DRIZZLE', 57: 'FREEZING DRIZZLE', 61: 'LIGHT RAIN', 63: 'RAIN', 65: 'HEAVY RAIN', 66: 'FREEZING RAIN', 67: 'FREEZING RAIN',
  71: 'LIGHT SNOW', 73: 'SNOW', 75: 'HEAVY SNOW', 77: 'LIGHT SNOW', 80: 'SHOWERS', 81: 'SHOWERS', 82: 'HEAVY SHOWERS', 85: 'SNOW SHOWERS', 86: 'HEAVY SNOW',
  95: 'THUNDERSTORM', 96: 'THUNDER AND HAIL', 99: 'THUNDER AND HAIL' };

test('the calm screen words every code from 0 to 99, by day and by night, and the wind from 39 and from 62 km/h', () => {
  const { wx, weatherLine } = calm();
  for (let code = 0; code <= 99; code++) {
    const day = WORDS[code] || '', night = code <= 1 ? 'CLEAR' : day;
    assert.equal(weatherLine(wx({ code, at: DAY(12) }), DAY(12)), day, 'by day, ' + code);
    assert.equal(weatherLine(wx({ code, at: DAY(22) }), DAY(22)), night, 'by night, ' + code);
  }
  // by day is from a sunrise to the next sunset; with no sun times, or none in a polar night, it is clear
  assert.deepEqual([DAY(7, 46), DAY(7, 47), DAY(15, 52), DAY(15, 53)].map(t => weatherLine(wx({ code: 0, at: t }), t)), ['CLEAR', 'SUNNY', 'SUNNY', 'CLEAR']);
  assert.equal(weatherLine(wx({ code: 1, at: DAY(12), sun: null }), DAY(12)), 'CLEAR');
  assert.equal(weatherLine(wx({ code: 1, at: DAY(12), sun: [[null, null], [null, null]] }), DAY(12)), 'CLEAR');
  // the wind only from where the sky's strong begins, and a gale from Beaufort 8; a code with no word still says it
  assert.deepEqual([38, 39, 61, 62, 120].map(kmh => weatherLine(wx({ code: 3, kmh }))), ['CLOUDY', 'CLOUDY · WINDY', 'CLOUDY · WINDY', 'CLOUDY · GALE', 'CLOUDY · GALE']);
  assert.equal(weatherLine(wx({ code: 42, kmh: 40 })), 'WINDY');
  // the line is there while the reading is within two hours of the display's clock, either way
  const H2 = 2 * 3600e3;
  for (const at of [DAY(14, 20) - H2, DAY(14, 20) + H2]) assert.equal(weatherLine(wx({ at })), 'LIGHT RAIN');
  for (const at of [DAY(14, 20) - H2 - 1, DAY(14, 20) + H2 + 1, null]) assert.equal(weatherLine(wx({ at })), '');
  assert.equal(weatherLine(null), '');
});

test('the weather now with its end, rain likely, and the next rain, snow or sleet of the day, each also from a collector with no spells', () => {
  const { wx, spell, weatherLine } = calm(), old = over => wx(Object.assign({ spells: null, spellsKnown: false }, over));
  // falling now, a spell of the same kind over now: its end
  assert.equal(weatherLine(wx({ spells: [spell('rain', DAY(13), DAY(16))] })), 'LIGHT RAIN UNTIL 16:00');
  assert.equal(weatherLine(wx({ spells: [spell('rain', DAY(13), DAY(16))] }), DAY(14, 20), 52, true), 'LIGHT RAIN UNTIL 4:00 PM');
  assert.equal(weatherLine(wx({ spells: [spell('rain', DAY(13), DAY(2, 0, 19))] })), 'LIGHT RAIN UNTIL 02:00');
  // none does, its end is not given, it is more than a day off, or it is of another kind: the word alone
  for (const spells of [[], [spell('rain', DAY(13), null)], [spell('snow', DAY(13), DAY(16))], [spell('rain', DAY(13), DAY(15, 0, 19))]]) assert.equal(weatherLine(wx({ spells })), 'LIGHT RAIN', JSON.stringify(spells));
  assert.equal(weatherLine(old({ rain: { what: 'rain', at: DAY(14) } })), 'LIGHT RAIN');
  // nothing falling, a spell over now: likely, of its kind; a collector with no spells says nothing of it
  assert.equal(weatherLine(wx({ code: 3, spells: [spell('rain', DAY(14), DAY(16))] })), 'CLOUDY · RAIN LIKELY');
  assert.equal(weatherLine(wx({ code: 2, spells: [spell('snow', DAY(14), DAY(16))] })), 'PARTLY CLOUDY · SNOW LIKELY');
  assert.equal(weatherLine(old({ code: 3, rain: { what: 'rain', at: DAY(14) } })), 'CLOUDY');
  // a later spell that starts before the display's midnight, the first such, in its clock, only
  // while no spell is over now: until then the end of the one over now alone
  const later = [spell('rain', DAY(13), DAY(16)), spell('rain', DAY(21), DAY(23)), spell('snow', DAY(23, 30), DAY(1, 0, 19))];
  assert.equal(weatherLine(wx({ spells: later })), 'LIGHT RAIN UNTIL 16:00');
  assert.equal(weatherLine(wx({ spells: later }), DAY(14, 20), 52, true), 'LIGHT RAIN UNTIL 4:00 PM');
  assert.equal(weatherLine(wx({ code: 3, spells: later })), 'CLOUDY · RAIN LIKELY');
  assert.equal(weatherLine(wx({ code: 3, at: DAY(17), spells: later }), DAY(17)), 'CLOUDY · RAIN 21:00');
  assert.equal(weatherLine(wx({ code: 3, at: DAY(17), spells: later }), DAY(17), 52, true), 'CLOUDY · RAIN 9:00 PM');
  assert.equal(weatherLine(wx({ code: 3, spells: later.slice(1) })), 'CLOUDY · RAIN 21:00');
  // a spell over now with no end given, or of another kind than what falls: the word alone, and
  // still no later spell
  assert.equal(weatherLine(wx({ spells: [spell('rain', DAY(13), null)] })), 'LIGHT RAIN');
  assert.equal(weatherLine(wx({ spells: [spell('snow', DAY(13), DAY(16)), spell('rain', DAY(21), DAY(23))] })), 'LIGHT RAIN');
  assert.equal(weatherLine(wx({ code: 3, spells: [spell('rain', DAY(0, 30, 19), DAY(2, 0, 19))] })), 'CLOUDY');
  assert.equal(weatherLine(old({ code: 3, rain: { what: 'sleet', at: DAY(21) } })), 'CLOUDY · SLEET 21:00');
  assert.equal(weatherLine(old({ code: 3, rain: { what: 'sleet', at: DAY(0, 0, 19) } })), 'CLOUDY');
  // a change of kind ends a spell, and the next kind is named once the first is over
  const change = [spell('rain', DAY(13), DAY(16)), spell('snow', DAY(16), DAY(18))];
  assert.equal(weatherLine(wx({ spells: change })), 'LIGHT RAIN UNTIL 16:00');
  assert.equal(weatherLine(wx({ code: 73, at: DAY(16), spells: change }), DAY(16)), 'SNOW UNTIL 18:00');
  // freezing rain is named, and on the way it is the collector's sleet
  const freezing = [spell('sleet', DAY(13), DAY(15)), spell('sleet', DAY(18), DAY(19))];
  assert.equal(weatherLine(wx({ code: 66, spells: freezing })), 'FREEZING RAIN UNTIL 15:00');
  assert.equal(weatherLine(wx({ code: 3, at: DAY(16), spells: freezing }), DAY(16)), 'CLOUDY · SLEET 18:00');
  // a collector from before the spells: a start that has passed, or is now, is under way with no
  // known end, and has no time
  for (const at of [DAY(14), DAY(14, 20)]) assert.equal(weatherLine(old({ code: 3, rain: { what: 'rain', at } })), 'CLOUDY', String(at));
});

test('the readout under a headline and the weather line say the same of rain, snow or sleet at each moment: its start until it starts, then its end, never both', () => {
  const { W, wx, spell, parts } = calm();
  /* The weather line and the readout's rain at now, of a reading at now of code with the spells. */
  const both = (now, code, spells, twelve = false) => {
    const p = parts(wx({ at: now, code, spells }), now, twelve);
    return [W.weatherLine(p.weather, 52), W.rainWords(p.rain)];
  };
  // a spell 22:00 to midnight: before it its start, once it has started its end, and 22:00 nowhere
  const night = [spell('rain', DAY(22), DAY(0, 0, 19))];
  assert.deepEqual(both(DAY(21, 30), 3, night), ['CLOUDY · RAIN 22:00', 'RAIN 22:00']);
  assert.deepEqual(both(DAY(21, 59), 53, night), ['DRIZZLE · RAIN 22:00', 'RAIN 22:00']);
  assert.deepEqual(both(DAY(22), 53, night), ['DRIZZLE UNTIL 00:00', 'RAIN UNTIL 00:00']);
  assert.deepEqual(both(DAY(22, 30), 53, night), ['DRIZZLE UNTIL 00:00', 'RAIN UNTIL 00:00']);
  assert.deepEqual(both(DAY(22, 30), 53, night, true), ['DRIZZLE UNTIL 12:00 AM', 'RAIN UNTIL 12:00 AM']);
  // two spells: the first's end alone while it lasts, the second's start once it is over
  const two = [spell('rain', DAY(13), DAY(16)), spell('rain', DAY(21), DAY(23))];
  assert.deepEqual(both(DAY(14), 61, two), ['LIGHT RAIN UNTIL 16:00', 'RAIN UNTIL 16:00']);
  assert.deepEqual(both(DAY(17), 3, two), ['CLOUDY · RAIN 21:00', 'RAIN 21:00']);
  assert.deepEqual(both(DAY(21, 30), 63, two), ['RAIN UNTIL 23:00', 'RAIN UNTIL 23:00']);
  // the readout names a spell by its kind, the line by what falls now: the same time, kept short
  // beside a headline, and sleet a word of the readout's alone
  const sleet = [spell('sleet', DAY(21), DAY(22, 30))];
  assert.deepEqual(both(DAY(21, 10), 56, sleet, true), ['FREEZING DRIZZLE UNTIL 10:30 PM', 'SLEET UNTIL 10:30 PM']);
  assert.deepEqual(both(DAY(21, 10), 96, [spell('rain', DAY(21), DAY(22, 30))], true), ['THUNDER AND HAIL UNTIL 10:30 PM', 'RAIN UNTIL 10:30 PM']);
  assert.deepEqual(both(DAY(21, 10), 75, [spell('snow', DAY(21), DAY(22, 30))]), ['HEAVY SNOW UNTIL 22:30', 'SNOW UNTIL 22:30']);
  for (let code = 0; code <= 99; code++) assert.doesNotMatch(W.weatherLine(parts(wx({ code, spells: sleet }), DAY(21, 10)).weather, 52), /^SLEET/, String(code));
  assert.deepEqual(both(DAY(23, 30), 3, two), ['CLOUDY', '']);
  // nothing falling under a spell over now: rain likely, with no time, on both
  assert.deepEqual(both(DAY(14), 3, two), ['CLOUDY · RAIN LIKELY', 'RAIN LIKELY']);
  // a spell over now with no end, or under another kind: no time on the readout
  assert.deepEqual(both(DAY(14), 61, [spell('rain', DAY(13), null)]), ['LIGHT RAIN', '']);
  assert.deepEqual(both(DAY(14), 73, two), ['SNOW', '']);
  // no spell all day, and a stale reading: nothing
  assert.deepEqual(both(DAY(14), 61, []), ['LIGHT RAIN', '']);
  const stale = parts(wx({ at: DAY(11), spells: two }), DAY(14));
  assert.deepEqual(plain([stale.weather, stale.rain]), [[], null]);
});

test('the calm lines give way whole parts at 52, 50, 41 and 35 characters, and the failed source is kept at 35', () => {
  const { s, W, wx, spell, parts, weatherLine } = calm();
  const full = wx({ kmh: 40, spells: [spell('rain', DAY(13), DAY(16)), spell('rain', DAY(21), DAY(23))] });
  assert.deepEqual([52, 50, 41, 35, 30, 29, 20, 8].map(n => weatherLine(full, DAY(14, 20), n)), ['LIGHT RAIN UNTIL 16:00 · WINDY', 'LIGHT RAIN UNTIL 16:00 · WINDY',
    'LIGHT RAIN UNTIL 16:00 · WINDY', 'LIGHT RAIN UNTIL 16:00 · WINDY', 'LIGHT RAIN UNTIL 16:00 · WINDY', 'LIGHT RAIN UNTIL 16:00', 'LIGHT RAIN', 'LIGHT R…']);
  // dry with rain on the way: the wind first, then the next rain
  const dry = wx({ code: 3, kmh: 40, spells: [spell('rain', DAY(21), DAY(23))] });
  assert.deepEqual([27, 26, 18, 5].map(n => weatherLine(dry, DAY(14, 20), n)), ['CLOUDY · RAIN 21:00 · WINDY', 'CLOUDY · RAIN 21:00', 'CLOUDY', 'CLOU…']);
  // the longest, on each clock: something falling and a spell later, as a spell over now gives no later one
  const longest = wx({ code: 56, kmh: 40, at: DAY(15, 10), spells: [spell('sleet', DAY(21), DAY(22))] });
  assert.deepEqual([52, 41, 35].map(n => weatherLine(longest, DAY(15, 10), n)), ['FREEZING DRIZZLE · SLEET 21:00 · WINDY', 'FREEZING DRIZZLE · SLEET 21:00 · WINDY', 'FREEZING DRIZZLE · SLEET 21:00']);
  const late = wx({ code: 56, kmh: 40, at: DAY(21, 10), spells: [spell('sleet', DAY(23, 30), DAY(1, 0, 19))] });
  assert.equal(len('FREEZING DRIZZLE · SLEET 11:30 PM · WINDY'), 41);
  assert.deepEqual([52, 41, 35].map(n => weatherLine(late, DAY(21, 10), n, true)), ['FREEZING DRIZZLE · SLEET 11:30 PM · WINDY', 'FREEZING DRIZZLE · SLEET 11:30 PM · WINDY', 'FREEZING DRIZZLE · SLEET 11:30 PM']);
  const ending = wx({ code: 56, kmh: 40, at: DAY(21, 10), spells: [spell('sleet', DAY(21), DAY(22, 30)), spell('sleet', DAY(23, 30), DAY(1, 0, 19))] });
  assert.deepEqual([52, 35].map(n => weatherLine(ending, DAY(21, 10), n, true)), ['FREEZING DRIZZLE UNTIL 10:30 PM · WINDY', 'FREEZING DRIZZLE UNTIL 10:30 PM']);
  // the day line: shown date, sun, readings; given up the second reading, the sun, the first reading; the date stays
  const day = (texts, limit, now = DAY(14, 20)) => W.dayLine(parts(wx(), now, false, texts.map(text => ({ k: 'reading', text }))).day, limit);
  assert.deepEqual([52, 41, 35, 30].map(n => day(['212W', '68% tank'], n)), ['FRI 18 DEC · SUNSET 15:53 · 212W · 68% tank', 'FRI 18 DEC · SUNSET 15:53 · 212W',
    'FRI 18 DEC · SUNSET 15:53 · 212W', 'FRI 18 DEC · 212W']);
  const twenty = ['a'.repeat(20), 'b'.repeat(20)];
  assert.deepEqual([52, 41, 35, 30, 9].map(n => day(twenty, n)), ['FRI 18 DEC · SUNSET 15:53 · ' + twenty[0], 'FRI 18 DEC · ' + twenty[0], 'FRI 18 DEC · ' + twenty[0], 'FRI 18 DEC', 'FRI 18 D…']);
  assert.equal(day([], 52, DAY(16)), 'FRI 18 DEC · SUNRISE 07:47');
  // the third line: a failed source first, never dropped, and cut alone; the server's parts after it, from the end
  const q = [{ k: 'quiet' }, { k: 'rain', at: '14:00' }, { k: 'reading', text: '212W' }, { k: 'backup', at: '03:12' }, { k: 'up', n: '29' }, { k: 'ads', n: '4,812', short: '4,812' }];
  const own = 'ALL QUIET · RAIN 14:00 · 212W · backup 03:12 · 29 up';
  const third = (o, on, n) => W.serverLine(Object.assign({ parts: q, own, failed: '', nothing: false }, o), on, n);
  assert.deepEqual([52, 50, 41, 35].map(n => third({}, true, n)), ['ALL QUIET · backup 03:12 · 29 up · 4,812 ads slain', 'ALL QUIET · backup 03:12 · 29 up · 4,812 ads slain',
    'ALL QUIET · backup 03:12 · 29 up', 'ALL QUIET · backup 03:12 · 29 up']);
  const down = { failed: 'Stream server: service down' };
  assert.deepEqual([52, 45, 41, 35].map(n => third(down, true, n)), ['Stream server: service down · backup 03:12 · 29 up', 'Stream server: service down · backup 03:12',
    'Stream server: service down', 'Stream server: service down']);
  assert.deepEqual([52, 35].map(n => third(down, false, n)), ['Stream server: service down', 'Stream server: service down']);
  assert.equal(third({ failed: 'Living room thermostat: unexpected reply' }, false, 35), 'Living room thermostat: unexpected…');
  assert.equal(third({ failed: 'Sonarr: key refused' }, true, 52), 'Sonarr: key refused · backup 03:12 · 29 up');
  // nothing failed and the switch off: no third line; nothing watched, on or off
  assert.deepEqual([third({}, false, 52), third({ nothing: true }, false, 52), third({ nothing: true, parts: [{ k: 'quiet' }], own: 'ALL QUIET' }, true, 52)], ['', 'NOTHING IS WATCHED', 'NOTHING IS WATCHED']);
  assert.equal(third({ nothing: true, failed: 'Weather: service down' }, false, 52), 'Weather: service down');
  // with no quiet_parts, or with no words, the collector's own line whole, the fault where ALL QUIET was
  assert.equal(third({ parts: null }, true, 52), own);
  assert.equal(third(Object.assign({ parts: null }, down), true, 52), 'Stream server: service down · RAIN 14:00 · 212W · backup 03:12 · 29 up');
  const bare = sandbox();
  bare.W.start([edited(p => { p.words['words.medieval'].quiet.ads = 'x'; })], true);
  assert.equal(bare.W.serverLine({ parts: q, own, failed: 'Sonarr: key refused', nothing: false }, true, 52), 'Sonarr: key refused · RAIN 14:00 · 212W · backup 03:12 · 29 up');
  // without the words, the calm lines are the page's own all the same
  assert.equal(bare.W.weatherLine(parts(full).weather, 52), 'LIGHT RAIN UNTIL 16:00 · WINDY');
  assert.equal(bare.W.rainWords(parts(full).rain), 'RAIN UNTIL 16:00');
  assert.ok(s.lines.every(l => l[0] !== 'warn' || !/threw/.test(l[1])), JSON.stringify(s.lines));
});
