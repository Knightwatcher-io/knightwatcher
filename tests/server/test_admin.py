"""The admin page's side of the server (server/admin.py and its addresses in server/app.py), run on
the loopback with an invented config.toml, an invented state file and the collector's report of
the credentials it holds. The admin password is made for each run, and the tests check that it is
never logged, answered or written."""

from __future__ import annotations

import datetime as dt
import hashlib
import io
import json
import logging
import os
import secrets
import shutil
import stat
import tempfile
import threading
import tomllib
import unittest
from unittest import mock

from test_server import Running

from collector import config, overlay
from collector.realm import file as realm_file
from server import admin, app, stamp
from server.store import FILE as SHARED_FILE
from server.store import Store

CONFIG = """[collector]
timezone = "Europe/London"

[conditions.attack]
jails = ["sshd", "caddy-auth"]

[sources.containers]
url = "http://192.0.2.10:2375"

[sources.pi]
host = "192.0.2.4"

[sources.sonarr]
enabled = false
url = "http://192.0.2.30:8989"

[sources.updates]
holders = [{ name = "nightly maintenance", pattern = 'nightly-maintenance\\.sh' }]

[[device]]
name = "NAS"
kind = "machine"
host = "192.0.2.40"
port = 445

[look]
skin = "tan"
"""

STATE = {
    "schema": 1,
    "generated_at": "2026-01-15T21:00:00Z",
    "interval_s": 10,
    "sources": {"containers": {"ok": True, "at": "2026-01-15T21:00:00Z", "error": ""}},
    "facts": {"devices": {"list": [{"name": "NAS", "kind": "machine", "state": "up"}]}},
    "config": {"admin": None, "at": "2026-01-15T20:00:00Z", "problems": []},
}

# A realm file as the collector writes it, every figure invented.
REALM = {
    "v": 1,
    "created": "2026-12-20T18:00:04Z",
    "purse": {"crowns": 9020, "carry": 377315},
    "earned": 11532,
    "renown": {"days": 30, "fixes": 12},
    "owned": [{"item": "kw.medieval/tankard", "at": "2026-12-20T20:51:14Z", "by": "knight"}],
    "knight": {"medieval": {"camp": {"decor2": "kw.medieval/tankard"}}},
    "answered": [],
    "admin": None,
}

CREDENTIALS = {
    "KW_ADGUARD_PASSWORD": False,
    "KW_ADGUARD_USERNAME": False,
    "KW_RADARR_API_KEY": False,
    "KW_SONARR_API_KEY": False,
    "KW_TAUTULLI_API_KEY": False,
}


class FakeTime:
    def __init__(self):
        self.now = 1_000_000.0
        self.slept: list[float] = []

    def clock(self) -> float:
        return self.now

    def sleep(self, s: float) -> None:
        self.slept.append(s)


class AdminRunning(Running):
    """A server with the admin page on, its password made for the run, and a log kept."""

    def __init__(self, password: str | None = "", web: str | None = None):
        self.password = secrets.token_urlsafe(18) if password == "" else password
        self.time = FakeTime()
        self.log = io.StringIO()
        handler = logging.StreamHandler(self.log)
        logger = logging.getLogger("server")
        logger.addHandler(handler)
        self._handler, self._level = handler, logger.level
        logger.setLevel(logging.INFO)
        super().__init__(web)

    def start(self) -> None:
        with open(os.path.join(self.base, "config.toml"), "w", encoding="utf-8") as fh:
            fh.write(CONFIG)
        with open(os.path.join(self.out, "state.json"), "w", encoding="utf-8") as fh:
            json.dump(STATE, fh)
        with open(os.path.join(self.out, "credentials.json"), "w", encoding="utf-8") as fh:
            json.dump(CREDENTIALS, fh)
        self.config_path = os.path.join(self.base, "config.toml")
        store = Store(self.data)
        gate = admin.Gate(
            self.password, clock=self.time.clock, sleep=self.time.sleep, folder=self.data
        )
        self.admin = admin.Admin(self.data, self.out, self.config_path, gate, store)
        self.httpd = app.Server(
            ("127.0.0.1", 0), app.load_web(self.web), self.out, store, self.admin
        )
        self.port = self.httpd.server_address[1]
        self.thread = threading.Thread(target=self.httpd.serve_forever, args=(0.05,), daemon=True)
        self.thread.start()

    def close(self) -> None:
        logging.getLogger("server").removeHandler(self._handler)
        logging.getLogger("server").setLevel(self._level)
        super().close()

    def json_call(self, method, target, payload=None, cookie=None, headers=None):
        body = None if payload is None else json.dumps(payload).encode()
        h = {
            **({"Content-Type": "application/json"} if body is not None else {}),
            **(headers or {}),
        }
        if cookie:
            h["Cookie"] = cookie
        status, r, data = self.request(method, target, body, h)
        ctype = r.getheader("Content-Type") or ""
        return (
            status,
            r,
            json.loads(data) if data and ctype.startswith("application/json") else data,
        )

    def sign_in(self, password=None):
        status, r, _ = self.json_call(
            "POST", "/api/admin/sign-in", {"password": password or self.password}
        )
        assert status == 204, status
        return r.getheader("Set-Cookie").split(";", 1)[0]


class AdminCase(unittest.TestCase):
    password: str | None = ""

    def setUp(self):
        self.s = AdminRunning(self.password)
        self.addCleanup(self.s.close)

    def assertNoPassword(self, *texts):
        if self.s.password:
            for text in (self.s.log.getvalue(), *texts):
                self.assertNotIn(self.s.password, text if isinstance(text, str) else repr(text))


class OffTest(unittest.TestCase):
    def test_off_without_a_password_and_with_a_short_one(self):
        for password, words in (
            (None, "the admin page is off: .env has no KW_ADMIN_PASSWORD"),
            (
                "x" * 11,
                "the admin page is off: KW_ADMIN_PASSWORD in .env is shorter than 12 characters",
            ),
        ):
            s = AdminRunning(password)
            try:
                status, _, state = s.json_call("GET", "/api/admin/state")
                self.assertEqual(status, 200)
                self.assertEqual(state, {"on": False, "signed_in": False, "error": words})
                status, _, answer = s.json_call(
                    "POST", "/api/admin/sign-in", {"password": password or ""}
                )
                self.assertEqual((status, answer), (503, {"error": words}))
                status, _, answer = s.json_call("GET", "/api/admin/settings")
                self.assertEqual(status, 503)
                # The walls are not affected.
                self.assertEqual(s.request("GET", "/")[0], 200)
                self.assertEqual(s.request("GET", "/api/settings")[0], 200)
            finally:
                s.close()

    def test_twelve_characters_turn_it_on(self):
        s = AdminRunning("y" * 12)
        try:
            self.assertEqual(
                s.json_call("GET", "/api/admin/state")[2], {"on": True, "signed_in": False}
            )
        finally:
            s.close()

    def test_a_server_without_an_admin_says_it_is_off(self):
        s = Running()
        try:
            status, _, data = s.request("GET", "/api/admin/state")
            self.assertEqual(status, 200)
            self.assertFalse(json.loads(data)["on"])
        finally:
            s.close()


