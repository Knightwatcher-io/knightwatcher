"""The bestiary: which creatures the household has met, and the trophies of its thirteen milestones.

step(book, look) takes the realm file's `bestiary` section (None when it has none yet) and what one
poll saw, and returns the section after the poll, the creatures met for the first time and the
milestones earned. As earn.py, it reads no clock and no file and logs nothing. ahead() and shown()
are what state.json says of the section, and mend() is collector/realm/file.py's check of it.

A creature is met by what the collector watches:

  goblin  the `count` of each ip_banned event
  fly     the rise of facts.adblock.blocked_today, the adverts blocked
  rat     a spell of disk_full
  ghost   a spell of container_unhealthy
  troll   a spell of attack
  crow    a spell of wan_down

A check of [[sources.json]] counts as the condition it borrows. A condition that comes back within
APART_S of clearing is the same spell. The ten minutes are the time the collector watched it stay
away, at most earn.MAX_POLLS intervals a poll, so a stop or a jump of the clock is never taken for
a clearing.

The adverts blocked today start again at local midnight, so a figure below the last one is all
new. No date is compared, since for some seconds after midnight the figure can be yesterday's. The
first figure, and the first after a gap, are only noted.

The streaks count local days by earn.py's rule for a day on watch: a day is whole when the collector
polled through it from its start with no gap longer than the larger of earn.GAP_MIN_S and
earn.MAX_POLLS intervals, and it is judged at the first poll of a later day.

  watch   whole days in a row; a gap puts it to 0
  calm    whole days with nothing critical, with a source read that day that could have said so; a
          critical condition puts it to 0
  backup  whole days with a last backup known and never overdue; an overdue one puts it to 0

A day that is not whole, or that nothing could judge, leaves calm and backup as they are. A day
with a fault in it does not count at its own midnight, so the count goes on from the day after.

A clock that goes back keeps the day it had until earn.put_back() takes the earlier date, counted in
the section's own `behind_s`. That day is then not whole and judges nothing, and the streaks stand.
"""

from __future__ import annotations

import datetime as dt
from collections.abc import Mapping, Sequence
from dataclasses import dataclass
from typing import Any

from collector import text
from collector.realm import earn

CREATURES = ("goblin", "fly", "rat", "ghost", "troll", "crow")
# Each milestone and the figure it is earned at, in the order those of one poll are given in.
MILESTONES = (
    ("goblin.1", 1),
    ("stream.1", 1),
    ("rats.1", 1),
    ("ghost.1", 1),
    ("troll.1", 1),
    ("crow.1", 1),
    ("goblin.100", 100),
    ("flies.1m", 1_000_000),
    ("crates.1000", 1000),
    ("backups.500", 500),
    ("backups.year", 365),
    ("watch.100", 100),
    ("calm.month", 30),
)
FIGURES = dict(MILESTONES)
# The creatures met by a spell of a condition, and the condition.
SPELLS = {
    "rat": "disk_full",
    "ghost": "container_unhealthy",
    "troll": "attack",
    "crow": "wan_down",
}
# The seconds a condition is watched to stay away before its return is a new spell.
APART_S = 600
# The most any count holds, the contract's own limit.
MOST = 10**15
COUNTS = ("crates", "backups")
STREAKS = ("watch", "calm", "backup")
# What is kept of the day being watched, beside its date.
DAY_FLAGS = ("whole", "able", "calm", "backup", "overdue")
# The deepest a section is read: its own form is three levels, the rest is a later release's.
_DEPTH = 16

STARTS_AGAIN = "bestiary is not as the bestiary keeps it, so it starts again"


@dataclass(frozen=True)
class Look:
    """What one poll saw, for the bestiary."""

    at: dt.datetime  # when, UTC
    day: str  # the local date, YYYY-MM-DD, in the collector's time zone
    interval_s: float
    conditions: Sequence[Mapping[str, Any]] = ()  # state.json's
    events: Sequence[Mapping[str, Any]] = ()  # those raised at this poll
    streams: int | None = None  # the playing count, None when it is not known
    blocked: int | None = None  # the adverts blocked today, None when it is not known
    last_ok: str | None = None  # when the last backup finished, None when it is not known
    # Whether a source that could raise a critical condition answered.
    able: bool = False


def start(at: dt.datetime) -> dict[str, Any]:
    """A section with nothing in it, counting from at. step() adds the day being watched."""
    stamp = text.iso(at)
    return {
        "since": stamp,
        "last": stamp,
        "met": {},
        "flies": None,
        "counts": dict.fromkeys(COUNTS, 0),
        "streaks": dict.fromkeys(STREAKS, 0),
        "trophies": [],
    }


