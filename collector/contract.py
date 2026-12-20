"""A check of a state document against docs/state.md, used before every write and by the tests."""

from __future__ import annotations

import datetime as dt
import math
import re
from typing import Any

from collector import SCHEMA, seasons, text
from collector.config import CONDITION_IDS, DEFAULT_TABLES, LONG_NAME, check_defaults
from collector.kinds.streams import NAME_MAX, SESSION_KEYS, SESSIONS_MAX
from collector.realm import bestiary

LEVELS = {"critical", "warning", "work", "quiet", "sleep"}
EVENT_TYPES = {"ad_blocked", "ip_banned", "import", "backup_done"}
# The parts an event's caption is made of, by type: the names it always has, and those it may.
EVENT_PARTS = {
    "ip_banned": ({"addr"}, {"jail"}),
    "import": ({"title"}, set()),
    "backup_done": ({"at"}, set()),
}
# The parts of the quiet line, in the order they come, with the names of each one's values.
QUIET_PARTS = {
    "quiet": (), "rain": ("at",), "snow": ("at",), "sleet": ("at",), "reading": ("text",),
    "backup": ("at",), "up": ("n",), "ads": ("n", "short"),
}  # fmt: skip
# Rain on the way is one part, of the kind of what is on the way: facts.weather.rain's `what`.
RAIN_KINDS = ("rain", "snow", "sleet")
# Each part's place in the order: rain on the way comes once, as one of its three kinds, and the
# readings of [[sources.json]] up to READINGS_MAX times; every other kind once.
QUIET_RANKS = {
    "quiet": 0, "rain": 1, "snow": 1, "sleet": 1, "reading": 2, "backup": 3, "up": 4, "ads": 5,
}  # fmt: skip
READINGS_MAX = 4
FACT_SECTIONS = (
    "host",
    "containers",
    "wan",
    "dns",
    "backup",
    "pi",
    "updates",
    "streams",
    "ssh",
    "adblock",
    "security",
    "devices",
    "weather",
)
DEVICE_STATES = {"up", "down", "unknown"}
MAX_DEVICES = 32
KIND_MAX = 200
_DEVICE_NAME = re.compile(r"^[!-~](?:[ -~]{0,18}[!-~])?$")
_TS = re.compile(r"^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$")
# The version of admin.json: 20 hex characters (collector/overlay.py).
_VERSION = re.compile(r"^[0-9a-f]{20}$")
# A generic check's condition: check:<name>, the name as [[sources.json]] allows it.
_CHECK_ID = re.compile(r"^check:[a-z0-9][a-z0-9-]{0,19}$")
# The conditions a check may borrow, in `as`: every one but device_down.
BORROWS = [cid for cid in CONDITION_IDS if cid != "device_down"]
# Under strain's machines: at most 32 read from sources and this host, each strained on cpu,
# memory or both.
MAX_MACHINES = 33
STRAIN_RESOURCES = ("cpu", "memory")


# The realm section: an order's answers, how many are shown, the figures of the ledger, and the
# most characters a long name the realm writes may have (collector/realm/shop.py).
REALM_KEYS = {
    "on", "open", "purse", "earned", "rate", "ledger", "renown", "owned", "knight", "wish",
    "today", "orders", "admin", "problem", "bestiary", "trophies",
}  # fmt: skip
# What the off form has beside `on` and `orders`, the three together or not at all.
REALM_KEPT = {"owned", "knight", "trophies"}
REALM_RESULTS = ("bought", "short", "owned", "unknown", "needs", "off", "open")
REALM_ORDERS_MAX = 8
REALM_LONG_MAX = 80
# The ledger's total, as text.short_count writes it, at most five characters: 412, 9,999, 48.1k,
# 240k, 1.4M, 240M; and its rate, at most six: +14/h to +999/h, then +1k/h to +99k/h.
_LEDGER_TOTAL = re.compile(r"\d{1,3}|\d,\d{3}|\d{1,2}\.\d[kM]|\d{3}k|\d{3,4}M")
_LEDGER_RATE = re.compile(r"\+(?:\d{1,3}|\d{1,2}k)/h")
_ORDER_ID = re.compile(r"[0-9a-f]{32}")
_REALM_KEY = re.compile(r"[a-z][a-z0-9._/-]{0,79}")


def _ts(value: Any) -> bool:
    return isinstance(value, str) and bool(_TS.match(value))


