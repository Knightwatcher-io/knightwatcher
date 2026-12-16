"""The contract check against docs/state.md: facts.devices, device_down, defaults, the parts and the
realm."""

import copy
import json
import os
import re
import unittest

from collector import contract
from collector.realm import bestiary, chronicle

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

DEVICES = {
    "list": [
        {
            "name": "Pi",
            "kind": "pi",
            "state": "up",
            "alert": True,
            "seen": True,
            "since": "2026-01-15T08:02:40Z",
        },
        {
            "name": "NAS",
            "kind": "machine",
            "state": "down",
            "alert": True,
            "seen": True,
            "since": "2026-01-15T21:36:10Z",
        },
        {
            "name": "Gate cam",
            "kind": "camera",
            "state": "unknown",
            "alert": True,
            "seen": False,
            "since": None,
        },
        {
            "name": "Study laptop",
            "kind": "machine",
            "state": "down",
            "alert": False,
            "seen": False,
            "since": "2026-01-15T21:00:04Z",
        },
    ]
}

DEVICE_DOWN = {
    "id": "device_down",
    "level": "warning",
    "since": "2026-01-15T21:36:10Z",
    "headline": "NAS DOWN",
    "detail": "no answer for 6 min",
    "devices": [1],
}


def state(devices=DEVICES, conditions=(DEVICE_DOWN,)) -> dict:
    return {
        "schema": 1,
        "generated_at": "2026-01-15T21:42:10Z",
        "interval_s": 10,
        "conditions": copy.deepcopy(list(conditions)),
        "quiet_line": "ALL QUIET",
        "events": [],
        "facts": {"pi": {"up": True}, "devices": copy.deepcopy(devices)},
        "sources": {"device:NAS": {"ok": True, "at": "2026-01-15T21:42:01Z", "error": ""}},
        "defaults": {"look": {}, "display": {}, "quiet": {}, "scenes": {}, "economy": {}},
    }


def broken(change) -> list[str]:
    """The problems found once change has been applied to a valid state."""
    s = state()
    change(s)
    return contract.validate(s)


def entry(s, i=1):
    return s["facts"]["devices"]["list"][i]


class DevicesContractTest(unittest.TestCase):
    def test_a_valid_section_passes(self):
        self.assertEqual(contract.validate(state()), [])
        self.assertEqual(contract.validate(state(None, ())), [])
        # A kind the page may not know yet is still a kind.
        s = state()
        entry(s, 2)["kind"] = "base/owl"
        self.assertEqual(contract.validate(s), [])
        self.assertIn("devices", contract.FACT_SECTIONS)

    def test_the_section(self):
        def set_devices(value):
            return lambda s: s["facts"].__setitem__("devices", value)

        shape = "facts.devices is not null or an object with list alone"
        self.assertIn("facts.devices is neither an object nor null", broken(set_devices([])))
        self.assertIn(shape, broken(set_devices({"list": DEVICES["list"], "more": 1})))
        self.assertIn(shape, broken(set_devices({})))
        size = "facts.devices.list is not a list of 1 to 32"
        self.assertIn(size, broken(set_devices({"list": []})))
        self.assertIn(size, broken(set_devices({"list": DEVICES["list"] * 9})))
        self.assertIn(size, broken(set_devices({"list": {"NAS": {}}})))

    def test_each_field(self):
        w = "facts.devices.list[1]"
        cases = [
            (
                lambda s: s["facts"]["devices"]["list"].__setitem__(1, "NAS"),
                f"{w} is not an object",
            ),
            (
                lambda s: entry(s).__setitem__("name", ""),
                f"{w}.name is not 1 to 20 printable ASCII characters",
            ),
            (
                lambda s: entry(s).__setitem__("name", "V" * 21),
                f"{w}.name is not 1 to 20 printable ASCII characters",
            ),
            (
                lambda s: entry(s).__setitem__("name", "NÄS"),
                f"{w}.name is not 1 to 20 printable ASCII characters",
            ),
            (lambda s: entry(s).__setitem__("name", "pi"), f"{w}.name is listed twice"),
            (lambda s: entry(s).pop("kind"), f"{w}.kind is not text of 1 to 200"),
            (
                lambda s: entry(s).__setitem__("kind", "x" * 201),
                f"{w}.kind is not text of 1 to 200",
            ),
            (
                lambda s: entry(s).__setitem__("state", "gone"),
                f"{w}.state is not up, down or unknown",
            ),
            (lambda s: entry(s).__setitem__("alert", 1), f"{w}.alert is not true or false"),
            (lambda s: entry(s).pop("seen"), f"{w}.seen is not true or false"),
            (lambda s: entry(s).__setitem__("since", None), f"{w}.since is not a UTC timestamp"),
            (
                lambda s: entry(s).__setitem__("since", "15 Jan 21:36"),
                f"{w}.since is not a UTC timestamp",
            ),
            (
                lambda s: entry(s, 2).__setitem__("since", "2026-01-15T21:36:10Z"),
                "facts.devices.list[2].since is not null while unknown",
            ),
            (
                lambda s: entry(s, 3).__setitem__("state", "up"),
                "facts.devices.list[3] is up but not seen",
            ),
        ]
        for change, problem in cases:
            with self.subTest(problem=problem):
                self.assertIn(problem, broken(change))

    def test_device_down_carries_the_positions_of_the_devices(self):
        bad = "conditions[0].devices is not positions in facts.devices.list"
        for places in (None, [], [4], [-1], [1, 1], [True], ["NAS"], 1):
            with self.subTest(places=places):

                def change(s, places=places):
                    s["conditions"][0]["devices"] = places

                self.assertIn(bad, broken(change))
        self.assertIn(bad, broken(lambda s: s["conditions"][0].pop("devices")))
        # With no devices listed, nothing can be down.
        self.assertIn(bad, contract.validate(state(None)))
        self.assertEqual(
            contract.validate(state(conditions=[{**DEVICE_DOWN, "devices": [3, 1]}])), []
        )

    def test_the_examples_in_the_docs_keep_the_contract(self):
        with open(os.path.join(ROOT, "docs", "state.md"), encoding="utf-8") as fh:
            doc = fh.read()
        documents = [
            d
            for d in (json.loads(block) for block in re.findall(r"```json\n(.*?)\n```", doc, re.S))
            if isinstance(d, dict) and "schema" in d
        ]
        self.assertGreaterEqual(len(documents), 2)
        for d in documents:
            self.assertEqual(contract.validate(d), [])
        self.assertTrue(any(d["facts"].get("devices") for d in documents))
        self.assertTrue(any(c["id"] == "device_down" for d in documents for c in d["conditions"]))
        self.assertTrue(any("as" in c for d in documents for c in d["conditions"]))
        self.assertTrue(any(any(d["defaults"].values()) for d in documents))
        self.assertTrue(any("quiet_parts" in d for d in documents))
        self.assertTrue(any(d.get("realm", {}).get("owned") for d in documents))
        self.assertTrue(any(d.get("realm", {}).get("trophies") for d in documents))
        others = [json.loads(b) for b in re.findall(r"```json\n(.*?)\n```", doc, re.S)]
        reports = [d for d in others if "woke" in d]
        self.assertEqual([contract._realm_report(r) for r in reports], [[]])
        books = [json.dumps(d).encode() for d in others if "months" in d]
        self.assertEqual([chronicle.parse(b)[1:] for b in books], [("ok", [])])
        typed = {e["type"] for d in documents for e in d["events"] if "parts" in e}
        self.assertEqual(typed, set(contract.EVENT_PARTS))


