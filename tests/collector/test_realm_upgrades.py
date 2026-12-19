"""Home upgrades in the realm (format 1.11): the catalogue reading a pack's `upgrades`, the wish
list passing over one whose `after` is not owned, an early order answered `needs`, an upgrade
bought as a decoration is and never placed, and a bought scene, the tavern, left out of the
knight's placing until it is owned and up.

The shop is the fixture pack of tests/collector/fixtures/upgrades/: the priced pack of
tests/collector/fixtures/realm/ at format 1.11, with the seven upgrades at their prices and a
tavern scene of three decor places and two lent ones. Every figure, name and time is invented.
"""

import copy
import json
import os
import unittest

from test_realm_shop import T0, Harness

from collector import orders
from collector.realm import catalogue, earn, place, shop
from collector.realm import file as realm_file

HERE = os.path.dirname(os.path.abspath(__file__))
FOLDER = os.path.join(HERE, "fixtures", "upgrades")
CAT, SAID = catalogue.read(FOLDER)
PRICED, _ = catalogue.read(os.path.join(HERE, "fixtures", "realm"))
with open(os.path.join(FOLDER, "medieval.pack.json"), encoding="utf-8") as _fh:
    PACK = json.load(_fh)["pack"]
WORLD = CAT.world("medieval")

M = "kw.medieval/"
FLAG, PAVILION, PALISADE = M + "home.flag", M + "home.pavilion", M + "home.palisade"
HOOD, FOURPOSTER, STONEWALL = M + "home.hood", M + "home.fourposter", M + "home.stonewall"
TAVERN = M + "home.tavern"
UPGRADES = (FLAG, PAVILION, PALISADE, HOOD, FOURPOSTER, STONEWALL, TAVERN)
TANKARD, HORSESHOE, PENNANT = M + "tankard", M + "horseshoe", M + "pennant"
CANDELABRUM, CROWN = M + "candelabrum", M + "crown"
UNWELL = {"id": "container_unhealthy", "level": "warning"}
QUIET_FIVE = ["battlement", "camp", "house", "yard", "smithy"]


def pack(**upgrades) -> dict:
    """The fixture pack with its upgrades replaced by those given, a deep copy."""
    out = copy.deepcopy(PACK)
    out["upgrades"] = upgrades
    return out


def owned(*items: str) -> list[dict]:
    return [{"item": d, "at": "2026-12-20T20:51:14Z", "by": "knight"} for d in items]