def _devices(devices: Any, p: list[str]) -> int:
    """Check facts.devices and return how many devices it lists."""
    if devices is None:
        return 0
    if not isinstance(devices, dict) or set(devices) != {"list"}:
        p.append("facts.devices is not null or an object with list alone")
        return 0
    entries = devices["list"]
    if not isinstance(entries, list) or not 1 <= len(entries) <= MAX_DEVICES:
        p.append(f"facts.devices.list is not a list of 1 to {MAX_DEVICES}")
        return 0
    names = set()
    for i, t in enumerate(entries):
        w = f"facts.devices.list[{i}]"
        if not isinstance(t, dict):
            p.append(f"{w} is not an object")
            continue
        name = t.get("name")
        if not isinstance(name, str) or not _DEVICE_NAME.match(name):
            p.append(f"{w}.name is not 1 to 20 printable ASCII characters")
        elif name.lower() in names:
            p.append(f"{w}.name is listed twice")
        else:
            names.add(name.lower())
        kind = t.get("kind")
        if not isinstance(kind, str) or not 0 < len(kind) <= KIND_MAX:
            p.append(f"{w}.kind is not text of 1 to {KIND_MAX}")
        state = t.get("state")
        if state not in DEVICE_STATES:
            p.append(f"{w}.state is not up, down or unknown")
        for key in ("alert", "seen"):
            if not isinstance(t.get(key), bool):
                p.append(f"{w}.{key} is not true or false")
        since = t.get("since")
        if state == "unknown" and since is not None:
            p.append(f"{w}.since is not null while unknown")
        elif state in ("up", "down") and not _ts(since):
            p.append(f"{w}.since is not a UTC timestamp")
        if state == "up" and t.get("seen") is False:
            p.append(f"{w} is up but not seen")
    return len(entries)


def _machines(c: dict, w: str, listed: int, p: list[str]) -> None:
    """Check `machines` on cpu_hot: every machine under strain, each named once."""
    machines = c.get("machines")
    if not isinstance(machines, list) or not 1 <= len(machines) <= MAX_MACHINES:
        p.append(f"{w}.machines is not a list of 1 to {MAX_MACHINES} machines")
        return
    names = set()
    for i, m in enumerate(machines):
        at = f"{w}.machines[{i}]"
        if not isinstance(m, dict):
            p.append(f"{at} is not an object")
            continue
        if set(m) - {"name", "device", "window_s", *STRAIN_RESOURCES}:
            p.append(f"{at} has a key other than name, device, window_s, cpu and memory")
        name = m.get("name")
        if not isinstance(name, str) or not _DEVICE_NAME.match(name):
            p.append(f"{at}.name is not 1 to 20 printable ASCII characters")
        elif name.lower() in names:
            p.append(f"{at}.name is listed twice")
        else:
            names.add(name.lower())
        if "device" in m:
            n = m["device"]
            if not isinstance(n, int) or isinstance(n, bool) or not 0 <= n < listed:
                p.append(f"{at}.device is not a position in facts.devices.list")
        window = m.get("window_s")
        if not isinstance(window, int) or isinstance(window, bool) or window <= 0:
            p.append(f"{at}.window_s is not a positive whole number")
        found = [r for r in STRAIN_RESOURCES if r in m]
        if not found:
            p.append(f"{at} has neither cpu nor memory")
        for r in found:
            pair = m[r]
            if not isinstance(pair, dict) or set(pair) != {"pct", "threshold", "since"}:
                p.append(f"{at}.{r} is not an object of pct, threshold and since")
                continue
            if not all(
                isinstance(pair[k], (int, float)) and not isinstance(pair[k], bool)
                for k in ("pct", "threshold")
            ):
                p.append(f"{at}.{r}.pct and threshold are not numbers")
            if not _ts(pair["since"]):
                p.append(f"{at}.{r}.since is not a UTC timestamp")


def _text(value: Any, limit: int) -> bool:
    return isinstance(value, str) and 0 < len(value) <= limit


def _streams(streams: Any, p: list[str]) -> None:
    """Check facts.streams: the count, and the titles and sessions the setting `show` lets out."""
    if not isinstance(streams, dict):
        return
    if "count" not in streams or set(streams) - {"count", "titles", "sessions"}:
        p.append("facts.streams is not count, with titles and sessions alone beside it")
        return
    n = streams["count"]
    if not isinstance(n, int) or isinstance(n, bool) or n < 0:
        p.append("facts.streams.count is not a whole number")
    if "titles" in streams:
        titles = streams["titles"]
        if not isinstance(titles, list) or not all(_text(t, text.DETAIL_MAX) for t in titles):
            p.append(f"facts.streams.titles is not a list of text of 1 to {text.DETAIL_MAX}")
    if "sessions" in streams:
        sessions = streams["sessions"]
        if not isinstance(sessions, list) or not 1 <= len(sessions) <= SESSIONS_MAX:
            p.append(f"facts.streams.sessions is not a list of 1 to {SESSIONS_MAX} sessions")
            return
        limits = {"who": NAME_MAX, "title": text.DETAIL_MAX}
        for i, s in enumerate(sessions):
            w = f"facts.streams.sessions[{i}]"
            if not isinstance(s, dict) or not s or set(s) - set(SESSION_KEYS):
                p.append(f"{w} is not an object with who, title or both")
            elif not all(_text(v, limits[k]) for k, v in s.items()):
                p.append(f"{w} has a who or a title that is empty or too long")