class SignInTest(AdminCase):
    def test_the_right_password_gives_a_session_cookie(self):
        status, r, _ = self.s.json_call("POST", "/api/admin/sign-in", {"password": self.s.password})
        self.assertEqual(status, 204)
        cookie = r.getheader("Set-Cookie")
        self.assertRegex(cookie, r"^kw_admin=[A-Za-z0-9_-]{43}; ")
        for part in ("Max-Age=2592000", "Path=/", "HttpOnly", "SameSite=Strict"):
            self.assertIn(part, cookie)
        self.assertNotIn("Secure", cookie)
        self.assertNotIn(self.s.password, cookie)
        status, _, state = self.s.json_call(
            "GET", "/api/admin/state", cookie=cookie.split(";", 1)[0]
        )
        self.assertEqual(state, {"on": True, "signed_in": True})
        self.assertNoPassword(cookie)

    def test_the_cookie_is_secure_behind_https(self):
        status, r, _ = self.s.json_call(
            "POST",
            "/api/admin/sign-in",
            {"password": self.s.password},
            headers={"X-Forwarded-Proto": "https"},
        )
        self.assertEqual(status, 204)
        self.assertTrue(r.getheader("Set-Cookie").endswith("; Secure"))

    def test_a_wrong_password_waits_a_second_and_says_so(self):
        status, _, answer = self.s.json_call("POST", "/api/admin/sign-in", {"password": "wrong"})
        self.assertEqual((status, answer), (401, {"error": "That is not the admin password."}))
        self.assertEqual(self.s.time.slept, [1.0])
        self.assertIn("admin sign-in refused", self.s.log.getvalue())
        self.assertNotIn("wrong", self.s.log.getvalue().replace("refused", ""))

    def test_one_address_is_paused_alone_and_many_pause_everyone(self):
        now = [1000.0]
        gate = admin.Gate("a-long-password-of-ours", clock=lambda: now[0], sleep=lambda s: None)
        for _ in range(4):
            self.assertEqual(gate.sign_in("no", "192.0.2.66")[0], 401)
        status, answer, _ = gate.sign_in("no", "192.0.2.66")
        self.assertEqual(status, 429)
        self.assertIn("from this address", answer["error"])
        # Another device signs in as ever: one device on the LAN cannot lock the admin out.
        self.assertEqual(gate.paused_s("192.0.2.10"), 0)
        self.assertEqual(gate.sign_in("a-long-password-of-ours", "192.0.2.10")[0], 204)
        self.assertEqual(gate.sign_in("a-long-password-of-ours", "192.0.2.66")[0], 429)
        # An IPv6 device counts by its /64, which it could otherwise walk through address by
        # address; an IPv4 address given in IPv6 form counts as itself.
        self.assertEqual(admin.client_key("2001:db8:1:2::5"), admin.client_key("2001:db8:1:2::9"))
        self.assertEqual(admin.client_key("::ffff:192.0.2.66"), "192.0.2.66")
        # Wrong passwords spread over many addresses pause every browser.
        for i in range(admin.GLOBAL_PAUSE_AFTER):
            status, answer, _ = gate.sign_in("no", f"198.51.100.{i}")
        self.assertEqual(status, 429)
        self.assertIn("from every browser", answer["error"])
        self.assertEqual(gate.sign_in("a-long-password-of-ours", "192.0.2.10")[0], 429)
        self.assertEqual(gate.paused_s("192.0.2.10"), 60)

    def test_five_wrong_from_one_address_pause_it_doubling_to_fifteen_minutes(self):
        t = self.s.time
        for _ in range(4):
            self.assertEqual(
                self.s.json_call("POST", "/api/admin/sign-in", {"password": "no"})[0], 401
            )
        status, _, answer = self.s.json_call("POST", "/api/admin/sign-in", {"password": "no"})
        self.assertEqual(status, 429)
        self.assertEqual(answer["retry_after_s"], 60)
        self.assertIn("paused for 1 minute", answer["error"])
        self.assertIn("admin sign-in paused for 1 minute", self.s.log.getvalue())
        # While paused, even the right password is refused, and nothing is counted.
        status, _, answer = self.s.json_call(
            "POST", "/api/admin/sign-in", {"password": self.s.password}
        )
        self.assertEqual(status, 429)
        self.assertEqual(self.s.json_call("GET", "/api/admin/state")[2]["paused_s"], 60)
        pauses = []
        for _ in range(5):
            t.now += 3600
            status, _, answer = self.s.json_call("POST", "/api/admin/sign-in", {"password": "no"})
            self.assertEqual(status, 429)
            pauses.append(answer["retry_after_s"])
        self.assertEqual(pauses, [120, 240, 480, 900, 900])
        # A right password, once the pause is over, clears the count.
        t.now += 3600
        self.s.sign_in()
        self.assertEqual(self.s.json_call("POST", "/api/admin/sign-in", {"password": "no"})[0], 401)
        self.assertNoPassword()

    def test_the_password_is_compared_in_constant_time(self):
        with mock.patch("server.admin.hmac.compare_digest", wraps=admin.hmac.compare_digest) as cmp:
            self.s.json_call("POST", "/api/admin/sign-in", {"password": "no"})
        self.assertEqual(cmp.call_count, 1)

    def test_signing_out_ends_the_session(self):
        cookie = self.s.sign_in()
        self.assertEqual(self.s.json_call("GET", "/api/admin/settings", cookie=cookie)[0], 200)
        status, r, _ = self.s.json_call("POST", "/api/admin/sign-out", cookie=cookie)
        self.assertEqual(status, 204)
        self.assertIn("Max-Age=0", r.getheader("Set-Cookie"))
        self.assertEqual(self.s.json_call("GET", "/api/admin/settings", cookie=cookie)[0], 401)

    def test_a_session_lasts_thirty_days_from_its_last_use_and_is_renewed(self):
        cookie = self.s.sign_in()
        t = self.s.time
        t.now += 20 * 86400
        status, r, _ = self.s.json_call("GET", "/api/admin/settings", cookie=cookie)
        self.assertEqual(status, 200)
        self.assertIn("Max-Age=2592000", r.getheader("Set-Cookie"), "the browser's cookie renewed")
        status, r, _ = self.s.json_call("GET", "/api/admin/settings", cookie=cookie)
        self.assertIsNone(r.getheader("Set-Cookie"), "at most once a day")
        t.now += 29 * 86400
        self.assertEqual(self.s.json_call("GET", "/api/admin/settings", cookie=cookie)[0], 200)
        t.now += 30 * 86400 + 1
        self.assertEqual(self.s.json_call("GET", "/api/admin/settings", cookie=cookie)[0], 401)

    def test_every_admin_address_but_state_and_sign_in_needs_the_session(self):
        for method, target in (
            ("GET", "/api/admin/settings"),
            ("GET", "/api/admin/export"),
            ("GET", "/api/admin/schema"),
            ("PATCH", "/api/admin/settings"),
            ("POST", "/api/admin/reset"),
            ("GET", "/api/admin/realm"),
            ("POST", "/api/admin/realm/restore"),
            ("POST", "/api/admin/realm/reset"),
        ):
            payload = {"v": 1} if method != "GET" else None
            status, _, answer = self.s.json_call(method, target, payload, cookie="kw_admin=forged")
            self.assertEqual(status, 401, target)
            self.assertEqual(answer, {"error": "sign in first"})

    def test_a_write_from_another_address_is_refused(self):
        cookie = self.s.sign_in()
        other = {"Origin": "http://203.0.113.9:8080"}
        for method, target, payload in (
            ("POST", "/api/admin/sign-in", {"password": self.s.password}),
            ("PATCH", "/api/admin/settings", {"set": {"collector.interval_s": 15}}),
            ("POST", "/api/admin/reset", {"v": 1}),
            ("POST", "/api/admin/realm/reset", {"really": True}),
            ("POST", "/api/admin/realm/restore", REALM),
            ("POST", "/api/admin/sign-out", None),
        ):
            status, _, _ = self.s.json_call(method, target, payload, cookie, other)
            self.assertEqual(status, 403, target)
        self.assertEqual(self.s.admin.answer()["set"], {})
        self.assertFalse(os.path.exists(os.path.join(self.s.data, "realm-admin.json")))
        cross = {"Sec-Fetch-Site": "cross-site"}
        status, _, _ = self.s.json_call(
            "PATCH", "/api/admin/settings", {"set": {"collector.interval_s": 15}}, cookie, cross
        )
        self.assertEqual(status, 403)

    def test_methods_and_unknown_addresses(self):
        status, r, _ = self.s.request("GET", "/api/admin/sign-in")
        self.assertEqual(status, 405)
        self.assertEqual(r.getheader("Allow"), "POST")
        status, r, _ = self.s.request("DELETE", "/api/admin/settings")
        self.assertEqual((status, r.getheader("Allow")), (405, "GET, HEAD, PATCH"))
        self.assertEqual(self.s.request("GET", "/api/admin/nothing")[0], 404)
        self.assertEqual(self.s.request("PATCH", "/api/settings")[0], 405)


