"""What the shop sells, and where a bought item can go: read from the packs shipped with the page.

The shop is every decoration with a `price` in the packs shipped in the image,
web/packs/*.pack.json, read once as the collector starts (a new image is a new start). A price is
a whole number from 1 to 1,000,000, given by a pack of format 1.7 or later; a pack before 1.7 sells
nothing, and neither does a decoration its own world gives away (its preset's keep.free).
Downloaded packs sell nothing: the collector, with the standard library alone, cannot check their
signatures, and every wall that loads the shipped packs checks theirs.

The files are read as plain JSON for the parts the realm needs and nothing else: each decoration's
`fits`, `box` and `price`, each scene's decor places and whether it is quiet, and each world
preset's keep (`free` and `layout`) and quiet scenes. This is a second reader of part of the pack
format beside web/js/pack.js, held to its answers by tests/collector/test_realm_place.py. A file
that cannot be read, or a part that is not of its form, is left out, never fatal.

A world is named as the shared settings name it: `medieval`, the world the page ships with
(kw.medieval's preset world.medieval), or a preset's long name, "<pack>/<preset>". A scene is named
as the keep names it: a scene of kw.medieval by its own id, any other pack's by its long name.
"""

from __future__ import annotations

import json
import os
from dataclasses import dataclass, field
from typing import Any

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
# The packs shipped with the page, in the image beside the collector.
PACKS = os.path.join(ROOT, "web", "packs")
MEDIEVAL = "kw.medieval"
BASE_WORLD = "medieval"
BASE_PRESET = "world.medieval"
# The first format with decor places, and the first with prices.
DECOR_FORMAT = (1, 6)
PRICE_FORMAT = (1, 7)
PRICE_MAX = 1_000_000
# The most of a pack file that is read: the packs' own limit is 512 KiB.
PACK_MAX = 1024 * 1024
KINDS = ("hang", "surface", "floor")


@dataclass(frozen=True)
class Place:
    """A decor place: its kind and the room it gives, w by h."""

    kind: str
    w: int
    h: int


@dataclass(frozen=True)
class Decoration:
    """A decoration: the kinds of place it fits and its box, w by h."""

    fits: tuple[str, ...]
    box: tuple[int, int]


@dataclass(frozen=True)
class World:
    """A world preset: its pack, its scenes' decor places in each scene's own order, which of its
    scenes are quiet, its quiet scenes in the order they take turns, and its keep."""

    pack: str
    places: dict[str, dict[str, Place]]
    quiet_scenes: tuple[str, ...]
    rotation: tuple[str, ...]
    free: tuple[str, ...]
    layout: dict[str, dict[str, str]]


@dataclass(frozen=True)
class Catalogue:
    """The shop's prices, every decoration of the shipped packs, and their worlds."""

    prices: dict[str, int] = field(default_factory=dict)
    decorations: dict[str, Decoration] = field(default_factory=dict)
    worlds: dict[str, World] = field(default_factory=dict)

    def world(self, name: str) -> World | None:
        """The world name names, or None when no shipped pack gives it."""
        return self.worlds.get(name)


def _whole(value: Any, low: int, high: int) -> bool:
    return isinstance(value, int) and not isinstance(value, bool) and low <= value <= high


def _format(pack: dict) -> tuple[int, int]:
    f = pack.get("format")
    if isinstance(f, list) and len(f) == 2 and all(_whole(x, 0, 999) for x in f):
        return (f[0], f[1])
    return (0, 0)


def _scene_name(pid: str, scene: str) -> str:
    return scene if pid == MEDIEVAL else f"{pid}/{scene}"


def _world_name(pid: str, preset: str) -> str:
    return BASE_WORLD if (pid, preset) == (MEDIEVAL, BASE_PRESET) else f"{pid}/{preset}"


def _decoration(d: Any) -> Decoration | None:
    if not isinstance(d, dict):
        return None
    fits, box = d.get("fits"), d.get("box")
    if not (isinstance(fits, list) and fits and all(k in KINDS for k in fits)):
        return None
    if not (isinstance(box, list) and len(box) == 2 and all(_whole(x, 1, 960) for x in box)):
        return None
    return Decoration(tuple(fits), (box[0], box[1]))


