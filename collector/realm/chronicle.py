"""The chronicle: chronicle.json, the days the diary has closed, a year of them, then a line a
month for good.

    {"v": 1, "since": "2026-01-11",
     "days": [{"day": "2026-03-13", "tally": {...}, "faults": [...], "more": 0}],
     "months": [{"month": "2025-02", "days": 28, "tally": {...}, "faults": 6, "down_s": 5400}],
     "left": ["2025-03-12"]}

It is a file of its own in the collector's state folder, since the realm file is written every
minute and read whole, with a copy in the output folder for the page. A day is as
collector/realm/diary.py closes it, and the days stand by date. since is the earliest day ever kept.

The newest DAYS days are kept whole, fewer only when the file would pass MAX_FILE. A day that leaves
is added to its month's line:

  days    the days that have left
  tally   the sum of their tallies
  faults  each fault once, on the last day that has it, and those a full day left out
  down_s  the seconds with a critical fault up, the whole of each fault its day has as critical,
          overlaps counted once, each day giving only the part that lies in it

add() is the whole rule for a day, and is safe to repeat: the newest day is replaced, and any other
date that is there, or is among the LEFT that left last (`left`), stays as it is. So a collector
that stops after writing this file and before the realm file closes the same days again and changes
nothing. A day older than the newest, as after a clock that was ahead, goes in at its place. This
module reads no clock; the writes are the caller's (collector/realm/shop.py), through
store.atomic_write.
"""

from __future__ import annotations

import datetime as dt
import json
import os
import re
from collections.abc import Mapping
from typing import Any

from collector import text
from collector.realm import bestiary, diary
from collector.realm.bestiary import is_date, is_whole
from collector.store import read_small

FILE = "chronicle.json"
# The file as it stood before the admin page's last reset of the realm.
PREVIOUS = "chronicle.previous.json"
VERSION = 1
MAX_FILE = 512 * 1024
DAYS = 366
# How many of the dates that left are kept, so that one closed again is not counted twice: as many
# as can wait in the diary.
LEFT = diary.CLOSED_MAX
_MONTH = re.compile(r"^\d{4}-(?:0[1-9]|1[0-2])$")


def add(book: Mapping[str, Any] | None, day: Mapping[str, Any], tz: dt.tzinfo) -> dict[str, Any]:
    """The chronicle with a closed day in it, None being one not begun. tz is the time zone its
    days are local to."""
    book = {"v": VERSION, "since": day["day"], "days": [], "months": []} if book is None else book
    days, date = list(book["days"]), day["day"]
    if days and date == days[-1]["day"]:
        days.pop()
    elif date in book.get("left", ()) or any(d["day"] == date for d in days):
        return dict(book)
    days = sorted([*days, day], key=lambda d: d["day"])
    out = {**book, "since": min(book["since"], date), "days": days}
    while len(out["days"]) > DAYS or (len(out["days"]) > 1 and len(dump(out)) > MAX_FILE):
        out = _leave(out, tz)
    return out


def down_s(day: Mapping[str, Any], tz: dt.tzinfo) -> int:
    """The seconds of a day with a critical fault up."""
    date = dt.date.fromisoformat(day["day"])
    start, end = (
        dt.datetime.combine(d, dt.time(), tzinfo=tz).astimezone(dt.UTC)
        for d in (date, date + dt.timedelta(days=1))
    )
    spans = sorted(
        (text.parse_iso(f["from"]), end if f["to"] is None else text.parse_iso(f["to"]))
        for f in day["faults"]
        if f["level"] == "critical"
    )
    total, reached = 0, start
    for began, ended in spans:
        began, ended = max(began, reached), min(ended, end)
        if ended > began:
            total += int((ended - began).total_seconds())
            reached = ended
    return total


