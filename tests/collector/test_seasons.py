"""The seasons on a local date (collector/seasons.py): Midwinter from 20 December to 1 January, both
days at each end, across the turn of the year, in a timezone ahead of UTC and one behind, and the
table of dates in tests/web/fixtures/seasons.json that the page's rule is held to as well.
"""

import datetime as dt
import json
import os
import unittest
import zoneinfo

from collector import seasons

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))


def midwinter(first: str, last: str) -> list[dict]:
    return [{"id": "midwinter", "from": first, "to": last}]


class SeasonsTest(unittest.TestCase):
    def test_the_four_seasons_in_the_formats_order(self):
        self.assertEqual(seasons.SEASONS, ("midwinter", "halloween", "anniversary", "household"))

    def test_the_shared_table_of_dates(self):
        with open(os.path.join(ROOT, "tests", "web", "fixtures", "seasons.json"), "rb") as fh:
            days = json.load(fh)["days"]
        self.assertGreaterEqual(len(days), 10)
        for case in days:
            with self.subTest(day=case["day"]):
                self.assertEqual(seasons.on(dt.date.fromisoformat(case["day"])), case["seasons"])

    def test_midwinter_both_days_at_each_end_across_the_turn_of_the_year(self):
        this = midwinter("2026-12-20", "2027-01-01")
        for day, want in (
            ("2026-12-19", []),
            ("2026-12-20", this),
            ("2026-12-21", this),
            ("2026-12-31", this),
            ("2027-01-01", this),
            ("2027-01-02", []),
        ):
            with self.subTest(day=day):
                self.assertEqual(seasons.on(dt.date.fromisoformat(day)), want)

    def test_every_day_of_a_leap_year_and_the_next(self):
        # Midwinter alone, on the 13 days of each turn of the year and no other; the other three
        # are listed and never on.
        day, on = dt.date(2027, 12, 1), []
        while day < dt.date(2030, 2, 1):
            got = seasons.on(day)
            self.assertTrue(all(s["id"] == "midwinter" for s in got))
            self.assertLessEqual(len(got), 1)
            if got:
                on.append(day)
                first, last = (dt.date.fromisoformat(got[0][k]) for k in ("from", "to"))
                self.assertTrue(first <= day <= last)
                self.assertEqual((last - first).days, 12)
            day += dt.timedelta(days=1)
        self.assertEqual(len(on), 3 * 13, "the Midwinters of 2027, 2028 (a leap year) and 2029")

    def test_the_local_date_ahead_of_utc_and_behind_it(self):
        # 23:30 UTC on 19 December is already 20 December in Tokyo and still the 19th in New York;
        # 03:30 UTC on 2 January is the 2nd in Tokyo and still the 1st in New York.
        def on(utc: dt.datetime, zone: str) -> list[dict]:
            return seasons.on(utc.astimezone(zoneinfo.ZoneInfo(zone)).date())

        eve = dt.datetime(2026, 12, 19, 23, 30, tzinfo=dt.UTC)
        self.assertEqual(on(eve, "UTC"), [])
        self.assertEqual(on(eve, "Asia/Tokyo"), midwinter("2026-12-20", "2027-01-01"))
        self.assertEqual(on(eve, "America/New_York"), [])
        after = dt.datetime(2027, 1, 2, 3, 30, tzinfo=dt.UTC)
        self.assertEqual(on(after, "UTC"), [])
        self.assertEqual(on(after, "Asia/Tokyo"), [])
        self.assertEqual(on(after, "America/New_York"), midwinter("2026-12-20", "2027-01-01"))

    def test_the_ends_of_the_calendar(self):
        self.assertEqual(seasons.on(dt.date(9999, 12, 20)), [])
        self.assertEqual(seasons.on(dt.date(1, 1, 1)), [])
        self.assertEqual(seasons.on(dt.date(9999, 1, 1)), midwinter("9998-12-20", "9999-01-01"))


if __name__ == "__main__":
    unittest.main()