STRAINED = {
    "id": "cpu_hot",
    "level": "warning",
    "since": "2026-01-15T21:30:02Z",
    "headline": "NAS MEMORY 93%",
    "detail": "93% for 12 min · CPU 41% · load 3.1",
    "machines": [
        {
            "name": "NAS",
            "device": 1,
            "window_s": 30,
            "memory": {"pct": 93.4, "threshold": 90.0, "since": "2026-01-15T21:30:02Z"},
        }
    ],
}


class StrainContractTest(unittest.TestCase):
    """cpu_hot, Under strain, carries the machines under strain."""

    def check(self, change=None):
        s = state(conditions=[DEVICE_DOWN, STRAINED])
        if change:
            change(s["conditions"][1])
        return contract.validate(s)

    def test_a_valid_entry_passes(self):
        self.assertEqual(self.check(), [])

        def both(c):
            c["machines"][0].pop("device")
            c["machines"][0]["cpu"] = {"pct": 97, "threshold": 85, "since": c["since"]}

        self.assertEqual(self.check(both), [])

    def test_the_machines(self):
        w = "conditions[1].machines"
        pair = {"pct": 97.0, "threshold": 85.0, "since": "2026-01-15T21:30:02Z"}

        def machines(value):
            return lambda c: c.__setitem__("machines", value)

        def first(**over):
            def change(c):
                c["machines"][0].update(over)
                for k, v in over.items():
                    if v is None:
                        del c["machines"][0][k]

            return change

        cases = [
            (lambda c: c.pop("machines"), f"{w} is not a list of 1 to 33 machines"),
            (machines([]), f"{w} is not a list of 1 to 33 machines"),
            (machines([{"name": f"M{i}", "window_s": 30, "cpu": pair} for i in range(34)]),
             f"{w} is not a list of 1 to 33 machines"),
            (machines(["NAS"]), f"{w}[0] is not an object"),
            (first(name=" NAS"), f"{w}[0].name is not 1 to 20 printable ASCII characters"),
            (first(spare=1), f"{w}[0] has a key other than name, device, window_s, cpu and memory"),
            (first(device=4), f"{w}[0].device is not a position in facts.devices.list"),
            (first(device=True), f"{w}[0].device is not a position in facts.devices.list"),
            (first(window_s=0), f"{w}[0].window_s is not a positive whole number"),
            (first(memory=None), f"{w}[0] has neither cpu nor memory"),
            (first(memory={"pct": 93.4}),
             f"{w}[0].memory is not an object of pct, threshold and since"),
            (first(memory={**pair, "pct": "93"}),
             f"{w}[0].memory.pct and threshold are not numbers"),
            (first(memory={**pair, "since": "now"}), f"{w}[0].memory.since is not a UTC timestamp"),
            (
                lambda c: c["machines"].append({"name": "NAS", "window_s": 30, "cpu": pair}),
                f"{w}[1].name is listed twice",
            ),
        ]  # fmt: skip
        for change, problem in cases:
            with self.subTest(problem=problem):
                self.assertIn(problem, self.check(change))

    def test_the_example_in_the_docs_names_its_machines(self):
        with open(os.path.join(ROOT, "docs", "state.md"), encoding="utf-8") as fh:
            doc = fh.read()
        documents = [
            d
            for d in (json.loads(block) for block in re.findall(r"```json\n(.*?)\n```", doc, re.S))
            if isinstance(d, dict) and "schema" in d
        ]
        strained = [c for d in documents for c in d["conditions"] if c["id"] == "cpu_hot"]
        self.assertTrue(strained and all(c.get("machines") for c in strained))


