"""The seasons: which are on, by the local date, for `seasons` in state.json (docs/state.md).

A season, or occasion, is a set of decorations a world lends the household for a few days a year.
The pack says what its items are and where each goes, under the season's id in a world's preset
(format 1.10, docs/packs.md); when a season is on is the collector's alone, so a pack cannot
disagree with it.

on(day) gives the seasons on the local date `day`, each { id, from, to }, its first and last day,
both included, as YYYY-MM-DD, and for a date of the household's own its `name`. The runner passes
the date in the collector's timezone (`collector.timezone`), so the list changes at the first poll
after local midnight. Nine come round with the year, each on the fixed dates of NORTH. Three of them
belong to the weather rather than to the calendar, the blossom, midsummer and the harvest, so a
household south of the equator has them on the dates of SOUTH. The other two are a day each: the
anniversary of the day the knight first went on watch, and the household's own dates.

The first is the one the page shows: the household's own date, then the anniversary, then those of
the year, the one that began latest first. Any two of the year's either never meet or one lies
wholly inside the other, in both hemispheres, so the shorter shows while it lasts and the longer
comes back after it.

The household's dates are the shared settings' `dates` (settings.json, kept by the bundled server).
check_dates() is the form of that section, which the server holds a write to, and household_dates()
reads it for the runner. No problem it words quotes a name, a day or a key that was sent, since the
server logs what it refuses and a date names a person.

It reads no clock and no file and logs nothing.
"""

from __future__ import annotations

import calendar
import datetime as dt
import re
import unicodedata
from collections.abc import Iterable
from typing import Any, NamedTuple

# Every season the page lays a pack's layout for: SEASONS of web/js/pack.js, in the same order. A
# pack may give a layout under another id, which is never written here and so never laid.
SEASONS = (
    "midwinter",
    "halloween",
    "anniversary",
    "household",
    "valentine",
    "stpatrick",
    "blossom",
    "pride",
    "solstice",
    "harvest",
    "bonfire",
)
# The year's nine, each with its first and last day, (month, day), both included; Midwinter's last
# is in the next year. web/js/state.js keeps the same nine for the demo (YEAR).
NORTH = {
    "midwinter": ((12, 1), (1, 1)),
    "halloween": ((10, 24), (10, 31)),
    "valentine": ((2, 10), (2, 14)),
    "stpatrick": ((3, 13), (3, 17)),
    "blossom": ((4, 1), (4, 30)),
    "pride": ((6, 1), (6, 30)),
    "solstice": ((6, 18), (6, 24)),
    "harvest": ((9, 20), (10, 19)),
    "bonfire": ((11, 1), (11, 5)),
}
# The same south of the equator: three move by half a year, and the rest keep their days.
SOUTH = {
    **NORTH,
    "blossom": ((10, 1), (10, 31)),
    "solstice": ((12, 18), (12, 24)),
    "harvest": ((3, 20), (4, 19)),
}
# The household's dates: at most so many, each with a name of at most so many characters.
DATES_MAX = 16
NAME_MAX = 24
# The earliest day the knight may have gone on watch. A clock that says less is one not set yet.
FIRST_DAY_MIN = dt.date(2000, 1, 1)
_DAY = re.compile(r"([0-9]{2})-([0-9]{2})")


class Dates(NamedTuple):
    """The household's dates as the collector uses them."""

    # each date that is on, (name, month, day), in the household's order
    own: tuple[tuple[str, int, int], ...] = ()
    # the day the household says the knight first went on watch
    since: dt.date | None = None


# The calendar ----------------------------------------------------------------------------------


def _season(sid: str, first: dt.date, last: dt.date) -> dict[str, str]:
    return {"id": sid, "from": first.isoformat(), "to": last.isoformat()}


def _window(span: tuple, day: dt.date) -> tuple[dt.date, dt.date] | None:
    """The first and last day of the turn of span that day lies in, or None."""
    first, last = span
    over = last < first  # it ends in the next year
    year = day.year - 1 if over and (day.month, day.day) <= last else day.year
    end = year + 1 if over else year
    # The calendar starts at 1 and ends at 9999: a window that would run past either is left out
    # rather than written with a year that is not a date.
    if year < dt.MINYEAR or end > dt.MAXYEAR:
        return None
    found = dt.date(year, *first), dt.date(end, *last)
    return found if found[0] <= day <= found[1] else None


def _falls(day: dt.date, month: int, of_month: int) -> bool:
    """Whether the month and day come round on day: 29 February on the 28th in a common year."""
    if (month, of_month) == (2, 29) and not calendar.isleap(day.year):
        of_month = 28
    return (day.month, day.day) == (month, of_month)


