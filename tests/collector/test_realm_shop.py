"""The knight's shopping and the realm at each poll (collector/realm/shop.py): the wish list's rule,
the head only, waiting during a fault, one a poll, knight_shops off, everything open, the stores
when nothing fits, the household's rates and wish list from settings.json, the realm file's
writes, the bestiary built after the earning, and the section state.json carries.

The shop is the priced fixture pack of tests/collector/fixtures/realm/, at the first shop's prices,
which the shipped kw.medieval gives too; a downloaded pack sells as well, read from the packs folder
by the page's rules. Every figure, name and time is invented.
"""

import datetime as dt
import json
import os
import tempfile
import unittest
import unittest.mock

from test_realm_file import BESTIARY

from collector import contract
from collector.realm import bestiary, catalogue, earn, shop
from collector.realm import file as realm_file
from kw_helpers import make_config

HERE = os.path.dirname(os.path.abspath(__file__))
CAT, _ = catalogue.read(os.path.join(HERE, "fixtures", "realm"))
PRICES = CAT.prices
# What the shipped packs sell: the realm fixture's decorations, and from format 1.11 the medieval
# world's seven home upgrades, the tavern last.
SHIPPED_PRICES = {
    **PRICES,
    "kw.medieval/home.banner": 200,
    "kw.medieval/home.pavilion": 400,
    "kw.medieval/home.palisade": 800,
    "kw.medieval/home.hood": 1500,
    "kw.medieval/home.fourposter": 3000,
    "kw.medieval/home.stonewall": 4000,
    "kw.medieval/home.tavern": 12000,
}
T0 = dt.datetime(2026, 12, 23, 18, 0, 0, tzinfo=dt.UTC)
TANKARD, HORSESHOE, PENNANT = "kw.medieval/tankard", "kw.medieval/horseshoe", "kw.medieval/pennant"
BIRDCAGE, CROWN = "kw.medieval/birdcage", "kw.medieval/crown"
IP_BANNED = {"seq": 1, "type": "ip_banned", "count": 1}
UNWELL = {"id": "container_unhealthy", "level": "warning"}

# A realm file's items and placements, and what the section shows of them with the realm off.
HUNG = {
    "owned": [
        {"item": TANKARD, "at": "2026-12-20T20:51:14Z", "by": "knight"},
        {"item": BIRDCAGE, "at": "2026-12-21T20:51:14Z", "by": "owner"},
    ],
    "knight": {"medieval": {"camp": {"decor2": TANKARD}}},
}
SHOWN = {"on": False, "owned": [TANKARD, BIRDCAGE], "knight": HUNG["knight"], "trophies": []}


class WishListTest(unittest.TestCase):
    def test_the_shop_by_price_then_by_name_with_nothing_saved(self):
        got = shop.wish_list(PRICES, [], [], [])
        self.assertEqual(got[:3], [TANKARD, HORSESHOE, PENNANT])
        self.assertEqual(got[-1], CROWN)
        tie = {"kw.a/b": 5, "kw.a/a": 5, "kw.a/c": 1}
        self.assertEqual(shop.wish_list(tie, [], [], []), ["kw.a/c", "kw.a/a", "kw.a/b"])

    def test_the_owners_order_first_then_the_rest_and_never_the_owned_or_struck(self):
        got = shop.wish_list(
            PRICES,
            owned=[TANKARD],
            order=[CROWN, "kw.other/unsold", TANKARD, BIRDCAGE],
            off=[HORSESHOE],
        )
        self.assertEqual(got[:3], [CROWN, BIRDCAGE, PENNANT])
        self.assertNotIn(TANKARD, got)
        self.assertNotIn(HORSESHOE, got)
        self.assertNotIn("kw.other/unsold", got)

    def test_the_household_drops_what_the_config_would_refuse(self):
        h = shop.household(
            {
                "v": 1,
                "economy": {"preset": "fast", "wage": 5000, "sleep_times": 0, "nope": 1},
                "wishes": {"order": [CROWN, CROWN, "not long", 3], "off": "x"},
                "look": {"world": "Not a world"},
                "quiet": {"scenes": ["yard", "camp"]},
                "keep": {"medieval": {"placed": {}}, "bad": []},
            }
        )
        self.assertEqual(h.economy, {"preset": "fast", "sleep_times": 0})
        self.assertEqual((h.order, h.off), ((CROWN,), ()))
        self.assertIsNone(h.world)
        self.assertEqual(h.quiet, ("yard", "camp"))
        self.assertEqual(list(h.keep), ["medieval"])
        self.assertEqual(shop.household({"v": 2, "economy": {"wage": 1}}), shop.Household())
        r = shop.rates({"wage": 20, "preset": "slow"}, h.economy)
        self.assertEqual((r["wage"], r["preset"], r["sleep_times"]), (20, "fast", 0))
        self.assertEqual(r["day_bonus"], earn.DEFAULTS["day_bonus"])
        self.assertIs(r["knight_shops"], True)

    def test_the_ledger_rate(self):
        self.assertEqual(
            [shop.ledger_rate(n) for n in (0, 14, 999, 1000, 1999, 99_999)],
            ["+0/h", "+14/h", "+999/h", "+1k/h", "+1k/h", "+99k/h"],
        )
        self.assertEqual([shop.whole_rate(x) for x in (13.49, 13.5, 0.4)], [13, 14, 0])


