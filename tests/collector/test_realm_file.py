"""The realm file (collector/realm/file.py): read and written, unknown keys kept, a newer version
left alone, a damaged file set aside and the day's copy used, the 1 MiB cap, and a field out of
range mended. Every figure, name and time here is invented."""

import datetime as dt
import json
import os
import tempfile
import unittest

from collector.realm import file as realm_file

T0 = dt.datetime(2026, 12, 23, 14, 20, 31, tzinfo=dt.UTC)
TANKARD = "kw.medieval/tankard"
BIRDCAGE = "kw.medieval/birdcage"


def realm(**over) -> dict:
    """A realm as the collector writes it after a few days."""
    out = {
        "v": 1,
        "created": "2026-12-20T18:00:04Z",
        "purse": {"crowns": 412, "carry": 377315},
        "earned": 1532,
        "renown": {"days": 3, "fixes": 2},
        "owned": [
            {"item": TANKARD, "at": "2026-12-20T20:51:14Z", "by": "knight"},
            {"item": BIRDCAGE, "at": "2026-12-21T09:12:40Z", "by": "owner"},
        ],
        "knight": {"medieval": {"camp": {"decor2": TANKARD}}},
        "watch": {
            "day": "2026-12-23",
            "since": "2026-12-23T00:00:00Z",
            "last": "2026-12-23T14:20:31Z",
            "clean": True,
        },
        "track": {"updating": False, "streams": 1, "faults": ["backup_overdue"]},
        "today": {
            "day": "2026-12-23",
            "crowns": {"wage": 196, "goblin": 6},
            "counts": {"goblin": 3, "flies": 140},
            "carry": {"wage": 120000},
        },
        "answered": [
            {
                "id": "6f1c0b9e2d4a47e88a3e1c5d7b9f0a12",
                "result": "bought",
                "at": "2026-12-21T09:12:40Z",
            }
        ],
        "admin": None,
    }
    out.update(over)
    return out


