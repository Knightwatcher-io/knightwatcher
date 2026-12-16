"""The realm file: realm.json in the collector's state folder, read, checked, mended and written.

It holds the purse, renown, the items owned and the knight's own placements, what earn.py keeps
between polls (the day on watch, what the bounties compare, the day's tallies) and what bestiary.py
keeps (the creatures met, its counts and streaks, the trophies) and diary.py's open day, night and
closed days not yet in the chronicle (collector/realm/chronicle.py), at version 1:

    {"v": 1, "created": "2026-12-20T18:00:04Z", "purse": {"crowns": 412, "carry": 377315},
     "earned": 1532, "renown": {"days": 3, "fixes": 2},
     "owned": [{"item": "kw.medieval/tankard", "at": "2026-12-20T20:51:14Z", "by": "knight"}],
     "knight": {"medieval": {"camp": {"decor2": "kw.medieval/tankard"}}},
     "watch": {...}, "track": {...}, "today": {...},
     "answered": [{"id": "<32 hex>", "result": "bought", "at": "2026-12-21T09:12:40Z"}],
     "admin": null, "bestiary": {...}, "diary": {...}}

Money is whole numbers: the purse's crowns, and its carry in millionths of a crown. Keys this
version does not know are kept as they are, so a later piece's sections survive a downgrade. A file
with no `bestiary` or no `diary`, such as one written by 0.7.0, is whole: the next poll starts the
section. The name the owner gave a check of [[sources.json]] is never written: in `track`, which
only the running collector compares, its id is `check`.

read() takes a file in one of three ways. One that reads is used, each field out of range mended
to its empty value (an entry of a list dropped alone) and named in the problems it returns. One of
a newer version is left as it is, and the caller earns and writes nothing while it stands. One
that cannot be read (not JSON, not an object, a field of the wrong type, larger than MAX_FILE) is
damaged: load() sets it aside as realm.damaged-<time>.json and starts from the day's copy,
realm.yesterday.json, when that reads, or else from an empty realm. A `bestiary` or a `diary` of
the wrong form never makes a file damaged: it is mended, or starts again, and the purse stands. The
watch matters
more than the purse, so nothing here ever stops the collector.

check() is every problem of a realm, mended or not, for the bundled server's restore, which takes
a realm file only when it has none. dump() is the bytes written. The writes themselves are the
caller's (collector/realm/shop.py), through store.atomic_write.

The admin page's restore and reset reach the collector through realm-admin.json in the bundled
server's folder, which the server writes and the collector reads; both sides use admin_parse() and
admin_dump(), as they share collector/orders.py for orders.json:

    {"v": 1, "id": "<32 hex>", "do": "restore", "realm": {<a realm file>}}
    {"v": 1, "id": "<32 hex>", "do": "reset"}

At its next poll the collector applies an action whose id is not the realm file's `admin`: it
copies the file as it stands to realm.previous.json (PREVIOUS), one step of undo restored by hand,
then writes the restored realm, or an empty one, with `admin` set to the id
(collector/realm/shop.py).
"""

from __future__ import annotations

import copy
import datetime as dt
import json
import os
import re
from typing import Any

from collector import text
from collector.config import LONG_NAME
from collector.realm import bestiary, diary, earn
from collector.store import read_small

FILE = "realm.json"
YESTERDAY = "realm.yesterday.json"
VERSION = 1
# The most of a realm file that is read: a year of purchases is a few kilobytes.
MAX_FILE = 1024 * 1024
# The order ids answered that are kept, so an order is applied once while the server still lists it.
ANSWERED_MAX = 64
# Who bought an item.
BUYERS = ("knight", "owner")
# What an order was answered (docs/state.md, realm.orders).
RESULTS = ("bought", "short", "owned", "unknown", "off", "open")
# An order's id: 32 lowercase hexadecimal characters, drawn by the page.
ORDER_ID = re.compile(r"^[0-9a-f]{32}$")
# A long name may be at most this long where the realm keeps one.
LONG_MAX = 80
# A world, a scene or a place, as a key of the knight's placements.
_KEY = re.compile(r"^[a-z][a-z0-9._/-]{0,79}$")
_DAY = re.compile(r"^\d{4}-\d{2}-\d{2}$")
_TS = re.compile(r"^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$")