class Harness(unittest.TestCase):
    """A keeper with its three folders, polled at ten-second steps from T0."""

    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.var, self.out, self.server = (os.path.join(self.tmp.name, d) for d in ("v", "o", "s"))
        for d in (self.var, self.out, self.server):
            os.mkdir(d)
        self.at = T0
        self.config = self.make({})
        self.keeper = shop.Keeper(self.var, self.out, self.server, catalogue=CAT)

    def make(self, raw: dict):
        return make_config(raw)

    def realm_on_disk(self) -> dict:
        with open(os.path.join(self.var, realm_file.FILE), encoding="utf-8") as fh:
            return json.load(fh)

    def seed(self, crowns: int, **more) -> None:
        r = realm_file.empty(T0)
        r["purse"]["crowns"] = crowns
        r.update(more)
        with open(os.path.join(self.var, realm_file.FILE), "wb") as fh:
            fh.write(realm_file.dump(r))

    def settings(self, **sections) -> None:
        path = os.path.join(self.server, shop.SETTINGS_FILE)
        with open(path, "w", encoding="utf-8") as fh:
            json.dump({"v": 1, **sections}, fh)
        # a new modification time, whatever the file system's resolution
        os.utime(path, ns=(0, int(self.at.timestamp() * 1e9) + len(json.dumps(sections))))

    def poll(self, after_s=10, conditions=(), events=(), devices=0, sources=None, **facts) -> dict:
        self.at += dt.timedelta(seconds=after_s)
        state = {
            "interval_s": 10,
            "conditions": list(conditions),
            "events": list(events),
            "facts": {
                "devices": {"list": [{}] * devices} if devices else None,
                "streams": None,
                **facts,
            },
            "sources": sources or {},
        }
        section = self.keeper.step(state, self.at, self.config)
        problems = contract._realm(section)
        self.assertEqual(problems, [], section)
        return section


class KnightShopsTest(Harness):
    def test_the_knight_buys_the_head_once_the_purse_covers_it_and_places_it(self):
        self.seed(39)
        s = self.poll()
        self.assertEqual(s["wish"], {"item": TANKARD, "price": 40})
        self.assertEqual(s["owned"], [])
        self.seed(45)
        self.keeper = shop.Keeper(self.var, self.out, self.server, catalogue=CAT)
        s = self.poll()
        self.assertEqual(s["owned"], [TANKARD])
        self.assertEqual(s["purse"], 5)
        self.assertEqual(s["knight"], {"medieval": {"camp": {"decor2": TANKARD}}})
        self.assertEqual(s["wish"], {"item": HORSESHOE, "price": 80})
        on_disk = self.realm_on_disk()
        self.assertEqual(on_disk["owned"][0]["by"], "knight")
        self.assertEqual(on_disk["knight"], s["knight"])

    def test_the_head_only_and_at_most_one_a_poll(self):
        self.seed(1000)
        self.settings(wishes={"order": [CROWN]})
        self.assertEqual(self.poll()["owned"], [])  # saving for the crown, not buying cheaper
        self.settings(wishes={"order": []})
        self.assertEqual(self.poll()["owned"], [TANKARD])
        self.assertEqual(self.poll()["owned"], [TANKARD, HORSESHOE])

    def test_buying_waits_while_a_fault_is_active(self):
        self.seed(100)
        self.assertEqual(self.poll(conditions=[UNWELL])["owned"], [])
        self.assertEqual(self.poll()["owned"], [TANKARD])

    def test_knight_shops_off_or_everything_open_buys_nothing(self):
        self.seed(100)
        self.settings(economy={"knight_shops": False})
        s = self.poll()
        self.assertEqual((s["owned"], s["wish"]), ([], None))
        self.settings(economy={})
        self.config = self.make({"realm": {"open": True}})
        s = self.poll()
        self.assertEqual((s["owned"], s["wish"], s["open"]), ([], None, True))

    def test_with_no_free_place_that_fits_the_item_goes_to_the_stores(self):
        self.seed(20000, owned=[])
        self.settings(wishes={"order": [CROWN]}, look={"world": "kw.elsewhere/world.moon"})
        s = self.poll()
        self.assertEqual((s["owned"], s["knight"]), ([CROWN], {}))

    def test_the_knights_item_taken_over_by_the_owner_goes_to_the_stores_for_good(self):
        self.seed(45)
        self.poll()
        self.settings(keep={"medieval": {"placed": {"camp": {"decor2": "kw.medieval/cask"}}}})
        s = self.poll()
        self.assertEqual((s["owned"], s["knight"]), ([TANKARD], {}))
        self.assertEqual(self.realm_on_disk()["knight"], {})


