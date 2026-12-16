"""The diary (collector/realm/diary.py): the day's page and its turn, the faults across midnight,
a restart, a stop and ten minutes away, the night and its report through both changes of the
clocks, and what is kept of a fault. Time is what step() is given. Every figure is invented."""

import copy
import datetime as dt
import json
import unittest
import zoneinfo

from collector import contract, text
from collector.realm import diary
from collector.realm.diary import Look

LONDON = "Europe/London"
WAN = {"id": "wan_down", "level": "critical"}
DISK = {"id": "disk_full", "level": "warning"}
RISEN = {**DISK, "level": "critical"}


def utc(day: int, hour=0, minute=0, second=0, month=3) -> dt.datetime:
    return dt.datetime(2026, month, day, hour, minute, second, tzinfo=dt.UTC)


class Walk:
    """A diary taken from poll to poll, at ten-second intervals unless it is told."""

    def __init__(self, start, tz="UTC", night=("23:00", "07:00")):
        self.at, self.tz, self.night = start, zoneinfo.ZoneInfo(tz), night
        self.diary, self.closed = None, []
        self.poll(0)

    def poll(self, after_s=10, *conditions, started=False, **counts) -> dict:
        self.at += dt.timedelta(seconds=after_s)
        look = Look(
            at=self.at,
            day=self.at.astimezone(self.tz).strftime("%Y-%m-%d"),
            interval_s=10,
            tz=self.tz,
            night=self.night,
            conditions=conditions,
            tally=counts,
            started=started,
        )
        was, before = self.diary, copy.deepcopy(self.diary)
        self.diary = diary.step(self.diary, look)
        assert was == before, "the section given is not changed"
        assert diary.mend(self.diary) == (self.diary, []), "what it writes, it reads"
        # the chronicle takes the closed days
        self.closed += self.diary.pop("closed", [])
        return self.diary

    def to(self, when, *conditions, every_s=300, **counts) -> dict:
        """Polls every five minutes, the longest that is no gap, up to when."""
        while self.at < when:
            self.poll(min(every_s, (when - self.at).total_seconds()), *conditions, **counts)
        return self.diary

    def report(self):
        return diary.report(self.diary, self.at)


def fault(entry, began, ended=None, **more) -> dict:
    out = {"id": entry["id"], "level": entry["level"], "from": text.iso(began)}
    out["to"] = None if ended is None else text.iso(ended)
    return {**out, **({"on": True} if ended is None else {}), **more}


