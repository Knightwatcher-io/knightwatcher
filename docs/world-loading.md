# Loading a world

For contributors: how the page reads the world packs, puts their parts in place of the code's,
lists them for the settings, and falls back to the code-drawn copy of the medieval world when a
part is refused, fails to compile or throws, and how the sky set is chosen. It covers
`web/js/world.js`, the scene compiler. What
a world pack holds, and the rules it is checked by, are in [worlds.md](./worlds.md),
[scenes.md](./scenes.md) and [cast.md](./cast.md); how the knight's own packs load, in
[library.md](./library.md#on-the-page).

## KW.world

`web/js/world.js` defines `KW.world`:

| Name | Is |
|---|---|
| `compile(pack, id)` | the scene `id` of a loaded pack (a `read()` result of format 1.1) as an object with the scene interface; throws when the scene names something the compiler does not build |
| `start(texts, allowUnsigned, opts)` | reads `kw.medieval` from `texts` and puts its scenes in place, as above, each behind a guard ([When a part throws](#when-a-part-throws)), and every other world pack's parts under their long names ([Other worlds](./worlds.md#other-worlds)), with nothing placed in the decor places until `useKeep()` is called; `opts.keys` replaces `KEYS` in `read()`, for the tests only |
| `compileKind(pack, set, kind)` | the kind of device `kind` of the prop set `set` of a loaded pack, as an entry of `KW.kinds` ([The devices](./cast.md#the-devices-on-the-page)); throws when it names something the compiler does not build |
| `compileTv(pack, set)` | the television of the prop set `set` of a loaded pack (format 1.4), as `KW.tv` ([The television](./cast.md#the-television)); throws when it names something the compiler does not build |
| `compileMember(pack, id)` | the cast member `id` of a loaded pack, as an entry of `KW.cast` ([The cast](./cast.md#the-cast-on-the-page)); throws when it names something the compiler does not build |
| `status` | what the last `start` found, with any fault since, or `null` before it |
| `changes` | a count that goes up at each `start`, each part that gives way to its code copy and each decoration that throws, which tells the engine and the settings screen to paint their backdrops and pictures again ([When a part throws](#when-a-part-throws)) |
| `props` | what the last `start` found for the devices, or `null` before it |
| `tv` | what the last `start` found for the television, `{ source, set, fault }`: `pack` or `code`, the prop set `useKinds` took it from, and why it is the code's, or `null` before it |
| `cast` | what the last `start` found for the cast, or `null` before it |
| `compileWords(pack, id)`, `compileOverlay(pack, id)` | the word set or the overlay `id` of a loaded pack, compiled ([The words and the overlay](./worlds.md#the-words-and-the-overlay-on-the-page)); each throws when it names something the compiler does not build |
| `join(parts, sets, limit)` | the line a list of parts makes in a set of templates, within `limit` characters, or `null` ([worlds.md](./worlds.md#the-words-and-the-overlay-on-the-page)) |
| `catalogue()` | what is loaded, for the settings ([What the page lists for the settings](#what-the-page-lists-for-the-settings)) |
| `swatchOf(set, name)` | another pack's swatch of one of the user's sets, by its long name, or `null` |
| `useKinds(choice)` | puts each kind of device's drawing from its chosen prop set in `KW.kinds`, and in `KW.tv` the television of the set most of the kinds are chosen from, or the base world's; `devices` holds what it did |
| `tvOf(name)` | one prop set's television, or the reason it cannot give one, without touching `KW.tv` |
| `drawingOf(name, kind)` | one prop set's drawing of one kind, or the reason it cannot, without touching `KW.kinds` |
| `quietLine(parts, text, limit)`, `caption(type, parts, text)` | the quiet line and an event's caption: built from the parts in the words in use, or `text` as it is; the quiet line within `limit` characters, at most `QUIET_MAX`, whole parts dropped from the end to fit ([worlds.md](./worlds.md#the-words-and-the-overlay-on-the-page)) |
| `weatherLine(parts, limit)`, `dayLine(parts, limit)`, `serverLine(o, on, limit)` | the calm screen's three lines ([display.md](./display.md#the-calm-screen)): the weather and the day from `KW.state.calmParts`, in the page's own words, and the third line, the failed source or `NOTHING IS WATCHED` first and with Server details on (`on`) the server's parts through `quietLine`; each within `limit` characters, whole parts given up to fit |
| `PAGE_QUIET`, `PAGE_CALM`, `NOW_WORDS`, `rainWords(part)` | the page's own templates for the parts no word set words (rain, snow, sleet, a reading and a failed source; the weather now by its kind, rain likely, the wind, the date, the sun and nothing watched), the words of the weather now, and the readout's rain under a headline in those words, the `rain` part `KW.state.calmParts` gives (`RAIN 22:00`, `RAIN UNTIL 00:00`, `RAIN LIKELY`), or `''` |
| `words`, `overlay` | the word set and the overlay in use: what the last `start` found, or the one `useWords` or `useOverlay` put in use since, or `null` before it |
| `useWords(name)`, `useOverlay(name)` | put in use the word set or the overlay the settings choose: `'medieval'` for the base world's, or another pack's by its long name ([Other worlds](./worlds.md#other-worlds)) |
| `useSky(name)`, `sky` | put in use the sky set of the world the settings choose, `'medieval'` or a preset's long name, and say which: `{ source, set }`, `pack` with the set's long name, or `code` with `null` ([The sky set](#the-sky-set)) |
| `skyFell(name, e)` | what `sky.js` calls when the sky of the scene `name` throws while drawing ([When a part throws](#when-a-part-throws)) |
| `useKeep(world, entry, only, realm)`, `keep` | put in use the decorations' layout of the world the settings choose, `'medieval'` or a preset's long name, from that world's entry of the shared keep or `null` and the realm in use or `null`, and say what it is: `{ world, free, placed, knight, stores, ignored, trophies }`, with `lent` while a season is laid, or `null` before the first call; `useKeep` returns whether the layout changed ([Decorations](#decorations)) |
| `useSeason(id, from, to, name)`, `seasonsOf(world)` | put in use the season `useKeep` lays last, an id of `KW.pack.SEASONS` or `null` for none, with its first and last day as `YYYY-MM-DD` or `null` and the name the household gave a date of its own, and return whether it changed; and the seasons the world `world` lays out, in the order of `SEASONS`, none for a preset that gives none ([The season](#the-season)) |
| `useRealm(r)`, `realm` | put in use the realm's two figures as they are written, `{ total, rate }`, or `null` for the realm off, and say what the tally shows: `{ shown: { total, rate }, set }`, `set` the prop set its drawing is from, or `null` with the realm off; `useRealm` returns whether the figures shown changed ([The tally](#the-tally)) |
| `covered`, `drawLectern(x, y)`, `HANG` | whether the settings screen is open over the page, which `settings.js` sets and a trophy waiting to be hung heeds; the lectern drawn as it stands, for the Bestiary tab; and the moment a trophy is hung, in milliseconds and pixels ([page.md](./page.md#a-trophy-being-hung)) |
| `priced()` | the long name of every priced decoration (format 1.7) of the packs the last `start` loaded, the base world's first: what the realm's shop sells |
| `tallyOf(set)` | one prop set's tally compiled, `{ art, why }`: its drawing, or `null` and the reason it cannot give one |
| `decorPlaces(scene)` | the decor places of a scene as `KW.scenes` names it, from its compiled scene, each `{ kind, x, y, w, h }` with `lent: true` and `still: true` where a place of format 1.10 has them, or `null` where it draws no decorations: a code scene, a scene of a pack before 1.6 or one with no places |
| `decorationOf(long)` | the compiled decoration a long name names, `"<pack>/<decoration>"`, as the packs the last `start` loaded give it, or `null` for a name no loaded pack of format 1.6 gives, or a short name; the settings screen's Decorate page draws and names an item by it |
| `withoutDecor(fn, up)` | runs `fn` with nothing placed in any scene and no upgrade drawn, and returns what it returns, for a picture of a scene as its own pack draws it. Given `up`, an array of upgrades' long names, exactly those upgrades are drawn, whatever the realm owns, the keep puts away or waits for its moment, for the Shop's picture of one; a scene's backdrop key holds what its still layers read of them, so a picture painted for one set is not reused for another |
| `upgrades` | what is up and what waits ([Upgrades](#upgrades)): `{ up, wall, held, open, openWall }`, the long names of the upgrades up in a picture and on the wall, those waiting for their moment, oldest first, and the scenes that are bought and open in a picture and on the wall; `null` before the first `start` |
| `upgradeList()`, `upgradeOf(long)` | every upgrade the loaded packs sell, the base world's first, or the one a long name names, or `null`: each `{ long, name, scene, price, view, after, opens }`, `scene` as `KW.scenes` names it and `after` a long name or `null` |
| `upgradeDue()`, `upgradeShown(long)`, `upgradeLine(long)` | the first upgrade waiting for its moment, as `upgradeOf` gives it with its `line`, or `null`; the moment of `long` come, which the wall draws from then, returning whether it waited; and the line the caption says it in, `''` for a name that is no upgrade ([page.md](./page.md#something-new-going-up)) |
| `opened(onWall)`, `closed(name)` | the scenes that are bought and open, as `KW.scenes` names them, in the order of their upgrades, leaving out with `onWall` one whose moment is still to come; and whether `name` is a scene that is bought and not open on the wall, which the engine must not play |
| `others` | what the last `start` found of the other world packs, `{ packs, parts, faults }`, or `null` before it |
| `MEDIEVAL`, `PROPS`, `WORDS`, `OVERLAY` | `'kw.medieval'`, `'props.medieval'`, `'words.medieval'`, `'overlay.phosphor'` |
| `QUIET_MAX`, `CAPTION_MAX` | 52 and 44, the longest quiet line, each of the calm screen's lines, and caption, as the collector's |

It also defines `KW.kinds`, the drawing of each kind of device the engine draws, `KW.tv`, the
television the engine stands in a scene while something streams, and `KW.cast`, the engine's
supporting cast ([cast.md](./cast.md)).

## Where the scenes are drawn from

`main.js` calls `KW.world.start(KW.packText, allowUnsigned)` once at start-up, right after
`KW.knight.start`, with the same texts and the same rule: `allowUnsigned` is true only on a page
whose `kw-version` meta tag says `dev`. A `dev` page reads `kw.medieval` signed or not; a deployed
page reads it only when it carries a signature that verifies against a key in `KEYS`.

Each scene of `kw.medieval` is compiled. One whose id names a code scene (today every scene but
one that is bought) takes that scene's place in `KW.scenes`. It is also put under its long name, `kw.medieval/cellar`,
which is not enumerable, so the engine and the settings, which list the base world's scenes by
their short names, see the same seven scenes as before. The code scenes stay where they
are, in `js/scenes/`, and are the fallback: the medieval world keeps a copy
drawn from code, as the knight does. A scene with no code copy is drawn from the pack alone and has
no fallback: it is put under its id too, not enumerable, so it is in no list of the base world's
scenes, and is left out when the pack is not used, when it fails to
compile (`knightwatcher: the scene tavern is left out: it could not be compiled: <reason>`) and from
the frame after it throws (`... is left out: it threw while drawing: <message>`), its fault in
`status.faults` as any scene's. A scene that is bought (format 1.11) is such a scene ([Upgrades](#upgrades)).

A scene is drawn from code when:

| What happened | The line in the console |
|---|---|
| the pack was refused at a step of the checks | `knightwatcher: the scenes of kw.medieval are drawn from code: the pack kw.medieval was refused at the signature step` |
| no text among the carriers is `kw.medieval` | `...: no pack kw.medieval is loaded` |
| the pack library is not loaded | `...: the pack library is not loaded` |
| reading threw, which `read()` never should | `...: the pack kw.medieval was refused at the size step`, the reason `the pack could not be read: <message>` |
| that scene failed to compile | `knightwatcher: the scene cellar is drawn from code: it could not be compiled: <reason>` |
| the pack is loaded and gives no scene | `...: the pack kw.medieval gives none of them` |
| that scene threw while drawing, in this version of the pack ([When a part throws](#when-a-part-throws)) | `knightwatcher: the scene camp is drawn from code: it threw while drawing: <message>` |

Otherwise the line is `knightwatcher: the scenes battlement, camp, yard, cellar, smithy, house and court are drawn
from the pack kw.medieval 0.12.0, signed` (or `unsigned`), written with `console.info`; the others
are `console.warn`. The line lists the scenes drawn from the pack in the pack's order, so with the
cellar failing to compile it is `the scenes battlement, camp, yard, smithy, house and court are drawn ...`, after
the cellar's own line. Of two copies of `kw.medieval` the higher
version is used, as `gather` chooses.

The knight reads the same texts, so it reads `kw.medieval` too. The pack carries no items and
changes no look, but a refusal is the knight's to report: it goes into `KW.knight.status.refused`,
onto the settings screen's Status page under Refused packs, and to the console in the knight's own
line,
`knightwatcher: the pack kw.medieval was refused at the signature step: sig: is missing, and this page accepts only signed packs`.
So a deployed page given an unsigned copy shows that line and the scenes' line above it in the
console, which is the pair the base pack gives.

`KW.world.status` holds what `start` found:

| Field | Holds |
|---|---|
| `source` | `'pack'` when any scene is drawn from `kw.medieval`, `'code'` otherwise |
| `pack` | `{ id, version, signed }` of the pack in use, or `null` |
| `refused` | `{ id, step, reason }` when the pack was turned away, or `null` |
| `scenes` | for each scene the pack gives that the engine knows, `'pack'` or `'code'` |
| `faults` | `{ scene, reason }` for each scene that failed to compile, `{ scene, reason, step: 'draw' }` for each that threw while drawing, and `{ scene, reason, step: 'sky' }` for each whose sky threw ([When a part throws](#when-a-part-throws)) |
| `note` | the last line written to the console |

The devices are read in the same call, from the same pack: each kind of the prop set
`props.medieval` that the engine draws is compiled ([The devices](./cast.md#the-devices-on-the-page)) and takes the
code's drawing's place in `KW.kinds`. A kind the set does not give, and every kind when the pack is
refused, missing or not loaded, keeps the code's drawing from `KW.props.KINDS`; a kind nobody gives
is drawn as `box`, as before. The set's television, where it gives one, takes the place of the
code's, `KW.props.TV`, the same way. A kind that fails to compile is drawn from code, with a line of its
own, `knightwatcher: the device kind camera is drawn from code: it could not be compiled: <reason>`
(`console.warn`), written before the scenes' line, which stays the last. A television that fails
to compile or throws while drawing gives way to the code's the same way, with `knightwatcher: the
television is drawn from code: it could not be compiled: <reason>` (or `threw while drawing`),
written with the devices' lines, and its reason in `KW.world.tv.fault`. A pack whose kinds all
compile adds no line. `KW.world.props` holds what `start` found for them:

| Field | Holds |
|---|---|
| `source` | `'pack'` when any kind is drawn from the prop set, `'code'` otherwise |
| `set` | `'props.medieval'` when the pack in use gives it, or `null` |
| `kinds` | for each kind the set gives, `'pack'` or `'code'` |
| `faults` | `{ kind, reason }` for each kind that failed to compile, and `{ kind, reason, step: 'draw' }` for each that threw while drawing |

The cast is read in the same call too. Each member of the pack's cast whose id is its role, a dot
and the name of a member the engine has, as `critter.fly`, is compiled ([The cast](./cast.md#the-cast-on-the-page)) and
takes the code's member's place in `KW.cast`; a member of a name the engine does not know is not
compiled. A member that fails to compile is drawn from code, with a line of its own,
`knightwatcher: the cast member critter.fly is drawn from code: it could not be compiled:
<reason>` (`console.warn`), written after the devices' lines and before the scenes' line.
`KW.world.cast` holds what `start` found:

| Field | Holds |
|---|---|
| `source` | `'pack'` when any member is drawn from the pack's cast, `'code'` otherwise |
| `members` | for each member compiled or tried, by its id, `'pack'` or `'code'` |
| `faults` | `{ member, reason }` for each member that failed to compile, and `{ member, reason, step: 'draw' }` for each that threw while drawing |

The words and the overlay are read in the same call, the base world's by their names, the word set
`words.medieval` and the overlay `overlay.phosphor`, and another pack's put in use when the settings
choose it ([The words and the overlay](./worlds.md#the-words-and-the-overlay-on-the-page), [Other
worlds](./worlds.md#other-worlds)). With the pack refused, missing or giving neither, the page
shows the collector's own captions and server line, the calm screen's other lines in the page's own
words, and keeps the colours and the font `display.css`
writes out, which are the overlay's own; that adds no line of its own. One that fails to compile is
left out the same way, with a line, `knightwatcher: the words are the collector's: the word set
words.medieval could not be compiled: <reason>` or `knightwatcher: the overlay is drawn from code:
the overlay overlay.phosphor could not be compiled: <reason>` (`console.warn`), written after the
cast's lines and before the scenes' line. `KW.world.words` and `KW.world.overlay` hold what `start`
found:

| Field | Holds |
|---|---|
| `words.source` | `'pack'` when the word set is in use, `'code'` otherwise |
| `words.set` | `'words.medieval'` when it is in use, or `null` |
| `words.name`, `words.watcher`, `words.labels` | the set's name, its watcher and its labels as written, each `null` without it; the settings screen and the engine's note read the labels ([worlds.md](./worlds.md#the-words-and-the-overlay-on-the-page)) |
| `words.quiet`, `words.captions` | its templates for each part of the quiet line and for each event type, or `null` |
| `words.faults` | `{ set, reason }` when the set failed to compile, and `{ set, reason, step: 'draw' }` when it threw while filling |
| `overlay.source` | `'pack'` when the overlay is in use, `'code'` otherwise |
| `overlay.id`, `overlay.name`, `overlay.font` | `'overlay.phosphor'`, its name and its font's id, each `null` without it |
| `overlay.props` | the CSS custom properties `main.js` sets on the display, `{}` without it |
| `overlay.faults` | `{ overlay, reason }` when it failed to compile |

The court draws its monarch from `KW.cast.patrons`, from the pack and from code alike, so on a page
that reads the pack the monarchs come from the pack's patrons even where the court itself is drawn
from code.

`start` puts the code scenes, the code's devices and the code's cast back before it reads, and
leaves the words and the overlay out, so a second call starts afresh, and writes its lines again.
`main.js` calls it a second time once the downloaded packs have come ([Downloaded
world packs](#downloaded-world-packs)). The admin page starts the world as a wall does, after the
knight and with the same rule, and so draws its previews of the scenes, the devices in them and the
monarchs from the pack ([display.md](./display.md#the-admin-page)).

## When a part throws

A compiled part should never throw while it is drawn: the checks and the compiler see to that. One
that does anyway is caught for that frame, and from the next frame that part alone is drawn from
its code copy, while the rest of the pack stays in use, as when a part fails to compile. The fallback
is a part at a time rather than the whole pack. It mirrors rule 4 of the knight's
([library.md](./library.md#when-packs-fail)):

| Part | Caught in | From the next frame | The line in the console (`console.warn`) |
|---|---|---|---|
| a scene | `paint`, `draw`, `over`, `act`, `key`, `wallAt` and `drawn` | the code scene, under its short name and its long one | `knightwatcher: the scene camp is drawn from code: it threw while drawing: <message>` |
| a kind of the medieval prop set | `draw`, its still and moving parts | the code's drawing of that kind, in `KW.kinds` again through `useKinds()` | `knightwatcher: the device kind pi is drawn from code: it threw while drawing: <message>` |
| a kind of another prop set | the same | the base world's drawing of that kind | `knightwatcher: the device kind camera of the prop set kw.example/props.neon is drawn from the base world's: it threw while drawing: <message>` |
| a member of the cast | a critter's `draw` and `dead`, a patron's `draw` and `mouth`, a foe's or a pet's `pose` | the code's member | `knightwatcher: the cast member critter.fly is drawn from code: it threw while drawing: <message>` |
| the word set | the filling of its templates (`quietLine`, `caption`) | the collector's own words | `knightwatcher: the words are the collector's: the word set words.medieval threw while filling: <message>` |
| the sky of a scene | `sky.js`'s calls in the engine's frame: the sky, the backdrop, what lies behind the knight, the shadows, the figures and the near weather | no sky, weather or shadows for that scene, the scene and the knight drawn as ever, until `KW.world.changes` next moves | `knightwatcher: the sky of the scene camp is not drawn: it threw while drawing: <message>` |
| a stage | the drawing of one of its creatures | that stage not played, in any light, until the world starts again with another version of the pack; its scene and the knight drawn as ever | `knightwatcher: the stage of disk_full in the scene cellar is not played: it threw while drawing: <message>` |
| a decoration | `drawDecoration`, for its still part in the backdrop and its moving part in the frame | that decoration not drawn, in any scene, until the world starts again; its scene, the other decorations and the knight drawn as ever | `knightwatcher: the decoration kw.medieval/lantern is not drawn: it threw while drawing: <message>` |

On the call that throws, a drawing draws no more, and a call whose result the engine uses (a
scene's key or the foe's wall, a pose's canvas, a line of words) gives the code copy's. The fault
goes into the part's `faults` with `step: 'draw'` and the reason `the scene camp threw while
drawing: <message>` (`the device kind pi`, `the cast member critter.fly`, `the word set
words.medieval threw while filling`), its source becomes `'code'`, and `source` follows: `'pack'`
while any other part of its kind is still drawn from the pack. A kind of another prop set goes into
`KW.world.devices.faults` as `{ kind, set, reason: 'it threw while drawing: <message>', step: 'draw' }`.
A scene's sky goes into `status.faults` as `{ scene, reason, step: 'sky' }`, the reason `the sky
of the scene camp threw while drawing: <message>`, and turns the sky off for that scene alone,
whichever copy of the scene is drawn. A decoration goes into `status.faults` as `{ scene,
decoration, reason, step: 'decor' }`, the reason `the decoration kw.medieval/lantern threw while
drawing: <message>`, once however many scenes it is placed in. It is drawn outside its scene's
guard and in a `try` of its own, so it never sends its scene to the code copy, and the alpha is put
back to 1 after it throws. A stage goes into `status.faults` as `{ scene, stage, reason, step:
'stage' }`, `stage` the condition. The line is written once, and `status.note` takes it. The message is cut to 120 characters, in
the reason as in the line. Nothing is drawn on the wall about it: the settings screen's status page
lists it under Fallbacks, "Camp: drawn from code. The scene camp threw while drawing: ...", and the
console has the line.

`start()` puts each part in place behind a guard, a copy of it whose functions note the part being
drawn while they run, and whose values read through a getter, such as a scene's `cost`, stay
getters; a held copy (the goblin the engine keeps for its event, the foe's wall it
climbs over) is drawn from the code copy once the part has given way. A throw is put down to the
part only when it comes from the part's own drawing. What a part asks of the engine runs outside
it: the devices a scene's `things` mark draws, the gear at rest and the hot tip, the sleeper and
the Zs, the patron and its speech bubble, the engine's lamp and the lamps' loop. A throw there, or
anywhere else in the engine's own drawing, is not put down to the pack, marks nothing and goes on
as it always has, and so does a throw from a part already on code. A part that throws while it
paints a canvas of its own (a pose, a lamp) has the drawing context it was called with put back, at
an alpha of 1.

A backdrop a part painted, or was painting when it threw, is painted again: `KW.world.changes` goes
up at each `start()` and each part that gives way, and the engine paints its backdrop again when it
changes, as it does when the key changes, counting from before the painting so that a part that
throws while painting is caught too. The settings screen's and the admin page's pictures of the
scenes and the monarchs are kept by a key that holds it too. A device's canvas is kept by its
drawing's `from`, so the code's drawing never shares one with the pack's.

A part stays on code until the page is loaded again. `start()` again keeps it there while the same
version of the pack is in use, with its fault in the status and its line written again; a different
version of the pack, a downloaded one of a higher version among them, is tried afresh. A part of an
earlier `start()` that throws in a held copy gives way to code without touching what the world now
holds. A decoration is the exception: one that threw is drawn again after the next `start()`, and
is left out again if it throws again.

## The sky set

The sky set in use is the chosen world's ([worlds.md](./worlds.md#format-15)). Whenever `main.js`
applies the settings it calls `KW.world.useSky()` with the world they resolve to. A preset of
another pack that names a `sky` puts that set in use, from its own pack or, by a long name, from
`kw.medieval` or another loaded pack. Otherwise (the preset names none, its pack is of a format
before 1.5, or the set it names is not loaded) the base world's is used, `kw.medieval/sky.medieval`,
which `world.medieval` names. Where `kw.medieval` is not loaded, was refused, or gives no sky set,
the code's copy of `sky.medieval` in `sky.js` stands in, and `KW.world.sky` is `{ source: 'code',
set: null }`. A sky set is plain data the pack library has checked, so nothing of it compiles or can
fail to: a pack refused at any step gives no set at all. The set goes to `KW.sky.use()`, which
forgets every canvas painted for another. `start()` puts the base world's set in use again. The
status page does not list the sky set.

A page without `sky.js` draws no sky, weather or shadows, whatever the packs give: every scene is
drawn by its own layers alone, and the engine is given no `input.sky`. The pack library then
costs a scene by its own layers alone ([worlds.md](./worlds.md#costs-and-limits)).

## Decorations

A scene of format 1.6 draws the decorations the layout in use places in its decor places
([scenes.md](./scenes.md#how-a-scene-compiles)). The layout is `world.js`'s. `start()` places
nothing, and whenever `main.js` applies the settings it calls `KW.world.useKeep(world, entry,
only)` beside `useSky()`, with the world they resolve to (`'medieval'` or a preset's long name) and
that world's entry of the shared keep, `{ placed, away }`, where the store holds one, or `null`.
`placed` gives the owner's placements as `{ <scene>: { <place>: <pack>/<decoration> } }`, a scene
named as `KW.scenes` holds it (`camp`, or `<pack>/<scene>` for another pack's), and `away` the
placements the owner has put away, the world's default's and the knight's alike. The fourth argument
is the realm in use, as `KW.state.realmOf` gives it (state.json's `realm`, or the demo's, with the
address's `rp=`, `ro=` and `rk=` over it), or `null`.

What the world owns is its preset's `keep.free` and what the realm owns: `realm.owned`, bought in any
world, or, while the realm is on and open, every priced decoration loaded (`priced()`). With the
realm off (`on` false) `realm.owned` and `realm.knight` count as they do with it on, so what was
bought stays drawn; `open` does not, so an item that was free to place and never bought goes.
A trophy (format 1.9) is the world's once its milestone is in `realm.trophies`, with the realm on or
off. `useKeep` works out what each scene draws in five passes:

1. **The owner's placements**, from `placed`, each decoration once.
2. **The knight's placements**, from `realm.knight[world]`, each skipped as `under owner` where the
   owner placed that decoration anywhere, put it away, or took the place.
3. **The trophies** that hang by themselves ([The trophies](#the-trophies)).
4. **The world's default**, its preset's `keep.layout` ([Format 1.6](./worlds.md#format-16)), in
   each place still empty, leaving out a decoration placed already or named in `away`.
5. **The season** in use, where the world's preset lays it out ([The season](#the-season)), in each
   place still empty.

A placement is taken only if it passes each of these checks, in this order. One that fails goes into
`KW.world.keep.ignored` as `{ scene, place, decoration, reason }` and stays in the keep, so a pack
that comes back brings it back:

| Reason | When |
|---|---|
| `no such scene` | the scene is not in `KW.scenes`, or is a scene of `kw.medieval` named by its long name |
| `the scene has no such place` | the scene draws no decorations, or has no place of that name |
| `no pack the page has loaded gives it` | the decoration's pack is not loaded, is of a format before 1.6, or has no such decoration |
| `it is not earned` | it is a trophy whose milestone the household has not earned |
| `the world does not own it` | it is not in the world's `keep.free`, and the realm does not own it; or it is lent (format 1.10), which no one owns |
| `it does not fit the place` | its kinds or its box do not fit the place, or from format 1.10 it is not lent and the place is, or it moves and the place is still (`fitsPlace`) |
| `it is placed already` | an owner's second placement of one decoration, or a knight's of one the knight placed already |
| `under owner` | a knight's placement of a decoration the owner placed or put away, or in a place the owner took |

A knight's placement left out carries `by: 'knight'` as well, and one of the season's `by: 'season'`.

A world whose preset no loaded pack gives is the base world, as for the sky set, and then the entry
given for the other world is not used. `KW.world.keep` holds the result: `world`, `free` (the long
names the world's preset gives), `placed`, `knight` (the knight's placements taken, each `{ scene,
place, decoration }`), `stores` (the owned names placed nowhere: what the realm bought, newest first,
then `free`'s in its order), `ignored` and `trophies`
([The trophies](#the-trophies)), and `lent` while a season is laid ([The season](#the-season));
`placed` holds the trophies that hang and the season's items, and `stores` lists neither.
`useKeep` returns whether what is drawn changed. The engine needs no word of it, since
each scene's key holds its placements and a new key paints the backdrop again. A trophy earned while
the page is open is in `placed` at once and is drawn once it has been hung in front of the household
([page.md](./page.md#a-trophy-being-hung)).

`only` true takes `placed` as the whole layout, with no default under it (the season still lays
in the places it leaves empty, which `sn=none` turns off), and lets a decoration be placed in more
than one place. The address's `dc=` passes it, so that a screenshot can show any set
([shots.md](./shots.md#the-decorations)): `dc=none` places nothing, and
`dc=<scene>.<place>:<decoration>`, separated by commas, places exactly those, a decoration named by
its long name or by its id in the pack of the world in use. An item without a scene, a place and a
decoration is left out, with the line `knightwatcher: dc=camp:horn is ignored: it is not
<scene>.<place>:<decoration>`. The first `dc=` in the address is the one read.

Decorations have no code copy. A scene drawn from code, because the pack was refused or the scene
threw, shows none ([Two copies, held equal](#two-copies-held-equal)).

## The season

A world's preset of format 1.10 may give `seasons`: for each season it lays out, under an id of 1 to
24 lowercase letters, `{ layout }`, its lent decorations by scene and place, written as
`keep.layout` is, one decoration in as many places as it names ([worlds.md](./worlds.md)). The page
lays those of `KW.pack.SEASONS` alone, the collector's eleven, whatever else the preset gives. A
lent decoration is never sold, owned, stored or earned, and a lent decor place takes lent
decorations alone, a still one only those with no moving part (`fitsPlace`). Each compiled scene
keeps both marks on its places, so the layout and the settings screen's Decorate page ask
`fitsPlace` of the place as the pack gives it.

Which season is on is not the world's. Whenever `main.js` applies the settings it works it out and
calls `KW.world.useSeason(id, from, to, name)` before `useKeep()`:

- in live mode, the state file's `seasons` as `KW.state.map` reads it ([state.md](./state.md));
- in the demo and from disk, where there is no collector, the seasons on at the page's date by the
  collector's own rule (`KW.state.seasonsOn`, through `KW.demo.seasons`): the date of the sky's
  clock, so that `t=` alone stands at 3 December 2026, inside Midwinter, and `tod=` moves it;
- while the page waits for its first state file, none;
- with the address's `sn=` ([display.md](./display.md#the-address)), that season in place of any of
  these, in every mode, with the dates of the one about the page's date (`KW.state.seasonAbout`), the
  anniversary and a date of the household's being that day alone, or none for `sn=none`.

Of those on, the first whose own switch is on (`season_<id>` of the display's settings, `oc=`) and
that the world in use lays out (`seasonsOf(world)`) is laid, so a season switched off gives way to the
next on that day. None is laid while the display's `seasons` setting is off (`se=off`). A world whose preset gives no seasons shows none,
and a scene of another world, or a scene drawn from code, takes nothing of the season, as it takes
nothing of the default layout.

`useKeep` lays the season last, after the owner's placements, the knight's, the trophies and the
world's default, each of its placements in its place while that place is still empty, under `dc=`
too. It does not ask whether the world owns the decoration. A place taken already is passed over, as
the default's are, and a placement the page cannot use for another reason of the table above (the
scene draws no decorations or lacks the place, no loaded pack gives the decoration, it does not fit)
goes into `ignored` with `by: 'season'`. A lent place takes nothing of the first four passes, so
the season's item always shows there. `KW.world.keep.lent` is `{ season, from, to, placed }`, the
season laid with its first and last day and what it placed, `{ <scene>: { <place>: <long name> } }`;
for a date of the household's own it has `name` too, what the household calls it. It is left out of
`keep` while no season is laid, so that a page with none keeps exactly what it
kept before the seasons.

A change of season is a change of what is placed, so the key of every scene it touches changes and
each backdrop is painted again, as for any other change of the layout ([page.md](./page.md#the-still-layers)).
`main.js` takes it up through its settings alone: at the first state file after the collector's
midnight, within a second of the page's own midnight in the demo, and at once when the setting
changes, with no reload. It never calls `E.invalidate()` for it, which would forget the backdrop
the sky library keeps on screen while the new one is painted and paint the new one whole in one
frame.

## The trophies

The trophies hang in the trophy places of the world in use, which one scene of a pack may have. The
collector says which milestones are earned and when, in `realm.trophies`, oldest first, and nothing
about places. `KW.world.trophiesHung(list, places, entry)` works them out, from the trophies earned,
the scene's places and the owner's entry of the keep:

1. The owner's placements stand first, as for any decoration, and a trophy in `away` hangs nowhere.
2. Then each trophy the owner neither placed nor put away, in the order earned: the first goes to the
   scene's first place, the second to its second, and so on while that place is free. Any other goes
   to the first free trophy place, and with none free it stays in the stores.

So the first six earned hang, one to a place, and a trophy's place follows from those earned before it
and from the owner's entry. A new one moves none of the others, and a seventh hangs only where the
owner has left a place empty.

`KW.world.trophyOf(milestone, world)` names the decoration drawn for a milestone in a world: that
world's own pack's, or the medieval world's where it has none, or `null`. A trophy is the same trophy
whichever pack draws it, so one put away in one drawing stays away in the other.
`KW.world.keep.trophies` is `{ scene, hung, stores }`: the scene with the places, or `null` in a world
without them, `<place>: <long name>` of those that hang by themselves or by the owner, and the long
names of those earned that hang nowhere, newest first. Trophies count as owned with the realm off,
since what is earned stays where it hangs. Under `dc=` none hang but those it names. A trophy whose
milestone is not in `realm.trophies`, after a restore say, comes down with the reason above and leaves
its place free.

While the collector cannot use the realm file (`realm.problem`, [state.md](./state.md)) it writes no
trophies, so none hangs, and one the owner placed is passed over as not earned. The owner's entry is
in the settings and is kept: once the file can be used again, each trophy it gives hangs where it did.

## Upgrades

A pack of format 1.11 sells upgrades ([packs.md](./packs.md#upgrades-in-format-111)): more drawing in
a scene that exists, in the layers that wait on one (`own:<upgrade>`,
[scenes.md](./scenes.md#layers-that-wait-on-an-upgrade)), or, for one that opens its scene, the scene
itself. What is owned reaches the page as decorations' does: `useKeep(world, entry, only, realm)`
hears it each time `main.js` applies the settings and each state file that changes the realm, and
works out what is up. An upgrade is up while a loaded pack sells it, the realm owns it
(`realm.owned`, with the realm on or off, or every one while the realm is on and open) and the
world's entry of the keep has not put it away (its long name in `away`, the same list the decorations
use). `own:<upgrade>` holds while that upgrade is up, never inside `withoutDecor(fn)`, and inside `withoutDecor(fn, up)` exactly for the names in `up`. With
the palisade and the stone wall both up, the wall shows; put the wall away and the palisade is back.

The backdrop's key holds one character for each predicate the still layers name, `own:` among them, so
a different mix paints the backdrop again and an equal one does not, and `useKeep` returns whether
what is up changed, beside the placements. Nothing tells the engine, and `main.js` calls no
`E.invalidate()` for it: `sky.js` paints the new backdrop in slices while the old one stays on screen
([page.md](./page.md#the-still-layers)). With nothing owned a scene makes the calls it made before
1.11, which is how the stored records hold a scene whose still layer is split round an upgrade's
layer.

An upgrade bought while the page is open waits for its moment ([page.md](./page.md#something-new-going-up)).
New is what the realm owns that it did not when `useKeep` last heard it, in the order bought, and that
is up; it joins a queue, and until its moment the wall draws its scene without it, while a picture of
the scene (the settings screen's, `s.picture`) has it. Nothing is new the first time a realm with
`owned` is heard, after a restore or a reset (a `realm.admin` whose id is not the last one heard; a file with no
`admin` says nothing of one), or with
`t=` frozen, when the queue is emptied. One put away while it waits leaves the queue, and brought back
it is up at once. `upgradeDue()` gives the first of the queue with its line, and `upgradeShown(long)`
draws it from then. `KW.world.upgrades` says what is up and what waits.

**A scene that is bought.** Only a scene with no code copy is bought on the page: an upgrade with
`opens` that names a scene with a code copy opens nothing, and that scene is never closed. The scene
an upgrade with `opens` opens is compiled from the pack alone
([Where the scenes are drawn from](#where-the-scenes-are-drawn-from)) and put in `KW.scenes` under its
id and its long name, neither enumerable, so it is in no list of the base world's scenes and the
engine plays it only by name. It is open while its upgrade is up, and open on the wall once that
upgrade's moment has come: `opened(true)` lists it then, and `closed(name)` is true for it before.
`main.js` adds each scene open on the wall to the end of the rotation, takes one that is closed out of
the rotation and out of the scenes chosen for the conditions, and plays it for `is=` only while it is
open ([page.md](./page.md#the-engines-input)). `opened()` without `onWall` also gives one whose moment
is still to come, as a picture of it shows it, for the settings screen. A scene drawn from code shows no upgrade, as it shows
no decoration, and a scene that is bought has no code copy: without the pack it is never open.

## The tally

A scene of format 1.8 with a `realm` shows the tally while the realm is on
([scenes.md](./scenes.md#how-a-scene-compiles)). Whenever `main.js` applies the settings, and on
each new state file, it calls `KW.world.useRealm(r)`, with the purse as `KW.state.tallyCount` writes
it and the rate as the collector wrote it (`realm.ledger.rate`), or with `null` when the realm is
off, missing or has no purse; then `useKeep` with the realm, on or off, when what is owned or placed
by the knight changed. `tallyCount` writes a purse up to 99,999 in full, with its comma, and a
larger one short: `240k`, `1.4M`, `100M`.

The first figures show at once. After that they change at most once a minute of the page's clock, up
or down, to the latest the collector has written, and the change is nothing more than new figures on
the slate. While a warning or a critical condition shows they hold, and when it clears they catch up
at once if the minute is over. With time frozen every figure shows as it is given.
`KW.world.realm.shown` is what the tally shows now, which the settings screen's pictures are keyed
by. The drawing is the prop set's that `useKinds` chose, or the base world's.

The tally has no code copy, as decorations have none: a scene drawn from code shows none, and
neither does any scene when no loaded prop set draws one. A tally that throws while drawing is not
drawn again until the world starts again; the status gains a fault with the step `tally`, and the
line `knightwatcher: the tally is not drawn: it threw while drawing: ...` is written once.

The lectern of a scene of format 1.9 comes and goes with the tally, so it is gone too while the tally
has no figures. `useRealm` takes `met` beside the
figures, how many of the six creatures the household has met, or `null` when the collector writes no
bestiary, and then there is no lectern. `KW.world.realm.met` is what the book shows. It changes at
once, since a creature is met six times in a household's life. One that throws is left out with the
step `lectern` and a line of its own.

## Downloaded world packs

Served over HTTP, `main.js` fetches the downloaded packs in `data/packs/`, once at
load, with `KW.knight.fetchPacks(fetch)`, and hands them to `KW.knight.add()`
([library.md](./library.md#downloaded-packs)). When any pack came, it starts the world again at once,
`KW.world.start(KW.packText.concat(<the downloaded texts>), ownVersion === 'dev')`, with every
text, those the page ships with first, and then sets the overlay's properties again (taking off
any the overlay no longer sets), chooses each kind's prop set again and paints its backdrops again.
The switch is at once, rather than at the next scene or by holding the first
frame. Only a fetch that brought nothing, or refusals alone, leaves the world as it started.

The same rules hold as for the packs that ship with the page:

- **The signature.** A deployed page reads only signed packs, and a `dev` page unsigned ones too.
- **Two copies of one pack.** A downloaded `kw.medieval` takes the place of the shipped one only
  when its version is higher, as `gather` chooses; one of the same or a lower version is passed
  over.
- **Presets and prop sets.** A downloaded pack that holds presets or prop sets joins the others
  `KW.world` keeps, and `catalogue()` lists it for the settings.
- **Refusals.** A refused downloaded world pack is the knight's to report, as for the packs that ship
  with the page: the knight reads the same texts, writes one line for it and lists it in
  `KW.knight.status.refused` with its file's name. The world writes nothing about it, unless it
  leaves no `kw.medieval` at all, when the scenes' line says the pack was refused at that step.

The admin page does the same from `admin/`: it fetches `../data/packs/`, beside the walls, with
`KW.knight.fetchPacks(fetch, '../')`, adds what came to the knight and starts the world again with
every text ([display.md](./display.md#the-admin-page)).

## What the page lists for the settings

`start()` reads every pack among the texts but the base pack, which the knight reads, with the same
rule for signatures. Besides kw.medieval, it keeps every pack read cleanly, for its presets, prop
sets, scenes, cast, words, overlays, bodies, swatches and items; a refusal of one of them is the
knight's to report, as it reads the same texts. Today the page
ships no other world pack; one placed in `data/packs/` joins them when the world
starts again with it ([Downloaded world packs](./world-loading.md#downloaded-world-packs)). `catalogue()` lists for
the settings what is loaded:

- `worlds`: each preset by the name the settings use, `medieval` for `world.medieval` and
  `<pack>/<id>` for any other, with its display name, its pack, its card's scene, the preset as the
  library read it, and the labels of its word set (`The knight`, `The monarch`, `The cat` for the
  settings screen's pages);
- `sets`: each prop set by name, `medieval` for `props.medieval` and `<pack>/<id>` otherwise, with its
  display name and the kinds it draws;
- `scenes`: kw.medieval's scenes by their long names, `kw.medieval/camp`, each with its `can`,
  whether it is quiet, and the events it hosts (`hosts`);
- `names`: each long name of kw.medieval's parts and the short name it stands for:
  `kw.medieval/world.medieval` for `medieval`, `kw.medieval/patron.b` for `b`,
  `kw.medieval/foe.goblin`, `kw.medieval/critter.fly`, `kw.medieval/pet.cat` for `cat`, `kw.medieval/props.medieval`,
  `kw.medieval/overlay.phosphor`, `kw.medieval/words.medieval` and each scene's long name;
- `homes` and `quiet`: the base world's scene for each condition and its quiet scenes, from
  `world.medieval`;
- for every other pack ([Other worlds](./worlds.md#other-worlds)): in `scenes` and `names.scene` each of its
  scenes in use by its long name, standing for itself, and in `names` each member of its cast in
  use (patrons under `monarch`), each word set and each overlay the same way; `builds`, each body
  by its long name with its name; `swatches`, for each of the user's sets, each swatch by its long
  name with its name; `items`, each item by its long name with its slot; and `titles`, the name of
  each of these parts and of each prop set, which the settings screen shows. For the screen's rows
  it also gives `coats`, each pet in use by its long name with its coats, each `"<pack>/<coat>"` and
  its name; `binds`, each patron in use with the sets it binds (`skin`, `hair`, `robe`, or none, for
  a patron drawn in its own colours); and `gear`, each item with its `grip` (`'one'`, `'two'`, or
  null for an item that is not a weapon), whether it has a plume mount (`plume`) and whether it has
  a rest view (`rest`).

`swatchOf(set, name)` gives the entries of another pack's swatch of one of the user's sets by its
long name, or null: the settings take the patron's skin, hair and robe from it when
`monarch_skin`, `monarch_hair` or `monarch_robe` names one ([page.md](./page.md#the-engines-input)).

Every other world pack's scenes, cast, words and overlay are drawn too, under their long names, and
`catalogue()` lists them: see [Other worlds](./worlds.md#other-worlds).

**The devices per kind.** The prop set `props` names draws every kind; `[look.devices]` names a set
for one kind over it. `useKinds(choice)`, given `{ pi: name, camera: name, ... }` as the settings
resolve it, puts in `KW.kinds` each kind's drawing from its set, compiled the first time it is asked
for and kept. A kind left out, or named `medieval`, takes the base world's drawing: the medieval
set's, or the code's where that kind failed to compile. A kind whose set is not loaded, does not draw
that kind, or fails to compile takes the base world's too, and `KW.world.devices`, `{ choice, kinds,
faults }`, says where each kind is drawn from and lists each fault as `{ kind, set, reason }`: `the
prop set kw.example/props.neon does not draw it`. A kind no set draws at all, which only a kind the
contract does not know can be, is drawn as `box` by the engine. `start()` ends with every kind from
the base world, and `main.js` calls `useKinds()` whenever the settings change the choice. A compiled
kind's `from` names its pack and the compile, so the engine's still-part canvases keep one set's
drawing apart from another's. `drawingOf(name, kind)` gives one set's drawing of one kind, or the
reason it cannot, without touching `KW.kinds`: the settings screen draws its device rows from it
([display.md](./display.md#the-settings-screen)).

## Two copies, held equal

Each converted scene is drawn by two copies: its code in `js/scenes/`, the fallback, and its data in
`kw.medieval`. They must draw the same thing, and the tests hold them to it:

- `tests/web/scenes.test.js` draws every scene `kw.medieval` gives a second time, compiled from the
  pack, in every recorded state at 960 by 600, 1400 by 600 and 960 by 720, against the same stored
  records the code scene is held to. The records were stored from code, and only from code; the pack's
  copy is never stored.
- The backdrop's key is not in the records, so the same test checks that the compiled scene's key
  tells the recorded states apart exactly as the code scene's does: two states share a key from the
  pack when, and only when, they share it from code. The keys themselves may differ. The check walks
  every scene the pack gives, so each later scene comes under it as it is added.
- The same test checks that the compiled scene gives the code scene's interface: the same spot,
  places, rests, rounds, `can`, weapon and helmet, `outdoors`, `foeZone`, `crate`, the `target` a
  shot aims at, and the `sky`, `light` and `ground` of format 1.5, and the same parts drawn,
  `wallAt` and `struck` among them. A compiled scene of format 1.6 also gives its `decor`, and one
  of format 1.8 its `tally`, and one of 1.9 its `lectern` and its `stages`, none of which a code scene
  has. Its recorded states include the sky's phases other than night
  in every scene with a sky, and the camp at night in weather that is not fair.
- The tally is pack data only too, and with the realm off a compiled scene keys, paints and draws
  exactly as one without it, so the records hold; `tests/web/format-1.8.test.js` holds a scene to its
  calls with the realm off and on.
- Decorations are pack data only, with no code copy: the code scenes in `js/scenes/` draw none. A
  compiled scene with nothing placed gives the same calls, key and cost as before, and nothing is
  placed until `useKeep()` is called, so the records above hold as they are.
  `tests/web/world-scenes.test.js` draws the scenes with decorations placed, under the default
  layout and with every place filled, and holds each call to what `drawDecoration` draws: the still
  parts after the last still layer, the moving parts first in the frame, the key and the cost; and
  under `dc=none` and inside `withoutDecor()` it holds every scene to its calls with nothing placed.
  `tests/web/world-seasons.test.js` holds a pack of format 1.10 with no season laid, or one it does
  not lay out, to the calls, keys and costs of the pack of 1.9 it was made from.
  `tests/web/world-upgrades.test.js` holds a pack of format 1.11 with nothing owned, or everything
  owned and put away, to the calls of the pack of 1.10 it was made from, the yard's still layer split
  round the palisade's and the wall's among them, and inside `withoutDecor()` with everything up.
- `tests/web/sky.test.js` holds the code's copy of the sky set, `sky.medieval` in `sky.js`, equal
  to the pack's, value for value, and draws every scene through every phase and weather from code
  and from the pack within the same frame budget.
- An act changes the knight's pose and the drawing from one moment to the next, and the target's
  keeps the time of its last blow from one frame for the next, so `tests/web/world-scenes.test.js`
  also runs every scene of the pack that has a `target`, an `anvil`, a `bed`, a `screen` or a `seat`
  frame by frame beside its code scene, and compares every call (`over`'s among them), every change
  to the knight's pose, after the act and after the draw, `strike` and the knight's move off its
  spot, `s.dx`: the target's every 10 ms through two training rounds while all is quiet
  and while the CPU runs hot, the smithy's every 10 ms through the whole quench while all is quiet,
  five blows of the hammer while updating, at the spot and at x 300, and ten pumps of the bellows
  while the CPU runs hot, and every 50 ms for six seconds with a device down and, for the target and
  the bellows alike, under strain short of memory, the knight bloated,
  and the house's every 10 ms for 8.4 seconds asleep at night,
  sick in bed, with the television on while streaming and with it off while all is quiet, and the
  court's every 10 ms for 12.8 seconds, two rounds of its talk, while a shell is open and while all
  is quiet.
- `tests/web/knight.test.js` draws the house and the smithy from code with the knight's gear at
  rest, and `tests/web/world-knight.test.js` runs its checks on the two from the pack: the house
  painted with the television on and off and drawn asleep, unwell, with the helmet off and on, and
  the smithy painted at two spots and drawn at two moments, against the knight's stored records,
  with the knight from code and from the base pack; the same calls as the code scenes in the base
  pack's other looks (the arming sword and the shield, Broad and Slim); the backdrop keys, which
  name the gear; the rests, places and rounds; the pegs under the arming sword's blade; no hot tip
  for a weapon without a blade; and no shield on the wall when its rest view does not fit there.
- The records sample five moments, which cannot pin down where a blink starts and stops, so
  `tests/web/world.test.js` draws the battlement's sparks every 25 ms over four seconds, and at the
  edges of the blink, against the code's `Math.floor(t / 150) % 3 === 0`, and compares `wallAt`
  with the code scene's at every whole x from -1 200 to 2 400.
- `tests/web/world-scenes.test.js` runs the checks of `foe.test.js` and `places.test.js` that depend
  on a scene on each scene the pack gives, compiled from it, with the goblin from the pack's cast:
  the goblin's way in and where it stands in every scene that hosts a foe, and the places of the devices on the grid and clear of each other. It also holds the foe's
  whole plan in a scene from the pack, for every weapon and build, at every patrol spot and every
  contact spot, to the plan in the code scene with the code's goblin (the hit and the blade against
  it are taken in `foe.test.js` alone), and each scene's `quiet` and `hosts` to the
  engine's and the settings' lists. The two older files draw the code scenes and stay as they are.
- `tests/web/world-cast.test.js` draws the fly from the pack's cast beside the code's, both frames
  and what falls, at whole and fractional points, and runs the engine's frames every 20 ms for 4.6
  seconds while six flies fly in, hover, are swatted and fall, once with the cast from the pack and
  once from code, comparing every call of every frame. It holds the goblin from the pack to the
  code's: its measures, each pose's canvas call for call, painted once, and the engine's frames every
  20 ms through the whole event at the battlement and at the camp, the goblin's canvases written out
  call by call. It draws each monarch from the pack beside the code's, its still parts and its mouth
  shut and open, in every skin with every hair (as drawn among them) and the robe turning through
  every choice, and in every robe alone, 165 looks call for call; checks that the brows come out by
  contrast both ways; and that the court draws the patron `KW.cast` gives and keys its backdrop on
  where the patron comes from. It checks too where the cast is drawn from on a `dev` and a deployed
  page, a page without the compiler, that the engine plays the foe `KW.cast` gives with the exit it
  names, a member that fails to compile and one the engine does not know, and what the compiler
  refuses in the cast. `tests/web/scenes.test.js` draws the pack's fly and the goblin's six poses
  against the stored records of the code's, `cast.json`, and the court from the pack, with its
  monarchs from the pack's patrons, against `court.json`, all 288 of them.
- `tests/web/world-props.test.js` draws every kind of device from the prop set beside the code's
  drawing of it, through the engine's `KW.devices`, in every place of every scene (the court's among
  them), up and gone, with and without its question mark, at seven moments, 13 720 drawings compared
  call for call; each kind's still and moving parts drawn alone in every place; and the moving parts
  every 25 ms through two of the up loop and three of the down one. It checks too where the devices
  are drawn from on a `dev` and a deployed page, a kind that fails to compile, a page started again
  from code, the pie's lamp's canvases painted once with the lit drawing over the dark one, and what
  the compiler refuses in a prop. `tests/web/scenes.test.js` draws the scenes from the pack with the
  devices from it too, against the records stored from code.
- The words and the overlay have no copy in code to hold equal: without them the page shows the
  collector's text, and `display.css` writes out the overlay's colours as its fallback.
  `tests/web/world-words.test.js` holds the two together, each property the overlay sets against
  the fallback `display.css` gives it, and checks that `display.css` writes no colour of the overlay
  but through them. It checks the joining rule (the first template with its values, the last part
  shortened, then dropped, the first cut at the limit with the ellipsis, 52 and 44 at their edges,
  code points and white space, a missing value or kind, no parts and no words), each caption and the
  quiet line from the medieval words, that `main.js` writes them with `textContent`, where the words
  and the overlay come from on a `dev` and a deployed page, one of them failing to compile, what
  `compileOverlay` refuses, the demo's parts, texts and lines, and the calm screen's words: every
  code by day and by night, the wind, the end of a spell, rain likely and the next spell, each from
  a collector with no spells too, and what each line gives up at 52, 50, 41 and 35 characters, the
  failed source kept.
- `tests/web/world-loading.test.js` holds loading and failure, as `tests/web/loading.test.js` does
  for the base pack: a page without `kw.medieval` drawing every scene, device and member of the cast
  from code without a throw; the pack refused unsigned on a deployed page and with a signature that
  does not verify; a part that fails to compile; a scene whose still or moving layers throw, a kind
  of device, the fly, the goblin, a monarch and the cat each throwing, caught, and the engine's
  frames from the next frame the same, call for call, as those of a page where that part alone
  failed to compile; a kind of another prop set giving way to the base world's; the word set
  giving way to the collector's words; a throw in the gear at rest, the speech bubble or the
  engine's lamp not put down to the pack; a part already on code not caught; the status page's
  lines; a restart keeping a part that threw with the same version and trying it afresh with
  another; a downloaded `kw.medieval` of a higher version taking the place of the shipped one, and
  one of the same or a lower version passed over; a downloaded one refused on a deployed page and
  reported by the knight alone, once; a downloaded world pack joining the catalogue; the backdrop
  painted again after a restart; `main.js` and the admin page starting the world again; and the
  admin page's scripts, which must be the walls' own but `demo.js` and `main.js`, in their order.
- The screenshots of the repository's own page, a `dev` page, draw every scene, device and member of
  the cast from the pack, and show the medieval words. To shoot the code path, take a pair of sets from a copy of `web/` whose `kw-version` is not
  `dev`, as for the knight ([tests.md](./tests.md#the-pages-tests)).

**A change to the medieval art is made in both copies, in the same commit.** Change the code scene
(or the device or the cast member in `props.js`) and the pack together, write the carrier again with `node tools/pack-carrier.js`, store the records
again from the code if the scene is meant to look different (`SCENES_LOG=write`, see
[tests.md](./tests.md#the-pages-tests)), and the pack's copy must then draw the new records. A pack edited after
it is signed needs a signing run again ([development.md](./development.md#signing-the-packs)).

`tests/web/world.test.js` checks the rest: that the pack reads clean with the costs above, where a
`dev` and a deployed page draw every scene from, the console lines and
the status, the long names, a compile that throws for one scene or for all, the predicates and the
key, the terms and the colours' spelling, `outdoors`, `foeZone`, `wallAt` and `crate` from `hosts`, `foe` and `crate`,
the keyframes' clock with a phase and played once, an ell's clip and a tile's picks, the target's
act with its blow, its wobble and its straw, the rests and their angles, the rest mark in a still
and a moving layer and the key it adds to, the anvil's act against the code smithy's every 10 ms
over nine seconds with its sparks and its hot tip, the bellows' and the quench's acts against the
code smithy's with the knight's moves and the steam and the rings, the `dx`, `dy`, wave and palette tracks, the
house's screen, its sleeper with the ice bag and the blanket's breath, the Zs at night, the pegs
from the blade and the stamp a rest names, a rest view held to its place, the pack library's rules
for `targetDx` and `spot`, format 1.3's quench, bellows and `pump`, read in 1.3 and later alone, the
smithy's rounds and its quench at their stop, and that what the compiler does not build is refused
by name.
