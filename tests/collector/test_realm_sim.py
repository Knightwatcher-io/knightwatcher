"""The realm's simulator (tools/realm-sim.py), loaded by path: a seeded run is repeatable, --check
names the target a run misses, and --replay of a recorded day says what it should have earned.
The full hundred days are left to the simulator's own run; these keep to a day or two. Every
figure here is invented."""

import contextlib
import importlib.util
import io
import json
import os
import sys
import tempfile
import unittest

from collector.realm import earn

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
_spec = importlib.util.spec_from_file_location(
    "realm_sim", os.path.join(ROOT, "tools/realm-sim.py")
)
sim = importlib.util.module_from_spec(_spec)
sys.modules["realm_sim"] = sim
_spec.loader.exec_module(sim)

# A day with four devices: asleep to 07:00 and from 23:00, a fault from 13:00 to 13:20, a stream
# from 20:00 to 21:00, a backup, three bans and an import, after a full day on watch.
DAY = {
    "day": "2026-12-23",
    "interval_s": 10,
    "rates": {
        "wage": 10,
        "work_times": 2,
        "sleep_times": 0.5,
        "device_wage": 1,
        "goblin_bounty": 2,
        "crate_bounty": 5,
        "backup_bounty": 20,
        "stream_bounty": 5,
        "fix_reward": 15,
        "day_bonus": 50,
    },
    "day_before_clean": True,
    "changes": [
        {"at": "00:00:00", "conditions": ["night"], "devices": 4, "streams": 0},
        {"at": "07:00:00", "conditions": []},
        {"at": "13:00:00", "conditions": [{"id": "check:nas-temp", "level": "warning"}]},
        {"at": "13:20:00", "conditions": []},
        {"at": "20:00:00", "conditions": ["streaming"], "streams": 1},
        {"at": "21:00:00", "conditions": [], "streams": 0},
        {"at": "23:00:00", "conditions": ["night"]},
    ],
    "events": [
        {"at": "03:12:40", "type": "backup_done", "count": 1},
        {"at": "21:14:05", "type": "ip_banned", "count": 2},
        {"at": "21:40:00", "type": "ip_banned", "count": 1},
        {"at": "22:02:10", "type": "import", "count": 1},
    ],
}
# Eight hours asleep at 7 an hour and sixteen awake at 14, in ten-second polls, each paid to the
# millionth below: 279 crowns and a fraction.
EARNED = {
    "wage": 279,
    "goblin": 6,
    "crate": 5,
    "backup": 20,
    "stream": 5,
    "fix": 15,
    "day": 50,
}


def run(*argv):
    out = io.StringIO()
    with contextlib.redirect_stdout(out):
        code = sim.main(list(argv))
    return code, out.getvalue()


class RunTest(unittest.TestCase):
    def test_a_seeded_run_gives_the_same_report_each_time(self):
        argv = ("--profile", "typical", "--preset", "normal", "--days", "2", "--jobs", "1")
        code, first = run(*argv)
        self.assertEqual(code, 0)
        self.assertEqual(run(*argv)[1], first)
        self.assertIn("typical  normal", first)
        self.assertNotEqual(run(*argv, "--seed", "2")[1], first)

    def test_the_presets_share_the_households_days(self):
        slow = sim.run("busy", "slow", 3, 1, 10)
        fast = sim.run("busy", "fast", 3, 1, 10)
        for earner in ("wage", "goblin", "crate", "flies"):
            with self.subTest(earner=earner):
                self.assertAlmostEqual(fast["income"][earner], 4 * slow["income"][earner], delta=4)

    def test_check_names_the_targets_a_short_run_misses(self):
        code, out = run("--days", "2", "--jobs", "1", "--check", "--profile", "typical")
        self.assertEqual(code, 1)
        self.assertIn(
            "MISS  typical normal: grandest purchase, the tavern, on day -, wanted 80 to 100", out
        )
        self.assertIn(
            "note  typical normal: the last item, 20,000 crowns, not within the 2 days", out
        )
        self.assertIn("pass  typical normal: first purchase d1", out)

    def test_the_grandest_purchase_is_the_tavern_and_the_crown_comes_after_it(self):
        self.assertEqual(earn.LADDER[sim.GRAND], earn.TAVERN)
        self.assertEqual(earn.LADDER[-1], max(earn.LADDER))
        self.assertLess(earn.TAVERN, earn.LADDER[-1])

    def test_check_holds_each_target(self):
        def result(profile, preset, first, last, wages, tavern=90):
            items = [1] * (len(earn.LADDER) - 1) + [last]
            items[sim.GRAND] = tavern
            return {
                "profile": profile,
                "preset": preset,
                "first": first,
                "items": items,
                "wages": wages,
            }

        # the typical household's crown long after day 100: no target, so no miss
        good = [
            result(p, s, 20 * 3600, 137 if p == "typical" else 60, 0.7)
            for p in sim.PROFILES
            for s in sim.PRESETS
        ]
        self.assertTrue(all(ok for ok, _ in sim.check(good)))
        typical = next(r for r in good if (r["profile"], r["preset"]) == ("typical", "normal"))
        self.assertEqual(
            sim.notes([{**typical, "days": 150}]),
            ["typical normal: the last item, 20,000 crowns, on day 137"],
        )
        misses = {
            "typical normal: grandest": dict(tavern=79),
            "busy slow: wages": dict(wages=0.59),
            "small fast: whole ladder": dict(last=92),
            "small normal: first purchase": dict(first=24 * 3600),
        }
        for what, change in misses.items():
            with self.subTest(what=what):
                name, preset = what.split(":")[0].split()
                bad = [
                    result(
                        r["profile"],
                        r["preset"],
                        **{
                            "first": r["first"],
                            "last": r["items"][-1],
                            "wages": r["wages"],
                            "tavern": r["items"][sim.GRAND],
                            **(change if (r["profile"], r["preset"]) == (name, preset) else {}),
                        },
                    )
                    for r in good
                ]
                missed = [w for ok, w in sim.check(bad) if not ok]
                self.assertEqual(len(missed), 1, missed)
                self.assertTrue(missed[0].startswith(what), missed)


class ReplayTest(unittest.TestCase):
    def replay(self, spec):
        with tempfile.TemporaryDirectory() as folder:
            path = os.path.join(folder, "day.json")
            with open(path, "w", encoding="utf-8") as fh:
                json.dump(spec, fh)
            return run("--replay", path)

    def test_a_recorded_day_is_earned_again_to_the_crown(self):
        crowns, counts = sim.replay(DAY)
        self.assertEqual(crowns, EARNED)
        self.assertEqual(counts, {"goblin": 3, "crate": 1, "backup": 1, "stream": 1, "fix": 1})
        code, out = self.replay({**DAY, "today": {"crowns": {**EARNED, "wage": 280}}})
        self.assertEqual(code, 0, out)
        self.assertIn("total              380", out)

    def test_a_recorded_day_that_disagrees_fails(self):
        code, out = self.replay({**DAY, "today": {"crowns": {**EARNED, "goblin": 8}}})
        self.assertEqual(code, 1)
        self.assertIn("goblin       3       6         8  NO", out)

    def test_no_bonus_after_a_day_with_a_gap(self):
        crowns, _ = sim.replay({**DAY, "day_before_clean": False})
        self.assertNotIn("day", crowns)


if __name__ == "__main__":
    unittest.main()
