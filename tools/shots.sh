#!/usr/bin/env bash
# Regression screenshots of the page in demo mode, and a comparison of two sets of them.
#
#   CHROME=/path/to/chrome-headless-shell tools/shots.sh take DIR [PATTERN...]
#   tools/shots.sh compare REFERENCE_DIR RESULT_DIR
#   CHROME=/path/to/chrome-headless-shell tools/shots.sh worlds DIR
#   tools/shots.sh compare-worlds REFERENCE_DIR RESULT_DIR
#   CHROME=/path/to/chrome-headless-shell tools/shots.sh site
#
# take opens web/index.html from disk once per entry in SHOTS, with time frozen by the address's
# t= hook and the page's clock stopped, and writes DIR/<name>.png at 960 by 600, or at the size an
# entry names after a second |. The clock is stopped by tools/shots-clock.js, put before the page's
# scripts in a copy of the page's folder outside the repository, which is removed afterwards: at the
# address's tod=, and at 22:46 without one. Given patterns, such as 'read-*', it takes only the shots
# whose names match one of them. It exits 1, naming each shot, when the browser wrote no file for one.
# PAGE names another copy of the page to shoot, such as an older version kept outside the
# repository, and HASH_EXTRA is added to the end of every shot's address, such as '&dc=none' for the
# set with nothing placed in the scenes' decor places. A page with no js/draw.js line to put the
# script before is shot as it is, with the real clock. compare decodes each pair of PNGs and counts
# the pixels that differ. It exits 1 when any pair differs or is missing. CLOCK_MASK=1 leaves the
# top right corner out of it, for a set taken with the real clock, whose digits show the minute it
# was taken in. Keep both directories outside the repository.
#
# With time frozen and the clock stopped each shot depends only on its address, however many frames
# the browser paints and whatever the time, so a single DIFF is a real difference. The dates the
# page shows are read in the machine's time zone, so take both sets in one.
#
# worlds takes the shots of WORLD_SHOTS, with the test world, test.orbit, loaded beside the
# medieval one: the settings screen (worldmix-), and the wall in the test world, in a mix of the two
# worlds' parts and in the test world with medieval parts (orbit-). It shoots a copy of web/ made
# outside the repository with the test world's carrier added (docs/tests.md, The test world),
# which it removes afterwards: the test world never goes under web/. compare-worlds compares two
# such sets.
#
# site writes the website's pictures, site/img/, from the shots of SITE_SHOTS: each at three times
# its size in device pixels, from a copy of web/ outside the repository with the clock stopped
# (tools/shots-clock.js), shrunk to its size by tools/shot-scale.js. site/img/ then holds those
# pictures and no other PNG, the same bytes on every run of the same tree.
set -euo pipefail

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

# the browser runs within the ceiling of tools/capped.sh
[[ -n "${KW_CAPPED:-}" ]] || exec "$root/tools/capped.sh" "$0" "$@"

# Sets of devices for the address's dv= hook, so that the shots show more than one setup. A shot
# with no dv= shows the demo's own set: a NAS and a camera, with the Pi put in the pie's
# place, its dish empty, only while pi_silent is on. docs/shots.md says which shot has which set.
PI="dv=pi"                            # the Pi alone, where the pie is the point
PI_MIX="dv=pi,camera,machine"         # the Pi with a camera and a machine
CAMS="dv=camera,camera,camera,vm"     # the three high places full, and a VM
LAB="dv=machine,machine,vm,camera"    # the three ground places full, and a camera
SPARE="dv=camera,box"                 # a camera and a router alone
FULL="dv=pi,camera,camera,camera,machine,vm,box"   # every place full, as the layout's shots have them

# The full set of decorations, every decor place of the seven scenes full, by the address's dc= hook
DECOR_FULL="dc=battlement.decor1:cask,camp.decor1:horn,camp.decor2:shield,yard.decor1:banner,yard.decor2:hanging"
DECOR_FULL+=",house.decor1:shield,smithy.decor1:herbs,cellar.decor1:lantern,cellar.decor2:candle,court.decor1:hanging,court.decor2:banner"

