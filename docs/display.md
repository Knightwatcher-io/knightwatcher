# The display

For people running Knightwatcher: what the page does on a wall, the settings each display shows
and where they come from, worlds, the settings screen, the address's hooks, the admin page and
deploying the page. `config.toml` and `.env` are in [configuration.md](./configuration.md), the
bundled server in [server.md](./server.md), and how the page is built, for anyone changing it, in
[page.md](./page.md).

## Trying the page

Open `web/index.html` in a browser. Opened from disk, the page runs the demo on invented data
([Modes](#modes)), with a bar of controls for every scene and state.

Press and hold anywhere on the display for two seconds to open the settings screen
([The settings screen](#the-settings-screen)). It sets the world, the knight's build, weapon,
colours, armour and cloak, the monarch, the cat's coat, the headline size, the clock, the helmet
indoors, the decorations in the scenes, which quiet scenes take turns, and the scene some conditions play in: a machine under
strain at the camp instead of the training yard, say. Served by Knightwatcher's own server, what is
chosen there is saved for every display. Opened from disk, it is kept in that browser. The defaults
under it are set in `config.toml`
([The settings screen's defaults](./configuration.md#the-settings-screens-defaults)).

## A display on the wall

The page runs in any current browser. It has been run on Android tablets in Fully Kiosk Browser
and in Chrome, in Chrome on Windows 11, and on a monitor wired to the host
([monitor.md](./monitor.md)).

**Keeping the screen on.** The page asks the browser for a screen wake lock, but a browser grants
one only to a page in a secure context: one served over HTTPS, or from `localhost`. The quick
start serves the page over plain HTTP at the machine's address, so the lock is refused and a
tablet sleeps on its own timer. Either:

- serve the page over HTTPS, through a reverse proxy with a certificate
  ([Behind a reverse proxy](./server.md#behind-a-reverse-proxy)), and the wake lock works in any
  browser; or
- keep the screen on from the tablet itself: a kiosk browser's own setting, such as Keep Screen On
  in Fully Kiosk Browser, or the screen timeout in the tablet's display settings set as long as
  it goes.

**Full screen.** A tap on the display toggles full screen in a browser that allows it, and a
kiosk browser shows the page full screen by itself. Give a kiosk browser the display's address as
its start page, so that the page comes back after the tablet restarts.

## Modes

**Demo.** Invented conditions, the review bar, and a loop through every scene and state. The
quiet scenes take turns a minute each (`DEMO_TURN_MS` in `demo.js`), unless the settings set a
length, which the demo then uses too. The demo runs only when the page is opened from disk or
`?demo` is in the address; a page served over HTTP without `?demo` never starts it by itself, so
a real wall never shows invented data (see Waiting, below). `?demo` forces the demo even when a
state file exists, and a forced demo asks the display's server nothing: no state file, nothing
under `api/` (no shared settings, no writes and no display check-in), so the choices made on its
screen stay in the browser, as from disk ([This browser's own choices](#this-browsers-own-choices)).
It still fetches the static files beside it: the downloaded packs in `data/packs/` and, on a
deployed copy, `version.json`. The website's demo runs this way, from `/demo/?demo` in its frame.
The website's copy also carries a `kw-visitors` meta tag, which its build adds: there the review
bar is hidden and a tap does not bring it, unless the address has `bar=1` (The address, below).
The website's Your devices and Sky and weather buttons show one row of the bar alone, with a DONE
button that hides it again.
Browsers refuse to fetch from disk, so from disk the page does not try. With no collector to say
which season is on, the demo lays the one on at the sky's clock's date by the collector's own rule
for the year's nine, as a household north of the equator has them, with no date of the household's own and no
anniversary, and takes up the next within a second of midnight
([The season](./world-loading.md#the-season)); in live mode the season is the state file's.

**Waiting.** Served without `?demo`, the page shows the plain idle scene, with no devices and no
words, until the first answer for the state file. While there is no `data/state.json`, or the
fetch fails, the headline is an amber `WAITING`, never the green of all quiet, with
`for the collector's first report` under it: no calm lines, no date, no readings and no review bar. It
keeps asking for the state file every five seconds, and for the shared settings, and checks in, as
in live mode below, and the first valid file puts it live at once, with no reload. A file that is
stale, has a `schema` other than 1 or cannot be read shows NO SIGNAL instead, from the first answer
(see No signal, below).

Under strain (`cpu_hot`) has four buttons in the review bar, in the collector's words for
invented machines: Strain: CPU (`HOST CPU 96%`), Strain: memory (`NAS MEMORY 93%`, the knight
bloated as it trains), Strain: both (`NAS UNDER STRAIN`, both figures in the detail) and Strain:
several (`3 UNDER STRAIN`). They are one condition, so turning one on turns the others off. The
demo loop shows the CPU and then the memory, and the memory again beside an attack and a shell.

**The demo's devices.** The demo draws a set of stand-in devices: by default a NAS (`machine`) and
a camera, with the pie's place left empty. While `pi_silent` is on, a Pi is put in the pie's place, down, its dish empty; the pie has a
place of its own, so nothing else moves. With a Pi in the set, that Pi is the one that goes silent.
The review bar's **Devices** row changes the set, so that a visitor can see how a display of their
own would look:

- **Add** puts a device of a kind in the scene at once: Machine (a NAS, a server or a PC, the
  crystal), Camera (the owl), VM (the flask) or Pi (the pie), the four kinds `config.toml` takes for
  a `[[device]]` ([configuration.md](./configuration.md)). Each is named after its kind (NAS, Cam,
  VM, Pi), with a number where that name is taken (Cam 2). The page draws a kind it does not know
  as a chest, but since no configuration can give one the row does not offer it; a stored set that
  holds one drops it. The page's own rule of places holds ([Devices](./page.md#devices)): one Pi, three
  cameras high and three other devices on the ground. A kind with no place left has its button
  greyed, and the row says plainly what is full.
- **A name** is typed in place, and the headline follows it while the device is down. It is kept
  to what leaves room for the word after it in the headline's 16 characters: 11 characters, or 9
  for a Pi, whose word is `SILENT`.
- **Down** sets a device down, or up again. A device down raises `device_down` with the words the
  collector would write for it (`NAS DOWN`, `CAM DARK`, `PI SILENT`, or `2 DOWN` with the names),
  and the knight looks towards its place. The conditions' Device down follows the set: pressed, it
  sets every device up while one is down, and otherwise sets the first device down; Clear sets
  every device up. `on=device` in the address shows the first device down, for that page alone.
- **×** removes a device, and **Reset** goes back to the default set.

Every change stops the demo loop, and is kept at once in this browser's `localStorage` under its
own key, `knightwatcher.demo-devices`, as `{ "v": 1, "list": [{ "kind", "name", "state" }] }`,
and restored when the demo starts again; Reset removes the key. Nothing is sent anywhere. Where
the browser refuses storage, the set lasts until the page is opened again. A stored set the page
cannot read is ignored, and a device in it with no place left, or of a kind the row does not offer, is
dropped. A set left with nothing that way gives the default set, and one the visitor emptied stays
empty. The demo loop draws the
set with every device up, but for its step of `device_down`, which brings six devices of its own,
a Pi, two cameras, a VM and two machines, the first machine down. The address's `dv=` hook takes
the set's place while the address holds it, and the row is then greyed and says so; a kind there
that the row does not offer is named Device. The row is in every demo, from disk or forced by
`?demo`, and never on a served wall, where the bar is hidden and the devices are the state file's.

**The demo's sky.** The demo starts with no weather, as a wall without the weather source: night,
clear and calm. The review bar's **Sky** row sets the time, the weather and the wind. Time is Off
(no weather), Dawn, Day, Dusk or Night, which are 07:47, 12:00, 15:53 and 22:00 on the display's
date, or Live clock, the display's own clock; the sun times are the demo's sun day, sunrise at
07:47 and sunset at 15:53 every day (`KW.state.DEMO_SUN`, London's on 3 December). Weather is one
of the ten states and Wind one of the three. A weather or a wind chosen while the time is Off brings
in the night. A press stops the demo loop, and the row writes its choice into the address as
`tod=`, `wx=` and `wn=` while it is set. The demo loop has four steps of its own with a sky: the
battlement by day in clear weather, the camp at dusk in rain with a breeze, the yard by day in
snow, and the battlement at night in a storm with a strong wind. Its other steps draw no weather,
the night every shot is compared against, with no sun times, so their day line is the date alone:
the loop is a household with the weather throughout (The demo's readings, below).

**The demo's readings.** The demo starts with no readings either, as a wall with no weather source
and no `show`: no readout under the clock, and the calm screen's date alone. With a sky its reading
has that weather's code: each state has one (`clear` 0, `cloud` 2, `overcast` 3, `fog` 45,
`drizzle` 53, `rain` 61, `heavy_rain` 65, `sleet` 66, `snow` 73, `thunder` 95), which `wc=<code>`
in the address replaces. The code decides only whether something falls, so whether the readout
names what falls (`RAIN UNTIL 16:00`, or `RAIN` with no end known) or, with nothing falling,
`RAIN LIKELY` or a start; no word on the wall names it. The Sky row's fourth group,
**Readings**, turns the readings on: a temperature and an invented spell of rain, snow or sleet by
the weather the row has chosen, and two of the household's own readings, `212W` and `68% tank`,
invented, two of the four a collector may send. With the time Off the reading is a clear night with
no sun times. A press stops the demo loop and writes `rg=1` into the address while it is on. The demo loop shows them throughout, as Readings On would.
The address's `tc=`, `rn=` and `rd=` turn the readings on and set what they name
([The address](#the-address)).

The invented spell comes on the hour two hours after the sky's clock, at 23:00 at the latest, an
hour long, and none once 23:00 has passed: at noon `RAIN 14:00`. Under a sky with something
falling it is under way instead, from the hour now until two hours after it: in rain at noon
`7° · RAIN UNTIL 14:00`. The readout says it at the sky's clock, calm or under a headline:
`RAIN 14:00` before the spell, `RAIN UNTIL 14:00` while it lasts. The quiet
line's own part for rain on the way follows the collector's, the first wet hour not ended, and
shows only in the collector's own line.

| Sky weather | Temperature | What falls |
|---|---|---|
| none (Off) | 7° | rain |
| clear, cloud, overcast, fog | 9°, 8°, 7°, 4° | rain |
| drizzle, rain, heavy rain, thunder | 8°, 7°, 6°, 12° | rain |
| sleet | 1° | sleet |
| snow | -2° | snow |

**Wait.** Served over HTTP, the page draws the quiet scene with no words and no bar until the
first answer for the state file arrives.

**Live.** The page fetches `data/state.json`, relative to itself and with `cache: "no-store"`, at
start and five seconds after each answer, and cuts a fetch off after four seconds. A valid file
hides the review bar and drives the display:

- The first condition with a known id wins. Its id chooses the scene and the knight's state from
  the table in [design.md](./design.md), its `level` the text colour (critical red, warning
  amber, work blue, quiet green, sleep dim green), and its `headline` and `detail` the words. An
  id the page does not know is skipped and plays no part in the badge.
- A generic check, `check:<name>` with the condition it borrows in `as`, is acted as that
  condition: the same scene (or the one `[scenes]` and the settings choose for it), the same state
  of the knight and the same rank, under the check's own words and level. It never takes what is
  tied to the condition it borrows: one acted as `streaming` keeps its own detail, turns on no
  television and raises no streams' badge, and one acted as `pi_silent` leaves the pie in its
  dish. A check whose `as` is `device_down`, or a condition the page does not know, is skipped.
- The "+N MORE" badge counts the other known conditions at warning or critical, and turns red
  when any of them is critical.
- While `streaming` is shown, the detail line takes each stream in `facts.streams.sessions` in
  turn, eight seconds each (`KW.state.STREAM_MS`), as `Robin · The Gull Ledger S02E04 · 2 of 3`;
  one stream reads `Robin · The Gull Ledger S02E04`. Which stream shows is worked out from the
  clock alone, `Math.floor(now / 8000) % n` on the wall clock (the frozen time of `t=` in a
  screenshot), so every display shows the same stream at the same moment, and the collector keeps
  the streams in the order they started, so a new file does not move the line on. The name and the
  `2 of 3` stay whole and the title gives way, to the detail's 60 characters. With no sessions (a
  collector from before them, or one whose setting `show` is `count`) the line is the
  collector's `detail` as it is, such as `3 streams`.
- While `streaming` is up and a higher condition is shown, a second badge, `2 STREAMING`, stands
  beside "+N MORE" (in its place when there is no "+N MORE"), with `facts.streams.count` as the
  number, which every mode of `show` keeps, or `STREAMING` alone when the file has no count. It is
  muted beside "+N MORE": outlined in the night's dim green (`--kw-sleep2`), not filled, and sized
  with the headline (`hs-s`, `hs-m`, `hs-l`), so it never outshouts the warning above it. It is
  hidden while `streaming` is the condition shown, and under NO SIGNAL.
- Four conditions bring creatures into their scene when its world has a stage for them
  ([The creatures](./page.md#the-creatures)): in the medieval world a siege troll at a gate of the
  battlement for `attack`, a crow at the cut rope for `wan_down`, a ghost in the house for
  `container_unhealthy`, and rats in the cellar for `disk_full`, one for each fifth of the way from
  the threshold to a full disk, and one alone for a check that borrows it, which has no disk to
  measure. When the condition clears, the words change at once and the scene holds until the
  creature has gone, at most three seconds.
- With no known condition the quiet scenes the settings choose take turns, ten minutes each
  unless the settings set another length (`LIVE_TURN_MS` in `main.js` is the ten), and the calm
  screen shows: the clock and the readout under it on the right, and two small lines on the
  left, each with one job ([The calm screen](#the-calm-screen), below):

  ```
  FRI 18 DEC · SUNSET 15:53                                   14:20
  212W · 68% tank                               7° · RAIN UNTIL 16:00
  ```

  ALL QUIET, the backup, the containers and the blocked adverts are not on the wall unless Server
  details is on ([Settings](#settings)); the Status tab lists them. A third line comes only for
  something worth saying: a source the collector cannot read, `Sonarr: key refused`, or
  `NOTHING IS WATCHED`.
  What the collector cannot read is named on the third line with what is wrong. It shows once it
  has failed for five minutes, by the times in the state file, and several take turns of eight
  seconds, those only the owner can mend (a key or a setting) first. It is never given up for
  room: alone and too long for the line, it is cut with an ellipsis. The Status tab lists them all
  with their errors. Only the calm screen says so: a headline does not.

  | On the wall | What it means |
  |---|---|
  | `key missing` | `.env` holds no value for its credential |
  | `key refused` | the service turned the credential down (HTTP 401 or 403) |
  | `config error` | a setting is wrong, such as an address or a path |
  | `service down` | the service did not answer, or answered with an error of its own |
  | `file unreadable` | a file of the host cannot be read, such as the backup log |
  | `unexpected reply` | it answered, but not with what was asked for, such as HTTP 404 |
  | `check failed` | the check of a device, the internet or the DNS could not finish, so nothing is known of what it checks |
- Under the clock, the readout gives the temperature and the rain, snow or sleet of the day, in
  the detail's size and colour. It is the one place the weather is put in words: the sky draws the
  rest, what falls now and the wind. While the calm screen shows, the night's included, and under
  a headline at work, at a quiet level (streaming) or asleep, it is the temperature and the rain,
  or either alone. Under a warning, a critical condition or NO SIGNAL there is none.
  The temperature is the reading's, shown while the reading is no more than two hours from the
  display's clock either way, as a whole number of degrees in the display's unit
  ([Settings](#settings)), with no letter: `7°` in Celsius is `45°` in Fahrenheit. The rain is
  worked out from the forecast's spells at the display's own clock, in its zone
  ([The calm screen](#the-calm-screen), below). Before a spell it is the start,
  `7° · RAIN 22:00`. Once the spell has started it is the end, with the spell named by its kind,
  `7° · RAIN UNTIL 00:00`, and `SNOW UNTIL` or `SLEET UNTIL` likewise, whatever falls now. With
  something falling and no end of its own kind known within a day, it is the kind alone,
  `7° · RAIN`. With nothing falling under a spell it is `7° · RAIN LIKELY`. A start that has
  passed is never shown, a start and an end are never shown together, and no start is shown while
  something falls. There is none with nothing falling and no spell left in the day, or with a
  reading more than two hours old. It is worked out again every second, so the start of a spell changes it
  within a second. The longest, `1° · SLEET UNTIL 11:30 PM` on the 12-hour clock, is 250 pixels
  wide at 640 by 400 against 150 for `7° · RAIN 18:00`, and takes that much from the headline's
  room beside the clock, or from the calm lines' boxes. The household's readings are never in the
  corner.
- The file's `defaults` go to the settings (see [Settings](#settings)), which apply any change at
  once. With each fetch of the state file the page also asks `api/settings` for the shared
  settings (see [The shared settings](#the-shared-settings)).
- Served over HTTP, in every mode but a forced demo, the page makes a random id of its own once, 32 hex characters
  kept in its browser's storage under `kw-display` (a fresh one each load where the storage
  refuses), and posts it to `api/displays` at load and every 30 minutes, so that the bundled
  server can count the displays for the collector's usage counts
  ([server.md](./server.md#post-apidisplays)). The id never leaves the host. Another web server
  answers the post with an error, which changes nothing. From disk it posts nothing.
- The devices come from `facts.devices`, and without it the pie stands alone as before
  there were devices; see [Devices](./page.md#devices). `facts.streams.count > 0`, or a
  `streaming` condition, turns the television on: the house's on its table, and in every other
  scene the set the engine stands there ([The television](./page.md#the-television)). Streaming
  plays in the quiet scene of the moment. With `night` also up, `map` marks streaming with `night`
  and the knight sleeps in the house with the set playing, while the headline shows the stream.
- The night, the condition `night` first by the file's own id, has no headline of its own: the
  calm screen shows in the night's dim green, with the clock and the temperature, the knight asleep
  in bed and the scene the night's (`KW.state.calmNight`). The level stays `sleep`, so the colours
  and the scene do not change, and the collector still writes the condition, `NIGHT` and `quiet
  hours until 07:00`, which the Status tab lists. The headline stays when the badge is up, which
  happens only where a household has put `night` above a warning in its priorities, since hiding
  `+1 MORE` would hide the warning; and a check that borrows `night` keeps its own headline, the
  household's news. A source that fails overnight is named on the third line, as by day.
- The sky comes from `facts.weather` ([state.md](./state.md#fields)): the phase and the sun's and
  the moon's places from the sun times and the display's own clock, and the weather and the wind
  while the reading is no more than two hours old. With no weather in the file the scenes are drawn
  at night, clear and calm. Under NO SIGNAL the sky goes on moving by the clock from the last
  valid file. The weather never changes a headline, a scene or the knight's state: it is the
  scenery, and the temperature and rain on the way in the words (above).
- Events. The first valid file's events are adopted without playing. After that each event with
  a higher `seq`, oldest first: `ad_blocked` adds `count` flies (at most 100 for one event;
  eight on screen, the rest queued for the next swat), `ip_banned` plays the goblin, `import`
  the crate and `backup_done` the feast, each with a caption built from its `parts` in the world's
  words, or its `text` as it is. The goblin is a foe
  as tall as the knight's shoulders: it climbs over the battlement's wall or digs up out of the
  camp's grass beside the knight with a sack of loot at its hip, pulls a face, is bonked on the
  dented saucepan it wears, and vanishes
  in a puff of smoke. The knight's swing stops where the blade meets the pot, so the blade never
  passes through it; nothing gory is shown. The goblin keeps its flinch for 16 ms after the blow,
  so the blade lands on the pose it was aimed at, and then flings up its hands. In the bounce the
  blade lifts off the pot, and a weapon held in one hand also rocks back; one held in both hands
  does not, so its guard stays clear of the flung hand. After the bounce the knight returns to the stance; where
  the swing comes back low (the swings to the left, `KW.knight.ownReturn`), the return follows the
  swing's own, offset by where the bounce left the blade, so the blade does not pass the face again. The goblin stands where the weapon the knight holds
  reaches it, the greatsword, the longsword, the arming sword or the mace alike, on whichever build
  is drawn, and does not come where none can (the mace by its drawn head: see
  [The knight's rig](./rig.md#anchors-values-and-poses)); the
  burst on the pot lasts the 80 ms the blade bounces off it. A foe is described in `KW.cast.foes`
  ([The cast](./page.md#the-cast)) and played by the engine's foe player from its tables
  (`KW.engine.foe.FOE`), so a later foe reuses the entrance, the strike and the exit. A foe of
  another world may fire (format 1.2, [worlds.md](./worlds.md#format-12)): it aims where the goblin
  pulls its face and fires once before the knight strikes, and the knight is never hit; the shot
  misses over the head, or stops at the shield with a spark, and the knight's eyes go wide for a
  moment. A `seq` lower than the
  highest played means the collector started again, and its events are adopted unplayed. Events
  act out only while nothing at warning or above is up and in the scenes that host them (each
  scene's `hosts`, [The scene interface](./page.md#the-scene-interface)); the caption shows regardless. The
  foe and the critter are the ones the settings choose, the goblin and the fly unless a world or a
  level names another (`foe`, `critter` in [The engine's input](./page.md#the-engines-input)).

**Holding on.** Once the page has had a valid file, a fetch that fails or a file that cannot be
read changes nothing on screen while that last valid file is no older than three of its own
intervals (its `interval_s`). The page keeps showing it and plays no events.

**No signal.** A fetched file that is stale (older than three times its `interval_s`) or has a
`schema` other than 1 shows NO SIGNAL at once, whether or not the page has had a valid file before:
a page reloaded while the collector is stopped shows NO SIGNAL from its first answer, never the
demo. A fetched file that cannot be read (it is not JSON, or breaks the contract) does the same
before the first valid file. After one, a failed fetch or an unreadable file shows it once the last
valid file has passed three of its intervals. The current scene and the knight's state stay (the
idle scene when there was none), under a red `NO SIGNAL` with the reason:

- `collector silent for N min` for a stale file or a failed fetch, counted from the newest
  `generated_at` the page has seen;
- `the collector's report cannot be read` for a file that cannot be read;
- `the collector's report is of another version` for a `schema` other than 1.

The next valid file restores live mode.

**On the tablet.** Served, waiting or live, there is no visible control. A tap or click on the
display toggles full screen, and a press and hold of two seconds opens the settings screen (see
[Settings](#settings)); only a press lifted within half a second counts as a tap. On a display
where the settings screen has never been opened, a tap also shows `HOLD ANYWHERE FOR SETTINGS` for
a minute, in the calm screen's first line with the others away for its minute, or in place of the
waiting screen's second line; never in place of a
condition's headline or detail, or NO SIGNAL's. In the demo it shows the same way. Once the screen
has been opened on that display, the hint never shows again: the page keeps that in the browser's
`localStorage` under `kw-settings-opened`, as it keeps its id under `kw-display` (in memory for the
page alone where the storage refuses). The page asks for a screen wake lock on entering live mode, on every tap,
and whenever it becomes visible again, since browsers release the lock when a page is hidden.
Where the browser refuses either (a wake lock needs a secure context, and full screen a user
gesture), nothing happens and nothing is logged; [A display on the wall](#a-display-on-the-wall)
says how to keep the screen on without the lock. The demo's review bar keeps its own Full screen
button.

**New versions.** A copy deployed with `tools/deploy.sh` (see [Deploying](#deploying)) carries its
version in the `kw-version` meta tag, and `version.json` beside `index.html` names the version
deployed now. Served over HTTP, in every mode including the demo, the page fetches `version.json`,
relative to itself and with `cache: "no-store"`, five minutes after it loads and every five minutes
after, and cuts a fetch off after four seconds. When the version there differs from its own, it
reloads at once, with no notice. Before reloading it records the version it is reloading for and
the time in `sessionStorage`. If it has already reloaded for that same version within the last 30
minutes and is still not on it (a cache served the old `index.html` again), it waits until those 30
minutes are up before reloading again. Where `sessionStorage` is refused the record is kept in
memory, which a reload loses, so such a page may reload once on each load. A failed fetch, or a
file that names no version, does nothing. The repository's own `index.html` says `dev`, and a page
whose version is `dev` never checks, so the page still opens from disk, or is served straight from
`web/`, with no build step. The same version decides whether the page accepts an unsigned pack: only
a `dev` page does (see [The knight from the base pack](./rig.md#the-knight-from-the-base-pack)).
The website's demo is a copy stamped by the site's build with the commit it was built from
([site/README.md](../site/README.md)), so an open demo reloads onto each new deploy of the site
within about five minutes, a forced demo like any other.

The mapping is the pure function `KW.state.map(file, nowMs)`, whose view carries the streams as
`streams` (`streamsOf(facts.streams)`: the count and the sessions) and `streamsBehind`, whether
`streaming` is up behind the condition shown. `streamWords(streams, nowMs)` gives the detail line
for that moment, or null without sessions, and the badge. Beside them,
`judge(view, lastGood, nowMs)` decides between showing a file, holding the last one, NO SIGNAL and
waiting for the first (it never chooses the demo; `WAITING` holds the waiting screen's words), `arrange(list)` puts a list of devices in the places (see
[Devices](./page.md#devices)), `listFromHook(text)` reads the address's `dv=` hook into a list
in the contract's shape, `takeEvents()` picks the events to play and `noSignal()` builds the
knight's NO SIGNAL state, with the reason under it. `versionOf(file)` reads the version out of a parsed `version.json`, and
`reloadDue(own, fetched, last, nowMs)` decides whether to reload, given the page's own version, the
fetched one, the record of the last reload and the time. `state.js` loads under Node for the tests.

### The calm screen

While nothing is wrong, and through the night, the wall shows up to three small lines at the top
left, each with one job, beside the clock and the readout under it. The weather is not among them:
the readout is the one place it is put in words, and the sky draws the rest. An absent line leaves
no gap: with no readings and nothing failed, the date stands alone.

| Line | Holds, in order | Absent when |
|---|---|---|
| Day (`#day`) | the day and the date; the next sunrise or sunset | never, while a live report stands |
| Readings (`#readings`) | the readings of `[[sources.json]]`, as many as come | there are none |
| Third (`#quiet`) | a failed source, or `NOTHING IS WATCHED`; with Server details on, the server's parts | nothing failed, something is watched and Server details is off |

Each has the size and colour the single quiet line had (5.6 `cqh`, 6.4 `cqw` in an upright window,
`--fg2`, the world's font), 0.6 `cqh` apart, in capitals but for what is somebody's own words: a source's
name and what is wrong with it, a reading, and the server's parts. Each keeps the collector's
limit of 52 characters for its line on every wall, so a wide wall shows the same lines with more scene beside
them, and is fitted to its box by dropping whole parts, never half of one:

- **Day:** the sun goes; the date always stays, and alone and too long it is cut with an ellipsis.
- **Readings:** from the end, whole readings. The page sets no number, but the collector sends at
  most four ([state.md](./state.md#fields), `quiet_parts`). A first reading too long for its box is not cut:
  the line is then empty, as it is with no readings.
- **Third:** from the end, the adverts, the containers and the backup. A failed source comes
  first and is never dropped; alone and too long, it is cut with an ellipsis.

The boxes share the row with the clock's corner, so a wider readout leaves them less. Measured in
the screenshots:

| Window | Beside `7°` | Beside `7° · RAIN UNTIL 16:00` | Beside `1° · SLEET UNTIL 11:30 PM` |
|---|---|---|---|
| 960 by 600 | 52 | 44 (42 on the 12-hour clock) | 39 |
| 1400 by 600 | 52 | 52 | 52 |
| 1024 by 768 | 42 | 31 | 26 |
| the tablet's 1480 by 924 | 52 | 41 | 36 |
| 640 by 400, 640 by 480 | 52, 40 | 42, 31 | 38, 26 |
| upright, 800 by 1280 and a phone's 390 by 844 | 36, 35 | 36, 35 | 36, 35 |

Upright, the lines stand at the top left over the clock and its readout, so the readout takes
nothing from them. The longest day line, `WED 30 DEC · SUNRISE 12:00 AM`, is 29 characters. Two
readings of the collector's 20 at most make 43, so the second of two long readings gives way
beside a spell's end on the 12-hour clock at 960 by 600, and sooner at 4:3. Four make 89, more
than any box holds, while four short ones such as `212W · 68% tank · 21°C loft · PV 1kW` (36)
fit beside a spell's end at 960 by 600. The page measures each box and does not count.

**The day** is the display's own, as the clock beside it: `FRI 18 DEC`, three letters, the day
with no leading zero, three letters, the one form on either side of the Atlantic. A wall in another
time zone from the collector may change date at a different moment from the season, as its clock
does. The sun is the first sunrise or sunset after now in `facts.weather.sun`, if it is within 24
hours: `SUNSET 15:53`, or `SUNSET 3:53 PM` on the 12-hour clock; a polar day or night shows none. A
reading holds a week of sun times, so they outlast its weather. The readings are the `reading`
parts of `quiet_parts`, in their order. Every time on the calm screen and in the readout is
written in the display's own zone and its 12 or 24-hour clock, as the Status tab writes them. The
date, the sun and the rain read the page's date (`pageDay()` in `main.js`): the wall clock on a
wall, and the sky's clock in the demo and the screenshots, so a frozen shot reads `THU 3 DEC`. The
lines and the readout are worked out again every second and written only when their words change,
so midnight, a sunset, and the start and the end of a spell each show within a second; a readout
that changes width has the lines fitted again.

**The rain under the clock** comes from `facts.weather.spells` ([state.md](./state.md#fields)),
read by the display's own clock, and from `facts.weather.code`, which says whether something falls
now. The readout names when rain, snow or sleet starts until it has started, and from then only
when it ends, never both, named by its kind:

| Now | The forecast | The readout |
|---|---|---|
| something falling | a spell of the same kind covers now, its end within a day | `7° · RAIN UNTIL 16:00` |
| something falling | none does, it is of another kind, or its end is not given within a day | `7° · RAIN`, what falls with no time |
| nothing falling | a spell covers now | `7° · RAIN LIKELY` |
| nothing falling | no spell covers now, and a later one starts before the display's midnight | `7° · RAIN 21:00`, the first such spell |

Something falls under the codes of drizzle, rain, showers, thunder, freezing drizzle and rain
(the collector's sleet) and snow; nothing under clear, cloud and fog (0 to 3, 45 and 48). A code
in neither gives no rain at all. A start is named only while nothing falls: drizzle falling at
21:30 before a spell the forecast puts at 22:00 reads `RAIN`, not `RAIN 22:00`. While a spell
covers now, a later one is not named: raining until 16:00 with more at 21:00, the readout is
`RAIN UNTIL 16:00`, and `RAIN 21:00` comes once the first has ended and nothing falls. A change of kind ends a spell: `RAIN UNTIL 16:00` until 16:00,
then `SNOW UNTIL 18:00` once the snow falls. `UNTIL` is when the forecast stops being wet. The end
may fall after midnight (`UNTIL 02:00`). From a collector from before the spells, a later rain
comes from `facts.weather.rain` while its start is still to come, with no `UNTIL` and no
`RAIN LIKELY`, while nothing falls; once its start has passed it is under way with no known end,
and the readout gives it no time. Neither the weather now nor the wind is put in words: the sky draws both.

**Calm or broken.** The date shows only while the collector's reports arrive: the page never writes
it from its clock alone. Green, with a date: all is well. A third line nobody asked for:
something cannot be read. Before the first answer there are no words, then amber `WAITING`; a
stale or unreadable report is NO SIGNAL; a condition has its headline. `NOTHING IS WATCHED` shows
when the state file's `sources` holds no entry but `weather`, with Server details on or off; with a
failed source as well, the failed source has the line.

**Server details**, off by default ([Settings](#settings)), keeps the third line up with the old
line less the rain and the readings, which are in the readout and above it, in the world's words:
`ALL QUIET · backup 03:12 · 29 up · 4,812 ads slain`. With a source failed, the fault stands where
ALL QUIET was: `Sonarr: key refused · backup 03:12 · 29 up`. From a collector with no `quiet_parts`,
or with a world that has no words, the line is the collector's `quiet_line` whole, the fault in
place of its first part.

**The hint**, `HOLD ANYWHERE FOR SETTINGS`, takes the first line, with the others away for its
minute. **Under a headline** the calm lines go: streaming, work and the rest keep the detail line,
and the corner's readout is the same as on the calm screen, `7° · RAIN 22:00` before a spell and
`7° · RAIN UNTIL 00:00` once it has started ([Modes](#modes)).

The words are the page's own, in `world.js` beside `PAGE_QUIET` (`PAGE_CALM`), the same in every
world: a word set may word only `quiet`, `up`, `backup` and `ads`. `KW.state.calmParts(q, nowMs,
twelve)` works out each line's parts and the readout's rain, and `KW.world.dayLine`,
`readingsLine`, `serverLine` and `rainWords` word and fit them through `join()`, so a later pack
format can put a world's words first with no change to the lines.

## Settings

A display's look, its display preferences, its quiet scenes and the scene each offered condition
plays in are its settings. Each comes from four levels, highest first, key by key:

1. **The address's hooks**: `wd=`, `bd=`, `arm=`, `sk=`, `hc=`, `hy=`, `tb=`, `pm=`, the gear's `sh=`,
   `hm=`, `ps=`, `bo=`, `so=`, `am=`, `hn=`, `lg=`, `ft=` and `bk=`, `mon=`, `ms=`, `mh=`, `mr=`,
   `pc=`, `fo=`, `cr=`, `pr=`, `wo=`, `ov=`, `hs=`, `h=`, `ck=`, `tu=`, `sd=`, `lt=`, `se=`, `oc=` and `sc=` (see [The address](#the-address)).
   They keep screenshots the same whatever is saved.
2. **The saved settings**, made on the settings screen. Served by the bundled server they are the
   deployment's, kept by the server and the same on every display (see
   [The shared settings](#the-shared-settings)); with no server they are this browser's own, kept
   in its storage (see [This browser's own choices](#this-browsers-own-choices)).
3. **The `defaults` of the state file**, which the collector takes from `config.toml` (see
   [state.md](./state.md)). A file from an older collector has none.
4. **The page's own**: the medieval world, the base world (see [Worlds](#worlds)): the base pack's
   defaults for the knight (Classic, the greatsword, warm skin,
   brown hair cut short, a blue tabard and a red plume, the open helm with its crest, plate and
   riding boots, nothing on the back, and the heater shield should a one-handed weapon be chosen),
   monarch A in the court's own skin with
   each monarch's own hair and robe ("As drawn", `null` in what `now()` gives), the mouser cat in
   its calico coat, the goblin, the fly,
   the medieval devices, overlay and words, all five quiet scenes, and each condition in its own
   scene; with a medium headline, a 24-hour clock, the helmet off indoors, the lightning flash on,
   the seasons on and each of them but Pride Month, the temperature in Celsius, and ten minutes for
   each quiet scene in live mode and one in the demo.

The keys, the values each may take and the page's own defaults come from the settings schema,
`collector/settings-schema.json`, through the copy `tools/settings-schema.js` writes between the
`settings-schema` markers of `settings.js` (`KW.settings.SCHEMA`); `ONE_OF`, `SCENES`,
`ALL_SCENES`, `MINUTES`, `BUILT_IN`, `TABLES` and `KINDS` are made from it, and `LONG`, the form of
a long name, is held to its `long_name` by `tests/web/settings-schema.test.js`. They are the contract's: `look` holds `world`, `build`, `weapon`, `skin`, `hair`,
`hair_style`, `tabard`, `plume`, the gear (`shield`, `helmet`, `plume_style`, `body`, `shoulders`,
`arms`, `hands`, `legs`, `feet` and `back`), `monarch`, `monarch_skin`, `monarch_hair`,
`monarch_robe`, `pet`, `pet_coat`, `foe`, `critter`, `props`, `overlay` and `words`, and two tables, `items` (a slot to
an item's long name) and `devices` (a kind of device to a prop set);
`display` holds `headline`, `clock`, `temperature`, `helmet_indoors`, `lightning`, `seasons` and a switch
for each season and holiday, `season_<id>` (`KW.settings.SEASON_IDS`, in the order of the year); `quiet` holds `scenes` and `minutes`;
`scenes` holds a scene id for each condition offered, by its condition id. Which conditions are
offered, and which scenes each may take, the store works out from the world it is given: each
scene's `can` and each condition's own scene in the base world, from the medieval preset or, without
it, `KW.state.CONDITIONS` (`KW.settings.pageWorld()`, see [Worlds](#worlds)).
A condition is offered when it has a scene of its own and more than one scene can act it, `night`
never (`KW.settings.offered`); today that is `attack`, `disk_full`, `backup_overdue`, `pi_silent`
and `cpu_hot`. In the scenes section a level's entry is ignored, with a console line, when its key
is not a condition the page knows, when the page offers no choice for that condition, when its
value is not one of the page's scenes (`KW.settings.ALL_SCENES`), and when that scene cannot act
the condition: `knightwatcher: settings: scenes.attack "house" in the defaults in state.json is
ignored: that scene cannot act it`. A value a level holds that the page does
not know is ignored at that level, so the next one down is used, and the console says so once:
`knightwatcher: settings: look.skin "green" in this display's saved choices is ignored: not a value
the page knows`, or `in the settings saved on the server` for the shared settings. A build is known only when the base pack in use declares it (`build.a` is `a`);
today it declares all three, Classic (`a`), Broad (`b`) and Slim (`c`). `quiet.scenes` takes turns in the order given, a repeat
dropped, and a list that names no quiet scene is ignored whole; `minutes` is a number from 1 to
240. A section of the defaults the page does not know is left alone without a word, so a later
collector can add one.

A key marked long in the schema (`world`, `monarch`, `pet`, `foe`, `critter`, `props`, `overlay`, `words`,
the values of `items` and `devices`, the quiet scenes and the scenes section's values) also takes a
long name, `"<pack>/<id>"`. The page keeps one it has loaded as the name it stands for
(`kw.medieval/patron.b` is the monarch `b`, `kw.medieval/props.medieval` the props `medieval`), and
ignores one it has not loaded, as any value it does not know: `look.foe "kw.other/foe.troll" in
the defaults in state.json is ignored: no pack the page has loaded gives it`. An item in `items`
must be one the base pack in use holds, for that slot. Besides the console, `now()` lists what each
level set and the page left out in `ignored`, each `{ section, key, value, where, why }`, for the
status page.

**What the levels drive.** `KW.settings.knightLook(r)` turns what the levels give into the look for
`KW.knight.look()`, holding only what a level above the page's own sets, and what a world other
than the base world gives: with nothing set it is
`{}`, and the knight is exactly as before there were settings. A weapon set brings its item and,
when it is one-handed (`sword_and_shield`, `mace_and_shield`), the shield `shield` names; a shield
set beside a two-handed weapon is kept and carried nowhere. Each other gear key brings the base
pack's item of its slot (`KW.settings.ITEMS`: `helmet` "kettle" is `kw.base/helm.kettle`, `feet`
"shoes" `kw.base/boots.shoes`), `back` "none" brings nothing, and an item `items` names is drawn
in its slot over the key for it. `engineInput(r, pack, ownMs)` gives
the engine's `turns`, `turnMs`, `patron` (`{ id, skin, hair, robe }`), `pet` (`{ id, coat }`), `scenes`, `homes` and `kinds` (see
[The engine's input](./page.md#the-engines-input)); `turnMs` is `ownMs`, the demo's minute or live mode's
ten, while no level sets `minutes`, the monarch's colours are `null` while no level sets them,
`scenes` holds only the conditions a level above the page's own sets, so with nothing set it is
`{}` and every condition plays where it always did, `homes` is the world's own scene for each
condition, and `kinds` the prop set each kind of device is drawn from: the one `devices` names for
it, or `props`. `main.js` hands `kinds` to `KW.world.useKinds()` ([worlds.md](./worlds.md#presets-on-the-page)). The
headline size becomes the display option `hs`, the helmet indoors `h` (`on` for true, `auto` for
false), and the clock reads `21:42` or `9:42` with a small `PM` after it. `clock(h, m, hours)` gives
the words: on the 12-hour clock the hour after midnight is `12:05 AM` and the half hour after noon
`12:30 PM`.

### Worlds

The knight lives in the medieval world: its seven scenes and the tavern it may buy, the monarchs, the goblin, the flies and
the cat, the devices drawn as medieval things, and the words and colours of the text over the
scene. Choosing a world sets all of that at once, and the settings screen can still mix single
parts across worlds, a monarch from one world on another's throne, say
([The settings screen](#the-settings-screen)). Another world comes as a pack
([Another world pack](#another-world-pack)), and [worlds.md](./worlds.md) says how one is made.

A world is a preset, every part of the look, the quiet scenes and the scene of each condition at
once, held in a world pack's `worlds` section ([worlds.md](./worlds.md#presets-on-the-page)). The page
ships one, the medieval world, `world.medieval` of `kw.medieval`, which the settings call
`medieval`: the base world, and the page's own level. Its preset gives the knight the base pack's
defaults, and the scene of each condition and the quiet scenes the code gives them, so with nothing
set the display is exactly as before there were worlds. Without the pack the code's own values
stand in for it: `KW.state.CONDITIONS` for each condition's scene, `SCENES` for the quiet scenes.

The parts (`KW.settings.isPart`) are every key of `look` but `world` itself, `quiet.scenes` and
every key of `scenes`; the display's preferences and `quiet.minutes` are not parts. **A world counts
as setting every part at the level it was chosen at.** For each part, `resolve()` takes the highest
level that sets it, as for any key, and the highest level that sets `world`. When the part's level
is the same as the world's or above, the part keeps its value; when it is below, or no level sets
the part, the world gives it, and `from` says `'world'`. With no level choosing a world, the base
world is the page's own and every part is resolved as before. The tables `items` and `devices` are
resolved key by key the same way. What `now()` gives besides `values` and `from`:

- `world`: `{ id, from, homes }`, the world in use, the level it was chosen at (`'built-in'` when
  none chose it), and its scene for each condition.
- `masked`: each part a level set that gave way to the world, `{ section, key, level, value }`: in
  `config.toml` the tabard `forest`, under a world chosen on the display, is `{ section: 'look',
  key: 'tabard', level: 'defaults', value: 'forest' }`.
- `faults`: each part of the world that the page could not use and so gave the base world's,
  `{ part, value, why }`: a body, swatch, item, patron, prop set or scene it has not loaded (`'not
  loaded'`), a quiet scene that is not quiet, a scene that cannot act its condition.
- `ignored`: see above.

The page lists what it has loaded in `KW.settings.pageWorld()`, from the loaded scenes, `KW.state`
and `KW.world.catalogue()`: the worlds by name, with each preset; the prop sets by name, with the
kinds each draws; the scenes of a pack by their long names; the long names of kw.medieval's
parts with the short name each stands for, and those of every other world pack's scenes, cast,
words and overlays, each standing for itself; the bodies (`builds`), the swatches of each of the
user's sets (`swatches`) and the items (`items`) of packs other than the base pack, by their long
names; and the name of each such part (`titles`), which the screen shows. A world of another pack,
called by its long name (`kw.example/world.neon`), is read part by part
(`KW.settings.worldParts`): its body and swatches as the look's `build`, `skin`, `hair`, `tabard`
and `plume`, by their short names when they are the base pack's and by their long names otherwise;
its items as the look's keys where a key names them, and in `items` where none can; its patron,
pet, foe, critter, props, overlay and words, its quiet scenes and its scene for each condition by
the names the page has loaded. Every part the page has loaded is drawn: its scenes and cast from
`KW.scenes` and `KW.cast` under their long names, its words and overlay put in use by
`KW.world.useWords` and `useOverlay`, its body and outfit by the knight
([worlds.md](./worlds.md#other-worlds)). A part it has not loaded falls back to the base world's,
listed in `faults`.

`build`, `skin`, `hair`, `tabard` and `plume` take the long name of a body or a swatch of a loaded
pack at any level, as `world` and the cast's keys do; `knightLook()` passes a long name as it is
and a short one as the base pack's, so `build = "kw.example/body.courier"` draws the knight on that
body, with its own head. `monarch_skin`, `monarch_hair` and `monarch_robe` take the long name of a
skin, hair or tabard swatch of a loaded pack the same way, and the patron is drawn in its colours
(`engineInput()` reads its entries with `KW.world.swatchOf`). A long name the page has not loaded is
left out, with `no pack the page has loaded gives that build` (or `swatch`). In `scenes`, a loaded
world's scene by its long name may be given any condition with a scene of its own when it can act
it, even one the page offers no choice for, such as `night`; a short name keeps to the conditions
offered, which count every loaded world's scenes (`offered(world, true)`): once another world gives
the WAN going down a second scene, the battlement may be chosen for it too. The page's own level
keeps a scene for the base world's offered conditions alone, so with nothing set the settings are
the same whatever else is loaded.

Three rules fit parts from different worlds together, in `resolve()`:

- **A slot's item gives way to its key.** An item `items` names for a slot (the helmet's, the
  weapon's `main`) is drawn over the key that chooses that slot's item, as before, unless a level
  above the item's sets the key, or the item is the world's and the key is set at the world's level
  or above. So the open helm chosen on a display is drawn in a world whose preset gives another
  helmet, and `[look.items]` in `config.toml` still beats a key set beside it.
- **The pet's coat is a coat of the pet in use.** `pet_coat` takes the cat's `calico` and `ginger`,
  or a coat of a loaded pack's pet by the pack and the coat's id, `"<pack>/<coat>"`. A coat the pet
  in use does not have, another pet's, gives the pet's first (the page's own coat for the cat), with
  `from` the pet's; a world naming a pet and no coat gives its pet's first. The engine is given the
  coat's own id within the pet.
- **The weapon is held as its item says.** `now()` gives `grip`, `'one'` or `'two'`: from the item
  in `items.main` where it names one the page knows the grip of, from the weapon key otherwise. A
  one-handed item chosen on a level carries the shield the shield key gives, as the sword and shield
  does; a world's own one-handed weapon carries one only where a level sets the shield.

The store's `choosePart(k, id)` saves a part of any loaded pack for the key `k` in one write naming
`look`: an item for the slot `k` chooses goes into `items` for that slot, and a value of the key
itself leaves the slot's item out, so what is chosen is what is drawn. `clearPart(k)` clears both,
and the part is the world's again.

The store's `chooseWorld(id)` saves a world on this display and clears every part this display has
chosen, the look's other keys, the quiet scenes and the scene of each condition, in one write
naming `look`, `quiet` and `scenes`; the display's preferences and the quiet scenes' length stay.
It returns what it cleared, each as `'section.key'`, for the line the screen shows, or `null`,
saving nothing, for a world the page has not loaded. `catalogue()` gives what the page has loaded.

### Another world pack

The page ships the medieval world. Another world comes as a world pack, a `.pack.json` file. Behind
the bundled server, put the file in the `packs` folder of the collector's output folder, and name
it in `index.json` in the same folder. The output folder is the one `KW_OUT` names, or in the
quick start the volume `knightwatcher_out`, where `docker compose cp packs collector:/out/` copies
a folder `packs` of yours, holding the file and its `index.json`:

```json
{ "packs": ["example-world.pack.json"] }
```

A display reads the folder once, when it loads the page, so it shows the pack from its next load.
A deployed page reads a pack only when it carries a signature that verifies against the project's
key, and a `dev` page reads unsigned packs too ([packs.md](./packs.md#signing)). A pack that is
refused is listed, with the step and the reason, under Refused packs on the settings screen's
status page. One that is read adds its world to the World page beside the medieval one, and its
parts to the rows of the other pages. The rules for the folder and the index are in
[library.md](./library.md#downloaded-packs).

### The shared settings

Served over HTTP, the page asks `api/settings` beside it for the deployment's settings: once at
start, and again with every fetch of the state file, so every five seconds. A demo forced by
`?demo` never asks, and keeps its choices in the browser. The bundled server answers
`{ "v": 1, "look": {...}, "display": {...}, "quiet": {...}, "scenes": {...}, "keep": {...} }` with
only the keys saved, `keep` holding the decorations each world has placed (the
[Decorate page](#the-settings-screen)), and beside them `economy`, `wishes` and `dates`
([server.md](./server.md#the-settings-api)). `dates` is the household's own, from the
[Seasons page](#the-settings-screen): `{ "list": [{ "name": "Ada's birthday", "day": "05-14" }],
"since": "2026-09-14" }`, at most 16 entries, each a name of 1 to 24 characters and a day of the
year, `on` `false` for one switched off, and `since` the day the knight first went on watch. The
collector reads it from the server's file. A server from before the dates refuses a write of them,
and the line under the title says so. The fetch asks the browser to check its copy
(`cache: "no-cache"`), so while nothing has changed the server answers `304` with no body. It is
cut off after four seconds. `KW.settings.connect` does the rest:

- **The first answer** in that form makes the saved level the server's, and the settings screen's
  choices are sent there from then on.
- **The carry-over.** When that first answer holds nothing at all and this browser has choices
  under the old key, `knightwatcher.settings`, they are sent once with `PUT` (each section cleaned
  as the saved level is, and only the sections with something in them), and once the server has
  taken them the key is removed, with a line in the console. If the server refuses them the key is
  kept and they are tried again when the page next loads. When the first answer holds something,
  the key is removed unsent: the deployment's settings win. Either way this browser's own choices
  are not used again while the server answers.
- **A change from another display.** Every answer is copied into the browser's storage under
  `knightwatcher.shared`, and a page served over HTTP starts from that copy until the server
  answers, so a reload shows the shared settings from the first frame. An answer that changes
  what the display shows, a choice made on another display, reloads the page at once, so that
  everything drawn (the knight, the gear at rest, the cached backdrops) starts again from it: a
  choice on one display reaches every other within one poll. While the screen is open the page
  is not reloaded under it; the screen shows the change and reloads the page as it closes. A change
  that comes while a finger or the mouse's button is down on the screen, or in the moment between the
  lift and its click, waits for the click and shows straight after it, or 0.3 seconds after the lift
  when no click comes; it also waits for a scroll to end. What the server answers to a save waits in
  the same way. A choice made on the screen itself shows at once. Where
  the browser keeps no copy (a private window may refuse storage) the page is not reloaded, since
  it would start from something else each time, and the settings apply in place. While a date's name is
  being written the page is not built again at all, so the field keeps its text and its cursor, and
  what came meanwhile shows once the field is left. A change to the dates alone never reloads the page,
  and neither does one to the keep alone, a layout made on another display's Decorate page, the screen
  open or not: it applies in place, and the wall shows it at its next frame, since each scene's
  key holds its placements and a new key paints the backdrop again
  ([world-loading.md](./world-loading.md#decorations)). A drop on a desktop would otherwise reload
  every wall in the house, the knight's walk starting over each time.
- **A choice** on the screen applies at once and is sent with `PUT`, naming the sections it
  changed, each in full: `{ "v": 1, "look": {...} }`. A page's reset sends its section
  without that page's keys, a whole section's reset sends it empty, and "As drawn" sends it
  without that key. One write is in flight at a time, and choices made meanwhile
  go in the next. An answer to a poll sent before the latest choice is dropped, so an older answer
  never undoes a choice. Two people changing one section at once on two displays: the last write
  wins, for the keep as for every section. Each drop on the Decorate page sends the whole keep, so
  a drop lost that way shows on its screen at the next poll and is made again.
- **A write that fails**, refused by the server or not answered, puts the settings back to the
  server's last answer, and the line under the screen's title says `Not saved: ` with the server's
  reason (`error` in its answer), `the server answered 500`, or `the server did not answer`, in
  amber, until a save succeeds.
- **No server.** A `404`, or any answer that is not the shared form (another web server's page,
  say), means nothing keeps the settings there: the page goes back to this browser's own choices,
  removes the copy and asks no more until it is loaded again. A server that cannot be reached at
  all, or answers with a server error, is asked again at the next poll, and the page stays as it
  is meanwhile.

From disk, or forced into the demo by `?demo`, the page asks nothing, and the choices are this
browser's.

### This browser's own choices

With no server, the choices are kept in the browser. One key in its `localStorage`,
`knightwatcher.settings`, holds
`{ "v": 1, "look": {...}, "display": {...}, "quiet": {...}, "scenes": {...}, "keep": {...} }`, with
the contract's names and values, so the page from disk and the website's demo decorate in the
browser. A text saved before there was a `scenes` section is still version 1 and reads as
it did, each condition in its own scene. A choice is saved the moment it is made. Every read and write is wrapped: where a browser refuses
storage, as a private window may, the page works all the same, the choices last until it is
reloaded, and the console says so once. A stored text that is not JSON, or not version 1, is
ignored whole, and a stored value the page does not know is ignored alone. The choices belong to
that one browser, so other displays keep their own. This is how the page behaves from disk, in a
demo forced by `?demo` (the website's demo among them), and served by a web server other than the
bundled one.

**The store.** `KW.settings.create({ hooks, storage, pack, world, say, cache })` holds the levels (`world`,
a function giving `{ can, homes }`, defaults to `pageWorld`, and a test passes its own; `cache`
true starts the saved level from the copy of the shared settings, as `main.js` does when served): `now()`
gives `{ values, from, keep, wishes, dates }`, every key's value and the level it came from (`hook`, `saved`,
`defaults` or `built-in`), and the saved keep, cleaned by the server's rules entry by entry, each
entry left out with a line in the console (the keep has no hook, defaults or built-in level), the
wish list and the dates in the same way; `fallback(section, keys)` the same without the hooks and, for the section and keys named, the saved choices, for the reset's
line; `choose(section, key, value)` saves one choice and refuses a value it does not know;
`clear(section, key)` clears the saved choice for one key, which the monarch's "As drawn"
uses; `reset(section, keys)` clears a section's saved choices, or only those of `keys`; `own(section, keys)` says whether anything is
saved there, or for those keys; `undoable(fn)` runs a change of what is saved and returns what
`putBack(u)` needs to undo it, or `null` when nothing changed; `canPutBack(u)` says whether the
change is still as it was made, at the same level and with nothing it changed chosen again since, a
world chosen counting as a choice of every part it sets;
`putBack(u)` puts back exactly what was saved before it, in one write, and saves nothing when
`canPutBack` is false; `offered()` gives the conditions offered, each with the scenes that can act it;
`defaults(raw)` takes the state file's section; `setKeep(world, entry)` saves one world's entry of
the keep, `{ placed, away }`, or removes it for `null`, and refuses an entry the cleaning would
change and a seventeenth world; `setDates(entry)` saves the household's dates, `{ list, since }`, whole,
and refuses what the cleaning would change; and `on(fn)` adds a listener, told whenever what the display shows
changes, with `true`, or with `false` when only the keep, the wish list or the dates changed, and a second argument that is
`true` when the change came from outside the page (another display, the state file, the packs). Choosing a world and the reset
of a section leave the keep and the dates as they are: each world keeps its entry of the keep. For the shared settings, `mode()` says where choices are kept (`server` or
`local`), `shared(j)` takes the server's settings as the saved level and says whether what the
display shows changed apart from the keep, `local()` goes back to this browser's choices, `sections()` gives the saved
level as a write sends it, `carry()` this browser's own choices for the carry-over, the keep among them, and
`sending(fn)` names the function told of each choice while the settings are the server's.
`KW.settings.connect({ store, request, storage, reload, holding, note, say })` ties a store to the
server: `request(method, body)` makes the request, `reload()` starts the page again, `holding()`
says whether the screen is open and `note(text)` sets its line; it returns `poll()`, which
`main.js` calls. `sharedOf(j)` reads an answer of the server's, or gives `null`. `main.js` makes one store at start-up, applies it before the first frame,
and on every change gives the knight its look, the engine its input and the words their size and
clock. The pure part of `settings.js` loads under Node for the tests.

### The settings screen

**Opening.** Press and hold anywhere on the display for two seconds, with a finger or the mouse.
After a quarter of a second a plate reading HOLD FOR SETTINGS shows above the press, with ten
blocks that fill over the rest of the hold. Lifting early, leaving the display or moving more than
24 pixels cancels it. A press lifted within half a second is a tap, and its click goes through as
before: served it toggles full screen, and in the demo with the bar hidden it brings the bar back;
until the screen has first been opened on that display it also shows `HOLD ANYWHERE FOR SETTINGS`
for a minute ([On the tablet](#modes)). The click of any other press is swallowed, the one whose hold opened the screen among them,
so the screen that has just opened under the finger is not tapped by the release. The display asks
for no menu, no selection and no scrolling on a long press (`touch-action: none` on `#surface`).

**Layout.** A side rail of ten pages, World, Decorate, the knight, the monarch, the cast, display,
seasons, quiet scenes, scenes and status, with DONE at the top right. The screen opens on the knight's page;
World is first in the rail and Decorate second, both being about the world in use; while the realm
is on, the second entry is Realm ([The realm](#the-realm)). The rail's
entries are 56 pixels tall and 3 apart, so that all ten fit at 1280 by 800, and 52 tall on a window
lower than that. The knight's and the monarch's pages take their names from the labels of the
world's words in use, `watcher` and `patron` ("The knight" and "The monarch" in `words.medieval`),
and keep "The knight" and "The monarch" where there are none. A role's label is the words' own while
the part in that role comes from the words' world, and the role's plain name otherwise
(`KW.settings.screen.roleLabels`): with the medieval words and another world's patron the page is
"The patron" and its row "Patron", and another world's pet is "Pet", not "Cat"; so are the
patron, pet, foe and pest wherever the screen names them, the status page among them.

**Parts from every loaded world.** The part pages (the knight, the monarch, the cast, the scenes and
the quiet scenes) list every loaded world's parts beside the medieval world's, so a household can
mix parts across worlds on the wall itself. Each row lists the world in use's choices first, then
each other world's under its name, on a line of its own set off by a rule ("ORBIT"), so that each
group starts in the first column; a world with nothing for that row
gives no group. A row whose part is not the world in use's own carries a blue square by its label
and a blue line under it naming the world's own ("Changed from the Medieval world's own: open
helm."); an item is compared by the slot it fills, so another pack's helmet shows as the helmet it
is. A part that cannot be used where it is chosen says so in amber on the row that chose it, as a
greyed choice does. What each row lists is worked out apart from the drawing
(`KW.settings.screen.knightRows`, `patronRows`, `castRows`, `sceneRows` and `quietGroups`), each
row `{ key, label, groups, cur, own, changed, warn }`, which the admin page's household look lists
too. With only the medieval world loaded each row has its one group and reads as before. The screen covers the whole window, review bar included; the scene
keeps running behind, dimmed, and shows each choice as it is made. Every choice applies at once,
with no Save button. On a window up to 1200 wide or 760 tall the screen is drawn a little tighter,
with labels above their choices, the rail's entries 48 pixels tall and 2 apart, and the house's preview
left out; on one up to 650 tall the frame, the head and the foot are lower and the entries 1 apart, so
that all ten fit at 960 by 600; every touch target
stays at least 48 pixels tall, except on a phone (below). A preview beside the options shrinks to the height the window leaves it.

On a window up to 780 wide or 450 tall, a phone or a small tablet upright, the screen is one column
over the whole window: the sections three to a row, the preview 150 pixels tall, and the options
under it, which scroll alone. On one up to 450 tall, a phone on its side, the sections stand in a
column at the left and the preview scrolls with the options, the first of them; on the Decorate page
the bar stands beside the scene. Touch targets are 40 pixels or more there, the main ones 44 to 48,
except on a window from 600 wide and over 450 tall, a small tablet upright, where every one is at
least 48. The queries are in
`settings.css` and, word for word, in `KW.settings.screen.LAYOUTS`; turning the phone builds the
page again for its new layout.

**The choices' grid.** The choices of a row sit in an even grid, aligned row by row
(`web/css/settings.css`). Choices in words (the build, the weapon, the hair style, each piece of
armour, the display's preferences and the quiet scenes' length) are all one width, in two columns
where the row's choices have less than 420 pixels across and three where they have 420 or more,
each column at most 220 pixels wide (180 on a small window); a label longer than its column wraps
inside the button, and the buttons on one line of the grid share the height of the tallest. The
row's own width decides, not the window's, since the label column and the preview take a share
that differs by page and by window: at 960 by 600 and on the tablet's 1480 by 924 the knight's
rows have 453 and 513 pixels and show three columns, a window of 1280 by 800 has 313 and shows
two, and the Display page, with no preview, shows three at every size. Swatches sit in equal
cells 8 pixels wider than the chip (4 on a small window), as many to a line as fit, their names
wrapping inside the cell; pictures (the monarchs, the pets and their coats, the foe, the pest,
the worlds, the scenes and the devices) in equal cells the width of their kind's chip. A row whose
choices are of mixed kinds wraps as it comes.

**World.** A line saying what a world is ("A world sets every part at once: the knight, the
monarch, the scenes, the cast, the devices and the words. A part changed on a later page is kept
over the world."), then a card for each world loaded (`catalogue()`, see [Worlds](#worlds)): its
picture scene, drawn by the scene's own code with the world's own knight as it comes, whatever this
display has changed (`worldLook()`), and its name under it; the world the page falls back to on a
reset is marked Default. With one world loaded a grey line says more worlds show once their packs
are loaded. Tapping a card, the chosen one included, chooses that world (`chooseWorld()`): every part
chosen on this display is cleared, and the line under the cards names the world, what it cleared
and what `config.toml` sets that now gives way, and says "for every display" with the bundled
server: "Medieval chosen for every display: every part is now the world's. Cleared what was chosen
here: the tabard (forest). A part changed after this is kept over the world."

A choice that changed anything has UNDO beside that line for 20 seconds, and the page scrolls as far
as shows the whole of both. UNDO puts back the world and every part as they were, in one write, and
the line goes. It is the undo of the resets ([Reset](#the-settings-screen), below) and ends early as
theirs does: when the server refused the choice, when another world is chosen, which has an UNDO of
its own, and when any part is chosen over the world, here or on another display. The line goes then
too, since it says that every part is the world's. Once the 20 seconds are over, the line stays
without its button while that is true, and goes when the page is left. Tapping the same card again
within the 20 seconds changes nothing and leaves the UNDO; tapping the card of the world in use with
nothing to clear says "Nothing had been changed from it." and has none, on a display where no world
was ever chosen too.

Under a heading "Changed from the Medieval world", a row for each part whose value differs from the
world's own (`KW.settings.screen.changedParts`): the value in use, marked Default when it comes from
`config.toml`, beside the world's own, marked "The world's", each as a chip of the row the part has
on its own page; the line under it names the page it was chosen on ("Chosen on the knight page."),
or says the address sets it. An item is compared by the key of the slot it fills, so another pack's
helmet is a Helmet row. Tapping the world's chip puts the part back: this display's choice is
cleared (for a slot, the key and the item together, `clearPart()`), and where a level below still
sets the part, the world's value is saved over it. With
nothing changed the line reads "Nothing: every part is the world's."

Once a second prop set is loaded, a heading "Devices, kind by kind" and a row for each kind of
device, Pi, Camera, Host, VM and Other, each with a picture of the kind as every loaded set that
draws it draws it (`KW.world.drawingOf`), each in a frame of 130 by 104 grid pixels about its drawing, one
size for every kind and set, so the largest device shows whole, the world's set first and named "the world's"
(`KW.settings.screen.deviceRows`). A choice saves the set for that kind in `look.devices`; the
world's set clears a kind this display chose, so that it follows the world again
(`KW.settings.screen.devicesAfter`). With one prop set, as the project ships, there are no device rows. The
page ends with its reset, which clears the world and the devices chosen here and no part of another
page: "The default is the Medieval world. A part chosen on another page stays as it is.", or with what
`config.toml` sets of these beside it.

**Decorate.** Where the world in use's decorations hang and stand, scene by scene. The page has the
whole of the screen's room, with no list and no preview. On top, a row of 52 pixels (48 in a small
window) with the page's line, the realm's tabs to its left while the realm is on; the line never
covers the scene, and on a window up to 900 wide it has a row of its own under the tabs. Under it
the scene at the largest size the room allows, `min(W / 960, H / 600)` of the room above the bar
(0.46 at 960 by 600, 0.87 on the tablet's 1480 by 924, 1.13 at 1920 by 1080, 0.59 at 800 by 1280),
drawn as the screen's frozen picture of the scene with nothing placed and the home upgrades up in it
(`KW.world.withoutDecor`, given `KW.world.upgrades.up`), and
over it every decoration placed there, drawn each frame by `KW.pack.drawDecoration`, so the
lantern's flame flickers as on the wall, and a season's at half its alpha (below). Under it a bar,
132 pixels tall (110 in a small window): on the left the scene's name, on two lines at most, between two arrows, which step through the scenes
with decor places (the battlement, the camp, the house, the yard, the cellar, the smithy and the
court, then another pack's, then a scene that is bought while it is open), starting from the scene on the wall, `1 of 2 free` under it, and under
that the two resets, AS THE WORLD SETS IT and the smaller EVERY SCENE; on the right the tray, the
world's stores (the items it owns that are placed nowhere), under `IN THE STORES` and the count, a
tile each with the item drawn whole, at one grid pixel to the CSS pixel or smaller to fit its chip
of 88 by 88 (64 in a small window), and its name. Tiles that do not fit go to pages with arrows at
the tray's ends; the tray never scrolls, so a drag that starts on a tile is never taken for a
scroll.

A trophy place (format 1.9) has no button of its own here, no outline and no part in the count of free
places, and the tray lists no trophy: the trophies that hang are drawn in the picture, and one button
over all of their places, TROPHY WALL, opens [the trophy wall](#the-realm). It is there while
the household has a bestiary or has earned a trophy, with the realm on or off. A scene with no other
place is not one the arrows step to.

While a season is laid ([world-loading.md](./world-loading.md#the-season)), what it puts up is
here for the season and none of the household's. Each of its items is drawn over the scene at half
its alpha, as a whole, so that it reads as not the household's. A place of the season's own (format
1.10) has no button, no outline and no part in the count, as a trophy place has none, and a scene
with no other place is not one the arrows step to. A decoration place that holds one of the
season's items is free: its outline is a free place's, it counts as free, it lights while an item
that fits is in hand, and an item dropped or tapped into it goes up as in any free place, after which
the season's item is no longer drawn there. Nothing of the season's is ever taken in hand: a tap on
one, or on its place with nothing in hand, by touch, mouse or keyboard, says "Here for Midwinter until
1 January. Put something of yours here and it takes its place.", or in a place of the season's own,
which takes nothing of the household's, "Here for Midwinter until 1 January."; a drag that starts on
one starts nothing, and none is ever in the tray, the stores, the Shop's list of what is owned or the
keep's entry, whatever the address's `dp=` and `dg=` or a realm's file name. While the scene has any
of them and nothing else is said, the page's line reads "Here for Midwinter: holly and candles until
1 January", without the box the line has when it says what to do or what was done
(`KW.settings.screen.seasonLines`). The season's name and what it puts up are the page's own words,
not a word set's, for all eleven: "Here for Halloween: pumpkins, a ghost and bats until 31 October"
(`KW.settings.screen.SEASON_NAMES`). One of a single day says today in place of its date, and a date
of the household's goes by its own name, "Here for Ada's birthday: bunting and a cake, today", or "the
household's day" without one. Its last day is `KW.world.keep.lent.to`, written as the page writes a
date, "1 January". The page never calls an item lent.

Each decor place of the scene is a button over the picture at its box, its touch area the box
grown to at least 48 by 48 about its middle (the house's 48-by-48 place is 22 pixels across at 960
by 600). Its outline is dashed gold while it is free and absent while it is full, gold on hover.
While an item is dragged or chosen, a free place that takes it is outlined solid gold, one that
does not is dashed grey, and the place a drop would go to is bright, with the item drawn in it at
six tenths. A screen reader hears "The camp, place 2: free. Takes an item that hangs, up to 64 wide,
64 tall." or "The camp, place 1: the hunting horn."

**Dragging**, by touch, mouse or pen alike: a press on a tile or on a placed item becomes a drag
once it has moved 8 pixels. The item follows the pointer at the scene's scale; a placed item leaves
its place, and a tile dims. Over the scene the nearest free place that takes the item shows it,
measured from the middle of the item under the pointer to its middle as it would sit in each
place, anywhere on the scene. Off the scene, a placed item's drag lights the tray. The drop:

| Where | A tray item | A placed item |
|---|---|---|
| on the scene, a place lit | placed there, saved | moved there, saved |
| on the scene, no free place takes it | back to the tray, with the line that says why (below) | back to its place, the same line |
| off the scene | back to the tray, nothing saved | to the stores, saved |
| on a phone, off the scene | back to the tray, nothing saved | to the stores on the tray, and anywhere else back to its place, nothing saved |

On a phone the page scrolls, and a swipe to scroll it may begin on an item, which is why only the
tray puts one away there. A second finger put down during a drag does nothing.

A window turned or resized while an item is pressed sizes the scene and its places to the new window at
once, so the drag goes on over the scene as it now stands and the drop goes to the place under the
pointer. A press that had not yet become a drag counts its 8 pixels anew, so a finger that keeps still
while the tablet is turned under it is a tap. The tray is laid out for the new size once the item is
let go.

Escape, or a cancelled pointer, ends a drag with nothing changed; while an item is in hand, Escape
lets go of it and does not close the screen, and a second Escape closes it. Each move of a drag
counts as a touch for the screen's minute. The page keeps its place when it is built again after a
tap or a drop.

**Without dragging**, a tap on a tile chooses the item: it takes a gold ring, the places that take
it light, and the line says "Lantern: it hangs or stands, 28 wide, 48 tall. Tap a lit place, or drag
it there." A tap on a lit place puts it there. A tap on a placed item chooses it, and PUT AWAY takes
the tray's label's place and puts it in the stores. The tray's items stay beside it under "or swap
for": a tap on one puts it in that place and sends the item that was there to the stores, and the
line says so, "Small cask is up on the battlement. The candlestick is in the stores."; a tile the
place does not take is dimmed. A second tap on the item, or Escape, lets it go.
Every tile, place and button is a button, so a keyboard reaches them all: Tab, then Enter or Space
as a tap. When another display moves the item in hand the line says where it is now, and when it is
gone the hand is empty.

**Why not.** When the scene has no free place for the item in hand, the line says what would help
(`KW.settings.screen.decorRoom`): "The battlement is full: put something away first." when every
place is taken; "No free place here takes the wall hanging: put something away first." when a place
that takes it is taken and the free ones do not; and "Nothing here takes the wall hanging: it hangs,
56 wide, 76 tall." when no place there ever does. A place that refuses an item gives the size that
is too much, "The wall hanging is 76 tall and this hook takes 64.", or how the item goes up, "The
small cask stands, and this hook takes an item that hangs."

Each change is one write of the whole keep and shows on every wall at its next poll, in place ([The
shared settings](#the-shared-settings)); its line shows for four seconds: "Wall hanging is up in the
cellar.", "Hunting horn is in the stores." The page writes what the owner sees, and nothing comes
out of the stores by itself (`KW.settings.screen.decorate`): an item placed leaves any other place,
and a default item that a change takes down, or would bring out of the stores by freeing its place,
goes into the entry's `away`.

AS THE WORLD SETS IT puts back the scene shown and leaves every other scene as it is
(`KW.settings.screen.decorSceneBack`): the knight's placements in it and then the world's own come
back, and what else was up there goes to the stores: "The training yard is reset. 1 item went to the
stores." An item of the scene's own that is up in another scene stays there, and the line says so,
"The house is reset. Still in the camp: round shield." EVERY SCENE asks first, "Every scene back to
the world's layout?" with YES and NO, and YES removes the world's entry: the world's own layout comes
back in every scene, with what the knight has put up, everything else goes to the stores, and an
entry the page left out ([Status](#the-settings-screen), Decorations left out) goes with it: "Every
scene is as the world sets it, with what the knight has put up." AS THE WORLD SETS IT leaves the
trophies as they hang. EVERY SCENE takes them too, so once the owner has hung one or put one away it
asks "Every scene back, and the trophies as earned?" and says "Every scene is as the world sets it,
and the trophies are as earned." The question puts the keyboard on
NO and is gone when the page, the tab or the world changes. A reset the store refuses (too many
worlds or items in the stores) says "That could not be saved." and keeps no UNDO. Either shows
UNDO beside its line, for the world it was made in alone ([Reset](#the-settings-screen), below).

**Home upgrades** ([The realm](#the-realm)). On the scene an upgrade changes, a row over the tray
holds one switch for each upgrade owned there, while the realm owns it or is on and open, with the
realm on or off: "Four-poster bed: up", or "Four-poster bed: put away". A press writes the upgrade's
long name into the world's `away` in the keep, or takes it out, as PUT AWAY does for a decoration,
and the line says "Four-poster bed is put away." or "Four-poster bed is up in the house."; the
picture above changes with it, and the wall draws it, or not, at its next poll with no moment. With
both the palisade and the stone wall up the wall shows; put the wall away and the palisade is back.
A scene that is bought, such as the tavern, is on the page's list only while it is open, owned and
not put away (`KW.world.opened()`), with its switch on its picture, "Tavern: open" or "Tavern: put
away". Put away, it stays on screen until the page leaves it, and the Quiet scenes page then has its
switch. AS THE WORLD SETS IT leaves the upgrades as they are. EVERY SCENE removes the world's whole
entry, so what was put away comes back up, and while an upgrade owned is put away its question says
so: "Every scene back to the world's layout, and the four-poster bed back up?", or "Every scene back,
the trophies as earned, and the four-poster bed back up?"

Where a world's scenes draw no decorations, a line takes the place of the scene and the bar: "The
medieval pack could not be used, so the scenes have no decorations (see Status).", or "This world's
scenes have no places for decorations." for a world whose pack is before format 1.6 or whose scenes
have no places. A world that owns nothing shows the page as usual, its tray `empty`; with everything
a world owns up, the tray says "Everything you own is up. Drag an item here to put it away." Under the
address's `dc=` the page changes what the address placed, on that display alone,
and the line under the title says "Set by the address: not saved."; the two resets then put the
world's own layout there, unsaved.

### The realm

While the state file's `realm` is on, the rail's Decorate entry is Realm, and the page has four
tabs over it: DECORATE, the page above; SHOP; BESTIARY; and ECONOMY. With the realm off, or from a
collector before the realm, the entry is Decorate as before. A bought item is owned in every world
for good, and the Decorate page's stores show it beside the world's own, the newest first.

In every scene the purse shows on the tally, a slate in a wooden frame that hangs in the background:
the crowns in full up to 99,999 and short above, `240k` or `1.4M`, and under them what the hour
earns, such as `+14/h`. It takes the scene's light, and the knight, the devices and the decorations
are drawn over it. The figures change at most once a minute, with nothing that moves, and hold while
a warning or a critical condition shows ([world-loading.md](./world-loading.md#the-tally)). The realm
off takes the tally, the lectern and the other three tabs away and leaves what was bought: each item stays
where the knight or the owner put it, and the Decorate page still lists and moves it; an upgrade
bought stays up, with its switch. While the
realm is on and open, every priced item of the packs loaded is in the stores, free to place, and
every upgrade is up and the tavern in the rotation, each with its switch; one
that was never bought comes down once the realm is off or no longer open. The money's
name is the word set's `currency`, crowns in the medieval world, or gold where the words give none
([worlds.md](./worlds.md#format-17)). The shop sells the priced items of the packs shipped with the
page and of the downloaded packs in `data/packs/` its index names, as a wall loads them; the
collector reads those packs once as it starts, so a pack added to `data/packs/`, or taken away,
changes what the collector sells at its next start, while a wall shows the new pack at its next
load. The knight's own placements, `realm.knight`, show on the wall
under the owner's: an item the owner placed or put away, or a place the owner took, wins
([world-loading.md](./world-loading.md#decorations)).

In the house a lectern stands by the hearth with the household's book of creatures, one picture on its
pages for each of the six it has met: the goblin, the fly, the rat, the ghost, the troll and the crow
([collector.md](./collector.md#the-bestiary)). The trophies it has earned hang round the weapon on the
wall, the first six in the order earned ([world-loading.md](./world-loading.md#the-trophies)). They
stay with the realm off, as what is bought does.

A trophy earned while a display is open is hung where the household can see it. It drops 26 grid
pixels on to its nail in 420 ms, goes 2 past it and settles by 560, and three glints open and close
round it until 1,300. It waits for the house to be on the wall with nothing at warning or above and
the settings screen shut, and until then the house is drawn without it, so the first ghost's sheet
goes up once the ghost has gone. Several new at once go up one after another. Each display plays its
own, once; a page that loads later, a frozen one and a browser that asks for reduced motion show the
trophy already hung.

**Shop.** On top, the purse, and under it what the knight saves
for: "Saving for: Songbird cage, 300. 52 to go.", "Every item is free to place. Earning carries on."
while the realm is open, "The knight does not shop: buy from the list yourself." while
`knight_shops` is off, or "Everything on the list is bought."; at the right the renown, and under
all of it a line saying what renown is: "Renown is ten for each full day on watch and one for each
fault fixed. It is never spent." ([collector.md](./collector.md)). Then the wish list, everything
for sale that is not owned and not struck off: first the owner's order, then the rest by price,
cheapest first, as the collector works it out ([collector.md](./collector.md)). An upgrade waits on
its `after`, the stone wall on the palisade, and on the upgrade that opens its scene when that is
another, as the collector works it out ([collector.md](./collector.md)); while any of those is not
owned it is left out of the list, whatever the order says. The first is marked
SAVING FOR while the knight shops. Each row shows the item drawn, its name and its price, with ▲ and
▼ to move it and STRIKE to take it off the list; a row also moves by its grip, ≡, dragged by touch
or mouse, and stays under the pointer when the window is turned meanwhile. Escape lets go of a held row
and leaves the screen open, and a second Escape closes it. The row goes back to its place with nothing
saved, as it does when the pointer is cancelled or lost, the window loses the focus, or the screen
closes. While a row is held the page is not built again: what a save or another display changed shows
once it is let go. Each change is one write of `wishes`, `{ order, off }`, to the shared settings
([server.md](./server.md#the-settings-api)), and the order written is the list as shown down to the
item moved, or to the last item the order already named where that is lower, so an item placed by
hand keeps its place. An item the purse does not cover has its price in grey with what is missing,
"40 crowns, 38 to go". An item the purse covers has BUY, served alone, which posts `{ id, buy }` to
`api/realm/buy` with a fresh id of 32 hexadecimal characters
([server.md](./server.md#post-apirealmbuy)); the line under the purse says "Buying the songbird
cage…" until the state file's `realm.orders` answers that id, then "Bought. It is in the stores."
with PLACE IT, which opens the Decorate tab with the item in hand, on the scene shown when a free
place there takes it, or else on the first scene that has one; "Not enough crowns: 300 needed, 248
in the purse."; "The songbird cage is owned already."; "No pack the collector reads sells the
songbird cage."; "The stone wall waits for the palisade. Nothing was spent." for an upgrade ordered
while one it waits on is not owned (`needs`), naming the first such; or "The realm is off. Nothing was spent." A `503` says "The server is not taking
orders just now. Nothing was spent.", no answer at all "The order did not reach the server. Nothing
was spent.", and an order the collector has not answered in two minutes "The collector has not
answered. The order may still go through." From disk, or in the demo, there is no BUY, and the line
"Buying needs the bundled server. The list still reorders here." Under the list, Owned: each item
bought, placed in a scene or in the stores with PLACE IT; and Struck off, each with PUT BACK.

**Home upgrades** (format 1.11, [world-loading.md](./world-loading.md#upgrades)) are sold beside the
decorations, in the same list and through the same BUY and orders. A row's words are "Four-poster
bed, for the house" and "3,000 crowns, 412 to go", or for one that opens a scene of its own, "Tavern,
a scene of its own". Its picture is the upgrade's `view` of its scene, with the upgrade drawn, and
what it waits on, and no other upgrade, whatever is owned or put away, without the knight, the
devices or the decorations (`KW.world.withoutDecor` given the upgrades to draw), shrunk to 144 by 96,
drawn once and kept, and painted again when the tally's figures change. An upgrade that waits stands
under the row of the first upgrade it waits on that is not owned, with no button: "Stone wall, 4,000
crowns. Once the palisade is up.", or for one in the tavern, "Once the tavern is open." It stays
there with that one struck off, under its row in Struck off, until it is owned. Bought by hand, the
line says "Bought. Close this screen to see it go up.", with no PLACE IT, or while a warning or worse
shows, "Bought. It goes up when the wall is calm." ([page.md](./page.md#something-new-going-up)). Once
the order is answered `bought`, the display that bought it takes the upgrade's long name out of every
world's `away` in the keep, or with the address's `dc=` out of the entry it sets, so that one bought
again after a reset is not put away; any other answer leaves `away` as it was. Under Owned an upgrade says "In the house." or "Put away.", or for a
scene that is bought "In the rotation.", with SEE IT, which opens the Decorate page on that scene at
its switch; a scene that is bought and put away is on no Decorate page, and SEE IT opens the Quiet
scenes page there. From disk the Shop lists them with no BUY, as it lists the decorations. The
line under the screen's title says "Prices are the packs'. Bought is owned for good, in every
world." A collector from before the realm says "The collector does not keep a purse yet; update it
to the release with the realm."

**Bestiary.** What the household has met and earned, whichever world is in use (`KW.bestiaryPage`,
`web/js/bestiary.js`). The line under the screen's title says "Met and earned by the household, in
every world." On top the lectern as the wall draws it, "4 of 6 creatures met", "7 of 13 trophies
earned, 6 on the wall." and TROPHY WALL, which opens [the trophy wall](#the-realm). Then, two to
a row, or one on a phone:

- The creatures, the six always in the page's own order, the goblin first. One that has been met has
  its picture, its name, what its visit means ("A disk nearly full. More come as it fills."), the day
  it was first seen and how often it has come, "137 visits", or for the fly "612,430 blocked". One that has not is a
  silhouette, "Not met yet" and a hint. The goblin and the fly are the foe and the pest chosen on the
  cast's page, by name and picture. A world whose scenes stage a creature of its own for a condition
  shows that creature; any other world shows the medieval one.
- The trophies, the newest first: each with its milestone, "The 100th goblin", its own name, "Golden
  goblin", the day it was earned, and ON THE WALL, or HANG IT, which opens the trophy wall with it in
  hand. With none earned: "None yet. The first will hang itself in the house, beside the sword."
- Still ahead, the milestones not reached, each a silhouette with a bar and how far it has come, "64
  of 100 goblins", or "Comes with the first visit." for one that needs only a first time. One that no
  source in use could ever bring is greyed, keeps its bar, and says why in place of the count, such as
  "No backup is read, so none is counted (see [sources.backup])."; a creature that could never come
  says the same in place of its hint.

Dates are the display's local ones. From a collector before the bestiary the tab has one line, "This
collector keeps no bestiary yet. Update it to see one here.", and where the realm's file is left
alone, the line that says so. A world with no trophy wall has neither TROPHY
WALL nor HANG IT, and says "This world has no wall to hang them on."

**Economy.** The rates of `[economy]`, a level of the shared settings as the look is
([server.md](./server.md#the-settings-api)). First "Today: 312 crowns, 288 of them wages, at +14/h
now."; then Speed, Slow, Normal or Fast, which halves, keeps or doubles every rate; then the switch
"The knight buys from the wish list". ADVANCED: EVERY RATE opens the twelve rates, each with − and +
in its step, RESET once it is set here, what it pays for in plain words and its default (what
`config.toml` sets, or the collector's own), and the page scrolls to them. − or + held repeats,
every 220 milliseconds at first and every 60 after eight steps, and the rate is saved once, as it is
let go. The button captures the pointer where the browser allows. A hold whose pointer is lost, or
whose window loses the focus or is hidden, ends as a cancelled touch does, and saves nothing. A rate whose source the collector does not read is greyed, with the reason, such as "No
backup is watched, so none is paid for. The rate can still be set." The admin page gives the same
rates with their names in `config.toml`.

The Realm's page is built again when a new state file changes what it shows, and never under a finger:
while the screen is pressed or is scrolling the change waits, as another display's choice does
([The shared settings](#the-shared-settings)). The keyboard's focus stays on the button
it was on.

**The trophy wall.** The Decorate page closer to, on the six places about the sword, opened by TROPHY
WALL on the Bestiary tab or over the places on the Decorate page, or by HANG IT. The stage shows 304
by 190 grid pixels of the house from (588, 132), so at 960 by 600 a place is 48 pixels across and on
the tablet 88. For another world's wall it shows the bounds of its trophy places with 40 pixels round
them, in the scene's shape (`KW.bestiaryPage.viewOf`). On a phone it comes closer about the places
until each is at least 48 pixels both ways and clear of the next. The tray holds the trophies in the
stores and nothing else, and opens at the page with the trophy in hand. BACK stands where the arrows
were and returns to where the wall was opened, the Bestiary tab as it was scrolled or the house, and
AS EARNED stands where the two resets were.

- A tap on a trophy in the tray takes it in hand and lights all six places; a tap on a place hangs
  it there, and what hung there goes to the stores: "Golden goblin is on the wall. Ghost's sheet is
  in the stores."
- A tap on one that hangs takes it in hand, and its place glows. A tap on another place then moves
  it, and changes the two over when that place is full; a tap on one in the tray puts that in its place; and PUT AWAY
  sends it to the stores.
- A drag does the same: to the nearest place, free or full, or off the wall to the stores; on a
  phone only the tray puts one away.
- Tab, then Enter or Space as a tap, reaches all of it, as on the rest of the page.

A change names the trophies it has to and no more (`KW.settings.screen.decorate`, the changes `swap`
and `away`): the others stay on the nails they hang on, and none comes out of the stores by itself.
It is saved in the keep as any other decoration is, so every wall has it at its next poll. A
trophy put away stays in the stores until it is hung again, and a place emptied waits for the next
one earned. AS EARNED clears the owner's choice of trophies, with an UNDO of 20 seconds, and leaves
every other decoration: "The first six earned are up again." With every trophy up, the tray says "Every
trophy earned is up. Drag one here to put it away." With the address's `dc=` nothing is
saved, as on the Decorate page.

**The knight.** Build, weapon, skin tone, hair colour, hair style, tabard and plume, each a row of
choices, and under a line headed Armour ten more rows of gear: shield, helmet, plume style, body,
shoulders, arms, hands, legs, feet and back; names and colours come from the base pack, and each
other loaded pack's bodies, swatches and items follow under its world's name, by the names its pack
gives them (a weapon with One hand or Two hands under it, by its grip). The line over the armour
says "each piece from its world's pack" once another world is loaded. A choice is saved by
`choosePart()`, an item of another pack in `items` for its slot. The weapon
row shows the greatsword, the longsword and the crossbow (Two hands) and the sword and shield and
the mace and shield (One hand each); each gear row shows the items of its slot the base pack in use draws, by
their names, in the schema's order (`KW.settings.itemChoices`), and the back starts with Nothing. A
row the look does not show is greyed as an unready build is, and a tap on a greyed choice says why
in the line under the row and changes nothing (`KW.settings.greyed`, from the weapon and the helmet
drawn, an item in `items` over its key): the shield beside a two-handed weapon ("A shield is carried
only with a one-handed weapon: the sword and shield or the mace and shield.", or for an item, "The
pry bar is held in both hands, so no shield is carried."), and the plume style with a helmet that
has no plume mount, the mail coif ("The mail coif has no plume mount, so no plume is drawn with
it."), the plume's colour too unless the long cloak, which takes the plume's colours, is worn. A
body of another pack the knight could not draw (its pack refused, or the knight's status falling
back from it) is greyed as an unready build is, "Coming". Under the house's preview a line says
when the helmet drawn has no rest view, so the stool stays bare. The build row shows the contract's three
builds, `a`, `b` and `c`, each by the name the base pack gives it, Classic, Broad and Slim
(`KW.settings.buildChoices`). A build the base pack in use does not declare, as a
fork's base pack might, is greyed with a dashed border, named by its letter (Build B) and says
Coming, and a tap on it says in a line under the row that it is not drawn yet and changes nothing.
The line under the knight's page that names the default look gives the build by its name too
("the Classic build, the greatsword, ..."), and after the plume any gear that differs from the base
pack's own ("..., a red plume, with a kettle hat, a long cloak; ..."). Beside the rows the
knight's own code draws the knight with the chosen look, helmet on and helmet off, every frame,
and the house with the gear at rest. On the code path the page says the look cannot show until the
base pack can be used, and keeps the choices.

**The monarch.** The three monarchs, each a crop of the court's own drawing in the chosen skin,
hair and robe, then every other loaded world's patrons, seated on the same throne; the six skin
tones of the base pack; a Hair colour row and a Robe row, each starting with "As drawn", in the
chosen monarch's own colours, followed by the base pack's six hair colours and six tabard colours;
each row then every other loaded pack's swatches of that set. A patron that binds none of the user's
sets is drawn in its own colours, and its skin, hair and robe rows are greyed: "The captain is drawn
in its own colours, so none is chosen for it." "As drawn" saves nothing: it clears this display's choice for that key
(`clear`), so the default from `config.toml` applies, or the monarch's own colours when there is
none; a row whose value comes from `config.toml` therefore shows that colour chosen after "As
drawn". Beside the rows, the chosen monarch at court; on a full-size screen that picture is a
little narrower than on the knight's page, so that a row of seven stays on one line. The cards
and the picture at court show the same crop of the court, 240 by 384 grid pixels about the
throne: its armrests and finial whole with a margin, and so the crown of every monarch on it.
Each card is 120 by 192 CSS pixels and drawn only by whole steps (`blitWhole`), at half the crop
where a CSS pixel is one device pixel and at the crop's own size where it is two, so no pixel of
the art is smeared across two.

**The cast.** One page for who shares the scenes with the knight, in place of the pet's page: a
line saying what each does, then a row of the pets, the mouser cat and every other loaded world's;
a Coat row of the pet in use's coats (the cat's Calico and Ginger tabby), the one the page falls back
to on a reset marked Default; the foe, the goblin and every other world's; and the pest, the fly and
every other world's. Each pet and coat is a card with the pet drawn sitting up in that coat, each
foe standing and each pest hovering, from the cast in use (`KW.cast`). When attacks play in a scene
with no room for a foe (one whose `hosts` lack the foe), the foe row says in amber that none comes
there and that the Scenes page chooses where attacks play. Beside the rows, under "At home", the pet
at rest in the chosen coat: the cat curled on the house's floor in front of the hearth, cropped
from the house drawn by its own code, and another world's pet at its spot in the first of its own
world's scenes. The page ends with its reset, whose words name the pet and its coat
("the mouser cat, calico"). The pet cannot be turned off. The rail calls it "The cast", and the
address still opens it with `set=pet`.

**Display.** The headline size (small, medium, large), the clock (24 hour, 12 hour), the
temperature (Celsius, `7°C`, or Fahrenheit, `45°F`), Server details (Off, "The time and the weather
alone"; On, "Also the last backup, the containers and the blocked adverts", the calm screen's third
line, [The calm screen](#the-calm-screen)), the helmet indoors (off in the house and the
smithy, or kept on everywhere) and the lightning flash (On, the sky flashes in a storm; Off, the
storm without the flash) and the seasons (On, seasonal decorations in their season; Off, no
seasonal decorations), the same switch that heads the Seasons page. The flash lights the sky alone, never the knight or the words, so the
status colours stay true. The temperature converts the weather's reading alone: the household's
readings on the calm screen are shown as their sources give them. The reset button names the
defaults: "a medium headline, a 24-hour clock, the helmet off indoors, the lightning flash on, the seasons on,
the temperature in Celsius and the server details off".

**Seasons.** At the head the switch over them all, the Display page's own. While it is off a line
says "The seasons are off. Each choice here waits for them.", and the rows under it are dimmed and can
still be changed.

- **Your dates**, the household's own: a row for each, with its name, its day ("14 May", and "29
  February, or the 28th in other years"), a switch, EDIT and REMOVE, which has UNDO beside what it
  did for 20 seconds, as a reset has. On each date that is on, the household's set shows for that
  day. Two on one day show as the first of the list that is on, and the other's line says which. ADD A
  DATE is there up to sixteen. A line says that anyone who can open the display can see them.
- **The form** of a date takes the page's place until SAVE or CANCEL. The name is a text field of at
  most 24 characters, with three names ready to tap, Birthday, Wedding anniversary and Moving-in day,
  so that a wall with no keyboard can set one. The day and the month are stepped by − and +, which
  repeat while held, each going round at its end; a new date starts on today. The line under them says
  what that comes to, "Every year on 14 May.", or why the date cannot be saved. Opened by touch, the
  form leaves the field alone, so no on-screen keyboard comes up unasked; opened from the keyboard, it
  starts in the field. Enter there goes on to the day. Escape cancels the form, and a second one closes
  the screen. Each key typed starts the idle minute again. Nothing is written before SAVE, which writes
  the dates whole over what they then hold, so a date another display added meanwhile stays.
- **On watch since**, the day the anniversary of the watch counts from: the one set here, with EDIT and
  USE THE COLLECTOR'S, or SET THE DAY while none is. It is stepped in the same way, with the year, and
  is never later than today. The collector's own record is not in the state file, so the page shows a
  day only where the household has set one.
- **Seasons and holidays**, a switch for each in the order of the year, with what it puts up and when,
  the dates south of the equator beside the north's where they differ: "Blossom and flowers, in April,
  or in October south of the equator." Pride Month's is off until it is turned on, and the rest are on.
- The reset clears the switches of this page and leaves the dates: "The default is the seasons on,
  with Pride Month off. Your dates stay as they are."

With no bundled server nothing could hand the dates to the collector, so in place of the dates and the
day of the watch a line says so, and there is no form. The switches are there all the same. The demo
has no dates and no anniversary.

**Quiet scenes.** The five quiet scenes, each with a picture drawn by its own code and a switch,
and once another world gives quiet scenes, each world's under its name, the world in use's first;
a blue line says when the rotation differs from the world's own.
The last one in the rotation cannot be switched off, and a line says "One scene at least stays in
the rotation."; a scene switched back on joins the end of the rotation. One length for every scene:
5, 10, 15, 30 or 60 minutes, and a length set elsewhere outside those shows as a choice of its own.
In the demo, while nothing sets the length, a line says the demo shows each scene for a minute.

A scene that is bought ([Home upgrades](#the-realm)), such as the tavern, stands after the base
world's scenes while the realm owns it or is on and open, with its picture and a switch: "In the
rotation, after the rest", or "Put away". It is no part of the settings' rotation: the page adds it
at the end of whatever rotation the settings give while it is open ([page.md](./page.md#the-engines-input)),
so it shows in a household's own list too, and its switch writes the world's `away` in the keep,
as the Decorate page's switch does, so there is one answer to whether it shows. "One scene at least
stays in the rotation" goes on counting the settings' own scenes, so a household cannot have the
tavern alone, and a scene left alone in the settings' list is "In the rotation", not the only scene,
while the tavern is open.

**Scenes.** A line saying what the page is for, then one row for each condition offered, named as
its headline reads (Under attack, Disk full, Backup overdue, Pi silent, Under strain), with a small
picture of each scene that can act it, drawn by the scene's own code as on the quiet scenes page,
every other loaded world's after its name; a condition only one medieval scene acts, such as the
WAN going down, gets a row once another world acts it. The scene the condition goes back to on a
reset (its own, or the one `config.toml` sets) is marked Default. A scene a level asks for that
cannot act the condition is named in amber with the scene shown instead ("config.toml asks for the
bridge, from Orbit, which cannot act it. Shown in the training yard."), and so is an attack's scene
with no room for a foe. A choice applies at once, and the scene behind changes if that condition is
showing. A scene that is bought, the tavern, is offered last, for the Pi falling silent and an
overdue backup, only while it is open (owned and not put away, `KW.world.opened()`). A choice of it
is kept when it closes, and the condition then plays in its own scene, which the row says in amber:
"The tavern is not open, so this plays in the house until it is."

**Status**, read only: first, **Active now**, every condition of the last valid state file the
page knows, in the file's order, which is highest first (the headline shows the first, and "+N
MORE" counts the others at warning or above), each as its headline in its level's colour and when
it began in the display's clock, with the day and month when that is not today (`VAULT FULL, since
1 Dec, 21:30`); "None." when there are none, "None known yet." before a valid file and "Not
known. The display is showing the demo." in the demo. When the last answer was not a valid file,
under NO SIGNAL or while the page holds on, the entry starts with "As of 21:30, the last
report.", when the last valid file was written, with the list under it. Before a valid file, one
that was fetched but could not be used is named, as in "Not known: the last report is stale."
The page is built again when any of this changes while it is open. Then the page's version (the
deploy's hash, or `dev`) and a link, Source code (AGPL-3.0), to the repository the page, the
collector and the server are built from, which opens beside the display (`KW.settings.SOURCE`; a
fork that changes them points it at its own), how long ago the state file was written and how
often the collector writes it, in amber with what is wrong when the last answer was not a valid
file ("It is stale.", or "Read, but stale: last written 21:30." when the page has had no valid
file), the sources in it (all working, or each failing one with its error and the time of its
last read; `at the last report`, when the file is not current), the server's figures (below), the weather (below), whether the collector's usage counts are on (On., or Off., with
a line saying that `KW_ANALYTICS` in `.env` changes it; "Not known" before a state file, or from
a collector that does not say; [configuration.md](./configuration.md#usage-counts)), then three
entries for the world, the season while one is laid, the decorations left out when there are any,
and the packs refused, each with its step and reason. Its last line says where to look when
something is off, as plain text, since a wall's browser should open nothing: `When something is off:
knightwatcher.io/docs/install/#when-something-is-off`.

The **Server** entry gives what the wall shows only with Server details on, from the last valid
state file, a line each while the collector has the reading: "Last backup 03:12.", in the display's
clock with its date when that is not today's ("Last backup 2 Dec, 3:12 AM."), from
`facts.backup.last_ok`; "29 containers running.", from `facts.containers.running`; and "4,812
adverts blocked today.", from `facts.adblock.blocked_today`. With none it says "Nothing to show
yet.", before a state file "Not known yet." and in the demo "Not known. The display is showing the
demo.".

The **Weather** entry says what the sky is drawn from, from the last valid state file:

- with no `facts.weather`: "Off. The sky is night, as the collector reads no weather.";
- with a section the page refuses: "Refused: the state file's weather breaks the contract, so the
  sky is night.", in amber;
- otherwise the reading in the display's clock, with the temperature in the display's unit and
  its letter, "Rain, breezy (22 km/h), 45°F, as of 2:00 PM." (with no temperature in the reading,
  none; or "No reading of the weather yet." while `at` is `null`); while the reading is fresh,
  rain on the way in the display's clock, "Rain on the way at 14:00.", "Snow on the way at 4:00
  PM." or "No rain, snow or sleet on the way today." (no such line from a collector from before
  rain on the way); "Weather from more than two hours ago is not drawn, and its temperature is not
  shown." in amber while it is stale; and today's sun times, "Sunrise 07:47, sunset 15:53.", or
  "The sun does not rise or set today." for a polar day or night, or "No sun times for today, so
  the sky is night.";
- whenever the source is on, its reading drawn or refused, the credit "Weather data by
  Open-Meteo.com, CC BY 4.0", the name a link to `https://open-meteo.com/` and the licence to its
  page, each opened in a new tab as the source code link is. Nothing is credited on the scene
  itself.

Before a state file it says "Not known yet.", and in the demo "Not known. The display is showing
the demo.". A failing source is listed under the sources, as any other is. The world's entries:

- **World**: the world in use, its pack's id and version and whether it is signed, and where it
  is chosen ("Nothing chooses a world, so the page uses its own.", "Set in config.toml.", "Chosen on
  this screen, for every display.", or by the address).
- **Parts**: where each part comes from, a line each: the knight with the base pack's id and
  version (or why it is drawn from code), the monarch, the scenes ("all seven", and "all eight" while
  the tavern is open), the cast (the goblin, the fly and
  the cat in its coat), the devices (with any
  kind drawn from another set) and the words with the overlay. A part of another world names that
  world's pack and version in place of the medieval world's: the knight on another pack's body or
  in its swatches or items, the patron, a scene in use (in the quiet scenes, the world's scene of a
  condition or one chosen for it), a member of the cast, and the words. Each line names the parts that
  differ from the world's and where they were set ("; the tabard (forest) chosen here."), and under
  the knight a line names the parts `config.toml` sets that give way to a world chosen above it.
- **Fallbacks**: every fallback with its reason (`KW.settings.screen.fallbackLines`): what a level
  sets and the page ignores (`ignored`), as "Disk full: config.toml asks for the camp, which cannot
  act it. Shown in the cellar, the world's own."; a part of the world the page has not loaded
  (`faults`); a scene, a kind of device or a member of the cast drawn from code, because it failed
  to compile or because it threw while drawing ("Camp: drawn from code. The scene camp threw while
  drawing: ..."), or a scene with no code copy left out for the same reasons, a scene that is bought
  among them ("Tavern: left out. The scene tavern threw while drawing: ..."), a kind of device drawn from the base world's set, the word set given way to the
  collector's words, a part of another world not drawn because it failed to compile or threw
  ("test.orbit/deck: not drawn, so the base world's is used. The scene test.orbit/deck threw while
  drawing: ..."), a scene drawn without its sky or without a decoration, because that one threw
  ("Camp: drawn without a decoration. The decoration kw.medieval/horn threw while drawing: ..."), one
  without its tally or its lectern, or one that plays no creature for a condition, for the same reason,
  and the knight's items that fell back. "None. Every part is
  drawn from where it is set." when there are none.
- **Season**, only while a season is laid (`KW.world.keep.lent`): which one, with its first and last
  day where it has them, "Midwinter, from 1 December to 1 January.", or its one day, "Ada's birthday,
  14 May."
- **Decorations left out**, only when there are any: each entry of the keep the page cannot use
  (`KW.world.keep.ignored`, [world-loading.md](./world-loading.md#decorations)), under "One
  placement is left out:" or "3 placements are left out:", a line each: "The camp, place decor1:
  kw.medieval/urn. No pack the page has loaded gives it." An entry left out stays in the keep, so
  a pack that comes back brings it back. A placement of the season's the page cannot use is listed
  with them and says whose it is: "The camp, place season1: kw.medieval/season.arch, for Midwinter.
  It does not fit the place."

**Where choices are kept.** Under the title, each editable page says where its choices go: "Saved
on the Knightwatcher server, for every display." with the bundled server, or "Kept in this browser
only: no Knightwatcher server." without one. A save the server refused replaces that line with
"Not saved: " and the reason, in amber, until a save succeeds (see
[The shared settings](#the-shared-settings)).

**Reset.** Each editable page ends with USE THE CONFIG DEFAULT and a line saying whether anything
is saved there ("Saved for every display." with the server, "This display has its own look." or
"choices" without) and what the default is, and whether that comes from `config.toml`.
The button clears the choices saved on that page, on every display with the server, so that they fall
back to the defaults, and leaves every other page's alone. The look is one section of the settings
that four pages share, so each clears its own keys of it (`KW.settings.LOOK_PAGES`): World the world,
the devices, the overlay and the words; The monarch the monarch, the skin, the hair and the robe; The
cast the pet, its coat, the foe and the pest; and The knight the rest. The display's section is shared
in the same way (`KW.settings.DISPLAY_PAGES`): Seasons clears the switch over them all and each
season's, and Display the switch over them all and its other keys. On the scenes page it clears
every condition's scene. A row a hook sets says "The page's address sets this for now."

Every reset, the Decorate page's two and each rate's among them, shows what it did with UNDO beside
it for 20 seconds, "The knight is back to the default." A press that is down as the time runs out
keeps it until the press is lifted and its click has come. UNDO puts back exactly the choices the reset
changed, where they were kept, in one write. It goes early when one of those choices has been made
anew since, here or on another display (a choice made on another display is learnt at the next
poll), or when the server refused the reset, so that it never undoes a newer choice. A page's reset
(the look's four pages, the economy's, the display's, the seasons', the quiet scenes' and the scenes') goes as
soon as that page has choices of its own again, whichever key, for its words ("The knight is back to
the default.", "Every rate is back to the default.", "The display is back to the default.") are then
no longer true, and the button is there again; a rate's RESET and the Decorate resets keep theirs
until a choice of what they changed. Choosing a world is a choice of every part it sets, so it ends the
UNDO of a reset of any of them (the look's, the quiet scenes' own and the scenes'), and leaves that of
the display, the rates, the quiet scenes' length alone and the decorations; another world chosen on
another display does the same. The Decorate page keeps the undo of each world apart, and shows
it in that world alone. When UNDO is pressed or runs out with the keyboard on it, the keyboard goes
back to the button that started the reset, or where that is greyed to the nearest control of its
row (a rate's minus, the scene's arrow); the same after YES or NO. The choice of a world has the same
UNDO, beside the line under the cards, and the keyboard goes from the card to it and back to the card.
Closing the screen ends it.

**Closing.** DONE, Escape on a keyboard, or 60 seconds without a touch. The footer says so, and for
the last 10 seconds counts down in amber. When a choice was made while the screen was open, closing
it reloads the page, so that everything drawn (the knight, the gear at rest, the cached backdrops)
starts again from the new settings; a screen closed with nothing changed does not reload. Any touch, scroll or key inside the screen starts the
minute again. A tap on the dimmed edge does nothing else, so a hand brushing the frame does not
close it.

**The demo and its review bar** keep working beside the screen. The bar's buttons still act at once;
its helmet and headline buttons act as the address's `h=` and `hs=` do (`KW.hooks.fixed`),
outranking the saved choices until the page is opened without them, and the screen, which covers
the bar while open, shows those rows as set by the address. Its quiet scene buttons keep one scene
as `is=` does, over the rotation. Everything chosen on the screen in the demo is saved as in live mode.

**The calls.** `KW.settings.mount({ store, surface, info, time, keep, decorate, realm, served, buy })`, from `main.js`,
builds the screen into `#kws` and `#kws-cue` in `index.html`: `surface` is where the hold is
watched, `info()` gives the status page `{ version, mode, view, last }`, `view` the last valid
file and `last` the last answer, `{ kind, problem, at }`, and `time()` the time the knight's
preview and the Decorate page's decorations are drawn at, the frozen time when `t=` freezes it.
`keep`, given under `dc=` and `null` otherwise, is `{ entry(world), set(world, entry) }`,
which the Decorate page reads and writes in place of the store's keep; `decorate` is the page's
hooks, `{ scene, pick, drag }`, from `ds=`, `dp=` and `dg=`; `realm()` gives the realm in use,
the state file's or the demo's with the address's `rp=`, `ro=` and `rk=` over it, `served()`
whether the page talks to the bundled server, and `buy(order)` posts an order and gives the
answer's status, `0` for none. What the World page, the part pages, the Decorate page and the
status page's world entries show is worked out in `KW.settings.screen`, apart from the drawing, so that
`tests/web/worlds.test.js` and `tests/web/world-mix.test.js` read it. It returns `open(page)`, `close()`, `isOpen()` and
`cue(x, y, q)`. Nothing of the screen is drawn while it is shut, so with it shut and nothing saved
the page looks exactly as before there were settings.

## The address

The hash holds the demo's settings and a set of test hooks. `h=`, `hs=`, `t=`, `kx=`, `pt=`, `pl=`,
the creatures' and the trophies' (`cp=`, `rl=`, `bm=`, `bt=` and `tn=`), `set=`, the Decorate page's (`ds=`, `dp=` and `dg=`), `dc=` and the settings hooks (`wd=`, `bd=`, `arm=`, `sk=`, `hc=`, `hy=`, `tb=`, `pm=`, the gear's `sh=`,
`hm=`, `ps=`, `bo=`, `so=`, `am=`, `hn=`, `lg=`, `ft=` and `bk=`, `mon=`, `ms=`, `mh=`, `mr=`, `pc=`,
`fo=`, `cr=`, `pr=`, `wo=`, `ov=`, `ck=`, `tu=`, `sd=`, `lt=`, `se=`, `oc=`, `sc=`), the season's `sn=` and the sky's (`tod=`, `wx=`, `wn=` and
`wxa=`) also work in live mode, so a shot can drive a live file's weather as well as the demo's. `f=`, `fa=`, `fl=`, `e=`, `sw=`, `dv=`, `st=`, `sm=` and the readings' (`tc=`, `rn=`, `rd=`, `rg=` and `wc=`) act in the demo and do nothing elsewhere, since a wall's readings are its state file's. The
settings hooks, `h=` and `hs=` are the highest of the settings' levels (see [Settings](#settings)):
each outranks this display's saved choices and the state file's defaults while the address holds
it, and a value it does not know is ignored, with a line in the console, so that the next level
down is used.

| Key | Meaning |
|---|---|
| `on=` | active conditions, comma separated, by the contract's id or the short alias (`attack`, `wan`, `sick`, `disk`, `backup`, `pi`, `device`, `cpu`, `mem`, `cpumem`, `strained`, `ssh`, `update`, `plex`, `night`). Under strain (`cpu_hot`) has four: `cpu` (or `cpu_hot`) one machine's CPU, `mem` one machine's memory, bloated, `cpumem` both on one machine, and `strained` several machines; `swap` and `memory_tight` are older names for `mem`. Only the first of the four given shows |
| `is=` | the quiet scene: `auto` for the rotation the settings choose, or `battlement`, `camp`, `house`, `yard`, `smithy` to keep one; in each the knight patrols its stops, and in the smithy it quenches a blade at one of them. The cellar and the court come from conditions, and so does the smithy's anvil and its bellows. A scene that is bought, such as `is=tavern`, is kept only while it is open, owned and not put away; otherwise the rotation plays |
| `h=` | the helmet: `auto` (off in the house and the smithy), `on`, `off`. Without it the settings' helmet indoors chooses between `auto` and `on` |
| `hs=` | the headline size: `s`, `m`, `l`. Without it the settings' headline size |
| `bar=0` | hides the review bar. A tap on the display brings it back, but not on the website's copy |
| `bar=1` | shows the review bar. Only the website's copy needs it, since every other copy shows the bar without `bar=`; with it a tap brings the bar back there too, and the address keeps `bar=1` once the bar is hidden with its own buttons, so that a reload shows it again |
| `bar=dev`, `bar=sky` | shows the review bar's Devices row or its Sky row alone, with a DONE button that sets `bar=0`; the website's Your devices and Sky and weather buttons set its demo frame's hash so. In a window up to 900 wide or 500 tall, or under a finger, the row has larger controls and scrolls within a share of the height. `bar=` is also read on a change of the hash, as `0`, `1` (the whole bar), `dev` or `sky`, and the body's `data-bar` says which is shown |
| `demo=1` | runs the demo loop |
| `t=` | freezes time at that many ms, `t=0` included, for screenshots |
| `e=` | plays an event: `goblin`, `crate`, `feast` |
| `f=` | starts with that many flies, which come at -5000 ms, or at `fa=` |
| `fa=` | when the flies of `f=` come, in ms, such as `fa=600`: with `e=` and time frozen, a fly that comes during the event is the cat's |
| `pc=` | the pet's coat: `calico` or `ginger` |
| `fo=`, `cr=` | the foe of the banned address's event and the critter a blocked advert becomes: `goblin` and `fly`, or a loaded world's by its long name, as `fo=kw.example/foe.drone` |
| `pr=`, `wo=`, `ov=` | the prop set the devices are drawn from, the words and the overlay: `medieval`, or a loaded world's by its long name, as `wo=kw.example/words.neon` |
| `st=` | how many of the demo's three invented streams play, `1` to `3`; without it three |
| `sm=` | the demo's streams as the collector's setting `show` would send them: `names`, `titles` or `count`; without it `names` |
| `sw=1` | starts a swat |
| `kx=` | places the knight, in units of `U`: its patrol starts from there, walking to the scene's first stop |
| `pt=` | with `t=`, starts the knight's patrol that many ms before the frozen time, so that a screenshot shows that moment of it, such as `is=battlement&t=2300&pt=20000`, or with `on=plex` the knight at the television (`pt=3000`); without it the patrol starts at the frozen time, at the scene's first stop |
| `mon=` | the monarch at court: `a` the king, `b` the queen, `c` the monarch who is neither |
| `ms=` | the monarch's skin: the id of one of the base pack's skin swatches, such as `ms=deep` |
| `mh=`, `mr=` | the monarch's hair and robe: the id of one of the base pack's hair swatches and of one of its tabard swatches, such as `mh=silver&mr=teal`. Without them, each monarch's own colours |
| `sc=` | the scene a condition plays in: `<condition>:<scene>`, by the contract's ids, separated by commas, such as `sc=cpu_hot:camp,pi_silent:battlement`. A pair the page cannot act is ignored, with a line in the console |
| `ck=` | the clock: `24`, or `12` for 9:42 with a small PM |
| `tu=` | the temperature's unit: `c` Celsius or `f` Fahrenheit, at the address's level of `display.temperature`. Another value goes to the settings as it is, which ignore it with a line in the console, as for `ck=` |
| `sd=` | Server details: `on` or `off`, at the address's level of `display.server_details` |
| `lt=` | the lightning flash: `on` or `off` |
| `se=` | the seasons: `on` or `off`, at the address's level of `display.seasons`. Off, no season is laid, whatever `sn=` says |
| `oc=` | each season's own switch, at the address's level of `display.season_<id>`: `<season>:<on or off>`, separated by commas, such as `oc=pride:on,halloween:off`. An item that names no season, or neither `on` nor `off`, is ignored, with the line `knightwatcher: oc=pride is ignored: it is not <season>:<on or off>` |
| `sn=` | the season on, in place of the state file's in live mode and of the page's date in the demo: a season, `midwinter`, `halloween`, `anniversary`, `household`, `valentine`, `stpatrick`, `blossom`, `pride`, `solstice`, `harvest` or `bonfire`, with the dates of the one about the page's date, such as `sn=midwinter`, the anniversary and a date of the household's being the page's date alone; or `none` for no season. It answers to the season's own switch, so Pride Month is `sn=pride&oc=pride:on`. The world in use lays it out where its pack gives that season a layout ([world-loading.md](./world-loading.md#the-season)). Without it the demo lays the season on at the sky's clock's date, so with `t=` and no `tod=`, on 3 December 2026, Midwinter. Another value is ignored, with the line `knightwatcher: sn=christmas is ignored: it is not a season or none` |
| `tc=` | the demo's temperature now, in °C: a number from -60 to 60, decimals allowed, such as `tc=7` or `tc=-3.6` |
| `rn=` | the demo's rain on the way, `<kind>:<HH:MM>`, the kind `rain`, `snow` or `sleet`: `rn=sleet:23:00`, or a spell with its end, `rn=rain:21:00-23:00`, up to four separated by commas: `rn=rain:13:00-16:00,rain:21:00-23:00`. Each is a spell on the sky's clock's date, a day later where it has ended by then, so a time without an end means the next such hour after the sky's clock, an hour long. The readout reads the spells at the sky's clock, calm or under a headline, as on a wall: `tod=21:30&wx=cloud&rn=rain:22:00-00:00` is `RAIN 22:00`, `tod=21:30&wx=drizzle` with it `RAIN`, and `tod=22:30&wx=drizzle` with it `RAIN UNTIL 00:00`. A spell after the sky's midnight is not named. The first is also the quiet line's part as given, which shows only in the collector's own line |
| `wc=` | the demo's weather code, a WMO code from 0 to 99, in place of the one the sky's weather stands for: `wc=56`, freezing drizzle. It decides whether something falls now, so whether the readout names what falls (`UNTIL`, or the kind alone) or, with nothing falling, `RAIN LIKELY` or a start |
| `rd=` | the demo's readings as the collector writes them, one to four separated by commas, each 1 to 20 characters: `rd=212W,68%25%20tank`. `tc=`, `rn=` and `rd=` turn the demo's readings on and set what they name, and the Readings group gives the rest while it is on ([The demo's readings](#modes)) |
| `fl=` | the demo's failed sources for the calm screen's third line, `<source>/<what is wrong>` separated by commas: `fl=sonarr/badkey,backup/file`. What is wrong is `nokey`, `badkey`, `config`, `service`, `file`, `reply` or `check` |
| `rg=` | the review bar's Readings group: `1` on, `0` off. A value of `tc=`, `rn=`, `rd=`, `rg=` or `wc=` the page cannot read is ignored with a line in the console, `knightwatcher: readings: tc= "61" in the address is ignored: not a temperature from -60 to 60`, as the sky's are |
| `tod=` | the sky's clock, in the display's local time: `HH:MM`, `HH:MM:SS` or `YYYY-MM-DDTHH:MM[:SS]`, such as `tod=2026-12-03T15:53`. With `t=` it stays there, and without it runs on from there. A time with no date is on the display's date, or on 3 December 2026 with `t=`. The sun times are the state file's when it has them, and otherwise the demo's sun day (sunrise 07:47, sunset 15:53). With `t=` and no `tod=` the sky's clock stands at 22:00 on 3 December 2026, so a shot's moon is the same whatever day it is taken |
| `wx=` | the weather now: `off`, no weather at all, or one of `clear`, `cloud`, `overcast`, `fog`, `drizzle`, `rain`, `heavy_rain`, `sleet`, `snow` and `thunder`. With `tod=` or `wx=` a sky is drawn where the state file has no weather, clear and calm unless the hooks say otherwise |
| `wn=` | the wind: `calm`, `breezy` or `strong`; calm when `wx=` comes without it |
| `wxa=` | the weather before `wx=` and how many minutes ago it changed, `<state>:<minutes>`, decimals allowed: the slow changes and the fade worked out as if that had happened. `wx=clear&wxa=rain:5` is the ground drying under a rainbow, `wx=snow&wxa=cloud:30` snow half settled, and `wxa=rain:0.75` half way through the 90-second fade |
| `set=` | opens the settings screen at load on a page: `world`, `decorate`, `knight`, `monarch`, `pet` (the cast), `display`, `seasons`, `quiet`, `scenes` or `status`, or the Realm entry at its tab, `shop`, `bestiary` or `economy`, while the realm is on, or at [the trophy wall](#the-realm), `wall`, where `dp=` and `dg=` work too. `set=hold` instead shows the cue of the hold seven tenths of the way through, over the knight's head, and leaves it there; for screenshots. A later change of the hash to one holding `set=<page>` opens the screen at that page without a reload, and takes the `set=` out of the hash again, so the same change works each time; the website's Open the settings button sets its demo frame's hash so. `set=hold` does nothing then |
| `ds=` | the scene the Decorate page opens on, by the name `KW.scenes` gives it, such as `set=decorate&ds=cellar`. Without it, or for a scene with no decor places, the page opens on the scene on the wall when that scene has some, and otherwise on the first that has |
| `dp=` | chooses an item on the Decorate page as a tap would, by its long name or its id in the pack of the world in use: an item in the stores, or one placed in the scene shown, such as `ds=camp&dp=horn`; another is ignored |
| `dg=` | holds an item on the Decorate page mid-drag, for screenshots, `<decoration>:<x>,<y>`, the item named as for `dp=` and the point on the scene's grid of 960 by 600: `dg=horn:820,430`. An item placed in the scene shown is lifted from its place, any other from the tray; a point off the grid is off the scene, over the tray: `dg=horn:480,690` |
| `dc=` | the decorations placed, in place of the keep and the world's own layout: `none` places nothing, and `<scene>.<place>:<decoration>`, separated by commas, places exactly those, a decoration by its long name or its id in the pack of the world in use, such as `dc=camp.decor1:horn,yard.decor2:hanging` ([world-loading.md](./world-loading.md#decorations)). The Decorate page then changes what it placed, on this display alone and unsaved |
| `rp=` | the realm's purse, a whole number of crowns, which the tally writes as it writes any purse, laid over the state file's realm or the demo's and turning the realm on: `rp=48100` shows `48,100`. `rp=off` turns that realm off, with what it owns still in place, and takes no `ro=` or `rk=`. Another value is ignored, with the line `knightwatcher: rp=lots is ignored: it is not a whole number of crowns or off` ([The realm](#the-realm)) |
| `ro=` | what the realm owns, in place of the state file's, separated by commas, each decoration or home upgrade by its long name or its id in `kw.medieval`: `ro=birdcage,pennant`, `ro=home.palisade`. What it names is owned from the first state, so an upgrade is drawn at once, with no moment. With `rp=` or alone it turns the realm on as `rp=` does |
| `rk=` | what the knight has placed, in place of the state file's, in the world in use: `<scene>:<place>:<decoration>`, separated by commas, the decoration named as for `ro=`: `rk=camp:decor2:birdcage`. An item without the three is left out, with the line `knightwatcher: rk=camp:birdcage is ignored: it is not <scene>:<place>:<decoration>` |
| `cp=` | holds the creatures of the condition shown at one moment: `<part>:<ms>`, the part `on`, `loop` or `off`, such as `on=attack&cp=loop:700` for the club on the gate, or `cp=on:600`. With `t=` alone a stage shows its loop's first moment. Another value is ignored, with the line `knightwatcher: cp=late is ignored: it is not <on, loop or off>:<ms>` |
| `rl=` | how many rats come for `disk_full`, `1` to `5`, in place of the state file's `fifths` |
| `bm=` | how many creatures the household has met, `0` to `6`, in the bestiary's order, which the lectern's book shows. It turns the realm on as `rp=` does |
| `bt=` | how many trophies are earned, `0` to `13`, in the demo's order. It turns the realm on as `rp=` does |
| `tn=` | the last of the trophies that hang, that many ms into being hung, `0` to `9999`: `is=house&tn=420` is the moment it reaches its nail. It turns the realm on as `rp=` does. Another value is ignored, with the line `knightwatcher: tn=now is ignored: it is not a whole number from 0 to 9999` |
| `dv=` | the demo's list of devices: kinds separated by commas, each followed by `-` for down or `!` for down and alerting, placed by the filling rule. `dv=pi,camera!,camera,machine,vm-,x` fills the pie's place, two high places and three ground places, the third with the plain box. An empty item is an entry the page cannot read. Each device is named after its kind, as the Devices row names them (NAS, Cam, VM, Router, Pi, Cam 2 for a second camera), for `device_down`'s words: `dv=machine!` reads `NAS DOWN`. Without the hook the demo shows the Devices row's set ([The demo's devices](#modes)). With `device_down` on, the knight looks towards the first device that is down and alerts |
| `wd=` | the world: `medieval`, or a loaded world by its long name, such as `wd=kw.example/world.neon`, chosen at the address's level, so that it sets every part the address leaves alone. A hook's value may hold the slash of a long name, as `bd=kw.example/body.courier` or `sk=kw.example/chrome` |
| `bd=` | the knight's build: `a` Classic, `b` Broad or `c` Slim, the base pack's `build.<value>`, or a loaded body by its long name. A page that cannot draw from the base pack draws Classic whatever the hook says |
| `arm=` | the knight's weapon: `one` the base pack's arming sword in one hand and its shield in the other, `two` the greatsword, or any weapon by its contract name: `longsword`, `mace_and_shield`, `crossbow`; or a loaded pack's weapon by its long name, `arm=test.orbit/main.blaster`, which `sh=` may match with a loaded pack's shield by its long name, `sh=test.orbit/off.deflector`. A page that cannot draw from the base pack draws the greatsword whatever the hook says |
| `sh=`, `hm=`, `ps=`, `bo=`, `so=`, `am=`, `hn=`, `lg=`, `ft=`, `bk=` | the knight's gear by its contract value: the shield (`sh=round`), the helmet (`hm=coif`), the plume's style (`ps=feather`), the body (`bo=cuirass`), the shoulders (`so=lames`), the arms (`am=mail`), the hands (`hn=leather`), the legs (`lg=hose`), the feet (`ft=sabatons`) and the back (`bk=cloak`, or `bk=none`); the values are in [state.md](./state.md) |
| `sk=`, `hc=`, `tb=`, `pm=` | the knight's skin, hair colour, tabard and plume: the id of one of the base pack's swatches, such as `sk=deep&hc=black&tb=sable&pm=gold` (the ids are in [library.md](./library.md#the-base-pack)) |
| `hy=` | the knight's hair style: `short`, `tied`, `curls`, `long`, `close` or `buzz`, the base pack's `hair.<value>` |
| `pl=1` | outlines the scene's seven places and names them (`P`, `H1` to `H3`, `G1` to `G3`): the place's box; inside it the class box, the most any kind of the place's class may fill (the pie's from 46 left to 45 right and from 107 above the base to 33 below it, a high place's from 34 left to 32 right and 64 up, a ground place's from 66 left to 56 right and from 117 above the base to 2 below it, format 1.4's), mirrored where the place is flipped; and the base, a white line. The pie's place is white, high places blue and ground places amber, and a place in front of the knight has a broken outline |

`e=` and `sw=1` act 300 ms after the page loads, or before the first frame when `t=` freezes time,
the event then before the flies of `f=`, so that a fly that comes with it is the cat's.
With time frozen the knight never starts a swat alone, so the flies of `f=` hover until `sw=1`
starts one, and the knight's place on its patrol is worked out from the frozen time and `pt=`
alone, the same in every frame: a knight placed away from the first stop by `kx=` stands at the
very start of its walk there, its feet together.

The look hooks (`bd=`, `arm=`, `sk=`, `hc=`, `hy=`, `tb=`, `pm=` and the gear's) take the values the contract gives
the look in [state.md](./state.md) and keep screenshots the same whatever a display has saved; on
the code path they do nothing. A value outside the contract's is ignored, as at every level.

The demo rewrites the hash as its settings change, with the contract's ids in `on=`. It writes
`h=` and `hs=` only when the address named them or the review bar's buttons set them
(`KW.hooks.fixed`), so that a reload keeps the bar's choice and otherwise leaves the settings' in
force, `tod=`, `wx=` and `wn=` while the Sky row sets them, and `rg=1` while its Readings group is
on. A sky hook's value the page does
not know is ignored with a line in the console, `knightwatcher: sky: wx= "hail" in the address is
ignored: not off or a weather the page knows`. `t=` alone freezes the knight's time and leaves the
weather as it is. The test hooks (`t=`, `kx=`, `pt=`, `cp=`, `rl=`, `bm=`, `bt=`, `dv=`, `pl=`, `set=`, `ds=`, `dp=`, `dg=`, `dc=`, `sn=`, the settings hooks, the sky's, `f=`, `fa=`, `e=`, `sw=`, `st=`, `sm=`, and the readings' `tc=`, `rn=`, `rd=` and `wc=`)
are read once when the page loads, and the rewritten hash leaves them out, so they last until the
page is opened again. `set=` and `bar=` are also read on a change of the hash, as the table says. The
demo rewrites the hash with `history.replaceState`, which is no such change.

## The admin page

`admin/` holds the household's admin page: its own HTML, script and stylesheet, served by the
bundled server at `/admin/` and nowhere else, since it needs the server's API
([server.md](./server.md#the-admin-page)). From disk, or from a web server of your own, it says
the admin page is off and why. It loads the same drawing scripts and packs as `index.html`, the
scene compiler, `cat.js`, the base pack and the medieval world's pack among them, in the same
order, without `demo.js` and `main.js`: it runs no display, and uses `KW.knight`, `KW.world`, the
scenes' own `paint()` and `draw()` and `KW.settings` to draw the household look's previews exactly
as every wall draws them. It starts the knight and then the world as `main.js` does, reading the
packs as a deployed wall does, signed unless its own `kw-version` is `dev`, so its previews of the
scenes, the devices in them and the monarchs are drawn from `kw.medieval`, and from code only where
a wall's would be ([world-loading.md](./world-loading.md#when-a-part-throws)). Served, it fetches the downloaded
packs from `../data/packs/`, beside the walls, with `KW.knight.fetchPacks(fetch,
'../')`, adds them to the knight and starts the world again with every text, as a wall does, and
paints its previews again; a field being typed in is left as it is until it is left.
`tests/web/world-loading.test.js` holds its scripts to the walls' own but `demo.js` and `main.js`,
in their order. The server stamps its addresses with the page's version, as the
rest; it works under the same content security policy, from its own address only, with its own
script and stylesheet and no inline script.

It has no checks of its own and no copy of the schema. At start it asks `api/admin/state` whether
it is on and signed in, and shows the sign-in, or "The admin page is off" with the reason; once
signed in it reads the schema from `api/admin/schema`, from which every section, label, help line,
default, range and list of values is taken, and its settings from `api/admin/settings` and
`api/settings`, again every five seconds, and sooner after a change. A field being typed in is
never redrawn under the cursor: news waits until it is left.

The household look lists what every wall's part pages list, from the same rows
(`KW.settings.screen`), resolved by a store of the walls' own settings code over the shared
settings and `config.toml`'s tables: the world as cards, a world chosen clearing the parts set here
as a wall's choice does; then the knight's build, weapon, swatches, hair style, gear, the monarch
and the monarch's colours, the pet and its coat, the foe and the pest, each with every loaded
world's choices after the world's name, the line naming the world's own where a part differs from
it in blue, and the line of a part that cannot be used where it is chosen in amber. An item of
another pack is sent in `look.items` for its slot, and the key's own choice takes it out, in one
change.

The layout is a side rail of ten sections with a count of
what is set there or failing, the collector's pulse, Download config.toml and Sign out in the
header; below 720 pixels one column, with the sections in a sheet. The foot of the rail, the
sheet, and the card shown while signed out or while the page is off each link to the source, as
the status page does: Source code (AGPL-3.0), to `KW.settings.SOURCE`, opened in a new tab. The
`.env` section shows the admin password, then the variables by group, by name and never by value:
the credentials, the host folders, the server's address, port and folder, and the image's release
(`KW_VERSION`). Each row shows where its value
comes from: `config.toml`, `Default`, or `Set here` in gold with what the file or the default holds
and a Reset. A change applies on the click, or on Enter or leaving a field: the page sends it, and
shows it kept when the server keeps it ("Checked by the collector's rules", then "In use by the
collector since" once `state.json` says so), or refused, with the field as typed outlined in red
and the server's words after "Not saved: ". A new device is filled in first and sent whole
by Add to the list. A change to the look, display, quiet scenes, scenes or the realm's rates is
sent to `api/settings`, as a wall's screen sends it. Put everything back, at the foot of the `.env`
section, asks first and says what it clears. It clears the look, display, quiet scenes, scenes and
the realm's rates and leaves the keep, the household's decorations, the wish list and the household's
dates, which are not settings of `config.toml`, and the realm file; the admin page shows nothing of
the three, and Download config.toml has no table for them.

The Realm section, after Scenes, holds the realm from the collector's side. A card shows what the
state file's `realm` section says: the purse, every crown earned, the wage now and today's crowns,
renown with its days on watch and faults fixed, and the items owned, or why there is nothing to
show (a collector from before the realm, the realm off) and the realm's problem when it has one,
which also marks the section in the rail. Then the two switches of `[realm]`, the realm and every
item free to place, set here as the collector's settings are, and the rates of `[economy]`, the
speed first, each from the schema, saved to the shared settings for the household and used by the
collector from its next poll. The last card is the realm file: Download the realm saves the
collector's copy, `knightwatcher-realm-<date>.json`, and waits until the collector has written one,
or, with the realm off, until it is on again;
Restore the realm takes a file chosen on this device and asks once, saying the collector keeps the
realm it replaces as `realm.previous.json`; Reset the realm asks twice, first "Reset the realm? The
purse, renown, every item bought, the trophies and the bestiary are cleared. Download the realm
first to keep them.", then, naming what is lost from the card, "Clear 9,020 crowns, renown 312, 14
items, the trophies and the bestiary for good?" with
Reset for good in the danger style and Cancel focused. A restore the server refuses shows its
problems after "Not saved: ", the collector's own words; one it takes shows "Waiting for the
collector" until the state file's `realm.admin` answers it, then the answer
([server.md](./server.md#the-realm-file)).

The Household display section holds the rows of a wall's Display page, from the headline size to
the seasons, the temperature's unit (Celsius or Fahrenheit) and the Server details switch among them, and then the switch of each
season and holiday from its Seasons page. The household's dates are set on a wall alone. The entries of
`[[sources.json]]` are listed as `config.toml` has them, read only, each by what it is: a check
says the condition it acts as and its words; a reading says what its `show` puts in the quiet
line, `Shows "{value}W" in the quiet line while all is quiet.`, and how often it is read; and one
that is both says the first, then `It also shows "disk {value} C" in the quiet line while all is
quiet.`

`?t=` on its address holds the previews' knights at one moment, for screenshots.

## Deploying

The image holds the collector, the server and a copy of `web/` stamped with its version.
`docker compose up -d` runs the published image, `ghcr.io/knightwatcher-io/knightwatcher`, at the
release `KW_VERSION` in `.env` names (`latest` unless set), pulling it the first time;
`docker compose pull` and `docker compose up -d` again move to a newer one. `docker compose up -d
--build` builds the image from the checkout instead, under the same name, and starts both. The
bundled server serves that copy, stamped at build time by `server/stamp.py` with the same version,
`version.json`, meta tag and `?v=` addresses that `tools/deploy.sh` gives the same files
([server.md](./server.md#what-it-serves)). Open displays reload onto a new image within about five
minutes, as after a deploy. A tree run straight from git builds from the working tree, so build
from a clean export (`git archive`) when other changes are in progress. How a release is tagged and
published is in [development.md](./development.md#releases-and-images).

### The page alone, to a web server of your own

```bash
tools/deploy.sh /path/to/served/folder
```

The tool copies `web/` into the folder the web server serves, leaving the folder's `data/` (where
the collector writes) alone and deleting any other file that `web/` no longer has. It then stamps
the copy, and only the copy, with a version: the first 12 hex characters of a sha256 over the names
and contents of the files of `web/`, in a stable order and leaving `data/` out. It writes
`version.json` as `{"version": "<hash>"}`, sets the `kw-version` meta tag of `index.html` to the
version, and appends `?v=<hash>` to every local script and stylesheet address there, the pack
carriers included, so a new version is fetched under addresses no cache has seen. The stamped copy
is built in a staging folder first, so the served folder never holds an unstamped `index.html`. A
deployed copy's version is not `dev`, so it reads only packs that carry a signature that verifies,
and draws the knight from code when the base pack does not. The admin page under `admin/` is
copied with the rest and is part of the version, but `tools/deploy.sh` stamps `index.html` alone:
the admin page works only behind the bundled server, which stamps it as it loads it. The tool
leaves `data/packs/`, where the downloaded packs lie, alone with the rest of `data/`. The fonts the
stylesheet loads are not stamped. A deploy that changes nothing in `web/` gives the same version
and reloads no open page. The version does not depend on git, so the tool works from an exported
copy too.

It needs bash, rsync and coreutils, and changes nothing under `web/`. Run it against a folder
outside the repository: it refuses `web/`, a folder inside it and any folder that holds it, an
`index.html` whose meta tag it cannot find, and a copy in which a local address was left
unstamped. It exits 2 when it is given no folder and 1 when it refuses or fails. Open displays
reload themselves onto the new version within about five minutes of a deploy that changes
something.

**The page goes first.** When a change touches both the page and the collector, deploy the page
before the collector. A new page reads files from an old collector and from a new one, while an
old page skips what it does not know: a page from before devices ignores `facts.devices` and
`device_down`, so behind a new collector it would show nothing when a watched machine goes down.
A page from before the generic checks skips a `check:<name>` condition in the same way, and shows
the next condition it knows, or the quiet scene.