class EarningTest(Harness):
    def test_the_household_rates_are_earned_and_the_ledger_shows_them(self):
        self.settings(economy={"wage": 30, "device_wage": 2, "preset": "fast"})
        self.config = self.make({"economy": {"wage": 1}})
        first = self.poll(devices=3)
        self.assertEqual(first["rate"], 72)  # (30 + 3 x 2) x 2
        self.assertEqual(first["ledger"], {"total": "0", "rate": "+72/h"})
        for _ in range(50):
            s = self.poll(devices=3)
        # fifty polls of ten seconds at 72 an hour: 10 crowns
        self.assertEqual(
            (s["purse"], s["earned"], s["today"]), (10, 10, {"crowns": 10, "wages": 10})
        )

    def test_an_event_listed_at_later_polls_pays_once(self):
        self.settings(economy={"knight_shops": False, "wage": 0, "device_wage": 0})
        self.poll()
        ban = {"seq": 1, "type": "ip_banned", "at": text_iso(self.at + dt.timedelta(seconds=10))}
        for _ in range(3):  # state.json keeps listing it
            s = self.poll(events=[dict(ban, count=3, text="")])
        self.assertEqual(s["purse"], 6)  # three goblins at 2

    def test_the_first_poll_after_a_start_pays_no_fix(self):
        self.seed(0, track={"updating": False, "streams": None, "faults": ["disk_full"]})
        self.poll()
        self.assertEqual(self.realm_on_disk()["renown"]["fixes"], 0)

    def test_the_file_is_written_once_a_minute_while_only_wages_accrue(self):
        self.poll()
        first = os.stat(os.path.join(self.var, realm_file.FILE)).st_mtime_ns
        written = self.realm_on_disk()
        for _ in range(4):
            self.poll()
        self.assertEqual(self.realm_on_disk(), written)
        self.poll(after_s=30)
        self.assertNotEqual(self.realm_on_disk(), written)
        self.assertGreaterEqual(os.stat(os.path.join(self.var, realm_file.FILE)).st_mtime_ns, first)
        with open(os.path.join(self.out, realm_file.FILE), encoding="utf-8") as fh:
            self.assertEqual(json.load(fh), self.realm_on_disk())
        self.assertEqual(os.stat(os.path.join(self.var, realm_file.FILE)).st_mode & 0o777, 0o640)
        self.assertEqual(os.stat(os.path.join(self.out, realm_file.FILE)).st_mode & 0o777, 0o644)

    def test_a_clean_stop_writes_what_is_not_written_yet(self):
        self.poll()
        self.poll()
        self.keeper.close(self.at)
        self.assertEqual(self.realm_on_disk()["watch"]["last"], text_iso(self.at))

    def test_the_days_turn_writes_the_file_and_the_days_copy(self):
        self.at = dt.datetime(2026, 12, 23, 23, 59, 40, tzinfo=dt.UTC)
        self.poll()
        self.poll()
        self.poll()
        with open(os.path.join(self.var, realm_file.YESTERDAY), encoding="utf-8") as fh:
            copy = json.load(fh)
        self.assertEqual(copy["today"]["day"], "2026-12-24")
        self.assertEqual(copy, self.realm_on_disk())

    def test_an_hour_at_an_earlier_date_is_counted_through_a_restart_and_takes_it(self):
        self.settings(economy={"knight_shops": False})
        self.poll()
        ahead = (dt.datetime(2030, 1, 1, tzinfo=dt.UTC) - self.at).total_seconds()
        self.poll(after_s=ahead)
        self.poll(after_s=-ahead)
        back = self.at
        while (self.at - back).total_seconds() < 1800:
            self.poll(after_s=60)
        self.keeper.close(self.at)
        self.keeper = shop.Keeper(self.var, self.out, self.server, catalogue=CAT)
        while (self.at - back).total_seconds() < 3590:
            self.poll(after_s=10)
        self.assertEqual(self.realm_on_disk()["today"]["day"], "2030-01-01")
        with self.assertLogs("collector", "INFO") as said:
            self.poll()
        # written at once, with the day's copy, which then holds no day of 2030 either
        now = self.realm_on_disk()
        with open(os.path.join(self.var, realm_file.YESTERDAY), encoding="utf-8") as fh:
            self.assertEqual(json.load(fh), now)
        days = [now["today"]["day"], now["watch"]["day"], now["bestiary"]["day"]["day"]]
        self.assertEqual(days, ["2026-12-23"] * 3)
        self.assertEqual(
            [line.split(":", 2)[2] for line in said.output],
            ["realm: the clock went back; the day is now 2026-12-23"],
        )

    def test_a_character_that_cannot_be_encoded_does_not_stop_the_saving(self):
        self.seed(0, later={"note": "\ud800"})
        self.poll()
        self.poll(after_s=60)
        on_disk = self.realm_on_disk()
        self.assertEqual(on_disk["later"], {"note": "\ud800"})
        self.assertEqual(on_disk["watch"]["last"], text_iso(self.at))

    def test_once_writes_the_section_from_the_file_and_nothing_else(self):
        self.seed(412, earned=1532)
        once = shop.Keeper(self.var, self.out, self.server, catalogue=CAT, once=True)
        before = self.realm_on_disk()
        section = once.step(
            {"interval_s": 10, "conditions": [], "events": [], "facts": {}}, self.at, self.config
        )
        self.assertEqual((section["purse"], section["earned"]), (412, 1532))
        self.assertEqual(self.realm_on_disk(), before)
        self.assertFalse(os.path.exists(os.path.join(self.out, realm_file.FILE)))

    def test_the_realm_off_with_no_file_writes_nothing(self):
        self.config = self.make({"realm": {"enabled": False}})
        self.assertEqual(self.poll(), {"on": False})
        self.assertEqual(os.listdir(self.var), [])
        self.config = self.make({})
        self.assertEqual(self.poll()["purse"], 0)
        self.assertTrue(os.path.exists(os.path.join(self.var, realm_file.FILE)))

    def off(self) -> None:
        self.config = self.make({"realm": {"enabled": False}})

    def stat(self) -> tuple:
        """The realm file's bytes, inode and modification time, and every name beside it."""
        path = os.path.join(self.var, realm_file.FILE)
        with open(path, "rb") as fh:
            data = fh.read()
        st = os.stat(path)
        return data, st.st_ino, st.st_mtime_ns, sorted(os.listdir(self.var))

    def test_the_realm_off_gives_what_is_owned_and_leaves_the_file_as_it_is(self):
        # out of range, so mended in memory: the file itself is not
        self.seed(412, earned=-1, **HUNG)
        self.off()
        before = self.stat()
        reads = []
        read = realm_file.read
        with unittest.mock.patch.object(
            realm_file, "read", lambda *a: (reads.append(a), read(*a))[1]
        ):
            for _ in range(5):
                self.assertEqual(self.poll(after_s=90, events=[IP_BANNED]), SHOWN)
            self.keeper.close(self.at)
            self.assertEqual(self.stat(), before)
            self.assertEqual(os.listdir(self.out), [])
            self.assertEqual(len(reads), 1, "read once while the file stands")
            # replaced by hand: read again
            self.seed(412)
            self.assertEqual(self.poll(), {"on": False, "owned": [], "knight": {}, "trophies": []})
            self.poll()
            self.assertEqual(len(reads), 2)
        os.remove(os.path.join(self.var, realm_file.FILE))
        self.assertEqual(self.poll(), {"on": False})

    def test_the_realm_off_and_on_again_in_one_run(self):
        self.settings(economy={"preset": "fast"})
        self.seed(50)
        self.poll()
        s = self.poll()
        self.assertEqual(s["owned"], [TANKARD], "the knight bought it")
        self.assertTrue(s["knight"])
        purse = s["purse"]
        self.off()
        # at once, on the first poll with it off
        kept = {k: s[k] for k in ("owned", "knight", "trophies")}
        self.assertEqual(self.poll(), {"on": False, **kept})
        before = self.stat()
        for _ in range(3):
            self.poll(after_s=600, events=[IP_BANNED])
        self.assertEqual(self.stat(), before)
        self.config = self.make({})
        again = self.poll(after_s=600)
        self.assertEqual(
            (again["purse"], again["owned"], again["knight"]), (purse, s["owned"], s["knight"])
        )
        for _ in range(10):
            s = self.poll(after_s=30)
        self.assertGreater(s["purse"], purse, "and earns again")

    def test_the_realm_off_leaves_a_file_it_cannot_use_where_it_is(self):
        self.off()
        path = os.path.join(self.var, realm_file.FILE)
        for data, how in ((b"{", "damaged"), (b'{"v": 2}', "newer")):
            with open(path, "wb") as fh:
                fh.write(data)
            before = self.stat()
            with self.assertLogs("collector", "WARNING") as said:
                for _ in range(3):
                    self.assertEqual(self.poll(), {"on": False})
            self.assertEqual(len(said.output), 1)
            self.assertIn(f"the realm file is {how}", said.output[0])
            self.assertEqual(self.stat(), before)
        # on again, the damaged file is set aside as at any start
        with open(path, "wb") as fh:
            fh.write(b"{")
        self.poll()
        self.config = self.make({})
        self.assertEqual(self.poll()["problem"], realm_file.SET_ASIDE_EMPTY)

    def test_once_with_the_realm_off_gives_what_is_owned(self):
        self.seed(412, **HUNG)
        self.off()
        self.keeper = shop.Keeper(self.var, self.out, self.server, catalogue=CAT, once=True)
        before = self.stat()
        self.assertEqual(self.poll(), SHOWN)
        self.assertEqual((self.stat(), os.listdir(self.out)), (before, []))

    def test_a_newer_file_earns_and_writes_nothing(self):
        self.seed(10, v=2)
        before = self.realm_on_disk()
        s = self.poll()
        self.assertEqual(s, {"on": True, "open": False, "problem": realm_file.NEWER, "admin": None})
        self.poll()
        self.assertEqual(self.realm_on_disk(), before)
        self.seed(10)  # replaced by hand
        self.assertEqual(self.poll()["purse"], 10)

    def test_a_damaged_file_says_so_in_the_section(self):
        with open(os.path.join(self.var, realm_file.FILE), "wb") as fh:
            fh.write(b"{")
        self.assertEqual(self.poll()["problem"], realm_file.SET_ASIDE_EMPTY)

    def test_the_section_follows_the_contract(self):
        self.seed(9999, renown={"days": 3, "fixes": 2})
        self.settings(economy={"knight_shops": False})
        s = self.poll()
        self.assertEqual(s["ledger"]["total"], "9,999")
        self.assertEqual(s["renown"], {"score": 32, "days": 3, "fixes": 2})
        self.assertEqual(set(s), contract.REALM_KEYS)
        self.assertIsNone(s["admin"])


