"""The diary: the day being lived, the night's report, and the days closed but not yet put away.

step(diary, look) takes the realm file's `diary` section (None when it has none yet) and what one
poll saw, and returns the section after the poll. As earn.py and bestiary.py, it reads no clock and
no file and logs nothing. report() and tally() are what state.json says of the section, and mend()
is collector/realm/file.py's check of it. collector/realm/chronicle.py keeps the closed days.

A page is what one day, or one night, held: a `tally`, at most FAULTS_MAX `faults`, and in `more`
how many were left out. The tally counts what the poll's earning counted, before any cap, with the
flies as the bestiary counts them and the whole crowns put in the purse.

A fault is a condition at warning or critical. Only its id, its level and its times are kept, never
its headline or its detail. Every check of [[sources.json]] is kept as `check`, since the owner
chose its name, so all the checks at one level are one fault, up while any of them is.

  level the highest it has reached, which does not fall back: a page still open has a warning that
        turns critical as critical, and a day closed before that as the warning it knew
  from  when it began, by the first poll that saw it, whatever later polls or a restart say
  to    the last poll that saw it, or null while it goes on, and then `on` is true
  cut   true when the collector stopped while it was up and it was gone at the first poll after,
        so it lasted at least that long

A fault back within bestiary.APART_S of its end is the same one going on, the time away counted as
the bestiary counts it. A fault is on the page of every day it touched, with its true `from`.

A day is a local date. It closes at the first poll of a later one, and goes to `closed` until the
chronicle has it. A day with no poll leaves nothing.

A clock put back keeps the day it had, since a box without a clock battery starts in the past for
some minutes. After BEHIND_S on end at an earlier date (`behind_s`) the open page takes that date,
with what it holds, and what the day closed last (`before`) held when that was the same date: the
chronicle replaces a day by the one closed after it, so the second must hold the first. No time on
the page is then later than the present, and a night that begins later is dropped.

The night runs from look.night's start to its end by the local clock, and from 23:00 to 07:00 when
the two are the same time. Its page takes the polls between them and is given out from waking until
noon. After waking only the faults already on it are followed, to the moment they end.
"""

from __future__ import annotations

import datetime as dt
from collections.abc import Mapping, Sequence
from dataclasses import dataclass, field
from typing import Any

from collector import text
from collector.config import CONDITION_IDS
from collector.realm import bestiary, earn
from collector.realm.bestiary import is_date, is_time, is_whole

# The six counts of a tally, in the order they are given in.
COUNTS = ("goblins", "flies", "crates", "backups", "streams", "crowns")
FAULTS_MAX = 24
# The most closed days that wait for the chronicle.
CLOSED_MAX = 31
# What a check's condition is kept as, in place of its id, which holds the owner's name for it.
CHECK = "check"
FAULT_IDS = (*CONDITION_IDS, CHECK)
# The night when [conditions.night] gives none, its start being its end.
NIGHT = ("23:00", "07:00")
# The report hangs until local noon, or this long after waking when that is later.
REPORT_MIN = dt.timedelta(hours=3)

# How long the clock must give an earlier date before the diary takes it.
BEHIND_S = 3600

STARTS_AGAIN = "diary is not as the diary keeps it, so it starts again"


@dataclass(frozen=True)
class Look:
    """What one poll saw, for the diary."""

    at: dt.datetime  # when, UTC
    day: str  # the local date, YYYY-MM-DD, in the collector's time zone
    interval_s: float
    tz: dt.tzinfo = dt.UTC  # the collector's time zone
    night: tuple[str, str] = NIGHT  # [conditions.night]'s start and end, HH:MM
    conditions: Sequence[Mapping[str, Any]] = ()  # state.json's
    tally: Mapping[str, int] = field(default_factory=dict)  # what this poll counted, by COUNTS
    # The first poll since the collector started: a condition missing from it may only not have
    # been judged yet, so the fault's end is not known.
    started: bool = False