class DefaultsContractTest(unittest.TestCase):
    def test_the_section(self):
        whole = "defaults is not an object with look, display, quiet, scenes and economy"
        self.assertEqual(broken(lambda s: s.pop("defaults")), [whole])
        self.assertEqual(broken(lambda s: s.update(defaults=None)), [whole])
        self.assertEqual(broken(lambda s: s["defaults"].pop("quiet")), [whole])
        # scenes is written always, holding only what the config set
        self.assertEqual(broken(lambda s: s["defaults"].pop("scenes")), [whole])
        self.assertEqual(broken(lambda s: s["defaults"].update(extra={})), [whole])
        self.assertEqual(broken(lambda s: s["defaults"].pop("economy")), [whole])
        for table in ("look", "scenes", "economy"):
            self.assertEqual(
                broken(lambda s, t=table: s["defaults"].update({t: []})),
                ["defaults.look, .display, .quiet, .scenes and .economy are not all objects"],
            )

    def test_the_values_follow_the_config_rules(self):
        def given(**tables):
            return lambda s: s["defaults"].update(tables)

        self.assertEqual(
            broken(
                given(
                    look={"build": "a", "skin": "warm", "monarch_skin": "deep"},
                    display={"headline": "large", "clock": 12, "helmet_indoors": True},
                    quiet={"scenes": ["yard", "camp"], "minutes": 240},
                    scenes={"cpu_hot": "camp", "pi_silent": "battlement"},
                )
            ),
            [],
        )
        # a known scene the page cannot act the condition in keeps the contract; the page
        # ignores it
        self.assertEqual(broken(given(scenes={"night": "court"})), [])
        self.assertEqual(
            broken(given(look={"monarch_hair": "silver", "monarch_robe": "sable"})), []
        )
        self.assertEqual(
            broken(given(scenes={"cpu": "camp", "attack": "moon"}, look={"monarch_robe": "red"})),
            [
                'defaults.look.monarch_robe: unknown value "red"; use blue, forest, violet, wine, '
                'teal or sable, or a long name, "<pack>/<id>"',
                "defaults.scenes.cpu: unknown condition",
                'defaults.scenes.attack: unknown value "moon"; use battlement, camp, house, yard, '
                'cellar, smithy or court, or a long name, "<pack>/<id>"',
            ],
        )
        # the world, the parts and their tables, by long names checked for their form alone
        self.assertEqual(
            broken(
                given(
                    look={
                        "world": "kw.cyber/world.neon",
                        "foe": "kw.cyber/foe.drone",
                        "build": "kw.cyber/body.courier",
                        "skin": "kw.cyber/chrome",
                        "monarch_skin": "kw.cyber/chrome",
                        "monarch_robe": "kw.cyber/panel",
                        "pet_coat": "kw.cyber/steel",
                        "items": {"main": "kw.base/main.arming"},
                        "devices": {"camera": "medieval", "pi": "kw.cyber/props.neon"},
                    },
                    quiet={"scenes": ["kw.cyber/scene.roof", "camp"]},
                    scenes={"cpu_hot": "kw.cyber/scene.lab"},
                )
            ),
            [],
        )
        self.assertEqual(
            broken(given(look={"skin": "pale"}, quiet={"minutes": 0, "pace": 3})),
            [
                'defaults.look.skin: unknown value "pale"; use fair, warm, golden, tan, brown '
                'or deep, or a long name, "<pack>/<id>"',
                "defaults.quiet.pace: unknown setting",
                "defaults.quiet.minutes: must be a whole number from 1 to 240",
            ],
        )


if __name__ == "__main__":
    unittest.main()


QUIET_PARTS = [
    {"k": "quiet"},
    {"k": "backup", "at": "03:12"},
    {"k": "up", "n": "29"},
    {"k": "ads", "n": "4,812", "short": "4.8k"},
]
# Rain on the way and two readings, in their places between quiet and the backup.
RAIN = {"k": "rain", "at": "14:00"}
SOLAR = {"k": "reading", "text": "212W"}
TANK = {"k": "reading", "text": "68% tank"}


def event(type_, parts, text="CAPTION"):
    e = {"seq": 1, "type": type_, "at": "2026-01-15T21:42:07Z", "count": 1, "text": text}
    if parts is not None:
        e["parts"] = parts
    return e