# name|address hash, or name|address hash|width,height. Every entry hides the review bar and freezes
# time.
SHOTS=(
  "is-battlement|bar=0&t=2300&is=battlement"
  "is-camp|bar=0&t=2300&is=camp&$CAMS"
  "is-house|bar=0&t=2300&is=house&$PI_MIX"
  "is-yard|bar=0&t=2300&is=yard&$LAB"
  "on-attack|bar=0&t=2300&on=attack"
  "on-wan|bar=0&t=2300&on=wan&$LAB"
  "on-sick|bar=0&t=2300&on=sick"
  "on-disk|bar=0&t=2300&on=disk&$CAMS"
  "on-backup|bar=0&t=2300&on=backup&$SPARE"
  "on-pi|bar=0&t=2300&on=pi"
  "on-cpu|bar=0&t=2300&on=cpu&$SPARE"
  "on-swap|bar=0&t=2300&on=swap"
  "on-ssh|bar=0&t=2300&on=ssh&$LAB"
  "on-update|bar=0&t=1250&on=update&$PI_MIX"
  "on-plex|bar=0&t=2300&on=plex"
  "on-night|bar=0&t=2300&on=night&$PI"
  "on-many|bar=0&t=2300&on=attack,swap,ssh&$SPARE"
  "swat|bar=0&t=470&is=battlement&f=6&sw=1"
  "goblin|bar=0&t=1300&is=battlement&e=goblin"
  "crate|bar=0&t=1700&is=camp&e=crate"
  "feast|bar=0&t=1800&is=house&e=feast"
  "helm-off-l|bar=0&t=2300&is=yard&h=off&hs=l&on=cpu"
  "kx|bar=0&t=2300&is=camp&kx=60"
  "mon-b|bar=0&t=3450&on=ssh&mon=b&$SPARE"
  "mon-c|bar=0&t=3450&on=ssh&mon=c"
  "devices-camp|bar=0&t=2300&is=camp&dv=pi,camera,camera!,machine-,vm,x,machine"
  "devices-court|bar=0&t=3600&on=ssh&dv=pi,camera!,machine,camera,vm-,x"
  "device-down|bar=0&t=2300&is=camp&on=device&dv=pi,camera,camera,machine,vm!,x"
  "places-yard|bar=0&t=2300&is=yard&pl=1&dv=pi,camera!,camera,camera,machine,vm-,x!"
  # the arming sword and the heater shield (arm=one): the stance, the yard's hot training mid-swing,
  # the attack, the gear at rest in the house and the smithy, the swat to the left at the moment the
  # sword passes in front of the shield, and the cellar's crate carried at the largest headline
  "arm-battlement|bar=0&t=2300&is=battlement&arm=one"
  "arm-yard|bar=0&t=2470&on=cpu&arm=one"
  "arm-attack|bar=0&t=2300&on=attack&arm=one"
  "arm-house|bar=0&t=2300&is=house&arm=one"
  "arm-update|bar=0&t=1250&on=update&arm=one"
  "arm-swat-left|bar=0&t=1330&is=battlement&f=6&sw=1&arm=one"
  "arm-disk|bar=0&t=2300&on=disk&hs=l&arm=one"
  "goblin-rise|bar=0&t=460&is=battlement&e=goblin"
  "goblin-bonk|bar=0&t=1657&is=battlement&e=goblin"
  "goblin-poof|bar=0&t=1900&is=battlement&e=goblin"
  "goblin-camp-rise|bar=0&t=500&is=camp&e=goblin"
  "goblin-camp-bonk|bar=0&t=1661&is=camp&e=goblin"
  "goblin-camp-poof|bar=0&t=2400&is=camp&e=goblin"
  "goblin-camp-g3|bar=0&t=1300&is=camp&e=goblin&dv=pi,machine,vm,box"
  # the goblin bonked with the sword and shield, a millisecond after the hit: on the battlement at
  # 1703, at the camp at 1710
  "arm-goblin-bonk|bar=0&t=1704&is=battlement&e=goblin&arm=one"
  "arm-goblin-camp-bonk|bar=0&t=1711&is=camp&e=goblin&arm=one"
  # the free options, chosen by the look hooks (sk= hc= hy= tb= pm=): looks other than the default,
  # the tail of the tied hair under the helmet, a sick and a hot face on dark skins, and the brows'
  # dark edge where the brows are near the skin's own lightness
  "look-deep-curls|bar=0&t=2300&is=battlement&h=off&sk=deep&hc=black&hy=curls&tb=sable&pm=gold"
  "look-fair-tied|bar=0&t=2300&is=yard&h=off&sk=fair&hc=auburn&hy=tied&tb=wine&arm=one"
  "look-tied-helmet|bar=0&t=2300&is=battlement&sk=fair&hc=auburn&hy=tied&tb=wine&pm=white&arm=one"
  "look-house|bar=0&t=2300&is=house&sk=golden&hc=blonde&tb=teal&pm=royal&arm=one"
  "look-sick-deep|bar=0&t=2300&on=sick&sk=deep&hc=dark&hy=tied&tb=forest"
  "look-hot-brown|bar=0&t=2300&on=cpu&h=off&sk=brown&hc=silver&hy=curls&tb=violet&pm=green"
  "look-brows|bar=0&t=2300&on=wan&h=off&sk=brown&hc=brown"
  # the settings screen (set=), open on each page over the battlement, and the cue of the hold that
  # opens it; the knight's page with a look of the hooks' and at the tablet's size; the monarch's
  # page with a skin of the hooks'; the 12-hour clock (ck=12); and the court's monarch in a skin of
  # the hooks' (ms=)
  "settings-knight|bar=0&t=2300&is=battlement&set=knight"
  "settings-monarch|bar=0&t=2300&is=battlement&set=monarch"
  "settings-display|bar=0&t=2300&is=battlement&set=display"
  "settings-seasons|bar=0&t=2300&is=battlement&set=seasons"
  "settings-seasons-tablet|bar=0&t=2300&is=battlement&set=seasons|1480,924"
  "settings-quiet|bar=0&t=2300&is=battlement&set=quiet"
  "settings-status|bar=0&t=2300&is=battlement&set=status"
  "settings-hold|bar=0&t=2300&is=battlement&set=hold"
  "settings-look|bar=0&t=2300&is=camp&set=knight&arm=one&sk=tan&hc=blonde&hy=curls&tb=forest&pm=gold"
  "settings-tablet|bar=0&t=2300&is=house&set=knight|1480,924"
  "settings-monarch-skin|bar=0&t=2300&is=battlement&set=monarch&mon=b&ms=deep"
  "clock-12|bar=0&t=2300&is=camp&ck=12"
  # the readings (tc= the temperature in degrees Celsius, rn= rain on the way, rd= the household's
  # readings, tu= the unit), at 640 by 400 unless an entry names a size: the calm lines with two
  # readings and the temperature under the clock, in Celsius and in Fahrenheit, and with the
  # 12-hour clock, whose wider corner leaves the lines room for fewer characters; a key that was
  # refused, and the second of two failed sources (fl=); snow by day and sleet by night, falling
  # before the forecast's spell, which the readout names by what falls with no time; the readout under each size of headline at work, with the
  # spell still ahead of the frozen clock (22:46 with no tod=), and the longest during a spell,
  # SLEET UNTIL 11:30 PM under the large headline on the 12-hour clock; under a quiet-level
  # condition by night and by day, asleep and with rain on the way alone, and none under a warning
  # or a critical condition; a readings line with a longer second reading at the tablet's size, at
  # 640 by 400 and at 640 by 480; the corner at the tablet's size; and the review bar's Readings group on
  "read-quiet|bar=0&t=2300&is=camp&tc=7&rn=rain:18:00&rd=212W,68%25%20tank|640,400"
  "read-quiet-f|bar=0&t=2300&is=battlement&tc=-3.6&tu=f|640,400"
  "read-quiet-12|bar=0&t=2300&is=camp&ck=12&tc=7&rn=rain:18:00&rd=212W|640,400"
  "read-failed|bar=0&t=2300&is=battlement&fl=sonarr/badkey&tc=7|960,600"
  "read-failed-turn|bar=0&t=10300&is=camp&fl=sonarr/badkey,streams/service&tc=7&rn=rain:18:00&rd=212W|640,400"
  "read-snow-day|bar=0&t=2300&is=yard&tod=12:00&wx=snow&tc=-2&rn=snow:16:00&rd=212W|640,400"
  "read-sleet-night|bar=0&t=2300&is=battlement&tod=22:00&wx=sleet&tc=1&rn=sleet:23:00&rd=68%25%20tank|640,400"
  "read-work-s|bar=0&t=2300&on=ssh&hs=s&tc=7&rn=rain:23:00&rd=212W|640,400"
  "read-work-m|bar=0&t=2300&on=update&hs=m&tc=7&rn=rain:23:00|640,400"
  "read-work-l-12|bar=0&t=2300&on=ssh&hs=l&ck=12&tc=7&rn=rain:23:00|640,400"
  "read-work-spell|bar=0&t=2300&on=update&hs=l&ck=12&wc=56&tc=1&rn=sleet:22:00-23:30|640,400"
  "read-stream|bar=0&t=2300&on=plex&tc=8&rn=snow:23:00|640,400"
  "read-day-stream|bar=0&t=2300&on=plex&tod=12:00&wx=clear&tc=9&rn=rain:18:00|640,400"
  "read-sleep|bar=0&t=2300&on=night&tc=-2&rn=sleet:23:00|640,400"
  "read-rain-alone|bar=0&t=2300&on=ssh&rn=rain:23:00|640,400"
  "read-warn|bar=0&t=2300&on=disk&tc=7&rn=rain:18:00&rd=212W|640,400"
  "read-crit|bar=0&t=2300&on=wan&tc=7&rn=rain:18:00|640,400"
  "read-long-tablet|bar=0&t=2300&is=camp&tc=7&rn=rain:18:00&rd=212W,21.53%C2%B0C%20loft|1480,924"
  "read-long-small|bar=0&t=2300&is=camp&tc=7&rn=rain:18:00&rd=212W,21.53%C2%B0C%20loft|640,400"
  "read-long-43|bar=0&t=2300&is=camp&tc=7&rn=rain:18:00&rd=212W,21.53%C2%B0C%20loft|640,480"
  "read-tablet|bar=0&t=2300&on=ssh&tc=7&rn=rain:23:00|1480,924"
  "read-bar|t=2300&is=yard&rg=1&wx=snow&tod=12:00|960,600"
  # the calm screen (docs/display.md, The calm screen), each case at 960 by 600, with the full house
  # also at 1400 by 600, at 4:3, upright on a tablet and a phone, and on the 12-hour clock: rain now
  # with more later, which waits until the first has ended, a strong wind the sky draws and no line
  # words, and two readings; dry with rain on the way; a clear day with no rain; no weather, the
  # date alone; the weather service failing, then failed for more than two hours (no temperature
  # and no rain); a key refused; Server details on; a reading of 20 characters beside the longest
  # readout, on the 12-hour clock during a spell, whose wide corner makes the second reading give
  # way; and the night, dimmed, with no headline
  "calm-full|bar=0&t=2300&is=camp&tod=14:20&wx=rain&wn=strong&tc=7&rn=rain:13:00-16:00,rain:21:00-23:00&rd=212W,68%25%20tank"
  "calm-full-1400|bar=0&t=2300&is=camp&tod=14:20&wx=rain&wn=strong&tc=7&rn=rain:13:00-16:00,rain:21:00-23:00&rd=212W,68%25%20tank|1400,600"
  "calm-full-43|bar=0&t=2300&is=camp&tod=14:20&wx=rain&wn=strong&tc=7&rn=rain:13:00-16:00,rain:21:00-23:00&rd=212W,68%25%20tank|1024,768"
  "calm-full-upright|bar=0&t=2300&is=camp&tod=14:20&wx=rain&wn=strong&tc=7&rn=rain:13:00-16:00,rain:21:00-23:00&rd=212W,68%25%20tank|800,1280"
  "calm-full-phone|bar=0&t=2300&is=camp&tod=14:20&wx=rain&wn=strong&tc=7&rn=rain:13:00-16:00,rain:21:00-23:00&rd=212W,68%25%20tank|390,844"
  "calm-full-12|bar=0&t=2300&is=camp&ck=12&tod=14:20&wx=rain&wn=strong&tc=7&rn=rain:13:00-16:00,rain:21:00-23:00&rd=212W,68%25%20tank"
  "calm-dry-rain|bar=0&t=2300&is=battlement&tod=14:20&wx=overcast&tc=8&rn=rain:18:00"
  "calm-sunny|bar=0&t=2300&is=yard&tod=12:00&wx=clear&tc=9"
  "calm-no-weather|bar=0&t=2300&is=battlement"
  "calm-failing|bar=0&t=2300&is=battlement&tod=14:20&wx=overcast&tc=8&rn=rain:18:00&fl=weather/service"
  "calm-failed-long|bar=0&t=2300&is=battlement&tod=14:20&wx=clear&fl=weather/service"
  "calm-key|bar=0&t=2300&is=battlement&tod=14:20&wx=overcast&tc=8&rn=rain:18:00&fl=sonarr/badkey"
  "calm-server|bar=0&t=2300&is=battlement&tod=14:20&wx=overcast&tc=8&rn=rain:18:00&sd=on"
  "calm-readings-long|bar=0&t=2300&is=yard&ck=12&tod=21:10&wx=sleet&wc=56&tc=1&rn=sleet:21:00-23:30&rd=12345.6%20kWh%20exported,Tank%2068%25%20of%205000%20L"
  "calm-night|bar=0&t=2300&on=night&tod=02:10&wx=clear&tc=-2&$PI"
  "mon-skin|bar=0&t=3450&on=ssh&mon=c&ms=brown"
  # the monarch's hair and robe (mh= and mr=): the monarch's page at the tablet's size, where both
  # rows show, and each monarch at court in two combinations, one of them on another skin
  "settings-monarch-colours|bar=0&t=2300&is=battlement&set=monarch&mon=c&mh=auburn&mr=teal|1480,924"
  "mon-a-colours|bar=0&t=3450&on=ssh&mon=a&mh=silver&mr=teal"
  "mon-a-colours-tan|bar=0&t=3450&on=ssh&mon=a&mh=black&mr=violet&ms=tan"
  "mon-b-colours|bar=0&t=3450&on=ssh&mon=b&mh=auburn&mr=forest"
  "mon-b-colours-deep|bar=0&t=3450&on=ssh&mon=b&mh=blonde&mr=sable&ms=deep"
  "mon-c-colours|bar=0&t=3450&on=ssh&mon=c&mh=black&mr=wine"
  "mon-c-colours-fair|bar=0&t=3450&on=ssh&mon=c&mh=silver&mr=blue&ms=fair"
  # a scene chosen for a condition (sc=): the Scenes page, at the screenshots' size and at the
  # tablet's with the attack set to the camp by the address, and running hot at the camp and the
  # empty dish stared at from the battlement
  "settings-scenes|bar=0&t=2300&is=battlement&set=scenes"
  "settings-scenes-tablet|bar=0&t=2300&is=battlement&set=scenes&sc=attack:camp|1480,924"
  "scene-cpu-camp|bar=0&t=2300&on=cpu&sc=cpu_hot:camp"
  "scene-pi-battlement|bar=0&t=2300&on=pi&sc=pi_silent:battlement"
  # Under strain's headlines beyond one machine's CPU (on-cpu) and memory (on-swap, bloated in the
  # yard): both resources on one machine and several machines; and memory under strain, bloated,
  # training at the camp and working the bellows in the smithy
  "strain-cpumem|bar=0&t=2300&on=cpumem"
  "strain-several|bar=0&t=2300&on=strained&$SPARE"
  "strain-mem-camp|bar=0&t=2300&on=mem&sc=cpu_hot:camp"
  "strain-mem-smithy|bar=0&t=240&on=mem&sc=cpu_hot:smithy"
  # the smithy's three acts: the hammer's face on the blade 4 ms into the blow (t 2804) on each
  # build; the quench at its stop of the patrol (pt=, the stop beginning 16.8 s in: 12 s at the
  # anvil and the walk to the forge), at the forge, in the steam at the barrel and as the blank is
  # looked over, and with every place filled at the forge (the head over h1 and h2, the boot's toe
  # at g3's left end) and at the barrel, the overlaps docs/page.md accepts; the bellows pressed, with
  # the greatsword on the anvil and with the arming sword and the shield on the wall
  "update-strike|bar=0&t=2804&on=update"
  "bd-b-update-strike|bar=0&t=2804&on=update&bd=b"
  "bd-c-update-strike|bar=0&t=2804&on=update&bd=c"
  "is-smithy-forge|bar=0&t=600&is=smithy&pt=17400&$PI"
  "is-smithy-steam|bar=0&t=5950&is=smithy&pt=22750&$PI"
  "is-smithy-look|bar=0&t=8800&is=smithy&pt=25600&$PI"
  "is-smithy-forge-devices|bar=0&t=600&is=smithy&pt=17400&dv=pi,camera,camera,camera,machine,vm,machine"
  "is-smithy-barrel-devices|bar=0&t=6600&is=smithy&pt=23400&dv=pi,camera,camera,camera,machine,vm,machine"
  # the patrol (pt=, how long it has been going): walking between stops on the battlement, at the
  # camp's second stop, and in the yard walking from the dummy; the television while something
  # streams, the knight watching it in each quiet scene with a set of its own (pt=3000, after the
  # walk to it) and the set behind the cellar's crates and at court; a stream at night, the knight
  # asleep in the house with the set's light over the dark room; and the devices at rest, up and
  # down, every ground place full, with the places outlined; and the goblin and the crate in front
  # of the set while something streams
  "patrol-battlement-walk|bar=0&t=2300&is=battlement&pt=17200&$LAB"
  "patrol-camp-look|bar=0&t=2300&is=camp&pt=22000"
  "patrol-yard-walk|bar=0&t=2300&is=yard&pt=23000&$LAB"
  "patrol-house-yawn|bar=0&t=4300&is=house&pt=20000&$PI_MIX"
  "tv-battlement|bar=0&t=2300&is=battlement&on=plex&pt=3000&$LAB"
  "tv-camp|bar=0&t=2300&is=camp&on=plex&pt=3000"
  "tv-yard|bar=0&t=2300&is=yard&on=plex&pt=3000&$LAB"
  "tv-smithy|bar=0&t=2300&is=smithy&on=plex&pt=3000&$PI_MIX"
  "tv-house|bar=0&t=2300&is=house&on=plex&pt=3000"
  "tv-battlement-walk|bar=0&t=2300&is=battlement&on=plex&pt=31700"
  "tv-cellar|bar=0&t=2300&on=disk,plex"
  "tv-court|bar=0&t=3450&on=ssh,plex"
  "tv-camp-goblin|bar=0&t=1300&is=camp&on=plex&e=goblin"
  "tv-camp-goblin-bonk|bar=0&t=1661&is=camp&on=plex&e=goblin"
  "tv-battlement-goblin|bar=0&t=1300&is=battlement&on=plex&e=goblin"
  "tv-camp-crate|bar=0&t=3000&is=camp&on=plex&e=crate"
  "tv-yard-crate|bar=0&t=3000&is=yard&on=plex&e=crate"
  "night-tv|bar=0&t=2300&on=plex,night&$PI"
  "night-tv-dim|bar=0&t=9100&on=plex,night&$PI"
  "rest-camp-up|bar=0&t=2300&is=camp&dv=pi,camera,machine,vm,box"
  "rest-camp-down|bar=0&t=2300&is=camp&dv=pi,camera,machine-,vm-,box-"
  "rest-yard-places|bar=0&t=2300&is=yard&pl=1&dv=pi,camera,machine,vm,box"
  "rest-smithy-down|bar=0&t=2300&is=smithy&dv=pi,camera,box-,vm-,machine-"
  "cpu-smithy|bar=0&t=240&on=cpu&sc=cpu_hot:smithy"
  "arm-cpu-smithy|bar=0&t=240&on=cpu&sc=cpu_hot:smithy&arm=one"
  # the builds Broad (bd=b) and Slim (bd=c), each in turn: every scene with the knight standing, the
  # attack, memory under strain (bloated as it trains), the cellar's crate carried, the smithy's
  # hammering, in bed (the head alone), the sick tint in bed and the hot tint in the yard; the
  # stance with the sword and shield; the swat, which is the swing, both ways with each weapon, at
  # the wind-up (q .3), mid cut (q .42) and the cut's end (q .55); the goblin a millisecond after
  # each weapon's hit on that build; and the settings screen's knight page with the build chosen
  "bd-b-is-battlement|bar=0&t=2300&is=battlement&bd=b"
  "bd-b-is-camp|bar=0&t=2300&is=camp&bd=b"
  "bd-b-is-house|bar=0&t=2300&is=house&bd=b"
  "bd-b-is-yard|bar=0&t=2300&is=yard&bd=b"
  "bd-b-on-attack|bar=0&t=2300&on=attack&bd=b"
  "bd-b-on-swap|bar=0&t=2300&on=swap&bd=b"
  "bd-b-on-disk|bar=0&t=2300&on=disk&bd=b"
  "bd-b-on-update|bar=0&t=1250&on=update&bd=b"
  "bd-b-on-night|bar=0&t=2300&on=night&bd=b"
  "bd-b-on-sick|bar=0&t=2300&on=sick&bd=b"
  "bd-b-on-cpu|bar=0&t=2300&on=cpu&bd=b"
  "bd-b-on-ssh|bar=0&t=3450&on=ssh&bd=b"
  "bd-b-arm-battlement|bar=0&t=2300&is=battlement&arm=one&bd=b"
  "bd-b-swing-two-right-wind|bar=0&t=270&is=battlement&f=6&sw=1&arm=two&bd=b"
  "bd-b-swing-two-right-cut|bar=0&t=378&is=battlement&f=6&sw=1&arm=two&bd=b"
  "bd-b-swing-two-right-end|bar=0&t=495&is=battlement&f=6&sw=1&arm=two&bd=b"
  "bd-b-swing-two-left-wind|bar=0&t=1170&is=battlement&f=6&sw=1&arm=two&bd=b"
  "bd-b-swing-two-left-cut|bar=0&t=1278&is=battlement&f=6&sw=1&arm=two&bd=b"
  "bd-b-swing-two-left-end|bar=0&t=1395&is=battlement&f=6&sw=1&arm=two&bd=b"
  "bd-b-swing-one-right-wind|bar=0&t=270&is=battlement&f=6&sw=1&arm=one&bd=b"
  "bd-b-swing-one-right-cut|bar=0&t=378&is=battlement&f=6&sw=1&arm=one&bd=b"
  "bd-b-swing-one-right-end|bar=0&t=495&is=battlement&f=6&sw=1&arm=one&bd=b"
  "bd-b-swing-one-left-wind|bar=0&t=1170&is=battlement&f=6&sw=1&arm=one&bd=b"
  "bd-b-swing-one-left-cut|bar=0&t=1278&is=battlement&f=6&sw=1&arm=one&bd=b"
  "bd-b-swing-one-left-end|bar=0&t=1395&is=battlement&f=6&sw=1&arm=one&bd=b"
  "bd-b-goblin-bonk|bar=0&t=1660&is=battlement&e=goblin&bd=b"
  "bd-b-arm-goblin-bonk|bar=0&t=1708&is=battlement&e=goblin&arm=one&bd=b"
  "bd-b-settings-knight|bar=0&t=2300&is=battlement&set=knight&bd=b"
  "bd-c-is-battlement|bar=0&t=2300&is=battlement&bd=c"
  "bd-c-is-camp|bar=0&t=2300&is=camp&bd=c"
  "bd-c-is-house|bar=0&t=2300&is=house&bd=c"
  "bd-c-is-yard|bar=0&t=2300&is=yard&bd=c"
  "bd-c-on-attack|bar=0&t=2300&on=attack&bd=c"
  "bd-c-on-swap|bar=0&t=2300&on=swap&bd=c"
  "bd-c-on-disk|bar=0&t=2300&on=disk&bd=c"
  "bd-c-on-update|bar=0&t=1250&on=update&bd=c"
  "bd-c-on-night|bar=0&t=2300&on=night&bd=c"
  "bd-c-on-sick|bar=0&t=2300&on=sick&bd=c"
  "bd-c-on-cpu|bar=0&t=2300&on=cpu&bd=c"
  "bd-c-on-ssh|bar=0&t=3450&on=ssh&bd=c"
  "bd-c-arm-battlement|bar=0&t=2300&is=battlement&arm=one&bd=c"
  "bd-c-swing-two-right-wind|bar=0&t=270&is=battlement&f=6&sw=1&arm=two&bd=c"
  "bd-c-swing-two-right-cut|bar=0&t=378&is=battlement&f=6&sw=1&arm=two&bd=c"
  "bd-c-swing-two-right-end|bar=0&t=495&is=battlement&f=6&sw=1&arm=two&bd=c"
  "bd-c-swing-two-left-wind|bar=0&t=1170&is=battlement&f=6&sw=1&arm=two&bd=c"
  "bd-c-swing-two-left-cut|bar=0&t=1278&is=battlement&f=6&sw=1&arm=two&bd=c"
  "bd-c-swing-two-left-end|bar=0&t=1395&is=battlement&f=6&sw=1&arm=two&bd=c"
  "bd-c-swing-one-right-wind|bar=0&t=270&is=battlement&f=6&sw=1&arm=one&bd=c"
  "bd-c-swing-one-right-cut|bar=0&t=378&is=battlement&f=6&sw=1&arm=one&bd=c"
  "bd-c-swing-one-right-end|bar=0&t=495&is=battlement&f=6&sw=1&arm=one&bd=c"
  "bd-c-swing-one-left-wind|bar=0&t=1170&is=battlement&f=6&sw=1&arm=one&bd=c"
  "bd-c-swing-one-left-cut|bar=0&t=1278&is=battlement&f=6&sw=1&arm=one&bd=c"
  "bd-c-swing-one-left-end|bar=0&t=1395&is=battlement&f=6&sw=1&arm=one&bd=c"
  "bd-c-goblin-bonk|bar=0&t=1657&is=battlement&e=goblin&bd=c"
  "bd-c-arm-goblin-bonk|bar=0&t=1700&is=battlement&e=goblin&arm=one&bd=c"
  "bd-c-settings-knight|bar=0&t=2300&is=battlement&set=knight&bd=c"
  # the reference set for converting the scenes to pack data, beside the call records of
  # tests/web/scenes.test.js: each condition in each scene that can act it where no shot above shows
  # it, the helmet on in the house, the smithy's hammer raised, the yard's dummy struck, each monarch
  # in each skin no shot above shows, the devices in all seven places up and gone in every scene, and
  # every scene at 1400 by 600 and at 4:3 (960 by 720)
  "ref-battlement-backup|bar=0&t=2300&on=backup&sc=backup_overdue:battlement"
  "ref-battlement-device|bar=0&t=2300&is=battlement&on=device&dv=pi,camera,camera,machine!,vm,x"
  "ref-battlement-cpu|bar=0&t=2300&on=cpu&sc=cpu_hot:battlement"
  "ref-camp-attack|bar=0&t=2300&on=attack&sc=attack:camp"
  "ref-camp-backup|bar=0&t=2300&on=backup&sc=backup_overdue:camp"
  "ref-camp-pi|bar=0&t=2300&on=pi&sc=pi_silent:camp"
  "ref-camp-swap|bar=0&t=2300&is=camp&on=swap"
  "ref-house-device|bar=0&t=2300&is=house&on=device&dv=pi,camera,camera,machine!,vm,x"
  "ref-house-cpu|bar=0&t=2300&on=cpu&sc=cpu_hot:house"
  "ref-house-swap|bar=0&t=2300&is=house&on=swap"
  "ref-yard-attack|bar=0&t=2300&on=attack&sc=attack:yard"
  "ref-yard-disk|bar=0&t=2300&on=disk&sc=disk_full:yard"
  "ref-yard-backup|bar=0&t=2300&on=backup&sc=backup_overdue:yard"
  "ref-yard-device|bar=0&t=2300&is=yard&on=device&dv=pi,camera,camera,machine!,vm,x"
  "ref-yard-swap|bar=0&t=2300&is=yard&on=swap"
  "ref-cellar-backup|bar=0&t=2300&on=backup&sc=backup_overdue:cellar"
  "ref-cellar-cpu|bar=0&t=2300&on=cpu&sc=cpu_hot:cellar"
  "ref-house-helm-on|bar=0&t=2300&is=house&h=on"
  "ref-smithy-lift|bar=0&t=2300&on=update"
  "ref-yard-struck|bar=0&t=2600&on=cpu"
  "ref-mon-a-fair|bar=0&t=3450&on=ssh&mon=a&ms=fair"
  "ref-mon-a-warm|bar=0&t=3450&on=ssh&mon=a&ms=warm"
  "ref-mon-a-golden|bar=0&t=3450&on=ssh&mon=a&ms=golden"
  "ref-mon-a-brown|bar=0&t=3450&on=ssh&mon=a&ms=brown"
  "ref-mon-a-deep|bar=0&t=3450&on=ssh&mon=a&ms=deep"
  "ref-mon-b-fair|bar=0&t=3450&on=ssh&mon=b&ms=fair"
  "ref-mon-b-warm|bar=0&t=3450&on=ssh&mon=b&ms=warm"
  "ref-mon-b-golden|bar=0&t=3450&on=ssh&mon=b&ms=golden"
  "ref-mon-b-tan|bar=0&t=3450&on=ssh&mon=b&ms=tan"
  "ref-mon-b-brown|bar=0&t=3450&on=ssh&mon=b&ms=brown"
  "ref-mon-c-warm|bar=0&t=3450&on=ssh&mon=c&ms=warm"
  "ref-mon-c-golden|bar=0&t=3450&on=ssh&mon=c&ms=golden"
  "ref-mon-c-tan|bar=0&t=3450&on=ssh&mon=c&ms=tan"
  "ref-mon-c-deep|bar=0&t=3450&on=ssh&mon=c&ms=deep"
  "ref-devices-up-battlement|bar=0&t=2300&is=battlement&dv=pi,camera,camera,camera,machine,vm,machine"
  "ref-devices-gone-battlement|bar=0&t=2300&is=battlement&dv=pi!,camera!,camera!,camera!,machine!,vm!,machine!"
  "ref-devices-up-camp|bar=0&t=2300&is=camp&dv=pi,camera,camera,camera,machine,vm,machine"
  "ref-devices-gone-camp|bar=0&t=2300&is=camp&dv=pi!,camera!,camera!,camera!,machine!,vm!,machine!"
  "ref-devices-up-house|bar=0&t=2300&is=house&dv=pi,camera,camera,camera,machine,vm,machine"
  "ref-devices-gone-house|bar=0&t=2300&is=house&dv=pi!,camera!,camera!,camera!,machine!,vm!,machine!"
  "ref-devices-up-yard|bar=0&t=2300&is=yard&dv=pi,camera,camera,camera,machine,vm,machine"
  "ref-devices-gone-yard|bar=0&t=2300&is=yard&dv=pi!,camera!,camera!,camera!,machine!,vm!,machine!"
  "ref-devices-up-cellar|bar=0&t=2300&on=disk&dv=pi,camera,camera,camera,machine,vm,machine"
  "ref-devices-gone-cellar|bar=0&t=2300&on=disk&dv=pi!,camera!,camera!,camera!,machine!,vm!,machine!"
  "ref-devices-up-smithy|bar=0&t=2300&on=update&dv=pi,camera,camera,camera,machine,vm,machine"
  "ref-devices-gone-smithy|bar=0&t=2300&on=update&dv=pi!,camera!,camera!,camera!,machine!,vm!,machine!"
  "ref-devices-up-court|bar=0&t=3450&on=ssh&dv=pi,camera,camera,camera,machine,vm,machine"
  "ref-devices-gone-court|bar=0&t=3450&on=ssh&dv=pi!,camera!,camera!,camera!,machine!,vm!,machine!"
  "ref-wide-battlement|bar=0&t=2300&is=battlement|1400,600"
  "ref-wide-camp|bar=0&t=2300&is=camp|1400,600"
  "ref-wide-house|bar=0&t=2300&is=house|1400,600"
  "ref-wide-yard|bar=0&t=2300&is=yard|1400,600"
  "ref-wide-cellar|bar=0&t=2300&on=disk|1400,600"
  "ref-wide-smithy|bar=0&t=2300&on=update|1400,600"
  "ref-wide-court|bar=0&t=3450&on=ssh|1400,600"
  "ref-43-battlement|bar=0&t=2300&is=battlement|960,720"
  "ref-43-camp|bar=0&t=2300&is=camp|960,720"
  "ref-43-house|bar=0&t=2300&is=house|960,720"
  "ref-43-yard|bar=0&t=2300&is=yard|960,720"
  "ref-43-cellar|bar=0&t=2300&on=disk|960,720"
  "ref-43-smithy|bar=0&t=2300&on=update|960,720"
  "ref-43-court|bar=0&t=3450&on=ssh|960,720"
  # the free items of the base pack 1.4.0: the longsword and the mace by arm=, the gear by the look
  # hooks sh= hm= ps= bo= so= am= hn= lg= ft= bk=. Each weapon standing, in the swat and the attack;
  # the shields; the gear at rest in the house and the mace's head on the smithy's anvil; three whole
  # looks, one per new helmet, in the battlement, the camp and the yard; the new hair, under a helmet
  # too; the cloak and the cape in the attack, with the cellar's crate and in the bloat; the
  # sleeper's long hair; the same on Broad and Slim; and the settings screen's knight page with every
  # row in view, the shield greyed beside the greatsword, and the plume greyed with the mail coif.
  # The gear hooks are read by main.js; without them these shots show the default gear
  "free-longsword|bar=0&t=2300&is=battlement&arm=longsword"
  "free-longsword-swat|bar=0&t=470&is=battlement&f=6&sw=1&arm=longsword"
  "free-longsword-swat-left|bar=0&t=1330&is=battlement&f=6&sw=1&arm=longsword"
  "free-mace-round|bar=0&t=2300&is=battlement&arm=mace_and_shield&sh=round"
  "free-mace-attack|bar=0&t=2300&on=attack&arm=mace_and_shield&sh=kite"
  "free-mace-swat-left|bar=0&t=1330&is=battlement&f=6&sw=1&arm=mace_and_shield&sh=kite"
  "free-kite-yard|bar=0&t=2470&on=cpu&arm=one&sh=kite"
  "free-round-swat-left|bar=0&t=1330&is=battlement&f=6&sw=1&arm=one&sh=round"
  "free-mace-update|bar=0&t=1250&on=update&arm=mace_and_shield&sh=kite"
  "free-house-kettle|bar=0&t=2300&is=house&arm=mace_and_shield&sh=round&hm=kettle&ps=feather"
  "free-house-coif|bar=0&t=2300&is=house&arm=longsword&hm=coif"
  "free-house-bascinet|bar=0&t=2300&is=house&arm=one&sh=kite&hm=bascinet&ps=horsehair&pm=white"
  "free-look-kettle|bar=0&t=2300&is=battlement&hm=kettle&ps=feather&bo=cuirass&so=lames&am=mail&hn=leather&lg=mail&ft=sabatons&bk=cloak&pm=gold"
  "free-look-coif|bar=0&t=2300&is=camp&arm=mace_and_shield&sh=round&hm=coif&bo=gambeson&so=leather&am=padded&hn=mail&lg=hose&ft=shoes&bk=cape&tb=forest"
  "free-look-bascinet|bar=0&t=2300&is=yard&arm=longsword&hm=bascinet&ps=horsehair&bo=cuirass&am=padded&hn=mail&lg=mail&ft=shoes&bk=cape&tb=wine&pm=white"
  "free-hair-long|bar=0&t=2300&is=battlement&h=off&hy=long&hc=auburn&sk=tan"
  "free-hair-long-helmet|bar=0&t=2300&is=battlement&hy=long&hc=blonde&hm=bascinet&ps=feather"
  "free-hair-close|bar=0&t=2300&on=cpu&h=off&hy=close&hc=black&sk=deep"
  "free-attack-cloak|bar=0&t=2300&on=attack&arm=longsword&hm=kettle&bk=cloak&pm=royal"
  "free-disk-cape|bar=0&t=2300&on=disk&bo=gambeson&bk=cape&tb=teal"
  "free-swap-cuirass|bar=0&t=2300&on=swap&bo=cuirass&am=mail&so=lames&bk=cloak"
  "free-night-long|bar=0&t=2300&on=night&hy=long&hc=silver"
  "free-bd-b-look|bar=0&t=2300&is=battlement&bd=b&hm=kettle&ps=feather&bo=cuirass&so=lames&am=mail&hn=leather&lg=mail&ft=sabatons&bk=cloak&pm=gold"
  "free-bd-c-look|bar=0&t=2300&is=battlement&bd=c&arm=mace_and_shield&sh=round&hm=coif&bo=gambeson&so=leather&am=padded&hn=mail&lg=hose&ft=shoes&bk=cape&tb=forest"
  "free-bd-b-swat-mace|bar=0&t=1330&is=battlement&f=6&sw=1&bd=b&arm=mace_and_shield&sh=kite"
  "free-bd-c-swat-longsword|bar=0&t=470&is=battlement&f=6&sw=1&bd=c&arm=longsword"
  "free-bd-b-attack|bar=0&t=2300&on=attack&bd=b&arm=mace_and_shield&sh=round&bo=gambeson&bk=cape"
  "free-bd-c-attack|bar=0&t=2300&on=attack&bd=c&arm=longsword&bo=cuirass&bk=cloak&hm=bascinet&ps=horsehair"
  "free-bd-b-hair-long|bar=0&t=2300&is=battlement&h=off&bd=b&hy=long&hc=dark"
  "free-bd-c-hair-close|bar=0&t=2300&is=battlement&h=off&bd=c&hy=close&hc=blonde"
  "free-settings-knight|bar=0&t=2300&is=battlement&set=knight|1480,2800"
  "free-settings-coif-cloak|bar=0&t=2300&is=battlement&set=knight&arm=mace_and_shield&sh=kite&hm=coif&bk=cloak|1480,2800"
  "free-settings-bd-b|bar=0&t=2300&is=battlement&set=knight&bd=b&hm=kettle&ps=feather&bo=cuirass&so=lames&am=mail&hn=leather&lg=mail&ft=sabatons&bk=cloak&pm=gold|1480,2800"
  "free-settings-bd-c|bar=0&t=2300&is=battlement&set=knight&bd=c&arm=mace_and_shield&sh=round&hm=coif&bo=gambeson&so=leather&am=padded&hn=mail&lg=hose&ft=shoes&bk=cape&tb=forest|1480,2800"
  # the crossbow of the base pack 1.5.0, which fires (arm=crossbow): standing; the swat by shot, a
  # bolt's burst at a fly on the right, the turn across the body and a shot to the left; practice
  # from 300 short of the dummy, the bolt in flight and the dummy struck; the goblin on the
  # battlement after the step back, the bolt in flight and the hit, and the bolt in flight at the
  # camp; the attack aimed; on the house's pegs and across the smithy's anvil with no hot tip;
  # slung on the back in the cellar; the swat to the left on Broad and the attack on Slim; and the
  # settings screen's knight page with the crossbow chosen and the shield greyed beside it
  "free-crossbow|bar=0&t=2300&is=battlement&arm=crossbow"
  "free-crossbow-swat|bar=0&t=1090&is=battlement&f=6&sw=1&arm=crossbow"
  "free-crossbow-swat-turn|bar=0&t=1230&is=battlement&f=6&sw=1&arm=crossbow"
  "free-crossbow-swat-left|bar=0&t=1690&is=battlement&f=6&sw=1&arm=crossbow"
  "free-crossbow-practice|bar=0&t=490&is=yard&kx=82&arm=crossbow"
  "free-crossbow-practice-hit|bar=0&t=560&is=yard&kx=82&arm=crossbow"
  "free-crossbow-goblin-step|bar=0&t=500&is=battlement&e=goblin&arm=crossbow"
  "free-crossbow-goblin-shot|bar=0&t=1440&is=battlement&e=goblin&arm=crossbow"
  "free-crossbow-goblin-hit|bar=0&t=1470&is=battlement&e=goblin&arm=crossbow"
  "free-crossbow-camp-goblin|bar=0&t=1440&is=camp&e=goblin&arm=crossbow"
  "free-crossbow-attack|bar=0&t=2300&on=attack&arm=crossbow"
  "free-crossbow-house|bar=0&t=2300&is=house&arm=crossbow"
  "free-crossbow-update|bar=0&t=1250&on=update&arm=crossbow"
  "free-crossbow-cellar|bar=0&t=2300&on=disk&arm=crossbow"
  "free-crossbow-bd-b-swat-left|bar=0&t=1690&is=battlement&f=6&sw=1&bd=b&arm=crossbow"
  "free-crossbow-bd-c-attack|bar=0&t=2300&on=attack&bd=c&arm=crossbow"
  "free-crossbow-settings|bar=0&t=2300&is=battlement&set=knight&arm=crossbow|1480,2800"
  # the World page with nothing set, at 960 by 600 and on the tablet; with parts the address
  # changes from the world, each beside the world's own; and the status page's World, Parts and
  # Fallbacks, a fallback among them (the camp cannot act a full disk)
  "settings-world|bar=0&t=2300&is=battlement&set=world"
  "settings-world-tablet|bar=0&t=2300&is=camp&set=world|1480,924"
  "settings-world-changed|bar=0&t=2300&is=camp&set=world&tb=forest&arm=one|1480,924"
  "settings-status-world|bar=0&t=2300&is=camp&set=status&tb=forest&sc=disk_full:camp|1480,924"
  # the Decorate page on the camp, with the world's own layout, at 960 by 600, on the tablet and on
  # the desktop; an item of the stores chosen (dp=), the cellar's places lit where it fits and dim
  # where it does not; a placed item chosen, PUT AWAY in place of the tray's label; and mid-drag
  # (dg=): the horn lifted off the scene over the tray, the horn over the camp's free place, and the
  # candle from the tray over the cellar's shelf
  "settings-decorate|bar=0&t=2300&is=battlement&set=decorate&ds=camp"
  "settings-decorate-tablet|bar=0&t=2300&is=battlement&set=decorate&ds=camp|1480,924"
  "settings-decorate-desktop|bar=0&t=2300&is=battlement&set=decorate&ds=camp|1920,1080"
  "settings-decorate-chosen|bar=0&t=2300&is=battlement&set=decorate&ds=cellar&dp=hanging|1480,924"
  "settings-decorate-chosen-small|bar=0&t=2300&is=battlement&set=decorate&ds=cellar&dp=hanging"
  "settings-decorate-picked|bar=0&t=2300&is=battlement&set=decorate&ds=camp&dp=horn|1920,1080"
  "settings-decorate-drag|bar=0&t=2300&is=battlement&set=decorate&ds=camp&dg=horn:480,690"
  "settings-decorate-drag-tablet|bar=0&t=2300&is=battlement&set=decorate&ds=camp&dg=horn:820,430|1480,924"
  "settings-decorate-drag-desktop|bar=0&t=2300&is=battlement&set=decorate&ds=cellar&dg=candle:300,230|1920,1080"
  # the mouser cat. Every shot above shows it resting at its spot, calico; these show it in the
  # ginger coat (pc=) at each of its eight spots, and catching. A fly of f= comes at -5000 ms, or
  # at fa=; one fly in the house while streaming buzzes until 13730, and the cat sits up alert from
  # 11230, stalks from 13730, leaps at 15530 and meets the fly at 15910, lands, is pleased from
  # 16680 and walks back from 18480. A fly that comes at 600 with the goblin is the cat's, since the
  # knight is busy: the cat looks up at once, and meets it at 22446, long after the goblin has gone.
  # Five flies indoors leave three on screen, and the cellar, a warning, has none
  "cat-ginger-battlement|bar=0&t=2300&is=battlement&pc=ginger"
  "cat-ginger-camp|bar=0&t=2300&is=camp&pc=ginger"
  "cat-ginger-yard|bar=0&t=2300&is=yard&pc=ginger"
  "cat-ginger-house|bar=0&t=2300&is=house&pc=ginger"
  "cat-ginger-night|bar=0&t=2300&on=night&pc=ginger"
  "cat-ginger-cellar|bar=0&t=2300&on=disk&pc=ginger"
  "cat-ginger-smithy|bar=0&t=1250&on=update&pc=ginger"
  "cat-ginger-court|bar=0&t=3450&on=ssh&pc=ginger"
  "cat-house-notice|bar=0&t=800&on=plex&is=house&f=1&fa=0"
  "cat-house-alert|bar=0&t=12500&on=plex&is=house&f=1"
  "cat-house-stalk|bar=0&t=14500&on=plex&is=house&f=1"
  "cat-house-pounce|bar=0&t=15870&on=plex&is=house&f=1"
  "cat-house-poof|bar=0&t=15990&on=plex&is=house&f=1"
  "cat-house-pleased|bar=0&t=17200&on=plex&is=house&f=1"
  "cat-house-walk|bar=0&t=19500&on=plex&is=house&f=1"
  "cat-house-pounce-ginger|bar=0&t=15870&on=plex&is=house&f=1&pc=ginger"
  "cat-night-pounce|bar=0&t=15870&on=night&f=1"
  "cat-smithy-pounce|bar=0&t=15870&on=update&f=1"
  "cat-court-pounce|bar=0&t=15870&on=ssh&f=1"
  "cat-goblin-notice|bar=0&t=1500&is=battlement&e=goblin&f=1&fa=600"
  "cat-goblin-pounce|bar=0&t=22406&is=battlement&e=goblin&f=1&fa=600"
  "cat-camp-goblin-pounce|bar=0&t=22406&is=camp&e=goblin&f=1&fa=600"
  "cat-yard-crate-pounce|bar=0&t=22406&is=yard&e=crate&f=1&fa=600"
  "cat-house-three|bar=0&t=2300&is=house&f=5"
  "cat-cellar-none|bar=0&t=2300&on=disk&f=3"
  "cat-settings-pet|bar=0&t=2300&is=house&set=pet"
  "cat-settings-pet-tablet|bar=0&t=2300&is=house&set=pet|1480,924"
  "cat-settings-pet-ginger|bar=0&t=2300&is=house&set=pet&pc=ginger|1480,924"
  # the streams' line and badge, with the demo's invented streams: st= how many play (3 without
  # it), sm= the collector's setting show. The line takes each stream for 8 seconds by the clock,
  # so t=2300 shows the first of three and t=10300 the second. One stream has no "1 of 1"; titles
  # leaves the names out and count the titles too. Under a full disk and running hot, with two
  # streams, the badge stands beside +1 MORE at each headline size, and alone at court
  "streams-three-1|bar=0&t=2300&on=plex&st=3"
  "streams-three-2|bar=0&t=10300&on=plex&st=3"
  "streams-one|bar=0&t=2300&on=plex&st=1"
  "streams-titles|bar=0&t=10300&on=plex&sm=titles"
  "streams-count|bar=0&t=2300&on=plex&sm=count"
  "streams-badge-s|bar=0&t=2300&on=disk,cpu,plex&st=2&hs=s"
  "streams-badge-m|bar=0&t=2300&on=disk,cpu,plex&st=2&hs=m"
  "streams-badge-l|bar=0&t=2300&on=disk,cpu,plex&st=2&hs=l"
  "streams-badge-court|bar=0&t=3450&on=ssh,plex&st=2"
  # the sky (format 1.5, docs/shots.md): each with time frozen at 0 and the sky's clock on 3 December
  # 2026 by tod=, the demo's sun day (sunrise 07:47, sunset 15:53). The four phases in clear calm
  # weather in each scene that shows the sky
  "sky-phase-battlement-dawn|bar=0&t=0&is=battlement&tod=2026-12-03T07:47&wx=clear&wn=calm"
  "sky-phase-battlement-day|bar=0&t=0&is=battlement&tod=2026-12-03T12:00&wx=clear&wn=calm"
  "sky-phase-battlement-dusk|bar=0&t=0&is=battlement&tod=2026-12-03T15:53&wx=clear&wn=calm"
  "sky-phase-battlement-night|bar=0&t=0&is=battlement&tod=2026-12-03T22:00&wx=clear&wn=calm"
  "sky-phase-camp-dawn|bar=0&t=0&is=camp&tod=2026-12-03T07:47&wx=clear&wn=calm"
  "sky-phase-camp-day|bar=0&t=0&is=camp&tod=2026-12-03T12:00&wx=clear&wn=calm"
  "sky-phase-camp-dusk|bar=0&t=0&is=camp&tod=2026-12-03T15:53&wx=clear&wn=calm"
  "sky-phase-camp-night|bar=0&t=0&is=camp&tod=2026-12-03T22:00&wx=clear&wn=calm"
  "sky-phase-yard-dawn|bar=0&t=0&is=yard&tod=2026-12-03T07:47&wx=clear&wn=calm"
  "sky-phase-yard-day|bar=0&t=0&is=yard&tod=2026-12-03T12:00&wx=clear&wn=calm"
  "sky-phase-yard-dusk|bar=0&t=0&is=yard&tod=2026-12-03T15:53&wx=clear&wn=calm"
  "sky-phase-yard-night|bar=0&t=0&is=yard&tod=2026-12-03T22:00&wx=clear&wn=calm"
  "sky-phase-house-dawn|bar=0&t=0&is=house&tod=2026-12-03T07:47&wx=clear&wn=calm"
  "sky-phase-house-day|bar=0&t=0&is=house&tod=2026-12-03T12:00&wx=clear&wn=calm"
  "sky-phase-house-dusk|bar=0&t=0&is=house&tod=2026-12-03T15:53&wx=clear&wn=calm"
  "sky-phase-house-night|bar=0&t=0&is=house&tod=2026-12-03T22:00&wx=clear&wn=calm"
  # each weather state on the battlement at noon and at night, calm
  "sky-wx-battlement-clear-noon|bar=0&t=0&is=battlement&tod=2026-12-03T12:00&wx=clear&wn=calm"
  "sky-wx-battlement-clear-night|bar=0&t=0&is=battlement&tod=2026-12-03T22:00&wx=clear&wn=calm"
  "sky-wx-battlement-cloud-noon|bar=0&t=0&is=battlement&tod=2026-12-03T12:00&wx=cloud&wn=calm"
  "sky-wx-battlement-cloud-night|bar=0&t=0&is=battlement&tod=2026-12-03T22:00&wx=cloud&wn=calm"
  "sky-wx-battlement-overcast-noon|bar=0&t=0&is=battlement&tod=2026-12-03T12:00&wx=overcast&wn=calm"
  "sky-wx-battlement-overcast-night|bar=0&t=0&is=battlement&tod=2026-12-03T22:00&wx=overcast&wn=calm"
  "sky-wx-battlement-fog-noon|bar=0&t=0&is=battlement&tod=2026-12-03T12:00&wx=fog&wn=calm"
  "sky-wx-battlement-fog-night|bar=0&t=0&is=battlement&tod=2026-12-03T22:00&wx=fog&wn=calm"
  "sky-wx-battlement-drizzle-noon|bar=0&t=0&is=battlement&tod=2026-12-03T12:00&wx=drizzle&wn=calm"
  "sky-wx-battlement-drizzle-night|bar=0&t=0&is=battlement&tod=2026-12-03T22:00&wx=drizzle&wn=calm"
  "sky-wx-battlement-rain-noon|bar=0&t=0&is=battlement&tod=2026-12-03T12:00&wx=rain&wn=calm"
  "sky-wx-battlement-rain-night|bar=0&t=0&is=battlement&tod=2026-12-03T22:00&wx=rain&wn=calm"
  "sky-wx-battlement-heavy-rain-noon|bar=0&t=0&is=battlement&tod=2026-12-03T12:00&wx=heavy_rain&wn=calm"
  "sky-wx-battlement-heavy-rain-night|bar=0&t=0&is=battlement&tod=2026-12-03T22:00&wx=heavy_rain&wn=calm"
  "sky-wx-battlement-sleet-noon|bar=0&t=0&is=battlement&tod=2026-12-03T12:00&wx=sleet&wn=calm"
  "sky-wx-battlement-sleet-night|bar=0&t=0&is=battlement&tod=2026-12-03T22:00&wx=sleet&wn=calm"
  "sky-wx-battlement-snow-noon|bar=0&t=0&is=battlement&tod=2026-12-03T12:00&wx=snow&wn=calm"
  "sky-wx-battlement-snow-night|bar=0&t=0&is=battlement&tod=2026-12-03T22:00&wx=snow&wn=calm"
  "sky-wx-battlement-thunder-noon|bar=0&t=0&is=battlement&tod=2026-12-03T12:00&wx=thunder&wn=calm"
  "sky-wx-battlement-thunder-night|bar=0&t=0&is=battlement&tod=2026-12-03T22:00&wx=thunder&wn=calm"
  # the wind in the camp's trees, its smoke and the rain at noon
  "sky-wind-camp-calm|bar=0&t=0&is=camp&tod=2026-12-03T12:00&wx=rain&wn=calm"
  "sky-wind-camp-breezy|bar=0&t=0&is=camp&tod=2026-12-03T12:00&wx=rain&wn=breezy"
  "sky-wind-camp-strong|bar=0&t=0&is=camp&tod=2026-12-03T12:00&wx=rain&wn=strong"
  # the lightning at the first flicker of the first strike, 1 599 ms in, with the flash on and off
  "sky-flash-on|bar=0&t=1620&is=battlement&tod=2026-12-03T22:00&wx=thunder&wn=strong&lt=on"
  "sky-flash-off|bar=0&t=1620&is=battlement&tod=2026-12-03T22:00&wx=thunder&wn=strong&lt=off"
  # the shadows: the sun through the day, overcast, the moon, the torch, the fire, the sconce, a window,
  # and the lights indoors
  "sky-shadow-battlement-0840|bar=0&t=0&is=battlement&tod=2026-12-03T08:40&wx=clear&wn=calm"
  "sky-shadow-battlement-noon|bar=0&t=0&is=battlement&tod=2026-12-03T12:00&wx=clear&wn=calm"
  "sky-shadow-battlement-1515|bar=0&t=0&is=battlement&tod=2026-12-03T15:15&wx=clear&wn=calm"
  "sky-shadow-battlement-overcast|bar=0&t=0&is=battlement&tod=2026-12-03T12:00&wx=overcast&wn=calm"
  "sky-shadow-battlement-moon|bar=0&t=0&is=battlement&tod=2026-12-03T22:00&wx=clear&wn=calm"
  "sky-shadow-battlement-torch|bar=0&t=0&is=battlement&tod=2026-12-03T22:00&wx=cloud&kx=110&wn=calm"
  "sky-shadow-camp-fire|bar=0&t=0&is=camp&tod=2026-12-03T22:00&wx=clear&kx=120&wn=calm"
  "sky-shadow-yard-sconce|bar=0&t=0&is=yard&tod=2026-12-03T18:00&wx=cloud&kx=100&wn=calm"
  "sky-shadow-house-noon|bar=0&t=0&is=house&tod=2026-12-03T12:00&wx=clear&wn=calm"
  "sky-shadow-house-night|bar=0&t=0&is=house&tod=2026-12-03T22:00&wx=clear&wn=calm"
  "sky-shadow-smithy|bar=0&t=0&on=update&tod=2026-12-03T22:00&wx=clear&wn=calm"
  "sky-shadow-cellar|bar=0&t=0&on=disk&tod=2026-12-03T22:00&wx=clear&wn=calm"
  "sky-shadow-court|bar=0&t=0&on=ssh&tod=2026-12-03T22:00&wx=clear&wn=calm"
  # the slow changes: snow half settled, the ground drying under a rainbow, a phase half faded in and
  # rain half faded into clear
  "sky-slow-yard-snow-half|bar=0&t=0&is=yard&tod=2026-12-03T12:00&wx=snow&wxa=cloud:30&wn=calm"
  "sky-slow-battlement-rainbow|bar=0&t=0&is=battlement&tod=2026-12-03T14:00&wx=clear&wxa=rain:5&wn=calm"
  "sky-slow-battlement-dusk-fade|bar=0&t=0&is=battlement&tod=2026-12-03T15:23:45&wx=clear&wn=calm"
  "sky-slow-battlement-rain-fade|bar=0&t=0&is=battlement&tod=2026-12-03T12:00&wx=clear&wxa=rain:0.75&wn=calm"
  # the house's window
  "sky-house-0800-fog|bar=0&t=0&is=house&tod=2026-12-03T08:00&wx=fog&wn=calm"
  "sky-house-dusk-rain|bar=0&t=0&is=house&tod=2026-12-03T15:53&wx=rain&wn=breezy"
  "sky-house-night-snow|bar=0&t=0&is=house&tod=2026-12-03T22:00&wx=snow&wn=calm"
  "sky-house-night-thunder|bar=0&t=0&is=house&tod=2026-12-03T22:00&wx=thunder&wn=strong"
  "sky-house-noon-cloud|bar=0&t=0&is=house&tod=2026-12-03T12:00&wx=cloud&wn=breezy"
  # the knight asleep: at dawn in clear weather, and at night in the rain
  "sky-asleep-dawn|bar=0&t=0&on=night&tod=2026-12-03T07:47&wx=clear&wn=calm"
  "sky-asleep-night-rain|bar=0&t=0&on=night&tod=2026-12-03T22:00&wx=rain&wn=breezy"
  # the decorations (format 1.6): each scene with the full set placed and every device place full,
  # by night (the frozen clock's 22:00) and, in the four that show the sky, by day
  "decor-battlement|bar=0&t=2300&is=battlement&$FULL&$DECOR_FULL"
  "decor-camp|bar=0&t=2300&is=camp&$FULL&$DECOR_FULL"
  "decor-yard|bar=0&t=2300&is=yard&$FULL&$DECOR_FULL"
  "decor-house|bar=0&t=2300&is=house&$FULL&$DECOR_FULL"
  "decor-smithy|bar=0&t=2300&is=smithy&$FULL&$DECOR_FULL"
  "decor-cellar|bar=0&t=2300&on=disk&$FULL&$DECOR_FULL"
  "decor-court|bar=0&t=2300&on=ssh&$FULL&$DECOR_FULL"
  "decor-battlement-day|bar=0&t=2300&is=battlement&tod=12:00&$FULL&$DECOR_FULL"
  "decor-camp-day|bar=0&t=2300&is=camp&tod=12:00&$FULL&$DECOR_FULL"
  "decor-yard-day|bar=0&t=2300&is=yard&tod=12:00&$FULL&$DECOR_FULL"
  "decor-house-day|bar=0&t=2300&is=house&tod=12:00&$FULL&$DECOR_FULL"
  # Midwinter (format 1.10), each with sn=midwinter so that it holds whatever the day: the seven scenes
  # with the decoration places as the world starts them and a Pi, a camera and a machine; the same
  # with every decoration place and device place full; and the camp with the seasons switched off,
  # which is is-camp
  "season-battlement|bar=0&t=2300&is=battlement&$PI_MIX&sn=midwinter"
  "season-camp|bar=0&t=2300&is=camp&$PI_MIX&sn=midwinter"
  "season-yard|bar=0&t=2300&is=yard&$PI_MIX&sn=midwinter"
  "season-house|bar=0&t=2300&is=house&$PI_MIX&sn=midwinter"
  "season-smithy|bar=0&t=2300&is=smithy&$PI_MIX&sn=midwinter"
  "season-cellar|bar=0&t=2300&on=disk&$PI_MIX&sn=midwinter"
  "season-court|bar=0&t=2300&on=ssh&$PI_MIX&sn=midwinter"
  "season-full-battlement|bar=0&t=2300&is=battlement&$FULL&$DECOR_FULL&sn=midwinter"
  "season-full-camp|bar=0&t=2300&is=camp&$FULL&$DECOR_FULL&sn=midwinter"
  "season-full-yard|bar=0&t=2300&is=yard&$FULL&$DECOR_FULL&sn=midwinter"
  "season-full-house|bar=0&t=2300&is=house&$FULL&$DECOR_FULL&sn=midwinter"
  "season-full-smithy|bar=0&t=2300&is=smithy&$FULL&$DECOR_FULL&sn=midwinter"
  "season-full-cellar|bar=0&t=2300&on=disk&$FULL&$DECOR_FULL&sn=midwinter"
  "season-full-court|bar=0&t=2300&on=ssh&$FULL&$DECOR_FULL&sn=midwinter"
  "season-off|bar=0&t=2300&is=camp&$CAMS&sn=midwinter&se=off"
  # the ten occasions (the pack's 0.17.0), each by its own sn=, two shots: the house, and the battlement
  # or the camp, whichever shows its set best; the five from St Patrick's Day to the harvest, and the
  # house on Valentine's Day, at noon, and the rest at night
  "season-valentine-house|bar=0&t=2300&is=house&tod=12:00&$PI_MIX&sn=valentine"
  "season-valentine-battlement|bar=0&t=2300&is=battlement&$PI_MIX&sn=valentine"
  "season-stpatrick-house|bar=0&t=2300&is=house&tod=12:00&$PI_MIX&sn=stpatrick"
  "season-stpatrick-camp|bar=0&t=2300&is=camp&tod=12:00&$PI_MIX&sn=stpatrick"
  "season-blossom-house|bar=0&t=2300&is=house&tod=12:00&$PI_MIX&sn=blossom"
  "season-blossom-battlement|bar=0&t=2300&is=battlement&tod=12:00&$PI_MIX&sn=blossom"
  "season-pride-house|bar=0&t=2300&is=house&tod=12:00&$PI_MIX&sn=pride"
  "season-pride-camp|bar=0&t=2300&is=camp&tod=12:00&$PI_MIX&sn=pride"
  "season-solstice-house|bar=0&t=2300&is=house&tod=12:00&$PI_MIX&sn=solstice"
  "season-solstice-battlement|bar=0&t=2300&is=battlement&tod=12:00&$PI_MIX&sn=solstice"
  "season-harvest-house|bar=0&t=2300&is=house&tod=12:00&$PI_MIX&sn=harvest"
  "season-harvest-battlement|bar=0&t=2300&is=battlement&tod=12:00&$PI_MIX&sn=harvest"
  "season-halloween-house|bar=0&t=2300&is=house&$PI_MIX&sn=halloween"
  "season-halloween-camp|bar=0&t=2300&is=camp&$PI_MIX&sn=halloween"
  "season-bonfire-house|bar=0&t=2300&is=house&$PI_MIX&sn=bonfire"
  "season-bonfire-battlement|bar=0&t=2300&is=battlement&$PI_MIX&sn=bonfire"
  "season-household-house|bar=0&t=2300&is=house&$PI_MIX&sn=household"
  "season-household-battlement|bar=0&t=2300&is=battlement&$PI_MIX&sn=household"
  "season-anniversary-house|bar=0&t=2300&is=house&$PI_MIX&sn=anniversary"
  "season-anniversary-battlement|bar=0&t=2300&is=battlement&$PI_MIX&sn=anniversary"
  # the Decorate page on the camp with Midwinter on, at 960 by 600 and the tablet's size: the arch and
  # the sprig in their own places, and with dc= leaving decor1 empty, the wreath in it, all three
  # drawn lighter, decor1 free under the wreath, and the line that says whose they are
  "settings-decorate-lent|bar=0&t=2300&is=battlement&set=decorate&ds=camp&dc=camp.decor2:shield&sn=midwinter"
  "settings-decorate-lent-tablet|bar=0&t=2300&is=battlement&set=decorate&ds=camp&dc=camp.decor2:shield&sn=midwinter|1480,924"
  # the realm, each with rp= so the figures are fixed: the tally (format 1.8) in the seven scenes by
  # day, and in the camp, the yard, the house and the cellar at night; the total at each length, four
  # figures, 48,100 in full and 1.4M; the knight's birdcage in the camp, under the owner's pennant in
  # the yard; the realm off, which is is-camp with no tally; and the Realm entry's Shop and Economy
  # tabs, each at the tablet's size too
  "realm-battlement|bar=0&t=2300&is=battlement&tod=12:00&rp=4812"
  "realm-camp|bar=0&t=2300&is=camp&tod=12:00&rp=4812"
  "realm-yard|bar=0&t=2300&is=yard&tod=12:00&rp=4812"
  "realm-house|bar=0&t=2300&is=house&tod=12:00&rp=4812"
  "realm-smithy|bar=0&t=2300&is=smithy&tod=12:00&rp=4812"
  "realm-cellar|bar=0&t=2300&on=disk&tod=12:00&rp=4812"
  "realm-court|bar=0&t=2300&on=ssh&tod=12:00&rp=4812"
  "realm-night-camp|bar=0&t=2300&is=camp&rp=4812"
  "realm-night-yard|bar=0&t=2300&is=yard&rp=4812"
  "realm-night-house|bar=0&t=2300&is=house&rp=4812"
  "realm-night-cellar|bar=0&t=2300&on=disk&rp=4812"
  "realm-figures-9999|bar=0&t=2300&is=camp&tod=12:00&rp=9999"
  "realm-figures-48100|bar=0&t=2300&is=camp&tod=12:00&rp=48100"
  "realm-figures-1400000|bar=0&t=2300&is=camp&tod=12:00&rp=1400000"
  "realm-knight|bar=0&t=2300&is=camp&tod=12:00&rp=4812&ro=birdcage,pennant&rk=camp:decor2:birdcage,yard:decor2:pennant&dc=yard.decor2:pennant"
  "realm-off|bar=0&t=2300&is=camp&$CAMS&rp=off"
  # the home upgrades (format 1.11), each owned alone by ro=, by night and at noon: the great banner on
  # the battlement, the striped pavilion at the camp, the palisade in the yard and the stone wall that
  # takes its place, the copper hood in the smithy and the four-poster in the house; then the knight
  # asleep in the four-poster and ill under its canopy
  "upgrade-banner|bar=0&t=2300&is=battlement&ro=home.banner"
  "upgrade-banner-day|bar=0&t=2300&is=battlement&tod=12:00&ro=home.banner"
  "upgrade-pavilion|bar=0&t=2300&is=camp&ro=home.pavilion"
  "upgrade-pavilion-day|bar=0&t=2300&is=camp&tod=12:00&ro=home.pavilion"
  "upgrade-palisade|bar=0&t=2300&is=yard&ro=home.palisade"
  "upgrade-palisade-day|bar=0&t=2300&is=yard&tod=12:00&ro=home.palisade"
  "upgrade-stonewall|bar=0&t=2300&is=yard&ro=home.palisade,home.stonewall"
  "upgrade-stonewall-day|bar=0&t=2300&is=yard&tod=12:00&ro=home.palisade,home.stonewall"
  "upgrade-hood|bar=0&t=2300&is=smithy&ro=home.hood"
  "upgrade-hood-day|bar=0&t=2300&is=smithy&tod=12:00&ro=home.hood"
  "upgrade-fourposter|bar=0&t=2300&is=house&ro=home.fourposter"
  "upgrade-fourposter-day|bar=0&t=2300&is=house&tod=12:00&ro=home.fourposter"
  "upgrade-fourposter-asleep|bar=0&t=2300&on=night&ro=home.fourposter"
  "upgrade-fourposter-ill|bar=0&t=2300&on=sick&ro=home.fourposter"
  # the tavern (the pack's 0.19.0), the scene that is bought, open by ro= and kept on the wall by is=:
  # by night and at noon with every place full, with a stream on, with a device gone and alerting, and
  # in Midwinter; then the Shop with everything cheaper owned, the tavern at the head of the wish list
  # with its chip, and the Decorate page on it, its switch on its picture
  "upgrade-tavern|bar=0&t=2300&is=tavern&ro=home.tavern&$FULL"
  "upgrade-tavern-day|bar=0&t=2300&is=tavern&tod=12:00&ro=home.tavern&$FULL"
  "upgrade-tavern-streaming|bar=0&t=2300&is=tavern&tod=12:00&ro=home.tavern&on=plex&pt=3000&$PI_MIX"
  "upgrade-tavern-device|bar=0&t=2300&is=tavern&tod=12:00&ro=home.tavern&on=device&dv=pi,camera,camera,camera,machine!,vm,box"
  "upgrade-tavern-midwinter|bar=0&t=2300&is=tavern&ro=home.tavern&$PI_MIX&sn=midwinter"
  "upgrade-tavern-shop|bar=0&t=2300&is=camp&set=shop&ro=tankard,horseshoe,pennant,birdcage,hourglass,antlers,swords,candelabrum,dragon,home.banner,home.pavilion,home.palisade,home.hood,home.fourposter,home.stonewall|1480,924"
  "upgrade-tavern-decorate|bar=0&t=2300&is=battlement&set=decorate&ds=tavern&ro=home.tavern|1480,924"
  # the creatures (format 1.9), each stage at the start of its loop but for the shots that name a
  # moment by cp=: the cellar's rats by how full the disk is (rl=), the house's ghost, the
  # battlement's troll at its gate, at the blow and with a stream on, and its crow, by night and by
  # day; one moment of each way on and each way off; and the two that come from the screen's edge at
  # 21:9. Then the trophies round the sword with one earned and with six (bt=), the moment the last is
  # hung (tn=), and the lectern with
  # no creature met, three and all six (bm=); and the realm off, where the trophies stay and the
  # tally and the lectern go
  "bestiary-rats-1|bar=0&t=2300&on=disk&rl=1"
  "bestiary-rats-3|bar=0&t=2300&on=disk&rl=3"
  "bestiary-rats-5|bar=0&t=2300&on=disk&rl=5&$FULL"
  "bestiary-ghost-day|bar=0&t=2300&on=sick&tod=12:00"
  "bestiary-ghost-night|bar=0&t=2300&on=sick"
  "bestiary-troll|bar=0&t=2300&on=attack&tod=12:00"
  "bestiary-troll-bang|bar=0&t=2300&on=attack&cp=loop:700"
  "bestiary-troll-streams|bar=0&t=2300&on=attack,plex"
  "bestiary-crow-day|bar=0&t=2300&on=wan&tod=12:00"
  "bestiary-crow-night|bar=0&t=2300&on=wan"
  "bestiary-on-rats|bar=0&t=2300&on=disk&rl=5&cp=on:1000"
  "bestiary-on-ghost|bar=0&t=2300&on=sick&cp=on:900"
  "bestiary-on-troll|bar=0&t=2300&on=attack&cp=on:1250"
  "bestiary-on-crow|bar=0&t=2300&on=wan&tod=12:00&cp=on:900"
  "bestiary-off-rats|bar=0&t=2300&on=disk&rl=5&cp=off:750"
  "bestiary-off-ghost|bar=0&t=2300&on=sick&cp=off:1000"
  "bestiary-off-troll|bar=0&t=2300&on=attack&cp=off:1000"
  "bestiary-off-crow|bar=0&t=2300&on=wan&tod=12:00&cp=off:600"
  "bestiary-wide-rats|bar=0&t=2300&on=disk&rl=5&cp=on:0|1400,600"
  "bestiary-wide-crow|bar=0&t=2300&on=wan&tod=12:00&cp=on:0|1400,600"
  "bestiary-wall-1|bar=0&t=2300&is=house&bt=1&bm=1"
  "bestiary-wall-6|bar=0&t=2300&is=house&bt=6&bm=6&$FULL"
  "bestiary-hang|bar=0&t=2300&is=house&tn=420"
  "bestiary-lectern-0|bar=0&t=2300&is=house&bm=0&bt=0"
  "bestiary-lectern-3|bar=0&t=2300&is=house&bm=3&tod=12:00"
  "bestiary-lectern-6|bar=0&t=2300&is=house&bm=6"
  "bestiary-realm-off|bar=0&t=2300&is=house&rp=off"
  "settings-realm-shop|bar=0&t=2300&is=camp&set=shop"
  "settings-realm-shop-tablet|bar=0&t=2300&is=camp&set=shop|1480,924"
  "settings-realm-economy|bar=0&t=2300&is=camp&set=economy"
  "settings-realm-economy-tablet|bar=0&t=2300&is=camp&set=economy|1480,924"
  # the Bestiary tab with the demo's four creatures and seven trophies, at the two sizes and on a
  # phone both ways up, and the whole of it in a window tall enough: nothing met, and everything. Then
  # the trophy wall: at the two sizes, the second with one that hangs in hand, with nothing earned,
  # and on a phone both ways up; and its door in the house
  "settings-realm-bestiary|bar=0&t=2300&is=camp&set=bestiary"
  "settings-realm-bestiary-tablet|bar=0&t=2300&is=camp&set=bestiary|1480,924"
  "settings-realm-bestiary-phone|bar=0&t=2300&is=camp&set=bestiary|390,844"
  "settings-realm-bestiary-side|bar=0&t=2300&is=camp&set=bestiary|844,390"
  "settings-realm-bestiary-none|bar=0&t=2300&is=camp&set=bestiary&bm=0&bt=0|1480,2000"
  "settings-realm-bestiary-all|bar=0&t=2300&is=camp&set=bestiary&bm=6&bt=13|1480,2000"
  "settings-realm-wall|bar=0&t=2300&is=camp&set=wall"
  "settings-realm-wall-tablet|bar=0&t=2300&is=camp&set=wall&dp=trophy.goblin.1|1480,924"
  "settings-realm-wall-none|bar=0&t=2300&is=camp&set=wall&bt=0"
  "settings-realm-wall-phone|bar=0&t=2300&is=camp&set=wall|390,844"
  "settings-realm-wall-side|bar=0&t=2300&is=camp&set=wall|844,390"
  "settings-realm-wall-door|bar=0&t=2300&is=camp&set=decorate&ds=house"
)

