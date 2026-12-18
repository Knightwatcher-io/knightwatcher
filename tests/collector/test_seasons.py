"""The seasons on a local date (collector/seasons.py): the first and last day of each of the year's
nine in both hemispheres and the day either side, every pair of them apart or one inside the other,
which shows first, the household's own dates and the anniversary, a timezone ahead of UTC and one
behind, the table of dates in tests/web/fixtures/seasons.json that the page's rule is held to as
well, and the form of the household's dates, with no problem that quotes one.
"""

import datetime as dt
import itertools
import json
import os
import unittest
import zoneinfo

from collector import seasons

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
ONE = dt.timedelta(days=1)
# The calendar as it was agreed, for a year that begins in 2027: typed here apart from the code.
SAME = {
    "valentine": ("2027-02-10", "2027-02-14"),
    "stpatrick": ("2027-03-13", "2027-03-17"),
    "pride": ("2027-06-01", "2027-06-30"),
    "halloween": ("2027-10-24", "2027-10-31"),
    "bonfire": ("2027-11-01", "2027-11-05"),
    "midwinter": ("2027-12-01", "2028-01-01"),
}
CALENDAR = {
    False: {
        **SAME,
        "blossom": ("2027-04-01", "2027-04-30"),
        "solstice": ("2027-06-18", "2027-06-24"),
        "harvest": ("2027-09-20", "2027-10-19"),
    },
    True: {
        **SAME,
        "blossom": ("2027-10-01", "2027-10-31"),
        "solstice": ("2027-12-18", "2027-12-24"),
        "harvest": ("2027-03-20", "2027-04-19"),
    },
}
ADA = "Ada's birthday"


def date(text: str) -> dt.date:
    return dt.date.fromisoformat(text)


def midwinter(first: str, last: str) -> list[dict]:
    return [{"id": "midwinter", "from": first, "to": last}]


def ids(day: str, **how) -> list[str]:
    return [s["id"] for s in seasons.on(date(day), **how)]


