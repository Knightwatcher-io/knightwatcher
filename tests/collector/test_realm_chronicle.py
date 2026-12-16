"""The chronicle (collector/realm/chronicle.py) and the diary at each poll
(collector/realm/shop.py): a year of days and a line a month with no count lost, the turn of the
day stopped after every write, a restart in the middle of a day, the file damaged, newer or too
large, the admin page's reset and restore, and nothing private in what is written. Every figure,
name and time is invented."""

import datetime as dt
import json
import os
import tempfile
import unittest
import unittest.mock
import zoneinfo

from test_realm_diary import DISK, WAN, fault, w_page
from test_realm_shop import CAT, Harness, check, text_iso

from collector.realm import chronicle, diary, shop
from collector.realm import file as realm_file

NEW_YEAR = dt.date(2025, 1, 1)
LONDON = zoneinfo.ZoneInfo("Europe/London")


def day(n: int, faults=(), more=0, **counts) -> dict:
    """The nth day from New Year's Day 2025."""
    name = (NEW_YEAR + dt.timedelta(days=n)).isoformat()
    return {"day": name, **w_page(**counts), "faults": list(faults), "more": more}


def noon(n: int, hour=12, minute=0) -> dt.datetime:
    return dt.datetime(2025, 1, 1, hour, minute, tzinfo=dt.UTC) + dt.timedelta(days=n)