def step(book: Mapping[str, Any] | None, look: Look) -> tuple[dict[str, Any], list[str], list[str]]:
    """The section after this poll, the creatures met for the first time and the milestones
    earned. The section given is not changed."""
    at = text.parse_iso(text.iso(look.at))
    stamp = text.iso(at)
    gap = None if book is None else (at - text.parse_iso(book["last"])).total_seconds()
    if book is None:
        book = start(at)
    most = earn.MAX_POLLS * look.interval_s
    broken = gap is None or gap > max(earn.GAP_MIN_S, most)
    acting = {c.get("as") or c.get("id") for c in look.conditions}

    # The day being watched, and the streaks of days.
    day, streaks = book.get("day"), dict(book["streaks"])
    earlier = day is not None and look.day < day["day"]
    behind, back = earn.put_back(book, earlier, gap, broken)
    if day is None or back or look.day > day["day"]:
        if day is not None and not back and day["whole"] and not broken:
            _add(streaks, "watch", 1)
            if day["able"] and day["calm"]:
                _add(streaks, "calm", 1)
            if day["backup"] and not day["overdue"]:
                _add(streaks, "backup", 1)
        whole = day is not None and not back and not broken
        day = {
            "day": look.day,
            "whole": whole,
            "able": False,
            "calm": True,
            "backup": False,
            "overdue": False,
        }
    else:
        day = {**day, "whole": day["whole"] and not broken}
    if broken:
        streaks["watch"] = 0
    # The streaks the milestones go by: a fault at the poll that ends a day is the next day's.
    judged = dict(streaks)
    if look.able:
        day["able"] = True
    if any(c.get("level") == "critical" for c in look.conditions):
        day["calm"] = False
        streaks["calm"] = 0
    if look.last_ok is not None:
        day["backup"] = True
    if "backup_overdue" in acting:
        day["overdue"] = True
        streaks["backup"] = 0

    # The creatures met by a spell of their condition.
    met = {creature: dict(entry) for creature, entry in book["met"].items()}
    passed = 0 if gap is None else int(min(max(gap, 0), most))
    for creature, cid in SPELLS.items():
        entry = met.get(creature)
        if cid in acting:
            if entry is None or (not entry["up"] and entry["gone_s"] + passed >= APART_S):
                entry = _meet(met, creature, 1, stamp)
            entry.update(up=True, gone_s=0)
        elif entry is not None:
            away = 0 if entry["up"] else min(entry["gone_s"] + passed, APART_S)
            entry.update(up=False, gone_s=away)

    # The goblins, the crates and the backups, by their events.
    seen = {"ip_banned": 0, "import": 0, "backup_done": 0}
    for event in look.events:
        if event.get("type") in seen:
            seen[event["type"]] += max(0, int(event.get("count", 1)))
    if seen["ip_banned"]:
        _meet(met, "goblin", seen["ip_banned"], stamp)
    counts = dict(book["counts"])
    _add(counts, "crates", seen["import"])
    _add(counts, "backups", seen["backup_done"])

    # The flies, by the rise of the adverts blocked today.
    flies, blocked = book["flies"], look.blocked
    if broken:
        flies = blocked
    elif blocked is not None:
        if flies is not None:
            rise = blocked - flies if blocked >= flies else blocked
            if rise > 0:
                _meet(met, "fly", rise, stamp)
        flies = blocked

    out = {
        **book,
        "last": stamp,
        "met": met,
        "flies": flies,
        "counts": counts,
        "streaks": streaks,
        "day": day,
    }
    out.pop("behind_s", None)
    if behind:
        out["behind_s"] = behind
    reached = _reached({**out, "streaks": judged})
    if look.streams:
        reached["stream.1"] = 1
    had = {t["id"] for t in book["trophies"]}
    earned = [mid for mid, of in MILESTONES if mid not in had and reached[mid] >= of]
    out["trophies"] = [*book["trophies"], *({"id": mid, "at": stamp} for mid in earned)]
    return out, [c for c in CREATURES if c in met and c not in book["met"]], earned


def ahead(book: Mapping[str, Any], reach: Mapping[str, bool]) -> list[dict[str, Any]]:
    """Every milestone not earned yet, with how far it has come and whether a source in use could
    bring it, for state.json."""
    had = {t["id"] for t in book["trophies"]}
    reached = _reached(book)
    return [
        {"id": mid, "have": min(reached[mid], of - 1), "of": of, "reach": reach[mid]}
        for mid, of in MILESTONES
        if mid not in had
    ]


def shown(book: Mapping[str, Any], reach: Mapping[str, bool]) -> dict[str, Any]:
    """state.json's realm.bestiary."""
    met = book["met"]
    return {
        "since": book["since"],
        "met": [
            {"id": c, "first": met[c]["first"], "count": met[c]["count"]}
            for c in CREATURES
            if c in met
        ],
        "ahead": ahead(book, reach),
    }


def trophies(book: Mapping[str, Any] | None) -> list[dict[str, str]]:
    """state.json's realm.trophies: the milestones earned and when, in the order earned."""
    return [{"id": t["id"], "at": t["at"]} for t in book["trophies"]] if book else []


