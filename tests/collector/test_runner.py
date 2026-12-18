import datetime as dt
import json
import os
import socket
import stat
import tempfile
import threading
import time
import unittest
import zoneinfo
from typing import ClassVar
from unittest import mock

from collector import contract, heartbeat, net, text
from collector.net import AuthError, SourceError
from collector.realm import catalogue, shop
from collector.runner import Runner, scrub_forms
from collector.sources import Reading, Source
from collector.store import Memory
from kw_helpers import Clock, FakeHttp, closed_port, listener, make_config, unanswering

# The priced fixture pack, as the shop of the realm's tests (tests/collector/test_realm_shop.py).
CAT, _ = catalogue.read(
    os.path.join(os.path.dirname(os.path.abspath(__file__)), "fixtures", "realm")
)


class Fake(Source):
    """A source whose fetch does whatever the test sets. Read every poll unless every_s says."""

    def __init__(self, name, section, config, facts=None, events=None, every_s=0):
        super().__init__({"every_s": every_s}, config)
        self.name = name
        self.section = section
        self.facts = facts
        self.events = events or []
        self.fail: BaseException | None = None
        self.delay = 0.0
        self.calls = 0

    def fetch(self, now):
        self.calls += 1
        if self.delay:
            time.sleep(self.delay)
        if self.fail is not None:
            raise self.fail
        return Reading(dict(self.facts) if self.facts is not None else None)

    def observe(self, reading, memory, now):
        if "seen" not in memory:
            memory["seen"] = True
            return []
        out, self.events = self.events, []
        return out


class RunnerTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.out = os.path.join(self.tmp.name, "out")
        self.var = os.path.join(self.tmp.name, "var")
        os.mkdir(self.out)
        os.mkdir(self.var)
        self.config = make_config(
            {
                "collector": {
                    "output_dir": self.out,
                    "state_dir": self.var,
                    "interval_s": 5,
                    "http_timeout_s": 1.0,
                }
            },
            {
                "KW_ADGUARD_USERNAME": "kw",
                "KW_ADGUARD_PASSWORD": "s3cret-example",
            },
        )
        self.clock = Clock()

    def runner(self, sources, memory=None, config=None):
        memory = memory or Memory(self.var)
        return Runner(config or self.config, memory, sources=sources, clock=self.clock)

    def read_state(self):
        with open(os.path.join(self.out, "state.json"), encoding="utf-8") as fh:
            return json.load(fh)

    def test_writes_a_valid_file_readable_by_others(self):
        wan = Fake("wan", "wan", self.config, {"up": True})
        r = self.runner([wan])
        r.cycle()
        state = self.read_state()
        self.assertEqual(contract.validate(state), [])
        self.assertEqual(state["schema"], 1)
        self.assertEqual(state["interval_s"], 5)
        self.assertEqual(state["facts"]["wan"], {"up": True})
        self.assertIsNone(state["facts"]["host"])  # not configured, so null
        self.assertEqual(set(state["facts"]), set(contract.FACT_SECTIONS))
        self.assertEqual(
            state["sources"]["wan"], {"ok": True, "at": state["generated_at"], "error": ""}
        )
        mode = stat.S_IMODE(os.stat(os.path.join(self.out, "state.json")).st_mode)
        self.assertEqual(mode, 0o644)
        self.assertEqual(sorted(os.listdir(self.out)), ["state.json"])  # no temporary left

    def test_the_realm_is_written_beside_the_watch_and_never_stops_it(self):
        wan = Fake("wan", "wan", self.config, {"up": True})
        r = self.runner([wan])
        r.cycle()
        self.assertNotIn("realm", self.read_state())  # no keeper, no section
        r.realm = shop.Keeper(self.var, self.out, None, catalogue=CAT)
        for _ in range(3):
            self.clock.advance(5)
            r.cycle()
        state = self.read_state()
        self.assertEqual(contract.validate(state), [])
        self.assertEqual(state["realm"]["ledger"], {"total": "0", "rate": "+12/h"})
        self.assertTrue(os.path.exists(os.path.join(self.var, "realm.json")))
        # A step that fails leaves the section out and the rest of the file as it was.
        with (
            mock.patch.object(r.realm, "step", side_effect=RuntimeError("an invented fault")),
            self.assertLogs("collector", "ERROR") as said,
        ):
            self.clock.advance(5)
            r.cycle()
        state = self.read_state()
        self.assertNotIn("realm", state)
        self.assertEqual(state["facts"]["wan"], {"up": True})
        self.assertIn("the realm's step failed", said.output[0])

    def test_defaults_hold_only_the_keys_the_config_set(self):
        wan = Fake("wan", "wan", self.config, {"up": True})
        r = self.runner([wan])
        empty = {"look": {}, "display": {}, "quiet": {}, "scenes": {}, "economy": {}}
        self.assertEqual(r.cycle()["defaults"], empty)
        self.assertEqual(self.read_state()["defaults"], empty)

        config = make_config(
            {
                "collector": {"output_dir": self.out, "state_dir": self.var},
                "look": {"skin": "deep", "monarch": "b", "monarch_robe": "teal"},
                "display": {"clock": 12, "helmet_indoors": False},
                "scenes": {"cpu_hot": "camp"},
                "economy": {"preset": "slow", "sleep_times": 0},
            }
        )
        r = self.runner([Fake("wan", "wan", config, {"up": True})], config=config)
        expected = {
            "look": {"skin": "deep", "monarch": "b", "monarch_robe": "teal"},
            "display": {"clock": 12, "helmet_indoors": False},
            "quiet": {},
            "scenes": {"cpu_hot": "camp"},
            "economy": {"preset": "slow", "sleep_times": 0},
        }
        for _ in range(2):  # written on every write of the file
            r.cycle()
            state = self.read_state()
            self.assertEqual(state["defaults"], expected)
            self.assertEqual(contract.validate(state), [])
            self.clock.advance(5)
        # A poll never changes the config's own copy.
        r.cycle()["defaults"]["look"]["skin"] = "fair"
        self.assertEqual(config.defaults["look"]["skin"], "deep")

        config = make_config(
            {
                "collector": {"output_dir": self.out, "state_dir": self.var},
                "quiet": {"scenes": ["yard", "house"], "minutes": 4},
            }
        )
        r = self.runner([Fake("wan", "wan", config, {"up": True})], config=config)
        r.cycle()["defaults"]["quiet"]["scenes"].append("camp")
        self.assertEqual(
            self.read_state()["defaults"],
            {
                "look": {},
                "display": {},
                "quiet": {"scenes": ["yard", "house"], "minutes": 4},
                "scenes": {},
                "economy": {},
            },
        )
        self.assertEqual(config.defaults["quiet"]["scenes"], ["yard", "house"])

    def test_a_failing_source_is_isolated(self):
        good = Fake("wan", "wan", self.config, {"up": True})
        bad = Fake("pi", "pi", self.config, {"up": True})
        bad.fail = SourceError("connection refused")
        boom = Fake("dns", "dns", self.config, {"up": True})
        boom.fail = ZeroDivisionError("x")
        with self.assertLogs("collector", level="ERROR"):
            self.runner([good, bad, boom]).cycle()
        state = self.read_state()
        self.assertEqual(state["facts"]["wan"], {"up": True})
        self.assertIsNone(state["facts"]["pi"])
        self.assertEqual(state["sources"]["pi"]["ok"], False)
        self.assertEqual(state["sources"]["pi"]["error"], "connection refused")
        self.assertEqual(state["sources"]["dns"]["error"], "internal error (ZeroDivisionError)")
        self.assertEqual(contract.validate(state), [])

    def test_a_slow_source_does_not_stall_the_poll(self):
        slow = Fake("wan", "wan", self.config, {"up": True})
        slow.delay = 3
        quick = Fake("pi", "pi", self.config, {"up": True})
        r = self.runner([slow, quick])
        r._deadline_s = lambda: 0.3
        started = time.monotonic()
        r.cycle()
        self.assertLess(time.monotonic() - started, 1)
        state = self.read_state()
        self.assertEqual(state["sources"]["wan"]["error"], "timed out")
        # A hung read must never keep the process alive at exit.
        self.assertTrue(r._inflight["wan"].thread.daemon)
        self.assertEqual(state["facts"]["pi"], {"up": True})
        # Still running at the next poll: it is not started a second time.
        self.clock.advance(5)
        r.cycle()
        self.assertEqual(
            self.read_state()["sources"]["wan"]["error"], "previous read still running"
        )
        self.assertEqual(slow.calls, 1)
        # A read given up on does not hold up later polls.
        r._deadline_s = lambda: 2.0
        started = time.monotonic()
        r.cycle()
        self.assertLess(time.monotonic() - started, 1)

    def test_a_read_that_outlasts_the_poll_carries_on_into_the_next(self):
        # Read every 30 s with polls every 10: the read may take 0.66 of 30 s, not of 10.
        config = self.interval_10()
        wan = Fake("wan", "wan", config, {"up": True}, every_s=30)
        r = self.runner([wan], config=config)
        r.cycle()  # 0 s: the first read
        wan.delay = 0.5
        wan.facts = {"up": False}
        r._deadline_s = lambda: 0.1  # so the limit for this source is 0.3 s
        self.clock.advance(30)
        r.cycle()  # 30 s: the second read has not finished, the first reading stands
        state = self.read_state()
        self.assertEqual(state["facts"]["wan"], {"up": True})
        self.assertEqual(state["sources"]["wan"]["at"], "2026-01-15T21:00:00Z")
        r._deadline_s = lambda: 1.0  # the poll now waits long enough for it
        self.clock.advance(10)
        r.cycle()  # 40 s: it finishes and counts as read at 30 s
        state = self.read_state()
        self.assertEqual(state["facts"]["wan"], {"up": False})
        self.assertEqual(
            state["sources"]["wan"], {"ok": True, "at": "2026-01-15T21:00:30Z", "error": ""}
        )
        self.assertEqual(wan.calls, 2)

    def test_the_first_read_still_running_has_a_status(self):
        slow = Fake("wan", "wan", self.config, {"up": True})
        slow.delay = 0.5
        r = self.runner([slow])
        r._deadline_s = lambda: 0.1
        r._limit_s = lambda source: 5.0
        r.cycle()
        state = self.read_state()
        self.assertEqual(
            state["sources"]["wan"],
            {"ok": False, "at": "2026-01-15T21:00:00Z", "error": "first read still running"},
        )
        self.assertIsNone(state["facts"]["wan"])
        self.assertEqual(contract.validate(state), [])

    # Pace ----------------------------------------------------------------------------------

    def interval_10(self):
        return make_config(
            {"collector": {"output_dir": self.out, "state_dir": self.var, "interval_s": 10}}
        )

    def test_a_slow_paced_source_is_read_once_in_three_polls(self):
        config = self.interval_10()
        ad = Fake("adblock", "adblock", config, {"blocked_today": 1}, every_s=30)
        host = Fake("host", "host", config, {"cpu_pct": 1.0}, every_s=10)
        r = self.runner([ad, host], config=config)
        r.cycle()  # 0 s: both read; the first sight records and raises nothing
        ad.events = [{"type": "ad_blocked", "count": 2, "text": ""}]
        ad.facts = {"blocked_today": 7}
        seen = []
        for _ in range(3):  # 10, 20, 30 s
            self.clock.advance(10)
            r.cycle()
            state = self.read_state()
            seen.append(
                (
                    state["generated_at"][-3:-1],
                    ad.calls,
                    host.calls,
                    state["facts"]["adblock"]["blocked_today"],
                    state["sources"]["adblock"]["at"][-3:-1],
                    [e["seq"] for e in state["events"]],
                )
            )
        self.assertEqual(
            seen,
            [
                # At 10 and 20 s the adblock reading of 0 s stands, keeps its time and raises
                # nothing; the host is read at every poll.
                ("10", 1, 2, 1, "00", []),
                ("20", 1, 3, 1, "00", []),
                # At 30 s it is read again, and only that read is observed.
                ("30", 2, 4, 7, "30", [1]),
            ],
        )

    def test_a_reused_reading_is_not_observed(self):
        config = self.interval_10()
        ad = Fake("adblock", "adblock", config, {"blocked_today": 1}, every_s=30)
        observed = []
        orig = ad.observe
        ad.observe = lambda reading, memory, now: observed.append(now) or orig(reading, memory, now)
        r = self.runner([ad], config=config)
        for _ in range(7):  # 0 .. 60 s
            r.cycle()
            self.clock.advance(10)
        self.assertEqual([t.second for t in observed], [0, 30, 0])
        self.assertEqual(ad.calls, 3)

    def test_a_failed_read_is_retried_at_the_sources_pace(self):
        config = self.interval_10()
        pi = Fake("pi", "pi", config, {"up": True}, every_s=30)
        pi.fail = SourceError("no route")
        r = self.runner([pi], config=config)
        for _ in range(3):  # 0, 10, 20 s
            r.cycle()
            state = self.read_state()
            self.assertEqual(
                state["sources"]["pi"],
                {"ok": False, "at": "2026-01-15T21:00:00Z", "error": "no route"},
            )
            self.assertIsNone(state["facts"]["pi"])
            self.clock.advance(10)
        self.assertEqual(pi.calls, 1)
        pi.fail = None
        r.cycle()  # 30 s
        self.assertEqual(pi.calls, 2)
        self.assertEqual(self.read_state()["facts"]["pi"], {"up": True})

    def test_a_source_holds_a_reading_while_it_has_no_fresh_one(self):
        # Source.held: shown whenever there is no fresh reading, with the status saying why, and
        # never observed. Every source but the weather holds none.
        config = self.interval_10()
        wan = Fake("wan", "wan", config, {"up": True}, every_s=30)
        observed = []
        wan.observe = lambda reading, memory, now: observed.append(reading.facts) or []
        wan.held = lambda memory, now: Reading({"up": False}) if memory.get("kept") else None
        memory = Memory(self.var)
        r = self.runner([wan], memory=memory, config=config)
        wan.fail = SourceError("no route")
        r.cycle()
        self.assertIsNone(self.read_state()["facts"]["wan"], "nothing kept, nothing held")
        memory.data["sources"]["wan"] = {"kept": True}
        for _ in range(2):  # the failed read, then that read's status standing
            r.cycle()
            state = self.read_state()
            self.assertEqual(state["facts"]["wan"], {"up": False})
            self.assertEqual(state["sources"]["wan"]["error"], "no route")
            self.clock.advance(10)
        wan.fail = AuthError("HTTP 401: credentials refused")
        self.clock.advance(10)
        r.cycle()
        state = self.read_state()
        self.assertIn("paused until", state["sources"]["wan"]["error"])
        self.assertEqual(state["facts"]["wan"], {"up": False})
        self.assertEqual(observed, [], "a held reading is never observed")
        self.assertIsNone(Fake("dns", "dns", config, {"up": True}).held({"kept": True}, None))

    def test_a_source_with_an_offset_is_read_later_by_a_draw_made_at_each_read(self):
        config = self.interval_10()
        wan = Fake("wan", "wan", config, {"up": True}, every_s=30)
        wan.jitter_s = 25.0
        r = self.runner([wan], config=config)
        draws = iter([25.0, 0.0, 0.0])
        r._rng = mock.Mock(uniform=lambda low, high: (low, high) == (0.0, 25.0) and next(draws))
        r.cycle()  # 0 s: read, and 25 s drawn for the next
        for _ in range(5):  # 10 to 50 s
            self.clock.advance(10)
            r.cycle()
        self.assertEqual(wan.calls, 1)
        self.clock.advance(10)  # 60 s: past 30 and 25; 0 drawn for the next
        r.cycle()
        self.assertEqual(wan.calls, 2)
        self.clock.advance(30)  # 90 s
        r.cycle()
        self.assertEqual(wan.calls, 3)
        # With none, nothing is drawn.
        dns = Fake("dns", "dns", config, {"up": True}, every_s=30)
        r = self.runner([dns], config=config)
        r._rng = mock.Mock(uniform=mock.Mock(side_effect=AssertionError("drawn")))
        r.cycle()
        self.clock.advance(30)
        r.cycle()
        self.assertEqual(dns.calls, 2)

    def test_a_pace_below_the_interval_means_every_poll(self):
        config = self.interval_10()
        ssh = Fake("ssh", "ssh", config, {"count": 0, "sources": []}, every_s=3)
        r = self.runner([ssh], config=config)
        for _ in range(4):
            r.cycle()
            self.clock.advance(10)
        self.assertEqual(ssh.calls, 4)

    def test_a_poll_a_little_early_still_reads_a_source_that_is_due(self):
        config = self.interval_10()
        wan = Fake("wan", "wan", config, {"up": True}, every_s=30)
        r = self.runner([wan], config=config)
        r.cycle()
        self.clock.advance(29.995)
        r.cycle()
        self.assertEqual(wan.calls, 2)

    def test_failed_checks_count_fresh_reads_only(self):
        config = self.interval_10()
        wan = Fake("wan", "wan", config, {"up": False}, every_s=30)
        r = self.runner([wan], config=config)
        raised = []
        for _ in range(4):  # 0, 10, 20, 30 s
            r.cycle()
            raised.append([c["id"] for c in self.read_state()["conditions"]])
            self.clock.advance(10)
        # Two failed checks are the reads at 0 and 30 s, not the polls at 0 and 10 s.
        self.assertEqual(raised, [[], [], [], ["wan_down"]])
        self.assertEqual(wan.calls, 2)

    def test_auth_error_pauses_the_source_and_survives_a_restart(self):
        ad = Fake("adblock", "adblock", self.config, {"blocked_today": 1})
        ad.fail = AuthError("HTTP 401: credentials refused")
        r = self.runner([ad])
        r.cycle()
        self.assertEqual(ad.calls, 1)
        err = self.read_state()["sources"]["adblock"]["error"]
        self.assertIn("HTTP 401", err)
        self.assertIn("paused until 21:20", err)
        for _ in range(3):
            self.clock.advance(300)  # 15 minutes in all
            r.cycle()
        self.assertEqual(ad.calls, 1)
        self.assertIn("paused until 21:20", self.read_state()["sources"]["adblock"]["error"])
        # A restart does not reset the pause.
        r2 = self.runner([ad], Memory(self.var))
        r2.memory.load()
        self.clock.advance(240)  # 19 minutes
        r2.cycle()
        self.assertEqual(ad.calls, 1)
        self.assertFalse(self.read_state()["sources"]["adblock"]["ok"])
        ad.fail = None
        self.clock.advance(61)  # past 20 minutes
        r2.cycle()
        self.assertEqual(ad.calls, 2)
        self.assertTrue(self.read_state()["sources"]["adblock"]["ok"])

    def test_events_get_rising_seq_that_persists(self):
        src = Fake("adblock", "adblock", self.config, {"blocked_today": 5})
        r = self.runner([src])
        r.cycle()  # first start: records, no events
        self.assertEqual(self.read_state()["events"], [])
        src.events = [{"type": "ad_blocked", "count": 3, "text": "ignored"}]
        r.cycle()
        ev = self.read_state()["events"]
        self.assertEqual(
            [(e["seq"], e["type"], e["count"], e["text"]) for e in ev], [(1, "ad_blocked", 3, "")]
        )
        # Restart: seq continues and old events are kept.
        m = Memory(self.var)
        m.load()
        r2 = self.runner([src], m)
        src.events = [{"type": "import", "count": 1, "text": "IMPORTED · " + "x" * 80}]
        r2.cycle()
        ev = self.read_state()["events"]
        self.assertEqual([e["seq"] for e in ev], [1, 2])
        self.assertEqual(len(ev[1]["text"]), 44)
        self.assertTrue(ev[1]["text"].endswith("…"))

    def test_only_the_last_twenty_events_are_kept(self):
        src = Fake("security", "security", self.config, {"bans_24h": 0, "attack": False})
        r = self.runner([src])
        r.cycle()
        src.events = [
            {"type": "ip_banned", "count": 1, "text": f"BANNED 192.0.2.{i}"} for i in range(25)
        ]
        r.cycle()
        ev = self.read_state()["events"]
        self.assertEqual(len(ev), 20)
        self.assertEqual(ev[0]["seq"], 6)
        self.assertEqual(ev[-1]["seq"], 25)
        self.assertEqual(contract.validate(self.read_state()), [])

    def test_secret_values_never_reach_the_file(self):
        bad = Fake("adblock", "adblock", self.config)
        bad.fail = SourceError("login s3cret-example failed")
        self.runner([bad]).cycle()
        with open(os.path.join(self.out, "state.json"), encoding="utf-8") as fh:
            raw = fh.read()
        self.assertNotIn("s3cret-example", raw)
        self.assertIn("***", raw)

    def test_an_internal_error_is_logged_scrubbed_as_written_and_percent_encoded(self):
        # The secret is "s3cret-example" (make_config); a space would be "+" or "%20" in a query.
        boom = Fake("adblock", "adblock", self.config)
        boom.fail = RuntimeError("GET /x?key=s3cret-example")
        with self.assertLogs("collector", level="ERROR") as said:
            self.runner([boom]).cycle()
        text = "\n".join(said.output)
        self.assertIn("RuntimeError", text)
        self.assertNotIn("s3cret-example", text)
        self.assertIn("key=***", text)
        forms = scrub_forms(["a b/c"])
        self.assertEqual(forms, ["a%20b%2Fc", "a+b%2Fc", "a b/c"])

    def test_a_reply_sent_a_byte_at_a_time_is_cut_at_the_timeout(self):
        # Each byte arrives well within the socket's timeout, so only a deadline on the whole
        # request ends it.
        listener = socket.socket()
        listener.bind(("127.0.0.1", 0))
        listener.listen(1)
        self.addCleanup(listener.close)

        def drip():
            conn, _ = listener.accept()
            with conn:
                conn.recv(4096)
                conn.sendall(b"HTTP/1.1 200 OK\r\nContent-Length: 1000\r\n\r\n")
                for _ in range(1000):
                    try:
                        conn.sendall(b"x")
                    except OSError:
                        return
                    time.sleep(0.2)

        threading.Thread(target=drip, daemon=True).start()
        started = time.monotonic()
        with self.assertRaises(SourceError) as caught:
            net.fetch(f"http://127.0.0.1:{listener.getsockname()[1]}/", 1.0)
        self.assertEqual(str(caught.exception), "timed out")
        self.assertLess(time.monotonic() - started, 2.0)

    def test_an_address_http_client_refuses_fails_without_quoting_it(self):
        with self.assertRaises(SourceError) as caught:
            net.fetch("http://127.0.0.1:9/x y?apikey=s3cret-example", 1.0)
        self.assertNotIn("s3cret", str(caught.exception))
        self.assertEqual(str(caught.exception), "not a valid HTTP exchange (InvalidURL)")

    def test_quiet_line(self):
        containers = Fake(
            "containers",
            "containers",
            self.config,
            {"total": 29, "running": 29, "unhealthy": [], "restarting": [], "failed": []},
        )
        orig = containers.fetch
        containers.fetch = lambda now: Reading(orig(now).facts, {"bad": {}})
        adblock = Fake("adblock", "adblock", self.config, {"blocked_today": 4812})
        self.runner([containers, adblock]).cycle()
        self.assertEqual(self.read_state()["quiet_line"], "ALL QUIET · 29 up · 4,812 ads blocked")

    def test_quiet_line_shortens_a_count_that_does_not_fit(self):
        r = self.runner([])
        backup = Reading({"last_ok": "2026-01-15T03:12:00Z", "age_h": 1.0})

        def line(up, n):
            readings = {
                "containers": Reading({"running": up}),
                "backup": backup,
                "adblock": Reading({"blocked_today": n}),
            }
            return r.quiet_line(readings)

        self.assertEqual(line(29, 4812), "ALL QUIET · backup 03:12 · 29 up · 4,812 ads blocked")
        self.assertEqual(line(29, 11283), "ALL QUIET · backup 03:12 · 29 up · 11.3k ads blocked")
        self.assertEqual(line(100, 11283), "ALL QUIET · backup 03:12 · 100 up · 11.3k blocked")
        self.assertEqual(line(100, 1355686), "ALL QUIET · backup 03:12 · 100 up · 1.4M ads blocked")

    def quiet(self, readings, config=None):
        r = self.runner([], config=config)
        return r.quiet_parts(readings), r.quiet_line(readings)

    def test_quiet_parts_carry_every_part_formatted_as_the_line_has_it(self):
        parts, line = self.quiet(
            {
                "containers": Reading({"running": 29}),
                "backup": Reading({"last_ok": "2026-01-15T03:12:00Z", "age_h": 1.0}),
                "adblock": Reading({"blocked_today": 4812}),
            }
        )
        self.assertEqual(
            parts,
            [
                {"k": "quiet"},
                {"k": "backup", "at": "03:12"},
                {"k": "up", "n": "29"},
                {"k": "ads", "n": "4,812", "short": "4,812"},
            ],
        )
        self.assertEqual(line, "ALL QUIET · backup 03:12 · 29 up · 4,812 ads blocked")

    def shown(self, *texts):
        """The sources of [[sources.json]] that show a reading, each with the text it shows."""
        out = []
        for i, said in enumerate(texts):
            source = Fake(f"json:r{i}", None, self.config)
            source.settings["show"] = "{value}"
            source.reading = Reading(None, {"shown": said})
            out.append(source)
        return out

    def test_rain_on_the_way_and_the_readings_take_their_places(self):
        backup = Reading({"last_ok": "2026-01-15T03:12:00Z", "age_h": 1.0})

        def quiet(rain, *texts):
            sources = self.shown(*texts)
            # An entry that shows nothing, or whose read found nothing to show, has no part.
            quiet_check = Fake("json:raid", None, self.config)
            sources.insert(1, quiet_check)
            readings = {s.name: s.reading for s in sources if hasattr(s, "reading")}
            readings["json:raid"] = Reading(None, {"holds": False, "value": "clean"})
            if rain is not None:
                what, at = rain
                weather = {"at": "2026-01-15T13:00:00Z", "rain": {"what": what, "at": at}}
                readings["weather"] = Reading(weather)
            readings.update(
                containers=Reading({"running": 29}),
                backup=backup,
                adblock=Reading({"blocked_today": 4812}),
            )
            r = self.runner(sources)
            return r.quiet_parts(readings), r.quiet_line(readings)

        tail = [
            {"k": "backup", "at": "03:12"},
            {"k": "up", "n": "29"},
            {"k": "ads", "n": "4,812", "short": "4,812"},
        ]
        for rain, texts, parts, line in (
            (("rain", "2026-01-15T18:00:00Z"), (), [{"k": "rain", "at": "18:00"}],
             "ALL QUIET · RAIN 18:00 · backup 03:12 · 29 up"),
            (("rain", "2026-01-15T14:00:00Z"), ("212W",), [{"k": "rain", "at": "14:00"},
             {"k": "reading", "text": "212W"}],
             "ALL QUIET · RAIN 14:00 · 212W · backup 03:12 · 29 up"),
            (None, ("212W", "68% tank"), [{"k": "reading", "text": "212W"},
             {"k": "reading", "text": "68% tank"}],
             "ALL QUIET · 212W · 68% tank · backup 03:12 · 29 up"),
            (("snow", "2026-01-15T16:00:00Z"), ("212W", "68% tank"), [{"k": "snow", "at": "16:00"},
             {"k": "reading", "text": "212W"}, {"k": "reading", "text": "68% tank"}],
             "ALL QUIET · SNOW 16:00 · 212W · 68% tank"),
            (("sleet", "2026-01-15T07:00:00Z"), (None,), [{"k": "sleet", "at": "07:00"}],
             "ALL QUIET · SLEET 07:00 · backup 03:12 · 29 up"),
        ):  # fmt: skip
            with self.subTest(line=line):
                got_parts, got_line = quiet(rain, *texts)
                self.assertEqual(got_parts, [{"k": "quiet"}, *parts, *tail])
                self.assertEqual(got_line, line)
                self.assertLessEqual(len(got_line), text.QUIET_LINE_MAX)
        # The hour is the collector's.
        tokyo = make_config(
            {"collector": {"output_dir": self.out, "state_dir": self.var, "timezone": "Asia/Tokyo"}}
        )
        weather = Reading({"rain": {"what": "rain", "at": "2026-01-15T09:00:00Z"}})
        r = self.runner([], config=tokyo)
        self.assertEqual(r.quiet_parts({"weather": weather})[1], {"k": "rain", "at": "18:00"})

    def test_rain_on_the_way_moves_on_with_the_clock_between_reads(self):
        # A reading at 22:30 that is not read again: rain falling now, and snow after midnight.
        facts = {
            "at": "2026-01-15T22:30:00Z", "now": "rain", "wind": "calm", "code": 61,
            "wind_kmh": 4, "sun": [{"rise": None, "set": None}], "temp_c": 3.5, "rain": None,
        }  # fmt: skip
        wet = [[1768514400, "rain"], [1768521600, "snow"]]  # 22:00, and 00:00 the next day
        weather = Fake("weather", "weather", self.config, every_s=86_400)
        reads = []

        def fetch(now):
            reads.append(now)
            return Reading(dict(facts), {"wet": wet})

        weather.fetch = fetch
        start = self.clock.now.replace(hour=22, minute=30)
        r = self.runner([weather])
        seen = []
        for minutes in (0, 29, 30, 89, 90, 120, 121):
            self.clock.now = start + dt.timedelta(minutes=minutes)
            state = r.cycle()
            self.assertEqual(contract.validate(state), [])
            rain = state["facts"]["weather"]["rain"]
            parts = [p for p in state["quiet_parts"] if p["k"] in contract.RAIN_KINDS]
            seen.append((rain and (rain["what"], rain["at"]), parts))
        rain_now = (("rain", "2026-01-15T22:00:00Z"), [{"k": "rain", "at": "22:00"}])
        snow = (("snow", "2026-01-16T00:00:00Z"), [{"k": "snow", "at": "00:00"}])
        self.assertEqual(len(reads), 1, "read once, and the reading used again at every poll")
        self.assertEqual(
            seen,
            [
                rain_now,  # 22:30, raining in the hour from 22:00
                rain_now,  # 22:59
                (None, []),  # 23:00: the snow falls tomorrow
                (None, []),  # 23:59
                snow,  # 00:00, a new day
                snow,  # 00:30, the reading two hours old
                (None, []),  # 00:31, stale
            ],
        )

    def test_the_seasons_change_at_the_first_poll_after_local_midnight(self):
        # Midnight on 1 December in Tokyo is 15:00 UTC on 30 November, whose day in UTC has nine
        # hours to run; polls every 10 seconds from 14:59:40 UTC.
        midwinter = [{"id": "midwinter", "from": "2026-12-01", "to": "2027-01-01"}]
        for zone, want in (("Asia/Tokyo", [[], [], midwinter, midwinter]), ("UTC", [[]] * 4)):
            with self.subTest(zone=zone):
                config = make_config(
                    {"collector": {"output_dir": self.out, "state_dir": self.var, "timezone": zone}}
                )
                self.clock.now = dt.datetime(2026, 11, 30, 14, 59, 40, tzinfo=dt.UTC)
                r = self.runner([], config=config)
                seen = []
                for _ in range(4):
                    state = r.cycle()
                    self.assertEqual(contract.validate(state), [])
                    self.assertEqual(self.read_state()["seasons"], state["seasons"], "written")
                    seen.append(state["seasons"])
                    self.clock.advance(10)
                self.assertEqual(seen, want)

    def household(self, **dates) -> None:
        """Writes the bundled server's settings.json with these dates, a new file each time."""
        self.server = os.path.join(self.tmp.name, "server")
        os.makedirs(self.server, exist_ok=True)
        path = os.path.join(self.server, shop.SETTINGS_FILE)
        with open(path + ".new", "w", encoding="utf-8") as fh:
            json.dump({"v": 1, "dates": dates}, fh)
        os.replace(path + ".new", path)

    def kept(self, server: str | None, config=None, memory=None) -> Runner:
        r = self.runner([], memory, config)
        r.realm = shop.Keeper(self.var, self.out, server, catalogue=CAT)
        return r

    def test_a_change_to_the_households_dates_shows_at_the_next_poll_with_the_realm_off(self):
        # The clock's day is 15 January 2026. No name is in the log or in any other day's file.
        ada = {
            "id": "household",
            "from": "2026-01-15",
            "to": "2026-01-15",
            "name": "Ada's birthday",
        }
        listed = [{"name": "Moving-in day", "day": "01-16"}, {"name": ada["name"], "day": "01-15"}]
        off = make_config(
            {
                "collector": {"output_dir": self.out, "state_dir": self.var},
                "realm": {"enabled": False},
            }
        )
        self.household()
        r = self.kept(self.server, off)
        with self.assertLogs("collector", "DEBUG") as said:
            seen = [r.cycle()["seasons"]]
            for dates in (listed, [{**listed[1], "on": False}], [*listed, {"name": "Bad"}], []):
                self.household(list=dates)
                self.clock.advance(10)
                state = r.cycle()
                self.assertEqual(contract.validate(state), [])
                self.assertEqual(self.read_state()["seasons"], state["seasons"])
                self.assertNotIn("Moving-in", json.dumps(state))
                seen.append(state["seasons"])
            # a file that cannot be read gives no dates, and one line
            with open(os.path.join(self.server, shop.SETTINGS_FILE), "w") as fh:
                fh.write('{"v": 1, "dates": {"list": [{"name": "Ada\'s birthday"')
            for _ in range(2):
                self.clock.advance(10)
                seen.append(r.cycle()["seasons"])
        self.assertEqual(seen, [[], [ada], [], [ada], [], [], []])
        self.assertNotIn("Ada", "\n".join(said.output))
        self.assertEqual(len([line for line in said.output if "settings.json not read" in line]), 1)
        # the next local day has the other date alone
        self.household(list=listed)
        self.clock.advance(86400)
        self.assertEqual([s["name"] for s in r.cycle()["seasons"]], ["Moving-in day"])

    def test_the_anniversary_follows_the_memory_file_or_the_households_own_day(self):
        with open(os.path.join(self.var, "memory.json"), "w", encoding="utf-8") as fh:
            json.dump({"seq": 4, "first_day": "2024-01-15"}, fh)

        def on(server):
            memory = Memory(self.var)
            memory.load()
            return [s["id"] for s in self.kept(server, memory=memory).cycle()["seasons"]]

        # with no server folder, or an empty one, the collector's own record
        self.assertEqual(on(None), ["anniversary"])
        self.assertEqual(on(os.path.join(self.tmp.name, "none")), ["anniversary"])
        for since, want in (
            ("2023-01-15", ["anniversary"]),
            ("2023-01-16", []),
            ("2026-01-15", []),  # today, the first day itself
            ("2027-01-15", []),  # still to come
            ("not a day", ["anniversary"]),
        ):
            with self.subTest(since=since):
                self.household(since=since)
                self.assertEqual(on(self.server), want)
        with open(os.path.join(self.var, "memory.json"), encoding="utf-8") as fh:
            self.assertEqual(json.load(fh)["first_day"], "2024-01-15", "never changed")

    def test_the_hemisphere_is_the_weathers_latitude_with_the_source_on_or_off(self):
        self.clock.now = dt.datetime(2026, 4, 10, 12, 0, tzinfo=dt.UTC)
        north, south = ["blossom"], ["harvest"]
        for weather, want in (
            (None, north),
            ({"enabled": False}, north),
            ({"latitude": 0, "longitude": 0}, north),
            ({"latitude": -0.01, "longitude": 0}, south),
            ({"enabled": False, "latitude": -33.46}, south),
            ({"enabled": False, "latitude": -133.46}, north),
        ):
            with self.subTest(weather=weather):
                sources = {"weather": weather} if weather is not None else {}
                config = make_config(
                    {
                        "collector": {"output_dir": self.out, "state_dir": self.var},
                        "sources": sources,
                    }
                )
                with self.assertNoLogs("collector", "DEBUG"):
                    state = self.runner([], config=config).cycle()
                self.assertEqual([s["id"] for s in state["seasons"]], want)
                # the calendar alone has the latitude
                with open(os.path.join(self.out, "state.json"), encoding="utf-8") as fh:
                    self.assertNotRegex(fh.read(), r"latitude|33\.4|0\.01")
                self.assertNotIn("33.46", repr(config))

    def test_quiet_parts_leave_out_the_readings_that_are_missing(self):
        self.assertEqual(self.quiet({}), ([{"k": "quiet"}], "ALL QUIET"))
        self.assertEqual(
            self.quiet({"adblock": Reading({"blocked_today": 11283})}),
            (
                [{"k": "quiet"}, {"k": "ads", "n": "11,283", "short": "11.3k"}],
                "ALL QUIET · 11,283 ads blocked",
            ),
        )
        self.assertEqual(
            self.quiet({"containers": Reading({"running": 0})}),
            ([{"k": "quiet"}, {"k": "up", "n": "0"}], "ALL QUIET · 0 up"),
        )

    def test_a_backup_with_no_completion_known_has_no_part(self):
        parts, line = self.quiet(
            {
                "containers": Reading({"running": 29}),
                "backup": Reading({"last_ok": None, "age_h": None}),
            }
        )
        self.assertEqual(parts, [{"k": "quiet"}, {"k": "up", "n": "29"}])
        self.assertEqual(line, "ALL QUIET · 29 up")

    def test_the_backup_part_is_in_the_collectors_time_zone(self):
        config = make_config(
            {"collector": {"output_dir": self.out, "state_dir": self.var, "timezone": "Asia/Tokyo"}}
        )
        parts, line = self.quiet(
            {"backup": Reading({"last_ok": "2026-01-15T03:12:00Z", "age_h": 1.0})}, config
        )
        self.assertEqual(parts, [{"k": "quiet"}, {"k": "backup", "at": "12:12"}])
        self.assertEqual(line, "ALL QUIET · backup 12:12")

    def test_the_ads_part_stays_when_the_line_shortens_or_drops_it(self):
        backup = Reading({"last_ok": "2026-01-15T03:12:00Z", "age_h": 1.0})
        shortened, line = self.quiet(
            {
                "containers": Reading({"running": 100}),
                "backup": backup,
                "adblock": Reading({"blocked_today": 11283}),
            }
        )
        self.assertEqual(line, "ALL QUIET · backup 03:12 · 100 up · 11.3k blocked")
        self.assertEqual(shortened[-1], {"k": "ads", "n": "11,283", "short": "11.3k"})
        dropped, line = self.quiet(
            {
                "containers": Reading({"running": 10**12}),
                "backup": backup,
                "adblock": Reading({"blocked_today": 1355686}),
            }
        )
        self.assertEqual(line, "ALL QUIET · backup 03:12 · 1000000000000 up")
        self.assertEqual(
            dropped,
            [
                {"k": "quiet"},
                {"k": "backup", "at": "03:12"},
                {"k": "up", "n": "1000000000000"},
                {"k": "ads", "n": "1,355,686", "short": "1.4M"},
            ],
        )

    def test_the_quiet_line_is_what_it_was_before_the_parts(self):
        def before(readings):
            # The quiet line as it was built before it was built from its parts, with the backup
            # ahead of the containers as it has been since the readings.
            parts = ["ALL QUIET"]
            backup = readings.get("backup")
            if backup is not None and backup.facts["last_ok"]:
                when = text.parse_iso(backup.facts["last_ok"]).astimezone(self.config.tz)
                parts.append(f"backup {when:%H:%M}")
            containers = readings.get("containers")
            if containers is not None:
                parts.append(f"{containers.facts['running']} up")
            adblock = readings.get("adblock")
            if adblock is not None:
                n = adblock.facts["blocked_today"]
                for part in (
                    f"{text.count(n)} ads blocked",
                    f"{text.short_count(n)} ads blocked",
                    f"{text.short_count(n)} blocked",
                ):
                    if len(text.SEP.join([*parts, part])) <= text.QUIET_LINE_MAX:
                        parts.append(part)
                        break
            return text.join_fitting(parts, text.QUIET_LINE_MAX)

        r = self.runner([])
        backups = [None, {"last_ok": None}, {"last_ok": "2026-01-15T03:12:00Z"}]
        for up in (None, 0, 9, 29, 100, 12345, 10**8, 10**12, 10**40):
            for backup in backups:
                for n in (None, 0, 999, 4812, 11283, 99999, 240000, 1355686, 10**9, 10**15):
                    readings = {}
                    if up is not None:
                        readings["containers"] = Reading({"running": up})
                    if backup is not None:
                        readings["backup"] = Reading(dict(backup))
                    if n is not None:
                        readings["adblock"] = Reading({"blocked_today": n})
                    self.assertEqual(r.quiet_line(readings), before(readings), (up, backup, n))

    def test_the_file_carries_the_quiet_parts(self):
        adblock = Fake("adblock", "adblock", self.config, {"blocked_today": 4812})
        self.runner([adblock]).cycle()
        state = self.read_state()
        self.assertEqual(
            state["quiet_parts"], [{"k": "quiet"}, {"k": "ads", "n": "4,812", "short": "4,812"}]
        )
        self.assertEqual(state["quiet_line"], "ALL QUIET · 4,812 ads blocked")
        self.assertEqual(contract.validate(state), [])

    def events_written(self, found):
        src = Fake("security", "security", self.config, {"bans_24h": 0, "attack": False})
        r = self.runner([src])
        r.cycle()
        src.events = found
        r.cycle()
        state = self.read_state()
        self.assertEqual(contract.validate(state), [])
        return state["events"]

    def test_events_carry_their_parts_beside_the_text(self):
        events = self.events_written(
            [
                {
                    "type": "ip_banned",
                    "count": 1,
                    "text": "BANNED 198.51.100.9 · sshd",
                    "parts": {"addr": "198.51.100.9", "jail": "sshd"},
                },
                {
                    "type": "ip_banned",
                    "count": 1,
                    "text": "BANNED 198.51.100.10",
                    "parts": {"addr": "198.51.100.10"},
                },
                {
                    "type": "import",
                    "count": 1,
                    "text": "IMPORTED · A Film (2024)",
                    "parts": {"title": "A Film (2024)"},
                },
                {
                    "type": "backup_done",
                    "count": 1,
                    "text": "BACKUP DONE 03:12",
                    "parts": {"at": "03:12"},
                },
                {"type": "ad_blocked", "count": 2, "text": ""},
            ]
        )
        self.assertEqual(
            [(e["type"], e["text"], e.get("parts")) for e in events],
            [
                (
                    "ip_banned",
                    "BANNED 198.51.100.9 · sshd",
                    {"addr": "198.51.100.9", "jail": "sshd"},
                ),
                ("ip_banned", "BANNED 198.51.100.10", {"addr": "198.51.100.10"}),
                ("import", "IMPORTED · A Film (2024)", {"title": "A Film (2024)"}),
                ("backup_done", "BACKUP DONE 03:12", {"at": "03:12"}),
                ("ad_blocked", "", None),
            ],
        )

    def test_a_part_is_cleaned_and_capped_as_the_caption_is(self):
        title = "The  Gull\tLedger\n" + "x" * 60
        [event] = self.events_written(
            [
                {
                    "type": "import",
                    "count": 1,
                    "text": f"IMPORTED · {title}",
                    "parts": {"title": title},
                }
            ]
        )
        # The caption is as it always was; the part is cleaned by the same rule.
        self.assertEqual(event["text"], text.event_text(f"IMPORTED · {title}"))
        self.assertEqual(event["text"], "IMPORTED · The Gull Ledger " + "x" * 16 + "…")
        self.assertEqual(event["parts"], {"title": "The Gull Ledger " + "x" * 27 + "…"})
        self.assertEqual(len(event["parts"]["title"]), text.EVENT_TEXT_MAX)

    def test_parts_that_clean_to_nothing_are_left_out(self):
        events = self.events_written(
            [
                # A jail of spaces alone: the address stays.
                {
                    "type": "ip_banned",
                    "count": 1,
                    "text": "BANNED 198.51.100.9 ·  ",
                    "parts": {"addr": "198.51.100.9", "jail": "  "},
                },
                # An import with no title: no parts at all, and the page words it from text.
                {"type": "import", "count": 1, "text": "IMPORTED · ", "parts": {"title": ""}},
                # Names a type does not have, and parts on a type that has none.
                {
                    "type": "backup_done",
                    "count": 1,
                    "text": "BACKUP DONE 03:12",
                    "parts": {"at": "03:12", "where": "offsite"},
                },
                {"type": "ad_blocked", "count": 1, "text": "", "parts": {"n": "3"}},
            ]
        )
        self.assertEqual(
            [(e["text"], e.get("parts")) for e in events],
            [
                ("BANNED 198.51.100.9 ·", {"addr": "198.51.100.9"}),
                ("IMPORTED ·", None),
                ("BACKUP DONE 03:12", {"at": "03:12"}),
                ("", None),
            ],
        )

    def test_attack_fact_follows_the_condition(self):
        sec = Fake(
            "security",
            "security",
            self.config,
            {"bans_24h": 40, "attack": False},
        )
        orig = sec.fetch

        def fetch(now):
            r = orig(now)
            r.data = {
                "bans_in_window": 9,
                "jail_ban": False,
                "last_ban": {"ip": "203.0.113.5", "jail": "caddy", "time": None},
            }
            return r

        sec.fetch = fetch
        self.runner([sec]).cycle()
        state = self.read_state()
        self.assertTrue(state["facts"]["security"]["attack"])
        self.assertEqual(state["conditions"][0]["id"], "attack")


