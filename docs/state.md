# The state file

`state.json` is the only thing the collector and the page share. The collector writes it whole,
to a temporary name and then renamed into place, so the page never reads half a file. The page
fetches it every five seconds.

Every value below is invented. The examples keep to the parts they are about: the collector writes
`quiet_parts`, `config` and `seasons` in every file, and `realm` in every file its command line
writes, and `facts` has a key for every section named below, `null` for one that has no reading.

```json
{
  "schema": 1,
  "generated_at": "2026-01-15T21:42:10Z",
  "interval_s": 10,
  "conditions": [
    {
      "id": "container_unhealthy",
      "level": "warning",
      "since": "2026-01-15T21:30:02Z",
      "headline": "RADARR UNWELL",
      "detail": "unhealthy for 12 min · restarted twice"
    }
  ],
  "quiet_line": "ALL QUIET · backup 03:12 · 29 up · 4,812 ads blocked",
  "events": [
    { "seq": 4410, "type": "ad_blocked", "at": "2026-01-15T21:42:01Z", "count": 3, "text": "" },
    { "seq": 4411, "type": "ip_banned", "at": "2026-01-15T21:42:07Z", "count": 1,
      "text": "BANNED 203.0.113.77 · sshd", "parts": { "addr": "203.0.113.77", "jail": "sshd" } }
  ],
  "facts": {
    "host": { "cpu_pct": 23.0, "load1": 2.9, "cores": 12, "mem_pct": 61.0, "swap_pct": 9.0,
              "disks": [ { "mount": "/data", "pct": 71.0, "free_gb": 640 } ] },
    "containers": { "total": 29, "running": 29, "unhealthy": [], "restarting": [], "failed": [] },
    "wan": { "up": true },
    "dns": { "up": true },
    "backup": { "last_ok": "2026-01-15T03:12:00Z", "age_h": 18.5 },
    "pi": { "up": true },
    "updates": { "running": false, "what": "" },
    "streams": { "count": 1, "titles": ["The Gull Ledger S02E04"],
                 "sessions": [ { "who": "Robin", "title": "The Gull Ledger S02E04" } ] },
    "ssh": { "count": 0, "sources": [] },
    "adblock": { "blocked_today": 4812 },
    "security": { "bans_24h": 14, "attack": false },
    "devices": {
      "list": [
        { "name": "Pi", "kind": "pi", "state": "up", "alert": true, "seen": true,
          "since": "2026-01-15T08:02:40Z" },
        { "name": "NAS", "kind": "machine", "state": "up", "alert": true, "seen": true,
          "since": "2026-01-15T08:02:40Z" },
        { "name": "Gate cam", "kind": "camera", "state": "unknown", "alert": true, "seen": false,
          "since": null },
        { "name": "Study laptop", "kind": "machine", "state": "down", "alert": false, "seen": false,
          "since": "2026-01-15T08:02:40Z" }
      ]
    }
  },
  "sources": {
    "containers": { "ok": true, "at": "2026-01-15T21:42:10Z", "error": "" },
    "adblock": { "ok": false, "at": "2026-01-15T21:40:40Z", "error": "HTTP 401: credentials refused" },
    "pi": { "ok": true, "at": "2026-01-15T21:42:01Z", "error": "" },
    "device:NAS": { "ok": true, "at": "2026-01-15T21:42:01Z", "error": "" },
    "device:Gate cam": { "ok": false, "at": "2026-01-15T21:42:01Z",
                        "error": "first read still running" },
    "device:Study laptop": { "ok": true, "at": "2026-01-15T21:42:01Z", "error": "" }
  },
  "defaults": {
    "look": { "skin": "tan", "hair": "auburn", "hair_style": "curls", "monarch": "b",
              "monarch_robe": "teal" },
    "display": { "clock": 12 },
    "quiet": {},
    "scenes": { "cpu_hot": "camp" },
    "economy": { "preset": "slow" }
  },
  "config": { "admin": "3f9c0d12ab45e6789a0b", "at": "2026-01-15T21:30:02Z", "problems": [] },
  "analytics": { "on": true },
  "realm": {
    "on": true,
    "open": false,
    "purse": 412,
    "earned": 1532,
    "rate": 8,
    "ledger": { "total": "412", "rate": "+8/h" },
    "renown": { "score": 32, "days": 3, "fixes": 2 },
    "owned": ["kw.medieval/tankard", "kw.medieval/birdcage", "kw.medieval/pennant"],
    "knight": { "medieval": { "camp": { "decor2": "kw.medieval/tankard" },
                              "court": { "decor1": "kw.medieval/pennant" } } },
    "wish": { "item": "kw.medieval/hourglass", "price": 600 },
    "today": { "crowns": 131, "wages": 118 },
    "orders": [ { "id": "6f1c0b9e2d4a47e88a3e1c5d7b9f0a12", "result": "bought" } ],
    "admin": null,
    "problem": null,
    "bestiary": {
      "since": "2026-01-11T18:00:04Z",
      "met": [ { "id": "goblin", "first": "2026-01-11T19:02:31Z", "count": 43 },
               { "id": "fly", "first": "2026-01-11T18:00:14Z", "count": 19873 },
               { "id": "ghost", "first": "2026-01-13T03:11:50Z", "count": 2 } ],
      "ahead": [ { "id": "rats.1", "have": 0, "of": 1, "reach": true },
                 { "id": "troll.1", "have": 0, "of": 1, "reach": true },
                 { "id": "crow.1", "have": 0, "of": 1, "reach": true },
                 { "id": "goblin.100", "have": 43, "of": 100, "reach": true },
                 { "id": "flies.1m", "have": 19873, "of": 1000000, "reach": true },
                 { "id": "crates.1000", "have": 0, "of": 1000, "reach": false },
                 { "id": "backups.500", "have": 4, "of": 500, "reach": true },
                 { "id": "backups.year", "have": 3, "of": 365, "reach": true },
                 { "id": "watch.100", "have": 3, "of": 100, "reach": true },
                 { "id": "calm.month", "have": 3, "of": 30, "reach": true } ]
    },
    "trophies": [ { "id": "stream.1", "at": "2026-01-11T18:40:21Z" },
                  { "id": "goblin.1", "at": "2026-01-11T19:02:31Z" },
                  { "id": "ghost.1", "at": "2026-01-13T03:11:50Z" } ]
  }
}
```

The same file twelve minutes later, once the NAS and the camera have both been silent for longer
than their `down_after_s`, with the other sections of `facts` and `sources` left out. `devices`
says where the two are in `facts.devices.list`. The laptop, which does not alert, has come back:

```json
{
  "schema": 1,
  "generated_at": "2026-01-15T21:54:10Z",
  "interval_s": 10,
  "conditions": [
    {
      "id": "device_down",
      "level": "warning",
      "since": "2026-01-15T21:42:30Z",
      "headline": "2 DOWN",
      "detail": "NAS, Gate cam",
      "devices": [1, 2]
    }
  ],
  "quiet_line": "ALL QUIET · backup 03:12 · 29 up · 4,812 ads blocked",
  "events": [],
  "facts": {
    "pi": { "up": true },
    "devices": {
      "list": [
        { "name": "Pi", "kind": "pi", "state": "up", "alert": true, "seen": true,
          "since": "2026-01-15T08:02:40Z" },
        { "name": "NAS", "kind": "machine", "state": "down", "alert": true, "seen": true,
          "since": "2026-01-15T21:42:30Z" },
        { "name": "Gate cam", "kind": "camera", "state": "down", "alert": true, "seen": false,
          "since": "2026-01-15T21:43:10Z" },
        { "name": "Study laptop", "kind": "machine", "state": "up", "alert": false, "seen": true,
          "since": "2026-01-15T21:50:40Z" }
      ]
    }
  },
  "sources": {
    "device:NAS": { "ok": true, "at": "2026-01-15T21:54:10Z", "error": "" }
  },
  "defaults": {
    "look": { "skin": "tan", "hair": "auburn", "hair_style": "curls", "monarch": "b",
              "monarch_robe": "teal" },
    "display": { "clock": 12 },
    "quiet": {},
    "scenes": { "cpu_hot": "camp" },
    "economy": { "preset": "slow" }
  }
}
```