class PartsContractTest(unittest.TestCase):
    def test_quiet_parts_are_optional_and_keep_their_shape(self):
        self.assertEqual(broken(lambda s: s.update(quiet_parts=copy.deepcopy(QUIET_PARTS))), [])
        self.assertEqual(broken(lambda s: s.update(quiet_parts=[{"k": "quiet"}])), [])
        self.assertEqual(
            broken(lambda s: s.update(quiet_parts=[QUIET_PARTS[0], QUIET_PARTS[3]])), []
        )
        self.assertEqual(
            broken(lambda s: s.update(quiet_parts=[])), ["quiet_parts is not a list of parts"]
        )
        self.assertEqual(
            broken(lambda s: s.update(quiet_parts=[{"k": "quiet"}, {"k": "moon"}])),
            ["quiet_parts[1].k is unknown"],
        )
        self.assertEqual(
            broken(lambda s: s.update(quiet_parts=[{"k": "quiet"}, {"k": "up", "n": 29}])),
            ["quiet_parts[1] has a value that is not text of 1 to 52"],
        )
        self.assertEqual(
            broken(lambda s: s.update(quiet_parts=[{"k": "quiet"}, {"k": "ads", "n": "4,812"}])),
            ["quiet_parts[1] does not have the values of its kind"],
        )
        order = (
            "quiet_parts does not start with quiet and keep the order quiet, rain or snow or "
            "sleet, reading, backup, up, ads"
        )
        quiet, backup, up, _ = QUIET_PARTS
        for parts in (
            [backup],
            [quiet, up, backup],
            [quiet, backup, backup],
            [quiet, backup, RAIN],
            [quiet, SOLAR, RAIN],
            [quiet, RAIN, {"k": "snow", "at": "16:00"}],
            [quiet, RAIN, RAIN],
            [quiet, SOLAR, TANK, SOLAR],
        ):
            self.assertEqual(broken(lambda s, p=parts: s.update(quiet_parts=p)), [order])

    def test_rain_on_the_way_and_the_readings_take_their_places(self):
        quiet, backup, up, ads = QUIET_PARTS
        for parts in (
            [quiet, SOLAR],
            [quiet, SOLAR, TANK, backup, up, ads],
            [quiet, TANK, up],
        ):
            self.assertEqual(broken(lambda s, p=parts: s.update(quiet_parts=p)), [])
        kind = "quiet_parts[1] does not have the values of its kind"
        value = "quiet_parts[1] has a value that is not text of 1 to 52"
        for part, problem in (
            ({"k": "reading"}, kind),
            ({"k": "reading", "text": "212W", "at": "14:00"}, kind),
            ({"k": "reading", "text": ""}, value),
            ({"k": "reading", "text": 212}, value),
            ({"k": "sleet", "n": "07:00"}, kind),
            ({"k": "snow", "at": "x" * 53}, value),
        ):
            with self.subTest(part=part):
                self.assertEqual(
                    broken(lambda s, q=part: s.update(quiet_parts=[quiet, q])), [problem]
                )

    def test_rain_on_the_way_agrees_with_the_weather(self):
        quiet, backup, _, _ = QUIET_PARTS

        def written(parts, rain, section=True):
            def change(s):
                s["quiet_parts"] = parts
                if section:
                    s["facts"]["weather"] = {**copy.deepcopy(WEATHER), "rain": rain}

            return broken(change)

        rain = {"what": "rain", "at": "2026-12-03T14:00:00Z"}
        snow = {"what": "snow", "at": "2026-12-03T16:00:00Z"}
        self.assertEqual(written([quiet, RAIN, SOLAR, backup], rain), [])
        self.assertEqual(written([quiet, {"k": "snow", "at": "16:00"}], snow), [])
        self.assertEqual(written([quiet, backup], None), [])
        # A file whose facts leave the weather out is not held to it, as the docs' examples do.
        self.assertEqual(written([quiet, RAIN], None, section=False), [])
        disagrees = "quiet_parts disagrees with facts.weather.rain"
        for parts, given in (
            ([quiet, backup], rain),
            ([quiet, RAIN], None),
            ([quiet, RAIN], snow),
        ):
            with self.subTest(parts=parts, rain=given):
                self.assertEqual(written(parts, given), [disagrees])
        self.assertEqual(
            broken(
                lambda s: s.update(quiet_parts=[quiet, RAIN]) or s["facts"].update(weather=None)
            ),
            [disagrees],
        )
        # A broken rain is reported once, by its own rule.
        self.assertEqual(
            written([quiet, RAIN], "rain"),
            ["facts.weather.rain is not null or an object of what and at"],
        )

    def test_event_parts_are_optional_and_named_by_type(self):
        def events(*given):
            return lambda s: s.update(events=[{**e, "seq": i} for i, e in enumerate(given)])

        good = [
            event("ip_banned", {"addr": "203.0.113.77", "jail": "sshd"}),
            event("ip_banned", {"addr": "203.0.113.77"}),
            event("ip_banned", None),
            event("import", {"title": "A Film (2024)"}),
            event("backup_done", {"at": "03:12"}),
            event("ad_blocked", None, text=""),
        ]
        self.assertEqual(broken(events(*good)), [])
        self.assertEqual(
            broken(events(event("ad_blocked", {"n": "3"}, text=""))),
            ["events[0].parts is on a type that has none"],
        )
        names = "events[0].parts does not have the names of its type"
        for type_, parts in (
            ("ip_banned", {"jail": "sshd"}),
            ("import", {"title": "A Film", "year": "2024"}),
            ("backup_done", ["03:12"]),
        ):
            self.assertEqual(broken(events(event(type_, parts))), [names])
        value = "events[0].parts has a value that is not text of 1 to 44"
        for parts in ({"title": ""}, {"title": "x" * 45}, {"title": 7}):
            self.assertEqual(broken(events(event("import", parts))), [value])


def streams(section) -> list[str]:
    return broken(lambda s: s["facts"].update(streams=section))


class StreamsContractTest(unittest.TestCase):
    def test_each_mode_of_show_keeps_the_contract(self):
        names = {
            "count": 2,
            "titles": ["Harbour of Glass", "Fen Owls - Reedsong"],
            "sessions": [{"who": "Sam", "title": "Harbour of Glass"}, {"who": "Alex"}],
        }
        self.assertEqual(streams(names), [])
        titles = {
            "count": 2,
            "titles": ["Harbour of Glass"],
            "sessions": [{"title": "Harbour of Glass"}],
        }
        self.assertEqual(streams(titles), [])
        self.assertEqual(streams({"count": 0}), [])
        self.assertEqual(streams({"count": 1, "titles": []}), [])
        self.assertEqual(streams(None), [])

    def test_the_section(self):
        self.assertEqual(
            streams({"titles": []}),
            ["facts.streams is not count, with titles and sessions alone beside it"],
        )
        self.assertEqual(
            streams({"count": 1, "player": "Lounge TV"}),
            ["facts.streams is not count, with titles and sessions alone beside it"],
        )
        self.assertEqual(streams({"count": -1}), ["facts.streams.count is not a whole number"])
        self.assertEqual(streams({"count": True}), ["facts.streams.count is not a whole number"])
        self.assertEqual(
            streams({"count": 1, "titles": [""]}),
            ["facts.streams.titles is not a list of text of 1 to 60"],
        )
        self.assertEqual(
            streams({"count": 1, "sessions": []}),
            ["facts.streams.sessions is not a list of 1 to 32 sessions"],
        )
        self.assertEqual(
            streams({"count": 33, "sessions": [{"title": "Harbour of Glass"}] * 33}),
            ["facts.streams.sessions is not a list of 1 to 32 sessions"],
        )
        self.assertEqual(
            streams({"count": 1, "sessions": [{}, {"who": "Sam", "device": "TV"}]}),
            [
                "facts.streams.sessions[0] is not an object with who, title or both",
                "facts.streams.sessions[1] is not an object with who, title or both",
            ],
        )
        self.assertEqual(
            streams({"count": 1, "sessions": [{"who": "x" * 17}, {"title": "y" * 61}]}),
            [
                "facts.streams.sessions[0] has a who or a title that is empty or too long",
                "facts.streams.sessions[1] has a who or a title that is empty or too long",
            ],
        )


