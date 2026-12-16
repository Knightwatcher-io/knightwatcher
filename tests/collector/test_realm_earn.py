"""The realm's earning rules (collector/realm/earn.py): the wage, the bounties and their daily caps,
gold during an alert, the days on watch, renown, and money as whole crowns and a carry. Every time
and figure here is invented; the local day is the UTC day."""

import copy
import datetime as dt
import unittest

from collector import text
from collector.realm import earn

T0 = dt.datetime(2026, 12, 23, 18, 0, 0, tzinfo=dt.UTC)
MICRO = earn.MICRO
# The rates these tests use, so they test the rules and not the numbers the simulator tunes.
RATES = {
    "preset": "normal",
    "wage": 10,
    "work_times": 2,
    "sleep_times": 0.5,
    "device_wage": 1,
    "goblin_bounty": 2,
    "crate_bounty": 5,
    "flies_bounty": 5,
    "backup_bounty": 20,
    "update_bounty": 10,
    "stream_bounty": 5,
    "fix_reward": 15,
    "day_bonus": 50,
}
# Ten crowns and eight devices make 18 crowns an hour, 50,000 millionths a ten-second poll.
DEVICES = 8
PER_POLL = 50_000
NIGHT = {"id": "night", "level": "sleep"}
SSH = {"id": "ssh_session", "level": "work"}
UPDATING = {"id": "updating", "level": "work"}
STREAMING = {"id": "streaming", "level": "quiet"}
UNWELL = {"id": "container_unhealthy", "level": "warning"}
ATTACK = {"id": "attack", "level": "critical"}


class Walk:
    """A realm polled from T0 on, ten seconds a poll unless told otherwise."""

    def __init__(self, rates=None, at=T0, interval_s=10):
        self.rates = {**RATES, **(rates or {})}
        self.realm = {"v": 1}
        self.at = at
        self.interval_s = interval_s
        self.started = True
        self.poll(0)

    def poll(self, after_s=10, conditions=(), events=(), devices=DEVICES, streams=None):
        self.at += dt.timedelta(seconds=after_s)
        poll = earn.Poll(
            at=self.at,
            day=self.at.strftime("%Y-%m-%d"),
            interval_s=self.interval_s,
            conditions=conditions,
            events=events,
            devices=devices,
            streams=streams,
            started=self.started,
        )
        self.started = False
        self.realm, pay = earn.step(self.realm, poll, self.rates)
        return pay

    def until(self, when: dt.datetime, **kw) -> int:
        """Polls every ten seconds until the next would be at when; the millionths they paid."""
        total = 0
        while self.at + dt.timedelta(seconds=10) < when:
            total += sum(self.poll(**kw).values())
        return total

    @property
    def today(self):
        return self.realm["today"]


def micro(realm) -> int:
    return realm["purse"]["crowns"] * MICRO + realm["purse"]["carry"]