def page() -> dict[str, Any]:
    """A day or a night with nothing in it."""
    return {"tally": dict.fromkeys(COUNTS, 0), "faults": [], "more": 0}


def step(diary: Mapping[str, Any] | None, look: Look) -> dict[str, Any]:
    """The section after this poll. The section given is not changed."""
    at = text.parse_iso(text.iso(look.at))
    stamp = text.iso(at)
    most = earn.MAX_POLLS * look.interval_s
    if diary is None:
        diary = {"day": look.day, **page(), "open": {}, "night": None}
    last = diary.get("last")
    gap = None if last is None else (at - text.parse_iso(last)).total_seconds()
    broken = gap is None or gap > max(earn.GAP_MIN_S, most)
    passed = 0 if gap is None else int(min(max(gap, 0), most))
    today = _copy(diary)
    night = None if diary["night"] is None else {**diary["night"], **_copy(diary["night"])}

    # The faults gone since the last poll, in the day and the night that poll was in.
    up = _up(look.conditions, stamp)
    kept: dict[str, dict[str, Any]] = {}
    for key, entry in diary["open"].items():
        if "gone_s" in entry:
            away = entry["gone_s"] + passed
            if away >= bestiary.APART_S:
                continue
        elif key not in up:
            away = 0
            ended = _fault(key, entry, max(last, entry["since"]), cut=broken or look.started)
            _put(today, ended)
            if night is not None:
                _put(night, ended, new=False)
        if key in up:
            kept[key] = {"level": _higher(entry, up[key]), "since": entry["since"]}
        else:
            kept[key] = {**entry, "gone_s": away}
    for key, entry in up.items():
        kept.setdefault(key, entry)

    # The turn of the day.
    day, closed, before = diary["day"], list(diary.get("closed", ())), diary.get("before")
    behind = 0
    if look.day > day:
        before = {"day": day, **today}
        closed = sorted([*closed, before], key=lambda d: d["day"])[-CLOSED_MAX:]
        day, today = look.day, page()
    elif look.day < day:
        # A gap starts the hour again, so what is added here was watched.
        behind = 0 if broken else diary.get("behind_s", 0) + int(max(gap, 0))
    if behind >= BEHIND_S:
        for was in (before, *closed):
            if was is not None and was["day"] == look.day:
                today = _joined(was, today)
                break
        closed = [d for d in closed if d["day"] != look.day]
        day, before, behind = look.day, None, 0
        # The pages and what is open alike, so that a fault still up stays one.
        today = _no_later(today, stamp)
        kept = {key: {**entry, "since": min(entry["since"], stamp)} for key, entry in kept.items()}
        if night is not None:
            night = {**night, **_no_later(night, stamp)} if night["from"] <= stamp else None

    # The night: a new one, the same one, or the poll it ended at.
    span = night_at(at, look.tz, *look.night)
    if span is not None and (night is None or night["from"] != span["from"]):
        # Cut too when a poll since its start was not counted, as after a change of the setting.
        missed = broken or last >= span["from"]
        night = {**span, **page(), **({"cut": True} if missed else {})}
    elif span is not None:
        night.update(span)
    if night is not None and broken and last is not None and last < night["woke"]:
        night["cut"] = True

    # What goes on, and what this poll counted.
    for key, entry in kept.items():
        if "gone_s" not in entry:
            _put(today, _fault(key, entry))
            if night is not None:
                _put(night, _fault(key, entry), new=span is not None)
    _add(today["tally"], look.tally)
    if span is not None:
        _add(night["tally"], look.tally)

    out = {**diary, "day": day, "last": stamp, **today, "open": kept, "night": night}
    for key, value in (("closed", closed), ("before", before), ("behind_s", behind)):
        out.pop(key, None)
        if value:
            out[key] = value
    return out


