/* Knightwatcher: the demo. Invented conditions, a bar of controls for reviewing every scene and
   state, a set of stand-in devices a visitor may change in the bar's Devices panel, and a loop that
   shows them in turn. The page runs it when opened from disk or when the address carries ?demo, and
   never by itself on a served wall. Every name, address and figure here is invented, and nothing here sends
   anything anywhere: the panel's set is kept in this browser alone. */
(function (KW) {
  'use strict';
  const ST = KW.state;

  /* The invented conditions, highest first. Each id is the contract's; key is the name the
     address's on= lists it by, the id where it is left out; alias is the short name the address
     and the regression screenshots also accept. Under strain (cpu_hot) has four entries of the one
     id, in the collector's words: one machine's CPU, one machine's memory (mem, which bloats the
     knight), both on one machine, and several machines; only one shows at a time. Scene and level
     come from KW.state. */
  const CONDS = [
    { id: 'attack',              alias: 'attack', name: 'Attack',      hl: 'UNDER ATTACK',   sub: '212 failed SSH logins in 10 min · fail2ban is banning' },
    { id: 'wan_down',            alias: 'wan',    name: 'WAN down',    hl: 'WAN DOWN',       sub: 'no route to the internet for 4 min · LAN and DNS are fine' },
    { id: 'container_unhealthy', alias: 'sick',   name: 'Unhealthy',   hl: 'RADARR UNWELL',  sub: 'unhealthy for 12 min · restarted twice · API not answering' },
    { id: 'disk_full',           alias: 'disk',   name: 'Disk',        hl: 'DISK 93% FULL',  sub: "/data has 640 GB left · about 11 days at this week's pace", fifths: 2 },
    { id: 'backup_overdue',      alias: 'backup', name: 'Backup',      hl: 'BACKUP OVERDUE', sub: 'last restic snapshot was 41 h ago · the 03:00 run failed' },
    { id: 'pi_silent',           alias: 'pi',     name: 'Pi silent',   hl: 'PI SILENT',      sub: 'no heartbeat from the Raspberry Pi for 22 min' },
    { id: 'device_down',          alias: 'device',  name: 'Device down',  hl: 'NAS DOWN',       sub: 'no answer for 6 min' },
    { id: 'cpu_hot',             alias: 'cpu',    name: 'Strain: CPU', hl: 'HOST CPU 96%',   sub: '96% for 9 min · memory 61% · load 14.2' },
    { id: 'cpu_hot', key: 'mem', alias: 'mem',    name: 'Strain: memory', hl: 'NAS MEMORY 93%', sub: '93% for 6 min · CPU 41%', mem: true },
    { id: 'cpu_hot', key: 'cpumem', alias: 'cpumem', name: 'Strain: both', hl: 'NAS UNDER STRAIN', sub: 'memory 93% and CPU 97% for 12 min', mem: true },
    { id: 'cpu_hot', key: 'strained', alias: 'strained', name: 'Strain: several', hl: '3 UNDER STRAIN', sub: 'NAS memory 93%, Host CPU 97%, Buildbox CPU 91%', mem: true },
    { id: 'ssh_session',         alias: 'ssh',    name: 'SSH session', hl: 'AT COURT',       sub: 'admin signed in from 192.0.2.10 · session open 14 min' },
    { id: 'updating',            alias: 'update', name: 'Updating',    hl: 'UPDATING',       sub: 'Komodo is redeploying 3 stacks · sonarr, radarr, bazarr' },
    { id: 'streaming',           alias: 'plex',   name: 'Plex stream', hl: 'STREAMING',      sub: '' },
    { id: 'night',               alias: 'night',  name: 'Night',       hl: 'NIGHT',          sub: 'quiet hours until 07:00' }
  ].map(c => { const k = ST.CONDITIONS[c.id]; return Object.assign(c, { key: c.key || c.id, mem: !!c.mem, lv: k.lv, level: k.level, st: ST.LEVELS[k.level], scene: k.scene }); });
  /* The address's names for the entries: each alias, and swap and memory_tight, the older names of
     memory under strain. */
  const ALIAS = { swap: 'mem', memory_tight: 'mem' }; for (const c of CONDS) ALIAS[c.alias] = c.key;
  /* The events, each with its type in the contract and the text and parts the collector would
     send for it; the caption shown is built from the parts in the world's words. */
  const EVENTS = {
    goblin: { name: 'IP banned',   type: 'ip_banned',   text: 'BANNED 203.0.113.77 · sshd',          parts: { addr: '203.0.113.77', jail: 'sshd' } },
    crate:  { name: 'Import',      type: 'import',      text: 'IMPORTED · Saltmarsh Wardens S02E04', parts: { title: 'Saltmarsh Wardens S02E04' } },
    feast:  { name: 'Backup done', type: 'backup_done', text: 'BACKUP DONE 03:12',                   parts: { at: '03:12' } } };
  /* The invented streams, in the order they started. The address's st= sets how many play (1 to 3,
     3 without it) and sm= the collector's setting show (names, titles or count, names without
     it). */
  const STREAMS = [
    { who: 'Robin', title: 'The Saltmarsh Bells S01E03' },
    { who: 'Sam', title: 'Harbour of Glass' },
    { who: 'Alex', title: 'Fen Owls - Reedsong' } ];
  const SHOWS = ['names', 'titles', 'count'];
  /* facts.streams as the collector writes it for n of the streams under the setting show. */
  function streamsFor(n, show) {
    const list = STREAMS.slice(0, n), facts = { count: list.length };
    if (show === 'count') return facts;
    facts.titles = list.map(s => s.title);
    facts.sessions = list.map(s => (show === 'titles' ? { title: s.title } : { who: s.who, title: s.title }));
    return facts;
  }
  /* The detail the collector writes for those streams: the first stream's line, or the count. */
  function detailFor(facts) {
    const w = ST.streamWords(ST.streamsOf(facts), 0).line;
    return w || facts.count + (facts.count === 1 ? ' stream' : ' streams');
  }
  /* The collector's own words for the quiet line (quiet_line() in collector/runner.py), which write
     the demo's quiet_line, the text shown without a world's words. */
  const COLLECTOR_QUIET = { quiet: ['ALL QUIET'], rain: ['RAIN {at}'], snow: ['SNOW {at}'], sleet: ['SLEET {at}'], reading: ['{text}'],
    up: ['{n} up'], backup: ['backup {at}'], ads: ['{n} ads blocked', '{short} ads blocked', '{short} blocked'] };
  /* The invented readings the review bar's Readings group shows, by the sky's weather: the
     temperature in degrees Celsius and what falls ([temperature, kind]), with two of the
     household's own readings beside them. Off, no weather, is a mild night with rain later. Under a
     sky with something falling, the invented spell is under way and ends two hours after the
     sky's clock; otherwise it starts on the hour two hours after it, at 23:00 at the latest, and
     there is none once that has passed (inventedSpell). */
  const READ_BY_WEATHER = { off: [7, 'rain'], clear: [9, 'rain'], cloud: [8, 'rain'], overcast: [7, 'rain'], fog: [4, 'rain'],
    drizzle: [8, 'rain'], rain: [7, 'rain'], heavy_rain: [6, 'rain'], sleet: [1, 'sleet'], snow: [-2, 'snow'], thunder: [12, 'rain'] };
  const READ_TEXTS = ['212W', '68% tank'];
  /* The reading the demo invents, by the sky's state: the one WMO code each stands for, which
     the address's wc= replaces and which decides between a spell's end and RAIN LIKELY in the
     readout, what falls under the wet ones, and the wind in km/h, as a reading carries it. */
  const CODE_BY_WEATHER = { clear: 0, cloud: 2, overcast: 3, fog: 45, drizzle: 53, rain: 61, heavy_rain: 65, sleet: 66, snow: 73, thunder: 95 };
  const FALLS = { drizzle: 'rain', rain: 'rain', heavy_rain: 'rain', thunder: 'rain', sleet: 'sleet', snow: 'snow' };
  const KMH_BY_WIND = { calm: 4, breezy: 22, strong: 45 };
  const HOUR_MS = 60 * 60 * 1000, DAY_MS = 24 * HOUR_MS;
  const hourOf = ms => { const d = new Date(ms); d.setMinutes(0, 0, 0); return d.getTime(); };
  /* A time of day, HH:MM, on the local date of ms, and ms as HH:MM. */
  const onDate = (ms, hm) => { const d = new Date(ms); return new Date(d.getFullYear(), d.getMonth(), d.getDate(), +hm.slice(0, 2), +hm.slice(3, 5)).getTime(); };
  const hhmm = ms => { const d = new Date(ms); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };
  /* The sky's clock, which main.js keeps (KW.ui.pageDay): the date and the times the demo's
     readings are invented for. */
  const clockNow = () => (KW.ui && typeof KW.ui.pageDay === 'function' ? KW.ui.pageDay() : Date.now());
  /* The demo loop's steps, a household with the weather throughout: the Readings group is on
     while the loop runs. A step with sky shows that time, weather and wind, as the Sky row would
     set them ([time, weather, wind], the wind calm when left out); the rest draw the sky of a wall
     without the source, a clear, calm night, and the readout says so. */
  const DEMO = [
    { on: '', is: 'battlement', dur: 9000, flies: 4, swat: 3200 }, { on: '', is: 'battlement', dur: 6000, ev: 'goblin' },
    { on: '', is: 'battlement', dur: 8000, sky: ['day', 'clear'] },
    { on: '', is: 'camp', dur: 9000, ev: 'crate' }, { on: '', is: 'camp', dur: 9000, sky: ['dusk', 'rain', 'breezy'] },
    { on: '', is: 'yard', dur: 8000 }, { on: '', is: 'yard', dur: 8000, sky: ['day', 'snow'] }, { on: '', is: 'smithy', dur: 31000 },
    { on: 'ssh_session', dur: 9000 }, { on: 'cpu_hot', dur: 7000 }, { on: 'mem', dur: 7000 },
    { on: 'streaming', dur: 12000 }, { on: 'container_unhealthy', dur: 7000 }, { on: 'backup_overdue', dur: 7000 }, { on: '', is: 'house', dur: 6500, ev: 'feast' },
    { on: 'disk_full', dur: 8000 }, { on: 'pi_silent', dur: 7000 }, { on: 'device_down', is: 'camp', dur: 8000, dv: 'pi,camera,camera,machine!,vm,machine' },
    { on: 'updating', dur: 8000 }, { on: 'wan_down', dur: 6500 }, { on: '', is: 'battlement', dur: 9000, sky: ['night', 'thunder', 'strong'] },
    { on: 'attack,mem,ssh_session', dur: 8000 }, { on: 'night', dur: 8000 } ];

  /* ---- The sky ----------------------------------------------------------------------------------
     The review bar's Sky row: the time (Off, Dawn, Day, Dusk, Night or Live clock), the weather
     and the wind. Off, as the demo starts, is no weather, as a wall without the source: the night,
     clear and calm. Dawn, Day, Dusk and Night are 07:47, 12:00, 15:53 and 22:00 on the display's
     date, on the demo's sun day (KW.state.sunDay), and Live clock the display's own clock on it.
     The row sets S.tod, S.wx and S.wn, which the demo writes into the address as tod=, wx= and wn=
     while they are set; main.js reads them back as the hooks of the same names. A weather or a wind
     chosen while the time is Off brings in the night. */
  const TIMES = [['off', 'Off', ''], ['dawn', 'Dawn', '07:47'], ['day', 'Day', '12:00'], ['dusk', 'Dusk', '15:53'], ['night', 'Night', '22:00'], ['live', 'Live clock', '']];
  const TOD_OF = {}; for (const [k, , tod] of TIMES) TOD_OF[k] = tod;
  const WEATHERS = { clear: 'Clear', cloud: 'Cloud', overcast: 'Overcast', fog: 'Fog', drizzle: 'Drizzle', rain: 'Rain', heavy_rain: 'Heavy rain', sleet: 'Sleet', snow: 'Snow', thunder: 'Thunder' };
  const WINDS = { calm: 'Calm', breezy: 'Breezy', strong: 'Strong' };
  const SKY_KEYS = ['tod', 'wx', 'wn'], NO_SKY = Object.freeze({ tod: null, wx: null, wn: null });
  /* The keys of S written into the address only while they are set: the sky's and the Readings
     group's, rg. */
  const WHEN_SET = SKY_KEYS.concat('rg');
  /* Whether a sky asked for ({ tod, wx, wn }) is no weather at all. */
  const skyOff = k => k.wx === 'off' || (!k.tod && !k.wx);
  /* The sky the demo asks for: the loop's step's while the loop runs, none for a step without one,
     and the Sky row's otherwise. */
  function skyAsked() {
    if (!S) return NO_SKY;
    if (S.demo === '1') return stepSky || NO_SKY;
    return { tod: S.tod || null, wx: S.wx || null, wn: S.wn || null };
  }

  /* The demo's bestiary, invented: the creatures in the order of KW.state.CREATURES, each with its
     first sighting and how many there have been, and the milestones in the order the demo earns
     them, each with the day it was earned and, for a count, how far it has come and the figure it is
     earned at. Four creatures are met and seven milestones earned, unless the address says (bm=, bt=);
     every other one is in reach. */
  const MET = [['goblin', '2026-03-14T19:02:31Z', 137], ['fly', '2026-03-14T18:00:14Z', 612430], ['rat', '2026-06-02T06:40:12Z', 3], ['ghost', '2026-08-09T03:11:50Z', 11], ['troll', '2026-09-21T21:37:05Z', 1], ['crow', '2026-10-30T16:20:44Z', 2]];
  const EARNED = [['goblin.1', '2026-03-14T19:02:31Z', 0, 1], ['stream.1', '2026-03-15T20:15:08Z', 0, 1], ['rats.1', '2026-06-02T06:40:12Z', 0, 1], ['watch.100', '2026-06-22T00:00:09Z', 71, 100], ['ghost.1', '2026-08-09T03:11:50Z', 0, 1],
    ['calm.month', '2026-08-14T00:00:07Z', 19, 30], ['goblin.100', '2026-09-03T02:48:19Z', 64, 100], ['troll.1', '2026-09-21T21:37:05Z', 0, 1], ['crates.1000', '2026-10-02T11:25:33Z', 842, 1000],
    ['crow.1', '2026-10-30T16:20:44Z', 0, 1], ['backups.500', '2026-11-11T03:12:26Z', 268, 500], ['flies.1m', '2026-12-01T13:05:51Z', 612430, 1000000], ['backups.year', '2026-12-14T00:00:06Z', 206, 365]];
  const trophiesFor = n => EARNED.slice(0, n).map(([id, at]) => ({ id, at }));
  const bestiaryFor = (met, earned) => ({ since: '2026-03-14T18:00:04Z', met: MET.slice(0, met).map(([id, first, count]) => ({ id, first, count })),
    ahead: EARNED.slice(earned).map(([id, , have, of]) => ({ id, have, of, reach: true })) });

  /* How long each quiet scene lasts while they take turns in the demo, unless the settings set a
     length (docs/display.md). */
  const DEMO_TURN_MS = 60 * 1000;

  /* ---- The demo's devices ----------------------------------------------------------------------
     Stand-ins for a visitor's own devices, set up in the review bar's Devices panel: added by kind,
     named, set up or down and removed, so that a visitor sees how a display of their own would
     look. The set is kept in this browser's storage under SET_KEY and is used in the demo alone;
     live mode draws the state file's devices. The address's dv= hook and the demo loop's step of
     devices take its place while they apply. */
  const SET_KEY = 'knightwatcher.demo-devices';
  /* Every kind a household can configure (docs/configuration.md), in the panel's order: its label,
     what it stands for, and the name a new one is given. The page also draws a kind it does not
     name, as a chest (KW.props.KINDS's box), but no configuration can give one, so the panel does
     not offer it; the address's dv= hook still may, and such a device is named OTHER_NAME. */
  const KINDS = {
    machine: { label: 'Machine', what: 'a NAS, a server or a PC, drawn as a scrying crystal on the ground', name: 'NAS' },
    camera: { label: 'Camera', what: 'a camera, drawn as an owl high up', name: 'Cam' },
    vm: { label: 'VM', what: 'a virtual machine, drawn as a flask on the ground', name: 'VM' },
    pi: { label: 'Pi', what: 'a Raspberry Pi, drawn as the pie; one has a place', name: 'Pi' } };
  const OTHER_NAME = 'Device';
  /* The set the demo starts with, and Reset goes back to: a NAS and a camera. The pie's place is
     left empty, so that the Pi comes only with pi_silent, as the empty dish. */
  const DEFAULT_SET = [{ kind: 'machine', name: 'NAS' }, { kind: 'camera', name: 'Cam' }];
  /* The headline's word for a device down, by kind, as the collector writes it (KIND_WORDS in
     collector/conditions.py), and the longest name that leaves room for it in the headline's 16
     characters, so that a name from the panel is never cut. DETAIL_MAX is the detail line's
     length, and DOWN_FOR the invented silence. */
  const HEADLINE_MAX = 16, DETAIL_MAX = 60, DOWN_FOR = 'no answer for 6 min';
  const wordOf = kind => ({ pi: 'SILENT', camera: 'DARK' }[kind] || 'DOWN');
  const nameMax = kind => HEADLINE_MAX - wordOf(kind).length - 1;
  const chars = s => Array.from(s);
  const clip = (s, n) => (chars(s).length <= n ? s : chars(s).slice(0, n - 1).join('').trimEnd() + '…');
  const kindIn = kind => (Object.prototype.hasOwnProperty.call(KINDS, kind) ? kind : null);
  const baseName = kind => (kindIn(kind) ? KINDS[kind].name : OTHER_NAME);
  /* A name as typed, fit to show: control characters made spaces, runs of white space one space,
     and no longer than its kind leaves room for. */
  const cleanName = (text, kind) => chars(String(text).replace(/[\u0000-\u001f\u007f-\u009f\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, ' ').split(/\s+/).filter(Boolean).join(' ')).slice(0, nameMax(kindIn(kind))).join('').trim();
  /* The name a new device of a kind is given beside those already in the list: the kind's own,
     or with a number after it where that is taken (Cam, Cam 2), ignoring case. */
  function freshName(list, kind) {
    const k = kindIn(kind), base = baseName(kind), taken = new Set(list.filter(e => e && typeof e.name === 'string').map(e => e.name.toLowerCase()));
    for (let n = 1; ; n++) { const name = n === 1 ? base : cleanName(base + ' ' + n, k); if (!taken.has(name.toLowerCase()) || n > 99) return name; }
  }
  /* Whether a device of a kind would be drawn after those of the list, by the page's own rule of
     places (KW.state.arrange): one Pi, three cameras high, three other devices on the ground. */
  const fits = (list, kind) => ST.arrange(list.concat([{ kind }])).at[list.length] !== null;
  /* The set read from its stored text, { v: 1, list: [{ kind, name, state }] }, or null when the
     text is not that. A kind the panel does not offer, a name that is not a string or a device with
     no place left is dropped, and an empty name is given its kind's. A list that drops to nothing is
     null too, so that the default stands; one stored empty is a set the visitor emptied. */
  function readSet(text) {
    let j; try { j = JSON.parse(text); } catch (e) { return null; }
    if (!j || typeof j !== 'object' || j.v !== 1 || !Array.isArray(j.list)) return null;
    const devSet = [];
    for (const e of j.list) {
      if (!e || typeof e !== 'object' || !Object.prototype.hasOwnProperty.call(KINDS, e.kind) || typeof e.name !== 'string' || !fits(devSet, e.kind)) continue;
      devSet.push({ kind: e.kind, name: cleanName(e.name, e.kind) || freshName(devSet, e.kind), state: e.state === 'down' ? 'down' : 'up' });
    }
    return devSet.length || !j.list.length ? devSet : null;
  }
  const defaultSet = () => DEFAULT_SET.map(d => ({ kind: d.kind, name: d.name, state: 'up' }));
  /* The set this browser keeps, or the default where it keeps none or storage is refused. */
  function loadSet(storage) {
    let text = null; try { text = storage().getItem(SET_KEY); } catch (e) { /* refused: the default */ }
    return (text != null && readSet(text)) || defaultSet();
  }
  /* Keeps the set, or with null forgets it, so that the default stands. Refused storage keeps it
     for this page alone. */
  function keepSet(storage, devSet) {
    try {
      if (devSet) storage().setItem(SET_KEY, JSON.stringify({ v: 1, list: devSet.map(d => ({ kind: d.kind, name: d.name, state: d.state })) }));
      else storage().removeItem(SET_KEY);
    } catch (e) { /* refused: the set lasts until the page is opened again */ }
  }
  /* The set as the contract's list (docs/state.md), every device alerting. With allUp every device
     is up, as the demo loop draws them. With piSilent the first Pi is the collector's own Pi, down
     and marked silent, which raises pi_silent rather than device_down; with no Pi in the set one
     is put first, taking the pie's place, which no other kind takes, so nothing else moves. */
  function listOf(devSet, o = {}) {
    const list = devSet.map(d => ({ name: d.name, kind: d.kind, state: !o.allUp && d.state === 'down' ? 'down' : 'up', alert: true }));
    if (o.piSilent) {
      const i = list.findIndex(e => e.kind === 'pi');
      if (i >= 0) list[i] = Object.assign({}, list[i], { state: 'down', silent: true });
      else list.unshift({ name: KINDS.pi.name, kind: 'pi', state: 'down', alert: true, silent: true });
    }
    return list;
  }
  /* A list of the address's dv= hook or the demo loop, with a name for each device by its kind. */
  function named(list) {
    const out = [];
    for (const e of list) out.push(e && typeof e === 'object' && typeof e.name !== 'string' ? Object.assign({ name: freshName(out, e.kind) }, e) : e);
    return out;
  }
  /* The positions of the devices that raise device_down: down and alerting, the silent Pi aside. */
  const downOf = list => list.map((e, i) => (e && typeof e === 'object' && e.state === 'down' && e.alert === true && !e.silent ? i : -1)).filter(i => i >= 0);
  /* device_down's words for a list, as the collector writes them (_device_words in
     collector/conditions.py): one device's name and its kind's word, the name repeated in the
     detail when the headline had to cut it; several, their number and their names while they fit
     the detail, with +N for the rest. null when nothing in the list is down. */
  function downWords(list) {
    const down = downOf(list).map(i => list[i]), names = down.map(e => e.name);
    if (!down.length) return null;
    if (down.length > 1) {
      for (let n = names.length; n > 0; n--) {
        const line = names.slice(0, n).join(', ') + (n < names.length ? ' +' + (names.length - n) : '');
        if (chars(line).length <= DETAIL_MAX) return { hl: down.length + ' DOWN', sub: line };
      }
      return { hl: down.length + ' DOWN', sub: clip(names[0], DETAIL_MAX) };
    }
    const word = wordOf(down[0].kind), room = HEADLINE_MAX - word.length - 1, name = down[0].name, cut = chars(name).length > room;
    return { hl: clip(name.toUpperCase(), room) + ' ' + word, sub: cut ? name + ' · ' + DOWN_FOR : DOWN_FOR };
  }
  /* What the panel says is full, or '' while every class has room. */
  function fullNote(devSet) {
    const full = [];
    if (!fits(devSet, 'pi')) full.push('the pie\'s place, which holds one Pi');
    if (!fits(devSet, 'camera')) full.push('the three high places for cameras');
    if (!fits(devSet, 'machine')) full.push('the three ground places for every other kind');
    if (full.length === 3) return 'Every place is full: one Pi, three cameras and three other devices are all a scene can show.';
    return full.length ? 'Full: ' + full.join(' and ') + '.' : '';
  }
  const storage = () => window.localStorage;

  let streams = streamsFor(3, 'names');
  let S = null, E = null, running = false, built = false, flyTimer = 0, demoAt = 0, demoI = -1, swatNote = null, stepDevices = null, stepSky = null, skyEl = null;
  /* The panel's set of devices, loaded when the demo starts, its group in the review bar, and what
     the group was last built from. */
  let devSet = null, devsEl = null, devsFrom = '';
  /* The review bar's rows that bar= may show alone, by its value, each with its title; the head
     over such a row, which holds the title and DONE; and whether the address keeps its bar=1 while
     the bar is hidden (putAway). */
  const ROWS = { dev: 'Your devices', sky: 'Sky and weather' };
  const rowShown = () => (Object.prototype.hasOwnProperty.call(ROWS, S.bar) ? S.bar : '');
  let headEl = null, keptBar = false;
  let ads = 4812;
  /* A count of adverts as the collector writes it, whole (text.count()) and short (short_count()):
     4,812, then 11.3k, 240k, 1.4M, 240M. A figure that rounds up to 100.0 takes the next form, so
     99,950 is 100k, never 100.0k. */
  const count = n => n.toLocaleString('en-GB');
  const tenths = (x, unit) => { const f = x.toFixed(1); return Number(f) < 100 ? f + unit : Math.max(Math.floor(x), 100) + unit; };
  const shortCount = n => (n < 1e4 ? count(n) : n < 1e6 ? tenths(n / 1e3, 'k') : tenths(n / 1e6, 'M'));
  /* The readings' hooks, and whether the Readings group is on: while it is pressed (rg=1), and
     throughout the demo loop, a household with the weather. */
  const readHooks = () => (KW.hooks && KW.hooks.readings) || {};
  const groupOn = () => !!S && (S.demo === '1' || S.rg === '1');
  const readingsOn = () => { const h = readHooks(); return groupOn() || h.temp != null || h.rain != null || h.texts != null; };
  /* The Readings group's invented spell at the sky's clock, of kind, under the sky's weather wx: see
     READ_BY_WEATHER. */
  function inventedSpell(clock, wx, kind) {
    if (FALLS[wx]) return [{ what: FALLS[wx], from: hourOf(clock), until: hourOf(clock + 2 * HOUR_MS) }];
    const from = Math.min(hourOf(clock + 2 * HOUR_MS), onDate(clock, '23:00'));
    return from > clock ? [{ what: kind, from, until: from + HOUR_MS }] : [];
  }
  /* The spells of rn=, at the sky's clock: each on the clock's date, an hour long without an end,
     and a day later where it has ended by then, so that a time without an end is the next such
     hour; in order, one that starts before the last has ended left out. */
  function hookedSpells(clock, list) {
    const at = x => {
      let from = onDate(clock, x.from), until = x.until ? onDate(clock, x.until) : from + HOUR_MS;
      if (until <= from) until += DAY_MS;
      return until <= clock ? { what: x.k, from: from + DAY_MS, until: until + DAY_MS } : { what: x.k, from, until };
    };
    const out = [];
    for (const s of list.map(at).sort((a, b) => a.from - b.from)) if (!out.length || s.from >= out[out.length - 1].until) out.push(s);
    return out;
  }
  /* The readings the demo shows at the sky's clock, or null for none, as a wall with no weather
     source and no show: { temp, rain, texts, spells }, temp the temperature in degrees Celsius or
     null, rain rain on the way as the collector's quiet line part ({ k, at }, the first wet hour
     not ended) or null, texts the household's readings and spells the spells as
     KW.state.weatherOf reads them. The address's tc=, rn= and rd= (KW.hooks.readings) turn them on
     and set what they name, rn= its part as given; the rest are the Readings group's invented ones
     while it is on, and absent otherwise. rain goes only into the quiet line's parts, as a
     collector's would: the readout under the clock is the page's own, from the spells (weatherFor,
     and main.js's readOf). */
  function readingsNow(clock) {
    const h = readHooks(), group = groupOn();
    if (!readingsOn()) return null;
    const sky = skyAsked(), wx = skyOff(sky) ? 'off' : sky.wx || 'clear', inv = READ_BY_WEATHER[wx] || READ_BY_WEATHER.off;
    const spells = h.spells ? hookedSpells(clock, h.spells) : group ? inventedSpell(clock, wx, inv[1]) : [];
    const first = spells.find(x => x.until > clock);
    return {
      temp: h.temp != null ? h.temp : group ? inv[0] : null,
      rain: h.rain || (group && first ? { k: first.what, at: hhmm(Math.max(first.from, hourOf(clock))) } : null),
      texts: h.texts || (group ? READ_TEXTS.slice() : []),
      spells
    };
  }
  /* The weather the readout words, and the sun of the day line, or null for none: with the sky
     off and no readings, a wall with no weather. Otherwise a function of the sky's clock that gives a reading as
     KW.state.weatherOf gives one, read that moment: the sky's weather and wind, or with the sky off
     and the readings on a clear, calm night, as the sky draws it; the demo's sun day under a sky;
     and the readings' temperature and spells. */
  function weatherFor() {
    const sky = skyAsked(), off = skyOff(sky);
    if (off && !readingsOn()) return null;
    const wx = off ? 'clear' : sky.wx || 'clear', wind = off ? 'calm' : sky.wn || 'calm', code = readHooks().code;
    return clock => {
      const r = readingsNow(clock);
      return { at: clock, now: wx, wind, code: code != null ? code : CODE_BY_WEATHER[wx], kmh: KMH_BY_WIND[wind], sun: off ? null : ST.sunDay(clock),
        tempC: r ? r.temp : null, rain: null, rainKnown: true, spells: r ? r.spells : [], spellsKnown: true };
    };
  }
  /* The quiet line for n adverts blocked, as the collector sends it: its parts, in the collector's
     order (all quiet, rain on the way, the readings, the backup, the containers up and the
     adverts), and the quiet_line it writes from them. r is readingsNow()'s, or none. */
  function quietFor(n, r) {
    const parts = [{ k: 'quiet' }];
    if (r && r.rain) parts.push({ k: r.rain.k, at: r.rain.at });
    if (r) for (const text of r.texts) parts.push({ k: 'reading', text });
    parts.push({ k: 'backup', at: '03:12' }, { k: 'up', n: '29' }, { k: 'ads', n: count(n), short: shortCount(n) });
    return { parts, text: KW.world.join(parts, COLLECTOR_QUIET, KW.world.QUIET_MAX) };
  }
  /* The calm screen and an event's caption, shown as live mode shows them: the quiet line as its
     parts and the collector's own text, the failed sources of the address's fl=, and the weather
     (weatherFor), from which main.js makes the lines and fits each to its box. */
  const idleLine = () => { const q = quietFor(ads, readingsNow(clockNow())); return { parts: q.parts, own: q.text, failed: KW.hooks ? KW.hooks.fl : [], weather: weatherFor(), nothing: false }; };
  const captionOf = type => { const e = EVENTS[type]; return KW.world.caption(e.type, e.parts, e.text); };
  /* The entries on, highest first, each id once: of Under strain's entries the first on. */
  const active = () => { const on = S.on.split(',').filter(Boolean), ids = new Set(); return CONDS.filter(c => on.includes(c.key) && !ids.has(c.id) && ids.add(c.id)); };
  const isOn = id => S.on.split(',').includes(id);
  const IDLE = Object.assign({}, ST.IDLE);

  function addFly(t) { if (!running) return; ads++; E.addFly(t); }
  function refreshSub() { if (!active().length) KW.ui.quietText(idleLine()); }
  function fire(type) { E.fireEvent(type, captionOf(type)); }

  function set(k, v) { S[k] = String(v); apply(); }
  /* Turns an entry on or off by its key. An entry turned on puts out the others of its id, so that
     one of Under strain's shows at a time. */
  function toggle(key) {
    const on = S.on.split(',').filter(Boolean), i = on.indexOf(key), c = CONDS.find(e => e.key === key);
    if (i >= 0) on.splice(i, 1);
    else { for (const e of CONDS) if (c && e.id === c.id && on.includes(e.key)) on.splice(on.indexOf(e.key), 1); on.push(key); }
    set('on', on.join(','));
  }
  /* Whether the panel's set is what the scene draws: not while the address's dv= hook sets the
     devices, nor while the demo loop runs. */
  const usesSet = () => !KW.hooks.dv && S.demo !== '1';
  /* Keeps device_down in step with the panel's set, as the collector raises it: up while a device
     of the set is down, and only then. */
  function settleDown() {
    if (!usesSet()) return;
    const want = downOf(listOf(devSet, { piSilent: isOn('pi_silent') })).length > 0, on = S.on.split(',').filter(Boolean), i = on.indexOf('device_down');
    if (want && i < 0) on.push('device_down'); else if (!want && i >= 0) on.splice(i, 1);
    S.on = on.join(',');
  }
  /* Sets every device of the set up, and keeps the set when that changed it. */
  function allUp() { if (devSet.some(d => d.state === 'down')) { for (const d of devSet) d.state = 'up'; keepSet(storage, devSet); } }
  /* Shows the demo's settings. inPlace leaves the Devices panel as it is, while a name is typed. */
  function apply(inPlace) {
    settleDown();
    if (!inPlace) renderSet();
    document.querySelectorAll('.rv .grp[data-key]').forEach(g => g.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(S[g.dataset.key] === b.dataset.v))));
    document.querySelectorAll('#conds button[data-id]').forEach(b => b.setAttribute('aria-pressed', String(isOn(b.dataset.id))));
    document.getElementById('demo').setAttribute('aria-pressed', String(S.demo === '1'));
    renderSky();
    document.body.classList.toggle('nobar', S.bar === '0');
    showRow();
    const act = active(), others = act.slice(1).filter(c => c.lv >= 3), list = demoList(), placed = ST.arrange(list);
    let w = act[0] || IDLE;
    if (w.id === 'streaming') w = Object.assign({}, w, { sub: detailFor(streams) }, isOn('night') ? { night: true } : {});
    // device_down names the devices that are down and alert, as the collector would, and the
    // knight looks towards the first of them
    if (w.id === 'device_down') w = Object.assign({}, w, downWords(list) || {}, { place: ST.lookPlace(downOf(list), placed.at) });
    E.input = Object.assign({ w, is: S.is, turnMs: DEMO_TURN_MS, devices: placed.devices, tv: isOn('streaming'), acting: act.map(c => c.id), helmet: S.h }, KW.ui.extras(DEMO_TURN_MS));
    const r = readingsNow(clockNow()), q = idleLine(), more = { n: others.length, crit: others.some(c => c.lv >= 4) };
    // the night alone has no headline: the calm screen in its dim colours, as on a wall; the
    // readout's rain is main.js's, from the weather of the calm lines' source, at the sky's clock
    KW.ui.show({ st: w.st, hl: ST.calmNight(w, more) ? '' : w.hl, sub: w.sub, quiet: q, more,
      id: w.id, streams: ST.streamsOf(streams), behind: isOn('streaming') && w.id !== 'streaming',
      temp: r ? r.temp : null, weather: r ? q.weather : null });
    // the helmet and the headline size go into the address only when the address or this bar set
    // them, otherwise they are the settings' (KW.hooks.fixed); the sky's and the Readings group's
    // only while they are set
    const address = Object.assign({}, S, { bar: barWritten() }), inHash = ([k, v]) => (WHEN_SET.includes(k) ? !!v : (k !== 'h' && k !== 'hs') || KW.hooks.fixed.has(k));
    history.replaceState(null, '', '#' + Object.entries(address).filter(inHash).map(([k, v]) => k + '=' + encodeURIComponent(v).replace(/%3A/g, ':')).join('&'));
  }

  /* bar=dev and bar=sky show the review bar's Devices row or its Sky row alone, under a head with
     its title and DONE, as the website's Your devices and Sky and weather buttons ask. The body's
     data-bar says which of them is open, or 1 or 0 for the whole bar or none; the page framing the
     demo watches it (site/js/site.js), so it is written only when it changes. */
  function showRow() {
    const rv = document.getElementById('rv'), row = rowShown(), rowEl = { dev: devsEl, sky: skyEl }[row];
    if (rv && headEl) {
      rv.classList.toggle('one', !!row);
      for (const c of rv.children) c.style.display = (row ? c === rowEl || c === headEl : c !== headEl) ? '' : 'none';
      headEl.children[0].textContent = ROWS[row] || '';
    }
    const now = row || (S.bar === '0' ? '0' : '1');
    if (document.body.dataset.bar !== now) document.body.dataset.bar = now;
  }
  /* Hides the review bar from its own Hide and Full screen buttons. On the website's copy a reload
     shows the bar only to an address with bar=1 (KW.hooks.review, main.js), so an address that
     asked for it keeps it while the bar is hidden. */
  function putAway() { keptBar = !!(KW.hooks.visitors && KW.hooks.review); set('bar', '0'); }
  /* bar= as the demo writes it into the address. */
  const barWritten = () => (keptBar && S.bar === '0' ? '1' : S.bar);

  /* The list of devices: that of the demo loop's step, else that of the address's dv= hook, else
     the panel's set, every device up while the demo loop runs, and with the Pi down while it is
     silent (listOf). */
  function demoList() {
    if (stepDevices && S.demo === '1') return named(stepDevices);
    if (KW.hooks.dv) return named(KW.hooks.dv);
    return listOf(devSet, { allUp: S.demo === '1', piSilent: isOn('pi_silent') });
  }

  /* ---- The Devices panel -----------------------------------------------------------------------
     One row of the review bar: each device of the set with its kind, its name, a Down button and a
     Remove button, then a button to add each kind, Reset and a line saying what is full. Every
     change stops the demo loop, keeps the set and shows it at once. Built again after each change
     but a name, which is typed in place; the focus goes back to the same control, or to the
     nearest one left, and the row stays where it was scrolled to. Anything else the demo shows,
     its loop's steps among them, leaves the row as it stands. */
  const el = (tag, props, kids) => { const e = document.createElement(tag); Object.assign(e, props || {}); for (const k of kids || []) e.appendChild(k); return e; };
  function button(text, title, fn, key) {
    const b = el('button', { type: 'button', textContent: text, title });
    b.dataset.key = key;
    b.addEventListener('click', () => { if (running) fn(); });
    return b;
  }
  /* A change to the set from the panel: stops the demo loop, keeps the set and shows it. */
  function changed(...focus) { S.demo = '0'; keepSet(storage, devSet); apply(); refocus(focus); }
  /* Gives the focus to the first of the panel's controls named that is there and enabled. */
  function refocus(keys) {
    if (!devsEl) return;
    for (const k of keys) { const t = devsEl.querySelector('[data-key="' + k + '"]'); if (t && !t.disabled) { t.focus(); return; } }
  }
  function renderSet() {
    if (!devsEl) return;
    const from = JSON.stringify([S.demo === '1', devSet]);
    if (from === devsFrom) return;
    devsFrom = from;
    const at = devsEl.scrollTop, hooked = !!KW.hooks.dv, active = document.activeElement, had = active && devsEl.contains(active) ? active.dataset.key : null;
    devsEl.textContent = '';
    devsEl.appendChild(el('span', { textContent: 'Devices' }));
    devSet.forEach((d, i) => {
      const k = KINDS[d.kind];
      const name = el('input', { type: 'text', value: d.name, maxLength: nameMax(d.kind), size: nameMax(d.kind), spellcheck: false, autocomplete: 'off', disabled: hooked });
      name.dataset.key = 'name:' + i;
      name.setAttribute('aria-label', 'Name of ' + k.label.toLowerCase() + ' ' + (i + 1));
      const down = button('Down', '', () => { d.state = d.state === 'down' ? 'up' : 'down'; changed('down:' + i); }, 'down:' + i);
      down.setAttribute('aria-pressed', String(d.state === 'down'));
      const rm = button('\u00d7', '', () => { devSet.splice(i, 1); changed('remove:' + i, 'remove:' + (i - 1), 'add:machine'); }, 'remove:' + i);
      const label = () => { down.title = 'Set ' + d.name + ' down, or up again'; rm.title = 'Remove ' + d.name; rm.setAttribute('aria-label', rm.title); };
      label();
      // a name is typed in place: the scene and the headline follow each key, and the panel is not
      // built again under the caret
      name.addEventListener('input', () => { if (!running) return; d.name = cleanName(name.value, d.kind) || KINDS[d.kind].name; label(); S.demo = '0'; keepSet(storage, devSet); apply(true); });
      name.addEventListener('change', () => { if (running && name.value !== d.name) name.value = d.name; });
      down.disabled = rm.disabled = hooked;
      devsEl.appendChild(el('div', { className: 'dev' + (d.state === 'down' ? ' down' : '') }, [el('i', { textContent: k.label, title: k.what }), name, down, rm]));
    });
    devsEl.appendChild(el('span', { textContent: 'Add' }));
    for (const kind of Object.keys(KINDS)) {
      const b = button(KINDS[kind].label, 'Add ' + KINDS[kind].what, () => { devSet.push({ kind, name: freshName(devSet, kind), state: 'up' }); changed('add:' + kind, 'name:' + (devSet.length - 1)); }, 'add:' + kind);
      b.disabled = hooked || !fits(devSet, kind);
      devsEl.appendChild(b);
    }
    const reset = button('Reset', 'Go back to the demo\'s own devices', () => { devSet = defaultSet(); keepSet(storage, null); S.demo = '0'; apply(); refocus(['reset']); }, 'reset');
    reset.disabled = hooked;
    devsEl.appendChild(reset);
    const note = hooked ? 'The address\'s dv= sets the devices; open the page without it to change them here.'
      : !devSet.length ? 'No devices: add one to see it in the scene.'
        : S.demo === '1' ? 'The demo loop draws every device up; a change here stops it.' : fullNote(devSet);
    devsEl.appendChild(el('em', { textContent: note }));
    devsEl.scrollTop = at;
    // a control that had the focus keeps it when the panel is built again
    if (had) refocus([had]);
  }

  /* The Sky row's buttons pressed for the sky the demo asks for, and its Readings group for the
     readings it shows: the loop's step while it runs. */
  function renderSky() {
    if (!skyEl) return;
    const k = skyAsked(), off = skyOff(k), time = off ? 'off' : k.tod ? (TIMES.find(t => t[2] && t[2] === k.tod) || [''])[0] : 'live';
    const reading = groupOn();
    for (const b of skyEl.querySelectorAll('button')) {
      const [g, v] = b.dataset.key.split(':');
      b.setAttribute('aria-pressed', String(g === 'rg' ? (v === '1') === reading : g === 'time' ? v === time : !off && v === (g === 'wx' ? k.wx || 'clear' : k.wn || 'calm')));
    }
  }
  /* A press of the Sky row: stops the demo loop, as the quiet scene's buttons do, and sets the time
     (by its name in TIMES), the weather, the wind or the Readings group. */
  function setSky(group, v) {
    if (!running) return;
    S.demo = '0';
    if (group === 'rg') { S.rg = v === '1' ? '1' : ''; apply(); return; }
    const off = skyOff(S);
    if (group === 'time') {
      if (v === 'off') { S.tod = S.wx = S.wn = ''; }
      else { S.tod = TOD_OF[v]; if (S.wx === 'off' || (v === 'live' && !S.wx)) S.wx = v === 'live' ? 'clear' : ''; }
    } else {
      if (off) { S.tod = TOD_OF.night; if (S.wx === 'off') S.wx = ''; }
      S[group] = v;
    }
    apply();
  }

  /* Device down in the conditions, while the panel's set is drawn: the condition follows the set,
     so the button sets every device up while one is down, and otherwise sets the first device
     down that the silent Pi is not. With no such device it says so. */
  function downButton() {
    if (!running) return;
    if (devSet.some(d => d.state === 'down')) { allUp(); apply(); return; }
    const silentPi = isOn('pi_silent') ? devSet.find(d => d.kind === 'pi') : null, d = devSet.find(x => x !== silentPi);
    if (d) { d.state = 'down'; keepSet(storage, devSet); apply(); return; }
    apply();
    if (devsEl) { devsEl.lastChild.textContent = 'Device down needs a device: add one first.'; devsFrom = ''; }
  }

  /* The review bar's buttons, built once. */
  function build() {
    if (built) return; built = true;
    const OPTS = KW.OPTS;
    document.querySelectorAll('.rv .grp[data-key]').forEach(g => {
      const k = g.dataset.key;
      for (const [v, label] of Object.entries(OPTS[k])) {
        const b = document.createElement('button'); b.textContent = label; b.dataset.v = v;
        b.addEventListener('click', () => { if (k === 'is') { S.demo = '0'; E.restartTurns(performance.now()); } else KW.hooks.fixed.add(k); set(k, v); }); g.appendChild(b);
      }
    });
    const condsEl = document.getElementById('conds');
    for (const c of CONDS) { const b = document.createElement('button'); b.textContent = c.name; b.dataset.id = c.key; b.addEventListener('click', () => { S.demo = '0'; if (c.id === 'device_down' && usesSet()) downButton(); else toggle(c.key); }); condsEl.appendChild(b); }
    { const b = document.createElement('button'); b.textContent = 'Clear'; b.addEventListener('click', () => { S.demo = '0'; if (running && usesSet()) allUp(); set('on', ''); }); condsEl.appendChild(b); }
    // the Sky row and the Devices panel, rows of their own before the reviewer's notes
    skyEl = el('div', { className: 'grp sky', id: 'sky' });
    skyEl.setAttribute('role', 'group'); skyEl.setAttribute('aria-label', 'Sky');
    for (const [group, label, list] of [['time', 'Time', TIMES.map(t => [t[0], t[1]])], ['wx', 'Weather', Object.entries(WEATHERS)], ['wn', 'Wind', Object.entries(WINDS)],
      ['rg', 'Readings', [['0', 'Off'], ['1', 'On']]]]) {
      const part = skyEl.appendChild(el('div', { className: 'part' }, [el('span', { textContent: label })]));
      part.setAttribute('role', 'group'); part.setAttribute('aria-label', label);
      for (const [v, name] of list) {
        const b = el('button', { type: 'button', textContent: name });
        b.dataset.key = group + ':' + v;
        b.addEventListener('click', () => setSky(group, v));
        part.appendChild(b);
      }
    }
    document.getElementById('rv').insertBefore(skyEl, document.getElementById('rv').querySelector('details'));
    devsEl = el('div', { className: 'grp devs', id: 'devs' });
    devsEl.setAttribute('role', 'group'); devsEl.setAttribute('aria-label', 'Devices');
    const rv = document.getElementById('rv'); rv.insertBefore(devsEl, rv.querySelector('details'));
    // the head of a row shown alone, outside the rows, so that a row built again leaves DONE alone
    const done = el('button', { type: 'button', textContent: 'DONE', title: 'Close these controls' });
    done.addEventListener('click', () => { if (running && rowShown()) set('bar', '0'); });
    headEl = el('div', { className: 'rowhead', id: 'rowhead' }, [el('b'), done]);
    rv.insertBefore(headEl, rv.children[0]);
    const evsEl = document.getElementById('evs');
    const evButton = (label, fn) => { const b = document.createElement('button'); b.textContent = label; b.addEventListener('click', fn); evsEl.appendChild(b); };
    evButton('Ad blocked', () => { addFly(performance.now()); refreshSub(); });
    evButton('Five ads', () => { for (let i = 0; i < 5; i++) addFly(performance.now() + i * 40); refreshSub(); });
    evButton('Swat now', () => E.startSwat(performance.now()));
    for (const [k, e] of Object.entries(EVENTS)) evButton(e.name, () => fire(k));
    swatNote = document.createElement('em'); evsEl.appendChild(swatNote);
    document.getElementById('demo').addEventListener('click', () => { demoAt = 0; demoI = -1; set('demo', S.demo === '1' ? '0' : '1'); });
    document.getElementById('hide').addEventListener('click', e => { e.stopPropagation(); putAway(); });
    document.getElementById('full').addEventListener('click', e => {
      e.stopPropagation(); putAway();
      if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(() => {});
      if (navigator.wakeLock) navigator.wakeLock.request('screen').catch(() => {});
    });
    // a tap brings back the bar once hidden, but not to a visitor of the website (KW.hooks.review)
    document.getElementById('surface').addEventListener('click', () => { if (running && S.bar === '0' && KW.hooks.review) set('bar', '1'); });
    /* bar= is also read on a change of the hash, so that the page framing the demo can show the
       bar, one of its rows alone (bar=dev, bar=sky) or neither without a reload. The demo's own
       rewriting of the hash (history.replaceState) is no such change, and neither is a change of
       another key that leaves bar= as the demo wrote it. */
    if (typeof window.addEventListener === 'function') {
      window.addEventListener('hashchange', () => {
        const v = (String(window.location.hash).match(/[#&]bar=(0|1|dev|sky)(?=&|$)/) || [])[1];
        if (v === '1') KW.hooks.review = true;
        if (running && v && v !== barWritten()) { keptBar = false; set('bar', v); }
      });
    }
  }

  /* The demo loop: each step sets the conditions and the quiet scene, and may add flies, start a
     swat or play an event. */
  function tick(t) {
    if (S.demo !== '1' || t < demoAt) return;
    demoI = (demoI + 1) % DEMO.length; const d = DEMO[demoI]; demoAt = t + d.dur;
    if (d.is) S.is = d.is; stepDevices = d.dv ? ST.listFromHook(d.dv) : null;
    stepSky = d.sky ? { tod: TOD_OF[d.sky[0]] || null, wx: d.sky[1], wn: d.sky[2] || null } : null;
    set('on', d.on);
    if (d.flies) for (let i = 0; i < d.flies; i++) setTimeout(() => addFly(performance.now() - 1000), 200 + i * 250);
    if (d.swat) setTimeout(() => { if (running && S.demo === '1') E.startSwat(performance.now()); }, d.swat);
    if (d.ev) setTimeout(() => { if (running && S.demo === '1') fire(d.ev); }, 1500);
  }

  KW.demo = {
    running: () => running,
    /* Starts the demo: the bar, invented flies every few seconds, and the conditions in the address,
       where the short aliases are turned into the entries' keys. */
    start() {
      S = KW.opts; E = KW.engine; running = true;
      const hv = KW.hooks.hv, n = +hv('st');
      streams = streamsFor(n >= 1 && n <= STREAMS.length ? Math.floor(n) : STREAMS.length, SHOWS.includes(hv('sm')) ? hv('sm') : 'names');
      S.on = S.on.split(',').filter(Boolean).map(a => ALIAS[a] || a).join(',');
      if (!devSet) devSet = loadSet(storage);
      // device_down asked for by the address, with nothing of the set down: the first device that
      // the silent Pi is not shows down, for this page alone, so that the condition has a device
      if (usesSet() && isOn('device_down') && !downOf(listOf(devSet, { piSilent: isOn('pi_silent') })).length) {
        const silentPi = isOn('pi_silent') ? devSet.find(d => d.kind === 'pi') : null, d = devSet.find(x => x !== silentPi);
        if (d) d.state = 'down';
      }
      build();
      flyTimer = setInterval(() => { if (Math.random() < .6) { addFly(performance.now()); refreshSub(); } }, 5200);
      apply();
    },
    /* The address's test hooks: f=<flies>, which come at -5000 ms, or at fa=<ms>, e=<event>, sw=1
       to start a swat. The event and the swat wait 300 ms, except with time frozen by t=, when
       they start before the first frame, the event before the flies, so that a fly that comes
       with it is the cat's, as it would be live. A frozen picture must not depend on how many
       frames the browser paints before the timer fires. */
    hooks() {
      const hv = KW.hooks.hv, freeze = KW.hooks.frozen, at = hv('fa') !== undefined && Number.isFinite(+hv('fa')) ? +hv('fa') : -5000;
      const flies = () => { if (hv('f')) for (let i = 0; i < +hv('f'); i++) E.addFly(at + i); };
      const event = () => { if (running && hv('e') && EVENTS[hv('e')]) fire(hv('e')); };
      const swat = () => { if (running && hv('sw')) E.startSwat(freeze ? KW.hooks.t : performance.now()); };
      if (freeze) { event(); flies(); swat(); } else { flies(); setTimeout(() => { event(); swat(); }, 300); }
    },
    stop() { running = false; clearInterval(flyTimer); S.demo = '0'; stepDevices = null; stepSky = null; },
    /* The sky the demo asks for, { tod, wx, wn }, each a string or null, which main.js turns into
       the engine's input.sky (KW.state.skyInput): the loop's step's while it runs, else the Sky
       row's. Nothing set is no weather. */
    sky: skyAsked,
    /* The realm the demo keeps, as KW.state.realmOf gives a state file's (docs/collector.md, The
       realm), invented: a purse of 412 crowns earning 14 an hour, two items bought on the knight's
       first evenings and placed nowhere by it, two home upgrades, the great banner and the
       palisade, drawn once the pack sells them (format 1.11), and the pennant saved for; and four
       creatures met and seven trophies, of which the house has room for six. The address's rp=,
       ro=, rk=, bm= and bt= change it (main.js), the last two through bestiary() and trophies(). */
    realm() {
      return { on: true, open: false, purse: 412, earned: 1460, rate: 14, ledger: { rate: '+14/h' },
        renown: { score: 31, days: 3, fixes: 1 }, owned: ['kw.medieval/tankard', 'kw.medieval/horseshoe', 'kw.medieval/home.banner', 'kw.medieval/home.palisade'], knight: {},
        wish: { item: 'kw.medieval/pennant', price: 150 }, today: { crowns: 252, wages: 196 }, orders: [], admin: null, problem: null, bestiary: bestiaryFor(4, 7), trophies: trophiesFor(7) };
    },
    /* state.json's realm.bestiary with the first met creatures met and the first earned milestones
       earned, and its realm.trophies with the first n earned. */
    bestiary: bestiaryFor, trophies: trophiesFor,
    /* The seasons on at the page's date ms, the sky's clock (main.js), as state.json's seasons would
       list them: the demo has no collector, so it keeps the collector's rule (KW.state.seasonsOn), with
       no date of a household's own and no anniversary, which only a collector knows. With
       t= the sky's clock stands at 3 December 2026, inside Midwinter, so a frozen shot shows it unless
       the address's tod= or sn= says otherwise (tools/shots.sh gives sn=none). */
    seasons: ms => ST.seasonsOn(ms),
    /* Applies the demo's settings again, after the settings screen changed something. */
    refresh() { if (running) apply(); },
    tick,
    /* The quiet line, the events and the streams, for the tests. */
    quietFor, captionOf, EVENTS, STREAMS, streamsFor, detailFor,
    /* The Sky row's times, the loop and the readings it shows, for the tests. */
    TIMES, DEMO, READ_BY_WEATHER, READ_TEXTS, CODE_BY_WEATHER, readings: () => readingsNow(clockNow()), weather: () => { const f = weatherFor(); return f ? f(clockNow()) : null; },
    /* The devices, for the tests: the kinds and the default set, the rules the panel keeps, and
       the panel's set as it stands. */
    SET_KEY, KINDS, OTHER_NAME, DEFAULT_SET, nameMax, cleanName, freshName, fits, readSet, loadSet, listOf, named, downWords, fullNote,
    devices: () => (devSet ? devSet.map(d => Object.assign({}, d)) : null),
    note(text) { if (swatNote) swatNote.textContent = text; }
  };
})(window.KW);
