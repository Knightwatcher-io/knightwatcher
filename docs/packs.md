# Packs

A pack is one JSON file of shapes: the watcher's gear, its builds, colour choices and scene
decorations, and, from format 1.1, a world's scenes, cast, devices, words, overlay and presets.
The engine draws a pack's shapes with the primitives of `draw.js` (`Rh`, `Rv`, `ell`, `rrect`,
`poly`, `strip`, `pix`), so a pack can say only what a drawing call can say, and nothing in it runs.

This page is for anyone making a pack. It describes format 1.0 as the library implements it: the
file, the pack's fields, colours, builds, the rig the items hang on, the slots, items and
decorations; then the checks every pack passes and how a pack is signed, which hold for formats
1.1 to 1.11 too. The world sections that format 1.1 adds are in [worlds.md](./worlds.md), with the
scenes in [scenes.md](./scenes.md) and the cast and the devices in [cast.md](./cast.md). The fields
format 1.2 adds to a weapon are in [Weapons that fire](#weapons-that-fire), and what else 1.2 adds
in [Format 1.2](./worlds.md#format-12). Format 1.3 adds a scene's quench and bellows
([Format 1.3](./worlds.md#format-13)), and format 1.4 a scene's television, the round act quench,
a prop set's television, the taller ground class box and streaming in the quiet scene of the moment
([Format 1.4](./worlds.md#format-14)). Format 1.5 adds the sky sets, a preset's sky, a scene's
sky, light and ground, the sky mark and the predicates `dawn`, `dusk` and `fair`
([Format 1.5](./worlds.md#format-15)). Format 1.6 anchors a scene's decor places, holds a
decoration to its box with its moving shapes last so that the engine can draw it in a place, keeps
room in each scene's counts for its places, and adds a preset's `keep`
([Decorations in format 1.6](#decorations-in-format-16), [Format 1.6](./worlds.md#format-16)).
Format 1.7 adds the realm's part: a decoration's `price`, a word set's `currency`, a scene's
counting corner and a prop set's ledger and coffer
([The realm in format 1.7](#the-realm-in-format-17), [Format 1.7](./worlds.md#format-17)).
Format 1.8 takes the counting corner out and gives a scene and a prop set the tally
([The tally in format 1.8](#the-tally-in-format-18), [Format 1.8](./worlds.md#format-18)).
Format 1.9 adds the cast role `creature`, a scene's `stages`, trophies with their places, and the
lectern ([Trophies in format 1.9](#trophies-in-format-19), [Format 1.9](./worlds.md#format-19)).
Format 1.10 adds the seasons: a lent decoration, a lent decor place and its still mark, and a
preset's `seasons` ([Lent decorations in format 1.10](#lent-decorations-in-format-110),
[Format 1.10](./worlds.md#format-110)), and the medieval world's pack is of it. Format 1.11 adds the
upgrades: a pack's section of what is for sale to change a scene, and the predicate `own:<upgrade>`
a layer of the scene waits on ([Upgrades in format 1.11](#upgrades-in-format-111),
[Format 1.11](./worlds.md#format-111)).

`web/js/pack.js` is the library that reads packs. It checks a pack's text whole and either returns
the pack or refuses it with the step and the field at fault, turns a look into flat lists of
records, and draws a list by calling the primitives. It loads under Node for the tests in
`tests/web/pack.test.js`, like `state.js`. How the page uses it, the base pack the page ships with,
and what the page draws when a pack is refused, are in [library.md](./library.md).

The page draws the knight, the medieval world's watcher, from the base pack,
`web/packs/base.pack.json`, wherever it can use it, and otherwise from the code in `knight.js`,
which draws the same knight; the scenes' gear at rest follows it in the same way
([library.md](./library.md#on-the-page)). The settings screen chooses the look from the loaded packs
and shows which packs were refused ([display.md](./display.md#settings)). A decoration of
format 1.6 is drawn in a scene's decor place, from the medieval world's pack or any other world
pack of 1.6 ([Decorations in format 1.6](#decorations-in-format-16)). One of an older format is
checked and its cost counted, and only its keyframes are compiled, so it is never drawn.

## The file

A pack file is UTF-8 JSON holding an envelope:

```json
{
  "kwpack": 1,
  "pack": { "id": "kw.base", "...": "the pack" },
  "sig": { "alg": "ed25519", "kid": "kw1", "value": "<base64 of 64 bytes>" }
}
```

| Field | Rule |
|---|---|
| `kwpack` | `1` |
| `pack` | an object, the pack (below) |
| `sig` | an object: `alg` `"ed25519"`, `kid` the name of a public key (`^[a-z0-9][a-z0-9.-]{0,31}$`), `value` the signature in base64; see [Signing](#signing) |

`kwpack` and `pack` are required, `sig` is optional, and no other key is allowed. A page may accept a pack with no `sig` only when it asks for that (see
`allowUnsigned` under [The library](./library.md#the-library)).

## The pack

| Field | Type | Rule |
|---|---|---|
| `id` | string | `^[a-z][a-z0-9-]{1,31}(\.[a-z0-9-]{1,31}){0,3}$`, such as `kw.base` |
| `name` | string | 1 to 48 characters, one line |
| `version` | string | `major.minor.patch`, each 0 to 999, no leading zeros |
| `format` | `[1, minor]` | the minor no higher than the engine's, which is 11: `[1, 0]` to `[1, 11]`, the minor compared as a number, so 10 comes after 9 |
| `licence` | string | 1 to 200 characters, one line |
| `provides` | array | each of `builds`, `items`, `palettes`, `swatches`, `decorations` (and in 1.1 `scenes`, `cast`, `props`, `words`, `overlays`, `worlds`, `sounds`, `stamps`, in 1.5 `skies` and in 1.11 `upgrades`) at most once: exactly the sections that are present and not empty |
| `palettes` | object | the pack's own colour sets |
| `swatches` | object | choices for the user's colour sets |
| `builds` | object | body shapes; the base pack only in 1.0, any pack in 1.1 |
| `defaults` | object | the default look; the base pack only |
| `items` | object | the gear |
| `decorations` | object | things a scene may show in its places |
| `companions` | object | reserved: checked to be an object, signed, never read |
| `ext` | object | for experiments: checked to be an object, signed, never read |
| the 1.1 sections | object | format 1.1 only; see [Format 1.1](./worlds.md#format-11) |
| `upgrades` | object | format 1.11 only: what is for sale to change a scene; see [Upgrades in format 1.11](#upgrades-in-format-111) |

Any other key is refused, and so is a 1.1 section in a pack of format `[1, 0]`. A section may be absent or empty; an empty one is not listed in
`provides`. Characters are counted as Unicode code points, and "one line" means no control
characters and no line or paragraph separators.

The ids of builds, items, swatches, decorations and decoration groups are local to the pack and
match `^[a-z][a-z0-9.-]{0,47}$`. From outside the pack a thing is named `<pack id>/<local id>`.

**The base pack** is the pack whose id is `kw.base`. It must carry `builds` and `defaults`, and only
it may carry `defaults`. In format 1.0 only it may carry `builds` either; in 1.1 any pack may, as a
world's own bodies, though a look still takes its build from the base pack. Every look falls back on
it.

## Colours

| Form | Example | Meaning |
|---|---|---|
| hex | `"#3f74e0"` | an opaque colour, six lower-case hex digits |
| reference | `"@tabard.1"` | an entry of a palette set |
| translucent | `{"rgb": "#3c1e14", "a": 0.18}` | drawn as `rgba(60,30,20,0.18)`; `a` from 0.01 to 1 |

A **fill** is a colour or a band list, `[[fraction, colour], ...]`: 1 to 8 bands, fractions rising
from above 0, the last exactly 1. The bands run across the shape the way the primitive shades it:
across the width for `ell`, `rrect`, `poly` and `strip`, top to bottom for `rect`. A reference may
name a band list where a fill is expected, but inside a band list and in a `pix` key each colour
must be a single colour.

**Palette sets.** Five set names are reserved:

| Set | Filled by | Entries |
|---|---|---|
| `base` | the format, frozen | `k`, `w`, `s0` to `s4`, `r0` to `r3`, `f0` to `f2`, `b0` to `b3`, `g0` to `g3`, `n0` to `n3`, and the band lists `steel`, `steel2`, `steel3`, `gold`, `leather` |
| `skin` | the user's skin swatch | `face`, `sick`, `hot` (band lists), `cheek`, `puff` |
| `hair` | the user's hair swatch | `0`, `1`, `2`, `brow` |
| `tabard` | the user's tabard swatch | `0` to `3` |
| `plume` | the user's plume swatch | `0` to `3` |

`base` is a frozen copy of the palette `KW.draw.C` and the band lists of `draw.js` as they were when
format 1 was fixed. `pack.js` carries its own copy, and a test checks it against `draw.js`, so the
scenes may change their palette later without changing any pack.

`@skin.face` is the one colour the engine changes by state: the skin swatch's `face` ramp normally,
its `sick` ramp when the knight is ill and its `hot` ramp when overheated. The engine passes the
ramp to `draw()`.

**`palettes`** holds the pack's own sets: up to 16 sets of 1 to 32 entries, such as `{"lantern":
{"glass": "#fff3a0", "rim": [[0.3, "@base.n0"], [1, "@base.n2"]]}}`. A set name matches
`^[a-z][a-z0-9-]{0,31}$` and may not be a reserved name (in a pack of format 1.1 or later, `pick` and `lamp` are reserved too, see [Format 1.1](./worlds.md#format-11)); an entry name matches
`^[a-z0-9][a-z0-9-]{0,31}$`. An entry is a fill, and a reference in it may name only `@base`. A
pack's shapes read its own sets and the five reserved ones, never another pack's.

**`swatches`** offers choices for the four user sets: `{"tabard": {"blue": {"name": "Blue",
"entries": {"0": "#6f9eff", "1": "#3f74e0", "2": "#2f59b6", "3": "#213f86"}}}}`. A swatch gives
every entry of its set and nothing else, in literal colours (no references). The skin's `face`,
`sick` and `hot` are band lists. Up to 32 swatches per set, and a swatch's name is 1 to 48
characters.

## Builds and defaults

A build is eight measurements in grid pixels. Shapes lean on their differences from the present
knight, `dShoulder` being the build's `shoulder` minus 54 and so on, so for the present knight
every difference is 0.

| Measurement | Meaning | Present knight | Range |
|---|---|---|---|
| `shoulder` | half the span between the shoulder joints | 54 | 40 to 70 |
| `chest` | half the width of the torso at the chest | 46 | 32 to 64 |
| `waist` | half the width at the belt | 46 | 28 to 64 |
| `hip` | half the width at the hem | 46 | 32 to 64 |
| `stance` | half the distance between the middles of the legs | 24 | 16 to 34 |
| `leg` | height of the hip line above the ground | 74 | 60 to 100 |
| `height` | height of the shoulder line above the ground | 132 | 110 to 160 |
| `head` | half the width of the bare skull | 51 | 42 to 60 |

| Field of a build | Rule |
|---|---|
| `name` | 1 to 32 characters |
| `m` | all eight measurements, whole numbers within their ranges, and the torso, `height` less `leg`, from 46 to 74 |
| `head` | the id of an item of this pack whose slot is `head`: the bare skull the build wears |

Up to 4 builds. The torso rule holds a build to a plausible shape: `height` and `leg` each have a
range of their own, which alone would allow a shoulder line from 10 to 100 above the hip line, and
the tabard of a build with a long leg and a short height would leave one row between the neck and
the belt. The present knight's torso is 58. `TORSO` in `pack.js` holds the two ends, and the
`rules` step checks it.

**The head's size.** The range allows `head` from 42 to 60, but the base pack's one head item,
`head.plain`, has no term on `dHead`, while the open helm and the tied and curled hair do: a build
with a head other than 51 would draw the same skull under hair and a helmet grown or shrunk around
it, and the face, which the engine draws at one size, would crowd the ears on a smaller skull. So
every build of the base pack keeps 51. A build with another head needs `head.plain` to lean on
`dHead` first, or the range narrowed until a second head item exists.

`defaults` names what a new display shows and what a look falls back to:

```json
{ "build": "build.a",
  "items": { "legs": "legs.plate", "boots": "boots.leather", "torso": "torso.tabard", "hair": "hair.short",
             "plume": "plume.crest", "helmet": "helm.open", "pauldrons": "pauldrons.plate",
             "arms": "arms.plate", "gauntlets": "gauntlets.plate", "main": "main.greatsword" },
  "swatches": { "skin": "warm", "hair": "brown", "tabard": "blue", "plume": "red" } }
```

The ids are local to the base pack. `items` must name an item for every slot except `back`, `off`
and `head`, and may name one for `back` and `off`; the head comes from the build. Each item must
exist and be of the slot it is named for, and `swatches` must name an existing swatch for each of
the four sets.

## The rig

### Anchors

A shape hangs on an anchor, a point the engine works out each frame from the pose and the build.
Grid pixels, y growing downwards; left and right are the viewer's.

| Anchor | Where | On the present knight, from the root `(X, Y)` |
|---|---|---|
| `root` | between the feet, on the ground | `(X, Y)` |
| `footL`, `footR` | under each leg | `(X ∓ 24, Y)` |
| `hipL`, `hipR` | the top of each leg | `(X ∓ 24, Y - 74 + drop)` |
| `hem` | the bottom of the torso | `(X, Y - 64 + drop)` |
| `belt` | the belt line | `(X, Y - 102 + drop)` |
| `neck` | the top of the torso | `(X, Y - 162 + drop)` |
| `shoulderL`, `shoulderR` | the shoulder joints | `(X ∓ (54 + bloat), Y - 132 + drop)` |
| `head` | the middle of the eye line | `(X, Y - 206 + drop)`, moved by the head's shifts |
| `handL`, `handR` | the hands, wherever the pose puts them | from the pose |
| `main` | the weapon's frame: a point and an angle | from the pose |
| `off` | the left hand, which holds the shield; the same point as `handL` | from the pose |
| `plume` | the plume's mount on the worn helmet | the helmet's `mounts.plume` from `head` |
| `rest` | where a scene sets down gear | from the scene |

In a part drawn for one side, `foot`, `hip`, `shoulder` and `hand` mean that side's anchor.

### Named values

A shape may lean on these names. All are whole numbers when the engine sets them, and each has a
range that every check below works over.

| Name | Meaning | Range |
|---|---|---|
| `drop` | how far the upper body sinks (bob and crouch), in pixels | 0 to 40 |
| `bloat` | how far each side swells when memory is tight, in pixels | 0 to 60 |
| `stepL`, `stepR` | 1 while that foot is lifted in the walk, else 0 | 0 to 1 |
| `step` | in a part drawn for one side, that side's step | 0 to 1 |
| `sway` | the plume's sway | -4 to 4 |
| `dShoulder`, `dChest`, `dWaist`, `dHip`, `dStance`, `dLeg`, `dHeight`, `dHead` | the build's differences from the present knight | from the measurement ranges: `dShoulder` -14 to 16, `dChest` -14 to 18, `dWaist` -18 to 18, `dHip` -14 to 18, `dStance` -8 to 10, `dLeg` -14 to 26, `dHeight` -22 to 28, `dHead` -9 to 9 |

The engine clamps `drop` and `bloat` into their ranges when it fills the values array for a pack
(`fillArrays` in `knight.js`). The present knight stays inside them: its drop reaches 10 and its
bloat 30. `RANGE` in `pack.js` holds the table.

Where a name may be used:

| Where | Names allowed |
|---|---|
| the parts of an item, and hair's `helmeted` view | all of them; `step` only in a part with a `side` |
| rest views, and the plume mounts of a helmet and of its rest view | the build's differences only |
| decorations | none |

### Coordinates

A **scalar** is a number, or a term object `{"c": number, "<name>": coefficient, ...}` meaning `c`
plus each named value times its coefficient; `c` may be left out and means 0. Every number in a
scalar is a multiple of 1/8, and coefficients lie from -8 to 8. With whole-number values every sum
is then exact in floating point, so the order of adding cannot change a result.

The range of a scalar bounds its value as evaluated, not only `c`. The `rules` step works out each
scalar's least and greatest value over the ranges of the names it leans on, and refuses the pack
when either end leaves the scalar's range, naming the field and the end that breaks it. So no
negative size and no offset past 512 can reach a primitive, whatever the build and the frame.

| Scalar | Range, at both ends |
|---|---|
| offsets (the x and y of points, clips, pivots, mounts, `hold`) | -512 to 512 |
| lengths `w`, `h` | 0 to 512 |
| corner radius `r` of an `rrect` | 0 to 256 |
| radii `rx`, `ry` of an `ell` | 1 to 256 (`draw.js` divides by them) |
| strip half-widths `hw0`, `hw1` | 0 to 64 |

The offsets folded in later are checked folded. A shield's points and clips are checked with its
`hold` point taken off them. A plume and its helmet may come from different packs, so a plume is
checked on its helmet's mount (worn) and rest mount (at rest) when a look is resolved; see
[Looks](./library.md#looks). The base pack's default plume must fit its default helmet at every build.

A **point** is one of:

| Form | Example | Means | Allowed |
|---|---|---|---|
| pair | `[-46, {"c": 28, "drop": -1}]` | offsets from the shape's anchor | everywhere |
| anchored | `{"at": "hand", "x": 0, "y": 0}` | offsets from another anchor the slot allows | parts of items |
| framed | `{"frame": "main", "s": 31, "p": -19, "x": -3, "y": -3}` | `s` along the weapon and `p` across it, then `x` and `y` on screen if given | parts of `main` items |

`s` and `p` are plain numbers from -400 to 400, multiples of 1/8. Mount points, `hold`, group
pivots, rest views and decorations use pairs only, and `hold` and pivots take plain numbers.

The engine evaluates a point as the anchor plus the whole offset, in one addition. A framed point
is `gx + sx * s + px * p` across and `gy + sy * s + py * p` down, where `(gx, gy)` is the frame's
point, `sx = sin(a)`, `sy = -cos(a)`, `px = -sy` and `py = sx`, then plus `x` and `y`: the same
arithmetic as the greatsword's drawing in `props.js`.

## Slots and the drawing order

| Slot | Hangs on | Notes |
|---|---|---|
| `back` | any of `root`, the feet, hips, `hem`, `belt`, `neck`, the shoulders, `head`, the hands | behind everything |
| `legs` | `hipL`, `hipR`, or `hip` with a side | |
| `boots` | `footL`, `footR`, or `foot` with a side | |
| `torso` | `neck`, `belt`, `hem` | |
| `head` | `head` | the bare skull and ears; chosen by the build, never by a look |
| `hair` | `head` | may carry a `helmeted` view, drawn below a helmet |
| `plume` | `plume` | drawn only on a helmet that has a plume mount |
| `helmet` | `head` | includes the skin seen through its opening |
| `pauldrons` | `shoulderL`, `shoulderR`, or `shoulder` with a side | |
| `arms` | `shoulder`, `hand` | one part for each side |
| `gauntlets` | `hand` | one part for each side |
| `main` | `main` | the weapon |
| `off` | `off` | the shield; carried only with a one-handed weapon (see [Fallbacks](./library.md#when-packs-fail)) |
| `companion` | | reserved: an item of this slot is skipped unread |

The order of one frame, front to back reading down; the engine's own steps are in brackets.

1. `back`, `legs`, `boots`, `torso`, each in the order its parts are written
2. the head group. Helmet on: hair's `helmeted` view, the plume, the helmet. Helmet off: the
   build's head item, the hair.
3. [the face], [the drumstick, in the feast]
4. `pauldrons`
5. [the crate, when carrying]
6. the hands group, by grip mode (below)
7. [sweat, steam, the marks, the thought bubble, the progress bar, hearts, the speech bubble]

| Mode | Hands group |
|---|---|
| `none` | arm L, gauntlet L, arm R, gauntlet R |
| `hammer` | arm L, gauntlet L, arm R, [the hammer], gauntlet R |
| `tool2`, the smith's tool in both hands (the tongs, the bellows' handle) | arm L, arm R, [the tool], gauntlet L, gauntlet R |
| `twoR`, the two-handed blade leaning right | arm R, arm L, the weapon, gauntlet R, gauntlet L |
| `twoL`, leaning left | arm L, arm R, the weapon, gauntlet L, gauntlet R |
| `one`, one-handed | arm L, gauntlet L, the shield, arm R, the weapon, gauntlet R |
| `oneCrossed`, the sword hand left of the root | arm L, gauntlet L, arm R, the shield, the weapon, gauntlet R |

In the two-handed modes the arm on the lean side reaches the upper hand, so the engine puts the
upper hand on that side's hand anchor. Both arms go before the weapon, so neither is ever drawn
over the blade or the guard, and the gauntlets after it, closing on the grip; a two-handed
weapon's upper station must sit low enough that its gauntlet stays below the guard, as the base
pack's greatsword's 2 does. Once the blade turns past level the engine slides the upper hand up to
2 further down the grip, which a weapon's stations need not allow for. The one-handed orders hold the sword in the right hand and
the shield in the left. In `one` the shield's group goes first, so the sword arm and the sword lie
over the shield's edge where they meet and no arm crosses the shield's face. In `oneCrossed`,
while the sword hand is across the body, both arms go first, then the shield, then the weapon and
last the sword hand's gauntlet: the sword arm stays behind the shield, and the blade passes in
front of the shield, so a blow struck across the body is seen. The off gauntlet lies behind the
shield in every pose.

The order of one frame has changed three times since the first version of the format. The first change
put both arms before the weapon in `twoR` and `twoL`. The second: `oneCrossed` used to draw the
shield last, over the blade, and at the camp, where the goblin stands low on the shield's side, the
shield hid the blade at the bonk and in the swat to the left. The blade is now drawn over the
shield. The third moved the engine's `crates` step from first, behind everything, to after
`pauldrons` and before the hands group, in every mode: the knight now carries a crate against the
chest with the arms round its sides, where before the crates floated behind the head. A pack's own
lists keep their places relative to each other. The order is the engine's, given by `sequence()`
in `pack.js`, and no pack carries it, so the base pack and its signature are unchanged by these
changes. With a one-handed weapon and no shield the left
hand hangs at the side as in `none`, and the orders are the same with no shield in them.

The poses with each grip belong to the engine, not to the weapon: every one-handed weapon is held,
swung and raised the same way, whatever its length. [rig.md](./rig.md#anchors-values-and-poses) gives the
numbers.

## Items

| Field | Applies to | Rule |
|---|---|---|
| `slot` | all | one of the slots above |
| `name` | all | 1 to 48 characters |
| `parts` | all | 1 to 16 parts |
| `mounts` | `helmet` | `{"plume": pair}`, offsets from `head` |
| `views` | `hair` | `{"helmeted": [parts]}` |
| `rest` | `helmet`, `plume`, `off` | a rest view |
| `grip` | `main`, required | `{"kind": "two", "hands": [upper, lower]}` or `{"kind": "one", "hands": [s]}`, stations along the frame from -400 to 400 |
| `blade` | `main` | `{"from", "to", "half"}` in frame units, `from` below `to`, `half` from 0 to 400 |
| `hold` | `off`, required | a pair of numbers: the point of the shield that sits on the off hand |
| `face` | `off`, required | `[x, y, w, h]` from `hold`: the box no arm may be drawn over |

No other field is allowed on an item of a given slot, except that a `main` item in a pack of format
1.2 may carry the fields of [Weapons that fire](#weapons-that-fire). An item fits every build.

A **part** is `{"at": anchor, "side": "L" or "R", "shapes": [...]}` with 1 to 128 shapes. `side`
is required in `arms` and `gauntlets`, which must each have exactly one part for side L and one for
side R; elsewhere it sets what `foot`, `hip`, `shoulder`, `hand` and `step` mean.

A shield's shapes are written in its own coordinates and drawn with its `hold` point on the off
hand, upright: a shield never turns. Its `face` is not drawn; it records the box the poses keep
clear of arms, which the engine's test checks pixel by pixel against what the shield draws.

### Shapes

Every shape has `k`, its kind. In a part, a shape may also have `at`, an anchor that replaces the
part's for that shape alone.

| `k` | Fields | Drawn with |
|---|---|---|
| `rect` | `p` (top left), `w`, `h`, `fill` | `Rh` for a colour, `Rv` for bands |
| `ell` | `p` (centre), `rx`, `ry`, `fill`, optional `clip` | `ell` |
| `rrect` | `p` (top left), `w`, `h`, `r`, `fill`, optional `clip` | `rrect` |
| `poly` | `pts`, `fill`, `dir` | `poly` |
| `strip` | `p0`, `p1`, `hw0`, `hw1`, `fill` | `strip` |
| `pix` | `p` (top left), `rows`, `key` | `pix` |

- `clip` is `[top, bottom]`, each a scalar or `null`: y offsets from the shape's anchor. Only the
  rows between them are drawn.
- `poly` has 3 to 16 points, convex and in order. They must be all pairs or all framed points, and
  framed points of a polygon carry no `x` or `y`. Convexity is checked with every named value at 0,
  and framed points in the frame's own terms. No point may equal the one before it (the last and
  the first included), since a doubled point would hide a reflex angle, and no edge may double back
  along the one before. `dir` is `rows`, `cols` or `frame`; `frame` fills by columns when the weapon
  lies nearer horizontal than vertical, and is allowed only in a part of a `main` item: never in a
  rest view or a decoration.
- `pix` gives the shape row by row: 1 to 64 rows of equal length, each 1 to 64 characters from `!`
  to `~` (printable ASCII without the space), `.` for clear and any other character a key of
  `key`. `key` maps 1 to 24 single characters, each from `!` to `~` and not `.`, to single
  colours. A shape of a world section may give its rows in runs instead
  ([Format 1.1](./scenes.md#shapes-coordinates-and-terms)).

### The face

The engine draws the face (eyes, brows, cheeks, mouth, the thermometer) after the head group, at
fixed offsets from `head`, so no helmet can cover it. A helmet must also show skin there: it needs a
`rect`, `rrect` or `ell` filled with exactly `@skin.face`, placed by a pair, whose box holds the
face box, `x` from -28 to 28 and `y` from -20 to 20 around `head`. The box is `[x, x + w]` by
`[y, y + h]` (centre plus and minus the radii for an ellipse), cut by any clip. It must hold at both
ends of the range of every name the shape leans on.

The face is drawn in the look's colours. The lid of the half-closed eyes takes the band of the
skin ramp in use (`face`, or `sick` or `hot` when the knight is ill or overheated) that lies across
the middle of the face's width, the first band whose fraction is 0.5 or more; the cheeks take the
skin's `cheek`, the puffed cheeks its `puff`, and the brows the hair's `brow`. A skin swatch's
three ramps and two colours, and a hair swatch's `brow`, should therefore be chosen together with
the face in mind.

The check proves that a skin-coloured shape covers the face box. It does not prove that nothing is
painted over that shape afterwards: the fixture's own helmet lays a translucent shade over the top
of its opening. What keeps the face visible is the drawing order, in which the engine paints the
face last.

### Rest views

Gear the scenes show off the knight (the helmet on a stool, the shield on a wall) has a rest view,
hung on the `rest` anchor that the scene places.

| Field | Rule |
|---|---|
| `fits` | `hang`, `surface` or `floor` |
| `box` | `[w, h]`, whole numbers from 1 to 240: the space it needs from its anchor |
| `mounts` | helmet only: `{"plume": pair}`, where the plume's rest view hangs |
| `shapes` | 1 to 64 shapes, with no `at` of their own |

A plume's rest view has `shapes` only, and is drawn at the helmet's rest mount, before the helmet's
rest view and so behind it, as the worn plume is drawn behind the worn helmet. A weapon needs no
rest view: a scene draws its worn shapes on a frame of its own. Its `blade` tells a scene where the
blade lies along that frame, for the smithy's hot tip. The engine also plans the goblin's strike
from it: the blade's outline, 4 pixels along each edge beyond `half` and a little more at the point,
is how far the weapon reaches. A weapon whose drawing is wider than that outline beyond the
blade's middle, by a pixel or more, has a head the outline does not describe, and the engine
measures its drawing instead, the shapes of its `main` list past the hand
([rig.md](./rig.md#anchors-values-and-poses)). No field asks for it: the drawing decides.

The page shows three rest views (the helmet, its plume and the shield) and one weapon at rest; see
[Gear at rest](./library.md#gear-at-rest). `fits` and `box` are checked, and a scene from a world pack draws the
view only in a place of that kind with room for the box (`KW.knight.rest.fits`); the code scenes
draw what they always drew. The base pack's shield fits `hang`: its rest view hangs it by a strap
from a nail at the rest anchor, the top middle of the place.

## Weapons that fire

Format 1.2 lets a `main` item fire: a pack of format `[1, 2]` may give a weapon these fields, and
a pack of format 1.0 or 1.1 that gives any of them is refused at `fields` (`is not a field here`).
An item with none of them is swung, as every weapon of 1.0 is, and reads, resolves and draws
exactly as before.

```json
"main.blaster": {
  "slot": "main", "name": "Blaster", "use": "fire",
  "grip": { "kind": "one", "hands": [0] },
  "barrel": { "from": 22, "to": 64, "half": 7 },
  "muzzle": { "s": 64, "p": 0 },
  "range": 420,
  "shot": { "kind": "bolt", "colour": "#7af0ff", "flash": "#fff3a0" },
  "stowed": { "layer": "body", "parts": [ { "at": "hipR", "shapes": [
    { "k": "rrect", "p": [4, -8], "w": 20, "h": 38, "r": 5, "fill": "@base.k" } ] } ] },
  "parts": [ { "at": "main", "shapes": ["..."] } ]
}
```

| Field | Rule |
|---|---|
| `use` | `"swing"`, `"fire"` or `"both"`; left out, `"swing"` |
| `barrel` | `{"from", "to", "half"}` in frame units, as `blade` is, `from` below `to`: the part of the weapon no arm may cross, forward of the front hand |
| `muzzle` | `{"s", "p"}`, a point on the frame where the shot leaves and the flash shows: `s` from the barrel's `from` to its `to`, `p` within its `half` either side |
| `range` | a whole number from 200 to 640: the farthest a shot is drawn |
| `shot` | `{"kind", "colour", "flash"}`: `kind` one of `bolt` (a short streak that flies), `tracer` (a line from the muzzle that fades) or `beam` (a line drawn at once, for a moment); `colour` and `flash` hex colours, `flash` optional |
| `stowed` | `{"layer", "parts"}`, optional, on any weapon: the weapon put away on the body, `layer` `back` (slung, drawn with the `back` slot) or `body` (holstered, drawn after the `torso`); 1 to 16 parts hung on `neck`, `hipL`, `hipR`, or `hip` with a side, with no framed point |

What each use must give is checked at `rules`:

| `use` | Means | Must give | May not give |
|---|---|---|---|
| `"swing"`, or none | held and swung | nothing more; a `blade` gives its reach, as in 1.0 | `barrel`, `muzzle`, `range`, `shot` |
| `"fire"` | held and fired | `barrel`, `muzzle`, `range`, `shot` | |
| `"both"` | swung or fired, the engine choosing which | `barrel`, `muzzle`, `range`, `shot` and `blade` | |

A shot with no `flash` shows the engine's pale snap at the muzzle. The burst where a shot lands is
the engine's, the same cartoon burst a blade's blow makes, and the shot's motion is the engine's
too: a pack says what the weapon looks like, where its barrel lies, how far it shoots and in what
colours, and the engine holds it, aims it and fires it
([rig.md](./rig.md#aiming-and-firing), [scenes.md](./scenes.md#the-effects)).

The stowed view counts toward its item's 400 shapes and 8 000 fills with the parts, and a look
counts the larger of the weapon and its stowed view toward the knight's caps, since the two are
never drawn in one frame. The grip is `two` or `one`, as in 1.0, and a one-handed weapon that fires
may go with a shield as a one-handed blade does. A two-handed weapon that fires is held with its
rear hand at its frame's origin under the shoulder and its front hand further along: the front
station must sit far enough back that its gauntlet stays behind the barrel's `from`, the base
pack's crossbow's 38 against a barrel from 54. Aimed to the left, a weapon that fires is drawn turned over
its frame's line, so a weapon drawn from the side keeps its stock below and its sight on top either
way.

The engine aims and fires such a weapon in the attack, the swat, practice and the foe's event, and a
weapon that is both swings at what its blade reaches and fires beyond it
([page.md](./page.md#the-acts-with-a-weapon-that-fires)). The house's pegs and the smithy's anvil
read its `barrel` where a swung weapon's `blade` would be, with no hot tip on the anvil, and its
stowed view is worn where the weapon is put away and the scene shows it at no rest place
([rig.md](./rig.md#gear-at-rest)).

One shipped weapon fires: the base pack's crossbow, `main.crossbow`, new in 1.5.0, which is why the
base pack is of format `[1, 2]`. It is held in two hands at stations 38 and 0, its barrel runs from
54 to its muzzle at 96, its bolts are pale ash and carry 420 at the most, the engine's pale snap
is its flash, and it is slung across the back when put away
([library.md](./library.md#the-base-pack)).

## Decorations

A decoration is a small picture a scene shows in one of its places.

| Field | Rule |
|---|---|
| `name` | 1 to 48 characters |
| `fits` | 1 to 3 of `hang`, `surface`, `floor`, each once; from format 1.9 a trophy's is `trophy` alone ([Trophies in format 1.9](#trophies-in-format-19)) |
| `lent` | optional, format 1.10: `true`, for a decoration lent for a season ([Lent decorations in format 1.10](#lent-decorations-in-format-110)) |
| `box` | `[w, h]`, whole numbers, at most 240 by 240 |
| `groups` | up to 8, `{"flame": {"pivot": [x, y]}}` |
| `shapes` | 1 to 64 shapes, pairs only, no named values; a shape may name its group as `"g": "flame"` |
| `anim` | optional keyframes; without them the decoration is still |

`fitsPlace(decoration, place)` says whether a decoration goes in a place `{ kind, w, h }`: the kind
is one it fits and its box is no larger than the place's. From format 1.10 a lent place takes a lent
decoration alone, and a still one only a decoration with no moving part, one whose `movingCost` is 0.

**Keyframes.** `anim` is one clock and its tracks:

```json
"anim": { "period": 3.2, "loop": true, "phase": 0, "tracks": [
  { "g": "flame", "ch": "dy", "ease": "smooth", "keys": [[0, 0], [0.5, -2], [1, 0]] },
  { "g": "flame", "ch": "show", "keys": [[0, 1], [0.92, 0]] },
  { "pal": "lantern.glass", "ease": "linear", "keys": [[0, "#fff3a0"], [0.5, "#ffe28a"], [1, "#fff3a0"]] }] }
```

| Field | Rule |
|---|---|
| `period` | seconds, 0.2 to 600 |
| `loop` | `true` repeats; `false` plays once from when the decoration appears and holds its last values |
| `phase` | optional, 0 to 1: where in its period the clock starts |
| `tracks` | 1 to 16, no two driving the same channel of one group or the same palette entry |
| track `g` and `ch` | a declared group, and `dx`, `dy` (multiples of 1/8 from -512 to 512, drawn rounded to whole pixels), `scale` (0.25 to 4, about the pivot), `alpha` (0 to 1) or `show` (0 or 1) |
| track `pal` | `"set.entry"`, an entry of the pack's own palettes that is a hex colour; its keys are hex colours |
| track `ease` | `step`, `linear` or `smooth` (smoothstep); required, except that `show` is always `step` |
| track `keys` | 1 to 32 `[time, value]` pairs, times from 0 to 1 of the period, rising |

Between keys the value follows the ease; before the first key it holds the first value, after the
last the last. Colours interpolate in RGB with each channel rounded. `animate(decoration, t)`
returns every group's `{ dx, dy, scale, alpha, show }` and every animated palette entry at `t`
seconds after the decoration appeared, as a pure function of `t`.

### Decorations in format 1.6

A decoration of a pack of format 1.6 is drawn in a scene's decor place
([scenes.md](./scenes.md#the-fields-of-a-scene)), so it is held to its box. Four rules more, at
`rules`:

1. **Box space.** Its shapes and its groups' pivots are in its box's own space: the origin is the
   top middle of the box, `x` runs from `-w/2` to `w/2` and `y` from 0 to `h`.
2. **An even width.** The box's `w` is even, so that its middle is a whole pixel:
   `pack.decorations.lantern.box[0]: must be even`.
3. **Every pixel in the box.** Every pixel a shape can paint, over every move and scale its group's
   keyframes reach, lies within `[-w/2, w/2)` across and `[0, h)` down. The reach is taken from the
   shape's exact outline as `draw.js` paints it. A point goes about its group's pivot by the least
   and the greatest `scale` and moves by the least and the greatest `dx` and `dy`; a `pix` shape's
   size does not scale. The outline's lines are rounded outwards, and the far edges of an `ell`, a
   `poly` and a `strip` reach one pixel further, as do those of a `rect` or an `rrect` with a value
   off the whole pixel or in a group that scales, since the primitives paint the last row and
   column such shapes reach. A shape that reaches past the box is refused:
   `pack.decorations.lantern.shapes[0]: reaches outside the box (x 15 of 14)`.
4. **The moving part comes last.** A shape is moving when its `g` names a group a track drives, or
   when its fill, or a `pix` shape's key, names a palette entry a track drives. Every moving shape
   comes after every still shape, and the moving part holds at most 16 shapes and costs at most
   400, counted as a decoration's cost is ([Cost](#cost)):
   `pack.decorations.lantern.shapes[17]: a still shape after a moving one`,
   `pack.decorations.lantern: its moving part holds 19 shapes, more than 16`.

A decoration of 1.6 also takes its colours from `@base` and the pack's own palettes alone. Its still
part is painted into the scene's backdrop, which does not change with the knight's look, so at
`references` a colour of the user's sets (`@skin`, `@hair`, `@tabard`, `@plume`) is refused:
`pack.decorations.cask.shapes[0].fill: names the user's set "tabard", and a decoration of format 1.6
takes its colours from @base and the pack's own palettes`.

`compile` turns a 1.6 decoration's shapes into two lists of records in the form `draw` uses, split
by rule 4: `still`, painted once into the backdrop, and `moving`, drawn every frame, with
`movingCost`, the moving part's cost. `drawDecoration(decoration, part, ox, oy, t, P)` draws its
`'still'` or `'moving'` part with the box's top middle at `[ox, oy]` on the grid, `t` seconds into
its clock, through the primitives `P`. A point `[x, y]` of a shape in a group goes about the group's
pivot `[px, py]` to `[ox + px + (x - px) * scale + dx, oy + py + (y - py) * scale + dy]`, with `dx`
and `dy` whole pixels and every length times the scale. A clip moves and scales with its group as
the shape's points do, and a `pix` shape's size does not scale. A group whose `show` or `alpha` is
0 draws nothing, an `alpha` under 1 draws through `P.alpha`, and a fill naming a palette entry a
track drives takes the track's colour at `t`. After its first call for a decoration,
`drawDecoration` allocates nothing but a driven colour's text when that colour changes.
`decorOrigin(decoration, place)` says where the box's top middle goes in a place: on the nail,
`[x, y]`, of a `hang` or a `trophy` place, and `[x, y - h]` for any other, so that the box stands on the place's
foot, `h` being the box's height.

The engine paints a placed decoration's still part into the scene's backdrop after the scene's last
still layer, and draws its moving part in every frame before the scene's own moving layers, so it
lies over the scenery and under the knight and everything that moves
([scenes.md](./scenes.md#how-a-scene-compiles)). Its clock is the frame's time in seconds, so a
decoration that loops shows the same moment in every scene, and one that plays once is held at its
end soon after the page starts. Each decor place of a scene keeps room in the scene's counts for the
largest decoration the format allows ([Format 1.6](./worlds.md#format-16)).

A decoration of a pack before 1.6 reads and is checked exactly as before, and is never drawn: it was
not written to these rules.

### The realm in format 1.7

A decoration of a pack of format 1.7 may give a `price`: what the realm's shop asks for it, a whole
number of the world's money from 1 to 999,999 (the `json` step takes no number of a million or
more). A priced decoration is for sale, and the realm owns it once it is bought, in every world
([display.md](./display.md#the-realm)); one with no price is the world's to give away, as in 1.6.
A decoration a preset of its own pack gives away, in its `keep.free`, may not have a price:
`pack.decorations.tankard: is priced and free in world.medieval`. `compile` keeps the price on the
compiled decoration. A `price` in a pack before 1.7 is an unknown key at `fields`.

The rest of 1.7's part is world data: a word set's `currency`, the money's name
([worlds.md](./worlds.md#format-17)), a scene's `realm`, where its counting corner stands, and a
prop set's `ledger` and `coffer`, the corner's two drawings
([cast.md](./cast.md#the-counting-corner)). The page still reads a corner in a pack of 1.7 and draws
none of it: format 1.8 has [the tally](#the-tally-in-format-18) in its place. Their checks and
reasons:

| Step | Rule | A reason |
|---|---|---|
| `fields` | `price` a whole number from 1 to 999,999 | `pack.decorations.tankard.price: must be a whole number from 1 to 999999` |
| `fields` | `currency` is `{ one, many }`, each 1 to 16 characters | `pack.words["words.medieval"].currency.one: must be 1 to 16 characters, not 0` |
| `fields` | a scene's `realm` gives `ledger` and `coffer`, each `{ x, y }` on the grid | `pack.scenes.camp.realm.coffer: is missing` |
| `fields` | a prop set gives `ledger` and `coffer` together, each `{ shapes }` of 1 to 32 shapes | `pack.props["props.medieval"].ledger: is given without the coffer: a prop set gives the counting corner's two drawings together` |
| `rules` | the ledger's box and the coffer's lie on the grid | `pack.scenes.camp.realm: lies outside the grid` |
| `rules` | the coffer's box clear of the ledger's, and both clear of every decor place | `pack.scenes.camp.realm.coffer: overlaps the ledger`, `pack.scenes.camp.realm.ledger: overlaps decor2` |
| `rules` | every pixel of a drawing inside its box | `pack.props["props.medieval"].ledger.shapes[20]: paints 120 50 140 70, outside the ledger's box, 0 0 128 60, from its top left` |
| `rules` | no priced decoration in its own pack's `keep.free` | `pack.decorations.tankard: is priced and free in world.medieval` |
| `counts` | a ledger at most 8000 to paint, a coffer at most 3000 | |

Each scene of a pack of 1.7 that gives a `realm` keeps room in its counts for the corner, whatever
its drawings cost: 192 shapes and 13,300 in its still part, and 8 shapes and 200 in each frame
([Format 1.7](./worlds.md#format-17)). The counts give them as `world.scenes[name].realm`, and a
prop set's two drawings as `world.props[set].ledger` and `.coffer`, each `{ n, cost }`.

A page of format 1.6 or before refuses a pack of 1.7 at `format`, as every format's step does; a
pack of 1.6 or before reads on this page exactly as before, with no prices and no currency.

### The tally in format 1.8

Format 1.8 keeps 1.7's prices and currency, takes its counting corner out and adds the tally: a
scene's `realm`, `{ "tally": { "x", "y" } }`, the nail it hangs from
([scenes.md](./scenes.md#the-tally)), and a prop set's `tally`, `{ "shapes": [...] }`, its drawing
([cast.md](./cast.md#the-tallys-drawing)). The checks and reasons:

| Step | Rule | A reason |
|---|---|---|
| `fields` | a scene's `realm` gives `tally`, `{ x, y }` in whole numbers | `pack.scenes.camp.realm.tally: is missing` |
| `fields` | a prop set's `tally` is `{ shapes }`, 1 to 32 shapes | `pack.props["props.medieval"].tally.shapes: must hold 1 to 32 entries, not 33` |
| `fields` | no `ledger` and no `coffer`, in a scene or a prop set | `pack.scenes.camp.realm.ledger: is not a field here` |
| `rules` | the tally's box on the grid and clear of every decor place | `pack.scenes.camp.realm.tally: overlaps decor1` |
| `rules` | every pixel of the drawing inside its box | `pack.props["props.medieval"].tally.shapes[12]: paints 80 50 86 56, outside the tally's box, 0 0 84 54, from its top left` |
| `counts` | a tally at most 5000 to paint | `pack.props["props.medieval"].tally: costs up to 5259 fills, more than 5000` |

Each scene that gives a `realm` keeps 164 shapes and 5132 of its still part for the tally, whatever
its drawing costs ([The tally's reserve](./worlds.md#the-tallys-reserve)). The counts give it as
`world.scenes[name].realm`, and the drawing as `world.props[set].tally`, `{ n, cost }`.

A page of format 1.7 or before refuses a pack of 1.8 at `format`. A pack of 1.7 reads here by 1.7's
rules, its counting corner checked and not drawn; a `tally` in it is an unknown key at `fields`.

### Trophies in format 1.9

A trophy is a decoration with a `milestone`, the count or the date a household reaches to earn it.
It goes in a place of the kind `trophy` and nowhere else:

```json
{
  "name": "Ghost's sheet",
  "milestone": "ghost.1",
  "fits": ["trophy"],
  "box": [32, 40],
  "shapes": [{ "k": "rect", "p": [-12, 6], "w": 24, "h": 28, "fill": "@base.w" }]
}
```

The page hangs the first six a household earns by itself, in the order they were earned, and the
owner's `keep` may place or put away any of them
([world-loading.md](./world-loading.md#the-trophies)). The medieval world has all thirteen, and their
six places in the house ([worlds.md](./worlds.md#the-trophies)). The Decorate page has one button,
TROPHY WALL, which opens the trophy wall, where the owner hangs, moves and puts away the trophies
([display.md](./display.md#the-realm)); its stores and its places hold none.

- `milestone` is one of thirteen, the list the collector counts by (`MILESTONES` in `pack.js`, held
  to `collector/realm/bestiary.py` by a test): `goblin.1`, `stream.1`, `rats.1`, `ghost.1`,
  `troll.1`, `crow.1`, `goblin.100`, `flies.1m`, `crates.1000`, `backups.500`, `backups.year`,
  `watch.100` and `calm.month`. The list is closed: a milestone the page does not know is refused.
- `fits` is `["trophy"]` exactly when there is a `milestone`.
- A trophy has no `price`, no `anim` and no `groups`, and is in no preset's `keep.free`.
- A pack gives at most one trophy to a milestone, and may leave any of them out.
- A scene's `decor` may hold places of the kind `trophy`, each hung from its nail as a `hang` place
  is. A pack has them in one scene at most, and six of them at most.
- That scene must be one of the preset's `scenes.quiet`, the scenes the page shows while nothing is
  at warning or critical. The page hangs a trophy just earned only while the scene with the trophy
  places is showing and nothing is at warning or critical. In a scene that shows only for a warning
  the trophy is never hung while the page stays open, and it appears, with no moment of its own,
  when the page is loaded again.

The rest is a decoration of 1.6: an even width, every pixel in the box, and colours from `@base` and
the pack's own palettes. `compile` keeps the `milestone` on the compiled decoration. The checks and
reasons:

| Step | Rule | A reason |
|---|---|---|
| `fields` | `milestone` is one of the list | `pack.decorations["trophy.ghost.1"].milestone: must be one of "goblin.1", "stream.1", ...` |
| `rules` | a trophy fits a trophy place alone | `pack.decorations["trophy.ghost.1"].fits: a trophy fits a trophy place and nothing else` |
| `rules` | nothing else fits one | `pack.decorations.horn.fits: fits a trophy place, which takes a decoration with a milestone` |
| `rules` | no price | `pack.decorations["trophy.ghost.1"].price: a trophy is earned, so it has no price` |
| `rules` | no `anim` and no `groups` | `pack.decorations["trophy.ghost.1"].anim: a trophy has no moving part` |
| `rules` | one trophy to a milestone | `pack.decorations["trophy.ghost.1"].milestone: ghost.1 already has a trophy, trophy.sheet` |
| `rules` | not given away by a preset | `pack.worlds["world.medieval"].keep.free[4]: names "trophy.ghost.1", a trophy, which is earned` |
| `rules` | trophy places in one scene | `pack.scenes.camp.decor.trophy1: the trophy places are in house already` |
| `rules` | six of them at most | `pack.scenes.house.decor: must hold at most 6 trophy places, not 7` |

A pack before 1.9 is refused for either, at `fields`:
`pack.decorations.horn.milestone: is not a field here`, and for the kind, in a decoration's `fits` or
on a place, `"trophy" is a place kind of format 1.9, and this pack is of format 1.8`.

The rest of 1.9 is world data: the creatures ([cast.md](./cast.md#the-cast)), the stages
([scenes.md](./scenes.md#stages)) and the lectern ([scenes.md](./scenes.md#the-lectern),
[cast.md](./cast.md#the-lecterns-drawing)). A page of 1.8 or before refuses a pack of 1.9 at
`format`, and a pack of 1.8 or before reads here exactly as before.

### Lent decorations in format 1.10

A season is a set of decorations lent to a household for a few days a year. A lent decoration is
never sold, owned, stored or earned, and goes only where a season puts it. A world says which items
it lends, the places kept for them, and for each season where each item goes; when a season is on is
the collector's alone, so a pack holds no dates ([state.md](./state.md)). The page checks all of it
and, while a season is on, lays its items in their places
([world-loading.md](./world-loading.md#the-season)). The medieval world's pack is of 1.10 from version
0.16.0, with Midwinter's set ([worlds.md](./worlds.md#midwinters-set)), and gives ten more seasons theirs
from 0.17.0 ([worlds.md](./worlds.md#the-ten-occasions-sets)).

```json
"season.wreath": {
  "name": "Holly wreath", "fits": ["hang"], "box": [64, 72], "lent": true,
  "shapes": [ ... ]
}
```

- `lent` is `true` alone, and optional. A lent decoration has no `price` and no `milestone`, is in no
  preset's `keep.free` and so in no `keep.layout`, and is named only in a preset's `seasons`.
- It may fit `hang`, `surface` and `floor`, never `trophy`.
- It costs at most 3000 fills (`LIMITS.lentCost`), counted as any decoration's cost is
  ([Cost](#cost)). Its shapes, groups, tracks, box and moving part keep every rule of
  [Decorations in format 1.6](#decorations-in-format-16).
- A pack has at most 48 of them (`LIMITS.lentDecorations`), counted apart from its other decorations,
  of which it may have 64 (`LIMITS.decorations`).
- Its id follows the rule for any decoration's. The examples here name lent items `season.<id>`,
  which the format does not require.

A scene's decor place may be lent too, and a lent place may be still
([scenes.md](./scenes.md#lent-places)):

```json
"season1": { "kind": "hang", "x": 200, "y": 386, "w": 64, "h": 84, "lent": true, "still": true }
```

- `lent` is `true` alone, and optional: the place takes lent decorations alone, so nothing the owner,
  the knight, the trophies or the world's default places can go there. It is a `hang`, `surface` or
  `floor` place, never a `trophy` place, and keeps every other rule of a decor place.
- `still` is `true` alone, optional, and only beside `lent`: the place takes only lent decorations
  with no moving part, and keeps no room in a frame.
- A scene has at most 4 lent places (`DECOR_LIMITS.lent`), within its 16 decor places.

A decor place that is not lent takes a lent decoration that fits it, as it takes any other, so a
season may fill a decoration place the household leaves empty.

A preset's `seasons` gives, for each season it has items for, where they go
([worlds.md](./worlds.md#a-presets-seasons)):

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

Each key is a season's id, 1 to 24 lowercase letters (`SEASON_ID`), and a preset gives at most 16
seasons (`LIMITS.seasons`). The page lays those of the collector's list alone (`SEASONS` in
`pack.js`): `midwinter`, `halloween`, `anniversary`, `household`, `valentine`, `stpatrick`,
`blossom`, `pride`, `solstice`, `harvest` and `bonfire`. The format does not hold a pack to that
list: a layout under any other id is checked by every rule below, kept in the preset's data and never
laid, so a season can join the list without a new format. The collector puts
all eleven on by their dates ([collector.md](./collector.md#seasons)). A season's `layout` is written as a keep's is, up to
32 of the pack's own scenes, each of up to 16 of its decor places, and names lent decorations alone;
unlike a keep's, it may place one decoration in more than one place.

`compile` keeps `lent: true` on a lent decoration. The checks and reasons:

| Step | Rule | A reason |
|---|---|---|
| `fields` | `lent` on a decoration or a place is `true` alone | `pack.decorations["season.wreath"].lent: must be true` |
| `fields` | `still` on a place is `true` alone, and only with `lent` | `pack.scenes.camp.decor.season1.still: is given without lent` |
| `fields` | each key of `seasons` is 1 to 24 lowercase letters, and its value `{ layout }` | `pack.worlds["world.medieval"].seasons.Christmas: must be 1 to 24 lowercase letters` |
| `fields` | at most 16 seasons | `pack.worlds["world.medieval"].seasons: must hold 0 to 16 seasons, not 17` |
| `references` | each scene of a season's layout is the pack's own, each place one of the scene's and each decoration the pack's own | `pack.worlds["world.medieval"].seasons.midwinter.layout.camp.season3: names a decor place, "season3", that the scene does not have` |
| `rules` | a lent decoration has no price and no milestone, and fits no trophy place | `pack.decorations["season.wreath"].price: a lent decoration is never sold` |
| `rules` | a lent decoration is in no `keep.free` | `pack.worlds["world.medieval"].keep.free[3]: names "season.wreath", which is lent` |
| `rules` | a season's layout names lent decorations alone | `pack.worlds["world.medieval"].seasons.midwinter.layout.yard.decor1: names "banner", which is not lent` |
| `rules` | each fits its place, and a still place's has no moving part | `pack.worlds["world.medieval"].seasons.midwinter.layout.camp.season1: names "season.candles", which moves, and the place is still` |
| `rules` | a lent place is no trophy place, and a scene has at most four | `pack.scenes.house.decor: must hold at most 4 lent places, not 5` |
| `rules` | a keep's layout names no lent place | `pack.worlds["world.medieval"].keep.layout.camp.season1: names a lent place, which takes lent decorations alone` |
| `counts` | at most 48 lent decorations | `pack.decorations: holds 49 lent decorations, more than 48` |
| `counts` | at most 64 of the rest | `pack.decorations: holds 65 decorations that are not lent, more than 64` |
| `counts` | a lent decoration costs at most 3000 | `pack.decorations["season.garland"]: costs up to 3120 fills, more than 3000, the most a lent decoration may cost` |
| `counts` | each scene holds its lent places' reserve | `pack.scenes.yard: costs up to 16012 fills in one frame of its moving and over layers, the weather and its decor places' reserve and the tally's, more than 16000` |

A lent decoration has no moving part when none of its shapes moves by rule 4 of 1.6, and then its
`movingCost` is 0. A milestone on a lent decoration is refused as `a lent decoration is never earned`,
and `trophy` in its `fits` as `a lent decoration fits no trophy place`; `lent` on a trophy place as
`a trophy place is never lent`. A lent decoration in a keep's `layout` is refused at `references`
when `keep.free` does not list it, and at `rules` when it does.

Each lent place keeps its own room in the scene's counts, in place of a decor place's
([What a scene of 1.10 keeps room for](./worlds.md#what-a-scene-of-110-keeps-room-for)). A pack before
1.10 is refused for any of it at `fields`, as a key that is not there:
`pack.decorations["season.wreath"].lent: is not a field here`, and likewise a place's `lent` and
`still` and a preset's `seasons`. A page of 1.9 or before refuses a pack of 1.10 at `format`
(`pack.format: is 1.10, newer than this engine's 1.9`), and a pack of 1.9 or before reads here exactly
as before, with no lent item, no lent place and no season.

### Upgrades in format 1.11

An upgrade is more drawing in a scene the pack already has, for sale in the Shop as a decoration is.
The pack lists what it sells in `upgrades`, and a layer of the scene waits on one being owned with the
predicate `own:<upgrade>` ([scenes.md](./scenes.md#layers-that-wait-on-an-upgrade)). Nothing else of
the scene changes with one: its places, its marks, its parts and its counts are the same whatever is
owned. One upgrade may instead open its scene, so that the scene itself is what is bought
([A scene that is bought](./scenes.md#a-scene-that-is-bought)). Which upgrades a household owns is
never the pack's.

```json
"upgrades": {
  "home.palisade":  { "name": "Palisade",   "scene": "yard",   "price": 800,   "view": [300, 110, 420, 280] },
  "home.stonewall": { "name": "Stone wall", "scene": "yard",   "price": 4000,  "view": [300, 60, 480, 320],
                      "after": "home.palisade" },
  "home.tavern":    { "name": "Tavern",     "scene": "tavern", "price": 12000, "view": [0, 0, 900, 600],
                      "opens": true }
}
```

| Field | | Rule |
|---|---|---|
| `name` | required | 1 to 48 characters, one line |
| `scene` | required | a scene of this pack, by its local id |
| `price` | required | a whole number from 1 to 999,999, as a decoration's |
| `view` | required | `[x, y, w, h]`, whole numbers on the 960 by 600 grid, `w` from 144 to 900 and `w` to `h` as 3 to 2: the part of the scene the Shop shows |
| `after` | optional | another upgrade of the same scene, cheaper than this one, which must be owned first; never on an upgrade that opens its scene, since every other upgrade of that scene waits on it |
| `opens` | optional | `true` alone: the scene itself is what is bought |

- A pack has at most 16 upgrades (`LIMITS.upgrades`), each under a local id. An id is never both an
  upgrade's and a decoration's, so a long name, `kw.medieval/home.palisade`, means one thing to the
  wish list, the purchase and the keep.
- `upgrades` is listed in `provides` when it holds anything, as every section is.
- A layer of the upgrade's scene waits on every upgrade that does not open a scene, and no layer waits
  on one that does.
- An upgrade has no limit on its size: it is part of the scenery, and the scene's own counts hold it.

The counts step adds up every layer of a scene whatever its `when` says, as it always has, so the
figures it holds to the limits, still and in a frame, are those of the scene with every upgrade drawn
at once. Any mix a household owns costs less, and no rule is added for upgrades
([Costs and limits](./worlds.md#costs-and-limits)).

`compile` gives each upgrade in the loaded pack's `upgrades`, by its local id, with its long name and
every field ([library.md](./library.md#the-library)). The checks and reasons:

| Step | Rule | A reason |
|---|---|---|
| `fields` | `upgrades` is a section of 1.11 | `pack.upgrades: is not a field here` (a pack before 1.11) |
| `fields` | `own:` is a predicate of 1.11 | `pack.scenes.yard.still[1].when[0]: "own:home.flag" is a predicate of format 1.11, and this pack is of format 1.10` |
| `fields` | each field to its table, at most 16 upgrades | `pack.upgrades: must hold 0 to 16 upgrades, not 17` |
| `references` | the scene is the pack's own | `pack.upgrades["home.flag"].scene: names a scene, "garden", that the pack does not have` |
| `references` | `after` and each `own:` name an upgrade of the pack and of the same scene | `pack.scenes.yard.still[1].when[0]: names the upgrade "home.flag", which is the battlement's` |
| `references` | no layer waits on the upgrade that opens its scene | `pack.scenes.tavern.still[1].when[0]: names the upgrade "home.tavern", which opens the scene` |
| `references` | no id is both an upgrade's and a decoration's | `pack.upgrades["home.flag"]: is the name of a decoration too` |
| `rules` | `view` is 3 to 2 and on the grid | `pack.upgrades["home.flag"].view: must be 3 to 2, width to height, not 420 by 281` |
| `rules` | `after` costs less | `pack.upgrades["home.stonewall"].after: must cost less than the upgrade that needs it` |
| `rules` | no `after` on an upgrade that opens its scene | `pack.upgrades["home.tavern"].after: may not be given to an upgrade that opens its scene, which every other upgrade of that scene waits on` |
| `rules` | a layer that waits on an upgrade holds no mark | `pack.scenes.house.moving[4]: waits on an upgrade and holds the mark "things"` |
| `rules` | nor declares a group of the bed, the screen or the target | `pack.scenes.house.moving[5].groups: "blanket" is the bed's, and may not wait on an upgrade` |
| `rules` | nor names `cond:wan_down` | `pack.scenes.battlement.still[4]: waits on an upgrade and names "cond:wan_down", which lets the scene act it` |
| `rules` | a layer of its scene waits on every upgrade that does not open one | `pack.upgrades["home.hood"]: no layer of smithy waits on it` |
| `rules` | an upgrade that opens a scene opens a quiet one, and one upgrade alone opens it | `pack.upgrades["home.inn"].opens: opens "tavern", which "home.tavern" opens already` |
| `rules` | no preset names a scene that is bought in `scenes.quiet`, `scenes.for` or its keep's `layout` | `pack.worlds["world.medieval"].scenes.quiet[5]: names "tavern", which is bought` |

A view outside the grid is refused as `lies outside the grid`, and a scene that is not quiet as
`opens "cellar", a scene that is not quiet`. An upgrade names no `after` of another scene
(`names the upgrade "home.flag", which is the battlement's`) and none the pack lacks (`names an
upgrade, "home.gate", that the pack does not have`).

A page of 1.10 or before refuses a pack of 1.11 at `format` (`pack.format: is 1.11, newer than this
engine's 1.10`), and a pack of 1.10 or before reads here exactly as before and sells no upgrade: its
loaded pack has no `upgrades`. No pack that ships is of 1.11 yet. The page does not take `own:` yet:
`world.js` compiles no layer that waits on an upgrade, so a scene with one fails to compile and is
handled as any scene that does ([world-loading.md](./world-loading.md#where-the-scenes-are-drawn-from)),
and the collector sells no upgrade.

## The checks

`read()` checks a pack fully, in this order, and stops at the first failure. A pack that fails is
refused whole. For a pack of format 1.1 each step from `fields` to `counts` also checks the world
sections, as [Format 1.1](./worlds.md#format-11) sets out, and `compile` compiles nothing of them.

| Step | What it checks |
|---|---|
| `size` | the input is text of at most 1 MiB, counted in UTF-8 bytes |
| `json` | nesting no deeper than 12 and no key twice in one object, checked on the raw text before parsing; then `JSON.parse`; then every number finite, below 1,000,000 in size and with at most 3 decimals, every string and key free of unpaired surrogates, and no key `__proto__`, `constructor` or `prototype` anywhere, `ext` and `companions` included |
| `envelope` | the file holds a JSON object; `kwpack` is 1 and `pack` an object, both present; `sig`, when present, is an object; no other key |
| `signature` | the signature, against the key named by `kid` |
| `format` | `format` is `[1, 0]`, `[1, 1]`, `[1, 2]`, `[1, 3]`, `[1, 4]`, `[1, 5]`, `[1, 6]`, `[1, 7]`, `[1, 8]`, `[1, 9]`, `[1, 10]` or `[1, 11]` |
| `fields` | every field against its table, with no unknown keys outside `ext` and `companions`: types, ranges, multiples of 1/8, id patterns, text lengths, rising band fractions, and the counts the tables give |
| `references` | every `@set.entry` exists and is the right kind, every anchor is one the slot allows (a stowed view's one of `neck`, `hipL`, `hipR` and `hip`), every named value is on the list and allowed where it is, `dir: "frame"` appears only in a part of a `main` item, every `g` is a declared group, every palette track names a hex entry of the pack's own palettes, each build's head item exists with slot `head`, every default exists, and a decoration of format 1.6 names no colour of the user's sets |
| `rules` | `provides` matches the sections, each build's torso (`height` less `leg`) is 46 to 74, `arms` and `gauntlets` have one part for each side, each helmet passes the face check, each grip has as many stations as its kind, each blade's and barrel's `from` is below its `to`, each weapon gives what its `use` asks and its muzzle lies on its barrel, every scalar stays in its range at both ends (folded where something is folded in), each polygon is convex with no point repeated, each decoration's box is at most 240 by 240, no two tracks drive one thing; and in format 1.6 each decoration's box is of an even width, holds every pixel its shapes paint and has its moving shapes last, at most 16 of them costing at most 400 ([Decorations in format 1.6](#decorations-in-format-16)); and in format 1.7 the counting corner on the grid and clear of the decor places, its drawings inside their boxes, and no priced decoration given away ([The realm in format 1.7](#the-realm-in-format-17)); and in format 1.8 the same of the tally and its drawing ([The tally in format 1.8](#the-tally-in-format-18)); and in format 1.9 the trophies and their places ([Trophies in format 1.9](#trophies-in-format-19)), the stages' keys ([scenes.md](./scenes.md#stages)), a creature's feet in its sprite, and the lectern and its drawings as the tally's; and in format 1.10 the lent decorations, the lent places and a preset's seasons ([Lent decorations in format 1.10](#lent-decorations-in-format-110)); and in format 1.11 the upgrades, the layers that wait on them and a scene that is bought ([Upgrades in format 1.11](#upgrades-in-format-111)) |
| `counts` | the per-pack counts and costs below, a lent decoration's at most 3000 (format 1.10); that the base pack's default look, with each of its builds, draws at most 1200 shapes and costs at most 40 000; and that its default plume fits its default helmet |
| `compile` | every item and decoration compiles |

A refusal is `{ ok: false, step, reason, id }`. The reason names the field at fault as a path,
such as `pack.items["helm.open"].parts[0].shapes[8].p[0]: must be a multiple of 1/8 from -512 to
512`, and `id` is the pack's id when it could be read. The reader never throws, whatever it is
given, options included.

A reason holds text from the pack: its keys and ids. Each key or value quoted in it is cut to 40
characters and the whole reason to 300, each ending in three full stops when cut. A reason is
text, and a page must show it as text, never as markup.

### Limits

| What | Limit |
|---|---|
| file | 1 MiB (512 KiB on a page that reads only up to format 1.8) |
| depth of nesting in the JSON | 12 |
| packs loaded at once | 32 |
| items per pack | 256 (companion items included) |
| parts per item, or in hair's `helmeted` view | 16 |
| shapes per part | 128 |
| shapes per item, its parts, views, rest view and stowed view together | 400 |
| points per `poly` | 16 |
| `pix` | 64 by 64, 4096 pixels per shape, 160 000 per pack (counted as width times height, rows in runs as they expand) |
| `pix` keys | 24 |
| the pack's own palette sets | 16, of 32 entries each |
| swatches | 32 per set per pack |
| bands per fill | 8 |
| builds | 4 |
| decorations | 64 per pack, the lent ones of format 1.10 not among them; 64 shapes, 8 groups, 16 tracks and 32 keys each |
| a decoration's moving part, from format 1.6 | 16 shapes, a cost of 400 |
| a decoration's price, from format 1.7 | a whole number from 1 to 999,999 |
| the counting corner's drawings, in format 1.7 alone | the ledger 32 shapes and a cost of 8000; the coffer 32 shapes and a cost of 3000 |
| the tally's drawing, from format 1.8 | 32 shapes and a cost of 5000 |
| the lectern's drawing, from format 1.9 | the stand with any one book, 64 shapes and a cost of 2000 |
| trophy places, from format 1.9 | 6, in one scene |
| lent decorations, from format 1.10 | 48 per pack, counted apart from the 64 |
| a lent decoration's cost, from format 1.10 | 3000, its moving part as any decoration's, 16 shapes and 400 |
| lent places, from format 1.10 | 4 a scene, within its 16 decor places |
| a preset's seasons, from format 1.10 | 16, each under an id of 1 to 24 lowercase letters; a season's layout 32 scenes of 16 places each, as a keep's |
| upgrades, from format 1.11 | 16 per pack; an upgrade's price as a decoration's; its view from 144 by 96 to 900 by 600, 3 to 2 |
| keyframe period | 0.2 to 600 seconds |
| rest view | 64 shapes, a box of 240 by 240 |
| one frame of the knight | 1200 shapes, counted when a look is compiled |
| the cost of an item, its parts and views together | 8000 |
| the cost of one frame of the knight, in any grip mode and helmet state | 40 000 |
| the cost of a decoration | 8000 |

The depth of 12 is the deepest a valid pack can nest: a term inside a point of a polygon in hair's
`helmeted` view, or a translucent colour in one of its band lists.

### Cost

A count of shapes says little about the work of drawing them: one ellipse of radius 256 in 8 bands
makes over 4000 calls to `fillRect`. So every shape has a cost, the most `fillRect` calls `draw.js`
can make for it, worked out at the ends of the range of every value it leans on:

| Shape | Cost |
|---|---|
| `rect` | 1 for a colour; one per band for a band list |
| `ell` | its rows, twice the greatest `ry` rounded up plus 1, times its bands |
| `rrect` | its rows, the greatest `h` rounded, times its bands |
| `poly` | the rows (or columns) its points can span, plus 1, times its bands |
| `strip` | the rows or columns its ends and half-widths can span, plus 1, times its bands |
| `pix` | one per run of a character in a row |

A clip with both ends set caps the rows of an `ell` or `rrect`. A band list of the user's skin
counts as 8 bands. A framed point may turn to any angle, so it reaches the length of its `(s, p)`
in every direction. A shape whose points hang on two anchors adds `ANCHOR_SPAN`, 400: the
farthest apart two anchors of one frame may lie. The present rig keeps inside it: over every
pose, every point of a swing, the smallest and largest builds and a bloat of 60, its anchors lie at
most 273 apart (the left shoulder and the hammer hand at the anvil). A decoration's shape counts as many times over as the largest scale its
group's keyframes reach.

The cost is a bound, not a count, worked out at the ends of every value's range, so it is the same
on every build. The default look costs 14 225 in its heaviest mode (the greatsword, helmet off):
7506 for the legs, boots, tabard, pauldrons, arms and gauntlets, 2067 for the plain head and the
short crop, and 4652 for the greatsword. The body items cost 1946 more than before the three builds
(5560 in 1.2.0), since the tabard's outline and cloth are four pieces each and the greaves and
pauldrons grow with the build. Drawn through `draw.js` the present knight makes between about 5800
and 6500 calls in the poses measured, the face included, as before. With the helmet on the head
group costs 1720, the plume and the helmet; until the short crop was redrawn in 1.6.0 (753, where
it was 318) the helmet-off group cost 1632 and the helmet-on mode was the heaviest, at 13 878. With
the sword put away, or at the anvil, the greatsword's 4652 drops out. The look with the sword and
shield costs 14 328 and draws up to about 7000 calls, the attack the heaviest. With the crossbow in
place of the greatsword the look costs 14 243: the crossbow held costs 4670 and slung 1639, and the
larger counts.

## Signing

The project signs its own packs so that nothing can pass as one of them. A good signature under
the project's key says the pack is one the project released, unchanged; it says nothing about who
may use the art, which is under CC BY-SA 4.0 ([ART-LICENCE.md](../legal/ART-LICENCE.md)) and may
be changed and shared. A pack you change, or make yourself, does not carry the project's signature.

The signature covers the bytes of the line `knightwatcher pack v1` and a line feed, followed by the
UTF-8 bytes of the canonical form of the envelope's `pack`. The envelope, `sig` and the file's
layout are not signed, so one signature holds for a pretty-printed copy, a minified one and one
with its keys in another order. The leading line stops a signature made for any other purpose
being passed off as a pack's. `message(pack)` returns exactly these bytes.

The canonical form is RFC 8785 (the JSON Canonicalization Scheme) for the values a pack can hold,
which `canonical(value)` writes:

- no whitespace;
- object keys sorted by their UTF-16 code units at every level, integer-like keys such as `"10"`
  and `"2"` included (`"10"` sorts first);
- strings and numbers as `JSON.stringify` writes them. The `json` step admits only numbers every
  implementation writes alike.

`sig.value` is the 64-byte Ed25519 signature in padded base64; any other spelling is refused. The
key is looked up by `sig.kid` in a table of 32-byte public keys. The table `KEYS` in `pack.js`
holds one key, `kw1`, the project's own:

```
kw1   L6J33tuj/6eKJTc+T6hHVATAS0m1bJnsgdOSgYYtxf4=   (base64 of the 32 bytes)
```

The table is frozen. A `Uint8Array` cannot be frozen, so `KEYS.kw1` is a getter that decodes the
key afresh on each read with the library's own strict base64 decoder: changing the bytes it hands
out changes nothing for the next reader. A caller may pass keys of its own in place of the table
(`keys` under [The library](./library.md#the-library)). The check itself is done by a verifier `verify(publicKey, message, signature)`
that returns `true` for a good signature: the one the caller passes, or `KW.ed25519.verify` when a
script has defined it, as `web/js/ed25519.js` does (see [The verifier](./library.md#the-verifier)). A verifier
that is missing, throws or answers anything but `true` refuses the pack.

With `allowUnsigned`, meant for a page whose version is `dev`, a pack with no `sig` is accepted
and marked `signed: false`. A pack that does carry a `sig` is checked the same way on every page,
and refused if the key is unknown or the signature fails.

### Signing a pack

`tools/sign-pack.js` signs pack files. It is a Node script with no dependencies beyond Node's own
modules, and it signs with the page's own code: it reads and checks each file with `pack.js`,
builds the signed bytes with `message()` and so the page's `canonical()`, and checks the result
with `ed25519.js`. Nothing about the signed bytes is written twice.

```bash
PACK_KEY_KW1="$(...)" node tools/sign-pack.js web/packs/base.pack.json   # sign with kw1
node tools/sign-pack.js --kid kw2 web/packs/*.pack.json                  # sign with kw2, from PACK_KEY_KW2 (--kid=kw2 also works)
node tools/sign-pack.js --unsign web/packs/base.pack.json                # take the signature off
```

- The private key comes only from the environment variable `PACK_KEY_<KID>`: the kid in capitals,
  with any character other than a letter or a digit written as `_`, so `PACK_KEY_KW1` for `kw1`. It
  holds the key as PKCS#8 PEM (`-----BEGIN PRIVATE KEY-----`). The tool never prints, logs or
  writes it, and refuses to run when the variable is missing or empty, when it holds anything but
  an Ed25519 private key, and when the key's public half is not the one `KEYS` holds under the kid.
- A file's name ends in `.pack.json`; the tool refuses any other. Each file is checked first, as a `dev` page reads it, with any `sig` it already carries set
  aside, so a pack edited after signing can be signed again. Every file is checked and its
  signature made before any file is written, so one bad file leaves all of them as they were.
- The signature goes into the envelope's `sig` as `{ "alg": "ed25519", "kid": ..., "value": ... }`.
  The rest of the file keeps its layout and key order byte for byte: an existing `sig` has its
  value replaced where it stands, and a new one goes after the last member, on a line of its own
  in a file laid out over lines.
- The written file is read back from disk through `pack.js` with signatures required and
  `ed25519.js` as the verifier. If it does not verify, the file is put back as it was and the tool
  fails.
- `--unsign` takes the `sig` out, with the comma before it, and needs no key.
- Either way the tool writes the file's carrier again with `tools/pack-carrier.js`: `NAME.pack.js` beside `NAME.pack.json`, one line that pushes the file's text onto `KW.packText`, so that a page opened from disk can load the pack ([library.md](./library.md#carriers)). Run `node tools/pack-carrier.js` yourself after any other change to a shipped pack file.

**The private key is held outside the repository**, by a private release process that runs the
tool with the variable set; it is never written to a file beside a checkout. The signature itself
is public, and the signed file is committed like any other change.

**A shipped pack edited after it was signed must be signed again or unsigned.** Its signature no
longer covers it, so every page, `dev` pages included, refuses it at the `signature` step, and
`tests/tools/sign-pack.test.js` fails until it is put right. To keep working on a signed pack
before the next signing run, take the signature off with `--unsign`: a `dev` page still reads it.

**A fork signs with a key of its own.** The engine is open and only the key is private. A fork
generates an Ed25519 key pair, puts the public half in `KEYS` under a kid of its own, keeps the
private half out of its repository, and runs the tool with `--kid` and the matching variable. To
make a key pair with Node alone:

```bash
node -e "const k = require('node:crypto').generateKeyPairSync('ed25519');
  console.log(Buffer.from(k.publicKey.export({ format: 'jwk' }).x, 'base64url').toString('base64'));
  console.log(k.privateKey.export({ type: 'pkcs8', format: 'pem' }))"
```

The first line is the public key for `KEYS`, and the rest the private key to store away. A page
built from a fork accepts only packs signed with the keys in its own table.