# The test world loaded (see worlds above). First the settings screen: the knight's page with the
# test world's body, skin and items beside the medieval world's, its own world in use with the open
# helm and a wine tabard over it, the monarch's page with its Captain, the cast, the scenes with a
# condition only the test world gives a second scene for, and the World page with the open helm
# changed from the world.
WORLD_SHOTS=(
  "worldmix-knight|bar=0&t=2300&is=battlement&set=knight&bd=test.orbit/body.unit&sk=test.orbit/chrome|1480,924"
  "worldmix-knight-orbit|bar=0&t=2300&is=battlement&set=knight&wd=test.orbit/world.orbit&hm=open&tb=wine|1480,924"
  "worldmix-monarch|bar=0&t=2300&is=battlement&set=monarch&mon=test.orbit/patron.captain|1480,924"
  "worldmix-cast|bar=0&t=2300&is=house&set=pet&wd=test.orbit/world.orbit|1480,924"
  "worldmix-scenes|bar=0&t=2300&is=battlement&set=scenes&sc=wan_down:test.orbit/deck|1480,924"
  "worldmix-world|bar=0&t=2300&is=battlement&set=world&wd=test.orbit/world.orbit&hm=open|1480,924"
  "worldmix-knight-small|bar=0&t=2300&is=battlement&set=knight&bd=test.orbit/body.unit&sk=test.orbit/chrome"
  # The wall in the test world chosen whole (wd=): the Deck while all is quiet, at the wide and the
  # 4:3 sizes too, with its devices (the VM and the plain box from the medieval world's set), and in
  # every condition it acts; the Airlock running hot; the Bridge with the Captain talking while a
  # shell is open and the workbench while updating. Then its events on the Deck: the moths swatted,
  # Glitch out of the floor at its rise, a moment after the pry bar's hit at 1682 and in the poof,
  # the crate and the feast; and the drone's catch on the Bridge, sitting up, at the top of the leap
  # 40 ms before it meets the moth at 15 910 and pleased, and on the Deck for a moth that came with
  # Glitch. Then the medieval world with the test world's parts: the Unit in chrome and panels at
  # the battlement and with the sword and shield in the yard, Glitch over the battlement's wall (hit
  # at 1668), the moths swatted, the Captain on the throne, the Airlock and the Deck for a condition,
  # the test world's words and overlay over the camp, quiet and under a warning, and its devices in
  # the camp's places. Last, the test world with medieval parts: the goblin out of the Deck's floor
  # (hit at 1668), and the Classic build in the knight's own colours.
  "orbit-deck|bar=0&t=2300&wd=test.orbit/world.orbit"
  "orbit-deck-wide|bar=0&t=2300&wd=test.orbit/world.orbit|1400,600"
  "orbit-deck-43|bar=0&t=2300&wd=test.orbit/world.orbit|960,720"
  "orbit-devices|bar=0&t=2300&wd=test.orbit/world.orbit&dv=pi,camera,camera!,machine-,vm,x"
  "orbit-devices-bridge|bar=0&t=3450&on=ssh&wd=test.orbit/world.orbit&dv=pi!,camera,camera,machine,vm!,x"
  "orbit-device-down|bar=0&t=2300&on=device&wd=test.orbit/world.orbit&dv=pi,camera,camera,machine!,vm,x"
  "orbit-attack|bar=0&t=2300&on=attack&wd=test.orbit/world.orbit"
  "orbit-wan|bar=0&t=2300&on=wan&wd=test.orbit/world.orbit"
  "orbit-sick|bar=0&t=2300&on=sick&wd=test.orbit/world.orbit"
  "orbit-disk|bar=0&t=2300&on=disk&wd=test.orbit/world.orbit"
  "orbit-backup|bar=0&t=2300&on=backup&wd=test.orbit/world.orbit"
  "orbit-pi|bar=0&t=2300&on=pi&wd=test.orbit/world.orbit"
  "orbit-cpu|bar=0&t=2300&on=cpu&wd=test.orbit/world.orbit"
  "orbit-swap|bar=0&t=2300&on=swap&wd=test.orbit/world.orbit"
  "orbit-ssh|bar=0&t=3450&on=ssh&wd=test.orbit/world.orbit"
  "orbit-update|bar=0&t=1250&on=update&wd=test.orbit/world.orbit"
  "orbit-plex|bar=0&t=2300&on=plex&wd=test.orbit/world.orbit"
  "orbit-night|bar=0&t=2300&on=night&wd=test.orbit/world.orbit"
  "orbit-swat|bar=0&t=470&f=6&sw=1&wd=test.orbit/world.orbit"
  "orbit-glitch-rise|bar=0&t=460&e=goblin&wd=test.orbit/world.orbit"
  "orbit-glitch-bonk|bar=0&t=1682&e=goblin&wd=test.orbit/world.orbit"
  "orbit-glitch-poof|bar=0&t=1900&e=goblin&wd=test.orbit/world.orbit"
  "orbit-crate|bar=0&t=1700&e=crate&wd=test.orbit/world.orbit"
  "orbit-feast|bar=0&t=1800&e=feast&wd=test.orbit/world.orbit"
  "orbit-drone-alert|bar=0&t=12500&on=ssh&f=1&wd=test.orbit/world.orbit"
  "orbit-drone-pounce|bar=0&t=15870&on=ssh&f=1&wd=test.orbit/world.orbit"
  "orbit-drone-pleased|bar=0&t=17200&on=ssh&f=1&wd=test.orbit/world.orbit"
  "orbit-drone-glitch-pounce|bar=0&t=22406&e=goblin&f=1&fa=600&wd=test.orbit/world.orbit"
  "orbit-mix-unit|bar=0&t=2300&is=battlement&bd=test.orbit/body.unit&sk=test.orbit/chrome&hc=test.orbit/wire&tb=test.orbit/panel&pm=test.orbit/beacon"
  "orbit-mix-unit-arm|bar=0&t=2470&on=cpu&arm=one&bd=test.orbit/body.unit&sk=test.orbit/chrome"
  "orbit-mix-glitch|bar=0&t=1668&is=battlement&e=goblin&fo=test.orbit/foe.glitch"
  "orbit-mix-moths|bar=0&t=470&is=battlement&f=6&sw=1&cr=test.orbit/critter.moth"
  "orbit-mix-captain|bar=0&t=3450&on=ssh&mon=test.orbit/patron.captain"
  "orbit-mix-airlock|bar=0&t=2300&on=cpu&sc=cpu_hot:test.orbit/airlock"
  "orbit-mix-deck|bar=0&t=2300&on=wan&sc=wan_down:test.orbit/deck"
  "orbit-mix-words|bar=0&t=2300&is=camp&wo=test.orbit/words.orbit&ov=test.orbit/overlay.orbit"
  "orbit-mix-overlay-warn|bar=0&t=2300&on=disk&wo=test.orbit/words.orbit&ov=test.orbit/overlay.orbit"
  "orbit-mix-props|bar=0&t=2300&is=camp&pr=test.orbit/props.orbit&dv=pi,camera,camera!,machine-,vm,x"
  "orbit-swap-goblin|bar=0&t=1668&e=goblin&wd=test.orbit/world.orbit&fo=goblin"
  "orbit-swap-classic|bar=0&t=2300&wd=test.orbit/world.orbit&bd=a&sk=warm&hc=brown&tb=blue&pm=red"
)