class BookTest(unittest.TestCase):
    def test_a_day_that_leaves_goes_into_its_month_and_no_count_is_lost(self):
        book = None
        for n in range(500):
            faults = [fault(DISK, noon(n), noon(n, 13))] * (n % 3 == 0)
            book = chronicle.add(book, day(n, faults, goblins=n, crowns=1, more=n % 2), dt.UTC)
            if n == 365:
                self.assertEqual((len(book["days"]), book["months"]), (366, []))
            if n == 366:
                first = {"month": "2025-01", "days": 1, "faults": 1, "down_s": 0}
                self.assertEqual(book["days"][0]["day"], "2025-01-02")
                self.assertEqual(book["months"], [{**first, "tally": day(0, crowns=1)["tally"]}])
        self.assertEqual((book["since"], len(book["days"])), ("2025-01-01", 366))
        self.assertEqual([m["days"] for m in book["months"]], [31, 28, 31, 30, 14])
        for name, total in (("goblins", sum(range(500))), ("crowns", 500)):
            got = sum(e["tally"][name] for e in book["days"] + book["months"])
            self.assertEqual(got, total, name)
        kept = sum(len(d["faults"]) + d["more"] for d in book["days"])
        self.assertEqual(kept + sum(m["faults"] for m in book["months"]), 167 + 250)
        self.assertEqual(chronicle.parse(chronicle.dump(book)), (book, "ok", []))

    def test_the_newest_day_is_replaced_and_any_other_there_is_left(self):
        book = chronicle.add(chronicle.add(None, day(0, crates=1), dt.UTC), day(2), dt.UTC)
        again = chronicle.add(book, day(2, crates=5), dt.UTC)
        self.assertEqual([d["tally"]["crates"] for d in again["days"]], [1, 5])
        self.assertEqual(chronicle.add(again, day(0, crates=9), dt.UTC), again)

    def test_a_day_older_than_the_newest_goes_in_at_its_place(self):
        book = None
        for n in (5, 400, 6, 8, 7, 2):
            book = chronicle.add(book, day(n, crates=n), dt.UTC)
        self.assertEqual([d["tally"]["crates"] for d in book["days"]], [2, 5, 6, 7, 8, 400])
        self.assertEqual((book["since"], book["months"]), ("2025-01-03", []))
        self.assertEqual(chronicle.parse(chronicle.dump(book)), (book, "ok", []))

    def test_a_day_older_than_a_full_year_is_counted_once_however_often_it_is_closed(self):
        book = None
        for n in range(40, 40 + chronicle.DAYS):
            book = chronicle.add(book, day(n), dt.UTC)
        self.assertNotIn("left", book)
        waited = [day(n, crates=1) for n in (3, 4, 500)]
        once = book
        for d in waited:
            once = chronicle.add(once, d, dt.UTC)
        twice = once
        for d in waited:
            twice = chronicle.add(twice, d, dt.UTC)
        self.assertEqual(twice, once)
        self.assertEqual(len(once["days"]), chronicle.DAYS)
        line = once["months"][0]
        self.assertEqual((line["month"], line["days"]), ("2025-01", 2))
        self.assertEqual(line["tally"]["crates"], 2)
        self.assertEqual(once["left"], ["2025-01-04", "2025-01-05", "2025-02-10"])

    def test_a_fault_that_turned_critical_counts_whole_in_its_day_and_once_in_its_month(self):
        risen = {**DISK, "level": "critical"}
        first = day(0, [fault(DISK, noon(0, 22))])
        then = day(1, [fault(risen, noon(0, 22), noon(1, 2))])
        self.assertEqual(chronicle.down_s(first, dt.UTC), 0, "a warning as far as it knew")
        self.assertEqual(chronicle.down_s(then, dt.UTC), 2 * 3600)
        book = None
        for d in (first, then, *(day(n) for n in range(2, 2 + chronicle.DAYS))):
            book = chronicle.add(book, d, dt.UTC)
        line = book["months"][0]
        self.assertEqual((line["days"], line["faults"], line["down_s"]), (2, 1, 7200))

    def test_a_fault_that_runs_past_its_day_counts_to_the_days_end(self):
        past = day(0, [fault(WAN, noon(0, 23), noon(1, 5))])
        self.assertEqual(chronicle.down_s(past, dt.UTC), 3600)
        none = day(0, [fault(WAN, noon(1, 1), noon(1, 5))])
        self.assertEqual(chronicle.down_s(none, dt.UTC), 0)

    def test_a_months_faults_count_each_once_on_the_last_day_that_has_it(self):
        began, ended = noon(0, 22), noon(2, 3)
        book = None
        for d in (
            day(0, [fault(WAN, began), fault(DISK, noon(0), noon(0, 13))]),
            day(1, [fault(WAN, began)]),
            # ended before midnight, and back within ten minutes of it
            day(2, [fault(WAN, began, ended), fault(DISK, noon(2, 23), noon(2, 23, 58))]),
            day(3, [fault(DISK, noon(2, 23), noon(3, 1))]),
        ):
            book = chronicle.add(book, d, dt.UTC)
        for n in range(4, 370):
            book = chronicle.add(book, day(n), dt.UTC)
        self.assertEqual(book["days"][0]["day"], "2025-01-05")
        line = book["months"][0]
        self.assertEqual((line["days"], line["faults"]), (4, 3))
        self.assertEqual(line["down_s"], 29 * 3600, "the line down from 22:00 to 03:00 two days on")

    def test_the_time_down_counts_an_overlap_once_and_only_the_part_in_the_day(self):
        attack = {"id": "attack", "level": "critical"}
        d = day(
            0,
            [
                fault(WAN, noon(-1), noon(0, 1)),
                fault(attack, noon(0, 10), noon(0, 12)),
                fault(WAN, noon(0, 11), noon(0, 11, 30)),
                fault(WAN, noon(0, 11), noon(0, 13)),
                fault(DISK, noon(0, 15), noon(0, 16)),
                fault(attack, noon(0, 23)),
            ],
        )
        self.assertEqual(chronicle.down_s(d, dt.UTC), (1 + 3 + 1) * 3600)
        for date, hours in (("2026-03-29", 23), ("2026-10-25", 25)):
            whole = {"day": date, **w_page(), "faults": [fault(WAN, noon(0))]}
            self.assertEqual(chronicle.down_s(whole, LONDON), hours * 3600, date)

    def test_a_year_of_full_days_stays_within_the_files_limit(self):
        def full(n):
            return day(n, [fault(WAN, noon(n, 1, i), noon(n, 2, i)) for i in range(24)], flies=1)

        book = {"v": 1, "since": "2025-01-01", "days": [full(n) for n in range(365)], "months": []}
        book = chronicle.add(book, full(365), dt.UTC)
        size = len(chronicle.dump(book))
        self.assertLessEqual(size, chronicle.MAX_FILE)
        self.assertGreater(size, chronicle.MAX_FILE - 8192, "no more days leave than must")
        self.assertEqual(sum(e["tally"]["flies"] for e in book["days"] + book["months"]), 366)

    def test_what_is_damaged_what_is_newer_and_what_is_left_out_alone(self):
        good = chronicle.add(chronicle.add(None, day(0), dt.UTC), day(1), dt.UTC)
        for body in (b"{", b"[]", b'{"v": 0}', b'{"v": 1}', b'{"v": true}'):
            self.assertEqual(chronicle.parse(body)[1], "damaged", body)
        for change in (
            {"since": None},
            {"days": {}},
            {"months": None},
            {"left": 4},
            {"x": "\ud800"},
        ):
            body = json.dumps({**good, **change}).encode()
            self.assertEqual(chronicle.parse(body)[1], "damaged", change)
        self.assertEqual(chronicle.parse(b'{"v": 2}')[:2], (None, "newer"))
        month = {"month": "2024-12", "days": 3, "faults": 0, "down_s": 0}
        month["tally"] = w_page()["tally"]
        bad = {
            **good,
            "days": [*good["days"], day(1), {**day(2), "more": None}, day(3)],
            "months": [{**month, "month": "2024-13"}, {**month, "down_s": -1}, month],
        }
        got, how, said = chronicle.parse(chronicle.dump(bad))
        self.assertEqual((how, len(said)), ("ok", 4))
        self.assertEqual([d["day"][-2:] for d in got["days"]], ["01", "02", "04"])
        self.assertEqual(got["months"], [month])


