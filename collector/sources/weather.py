"""The weather and the sun times at one location, from Open-Meteo or a service with its API.

One GET to {url}/v1/forecast every every_s seconds, plus an offset of up to three minutes drawn
afresh at each read (Source.jitter_s). The location is rounded to two decimal places as the
address is built, and nothing more precise is sent, logged or kept. The reply gives the weather
code and the wind now, and the sunrise, sunset and daylight of yesterday and the coming week; the
code is mapped onto ten states and the wind onto three strengths, and the sun times are kept to
the minute. The last good reading is kept in memory.json for this location, and held (Source.held)
whenever there is no fresh one, so a restart or an outage still gives the page the sun times.
"""

from __future__ import annotations

import copy
import datetime as dt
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
QUERY = (
    "current=weather_code,wind_speed_10m&daily=sunrise,sunset,daylight_duration"
    "&wind_speed_unit=kmh&timezone=auto&timeformat=unixtime&past_days=1&forecast_days=7"
)
_HUNDREDTH = Decimal("0.01")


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
    """The reading a reply gives: the weather, the wind and the sun times, with a note for a code
    the table does not know."""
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
    }
    note = "" if code in STATES else f"weather code {code} not known"
    return Reading(facts, note=note)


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
        """Keep the reading for this location, for a restart or an outage."""
        memory.clear()
        memory.update({"for": location(self.settings), "facts": copy.deepcopy(reading.facts)})
        return []

    def held(self, memory: dict, now: dt.datetime) -> Reading | None:
        """The reading kept for this location, while it keeps the contract; None otherwise."""
        facts = memory.get("facts")
        if memory.get("for") != location(self.settings) or not isinstance(facts, dict):
            return None
        if contract.weather_problems(facts):
            return None
        return Reading(copy.deepcopy(facts))
