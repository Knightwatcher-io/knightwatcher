"""The shared settings: what the settings screen saves for the whole deployment.

One file, settings.json, in the server's data folder, holding the eight sections the displays
choose, {"v": 1, "look": {}, "display": {}, "quiet": {}, "scenes": {}, "economy": {}, "keep": {},
"wishes": {}, "dates": {}}, with only the keys that have been saved. Every value of the first five
is checked by the collector's own checks for the [look], [display], [quiet], [scenes] and [economy]
tables of config.toml, so a value config.toml would refuse is refused here, in the same words. The
sixth, the keep, is the household's decorations in each world, and the seventh, the wish list, the
items the knight buys first and those he never buys; the packs that give the items are the page's
and the collector's to know. The eighth, the dates, is the household's own days for the collector's
seasons and the day the knight first went on watch. config.toml has no table for these three, so
their forms are checked by check_keep, check_wishes and the collector's check_dates
(collector/seasons.py). No line of the log says what a date is called. A write replaces whole
sections and goes to a temporary file first, then is renamed into place. docs/server.md describes
the store and the API.
"""

from __future__ import annotations

import copy
import hashlib
import json
import logging
import os
import re
import threading
from typing import Any

from collector import config, seasons
from collector.realm import file as realm_file
from collector.realm import shop
from collector.store import atomic_write

FILE = "settings.json"
VERSION = 1
# The sections config.toml has no table for, each checked for its form alone (CHECKS).
OWN_SECTIONS = ("keep", "wishes", "dates")
# The sections, in the order the file and the API give them: those of config.toml's defaults, the
# keep, the wish list and the dates.
SECTIONS: tuple[str, ...] = (*config.DEFAULT_TABLES, *OWN_SECTIONS)
# The keep's limits, which web/js/settings.js holds as KEEP. The 16 KiB cap on a body bounds the
# rest.
KEEP_WORLDS = 16
KEEP_SCENES = 32
KEEP_PLACES = 16
KEEP_AWAY = 128
# An id within a pack, as web/js/pack.js takes it: a scene's or a decor place's.
LOCAL_ID = re.compile(r"[a-z][a-z0-9.-]{0,47}")
BASE_WORLD = "medieval"
# The wish list's limits, the collector's own (collector/realm/shop.py): at most so many names
# moved up, in order, and so many struck.
WISHES = {"order": shop.ORDER_MAX, "off": shop.OFF_MAX}

log = logging.getLogger("server")


class Refused(Exception):
    """A write the store will not take, with every problem found, one a line."""

    def __init__(self, problems: list[str]):
        super().__init__("\n".join(problems))
        self.problems = problems


def _say_or(words: tuple[str, ...]) -> str:
    return f"{', '.join(words[:-1])} or {words[-1]}"


def _long(value: Any) -> bool:
    return isinstance(value, str) and config.LONG_NAME.fullmatch(value) is not None


def _shown(value: Any) -> str:
    return f'"{value}"' if isinstance(value, str) else repr(value)


def check_keep(section: Any) -> list[str]:
    """Every problem with the keep's form, one a line, each starting "keep:".

    The keep is {<world>: {"placed": {<scene>: {<place>: <long name>}}, "away": [<long name>]}}:
    at most KEEP_WORLDS worlds, each "medieval" or a preset's long name, with placed and away
    both optional; at most KEEP_SCENES scenes, each a scene's name within its pack or a long name,
    and KEEP_PLACES places in each; at most KEEP_AWAY in away, each once; and a decoration placed
    once in a world at most, and never both placed and away. Whether a pack gives what a name
    names is the page's to say: the server does not know the packs.
    """
    if not isinstance(section, dict) or len(section) > KEEP_WORLDS:
        return [f"keep: must be a table of at most {KEEP_WORLDS} worlds"]
    problems: list[str] = []
    for world, entry in section.items():
        if world != BASE_WORLD and not _long(world):
            problems.append(f'keep: {_shown(world)}: not a world: {BASE_WORLD} or "<pack>/<world>"')
            continue
        w = f"keep: {world}"
        if not isinstance(entry, dict):
            problems.append(f"{w}: must be a table of placed and away")
            continue
        for key in entry:
            if key not in ("placed", "away"):
                problems.append(f"{w}: names an unknown key {_shown(key)}")
        placed, away = entry.get("placed", {}), entry.get("away", [])
        seen: set[str] = set()
        if not isinstance(placed, dict):
            problems.append(f"{w}: placed: must be a table of scenes")
        elif len(placed) > KEEP_SCENES:
            problems.append(f"{w}: placed: too many scenes, at most {KEEP_SCENES}")
        else:
            for scene, places in placed.items():
                if LOCAL_ID.fullmatch(scene) is None and not _long(scene):
                    problems.append(f"{w}: placed: {_shown(scene)}: not a scene's name")
                    continue
                at = f"{w}: placed: {scene}"
                if not isinstance(places, dict):
                    problems.append(f"{at}: must be a table of places")
                    continue
                if len(places) > KEEP_PLACES:
                    problems.append(f"{at}: too many places, at most {KEEP_PLACES}")
                    continue
                for place, name in places.items():
                    if LOCAL_ID.fullmatch(place) is None:
                        problems.append(f"{at}: {_shown(place)}: not a place's id")
                    elif not _long(name):
                        problems.append(
                            f'{at}: {place}: must be a long name, "<pack>/<decoration>"'
                        )
                    elif name in seen:
                        problems.append(f"{w}: {name} is placed twice")
                    else:
                        seen.add(name)
        if not isinstance(away, list) or len(away) > KEEP_AWAY:
            problems.append(f"{w}: away: must be a list of at most {KEEP_AWAY} long names")
            continue
        listed: set[str] = set()
        for name in away:
            if not _long(name):
                problems.append(
                    f'{w}: away: {_shown(name)}: must be a long name, "<pack>/<decoration>"'
                )
                continue
            if name in listed:
                problems.append(f"{w}: away: {_shown(name)} is listed twice")
            elif name in seen:
                problems.append(f"{w}: {name} is both placed and away")
            listed.add(name)
    return problems