# The weather: the states its codes map onto, the wind's strengths, and the days of sun times.
WEATHER_STATES = (
    "clear", "cloud", "overcast", "fog", "drizzle",
    "rain", "heavy_rain", "sleet", "snow", "thunder",
)  # fmt: skip
WINDS = ("calm", "breezy", "strong")
WEATHER_KEYS = {"at", "now", "wind", "code", "wind_kmh", "sun", "temp_c", "rain", "spells"}
SUN_DAYS_MAX = 9
# The spells: at most four, and an end given only within 24 hours of the file.
SPELLS_MAX = 4
UNTIL_MAX_S = 24 * 3600
WIND_KMH_MAX = 500
# The temperature in °C, to one decimal place, either side of zero.
TEMP_C_MAX = 100
# A time to the minute: the seconds are always 00.
_MINUTE = re.compile(r"^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:00Z$")


def _whole(value: Any, low: int, high: int) -> bool:
    return isinstance(value, int) and not isinstance(value, bool) and low <= value <= high


def _temperature(value: Any) -> bool:
    """A temperature as the contract has it: a number from -100 to 100, to one decimal place."""
    return (
        isinstance(value, (int, float))
        and not isinstance(value, bool)
        and math.isfinite(value)
        and -TEMP_C_MAX <= value <= TEMP_C_MAX
        and round(value, 1) == value
    )


def _rain_problems(rain: Any, w: str) -> list[str]:
    """Check facts.weather.rain, rain on the way; none for null."""
    if rain is None:
        return []
    if not isinstance(rain, dict) or set(rain) != {"what", "at"}:
        return [f"{w}.rain is not null or an object of what and at"]
    p = []
    if rain["what"] not in RAIN_KINDS:
        p.append(f"{w}.rain.what is not rain, snow or sleet")
    if not (_ts(rain["at"]) and _MINUTE.match(rain["at"])):
        p.append(f"{w}.rain.at is not a UTC timestamp to the minute")
    return p


def _spells_problems(spells: Any, w: str) -> list[str]:
    """Check facts.weather.spells: the spells of rain, snow or sleet, in order."""
    if not isinstance(spells, list) or len(spells) > SPELLS_MAX:
        return [f"{w}.spells is not a list of at most {SPELLS_MAX} spells"]
    p = []
    before = None
    for i, spell in enumerate(spells):
        at = f"{w}.spells[{i}]"
        if not isinstance(spell, dict) or set(spell) != {"what", "from", "until"}:
            p.append(f"{at} is not an object of what, from and until")
            continue
        start, until = spell["from"], spell["until"]
        if spell["what"] not in RAIN_KINDS:
            p.append(f"{at}.what is not rain, snow or sleet")
        if not (_ts(start) and _MINUTE.match(start)):
            p.append(f"{at}.from is not a UTC timestamp to the minute")
            continue
        if until is not None and not (_ts(until) and _MINUTE.match(until)):
            p.append(f"{at}.until is not null or a UTC timestamp to the minute")
            continue
        # The timestamps are of one fixed form, so text order is time order.
        if until is not None and until <= start:
            p.append(f"{at}.until is not later than its from")
        if i and (before is None or start < before):
            p.append(f"{at} does not start after the spell before it has ended")
        before = until
    return p


def _spells_agree(rain: Any, spells: list) -> bool:
    """Whether rain on the way and the spells agree: both none, or the first spell of rain's kind
    with rain's hour inside it."""
    if rain is None or not spells:
        return rain is None and not spells
    first = spells[0]
    return (
        first["what"] == rain["what"]
        and first["from"] <= rain["at"]
        and (first["until"] is None or rain["at"] < first["until"])
    )