The same file the next evening, all quiet again. `quiet_parts` lists what `quiet_line` is made
of, with the blocked count both written out and short, although the line had room only for the
short one. The events that have a caption carry its parts beside it. Only the sections of `facts`
and `sources` the parts come from are shown:

```json
{
  "schema": 1,
  "generated_at": "2026-01-16T20:15:10Z",
  "interval_s": 10,
  "conditions": [],
  "quiet_line": "ALL QUIET · backup 03:12 · 29 up · 11.3k ads blocked",
  "quiet_parts": [
    { "k": "quiet" },
    { "k": "backup", "at": "03:12" },
    { "k": "up", "n": "29" },
    { "k": "ads", "n": "11,283", "short": "11.3k" }
  ],
  "events": [
    { "seq": 4502, "type": "backup_done", "at": "2026-01-16T03:12:40Z", "count": 1,
      "text": "BACKUP DONE 03:12", "parts": { "at": "03:12" } },
    { "seq": 4503, "type": "import", "at": "2026-01-16T19:02:10Z", "count": 1,
      "text": "IMPORTED · The Gull Ledger S02E05", "parts": { "title": "The Gull Ledger S02E05" } },
    { "seq": 4504, "type": "ip_banned", "at": "2026-01-16T20:14:50Z", "count": 1,
      "text": "BANNED 203.0.113.77 · sshd", "parts": { "addr": "203.0.113.77", "jail": "sshd" } },
    { "seq": 4505, "type": "ad_blocked", "at": "2026-01-16T20:15:00Z", "count": 1, "text": "" }
  ],
  "facts": {
    "containers": { "total": 29, "running": 29, "unhealthy": [], "restarting": [], "failed": [] },
    "backup": { "last_ok": "2026-01-16T03:12:00Z", "age_h": 17.1 },
    "adblock": { "blocked_today": 11283 }
  },
  "sources": {
    "containers": { "ok": true, "at": "2026-01-16T20:15:10Z", "error": "" },
    "backup": { "ok": true, "at": "2026-01-16T20:14:40Z", "error": "" },
    "adblock": { "ok": true, "at": "2026-01-16T20:14:50Z", "error": "" }
  },
  "defaults": { "look": {}, "display": {}, "quiet": {}, "scenes": {}, "economy": {} }
}
```

A generic check of `[[sources.json]]` that holds, a NAS's disk over 70 degrees, borrowing the
scene of `cpu_hot`. Its entry names the condition it borrows in `as` and has that condition's
level; its source is `json:nas-temp`. Only that source is shown:

```json
{
  "schema": 1,
  "generated_at": "2026-01-16T21:31:10Z",
  "interval_s": 10,
  "conditions": [
    {
      "id": "check:nas-temp",
      "as": "cpu_hot",
      "level": "warning",
      "since": "2026-01-16T21:30:02Z",
      "headline": "NAS HOT",
      "detail": "disk at 71 C"
    }
  ],
  "quiet_line": "ALL QUIET · backup 03:12 · 29 up · 11.3k ads blocked",
  "events": [],
  "facts": {},
  "sources": {
    "json:nas-temp": { "ok": true, "at": "2026-01-16T21:31:02Z", "error": "" }
  },
  "defaults": { "look": {}, "display": {}, "quiet": {}, "scenes": {}, "economy": {} }
}
```

This host under strain, short of memory: its average over the window has been at or above 90%
for twelve minutes. The entry lists the machine in `machines`. Only the sections of `facts` and
`sources` it comes from are shown:

```json
{
  "schema": 1,
  "generated_at": "2026-01-16T21:42:10Z",
  "interval_s": 10,
  "conditions": [
    {
      "id": "cpu_hot",
      "level": "warning",
      "since": "2026-01-16T21:30:02Z",
      "headline": "HOST MEMORY 93%",
      "detail": "93% for 12 min · CPU 41% · load 3.1",
      "machines": [
        { "name": "Host", "window_s": 30,
          "memory": { "pct": 93.4, "threshold": 90.0, "since": "2026-01-16T21:30:02Z" } }
      ]
    }
  ],
  "quiet_line": "ALL QUIET · backup 03:12 · 29 up · 11.3k ads blocked",
  "events": [],
  "facts": {
    "host": { "cpu_pct": 41.0, "load1": 3.1, "cores": 12, "mem_pct": 93.0, "swap_pct": 40.0,
              "disks": [ { "mount": "/data", "pct": 71.0, "free_gb": 640 } ] }
  },
  "sources": {
    "host": { "ok": true, "at": "2026-01-16T21:42:10Z", "error": "" }
  },
  "defaults": { "look": {}, "display": {}, "quiet": {}, "scenes": {}, "economy": {} }
}
```

A house with the weather turned on, on a wet afternoon: the weather, the wind and the temperature
of the reading the collector last had, the sunrise and sunset of yesterday and the coming week,
rain on the way, here the rain falling in the hour from 14:00, and the spells left in the day: the
rain from 13:00 to 15:00 and the sleet from 17:00 to 18:00. A check of `[[sources.json]]`,
`json:solar`, shows its reading in the quiet line, after the rain; the line has no room left for
the blocked count, which `quiet_parts` still lists. The display's defaults turn the lightning flash
off and give the temperature in Fahrenheit. Only the sections of `facts` and `sources` the weather and the reading come from are shown:

```json
{
  "schema": 1,
  "generated_at": "2026-12-03T14:05:10Z",
  "interval_s": 10,
  "conditions": [],
  "quiet_line": "ALL QUIET · RAIN 14:00 · 212W · backup 03:12 · 29 up",
  "quiet_parts": [
    { "k": "quiet" },
    { "k": "rain", "at": "14:00" },
    { "k": "reading", "text": "212W" },
    { "k": "backup", "at": "03:12" },
    { "k": "up", "n": "29" },
    { "k": "ads", "n": "4,812", "short": "4,812" }
  ],
  "events": [],
  "facts": {
    "weather": {
      "at": "2026-12-03T14:00:00Z",
      "now": "rain",
      "wind": "breezy",
      "code": 61,
      "wind_kmh": 22,
      "sun": [
        { "rise": "2026-12-02T07:46:00Z", "set": "2026-12-02T15:53:00Z" },
        { "rise": "2026-12-03T07:47:00Z", "set": "2026-12-03T15:53:00Z" },
        { "rise": "2026-12-04T07:48:00Z", "set": "2026-12-04T15:52:00Z" },
        { "rise": "2026-12-05T07:50:00Z", "set": "2026-12-05T15:52:00Z" },
        { "rise": "2026-12-06T07:51:00Z", "set": "2026-12-06T15:52:00Z" },
        { "rise": "2026-12-07T07:52:00Z", "set": "2026-12-07T15:52:00Z" },
        { "rise": "2026-12-08T07:53:00Z", "set": "2026-12-08T15:51:00Z" },
        { "rise": "2026-12-09T07:54:00Z", "set": "2026-12-09T15:51:00Z" }
      ],
      "temp_c": 7.4,
      "rain": { "what": "rain", "at": "2026-12-03T14:00:00Z" },
      "spells": [
        { "what": "rain", "from": "2026-12-03T13:00:00Z", "until": "2026-12-03T15:00:00Z" },
        { "what": "sleet", "from": "2026-12-03T17:00:00Z", "until": "2026-12-03T18:00:00Z" }
      ]
    }
  },
  "sources": {
    "weather": { "ok": true, "at": "2026-12-03T14:02:31Z", "error": "" },
    "json:solar": { "ok": true, "at": "2026-12-03T14:04:40Z", "error": "" }
  },
  "defaults": { "look": {}, "display": { "lightning": false, "temperature": "fahrenheit" }, "quiet": {}, "scenes": {}, "economy": {} }
}
```

