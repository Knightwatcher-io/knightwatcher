"""The bundled server, server/app.py, run on the loopback for each test class.

Every request goes through a real socket with http.client, so that a target such as /../ reaches
the server exactly as written. The page is a small invented one, the collector's output folder
holds an invented state.json, and the server's own folder is a temporary one.
"""

from __future__ import annotations

import contextlib
import http.client
import io
import json
import logging
import os
import shutil
import tempfile
import threading
import tomllib
import unittest

from collector import config, orders
from server import app, stamp
from server.store import FILE

logging.getLogger("server").addHandler(logging.NullHandler())
logging.getLogger("server").propagate = False

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
STATE = {"schema": 1, "generated_at": "2026-01-15T21:00:00Z", "interval_s": 10}


class Running:
    """A server on 127.0.0.1 and a free port, over folders of its own."""

    def __init__(self, web: str | None = None, hosts: str = "knightwatcher.example.com"):
        self.hosts = app.parse_hosts(hosts)[0]
        self.base = tempfile.mkdtemp(prefix="kw-server-")
        self.web = web or os.path.join(self.base, "web")
        if web is None:
            os.makedirs(os.path.join(self.web, "css"))
            os.makedirs(os.path.join(self.web, "data"))
            with open(os.path.join(self.web, "index.html"), "w") as fh:
                fh.write('<meta name="kw-version" content="dev">\n<script src="a.js"></script>\n')
            with open(os.path.join(self.web, "a.js"), "w") as fh:
                fh.write("'use strict';\n")
            with open(os.path.join(self.web, "css", "s.css"), "w") as fh:
                fh.write("body{}\n")
            with open(os.path.join(self.web, "data", "state.json"), "w") as fh:
                fh.write('{"from": "web/data, which is never served"}\n')
            with open(os.path.join(self.web, "notes.md"), "w") as fh:
                fh.write("a type the server does not serve\n")
            stamp.stamp(self.web)
        self.out = os.path.join(self.base, "out")
        self.data = os.path.join(self.base, "data")
        os.makedirs(os.path.join(self.out, "packs"))
        os.makedirs(self.data)
        with open(os.path.join(self.out, "state.json"), "w") as fh:
            json.dump(STATE, fh)
        with open(os.path.join(self.out, "packs", "index.json"), "w") as fh:
            fh.write('{"packs": []}\n')
        with open(os.path.join(self.out, "memory.json"), "w") as fh:
            fh.write('{"private": true}\n')
        with open(os.path.join(self.base, "secret.txt"), "w") as fh:
            fh.write("outside every served folder\n")
        os.symlink(
            os.path.join(self.base, "secret.txt"), os.path.join(self.out, "packs", "link.json")
        )
        self.start()

    def start(self) -> None:
        self.httpd = app.Server(
            ("127.0.0.1", 0),
            app.load_web(self.web),
            self.out,
            app.Store(self.data),
            hosts=self.hosts,
        )
        self.port = self.httpd.server_address[1]
        self.thread = threading.Thread(target=self.httpd.serve_forever, args=(0.05,), daemon=True)
        self.thread.start()

    def stop(self) -> None:
        self.httpd.shutdown()
        self.httpd.server_close()

    def close(self) -> None:
        self.stop()
        shutil.rmtree(self.base, ignore_errors=True)

    def request(self, method, target, body=None, headers=None):
        """(status, headers, body bytes) for one request on a fresh connection."""
        c = http.client.HTTPConnection("127.0.0.1", self.port, timeout=5)
        try:
            c.putrequest(method, target, skip_host=True, skip_accept_encoding=True)
            h = {"Host": f"127.0.0.1:{self.port}", **(headers or {})}
            if body is not None:
                h.setdefault("Content-Length", str(len(body)))
            for k, v in h.items():
                if v is not None:
                    c.putheader(k, v)
            c.endheaders(body)
            r = c.getresponse()
            return r.status, r, r.read()
        finally:
            c.close()

    def put(self, payload, headers=None):
        body = payload if isinstance(payload, bytes) else json.dumps(payload).encode()
        h = {"Content-Type": "application/json", **(headers or {})}
        status, r, data = self.request("PUT", "/api/settings", body, h)
        return status, r, json.loads(data) if data else None


class ServerCase(unittest.TestCase):
    def setUp(self):
        self.s = Running()
        self.addCleanup(self.s.close)