def weather_problems(weather: Any) -> list[str]:
    """Every way facts.weather breaks the contract (docs/state.md); none for null."""
    p: list[str] = []
    w = "facts.weather"
    if weather is None:
        return p
    if not isinstance(weather, dict) or set(weather) != WEATHER_KEYS:
        return [
            f"{w} is not null or an object of at, now, wind, code, wind_kmh, sun, temp_c, rain "
            "and spells"
        ]
    at, now, wind = weather["at"], weather["now"], weather["wind"]
    code, kmh = weather["code"], weather["wind_kmh"]
    if at is not None and not _ts(at):
        p.append(f"{w}.at is not null or a UTC timestamp")
    if now is not None and now not in WEATHER_STATES:
        p.append(f"{w}.now is not null or a weather state")
    if wind is not None and wind not in WINDS:
        p.append(f"{w}.wind is not null, calm, breezy or strong")
    if code is not None and not _whole(code, 0, 99):
        p.append(f"{w}.code is not null or a whole number from 0 to 99")
    if kmh is not None and not _whole(kmh, 0, WIND_KMH_MAX):
        p.append(f"{w}.wind_kmh is not null or a whole number from 0 to {WIND_KMH_MAX}")
    given = [v is not None for v in (at, wind, code, kmh)]
    if any(given) and not all(given):
        p.append(f"{w}: at, wind, code and wind_kmh are not all null or all set")
    if at is None and now is not None:
        p.append(f"{w}.now is set while at is null")
    temp = weather["temp_c"]
    if temp is not None and not _temperature(temp):
        p.append(f"{w}.temp_c is not null or a number from -100 to 100 to one decimal place")
    elif at is None and temp is not None:
        p.append(f"{w}.temp_c is set while at is null")
    rain = _rain_problems(weather["rain"], w)
    p += rain
    if not rain and at is None and weather["rain"] is not None:
        p.append(f"{w}.rain is set while at is null")
    spells = _spells_problems(weather["spells"], w)
    p += spells
    if not spells and at is None and weather["spells"]:
        p.append(f"{w}.spells is set while at is null")
    elif not rain and not spells and not _spells_agree(weather["rain"], weather["spells"]):
        p.append(f"{w}.spells disagrees with {w}.rain")
    sun = weather["sun"]
    if not isinstance(sun, list) or not 1 <= len(sun) <= SUN_DAYS_MAX:
        p.append(f"{w}.sun is not a list of 1 to {SUN_DAYS_MAX} days")
        return p
    times: list[str] = []
    for i, day in enumerate(sun):
        at_day = f"{w}.sun[{i}]"
        if not isinstance(day, dict) or set(day) != {"rise", "set"}:
            p.append(f"{at_day} is not an object of rise and set")
            continue
        for key in ("rise", "set"):
            value = day[key]
            if value is not None and not (_ts(value) and _MINUTE.match(value)):
                p.append(f"{at_day}.{key} is not null or a UTC timestamp to the minute")
            elif value is not None:
                # The timestamps are of one fixed form, so text order is time order.
                if times and value <= times[-1]:
                    p.append(f"{at_day}.{key} is not later than the time before it")
                times.append(value)
    return p


def _spells_in_reach(weather: Any, generated_at: Any) -> list[str]:
    """Check that no spell's end is more than UNTIL_MAX_S after generated_at, once the section
    and the time are each sound."""
    if not isinstance(weather, dict) or weather_problems(weather) or not _ts(generated_at):
        return []
    p = []
    try:
        reach = text.parse_iso(generated_at) + dt.timedelta(seconds=UNTIL_MAX_S)
        for i, spell in enumerate(weather["spells"]):
            until = spell["until"]
            if until is not None and text.parse_iso(until) > reach:
                p.append(
                    f"facts.weather.spells[{i}].until is more than 24 hours after generated_at"
                )
    except ValueError:
        return []
    return p


def _config(note: Any) -> list[str]:
    """Check `config`, what the collector says of the settings it uses."""
    p: list[str] = []
    if not isinstance(note, dict) or not {"admin", "at", "problems"} <= set(note):
        return ["config is not an object with admin, at and problems"]
    if set(note) - {"admin", "at", "problems", "refused"}:
        p.append("config has a key other than admin, at, problems and refused")
    for key in ("admin", "refused"):
        value = note.get(key)
        if value is not None and not (isinstance(value, str) and _VERSION.match(value)):
            p.append(f"config.{key} is not null or a version")
    if not _ts(note["at"]):
        p.append("config.at is not a UTC timestamp")
    problems = note["problems"]
    if not isinstance(problems, list) or not all(isinstance(x, str) for x in problems):
        p.append("config.problems is not a list of text")
    return p


