"""Earning: what one poll pays the knight, and the days on watch and the renown it counts.

step(realm, poll, rates) takes the realm as the realm file holds it, what one poll saw and the
rates, and returns the realm after the poll and what the poll paid. It reads no clock and no file
and logs nothing, so tools/realm-sim.py runs the very same rules over a hundred invented days.

Money is whole numbers, never floating point (the purse's `crowns` and its `carry`, the fraction
in millionths of a crown), so a year of ten-second polls adds up exactly.

The wage is paid for the seconds since the last poll, at most MAX_POLLS intervals of them, so a
collector stopped for a night earns nothing for it. Its hourly rate is the wage and each device on
watch (up, down or unknown alike), times the level factor of the first condition (work_times at
work, sleep_times asleep, 1 at every other level and with no condition at all), times the preset.

The bounties pay their rate times the preset for what this poll saw, each at most CAPS a local day
(flies by the hundred). The counts past a cap are still tallied in the day's counts:

  goblin  the `count` of each ip_banned event
  crate   the `count` of each import event
  flies   the `count` of each ad_blocked event, at most FLIES_EVENT_MAX an event
  backup  the `count` of each backup_done event
  update  `updating` in the list at the last poll and not at this one
  stream  the fall in the streams' playing count since the last poll
  fix     each condition at warning or critical at the last poll and gone from the list now;
          renown counts every one, past the cap too

A day on watch is a local calendar day through which the collector polled with no gap longer than
the larger of GAP_MIN_S and MAX_POLLS intervals. Its bonus (day_bonus times the preset) and its
renown are paid at the first poll after the midnight that ends it, into the new day's tally. A
day the collector was not running at the start of earns nothing, so the first day never does.

A clock that goes back keeps the day it had, since a box with no clock battery starts in the past
for some minutes. Once the polls have given an earlier date for BEHIND_S on end, as put_back()
counts them in the day on watch's `behind_s`, that date is taken: the tallies and the caps start
again for it, and its day on watch is not clean, so it pays no bonus and the next day can.

Gold earned during an alert is earned as at any other level: holding the tally's figures still is
the page's. alert() says whether a condition at warning or critical is active, which is when the
knight does not shop.
"""

from __future__ import annotations

import datetime as dt
from collections.abc import Mapping, Sequence
from dataclasses import dataclass
from typing import Any

from collector import schema, text

# A crown in the purse's carry.
MICRO = 1_000_000

# The rates at the normal preset, and the preset: the page's own defaults of the [economy] table of
# collector/settings-schema.json, the one place they are written down (knight_shops, which is
# not a rate, left out). These, CAPS, RENOWN_DAY, RENOWN_FIX, LADDER and TAVERN are the numbers
# tools/realm-sim.py tunes against the pace: a first purchase on the first evening, the grandest
# purchase, the tavern, after about three months, wages the bulk of income. The schema is read
# once, at import.
DEFAULTS: dict[str, Any] = {
    s["key"]: s["page_default"] for s in schema.settings("economy") if s["key"] != "knight_shops"
}
# Every rate, wages and bounties alike, is multiplied by its preset's factor.
PRESETS = {"slow": 0.5, "normal": 1, "fast": 2}

# The most each bounty pays for in a local day, flies in flies (paid by the hundred).
CAPS = {
    "goblin": 25,
    "crate": 10,
    "flies": 600,
    "backup": 4,
    "update": 4,
    "stream": 10,
    "fix": 20,
}
FLIES_PER = 100
FLIES_EVENT_MAX = 8

# Renown: so much for each day on watch and each fault fixed. The rates and the preset leave it be.
RENOWN_DAY = 10
RENOWN_FIX = 1

# The price ladder the shop is priced from, cheapest first: the simulator shops against it. The
# shop's ten decorations, 40 to 20,000, and between them the seven home upgrades of format 1.11:
# the great banner 200, the striped pavilion 400, the palisade 800, the copper hood 1,500, the
# four-poster bed 3,000, the stone wall 4,000 and the tavern 12,000. 61,770 crowns in all.
LADDER = (
    40, 80, 150, 200, 300, 400, 600, 800, 1200, 1500, 2500, 3000, 4000, 5000, 10000, 12000, 20000,
)  # fmt: skip
# The tavern's price, the grandest purchase: the one the simulator's target of about three months
# is on. The Royal crown, the last of the ladder, comes some weeks after it.
TAVERN = 12000

