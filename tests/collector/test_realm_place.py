"""Where the knight puts what it buys (collector/realm/place.py): the quiet scenes first, a free
place, the owner's taking it, `away`, a trophy place left to the trophies, a lent place left to the
seasons, and the same answers as the page's fitsPlace on the kinds and sizes of the medieval pack's
places.

tests/collector/fixtures/places.json holds the medieval pack's decor places by kind and size, not
where they hang, a set of decorations' boxes and the names web/js/pack.js's fitsPlace says fit each
place, written from the page; a change to either side's rule fails here. The worlds come from the
priced fixture pack of tests/collector/fixtures/realm/, whose places have the medieval pack's kinds
and sizes. Every name is invented.
"""

import json
import os
import unittest

from collector.realm import catalogue, place
from collector.realm.catalogue import Decoration, Place

HERE = os.path.dirname(os.path.abspath(__file__))
FIXTURES = os.path.join(HERE, "fixtures")
CAT, _ = catalogue.read(os.path.join(FIXTURES, "realm"))
WORLD = CAT.world("medieval")
SMALL = Decoration(("hang", "surface", "floor"), (16, 16))
HANG = Decoration(("hang",), (40, 60))


class FitsPlaceTest(unittest.TestCase):
    def test_the_same_answers_as_the_pages_fits_place(self):
        with open(os.path.join(FIXTURES, "places.json"), encoding="utf-8") as fh:
            fixture = json.load(fh)
        decs = {
            name: Decoration(tuple(d["fits"]), tuple(d["box"]))
            for name, d in fixture["decorations"].items()
        }
        checked = 0
        for scene, places in fixture["places"].items():
            for name, p in places.items():
                pl = Place(p["kind"], p["w"], p["h"])
                want = fixture["fits"][scene][name]
                got = [d for d, dec in decs.items() if place.fits(dec, pl)]
                self.assertEqual(got, want, f"{scene}.{name}")
                checked += len(decs)
        self.assertGreater(checked, 100)

    def test_the_fixtures_places_are_the_shipped_packs(self):
        with open(os.path.join(FIXTURES, "places.json"), encoding="utf-8") as fh:
            fixture = json.load(fh)
        shipped, _ = catalogue.read()
        world = shipped.world("medieval")
        want = {s: {n: vars(p) for n, p in places.items()} for s, places in world.places.items()}
        self.assertEqual({s: p for s, p in want.items() if p}, fixture["places"])
        # the priced fixture, of the first shop, has the shipped places but the tavern's, which is
        # bought (format 1.11); the upgrades fixture has the tavern's
        self.assertEqual(world.bought, {"tavern": "kw.medieval/home.tavern"})
        plain = {s: p for s, p in world.places.items() if s not in world.bought}
        self.assertEqual(WORLD.places, plain, "the priced fixture has the shipped places")
        upgrades, _ = catalogue.read(os.path.join(FIXTURES, "upgrades"))
        self.assertEqual(
            upgrades.world("medieval").places["tavern"],
            world.places["tavern"],
            "the upgrades fixture has the tavern's",
        )


