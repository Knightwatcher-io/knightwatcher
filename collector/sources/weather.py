"""The weather and the sun times at one location, from Open-Meteo or a service with its API.

One GET to {url}/v1/forecast every every_s seconds, plus an offset of up to three minutes drawn
afresh at each read (Source.jitter_s). The location is rounded to two decimal places as the
address is built, and nothing more precise is sent, logged or kept. The reply gives the weather
code, the wind and the temperature now, the weather code and the chance of precipitation of each
of the next 48 hours, and the sunrise, sunset and daylight of yesterday and the coming week; the
code is mapped onto ten states and the wind onto three strengths, the temperature is kept to a
tenth of a degree, and the sun times to the minute. Of the hours, those likely to be wet are kept
(the wet hours), with what falls in each, and rain on the way and the spells are worked out from
them afresh at every poll by the runner (rain_on_the_way, spells_of), so they move on with the
clock between reads. The last
good reading and its wet hours are kept in memory.json for this location, and held (Source.held)
whenever there is no fresh one, so a restart or an outage still gives the page the sun times.
"""

from __future__ import annotations

import copy
import datetime as dt
import itertools
import json
import math
import urllib.parse
from decimal import ROUND_HALF_UP, Decimal
from typing import Any

from collector import contract, text
from collector.net import SourceError, fetch
from collector.sources import Reading, Source

# Open-Meteo's WMO weather codes, onto the states the page draws. Freezing drizzle and freezing
# rain are sleet, the one state drawn with ice in it.
STATES = {
    0: "clear", 1: "clear", 2: "cloud", 3: "overcast", 45: "fog", 48: "fog",
    51: "drizzle", 53: "drizzle", 55: "drizzle", 56: "sleet", 57: "sleet",
    61: "rain", 63: "rain", 65: "heavy_rain", 66: "sleet", 67: "sleet",
    71: "snow", 73: "snow", 75: "snow", 77: "snow",
    80: "rain", 81: "rain", 82: "heavy_rain", 85: "snow", 86: "snow",
    95: "thunder", 96: "thunder", 99: "thunder",
}  # fmt: skip
# The wind in whole km/h: up to 11 calm, 12 to 38 breezy, 39 and above strong.
BREEZY_KMH = 12
STRONG_KMH = 39
# A day with no more daylight than this has no sunrise or sunset, nor one with at least a minute
# short of a whole day; Open-Meteo gives such a day midnight to midnight, not null.
FULL_DAY_S = 86_340
# The days of sun times kept: yesterday and eight ahead. The request asks for eight in all.
SUN_DAYS = contract.SUN_DAYS_MAX
DAILY_MAX = 16
NOT_OPEN_METEO = "reply is not Open-Meteo's"
# Always in km/h and °C, never on Open-Meteo's defaults; the hourly lists cut to the 48 hours from
# the hour now, which cover the next midnight (at most 25 hours away) and a reading kept for two.
QUERY = (
    "current=weather_code,wind_speed_10m,temperature_2m"
    "&hourly=weather_code,precipitation_probability"
    "&daily=sunrise,sunset,daylight_duration"
    "&wind_speed_unit=kmh&temperature_unit=celsius&timezone=auto&timeformat=unixtime"
    "&past_days=1&forecast_days=7&forecast_hours=48"
)
_HUNDREDTH = Decimal("0.01")
_TENTH = Decimal("0.1")
# An hour is wet when its code is precipitation and its chance of more than 0.1 mm is at least
# this, or not given. Each hourly field is for the hour before its time, so the hour kept starts
# an hour earlier.
RAIN_LIKELY_PCT = 50
HOUR_S = 3600
# The most hours read: a copy of the API that ignores forecast_hours sends all 192.
HOURS_MAX = 400
# What falls in a wet hour, by the state of its code: a storm brings rain, and freezing drizzle and
# freezing rain are sleet, as the sky draws them.
_FALLS = {
    "drizzle": "rain", "rain": "rain", "heavy_rain": "rain", "thunder": "rain",
    "snow": "snow", "sleet": "sleet",
}  # fmt: skip
WET = {code: _FALLS[state] for code, state in STATES.items() if state in _FALLS}
# A reading further than this from the clock, either way, is stale and has no rain on the way, as
# the page draws it clear and calm (web/js/state.js, WEATHER_STALE_MS).
STALE_S = 2 * HOUR_S
# The spells written at most, and the furthest end given: a time alone further off would mislead.
SPELLS_MAX = contract.SPELLS_MAX
UNTIL_MAX_S = contract.UNTIL_MAX_S