def _quiet_parts(parts: Any) -> list[str]:
    """Check `quiet_parts`, the parts of the quiet line."""
    if not isinstance(parts, list) or not parts:
        return ["quiet_parts is not a list of parts"]
    p: list[str] = []
    ranks = []
    for i, part in enumerate(parts):
        w = f"quiet_parts[{i}]"
        if not isinstance(part, dict) or part.get("k") not in QUIET_PARTS:
            p.append(f"{w}.k is unknown")
            continue
        names = QUIET_PARTS[part["k"]]
        if set(part) != {"k", *names}:
            p.append(f"{w} does not have the values of its kind")
        elif not all(
            isinstance(part[n], str) and 0 < len(part[n]) <= text.QUIET_LINE_MAX for n in names
        ):
            p.append(f"{w} has a value that is not text of 1 to {text.QUIET_LINE_MAX}")
        ranks.append(QUIET_RANKS[part["k"]])
    readings = QUIET_RANKS["reading"]
    if ranks and (
        ranks[0] != 0
        or ranks != sorted(ranks)
        or any(ranks.count(r) > (READINGS_MAX if r == readings else 1) for r in set(ranks))
    ):
        p.append(
            "quiet_parts does not start with quiet and keep the order quiet, rain or snow or "
            "sleet, reading, backup, up, ads"
        )
    return p


def _rain_agrees(parts: Any, weather: Any) -> list[str]:
    """Check that quiet_parts has rain on the way exactly when facts.weather.rain does, of the
    same kind; nothing is said while either is broken, which their own checks report."""
    if not isinstance(parts, list) or not (weather is None or isinstance(weather, dict)):
        return []
    rain = weather.get("rain") if isinstance(weather, dict) else None
    if rain is not None and not isinstance(rain, dict):
        return []
    want = [rain.get("what")] if rain is not None else []
    given = [q["k"] for q in parts if isinstance(q, dict) and q.get("k") in RAIN_KINDS]
    return [] if given == want else ["quiet_parts disagrees with facts.weather.rain"]


def _event_parts(e: dict, w: str) -> list[str]:
    """Check an event's `parts`, which only the types in EVENT_PARTS have."""
    names = EVENT_PARTS.get(e.get("type"))
    if names is None:
        return [f"{w}.parts is on a type that has none"]
    need, may = names
    parts = e["parts"]
    if not isinstance(parts, dict) or not need <= set(parts) <= need | may:
        return [f"{w}.parts does not have the names of its type"]
    if not all(isinstance(v, str) and 0 < len(v) <= text.EVENT_TEXT_MAX for v in parts.values()):
        return [f"{w}.parts has a value that is not text of 1 to {text.EVENT_TEXT_MAX}"]
    return []


def _long(value: Any) -> bool:
    return (
        isinstance(value, str) and len(value) <= REALM_LONG_MAX and bool(LONG_NAME.fullmatch(value))
    )


def _realm_orders(orders: Any) -> list[str]:
    if not isinstance(orders, list) or len(orders) > REALM_ORDERS_MAX:
        return [f"realm.orders is not a list of at most {REALM_ORDERS_MAX}"]
    p = []
    for i, o in enumerate(orders):
        if (
            not isinstance(o, dict)
            or set(o) != {"id", "result"}
            or not isinstance(o["id"], str)
            or not _ORDER_ID.fullmatch(o["id"])
            or o["result"] not in REALM_RESULTS
        ):
            p.append(f"realm.orders[{i}] is not an order's id and a known result")
    return p


def _realm_admin(admin: Any) -> list[str]:
    if admin is None:
        return []
    ok = (
        isinstance(admin, dict)
        and isinstance(admin.get("id"), str)
        and bool(_ORDER_ID.fullmatch(admin["id"]))
        and isinstance(admin.get("ok"), bool)
        and (
            set(admin) == {"id", "ok"}
            if admin["ok"]
            else set(admin) == {"id", "ok", "reason"} and _text(admin["reason"], 200)
        )
    )
    return [] if ok else ["realm.admin is not null or an admin action's id and answer"]


def _realm_owned(owned: Any) -> list[str]:
    if not isinstance(owned, list) or not all(_long(d) for d in owned):
        return ["realm.owned is not a list of long names"]
    if len(set(owned)) != len(owned):
        return ["realm.owned lists an item twice"]
    return []


def _realm_knight(knight: Any) -> list[str]:
    ok = isinstance(knight, dict) and all(
        _REALM_KEY.fullmatch(world)
        and isinstance(scenes, dict)
        and all(
            _REALM_KEY.fullmatch(scene)
            and isinstance(places, dict)
            and all(_REALM_KEY.fullmatch(pl) and _long(d) for pl, d in places.items())
            for scene, places in scenes.items()
        )
        for world, scenes in knight.items()
    )
    return [] if ok else ["realm.knight is not placements of long names by world, scene and place"]