class CatalogueTest(unittest.TestCase):
    def test_the_upgrades_sell_beside_the_decorations_at_the_ladders_prices(self):
        self.assertEqual(SAID, [])
        self.assertEqual(sorted(CAT.prices.values()), list(earn.LADDER))
        self.assertEqual(CAT.prices[TAVERN], earn.TAVERN)
        self.assertEqual(set(CAT.upgrades), set(UPGRADES))
        self.assertEqual({d: p for d, p in CAT.prices.items() if d not in UPGRADES}, PRICED.prices)
        self.assertEqual(set(CAT.upgrades) & set(CAT.decorations), set(), "never placed")
        self.assertEqual(
            CAT.upgrades[STONEWALL], catalogue.Upgrade("yard", after=PALISADE, opens=False)
        )
        self.assertEqual(CAT.upgrades[TAVERN], catalogue.Upgrade("tavern", opens=True))
        self.assertEqual(CAT.needs, {STONEWALL: (PALISADE,)})
        self.assertEqual(WORLD.bought, {"tavern": TAVERN})
        self.assertEqual(set(WORLD.places["tavern"]), {"decor1", "decor2", "decor3"})

    def test_a_pack_before_1_11_reads_as_before_and_sells_no_upgrade(self):
        old = copy.deepcopy(PACK)
        old["format"] = [1, 10]
        cat, said = catalogue.from_packs([old])
        self.assertEqual(said, [])
        self.assertEqual(cat.prices, PRICED.prices)
        self.assertEqual((cat.upgrades, cat.needs, cat.world("medieval").bought), ({}, {}, {}))
        self.assertIn("tavern", place.scene_order(cat.world("medieval")), "a plain scene there")

    def test_an_upgrade_not_of_its_form_is_left_out_with_a_line(self):
        good = {"name": "Hood", "scene": "smithy", "price": 1500, "view": [0, 0, 300, 200]}
        for name, ups, sold in (
            ("an id a decoration has", {"crown": good}, set()),
            ("a scene the pack lacks", {"a": {**good, "scene": "moon"}}, set()),
            ("no price", {"a": {**good, "price": None}}, set()),
            ("a price of a million", {"a": {**good, "price": 1_000_000}}, set()),
            ("opens not true", {"a": {**good, "opens": False}}, set()),
            ("after naming nothing", {"a": {**good, "after": "home.none"}}, set()),
            ("after of another scene", {"a": good, "b": {**good, "scene": "yard", "after": "a"}},
             {"a"}),
            ("two that open one scene",
             {"a": {**good, "opens": True}, "b": {**good, "opens": True}}, {"a"}),
            ("one that opens its scene and names an after",
             {"a": {**good, "opens": True, "after": "b"}, "b": {**good, "price": 600}},
             {"a", "b"}),
        ):  # fmt: skip
            with self.subTest(name):
                cat, said = catalogue.from_packs([pack(**ups)])
                self.assertEqual({d.split("/")[1] for d in cat.upgrades}, sold)
                self.assertEqual(len(said), 1, said)
                self.assertEqual(set(cat.prices) - set(PRICED.prices), {M + d for d in sold})
        many = {f"u{i}": good for i in range(catalogue.UPGRADES_MAX + 1)}
        cat, said = catalogue.from_packs([pack(**many)])
        self.assertEqual(
            (cat.upgrades, said), ({}, ["kw.medieval: more than 16 upgrades, so none is sold"])
        )

    def test_an_upgrade_in_a_scene_another_opens_waits_on_that_one_too(self):
        # None ships yet: a taproom for the tavern, and a cellar door after it.
        ups = dict(PACK["upgrades"])
        ups["home.taproom"] = {
            "name": "Taproom",
            "scene": "tavern",
            "price": 500,
            "view": [0, 0, 300, 200],
        }
        ups["home.door"] = {**ups["home.taproom"], "price": 900, "after": "home.taproom"}
        cat, said = catalogue.from_packs([pack(**ups)])
        self.assertEqual(said, [])
        self.assertEqual(cat.needs[M + "home.taproom"], (TAVERN,))
        self.assertEqual(cat.needs[M + "home.door"], (M + "home.taproom", TAVERN))
        self.assertNotIn(TAVERN, cat.needs, "the opening upgrade waits on nothing")


class WishListTest(unittest.TestCase):
    def wishes(self, have=(), order=(), off=(), needs=CAT.needs, prices=CAT.prices) -> list[str]:
        return shop.wish_list(prices, list(have), list(order), list(off), needs)

    def test_the_upgrades_take_their_turn_by_price_and_the_stone_wall_waits_for_the_palisade(self):
        got = self.wishes()
        self.assertEqual(got[:6], [TANKARD, HORSESHOE, PENNANT, FLAG, M + "birdcage", PAVILION])
        self.assertNotIn(STONEWALL, got)
        # moved to the top, it is passed over all the same
        self.assertEqual(self.wishes(order=[STONEWALL, CROWN])[:2], [CROWN, TANKARD])
        got = self.wishes(have=[PALISADE], order=[STONEWALL])
        self.assertEqual(got[0], STONEWALL)
        # with the palisade struck off, the stone wall stays out
        self.assertNotIn(STONEWALL, self.wishes(off=[PALISADE]))
        # with no word on what waits, the list is by price alone, as before
        self.assertIn(STONEWALL, shop.wish_list(CAT.prices, [], [], []))

    def test_the_rule_for_a_bought_scenes_upgrades(self):
        needs = {M + "home.taproom": (TAVERN,)}
        prices = {**CAT.prices, M + "home.taproom": 500}
        self.assertNotIn(M + "home.taproom", self.wishes(needs=needs, prices=prices))
        got = self.wishes(have=[TAVERN], needs=needs, prices=prices)
        self.assertIn(M + "home.taproom", got)