class StaticTest(ServerCase):
    def test_the_page_is_served_with_its_types_and_the_index_at_the_root(self):
        status, r, body = self.s.request("GET", "/")
        self.assertEqual(status, 200)
        self.assertEqual(r.getheader("Content-Type"), "text/html; charset=utf-8")
        self.assertIn(b'content="', body)
        self.assertNotIn(b'content="dev"', body, "the copy is stamped")
        self.assertEqual(r.getheader("Cache-Control"), "no-cache")
        self.assertEqual(self.s.request("GET", "/index.html")[2], body)
        status, r, body = self.s.request("GET", "/a.js")
        self.assertEqual(
            (status, r.getheader("Content-Type")), (200, "text/javascript; charset=utf-8")
        )
        status, r, _ = self.s.request("GET", "/css/s.css")
        self.assertEqual((status, r.getheader("Content-Type")), (200, "text/css; charset=utf-8"))
        status, r, body = self.s.request("GET", "/version.json")
        self.assertEqual((status, r.getheader("Cache-Control")), (200, "no-cache"))
        self.assertRegex(json.loads(body)["version"], r"^[0-9a-f]{12}$")
        for header in ("X-Content-Type-Options", "Content-Security-Policy", "Referrer-Policy"):
            self.assertTrue(r.getheader(header), header)

    def test_a_versioned_address_may_be_kept_and_a_plain_one_is_asked_for_again(self):
        _, r, _ = self.s.request("GET", "/a.js?v=0123456789ab")
        self.assertEqual(r.getheader("Cache-Control"), "public, max-age=31536000, immutable")
        _, r, _ = self.s.request("GET", "/a.js")
        self.assertEqual(r.getheader("Cache-Control"), "no-cache")
        _, r, _ = self.s.request("GET", "/index.html?v=0123456789ab")
        self.assertEqual(r.getheader("Cache-Control"), "no-cache", "never for the index")

    def test_a_conditional_request_gets_304_with_no_body(self):
        _, r, _ = self.s.request("GET", "/a.js")
        tag = r.getheader("ETag")
        status, r, body = self.s.request("GET", "/a.js", headers={"If-None-Match": tag})
        self.assertEqual((status, body), (304, b""))
        status, _, _ = self.s.request("GET", "/a.js", headers={"If-None-Match": '"other"'})
        self.assertEqual(status, 200)

    def test_head_gives_the_headers_alone(self):
        status, r, body = self.s.request("HEAD", "/a.js")
        self.assertEqual((status, body), (200, b""))
        self.assertEqual(r.getheader("Content-Length"), str(len(b"'use strict';\n")))

    def test_no_folder_is_listed(self):
        for target in (
            "/css",
            "/css/",
            "/data",
            "/data/",
            "/data/packs",
            "/data/packs/",
            "/api",
            "/api/",
        ):
            status, _, body = self.s.request("GET", target)
            self.assertEqual((status, body), (404, b"Not found\n"), target)

    def test_a_file_of_a_type_not_listed_and_web_data_are_not_served(self):
        self.assertEqual(self.s.request("GET", "/notes.md")[0], 404)
        # web/data/ in the image is never the collector's folder
        status, _, body = self.s.request("GET", "/data/state.json")
        self.assertEqual(status, 200)
        self.assertEqual(json.loads(body), STATE)

    def test_no_path_reaches_outside_the_served_files(self):
        targets = [
            "/../secret.txt",
            "/../../../../etc/passwd",
            "/%2e%2e/secret.txt",
            "/%2E%2E/%2E%2E/etc/passwd",
            "/css/../../secret.txt",
            "/css/%2e%2e/%2e%2e/secret.txt",
            "/data/../secret.txt",
            "/data/../../secret.txt",
            "/data/packs/../state.json",
            "/data/packs/..%2fstate.json",
            "/data/packs/%2e%2e%2f%2e%2e%2fsecret.txt",
            "/data/packs/..%5c..%5csecret.txt",
            "/data/./state.json",
            "/data/memory.json",
            "/data/packs/link.json",
            "/data/packs/.hidden.json",
            "/data/packs/index.json%00.png",
            "//etc/passwd",
            "/data//state.json",
            "/./index.html",
            "/data/" + FILE,
            "/" + FILE,
            "http://127.0.0.1/../secret.txt",
            "../secret.txt",
            "*",
        ]
        for target in targets:
            status, _, body = self.s.request("GET", target)
            self.assertEqual(status, 404, target)
            self.assertNotIn(b"outside every served folder", body, target)
            self.assertNotIn(b"private", body, target)

    def test_the_collectors_output_is_served_fresh(self):
        status, r, body = self.s.request("GET", "/data/state.json")
        self.assertEqual((status, r.getheader("Cache-Control")), (200, "no-cache"))
        self.assertEqual(r.getheader("Content-Type"), "application/json")
        tag = r.getheader("ETag")
        with open(os.path.join(self.s.out, "state.json"), "w") as fh:
            json.dump({**STATE, "interval_s": 30}, fh)
        status, _, body = self.s.request("GET", "/data/state.json", headers={"If-None-Match": tag})
        self.assertEqual(status, 200, "a new file is not the one the tag named")
        self.assertEqual(json.loads(body)["interval_s"], 30)
        status, _, body = self.s.request("GET", "/data/packs/index.json")
        self.assertEqual((status, body), (200, b'{"packs": []}\n'))

    def test_a_missing_state_file_is_404(self):
        os.unlink(os.path.join(self.s.out, "state.json"))
        self.assertEqual(self.s.request("GET", "/data/state.json")[0], 404)

    def test_other_methods_are_refused(self):
        for method in ("POST", "DELETE", "PATCH", "OPTIONS", "TRACE"):
            status, r, _ = self.s.request(method, "/index.html")
            self.assertEqual((status, r.getheader("Allow")), (405, "GET, HEAD"), method)
            status, r, _ = self.s.request(method, "/api/settings")
            self.assertEqual((status, r.getheader("Allow")), (405, "GET, HEAD, PUT"), method)
        status, _, _ = self.s.request(
            "PUT", "/index.html", b"{}", {"Content-Type": "application/json"}
        )
        self.assertEqual(status, 405)
        self.assertEqual(self.s.request("BREW", "/")[0], 501)


NAME_ONE = "name one or more of look, display, quiet, scenes, economy, keep, wishes or dates"