# A poll's wage counts at most this many intervals, and a day on watch breaks at a gap longer than
# the larger of GAP_MIN_S and this many intervals.
MAX_POLLS = 3
GAP_MIN_S = 300

# How long the polls must have given an earlier date than the day kept before it is taken.
BEHIND_S = 3600

# Every earner, in the order the tallies list them, and the rate key of each.
EARNERS = ("wage", "goblin", "crate", "flies", "backup", "update", "stream", "fix", "day")
RATE_KEYS = {
    "goblin": "goblin_bounty",
    "crate": "crate_bounty",
    "flies": "flies_bounty",
    "backup": "backup_bounty",
    "update": "update_bounty",
    "stream": "stream_bounty",
    "fix": "fix_reward",
    "day": "day_bonus",
}
# The events that pay, and their earner.
EVENT_EARNERS = {
    "ip_banned": "goblin",
    "import": "crate",
    "ad_blocked": "flies",
    "backup_done": "backup",
}
# The levels whose factor is not 1, and their rate key.
LEVEL_TIMES = {"work": "work_times", "sleep": "sleep_times"}
FAULT_LEVELS = frozenset({"warning", "critical"})


@dataclass(frozen=True)
class Poll:
    """What one poll saw."""

    at: dt.datetime  # when, UTC
    day: str  # the local date, YYYY-MM-DD, in the collector's time zone
    interval_s: float
    conditions: Sequence[Mapping[str, Any]] = ()  # state.json's, highest priority first
    events: Sequence[Mapping[str, Any]] = ()  # those raised at this poll
    devices: int = 0  # the devices on watch
    streams: int | None = None  # the playing count, None when it is not known
    # The first poll since the collector started: its conditions were judged afresh, so a
    # condition missing from them has not cleared, and nothing is paid for leaving the list.
    started: bool = False


def poll_from_state(
    state: Mapping[str, Any], at: dt.datetime, day: str, started: bool = False
) -> Poll:
    """A Poll from the state the collector is about to write, at.

    The state's events are the last 20 the collector kept, for the page; only those raised at this
    poll, stamped with its time, are the poll's, so an event pays once however long it is listed.
    """
    facts = state.get("facts") or {}
    devices = facts.get("devices") or {}
    streams = facts.get("streams")
    stamp = text.iso(at)
    return Poll(
        at=at,
        day=day,
        interval_s=state["interval_s"],
        conditions=state.get("conditions") or (),
        events=[e for e in state.get("events") or () if e.get("at") == stamp],
        devices=len(devices.get("list") or ()),
        streams=streams.get("count") if streams else None,
        started=started,
    )


def alert(conditions: Sequence[Mapping[str, Any]]) -> bool:
    """Whether a condition at warning or critical is active."""
    return any(c.get("level") in FAULT_LEVELS for c in conditions)


def renown(realm: Mapping[str, Any]) -> int:
    """The figure the page shows for the realm's service."""
    r = realm.get("renown") or {}
    return RENOWN_DAY * r.get("days", 0) + RENOWN_FIX * r.get("fixes", 0)


def hourly(
    rates: Mapping[str, Any], conditions: Sequence[Mapping[str, Any]], devices: int
) -> float:
    """The wage an hour, in crowns, for this level, these devices and the preset."""
    level = conditions[0].get("level") if conditions else None
    times = rates[LEVEL_TIMES[level]] if level in LEVEL_TIMES else 1
    return (rates["wage"] + rates["device_wage"] * devices) * times * _preset(rates)


def put_back(
    section: Mapping[str, Any], earlier: bool, gap: float | None, broken: bool
) -> tuple[int, bool]:
    """The seconds on end that the polls have given an earlier date than the day kept, and whether
    this poll takes that date, for the section of the realm file that counts them in `behind_s`.

    earlier says whether this poll's date is the earlier one, gap is the seconds since the last
    poll and broken whether it is one a day on watch breaks at: the hour then starts again, so all
    of it was watched. bestiary.py keeps its own day by the same rule."""
    if not earlier or broken:
        return 0, False
    behind = section.get("behind_s", 0) + int(max(gap or 0, 0))
    return (0, True) if behind >= BEHIND_S else (behind, False)