class DayTest(unittest.TestCase):
    def test_the_turn_closes_the_day_and_its_first_poll_is_the_new_days(self):
        w = Walk(utc(13, 23, 59, 40))
        w.poll(10, goblins=3, crowns=7, flies=20)
        w.poll(10, crates=2, backups=1, streams=1)
        self.assertEqual(w.closed, [{"day": "2026-03-13", **w_page(goblins=3, crowns=7, flies=20)}])
        self.assertEqual(w.diary["day"], "2026-03-14")
        self.assertEqual(diary.tally(w.diary), w_page(crates=2, backups=1, streams=1)["tally"])
        self.assertEqual(diary.tally(None), w_page()["tally"])

    def test_a_long_stop_closes_the_one_day_there_was_and_a_day_with_no_poll_leaves_nothing(self):
        w = Walk(utc(10, 12))
        w.poll(10, goblins=1)
        w.poll(3 * 86400, goblins=1)
        self.assertEqual([d["day"] for d in w.closed], ["2026-03-10"])
        self.assertEqual((w.diary["day"], w.diary["tally"]["goblins"]), ("2026-03-13", 1))

    def test_a_clock_put_back_keeps_the_day_it_had_and_closes_it_once(self):
        w = Walk(utc(13, 23, 59, 50))
        w.poll(10, goblins=1)
        w.poll(-3600, goblins=1)
        self.assertEqual((w.diary["day"], w.diary["tally"]["goblins"]), ("2026-03-14", 2))
        w.to(utc(15))
        self.assertEqual([d["day"] for d in w.closed], ["2026-03-13", "2026-03-14"])

    def test_the_days_the_clocks_change_are_one_day_each(self):
        for start, end, days in (
            (utc(28, 12), utc(30, 12), ["2026-03-28", "2026-03-29"]),
            (utc(24, 12, month=10), utc(26, 12, month=10), ["2026-10-24", "2026-10-25"]),
        ):
            w = Walk(start, LONDON)
            w.to(end)
            self.assertEqual([d["day"] for d in w.closed], days)

    def test_a_clock_ahead_and_put_right_goes_back_to_the_day_after_an_hour(self):
        for days in (1, 40, 365):
            w = Walk(utc(13, 12))
            w.poll(10, DISK, goblins=3)
            began = w.at
            w.poll(days * 86400, DISK, WAN, goblins=1)  # ahead, and the line falls there
            ahead = w.diary["day"]
            w.poll(10 - days * 86400, DISK, WAN, goblins=1)
            w.to(w.at + dt.timedelta(seconds=3590), DISK, WAN, every_s=10)
            self.assertEqual(w.diary["day"], ahead, days)
            w.poll(10, DISK, WAN, goblins=1)
            # the part of the day closed at the jump is in it, and no time is yet to come
            self.assertEqual((w.diary["day"], w.diary["tally"]["goblins"]), ("2026-03-13", 6))
            self.assertEqual(w.diary["faults"], [fault(DISK, began), fault(WAN, w.at)])
            self.assertIsNone(w.diary["night"])
            fell = w.at
            w.poll(10)
            self.assertEqual(
                w.diary["faults"], [fault(DISK, began, fell), fault(WAN, fell, fell)], days
            )
            w.to(utc(15))
            self.assertEqual(
                [(d["day"], d["tally"]["goblins"]) for d in w.closed],
                [("2026-03-13", 3), ("2026-03-13", 6), ("2026-03-14", 0)],
            )

    def test_an_earlier_date_counts_only_while_it_is_watched_on_end(self):
        def behind(*stretches) -> str:
            w = Walk(utc(13, 12))
            for start, minutes in stretches:
                w.poll((start - w.at).total_seconds())
                w.to(w.at + dt.timedelta(minutes=minutes), every_s=10)
            return w.diary["day"]

        lost = utc(1, month=1).replace(year=1970)
        self.assertEqual(behind((lost, 10), (utc(13, 13), 5)), "2026-03-13")
        self.assertEqual(behind((lost, 59)), "2026-03-13")
        self.assertEqual(behind((lost, 60)), "1970-01-01")
        self.assertEqual(behind((lost, 50), (utc(13, 13), 1), (lost, 50)), "2026-03-13")
        # a stop of a month is no month watched
        self.assertEqual(behind((lost, 50), (lost + dt.timedelta(days=30), 50)), "2026-03-13")
        # an hour back over midnight is the same hour again
        self.assertEqual(behind((utc(14, 0, 0, 10), 0), (utc(13, 23, 0, 20), 59)), "2026-03-14")

    def test_the_night_goes_with_the_future_it_was_in_and_one_begun_stays(self):
        w = Walk(utc(13, 22))
        w.to(utc(14, 0, 0, 10), flies=1)
        w.poll(40 * 86400, flies=1)
        w.poll(-40 * 86400)
        w.to(utc(14, 1, 10), every_s=10, flies=1)
        self.assertIsNone(w.report())
        self.assertEqual(w.diary["night"]["from"], "2026-03-13T23:00:00Z")
        # put right by day, with no night of its own to take the place of the other
        w = Walk(utc(13, 12))
        w.poll(40.5 * 86400, flies=1)
        self.assertEqual(w.diary["night"]["from"], "2026-04-22T23:00:00Z")
        w.poll(-40.5 * 86400)
        w.to(utc(13, 13, 5))
        self.assertIsNone(w.diary["night"])
        w = Walk(utc(14, 1))
        w.to(utc(14, 2, 30), flies=1)
        w.poll(-2.2 * 3600)  # to 00:18, the same day: nothing to put right
        self.assertEqual((w.diary["day"], w.diary["tally"]["flies"]), ("2026-03-14", 18))
        self.assertEqual(w.diary["night"]["tally"]["flies"], 18)

    def test_closed_days_wait_in_order_and_the_day_put_right_leaves_them(self):
        w = Walk(utc(13, 12))
        w.diary["closed"] = [{"day": d, **w_page()} for d in ("2026-03-10", "2026-03-12")]
        w.poll(86400)
        kept = w.closed
        self.assertEqual([d["day"] for d in kept], ["2026-03-10", "2026-03-12", "2026-03-13"])
        w.diary.update(closed=kept, behind_s=3590)
        w.closed = []
        w.poll(-2 * 86400)  # the first poll in the past is not one it has watched
        self.assertEqual(w.diary["day"], "2026-03-14")
        w.diary["closed"], w.closed = w.closed, []
        w.poll(10)
        self.assertEqual(w.diary["day"], "2026-03-12")
        self.assertEqual([d["day"] for d in w.closed], ["2026-03-10", "2026-03-13"])
        w.diary["closed"], w.closed = w.closed[1:], []
        w.diary["day"] = "2026-03-11"
        w.poll(86400)
        self.assertEqual([d["day"] for d in w.closed], ["2026-03-11", "2026-03-13"])

    def test_no_count_falls(self):
        w = Walk(utc(14, 1))
        w.poll(10, crowns=5, flies=2)
        w.poll(10, crowns=-9, flies=-1, crates=-1)
        for on in (w.diary, w.diary["night"]):
            self.assertEqual(on["tally"], w_page(crowns=5, flies=2)["tally"])

    def test_closed_days_wait_at_most_a_month_of_them(self):
        w = Walk(utc(1, 12))
        kept = {}
        for _ in range(34):
            w.diary.update(kept)
            before = len(w.closed)
            w.poll(86400)
            kept = {"closed": w.closed[before:]}
        self.assertEqual(len(kept["closed"]), diary.CLOSED_MAX)
        self.assertEqual(kept["closed"][-1]["day"], "2026-04-03")


