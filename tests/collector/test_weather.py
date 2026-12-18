"""The weather source, collector/sources/weather.py, against a local HTTP server and the replies in
fixtures/weather/, shaped as Open-Meteo answers: a winter week near London with a wet afternoon, a
polar night near Tromso and a midnight sun near McMurdo, each with its temperature and its next 48
hours. Every value in them is invented. No test reaches Open-Meteo."""

from __future__ import annotations

import copy
import datetime as dt
import json
import math
import os
import tempfile
import threading
import unittest
import urllib.parse
import zoneinfo
from typing import ClassVar

from collector import contract
from collector.config import ConfigError
from collector.net import AuthError, SourceError
from collector.runner import Runner
from collector.sources import build_sources
from collector.sources.weather import (
    WeatherSource,
    address,
    rain_on_the_way,
    rain_part,
    reading_of,
    rounded,
    spells_of,
)
from collector.store import Memory
from collector.text import iso
from kw_helpers import T0, Clock, FakeHttp, at, closed_port, listener, make_config

FIXTURES = os.path.join(os.path.dirname(os.path.abspath(__file__)), "fixtures", "weather")
PARAMS = (
    "&current=weather_code,wind_speed_10m,temperature_2m"
    "&hourly=weather_code,precipitation_probability"
    "&daily=sunrise,sunset,daylight_duration"
    "&wind_speed_unit=kmh&temperature_unit=celsius&timezone=auto&timeformat=unixtime"
    "&past_days=1&forecast_days=7&forecast_hours=48"
)
# A key with characters that a query carries percent-encoded.
KEY = "Kw/Weather+Key=&x y"
DAY = 86_400
HOUR = 3600
LONDON = zoneinfo.ZoneInfo("Europe/London")


def utc(text: str) -> dt.datetime:
    return dt.datetime.fromisoformat(text).replace(tzinfo=dt.UTC)


def unix(text: str) -> int:
    return int(utc(text).timestamp())


def reply(name: str) -> dict:
    with open(os.path.join(FIXTURES, f"{name}.json"), encoding="utf-8") as fh:
        return json.load(fh)


def settings(**given) -> dict:
    return {"latitude": 51.5, "longitude": -0.12, "url": "https://api.open-meteo.com", **given}


def source(url: str, env: dict | None = None, **given) -> WeatherSource:
    raw = {"sources": {"weather": settings(url=url, **given)}}
    config = make_config(raw, env)
    (built,) = build_sources(config)
    return built


class AddressTest(unittest.TestCase):
    def test_the_location_is_rounded_to_two_places_half_away_from_zero(self):
        for given, sent in (
            (51.505, "51.51"),
            (-0.125, "-0.13"),
            (89.999, "90.00"),
            (-180.0, "-180.00"),
            (0.004, "0.00"),
            (-0.004, "0.00"),
            (0, "0.00"),
            (51.5, "51.50"),
            (-33.86499, "-33.86"),
        ):
            self.assertEqual(rounded(given), sent, given)

    def test_the_address_byte_for_byte(self):
        base = "https://api.open-meteo.com/v1/forecast?latitude=51.51&longitude=-0.13" + PARAMS
        s = settings(latitude=51.505, longitude=-0.125)
        self.assertEqual(address(s), base)
        self.assertEqual(address(s, KEY), base + "&apikey=Kw%2FWeather%2BKey%3D%26x%20y")
        self.assertEqual(address({**s, "url": "https://api.open-meteo.com/"}), base)
        self.assertEqual(
            address({**s, "url": "http://192.0.2.60:8080/open-meteo/"}),
            "http://192.0.2.60:8080/open-meteo/v1/forecast?latitude=51.51&longitude=-0.13" + PARAMS,
        )

    def test_the_request_reaches_the_server_as_built_with_the_key_or_without(self):
        server = FakeHttp()
        self.addCleanup(server.close)
        server.routes["/v1/forecast"] = (200, reply("london"))
        query = "latitude=51.50&longitude=-0.12" + PARAMS
        source(server.url + "/").fetch(T0)
        source(server.url, {"KW_WEATHER_API_KEY": ""}).fetch(T0)
        source(server.url, {"KW_WEATHER_API_KEY": KEY}).fetch(T0)
        paths = [path for path, _ in server.requests]
        self.assertEqual(
            paths,
            [
                "/v1/forecast?" + query,
                "/v1/forecast?" + query,
                "/v1/forecast?" + query + "&apikey=" + urllib.parse.quote(KEY, safe=""),
            ],
        )
        headers = server.requests[0][1]
        self.assertEqual(headers["User-Agent"], "knightwatcher")

    def test_a_secret_of_its_own_names_the_key(self):
        server = FakeHttp()
        self.addCleanup(server.close)
        server.routes["/v1/forecast"] = (200, reply("london"))
        env = {"KW_WEATHER_API_KEY": "not-this-one", "KW_OM_PAID_API_KEY": "this-one"}
        source(server.url, env, secret="om_paid").fetch(T0)
        self.assertTrue(server.requests[0][0].endswith("&apikey=this-one"))