# The acts with a weapon that fires, from the same copy with the test world's file of format 1.2 in
# place of its 1.1 file (the same id, so one or the other is loaded): its world carries the blaster
# with the deflector, and arm= chooses the blaster (with sh= its deflector) or the prod in the
# medieval world. docs/shots.md says what each shows.
FIRE_SHOTS=(
  # the test world with its blaster and deflector: standing, the swat by shot (a bolt in flight on
  # the right, the turn across the body with the shield lifted, a bolt on the left), Glitch shot
  # from range (the watcher stepping back, aimed just before the shot with Glitch's own tracer at the
  # deflector, the bolt in flight, the hit, the return with the shield lifted), the attack aimed and
  # the blaster holstered on a full disk
  "orbit-fire-deck|bar=0&t=2300&wd=test.orbit/world.orbit"
  "orbit-fire-swat|bar=0&t=1090&f=6&sw=1&wd=test.orbit/world.orbit"
  "orbit-fire-swat-turn|bar=0&t=1230&f=6&sw=1&wd=test.orbit/world.orbit"
  "orbit-fire-swat-left|bar=0&t=1690&f=6&sw=1&wd=test.orbit/world.orbit"
  "orbit-fire-glitch-step|bar=0&t=450&e=goblin&wd=test.orbit/world.orbit"
  "orbit-fire-glitch-aim|bar=0&t=1395&e=goblin&wd=test.orbit/world.orbit"
  "orbit-fire-glitch-shot|bar=0&t=1440&e=goblin&wd=test.orbit/world.orbit"
  "orbit-fire-glitch-hit|bar=0&t=1500&e=goblin&wd=test.orbit/world.orbit"
  "orbit-fire-glitch-return|bar=0&t=1760&e=goblin&wd=test.orbit/world.orbit"
  "orbit-fire-attack|bar=0&t=2300&on=attack&wd=test.orbit/world.orbit"
  "orbit-fire-disk|bar=0&t=2300&on=disk&wd=test.orbit/world.orbit"
  # the medieval world with the blaster: practice from 300 short of the dummy (the bolt in flight,
  # the dummy struck with the burst), the same running hot, the goblin shot after the step back, the
  # blaster on the house's pegs and on the anvil with no hot tip, and holstered in the cellar
  "orbit-fire-practice|bar=0&t=490&is=yard&kx=82&arm=test.orbit/main.blaster&sh=test.orbit/off.deflector"
  "orbit-fire-practice-hit|bar=0&t=560&is=yard&kx=82&arm=test.orbit/main.blaster&sh=test.orbit/off.deflector"
  "orbit-fire-practice-hot|bar=0&t=2600&on=cpu&kx=82&arm=test.orbit/main.blaster&sh=test.orbit/off.deflector"
  "orbit-fire-goblin-step|bar=0&t=500&is=battlement&e=goblin&arm=test.orbit/main.blaster&sh=test.orbit/off.deflector"
  "orbit-fire-goblin-shot|bar=0&t=1440&is=battlement&e=goblin&arm=test.orbit/main.blaster&sh=test.orbit/off.deflector"
  "orbit-fire-goblin-hit|bar=0&t=1490&is=battlement&e=goblin&arm=test.orbit/main.blaster&sh=test.orbit/off.deflector"
  "orbit-fire-house|bar=0&t=2300&is=house&arm=test.orbit/main.blaster&sh=test.orbit/off.deflector"
  "orbit-fire-update|bar=0&t=1250&on=update&arm=test.orbit/main.blaster&sh=test.orbit/off.deflector"
  "orbit-fire-cellar|bar=0&t=2300&on=disk&arm=test.orbit/main.blaster&sh=test.orbit/off.deflector"
  # the prod, both swung and fired: the swat swung, the goblin within its blade's reach bonked and
  # beyond it shot with the beam, practice by beam, its blade's hot tip on the anvil, and slung on
  # the back in the cellar
  "orbit-fire-prod-swat|bar=0&t=470&is=battlement&f=6&sw=1&arm=test.orbit/main.prod"
  "orbit-fire-prod-bonk|bar=0&t=1660&is=battlement&e=goblin&arm=test.orbit/main.prod"
  "orbit-fire-prod-beam|bar=0&t=1420&is=battlement&e=goblin&kx=152&arm=test.orbit/main.prod"
  "orbit-fire-prod-practice|bar=0&t=470&is=yard&kx=82&arm=test.orbit/main.prod"
  "orbit-fire-prod-update|bar=0&t=1250&on=update&arm=test.orbit/main.prod"
  "orbit-fire-prod-cellar|bar=0&t=2300&on=disk&arm=test.orbit/main.prod"
  # Glitch fires first, at 1350, its tracer drawn and the watcher's eyes wide: stopped at the
  # deflector with the spark; missing over the head with the prod, which carries no shield; stopped
  # at the heater shield and missing over the greatsword's knight on the battlement; missing over
  # the base pack's crossbow's knight there, who carries no shield; and, with the watcher left of
  # the Deck's foe zone so Glitch stands on the right, missing over the head with the deflector
  # carried, the known limit
  "orbit-fire-glitch-fire|bar=0&t=1370&e=goblin&wd=test.orbit/world.orbit"
  "orbit-fire-glitch-miss|bar=0&t=1370&e=goblin&wd=test.orbit/world.orbit&arm=test.orbit/main.prod"
  "orbit-fire-glitch-heater|bar=0&t=1370&is=battlement&e=goblin&arm=one&fo=test.orbit/foe.glitch"
  "orbit-fire-glitch-overhead|bar=0&t=1370&is=battlement&e=goblin&fo=test.orbit/foe.glitch"
  "orbit-fire-glitch-crossbow|bar=0&t=1370&is=battlement&e=goblin&arm=crossbow&fo=test.orbit/foe.glitch"
  "orbit-fire-glitch-right|bar=0&t=1370&e=goblin&kx=40&wd=test.orbit/world.orbit"
)