def w_page(**counts) -> dict:
    return {"tally": {**dict.fromkeys(diary.COUNTS, 0), **counts}, "faults": [], "more": 0}


class FaultTest(unittest.TestCase):
    def test_a_fault_runs_from_its_since_to_the_last_poll_that_saw_it(self):
        w = Walk(utc(14, 12))
        since = {**WAN, "since": text.iso(utc(14, 11, 58))}
        w.poll(10, since)
        self.assertEqual(w.diary["faults"], [fault(WAN, utc(14, 11, 58))])
        # a later since, as after one of two machines cools, does not move its start
        w.poll(10, {**WAN, "since": text.iso(w.at)}, {"id": "updating", "level": "work"})
        w.poll(10)
        self.assertEqual(w.diary["faults"], [fault(WAN, utc(14, 11, 58), utc(14, 12, 0, 20))])

    def test_a_fault_across_midnight_is_in_both_days_with_its_true_start(self):
        w = Walk(utc(13, 23, 50))
        w.poll(10, WAN)
        began = w.at
        w.to(utc(14, 0, 30), WAN)
        ended = w.at
        w.poll(10)
        self.assertEqual(w.closed[0]["faults"], [fault(WAN, began)])
        self.assertEqual(w.diary["faults"], [fault(WAN, began, ended)])
        w.to(utc(15))
        self.assertEqual(w.closed[1]["faults"], [fault(WAN, began, ended)])
        self.assertEqual(w.diary["faults"], [])

    def test_a_fault_last_seen_before_midnight_is_not_in_the_day_after(self):
        w = Walk(utc(13, 23, 50))
        w.to(utc(13, 23, 59, 55), WAN)
        w.poll(10)
        self.assertEqual(w.closed[0]["faults"][0]["to"], text.iso(utc(13, 23, 59, 55)))
        self.assertEqual(w.diary["faults"], [])

    def test_back_within_ten_minutes_is_the_same_one_and_after_them_another(self):
        for away_s, faults in ((590, 1), (600, 2)):
            w = Walk(utc(14, 12))
            w.poll(10, DISK)
            began = w.at
            w.poll(10)
            w.to(w.at + dt.timedelta(seconds=away_s - 10), every_s=10)
            w.poll(10, DISK)
            self.assertEqual(len(w.diary["faults"]), faults, away_s)
            self.assertEqual(
                w.diary["faults"][-1]["from"], text.iso(began if faults == 1 else w.at)
            )
            self.assertNotIn("to", {k for k, v in w.diary["faults"][-1].items() if v})

    def test_a_stop_within_the_ten_minutes_counts_as_three_polls_of_them(self):
        w = Walk(utc(14, 12))
        w.poll(10, DISK)
        began = w.at
        w.poll(10)
        w.poll(3600, DISK, started=True)
        self.assertEqual(w.diary["faults"], [fault(DISK, began)])

    def test_back_after_midnight_goes_on_in_the_new_day(self):
        w = Walk(utc(13, 23, 50))
        w.poll(10, WAN)
        began = w.at
        w.to(utc(13, 23, 58), WAN)
        w.to(utc(14, 0, 2), every_s=10)
        self.assertEqual(w.closed[0]["faults"], [fault(WAN, began, utc(13, 23, 58))])
        self.assertEqual(w.diary["faults"], [])
        w.poll(10, WAN)
        self.assertEqual(w.diary["faults"], [fault(WAN, began)])

    def test_a_restart_keeps_the_start_and_a_fault_gone_by_then_is_cut(self):
        w = Walk(utc(14, 12))
        w.poll(10, DISK)
        began = w.at
        w.poll(20, {**DISK, "since": text.iso(utc(14, 12, 0, 30))}, started=True)
        self.assertEqual(w.diary["faults"], [fault(DISK, began)])
        last = w.at
        w.poll(20, started=True)
        self.assertEqual(w.diary["faults"], [fault(DISK, began, last, cut=True)])
        # its source had only not been read yet
        w.to(w.at + dt.timedelta(minutes=3), every_s=10)
        w.poll(10, DISK)
        self.assertEqual(w.diary["faults"], [fault(DISK, began)])

    def test_a_fault_that_ended_during_a_stop_over_midnight_is_cut_in_its_own_day(self):
        w = Walk(utc(13, 20))
        w.poll(10, WAN)
        began = w.at
        w.poll(2 * 86400)
        self.assertEqual(w.closed[0]["faults"], [fault(WAN, began, began, cut=True)])
        self.assertEqual(w.diary["faults"], [])

    def test_the_checks_of_a_level_are_one_fault_and_nothing_names_one(self):
        def check(name, level):
            return {
                "id": f"check:{name}",
                "as": "disk_full",
                "level": level,
                "headline": f"{name} HEADLINE",
                "detail": f"{name} at 203.0.113.7",
            }

        w = Walk(utc(14, 23, 30))
        w.poll(10, check("raid", "warning"), check("tape", "warning"), check("door", "critical"))
        began = w.at
        w.poll(10, check("tape", "warning"), check("door", "critical"))
        w.poll(10, check("door", "critical"))
        warning, critical = ({"id": "check", "level": at} for at in ("warning", "critical"))
        self.assertEqual(
            w.diary["faults"],
            [fault(warning, began, began + dt.timedelta(seconds=10)), fault(critical, began)],
        )
        w.to(utc(15, 7), check("door", "critical"))
        told = json.dumps([w.diary, w.closed, w.report()]).lower()
        for secret in ("raid", "tape", "door", "headline", "203.0.113.7", "detail"):
            self.assertNotIn(secret, told)

    def test_a_full_day_keeps_the_critical_ones_and_counts_the_rest(self):
        w = Walk(utc(14, 1))
        w.poll(10, WAN)
        for _ in range(30):
            w.to(w.at + dt.timedelta(minutes=11), every_s=30)
            w.poll(10, DISK)
        faults = w.diary["faults"]
        self.assertEqual((len(faults), w.diary["more"]), (diary.FAULTS_MAX, 7))
        self.assertEqual([f["id"] for f in faults].count("wan_down"), 1)
        self.assertEqual(faults[-1]["to"], None, "and the one going on")

    def test_a_warning_that_turns_critical_is_one_fault_at_the_highest_it_reached(self):
        w = Walk(utc(13, 23))
        w.poll(10, DISK)
        began = w.at
        w.to(utc(14, 1), DISK)
        w.poll(10, RISEN)
        w.to(utc(14, 2), DISK)
        self.assertEqual(w.closed[0]["faults"], [fault(DISK, began)], "what that day knew")
        for on in (w.diary, w.diary["night"]):
            self.assertEqual(on["faults"], [fault(RISEN, began)])
        # back within the ten minutes, over a midnight and at the lower level
        w.to(utc(14, 23, 55), DISK)
        w.to(utc(15, 0, 2), every_s=10)
        w.poll(10, DISK)
        self.assertEqual(w.closed[1]["faults"], [fault(RISEN, began, utc(14, 23, 55))])
        self.assertEqual(w.diary["faults"], [fault(RISEN, began)])

    def test_a_check_that_turns_critical_is_two_faults(self):
        low = {"id": "check:raid", "as": "disk_full", "level": "warning"}
        w = Walk(utc(14, 12))
        since = {"since": text.iso(w.at)}
        w.poll(10, {**low, **since})
        w.poll(10, {**low, **since, "level": "critical"})
        warning, critical = ({"id": "check", "level": at} for at in ("warning", "critical"))
        self.assertEqual(
            w.diary["faults"],
            [fault(warning, utc(14, 12), utc(14, 12, 0, 10)), fault(critical, utc(14, 12))],
        )

    def test_a_since_yet_to_come_is_the_poll_that_saw_it(self):
        w = Walk(utc(14, 12))
        w.poll(10, {**WAN, "since": text.iso(utc(14, 13))})
        self.assertEqual(w.diary["faults"], [fault(WAN, utc(14, 12, 0, 10))])
        w.poll(10)
        ended = fault(WAN, utc(14, 12, 0, 10), utc(14, 12, 0, 10))
        self.assertEqual(w.diary["faults"], [ended])

    def test_a_full_page_gives_up_one_that_has_ended_before_one_that_goes_on(self):
        w = Walk(utc(14, 1))
        w.poll(10, DISK)
        for _ in range(diary.FAULTS_MAX):
            w.to(w.at + dt.timedelta(minutes=11), DISK, every_s=30)
            w.poll(10, DISK, WAN)
        self.assertEqual((len(w.diary["faults"]), w.diary["more"]), (diary.FAULTS_MAX, 1))
        self.assertEqual(w.diary["faults"][0], fault(DISK, utc(14, 1, 0, 10)), "a warning, and on")