The first of January, all quiet, on the last day of Midwinter: `seasons` lists it with its first
and last day, as dates in the collector's timezone, the first of them in the year before. Only the
section of `facts` and `sources` the quiet line comes from is shown:

```json
{
  "schema": 1,
  "generated_at": "2027-01-01T11:20:10Z",
  "interval_s": 10,
  "conditions": [],
  "quiet_line": "ALL QUIET · 29 up",
  "quiet_parts": [
    { "k": "quiet" },
    { "k": "up", "n": "29" }
  ],
  "events": [],
  "facts": {
    "containers": { "total": 29, "running": 29, "unhealthy": [], "restarting": [], "failed": [] }
  },
  "seasons": [
    { "id": "midwinter", "from": "2026-12-01", "to": "2027-01-01" }
  ],
  "sources": {
    "containers": { "ok": true, "at": "2027-01-01T11:20:10Z", "error": "" }
  },
  "defaults": { "look": {}, "display": {}, "quiet": {}, "scenes": {}, "economy": {} }
}
```

## Fields

- **`schema`** is `1`. A page that meets a number it does not know shows NO SIGNAL at once, saying
  that the report is of another version; see [display.md](./display.md#modes). Fields added later without changing it, such as
  `quiet_parts`, an event's `parts`, `facts.streams.sessions`, `facts.weather`,
  `facts.weather.temp_c`, `facts.weather.rain` and `facts.weather.spells`, the parts `rain`, `snow`, `sleet` and `reading`
  of `quiet_parts`, `defaults.display.lightning`, `defaults.display.temperature`,
  `defaults.display.seasons`, `defaults.economy`, `analytics`, `realm`, `seasons` and a season's `name`, `machines` on `cpu_hot` and `fifths` on
  `disk_full`, are optional: a page from before them ignores them, and a file from a collector
  before them lacks them. So are the conditions `check:<name>`, which a page from before them skips
  as ids it does not know.
- **`generated_at`** and **`interval_s`**: when the file was written and how often it should be,
  the collector's real interval (10 seconds by default). The page treats the file as stale once
  it is older than three intervals, and says so on screen.
  It measures that age against the clock of the device showing the page, so that clock and the
  collector's must agree to well within three intervals. A display whose clock runs far ahead
  shows "no signal" over a healthy collector.
- **`conditions`** lists what is true now, highest priority first. The page acts on the first and
  counts the rest. An empty list means all is quiet. One exception: while `streaming` is first and
  `night` is also in the list, the page acts `night` (the knight asleep in the house, the
  television playing) and still shows the stream's headline and detail.
  - `id` is one of: `attack`, `wan_down`, `container_unhealthy`, `disk_full`, `backup_overdue`,
    `pi_silent`, `device_down`, `cpu_hot`, `ssh_session`, `updating`, `streaming`, `night`; or
    `check:<name>` for a generic check of `[[sources.json]]` that holds, `<name>` 1 to 20 of
    `a-z`, `0-9` and `-`, starting with a letter or digit. The page ignores an id it does not know,
    so a page from before the checks shows none of them.
  - `cpu_hot` is Under strain: a watched machine's CPU or memory, averaged over a window, at or
    above its threshold. The id is the one Running hot had, so saved scene choices and checks that
    borrow it carry over; a page from before acts it as Running hot, with the new words and never
    bloated.
  - `memory_tight` (Memory tight) is written by a collector from before Under strain alone. The
    page still knows it, and acts it as Under strain on memory: trained and bloated, in
    `cpu_hot`'s scene, with that collector's words. A check from such a collector with
    `as = "memory_tight"` is acted as `cpu_hot`, never bloated.
  - `as` is on a check alone: the condition it borrows, any of those ids but `device_down`. The
    page acts the check as that condition, in its scene and with its knight, but with the check's
    own words, and never with the facts tied to that condition (the streams, the pie's dish, the
    place a device stands in). A check has the level of the condition it borrows and comes
    straight after it, checks in the order of `config.toml`
    ([configuration.md](./configuration.md#generic-checks)).
  - `level` is `critical`, `warning`, `work`, `quiet` or `sleep`. It sets the text colour.
  - `since` is when the cause began, as a UTC timestamp. For `cpu_hot` it is the earliest `since`
    of its machines' resources, each the start of the averaging window at the poll that raised it.
  - `headline` is at most 16 characters, in capitals. `detail` is at most 60 characters. A
    check's are its own, its `{value}` filled with what it read.
  - `devices` is on `device_down` alone, and says which devices are down: one or more
    positions in `facts.devices.list`, counted from 0, in the order their silences began. The page
    finds each one as `facts.devices.list[i]`. Where an entry stands in the scene depends on its
    kind and on the entries before it, and an entry with no place left is not drawn; see
    [Devices](./page.md#devices). One `device_down` covers every device that
    alerts and is down, however many there are. While it is held after the last of them has
    answered again, it keeps the positions it last had, and those devices are then `up`.
  - `machines` is on `cpu_hot` alone: every machine under strain, 1 to 33, in the order each
    was first raised, a machine strained on both resources once, at the place of the first: the
    collector's host, and the machines the entries of `[[sources.usage]]` list. Each is an object:
    - `name`: what the wall calls the machine, 1 to 20 printable ASCII characters
      (`[sources.host] name` for the host, `Host` by default, and the name an entry of
      `[[sources.usage]]` gives the others), unique ignoring case.
    - `device`: its position in `facts.devices.list` when its name is a device's name, ignoring
      case; left out otherwise. Nothing on the page reads it yet.
    - `window_s`: the seconds its averages cover: `conditions.cpu_hot.window_s`, or its entry's
      own.
    - `cpu` and `memory`: each there only while that resource is under strain, as
      `{ "pct", "threshold", "since" }`: the average over the window to one decimal place (memory
      as percent used), the threshold in force (the machine's own, where it sets one), and when the
      average first crossed it.

    The page bloats the knight while any machine has `memory`. While the condition is held after
    a resource has fallen back, the resource keeps the figure it last had while it counted
    ([collector.md](./collector.md#under-strain)).
  - `fifths` is on `disk_full` alone: how far the disk the `detail` names, the fullest, has come
    from the threshold to full, in fifths, the one it is in counted: a whole number from 1 to 5.
    With the threshold at 90 it is 1 from 90%, 2 from 92%, 3 from 94%, 4 from 96% and 5 from 98%;
    with the threshold at 100 it is 5. While the condition is held after the disk has room again, or
    through a failed read, it stands with the words. A check that borrows `disk_full` has no disk to
    measure and carries none. The page brings one rat into the cellar for each, and one where the
    file says none ([page.md](./page.md#the-creatures)).
  - The `detail` of `streaming` is the first stream in `facts.streams.sessions` as one line,
    `Robin · The Gull Ledger S02E04 · 1 of 3`, with no `1 of 1` when one stream plays; without
    sessions it is the count, `3 streams`. A page from before the sessions shows it as it is, and
    a newer page takes each stream in turn from the sessions ([display.md](./display.md#modes)).
- **`quiet_line`** is the line a page from before the calm screen shows when `conditions` is
  empty; today's page shows it whole only for a file with no `quiet_parts`, as the calm screen's
  third line with Server details on ([display.md](./display.md#the-calm-screen)), and somebody's own
  dashboard may read it. At most 52 characters. Its parts come in
  the order of `quiet_parts` below, which is also the order they are kept in when room runs out:
  the last part is the first dropped, and `ALL QUIET` is never dropped. The collector shortens the
  blocked count to fit (`11.3k ads blocked`, then `11.3k blocked`) before it drops it. Rain on the
  way reads `RAIN 18:00`, `SNOW 16:00` or `SLEET 07:00`, and a reading as its text, `212W`.
- **`quiet_parts`** lists the parts `quiet_line` is made of, in its order, for a page that words
  the line in a world's terms. Each part is an object whose `k` says what it is, with its values
  beside it:
  - `{ "k": "quiet" }`, always first: all is quiet.
  - `{ "k": "rain", "at": "18:00" }`, `{ "k": "snow", "at": "16:00" }` or
    `{ "k": "sleet", "at": "07:00" }`: rain on the way, of the kind `facts.weather.rain` names, and
    the start of its hour in the collector's time zone, 24-hour.
  - `{ "k": "reading", "text": "212W" }`: one of the household's own readings, the `show` of an
    entry of `[[sources.json]]` with the value found in it, 1 to 20 characters
    ([configuration.md](./configuration.md#generic-checks)).
  - `{ "k": "backup", "at": "03:12" }`: when the last backup finished, in the collector's time
    zone.
  - `{ "k": "up", "n": "29" }`: how many containers are running.
  - `{ "k": "ads", "n": "11,283", "short": "11.3k" }`: the queries blocked today, written out and
    in few characters.

  `k` is one of those eight. `quiet` comes first; then at most one of `rain`, `snow` and `sleet`;
  then up to four `reading`, in the order of their entries in `config.toml`; then `backup`, `up`
  and `ads`, each at most once. A kind with nothing to say is left out. A rain part is there
  exactly when `facts.weather.rain` is set, and is of its kind, which the contract checks when the
  file has both. A part is there whenever the collector has the reading behind it (the backup only
  once a completion is known, a reading only while its last read found a value), whether or not
  `quiet_line` had room for it, so fitting the line is the page's job. Every value is a string,
  formatted by the collector exactly as `quiet_line` has it: the page chooses the words and joins
  them, and does not format a number or a time. The collector writes the list in every file,
  whether or not `conditions` is empty. Today's page takes the readings for the calm screen's
  readings line from it, and the backup, the containers and the adverts for its third line with Server
  details on. A page with no words for a part, or a file with no `quiet_parts`, shows
  `quiet_line`.
- **`events`** are things that happened, for the page to act out once. `seq` only ever rises, and
  the page remembers the highest it has played. The collector keeps the last 20. `type` is one of
  `ad_blocked`, `ip_banned`, `import`, `backup_done`. `text` is a caption of at most 44
  characters, empty for `ad_blocked`. `count` says how many the event stands for. For
  `ad_blocked` that is a number of flies, not of blocked queries: a fly stands for the blocking
  the household normally sees in a few minutes, and one event carries at most eight unless the
  collector's `fly_every_s` is 0 (see [collector.md](./collector.md#events)).
  `parts`, on `ip_banned`, `import` and `backup_done` alone, is an object of the values the
  caption is made of, for a page that words the event in a world's terms:
  - `ip_banned`: `addr`, the address banned, and `jail`, the jail that banned it, when the
    caption names one.
  - `import`: `title`, what was imported, as the caption has it.
  - `backup_done`: `at`, when the backup finished, in the collector's time zone (`03:12`).

  Those are the only names. Each value is a string of 1 to 44 characters, cleaned as `text` is:
  runs of spaces, tabs and line breaks become one space, and a value longer than 44 characters is
  cut to 43 and an ellipsis. A value that is empty once cleaned is left out, and so is `parts`
  when that leaves out `addr`, `title` or `at`. As with `quiet_parts`, the page chooses the words
  and joins the values, and shows `text` when an event has no `parts` or the page has no words
  for its type. `text` is the same whether or not `parts` is there.
- **`facts`** are the figures behind the conditions, for a page that wants to show them. Any
  section is `null` when its source is unavailable or not enabled, but for `weather`, which keeps
  the collector's last good reading while its source fails (below). A source read less often than
  the file is written keeps its section from its last read until the next. `host.cpu_pct` is the
  CPU use averaged over Under strain's window, `conditions.cpu_hot.window_s` (30 seconds by
  default); `host.mem_pct` is the latest reading of memory used, not the average. `adblock.blocked_today` counts the blocked queries since midnight in the
  collector's time zone. `security.bans_24h` counts the bans of the last 24 hours, and
  `security.attack` says whether the `attack` condition is raised; a ban lifted by hand leaves
  `bans_24h` at the next read ([collector.md](./collector.md#attacks)). `pi.up` says whether the
  Pi of `[sources.pi]` answered its last check, so it turns false at the first check it misses;
  whether the Pi has been silent long enough to count as down is its entry in `devices`.
  `backup.last_ok` and `backup.age_h` are `null` until a completion is known. `ssh.count` counts
  the terminals open over SSH, or the connections to its port when `[sources.ssh]`'s `count` says
  so or the SSH server is not OpenSSH; `ssh.sources` lists the addresses they are from, and is
  empty while terminals are open and the connections are from more than one address, since which
  is whose is not known ([collector.md](./collector.md#ssh-sessions)).
- **`facts.streams`** says what plays, from the streams provider (Tautulli by default), as far as
  the collector's setting `show` in
  `[sources.streams]` lets it out ([configuration.md](./configuration.md#sourcesstreams)). It is
  for a display guests can see, so what the setting holds back is never in the file, the words of
  `streaming` held through its clearing period included; a change to the setting holds from the
  next file on.
  - `count`, always: how many streams the service reports, or the number of its sessions when it
    gives no count.
  - `titles`, with `show` `names` or `titles`: what each stream plays, sorted as `sessions` is.
    Episodes read `The Gull Ledger S02E04` and tracks `<artist> - <track>`.
  - `sessions`, with `show` `names` or `titles`, when any stream has a name or a title to show:
    1 to 32 of them, in the order the streams started (the provider's order: the session key of
    Tautulli and of Plex, or the start time Tracearr gives; for Jellyfin, which gives neither, the
    order the collector first saw each stream), so a new stream joins the end and the
    others keep their places. Each is an object with `title`, 1 to 60 characters, and `who`, 1 to
    16: for Tautulli its friendly name for the user, else the user, else the user name; for Plex
    the user's Plex name; for Tracearr the display name set in Tracearr, else the user's name on the
    media server; for Jellyfin the user's Jellyfin name. Either is cut with an ellipsis at its limit. `who` is there with `show` `names` alone, and each key is
    left out when the stream has none; a stream with neither is counted and not listed.
  - With `show` `count` there is `count` and nothing else.

  Names and titles are cleaned: control characters and the marks that turn text
  right to left become spaces, and runs of white space one space. Nothing else about a stream,
  such as its device, quality or progress, is read.
- **`facts.devices`** lists the devices (see
  [configuration.md](./configuration.md#devices)). It is `null` when there are none, the
  Pi of `[sources.pi]` included, and otherwise an object with one key, `list`: every enabled
  device, 1 to 32 of them, in the order of the configuration, with the Pi of `[sources.pi]` first
  when there is one. Each entry has:
  - `name`, as configured: 1 to 20 printable ASCII characters, unique ignoring case.
  - `kind`: `pi`, `camera`, `machine` or `vm` from this collector. A later collector may write
    another kind, up to 200 characters; a page treats a kind it does not know as a plain device.
  - `state`: `up`, `down` or `unknown`. `down` means silent for at least the device's
    `down_after_s`, and is when its prop changes. `unknown` means the device has not answered
    since the collector started (or since it was set up, for one added, renamed or given a new
    check while the collector runs) and has not been silent long enough to be down, which includes
    the time before its first check finishes. A device that has answered and has been silent for
    less than its `down_after_s` is still `up`.
  - `alert`: whether the device raises `device_down` (`pi_silent` for the Pi of `[sources.pi]`)
    while it is down.
  - `seen`: whether it has answered since the collector started, or since it was set up for one
    added, renamed or given a new check while the collector runs.
  - `since`: when the present state began, as a UTC timestamp: the answer that made it `up`, the
    start of the silence for `down` (the first check that went unanswered, which is earlier than
    the moment it was judged down), and `null` for `unknown`.

  Nothing about the devices is kept across a restart: each starts `unknown` again.

  A file with the `devices` key, `null` included, draws exactly the devices its list holds, and
  none when the key is `null` or is not an object with a `list` array: the page draws no pie for a
  Pi the household does not have. Only a file with no `devices` key at all, from a collector before
  devices, has the page draw the pie alone, judged by `facts.pi.up` and `pi_silent`
  ([page.md](./page.md#devices)).
- **`facts.weather`** is the weather at the household's location and the sun times there, from
  `[sources.weather]` ([collector.md](./collector.md#the-weather)). It is `null` while that source
  is off, and while it has never had a reading for the location set; otherwise an object with
  exactly these nine keys:

  | Key | Is |
  |---|---|
  | `at` | the time the reading describes, as a UTC timestamp: Open-Meteo's `current.time`, the start of its 15-minute interval. This collector always gives it; the contract also allows `null`, for a section with no reading of the weather, and the page treats that as a stale reading |
  | `now` | the weather now: `clear`, `cloud`, `overcast`, `fog`, `drizzle`, `rain`, `heavy_rain`, `sleet`, `snow` or `thunder`, mapped from `code`. `null` with `at`, and for a code the collector does not know |
  | `wind` | the wind's strength: `calm` (0 to 11 km/h), `breezy` (12 to 38) or `strong` (39 and above), mapped from `wind_kmh`. `null` with `at` |
  | `code` | the WMO weather code Open-Meteo gave, a whole number from 0 to 99, for the status page and the calm screen's word for the weather now, which is finer than `now` (`LIGHT RAIN`, `FREEZING RAIN`); the sky never draws from it. `null` with `at` |
  | `wind_kmh` | the wind at 10 metres, rounded to a whole km/h from 0 to 500, for the status page. `null` with `at` |
  | `sun` | 1 to 9 days, yesterday first, each `{ "rise", "set" }`: that day's sunrise and sunset at the location as UTC timestamps to the minute (the seconds always `00`), or `null` for a day the sun does not rise or does not set |
  | `temp_c` | the air temperature at 2 metres, in °C: Open-Meteo's `current.temperature_2m`, rounded to one decimal place half away from zero, from -100 to 100. `null` with `at`, and also while `at` is set when Open-Meteo gave none or the reading was kept by a collector from before the temperature |
  | `rain` | rain on the way before midnight in the collector's time zone: `{ "what", "at" }`, `what` one of `rain`, `snow` and `sleet`, and `at` the start of the first wet hour not yet over, as a UTC timestamp to the minute. `null` when there is none, with `at`, and while the reading is more than two hours from `generated_at` either way. Worked out afresh for every file from the forecast's wet hours ([collector.md](./collector.md#rain-on-the-way)), so it moves on with the clock without a new read |
| `spells` | the spells of rain, snow or sleet not yet over that start before midnight in the collector's time zone, in order, at most four: each `{ "what", "from", "until" }`, `what` one of `rain`, `snow` and `sleet`, `from` the start of its first wet hour (which may have passed) and `until` the end of its last, as UTC timestamps to the minute. A spell is a run of wet hours with no gap and one kind, so a change of kind ends one and starts the next. `until` is later than `from`, or `null` when the end is more than 24 hours from `generated_at`, and a spell with no end is the last. `[]` when there are none, with `at`, and while the reading is more than two hours from `generated_at` either way. Worked out with `rain` ([collector.md](./collector.md#the-spells)) |

  `at`, `wind`, `code` and `wind_kmh` are all `null` or all set, `now`, `temp_c` and `rain` are
  `null` whenever `at` is, and `spells` is then `[]`. `rain` and `spells` agree: both empty or
  neither, and when set the first spell is of `rain`'s kind with `rain.at` inside it. Every time in `sun` is later than the time given before it in the list,
  so a day's `rise` comes before its `set`. The collector keeps its last good reading in its memory
  file and writes it while the source has no fresh one: while the first read runs after a start,
  after a failed or timed-out read, and while the source is paused after a refused key. Its entry in
  `sources` still says why, so the status page shows the source failing while the sky stays right.

  The page decides how the sky looks from it, every frame, against its own clock:

  - **The phase.** Dawn is the 30 minutes either side of a sunrise, dusk the 30 minutes either
    side of a sunset, and otherwise it is day after a sunrise and night after a sunset. The sun
    times are usable while one of them lies at or before the page's clock and one after it, so a
    reading lasts a week when the collector has no newer one. With none usable the page draws
    night.
  - **The weather.** A reading whose `at` is within two hours of the page's clock, either way, is
    fresh, and the page draws its `now` and `wind`. A stale reading, or one with `at` `null`, is
    drawn clear and calm, with the sun times still used. A `now` or a `wind` the page does not know
    is drawn clear or calm. Only a change between two fresh readings is weather changing: the sky
    fades into the new weather, and rain that stops starts the ground drying and the rainbow.
    Going stale, and coming back fresh, start again from the weather now with nothing fading.
  - **What it refuses.** A section that lacks one of `at`, `now`, `wind`, `code`, `wind_kmh` and
    `sun`, or whose `at`, `now`, `wind`, `code` or `wind_kmh` breaks the rules above, is refused
    whole: the sky is night, clear and calm, as with no weather, and the status page says the state
    file's weather breaks the contract. A `sun` that breaks its rules is set aside alone, the
    reading's weather still read, and the sky is then night. A key the page does not know is
    ignored.
  - **The temperature and rain on the way.** The page shows the temperature under the clock only
    while the reading is fresh, in the unit `defaults.display.temperature` or a display's own choice
    gives. Calm or under a headline the corner adds the rain, snow or sleet of the day, from
    `spells` (or `rain` from a collector before them) and `code`, which says whether something
    falls now, by the display's clock and in its words, never from `quiet_parts`
    ([display.md](./display.md#the-calm-screen)): with something falling, its kind with the end of
    its spell when one is known, and with nothing falling rain likely under a spell, or the next
    spell's start, so a start until it has started, then its end, never both.
    A `temp_c`, a `rain` or a `spells` that breaks its rule is set aside alone, as if it were absent:
    the sky is still drawn from the rest of the reading.
  - **The calm screen.** The page takes its day line's next sunrise or sunset from `sun`, fresh or
    not ([display.md](./display.md#the-calm-screen)). It words neither the weather now nor
    `wind_kmh`: the sky draws them. From a file with no `spells` the readout takes a later rain from
    `rain` while its start is still to come, with no end and no rain likely.
  - **With no weather**, the section `null` or absent (the source off, or a collector from before
    it), the page draws night, clear and calm, with the moon in each scene's own place.

  **Known limit: midnight sun.** A day with no sunrise and a day with no sunset are both written
  `null`, so the file cannot tell a polar day from a polar night. Far enough north, or south, that
  the sun stays up for days, every day of `sun` is `null`, no time is usable, and the wall draws
  night until the sun sets again.

  The whole file going stale is unchanged: NO SIGNAL over the last scene, and under it the sky
  goes on moving by the page's clock from the last valid file's sun times.
- **`sources`** says, for each enabled source, whether its last read worked, when it began, and
  why not. Between reads the entry stays as the last read left it, so `at` can be older than
  `generated_at` by the source's own pace (a minute for the backup log), and by longer while a slow
  read is still running or the source is paused after refused credentials. Each device has an entry
  of its own, `device:<name>`, and the Pi of `[sources.pi]` keeps `pi`; so does each entry of
  `[[sources.imports]]`, `imports:<name>`, whose new imports are `import` events like those of
  `sonarr`, `radarr` and `lidarr`, each entry of `[[sources.usage]]`, `usage:<name>`, and each check
  of `[[sources.json]]`, `json:<name>`, which fails when its address cannot be read or its path
  finds nothing, its check then not raised and its reading, for an entry that shows one, gone from
  the quiet line. `error` is empty while `ok` is true, but for a usage source whose reply left out a
  machine it lists: the read is ok, and `error` names the machines that had no reading (`no reading
  for NAS`), and for the weather when Open-Meteo gave a code the collector does not know: the read
  is ok, `facts.weather.now` is `null`, and `error` says `weather code 42 not known`. A device's
  check that ran but got no answer is `ok: true`, since the check worked; its `ok` is false only
  while its first check is still running (`first read still running`) and when a check ran out of
  time (`timed out`, then `previous read still running` while it hangs on).
- **`defaults`** is the household default for the display's settings screen: what a display
  shows until someone changes a setting on it, and what it goes back to when told to use the
  config default. It comes from the `[look]`, `[display]`, `[quiet]`, `[scenes]` and `[economy]`
  tables of `config.toml` (see [configuration.md](./configuration.md#the-settings-screens-defaults)),
  as the collector last read it, and is written unchanged into every file. It always has five
  objects, `look`, `display`, `quiet`, `scenes` and `economy`, and each holds only the settings
  the config sets, so a table the config leaves out is `{}`. The collector fills in nothing: for a
  setting that is absent the page uses its own default.
  - `look`: `world` is `medieval` or a long name; `build` and `monarch` are `a`, `b` or `c`,
    each also a long name (a body of a world pack for `build`, a patron for `monarch`); `weapon` is `greatsword`,
    `sword_and_shield`, `longsword`, `mace_and_shield` or `crossbow`; `skin` and `monarch_skin` are `fair`,
    `warm`, `golden`, `tan`, `brown` or `deep`; `hair` and `monarch_hair` are `black`, `dark`,
    `brown`, `auburn`, `blonde` or `silver`; `hair_style` is `short`, `tied`, `curls`, `long`,
    `close` or `buzz`; `tabard` and `monarch_robe` are `blue`, `forest`, `violet`, `wine`, `teal` or
    `sable`; `plume` is `red`, `white`, `gold`, `royal`, `green` or `violet`; `skin`, `hair`,
    `tabard` and `plume` each also take the long name of a swatch of that set from a world pack,
    and so do `monarch_skin`, `monarch_hair` and `monarch_robe`, of the skin, hair and tabard
    sets. The gear: `shield`
    is `heater`, `round` or `kite`, carried only with `sword_and_shield` or `mace_and_shield`;
    `helmet` is `open`, `kettle`, `coif` or `bascinet`; `plume_style` is `crest`, `feather` or
    `horsehair`; `body` is `tabard`, `cuirass` or `gambeson`; `shoulders` is `plate`, `lames` or
    `leather`; `arms` is `plate`, `mail` or `padded`; `hands` is `plate`, `leather` or `mail`;
    `legs` is `plate`, `mail` or `hose`; `feet` is `leather`, `sabatons` or `shoes`; `back` is
    `none`, `cloak` or `cape`. `monarch_hair` and `monarch_robe` left out mean each monarch
    keeps the colours the court draws them in; there is no value for that. The cast and the rest
    of the world: `pet` is `cat`, `foe` is `goblin`, `critter` is `fly`, and `props`, `overlay`
    and `words` are `medieval`, each or a long name; `pet_coat` is `calico` or `ginger`, or the
    long name of a coat of a world pack's pet, `"<pack>/<coat>"`, which counts while that pet is in
    use (a coat the pet in use does not have gives its first). `items`
    is an object from a slot (`main`, `off`, `helmet`,
    `plume`, `hair`, `torso`, `pauldrons`, `arms`, `gauntlets`, `legs`, `boots` or `back`) to an
    item's long name, and `devices` an object from a kind of device (`pi`, `camera`, `machine`,
    `vm` or `box`) to `medieval` or a prop set's long name; each holds only the keys the config
    sets. A long name is `"<pack>/<id>"`, which the collector checks only for its form
    ([configuration.md](./configuration.md#the-settings-screens-defaults)); the page ignores one it
    has not loaded. A `world` counts as setting every other key of `look`, the quiet `scenes` and
    every key of `scenes` at the level it is set at ([display.md](./display.md#worlds)), so beside it in
    `defaults` a key set here keeps its value.
  - `display`: `headline` is `small`, `medium` or `large`; `clock` is the number `24` or `12`;
    `helmet_indoors` is `true` or `false`; `lightning` is `true` or `false`, whether thunder
    lights the sky with a flash; `temperature` is `celsius` or `fahrenheit`, the unit of the
    temperature under the clock; `seasons` is `true` or `false`, whether the world's seasonal
    decorations show in their season.
  - `quiet`: `scenes` is a list of one or more of `battlement`, `camp`, `house`, `yard` and `smithy`, or
    long names of quiet scenes, with no repeats, in the order they take turns; `minutes` is a whole number from 1 to 240, how long
    each quiet scene shows.
  - `scenes`: the scene a condition plays in, by condition id, such as `{ "cpu_hot": "camp" }`.
    Each key is one of the condition ids above, and each value one of the page's scenes:
    `battlement`, `camp`, `house`, `yard`, `cellar`, `smithy` or `court`, or a scene's long name. Which scene can act
    which condition is the page's to decide (see [design.md](./design.md#scenes-chosen-per-condition)):
    the collector writes any condition with any of these scenes, and the page ignores a pair it
    cannot act, and a short name for a condition it offers no choice for (such as `night`). A
    loaded world's scene by its long name may be given any condition that has a scene of its
    own, offered or not, when it can act it.
  - `economy`: the realm's rates at the normal speed. `preset` is `slow`, `normal` or `fast`;
    `wage`, `work_times`, `sleep_times`, `device_wage`, the six bounties (`goblin_bounty`,
    `crate_bounty`, `flies_bounty`, `backup_bounty`, `update_bounty`, `stream_bounty`),
    `fix_reward` and `day_bonus` are numbers within the ranges of
    [configuration.md](./configuration.md#economy); `knight_shops` is `true` or `false`. The
    collector earns at these under any choice saved on a wall's Economy tab, and the page shows
    them as the household's default there.

  This collector writes only the values above. The page ignores a value it does not know and
  uses its own default in its place, so a later collector can offer more. A page from before
  `scenes` leaves that object alone. A file from a collector older than this section has no
  `defaults`, and the page then uses its own defaults throughout; one from a collector older than
  `scenes` has the other three, and the page plays each condition in its own scene. A page from
  before worlds ignores `world`, the part keys, `items` and `devices` as keys it does not know,
  and a long name in `quiet.scenes` or `scenes` as a value it does not know; a page from before
  other worlds could be drawn ignores a long name in `build`, `skin`, `hair`, `tabard` and
  `plume` the same way, and a page from before parts could be mixed on the screen one in
  `monarch_skin`, `monarch_hair`, `monarch_robe` and `pet_coat`. A page from before the weather
  ignores `display.lightning` as a key it does not know, a page from before the readings
  `display.temperature`, and a page from before the seasons `display.seasons`. A page from before
  the realm ignores `economy` as a key it does not know,
  and a file from a collector before it has the other four.

- **`config`** says which settings the collector is using, for the bundled server's admin page:
  - `admin`: the version of the admin page's `admin.json` laid over `config.toml` (20 hex
    characters), or `null` when none is.
  - `at`: when these settings were taken up, at start or at the poll that took up the last change,
    as a UTC timestamp.
  - `problems`: the problems of the last change the collector looked at, in the words of
    `check-config`, empty when it went in cleanly. A credential the settings need and the
    environment lacks is listed here while the settings are in use, that source failing, and so
    is each provider file that was left out (`providers/myflix.toml: ...`).
  - `refused`: present only when the last change looked at was not taken up, and then the
    version of `admin.json` that was refused, or `null` when the change was to `config.toml` or
    the provider files alone; `admin` and `at` still describe the settings in use, and `problems` says why.

  The page ignores `config`. A file from a collector older than the admin page has no `config`.
  [collector.md](./collector.md#taking-up-a-change) says when the collector takes up a change.

- **`analytics`** says whether the collector's usage counts are on: `{ "on": true }`, or
  `{ "on": false }` unless `KW_ANALYTICS` in `.env` is `on`
  ([configuration.md](./configuration.md#usage-counts)). It is an object with `on` alone. The
  settings screen's Status page shows it, read only; nothing on the page changes it. The
  collector writes it whenever it runs from its command line, `--once` included, though only its
  loop sends; a runner made in code with no word on it, as the collector's own tests make, leaves
  it out, and so does a collector from before the counts. A page shows "not known" without it.

- **`realm`** is the knight's purse and shop, kept by the collector in its realm file
  ([collector.md](./collector.md#the-realm)). The collector writes it whenever it runs from its
  command line, `--once` included, though only its loop earns and buys; a runner made in code
  with none, as most of the collector's own tests make, leaves it out, and so does a collector
  from before the realm. It takes one of three forms.

  With the realm on and its file in use, every field below:
  - `on`: `true`. `open`: whether everything is free to place (`[realm] open`), the stores open.
  - `purse`: the whole crowns in the purse. `earned`: every crown ever earned, spent or not.
  - `rate`: the wage an hour now, in whole crowns, before any bounty: the wage for what the knight
    is doing (on patrol, at work, asleep), the devices on watch and the speed. A bounty is coins
    as it falls, never part of the rate.
  - `ledger`: two figures as text, formatted by the collector. `rate` is the rate in at most six
    characters: `+14/h` up to `+999/h`, then `+1k/h` to `+99k/h`. The page shows it on the tally
    ([scenes.md](./scenes.md#the-tally)), under the purse, which it writes itself from `purse`.
    `total` is the purse in at most five characters: `412`, `9,999`, `48.1k`, `100k`, `240k`,
    `1.4M`, `100M`; a total that rounds up to 100.0 takes the next form, so 99,950 is `100k`. It
    stays in the file for pages of 0.7, and no later page reads it.
  - `renown`: `score`, ten for each full day on watch and one for each fault fixed, never spent,
    with its two counts, `days` and `fixes`.
  - `owned`: the long names of every item bought, `"<pack>/<id>"`, in the order bought: the
    decorations and the home upgrades alike, such as `kw.medieval/home.palisade`.
  - `knight`: where the knight placed what it bought, by world (`medieval`, or a world's long
    name), then scene, then decor place: `{ "medieval": { "camp": { "decor2":
    "kw.medieval/tankard" } } }`. The owner's own placements on the Decorate page, in the shared
    settings' `keep`, come first; the page draws the knight's where the owner has placed nothing.
  - `wish`: the item the knight is saving for, `{ "item": "<pack>/<id>", "price": 600 }`, the
    head of the wish list with its price, a decoration or an upgrade; `null` when the list is
    empty, `knight_shops` is off or everything is open.
  - `today`: the crowns earned this local day, `crowns`, and the wages among them, `wages`.
  - `orders`: the answers to the owner's last orders from a wall, newest first, at most eight,
    each `{ "id": "<32 hex>", "result": ... }`. `result` is `bought`; `short`, the purse did not
    cover it; `owned`, it was owned already; `unknown`, no loaded pack sells it; `needs`, an upgrade
    that waits on another not owned yet (its `after`, or the upgrade that opens its scene); `open`,
    everything is free to place and nothing is bought; or `off`, the realm was off when the order
    came. The server drops an order from its file once it is answered here.
  - `admin`: the answer to the admin page's last restore or reset of the realm, or `null` when
    none has been applied since the file was started. `{ "id": "<32 hex>", "ok": true }` once the
    action of that id is applied, or `{ "id": ..., "ok": false, "reason": "..." }`, the reason in
    at most 200 characters, when it was refused (a restored file the collector would not take, or
    a file it could not write). The page shows "Waiting for the collector" until its id appears.
  - `problem`: `null`, or one line for the admin page and the Status page when the realm file
    was damaged at start: "The realm file was damaged and was set aside; started from
    yesterday's copy." or "... started afresh."
  - `bestiary`: the creatures the household has met and the milestones it has not reached, an
    object of three fields ([collector.md](./collector.md#the-bestiary) says what counts).
    - `since`: when counting began.
    - `met`: one entry a creature met, in the order `goblin`, `fly`, `rat`, `ghost`, `troll`,
      `crow`: `{ "id", "first", "count" }`, the first sighting and how many there have been (for the
      goblin the bans, for the fly the adverts blocked), from 1. A creature not met is left out.
    - `ahead`: every milestone not earned yet, in the order of the table in collector.md:
      `{ "id", "have", "of", "reach" }`, how far it has come, the figure it is earned at, and
      whether any source in use could bring it. `have` is always below `of`.
  - `trophies`: the milestones earned, in the order earned, each `{ "id", "at" }`, at most
    thirteen. With `ahead` they are always all thirteen. A trophy leaves only by a restore or a
    reset.

  The page stands the lectern in the house while a `bestiary` is there and the tally has figures to
  show, its book filled by the number of entries in `met`, and hangs the trophies in their order
  ([world-loading.md](./world-loading.md#the-trophies)). It reads each field alone: an entry whose id
  it does not know is left out, and a `bestiary` or a `trophies` of the wrong type counts as none. The
  settings screen's Bestiary tab lists all of both, `ahead` in the order of the milestones whatever
  order the file has, and gives an entry whose `reach` is `false` the reason in place of its count
  ([display.md](./display.md#the-realm)). A trophy that joins the list while a page is open is hung in
  front of the household; those a page reads first hang already.

  With the realm on and its file left alone, `{ "on": true, "open": false, "problem": "The realm
  file is from a newer Knightwatcher and was left as it is.", "admin": null }`: the file is from
  a newer release and nothing is earned or bought until it is replaced, which a restore or a
  reset from the admin page does; `admin` is then their answer, as above. `--once` writes the same form with "The
  realm file is damaged; the collector sets it aside when it runs." for a damaged file, since it
  writes no realm file.

  With the realm off (`[realm] enabled = false`), `{ "on": false, "owned": [...], "knight": {...},
  "trophies": [...] }`, the three as above, since what is owned or earned stays where it hangs.
  All three are there or none is: `{ "on": false }` is a realm file that is missing, damaged or from
  a newer release. A file from before the bestiary gives an empty `trophies`. `orders` is beside
  them while an order made meanwhile is answered `off`.

  A page from before the realm ignores `realm`: no tally, no shop, and the knight's
  items do not show. A page from the realm reads a file without it as the realm off, with nothing
  owned. `owned` and `knight` with the realm off came after 0.7.0, without a change of schema: a page
  of 0.7.0 ignores them, and a collector of 0.7.0 does not write them, so with either one the items
  bought are not drawn while the realm is off. `bestiary`, `trophies` and the `fifths` of `disk_full`
  came after 0.7.1, in the same way: a page that does not know them ignores them, and a collector
  of 0.7.1 writes none of them, so the wall shows no lectern, no trophies and one rat, and keeps the realm file's section as it finds it.

- **`seasons`** lists the seasons on today, at most eleven, each once, the first the one to show
  ([collector.md](./collector.md#seasons)). Each is an object of three fields, and a date of the
  household's own has a fourth:
  - `id`: one of `midwinter`, `halloween`, `anniversary`, `household`, `valentine`, `stpatrick`,
    `blossom`, `pride`, `solstice`, `harvest` and `bonfire`, the seasons the page lays a world's
    decorations for (`SEASONS` in `collector/seasons.py`).
  - `from` and `to`: the season's first and last day, both included, as `YYYY-MM-DD`, in the
    collector's timezone (`collector.timezone`). Today, in that timezone, lies between them, and
    `from` is never after `to`. For `household` and `anniversary` both are today.
  - `name`: on a `household` entry alone, and always there: what the household calls the date, such
    as "Ada's birthday", 1 to 24 characters with no control character and no space at either end.
    On a birthday in December the list is
    `[{ "id": "household", "from": "2026-12-20", "to": "2026-12-20", "name": "Ada's birthday" },
    { "id": "midwinter", "from": "2026-12-01", "to": "2027-01-01" }]`.

  The collector writes it in every file, an empty list when no season is on, and it changes at the
  first poll after local midnight. It is written whether the realm is on or off, since nothing in a
  season is owned or bought. When more than one is on, the household's own date comes first, then
  the anniversary of the knight's first day on watch, then the year's, the one that began latest
  first. A page shows what the list says and compares no dates of its own in live mode; `from` and
  `to` are for its words. Of the household's dates, the file holds today's name alone, and only for
  that day: the list of them stays in the bundled server's settings
  ([server.md](./server.md#get-apisettings)). `name`, and every season but Midwinter, came after
  0.10.0 without a change of schema: a page of 0.10.0 ignores `name` and lays the first entry its
  world lays out, so it still shows Midwinter with another season before it. A page from before the
  seasons ignores the key, and a file from a collector before them has none, which reads as no
  season on.

## Under strain across versions

Under strain replaced Running hot (`cpu_hot`) and Memory tight (`memory_tight`) without a change
of schema, so a collector and a page on either side of it work together:

| Collector | Page | What the wall shows |
|---|---|---|
| with Under strain | from before | `cpu_hot` acted as Running hot, in its chosen scene, with the new words; never bloated |
| from before | with Under strain | `cpu_hot` trained as before; `memory_tight` acted as Under strain on memory, trained and bloated in `cpu_hot`'s scene, with the old collector's words |
| with Under strain, and an old `config.toml` | any | the old settings read as the new ones, with a warning ([configuration.md](./configuration.md#removed-settings)) |

The page goes out first, as [display.md](./display.md#deploying) says.

## The readings across versions

The temperature, rain on the way and the readings of `[[sources.json]]` were added without a
change of schema:

| Collector | Page | What the wall shows |
|---|---|---|
| with the readings | from before them | the sky as before, `temp_c` and `rain` ignored; a quiet line holding a part the page has no words for (`rain`, `snow`, `sleet` or `reading`) shown as the collector's `quiet_line`, readings included; otherwise the parts in their new order, `backup` before `up` |
| from before them | any | no temperature, no rain on the way and no readings; `quiet_parts` in the old order, `up` before `backup`, joined as given |

The most readings a file holds rose from two to four, again without a change of schema: every page
reads up to 16 parts of `quiet_parts`, whatever their kinds, so a third or fourth `reading` is one
more part. Today's page fits them on its readings line. A page of 0.12.0 to 0.13.0, whose day line
holds the readings, shows the date, the sun and every reading when they all fit, and otherwise the
date and the sun with the first reading alone, then the date with it. A page from before 0.12.0
drops whole parts from the end of its quiet line, as it does with two. A file from a collector
before the change holds two at most, which every page shows as before.

## The calm screen across versions

`spells` and the display setting `server_details` were added without a change of schema, and
`quiet_line` and `quiet_parts` are as they were:

| Collector | Page | What the wall shows |
|---|---|---|
| with `spells` | from before the calm screen | as before: `spells` is a key it ignores, and `server_details` a setting it ignores |
| from before `spells` | with the calm screen | the calm lines; in the readout a later rain from `rain`, no `UNTIL` and no `RAIN LIKELY` |
| from before the readings | with the calm screen | the date and the sun; no temperature and no rain on the way |
| from before `quiet_parts` | with the calm screen | the date and the sun, and no readings; with Server details on, `quiet_line` whole |

A server from before the setting leaves the saved key out, with a line in its log
([server.md](./server.md#the-settings-store)), so going back a version is safe. The page goes out first, as
[display.md](./display.md#deploying) says.

## Who decides what

The collector decides whether a condition is true, including how long something must last before
it counts, and writes the words. The page decides which scene and which state of the knight a
condition maps to, and nothing else; `defaults.scenes` only asks it for another scene, and the page
grants that where the scene can act the condition. Thresholds and durations are the collector's
configuration.

The calm screen, the captions and the clock's corner are the places the page may choose words of
its own, from `quiet_parts`, an event's `parts` and `facts.weather`. Even then the collector formats
every number and time, in its own time zone, and the page only picks the words around them and
joins them. There are two exceptions. The temperature under the clock, which the page rounds and
converts, since its unit is each display's choice. And the calm screen's weather and day lines,
whose times and date the page writes in the display's own zone and 12 or 24-hour clock, from the
UTC timestamps of `facts.weather`, since they stand beside that clock; the corner under a headline
takes its rain from the same reading in the same way, `RAIN 22:00` or `RAIN UNTIL 00:00`. A reading of
`[[sources.json]]` is the household's own text, its value written as the source gives it, and the
collector decides what counts as rain on the way and writes its hour. The detail line of
`streaming` is built on the page from `facts.streams.sessions`, so that it can take each stream in
turn, in the collector's words: the same rule as the collector's `detail`, and no world's words yet.

The realm follows it too. The collector decides what is earned, from the conditions and events it
writes in the same file, what is bought and where the knight places it, and writes the rate as the
tally shows it; the page writes the purse in full on the tally, or in a short form from 100,000,
draws the items where the owner's placements and then the knight's put them, and decides nothing
about money. Which creatures have been met, what is counted and which milestones are reached are the
collector's too.

The seasons follow it as well. The collector decides which season is on and its first and last
day, from its own clock in its own timezone, so that a pack cannot disagree with it; the world's
pack decides what each season's decorations are and where they go, and the page lays them.

The weather follows the same split. The collector decides the weather, the wind and the
temperature from the provider's figures, the sun times, and rain on the way; the page decides the
phase, where the sun and the moon stand, the fades, the slow changes (snow lying, the ground wet,
the rainbow) and what each scene shows. Weather never changes a headline, a scene, a condition or
the knight's alert level: the `night` condition stays on the quiet hours.
