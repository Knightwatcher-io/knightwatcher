#!/usr/bin/env python3
"""The realm's simulator: the earning rules of collector/realm/earn.py run over invented households.

Each profile is a household's day repeated with noise, seeded so a run is the same each time: night
from 23:00 to 07:00, a spell at work, the evening's streams, a fault now and then, the devices on
watch, and each event's daily mean drawn as a Poisson count spread over the day. A run starts at
18:00 on an invented day and steps every interval through earn.step and the knight's shopping
against earn.LADDER: the head of the list, cheapest first, bought once the purse covers it, at most
one a poll, and never while a condition at warning or critical is active. The ladder is the shop's
decorations and the home upgrades together, and an upgrade is bought as a decoration is. Every
profile is run at every preset on the same seeded days, so the presets compare like for like.

  tools/realm-sim.py                     the report: every profile at every preset, 100 days
  tools/realm-sim.py --check             the report, then the pace's targets; exits 1 on a miss
  tools/realm-sim.py --profile typical --preset normal --days 10
  tools/realm-sim.py --replay day.json   what one recorded day should have earned

Days are calendar days counted from the start's, which is day 1, so the first evening is day 1 and
a purchase "by day 90" is one before the midnight that ends day 90. Local time is the simulator's
own clock, with no time zone. Every rate, cap and price comes from earn.py, and nothing is copied
here. Standard library only.

The replay file (every value invented):

  {
    "day": "2026-12-23",              the local day replayed, polled from 00:00:00
    "interval_s": 10,
    "rates": {"preset": "normal"},    over earn.DEFAULTS; optional
    "day_before_clean": true,         whether the day before was a full day on watch
    "changes": [                      what held from each time on, the first at 00:00:00
      {"at": "00:00:00", "conditions": ["night"], "devices": 4, "streams": 0},
      {"at": "07:00:00", "conditions": []},
      {"at": "13:00:00", "conditions": [{"id": "check:nas-temp", "level": "warning"}]}
    ],
    "events": [{"at": "03:12:40", "type": "backup_done", "count": 1}],
    "today": { ... }                  the realm file's `today` for the day; optional
  }

A condition is an id, its level that of collector/conditions.py, or an object with its own level.
A change keeps the devices and the streams it does not name. With `today` given, each earner's
crowns are compared: every bounty to the crown and the wage within one crown, and the replay exits
1 when one disagrees.
"""

from __future__ import annotations

import argparse
import datetime as dt
import json
import os
import random
import sys
from concurrent.futures import ProcessPoolExecutor
from dataclasses import dataclass

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from collector.conditions import LEVELS
from collector.realm import earn

DAY = 86400
START = dt.datetime(2027, 3, 1, 18, 0, 0, tzinfo=dt.UTC)
NIGHT = (23 * 3600, 7 * 3600)
FAULT_IDS = ("container_unhealthy", "disk_full", "device_down", "backup_overdue")
PRIORITY = {cid: i for i, cid in enumerate(LEVELS)}


@dataclass(frozen=True)
class Profile:
    devices: int
    bans: float  # each event's mean a day
    imports: float
    flies: float
    backups: float
    updates: float
    streams: float
    faults: float
    work_h: float = 1.0  # the day's spell at work, in hours


PROFILES = {
    "small": Profile(1, 0, 0, 0, 1, 1 / 7, 0, 0.5),
    "typical": Profile(4, 5, 3, 288, 1, 1 / 7, 2, 0.5),
    "busy": Profile(10, 60, 15, 900, 1, 2 / 7, 6, 2),
}
PRESETS = tuple(earn.PRESETS)

