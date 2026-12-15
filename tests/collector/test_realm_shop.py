"""The knight's shopping and the realm at each poll (collector/realm/shop.py): the wish list's rule,
the head only, waiting during a fault, one a poll, knight_shops off, everything open, the stores
when nothing fits, the household's rates and wish list from settings.json, the realm file's
writes, and the section state.json carries.

The shop is the priced fixture pack of tests/collector/fixtures/realm/, at the first shop's prices:
the packs shipped today have none, and sell nothing. Every figure, name and time is invented.
"""

import datetime as dt
import json
import os
import tempfile
import unittest

from collector import contract
from collector.realm import catalogue, earn, shop
from collector.realm import file as realm_file
from kw_helpers import make_config

HERE = os.path.dirname(os.path.abspath(__file__))
CAT, _ = catalogue.read(os.path.join(HERE, "fixtures", "realm"))
PRICES = CAT.prices
T0 = dt.datetime(2026, 12, 23, 18, 0, 0, tzinfo=dt.UTC)
TANKARD, HORSESHOE, PENNANT = "kw.medieval/tankard", "kw.medieval/horseshoe", "kw.medieval/pennant"
BIRDCAGE, CROWN = "kw.medieval/birdcage", "kw.medieval/crown"
UNWELL = {"id": "container_unhealthy", "level": "warning"}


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

    def poll(self, after_s=10, conditions=(), events=(), devices=0) -> dict:
        self.at += dt.timedelta(seconds=after_s)
        state = {
            "interval_s": 10,
            "conditions": list(conditions),
            "events": list(events),
            "facts": {"devices": {"list": [{}] * devices} if devices else None, "streams": None},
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

    def test_the_realm_off_reads_and_writes_nothing(self):
        self.config = self.make({"realm": {"enabled": False}})
        self.assertEqual(self.poll(), {"on": False})
        self.assertEqual(os.listdir(self.var), [])
        self.config = self.make({})
        self.assertEqual(self.poll()["purse"], 0)
        self.assertTrue(os.path.exists(os.path.join(self.var, realm_file.FILE)))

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


if __name__ == "__main__":
    unittest.main()