def _realm_bestiary(b: Any, trophies: Any) -> list[str]:
    """Check realm.bestiary: the creatures met, in the bestiary's order, and the milestones ahead,
    in theirs, none of them earned."""
    if (
        not isinstance(b, dict)
        or set(b) != {"since", "met", "ahead"}
        or not _ts(b["since"])
        or not isinstance(b["met"], list)
        or not isinstance(b["ahead"], list)
    ):
        return ["realm.bestiary is not an object of since, met and ahead"]
    p: list[str] = []
    order = -1
    for i, m in enumerate(b["met"]):
        if (
            not isinstance(m, dict)
            or set(m) != {"id", "first", "count"}
            or m["id"] not in bestiary.CREATURES[order + 1 :]
            or not _ts(m["first"])
            or not _whole(m["count"], 1, bestiary.MOST)
        ):
            p.append(f"realm.bestiary.met[{i}] is not a creature met, when first and how often")
        else:
            order = bestiary.CREATURES.index(m["id"])
    ids = list(bestiary.FIGURES)
    order = -1
    for i, a in enumerate(b["ahead"]):
        if (
            not isinstance(a, dict)
            or set(a) != {"id", "have", "of", "reach"}
            or a["id"] not in ids[order + 1 :]
            or not _whole(a["of"], 1, bestiary.MOST)
            or a["of"] != bestiary.FIGURES[a["id"]]
            or not _whole(a["have"], 0, a["of"] - 1)
            or not isinstance(a["reach"], bool)
        ):
            p.append(
                f"realm.bestiary.ahead[{i}] is not a milestone ahead, how far and whether in reach"
            )
        else:
            order = ids.index(a["id"])
    given = trophies if isinstance(trophies, list) else []
    earned = [t.get("id") for t in given if isinstance(t, dict)]
    if any(isinstance(a, dict) and a.get("id") in earned for a in b["ahead"]):
        p.append("realm.bestiary lists a milestone that is earned")
    return p


def _realm_trophies(trophies: Any) -> list[str]:
    most = len(bestiary.MILESTONES)
    if not isinstance(trophies, list) or len(trophies) > most:
        return [f"realm.trophies is not a list of at most {most}"]
    p = [
        f"realm.trophies[{i}] is not a milestone and when it was earned"
        for i, t in enumerate(trophies)
        if not isinstance(t, dict)
        or set(t) != {"id", "at"}
        or not bestiary.is_milestone(t["id"])
        or not _ts(t["at"])
    ]
    if not p and len({t["id"] for t in trophies}) != len(trophies):
        p.append("realm.trophies lists a milestone twice")
    return p


def _realm(r: Any) -> list[str]:
    """Check `realm`, the knight's purse and shop: off, with what is owned, the knight's placements
    and the trophies where the realm file gives them; on with every field; or on with the file left
    alone (on, open, problem and admin alone)."""
    if not isinstance(r, dict) or not isinstance(r.get("on"), bool):
        return ["realm is not an object with on, true or false"]
    p: list[str] = []
    if not r["on"]:
        if set(r) - {"on", "orders"} - REALM_KEPT:
            p.append("realm is off and has a key other than on, orders, owned, knight and trophies")
        if 0 < len(REALM_KEPT & set(r)) < len(REALM_KEPT):
            p.append("realm is off and gives owned, knight and trophies in part")
        if "owned" in r:
            p += _realm_owned(r["owned"])
        if "knight" in r:
            p += _realm_knight(r["knight"])
        if "trophies" in r:
            p += _realm_trophies(r["trophies"])
        if "orders" in r:
            p += _realm_orders(r["orders"])
        return p
    if set(r) != REALM_KEYS:
        if set(r) != {"on", "open", "problem", "admin"}:
            return ["realm is on and has neither every field nor on, open, problem and admin alone"]
        if not isinstance(r["open"], bool):
            p.append("realm.open is not true or false")
        if not _text(r["problem"], 200):
            p.append("realm.problem is not text of 1 to 200")
        return p + _realm_admin(r["admin"])
    if not isinstance(r["open"], bool):
        p.append("realm.open is not true or false")
    for key in ("purse", "earned", "rate"):
        if not _whole(r[key], 0, 10**15):
            p.append(f"realm.{key} is not a whole number from 0")
    ledger = r["ledger"]
    if (
        not isinstance(ledger, dict)
        or set(ledger) != {"total", "rate"}
        or not isinstance(ledger["total"], str)
        or not isinstance(ledger["rate"], str)
    ):
        p.append("realm.ledger is not an object of total and rate")
    else:
        if not _LEDGER_TOTAL.fullmatch(ledger["total"]) or len(ledger["total"]) > 5:
            p.append("realm.ledger.total is not a total of at most 5 characters")
        if not _LEDGER_RATE.fullmatch(ledger["rate"]):
            p.append("realm.ledger.rate is not a rate of at most 6 characters")
    renown = r["renown"]
    if (
        not isinstance(renown, dict)
        or set(renown) != {"score", "days", "fixes"}
        or not all(_whole(renown[k], 0, 10**15) for k in renown)
    ):
        p.append("realm.renown is not an object of score, days and fixes, whole numbers")
    p += _realm_owned(r["owned"])
    p += _realm_knight(r["knight"])
    wish = r["wish"]
    if wish is not None and (
        not isinstance(wish, dict)
        or set(wish) != {"item", "price"}
        or not _long(wish["item"])
        or not _whole(wish["price"], 1, 999_999)
    ):
        p.append("realm.wish is not null or an object of item and price")
    today = r["today"]
    if (
        not isinstance(today, dict)
        or set(today) != {"crowns", "wages"}
        or not all(_whole(today[k], 0, 10**15) for k in today)
        or today["wages"] > today["crowns"]
    ):
        p.append("realm.today is not an object of crowns and the wages among them")
    p += _realm_orders(r["orders"])
    p += _realm_admin(r["admin"])
    p += _realm_bestiary(r["bestiary"], r["trophies"])
    p += _realm_trophies(r["trophies"])
    if r["problem"] is not None and not _text(r["problem"], 200):
        p.append("realm.problem is not null or text of 1 to 200")
    return p