def _places(scene: Any) -> dict[str, Place]:
    out: dict[str, Place] = {}
    decor = scene.get("decor") if isinstance(scene, dict) else None
    if not isinstance(decor, dict):
        return out
    for name, p in decor.items():
        if (
            isinstance(p, dict)
            and p.get("kind") in KINDS
            and _whole(p.get("w"), 1, 960)
            and _whole(p.get("h"), 1, 600)
        ):
            out[name] = Place(p["kind"], p["w"], p["h"])
    return out


def from_packs(packs: list[dict]) -> tuple[Catalogue, list[str]]:
    """The catalogue of the packs given, each the `pack` object of a pack file; and a line for each
    part left out."""
    prices: dict[str, int] = {}
    decorations: dict[str, Decoration] = {}
    worlds: dict[str, World] = {}
    said: list[str] = []
    for pack in packs:
        pid = pack.get("id")
        if not isinstance(pid, str) or not pid:
            said.append("a pack with no id is left out")
            continue
        fmt = _format(pack)
        if fmt < DECOR_FORMAT:
            continue
        given = pack.get("decorations") if isinstance(pack.get("decorations"), dict) else {}
        free_here: set[str] = set()
        presets = pack.get("worlds") if isinstance(pack.get("worlds"), dict) else {}
        for w in presets.values():
            keep = w.get("keep") if isinstance(w, dict) else None
            if isinstance(keep, dict) and isinstance(keep.get("free"), list):
                free_here.update(d for d in keep["free"] if isinstance(d, str))
        for did, d in given.items():
            dec = _decoration(d)
            if dec is None:
                said.append(f"{pid}/{did}: not a decoration of fits and box")
                continue
            long = f"{pid}/{did}"
            decorations[long] = dec
            price = d.get("price")
            if price is None or fmt < PRICE_FORMAT:
                continue
            if not _whole(price, 1, PRICE_MAX):
                said.append(f"{long}: price is not a whole number from 1 to {PRICE_MAX:,}")
            elif did in free_here:
                said.append(f"{long}: priced and free in a world of its pack, so not sold")
            else:
                prices[long] = price
        scenes = pack.get("scenes") if isinstance(pack.get("scenes"), dict) else {}
        places = {_scene_name(pid, s): _places(sc) for s, sc in scenes.items()}
        quiet = tuple(
            _scene_name(pid, s)
            for s, sc in scenes.items()
            if isinstance(sc, dict) and sc.get("quiet")
        )
        for preset, w in presets.items():
            if not isinstance(w, dict):
                continue
            keep = w.get("keep") if isinstance(w.get("keep"), dict) else {}
            free = tuple(f"{pid}/{d}" for d in keep.get("free", []) if isinstance(d, str))
            layout: dict[str, dict[str, str]] = {}
            for s, at in (keep.get("layout") or {}).items():
                if isinstance(at, dict):
                    layout[_scene_name(pid, s)] = {
                        p: f"{pid}/{d}" for p, d in at.items() if isinstance(d, str)
                    }
            given_scenes = w.get("scenes") if isinstance(w.get("scenes"), dict) else {}
            rotation = tuple(
                _scene_name(pid, s) if "/" not in s else s
                for s in given_scenes.get("quiet", [])
                if isinstance(s, str)
            )
            worlds[_world_name(pid, preset)] = World(pid, places, quiet, rotation, free, layout)
    return Catalogue(prices, decorations, worlds), said


def read(folder: str = PACKS) -> tuple[Catalogue, list[str]]:
    """The catalogue of the packs in folder, *.pack.json in name order; and a line for each file
    or part left out."""
    try:
        names = sorted(n for n in os.listdir(folder) if n.endswith(".pack.json"))
    except OSError as exc:
        return Catalogue(), [f"{folder}: cannot list ({exc.strerror})"]
    packs, said = [], []
    for name in names:
        try:
            with open(os.path.join(folder, name), "rb") as fh:
                data = fh.read(PACK_MAX + 1)
            if len(data) > PACK_MAX:
                raise ValueError(f"larger than {PACK_MAX} bytes")
            pack = json.loads(data.decode("utf-8"))["pack"]
            if not isinstance(pack, dict):
                raise ValueError("pack is not an object")
        except (OSError, ValueError, KeyError, TypeError, RecursionError) as exc:
            said.append(f"{name}: left out ({exc})")
            continue
        packs.append(pack)
    catalogue, more = from_packs(packs)
    return catalogue, said + more