class CloseTest(unittest.TestCase):
    """A source's close(): when it is replaced or taken away, and when the collector stops."""

    class Closing(Fake):
        def __init__(self, *args, **kwargs):
            super().__init__(*args, **kwargs)
            self.closed = threading.Event()

        def close(self):
            self.closed.set()

    def test_a_source_replaced_or_taken_away_is_closed_and_one_kept_is_not(self):
        config = make_config({})
        kept, changed, gone = (CloseTest.Closing(n, None, config) for n in ("a", "b", "c"))
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        runner = Runner(config, Memory(tmp.name), sources=[kept, changed, gone])
        again = CloseTest.Closing("a", None, config)
        other = CloseTest.Closing("b", None, config, every_s=60)
        runner.reconfigure(config, [again, other])
        self.assertTrue(changed.closed.wait(5))
        self.assertTrue(gone.closed.wait(5))
        self.assertFalse(kept.closed.is_set())
        self.assertEqual([s for s in runner.sources], [kept, other])
        runner.close()
        self.assertTrue(kept.closed.is_set())
        self.assertTrue(other.closed.is_set())
        self.assertFalse(again.closed.is_set())


class DevicesRunnerTest(unittest.TestCase):
    """Devices through the whole poll, against local sockets."""

    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.out = os.path.join(self.tmp.name, "out")
        self.var = os.path.join(self.tmp.name, "var")
        os.mkdir(self.out)
        os.mkdir(self.var)
        self.clock = Clock()
        self.open = listener(64)
        self.addCleanup(self.open.close)
        hung, fillers = unanswering()
        self.addCleanup(hung.close)
        for f in fillers:
            self.addCleanup(f.close)
        self.hung = hung.getsockname()[1]

    def runner(self, raw):
        raw = {
            **raw,
            "collector": {
                "output_dir": self.out,
                "state_dir": self.var,
                **raw.get("collector", {}),
            },
        }
        return Runner(make_config(raw), Memory(self.var), clock=self.clock)

    def read_state(self):
        with open(os.path.join(self.out, "state.json"), encoding="utf-8") as fh:
            return json.load(fh)

    def test_twenty_devices_with_five_that_hang_fit_the_poll(self):
        devices = [
            {
                "name": f"Box {i:02d}",
                "kind": "machine",
                "host": "127.0.0.1",
                "port": self.hung if i % 4 == 3 else self.open.getsockname()[1],
                "every_s": 10,
                "down_after_s": 10,
            }
            for i in range(20)
        ]
        # Polls every 5 s, waiting at most 3.3 s; each check gives up after 1 s.
        r = self.runner({"collector": {"interval_s": 5, "http_timeout_s": 1.0}, "device": devices})
        for poll in range(3):  # 0, 10, 20 s
            started = time.monotonic()
            state = r.cycle()
            self.assertLess(time.monotonic() - started, 5)
            self.assertEqual(contract.validate(state), [])
            # Every reading is collected at the poll that started it.
            for name in (f"device:Box {i:02d}" for i in range(20)):
                self.assertEqual(
                    state["sources"][name], {"ok": True, "at": state["generated_at"], "error": ""}
                )
            listed = state["facts"]["devices"]["list"]
            hanging = [t for i, t in enumerate(listed) if i % 4 == 3]
            answering = [t for i, t in enumerate(listed) if i % 4 != 3]
            self.assertTrue(all(t["state"] == "up" for t in answering))
            self.assertEqual({t["state"] for t in hanging}, {"unknown" if poll == 0 else "down"})
            self.clock.advance(10)
        (c,) = state["conditions"]
        self.assertEqual(
            (c["id"], c["headline"], c["devices"]), ("device_down", "5 DOWN", [3, 7, 11, 15, 19])
        )
        self.assertEqual(c["detail"], "Box 03, Box 07, Box 11, Box 15, Box 19")

    def test_a_check_that_outlasts_its_limit_counts_as_silence(self):
        release = threading.Event()
        self.addCleanup(release.set)

        def check(host, ports, timeout, refused_counts):
            if host == "192.0.2.41":
                release.wait(10)
            return True

        devices = [
            {
                "name": "NAS",
                "kind": "machine",
                "host": "192.0.2.40",
                "port": 445,
                "every_s": 10,
                "down_after_s": 10,
            },
            {
                "name": "Buildbox",
                "kind": "vm",
                "host": "192.0.2.41",
                "port": 22,
                "every_s": 10,
                "down_after_s": 10,
            },
        ]
        with mock.patch("collector.sources.devices.tcp_any", check):
            r = self.runner({"device": devices})
            r._deadline_s = lambda: 0.05
            r._limit_s = lambda source: 0.1
            state = r.cycle()  # 0 s: Buildbox's first check is still running
            self.assertEqual(
                state["sources"]["device:Buildbox"]["error"], "first read still running"
            )
            self.assertEqual(
                [t["state"] for t in state["facts"]["devices"]["list"]], ["up", "unknown"]
            )
            time.sleep(0.15)
            self.clock.advance(10)
            state = r.cycle()  # 10 s: past its limit, timed out: silent from now
            self.assertEqual(state["sources"]["device:Buildbox"]["error"], "timed out")
            self.assertEqual(state["conditions"], [])
            self.clock.advance(10)
            state = r.cycle()  # 20 s: still hanging, silent for 10 s
            self.assertEqual(
                state["sources"]["device:Buildbox"]["error"], "previous read still running"
            )
            self.assertEqual(
                [t["state"] for t in state["facts"]["devices"]["list"]], ["up", "down"]
            )
            self.assertEqual(
                [(c["id"], c["headline"], c["devices"]) for c in state["conditions"]],
                [("device_down", "BUILDBOX DOWN", [1])],
            )
            self.assertEqual(contract.validate(state), [])

    def test_a_device_goes_down_and_comes_back_by_tcp_and_by_web_address(self):
        http = FakeHttp()
        self.addCleanup(http.close)
        http.routes["/"] = (401, b"")
        up_url, down_url = http.url + "/", f"http://127.0.0.1:{closed_port()}/"
        up_port = self.open.getsockname()[1]
        r = self.runner(
            {
                "collector": {"http_timeout_s": 0.3},
                "device": [
                    {
                        "name": "NAS",
                        "kind": "machine",
                        "host": "127.0.0.1",
                        "port": up_port,
                        "every_s": 10,
                        "down_after_s": 20,
                    },
                    {
                        "name": "Gate cam",
                        "kind": "camera",
                        "url": up_url,
                        "every_s": 10,
                        "down_after_s": 20,
                    },
                ],
            }
        )
        vault, cam = r.sources
        seen = []
        # Both answer, both fall silent for 30 s, then both answer again.
        for step in "UUSSSSUUUUU":
            vault.settings["ports"] = [up_port if step == "U" else self.hung]
            cam.settings["url"] = up_url if step == "U" else down_url
            state = r.cycle()
            headline = state["conditions"][0]["headline"] if state["conditions"] else ""
            seen.append(([t["state"] for t in state["facts"]["devices"]["list"]], headline))
            self.clock.advance(10)
        up, down = ["up", "up"], ["down", "down"]
        self.assertEqual(
            seen,
            [
                (up, ""),  # 0 s
                (up, ""),
                (up, ""),  # 20 s: silent from here
                (up, ""),
                (down, "2 DOWN"),  # 40 s: silent for 20 s
                (down, "2 DOWN"),
                (up, "2 DOWN"),  # 60 s: back, the warning held for 30 s
                (up, "2 DOWN"),
                (up, "2 DOWN"),
                (up, ""),  # 90 s
                (up, ""),
            ],
        )

    def test_the_file_with_devices(self):
        refused = closed_port()
        r = self.runner(
            {
                "sources": {"pi": {"host": "localhost", "ports": [refused]}},
                "device": [
                    {
                        "name": "NAS",
                        "kind": "machine",
                        "host": "127.0.0.1",
                        "port": self.open.getsockname()[1],
                    },
                    {
                        "name": "Laptop",
                        "kind": "machine",
                        "host": "127.0.0.1",
                        "port": refused,
                        "refused_counts": True,
                        "alert": False,
                    },
                    {"name": "Gate cam", "kind": "camera", "host": "127.0.0.1", "port": refused},
                ],
            }
        )
        state = r.cycle()
        self.assertEqual(contract.validate(state), [])
        self.assertEqual(state["facts"]["pi"], {"up": True})
        self.assertEqual(
            [(t["name"], t["state"], t["seen"]) for t in state["facts"]["devices"]["list"]],
            [
                ("Pi", "up", True),
                ("NAS", "up", True),
                ("Laptop", "up", True),
                ("Gate cam", "unknown", False),
            ],
        )
        self.assertEqual(
            list(state["sources"]), ["pi", "device:NAS", "device:Laptop", "device:Gate cam"]
        )
        # With no device at all, the section is null.
        self.assertIsNone(self.runner({}).cycle()["facts"]["devices"])

    # The record of facts.pi, sources.pi and pi_silent at each poll, taken from the collector as
    # it was before devices, for these same inputs: (facts.pi.up, sources.pi.ok, the end of
    # sources.pi.at, sources.pi.error, (the end of pi_silent's since, its detail) or None).
    PI_BEFORE_DEVICES: ClassVar[list] = [
        (True, True, "0:00Z", "", None),
        (True, True, "0:00Z", "", None),
        (False, True, "0:20Z", "", None),
        (False, True, "0:20Z", "", None),
        (False, True, "0:40Z", "", None),
        (False, True, "0:40Z", "", ("0:20Z", "no answer for 30 s")),
        (False, True, "1:00Z", "", ("0:20Z", "no answer for 40 s")),
        (False, True, "1:00Z", "", ("0:20Z", "no answer for 50 s")),
        (True, True, "1:20Z", "", ("0:20Z", "no answer for 1 min")),
        (True, True, "1:20Z", "", ("0:20Z", "no answer for 1 min")),
        (False, True, "1:40Z", "", ("0:20Z", "no answer for 1 min")),
        (False, True, "1:40Z", "", ("0:20Z", "no answer for 1 min")),
        (False, True, "2:00Z", "", ("0:20Z", "no answer for 1 min")),
        (False, True, "2:00Z", "", ("0:20Z", "no answer for 1 min")),
        (False, True, "2:20Z", "", ("0:20Z", "no answer for 2 min")),
        (False, True, "2:20Z", "", ("0:20Z", "no answer for 2 min")),
        (False, True, "2:40Z", "", ("0:20Z", "no answer for 2 min")),
        (False, True, "2:40Z", "", ("0:20Z", "no answer for 2 min")),
        (False, True, "3:00Z", "", ("0:20Z", "no answer for 2 min")),
        (False, True, "3:00Z", "", ("0:20Z", "no answer for 2 min")),
        (False, True, "3:20Z", "", ("0:20Z", "no answer for 3 min")),
        (False, True, "3:20Z", "", ("0:20Z", "no answer for 3 min")),
        (False, True, "3:40Z", "", ("0:20Z", "no answer for 3 min")),
        (False, True, "3:40Z", "", ("0:20Z", "no answer for 3 min")),
        (False, True, "4:00Z", "", ("0:20Z", "no answer for 3 min")),
        (False, True, "4:00Z", "", ("0:20Z", "no answer for 3 min")),
        (True, True, "4:20Z", "", ("0:20Z", "no answer for 4 min")),
        (True, True, "4:20Z", "", ("0:20Z", "no answer for 4 min")),
        (True, True, "4:40Z", "", None),
        (True, True, "4:40Z", "", None),
        (True, True, "5:00Z", "", None),
    ]

    def test_sources_pi_alone_writes_what_it_wrote_before(self):
        # U answers, N never does (its check times out), R refuses, which counts for the Pi.
        refused = closed_port()
        ports = {"U": [self.open.getsockname()[1]], "N": [self.hung], "R": [refused]}
        r = self.runner(
            {
                "collector": {"interval_s": 10, "http_timeout_s": 0.1},
                "conditions": {"clear_after_s": 20, "pi_silent": {"for_s": 30}},
                "sources": {"pi": {"host": "127.0.0.1", "ports": [1], "every_s": 20}},
            }
        )
        (pi,) = r.sources
        rows = []
        for step in "UUNNNNNURNNNNNNUNNNNNNNNNUUUUUU":
            pi.settings["ports"] = ports[step]
            state = r.cycle()
            s, f = state["sources"]["pi"], state["facts"]["pi"]
            silent = [
                (c["since"][-5:], c["detail"])
                for c in state["conditions"]
                if c["id"] == "pi_silent"
            ]
            rows.append((f["up"], s["ok"], s["at"][-5:], s["error"], silent[0] if silent else None))
            self.clock.advance(10)
        self.assertEqual(rows, self.PI_BEFORE_DEVICES)