class Folder(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.dir = self.tmp.name

    def write(self, name: str, data) -> str:
        path = os.path.join(self.dir, name)
        raw = data if isinstance(data, bytes) else realm_file.dump(data)
        with open(path, "wb") as fh:
            fh.write(raw)
        return path


class ReadTest(Folder):
    def test_a_realm_written_reads_back_the_same(self):
        r = realm()
        got, how, mended = realm_file.parse(realm_file.dump(r), T0)
        self.assertEqual((got, how, mended), (r, "ok", []))
        self.assertEqual(realm_file.check(r), [])

    def test_keys_it_does_not_know_are_kept(self):
        r = realm(trophies={"wall": ["kw.medieval/goblin-ear"]})
        r["purse"]["gems"] = 3
        got, how, _ = realm_file.parse(realm_file.dump(r), T0)
        self.assertEqual(how, "ok")
        self.assertEqual(got["trophies"], {"wall": ["kw.medieval/goblin-ear"]})
        self.assertEqual(got["purse"]["gems"], 3)

    def test_a_new_realm_is_whole_and_reads(self):
        new = realm_file.empty(T0)
        self.assertEqual(realm_file.check(new), [])
        self.assertEqual(new["created"], "2026-12-23T14:20:31Z")
        self.assertEqual(new["purse"], {"crowns": 0, "carry": 0})

    def test_a_field_out_of_range_is_mended_and_the_rest_stands(self):
        r = realm(earned=-5)
        r["purse"] = {"crowns": -40, "carry": 2_000_000}
        r["owned"].append({"item": "not a long name", "at": "2026-12-22T01:30:09Z", "by": "knight"})
        r["owned"].append(dict(r["owned"][0]))
        r["knight"]["medieval"]["yard"] = {"decor2": "kw.medieval/pennant"}  # not owned
        r["answered"].append({"id": "x", "result": "bought", "at": "2026-12-21T09:12:40Z"})
        r["watch"] = {"day": "yesterday"}
        got, how, mended = realm_file.parse(realm_file.dump(r), T0)
        self.assertEqual(how, "ok")
        self.assertEqual(got["purse"], {"crowns": 0, "carry": 0})
        self.assertEqual(got["earned"], 0)
        self.assertEqual([o["item"] for o in got["owned"]], [TANKARD, BIRDCAGE])
        self.assertEqual(got["knight"], {"medieval": {"camp": {"decor2": TANKARD}}})
        self.assertEqual(len(got["answered"]), 1)
        self.assertNotIn("watch", got)  # earning starts the day on watch again, not clean
        self.assertEqual(got["renown"], r["renown"])
        self.assertEqual(len(mended), 8, mended)
        self.assertEqual(realm_file.check(r), mended)

    def test_a_file_that_cannot_be_read_is_damaged(self):
        for data, why in (
            (b"{not json", "not JSON"),
            (b"[1, 2]", "not an object"),
            (json.dumps(realm(owned={})).encode(), "owned is of the wrong type"),
            (json.dumps(realm(purse={"crowns": 1.5, "carry": 0})).encode(), "purse.crowns"),
            (json.dumps(realm(v=True)).encode(), "v is of the wrong type"),
            (json.dumps({**realm(), "v": 0}).encode(), "v is not a version"),
        ):
            got, how, said = realm_file.parse(data, T0)
            self.assertEqual((got, how), (None, "damaged"), data[:40])
            self.assertTrue(any(why in s for s in said), said)

    def test_a_file_over_a_mebibyte_is_damaged(self):
        path = self.write(realm_file.FILE, b" " * (realm_file.MAX_FILE + 1))
        got, how, _ = realm_file.read(path, T0)
        self.assertEqual((got, how), (None, "damaged"))

    def test_a_newer_version_is_left_alone(self):
        got, how, _ = realm_file.parse(realm_file.dump(realm(v=2)), T0)
        self.assertEqual((got, how), (None, "newer"))
        self.assertEqual(realm_file.check(realm(v=2)), ["v is not 1"])


class AdminFileTest(unittest.TestCase):
    def test_a_restore_and_a_reset_read_back(self):
        oid = "c03e5a71f9d24b6c8e0a2b4d6f8a1c3e"
        got = realm_file.admin_parse(realm_file.admin_dump(oid, "restore", realm()))
        self.assertEqual(got, ({"id": oid, "do": "restore", "realm": realm()}, None))
        got = realm_file.admin_parse(realm_file.admin_dump(oid, "reset"))
        self.assertEqual(got, ({"id": oid, "do": "reset"}, None))

    def test_what_cannot_be_used(self):
        oid = "c03e5a71f9d24b6c8e0a2b4d6f8a1c3e"
        for body in (
            b"{",
            json.dumps({"v": 2, "id": oid, "do": "reset"}).encode(),
            json.dumps({"v": 1, "id": "X" * 32, "do": "reset"}).encode(),
            json.dumps({"v": 1, "id": oid, "do": "reset", "realm": {}}).encode(),
            json.dumps({"v": 1, "id": oid, "do": "restore"}).encode(),
            json.dumps({"v": 1, "id": oid, "do": "undo"}).encode(),
            b" " * (realm_file.ADMIN_MAX + 1),
        ):
            action, why = realm_file.admin_parse(body)
            self.assertIsNone(action)
            self.assertTrue(why, body[:40])

    def test_an_admin_id_out_of_form_is_mended(self):
        got, how, mended = realm_file.parse(realm_file.dump(realm(admin="not an id")), T0)
        self.assertEqual(
            (how, got["admin"], mended), ("ok", None, ["admin is not an admin action's id"])
        )


class LoadTest(Folder):
    def test_a_missing_file_is_a_new_realm(self):
        got, problem, _ = realm_file.load(self.dir, T0)
        self.assertEqual(got, realm_file.empty(T0))
        self.assertIsNone(problem)

    def test_a_good_file_is_used_and_a_mended_one_says_so_in_the_log(self):
        self.write(realm_file.FILE, realm(earned=-1))
        got, problem, said = realm_file.load(self.dir, T0)
        self.assertEqual(got["earned"], 0)
        self.assertIsNone(problem)
        self.assertEqual(said, ["realm file mended: earned is below 0"])

    def test_a_damaged_file_is_set_aside_and_the_days_copy_used(self):
        self.write(realm_file.FILE, b"\x00\x01 a power cut")
        self.write(realm_file.YESTERDAY, realm())
        got, problem, _ = realm_file.load(self.dir, T0)
        self.assertEqual(got, realm())
        self.assertEqual(problem, realm_file.SET_ASIDE)
        aside = os.path.join(self.dir, "realm.damaged-20261223T142031Z.json")
        with open(aside, "rb") as fh:
            self.assertEqual(fh.read(), b"\x00\x01 a power cut")
        self.assertFalse(os.path.exists(os.path.join(self.dir, realm_file.FILE)))

    def test_with_no_good_copy_it_starts_afresh(self):
        self.write(realm_file.FILE, b"{")
        self.write(realm_file.YESTERDAY, b"{")
        got, problem, _ = realm_file.load(self.dir, T0)
        self.assertEqual(got, realm_file.empty(T0))
        self.assertEqual(problem, realm_file.SET_ASIDE_EMPTY)

    def test_a_newer_file_is_left_as_it_is(self):
        path = self.write(realm_file.FILE, realm(v=2))
        with open(path, "rb") as fh:
            before = fh.read()
        got, problem, _ = realm_file.load(self.dir, T0)
        self.assertIsNone(got)
        self.assertEqual(problem, realm_file.NEWER)
        with open(path, "rb") as fh:
            self.assertEqual(fh.read(), before)
        self.assertEqual(sorted(os.listdir(self.dir)), [realm_file.FILE])


if __name__ == "__main__":
    unittest.main()