class BestiaryTest(Harness):
    """The bestiary at each poll: after the earning, in the realm file, and in the section."""

    def setUp(self):
        super().setUp()
        self.settings(economy={"knight_shops": False})

    def ban(self, n=1) -> dict:
        """n bans raised at the next poll, ten seconds on."""
        at = text_iso(self.at + dt.timedelta(seconds=10))
        return {"seq": 1, "type": "ip_banned", "at": at, "count": n, "text": ""}

    def book(self) -> dict:
        return self.realm_on_disk()["bestiary"]

    def test_a_file_of_0_7_0_starts_the_section_at_the_first_poll_and_earns_as_before(self):
        self.seed(50, earned=90, renown={"days": 3, "fixes": 2}, **HUNG)
        self.assertNotIn("bestiary", self.realm_on_disk())
        s = self.poll(conditions=[UNWELL], streams={"count": 1})
        book = self.book()
        self.assertEqual((book["since"], book["last"]), (text_iso(self.at),) * 2)
        self.assertFalse(book["day"]["whole"])
        # a condition up already is met then, and so is a stream playing; nothing earlier counts
        self.assertEqual(
            s["bestiary"]["met"], [{"id": "ghost", "first": text_iso(self.at), "count": 1}]
        )
        self.assertEqual([t["id"] for t in s["trophies"]], ["stream.1", "ghost.1"])
        self.assertEqual(len(s["bestiary"]["ahead"]), 11)
        self.assertEqual(book["streaks"], {"watch": 0, "calm": 0, "backup": 0})
        self.assertEqual((s["purse"], s["earned"], s["renown"]["days"]), (50, 90, 3))

    def test_a_first_meeting_and_a_trophy_are_written_at_once_and_a_count_waits(self):
        self.poll()
        self.assertEqual(self.book()["met"], {})
        with self.assertLogs("collector", "INFO") as said:
            self.poll(events=[self.ban()])
        self.assertEqual(self.book()["met"]["goblin"]["count"], 1)
        self.assertEqual(self.book()["trophies"], [{"id": "goblin.1", "at": text_iso(self.at)}])
        lines = [line.split(":", 2)[2] for line in said.output]
        self.assertIn("realm: met the goblin for the first time", lines)
        self.assertIn("realm: trophy earned: goblin.1", lines)
        for _ in range(5):
            s = self.poll(events=[self.ban()])
        self.assertEqual(s["bestiary"]["met"][0]["count"], 6, "in the section at once")
        self.assertEqual(self.book()["met"]["goblin"]["count"], 1, "and on disk within a minute")
        self.poll()
        self.assertEqual(self.book()["met"]["goblin"]["count"], 6)
        # a fly met earns nothing, and is written all the same
        self.poll(adblock={"blocked_today": 10})
        self.poll(adblock={"blocked_today": 12})
        self.assertEqual(self.book()["met"]["fly"], {"first": text_iso(self.at), "count": 2})

    def test_what_it_takes_from_the_state(self):
        self.config = self.make(
            {
                "sources": {
                    "wan": {},
                    "json": [
                        check("line", "wan_down"),
                        check("raid", "disk_full"),
                        {
                            "name": "sun",
                            "url": "http://192.0.2.7/",
                            "path": "$.w",
                            "show": "{value}W",
                        },
                    ],
                }
            }
        )
        ok = {"ok": True, "at": "2026-12-23T18:00:00Z", "error": ""}
        failed = {**ok, "ok": False, "error": "HTTP 500"}
        for sources, able in (
            ({}, False),
            ({"wan": failed, "json:raid": ok, "json:sun": ok}, False),
            ({"wan": failed, "json:line": ok}, True),
        ):
            self.keeper.realm = None
            self.seed(0)
            self.poll(sources=sources, backup={"last_ok": "2026-12-23T03:12:00Z", "age_h": 14.8})
            self.assertEqual(self.book()["day"]["able"], able, sources)
            self.assertTrue(self.book()["day"]["backup"])
        self.poll(after_s=60, sources={"wan": ok}, backup={"last_ok": None, "age_h": None})
        self.assertTrue(self.book()["day"]["backup"], "once is enough for the day")

    def test_the_milestones_in_reach_are_those_a_source_in_use_could_bring(self):
        lidarr = {"name": "songs", "from": "lidarr", "url": "http://192.0.2.7/"}
        env = {f"KW_{n}_API_KEY": "0" * 8 for n in ("SONARR", "TAUTULLI", "LIDARR")}
        env |= {"KW_ADGUARD_USERNAME": "robin", "KW_ADGUARD_PASSWORD": "0" * 8}
        sun = {"name": "sun", "url": "http://192.0.2.7/", "path": "$.w", "show": "{value}W"}
        always = {"watch.100"}
        for sources, want in (
            ({}, set()),
            ({"security": {}}, {"goblin.1", "goblin.100", "troll.1", "calm.month"}),
            ({"wan": {}}, {"crow.1", "calm.month"}),
            ({"containers": {"url": "http://192.0.2.7/"}}, {"ghost.1"}),
            ({"host": {"disks": []}}, set()),
            ({"host": {"disks": [{"path": "/host/data", "mount": "/data"}]}}, {"rats.1"}),
            ({"json": [check("raid", "disk_full")]}, {"rats.1"}),
            ({"json": [check("pod", "container_unhealthy")]}, {"ghost.1"}),
            ({"json": [check("hits", "attack")]}, {"troll.1", "calm.month"}),
            ({"json": [check("line", "wan_down")]}, {"crow.1", "calm.month"}),
            ({"json": [check("tapes", "backup_overdue")]}, set()),
            ({"json": [sun]}, set()),
            ({"streams": {"url": "http://192.0.2.7/"}}, {"stream.1"}),
            ({"adblock": {"url": "http://192.0.2.7/"}}, {"flies.1m"}),
            ({"sonarr": {"url": "http://192.0.2.7/"}}, {"crates.1000"}),
            ({"imports": [lidarr]}, {"crates.1000"}),
            ({"backup": {}}, {"backups.500", "backups.year"}),
        ):
            got = shop.reach(make_config({"sources": sources}, env))
            self.assertEqual(list(got), list(bestiary.FIGURES))
            self.assertEqual({m for m, r in got.items() if r}, always | want, sources)

    def test_a_fault_in_the_bestiary_costs_the_purse_nothing(self):
        self.settings(economy={"knight_shops": False, "wage": 360, "device_wage": 0})
        self.seed(10, bestiary=BESTIARY)
        self.poll()
        with (
            unittest.mock.patch.object(bestiary, "step", side_effect=KeyError("met")),
            self.assertLogs("collector", "ERROR") as said,
        ):
            s = self.poll()
        self.assertEqual(len(said.output), 1)
        self.assertEqual(s["purse"], 11, "ten seconds at 360 an hour")
        self.assertEqual(s["trophies"], BESTIARY["trophies"])
        # and a section broken on disk starts again, with the purse read as it stands
        self.keeper.close(self.at)
        self.seed(10, bestiary={"since": 4})
        self.keeper = shop.Keeper(self.var, self.out, self.server, catalogue=CAT)
        s = self.poll()
        self.assertEqual((s["purse"], s["problem"], s["trophies"]), (10, None, []))
        self.assertEqual(os.listdir(self.var), [realm_file.FILE], "not set aside")

    def test_a_restart_in_a_spell_and_the_realm_off_for_a_while(self):
        self.poll(conditions=[UNWELL])
        self.keeper.close(self.at)
        self.keeper = shop.Keeper(self.var, self.out, self.server, catalogue=CAT)
        for _ in range(18):  # the container has to be unwell for three minutes again
            self.poll()
        s = self.poll(conditions=[UNWELL])
        self.assertEqual(s["bestiary"]["met"][0]["count"], 1)
        self.config = self.make({"realm": {"enabled": False}})
        off = self.poll(events=[self.ban()])
        self.assertEqual(off["trophies"], s["trophies"])
        book = self.book()
        self.poll(after_s=3600, conditions=[UNWELL])
        self.assertEqual(self.book(), book, "nothing is counted")
        self.config = self.make({})
        s = self.poll(conditions=[UNWELL])
        self.assertEqual([(m["id"], m["count"]) for m in s["bestiary"]["met"]], [("ghost", 1)])
        self.assertFalse(self.book()["day"]["whole"], "a gap")

    def test_once_shows_a_file_without_the_section_as_one_with_nothing_in_it(self):
        self.seed(412)
        self.keeper = shop.Keeper(self.var, self.out, self.server, catalogue=CAT, once=True)
        s = self.poll(conditions=[UNWELL])
        self.assertEqual((s["bestiary"]["met"], s["trophies"]), ([], []))
        self.assertEqual(len(s["bestiary"]["ahead"]), 13)
        self.assertNotIn("bestiary", self.realm_on_disk())