def rounded(degrees: float) -> str:
    """A latitude or longitude to two decimal places, half away from zero, as the address carries
    it: 51.505 is 51.51, -0.125 is -0.13, and -0.004 is 0.00."""
    value = Decimal(repr(float(degrees))).quantize(_HUNDREDTH, rounding=ROUND_HALF_UP)
    if value == 0:
        value = Decimal("0.00")
    return f"{value:.2f}"


def location(settings: dict[str, Any]) -> str:
    """The rounded location, "51.50,-0.12": what is sent, and what the cache is kept for."""
    return f"{rounded(settings['latitude'])},{rounded(settings['longitude'])}"


def address(settings: dict[str, Any], key: str = "") -> str:
    """The request, byte for byte: the url with a trailing / dropped, the rounded location, the
    fixed parameters in order, and the key as apikey when there is one."""
    base = settings["url"].rstrip("/")
    lat, lon = location(settings).split(",")
    url = f"{base}/v1/forecast?latitude={lat}&longitude={lon}&{QUERY}"
    if key:
        url += "&apikey=" + urllib.parse.quote(key, safe="")
    return url


def _whole(value: Any) -> bool:
    return isinstance(value, int) and not isinstance(value, bool)


def _number(value: Any) -> bool:
    return isinstance(value, (int, float)) and not isinstance(value, bool) and math.isfinite(value)