def step(
    realm: Mapping[str, Any], poll: Poll, rates: Mapping[str, Any]
) -> tuple[dict[str, Any], dict[str, int]]:
    """The realm after this poll, and what it paid, in millionths of a crown by earner.

    The realm given is not changed. A realm with none of the sections earning keeps (a new one) is
    started: its first poll pays no wage, since there is no last poll, and its day is not clean.
    """
    at = text.parse_iso(text.iso(poll.at))
    stamp = text.iso(at)
    out = dict(realm)
    pay: dict[str, int] = {}
    units: dict[str, int] = {}

    # The gap since the last poll, and whether the clock was put back for good.
    today, watch = realm.get("today"), realm.get("watch")
    gap = (at - text.parse_iso(watch["last"])).total_seconds() if watch else None
    broken = gap is None or gap > max(GAP_MIN_S, MAX_POLLS * poll.interval_s)
    earlier = any(kept and poll.day < kept["day"] for kept in (today, watch))
    behind, back = put_back(watch or {}, earlier, gap, broken)

    if today is None or poll.day > today["day"] or (back and poll.day < today["day"]):
        today = {"day": poll.day, "crowns": {}, "counts": {}, "carry": {}}
    else:
        today = {
            "day": today["day"],
            "crowns": dict(today["crowns"]),
            "counts": dict(today["counts"]),
            "carry": dict(today.get("carry") or {}),
        }
    counts = today["counts"]
    rnw = dict(realm.get("renown") or {"days": 0, "fixes": 0})

    # The day on watch.
    if watch is None or (back and poll.day < watch["day"]):
        watch = {"day": poll.day, "since": stamp, "last": stamp, "clean": False}
    elif poll.day > watch["day"]:
        if watch["clean"] and not broken:
            units["day"] = 1
            rnw["days"] += 1
        watch = {"day": poll.day, "since": stamp, "last": stamp, "clean": not broken}
    else:
        watch = {**watch, "last": stamp, "clean": watch["clean"] and not broken}
    watch.pop("behind_s", None)
    if behind:
        watch["behind_s"] = behind

    # The wage.
    if gap is not None and gap > 0:
        seconds = int(min(gap, MAX_POLLS * poll.interval_s))
        micro = _micro(hourly(rates, poll.conditions, poll.devices)) * seconds // 3600
        if micro:
            pay["wage"] = micro

    # The events.
    seen: dict[str, int] = {}
    for event in poll.events:
        earner = EVENT_EARNERS.get(event.get("type"))
        if earner is None:
            continue
        n = max(0, int(event.get("count", 1)))
        if earner == "flies":
            n = min(n, FLIES_EVENT_MAX)
        seen[earner] = seen.get(earner, 0) + n

    # What changed since the last poll.
    ids = {c.get("id") for c in poll.conditions}
    track = realm.get("track")
    if track is not None and not poll.started:
        if track.get("updating") and "updating" not in ids:
            seen["update"] = 1
        before = track.get("streams")
        if before is not None and poll.streams is not None and poll.streams < before:
            seen["stream"] = before - poll.streams
        fixed = sum(1 for f in track.get("faults", ()) if f not in ids)
        if fixed:
            seen["fix"] = fixed
            rnw["fixes"] += fixed
    out["track"] = {
        "updating": "updating" in ids,
        "streams": poll.streams,
        "faults": [c.get("id") for c in poll.conditions if c.get("level") in FAULT_LEVELS],
    }

    for earner, n in seen.items():
        before = counts.get(earner, 0)
        counts[earner] = before + n
        cap = CAPS[earner]
        if earner == "flies":
            units["flies"] = min(before + n, cap) // FLIES_PER - min(before, cap) // FLIES_PER
        else:
            units[earner] = min(before + n, cap) - min(before, cap)

    if units:
        factor = _preset(rates)
        for earner, n in units.items():
            amount = _micro(rates[RATE_KEYS[earner]] * factor) * n
            if amount:
                pay[earner] = amount

    # Into the purse, and into the day's tally by earner.
    purse = realm.get("purse") or {"crowns": 0, "carry": 0}
    carry = purse["carry"] + sum(pay.values())
    whole = carry // MICRO
    out["purse"] = {"crowns": purse["crowns"] + whole, "carry": carry % MICRO}
    out["earned"] = realm.get("earned", 0) + whole
    crowns, carries = today["crowns"], today["carry"]
    for earner, micro in pay.items():
        c = carries.get(earner, 0) + micro
        if c >= MICRO:
            crowns[earner] = crowns.get(earner, 0) + c // MICRO
        carries[earner] = c % MICRO

    out["today"] = today
    out["watch"] = watch
    out["renown"] = rnw
    return out, pay


def _preset(rates: Mapping[str, Any]) -> float:
    return PRESETS.get(rates.get("preset", "normal"), 1)


def _micro(crowns: float) -> int:
    return round(crowns * MICRO)