def on(
    day: dt.date,
    *,
    south: bool = False,
    own: Iterable[tuple[str, int, int]] = (),
    first_day: dt.date | None = None,
) -> list[dict[str, str]]:
    """The seasons on the local date `day`, the first the one to show.

    south is whether the household is south of the equator, own its dates as Dates.own has them,
    and first_day the day the knight first went on watch, whose anniversary is on from the year
    after it."""
    out = []
    for name, month, of_month in own:
        if _falls(day, month, of_month):
            # two on one day show as the first
            out.append({**_season("household", day, day), "name": name})
            break
    if (
        first_day is not None
        and day.year > first_day.year
        and _falls(day, first_day.month, first_day.day)
    ):
        out.append(_season("anniversary", day, day))
    year = []
    for sid, span in (SOUTH if south else NORTH).items():
        found = _window(span, day)
        if found is not None:
            year.append((sid, *found))
    # The one that began latest first; two that began together keep the order of SEASONS.
    year.sort(key=lambda s: (-s[1].toordinal(), SEASONS.index(s[0])))
    return out + [_season(*s) for s in year]


# The household's dates -------------------------------------------------------------------------


def is_name(value: Any) -> bool:
    """Whether value is a date's name: 1 to NAME_MAX characters, none of them a control character
    or half of a surrogate pair, which no file could hold, and no space at either end, the
    zero-width one (U+FEFF) among them, which a browser trims as a space and strip() does not."""
    return (
        isinstance(value, str)
        and 1 <= len(value) <= NAME_MAX
        and value == value.strip().strip("\ufeff")
        and not any(unicodedata.category(c) in ("Cc", "Cs") for c in value)
    )


def _month_day(value: Any) -> tuple[int, int] | None:
    """A day of a leap year written MM-DD, as (month, day), or None."""
    found = _DAY.fullmatch(value) if isinstance(value, str) else None
    if found is None:
        return None
    month, of_month = int(found[1]), int(found[2])
    try:
        dt.date(2000, month, of_month)
    except ValueError:
        return None
    return month, of_month


def first_day(value: Any) -> dt.date | None:
    """A day the knight may have gone on watch, a real date written YYYY-MM-DD from FIRST_DAY_MIN
    on, or None."""
    try:
        day = dt.date.fromisoformat(value) if isinstance(value, str) else None
    except ValueError:
        return None
    return day if day is not None and day.isoformat() == value and day >= FIRST_DAY_MIN else None


def check_date(entry: Any, where: str) -> list[str]:
    """Every problem with the form of one of the household's dates, each starting with where."""
    if not isinstance(entry, dict):
        return [f"{where}: must be a table of name, day and on"]
    problems = []
    if not set(entry) <= {"name", "day", "on"}:
        problems.append(f"{where}: names an unknown key; use name, day and on")
    if not is_name(entry.get("name")):
        problems.append(
            f"{where}: name: must be 1 to {NAME_MAX} characters, with no control character and no "
            "space at either end"
        )
    if _month_day(entry.get("day")) is None:
        problems.append(f"{where}: day: must be a day of the year, MM-DD")
    if type(entry.get("on", True)) is not bool:
        problems.append(f"{where}: on: must be true or false")
    return problems


def check_dates(section: Any) -> list[str]:
    """Every problem with the form of the household's dates, one a line, each starting "dates:".

    The section is {"list": [{"name": ..., "day": "MM-DD", "on": true}], "since": "YYYY-MM-DD"},
    both optional: at most DATES_MAX dates, on optional in each, and the day the knight first went
    on watch. A date is named by its place in the list, counted from 1, and never by what it
    holds."""
    if not isinstance(section, dict):
        return ["dates: must be a table of list and since"]
    problems: list[str] = []
    if not set(section) <= {"list", "since"}:
        problems.append("dates: names an unknown key; use list and since")
    given = section.get("list", [])
    if not isinstance(given, list) or len(given) > DATES_MAX:
        problems.append(f"dates: list: must be a list of at most {DATES_MAX} dates")
    else:
        for i, entry in enumerate(given, 1):
            problems += check_date(entry, f"dates: date {i}")
    if "since" in section and first_day(section["since"]) is None:
        problems.append(
            f"dates: since: must be a date from {FIRST_DAY_MIN.isoformat()} on, YYYY-MM-DD"
        )
    return problems


def household_dates(shared: Any) -> Dates:
    """The dates of a parsed settings.json that are on, and its first day on watch. An entry the
    checks refuse is dropped and the rest kept, and so is one past the first DATES_MAX."""
    if not isinstance(shared, dict) or shared.get("v") != 1:
        return Dates()
    section = shared.get("dates")
    if not isinstance(section, dict):
        return Dates()
    given = section.get("list")
    kept = [e for e in given if not check_date(e, "")] if isinstance(given, list) else []
    own = tuple((e["name"], *_month_day(e["day"])) for e in kept[:DATES_MAX] if e.get("on", True))
    return Dates(own, first_day(section.get("since")))
