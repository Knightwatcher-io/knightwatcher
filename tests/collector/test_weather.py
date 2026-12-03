"""The weather source, collector/sources/weather.py, against a local HTTP server and the replies in
fixtures/weather/, shaped as Open-Meteo answers: a winter week near London, a polar night near
Tromso and a midnight sun near McMurdo. Every value in them is invented. No test reaches
Open-Meteo."""

from __future__ import annotations

import copy
import json
import os
import tempfile
import threading
import unittest
import urllib.parse

from collector import contract
from collector.config import ConfigError
from collector.net import AuthError, SourceError
from collector.runner import Runner
from collector.sources import build_sources
from collector.sources.weather import WeatherSource, address, reading_of, rounded
from collector.store import Memory
from kw_helpers import T0, Clock, FakeHttp, at, closed_port, listener, make_config

FIXTURES = os.path.join(os.path.dirname(os.path.abspath(__file__)), "fixtures", "weather")
PARAMS = (
    "&current=weather_code,wind_speed_10m&daily=sunrise,sunset,daylight_duration"
    "&wind_speed_unit=kmh&timezone=auto&timeformat=unixtime&past_days=1&forecast_days=7"
)
# A key with characters that a query carries percent-encoded.
KEY = "Kw/Weather+Key=&x y"
DAY = 86_400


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
            },
        )
        self.assertEqual(r.note, "")
        self.assertEqual(contract.weather_problems(r.facts), [])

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
        self.assertEqual(kept, {"for": "51.50,-0.12", "facts": good})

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
            self.problems(**here, every_s=599), ["sources.weather.every_s: must be at least 600"]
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
