# Configuration

Knightwatcher is configured in two files beside `compose.yaml`, both ignored by git:

- `config.toml`: every setting of the collector and the household defaults of the displays. The
  committed template is `config.example.toml`. As it stands it turns on the general sources
  alone, which read this host or a fixed address and so work on any Linux host with Docker:
  `host`, `wan`, `dns`, `backup`, `updates` and `ssh`. Every source that reads a service
  (`containers`, which needs a
  [Docker API proxy](./install.md#a-docker-api-proxy-for-the-containers), the Pi, `streams`,
  `adblock`, `security`, `sonarr`, `radarr` and `lidarr`), the weather, which sends the
  location out ([The weather](#the-weather)), the entries of `[[sources.imports]]`,
  `[[sources.usage]]` and `[[sources.json]]`, this host's own thresholds, the settings screen's
  defaults and the devices are written out but commented: remove the `# ` before
  a table's lines to use it. A line starting `# or:` stays commented, since it replaces another.
- `.env`: the folders and files `compose.yaml` mounts, the address and port of the bundled server, the
  admin page's password, the release of the image both containers run (`KW_VERSION`), the switch for
  the usage counts ([Usage counts](#usage-counts)), and the credentials of the services the
  collector reads. The committed template is `.env.example`. Keep it to yourself: `chmod 600 .env`.

Every setting of `config.toml` but the folders, the credentials' names and the few others
[below](#where-the-collectors-settings-come-from) lists, the weather's among them, can also be set
on the bundled server's admin page, from any browser, behind the admin password
([server.md](./server.md#the-admin-page)). What is set there is kept by the server in a file of its
own, and so is what the displays' settings screens choose, for the whole deployment
([server.md](./server.md#the-admin-store)); `config.toml` supplies the level under both.

Every setting and every variable is described in one file, `collector/settings-schema.json`: its
type, the values it may take, its default, and what it does. The collector checks `config.toml`
against it, the page takes its lists and its own defaults from it, and [the reference
below](#every-setting) is made from it. Every value on this page is invented.

## How settings work

### Where a display's settings come from

A display's look, its display preferences, its quiet scenes and the scene each offered condition
plays in are its settings. Each comes from four levels, highest first, key by key:

1. **The page's address.** Its hooks (`sk=`, `hc=`, `mon=`, `ck=` and the rest, in
   [display.md](./display.md#the-address)) win while the address holds them, so that screenshots look
   the same whatever is saved.
2. **The saved settings**, chosen on any display's settings screen (a press and hold of two
   seconds). Served by the bundled server, they are the deployment's: the server keeps them, and
   every display shows the same. Nothing differs from one display to the next, and the screen
   needs no code to save. With no server (the page opened from disk, the website's demo, or the
   page served by a web server of your own), each browser keeps its own.
3. **The household defaults** in the `[look]`, `[display]`, `[quiet]` and `[scenes]` tables of
   `config.toml`, which the collector copies into `state.json`. The settings screen's "Use the
   config default" goes back to these.
4. **The page's own**, the "page's own" in the reference: the medieval world, which is the base
   pack's defaults for the knight, monarch A with each monarch's own colours, the goblin, the fly,
   the medieval devices, words and overlay, all five quiet scenes, and each condition in its own
   scene; with a medium headline, a 24-hour clock, the helmet off indoors, the lightning flash on,
   the seasons on and each of them but Pride Month, the temperature in Celsius, the server details
   off and ten minutes for each quiet scene.

A value a level holds that the page does not know is ignored at that level, and the next one down
is used. So is a long name, `"<pack>/<id>"`, of something the display has not loaded.
[display.md](./display.md#settings) has the details.

**A world** (`world` in `[look]`) sets every part at once: the look's other keys, the quiet scenes
and the scene of each condition. It counts as setting each of them at the level it was chosen at.
A part set at the same level or above keeps its own value; a part set only at a level below gives
way to the world. So `world` and `tabard` side by side in `config.toml` give that world in that
tabard, while a display that chooses a world on its settings screen takes it whole, whatever
`config.toml` says about single parts. The display's preferences (`[display]`) and the quiet scenes'
length are not parts, and no world changes them. With no level choosing a world, the medieval
world is the page's own, and every part set anywhere wins over it, as before there were worlds.

The admin page sets the same household defaults through the same store, so a choice made there
is a saved setting like any display's, and a choice made on a display shows on the admin page as
Set here.

**The realm's rates** (`[economy]`) come from the same levels but the address: what a wall's
Economy tab or the admin page saves, then `config.toml`, then the page's own. They are the
household's, not a display's, and the collector earns at what the walls show
([collector.md](./collector.md#the-realm)).

### Where the collector's settings come from

Every other setting (the collector, the conditions, the sources, the devices and the realm's
switches in `[realm]`) has three levels, highest first, path by path:

1. **Set on the admin page**, kept by the bundled server in `admin.json`.
2. **`config.toml`.**
3. **The default** in the reference below, when the file leaves the setting out.

A list is one value: set on the admin page, it replaces `config.toml`'s list whole, and its Reset
puts the file's list back. The devices are one list in the same way: once set there, the page's list
is the list, and a `[[device]]` added to `config.toml` afterwards is not used until the page's list
is reset. A source that `config.toml` does not set up can be set up on the page, and gets a table of
its own there, unless it sends a credential. The folders (`output_dir`, `state_dir`, `proc_root`,
`providers_dir`), the backup log's path and each source's `secret` are set in `config.toml` alone,
since they follow what `compose.yaml` mounts and passes. So are the `url`, `from` and `verify_tls`
of every source that sends a credential (Sonarr, Radarr, Lidarr, streams and adverts blocked), since
together they decide where that credential goes: such a source is set up in `config.toml`, as its
credential is in `.env`, and the page turns it on or off and sets its pace. The collector refuses
these paths in `admin.json` too, with a warning in its log, so a value kept there by an older
version is no longer used. The same goes for `from`, `url`, `verify_tls` and `database` of
`[sources.security]`, which follow the mount and the read grant on the host ([fail2ban's
database](#fail2bans-database)). The backup's completion `pattern` and the lock `holders` of
`[sources.updates]` are set in `config.toml` alone as well: a regular expression can take the
collector hours to run against one line, and the holders' patterns are matched against other
processes' command lines, which can hold secrets. Every key of `[sources.weather]` is set in
`config.toml` alone, its `enabled` included, since together they decide whether the location is sent
and where: the admin page shows the table and cannot change it, and the collector refuses its paths
in `admin.json`. Also set in `config.toml` alone are the settings a provider file of your own
declares, this host's own thresholds (`cpu_pct` and `memory_pct` in `[sources.host]`) and the
entries of `[[sources.imports]]`, `[[sources.usage]]` and `[[sources.json]]`, which the page lists.

The admin page's Download config.toml writes every setting as the collector uses it into one
`config.toml`, comments included and credentials left out, to keep what was set there in the file.
Put everything back, at the foot of its `.env` section, clears everything set there and on the
displays' screens, so that `config.toml` and the defaults rule again. The decorations placed, the
wish list and the realm file stay.

### .env: the mounts, the server's address and credentials

`compose.yaml` reads `.env` beside it. The paths become the containers' mounts, and every one may
be left empty: the three folders the containers write in are then Docker volumes of the install,
the backup log is `/dev/null` and the data disk's folder is the checkout's `providers`
([Where the files are](install.md#where-the-files-are)). A host path named for any of them must
exist; [The accounts](#the-accounts) says which ones uid 10001 must be able to write in.
`KW_SERVER_ADDRESS`
and `KW_SERVER_PORT` say where the bundled server is published on the host: the address is
required, `0.0.0.0` for every IPv4 address, and the port is 8080 unless set
([server.md](./server.md#security) says which address to choose).
Each credential is passed to the collector's container by name, so the container gets those
variables and nothing else from the file, and the server gets none. The server gets two
variables: `KW_ADMIN_PASSWORD`, the admin page's password (left empty, or shorter than 12
characters, the admin page stays off and says why, and the walls work as before), and
`KW_SERVER_HOSTS`, the names it answers to beside the machine's addresses and `localhost`. A credential that no enabled
source needs may be left empty or out; the collector's check names any it needs and lacks.

A source that logs in reads its credentials from `KW_<SECRET>_<FIELD>`, in capitals.
Its provider names the fields (Tautulli's, Tracearr's and Jellyfin's are `api_key`, Plex's `token`, AdGuard Home's `username`
and `password`, Pi-hole's `password`, Technitium's `token`; [Providers](#providers) lists them),
and `SECRET` is the source's `secret` setting, which is the provider's id unless set: `tautulli`,
`plex`, `tracearr`, `jellyfin`, `adguard`, `pihole`, `technitium`, `sonarr`, `radarr`, `lidarr`,
`prometheus_basic`, `beszel` or `glances_basic`. A source given
`secret = "sonarr_4k"` therefore reads `KW_SONARR_4K_API_KEY`, and a source reading a
provider file of your own with the id `myflix` and a `token` reads `KW_MYFLIX_TOKEN`.
The same holds for each entry of `[[sources.imports]]` ([More imports](#more-imports)). A check of
`[[sources.json]]` with a `header` reads that header's value from `KW_<SECRET>_HEADER`,
its `secret` being the check's name with each `-` made `_` unless set
([Generic checks](#generic-checks)), and so does an entry of `[[sources.usage]]` with
`from = "json"` and a `header` ([Machines under strain](#machines-under-strain)).

docker compose takes a variable already set in the shell it runs from over the same name in
`.env`, so a `KW_*` variable exported in the shell is used instead of the file's value.

The collector's container gets only the variables `compose.yaml` names, so a name of your own must
be named for it as well. Put it in `compose.override.yaml` beside `compose.yaml` (ignored by git,
read by docker compose by itself, and kept when `compose.yaml` is updated), then run
`docker compose up -d`:

```yaml
services:
  collector:
    environment:
      KW_MYFLIX_TOKEN: ${KW_MYFLIX_TOKEN:-}
      KW_SONARR_4K_API_KEY: ${KW_SONARR_4K_API_KEY:-}
```

with the values themselves in `.env`, as for every other credential.

Values are written as docker compose reads them: one `NAME=value` a line, `#` for a comment. A
value holding `$`, `#`, a space or a quote goes in single quotes, such as `'pa$$ word#1'`, so that
compose takes it exactly as written. Several of these services offer no read-only credential, so
treat `.env` as you would their own configuration; see [security.md](./security.md).

### Usage counts

The collector can send the project a small heartbeat at start and every six hours after, so that
the project knows how many installs there are and which of its parts are used. It is off unless
you turn it on. `KW_ANALYTICS=on` in `.env`, then `docker compose up -d`, turns it on; the value is
read without regard to case or surrounding spaces. `off`, an empty value or none at all leaves it
off: the collector then sends nothing, makes no connection for it and makes no install id, and says
once at start that the counts are off and how to turn them on. Any other value, such as `yes` or
`true`, also leaves it off, with a warning in the log, so that only a plain `on` turns it on. It is
the only switch: there is none in `config.toml`, on the admin page or on a display, and
`DO_NOT_TRACK` is not read. The settings screen's Status page says whether it is on. If you are
happy to help the project, please turn it on.

When it is on, one heartbeat is one JSON object posted to `https://telemetry.knightwatcher.io/v1/heartbeat`:

- a random install id, made once and kept in `install.json` in the collector's memory folder, and
  how many whole days ago it was made; emptying that folder makes a new one;
- the version the image is stamped with, and how many whole hours the collector has run;
- the world, the knight's build, the items and the parts of the household look, each by its
  built-in id; a world, item or colour of a pack of your own is sent as `custom`;
- the sources that are on, a source read through a provider with that provider's id
  (`streams:jellyfin`), and one read through a provider file of your own as `streams:custom`;
- how many entries of `[[sources.imports]]` and checks of `[[sources.json]]` are on, never their
  names, and each entry of `[[sources.usage]]` by its provider alone (`usage:json`, or
  `usage:custom` for a file of your own), never its name or its machines';
- how many displays the bundled server has seen in the last six hours.

Nothing else: no name, title, address, URL, device, condition or credential from the config,
nothing about the host machine, and no time of its own. Only the long-running collector sends;
`--once`, `--probe`, `--check-config` and `--health` never do. A send has ten seconds and runs
beside the polls, so a receiver that cannot be reached changes nothing on the wall: the collector
logs one warning at most once an hour and tries again an hour later.
[telemetry.md](./telemetry.md) lists every field and its limits, and says what the project keeps.

### When a change applies

- **A change on the admin page** is checked by the collector's own rules before the server keeps
  it, and the collector takes it up at the start of its next poll, within one interval and never
  more than about a minute, with no restart: sources started and stopped, devices added, removed and reordered, the interval
  rescheduled. The page says when the collector reports it in use. A choice of look, display,
  quiet scenes or scenes reaches every display as a settings screen's does.
- **`config.toml`** is read when the collector starts, and again at the start of any poll after
  the file has been written in place, or within a minute when the interval is longer. An editor that saves by writing a new file and renaming it
  over the old one leaves the container reading the old file, since `compose.yaml` mounts the one
  file; restart the collector after such a save: `docker compose restart collector`. A change
  that the collector's checks refuse while it runs is not taken up: it keeps the settings it has,
  says why in the state file and on the admin page, and refuses to start on the file until it is
  put right. The household defaults reach the displays in the next state file, and a setting
  saved on a screen or the admin page stays over them.
- **A provider file of your own** is read when the collector starts, and the folder is looked at
  at the start of every poll, each file by its name, inode, size and time. A file added, changed
  or removed is taken up as a change to `config.toml` is, between polls; a source reading a file
  that changed starts afresh, and the others carry on. A file that fails its checks is left out
  and never stops the collector ([providers.md](./providers.md#your-own-provider-files)).
- **`.env`** is read by docker compose when it creates the containers, so a changed path,
  address, port, admin password or credential needs them made again: `docker compose up -d`. A
  plain restart keeps the old values. A new admin password signs every browser out.
- **A choice on a settings screen** applies at once on that display. With the bundled server it
  reaches every other display at its next poll of the server, within about five seconds, and that
  display reloads to show it. Without it, it stays on that display.

### Checking

```bash
python3 -m collector --check-config --config config.toml --env-file .env
```

checks `config.toml` and the credentials it needs and lists every problem it finds, one per
line, then exits 2; with none it prints `config ok:` and the sources and devices it will read. It
checks `config.toml` alone, which is what the collector needs to start: what is set on the admin
page is checked by the server before it is kept, and laid over the file once the collector has
started on it ([collector.md](./collector.md#taking-up-a-change)). An
unknown setting is an error, so a typo does not silently fall back to a default.

Each table and each source or list entry is read on its own, and checked further whenever reading
it found nothing wrong, so one mistake never hides another elsewhere in the file: an unknown source
and a time zone that does not exist are both listed at once. A table or entry with a problem of
its own, such as a wrong type or a setting that is not known, is not checked beyond that problem,
since a default stands in for what was refused and a message about the default would mislead. A
check that borrows a condition is held against the priority list only once the conditions were
read without a problem, and the machines that Under strain watches are compared across every
source only once all of them were. Where a name is not known and a known one is
near it, capitals aside, the message ends by offering that one; a time zone is offered from those
the system knows:

```
config: sources.sonar: unknown source, did you mean "sonarr"?
config: collector.intervall_s: unknown setting, did you mean "interval_s"?
config: collector.timezone: unknown time zone 'europe/london', did you mean "Europe/London"?
```

A name near nothing keeps the plain message, and a setting that was removed or that the table
would refuse where it stands is never offered.

Without `--env-file` the credentials are taken from the process's environment, as they are inside the
container. A message names a missing credential by its variable and never shows a value:

```
config: .env: KW_ADGUARD_PASSWORD missing (for adblock)
```

`--env-file` reads the file for the check alone, without expanding anything in it, so a
deployment can check a new collector against the host's `.env` before starting it. A line it
cannot read is named by its number, never by what it holds. It goes with `--probe` too
([collector.md](./collector.md#running-it)), and with nothing else.

It checks the provider files in the providers folder beside `config.toml` too. A file that fails
its checks and that a section's `from` names would leave that source failing, so its problems are
listed and the exit is 2:

```
config: providers/myflix.toml: request[0].path: must start with /
config: sources.streams.from: provider myflix refused, as above
```

An entry of `[[sources.imports]]` is named by its place in the list:
`config: sources.imports[0].from: provider shelf refused, as above`, and so is a check of
`[[sources.json]]`: `config: sources.json[0].path: unexpected ".." at character 2`.

The problems of a file no section names are printed as warnings, and the exit stays 0:

```
warning: providers/spare.toml: request[0].path: must start with / (no source reads it)
config ok: 2 sources enabled (ssh, streams); provider files: myflix
```

## Every setting

This part is written from `collector/settings-schema.json` by `node tools/settings-schema.js`;
change the schema and run the tool rather than editing it here. Durations are in seconds. The
scope says who a setting belongs to: `household` settings are the collector's and the household's,
set in `config.toml` or on the admin page, unless the setting's own text says it is set in
`config.toml` alone, and `display` settings are the default under what the settings screens
choose.

<!-- settings-reference:start -->

### [collector]

How the collector runs. The whole table may be left out to take the defaults.

| Key | Values | Default | Scope | What it does |
|---|---|---|---|---|
| `interval_s` | a whole number of seconds, from 5 to 86400 | `10` | household | Seconds between polls. The displays treat a state file older than three polls as stale and say so. |
| `output_dir` | a folder inside the container | `"/out"` | household | Folder state.json is written to, with a copy of the realm file, realm.json, for the admin page's download. compose.yaml mounts KW_OUT here. |
| `state_dir` | a folder inside the container | `"/var/lib/knightwatcher"` | household | Folder for memory.json, the realm file realm.json and its day's copy, the usage counts' install.json and the collector's lock. compose.yaml mounts KW_VAR here. |
| `timezone` | an IANA time zone, such as "Europe/London" | `"UTC"` | household | Zone for the night hours, the times shown in words and the seasons' dates. |
| `http_timeout_s` | a number of seconds, above zero | `5.0` | household | Timeout for each network call. Must be shorter than the time between polls, so a poll every 5 seconds needs it lowered. A device's check uses at most 3 seconds of it for each step. |
| `auth_backoff_s` | a whole number of seconds, from 1200 to 604800 | `1200` | household | Pause after a 401, 403 or 429 before the service is called again. Cannot be set below 1200. |
| `proc_root` | a folder inside the container | `"/host/proc"` | household | Where the host's /proc is mounted, for CPU, memory, load and the lock table. |
| `providers_dir` | a folder, relative to the one config.toml is in, or absolute | `"providers"` | household | The folder of provider files of your own, one provider each, each named after its id with .toml (myflix.toml). Relative, it is taken from the folder config.toml is in, so the default is /etc/knightwatcher/providers in the containers, where compose.yaml mounts KW_PROVIDERS. A folder that does not exist holds none. Read at start and again whenever a file in it changes. |

### [conditions]

When each condition is raised. The whole table, and each condition's own table, may be left out to take the defaults.

| Key | Values | Default | Scope | What it does |
|---|---|---|---|---|
| `priority` | condition ids, each once | `["attack", "wan_down", "container_unhealthy", "disk_full", "backup_overdue", "pi_silent", "device_down", "cpu_hot", "ssh_session", "updating", "streaming", "night"]` | household | Conditions, highest first. One left out is never raised. Device down (device_down) must stay in the list while any device alerts. |
| `clear_after_s` | a whole number of seconds, from 0 to 604800 | `30` | household | How long a cause must be absent before its condition clears. |

### [conditions.attack]

Under attack: a ban in a watched jail, or enough bans of any kind, within the window.

| Key | Values | Default | Scope | What it does |
|---|---|---|---|---|
| `window_s` | a whole number of seconds, above 0, at most 604800 | `600` | household | The window for recent bans. |
| `jails` | fail2ban jail names | `["sshd"]` | household | A ban in one of these jails within the window is an attack. |
| `bans` | a whole number, from 1 to 1000000 | `5` | household | So is this many bans of any kind within the window. |

### [conditions.wan_down]

WAN down: the internet checks fail several times in a row.

| Key | Values | Default | Scope | What it does |
|---|---|---|---|---|
| `failed_checks` | a whole number, from 1 to 1000000 | `2` | household | Failed internet checks in a row before the WAN counts as down. Each check is a fresh read of the internet source, so they are as far apart as it is read. |

### [conditions.container_unhealthy]

Unwell: a container is unhealthy, restarting or exited with an error for a while.

| Key | Values | Default | Scope | What it does |
|---|---|---|---|---|
| `for_s` | a whole number of seconds, from 0 to 604800 | `180` | household | How long a container must be unhealthy, restarting or exited with an error. |

### [conditions.disk_full]

Disk full: a configured disk is fuller than the threshold.

| Key | Values | Default | Scope | What it does |
|---|---|---|---|---|
| `pct` | a percentage, above 0, at most 100 | `90.0` | household | Percent used, on any configured disk, judged on the latest reading. |

### [conditions.backup_overdue]

Backup overdue: the last completed backup is too long ago.

| Key | Values | Default | Scope | What it does |
|---|---|---|---|---|
| `hours` | a number of hours, above 0, at most 8760 | `30.0` | household | Hours since the last completed backup. |

### [conditions.pi_silent]

Pi silent: the Pi of [sources.pi] has not answered for a while.

| Key | Values | Default | Scope | What it does |
|---|---|---|---|---|
| `for_s` | a whole number of seconds, from 0 to 604800 | `180` | household | How long the second machine must be unreachable. |

### [conditions.device_down]

A device down. It has no settings here: each device carries its own pace, its own silence and whether it alerts. An empty table is accepted.

### [conditions.cpu_hot]

Under strain: a watched machine's CPU or memory, averaged over the window, is at or above its threshold. The machines are this host and those of [[sources.usage]], each of which may set thresholds of its own. Each machine and resource is judged on its own, and the condition is up while any one is. Its id stays cpu_hot, so saved scene choices and checks that borrow it carry over. It replaces Running hot and Memory tight: an old [conditions.memory_tight] is read as memory_pct here, with a warning.

| Key | Values | Default | Scope | What it does |
|---|---|---|---|---|
| `pct` | a percentage, above 0, at most 100 | `85.0` | household | CPU use, percent of all cores, averaged over the window: at or above. A machine's cpu_pct replaces it for that machine. |
| `memory_pct` | a percentage, above 0, at most 100 | `90.0` | household | Memory used, percent of all memory, averaged over the window: at or above. A machine's memory_pct replaces it for that machine. Used is all but what the system counts as available (MemAvailable), so caches that can be dropped are not counted, and swap never is. |
| `window_s` | a whole number of seconds, from 10 to 604800 | `30` | household | The window CPU and memory are both averaged over, on every machine but those of a [[sources.usage]] entry with a window_s of its own. |
| `band` | a percentage, from 0 to 50 | `5.0` | household | Points below its threshold that a raised machine and resource may fall and stay raised, so that a figure hovering at the threshold does not raise and clear over and over. Once its average is below the threshold less the band, it clears after clear_after_s. Must be below pct and memory_pct, and below every machine's own threshold. |

### [conditions.ssh_session]

At court: someone has an SSH session open.

| Key | Values | Default | Scope | What it does |
|---|---|---|---|---|
| `min_sessions` | a whole number, from 1 to 1000000 | `1` | household | Open SSH sessions needed. |
| `show_for_s` | a whole number of seconds, from 0 to 604800 | `600` | household | How long a new SSH session keeps the condition up. 0 keeps it up for as long as the sessions it needs are open. |

### [conditions.updating]

Updating. It has no settings: it is active while any configured lock holder is running. An empty table is accepted.

### [conditions.streaming]

Now showing: a stream is playing. It plays in whichever quiet scene is showing, the television standing in it; at night the knight sleeps in the house with the television on.

| Key | Values | Default | Scope | What it does |
|---|---|---|---|---|
| `min_streams` | a whole number, from 1 to 1000000 | `1` | household | Streams playing needed. |

### [conditions.night]

Night watch: the quiet hours, in the collector's timezone.

| Key | Values | Default | Scope | What it does |
|---|---|---|---|---|
| `start` | HH:MM, 24-hour | `"23:00"` | household | Start of the quiet hours, in the collector's timezone. The hours may cross midnight. |
| `end` | HH:MM, 24-hour | `"07:00"` | household | End of the quiet hours. |

### [sources.host]

CPU, memory and load from the host's /proc, and the size of each configured disk.

| Key | Values | Default | Scope | What it does |
|---|---|---|---|---|
| `enabled` | `true` or `false` | `true` | household | Whether the source is read. Off (false in config.toml) keeps its other settings for when it is turned on again. |
| `name` | 1 to 20 printable ASCII characters, no space at either end | `"Host"` | household | What the wall calls this host when it is under strain: HOST CPU 97%. Unique among the machines of [[sources.usage]], ignoring case. When it is a device's name, ignoring case, the condition names that device. |
| `cpu_pct` | a percentage, above 0, at most 100 | conditions.cpu_hot.pct | household | This host's own CPU threshold for Under strain, in place of conditions.cpu_hot.pct. Must be above conditions.cpu_hot.band. |
| `memory_pct` | a percentage, above 0, at most 100 | conditions.cpu_hot.memory_pct | household | This host's own memory threshold for Under strain, in place of conditions.cpu_hot.memory_pct. Must be above conditions.cpu_hot.band. |
| `every_s` | a whole number of seconds, above 0, at most 604800 | `10` | household | How often the source is read. Should be at least as often as the averaging window is long; when it is read less often, an average reaches back to the previous read instead. |
| `disks` | tables of mount and path, such as { mount = "/data", path = "/host/disks/data" } | `[]` | household | Disks to report. mount is the label written to the file, 1 to 20 printable ASCII characters with no space at either end; path is any path inside the container on that filesystem. |

### [sources.containers]

Container health, from a read-only Docker API proxy.

| Key | Values | Default | Scope | What it does |
|---|---|---|---|---|
| `enabled` | `true` or `false` | `true` | household | Whether the source is read. Off (false in config.toml) keeps its other settings for when it is turned on again. |
| `every_s` | a whole number of seconds, above 0, at most 604800 | `10` | household | How often the source is read. |
| `url` | an http:// or https:// address | required | household | Base URL of a read-only Docker API proxy, such as http://192.0.2.10:2375. |
| `ignore` | shell patterns, such as `"*-run-*"` | `[]` | household | Container names to leave out. Use it for one-off and intentionally stopped containers. |

### [sources.wan]

Whether the internet answers.

| Key | Values | Default | Scope | What it does |
|---|---|---|---|---|
| `enabled` | `true` or `false` | `true` | household | Whether the source is read. Off (false in config.toml) keeps its other settings for when it is turned on again. |
| `every_s` | a whole number of seconds, above 0, at most 604800 | `30` | household | How often the source is read. |
| `urls` | 1 to 8 http:// or https:// addresses | `["https://1.1.1.1/cdn-cgi/trace"]` | household | Tried in turn, at most 8; the internet is up if any answers with a 2xx. An address avoids depending on DNS. |

### [sources.weather]

Weather and a real day and night, from Open-Meteo or the address url names: the weather now, the wind and the temperature at the location, rain, snow or sleet on the way before midnight, and the sunrise and sunset of yesterday and the coming week, which the page draws the sky and the readout under the clock from. Off until this table is written.

| Key | Values | Default | Scope | What it does |
|---|---|---|---|---|
| `enabled` | `true` or `false` | `true` | household | Whether the source is read. Off (false in config.toml) keeps its other settings for when it is turned on again. Set in config.toml alone, not on the admin page, since it decides whether the location is sent out. |
| `latitude` | a number, from -90 to 90 | required | household | The location's latitude in degrees, north positive, such as 51.50. Rounded to two decimal places (about 1 km) before it is sent, and never sent, logged or kept with more. South of the equator the seasons' blossom, midsummer and harvest take the southern dates, whether this source is on or off. Set in config.toml alone, not on the admin page. |
| `longitude` | a number, from -180 to 180 | required | household | The location's longitude in degrees, east positive, such as -0.12. Rounded to two decimal places as latitude is. Set in config.toml alone, not on the admin page. |
| `every_s` | a whole number of seconds, from 600 to 604800 | `900` | household | How often the source is read, each time plus an offset of up to three minutes drawn afresh, so that installs started together drift apart. Set in config.toml alone. |
| `url` | an http:// or https:// address, with no query | `"https://api.open-meteo.com"` | household | Where the weather is asked for, and the only place the location goes: Open-Meteo's free API by default, which is for non-commercial use. A business sets Open-Meteo's paid API, https://customer-api.open-meteo.com, with its key in .env as KW_WEATHER_API_KEY, or a copy of Open-Meteo it runs itself. A path is kept and a trailing / dropped. Set in config.toml alone, not on the admin page, since it decides where the location and the key are sent. |
| `verify_tls` | `true` or `false` | `true` | household | Whether the certificate of an https url is checked. false reads a copy of Open-Meteo whose certificate is self-signed: the connection is still encrypted, but nothing proves it reaches the service named. Only with an https url. Set in config.toml alone, not on the admin page, since it decides where the location and the key are sent. |
| `secret` | letters, digits and underscores | `"weather"` | household | The name its key is read under in .env: `KW_<SECRET>_API_KEY`, in capitals, so KW_WEATHER_API_KEY by default. The key is optional: Open-Meteo's free API takes none. Set in config.toml alone. |

### [sources.dns]

Whether the DNS server answers.

| Key | Values | Default | Scope | What it does |
|---|---|---|---|---|
| `enabled` | `true` or `false` | `true` | household | Whether the source is read. Off (false in config.toml) keeps its other settings for when it is turned on again. |
| `every_s` | a whole number of seconds, above 0, at most 604800 | `30` | household | How often the source is read. |
| `server` | an address | `"127.0.0.53"` | household | DNS server to ask. The default is the resolver most Linux hosts run, systemd-resolved, which answers on 127.0.0.53; a host that runs its own DNS server, such as AdGuard Home or Pi-hole, often turns that off, so give that server's address instead. |
| `port` | a whole number, from 1 to 65535 | `53` | household | Its port. |
| `name` | a domain name | `"example.com"` | household | Name to look up. An answer of no error or of "no such name" counts as up. |

### [sources.backup]

The last completed backup, from the backup log.

| Key | Values | Default | Scope | What it does |
|---|---|---|---|---|
| `enabled` | `true` or `false` | `true` | household | Whether the source is read. Off (false in config.toml) keeps its other settings for when it is turned on again. |
| `every_s` | a whole number of seconds, above 0, at most 604800 | `60` | household | How often the source is read. |
| `log` | a file inside the container | `"/host/backup.log"` | household | The backup log, inside the container. compose.yaml mounts KW_BACKUP_LOG here. |
| `pattern` | a regular expression with one group | `"System Backup Completed: (.+)$"` | household | Regular expression for a completion line; its first group is the date, in ISO 8601 or the form date prints, such as Thu 15 Jan 03:12:00 UTC 2026. Set in config.toml alone, not on the admin page: a regular expression can take the collector hours to run against one line. |
| `timezone` | an IANA time zone | `"UTC"` | household | Zone for a date printed without one. |
| `read_bytes` | a whole number of bytes, from 1 to 67108864 | `262144` | household | How much of the end of the log to read. |

### [sources.pi]

The older way to watch a second machine, kept with no end date: it becomes the first device, named Pi, with the rules it has always had.

| Key | Values | Default | Scope | What it does |
|---|---|---|---|---|
| `enabled` | `true` or `false` | `true` | household | Whether the source is read. Off (false in config.toml) keeps its other settings for when it is turned on again. |
| `every_s` | a whole number of seconds, above 0, at most 604800 | `30` | household | How often the source is read. |
| `host` | an address or a name | required | household | Address of the second machine, such as 192.0.2.4. |
| `ports` | one or more TCP port numbers | `[22]` | household | TCP ports to try, all at once. A refused connection counts as an answer. |

### [sources.updates]

Whether a lock holder, such as nightly maintenance, is running.

| Key | Values | Default | Scope | What it does |
|---|---|---|---|---|
| `enabled` | `true` or `false` | `true` | household | Whether the source is read. Off (false in config.toml) keeps its other settings for when it is turned on again. |
| `every_s` | a whole number of seconds, above 0, at most 604800 | `10` | household | How often the source is read. |
| `holders` | tables of name and pattern, such as { name = "nightly maintenance", pattern = 'nightly-maintenance\.sh' } | required | household | While a process whose command line matches pattern holds any lock, name is reported as running. Set in config.toml alone, not on the admin page: the patterns are matched against other processes' command lines, which can hold secrets, and a regular expression can take the collector hours to run. |

### [sources.ssh]

Open SSH sessions.

| Key | Values | Default | Scope | What it does |
|---|---|---|---|---|
| `enabled` | `true` or `false` | `true` | household | Whether the source is read. Off (false in config.toml) keeps its other settings for when it is turned on again. |
| `every_s` | a whole number of seconds, above 0, at most 604800 | `10` | household | How often the source is read. |
| `port` | a whole number, from 1 to 65535 | `22` | household | The SSH server's port. With count at connections, the source lists whoever is connected to this port of the host, whatever service listens there, so a port that is not SSH's reports that service's visitors as SSH sessions. |
| `count` | `"terminals"` or `"connections"` | `"terminals"` | household | What is counted as an SSH session: terminals, a shell someone has open; connections, every connection to the port, file transfers, mounted folders and scripted commands included. Terminals are told by the titles OpenSSH gives its processes, so with another SSH server the connections are counted either way. |
| `ignore_sources` | address ranges, such as "198.51.100.0/24" | `[]` | household | Address ranges whose sessions are not counted. A terminal cannot be matched to its address, so while someone else is connected too, a terminal opened from one of these ranges is counted. |

### [sources.streams]

Streams playing, from the service its provider reads: Tautulli by default, Plex Media Server, Tracearr, or Jellyfin.

| Key | Values | Default | Scope | What it does |
|---|---|---|---|---|
| `enabled` | `true` or `false` | `true` | household | Whether the source is read. Off (false in config.toml) keeps its other settings for when it is turned on again. |
| `every_s` | a whole number of seconds, above 0, at most 604800 | `30` | household | How often the source is read. |
| `from` | `"jellyfin"`, `"plex"`, `"tautulli"` or `"tracearr"`: a provider of the streams kind (see Providers below) | `"tautulli"` | household | The provider the streams are read through, by its id: the service it reads, and the credentials it reads from .env. A provider of another kind, or one that does not exist, is refused by name. Set in config.toml alone, not on the admin page, since it decides where the source's credential is sent. |
| `url` | an http:// or https:// address | required | household | Base URL of the service the provider reads. Set in config.toml alone, not on the admin page, since it decides where the source's credential is sent. |
| `verify_tls` | `true` or `false` | `true` | household | Whether the certificate of an https url is checked. false reads a service whose certificate is self-signed, as a Pi-hole's often is: the connection is still encrypted, but nothing proves it reaches the service named. Only with an https url. Set in config.toml alone, not on the admin page, since it decides where the source's credential is sent. |
| `show` | `"names"`, `"titles"` or `"count"` | `"names"` | household | What of the streams leaves the collector, for a display guests can see: names, who is watching and what; titles, what alone; count, how many and nothing else. A name or title held back is never written to the state file. |
| `secret` | letters, digits and underscores | the provider's id | household | The name its credentials are read under in .env: `KW_<SECRET>_<FIELD>`, in capitals, for each field its provider names (Tautulli's, Tracearr's and Jellyfin's are API_KEY, Plex's TOKEN). Left out, it is the provider's id. Set in config.toml alone. |

### [sources.adblock]

Blocked adverts, from the service its provider reads: AdGuard Home by default, Pi-hole 6, or Technitium DNS Server 15 or later.

| Key | Values | Default | Scope | What it does |
|---|---|---|---|---|
| `enabled` | `true` or `false` | `true` | household | Whether the source is read. Off (false in config.toml) keeps its other settings for when it is turned on again. |
| `every_s` | a whole number of seconds, above 0, at most 604800 | `30` | household | How often the source is read. |
| `from` | `"adguard"`, `"pihole"` or `"technitium"`: a provider of the adblock kind (see Providers below) | `"adguard"` | household | The provider the blocked queries are read through, by its id: the service it reads, and the credentials it reads from .env. A provider of another kind, or one that does not exist, is refused by name. Set in config.toml alone, not on the admin page, since it decides where the source's credential is sent. |
| `url` | an http:// or https:// address | required | household | Base URL of the service the provider reads. Set in config.toml alone, not on the admin page, since it decides where the source's credential is sent. |
| `verify_tls` | `true` or `false` | `true` | household | Whether the certificate of an https url is checked. false reads a service whose certificate is self-signed, as a Pi-hole's often is: the connection is still encrypted, but nothing proves it reaches the service named. Only with an https url. Set in config.toml alone, not on the admin page, since it decides where the source's credential is sent. |
| `secret` | letters, digits and underscores | the provider's id | household | The name its credentials are read under in .env: `KW_<SECRET>_<FIELD>`, in capitals, for each field its provider names (AdGuard Home's are USERNAME and PASSWORD, Pi-hole's PASSWORD, Technitium's TOKEN). Left out, it is the provider's id. Set in config.toml alone. |
| `fly_every_s` | a number of seconds, from 0 to 604800 | `300.0` | household | Average seconds between flies while blocking runs at the household's normal rate, which the service's own statistics give. A burst brings flies faster, at most eight to an event. 0 sends one fly for every blocked query. |

### [sources.security]

Bans, and the attack they may add up to, from the provider its from names: fail2ban's own database by default.

| Key | Values | Default | Scope | What it does |
|---|---|---|---|---|
| `enabled` | `true` or `false` | `true` | household | Whether the source is read. Off (false in config.toml) keeps its other settings for when it is turned on again. |
| `every_s` | a whole number of seconds, above 0, at most 604800 | `30` | household | How often the source is read. |
| `from` | `"fail2ban"`: a provider of the security kind (see Providers below) | `"fail2ban"` | household | The provider the bans are read through, by its id: fail2ban, fail2ban's own database at database, which needs its folder mounted and a read grant on the host (docs/configuration.md, fail2ban's database), or a provider file of your own. A provider of another kind, or one that does not exist, is refused by name. Set in config.toml alone, with the mount. |
| `url` | an http:// or https:// address | required | household | Base URL of the service a provider file of your own reads, and required by one. Refused with fail2ban, which reads database instead. Set in config.toml alone, with from. |
| `verify_tls` | `true` or `false` | `true` | household | Whether the certificate of an https url is checked. false reads a service whose certificate is self-signed, as a Pi-hole's often is: the connection is still encrypted, but nothing proves it reaches the service named. Only with an https url. Refused with fail2ban, which reads no address. Set in config.toml alone, with from. |
| `database` | a path inside the collector's container | `"/host/fail2ban/fail2ban.sqlite3"` | household | fail2ban's database, as the collector's container sees it through the mount of fail2ban's folder. Read by fail2ban alone, and refused with any other provider. Set in config.toml alone, with the mount. |
| `secret` | letters, digits and underscores | the provider's id | household | The name its credentials are read under in .env: `KW_<SECRET>_<FIELD>`, in capitals, for each field its provider names. fail2ban needs none; a provider file of your own may. Left out, it is the provider's id. Set in config.toml alone. |

### [sources.sonarr]

Episodes imported, from Sonarr.

| Key | Values | Default | Scope | What it does |
|---|---|---|---|---|
| `enabled` | `true` or `false` | `true` | household | Whether the source is read. Off (false in config.toml) keeps its other settings for when it is turned on again. |
| `every_s` | a whole number of seconds, above 0, at most 604800 | `30` | household | How often the source is read. |
| `url` | an http:// or https:// address | required | household | Base URL of Sonarr. Set in config.toml alone, not on the admin page, since it decides where the source's credential is sent. |
| `verify_tls` | `true` or `false` | `true` | household | Whether the certificate of an https url is checked. false reads a service whose certificate is self-signed, as a Pi-hole's often is: the connection is still encrypted, but nothing proves it reaches the service named. Only with an https url. Set in config.toml alone, not on the admin page, since it decides where the source's credential is sent. |
| `secret` | letters, digits and underscores | the provider's id | household | The name its API key is read under in .env: `KW_<SECRET>_API_KEY`, in capitals. Left out, it is the provider's id, the section's own name. Set in config.toml alone. |

### [sources.radarr]

Films imported, from Radarr.

| Key | Values | Default | Scope | What it does |
|---|---|---|---|---|
| `enabled` | `true` or `false` | `true` | household | Whether the source is read. Off (false in config.toml) keeps its other settings for when it is turned on again. |
| `every_s` | a whole number of seconds, above 0, at most 604800 | `30` | household | How often the source is read. |
| `url` | an http:// or https:// address | required | household | Base URL of Radarr. Set in config.toml alone, not on the admin page, since it decides where the source's credential is sent. |
| `verify_tls` | `true` or `false` | `true` | household | Whether the certificate of an https url is checked. false reads a service whose certificate is self-signed, as a Pi-hole's often is: the connection is still encrypted, but nothing proves it reaches the service named. Only with an https url. Set in config.toml alone, not on the admin page, since it decides where the source's credential is sent. |
| `secret` | letters, digits and underscores | the provider's id | household | The name its API key is read under in .env: `KW_<SECRET>_API_KEY`, in capitals. Left out, it is the provider's id, the section's own name. Set in config.toml alone. |

### [sources.lidarr]

Albums imported, from Lidarr.

| Key | Values | Default | Scope | What it does |
|---|---|---|---|---|
| `enabled` | `true` or `false` | `true` | household | Whether the source is read. Off (false in config.toml) keeps its other settings for when it is turned on again. |
| `every_s` | a whole number of seconds, above 0, at most 604800 | `30` | household | How often the source is read. |
| `url` | an http:// or https:// address | required | household | Base URL of Lidarr. Set in config.toml alone, not on the admin page, since it decides where the source's credential is sent. |
| `verify_tls` | `true` or `false` | `true` | household | Whether the certificate of an https url is checked. false reads a service whose certificate is self-signed, as a Pi-hole's often is: the connection is still encrypted, but nothing proves it reaches the service named. Only with an https url. Set in config.toml alone, not on the admin page, since it decides where the source's credential is sent. |
| `secret` | letters, digits and underscores | the provider's id | household | The name its API key is read under in .env: `KW_<SECRET>_API_KEY`, in capitals. Left out, it is the provider's id, the section's own name. Set in config.toml alone. |

### [[sources.imports]]

More services whose imports are read, each a [[sources.imports]] table under [sources] in config.toml: another Sonarr, Radarr or Lidarr, or a service that a provider file of your own reads. There can be 16. Each is a source of its own, `imports:<name>` in the state file, and each new import it lists is one event, as for [sources.sonarr]. Set in config.toml alone; the admin page lists them.

| Key | Values | Default | Scope | What it does |
|---|---|---|---|---|
| `name` | 1 to 20 of a-z, 0-9 and -, starting with a letter or digit | required | household | The source's own name: `imports:<name>` in the state file, and in its memory. Unique among the list, and not sonarr, radarr or lidarr, which have sections of their own. |
| `from` | `"lidarr"`, `"radarr"` or `"sonarr"`: a provider of the imports kind (see Providers below) | required | household | The provider it is read through, by its id: a built-in one, or a provider file of your own of the imports kind. Two sources that read one provider at one url are refused, since each import would be raised twice. |
| `enabled` | `true` or `false` | `true` | household | Whether the source is read. Off (false) keeps the table for when it is turned on again. |
| `every_s` | a whole number of seconds, above 0, at most 604800 | `30` | household | How often the source is read. |
| `url` | an http:// or https:// address | required | household | Base URL of the service the provider reads. |
| `verify_tls` | `true` or `false` | `true` | household | Whether the certificate of an https url is checked. Only with an https url. |
| `secret` | letters, digits and underscores | the provider's id | household | The name its credentials are read under in .env: `KW_<SECRET>_<FIELD>`, in capitals. Left out, it is the provider's id, so a second Sonarr needs a secret of its own. A variable no built-in provider names reaches the collector only when compose.override.yaml names it in the collector's environment. |

### [[sources.usage]]

Machines other than this host whose CPU and memory Under strain watches, each a [[sources.usage]] table under [sources] in config.toml: a service that reads them, through a provider file of the usage kind, or one JSON address read for one machine (from = "json"). There can be 16, watching 32 machines in all beside this host. Each is a source of its own, `usage:<name>` in the state file, read at its own pace; a machine it lists raises Under strain under its own name when its CPU or memory, averaged over the window, is at or above its threshold. A read that fails, or a listed machine missing from the reply, gives that machine no reading, so no strain. Set in config.toml alone; the admin page lists them.

| Key | Values | Default | Scope | What it does |
|---|---|---|---|---|
| `name` | 1 to 20 of a-z, 0-9 and -, starting with a letter or digit | required | household | The source's own name: `usage:<name>` in the state file. Unique among the list. It is not what the wall calls a machine: that is each machine's name in machines. |
| `from` | `"beszel"`, `"glances"`, `"glances_basic"`, `"prometheus"` or `"prometheus_basic"`: a provider of the usage kind (see Providers below) | required | household | The provider it is read through, by its id: a built-in one (prometheus or prometheus_basic for node_exporter's series in Prometheus, beszel for a Beszel hub, glances or glances_basic for one Glances 4), a provider file of your own of the usage kind, or "json" for one JSON address read for one machine, its figures at the paths cpu and memory. A user's provider file named json.toml cannot be chosen, since json names the generic source. Two sources that read one provider at one url are refused. |
| `enabled` | `true` or `false` | `true` | household | Whether the source is read. Off (false) keeps the table for when it is turned on again. |
| `every_s` | a whole number of seconds, from 10 to 3600 | `30` | household | How often the source is read. A window shorter than this reaches back to the previous read. |
| `url` | an http:// or https:// address; with from = "json" the whole address, path and query included | required | household | Base URL of the service the provider reads, or with from = "json" the whole address read, with one GET and no redirect followed: no user name or password in it, no fragment, and each name of its query once. |
| `verify_tls` | `true` or `false` | `true` | household | Whether the certificate of an https url is checked. Only with an https url. |
| `secret` | letters, digits and underscores | the provider's id; with from = "json", the entry's name, each - made _ | household | The name its credentials are read under in .env: `KW_<SECRET>_<FIELD>`, in capitals; with from = "json", its header's value, `KW_<SECRET>_HEADER`, and only with header. A variable no built-in provider names reaches the collector only when compose.override.yaml names it in the collector's environment. |
| `window_s` | a whole number of seconds, from 10 to 604800 | conditions.cpu_hot.window_s | household | The window its machines' CPU and memory are averaged over, in place of conditions.cpu_hot.window_s. A figure a service gives is itself an average over the service's own span, so a machine's window is never shorter than that. |
| `machines` | 1 to 32 tables, such as { id = "nas-01", name = "NAS", memory_pct = 95 } | required | household | The machines it watches; one the service gives that is not listed is ignored, and its name is never written anywhere. name is what the wall calls it, 1 to 20 printable ASCII characters with no space at either end, unique among every machine, this host's included, ignoring case; a machine named as a device, ignoring case, is tied to it. id is its key in the service, needed when the provider reads several machines and left out when it reads one (from = "json" reads one). cpu_pct and memory_pct, each a percentage above 0 and at most 100, replace the condition's thresholds for it. |
| `cpu` | a JSONPath of the subset docs/providers.md describes | none | household | With from = "json": where CPU busy is in the reply, in percent, such as $.cpu.busy_pct: a number, or text holding one. Give cpu, memory or both. |
| `memory` | a JSONPath of the subset docs/providers.md describes | none | household | With from = "json": where memory used is in the reply, in percent of all memory, such as $.memory.used_pct. |
| `header` | a header's name: letters, digits and - | none | household | With from = "json": one header sent with the request, its value read from .env as `KW_<SECRET>_HEADER` and never written anywhere, as a check's is. Not Host, Cookie, Connection, Content-Length, Transfer-Encoding, User-Agent or a Proxy- header. |

### [[sources.json]]

Generic checks, each a [[sources.json]] table under [sources] in config.toml: one value read from a JSON reply and tested. A check that holds raises a condition of its own, `check:<name>`, which the display acts as the condition it borrows (as), in that condition's scene and colour, with the check's own words. An entry may show its value instead, or as well: `show`, in the quiet line while all is quiet, at most four of them; one with show and no test is a reading alone, which raises nothing and takes no value, headline, detail, as or for_s. There can be 16. Each is a source of its own, `json:<name>` in the state file, read at its own pace; one whose address cannot be read is failing, its check is not raised and its reading is not shown. Set in config.toml alone; the admin page lists them.

| Key | Values | Default | Scope | What it does |
|---|---|---|---|---|
| `name` | 1 to 20 of a-z, 0-9 and -, starting with a letter or digit | required | household | The check's own name: `json:<name>` among the sources and `check:<name>` among the conditions of the state file. Unique among the checks. |
| `url` | an http:// or https:// address, given whole | required | household | The whole address read, path and query included, with one GET and no redirect followed. No user name or password in it, no fragment, and each name of its query once. |
| `path` | a JSONPath of the subset docs/providers.md describes | required | household | Where the value is in the reply, such as $.disks[0].temp_c. The first value it finds is tested. For every test but missing, a path that finds nothing, or null, or an object or a list where a value is needed, fails the read. |
| `show` | 1 to 20 printable characters, holding {value} once | none | household | The reading shown in the quiet line while all is quiet, such as "{value}W": {value} is the value found, written as a detail's {value} is, a number as the source gives it with no unit converted; no other braces. Cut to 20 characters. At most four checks show one, in their order here. With show and no test the entry is a reading alone, and raises no check. |
| `test` | `"equals"`, `"above"`, `"below"`, `"contains"` or `"missing"` | none; required unless show is given | household | When the check holds. equals: the value equals value (numbers by number, text exactly, true and false as themselves). above and below: the value is a number, or text holding a decimal number, greater or less than value. contains: the value is text holding value, case kept, or a list with an element equal to value. missing: the path finds nothing, or null. |
| `value` | text, a number, or true or false; a number for above and below | none; required by every test but missing | household | What the test compares the value found with. Not used with missing. |
| `headline` | 1 to 16 printable characters | none; required for a check, with test | household | The headline while the check holds, shown in capitals. |
| `detail` | at most 60 printable characters | `""` | household | The line under the headline. {value} in it is the value found, cleaned and cut to fit, a number as the collector writes it and true or false as themselves; no other braces. Not {value} with missing. |
| `as` | `"attack"`, `"wan_down"`, `"container_unhealthy"`, `"disk_full"`, `"backup_overdue"`, `"pi_silent"`, `"cpu_hot"`, `"ssh_session"`, `"updating"`, `"streaming"` or `"night"` | none; required for a check, with test | household | The condition whose scene, knight and colour the check borrows; any but device_down, which needs devices to look towards. The check takes that condition's level and sits straight after it in the priority, checks in their order here. The condition must be in conditions.priority, or the check is refused, since it would never be raised. The scene [scenes] chooses for that condition is the check's too. |
| `every_s` | a whole number of seconds, from 10 to 3600 | `60` | household | How often the address is read. |
| `for_s` | a whole number of seconds, from 0 to 86400 | `0` | household | How long the test must hold before the check is raised. It clears once the test has failed for conditions.clear_after_s, as every condition does; a read that fails counts as the test failing. |
| `header` | a header's name: letters, digits and - | none | household | One header sent with the request, such as X-Api-Key or Authorization, its value read from .env as `KW_<SECRET>_HEADER` and never written anywhere. Not Host, Cookie, Connection, Content-Length, Transfer-Encoding, User-Agent or a Proxy- header. |
| `secret` | letters, digits and underscores | the check's name, each - made _ | household | With header: the name its value is read under in .env, `KW_<SECRET>_HEADER`, in capitals. A variable no built-in provider names reaches the collector only when compose.override.yaml names it in the collector's environment. Only with header. |
| `verify_tls` | `true` or `false` | `true` | household | Whether the certificate of an https url is checked. Only with an https url. |
| `enabled` | `true` or `false` | `true` | household | Whether the check is read. Off (false) keeps the table for when it is turned on again. |

### [[device]]

Machines on the network to watch, each a [[device]] table at the top level of config.toml. There can be 32, the Pi of [sources.pi] included. A device has exactly one check: an address with one or more ports (host with port or ports), or a web address (url).

| Key | Values | Default | Scope | What it does |
|---|---|---|---|---|
| `name` | 1 to 20 printable ASCII characters, with no space at either end | required | household | What the display calls it. Unique among the devices, ignoring case. |
| `kind` | `"pi"`, `"camera"`, `"machine"` or `"vm"` | required | household | Chooses the headline's word, and the prop the page draws. |
| `host` | an address or a name | none | household | Address or name to connect to. Required with port or ports. |
| `port` | a whole number, from 1 to 65535 | none | household | One TCP port. |
| `ports` | 1 to 3 port numbers from 1 to 65535 | none | household | TCP ports tried at the same time; any one answering is enough. |
| `url` | an http:// or https:// address | none | household | Any HTTP status counts as an answer. No user name or password in it. |
| `refused_counts` | `true` or `false` | `false` | household | Whether a refused connection counts as an answer. Only with host. |
| `verify_tls` | `true` or `false` | `false` | household | Whether the certificate is checked. Only with an https url. |
| `every_s` | a whole number of seconds, from 10 to 3600 | `30` | household | Seconds between checks. |
| `down_after_s` | a whole number of seconds, from every_s to 86400 | `180` | household | Seconds of silence before the device counts as down. |
| `alert` | `true` or `false` | `true` | household | Whether the device raises Device down (device_down) while it is down. |
| `enabled` | `true` or `false` | `true` | household | Whether the device is checked. Off (false in config.toml) keeps it in the list, stops its checks and leaves it off the displays. |

### [look]

The world, and the parts it sets: the knight, the monarch at court, the cast, the devices and the words, for every display. A choice made on a wall's settings screen or the admin page is saved over this table, for the whole deployment. The short names of the colours, tones, hair styles and gear are those of the base pack; another loaded pack's are given by long name. A long name, `"<pack>/<id>"`, is checked here only for its form; a display that has not loaded it uses the next level down.

| Key | Values | Default | Scope | What it does |
|---|---|---|---|---|
| `world` | `"medieval"`, or a long name, `"<pack>/<id>"` | none; the page's own is `"medieval"` | display | The world the display shows, which sets every part below at once: medieval, the world the page ships with, or a world of a loaded pack by its long name, `"<pack>/<world>"`. A part set beside the world in this table, or chosen on a display, is kept over the world's; a display that chooses a world takes it whole, over the parts this table sets. |
| `build` | `"a"`, `"b"` or `"c"`, or a long name, `"<pack>/<id>"` | none | display | The knight's build, by the base pack's names: Classic (a), the present knight, Broad (b) and Slim (c), or a body of a loaded pack by its long name, `"<pack>/<build>"`. The page's own is the base pack's default build, and only a build the packs in use declare is shown. |
| `weapon` | `"greatsword"`, `"sword_and_shield"`, `"longsword"`, `"mace_and_shield"` or `"crossbow"` | none; the page's own is `"greatsword"` | display | What the knight carries: the greatsword, the longsword or the crossbow in both hands, or the arming sword (sword_and_shield) or the flanged mace (mace_and_shield) in one hand with the shield in the other. The crossbow is shot where the others are swung. |
| `skin` | `"fair"`, `"warm"`, `"golden"`, `"tan"`, `"brown"` or `"deep"`, or a long name, `"<pack>/<id>"` | none; the page's own is `"warm"` | display | The knight's skin tone, or a skin swatch of a loaded pack by its long name, `"<pack>/<swatch>"`. |
| `hair` | `"black"`, `"dark"`, `"brown"`, `"auburn"`, `"blonde"` or `"silver"`, or a long name, `"<pack>/<id>"` | none; the page's own is `"brown"` | display | The knight's hair colour, or a hair swatch of a loaded pack by its long name, `"<pack>/<swatch>"`. |
| `hair_style` | `"short"`, `"tied"`, `"curls"`, `"long"`, `"close"` or `"buzz"` | none; the page's own is `"short"` | display | The knight's hair. |
| `tabard` | `"blue"`, `"forest"`, `"violet"`, `"wine"`, `"teal"` or `"sable"`, or a long name, `"<pack>/<id>"` | none; the page's own is `"blue"` | display | The tabard's colour, which the shields' fields, the coat under the breastplate, the gambeson, the padded sleeves and the short cape take too; or a tabard swatch of a loaded pack by its long name, `"<pack>/<swatch>"`. |
| `plume` | `"red"`, `"white"`, `"gold"`, `"royal"`, `"green"` or `"violet"`, or a long name, `"<pack>/<id>"` | none; the page's own is `"red"` | display | The plume's colour, which the long cloak takes too; or a plume swatch of a loaded pack by its long name, `"<pack>/<swatch>"`. |
| `shield` | `"heater"`, `"round"` or `"kite"` | none; the page's own is `"heater"` | display | The shield carried with a one-handed weapon: the heater shield of the watch, a round shield or a kite shield. With a two-handed weapon no shield is carried. |
| `helmet` | `"open"`, `"kettle"`, `"coif"` or `"bascinet"` | none; the page's own is `"open"` | display | The helmet: the open helm, a kettle hat, a mail coif or a bascinet. The mail coif carries no plume. |
| `plume_style` | `"crest"`, `"feather"` or `"horsehair"` | none; the page's own is `"crest"` | display | The plume on the helmet: the crest, a tall feather or horsehair. None is drawn on the mail coif. |
| `body` | `"tabard"`, `"cuirass"` or `"gambeson"` | none; the page's own is `"tabard"` | display | What the knight wears on the body: the tabard of the watch, a breastplate (cuirass) or a quilted gambeson. |
| `shoulders` | `"plate"`, `"lames"` or `"leather"` | none; the page's own is `"plate"` | display | The shoulders: plate pauldrons, layered spaulders (lames) or leather pauldrons. |
| `arms` | `"plate"`, `"mail"` or `"padded"` | none; the page's own is `"plate"` | display | The arms: plate, mail sleeves or padded sleeves. |
| `hands` | `"plate"`, `"leather"` or `"mail"` | none; the page's own is `"plate"` | display | The hands: plate gauntlets, leather gloves or mail mittens. |
| `legs` | `"plate"`, `"mail"` or `"hose"` | none; the page's own is `"plate"` | display | The legs: plate greaves, mail chausses or padded hose. |
| `feet` | `"leather"`, `"sabatons"` or `"shoes"` | none; the page's own is `"leather"` | display | The feet: riding boots (leather), sabatons or turnshoes. |
| `back` | `"none"`, `"cloak"` or `"cape"` | none; the page's own is `"none"` | display | What hangs from the shoulders: nothing, a long cloak in the plume's colour or a short cape in the tabard's. |
| `monarch` | `"a"`, `"b"` or `"c"`, or a long name, `"<pack>/<id>"` | none; the page's own is `"a"` | display | Which of the three monarchs sits in the court, or a patron of a loaded pack by its long name, `"<pack>/<patron>"`. |
| `monarch_skin` | `"fair"`, `"warm"`, `"golden"`, `"tan"`, `"brown"` or `"deep"`, or a long name, `"<pack>/<id>"` | none; the page's own is `"warm"` | display | The monarch's skin tone, or a skin swatch of a loaded pack by its long name, `"<pack>/<swatch>"`. The page's own is the court's own skin. |
| `monarch_hair` | `"black"`, `"dark"`, `"brown"`, `"auburn"`, `"blonde"` or `"silver"`, or a long name, `"<pack>/<id>"` | none | display | The monarch's hair colour, or a hair swatch of a loaded pack by its long name, `"<pack>/<swatch>"`. Left out, each monarch keeps the hair the court draws them with ("As drawn"). |
| `monarch_robe` | `"blue"`, `"forest"`, `"violet"`, `"wine"`, `"teal"` or `"sable"`, or a long name, `"<pack>/<id>"` | none | display | The colour of the monarch's robe, or a tabard swatch of a loaded pack by its long name, `"<pack>/<swatch>"`. Left out, each monarch keeps their own robe (A red, B violet, C green). |
| `pet` | `"cat"`, or a long name, `"<pack>/<id>"` | none; the page's own is `"cat"` | display | The pet who catches the flies the knight cannot, indoors and while the knight is busy: the mouser cat, or a pet of a loaded pack by its long name, `"<pack>/<pet>"`. |
| `pet_coat` | `"calico"` or `"ginger"`, or a long name, `"<pack>/<id>"` | none; the page's own is `"calico"` | display | The pet's coat: the mouser cat's calico, white with ginger and black patches, or ginger tabby; or a coat of a loaded pack's pet by its pack and the coat's id, `"<pack>/<coat>"`, which counts only while that pet is in use. A coat the pet in use does not have gives its first. |
| `foe` | `"goblin"`, or a long name, `"<pack>/<id>"` | none; the page's own is `"goblin"` | display | Who comes for the knight when an address is banned: the goblin, or a foe of a loaded pack by its long name, `"<pack>/<foe>"`. |
| `critter` | `"fly"`, or a long name, `"<pack>/<id>"` | none; the page's own is `"fly"` | display | What a blocked advert turns into: the fly, or a critter of a loaded pack by its long name, `"<pack>/<critter>"`. |
| `props` | `"medieval"`, or a long name, `"<pack>/<id>"` | none; the page's own is `"medieval"` | display | The drawings of the devices, every kind at once: medieval, or a prop set of a loaded pack by its long name, `"<pack>/<prop set>"`. A kind the set does not draw takes the medieval drawing. |
| `overlay` | `"medieval"`, or a long name, `"<pack>/<id>"` | none; the page's own is `"medieval"` | display | The colours and the font of the words over the scene: medieval, or an overlay of a loaded pack by its long name, `"<pack>/<overlay>"`. |
| `words` | `"medieval"`, or a long name, `"<pack>/<id>"` | none; the page's own is `"medieval"` | display | The words of the quiet line and the captions: medieval, or a word set of a loaded pack by its long name, `"<pack>/<word set>"`. |
| `items` | a table whose keys are `main`, `off`, `helmet`, `plume`, `hair`, `torso`, `pauldrons`, `arms`, `gauntlets`, `legs`, `boots` or `back`, each a long name, `"<pack>/<id>"` | none | display | Any slot's item named directly by its long name, `"<pack>/<item>"`, over the key above that chooses the item for that slot: in config.toml a table [look.items], such as main = "kw.base/main.arming". |
| `devices` | a table whose keys are `pi`, `camera`, `machine`, `vm` or `box`, each `"medieval"` or a long name, `"<pack>/<id>"` | none | display | The drawing of one kind of device, over props for that kind: in config.toml a table [look.devices] whose keys are the kinds, each medieval or a prop set of a loaded pack by its long name, `"<pack>/<prop set>"`. |

### [display]

How every display shows the words. A choice made on a wall's settings screen or the admin page is saved over this table, for the whole deployment.

| Key | Values | Default | Scope | What it does |
|---|---|---|---|---|
| `headline` | `"small"`, `"medium"` or `"large"` | none; the page's own is `"medium"` | display | The size of the headline. |
| `clock` | `24` or `12` | none; the page's own is `24` | display | Whether the clock shows 24 hours or 12. |
| `temperature` | `"celsius"` or `"fahrenheit"` | none; the page's own is `"celsius"` | display | Whether the temperature by the clock is in degrees Celsius or Fahrenheit. It converts the weather's temperature alone; the household's own readings are shown as their sources give them. |
| `server_details` | `true` or `false` | none; the page's own is `false` | display | Whether a third line shows the last backup, the running containers and the adverts blocked while nothing is wrong. Off, they are on the Status page. |
| `helmet_indoors` | `true` or `false` | none; the page's own is `false` | display | Whether the helmet stays on in the house and the smithy. |
| `lightning` | `true` or `false` | none; the page's own is `true` | display | Whether thunder lights the sky with a flash. Off, a storm is dark rain and cloud with no flash. The flash lights the sky alone, so the status colours stay true. |
| `seasons` | `true` or `false` | none; the page's own is `true` | display | Whether the world's seasonal decorations show at all. Each season and holiday also has a switch of its own. |
| `season_valentine` | `true` or `false` | none; the page's own is `true` | display | Whether Valentine's Day's hearts and roses show, 10 to 14 February. |
| `season_stpatrick` | `true` or `false` | none; the page's own is `true` | display | Whether St Patrick's Day's shamrocks and bunting show, 13 to 17 March. |
| `season_blossom` | `true` or `false` | none; the page's own is `true` | display | Whether the spring blossom shows, in April, or October south of the equator. |
| `season_pride` | `true` or `false` | none; the page's own is `false` | display | Whether Pride Month's rainbow banners and bunting show through June. |
| `season_solstice` | `true` or `false` | none; the page's own is `true` | display | Whether midsummer's straw sun and flowers show, 18 to 24 June, or 18 to 24 December south of the equator. |
| `season_harvest` | `true` or `false` | none; the page's own is `true` | display | Whether the harvest's wheat, apples and corn dolly show, 20 September to 19 October, or 20 March to 19 April south of the equator. |
| `season_halloween` | `true` or `false` | none; the page's own is `true` | display | Whether Halloween's pumpkins, ghost and bats show, 24 to 31 October. |
| `season_bonfire` | `true` or `false` | none; the page's own is `true` | display | Whether Bonfire Night's Catherine wheel and brazier show, 1 to 5 November. |
| `season_midwinter` | `true` or `false` | none; the page's own is `true` | display | Whether Midwinter's holly and candles show, 1 December to 1 January. |
| `season_anniversary` | `true` or `false` | none; the page's own is `true` | display | Whether a raspberry pie and bunting show on the anniversary of the day the knight first went on watch. |
| `season_household` | `true` or `false` | none; the page's own is `true` | display | Whether bunting and a cake show on the household's own dates, which are set on a wall's Seasons page. |

### [quiet]

The scenes that take turns while all is quiet, for every display. A choice made on a wall's settings screen or the admin page is saved over this table, for the whole deployment.

| Key | Values | Default | Scope | What it does |
|---|---|---|---|---|
| `scenes` | one or more quiet scenes, each once: `"battlement"`, `"camp"`, `"house"`, `"yard"` or `"smithy"`, or long names, `"<pack>/<id>"` | none; the page's own is `["battlement", "camp", "house", "yard", "smithy"]` | display | The quiet scenes, in the order they take turns: the five the page ships with, or quiet scenes of a loaded pack by their long names, `"<pack>/<scene>"`. A scene that is bought, such as the tavern, is not named here: the page adds it at the end once it is open. |
| `minutes` | a whole number of minutes, from 1 to 240 | none; the page's own is `10` | display | How long each quiet scene shows. The demo shows each for a minute while nothing sets it. |

### [scenes]

Where the knight acts out each condition that more than one scene can play, for every display. A condition left out plays in its own scene. In config.toml each key is a condition and each value a scene, by its short name or a scene of a loaded pack by its long name, `"<pack>/<scene>"`; a scene that cannot act its condition is ignored, and the condition plays in its own.

| Key | Values | Default | Scope | What it does |
|---|---|---|---|---|
| `attack` | any scene, or a long name, `"<pack>/<id>"`; the page acts it in `"battlement"`, `"camp"` or `"yard"` | none; the page's own is `"battlement"` | display | Where the knight acts out an attack. |
| `disk_full` | any scene, or a long name, `"<pack>/<id>"`; the page acts it in `"yard"` or `"cellar"` | none; the page's own is `"cellar"` | display | Where the knight acts out a full disk. |
| `backup_overdue` | any scene, or a long name, `"<pack>/<id>"`; the page acts it in `"battlement"`, `"camp"`, `"house"`, `"yard"`, `"cellar"` or `"tavern"` | none; the page's own is `"house"` | display | Where the knight acts out an overdue backup. |
| `pi_silent` | any scene, or a long name, `"<pack>/<id>"`; the page acts it in `"battlement"`, `"camp"`, `"house"` or `"tavern"` | none; the page's own is `"house"` | display | Where the knight acts out a silent Pi. |
| `cpu_hot` | any scene, or a long name, `"<pack>/<id>"`; the page acts it in `"battlement"`, `"camp"`, `"house"`, `"yard"`, `"cellar"` or `"smithy"` | none; the page's own is `"yard"` | display | Where the knight acts out a machine under strain: its CPU or its memory, on any watched machine. The knight trains, and is bloated as well while a machine is short of memory. |

### [economy]

What the knight earns, for the whole household: the speed, and under it every wage and bounty at the normal speed. A choice made on a wall's Economy tab or the admin page is saved over this table, for the whole deployment, and the collector earns at what the walls show. Item prices are the packs' and are not set here. With the realm off ([realm]) nothing is earned.

| Key | Values | Default | Scope | What it does |
|---|---|---|---|---|
| `preset` | `"slow"`, `"normal"` or `"fast"` | none; the page's own is `"normal"` | display | How fast the knight earns: every wage and bounty below is multiplied by 0.5 at slow, 1 at normal and 2 at fast. Renown is not. |
| `wage` | a number, from 0 to 1000 | none; the page's own is `12.0` | display | Crowns an hour the knight earns on patrol, before the speed is applied. What the knight is doing changes it: times work_times at work, times sleep_times asleep. 0 pays no wage. |
| `work_times` | a number, from 1 to 10 | none; the page's own is `2.0` | display | What the hourly wage is multiplied by while the knight is at work: at court, in the smithy. |
| `sleep_times` | a number, from 0 to 1 | none; the page's own is `0.5` | display | What the hourly wage is multiplied by while the knight sleeps through the night watch. 0 pays nothing at night. |
| `device_wage` | a number, from 0 to 100 | none; the page's own is `1.0` | display | Crowns an hour each device on watch adds to the wage, up or down alike, before the speed is applied. 0 pays nothing for devices. |
| `goblin_bounty` | a number, from 0 to 1000 | none; the page's own is `2.0` | display | Crowns a goblin banished pays, before the speed is applied: each address a ban names. At most 25 a day pay. 0 pays nothing for goblins. |
| `crate_bounty` | a number, from 0 to 1000 | none; the page's own is `5.0` | display | Crowns a crate delivered pays, before the speed is applied: each import of a film, an episode or an album. At most 10 a day pay. 0 pays nothing for crates. |
| `flies_bounty` | a number, from 0 to 1000 | none; the page's own is `5.0` | display | Crowns each hundred flies pay, before the speed is applied: the adverts blocked, at most 8 flies a read. At most 600 flies a day pay. 0 pays nothing for flies. |
| `backup_bounty` | a number, from 0 to 1000 | none; the page's own is `20.0` | display | Crowns a backup done pays, before the speed is applied. At most 4 a day pay. 0 pays nothing for backups. |
| `update_bounty` | a number, from 0 to 1000 | none; the page's own is `10.0` | display | Crowns an update run finished pays, before the speed is applied: each time Updating clears. At most 4 a day pay. 0 pays nothing for updates. |
| `stream_bounty` | a number, from 0 to 1000 | none; the page's own is `5.0` | display | Crowns a stream finished pays, before the speed is applied. At most 10 a day pay. 0 pays nothing for streams. |
| `fix_reward` | a number, from 0 to 1000 | none; the page's own is `15.0` | display | Crowns a fault fixed pays, before the speed is applied: each condition at warning or critical that clears, every time. At most 20 a day pay. 0 pays nothing for fixes. |
| `day_bonus` | a number, from 0 to 10000 | none; the page's own is `50.0` | display | Crowns each full local day the collector ran without a gap pays, before the speed is applied, at the first poll after the midnight that ends it. 0 pays nothing for days. |
| `knight_shops` | `true` or `false` | none; the page's own is `true` | display | Whether the knight buys the head of the wish list once the purse covers it. Off, the knight only saves, and every purchase is made from the Shop tab. |

### [realm]

The realm, the knight's purse and shop: on or off, and everything free to place. Set in config.toml or on the admin page, never on a wall.

| Key | Values | Default | Scope | What it does |
|---|---|---|---|---|
| `enabled` | `true` or `false` | `true` | household | Whether the knight earns, keeps a purse and shops. false turns the realm off: no tally and no lectern on the walls, no earning, no shop and no counting of creatures or towards trophies, and the realm file is left as it is; true again resumes from it, with no pay for the time it was off. Items already bought stay where they hang. |
| `open` | `true` or `false` | `false` | household | Whether every item is free to place. true opens the stores: the knight does not shop and nothing is bought, while earning and renown go on. |

### Providers

The services the sections read through a kind can read, each by its provider. A section with `from` reads the provider it names, of its own kind; any other reads the provider of its own name. Each entry of a list such as `[[sources.imports]]` names its provider in `from`. A provider names the credentials it reads from `.env`, `KW_<SECRET>_<FIELD>`, where `<SECRET>` is the section's `secret`, the provider's id when it is left out. [providers.md](./providers.md) describes the provider files.

| Provider | Kind | Service | Read by | Credentials |
|---|---|---|---|---|
| `adguard` | adblock | [AdGuard Home](https://github.com/AdguardTeam/AdGuardHome/blob/master/openapi/openapi.yaml) | `[sources.adblock]` by default | `KW_ADGUARD_USERNAME`, `KW_ADGUARD_PASSWORD` |
| `beszel` | usage | [Beszel](https://beszel.dev/guide/rest-api) | `[[sources.usage]]` with `from = "beszel"` | `KW_BESZEL_USERNAME`, `KW_BESZEL_PASSWORD` |
| `fail2ban` | security | [fail2ban](https://github.com/fail2ban/fail2ban/blob/master/fail2ban/server/database.py) | `[sources.security]` by default | none |
| `glances` | usage | [Glances 4](https://glances.readthedocs.io/en/latest/api/restful.html) | `[[sources.usage]]` with `from = "glances"` | none |
| `glances_basic` | usage | [Glances 4, with a password](https://glances.readthedocs.io/en/latest/api/restful.html) | `[[sources.usage]]` with `from = "glances_basic"` | `KW_GLANCES_BASIC_USERNAME`, `KW_GLANCES_BASIC_PASSWORD` |
| `jellyfin` | streams | [Jellyfin](https://api.jellyfin.org/) | `[sources.streams]` with `from = "jellyfin"` | `KW_JELLYFIN_API_KEY` |
| `lidarr` | imports | [Lidarr](https://github.com/Lidarr/Lidarr/blob/develop/src/Lidarr.Api.V1/openapi.json) | `[sources.lidarr]`, `[[sources.imports]]` with `from = "lidarr"` | `KW_LIDARR_API_KEY` |
| `pihole` | adblock | [Pi-hole 6](https://docs.pi-hole.net/api/) | `[sources.adblock]` with `from = "pihole"` | `KW_PIHOLE_PASSWORD` |
| `plex` | streams | [Plex Media Server](https://developer.plex.tv/pms/) | `[sources.streams]` with `from = "plex"` | `KW_PLEX_TOKEN` |
| `prometheus` | usage | [Prometheus (node_exporter)](https://prometheus.io/docs/prometheus/latest/querying/api/) | `[[sources.usage]]` with `from = "prometheus"` | none |
| `prometheus_basic` | usage | [Prometheus (node_exporter), with a login](https://prometheus.io/docs/prometheus/latest/querying/api/) | `[[sources.usage]]` with `from = "prometheus_basic"` | `KW_PROMETHEUS_BASIC_USERNAME`, `KW_PROMETHEUS_BASIC_PASSWORD` |
| `radarr` | imports | [Radarr](https://github.com/Radarr/Radarr/blob/develop/src/Radarr.Api.V3/openapi.json) | `[sources.radarr]`, `[[sources.imports]]` with `from = "radarr"` | `KW_RADARR_API_KEY` |
| `sonarr` | imports | [Sonarr](https://github.com/Sonarr/Sonarr/blob/main/src/Sonarr.Api.V3/openapi.json) | `[sources.sonarr]`, `[[sources.imports]]` with `from = "sonarr"` | `KW_SONARR_API_KEY` |
| `tautulli` | streams | [Tautulli](https://github.com/Tautulli/Tautulli/wiki/Tautulli-API-Reference) | `[sources.streams]` by default | `KW_TAUTULLI_API_KEY` |
| `technitium` | adblock | [Technitium DNS Server](https://github.com/TechnitiumSoftware/DnsServer/blob/master/APIDOCS.md) | `[sources.adblock]` with `from = "technitium"` | `KW_TECHNITIUM_TOKEN` |
| `tracearr` | streams | [Tracearr](https://github.com/connorgallopo/Tracearr/blob/main/apps/server/src/routes/publicV2.openapi.ts) | `[sources.streams]` with `from = "tracearr"` | `KW_TRACEARR_API_KEY` |

### .env

Every variable the project reads from `.env`. The paths are the folders and files `compose.yaml` mounts, a Docker volume or a host path, the server's address and port are where it publishes the bundled server, the admin password reaches the server alone, `KW_ANALYTICS` turns the collector's usage counts on, `KW_VERSION` pins the published image both services run, and the credentials reach the collector alone.

| Variable | Scope | Values | Default | What it is |
|---|---|---|---|---|
| `KW_OUT` | path | empty for the volume out, or a host folder, such as `./var/out` | `out` | Where the collector writes state.json. Left empty, the Docker volume out (knightwatcher_out), which starts owned by the collector's account. A host folder instead, such as one a web server of your own serves, must exist and be writable by uid 10001. Mounted at /out in both containers, read-only in the server's, which serves it as data/: state.json, and the packs placed in its packs/ folder, which the page reads. |
| `KW_BACKUP_LOG` | path | a host file, such as `/var/log/backup.log` | `/dev/null` | The host's backup log, a single file. Mounted read-only at /host/backup.log. Left empty, /dev/null, which reads as an empty log and raises nothing: point it at the real log once there is one. |
| `KW_DATA_DISK` | path | a host folder, such as `/data/lost+found` | `./providers` | Any folder on the data volume, so the collector can see the volume's size. Mounted read-only at /host/disks/data. An empty folder shares nothing but the size. Left empty, the repository's providers folder, which the collector reads already, on whichever disk holds the checkout: point it at a folder on the disk to watch. |
| `KW_VAR` | path | empty for the volume var, or a host folder, such as `./var` | `var` | Where the collector keeps its memory between restarts, the realm's purse and items among it. Left empty, the Docker volume var (knightwatcher_var), which starts owned by the collector's account. A host folder instead must exist and be writable by uid 10001. Mounted at /var/lib/knightwatcher. |
| `KW_PROVIDERS` | path | a host path, such as `./providers` | `./providers` | The host folder of provider files of your own, for services no built-in provider reads. Mounted read-only at /etc/knightwatcher/providers in both containers: the collector reads the files, and the server checks a change on the admin page by them. Must exist and be readable by uid 10001; the repository's own providers folder, empty, is the default. |
| `KW_SERVER_VAR` | path | empty for the volume server, or a host folder, such as `./var/server` | `server` | Where the bundled server keeps its own files: the settings saved for every display, in settings.json, and those set on the admin page, in admin.json, with the admin page's sessions. Left empty, the Docker volume server (knightwatcher_server), which starts owned by the server's account. A host folder instead must exist and be writable by uid 10001. Mounted at /var/lib/knightwatcher-server, the one place the server writes, and read-only at the same place in the collector, which takes up admin.json and reads the shared settings and the orders from the walls. |
| `KW_SERVER_ADDRESS` | server | an address of this host, or 0.0.0.0 for every IPv4 address, such as `192.0.2.3` | required | The host address the bundled server is published on. Required, so that where the walls can be reached is chosen rather than inherited: docker compose refuses to start without it. One of the host's own addresses, such as its address on the home network, keeps it to that network; 127.0.0.1 keeps it to this machine, for a reverse proxy or a monitor on the host; 0.0.0.0 publishes it on every IPv4 address, a public one included, and Docker's published ports go around a host firewall such as ufw. An IPv6 address goes in brackets, such as [2001:db8::3]. |
| `KW_SERVER_PORT` | server | a TCP port number from 1 to 65535, such as `8080` | `8080` | The host port the bundled server is published on. The server listens on 8080 inside its container whatever this is. |
| `KW_SERVER_HOSTS` | server | host names separated by commas, or empty for the machine's addresses alone, such as `knightwatcher.example.com, wall.lan` | empty | The names the bundled server answers to, beside any IP address of the machine and localhost, which it always answers to: a reverse proxy's name, or a name your router or mDNS gives the machine, such as wall.lan. A request for any other name is refused with 421, so that a page on another site whose name is made to point at this server (DNS rebinding) can neither read the state file nor change a setting. * answers to every name and turns that protection off. |
| `KW_ADMIN_PASSWORD` | server | a password of at least 12 characters, or empty to leave the admin page off, such as `a-long-password-of-your-own` | empty | The password of the admin page, which changes what the collector watches. Passed to the server alone, never shown, logged or written anywhere else. Left empty, or shorter than 12 characters, the admin page stays off and says why; the walls work as before. A change needs the containers made again, which signs every browser out. |
| `KW_VERSION` | image | latest, a release (X.Y.Z), or a release line (X.Y) for its latest fix, such as `0.1.0` | `latest` | The release of the published image, ghcr.io/knightwatcher-io/knightwatcher, that both containers run. Left empty or out, it is latest, the newest release; a release such as 0.1.0 pins the install to it, so that it changes only when this does. docker compose pulls a release it does not have yet; docker compose build builds the checkout under the same name instead. A change needs the containers made again. |
| `KW_ANALYTICS` | collector | on to send the usage counts; off, empty or anything else sends nothing, such as `on` | empty | The collector's usage counts, off unless turned on: set to on, at start and every six hours it sends the project a random install id, the version, its uptime, the world and the built-in parts in use, which sources are on, how many imports, checks and displays there are, and whether the realm is on and its speed, never a name, title, address or credential (docs/telemetry.md). Passed to the collector alone. Otherwise it sends nothing and makes no install id; a value other than on, off or empty is also logged as a warning. A change needs the containers made again. |
| `KW_TAUTULLI_API_KEY` | credential | 32 hexadecimal characters, such as `0123456789abcdef0123456789abcdef` | none | Tautulli's API key, for the tautulli provider, which [sources.streams] reads by default. In Tautulli: Settings, Web Interface, API, with Enable API ticked. Read when the source is enabled; its `secret` setting names the variable. |
| `KW_PLEX_TOKEN` | credential | a Plex token, such as `AbCdEfGhIjKlMnOpQrSt` | none | The Plex token of the server's owner, for the plex provider, which [sources.streams] reads with from = "plex". Plex lists every stream to its owner alone. In Plex Web, signed in as the owner: any library item's menu, Get Info, View XML; the X-Plex-Token at the end of the address it opens. It is sent in the X-Plex-Token header, never in the address. A Plex token reaches the owner's whole account: keep it as you would the password. Read when the source is enabled; its `secret` setting names the variable. |
| `KW_TRACEARR_API_KEY` | credential | trr_pub_ and 43 letters, digits, - and _, such as `trr_pub_AbCdEfGhIjKlMnOpQrStUvWxYz0123456789-_AbCdE` | none | Tracearr's public API key, for the tracearr provider, which [sources.streams] reads with from = "tracearr". Made by Tracearr's owner: Settings, Data & API, API, Generate Key. It is sent in the Authorization header as a bearer token, never in the address. The key reads all of Tracearr's data and can stop a stream: keep it as you would the password. Tracearr keeps one key, and Regenerate ends the old one for whatever else uses it. Read when the source is enabled; its `secret` setting names the variable. |
| `KW_JELLYFIN_API_KEY` | credential | 32 hexadecimal characters, such as `0123456789abcdef0123456789abcdef` | none | A Jellyfin API key, for the jellyfin provider, which [sources.streams] reads with from = "jellyfin". Made by a Jellyfin administrator: Dashboard, API Keys, the + button. It is sent in the Authorization header, never in the address. A key sees every user's sessions and has an administrator's rights over all of Jellyfin: keep it as you would the password. Read when the source is enabled; its `secret` setting names the variable. |
| `KW_ADGUARD_USERNAME` | credential | a user name, such as `knightwatcher` | none | The user name of an AdGuard Home login, for the adguard provider, which [sources.adblock] reads by default. AdGuard Home has no API keys: the collector signs in as a user of its web interface. Read when the source is enabled; its `secret` setting names the variable. |
| `KW_ADGUARD_PASSWORD` | credential | a password, such as `an-invented-password` | none | That login's password. AdGuard Home locks an address out for 15 minutes after five bad logins. Read when the source is enabled; its `secret` setting names the variable. |
| `KW_PIHOLE_PASSWORD` | credential | a password, such as `an-invented-app-password` | none | A Pi-hole 6 app password, for the pihole provider, which [sources.adblock] reads with from = "pihole". In Pi-hole: Settings, Web interface / API, Configure app password. The web password works too, but not with two-factor authentication on, since the collector cannot give a code. Version 5 is not supported. Read when the source is enabled; its `secret` setting names the variable. |
| `KW_TECHNITIUM_TOKEN` | credential | 64 hexadecimal characters, such as `0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef` | none | A Technitium DNS Server API token, for the technitium provider, which [sources.adblock] reads with from = "technitium". In Technitium, signed in as a user of its own in no group but Everyone, which can view but change nothing: the user menu, Create API Token. The token does not expire. It is sent in the Authorization header, which needs Technitium 15 or later. Read when the source is enabled; its `secret` setting names the variable. |
| `KW_SONARR_API_KEY` | credential | 32 hexadecimal characters, such as `fedcba9876543210fedcba9876543210` | none | Sonarr's API key, for the sonarr provider, which [sources.sonarr] reads. In Sonarr: Settings, General, Security, API Key. Read when the source is enabled; its `secret` setting names the variable. |
| `KW_RADARR_API_KEY` | credential | 32 hexadecimal characters, such as `00112233445566778899aabbccddeeff` | none | Radarr's API key, for the radarr provider, which [sources.radarr] reads. In Radarr: Settings, General, Security, API Key. Read when the source is enabled; its `secret` setting names the variable. |
| `KW_LIDARR_API_KEY` | credential | 32 hexadecimal characters, such as `0f1e2d3c4b5a69780f1e2d3c4b5a6978` | none | Lidarr's API key, for the lidarr provider, which [sources.lidarr] reads. In Lidarr: Settings, General, Security, API Key. Read when the source is enabled; its `secret` setting names the variable. |
| `KW_PROMETHEUS_BASIC_USERNAME` | credential | a user name, such as `knightwatcher` | none | A user name of the basic_auth_users in Prometheus's web config, for the prometheus_basic provider, which an entry of [[sources.usage]] reads with from = "prometheus_basic". Prometheus marks its basic authentication experimental; one behind a proxy that wants a token needs a provider file of your own. Read when the source is enabled; its `secret` setting names the variable. |
| `KW_PROMETHEUS_BASIC_PASSWORD` | credential | a password, such as `an-invented-password` | none | That user's password as typed: the web config keeps its bcrypt hash. Sent with every query as HTTP basic credentials, so use an https url where the network is not your own. Read when the source is enabled; its `secret` setting names the variable. |
| `KW_BESZEL_USERNAME` | credential | an email address, such as `watcher@example.com` | none | The email of a Beszel user, for the beszel provider, which an entry of [[sources.usage]] reads with from = "beszel". A user of the hub's users, never a superuser, with the watched systems shared with it; a user of its own is best. The collector logs in once and keeps the token it is given. Read when the source is enabled; its `secret` setting names the variable. |
| `KW_BESZEL_PASSWORD` | credential | a password, such as `an-invented-password` | none | That user's password. Beszel answers a wrong one with 400, which the collector counts as refused credentials and pauses for 20 minutes. Read when the source is enabled; its `secret` setting names the variable. |
| `KW_GLANCES_BASIC_USERNAME` | credential | a user name, such as `glances` | none | Glances's user name, for the glances_basic provider, which an entry of [[sources.usage]] reads with from = "glances_basic": glances, unless Glances was started with --username. Read when the source is enabled; its `secret` setting names the variable. |
| `KW_GLANCES_BASIC_PASSWORD` | credential | a password, such as `an-invented-password` | none | The password Glances was started with (--password). Sent with every read as HTTP basic credentials, so use an https url where the network is not your own. Read when the source is enabled; its `secret` setting names the variable. |
| `KW_WEATHER_API_KEY` | credential | an Open-Meteo API key, or empty for none, such as `AbCdEfGhIjKlMnOp0123` | none | The key of Open-Meteo's paid API, for [sources.weather] with url set to https://customer-api.open-meteo.com, or the key a copy of Open-Meteo run by yourself asks for. Optional: Open-Meteo's free API, the default, takes none, and left empty no key is sent. When set, it goes in the address as apikey, to url alone. Read when the source is enabled; its `secret` setting names the variable. |

<!-- settings-reference:end -->

## Notes on the settings

### Sources

A source runs when its `[sources.<name>]` table is present and its `enabled` is not `false`.
Between reads its last reading stands, and it raises no events. An `every_s` below `interval_s`
means every poll.

`[sources.host]` is the machine Under strain watches today, its CPU and memory judged against
`[conditions.cpu_hot]` ([collector.md](./collector.md#under-strain)). Its `name` is what the wall
calls it, `Host` by default: `HOST CPU 97%`. A name of up to seven characters always shows whole
beside the resource, and one of up to four beside `MEMORY`. When it is the name of a device,
ignoring case, the condition's entry in the state file gives that device's place.

`[sources.containers]` reads a Docker API proxy, never the Docker socket itself;
[Installing](./install.md#a-docker-api-proxy-for-the-containers) has a recipe for one.

`[sources.streams]`, `[sources.adblock]` and `[sources.security]` read a service through a
provider, named by `from`: `tautulli`, `adguard` and `fail2ban`, the defaults, so a table without
`from` reads the default. `[sources.security]` reads fail2ban's own database
([below](#fail2bans-database)).
`[sources.sonarr]`, `[sources.radarr]` and `[sources.lidarr]` read the provider of their own
name. `[sources.lidarr]` gives one import for each album, once every track of it has imported,
never one for each track. A `from` that
names no provider, or a provider of another kind, is refused by name
(`sources.streams.from: unknown provider "plx"; use jellyfin, plex, tautulli or tracearr`), so a typo never falls back to the
default. A source that is off is checked when it is turned on, as for its other settings.
[providers.md](./providers.md) describes the provider files.

`from` may also name a provider file of your own, by its id: a file in the providers folder beside
`config.toml` (`providers_dir`, mounted from `KW_PROVIDERS`), described in
[providers.md](./providers.md#your-own-provider-files). Such a file may declare settings of its
own, which the section that chooses it may then set:

```toml
[sources.streams]
from = "myflix"                    # providers/myflix.toml
url = "http://192.0.2.20:8080"
page_size = 20                     # declared by myflix.toml; reads KW_MYFLIX_TOKEN
```

Each is checked against the file's declaration (its type, `min`, `max` and `values`), and one left
out takes the file's default. A key that the chosen provider does not declare is refused by name
(`sources.streams.page_size: not used by tautulli`). A `from` naming a file that failed its checks
is not refused: that source runs and fails at every read
(`provider myflix refused; see the settings problems`) while the file's problems are in the state
file and on the admin page. A file of the imports kind is chosen by an entry of
`[[sources.imports]]` ([below](#more-imports)).

A key of the section itself that the chosen provider does not use is refused by name too:
`sources.security.url: not used by fail2ban` (and `verify_tls`), and `sources.security.database:
not used by mybans` with a provider file of your own, `mybans`, of the security kind. The admin
page's Download config.toml writes such a key commented.

### The weather

`[sources.weather]` gives the wall a real day and night and the weather where you live: the sky
turns from dawn to day to dusk to night by the sunrise and the sunset, the sun and the moon cross
it, and rain, snow, fog, storms and the wind come and go as they do outside. It is off until you
write the table, and with it off every wall draws the night, clear and calm. Turning it on needs
the location alone:

```toml
[sources.weather]
latitude = 51.50
longitude = -0.12
```

**What is sent.** Every 15 minutes by default (`every_s`, at least 10 minutes), plus up to three
minutes drawn at random each time, the collector asks the address in `url` for the weather, the
temperature, the sun times and the next 48 hours' rain at the latitude and the longitude rounded
to two decimal places, about a kilometre, all in the one request.
Nothing more precise leaves the host, nor is it logged or kept, whatever `config.toml` holds. By
default the address is Open-Meteo's free API, `https://api.open-meteo.com`, which needs no key and
is for non-commercial use. A business sets `url` to Open-Meteo's paid API,
`https://customer-api.open-meteo.com`, with its key in `.env` as `KW_WEATHER_API_KEY`, or to a copy
of Open-Meteo it runs itself; the key is sent to that address alone, as `apikey`, and left empty
nothing is sent for it. Open-Meteo's own terms apply to what it is sent, and its data is under CC BY
4.0: each wall's status page credits it. The usage counts name the weather by its name alone, never
its location, address or key.

**What `state.json` then holds.** The weather now, the wind, the temperature in degrees Celsius,
the sunrise and sunset of yesterday and the coming week, and rain on the way
([state.md](./state.md#fields)). Anyone who can read the file could work out
roughly where the house is from the sun times, to within some tens of kilometres, which is one more
reason to keep the display on your own network ([security.md](./security.md#the-page)).

**The weather on the wall.** The sky draws the weather, and the readout under the clock puts its
rain, snow or sleet in words: before a spell its start, `7° · RAIN 21:00`, and once it has started
only its end, `7° · RAIN UNTIL 23:00` ([display.md](./display.md#the-calm-screen)). Likely means
the hour's forecast is for rain, snow or sleet and its chance is at least 50%, so a passing shower
at a small chance is left out. The collector works out rain on the way and the spells of wet
hours from the same request, with nothing more sent, and the rain goes from the readout once the
weather has not been read for two hours ([collector.md](./collector.md#rain-on-the-way)). Its
times are each display's own clock, in its zone, beside the clock they stand by.

**Every key is set here alone.** `enabled`, the location, `every_s`, `url`, `verify_tls` and
`secret` decide whether the location is sent and where, so the admin page shows them and cannot
change them. A change to the table is taken up between polls like any other. A changed location
drops the reading the collector kept for the old one.

**The flash.** `lightning` in `[display]` turns the lightning flash off for every display that has
not chosen for itself: a storm is then dark rain and cloud with no flash. Each wall may choose on
its settings screen's Display page ([display.md](./display.md#the-settings-screen)).

**The seasons.** `seasons` in `[display]` turns the world's seasonal decorations off for every display
that has not chosen for itself, and each season and holiday has a switch of its own beside it,
`season_halloween` and the rest. All are on unless set but `season_pride`. With `seasons` off none
shows, whatever its own switch says; with it on, a season switched off gives way to the next that is
on that day. Each wall may choose on its settings screen's Seasons page, and the admin page has every
switch under Household display.

**The household's own dates.** Birthdays and the like, and the day the knight first went on watch, are
set on a wall's Seasons page and nowhere else: they have no table in `config.toml`, and the admin page
does not show them. The bundled server keeps them with the shared settings, in `settings.json`, so
anyone who can open the display can read every name and date
([display.md](./display.md#the-shared-settings)). `season_household` and `season_anniversary` switch
off what they put up.

**The temperature.** Each wall shows the temperature under its clock, as a whole number of degrees
with no letter, followed by the rain of the day, `7° · RAIN 18:00`, while all is quiet, through
the night and beside a headline that is not a warning. It is shown while the reading is no more than two hours old, and never under a warning or
a critical condition. `temperature = "fahrenheit"` in `[display]` gives it in degrees Fahrenheit
(`45°`) on every display that has not chosen for itself, and each wall may choose on its Display
page. The setting converts the weather's temperature alone: the household's readings of
`[[sources.json]]` are shown as their sources give them. The rain's times follow each display's
own clock, 24 or 12-hour, in its zone.

**Server details.** `server_details = true` in `[display]` keeps a third line on the calm screen
of every display that has not chosen for itself, under the weather and the day: `ALL QUIET · backup
03:12 · 29 up · 4,812 ads slain`, the last backup, the running containers and the adverts blocked.
Off, the default, they are on each wall's Status page, and the wall shows a third line only for a
source it cannot read or when nothing is watched ([display.md](./display.md#the-calm-screen)).

**Far north and far south.** Under a midnight sun the state file holds no sunrise or sunset, the
same as in a polar night, so the wall draws night until the sun sets again.

### More imports

`[[sources.imports]]` reads more services whose imports are wanted, beyond the three sections: a
second Sonarr, Radarr or Lidarr, or a service a provider file of your own of the imports kind
reads. Each entry is a table of its own, at most 16, and a source of its own:

```toml
[[sources.imports]]
name = "sonarr-4k"                 # the source imports:sonarr-4k
from = "sonarr"                    # any imports provider: sonarr, radarr, lidarr or your own
url = "http://192.0.2.34:8989"
secret = "sonarr_4k"               # reads KW_SONARR_4K_API_KEY

[[sources.imports]]
name = "books"
from = "shelf"                     # providers/shelf.toml; reads KW_SHELF_API_KEY
url = "http://192.0.2.36:8080"
```

- **Its name** is 1 to 20 of `a-z`, `0-9` and `-`, starting with a letter or digit, and makes the
  source `imports:<name>`: its entry in the state file's `sources`, its markers in the memory file,
  and the name `--probe` takes (`--probe imports:sonarr-4k`). Two entries with one name are
  refused, and so are `sonarr`, `radarr` and `lidarr`, the names of the sections, so that two
  sources never look alike.
- **`from`** is required and names a provider of the imports kind, by its id; there is no default.
  A file of your own that failed its checks is not refused here, as for a section: that source
  fails at every read.
- **`secret`** is the provider's id when left out, as for a section, so an entry `from = "sonarr"`
  reads `KW_SONARR_API_KEY`. A second Sonarr has a key of its own, so it needs a
  `secret` of its own, and its variable reaches the collector only when `compose.override.yaml`
  names it ([.env](#env-the-mounts-the-servers-address-and-credentials) has the snippet).
- **One service once.** Two enabled sources that read one provider at one address would raise
  every import twice, so the entry is refused
  (`sources.imports[0].url: sonarr at this address is read by [sources.sonarr] already; remove
  one`). The host is compared in any case and the path without a final slash; a second Sonarr at
  another address is no clash.
- **The rest** (`enabled`, `every_s`, `url`, `verify_tls` and any setting its provider declares)
  is checked as for a section, and an entry that is off needs only its name and `from`.

The admin page lists the entries with what each reads and how it is doing, but they are set in
`config.toml` alone; its Download config.toml writes them as the file has them.

`verify_tls` is on every section that reads a service over `http` or `https`, and `true` by
default: the certificate of an `https` `url` is checked, as it always was. `false` reads a
service whose certificate is self-signed, as a Pi-hole's or a NAS's usually is; the connection is
still encrypted, but nothing proves it reaches the service named, so a credential sent over it is
only as safe as the network between. It is refused with an `http` `url`
(`sources.adblock.verify_tls: only applies with an https url`), where it would do nothing.

### Machines under strain

Under strain (`[conditions.cpu_hot]`) watches this host's CPU and memory, and those of any machine
an entry of `[[sources.usage]]` lists. Each entry is a table of its own, at most 16, and a source
of its own, `usage:<name>`, read every 30 seconds by default (`every_s`, 10 to 3600). It reads a
service through a provider of the usage kind ([providers.md](./providers.md#the-usage-kind)), or
one JSON address for one machine (`from = "json"`):

| `from` | Reads | `id` of each machine | Credentials |
|---|---|---|---|
| `prometheus` | node_exporter's series in Prometheus, by two instant queries; settings `match` (label matchers, default `job!=""`) and `range` (the CPU rate's, default `2m`) | the series' `instance` label, `192.0.2.40:9100` | none |
| `prometheus_basic` | the same, from a Prometheus whose web config asks for basic credentials | as above | `KW_PROMETHEUS_BASIC_USERNAME`, `KW_PROMETHEUS_BASIC_PASSWORD` |
| `beszel` | a Beszel hub's systems that are up, as a user they are shared with | the system's name in Beszel | `KW_BESZEL_USERNAME` (the email), `KW_BESZEL_PASSWORD` |
| `glances` | one Glances 4, on its own port, 61208 by default | none: one machine | none |
| `glances_basic` | the same, started with `--password` | none: one machine | `KW_GLANCES_BASIC_USERNAME`, `KW_GLANCES_BASIC_PASSWORD` |
| `json` | one JSON address, the entry's `cpu` and `memory` paths | none: one machine | with `header`, `KW_<SECRET>_HEADER` |
| a file of your own | as it says | when it reads several machines | as it names |

```toml
[[sources.usage]]
name = "beszel"                    # the source usage:beszel
from = "beszel"                    # reads KW_BESZEL_USERNAME and KW_BESZEL_PASSWORD
url = "http://192.0.2.5:8090"
machines = [
  { id = "nas-01", name = "NAS 2" },
  { id = "buildbox", name = "Buildbox", cpu_pct = 95 },
]

[[sources.usage]]
name = "prometheus"
from = "prometheus"
url = "http://192.0.2.7:9090"
match = 'job="node"'               # only the series of the job named node
machines = [{ id = "192.0.2.41:9100", name = "Gatehouse" }]

[[sources.usage]]
name = "nas-status"                # the source usage:nas-status
from = "json"                      # one JSON address, one machine
url = "http://192.0.2.40:8080/api/status"   # given whole, path and query
cpu = "$.cpu.busy_pct"             # where CPU busy is, in percent
memory = "$.memory.used_pct"       # where memory used is, in percent
machines = [{ name = "NAS", memory_pct = 95 }]
```

A Beszel user for the collector is a user of the hub's users (Beszel's Settings, Users), never a
superuser, with the systems to watch shared with it.
Beszel answers a wrong password with 400, which the collector counts as refused credentials and
pauses for 20 minutes, and a user with no systems shared reads as refused too
(`Beszel lists no systems for this user: a wrong login, or none shared with it`), since Beszel
answers a read it does not take as the user's the same way.

- **`machines`** lists the machines it watches, 1 to 32 in an entry and 32 in all beside this
  host. `name` is what the wall calls the machine (`NAS MEMORY 93%`): 1 to 20 printable ASCII
  characters with no space at either end, unique among every machine, this host's `[sources.host]
  name` among them, ignoring case, so one machine read twice is refused. `id` is its key in the
  service, required when the provider reads several machines (each item of its fill gives
  `machine`) and refused when it reads one, as `from = "json"` does. A machine the service gives
  that is not listed is ignored, and its key is written nowhere.
- **Thresholds of its own.** `cpu_pct` and `memory_pct` on a machine replace
  `conditions.cpu_hot.pct` and `memory_pct` for it alone; this host's are `cpu_pct` and
  `memory_pct` in `[sources.host]`. Each is a percentage above 0 and at most 100, and above
  `conditions.cpu_hot.band`.
- **`window_s`** replaces `conditions.cpu_hot.window_s` for the entry's machines. A figure a
  service gives is already an average over its own span (a minute, say), so a 30-second window is
  enough; the collector averages the readings within the window, reaching back to the previous
  read when the window is shorter than the pace.
- **A wall device.** A machine whose name is a `[[device]]`'s, ignoring case, is tied to it: the
  condition's entry in the state file gives the device's place. A machine that is no device still
  raises Under strain under its name; nothing is drawn for it.
- **What a read says.** A read that fails shows on the status page as the source `usage:<name>` with
  its message, and gives its machines no reading, so no strain; one already raised clears after
  `clear_after_s`. A listed machine the reply leaves out has no reading either, and the read stays
  ok with `error` naming it, `no reading for NAS`, so that a mistyped `id` shows.
- **`from = "json"`** reads one machine at an address given whole, as a check of
  `[[sources.json]]` does (the same rules for `url`, `header`, `secret` and `verify_tls`; its
  `secret` is the entry's name with each `-` made `_`, and its header's value is read from
  `KW_<SECRET>_HEADER`). `cpu` and `memory` are paths of the subset
  [providers.md](./providers.md#the-path-syntax) describes, at least one of them; the value found is a
  number, or text holding a decimal number. A provider file of your own named `json.toml` cannot be
  chosen, since `json` names the generic source. `cpu`, `memory` and `header` belong to it alone:
  given with a provider file they are refused by name (`sources.usage[0].cpu: not used by fleet`).
- **The rest** (`name`, `from`, `enabled`, `url`, `verify_tls`, `secret` and any setting its
  provider declares) is checked as for an entry of `[[sources.imports]]`.

The admin page lists the entries with what each reads and how it is doing, but they are set in
`config.toml` alone. `--probe usage:<name>` reads one once and prints the figures read for each
machine, by its place in `machines`, to tune a threshold by ([collector.md](./collector.md#running-it)).

### Generic checks

`[[sources.json]]` watches anything that answers in JSON, without a provider: each entry reads one
value at an address, tests it, and while the test holds raises a condition of its own,
`check:<name>`. The display acts it as a condition you choose, in that condition's scene, with the
check's own words. An entry may also show its value on the calm screen's readings line while all is
quiet, or only that, with no test: a reading alone, such as a solar inverter's output. Each entry is a table of
its own, at most 16, and a source of its own, `json:<name>`:

```toml
[[sources.json]]
name = "nas-temp"                          # the source json:nas-temp, the condition check:nas-temp
url = "http://192.0.2.40:8080/api/status"  # the whole address, http:// or https://
path = "$.disks[0].temp_c"                 # where the value is in the reply
test = "above"                             # equals, above, below, contains or missing
value = 70                                 # not with missing
headline = "NAS HOT"                       # 1 to 16 characters, shown in capitals
detail = "disk at {value} C"               # up to 60 characters; {value} is what the path found
as = "cpu_hot"                             # the condition whose scene it borrows
every_s = 60                               # 10 to 3600, default 60
for_s = 0                                  # how long the test must hold first, default 0
header = "X-Api-Key"                       # optional
secret = "nas"                             # with header: reads KW_NAS_HEADER

[[sources.json]]
name = "raid"
url = "http://192.0.2.40:8080/api/raid?pool=tank"
path = "$.state"
test = "equals"
value = "degraded"
headline = "RAID DEGRADED"
detail = "pool tank is {value}"
as = "disk_full"

[[sources.json]]
name = "solar"                             # a reading alone: no test, so no condition
url = "http://192.0.2.41/api/live"
path = "$.power_w"
show = "{value}W"                          # FRI 18 DEC · SUNSET 15:53 · 212W
```

- **The read.** `url` is the whole address, path and query included, read with one GET by the
  same engine that runs provider files ([providers.md](./providers.md)), with its limits: no
  redirect followed, no proxy, the reply cut at 4 MiB, `http_timeout_s`, and `User-Agent:
  knightwatcher` with `Accept: application/json`. It is refused with a user name or password in
  it, a fragment (`#`), an `@` or `\` in its path, or a name its query gives twice.
- **`path`** is a path of the subset provider files use
  ([The path syntax](./providers.md#the-path-syntax)), and the first value it finds is tested.
- **The tests.** `equals`: the value equals `value`, numbers by number, text exactly, `true` and
  `false` as themselves. `above` and `below`: the value is a number, or text holding a decimal
  number (`"71.5"`), greater or less than `value`, which must be a number. `contains`: the value
  is text holding `value`, case kept, or a list with an element equal to it. `missing`: the path
  finds nothing, or `null`; it takes no `value`.
- **When the read fails.** For every test but `missing`, a path that finds nothing or `null`
  fails the read (`nothing at $.disks[0].temp_c`), and so does an object, or a list where
  `contains` is not the test (`an object at $.disks, where a value is needed`), so that a wrong
  path shows as the source failing rather than as all well. A read that fails for any reason, the
  address down included, counts as the test failing, as for every source: the check is not
  raised, and `json:<name>` in the state file's `sources` says why. Watching that a machine
  answers is what [devices](#devices) are for.
- **The words.** `headline` is shown in capitals; `detail` may hold `{value}`, the value found
  with its control characters made spaces and cut to fit, a number as the collector writes it
  (`71`, `71.5`) and `true` or `false` as themselves. For a list that `contains` the value it is
  the element found. `{value}` is refused with `missing`, and no other braces are allowed.
- **`show`** puts the value on the calm screen's readings line while all is quiet: 1 to 20 printable characters
  holding `{value}` once and no other braces, filled as `detail` fills it. A number is shown as
  the source gives it, with no rounding and no unit converted (`212` is `212W`, `212.0` is
  `212.0W`, `21.53` with `"{value}°C loft"` is `21.53°C loft`), text is cleaned, and the whole is
  cut to 20 characters with an ellipsis. At most four enabled entries have a `show`; a fifth is
  refused (`sources.json[4].show: at most four checks show a reading; sources.json[0],
  sources.json[1], sources.json[2] and sources.json[3] already do`). They come after rain on the
  way and before the backup, in the order of `config.toml`. A read that fails, or finds a list,
  an object or `null`, takes its part out of the line until a read finds a value again; with
  `missing` the value is shown while the path finds one.
- **A reading alone** has `show` and no `test`: it needs only `name`, `url` and `path` besides,
  raises no condition and is never acted, and `json:<name>` in `sources` says whether its last
  read found a value, as a check's does. `value`, `headline`, `detail`, `as` and `for_s` are
  refused on it (`sources.json[0].headline: only applies with test`), and an entry with neither
  is refused (`sources.json[0]: give test for a check, show for a reading, or both`). With both,
  one read gives the check and the reading.
- **`as`** names the condition whose scene, knight, colour and level the check borrows: any but
  `device_down`, which needs devices to look towards. The check comes straight after that
  condition in the priority, checks in their order in `config.toml`, and the condition must be in
  `conditions.priority`, or the check is refused, since it would never be raised:
  `sources.json[0].as: conditions.priority leaves out "cpu_hot", so this check would never be
  raised; add it there, or borrow another`. The scene `[scenes]` or a display's settings choose
  for that condition is the check's too. A check borrows the look alone, never the facts: one
  acted as `streaming` does not turn on the television, one acted as `pi_silent` leaves the pie's
  dish, and one acted as `attack` raises no `attack`.
- **Holding and clearing.** The check is raised once its test has held for `for_s`, and clears
  once it has failed for `conditions.clear_after_s`, its last words standing meanwhile, as every
  condition does. Changing its words, its `show` or `for_s` keeps it raised; changing what it
  reads, its test, its `value` or `as` starts it afresh.
- **`header`**, when given, is one header sent with the request, such as `X-Api-Key` or
  `Authorization`, its value read from `.env` as `KW_<SECRET>_HEADER` and never written
  anywhere: not in the state file, the memory file, the status page, nor what `--probe` and
  `--record` print. `secret` is the check's name with each `-` made `_` unless set, so
  `nas-temp` reads `KW_NAS_TEMP_HEADER`; it is refused without a `header`. No built-in
  provider names that variable, so it reaches the collector only when `compose.override.yaml`
  names it ([.env](#env-the-mounts-the-servers-address-and-credentials) has the snippet). For
  `Authorization`, the variable holds the whole value, `Bearer <token>` for instance. `Host`,
  `Cookie`, `Connection`, `Content-Length`, `Transfer-Encoding`, `User-Agent` and `Proxy-` headers
  are refused.
- **Its name** is 1 to 20 of `a-z`, `0-9` and `-`, starting with a letter or digit, unique among
  the checks, and is what `--probe` takes (`--probe json:nas-temp`, which prints the value masked
  and whether the test holds). For an entry with `show` the probe also prints the reading as the
  quiet line would show it (`shows: 212W`), masked when the value found is text, and for a reading
  alone that line in place of the test's. An entry that is off needs only its name.

The admin page lists the checks with what each reads, the condition it acts as, its words, what
it shows on the wall and how it is doing, but they are set in `config.toml` alone; its
Download config.toml writes them as the file has them.

### Plex Media Server

`from = "plex"` reads the streams from Plex Media Server itself, with a Plex token, rather than
through Tautulli:

```toml
[sources.streams]
from = "plex"
url = "http://192.0.2.20:32400"  # Plex's own address and port
show = "titles"                  # reads KW_PLEX_TOKEN
```

The reading is the same as Tautulli's: the same title of each stream (`The Gull Ledger S02E04`,
`<artist> - <track>`, a film's title), the same count, and the streams in the order they started,
by Plex's session key, which is the number Tautulli lists as its own. `who` is the user's Plex
name, where Tautulli gives the friendly name set in Tautulli. Plex lists its sessions to the
server's owner alone, so the token must be the owner's: in Plex Web, signed in as the owner, open
any library item's menu, Get Info, View XML, and take the `X-Plex-Token` at the end of the address
it opens. Put it in `KW_PLEX_TOKEN`. A Plex token reaches the owner's whole Plex
account, so keep it as you would the password. It is sent in the `X-Plex-Token` header, never in
the address, so it stays out of any access log on the way. A token Plex does not take is answered
with HTTP 401, which pauses the source for `auth_backoff_s` (`Plex token refused`). Plex gives
each session's key as text of digits (`"21"`). It needs no `X-Plex-Client-Identifier` for this
call, though the collector sends one.

Use `http` and the server's own address where Plex allows it: Plex Media Server 1.43 answers
`http` with no redirect to `https`. With Plex's Secure connections setting at Required, Plex
takes only `https`; its certificate is made out to a name under `plex.direct`, not to an address,
so an `https` url with an address then needs `verify_tls = false`.

`compose.yaml` runs the collector on the host's network, so it reaches a Plex that is on the
host's network too (`network_mode: host`) at the host's own address. A collector moved onto a
bridge network, in `compose.override.yaml`, reaches such a Plex at the host's address on the local
network (`http://192.0.2.20:32400`) or at the bridge's gateway, the host's address on that bridge
(`docker network inspect <network>` gives it as `Gateway`), as long as the host's firewall lets
the bridge through to port 32400. The name `host.docker.internal` is not defined on Linux unless
the service adds it with `extra_hosts: ["host.docker.internal:host-gateway"]`.

### Tracearr

`from = "tracearr"` reads the streams from Tracearr 2.0 or later, through its public API, with
its API key:

```toml
[sources.streams]
from = "tracearr"
url = "http://192.0.2.20:3000"   # Tracearr's own address and port
show = "titles"                  # reads KW_TRACEARR_API_KEY
```

The reading is of the same kind as Tautulli's and Plex's: the same title of each stream
(`The Gull Ledger S02E04`, `<artist> - <track>`, a film's title), the count, and the streams in
the order they started, by the moment Tracearr says each began. `who` is the display name set in
Tracearr, else the user's name on the media server. The streams are those of every server
Tracearr watches, Plex, Jellyfin and Emby alike, and the count is theirs together.

The key is made by Tracearr's owner: Settings, Data & API, API, Generate Key. It starts
`trr_pub_`; put it in `KW_TRACEARR_API_KEY`. It is sent in the `Authorization` header
as a bearer token, never in the address. The key reads all of Tracearr's data and can stop a
stream, so keep it as you would the password. Tracearr keeps one key: Regenerate makes a new one
and ends the old one for whatever else uses it. A key Tracearr does not take is answered with
HTTP 401 (`API key refused`), and 403 when its user is not the owner; either pauses the source for
`auth_backoff_s`. Tracearr allows a key 240 calls a minute by default, shared by everything that
uses the key; reading every 30 seconds takes two. A Tracearr served under a path of its own (its
`BASE_PATH`) answers its API with that path in the `url` or without it. An address with a path
Tracearr does not serve under is answered with its web page (`Tracearr sent something other than
JSON`). Tracearr 1 has no version 2 of the API and answers 404 (`no such call: is this Tracearr
2.0 or later?`).

### Jellyfin

`from = "jellyfin"` reads the streams from Jellyfin itself, with an API key:

```toml
[sources.streams]
from = "jellyfin"
url = "http://192.0.2.20:8096"   # Jellyfin's own address and port
show = "titles"                  # reads KW_JELLYFIN_API_KEY
```

The reading is of the same kind as Tautulli's, Plex's and Tracearr's: the same title of each stream
(`The Gull Ledger S02E04`, `<artist> - <track>`, a film's title), the count, and `who`, the user's
Jellyfin name. Jellyfin lists every session it holds, those of clients that are connected but play
nothing among them; only those playing something are streams, and the count is theirs. With no
client connected the list is empty. Jellyfin gives no start time and lists its sessions by their
last activity, which moves at every report of progress, so the collector lists the streams in the
order it first saw each session, a new one at the end. It keeps that order in the running process
alone: a restart, or a change to the section's settings, starts it afresh, and streams first seen
at the same read are ordered by their session ids.

The key is made by a Jellyfin administrator: Dashboard, API Keys, the + button, with a name of its
own such as Knightwatcher. Put it in `KW_JELLYFIN_API_KEY`. It is sent in the
`Authorization` header in Jellyfin's own form, `MediaBrowser Token="..."`, never in the address;
Jellyfin 12 no longer reads the older `X-Emby-Token` header or the `api_key` query parameter unless
its administrator turns them back on, and 10.9 and later read this form. An API key sees every
user's sessions and has an administrator's rights over all of Jellyfin, so keep it as you would the
password. A key Jellyfin does not take, wrong or missing, is answered with HTTP 401 and no body,
which pauses the source for `auth_backoff_s` (`API key refused`). An address that is not
Jellyfin's, such as a proxy's sign-in page, is `Jellyfin sent something other than JSON`.

### Pi-hole

`from = "pihole"` reads Pi-hole 6 through its API, logging in with a password:

```toml
[sources.adblock]
from = "pihole"
url = "https://192.0.2.53"
verify_tls = false           # its certificate is self-signed
fly_every_s = 300            # reads KW_PIHOLE_PASSWORD
```

Give it an app password (in Pi-hole: Settings, Web interface / API, Configure app password) in
`KW_PIHOLE_PASSWORD`. The web password works too, but not once two-factor
authentication is on, since the collector cannot give a code. The collector logs in once and keeps
that one session, one of the 16 Pi-hole allows by default, and logs out as it stops; the session
is never written anywhere. A refused
password, all 16 sessions taken, or more than three password tries in a second pause the source
for `auth_backoff_s`, as for any refused credential. Pi-hole 5 is not supported, and is told so
(`not Pi-hole 6 (version 5 is not supported)`). A Pi-hole with no password set cannot be read:
the collector says so, `Pi-hole has no password set; the collector needs one`, when the url is
an address, and Pi-hole refuses it outright (`password refused, or Pi-hole has none set`) when the
url is a name Pi-hole does not know as its own.

### Technitium DNS Server

`from = "technitium"` reads Technitium DNS Server 15 or later through its API, with an API token:

```toml
[sources.adblock]
from = "technitium"
url = "http://192.0.2.53:5380"   # the web console's address and port
fly_every_s = 300                # reads KW_TECHNITIUM_TOKEN
```

Make a user of its own in Technitium (Administration, Users), in no group but Everyone, which can
view the dashboard but change nothing. Sign in as that user, then from the user menu choose
Create API Token, and put the token in `KW_TECHNITIUM_TOKEN`. The token does not
expire; deleting its session in Technitium (Administration, Sessions) ends it. It is sent in the
`Authorization` header, which Technitium reads from version 15.0; an older version reads the
token from the query alone, so it refuses every read, and the collector says
`API token refused, or Technitium is older than version 15`, pausing the source for
`auth_backoff_s` as for any refused credential.

The flies come from Technitium's last hour, a minute at a time: each minute is counted once it
has ended and Technitium has finished counting it, about 20 seconds later, so a blocked query
brings its flies within a minute and a half, usually sooner. The normal rate and the first count
of the day come from its last 24 hours. With Technitium's in-memory statistics on
(`DNS_SERVER_STATS_ENABLE_IN_MEMORY_STATS`), it keeps no hours, so a fly is 50 blocked queries
and the count of the day starts from nothing.

### fail2ban's database

`[sources.security]` reads fail2ban's own SQLite database (`from = "fail2ban"`, the default),
which any host running fail2ban has:

```toml
[sources.security]
from = "fail2ban"
database = "/host/fail2ban/fail2ban.sqlite3"   # the default; leave url out
```

It reads the `bans` table at every read: the bans of the last 24 hours (or of
`conditions.attack.window_s` when that is longer) give `facts.security.bans_24h` and the attack
condition, and each read that finds new bans gives one `ip_banned` event naming the newest of
them ([collector.md](./collector.md#attacks)). A ban lifted with `fail2ban-client set <jail>
unbanip` deletes its rows and leaves the count at the next read; a ban that runs out on its own
keeps its row, and is counted until it is a day old. fail2ban drops rows older than its
`dbpurgeage` once an hour, so keep that at its default of one day or longer, or the 24-hour count
falls short. The database is opened read-only at every read and closed again; the collector never
writes to it or beside it. fail2ban 0.11.2 and later write this table the same way.

Two things on the host give the collector the file, both once.

**The mount.** The collector sees fail2ban's folder through a read-only mount of the whole folder,
never of the file alone: a mount of one file keeps the file it found at start, and would go on
reading the old database after fail2ban replaces it. `compose.yaml` cannot carry the mount for
everyone, since a host without fail2ban would then refuse to start, so it goes in your own
`compose.override.yaml` beside `compose.yaml`, which docker compose merges by itself:

```yaml
services:
  collector:
    volumes:
      # fail2ban's folder, read only, for [sources.security] from = "fail2ban".
      - type: bind
        source: /var/lib/fail2ban
        target: /host/fail2ban
        read_only: true
        bind: { create_host_path: false }
```

`/var/lib/fail2ban` is fail2ban's default `dbfile` folder (`fail2ban-client get dbfile` prints
yours). With a `dbfile` elsewhere, mount that folder and set `database` to match. A new mount
needs the container made again, `docker compose up -d collector`; a restart is not enough.

**The read ACL.** fail2ban makes its database root's, mode 0600, and its folder 0700 when it makes
it, so uid 10001 can read neither. Grant it, as root:

```bash
ls -ld /var/lib/fail2ban; ls -l /var/lib/fail2ban/fail2ban.sqlite3

# Let uid 10001 pass through the folder (needed when it is 0700) and read the database.
sudo setfacl -m u:10001:x /var/lib/fail2ban
sudo setfacl -m u:10001:r /var/lib/fail2ban/fail2ban.sqlite3

# Files fail2ban makes in the folder later get the same read grant and nothing wider.
sudo setfacl -d -m u::rwx,g::-,o::-,u:10001:r /var/lib/fail2ban

getfacl /var/lib/fail2ban /var/lib/fail2ban/fail2ban.sqlite3
```

`getfacl` should show `user:10001:--x` on the folder, `user:10001:r--` on the database, and
`default:user:10001:r--`, `default:group::---` and `default:other::---` on the folder. The default
ACL names the owner, the group and others itself: left to `setfacl -d` alone, it would copy the
folder's own bits for others into the default, and a new database would be readable by everyone.
The filesystem must support ACLs, as ext4, XFS and Btrfs do.

**When fail2ban replaces the file.** An upgrade of fail2ban's schema copies the database aside and
changes it in place, so the grant stays. A damaged database is moved aside, as
`fail2ban.sqlite3.<date>-<time>`, and made afresh: a new file, which takes `u:10001:r` from the
folder's default ACL, since with a default ACL present the kernel applies it in place of
fail2ban's umask. The collector opens the file again at every read, so it reads the new one at
the next read. A new `dbfile` in fail2ban's configuration is a new path: change `database`, and
the mount when the folder changes.

The source says what is wrong in `sources.security.error`:

| Error | What it means |
|---|---|
| `cannot open the fail2ban database (see the read ACL in configuration.md)` | the grants above are missing |
| `no fail2ban database at sources.security.database` | no file at that path: the mount, or `database` |
| `fail2ban database busy` | fail2ban held its lock for longer than a second; read again at the next read |
| `fail2ban database damaged` | not a database, or a damaged one; fail2ban repairs it when it next starts |
| `not a fail2ban database` | a database without fail2ban's `bans` table |

### The collector off the host's network

`compose.yaml` runs the collector on the host's network (`network_mode: host`), so it reaches what
the host reaches, its loopback included: the Docker API proxy of
[install.md](./install.md#a-docker-api-proxy-for-the-containers) at `127.0.0.1:2375`, and
systemd-resolved at `127.0.0.53` for `[sources.dns]`. The cost is that whatever runs in the
collector's container, a bad image included, reaches every service bound to the host's loopback
too, and many homelabs leave those without a login because nothing but the host can reach them.
To narrow that, put the collector on the project's own Docker network, in `compose.override.yaml`
beside `compose.yaml` (Docker Compose 2.24 or later, for `!reset`):

```yaml
services:
  collector:
    network_mode: !reset null
    networks: [default]
```

Then:

- A device, `[sources.wan]` and a service on the LAN are read as before, by address, through
  Docker's NAT, so a firewall in front of them still sees the host's address.
- `127.0.0.1` in `config.toml` is the collector's own container. Put the Docker API proxy on the
  same network with no published port and use `http://knightwatcher-docker-proxy:2375`
  ([install.md](./install.md#a-docker-api-proxy-for-the-containers)); point `[sources.dns]` at
  your router or your own DNS server; read a service on the host at the host's own address, where
  it listens there.
- `[sources.ssh]` reads the host's terminals and connections as before: it reads them from the
  host's `/proc`, the connections from `/proc/1/net`, the host's first process, whatever network
  the collector is on.
- A service in another container is reached by its container name once the collector joins that
  container's network as well (`networks: [default, proxy_net]`).

### Removed settings

`clear_after_polls`, `cpu_hot.for_s` and `memory_tight.for_s` were removed when the collector
moved to 10-second polls and averaged CPU and memory. A `config.toml` that still sets one is
refused with a message naming its replacement: `clear_after_s`, or `window_s`.
[collector.md](./collector.md#under-strain) says how the averages are worked out.

**Under strain replaces Running hot and Memory tight.** One condition, still `cpu_hot` in the
state file, now covers CPU and memory. The knight trains in its scene as before, and is bloated
when the machine is short of memory; memory no longer plays in the quiet scene. A `config.toml`
from before keeps working, read in the new terms:

- `[conditions.memory_tight]` is read as `memory_pct` in `[conditions.cpu_hot]`, its
  `available_pct = 10` becoming `memory_pct = 90`, unless `[conditions.cpu_hot]` sets
  `memory_pct` itself. When the two tables had different `window_s`, the longer is used.
- `"memory_tight"` in `conditions.priority` is dropped, or becomes `"cpu_hot"` where the list did
  not name `cpu_hot`.
- A check with `as = "memory_tight"` borrows `cpu_hot`.

Each is logged when the settings are taken up and listed by `--check-config` as a warning, with
no end date, until you change it; the exit stays 0. The same goes for memory tight's two settings
kept on the admin page from before, which the server writes in the new terms the next time it
saves, and for the admin page's Download config.toml, which writes the new keys. The host is now
named on the wall (`HOST CPU 97%`); set `name` in `[sources.host]` to call it something else.

```
warning: conditions.memory_tight.available_pct = 10: read as conditions.cpu_hot.memory_pct = 90, since Under strain (cpu_hot) now covers memory; set that instead
```

```toml
# before
[conditions.cpu_hot]
pct = 85.0
window_s = 30

[conditions.memory_tight]
available_pct = 10.0
window_s = 30

# after
[conditions.cpu_hot]
pct = 85.0
memory_pct = 90.0
window_s = 30
```

`band`, new with Under strain, is 5 by default: a raised figure stays raised until it falls 5
points below its threshold, then clears after `clear_after_s`
([collector.md](./collector.md#under-strain)). Set it to 0 for the old behaviour, which cleared as
soon as the average was back below the threshold.

`[sources.security]` once read a fail2ban summary at `url`, the default before fail2ban's own
database. A table that still has `url` with no `from`, or `from = "summary"`, is refused with a
message naming what replaces it:

```
config: sources.security.url: the fail2ban summary is no longer read; use from = "fail2ban" and database, with the mount and the read ACL in docs/configuration.md, fail2ban's database
```

Set `from = "fail2ban"` and `database`, take `url` out, and give the collector fail2ban's folder
as [fail2ban's database](#fail2bans-database) describes: the mount and the read ACL.

### The Pi of [sources.pi]

`[sources.pi]` is the older way to name the Pi, and it stays with no end date. The Pi becomes the
first device, named `Pi` and of kind `pi`, with the rules it has always had: any number of
ports, a refused connection as an answer, its own `every_s`, and `conditions.pi_silent.for_s` as
the silence that makes it down. It raises `pi_silent` with its own words, and only while the
priority list names `pi_silent`; it never needs `device_down`. See
[Devices](#devices).

## Devices

Each `[[device]]` table, at the top level of `config.toml`, is one machine on the network to
watch: a NAS, a camera, a laptop, a virtual machine. Each is checked at its own pace and counts as
down once it has been silent for its `down_after_s`. The collector lists them in the state file,
in the order of the tables, for the page to draw in the scene, with the prop of a device that is
down changed and a question mark blinking over it, whether or not it alerts. A device that alerts
also raises `device_down` while it is down. There can be 32
devices, the Pi of `[sources.pi]` included, and those the page does not draw are checked and alert
as usual.

Where a device stands depends on its kind. The first device of kind `pi` is the pie, in its own
place. Cameras are mounted high, and every scene has three places for them; every other kind
stands on the ground, in three more places. Each class fills in the order of the tables, so the
display shows the first Pi, the first three cameras and the first three other devices, and a device
keeps its place whether it is up or down.

```toml
# A NAS on the main LAN. Alerts after the default three minutes of silence.
[[device]]
name = "NAS"
kind = "machine"
host = "192.0.2.40"
port = 445
```

`config.example.toml` ends with four such tables, commented out: this one, a camera checked by
its web page, a laptop that never alerts, and a virtual machine switched off.

A device has exactly one check: `host` with `port` or `ports`, or `url`. `refused_counts` is
refused beside a `url`, and `verify_tls` beside anything but an `https` `url`.

**A port.** The collector opens a TCP connection to each port at the same time, and the device
has answered if any is accepted. A refused connection counts only with `refused_counts = true`.
It is off by default because a firewall between VLANs can refuse on a machine's behalf: a rule
that rejects with a TCP reset answers for an address whether or not the machine behind it is
on, and the device would never go down. `refused_counts = true` suits a machine on the same
network segment whose own firewall refuses closed ports, such as a laptop with nothing
listening.

**A web address.** The collector sends one `GET`, waits for the status line, and closes the
connection without reading the body. Any status is an answer: a camera's `401` login page and a
NAS's `302` to its login screen both mean the machine is there, and a redirect is not followed.
No credentials are ever sent, and an address with a user name or password in it is refused. The
request goes direct, never through a proxy named in the environment. With `verify_tls = false`
the TLS handshake must complete but the certificate is not checked, since cameras and NAS boxes
almost always carry a self-signed one. A device that speaks only a TLS version the system no
longer accepts never completes the handshake; check its port with `host` and `port` instead.

**Time.** Each step of a check has up to `min(3, http_timeout_s)` seconds: looking up a name,
connecting, and for a web address the TLS handshake and the status line. A check that runs out of
time counts as no answer.

**What the collector can reach.** It runs on the host's network (`network_mode: host` in
`compose.yaml`), so it reaches exactly what the host reaches: the same routes, the same source
address, the same firewall on the way out. A device on another VLAN is reachable when the router
between the VLANs lets the host's address through to that port and lets the reply back.
`127.0.0.1` is the host itself. The container has no capabilities, so there is no ping. A name in
`host` or `url` is looked up by the host's resolver, and a lookup that takes longer than the
check's time counts as no answer, so an address is the better choice: it needs no lookup and
cannot be held up by a slow resolver.

**Names.** The headline puts the name in capitals before a word of 4 to 6 letters within 16
characters, so a name of up to 11 characters shows whole beside `DOWN` and `DARK`, and up to 9
beside `SILENT`. A longer name is cut with an ellipsis in the headline (`Gatehouse camera`
becomes `GATEHOUSE… DARK`) and is given whole in the detail. Names are ASCII because the display
font's coverage past it has not been checked. The name is also the device's key in the state
file's `sources`, `device:<name>`, so renaming a device starts its record afresh.

**The Pi.** A configuration with `[sources.pi]` has the Pi as its first device (see
[The Pi of [sources.pi]](#the-pi-of-sourcespi)), and a `[[device]]` named `Pi`, or one watching the
Pi's `host`, is refused so that the Pi is not drawn twice. The comparison is of the text as
written, so the same machine under another name or address is not caught. Moving to the new form
is optional: a `[[device]]` named `Pi`, of kind `pi`, with `refused_counts = true` and
`down_after_s = 180`, has the same prop and still reads `PI SILENT`, but it raises `device_down`
rather than `pi_silent`, so the priority list must name `device_down`, and it writes no
`facts.pi`, which a page from before devices needs for its pie.

**Checking.** `check-config` names each problem in a table by its place among the tables,
counted from 0, as in `device[2].name: "vault" is already the name of device[0]`. A mistake in any
table stops the collector from starting, as any other configuration error does. A priority list
that leaves out `device_down` while a device alerts is refused with a message that says where to
add it:

```
config: conditions.priority: leaves out "device_down", so NAS and Gate cam would never alert; add it after "pi_silent", or set alert = false on them
```

[collector.md](./collector.md#devices) says how a device is judged down and what the
headline and the detail say.

## The settings screen's defaults

The `[look]`, `[display]`, `[quiet]`, `[scenes]` and `[economy]` tables set the household defaults for the
display's settings screen: what every display starts from, and what it goes back to when told to
use the config default. What the screens choose is saved over them, by the bundled server for every
display, and checked by the same rules, so a value refused here is refused there in the same
words ([server.md](./server.md#put-apisettings)). All five tables and every setting in them are optional, and none has a
default in `config.toml`. The collector writes exactly what they set into `state.json` as
`defaults` (see [state.md](./state.md)), and for a setting left out the page uses its own default.

```toml
[look]
skin = "tan"
hair = "auburn"
hair_style = "curls"
monarch = "b"

[display]
clock = 12

[scenes]
cpu_hot = "camp"
```

`config.example.toml` has all five tables commented out, every setting shown with the allowed
values beside it. The short names of the colours, tones, hair styles and gear are those of the base
pack (`web/packs/base.pack.json`); another loaded pack's are given by their long names. The monarch's hair and robe have no value for "as drawn": leaving the
setting out is how a display keeps the monarch's own colours.

`pet_coat` is the pet's coat: the mouser cat's `calico` or `ginger`, or a coat of a world pack's pet by
the pack and the coat's id, `"<pack>/<coat>"`, which counts only while that pet is in use; a coat
the pet in use does not have gives its first. The pet itself cannot be turned off.

`world`, `monarch`, `pet`, `foe`, `critter`, `props`, `overlay` and `words` take a short name, the medieval
world's, or the long name of something in a world pack, `"<pack>/<id>"`. So do the knight's body
and colours: `build` takes a body of a world pack, and `skin`, `hair`, `tabard` and `plume` a
swatch of that set from one, as `build = "kw.cyber/body.courier"`, and `monarch_skin`,
`monarch_hair` and `monarch_robe` a skin, hair or tabard swatch of one. Two tables inside
`[look]` name parts directly: `[look.items]` gives a slot's item by its long name, over the key that
would choose the item for that slot, and `[look.devices]` gives the prop set one kind of device
(`pi`, `camera`, `machine`, `vm` or `box`) is drawn from, over `props` for that kind:

```toml
[look]
world = "medieval"
tabard = "forest"

[look.items]
main = "kw.base/main.arming"

[look.devices]
camera = "medieval"
```

The page ships one world, `medieval`, whose pack is `kw.medieval`, so the long names it loads by
itself are that pack's own (`kw.medieval/patron.b` is monarch `b`) and the base pack's items. A
world pack placed in `data/packs/` ([display.md](./display.md#another-world-pack)) adds its own: its world, its scenes, its
cast, its words and overlay, its bodies, swatches and items, each by its long name
([worlds.md](./worlds.md#other-worlds)). A kind the chosen prop set does not draw takes the
medieval drawing.

`[scenes]` maps a condition id to one of the page's scenes. Each scene can act only some
conditions (see [design.md](./design.md#scenes-chosen-per-condition)), and the page offers a
choice for five; the reference above lists the scenes that can act each. The other conditions
are not offered: `wan_down` (only the battlement has the bell rope), `container_unhealthy` and
`night` (the bed is in the house), `ssh_session` (the court), `updating` (the smithy), and
`device_down` and `streaming`, which play in whichever quiet scene is showing; while something
streams the television stands in that scene, and at night the knight sleeps in the house with it on. A loaded world's scene, by its long name, may be given any condition that has a scene
of its own, offered or not, when it can act it. The collector checks each key against its own condition ids and each value against
the page's scenes, or a long name by its form, but it cannot know which scene can act what. A known condition paired with a
known scene that cannot act it, such as `night = "camp"`, is therefore accepted and written, and
the page ignores it, with a line in the browser's console, and plays the condition in its own
scene.

The check is strict, as it is everywhere else in the file. A value outside these lists, a value
of the wrong type (`"false"` in quotes for `helmet_indoors`, `"12"` for `clock`, `2.5` for
`minutes`) and an unknown setting in any of the five tables each stop the collector from
starting, and `check-config` names the table, the setting and what it allows. The collector
knows nothing of packs, so it checks a long name only for its form,
`^[a-z][a-z0-9-]{1,31}(\.[a-z0-9-]{1,31}){0,3}/[a-z][a-z0-9.-]{0,47}$` (the schema's `long_name`); a
display that has not loaded it ignores it and uses the next level down:

```
config: look.skin: unknown value "pale"; use fair, warm, golden, tan, brown or deep, or a long name, "<pack>/<id>"
config: look.world: unknown value "neon"; use medieval, or a long name, "<pack>/<id>"
config: look.devices.tv: unknown key; use pi, camera, machine, vm or box
config: quiet.scenes: "camp" listed twice
config: quiet.minutes: must be a whole number from 1 to 240
config: scenes.cpu: unknown condition
config: scenes.cpu_hot: unknown value "forest"; use battlement, camp, house, yard, cellar, smithy or court, or a long name, "<pack>/<id>"
config: economy.wage: must be a number from 0 to 1000
```

### The realm's rates and switches

`[economy]` holds what the knight earns at the normal speed: the wage an hour, what it is
multiplied by at work and asleep, what each device on watch adds an hour, each bounty, the fix
reward and the day bonus, with `preset` multiplying them all (0.5, 1 or 2) and `knight_shops`
saying whether the knight buys from the wish list by itself. Every key is optional; the page's own
values are in the reference. A wall's Economy tab saves its choice over the table for the whole
household, and the collector earns at that. Prices are the packs', and nothing here sets them.

```toml
[economy]
preset = "slow"
sleep_times = 0              # nothing earned at night
```

`[realm]` holds the realm's two switches, set here or on the admin page, never on a wall.
`enabled = false` turns the realm off: no tally and no lectern on the walls, no earning, no shop, and no
counting of creatures or towards trophies. The items bought stay where they hang, and the Decorate
page still moves them. The collector leaves the realm file as it is, so turning it on again resumes
from the same purse, with nothing paid for the time it was off. `open = true` makes every item free
to place: the knight stops shopping and nothing is bought, while earning, renown and the milestones
go on, so turning it off again finds the purse as it would have been.

```toml
[realm]
enabled = false
```

The realm also keeps a bestiary and the trophies of thirteen milestones, which have no settings of
their own. What can be met follows the sources in use, with a check of `[[sources.json]]` counting
as the condition it borrows:

| Source | What it brings |
|---|---|
| `security` | goblins, one for each ban, and the troll, an attack |
| `adblock` | flies, one for each advert blocked |
| `host` with a disk in `disks` | rats, a full disk |
| `containers` | the ghost, a container unhealthy, stuck restarting or failed |
| `wan` | the crow, the internet down |
| `streams` | the first stream |
| `sonarr`, `radarr`, `lidarr`, `[[sources.imports]]` | the thousandth crate |
| `backup` | the five hundredth backup, and a year with none overdue |
| `wan` or `security` | a month with no critical condition |

[collector.md](./collector.md#the-bestiary) says how each is counted. They are kept while the realm
is off, when nothing is counted, and no wall shows them yet.

## The accounts

Both containers run as uid and gid 10001, an account that exists only inside the image and owns
nothing on the host. The collector needs to write in its output folder and its memory folder, and
the server in its own folder; the server reads the output folder, and the collector the server's
folder. By default all three are Docker volumes of the install, and they need nothing from you:
the image makes `/out`, `/var/lib/knightwatcher` and `/var/lib/knightwatcher-server` owned by uid
10001, and Docker copies that owner to each volume when it makes it
([Where the files are](install.md#where-the-files-are)).

A folder on the host, named in `KW_OUT`, `KW_VAR` or `KW_SERVER_VAR`, needs uid 10001 to be
able to write in it. Access control lists grant that without root, as long as you own the
folders, and leave their owner and mode alone. With the three under `./var`:

```bash
mkdir -p var/out var/server
setfacl -m u:10001:rwx var var/out var/server
setfacl -d -m u:10001:rwx,u:$(id -u):rwx var var/out var/server
```

With folders elsewhere, name those instead, such as `/srv/www/knightwatcher/data` for an output
folder a web server of your own serves. The second line sets the default for files made in the
folders from then on, and names your own uid as well so that you can still read what the
containers write. Files already there from an earlier run under another uid need the grant once:
`setfacl -m u:10001:rw` on each. Stop that earlier collector first, since every file it rewrites
comes back without the grant. On a host without the `acl` package, give the folders to uid 10001
instead, at the cost that your own account can then neither write in them nor read the files the
containers keep to themselves without `sudo`:

```bash
mkdir -p var/out var/server
sudo chown -R 10001:10001 var
```

`config.toml`, the providers folder with its files, the backup log and the data disk's folder only
need to be readable by everyone (both containers read `config.toml` and the provider files), and
`/proc` needs nothing. fail2ban's database, which `[sources.security]` reads, needs the read grant
of [fail2ban's database](#fail2bans-database). `.env` needs no grant: docker compose reads it as
you, and the collector gets its credentials as environment variables.

To run them under another uid, change `user:` in `compose.yaml`, name host folders for the three
that are written in, and grant that uid instead: a volume keeps the owner it was made with.
