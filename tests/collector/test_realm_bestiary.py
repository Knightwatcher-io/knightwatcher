"""The bestiary (collector/realm/bestiary.py): which condition is which creature, the ten minutes
apart, the adverts blocked, the streaks of days, and each of the thirteen milestones one short of
its figure and at it. Time is what step() is given; nothing sleeps. Every figure is invented."""

import copy
import datetime as dt
import unittest
import zoneinfo

from collector import text
from collector.realm import bestiary
from collector.realm.bestiary import Look

T0 = dt.datetime(2026, 12, 20, 18, 0, 0, tzinfo=dt.UTC)
RAT = {"id": "disk_full", "level": "warning"}
GHOST = {"id": "container_unhealthy", "level": "warning"}
TROLL = {"id": "attack", "level": "critical"}
CROW = {"id": "wan_down", "level": "critical"}
OVERDUE = {"id": "backup_overdue", "level": "warning"}
REACH = dict.fromkeys(bestiary.FIGURES, True)
LAST_OK = "2026-12-20T03:12:00Z"


def event(kind: str, count: int = 1) -> dict:
    return {"type": kind, "count": count}


class Walk:
    """A section taken from poll to poll, at ten-second intervals unless it is told."""

    def __init__(self, start=T0, tz="UTC", book=None, interval_s=10):
        self.at, self.tz, self.interval_s = start, zoneinfo.ZoneInfo(tz), interval_s
        self.book, self.met, self.earned = book, [], []
        self.always = {"able": True, "last_ok": LAST_OK}

    def poll(self, after_s=10, *conditions, **more) -> dict:
        self.at += dt.timedelta(seconds=after_s)
        day = self.at.astimezone(self.tz).strftime("%Y-%m-%d")
        look = Look(
            at=self.at,
            day=day,
            interval_s=self.interval_s,
            conditions=conditions,
            **{**self.always, **more},
        )
        before = copy.deepcopy(self.book)
        was = self.book
        self.book, met, earned = bestiary.step(self.book, look)
        assert was == before, "the section given is not changed"
        self.met += met
        self.earned += earned
        assert bestiary.mend(self.book) == (self.book, []), "what it writes, it reads"
        return self.book

    def to(self, when: dt.datetime, *conditions, every_s=300, **more) -> dict:
        """Polls every five minutes, the longest a day on watch bears, up to when."""
        while self.at < when:
            step = min(every_s, (when - self.at).total_seconds())
            self.poll(step, *conditions, **more)
        return self.book

    def count(self, creature: str) -> int:
        return self.book["met"].get(creature, {}).get("count", 0)

    def streaks(self) -> tuple[int, int, int]:
        s = self.book["streaks"]
        return s["watch"], s["calm"], s["backup"]


def utc(day: int, hour=0, minute=0, second=0) -> dt.datetime:
    return dt.datetime(2026, 12, day, hour, minute, second, tzinfo=dt.UTC)


def seasoned(**streaks) -> Walk:
    """A walk at the start of 22 December with a whole day behind it, its streaks as given."""
    w = Walk(utc(20, 18))
    w.poll(0)
    w.to(utc(22))
    w.book = {**w.book, "streaks": {**w.book["streaks"], **streaks}}
    w.earned = []
    return w