class AnswerTest(unittest.TestCase):
    def realm(self, crowns: int, *items: str) -> dict:
        r = realm_file.empty(T0)
        r["purse"]["crowns"] = crowns
        r["owned"] = owned(*items)
        return r

    def answer(self, realm, item, is_open=False):
        return shop.answer(realm, item, CAT.prices, is_open, T0, CAT.needs)

    def test_an_order_for_an_upgrade_that_waits_is_answered_needs(self):
        r, result = self.answer(self.realm(9000), STONEWALL)
        self.assertEqual((result, r["purse"]["crowns"], r["owned"]), ("needs", 9000, []))
        self.assertEqual(self.answer(self.realm(10), STONEWALL)[1], "needs", "before short")
        r, result = self.answer(self.realm(9000, PALISADE), STONEWALL)
        self.assertEqual((result, r["purse"]["crowns"]), ("bought", 5000))
        self.assertEqual(r["owned"][-1]["by"], "owner")
        self.assertEqual(self.answer(self.realm(10, PALISADE), STONEWALL)[1], "short")
        self.assertEqual(self.answer(self.realm(9000, STONEWALL), STONEWALL)[1], "owned")
        self.assertEqual(self.answer(self.realm(9000), STONEWALL, is_open=True)[1], "open")
        self.assertEqual(self.answer(self.realm(900), FLAG)[1], "bought")

    def test_an_order_for_an_upgrade_of_a_scene_not_open_is_answered_needs(self):
        needs = {M + "home.taproom": (TAVERN,)}
        prices = {**CAT.prices, M + "home.taproom": 500}
        for have, want in (((), "needs"), ((TAVERN,), "bought")):
            _, result = shop.answer(
                self.realm(900, *have), M + "home.taproom", prices, False, T0, needs
            )
            self.assertEqual(result, want)


class TavernTest(unittest.TestCase):
    """The tavern in the knight's placing: left out until it is owned, and while it is put away."""

    def test_a_bought_scene_is_left_out_until_open_and_then_comes_after_the_quiet_five(self):
        self.assertNotIn("tavern", place.scene_order(WORLD))
        self.assertNotIn("tavern", place.scene_order(WORLD, owned=[FLAG, PALISADE]))
        self.assertEqual(
            place.scene_order(WORLD, owned=[TAVERN]),
            [*QUIET_FIVE, "tavern", "cellar", "court"],
        )
        self.assertNotIn("tavern", place.scene_order(WORLD, owned=[TAVERN], away=[TAVERN]))
        # the household's own rotation, with the tavern after it
        self.assertEqual(
            place.scene_order(WORLD, ("yard", "camp", "tavern"), owned=[TAVERN]),
            ["yard", "camp", "tavern", "battlement", "house", "cellar", "smithy", "court"],
        )

    def test_nothing_is_placed_in_the_tavern_nobody_sees(self):
        # a surface item too tall for the battlement's floor place: the cellar's, or the tavern's
        dec = CAT.decorations[CANDELABRUM]
        self.assertEqual(place.place(WORLD, dec, None, {}), ("cellar", "decor2"))
        self.assertEqual(place.place(WORLD, dec, None, {}, owned=[TAVERN]), ("tavern", "decor3"))
        away = {"away": [TAVERN]}
        self.assertEqual(place.place(WORLD, dec, away, {}, owned=[TAVERN]), ("cellar", "decor2"))
        # every place of the five quiet scenes and the two others taken: to the stores, never in
        # the closed tavern
        full = {s: dict.fromkeys(p, M + "cask") for s, p in WORLD.places.items() if s != "tavern"}
        small = catalogue.Decoration(("hang", "surface", "floor"), (16, 16))
        self.assertIsNone(place.place(WORLD, small, {"placed": full}, {}))
        self.assertEqual(
            place.place(WORLD, small, {"placed": full}, {}, owned=[TAVERN]), ("tavern", "decor1")
        )


