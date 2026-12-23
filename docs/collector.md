# The collector

The collector reads the homelab every `interval_s` seconds (10 by default) and writes `state.json`,
the file described in [state.md](./state.md). It is a Python package in `collector/` that uses the
standard library alone, and it runs as a container. Its settings are in
[configuration.md](./configuration.md), and described for the code in
`collector/settings-schema.json`.

## One poll

1. **Read.** Every enabled source that is due is read at once, each in its own thread. A source is
   due when its last read began at least its `every_s` ago (10 seconds for `host`, `ssh`,
   `updates` and `containers`, 60 for `backup` and for each entry of `[[sources.json]]`, 900 for
   `weather`, 30 for the rest), give or take
   a second for the poll's own timing, so a source with an `every_s` below the interval is read at
   every poll. A source with an offset (`Source.jitter_s`, 180 seconds for `weather` and 0 for
   every other) waits that much longer: as each read begins, an offset from 0 to `jitter_s` is
   drawn afresh and added to `every_s` before the next read is due, so installs started together
   drift apart. The first read is always at start.
   The poll waits for its reads until 66 percent of the interval has passed (about 7 seconds at
   the default 10). A read still running then carries on into later polls, and is collected by
   the first poll that finds it finished. It counts as `timed out` once it has run for 66 percent
   of the source's own pace or of the interval, whichever is longer: about 20 seconds for a source
   read every 30 seconds, enough for one that tries two addresses in turn. A read that times out
   is dropped, and the source is not started again while that read is still running, so a source
   that hangs costs one thread and never piles up. Every network call has its own timeout as well
   (`http_timeout_s`).
2. **Observe.** Each source read afresh at this poll turns its reading into events, comparing it
   with the markers it keeps in the memory file. This step runs in the main thread, one source
   after another. Then each source with no reading is asked for the one it holds (`held()`), which
   only the weather gives: its last good reading, kept in the memory file. A held reading is never
   observed.
3. **Judge.** The conditions are judged from the readings, in priority order. Devices
   are judged from their sources' entries in `sources` as well, which say whether a check ran out
   of time.