class WageTest(unittest.TestCase):
    def test_the_first_poll_pays_no_wage_and_its_day_is_not_clean(self):
        w = Walk()
        self.assertEqual(w.realm["purse"], {"crowns": 0, "carry": 0})
        self.assertFalse(w.realm["watch"]["clean"])
        self.assertEqual(w.realm["watch"]["day"], "2026-12-23")

    def test_patrol_pays_the_wage_and_each_device_by_the_second(self):
        w = Walk()
        self.assertEqual(w.poll(), {"wage": PER_POLL})
        self.assertEqual(w.poll(devices=0), {"wage": 10 * MICRO * 10 // 3600})

    def test_the_first_condition_sets_the_level_factor(self):
        cases = [
            ((), 1),
            ((SSH,), 2),
            ((UPDATING, NIGHT), 2),
            ((NIGHT,), 0.5),
            ((STREAMING, NIGHT), 1),  # the first is quiet, though the page acts night
            ((UNWELL, SSH), 1),  # a warning first pays 1 though work is in the list
            ((ATTACK,), 1),
        ]
        for conditions, times in cases:
            with self.subTest(conditions=[c["id"] for c in conditions]):
                w = Walk()
                self.assertEqual(w.poll(conditions=conditions)["wage"], PER_POLL * times)

    def test_the_level_factors_are_the_rates(self):
        w = Walk({"work_times": 3, "sleep_times": 0.25})
        self.assertEqual(w.poll(conditions=(SSH,))["wage"], PER_POLL * 3)
        self.assertEqual(w.poll(conditions=(NIGHT,))["wage"], PER_POLL // 4)

    def test_a_poll_pays_at_most_three_intervals(self):
        w = Walk()
        self.assertEqual(w.poll(25)["wage"], PER_POLL * 25 // 10)
        self.assertEqual(w.poll(30)["wage"], PER_POLL * 3)
        self.assertEqual(w.poll(8 * 3600)["wage"], PER_POLL * 3)  # no back pay for a night off

    def test_a_clock_that_goes_back_pays_nothing_for_that_poll(self):
        w = Walk()
        self.assertEqual(w.poll(-3600), {})
        self.assertEqual(w.poll(), {"wage": PER_POLL})

    def test_the_preset_multiplies_the_wage(self):
        for preset, times in earn.PRESETS.items():
            with self.subTest(preset=preset):
                w = Walk({"preset": preset})
                self.assertEqual(w.poll()["wage"], PER_POLL * times)

    def test_every_device_in_the_list_is_on_watch_up_down_or_unknown(self):
        state = {
            "interval_s": 10,
            "conditions": [UNWELL],
            "events": [],
            "facts": {
                "devices": {
                    "list": [{"state": "up"}, {"state": "down"}, {"state": "unknown"}],
                },
                "streams": {"count": 2},
            },
        }
        poll = earn.poll_from_state(state, T0, "2026-12-23")
        self.assertEqual((poll.devices, poll.streams, poll.interval_s), (3, 2, 10))
        none = earn.poll_from_state({"interval_s": 10, "facts": {"devices": None}}, T0, "x")
        self.assertEqual((none.devices, none.streams, none.conditions), (0, None, ()))

    def test_an_event_is_the_polls_only_at_the_poll_that_raised_it(self):
        # state.json lists the last 20 events; one raised at an earlier poll pays nothing again.
        earlier = text.iso(T0 - dt.timedelta(seconds=10))
        state = {
            "interval_s": 10,
            "events": [
                {"seq": 7, "type": "ip_banned", "at": earlier, "count": 3, "text": ""},
                {"seq": 8, "type": "ip_banned", "at": text.iso(T0), "count": 1, "text": ""},
            ],
            "facts": {},
        }
        poll = earn.poll_from_state(state, T0, "2026-12-23")
        self.assertEqual([e["seq"] for e in poll.events], [8])


class BountyTest(unittest.TestCase):
    def test_each_event_pays_its_rate_by_its_count(self):
        w = Walk()
        pay = w.poll(
            events=[
                {"type": "ip_banned", "count": 3},
                {"type": "import", "count": 1},
                {"type": "import", "count": 1},
                {"type": "backup_done", "count": 1},
                {"type": "weather", "count": 1},
            ]
        )
        self.assertEqual(
            pay,
            {"wage": PER_POLL, "goblin": 6 * MICRO, "crate": 10 * MICRO, "backup": 20 * MICRO},
        )
        self.assertEqual(w.today["counts"], {"goblin": 3, "crate": 2, "backup": 1})
        self.assertEqual(w.today["crowns"], {"goblin": 6, "crate": 10, "backup": 20})

    def test_flies_pay_by_the_hundred_at_most_eight_an_event(self):
        w = Walk()
        paid = 0
        for _ in range(12):  # 96 flies
            paid += w.poll(events=[{"type": "ad_blocked", "count": 20}]).get("flies", 0)
        self.assertEqual((paid, w.today["counts"]["flies"]), (0, 96))
        pay = w.poll(events=[{"type": "ad_blocked", "count": 8}])
        self.assertEqual((pay["flies"], w.today["counts"]["flies"]), (5 * MICRO, 104))

    def test_each_bounty_stops_at_its_daily_cap_and_the_count_goes_on(self):
        events = {
            "goblin": "ip_banned",
            "crate": "import",
            "flies": "ad_blocked",
            "backup": "backup_done",
        }
        for earner, kind in events.items():
            with self.subTest(earner=earner):
                w = Walk()
                cap = earn.CAPS[earner]
                n = 8 if earner == "flies" else 1
                for _ in range(cap // n + 20):
                    w.poll(events=[{"type": kind, "count": n}])
                units = cap // earn.FLIES_PER if earner == "flies" else cap
                rate = w.rates[earn.RATE_KEYS[earner]]
                self.assertEqual(w.today["crowns"][earner], units * rate)
                self.assertEqual(w.today["counts"][earner], (cap // n + 20) * n)

    def test_an_update_run_pays_when_updating_clears(self):
        w = Walk()
        self.assertNotIn("update", w.poll(conditions=(UPDATING,)))
        self.assertNotIn("update", w.poll(conditions=(UPDATING,)))
        self.assertEqual(w.poll()["update"], 10 * MICRO)
        self.assertNotIn("update", w.poll())

    def test_a_stream_pays_for_each_fall_in_the_playing_count(self):
        w = Walk()
        w.poll(streams=3)
        self.assertEqual(w.poll(streams=1)["stream"], 2 * 5 * MICRO)
        self.assertNotIn("stream", w.poll(streams=2))
        self.assertNotIn("stream", w.poll(streams=None))  # an unread count pays nothing
        self.assertNotIn("stream", w.poll(streams=0))
        self.assertEqual(w.today["counts"]["stream"], 2)

    def test_a_fault_pays_when_it_leaves_the_list_and_renown_counts_it(self):
        check = {"id": "check:nas-temp", "as": "cpu_hot", "level": "warning"}
        w = Walk()
        w.poll(conditions=(ATTACK, UNWELL, check, SSH))
        pay = w.poll(conditions=(SSH,))
        self.assertEqual(pay["fix"], 3 * 15 * MICRO)
        self.assertNotIn("fix", w.poll())  # work leaving is no fault fixed
        self.assertEqual(w.realm["renown"]["fixes"], 3)

    def test_a_flapping_fault_pays_up_to_the_cap_and_renown_counts_past_it(self):
        w = Walk()
        for _ in range(25):
            w.poll(conditions=(UNWELL,))
            w.poll()
        self.assertEqual(w.today["crowns"]["fix"], 20 * 15)
        self.assertEqual(w.today["counts"]["fix"], 25)
        self.assertEqual(w.realm["renown"]["fixes"], 25)

    def test_nothing_leaves_the_list_at_the_first_poll_after_a_start(self):
        w = Walk()
        w.poll(conditions=(UNWELL, UPDATING), streams=2)
        w.started = True  # the collector restarted: its conditions are judged afresh
        self.assertEqual(set(w.poll(streams=0)), {"wage"})
        self.assertEqual(w.realm["renown"]["fixes"], 0)

    def test_the_preset_multiplies_every_bounty(self):
        w = Walk({"preset": "slow"})
        pay = w.poll(events=[{"type": "ip_banned", "count": 1}])
        self.assertEqual(pay["goblin"], MICRO)
        w = Walk({"preset": "fast", "goblin_bounty": 0})
        self.assertNotIn("goblin", w.poll(events=[{"type": "ip_banned", "count": 1}]))


class AlertTest(unittest.TestCase):
    def test_gold_is_earned_during_an_alert_at_the_plain_wage(self):
        w = Walk()
        pay = w.poll(conditions=(ATTACK, SSH), events=[{"type": "ip_banned", "count": 2}])
        self.assertEqual(pay, {"wage": PER_POLL, "goblin": 4 * MICRO})
        self.assertTrue(earn.alert((ATTACK, SSH)))
        self.assertTrue(earn.alert((SSH, UNWELL)))
        self.assertFalse(earn.alert((SSH, STREAMING, NIGHT)))
        self.assertFalse(earn.alert(()))


class DayTest(unittest.TestCase):
    def midnight(self, days: int) -> dt.datetime:
        return T0.replace(hour=0) + dt.timedelta(days=days)

    def test_the_first_day_pays_no_bonus_and_a_full_day_pays_at_the_next_midnight(self):
        w = Walk()
        w.until(self.midnight(1))
        self.assertNotIn("day", w.poll())  # 00:00:00, the first day was joined at 18:00
        self.assertTrue(w.realm["watch"]["clean"])
        w.until(self.midnight(2))
        self.assertEqual(w.poll(), {"wage": PER_POLL, "day": 50 * MICRO})
        self.assertEqual(w.today["crowns"]["day"], 50)  # in the new day's tally
        self.assertEqual(w.today["day"], "2026-12-25")
        self.assertEqual(w.realm["renown"]["days"], 1)
        self.assertNotIn("day", w.poll())

    def test_the_days_turn_starts_the_tally_and_the_caps_again(self):
        w = Walk()
        for _ in range(30):
            w.poll(events=[{"type": "ip_banned", "count": 1}])
        self.assertEqual(w.today["counts"]["goblin"], 30)
        w.until(self.midnight(1))
        pay = w.poll(events=[{"type": "ip_banned", "count": 1}])
        self.assertEqual(pay["goblin"], 2 * MICRO)
        self.assertEqual(w.today["counts"], {"goblin": 1})
        self.assertEqual(w.today["day"], "2026-12-24")

    def test_a_gap_spoils_its_day_and_the_next_day_starts_clean(self):
        w = Walk()
        w.until(self.midnight(1) + dt.timedelta(hours=9))
        w.poll(301)  # longer than 300 s, the larger of 300 s and three intervals
        self.assertFalse(w.realm["watch"]["clean"])
        w.until(self.midnight(2))
        self.assertNotIn("day", w.poll())
        self.assertTrue(w.realm["watch"]["clean"])
        w.until(self.midnight(3))
        self.assertIn("day", w.poll())

    def test_a_gap_of_300_seconds_is_no_gap(self):
        w = Walk()
        w.until(self.midnight(1) + dt.timedelta(hours=9))
        w.poll(300)
        w.until(self.midnight(2))
        self.assertIn("day", w.poll())

    def test_the_gap_grows_with_a_long_interval(self):
        w = Walk(interval_s=200)
        w.until(self.midnight(1) + dt.timedelta(hours=9))
        w.poll(600)
        self.assertTrue(w.realm["watch"]["clean"])
        w.poll(601)
        self.assertFalse(w.realm["watch"]["clean"])

    def test_a_gap_across_midnight_spoils_both_days(self):
        w = Walk()
        w.until(self.midnight(2) - dt.timedelta(minutes=30))
        self.assertNotIn("day", w.poll(3600))  # 00:29:50, down since 23:29:50
        self.assertFalse(w.realm["watch"]["clean"])
        self.assertEqual(w.realm["renown"]["days"], 0)

    def test_a_clock_that_goes_back_over_midnight_never_pays_a_day_twice(self):
        w = Walk()
        w.until(self.midnight(2))
        self.assertIn("day", w.poll())
        self.assertNotIn("day", w.poll(-120))  # 23:58:00 of the day just paid
        self.assertEqual(w.realm["watch"]["day"], "2026-12-25")
        self.assertEqual(w.today["day"], "2026-12-25")
        w.until(self.midnight(2) + dt.timedelta(minutes=5))
        self.assertEqual(w.realm["renown"]["days"], 1)
        self.assertEqual(w.today["crowns"]["day"], 50)

    def put_right(self, back: dt.datetime) -> Walk:
        """A walk whose clock gave one poll in 2030, then put right: its first poll since is at
        back. The caps of the goblins are used up."""
        w = Walk(at=back - dt.timedelta(hours=6))
        w.poll(events=[{"type": "ip_banned", "count": 40}])
        wrong = dt.datetime(2030, 1, 1, 12, tzinfo=dt.UTC)
        w.poll((wrong - w.at).total_seconds(), events=[{"type": "ip_banned", "count": 40}])
        w.poll((back - w.at).total_seconds())
        return w

    def test_an_earlier_date_is_taken_once_an_hour_of_polls_has_given_it(self):
        # put right in the evening, and so late that the hour ends on the day after
        for back in (T0, T0.replace(hour=23, minute=30)):
            with self.subTest(back=back):
                w = self.put_right(back)
                self.assertNotIn("behind_s", w.realm["watch"])
                w.until(back + dt.timedelta(seconds=3600))
                self.assertEqual((w.today["day"], w.realm["watch"]["day"]), ("2030-01-01",) * 2)
                self.assertEqual(w.realm["watch"]["behind_s"], 3590)
                pay = w.poll(events=[{"type": "ip_banned", "count": 1}])
                day = w.at.strftime("%Y-%m-%d")
                self.assertEqual(pay, {"wage": PER_POLL, "goblin": 2 * MICRO})
                self.assertEqual(
                    w.today,
                    {
                        "day": day,
                        "crowns": {"goblin": 2},
                        "counts": {"goblin": 1},
                        "carry": {"wage": PER_POLL, "goblin": 0},
                    },
                )
                stamp = text.iso(w.at)
                self.assertEqual(
                    w.realm["watch"], {"day": day, "since": stamp, "last": stamp, "clean": False}
                )
                # the date taken pays no bonus, and the first whole day after it does
                midnight = w.at.replace(hour=0, minute=0) + dt.timedelta(days=1)
                w.until(midnight)
                self.assertNotIn("day", w.poll())
                w.until(midnight + dt.timedelta(days=1))
                self.assertEqual(w.realm["renown"]["days"], 0)
                self.assertEqual(w.poll()["day"], 50 * MICRO)
                self.assertEqual(w.realm["renown"]["days"], 1)

    def test_a_gap_starts_the_hour_again_and_the_day_kept_ends_it(self):
        for after_s, counted in ((300, 3290), (301, None), (-60, 2990)):
            w = self.put_right(T0)
            for _ in range(299):
                w.poll()
            w.poll(after_s)
            self.assertEqual(w.realm["watch"].get("behind_s"), counted, after_s)
            self.assertEqual(w.today["day"], "2030-01-01")
        # 50 minutes put back over midnight, and over midnight again: nothing is left of the count
        w = Walk(at=self.midnight(1))
        w.poll(-3000)
        w.until(self.midnight(1))
        self.assertEqual(w.realm["watch"]["behind_s"], 2990)
        w.poll()
        self.assertNotIn("behind_s", w.realm["watch"])
        self.assertEqual((w.today["day"], w.realm["watch"]["day"]), ("2026-12-24",) * 2)

    def test_a_day_paid_is_not_paid_again_when_the_clock_goes_back_into_it(self):
        w = Walk()
        w.until(self.midnight(2))
        self.assertIn("day", w.poll())  # 24 December, watched through
        w.poll(-3 * 3600)  # 21:00 of it again
        w.until(self.midnight(2))
        self.assertEqual(w.today["day"], "2026-12-24")
        self.assertNotIn("day", w.poll())
        w.until(self.midnight(3))
        self.assertIn("day", w.poll())
        self.assertEqual(w.realm["renown"]["days"], 2)

    def test_one_of_the_two_days_alone_ahead_is_put_back_as_well(self):
        # as after the other was out of form in the file and started again
        for lost, kept in (("today", "watch"), ("watch", "today")):
            with self.subTest(lost=lost):
                w = self.put_right(T0)
                del w.realm[lost]
                w.poll()
                self.assertEqual(w.realm[lost]["day"], "2026-12-23")
                for _ in range(60):
                    w.poll(events=[{"type": "ip_banned", "count": 1}])
                tally = w.today["counts"]
                w.until(w.at + dt.timedelta(seconds=3600))
                self.assertEqual(w.realm[kept]["day"], "2026-12-23")
                self.assertEqual(w.realm[lost]["day"], "2026-12-23")
                # the one at the right day already stands: its caps do not start again
                self.assertEqual(w.today["counts"], tally if lost == "today" else {})

    def test_turning_the_realm_on_again_pays_no_back_pay_and_breaks_the_day(self):
        w = Walk()
        w.until(self.midnight(1) + dt.timedelta(hours=10))
        before = micro(w.realm)
        pay = w.poll(3 * 3600)  # the realm was off, so no step ran for three hours
        self.assertEqual(pay, {"wage": 3 * PER_POLL})
        self.assertEqual(micro(w.realm) - before, 3 * PER_POLL)
        self.assertFalse(w.realm["watch"]["clean"])


class MoneyTest(unittest.TestCase):
    def test_the_carry_rolls_into_whole_crowns(self):
        w = Walk()
        w.realm["purse"] = {"crowns": 7, "carry": 990_000}
        w.realm["earned"] = 7
        w.poll()
        self.assertEqual(w.realm["purse"], {"crowns": 8, "carry": 40_000})
        self.assertEqual(w.realm["earned"], 8)

    def test_a_day_of_polls_adds_up_exactly_in_whole_numbers(self):
        w = Walk()
        paid = sum(sum(w.poll().values()) for _ in range(8640))
        self.assertEqual(paid, 8640 * PER_POLL)
        self.assertEqual(micro(w.realm), 8640 * PER_POLL)
        self.assertIsInstance(w.realm["purse"]["crowns"], int)
        self.assertIsInstance(w.realm["purse"]["carry"], int)
        self.assertEqual(w.realm["earned"], 432)

    def test_the_days_tally_keeps_each_earners_carry(self):
        w = Walk()
        for _ in range(50):
            w.poll()
        self.assertEqual(w.today["crowns"]["wage"], 2)  # 50 polls of 50,000 millionths
        self.assertEqual(w.today["carry"]["wage"], 500_000)

    def test_the_realm_given_is_left_as_it_was_and_other_keys_are_kept(self):
        w = Walk()
        w.realm["owned"] = [{"item": "kw.medieval/tankard", "at": "x", "by": "knight"}]
        w.realm["milestones"] = {"first": True}
        w.poll(events=[{"type": "ip_banned", "count": 1}])
        before = copy.deepcopy(w.realm)
        poll = earn.Poll(at=w.at + dt.timedelta(seconds=10), day="2026-12-23", interval_s=10)
        after, _ = earn.step(w.realm, poll, w.rates)
        self.assertEqual(w.realm, before)
        self.assertEqual(after["owned"], before["owned"])
        self.assertEqual(after["milestones"], {"first": True})


class RenownTest(unittest.TestCase):
    def test_renown_is_ten_a_day_and_one_a_fix(self):
        self.assertEqual(earn.renown({"renown": {"days": 30, "fixes": 7}}), 307)
        self.assertEqual(earn.renown({}), 0)

    def test_the_rates_and_the_preset_leave_renown_be(self):
        w = Walk({"preset": "fast", "fix_reward": 0})
        w.poll(conditions=(UNWELL,))
        w.poll()
        self.assertEqual(earn.renown(w.realm), 1)


if __name__ == "__main__":
    unittest.main()
