"""What the shop sells, and where a bought item can go: read from the packs the page loads.

The shop is every decoration with a `price` in the packs shipped in the image,
web/packs/*.pack.json, and in the downloaded packs the walls load, those that the index of the
collector's packs folder (<out>/packs/index.json, served as data/packs/) names. Both are read
once as the collector starts: a new image, or a pack added to or taken from the packs folder,
takes effect at the next start. A price is a whole number from 1 to 999,999, given by a pack of
format 1.7 or later; a pack before 1.7 sells nothing, and neither does a decoration its own world
gives away (its preset's keep.free) or that is a trophy (it fits a `trophy` place).

A downloaded pack is read by the page's rules (web/js/knight.js, fetchPacks, and pack.js,
gather): an index of at most 16 KiB naming at most 32 files, each a plain pack file's name of at
most 64 characters listed once, each file at most 1 MiB and never through a link. Of two packs
with one id, the higher version is read, and the shipped one where the versions are equal; at
most 32 packs are read in all. The collector, with the standard library alone, cannot check a
signature, so a downloaded pack's prices are read unchecked: a wall refuses a pack whose
signature fails, and an item bought from it then stays in the stores, owned but not drawn, until
a pack that gives it loads.

The files are read as plain JSON for the parts the realm needs and nothing else: each decoration's
`fits`, `box` and `price`, each scene's decor places and whether it is quiet, and each world
preset's keep (`free` and `layout`) and quiet scenes. This is a second reader of part of the pack
format beside web/js/pack.js, held to its answers by tests/collector/test_realm_place.py. A file
that cannot be read, or a part that is not of its form, is left out, never fatal.

An upgrade (format 1.11) is more drawing in a scene, or a scene of its own, that the household buys
as it buys a decoration: an entry of the pack's `upgrades`, keyed by its id, whose long name
"<pack>/<id>" is what is sold, owned and put away. Its `price` joins the shop's prices; its
`scene` says which scene it changes, `after` names an upgrade of the same pack that must be owned
first, and `opens`, true, says that the scene itself is what is bought, and is in no rotation until
it is owned. Its name and its view are the page's, and not read. An upgrade is never placed. An
upgrade in a scene that another opens waits on that one too, as if its `after` named it. A pack
before 1.11 sells no upgrade, its `upgrades` left unread; an upgrade that is not of this form, or
whose id is a decoration's too, is left out.

The seasons (format 1.10) are the page's alone. A decor place with `"lent": true` takes a season's
lent decorations and nothing else, so it is left out here and the knight never places in it. A
preset's `seasons` is not read, so a decoration place that a season fills on the page is free to
the knight, and what the knight places there replaces the season's item. A lent decoration has no
price, so the shop never sells it.

A world is named as the shared settings name it: `medieval`, the world the page ships with
(kw.medieval's preset world.medieval), or a preset's long name, "<pack>/<preset>". A scene is named
as the keep names it: a scene of kw.medieval by its own id, any other pack's by its long name.
"""

from __future__ import annotations