class MappingTest(unittest.TestCase):
    def read(self, **current):
        doc = reply("london")
        doc["current"].update(current)
        return reading_of(doc)

    def test_every_code_to_its_state(self):
        table = {
            "clear": (0, 1), "cloud": (2,), "overcast": (3,), "fog": (45, 48),
            "drizzle": (51, 53, 55), "sleet": (56, 57, 66, 67), "rain": (61, 63, 80, 81),
            "heavy_rain": (65, 82), "snow": (71, 73, 75, 77, 85, 86), "thunder": (95, 96, 99),
        }  # fmt: skip
        self.assertEqual(set(table), set(contract.WEATHER_STATES))
        for state, codes in table.items():
            for code in codes:
                r = self.read(weather_code=code)
                self.assertEqual((r.facts["now"], r.facts["code"], r.note), (state, code, ""))

    def test_an_unknown_code_is_no_state_with_a_note(self):
        for code in (4, 42, 94, 98):
            r = self.read(weather_code=code)
            self.assertIsNone(r.facts["now"])
            self.assertEqual(r.facts["code"], code)
            self.assertEqual(r.note, f"weather code {code} not known")
            self.assertEqual(contract.weather_problems(r.facts), [])

    def test_the_wind(self):
        for speed, kmh, wind in (
            (0, 0, "calm"),
            (11.4, 11, "calm"),
            (11.5, 12, "breezy"),
            (38.4, 38, "breezy"),
            (38.5, 39, "strong"),
            (39, 39, "strong"),
            (122.6, 123, "strong"),
        ):
            r = self.read(wind_speed_10m=speed)
            self.assertEqual((r.facts["wind_kmh"], r.facts["wind"]), (kmh, wind), speed)
        for bad in (-0.1, None, "12", True, 500.5):
            with self.assertRaises(SourceError) as cm:
                self.read(wind_speed_10m=bad)
            self.assertEqual(str(cm.exception), "reply is not Open-Meteo's")
        doc = reply("london")
        del doc["current"]["wind_speed_10m"]
        with self.assertRaises(SourceError):
            reading_of(doc)

    def test_a_week_near_london(self):
        r = reading_of(reply("london"))
        rises = ["07:46", "07:47", "07:48", "07:50", "07:51", "07:52", "07:53", "07:54"]
        sets = ["15:54", "15:53", "15:53", "15:53", "15:52", "15:52", "15:52", "15:51"]
        want = [
            {
                "rise": f"2026-12-{2 + i:02d}T{rises[i]}:00Z",
                "set": f"2026-12-{2 + i:02d}T{sets[i]}:00Z",
            }
            for i in range(8)
        ]
        self.assertEqual(
            r.facts,
            {
                "at": "2026-12-03T14:00:00Z",
                "now": "rain",
                "wind": "breezy",
                "code": 61,
                "wind_kmh": 22,
                "sun": want,
                "temp_c": 7.4,
                "rain": None,
                "spells": [],
            },
        )
        self.assertEqual(r.note, "")
        self.assertEqual(contract.weather_problems(r.facts), [])
        # The wet hours of the afternoon, each starting an hour before its step: rain from 13:00
        # and 14:00, sleet from 17:00, and snow from 01:00 the next day.
        self.assertEqual(
            r.data["wet"],
            [
                [unix("2026-12-03T13:00"), "rain"],
                [unix("2026-12-03T14:00"), "rain"],
                [unix("2026-12-03T17:00"), "sleet"],
                [unix("2026-12-04T01:00"), "snow"],
            ],
        )

    def test_the_temperature(self):
        for given, kept in (
            (7.4, 7.4), (7.45, 7.5), (7.44, 7.4), (-7.45, -7.5), (-0.04, 0.0), (0, 0.0),
            (12, 12.0), (100, 100.0), (-100, -100.0), (99.96, 100.0), (None, None),
        ):  # fmt: skip
            with self.subTest(given=given):
                temp = self.read(temperature_2m=given).facts["temp_c"]
                self.assertEqual(temp, kept)
                if temp == 0:
                    self.assertEqual(math.copysign(1, temp), 1, "-0.0 is written 0.0")
        for bad in (True, "7.4", 100.1, -100.5, float("inf"), float("nan"), [7.4]):
            with self.subTest(bad=bad), self.assertRaises(SourceError) as cm:
                self.read(temperature_2m=bad)
            self.assertEqual(str(cm.exception), "reply is not Open-Meteo's")
        doc = reply("london")
        del doc["current"]["temperature_2m"]
        with self.assertRaises(SourceError):
            reading_of(doc)
        # A null temperature leaves the rest of the reading as it is.
        r = self.read(temperature_2m=None)
        self.assertEqual((r.facts["now"], contract.weather_problems(r.facts)), ("rain", []))

    def hours(self, *steps):
        """The wet hours of a reply whose hourly lists are steps of (code, chance), an hour apart
        from 10:00 UTC on 3 December 2026."""
        doc = reply("london")
        start = unix("2026-12-03T10:00")
        doc["hourly"] = {
            "time": [start + HOUR * i for i in range(len(steps))],
            "weather_code": [code for code, _ in steps],
            "precipitation_probability": [chance for _, chance in steps],
        }
        return [[(t - start) // HOUR, falls] for t, falls in reading_of(doc).data["wet"]]

    def test_an_hour_is_wet_when_its_code_falls_and_its_chance_is_at_least_half(self):
        # Each hour as (code, chance), and what it keeps: the hour starts an hour before its step.
        for step, wet in (
            ((61, 70), "rain"), ((61, 50), "rain"), ((61, 49), None), ((53, 2), None),
            ((3, 85), None), ((0, 100), None), ((45, 90), None), ((61, None), "rain"),
            ((None, 90), None), ((42, 90), None), ((4, None), None), ((100 - 1, 60), "rain"),
        ):  # fmt: skip
            with self.subTest(step=step):
                self.assertEqual(self.hours(step), [[-1, wet]] if wet else [])
        # What falls, by code: a storm is rain, freezing drizzle and freezing rain are sleet.
        table = {
            "rain": (51, 53, 55, 61, 63, 65, 80, 81, 82, 95, 96, 99),
            "sleet": (56, 57, 66, 67),
            "snow": (71, 73, 75, 77, 85, 86),
        }
        for falls, codes in table.items():
            got = self.hours(*((code, 100) for code in codes))
            self.assertEqual(got, [[i - 1, falls] for i in range(len(codes))], falls)
        self.assertEqual(
            self.hours((3, 0), (66, 55), (3, 0), (71, None)), [[0, "sleet"], [2, "snow"]]
        )

    def test_hourly_lists_that_are_not_open_meteos_are_refused(self):
        def refused(change):
            doc = reply("london")
            change(doc["hourly"])
            with self.assertRaises(SourceError) as cm:
                reading_of(doc)
            self.assertEqual(str(cm.exception), "reply is not Open-Meteo's")

        def bigger(h, n):
            for key in ("weather_code", "precipitation_probability"):
                h[key] = (h[key] * 9)[:n]
            h["time"] = [h["time"][0] + HOUR * i for i in range(n)]

        refused(lambda h: h.clear())
        refused(lambda h: h.pop("precipitation_probability"))
        refused(lambda h: h.update(time=[], weather_code=[], precipitation_probability=[]))
        refused(lambda h: bigger(h, 401))
        refused(lambda h: h["time"].__setitem__(1, h["time"][0]))
        refused(lambda h: h["time"].reverse())
        refused(lambda h: h["time"].__setitem__(0, float(h["time"][0])))
        refused(lambda h: h["time"].__setitem__(0, True))
        refused(lambda h: h["weather_code"].pop())
        refused(lambda h: h["precipitation_probability"].append(0))
        refused(lambda h: h["weather_code"].__setitem__(0, 100))
        refused(lambda h: h["weather_code"].__setitem__(0, "61"))
        refused(lambda h: h["weather_code"].__setitem__(0, 61.0))
        refused(lambda h: h["precipitation_probability"].__setitem__(0, 101))
        refused(lambda h: h["precipitation_probability"].__setitem__(0, -1))
        refused(lambda h: h["precipitation_probability"].__setitem__(0, "70"))
        refused(lambda h: h["precipitation_probability"].__setitem__(0, True))
        refused(lambda h: h["precipitation_probability"].__setitem__(0, float("nan")))
        doc = reply("london")
        doc["hourly"] = []
        with self.assertRaises(SourceError):
            reading_of(doc)
        # A copy that ignores forecast_hours sends all 192, which are read; 400 is the most.
        doc = reply("london")
        bigger(doc["hourly"], 400)
        self.assertTrue(reading_of(doc).data["wet"])
        doc["hourly"]["precipitation_probability"][0] = 49.5
        reading_of(doc)

    def test_a_polar_night_and_a_midnight_sun_have_no_rise_or_set(self):
        # Open-Meteo gives a polar night's rise and set both at its midnight, and a midnight
        # sun's from one midnight to the next: the daylight is looked at before the order.
        for name, now, wind in (
            ("tromso-polar-night", "snow", "calm"),
            ("mcmurdo-midnight-sun", "cloud", "strong"),
        ):
            r = reading_of(reply(name))
            self.assertEqual(r.facts["sun"], [{"rise": None, "set": None}] * 8, name)
            self.assertEqual((r.facts["now"], r.facts["wind"]), (now, wind), name)
            self.assertEqual(contract.weather_problems(r.facts), [], name)

    def test_the_edges_of_a_whole_day_of_daylight(self):
        doc = reply("london")
        daily = doc["daily"]
        daily["daylight_duration"][1] = 86_339.9
        daily["sunrise"][1] = daily["sunset"][0] + 120
        daily["sunset"][1] = daily["sunrise"][1] + 86_339
        for later in range(2, 8):
            daily["sunrise"][later] += DAY
            daily["sunset"][later] += DAY
        self.assertIsNotNone(reading_of(doc).facts["sun"][1]["rise"])
        daily["daylight_duration"][1] = 86_340
        self.assertEqual(reading_of(doc).facts["sun"][1], {"rise": None, "set": None})

    def test_a_null_time_and_times_to_the_minute(self):
        doc = reply("london")
        doc["daily"]["sunrise"][2] = None
        doc["daily"]["sunset"][3] = None
        # 29 seconds past the minute rounds down, 30 up.
        doc["daily"]["sunrise"][0] = doc["daily"]["time"][0] + 8 * 3600 + 29
        doc["daily"]["sunset"][0] = doc["daily"]["time"][0] + 16 * 3600 + 30
        sun = reading_of(doc).facts["sun"]
        self.assertEqual(sun[0], {"rise": "2026-12-02T08:00:00Z", "set": "2026-12-02T16:01:00Z"})
        self.assertIsNone(sun[2]["rise"])
        self.assertIsNotNone(sun[2]["set"])
        self.assertIsNone(sun[3]["set"])

    def test_the_first_nine_days_are_kept(self):
        doc = reply("london")
        daily = doc["daily"]
        for key in ("sunrise", "sunset"):
            daily[key] += [t + 8 * DAY for t in daily[key]]
        daily["daylight_duration"] *= 2
        self.assertEqual(len(reading_of(doc).facts["sun"]), 9)
        for key in ("sunrise", "sunset", "daylight_duration"):
            daily[key] = daily[key][:1]
        self.assertEqual(len(reading_of(doc).facts["sun"]), 1)

    def test_times_out_of_order_are_refused(self):
        def refused(change):
            doc = reply("london")
            change(doc["daily"])
            with self.assertRaises(SourceError) as cm:
                reading_of(doc)
            self.assertEqual(str(cm.exception), "reply is not Open-Meteo's")

        # A rise after its set, a rise equal to it with daylight, and a day before the last.
        refused(lambda d: d["sunrise"].__setitem__(1, d["sunset"][1] + 60))
        refused(lambda d: d["sunrise"].__setitem__(1, d["sunset"][1]))
        refused(lambda d: d["sunrise"].__setitem__(2, d["sunset"][0]))
        refused(lambda d: d["sunset"].__setitem__(0, d["sunrise"][1] + 60))

    def test_replies_that_are_not_open_meteos_are_refused(self):
        def changed(change):
            doc = reply("london")
            change(doc)
            return doc

        for doc in (
            [],
            "text",
            changed(lambda d: d.pop("current")),
            changed(lambda d: d.__setitem__("current", [])),
            changed(lambda d: d["current"].pop("time")),
            changed(lambda d: d["current"].__setitem__("weather_code", "61")),
            changed(lambda d: d["current"].__setitem__("weather_code", 61.0)),
            changed(lambda d: d["current"].__setitem__("weather_code", 100)),
            changed(lambda d: d["current"].__setitem__("time", 1.5e9)),
            changed(lambda d: d.pop("daily")),
            changed(lambda d: d["daily"]["sunset"].pop()),
            changed(lambda d: d["daily"]["daylight_duration"].pop()),
            changed(lambda d: d["daily"].__setitem__("sunrise", [])),
            changed(lambda d: d["daily"]["sunrise"].__setitem__(0, "07:46")),
            changed(lambda d: d["daily"]["daylight_duration"].__setitem__(0, -1)),
            changed(lambda d: d["daily"].__setitem__("sunrise", d["daily"]["sunrise"] * 3)),
        ):
            with self.assertRaises(SourceError) as cm:
                reading_of(doc)
            self.assertEqual(str(cm.exception), "reply is not Open-Meteo's")


class RainOnTheWayTest(unittest.TestCase):
    """Rain on the way, worked out from the wet hours at a moment, in the collector's zone."""

    # The wet hours of the London fixture: rain from 13:00 and 14:00, sleet from 17:00, and snow
    # from 01:00 the next day (UTC, which is London's time in December).
    WET: ClassVar[list] = [
        [unix("2026-12-03T13:00"), "rain"],
        [unix("2026-12-03T14:00"), "rain"],
        [unix("2026-12-03T17:00"), "sleet"],
        [unix("2026-12-04T01:00"), "snow"],
    ]

    def rain(self, now, read=None, wet=None, tz=LONDON):
        at = read or now
        return rain_on_the_way(f"{at}:00Z", self.WET if wet is None else wet, utc(now), tz)

    def test_the_examples(self):
        for now, read, want in (
            ("2026-12-03T11:40", "2026-12-03T11:30", ("rain", "2026-12-03T13:00:00Z")),
            ("2026-12-03T13:20", None, ("rain", "2026-12-03T13:00:00Z")),
            ("2026-12-03T14:59", "2026-12-03T14:00", ("rain", "2026-12-03T14:00:00Z")),
            ("2026-12-03T15:00", "2026-12-03T14:00", ("sleet", "2026-12-03T17:00:00Z")),
            ("2026-12-03T17:59", "2026-12-03T17:00", ("sleet", "2026-12-03T17:00:00Z")),
            ("2026-12-03T18:00", "2026-12-03T17:00", None),
            ("2026-12-04T00:10", "2026-12-03T23:55", ("snow", "2026-12-04T01:00:00Z")),
            ("2026-12-03T16:30", "2026-12-03T14:15", None),
        ):
            with self.subTest(now=now):
                got = self.rain(now, read)
                self.assertEqual(got and (got["what"], got["at"]), want)

    def test_stale_either_way_and_with_no_reading(self):
        self.assertIsNotNone(self.rain("2026-12-03T13:00", "2026-12-03T11:00"))
        self.assertIsNone(self.rain("2026-12-03T13:00", "2026-12-03T10:59"))
        self.assertIsNotNone(self.rain("2026-12-03T13:00", "2026-12-03T15:00"))
        self.assertIsNone(self.rain("2026-12-03T13:00", "2026-12-03T15:01"))
        self.assertIsNone(rain_on_the_way(None, self.WET, utc("2026-12-03T13:00"), LONDON))
        self.assertIsNone(self.rain("2026-12-03T13:00", wet=[]))

    def test_the_rest_of_the_day_ends_at_the_collectors_midnight(self):
        # The hour from 23:00 counts, and the hour from midnight does not.
        late = [[unix("2026-12-03T23:00"), "rain"], [unix("2026-12-04T00:00"), "snow"]]
        got = self.rain("2026-12-03T22:00", wet=late)
        self.assertEqual(got, {"what": "rain", "at": "2026-12-03T23:00:00Z"})
        self.assertIsNone(self.rain("2026-12-03T22:00", wet=late[1:]))
        # In Tokyo the same hours are tomorrow morning, after its midnight at 15:00 UTC.
        tokyo = zoneinfo.ZoneInfo("Asia/Tokyo")
        self.assertIsNone(self.rain("2026-12-03T14:30", wet=late, tz=tokyo))
        self.assertIsNotNone(self.rain("2026-12-03T15:00", wet=late, tz=tokyo))

    def test_the_days_the_clocks_change(self):
        # 25 October 2026 in London has 25 hours: its midnight is 00:00 UTC on the 26th, not
        # 23:00 UTC on the 25th, so the hour from 23:00 UTC is still that day.
        back = [[unix("2026-10-25T23:00"), "rain"]]
        self.assertIsNotNone(self.rain("2026-10-25T21:30", wet=back))
        self.assertIsNone(self.rain("2026-10-25T21:30", wet=[[unix("2026-10-26T00:00"), "rain"]]))
        # 29 March 2026 has 23: its midnight is 23:00 UTC, so the hour from 22:00 UTC (23:00 in
        # London) counts and the hour from 23:00 UTC is the next day.
        self.assertIsNotNone(
            self.rain("2026-03-29T21:00", wet=[[unix("2026-03-29T22:00"), "snow"]])
        )
        self.assertIsNone(self.rain("2026-03-29T21:00", wet=[[unix("2026-03-29T23:00"), "snow"]]))
        self.assertEqual(
            rain_part({"what": "snow", "at": "2026-03-29T22:00:00Z"}, LONDON),
            {"k": "snow", "at": "23:00"},
        )

    def test_a_location_on_the_half_hour(self):
        # A place in India seen from London: its hours start on the half hour in UTC.
        wet = [[unix("2026-12-03T13:30"), "rain"]]
        got = self.rain("2026-12-03T12:40", wet=wet)
        self.assertEqual(got, {"what": "rain", "at": "2026-12-03T13:30:00Z"})
        self.assertEqual(rain_part(got, LONDON), {"k": "rain", "at": "13:30"})
        kolkata = zoneinfo.ZoneInfo("Asia/Kolkata")
        self.assertEqual(rain_part(got, kolkata), {"k": "rain", "at": "19:00"})
        self.assertIsNone(rain_part(None, LONDON))


class SpellsTest(unittest.TestCase):
    """The spells, worked out from the wet hours at a moment, in the collector's zone."""

    WET = RainOnTheWayTest.WET

    def spells(self, now, read=None, wet=None, tz=LONDON):
        at = read or now
        got = spells_of(f"{at}:00Z", self.WET if wet is None else wet, utc(now), tz)
        return [(s["what"], s["from"][11:16], s["until"] and s["until"][11:16]) for s in got]

    def test_the_examples(self):
        rain, sleet = ("rain", "13:00", "15:00"), ("sleet", "17:00", "18:00")
        for now, read, want in (
            ("2026-12-03T11:40", "2026-12-03T11:30", [rain, sleet]),
            # The hour in progress: the spell keeps its start.
            ("2026-12-03T13:20", None, [rain, sleet]),
            ("2026-12-03T14:59", "2026-12-03T14:00", [rain, sleet]),
            ("2026-12-03T15:00", "2026-12-03T14:00", [sleet]),
            ("2026-12-03T18:00", "2026-12-03T17:00", []),
            # After midnight the snow from 01:00 is today's.
            ("2026-12-04T00:10", "2026-12-03T23:55", [("snow", "01:00", "02:00")]),
            ("2026-12-03T16:30", "2026-12-03T14:15", []),
        ):
            with self.subTest(now=now):
                self.assertEqual(self.spells(now, read), want)

    def test_a_run_a_gap_and_a_change_of_kind(self):
        def hours(*given):
            return [[unix(f"2026-12-03T{h}"), kind] for h, kind in given]

        now = "2026-12-03T12:10"
        run = hours(("13:00", "rain"), ("14:00", "rain"), ("15:00", "rain"))
        self.assertEqual(self.spells(now, wet=run), [("rain", "13:00", "16:00")])
        gap = hours(("13:00", "rain"), ("15:00", "rain"), ("16:00", "rain"))
        self.assertEqual(
            self.spells(now, wet=gap), [("rain", "13:00", "14:00"), ("rain", "15:00", "17:00")]
        )
        change = hours(("13:00", "rain"), ("14:00", "rain"), ("15:00", "snow"))
        self.assertEqual(
            self.spells(now, wet=change), [("rain", "13:00", "15:00"), ("snow", "15:00", "16:00")]
        )
        # At most four.
        many = hours(*((f"{h}:00", "rain") for h in range(13, 24, 2)))
        self.assertEqual(len(self.spells(now, wet=many)), 4)
        self.assertEqual(self.spells(now, wet=many)[-1], ("rain", "19:00", "20:00"))

    def test_the_rest_of_the_day_ends_at_the_collectors_midnight(self):
        # A spell that starts before midnight keeps its end after it; one from midnight is tomorrow.
        late = [[unix("2026-12-03T23:00"), "rain"], [unix("2026-12-04T00:00"), "rain"]]
        self.assertEqual(self.spells("2026-12-03T22:00", wet=late), [("rain", "23:00", "01:00")])
        self.assertEqual(self.spells("2026-12-03T22:00", wet=late[1:]), [])
        tokyo = zoneinfo.ZoneInfo("Asia/Tokyo")
        self.assertEqual(self.spells("2026-12-03T14:30", wet=late, tz=tokyo), [])
        self.assertEqual(
            self.spells("2026-12-03T15:00", wet=late, tz=tokyo), [("rain", "23:00", "01:00")]
        )

    def test_an_end_more_than_a_day_off_is_not_given(self):
        def wet_for(hours):
            start = unix("2026-12-03T14:00")
            return [[start + i * HOUR, "rain"] for i in range(hours)]

        now = "2026-12-03T14:00"
        self.assertEqual(self.spells(now, wet=wet_for(24)), [("rain", "14:00", "14:00")])
        got = spells_of(f"{now}:00Z", wet_for(24), utc(now), LONDON)
        self.assertEqual(got[0]["until"], "2026-12-04T14:00:00Z")
        self.assertEqual(self.spells(now, wet=wet_for(25)), [("rain", "14:00", None)])
        # An hour later the 25th hour's end is a day off, and given.
        self.assertEqual(
            self.spells("2026-12-03T14:59", now, wet=wet_for(25)), [("rain", "14:00", None)]
        )
        self.assertEqual(
            self.spells("2026-12-03T15:00", now, wet=wet_for(25)), [("rain", "14:00", "15:00")]
        )

    def test_the_days_the_clocks_change(self):
        # 25 October 2026 in London has 25 hours, so the hour from 23:00 UTC is still that day.
        self.assertEqual(
            self.spells("2026-10-25T21:30", wet=[[unix("2026-10-25T23:00"), "rain"]]),
            [("rain", "23:00", "00:00")],
        )
        self.assertEqual(
            self.spells("2026-10-25T21:30", wet=[[unix("2026-10-26T00:00"), "rain"]]), []
        )
        # 29 March 2026 has 23: the hour from 22:00 UTC counts, the hour from 23:00 UTC does not.
        self.assertEqual(
            self.spells("2026-03-29T21:00", wet=[[unix("2026-03-29T22:00"), "snow"]]),
            [("snow", "22:00", "23:00")],
        )
        self.assertEqual(
            self.spells("2026-03-29T21:00", wet=[[unix("2026-03-29T23:00"), "snow"]]), []
        )

    def test_stale_either_way_with_no_reading_and_on_the_half_hour(self):
        self.assertNotEqual(self.spells("2026-12-03T13:00", "2026-12-03T11:00"), [])
        self.assertEqual(self.spells("2026-12-03T13:00", "2026-12-03T10:59"), [])
        self.assertNotEqual(self.spells("2026-12-03T13:00", "2026-12-03T15:00"), [])
        self.assertEqual(self.spells("2026-12-03T13:00", "2026-12-03T15:01"), [])
        self.assertEqual(spells_of(None, self.WET, utc("2026-12-03T13:00"), LONDON), [])
        self.assertEqual(self.spells("2026-12-03T13:00", wet=[]), [])
        # A place in India seen from London: its hours start on the half hour in UTC.
        wet = [[unix("2026-12-03T13:30"), "rain"], [unix("2026-12-03T14:30"), "rain"]]
        self.assertEqual(self.spells("2026-12-03T12:40", wet=wet), [("rain", "13:30", "15:30")])

    def test_rain_on_the_way_always_falls_in_the_first_spell(self):
        # Every ten minutes through two days, against the London hours and a busier forecast.
        busy = [
            [unix("2026-12-03T09:00") + i * HOUR, kind]
            for i, kind in enumerate(
                ("rain", "rain", "snow", "snow", "", "rain", "", "", "sleet", "rain", "rain")
            )
            if kind
        ]
        for wet in (self.WET, busy):
            start = utc("2026-12-03T00:00")
            for step in range(0, 48 * 6):
                now = start + dt.timedelta(minutes=10 * step)
                read = iso(now - dt.timedelta(minutes=5))
                facts = {
                    **reading_of(reply("london")).facts,
                    "at": read,
                    "rain": rain_on_the_way(read, wet, now, LONDON),
                    "spells": spells_of(read, wet, now, LONDON),
                }
                self.assertEqual(contract.weather_problems(facts), [], now)


class _Collector(unittest.TestCase):
    """A whole collector reading the weather from a local server."""

    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.out = os.path.join(self.tmp.name, "out")
        self.var = os.path.join(self.tmp.name, "var")
        os.mkdir(self.out)
        os.mkdir(self.var)
        self.server = FakeHttp()
        self.addCleanup(self.server.close)
        self.clock = Clock(at(0))

    def runner(self, url=None, latitude=51.5, memory=None, interval_s=10, timeout_s=1.0):
        raw = {
            "collector": {
                "output_dir": self.out,
                "state_dir": self.var,
                "interval_s": interval_s,
                "http_timeout_s": timeout_s,
            },
            "sources": {
                "weather": settings(url=url or self.server.url, latitude=latitude),
            },
        }
        config = make_config(raw, {"KW_WEATHER_API_KEY": KEY})
        memory = memory or Memory(self.var)
        return Runner(config, memory, clock=self.clock)

    def state(self) -> tuple[dict, str]:
        with open(os.path.join(self.out, "state.json"), encoding="utf-8") as fh:
            body = fh.read()
        return json.loads(body), body

    def assert_nothing_private(self, body: str) -> None:
        for private in (
            KEY,
            urllib.parse.quote(KEY, safe=""),
            urllib.parse.quote_plus(KEY),
            "51.5",
            "-0.12",
            "127.0.0.1",
            "open-meteo",
            "forecast",
        ):
            self.assertNotIn(private, body)


class FailuresTest(_Collector):
    """Each failure in its words, with nothing of the address, the location or the key in the
    state file."""

    def test_each_status_and_failure_in_its_words(self):
        for status, words in (
            (400, "HTTP 400"),
            (500, "HTTP 500"),
            (503, "HTTP 503"),
        ):
            body = {"error": True, "reason": "Latitude must be in range of -90 to 90. 51.5 KEY"}
            self.server.routes["/v1/forecast"] = (status, body)
            r = self.runner()
            r.cycle()
            got, text = self.state()
            self.assertEqual(got["sources"]["weather"]["error"], words)
            self.assertFalse(got["sources"]["weather"]["ok"])
            self.assert_nothing_private(text)
        self.server.routes["/v1/forecast"] = (200, b"<html>not json</html>")
        r = self.runner()
        r.cycle()
        self.assertEqual(self.state()[0]["sources"]["weather"]["error"], "response is not JSON")
        refused = f"http://127.0.0.1:{closed_port()}"
        self.runner(refused).cycle()
        got, text = self.state()
        self.assertEqual(got["sources"]["weather"]["error"], "connection refused")
        self.assert_nothing_private(text)

    def test_a_timeout(self):
        quiet = listener()
        self.addCleanup(quiet.close)
        host, port = quiet.getsockname()
        s = source(f"http://{host}:{port}", {"KW_WEATHER_API_KEY": KEY})
        s.timeout = 0.3
        with self.assertRaises(SourceError) as cm:
            s.fetch(T0)
        self.assertEqual(str(cm.exception), "timed out")

    def test_a_refused_key_pauses_the_source(self):
        for status in (401, 403, 429):
            with self.subTest(status=status):
                self.server.routes["/v1/forecast"] = (status, {"error": True, "reason": KEY})
                s = source(self.server.url, {"KW_WEATHER_API_KEY": KEY})
                with self.assertRaises(AuthError):
                    s.fetch(T0)
        r = self.runner()
        r.cycle()
        got, text = self.state()
        self.assertEqual(
            got["sources"]["weather"]["error"], "HTTP 429: credentials refused; paused until 21:20"
        )
        self.assert_nothing_private(text)
        asked = len(self.server.requests)
        self.clock.advance(1199)
        r.cycle()
        self.assertEqual(len(self.server.requests), asked)
        self.server.routes["/v1/forecast"] = (200, reply("london"))
        self.clock.advance(2)
        r.cycle()
        self.assertEqual(len(self.server.requests), asked + 1)
        self.assertTrue(self.state()[0]["sources"]["weather"]["ok"])

    def test_an_unknown_code_is_ok_with_its_note(self):
        doc = reply("london")
        doc["current"]["weather_code"] = 42
        self.server.routes["/v1/forecast"] = (200, doc)
        self.runner().cycle()
        got, _ = self.state()
        self.assertEqual(
            got["sources"]["weather"],
            {"ok": True, "at": "2026-01-15T21:00:00Z", "error": "weather code 42 not known"},
        )
        self.assertIsNone(got["facts"]["weather"]["now"])
        self.assertEqual(contract.validate(got), [])


class CacheTest(_Collector):
    def test_written_after_a_good_read_and_held_through_a_restart_a_failure_and_a_pause(self):
        self.server.routes["/v1/forecast"] = (200, reply("london"))
        self.runner().cycle()
        got, _ = self.state()
        good = got["facts"]["weather"]
        self.assertEqual(good["now"], "rain")
        with open(os.path.join(self.var, "memory.json"), encoding="utf-8") as fh:
            kept = json.load(fh)["sources"]["weather"]
        wet = reading_of(reply("london")).data["wet"]
        self.assertEqual(kept, {"for": "51.50,-0.12", "facts": good, "wet": wet})

        # A restart: the first read is held up past the poll, and the file still has the weather.
        gate = threading.Event()
        self.addCleanup(gate.set)
        self.server.routes["/v1/forecast"] = (200, lambda handler: gate.wait(5) and reply("london"))
        memory = Memory(self.var)
        memory.load()
        r = self.runner(memory=memory, interval_s=5, timeout_s=4.0)
        r.cycle()
        got, _ = self.state()
        self.assertEqual(got["sources"]["weather"]["error"], "first read still running")
        self.assertFalse(got["sources"]["weather"]["ok"])
        self.assertEqual(got["facts"]["weather"], good)
        gate.set()

        # A failed read.
        self.server.routes["/v1/forecast"] = (500, {})
        memory = Memory(self.var)
        memory.load()
        r = self.runner(memory=memory)
        r.cycle()
        got, _ = self.state()
        self.assertEqual(got["sources"]["weather"]["error"], "HTTP 500")
        self.assertEqual(got["facts"]["weather"], good)

        # Paused after a refused key.
        self.server.routes["/v1/forecast"] = (429, {})
        self.clock.advance(1200)
        r.cycle()
        got, _ = self.state()
        self.assertIn("paused until", got["sources"]["weather"]["error"])
        self.assertEqual(got["facts"]["weather"], good)
        self.clock.advance(60)
        r.cycle()
        self.assertEqual(self.state()[0]["facts"]["weather"], good)
        self.assertEqual(contract.validate(self.state()[0]), [])

    def test_dropped_for_another_location_and_refused_when_it_breaks_the_contract(self):
        self.server.routes["/v1/forecast"] = (200, reply("london"))
        self.runner().cycle()
        self.server.routes["/v1/forecast"] = (500, {})
        memory = Memory(self.var)
        memory.load()
        self.runner(latitude=51.6, memory=memory).cycle()
        self.assertIsNone(self.state()[0]["facts"]["weather"])
        # Rounded to the same place, the cache is still this location's.
        memory = Memory(self.var)
        memory.load()
        self.runner(latitude=51.504, memory=memory).cycle()
        self.assertIsNotNone(self.state()[0]["facts"]["weather"])

        s = source(self.server.url)
        kept = {"for": "51.50,-0.12", "facts": reading_of(reply("london")).facts}
        self.assertIsNotNone(s.held(copy.deepcopy(kept), T0))
        for change in (
            lambda f: f.__setitem__("now", "hail"),
            lambda f: f.__setitem__("sun", []),
            lambda f: f.pop("wind"),
            lambda f: f["sun"].reverse(),
        ):
            broken = copy.deepcopy(kept)
            change(broken["facts"])
            self.assertIsNone(s.held(broken, T0))
        self.assertIsNone(s.held({"for": "51.50,-0.12", "facts": ["x"]}, T0))
        self.assertIsNone(s.held({}, T0))

    def test_the_wet_hours_are_kept_and_an_older_reading_is_taken_up(self):
        s = source(self.server.url)
        r = reading_of(reply("london"))
        memory = {}
        s.observe(r, memory, T0)
        self.assertEqual(memory["wet"], r.data["wet"])
        held = s.held(copy.deepcopy(memory), T0)
        self.assertEqual((held.facts, held.data), (r.facts, {"wet": r.data["wet"]}))
        # Kept before the temperature and rain on the way: taken with neither, so a restart
        # after the upgrade still draws the sky from the first file.
        old = copy.deepcopy(memory)
        del old["facts"]["temp_c"], old["facts"]["rain"], old["facts"]["spells"], old["wet"]
        held = s.held(old, T0)
        self.assertEqual(held.facts, {**r.facts, "temp_c": None, "rain": None, "spells": []})
        self.assertEqual(held.data, {"wet": []})
        # Kept before the spells: taken with none, and rain on the way left to the runner.
        before = copy.deepcopy(memory)
        before["facts"]["rain"] = {"what": "rain", "at": "2026-12-03T14:00:00Z"}
        del before["facts"]["spells"]
        held = s.held(before, T0)
        self.assertEqual(held.facts, {**r.facts, "rain": None, "spells": []})
        self.assertEqual(held.data, {"wet": r.data["wet"]})
        # Wet hours that are not as written are none, and the reading still stands.
        for wet in (
            "rain", [[1, "rain"], [1, "snow"]], [[2, "rain"], [1, "snow"]], [[1, "hail"]],
            [[1.0, "rain"]], [[1, "rain", 2]], [None], [[1, "rain"]] * 401,
        ):  # fmt: skip
            broken = {**copy.deepcopy(memory), "wet": wet}
            self.assertEqual(s.held(broken, T0).data, {"wet": []}, wet)
        self.assertIsNone(s.held({**old, "facts": {**old["facts"], "temp_c": 7.45}}, T0))

    def test_rain_on_the_way_from_a_held_reading_through_a_restart(self):
        self.server.routes["/v1/forecast"] = (200, reply("london"))
        # The London reading is of 14:00 on 3 December; the file is written five minutes later.
        self.clock.now = utc("2026-12-03T14:05")
        self.runner().cycle()
        got, body = self.state()
        self.assertEqual(
            got["facts"]["weather"]["rain"], {"what": "rain", "at": "2026-12-03T14:00:00Z"}
        )
        self.assertEqual(got["quiet_parts"][1], {"k": "rain", "at": "14:00"})
        self.assertEqual(got["quiet_line"], "ALL QUIET · RAIN 14:00")
        self.assertEqual(
            got["facts"]["weather"]["spells"],
            [
                {"what": "rain", "from": "2026-12-03T13:00:00Z", "until": "2026-12-03T15:00:00Z"},
                {"what": "sleet", "from": "2026-12-03T17:00:00Z", "until": "2026-12-03T18:00:00Z"},
            ],
        )
        # The quiet line and its parts are written byte for byte as before the spells.
        self.assertIn(
            '"quiet_line": "ALL QUIET · RAIN 14:00",\n "quiet_parts": [\n  {\n   "k": "quiet"\n'
            '  },\n  {\n   "k": "rain",\n   "at": "14:00"\n  }\n ],',
            body,
        )
        self.assertEqual(contract.validate(got), [])
        # A restart with the service failing: the held reading's wet hours still move on.
        self.server.routes["/v1/forecast"] = (500, {})
        memory = Memory(self.var)
        memory.load()
        self.clock.now = utc("2026-12-03T15:10")
        self.runner(memory=memory).cycle()
        got, _ = self.state()
        self.assertEqual(got["sources"]["weather"]["error"], "HTTP 500")
        self.assertEqual(
            got["facts"]["weather"]["rain"], {"what": "sleet", "at": "2026-12-03T17:00:00Z"}
        )
        self.assertEqual(
            got["facts"]["weather"]["spells"],
            [{"what": "sleet", "from": "2026-12-03T17:00:00Z", "until": "2026-12-03T18:00:00Z"}],
        )
        self.assertEqual(got["quiet_line"], "ALL QUIET · SLEET 17:00")
        # Two hours after the reading it is stale, and there is no rain on the way.
        self.clock.now = utc("2026-12-03T16:01")
        memory = Memory(self.var)
        memory.load()
        self.runner(memory=memory).cycle()
        got, _ = self.state()
        self.assertIsNone(got["facts"]["weather"]["rain"])
        self.assertEqual(got["facts"]["weather"]["spells"], [])
        self.assertEqual(got["quiet_parts"], [{"k": "quiet"}])
        self.assertEqual(contract.validate(got), [])


class PaceTest(unittest.TestCase):
    def test_read_at_start_then_each_time_every_s_and_an_offset_have_passed(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        server = FakeHttp()
        self.addCleanup(server.close)
        server.routes["/v1/forecast"] = (200, reply("london"))
        raw = {
            "collector": {"output_dir": tmp.name, "state_dir": tmp.name},
            "sources": {"weather": settings(url=server.url, every_s=600)},
        }
        clock = Clock(at(0))
        r = Runner(make_config(raw), Memory(tmp.name), clock=clock)
        r.cycle()
        self.assertEqual(len(server.requests), 1, "read as the collector starts")
        gaps = []
        last = 0
        for t in range(10, 6000, 10):
            clock.now = at(t)
            before = len(server.requests)
            r.cycle()
            if len(server.requests) > before:
                gaps.append(t - last)
                last = t
        self.assertGreater(len(gaps), 5)
        for gap in gaps:
            # Due once every_s and the offset have passed, give or take a poll's second.
            self.assertGreaterEqual(gap, 600 - 1)
            self.assertLessEqual(gap, 600 + 180 + 10)
        self.assertGreater(len(set(gaps)), 1, "the offset is drawn afresh at each read")


class ConfigTest(unittest.TestCase):
    def problems(self, **given) -> list[str]:
        with self.assertRaises(ConfigError) as cm:
            make_config({"sources": {"weather": given}})
        return cm.exception.problems

    def test_off_until_written_and_its_defaults(self):
        self.assertNotIn("weather", make_config({}).sources)
        c = make_config({"sources": {"weather": {"latitude": 0, "longitude": 0}}})
        self.assertEqual(
            c.sources["weather"],
            {
                "enabled": True,
                "latitude": 0,
                "longitude": 0,
                "every_s": 900,
                "url": "https://api.open-meteo.com",
                "verify_tls": True,
                "secret": "weather",
            },
        )
        self.assertNotIn(
            "weather",
            make_config({"sources": {"weather": {"enabled": False}}}).sources,
            "a table that is off needs no location",
        )

    def test_the_location(self):
        self.assertEqual(
            self.problems(),
            ["sources.weather.latitude: required", "sources.weather.longitude: required"],
        )
        self.assertEqual(
            self.problems(latitude=90.01, longitude=-180.5),
            [
                "sources.weather.latitude: must be a number from -90 to 90",
                "sources.weather.longitude: must be a number from -180 to 180",
            ],
        )
        self.assertEqual(
            self.problems(latitude="51.5", longitude=True),
            [
                "sources.weather.latitude: expected a number",
                "sources.weather.longitude: expected a number",
            ],
        )
        for edge in ((90, 180), (-90, -180), (0.0, 0.0)):
            make_config({"sources": {"weather": {"latitude": edge[0], "longitude": edge[1]}}})
        self.assertEqual(
            self.problems(latitude=float("nan"), longitude=0),
            ["sources.weather.latitude: must be a number from -90 to 90"],
        )

    def test_the_pace_and_the_address(self):
        here = {"latitude": 51.5, "longitude": -0.12}
        self.assertEqual(
            self.problems(**here, every_s=599),
            ["sources.weather.every_s: must be from 600 to 604800"],
        )
        for url, words in (
            ("https://api.open-meteo.com/?x=1", "must not carry a query"),
            ("https://api.open-meteo.com?", "must not carry a query"),
            ("https://api.open-meteo.com/#top", "must not carry a fragment"),
            ("ftp://api.open-meteo.com", "must start with http:// or https://"),
            ("https://user:pw@api.open-meteo.com", "must not carry a user name or password"),
            ("https://api.open-meteo.com:99999", "not a valid web address"),
        ):
            self.assertEqual(self.problems(**here, url=url), [f"sources.weather.url: {words}"], url)
        self.assertEqual(
            self.problems(**here, url="http://192.0.2.60", verify_tls=False),
            ["sources.weather.verify_tls: only applies with an https url"],
        )
        self.assertEqual(
            self.problems(**here, secret="no-dash"),
            ["sources.weather.secret: use letters, digits and underscores"],
        )
        make_config({"sources": {"weather": {**here, "url": "http://192.0.2.60:8080/om/"}}})

    def test_the_key_is_optional_and_scrubbed(self):
        here = {"sources": {"weather": {"latitude": 51.5, "longitude": -0.12}}}
        c = make_config(here, {})
        self.assertEqual((c.secret("weather"), c.missing), ({}, {}))
        self.assertEqual(make_config(here, {"KW_WEATHER_API_KEY": ""}).secret("weather"), {})
        c = make_config(here, {"KW_WEATHER_API_KEY": KEY})
        self.assertEqual(c.secret("weather"), {"api_key": KEY})
        self.assertIn(KEY, c.secret_values())
        # Read whether or not the source is on, for the scrub, as every credential the schema
        # names is.
        self.assertIn(KEY, make_config({}, {"KW_WEATHER_API_KEY": KEY}).secret_values())


if __name__ == "__main__":
    unittest.main()