# The admin page's action, and the copy of the realm file kept before one is applied.
ADMIN_FILE = "realm-admin.json"
PREVIOUS = "realm.previous.json"
ADMIN_ACTIONS = ("restore", "reset")
# realm-admin.json holds a whole realm file for a restore, so a little more than one may be.
ADMIN_MAX = MAX_FILE + 4096

NEWER = "The realm file is from a newer Knightwatcher and was left as it is."
SET_ASIDE = "The realm file was damaged and was set aside; started from yesterday's copy."
SET_ASIDE_EMPTY = "The realm file was damaged and was set aside; started afresh."


def empty(now: dt.datetime) -> dict[str, Any]:
    """A realm with nothing in it yet. earn.step starts the day on watch at its first poll."""
    return {
        "v": VERSION,
        "created": text.iso(now),
        "purse": {"crowns": 0, "carry": 0},
        "earned": 0,
        "renown": {"days": 0, "fixes": 0},
        "owned": [],
        "knight": {},
        "answered": [],
        "admin": None,
    }


def is_long(value: Any) -> bool:
    """A long name, "<pack>/<id>", of at most LONG_MAX characters."""
    return isinstance(value, str) and len(value) <= LONG_MAX and bool(LONG_NAME.fullmatch(value))


def _whole(value: Any) -> bool:
    return isinstance(value, int) and not isinstance(value, bool)


def _ts(value: Any) -> bool:
    return isinstance(value, str) and bool(_TS.fullmatch(value))


# What each field must be for the file to read at all: its JSON type, or None for null as well.
# `bestiary` and `diary` are not among them: a broken one is no reason to set the purse aside
# (_mend).
_TYPES: dict[str, tuple[type, ...]] = {
    "v": (int,),
    "created": (str,),
    "purse": (dict,),
    "earned": (int,),
    "renown": (dict,),
    "owned": (list,),
    "knight": (dict,),
    "watch": (dict,),
    "track": (dict,),
    "today": (dict,),
    "answered": (list,),
    "admin": (str, type(None)),
}


def _type_problems(realm: Any) -> list[str]:
    """What makes a file unreadable: not an object, or a field of the wrong type."""
    if not isinstance(realm, dict):
        return ["not an object"]
    p = []
    for key, types in _TYPES.items():
        if key not in realm:
            continue
        value = realm[key]
        if isinstance(value, bool) or not isinstance(value, types):
            p.append(f"{key} is of the wrong type")
    for key in ("purse", "renown"):
        part = realm.get(key)
        if isinstance(part, dict):
            for name in ("crowns", "carry") if key == "purse" else ("days", "fixes"):
                if name in part and not _whole(part[name]):
                    p.append(f"{key}.{name} is not a whole number")
    return p