class SeasonsTest(unittest.TestCase):
    def test_the_eleven_seasons_in_the_pages_order(self):
        self.assertEqual(
            seasons.SEASONS,
            (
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
            ),
        )
        year = set(seasons.SEASONS) - {"anniversary", "household"}
        self.assertEqual((set(seasons.NORTH), set(seasons.SOUTH)), (year, year))

    def test_the_shared_table_of_dates(self):
        with open(os.path.join(ROOT, "tests", "web", "fixtures", "seasons.json"), "rb") as fh:
            days = json.load(fh)["days"]
        self.assertGreaterEqual(len(days), 10)
        for case in days:
            with self.subTest(day=case["day"]):
                self.assertEqual(seasons.on(date(case["day"])), case["seasons"])

    def test_both_days_at_each_end_of_every_season_in_both_hemispheres(self):
        for south, calendar in CALENDAR.items():
            self.assertEqual(len(calendar), 9)
            for sid, (first, last) in calendar.items():
                with self.subTest(sid=sid, south=south):
                    want = {"id": sid, "from": first, "to": last}
                    for day in (date(first), date(last)):
                        self.assertIn(want, seasons.on(day, south=south))
                    for day in (date(first) - ONE, date(last) + ONE):
                        on = [s["id"] for s in seasons.on(day, south=south)]
                        self.assertNotIn(sid, on)

    def test_any_two_of_the_year_are_apart_or_one_lies_wholly_inside_the_other(self):
        def days(sid: str, south: bool) -> set[dt.date]:
            # over three years, so that Midwinter's two ends are both among them
            day, found = dt.date(2027, 1, 1), set()
            while day < dt.date(2030, 1, 1):
                if sid in [s["id"] for s in seasons.on(day, south=south)]:
                    found.add(day)
                day += ONE
            return found

        inside = {}
        for south in (False, True):
            on = {sid: days(sid, south) for sid in seasons.NORTH}
            self.assertTrue(all(on.values()))
            for a, b in itertools.combinations(on, 2):
                with self.subTest(a=a, b=b, south=south):
                    both = on[a] & on[b]
                    self.assertIn(both, (set(), on[a], on[b]))
                    if both:
                        short, long = sorted((a, b), key=lambda sid: len(on[sid]))
                        inside.setdefault(south, set()).add((short, long))
        self.assertEqual(
            inside,
            {
                False: {("solstice", "pride")},
                True: {("halloween", "blossom"), ("solstice", "midwinter")},
            },
        )

    def test_the_shorter_shows_while_it_lasts_and_the_longer_comes_back(self):
        for day, south, want in (
            ("2027-06-17", False, ["pride"]),
            ("2027-06-18", False, ["solstice", "pride"]),
            ("2027-06-25", False, ["pride"]),
            ("2027-06-20", True, ["pride"]),
            ("2027-10-23", True, ["blossom"]),
            ("2027-10-31", True, ["halloween", "blossom"]),
            ("2027-12-17", True, ["midwinter"]),
            ("2027-12-24", True, ["solstice", "midwinter"]),
            ("2027-12-25", True, ["midwinter"]),
            ("2027-12-24", False, ["midwinter"]),
        ):
            with self.subTest(day=day, south=south):
                self.assertEqual(ids(day, south=south), want)

    def test_the_households_date_first_then_the_anniversary_then_the_year(self):
        first_day = dt.date(2025, 6, 20)
        got = seasons.on(date("2027-06-20"), own=[(ADA, 6, 20)], first_day=first_day)
        day = {"from": "2027-06-20", "to": "2027-06-20"}
        self.assertEqual(got[0], {"id": "household", **day, "name": ADA})
        self.assertEqual(got[1], {"id": "anniversary", **day})
        self.assertEqual([s["id"] for s in got[2:]], ["solstice", "pride"])
        self.assertTrue(all("name" not in s for s in got[1:]))

    def test_the_households_own_dates(self):
        own = [("Moving-in day", 9, 2), (ADA, 5, 14), ("Sam's birthday", 5, 14), ("Leap", 2, 29)]
        # that day alone, and two on one day as the first
        self.assertEqual(
            seasons.on(date("2027-05-14"), own=own),
            [{"id": "household", "from": "2027-05-14", "to": "2027-05-14", "name": ADA}],
        )
        self.assertEqual((ids("2027-05-13", own=own), ids("2027-05-15", own=own)), ([], []))
        # 29 February on the 28th of a common year, and on the day itself of a leap year
        for day, want in (
            ("2027-02-28", ["household"]),
            ("2027-03-01", []),
            ("2028-02-28", []),
            ("2028-02-29", ["household"]),
            ("2028-03-01", []),
        ):
            with self.subTest(day=day):
                self.assertEqual(ids(day, own=own), want)

    def test_the_anniversary_each_year_after_the_first(self):
        first_day = dt.date(2025, 9, 14)
        for day, want in (
            ("2025-09-14", []),  # the first day itself
            ("2026-09-13", []),
            ("2026-09-14", ["anniversary"]),
            ("2026-09-15", []),
            ("2044-09-14", ["anniversary"]),
        ):
            with self.subTest(day=day):
                self.assertEqual(ids(day, first_day=first_day), want)
        # a first day still to come, this year or later, has none
        for later in (dt.date(2026, 12, 1), dt.date(2027, 9, 14)):
            self.assertEqual(ids("2026-09-14", first_day=later), [])
        leap = dt.date(2024, 2, 29)
        self.assertEqual(ids("2027-02-28", first_day=leap), ["anniversary"])
        self.assertEqual(ids("2028-02-28", first_day=leap), [])
        self.assertEqual(ids("2028-02-29", first_day=leap), ["anniversary"])

    def test_the_local_date_ahead_of_utc_and_behind_it(self):
        # 23:30 UTC on 30 November is already 1 December in Tokyo and still the 30th in New York;
        # 03:30 UTC on 2 January is the 2nd in Tokyo and still the 1st in New York.
        def on(utc: dt.datetime, zone: str) -> list[dict]:
            return seasons.on(utc.astimezone(zoneinfo.ZoneInfo(zone)).date())

        eve = dt.datetime(2026, 11, 30, 23, 30, tzinfo=dt.UTC)
        self.assertEqual(on(eve, "UTC"), [])
        self.assertEqual(on(eve, "Asia/Tokyo"), midwinter("2026-12-01", "2027-01-01"))
        self.assertEqual(on(eve, "America/New_York"), [])
        after = dt.datetime(2027, 1, 2, 3, 30, tzinfo=dt.UTC)
        self.assertEqual(on(after, "UTC"), [])
        self.assertEqual(on(after, "Asia/Tokyo"), [])
        self.assertEqual(on(after, "America/New_York"), midwinter("2026-12-01", "2027-01-01"))

    def test_the_ends_of_the_calendar(self):
        self.assertEqual(seasons.on(dt.date(9999, 12, 1)), [])
        self.assertEqual(seasons.on(dt.date(1, 1, 1)), [])
        self.assertEqual(seasons.on(dt.date(9999, 1, 1)), midwinter("9998-12-01", "9999-01-01"))