import json
import os
import re
import stat
from dataclasses import dataclass, field
from typing import Any

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
# The packs shipped with the page, in the image beside the collector.
PACKS = os.path.join(ROOT, "web", "packs")
MEDIEVAL = "kw.medieval"
BASE_WORLD = "medieval"
BASE_PRESET = "world.medieval"
# The first format with decor places, the first with prices, and the first with upgrades.
DECOR_FORMAT = (1, 6)
PRICE_FORMAT = (1, 7)
UPGRADE_FORMAT = (1, 11)
# The most upgrades a pack may give (web/js/pack.js); a pack with more sells none of them.
UPGRADES_MAX = 16
# The page's json step takes no number of a million or more, so no pack can price higher.
PRICE_MAX = 999_999
# The most of a pack file that is read: a downloaded pack may be 1 MiB, and a shipped file is read
# to twice that, so that the shipped packs are never left out by a near miss.
PACK_MAX = 2 * 1024 * 1024
# A downloaded pack and its index, as the page fetches them (web/js/knight.js, INDEX).
DOWNLOADED_MAX = 1024 * 1024
INDEX_MAX = 16 * 1024
INDEX_FILES = 32
INDEX_NAME = 64
PACK_FILE = re.compile(r"[a-z0-9](?:[a-z0-9_-]|\.(?!\.))*\.pack\.json")
VERSION = re.compile(r"(0|[1-9][0-9]{0,2})\.(0|[1-9][0-9]{0,2})\.(0|[1-9][0-9]{0,2})")
# The most packs read at once (web/js/pack.js, LIMITS.packs).
PACKS_MAX = 32
# The kinds of decor place. A trophy place takes a trophy alone, which is earned and never sold.
KINDS = ("hang", "surface", "floor", "trophy")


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
class Upgrade:
    """An upgrade: the scene it changes, named as the keep names it, the long name of the upgrade
    that must be owned first, if any, and whether it opens the scene."""

    scene: str
    after: str | None = None
    opens: bool = False


@dataclass(frozen=True)
class World:
    """A world preset: its pack, its scenes' decor places in each scene's own order, which of its
    scenes are quiet, its quiet scenes in the order they take turns, its keep, and the scenes of
    its pack that are bought, each with the long name of the upgrade that opens it."""

    pack: str
    places: dict[str, dict[str, Place]]
    quiet_scenes: tuple[str, ...]
    rotation: tuple[str, ...]
    free: tuple[str, ...]
    layout: dict[str, dict[str, str]]
    bought: dict[str, str] = field(default_factory=dict)


@dataclass(frozen=True)
class Catalogue:
    """The shop's prices, every decoration and upgrade of the packs read, their worlds, and what
    each upgrade waits on: the long names that must be owned before it is sold, its `after` and
    the upgrade that opens its scene, for each upgrade that waits on any."""

    prices: dict[str, int] = field(default_factory=dict)
    decorations: dict[str, Decoration] = field(default_factory=dict)
    worlds: dict[str, World] = field(default_factory=dict)
    upgrades: dict[str, Upgrade] = field(default_factory=dict)
    needs: dict[str, tuple[str, ...]] = field(default_factory=dict)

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
    """The scene's decor places that take what is bought or earned: every one but a lent place."""
    out: dict[str, Place] = {}
    decor = scene.get("decor") if isinstance(scene, dict) else None
    if not isinstance(decor, dict):
        return out
    for name, p in decor.items():
        if (
            isinstance(p, dict)
            and p.get("lent") is not True
            and p.get("kind") in KINDS
            and _whole(p.get("w"), 1, 960)
            and _whole(p.get("h"), 1, 600)
        ):
            out[name] = Place(p["kind"], p["w"], p["h"])
    return out