class SightingsTest(unittest.TestCase):
    def test_each_condition_is_its_creature_itself_or_borrowed_by_a_check(self):
        for creature, c in (("rat", RAT), ("ghost", GHOST), ("troll", TROLL), ("crow", CROW)):
            for shown in (c, {"id": "check:raid", "as": c["id"], "level": c["level"]}):
                w = Walk()
                w.poll(0)
                w.poll(10, shown)
                self.assertEqual(w.met, [creature], shown)
                self.assertEqual(
                    w.book["met"][creature],
                    {"first": text.iso(w.at), "count": 1, "up": True, "gone_s": 0},
                )
            w = Walk()
            w.poll(0, c, {"id": "check:raid", "as": c["id"], "level": c["level"]})
            self.assertEqual(w.count(creature), 1, "a check and what it borrows are one spell")

    def test_four_at_once_are_four_creatures_and_the_rest_are_none(self):
        w = Walk()
        others = [{"id": i, "level": "work"} for i in ("device_down", "cpu_hot", "updating")]
        w.poll(0, TROLL, CROW, GHOST, RAT, *others)
        self.assertEqual(w.met, ["rat", "ghost", "troll", "crow"])
        self.assertEqual(w.earned, ["rats.1", "ghost.1", "troll.1", "crow.1"])

    def test_back_within_ten_minutes_is_the_same_spell_and_after_them_a_new_one(self):
        for away_s, count in ((590, 1), (600, 2)):
            w = Walk()
            w.poll(0, GHOST)
            w.poll(10)
            w.to(w.at + dt.timedelta(seconds=away_s - 10), every_s=10)
            self.assertEqual(w.book["met"]["ghost"]["gone_s"], away_s - 10)
            w.poll(10, GHOST)
            self.assertEqual(w.count("ghost"), count, away_s)
            self.assertEqual(w.book["met"]["ghost"]["first"], text.iso(T0))
        self.assertEqual(w.met, ["ghost"], "met for the first time once")

    def test_the_time_away_is_the_time_watched(self):
        # a restart judges the spell afresh after three minutes, a stop of a day, a clock put back
        # an hour and one put forward a day: none is a clearing
        for gap_s in (30, 86400, -3600):
            w = Walk()
            w.poll(0, GHOST)
            w.poll(gap_s)
            for _ in range(18):
                w.poll(10)
            w.poll(10, GHOST)
            self.assertEqual(w.count("ghost"), 1, gap_s)
        # stopped in the middle of the time away: at most three intervals of it count
        w = Walk()
        w.poll(0, GHOST)
        w.poll(10)
        w.poll(86400)
        self.assertEqual(w.book["met"]["ghost"]["gone_s"], 30)
        w.poll(-3600)
        self.assertEqual(w.book["met"]["ghost"]["gone_s"], 30)

    def test_a_spell_up_at_the_first_poll_is_met_then(self):
        w = Walk()
        w.poll(0, RAT, streams=2)
        self.assertEqual((w.met, w.earned), (["rat"], ["stream.1", "rats.1"]))
        self.assertEqual(w.book["since"], text.iso(T0))

    def test_each_ban_is_a_goblin_and_each_crate_and_backup_is_counted(self):
        w = Walk()
        w.poll(0, events=[event("ip_banned", 3), event("ad_blocked", 8)])
        w.poll(10, events=[event("ip_banned"), event("import", 20), event("import", 2)])
        w.poll(10, events=[event("backup_done"), {"type": "ip_banned"}])
        self.assertEqual(w.count("goblin"), 5)
        self.assertEqual(w.book["counts"], {"crates": 22, "backups": 1})
        self.assertNotIn("up", w.book["met"]["goblin"])


class FlyTest(unittest.TestCase):
    def test_the_rise_and_the_days_turn(self):
        w = Walk(utc(20, 23, 59, 30))
        w.poll(0, blocked=4800)  # first sight: noted, not counted
        self.assertEqual((w.count("fly"), w.book["flies"]), (0, 4800))
        w.poll(10, blocked=4812)
        self.assertEqual((w.met, w.count("fly")), (["fly"], 12))
        w.poll(10, blocked=4812)
        # past midnight, with yesterday's figure still up from a read not due again yet
        w.poll(20, blocked=4815)
        self.assertEqual(w.count("fly"), 15)
        w.poll(10, blocked=5)  # started again, and five blocked since
        w.poll(10, blocked=7)
        self.assertEqual((w.count("fly"), w.book["flies"]), (22, 7))

    def test_a_source_that_fails_keeps_the_marker_and_a_gap_takes_it_afresh(self):
        w = Walk()
        w.poll(0, blocked=100)
        for _ in range(60):
            w.poll(10, blocked=None)
        self.assertEqual(w.book["flies"], 100)
        w.poll(10, blocked=130)
        self.assertEqual(w.count("fly"), 30)
        w.poll(301, blocked=900)
        self.assertEqual((w.count("fly"), w.book["flies"]), (30, 900))
        # a gap with nothing known at its end: the next figure is the first
        w.poll(301, blocked=None)
        self.assertIsNone(w.book["flies"])
        w.poll(10, blocked=2000)
        w.poll(10, blocked=2001)
        self.assertEqual(w.count("fly"), 31)