# The website's pictures, which site writes to site/img/ under these names; site/pages/index.html
# shows them. Each is 640 by 400 but the settings screen and the Decorate page, 1280 by 800, and
# each has a set of devices of its own, so that the pictures show more than one setup: the Pi stands in ev-pie alone, and the
# pie is drawn besides only in the settings screen's picture of the house. The stream shows the
# second of the demo's invented streams (t=10300), and the crate the demo's invented title. Those
# that name no sky, but for the settings screen's, have the Readings group on (rg=1), so that the
# readout shows the temperature and the rain and the calm lines the readings, not a bare date;
# readings is taken in rain by day.
# docs/shots.md says what each shows.
SITE_SHOTS=(
  "ev-fly|bar=0&t=470&is=battlement&f=6&sw=1&rg=1"
  "ev-goblin|bar=0&t=1657&is=battlement&e=goblin&dv=camera,camera,vm&rg=1"
  "ev-crate|bar=0&t=1700&is=camp&e=crate&dv=camera,machine,vm&rg=1"
  "ev-pie|bar=0&t=2300&on=pi&rg=1"
  "ev-strain|bar=0&t=2470&on=cpumem&dv=machine,machine,camera&rg=1"
  "ev-sick|bar=0&t=2300&on=sick&dv=camera,vm&rg=1"
  "ev-disk|bar=0&t=2300&on=disk&dv=machine,box,camera&rg=1"
  "ev-ssh|bar=0&t=3450&on=ssh&dv=camera,camera,camera,vm&rg=1"
  "ev-update|bar=0&t=2804&on=update&dv=machine,vm,box&rg=1"
  "ev-device|bar=0&t=2300&is=camp&on=device&dv=camera,machine!,vm,box&rg=1"
  "ev-stream|bar=0&t=10300&is=camp&on=plex&pt=3000&dv=camera,vm,box&rg=1"
  "ev-wan|bar=0&t=2300&on=wan&dv=machine,machine,vm,camera&rg=1"
  "wx-camp-dusk|bar=0&t=2300&is=camp&tod=2026-12-03T15:53&wx=clear&wn=breezy&dv=camera,vm"
  "wx-battlement-rain|bar=0&t=2300&is=battlement&tod=2026-12-03T12:00&wx=rain&wn=breezy&dv=machine,camera"
  "wx-yard-snow|bar=0&t=2300&is=yard&tod=2026-12-03T12:00&wx=snow&wn=calm&dv=machine,box"
  "wx-battlement-storm|bar=0&t=1620&is=battlement&tod=2026-12-03T22:00&wx=thunder&wn=strong&lt=on&dv=vm,camera"
  "look-a|bar=0&t=2300&is=battlement&h=off&sk=deep&hc=black&hy=curls&tb=sable&pm=gold&dv=camera,machine&rg=1"
  "look-b|bar=0&t=2300&is=yard&h=off&bd=b&arm=mace_and_shield&sh=round&sk=tan&hc=dark&hy=buzz&tb=wine&dv=camera,box&rg=1"
  "look-c|bar=0&t=2300&is=camp&bd=c&arm=crossbow&hm=kettle&ps=feather&bk=cloak&tb=forest&pm=gold&dv=vm,camera&rg=1"
  "look-mon|bar=0&t=3450&on=ssh&mon=b&dv=machine,camera&rg=1"
  "settings|bar=0&t=2300&is=battlement&set=knight|1280,800"
  "decorate|bar=0&t=2300&is=camp&set=decorate&ds=camp|1280,800"
  "decor-yard|bar=0&t=2300&is=yard&dc=yard.decor1:banner,yard.decor2:hanging&dv=camera,box&rg=1"
  "midwinter-house|bar=0&t=2300&is=house&sn=midwinter&dv=camera,box&rg=1"
  "halloween-house|bar=0&t=2300&is=house&sn=halloween&dv=machine,vm&rg=1"
  "upgrade-house|bar=0&t=2300&is=house&ro=home.fourposter&dv=camera,box&rg=1"
  "tavern|bar=0&t=2300&is=tavern&ro=home.tavern&dv=camera,box&rg=1"
  "readings|bar=0&t=2300&is=camp&tod=2026-12-03T12:00&wx=rain&wn=breezy&tc=7&rn=rain:11:00-14:00,rain:18:00-20:00&rd=212W,68%25%20tank&dv=camera,vm"
  "realm-camp|bar=0&t=2300&is=camp&tod=2026-12-03T12:00&wx=clear&wn=calm&dv=camera,machine,vm"
  "realm-shop|bar=0&t=2300&is=camp&set=shop|1280,800"
  "realm-economy|bar=0&t=2300&is=camp&set=economy|1280,800"
)