class SettingsApiTest(ServerCase):
    def get(self):
        status, r, body = self.s.request("GET", "/api/settings")
        self.assertEqual(status, 200)
        return r, json.loads(body)

    def test_an_empty_store_gives_eight_empty_sections(self):
        r, body = self.get()
        self.assertEqual(
            body,
            {
                "v": 1,
                "look": {},
                "display": {},
                "quiet": {},
                "scenes": {},
                "economy": {},
                "keep": {},
                "wishes": {},
                "dates": {},
            },
        )
        self.assertEqual(r.getheader("Content-Type"), "application/json; charset=utf-8")
        self.assertEqual(r.getheader("Cache-Control"), "no-cache")

    def test_a_put_replaces_the_sections_it_names_and_leaves_the_rest(self):
        status, _, body = self.s.put(
            {"look": {"tabard": "teal", "skin": "tan"}, "display": {"clock": 12}}
        )
        self.assertEqual(status, 200)
        self.assertEqual(body["look"], {"tabard": "teal", "skin": "tan"})
        status, _, body = self.s.put({"v": 1, "look": {"plume": "gold"}})
        self.assertEqual(status, 200)
        want = {
            "v": 1,
            "look": {"plume": "gold"},
            "display": {"clock": 12},
            "quiet": {},
            "scenes": {},
            "economy": {},
            "keep": {},
            "wishes": {},
            "dates": {},
        }
        self.assertEqual(body, want)
        self.assertEqual(self.get()[1], want)
        status, _, body = self.s.put(
            {
                "display": {},
                "quiet": {"scenes": ["camp", "yard"], "minutes": 5},
                "scenes": {"cpu_hot": "camp"},
            }
        )
        self.assertEqual(body["display"], {}, "an empty section clears it")
        self.assertEqual(body["quiet"], {"scenes": ["camp", "yard"], "minutes": 5})
        self.assertEqual(body["scenes"], {"cpu_hot": "camp"})

    def test_the_world_its_parts_and_long_names_are_taken(self):
        look = {
            "world": "kw.cyber/world.neon",
            "monarch": "kw.medieval/patron.b",
            "props": "medieval",
            "items": {"main": "kw.base/main.arming"},
            "devices": {"camera": "kw.cyber/props.neon"},
        }
        status, _, body = self.s.put(
            {
                "look": look,
                "quiet": {"scenes": ["kw.cyber/roof"]},
                "scenes": {"cpu_hot": "kw.x/lab"},
            }
        )
        self.assertEqual(status, 200)
        self.assertEqual(body["look"], look)
        self.assertEqual(body["quiet"], {"scenes": ["kw.cyber/roof"]})
        self.assertEqual(body["scenes"], {"cpu_hot": "kw.x/lab"})

    def test_the_store_is_a_file_written_whole_and_read_again_at_start(self):
        self.s.put({"look": {"monarch": "c"}, "display": {"helmet_indoors": True}})
        path = os.path.join(self.s.data, FILE)
        with open(path) as fh:
            self.assertEqual(json.load(fh)["look"], {"monarch": "c"})
        self.assertEqual(os.stat(path).st_mode & 0o777, 0o640)
        self.assertEqual(
            [f for f in os.listdir(self.s.data) if f != FILE], [], "no temporary file left"
        )
        self.s.stop()
        self.s.start()
        self.assertEqual(self.get()[1]["display"], {"helmet_indoors": True})

    def test_the_settings_have_a_tag_and_a_conditional_get_gets_304(self):
        r, _ = self.get()
        tag = r.getheader("ETag")
        status, _, body = self.s.request("GET", "/api/settings", headers={"If-None-Match": tag})
        self.assertEqual((status, body), (304, b""))
        _, r2, _ = self.s.put({"look": {"hair": "silver"}})
        self.assertNotEqual(r2.getheader("ETag"), tag)
        status, _, _ = self.s.request("GET", "/api/settings", headers={"If-None-Match": tag})
        self.assertEqual(status, 200)

    def test_a_bad_value_is_refused_in_the_words_config_toml_gets(self):
        cases = [
            ({"look": {"skin": "pale"}}, '[look]\nskin = "pale"\n'),
            (
                {"display": {"clock": 13, "headline": "huge"}},
                '[display]\nclock = 13\nheadline = "huge"\n',
            ),
            ({"display": {"helmet_indoors": "false"}}, '[display]\nhelmet_indoors = "false"\n'),
            (
                {"quiet": {"scenes": ["camp", "camp"], "minutes": 2.5}},
                '[quiet]\nscenes = ["camp", "camp"]\nminutes = 2.5\n',
            ),
            ({"quiet": {"scenes": []}}, "[quiet]\nscenes = []\n"),
            (
                {"scenes": {"cpu": "camp", "cpu_hot": "forest"}},
                '[scenes]\ncpu = "camp"\ncpu_hot = "forest"\n',
            ),
            ({"look": {"cape": "red"}}, '[look]\ncape = "red"\n'),
            ({"look": "teal"}, 'look = "teal"\n'),
            ({"look": {"world": "neon"}}, '[look]\nworld = "neon"\n'),
            (
                {"look": {"items": {"head": "kw.base/head.a"}, "devices": {"pi": "Medieval"}}},
                '[look.items]\nhead = "kw.base/head.a"\n[look.devices]\npi = "Medieval"\n',
            ),
            ({"look": {"devices": "medieval"}}, '[look]\ndevices = "medieval"\n'),
        ]
        for body, toml in cases:
            with self.subTest(body=body):
                want = config.check_defaults(tomllib.loads(toml))
                self.assertTrue(want)
                status, _, got = self.s.put(body)
                self.assertEqual(status, 400)
                self.assertEqual(got["problems"], want)
                self.assertEqual(got["error"], want[0])
        self.assertEqual(self.get()[1]["look"], {}, "nothing refused was saved")

    def test_a_write_that_names_no_section_or_an_unknown_one_is_refused(self):
        cases = [
            ({}, [NAME_ONE]),
            (
                {"v": 1},
                [NAME_ONE],
            ),
            ({"v": 2, "look": {}}, ["v: must be 1"]),
            ({"v": True, "look": {}}, ["v: must be 1"]),
            ({"sources": {"host": {}}}, ["sources: unknown table"]),
            ([], ["the body must be a JSON object"]),
        ]
        for body, want in cases:
            with self.subTest(body=body):
                status, _, got = self.s.put(body)
                self.assertEqual((status, got["problems"]), (400, want))

    def test_the_keep_is_saved_read_back_and_kept_through_a_restart(self):
        keep = {
            "medieval": {
                "placed": {
                    "camp": {"decor1": "kw.medieval/hanging", "decor2": "kw.medieval/shield"},
                    "kw.example/lodge": {"decor1": "kw.example/urn"},
                },
                "away": ["kw.medieval/horn"],
            },
            "kw.example/world.winter": {"placed": {}, "away": []},
            "kw.example/world.spring": {},
        }
        status, _, body = self.s.put({"v": 1, "keep": keep})
        self.assertEqual(status, 200)
        self.assertEqual(body["keep"], keep)
        self.assertEqual(body["look"], {}, "the other sections are left as they were")
        self.assertEqual(self.get()[1]["keep"], keep)
        with open(os.path.join(self.s.data, FILE)) as fh:
            self.assertEqual(json.load(fh)["keep"], keep)
        self.s.stop()
        self.s.start()
        self.assertEqual(self.get()[1]["keep"], keep)
        # a write of the look leaves the keep; {} clears it
        self.assertEqual(self.s.put({"look": {"tabard": "teal"}})[2]["keep"], keep)
        self.assertEqual(self.s.put({"keep": {}})[2]["keep"], {})

    def test_six_trophies_placed_and_one_away_are_taken_as_they_are(self):
        ids = ("goblin.1", "ghost.1", "stream.1", "rats.1", "crow.1", "goblin.100")
        hung = {f"trophy{i}": f"kw.medieval/trophy.{mid}" for i, mid in enumerate(ids, 1)}
        world = {"placed": {"house": hung}, "away": ["kw.medieval/trophy.troll.1"]}
        status, _, body = self.s.put({"v": 1, "keep": {"medieval": world}})
        self.assertEqual((status, body["keep"]), (200, {"medieval": world}))

    def test_a_keep_out_of_form_is_refused_with_every_problem(self):
        horn, shield = "kw.medieval/horn", "kw.medieval/shield"
        many = {f"kw.example/world.w{i}": {} for i in range(17)}
        cases = [
            ([], ["keep: must be a table of at most 16 worlds"]),
            (many, ["keep: must be a table of at most 16 worlds"]),
            (
                {"World X": {}},
                ['keep: "World X": not a world: medieval or "<pack>/<world>"'],
            ),
            ({"medieval": []}, ["keep: medieval: must be a table of placed and away"]),
            ({"medieval": {"layout": {}}}, ['keep: medieval: names an unknown key "layout"']),
            (
                {"medieval": {"placed": {f"s{i}": {} for i in range(33)}}},
                ["keep: medieval: placed: too many scenes, at most 32"],
            ),
            (
                {"medieval": {"placed": {"camp": {f"p{i}": horn for i in range(17)}}}},
                ["keep: medieval: placed: camp: too many places, at most 16"],
            ),
            (
                {"medieval": {"placed": {"camp": {"decor1": "horn"}}}},
                [
                    "keep: medieval: placed: camp: decor1: must be a long name, "
                    '"<pack>/<decoration>"'
                ],
            ),
            (
                {"medieval": {"placed": {"Camp!": {}, "camp": {"Decor 1": horn}}}},
                [
                    'keep: medieval: placed: "Camp!": not a scene\'s name',
                    'keep: medieval: placed: camp: "Decor 1": not a place\'s id',
                ],
            ),
            (
                {"medieval": {"away": [f"kw.medieval/d{i}" for i in range(129)]}},
                ["keep: medieval: away: must be a list of at most 128 long names"],
            ),
            (
                {"medieval": {"away": [horn, horn, 3]}},
                [
                    'keep: medieval: away: "kw.medieval/horn" is listed twice',
                    'keep: medieval: away: 3: must be a long name, "<pack>/<decoration>"',
                ],
            ),
            (
                {"medieval": {"placed": {"camp": {"decor1": shield}, "yard": {"decor2": shield}}}},
                ["keep: medieval: kw.medieval/shield is placed twice"],
            ),
            (
                {"medieval": {"placed": {"camp": {"decor1": shield}}, "away": [shield]}},
                ["keep: medieval: kw.medieval/shield is both placed and away"],
            ),
        ]
        for keep, want in cases:
            with self.subTest(keep=keep):
                status, _, got = self.s.put({"v": 1, "keep": keep})
                self.assertEqual((status, got["problems"]), (400, want))
                self.assertEqual(got["error"], want[0])
        # a refused keep refuses the whole write, the other sections in it too
        status, _, got = self.s.put({"look": {"tabard": "teal"}, "keep": {"World X": {}}})
        self.assertEqual(status, 400)
        self.assertEqual(self.get()[1]["look"], {}, "nothing refused was saved")
        self.assertEqual(self.get()[1]["keep"], {})

    def test_the_wish_list_is_saved_and_kept_and_its_every_form_refused(self):
        wishes = {"order": ["kw.medieval/hourglass", "kw.medieval/chest"], "off": ["kw.x/cage"]}
        status, _, body = self.s.put({"v": 1, "wishes": wishes})
        self.assertEqual((status, body["wishes"]), (200, wishes))
        self.s.stop()
        self.s.start()
        self.assertEqual(self.get()[1]["wishes"], wishes)
        self.assertEqual(self.s.put({"look": {"tabard": "teal"}})[2]["wishes"], wishes)
        chest = "kw.medieval/chest"
        cases = [
            ([], ["wishes: must be a table of order and off"]),
            ({"first": []}, ['wishes: names an unknown key "first"']),
            (
                {"order": [f"kw.medieval/d{i}" for i in range(65)]},
                ["wishes: order: must be a list of at most 64 long names"],
            ),
            (
                {"off": "kw.medieval/chest"},
                ["wishes: off: must be a list of at most 128 long names"],
            ),
            (
                {"order": [chest, chest, "chest", "kw.medieval/" + "d" * 75]},
                [
                    'wishes: order: "kw.medieval/chest" is listed twice',
                    'wishes: order: "chest": must be a long name, "<pack>/<item>", of at most 80 '
                    "characters",
                    'wishes: order: "kw.medieval/' + "d" * 75 + '": must be a long name, '
                    '"<pack>/<item>", of at most 80 characters',
                ],
            ),
        ]
        for given, want in cases:
            with self.subTest(wishes=given):
                status, _, got = self.s.put({"v": 1, "wishes": given})
                self.assertEqual((status, got["problems"]), (400, want))
        self.assertEqual(self.get()[1]["wishes"], wishes, "nothing refused was saved")
        self.assertEqual(self.s.put({"wishes": {}})[2]["wishes"], {})

    def test_the_households_dates_are_saved_and_kept_and_no_name_of_one_is_logged(self):
        # Their every form is tests/collector/test_seasons.py's.
        dates = {
            "list": [
                {"name": "Ada's birthday", "day": "05-14"},
                {"name": "Moving-in day", "day": "09-02", "on": False},
            ],
            "since": "2026-09-14",
        }
        with self.assertLogs("server", "INFO") as said:
            status, _, body = self.s.put({"v": 1, "dates": dates})
            self.assertEqual((status, body["dates"]), (200, dates))
            self.s.stop()
            self.s.start()
            self.assertEqual(self.get()[1]["dates"], dates)
            self.assertEqual(self.s.put({"look": {"tabard": "teal"}})[2]["dates"], dates)
            bad = {"list": [{"name": "Ada's birthday, the tenth", "day": "Ada"}], "since": "Ada"}
            status, _, got = self.s.put({"v": 1, "dates": bad, "look": {"tabard": "wine"}})
        self.assertEqual(status, 400)
        self.assertEqual(
            got["problems"],
            [
                "dates: date 1: name: must be 1 to 24 characters, with no control character and "
                "no space at either end",
                "dates: date 1: day: must be a day of the year, MM-DD",
                "dates: since: must be a date from 2000-01-01 on, YYYY-MM-DD",
            ],
        )
        self.assertIn("settings saved: dates", said.output[0])
        self.assertIn("settings not saved (400): dates: date 1", said.output[-1])
        self.assertNotIn("Ada", "\n".join(said.output))
        shared = self.get()[1]
        self.assertEqual((shared["dates"], shared["look"]), (dates, {"tabard": "teal"}))
        self.assertEqual(self.s.put({"dates": {}})[2]["dates"], {})

    def test_a_body_that_is_not_json_is_refused(self):
        for raw in (b"{", b"look=teal", b'{"look": {"x": NaN}}', b"\xff\xfe"):
            status, _, got = self.s.put(raw)
            self.assertEqual((status, got["error"]), (400, "the body is not JSON"), raw)

    def test_a_body_nested_too_deeply_to_parse_is_refused_as_not_json(self):
        # Under the settings' 16 KiB no body is deep enough to give out, so _body is called as the
        # admin restore calls it, whose limit is 1 MiB; that route needs a session, which is not
        # the point here.
        raw = b"[" * 700_000

        class Request:
            close_connection = False

            def __init__(self):
                self.headers = {"Content-Length": str(len(raw)), "Content-Type": "application/json"}
                self.rfile = io.BytesIO(raw)
                self.refused = []

            def _same_origin(self):
                return True

            def _refuse(self, status, problems):
                self.refused.append((status, problems))

        request = Request()
        got = app.Handler._body(request, 1024 * 1024, "realm files")
        self.assertIs(got, app._NO_BODY)
        self.assertEqual(request.refused, [(400, ["the body is not JSON"])])

    def test_only_json_is_taken(self):
        for ctype in (
            "text/plain",
            "application/x-www-form-urlencoded",
            "multipart/form-data",
            None,
        ):
            status, _, got = self.s.put({"look": {"tabard": "teal"}}, {"Content-Type": ctype})
            self.assertEqual(
                (status, got["error"]), (415, "the settings are sent as application/json"), ctype
            )
        status, _, _ = self.s.put(
            {"look": {"tabard": "teal"}}, {"Content-Type": "application/json; charset=utf-8"}
        )
        self.assertEqual(status, 200)

    def test_a_body_over_16_kib_is_refused(self):
        body = json.dumps({"look": {"tabard": "teal" + " " * (16 * 1024)}}).encode()
        status, _, got = self.s.put(body)
        self.assertEqual((status, got["error"]), (413, "the settings are larger than 16384 bytes"))
        status, _, got = self.s.request(
            "PUT",
            "/api/settings",
            b"",
            {"Content-Type": "application/json", "Content-Length": str(10**9)},
        )
        self.assertEqual(status, 413)
        self.assertEqual(self.get()[1]["look"], {})

    def test_a_body_without_a_length_is_refused(self):
        status, _, _ = self.s.request(
            "PUT", "/api/settings", None, {"Content-Type": "application/json"}
        )
        self.assertEqual(status, 411)
        status, _, _ = self.s.request(
            "PUT",
            "/api/settings",
            b"2\r\n{}\r\n0\r\n\r\n",
            {
                "Content-Type": "application/json",
                "Transfer-Encoding": "chunked",
                "Content-Length": None,
            },
        )
        self.assertEqual(status, 411)

    def test_a_write_from_another_site_is_refused(self):
        port = self.s.port
        refused = [
            {"Origin": "http://evil.example.com"},
            {"Origin": f"http://127.0.0.1:{port + 1}"},
            {"Origin": f"http://127.0.0.2:{port}"},
            {"Origin": "null"},
            {"Origin": f"http://user@127.0.0.1:{port}"},
            {"Sec-Fetch-Site": "cross-site"},
            {
                "Origin": "http://knightwatcher.example.com.evil.example",
                "Host": "knightwatcher.example.com",
            },
        ]
        for h in refused:
            status, _, got = self.s.put({"look": {"tabard": "wine"}}, h)
            self.assertEqual(
                (status, got["error"]),
                (403, "a page from another address may not change the settings"),
                h,
            )
        self.assertEqual(self.get()[1]["look"], {})
        allowed = [
            {},
            {"Origin": f"http://127.0.0.1:{port}"},
            {"Origin": f"HTTP://127.0.0.1:{port}", "Sec-Fetch-Site": "same-origin"},
            # behind a reverse proxy that ends TLS and passes the Host on
            {"Origin": "https://knightwatcher.example.com", "Host": "knightwatcher.example.com"},
            {"Origin": "http://knightwatcher.example.com", "Host": "knightwatcher.example.com:80"},
        ]
        for h in allowed:
            status, _, _ = self.s.put({"look": {"tabard": "wine"}}, h)
            self.assertEqual(status, 200, h)

    def test_a_folder_the_server_cannot_write_refuses_with_500_and_keeps_what_it_had(self):
        if os.geteuid() == 0:
            self.skipTest("root writes anywhere")
        self.s.put({"look": {"tabard": "teal"}})
        os.chmod(self.s.data, 0o500)
        self.addCleanup(os.chmod, self.s.data, 0o700)
        status, _, got = self.s.put({"look": {"tabard": "wine"}})
        self.assertEqual(status, 500)
        self.assertTrue(got["error"].startswith("the server cannot write its settings file"))
        self.assertEqual(self.get()[1]["look"], {"tabard": "teal"})


