/* Knightwatcher: reading the state file (docs/state.md) and turning it into what the engine needs.
   It also decides when a deployed page reloads itself for a new version. Everything above start()
   is pure and loads under Node, for the tests in tests/web/. */
(function (KW) {
  'use strict';

  /* The text colour for each level of the contract, as a class of the display. */
  const LEVELS = { critical: 'crit', warning: 'warn', work: 'info', quiet: 'ok', sleep: 'sleep' };

  /* What the page makes of each condition id, highest first, as docs/design.md decides. lv ranks
     the knight's behaviour: 3 and above is serious and holds back the fun, 2 pins the knight to
     the scene (but streaming, which the knight patrols through). level is the level the design
     gives the id, used when a file leaves it out. A scene of null is the quiet scene of the moment:
     a device down, and a stream, whose television stands in every scene. cpu_hot is Under strain: a
     machine's CPU or memory. */
  const CONDITIONS = {
    attack:              { lv: 4, level: 'critical', scene: 'battlement' },
    wan_down:            { lv: 4, level: 'critical', scene: 'battlement' },
    container_unhealthy: { lv: 3, level: 'warning',  scene: 'house' },
    disk_full:           { lv: 3, level: 'warning',  scene: 'cellar' },
    backup_overdue:      { lv: 3, level: 'warning',  scene: 'house' },
    pi_silent:           { lv: 3, level: 'warning',  scene: 'house' },
    device_down:          { lv: 3, level: 'warning',  scene: null },
    cpu_hot:             { lv: 3, level: 'warning',  scene: 'yard' },
    ssh_session:         { lv: 2, level: 'work',     scene: 'court' },
    updating:            { lv: 2, level: 'work',     scene: 'smithy' },
    streaming:           { lv: 2, level: 'quiet',    scene: null },
    night:               { lv: 1, level: 'sleep',    scene: 'house' }
  };

  /* Ids a collector from before wrote and no longer writes, and the condition the page acts each
     as: memory_tight, Memory tight, is Under strain on memory, in cpu_hot's scene, trained and
     bloated (mem). */
  const RETIRED = { memory_tight: { id: 'cpu_hot', mem: true } };
  const knownId = id => has(CONDITIONS, id) || has(RETIRED, id);

  /* A generic check's condition: check:<name>, which the page acts as the condition its entry
     names in as (any but device_down, which needs devices to look towards), with the check's own
     words. */
  const CHECK_ID = /^check:[a-z0-9][a-z0-9-]{0,19}$/;
  const isCheck = c => CHECK_ID.test(str(c.id)) && knownId(c.as) && c.as !== 'device_down';
  /* Whether the page knows a condition of the file: one of CONDITIONS or RETIRED, or a check it
     can act. */
  const knownCondition = c => isObj(c) && (knownId(c.id) || isCheck(c));

  /* Whether Under strain's machines (docs/state.md) name one short of memory: any entry of the
     list with memory. */
  const MAX_MACHINES = 33;
  const shortOfMemory = list => Array.isArray(list) && list.slice(0, MAX_MACHINES).some(m => isObj(m) && isObj(m.memory));

  /* What each event type plays: flies, or one of the engine's events. */
  const EVENTS = { ad_blocked: 'flies', ip_banned: 'goblin', import: 'crate', backup_done: 'feast' };

  /* The most flies one event may add. The rest of a larger count would only lengthen the queue. */
  const MAX_FLIES = 100;

  /* The places a scene has for devices, by class: the pie's own place, three high places
     for cameras, and three on the ground for every other device. MAX_LIST is the most entries the
     page reads from the list, and MAX_KIND the longest kind. */
  const PLACES = { pie: ['pie'], high: ['h1', 'h2', 'h3'], ground: ['g1', 'g2', 'g3'] };
  const MAX_LIST = 32, MAX_KIND = 200;

  /* The knight's state with nothing to report. */
  const IDLE = { id: 'idle', lv: 0, st: 'ok', scene: null, hl: '', sub: '' };

  const isObj = v => v !== null && typeof v === 'object' && !Array.isArray(v);
  const str = v => (typeof v === 'string' ? v : '');
  const has = (o, k) => typeof k === 'string' && Object.prototype.hasOwnProperty.call(o, k);

  /* The parts the collector sends beside its finished text, which the page may build the text
     again from in a world's words (docs/state.md): an object of strings, the keys a value of
     another kind has left out, or null when there is none. MAX_PARTS is the most parts of the quiet
     line the page reads, and MAX_VALUE the longest value. */
  const MAX_PARTS = 16, MAX_VALUE = 200;
  function values(o) {
    if (!isObj(o)) return null;
    const v = {};
    for (const k of Object.keys(o)) if (typeof o[k] === 'string' && o[k].length <= MAX_VALUE) v[k] = o[k];
    return v;
  }
  /* The quiet line's parts, [{ k, ...values }], or null when the file has none, or any one of them
     cannot be read: then the page shows quiet_line as it is. */
  function quietParts(list) {
    if (!Array.isArray(list) || !list.length || list.length > MAX_PARTS) return null;
    const out = list.map(values);
    return out.every(p => p && typeof p.k === 'string' && p.k) ? out : null;
  }

  /* ---- The streams ---------------------------------------------------------------------------
     While streaming is the condition shown, the detail line takes each stream in turn, STREAM_MS
     each, from facts.streams.sessions; while a higher condition hides it, a badge says how many
     streams play. The collector decides what a session may hold (its setting show), and the
     page shows what it is given. The words are the collector's, built here by streamWords. */
  const STREAM_MS = 8000, MAX_SESSIONS = 32, NAME_MAX = 16, DETAIL_MAX = 60, SEP = ' · ', ELLIPSIS = '…';
  /* The characters of a text, counted by code point, as the collector counts them. */
  const chars = t => Array.from(t);
  const single = t => String(t).trim().split(/\s+/).join(' ');
  /* The collector's text.clip(): runs of white space made single, cut to at most limit characters
     with an ellipsis when cut. */
  function clip(t, limit) {
    const c = chars(single(t));
    return c.length <= limit ? c.join('') : c.slice(0, limit - 1).join('').trimEnd() + ELLIPSIS;
  }
  /* The streams section as the page reads it: n the count, or null when the file gives none, and
     sessions [{ who, title }] in the collector's order, each with at least one of the two, or null
     when there are none. Each value is a string, '' when the session has none. */
  function streamsOf(sec) {
    if (!isObj(sec)) return null;
    const n = Number.isInteger(sec.count) && sec.count >= 0 ? sec.count : null;
    const list = (Array.isArray(sec.sessions) ? sec.sessions.slice(0, MAX_SESSIONS) : []).map(values)
      .filter(Boolean).map(v => ({ who: single(v.who || ''), title: single(v.title || '') })).filter(v => v.who || v.title);
    return { n, sessions: list.length ? list : null };
  }
  /* One stream in words, the i-th of n: "Robin · The Gull Ledger S02E04 · 1 of 3", with no "1 of 1"
     for a single stream; the collector's streams.line(). The name, cut at NAME_MAX, and the count
     stay whole and the title gives way, cut with an ellipsis to fit DETAIL_MAX. */
  function streamLine(s, i, n) {
    const who = clip(s.who, NAME_MAX), tail = n > 1 ? i + ' of ' + n : '', fixed = [who, tail].filter(Boolean);
    const room = fixed.length ? DETAIL_MAX - chars(fixed.concat('').join(SEP)).length : DETAIL_MAX;
    const title = s.title && room > 1 ? clip(s.title, room) : '';
    return clip([who, title, tail].filter(Boolean).join(SEP), DETAIL_MAX);
  }
  /* The words the page shows for the streams (streamsOf's shape, or null) at the time nowMs:
     line, the detail line, which takes the sessions in turn by the clock alone, STREAM_MS each, so
     that every display shows the same stream at the same moment, or null when there are no
     sessions and the page shows the collector's detail; and badge, "3 STREAMING", or "STREAMING"
     when the count is unknown or none. This is the one place the page words the streams. */
  function streamWords(streams, nowMs) {
    const list = streams && streams.sessions, n = streams ? streams.n : null;
    let line = null;
    if (list && list.length) {
      const i = ((Math.floor(nowMs / STREAM_MS) % list.length) + list.length) % list.length;
      line = streamLine(list[i], i + 1, list.length);
    }
    return { line, badge: (n ? n + ' ' : '') + 'STREAMING' };
  }

  /* ---- The weather ---------------------------------------------------------------------------
     facts.weather (docs/state.md) gives the weather now, the wind and the sun times. The collector
     says what is true; the page decides how the sky looks, in KW.sky, from what skyOf and skyInput
     make of it. SKY_STATES and SKY_WINDS are the values the page knows, KW.sky's own lists. A
     reading whose time is more than WEATHER_STALE_MS from the page's clock, either way, is drawn
     clear and calm: eight missed reads. */
  const SKY_STATES = ['clear', 'cloud', 'overcast', 'fog', 'drizzle', 'rain', 'heavy_rain', 'sleet', 'snow', 'thunder'];
  const SKY_WINDS = ['calm', 'breezy', 'strong'];
  const WEATHER_STALE_MS = 2 * 60 * 60 * 1000, MAX_SUN_DAYS = 9;
  const UTC_TIME = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/;
  /* A UTC timestamp as ms, or NaN when it is not one: "2026-12-03T14:00:00Z", a real date. With
     minute, the seconds must be 00, as the sun times always are. */
  function utcMs(v, minute) {
    if (typeof v !== 'string' || !UTC_TIME.test(v) || (minute && !v.endsWith(':00Z'))) return NaN;
    const ms = Date.parse(v);
    return Number.isFinite(ms) && new Date(ms).toISOString().slice(0, 19) + 'Z' === v ? ms : NaN;
  }
  /* The sun times as [[rise, set], ...] in ms, null for a day the sun does not rise or set, or null
     when the list breaks the contract's rules: 1 to 9 days, each with rise and set, and every time
     given later than the one before it. */
  function sunOf(list) {
    if (!Array.isArray(list) || list.length < 1 || list.length > MAX_SUN_DAYS) return null;
    const out = [];
    let last = -Infinity;
    for (const day of list) {
      if (!isObj(day) || !has(day, 'rise') || !has(day, 'set')) return null;
      const pair = [];
      for (const v of [day.rise, day.set]) {
        if (v === null) { pair.push(null); continue; }
        const ms = utcMs(v, true);
        if (!(ms > last)) return null;
        last = ms; pair.push(ms);
      }
      out.push(pair);
    }
    return out;
  }
  const wholeIn = (v, lo, hi) => v === null || (Number.isInteger(v) && v >= lo && v <= hi);
  /* The temperature of a reading as the page reads it: a number from -100 to 100, in degrees
     Celsius, or null for any other value or none. */
  const TEMP_C_MAX = 100, RAIN_KINDS = ['rain', 'snow', 'sleet'];
  const tempOf = v => (typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= TEMP_C_MAX ? v : null);
  /* Rain on the way as the page reads it, { what, at } with at in ms, or null for none or a value
     that breaks its rule. */
  function rainOf(v) {
    if (!isObj(v) || !RAIN_KINDS.includes(v.what)) return null;
    const at = utcMs(v.at, true);
    return Number.isNaN(at) ? null : { what: v.what, at };
  }
  /* The spells of rain, snow or sleet as the page reads them, [{ what, from, until }] with the
     times in ms and until null for an end not given, or null when the list breaks its rules: at
     most SPELLS_MAX, each of a kind the page knows, its until later than its from, and each
     starting once the one before has ended. */
  const SPELLS_MAX = 4;
  function spellsOf(v) {
    if (!Array.isArray(v) || v.length > SPELLS_MAX) return null;
    const out = [];
    for (const s of v) {
      if (!isObj(s) || !RAIN_KINDS.includes(s.what) || !has(s, 'until')) return null;
      const from = utcMs(s.from, true), until = s.until === null ? null : utcMs(s.until, true);
      if (Number.isNaN(from) || Number.isNaN(until) || (until !== null && !(until > from))) return null;
      const last = out[out.length - 1];
      if (last && (last.until === null || from < last.until)) return null;
      out.push({ what: s.what, from, until });
    }
    return out;
  }
  /* facts.weather as the page reads it, or null when there is none or it breaks the contract:
     { at, now, wind, code, kmh, sun, tempC, rain, rainKnown, spells, spellsKnown }, at the
     reading's time in ms or null, now and
     wind a value the page knows or null (a value it does not know reads as null, and is drawn clear
     or calm), code and kmh the provider's figures for the status page, sun the sun times (sunOf),
     null when the list breaks its rules: the reading still stands, and the sky is night. tempC is
     the temperature (tempOf) and rain rain on the way (rainOf), each null when the reading has none
     or breaks its rule, and both null for a reading of a collector from before them, which has the
     six keys alone: neither ever refuses the section. rainKnown says whether the section has a rain
     at all, so that the status page says nothing of rain for such a collector. spells are the
     spells (spellsOf), null for a collector from before them, which spellsKnown says, and for a
     list that breaks its rules, which is set aside alone as rain is. A key the page does not know
     is ignored, as in every section. */
  function weatherOf(sec) {
    if (!isObj(sec) || !['at', 'now', 'wind', 'code', 'wind_kmh', 'sun'].every(k => has(sec, k))) return null;
    const at = sec.at === null ? null : utcMs(sec.at, false);
    if (Number.isNaN(at) || !wholeIn(sec.code, 0, 99) || !wholeIn(sec.wind_kmh, 0, 500)) return null;
    if ((sec.now !== null && typeof sec.now !== 'string') || (sec.wind !== null && typeof sec.wind !== 'string')) return null;
    // at, wind, code and wind_kmh are all null or all set, and now is null whenever at is
    const set = [sec.at, sec.wind, sec.code, sec.wind_kmh].filter(v => v !== null).length;
    if ((set !== 0 && set !== 4) || (at === null && sec.now !== null)) return null;
    return { at, now: SKY_STATES.includes(sec.now) ? sec.now : null, wind: SKY_WINDS.includes(sec.wind) ? sec.wind : null,
      code: sec.code, kmh: sec.wind_kmh, sun: sunOf(sec.sun),
      tempC: at === null ? null : tempOf(sec.temp_c), rain: at === null ? null : rainOf(sec.rain), rainKnown: has(sec, 'rain'),
      spells: at === null ? null : spellsOf(sec.spells), spellsKnown: has(sec, 'spells') };
  }
  /* The temperature now of a view (map's, or null) at the page's clock nowMs: the reading's tempC
     while it is fresh, within WEATHER_STALE_MS of nowMs either way, and null otherwise. */
  function tempNow(view, nowMs) {
    const wx = isObj(view) && isObj(view.weather) ? view.weather : null;
    if (!wx || wx.at === null || Math.abs(nowMs - wx.at) > WEATHER_STALE_MS) return null;
    return wx.tempC;
  }
  /* A temperature in degrees Celsius in the words of the readout: the whole number nearest it in
     unit ('fahrenheit', or Celsius for any other), a half away from zero, and a degree sign with no
     letter, 7° or -4°; never -0°. */
  function temperature(c, unit) {
    const v = unit === 'fahrenheit' ? c * 9 / 5 + 32 : c;
    return ((v < 0 ? -Math.round(-v) : Math.round(v)) || 0) + '\u00b0';
  }
  /* The readout under the clock, or '' for none: { st, headline, temp, rain }, st the level the
     surface shows, headline whether a headline is up, temp the temperature in degrees Celsius or
     null, rain the readout's rain, snow or sleet in the weather line's words (calmParts' rain,
     RAIN 21:00 or DRIZZLE UNTIL 00:00) or ''. None at a warning or a critical level (warn, crit).
     With no headline, the calm lines show, and with them the weather: the readout is the
     temperature alone. With a headline it is the temperature and the rain, either alone when the
     other is missing, joined by " · ". unit is the temperature's. */
  const READ_LEVELS = ['ok', 'info', 'sleep'];
  function readout(o, unit) {
    if (!isObj(o) || !READ_LEVELS.includes(o.st)) return '';
    const t = typeof o.temp === 'number' && Number.isFinite(o.temp) ? temperature(o.temp, unit) : '';
    if (!o.headline) return t;
    return [t, typeof o.rain === 'string' ? o.rain.trim() : ''].filter(Boolean).join(' \u00b7 ');
  }
  /* What the sky draws from a view (map's, or null) at the page's clock nowMs: { off, sun, now,
     wind, at, stale, fresh }. off with no weather at all, the sky then night, clear and calm; sun
     the sun times or null; now and wind those of a fresh reading, clear and calm for one that is
     stale (at null, or more than WEATHER_STALE_MS from nowMs either way) or a value the page does not
     know; at the reading's time in ms or null; stale whether a reading's time is too far from nowMs;
     fresh whether now is a reading's own, fresh and known. Only a change between two fresh readings
     is weather changing: the sky fades into it and starts the drying and the rainbow (sky.js). */
  function skyOf(view, nowMs) {
    const wx = isObj(view) && isObj(view.weather) ? view.weather : null;
    if (!wx) return { off: true, sun: null, now: 'clear', wind: 'calm', at: null, stale: false, fresh: false };
    const stale = wx.at !== null && Math.abs(nowMs - wx.at) > WEATHER_STALE_MS, fresh = wx.at !== null && !stale;
    return { off: false, sun: wx.sun, now: fresh && wx.now ? wx.now : 'clear', wind: fresh && wx.wind ? wx.wind : 'calm', at: wx.at, stale, fresh: fresh && !!wx.now };
  }

  /* ---- The calm screen ----------------------------------------------------------------------
     While nothing is wrong the wall shows two lines beside the clock: the weather (what falls or
     shines now, until when, the next rain, snow or sleet of the day and a strong wind) and the day
     (the date, the next sunrise or sunset, and the household's readings). calmParts() works out
     what each line holds as parts, { k, ...values }, every time and date written here in the
     display's own zone and clock; KW.world words the parts and fits each line (docs/display.md).
     Nothing here is a word of a world's.

     NOW_OF names the weather now for each WMO code Open-Meteo gives, as the line words it: a code
     it lacks has no name, and 0 and 1 are sunny by day and clear otherwise. WET_OF is what falls
     for each code that is wet, as the collector's spells name it (collector/sources/weather.py), so
     that the end of a spell of the same kind can be given; DRY lists the codes with nothing
     falling, under which a spell over now is rain likely. */
  const NOW_OF = { 2: 'partly_cloudy', 3: 'cloudy', 45: 'fog', 48: 'freezing_fog', 51: 'drizzle', 53: 'drizzle', 55: 'drizzle',
    56: 'freezing_drizzle', 57: 'freezing_drizzle', 61: 'light_rain', 63: 'rain', 65: 'heavy_rain', 66: 'freezing_rain', 67: 'freezing_rain',
    71: 'light_snow', 73: 'snow', 75: 'heavy_snow', 77: 'light_snow', 80: 'showers', 81: 'showers', 82: 'heavy_showers', 85: 'snow_showers',
    86: 'heavy_snow', 95: 'thunderstorm', 96: 'thunder_hail', 99: 'thunder_hail' };
  const WET_OF = {};
  for (const c of [51, 53, 55, 61, 63, 65, 80, 81, 82, 95, 96, 99]) WET_OF[c] = 'rain';
  for (const c of [56, 57, 66, 67]) WET_OF[c] = 'sleet';
  for (const c of [71, 73, 75, 77, 85, 86]) WET_OF[c] = 'snow';
  const DRY = [0, 1, 2, 3, 45, 48];
  /* The wind worth a word, in whole km/h: windy from where the sky's strong begins, a gale from
     Beaufort 8. */
  const WINDY_KMH = 39, GALE_KMH = 62;
  const DAY_MS = 24 * 60 * 60 * 1000;
  const DAYS3 = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'], MONTHS3 = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
  /* A moment as the display's clock writes it, in its own zone: 16:00, or 4:00 PM with twelve. */
  function clockAt(ms, twelve) {
    const d = new Date(ms), h = d.getHours(), m = String(d.getMinutes()).padStart(2, '0');
    return twelve ? (h % 12 || 12) + ':' + m + (h < 12 ? ' AM' : ' PM') : String(h).padStart(2, '0') + ':' + m;
  }
  /* The next local midnight after ms. */
  function midnightAfter(ms) { const d = new Date(ms); return new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime(); }
  /* The sun times, [[rise, set], ...] or null, as one list of { at, rise } in order. */
  const sunEvents = sun => (Array.isArray(sun) ? sun : []).flatMap(p => [[p[0], true], [p[1], false]]).filter(e => e[0] !== null).map(([at, rise]) => ({ at, rise }));
  /* Whether nowMs is by day: after a sunrise and before the sunset that follows it. With no sun
     times, or under a polar night or day, it is not. */
  function byDay(sun, nowMs) {
    const before = sunEvents(sun).filter(e => e.at <= nowMs).pop();
    return !!before && before.rise;
  }
  /* The name of the weather now for a code, or null: NOW_OF's, with 0 and 1 sunny by day. */
  const nowOf = (code, day) => (code === 0 || code === 1 ? (day ? 'sunny' : 'clear') : has(NOW_OF, String(code)) ? NOW_OF[code] : null);
  /* What the calm lines hold for q at the page's clock nowMs, with twelve the 12-hour clock:
     { weather, day }, each a list of parts in the order shown. q is the quiet line's source as
     main.js keeps it: weather, the reading as weatherOf gives it or null, and parts, the
     collector's quiet_parts or null, from which the readings come. Returns { weather, day, rain }.
     The weather line is there while the reading is fresh, within WEATHER_STALE_MS of nowMs either
     way: the weather now, { k: 'now_<name>' }, with until, the end of the spell of its own kind
     over now when one is given within a day; or, with nothing falling and a spell over now,
     { k: '<kind>_likely' } after it; then, while no spell is over now, the first spell that starts
     after nowMs and before the page's midnight, { k: <kind>, at } (from rain on the way where the
     collector gives no spells, while its start is after nowMs); then { k: 'windy' } or
     { k: 'gale' }. A code the page has no name for gives no first part. So the line names when
     rain, snow or sleet starts until it has started, and from then only when it ends, never both:
     a start that has passed is never shown, and a later spell waits until the one over now is over.
     rain is what the readout under the clock says of this (main.js), the same as the weather line
     at the same moment but short, or null: while the weather now has until, the spell's own kind
     with it, { k: 'now_<kind>', until } (RAIN UNTIL 00:00 where the line has DRIZZLE UNTIL 00:00);
     otherwise rain likely, or the next spell, the line's own parts. With something falling and a
     spell over now whose end is not given within a day, or which is of another kind, it is null:
     there is no time to give.
     The day line is always there: the date, { k: 'date', day, date, month }; the first sunrise or
     sunset after nowMs and within a day, { k: 'sunrise' or 'sunset', at }, from the sun times of
     any reading, fresh or not; and the readings, { k: 'reading', text }. */
  function calmParts(q, nowMs, twelve) {
    const wx = isObj(q) && isObj(q.weather) ? q.weather : null, at = ms => clockAt(ms, twelve), weather = [];
    let rain = null;
    if (wx && wx.at !== null && Math.abs(nowMs - wx.at) <= WEATHER_STALE_MS) {
      const name = nowOf(wx.code, byDay(wx.sun, nowMs)), wet = has(WET_OF, String(wx.code)) ? WET_OF[wx.code] : null, spells = Array.isArray(wx.spells) ? wx.spells : null;
      const over = spells ? spells.find(s => s.from <= nowMs && (s.until === null || nowMs < s.until)) : null;
      if (name) {
        const p = { k: 'now_' + name };
        if (wet && over && over.what === wet && over.until !== null && over.until - nowMs <= DAY_MS) { p.until = at(over.until); rain = { k: 'now_' + wet, until: p.until }; }
        weather.push(p);
        if (DRY.includes(wx.code) && over) weather.push(rain = { k: over.what + '_likely' });
      }
      const end = midnightAfter(nowMs), later = x => x && x.from > nowMs && x.from < end;
      const next = over ? null : spells ? spells.find(later) : wx.rain && later({ from: wx.rain.at }) ? { what: wx.rain.what, from: wx.rain.at } : null;
      if (next) weather.push(rain = { k: next.what, at: at(next.from) });
      if (wx.kmh >= GALE_KMH) weather.push({ k: 'gale' }); else if (wx.kmh >= WINDY_KMH) weather.push({ k: 'windy' });
    }
    const d = new Date(nowMs), day = [{ k: 'date', day: DAYS3[d.getDay()], date: String(d.getDate()), month: MONTHS3[d.getMonth()] }];
    const sun = wx ? sunEvents(wx.sun).find(e => e.at > nowMs && e.at - nowMs <= DAY_MS) : null;
    if (sun) day.push({ k: sun.rise ? 'sunrise' : 'sunset', at: at(sun.at) });
    for (const p of isObj(q) && Array.isArray(q.parts) ? q.parts : []) if (isObj(p) && p.k === 'reading' && typeof p.text === 'string') day.push({ k: 'reading', text: p.text });
    return { weather, day, rain };
  }
  /* Whether the condition shown, w (map's, or the demo's), with the badge more ({ n }) leaves the
     calm screen up: the night, by the file's own id, with no badge. A check that borrows the night
     keeps its headline, as its news is the household's, and so does a night put above a warning,
     whose badge would otherwise hide it. */
  const calmNight = (w, more) => isObj(w) && (w.file || w.id) === 'night' && !(isObj(more) && more.n);
  /* Whether the view v watches nothing: its sources hold no entry but the weather. */
  const nothingWatched = v => isObj(v) && Array.isArray(v.sources) && v.sources.every(s => s.name === 'weather');

  /* The sky's hooks in the address (docs/display.md): tod= the sky's clock, wx= the weather now,
     wn= the wind and wxa= the weather before it, <state>:<minutes>. get(key) gives a hook's value,
     decoded, or undefined without it. Returns { tod, wx, wn, ago }: tod the text, checked by todOf;
     wx 'off' or a state; wn a wind; ago { from, min }; each null without the hook or with a value
     the page does not know, which say(line) reports. */
  const TOD = /^(?:(\d{4})-(\d\d)-(\d\d)T)?(\d\d):(\d\d)(?::(\d\d))?$/;
  const AGO = /^([a-z_]+):(\d+(?:\.\d+)?)$/;
  function skyHooks(get, say) {
    const out = { tod: null, wx: null, wn: null, ago: null };
    const no = (k, v, why) => say('knightwatcher: sky: ' + k + '= "' + String(v).slice(0, 40) + '" in the address is ignored: ' + why);
    const tod = get('tod'), wx = get('wx'), wn = get('wn'), wxa = get('wxa');
    if (tod !== undefined) { if (todOf(tod, 0) !== null) out.tod = tod; else no('tod', tod, 'not HH:MM, HH:MM:SS or YYYY-MM-DDTHH:MM[:SS]'); }
    if (wx !== undefined) { if (wx === 'off' || SKY_STATES.includes(wx)) out.wx = wx; else no('wx', wx, 'not off or a weather the page knows'); }
    if (wn !== undefined) { if (SKY_WINDS.includes(wn)) out.wn = wn; else no('wn', wn, 'not a wind the page knows'); }
    if (wxa !== undefined) {
      const m = AGO.exec(wxa);
      if (m && SKY_STATES.includes(m[1]) && Number.isFinite(+m[2])) out.ago = { from: m[1], min: +m[2] };
      else no('wxa', wxa, 'not <weather>:<minutes>');
    }
    return out;
  }
  /* The readings' hooks in the address, for the demo (docs/display.md): tc= the temperature now in
     degrees Celsius, a number from -60 to 60, decimals allowed; rn= rain on the way,
     <rain|snow|sleet>:<HH:MM> or <rain|snow|sleet>:<HH:MM>-<HH:MM>, a spell with its end, up to
     four separated by commas; rd= up to two readings as the collector writes them, separated by
     commas, each 1 to 20 characters; rg= the review bar's Readings group, 1 on or 0 off; and wc=
     the weather's WMO code, 0 to 99, for the calm screen's word. get and say as skyHooks's. Returns
     { temp, rain, spells, texts, rg, code }: temp a number, rain { k, at } as the quiet line's
     part, of rn='s first spell, spells rn='s spells, each { k, from, until } with the times as
     given and until null without an end, texts a list of one or two, rg true or false, code a
     whole number, each null without the hook or with a value the page cannot read, which say(line)
     reports. */
  const RN = /^(rain|snow|sleet):([01]\d|2[0-3]):([0-5]\d)(?:-([01]\d|2[0-3]):([0-5]\d))?$/, TC_MAX = 60, READ_MAX = 20, READINGS_MAX = 2;
  function readingsHooks(get, say) {
    const out = { temp: null, rain: null, spells: null, texts: null, rg: null, code: null };
    const no = (k, v, why) => say('knightwatcher: readings: ' + k + '= "' + String(v).slice(0, 40) + '" in the address is ignored: ' + why);
    const tc = get('tc'), rn = get('rn'), rd = get('rd'), rg = get('rg'), wc = get('wc');
    if (tc !== undefined) {
      const n = String(tc).trim() === '' ? NaN : Number(tc);
      if (Number.isFinite(n) && Math.abs(n) <= TC_MAX) out.temp = n; else no('tc', tc, 'not a temperature from -60 to 60');
    }
    if (rn !== undefined) {
      const ms = String(rn).split(',').map(t => RN.exec(t));
      if (ms.length <= SPELLS_MAX && ms.every(Boolean)) {
        out.spells = ms.map(m => ({ k: m[1], from: m[2] + ':' + m[3], until: m[4] === undefined ? null : m[4] + ':' + m[5] }));
        out.rain = { k: out.spells[0].k, at: out.spells[0].from };
      } else no('rn', rn, 'not up to four of <rain|snow|sleet>:<HH:MM>, each with -<HH:MM> or without');
    }
    if (wc !== undefined) { if (/^\d{1,2}$/.test(String(wc))) out.code = Number(wc); else no('wc', wc, 'not a weather code from 0 to 99'); }
    if (rd !== undefined) {
      const list = String(rd).split(',').map(t => t.trim().split(/\s+/).join(' '));
      if (list.length <= READINGS_MAX && list.every(t => t && chars(t).length <= READ_MAX)) out.texts = list;
      else no('rd', rd, 'not one or two readings of 1 to 20 characters');
    }
    if (rg !== undefined) { if (rg === '1' || rg === '0') out.rg = rg === '1'; else no('rg', rg, 'not 1 or 0'); }
    return out;
  }
  /* A tod= text as ms, the display's local time, or null when it is not one: HH:MM or HH:MM:SS on
     the local date of dayMs, or YYYY-MM-DDTHH:MM[:SS] on its own date. */
  function todOf(text, dayMs) {
    const m = TOD.exec(String(text));
    if (!m) return null;
    const h = +m[4], mi = +m[5], s = m[6] === undefined ? 0 : +m[6];
    if (h > 23 || mi > 59 || s > 59) return null;
    const day = new Date(dayMs), dated = m[1] !== undefined;
    const y = dated ? +m[1] : day.getFullYear(), mo = dated ? +m[2] - 1 : day.getMonth(), d = dated ? +m[3] : day.getDate();
    const t = new Date(2000, 0, 1, h, mi, s, 0);
    t.setFullYear(y, mo, d);
    if (dated && (y < 1970 || t.getFullYear() !== y || t.getMonth() !== mo || t.getDate() !== d)) return null;
    return t.getTime();
  }

  /* The demo's sun day (docs/display.md): sunrise 07:47 and sunset 15:53, local, London's on 3
     December, as [[rise, set], ...] in ms from the day before clockMs's local date to a week after
     it. The demo's sky uses it, and so does tod= on a state file with no sun times. The last day
     asked for is kept, so a frame gives the same list as the frame before. */
  const DEMO_SUN = { rise: [7, 47], set: [15, 53] };
  let sunKept = { key: '', days: null };
  function sunDay(clockMs) {
    const c = new Date(clockMs), key = c.getFullYear() + '-' + c.getMonth() + '-' + c.getDate();
    if (sunKept.key !== key) {
      const at = (i, hm) => new Date(c.getFullYear(), c.getMonth(), c.getDate() + i, hm[0], hm[1], 0, 0).getTime(), days = [];
      for (let i = -1; i <= 7; i++) days.push([at(i, DEMO_SUN.rise), at(i, DEMO_SUN.set)]);
      sunKept = { key, days };
    }
    return sunKept.days;
  }
  /* The engine's input.sky (docs/page.md) from o: base, what skyOf made of the last valid view, or
     null in the demo and before one; spec, the sky asked for, { tod, wx, wn } as skyHooks gives
     them or the demo's row sets them; clock, the sky's clock in ms; demo, whether the demo runs;
     flash, the resolved lightning setting; ago, wxa='s { from, min } or null.
     wx=off is no weather. tod= or a weather asked for draws a sky where the file has none, clear and
     calm unless asked otherwise; the sun times are the file's, or the demo's sun day in the demo and
     with tod=. wn= is calm when wx= comes without it. Nothing asked for and no weather is off. */
  function skyInput(o) {
    const base = isObj(o.base) && !o.base.off ? o.base : null, spec = isObj(o.spec) ? o.spec : {};
    const tod = spec.tod || null, wx = spec.wx || null, wn = spec.wn || null, flash = o.flash !== false;
    if (wx === 'off' || (!base && !tod && !wx)) return { off: true, sun: null, now: 'clear', wind: 'calm', clock: o.clock, flash, ago: null };
    return {
      off: false,
      sun: base && base.sun ? base.sun : o.demo || tod ? sunDay(o.clock) : null,
      // whether now is a fresh reading: the address's and the demo's always are
      fresh: wx ? true : base ? base.fresh !== false : true,
      now: wx || (base ? base.now : 'clear'),
      wind: wn || (wx || !base ? 'calm' : base.wind),
      clock: o.clock, flash, ago: isObj(o.ago) ? o.ago : null
    };
  }

  /* The engine's record of one condition: its id, lv and scene from the table above, its colour
     from the file's level (or the design's when the file has none), and the file's words. file is
     the file's own id. A check is acted as the condition it borrows: its id, lv and scene are that
     condition's, and file is check:<name>, which is what the places that read facts tied to a
     condition test, so that a check never empties the pie's dish, turns on the television or takes
     the streams' detail. A retired id is acted as the condition RETIRED names, its file id kept.
     mem is whether Under strain is short of memory, so that the knight is bloated as it trains:
     from the entry's machines, or memory_tight from a collector from before; never for a check,
     whichever it borrows. What is acted as disk_full also has fifths, 1 to 5, how far the fullest
     disk has come from the threshold to full, and 1 where the entry does not say. */
  function condition(c) {
    const check = isCheck(c), named = check ? c.as : c.id, old = has(RETIRED, named) ? RETIRED[named] : null;
    const id = old ? old.id : named, k = CONDITIONS[id], level = has(LEVELS, c.level) ? c.level : k.level;
    const mem = !check && (old ? old.mem : id === 'cpu_hot' && shortOfMemory(c.machines));
    const w = { id, file: c.id, lv: k.lv, level, st: LEVELS[level], scene: k.scene, hl: str(c.headline), sub: str(c.detail), mem };
    if (id === 'disk_full') w.fifths = Number.isInteger(c.fifths) && c.fifths >= 1 && c.fifths <= 5 ? c.fifths : 1;
    return w;
  }

  /* The class of place a kind stands in: the first Pi's pie has its own place, a camera is
     mounted high, and every other kind, one the page does not know included, stands on the
     ground. */
  const classOf = kind => (kind === 'pi' ? 'pie' : kind === 'camera' ? 'high' : 'ground');

  /* Puts the devices of a list (the contract's entries) in the scene's places. Each class
     fills in the order of the list: the first camera takes h1, the second h2, and so on, and the
     same for the ground places; only the first pi has a place. A device with no free place of its
     class is not drawn, and an entry the page cannot read takes no place. The places depend on the
     list alone, never on which devices are up. Returns
       devices  the devices drawn: { place, kind, ok, alert }, ok false only for the state 'down'
       at      for each position in the list, the place it stands in, or null */
  function arrange(list) {
    const free = { pie: PLACES.pie.slice(), high: PLACES.high.slice(), ground: PLACES.ground.slice() };
    const devices = [], at = [];
    for (const e of Array.isArray(list) ? list.slice(0, MAX_LIST) : []) {
      if (!isObj(e)) { at.push(null); continue; }
      const kind = typeof e.kind === 'string' && e.kind.length <= MAX_KIND ? e.kind : '';
      const place = free[classOf(kind)].shift() || null;
      at.push(place);
      if (place) devices.push({ place, kind, ok: e.state !== 'down', alert: e.alert === true });
    }
    return { devices, at };
  }

  /* The devices the scene draws, from the file's facts and its known conditions, as
     arrange() gives them. A file with a devices key of its own draws what its list holds, and
     none when the key is null or anything but a list of devices. Only a file with no such key at
     all (a collector from before devices) has the pie stand alone in its place, gone while
     facts.pi.up is false or pi_silent is raised, as before there were devices. */
  function placed(facts, known) {
    if ('devices' in facts) return arrange(isObj(facts.devices) ? facts.devices.list : null);
    const piUp = isObj(facts.pi) ? facts.pi.up : undefined;
    return { devices: [{ place: 'pie', kind: 'pi', ok: piUp !== false && !known.some(c => c.file === 'pi_silent'), alert: true }], at: [] };
  }

  /* The place the knight looks towards for device_down: that of the first position among those
     given that stands in a place, or null when none does. */
  function lookPlace(positions, at) {
    for (const i of Array.isArray(positions) ? positions : []) if (Number.isInteger(i) && i >= 0 && i < at.length && at[i]) return at[i];
    return null;
  }

  /* The list of devices the address's dv= hook asks for, in the contract's shape: kinds
     separated by commas, each followed by - for down or ! for down and alerting. An empty item, or
     one that is not a kind, is an entry the page cannot read. */
  function listFromHook(text) {
    let v; try { v = decodeURIComponent(String(text)); } catch (e) { v = ''; }
    return v.split(',').slice(0, MAX_LIST).map(e => {
      const m = /^(\w[\w.\/-]{0,199}?)([-!]?)$/.exec(e);
      return m ? { kind: m[1], state: m[2] ? 'down' : 'up', alert: m[2] === '!' } : null;
    });
  }

  /* Turns a parsed state file into what the page shows, at the time nowMs.
     Returns ok false with a problem ('malformed', 'schema' or 'stale') when the page must not act
     on the file, and generatedAt (ms) whenever the file says when it was written. Otherwise:
       w          the first condition with a known id, or a check the page can act, or null
                  when there is none: { id, file, lv, level, st, scene, hl, sub, mem }, id the
                  condition acted and file the file's own id, check:<name> for a check, and mem
                  whether Under strain is short of memory (see condition()). For device_down it
                  also carries place, the name of the place the knight looks towards, or null (see
                  lookPlace); for streaming with night also up, night true, and the knight acts
                  night
       more       { n, crit }: the other known conditions at warning or critical, and whether any
                  of them is critical
       acting     the id every known condition is acted as, in the file's order, which is how the
                  creatures tell one that has cleared from one that another covers (stages.js)
       active     every known condition, in the file's order, highest first, for the settings
                  screen's status page: { file, id, level, st, hl, since }, hl the file's headline
                  ('' when it has none) and since when it began in ms, or null when the file does
                  not say
       streams    the streams the file reports, { n, sessions } (see streamsOf), or null
       streamsBehind  whether streaming is up but a higher condition is shown, for its badge
       quietLine  the collector's line shown when w is null
       quietParts the parts it was written from, [{ k, ...values }], each value a string, or null
                  when the file has none or one cannot be read
       devices     the devices the scene draws, in their places (see arrange())
       tv         whether the television is on
       events     the events of a known type, oldest first: { seq, type, act, count, text, parts },
                  parts the values the caption was written from, each a string, or null
       maxSeq     the highest seq in the file, or null when it has no events
       intervalS  how often the collector says it writes the file, in seconds
       defaults   the file's defaults section as it stands, for KW.settings to check, or null when
                  it has none (a collector from before the settings)
       sources    each source the file lists, { name, ok, at, error }, for the settings screen's
                  status page: ok true only for ok === true, at the time in ms or null, error a
                  string
       analytics  whether the collector's usage counts are on, true or false, for the status page,
                  or null when the file does not say (a collector from before them, or --once
                  run by hand with an older one)
       weather    facts.weather as weatherOf reads it, or null when there is none or it breaks the
                  contract: the sky is then night, clear and calm (skyOf)
       realm      the knight's purse and shop as realmOf reads it, or null when the file has no
                  realm section (a collector from before the realm)
       seasons    the seasons on today as seasonsOf reads them, the first the one to show, or an
                  empty list (below) */
  /* The realm section of state.json (docs/collector.md, The realm): null when there is none or it
     is not an object with on; { on: false, owned, knight, trophies } while the realm is off, since
     what is owned or earned stays where it hangs, each empty when the file does not give it; { on: true, open,
     problem, admin, purse: null } while the collector keeps a realm it cannot read; and otherwise
     { on, open, purse, earned, rate, ledger: { rate }, renown: { score, days, fixes }, owned,
     knight, wish, today: { crowns, wages }, orders, admin, problem, bestiary, trophies }. bestiary is
     { since, met: [{ id, first, count }], ahead: [{ id, have, of, reach }] }, or null from a
     collector that keeps none, and trophies the milestones earned, [{ id, at }], oldest first; each
     leaves out an entry of an id the page does not know or of a wrong type. A field of the wrong type is put right
     as nothing: a rate in words that is not 1 to 6 of the font's characters is '', and the tally
     is then not drawn. The file's ledger.total is not read: the tally writes the purse in its own
     words (tallyCount). */
  const LEDGER_TEXT = /^[0-9,.kM+\/h]{1,6}$/, ORDER_ID = /^[0-9a-f]{32}$/;
  const whole = v => (Number.isInteger(v) && v >= 0 ? v : 0);
  /* What is owned, the long names in the order bought, and where the knight placed it, by world,
     scene and place: the same with the realm on and off. */
  function ownedOf(r) {
    const knight = {};
    if (isObj(r.knight)) for (const w of Object.keys(r.knight)) {
      if (!isObj(r.knight[w])) continue;
      knight[w] = {};
      for (const sc of Object.keys(r.knight[w])) if (isObj(r.knight[w][sc])) {
        knight[w][sc] = {};
        for (const pl of Object.keys(r.knight[w][sc])) if (typeof r.knight[w][sc][pl] === 'string') knight[w][sc][pl] = r.knight[w][sc][pl];
      }
    }
    return { owned: Array.isArray(r.owned) ? r.owned.filter(x => typeof x === 'string') : [], knight };
  }
  /* The bestiary and the trophies, as realmOf gives them. The milestones are the pack library's
     (KW.pack.MILESTONES), since a pack names one for each trophy, and the creatures are named here,
     in the collector's order. */
  const CREATURES = Object.freeze(['goblin', 'fly', 'rat', 'ghost', 'troll', 'crow']);
  const when = v => typeof v === 'string' && Number.isFinite(Date.parse(v));
  const milestones = () => (KW.pack || (typeof require === 'function' ? require('./pack.js') : {})).MILESTONES || [];
  const once = list => list.filter((e, i) => list.findIndex(x => x.id === e.id) === i);
  function trophiesOf(v) {
    const known = milestones();
    return once((Array.isArray(v) ? v : []).filter(e => isObj(e) && known.includes(e.id) && when(e.at)).map(e => ({ id: e.id, at: e.at })));
  }
  function bestiaryOf(b) {
    if (!isObj(b) || !Array.isArray(b.met)) return null;
    const known = milestones(), n = v => Number.isInteger(v) && v >= 0;
    return { since: when(b.since) ? b.since : null,
      met: once(b.met.filter(e => isObj(e) && CREATURES.includes(e.id) && when(e.first) && n(e.count) && e.count >= 1).map(e => ({ id: e.id, first: e.first, count: e.count }))),
      ahead: once((Array.isArray(b.ahead) ? b.ahead : []).filter(e => isObj(e) && known.includes(e.id) && n(e.have) && n(e.of) && typeof e.reach === 'boolean').map(e => ({ id: e.id, have: e.have, of: e.of, reach: e.reach }))) };
  }
  function realmOf(r) {
    if (!isObj(r) || typeof r.on !== 'boolean') return null;
    const own = ownedOf(r);
    if (!r.on) return { on: false, owned: own.owned, knight: own.knight, trophies: trophiesOf(r.trophies) };
    const open = r.open === true, problem = typeof r.problem === 'string' ? r.problem : null;
    const admin = isObj(r.admin) && typeof r.admin.id === 'string' && typeof r.admin.ok === 'boolean' ? { id: r.admin.id, ok: r.admin.ok, reason: str(r.admin.reason) } : null;
    if (!Number.isInteger(r.purse)) return { on: true, open, problem, admin, purse: null };
    const L = isObj(r.ledger) ? r.ledger : {}, rn = isObj(r.renown) ? r.renown : {}, td = isObj(r.today) ? r.today : {};
    return {
      on: true, open, purse: whole(r.purse), earned: whole(r.earned), rate: whole(r.rate),
      ledger: { rate: typeof L.rate === 'string' && LEDGER_TEXT.test(L.rate) ? L.rate : '' },
      renown: { score: whole(rn.score), days: whole(rn.days), fixes: whole(rn.fixes) },
      owned: own.owned, knight: own.knight,
      wish: isObj(r.wish) && typeof r.wish.item === 'string' && Number.isInteger(r.wish.price) ? { item: r.wish.item, price: r.wish.price } : null,
      today: { crowns: whole(td.crowns), wages: whole(td.wages) },
      orders: Array.isArray(r.orders) ? r.orders.filter(o => isObj(o) && typeof o.id === 'string' && ORDER_ID.test(o.id) && typeof o.result === 'string').map(o => ({ id: o.id, result: o.result })) : [],
      admin, problem, bestiary: bestiaryOf(r.bestiary), trophies: trophiesOf(r.trophies)
    };
  }
  /* The tally's two figures (docs/scenes.md, The tally): the purse in full up to 99,999, then in
     short, 240k and 1.4M, at most six characters, a figure that rounds up to 100.0M being 100M; and
     the hourly rate as the collector writes it (collector/realm/shop.py ledger_rate: +14/h up to
     +999/h, then +1k/h), for the page's own hooks. */
  const tallyCount = n => {
    if (n < 1e5) return Math.floor(n).toLocaleString('en-GB');
    if (n < 1e6) return Math.floor(n / 1e3) + 'k';
    const f = (n / 1e6).toFixed(1);
    return (Number(f) < 100 ? f : Math.max(Math.floor(n / 1e6), 100)) + 'M';
  };
  const ledgerRate = n => (n < 1000 ? '+' + n + '/h' : '+' + Math.floor(n / 1000) + 'k/h');

  /* ---- The seasons -------------------------------------------------------------------------------
     A season is a set of decorations a world lends the household for a few days a year (format 1.10,
     docs/worlds.md). Which is on is the collector's (collector/seasons.py), and live mode shows what
     state.json's seasons lists: seasonsOf reads it as the entries the page can read, in order, each
     { id, from, to }, id one of the pack library's SEASONS and from and to the first and last day as
     YYYY-MM-DD, each id once, with name beside them on a date of the household's own whose name the
     page can read; an empty list for none, or for a key it cannot read, which a collector from before
     the seasons writes none of. The demo and a page from disk have no collector, so they lay the
     season from the sky's clock by the collector's own rule, seasonsOn: the year's nine on the local
     date, as a household north of the equator has them, with no date of the household's own and no
     anniversary. tests/web/fixtures/seasons.json holds the two rules to one table. seasonAbout gives
     the address's sn= its dates: the season's in the year of a date, but for Midwinter, which runs
     over the turn of the year, this year's from July and the last one before; and none for the two
     that have no dates of their own. */
  const DAY = /^\d{4}-\d\d-\d\d$/;
  /* A household date's name, as the collector takes it: 1 to 24 characters, none a control character
     or half of a surrogate pair. */
  const DATE_NAME = /^[^\u0000-\u001f\u007f-\u009f\ud800-\udfff]{1,24}$/u;
  const dateName = v => typeof v === 'string' && DATE_NAME.test(v) && v.trim() === v;
  /* The year's nine, each with its first and last day, [month, day], both included: NORTH of
     collector/seasons.py. */
  const YEAR = {
    midwinter: [[12, 1], [1, 1]], halloween: [[10, 24], [10, 31]], valentine: [[2, 10], [2, 14]], stpatrick: [[3, 13], [3, 17]],
    blossom: [[4, 1], [4, 30]], pride: [[6, 1], [6, 30]], solstice: [[6, 18], [6, 24]], harvest: [[9, 20], [10, 19]], bonfire: [[11, 1], [11, 5]]
  };
  const seasonIds = () => (KW.pack || (typeof require === 'function' ? require('./pack.js') : {})).SEASONS || [];
  const ymd = (y, m, d) => String(y).padStart(4, '0') + '-' + String(m).padStart(2, '0') + '-' + String(d).padStart(2, '0');
  /* Whether the season id ends in the year after it begins, and its turn that begins in the year y. */
  const overYear = id => YEAR[id][1][0] < YEAR[id][0][0];
  const turnOf = (id, y) => ({ id, from: ymd(y, ...YEAR[id][0]), to: ymd(overYear(id) ? y + 1 : y, ...YEAR[id][1]) });
  function seasonsOf(v) {
    const known = seasonIds();
    return once((Array.isArray(v) ? v : []).filter(e => isObj(e) && known.includes(e.id) && DAY.test(e.from) && DAY.test(e.to) && e.from <= e.to)
      .map(e => Object.assign({ id: e.id, from: e.from, to: e.to }, e.id === 'household' && dateName(e.name) ? { name: e.name } : null)));
  }
  /* The seasons on at ms, on its local date, as collector/seasons.py's on() gives them for a day in
     the north: the one that began latest first. */
  function seasonsOn(ms) {
    const c = new Date(ms), y = c.getFullYear(), today = ymd(y, c.getMonth() + 1, c.getDate()), out = [];
    for (const id of Object.keys(YEAR)) {
      for (const from of overYear(id) ? [y - 1, y] : [y]) {
        // the calendar starts at 1 and ends at 9999
        const s = turnOf(id, from);
        if (from >= 1 && s.to.length === 10 && s.from <= today && today <= s.to) out.push(s);
      }
    }
    const ids = seasonIds();
    return out.sort((a, b) => (a.from === b.from ? ids.indexOf(a.id) - ids.indexOf(b.id) : a.from < b.from ? 1 : -1));
  }
  /* The season id about ms, { id, from, to }, from and to null where the page keeps no dates for it;
     null for an id that is not a season. */
  function seasonAbout(id, ms) {
    if (!seasonIds().includes(id)) return null;
    if (!has(YEAR, id)) return { id, from: null, to: null };
    const c = new Date(ms), y = c.getFullYear();
    return turnOf(id, overYear(id) && c.getMonth() < 6 ? y - 1 : y);
  }

  /* The server's figures the status page lists, which the wall shows only with Server details on:
     { backup, running, blocked }, when the last backup finished in ms, how many containers run and
     how many queries were blocked today, each null where the file's facts do not give it. */
  function serverOf(facts) {
    const count = v => (Number.isInteger(v) && v >= 0 ? v : null), backup = isObj(facts.backup) ? utcMs(facts.backup.last_ok, false) : NaN;
    return { backup: Number.isNaN(backup) ? null : backup, running: isObj(facts.containers) ? count(facts.containers.running) : null,
      blocked: isObj(facts.adblock) ? count(facts.adblock.blocked_today) : null };
  }

  function map(file, nowMs) {
    if (!isObj(file)) return { ok: false, problem: 'malformed', generatedAt: null };
    const gen = typeof file.generated_at === 'string' ? Date.parse(file.generated_at) : NaN;
    const generatedAt = Number.isFinite(gen) ? gen : null;
    if (file.schema !== 1) return { ok: false, problem: 'schema', generatedAt };
    const interval = file.interval_s;
    if (generatedAt === null || typeof interval !== 'number' || !(interval > 0)) return { ok: false, problem: 'malformed', generatedAt };
    const ageS = (nowMs - generatedAt) / 1000;
    if (ageS > 3 * interval) return { ok: false, problem: 'stale', generatedAt, ageS };

    const raw = (Array.isArray(file.conditions) ? file.conditions : []).filter(knownCondition);
    const known = raw.map(condition);
    const rest = known.slice(1).filter(c => c.level === 'warning' || c.level === 'critical');
    const facts = isObj(file.facts) ? file.facts : {};
    const streams = isObj(facts.streams) ? facts.streams.count : 0, drawn = placed(facts, known);
    let w = known[0] || null;
    // a collector from before writes cpu_hot and memory_tight apart: the knight that trains for
    // the first is bloated for the second too
    if (w && w.file === 'cpu_hot' && known.some(c => c.file === 'memory_tight')) w.mem = true;
    if (w && w.file === 'device_down') w = Object.assign(w, { place: lookPlace(raw[0].devices, drawn.at) });
    // a stream at night: the knight sleeps in the house with the television playing, while the
    // headline shows the stream (the engine acts night, KW.engine)
    if (w && w.id === 'streaming' && known.some(c => c.id === 'night')) w.night = true;

    const events = [];
    let maxSeq = null;
    for (const e of Array.isArray(file.events) ? file.events : []) {
      if (!isObj(e) || typeof e.seq !== 'number' || !Number.isFinite(e.seq)) continue;
      maxSeq = maxSeq === null ? e.seq : Math.max(maxSeq, e.seq);
      if (!has(EVENTS, e.type)) continue;
      const n = typeof e.count === 'number' && e.count >= 1 ? Math.floor(e.count) : 1;
      events.push({ seq: e.seq, type: e.type, act: EVENTS[e.type], count: Math.min(n, MAX_FLIES), text: str(e.text), parts: values(e.parts) });
    }
    events.sort((a, b) => a.seq - b.seq);

    return {
      ok: true, problem: '', generatedAt, ageS, w,
      more: { n: rest.length, crit: rest.some(c => c.level === 'critical') },
      acting: known.map(c => c.id),
      active: known.map((c, i) => ({ file: c.file, id: c.id, level: c.level, st: c.st, hl: c.hl, since: sinceOf(raw[i].since) })),
      streams: streamsOf(facts.streams), streamsBehind: known.slice(1).some(c => c.file === 'streaming'),
      quietLine: str(file.quiet_line), quietParts: quietParts(file.quiet_parts),
      devices: drawn.devices,
      tv: (typeof streams === 'number' && streams > 0) || known.some(c => c.file === 'streaming'),
      events, maxSeq, intervalS: interval,
      defaults: isObj(file.defaults) ? file.defaults : null,
      sources: isObj(file.sources) ? Object.keys(file.sources).filter(k => isObj(file.sources[k])).map(k => {
        const e = file.sources[k], at = typeof e.at === 'string' ? Date.parse(e.at) : NaN;
        return { name: k, ok: e.ok === true, at: Number.isFinite(at) ? at : null, error: str(e.error) };
      }) : [],
      analytics: isObj(file.analytics) && typeof file.analytics.on === 'boolean' ? file.analytics.on : null,
      realm: realmOf(file.realm),
      seasons: seasonsOf(file.seasons),
      weather: weatherOf(facts.weather),
      server: serverOf(facts),
      // a weather section given but refused for a breach of the contract: the status page says so,
      // rather than that the collector reads no weather
      weatherRefused: has(facts, 'weather') && facts.weather !== null && weatherOf(facts.weather) === null
    };
  }

  /* ---- What the wall cannot read ---------------------------------------------------------------
     The wall owns up to what it cannot see: while all is quiet, the calm screen's third line names
     a source that has failed and says what is wrong, and is never given up for room; several take
     turns, FAILED_TURN_MS each. The settings screen's status page lists them all with their errors. A source
     counts once it has failed for FAILED_MS, so that one read that went wrong says nothing; one
     whose first read is still running has not failed.
     What is wrong is told from the collector's own text for the error, the first of FAULTS that
     takes it: its key is missing from .env, or refused; a setting is wrong; the service is down; a
     file of the host cannot be read; and otherwise the reply was not what was expected, as with
     HTTP 404, which may be a setting or a service. A check of a device, the internet or the DNS
     reaches out to learn whether something answers, so for one that failed it is the check that did. */
  const FAILED_MS = 5 * 60 * 1000, FAILED_TURN_MS = 8000, FIRST_READ = 'first read still running';
  const FAULTS = [
    ['nokey', /^[A-Z0-9_]+( and [A-Z0-9_]+)* missing$/],
    ['badkey', /^HTTP 40[13]: credentials refused/],
    ['config', /^not a valid web address$|^no fail2ban database at |^sources\.security\.database is a folder|^not a fail2ban database$|^the provider reads (several machines|one machine);/],
    ['service', /^HTTP (429|5\d\d)\b|^timed out$|^previous read still running$|^connection (refused|reset by peer|timed out)$|^no route to host$|^(host|network) is (down|unreachable)$|^name (not resolved|lookup timed out)$/],
    ['file', /^cannot (read|open|stat) |^fail2ban database /],
    ['reply', /^/]
  ];
  const IS_CHECK = /^(device:|pi$|wan$|dns$)/;
  const faultOf = (id, error) => { const k = FAULTS.find(f => f[1].test(error))[0]; return IS_CHECK.test(id) && k !== 'config' ? 'check' : k; };
  /* What the wall calls a source: a name for each of the collector's own, and the name the owner
     gave a device or an entry of a list. */
  const SOURCE_NAMES = { host: 'This machine', containers: 'Docker', wan: 'Internet', dns: 'DNS', weather: 'Weather', backup: 'Backup log', pi: 'Pi', updates: 'Updates', ssh: 'SSH',
    streams: 'Stream server', adblock: 'Ad blocker', security: 'Security log', sonarr: 'Sonarr', radarr: 'Radarr', lidarr: 'Lidarr' };
  const sourceName = id => (id.indexOf(':') > 0 ? id.slice(id.indexOf(':') + 1) : has(SOURCE_NAMES, id) ? SOURCE_NAMES[id] : id);
  /* The sources of the valid view v that count as failed: { list, since }, list [{ name, fault }] with
     what only the owner can mend first, a key or a setting, each group in the file's order, and since when each failing source
     began to, by its id in ms, which is was at the next call. The start is the time of the failed
     read first seen, so a page just opened counts a source that gave up long ago at once. Times are
     the file's own, never the display's clock. */
  function failedSources(v, was) {
    const now = v.generatedAt, since = {}, list = [];
    for (const s of v.sources) {
      if (s.ok || s.error === FIRST_READ) continue;
      const had = was && has(was, s.name) ? was[s.name] : s.at === null ? now : s.at;
      since[s.name] = Math.min(had, now);
      if (now - since[s.name] >= FAILED_MS) list.push({ name: sourceName(s.name), fault: faultOf(s.name, s.error) });
    }
    const own = x => ['nokey', 'badkey', 'config'].includes(x.fault);
    return { list: list.filter(own).concat(list.filter(x => !own(x))), since };
  }
  /* Which of n failed sources has its turn at t ms. */
  const failedTurn = (n, t) => (n > 1 ? Math.floor(t / FAILED_TURN_MS) % n : 0);
  const FAULT_WORDS = { nokey: 'key missing', badkey: 'key refused', config: 'config error', service: 'service down', file: 'file unreadable', reply: 'unexpected reply', check: 'check failed' };
  /* A failed source x, { name, fault }, in the wall's words: Sonarr: key refused. */
  const failedWords = x => x.name + ': ' + FAULT_WORDS[x.fault];
  /* The quiet line q, { parts, own }, with the failed source x where its first part, ALL QUIET,
     was, in the parts and in the collector's own line alike; q itself without one. */
  function withFailed(q, x) {
    if (!x) return q;
    const own = String(q.own || '').split(SEP);
    const text = failedWords(x);
    own.splice(0, 1, text);
    return { parts: q.parts ? [{ k: 'failed', text }, ...q.parts.slice(1)] : q.parts, own: own.filter(t => t).join(SEP) };
  }
  /* The address's fl=, the demo's failed sources: <id>/<fault> separated by commas, as
     sonarr/badkey,backup/file. One it cannot read is left out. */
  const failedFromHook = text => String(text || '').split(',').map(t => t.split('/')).filter(p => p.length === 2 && /^[\w: -]{1,40}$/.test(p[0]) && has(FAULT_WORDS, p[1])).map(([id, fault]) => ({ name: sourceName(id), fault }));

  /* When a condition began, from its since, in ms, or null for none or a time that is not one. */
  function sinceOf(v) {
    const ms = typeof v === 'string' ? Date.parse(v) : NaN;
    return Number.isFinite(ms) ? ms : null;
  }

  /* Which of a valid file's events to play, given the highest seq played so far (null before the
     first file). The first file's events are adopted unplayed, and so are a file's whose seq has
     gone backwards, which means the collector started again. Returns { play, lastSeq }. */
  function takeEvents(view, lastSeq) {
    if (view.maxSeq === null) return { play: [], lastSeq };
    if (lastSeq === null || view.maxSeq < lastSeq) return { play: [], lastSeq: view.maxSeq };
    return { play: view.events.filter(e => e.seq > lastSeq), lastSeq: view.maxSeq };
  }

  /* What the page does with the view of one fetch, given the last valid view (null before the
     first) and the time nowMs. A page that asks for the state file never starts the demo by
     itself: the demo is for a page opened from disk or forced by ?demo, which ask nothing. Returns
     { kind, ageS }, kind being:
       'live'    the file is valid: show it
       'wait'    no valid file has arrived yet, and there is none or the fetch failed: WAITING for
                 the collector's first report
       'hold'    the fetch failed or the file could not be read, and the last valid file is not yet
                 older than three of its intervals: keep showing it
       'silent'  NO SIGNAL: the file is stale, or has a schema the page does not know, whether or
                 not a valid file came before it; or it was fetched but cannot be read, and no valid
                 file came before it; or it could not be fetched or read, and the last valid file is
                 older than three of its intervals
     ageS is how long ago the newest file the page has seen was written, or null when no file the
     page has seen says. */
  function judge(view, lastGood, nowMs) {
    if (view.ok) return { kind: 'live', ageS: view.ageS };
    const own = typeof view.generatedAt === 'number' ? (nowMs - view.generatedAt) / 1000 : null;
    if (!lastGood) return view.problem === 'unreachable' ? { kind: 'wait', ageS: null } : { kind: 'silent', ageS: own };
    const ageS = (nowMs - lastGood.generatedAt) / 1000;
    if (view.problem === 'stale') return { kind: 'silent', ageS: view.generatedAt > lastGood.generatedAt ? own : ageS };
    if (view.problem === 'schema') return { kind: 'silent', ageS };
    return { kind: ageS > 3 * lastGood.intervalS ? 'silent' : 'hold', ageS };
  }

  /* The words of a page waiting for the collector's first report: amber, never the green of all
     quiet, over the plain idle scene. */
  const WAITING = Object.freeze({ st: 'warn', hl: 'WAITING', sub: 'for the collector\'s first report' });

  /* The knight's state under NO SIGNAL: the last state shown (idle when none was), under a red
     headline and the reason, by problem, the view's: a report the page cannot read, or one of a
     schema it does not know, says so, since the collector wrote it and is not silent; a stale file
     or a failed fetch says how long the collector has been silent. */
  const UNUSABLE = { malformed: 'the collector\'s report cannot be read', schema: 'the collector\'s report is of another version' };
  function noSignal(w, ageS, problem) {
    const min = Math.max(0, Math.floor(ageS / 60));
    return Object.assign({}, w || IDLE, { st: 'crit', hl: 'NO SIGNAL', sub: has(UNUSABLE, problem) ? UNUSABLE[problem] : 'collector silent for ' + min + ' min' });
  }

  /* ---- New versions of the page --------------------------------------------------------------
     tools/deploy.sh stamps a deployed copy with a version, a hash of the page's files: in a meta
     tag of index.html and in version.json beside it. A page whose own version is 'dev' (the
     repository's own files) never reloads. */

  /* How long a reload for one version holds back another reload for the same version, in case
     the reload brought back a cached index.html of the old one. */
  const RELOAD_GUARD_MS = 30 * 60 * 1000;

  const VERSION_RE = /^[\w.-]{1,64}$/;

  /* The version a parsed version.json names, or null when the file does not name one. */
  function versionOf(file) {
    return isObj(file) && typeof file.version === 'string' && VERSION_RE.test(file.version) ? file.version : null;
  }

  /* Whether the page should reload, given its own version, the version version.json names (null
     when the fetch failed or the file was malformed), the mark left by the last reload ({ version,
     at }, at in ms, or null) and the time nowMs. It should when the versions differ, unless it has
     already reloaded for that same version within RELOAD_GUARD_MS and is still not on it. A mark
     from the future, as after the clock was set back, holds nothing back. */
  function reloadDue(own, fetched, last, nowMs) {
    if (typeof own !== 'string' || own === 'dev' || !VERSION_RE.test(own)) return false;
    if (typeof fetched !== 'string' || fetched === 'dev' || !VERSION_RE.test(fetched) || fetched === own) return false;
    if (isObj(last) && last.version === fetched && typeof last.at === 'number') {
      const since = nowMs - last.at;
      if (since >= 0 && since < RELOAD_GUARD_MS) return false;
    }
    return true;
  }

  /* ---- The display's id -----------------------------------------------------------------------
     Served by the Knightwatcher server, the page tells it that it is showing: it makes a random id
     once, keeps it in the browser's storage, and posts it to api/displays at load and every
     DISPLAY_EVERY_MS. The server keeps when it last saw each id, and the collector counts the
     displays seen in the last six hours for its usage counts; the id never leaves the host
     (docs/server.md). With no storage the page makes a fresh id at each load. Another web server
     answers the post with an error, which changes nothing. */
  const DISPLAY_KEY = 'kw-display', DISPLAY_EVERY_MS = 30 * 60 * 1000, DISPLAY_ID = /^[0-9a-f]{32}$/;

  /* A new id: 16 random bytes as 32 lowercase hex characters. random(n) gives n random bytes. */
  function newDisplayId(random) {
    let bytes = null;
    try { bytes = random(16); } catch (e) { bytes = null; }
    if (!bytes || bytes.length !== 16) { bytes = []; for (let i = 0; i < 16; i++) bytes.push(Math.floor(Math.random() * 256)); }
    return Array.from(bytes, b => (b & 255).toString(16).padStart(2, '0')).join('');
  }
  /* This display's id: the one storage() holds, or a new one, kept there when it can be. A
     storage that refuses, or throws, gives a new id that lasts as long as the page. */
  function displayId(storage, random) {
    let st = null;
    try { st = storage(); const held = st && st.getItem(DISPLAY_KEY); if (typeof held === 'string' && DISPLAY_ID.test(held)) return held; } catch (e) { st = null; }
    const id = newDisplayId(random);
    try { if (st) st.setItem(DISPLAY_KEY, id); } catch (e) { /* refused: the id lasts for this page */ }
    return id;
  }
  /* Posts this display's id now and every DISPLAY_EVERY_MS: o.fetch as the browser's, o.every as
     setInterval, o.storage and o.random as displayId takes them. Returns the id. A post that
     fails is not retried before the next. */
  function reportDisplay(o) {
    const id = displayId(o.storage, o.random), body = JSON.stringify({ id });
    const post = () => {
      try {
        const p = o.fetch('api/displays', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body, cache: 'no-store' });
        if (p && p.catch) p.catch(() => {});
      } catch (e) { /* refused: the next post may get through */ }
    };
    post();
    o.every(post, DISPLAY_EVERY_MS);
    return id;
  }

  /* Fetches data/state.json now and every 5 seconds after, and hands each result to onView: what
     map() made of it, { ok: false, problem: 'unreachable' } when it could not be fetched, or
     { ok: false, problem: 'malformed' } when what was fetched is not JSON. Browser only. */
  function start(onView) {
    const poll = async () => {
      let view;
      const ctl = new AbortController(), cut = setTimeout(() => ctl.abort(), 4000);
      try {
        const r = await fetch('data/state.json', { cache: 'no-store', signal: ctl.signal });
        view = r.ok ? map(await r.json(), Date.now()) : { ok: false, problem: 'unreachable', generatedAt: null };
      } catch (e) {
        // r.json() gives a SyntaxError for a body that is not JSON, and another error for one cut off
        view = { ok: false, problem: e && e.name === 'SyntaxError' ? 'malformed' : 'unreachable', generatedAt: null };
      }
      clearTimeout(cut);
      onView(view);
      setTimeout(poll, 5000);
    };
    poll();
  }

  const api = { LEVELS, CONDITIONS, RETIRED, EVENTS, CREATURES, IDLE, MAX_FLIES, PLACES, RELOAD_GUARD_MS, STREAM_MS, map, streamsOf, streamWords, arrange, lookPlace, listFromHook, takeEvents, judge, WAITING, noSignal, versionOf, reloadDue, DISPLAY_KEY, DISPLAY_EVERY_MS, displayId, reportDisplay, start,
    SKY_STATES, SKY_WINDS, WEATHER_STALE_MS, DEMO_SUN, weatherOf, skyOf, skyHooks, todOf, sunDay, skyInput,
    RAIN_KINDS, tempNow, temperature, readout, readingsHooks, NOW_OF, WET_OF, WINDY_KMH, GALE_KMH, clockAt, byDay, calmParts, calmNight, nothingWatched, failedWords, realmOf, tallyCount, ledgerRate, seasonsOf, seasonsOn, seasonAbout, FAILED_MS, FAILED_TURN_MS, FAULT_WORDS, faultOf, sourceName, failedSources, failedTurn, withFailed, failedFromHook };
  KW.state = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? (window.KW = window.KW || {}) : {});