WEATHER = {
    "at": "2026-12-03T14:00:00Z",
    "now": "rain",
    "wind": "breezy",
    "code": 61,
    "wind_kmh": 22,
    "sun": [
        {"rise": "2026-12-02T07:46:00Z", "set": "2026-12-02T15:53:00Z"},
        {"rise": "2026-12-03T07:47:00Z", "set": "2026-12-03T15:53:00Z"},
    ],
    "temp_c": 7.4,
    "rain": {"what": "rain", "at": "2026-12-03T14:00:00Z"},
}


def weather(change=None) -> list[str]:
    section = copy.deepcopy(WEATHER)
    if change is not None:
        change(section)
    return broken(lambda s: s["facts"].update(weather=section))


class WeatherContractTest(unittest.TestCase):
    def test_a_valid_section_passes(self):
        self.assertIn("weather", contract.FACT_SECTIONS)
        self.assertEqual(weather(), [])
        self.assertEqual(broken(lambda s: s["facts"].update(weather=None)), [])
        # No current reading yet: the sun times alone.
        none = {"at": None, "now": None, "wind": None, "code": None, "wind_kmh": None}
        self.assertEqual(weather(lambda w: w.update(none, temp_c=None, rain=None)), [])
        # No temperature from Open-Meteo, or none kept from before the readings; no rain on the way.
        self.assertEqual(weather(lambda w: w.update(temp_c=None, rain=None)), [])
        for temp in (-100, 100, 0, -0.1, 12, 7.5, -37.2):
            self.assertEqual(weather(lambda w, t=temp: w.update(temp_c=t)), [], temp)
        for what in ("rain", "snow", "sleet"):
            self.assertEqual(weather(lambda w, k=what: w["rain"].update(what=k)), [], what)
        # An unknown code: no state, the rest set.
        self.assertEqual(weather(lambda w: w.update(now=None, code=42)), [])
        # A polar night, and a list from 1 to 9 days.
        self.assertEqual(weather(lambda w: w.update(sun=[{"rise": None, "set": None}] * 9)), [])
        self.assertEqual(weather(lambda w: w["sun"].pop()), [])
        for state in contract.WEATHER_STATES:
            self.assertEqual(weather(lambda w, s=state: w.update(now=s)), [], state)
        for wind in ("calm", "breezy", "strong"):
            self.assertEqual(weather(lambda w, v=wind: w.update(wind=v)), [], wind)
        for code, kmh in ((0, 0), (99, 500)):
            self.assertEqual(weather(lambda w, c=code, k=kmh: w.update(code=c, wind_kmh=k)), [])

    def test_each_rule(self):
        w = "facts.weather"
        shape = (
            f"{w} is not null or an object of at, now, wind, code, wind_kmh, sun, temp_c and rain"
        )
        temp = f"{w}.temp_c is not null or a number from -100 to 100 to one decimal place"
        rain = f"{w}.rain is not null or an object of what and at"
        unset = [f"{w}.temp_c is set while at is null", f"{w}.rain is set while at is null"]
        together = f"{w}: at, wind, code and wind_kmh are not all null or all set"
        for change, problems in (
            (lambda x: x.update(extra=1), [shape]),
            (lambda x: x.pop("code"), [shape]),
            (lambda x: x.pop("temp_c"), [shape]),
            (lambda x: x.pop("rain"), [shape]),
            (lambda x: x.update(at="2026-12-03 14:00"), [f"{w}.at is not null or a UTC timestamp"]),
            (lambda x: x.update(now="hail"), [f"{w}.now is not null or a weather state"]),
            (lambda x: x.update(wind="gale"), [f"{w}.wind is not null, calm, breezy or strong"]),
            (
                lambda x: x.update(code=100),
                [f"{w}.code is not null or a whole number from 0 to 99"],
            ),
            (
                lambda x: x.update(code=61.0),
                [f"{w}.code is not null or a whole number from 0 to 99"],
            ),
            (
                lambda x: x.update(code=True),
                [f"{w}.code is not null or a whole number from 0 to 99"],
            ),
            (
                lambda x: x.update(wind_kmh=501),
                [f"{w}.wind_kmh is not null or a whole number from 0 to 500"],
            ),
            (
                lambda x: x.update(wind_kmh=-1),
                [f"{w}.wind_kmh is not null or a whole number from 0 to 500"],
            ),
            (lambda x: x.update(wind=None), [together]),
            (
                lambda x: x.update(at=None),
                [together, f"{w}.now is set while at is null", *unset],
            ),
            (
                lambda x: x.update(at=None, wind=None, code=None, wind_kmh=None),
                [f"{w}.now is set while at is null", *unset],
            ),
            (lambda x: x.update(temp_c=7.45), [temp]),
            (lambda x: x.update(temp_c=100.1), [temp]),
            (lambda x: x.update(temp_c=-101), [temp]),
            (lambda x: x.update(temp_c=True), [temp]),
            (lambda x: x.update(temp_c="7.4"), [temp]),
            (lambda x: x.update(temp_c=float("nan")), [temp]),
            (lambda x: x.update(rain="rain"), [rain]),
            (lambda x: x.update(rain={"what": "rain"}), [rain]),
            (lambda x: x["rain"].update(until="2026-12-03T15:00:00Z"), [rain]),
            (
                lambda x: x["rain"].update(what="hail"),
                [f"{w}.rain.what is not rain, snow or sleet"],
            ),
            (
                lambda x: x["rain"].update(at="2026-12-03T14:00:30Z"),
                [f"{w}.rain.at is not a UTC timestamp to the minute"],
            ),
            (
                lambda x: x["rain"].update(at="14:00"),
                [f"{w}.rain.at is not a UTC timestamp to the minute"],
            ),
            (lambda x: x.update(sun=[]), [f"{w}.sun is not a list of 1 to 9 days"]),
            (lambda x: x.update(sun=x["sun"] * 5), [f"{w}.sun is not a list of 1 to 9 days"]),
            (
                lambda x: x["sun"].__setitem__(0, None),
                [f"{w}.sun[0] is not an object of rise and set"],
            ),
            (
                lambda x: x["sun"][0].pop("set"),
                [f"{w}.sun[0] is not an object of rise and set"],
            ),
            (
                lambda x: x["sun"][0].update(rise="2026-12-02T07:46:10Z"),
                [f"{w}.sun[0].rise is not null or a UTC timestamp to the minute"],
            ),
            (
                lambda x: x["sun"][0].update(rise="2026-12-02T15:53:00Z"),
                [f"{w}.sun[0].set is not later than the time before it"],
            ),
            (
                lambda x: x["sun"][1].update(rise="2026-12-02T15:00:00Z"),
                [f"{w}.sun[1].rise is not later than the time before it"],
            ),
        ):
            self.assertEqual(weather(change), problems)
        self.assertIn(
            "facts.weather is neither an object nor null",
            broken(lambda s: s["facts"].update(weather=[])),
        )