def night_at(at: dt.datetime, tz: dt.tzinfo, start: str, end: str) -> dict[str, str] | None:
    """The night that at lies in: when it began, when it ends and until when its report hangs, in
    UTC; None by day."""
    if start == end:
        start, end = NIGHT
    begins, ends = dt.time.fromisoformat(start), dt.time.fromisoformat(end)
    today = at.astimezone(tz).date()
    for first in (today - dt.timedelta(days=1), today):
        last = first if begins < ends else first + dt.timedelta(days=1)
        came = dt.datetime.combine(first, begins, tzinfo=tz).astimezone(dt.UTC)
        woke = dt.datetime.combine(last, ends, tzinfo=tz).astimezone(dt.UTC)
        if came <= at < woke:
            noon = dt.datetime.combine(last, dt.time(12), tzinfo=tz).astimezone(dt.UTC)
            until = max(noon, woke + REPORT_MIN)
            return {"from": text.iso(came), "woke": text.iso(woke), "until": text.iso(until)}
    return None


def report(diary: Mapping[str, Any] | None, at: dt.datetime) -> dict[str, Any] | None:
    """state.json's realm.report at a moment: the last night's page from waking until noon, or
    None. A fault still going on has no `to`. One whose id this release does not know, as after a
    newer one wrote the file, is only counted in `more`."""
    night = diary["night"] if diary else None
    if night is None or not night["woke"] <= text.iso(at) < night["until"]:
        return None
    known = [f for f in night["faults"] if f["id"] in FAULT_IDS]
    out = {
        "from": night["from"],
        "woke": night["woke"],
        "until": night["until"],
        "tally": {name: night["tally"][name] for name in COUNTS},
        "faults": [
            {k: f[k] for k in ("id", "level", "from", "to", "cut") if f.get(k) is not None}
            for f in known
        ],
        "more": min(night["more"] + len(night["faults"]) - len(known), bestiary.MOST),
    }
    return {**out, "cut": True} if night.get("cut") else out


def tally(diary: Mapping[str, Any] | None) -> dict[str, int]:
    """state.json's realm.today_tally: the open day's, all 0 when there is none."""
    return {name: diary["tally"][name] if diary else 0 for name in COUNTS}


def mend(value: Any) -> tuple[dict[str, Any] | None, list[str]]:
    """The section as the realm file gives it, or None and a line for one out of form, which starts
    again at the next poll. Keys it does not know are kept."""
    night = value.get("night") if isinstance(value, dict) else None
    good = (
        isinstance(value, dict)
        and bestiary.is_writable(value)
        and is_day(value)
        and is_time(value.get("last"))
        and isinstance(value.get("open"), dict)
        and all(_open_ok(key, entry) for key, entry in value["open"].items())
        and "night" in value
        and (night is None or _night_ok(night))
        and isinstance(value.get("closed", []), list)
        and len(value.get("closed", [])) <= CLOSED_MAX
        and all(is_day(day) for day in value.get("closed", []))
        and ("before" not in value or is_day(value["before"]))
        and is_whole(value.get("behind_s", 0), 0, BEHIND_S)
    )
    return (value, []) if good else (None, [STARTS_AGAIN])


def is_tally(value: Any) -> bool:
    return isinstance(value, dict) and all(is_whole(value.get(name)) for name in COUNTS)


def is_day(value: Any) -> bool:
    """Whether a value is a day with its page, as the chronicle holds one."""
    return isinstance(value, dict) and is_date(value.get("day")) and _page_ok(value)


def _page_ok(value: Mapping[str, Any]) -> bool:
    faults = value.get("faults")
    return (
        is_tally(value.get("tally"))
        and isinstance(faults, list)
        and len(faults) <= FAULTS_MAX
        and all(_fault_ok(f) for f in faults)
        and is_whole(value.get("more"))
    )


def _fault_ok(f: Any) -> bool:
    # An id is held to its form alone, so a later release's fault does not cost the day it is in.
    return (
        isinstance(f, dict)
        and isinstance(f.get("id"), str)
        and f["id"].replace("_", "").isalnum()
        and f.get("level") in ("warning", "critical")
        and is_time(f.get("from"))
        and "to" in f
        and (f["to"] is None or is_time(f["to"]))
    )


