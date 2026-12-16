"""The realm file (collector/realm/file.py): read and written, unknown keys kept, a newer version
left alone, a damaged file set aside and the day's copy used, the 1 MiB cap, and a field out of
range mended, the bestiary's section among them. Every figure, name and time here is invented."""

import copy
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


# The same realm's bestiary. realm() has none, as a file written by 0.7.0.
BESTIARY = {
    "since": "2026-12-20T18:00:04Z",
    "last": "2026-12-23T14:20:31Z",
    "met": {
        "goblin": {"first": "2026-12-20T19:02:31Z", "count": 14},
        "fly": {"first": "2026-12-20T18:00:14Z", "count": 41873},
        "ghost": {"first": "2026-12-22T03:11:50Z", "count": 2, "up": False, "gone_s": 600},
    },
    "flies": 1204,
    "counts": {"crates": 21, "backups": 3},
    "streaks": {"watch": 2, "calm": 2, "backup": 2},
    "day": {
        "day": "2026-12-23",
        "whole": True,
        "able": True,
        "calm": True,
        "backup": True,
        "overdue": False,
    },
    "trophies": [
        {"id": "goblin.1", "at": "2026-12-20T19:02:31Z"},
        {"id": "ghost.1", "at": "2026-12-22T03:11:50Z"},
    ],
}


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

    def test_a_checks_name_is_not_written(self):
        faults = ["check:heron", "disk_full"]
        kept = realm(track={"updating": False, "streams": 1, "faults": faults})
        self.assertNotIn(b"heron", realm_file.dump(kept))
        self.assertEqual(kept["track"]["faults"], faults, "the collector's own stands")
        got = json.loads(realm_file.dump(kept))
        self.assertEqual(got, realm(track={**kept["track"], "faults": ["check", "disk_full"]}))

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


class BestiaryTest(Folder):
    """The section in the file: mended part by part, and never the purse's trouble."""

    def read(self, book) -> tuple[dict, list[str]]:
        """The realm read with book for its bestiary, the rest of it untouched; and the lines."""
        given = realm(bestiary=book)
        got, how, said = realm_file.parse(json.dumps(given).encode(), T0)
        self.assertEqual(how, "ok")
        self.assertEqual({k: v for k, v in got.items() if k != "bestiary"}, realm())
        self.assertEqual(realm_file.check(given), said, "a restore is refused with the same lines")
        realm_file.dump(got)
        return got.get("bestiary"), said

    def test_the_section_reads_back_the_same_and_a_file_without_one_is_whole(self):
        path = self.write(realm_file.FILE, realm(bestiary=BESTIARY))
        self.assertEqual(realm_file.read(path, T0), (realm(bestiary=BESTIARY), "ok", []))
        self.assertEqual(self.read(BESTIARY), (BESTIARY, []))
        # as 0.7.0 writes it
        self.assertEqual(realm_file.parse(realm_file.dump(realm()), T0), (realm(), "ok", []))
        self.assertNotIn("bestiary", realm_file.empty(T0))

    def test_keys_it_does_not_know_are_kept(self):
        book = copy.deepcopy(BESTIARY)
        book["wolves"] = [1]
        book["counts"]["feasts"] = 4
        book["met"]["ghost"]["name"] = "Old Tom"
        self.assertEqual(self.read(book), (book, []))

    def test_each_part_out_of_form_is_mended_alone_and_named(self):
        ghost, day = BESTIARY["met"]["ghost"], BESTIARY["day"]

        def put(path, value):
            return lambda b: path(b).update(value)

        met, counts, streaks = ((lambda b, k=k: b[k]) for k in ("met", "counts", "streaks"))
        whole = "is not a whole number from 0"
        for change, line, after in (
            (put(met, {"wolf": ghost}), "bestiary.met.wolf is not a creature met", {}),
            *(
                (
                    put(met, {"ghost": bad}),
                    "bestiary.met.ghost is not a creature met",
                    {"met": {k: v for k, v in BESTIARY["met"].items() if k != "ghost"}},
                )
                for bad in (
                    None,
                    {**ghost, "first": "2026-13-41T03:11:50Z"},
                    {**ghost, "count": 0},
                    {**ghost, "count": 10**15 + 1},
                    {**ghost, "up": 1},
                    {**ghost, "gone_s": 601},
                    {"first": ghost["first"], "count": 2},
                )
            ),
            *(
                (
                    put(counts, {"crates": bad}),
                    f"bestiary.counts.crates {whole}",
                    {"counts": {"crates": 0, "backups": 3}},
                )
                for bad in (-1, 1.5, "21", True, None, 10**15 + 1)
            ),
            (
                put(streaks, {"calm": -2}),
                f"bestiary.streaks.calm {whole}",
                {"streaks": {"watch": 2, "calm": 0, "backup": 2}},
            ),
            *(
                (
                    lambda b, v=bad: b.update(flies=v),
                    "bestiary.flies is not null or a whole number from 0",
                    {"flies": None},
                )
                for bad in (-1, "1204", False)
            ),
            *(
                (
                    lambda b, v=bad: b.update(day=v),
                    "bestiary.day is not a day watched",
                    {"day": None},
                )
                for bad in (
                    None,
                    [],
                    {**day, "day": "2026-02-30"},
                    {**day, "calm": "yes"},
                    {"day": 1},
                )
            ),
            *(
                (
                    lambda b, v=bad: b["trophies"].append(v),
                    "bestiary.trophies[2] is not a milestone and when",
                    {},
                )
                for bad in (
                    "troll.1",
                    {"id": ["troll.1"], "at": "2026-12-22T03:11:50Z"},
                    {"id": "wolf.1", "at": "2026-12-22T03:11:50Z"},
                    {"id": "troll.1"},
                    {"id": "goblin.1", "at": "2026-12-22T03:11:50Z"},
                )
            ),
            (lambda b: b.update(met=[]), "bestiary.met is not the creatures met", {"met": {}}),
            (lambda b: b.pop("trophies"), "bestiary.trophies is not a list", {"trophies": []}),
        ):
            book = copy.deepcopy(BESTIARY)
            change(book)
            with self.subTest(line=line, book=book):
                got, said = self.read(book)
                self.assertEqual(said, [line])
                self.assertEqual({"day": None, **got}, {**BESTIARY, **after})

    def test_one_beyond_use_starts_again_and_the_purse_stands(self):
        deep = []
        for _ in range(400):
            deep = [deep]
        for book in (
            None,
            [],
            "x",
            7,
            {},
            {**BESTIARY, "since": None},
            {**BESTIARY, "last": "yesterday"},
            {**BESTIARY, "last": "2026-02-30T10:00:00Z"},
            # what could not be written again, and would keep the purse from the disk
            {**BESTIARY, "wolves": "\ud800"},
            {**BESTIARY, "\ud800": 1},
            {**BESTIARY, "wolves": deep},
        ):
            self.assertEqual(
                self.read(book),
                (None, ["bestiary is not as the bestiary keeps it, so it starts again"]),
                str(book)[:60],
            )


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