class StreaksTest(unittest.TestCase):
    def test_a_day_counts_once_watched_whole_and_never_the_first(self):
        w = Walk(utc(20, 18))
        w.poll(0)
        w.to(utc(21))
        self.assertEqual(w.streaks(), (0, 0, 0))
        w.to(utc(21, 23, 59, 50))
        self.assertEqual(w.streaks(), (0, 0, 0))
        w.poll(10)
        self.assertEqual(w.streaks(), (1, 1, 1))
        w.to(utc(24))
        self.assertEqual(w.streaks(), (3, 3, 3))

    def test_a_gap_ends_the_watch_and_the_other_two_wait(self):
        for gap_s, watch, after in ((300, 5, (6, 6, 6)), (301, 0, (0, 5, 5))):
            w = seasoned(watch=5, calm=5, backup=5)
            w.to(utc(22, 12))
            w.poll(gap_s)
            self.assertEqual(w.streaks(), (watch, 5, 5), "at once")
            w.to(utc(23))
            self.assertEqual(w.streaks(), after)
            w.to(utc(24))
            self.assertEqual(w.streaks(), tuple(n + 1 for n in after), "the next day counts")
        # three intervals are the limit where they are longer
        w = seasoned(watch=5)
        w.interval_s = 200
        w.poll(600)
        self.assertEqual(w.streaks()[0], 5)
        w.poll(601)
        self.assertEqual(w.streaks()[0], 0)

    def test_a_gap_over_midnight_counts_neither_day(self):
        w = seasoned(watch=5, calm=5, backup=5)
        w.to(utc(22, 23, 58))
        w.poll(301)
        self.assertEqual(w.streaks(), (0, 5, 5))
        self.assertFalse(w.book["day"]["whole"])
        w.to(utc(24))
        self.assertEqual(w.streaks(), (0, 5, 5))

    def test_a_day_with_a_fault_in_it_never_counts_and_the_day_after_is_the_first(self):
        # at noon, at the last poll of the day, and up across midnight
        for place, fault in ((1, CROW), (2, OVERDUE)):
            other = 3 - place
            for start, end, clear_days in (
                (utc(22, 12), utc(22, 12, 30), (23, 24)),
                (utc(22, 23, 59, 50), utc(22, 23, 59, 50), (23, 24)),
                (utc(22, 23, 50), utc(23, 0, 10), (24, 25)),
            ):
                w = seasoned(calm=9, backup=9)
                w.to(start - dt.timedelta(seconds=10))
                w.poll(10, fault)
                self.assertEqual(w.streaks()[place], 0, "at once")
                w.to(end, fault)
                judged, counts = clear_days
                w.to(utc(judged))
                self.assertEqual(w.streaks()[place], 0, f"{fault['id']} {start}: its own midnight")
                w.to(utc(counts))
                self.assertEqual(w.streaks()[place], 1, f"{fault['id']} {start}: the day after")
                self.assertEqual(w.streaks()[other], 9 + counts - 22, "the other goes on")
                self.assertEqual(w.streaks()[0], 1 + counts - 22, "and so does the watch")

    def test_a_fault_borrowed_by_a_check_counts_as_the_fault(self):
        w = seasoned(calm=9, backup=9)
        w.poll(10, {"id": "check:line", "as": "wan_down", "level": "critical"})
        w.poll(10, {"id": "check:tapes", "as": "backup_overdue", "level": "warning"})
        self.assertEqual(w.streaks(), (1, 0, 0))

    def test_a_warning_alone_leaves_the_calm(self):
        w = seasoned(calm=9)
        w.to(utc(23), RAT, GHOST)
        self.assertEqual(w.streaks()[1], 10)

    def test_the_fault_that_greets_a_day_does_not_take_the_day_before_it(self):
        w = seasoned(calm=29, backup=364)
        w.to(utc(22, 23, 59, 50))
        w.poll(10, CROW, OVERDUE)
        self.assertEqual(w.streaks(), (2, 0, 0))
        self.assertEqual(w.earned, ["crow.1", "backups.year", "calm.month"])

    def test_a_day_nothing_could_judge_moves_neither(self):
        # no source that could turn critical; no backup source, or one that never reported a backup
        w = seasoned(calm=9, backup=9)
        w.always = {"able": False, "last_ok": None}
        w.poll(10)
        w.book["day"].update(able=False, backup=False)
        w.to(utc(25))
        self.assertEqual(w.streaks(), (4, 9, 9))
        # one poll that could say is enough for its day
        w.poll(10, able=True, last_ok=LAST_OK)
        w.to(utc(26))
        self.assertEqual(w.streaks(), (5, 10, 10))

    def test_the_clock_put_back_over_midnight_judges_no_day_twice(self):
        w = seasoned()
        w.to(utc(23, 0, 5))
        self.assertEqual(w.streaks(), (2, 2, 2))
        w.poll(-1800)
        self.assertEqual(w.book["day"]["day"], "2026-12-23")
        w.to(utc(23, 0, 5))
        self.assertEqual(w.streaks(), (2, 2, 2))
        w.to(utc(24))
        self.assertEqual(w.streaks(), (3, 3, 3))

    def test_an_earlier_date_is_taken_once_an_hour_of_polls_has_given_it(self):
        # a clock far ahead for one poll, a gap; and one put back two days, which is none
        ahead = (dt.datetime(2030, 1, 1, tzinfo=dt.UTC) - utc(22)).total_seconds()
        for wrong_s, back_s, kept in ((ahead, -ahead, (0, 5, 5)), (10, -2 * 86400, (5, 5, 5))):
            w = seasoned(watch=5, calm=5, backup=5)
            w.poll(wrong_s)
            before = w.book["day"]["day"]
            w.poll(back_s)
            back = w.at
            w.to(back + dt.timedelta(seconds=3590))
            self.assertEqual((w.book["day"]["day"], w.book["behind_s"]), (before, 3590))
            w.poll(10)
            self.assertNotIn("behind_s", w.book)
            self.assertEqual(w.streaks(), kept)
            self.assertEqual(
                w.book["day"],
                {
                    "day": w.at.strftime("%Y-%m-%d"),
                    "whole": False,
                    "able": True,
                    "calm": True,
                    "backup": True,
                    "overdue": False,
                },
            )
            midnight = w.at.replace(hour=0, minute=0, second=0) + dt.timedelta(days=1)
            w.to(midnight)
            self.assertEqual(w.streaks(), kept, "the date taken was not watched whole")
            w.to(midnight + dt.timedelta(days=1))
            self.assertEqual(w.streaks(), tuple(n + 1 for n in kept), "the day after it was")

    def test_a_gap_starts_the_hour_again_and_the_day_kept_ends_it(self):
        for after_s, counted in ((300, 3300), (301, None), (2 * 86400, None)):
            w = seasoned()
            w.poll(-86400)
            w.to(w.at + dt.timedelta(seconds=3000))
            w.poll(after_s)
            self.assertEqual(w.book.get("behind_s"), counted, after_s)
            self.assertGreater(w.book["day"]["day"], "2026-12-21")

    def test_the_nights_the_clocks_change_are_one_day_each(self):
        for start, days, hours in (
            (dt.datetime(2026, 3, 27, 12, tzinfo=dt.UTC), ("2026-03-29", "2026-03-30"), 23),
            (dt.datetime(2026, 10, 23, 12, tzinfo=dt.UTC), ("2026-10-25", "2026-10-26"), 25),
        ):
            w = Walk(start, tz="Europe/London")
            w.poll(0)
            began = {}
            while w.at < start + dt.timedelta(days=4):
                w.poll(300)
                began.setdefault(w.book["day"]["day"], (w.at, w.streaks()))
            first, second = (began[d] for d in days)
            self.assertEqual((second[0] - first[0]).total_seconds(), hours * 3600)
            self.assertEqual((first[1], second[1]), ((1, 1, 1), (2, 2, 2)))