REALM = {
    "on": True,
    "open": False,
    "purse": 412,
    "earned": 1532,
    "rate": 14,
    "ledger": {"total": "412", "rate": "+14/h"},
    "renown": {"score": 32, "days": 3, "fixes": 2},
    "owned": ["kw.medieval/tankard", "kw.medieval/birdcage"],
    "bought": [
        {"item": "kw.medieval/tankard", "at": "2026-12-20T20:51:14Z", "by": "knight"},
        {"item": "kw.medieval/birdcage", "at": "2026-12-21T09:12:40Z", "by": "owner"},
    ],
    "knight": {"medieval": {"camp": {"decor2": "kw.medieval/tankard"}}},
    "wish": {"item": "kw.medieval/pennant", "price": 150},
    "today": {"crowns": 202, "wages": 196},
    "orders": [{"id": "6f1c0b9e2d4a47e88a3e1c5d7b9f0a12", "result": "bought"}],
    "admin": None,
    "problem": None,
    "bestiary": {
        "since": "2026-12-20T18:00:04Z",
        "met": [
            {"id": "goblin", "first": "2026-12-20T19:02:31Z", "count": 14},
            {"id": "ghost", "first": "2026-12-22T03:11:50Z", "count": 2},
        ],
        "ahead": [
            {"id": "stream.1", "have": 0, "of": 1, "reach": False},
            {"id": "goblin.100", "have": 14, "of": 100, "reach": True},
            {"id": "calm.month", "have": 8, "of": 30, "reach": True},
        ],
    },
    "trophies": [
        {"id": "goblin.1", "at": "2026-12-20T19:02:31Z"},
        {"id": "ghost.1", "at": "2026-12-22T03:11:50Z"},
    ],
    "report": {
        "from": "2026-12-22T23:00:00Z",
        "woke": "2026-12-23T07:00:00Z",
        "until": "2026-12-23T12:00:00Z",
        "tally": {
            "goblins": 4,
            "flies": 310,
            "crates": 2,
            "backups": 1,
            "streams": 1,
            "crowns": 96,
        },
        "faults": [
            {
                "id": "wan_down",
                "level": "critical",
                "from": "2026-12-23T02:10:00Z",
                "to": "2026-12-23T02:35:00Z",
            },
            {"id": "check", "level": "warning", "from": "2026-12-23T05:00:00Z"},
        ],
        "more": 0,
    },
    "today_tally": {
        "goblins": 0,
        "flies": 41,
        "crates": 0,
        "backups": 0,
        "streams": 0,
        "crowns": 9,
    },
}


def realm(change) -> list[str]:
    return broken(lambda s: (s.update(realm=copy.deepcopy(REALM)), change(s["realm"])))