def check_wishes(section: Any) -> list[str]:
    """Every problem with the wish list's form, one a line, each starting "wishes:".

    The wish list is {"order": [<long name>], "off": [<long name>]}, both optional: the items the
    knight buys first, in order, at most WISHES["order"], and those he never buys, at most
    WISHES["off"], each named once in its list and of at most the collector's length. Whether a
    pack sells what a name names is the collector's to say: a name no pack sells is kept and
    skipped."""
    if not isinstance(section, dict):
        return ["wishes: must be a table of order and off"]
    problems: list[str] = []
    for key in section:
        if key not in WISHES:
            problems.append(f"wishes: names an unknown key {_shown(key)}")
    for key, most in WISHES.items():
        names = section.get(key, [])
        if not isinstance(names, list) or len(names) > most:
            problems.append(f"wishes: {key}: must be a list of at most {most} long names")
            continue
        listed: set[str] = set()
        for name in names:
            if not realm_file.is_long(name):
                problems.append(
                    f'wishes: {key}: {_shown(name)}: must be a long name, "<pack>/<item>", '
                    f"of at most {realm_file.LONG_MAX} characters"
                )
            elif name in listed:
                problems.append(f"wishes: {key}: {_shown(name)} is listed twice")
            else:
                listed.add(name)
    return problems


CHECKS = {"keep": check_keep, "wishes": check_wishes, "dates": seasons.check_dates}


def check(body: Any) -> dict[str, dict[str, Any]]:
    """The sections a write names, each checked as config.toml's table of that name is, and one of
    OWN_SECTIONS by its own check in CHECKS.

    body is the parsed JSON of a PUT: an object naming one or more sections, and optionally
    "v": 1. A section given as {} clears it. Raises Refused with every problem, in the words a bad
    config.toml gets from check-config, so that the two read alike.
    """
    if not isinstance(body, dict):
        raise Refused(["the body must be a JSON object"])
    problems: list[str] = []
    for key in body:
        if key == "v":
            if type(body["v"]) is not int or body["v"] != VERSION:
                problems.append(f"v: must be {VERSION}")
        elif key not in SECTIONS:
            problems.append(f"{key}: unknown table")
    given = {k: v for k, v in body.items() if k in SECTIONS}
    if not given and not problems:
        problems.append(f"name one or more of {_say_or(SECTIONS)}")
    problems += config.check_defaults({k: v for k, v in given.items() if k not in OWN_SECTIONS})
    for section in OWN_SECTIONS:
        if section in given:
            problems += CHECKS[section](given[section])
    if problems:
        raise Refused(problems)
    return copy.deepcopy(given)


def _empty() -> dict[str, dict[str, Any]]:
    return {s: {} for s in SECTIONS}


def _load_keep(given: dict[str, Any]) -> dict[str, Any]:
    """The keep as the file holds it, world by world: a world check_keep refuses, or one past the
    first KEEP_WORLDS, is left out with a line in the log naming it and its first problem."""
    out: dict[str, Any] = {}
    for world, entry in given.items():
        name = world if world == BASE_WORLD or _long(world) else _shown(world)
        if len(out) >= KEEP_WORLDS:
            log.warning(
                "settings: keep: %s: left out: at most %d worlds are kept", name, KEEP_WORLDS
            )
            continue
        problems = check_keep({world: entry})
        if problems:
            first = problems[0].removeprefix(f"keep: {name}: ")
            log.warning("settings: keep: %s: left out: %s", name, first)
        else:
            out[world] = copy.deepcopy(entry)
    return out