class MilestonesTest(unittest.TestCase):
    """Each milestone one short of its figure, where it is ahead, and at it, where it is earned."""

    def started(self, **over) -> Walk:
        w = seasoned()
        w.book = {**w.book, **over}
        return w

    def check(self, mid: str, short: Walk, full: Walk) -> None:
        of = bestiary.FIGURES[mid]
        self.assertNotIn(mid, short.earned)
        ahead = {a["id"]: a for a in bestiary.ahead(short.book, REACH)}
        self.assertEqual(ahead[mid], {"id": mid, "have": of - 1, "of": of, "reach": True})
        self.assertEqual(full.earned.count(mid), 1)
        self.assertIn({"id": mid, "at": text.iso(full.at)}, full.book["trophies"])
        self.assertNotIn(mid, [a["id"] for a in bestiary.ahead(full.book, REACH)])
        had = list(full.book["trophies"])
        full.poll(10)
        self.assertEqual(full.book["trophies"], had, "earned once and never taken away")

    def test_the_six_firsts(self):
        for mid, seen in (
            ("goblin.1", {"events": [event("ip_banned")]}),
            ("stream.1", {"streams": 1}),
            ("rats.1", RAT),
            ("ghost.1", GHOST),
            ("troll.1", TROLL),
            ("crow.1", CROW),
        ):
            with self.subTest(mid):
                short, full = self.started(), self.started()
                short.poll(10, streams=0)
                if "id" in seen:
                    full.poll(10, seen)
                else:
                    full.poll(10, **seen)
                self.check(mid, short, full)

    def test_the_four_counts(self):
        goblin = {"first": text.iso(T0), "count": 98}
        fly = {"first": text.iso(T0), "count": 999_998}
        counts = {"crates": 998, "backups": 498}
        for mid, over, one, two in (
            (
                "goblin.100",
                {"met": {"goblin": goblin}},
                {"events": [event("ip_banned")]},
                {"events": [event("ip_banned", 2)]},
            ),
            ("flies.1m", {"met": {"fly": fly}, "flies": 10}, {"blocked": 11}, {"blocked": 12}),
            (
                "crates.1000",
                {"counts": counts},
                {"events": [event("import")]},
                {"events": [event("import", 2)]},
            ),
            (
                "backups.500",
                {"counts": counts},
                {"events": [event("backup_done")]},
                {"events": [event("backup_done", 2)]},
            ),
        ):
            with self.subTest(mid):
                short, full = self.started(**over), self.started(**over)
                short.poll(10, **one)
                full.poll(10, **two)
                self.check(mid, short, full)

    def test_the_three_streaks(self):
        for mid, name in (
            ("backups.year", "backup"),
            ("watch.100", "watch"),
            ("calm.month", "calm"),
        ):
            with self.subTest(mid):
                of = bestiary.FIGURES[mid]
                short, full = seasoned(**{name: of - 2}), seasoned(**{name: of - 1})
                short.to(utc(23))
                full.to(utc(22, 23, 59, 50))
                self.assertEqual(full.earned, [], "not before the day is over")
                full.poll(10)
                self.check(mid, short, full)

    def test_several_at_one_poll_come_in_the_tables_order(self):
        w = seasoned(watch=99, calm=29, backup=364)
        goblin = {"first": text.iso(T0), "count": 99}
        w.book = {
            **w.book,
            "met": {"goblin": goblin, "fly": {"first": text.iso(T0), "count": 999_999}},
            "flies": 0,
            "counts": {"crates": 999, "backups": 499},
        }
        w.to(utc(22, 23, 59, 50), streams=0)
        events = [event("import"), event("backup_done"), event("ip_banned")]
        w.poll(10, TROLL, CROW, GHOST, RAT, streams=1, blocked=1, events=events)
        self.assertEqual(w.earned, list(bestiary.FIGURES))
        self.assertEqual([t["id"] for t in w.book["trophies"]], list(bestiary.FIGURES))
        self.assertEqual(bestiary.ahead(w.book, REACH), [])

    def test_ahead_and_the_trophies_are_always_thirteen(self):
        w = Walk()
        w.poll(0, GHOST)
        reach = {**REACH, "flies.1m": False}
        ahead = bestiary.ahead(w.book, reach)
        self.assertEqual(len(ahead) + len(w.book["trophies"]), 13)
        self.assertEqual([a["id"] for a in ahead if not a["reach"]], ["flies.1m"])


class MendTest(unittest.TestCase):
    def test_a_count_past_the_contracts_limit_stops_there(self):
        w = seasoned()
        w.book = {**w.book, "counts": {"crates": bestiary.MOST - 1, "backups": 0}}
        w.poll(10, events=[event("import", 9)])
        self.assertEqual(w.book["counts"]["crates"], bestiary.MOST)


if __name__ == "__main__":
    unittest.main()