def _mend(realm: dict[str, Any], now: dt.datetime) -> tuple[dict[str, Any], list[str]]:
    """A realm whose fields have their types, with each field out of range mended: a number to
    0, an entry of a list or a placement dropped alone, earn.py's own sections dropped whole (so
    the day on watch starts again, not clean), the bestiary and the diary as their own mend() puts
    them right. Returns the realm and what was mended."""
    kept = {"bestiary": bestiary.mend, "diary": diary.mend}
    out = copy.deepcopy({key: value for key, value in realm.items() if key not in kept})
    said: list[str] = []
    base = empty(now)
    for key in ("purse", "earned", "renown", "owned", "knight", "answered", "admin", "created"):
        if key not in out:
            out[key] = copy.deepcopy(base[key])
    if not _ts(out["created"]):
        out["created"] = base["created"]
        said.append("created is not a UTC timestamp")

    purse = out["purse"]
    crowns, carry = purse.get("crowns", 0), purse.get("carry", 0)
    if not _whole(crowns) or crowns < 0:
        said.append("purse.crowns is not a whole number from 0")
        crowns = 0
    if not _whole(carry) or not 0 <= carry < earn.MICRO:
        said.append("purse.carry is not a whole number from 0 to 999,999")
        carry = 0
    out["purse"] = {**purse, "crowns": crowns, "carry": carry}
    if out["earned"] < 0:
        said.append("earned is below 0")
        out["earned"] = 0
    renown = out["renown"]
    for name in ("days", "fixes"):
        value = renown.get(name, 0)
        if not _whole(value) or value < 0:
            said.append(f"renown.{name} is not a whole number from 0")
            value = 0
        renown[name] = value

    owned, seen = [], set()
    for i, entry in enumerate(out["owned"]):
        if (
            not isinstance(entry, dict)
            or not is_long(entry.get("item"))
            or not _ts(entry.get("at"))
            or entry.get("by") not in BUYERS
        ):
            said.append(f"owned[{i}] is not an item, when and by whom")
        elif entry["item"] in seen:
            said.append(f"owned[{i}] is {entry['item']} again")
        else:
            seen.add(entry["item"])
            owned.append(entry)
    out["owned"] = owned

    knight: dict[str, Any] = {}
    for world, scenes in out["knight"].items():
        if not _KEY.fullmatch(world) or not isinstance(scenes, dict):
            said.append(f"knight.{world} is not a world of placements")
            continue
        for scene, places in scenes.items():
            if not _KEY.fullmatch(scene) or not isinstance(places, dict):
                said.append(f"knight.{world}.{scene} is not a scene of placements")
                continue
            for place, item in places.items():
                where = f"knight.{world}.{scene}.{place}"
                if not _KEY.fullmatch(place) or not is_long(item):
                    said.append(f"{where} is not a place and a long name")
                elif item not in seen:
                    said.append(f"{where} is {item}, which is not owned")
                else:
                    knight.setdefault(world, {}).setdefault(scene, {})[place] = item
    out["knight"] = knight

    answered = []
    for i, entry in enumerate(out["answered"]):
        if (
            isinstance(entry, dict)
            and isinstance(entry.get("id"), str)
            and ORDER_ID.fullmatch(entry["id"])
            and entry.get("result") in RESULTS
            and _ts(entry.get("at"))
        ):
            answered.append(entry)
        else:
            said.append(f"answered[{i}] is not an order's id, result and time")
    out["answered"] = answered[:ANSWERED_MAX]

    if out["admin"] is not None and not ORDER_ID.fullmatch(out["admin"]):
        out["admin"] = None
        said.append("admin is not an admin action's id")

    for key, ok in (("watch", _watch_ok), ("track", _track_ok), ("today", _today_ok)):
        if key in out and not ok(out[key]):
            said.append(f"{key} is not as earning keeps it, so it starts again")
            del out[key]
    for key, mend in kept.items():
        if key in realm:
            section, lines = mend(realm[key])
            if section is not None:
                out[key] = section
            said += lines
    return out, said


def _watch_ok(w: dict) -> bool:
    return (
        isinstance(w.get("day"), str)
        and bool(_DAY.fullmatch(w["day"]))
        and _ts(w.get("since"))
        and _ts(w.get("last"))
        and isinstance(w.get("clean"), bool)
    )


def _track_ok(t: dict) -> bool:
    streams = t.get("streams")
    faults = t.get("faults")
    return (
        isinstance(t.get("updating"), bool)
        and (streams is None or (_whole(streams) and streams >= 0))
        and isinstance(faults, list)
        and all(isinstance(f, str) for f in faults)
    )


def _today_ok(t: dict) -> bool:
    if not isinstance(t.get("day"), str) or not _DAY.fullmatch(t["day"]):
        return False
    for key in ("crowns", "counts", "carry"):
        part = t.get(key, {})
        if not isinstance(part, dict):
            return False
        if not all(k in earn.EARNERS and _whole(v) and v >= 0 for k, v in part.items()):
            return False
    return "crowns" in t and "counts" in t


def check(realm: Any) -> list[str]:
    """Every problem of a realm, as the bundled server's restore names them: none for a realm the
    collector would take as it is. A newer version is a problem here, since this collector would
    leave it alone."""
    p = _type_problems(realm)
    if p:
        return p
    if realm.get("v") != VERSION:
        return [f"v is not {VERSION}"]
    _, mended = _mend(realm, dt.datetime.now(dt.UTC))
    return mended


def parse(data: bytes, now: dt.datetime) -> tuple[dict[str, Any] | None, str, list[str]]:
    """A realm file's bytes: (the realm, how it read, what was mended).

    How it read is "ok", "newer" (the realm is None and the file is to be left alone) or
    "damaged" (the realm is None and the file is to be set aside), with the reasons in the list.
    """
    try:
        raw = json.loads(data.decode("utf-8"))
    except (ValueError, RecursionError):
        return None, "damaged", ["not JSON"]
    p = _type_problems(raw)
    if p:
        return None, "damaged", p
    v = raw.get("v")
    if v is None or v < 1:
        return None, "damaged", ["v is not a version"]
    if v > VERSION:
        return None, "newer", [f"version {v}"]
    realm, mended = _mend(raw, now)
    return realm, "ok", mended


