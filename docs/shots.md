# The screenshots

For contributors: the regression screenshots of the page, which show a change that should not
alter how the page looks did not. `tools/shots.sh` takes them in a headless Chromium and compares
two sets:

| Mode | Does |
|---|---|
| `take DIR [PATTERN...]` | opens the page from disk once for each of the 562 shots of the main set, with time frozen by the address's `t=` and the page's clock stopped, and writes `DIR/<name>.png` at 960 by 600, or at the size the shot names. Given patterns, shell globs such as `'read-*'`, it takes only the shots whose names match one, and exits 2 when a pattern matches none |
| `compare REF NEW` | decodes each pair of PNGs by name and counts the pixels that differ, every one, the clock's included; `CLOCK_MASK=1` leaves out the top right corner, for a set taken before the clock was stopped; a pair of different sizes, or one missing or unreadable, is a failure |
| `worlds DIR` | copies `web/` to a folder of its own outside the repository, adds the test world's carrier, takes the 47 shots of the worlds' set from that copy (7 `worldmix-`, 40 `orbit-`), puts the test world's copy of format 1.2 behind the same carrier, takes the 32 `orbit-fire-` shots, and removes the copy |
| `compare-worlds REF NEW` | compares two sets that `worlds` took |
| `site` | writes the website's pictures, `site/img/`, from the 31 shots of `SITE_SHOTS` ([The website's pictures](#the-websites-pictures)) |

`take`, `worlds` and `site` need `CHROME`, the path of a headless Chromium, and `PAGE` names another
copy of the page for `take` to shoot, such as one kept outside the repository; `take` shoots a copy of
that page's folder with `tools/shots-clock.js` put before its scripts, and a page with no
`js/draw.js` script line to put it before is shot as it is, with the real clock. `HASH_EXTRA`, when
set, is added to the end of every address `take` opens, such as `&dc=none` for the set with nothing
placed in the scenes' decor places ([The decorations](#the-decorations)). The comparison needs
`python3`, and `site` needs `node`. The script runs itself inside the ceiling of `tools/capped.sh`
unless `KW_CAPPED`, which the wrapper exports with or without a systemd user session, says it
already is ([development.md](./development.md#checks)). It exits 2 on a wrong mode or a missing
`CHROME`. `take`, `worlds` and `site` exit 1 when the browser wrote no file for a shot, naming each such
shot after taking the rest; a file left from an earlier run does not count, since each is removed
before its shot is taken. `compare` exits 1 when any pair differs or is missing. Each shot is a line
of `SHOTS` or `WORLD_SHOTS` in the script: `name|address hash`, with `|width,height` after it for
another size.

## Taking and comparing them


The regression screenshots, with `CHROME` pointing at a headless Chromium. Take a reference set
before a change and a result set after it, both outside the repository, then compare them. The
comparison counts every pixel: `take` stops the page's clock, so the digits do not change with the
minute. A reference taken before that, with the real clock, is compared with `CLOCK_MASK=1`, and the
clock is then left out ([Against an older reference](#against-an-older-reference)).

```bash
CHROME=/path/to/chrome-headless-shell tools/shots.sh take /tmp/kw-ref
CHROME=/path/to/chrome-headless-shell tools/shots.sh take /tmp/kw-new
tools/shots.sh compare /tmp/kw-ref /tmp/kw-new
```

Besides the scenes and states, the set shoots devices: the camp with two cameras and four
devices, a camera and a machine down and one device with no place left (`devices-camp`), the court
with the same mix (`devices-court`), `device_down` in the camp (`device-down`) and the yard's places
outlined (`places-yard`).

The other shots vary their devices, so that the set does not show the Pi everywhere. A shot with
no `dv=` shows the demo's own set: a NAS and a camera, with the pie's place empty
([The demo's devices](./display.md#modes)). The shots of `pi_silent` (`on-pi`,
`scene-pi-battlement`, `ref-camp-pi`, and `orbit-pi` in the worlds' set) show that set with the
Pi put in the pie's place, its dish empty. The rest take one of five sets named at the top of
`SHOTS`, through `dv=`:

| Set | Devices | Shots |
|---|---|---|
| `PI` | the Pi alone, where the pie is the point | `on-night` and the smithy's quench, which walks past the pie (`is-smithy-forge`, `is-smithy-steam`, `is-smithy-look`) |
| `PI_MIX` | the Pi, a camera and a machine | `is-house`, `on-update`, `season-<scene>` |
| `CAMS` | three cameras, every high place, and a VM | `is-camp`, `on-disk`, `season-off` |
| `LAB` | two machines and a VM, every ground place, and a camera | `is-yard`, `on-wan`, `on-ssh` |
| `SPARE` | a camera and a router alone | `on-backup`, `on-cpu`, `on-many`, `mon-b` |

The shots of devices above, `goblin-camp-g3`, the two smithy shots with every place filled and the
`ref-` shots of devices (below) keep their own lists, the Pi among them. A change to devices that
leaves the demo's own set alone leaves every shot with a `dv=` and no `device_down` byte for byte
the same; a change to the demo's own set changes every shot without one.

The seven `goblin-` shots play the goblin's event with the greatsword: on the battlement as it
rises over the wall (`goblin-rise`), at the hit (`goblin-bonk`, 1657 ms) and in the puff
(`goblin-poof`); at the camp as it comes out of its hole (`goblin-camp-rise`), at the hit
(`goblin-camp-bonk`, 1661 ms) and in the puff (`goblin-camp-poof`); and at the camp with three
devices on the ground, which it stands clear of, as it pulls a face (`goblin-camp-g3`). At the hit
the goblin still holds its brace, squashed, as it does for 16 ms after a blade's blow.

The nine `arm-` shots draw the arming sword and the heater shield (`arm=one`): the quiet battlement
(`arm-battlement`), the yard's hot training (`on=cpu`) mid-swing (`arm-yard`), the attack
(`arm-attack`), the house with the sword on the pegs and the shield on the wall (`arm-house`), the
smithy with the sword on the anvil and the shield on the wall (`arm-update`), the swat to the left
at the moment the sword passes in front of the shield (`arm-swat-left`), the cellar with the
crate carried against the chest, at the largest headline (`arm-disk`), and the goblin a
2 ms after the hit on the battlement (`arm-goblin-bonk`, hit at 1702 ms) and at the camp,
with the blade over the shield (`arm-goblin-camp-bonk`, hit at 1710 ms), the sword's tapered point
on the pot. Every other shot but `settings-look` has no `arm=`, so a change to the one-handed look leaves them
byte for byte the same. A copy of the page from before the hook draws the greatsword in the `arm-`
shots, so against such a reference those differ and the rest compare as usual.

The eleven settings shots, after the `look-` shots, show the settings. `settings-knight`,
`settings-monarch`, `settings-display`, `settings-quiet` and `settings-status` open the screen
(`set=`) on each page over the battlement; `settings-hold` shows the hold's cue; `settings-look` the
knight's page with a look of the hooks', the sword and shield, tan skin, blonde curls, a forest
tabard and a gold plume; `settings-tablet` the knight's page at the tablet's 1480 by 924 (an entry
may name a size after a second `|`, and the comparison with `CLOCK_MASK=1` scales the clock's mask with the shot);
`settings-monarch-skin` the monarch's page with monarch B in the deep skin; `clock-12` the 12-hour
clock (`ck=12`), whose digits are as stopped as the rest of the clock's; and `mon-skin`
the court with monarch C in the brown skin (`ms=brown`). Against a reference from before the
settings these eleven are missing and the rest compare as usual.

The twenty-two `read-` shots, between `clock-12` and `mon-skin`, show the readings: the readout of
the temperature and the rain under the clock, calm and beside a headline, and the calm screen's lines, from the demo's
hooks (`tc=` the temperature in degrees Celsius, `rn=` rain on the way, `rd=` the household's
readings, `tu=` the unit, `fl=` the sources that have failed). They are taken at 640 by 400 unless
they name a size. With no sky the demo's readings are a clear night on 3 December, at the stopped
clock's 22:46, and an `rn=` with no end is the next such hour: `rn=rain:18:00` is after midnight,
so the readout gives the temperature alone, and `rn=rain:23:00` is still ahead, so the readout says
`RAIN 23:00`. With no sky there are no sun times, so the day line is the date alone.

| Shot | Shows |
|---|---|
| `read-quiet` | the camp, all quiet: `THU 3 DEC`, `212W · 68% tank` and `7°` under the clock |
| `read-quiet-f` | the battlement in Fahrenheit (`tu=f`, `tc=-3.6`): `26°` and the date |
| `read-quiet-12` | the 12-hour clock, with one reading: `THU 3 DEC` and `212W` |
| `read-failed` | the battlement at 960 by 600, a key refused: `Sonarr: key refused` on the third line |
| `read-failed-turn` | the camp, the second of two failed sources, whose turn it is at 10.3 seconds: `Stream server: service down` on the third line |
| `read-snow-day` | the yard at noon in snow before the forecast's spell of 16:00: `-2° · SNOW`, what falls with no time and never the start, `THU 3 DEC · SUNSET 15:53` and `212W` |
| `read-sleet-night` | the battlement at night in sleet before the forecast's spell of 23:00: `1° · SLEET`, the date with the next sunrise, and the reading |
| `read-work-s`, `read-work-m`, `read-work-l-12` | at work under each size of headline, the large one with the 12-hour clock: `7° · RAIN 23:00`, and `7° · RAIN 11:00 PM` |
| `read-work-spell` | the longest readout, during a spell of sleet under the large headline on the 12-hour clock: `1° · SLEET UNTIL 11:30 PM` beside `UPDATING`, which keeps its size |
| `read-stream`, `read-day-stream` | streaming, a quiet-level condition, by night (`8° · SNOW 23:00`) and by day (`9° · RAIN 18:00`) |
| `read-sleep` | the night, dimmed, with no headline: the date, and `-2° · SLEET 23:00` under the clock as on any calm screen |
| `read-rain-alone` | no temperature: `RAIN 23:00` alone |
| `read-warn`, `read-crit` | a warning and a critical condition: no readout |
| `read-long-tablet`, `read-long-small`, `read-long-43` | a readings line with a second reading of `21.53°C loft`, at the tablet's 1480 by 924, at 640 by 400 and at 640 by 480, where the box holds fewest |
| `read-tablet` | the corner at work at the tablet's size |
| `read-bar` | the review bar's Readings group on (`rg=1`), at 960 by 600, in the yard at noon in snow: the invented spell under way, `SNOW UNTIL 14:00` |

`tools/shots.sh take DIR 'read-*'` takes these alone. Against a reference from before the
readings they are missing, and every shot whose quiet line shows differs in it, the backup now
before the containers (`backup 03:12 · 29 up`), the settings shots too, where the line shows
faintly behind the screen. At 4:3 (`ref-43-` and `orbit-deck-43`) the line, now fitted to its box,
drops the adverts' part where the box cut it with an ellipsis. `settings-display` also differs in
the Display page's Temperature row, and the rest compare as usual.

The fifteen `calm-` shots, after `read-bar`, show the calm screen
([display.md](./display.md#the-calm-screen)), each case at 960 by 600 on 3 December at the sky's
clock of `tod=`, the lines, the readout and the readings from the demo's hooks (`rn=` with ends,
`wc=` a weather code, `sd=` Server details). No line words the weather now or the wind:

| Shot | Shows |
|---|---|
| `calm-full` | rain now until 16:00 with more at 21:00, which is not named until the first has ended, a strong wind the sky draws and no line words, and two readings: `THU 3 DEC · SUNSET 15:53`, `212W · 68% tank` and `7° · RAIN UNTIL 16:00` under the clock |
| `calm-full-1400`, `calm-full-43`, `calm-full-upright`, `calm-full-phone` | the same at 1400 by 600, at 1024 by 768, upright at 800 by 1280, and on a phone at 390 by 844, the lines over the clock; every line whole at each size |
| `calm-full-12` | the same on the 12-hour clock: `SUNSET 3:53 PM` and `7° · RAIN UNTIL 4:00 PM` |
| `calm-dry-rain` | dry with rain on the way: `8° · RAIN 18:00` |
| `calm-sunny` | a clear day with no rain: `9°` alone under the clock |
| `calm-no-weather` | no weather: `THU 3 DEC` alone, and no readout |
| `calm-failing` | the weather service failing: the last reading's lines and readout, `Weather: service down` third |
| `calm-failed-long` | failed for more than two hours: the date and the sunset, `Weather: service down`, and no readout |
| `calm-key` | a key refused: `Sonarr: key refused` third |
| `calm-server` | Server details on: `ALL QUIET · backup 03:12 · 29 up · 4,812 ads slain` third |
| `calm-readings-long` | a reading of 20 characters, `12345.6 kWh exported`, beside the longest readout, `1° · SLEET UNTIL 11:30 PM` on the 12-hour clock during a spell, whose wide corner leaves the lines 39 characters, so the second reading gives way |
| `calm-night` | the night at 02:10, dimmed, with no headline: `THU 3 DEC · SUNRISE 07:47` and `-2°`, the knight asleep |

`tools/shots.sh take DIR 'calm-*'` takes these alone. Against a reference from before the calm
screen they are missing, and every shot whose quiet line showed differs in its lines, the settings
shots too, where the lines show faintly behind the screen. Taken from copies of both pages whose
`display.css` hides the calm lines' boxes (`.calm`), 513 of the 525 match byte for byte: the nine
of the night alone differ, which lost its headline (`on-night`, `bd-b-on-night`, `bd-c-on-night`,
`free-night-long`, `cat-ginger-night`, `cat-night-pounce`, `sky-asleep-dawn`,
`sky-asleep-night-rain` and `read-sleep`), and so do `settings-display`, with its Server details
row, and `settings-status` and `settings-status-world`, with the Status page's Server entry.

Against a reference from before the weather line went, `calm-longest` and `calm-longest-12` are
missing, and a shot whose calm screen showed the weather, readings or rain under the clock differs
in its lines and its readout: the date now heads the first line, the readings have the second, and
the readout carries the rain on the calm screen too. A shot with a headline over the calm screen
compares as before.

The eleven shots after them show the monarch's colours and the scenes chosen per condition.
`settings-monarch-colours` is the monarch's page at the tablet's size, where the Hair colour and
Robe rows show, with monarch C in auburn hair and a teal robe (`mh=`, `mr=`); `mon-a-colours`,
`mon-b-colours` and `mon-c-colours` put each monarch at court in a hair and a robe of the hooks',
and `mon-a-colours-tan`, `mon-b-colours-deep` and `mon-c-colours-fair` in another pair on another
skin. `settings-scenes` opens the Scenes page, and `settings-scenes-tablet` the same at the
tablet's size with the attack set to the camp by the address (`sc=`); `scene-cpu-camp` shows
running hot at the camp, and `scene-pi-battlement` the empty dish stared at from the battlement.

Four shots after them show Under strain, beside `on-cpu` (one machine's CPU, `HOST CPU 96%`) and
`on-swap` (`on=swap`, the older name of `on=mem`: one machine's memory, `NAS MEMORY 93%`, the knight
bloated as it trains in the yard): both resources on one machine (`strain-cpumem`,
`NAS UNDER STRAIN`), several machines (`strain-several`, `3 UNDER STRAIN`), and memory under strain
bloated at the camp (`strain-mem-camp`, `sc=cpu_hot:camp`) and at the smithy's bellows
(`strain-mem-smithy`, `sc=cpu_hot:smithy`, 240 ms).
Against a reference from before these, the eight settings shots that show the rail differ in it
(the Scenes entry), `settings-monarch` and `settings-monarch-skin` also in the rows below the skin
tones, these eleven are missing, and the rest compare as usual.

Ten shots show the smithy's three acts. `update-strike` is the hammer's face on the blade 4 ms
into the blow (`t=2804`), with the sparks and the eyes shut, and `bd-b-update-strike` and
`bd-c-update-strike` the same on Broad and Slim, the face on the same spot of the blade. The quench
plays in the smithy as a quiet scene (`is=smithy`), at its stop of the patrol, which begins 16.8 s
in (`pt=`, the stop's moment plus 16 800): the blank heating in the fire at the forge
(`is-smithy-forge`, 600 ms into the loop), plunged into the barrel in a burst of steam with the
eyes shut (`is-smithy-steam`, 5950) and held up to be looked over, the glint on it and a smile
(`is-smithy-look`, 8800); and with a device in every place at the forge (`is-smithy-forge-devices`,
the head over the owls in `h1` and `h2` and the boot's toe at the left end of `g3`'s rest) and at
the barrel (`is-smithy-barrel-devices`, 6600), the overlaps [page.md](./page.md#devices) accepts. The
bellows pressed while the CPU runs hot, the forge flared (`cpu-smithy`, `sc=cpu_hot:smithy`,
240 ms), with the greatsword on the anvil and with the arming sword there and the shield on the wall
(`arm-cpu-smithy`). Each moment is away from a blink. Against a reference from before the three
acts they are missing.

Twenty-three shots show the patrol, the television and the devices at rest. The patrol, with `pt=`
saying how long it has been going: the knight walking from its first stop to the second on the
battlement (`patrol-battlement-walk`, the side-step half way through a step), at the camp's second
stop (`patrol-camp-look`), in the yard walking from the dummy to the door (`patrol-yard-walk`) and
yawning by the stool in the house, in front of the helmet on it (`patrol-house-yawn`). The
television while something streams, the knight watching it after the walk to it (`pt=3000`): on
the battlement, at the camp, in the yard, in the smithy, where it watches from the anvil, and in the
house, on its own table (`tv-battlement`, `tv-camp`, `tv-yard`, `tv-smithy`, `tv-house`); on the
battlement walking back to the first stop as the visit ends (`tv-battlement-walk`); on its crate
behind the cellar's crates with the disk full (`tv-cellar`) and at court (`tv-court`). A stream at
night, the knight asleep in the house with the set playing and its light over the dark room, at two
moments of the light's slow swell (`night-tv`, `night-tv-dim`). The devices at rest: the crystal,
the flask and the chest up and down at the camp (`rest-camp-up`, `rest-camp-down`), up in the yard
with the places outlined, the ground class box of format 1.4 among them (`rest-yard-places`), and
down in the smithy, the chest at `g3` before the bellows (`rest-smithy-down`). The goblin and the
crate with the set on, drawn in front of it: the goblin climbing in at the camp and on the
battlement (`tv-camp-goblin`, `tv-battlement-goblin`), bonked at the camp (`tv-camp-goblin-bonk`),
and the crate landed at the camp and in the yard (`tv-camp-crate`, `tv-yard-crate`). Against a
reference from before the patrol they are missing.

The seven `look-` shots choose free options with the look hooks: deep skin with black curls, a
sable tabard and a gold plume on the battlement, helm off (`look-deep-curls`); fair skin with
auburn hair tied back, a wine tabard and the sword and shield in the yard, helm off
(`look-fair-tied`), and the same with the helm on, the tail showing below it, and a white plume
(`look-tied-helmet`); golden skin with blonde hair, a teal tabard, the shield on the house's wall
and a royal blue plume on the helmet on the stool (`look-house`); a sick face in bed on the deep
skin, with dark brown hair tied back (`look-sick-deep`); a hot face on the brown skin with silver
curls in the yard (`look-hot-brown`); and the wide eyes of WAN down on the brown skin with brown
hair, whose brows draw the dark edge (`look-brows`). Every other shot but `settings-look` uses no look hook but
`arm=`, so against a copy of the page from before the hooks only these seven differ.

The 56 `bd-` shots follow, 28 for Broad (`bd-b-`, `bd=b`) and 28 for Slim (`bd-c-`, `bd=c`): the
four quiet scenes with the knight standing (`is-`); the attack, memory under strain (bloated as it
trains), the cellar's crate carried, the smithy's hammering, asleep in bed, the sick tint in bed, the hot tint in the yard
and the court (`on-`); the stance with the sword and shield (`arm-battlement`); the swat on the
battlement, which is the swing, with each weapon (`swing-two-`, `swing-one-`), both ways at the
wind-up (q .3), mid cut (q .42) and the cut's end (q .55); the goblin about each weapon's hit on
that build (`goblin-bonk` at 1660 and 1657 ms, 1 and 2 ms after the greatsword's hits of 1659 and
1655, the goblin still braced; `arm-goblin-bonk` at 1708 and 1700, after the arming sword's hits
of 1706 and 1698);
and the settings screen's knight page with the build chosen (`settings-knight`), the build chosen by
the address's `bd=` hook. No other shot has `bd=`, so they change nothing else in a comparison, and
against a reference from before them they are missing.  The 62 `ref-` shots follow the builds'
shots. They are the reference for moving the scenes into pack data, taken with the call records of
`tests/web/scenes.test.js`, and show each state of a scene that no shot above shows: each condition
in each scene that can act it, chosen with `sc=` or played in a quiet scene with `is=`
(`ref-battlement-backup` to `ref-cellar-cpu`, seventeen); the helmet on in the house
(`ref-house-helm-on`); the smithy with the hammer raised (`ref-smithy-lift`); the yard's dummy
struck, its straw flying (`ref-yard-struck`); each monarch in each skin no shot above shows
(`ref-mon-`, fourteen); the devices in all seven places, all up and all gone and alerting, in every
scene (`ref-devices-up-` and `ref-devices-gone-`); and every scene at 1400 by 600 (`ref-wide-`) and
at 960 by 720, a 4:3 screen (`ref-43-`), the only shots of a scene out to edges beyond the grid's.
Against a reference from before them they are missing. At 4:3 the clock is larger for the width, and
the left edge of its first digit, from x 728, lies outside the mask of `CLOCK_MASK=1`, which starts
at 740; so a masked comparison of a reference taken with the real clock and a result taken either
side of 10:00, 20:00 or midnight differs in the `ref-43-` shots there.

The 34 `free-` shots after them show the base pack's free items of 1.4.0, chosen with `arm=`
(`longsword`, `mace_and_shield`) and the gear's hooks (`sh=`, `hm=`, `ps=`, `bo=`, `so=`, `am=`,
`hn=`, `lg=`, `ft=`, `bk=`): the longsword standing and in the swat both ways; the mace with the
round shield, in the attack and the swat to the left with the kite shield; the kite shield in the
yard and the round in the swat to the left with the arming sword; the mace's head hot on the
smithy's anvil; the house with the kettle hat and its feather, the mail coif and the bascinet on
the stool and each weapon and shield at rest; three whole looks, one per new helmet, on the
battlement, at the camp and in the yard; the long hair and the close crop, the long hair under the
bascinet and on the sleeper's pillow; the long cloak in the attack, the short cape with the
cellar's crate and the breastplate and cloak in the bloat; whole looks, the swat and the attack and
the new hair on Broad (`free-bd-b-`) and Slim (`free-bd-c-`); and the settings screen's knight
page at 1480 by 2800 with every row in view, as the defaults leave it (the shield greyed beside the
greatsword), with the mail coif and the long cloak (the plume's style greyed, its colour live for
the cloak), and with a whole new look on Broad and on Slim. Against a reference from before them
they are missing. Against a reference from base pack 1.3.0 the six settings shots of the knight's
page and of the status differ too: the weapon and hair style rows gained choices, and the status
names the base pack's version and whether it is signed.

The 17 `free-crossbow-` shots after them show the base pack's crossbow of 1.5.0, the weapon that
fires, chosen with `arm=crossbow`: standing on the battlement; the swat by shot (`f=6&sw=1`), a
bolt's burst at a fly on the right (1 090), the turn across the body (1 230) and a shot to the left
(1 690); practice from 300 short of the dummy (`kx=82`) with the bolt in flight (490) and the dummy
struck (560); the goblin on the battlement with the watcher stepping back (500), the bolt in flight
(1 440) and the hit (1 470), and the bolt in flight at the camp (1 440); the attack aimed; the
crossbow on the house's pegs and across the smithy's anvil, cold; slung across the back in the
cellar; the swat to the left on Broad and the attack on Slim; and the settings screen's knight page
at 1480 by 2800 with the crossbow chosen and the shield greyed beside it. Against a reference from
before the crossbow they are missing.

The four shots after them show the worlds. `settings-world` opens the World page over the
battlement with nothing set, and `settings-world-tablet` the same over the camp at the tablet's
size; `settings-world-changed` has the weapon and the tabard the address changes from the world
(`arm=one`, `tb=forest`), each beside the world's own, under a card that still shows the world as it
comes; and `settings-status-world` is the status page at the tablet's size, whose World, Parts and
Fallbacks entries show that tabard and a full disk asked for in the camp, which cannot act it
(`sc=disk_full:camp`). Against a reference from before worlds these four are missing, and every
settings shot that shows the rail differs in it, where World was added first; `settings-status`
differs in its entries too, where the Knight entry gave way to World, Parts and Fallbacks.

The nine shots after them show the Decorate page ([display.md](./display.md#the-settings-screen)),
over the battlement, each with the world's own layout:

- `settings-decorate`, `settings-decorate-tablet` and `settings-decorate-desktop`: the camp
  (`set=decorate&ds=camp`), its horn up and its second place free, at 960 by 600, 1480 by 924 and
  1920 by 1080;
- `settings-decorate-chosen` and `settings-decorate-chosen-small`: the wall hanging chosen from the
  stores in the cellar (`ds=cellar&dp=hanging`), the cellar's hang place lit and its shelf dimmed,
  at 1480 by 924 and 960 by 600;
- `settings-decorate-picked`: the camp's horn chosen where it hangs (`dp=horn`), PUT AWAY in the
  tray's label's place, at 1920 by 1080;
- `settings-decorate-drag`, `settings-decorate-drag-tablet` and `settings-decorate-drag-desktop`:
  mid-drag (`dg=<decoration>:<x>,<y>`, a point on the grid): the horn lifted off the camp and over
  the tray, which lights (`dg=horn:480,690`, at 960 by 600); the horn over the camp's free place,
  shown there at six tenths (`dg=horn:820,430`, at 1480 by 924); and the candlestick from the tray
  over the cellar's shelf, the hang place dimmed (`ds=cellar&dg=candle:300,230`, at 1920 by 1080).

The line a choice shows over the scene lasts four seconds of the page's time, which `t=` freezes,
so the chosen and picked shots keep it.

Against a reference from before parts could be mixed across worlds, every settings shot that shows
the rail differs in it, where the pet's page became "The cast"; the cat's settings shots
(`cat-settings-`) show the cast's page, with the foe and the pest under the pet; and each settings
shot whose address changes a part from the world shows that row's blue mark and line
(`settings-look`, `settings-monarch-skin`, `settings-monarch-colours`, `settings-scenes-tablet`,
the `bd-` and `free-settings-` shots of the knight's page), which moves the rows under it down.

`tools/shots.sh worlds DIR` takes the `worldmix-` shots: the settings screen with the test world
loaded beside the medieval one, from a copy of `web/` it makes outside the repository with the test
world's carrier added, and removes ([tests.md](./tests.md#the-test-world)), all at the
tablet's size but the last. `worldmix-knight` is the knight's page with the test world's body and
chrome skin chosen by the address, each row with the test world's choices after ORBIT and the two
rows marked as changed from the medieval world; `worldmix-knight-orbit` has the test world in use
with the open helm and a wine tabard over it, its choices first and the medieval world's after
MEDIEVAL; `worldmix-monarch` seats its Captain on the medieval throne, the rail and the row calling
it the patron and its colours greyed, since it binds none; `worldmix-cast` is the cast's page in the
test world, its drone at home on the Deck; `worldmix-scenes` gives the WAN going down the Deck, a
condition only the battlement acts in the medieval world; `worldmix-world` is the World page with
the open helm changed from the test world's dome; and `worldmix-knight-small` is the first at 960
by 600. `tools/shots.sh compare-worlds` compares two such sets.

The same run takes the 40 `orbit-` shots of the wall with the test world loaded. With the test world
chosen whole (`wd=test.orbit/world.orbit`): the Deck while all is quiet, at 1400 by 600 and at 4:3
too; its devices, the VM and the plain box drawn from the medieval world's set, on the Deck and on
the Bridge; each condition the Deck acts; the Airlock running hot; the Bridge with the Captain
talking while a shell is open (`orbit-ssh`, 3 450) and the workbench while updating; the moths
swatted (`orbit-swat`); Glitch out of the Deck's floor at its rise, at the pry bar's hit at 1 682 and
in the poof; the crate and the feast; the drone on the Bridge sitting up (12 500), at the top of the
leap 40 ms before it meets the moth at 15 910, and pleased; and on the Deck for a moth that came with
Glitch, at 22 406. Then the medieval world with the test world's parts (`orbit-mix-`): the Unit in
chrome and panels at the battlement, and with the sword and shield in the yard; Glitch over the
battlement's wall (`fo=`, hit at 1 668); the moths swatted (`cr=`); the Captain on the throne; the
Airlock and the Deck for a condition (`sc=`); the test world's words and overlay over the camp and
under a warning (`wo=`, `ov=`); and its devices in the camp's places (`pr=`). Last, the test world
with medieval parts (`orbit-swap-`): the goblin out of the Deck's floor and the Classic build in the
knight's own colours.

The same run then puts the test world's copy of format 1.2 in place of its 1.1 file, behind the
same carrier (the two share an id, so one or the other is loaded), and takes the 32 `orbit-fire-`
shots of the acts with a weapon that fires. The copy's world carries the blaster with the deflector;
`arm=` and `sh=` with a long name choose the blaster and the deflector, or the prod, in the medieval
world ([display.md](./display.md#the-address)). In the test world: the Deck while all is quiet; the
swat by shot (`f=6&sw=1`) with a bolt in flight on the right (1 090), the turn across the body with
the shield lifted (1 230) and a bolt on the left (1 690); Glitch shot from range, the watcher
stepping back while it climbs (450), aimed just before the shot (1 395), the bolt in flight
(1 440), the hit (1 500) and the return with the shield lifted (1 760); the attack aimed; and the
blaster holstered on a full disk. Glitch fires too, from 1 350: from 1 230 it stands in its `aim`
pose, and in the shots at 1 395 and 1 440 its tracer and the watcher's wide eyes show beside the
watcher's own bolt. In the medieval world with the blaster: practice from 300 short
of the dummy (`kx=82`) with the bolt in flight (490) and the dummy struck with the burst (560), the
same running hot (2 600); the goblin with the watcher stepping back (500), the bolt (1 440) and
the hit (1 490); the blaster on the house's pegs, spaced from its barrel; on the anvil with no hot
tip; and holstered in the cellar. With the prod, which is both: the swat swung (470); the goblin
within its blade's reach bonked (1 660) and, with the watcher placed beyond it (`kx=152`), shot
with the beam (1 420); practice by beam (470); its blade's hot tip on the anvil; and slung across
the back in the cellar. Last, Glitch's own shot at 1 370, its tracer drawn and the watcher's eyes
wide: stopped at the deflector with the spark (`orbit-fire-glitch-fire`); missing over the head
with the prod, which carries no shield (`-miss`); in the medieval battlement (`fo=`), stopped at the
heater shield of the arming sword (`-heater`), missing over the greatsword's knight
(`-overhead`) and over the knight with the base pack's crossbow, who carries no shield
(`-crossbow`); and with the watcher placed left of the Deck's foe zone (`kx=40`), so that Glitch
stands on the right, missing overhead with the deflector carried, the known limit (`-right`). A
reference from before the acts that fire has none of these, and the comparison reports them
missing; every other shot is the same, since the shots before them choose no weapon that fires.
Against a
reference from before Glitch fired, three shots differ: `orbit-fire-glitch-aim` (1 395) and
`-shot` (1 440), by Glitch's aim pose, its tracer and spark and the watcher's wide eyes, and `-hit`
(1 500) by the eyes alone, which are wide until 1 550. `-step` (450) and `-return` (1 760) are the
same, and the five Glitch shots at 1 370 are missing. Against a reference from before the crossbow
`orbit-fire-glitch-crossbow` is missing.

The 28 `cat-` shots show the mouser cat. Every shot above shows it resting at its
spot in its calico coat; these show it in the ginger coat (`pc=ginger`) at each of its eight spots
(`cat-ginger-`), and catching. One fly (`f=1`) in the house (`is=house`) while streaming comes at -5000 ms and
buzzes until 13 730: the cat looks up at a fly that comes at 0 (`cat-house-notice`, `fa=0`), sits
up alert as the fly comes down (`cat-house-alert`, 12 500), stalks (`cat-house-stalk`, 14 500), is
at the top of the leap 40 ms before its paw meets the fly at 15 910 (`cat-house-pounce`, in ginger
too), lands with the fly in the poof (`cat-house-poof`), is pleased (`cat-house-pleased`) and walks
back (`cat-house-walk`). The same leap is shot at the foot of the bed at night, dimmed
(`cat-night-pounce`), on the smithy's forge ledge and on the court's dais step. A fly that comes
with the goblin at 600 ms (`e=goblin&f=1&fa=600`) is the cat's, since the knight is busy: the cat
looks up at it with the goblin on the wall (`cat-goblin-notice`), and leaps for it at 22 406, long
after the goblin has gone, on the battlement, at the camp and, with the crate, in the yard. Five
flies in the house leave three on screen (`cat-house-three`), and the cellar, a warning, has none
(`cat-cellar-none`). The settings screen's cast page (`set=pet`) shows at 960 by 600 and at the tablet's size,
in calico and in ginger (`cat-settings-`). A copy of the page from before the cat ignores `pc=`
and `fa=` and draws no cat, so against it every shot differs: a scene by the cat's 2 756 pixels at
the most where it rests (the curl), the `cat-` shots more, and the settings shots in the rail too,
where the pet's page was added, which on a small window now has its entries 48 pixels tall and 6
apart, so that eight fit.

The nine `streams-` shots show the streams, with the demo's three invented
streams (`st=` how many play, `sm=` the collector's setting `show`). In the house, at the medium
headline: three streams on the first (`streams-three-1`, `t=2300`) and the second
(`streams-three-2`, `t=10300`), since the line takes each for eight seconds by the clock; one
stream, with no `1 of 1` (`streams-one`); the titles alone (`streams-titles`, on the second); and
the count alone (`streams-count`, `3 streams`). Under a full disk and running hot with two streams
the badge `2 STREAMING` stands beside `+1 MORE` at each headline size (`streams-badge-s`, `-m` and
`-l`), and alone at court (`streams-badge-court`). Against a reference from before the streams'
sessions these nine are missing, and the nine shots that show streaming differ in their words:
`on-plex`, whose headline was `NOW SHOWING`, and the eight `cat-house-` shots, where the line now
names whoever watches and moves on to the next stream by the frozen time.

The 65 `sky-` shots that end the set show the sky, the weather, the light and the shadows. Each
freezes time at 0 and sets the sky with the address's hooks ([display.md](./display.md#the-address)):
`tod=` on 3 December 2026, the demo's sun day (sunrise 07:47, sunset 15:53), `wx=` and `wn=`. The
other shots name no sky, so they show the night every wall draws with no weather, the moon in its
scene's own place and in its phase of 3 December 2026. The `sky-` shots:

- `sky-phase-<scene>-<phase>`: the battlement, the camp, the yard and the house at dawn (07:47),
  by day (12:00), at dusk (15:53) and at night (22:00), clear and calm, 16 shots;
- `sky-wx-battlement-<state>-noon` and `-night`: each of the ten weather states at 12:00 and at
  22:00, calm, 20 shots;
- `sky-wind-camp-<wind>`: rain at noon in each wind, the trees and the smoke, 3 shots;
- `sky-flash-on` and `sky-flash-off`: the battlement at 22:00 in a storm at the first flicker of
  the first strike (`t=1620`), with `lt=on` and `lt=off`;
- `sky-shadow-`: the battlement's shadows at 08:40, at noon, at 15:15, overcast, by the moon and by
  the torch (`kx=` beside it); the camp's fire; the yard's sconce at 18:00; the house at noon and at
  night; and the smithy, the cellar and the court by their own lights, 13 shots;
- `sky-slow-`: the yard with snow half settled (`wxa=cloud:30`), the battlement drying under a
  rainbow (`wxa=rain:5`), dusk half faded in (`tod=` at 15:23:45) and rain half faded into clear
  (`wxa=rain:0.75`), 4 shots;
- `sky-house-`: the window at 08:00 in fog, at dusk in rain, at night in snow and in a storm, and at
  noon in cloud, 5 shots;
- `sky-asleep-dawn` and `sky-asleep-night-rain`: the knight asleep at dawn in clear weather, and at
  night in the rain.

Against a reference from before the sky, the 65 `sky-` shots are missing.

### The decorations

The eleven `decor-` shots show the decorations placed by the address's `dc=`
([world-loading.md](./world-loading.md#decorations)): the full set, which fills every decor place of
the seven scenes, with every device place full. The script holds the two as `DECOR_FULL` and `FULL`
(`dv=pi,camera,camera,camera,machine,vm,box`). The full set is the cask on the battlement; the horn
and the shield in the camp; the banner and the wall hanging in the yard; the shield in the house;
the herbs in the smithy; the lantern and the candlestick in the cellar; and the wall hanging and the
banner at court.

- `decor-<scene>`: the seven scenes by night, the frozen clock's 22:00, the five quiet scenes by
  `is=`, the cellar with the disk full (`on=disk`) and the court with a shell open (`on=ssh`), 7
  shots;
- `decor-<scene>-day`: the battlement, the camp, the yard and the house at noon (`tod=12:00`), 4
  shots.

The default layout places one decoration in each quiet scene
([worlds.md](./worlds.md#the-decorations)), so every shot of the battlement, the camp, the yard, the
house or the smithy shows it, and so do the settings screen's dimmed scene and its scene pictures.
To check that a change alters nothing else, take the set with nothing placed and compare it with a
reference:

```bash
CHROME=/path/to/chrome-headless-shell HASH_EXTRA='&dc=none' tools/shots.sh take /tmp/kw-none
tools/shots.sh compare /tmp/kw-ref /tmp/kw-none
```

Against a reference this script takes from a copy of the page from before the decorations
(`PAGE=`), the eleven `decor-` shots differ, since their own `dc=` comes first in the address and
the first is the one read, and so do `settings-status` and `settings-status-world`, which name the
medieval world's pack's version and whether it is signed. Nothing else differs.

The 35 `season-` shots show the seasons' sets, 15 of them Midwinter's ([worlds.md](./worlds.md#midwinters-set))
and 20 the ten occasions' ([worlds.md](./worlds.md#the-ten-occasions-sets)), each with the address's
`sn=` and its season, so that they show it whatever the day they are taken:

- `season-<scene>`: the seven scenes with the decoration places as the world starts them and a Pi,
  a camera and a machine (`PI_MIX`), the five quiet scenes by `is=`, the cellar with the disk full and
  the court with a shell open, 7 shots;
- `season-full-<scene>`: the same seven with every decoration place and every device place full
  (`DECOR_FULL` and `FULL`), so that the season shows in its lent places alone, 7 shots;
- `season-off`: the camp with the seasons switched off (`se=off`), which matches `is-camp`, 1 shot;
- `season-<id>-house` and `season-<id>-<scene>`: each of the ten occasions by its id (`valentine`,
  `stpatrick`, `blossom`, `pride`, `solstice`, `harvest`, `halloween`, `bonfire`, `household` and
  `anniversary`), in the house and in the scene outdoors that shows its set best: the camp for St
  Patrick's Day, Pride Month and Halloween, and the battlement for the rest. They have the same devices
  (`PI_MIX`). The five from St Patrick's Day to the harvest, and the house on Valentine's Day, are at
  noon, and the rest at night, 20 shots;
- `settings-decorate-lent` and `settings-decorate-lent-tablet`: the Decorate page on the camp with
  `sn=midwinter` and `dc=camp.decor2:shield`, the arch and the sprig in their places and the wreath in
  the empty `decor1`, all at half alpha, under the line "Here for Midwinter: holly and candles until
  1 January", 2 shots.

No other shot names `sn=`, and the frozen date, 3 December, is inside Midwinter, so `take`, `worlds`
and `site` add `sn=none` to every address that names none, and no other shot shows the season;
`season-off` is `is-camp` byte for byte. Against a reference from before the ten occasions' sets their 20
shots are new; from before Midwinter's, all 35 and the two `settings-decorate-lent` shots are. Against either `settings-status` and
`settings-status-world` differ, since they name the medieval world's pack's version and whether it
is signed. Nothing else differs.

`settings-seasons` and `settings-seasons-tablet` show the Seasons page (`set=seasons`) over the
battlement, at 960 by 600 and at the tablet's 1480 by 924, with no date of the household's own and
the switches at their defaults, Pride Month's off. They sit among the first settings shots,
after `settings-display`. Against a reference from before the page these two are missing, and every
settings shot that shows the side rail differs in it, which now has ten entries, Seasons after
Display; `settings-hold`, with the screen shut, does not differ.

### The realm

The 32 `realm-` and `settings-realm-` shots, the last of the set, show the realm
([display.md](./display.md#the-realm)), each with the address's `rp=` so that the figures are fixed:

- `realm-<scene>`: the tally in the seven scenes at noon, the purse 4,812, the cellar with
  the disk full and the court with a shell open, 7 shots;
- `realm-night-camp`, `realm-night-yard`, `realm-night-house` and `realm-night-cellar`: the tally by night, under the light pass, 4 shots;
- `realm-figures-9999`, `realm-figures-48100` and `realm-figures-1400000`: the total in four
  figures, five and short, `9,999`, `48,100` and `1.4M`, 3 shots;
- `realm-knight`: the birdcage the knight placed in the camp, and the pennant it placed in the
  yard, which the owner's own placement there (`dc=`) puts under the owner's, 1 shot;
- `realm-off`: the camp with `rp=off`, the scene with no tally, 1 shot;
- `settings-realm-shop` and `settings-realm-economy`, at 960 by 600 and at the tablet's 1480 by 924
  (`-tablet`), the demo's realm on the Shop and the Economy tabs, 4 shots;
- `settings-realm-bestiary`: the Bestiary tab with four creatures met and seven trophies earned, at the
  same two sizes and on a phone upright, 390 by 844 (`-phone`), and on its side (`-side`); and the whole
  tab in a window 2,000 tall, with nothing met (`-none`) and with everything (`-all`), 6 shots;
- `settings-realm-wall`: the trophy wall at the same four sizes, the tablet's with a trophy that hangs
  in hand, with nothing earned (`-none`), and its door in the house on the Decorate page (`-door`), 6
  shots.

Every other shot shows the realm as the demo gives it, so to check that the realm alters nothing
else, take the set with it off and compare it with a reference from before it:

```bash
CHROME=/path/to/chrome-headless-shell HASH_EXTRA='&rp=off' tools/shots.sh take /tmp/kw-off
tools/shots.sh compare /tmp/kw-ref /tmp/kw-off
```

The 32 realm shots are missing from the reference, being new. The nine `settings-decorate`
shots differ, since the demo's bought items stay in the stores with the realm off, and nothing else
does but what the reference's version names.

### The home upgrades

The 21 `upgrade-` shots, after `realm-off`, show the seven home upgrades of the medieval world's pack
([worlds.md](./worlds.md#the-home-upgrades)), each owned alone by the address's `ro=`, so that the shot
shows it whatever the demo owns. With time frozen an upgrade owned is drawn at once, with no moment
([page.md](./page.md#something-new-going-up)):

- `upgrade-banner`, `upgrade-pavilion`, `upgrade-palisade`, `upgrade-stonewall`, `upgrade-hood` and
  `upgrade-fourposter`: the battlement, the camp, the yard, the yard again, the smithy and the house by
  night, the frozen clock's 22:46, each by `is=`. The stone wall's shot owns the palisade too
  (`ro=home.palisade,home.stonewall`), as a household must, and shows the wall in its place, 6 shots;
- the same six at noon (`tod=12:00`, `-day`), the turret's window dark, 6 shots;
- `upgrade-fourposter-asleep` and `upgrade-fourposter-ill`: the knight asleep in the four-poster
  (`on=night`) and ill under its canopy with the ghost over the stool (`on=sick`), 2 shots;
- the tavern ([worlds.md](./worlds.md#the-tavern)), open by `ro=home.tavern` and kept on the wall by
  `is=tavern`: `upgrade-tavern` by night and `upgrade-tavern-day` at noon, every place for a device
  full (`FULL`); `upgrade-tavern-streaming`, the knight watching the television at noon (`on=plex`);
  `upgrade-tavern-device`, the machine at `g1` gone and alerting under NAS DOWN (`on=device`); and
  `upgrade-tavern-midwinter`, Midwinter's wreath over the hearth, its candles on the sill and its
  sprig in `decor1`, 5 shots;
- `upgrade-tavern-shop`, the Shop at the tablet's size with everything cheaper owned, so that the
  tavern heads the wish list with its chip, the whole scene shrunk, and `upgrade-tavern-decorate`,
  the Decorate page on the tavern with its switch on its picture, "Tavern: open", 2 shots.

The demo's realm owns the great banner and the palisade (`realm()` in `web/js/demo.js`), so
every other shot of the battlement or the yard shows them, and so does every settings shot over the
battlement or with a picture of either scene. Against a reference from before version 0.18.0 those
differ, 256 of them, and the 14 `upgrade-` shots are new; nothing else differs but
`settings-status` and `settings-status-world`, which name the pack's version and whether it is
signed. To check that the upgrades alter nothing with none owned, take the set with the demo's two
upgrades left out and compare it with such a reference:

```bash
CHROME=/path/to/chrome-headless-shell HASH_EXTRA='&ro=tankard,horseshoe' tools/shots.sh take /tmp/kw-plain
tools/shots.sh compare /tmp/kw-ref /tmp/kw-plain
```

The `upgrade-` shots keep their own `ro=`, which comes first, and every other shot matches the
reference but the two status shots.

The demo owns no tavern, so against a reference from before version 0.19.0 the seven `upgrade-tavern`
shots are new and only `settings-status` and `settings-status-world` differ, which name the pack's
version and count the scenes it draws, eight with the tavern. The Shop's own shots end above the
tavern's row, and match.

### The creatures

The 27 `bestiary-` shots, before the settings screen's shots of the realm, show the creatures, the
trophies and the lectern ([page.md](./page.md#the-creatures)). With `t=` a stage stands at the first
moment of its loop, and `cp=` names any other:

- `bestiary-rats-1`, `-3` and `-5`: the cellar with the disk full and as many rats (`rl=`), the last
  with every device place full, 3 shots;
- `bestiary-ghost-day` and `-night`, and `bestiary-crow-day` and `-night`: each by its two stages, 4
  shots;
- `bestiary-troll` by day, `bestiary-troll-bang` with the club on the gate, and
  `bestiary-troll-streams` with the television put away, 3 shots;
- `bestiary-on-` and `bestiary-off-` `rats`, `ghost`, `troll` and `crow`: one moment of each way on and
  each way off, 8 shots;
- `bestiary-wide-rats` and `-crow`: the first moment of the two ways on that begin at the screen's
  edge, at 1400 by 600, where nothing of either creature may show, 2 shots;
- `bestiary-wall-1` and `-6`: the house with one trophy and one creature met, and with six of each, 2
  shots;
- `bestiary-hang`: the sixth trophy as it reaches its nail (`tn=420`), 1 shot;
- `bestiary-lectern-0`, `-3` and `-6`: the lectern by the creatures met, the middle one by day, 3
  shots;
- `bestiary-realm-off`: the trophies without the tally and the lectern, 1 shot.

`tools/shots.sh take DIR 'bestiary-*'` takes these alone. Against a reference from before the
creatures they are missing. Every other shot of the house, the battlement in an attack or with the WAN
down, and the cellar with the disk full differs from such a reference, since the demo's realm has
creatures met and trophies earned and those conditions have stages, and so does each shot of the
settings screen that shows one of those scenes or names the pack's version. `HASH_EXTRA='&rp=off'`
does not take the trophies or the creatures out.

Headless Chromium paints few animation frames, and how many depends on how busy the machine is.
Freeze time with `t=` for screenshots, and never make the first frame wait on elapsed time or fade
in. With time frozen the events and the swat start before the first frame and nothing advances from
one frame to the next, so every shot depends only on its address: two takes of the same tree come
out byte for byte the same, on a busy machine too, at any time of day: `take` stops the clock
([Taking and comparing them](#taking-and-comparing-them)). The one input left is the machine's time
zone, which the page reads for the dates it shows, such as the day a creature was met in the
bestiary, so keep both sets to one zone.
No shot is known to vary between takes, so a single DIFF is a real difference.

The repository's page is a `dev` page, so the screenshots show the knight drawn from the base pack
and every scene, device and member of the cast drawn from the medieval world's pack, with its words
and its overlay, signed or not. A deployed copy draws from each pack while it ships signed, and
from code otherwise: today the base pack 1.6.0 and the medieval world's pack 0.19.0 are
signed. A page of either kind refuses a pack whose signature fails, so a pack changed after
signing draws the medieval world from code, with no decorations and no tally, until its next signing
run. To shoot a changed pack before it is signed, copy `web/` outside the repository, take the signature off the copy's medieval pack with
`node tools/sign-pack.js --unsign <copy>/packs/medieval.pack.json`, which writes its carrier
again, and take the set with `PAGE=<copy>/index.html`.
`shots.sh` shoots only from disk, so to look at a deployed copy and its downloaded packs, serve it
on the loopback address and point the headless browser at `index.html?demo#<hash>` by hand: `?demo`
starts the demo at once instead of waiting for a state file, and a served page fetches
`data/packs/` in every mode.

To shoot the code path from disk, copy `web/` to a folder outside the repository and give the
copy's `kw-version` meta tag any value but `dev`; a page opened from disk runs the demo whatever
its version. Take the copy's signature off its base pack with
`node tools/sign-pack.js --unsign <copy>/packs/base.pack.json`, so that the copy refuses it and
draws from code whichever state ships; unsign the copy's medieval world's pack
the same way (`<copy>/packs/medieval.pack.json`), so that it draws every scene, device and member of the cast from code too. Do it before and after a change and compare each path's two
sets:

```bash
cp -r web /tmp/kw-code && sed -i 's/name="kw-version" content="dev"/name="kw-version" content="code"/' /tmp/kw-code/index.html
node tools/sign-pack.js --unsign /tmp/kw-code/packs/base.pack.json
CHROME=/path/to/chrome-headless-shell PAGE=/tmp/kw-code/index.html tools/shots.sh take /tmp/kw-ref-code
```

A reference taken before `take` stopped the clock shows the minute it was taken in, so it is compared
with `CLOCK_MASK=1`, which leaves the top right corner out. That mask reaches neither the clock in
`read-bar`, where the review bar above the scene moves the clock down to y 300, nor the clock drawn
large and faint behind the settings panel of a tall window (`free-settings-knight`,
`free-settings-coif-cloak`, `free-settings-bd-b`, `free-settings-bd-c`, `free-crossbow-settings`,
`settings-realm-bestiary-none` and `settings-realm-bestiary-all`), nor the clock at the top left of a
phone's screen (`settings-realm-bestiary-phone` and `settings-realm-wall-phone`), so those differ in a
masked comparison whenever the two sets show different minutes.

## The website's pictures

The website's pictures in `site/img/` ([site/README.md](../site/README.md)) are written by
the script, so they show the page as it is:

```bash
CHROME=/path/to/chrome-headless-shell tools/shots.sh site
```

Each picture is a line of `SITE_SHOTS`, by the name the website uses. The step copies `web/`
to a folder of its own outside the repository and puts `tools/shots-clock.js` before the page's
scripts there, which stops the clock at the address's `tod=`, read as the page reads the hook, or
at 22:46 without it, as `take` does for every shot: `t=` freezes the scene but not the clock, which reads the time of day. It takes each shot at three device pixels to the page's pixel
(`--force-device-scale-factor=3`) in a fresh browser profile of its own, so that a picture of 640
by 400 has its scene drawn at a whole scale with no smoothing, and `tools/shot-scale.js` shrinks
it to its size, each pixel the rounded mean of a block of 3 by 3, written as an RGB PNG with
zlib's level 9. The browser takes the screenshot of whichever frame it last showed, which a busy
machine can leave some frames behind the page, so every frame of a frozen scene must draw the
same pixels: with `t=` the shadow pass blits no figure, and the engine draws each itself in every frame
([page.md](./page.md#the-draw-order), step 7). So the same tree gives the same bytes on every run, the clock included, and a run
after a change that does not alter how the page looks leaves `git status` clean. Only once every
shot is written does the step touch `site/img/`: it writes the 31 pictures there and removes any
other PNG, so a picture dropped from `SITE_SHOTS` goes from the folder too.
`tests/tools/shot-scale.test.js` checks that `site/img/` holds exactly the pictures of
`SITE_SHOTS`, each at its size.

The pictures are 640 by 400 but `settings`, `decorate`, `realm-shop` and `realm-economy`, at 1280 by 800,
the sizes the website gives them. Each has a set of devices of its own, so the pictures show more than one setup, and the
raspberry pie stands only where it is the point: in `ev-pie`, and in the settings screen's picture
of the house in `settings`, which draws it whatever the devices.

| Picture | Shows | Address | Devices |
|---|---|---|---|
| `ev-fly` | the knight swatting the flies of a blocked advert on the battlement | `t=470&is=battlement&f=6&sw=1&rg=1` | the demo's own: NAS, Cam |
| `ev-goblin` | the goblin, the pot-thief, bonked on the battlement at the greatsword's hit | `t=1657&is=battlement&e=goblin&rg=1` | two cameras and a VM |
| `ev-crate` | the crate on its parachute at the camp, with the demo's invented title in the caption | `t=1700&is=camp&e=crate&rg=1` | a camera, a NAS and a VM |
| `ev-pie` | `PI SILENT`: the knight puzzled over the empty pie dish in the house, with the lectern by the hearth and six trophies round the sword | `t=2300&on=pi&rg=1` | the demo's own, with the Pi in the pie's place |
| `ev-strain` | `NAS UNDER STRAIN`: the knight training hard in the yard, red and sweating | `t=2470&on=cpumem&rg=1` | two NAS and a camera |
| `ev-sick` | a container unhealthy: the knight in bed with a thermometer, and the ghost drifting over the stool | `t=2300&on=sick&rg=1` | a camera and a VM |
| `ev-disk` | a full disk: the heavy crate carried in the cellar, with two rats among the stores | `t=2300&on=disk&rg=1` | a NAS, a router and a camera |
| `ev-ssh` | a shell open: the knight at court with the monarch | `t=3450&on=ssh&rg=1` | three cameras and a VM |
| `ev-update` | updates running: the hammer on the blade in the smithy, with the sparks | `t=2804&on=update&rg=1` | a NAS, a VM and a router |
| `ev-device` | `NAS DOWN`: the crystal toppled at the camp, the question mark over it | `t=2300&is=camp&on=device&rg=1` | a camera, the NAS down, a VM and a router |
| `ev-stream` | streaming: the television at the camp, the knight beside it on its patrol, the line naming the second of the demo's invented streams | `t=10300&is=camp&on=plex&pt=3000&rg=1` | a camera, a VM and a router |
| `ev-wan` | `WAN DOWN`: the bell rope cut on the battlement, the knight puzzled and the crow tugging at the rope | `t=2300&on=wan&rg=1` | two NAS, a VM and a camera |
| `wx-camp-dusk` | the camp at dusk in clear weather with a breeze, the fire lit | `t=2300&is=camp&tod=2026-12-03T15:53&wx=clear&wn=breezy` | a camera and a VM |
| `wx-battlement-rain` | rain at noon on the battlement, with a breeze and puddles on the stones | `t=2300&is=battlement&tod=2026-12-03T12:00&wx=rain&wn=breezy` | a NAS and a camera |
| `wx-yard-snow` | snow falling at noon in the yard, settled on the wall, the bales and the ground | `t=2300&is=yard&tod=2026-12-03T12:00&wx=snow&wn=calm` | a NAS and a router |
| `wx-battlement-storm` | a thunderstorm at night on the battlement in a strong wind, at the first flicker of the first strike with the flash on | `t=1620&is=battlement&tod=2026-12-03T22:00&wx=thunder&wn=strong&lt=on` | a VM and a camera |
| `look-a` | Classic, helmet off: deep skin, black curls, a sable tabard and a gold plume on the battlement | `t=2300&is=battlement&h=off&sk=deep&hc=black&hy=curls&tb=sable&pm=gold&rg=1` | a camera and a NAS |
| `look-b` | Broad with the mace and the round shield in the yard, helmet off: tan skin, a dark buzzcut and a wine tabard | `t=2300&is=yard&h=off&bd=b&arm=mace_and_shield&sh=round&sk=tan&hc=dark&hy=buzz&tb=wine&rg=1` | a camera and a router |
| `look-c` | Slim with the crossbow at the camp: the kettle hat with a gold feather, a cloak and a forest tabard | `t=2300&is=camp&bd=c&arm=crossbow&hm=kettle&ps=feather&bk=cloak&tb=forest&pm=gold&rg=1` | a VM and a camera |
| `look-mon` | the knight at court before the queen | `t=3450&on=ssh&mon=b&rg=1` | a NAS and a camera |
| `settings` | the settings screen open on the knight's page over the battlement, at 1280 by 800, with the house at rest in its preview | `t=2300&is=battlement&set=knight` | the demo's own |
| `decorate` | the Decorate page open on the camp, at 1280 by 800: the horn hung on the left-hand tree, the other place marked empty, and five items in the stores, the horseshoe and the pewter tankard first, under the Realm entry's four tabs | `t=2300&is=camp&set=decorate&ds=camp` | the demo's own |
| `decor-yard` | the yard with two decorations of the starter set placed by the address: the banner over the weapon rack and the wall hanging right of the dummy | `t=2300&is=yard&dc=yard.decor1:banner,yard.decor2:hanging&rg=1` | a camera and a router |
| `midwinter-house` | the house at night with Midwinter's set: the garland on the mantel, the Yule log in the hearth and the candles on the sill | `t=2300&is=house&sn=midwinter&rg=1` | a camera and a router |
| `halloween-house` | the house at night with Halloween's set: the string of bats on the mantel and the carved pumpkin on the sill | `t=2300&is=house&sn=halloween&rg=1` | a NAS and a VM |
| `upgrade-house` | the house at night with the four-poster bed up, alone among the upgrades | `t=2300&is=house&ro=home.fourposter&rg=1` | a camera and a router |
| `tavern` | the tavern at night, open by `ro=home.tavern`, kept on the wall by `is=tavern` | `t=2300&is=tavern&ro=home.tavern&rg=1` | a camera and a router |
| `readings` | the camp at noon in the rain with a breeze: `7°` under the clock, `LIGHT RAIN UNTIL 14:00`, the rain at 18:00 not named until this has ended, and `THU 3 DEC · SUNSET 15:53 · 212W · 68% tank` | `t=2300&is=camp&tod=2026-12-03T12:00&wx=rain&wn=breezy&tc=7&rn=rain:11:00-14:00,rain:18:00-20:00&rd=212W,68%25%20tank` | a camera and a VM |
| `realm-camp` | the camp at noon in clear weather, the tally on the right-hand tree with the demo's purse, 412 crowns and `+14/h` | `t=2300&is=camp&tod=2026-12-03T12:00&wx=clear&wn=calm` | a camera, a NAS and a VM |
| `realm-shop` | the Realm entry's Shop tab over the camp, at 1280 by 800: the purse, 412 crowns, renown 31, and the wish list headed by the pennant, which the knight is saving for | `t=2300&is=camp&set=shop` | the demo's own |
| `realm-economy` | the Realm entry's Economy tab, at 1280 by 800: today's crowns, the speed, the switch for the knight's shopping and the advanced rates folded | `t=2300&is=camp&set=economy` | the demo's own |

Every address also has `bar=0`, and the devices are given by `dv=` (`camera`, `machine` for a NAS,
`vm`, `box` for a router; [The address](./display.md#the-address)). `ev-stream` shows the second
of the demo's streams, which the line takes by the frozen time (`t=10300`), and no picture shows
the first. The four `wx-` pictures set the sky with `tod=`, `wx=` and `wn=` on 3 December 2026,
the demo's sun day, as the `sky-` shots do, and so does `readings`; the rest name no sky, so they
show the night of a wall without the weather, and those but the settings pictures have the Readings
group on (`rg=1`), so the wall sells the weather and not a bare date: the date, the two invented
readings, and under the clock the temperature and the invented rain, `7° · RAIN 23:00`, calm or
beside a headline at work. So the clock agrees with the sky: 15:53 in `wx-camp-dusk`, 12:00 in the
noon ones, 22:00 in `wx-battlement-storm` and 22:46 in every picture with no `tod=`.

## Against an older reference


The screenshots compare the page with itself before and after a change that should not alter how it
looks. With time frozen each shot depends only on its address, however many frames a busy machine
paints. Take one set at a time all the same: two browsers shooting at once have not been tried. The
nine `arm-` shots draw the sword and shield through the address's `arm=one`; a reference taken from
a tree older than that hook draws the greatsword there, so against it only those differ. The eleven
settings shots in the middle of the set (the screen on each page, the hold's cue, the 12-hour clock,
a monarch's skin) have nothing to compare with in a reference from before the settings, and the
comparison reports them missing. The eleven after them (the monarch's hair and robe, the Scenes
page, a condition in a chosen scene) are missing likewise from a reference from before those,
against which the eight settings shots that show the side rail differ in it, where the Scenes entry
was added, and the two of the monarch's page also in its new rows. The 56 `bd-` shots after them
draw the builds Broad (`bd-b-`) and Slim (`bd-c-`): every scene with the knight standing, the
attack, memory under strain, the cellar's crate, the smithy's hammering, in bed, the sick and hot
tints, the sword and shield, the swat both ways with each weapon at three points of the swing, the goblin
at the hit with each weapon, and the settings screen's knight page, the build chosen by the
address's `bd=` hook ([Taking and comparing them](#taking-and-comparing-them)). Against a reference
from before them they are missing. The 62 `ref-` shots after them are the reference for moving the
scenes into pack data, beside the scenes' call records below: each condition in each scene that can
act it where no other shot shows it, the helmet on in the house, the smithy's hammer raised, the
yard's dummy struck, each monarch in each skin no other shot shows, the devices in all seven places
up and gone in every scene, and every scene at 1400 by 600 and at 960 by 720 (4:3). Against a
reference from before them they are missing too. The 34 `free-` shots after them show the base
pack's free items of 1.4.0: each new weapon and shield, the gear at rest, three whole looks, the new
hair, the back in the attack, with the cellar's crate and in the bloat, the same on Broad and Slim,
and the settings screen's knight page with every row in view, chosen with `arm=` and the gear's look
hooks ([Taking and comparing them](#taking-and-comparing-them)); against a reference from before
them they are missing. Against a reference from base pack 1.3.0 six shots differ besides: the
settings screen's knight page in `settings-knight`, `settings-look`, `settings-tablet`,
`bd-b-settings-knight` and `bd-c-settings-knight`, whose weapon and hair style rows gained choices,
and `settings-status`, which names the base pack's version and whether it is signed. The 17
`free-crossbow-` shots after them show the base pack's crossbow of 1.5.0 in the acts by shot, at
rest, slung and on the settings screen ([Taking and comparing them](#taking-and-comparing-them));
against a reference from before it they are missing, and so is `orbit-fire-glitch-crossbow` of the
worlds' set. Against base pack 1.4.0 the shots that show the knight's weapon row differ there, the
crossbow added after the mace and shield: `settings-knight`, `settings-look`, `settings-tablet`,
`bd-b-settings-knight`, `bd-c-settings-knight` and the four `free-settings-` shots, and in the
worlds' set `worldmix-knight`, `worldmix-knight-orbit` and `worldmix-knight-small` (in
`worldmix-knight` the test world's pry bar moves to a row of its own and every row under it moves
down); and `settings-status`
and `settings-status-world`, which name the base pack's version. The four shots after the
`free-crossbow-` shots show the worlds: the World page with nothing set and at the tablet's size,
the World page with parts the address changes from the world, and the status page's World, Parts and
Fallbacks entries ([Taking and comparing them](#taking-and-comparing-them)); against a reference
from before worlds they are missing, and every settings shot that shows the side rail differs in it,
where World was added first, and `settings-status` in its entries too. Against a reference from
before `kw.medieval` 0.6.0, which took the raspberry off the pie and drew the other devices as an
owl, a cauldron, a flask and a chest, every shot that draws a pie or a device differs there: the pie
in its place, the dimmed scene behind the settings screen, and the scenes' thumbnails and previews
on the settings screen; and in the 22 shots that place devices with the address's `dv=`, the devices
in their places, with the lights of their lamps reaching up to 24 pixels past a place's box. The 28
`cat-` shots show the mouser cat: in its ginger coat at each of its eight spots, through a catch in
the house, leaping at night, in the smithy and at court, catching a fly that came with the goblin or
the crate outdoors, three flies at most, none in the cellar, and the settings screen's cast page
([Taking and comparing them](#taking-and-comparing-them)). Against a reference from before the cat
every shot differs: the scenes where the cat rests, the `cat-` shots in what they show, and the
settings shots in the rail too, where the pet's page was added. Against a reference from before the
redesign of the scenes and devices of 17 November 2026 (the crystal in place of the cauldron, the
ground places along the front of the floor, the question mark over every down device), every shot
that draws a scene differs: the scenes were recomposed, the devices redrawn and recoloured, and the
cat moved to its new spots. The goblin's bonk shots are timed to the new hits, since the goblin now
comes left of the knight. The nine `streams-` shots that end the set show the streams' detail line
on two moments of three streams, on one stream, with titles alone and with the count alone, and the
streams' badge beside `+1 MORE` at each headline size and alone at court, with the demo's invented
streams (`st=`, `sm=`). Against a reference from before the streams' sessions they are missing, and
the nine shots that show streaming differ in their words: `on-plex` and the eight `cat-house-`
shots. Against a reference from before the swung weapons were held to the contact standard
([tests.md](./tests.md#the-contact-standard)), the shots of the goblin's hit and puff differ: the
goblin holds its brace for 16 ms after a blade's blow (`goblin-bonk`, `goblin-camp-bonk`,
`bd-b-goblin-bonk`, `bd-c-goblin-bonk`, and in the worlds' set `orbit-glitch-bonk`,
`orbit-mix-glitch` and `orbit-swap-goblin`); a weapon in both hands no longer rocks back in the
bounce, so the greatsword stands otherwise in the return (`goblin-poof`, `orbit-glitch-poof`), and
the test world's prod, held in both hands, differs in both ways (`orbit-fire-prod-bonk`); and the
arming sword meets the goblin by its tapered point, a few ms later, so the four `arm-goblin-` shots
are timed to the new hits. Against a reference from before the usage counts, `settings-status` and
`settings-status-world` differ: the status page gained a Usage counts entry under Sources ("Not
known. The display is showing the demo.", since a page opened from disk has no state file), and the
entries under it move down. Against a reference from base pack 1.5.0 and `kw.medieval` 0.7.0,
`settings-status` and `settings-status-world` differ where they name the packs' versions. Against a
reference from before the smithy's three acts (`kw.medieval` 0.8.0), every shot of the smithy
differs, since the hammer swings through its new arc onto the blade, the sparks fly from its face
and the bellows stand at the forge's foot: `on-update`, `arm-update`, `bd-b-on-update`,
`bd-c-on-update`, `ref-smithy-lift`, `ref-devices-up-smithy`, `ref-devices-gone-smithy`,
`ref-wide-smithy`, `ref-43-smithy`, `free-mace-update`, `free-crossbow-update`,
`cat-ginger-smithy` and `cat-smithy-pounce`, and in the worlds' set the Bridge, whose anvil plays the
same act, `orbit-update`, `orbit-fire-update` and `orbit-fire-prod-update`; `settings-quiet` lists
the smithy among the quiet scenes; `settings-status` and `settings-status-world` name `kw.medieval`
0.8.0; and the ten shots of the three acts are missing. Every other shot is the same. Against a
reference from before the demo's import was given an invented title, `crate` and
`cat-yard-crate-pounce` differ in the caption, which now reads `Saltmarsh Wardens S02E04`.
Against a reference from before the demo's devices, when the demo with no `dv=` showed the Pi
alone, 270 of the 294 shots differ, and 76 of the 79 of the worlds' set: every shot with no `dv=`
shows the demo's set in place of the pie, and the shots given a set above show it.
`device-down`, `ref-battlement-device`, `ref-house-device`, `ref-yard-device` and
`orbit-device-down` differ in the headline alone: the devices of a `dv=` are named by kind, so
`machine!` reads `NAS DOWN` where it read `VAULT DOWN`, and `device-down`, whose device down is a
VM, reads `VM DOWN`. The shots with their own list of devices and no `device_down` are the same,
and so are those given `PI`, which draws what the demo drew before.
A headless browser has no saved choices, so every shot shows what its address asks for, and no
set of devices saved in the demo's Devices row.
[page.md](./page.md) has the rest.

Against a reference from before Under strain, the four `strain-` shots are missing, and 22 of the
294 others and 5 of the 79 of the worlds' set differ, every one for Under strain: the shots of the
CPU running hot (`on=cpu`) in their words alone, `HOST CPU 96%` and its detail where they read
`RUNNING HOT` (`on-cpu`, `helm-off-l`, `arm-yard`, `look-hot-brown`, `scene-cpu-camp`,
`cpu-smithy`, `arm-cpu-smithy`, `bd-b-on-cpu`, `bd-c-on-cpu`, `ref-battlement-cpu`,
`ref-house-cpu`, `ref-cellar-cpu`, `ref-yard-struck`, `free-kite-yard`, `free-hair-close`,
`orbit-cpu`, `orbit-mix-unit-arm`, `orbit-mix-airlock` and `orbit-fire-practice-hot`); and the
shots of `on=swap`, which showed the bloat in the quiet scene of the moment under `SWAP FILLING`
and now show memory under strain in `cpu_hot`'s scene, the knight training bloated, under
`NAS MEMORY 93%` (`on-swap`, `bd-b-on-swap`, `bd-c-on-swap`, `ref-camp-swap`, `ref-house-swap`,
`ref-yard-swap`, `free-swap-cuirass` and `orbit-swap`). `on-many` is the same, since the attack
leads it. The tall settings shots of the knight's page (`free-settings-`, `free-crossbow-settings`)
show the clock where the mask of `CLOCK_MASK=1`, scaled for the shape of the screen, does not
reach, so a masked comparison with them differs when the minute changes between the two takes.

Against a reference from before the choices' even grid on the settings screen, every settings shot that
shows choices differs (the grid, the framing of the monarch and of the devices, and the rings at the
list's left edge no longer clipped), and so do the seven `worldmix-` shots; every other shot is the
same.

Against a reference from before the hair and goblin redraw (base pack 1.6.0, `kw.medieval` 0.9.0),
117 of the 294 shots differ and 22 of the 79 of the worlds' set. Every shot of the knight with the
helmet off in the default look shows the redrawn short crop: the house and the smithy, in bed, sick
and asleep, the yard with the helm off (`is-house`, `on-sick`, `on-backup`, `on-pi`, `on-update`,
`on-plex`, `on-night`, `feast`, `helm-off-l`, the house and smithy shots of `arm-`, `bd-`, `ref-`,
`free-`, `free-crossbow-`, `cat-` and `streams-`, the smithy's acts, and in the worlds' set
`orbit-fire-house`, `orbit-fire-update` and `orbit-fire-prod-update`). The seven `look-` shots and
the `free-` shots of the long hair and the close crop show those styles redrawn. Every shot of the
goblin shows the pot-thief: the seven `goblin-` shots, the `arm-`, `bd-b-` and `bd-c-` bonks, the
crossbow's goblin shots and `cat-goblin-notice`, and in the worlds' set `orbit-swap-goblin` and the
`orbit-fire-goblin-` and `orbit-fire-prod-` shots of the goblin. The settings shots of the knight's
page (`settings-knight`, `settings-look`, `settings-tablet`, the `bd-` and `free-settings-` ones and
`worldmix-knight`, `-knight-orbit` and `-knight-small`) show a sixth hair style, Buzzcut; the cast's
page (`cat-settings-` and `worldmix-cast`) the new goblin; `settings-status` and
`settings-status-world` the packs' versions, unsigned; and `settings-quiet` and
`settings-scenes-tablet` the knight's crop in the house's and the smithy's thumbnails. The test
world's Wire tuft is written from the base pack's close crop, so the Orbit shots that show the Unit
bare-headed differ too (`orbit-devices-bridge`, `orbit-ssh`, `orbit-update`, the `orbit-drone-`
shots, and the head on the pillow in `orbit-sick` and `orbit-night`).

Against a reference from before the patrol, the television and the devices at rest (`kw.medieval`
0.10.0, format 1.4), 294 of the 298 shots the reference has differ, the 23 shots of the patrol, the
television and the rests are missing from it, and all 79 of the worlds' set differ. The four the
same are `on-night` and the three moments of the quench with the Pi alone (`is-smithy-forge`,
`-steam` and `-look`), taken at the quench's stop (`pt=`): the quench draws as it did, and no ground
device stands in them. What changed, by cause:

- the devices at rest: every shot with a device on the ground, which is nearly every shot, since the
  demo's own set has a NAS (the crystal) and a router (the chest): the crystal on its stool, the
  flask beside the satchel, the chest on its mat, each with its shadow, and down the crystal's stand
  on the stool with its ball on the floor. In 170 of the main set's shots and 62 of the worlds' set
  nothing else differs, and nothing above the floor's top 160 rows;
- the yard and the court: the pie raised 24 on a taller barrel and a taller side table, in every
  shot of either (`is-yard`, `on-cpu`, `on-swap`, `on-ssh`, the monarchs' shots, the yard's and the
  court's `ref-`, `cat-`, `free-`, `look-`, `strain-` and `bd-` shots), and `places-yard` the ground
  class box of format 1.4 outlined;
- the camp: the knight at its spot as the patrol starts, at the first step of its walk to the first
  stop 20 to the right, 2 lower (`is-camp`, `clock-12`, `devices-camp`, `settings-look` and the camp's
  `ref-`, `cat-`, `free-` and `bd-` shots, and `orbit-mix-words` and `orbit-mix-props` in the worlds'
  set); `kx` the patrol starting from the knight placed by `kx=`; the crossbow's practice
  (`free-crossbow-practice`, `-hit`, and `orbit-fire-practice` and its kin in the worlds' set) the
  knight starting its walk from the spot to the practice spot;
- streaming: `on-plex` and the `streams-` shots of one, three, titles and the count show the quiet
  scene of the moment, the battlement, with the set where the house was; the `streams-badge-` shots
  the set behind the cellar's crates and at court; the `cat-house-` shots, now in the house by
  `is=house`, the knight on its patrol and the rests; `orbit-plex` the Unit patrolling the test
  world's scene of the moment rather than watching its screen;
- the smithy: `g3` before the bellows (`is-smithy-forge-devices`, `is-smithy-barrel-devices`);
- the settings: the scenes' pictures with the rests (`settings-` and `bd-` settings shots,
  `settings-scenes`, `worldmix-`), and `settings-status` the medieval world's pack 0.10.0, unsigned.

Against a reference from before the decorations (`kw.medieval` 0.11.0, format 1.5), the eleven
`decor-` shots are missing. Taken by this script from a copy of that page (`PAGE=`), without
`HASH_EXTRA`, the shots that differ are these, by cause:

- the default layout: every shot of the battlement, the camp, the yard, the house or the smithy, in
  the item the layout places there and nowhere else. The lantern lies at x 26 to 53 and y 416 to
  462 on the battlement, the horn at x 26 to 77 and y 330 to 359 in the camp, the banner at x 96 to
  139 and y 200 to 275 in the yard, the shield at x 121 to 158 and y 194 to 236 in the house, and
  the herbs at x 210 to 245 and y 150 to 197 in the smithy. They are moved in the `ref-wide-` shots
  and the `ref-43-` shots, and scaled in the shots of 640 by 400. The cellar's and the court's shots
  are the same, since the layout places nothing there;
- the settings: the dimmed scene behind the screen and the scene pictures on the Quiet scenes, the
  Scenes and the World pages show the items, and `settings-status` and `settings-status-world` name
  the pack's version;
- the eleven `decor-` shots, which show the bare scenes in the reference, since its page does not
  read `dc=`;
- nothing else, with the clock stopped in both sets: a reference taken before `take` stopped the clock
  also differs in the clock's digits, by the minute, in every shot, and is compared with
  `CLOCK_MASK=1` ([Against an older reference](#against-an-older-reference)).

Against a reference from before the Decorate page, taken by this script from a copy of that page
(`PAGE=`), the nine `settings-decorate` shots show the knight's page, since that page does not
know `set=decorate`. Every other settings shot that shows the rail differs in the rail alone, where
Decorate is added second and the entries move closer: 56 pixels tall and 6 apart, and 48 tall and 2
apart in a small window. `settings-hold`, with the screen shut, is the same.
