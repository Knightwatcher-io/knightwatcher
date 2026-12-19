"""Where the knight puts what it buys, and which of its placements the owner has taken over.

The knight places in the world in use, at the moment it buys, in the first free place that fits:

1. the scenes in the order the wall shows them most: the world's quiet scenes in the order they
   take turns (the shared settings' `quiet.scenes`, else config.toml's, else the world's own), then
   each scene that is bought and open, in the pack's order, then the rest in the Decorate page's
   order (battlement, camp, house, yard, cellar, smithy, court, then any other in the pack's
   order). A scene that is bought (an upgrade's `opens`, format 1.11) is open while its upgrade is
   owned and not put away in the world's keep (`away`); a scene that is not open is left out, so
   the knight never places in a scene nobody sees;
2. in each scene, its decor places in the scene's own order;
3. a place is free when the owner has placed nothing there (the keep's `placed`), the world's own
   layout puts nothing there or what it puts is put away or placed elsewhere by the owner, and the
   knight has placed nothing there;
4. a decoration fits a place when the place's kind is one of its `fits` and its box lies within
   the place's w by h, the rule of fitsPlace in web/js/pack.js.

With no free place that fits, the item goes to the stores: owned, and placed nowhere.

The page lays the owner's placements over the knight's, so the knight never moves the owner's. The
knight's placement is dropped, its item to the stores for good, when the owner places something in
its place, places its item elsewhere, or puts its item away (the keep's `away`). The knight does
not place it again: an item the owner can see on the wall never moves without being asked.

A world's entry of the keep is { "placed": { <scene>: { <place>: <long name> } }, "away": [...] },
as the shared settings hold it; the knight's placements in a world are the same shape as `placed`.
"""

from __future__ import annotations

from collections.abc import Iterable, Mapping
from typing import Any

from collector.realm.catalogue import Decoration, Place, World

# The Decorate page's order of the base world's scenes (DECOR_ORDER in web/js/settings.js).
DECOR_ORDER = ("battlement", "camp", "house", "yard", "cellar", "smithy", "court")


def fits(dec: Decoration, place: Place) -> bool:
    """Whether a decoration fits a place: fitsPlace of web/js/pack.js."""
    return place.kind in dec.fits and dec.box[0] <= place.w and dec.box[1] <= place.h


def scene_order(
    world: World,
    rotation: Iterable[str] | None = None,
    owned: Iterable[str] = (),
    away: Iterable[str] = (),
) -> list[str]:
    """The scenes of the world with decor places, in the order the knight tries them: the quiet
    scenes in rotation's order (the world's own when rotation is None or names none of them), then
    the bought scenes that are open, their upgrade in owned and not in away, then the rest in the
    Decorate page's order. A bought scene that is not open is left out."""
    have_owned, put_away = set(owned), set(away)
    opened = [s for s, up in world.bought.items() if up in have_owned and up not in put_away]
    have = [
        s for s, places in world.places.items() if places and (s not in world.bought or s in opened)
    ]
    plain = [s for s in have if s not in world.bought]
    chosen = [s for s in (rotation or ()) if s in plain and s in world.quiet_scenes]
    if not chosen:
        chosen = [s for s in world.rotation if s in plain]
    chosen = list(dict.fromkeys(chosen))
    chosen += [s for s in have if s in world.bought]
    rest = [s for s in DECOR_ORDER if s in have and s not in chosen]
    rest += [s for s in have if s not in chosen and s not in rest]
    return chosen + rest


def _placed(entry: Mapping[str, Any] | None) -> dict[str, dict[str, Any]]:
    placed = entry.get("placed") if isinstance(entry, Mapping) else None
    if not isinstance(placed, Mapping):
        return {}
    return {s: dict(p) for s, p in placed.items() if isinstance(p, Mapping)}


def _away(entry: Mapping[str, Any] | None) -> set[str]:
    away = entry.get("away") if isinstance(entry, Mapping) else None
    return {d for d in away if isinstance(d, str)} if isinstance(away, list) else set()


def is_free(
    world: World,
    scene: str,
    place: str,
    entry: Mapping[str, Any] | None,
    knight: Mapping[str, Mapping[str, str]],
) -> bool:
    """Whether the knight may place in a place of the world: rule 3 above."""
    owner = _placed(entry)
    if place in owner.get(scene, {}) or place in knight.get(scene, {}):
        return False
    default = world.layout.get(scene, {}).get(place)
    if default is None:
        return True
    elsewhere = {d for places in owner.values() for d in places.values()}
    return default in _away(entry) or default in elsewhere


def place(
    world: World,
    dec: Decoration,
    entry: Mapping[str, Any] | None,
    knight: Mapping[str, Mapping[str, str]],
    rotation: Iterable[str] | None = None,
    owned: Iterable[str] = (),
) -> tuple[str, str] | None:
    """The first free place of the world that the decoration fits, (scene, place), or None for
    the stores; owned is what the household owns, which says which bought scenes are open."""
    for scene in scene_order(world, rotation, owned, _away(entry)):
        for name, p in world.places[scene].items():
            if fits(dec, p) and is_free(world, scene, name, entry, knight):
                return scene, name
    return None


def taken(
    knight: Mapping[str, Mapping[str, str]], entry: Mapping[str, Any] | None
) -> list[tuple[str, str, str]]:
    """The knight's placements in a world that the owner has taken over, (scene, place, item):
    its place holds something of the owner's, or the owner has placed its item elsewhere or put it
    away."""
    owner = _placed(entry)
    mine = {d for places in owner.values() for d in places.values()}
    away = _away(entry)
    out = []
    for scene, places in knight.items():
        for name, item in places.items():
            if name in owner.get(scene, {}) or item in mine or item in away:
                out.append((scene, name, item))
    return out