class Stopped(BaseException):
    """The collector killed in the middle of a write."""


class KeeperTest(Harness):
    """The keeper from 23:50 on 23 December 2026."""

    def setUp(self):
        super().setUp()
        self.settings(economy={"knight_shops": False})
        self.at = dt.datetime(2026, 12, 23, 23, 50, tzinfo=dt.UTC)
        # days of polls: the disk need not be waited for at each write
        sync = unittest.mock.patch("os.fsync")
        sync.start()
        self.addCleanup(sync.stop)

    def start(self) -> None:
        self.keeper = shop.Keeper(self.var, self.out, self.server, catalogue=CAT)

    def event(self, kind: str, n=1, after_s=10) -> dict:
        at = text_iso(self.at + dt.timedelta(seconds=after_s))
        return {"seq": 1, "type": kind, "at": at, "count": n, "text": ""}

    def to(self, when: dt.datetime, every_s=60, **what) -> dict:
        while self.at < when:
            section = self.poll(min(every_s, (when - self.at).total_seconds()), **what)
        return section

    def midnight(self, n=1) -> dt.datetime:
        return dt.datetime(2026, 12, 23 + n, tzinfo=dt.UTC)

    def book(self, folder=None, name=chronicle.FILE) -> dict:
        with open(os.path.join(folder or self.var, name), encoding="utf-8") as fh:
            return json.load(fh)

    def write(self, name: str, data) -> None:
        with open(os.path.join(self.var, name), "wb") as fh:
            fh.write(data if isinstance(data, bytes) else json.dumps(data).encode())

    def names(self, folder) -> list[str]:
        return sorted(n for n in os.listdir(folder) if n.startswith("chronicle"))

    def test_the_day_goes_to_the_chronicle_at_the_turn_and_out_of_the_realm_file(self):
        s = self.poll(events=[self.event("ip_banned", 30), self.event("import", 2)])
        self.assertEqual((s["today_tally"]["goblins"], s["today_tally"]["crates"]), (30, 2))
        self.assertEqual(s["today_tally"]["crowns"], s["earned"], "25 goblins of the 30 paid")
        self.poll(events=[self.event("backup_done")], streams={"count": 3})
        s = self.poll(streams={"count": 1}, adblock={"blocked_today": 100})
        s = self.poll(adblock={"blocked_today": 112})
        tally = s["today_tally"]
        self.assertEqual((tally["backups"], tally["streams"], tally["flies"]), (1, 2, 12))
        self.assertEqual(s["bestiary"]["met"][1]["count"], 12, "the bestiary's count")
        self.assertEqual(self.names(self.var), [])
        s = self.to(self.midnight(), streams={"count": 1})
        self.assertEqual(s["today_tally"]["goblins"], 0)
        book = self.book()
        self.assertEqual((book["since"], len(book["days"])), ("2026-12-23", 1))
        self.assertEqual(book["days"][0]["tally"], tally | {"crowns": book_crowns(book)})
        self.assertEqual(book_crowns(book) + s["today_tally"]["crowns"], s["earned"])
        self.assertEqual(self.book(self.out), book)
        self.assertNotIn("closed", self.realm_on_disk()["diary"])
        for folder, mode in ((self.var, 0o640), (self.out, 0o644)):
            path = os.path.join(folder, chronicle.FILE)
            self.assertEqual(os.stat(path).st_mode & 0o777, mode)

    def test_a_restart_in_the_day_changes_nothing_it_counts(self):
        days = []
        for restart in (False, True):
            with tempfile.TemporaryDirectory() as folder:
                self.var, self.out = (os.path.join(folder, d) for d in ("v", "o"))
                os.mkdir(self.var)
                os.mkdir(self.out)
                self.at = dt.datetime(2026, 12, 23, 23, 50, tzinfo=dt.UTC)
                self.start()
                n = 0
                while self.at < self.midnight():
                    n += 1
                    wan = [WAN] if 5 < n < 40 else []
                    self.poll(
                        conditions=wan,
                        events=[self.event("ip_banned")],
                        streams={"count": 1},
                        adblock={"blocked_today": 5 * n},
                    )
                    if restart and n in (20, 45):
                        self.keeper.close(self.at)
                        self.start()
                days.append(self.book()["days"])
        self.assertEqual(days[0], days[1])
        self.assertEqual(days[0][0]["tally"]["goblins"], 59)
        self.assertEqual(len(days[0][0]["faults"]), 1)

    def test_a_stop_after_any_write_of_the_turn_neither_loses_a_day_nor_doubles_it(self):
        whole, real = None, shop.atomic_write
        for writes in range(6):
            with tempfile.TemporaryDirectory() as folder:
                self.var, self.out = (os.path.join(folder, d) for d in ("v", "o"))
                os.mkdir(self.var)
                os.mkdir(self.out)
                self.at = dt.datetime(2026, 12, 22, 23, 50, tzinfo=dt.UTC)
                self.start()
                self.poll(events=[self.event("ip_banned", 2)])
                self.to(self.midnight(0))
                self.poll(events=[self.event("ip_banned", 3)], conditions=[DISK])
                self.to(self.midnight() - dt.timedelta(seconds=10), every_s=240)
                self.keeper.close(self.at)
                done = []

                def stopping(path, data, mode=0o644, done=done, writes=writes, folder=folder):
                    if len(done) == writes:
                        raise Stopped
                    real(path, data, mode)
                    done.append(os.path.relpath(path, folder))

                with unittest.mock.patch.object(shop, "atomic_write", stopping):
                    if writes < 5:
                        self.assertRaises(Stopped, self.poll)
                    else:
                        self.poll()
                        self.assertEqual(
                            done,
                            [
                                "v/chronicle.json",
                                "o/chronicle.json",
                                "v/realm.json",
                                "v/realm.yesterday.json",
                                "o/realm.json",
                            ],
                        )
                self.start()
                self.poll()
                self.poll(events=[self.event("ip_banned", 4)])
                self.to(self.midnight(2), every_s=240)
                book = self.book()
                self.assertEqual(
                    [(d["day"][-2:], d["tally"]["goblins"]) for d in book["days"]],
                    [("22", 2), ("23", 3), ("24", 4)],
                    writes,
                )
                self.assertEqual(self.book(self.out), book)
                whole = whole or book["days"][:2]
                self.assertEqual(book["days"][:2], whole, writes)

    def test_a_warning_that_turns_critical_over_a_midnight(self):
        began = self.at + dt.timedelta(seconds=10)
        low = {"id": "disk_full", "level": "warning", "since": text_iso(began), "fifths": 1}
        high = {**low, "level": "critical"}
        s = self.to(self.midnight() + dt.timedelta(minutes=30), conditions=[low])
        s = self.to(self.midnight() + dt.timedelta(hours=1), conditions=[high])
        s = self.to(self.midnight() + dt.timedelta(hours=2), conditions=[low])
        s = self.to(self.midnight() + dt.timedelta(hours=7))
        kept = {"id": "disk_full", "from": text_iso(began)}
        ended = {**kept, "level": "critical", "to": text_iso(self.midnight().replace(hour=2))}
        self.assertEqual(s["report"]["faults"], [ended])
        self.to(self.midnight(2), every_s=240)
        first, then = self.book()["days"]
        self.assertEqual(first["faults"], [{**kept, "level": "warning", "to": None, "on": True}])
        self.assertEqual(then["faults"], [ended])
        self.assertEqual(chronicle.down_s(then, dt.UTC), 2 * 3600)

    def ahead(self, days: int) -> None:
        """Two bans, the clock put ahead, a ban there, and right again for an hour and more."""
        self.poll(events=[self.event("ip_banned", 2)])
        self.at += dt.timedelta(days=days)
        self.poll(events=[self.event("ip_banned", 1)])
        self.at -= dt.timedelta(days=days)
        self.poll(events=[self.event("ip_banned", 1)])

    def test_a_clock_put_far_ahead_and_right_again_loses_no_day(self):
        for days in (40, 365):
            with self.subTest(days=days), tempfile.TemporaryDirectory() as folder:
                self.var, self.out = (os.path.join(folder, d) for d in ("v", "o"))
                os.mkdir(self.var)
                os.mkdir(self.out)
                self.at = dt.datetime(2026, 12, 23, 12, tzinfo=dt.UTC)
                self.start()
                self.ahead(days)
                self.to(self.at + dt.timedelta(minutes=30))
                self.keeper.close(self.at)
                self.start()  # the hour goes on through a restart
                self.to(self.at + dt.timedelta(minutes=35))
                self.assertEqual(self.realm_on_disk()["diary"]["day"], "2026-12-23")
                self.to(self.midnight(), every_s=240)
                self.poll(events=[self.event("ip_banned", 5)])
                self.to(self.midnight(3), every_s=240)
                self.assertEqual(
                    [(d["day"], d["tally"]["goblins"]) for d in self.book()["days"]],
                    [("2026-12-23", 4), ("2026-12-24", 5), ("2026-12-25", 0)],
                )
                self.assertEqual(self.book(self.out), self.book())

    def test_days_after_one_yet_to_come_are_kept_before_it(self):
        self.at = dt.datetime(2026, 12, 23, 12, tzinfo=dt.UTC)
        self.poll()
        self.at += dt.timedelta(days=40)
        self.to(self.at + dt.timedelta(days=1), every_s=240)  # a day closed in the future
        self.at -= dt.timedelta(days=40)
        self.to(self.at + dt.timedelta(minutes=70))
        self.to(self.midnight(4), every_s=240)
        self.assertEqual(
            [d["day"] for d in self.book()["days"]],
            ["2026-12-23", "2026-12-24", "2026-12-25", "2026-12-26", "2027-02-01"],
        )

    def test_a_start_in_1970_for_ten_minutes_leaves_no_trace(self):
        self.poll(events=[self.event("ip_banned", 2)])
        self.keeper.close(self.at)
        now, self.at = self.at, dt.datetime(1970, 1, 1, tzinfo=dt.UTC)
        self.start()
        self.to(self.at + dt.timedelta(minutes=10))
        self.at = now
        self.poll(events=[self.event("ip_banned", 3)])
        self.to(self.midnight())
        book = self.book()
        self.assertEqual((book["since"], len(book["days"])), ("2026-12-23", 1))
        self.assertEqual(book["days"][0]["tally"]["goblins"], 5)

    def test_a_clock_put_back_over_midnight_closes_the_day_once_and_whole(self):
        for hours, first, then in ((1, 3, 8), (2, 11, 0)):
            with self.subTest(hours=hours), tempfile.TemporaryDirectory() as folder:
                self.var, self.out = (os.path.join(folder, d) for d in ("v", "o"))
                os.mkdir(self.var)
                os.mkdir(self.out)
                self.at = dt.datetime(2026, 12, 23, 23, 50, tzinfo=dt.UTC)
                self.start()
                self.poll(events=[self.event("ip_banned", 3)])
                self.to(self.midnight() + dt.timedelta(seconds=20))
                self.poll(events=[self.event("ip_banned", 1)])
                self.at -= dt.timedelta(hours=hours)
                self.poll(events=[self.event("ip_banned", 7)])
                self.to(self.midnight(2))
                self.assertEqual(
                    [(d["day"][-2:], d["tally"]["goblins"]) for d in self.book()["days"]],
                    [("23", first), ("24", then)],
                )

    def test_days_wait_while_the_chronicle_is_newer_or_cannot_be_written(self):
        newer = {"v": 2, "days": "another form"}
        self.write(chronicle.FILE, newer)
        with self.assertLogs("collector", "WARNING") as said:
            self.poll(events=[self.event("import", 7)])
            self.to(self.midnight(3), every_s=240)
        self.assertEqual(len(said.output), 1, said.output)
        self.assertEqual(self.book(), newer, "left as it is")
        waiting = self.realm_on_disk()["diary"]["closed"]
        self.assertEqual([d["day"][-2:] for d in waiting], ["23", "24", "25"])
        # a restart keeps them, and they go in once it can be written
        self.keeper.close(self.at)
        os.unlink(os.path.join(self.var, chronicle.FILE))
        self.start()
        self.poll()
        self.assertEqual(self.book()["days"], waiting)
        self.assertNotIn("closed", self.realm_on_disk()["diary"])
        # the same when a write fails
        real = shop.atomic_write

        def full(path, data, mode=0o644):
            if path.endswith(chronicle.FILE):
                raise OSError(28, "No space left on device")
            real(path, data, mode)

        with (
            unittest.mock.patch.object(shop, "atomic_write", full),
            self.assertLogs("collector", "WARNING") as said,
        ):
            self.to(self.midnight(4) + dt.timedelta(minutes=5))
        self.assertEqual(len(said.output), 1, said.output)
        self.to(self.at + dt.timedelta(minutes=1))
        self.assertEqual(len(self.book()["days"]), 4)

    def test_a_damaged_chronicle_is_set_aside_and_another_started(self):
        for data in (b"{", b" " * (chronicle.MAX_FILE + 1)):
            self.write(chronicle.FILE, data)
            with self.assertLogs("collector", "WARNING") as said:
                self.start()
                self.poll()
            self.assertEqual(len(said.output), 1)
            aside = f"chronicle.damaged-{self.at:%Y%m%dT%H%M%SZ}.json"
            self.assertEqual(self.names(self.var), [aside])
            with open(os.path.join(self.var, aside), "rb") as fh:
                self.assertEqual(fh.read(), data)
            os.unlink(os.path.join(self.var, aside))
        self.to(self.midnight())
        self.assertEqual(len(self.book()["days"]), 1)

    def test_a_start_makes_the_copy_what_the_state_folder_holds(self):
        book = chronicle.add(None, day(0), dt.UTC)
        self.write(chronicle.FILE, chronicle.dump(book))
        self.poll()
        self.assertEqual(self.book(self.out), book)
        os.unlink(os.path.join(self.var, chronicle.FILE))
        self.start()
        self.poll()
        self.assertEqual(self.names(self.out), [], "one that is gone is not served on")

    def test_the_report_and_the_switch_that_stops_it(self):
        self.poll(events=[self.event("ip_banned", 4)], conditions=[WAN])
        s = self.to(dt.datetime(2026, 12, 24, 6, 59, 50, tzinfo=dt.UTC), every_s=240)
        self.assertIsNone(s["report"])
        s = self.poll()
        self.assertEqual(s["report"]["tally"]["goblins"], 4)
        self.assertEqual([f["id"] for f in s["report"]["faults"]], ["wan_down"])
        self.assertIs(s["report"]["cut"], True, "first started in the night")
        # through a restart, and for --once
        self.keeper.close(self.at)
        for once in (False, True):
            self.keeper = shop.Keeper(self.var, self.out, self.server, catalogue=CAT, once=once)
            self.assertEqual(self.poll()["report"], s["report"])
        self.start()
        self.config = self.make({"realm": {"report": False}})
        self.assertIsNone(self.poll()["report"])
        s = self.to(self.midnight(2), every_s=240)
        self.assertEqual(len(self.book()["days"]), 2, "the chronicle goes on")
        self.config = self.make({"conditions": {"night": {"start": "01:00", "end": "05:30"}}})
        s = self.to(dt.datetime(2026, 12, 25, 6, tzinfo=dt.UTC), every_s=240)
        self.assertEqual(
            (s["report"]["from"], s["report"]["woke"]),
            ("2026-12-25T01:00:00Z", "2026-12-25T05:30:00Z"),
        )
        self.assertNotIn("cut", s["report"])

    def test_with_the_realm_off_nothing_is_recorded(self):
        self.poll(events=[self.event("ip_banned", 4)])
        self.config = self.make({"realm": {"enabled": False}})
        self.to(self.midnight(2), every_s=240, conditions=[WAN])
        self.assertEqual(self.names(self.var) + self.names(self.out), [])
        self.config = self.make({})
        s = self.poll()
        self.assertEqual([d["day"] for d in self.book()["days"]], ["2026-12-23"])
        self.assertEqual(self.book()["days"][0]["tally"]["goblins"], 4)
        self.assertEqual(s["today_tally"], w_page()["tally"])

    def test_a_diary_out_of_form_starts_again_and_the_purse_stands(self):
        self.seed(10, diary={"day": 4})
        with self.assertLogs("collector", "WARNING") as said:
            s = self.poll()
        self.assertIn(diary.STARTS_AGAIN, said.output[0])
        self.assertEqual((s["purse"], s["problem"]), (10, None))
        with (
            unittest.mock.patch.object(diary, "step", side_effect=KeyError("day")),
            self.assertLogs("collector", "ERROR"),
        ):
            s = self.poll()
        self.assertEqual((s["purse"], s["today_tally"]), (10, w_page()["tally"]))

    def act(self, do: str, realm=None, oid="c" * 32) -> None:
        path = os.path.join(self.server, realm_file.ADMIN_FILE)
        with open(path, "wb") as fh:
            fh.write(realm_file.admin_dump(oid, do, realm))
        os.utime(path, ns=(0, int(self.at.timestamp() * 1e9) + len(do)))

    def test_a_reset_starts_another_chronicle_and_keeps_the_old(self):
        self.to(self.midnight())
        old = self.book()
        self.poll(events=[self.event("import", 3)])
        self.act("reset")
        # stopped after the chronicle is set aside and before the realm file says so
        real, kept = shop.atomic_write, os.path.join(self.var, realm_file.FILE)

        def stopping(path, data, mode=0o644):
            if path == kept:
                raise Stopped
            real(path, data, mode)

        with unittest.mock.patch.object(shop, "atomic_write", stopping):
            self.assertRaises(Stopped, self.poll)
        self.start()
        s = self.poll()
        self.assertEqual(s["admin"], {"id": "c" * 32, "ok": True})
        self.assertEqual(s["today_tally"]["crates"], 0)
        self.assertEqual(self.names(self.var), [chronicle.PREVIOUS])
        self.assertEqual(self.book(name=chronicle.PREVIOUS), old)
        self.assertEqual(self.names(self.out), [])
        self.to(self.midnight(2))
        self.assertEqual([d["day"] for d in self.book()["days"]], ["2026-12-24"])

    def test_a_restore_leaves_the_chronicle_and_the_day_as_they_are(self):
        self.poll(events=[self.event("ip_banned", 5)])
        self.keeper.close(self.at)
        taken = self.realm_on_disk()
        self.to(self.midnight(2), every_s=240)
        book = self.book()
        self.poll(events=[self.event("ip_banned", 6)])
        self.act("restore", taken)
        s = self.poll()
        self.assertEqual((s["admin"]["ok"], s["today_tally"]["goblins"]), (True, 6))
        self.assertEqual(self.book(), book)
        self.to(self.midnight(3), every_s=240)
        self.assertEqual([d["tally"]["goblins"] for d in self.book()["days"]], [5, 0, 6])

    def test_nothing_private_is_in_either_file_or_the_section(self):
        self.config = self.make({"sources": {"json": [check("heron", "wan_down")]}})
        said = {"headline": "PINTAIL DOWN", "detail": "osprey and 203.0.113.7"}
        conditions = [
            {"id": "check:heron", "as": "wan_down", "level": "critical", **said},
            {"id": "container_unhealthy", "level": "warning", **said},
            {"id": "device_down", "level": "warning", "devices": [0], **said},
        ]
        ban = {**self.event("ip_banned"), "text": "203.0.113.7"}
        self.poll(conditions=conditions, events=[ban, self.event("import")])
        section = self.to(dt.datetime(2026, 12, 24, 8, tzinfo=dt.UTC), conditions=conditions)
        self.assertEqual(
            [f["id"] for f in section["report"]["faults"]],
            ["check", "container_unhealthy", "device_down"],
        )
        self.assertEqual(len(self.book()["days"][0]["faults"]), 3)
        for told in (section, self.realm_on_disk(), self.book(), self.book(self.out)):
            told = json.dumps(told).lower()
            for private in ("heron", "pintail", "osprey", "203.0.113.7", "headline", "detail"):
                self.assertNotIn(private, told)
        # two checks in memory are still two faults fixed
        self.assertIn("check:heron", self.keeper.realm["track"]["faults"])


def book_crowns(book: dict) -> int:
    return book["days"][-1]["tally"]["crowns"]


if __name__ == "__main__":
    unittest.main()