class AdminTest(Harness):
    """The admin page's restore and reset, through realm-admin.json in the server's folder."""

    OID = "c03e5a71f9d24b6c8e0a2b4d6f8a1c3e"

    def act(self, do: str, realm=None, oid: str | None = None) -> None:
        path = os.path.join(self.server, realm_file.ADMIN_FILE)
        with open(path, "wb") as fh:
            fh.write(realm_file.admin_dump(oid or self.OID, do, realm))
        os.utime(path, ns=(0, int(self.at.timestamp() * 1e9) + len(do)))

    def previous(self) -> dict:
        with open(os.path.join(self.var, realm_file.PREVIOUS), encoding="utf-8") as fh:
            return json.load(fh)

    def test_a_reset_keeps_the_file_before_and_starts_afresh_once(self):
        self.settings(economy={"knight_shops": False})
        done = {"id": "a" * 32, "result": "bought", "at": "2026-12-20T09:00:00Z"}
        self.seed(9020, renown={"days": 3, "fixes": 2}, earned=12000, answered=[done])
        self.poll()
        before = self.realm_on_disk()
        self.act("reset")
        s = self.poll()
        self.assertEqual(s["admin"], {"id": self.OID, "ok": True})
        self.assertEqual((s["purse"], s["earned"], s["renown"]["score"]), (0, 0, 0))
        self.assertEqual(self.previous(), before)
        self.assertEqual(self.realm_on_disk()["admin"], self.OID)
        self.assertEqual(self.realm_on_disk()["answered"], [done], "no order is applied twice")
        # applied once: the purse fills again and the same action is not applied twice
        self.seed(50, admin=self.OID)
        self.keeper = shop.Keeper(self.var, self.out, self.server, catalogue=CAT)
        s = self.poll()
        self.assertEqual((s["purse"], s["admin"]), (50, {"id": self.OID, "ok": True}))

    def test_a_restore_takes_the_realm_given_and_a_bad_one_is_refused_once(self):
        self.settings(economy={"knight_shops": False})
        self.seed(10)
        self.poll()
        given = realm_file.empty(T0)
        given["purse"]["crowns"] = 9020
        del given["knight"], given["answered"]
        given["owned"] = [
            {"item": "kw.medieval/tankard", "at": "2026-12-20T20:51:14Z", "by": "owner"}
        ]
        self.act("restore", given)
        s = self.poll()
        self.assertEqual((s["purse"], s["owned"]), (9020, ["kw.medieval/tankard"]))
        self.assertEqual(self.previous()["purse"]["crowns"], 10)
        # the restored file is taken in the realm file's form, every field there
        self.assertEqual(set(realm_file.empty(T0)) - set(self.realm_on_disk()), set())
        bad = dict(given, purse={"crowns": -1, "carry": 0})
        with self.assertLogs("collector", "WARNING") as said:
            self.act("restore", bad, oid="d" * 32)
            s = self.poll()
            self.poll()
        self.assertEqual(len(said.output), 1, "refused once, not at every poll")
        self.assertEqual(s["purse"], 9020)
        self.assertEqual(
            s["admin"],
            {
                "id": "d" * 32,
                "ok": False,
                "reason": "the realm file was refused: purse.crowns is not a whole number from 0",
            },
        )

    def test_the_reason_a_restore_is_refused_can_be_written(self):
        self.act("restore", {**realm_file.empty(T0), "knight": {"\ud800": 1}})
        s = self.poll()
        self.assertIn("knight.\\ud800 is not", s["admin"]["reason"])
        json.dumps(s, ensure_ascii=False).encode("utf-8")  # as the runner writes state.json

    def test_the_trophies_go_with_a_reset_and_come_and_go_with_a_restore(self):
        self.settings(economy={"knight_shops": False})
        ids = [t["id"] for t in BESTIARY["trophies"]]

        def shown(s) -> list[str]:
            return [t["id"] for t in s["trophies"]]

        self.seed(10, bestiary=BESTIARY)
        self.assertEqual(shown(self.poll()), ids)
        self.act("reset")
        s = self.poll()
        self.assertEqual((s["trophies"], s["bestiary"]["met"]), ([], []))
        self.assertEqual(s["bestiary"]["since"], text_iso(self.at))
        kept = self.previous()
        self.assertEqual([t["id"] for t in kept["bestiary"]["trophies"]], ids)
        # the file before, restored by hand, brings them back, its old `last` a gap
        kept["bestiary"]["last"] = kept["bestiary"]["since"]
        self.act("restore", kept, oid="a" * 32)
        s = self.poll()
        self.assertEqual(shown(s), ids)
        self.assertEqual(s["bestiary"]["met"][0]["count"], 14)
        self.assertEqual(self.realm_on_disk()["bestiary"]["streaks"]["watch"], 0)
        # a file of 0.7.0 has none, so they go; one with a bad trophy is refused by name
        self.act("restore", realm_file.empty(T0), oid="b" * 32)
        self.assertEqual(shown(self.poll()), [])
        self.assertEqual([t["id"] for t in self.previous()["bestiary"]["trophies"]], ids)
        bad = {**kept, "bestiary": {**BESTIARY, "trophies": [{"id": "wolf.1"}]}}
        self.act("restore", bad, oid="e" * 32)
        self.assertEqual(
            self.poll()["admin"]["reason"],
            "the realm file was refused: bestiary.trophies[0] is not a milestone and when",
        )

    def test_an_action_replaces_a_newer_file_and_waits_while_the_realm_is_off(self):
        self.seed(10, v=2)
        self.assertEqual(self.poll()["problem"], realm_file.NEWER)
        self.config = self.make({"realm": {"enabled": False}})
        self.act("reset")
        self.assertEqual(self.poll(), {"on": False})
        self.assertEqual(self.realm_on_disk()["v"], 2)
        self.config = self.make({})
        s = self.poll()
        self.assertEqual((s["problem"], s["admin"]), (None, {"id": self.OID, "ok": True}))
        self.assertEqual(self.previous()["v"], 2)
        self.assertEqual(self.realm_on_disk()["v"], 1)

    def test_once_applies_nothing(self):
        self.seed(10)
        self.act("reset")
        once = shop.Keeper(self.var, self.out, self.server, catalogue=CAT, once=True)
        section = once.step(
            {"interval_s": 10, "conditions": [], "events": [], "facts": {}}, self.at, self.config
        )
        self.assertEqual((section["purse"], section["admin"]), (10, None))
        self.assertFalse(os.path.exists(os.path.join(self.var, realm_file.PREVIOUS)))