def _upgrades(
    pid: str, pack: dict, decorations: Any, scenes: dict
) -> tuple[dict[str, tuple[Upgrade, int]], list[str]]:
    """The upgrades of a pack of format 1.11 or later, by long name, each with its price; and a
    line for each left out."""
    given = pack.get("upgrades")
    if given is None:
        return {}, []
    if not isinstance(given, dict):
        return {}, [f"{pid}: upgrades is not an object, so none is sold"]
    if len(given) > UPGRADES_MAX:
        return {}, [f"{pid}: more than {UPGRADES_MAX} upgrades, so none is sold"]
    said: list[str] = []
    found: dict[str, dict] = {}
    for uid, u in given.items():
        long = f"{pid}/{uid}"
        if isinstance(decorations, dict) and uid in decorations:
            said.append(f"{long}: is a decoration's id too, so not sold")
        elif not (
            isinstance(u, dict)
            and isinstance(u.get("scene"), str)
            and u["scene"] in scenes
            and _whole(u.get("price"), 1, PRICE_MAX)
            and (u.get("after") is None or isinstance(u.get("after"), str))
            and u.get("opens") in (None, True)
        ):
            said.append(f"{long}: not an upgrade of a scene of its pack, a price, after and opens")
        else:
            found[uid] = u
    opener: dict[str, str] = {}
    for uid, u in found.items():
        if u.get("opens"):
            if u["scene"] in opener:
                said.append(f"{pid}/{uid}: opens a scene another upgrade opens, so not sold")
                continue
            opener[u["scene"]] = uid
    out: dict[str, tuple[Upgrade, int]] = {}
    for uid, u in found.items():
        after = u.get("after")
        if u.get("opens") and opener.get(u["scene"]) != uid:
            continue
        if u.get("opens") and after is not None:
            # every other upgrade of its scene waits on it, so it can wait on none of them
            said.append(f"{pid}/{uid}: opens its scene, so its after is not read")
            after = None
        if after is not None and (
            after == uid or after not in found or found[after]["scene"] != u["scene"]
        ):
            said.append(f"{pid}/{uid}: after names no other upgrade of its scene, so not sold")
            continue
        up = Upgrade(
            _scene_name(pid, u["scene"]),
            f"{pid}/{after}" if after is not None else None,
            bool(u.get("opens")),
        )
        out[f"{pid}/{uid}"] = (up, u["price"])
    return out, said


def _needs(upgrades: dict[str, Upgrade]) -> dict[str, tuple[str, ...]]:
    """What each upgrade waits on: its `after`, and the upgrade that opens its scene when that is
    another, for each that waits on any."""
    opens = {u.scene: name for name, u in upgrades.items() if u.opens}
    out: dict[str, tuple[str, ...]] = {}
    for name, u in upgrades.items():
        wait = [u.after] if u.after else []
        if u.scene in opens and opens[u.scene] != name and opens[u.scene] not in wait:
            wait.append(opens[u.scene])
        if wait:
            out[name] = tuple(wait)
    return out


def from_packs(packs: list[dict]) -> tuple[Catalogue, list[str]]:
    """The catalogue of the packs given, each the `pack` object of a pack file; and a line for each
    part left out."""
    prices: dict[str, int] = {}
    decorations: dict[str, Decoration] = {}
    worlds: dict[str, World] = {}
    upgrades: dict[str, Upgrade] = {}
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
            if "trophy" in dec.fits:
                said.append(f"{long}: is a trophy and priced, so not sold")
            elif not _whole(price, 1, PRICE_MAX):
                said.append(f"{long}: price is not a whole number from 1 to {PRICE_MAX:,}")
            elif did in free_here:
                said.append(f"{long}: priced and free in a world of its pack, so not sold")
            else:
                prices[long] = price
        scenes = pack.get("scenes") if isinstance(pack.get("scenes"), dict) else {}
        bought: dict[str, str] = {}
        if fmt >= UPGRADE_FORMAT:
            ups, lines = _upgrades(pid, pack, pack.get("decorations"), scenes)
            said += lines
            for long, (up, price) in ups.items():
                upgrades[long] = up
                prices[long] = price
                if up.opens:
                    bought[up.scene] = long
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
            worlds[_world_name(pid, preset)] = World(
                pid, places, quiet, rotation, free, layout, dict(bought)
            )
    return Catalogue(prices, decorations, worlds, upgrades, _needs(upgrades)), said


def _read_file(path: str, most: int, follow: bool = True) -> bytes:
    """The bytes of a regular file of at most `most` bytes; never through a link unless follow."""
    fd = os.open(path, os.O_RDONLY | (0 if follow else os.O_NOFOLLOW) | os.O_NONBLOCK)
    try:
        if not stat.S_ISREG(os.fstat(fd).st_mode):
            raise ValueError("not a file")
        with os.fdopen(fd, "rb", closefd=False) as fh:
            data = fh.read(most + 1)
    finally:
        os.close(fd)
    if len(data) > most:
        raise ValueError(f"larger than {most} bytes")
    return data


def _pack_of(data: bytes) -> dict:
    pack = json.loads(data.decode("utf-8"))["pack"]
    if not isinstance(pack, dict):
        raise ValueError("pack is not an object")
    return pack