class BuyTest(ServerCase):
    """POST /api/realm/buy: a wall's order, kept in orders.json for the collector."""

    ID = "6f1c0b9e2d4a47e88a3e1c5d7b9f0a12"

    def post(self, payload, headers=None, raw=None):
        body = raw if raw is not None else json.dumps(payload).encode()
        h = {"Content-Type": "application/json", **(headers or {})}
        status, r, data = self.s.request("POST", "/api/realm/buy", body, h)
        return status, r, json.loads(data) if data else None

    def waiting(self):
        path = os.path.join(self.s.data, "orders.json")
        if not os.path.exists(path):
            return None
        with open(path, "rb") as fh:
            return orders.parse(fh.read())[0]

    def test_an_order_is_written_for_the_collector_and_answered_202(self):
        status, r, body = self.post({"id": self.ID, "buy": "kw.medieval/birdcage"})
        self.assertEqual((status, body, r.getheader("Cache-Control")), (202, None, "no-store"))
        [order] = self.waiting()
        self.assertEqual((order["id"], order["buy"]), (self.ID, "kw.medieval/birdcage"))
        mode = os.stat(os.path.join(self.s.data, "orders.json")).st_mode & 0o777
        self.assertEqual(mode, 0o640)
        # the same order sent again is kept once
        self.assertEqual(self.post({"id": self.ID, "buy": "kw.medieval/birdcage"})[0], 202)
        self.assertEqual(len(self.waiting()), 1)

    def test_only_an_order_of_its_form_from_this_address_is_taken(self):
        bad = [
            ({"id": self.ID}, 'send {"id": ..., "buy": ...}'),
            ({"id": self.ID, "buy": "kw.medieval/cage", "price": 0}, 'send {"id": ..., "buy"'),
            ([self.ID], 'send {"id": ..., "buy": ...}'),
            ({"id": self.ID.upper(), "buy": "kw.medieval/cage"}, "id is not 32 lowercase"),
            ({"id": self.ID, "buy": "birdcage"}, 'buy is not a long name, "<pack>/<id>"'),
            ({"id": self.ID, "buy": 12}, "buy is not a long name"),
        ]
        with self.assertNoLogs("server", "INFO"):
            for payload, want in bad:
                status, _, body = self.post(payload)
                self.assertEqual(status, 400, payload)
                self.assertIn(want, body["error"])
            status, _, body = self.post(None, raw=b'{"id": "' + b"a" * 300 + b'"}')
            self.assertEqual((status, body["error"]), (413, "orders are larger than 256 bytes"))
            status, _, _ = self.s.request(
                "POST", "/api/realm/buy", b"{}", {"Content-Type": "text/plain"}
            )
            self.assertEqual(status, 415)
            for h in ({"Origin": "http://evil.example.com"}, {"Sec-Fetch-Site": "cross-site"}):
                status, _, _ = self.post({"id": self.ID, "buy": "kw.medieval/cage"}, h)
                self.assertEqual(status, 403, h)
        self.assertIsNone(self.waiting())
        status, _, _ = self.post(
            {"id": self.ID, "buy": "kw.medieval/cage"},
            {"Origin": f"http://127.0.0.1:{self.s.port}"},
        )
        self.assertEqual(status, 202)

    def test_sixteen_waiting_refuse_one_more_with_503(self):
        for i in range(16):
            self.assertEqual(self.post({"id": f"{i:032x}", "buy": "kw.medieval/cage"})[0], 202)
        status, r, body = self.post({"id": "f" * 32, "buy": "kw.medieval/cage"})
        self.assertEqual((status, body["error"]), (503, "Too many orders waiting"))
        self.assertEqual(r.getheader("Retry-After"), "60")
        self.assertEqual(len(self.waiting()), 16)

    def test_the_address_takes_post_alone_and_the_orders_are_never_served(self):
        self.post({"id": self.ID, "buy": "kw.medieval/cage"})
        for method in ("GET", "HEAD", "PUT", "DELETE"):
            status, r, _ = self.s.request(
                method, "/api/realm/buy", b"{}" if method == "PUT" else None
            )
            self.assertEqual((status, r.getheader("Allow")), (405, "POST"), method)
        for target in ("/data/orders.json", "/orders.json", "/api/realm/orders.json"):
            status, _, data = self.s.request("GET", target)
            self.assertEqual(status, 404, target)
            self.assertNotIn(self.ID.encode(), data)