def _date(value: Any) -> bool:
    """A local day, YYYY-MM-DD, of the calendar."""
    try:
        return isinstance(value, str) and dt.date.fromisoformat(value).isoformat() == value
    except ValueError:
        return False


def _seasons(given: Any) -> list[str]:
    """Check `seasons`, the seasons on today (collector/seasons.py): each once, with its first and
    last day, and a date of the household's own with its name."""
    most = len(seasons.SEASONS)
    if not isinstance(given, list) or len(given) > most:
        return [f"seasons is not a list of at most {most}"]
    p: list[str] = []
    ids: list[str] = []
    for i, s in enumerate(given):
        w = f"seasons[{i}]"
        if not isinstance(s, dict) or set(s) - {"name"} != {"id", "from", "to"}:
            p.append(f"{w} is not an object of id, from and to")
            continue
        if s["id"] not in seasons.SEASONS:
            p.append(f"{w}.id is not a season")
        elif s["id"] in ids:
            p.append(f"seasons lists {s['id']} twice")
        else:
            ids.append(s["id"])
        if s["id"] != "household":
            if "name" in s:
                p.append(f"{w}.name is given on a season other than household")
        elif "name" not in s:
            p.append(f"{w} is a household date with no name")
        elif not seasons.is_name(s["name"]):
            p.append(f"{w}.name is not 1 to {seasons.NAME_MAX} characters")
        dated = True
        for key in ("from", "to"):
            if not _date(s[key]):
                p.append(f"{w}.{key} is not a date")
                dated = False
        if dated and s["to"] < s["from"]:
            p.append(f"{w} ends before it starts")
    return p