def text_iso(t):
    return t.strftime("%Y-%m-%dT%H:%M:%SZ")


def check(name: str, borrows: str) -> dict:
    """An entry of [[sources.json]] that borrows a condition."""
    return {
        "name": name,
        "url": "http://192.0.2.7/",
        "path": "$.state",
        "test": "equals",
        "value": "down",
        "headline": name.upper(),
        "as": borrows,
    }


def extra_pack(pid="kw.extra", version="1.0.0", price=75, **more) -> dict:
    """A downloaded pack of format 1.7 that sells one lantern, in the file's form."""
    lantern = {"name": "Lantern", "fits": ["surface"], "box": [12, 16], "price": price}
    return {
        "pack": {
            "id": pid,
            "version": version,
            "format": [1, 7],
            "decorations": {"lantern": lantern},
            **more,
        }
    }


class DownloadedPacksTest(unittest.TestCase):
    """The downloaded packs the walls load sell too: those the index of the packs folder names, by
    the page's rules, read once as the keeper starts."""

    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.packs = os.path.join(self.tmp.name, "packs")
        os.mkdir(self.packs)

    def put(self, name: str, body) -> None:
        with open(os.path.join(self.packs, name), "w", encoding="utf-8") as fh:
            fh.write(body if isinstance(body, str) else json.dumps(body))

    def index(self, *names) -> None:
        self.put("index.json", {"packs": list(names)})

    def read(self):
        return catalogue.read(downloaded=self.packs)

    def test_the_keeper_sells_what_the_index_of_its_packs_folder_names_beside_the_shipped_packs(
        self,
    ):
        out = os.path.join(self.tmp.name, "o")
        os.mkdir(out)
        os.rename(self.packs, os.path.join(out, "packs"))
        self.packs = os.path.join(out, "packs")
        self.put("extra.pack.json", extra_pack())
        self.index("extra.pack.json")
        keeper = shop.Keeper(os.path.join(self.tmp.name, "v"), out, None)
        self.assertEqual(keeper.catalogue.prices["kw.extra/lantern"], 75)
        self.assertEqual(keeper.catalogue.prices[CROWN], 20000, "the shipped packs still sell")

    def test_no_index_is_no_downloaded_packs_and_says_nothing(self):
        self.put("extra.pack.json", extra_pack())
        cat, said = self.read()
        self.assertNotIn("kw.extra/lantern", cat.prices)
        self.assertEqual(cat.prices, SHIPPED_PRICES)
        self.assertEqual(said, [])

    def test_only_the_names_the_page_would_fetch_are_read(self):
        for n in ("a.pack.json", "b.pack.json", "Up.pack.json", "c..pack.json"):
            self.put(n, extra_pack(pid="kw." + n[0].lower()))
        self.put(
            "index.json",
            {
                "packs": [
                    "a.pack.json",
                    "a.pack.json",
                    "Up.pack.json",
                    "c..pack.json",
                    "../a.pack.json",
                    3,
                    "x" * 60 + ".pack.json",
                ]
            },
        )
        cat, said = self.read()
        self.assertIn("kw.a/lantern", cat.prices)
        self.assertNotIn("kw.b/lantern", cat.prices, "a file the index does not name")
        self.assertNotIn("kw.u/lantern", cat.prices)
        self.assertNotIn("kw.c/lantern", cat.prices)
        self.assertEqual(sum("left out" in line for line in said), 6, said)

    def test_an_index_too_long_or_too_large_and_a_file_too_large_or_through_a_link_are_left_out(
        self,
    ):
        self.put("extra.pack.json", extra_pack())
        self.index(*[f"p{i}.pack.json" for i in range(33)])
        cat, said = self.read()
        self.assertEqual(cat.prices, SHIPPED_PRICES)
        self.assertIn("at most 32 are read", said[0])
        self.put("index.json", json.dumps({"packs": ["extra.pack.json"], "pad": "x" * 16 * 1024}))
        self.assertEqual(self.read()[0].prices, SHIPPED_PRICES)
        # a pack may be 1 MiB
        self.index("big.pack.json")
        self.put("big.pack.json", extra_pack(pad="x" * 1000 * 1024))
        self.assertEqual(self.read()[0].prices, {**SHIPPED_PRICES, "kw.extra/lantern": 75})
        self.put("big.pack.json", extra_pack(pad="x" * 1024 * 1024))
        os.symlink(
            os.path.join(self.packs, "extra.pack.json"), os.path.join(self.packs, "link.pack.json")
        )
        self.index("big.pack.json", "link.pack.json")
        cat, said = self.read()
        self.assertEqual(cat.prices, SHIPPED_PRICES)
        self.assertEqual(len(said), 2, said)

    def test_a_higher_version_takes_the_shipped_packs_place_and_an_equal_one_does_not(self):
        shipped, _ = catalogue.read()
        with open(os.path.join(catalogue.PACKS, "medieval.pack.json"), encoding="utf-8") as fh:
            ver = catalogue._version(json.load(fh)["pack"])
        newer = extra_pack(pid="kw.medieval", version=f"{ver[0]}.{ver[1] + 1}.0")
        self.put("medieval.pack.json", newer)
        self.index("medieval.pack.json")
        cat, _ = self.read()
        self.assertEqual(
            cat.prices,
            {"kw.medieval/lantern": 75},
            "the newer copy is read in place of the shipped one",
        )
        same = extra_pack(pid="kw.medieval", version=".".join(map(str, ver)))
        self.put("medieval.pack.json", same)
        self.assertEqual(
            self.read()[0].prices, shipped.prices, "the shipped copy where the versions are equal"
        )

    def test_a_downloaded_pack_before_1_7_or_free_in_its_own_world_sells_nothing(self):
        old = extra_pack()
        old["pack"]["format"] = [1, 6]
        self.put("old.pack.json", old)
        free = extra_pack(pid="kw.free", worlds={"world.free": {"keep": {"free": ["lantern"]}}})
        self.put("free.pack.json", free)
        self.index("old.pack.json", "free.pack.json")
        cat, said = self.read()
        self.assertEqual(cat.prices, SHIPPED_PRICES)
        self.assertIn("kw.extra/lantern", cat.decorations)
        self.assertTrue(any("priced and free" in line for line in said), said)


if __name__ == "__main__":
    unittest.main()