class HostTest(ServerCase):
    """A request is answered only for an address of the machine, localhost or a listed name, so a
    page on another site rebound to this server's address can neither read nor write."""

    def test_an_address_localhost_and_a_listed_name_are_answered(self):
        port = self.s.port
        for host in (
            f"127.0.0.1:{port}",
            "127.0.0.1",
            f"[::1]:{port}",
            "192.0.2.3:8080",
            f"localhost:{port}",
            "knightwatcher.example.com",
            "KnightWatcher.Example.com.:443",
        ):
            status, _, _ = self.s.request("GET", "/data/state.json", headers={"Host": host})
            self.assertEqual(status, 200, host)

    def test_any_other_name_is_refused_before_anything_is_read_or_written(self):
        rebound = {
            "Host": f"rebind.attacker.example:{self.s.port}",
            "Origin": f"http://rebind.attacker.example:{self.s.port}",
            "Sec-Fetch-Site": "same-origin",
        }
        with self.assertLogs("server", "WARNING") as said:
            for method, target in (
                ("GET", "/data/state.json"),
                ("GET", "/"),
                ("GET", "/api/settings"),
            ):
                status, r, body = self.s.request(method, target, headers=rebound)
                self.assertEqual(status, 421, target)
                self.assertEqual(r.getheader("Content-Type"), "text/plain; charset=utf-8")
                self.assertNotIn(b"generated_at", body)
            status, _, body = self.s.request(
                "PUT",
                "/api/settings",
                b'{"v": 1, "look": {"tabard": "teal"}}',
                {**rebound, "Content-Type": "application/json"},
            )
            self.assertEqual(status, 421)
            status, _, body = self.s.request(
                "POST",
                "/api/admin/sign-in",
                b'{"password": "a-guess-at-it"}',
                {**rebound, "Content-Type": "application/json"},
            )
            self.assertEqual(status, 421)
        # The name is logged once, however often it is refused.
        self.assertEqual(len(said.output), 1)
        self.assertIn("rebind.attacker.example", said.output[0])
        status, _, body = self.s.request("GET", "/api/settings")
        self.assertEqual((status, json.loads(body)["look"]), (200, {}), "nothing was saved")

    def test_names_are_read_from_the_variable_and_a_bad_one_is_left_out(self):
        names, problems = app.parse_hosts(" Wall.LAN, knightwatcher.example.com.  bad_name ")
        self.assertEqual(names, {"wall.lan", "knightwatcher.example.com"})
        self.assertEqual(
            problems, ["KW_SERVER_HOSTS: 'bad_name' is not a host name, so it is left out"]
        )
        self.assertTrue(app.host_allowed("anything.example", frozenset({"*"})))
        self.assertFalse(app.host_allowed("[::1]junk", frozenset()))
        self.assertFalse(app.host_allowed("", frozenset()))