class NightTest(unittest.TestCase):
    def test_a_fault_over_before_the_night_is_on_no_nights_page(self):
        w = Walk(utc(13, 22))
        w.to(utc(14, 13))
        w.to(utc(14, 14), DISK)  # the afternoon's, last night's page still held
        w.to(utc(14, 22, 50))
        self.assertEqual(w.diary["night"]["faults"], [])
        w.to(utc(14, 22, 58), WAN)
        w.to(utc(14, 23, 5), every_s=10)
        self.assertIn("gone_s", w.diary["open"]["wan_down"])
        self.assertEqual(w.diary["night"]["from"], "2026-03-14T23:00:00Z")
        self.assertEqual(w.diary["night"]["faults"], [])

    def test_an_end_moved_in_the_night_moves_the_report(self):
        w = Walk(utc(13, 22))
        w.to(utc(14, 1), flies=1)
        w.night = ("23:00", "10:00")
        w.to(utc(14, 9, 55))
        self.assertIsNone(w.report())
        w.to(utc(14, 10))
        got = w.report()
        self.assertEqual(
            (got["woke"], got["until"]), (text.iso(utc(14, 10)), text.iso(utc(14, 13)))
        )
        self.assertEqual(got["tally"]["flies"], 25, "the same night going on")
        self.assertNotIn("cut", got)

    def test_a_fault_that_turns_critical_after_waking_is_critical_in_the_report(self):
        w = Walk(utc(13, 22))
        w.to(utc(14, 8), DISK)
        w.poll(10, RISEN)
        w.poll(10, DISK)
        self.assertEqual([f["level"] for f in w.report()["faults"]], ["critical"])

    def test_a_fault_of_a_newer_release_is_only_counted(self):
        w = Walk(utc(13, 22))
        w.to(utc(14, 8), DISK)
        newer = [fault({"id": f"of_later_{n}", "level": "critical"}, utc(14, 2)) for n in (1, 2)]
        w.diary["night"]["faults"] += newer
        w.diary["night"]["more"] = 1
        self.assertEqual(diary.mend(w.diary), (w.diary, []), "the file keeps them")
        got = w.report()
        self.assertEqual(([f["id"] for f in got["faults"]], got["more"]), (["disk_full"], 3))
        self.assertEqual(contract._realm_report(got), [])

    def test_the_report_from_waking_until_noon(self):
        w = Walk(utc(13, 22, 59, 50))
        w.poll(0, goblins=1)  # before the night
        w.poll(10, goblins=2)
        w.to(utc(14, 2), flies=1)
        w.to(utc(14, 3), WAN)
        w.to(utc(14, 6, 59, 50))
        self.assertIsNone(w.report())
        w.poll(10, goblins=8)
        got = w.report()
        self.assertEqual(
            got,
            {
                "from": "2026-03-13T23:00:00Z",
                "woke": "2026-03-14T07:00:00Z",
                "until": "2026-03-14T12:00:00Z",
                "tally": w_page(goblins=2, flies=36)["tally"],
                "faults": [
                    {
                        "id": "wan_down",
                        "level": "critical",
                        "from": "2026-03-14T02:05:00Z",
                        "to": "2026-03-14T03:00:00Z",
                    }
                ],
                "more": 0,
            },
        )
        w.to(utc(14, 11, 59, 50), DISK)
        self.assertEqual(w.report(), got, "the morning adds nothing to it")
        w.poll(10)
        self.assertIsNone(w.report())

    def test_a_fault_still_going_on_at_waking_has_no_end_until_it_ends(self):
        w = Walk(utc(13, 22))
        w.poll(10, DISK)  # it began before the night
        began = text.iso(w.at)
        w.to(utc(14, 8), DISK)
        going = {"id": "disk_full", "level": "warning", "from": began}
        self.assertEqual(w.report()["faults"], [going])
        w.poll(10)
        self.assertEqual(w.report()["faults"], [{**going, "to": "2026-03-14T08:00:00Z"}])

    def test_the_night_through_both_changes_of_the_clocks(self):
        for start, want in (
            (utc(28, 20), ("2026-03-28T23:00:00Z", "2026-03-29T06:00:00Z", "2026-03-29T11:00:00Z")),
            (
                utc(24, 20, month=10),
                ("2026-10-24T22:00:00Z", "2026-10-25T07:00:00Z", "2026-10-25T12:00:00Z"),
            ),
        ):
            w = Walk(start, LONDON)
            w.to(text.parse_iso(want[1]), flies=1)
            got = w.report()
            self.assertEqual((got["from"], got["woke"], got["until"]), want)
            hours = (text.parse_iso(want[1]) - text.parse_iso(want[0])).seconds // 3600
            self.assertEqual(got["tally"]["flies"], hours * 12)
            self.assertNotIn("cut", got)

    def test_the_quiet_hours_as_set(self):
        for night, at, want in (
            (("22:30", "06:00"), utc(14, 3), ("13T22:30", "14T06:00", "14T12:00")),
            (("01:00", "10:15"), utc(14, 3), ("14T01:00", "14T10:15", "14T13:15")),
            (("09:00", "17:00"), utc(14, 12), ("14T09:00", "14T17:00", "14T20:00")),
            (("08:00", "08:00"), utc(14, 3), ("13T23:00", "14T07:00", "14T12:00")),
        ):
            got = diary.night_at(at, dt.UTC, *night)
            self.assertEqual(tuple(v[8:16] for v in got.values()), want)
        self.assertIsNone(diary.night_at(utc(14, 7), dt.UTC, "23:00", "07:00"))

    def test_a_night_with_a_part_not_watched_is_cut(self):
        def night(*stops, start=None) -> dict | None:
            w = Walk(start or utc(13, 22))
            for frm, to in stops:
                w.to(frm)
                w.poll((to - frm).total_seconds(), started=True)
            w.to(utc(14, 7, 5))
            return w.report()

        self.assertNotIn("cut", night())
        self.assertNotIn("cut", night((utc(14, 3), utc(14, 3, 1))), "a restart is no gap")
        self.assertNotIn("cut", night((utc(13, 22, 10), utc(13, 22, 50))), "nor one before it")
        for stop in (
            (utc(14, 3), utc(14, 4)),
            (utc(13, 22, 30), utc(13, 23, 30)),
            (utc(14, 6), utc(14, 7, 2)),
        ):
            self.assertIs(night(stop)["cut"], True, stop)
        self.assertIs(night(start=utc(14, 1))["cut"], True, "a first start in the night")
        # nothing of the night was watched, so there is nothing to tell
        self.assertIsNone(night((utc(13, 22, 10), utc(14, 7, 2))))

    def test_the_hours_moved_in_the_night_start_it_again_and_say_so(self):
        w = Walk(utc(13, 22))
        w.to(utc(14, 1), flies=1)
        w.night = ("22:00", "06:00")
        w.to(utc(14, 6))
        self.assertIs(w.report()["cut"], True)