def _open_ok(key: str, entry: Any) -> bool:
    return (
        isinstance(entry, dict)
        and _fault_ok({"id": key.partition(":")[0], "from": entry.get("since"), "to": None} | entry)
        and is_whole(entry.get("gone_s", 0), 0, bestiary.APART_S)
    )


def _night_ok(night: Any) -> bool:
    return (
        isinstance(night, dict)
        and all(is_time(night.get(key)) for key in ("from", "woke", "until"))
        and _page_ok(night)
    )


def _up(conditions: Sequence[Mapping[str, Any]], stamp: str) -> dict[str, dict[str, str]]:
    """The faults up now, by the key each is open under: a condition's id, and for every check at
    one level `check:<level>`, never its name."""
    up: dict[str, dict[str, str]] = {}
    for c in conditions:
        cid, level = str(c.get("id")), c.get("level")
        if level not in earn.FAULT_LEVELS:
            continue
        if cid.startswith(CHECK + ":"):
            cid = f"{CHECK}:{level}"
        elif cid not in CONDITION_IDS:
            continue
        since = min(c.get("since") or stamp, stamp)
        if cid not in up or since < up[cid]["since"]:
            up[cid] = {"level": level, "since": since}
    return up


def _fault(key: str, entry: Mapping[str, Any], to: str | None = None, cut: bool = False) -> dict:
    out = {
        "id": key.partition(":")[0],
        "level": entry["level"],
        "from": entry["since"],
        "to": to,
    }
    if to is None:
        out["on"] = True
    elif cut:
        out["cut"] = True
    return out


def same(a: Mapping[str, Any], b: Mapping[str, Any]) -> bool:
    """Whether two entries are one fault, on one page or on two. The level tells two apart for the
    checks alone: any other fault may have risen since."""
    keys = ("id", "from", "level") if a["id"] == CHECK else ("id", "from")
    return all(a[key] == b[key] for key in keys)


def _higher(a: Mapping[str, Any], b: Mapping[str, Any]) -> str:
    return "critical" if "critical" in (a["level"], b["level"]) else "warning"


def _joined(first: Mapping[str, Any], then: Mapping[str, Any]) -> dict[str, Any]:
    """One page of two parts of a day."""
    out = _copy(first)
    _add(out["tally"], then["tally"])
    out["more"] = min(out["more"] + then["more"], bestiary.MOST)
    for fault in then["faults"]:
        _put(out, fault)
    return out


def _no_later(on: Mapping[str, Any], stamp: str) -> dict[str, Any]:
    """A page with no time later than stamp."""
    out = {**_copy(on), "faults": []}
    for f in on["faults"]:
        to = None if f["to"] is None else min(f["to"], stamp)
        _put(out, {**f, "from": min(f["from"], stamp), "to": to})
    return out


def _put(on: dict[str, Any], fault: dict[str, Any], new: bool = True) -> None:
    """Writes a fault on a page, over its own entry when it has one, and not at all when it has
    none and new is false. On a full page it takes the place of the oldest that has ended, a
    warning before a critical one. One always has: there are fewer ids than places."""
    faults = on["faults"]
    for i, f in enumerate(faults):
        if same(f, fault):
            faults[i] = fault
            return
    if not new:
        return
    if len(faults) >= FAULTS_MAX:
        ended = [f for f in faults if f["to"] is not None]
        faults.remove(min(ended or faults, key=lambda f: f["level"] == "critical"))
        on["more"] = min(on["more"] + 1, bestiary.MOST)
    faults.append(fault)


def _add(to: dict[str, int], counts: Mapping[str, int]) -> None:
    """Adds counts to a tally. No count on a page falls, whatever a poll says."""
    for name in COUNTS:
        to[name] = min(to[name] + max(counts.get(name, 0), 0), bestiary.MOST)


def _copy(on: Mapping[str, Any]) -> dict[str, Any]:
    return {"tally": dict(on["tally"]), "faults": list(on["faults"]), "more": on["more"]}