def _minute(seconds: int) -> str:
    """A unix time to the nearest minute, as a UTC timestamp; ValueError when out of range."""
    try:
        t = dt.datetime.fromtimestamp((seconds + 30) // 60 * 60, dt.UTC)
    except (OverflowError, OSError, ValueError):
        raise ValueError from None
    return text.iso(t)


def wind_of(kmh: int) -> str:
    if kmh >= STRONG_KMH:
        return "strong"
    return "breezy" if kmh >= BREEZY_KMH else "calm"


def _current(reply: dict) -> tuple[str, int, int]:
    """(at, code, wind in whole km/h) from the reply's current."""
    current = reply.get("current")
    if not isinstance(current, dict):
        raise SourceError(NOT_OPEN_METEO)
    at, code, speed = (current.get(k) for k in ("time", "weather_code", "wind_speed_10m"))
    if not _whole(at) or not _whole(code) or not 0 <= code <= 99 or not _number(speed):
        raise SourceError(NOT_OPEN_METEO)
    if speed < 0:
        raise SourceError(NOT_OPEN_METEO)
    kmh = int(Decimal(repr(float(speed))).quantize(Decimal(1), rounding=ROUND_HALF_UP))
    if kmh > contract.WIND_KMH_MAX:
        raise SourceError(NOT_OPEN_METEO)
    try:
        when = text.iso(dt.datetime.fromtimestamp(at, dt.UTC))
    except (OverflowError, OSError, ValueError):
        raise SourceError(NOT_OPEN_METEO) from None
    return when, code, kmh


def _temperature(reply: dict) -> float | None:
    """The temperature now in °C to one decimal place, half away from zero, -0.0 written 0.0; None
    when the reply gives null. Called once the reply's current has been read (_current)."""
    current = reply["current"]
    if "temperature_2m" not in current:
        raise SourceError(NOT_OPEN_METEO)
    value = current["temperature_2m"]
    if value is None:
        return None
    if not _number(value) or not -contract.TEMP_C_MAX <= value <= contract.TEMP_C_MAX:
        raise SourceError(NOT_OPEN_METEO)
    tenths = Decimal(repr(float(value))).quantize(_TENTH, rounding=ROUND_HALF_UP)
    return float(tenths) or 0.0


def _wet_hours(reply: dict) -> list[list]:
    """The wet hours of the reply's hourly lists, each [start in unix seconds, what falls], in
    order. An hour with a code that is not precipitation, or that the table does not know, or a
    null code, is dry."""
    hourly = reply.get("hourly")
    if not isinstance(hourly, dict):
        raise SourceError(NOT_OPEN_METEO)
    times, codes, chances = (
        hourly.get(k) for k in ("time", "weather_code", "precipitation_probability")
    )
    if not isinstance(times, list) or not 1 <= len(times) <= HOURS_MAX:
        raise SourceError(NOT_OPEN_METEO)
    if not all(_whole(t) for t in times) or any(b <= a for a, b in itertools.pairwise(times)):
        raise SourceError(NOT_OPEN_METEO)
    for values in (codes, chances):
        if not isinstance(values, list) or len(values) != len(times):
            raise SourceError(NOT_OPEN_METEO)
    if any(c is not None and not (_whole(c) and 0 <= c <= 99) for c in codes):
        raise SourceError(NOT_OPEN_METEO)
    if any(p is not None and not (_number(p) and 0 <= p <= 100) for p in chances):
        raise SourceError(NOT_OPEN_METEO)
    wet = []
    for t, code, chance in zip(times, codes, chances, strict=True):
        falls = WET.get(code)
        if falls is not None and (chance is None or chance >= RAIN_LIKELY_PCT):
            wet.append([t - HOUR_S, falls])
    return wet


def _kept_wet(value: Any) -> list[list]:
    """Wet hours read back from memory.json: as written, or [] when they are not."""
    if not isinstance(value, list) or len(value) > HOURS_MAX:
        return []
    for i, hour in enumerate(value):
        if (
            not isinstance(hour, list)
            or len(hour) != 2
            or not _whole(hour[0])
            or hour[1] not in contract.RAIN_KINDS
            or (i and hour[0] <= value[i - 1][0])
        ):
            return []
    return [list(hour) for hour in value]


def rain_on_the_way(
    at: str | None, wet: list[list], now: dt.datetime, tz: dt.tzinfo
) -> dict | None:
    """Rain on the way: the first wet hour that has not ended and starts before the next midnight
    in tz, as {"what", "at"}, its start a UTC timestamp to the minute; None when there is none,
    and when the reading (at) is missing or further than STALE_S from now either way."""
    if at is None or not wet:
        return None
    try:
        read = text.parse_iso(at)
    except ValueError:
        return None
    if abs((now - read).total_seconds()) > STALE_S:
        return None
    today = now.astimezone(tz).date()
    midnight = dt.datetime.combine(today + dt.timedelta(days=1), dt.time(0), tzinfo=tz)
    now_s, end_s = now.timestamp(), midnight.timestamp()
    for start, falls in wet:
        if start + HOUR_S > now_s and start < end_s:
            try:
                return {"what": falls, "at": _minute(start)}
            except ValueError:
                return None
    return None


def spells_of(at: str | None, wet: list[list], now: dt.datetime, tz: dt.tzinfo) -> list[dict]:
    """The spells: runs of wet hours with no gap and one kind, that have not ended and start
    before the next midnight in tz, in order, at most SPELLS_MAX, each {"what", "from", "until"}
    as UTC timestamps to the minute. `from` is the start of the run's first hour, which may have
    passed; `until` is the end of its last, or None when that is more than UNTIL_MAX_S from now,
    and a spell with no end is the last. [] under the same terms as rain_on_the_way gives None,
    whose wet hour is always inside the first spell."""
    if at is None or not wet:
        return []
    try:
        read = text.parse_iso(at)
    except ValueError:
        return []
    if abs((now - read).total_seconds()) > STALE_S:
        return []
    today = now.astimezone(tz).date()
    midnight = dt.datetime.combine(today + dt.timedelta(days=1), dt.time(0), tzinfo=tz)
    now_s, end_s = now.timestamp(), midnight.timestamp()
    runs: list[list] = []
    for start, falls in wet:
        if runs and runs[-1][2] == falls and runs[-1][1] == start:
            runs[-1][1] = start + HOUR_S
        else:
            runs.append([start, start + HOUR_S, falls])
    spells = []
    for start, end, falls in runs:
        if end <= now_s:
            continue
        if start >= end_s or len(spells) == SPELLS_MAX:
            break
        open_ended = end - now_s > UNTIL_MAX_S
        try:
            spells.append(
                {
                    "what": falls,
                    "from": _minute(start),
                    "until": None if open_ended else _minute(end),
                }
            )
        except ValueError:
            return []
        if open_ended:
            break
    return spells


def rain_part(rain: dict | None, tz: dt.tzinfo) -> dict | None:
    """The quiet line's part for rain on the way: its kind, and the start of its hour in tz."""
    if rain is None:
        return None
    when = text.parse_iso(rain["at"]).astimezone(tz)
    return {"k": rain["what"], "at": f"{when:%H:%M}"}


def _sun(reply: dict) -> list[dict]:
    """Each day's rise and set, to the minute, yesterday first; null for a day the sun does not
    rise or does not set. The daylight is looked at before the order, since Open-Meteo gives a
    polar night's rise and set both at its midnight."""
    daily = reply.get("daily")
    if not isinstance(daily, dict):
        raise SourceError(NOT_OPEN_METEO)
    rises, sets, light = (daily.get(k) for k in ("sunrise", "sunset", "daylight_duration"))
    lists = (rises, sets, light)
    if not all(isinstance(x, list) for x in lists) or not 1 <= len(rises) <= DAILY_MAX:
        raise SourceError(NOT_OPEN_METEO)
    if len(sets) != len(rises) or len(light) != len(rises):
        raise SourceError(NOT_OPEN_METEO)
    for value in (*rises, *sets):
        if value is not None and not _whole(value):
            raise SourceError(NOT_OPEN_METEO)
    for value in light:
        if value is not None and not (_number(value) and value >= 0):
            raise SourceError(NOT_OPEN_METEO)
    days = []
    before = None
    for rise, set_, daylight in list(zip(rises, sets, light, strict=True))[:SUN_DAYS]:
        if daylight is not None and (daylight == 0 or daylight >= FULL_DAY_S):
            rise = set_ = None
        try:
            day = {
                "rise": None if rise is None else _minute(rise),
                "set": None if set_ is None else _minute(set_),
            }
        except ValueError:
            raise SourceError(NOT_OPEN_METEO) from None
        for key in ("rise", "set"):
            if day[key] is None:
                continue
            if before is not None and day[key] <= before:
                raise SourceError(NOT_OPEN_METEO)
            before = day[key]
        days.append(day)
    return days


def reading_of(reply: Any) -> Reading:
    """The reading a reply gives: the weather, the wind, the temperature and the sun times, with a
    note for a code the table does not know, and the wet hours in its data. Rain on the way is
    None here and the spells are none; the runner works both out at every poll (rain_on_the_way,
    spells_of)."""
    if not isinstance(reply, dict):
        raise SourceError(NOT_OPEN_METEO)
    at, code, kmh = _current(reply)
    facts = {
        "at": at,
        "now": STATES.get(code),
        "wind": wind_of(kmh),
        "code": code,
        "wind_kmh": kmh,
        "sun": _sun(reply),
        "temp_c": _temperature(reply),
        "rain": None,
        "spells": [],
    }
    note = "" if code in STATES else f"weather code {code} not known"
    return Reading(facts, data={"wet": _wet_hours(reply)}, note=note)


class WeatherSource(Source):
    name = "weather"
    section = "weather"
    # Installs started together drift apart, and none waits on Open-Meteo's quarter hours.
    jitter_s = 180.0

    def fetch(self, now: dt.datetime) -> Reading:
        key = self.config.secret(self.name).get("api_key", "")
        body = fetch(
            address(self.settings, key), self.timeout, verify_tls=self.settings["verify_tls"]
        )
        try:
            reply = json.loads(body)
        except (ValueError, RecursionError):
            raise SourceError("response is not JSON") from None
        return reading_of(reply)

    def observe(self, reading: Reading, memory: dict, now: dt.datetime) -> list[dict]:
        """Keep the reading and its wet hours for this location, for a restart or an outage."""
        memory.clear()
        memory.update(
            {
                "for": location(self.settings),
                "facts": copy.deepcopy(reading.facts),
                "wet": copy.deepcopy(reading.data.get("wet", [])),
            }
        )
        return []

    def held(self, memory: dict, now: dt.datetime) -> Reading | None:
        """The reading kept for this location, while it keeps the contract; None otherwise. One
        kept before the temperature and rain on the way is taken with neither, one kept before the
        spells with none, and wet hours that are missing or broken as none."""
        facts = memory.get("facts")
        if memory.get("for") != location(self.settings) or not isinstance(facts, dict):
            return None
        facts = copy.deepcopy(facts)
        if set(facts) == contract.WEATHER_KEYS - {"temp_c", "rain", "spells"}:
            facts.update(temp_c=None, rain=None)
        if set(facts) == contract.WEATHER_KEYS - {"spells"}:
            # Rain on the way is worked out again at every poll, with the spells it must agree with.
            facts.update(rain=None, spells=[])
        if contract.weather_problems(facts):
            return None
        return Reading(facts, data={"wet": _kept_wet(memory.get("wet"))})