def validate(state: Any) -> list[str]:
    """Return every way the document breaks the contract; an empty list means it keeps it."""
    p: list[str] = []
    if not isinstance(state, dict):
        return ["not an object"]
    if state.get("schema") != SCHEMA:
        p.append("schema is not 1")
    if not _ts(state.get("generated_at")):
        p.append("generated_at is not a UTC timestamp")
    if not isinstance(state.get("interval_s"), int) or state["interval_s"] <= 0:
        p.append("interval_s is not a positive whole number")

    conditions = state.get("conditions")
    if not isinstance(conditions, list):
        p.append("conditions is not a list")
        conditions = []
    for i, c in enumerate(conditions):
        w = f"conditions[{i}]"
        if not isinstance(c, dict):
            p.append(f"{w} is not an object")
            continue
        cid = c.get("id")
        is_check = isinstance(cid, str) and bool(_CHECK_ID.match(cid))
        if cid not in CONDITION_IDS and not is_check:
            p.append(f"{w}.id is unknown")
        if is_check and c.get("as") not in BORROWS:
            p.append(f"{w}.as is not a condition a check may borrow")
        elif cid in CONDITION_IDS and "as" in c:
            p.append(f"{w}.as is on a condition that is not a check")
        if c.get("level") not in LEVELS:
            p.append(f"{w}.level is unknown")
        if not _ts(c.get("since")):
            p.append(f"{w}.since is not a UTC timestamp")
        h = c.get("headline")
        if not isinstance(h, str) or len(h) > text.HEADLINE_MAX or h != h.upper():
            p.append(f"{w}.headline is not capitals of at most {text.HEADLINE_MAX}")
        d = c.get("detail")
        if not isinstance(d, str) or len(d) > text.DETAIL_MAX:
            p.append(f"{w}.detail is longer than {text.DETAIL_MAX}")
        if "fifths" in c:
            if cid != "disk_full":
                p.append(f"{w}.fifths is on a condition that is not disk_full")
            elif not _whole(c["fifths"], 1, 5):
                p.append(f"{w}.fifths is not a whole number from 1 to 5")
    ids = [c.get("id") for c in conditions if isinstance(c, dict)]
    if len(ids) != len(set(ids)):
        p.append("conditions lists an id twice")

    q = state.get("quiet_line")
    if not isinstance(q, str) or len(q) > text.QUIET_LINE_MAX:
        p.append(f"quiet_line is not text of at most {text.QUIET_LINE_MAX}")
    if "quiet_parts" in state:
        p += _quiet_parts(state["quiet_parts"])

    events = state.get("events")
    if not isinstance(events, list) or len(events) > 20:
        p.append("events is not a list of at most 20")
        events = []
    last = None
    for i, e in enumerate(events):
        w = f"events[{i}]"
        if not isinstance(e, dict):
            p.append(f"{w} is not an object")
            continue
        if not isinstance(e.get("seq"), int):
            p.append(f"{w}.seq is not a whole number")
        elif last is not None and e["seq"] <= last:
            p.append(f"{w}.seq does not rise")
        else:
            last = e["seq"]
        if e.get("type") not in EVENT_TYPES:
            p.append(f"{w}.type is unknown")
        if not _ts(e.get("at")):
            p.append(f"{w}.at is not a UTC timestamp")
        if not isinstance(e.get("count"), int) or e["count"] < 1:
            p.append(f"{w}.count is not a positive whole number")
        t = e.get("text")
        if not isinstance(t, str) or len(t) > text.EVENT_TEXT_MAX:
            p.append(f"{w}.text is not text of at most {text.EVENT_TEXT_MAX}")
        elif e.get("type") == "ad_blocked" and t:
            p.append(f"{w}.text should be empty for ad_blocked")
        if "parts" in e:
            p += _event_parts(e, w)

    facts = state.get("facts")
    listed = 0
    if not isinstance(facts, dict):
        p.append("facts is not an object")
    else:
        for name, section in facts.items():
            if section is not None and not isinstance(section, dict):
                p.append(f"facts.{name} is neither an object nor null")
        if isinstance(facts.get("devices"), dict):
            listed = _devices(facts["devices"], p)
        _streams(facts.get("streams"), p)
        p += weather_problems(facts.get("weather"))
        p += _spells_in_reach(facts.get("weather"), state.get("generated_at"))
        if "quiet_parts" in state and "weather" in facts:
            p += _rain_agrees(state["quiet_parts"], facts["weather"])
    for i, c in enumerate(conditions):
        if isinstance(c, dict) and c.get("id") == "device_down":
            # The page finds the devices that are down by their positions in facts.devices.list.
            places = c.get("devices")
            if (
                not isinstance(places, list)
                or not places
                or not all(isinstance(n, int) and not isinstance(n, bool) for n in places)
                or len(set(places)) != len(places)
                or not all(0 <= n < listed for n in places)
            ):
                p.append(f"conditions[{i}].devices is not positions in facts.devices.list")
        if isinstance(c, dict) and c.get("id") == "cpu_hot":
            _machines(c, f"conditions[{i}]", listed, p)

    defaults = state.get("defaults")
    if not isinstance(defaults, dict) or set(defaults) != set(DEFAULT_TABLES):
        p.append("defaults is not an object with look, display, quiet, scenes and economy")
    elif not all(isinstance(defaults[t], dict) for t in DEFAULT_TABLES):
        p.append("defaults.look, .display, .quiet, .scenes and .economy are not all objects")
    else:
        # The same rules as the config tables they come from.
        p += [f"defaults.{problem}" for problem in check_defaults(defaults)]

    if "config" in state:
        p += _config(state["config"])
    if "analytics" in state:
        analytics = state["analytics"]
        if (
            not isinstance(analytics, dict)
            or set(analytics) != {"on"}
            or not isinstance(analytics["on"], bool)
        ):
            p.append("analytics is not an object with on, true or false, alone")
    if "realm" in state:
        p += _realm(state["realm"])
    if "seasons" in state:
        p += _seasons(state["seasons"])

    sources = state.get("sources")
    if not isinstance(sources, dict):
        p.append("sources is not an object")
    else:
        for name, s in sources.items():
            w = f"sources.{name}"
            if not isinstance(s, dict):
                p.append(f"{w} is not an object")
                continue
            if not isinstance(s.get("ok"), bool):
                p.append(f"{w}.ok is not true or false")
            if not _ts(s.get("at")):
                p.append(f"{w}.at is not a UTC timestamp")
            if not isinstance(s.get("error"), str):
                p.append(f"{w}.error is not text")
    return p