def mend(value: Any) -> tuple[dict[str, Any] | None, list[str]]:
    """The section as the realm file gives it with each part out of form put right, and a line for
    each; None for one that cannot be used at all, which starts again at the next poll. Keys it
    does not know are kept. A day that is not one is left out, and step() starts a new one that is
    not whole."""
    if (
        not isinstance(value, dict)
        or not is_time(value.get("since"))
        or not is_time(value.get("last"))
        or not shallow(value)
    ):
        return None, [STARTS_AGAIN]
    out, said = dict(value), []

    met = value.get("met")
    if not isinstance(met, dict):
        said.append("bestiary.met is not the creatures met")
        met = {}
    out["met"] = {}
    for creature, entry in met.items():
        if creature in CREATURES and _met_ok(creature, entry):
            out["met"][creature] = entry
        else:
            said.append(f"bestiary.met.{creature[:20]} is not a creature met")

    flies = value.get("flies")
    if "flies" not in value or not (flies is None or _whole(flies)):
        said.append("bestiary.flies is not null or a whole number from 0")
        out["flies"] = None

    for part, names in (("counts", COUNTS), ("streaks", STREAKS)):
        given = value.get(part)
        out[part] = dict(given) if isinstance(given, dict) else {}
        for name in names:
            if not _whole(out[part].get(name)):
                said.append(f"bestiary.{part}.{name} is not a whole number from 0")
                out[part][name] = 0

    if not _day_ok(value.get("day")):
        said.append("bestiary.day is not a day watched")
        out.pop("day", None)

    if "behind_s" in value and not _whole(value["behind_s"], 0, earn.BEHIND_S - 1):
        said.append(f"bestiary.behind_s is not a whole number of seconds below {earn.BEHIND_S}")
        del out["behind_s"]

    given, had = value.get("trophies"), set()
    if not isinstance(given, list):
        said.append("bestiary.trophies is not a list")
        given = []
    out["trophies"] = []
    for i, entry in enumerate(given):
        mid = entry.get("id") if isinstance(entry, dict) else None
        if not is_milestone(mid) or mid in had or not is_time(entry.get("at")):
            said.append(f"bestiary.trophies[{i}] is not a milestone and when")
        else:
            had.add(mid)
            out["trophies"].append(entry)
    return out, said


def is_milestone(value: Any) -> bool:
    return isinstance(value, str) and value in FIGURES


def _add(counts: dict[str, int], name: str, n: int) -> None:
    counts[name] = min(counts[name] + n, MOST)


def _meet(met: dict[str, dict], creature: str, n: int, stamp: str) -> dict[str, Any]:
    entry = met.setdefault(creature, {"first": stamp, "count": 0})
    _add(entry, "count", n)
    return entry


def _reached(book: Mapping[str, Any]) -> dict[str, int]:
    """How far each milestone has come. A first stream is not counted, so it is 0 until earned."""
    met, counts, streaks = book["met"], book["counts"], book["streaks"]
    sightings = {c: met[c]["count"] if c in met else 0 for c in CREATURES}
    return {
        "goblin.1": sightings["goblin"],
        "stream.1": 0,
        "rats.1": sightings["rat"],
        "ghost.1": sightings["ghost"],
        "troll.1": sightings["troll"],
        "crow.1": sightings["crow"],
        "goblin.100": sightings["goblin"],
        "flies.1m": sightings["fly"],
        "crates.1000": counts["crates"],
        "backups.500": counts["backups"],
        "backups.year": streaks["backup"],
        "watch.100": streaks["watch"],
        "calm.month": streaks["calm"],
    }


def _whole(value: Any, low: int = 0, high: int = MOST) -> bool:
    return isinstance(value, int) and not isinstance(value, bool) and low <= value <= high


def is_time(value: Any) -> bool:
    """A UTC timestamp as text.iso writes one, of a moment there is."""
    try:
        return isinstance(value, str) and text.iso(text.parse_iso(value)) == value
    except (ValueError, OverflowError):
        return False


def is_date(value: Any) -> bool:
    """A local day as the realm keeps one, YYYY-MM-DD, of the calendar."""
    try:
        return isinstance(value, str) and dt.date.fromisoformat(value).isoformat() == value
    except ValueError:
        return False


def _met_ok(creature: str, entry: Any) -> bool:
    if not isinstance(entry, dict) or not is_time(entry.get("first")):
        return False
    if not _whole(entry.get("count"), 1):
        return False
    return creature not in SPELLS or (
        isinstance(entry.get("up"), bool) and _whole(entry.get("gone_s"), 0, APART_S)
    )


def _day_ok(day: Any) -> bool:
    return (
        isinstance(day, dict)
        and is_date(day.get("day"))
        and all(isinstance(day.get(flag), bool) for flag in DAY_FLAGS)
    )


def shallow(value: Any, depth: int = _DEPTH) -> bool:
    """Whether a value read from JSON is nested no deeper than depth, and so can be copied and
    written again. The realm file is written whole, so one part that cannot be would keep the purse
    from the disk. The recursion stops at depth, so it is safe on a value of any depth."""
    if not isinstance(value, dict | list):
        return True
    parts = value.values() if isinstance(value, dict) else value
    return depth > 0 and all(shallow(v, depth - 1) for v in parts)
