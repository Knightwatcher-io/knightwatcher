# Design

Knightwatcher is a wall display for a homelab. A pixel-art knight fills a tablet's screen, in a
scene and a state that mirror the machines being watched: the knight trains and sweats when a
machine is under strain, takes to bed when a container is unhealthy, and goes to the royal court when someone
opens a shell. A headline over the top says why in words, beside a wall clock.

It has two parts that share one file.

- **The collector** reads the homelab and decides what is true. It writes `state.json`.
- **The page** reads `state.json` and decides how it looks. It never talks to the homelab.

The split is the whole design. The collector knows nothing of knights, and the page knows nothing
of Docker or DNS, so either can be replaced without touching the other. The contract between them
is [state.md](./state.md).

## Terms

- **The watcher** is the figure in the middle of the scene that mirrors the homelab: it sweats,
  takes to bed, swats the flies and talks with the patron. A world gives the watcher a body and
  an outfit, and the medieval world's watcher is the knight. These docs say "the watcher" where
  any world's figure is meant, and "the knight" where they mean the medieval one, or the code
  that is named after it (`knight.js`, `KW.knight`).
- **A world** is the watcher's surroundings as one set: the scenes, the supporting cast, the
  drawings of the devices, the words, the overlay, and a preset that names one of each, carried in
  a world pack ([worlds.md](./worlds.md)).
- **The base world** is the medieval world, which ships with the page. Any part the page cannot
  take from the world in use comes from it.
- **A part** is one piece of a world, which the settings may choose apart from the world: a
  scene, a member of the cast, a prop set, the words, the overlay, the body, an item or a colour.
- **The cast** is the supporting cast: **the patron**, whom the watcher talks with while someone
  has a shell open (the monarch, in the medieval world; `config.toml` keeps the names `monarch`,
  `monarch_skin`, `monarch_hair` and `monarch_robe`), **foes** (the goblin), **critters** (the
  fly) and **pets** (the mouser cat).
- **A pack** is a JSON file that carries the watcher's gear or a world's parts as data
  ([packs.md](./packs.md)).