class SessionFileTest(AdminCase):
    """Sessions kept in sessions.json, so that a restart keeps them."""

    def setUp(self):
        super().setUp()
        self.path = os.path.join(self.s.data, admin.SESSIONS_FILE)
        self.cookie = self.s.sign_in()
        self.token = self.cookie.split("=", 1)[1]

    def stored(self) -> dict:
        with open(self.path, encoding="utf-8") as fh:
            return json.load(fh)["sessions"]

    def gate(self, password=None) -> admin.Gate:
        return admin.Gate(password or self.s.password, clock=self.s.time.clock, folder=self.s.data)

    def settings_status(self) -> int:
        return self.s.json_call("GET", "/api/admin/settings", cookie=self.cookie)[0]

    def test_a_restart_keeps_a_session(self):
        self.s.stop()
        self.s.start()
        self.assertEqual(self.settings_status(), 200)

    def test_the_file_never_holds_a_usable_token(self):
        with open(self.path, encoding="utf-8") as fh:
            text = fh.read()
        self.assertEqual(stat.S_IMODE(os.stat(self.path).st_mode), 0o640)
        self.assertNotIn(self.token, text)
        self.assertNotIn(hashlib.sha256(self.token.encode()).hexdigest(), text)
        self.assertNotIn(self.s.password, text)
        (key,) = self.stored()
        self.assertRegex(key, r"^[0-9a-f]{64}$")
        # A stored key sent as a cookie is no session.
        status, _, _ = self.s.json_call(
            "GET", "/api/admin/settings", cookie=f"{admin.COOKIE}={key}"
        )
        self.assertEqual(status, 401)

    def test_a_changed_password_ends_every_session(self):
        self.assertEqual(self.gate().check(self.token), (True, False))
        other = self.gate(secrets.token_urlsafe(18))
        self.assertEqual(other.check(self.token), (False, False))

    def test_signing_out_removes_the_entry(self):
        self.assertEqual(len(self.stored()), 1)
        self.s.json_call("POST", "/api/admin/sign-out", cookie=self.cookie)
        self.assertEqual(self.stored(), {})
        self.assertEqual(self.gate().check(self.token), (False, False))

    def test_thirty_days_of_disuse_end_it_and_the_entry_goes(self):
        self.s.time.now += 30 * 86400 + 1
        self.assertEqual(self.gate().check(self.token), (False, False))
        self.assertEqual(self.settings_status(), 401)
        self.assertEqual(self.stored(), {})

    def test_use_renews_it_across_restarts(self):
        t = self.s.time
        t.now += 20 * 86400
        self.assertEqual(self.settings_status(), 200)
        (entry,) = self.stored().values()
        self.assertEqual(entry["used"], t.now, "the use is written, so a restart keeps it")
        t.now += 29 * 86400
        self.s.stop()
        self.s.start()
        self.assertEqual(self.settings_status(), 200)
        t.now += 30 * 86400 + 1
        self.s.stop()
        self.s.start()
        self.assertEqual(self.settings_status(), 401)

    def test_a_use_is_written_at_most_hourly(self):
        before = self.stored()
        self.s.time.now += 600
        self.assertEqual(self.settings_status(), 200)
        self.assertEqual(self.stored(), before)
        self.s.time.now += admin.STORE_USE_S
        self.assertEqual(self.settings_status(), 200)
        self.assertNotEqual(self.stored(), before)

    def test_a_file_that_cannot_be_read_is_no_sessions(self):
        with open(self.path, "w", encoding="utf-8") as fh:
            fh.write("not json")
        with self.assertLogs("server", "WARNING"):
            self.assertEqual(self.gate().check(self.token), (False, False))