def _leave(book: Mapping[str, Any], tz: dt.tzinfo) -> dict[str, Any]:
    """The chronicle with its oldest day gone into its month's line."""
    day, *days = book["days"]
    month = day["day"][:7]
    lines = {line["month"]: line for line in book["months"]}
    line = lines.get(month) or {
        "month": month,
        "days": 0,
        "tally": dict.fromkeys(diary.COUNTS, 0),
        "faults": 0,
        "down_s": 0,
    }
    later = days[0]["faults"] if days else ()
    over = sum(1 for f in day["faults"] if not any(diary.same(f, g) for g in later))
    lines[month] = {
        **line,
        "days": line["days"] + 1,
        "tally": {
            name: min(line["tally"][name] + day["tally"][name], bestiary.MOST)
            for name in diary.COUNTS
        },
        "faults": min(line["faults"] + over + day["more"], bestiary.MOST),
        "down_s": line["down_s"] + down_s(day, tz),
    }
    left = [*book.get("left", ()), day["day"]][-LEFT:]
    return {**book, "days": days, "months": [lines[m] for m in sorted(lines)], "left": left}


def dump(book: Mapping[str, Any]) -> bytes:
    """The bytes of a chronicle."""
    return (json.dumps(book, ensure_ascii=False, separators=(",", ":")) + "\n").encode("utf-8")


def parse(data: bytes) -> tuple[dict[str, Any] | None, str, list[str]]:
    """A chronicle's bytes: (the chronicle, how it read, the reasons). How is "ok", with a line for
    each day or month out of form, which is left out alone; "newer", to be left as it is; or
    "damaged", to be set aside."""
    try:
        raw = json.loads(data.decode("utf-8"))
    except (ValueError, RecursionError):
        return None, "damaged", ["not JSON"]
    if not isinstance(raw, dict):
        return None, "damaged", ["not an object"]
    if not is_whole(raw.get("v"), 1):
        return None, "damaged", ["v is not a version"]
    if raw["v"] > VERSION:
        return None, "newer", [f"version {raw['v']}"]
    if (
        not is_date(raw.get("since"))
        or not isinstance(raw.get("days"), list)
        or not isinstance(raw.get("months"), list)
        or not isinstance(raw.get("left", []), list)
        or not bestiary.is_writable(raw)
    ):
        return None, "damaged", ["since, days, months or left is of the wrong type"]
    out, said = dict(raw), []
    for part, key, ok in (("days", "day", diary.is_day), ("months", "month", _is_month)):
        out[part] = []
        for i, entry in enumerate(raw[part]):
            if ok(entry) and (not out[part] or entry[key] > out[part][-1][key]):
                out[part].append(entry)
            else:
                said.append(f"{part}[{i}] is not a {key}, or not after the one before")
    return out, "ok", said


def _is_month(value: Any) -> bool:
    return (
        isinstance(value, dict)
        and isinstance(value.get("month"), str)
        and bool(_MONTH.fullmatch(value["month"]))
        and diary.is_tally(value.get("tally"))
        and all(is_whole(value.get(key)) for key in ("days", "faults", "down_s"))
    )


def load(folder: str, now: dt.datetime) -> tuple[dict[str, Any] | None, str, list[str]]:
    """The chronicle of the state folder, how it read and the log's lines. How is "ok"; "newer",
    left as it is; or "missing", with none there or a damaged one set aside as
    chronicle.damaged-<time>.json, for a new one to begin."""
    path = os.path.join(folder, FILE)
    try:
        book, how, said = parse(read_small(path, MAX_FILE))
    except FileNotFoundError:
        return None, "missing", []
    except OSError as exc:
        book, how, said = None, "damaged", [exc.strerror or str(exc)]
    if how == "ok":
        return book, how, [f"{FILE} mended: {s}" for s in said]
    if how == "newer":
        return None, how, [f"{FILE} is of a newer {said[0]}; left as it is, and the days wait"]
    aside = f"chronicle.damaged-{now.astimezone(dt.UTC):%Y%m%dT%H%M%SZ}.json"
    os.replace(path, os.path.join(folder, aside))
    return None, "missing", [f"{FILE} damaged ({'; '.join(said)}); set aside as {aside}"]