class FramingTest(unittest.TestCase):
    def test_the_admin_page_and_its_api_may_not_be_framed_and_the_walls_may(self):
        s = Running(os.path.join(ROOT, "web"))
        self.addCleanup(s.close)
        for target in ("/admin/", "/admin", "/api/admin/state"):
            _, r, _ = s.request("GET", target)
            self.assertEqual(r.getheader("X-Frame-Options"), "DENY", target)
            self.assertIn("frame-ancestors 'none'", r.getheader("Content-Security-Policy"), target)
        for target in ("/", "/data/state.json"):
            _, r, _ = s.request("GET", target)
            self.assertIsNone(r.getheader("X-Frame-Options"), target)
            self.assertNotIn("frame-ancestors", r.getheader("Content-Security-Policy"), target)


class IdleTest(unittest.TestCase):
    def test_an_idle_connection_is_closed_without_a_line_in_the_log(self):
        s = Running()
        self.addCleanup(s.close)
        s.httpd.RequestHandlerClass = type("Quick", (app.Handler,), {"timeout": 0.2})
        with self.assertNoLogs("server", "WARNING"):
            c = http.client.HTTPConnection("127.0.0.1", s.port, timeout=5)
            c.connect()
            self.assertEqual(c.sock.recv(1), b"", "the server closed the idle connection")
            c.close()