def _version(pack: dict) -> tuple[int, int, int] | None:
    v = pack.get("version")
    m = VERSION.fullmatch(v) if isinstance(v, str) else None
    return (int(m[1]), int(m[2]), int(m[3])) if m else None


def _shipped(folder: str) -> tuple[list[dict], list[str]]:
    try:
        names = sorted(n for n in os.listdir(folder) if n.endswith(".pack.json"))
    except OSError as exc:
        return [], [f"{folder}: cannot list ({exc.strerror})"]
    packs, said = [], []
    for name in names:
        try:
            packs.append(_pack_of(_read_file(os.path.join(folder, name), PACK_MAX)))
        except (OSError, ValueError, KeyError, TypeError, RecursionError) as exc:
            said.append(f"{name}: left out ({exc})")
    return packs, said


def _downloaded(folder: str) -> tuple[list[dict], list[str]]:
    """The packs the index of folder names, by the page's rules. A missing index is no packs, and
    says nothing, as on the page."""
    try:
        index = json.loads(
            _read_file(os.path.join(folder, "index.json"), INDEX_MAX, False).decode("utf-8")
        )
    except FileNotFoundError:
        return [], []
    except (OSError, ValueError, TypeError, RecursionError) as exc:
        return [], [f"downloaded packs: index.json left out ({exc})"]
    names = index.get("packs") if isinstance(index, dict) else None
    if not isinstance(names, list):
        return [], ["downloaded packs: index.json gives no list of packs"]
    if len(names) > INDEX_FILES:
        n = len(names)
        return [], [f"downloaded packs: index.json lists {n} files; at most {INDEX_FILES} are read"]
    packs, said, seen = [], [], set()
    for i, name in enumerate(names):
        if (
            not (isinstance(name, str) and len(name) <= INDEX_NAME and PACK_FILE.fullmatch(name))
            or name in seen
        ):
            said.append(
                f"downloaded packs: packs[{i}] left out, not a pack file's name or listed twice"
            )
            continue
        seen.add(name)
        try:
            pack = _pack_of(_read_file(os.path.join(folder, name), DOWNLOADED_MAX, False))
        except (OSError, ValueError, KeyError, TypeError, RecursionError) as exc:
            said.append(f"downloaded packs: {name} left out ({exc})")
            continue
        packs.append(pack)
    return packs, said


def _gather(packs: list[dict]) -> tuple[list[dict], list[str]]:
    """The packs in use, as the page gathers them: of two with one id the higher version, the
    earlier where they are equal, and at most PACKS_MAX in all."""
    chosen: dict[str, dict] = {}
    said: list[str] = []
    for pack in packs:
        pid, ver = pack.get("id"), _version(pack)
        if not isinstance(pid, str) or not pid or ver is None:
            said.append(
                f"{pid if isinstance(pid, str) and pid else 'a pack'}: left out, no id or version"
            )
            continue
        old = chosen.get(pid)
        if old is not None:
            if ver > _version(old):
                chosen[pid] = pack
            continue
        if len(chosen) >= PACKS_MAX:
            said.append(f"{pid}: left out, more than {PACKS_MAX} packs")
            continue
        chosen[pid] = pack
    return list(chosen.values()), said


def read(folder: str = PACKS, downloaded: str | None = None) -> tuple[Catalogue, list[str]]:
    """The catalogue of the packs in folder, *.pack.json in name order, and of the downloaded
    packs that the index of the folder downloaded names, when it is given; and a line for each
    file or part left out."""
    shipped, said = _shipped(folder)
    if not shipped and said and said[0].startswith(f"{folder}:"):
        return Catalogue(), said
    more: list[str] = []
    if downloaded is not None:
        got, more = _downloaded(downloaded)
        shipped = shipped + got
    packs, left = _gather(shipped)
    catalogue, parts = from_packs(packs)
    return catalogue, said + more + left + parts