class MemoryTest(unittest.TestCase):
    def test_lock_is_exclusive(self):
        with tempfile.TemporaryDirectory() as d:
            a = Memory(d)
            a.lock()
            b = Memory(d)
            with self.assertRaises(RuntimeError):
                b.lock()

    def test_save_is_skipped_when_nothing_changed(self):
        with tempfile.TemporaryDirectory() as d:
            m = Memory(d)
            m.data["seq"] = 3
            m.save()
            before = os.stat(m.path).st_mtime_ns
            time.sleep(0.01)
            m.save()
            self.assertEqual(os.stat(m.path).st_mtime_ns, before)
            n = Memory(d)
            n.load()
            self.assertEqual(n.data["seq"], 3)

    def first_day(self, folder: str, today: str, tz=dt.UTC) -> str:
        m = Memory(folder)
        m.load()
        day = m.first_day(dt.date.fromisoformat(today), tz)
        m.save()
        return day.isoformat()

    def test_the_first_day_is_kept_once_and_through_a_restart(self):
        with tempfile.TemporaryDirectory() as d:
            # a memory file from before the record gains it, and keeps the rest
            with open(os.path.join(d, "memory.json"), "w", encoding="utf-8") as fh:
                json.dump({"seq": 7}, fh)
            # a clock not set yet keeps nothing
            self.assertEqual(self.first_day(d, "1970-01-01"), "1970-01-01")
            self.assertEqual(self.first_day(d, "2026-12-18"), "2026-12-18")
            self.assertEqual(self.first_day(d, "2027-12-18"), "2026-12-18")
            # an install id made later, or a clock gone back, changes nothing
            heartbeat.install(d, dt.datetime(2026, 1, 2, tzinfo=dt.UTC))
            self.assertEqual(self.first_day(d, "2026-02-01"), "2026-12-18")
            with open(os.path.join(d, "memory.json"), encoding="utf-8") as fh:
                held = json.load(fh)
            self.assertEqual((held["seq"], held["first_day"]), (7, "2026-12-18"))

    def test_the_first_day_is_the_install_ids_when_that_is_earlier(self):
        tokyo = zoneinfo.ZoneInfo("Asia/Tokyo")
        made = dt.datetime(2026, 9, 13, 20, 0, tzinfo=dt.UTC)
        for now, tz, want in (
            ("2026-12-18", dt.UTC, "2026-09-13"),
            ("2026-12-18", tokyo, "2026-09-14"),  # the local day it was made
            ("2026-09-01", dt.UTC, "2026-09-01"),  # made later than today, by a clock gone back
        ):
            with self.subTest(now=now, tz=tz), tempfile.TemporaryDirectory() as d:
                heartbeat.install(d, made)
                self.assertEqual(self.first_day(d, now, tz), want)
        for broken in (
            "",
            "[]",
            '{"created": 3}',
            '{"created": "soon"}',
            '{"created": "1970-01-01"}',
        ):
            with self.subTest(broken=broken), tempfile.TemporaryDirectory() as d:
                with open(os.path.join(d, heartbeat.INSTALL_FILE), "w") as fh:
                    fh.write(broken)
                self.assertEqual(self.first_day(d, "2026-12-18"), "2026-12-18")


if __name__ == "__main__":
    unittest.main()