class KeeperTest(Harness):
    """The knight shopping with upgrades in the shop, poll by poll."""

    def setUp(self):
        super().setUp()
        self.keeper = shop.Keeper(self.var, self.out, self.server, catalogue=CAT)

    def test_the_knight_buys_the_upgrades_in_their_turn_one_a_poll_and_places_none(self):
        self.seed(sum(earn.LADDER))
        self.settings(economy={"wage": 0, "device_wage": 0})
        with self.assertLogs("collector", "INFO") as said:
            for _ in range(len(earn.LADDER)):
                s = self.poll()
        self.assertEqual(s["purse"], 0)
        self.assertEqual(s["wish"], None)
        by_price = sorted(CAT.prices, key=lambda d: (CAT.prices[d], d))
        self.assertEqual(s["owned"], by_price, "one a poll, cheapest first")
        self.assertLess(s["owned"].index(FLAG), s["owned"].index(STONEWALL))
        self.assertLess(s["owned"].index(PALISADE), s["owned"].index(STONEWALL))
        placed = {d for scenes in s["knight"].values() for p in scenes.values() for d in p.values()}
        self.assertEqual(placed & set(UPGRADES), set(), "an upgrade is never placed")
        self.assertTrue(placed, "the decorations are")
        lines = [line.split(":", 2)[2] for line in said.output]
        self.assertIn(f"realm: the knight bought {FLAG} for 200; up in battlement", lines)
        self.assertIn(f"realm: the knight bought {TAVERN} for 12000; up in tavern", lines)
        on_disk = self.realm_on_disk()
        self.assertEqual([o["item"] for o in on_disk["owned"]], by_price)

    def test_the_stone_wall_moved_up_waits_for_the_palisade_and_a_fault_holds_both(self):
        self.seed(5000, owned=owned(TANKARD, HORSESHOE, PENNANT, FLAG, M + "birdcage", PAVILION))
        self.settings(
            wishes={"order": [STONEWALL, PALISADE]},
            economy={"wage": 0, "device_wage": 0, "fix_reward": 0},
        )
        s = self.poll(conditions=[UNWELL])
        self.assertEqual((s["wish"], s["purse"]), ({"item": PALISADE, "price": 800}, 5000))
        s = self.poll()
        self.assertEqual((s["owned"][-1], s["wish"]["item"]), (PALISADE, STONEWALL))
        s = self.poll()
        self.assertEqual((s["owned"][-1], s["purse"]), (STONEWALL, 200))

    def test_an_early_order_is_answered_needs_and_kept_through_a_restart(self):
        self.seed(9000)
        self.settings(economy={"knight_shops": False})
        oid = "6f1c0b9e2d4a47e88a3e1c5d7b9f0a12"
        with open(os.path.join(self.server, orders.FILE), "wb") as fh:
            fh.write(orders.dump([{"id": oid, "buy": STONEWALL, "at": "2026-12-23T18:00:01Z"}]))
        s = self.poll()
        self.assertEqual(
            (s["orders"], s["purse"], s["owned"]), ([{"id": oid, "result": "needs"}], 9000, [])
        )
        # the server drops an answered order, so after a restart the answer is the file's alone
        os.remove(os.path.join(self.server, orders.FILE))
        self.keeper.close(self.at)
        self.keeper = shop.Keeper(self.var, self.out, self.server, catalogue=CAT)
        s = self.poll()
        self.assertEqual(s["orders"], [{"id": oid, "result": "needs"}], "the file keeps the answer")
        self.assertEqual(self.realm_on_disk()["answered"][0]["result"], "needs")

    def test_the_knight_hangs_nothing_in_the_tavern_until_it_is_owned_and_up(self):
        def buy(*have: str, keep=None) -> dict:
            self.keeper.realm = None
            self.seed(5000, owned=owned(*have))
            self.settings(wishes={"order": [CANDELABRUM]}, **({"keep": keep} if keep else {}))
            return self.poll()["knight"]

        self.assertEqual(buy(), {"medieval": {"cellar": {"decor2": CANDELABRUM}}})
        self.assertEqual(buy(TAVERN), {"medieval": {"tavern": {"decor3": CANDELABRUM}}})
        away = {"medieval": {"away": [TAVERN]}}
        self.assertEqual(buy(TAVERN, keep=away), {"medieval": {"cellar": {"decor2": CANDELABRUM}}})


if __name__ == "__main__":
    unittest.main()