class TrophyTest(unittest.TestCase):
    def test_a_trophy_place_takes_nothing_bought_and_a_trophy_is_never_for_sale(self):
        sheet = {"name": "Sheet", "milestone": "ghost.1", "fits": ["trophy"], "box": [16, 16]}
        pack = {
            "id": "kw.medieval",
            "format": [1, 8],
            "decorations": {
                "mug": {"name": "Mug", "fits": ["hang"], "box": [16, 16], "price": 40},
                "trophy.ghost.1": sheet,
                "trophy.crow.1": {**sheet, "milestone": "crow.1", "price": 40},
            },
            "scenes": {"house": {"decor": {"trophy1": {"kind": "trophy", "w": 32, "h": 40}}}},
            "worlds": {"world.medieval": {"scenes": {"quiet": ["house"]}}},
        }
        cat, said = catalogue.from_packs([pack])
        self.assertEqual(said, ["kw.medieval/trophy.crow.1: is a trophy and priced, so not sold"])
        self.assertEqual(cat.prices, {"kw.medieval/mug": 40})
        world = cat.world("medieval")
        self.assertEqual(world.places["house"], {"trophy1": Place("trophy", 32, 40)})
        mug = cat.decorations["kw.medieval/mug"]
        self.assertIsNone(place.place(world, mug, None, {}), "to the stores")

    def test_the_shipped_pack_reads_without_a_word_and_nothing_bought_goes_on_the_trophy_wall(self):
        # The pack as it ships, of format 1.11 with its creatures, stages, trophies, seasons and
        # upgrades.
        with open(os.path.join(catalogue.PACKS, "medieval.pack.json"), encoding="utf-8") as fh:
            pack = json.load(fh)["pack"]
        self.assertEqual(pack["format"], [1, 11])
        self.assertTrue(any(m["role"] == "creature" for m in pack["cast"].values()))
        trophies = {f"kw.medieval/{n}" for n, d in pack["decorations"].items() if "milestone" in d}
        self.assertEqual(len(trophies), 13)
        cat, said = catalogue.read()
        self.assertEqual(said, [])
        self.assertEqual(trophies & set(cat.prices), set(), "none is for sale")
        world = cat.world("medieval")
        walls = [n for n, p in world.places["house"].items() if p.kind == "trophy"]
        self.assertEqual(len(walls), 6)
        # everything for sale bought in turn, but the home upgrades (format 1.11), which are drawn
        # in their scenes and never placed, the tavern among them, which opens its own scene; then
        # small items of every kind until nothing is free
        self.assertEqual(len(cat.upgrades), 7)
        self.assertEqual(world.bought, {"tavern": "kw.medieval/home.tavern"})
        self.assertEqual(set(cat.upgrades) & set(cat.decorations), set())
        knight: dict = {}
        queue = [(n, cat.decorations[n]) for n in sorted(cat.prices) if n not in cat.upgrades]
        queue += [(f"kw.test/small-{n}", SMALL) for n in range(40)]
        up = 0
        for name, item in queue:
            at = place.place(world, item, None, knight)
            if at is None:
                continue
            scene, where = at
            self.assertNotEqual(world.places[scene][where].kind, "trophy", name)
            knight.setdefault(scene, {})[where] = name
            up += 1
        self.assertGreater(up, 5)
        self.assertIsNone(place.place(world, SMALL, None, knight), "only trophy places are free")
        # once the tavern is owned its three places are open to the knight, and no trophy place is
        tavern = ["kw.medieval/home.tavern"]
        for where in ("decor1", "decor2", "decor3"):
            self.assertEqual(
                place.place(world, SMALL, None, knight, owned=tavern), ("tavern", where)
            )
            knight.setdefault("tavern", {})[where] = f"kw.test/tavern-{where}"
        self.assertIsNone(place.place(world, SMALL, None, knight, owned=tavern))


class LentTest(unittest.TestCase):
    def test_the_knight_keeps_off_lent_places_and_takes_a_place_a_season_fills(self):
        # A pack of format 1.10: a lent wreath with no price, two lent places, one of them still,
        # and Midwinter's layout filling the decoration place as well.
        wreath = {"name": "Wreath", "fits": ["hang"], "box": [40, 40], "lent": True}
        pack = {
            "id": "kw.medieval",
            "format": [1, 10],
            "decorations": {
                "mug": {"name": "Mug", "fits": ["hang"], "box": [16, 16], "price": 40},
                "season.wreath": wreath,
            },
            "scenes": {
                "camp": {
                    "decor": {
                        "season1": {"kind": "hang", "w": 64, "h": 84, "lent": True, "still": True},
                        "season2": {"kind": "hang", "w": 48, "h": 46, "lent": True},
                        "decor1": {"kind": "hang", "w": 64, "h": 80},
                    }
                }
            },
            "worlds": {
                "world.medieval": {
                    "scenes": {"quiet": ["camp"]},
                    "seasons": {
                        "midwinter": {
                            "layout": {
                                "camp": {
                                    "season1": "season.wreath",
                                    "season2": "season.wreath",
                                    "decor1": "season.wreath",
                                }
                            }
                        }
                    },
                }
            },
        }
        cat, said = catalogue.from_packs([pack])
        self.assertEqual(said, [])
        self.assertEqual(cat.prices, {"kw.medieval/mug": 40}, "the lent wreath is never sold")
        world = cat.world("medieval")
        self.assertEqual(world.places["camp"], {"decor1": Place("hang", 64, 80)})
        self.assertEqual(world.layout, {})
        mug = cat.decorations["kw.medieval/mug"]
        self.assertEqual(place.place(world, mug, None, {}), ("camp", "decor1"))
        # with the decoration place the owner's, the lent places stay empty and the mug is stored
        owner = {"placed": {"camp": {"decor1": "kw.medieval/cask"}}}
        self.assertIsNone(place.place(world, mug, owner, {}))