4. **The realm.** From the conditions and events about to be written, the knight earns, the
   owner's orders are answered, and the knight shops and places what it buys; the realm file is
   written when it is due, and the `realm` section is made (see [The realm](#the-realm)). A
   failure here is logged and leaves the section out of this file; the rest is written as ever.
5. **Write.** The collector builds the state document, checks it against the contract (a
   breach is logged, and the file is still written), and writes it to a temporary name in the
   output folder before renaming it into place. The file is mode 644 so that the web server can
   read it. The memory file is then saved if anything in it changed. Every file also carries
   `defaults`, the settings screen's household defaults, copied unchanged from the `[look]`,
   `[display]`, `[quiet]`, `[scenes]` and `[economy]` tables of `config.toml`, `config`, which
   says which settings are in use (see [Taking up a change](#taking-up-a-change)),
   `analytics`, whether the usage counts are on (see [The usage counts](#the-usage-counts)), and
   `seasons`, the seasons on today (see [Seasons](#seasons)).

Before step 1, the collector looks at whether `config.toml` or the admin page's `admin.json` has
been written since it last read them, and takes up a change between polls.

Between reads a source's last reading stands. It is written to the file and judged at every
poll, but it is not observed again, so it raises no events, and its entry in `sources` keeps the
time of the read it came from. A failed read stands in the same way, and the source is tried
again at its own pace.

A source that fails is marked `ok: false` in `sources` with a short reason, and its `facts`
section is `null`, unless it holds a reading: the weather's section then carries the last good
reading for its location, and `sources` still says why there is no fresh one. The error text
never carries a URL, and any secret value that turns up in it is replaced with `***` before it is
written. Before a source's first read has finished, its
entry says `first read still running`.

### Credentials refused

A service that answers 401, 403 or 429 is not called again for `auth_backoff_s` (20 minutes at
least). AdGuard Home locks an address out of its API for 15 minutes after five bad logins, and
this rule keeps the collector well short of that; Pi-hole answers 429 after more than three
password tries in a second, or when its sessions are all taken. Plex answers 401 for a token it
does not take, wrong or missing, Tracearr 401 for a key it does not take and 403 for one that
is not the owner's, and Jellyfin 401, with no body, for a key it does not take, wrong or missing. Technitium answers HTTP 200 with
the status `invalid-token`, which its provider marks as refused credentials. The pause is kept in the memory
file, so restarting the container does not end it, and `sources` shows when it ends. Credentials
are sent with the first request: urllib's own handler would send one request without them first,
then retry.

## Taking up a change

The settings the collector uses are `config.toml` with what is set on the bundled server's admin
page laid over it: the server keeps that in `admin.json` in its own folder, which `compose.yaml`
mounts read-only in the collector at `/var/lib/knightwatcher-server`
([server.md](./server.md#the-admin-store)). Both are read by the code in `collector/overlay.py` and
`collector/reload.py`, which the server uses too, so the two always agree on what is set.

**At start**, `config.toml` must pass on its own, its credentials included, or the collector does
not start, as it always has; `check-config` checks the same. `admin.json` is then laid over it. When
the result passes, it is used. When it needs a credential that the environment lacks, it is used
all the same, and that source runs and fails at every read with the variable's name
(`KW_SONARR_API_KEY missing`), so a mistake in `.env` stops one source rather than the
display. When it fails for any other reason, the collector runs on `config.toml` alone and says
why in the state file.

**Provider files** of the user's own, in the providers folder beside `config.toml`
([providers.md](./providers.md#your-own-provider-files)), are read with it. A file that fails its
checks is left out and never stops the collector: its problems are logged
(`provider file left out: providers/myflix.toml: ...`) and listed in the state file's
`config.problems`, and a section whose `from` names it runs and fails at every read
(`provider myflix refused; see the settings problems`).

**While it runs**, the collector looks at both files at the start of every poll, by their inode,
size and time, and at the providers folder's files by their name, inode, size and time. With an
interval over a minute it looks every minute as well, and a change starts the next poll at once, so
an interval set too long can be put right without a restart. When any
has changed it reads the folder again and builds the settings again the same way, without
requiring `config.toml` to pass alone, and when they pass it swaps to them between polls:

- a source whose reads would be the same (the same class, settings and collector settings, for a
  source read through a provider the same provider file, and for `host` the same averaging
  windows) keeps its last reading, any read in flight and, for `host`,
  its samples; any other source starts afresh, and one that was taken away is dropped, a read of it
  still running left to finish unseen. A change to the collector's own settings, the interval
  among them, starts every source afresh;
- each condition keeps its state and takes up its new thresholds; one left out of the priority is
  forgotten. The words `streaming` holds through its clearing period keep only what the new
  `show` of `[sources.streams]` lets out, so a name held back from the next file is not in its
  `detail` either;
- each device keeps its record while its name and its check are the same, at its new place
  in the list, and one renamed, given a new check or added starts as after a restart;
- the next poll is scheduled at the new interval.

A change that fails is not taken up: the collector keeps the settings it has and says why. The
output and memory folders change only at a restart, and a change to them is refused while it runs.
Each change taken up or refused is logged (`settings taken up: admin.json 3f9c0d12ab45e6789a0b`,
`settings not taken up: ...`).

The state file's `config` says which settings are in use: the version of `admin.json` laid over
`config.toml`, when they were taken up, the problems of the last change looked at, and `refused`
when that change was not taken up ([state.md](./state.md#fields)). The admin page shows it as "In
use by the collector since".

### Credentials by name

At start the collector writes `credentials.json` beside `state.json`, mode 640: the name of every
credential variable the schema lists and of any other `KW_<SECRET>_<FIELD>` variable in
its environment, each `true` when it holds a value, and nothing else. Never a value.

```json
{"KW_ADGUARD_PASSWORD": true, "KW_ADGUARD_USERNAME": true,
 "KW_RADARR_API_KEY": false, "KW_SONARR_API_KEY": true,
 "KW_TAUTULLI_API_KEY": true}
```

The bundled server reads it to check a change on the admin page and to say which credentials
`.env` holds, and never serves it. The environment does not change while a container runs, so the
file is written once.

## Conditions

Each condition has a cause, judged afresh at every poll. Most become active from the first poll
that shows the cause (`attack`, `disk_full`, `backup_overdue`, `ssh_session`, `updating`,
`streaming`, `night`). The others need it to last:

- `pi_silent` needs the Pi of `[sources.pi]` to have missed every check for `for_s` (three
  minutes by default). A check that ran out of time counts as missed, as it does for every
  device.
- `device_down` needs a device that alerts to have been silent for its own `down_after_s`;
  see [Devices](#devices).
- `container_unhealthy` needs a container unhealthy, restarting or exited with an error for
  `for_s` (three minutes by default), and each container has its own timer. An exit with code 0,
  130 (SIGINT) or 143 (SIGTERM) is a stop that was asked for, not an error: `docker stop` leaves
  143 when the container's main process does not handle the signal. Code 137 (SIGKILL) is an
  error, since the out-of-memory killer leaves it as well as a stop that ran out of time.
- `wan_down` needs `failed_checks` failed internet checks in a row (two by default). A check is a
  fresh read of the `wan` source, so a poll that reuses the last reading does not count, and two
  checks are 30 seconds apart at the default pace.
- `cpu_hot`, Under strain, is judged on averages for each machine and resource, below.
- A generic check, `check:<name>`, needs its test to have held for its own `for_s` (none by
  default); see [Generic checks](#generic-checks).

### Generic checks

Each entry of `[[sources.json]]` ([configuration.md](./configuration.md#generic-checks)) is a
source of its own, `json:<name>`, read at its own pace through the check kind
(`collector/kinds/check.py`): the entry is compiled in memory into a provider file of one GET to
its address, which the engine runs as any other ([Kinds and providers](#kinds-and-providers)). Its
reading says whether its test holds on the value its path found. A path that finds nothing, or
`null`, or an object, or a list for any test but `contains`, fails the read for every test but
`missing`.

An entry with `show` gives the value it found to [the quiet line](#the-quiet-line) as well: its
reading carries `shown`, the template with `{value}` filled as a detail's is (a number as the
source gives it, no unit converted, `true` and `false` as themselves, text cleaned), the whole cut
to 20 characters with an ellipsis. There is no `shown` when the path found nothing, `null`, an
object or a list; with `missing` the reading is shown while the path finds a value. An entry with
`show` and no `test` is a reading alone: it fails its read as a check does (`nothing at
$.power_w`, `an object at $.power_w, where a value is needed`), its entry in `sources` says so,
and it raises no condition, since it has no tracker. At most four enabled entries show a reading,
which `config.toml` holds to.

While the test holds, the check raises a condition of its own, `check:<name>`, through a tracker
of its own with its `for_s` and the common `clear_after_s`. A read that fails, the address
unreachable included, counts as the cause absent, as for every source. The condition borrows
another (`as`, any but `device_down`): it takes that condition's level, and sits straight after it
in the order the conditions are judged and written, checks in their order in `config.toml`, so a
check never outranks the condition it borrows. `config.toml` refuses a check whose borrowed
condition is left out of `conditions.priority`. Its words are its own: `headline` in capitals, cut
to 16, and `detail` with `{value}` filled by the value found (cleaned and cut, a number as Python
writes it, `true` and `false` as themselves), the whole cut to 60. Its entry in `conditions` names
the borrowed condition in `as`. A check reads nothing of what the borrowed condition reads, so one
acted as `attack` leaves `facts.security.attack` alone.

When a change is taken up, a check whose address, path, test, `value`, header, `secret`,
`verify_tls` and `as` stay the same keeps its state, taking up new words, a new `show` and a new
`for_s`; any other change starts it afresh, adding a `test` to a reading alone included, and a
check taken away is forgotten.

### Under strain

`cpu_hot` is Under strain: a watched machine's CPU or memory, averaged over the last `window_s`
seconds (30 by default), is at or above its threshold, `pct` for CPU (85 by default) and
`memory_pct` for memory used (90 by default). It replaced Running hot, whose id it keeps, and
Memory tight (`memory_tight`), which the collector no longer writes; an old `config.toml` is read in
the new terms ([configuration.md](./configuration.md#removed-settings)). The machines are this
host, read from `/proc` and named by `name` in `[sources.host]` (`Host` by default), and those each
entry of `[[sources.usage]]` lists, read from a service through the usage kind
([Machines of [[sources.usage]]](#machines-of-sourcesusage)). A machine may set thresholds of its
own, `cpu_pct` and `memory_pct`, in `[sources.host]` for this host and on its entry in `machines`
for the others;
each replaces the condition's for that machine alone.

Each pair of machine and resource has its own record. A pair is raised at the first poll whose
average is at or past its threshold, stays raised while the average is at or past the threshold
less `band` (5 points by default), and clears once it has been below that for `clear_after_s`,
the common hold of every condition. With the defaults, memory is raised at 90.0%, stays up while
the average is 85.0% or more, and clears 30 seconds after it falls below 85.0%, so a host that
hovers around the threshold does not raise and clear over and over with its `since` starting
afresh. A machine that was not read at a poll has no average, which counts as the cause absent,
so a failed read never holds the condition up. The condition is up while any pair is, and its
entry lists every machine under strain in `machines`, in the order each was first raised
([state.md](./state.md#fields)). A held pair keeps the figure it last had while it counted, and a
machine not read keeps what was last read of it, so the words stand while a failed read is held
through its clearing period.

A spike of a few seconds moves a 30-second average little, so it raises nothing, while a CPU
pinned for 30 seconds raises `cpu_hot` on the poll that completes the window. A brief dip keeps
the condition up as long as the average stays within the band. `disk_full` is a level and is
judged on the latest reading; its `fifths` ([state.md](./state.md#fields)) says how far the disk it
names has come from the threshold to full.

The host source keeps the samples behind these averages: the time, the busy and total CPU
jiffies, and the available memory. It keeps enough for the window and one more read. The window
is measured from its base sample, the oldest one no older than the window (a second's slack allows
for a poll that starts late). CPU is the difference in jiffies between the base and the latest
sample, which makes it exact however the samples are spaced; it counts all but idle and iowait,
and guest time once. Memory used is `MemTotal` less `MemAvailable`, as a percent of `MemTotal`:
the mean of the samples after the base, each weighted by the time since the one before it. If the
host is read less often than the window is long, the window reaches back to the previous read
instead.

After a start there is no history, and none after a gap in the host's reads longer than the
history it keeps. The first read then takes a half-second CPU sample, and the averages cover
whatever has been seen since: half a second at the first poll, ten
and a half at the second, and so on until the window is full. A pair can be raised from the
history there is, as long as the average over it is past the threshold.

A pair's `since` is the start of the window at the poll that raised it, and the entry's is the
earliest of its pairs'. The words count from it, and name the machine:

| Case | Headline | Detail |
|---|---|---|
| the host's CPU | `HOST CPU 97%` | `97% for 2 min · memory 61% · load 14.2` |
| the host's memory | `HOST MEMORY 93%` | `93% for 12 min · CPU 41% · load 3.1` |
| `MEMORY` would cut the name | `BUILDBOX MEM 93%` | `93% for 12 min · CPU 41%` |
| a name too long even then | `GATEHOU… MEM 93%` | `Gatehouse server · 93% for 12 min · CPU 41%` |
| both resources on one machine | `NAS UNDER STRAIN` | `memory 93% and CPU 97% for 12 min` |
| both, a name that does not fit beside `UNDER STRAIN` | `UNDER STRAIN` | `Host memory 93% and CPU 97% for 12 min · load 3.1` |
| several machines | `3 UNDER STRAIN` | `NAS memory 93%, Server CPU 97%, Buildbox CPU 91%` |
| several, names too long | `6 UNDER STRAIN` | `Gatehouse server memory 93%, Buildbox CPU 91% +4` |

The headline gives the average as a whole percent. The detail gives the held time, then the
machine's other resource when it was read, then the load for this host alone. A name that does
not fit the headline is cut with an ellipsis and given whole at the start of the detail, as for
`device_down`. Beside `UNDER STRAIN` only three characters fit, and there the name is never cut:
a longer one, the host's default `Host` among them, leaves the headline `UNDER STRAIN` alone and
starts the detail. Several machines are named in the order they
were raised while they fit in 60 characters, with `+N` for the rest. After a start the time
reads at least `1 s`. `facts.host.cpu_pct` is the CPU average over the window;
`facts.host.mem_pct` is the latest reading of memory used.

Memory is judged by `MemAvailable` and never by swap, which a busy host can keep full for
weeks without being short of memory.

When a change is taken up, each pair keeps its record and takes up the new thresholds, band and
name; a pair whose new threshold less the band is above its average is held and cleared as any
other. A `[[sources.usage]]` entry whose settings changed is a new source, as every source is: its
readings start again, and until its first read its machines count as not read. Left out of
`conditions.priority`, the condition forgets its pairs, and starts afresh if it comes back.

### Machines of [[sources.usage]]

Each entry of `[[sources.usage]]` ([configuration.md](./configuration.md#machines-under-strain)) is
a source of its own, `usage:<name>`, read at its own pace (every 30 seconds by default) through the
usage kind (`collector/kinds/usage.py`): a provider file of the kind (`prometheus`,
`prometheus_basic`, `beszel`, `glances` and `glances_basic` are built in), or with `from = "json"` the
generic source, which is compiled in memory into a provider file of one GET to the entry's address,
as a check of `[[sources.json]]` is, its `cpu` and `memory` paths filling one machine. A provider
gives, for CPU and for memory, one item for each machine it reads: the figure in percent (a
number, or text holding one, as Prometheus sends it), and for a provider that reads several
machines the machine's key in the service, `machine`, matched against the `id` of each machine the
entry lists.

The kind reads each figure as a percentage: `NaN`, an infinity or a value below 0 is no reading,
and a value over 100 is taken as 100. It keeps each listed machine's readings in the running
process alone, never in the memory file, pruned to the window and one read, and gives each machine
the time-weighted mean of the readings in its window, as the host source gives this host's memory:
the entry's own `window_s`, or `conditions.cpu_hot.window_s`. A figure from a service is itself an
average over the service's own span, so a machine's window is never shorter than that. A
machine's `since` is the start of its window at the read that raised it, at least a second back.

A machine the reply gives that the entry does not list is ignored, and its key is written nowhere.
A listed machine the reply leaves out, for both resources, has no reading at that read, which counts
as the cause absent: the read is still ok, and its entry in the state file's `sources` says so in
`error`, `no reading for NAS`, so that the status page shows a mistyped `id`. A read that fails gives
every machine of the entry no reading, so a dead source never holds Under strain up. A provider
that gives `machine` on some items and not on others, and an entry whose machines have `id`s for a
provider that reads one machine or none for one that reads several, fail their reads with a message
saying so. Between reads the last reading stands, as for every source, so a machine read every 30
seconds is judged on the same averages at the polls between.

A machine whose name is a device's name, ignoring case, is tied to it: its entry in `machines`
gives the device's place in `facts.devices.list`, as this host's does.

### SSH sessions

`ssh_session` is raised when a new SSH session appears. A session is one terminal someone has open
over SSH, identified by its process and its terminal's name. The cause is present while at least
`min_sessions` sessions are open and one of them was first seen less than `show_for_s` ago (ten
minutes by default), so a second new session extends the time. A session that closes early ends
the cause at once. The first reading after the collector starts takes every session already open
as old, so a restart raises nothing, and a poll where the source cannot be read leaves the record
of sessions as it was. With `show_for_s` at 0 the condition is up for as long as `min_sessions`
sessions are open.

Terminals are counted, and not connections, because a mounted folder, a remote editor and a
script's one command each hold a connection too, and a client that closes its connection when idle
and opens another comes from a new port each time, which would be a new session each time.
OpenSSH puts what each connection is for in the title of the process that serves it:
`sshd-session: admin@pts/0` for a terminal (`sshd:` before OpenSSH 9.8), `admin@notty` for a
command or a file transfer. The source reads the name of every process and the title of those
named `sshd` alone. A program that opens a terminal over SSH counts, whoever started it, and a
remote editor whose terminals run inside its own connection does not.

Three limits follow from the titles carrying no address:

- The addresses are named, in the words and in `facts.ssh.sources`, only while every connection to
  `port` is from one address. Otherwise the detail is the count alone.
- `ignore_sources` leaves out a terminal only while everyone connected is in one of its ranges.
  While someone else is connected too, a terminal from an ignored address is counted.
- A terminal is counted while someone is connected to `port`, whichever OpenSSH server of the
  machine it belongs to, one in a container included, and under the address of whoever is
  connected to `port`.

With `count = "connections"` a session is instead one established connection to `port`, identified
by its remote address and port, whatever it is for. The source does the same by itself when it
finds no process of OpenSSH's, as with another SSH server or a `/proc` mounted to hide other users'
processes. It then counts the connections to `port`, not sessions of `sshd` as such, so with a
`port` that another service listens on, such as a web server's, that service's visitors are listed
and raise the condition as SSH sessions. When what is counted changes while sessions are open, the
sessions open at the first reading after it are taken as old.

### Clearing

A condition clears once its cause has been absent for `clear_after_s` seconds (30 by default),
counted from the first poll that found it absent. While it is held it keeps the words it last
had, and a cause that returns in that time keeps it up with its first `since`. A source that
cannot be read counts as the cause being absent, so a dead source cannot hold a condition up
indefinitely; the per-container timers are kept through a failed read. Devices are the
exception: a check that ran out of time counts as no answer, since a machine that cannot answer
in time has not answered. `night` is held the same
way, so it shows for up to `clear_after_s` past the end of the quiet hours.

### Devices

Each device (see [configuration.md](./configuration.md#devices)) is a source of its
own, `device:<name>`, read at the device's own `every_s`, and the Pi of `[sources.pi]` is one too,
under its old name `pi`. The runner gives each the same pace, time limit and carry-over as any
other source, so a check that hangs costs that device's reading and nothing else. A device's
source never fails: anything that goes wrong inside its check is no answer.

At every poll each device is judged from its last reading:

- An answer makes it `up` at once and ends its silence.
- A silence starts at the first poll that finds no answer, a check that ran out of time
  included, and the device is `down` once the silence has lasted its `down_after_s`. A device that
  has answered and has been silent for less is still `up`.
- Until it first answers or is judged down, it is `unknown`: nothing is known of it before its
  first check finishes, and a device that has never answered is not judged until its silence is
  long enough.
- A clock that goes back starts the silence again from the new time.

Nothing of this is kept in the memory file, so after a restart every device is `unknown` again
and its silence is counted afresh.

`device_down` is raised while at least one device with `alert = true` is down, the Pi of
`[sources.pi]` aside, which raises `pi_silent` as before. One condition covers them all, as
`container_unhealthy` covers every sick container, so the badge counts it once. Its `since` is
the start of the earliest silence when it was raised, and it clears `clear_after_s` after the
last of them answers. A device with `alert = false` is `down` in `facts.devices` and raises nothing.

The headline is the name and a word for the kind: `SILENT` for `pi`, `DARK` for `camera`, and
`DOWN` for `machine`, `vm` and any other kind.

| Case | Headline | Detail |
|---|---|---|
| a machine that answered, then went silent | `NAS DOWN` | `no answer for 6 min` |
| a camera | `GATE CAM DARK` | `no answer for 12 min` |
| a `[[device]]` of kind `pi` | `PI SILENT` | `no answer for 3 min` |
| any kind, never answered since the start | `NAS DOWN` | `not answered since the collector started 5 min ago` |
| any kind, added, renamed or given a new check while the collector runs, never answered since | `NAS DOWN` | `not answered since it was set up 5 min ago` |
| a name too long for the headline | `GATEHOUSE… DARK` | `Gatehouse camera · no answer for 12 min` |
| the same, never answered | `GATEHOUSE… DARK` | `Gatehouse camera · not answered in 5 min since start` |
| the same, set up while the collector runs | `GATEHOUSE… DARK` | `Gatehouse camera · not answered in 5 min since set up` |
| several down | `3 DOWN` | `NAS, Gate cam, Buildbox` |
| several, names too long | `6 DOWN` | `Back garden cam 0, Back garden cam 1, Back garden cam 2 +3` |

A device that has never answered is more often a wrong address or a closed port than a machine
that died, and its detail says so. With several, the names are in the order their silences
began, joined while they fit in 60 characters, with `+N` for the rest. The condition also carries
`devices`, their positions in `facts.devices.list` in that same order, so that the page can find
them ([state.md](./state.md#fields)).

### Attacks

The attack signal is a ban in one of the configured jails (`sshd` by default) within the attack
window (`window_s`, ten minutes by default), or at least `bans` bans in that window.

The security kind (`kinds/security.py`) works everything out from the list of bans its provider
gives, fail2ban's database by default, at every read: the bans of the last 24 hours, those in the
window, whether one of those is in a watched jail, and the ban the words name (the newest in a
watched jail inside the window, else the newest). A ban that arrives between two reads is counted
even when it would have aged out by the next, a watched jail's ban that is not the very last ban
still raises the condition, and a ban lifted by hand (its rows deleted) leaves the count. The words
are `UNDER ATTACK` with `sshd ban from 203.0.113.77 · 3 bans in 10 min`.

The history behind all of this, the host's samples included, is held by the running process
rather than the memory file, and starts again when the collector restarts.

## Events

| Event | Raised when | `count` | `text` |
|---|---|---|---|
| `ad_blocked` | enough blocked queries have built up for at least one fly | the flies, at most 8 unless `fly_every_s` is 0 | empty |
| `ip_banned` | a read of `[sources.security]` finds bans it has not seen, and names the newest | the new bans | `BANNED 203.0.113.77 · sshd` |
| `import` | a new import record appears in the history of Sonarr, Radarr, Lidarr (one for each album) or an entry of `[[sources.imports]]` | 1 each | `IMPORTED · The Gull Ledger S02E04` |
| `backup_done` | the backup log shows a completion newer than the last one seen | 1 | `BACKUP DONE 03:12` |

Every caption is cut to 44 characters, with runs of spaces, tabs and line breaks made one space,
and gives a time in the collector's time zone. Beside it, `ip_banned`, `import` and `backup_done`
carry `parts`: the address and the jail, the title, and the time, each as the caption has it and
cleaned and cut by the same rule. A source returns the raw values with its event and the runner
cleans them, so a caption and its parts never follow different rules. The page can then word the event
in a world's terms without formatting anything itself; see [state.md](./state.md#fields).

Events come only from fresh reads, so a source's pace sets how often it can raise them. When a
source has no markers yet, it records what is already there and raises nothing. The markers, the event sequence number `seq` and the last 20 events are kept in `memory.json` in
the state folder, beside the knight's [first day on watch](#seasons), so `seq` keeps rising across
restarts and anything that happened while the collector was down is raised when it comes back. `at` is the time the collector noticed the
event.

AdGuard Home's blocked count covers a rolling window, so the count can fall when an old hour
leaves it; Pi-hole's covers the last 24 hours and falls each time Pi-hole drops the queries older
than that, every ten minutes. A fall raises nothing and resets the marker, so the blocks of the
read that saw it are not counted.

Technitium DNS Server gives no count that only rises: its freshest figures are the last hour, a
minute a bucket, and the difference of two sums of that sliding hour would miss whatever left it
between the reads. The `technitium` provider gives the minutes themselves (the adblock kind's
`recent` mode), and each read adds the minutes later than the newest one already counted, whose
time is the marker, `recent_at`. A minute counts once 20 seconds have passed since it ended:
Technitium finishes a minute's count up to ten seconds after it ends, and until then shows that
bucket's count from an hour before. So a blocked query brings its flies 20 to 80 seconds after the
minute it falls in began, plus the time to the next read. A marker of the other mode is dropped,
so moving `from` between AdGuard Home and Technitium counts nothing twice, and a marker later than
the collector's clock (the clock went back) is taken as first sight.

The security kind knows a ban by its jail, address and time, since fail2ban can write a ban after
one with a later time, and reuses row numbers after an unban. The keys of the bans it lists are
its markers, kept as `seen` in memory, the newest 2,000 of them; when more are listed, it keeps
the time of the oldest kept as `floor`, and a ban no newer than that is never new.

A fly stands for one helping of the household's normal blocking, so that normal traffic gives a
fly every `fly_every_s` (300 seconds by default) on average and a burst gives a swarm. The
normal rate is read afresh from the service's statistics on every read, AdGuard Home's
`/control/stats` for the `adguard` provider, Pi-hole's `/api/history` for `pihole` and
Technitium's last 24 hours (`LastDay`) for `technitium`: the blocked count (for Technitium, the
sum of those hours) divided by the length of the
statistics window, counted from the first day or hour with any DNS queries to the current one, so
a new install's mostly empty window does not understate it.
One fly is then `rate * fly_every_s` blocked queries, and never fewer than one. Each read's rise
goes into a carry kept in memory; every whole fly's worth in the carry becomes a fly and the
remainder stays for the next read. None of this depends on how often the source is read. An
event carries at most eight flies, and a bigger burst drops the excess rather than queueing it. When the statistics give no rate (the lists missing,
empty, all zero or malformed), a fly is 50 blocked queries. No event is raised until at least
one fly is due. `fly_every_s = 0` restores one fly per blocked query, with `count` the rise.

`blocked_today` counts from local midnight in the collector's time zone. The source keeps the
date and the count in memory and adds each read's rise, starting again from nought when the
date changes. On first sight, or on the first poll after an upgrade from a version that kept no
count, it starts from the service's own figures for today: with buckets of a day, the last one;
with shorter ones, those since local midnight (AdGuard Home's hourly statistics give the hours
since midnight and the current one, Pi-hole's ten-minute slots the slots since midnight and the
current one, Technitium's hourly statistics the hours since midnight without the current one, which
they leave out).

The backup log is rotated by truncation, which leaves it without a completion line for a few
hours each week. The last completion seen is kept in memory and reported until a newer one
appears.

## The quiet line

The quiet line is what a page from before the calm screen shows while all is quiet; today's page
takes its parts for the calm screen instead, the readings for the readings line and the backup, the
containers and the adverts for the third line with Server details on
([display.md](./display.md#the-calm-screen)). It is made of up to nine parts, in this order:

1. `ALL QUIET`;
2. rain on the way (`RAIN 18:00`, `SNOW 16:00` or `SLEET 07:00`, the hour in the collector's time
   zone), while `facts.weather.rain` names one ([Rain on the way](#rain-on-the-way));
3. the readings of `[[sources.json]]`, up to four, each as its `show` makes it (`212W`, `68%
   tank`), in the order of `config.toml`, while its last read found a value to show;
4. the last backup (`backup 03:12`, in the collector's time zone), once a completion is known;
5. the running containers (`29 up`), when the containers source has a reading;
6. the queries blocked today (`4,812 ads blocked`), when the adblock source has a reading.

The line is at most 52 characters, so a large blocked count is shortened (`11.3k ads blocked`,
then `11.3k blocked`), and a part that still does not fit is dropped from the end: the order is
also the order of what is kept, so the counts give way before the backup, the readings and the
rain. `ALL QUIET · RAIN 14:00 · 212W · backup 03:12 · 29 up` is 52 characters, the whole line, so
the blocked count has no room beside it.

The file carries the line whole as `quiet_line` and its parts as `quiet_parts`, every value
formatted as the line has it. Each part the collector has a reading for is in `quiet_parts`,
including one the line had no room for, so a page that words the line in a world's terms does
its own fitting. The line is built from the same parts, so the two always agree.

## Sources

| Source | Module | Reads | Facts |
|---|---|---|---|
| `host` | `host.py` | `/proc/stat`, `/proc/meminfo`, `/proc/loadavg` under `proc_root`, and `statvfs` on each configured disk | `host` |
| `containers` | `containers.py` | `GET /containers/json?all=1` on a read-only Docker API proxy | `containers` |
| `wan` | `wan.py` | each URL in turn until one answers with a 2xx | `wan` |
| `weather` | `weather.py` | one `GET` to Open-Meteo's forecast API, or the address `url` names, for the weather now, the wind, the temperature, the sun times and the next 48 hours' rain at the rounded location ([below](#the-weather)) | `weather` |
| `dns` | `dns.py` | one A query over UDP to the configured server, with a random id, from a socket connected to it so that a reply from another address is dropped | `dns` |
| `backup` | `backup.py` | the tail of the backup log | `backup` |
| `pi` | `devices.py` | a TCP connection to every port at once; a refusal counts as an answer | `pi` |
| `updates` | `updates.py` | the host's lock table, `/proc/locks`, and the command line of each process holding a lock | `updates` |
| `ssh` | `ssh.py` | the terminals OpenSSH has open, from the titles of its processes in the host's `/proc`, and the established connections to `port` in `/proc/1/net/tcp` and `tcp6`, whatever service listens there ([above](#ssh-sessions)) | `ssh` |
| `streams` | the streams kind, `kinds/streams.py`, through its `from` provider, `tautulli` by default | Tautulli's `get_activity`, Plex Media Server's `/status/sessions` with the owner's token, Tracearr's `/api/v2/public/streams` with its API key, or Jellyfin's `/Sessions` with an API key: of each stream its title, and its user's name only when `show` is `names` | `streams` |
| `adblock` | the adblock kind, `kinds/adblock.py`, through its `from` provider, `adguard` by default | AdGuard Home's `/control/stats`, Pi-hole 6's `/api/stats/summary` and `/api/history` through a session, or Technitium's `/api/dashboard/stats/get` for the last hour and the last day, with an API token | `adblock` |
| `security` | the security kind, `kinds/security.py`, through its `from` provider, `fail2ban` (`providers/fail2ban.py`) by default | the `bans` table of fail2ban's SQLite database, read-only | `security` |
| `sonarr`, `radarr`, `lidarr` | the imports kind, `kinds/imports.py`, through the provider of each one's name | the last ten import records in each one's history; for Lidarr, its album records alone (`eventType=8`), so an album is one import | none |
| `imports:<name>` | the imports kind, through the provider its entry of `[[sources.imports]]` names | as its provider reads | none |
| `usage:<name>` | the usage kind, `kinds/usage.py`, through the provider its entry of `[[sources.usage]]` names, or with `from = "json"` the provider it is compiled into | as its provider reads; with `json`, one `GET` to the entry's address, and the figures its `cpu` and `memory` paths find | none; the machines it lists feed `cpu_hot` |
| `json:<name>` | the check kind, `kinds/check.py`, through the provider its entry of `[[sources.json]]` is compiled into | one `GET` to the entry's address, and the first value its path finds | none; the condition `check:<name>` with a `test`, and a part of the quiet line with a `show` |
| `device:<name>` | `devices.py` | a TCP connection to every port at once, or one `GET` to a web address | none; `devices` is built from the conditions |

Modules are in `collector/sources/` unless the table says otherwise.

The `updates` source never opens the maintenance scripts' lock files. Probing a lock with
`flock` could make a script that starts in that instant find its lock taken and skip its run,
and a bind mount of a lock file that does not exist yet makes Docker create a folder in its
place, which would break the script. Reading `/proc/locks` avoids both: a holder is found by
matching its command line against the configured patterns.

### The weather

`[sources.weather]` gives the page the weather and the sun times it draws the sky from, the
temperature now, rain on the way for the quiet line, and the spells of rain, snow or sleet left in
the day ([state.md](./state.md#fields), `facts.weather`). It is off until the table is written, and every
key of it is set in `config.toml` alone: the admin page shows them and cannot change them, and the
collector refuses each of them in `admin.json`, since together they decide where the location goes
([configuration.md](./configuration.md#the-weather)). It reads Open-Meteo, whose free API needs no
key, and reads no provider: one module, `collector/sources/weather.py`.

**The request** is one `GET` through `collector/net.py`, as every source's (no proxy, no redirect,
`User-Agent: knightwatcher` and nothing else of the host, the reply capped and read within
`http_timeout_s`), to the address below, written on one line, its parameters in this order:

```
{url}/v1/forecast?latitude=51.50&longitude=-0.12
  &current=weather_code,wind_speed_10m,temperature_2m
  &hourly=weather_code,precipitation_probability
  &daily=sunrise,sunset,daylight_duration
  &wind_speed_unit=kmh&temperature_unit=celsius&timezone=auto&timeformat=unixtime
  &past_days=1&forecast_days=7&forecast_hours=48
  [&apikey=<KW_WEATHER_API_KEY>]
```

`url` is `https://api.open-meteo.com` by default, with a trailing `/` dropped and a path kept. The
latitude and the longitude are rounded to two decimal places, half away from zero, as the address
is built (51.505 is 51.51, -0.125 is -0.13, -0.004 is 0.00), so the location sent is good to about
a kilometre, and nothing more precise is sent, logged or kept. The key goes in `apikey` only when
`KW_WEATHER_API_KEY` holds one, and is scrubbed from every error as every credential is.
`timezone=auto` divides the days at the location's own midnight, so each day's sunrise and sunset
belong together, and `timeformat=unixtime` gives every time as seconds since the epoch, so the
collector never converts a time zone to read them. `temperature_unit=celsius` is Open-Meteo's
default, written out as the wind's unit is: the collector always asks in degrees Celsius.
`forecast_hours=48` keeps the hourly lists to the 48 hours from the hour now rather than the 192
of the eight days, which is more than the 27 hours rain on the way can need (the next midnight at
most 25 hours away, and a reading used for up to two hours), and leaves the daily lists alone.

**The reply.** Only `current.time`, `current.weather_code`, `current.wind_speed_10m`,
`current.temperature_2m`, the hourly `time`, `weather_code` and `precipitation_probability`, and
the daily `sunrise`, `sunset` and `daylight_duration` are read. A reply that is not JSON fails with
`response is not JSON`; one that lacks a field, gives it the wrong type, or gives daily or hourly
lists of different lengths fails with `reply is not Open-Meteo's`, and so the whole read fails,
sky included. The weather code becomes one of ten states:

| WMO code | State |
|---|---|
| 0, 1 | `clear` |
| 2 | `cloud` |
| 3 | `overcast` |
| 45, 48 | `fog` |
| 51, 53, 55 | `drizzle` |
| 56, 57, 66, 67 (freezing drizzle and freezing rain) | `sleet` |
| 61, 63, 80, 81 | `rain` |
| 65, 82 | `heavy_rain` |
| 71, 73, 75, 77, 85, 86 | `snow` |
| 95, 96, 99 | `thunder` |

Any other code reads `now` as `null`, and the read is ok with the note `weather code 42 not known`.
The wind is rounded half up to a whole km/h, written as `wind_kmh`, and mapped to `calm` (0 to 11),
`breezy` (12 to 38) or `strong` (39 and above); a negative or missing speed fails the read. The
temperature is written as `temp_c`, rounded half away from zero to one decimal place (7.45 is 7.5,
and -0.04 is 0.0, never -0.0), or `null` when Open-Meteo gives `null`; a missing key, a value other
than a number, and one outside -100 to 100 fail the read. Each day's sunrise and sunset are rounded
to the minute. A day whose `daylight_duration` is 0 or at least 86 340 seconds (a minute short of a
whole day) has no sunrise or no sunset, and both are written `null`, since Open-Meteo gives such a
day midnight to midnight; a time out of order fails the read. The request asks for eight days
(yesterday, today and the six after), a reply of up to 16 is accepted, and the first nine are kept.
A day with no sunrise and a day with no sunset are written alike, so under a midnight sun the page
cannot tell the day from a polar night and draws night until the sun sets again, a known limit
([state.md](./state.md#fields)).

**Kept through a restart and an outage.** After every good read, `observe()` keeps the reading in
the source's part of `memory.json`, in the state folder, with the rounded location it is for and
its wet hours (`wet`, [below](#rain-on-the-way)). While
the source has no fresh reading (the first read after a start, a failed or timed-out read, a pause
after a refused key) the runner writes that kept reading, if it is for the location configured now
and still keeps the contract, and nothing otherwise. `sources.weather` meanwhile says why there is
no fresh one. A changed location drops the kept reading rather than show another place's sky. So a
restart draws the right sky from the first file, an outage keeps the sun times for a week, and the
page alone judges how old the weather is. A reading kept by a collector from before the
temperature has six keys; it is taken with `temp_c` and `rain` `null` and no spells, so the first
file after an upgrade still has the sky. One kept from before the spells is taken with none, and
the runner works out rain on the way and the spells again at the next poll. Wet hours that are missing or not as written are taken as none, and
the reading still stands.

| What happens | `sources.weather` | `facts.weather` |
|---|---|---|
| a good read | `ok: true`, `error: ""` | the new reading |
| an unknown code | `ok: true`, `error: "weather code 42 not known"` | the reading, `now` `null` |
| 400 (a bad parameter, or a wrong key on Open-Meteo's paid API) | `ok: false`, `HTTP 400` | the kept reading |
| 401, 403 or 429 (a key refused or missing, an allowance spent) | `ok: false`, `HTTP 429: credentials refused; paused until 14:20`, for `auth_backoff_s` | the kept reading |
| any other status, a timeout, a refused connection, a name not resolved, a TLS error | `ok: false`, `net.py`'s words | the kept reading |
| not JSON, or not Open-Meteo's shape | `ok: false`, `response is not JSON` or `reply is not Open-Meteo's` | the kept reading |

Open-Meteo's own reason for a 400 is not passed on, since it may quote the location. The weather is
read every `every_s` seconds (900 by default, at least 600) plus an offset of up to three minutes
drawn afresh at each read, so that no install waits on Open-Meteo's quarter hours.

#### Rain on the way

`facts.weather.rain` names the first rain, snow or sleet likely in the rest of the collector's
day, and the quiet line carries it as `RAIN 18:00`. It comes from the hourly lists at no extra
request.

**The wet hours.** Open-Meteo gives each hourly step for the hour before its time: the step
written `14:00` is the rain from 13:00 to 14:00. The collector keeps each step as the hour that
starts an hour before it, and keeps only the wet ones, as `[start, kind]`, the start in seconds
since the epoch. An hour is wet when its code is one of precipitation and its
`precipitation_probability` is at least 50 (`RAIN_LIKELY_PCT`), or is `null`: the code says what
falls, from one model run, and the chance, from an ensemble of runs, says whether it is likely,
so a run's stray drizzle at a 2% chance is passed over. A `null` chance leaves the code to decide.
What falls comes from the states the sky uses:

| WMO code | State | Kind | In the quiet line |
|---|---|---|---|
| 51 to 55, 61 to 65, 80 to 82, 95 to 99 | `drizzle`, `rain`, `heavy_rain`, `thunder` | `rain` | `RAIN 18:00` |
| 56, 57, 66, 67 | `sleet` | `sleet` | `SLEET 18:00` |
| 71 to 77, 85, 86 | `snow` | `snow` | `SNOW 18:00` |
| any other, or `null` | | dry | |

An hourly code the table does not know is a dry hour, with no note.

**The rest of the day** runs to the next midnight in the collector's time zone (`[collector]
timezone`), worked out for the day itself, so a day the clocks change has its own length. An hour
counts when it ends after now and starts before that midnight: the hour from 23:00 counts, the
hour from midnight does not. `rain` is the first such wet hour that has not ended, so it names the
hour the rain starts, then, once it has started, the wet hour now (at 13:20, `RAIN 13:00`; at
14:20, with the next hour wet too, `RAIN 14:00`), then after a dry spell the next wet hour, and
nothing once the last wet hour of the day is over. A location in another zone from the collector
shows its hours in the collector's clock, on the half hour for a place such as India seen from
London.

**When there is none.** `rain` is `null` when the reading's `at` is `null`, when it is more than
two hours from now either way (the page's limit for drawing the weather), and when the reading
has no wet hours. The runner works it out afresh at every poll, after the readings are held, so a
fresh reading, the last one reused between reads and a kept one all move on with the clock, and
an outage of more than two hours takes it off the wall when the page stops drawing the weather.

| Now (the reading at 14:00, London in December) | `rain` | In the quiet line |
|---|---|---|
| 13:20 | rain at 13:00 | `RAIN 13:00` |
| 14:59 | rain at 14:00 | `RAIN 14:00` |
| 15:00, the hours to 17:00 dry | sleet at 17:00 | `SLEET 17:00` |
| 18:00, the last wet hour of the day over | `null` | none |
| 00:10 the next day, the last read at 23:55 | snow at 01:00 | `SNOW 01:00` |
| 16:30, no good read since 14:15 | `null` | none |

#### The spells

`facts.weather.spells` gives the page, which words the weather itself, when each wet spell of the
rest of the day starts and ends. It is worked out from the same wet hours as rain on the way, at
the same moment and under the same terms (`spells_of` in `collector/sources/weather.py`), and asks
Open-Meteo for nothing more.

A spell is a run of wet hours with no gap and one kind: rain from 13:00 and 14:00 is one spell,
from 13:00 until 15:00, and rain from 13:00 followed by snow from 14:00 is two, the rain ending as
the snow starts. A spell is written while it has not ended and it starts before the next midnight
in the collector's time zone, as rain on the way is, at most four, in order. `from` is the start of
its first hour, which has passed once the spell is under way, and `until` the end of its last,
which may fall after midnight. An end more than 24 hours from now is not given (`until` `null`),
since a time of day alone would mislead, and no spell is written after one with no end. So the
hour rain on the way names is always inside the first spell, and the contract checks that the two
agree. The list is `[]` whenever `rain` is `null`.

| Now (the London reading of 14:00) | `spells` |
|---|---|
| 13:20 | rain 13:00 until 15:00, sleet 17:00 until 18:00 |
| 15:00, the hours to 17:00 dry | sleet 17:00 until 18:00 |
| 18:00, the last wet hour of the day over | `[]` |
| 00:10 the next day, the last read at 23:55 | snow 01:00 until 02:00 |

The forecast covers 48 hours, so a spell that runs to its end always ends more than a day away and
is written with no end. `quiet_line` and `quiet_parts` do not use the spells and are as they were.

## Kinds and providers

The services the collector reads for streams, blocked queries, bans, imports and other machines'
CPU and memory are each read through a **kind** and a **provider**. A kind is the fixed shape of one sort of reading, written once in
`collector/kinds/`: it owns everything after the service has answered, the cleaning and cutting of
the words, the markers in the memory file, the events and the facts. A provider fills a kind's
shape from one service. The built-in providers are files in `collector/providers/builtin/`, one
for each service: the requests, the login, and paths into the JSON reply mapped onto the kind's
fields. One engine, `collector/providers/engine.py`, runs every file; nothing in a file runs as
code. [providers.md](./providers.md) describes the format. `from` may also name a file of the
user's own in the providers folder, which `collector/providers/__init__.py` reads with the same
checks; such a file may declare settings the section then sets.

A service that a file cannot describe gets a **code adapter**: a `Provider` subclass in
`collector/providers/` returning the same fill, made known with the `@adapter` decorator of
`collector/providers/__init__.py` and listed beside the files. The one adapter is `fail2ban`
(`collector/providers/fail2ban.py`), which reads fail2ban's SQLite database rather than an HTTP
service: it opens the file read-only at every read (SQLite's `mode=ro`, never `immutable`, since
fail2ban writes the file while it is read), runs one query of the `bans` table, and closes it, so
a file fail2ban replaces is read afresh.

| Section | Kind | `from` | Built-in providers |
|---|---|---|---|
| `[sources.streams]` | streams | `tautulli` by default, `plex`, `tracearr`, `jellyfin`, or a file of the user's own | `tautulli`, `plex`, `tracearr`, `jellyfin` |
| `[sources.adblock]` | adblock | `adguard` by default, `pihole`, `technitium`, or a file of the user's own | `adguard`, `pihole`, `technitium` |
| `[sources.security]` | security | `fail2ban` by default, or a file of the user's own | `fail2ban` (a code adapter) |
| `[sources.sonarr]`, `[sources.radarr]`, `[sources.lidarr]` | imports | none: each reads the provider of its own name | `sonarr`, `radarr`, `lidarr` |
| each entry of `[[sources.imports]]` | imports | required, any provider of the kind, a file of the user's own included | `sonarr`, `radarr`, `lidarr` |
| each entry of `[[sources.usage]]` | usage | required: any provider of the kind, a file of the user's own included, or `json`, which compiles the entry into a provider of its own | `prometheus`, `prometheus_basic`, `beszel`, `glances`, `glances_basic` |
| each entry of `[[sources.json]]` | check | none: the entry is compiled into a provider of its own | none |

An entry of a list of tables under `[sources]` is the source `<list>:<name>`, `imports:sonarr-4k`
or `json:nas-temp`: that is its key in the state file's `sources`, in the memory file and in
`--probe`, and the problems of its settings name its place, `sources.imports[0]`. `LISTS` in
`collector/kinds/` names the lists and the kind each reads, and `kind_of()` gives the kind of any
source. A kind gives the provider a source reads with `provider_spec()`: the one its `from` or its
name names, or for the check kind and an entry of `[[sources.usage]]` with `from = "json"`, the
entry compiled, with its `url` cut to the scheme, host and port the compiled path is appended to.

A read that succeeded may still have something to say: a usage source whose reply left out a
listed machine. Its reading carries a note (`Reading.note`), which the runner writes as the
source's `error` beside `ok: true`; every other read that succeeds has an empty `error`.

To the runner each of these sections is a source like any other (`KindSource` in
`collector/sources/__init__.py`), with the same pace, time limit, back-off and status entry. One
read makes the provider's requests in order through `collector/net.py` (direct, no proxy, no
redirect, the reply cut at 4 MiB, `http_timeout_s` each, the certificate of an `https` address
checked unless the section sets `verify_tls = false`), checks each reply, and builds the fill,
reading only the fields the kind allows: for streams, a name is read from the reply only when
`show` is `names`, and nothing of a stream when it is `count`. The fill is held to the kind's
declaration before the kind sees it, so a provider that gives a field of the wrong type, or one
`show` holds back, fails the read with a message naming the field. A refused credential (HTTP 401,
403 or 429, or a reply the provider marks as one) raises the back-off of
[Credentials refused](#credentials-refused). Any other failed check of a reply is an ordinary
failed read, tried again at the source's own pace: Tautulli answers `success` with no
`stream_count` when it cannot reach Plex, and its file fails that read with `Tautulli cannot
reach Plex` rather than show no streams. A source whose provider or provider file changes is
started afresh when a change is taken up, as one whose settings change is.

The streams kind lists the streams in the order they started, so a new stream joins the end and
the others keep their places. Tautulli and Plex give a number that rises as streams start (Plex's
session key, which Tautulli passes on), and the kind sorts by it. Tracearr gives the moment each
stream started, which the kind sorts by in the same way, ties by the stream's id. For a provider
whose service gives neither, as Jellyfin's, the file fills each stream's `key` instead (Jellyfin's
session id), and the kind lists those streams in the order it first saw each key, ties by the key. It keeps that in the running process alone:
never in the memory file, and only for the keys playing at the last read, so a stream that ends
and comes back joins the end, and a restart starts the order afresh.

A provider that logs in by session (`pihole` and `beszel`) logs in with one POST before its first read and
keeps the session's id in the provider instance, in memory alone: it is never logged, never in
the state or memory file, and never in an error. The id goes with every request after, so the
source holds one of the service's sessions however often it is read, used until shortly before its
lifetime runs out (Pi-hole extends a session at each use, so in practice until it is refused). A
401 on a session made at an earlier read drops it and logs in again once, in the same read; a
refused login, or a 401 on a session just made, is refused credentials. The session is ended
with the file's logout when the collector stops (after its last poll, and after `--once`), when a
source is started afresh or taken away as a change is taken up (in the background, so that a slow
service never holds up a poll; a read still in flight ends it as it finishes), and when `--probe`
has read. Only a collector killed without the chance leaves its session to expire on its own
(Pi-hole: 30 minutes after its last use), one of Pi-hole's 16 seats until then.

## The realm

The knight earns crowns for keeping watch, keeps them in a purse, and buys decorations and home
upgrades for the scenes with them (`collector/realm/`). It is on by default; `[realm] enabled = false` in
`config.toml`, or the admin page, turns it off ([configuration.md](./configuration.md#realm)).
Only the loop of `python -m collector` earns, answers and buys: `--once` writes the `realm`
section from the file as it stands and writes no realm file, and `--probe`, `--check-config` and
`--health` do not touch it.

**The realm file** is `realm.json` in the memory folder (`collector.state_dir`), mode 640, apart
from `memory.json` so that a reset of one never touches the other. It holds the purse, in whole
crowns and millionths carried, every crown ever earned, the renown's two counts, every item owned
with when and by whom it was bought (`knight` or `owner`), where the knight placed its items, the
day on watch and what the bounties follow, the day's earnings by earner, the answers to the last 64
orders, and the bestiary (below). Keys it does not know are kept as they are, so a later release can
add to it. It is written whole, to a temporary name and renamed into place: at most once a minute
while only wages and counts accrue, at once after a purchase, an order answered, a placement
dropped, a creature met for the first time or a trophy earned, at the local day's turn, and as the
collector stops cleanly. A crash loses at most a minute of wages and counts. At the
day's turn it is also copied to `realm.yesterday.json` beside it. Each write also copies it to
`realm.json` in the output folder, mode 644, for the admin page's download; it holds no name,
address or credential.

**A file that cannot be used.** At start the file is read and checked (`collector/realm/file.py`). A
field out of its range, such as crowns earned below 0, is mended, that field alone, and logged as
`realm: realm file mended: earned is below 0`. A time or a day has to be one the calendar has:
`2026-13-45T99:99:99Z` is mended as a field that is no time at all is. So an item owned or an answer
with such a time is dropped, and a day on watch or a day's earnings with one starts again. The
bestiary is mended part by part in the same way, and one that cannot be used at all starts again by
itself: whatever is wrong with it, the purse stands. A JSON escape that UTF-8 cannot hold, such as a
lone `\ud800` in a key this version does not know, is written back as the same escape. A file that
is not JSON, not an object, has a field of the wrong type, nests objects and lists more than 64
levels deep (the file as written is five or six; the bestiary is left out of the count) or is larger
than 1 MiB is damaged: it is renamed aside as `realm.damaged-<UTC time>.json`, kept, and the day's
copy is used in its place, or a new realm when that will not do either. A file of a later version
than this collector knows is left exactly as it is, and nothing is earned or bought until it is
replaced. Each says so in `realm.problem` ([state.md](./state.md#fields)) for the admin page and the
Status page.

**Earning** follows the conditions and events of each poll (`collector/realm/earn.py`):

- the wage, for each second since the last poll, at most three intervals of them: `wage` crowns
  an hour, times `work_times` at work and times `sleep_times` asleep, by the level of the first
  condition, plus `device_wage` for each device on watch, up or down alike, all times the speed
  (`preset`: 0.5, 1 or 2). The first poll after a start, or after the realm is turned on again,
  pays no wage, so the time the collector was stopped or the realm off earns nothing;
- a bounty for each goblin banished (`ip_banned`, each address it names), crate delivered
  (`import`), hundred flies (`ad_blocked`, at most 8 flies a read), backup done (`backup_done`),
  update run finished (`updating` clears) and stream finished (the count of streams falls), each
  capped a day: 25 goblins, 10 crates, 600 flies, 4 backups, 4 update runs, 10 streams;
- a fix reward each time a condition at warning or critical clears, at most 20 a day, which also
  adds one to the renown; none at the first poll after a start, which has nothing to compare;
- a day bonus for each full local day the collector ran without a gap between polls longer than
  five minutes or three intervals, whichever is longer, paid at the first poll after the midnight
  that ends it, which also adds ten to the renown. The day the collector starts on never pays.

**A clock put back** keeps the day it had, with its caps and its day on watch, since a box with no
clock battery starts in the past for some minutes. Once the polls have given an earlier date for an
hour on end, the collector takes that date, so a clock that was once far ahead does not hold the
days still until its date comes. The hour is time watched: a gap of the kind that ends a day on
watch starts it again, a poll at the day kept or later ends it, and a restart shorter than such a gap
does neither, as the realm file keeps the seconds in `behind_s`, left out while there are none. With
the date taken, the day's earnings and caps start again from nothing. That day pays no bonus, as the
collector did not watch it from its start, and the next whole day does. A date the clock gives twice
in this way can therefore pay twice, each time for hours that were watched. The realm file is written
at once, with its copy `realm.yesterday.json`, so that the copy does not bring the wrong date back.

The rates are the household's, as the walls' Economy tab shows them: the shared settings' `economy`
in the bundled server's `settings.json`, over `config.toml`'s `[economy]`, over the page's own
defaults in the schema. A value `config.toml`'s checks would refuse is dropped, key by key.
`settings.json` is read again only when it changes. Money never comes from the page: a wall sets
the rates and the wish list, and the collector does the arithmetic.

**The shop** is every decoration of a pack in `web/packs/` at format 1.7 or later that has a
price and is not free in its world (`collector/realm/catalogue.py`); a pack of an older format
sells nothing. The downloaded packs that `out/packs/index.json` names sell too, read by the
page's rules for the index and its files, up to 1 MiB a pack. The collector cannot check a
signature, so it reads their prices unchecked; a wall refuses a pack whose signature fails or that
is over its own limit ([packs.md](./packs.md#limits)), and an item bought from it stays in the
stores, owned but not drawn, until a pack that gives it loads. Both kinds are read once, as the
collector starts, so a new image or a pack added to or taken from `out/packs/` takes effect at the
collector's next start. A decoration that fits a `trophy` place is a trophy: it is earned, and never
sold whatever its pack says.

**Home upgrades** are sold too, from a pack of format 1.11 or later: each entry of its `upgrades`,
by its long name, such as `kw.medieval/home.palisade`, at its `price`. An upgrade is more drawing in
the scene it names, or with `opens` a scene of its own that is bought, such as the tavern. One whose
`after` names another upgrade waits until that one is owned, and so does one in a scene that another
upgrade opens, until that one is owned. A pack before 1.11 sells none, and an upgrade the collector
cannot read (no scene of its pack, no price, an `after` that names no upgrade of its scene, an id a
decoration has too, a second that opens one scene) is left out with a warning. A pack with more
than 16 sells none of them.

The wish list is the shop less what is owned, what is struck (`wishes.off` of the shared settings)
and the upgrades that wait on one not owned yet: first the items of `wishes.order`, in that order,
then the rest by price and then by name. At each poll, after earning:

1. each order in the bundled server's `orders.json` that has not been answered is applied, oldest
   first (`collector/orders.py`), and answered in `realm.orders`: `bought`, `short` when the purse
   does not cover it, `owned`, `unknown` when no pack sells it, `needs` for an upgrade that waits on
   one not owned yet, or `open` while everything is open. An item the owner buys goes to the
   stores, for the owner to place;
2. a placement of the knight's that the owner has taken over on the Decorate page (the place used,
   the item moved or put away) is dropped, and the item goes to the stores for good;
3. the knight buys the head of the wish list once the purse covers it, at most one item a poll,
   unless everything is open, `knight_shops` is off, or a condition at warning or critical is
   active. It places the item in the world in use: the first free place that fits, in the quiet
   scenes in the order they take turns, then a scene that is bought and open, then battlement,
   camp, house, yard, cellar, smithy and court, the same fit as the page's
   (`collector/realm/place.py`). A place the owner has used, or that the world's own layout fills,
   is not free, and a place for trophies takes nothing bought, nor does a place lent to the seasons
   (see [Seasons](#seasons)). A bought scene is open while its upgrade is owned and not put away in
   the keep's `away` of the world in use; one that is not open takes nothing, so the knight never
   places in a scene nobody sees. With no place free the item goes to the stores. An upgrade is
   bought in the same way, one a poll and never during a fault, and is never placed: owning it is
   what draws it.

### The bestiary

The realm also keeps which creatures the household has met, and the trophies of thirteen milestones
(`collector/realm/bestiary.py`). It is worked out at each poll, after the earning, and kept in the
realm file's `bestiary`; `state.json` gives it in `realm.bestiary` and `realm.trophies`
([state.md](./state.md#fields)). The walls show it: the lectern and the trophies in the house, and
the Bestiary tab ([display.md](./display.md#the-realm)). A fault in it is logged and never stops the
earning.

| Creature | What meets it | What is counted |
|---|---|---|
| `goblin` | an `ip_banned` event | each address it names |
| `fly` | `facts.adblock.blocked_today` rising | each advert blocked |
| `rat` | `disk_full` | each spell of it |
| `ghost` | `container_unhealthy`: unhealthy, stuck restarting or failed | each spell of it, however many containers it names |
| `troll` | `attack` | each spell of it |
| `crow` | `wan_down` | each spell of it |

A check of `[[sources.json]]` counts as the condition it borrows, and the two up together are one
spell. Every condition in the list counts, whichever is first.

**Ten minutes apart.** A condition that comes back within ten minutes of clearing is the same
spell. The ten minutes are the time the collector watched it stay away, at most three intervals a
poll, so a restart, a stop of a day or a jump of the clock in the middle of a spell does not start
a new one. A container has to be unwell for `for_s` again after a restart, so with `for_s` above 600
a restart can count a second spell.

**The flies** are the rise of `blocked_today` since the last poll. A figure below the last one has
started again at midnight, so all of it is new. The first figure, and the first after a gap of the
kind that ends a day on watch, are only noted: what was blocked meanwhile is not counted.

| Milestone | Earned when | Needs |
|---|---|---|
| `goblin.1` | the first goblin is met | `security` |
| `stream.1` | a stream plays | `streams` |
| `rats.1` | the first rat is met | `host` with a disk listed, or a check borrowing `disk_full` |
| `ghost.1` | the first ghost is met | `containers`, or a check borrowing `container_unhealthy` |
| `troll.1` | the first troll is met | `security`, or a check borrowing `attack` |
| `crow.1` | the first crow is met | `wan`, or a check borrowing `wan_down` |
| `goblin.100` | 100 goblins | `security` |
| `flies.1m` | 1,000,000 adverts blocked | `adblock` |
| `crates.1000` | 1,000 crates, the `count` of each `import` | `sonarr`, `radarr`, `lidarr` or an entry of `[[sources.imports]]` |
| `backups.500` | 500 backups, the `count` of each `backup_done` | `backup` |
| `backups.year` | 365 days in a row with no backup overdue | `backup` |
| `watch.100` | 100 days in a row on watch | nothing |
| `calm.month` | 30 days in a row with no critical condition | `wan`, `security`, or a check borrowing `attack` or `wan_down` |

Trophies earned at one poll are given in that order. A milestone with no source in use that could
bring it has `reach` false, and what it has counted stays.

**The streaks** count whole days: local days the collector ran through from their start without a
gap between polls longer than five minutes or three intervals, whichever is longer, as for the day
bonus. A day is judged at the first poll of the next one, and the day the collector starts on never
counts. The nights the clocks change are one day each. A clock put back keeps the day it had, and
after an hour of polls at an earlier date that date is taken, by the rule for the day on watch
([The realm](#the-realm)), with the seconds counted in the bestiary's own `behind_s`. The streaks
stay as they are, the date taken is not a whole day and adds to none, and the next whole day counts.

- `watch.100`: a gap puts it to 0 at once.
- `calm.month`: a critical condition puts it to 0 at once, and that day does not count at its own
  midnight either, so the count goes on from the day after. A day counts only if `wan`, `security`
  or the source of a check that borrows `attack` or `wan_down` answered during it.
- `backups.year`: `backup_overdue`, or a check borrowing it, does the same. A day counts only if the
  backup source knew of a finished backup during it. The collector sees a backup that is late; it
  cannot see one that failed and was run again in time.

A day that was not watched whole, or that nothing could judge, neither adds to the last two nor
puts them to 0.

Counting begins at the first poll of a release with the bestiary. Nothing before it counts, though a
condition already up, or a stream already playing, is met then. A collector of 0.7.1 run on the same
file keeps the section as it is and counts nothing.

### The realm off and open

With the realm off nothing is earned, bought or written, and an order from a wall is answered `off`
in `state.json` alone and never applied, even once the realm is on again. What is owned stays where
it hangs: the collector reads the realm file at the first poll with the realm off, and again only
when the file changes, and gives its items, the knight's placements and the trophies in
`realm.owned`, `realm.knight` and `realm.trophies`, so that the walls draw the items still and the
Decorate page moves them. A field out of its range is mended in memory, as at a start, and the file
keeps it. A file that is missing, damaged or from a later version gives none of the three and is left
where it is, set aside only once the realm is on again; `--once` does the same. The bestiary counts
nothing meanwhile, and the time the realm was off is a gap like any other. With everything open
(`[realm] open = true`) earning, renown and the milestones go on, the knight does not shop, and an
order is answered `open`.

### Restore, reset and the log

**Restore and reset.** The admin page's Restore the realm and Reset the realm reach the collector
through `realm-admin.json` in the bundled server's folder, beside `orders.json`: one action, with an
id, `restore` with a whole realm file or `reset` alone (`collector/realm/file.py`). At the next poll
with the realm on, an action whose id is not the realm file's `admin` is applied once, before
earning: the realm file as it stands is copied to `realm.previous.json` in the memory folder, then
the restored file, or an empty realm, is written at once with `admin` set to the id, and the answer
is `realm.admin` in `state.json`, `ok` true, or false with the reason. A restored file is checked as
the realm file is at start, nesting included; one with any problem, even one that would be mended,
is refused whole and the realm left as it was. A reset clears the purse, every crown earned, the
renown, what is owned, the knight's placements, the trophies and the bestiary, and keeps the orders
already answered so that none is applied twice. A restored file brings its own trophies and counts,
the time since it was written a gap; one from before the bestiary has none, so the trophies in use
go. Either one replaces a file of a newer version, and the first poll after pays no wage for the
time before. `realm.previous.json` is one step of undo: to go back, restore it from the admin page.
An action made while the realm is off waits until it is on; `--once` applies none.

**The log** says what the realm did, at info, in lines a replay of the day can be built from
(`tools/realm-sim.py --replay`):

```
realm: watching conditions=container_unhealthy:warning devices=4 streams=1
realm: events ip_banned 1, ad_blocked 3
realm: order 6f1c0b9e2d4a47e88a3e1c5d7b9f0a12 for kw.medieval/birdcage: bought
realm: the knight bought kw.medieval/tankard for 40; placed in camp decor2
realm: the knight bought kw.medieval/home.palisade for 800; up in yard
realm: kw.medieval/tankard in camp decor2 taken by the owner; to the stores
realm: a new day, 2026-12-24; renown 33
realm: the clock went back; the day is now 2026-12-23
realm: met the ghost for the first time
realm: trophy earned: ghost.1
realm: reset from the admin page applied (c03e5a71f9d24b6c8e0a2b4d6f8a1c3e); the file before is in realm.previous.json
```

`watching` is written each time the conditions, the devices on watch or the streams change, and
`events` at each poll with an event that pays. A warning says when `settings.json` or `orders.json`
cannot be read, an order in it is malformed, the realm file cannot be written, or an action in
`realm-admin.json` cannot be read or is refused, or, with the realm off, that the realm file is
damaged or from a later version.

## Seasons

A season is a set of decorations a world lends the household for a few days a year. The world's
pack says what they are and where each goes; the collector says which season is on
(`collector/seasons.py`), and writes it at every poll as `seasons`, each season on today with its
first and last day, both included ([state.md](./state.md#fields)). The dates are the collector's
alone, so a pack cannot disagree with them.

The day is the collector's local date, in `collector.timezone` (UTC unless it is set), so the list
changes at the first poll after local midnight. Nine seasons come round with the year, each from its
first day to its last, both included:

| Season | Id | North | South |
|---|---|---|---|
| Valentine's Day | `valentine` | 10 to 14 February | the same |
| St Patrick's Day | `stpatrick` | 13 to 17 March | the same |
| the blossom | `blossom` | 1 to 30 April | 1 to 31 October |
| Pride Month | `pride` | 1 to 30 June | the same |
| midsummer | `solstice` | 18 to 24 June | 18 to 24 December |
| the harvest | `harvest` | 20 September to 19 October | 20 March to 19 April |
| Halloween | `halloween` | 24 to 31 October | the same |
| Bonfire Night | `bonfire` | 1 to 5 November | the same |
| Midwinter | `midwinter` | 1 December to 1 January | the same |

So from 1 to 31 December 2026 the file says
`{ "id": "midwinter", "from": "2026-12-01", "to": "2027-01-01" }`, on 1 January 2027 the same, and
on 2 January an empty list. No day is worked out from the sun or the moon: midsummer and the harvest
are fixed spans that hold the solstice and the equinox of every year.

**The hemisphere** is the latitude of `[sources.weather]`: below 0 is the south, and 0, above it or
none at all is the north. It counts with the source off as well (`enabled = false`), so a household
can give its latitude without sending it anywhere, and a latitude out of range in a table that is
off is none. It is used for this alone: it is in no line of the log, not in `state.json` and not in
the usage counts.

**The household's own dates** (`household`) are the shared settings' `dates`
([server.md](./server.md#put-apisettings)), which the bundled server keeps in `settings.json` in its
folder. Each is a name and a day of the year, on for that day alone, with its name beside it in
`seasons`; a date switched off is kept and never on, and of two on one day the first that is on
shows. The collector reads the file again only when it changes, so a date added shows at the next
poll, with the realm on or off. An entry the checks refuse is dropped and the rest kept. With no
bundled server there are none.

**The anniversary** (`anniversary`) is the day the knight first went on watch, each year after the
first and never on the first day itself. The collector keeps that day as `first_day` in
`memory.json`, written at the first poll that finds none and never changed: the local date, or the
day the usage counts' install id was made (`created` in `install.json`) when that is earlier, so an
install from before the record keeps its true first day. `--once` writes it as the loop does, since
it saves the memory file too. An emptied memory folder starts it again. `dates.since` in the shared
settings, when it is set, is the day used in its place; one later than today gives no anniversary.

A date of the household's own, or a first day, of 29 February falls on 28 February in a year
without one.

**Which shows first.** `seasons` lists every season on today, the first the one to show: the
household's own date, then the anniversary, then the year's, the one that began latest first. Any
two of the year's either never meet or one lies wholly inside the other, in both hemispheres
(midsummer inside Pride Month in the north; Halloween inside the blossom and midsummer inside
Midwinter in the south), so the shorter shows while it lasts and the longer comes back after it.

The page keeps the north's dates of the nine for its demo, which has no collector
(`KW.state.seasonsOn`), held to these by one table of dates
(`tests/web/fixtures/seasons.json`).

`seasons` is written whether the realm is on or off, by the loop and by `--once` alike: nothing in
a season is owned, bought or earned. The knight's shopping keeps off a decor place lent to the
seasons (`"lent": true`), which takes a season's decorations alone, since the catalogue leaves such
places out (`collector/realm/catalogue.py`). The collector does not read a world's seasons, so a
decoration place that a season fills on the page is free to the knight, and what the knight places
there replaces the season's item.

## The usage counts

When the user turns them on, the long-running collector sends the project a heartbeat at start
and every six hours (`collector/heartbeat.py`); [configuration.md](./configuration.md#usage-counts)
says what it holds and how to turn it on and off, and [telemetry.md](./telemetry.md) gives every
field. `KW_ANALYTICS` is read once at start: `on`, trimmed and in any case, means on. Anything else
(`off`, empty, unset or another value) means no heartbeat, no connection and no install id, and one
line in the log, `usage counts off: nothing is sent. KW_ANALYTICS=on in .env turns them on; see
docs/telemetry.md`; a value that is neither `on`, `off` nor empty is first logged as a warning,
`KW_ANALYTICS is neither on nor off, so the usage counts stay off`, without the value. Only the loop of `python -m collector` sends: `--once`, `--probe`,
`--check-config` and `--health` never make a heartbeat or an install id.

**The install id** is a UUID version 4, made once and kept with the time it was made in
`install.json` in the memory folder (`collector.state_dir`), mode 640. A file that is missing or
cannot be read is a first start with the counts on: a new id is made, and one notice is logged at
info that says what is sent, where, and that `KW_ANALYTICS=off` in `.env` stops it. The memory file is not touched.

**The payload** is built at each send from the settings in use, so a change taken up between polls
is in the next one, and held to the receiver's contract (`heartbeat.check`) before it goes; one
that breaks it is not sent, and the collector says why. Its parts:

- the version, from the `version.json` that `server/stamp.py` writes into the image's copy of
  `web/` at build time, the same stamp the page and the server report; a checkout, whose `web/` is
  unstamped, sends `dev`;
- the household look: what the displays saved in the bundled server's `settings.json`, laid over
  `[look]` as the page lays them (a world saved there sets every part at its level), each value
  checked by the config's own rules. A short name of the schema is sent as it is; a long name of a
  pack that ships with the page (`web/packs/`), for a part that pack holds, as the short name it
  stands for (`kw.base/build.b` is `b`, `kw.base/deep` is `deep`) or as its own id with dots made
  underscores (`kw.base/main.longsword` is `main_longsword`); anything else is `custom`. A swatch
  counts only in its own family, so a plume's colour named as a hair is `custom`. The devices' prop
  sets are not sent;
- the sources of `config.sources`: one read by code of its own by its name (`host`, `weather`,
  never the weather's location, address or key), one read
  through a built-in provider as `<kind>:<provider>` (`streams:jellyfin`, `imports:sonarr`), one
  through a provider file of the user's own as `<kind>:custom`. The entries of
  `[[sources.imports]]` and `[[sources.json]]` are counted; an entry of `[[sources.usage]]` is sent
  as `usage:<provider>`, `usage:json` for the generic source and `usage:custom` for a file of the
  user's own, never by its name or its machines'; and the devices are left out;
- the displays: the ids in the bundled server's `displays.json` seen in the last six hours
  (`collector/displays.py`, read from the server's folder, the one `--admin` names);
- the realm: `"on"` or `"off"` from `[realm] enabled`, and the `economy.preset` the collector earns
  at (`slow`, `normal` or `fast`), found as the realm's keeper finds its rates: the shared
  settings' `economy` over `[economy]` over the page's default, so a wall's or the admin page's
  choice counts. The preset is `null` when the realm is off. Nothing about the purse or what was
  bought is sent.

Nothing of the household's dates, the first day on watch or the latitude is in it.

**Sending.** The loop calls the heartbeat between polls; it never waits on the network. The first
send is due at once, after the notice; each attempt makes the next due six hours later, or one
hour later when it failed, after which the six-hour rhythm resumes. A send runs in a thread of its
own, a `POST` through `collector/net.py` (direct, no proxy, no redirect, the certificate checked)
with a 10-second timeout, and a second never starts while one is running. A success is logged at
info with the address; a failure at warning, at most once an hour, with a short reason and never
the payload. Nothing a send does reaches the wall: `state.json` says only whether the counts are
on, as `analytics` ([state.md](./state.md#fields)), and that is written by every run from the
command line, `--once` included.

## Adding a source

A service that a kind already covers needs a provider file, not code. For one host it is a file in
the providers folder ([providers.md](./providers.md#your-own-provider-files)); to ship it with
Knightwatcher, write it in `collector/providers/builtin/`, add it to the `providers` list of `collector/settings-schema.json`
with its credentials in `env`, give it fixtures in `tests/collector/fixtures/providers/<id>/`, and
run `node tools/settings-schema.js`. A new sort of reading is a kind: a module in
`collector/kinds/` with its fill's declaration, `reading` and `observe`, named in `SECTIONS` (or
`LISTS`, for a list of tables) and `KINDS` there. Anything else is a source of its own.

A source is a class in `collector/sources/` with two methods:

```python
class ExampleSource(Source):
    name = "example"      # its key in `sources`
    section = "example"   # its key in `facts`, or None

    def fetch(self, now):
        """Runs in a worker thread. Raise SourceError (or AuthError) on failure."""
        reply = fetch_json(self.settings["url"] + "/status", self.timeout)
        return Reading({"up": reply["ok"]}, {"anything": "the events or conditions need"})

    def observe(self, reading, memory, now):
        """Runs in the main thread after a fresh read. Return events; keep markers in `memory`."""
        return []
```

Two more are optional. `held(memory, now)` returns a reading kept from an earlier read, given while
the source has no fresh one (the first read running, a failed or timed-out read, a pause after
refused credentials), with its status in `sources` left saying why; it is never observed, and
returns `None` unless the source overrides it, as `weather.py` does with the reading `observe` kept
in `memory`. The class attribute `jitter_s` (0 unless set; 180 for the weather) is the most
seconds of an offset drawn afresh as each read begins and added to `every_s` before the next is
due.

Then:

1. Describe its settings in `collector/settings-schema.json`: a `sources.<name>` table with
   `enabled`, `every_s` and its own, each with its type, default, range and help, and
   `"required": true` on any it cannot run without. `collector/config.py` builds
   `SOURCE_DEFAULTS` and `REQUIRED` from the schema. A service that logs in is read through a
   provider, whose file names its credentials (above); each is an entry in `env`, named
   `KW_<SECRET>_<FIELD>`, added to `.env.example` and to the `environment` list in
   `compose.yaml`. A source read by code of its own may read an optional credential: an entry in
   `env` with `"required": false` and the source's default `secret`, which the collector reads
   when it holds a value and goes without, unremarked, when it does not (`OPTIONAL_CREDENTIALS` in
   `collector/config.py`; `KW_WEATHER_API_KEY` is one). Register the class in `build_sources` in
   `collector/sources/__init__.py`.
2. If it brings a new `facts` section or event type, change [state.md](./state.md) and the
   lists in `collector/contract.py` in the same commit. An event type whose caption the page may
   word for itself lists its part names in `EVENT_PARTS` there, and its events carry `parts`.
3. If a condition depends on it, write the cause and the words in `collector/conditions.py`.
4. Test it in `tests/collector/` against invented data. `kw_helpers.py` has a fake `/proc` and
   a local HTTP server.
5. Add its table to `config.example.toml`, run `node tools/settings-schema.js` to write the
   reference in [configuration.md](./configuration.md), and add any notes there by hand.

`fetch` must not touch `memory`, and nothing it returns may hold a secret. Use the helpers in
`collector/net.py`, which set timeouts, refuse redirects and turn failures into short messages.
Their requests go direct, never through a proxy named in the environment, and only to `http`
and `https` addresses. The checks of devices bound the lookup of a name by their timeout;
`fetch` leaves the lookup to urllib, which the timeout does not cover, so a source whose
resolver hangs is caught only by the poll's limit on the read. An address avoids the lookup.

## Running it

```bash
python3 -m collector --check-config     # validate config.toml alone, its credentials and the provider files, then exit
python3 -m collector --once             # one poll, write state.json, exit; the realm earns nothing
python3 -m collector --health           # exit 1 if state.json is older than three intervals
python3 -m collector --probe streams    # read one source through its provider once, masked
python3 -m collector                    # poll until stopped, sending the usage counts if they are on
```

`--probe <source>` reads one source read through a provider (`streams`, `adblock`, `security`,
`sonarr`, `radarr` or `lidarr`, or an entry of `[[sources.imports]]`, `[[sources.usage]]` or
`[[sources.json]]` by its source's name, `imports:<name>`, `usage:<name>` or `json:<name>`) once,
with the settings in use, and prints the
provider's fill and the facts the kind
would write with every text replaced by its type and length (`<string 21>`), for a check
whether its test holds (`test: above holds`), for an entry with `show` the reading as the quiet
line would show it (`shows: 212W`, masked when the value found is text), and for a usage source
the figures read for each machine it lists, by its place (`machines[0]: cpu 41.5%, memory 93%`), with the machines that had
no reading (`read ok, but no reading for NAS`), so that a threshold can be tuned and a provider is
proved against a live service without anyone reading what is being watched. It writes nothing of
the collector's own, and a source the running collector has paused after refused credentials is
not read until the pause ends. Run it in the container, where the credentials come from `.env`
through compose: `docker compose run --rm collector --probe streams`. On the host, `--env-file
PATH` takes the credentials from a `.env` file instead of the environment, so a probe can run with
a config of its own without the wall's container or its config. `--record FOLDER` also writes the
exchanges to a file in that folder (named after the source, `imports-<name>-` or `json-<name>-`
for an entry of a list, a check's path and query kept and its header's value masked), mode 600, each credential replaced by its field's name wherever
it appears, as written or percent-encoded, in a reply or an error as well as in the request; the
replies in it are the service's own, private, and never committed as they are. A
section whose provider is a file that was left out is not read: the probe prints the file's
problems and exits 2.

`--check-config` exits 2 when `config.toml` fails, or when a section's `from` names a provider file
that was left out; the problems of a file no section names are printed as warnings, and the exit
is 0 ([configuration.md](./configuration.md#checking)).

`--config` names the settings file. It defaults to the environment variable
`KW_CONFIG`, and where that is unset to `/etc/knightwatcher/config.toml`, the path
inside the container. `--admin` names the admin page's `admin.json`, laid over it; it defaults to
`KW_ADMIN_FILE`, and where that is unset to
`/var/lib/knightwatcher-server/admin.json`, the path inside the container. A missing file sets
nothing. `--health` measures the state file's age against the larger of `config.toml`'s interval
and the one the file says is in use, since the admin page may have set another. Credentials come from environment variables, which `compose.yaml` passes
from `.env` (see [configuration.md](./configuration.md#env-the-mounts-the-servers-address-and-credentials)).
`--check-config --env-file PATH` reads them from a `.env` file instead, for the check alone, so a
new image can be checked against a host's `.env` before it starts; nothing in the file is
expanded, and no message carries a value. `--probe` takes `--env-file` the same way. The collector takes an exclusive lock on its state folder, so a second collector
pointed at the same folder exits at once.

The container definition is `compose.yaml`: a non-root user of its own (uid and gid 10001), a
read-only root filesystem, no capabilities, `no-new-privileges`, the host's network, no
published port and no Docker socket. A `compose.override.yaml` may put it on bridge networks
instead, to reach services by their container names; a service on the host's network, such as a
Plex Media Server run with `network_mode: host`, is then reached at the host's address
([configuration.md](./configuration.md#plex-media-server)). Its health check runs `--health`, which at the default
interval fails once the file is more than 30 seconds old. Its output folder and its memory folder
are Docker volumes of the install unless `.env` names host folders for them, and the image makes
both owned by uid 10001, so that a new volume starts as the collector's. Every other host path is
bound with `create_host_path: false`, so a missing path stops the container rather than leaving
Docker to create an empty folder there. The providers folder, mounted read-only at
`/etc/knightwatcher/providers`, defaults to the repository's own `providers/`, which is tracked
empty so that every checkout has it. From `.env` the container gets the credentials and
`KW_ANALYTICS`, and nothing else. [configuration.md](./configuration.md#the-accounts)
says how that user is given the host files it needs.
