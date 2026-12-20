# Worlds

A world is everything round the watcher: the scenes, the supporting cast, the drawings of the
devices, the words and the overlay, and a preset that names one of each. The watcher is the figure
that mirrors the homelab, and in the medieval world it is the knight ([design.md](./design.md#terms)).
This page is for anyone making a world pack. It gives format 1.1, the version of the pack format
that carries a world as data, its sections, costs and limits, the words, the overlay and the
presets, and what happens when the settings mix parts of different worlds; format 1.2, which
adds weapons and foes that fire; format 1.3, which adds a scene's quench and bellows; format 1.4,
which adds the patrol and the television; format 1.5, which adds the sky, the weather, the
light and the shadows; format 1.6, which draws decorations in a scene's decor places and adds
a preset's `keep`; format 1.7, which adds the realm's part, prices and the money's name; format
1.8, which adds the tally, where each scene shows the purse; format 1.9, which adds creatures,
stages, trophies and the lectern; format 1.10, which adds the seasons: lent decorations, the
places kept for them and where each season puts them; and format 1.11, which adds the upgrades, more
drawing in a scene for sale, and a scene that is bought. Format 1.0, the checks and signing, which hold for every pack, are
in [packs.md](./packs.md).

| Part | Section | Described in |
|---|---|---|
| scenes | `scenes`, with `stamps` for shapes they share | [scenes.md](./scenes.md) |
| the patron, foes, critters, pets and creatures | `cast` | [cast.md](./cast.md#the-cast) |
| the devices' drawings | `props` | [cast.md](./cast.md#the-devices) |
| the quiet line's and the captions' words, the settings screen's labels | `words` | [below](#words-and-the-overlay) |
| the colours and the font of the words over the scene | `overlays` | [below](#words-and-the-overlay) |
| one of each part, chosen as a whole | `worlds` | [below](#worlds-as-presets) |
| the sky, the sun, the moon, the weather and the wind | `skies` | [below](#a-sky-set) |
| the decorations a household places in the scenes, and those its world owns from the start | `decorations`, a scene's `decor`, a preset's `keep` | [below](#format-16), [packs.md](./packs.md#decorations) |
| what the realm's shop sells and the money's name | a decoration's `price`, a word set's `currency` | [below](#format-17), [packs.md](./packs.md#the-realm-in-format-17) |
| the tally, which shows the purse in each scene | a scene's `realm`, a prop set's `tally` | [below](#format-18), [scenes.md](./scenes.md#the-tally), [cast.md](./cast.md#the-tallys-drawing) |
| creatures and what they do while a scene acts a condition, trophies, and the lectern | `cast`, a scene's `stages`, a decoration's `milestone`, a scene's `realm`, a prop set's `lectern` | [below](#format-19), [scenes.md](./scenes.md#stages), [packs.md](./packs.md#trophies-in-format-19) |
| the decorations a season lends, the places kept for them and where each season puts them | a decoration's `lent`, a decor place's `lent` and `still`, a preset's `seasons` | [below](#format-110), [packs.md](./packs.md#lent-decorations-in-format-110) |
| what is for sale to change a scene, the layers that wait on it, and a scene that is bought | `upgrades`, a layer's `own:<upgrade>` | [below](#format-111), [packs.md](./packs.md#upgrades-in-format-111), [scenes.md](./scenes.md#layers-that-wait-on-an-upgrade) |
| the watcher's body, outfit and colours | `builds`, `items`, `swatches` | [packs.md](./packs.md) |

The page ships one world, the medieval world, in its own pack, `kw.medieval`, beside the base pack
that holds the knight. It is the base world: every part a page cannot find elsewhere comes from it.
The medieval world's pack holds every scene (the battlement, the camp, the yard, the cellar, the
smithy, the house, the court, and the tavern, which the household buys), the devices as the prop set `props.medieval`, the cast (the
three monarchs, the goblin, the fly, the mouser cat and the five creatures of its stages), the words, the overlay and the preset
`world.medieval` ([The medieval world's pack](#the-medieval-worlds-pack)). The page builds the
server's line of the calm screen and the events' captions from the parts the collector sends, in the world's words, and
takes the colours and the font of the words over the scene from the world's overlay. Version
0.12.0, which adds the eight decorations of the starter set, every scene's decor places and the
preset's `keep` (format 1.6), was signed on 15 December. Version 0.13.0, of format 1.7, adds the
realm's ten priced decorations, the currency, crowns, and a counting corner in every scene; it
was signed on 15 December. Version 0.14.0, of format 1.8, puts the tally in the corner's place and
was signed on 16 December. Version 0.15.0, of format 1.9, adds the creatures, the stages they play,
the thirteen trophies with their places in the house and the lectern, and was signed on 16 December.
Version 0.15.1, which words a finished backup's caption `BACKUP SAFE`, was signed on 16 December.
Version 0.16.0, of format 1.10, adds Midwinter's set: seven lent decorations, eleven lent places and
the season's layout ([Midwinter's set](#midwinters-set)); it was signed on 18 December. Version 0.17.0
adds the sets of ten more occasions, 26 lent decorations and a layout for each
([The ten occasions' sets](#the-ten-occasions-sets)); it was signed on 18 December. Version 0.18.0, of
format 1.11, adds six home upgrades for the quiet scenes ([The home upgrades](#the-home-upgrades)); it
was signed on 19 December. Version 0.19.0, of the same format, adds the tavern, a sixth quiet scene
that the household buys ([The tavern](#the-tavern)); it was signed on 19 December.
Signed, the pack is drawn from by a deployed page and a `dev` page alike; unsigned, by a `dev` page
alone.

Any other world pack the page loads, shipped beside it or downloaded into `data/packs/`, reaches
the wall through the settings: its scenes, cast, words, overlay, body, swatches and items, under
their long names, `<pack id>/<id>` ([Other worlds](#other-worlds)). A deployed page reads only
packs signed with the project's key, and a `dev` page unsigned ones too
([packs.md](./packs.md#signing)). How the page loads a world, and what it draws when a part is
refused or throws, is in [world-loading.md](./world-loading.md); a small world made for the tests,
`test.orbit`, proves that every part can be swapped ([tests.md](./tests.md#the-test-world)).

## Format 1.1

Format 1.1 adds the sections a world needs: the scenes, the supporting cast, the drawings of the
devices, shared shape groups, flavour words, the overlay's look and presets that name one of each.
The library reads `[1, 1]` beside `[1, 0]`, [`[1, 2]`](#format-12), [`[1, 3]`](#format-13),
[`[1, 4]`](#format-14), [`[1, 5]`](#format-15), [`[1, 6]`](#format-16), [`[1, 7]`](#format-17),
[`[1, 8]`](#format-18), [`[1, 9]`](#format-19), [`[1, 10]`](#format-110) and [`[1, 11]`](#format-111),
and refuses `[1, 12]` and anything newer at the `format` step (`pack.format: is 1.12, newer than this
engine's 1.11`). The minor
is compared as a number, so 10 comes after 9. It checks
every new section by the same steps as the rest, in the same order, and keeps it as data in the
loaded pack's `data`.

**`read()` compiles nothing of these sections:** it checks them and keeps them as data. The scene
compiler, `web/js/world.js`, compiles a scene of a loaded pack into the scene interface, and the
page draws every scene from the medieval world's pack that way, with its devices from its prop set
and its monarchs, goblin and fly from its cast, builds the server line and the captions in its words,
takes the words' colours from its overlay, resolves the settings against its presets and draws
each kind of device from the prop set chosen for it. The closed lists those parts own are fixed in `pack.js` under the names below and exported
as `WORLD_LISTS`. The effects library is built: `effects.js` gives each effect's table of fields and
cost, which `pack.js` checks and costs a pack's effects by, and draws them for the scenes
([page.md](./page.md#the-effects)).

A pack of format `[1, 0]` reads exactly as before: none of the new sections is a field of it, only
the base pack may carry builds, and `pick` and `lamp` are free as palette set names.
`tests/web/base-read.test.js` holds the base pack's whole read, its signed bytes and eighteen of its looks
(six on each of its three builds) equal to a copy stored from the library before format 1.1.

What 1.1 changes for the sections 1.0 has:

- any pack may carry `builds`, each with its head item in the same pack, as in 1.0; `defaults` stays
  the base pack's alone;
- `pick` and `lamp` are reserved set names: a pack's own palettes may not take them;
- items, rest views and decorations read exactly as in 1.0.

### The sections

| Section | Holds | Each, at most |
|---|---|---|
| `stamps` | named lists of shapes, drawn where a `use` shape puts them | 64 per pack, 64 shapes each |
| `scenes` | backdrops, moving parts, places, what each scene can act | 16 per pack |
| `cast` | patrons, foes, critters, pets and creatures | 16 per pack |
| `props` | prop sets: a drawing for each kind of device | 8 per pack |
| `words` | flavour lines and the settings screen's labels | 8 per pack |
| `overlays` | the overlay's colours and font | 8 per pack |
| `worlds` | presets, one of each part | 8 per pack |
| `skies` | sky sets, from format 1.5 ([A sky set](#a-sky-set)) | 4 per pack |
| `sounds` | reserved: checked to be an object, signed, never read | |

Ids in each section match the local pattern, `^[a-z][a-z0-9.-]{0,47}$`. The counts per pack are
checked at `counts`, as for items and decorations.

### Costs and limits

A world shape costs what the 1.0 measure gives, at the ends of every value's range, the screen's
edges included. A glow costs 3 and counts toward the glows; a `dith` its dots; a `use` its stamp's
shapes; a tile its shapes times the most repeats its range allows; a mark nothing, since the engine
counts its own drawing, but a `rest` mark for the weapon at a frame that names a stamp, which costs
the stamp's shapes twice, for the two the engine draws; an effect what its own cost function in `effects.js` gives for its fields
at the ends of their ranges, 3 for each glow among it, which also count toward the glows. A band
list of the user's skin counts as 8 bands, here as in 1.0, a pick, a mix, a contrast, a colour drawn and dressed and the down lamp as one
colour.

| What | Limit |
|---|---|
| a scene's still layers | 2 000 shapes and 200 000 fills, tiles and stamps counted out |
| a scene's moving and over layers, in one frame | 400 shapes, 16 000 fills and 24 glows; the pole counted once under each of the three high places |
| layers, tiles and effects in a scene | 32, 64 and 48, effects counted out of their tiles |
| a patron | 16 000 for its still parts, 400 for each mouth |
| a foe | 8 000 for each pose, its parts included |
| a critter | 200 for each frame and for what falls |
| a pet | 8 000 for each pose of each coat, its stamp's shapes |
| a creature | 8 000 for each pose |
| a kind | 4 000 for each state's still part, 600 for its moving part and its own lamp |

From format 1.6 each decor place of a scene adds a reserve to its still layers and to its frame
before these limits are applied ([The reserve](#the-reserve)). From format 1.5 a scene with a `sky`
or a `light` is costed with the weather the engine draws over it ([Format 1.5](#format-15)). The counts step works out, with the engine's sky library, `sky.js`,
the worst frame each of the pack's own sky sets, and the code's `sky.medieval`, draws over the
scene: every weather state at every wind strength, alone and at every twentieth of the way through
a fade between two of them, at the widest screen the caps allow, 1 400 by 600 (a canvas of 1 432
with the 32 of sway). It takes the worst of each figure, since a scene may be drawn under any
world's sky. A fall's count is fixed at the grid's size, `min(w, 960) * min(h, 600)`. A glow still
costs 3 fills and 1 glow, though it is drawn as one smooth sprite, as strong as the three discs of falling strength it replaced, so a pack of any format costs the same.

| What, from format 1.5 | Limit |
|---|---|
| one frame of a scene, the weather's fills and glows added to its moving and over layers' | 16 000 fills and 24 glows, as above |
| blits in one frame: the sky and the backdrop (two of each while a fade runs), the shadow layer and its figures, fog banks, cloud shadows, smoke, one for each four rows that sway, and one for each of the scene's own glows | 256 |
| pixel visits to repaint one state's still layers: the sky over its box, the low sun's band, the sun's bloom, the moon's halo, the rainbow, and the backdrop's light over each light's reach, the golden wash and a window's light | 4 000 000 |
| a scene's still layers, with the snow lying, the wet ground and its puddles and the haze | 200 000 fills, as above |
| the rows a scene's `ground` and `light` lay out at the widest screen | 128 ledges, 96 casters, and a ledge at most 2 912 wide |

Each sky set is also costed on its own, against two reference scenes fixed in `sky.js`
(`REFERENCE`), whatever scenes its pack gives, since a world's sky is drawn over the base world's
scenes too: an outdoor scene with the medieval world's largest sky, four puddles and a fire, and a
window as large as the house's with the weather at full scale. What it draws there must leave room
for a scene's own moving layers, so a set is refused over 13 900 fills, 4 glows, 192 blits or
4 000 000 pixel visits (`SET_ROOM`), with the reason `pack.skies.sky.storm: costs up to 14102
fills in one frame over the reference scenes, more than 13900`. At run time the engine thins the
fall so that a frame stays within 16 000 fills whatever mix of worlds is on screen.

The sky library is loaded by the page and, under Node, asked for beside `pack.js` the first time a
pack gives a scene a sky or a light. A page without `sky.js` draws no weather, so there the scene is
costed by its own layers alone and drawn as before.

`WORLD_LIMITS` in `pack.js` holds these. A loaded 1.1 pack carries `world`, the costs the counts
step found: each scene's still and frame shapes, cost and glows, each cast member's, each kind's
and each stamp's. A scene costed with the weather also carries the weather's fills in its still
layers (`still.weather`), its frame's weather (`frame.weather`, `{ cost, glows }`), its blits
(`frame.blits`) and its pixel visits (`frame.visits`). The depth of nesting stays 12 and is checked before the format, so a world pack
must keep within it: a hash or a wave in a point of a tile's shape would sit 13 deep and is refused
at the `json` step, while one in a length of a tile's shape, or in a point outside a tile, is not.

`tests/web/format-1.1.test.js` checks all of this; see [tests.md](./tests.md#the-pack-librarys-tests).

## Format 1.2

Format 1.2 adds what a world needs for weapons that fire, on the same terms as 1.1: everything it
adds is a field a pack of 1.0 or 1.1 does not have, refused there at `fields`, and a pack of 1.0 or
1.1 reads exactly as before on a page of 1.2. `tests/web/base-read.test.js` holds the base pack's
read to the copy first stored before format 1.1 (the base pack moved to format 1.2 for its crossbow
in 1.5.0, and every look stored before it kept its records and costs), and `tests/web/orbit-swap.test.js` holds the test
world's 1.1 file to the same read on a library of format 1.1 as on this one. A page of format 1.1
refuses a pack of 1.2 at the `format` step (`pack.format: is 1.2, newer than this engine's 1.1`), and
every part that pack would have set takes the base world's. What 1.2 adds:

- on a `main` item, `use`, `barrel`, `muzzle`, `range`, `shot` and `stowed`
  ([packs.md](./packs.md#weapons-that-fire));
- on a foe, `fires`, and a seventh pose, `aim` (below);
- the engine's effects `flash`, `bolt`, `tracer` and `beam`, which the engine draws for a weapon or
  a foe that fires, in its shot's colours; a scene does not name them
  ([scenes.md](./scenes.md#the-effects)).

A foe that fires carries `fires`, `{"muzzle", "shot"}`: `muzzle` a pair in the foe's own
coordinates as it is drawn facing left, mirrored with the foe, which must lie inside its sprite;
`shot` as a weapon's, `{"kind", "colour", "flash"}` with `flash` optional. It must give the pose
`aim` beside the six every foe gives, which the engine plays in place of the taunt. Both are
checked at `rules`, and the pose is costed with the others at `counts`. A foe without `fires` may
give `aim` too, and is then never asked for it.

```json
"foe.glitch": {
  "role": "foe", "name": "Glitch", "...": "as every foe",
  "fires": { "muzzle": [-76, -83], "shot": { "kind": "tracer", "colour": "#ff8fb0", "flash": "#fff3a0" } },
  "poses": { "stand": {}, "...": "the six", "aim": { "parts": ["body"], "shapes": ["..."] } }
}
```

The loaded pack keeps `fires` and `aim` in its `data`, and the counts step's `world.cast` gives the
aim pose's cost after the other six. The scene compiler compiles `aim` and paints it once as it
does the six, and the foe player plays it: the foe aims from 1 230 ms and fires once at 1 350,
before the watcher strikes. The watcher is never hit. The shot misses over the watcher's head, or
stops at the shield's face with a spark when a shield is carried and the foe is on the shield's
side, the left; the watcher's eyes go wide for 200 ms as it passes. A foe on the right misses
overhead even with a shield carried. [page.md](./page.md#the-acts-with-a-weapon-that-fires) gives
the timings and [cast.md](./cast.md#the-cast-on-the-page) the compiled foe.

`tests/web/fire.test.js` checks the fields and rules of 1.2, and the test world has a copy of
format 1.2 with a weapon of each use and a foe that fires; see
[tests.md](./tests.md#the-test-world).

## Format 1.3

Format 1.3 adds two parts a scene may give for acts the format could not name before, on the same
terms as 1.2: each is a field a pack of 1.0 to 1.2 does not have, refused there at `fields` by name
(`pack.scenes.smithy.bellows: is not a field here`), and a pack of 1.1 or 1.2 reads exactly as
before on a page of 1.3. A page of format 1.2 refuses a pack of 1.3 at the `format` step, and
every part that pack would have set takes the base world's. What 1.3 adds, on a scene:

- `quench`, `{ "water": [x, y], "stand": [fire, water] }`: the quiet act, the watcher heating a
  blank in the fire, carrying it to the water and quenching it. `water` is where the blank goes in,
  on the grid, its y the water's face; `stand` the watcher's x at the fire and at the water, each a
  whole number from 0 to 960. The act plays while all is quiet;
- `bellows`, `{ "stand", "handle": [x, y], "travel", "div" }`: the act of the CPU running hot, the
  watcher pumping a bellows. `stand` is the watcher's x (0 to 960), `handle` the middle of the
  handle's crossbar with the bellows open, `travel` how far it goes down pressed (1 to 120) and
  `div` the pump's period over 2 pi, in ms (32 to 10 000): the bellows are pumped once every 2 pi
  times `div` ms, the period of a `wave` of that `div`, so that a glow of the scene keeps time with
  the pump. The act plays while the CPU runs hot, and the scene's `can` lists `cpu_hot` for it;
- the named value `pump`, how far the bellows are pressed, 0 open and 1 pressed, which a moving or
  over layer of a scene with `bellows` may lean on. Its coefficient is the travel of a point, a
  multiple of 1/8 within an offset: `{ "c": 409, "pump": 30 }` is a point that stands at 409 open
  and 439 pressed. Anywhere else it is refused at `references` by name.

How the acts play, and what the engine draws for them (the steam, the rings on the water, the drips
and the glint), is in [scenes.md](./scenes.md#how-a-scene-compiles). `tests/web/world.test.js`
checks the parts and `pump`, and their refusal in 1.1 and 1.2.

## Format 1.4

Format 1.4 carries the knight's patrol, the television in every scene and the devices' resting
places. As before, a field a pack of 1.0 to 1.3 does not
have is refused there at `fields` by name (`pack.scenes.battlement.tv: is not a field here`), a pack
of 1.1 to 1.3 reads exactly as before on a page of 1.4, and a page of 1.3 refuses a pack of 1.4 at
the `format` step, so that every part it would have set takes the base world's. What 1.4 adds:

- on a scene, `tv`, `{ "x", "stand", "watch" }`: where the television stands while something
  streams, what it stands on (`table`, `crate`, or `none` where the scene draws its own set), and
  where the watcher watches it from ([scenes.md](./scenes.md#the-fields-of-a-scene));
- the round act `quench`: one loop of the scene's quench at that stop of the patrol, which needs the
  scene's `quench`. A scene with a `quench` and no such round plays it while all is quiet, as in 1.3;
- a scene with an `anvil` gives its `rounds`, and the watcher patrols there too: the engine walks
  it back to the spot, which the anvil counts from, before the hammer plays;
- on a prop set, `tv`, its television, drawn in every scene that stands one
  ([cast.md](./cast.md#the-television)); a set that gives none leaves the base world's;
- the ground class box 24 taller, `[-66, -117, 56, 2]`, room for the scrying crystal on its stool. A
  pack of 1.0 to 1.3 keeps `[-66, -93, 56, 2]` for its places and its kinds, so a world whose places
  only just clear the old box is not refused; a kind's `mark` may be up to 184 in every format;
- `streaming` plays in the quiet scene of the moment, as `device_down` does: a preset's
  `scenes.for` names no scene for it, and each of its quiet scenes lists it in `can`, which needs a
  `screen` or a `tv`. A preset of 1.1 to 1.3 still names one, which the page reads and passes over,
  since every quiet scene acts it now.

The effect `picture`, a television's picture, is the engine's, as every effect is, and so any
format from 1.1 may name it; a page from before it refuses it at `fields`.
`tests/web/world.test.js`, `tests/web/format-1.1.test.js` and `tests/web/patrol.test.js` check the
parts and their refusal before 1.4.

## Format 1.5

Format 1.5 carries the sky, the weather, the light and the shadows. As before, a field a pack of
1.0 to 1.4 does not have is refused there at `fields` by name (`pack.scenes.battlement.sky: is not
a field here`), a pack of 1.1 to 1.4 reads exactly as before on a page of 1.5, and a page of 1.4
refuses a pack of 1.5 at the `format` step (`pack.format: is 1.5, newer than this engine's 1.4`),
so that every part it would have set takes the base world's. What 1.5 adds:

- `skies`, a section of sky sets, at most 4 to a pack, each the sky, the sun, the moon, the
  weather, the wind and the slow changes of a world ([A sky set](#a-sky-set));
- on a preset, `sky`: the sky set the world uses, a local id or a long name;
- on a scene, `sky`, `light` and `ground`: where its sky shows, what lights it and casts shadows,
  and where weather lands ([scenes.md](./scenes.md#the-sky-the-light-and-the-ground));
- the mark `sky`, in a still layer, where the sky shows through the backdrop, and the predicates
  `dawn`, `dusk` and `fair`, with `day` and `night` holding in their phase of the sky
  ([scenes.md](./scenes.md#how-a-scene-compiles)).

Nothing in a sky set or the new scene fields runs: every field is a number, a hex colour, a pair or
a word from a closed list, held to its range at `fields` and `rules`. The costs of the weather are
counted with the scene's ([Costs and limits](#costs-and-limits)). `tests/web/format-1.5.test.js`
checks every rule of the format.

**The sky in use** is the chosen world's: its preset's `sky`. A preset that names none, and every
preset of a format before 1.5, takes the base world's, `sky.medieval`, which `world.medieval` names.
A scene's own `sky`, `light` and `ground` say where the sky shows, so a scene of one world under
another world's sky draws that sky in its own box. There is no setting for the sky apart from the
world. Where a preset's sky cannot be had, the base world's is used, and the code's copy of
`sky.medieval` in `sky.js` where `kw.medieval` is not loaded
([world-loading.md](./world-loading.md#the-sky-set)).

**On the wall.** The page draws a scene of 1.5 from the state file's weather and sun times and its
own clock ([state.md](./state.md#fields)): dawn and dusk are the 30 minutes either side of a
sunrise and a sunset, a rule of the engine's and no field of the set. With no weather, as on a wall
whose collector reads none, the scene is drawn at night, clear and calm, the moon in the scene's
own place, with its lamplight and its shadows. A scene of a pack before 1.5, or one that gives no
`sky`, `light` or `ground`, has no sky of the engine's, no weather and no shadows; its glows are
drawn smooth, as every glow is.

### A sky set

In `skies`, under a local id. All eight fields are required:

```json
"sky.medieval": {
  "name": "Medieval",
  "phases": {
    "dawn": { "stops": [[0, "#22336c"], [0.42, "#6a68a4"], [0.74, "#d695a6"], [1, "#f8d2a0"]],
              "stars": 0.3, "starsTop": 0.4, "moon": 0.45, "sun": true, "lamps": true, "fire": 0.8,
              "grade": { "gamma": 1.5, "gain": [1.06, 1, 1.02], "sat": 0.9, "air": ["#e8b9a6", 0.07] },
              "cloud": { "fair": ["#ffd2bd", "#a77d97"], "storm": ["#8a7d8f", "#564b60"], "snow": ["#e8d3d0", "#b29ba3"] },
              "rain": "#e6cfd2", "snow": "#ffe9e4", "lying": "#dcc8cc", "fog": "#cdb1ae",
              "window": ["#ffb08a", 0.22], "shadow": "#6a4a78", "reflect": "#c792a6" },
    "day": { "...": "the same fields" }, "dusk": { "...": "the same fields" },
    "night": { "stops": null, "stars": 1, "moon": 1, "sun": false, "lamps": true, "fire": 1, "grade": null, "...": "the rest" }
  },
  "sun": { "high": { "r": 34, "core": "#ffffff", "rim": "#fff0b8", "bloom": ["#fff3c8", 0.75, 210], "halo": ["#ffffff", 0.9, 2.1] },
           "low": { "r": 46, "core": "#fff6d8", "rim": "#ff9e4c", "bloom": ["#ff8a40", 0.75, 300], "halo": ["#ffd8a0", 0.8, 1.8], "band": ["#ff9a50", 0.4] } },
  "moon": { "lit": ["#fffbe6", "#fff3a8", "#e6d47e"], "halo": ["#cfdcff", 0.2, 2.6] },
  "light": { "gold": ["#ffb060", 0.26], "pool": ["#ffb048", 0.2], "rainbow": ["#ff4a3d", "#ff9a3d", "#ffe05a", "#6fd06a", "#5a8cff", "#9a6aff"] },
  "weather": { "clear": { "stars": 1, "moon": 1, "sun": 1, "ambient": 0.15 }, "...": "all ten states" },
  "wind": { "calm": { "slant": 0, "drift": 0.08, "sway": 7, "cloud": 3, "lean": 0, "push": 0, "speed": 1, "trees": 0.6 }, "...": "breezy and strong" },
  "slow": { "fade": 1.5, "snowBuild": 60, "snowMelt": 120, "wet": 10, "dry": 45, "rainbow": 20 }
}
```

`name` is 1 to 48 characters. **A phase**, each of `dawn`, `day`, `dusk` and `night`:

| Field | Rule | Default | What it is |
|---|---|---|---|
| `stops` | 2 to 8 `[f, colour]`, `f` from 0 to 1 and rising, the first 0 and the last 1; or `null`, in `night` alone | required | the sky from top to bottom. At night each scene's own `sky.night` is drawn instead |
| `stars`, `moon` | 0 to 1 | 0 | how strongly the stars and the moon show |
| `starsTop` | 0 to 1 | 1 | the share of the star field, from the top, that shows |
| `sun` | `true` or `false` | `false` | whether the sun shows |
| `lamps` | `true` or `false` | `false` | whether the lamps are lit: their light, their pools on the walls and the floor, their shadows and a torch's smoke |
| `fire` | 0 to 1 | 1 | how strongly an outdoor scene's own glows and its fire's light burn |
| `grade` | `null`, or `{ gamma, gain, sat, air }`: `gamma` 0.5 to 3, `gain` three of 0.5 to 1.5, `sat` 0 to 2, and `air`, optional, `[colour, 0 to 1]` | `null` | how the backdrop's colours are graded as it is painted, outdoors and never at night |
| `cloud` | `{ fair, storm, snow }`, each `[light, shade]` | required | the clouds' colours |
| `rain`, `snow`, `lying`, `fog`, `shadow`, `reflect` | a colour each | required | falling rain, falling snow, snow lying, fog, the tint of the shadows the sky's lights throw, and the puddles' reflection |
| `window` | `[colour, 0 to 1]` | required | the light a window throws into a room |

**The sun**: `high`, by day, and `low`, at dawn and dusk and while the sun stands low by day, each
`{ r, core, rim, bloom, halo, band }`: `r` 4 to 96, `core` and `rim` colours, `bloom`
`[colour, 0 to 1, reach 8 to 480]`, `halo` `[colour, 0 to 1, size 0.5 to 4]`, and `band`, optional
and read on `low` alone, `[colour, 0 to 1]`, the warm band along the horizon. The sun travels its
arc from sunrise to sunset whenever the sun times are known. **The moon**: `lit`, three colours,
and `halo`, `[colour, 0 to 1, size 1 to 4]`. It crosses the night from sunset to sunrise, and its
phase always comes from the date. **`light`**: `gold`, `[colour, 0 to 1]`, the golden light of the
low sun; `pool`, `[colour, 0 to 1]`, the lamplight on the walls and the floor; and `rainbow`, 2 to 8
colours, the outermost first.

**A weather state**, each of `clear`, `cloud`, `overcast`, `fog`, `drizzle`, `rain`, `heavy_rain`,
`sleet`, `snow` and `thunder`, every field optional:

| Field | Rule | Default | What it is |
|---|---|---|---|
| `stars`, `moon`, `sun` | 0 to 1 | 0 | how much of each shows through |
| `ambient` | 0 to 0.5 | 0 | the faint, soft shadow the open sky leaves under everything outdoors, times the phase's share of it: 1 by day, 0.7 at dawn and dusk, 0.3 at night ([scenes.md](./scenes.md#the-sky-the-light-and-the-ground)) |
| `sky` | `null`, or `[tone, 0 to 1]`, `tone` `fair`, `storm`, `snow` or `fog` | `null` | the sky washed toward the clouds' colours, or the fog's |
| `grade` | `null`, or `{ mul, sat, lift }`, each optional: `mul` 0 to 1.5, `sat` 0 to 2, `lift` 0 to 1 | `null` | the backdrop darkened, its colour drained and lifted; half as much at night |
| `clouds` | `null`, or `{ per, tone, size }`: `per` 0 to 16, `tone` `fair`, `storm` or `snow`, `size` `[least, greatest]`, each 0.2 to 3 | `null` | clouds for each 1 000 pixels of the sky's width, their colours and their size |
| `haze` | `null`, or `[top, bottom]`, each 0 to 1 | `null` | a veil of the fog's colour over the backdrop |
| `banks` | `null`, or `{ far, near }`, each whole, 0 to 16 | `null` | fog banks behind the watcher and in front of it |
| `fall` | 0 to 4 layers `{ layer, kind, per, len, speed, a }`: `layer` `far` or `near`, `kind` `streak`, `pellet` or `flake`, `per` 0 to 10 for each 10 000 square pixels, `len` 1 to 32 pixels, `speed` 1 to 1 000 pixels a second, `a` 0 to 1 | `[]` | what falls |
| `splash` | 0 to 120 | 0 | splashes for each 1 000 pixels of ground |
| `pane` | 0 to 40 | 0 | drops for each 10 000 square pixels of a window's glass |
| `wets`, `settle` | `true` or `false` | `false` | whether it wets the ground, and whether snow lies |
| `flash` | absent, or `{ every, jitter, bolt, keys, colour, core, glow }`: `every` 2 000 to 60 000 ms, `jitter` 0 to `every`, `bolt` 0 to 1 000 ms, `keys` 2 to 8 `[ms, strength]`, `ms` 0 to 2 000 and rising, strength 0 to 1, the last 0, and three colours | absent | lightning: one strike in each `every` ms, at a hashed offset within `jitter`; the bolt shows for `bolt` ms, `keys` give the flash's strength over time, `colour` lights the sky, `core` is the bolt and `glow` its halo. A display's lightning setting may turn the flash off |

**A wind strength**, each of `calm`, `breezy` and `strong`, all fields required: `slant` -2 to 2,
the rain's slant; `drift` 0 to 4 and `sway` 0 to 16, the snow's; `cloud` 0 to 60, the clouds' speed
in pixels a second; `lean` 0 to 1, how far the flames lean; `push` 0 to 120, how far the smoke and
the embers are pushed; `speed` 0.5 to 2, a factor on the speed of what falls; and `trees` 0 to 12, how far the parts that
sway move, in pixels. The collector says which strength blows ([collector.md](./collector.md#the-weather)).

**`slow`**, in minutes of the wall's own time, all required: `fade` 0.25 to 10, how long a phase or
the weather takes to fade into the next; `snowBuild` and `snowMelt`, 1 to 600, how long snow takes
to lie in full and to melt; `wet`, 1 to 120, and `dry`, 1 to 600, how long the ground takes to wet
and to dry; and `rainbow`, 0 to 120, how long a rainbow lasts after rain stops, by day, at dawn and
at dusk, in clear or broken cloud.

## Format 1.6

Format 1.6 draws decorations: a household places the decorations its world owns in the scenes'
decor places, and the page draws them as part of the scene. As before, a field a pack of an older
format does not have is refused there at `fields` by name
(`pack.worlds["world.medieval"].keep: is not a field here`), a pack of 1.1 to 1.5 reads exactly as
before on a page of 1.6, and a page of 1.5 refuses a pack of 1.6 at the `format` step
(`pack.format: is 1.6, newer than this engine's 1.5`). What 1.6 adds:

- **Decor places are read.** A scene's `decor`, which every format from 1.1 parses, is anchored: a
  `hang` place at its nail, the top middle, and any other at its foot, the bottom middle, each of an
  even width, on the grid and apart from the scene's other places
  ([scenes.md](./scenes.md#the-fields-of-a-scene)).
- **Decorations are drawn**, held to their boxes with their moving shapes last, and coloured from
  `@base` and the pack's own palettes ([packs.md](./packs.md#decorations-in-format-16)). A
  decoration's still part is painted into the scene's backdrop and its moving part drawn in every
  frame ([scenes.md](./scenes.md#how-a-scene-compiles)).
- **A preset's `keep`**: the decorations a household owns from the start, and where they go
  ([A preset's keep](#a-presets-keep)).
- **A reserve** in each scene's counts for its decor places ([The reserve](#the-reserve)).

Nothing in a decoration or a keep runs: a decoration is shapes and keyframes, and a keep names
decorations, scenes and places of its own pack. A decoration of a pack before 1.6 and the decor
places of its scenes are read as before and not used: no decoration is drawn in that pack's scenes,
and its worlds own nothing. A downloaded copy of `kw.medieval` before 0.12.0 draws no decorations
for the same reason. `tests/web/format-1.6.test.js` checks every rule of the format.

### A preset's keep

```json
"keep": {
  "free": ["banner", "shield", "horn", "lantern", "herbs", "candle", "cask", "hanging"],
  "layout": {
    "battlement": { "decor1": "lantern" },
    "camp": { "decor1": "horn" },
    "yard": { "decor1": "banner" },
    "house": { "decor1": "shield" },
    "smithy": { "decor1": "herbs" }
  }
}
```

| Field | Rule |
|---|---|
| `free` | 0 to 64 local ids of the pack's own decorations, each once: what a household owns from the start |
| `layout` | optional: up to 32 of the pack's own scenes, each an object of up to 16 of its decor places, each naming a decoration of `free` |

At `fields` the shape, the ids and the counts are checked; at `references`, that each entry of
`free` is a decoration of the pack, each scene of `layout` a scene of the pack, each place one of
its decor places and each decoration one of `free`
(`pack.worlds["world.medieval"].keep.layout.camp.decor1: names "urn", which keep.free does not
list`); and at `rules`, that each decoration of `layout` fits its place and is placed once in the
whole layout (`pack.worlds["world.medieval"].keep.layout.house.decor1: names "hanging", which does
not fit this hang place of 48 by 48`, and `...: names "horn", which the layout already places at
camp.decor1`).

The keep is all a pack says about owning. On the page the layout in use starts from the owner's own
placements, where the settings hold any, and fills each place left empty from `layout`, so a new
wall shows the default ([world-loading.md](./world-loading.md#decorations)).

### The reserve

Each decor place of a scene of 1.6 keeps room in the scene's counts for the largest decoration the
format allows: 64 shapes and 8 000 fills in its still layers, and 16 shapes and 400 fills in each
frame (`DECOR_RESERVE`), the weather's counted with them as 1.5 counts it. A lent place of 1.10 keeps
less ([What a scene of 1.10 keeps room for](#what-a-scene-of-110-keeps-room-for)). The reserve is added
before the caps of [Costs and limits](#costs-and-limits) are applied, so a scene that could not hold
a full set of the largest decorations is refused at `counts`: `pack.scenes.yard: costs up to 16012
fills in one frame of its moving and over layers, the weather and its decor places' reserve, more
than 16000`. The loaded pack's `world.scenes` gives each scene's reserve as `decor: { places, still:
{ n, cost }, frame: { n, cost } }`. A pack's other counts are unchanged: 64 decorations (the lent
ones of 1.10 [counted apart](#format-110)), each of at most 64 shapes and 8 000 fills, and the
160 000 pixels of `pix` shapes the whole pack may hold. At run time a scene's `cost`, which the
weather's fall is thinned by, adds the moving cost of each decoration placed in it.

## Format 1.7

Format 1.7 adds the realm's part of a world: what its shop sells, what its money is called, and a
counting corner in each scene, which format 1.8 replaces with the tally. As before, a field a pack
of an older format does not have is refused there at `fields` by name
(`pack.scenes.battlement.realm: is not a field here`), a pack of 1.1 to 1.6 reads exactly as before
on a page of 1.7, and a page of 1.6 refuses a pack of 1.7 at the `format` step. What 1.7 adds:

- **A decoration's `price`**, a whole number from 1 to 999,999, which puts it in the realm's shop
  ([packs.md](./packs.md#the-realm-in-format-17)). A decoration its own pack's preset gives away in
  `keep.free` has none. The shop sells the priced decorations of every pack the page loads, shipped
  or downloaded, and the collector reads the same packs ([display.md](./display.md#the-realm)).
- **A word set's `currency`**, `{ "one": "crown", "many": "crowns" }`, each 1 to 16 characters:
  the money's name, which the Shop and the Economy tabs say. A world whose word set gives none says
  "gold".
- **A scene's `realm`**, `{ ledger: { x, y }, coffer: { x, y } }`, where its counting corner stands:
  the foot, the bottom middle, of the ledger's box, 128 by 60, and of the coffer's, 54 by 40. At
  `rules` both lie on the grid, clear of each other and of every decor place.
- **A prop set's `ledger` and `coffer`**, the corner's two drawings, given together
  ([cast.md](./cast.md#the-counting-corner)).
- **A reserve** in the counts of each scene with a corner.

Nothing in it runs: a price is a number, a currency two words, a corner two points and two lists of
shapes. The page checks a corner and draws none of it, so a world of 1.7 shows no purse in its
scenes until it moves to 1.8. `tests/web/format-1.7.test.js` checks every rule of the format.

### The corner's reserve

Each scene of a pack of 1.7 that gives a `realm` keeps 192 shapes and 13 300 fills in its still
layers and 8 shapes and 200 fills in each frame for the corner, whatever its drawings cost. Like the
decor places' reserve it is added before the caps are applied, and the loaded pack's `world.scenes`
gives it as `realm: { still: { n, cost }, frame: { n, cost } }`.

## Format 1.8

Format 1.8 replaces 1.7's counting corner with the tally: a small slate hung in the background of
each scene, which shows the purse and its rate. A pack of 1.8 that still gives a `ledger` or a
`coffer`, in a scene or a prop set, is refused at `fields` by name
(`pack.scenes.camp.realm.ledger: is not a field here`), and so is a pack of 1.7 that gives a
`tally`. A pack of 1.1 to 1.7 reads by its own rules on a page of 1.8, and a page of 1.7 refuses a
pack of 1.8 at the `format` step. What 1.8 adds:

- **A scene's `realm`**, `{ tally: { x, y } }`, the nail its tally hangs from
  ([scenes.md](./scenes.md#the-tally)).
- **A prop set's `tally`**, `{ shapes }`, one drawing for every scene
  ([cast.md](./cast.md#the-tallys-drawing)).
- **A reserve** in the counts of each scene with a tally.

Prices and the currency are as in 1.7. The figures on the slate are the engine's, drawn in its own
5 by 7 font, never the pack's. `tests/web/format-1.8.test.js` checks every rule of the format.

### The tally's reserve

Each scene that gives a `realm` keeps room in its still layers for the tally, whatever the prop set
in use draws there: 164 shapes and 5 132 fills, for the drawing (up to 32 shapes and 5 000 fills)
and the two figures (up to 132 rectangles). Nothing of it is drawn in a frame. Like the decor
places' reserve it is added before the caps are applied, and the loaded pack's `world.scenes` gives
it as `realm: { still: { n, cost } }`.

## Format 1.9

Format 1.9 adds what a world needs for creatures that come while a condition is acted, and for the
record a household keeps of them. The medieval world's pack has been of 1.9 or later since version 0.15.0, and the page draws all of it:
how the creatures play is in [page.md](./page.md#the-creatures), which trophies hang and where in
[world-loading.md](./world-loading.md#the-trophies), and when the lectern stands in
[world-loading.md](./world-loading.md#the-tally). What 1.9 adds:

- **The cast role `creature`**: a sprite, its feet and up to 12 poses
  ([cast.md](./cast.md#the-cast)). A preset names none.
- **A scene's `stages`**: for `attack`, `wan_down`, `container_unhealthy` or `disk_full`, the
  creatures that come, their keys, and the pet's part ([scenes.md](./scenes.md#stages)).
- **A trophy**, a decoration with a `milestone`, and the decor place kind `trophy` it hangs in,
  which is in one of the preset's quiet scenes ([packs.md](./packs.md#trophies-in-format-19)).
- **The lectern**: a scene's `realm.lectern`, beside its tally, and a prop set's `lectern`
  ([scenes.md](./scenes.md#the-lectern), [cast.md](./cast.md#the-lecterns-drawing)).

As before, a pack of an older format that gives any of them is refused at `fields`: the role and the
place kind by name, as of format 1.9, and a field as one that is not there. A pack of 1.1 to 1.8
reads exactly as before, and a page of 1.8 refuses a pack of 1.9 at the `format` step. A
page of 1.8 also takes at most 512 KiB, where this one takes 1 MiB, so it refuses a larger pack at
`size` before it reads the format. `tests/web/format-1.9.test.js` checks every rule of the format.

### What a scene of 1.9 keeps room for

- **A trophy place** keeps 64 shapes and 8 000 fills in the still layers, as any decor place does,
  and nothing in a frame, since a trophy has no moving part.
- **The lectern** keeps 64 shapes and 2 000 fills in the still layers beside the tally's 164 and
  5 132, whatever its drawing costs, and nothing in a frame. The loaded pack's `world.scenes` gives
  the two together as `realm: { still: { n, cost } }`.
- **A stage** draws each player from a canvas painted once, so in a frame a player is 1 shape and 1
  blit, and a player with a `glow` 1 glow and 1 blit more. Of a stage's players for the day and those
  for the night the larger number counts, and the scene's stages are added together, since one may be
  leaving as another comes. With the scene's own frame, the weather and the reserves they keep to
  the 400 shapes, 24 glows and 256 blits of [Costs and limits](#costs-and-limits). `world.scenes`
  gives them as `stages: { n, blits, glows }`.

## Format 1.10

Format 1.10 adds the seasons: a set of decorations a world lends a household for a few days a year,
meant to go in the scenes last, in each place still empty, so that they never move or cover what the
owner or the knight placed. When a season is on is the collector's alone, so a pack holds no dates.
The page checks all of it and, while a season is on, lays its items in their places
([world-loading.md](./world-loading.md#the-season)). The medieval world's pack is of 1.10 from
version 0.16.0, with Midwinter's set ([Midwinter's set](#midwinters-set)), and has a set for each of the
page's eleven seasons from version 0.17.0 ([The ten occasions' sets](#the-ten-occasions-sets)). What
1.10 adds:

- **A lent decoration**, `"lent": true`: never sold, owned, stored or earned, at most 3 000 fills,
  placed by a season alone ([packs.md](./packs.md#lent-decorations-in-format-110)). A pack has at most
  48, counted apart from the 64 it may have of the rest.
- **A lent decor place**, `"lent": true` on a `hang`, `surface` or `floor` place, which takes lent
  decorations alone, and its `still` mark, for lent decorations with no moving part; at most four in
  a scene ([scenes.md](./scenes.md#lent-places)).
- **A preset's `seasons`**: for each season, where its lent decorations go
  ([A preset's seasons](#a-presets-seasons)).
- **A reserve** in each scene's counts for its lent places, smaller than a decor place's
  ([What a scene of 1.10 keeps room for](#what-a-scene-of-110-keeps-room-for)).

As before, a pack of an older format that gives any of them is refused at `fields`, as a key that is
not there (`pack.decorations["season.wreath"].lent: is not a field here`). A pack of 1.1 to 1.9 reads
exactly as before, with no lent item, no lent place and no season, and a page of 1.9 refuses a pack of
1.10 at the `format` step. `tests/web/format-1.10.test.js` checks every rule of the format.

### A preset's seasons

```json
"seasons": {
  "midwinter": {
    "layout": {
      "battlement": { "season1": "season.wreath", "season2": "season.candles", "decor1": "season.candles" },
      "camp": { "season1": "season.arch", "season2": "season.sprig", "decor1": "season.wreath" }
    }
  }
}
```

| Field | Rule |
|---|---|
| a key | a season's id, 1 to 24 lowercase letters (`SEASON_ID`); at most 16 of them (`LIMITS.seasons`) |
| `layout` | required: up to 32 of the pack's own scenes, each an object of up to 16 of its decor places, each naming a lent decoration of the pack |

At `fields` the keys, the shape, the ids and the counts are checked
(`pack.worlds["world.medieval"].seasons.Christmas: must be 1 to 24 lowercase letters`); at
`references`, that each scene of a layout is a scene of the pack, each place one of its decor places
and each decoration one of the pack's; and at `rules`, that each decoration is lent, fits its place,
and has no moving part where the place is still
(`pack.worlds["world.medieval"].seasons.midwinter.layout.camp.season1: names "season.candles", which
moves, and the place is still`). A season's layout may place one decoration in several places, where
a keep's places each once. A layout may name a decoration place as well as a lent one, for the season
to fill while the household leaves it empty.

The format does not list the seasons. The page lays those the collector may write (`SEASONS`):
`midwinter`, `halloween`, `anniversary`, `household`, `valentine`, `stpatrick`, `blossom`, `pride`,
`solstice`, `harvest` and `bonfire`. The collector puts all eleven on by their dates
([collector.md](./collector.md#seasons)). A world gives a layout for those it has items for, and the medieval world for all eleven. A layout
under any other id is held to every rule above, kept and never laid, so a season added to the list
later needs no new format. The loaded pack keeps all of `seasons` in the preset's data, frozen, as it
keeps `keep`. `tests/web/world.test.js` holds the shipped medieval pack's seasons to the list, so an
id misspelt there, or a season it has no set for, fails.

### What a scene of 1.10 keeps room for

- **A lent place** keeps 64 shapes and 3 000 fills in the still layers, room for the largest lent
  decoration, in place of a decor place's 64 and 8 000, and 16 shapes and 400 fills in each frame
  for its moving part (`LENT_RESERVE`).
- **A still lent place** keeps the same in the still layers and nothing in a frame, since what goes
  there has no moving part.

Like the decor places' reserve it is added before the caps of [Costs and limits](#costs-and-limits)
are applied, and a scene that could not hold its lent places is refused at `counts` with the same
reason (`pack.scenes.yard: costs up to 16012 fills in one frame of its moving and over layers, the
weather and its decor places' reserve and the tally's, more than 16000`). The loaded pack's
`world.scenes` gives the lent places within `decor`, whose `places`, `still` and `frame` count them
with the rest, and as their own part of it, `decor.lent: { places, still: { n, cost }, frame: { n,
cost } }`, in a pack of 1.10.

## Format 1.11

Format 1.11 adds the upgrades: more drawing in a scene the pack already has, for sale in the Shop as
a decoration is, and a scene that is itself bought. What it adds:

- **A pack's `upgrades`**, at most 16: for each, its name, the scene it changes, its price, the part of
  the scene the Shop shows, and optionally the upgrade that must be owned first and whether it opens
  its scene ([packs.md](./packs.md#upgrades-in-format-111)). No id is both an upgrade's and a
  decoration's.
- **The predicate `own:<upgrade>`**, with its negation `!own:<upgrade>`, which a still, moving or over
  layer of the upgrade's scene may wait on beside any other ([scenes.md](./scenes.md#layers-that-wait-on-an-upgrade)).
  Such a layer holds drawing alone: no mark, no group of the bed, the screen or the target, and it is
  not the layer that lets the scene act `wan_down`. So every place, every part and every act of a
  scene is the same with any mix of upgrades owned.
- **A scene that is bought**, the scene of an upgrade with `"opens": true`: quiet, opened by one
  upgrade alone, and named in no preset's `scenes.quiet`, `scenes.for` or `keep.layout`, so a wall
  without it never looks for it. A preset's `seasons` may lay it out, and that layout lies unused
  until the scene is open ([scenes.md](./scenes.md#a-scene-that-is-bought)).

The counts are unchanged. The counts step adds up every layer of a scene whatever its `when`, as
it always has ([Costs and limits](#costs-and-limits)), so a scene that passes holds with every
upgrade drawn at once and costs less with any real mix. The weather's thinning takes the same
figure, so a scene with upgrades has its rain thinned as if all of them were drawn.

As before, a pack of an older format that gives either addition is refused at `fields`
(`pack.upgrades: is not a field here`; `"own:home.flag" is a predicate of format 1.11, and this pack
is of format 1.10`). A pack of 1.1 to 1.10 reads exactly as before and sells no upgrade, and a page
of 1.10 refuses a pack of 1.11 at the `format` step. The medieval world's pack is of 1.11 from version
0.18.0, with six home upgrades ([The home upgrades](#the-home-upgrades)), and sells the tavern from
0.19.0 ([The tavern](#the-tavern)). `tests/web/format-1.11.test.js`
checks every rule of the format.

## Words and the overlay

A word set is `{ name, watcher, labels, quiet, captions }`, and from format 1.7 `currency` too,
`name` (1 to 48 characters) and `watcher` (1 to 32) required. `labels` names any of `watcher`, `patron`, `build`, `tabard`, `plume`,
`helmet`, `foe`, `critter` and `pet`, each 1 to 32 characters. `quiet` gives templates for the parts of the
quiet line, `captions` for the events, each 1 to 8 templates:

| Part | Placeholders |
|---|---|
| quiet: `quiet` | none |
| quiet: `up` | `{n}` |
| quiet: `backup` | `{at}` |
| quiet: `ads` | `{n}`, `{short}` |
| quiet: `rain`, `snow`, `sleet` | none: refused in a word set; the page words them itself, `RAIN {at}`, `SNOW {at}` and `SLEET {at}`, in every world |
| quiet: `reading` | none: refused in a word set; the page shows its `{text}` as the collector wrote it, in every world |
| captions: `ip_banned` | `{addr}`, `{jail}` |
| captions: `import` | `{title}` |
| captions: `backup_done` | `{at}` |

A template is 1 to 32 characters of printable ASCII and `·`, every brace part of a placeholder. A
placeholder its part does not give is refused at `references`. The templates of a part run longest
first, by the text outside their placeholders, at `rules`.

An overlay is `{ name, font, levels, outline, scrim, caption }`, all required, `name` 1 to 48
characters. `font` is one of the
fonts the engine ships, today `vt323`; there is no field for a font file or font data. `levels`
gives exactly `ok`, `warn`, `crit`, `info` and `sleep`, each two hex colours, `outline` and `scrim`
are hex and `caption` a literal colour. At `rules` each level's two colours keep the status's hue and
contrast on black (WCAG's), and `sleep`'s are darker than `ok`'s:

| Level | Hue | Contrast |
|---|---|---|
| `ok` | 110 to 160 | 6 or more |
| `warn` | 28 to 55 | 6 or more |
| `crit` | 345 to 15, through 0 | 6 or more |
| `info` | 180 to 215 | 6 or more |
| `sleep` | 110 to 160 | 3 to 6 |

The page builds the calm screen's server line and the captions from the collector's parts in a word set, and sets
an overlay's values as CSS custom properties; [worlds.md](#the-words-and-the-overlay-on-the-page)
describes both.

### The words and the overlay on the page

The collector writes the quiet line and each event's caption whole, in plain words, and beside them
sends the parts they were written from ([state.md](./state.md)): `quiet_parts` beside `quiet_line`,
as `[{ "k": "quiet" }, { "k": "backup", "at": "03:12" }, { "k": "up", "n": "29" }, { "k": "ads",
"n": "4,812", "short": "4,812" }]`, and `parts` beside an event's `text` for a ban (`addr`, and
`jail` when it has one), an import (`title`) and a finished backup (`at`). Every value is a string
the collector has formatted, in its time zone and with its separators, so the page only chooses
words and joins. A part is sent whenever the collector had the reading, even when its own line had
no room for it.

**The words.** A word set gives each part a list of templates, longest first. `KW.world.join(parts,
sets, limit)` builds a line from them:

- each part takes the first of its templates whose placeholders it has values for; a template that
  names a value the part lacks, or gives empty, is passed over for the next, and a part with none
  left is passed over;
- the parts are joined with ` · `, and while the line is longer than `limit` the last part takes its
  next template, and with none left is dropped, then the part before it the same way. This is the
  rule of the collector's `quiet_line()` and `text.join_fitting()`;
- the first part is never dropped. Alone and still too long it is cut, as the collector's
  `text.clip()` cuts a caption: to `limit - 1` characters, white space trimmed, and `…`;
- runs of white space are made single, and characters are counted by code point, as Python counts
  them.

`join` gives `null` when the set has no templates for a kind of part that was sent, or no part can
be written. `quietLine` gives `join` the page's own templates for rain on the way, the readings and
the calm screen, `KW.world.PAGE_QUIET` and `PAGE_CALM`, under the set's, since no format yet lets a
word set word them; so the medieval line reads `ALL QUIET · RAIN 18:00 · 212W · backup 03:12 · 29
up`. The calm screen ([display.md](./display.md#the-calm-screen)) words its day and readings lines,
and the readout its rain, in the page's own words alone, the same in every world (`dayLine`,
`readingsLine`, `rainWords`), and its third
line with Server details on from the server's parts in the world's words, after the failed source
or ALL QUIET (`serverLine`, through `quietLine`). Each line is joined within 52 characters, or
within the characters its box holds when that is fewer (`main.js` calls with a smaller limit until
the line fits; [page.md](./page.md#the-words-over-the-scene)), and a caption, one part of the
event's type, within 44 (`caption`). Either one shows the collector's text as it is when
there are no parts (an older collector, or an event without them), no words in use, or `join`
gives `null`. So the medieval words give `ALL QUIET · backup 03:12 · 29 up · 4,812 ads slain`
where the collector wrote `... 4,812 ads blocked`, `BANISHED 203.0.113.77 · sshd` for `BANNED
203.0.113.77 · sshd`, `DELIVERED · <title>` for `IMPORTED · <title>` and `BACKUP SAFE 03:12` for
`BACKUP DONE 03:12`. A count too long for the line takes its short form, `1.2M ads slain` for
1,234,567, before it is dropped. `main.js` writes the result with `textContent`, never as markup. The
headline, the detail and the "+N MORE" badge are always the collector's, and so are the detail
line of `streaming` and the streams' badge: the page builds them from `facts.streams` in the
collector's own words, in `KW.state.streamWords` alone, and a word set has no templates for them
([page.md](./page.md#the-words-over-the-scene)).

`labels` name the settings screen's pages in the world's terms: the watcher's page is "The knight"
and the patron's "The monarch" in the medieval world, and the engine calls the pet by its label in
its note, `the cat is hunting`. A label the set leaves out keeps the page's own, and a role whose
part comes from a world other than the words' is called by its plain name. `watcher`, the phrase for
the watcher inside a sentence, is checked and carried in the compiled set, and nothing reads it yet.

**The overlay.** `compileOverlay` turns the overlay into CSS custom properties, which `main.js`
sets on `#surface` once at start-up and `display.css` reads:

| Property | From | Read by |
|---|---|---|
| `--kw-ok` to `--kw-sleep`, `--kw-ok2` to `--kw-sleep2` | each level's two colours | each level's `--fg` and `--fg2`; `--kw-warn` and `--kw-crit` also colour the "+N MORE" badge, and `--kw-sleep2` the streams' badge |
| `--kw-outline` | `outline` | the words' outline, `text-shadow` |
| `--kw-scrim` | `scrim`, as `r,g,b` | the scrim's gradient stops, whose alphas stay in `display.css` |
| `--kw-caption` | `caption` | the caption's background |
| `--kw-font` | `font`, from the fonts the engine ships (today `vt323`) | the display's `font-family` |

The library has checked the values and held each level's colours within the status's bands of hue
and contrast ([Words and the overlay](#words-and-the-overlay)); `compileOverlay` checks their form again,
so that nothing but a six-digit hex colour, an `rgba()` it writes itself or a font of its own list
reaches the style. A pack never supplies CSS. `display.css` gives each property's value today as
its fallback, `var(--kw-ok, #39ff6a)`, for a page without the overlay. The overlay
`overlay.phosphor` holds the same values, so the screen is the same either way.

What the compiler does not build in the words and the overlay, it refuses by name: a font the
engine does not ship. Everything else the library has already refused.

## Worlds as presets

A preset, in `worlds`, is `{ name, body, outfit, scenes, cast, props, overlay, words, picture }`,
from format 1.5 `sky` beside them, from format 1.6 `keep` ([A preset's keep](#a-presets-keep)), with the reserved `sound` and `companion` (objects, never read). `name` is 1 to 48 characters,
`body` names a build, `outfit` its `items` by slot and its `swatches` by set, `scenes` its `quiet`
scenes and the scene `for` each condition, `cast` its `patron`, `foe`, `critter` and `pet`, and
`picture` the scene the settings screen draws the world's card from, `sky`, optional, the sky
set the world uses ([Format 1.5](#format-15)), and `keep`, optional, the decorations the world owns
from the start and where they go. A name in it is a local id or
`<pack id>/<id>`. A local name, or one that names this pack by its id, must exist here, of the right
slot or role, at `references`; one that names another pack is checked for its form alone.

A preset must be complete, at `rules`: every field above; `outfit.items` for each of `legs`,
`boots`, `torso`, `hair`, `plume`, `helmet`, `pauldrons`, `arms`, `gauntlets` and `main`, and for
`back` and `off` if it gives them, and no other slot; `outfit.swatches` for the four sets;
`scenes.quiet`, 1 to 16 scenes, each once; `scenes.for` naming a scene for every condition except
`device_down` and `memory_tight`, and from format 1.4 `streaming`, which have none and play in the
quiet scene of the moment; and a patron, a foe, a critter and a pet. Each of this pack's scenes it
names must be able to do what it is named for: a quiet scene is `quiet` and lists `device_down` and
`memory_tight` in `can`, and from 1.4 `streaming` too, and a condition's scene lists the
condition. `memory_tight` is retired: Under strain (`cpu_hot`) covers
memory, playing in `cpu_hot`'s scene, and the page never acts `memory_tight` on its own. The
format keeps it, so that the signed packs and a user's own that list it still pass; a new pack
may list it or not, and it changes nothing on the wall.

### Presets on the page

`kw.medieval`'s preset, `world.medieval`, is the medieval world, which the settings call
`medieval`: the base world, and the page's own level ([display.md](./display.md#worlds)). Its outfit is
the base pack's `defaults`, its quiet scenes the five the code turns between (`TURNS` in
`engine.js`, `SCENES` in `settings.js`), and its scene for each condition the one
`KW.state.CONDITIONS` gives; `tests/web/worlds.test.js` holds the three equal. While the pack gives
the preset, `KW.settings.pageWorld()` takes the base world's scenes from it; without the pack, from
the code, so with nothing set the display is the same either way.

How the page reads the presets, prop sets and other parts of every loaded pack, and lists them for
the settings, is in [world-loading.md](./world-loading.md#what-the-page-lists-for-the-settings).

## Other worlds

A world pack other than `kw.medieval`, shipped with the page or downloaded into `data/packs/`, is
drawn whole once the settings choose its world or any of its parts. `start()` reads it under the
knight's rule for signatures and puts its parts in place under their long names, `<pack>/<id>`:

| Part | Where it goes | Chosen by |
|---|---|---|
| each scene | `KW.scenes['<pack>/<scene>']`, compiled and guarded as kw.medieval's are, not enumerable | the preset's `scenes.quiet` and `scenes.for`, `[quiet] scenes`, `[scenes]` |
| each member of the cast | `KW.cast.<role set>['<pack>/<member>']` (`patrons`, `foes`, `critters`, `pets`), not enumerable | the preset's `cast`, the look's `monarch`, `foe`, `critter` and `pet` |
| each word set and overlay | compiled and kept, for `useWords()` and `useOverlay()` | the preset's `words` and `overlay`, the look's keys of those names |
| each prop set | compiled kind by kind when first chosen, as before | the preset's `props`, `[look.devices]` |
| each sky set | kept as data, which `KW.world.useSky()` puts in use for the chosen world | the preset's `sky`; no setting chooses it apart from the world |
| its bodies, swatches and items | read by the knight, which reads the same texts | the preset's `body` and `outfit`, the look's `build`, `skin`, `hair`, `tabard` and `plume`, `[look.items]` |

Not enumerable means the engine and the settings, which list the base world's scenes and cast by
their short names (the quiet scenes in turn, the first pet when none is named), see no more of them
than before; a long name reaches its part all the same. With nothing set the display is exactly as
it is without the pack, which `tests/web/orbit.test.js` checks frame by frame.

The engine plays what the settings resolve. The quiet scenes in turn and each condition's scene
come from `turns`, `scenes` and `homes` as before, long names among them. The foe of the banned
address's event is the one the input's `foe` names, the critter a blocked advert becomes the one
its `critter` names, the patron on a seat and the pet the ones `patron.id` and `pet.id` name; each
the base world's (the goblin, the fly, monarch A, the cat) when `KW.cast` does not hold the one
named. An event plays in a scene that hosts it, by the scene's `hosts`. A pet's spots are keyed by
the long names of its pack's scenes, so another world's pet rests and catches in its own world's
scenes and gives its flies to the watcher in a scene where it has no spot, as the cat does in the
cellar. `main.js` puts the chosen words and overlay in use with `useWords()` and `useOverlay()`
whenever the settings change them, and sets the overlay's properties on the display again; a set
not loaded, or `'medieval'`, gives the base world's.

The watcher's body may be another pack's: `KW.pack.resolve` takes a build from any loaded pack
(format 1.1 lets any pack carry builds), with that build's own head item, and items and swatches
from any loaded pack as before. A throw in the head's list is put down to the pack that gave the
build.

`KW.world.others` holds what `start()` found: `packs`, each `{ id, version, signed }`; `parts`, each
part by its long name, `'pack'`, or `'code'` once it has failed or given way; and `faults`, each `{
part, reason }`, with `step: 'draw'` for one that threw. A part that fails to compile is left out,
with a line, `knightwatcher: the scene test.orbit/deck is not drawn, and the base world's is used:
it could not be compiled: <reason>` (`console.warn`), so the settings find it not loaded and give the
base world's part, listed in their `faults`. A part that throws while drawing is caught for that
frame as a part of kw.medieval is ([When a part throws](./world-loading.md#when-a-part-throws)) and taken out from
the next, with the line `knightwatcher: the scene test.orbit/deck is not drawn, and the base world's
is used: it threw while drawing: <message>`; on the call that throws, a value the engine uses (a
foe's pose) is the base world's member's. It is remembered by its pack's id and version, so a
restart with the same version keeps it out. The status page lists each under Fallbacks, "test.orbit/deck:
not drawn, so the base world's is used. ...", and its Parts entry names the other pack where a part
in use comes from it.

## When parts of different worlds meet

The settings may mix parts of different worlds, and every part a world gives fits every other
world's by the standard sizes the checks hold it to. What the page does when they meet:

| Meeting | What happens |
|---|---|
| a body from one pack, items from another | drawn together: every item fits every build's ranges |
| devices in another world's scene | they stand in its places; a kind the chosen prop set lacks takes the base world's drawing |
| a patron on another world's seat | it sits on any seat, the medieval court's throne among them, in another pack's colours where it binds the user's sets |
| a pet in another world's scenes | it rests and catches in its own world's scenes, and gives its flies to the watcher where it has no spot |
| a foe in another world's scene | it plays in any scene that hosts it and gives it room, over the scene's wall or out of its ground |
| gear at rest in a place it does not fit | not drawn there ([scenes.md](./scenes.md#how-a-scene-compiles)) |
| a condition given a scene from another world | it plays there, when that scene lists the condition in `can`, by `[scenes]` or by a world's preset |
| a condition with no scene in the chosen world | it plays in the base world's own scene for it, which always exists |
| a part named but not loaded | the base world's part |
| a scene under another world's sky | the chosen world's sky set, drawn where the scene's own `sky`, `light` and `ground` say |
| words without a template for a part | the collector's own line, but for rain on the way and the readings, which the page words itself in every world |

So two styles may share a screen: a condition with no scene in the chosen world, or given a scene
from another world, plays in that other world's scene, and the status page says so, its Parts entry
naming the world each part comes from and its Fallbacks entry each part shown in place of another
([display.md](./display.md#the-settings-screen)). A world chosen whole never needs this, since its
preset is complete.

## The medieval world's pack

`web/packs/medieval.pack.json` is the medieval world's pack: id `kw.medieval`, format `[1, 11]`,
version 0.19.0, under CC BY-SA 4.0 ([legal/ART-LICENCE.md](../legal/ART-LICENCE.md)) as the base pack is. Its carrier, `web/packs/medieval.pack.js`, is written by
`tools/pack-carrier.js` like the base pack's ([library.md](./library.md#carriers)), and `index.html`
loads it after the base pack's. It holds:

- the scene `battlement`, the battlement of `web/js/scenes/battlement.js` written as data. Its first
  still layer holds, in the code's order, the `sky` mark, the two ridges of hills and the far keep
  with its crenels; its second (`"when": ["!day"]`) the keep's lit windows, and its third (`["day"]`)
  the same windows dark; its fourth the parapet's bricks and coping, the merlons, the walkway and its
  flagstones, and the torch's bracket. Its fifth, while the great banner is owned
  (`"when": ["own:home.banner"]`), holds the banner's pole on the merlon left of the knight, its foot
  and its gold finial. Its sixth, drawn while the WAN is down
  (`"when": ["cond:wan_down"]`), holds the cut rope of the bell, its frayed end and the length of
  rope on the walkway. Its first moving layer (`["!day"]`) holds the torch's light and its flame;
  its second (`["own:home.banner"]`) the banner's blue and gold cloth, three drawings of it shown in
  turn every 450 ms on a keyframe clock; its third the mark where the devices are drawn; its fourth,
  while the WAN is down, the three sparks at the rope's end, which blink on a keyframe clock. Its `sky` gives the night's four
  bands, the stars, the stars that blink and the moon's place; its `light` the torch, the parapet
  and the merlons as casters; its `ground` the splashes' band, the merlons' and the walkway's ledges,
  four puddles and the torch's smoke. Its `stages` (format 1.9) are the siege troll at the keep's
  gate during an attack, with the gate a creature of its own behind the same parapet and the
  television put away, and the crow at the bell's cut rope while the WAN is down, by day and by
  night. Its places, spot, rounds (the stops of
  the patrol), `tv` and `can` are the code scene's. It is quiet, hosts the flies, the crate, the feast and the foe, gives the foe
  the code scene's zone, left of the knight, and a wall, the merlons and the parapet between them,
  which the goblin climbs over, and gives the crate the stretch `[150, 384]`;
- the scene `camp`, the camp of `web/js/scenes/camp.js` written as data. Its first still layer holds,
  in the code's order, the `sky` mark, the two rows of pines, the four broad trees, the ground
  and the worn patch round the fire, the tufts of grass, the tent with its pole and guy ropes, the
  stone the pie warms on, the eight stones of the fire ring, the two crossed logs and the bough of
  the right-hand tree over the fire, where the cat rests. Its second, while the striped pavilion is
  owned (`["own:home.pavilion"]`), lays the pavilion over the tent, inside its outline: cream with
  upright blue stripes, a plain middle panel, a gold edge and a gold ball where the pole meets the
  ridge. Its first moving layer holds the fire's
  light, the three flames, the embers and the mark where the devices are drawn; its second
  (`["!day", "!dawn", "fair"]`) the fireflies. Its `light` is the fire, with the tent and the trees
  as casters, and its `ground` gives ledges for the snow on the ground, on a bough and on the tent's
  two slopes, two puddles, the two canopies that sway in the wind and the fire's smoke. Its places, spot, rounds, `tv` and `can` are the code
  scene's. It is quiet, hosts the flies, the crate, the feast and the foe, gives the foe the code scene's zone,
  left of the knight, with no wall, so the goblin digs out of the ground, and gives the crate the
  stretch `[298, 436]`;
- the scene `yard`, the training yard of `web/js/scenes/yard.js` written as data. Its first still layer
  holds the `sky` mark alone, so that the two home upgrades of the yard rise between the sky and the
  wall. Its second, while the palisade is owned and the stone wall is not
  (`["own:home.palisade", "!own:home.stonewall"]`), holds the palisade: a tile of the stamp `stake`
  three times a repeat, a stake every 28 pixels across the widest screen with the tips at three
  heights, and two rails. Its third (`["own:home.stonewall"]`) holds the stone wall, its merlons and
  its round turret from x 590 to 690, and its fourth and fifth the turret's window, lit
  (`["own:home.stonewall", "!day"]`) and dark by day (`["own:home.stonewall", "day"]`). Its sixth
  holds, in the code's order, the merlons of the curtain wall as a tile, the
  wall's bricks and coping, the two arrow slits, the door under its stone arch (the arch's rows
  clipped where the door begins), the sconce, the beaten earth, its pebbles (the effect `pebbles`)
  and tufts, the shadow under the dummy, the rack of spare arms, the tall barrel the pie stands on
  (the stamp `barrel.tall`), the three bales of hay and the dummy's post. Its first moving layer
  (`["!day"]`) holds the sconce's light and flame, and its second the mark where the devices are
  drawn and the practice dummy. Its `light` is the sconce, with the barrel, the hay, the dummy and
  the rack as casters, and its `ground` gives ledges for the snow on the merlons, the hay, the rack
  and the ground, three puddles and the sconce's smoke. The dummy is drawn as the lean of its pole, then its arms,
  sack, head and shield in the group `dummy`, and last the straw it sheds. Its places, spot, rounds
  (the first of them `train`), `tv` and `can` are the code scene's. It is quiet and hosts the flies, the
  crate and the feast, but no foe, gives the crate the stretch `[298, 436]`, and its `target` is `{ "group": "dummy", "hitAt": 420, "every":
  5600 }`, which gives it the training act;
- the scene `cellar`, the cellar of `web/js/scenes/cellar.js` written as data. Its one still layer
  holds, in the code's order, the wall's bricks, the row of arches, the two shelves with what stands
  on them, their boards and their brackets, the piers, the cobwebs, the sconce, the flagstones and
  their seams, the two crate stacks and the barrel. Its one moving layer holds the sconce's light,
  the flame and the mark where the devices are drawn. Its one stage, `disk_full`, is the rats, one
  for each fifth the disk has come, at the shelves, the crates and along the front of the floor, with
  a part for the cat. Its places, spot, rounds, `tv` (on a crate,
  never watched) and `can` are the code scene's, and it keeps the weapon away (`"weapon": "away"`)
  and the helmet on. Its `light`, `indoor`, is the sconce;
- the scene `smithy`, the smithy of `web/js/scenes/smithy.js` written as data. Its first still layer
  holds, in the code's order, the wall's bricks and its beam, the tool board with the hammer, the
  tongs and the two horseshoes (the effect `horseshoe`), the quench barrel and the glint on its
  water, the workbench the pie stands on, the forge's hood and chimney (the effect `hood`), its bricks, the hearth
  (a tile of one repeat, below), the mouth of the fire, the floor of slabs and the ash, the anvil,
  and last the gear at rest: the shield on the wall and the weapon across the anvil, each through a
  `rest` mark. Its second, while the copper hood is owned (`["own:home.hood"]`), lays the copper hood
  over the forge's dark skirt and lip, with a shine and eleven rivets. Its first moving layer, unless
  the CPU runs hot (`"when": ["!cond:cpu_hot"]`), holds
  the calm fire: its light, the coals, the three flames and the sparks over them; its second, while
  the CPU runs hot, the flared fire: a wider light and a warmer one over the coals, both pulsing on
  a `wave` of `div` 100, which keeps time with the bellows, the coals, the flames half as large
  again, the sparks and two `drift` effects of embers up the chimney. Its third holds the bellows,
  its parts that never move and then its moving parts, each point that moves its open point plus
  `pump` times its travel (`{ "c": 409, "pump": 30 }` for the crossbar), the hot tip of the blade
  (a `rest` mark for the weapon at the anvil's rest) and the mark where the devices are drawn; its
  fourth, while the hammer strikes (`"when": ["strike"]`), the burst of sparks where the hammer's
  face meets the blade, `{ "k": "fx", "fx": "burst", "p": [{ "spot": 1, "c": 148 }, 412] }`. Its
  places (`g3` before the bellows), spot, rounds, `tv` and `can` (`device_down`, `cpu_hot`,
  `memory_tight`, `updating` and `streaming`) are the code
  scene's, and so are its rests, `anvil`, `{ "from": "spot", "x": 50, "y": 425, "a": "flat" }`,
  and `wall`, `{ "kind": "hang", "x": 145, "y": 312, "w": 100, "h": 132 }`. It takes the helmet
  off, keeps the weapon away (the hammer's act lays it on the anvil), is quiet and hosts nothing.
  Its `light`, `indoor`, is the forge's fire.
  Its `anvil` is `{ "rest": "anvil" }`, which gives it the anvil's act, its `bellows` `{ "stand":
  612, "handle": [682, 414], "travel": 30, "div": 100 }` and its `quench` `{ "water": [172, 452],
  "stand": [650, 228] }` (format 1.3). Its rounds are a look round at the spot and one loop of the
  quench at the forge, `{ "x": 130, "act": "quench", "dur": 15 }` (format 1.4);
- the scene `house`, the knight's house of `web/js/scenes/house.js` written as data. Its first still
  layer holds, in the code's order, the roof's underside and its rafters (the effect `rafters`), the
  plank wall (the effect `planks`) and its posts as a tile, the beam, the `sky` mark in the window's
  glass and the window, the weapon on its pegs and the shield beside them (`rest` marks), the
  hearth of stone with its logs, mantel, jug and cup, the floor of boards with its seams as tiles,
  the rug, the bed, the stool and the table. Its second still layer, while the four-poster bed is
  owned (`"when": ["own:home.fourposter"]`), is painted over the plain bed: posts up to a red canopy
  from x 8 to 416 under the beam, a red curtain tied back at the head and at the foot, so that the
  window and its sill stay open between them, and a gold edge. Its third, while the television is on
  (`["tv"]`), holds the television on the table; its fourth (`"!tv"`) the candlestick. Its
  moving layers hold, in order: the hearth's fire; while the television is on, its picture in the
  colour a palette track gives and, in a layer of its own, the figure crossing it on a `dx` track
  and the scan lines; while it is off, and not by day (`["!tv", "!day"]`), the candle's light and
  flame (the effect `candle`); the mark
  where the devices are drawn; in bed, the `sleeper` mark and the blanket, which breathes by two
  copies of its shapes shown in turn; out of bed, the blanket made up; and while the helmet is off,
  the helmet on the stool (a `rest` mark). Its over layer, at night with the television on
  (`"when": ["cond:night", "tv"]`), lays the set's light over the dark room: six faint `flicker`
  glows in the picture's blues, four round the set and two on the bed. Its places, spot, rounds, `tv` (`none`: its own set) and `can` are
  the code scene's,
  and so are its rests: `stool`, `{ "kind": "surface", "x": 484, "y": 476, "w": 76, "h": 80 }`,
  `pegs`, `{ "x": 618, "y": 228, "a": "flat", "stamp": "peg" }`, and `wall`, `{ "kind": "hang", "x":
  844, "y": 164, "w": 100, "h": 140 }`. It takes the helmet off, keeps the weapon away, is quiet and
  hosts the feast. Its `bed` is `{ "head": [-15, 262], "blanket": "blanket", "zeds": [150, 270] }`
  and its `screen` `{ "group": "tv" }`. Its `sky` is the window's four panes, the weather in them
  at a third of its size (`"scale": 0.32`), and its `light`, `indoor`, the hearth's fire, the
  candle and the window, with the bed, the stool and the table as casters. Its one stage,
  `container_unhealthy`, is the ghost, solid by day and lit from within by night. It gives the six
  trophy places and the lectern beside its tally, below;
- the scene `court`, the royal court of `web/js/scenes/court.js` written as data. Its one still
  layer holds, in the code's order, the wall's bricks, the pillars every 480 with their ledges and
  sconces (a tile), the two banners, the floor and its squares (three tiles, one for each row), the
  carpet, the dais's three steps (a tile of one repeat, below), the throne, the `patron` mark where the
  monarch is painted, and the tall side table the pie stands on. Its one moving layer holds the torches' lights and flames (a
  tile, the light the effect `flicker`), the mark where the devices are drawn, the `patron` mark
  where the monarch's mouth is drawn and the `bubble` mark. Its places, spot, `tv` (never watched)
  and `can` (`ssh_session` alone) are the code scene's. It is not quiet and hosts nothing, and its
  `seat` is `{ "x": 770, "y": 490, "bubble": [622, 180], "turn": 3200, "mouth": 230 }`, which gives
  it the seat's act. Its one round, at its spot, is not compiled (a scene with a seat gives none).
  Its `light`, `indoor`, is the three sconces, with the throne as a caster;
- the scene `tavern`, the sixth quiet scene, which has no copy in code and is drawn from the pack
  alone. It is bought whole, by the upgrade `home.tavern`, and shows nowhere until then
  ([The tavern](#the-tavern));
- the prop set `props.medieval`, the devices of `props.js` written as data: the five kinds `pi`
  (the raspberry pie), `camera` (a barn owl), `machine` (a scrying crystal on its stool), `vm` (a
  potion flask beside the satchel) and `box` (an iron-bound chest on its mat), each up and gone,
  below ([The devices](./cast.md#the-devices-on-the-page)), and the television, on its table or its
  crate ([The television](./cast.md#the-television));
- the cast members `patron.a`, `patron.b` and `patron.c`, the three monarchs of `court.js` written
  as data: each seated on its anchors, its mouth shut and open, and the user's skin, hair and robe
  laid over it as the court lays them, below ([The cast](./cast.md#the-cast-on-the-page));
- the cast member `foe.goblin`, the goblin of `props.js` (the pot-thief, since 0.9.0) written as
  data: its measures and its six poses, built from ten parts they share, below;
- the cast member `critter.fly`, the fly of `props.js` written as data: its two frames and the dead
  fly that falls once it is swatted, below;
- the cast member `pet.cat`, the mouser cat of `cat.js`: its two coats, `calico` and `ginger`, each
  pose of each naming a stamp, its spot in each scene, and the measures of its pounce, below;
- the cast members `creature.rat`, `creature.ghost`, `creature.troll`, `creature.gate` and
  `creature.crow`, drawn for the stages as data alone, below ([The creatures](#the-creatures));
- twenty-two stamps for the cat, `cat.<coat>.<pose>`, each pose of each coat as pix shapes in runs,
  written by `tools/cat-stamps.js` from the code's drawing, below ([The cast](./cast.md#the-cast-on-the-page));
- four stamps, `sconce`, `barrel`, `barrel.tall` and `peg`: the props `sconceHD` and `barrelHD` of
  `props.js`, the barrel at the 84 by 72 the cellar draws it and at the 84 by 96 the yard does, and
  one of the house's pegs, counted from where the weapon's frame puts it;
- the stamp `stake`, the palisade's sharpened stake, its tip at its origin, which the yard's tile uses
  three times a repeat. A stamp's points are plain, where a polygon's in a tile would nest one term
  past the limit;
- ten stamps for the devices' lamps of their own, the dark and the lit drawing of each, all up:
  the pie's (`pie.up.*`), the filling in the gaps of the lattice; the owl's (`owl.up.*`), its eyes;
  the crystal's (`crystal.up.*`), its ball; the flask's (`flask.up.*`), its potion; and the
  chest's (`chest.up.*`), the jewel in its lock plate. Each dark drawing is a dimmer colour of the
  lamp's hue, still lit. No kind has a lamp while down, so there is no down stamp: the owl's dazed
  spirals and the chest's dark jewel are pix shapes of their gone still parts;
- the word set `words.medieval`: the quiet line's parts as `ALL QUIET`, `{n} up`, `backup {at}`
  and `{n} ads slain`, `{short} ads slain` or `{short} slain`, and the captions `BANISHED {addr} ·
  {jail}` or `BANISHED {addr}` for a ban, `DELIVERED · {title}` for an import and `BACKUP SAFE {at}`
  for a finished backup, with its name, `Medieval`, its watcher, `the knight`, and the settings
  screen's labels, below ([The words and the overlay](#the-words-and-the-overlay-on-the-page));
- the overlay `overlay.phosphor`: the colours `display.css` has always given the words at each level,
  their black outline, the scrim's black, the caption's background at 0.66 alpha, and the font
  `vt323`, below;
- one palette entry, `house.screen`, the television's first colour, which the house's palette track
  changes every 400 ms, and the palette set `decor`, whose `glass` (`#ffc95a`) and `flame`
  (`#ffd75e`) the lantern's and the candlestick's keyframes drive, and the palette set `bestiary`,
  the gradients the creatures, the trophies and the lectern share;
- eight decorations, the starter set, and the realm's ten, below ([The decorations](#the-decorations));
- thirteen trophies, one for each milestone, below ([The trophies](#the-trophies));
- the seven home upgrades of format 1.11, listed in `upgrades`: six drawn in a layer of their scene
  that waits on each, above, and the tavern, which opens a scene of its own, below
  ([The home upgrades](#the-home-upgrades));
- the preset `world.medieval`, the medieval world whole: the base pack's Classic build and its
  default outfit, the quiet scenes `battlement`, `camp`, `house`, `yard` and `smithy`, the scene of each
  condition that has one (none for `streaming`, format 1.4), `patron.a`, `foe.goblin`, `critter.fly` and `pet.cat`, `props.medieval`, `overlay.phosphor`,
  `words.medieval`, the camp as its picture, `sky.medieval` as its sky, and its `keep`: all eight
  decorations owned from the start and one placed in each quiet scene, below ([Worlds as presets](#presets-on-the-page),
  [The decorations](#the-decorations));
- the sky set `sky.medieval`: the four phases, the sun, the moon, the ten weather states, the
  three winds and the slow changes, value for value the code's copy in `sky.js`, which
  `tests/web/sky.test.js` holds equal ([A sky set](#a-sky-set)).

At the widest screen they assume, the checks find, with every layer counted whatever its `when`, so
that the five scenes with home upgrades are counted with every one of them drawn at once, the yard's
palisade and stone wall together:

| Scene | Still layers | One frame of the moving and over layers | The weather over it, at its worst |
|---|---|---|---|
| battlement | 348 shapes, 9 810 fills, and 1 080 of the weather's | 42 shapes, 1 050 fills, 1 glow | 13 330 fills, 1 glow; 64 blits; 3 149 821 pixel visits |
| camp | 70 shapes, 42 535 fills, and 1 081 of the weather's | 7 shapes, 718 fills, 8 glows | 13 164 fills, 1 glow; 195 blits; 3 314 822 pixel visits |
| yard | 895 shapes, 39 127 fills, and 1 115 of the weather's | 44 shapes, 2 086 fills, 1 glow | 11 926 fills, 1 glow; 64 blits; 2 176 740 pixel visits |
| cellar | 440 shapes, 76 769 fills | 3 shapes, 120 fills, 1 glow | 33 blits |
| smithy | 361 shapes, 15 757 fills | 54 shapes, 2 053 fills, 4 glows | 36 blits |
| house | 394 shapes, 75 065 fills | 52 shapes, 2 146 fills, 9 glows | 1 474 fills, 2 glows; 47 blits; 1 076 109 pixel visits |
| court | 413 shapes, 50 743 fills | 19 shapes, 904 fills, 8 glows | 40 blits |
| tavern | 341 shapes, 68 190 fills | 17 shapes, 722 fills, 2 glows | 1 323 fills, 2 glows; 40 blits; 1 141 080 pixel visits |

against limits of 200 000 fills for the still layers, the weather's among them, 16 000 fills, 24
glows and 256 blits for a frame, its own and the weather's together, and 4 000 000 pixel visits to
repaint the still layers. The blits are the weather's and one for each of the scene's own glows;
the cellar, the smithy and the court show no weather, and their blits are the shadow layer's. The
weather's figures are the worst the counts step allows for, every state at every wind and every
fade between two states, at 1 400 by 600. `sky.medieval` on its own costs up to 13 330 fills, 2
glows, 58 blits and 3 390 102 pixel visits over the reference scenes, against 13 900, 4, 192 and
4 000 000.

Drawn by the engine, the worst frame of each scene through every phase, weather state, wind and
fade, at 1 400 by 600, comes to:

| Scene | Fills | The worst frame |
|---|---|---|
| battlement | 11 679 | heavy rain fading into thunder |
| camp | 11 998 | heavy rain fading into thunder |
| yard | 12 103 | heavy rain fading into thunder |
| house | 1 922 | |
| cellar | 138 | |
| smithy | 1 278 | |
| court | 563 | |

with glows at 5 at the most and blits at 38. `tests/web/sky.test.js` measures them, and prints
them with `SKY_COSTS=1` ([tests.md](./tests.md#what-each-test-file-checks)).
The shapes are counted with each tile's repeats and each stamp's shapes written out. The camp's
glows are the fire's light and the seven fireflies, the smithy's the calm fire's light, the flared
fire's two and the sparks', counted together though the calm and the flared never show at once,
and the house's the fire's, the television's and the candle's, counted together though the last
two never show at once, and the six lights of the set over the dark room at night: a frame is costed with every layer drawn; the court's are its torches'
lights, one for each pillar the widest screen shows. The gear at rest, the hot tip, the steam, the
rings, the drips and the glint of the quench, the sleeper, the Zs, the patron and its speech bubble
are the engine's drawing, as the devices are, and count toward no scene's cost;
the stamp a weapon's rest names counts twice, once for each peg.

The devices cost, still and moving (the moving part with a lamp of the kind's own):

| Kind | Up | Gone |
|---|---|---|
| `pi` | 3 308 fills still, 411 moving | 633 still, no lamp |
| `camera` | 539 still, 32 moving | 664 still, no lamp |
| `machine` | 472 still, 430 moving | 746 still, no lamp |
| `vm` | 564 still, 92 moving | 527 still, no lamp |
| `box` | 314 still, 64 moving | 416 still, no lamp |

with the rests and the shadows in the still parts, and the television 590 still on its table and
121 for its picture, against limits of 4 000 fills for a still part and 600 for a moving part with its lamp. The engine's
own lamp, which no medieval kind uses now, would count toward none of them. The monarchs' still parts cost 5 731 fills (A), 5 582 (B) and
5 132 (C), against a limit of 16 000, and each mouth 1 fill shut and 16 open, against 400; the
court counts none of them. The whole file weighs 828 209 bytes unsigned, 0.79 of the 1 MiB a
pack may; the cat's stamps are 106 KB of it, the lamps' 15 KB and the starter set's decorations
26 KB, and the ten priced decorations and the tally add 36 KB. What format 1.9 adds is 212 KB, the
five creatures the most of it, and Midwinter's set of 1.10 adds 39 KB, 37 KB of it the drawings.
The ten occasions' sets add 78 KB, 71 KB of it the drawings, the six home upgrades of 1.11 add
18 KB ([The home upgrades](#the-home-upgrades)) and the tavern 24 KB ([The tavern](#the-tavern)). `tests/web/world.test.js` holds the file under nine
tenths of the limit.
The goblin's poses cost from 3 624 fills (`hit`) to 3 867
(`taunt1`), against a limit of 8 000 for each, its parts included. The fly costs 24 fills in each
frame and 1 for what falls, against a limit of 200 for each. The cat's poses cost from 621 fills
(calico, resting) to 1 263 (ginger, the pounce), against a limit of 8 000 for each, and its stamps
hold 132 902 of the pack's 156 000 pixels in pix shapes, against a limit of 160 000; the devices'
lamps hold 9 760 of them and the decorations 7 892.

### The decorations

The pack's eight decorations are the starter set, drawn in the base palette and the scenes' own
colours, outlined in `@base.k` and lit from the upper left. Only two small flames move.

| Id | Name | Fits | Box | Shapes | Cost | Moving part |
|---|---|---|---|---|---|---|
| `shield` | Round shield | hang | 40 by 44 | 1 | 356 | none |
| `banner` | Tower banner | hang | 44 by 76 | 26 | 448 | none |
| `horn` | Hunting horn | hang | 56 by 32 | 1 | 289 | none |
| `lantern` | Lantern | hang, surface, floor | 28 by 48 | 17 | 140 | 3 shapes, 67 fills: the flame in two shapes the keyframes take turns to show, and the glass, whose colour breathes, every 1.2 s |
| `candle` | Candlestick | surface, floor | 20 by 40 | 13 | 141 | 2 shapes, 33 fills: the flame in two shapes the keyframes take turns to show, its colour breathing, every 0.9 s |
| `cask` | Small cask | floor, surface | 32 by 40 | 18 | 229 | none |
| `herbs` | Drying herbs | hang | 36 by 48 | 1 | 649 | none |
| `hanging` | Wall hanging | hang | 56 by 76 | 45 | 615 | none |

The shield is quartered blue and gold with a steel rim and boss. The banner is a blue swallowtail
with a gold tower on a mound. The horn is ivory with gold bands on a leather strap. The lantern is
iron with a candle behind its glass, and the candlestick is brass. The cask is banded oak. The herbs
are seven sprigs and two lavender spikes tied to a hook. The wall hanging is red with a gold lozenge
lattice, a gold border and a fringe. Together they give every place of every scene something that
fits.

The ten priced decorations are the realm's first shop (format 1.7), drawn to the same rules. Each
fits at least two places of the seven scenes.

| Id | Name | Fits | Box | Shapes | Price | Moving part |
|---|---|---|---|---|---|---|
| `tankard` | Pewter tankard | surface, floor | 24 by 26 | 19 | 40 | none |
| `horseshoe` | Horseshoe | hang | 30 by 34 | 20 | 80 | none |
| `pennant` | Pennant | hang | 44 by 64 | 19 | 150 | none |
| `birdcage` | Songbird cage | hang | 36 by 64 | 30 | 300 | 8 shapes, 48 fills: the bird hops on its perch, every 3.6 s |
| `hourglass` | Hourglass | surface, floor | 26 by 44 | 26 | 600 | 6 shapes, 6 fills: the falling sand, every 0.6 s |
| `antlers` | Stag antlers | hang | 64 by 52 | 36 | 1 200 | none |
| `swords` | Crossed swords | hang | 60 by 72 | 26 | 2 500 | none |
| `candelabrum` | Candelabrum | surface, floor | 44 by 48 | 44 | 5 000 | 12 shapes, 57 fills: three flames taking turns, their colour breathing, every 0.9 s |
| `dragon` | Dragon's head | hang | 64 by 64 | 32 | 10 000 | 2 shapes, 6 fills: the eye's ember, `decor.eye`, breathing every 2.4 s |
| `crown` | Royal crown | hang | 56 by 64 | 51 | 20 000 | 6 shapes, 6 fills: two glints on its jewels, every 3 s |

The horseshoe, the pennant and the birdcage hang from a nail or a hook of their own. The antlers, the
swords and the dragon's head are fixed flat to the wall and show none, and the crown sits on a small
wooden shelf.

The word set's currency is `{ "one": "crown", "many": "crowns" }`. The prop set `props.medieval`
gives the tally: a slate in a wooden frame, hung by two cords from a nail, 12 shapes and 75 fills.
Each scene's hangs in the background, clear of the words over the scene at the largest headline, of
the decor places, the devices, the television and every weapon and shield at rest:

| Scene | The nail | Where |
|---|---|---|
| battlement | 640, 456 | the middle of the parapet under the merlon with the torch |
| camp | 874, 186 | the right-hand tree's trunk, above the cat's bough |
| yard | 340, 220 | the curtain wall above the torch, clear of its flame |
| cellar | 330, 274 | the wall between the two shelves |
| smithy | 312, 272 | the wall under the tool rail |
| house | 496, 172 | the beam, over the post left of the sword |
| court | 145, 295 | the wall between the left pillar and the left banner |

In the court the bare wall between the pillar and the banner is barely wider than the slate, which
fills it. An owl that hangs from the first bracket when a camera is gone covers the nail there and
part of the cords, and stops two pixels above the frame. The steam of the pie below rises over the
foot of the slate, and the question mark of a pie gone covers the edge of the frame under the rate.
In the house the question mark of a machine gone reaches the foot of the frame.
`tests/web/decor-places.test.js` holds each tally to its wall.

The scenes' decor places for what is bought or owned from the start, eleven in all:

| Scene | Place | Kind | x, y | w by h | Where |
|---|---|---|---|---|---|
| battlement | `decor1` | floor | 80, 464 | 64 by 48 | the embrasure at the left, between the merlons |
| camp | `decor1` | hang | 54, 330 | 64 by 80 | the left-hand tree |
| camp | `decor2` | hang | 872, 420 | 64 by 64 | the right-hand tree, under the cat's bough |
| yard | `decor1` | hang | 126, 200 | 64 by 80 | the merlon over the weapon rack |
| yard | `decor2` | hang | 726, 194 | 56 by 96 | the merlon over the dummy, above its swing |
| house | `decor1` | hang | 140, 194 | 48 by 48 | over the head of the bed |
| smithy | `decor1` | hang | 536, 168 | 64 by 80 | the bare wall right of the tool rail |
| cellar | `decor1` | hang | 700, 168 | 64 by 80 | the bare wall over the upper shelf, at the right |
| cellar | `decor2` | surface | 402, 260 | 48 by 56 | the gap between the jars on the upper shelf |
| court | `decor1` | hang | 227, 352 | 64 by 80 | under the left banner |
| court | `decor2` | hang | 75, 349 | 64 by 80 | the left pillar, under its torch |

Each hangs on a bare stretch of wall, trunk, merlon or pillar, or stands on an edge, with no furniture,
crate or opening behind any decoration that fits it. Nothing in the scene covers it but a passing
figure, weather, the question mark of a device gone at `g1` on the battlement and in the court or
at `g3` in the camp and the court, and at the camp's `decor2` the tip of a machine's crystal at `g3`, over 15 pixels of
the birdcage's foot.
`tests/web/decor-places.test.js` checks it pixel by pixel.

The preset's `keep` owns all eight and places one in each quiet scene: the lantern on the
battlement, the horn in the camp, the banner in the yard, the shield in the house and the herbs in
the smithy. The candlestick, the cask and the wall hanging start in the stores, and the cellar and
the court start bare, since they show only during an alert.

With its places' reserve ([The reserve](#the-reserve)), its lent places'
([What a scene of 1.10 keeps room for](#what-a-scene-of-110-keeps-room-for)), its tally's
([The tally's reserve](#the-tallys-reserve)), the lectern's and its stages' players
([What a scene of 1.9 keeps room for](#what-a-scene-of-19-keeps-room-for)) each scene comes to:

| Scene | Places | Still layers, the weather's and the reserves | One frame, the weather's and the reserves | Left in a frame |
|---|---|---|---|---|
| battlement | 1, and 2 lent, 1 still | 704 shapes, 30 022 fills | 77 shapes, 15 180 fills | 820 |
| camp | 2, and 2 lent, both still | 490 shapes, 70 748 fills | 39 shapes, 14 682 fills | 1 318 |
| yard | 2, and 1 lent, still | 1 251 shapes, 64 374 fills | 76 shapes, 14 812 fills | 1 188 |
| house | 1, 6 for trophies and 3 lent | 1 262 shapes, 147 197 fills | 117 shapes, 5 220 fills | 10 780 |
| smithy | 1, and 1 lent | 653 shapes, 31 889 fills | 86 shapes, 2 853 fills | 13 147 |
| cellar | 2, and 1 lent, still | 796 shapes, 100 901 fills | 40 shapes, 920 fills | 15 080 |
| court | 2, and 1 lent, still | 769 shapes, 74 875 fills | 51 shapes, 1 704 fills | 14 296 |

against the limits of 2 000 shapes and 200 000 fills for the still layers and 400 shapes and 16 000
fills for a frame, each with its home upgrades counted in. The battlement's frame is the closest,
with the great banner's cloth, the one upgrade that moves, at 820 fills left. The yard's comes next:
its lent place is still and keeps nothing there, so it has room for two more places that are not,
and with a third it would cost 16 012 fills. The house's still layers are the fullest, at 1 262 of
2 000 shapes and 147 197 of 200 000 fills, and the yard's next, at 1 251 shapes, most of them the
palisade's stakes, a tile counted across the widest screen.
`tests/web/world.test.js` holds these figures.

### Midwinter's set

Midwinter's seven decorations are lent (format 1.10): never sold, owned, stored or earned, and placed
by the season alone. They are drawn in the base palette and eight colours of the palette set `season`, three greens
(`leaf`, `dark`, `rib`), the berry red, the wax, the bark, the ember and the candle flame, outlined in
`@base.k` and lit from the upper left, and none uses a pix shape. Only the log's embers and the
candles' flames move.

| Id | Name | Fits | Box | Shapes | Cost | Moving part |
|---|---|---|---|---|---|---|
| `season.wreath` | Holly wreath | hang | 64 by 72 | 60 | 1 746 | none |
| `season.bough` | Holly bough | hang | 72 by 88 | 45 | 1 779 | none |
| `season.arch` | Holly arch | hang | 64 by 84 | 54 | 1 625 | none |
| `season.garland` | Holly garland | hang | 136 by 54 | 64 | 2 102 | none |
| `season.sprig` | Holly sprig | hang | 48 by 46 | 26 | 651 | none |
| `season.log` | Yule log | floor | 96 by 34 | 31 | 549 | 3 shapes, 27 fills: the embers, `season.ember`, breathing every 2.4 s |
| `season.candles` | Midwinter candles | surface, floor | 48 by 48 | 40 | 643 | 12 shapes, 84 fills: three flames taking turns, their colour breathing, every 1.1 s |

The dearest, the garland, is well under the 3 000 fills a lent decoration may cost. Each scene has a
lent place of its own, eleven in all and two more in the tavern ([The tavern](#the-tavern)), which
takes the season's items alone, so what is placed there always shows:

| Scene | Place | Kind | x, y | w by h | Still | Where | Midwinter |
|---|---|---|---|---|---|---|---|
| battlement | `season1` | hang | 160, 417 | 64 by 72 | yes | the second merlon and the parapet under it | wreath |
| battlement | `season2` | surface | 880, 464 | 48 by 48 | no | the coping of the embrasure at the right | candles |
| camp | `season1` | hang | 200, 386 | 64 by 84 | yes | the peak of the tent, over its door | arch |
| camp | `season2` | hang | 734, 408 | 48 by 46 | yes | the tip of the bough over the fire | sprig |
| yard | `season1` | hang | 238, 318 | 72 by 88 | yes | the curtain wall between the rack and the torch | bough |
| house | `season1` | floor | 899, 548 | 96 by 34 | no | the floor before the hearth, under its flames | log |
| house | `season2` | hang | 890, 322 | 136 by 54 | no | the edge of the mantel | garland |
| house | `season3` | surface | 336, 316 | 48 by 48 | no | the window sill | candles |
| smithy | `season1` | hang | 848, 168 | 64 by 72 | no | the chimney over the forge | wreath |
| cellar | `season1` | hang | 797, 168 | 64 by 72 | yes | the pillar at the right | wreath |
| court | `season1` | hang | 920, 190 | 72 by 88 | yes | the wall right of the throne | bough |
| tavern | `season1` | hang | 72, 214 | 64 by 84 | yes | the stone breast over the hearth | wreath |
| tavern | `season2` | surface | 252, 318 | 48 by 48 | no | the window sill | candles |

A place is still where its scene has the least room left in a frame (the battlement, the camp and the
yard) or shows only during an alert (the cellar and the court), and is left open where the scene has
room, for a flame in a later season; the battlement's `season2` is open for its candles. The preset's
`seasons` gives Midwinter's layout: each lent place's item, as in the table, and, while nothing of the
household's is there, the candles in the battlement's `decor1`, the wreath in the camp's `decor1` and
the yard's `decor1`, and the sprig in the yard's `decor2`, the house's `decor1` and the smithy's
`decor1`. It names no decoration place in the cellar or the court, so an alert scene gets its one
still item and no more. The wreath hangs in four scenes, and in the tavern too once it is open, where
the sprig hangs in `decor1`.

Each item hangs on, or stands on, the part of its scene named in the table, with nothing behind it
that shows but that wall, and the log's foot lies within the floor, under the hearth's flames, which
burn on it from their moving layer. Nothing the page draws covers an item but weather and these, each
with the most pixels it may take: the cat on its leap after a fly, over the battlement's wreath (820
of its 2 451 pixels), the house's log (all of it) and the smithy's wreath (900); the question mark of
a device gone at `g3` over the battlement's candles (1 020 of 1 263) and at `g2` over the camp's arch
(545 of 2 491); the camp's fireflies over the arch (2 500, a few pixels at a time); the hearth's
flames over the log (45 of 2 739); the embers up the smithy's chimney while the CPU runs hot (170);
and the knight's swat at its flies outdoors, whose cut and return cross an item for a quarter of a
second at most, over the battlement's wreath (2 750, all of it) and candles (1 450, all of them), the
camp's arch (1 000 of 2 491) and sprig (1 200, all of it) and the yard's bough (3 450, all of it).
`tests/web/decor-places.test.js` holds the lent places to their walls with the decoration places,
and `tests/web/season-places.test.js` holds each item clear of the knight on its patrol and at its
work, the goblin, the crate, the cat, the devices, the television, the gear at rest, the tally, the
lectern, the trophies, the decoration places and the words, with the knight drawn through every act
on the greatsword and the Classic build and at the stops of its patrol on every other weapon and build,
and its swat on every weapon and build from the stops, the television's place and every 100 pixels of
the patrol between, every 30 ms.

### The ten occasions' sets

Ten more seasons have a set, in the same eleven lent places: Valentine's Day, St Patrick's Day, the
spring blossom, Pride Month, the summer solstice, the autumn harvest, Halloween, Bonfire Night, the
household's own dates and the display's anniversary. The page lays one when `state.json` or the
address's `sn=` names it, such as `sn=halloween`. The collector puts each on by its dates
([collector.md](./collector.md#seasons)).

Their 26 items are lent, as Midwinter's are, and smaller, since each set shows for a shorter time. They use
the base palette, colours of their own and sixteen more entries of `season`, for the colours that
more than one item has or that are shaded in bands: `orange`, `yellow`, `green`, `violet`, `pink`,
`rose`, `straw`, `reed`, `pumpkin`, `apple`, `clay`, `cloth`, `redfold`, `goldfold`, `bluefold` and
`bat`. With Midwinter's eight the set has 24 of the 32 entries it may. None uses a pix shape, and only the
flames of the brazier, the cake and the pie move, each two pictures that take turns.

| Id | Name | Fits | Box | Shapes | Cost | Moving part |
|---|---|---|---|---|---|---|
| `season.heart` | Heart on a ribbon | hang | 48 by 46 | 16 | 248 | none |
| `season.roses` | Jug of roses | surface, floor | 48 by 48 | 26 | 467 | none |
| `season.shamrock` | Shamrock | hang | 48 by 46 | 19 | 472 | none |
| `season.greenbunting` | Green and gold bunting | hang | 64 by 40 | 14 | 410 | none |
| `season.blossombough` | Blossoming bough | hang | 64 by 72 | 37 | 578 | none |
| `season.blossomsprig` | Sprig of blossom | hang | 48 by 46 | 22 | 274 | none |
| `season.flowers` | Jug of flowers | surface, floor | 48 by 48 | 35 | 574 | none |
| `season.blossomgarland` | Blossom garland | hang | 136 by 54 | 43 | 787 | none |
| `season.pridebanner` | Rainbow banner | hang | 64 by 72 | 21 | 153 | none |
| `season.pridebunting` | Rainbow bunting | hang | 136 by 54 | 30 | 852 | none |
| `season.pridepennant` | Rainbow pennant | hang | 48 by 46 | 11 | 89 | none |
| `season.sun` | Straw sun | hang | 48 by 46 | 23 | 485 | none |
| `season.harvestwreath` | Harvest wreath | hang | 64 by 72 | 39 | 1 148 | none |
| `season.dolly` | Corn dolly | hang | 48 by 46 | 23 | 581 | none |
| `season.apples` | Basket of apples | surface, floor | 48 by 48 | 30 | 450 | none |
| `season.wheatgarland` | Wheat garland | hang | 136 by 54 | 33 | 1 227 | none |
| `season.ghost` | Cloth ghost | hang | 48 by 46 | 18 | 287 | none |
| `season.bats` | Paper bat | hang | 64 by 40 | 19 | 373 | none |
| `season.pumpkin` | Carved pumpkin | surface, floor | 48 by 48 | 16 | 297 | none |
| `season.widebats` | Long string of bats | hang | 136 by 54 | 43 | 914 | none |
| `season.wheel` | Catherine wheel | hang | 48 by 46 | 23 | 289 | none |
| `season.brazier` | Brazier | surface, floor | 48 by 48 | 23 | 312 | 10 shapes, 159 fills: the fire, every 0.7 s |
| `season.bunting` | Bunting | hang | 64 by 40 | 16 | 486 | none |
| `season.widebunting` | Wide bunting | hang | 136 by 54 | 30 | 1 183 | none |
| `season.cake` | Cake with candles | surface, floor | 48 by 48 | 23 | 210 | 6 shapes, 57 fills: three flames, every 1.1 s |
| `season.pie` | Raspberry pie | surface, floor | 48 by 48 | 21 | 168 | 2 shapes, 21 fills: the flame, every 1.1 s |

The dearest, the wheat garland, costs 1 227 of the 3 000 fills a lent decoration may. The pack has 33 of
the 48 lent decorations it may, and 31 of the 64 of the rest.

| Place | `valentine` | `stpatrick` | `blossom` | `pride` | `solstice` | `harvest` | `halloween` | `bonfire` | `household` | `anniversary` |
|---|---|---|---|---|---|---|---|---|---|---|
| battlement `decor1` | roses | - | flowers | - | flowers | apples | pumpkin | brazier | cake | pie |
| battlement `season1` | heart | greenbunting | blossombough | pridebanner | sun | harvestwreath | bats | wheel | bunting | bunting |
| battlement `season2` | roses | - | flowers | - | flowers | apples | pumpkin | brazier | cake | pie |
| camp `decor1` | heart | shamrock | blossombough | pridebanner | sun | harvestwreath | bats | wheel | bunting | bunting |
| camp `season1` | heart | shamrock | blossombough | pridebanner | sun | harvestwreath | ghost | - | bunting | bunting |
| camp `season2` | heart | shamrock | blossomsprig | pridepennant | sun | dolly | ghost | wheel | - | - |
| yard `decor1` | - | - | blossombough | pridebanner | - | harvestwreath | - | - | - | - |
| yard `decor2` | - | - | - | pridepennant | - | - | - | - | - | - |
| yard `season1` | heart | greenbunting | blossombough | pridebanner | sun | harvestwreath | ghost | wheel | bunting | bunting |
| cellar `season1` | heart | shamrock | blossomsprig | pridepennant | sun | harvestwreath | ghost | wheel | bunting | bunting |
| smithy `decor1` | heart | shamrock | blossombough | pridepennant | sun | harvestwreath | ghost | wheel | bunting | bunting |
| smithy `season1` | heart | greenbunting | blossombough | pridebanner | sun | harvestwreath | bats | wheel | bunting | bunting |
| house `decor1` | heart | shamrock | blossomsprig | pridepennant | sun | dolly | ghost | wheel | - | - |
| house `season1` | - | - | - | - | - | - | - | - | - | - |
| house `season2` | heart | greenbunting | blossomgarland | pridebunting | sun | wheatgarland | widebats | wheel | widebunting | widebunting |
| house `season3` | roses | - | flowers | - | flowers | apples | pumpkin | - | cake | pie |
| court `season1` | heart | shamrock | blossombough | pridebanner | sun | harvestwreath | ghost | wheel | bunting | bunting |
| tavern `decor1` | heart | greenbunting | blossomsprig | pridepennant | sun | dolly | ghost | - | - | - |
| tavern `season1` | heart | shamrock | blossombough | pridebanner | sun | harvestwreath | bats | wheel | bunting | bunting |
| tavern `season2` | roses | - | flowers | - | flowers | apples | pumpkin | brazier | cake | pie |

The `decor` places are filled while nothing of the household's is there. Those left out of the table
take nothing from these sets, and neither do the decoration places of the cellar and the court, as in
Midwinter. Where a lent place is empty (-), it is on purpose:

- the house's `season1` in all ten: the hearth's flames burn in front of whatever lies there, so anything
  but a log looks as if it were on fire;
- the battlement's `season2`, the house's `season3` and the tavern's `season2` on St Patrick's Day
  and in Pride Month, whose sets have nothing that stands;
- the camp's `season1` on Bonfire Night, since a burning wheel does not hang on the tent's canvas, and
  the house's `season3`, since the brazier stands outdoors alone;
- the camp's `season2` on the household's dates and the anniversary, whose bunting is wider than the
  place.

Nothing passes in front of an item in a lent place but what passes in front of Midwinter's there, and over
no more pixels than the most named for it above. The knight's swat's figures were set from every
season's items, from all its frames together: the Pride banner on the battlement comes nearest, 2 728
of its 2 813 pixels, and the yard's bough 3 419 of its 3 420. Behind the bunting on the cellar's
pillar a thread of the cobweb shows at one end.
`tests/web/season-places.test.js` holds every item in every lent place a season lays it in as it holds
Midwinter's, names the places each set leaves empty, and holds each item to 830 pixels painted and 38
the long way, just under the smallest, the Catherine wheel at 838 and the cloth ghost at 39. Midwinter's
largest item in each scene keeps its own floor, 1 800 pixels and 64. `tests/web/decor-places.test.js`
holds a lent item to the places a layout names for it, and every other decoration to each place it fits.

### The home upgrades

Version 0.18.0 sells six home upgrades in its `upgrades` (format 1.11, [packs.md](./packs.md#upgrades-in-format-111)),
one for each quiet scene and two for the yard, each drawn in layers of its scene that wait on it
(`own:<upgrade>`) and described with its scene above. Version 0.19.0 adds a seventh, the tavern,
which opens a scene of its own ([The tavern](#the-tavern), below).

| Upgrade | Name | Scene | Price | `view` | Where it shows, on the grid |
|---|---|---|---|---|---|
| `home.banner` | Great banner | battlement | 200 | `[184, 158, 150, 100]` | x 197 to 303, y 169 to 412: the pole on the merlon at x 296, the flag from x 197, y 184 to 244 |
| `home.pavilion` | Striped pavilion | camp | 400 | `[40, 340, 300, 200]` | x 70 to 330, y 369 to 530, inside the plain tent's outline |
| `home.palisade` | Palisade | yard | 800 | `[300, 100, 270, 180]` | the whole width, y 124 to 220, behind the merlons |
| `home.hood` | Copper hood | smithy | 1 500 | `[672, 168, 288, 192]` | x 712 to 959, y 240 to 295, under the chimney's season place |
| `home.fourposter` | Four-poster bed | house | 3 000 | `[0, 150, 450, 300]` | x 4 to 417, y 168 to 530, the canopy ending at 191, above the window's frame |
| `home.stonewall` | Stone wall | yard | 4 000 | `[450, 50, 330, 220]` | the whole width, y 64 to 220, its turret from x 590 to 690 |
| `home.tavern` | Tavern | tavern | 12 000 | `[0, 0, 900, 600]` | the whole scene, which it opens (`"opens": true`) |

The stone wall is `after` the palisade, which must be owned first, and its layers take the palisade's
place: the palisade waits on `["own:home.palisade", "!own:home.stonewall"]`. Only the banner moves:
its cloth is three drawings shown in turn. An upgrade changes drawing alone, so every place, rest,
mark and act of its scene is the same whatever is owned, and with nothing owned each scene draws
the calls it drew at 0.17.0, which `tests/web/scenes.test.js` holds to the stored records. The yard's
one still layer is split after its `sky` mark for the palisade and the wall to rise between the two,
which changes no call.

What each adds, alone, against the caps of the plan it was drawn to (the counts are the checker's,
the bytes as the pack writes them):

| Upgrade | Still shapes and fills | One frame | Bytes |
|---|---|---|---|
| Great banner | 6 shapes, 69 fills | 36 shapes, 879 fills | 5 494 |
| Striped pavilion | 14, 1 325 | none | 1 635 |
| Palisade, with the stamp `stake` | 448, 23 980 | none | 1 267 |
| Copper hood | 22, 457 | none | 2 165 |
| Four-poster bed | 36, 3 902 | none | 3 840 |
| Stone wall | 150, 1 961 | none | 2 725 |

The section `upgrades` is 727 bytes and the yard's split 38, and with `"upgrades"` in `provides` the
pack grows by 17 903 bytes unsigned. The palisade's stake is a stamp because a polygon's point
inside a tile would nest its terms 13 deep, one past the limit, and a strip whose ends lean on the
tile's x is costed as if it lay across the whole screen.

What lies behind a place near an upgrade is held pixel by pixel: `tests/web/decor-places.test.js`
and `tests/web/season-places.test.js` name the pavilion's cream base, its door and its gold sides
among what `camp.season1` hangs on, as the tent's peak was, and the stakes, their lower rail and the
stone among what `yard.decor1`, `yard.decor2` and the yard's tally have behind them, where they show
in the merlons' gaps as the sky did. `tests/web/decor-places.test.js` holds the four-poster off the
house window's panes, frame and sill.

### The tavern

Version 0.19.0 adds the tavern, a sixth quiet scene that the household buys whole for 12 000 crowns
with the upgrade `home.tavern` (`"opens": true`, [packs.md](./packs.md#upgrades-in-format-111)). It
has no copy in code. Until it is owned and not put away it is in no rotation, no list of scenes and
no Decorate page, and acts no condition; once it is, the page adds it to the end of the rotation the
settings give ([page.md](./page.md#the-engines-input)), and the moment it is bought says `THE TAVERN
IS OPEN`. No preset lists it in `scenes.quiet`, `scenes.for` or its keep's `layout`, as format 1.11
requires of a scene that is bought; each of the eleven seasons has a line of layout for it, which lies
unused until it is open. Without the pack, or with a pack that cannot draw it, it is left out.

It is the brightest room the knight has: pale plaster between dark timbers at x 206, 430, 654 and
878, the house's beam and rafters over it and honey boards under it. From left to right on the 960 by
600 grid:

| Part | Where |
|---|---|
| the hearth | a breast of grey stone from x -40 to 150, out past the grid's left edge; the fire's mouth from 2 to 142 over a stone step at y 500; the stew pot on its chain over a fire that moves, drawn in the first moving layer so the fire's light does not wash it; the mantel at y 300 with a plate and a jug |
| the window | x 228 to 328, y 198 to 320, six panes of 34 by 29 with lead across them and the weather in them at a third of its size; the sill at y 318 |
| the bench | x 452 to 640, along the wall behind the patrol, empty |
| the rug | x 386 to 614 on the floor, woven: a dark green band and a gold line round a green field, nine gold lozenges with dark green hearts along it, and a cream fringe at each end |
| the lantern | on a chain from the beam at x 664 |
| the board | x 690 to 772, y 186 to 234, on two chains from the beam: a golden pie on green, with no word on it |
| the plates' shelf | x 652 to 946 at y 300, two plates on edge |
| the barrels | three, plain, on their sides behind the bar, x 694 to 842 |
| the bar | x 622 to 946, its top at y 424, with a wheel of cheese and two loaves at 682 to 760 |

Nobody drinks there, and there is no writing, gaming or religious sign anywhere in it. The spot is 104
(x 520), and the patrol stops at `sniff`, 112, and `look`, 88, the window. The television stands on
its table at x 330 and is watched from 88. The helmet rests on the bar at x 900, and the weapon is put
away on the back. It acts `device_down` and `streaming`, as every quiet scene must, and offers
`pi_silent` and `backup_overdue` on the Scenes page, which play there only when chosen. It hosts the
feast alone: no goblin, no crate, and the flies are the cat's. Its `light` is `indoor`: the hearth,
the lantern and the window, and the room keeps its light at night as the house does.

| Place | Kind | x, y | w by h | What |
|---|---|---|---|---|
| `pie` | surface | 806, 432 | 88 by 112 | the pie on the bar, between the marks of `g2` and `g3` |
| `h1`, `h2`, `h3` | surface | 905, 805, 703 at y 300 | 88 by 112 | the owls on their brackets over the plates' shelf, `h3` flipped |
| `g1`, `g2`, `g3` | floor | 216, 735, 883 at y 594 | 132 by 112 | along the front, clear of the hearth |
| `decor1` | hang | 596, 192 | 64 by 80 | the plaster left of the lantern and the board |
| `decor2` | hang | 362, 192 | 64 by 80 | the plaster right of the window, over the television |
| `decor3` | surface | 650, 424 | 48 by 56 | the left end of the bar |
| `season1` | hang, lent, still | 72, 214 | 64 by 84 | the stone breast over the hearth |
| `season2` | surface, lent | 252, 318 | 48 by 48 | the window sill |

The tally hangs from a nail in the timber right of the window, at 439, 196. The cat rests on the floor
before the hearth at 80, 530, facing the room, walks the floor at 530 and takes its fly at 392, 420
([cast.md](./cast.md#the-cast-on-the-page)). It starts bare, with no decoration of its own: thirteen
ordinary decorations fit each hang place and six fit `decor3`, and the knight's later purchases find
the free places there once it is open.

Its own drawing costs 341 shapes and 68 190 fills still, against the plan's 360 and 75 000, and 17
shapes and 722 fills a frame, against 45 and 2 000; the window's weather 1 323 fills a frame. With its
decoration and lent places and the tally it keeps 825 shapes and 103 322 fills still and 81 shapes and
3 645 fills a frame, of about 844 and 110 132, and 109 and 5 074. It adds no colours to the palettes.
As the pack writes it, the scene is 22 451 bytes, against 30 000, and its eleven lines of layout and
the cat's spot 1 209, against 1 700. The rug's weave is 3 067 bytes and 29 shapes of it; the rest is
the scene of the approved mock-up as drawn. `tests/web/world.test.js` holds its counts,
`tests/web/places.test.js` its places for devices, `tests/web/decor-places.test.js` and
`tests/web/season-places.test.js` what its decoration and lent places hang on and what passes before
them, and `tests/web/pet.test.js` the cat's catch there.

### The creatures

Five members of the cast have the role `creature`, and play only in the scenes' stages. They are
drawn from pack data alone, with no copy in code, in the goblin's 3 pixel outline and banded shading
with the light from the left. None is gory or frightening.

| Id | What it is | Sprite | Feet | Poses | Dearest pose | Where |
|---|---|---|---|---|---|---|
| `creature.rat` | a grey rat with pink ears and a long tail | 112 by 66 | 46, 60 | 6 | 857 fills | the cellar, `disk_full` |
| `creature.ghost` | a pink-cheeked ghost dragging a small crate on a chain | 150 by 118 | 60, 104 | 5 | 1 401 | the house, `container_unhealthy` |
| `creature.troll` | a troll with orange hair and a club, outside the gate | 200 by 256 | 92, 248 | 6 | 4 365 | the battlement, `attack` |
| `creature.gate` | an oak gate, as wide as the gap between two merlons | 120 by 132 | 60, 126 | 4 | 787 | the battlement, `attack` |
| `creature.crow` | a blue-grey crow, light enough to show against the night | 148 by 120 | 56, 72 | 8 | 2 145 | the battlement, `wan_down` |

against a limit of 8 000 fills for each pose. Each is painted once to a canvas of its own and drawn
from it, so in a frame a creature is one shape and one blit, and the ghost, which has a glow at night,
one glow and one blit more.

The stages:

- **The rats**, one for each fifth. The first runs in from the right along the near floor. The
  second climbs to the crate under the cat's shelf and the third to the crates at the left, the
  fourth runs in from the left to the gap beside the flask, and the fifth comes up among the jars on
  the upper shelf. Each nibbles or sniffs on a loop of its own, of 8 to 16 seconds. The cat lifts its
  head as the first comes, watches it once in sixteen seconds, and sits up when they leave. It never
  hunts them, since a disk may stay full for days.
- **The ghost** fades in over the stool, drifts, sighs and tugs at its crate, fades away and pops
  back, every 20 seconds. It has a faint glow by night, and by day none and 88 per cent of its ink.
- **The troll** comes up outside the gate, which rises with it in the gap at the left of the parapet.
  It strikes three times in three seconds, puffs, looks at the gate, and starts again every 8 seconds.
  When the attack is over it sulks and sinks, and the gate goes down after it. The television is put
  away meanwhile, since its place is in front of the gate; the badge goes on counting the streams.
- **The crow** flies in from the right and clings to the cut end of the bell's rope. By day it pecks,
  tugs and looks at the knight every 9 seconds; by night it does so once in 18 and sleeps most of the
  rest.

### The trophies

Thirteen decorations with a `milestone`, one for each in `collector/realm/bestiary.py`. Each is 32 by
40, hangs from a nail, has no moving part, and is earned and never bought.

| Id | Name | Shapes | Cost |
|---|---|---|---|
| `trophy.goblin.1` | Goblin's pot | 13 | 237 |
| `trophy.stream.1` | Player's mask | 18 | 458 |
| `trophy.rats.1` | Nibbled cheese | 16 | 167 |
| `trophy.watch.100` | Watcher's eye | 12 | 209 |
| `trophy.ghost.1` | Ghost's sheet | 17 | 252 |
| `trophy.calm.month` | Quiet sun | 25 | 234 |
| `trophy.goblin.100` | Golden goblin | 20 | 328 |
| `trophy.troll.1` | Troll's club | 17 | 326 |
| `trophy.crates.1000` | Gilded crate | 21 | 302 |
| `trophy.crow.1` | Crow's feather | 17 | 217 |
| `trophy.backups.500` | Sealed roll | 17 | 291 |
| `trophy.flies.1m` | Framed fly | 18 | 265 |
| `trophy.backups.year` | Laurel and key | 51 | 625 |

The house has the six places they hang in, round the weapon on its pegs, each 32 by 40: `trophy1` to
`trophy3` along the beam at x 699, 738 and 777, y 152, and `trophy4` to `trophy6` on the wall under the
weapon at x 706, 742 and 778, y 260. They are clear of every weapon and shield at rest, but for the
foot of a peg that reaches behind the cord of one trophy. The beam's three are
higher than any other hang place, from 152, so the line under the headline touches them at the
largest headline (`hs=l`) and clears them at the default.

### The lectern in the house

The lectern's foot is at 823, 598, between the rug and the cat's place by the hearth: a carved post
with an open book. Each creature met adds a page, with its picture on the open spread and a ribbon in
its colour. The stand with the fullest of the seven books costs 674 fills.

The pack is signed with `kw1` by a signing run, as the base pack is
([development.md](./development.md#signing-the-packs)): version 0.1.0, which held the cellar alone,
then version 0.2.0, version 0.3.0, which adds the devices, and version 0.4.0, which adds the cast.
Version 0.5.0, which adds the words and the overlay, is signed too. Version 0.6.0 takes the
raspberry off the pie and lights the pie through its lattice, with the last slice left in the dish
when the Pi is down, draws the other devices as medieval things, the owl, the cauldron, the flask
and the chest, and adds the preset `world.medieval`, and is signed too. Version 0.7.0, which adds
the mouser cat and the redesigned scenes and devices (the crystal in place of the cauldron, the
ground places along the front of the floor, the crate's stretches), is signed too. Version 0.7.1 changes only the licence line, to the art
licence, and is signed too. Version 0.8.0, of format `[1, 3]`, gives the smithy its three acts
(the bellows, the flared fire and the quench, and the hammer's sparks where its face meets the
blade) and makes it a quiet scene of the preset, and is signed too. Version 0.9.0 redraws the
goblin as the pot-thief and puts the pack's art under CC BY-SA 4.0; it is signed too. Version
0.10.0, of format `[1, 4]`, gives the quiet scenes the stops of the knight's patrol and every scene
a place for the television, raises the yard's and the court's pies, moves the smithy's `g3` before
the bellows and gives the ground devices their rests; it is signed too. Version 0.11.0, of format
`[1, 5]`, adds the sky set `sky.medieval`, gives every scene its sky, its light and its ground,
lights the torch, the sconce, the candle and the keep's windows but by day, shows the camp's
fireflies at dusk and at night in fair weather, and names `sky.medieval` in the preset; it was signed on 3 December.
Version 0.12.0, of format `[1, 6]`, adds the eight decorations of the starter set, every scene's
decor places, the palette set `decor` and the preset's `keep`; it was signed on 15 December.
Version 0.13.0, of format `[1, 7]`, adds the ten priced decorations, the palette entry `decor.eye`,
the currency, every scene's counting corner and the prop set's ledger and coffer; it was signed on
15 December. Version 0.14.0, of format `[1, 8]`, takes the corner and its drawings out, adds every
scene's tally and the prop set's drawing of it, moves the decor places to bare walls, takes the
nail's dot off the mounted decorations, sets the crown on its shelf and shortens the cellar's right
cobweb; it was signed on 16 December. Version 0.15.0, of format `[1, 9]`, adds the five creatures,
the stages of the battlement, the cellar and the house, the thirteen trophies with their six places,
the lectern and the palette set `bestiary`, and moves the house's tally from the wall over the side
table, where the trophies now hang, to the beam left of the weapon; it was signed on 16 December. Version 0.15.1 words a finished backup's
caption `BACKUP SAFE {at}`, which was `STORES SAFE {at}`; it was signed on 16 December. Version
0.16.0, of format `[1, 10]`, adds Midwinter's set: the palette set `season`, the seven lent
decorations, the eleven lent places, six of them still, and the preset's `seasons` with Midwinter's
layout; it was signed on 18 December. Version 0.17.0, of the same format, adds the ten occasions' sets:
26 lent decorations, sixteen colours of `season` and ten layouts; it was signed on 18 December.
Version 0.18.0, of format `[1, 11]`, adds the six home upgrades, their layers in the five quiet
scenes, the stamp `stake`, and the yard's still layer split after its sky; it was signed on 19
December. Version 0.19.0, of the same format, adds the tavern: the scene `tavern`, the upgrade
`home.tavern` that opens it, its line in each of the eleven seasons' layouts and the cat's spot
there; it was signed on 19 December. A
copy changed after signing is refused by a
deployed page until its next run: that page draws every scene, every device and the cast, the cat
included, from code, shows the collector's own captions and server line, and keeps `display.css`'s
colours, while a `dev` page reads it all from the pack once the signature is taken off
(`node tools/sign-pack.js --unsign`), since a `dev` page refuses a signature that fails as a
deployed page does and accepts only a pack with none.