class StartTest(unittest.TestCase):
    def test_a_saved_value_the_checks_refuse_is_left_out_with_a_line(self):
        base = tempfile.mkdtemp(prefix="kw-server-")
        self.addCleanup(shutil.rmtree, base, True)
        with open(os.path.join(base, FILE), "w") as fh:
            json.dump(
                {"v": 1, "look": {"tabard": "teal", "skin": "pale"}, "quiet": "all", "other": {}},
                fh,
            )
        with self.assertLogs("server", "WARNING") as logs:
            s = app.Store(base)
        self.assertEqual(
            json.loads(s.get()[0]),
            {
                "v": 1,
                "look": {"tabard": "teal"},
                "display": {},
                "quiet": {},
                "scenes": {},
                "economy": {},
                "keep": {},
                "wishes": {},
                "dates": {},
            },
        )
        self.assertTrue(any('look.skin: unknown value "pale"' in line for line in logs.output))

    def test_a_world_of_the_keep_the_checks_refuse_is_left_out_with_a_line(self):
        base = tempfile.mkdtemp(prefix="kw-server-")
        self.addCleanup(shutil.rmtree, base, True)
        good = {"placed": {"camp": {"decor2": "kw.medieval/cask"}}, "away": []}
        twice = {"away": ["kw.medieval/horn", "kw.medieval/horn"]}
        with open(os.path.join(base, FILE), "w") as fh:
            json.dump(
                {
                    "v": 1,
                    "keep": {
                        "medieval": twice,
                        "kw.example/world.winter": good,
                        "World X": {},
                    },
                },
                fh,
            )
        with self.assertLogs("server", "WARNING") as logs:
            s = app.Store(base)
        self.assertEqual(json.loads(s.get()[0])["keep"], {"kw.example/world.winter": good})
        self.assertEqual(
            [line.split(":", 2)[2] for line in logs.output],
            [
                'settings: keep: medieval: left out: away: "kw.medieval/horn" is listed twice',
                'settings: keep: "World X": left out: not a world: medieval or "<pack>/<world>"',
            ],
        )

    def test_a_date_the_checks_refuse_is_left_out_with_a_line_that_does_not_name_it(self):
        base = tempfile.mkdtemp(prefix="kw-server-")
        self.addCleanup(shutil.rmtree, base, True)
        good = [{"name": f"Day {i}", "day": "05-14"} for i in range(17)]
        listed = [good[0], {"name": "Ada ", "day": "05-14"}, *good[1:]]
        with open(os.path.join(base, FILE), "w") as fh:
            json.dump({"v": 1, "dates": {"list": listed, "since": "Ada", "Ada": 1}}, fh)
        with self.assertLogs("server", "WARNING") as logs:
            s = app.Store(base)
        self.assertEqual(json.loads(s.get()[0])["dates"], {"list": good[:16]})
        self.assertEqual(
            [line.split(":", 2)[2] for line in logs.output],
            [
                "settings: dates: date 2: name: must be 1 to 24 characters, with no control "
                "character and no space at either end, so it is left out",
                "settings: dates: date 18: left out: at most 16 dates are kept",
                "settings: dates: since: must be a date from 2000-01-01 on, YYYY-MM-DD, so it is "
                "left out",
                "settings: dates: names an unknown key; use list and since, so it is left out",
            ],
        )

    def test_a_file_that_is_not_json_counts_as_none_saved_and_is_kept_until_a_write(self):
        base = tempfile.mkdtemp(prefix="kw-server-")
        self.addCleanup(shutil.rmtree, base, True)
        with open(os.path.join(base, FILE), "w") as fh:
            fh.write("{ not json")
        with self.assertLogs("server", "WARNING"):
            s = app.Store(base)
        self.assertEqual(json.loads(s.get()[0])["look"], {})
        with open(os.path.join(base, FILE)) as fh:
            self.assertEqual(fh.read(), "{ not json")

    def test_main_refuses_a_page_without_an_index_and_a_folder_it_cannot_write(self):
        base = tempfile.mkdtemp(prefix="kw-server-")
        self.addCleanup(shutil.rmtree, base, True)
        os.makedirs(os.path.join(base, "web"))
        err = io.StringIO()
        with contextlib.redirect_stderr(err):
            self.assertEqual(app.main(["--web", os.path.join(base, "web"), "--data", base]), 2)
            with open(os.path.join(base, "web", "index.html"), "w") as fh:
                fh.write("x")
            self.assertEqual(
                app.main(
                    ["--web", os.path.join(base, "web"), "--data", os.path.join(base, "none")]
                ),
                2,
            )
        self.assertIn("index.html not found", err.getvalue())
        self.assertIn("is not a writable folder", err.getvalue())


