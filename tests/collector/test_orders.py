"""The owner's orders (collector/orders.py, and their answers in collector/realm/shop.py): the
file's form, each order applied once and oldest first, every answer, and an order made while the
realm is off answered `off` and never applied later. Every id, name and time is invented."""

import json
import os
import unittest

from test_realm_shop import CAT, Harness

from collector import orders
from collector.realm import file as realm_file
from collector.realm import shop

A = "6f1c0b9e2d4a47e88a3e1c5d7b9f0a12"
B = "0a9b8c7d6e5f40312a3b4c5d6e7f8091"
C = "c0ffee00c0ffee00c0ffee00c0ffee00"
D = "d00dfeedd00dfeedd00dfeedd00dfeed"
BIRDCAGE, CROWN, TANKARD = "kw.medieval/birdcage", "kw.medieval/crown", "kw.medieval/tankard"


def order(oid: str, buy: str, at: str = "2026-12-23T18:00:01Z") -> dict:
    return {"id": oid, "buy": buy, "at": at}


class FileTest(unittest.TestCase):
    def test_orders_read_back_oldest_first(self):
        both = [order(A, BIRDCAGE, "2026-12-23T18:00:09Z"), order(B, CROWN, "2026-12-23T18:00:02Z")]
        got, problems = orders.parse(orders.dump(both))
        self.assertEqual(([o["id"] for o in got], problems), ([B, A], []))

    def test_a_bad_order_is_left_out_and_the_rest_kept(self):
        raw = {
            "v": 1,
            "orders": [
                order(A, BIRDCAGE),
                order(A, CROWN),  # the same id again
                order("A" * 32, CROWN),
                order(C, "a crown"),
                order(D, "kw.medieval/" + "x" * 80),
                {"id": B, "buy": CROWN},
                order(B, CROWN, "today"),
            ],
        }
        got, problems = orders.parse(json.dumps(raw).encode())
        self.assertEqual([o["id"] for o in got], [A])
        self.assertEqual(len(problems), 6, problems)

    def test_a_file_that_cannot_be_read_holds_no_order(self):
        for data in (b"{", b"[]", b'{"v": 2, "orders": []}', b" " * (orders.MAX_FILE + 1)):
            got, problems = orders.parse(data)
            self.assertEqual(got, [])
            self.assertEqual(len(problems), 1)


class AnswerTest(Harness):
    def order(self, *given: dict) -> None:
        path = os.path.join(self.server, orders.FILE)
        with open(path, "wb") as fh:
            fh.write(orders.dump(given))
        os.utime(path, ns=(0, int(self.at.timestamp() * 1e9) + len(given)))

    def answers(self, section: dict) -> dict:
        return {o["id"]: o["result"] for o in section["orders"]}

    def test_every_answer(self):
        self.seed(400, owned=[{"item": TANKARD, "at": "2026-12-22T10:00:00Z", "by": "knight"}])
        self.settings(economy={"knight_shops": False})
        self.order(
            order(A, BIRDCAGE, "2026-12-23T18:00:01Z"),  # 300 of 400
            order(B, CROWN, "2026-12-23T18:00:02Z"),  # 20,000: short
            order(C, TANKARD, "2026-12-23T18:00:03Z"),  # owned already
            order(D, "kw.elsewhere/lute", "2026-12-23T18:00:04Z"),  # not sold
        )
        s = self.poll()
        self.assertEqual(self.answers(s), {A: "bought", B: "short", C: "owned", D: "unknown"})
        self.assertEqual(s["purse"], 100)
        self.assertEqual(s["owned"], [TANKARD, BIRDCAGE])
        self.assertEqual([o["id"] for o in s["orders"]], [D, C, B, A])  # newest first
        bought = self.realm_on_disk()["owned"][-1]
        self.assertEqual((bought["item"], bought["by"]), (BIRDCAGE, "owner"))
        self.assertEqual(s["knight"], {}, "the owner's item is not the knight's to place")

    def test_an_order_is_applied_once_whatever_the_file_still_holds(self):
        self.seed(700)
        self.settings(economy={"knight_shops": False})
        self.order(order(A, BIRDCAGE))
        self.assertEqual(self.poll()["purse"], 400)
        self.order(order(A, BIRDCAGE), order(B, "kw.medieval/hourglass"))
        s = self.poll()
        self.assertEqual((s["purse"], self.answers(s)), (400, {A: "bought", B: "short"}))
        # a restart reads the answers from the realm file
        self.keeper = shop.Keeper(self.var, self.out, self.server, catalogue=CAT)
        self.assertEqual(self.poll()["purse"], 400)

    def test_everything_open_answers_open(self):
        self.seed(400)
        self.config = self.make({"realm": {"open": True}})
        self.order(order(A, BIRDCAGE))
        s = self.poll()
        self.assertEqual((self.answers(s), s["purse"], s["owned"]), ({A: "open"}, 400, []))

    def test_an_order_made_while_the_realm_is_off_is_answered_off_and_never_applied(self):
        self.seed(400)
        self.settings(economy={"knight_shops": False})
        self.config = self.make({"realm": {"enabled": False}})
        self.order(order(A, BIRDCAGE))
        s = self.poll()
        kept = {"owned": [], "bought": [], "knight": {}, "trophies": []}
        self.assertEqual(s, {"on": False, **kept, "orders": [{"id": A, "result": "off"}]})
        self.config = self.make({})
        s = self.poll()
        self.assertEqual((s["purse"], s["owned"]), (400, []))
        self.assertNotIn(A, [a["id"] for a in self.realm_on_disk()["answered"]])

    def test_a_damaged_orders_file_is_logged_and_nothing_is_applied(self):
        self.seed(400)
        self.settings(economy={"knight_shops": False})
        with open(os.path.join(self.server, orders.FILE), "wb") as fh:
            fh.write(b"{")
        with self.assertLogs("collector", "WARNING") as said:
            s = self.poll()
        self.assertEqual((s["orders"], s["purse"]), ([], 400))
        self.assertIn("orders.json: not JSON", said.output[0])

    def test_the_answers_kept_are_capped(self):
        self.seed(0)
        self.settings(economy={"knight_shops": False})
        many = [order(f"{i:032x}", CROWN, f"2026-12-23T17:{i % 60:02d}:00Z") for i in range(16)]
        for start in range(0, 80, 16):
            self.order(*[dict(o, id=f"{int(o['id'], 16) + start:032x}") for o in many])
            s = self.poll()
        self.assertEqual(len(s["orders"]), shop.ANSWERS_SHOWN)
        self.assertEqual(len(self.realm_on_disk()["answered"]), realm_file.ANSWERED_MAX)


if __name__ == "__main__":
    unittest.main()