class RealmContractTest(unittest.TestCase):
    def test_the_section_and_its_short_forms(self):
        self.assertEqual(realm(lambda r: None), [])
        self.assertEqual(broken(lambda s: s.update(realm={"on": False})), [])
        off = {"on": False, "orders": [{"id": "0" * 32, "result": "off"}]}
        self.assertEqual(broken(lambda s: s.update(realm=off)), [])
        alone = {
            "on": True,
            "open": False,
            "problem": "The realm file is from a newer Knightwatcher.",
            "admin": None,
        }
        self.assertEqual(broken(lambda s: s.update(realm=alone)), [])
        self.assertEqual(
            broken(lambda s: s.update(realm={"on": False, "purse": 3})),
            [
                "realm is off and has a key other than on, orders, owned, bought, knight and "
                "trophies"
            ],
        )
        self.assertEqual(
            realm(lambda r: r.pop("wish")),
            ["realm is on and has neither every field nor on, open, problem and admin alone"],
        )

    def test_off_with_what_is_owned_the_knights_placements_and_the_trophies(self):
        def off(**more) -> list[str]:
            return broken(lambda s: s.update(realm={"on": False, **more}))

        owned, knight, trophies = REALM["owned"], REALM["knight"], REALM["trophies"]
        bought = REALM["bought"]
        whole = {"owned": owned, "bought": bought, "knight": knight, "trophies": trophies}
        self.assertEqual(off(**whole, orders=[]), [])
        self.assertEqual(off(owned=[], bought=[], knight={}, trophies=[]), [])
        part = "realm is off and gives owned, bought, knight and trophies in part"
        self.assertEqual(off(owned=owned), [part])
        self.assertEqual(off(trophies=trophies), [part])
        self.assertEqual(off(owned=owned, knight=knight, trophies=trophies), [part])
        # each checked as with the realm on
        self.assertEqual(
            off(
                owned=["a tankard"],
                bought=[],
                knight={"medieval": {"camp": []}},
                trophies=["ghost.1"],
            ),
            [
                "realm.owned is not a list of long names",
                "realm.bought is not realm.owned",
                "realm.knight is not placements of long names by world, scene and place",
                "realm.trophies[0] is not a milestone and when it was earned",
            ],
        )
        self.assertEqual(
            off(owned=[owned[0], owned[0]], bought=[bought[0]] * 2, knight=knight, trophies=[]),
            ["realm.owned lists an item twice"],
        )

    def test_the_bestiary_and_the_trophies(self):
        whole = "realm.bestiary is not an object of since, met and ahead"
        met = "realm.bestiary.met[1] is not a creature met, when first and how often"
        ahead = "realm.bestiary.ahead[1] is not a milestone ahead, how far and whether in reach"
        trophy = "realm.trophies[1] is not a milestone and when it was earned"
        many = [{"id": mid, "at": "2026-12-22T03:11:50Z"} for mid, _ in bestiary.MILESTONES]

        def b(change):
            return lambda r: change(r["bestiary"])

        for change, problem in (
            (lambda r: r.update(bestiary=None), whole),
            (b(lambda b: b.pop("since")), whole),
            (b(lambda b: b.update(since="today")), whole),
            (b(lambda b: b.update(wolves=[])), whole),
            (b(lambda b: b.update(met={})), whole),
            (b(lambda b: b["met"][1].update(id="wolf")), met),
            (b(lambda b: b["met"][1].update(id=["ghost"])), met),
            (b(lambda b: b["met"][1].update(id="goblin")), met),  # twice
            (b(lambda b: b["met"][1].update(first=None)), met),
            (b(lambda b: b["met"][1].update(count=0)), met),
            (b(lambda b: b["met"][1].update(count=10**15 + 1)), met),
            (b(lambda b: b["met"][1].update(up=True)), met),
            (b(lambda b: b["ahead"][1].update(id="stream.1", of=1, have=0)), ahead),  # twice
            (b(lambda b: b["ahead"][1].update(of=99)), ahead),
            (b(lambda b: b["ahead"][1].update(have=100)), ahead),
            (b(lambda b: b["ahead"][1].pop("reach")), ahead),
            (
                lambda r: r["trophies"].append({"id": "calm.month", "at": "2026-12-22T03:11:50Z"}),
                "realm.bestiary lists a milestone that is earned",
            ),
            (lambda r: r["trophies"][1].update(id="wolf.1"), trophy),
            (lambda r: r["trophies"][1].update(id=["ghost.1"]), trophy),
            (lambda r: r["trophies"][1].update(at="today"), trophy),
            (lambda r: r["trophies"][1].update(name="Sheet"), trophy),
            (
                lambda r: r["trophies"].append(r["trophies"][0]),
                "realm.trophies lists a milestone twice",
            ),
            (
                lambda r: (r["bestiary"].update(ahead=[]), r.update(trophies=[*many, many[0]])),
                "realm.trophies is not a list of at most 13",
            ),
        ):
            with self.subTest(problem=problem):
                self.assertEqual(realm(change), [problem])
        self.assertEqual(
            realm(lambda r: (r["bestiary"].update(ahead=[]), r.update(trophies=many))), []
        )

    def test_the_fifths_of_a_full_disk(self):
        disk = {
            "id": "disk_full",
            "level": "warning",
            "since": "2026-12-22T09:02:10Z",
            "headline": "DISK FULL",
            "detail": "/data at 94% · 412 GB free",
        }

        def with_(**more) -> list[str]:
            return broken(lambda s: s.update(conditions=[{**disk, **more}]))

        self.assertEqual(with_(), [], "a collector from before it gives none")
        for n in (1, 3, 5):
            self.assertEqual(with_(fifths=n), [])
        for n in (0, 6, 2.5, "3", True, None):
            self.assertEqual(
                with_(fifths=n), ["conditions[0].fifths is not a whole number from 1 to 5"], n
            )
        other = "conditions[0].fifths is on a condition that is not disk_full"
        self.assertEqual(with_(fifths=3, id="backup_overdue"), [other])
        self.assertEqual(with_(fifths=3, id="check:raid", **{"as": "disk_full"}), [other])

    def test_the_ledger_holds_five_characters_and_six(self):
        for total in ("0", "9,999", "48.1k", "100k", "999k", "1.4M", "100M", "9999M"):
            self.assertEqual(realm(lambda r, t=total: r["ledger"].update(total=t)), [], total)
        for total in ("100.0k", "10000", "99.95k", "12,345", "1.4m", ""):
            self.assertEqual(
                realm(lambda r, t=total: r["ledger"].update(total=t)),
                ["realm.ledger.total is not a total of at most 5 characters"],
                total,
            )
        for rate in ("+0/h", "+999/h", "+1k/h", "+99k/h"):
            self.assertEqual(realm(lambda r, t=rate: r["ledger"].update(rate=t)), [], rate)
        for rate in ("+1000/h", "+100k/h", "14/h", "+1.5k/h"):
            self.assertEqual(
                realm(lambda r, t=rate: r["ledger"].update(rate=t)),
                ["realm.ledger.rate is not a rate of at most 6 characters"],
                rate,
            )

    def test_the_nights_report_and_the_days_tally(self):
        night = "realm.report is not null or a night, its tally and its faults"
        times = "realm.report's from, woke and until are not UTC timestamps in order"
        counts = "realm.report.tally is not the six counts, whole numbers from 0"
        fault = "realm.report.faults[0] is not a fault's id, level and times"
        today = "realm.today_tally is not the six counts, whole numbers from 0"

        def n(change):
            return lambda r: change(r["report"])

        def f(**more):
            return lambda r: r["report"]["faults"][0].update(more)

        for change, problem in (
            (lambda r: r.update(report={}), night),
            (n(lambda n: n.update(cut=False)), night),
            (n(lambda n: n.update(note="x")), night),
            (n(lambda n: n.update(woke="07:00")), times),
            (n(lambda n: n.update(until=n["woke"])), times),
            (n(lambda n: n["tally"].pop("flies")), counts),
            (n(lambda n: n["tally"].update(wages=3)), counts),
            (n(lambda n: n.update(more=-1)), "realm.report.more is not a whole number from 0"),
            (
                n(lambda n: n.update(faults=n["faults"] * 13)),
                "realm.report.faults is not a list of at most 24",
            ),
            (f(id="check:raid"), fault),
            (f(level="work"), fault),
            (f(detail="203.0.113.7"), fault),
            (f(to=None), fault),
            (f(to="2026-12-23T02:09:59Z"), fault),
            (f(cut=False), fault),
            (lambda r: r["today_tally"].update(goblins=-1), today),
            (lambda r: r.update(today_tally=None), today),
        ):
            with self.subTest(problem=problem):
                self.assertEqual(realm(change), [problem])
        self.assertEqual(realm(lambda r: r.update(report=None)), [])
        self.assertEqual(realm(n(lambda n: n.update(cut=True))), [])
        self.assertEqual(realm(f(cut=True)), [])

    def test_each_field(self):
        def owns(item):
            def change(r):
                r["owned"].append(item)
                r["bought"].append({"item": item, "at": "2026-12-22T09:00:00Z", "by": "owner"})

            return change

        for change, problem in (
            (lambda r: r.update(purse=-1), "realm.purse is not a whole number from 0"),
            (lambda r: r.update(earned=1.5), "realm.earned is not a whole number from 0"),
            (owns("a tankard"), "realm.owned is not a list of long names"),
            (owns("kw.medieval/tankard"), "realm.owned lists an item twice"),
            (lambda r: r["owned"].pop(), "realm.bought is not realm.owned"),
            (
                lambda r: r["bought"][0].pop("at"),
                "realm.bought is not a list of items, when and by whom each was bought",
            ),
            (
                lambda r: r["bought"][0].update(by="the cat"),
                "realm.bought is not a list of items, when and by whom each was bought",
            ),
            (
                lambda r: r["knight"]["medieval"]["camp"].update(decor1="tankard"),
                "realm.knight is not placements of long names by world, scene and place",
            ),
            (
                lambda r: r.update(wish={"item": "kw.medieval/crown", "price": 0}),
                "realm.wish is not null or an object of item and price",
            ),
            (
                lambda r: r.update(today={"crowns": 5, "wages": 6}),
                "realm.today is not an object of crowns and the wages among them",
            ),
            (
                lambda r: r["orders"].append({"id": "x", "result": "bought"}),
                "realm.orders[1] is not an order's id and a known result",
            ),
            (
                lambda r: r["orders"].extend([r["orders"][0]] * 8),
                "realm.orders is not a list of at most 8",
            ),
            (
                lambda r: r["renown"].update(score=-3),
                "realm.renown is not an object of score, days and fixes, whole numbers",
            ),
            (
                lambda r: r.update(admin={"id": "c03e5a71f9d24b6c8e0a2b4d6f8a1c3e", "ok": False}),
                "realm.admin is not null or an admin action's id and answer",
            ),
            (
                lambda r: r.update(admin={"id": "x", "ok": True}),
                "realm.admin is not null or an admin action's id and answer",
            ),
            (lambda r: r.update(open=None), "realm.open is not true or false"),
            (lambda r: r.update(problem=""), "realm.problem is not null or text of 1 to 200"),
        ):
            self.assertEqual(realm(change), [problem])
        self.assertEqual(realm(lambda r: r.update(wish=None)), [])
        # the wish's price keeps to the pack's rule for a price, 1 to 999,999
        top = {"item": "kw.medieval/crown", "price": 999_999}
        self.assertEqual(realm(lambda r: r.update(wish=top)), [])
        self.assertEqual(
            realm(lambda r: r.update(wish=dict(top, price=1_000_000))),
            ["realm.wish is not null or an object of item and price"],
        )
        oid = "c03e5a71f9d24b6c8e0a2b4d6f8a1c3e"
        for answer in ({"id": oid, "ok": True}, {"id": oid, "ok": False, "reason": "v is not 1"}):
            self.assertEqual(realm(lambda r, a=answer: r.update(admin=a)), [], answer)