class MendTest(unittest.TestCase):
    def test_one_out_of_form_starts_again(self):
        w = Walk(utc(13, 23, 50))
        w.poll(10, WAN)
        good = {**w.diary, "closed": [{"day": "2026-03-12", **w_page()}], "later": {"x": 1}}
        self.assertEqual(diary.mend(good), (good, []), "a later release's key is kept")
        for change in (
            lambda d: d.pop("last"),
            lambda d: d.pop("night"),
            lambda d: d.update(day="13 March"),
            lambda d: d.update(more=True),
            lambda d: d["tally"].pop("flies"),
            lambda d: d["tally"].update(flies=-1),
            lambda d: d["open"].update(wan_down={"level": "critical"}),
            lambda d: d["open"]["wan_down"].update(level="work"),
            lambda d: d["open"]["wan_down"].update(gone_s=601),
            lambda d: d["faults"][0].pop("to"),
            lambda d: d["faults"][0].update(id="a name"),
            lambda d: d.update(faults=d["faults"] * 25),
            lambda d: d["night"].update(woke=None),
            lambda d: d["night"].pop("faults"),
            lambda d: d.update(closed=d["closed"] * 32),
            lambda d: d["closed"][0].update(faults=None),
            lambda d: d.update(later="\ud800"),
            lambda d: d.update(before={"day": "2026-03-12"}),
            lambda d: d.update(behind_s=3601),
        ):
            bad = copy.deepcopy(good)
            change(bad)
            self.assertEqual(diary.mend(bad), (None, [diary.STARTS_AGAIN]), bad)
        for bad in (None, [], "x", {}):
            self.assertEqual(diary.mend(bad), (None, [diary.STARTS_AGAIN]))


if __name__ == "__main__":
    unittest.main()