def _load_wishes(given: dict[str, Any]) -> dict[str, Any]:
    """The wish list as the file holds it, list by list: a list check_wishes refuses, or a key it
    does not know, is left out with a line in the log naming its first problem."""
    out: dict[str, Any] = {}
    for key, names in given.items():
        problems = check_wishes({key: names})
        if problems:
            log.warning("settings: %s, so it is left out", problems[0])
        else:
            out[key] = list(names)
    return out


def _load_dates(given: dict[str, Any]) -> dict[str, Any]:
    """The household's dates as the file holds them, date by date: one the checks refuse, or one
    past the first DATES_MAX, is left out with a line in the log that gives its place in the list
    and never its name, and so are a first day they refuse and a key they do not know."""
    out: dict[str, Any] = {}
    for key, value in given.items():
        if key != "list" or not isinstance(value, list):
            problems = seasons.check_dates({key: value})
            if problems:
                log.warning("settings: %s, so it is left out", problems[0])
            else:
                out[key] = value
            continue
        out["list"] = []
        for i, entry in enumerate(value, 1):
            problems = seasons.check_date(entry, f"dates: date {i}")
            if problems:
                log.warning("settings: %s, so it is left out", problems[0])
            elif len(out["list"]) < seasons.DATES_MAX:
                out["list"].append(dict(entry))
            else:
                log.warning(
                    "settings: dates: date %d: left out: at most %d dates are kept",
                    i,
                    seasons.DATES_MAX,
                )
    return out


LOADERS = {"keep": _load_keep, "wishes": _load_wishes, "dates": _load_dates}


class Store:
    """The shared settings in a folder: read once at start, kept in memory, written on each change.

    get() and put() may be called from several threads at once.
    """

    def __init__(self, folder: str):
        self.folder = folder
        self.path = os.path.join(folder, FILE)
        self._lock = threading.Lock()
        self._data = self._load()
        self._body, self._etag = self._render()

    def _load(self) -> dict[str, dict[str, Any]]:
        """The settings in the file, each key checked; a key the checks refuse is left out with a
        line in the log, and a file that cannot be read at all counts as none saved. The keep is
        read world by world, a world check_keep refuses left out with a line and the rest kept,
        and the wish list list by list and the dates date by date in the same way. The file is left
        as it is until the next write."""
        out = _empty()
        try:
            with open(self.path, encoding="utf-8") as fh:
                raw = json.load(fh)
        except FileNotFoundError:
            return out
        except (OSError, UnicodeDecodeError, json.JSONDecodeError) as exc:
            log.warning(
                "settings: %s cannot be read (%s); starting with none saved", self.path, exc
            )
            return out
        if not isinstance(raw, dict) or raw.get("v") != VERSION:
            log.warning(
                "settings: %s is not version %d; starting with none saved", self.path, VERSION
            )
            return out
        for section in SECTIONS:
            given = raw.get(section, {})
            if not isinstance(given, dict):
                log.warning("settings: %s: %s is not an object, so it is left out", FILE, section)
                continue
            if section in OWN_SECTIONS:
                out[section] = LOADERS[section](given)
                continue
            for key, value in given.items():
                problems = config.check_defaults({section: {key: value}})
                if problems:
                    log.warning("settings: %s: %s, so it is left out", FILE, problems[0])
                else:
                    out[section][key] = value
        return out

    def _render(self) -> tuple[bytes, str]:
        body = json.dumps({"v": VERSION, **self._data}, separators=(",", ":"), ensure_ascii=False)
        data = body.encode("utf-8")
        return data, '"' + hashlib.sha256(data).hexdigest()[:20] + '"'

    def get(self) -> tuple[bytes, str]:
        """The settings as the API gives them, as JSON bytes, and their entity tag."""
        with self._lock:
            return self._body, self._etag

    def put(self, body: Any) -> tuple[bytes, str]:
        """Checks a write (see check), replaces the sections it names, saves the file and returns
        what get() then gives. Raises Refused, and changes nothing, when the write is refused."""
        sections = check(body)
        with self._lock:
            data = {**copy.deepcopy(self._data), **sections}
            text = json.dumps({"v": VERSION, **data}, indent=2, ensure_ascii=False) + "\n"
            # Group-readable, so that an ACL on the folder can let the operator read the file.
            atomic_write(self.path, text.encode("utf-8"), mode=0o640)
            self._data = data
            self._body, self._etag = self._render()
            return self._body, self._etag