take() {
  local dir="$1"
  shift
  local list=("$@") extra=()
  # SIZE is the size of a shot that names none; SCALE shoots at that many device pixels to the
  # page's pixel; PROFILES gives each shot a fresh browser profile of its own in that folder
  [[ -z "${SCALE:-}" ]] || extra+=(--force-device-scale-factor="$SCALE")
  [[ ${#list[@]} -gt 0 ]] || list=("${SHOTS[@]}")
  if [[ -z "${CHROME:-}" || ! -x "$CHROME" ]]; then
    echo "shots: set CHROME to a headless Chromium binary" >&2
    exit 2
  fi
  local page="${PAGE:-$root/web/index.html}" copy=""
  # The page's clock is stopped, as the website's pictures have it, so that two takes of the same
  # tree agree whatever the time: a copy of the page's folder outside the repository gets
  # tools/shots-clock.js before the page's own scripts. A page that has the script already (site's
  # copy), or has no js/draw.js line to put it before (an older page), is shot as it is.
  if ! grep -q 'js/shots-clock.js' "$page" 2>/dev/null && grep -q '<script src="js/draw.js"></script>' "$page" 2>/dev/null; then
    copy="$(mktemp -d)"
    cp -r "$(dirname "$page")/." "$copy/"
    cp "$root/tools/shots-clock.js" "$copy/js/shots-clock.js"
    sed -i 's#<script src="js/draw.js"></script>#<script src="js/shots-clock.js"></script>\n&#' "$copy/$(basename "$page")"
    page="$copy/$(basename "$page")"
  fi
  mkdir -p "$dir"
  local entry name hash size missed=() profile=()
  for entry in "${list[@]}"; do
    name="${entry%%|*}"
    hash="${entry#*|}"
    size="${SIZE:-960,600}"
    if [[ "$hash" == *"|"* ]]; then size="${hash#*|}"; hash="${hash%%|*}"; fi
    # The frozen date, 3 December 2026, is inside Midwinter, which runs from 1 December, so a shot
    # that names no sn= is given sn=none and shows no season, as it did before the set. The shots
    # that name sn= (the season- ones) keep it.
    none="&sn=none"
    [[ "$hash" != *sn=* ]] || none=""
    profile=()
    [[ -z "${PROFILES:-}" ]] || profile=(--user-data-dir="$PROFILES/$name")
    # a file left from an earlier run must not pass for this one's
    rm -f "$dir/$name.png"
    "$CHROME" --no-sandbox --hide-scrollbars --window-size="$size" --virtual-time-budget=1500 \
      "${extra[@]}" "${profile[@]}" \
      --screenshot="$dir/$name.png" "file://$page#$hash${none}${HASH_EXTRA:-}" </dev/null >/dev/null 2>&1 || true
    if [[ -s "$dir/$name.png" ]]; then echo "took $name"; else echo "shots: the browser wrote no screenshot for $name" >&2; missed+=("$name"); fi
  done
  [[ -z "$copy" ]] || rm -rf "$copy"
  if [[ ${#missed[@]} -gt 0 ]]; then
    echo "shots: ${#missed[@]} of ${#list[@]} shots were not written: ${missed[*]}" >&2
    exit 1
  fi
}

# A copy of web/ outside the repository with the test world's carrier added after the medieval
# world's, as docs/tests.md does it by hand; the shots of WORLD_SHOTS are taken from it, and it
# is removed afterwards.
worlds() {
  local dir="$1" tmp
  tmp="$(mktemp -d)"
  # removed on return, and on an exit from take when a shot was not written
  trap 'rm -rf "${tmp:-}"' RETURN EXIT
  cp -r "$root/web" "$tmp/web"
  cp "$root/tests/web/fixtures/worlds/test.orbit.pack.json" "$tmp/web/packs/"
  node "$root/tools/pack-carrier.js" "$tmp/web/packs/test.orbit.pack.json" >/dev/null
  sed -i 's#<script src="packs/medieval.pack.js"></script>#&\n<script src="packs/test.orbit.pack.js"></script>#' "$tmp/web/index.html"
  grep -q 'packs/test.orbit.pack.js' "$tmp/web/index.html" || { echo "shots: the test world's carrier was not added" >&2; exit 2; }
  PAGE="$tmp/web/index.html" take "$dir" "${WORLD_SHOTS[@]}"
  # the same copy with the file of format 1.2 behind the same carrier
  cp "$root/tests/web/fixtures/worlds/test.orbit-fire.pack.json" "$tmp/web/packs/test.orbit.pack.json"
  node "$root/tools/pack-carrier.js" "$tmp/web/packs/test.orbit.pack.json" >/dev/null
  grep -q 'main.blaster' "$tmp/web/packs/test.orbit.pack.js" || { echo "shots: the test world's file of format 1.2 was not put in" >&2; exit 2; }
  PAGE="$tmp/web/index.html" take "$dir" "${FIRE_SHOTS[@]}"
}

# The website's pictures, from a copy of web/ outside the repository with tools/shots-clock.js
# put before the page's scripts, so that every picture's clock agrees with its sky: tod= when the
# address has one, and otherwise 22:46. Each shot is taken at three times its size (SCALE), where
# the scene is drawn at a whole scale, and shrunk to its size, so that the same tree gives the same
# bytes. They are written to a folder of their own first, and
# site/img/ is changed only once every one is written.
site() {
  local dest="$root/site/img" tmp entry names=() f
  tmp="$(mktemp -d)"
  trap 'rm -rf "${tmp:-}"' RETURN EXIT
  cp -r "$root/web" "$tmp/web"
  cp "$root/tools/shots-clock.js" "$tmp/web/js/shots-clock.js"
  sed -i 's#<script src="js/draw.js"></script>#<script src="js/shots-clock.js"></script>\n&#' "$tmp/web/index.html"
  grep -q 'js/shots-clock.js' "$tmp/web/index.html" || { echo "shots: the clock's script was not added" >&2; exit 2; }
  mkdir -p "$tmp/profiles"
  SIZE=640,400 SCALE=3 PROFILES="$tmp/profiles" PAGE="$tmp/web/index.html" take "$tmp/big" "${SITE_SHOTS[@]}"
  for entry in "${SITE_SHOTS[@]}"; do names+=("${entry%%|*}"); done
  node "$root/tools/shot-scale.js" 3 "$tmp/big" "$tmp/img" "${names[@]}"
  mkdir -p "$dest"
  for f in "$dest"/*.png; do
    [[ -e "$f" && ! -e "$tmp/img/$(basename "$f")" ]] || continue
    rm -f "$f"; echo "removed site/img/$(basename "$f")"
  done
  cp "$tmp/img/"*.png "$dest/"
}

compare() {
  local names=() entry list=("${SHOTS[@]}")
  [[ "${WHICH:-}" == worlds ]] && list=("${WORLD_SHOTS[@]}" "${FIRE_SHOTS[@]}")
  for entry in "${list[@]}"; do names+=("${entry%%|*}"); done
  python3 -I - "$1" "$2" "${names[@]}" <<'PY'
import os, struct, sys, zlib

# Every pixel is compared, since take stops the page's clock. A set taken before it did, whose clock
# shows the minute it was taken in, is compared with CLOCK_MASK=1, which leaves out the top right
# corner, where the clock sits. At 960 by 600 its ink reaches x 752 and y 20 to 85 at the widest
# hour, one starting with 2, so the mask starts 12 pixels further left to leave room for a scene
# that lays the text out a pixel differently. The words are sized to the window, so a shot of
# another size of the same shape, such as the tablet's 1480 by 924, has its mask scaled with it.
# The clock is drawn larger and fainter behind the settings panel of a tall window, which the mask
# does not reach, so a masked comparison of those shots differs by the minute.
MASK = os.environ.get("CLOCK_MASK") == "1"
MASK_X0, MASK_Y1 = 740, 110

def decode(path):
    with open(path, "rb") as f:
        data = f.read()
    if data[:8] != b"\x89PNG\r\n\x1a\n":
        raise ValueError(path + " is not a PNG")
    pos, idat, ihdr = 8, b"", None
    while pos < len(data):
        n, kind = struct.unpack(">I4s", data[pos:pos + 8])
        body = data[pos + 8:pos + 8 + n]
        if kind == b"IHDR":
            ihdr = struct.unpack(">IIBBBBB", body)
        elif kind == b"IDAT":
            idat += body
        pos += 12 + n
    w, h, depth, ctype = ihdr[0], ihdr[1], ihdr[2], ihdr[3]
    if depth != 8 or ctype not in (2, 6):
        raise ValueError(path + ": only 8-bit RGB or RGBA is handled")
    bpp = 4 if ctype == 6 else 3
    raw, stride, rows, prev = zlib.decompress(idat), w * bpp, [], bytearray(w * bpp)
    for y in range(h):
        ft = raw[y * (stride + 1)]
        cur = bytearray(raw[y * (stride + 1) + 1:(y + 1) * (stride + 1)])
        for i in range(stride):
            a = cur[i - bpp] if i >= bpp else 0
            b = prev[i]
            c = prev[i - bpp] if i >= bpp else 0
            if ft == 1: cur[i] = (cur[i] + a) & 255
            elif ft == 2: cur[i] = (cur[i] + b) & 255
            elif ft == 3: cur[i] = (cur[i] + (a + b) // 2) & 255
            elif ft == 4:
                p = a + b - c; pa, pb, pc = abs(p - a), abs(p - b), abs(p - c)
                cur[i] = (cur[i] + (a if pa <= pb and pa <= pc else b if pb <= pc else c)) & 255
        rows.append(bytes(cur)); prev = cur
    return w, h, bpp, rows

ref, res, names = sys.argv[1], sys.argv[2], sys.argv[3:]
bad = 0
for name in names:
    a, b = f"{ref}/{name}.png", f"{res}/{name}.png"
    try:
        with open(a, "rb") as fa, open(b, "rb") as fb:
            if fa.read() == fb.read():
                print(f"same   {name} (identical bytes)"); continue
        wa, ha, pa, ra = decode(a); wb, hb, pb, rb = decode(b)
    except (OSError, ValueError) as e:
        print(f"ERROR  {name}: {e}"); bad += 1; continue
    if (wa, ha) != (wb, hb):
        print(f"DIFF   {name}: size {wa}x{ha} against {wb}x{hb}"); bad += 1; continue
    diff = 0
    for y in range(ha):
        if ra[y] == rb[y]: continue
        for x in range(wa):
            if MASK and y < MASK_Y1 * ha / 600 and x >= MASK_X0 * wa / 960: continue
            if ra[y][x * pa:x * pa + 3] != rb[y][x * pb:x * pb + 3]: diff += 1
    if diff:
        print(f"DIFF   {name}: {diff} pixels differ" + (" outside the clock" if MASK else "")); bad += 1
    else:
        print(f"same   {name} (pixels equal" + (" outside the clock)" if MASK else ")"))
print(f"{len(names) - bad} of {len(names)} match")
sys.exit(1 if bad else 0)
PY
}

# The entries of SHOTS whose names match one of the patterns given, into picked; exits 2 when a
# pattern matches none.
pick() {
  local pat entry found
  picked=()
  for pat in "$@"; do
    found=""
    for entry in "${SHOTS[@]}"; do
      # shellcheck disable=SC2053 # the pattern is matched as a glob
      if [[ "${entry%%|*}" == $pat ]]; then picked+=("$entry"); found=1; fi
    done
    [[ -n "$found" ]] || { echo "shots: no shot's name matches $pat" >&2; exit 2; }
  done
}

case "${1:-}" in
  take)
    [[ $# -ge 2 ]] || { echo "usage: $0 take DIR [PATTERN...]" >&2; exit 2; }
    if [[ $# -gt 2 ]]; then pick "${@:3}"; take "$2" "${picked[@]}"; else take "$2"; fi ;;
  compare) [[ $# -eq 3 ]] || { echo "usage: $0 compare REFERENCE_DIR RESULT_DIR" >&2; exit 2; }; compare "$2" "$3" ;;
  worlds) [[ $# -eq 2 ]] || { echo "usage: $0 worlds DIR" >&2; exit 2; }; worlds "$2" ;;
  compare-worlds) [[ $# -eq 3 ]] || { echo "usage: $0 compare-worlds REFERENCE_DIR RESULT_DIR" >&2; exit 2; }; WHICH=worlds compare "$2" "$3" ;;
  site) [[ $# -eq 1 ]] || { echo "usage: $0 site" >&2; exit 2; }; site ;;
  *) echo "usage: $0 take DIR [PATTERN...] | compare REFERENCE_DIR RESULT_DIR | worlds DIR | compare-worlds REFERENCE_DIR RESULT_DIR | site" >&2; exit 2 ;;
esac