def read(path: str, now: dt.datetime) -> tuple[dict[str, Any] | None, str, list[str]]:
    """The realm file at path, as parse() takes it; a file that is missing is ("missing"), one
    larger than MAX_FILE or not a regular file is damaged."""
    try:
        data = read_small(path, MAX_FILE)
    except FileNotFoundError:
        return None, "missing", []
    except OSError as exc:
        return None, "damaged", [exc.strerror or str(exc)]
    return parse(data, now)


def dump(realm: dict[str, Any]) -> bytes:
    """The bytes of a realm file, the checks' names left out of `track`."""
    track = realm.get("track")
    if isinstance(track, dict) and isinstance(track.get("faults"), list):
        ids = [f.partition(":")[0] if isinstance(f, str) else f for f in track["faults"]]
        realm = {**realm, "track": {**track, "faults": ids}}
    return (json.dumps(realm, ensure_ascii=False, indent=1) + "\n").encode("utf-8")


def admin_parse(data: bytes) -> tuple[dict[str, Any] | None, str | None]:
    """The admin action of realm-admin.json, {"id", "do", and "realm" for a restore}, or None and
    why it cannot be used. The realm a restore carries is not checked here: see check()."""
    if len(data) > ADMIN_MAX:
        return None, f"larger than {ADMIN_MAX} bytes"
    try:
        raw = json.loads(data.decode("utf-8"))
    except (ValueError, RecursionError):
        return None, "not JSON"
    if not isinstance(raw, dict) or raw.get("v") != VERSION:
        return None, f"not version {VERSION}"
    oid, do = raw.get("id"), raw.get("do")
    if not isinstance(oid, str) or not ORDER_ID.fullmatch(oid):
        return None, "id is not 32 lowercase hexadecimal characters"
    if do == "reset" and set(raw) == {"v", "id", "do"}:
        return {"id": oid, "do": "reset"}, None
    if do == "restore" and set(raw) == {"v", "id", "do", "realm"}:
        return {"id": oid, "do": "restore", "realm": raw["realm"]}, None
    return None, "not a restore with its realm or a reset alone"


def admin_dump(oid: str, do: str, realm: dict[str, Any] | None = None) -> bytes:
    """The bytes of realm-admin.json for an action: a restore of realm, or a reset."""
    body: dict[str, Any] = {"v": VERSION, "id": oid, "do": do}
    if do == "restore":
        body["realm"] = realm
    return (json.dumps(body, ensure_ascii=False) + "\n").encode("utf-8")


def damaged_name(now: dt.datetime) -> str:
    """The name a damaged realm file is set aside under: realm.damaged-<YYYYMMDDTHHMMSSZ>.json."""
    return f"realm.damaged-{now.astimezone(dt.UTC):%Y%m%dT%H%M%SZ}.json"


def load(folder: str, now: dt.datetime) -> tuple[dict[str, Any] | None, str | None, list[str]]:
    """The realm of the state folder: (the realm, the problem for state.json, the log's lines).

    The realm is None when the file is from a newer version, which is left as it is. A damaged
    file is set aside and the day's copy used, or an empty realm. A missing file is an empty realm
    with no problem: a new install, or the realm turned on for the first time.
    """
    path = os.path.join(folder, FILE)
    realm, how, said = read(path, now)
    if how == "ok":
        return realm, None, [f"realm file mended: {s}" for s in said]
    if how == "missing":
        return empty(now), None, []
    if how == "newer":
        return None, NEWER, [f"realm file is of a newer {said[0]}; left as it is, earning nothing"]
    lines = [f"realm file damaged ({'; '.join(said)})"]
    aside = os.path.join(folder, damaged_name(now))
    try:
        os.replace(path, aside)
        lines.append(f"set aside as {os.path.basename(aside)}")
    except OSError as exc:
        lines.append(f"could not set it aside: {exc.strerror}")
    copy_, how, _ = read(os.path.join(folder, YESTERDAY), now)
    if how == "ok":
        lines.append(f"started from {YESTERDAY}")
        return copy_, SET_ASIDE, lines
    lines.append("started afresh")
    return empty(now), SET_ASIDE_EMPTY, lines