class SettingsTest(AdminCase):
    def setUp(self):
        super().setUp()
        self.cookie = self.s.sign_in()

    def patch(self, payload, headers=None):
        return self.s.json_call("PATCH", "/api/admin/settings", payload, self.cookie, headers)

    def test_get_gives_what_the_page_shows(self):
        status, r, body = self.s.json_call("GET", "/api/admin/settings", cookie=self.cookie)
        self.assertEqual(status, 200)
        self.assertEqual(r.getheader("Cache-Control"), "no-store")
        self.assertEqual(body["v"], 1)
        self.assertEqual(body["set"], {})
        self.assertIsNone(body["version"])
        self.assertEqual(body["file"], tomllib.loads(CONFIG))
        self.assertEqual(body["status"]["interval_s"], 10)
        self.assertEqual(body["status"]["devices"][0]["name"], "NAS")
        self.assertEqual(body["status"]["config"], STATE["config"])
        self.assertEqual(body["credentials"], CREDENTIALS)
        self.assertEqual(body["problems"], [])
        self.assertEqual(body["providers"], {"own": [], "refused": [], "problems": []})
        self.assertNoPassword(json.dumps(body))

    def test_a_valid_change_is_kept_and_written(self):
        status, _, body = self.patch({"v": 1, "set": {"collector.interval_s": 15}})
        self.assertEqual(status, 200)
        self.assertEqual(body["set"], {"collector.interval_s": 15})
        path = os.path.join(self.s.data, overlay.FILE)
        with open(path, "rb") as fh:
            data = fh.read()
        self.assertEqual(json.loads(data), {"v": 1, "set": {"collector.interval_s": 15}})
        self.assertEqual(body["version"], overlay.version_of(data))
        self.assertEqual(stat.S_IMODE(os.stat(path).st_mode), 0o640)
        self.assertIn("admin settings saved: collector.interval_s", self.s.log.getvalue())
        # Reset puts the file's value back.
        status, _, body = self.patch({"reset": ["collector.interval_s"]})
        self.assertEqual((status, body["set"]), (200, {}))

    def test_memory_tights_old_paths_are_written_in_todays_terms(self):
        # An admin.json from before Under strain, kept by hand here as an older server wrote it.
        path = os.path.join(self.s.data, overlay.FILE)
        old = {
            "conditions.memory_tight.available_pct": 15.0,
            "conditions.memory_tight.window_s": 60,
        }
        with open(path, "w", encoding="utf-8") as fh:
            json.dump({"v": 1, "set": old}, fh)
        self.assertEqual(self.s.admin.answer()["set"], old)
        status, _, body = self.patch({"set": {"collector.interval_s": 15}})
        self.assertEqual(status, 200)
        new = {
            "collector.interval_s": 15,
            "conditions.cpu_hot.memory_pct": 85.0,
            "conditions.cpu_hot.window_s": 60,
        }
        self.assertEqual(body["set"], new)
        with open(path, "rb") as fh:
            self.assertEqual(json.loads(fh.read())["set"], new)

    def test_a_refused_change_keeps_nothing_and_has_the_collectors_words(self):
        self.patch({"set": {"collector.interval_s": 15}})
        before = self.s.admin.answer()["version"]
        status, _, body = self.patch({"set": {"collector.http_timeout_s": 16.0}})
        self.assertEqual(status, 400)
        self.assertEqual(body["error"], "collector.http_timeout_s: must be shorter than interval_s")
        # The same words check-config gives for the same file.
        raw = overlay.lay(tomllib.loads(CONFIG), {"collector.http_timeout_s": 16.0})
        with self.assertRaises(config.ConfigError) as caught:
            config.build(raw)
        self.assertEqual(caught.exception.problems, [body["error"]])
        self.assertEqual(self.s.admin.answer()["version"], before)
        status, _, body = self.patch({"set": {"conditions.priority": ["attack", "wan_down"]}})
        self.assertEqual(status, 400)
        self.assertIn('leaves out "device_down", so NAS would never alert', body["error"])

    def test_a_change_needing_an_absent_credential_names_its_variable(self):
        status, _, body = self.patch({"set": {"sources.sonarr.enabled": True}})
        self.assertEqual(status, 400)
        self.assertEqual(body["error"], ".env: KW_SONARR_API_KEY missing (for sonarr)")
        creds = dict(CREDENTIALS, KW_SONARR_API_KEY=True)
        with open(os.path.join(self.s.out, "credentials.json"), "w", encoding="utf-8") as fh:
            json.dump(creds, fh)
        status, _, body = self.patch({"set": {"sources.sonarr.enabled": True}})
        self.assertEqual(status, 200)

    def test_a_path_the_page_may_not_set_is_refused(self):
        for given, words in (
            ({"collector.output_dir": "/x"}, "collector.output_dir: not set on the admin page"),
            (
                {"sources.sonarr.secret": "other"},
                "sources.sonarr.secret: not set on the admin page",
            ),
            (
                {"sources.backup.pattern": "^(a+)+$"},
                "sources.backup.pattern: not set on the admin page",
            ),
            (
                {"sources.updates.holders": [{"name": "x", "pattern": "--password=a"}]},
                "sources.updates.holders: not set on the admin page",
            ),
            ({"look.tabard": "teal"}, "look.tabard: unknown setting"),
            ({"collector.interval_s": "15"}, "collector.interval_s: expected a whole number"),
        ):
            status, _, body = self.patch({"set": given})
            self.assertEqual((status, body["error"]), (400, words))
        status, _, body = self.patch({"reset": ["collector.nothing"]})
        self.assertEqual((status, body["error"]), (400, "collector.nothing: unknown setting"))
        status, _, body = self.patch({"v": 2, "set": {}})
        self.assertEqual(body["error"], "v: must be 1")
        self.assertEqual(self.patch({})[2]["error"], "name a setting in set or reset")

    def test_the_watched_devices_list_replaces_the_files_whole(self):
        devices = [
            {"name": "Gate cam", "kind": "camera", "url": "https://198.51.100.31/"},
            {"name": "NAS", "kind": "machine", "host": "192.0.2.40", "port": 445},
        ]
        status, _, body = self.patch({"set": {"device": devices}})
        self.assertEqual(status, 200)
        raw = overlay.lay(body["file"], body["set"])
        self.assertEqual([t["name"] for t in raw["device"]], ["Gate cam", "NAS"])
        status, _, body = self.patch({"set": {"device": [devices[1], dict(devices[1])]}})
        self.assertEqual(status, 400)
        self.assertEqual(body["error"], 'device[1].name: "NAS" is already the name of device[0]')

    def test_where_a_credential_goes_is_not_set_here(self):
        # A session here could otherwise send a source's credential to any address.
        for path, value in (
            ("sources.radarr.url", "http://203.0.113.9:7878"),
            ("sources.sonarr.verify_tls", False),
            ("sources.lidarr.url", "http://203.0.113.9:8686"),
            ("sources.streams.from", "plex"),
            ("sources.streams.url", "http://203.0.113.9:32400"),
            ("sources.adblock.from", "pihole"),
            ("sources.adblock.verify_tls", False),
        ):
            status, _, body = self.patch({"set": {path: value}})
            self.assertEqual((status, body["error"]), (400, f"{path}: not set on the admin page"))

    def test_the_weather_is_config_tomls_alone_and_the_lightning_is_set_here(self):
        # Every key of [sources.weather] decides whether, where or what of the location is sent.
        for path, value in (
            ("sources.weather.enabled", True),
            ("sources.weather.latitude", 51.5),
            ("sources.weather.longitude", -0.12),
            ("sources.weather.every_s", 900),
            ("sources.weather.url", "http://203.0.113.9/open-meteo"),
            ("sources.weather.verify_tls", False),
            ("sources.weather.secret", "other"),
        ):
            status, _, body = self.patch({"set": {path: value}})
            self.assertEqual((status, body["error"]), (400, f"{path}: not set on the admin page"))
        # The lightning is a display setting, saved for every display as the others are, and
        # held to config.toml's rules.
        status, _, body = self.s.put({"v": 1, "display": {"lightning": False}})
        self.assertEqual((status, body["display"]), (200, {"lightning": False}))
        status, _, data = self.s.json_call("GET", "/api/admin/export", cookie=self.cookie)
        self.assertEqual(
            config.build(tomllib.loads(data.decode())).defaults["display"], {"lightning": False}
        )
        status, _, _ = self.s.put({"v": 1, "display": {"lightning": "off"}})
        self.assertEqual(status, 400)

    def test_the_seasons_are_a_display_setting_saved_for_every_display(self):
        # Saved for every display as the lightning is, written to the export, and held to
        # config.toml's rules.
        status, _, body = self.s.put({"v": 1, "display": {"seasons": False}})
        self.assertEqual((status, body["display"]), (200, {"seasons": False}))
        status, _, data = self.s.json_call("GET", "/api/admin/export", cookie=self.cookie)
        self.assertEqual(
            config.build(tomllib.loads(data.decode())).defaults["display"], {"seasons": False}
        )
        for bad in ("off", 0, None):
            status, _, _ = self.s.put({"v": 1, "display": {"seasons": bad}})
            self.assertEqual(status, 400, bad)

    def test_the_temperature_unit_is_a_display_setting_saved_for_every_display(self):
        # Saved for every display as the lightning is, and written to the export.
        status, _, body = self.s.put({"v": 1, "display": {"temperature": "fahrenheit"}})
        self.assertEqual((status, body["display"]), (200, {"temperature": "fahrenheit"}))
        status, _, data = self.s.json_call("GET", "/api/admin/export", cookie=self.cookie)
        self.assertEqual(
            config.build(tomllib.loads(data.decode())).defaults["display"],
            {"temperature": "fahrenheit"},
        )
        status, _, body = self.s.put({"v": 1, "display": {"temperature": "celsius"}})
        self.assertEqual((status, body["display"]), (200, {"temperature": "celsius"}))
        # A value not in the list, of either type, is refused, and the saved one stands.
        for bad in ("kelvin", "f", 1, True, None):
            status, _, _ = self.s.put({"v": 1, "display": {"temperature": bad}})
            self.assertEqual(status, 400, bad)
        status, _, body = self.s.json_call("GET", "/api/settings")
        self.assertEqual(body["display"], {"temperature": "celsius"})

    def test_the_export_writes_the_weather_ready_to_uncomment_and_names_its_key(self):
        when = dt.datetime(2026, 12, 3, tzinfo=dt.UTC)
        text = admin.export_toml({}, {}, when)
        block = text.split("# [sources.weather]\n", 1)[1].split("\n\n", 1)[0]
        self.assertIn("# latitude = 51.50   # required when the source is on", block)
        self.assertIn("# longitude = -0.12   # required when the source is on", block)
        self.assertIn(
            '# secret = "weather"   # reads KW_WEATHER_API_KEY from .env when it is set', block
        )
        # Uncommented as the export says, the table is one the collector takes.
        table = "[sources.weather]\n" + "\n".join(
            line[2:] for line in block.splitlines() if line.startswith("# ")
        )
        weather = config.build(tomllib.loads(table)).sources["weather"]
        self.assertEqual((weather["latitude"], weather["longitude"]), (51.5, -0.12))
        raw = {"sources": {"weather": {"latitude": 0, "longitude": 0, "secret": "om_paid"}}}
        text = admin.export_toml(raw, {}, when)
        self.assertIn(
            'secret = "om_paid"   # reads KW_OM_PAID_API_KEY from .env when it is set', text
        )
        self.assertEqual(config.build(tomllib.loads(text)).sources["weather"]["latitude"], 0)

    def test_a_source_config_toml_sets_up_is_turned_on_here(self):
        with open(self.s.config_path, "a", encoding="utf-8") as fh:
            fh.write('\n[sources.radarr]\nenabled = false\nurl = "http://192.0.2.31:7878"\n')
        status, _, body = self.patch({"set": {"sources.radarr.enabled": True}})
        self.assertEqual(
            (status, body["error"]), (400, ".env: KW_RADARR_API_KEY missing (for radarr)")
        )

    def test_the_provider_config_toml_names_is_checked_when_turned_on_here(self):
        # A source that is off is not checked until it is turned on, as for its other settings.
        with open(self.s.config_path, encoding="utf-8") as fh:
            base = fh.read()

        def set_up(chosen):
            with open(self.s.config_path, "w", encoding="utf-8") as fh:
                fh.write(
                    base + '\n[sources.streams]\nenabled = false\nurl = "http://192.0.2.20:8181"\n'
                    f'from = "{chosen}"\n'
                )

        for chosen, words in (
            (
                "plx",
                'sources.streams.from: unknown provider "plx"; '
                "use jellyfin, plex, tautulli or tracearr",
            ),
            ("adguard", 'sources.streams.from: "adguard" reads adblock, not streams'),
        ):
            set_up(chosen)
            status, _, body = self.patch({"set": {"sources.streams.enabled": True}})
            self.assertEqual((status, body["error"]), (400, words))
        set_up("tautulli")
        status, _, body = self.patch({"set": {"sources.streams.enabled": True}})
        self.assertEqual(body["error"], ".env: KW_TAUTULLI_API_KEY missing (for streams)")
        text = self.s.json_call("GET", "/api/admin/export", cookie=self.cookie)[2].decode("utf-8")
        streams = text.split("[sources.streams]\n", 1)[1].split("\n[", 1)[0]
        self.assertIn('\nfrom = "tautulli"\n', streams)
        self.assertIn(
            "# Left out: the provider's id, so it reads KW_TAUTULLI_API_KEY from .env.\n"
            '# secret = "tautulli"\n',
            streams,
        )

    def test_the_new_problem_comes_first(self):
        # config.toml with a credential the collector lacks: every change is refused, and the one
        # the change brings is named first.
        with open(self.s.config_path, "a", encoding="utf-8") as fh:
            fh.write('\n[sources.streams]\nurl = "http://192.0.2.20:8181"\n')
        status, _, body = self.patch({"set": {"collector.interval_s": 2}})
        self.assertEqual(status, 400)
        self.assertEqual(body["error"], "collector.interval_s: must be from 5 to 86400")
        self.assertIn(".env: KW_TAUTULLI_API_KEY missing (for streams)", body["problems"])
        answer = self.s.json_call("GET", "/api/admin/settings", cookie=self.cookie)[2]
        self.assertEqual(answer["problems"], [".env: KW_TAUTULLI_API_KEY missing (for streams)"])

    def test_reset_puts_everything_back_the_shared_settings_too(self):
        self.patch({"set": {"collector.interval_s": 15}})
        self.assertEqual(self.s.put({"v": 1, "look": {"tabard": "teal"}})[0], 200)
        status, _, body = self.s.json_call("POST", "/api/admin/reset", {"v": 1}, self.cookie)
        self.assertEqual(status, 200)
        self.assertEqual(body["set"], {})
        with open(os.path.join(self.s.data, overlay.FILE), encoding="utf-8") as fh:
            self.assertEqual(json.load(fh), {"v": 1, "set": {}})
        with open(os.path.join(self.s.data, SHARED_FILE), encoding="utf-8") as fh:
            self.assertEqual(json.load(fh)["look"], {})
        status, _, shared = self.s.json_call("GET", "/api/settings")
        self.assertEqual(
            shared,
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

    def test_reset_clears_the_rates_and_with_the_export_leaves_what_is_the_households_own(self):
        # The keep, the wish list and the dates are the household's own, no setting of config.toml:
        # the reset puts the settings back to config.toml and leaves them, and the export, a
        # config.toml, has no table for them. The realm's rates are [economy], so they go.
        keep = {
            "medieval": {
                "placed": {"camp": {"decor1": "kw.medieval/hanging"}},
                "away": ["kw.medieval/horn"],
            }
        }
        wishes = {"order": ["kw.medieval/hourglass"], "off": ["kw.medieval/birdcage"]}
        dates = {"list": [{"name": "Ada's birthday", "day": "05-14"}], "since": "2026-09-14"}
        given = {"v": 1, "look": {"tabard": "teal"}, "economy": {"preset": "fast", "wage": 14}}
        own = {"keep": keep, "wishes": wishes, "dates": dates}
        self.assertEqual(self.s.put({**given, **own})[0], 200)
        text = self.s.json_call("GET", "/api/admin/export", cookie=self.cookie)[2].decode("utf-8")
        self.assertNotIn("[keep", text)
        self.assertNotIn("[wishes", text)
        self.assertNotIn("[dates", text)
        self.assertNotIn("Ada", text)
        self.assertNotIn("kw.medieval/hanging", text)
        self.assertNotIn("kw.medieval/hourglass", text)
        self.assertIn('preset = "fast"', text)
        status, _, _ = self.s.json_call("POST", "/api/admin/reset", {"v": 1}, self.cookie)
        self.assertEqual(status, 200)
        status, _, shared = self.s.json_call("GET", "/api/settings")
        self.assertEqual((shared["look"], shared["economy"]), ({}, {}))
        self.assertEqual({section: shared[section] for section in own}, own)

    def test_reset_is_refused_while_config_toml_alone_would_be(self):
        self.patch({"set": {"collector.interval_s": 15}})
        with open(self.s.config_path, "w", encoding="utf-8") as fh:
            fh.write("[collector\n")
        status, _, body = self.s.json_call("POST", "/api/admin/reset", {"v": 1}, self.cookie)
        self.assertEqual(status, 400)
        self.assertIn("config.toml", body["error"])
        self.assertEqual(self.s.admin.answer()["set"], {"collector.interval_s": 15})

    def test_the_store_is_read_again_at_start_and_a_key_it_cannot_hold_left_out(self):
        path = os.path.join(self.s.data, overlay.FILE)
        with open(path, "w", encoding="utf-8") as fh:
            json.dump({"v": 1, "set": {"collector.interval_s": 15, "collector.gone_s": 3}}, fh)
        with self.assertLogs("server", "WARNING") as logs:
            again = admin.Admin(
                self.s.data, self.s.out, self.s.config_path, self.s.admin.gate, None
            )
        self.assertEqual(again.answer()["set"], {"collector.interval_s": 15})
        self.assertIn("collector.gone_s: unknown setting, so it is left out", logs.output[0])

    def test_a_store_changed_by_hand_is_read_again(self):
        self.patch({"set": {"collector.interval_s": 15}})
        path = os.path.join(self.s.data, overlay.FILE)
        with open(path, "w", encoding="utf-8") as fh:
            fh.write('{"v": 1, "set": {"collector.interval_s": 20}}\n')
        body = self.s.json_call("GET", "/api/admin/settings", cookie=self.cookie)[2]
        self.assertEqual(body["set"], {"collector.interval_s": 20})
        with open(path, "rb") as fh:
            self.assertEqual(body["version"], overlay.version_of(fh.read()))
        os.unlink(path)
        body = self.s.json_call("GET", "/api/admin/settings", cookie=self.cookie)[2]
        self.assertEqual((body["set"], body["version"]), ({}, None))

    def test_the_export_is_a_complete_config_toml_without_credentials(self):
        self.patch(
            {
                "set": {
                    "collector.interval_s": 15,
                    "conditions.disk_full.pct": 80,
                    "device": [
                        {"name": "NAS", "kind": "machine", "host": "192.0.2.40", "port": 445}
                    ],
                }
            }
        )
        self.s.put(
            {
                "v": 1,
                "look": {
                    "tabard": "teal",
                    "world": "kw.cyber/world.neon",
                    "items": {"main": "kw.base/main.arming"},
                    "devices": {"camera": "medieval"},
                },
                "display": {"clock": 12},
            }
        )
        status, r, data = self.s.json_call("GET", "/api/admin/export", cookie=self.cookie)
        self.assertEqual(status, 200)
        self.assertEqual(r.getheader("Content-Type"), "text/plain; charset=utf-8")
        self.assertEqual(r.getheader("Content-Disposition"), 'attachment; filename="config.toml"')
        text = data.decode("utf-8")
        raw = tomllib.loads(text)
        exported = config.build(raw)
        layered = config.build(overlay.lay(tomllib.loads(CONFIG), self.s.admin.answer()["set"]))
        self.assertEqual(exported.collector, layered.collector)
        self.assertEqual(exported.conditions, layered.conditions)
        self.assertEqual(exported.sources, layered.sources)
        self.assertEqual(exported.devices, layered.devices)
        self.assertEqual(
            exported.defaults["look"],
            {
                "world": "kw.cyber/world.neon",
                "skin": "tan",
                "tabard": "teal",
                "items": {"main": "kw.base/main.arming"},
                "devices": {"camera": "medieval"},
            },
        )
        self.assertIn('items = { main = "kw.base/main.arming" }', text)
        self.assertIn('# foe = "goblin"   # left out: the page\'s own', text)
        self.assertEqual(exported.defaults["display"], {"clock": 12})
        self.assertIn("# Not set up.", text)
        self.assertIn("# [sources.radarr]", text)
        self.assertIn("reads KW_SONARR_API_KEY from .env", text)
        self.assertNotIn("api_key =", text.lower())
        self.assertTrue(all(len(line) <= 120 for line in text.splitlines()))
        self.assertNoPassword(text)

    def test_the_schema_is_served_to_a_signed_in_page(self):
        status, _, body = self.s.json_call("GET", "/api/admin/schema", cookie=self.cookie)
        self.assertEqual(status, 200)
        self.assertEqual(body, config.schema.SCHEMA)

    def test_credentials_json_is_read_and_never_served(self):
        self.assertEqual(self.s.request("GET", "/data/credentials.json")[0], 404)
        self.assertEqual(self.s.request("GET", "/data/../data/credentials.json")[0], 404)


MYFLIX = """\
format = 1
id = "myflix"
kind = "streams"
name = "Myflix"

[credentials]
token = "Myflix's token, from its settings page."

[settings]
page_size = { type = "integer", default = 10, min = 1, max = 50, help = "Sessions read per call." }

[[request]]
path = "/api/sessions"
query = { limit = "{setting.page_size}" }
headers = { X-Token = "{credential.token}" }

[fill]
count = { path = "$.total", type = "int" }

[fill.sessions]
each = "$.sessions[*]"

[fill.sessions.vars]
title = "$.title"

[[fill.sessions.title]]
try = ["{title}"]
"""


class RealmTest(AdminCase):
    """The realm file from the admin page: the download, the restore and the reset, which reach
    the collector through realm-admin.json in the server's folder."""

    def setUp(self):
        super().setUp()
        self.cookie = self.s.sign_in()

    def action(self):
        path = os.path.join(self.s.data, realm_file.ADMIN_FILE)
        if not os.path.exists(path):
            return None
        self.assertEqual(os.stat(path).st_mode & 0o777, 0o640)
        with open(path, "rb") as fh:
            return realm_file.admin_parse(fh.read())

    def test_the_download_is_the_collectors_copy_or_404_before_there_is_one(self):
        status, r, body = self.s.json_call("GET", "/api/admin/realm", cookie=self.cookie)
        self.assertEqual((status, body), (404, {"error": "No realm file yet"}))
        data = realm_file.dump(REALM)
        with open(os.path.join(self.s.out, realm_file.FILE), "wb") as fh:
            fh.write(data)
        status, r, body = self.s.request("GET", "/api/admin/realm", headers={"Cookie": self.cookie})
        self.assertEqual((status, body), (200, data))
        self.assertEqual(r.getheader("Cache-Control"), "no-store")
        self.assertEqual(r.getheader("Content-Type"), "application/json")
        self.assertRegex(
            r.getheader("Content-Disposition"),
            r'^attachment; filename="knightwatcher-realm-\d{4}-\d{2}-\d{2}\.json"$',
        )
        self.assertEqual(self.s.admin.realm_download(dt.date(2026, 12, 23))[1],
                         "knightwatcher-realm-2026-12-23.json")  # fmt: skip

    def test_a_restore_takes_only_a_file_the_collector_would_take_as_it_is(self):
        bad = {**REALM, "purse": {"crowns": -5, "carry": 0}, "owned": [{"item": "cage"}]}
        status, _, body = self.s.json_call("POST", "/api/admin/realm/restore", bad, self.cookie)
        self.assertEqual(status, 400)
        self.assertEqual(
            body["problems"],
            [
                "purse.crowns is not a whole number from 0",
                "owned[0] is not an item, when and by whom",
                "knight.medieval.camp.decor2 is kw.medieval/tankard, which is not owned",
            ],
        )
        # and so is one whose bestiary would be mended: the trophy that is none, by its place
        book = {
            "since": "2026-12-20T18:00:04Z",
            "last": "2026-12-23T14:20:31Z",
            "met": {},
            "flies": None,
            "counts": {"crates": 0, "backups": 0},
            "streaks": {"watch": 0, "calm": 0, "backup": 0},
            "day": {"day": "2026-12-23", "whole": True, "able": True, "calm": True,
                    "backup": True, "overdue": False},
            "trophies": [{"id": "goblin.1", "at": "2026-12-20T19:02:31Z"}],
        }  # fmt: skip
        bad_trophy = {**book, "trophies": [*book["trophies"], {"id": "wolf.1", "at": "now"}]}
        for given, want in (
            ([], ["not an object"]),
            ({**REALM, "v": 2}, ["v is not 1"]),
            (
                {**REALM, "bestiary": bad_trophy},
                ["bestiary.trophies[1] is not a milestone and when"],
            ),
        ):
            status, _, body = self.s.json_call(
                "POST", "/api/admin/realm/restore", given, self.cookie
            )
            self.assertEqual((status, body["problems"]), (400, want))
        self.assertIsNone(self.action())
        good = {**REALM, "bestiary": book}
        status, _, body = self.s.json_call("POST", "/api/admin/realm/restore", good, self.cookie)
        self.assertEqual((status, body["do"]), (202, "restore"))
        action, why = self.action()
        self.assertIsNone(why)
        self.assertEqual(action, {"id": body["id"], "do": "restore", "realm": good})
        self.assertIn(f"realm restore from the admin page sent to the collector ({body['id']})",
                      self.s.log.getvalue())  # fmt: skip
        # a file under the cap that the collector, writing it indented, could not read back
        with self.assertRaises(admin.Refused) as refused:
            self.s.admin.realm_restore({**REALM, "kept": [0] * 300_000})
        self.assertIn("larger than the collector reads", refused.exception.problems[0])
        # a body over the cap is refused from its length, unread, and the connection closed
        h = {"Content-Type": "application/json", "Cookie": self.cookie}
        h["Content-Length"] = str(1024 * 1024 + 1)
        status, _, data = self.s.request("POST", "/api/admin/realm/restore", b"{}", h)
        self.assertEqual(status, 413)
        self.assertIn("realm files are larger than 1048576 bytes", data.decode())

    def test_a_reset_is_sent_with_really_true_and_nothing_else(self):
        for given in ({}, {"really": 1}, {"really": True, "now": True}, [True], {"v": 1}):
            status, _, body = self.s.json_call("POST", "/api/admin/realm/reset", given, self.cookie)
            self.assertEqual(
                (status, body["error"]), (400, 'send {"really": true} to reset the realm')
            )
        self.assertIsNone(self.action())
        status, _, body = self.s.json_call(
            "POST", "/api/admin/realm/reset", {"really": True}, self.cookie
        )
        self.assertEqual((status, body["do"]), (202, "reset"))
        self.assertEqual(self.action(), ({"id": body["id"], "do": "reset"}, None))
        # a second action replaces one the collector has not applied
        again = self.s.json_call("POST", "/api/admin/realm/reset", {"really": True}, self.cookie)[2]
        self.assertNotEqual(again["id"], body["id"])
        self.assertEqual(self.action()[0]["id"], again["id"])

    def test_the_page_is_given_the_realm_section_of_the_state_file(self):
        section = {"on": True, "purse": 412, "admin": {"id": "c" * 32, "ok": True}}
        with open(os.path.join(self.s.out, "state.json"), "w", encoding="utf-8") as fh:
            json.dump({**STATE, "realm": section}, fh)
        answer = self.s.json_call("GET", "/api/admin/settings", cookie=self.cookie)[2]
        self.assertEqual(answer["status"]["realm"], section)


class OwnProvidersTest(AdminCase):
    """Provider files of the user's own, in the providers folder beside config.toml: the checks
    use them as the collector does, the page is told of them, and the export keeps their
    settings."""

    def setUp(self):
        super().setUp()
        self.cookie = self.s.sign_in()
        folder = os.path.join(self.s.base, "providers")
        os.mkdir(folder)
        with open(os.path.join(folder, "myflix.toml"), "w", encoding="utf-8") as fh:
            fh.write(MYFLIX)
        with open(os.path.join(folder, "spare.toml"), "w", encoding="utf-8") as fh:
            fh.write(MYFLIX.replace('"myflix"', '"spare"').replace('"/api/', '"api/'))

    def patch(self, payload):
        return self.s.json_call("PATCH", "/api/admin/settings", payload, self.cookie)

    def credentials(self, **extra):
        with open(os.path.join(self.s.out, "credentials.json"), "w", encoding="utf-8") as fh:
            json.dump({**CREDENTIALS, **extra}, fh)

    def test_the_page_is_told_of_each_file_and_each_left_out(self):
        body = self.s.json_call("GET", "/api/admin/settings", cookie=self.cookie)[2]
        own = body["providers"]["own"]
        self.assertEqual(
            [(p["id"], p["kind"], p["name"]) for p in own], [("myflix", "streams", "Myflix")]
        )
        self.assertEqual(
            own[0]["credentials"],
            [{"field": "token", "help": "Myflix's token, from its settings page."}],
        )
        self.assertEqual(own[0]["settings"][0]["key"], "page_size")
        problem = "providers/spare.toml: request[0].path: must start with /"
        self.assertEqual(body["providers"]["refused"], [{"id": "spare", "problems": [problem]}])
        self.assertEqual(body["providers"]["problems"], [problem])
        # A file left out is not a problem of the settings: the collector runs on.
        self.assertEqual(body["problems"], [])

    def test_from_may_name_a_file_and_its_credential_is_checked_by_name(self):
        with open(self.s.config_path, encoding="utf-8") as fh:
            base = fh.read()

        def set_up(chosen):
            with open(self.s.config_path, "w", encoding="utf-8") as fh:
                fh.write(
                    base + '\n[sources.streams]\nenabled = false\nurl = "http://192.0.2.20:8080"\n'
                    f'from = "{chosen}"\n'
                )

        set_up("myflix")
        change = {"set": {"sources.streams.enabled": True}}
        status, _, body = self.patch(change)
        self.assertEqual(status, 400)
        self.assertEqual(body["problems"], [".env: KW_MYFLIX_TOKEN missing (for streams)"])
        self.credentials(KW_MYFLIX_TOKEN=True)
        status, _, body = self.patch(change)
        self.assertEqual(status, 200, body)
        set_up("plx")
        status, _, body = self.patch({"set": {"collector.interval_s": 15}})
        self.assertEqual(status, 400)
        self.assertEqual(
            body["problems"][0],
            'sources.streams.from: unknown provider "plx"; '
            "use jellyfin, plex, tautulli, tracearr or myflix",
        )
        # A file that was left out may be named: that source fails, and the collector runs.
        set_up("spare")
        status, _, body = self.patch({"set": {"collector.interval_s": 15}})
        self.assertEqual(status, 200, body)

    def test_the_export_keeps_the_settings_a_file_declares(self):
        with open(self.s.config_path, "a", encoding="utf-8") as fh:
            fh.write(
                '\n[sources.streams]\nurl = "http://192.0.2.20:8080"\n'
                'from = "myflix"\npage_size = 20\n'
            )
        text = self.s.json_call("GET", "/api/admin/export", cookie=self.cookie)[2].decode("utf-8")
        self.assertIn(
            "# Sessions read per call. Declared by the myflix provider.\npage_size = 20\n", text
        )
        self.assertIn("so it reads KW_MYFLIX_TOKEN from .env.", text)
        found = self.s.admin.providers(None)
        exported = config.build(tomllib.loads(text), providers=found)
        self.assertEqual(exported.sources["streams"]["page_size"], 20)
        self.assertEqual(exported.sources["streams"]["from"], "myflix")


class ImportsListTest(AdminCase):
    """[[sources.imports]] is set in config.toml alone: the page is given it as the file has it,
    the admin page cannot set it, every change is still checked with it, and the export keeps it."""

    ENTRIES = (
        '\n[[sources.imports]]\nname = "sonarr-4k"\nfrom = "sonarr"\n'
        'url = "http://192.0.2.34:8989"\nsecret = "sonarr_4k"\n'
        '\n[[sources.imports]]\nname = "old"\nfrom = "radarr"\nenabled = false\n'
    )

    def setUp(self):
        super().setUp()
        self.cookie = self.s.sign_in()
        with open(self.s.config_path, "a", encoding="utf-8") as fh:
            fh.write(self.ENTRIES)

    def patch(self, payload):
        return self.s.json_call("PATCH", "/api/admin/settings", payload, self.cookie)

    def credentials(self, **extra):
        with open(os.path.join(self.s.out, "credentials.json"), "w", encoding="utf-8") as fh:
            json.dump({**CREDENTIALS, **extra}, fh)

    def test_the_page_is_given_the_list_and_cannot_set_it(self):
        body = self.s.json_call("GET", "/api/admin/settings", cookie=self.cookie)[2]
        self.assertEqual(
            [(e["name"], e["from"]) for e in body["file"]["sources"]["imports"]],
            [("sonarr-4k", "sonarr"), ("old", "radarr")],
        )
        for path in ("sources.imports.enabled", "sources.imports.url", "sources.imports"):
            status, _, body = self.patch({"set": {path: True}})
            self.assertEqual(status, 400, path)
        status, _, body = self.patch({"set": {"sources.imports.enabled": False}})
        self.assertEqual(body["problems"], ["sources.imports.enabled: not set on the admin page"])

    def test_a_change_is_checked_with_the_list(self):
        # The entry's own variable is checked by name, as the collector reports it.
        self.credentials()
        status, _, body = self.patch({"set": {"collector.interval_s": 15}})
        self.assertEqual(status, 400)
        self.assertEqual(
            body["problems"],
            [".env: KW_SONARR_4K_API_KEY missing (for imports:sonarr-4k)"],
        )
        self.credentials(KW_SONARR_4K_API_KEY=True)
        status, _, body = self.patch({"set": {"collector.interval_s": 15}})
        self.assertEqual(status, 200, body)
        # A section turned on here at the entry's address reads the service twice: refused.
        with open(self.s.config_path, encoding="utf-8") as fh:
            text = fh.read().replace("http://192.0.2.30:8989", "http://192.0.2.34:8989")
        with open(self.s.config_path, "w", encoding="utf-8") as fh:
            fh.write(text)
        status, _, body = self.patch({"set": {"sources.sonarr.enabled": True}})
        self.assertEqual(status, 400)
        self.assertEqual(
            body["problems"][0],
            "sources.imports[0].url: sonarr at this address is read by [sources.sonarr] already; "
            "remove one",
        )

    def test_the_export_keeps_the_list(self):
        text = self.s.json_call("GET", "/api/admin/export", cookie=self.cookie)[2].decode("utf-8")
        self.assertIn(
            '[[sources.imports]]\nname = "sonarr-4k"\nfrom = "sonarr"\n'
            'url = "http://192.0.2.34:8989"\nsecret = "sonarr_4k"\n',
            text,
        )
        raw = tomllib.loads(text)
        self.assertEqual(
            raw["sources"]["imports"], tomllib.loads(CONFIG + self.ENTRIES)["sources"]["imports"]
        )
        env = {"KW_SONARR_4K_API_KEY": "an-invented-key"}
        self.assertEqual(config.build(raw, env).sources["imports:sonarr-4k"]["secret"], "sonarr_4k")

    def test_an_export_without_entries_says_so(self):
        with open(self.s.config_path, "w", encoding="utf-8") as fh:
            fh.write(CONFIG)
        text = self.s.json_call("GET", "/api/admin/export", cookie=self.cookie)[2].decode("utf-8")
        self.assertIn("\n# None.\n", text)
        self.assertNotIn("imports", tomllib.loads(text)["sources"])


class ChecksListTest(AdminCase):
    """[[sources.json]] is set in config.toml alone, as [[sources.imports]] is: the page is given
    it, cannot set it, every change is checked with it, and the export keeps it, value and all."""

    ENTRIES = (
        '\n[[sources.json]]\nname = "nas-temp"\nurl = "http://192.0.2.40:8080/api/status"\n'
        'path = "$.disks[0].temp_c"\ntest = "above"\nvalue = 70.5\nheadline = "NAS HOT"\n'
        'detail = "disk at {value} C"\nas = "cpu_hot"\nheader = "X-Api-Key"\nsecret = "nas"\n'
        '\n[[sources.json]]\nname = "raid"\nurl = "http://192.0.2.40:8080/api/raid"\n'
        'path = "$.state"\ntest = "equals"\nvalue = "degraded"\nheadline = "RAID"\n'
        'as = "disk_full"\n'
    )

    def setUp(self):
        super().setUp()
        self.cookie = self.s.sign_in()
        with open(self.s.config_path, "a", encoding="utf-8") as fh:
            fh.write(self.ENTRIES)

    def patch(self, payload):
        return self.s.json_call("PATCH", "/api/admin/settings", payload, self.cookie)

    def credentials(self, **extra):
        with open(os.path.join(self.s.out, "credentials.json"), "w", encoding="utf-8") as fh:
            json.dump({**CREDENTIALS, **extra}, fh)

    def test_the_page_is_given_the_list_and_cannot_set_it(self):
        body = self.s.json_call("GET", "/api/admin/settings", cookie=self.cookie)[2]
        self.assertEqual(
            [(e["name"], e["as"]) for e in body["file"]["sources"]["json"]],
            [("nas-temp", "cpu_hot"), ("raid", "disk_full")],
        )
        status, _, body = self.patch({"set": {"sources.json.headline": "X"}})
        self.assertEqual(status, 400)
        self.assertEqual(body["problems"], ["sources.json.headline: not set on the admin page"])

    def test_a_change_is_checked_with_the_list(self):
        self.credentials()
        status, _, body = self.patch({"set": {"collector.interval_s": 15}})
        self.assertEqual(status, 400)
        self.assertEqual(body["problems"], [".env: KW_NAS_HEADER missing (for json:nas-temp)"])
        self.credentials(KW_NAS_HEADER=True)
        status, _, body = self.patch({"set": {"collector.interval_s": 15}})
        self.assertEqual(status, 200, body)
        # A priority set here that leaves out a condition a check borrows is refused.
        priority = [c for c in config.CONDITION_IDS if c != "disk_full"]
        status, _, body = self.patch({"set": {"conditions.priority": priority}})
        self.assertEqual(status, 400)
        self.assertEqual(
            body["problems"],
            [
                'sources.json[1].as: conditions.priority leaves out "disk_full", so this check '
                "would never be raised; add it there, or borrow another"
            ],
        )

    def test_the_export_keeps_the_list(self):
        text = self.s.json_call("GET", "/api/admin/export", cookie=self.cookie)[2].decode("utf-8")
        self.assertIn('[[sources.json]]\nname = "nas-temp"\n', text)
        raw = tomllib.loads(text)
        self.assertEqual(
            raw["sources"]["json"], tomllib.loads(CONFIG + self.ENTRIES)["sources"]["json"]
        )
        env = {"KW_NAS_HEADER": "an-invented-header"}
        c = config.build(raw, env)
        self.assertEqual(c.sources["json:nas-temp"]["value"], 70.5)
        self.assertEqual(c.secret("json:nas-temp"), {"header": "an-invented-header"})


class PageTest(unittest.TestCase):
    def test_the_admin_page_is_served_at_admin_and_stamped_with_the_rest(self):
        root = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
        with tempfile.TemporaryDirectory() as tmp:
            web = os.path.join(tmp, "web")
            shutil.copytree(os.path.join(root, "web"), web, ignore=shutil.ignore_patterns("data"))
            version = stamp.stamp(web)
            s = AdminRunning(web=web)
            try:
                status, r, _ = s.request("GET", "/admin")
                self.assertEqual((status, r.getheader("Location")), (302, "admin/"))
                status, r, body = s.request("GET", "/admin/")
                self.assertEqual(status, 200)
                self.assertEqual(r.getheader("Content-Type"), "text/html; charset=utf-8")
                self.assertEqual(r.getheader("Cache-Control"), "no-cache")
                text = body.decode("utf-8")
                self.assertIn(f'<meta name="kw-version" content="{version}">', text)
                self.assertIn(f'<script src="admin.js?v={version}"></script>', text)
                self.assertIn(f'<script src="../js/knight.js?v={version}"></script>', text)
                self.assertIn(f'href="admin.css?v={version}"', text)
                self.assertIn("default-src 'self'", r.getheader("Content-Security-Policy"))
                status, r, _ = s.request("GET", f"/admin/admin.js?v={version}")
                self.assertEqual(status, 200)
                self.assertIn("immutable", r.getheader("Cache-Control"))
            finally:
                s.close()

    def test_the_page_links_to_the_source_signed_in_and_out(self):
        # The AGPL's offer of the source: the walls' link, KW.settings.SOURCE, at the foot of the
        # rail, in the sheet of sections below 720 pixels, and on the card shown while signed out
        # or while the page is off.
        root = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
        with open(os.path.join(root, "web", "admin", "admin.js"), encoding="utf-8") as fh:
            text = fh.read()
        self.assertIn(
            "function sourceLink() { const a = el('a', 'src', 'Source code (AGPL-3.0)'); "
            "a.href = KW.settings.SOURCE; a.target = '_blank'; a.rel = 'noopener noreferrer'; "
            "return a; }",
            text,
        )
        rail = text[text.index("const foot = el('div', 'foot'") :]
        self.assertIn("foot.appendChild(sourceLink()); rail.appendChild(foot);", rail[:300])
        sheet = text[text.index("function sheet()") : text.index("async function exportOpen()")]
        self.assertIn("sf.appendChild(sourceLink());", sheet)
        gate = text[text.index("function gate()") : text.index("let pauseTimer")]
        self.assertEqual(gate.count("c.appendChild(sourceNote());"), 2)
        with open(os.path.join(root, "web", "js", "settings.js"), encoding="utf-8") as fh:
            self.assertIn(
                "const SOURCE = 'https://github.com/knightwatcher-io/knightwatcher';", fh.read()
            )


class StartTest(unittest.TestCase):
    def test_the_password_is_taken_out_of_the_environment_and_never_logged(self):
        password = secrets.token_urlsafe(18)
        log = io.StringIO()
        handler = logging.StreamHandler(log)
        logging.getLogger("server").addHandler(handler)
        self.addCleanup(logging.getLogger("server").removeHandler, handler)
        with (
            tempfile.TemporaryDirectory() as tmp,
            mock.patch.dict(os.environ, {admin.PASSWORD_VARIABLE: password}),
            mock.patch.object(app.Server, "serve_forever", side_effect=SystemExit(0)),
            mock.patch("server.app.signal.signal"),
        ):
            web = os.path.join(tmp, "web")
            os.makedirs(web)
            with open(os.path.join(web, "index.html"), "w") as fh:
                fh.write("<p>page</p>\n")
            with self.assertRaises(SystemExit):
                app.main(
                    [
                        "--web", web, "--out", tmp, "--data", tmp, "--address", "127.0.0.1",
                        "--port", "0", "--config", os.path.join(tmp, "config.toml"),
                    ]
                )  # fmt: skip
            self.assertNotIn(admin.PASSWORD_VARIABLE, os.environ)
        self.assertNotIn(password, log.getvalue())
        self.assertIn("server started", log.getvalue())


if __name__ == "__main__":
    unittest.main()