class PlaceTest(unittest.TestCase):
    def test_the_quiet_scenes_first_in_the_worlds_turns_then_the_decorate_pages_order(self):
        self.assertEqual(
            place.scene_order(WORLD),
            ["battlement", "camp", "house", "yard", "smithy", "cellar", "court"],
        )
        # the household's rotation, of the quiet scenes alone
        self.assertEqual(
            place.scene_order(WORLD, ("yard", "cellar", "camp")),
            ["yard", "camp", "battlement", "house", "cellar", "smithy", "court"],
        )

    def test_the_first_free_place_that_fits(self):
        # The battlement's floor place holds the lantern and the camp's first the horn, by the
        # world's own layout, so a small item goes to the camp's second.
        self.assertEqual(place.place(WORLD, SMALL, None, {}), ("camp", "decor2"))
        # the camp's second is 64 by 64: an item 60 tall fits it, one 90 tall goes to the yard's
        self.assertEqual(place.place(WORLD, HANG, None, {}), ("camp", "decor2"))
        tall = Decoration(("hang",), (40, 90))
        self.assertEqual(place.place(WORLD, tall, None, {}), ("yard", "decor2"))
        self.assertIsNone(place.place(WORLD, Decoration(("floor",), (65, 10)), None, {}))

    def test_a_place_the_owner_or_the_knight_holds_is_not_free(self):
        owner = {"placed": {"camp": {"decor2": "kw.medieval/cask"}}}
        self.assertEqual(place.place(WORLD, SMALL, owner, {}), ("yard", "decor2"))
        knight = {"camp": {"decor2": "kw.medieval/tankard"}}
        self.assertEqual(place.place(WORLD, SMALL, None, knight), ("yard", "decor2"))

    def test_a_default_place_frees_when_its_item_is_away_or_placed_elsewhere(self):
        # the battlement's lantern, by the layout, put away or moved: its place is free
        away = {"away": ["kw.medieval/lantern"]}
        self.assertEqual(place.place(WORLD, SMALL, away, {}), ("battlement", "decor1"))
        moved = {"placed": {"court": {"decor1": "kw.medieval/lantern"}}}
        self.assertEqual(place.place(WORLD, SMALL, moved, {}), ("battlement", "decor1"))

    def test_the_knights_placements_the_owner_took_over(self):
        knight = {
            "camp": {"decor2": "kw.medieval/tankard"},
            "yard": {"decor2": "kw.medieval/pennant"},
            "cellar": {"decor2": "kw.medieval/hourglass"},
            "court": {"decor1": "kw.medieval/antlers"},
        }
        entry = {
            "placed": {
                "camp": {"decor2": "kw.medieval/cask"},  # its place taken
                "house": {"decor1": "kw.medieval/pennant"},  # its item moved
            },
            "away": ["kw.medieval/hourglass"],  # its item put away
        }
        self.assertEqual(
            place.taken(knight, entry),
            [
                ("camp", "decor2", "kw.medieval/tankard"),
                ("yard", "decor2", "kw.medieval/pennant"),
                ("cellar", "decor2", "kw.medieval/hourglass"),
            ],
        )
        self.assertEqual(place.taken(knight, None), [])
        self.assertEqual(place.taken(knight, {"placed": "not a table", "away": "x"}), [])


if __name__ == "__main__":
    unittest.main()