NAME = (
    "dates: date 1: name: must be 1 to 24 characters, with no control character and no space at "
    "either end"
)
DAY = "dates: date 1: day: must be a day of the year, MM-DD"
SINCE = "dates: since: must be a date from 2000-01-01 on, YYYY-MM-DD"


class DatesTest(unittest.TestCase):
    def test_every_form_that_is_taken(self):
        for section in (
            {},
            {"list": []},
            {
                "list": [{"name": ADA, "day": "05-14"}, {"name": "x", "day": "09-02", "on": False}],
                "since": "2026-09-14",
            },
            # 24 characters of any script, a character of two units counted once; 29 February
            {"list": [{"name": "\U0001f382" * 24, "day": "02-29", "on": True}]},
            {"list": [{"name": "誕生日", "day": "12-31"}] * 16, "since": "2000-01-01"},
        ):
            with self.subTest(section=section):
                self.assertEqual(seasons.check_dates(section), [])

    def test_every_form_that_is_refused_with_its_problem(self):
        good = {"name": ADA, "day": "05-14"}
        cases = [
            (None, ["dates: must be a table of list and since"]),
            ([], ["dates: must be a table of list and since"]),
            ({"days": []}, ["dates: names an unknown key; use list and since"]),
            ({"list": {}}, ["dates: list: must be a list of at most 16 dates"]),
            ({"list": [good] * 17}, ["dates: list: must be a list of at most 16 dates"]),
            ({"list": [good, ADA]}, ["dates: date 2: must be a table of name, day and on"]),
            (
                {"list": [good, {**good, "year": 1990}]},
                ["dates: date 2: names an unknown key; use name, day and on"],
            ),
            ({"list": [{**good, "on": 1}]}, ["dates: date 1: on: must be true or false"]),
            ({"list": [{}], "since": None}, [NAME, DAY, SINCE]),
        ]
        for name in (
            "",
            " Ada",
            "Ada ",
            "A" * 25,
            "Ada\nB",
            "Ada\x7f",
            "Ada\x85B",
            "\ud83d",
            "\ufeffAda",
            7,
        ):
            cases.append(({"list": [{**good, "name": name}]}, [NAME]))
        for day in ("02-30", "13-01", "00-10", "5-14", "05-14 ", "2027-05-14", "٠٥-١٤", 514):
            cases.append(({"list": [{**good, "day": day}]}, [DAY]))
        for since in ("1999-12-31", "2026-02-29", "20260914", "2026-09-14T00:00", 2026):
            cases.append(({"since": since}, [SINCE]))
        for section, want in cases:
            with self.subTest(section=section):
                self.assertEqual(seasons.check_dates(section), want)

    def test_no_problem_quotes_what_was_sent(self):
        # The server logs the problems of a write it refuses, and a date names a person.
        bad = {
            "Wren": 1,
            "list": [{"name": "Wren " * 6, "day": "Wren", "on": "Wren", "Wren": 1}, "Wren"],
            "since": "Wren",
        }
        problems = seasons.check_dates(bad)
        self.assertEqual(len(problems), 7)
        self.assertNotIn("Wren", "\n".join(problems))
        self.assertTrue(all(p.startswith("dates:") for p in problems))

    def test_the_collector_drops_a_bad_entry_and_keeps_the_rest(self):
        listed = [
            {"name": ADA, "day": "05-14"},
            {"name": "x" * 25, "day": "05-15"},
            {"name": "Moving-in day", "day": "09-02", "on": False},
            "05-16",
            {"name": "Leap", "day": "02-29", "on": True},
        ]
        shared = {"v": 1, "look": {}, "dates": {"list": listed, "since": "2026-09-14", "x": 1}}
        self.assertEqual(
            seasons.household_dates(shared),
            seasons.Dates(((ADA, 5, 14), ("Leap", 2, 29)), dt.date(2026, 9, 14)),
        )
        # a first day refused leaves the dates, and the first sixteen that pass are read
        many = [{"name": f"Day {i}", "day": "05-14"} for i in range(20)]
        got = seasons.household_dates({"v": 1, "dates": {"list": many, "since": "soon"}})
        self.assertEqual((len(got.own), got.own[15][0], got.since), (16, "Day 15", None))
        for nothing in (
            None,
            [],
            "dates",
            {"v": 2, "dates": {"list": listed}},
            {"v": 1},
            {"v": 1, "dates": []},
            {"v": 1, "dates": {"list": "x"}},
        ):
            with self.subTest(shared=nothing):
                self.assertEqual(seasons.household_dates(nothing), seasons.Dates())


if __name__ == "__main__":
    unittest.main()