# The pace's targets, each checked by --check: at normal, the typical household's first purchase on
# the first evening and its grandest purchase, the tavern (earn.TAVERN), after about three months;
# every household's first purchase on the first evening at normal and fast; wages the bulk of
# income everywhere; and the small household at fast owning the whole ladder within three months.
# The day of the last item, the Royal crown, is reported beside the targets, with none of its own.
FIRST_BY_DAY = 1  # the first purchase on the first evening
GRAND_DAYS = (80, 100)  # typical at normal: the tavern between these days
GRAND = earn.LADDER.index(earn.TAVERN)  # the tavern's place in the ladder
WAGE_SHARE = 0.60  # every profile and preset
SMALL_FAST_BY_DAY = 91  # the small profile at fast: the whole ladder within three months


# The households ------------------------------------------------------------------------------


def _arrivals(rng: random.Random, per_day: float, start: float, end: float) -> list[float]:
    """A Poisson process at per_day a day between start and end, in seconds."""
    out: list[float] = []
    if per_day <= 0:
        return out
    t = start
    while True:
        t += rng.expovariate(per_day / DAY)
        if t >= end:
            return out
        out.append(t)


def household(profile: Profile, seed: int, days: int, interval_s: int):
    """The polls of a run: for each, the conditions, the events, the devices and the streams.

    Yields one tuple a poll; the conditions are the same object while they do not change.
    """
    rng = random.Random(seed)
    first = START.replace(hour=0, minute=0, second=0)
    offset = (START - first).total_seconds()  # the start, in seconds from day 1's midnight
    end = offset + days * DAY
    spans: list[tuple[float, float, str]] = []  # (from, to, condition id)
    stream_spans: list[tuple[float, float]] = []
    for d in range(days + 1):
        base = d * DAY
        spans.append((base - DAY + NIGHT[0], base + NIGHT[1], "night"))
        work = rng.uniform(0.5, 1.5) * profile.work_h * 3600
        begin = base + rng.uniform(8, 21) * 3600
        spans.append((begin, begin + work, "ssh_session"))
        for t in _arrivals(rng, profile.streams, base + 18 * 3600, base + 23 * 3600):
            stream_spans.append((t, t + rng.uniform(20, 120) * 60))
        for t in _arrivals(rng, profile.faults, base, base + DAY):
            spans.append((t, t + rng.uniform(5, 60) * 60, rng.choice(FAULT_IDS)))
        for t in _arrivals(rng, profile.updates, base, base + DAY):
            spans.append((t, t + rng.uniform(10, 30) * 60, "updating"))
    events: dict[int, dict[str, int]] = {}
    for kind, mean in (
        ("ip_banned", profile.bans),
        ("import", profile.imports),
        ("ad_blocked", profile.flies),
        ("backup_done", profile.backups),
    ):
        for t in _arrivals(rng, mean, offset, end):
            i = int((t - offset) // interval_s) + 1
            slot = events.setdefault(i, {})
            slot[kind] = slot.get(kind, 0) + 1

    # Each change as the index of the first poll that sees it.
    def index(t: float) -> int:
        return max(0, -int(-(t - offset) // interval_s))

    changes: dict[int, list[tuple[str, int]]] = {}
    for a, b, cid in spans:
        changes.setdefault(index(a), []).append((cid, 1))
        changes.setdefault(index(b), []).append((cid, -1))
    for a, b in stream_spans:
        changes.setdefault(index(a), []).append(("streaming", 1))
        changes.setdefault(index(b), []).append(("streaming", -1))

    active: dict[str, int] = {}
    conditions: tuple = ()
    polls = int(days * DAY // interval_s)
    for i in range(polls + 1):
        if i in changes:
            for cid, delta in changes.pop(i):
                active[cid] = active.get(cid, 0) + delta
            conditions = tuple(
                {"id": cid, "level": LEVELS[cid]}
                for cid in sorted((c for c, n in active.items() if n > 0), key=PRIORITY.get)
            )
        slot = events.get(i)
        evs = [{"type": k, "count": n} for k, n in slot.items()] if slot else ()
        yield conditions, evs, profile.devices, active.get("streaming", 0)


# A run ---------------------------------------------------------------------------------------


def run(name: str, preset: str, seed: int, days: int, interval_s: int) -> dict:
    """One profile at one preset: what the report needs."""
    rates = {**earn.DEFAULTS, "preset": preset}
    profile = PROFILES[name]
    realm: dict = {"v": 1, "created": START.strftime("%Y-%m-%dT%H:%M:%SZ")}
    first = START.replace(hour=0, minute=0, second=0)
    bought: list[float] = []  # the seconds from day 1's midnight of each purchase
    income = dict.fromkeys(earn.EARNERS, 0)
    high = 0
    renown_at: dict[int, int] = {}
    step = dt.timedelta(seconds=interval_s)
    offset = (START - first).total_seconds()
    for i, (conditions, events, devices, streams) in enumerate(
        household(profile, seed, days, interval_s)
    ):
        at = START + step * i
        elapsed = offset + i * interval_s
        day_no = int(elapsed // DAY) + 1
        poll = earn.Poll(
            at=at,
            day=(first + dt.timedelta(days=day_no - 1)).strftime("%Y-%m-%d"),
            interval_s=interval_s,
            conditions=conditions,
            events=events,
            devices=devices,
            streams=streams,
        )
        realm, pay = earn.step(realm, poll, rates)
        for earner, micro in pay.items():
            income[earner] += micro
        crowns = realm["purse"]["crowns"]
        if len(bought) < len(earn.LADDER) and not earn.alert(conditions):
            price = earn.LADDER[len(bought)]
            if crowns >= price:
                realm["purse"] = {**realm["purse"], "crowns": crowns - price}
                bought.append(elapsed)
        high = max(high, crowns)
        if day_no - 1 in (30, 90) and day_no - 1 not in renown_at:
            renown_at[day_no - 1] = earn.renown(realm)
    total = sum(income.values())
    return {
        "profile": name,
        "preset": preset,
        "days": days,
        "first": bought[0] if bought else None,
        "items": [int(t // DAY) + 1 for t in bought],
        "wages": income["wage"] / total if total else 0.0,
        "daily": total / earn.MICRO / days,
        "high": high,
        "renown": renown_at,
        "income": {k: v // earn.MICRO for k, v in income.items()},
    }


def run_all(names, presets, seed: int, days: int, interval_s: int, jobs: int) -> list[dict]:
    plan = [
        (name, preset, seed + list(PROFILES).index(name), days, interval_s)
        for name in names
        for preset in presets
    ]
    if jobs <= 1 or len(plan) == 1:
        return [run(*p) for p in plan]
    with ProcessPoolExecutor(max_workers=min(jobs, len(plan))) as pool:
        return list(pool.map(run, *zip(*plan, strict=True)))


# The report ----------------------------------------------------------------------------------


def _clock(seconds: float | None) -> str:
    if seconds is None:
        return "-"
    day = int(seconds // DAY) + 1
    hm = int(seconds % DAY) // 60
    return f"d{day} {hm // 60:02d}:{hm % 60:02d}"


def report(results: list[dict], seed: int, interval_s: int) -> str:
    days = results[0]["days"] if results else 0
    lines = [
        f"realm-sim: {days} days from 18:00, {interval_s} s polls, seed {seed}, "
        f"ladder {' '.join(str(p) for p in earn.LADDER)} ({sum(earn.LADDER):,} crowns)",
        "",
        f"{'profile':<8} {'preset':<6} {'first buy':>9} {'all':>4} {'wages':>6} {'a day':>6} "
        f"{'high':>7} {'r30':>4} {'r90':>4}  day of each item",
    ]
    for r in results:
        full = r["items"][-1] if len(r["items"]) == len(earn.LADDER) else "-"
        lines.append(
            f"{r['profile']:<8} {r['preset']:<6} {_clock(r['first']):>9} {full!s:>4} "
            f"{r['wages']:>6.1%} {r['daily']:>6.0f} {r['high']:>7,} "
            f"{r['renown'].get(30, '-')!s:>4} {r['renown'].get(90, '-')!s:>4}  "
            + " ".join(str(d) for d in r["items"])
        )
    lines += ["", "income by earner, crowns over the run:"]
    lines.append(f"{'profile':<8} {'preset':<6} " + " ".join(f"{e:>7}" for e in earn.EARNERS))
    for r in results:
        lines.append(
            f"{r['profile']:<8} {r['preset']:<6} "
            + " ".join(f"{r['income'][e]:>7,}" for e in earn.EARNERS)
        )
    return "\n".join(lines)


def check(results: list[dict]) -> list[tuple[bool, str]]:
    """The pace's targets: each with whether it holds and what was found."""
    by = {(r["profile"], r["preset"]): r for r in results}
    out = []

    def first_day(r):
        return int(r["first"] // DAY) + 1 if r["first"] is not None else None

    t = by.get(("typical", "normal"))
    if t:
        grand = t["items"][GRAND] if len(t["items"]) > GRAND else None
        out.append(
            (
                grand is not None and GRAND_DAYS[0] <= grand <= GRAND_DAYS[1],
                f"typical normal: grandest purchase, the tavern, on day {grand or '-'}, "
                f"wanted {GRAND_DAYS[0]} to {GRAND_DAYS[1]}",
            )
        )
    for (name, preset), r in by.items():
        if preset in ("normal", "fast"):
            out.append(
                (
                    first_day(r) == FIRST_BY_DAY,
                    f"{name} {preset}: first purchase {_clock(r['first'])}, wanted day 1",
                )
            )
    for (name, preset), r in by.items():
        out.append(
            (
                r["wages"] >= WAGE_SHARE,
                f"{name} {preset}: wages {r['wages']:.1%} of income, wanted {WAGE_SHARE:.0%}",
            )
        )
    s = by.get(("small", "fast"))
    if s:
        full = s["items"][-1] if len(s["items"]) == len(earn.LADDER) else None
        out.append(
            (
                full is not None and full <= SMALL_FAST_BY_DAY,
                f"small fast: whole ladder on day {full or '-'}, wanted by {SMALL_FAST_BY_DAY}",
            )
        )
    return out


def notes(results: list[dict]) -> list[str]:
    """What --check reports beside the targets, with no target of its own: the typical household's
    last item at normal."""
    t = next((r for r in results if (r["profile"], r["preset"]) == ("typical", "normal")), None)
    if t is None:
        return []
    full = t["items"][-1] if len(t["items"]) == len(earn.LADDER) else None
    when = f"on day {full}" if full is not None else f"not within the {t['days']} days"
    return [f"typical normal: the last item, {earn.LADDER[-1]:,} crowns, {when}"]


# The replay ----------------------------------------------------------------------------------


def _seconds(hms: str) -> int:
    h, m, s = (int(x) for x in hms.split(":"))
    return h * 3600 + m * 60 + s


def _conditions(items) -> tuple:
    conds = []
    for c in items:
        if isinstance(c, str):
            conds.append({"id": c, "level": LEVELS[c]})
        else:
            conds.append({"id": c["id"], "level": c["level"]})
    return tuple(conds)


def replay(spec: dict) -> tuple[dict, dict]:
    """What the day of spec should have earned: crowns and counts by earner."""
    interval_s = spec.get("interval_s", 10)
    rates = {**earn.DEFAULTS, **spec.get("rates", {})}
    day = dt.date.fromisoformat(spec["day"])
    midnight = dt.datetime(day.year, day.month, day.day, tzinfo=dt.UTC)
    changes = sorted(spec.get("changes", []), key=lambda c: _seconds(c["at"]))
    events: dict[int, list] = {}
    for e in spec.get("events", []):
        i = -(-_seconds(e["at"]) // interval_s)
        events.setdefault(i, []).append({"type": e["type"], "count": e.get("count", 1)})

    state = {"conditions": (), "devices": 0, "streams": 0}

    def apply(c):
        if "conditions" in c:
            state["conditions"] = _conditions(c["conditions"])
        for key in ("devices", "streams"):
            if key in c:
                state[key] = c[key]

    while changes and _seconds(changes[0]["at"]) <= 0:
        apply(changes.pop(0))
    before = midnight - dt.timedelta(seconds=interval_s)
    realm = {
        "v": 1,
        "watch": {
            "day": (day - dt.timedelta(days=1)).isoformat(),
            "since": before.strftime("%Y-%m-%dT%H:%M:%SZ"),
            "last": before.strftime("%Y-%m-%dT%H:%M:%SZ"),
            "clean": bool(spec.get("day_before_clean", True)),
        },
        "track": {
            "updating": any(c["id"] == "updating" for c in state["conditions"]),
            "streams": state["streams"],
            "faults": [c["id"] for c in state["conditions"] if c["level"] in earn.FAULT_LEVELS],
        },
    }
    for i in range(DAY // interval_s):
        t = i * interval_s
        while changes and _seconds(changes[0]["at"]) <= t:
            apply(changes.pop(0))
        poll = earn.Poll(
            at=midnight + dt.timedelta(seconds=t),
            day=spec["day"],
            interval_s=interval_s,
            conditions=state["conditions"],
            events=events.get(i, ()),
            devices=state["devices"],
            streams=state["streams"],
        )
        realm, _ = earn.step(realm, poll, rates)
    return realm["today"]["crowns"], realm["today"]["counts"]


def replay_report(spec: dict) -> tuple[str, bool]:
    crowns, counts = replay(spec)
    recorded = spec.get("today")
    lines = [f"realm-sim replay of {spec['day']}", ""]
    head = f"{'earner':<7} {'count':>6} {'crowns':>7}"
    if recorded is not None:
        head += f" {'recorded':>9}  agrees"
    lines.append(head)
    ok = True
    for earner in earn.EARNERS:
        want = crowns.get(earner, 0)
        line = f"{earner:<7} {counts.get(earner, '-')!s:>6} {want:>7,}"
        if recorded is not None:
            got = (recorded.get("crowns") or {}).get(earner, 0)
            agrees = abs(got - want) <= (1 if earner == "wage" else 0)
            ok = ok and agrees
            line += f" {got:>9,}  {'yes' if agrees else 'NO'}"
        lines.append(line)
    lines.append(f"{'total':<7} {'':>6} {sum(crowns.values()):>7,}")
    return "\n".join(lines), ok


# The command ---------------------------------------------------------------------------------


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        prog="realm-sim.py", description="The realm's earning rules over invented households."
    )
    parser.add_argument("--profile", action="append", choices=list(PROFILES))
    parser.add_argument("--preset", action="append", choices=list(PRESETS))
    parser.add_argument("--days", type=int, default=100)
    parser.add_argument("--interval", type=int, default=10)
    parser.add_argument("--seed", type=int, default=1)
    parser.add_argument("--jobs", type=int, default=os.cpu_count() or 1)
    parser.add_argument("--check", action="store_true", help="check the pace's targets")
    parser.add_argument("--replay", metavar="DAY_JSON", help="replay one recorded day")
    args = parser.parse_args(argv)

    if args.replay:
        with open(args.replay, encoding="utf-8") as fh:
            spec = json.load(fh)
        out, ok = replay_report(spec)
        print(out)
        return 0 if ok else 1

    if args.days < 1 or args.interval < 1:
        parser.error("--days and --interval must be at least 1")
    names = args.profile or list(PROFILES)
    presets = args.preset or list(PRESETS)
    results = run_all(names, presets, args.seed, args.days, args.interval, args.jobs)
    print(report(results, args.seed, args.interval))
    if not args.check:
        return 0
    found = check(results)
    print("\ntargets:")
    for ok, what in found:
        print(f"  {'pass' if ok else 'MISS'}  {what}")
    for what in notes(results):
        print(f"  note  {what}")
    missed = sum(1 for ok, _ in found if not ok)
    print(f"check: {len(found) - missed} of {len(found)} targets held")
    return 1 if missed else 0


if __name__ == "__main__":
    sys.exit(main())
