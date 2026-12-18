"""The seasons: which are on, by the local date, for `seasons` in state.json (docs/state.md).

A season is a set of decorations a world lends the household for a few days a year. The pack says
what its items are and where each goes, under the season's id in a world's preset (format 1.10,
docs/packs.md); when a season is on is the collector's alone, so a pack cannot disagree with it.

on(day) gives the seasons on the local date `day`, each { id, from, to }, its first and last day,
both included, as YYYY-MM-DD. The runner passes the date in the collector's timezone
(`collector.timezone`), so the list changes at the first poll after local midnight. Midwinter is on
from 1 December to 1 January, the same dates in both hemispheres: on any day of December, from that
year's 1 December to the next year's 1 January; on 1 January, from the last year's 1 December to
that day. The other ten are listed, so the page and the collector agree on every id, and are never
on yet.

When more than one is on, the first is the one the page shows: the household's own dates, then the
anniversary, then Halloween and Midwinter by their place in the year. Only Midwinter is on today,
so the list is empty or holds it.

It reads no clock and no file and logs nothing.
"""

from __future__ import annotations

import datetime as dt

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
# Midwinter's first day, (month, day); its last is 1 January of the next year.
MIDWINTER_FROM = (12, 1)


def _season(sid: str, first: dt.date, last: dt.date) -> dict[str, str]:
    return {"id": sid, "from": first.isoformat(), "to": last.isoformat()}


def on(day: dt.date) -> list[dict[str, str]]:
    """The seasons on the local date `day`, the first the one to show."""
    out = []
    # The calendar ends at 9999 and starts at 1: a Midwinter that would run past either is left
    # out rather than written with a year that is not a date.
    if (day.month, day.day) >= MIDWINTER_FROM and day.year < dt.MAXYEAR:
        first = dt.date(day.year, *MIDWINTER_FROM)
        out.append(_season("midwinter", first, dt.date(day.year + 1, 1, 1)))
    elif (day.month, day.day) == (1, 1) and day.year > dt.MINYEAR:
        out.append(_season("midwinter", dt.date(day.year - 1, *MIDWINTER_FROM), day))
    return out
