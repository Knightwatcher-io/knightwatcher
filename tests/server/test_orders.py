"""The server's side of orders.json, server/orders.py: the orders a wall posts, kept until the
collector answers them in state.json's realm.orders or they are ten minutes old. The file is read
with collector/orders.py's parse(), as the collector reads it. Every id and item is invented.
"""

from __future__ import annotations

import datetime as dt
import json
import os
import shutil
import tempfile
import time
import unittest

from test_server import Running

from collector import orders as shared
from server import orders

NOW = dt.datetime(2026, 12, 21, 9, 12, 31, tzinfo=dt.UTC)
A, B, C = ("6f1c0b9e2d4a47e88a3e1c5d7b9f0a12", "0123456789abcdef" * 2, "fedcba9876543210" * 2)


class StoreTest(unittest.TestCase):
    def setUp(self):
        self.folder = tempfile.mkdtemp(prefix="kw-orders-")
        self.out = os.path.join(self.folder, "out")
        os.makedirs(self.out)
        self.addCleanup(shutil.rmtree, self.folder, True)
        self.now = NOW

    def clock(self):
        return self.now

    def store(self):
        return orders.Orders(self.folder, self.out, clock=self.clock)

    def file(self):
        with open(os.path.join(self.folder, "orders.json"), "rb") as fh:
            return [o["id"] for o in shared.parse(fh.read())[0]]

    def state(self, answered):
        realm = {"on": True, "orders": [{"id": i, "result": "bought"} for i in answered]}
        data = json.dumps({"schema": 1, "realm": realm}).encode()
        with open(os.path.join(self.out, "state.json"), "wb") as fh:
            fh.write(data)
        return data

    def test_an_answered_order_goes_at_the_next_order_and_the_next_state_served(self):
        s = self.store()
        self.assertTrue(s.add(A, "kw.medieval/birdcage"))
        self.assertTrue(s.add(B, "kw.medieval/tankard"))
        self.assertEqual(self.file(), [A, B])
        self.state([A])
        self.assertTrue(s.add(C, "kw.medieval/pennant"))
        self.assertEqual(self.file(), [B, C])
        s.seen_state(self.state([B, A]))
        self.assertEqual(self.file(), [C])
        # the realm off answers in the same list, so its orders go too
        s.seen_state(json.dumps({"realm": {"on": False, "orders": [{"id": C}]}}).encode())
        self.assertEqual(self.file(), [])

    def test_an_order_unanswered_for_ten_minutes_goes_and_frees_its_place(self):
        s = self.store()
        for i in range(shared.MAX_ORDERS):
            self.assertTrue(s.add(f"{i:032x}", "kw.medieval/cage"))
        self.assertFalse(s.add(A, "kw.medieval/cage"))
        self.now += dt.timedelta(seconds=shared.MAX_AGE_S - 1)
        self.assertFalse(s.add(A, "kw.medieval/cage"), "not ten minutes yet")
        self.now += dt.timedelta(seconds=1)
        self.assertTrue(s.add(A, "kw.medieval/cage"))
        self.assertEqual(self.file(), [A])
        self.now += dt.timedelta(seconds=shared.MAX_AGE_S)
        s.seen_state(b"{}")
        self.assertEqual(self.file(), [])

    def test_the_orders_are_read_again_at_start_and_a_broken_file_is_none(self):
        self.store().add(A, "kw.medieval/cage")
        self.assertEqual([o["id"] for o in self.store().waiting()], [A])
        with open(os.path.join(self.folder, "orders.json"), "w") as fh:
            fh.write("{not json")
        with self.assertLogs("server", "WARNING") as logs:
            self.assertEqual(self.store().waiting(), [])
        self.assertIn("not JSON, so no order is read", logs.output[0])

    def test_a_folder_it_cannot_write_refuses_and_keeps_nothing(self):
        s = self.store()
        os.chmod(self.folder, 0o500)
        self.addCleanup(os.chmod, self.folder, 0o700)
        if os.access(self.folder, os.W_OK):
            self.skipTest("running as a user every folder is writable to")
        with self.assertRaises(OSError):
            s.add(A, "kw.medieval/cage")
        self.assertEqual(s.waiting(), [])


class ServedStateTest(unittest.TestCase):
    def test_serving_the_state_file_drops_what_it_answers(self):
        s = Running()
        self.addCleanup(s.close)
        h = {"Content-Type": "application/json"}
        body = json.dumps({"id": A, "buy": "kw.medieval/cage"}).encode()
        self.assertEqual(s.request("POST", "/api/realm/buy", body, h)[0], 202)
        self.assertEqual([o["id"] for o in s.httpd.orders.waiting()], [A])
        with open(os.path.join(s.out, "state.json"), "w") as fh:
            json.dump({"schema": 1, "realm": {"on": True, "orders": [{"id": A}]}}, fh)
        self.assertEqual(s.request("GET", "/data/state.json")[0], 200)
        # The server drops the order after it has sent the file, so a moment may pass.
        until = time.monotonic() + 5
        while s.httpd.orders.waiting() and time.monotonic() < until:
            time.sleep(0.01)
        self.assertEqual(s.httpd.orders.waiting(), [])
        with open(os.path.join(s.data, "orders.json"), "rb") as fh:
            self.assertEqual(shared.parse(fh.read()), ([], []))


if __name__ == "__main__":
    unittest.main()