- **A season** is a set of decorations a world lends the household for a few days a year: the
  medieval world's Midwinter, from 1 December to 1 January, puts up holly and candles. The collector
  says which season is on, by its own date, and the world's pack says what goes up and where. The
  page puts the items in places still empty, so they never cover what the household placed, and
  shows them as "here for Midwinter". The pack format calls such an item lent, a word the page never
  shows ([worlds.md](./worlds.md#format-110)). The medieval world has sets for ten more occasions, from
  Valentine's Day to Bonfire Night and the household's own dates, which the collector puts on by their dates
  ([worlds.md](./worlds.md#the-ten-occasions-sets)).

## What the display is for

It is read from 3 to 4 metres across a room, on a 14.6 inch tablet. At that distance the screen
holds about four lines of a dozen characters, so the state is carried by the scene, the knight's
posture and colour, and words are kept to one headline and one line of reason.

Rules that follow from this:

- The scene fills the screen. Text lies over it: a headline and one line when something needs
  saying, and only the clock, the readout under it and two small lines when all is quiet, and
  through the night: the date with the next sunrise or sunset, and up to four of the household's
  own readings ([display.md](./display.md#the-calm-screen)). A third comes only for a source the
  wall cannot read, for a house where nothing is watched, or with Server details on. Each line
  fits its box by dropping whole parts. The readout is the one place the weather is put in words:
  the temperature and the rain, snow or sleet of the day, its start until it starts and then its
  end, calm or beside a headline that is not a warning; the sky draws the rest. A warning or a
  critical condition clears the corner to the clock alone. In an upright window the clock does not stand
  beside the headline: it stands below it.
- Text colour is the status: green when quiet, amber for a warning, red when critical, blue while
  something is at work. A world's overlay may give its own shade of each, within a band of hue and
  contrast on black that keeps the meaning ([worlds.md](./worlds.md#words-and-the-overlay)); the
  medieval world's overlay gives the colours above.
- Movement is kept small. A fire flickers, and in the quiet scenes the knight patrols between two
  or three stops, standing 12 to 22 seconds at each and walking between them at about 47 pixels a
  second, so it walks for about a fifth of the time. There is enough movement to spare an OLED
  panel and not enough to keep catching the eye. The whole picture and the text also drift a few
  pixels over minutes.
- Serious outranks fun. The conditions have one order, and the highest one active wins the scene,
  the knight's state and the headline. Small reactions to events (an advert blocked, an address
  banned, a download imported) play only while nothing at warning level or above is active.
- Blocked adverts become flies. One fly stands for a few minutes of the household's usual
  blocking, so a quiet network sends the odd fly and a burst sends a swarm. A fly belongs to
  whoever can take it when it comes. Outdoors, while the knight is free, the knight's flies gather,
  up to eight, and the knight swats them all at most once every 30 seconds. Indoors, and outdoors
  while the knight is busy with an event, the fly is the mouser cat's (see [The cat](#the-cat)),
  which catches its flies one at a time, three at most on screen; a blocked advert past that is
  only counted, in the count of adverts slain that the Status page and Server details give. The knight's swat passes over the
  cat's flies, and the cat never takes the knight's. During a warning or worse a blocked advert
  adds no fly, only the count, and the flies already on screen fly off; the cellar, which plays
  only under a warning, never gets one. A new scene starts with no flies.

## The knight

Open-faced helm, red plume, blue tabard, and a greatsword held and swung in both hands. That is the
default look. The base pack also carries a one-handed arming sword and a heater shield, free, beside
the greatsword: the shield's field is in the tabard's colours, so it
follows the tabard, with the gold eye of the watch on it, as on the tabard and the banners. The
eye's iris takes the tabard's darkest band, so the emblem is in the coat's colours; on the default
blue it is the blue it always was. The
knight holds the sword in the right hand and the shield in front of the chest with the left; in
the attack the sword goes up over the right shoulder and the shield comes in to the middle. A
swing to the right winds up with the sword upright over the right shoulder, clear of the face; in
a swing to the left the sword hand drops to the chest before the blade turns, the shield lifts as
the sword crosses the body, and the blade passes in front of it, so a blow struck on that side is
always seen; the sword then comes back low across the shield and rises again on its own side. A shield is carried only with a
one-handed weapon, and a one-handed weapon without a shield leaves the other hand hanging free.

The knight comes in three builds, all free and all in the base pack: **Classic**, the present knight and the default; **Broad**, wider at the
shoulders and chest, narrower at the hips and a little taller; and **Slim**, narrower at the
shoulders, with a defined waist, hips a little wider than Classic's, and a little shorter. The
names describe the shape and nothing else. The tabard narrows to the belt and widens to the hem on
each build, with no line across the chest on any of them; the greaves and the pauldrons grow with
the leg and the shoulders; every build keeps the same head and face. Each build holds the weapon
where Classic does relative to its own body, and the goblin is met where the blade drawn on that
build meets it.

Every user chooses on the settings screen, free, the build, the weapon and the knight's skin tone, hair colour,
hair style, tabard colour and plume colour, from six skins, six hair colours, three styles (short
crop, tied back, curls; with the long hair and the close crop of 1.4.0 and the buzzcut of 1.6.0,
six), six tabards and six plumes, all in the base pack. Each skin turns green when the knight is sick and red when the knight is running
hot, each tint at about the skin's own lightness, so the conditions read on every tone. No tabard is
bright red, orange or amber, so the coat is never read as a status. The brows carry a one-pixel dark
edge wherever their colour is too close to the skin's to show, so a face never loses its brows;
today's knight needs none.

The free base pack is generous: every slot a user chooses has three to five free choices. Base
pack 1.4.0 carries 25 more items, each plain
medieval kit a viewer knows at a glance and none copying a design from a game or film: a longsword
in both hands and a flanged mace in one; a round and a kite shield beside the heater; a kettle
hat, a mail coif and a bascinet beside the open helm; a tall feather and a horsehair plume beside
the crest; a breastplate and a quilted gambeson beside the tabard; layered spaulders and leather
pauldrons; mail and padded sleeves; leather gloves and mail mittens; mail chausses and padded hose;
sabatons and turnshoes; a long cloak and a short cape for the back, which had nothing; and long
hair and a close crop. Cloth takes the user's colours, so the set needs no colour choice of its
own: the shields' fields, the coat under the breastplate, the gambeson, the padded sleeves and the short
cape take the tabard's, and the long cloak and the plumes the plume's, so a red plume with a red
cloak reads as one look. The hose and the turnshoes are a grey-violet wool of the pack's own. Each
item is one drawing that fits all three builds. The mail coif has no mount for a plume, so no plume
is drawn with it, and the settings screen greys the plume while it is worn; a plume on a mail hood
looks wrong. The mace is held, swung and raised as the arming sword is, with a shield, and the
longsword as the greatsword is; the smithy heats the mace's head as it heats a blade. The default
look is unchanged, and the colour sets stay at six each. Eight more items were drawn and held back
as close to something already offered or weak at wall distance.

Base pack 1.5.0 adds a fifth free weapon, a crossbow, the first that fires. It is a
wooden crossbow with a light ash tiller, a steel prod and a pale string: a plain silhouette at wall
size, the same on both sides of its line and cheap to draw. It is held in both hands and carries no shield, so the shield row greys
beside it as beside the greatsword. It shoots where the swords swing: a bolt at each fly, at the
practice dummy from 300 short of it and at the goblin after a step back, and it is aimed in the
attack but never fired. It lies on the house's pegs and across the smithy's anvil, cold, and is
slung across the back where the weapon is put away and the scene has no rest place for it, as in
the cellar.

Base pack 1.6.0 redraws the hair and adds a sixth style:
every style keeps its silhouette, so each is still the one chosen, and gains shading in the hair
colour's three bands lit from the left, locks or strands, a sheen and a glint, and a hairline where
it meets the forehead. The short crop's round tuft became two small upright locks. The new buzzcut
is stubble drawn into the skull itself, with nothing above the skull's outline, so it reads apart
from the close crop at a glance. The same redraw made the goblin of a banned address a cheeky
fantasy goblin, the pot-thief (`kw.medieval` 0.9.0): stocky, with long pointed
ears, a hooked nose with a wart, two stub tusks, a ragged leather tunic, the dented saucepan of the
old goblin for a helmet, since the bonk on the pot is the joke the strike is built round, and a sack
of loot at its hip, a shape that reads clearly at wall distance. Nothing about it is sharp or gory.

No arm or gauntlet is ever drawn over a blade or its guard, over the barrel of a weapon that
fires forward of the front hand, nor over the face of a shield. With
the greatsword both arms go behind the blade, the one on the side it leans to first, and the hands
close on the grip below the guard, the upper one far enough down that it never covers the guard.
With the sword and shield the shield's arm goes behind the shield and the sword's arm behind the
sword, and while the sword crosses the body both arms go behind the shield and the blade goes in
front of it. A one-handed weapon that fires, turning across the body, lifts the shield over the
weapon arm, which passes under it.
A test draws every frame of the swings and the attack and checks this pixel by pixel, for every
weapon, shield, sleeve and glove on every build ([rig.md](./rig.md#anchors-values-and-poses)), and
another every frame of the aim, the shot, the swat by shot and the attack for the weapons that fire
([rig.md](./rig.md#aiming-and-firing)).

The blade always passes in front of the watcher, never behind the head. A blade that turns from one
side of the body to the other must point past the face on the way, so the swings keep that pass
short and low: the blade turns past the face in about a frame, and the swings to the left come back
low, across the waist, instead of turning back over the face. The two-handed wind-up holds the
hands out past the far shoulder, so the guard stays clear of the chin. A test holds the time the
blade spends over the eyes in a swing to the left under a ceiling, and keeps the guard off the face
in the wind-up ([rig.md](./rig.md#anchors-values-and-poses)). The helmet comes off in the house and the
smithy. Gear is drawn in slots over one body so that new items can be added later; the slots are
listed in [packs.md](./packs.md#slots-and-the-drawing-order).

The gear the knight is not holding is at rest where it belongs: the helmet on the stool in the
house, the weapon on the house's pegs and across the smithy's anvil, and the shield on the wall
beside the pegs and on the smithy's wall over the quench barrel. Where the knight carries no
weapon (the cellar's crates, the house and the smithy), the shield is put away with it.

The Raspberry Pi that watches the main host is a steaming raspberry pie, present in every scene.
It is a fruit pie in a white dish, with a crimped lattice crust over raspberry filling, and the
steam rises from the top of its crust. The pie's lamp is its filling, which lights through the gaps
of the lattice: while the Pi is up it glows red and pulses slowly to a dimmer red and back, never
unlit, on the same loop as every other device's light (until 17 November 2026 it faded from green
to near black, in the green every device's lamp then shared). Until 16 November 2026 a large raspberry stood on top and was the lamp,
glowing in its own crimson because a green raspberry would have read as unripe; it was taken
off so that the light comes from under the lattice, where green reads as light rather than as
fruit. When the Pi is judged down, silent for its `down_after_s`, the pie is gone and the empty
dish is left, with a few crumbs and the last slice lying in it, unlit and without steam, as every
down device is unlit. A collector from
before devices gives no judgement, and with it the dish empties at the first missed check, as it
always did.

## The cat

A mouser cat lives in the knight's world, the first pet. It catches the flies the knight cannot, so that a blocked advert indoors is
caught rather than left buzzing. It is always present, resting at a spot of its own in every
scene: on the battlement's left merlon, the bough over the camp's fire, the top of the yard's
curtain wall, the house's floor in front of the hearth (at the foot of the bed while the knight is
in bed), the cellar's lower shelf among the jars, the smithy's forge ledge, the court's lowest
dais step and, once it is bought, the tavern's floor before the hearth. Each spot is clear of the knight's walk and swing, of every place for a device and of
every question mark.

A fly of the cat's buzzes round the knight for 10 to 20 seconds. In the last 2.5 seconds of its
buzz the cat sits up, alert, and the fly comes down to a catch point near the cat's spot, so the
cat never crosses the scene. The cat stalks low for at least 1.2 seconds at 60 pixels a second,
hopping where the floor steps, wiggles for 0.6 seconds and pounces in a long leap of 0.38 seconds;
its paw meets the fly at the top, where the fly goes in the sword's poof and falls, as a swatted
fly does. The cat lands with a swipe, sits pleased for 1.8 seconds, walks back at 55 pixels a
second and settles. A fly whose buzz ends while the cat is busy waits until it has settled. At
night the cat catches at the foot of the bed, dimmed with the scene. Nothing is gory: the catch
ends in the poof.

The cat is drawn as the rest of the page is, in hard pixels lit from the left with a dark outline,
at 1.3 times the size it was first drawn at, curled when resting and in a long leap when it
pounces. It comes in two coats, both shipped, chosen on the settings screen:
calico, the default, whose white coat and dark outline read across the room in every scene, and a
ginger tabby. The cat cannot be turned off.

## Devices

Besides the Pi, a user may list other machines to watch (a NAS, a camera, a laptop, a virtual
machine), each with a kind. In the medieval world each kind is drawn as a medieval thing that
stands for it. Each kind was first drawn as the device it is (a white bullet camera, a grey tower
case, the same case in dots, a plain grey box), which sat oddly in a medieval scene. A later
redesign put the scrying crystal in place of the cauldron, which is gone entirely, drew the crystal
and the chest at twice their first size and the flask at 1.4 times, and gave the lights colours of
their own with no green left. Together the four make a small workshop:

- **Camera:** a pale barn owl on an iron wall bracket, keeping watch, its eyes the lamp. Its wall
  plate stands where the camera's did, so the poles of the high places still meet it.
- **Machine** (any physical computer: a server, a NAS, a laptop): a scrying crystal in a gilt claw
  stand on a wooden foot, the whole ball the lamp, glowing pale blue-white. A host sees into what
  runs on it.
- **Virtual machine:** a corked glass flask with a paper tag, its blue potion the lamp.
- **Any other kind**, one the page does not know: an iron-bound chest, the jewel in its lock plate
  the lamp, glowing gold.

They are drawn as plainly as the rest of the display, in hard pixels and the palette's colours.

Each device on the ground has a resting place of its own, so that nothing looks dropped on the
floor: the crystal stands on a three-legged stool, the
flask beside the knight's satchel, set down on its side, and the chest on a woven mat with a red
stripe and fringed ends. Each casts a soft shadow on the floor. The rest belongs to the device's
drawing, so it is the same wherever the device stands. When a device is down it falls as before
from its rest: the crystal's stand topples on the stool and the ball rolls off onto the floor
beside it, the flask lies spilt against the satchel, and the chest stands on its end on the mat.

Every scene has places for them where such devices would be. Cameras are mounted high, at or above
the knight's head, on a wall, a tree, a pier or a pole; the other devices stand on the ground,
along the front edge of the floor, in front of the knight and never under its
boots. Each scene has three high places and three ground places, besides the pie's, and they fill
in the order of the list, so a device keeps its place whether it is up or down. A device with no
place left is not drawn but is still watched. Where a scene hosts the goblin or the crate, a
stretch of floor is kept clear left of the knight for them. While the television stands in the
scene the goblin climbs in and the crate lands in front of it, so a ban or an import plays as
usual while something streams.

While a machine is up its light pulses slowly between its full colour and a dimmer one of the same
hue, and is never unlit, so a device that is up never reads as down: the pie's filling red through
the gaps of its lattice, with its steam, the owl's eyes amber, the crystal pale blue-white, the
potion blue and the chest's jewel gold. One rule holds for every device that is down: it
is unlit, nothing of it blinks, and it looks broken from
across the room. The pie's dish holds only the last slice, without steam; the owl hangs upside
down from its bracket by its talons, wings drooping, with dazed spirals for eyes and two feathers
drifting down; the crystal's stand has toppled and the ball lies beside it, dark, with a crack
across it; the flask lies on its side with its cork out beside it, the last of the potion spilt
and dark; the chest stands on its end with its lid knocked off beside it, three coins spilt and its
jewel dark. A question mark blinks over every down device, whether or not it alerts, and carries
the alert; whether the device alerts decides only whether the knight is told. Names are never written in the scene: a device's name shows in the headline while
it alerts.

## Conditions and scenes

The collector reports conditions by id, already in priority order. The page maps each to a scene
and a state of the knight. Highest first:

| Condition | Level | Scene | The knight |
|---|---|---|---|
| `attack` | critical | battlement | sword raised, alarmed |
| `wan_down` | critical | battlement | puzzled, a cut rope |
| `container_unhealthy` | warning | house | in bed, thermometer |
| `disk_full` | warning | cellar | crouched and sweating, carrying a heavy crate against the chest |
| `backup_overdue` | warning | house | hungry, thinking of food |
| `pi_silent` | warning | house | staring at the empty dish |
| `device_down` | warning | the quiet scene of the moment | stays put, frowning, looking towards the empty place |
| `cpu_hot` (Under strain) | warning | training yard | training frantically, sweating; bloated as well when memory is short |
| `ssh_session` | at work | royal court | talking with the monarch |
| `updating` | at work | smithy | hammering the weapon |
| `streaming` | quiet | the quiet scene of the moment | patrolling, and now and then watching the television |
| `night` | asleep | house | in bed, screen dimmed |

Four of them bring a creature, so that a household comes to know what ails it by sight:

- **The siege troll** (`attack`) bangs its club on a gate that rises in the gap of the parapet, and
  puffs between blows. The gate holds.
- **The crow** (`wan_down`) clings to the cut rope and tugs at it, and at night sleeps there.
- **The ghost** (`container_unhealthy`) drifts over the stool with the crate it cannot put down, fades
  and pops back, as the container does.
- **The rats** (`disk_full`) nibble among the stores, one for each fifth of the way from the threshold
  to a full disk, so the cellar fills as the disk does. The cat keeps a truce with them.

They are drawn as the goblin is, in its outline and its cheeks, and small enough or round enough to
frighten nobody. None of them touches the knight, whose own act is unchanged, and no one is hurt. They
cover no figure of the tally in their loops, and no device. Each comes on and goes off in about two
seconds, or stands still for a browser that asks for less motion.

The household keeps a record of the creatures it has met, the fly and the goblin among them. It lies
open on a lectern in the house, a picture a creature, and thirteen milestones earn a trophy each, of
which the first six hang round the weapon on the house's wall. Trophies are earned and never bought.
A new one drops on to its nail with a glint, once, when the scene with the trophy places, the house in
the medieval world, is next on the wall and nothing is wrong. Nothing on the wall says what has not
been met or earned; the settings screen's Bestiary tab does, with a silhouette and a hint for each.

That is each condition's own scene. A generic check (`check:<name>`, see [generic checks](./collector.md#generic-checks))
is acted as the condition it borrows, in that condition's scene and colour, with the check's own
words. While something streams, the house's television stands in
every scene, on a small table (in the cellar on a crate, clear of the shelf above), at the back of
the floor clear of the devices and of the knight's spot, and its picture plays; the knight patrols
the quiet scene of the moment and now and then walks over to the set to watch it. A stream at
night leaves the knight asleep in bed in the house, the television playing in the background, its
light flickering softly over the dark room; the headline still shows the stream. `cpu_hot` is Under strain: a watched machine's CPU or memory,
today this host's, averaged over a window at or above its threshold. It replaced Running hot and
Memory tight (`memory_tight`), so memory under strain plays in `cpu_hot`'s scene, the knight
training and bloated, rather than in the quiet scene of the moment. The settings may move five of them to another scene that can
act them; see [Scenes chosen per condition](#scenes-chosen-per-condition).

With no condition active the quiet scenes take turns: battlement, camp, house, training yard and
smithy, ten minutes each by default, and a minute each in the demo. In each the knight patrols:
two or three stops, the first the scene's own spot
where the knight comes in, each with what the knight does there (stands guard, looks round, sniffs
the air, yawns, trains at the yard's dummy), and a walk between them with a real step, the knight
side-stepping since it always faces out of the screen. In the smithy one stop is the quench: the
knight draws a blank glowing from the forge, carries it to the water barrel and plunges it in with
a burst of steam, looks it over and carries it back to the fire. While something streams the
knight walks to the television as the stream begins, watches it for half a minute, and patrols
on, coming back about every minute and a half. A warning in the same scene holds the knight where
it stands, and the patrol carries on to the stop it was at when it clears; a condition with a
scene of its own changes the scene, and the patrol starts again at the first stop when the quiet
scene comes back; a condition whose act needs a place of its own, the anvil or the yard's dummy,
walks the knight there first; and an event pauses the patrol where the knight stands. The settings choose
which of the five take turns, at least one, and one length for all of them. The smithy joined the
four as a default: a display that has saved its own list of quiet scenes keeps it as saved, and
shows the smithy only once it is chosen there.

The monarch on the throne at court is one of three young adults, each with a look of their own:
monarch A, a king; monarch B, a queen; and monarch C, a monarch who reads as neither. All three
sit the same way and talk with the knight the same way, and differ in hair, crown, robe and what
they hold. A is the default. The monarch has a skin tone of their own, chosen apart from the
knight's from the same six skins of the base pack; by default it is the warm skin, the colours the
court has always drawn. The monarch's hair and robe may take another colour too: the hair any of
the six hair colours of the base pack, the robe any of its six tabard colours. By default, and
whenever "As drawn" is chosen, each monarch keeps their own colours (A brown hair and a red robe,
B dark hair and a violet robe, C fair hair and a green robe). A hair colour shades the monarch's
hair, beard and darkest strands from its own three bands, and the brows from its darkest band,
or from its lightest where that stands out more from the skin (light hair on a dark skin); a
tabard colour's four bands become the robe's, the far sleeve taking its darker two. The crowns,
the ermine and what each holds keep their colours. The settings choose all of this (see below),
and the address's `mon=`, `ms=`, `mh=` and `mr=` choose it for screenshots (see
[display.md](./display.md#the-address)).

## Scenes chosen per condition

Each scene declares the conditions it can act out, from what each condition needs: the props it
shows, where the knight stands and what the knight does. A scene that takes the knight's pose
over for its own story (the court, where the knight talks with the monarch) acts only its own
condition. The smithy has three acts of its own: the knight hammers the weapon on the anvil while
updating, works the bellows while the CPU runs hot, the forge flaring with each push, and
quenches a blade at a stop of its patrol; with a device down the knight stands where it is, as in
any quiet scene. Under strain with memory short, the knight works the bellows bloated. The pie stands to the right of the knight's spot
in the battlement, the camp and the house, and to the left everywhere else, so only those three
can show the knight staring at the empty dish. The weapon is put away in the house, the cellar and the smithy,
so none of them can show it raised against an attack. A condition the knight patrols through (the
crate of `disk_full`) needs a scene whose stops leave the knight's face alone: the cellar's guard
stops and the yard's, not the stops where the knight sniffs or yawns. Under strain and hunger show
on the knight alone, so every scene that leaves the pose alone can act them.

| Condition | battlement | camp | house | yard | cellar | smithy | court |
|---|---|---|---|---|---|---|---|
| `attack` | own | yes | | yes | | | |
| `wan_down` | own | | | | | | |
| `container_unhealthy` | | | own | | | | |
| `disk_full` | | | | yes | own | | |
| `backup_overdue` | yes | yes | own | yes | yes | | |
| `pi_silent` | yes | yes | own | | | | |
| `device_down` | yes | yes | yes | yes | | yes | |
| `cpu_hot` | yes | yes | yes | own | yes | yes | |
| `ssh_session` | | | | | | | own |
| `updating` | | | | | | own | |
| `streaming` | yes | yes | yes | yes | | yes | |
| `night` | | | own | | | | |

The settings offer a choice of scene for a condition that has a scene of its own and that more than
one scene can act: `attack`, `disk_full`, `backup_overdue`, `pi_silent` and `cpu_hot`. Not
offered: `wan_down` (only the battlement has the bell's rope to cut), `container_unhealthy` and
`night` (the bed is in the house; the night is left out by design, since the knight sleeps where
the bed is), `ssh_session` (the court) and `updating` (the smithy), each of which one scene alone
can act; and `device_down` and `streaming`, which play in whichever quiet scene is showing. The scenes still list `memory_tight` among what they can act, as the packs do, for a pack
from before; the page never acts it on its own ([worlds.md](./worlds.md)). Nothing changes until a scene is chosen, and a choice the chosen scene
cannot act is ignored, so the condition plays in its own scene. A chosen scene changes only where
the condition plays: the condition's level, its headline and the knight's state stay as they are.

## Settings

Each display has a settings screen, opened by pressing and holding anywhere on it for two seconds;
a tap still toggles full screen. It holds the knight's look (build, weapon, skin, hair colour and
style, tabard, plume, and under Armour the shield, helmet, plume style, body, shoulders, arms,
hands, legs, feet and back), the monarch and the monarch's skin, hair and robe, the cat's coat, the display preferences
(headline size, a 24-hour or 12-hour clock, the temperature in degrees Celsius or Fahrenheit,
whether the helmet stays on indoors, whether lightning flashes in a storm, whether the world's
seasonal decorations show, and a switch for each season and holiday on a Seasons page, where the
household's own dates are set too), which quiet
scenes take turns and for how long, the scene each offered condition plays in, where the world's
decorations hang and stand, and a read-only status page: the page's version, the state file's age, the sources and the packs. A side rail keeps every page one tap away. A choice applies at once, to the scene
behind as well, which keeps running dimmed, and there is no Save button; each page ends with a
button that puts the settings back to the config default. The screen closes with DONE, Escape, or
after a minute without a touch, counting down the last ten seconds, and reloads the page as it
closes when anything was changed; tapping the dimmed edge does
not close it, so a hand brushing the frame does nothing. Every touch target is at least 48 CSS
pixels, for a large tablet in landscape, a small desktop window and a small tablet upright (600 to
780 wide) alike. On a phone, under 600 wide or on its side, a few are 40 or more, the main ones 44 to
48 ([display.md](./display.md#the-settings-screen)).

The Decorate page shows one scene at a time, as large as the screen allows, with the world's
stores in a tray under it. An item is dragged from the tray to a place in the scene, from one
place to another, or off the scene to put it away (on a phone, to the tray); the places that take it
light while it is held, and the nearest of them shows it where it would go. A tap on an item and then on a place does the
same without dragging, for a keyboard or an unsteady hand. Nothing comes out of the stores by
itself. AS THE WORLD SETS IT puts the scene on screen back to the world's own layout, and EVERY
SCENE does so for all of them after asking; each can be undone for a few seconds. A layout made in a
desktop browser shows on every wall at its next poll, with no reload.

The settings belong to the deployment, not to one display: the bundled server keeps what any
screen chooses, and every display shows the same, a change on one reaching the others within
seconds. A display with no keyboard or mouse, such as a monitor on a headless host, therefore
shows what was chosen on the tablet. The wall's screen saves without a code, since it holds only
how the display looks. Each setting comes from the highest of four levels: the address (for
screenshots), the saved settings, the defaults in `config.toml` that the collector passes on in
`state.json`, and the page's own.

The sources, thresholds and devices are set on the admin page, which the bundled server
serves at `/admin` behind a password kept in `.env`, from a laptop or a phone; `config.toml` is the
level under it, and still the way to set them by hand. A change there is checked by the
collector's own rules before it is kept, and the collector takes it up at its next poll with no
restart. The admin page also writes the look, display, quiet scenes, scenes and the realm's rates through the same
store as the walls' screens, so the two never disagree. Credentials stay in `.env`: the page says
which are there, by name, and never shows or takes one. It is described in
[display.md](./display.md#the-admin-page) and [server.md](./server.md#the-admin-page).
Without the server (opened from disk, the website's demo, or served by another web server) each
browser keeps its own choices. The demo has the same screen.
The builds are shown by their names, Classic, Broad and Slim, all three ready. [display.md](./display.md#settings)
describes the screen and the levels in full.

## Art

All seven scenes (battlement, camp, house, training yard, cellar, smithy and court), the tavern the
household may buy, the knight,
the cat and the props are drawn on one grid of 960 by 600 with the ground at 530, in whole pixels,
scaled by a whole number of device pixels where the screen allows (three on the target tablet).
The still part of a scene is painted once and kept. Only what moves is drawn each frame. The sky,
the light and the shadows follow the real day and night and the weather outside when the collector
has a location to ask about (`[sources.weather]`, off by default; with it off every wall draws the
night, clear and calm), and [page.md](./page.md#the-sky) describes how they are drawn. The
knight is drawn from the base pack and the rest of the medieval world from its own pack, and each
keeps a copy drawn by code, which the page falls back on when a pack
cannot be used ([world-loading.md](./world-loading.md#two-copies-held-equal)). The decorations, the
tally, the creatures, the trophies and the lectern are drawn from the pack alone.

Another world's art comes as a world pack ([worlds.md](./worlds.md#other-worlds)). A world chosen
whole draws only its own parts, since its preset names a part of every kind and a scene for every
condition, so a world chosen whole never shows two styles. Two styles may share a screen when the
settings mix parts: a condition with no scene in the chosen world, or given a scene from another
world, plays in that other world's scene, and a foe, a pet or the devices of one world may stand in
another's scene. The settings screen's status page says so: it names the world each part comes
from, and each part shown in place of another
([worlds.md](./worlds.md#when-parts-of-different-worlds-meet)).

## The collector

A small Python program with no third-party dependencies, run as a container:

- no Docker socket: container state comes from a read-only Docker API proxy over HTTP;
- a non-root user, a read-only root filesystem, no capabilities;
- host figures from read-only mounts, everything else by asking the services it watches over
  HTTP, DNS or a TCP connection, and the machines listed as devices by a TCP connection
  or one web request each;
- one output, written atomically: `state.json` in a folder the bundled server, or a web server
  of your own, serves;
- one request to the weather service, only when the user writes `[sources.weather]`: the weather,
  the temperature, the day's rain, snow and sleet by the hour and the sun times at a location
  rounded to about a kilometre, every 15 minutes by default
  ([configuration.md](./configuration.md#the-weather));
- one message to the project, the usage counts, and only when the user turns them on with
  `KW_ANALYTICS=on`: a few counts and built-in ids sent to the project at start and every six
  hours, never a name, an address or a credential, and nothing at all while they are off, as they
  are unless turned on ([configuration.md](./configuration.md#usage-counts)).

It keeps the short history that its judgements need (a CPU averaging 85 percent or more over the
last 30 seconds is Under strain; a spike of a few seconds is not), so the page stays stateless.
Every source may fail on its own: the collector reports the source as unavailable and carries on.

Sources are separate modules behind one small interface, so a homelab with different tools swaps
a module and leaves the rest alone.

## Serving

The page is static files, and `docker compose up` serves it with the bundled server, a second
container from the same image: the page, `state.json`, the settings saved for every display, the
count of displays the collector sends with its usage counts, and the admin page, where the
household's settings are changed behind a password ([server.md](./server.md)). It holds no credential, mounts no secret and writes only its own
folder. It is open to the LAN with no login by default; it is the operator's job to put
authentication in front of it before it is reached from anywhere else, since `state.json` holds
container names, addresses and what is being watched. Any other web server will do instead, with
each browser then keeping its own settings and no admin page. The collector opens no port.

## Decisions not yet made

- How the display behaves overnight on the tablet itself (dimming, sleep), which belongs to the
  kiosk browser more than to this project. The page asks for a screen wake lock in live mode and
  goes full screen on a tap, and leaves the rest open.