class HealthTest(unittest.TestCase):
    def test_health_is_0_while_the_server_answers_and_1_when_it_does_not(self):
        s = Running()
        self.addCleanup(shutil.rmtree, s.base, True)
        self.assertEqual(app._health(s.port), 0)
        s.stop()
        err = io.StringIO()
        with contextlib.redirect_stderr(err):
            self.assertEqual(app._health(s.port), 1)
        self.assertIn("unhealthy: /:", err.getvalue())


class RealPageTest(unittest.TestCase):
    """The repository's own page, stamped as the image stamps it."""

    def test_every_file_of_the_page_is_served_with_a_type(self):
        base = tempfile.mkdtemp(prefix="kw-server-page-")
        self.addCleanup(shutil.rmtree, base, True)
        web = os.path.join(base, "web")
        shutil.copytree(os.path.join(ROOT, "web"), web, ignore=shutil.ignore_patterns("data"))
        stamp.stamp(web)
        s = Running(web)
        self.addCleanup(s.close)
        served = app.load_web(web)
        for here, _, names in os.walk(web):
            for name in names:
                address = "/" + os.path.relpath(os.path.join(here, name), web).replace(os.sep, "/")
                self.assertIn(address, served, f"{address} has no type in TYPES")
        status, _, body = s.request("GET", "/")
        self.assertEqual(status, 200)
        for line in body.decode().splitlines():
            if "<script" in line and 'src="' in line:
                src = line.split('src="', 1)[1].split('"', 1)[0]
                self.assertEqual(s.request("GET", "/" + src)[0], 200, src)


if __name__ == "__main__":
    unittest.main()
