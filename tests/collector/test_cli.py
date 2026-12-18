import contextlib
import io
import json
import os
import secrets
import signal
import tempfile
import threading
import time
import unittest
from unittest import mock

from collector import cli, contract, schema
from collector.cli import main
from kw_helpers import FakeProc


class Clock:
    """Time that passes only as it is waited for, and what the waits were."""

    def __init__(self, stop_after=None):
        self.now, self.waits, self.stop_after = 1000.0, [], stop_after

    def monotonic(self):
        return self.now

    def is_set(self):
        return self.stop_after is not None and len(self.waits) >= self.stop_after

    def wait(self, seconds):
        self.waits.append(seconds)
        self.now += seconds


class Looked:
    """Settings that have changed at the nth look, or whose nth look fails."""

    def __init__(self, at=None, error=None):
        self.at, self.error, self.looks = at, error, 0

    def changed(self):
        self.looks += 1
        if self.looks == self.at and self.error:
            raise self.error
        return self.looks == self.at


class RestTest(unittest.TestCase):
    def rest(self, interval, looked, spent=0.0, stop_after=None):
        clock = Clock(stop_after)
        with mock.patch.object(cli.time, "monotonic", clock.monotonic):
            cli._rest(clock, looked, interval, 1000.0 - spent)
        return clock.waits

    def test_a_short_interval_is_one_wait_less_what_the_poll_took(self):
        looked = Looked(at=1)
        self.assertEqual(self.rest(10, looked, spent=3.0), [7.0])
        self.assertEqual(self.rest(60, looked), [60.0])
        self.assertEqual(self.rest(10, looked, spent=12.0), [0.0], "a late poll waits for nothing")
        self.assertEqual(looked.looks, 0)

    def test_a_long_interval_is_waited_out_a_minute_at_a_time(self):
        looked = Looked()
        self.assertEqual(self.rest(150, looked), [60, 60, 30.0])
        self.assertEqual(looked.looks, 2)

    def test_changed_settings_end_a_long_wait(self):
        self.assertEqual(self.rest(86400, Looked(at=3)), [60] * 3)
        self.assertEqual(self.rest(86400, Looked(at=2, error=OSError("gone"))), [60] * 2)

    def test_the_stop_ends_a_long_wait(self):
        self.assertEqual(self.rest(86400, Looked(), stop_after=1), [60])


class CliTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.proc = FakeProc()
        self.addCleanup(self.proc.cleanup)
        self.out = os.path.join(self.tmp.name, "out")
        self.var = os.path.join(self.tmp.name, "var")
        os.mkdir(self.out)
        os.mkdir(self.var)
        self.config = os.path.join(self.tmp.name, "config.toml")
        self.env_file = os.path.join(self.tmp.name, ".env")
        self.write_config("")
        # No credential from the environment the tests run in reaches them.
        clean = {k: v for k, v in os.environ.items() if not k.startswith("KW_")}
        patcher = mock.patch.dict(os.environ, clean, clear=True)
        patcher.start()
        self.addCleanup(patcher.stop)

    def write_env(self, text: str) -> None:
        with open(self.env_file, "w", encoding="utf-8") as fh:
            fh.write(text)

    def write_config(self, extra: str) -> None:
        with open(self.config, "w", encoding="utf-8") as fh:
            fh.write(
                f'[collector]\noutput_dir = "{self.out}"\nstate_dir = "{self.var}"\n'
                f'proc_root = "{self.proc.root}"\n'
                f'[sources.host]\ndisks = [{{ mount = "/data", path = "{self.tmp.name}" }}]\n'
                "[sources.ssh]\n"
                '[sources.updates]\nholders = [{ name = "nightly", pattern = "nightly" }]\n' + extra
            )

    def run_cli(self, *args):
        err, out = io.StringIO(), io.StringIO()
        with contextlib.redirect_stderr(err), contextlib.redirect_stdout(out):
            code = main(["--config", self.config, *args])
        return code, out.getvalue(), err.getvalue()

    def test_check_config_ok(self):
        code, out, _ = self.run_cli("--check-config")
        self.assertEqual(code, 0)
        self.assertIn("config ok: 3 sources enabled (host, ssh, updates)\n", out)
        self.write_config(
            '[sources.pi]\nhost = "192.0.2.4"\n'
            '[[device]]\nname = "NAS"\nkind = "machine"\nhost = "192.0.2.40"\nport = 445\n'
        )
        code, out, _ = self.run_cli("--check-config")
        self.assertEqual(
            out, "config ok: 4 sources enabled (host, ssh, updates, pi); 2 watched (Pi, NAS)\n"
        )

    def test_check_config_warns_of_old_settings_read_in_todays_terms(self):
        self.write_config("[conditions.memory_tight]\navailable_pct = 10.0\n")
        code, out, err = self.run_cli("--check-config")
        self.assertEqual(code, 0)
        self.assertIn("config ok: 3 sources enabled", out)
        self.assertEqual(
            err,
            "warning: conditions.memory_tight.available_pct = 10: read as "
            "conditions.cpu_hot.memory_pct = 90, since Under strain (cpu_hot) now covers memory; "
            "set that instead\n",
        )

    def test_check_config_refuses_an_interval_no_wait_could_hold(self):
        # It passed once, and the collector stopped at its first wait and after every restart.
        path = os.path.join(self.tmp.name, "config.toml")
        with open(path, encoding="utf-8") as fh:
            text = fh.read()
        with open(path, "w", encoding="utf-8") as fh:
            fh.write(text.replace("[collector]\n", "[collector]\ninterval_s = 10000000000\n", 1))
        code, _, err = self.run_cli("--check-config")
        self.assertEqual(code, 2)
        self.assertEqual(err, "config: collector.interval_s: must be from 5 to 86400\n")
        self.assertLess(schema.setting("collector", "interval_s")["max"], threading.TIMEOUT_MAX)

    def test_the_loop_takes_up_a_change_in_the_middle_of_a_long_wait(self):
        old = {s: signal.getsignal(s) for s in (signal.SIGINT, signal.SIGTERM)}
        self.addCleanup(lambda: [signal.signal(s, h) for s, h in old.items()])
        admin = os.path.join(self.tmp.name, "admin.json")
        state = os.path.join(self.out, "state.json")
        taken = []

        def within(seconds, done):
            end = time.monotonic() + seconds
            while time.monotonic() < end and not done():
                time.sleep(0.02)

        def interval():
            with contextlib.suppress(OSError, ValueError), open(state, encoding="utf-8") as fh:
                return json.load(fh)["interval_s"]

        def correct():
            within(10, lambda: interval() == 86400)
            with open(admin, "w", encoding="utf-8") as fh:
                json.dump({"v": 1, "set": {"collector.interval_s": 20}}, fh)
            within(10, lambda: interval() == 20)
            taken.append(interval())
            os.kill(os.getpid(), signal.SIGINT)

        with open(self.config, encoding="utf-8") as fh:
            text = fh.read()
        with open(self.config, "w", encoding="utf-8") as fh:
            fh.write(text.replace("[collector]\n", "[collector]\ninterval_s = 86400\n", 1))
        threading.Thread(target=correct, daemon=True).start()
        with mock.patch.object(cli, "LOOK_S", 0.05):
            code, _, _ = self.run_cli("--admin", admin)
        self.assertEqual((code, taken), (0, [20]))

    def test_check_config_reports_problems(self):
        self.write_config('[sources.adblock]\nurl = "http://192.0.2.53"\n')
        code, _, err = self.run_cli("--check-config")
        self.assertEqual(code, 2)
        self.assertIn("config: .env: KW_ADGUARD_USERNAME missing (for adblock)", err)
        self.assertIn("config: .env: KW_ADGUARD_PASSWORD missing (for adblock)", err)

    def test_check_config_reads_the_process_environment(self):
        self.write_config('[sources.streams]\nurl = "http://192.0.2.20:8181"\n')
        key = secrets.token_hex(16)
        with mock.patch.dict(os.environ, {"KW_TAUTULLI_API_KEY": key}):
            code, out, err = self.run_cli("--check-config")
        self.assertEqual(code, 0, err)
        self.assertNotIn(key, out + err)

    def test_check_config_reads_an_env_file_instead(self):
        self.write_config(
            '[sources.streams]\nurl = "http://192.0.2.20:8181"\n'
            '[sources.adblock]\nurl = "http://192.0.2.53"\n'
        )
        key, password = secrets.token_hex(16), secrets.token_urlsafe(18) + "$#'"
        quoted = password.replace("'", "")
        self.write_env(
            "# credentials for the check\n"
            f"KW_TAUTULLI_API_KEY={key}\n"
            "KW_ADGUARD_USERNAME=knightwatcher\n"
            f"KW_ADGUARD_PASSWORD='{quoted}'\n"
            "KW_OUT=/srv/www/knightwatcher/data\n"
        )
        # The process environment holds other values, which the file replaces.
        with mock.patch.dict(os.environ, {"KW_TAUTULLI_API_KEY": ""}):
            code, out, err = self.run_cli("--check-config", "--env-file", self.env_file)
        self.assertEqual(code, 0, err)
        self.assertIn("config ok: 5 sources enabled", out)
        for value in (key, quoted):
            self.assertNotIn(value, out + err)

    def test_a_missing_credential_names_the_variable_never_a_value(self):
        self.write_config('[sources.adblock]\nurl = "http://192.0.2.53"\n')
        password = secrets.token_urlsafe(18)
        self.write_env(f"KW_ADGUARD_PASSWORD={password}\nKW_ADGUARD_USERNAME=\n")
        code, out, err = self.run_cli("--check-config", "--env-file", self.env_file)
        self.assertEqual(code, 2)
        self.assertEqual(err, "config: .env: KW_ADGUARD_USERNAME missing (for adblock)\n")
        self.assertNotIn(password, out + err)

    def test_a_bad_env_file_names_the_line_never_its_content(self):
        password = secrets.token_urlsafe(18)
        self.write_env(f"# a comment\nKW_ADGUARD_PASSWORD {password}\n")
        code, out, err = self.run_cli("--check-config", "--env-file", self.env_file)
        self.assertEqual(code, 2)
        self.assertEqual(err, f"config: {self.env_file}: line 2: expected NAME=value\n")
        self.assertNotIn(password, out + err)

    def test_env_file_goes_only_with_check_config_or_probe(self):
        self.write_env("")
        with contextlib.redirect_stderr(io.StringIO()) as err, self.assertRaises(SystemExit) as cm:
            main(["--config", self.config, "--once", "--env-file", self.env_file])
        self.assertEqual(cm.exception.code, 2)
        self.assertIn("--env-file goes with --check-config or --probe", err.getvalue())

    def test_the_secrets_flag_is_gone(self):
        with contextlib.redirect_stderr(io.StringIO()), self.assertRaises(SystemExit) as cm:
            main(["--config", self.config, "--secrets", "secrets.json", "--check-config"])
        self.assertEqual(cm.exception.code, 2)

    def test_once_writes_a_valid_state_file_then_health_passes(self):
        code, _, _ = self.run_cli("--once")
        self.assertEqual(code, 0)
        with open(os.path.join(self.out, "state.json"), encoding="utf-8") as fh:
            state = json.load(fh)
        self.assertEqual(contract.validate(state), [])
        self.assertTrue(all(s["ok"] for s in state["sources"].values()))
        self.assertEqual(state["facts"]["updates"], {"running": False, "what": ""})
        self.assertTrue(os.path.exists(os.path.join(self.var, "memory.json")))
        self.assertEqual(self.run_cli("--health")[0], 0)

    def test_once_writes_the_realm_from_its_file_and_earns_nothing(self):
        admin = os.path.join(self.tmp.name, "server", "admin.json")
        code, _, _ = self.run_cli("--once", "--admin", admin)
        self.assertEqual(code, 0)
        with open(os.path.join(self.out, "state.json"), encoding="utf-8") as fh:
            realm = json.load(fh)["realm"]
        self.assertEqual((realm["on"], realm["purse"], realm["owned"]), (True, 0, []))
        # the shipped kw.medieval sells the first shop: the head of the list is the cheapest item
        self.assertEqual(realm["wish"], {"item": "kw.medieval/tankard", "price": 40})
        self.assertNotIn("realm.json", os.listdir(self.var))
        self.assertNotIn("realm.json", os.listdir(self.out))

    def test_once_with_the_realm_off(self):
        self.write_config("[realm]\nenabled = false\n")
        admin = os.path.join(self.tmp.name, "server", "admin.json")
        self.assertEqual(self.run_cli("--once", "--admin", admin)[0], 0)
        with open(os.path.join(self.out, "state.json"), encoding="utf-8") as fh:
            self.assertEqual(json.load(fh)["realm"], {"on": False})

    def age_state(self, seconds):
        old = time.time() - seconds
        os.utime(os.path.join(self.out, "state.json"), (old, old))

    def test_health_fails_when_the_file_is_old_or_missing(self):
        self.assertEqual(self.run_cli("--health")[0], 1)
        self.run_cli("--once")
        self.age_state(3 * 10 + 5)  # three of the default 10-second intervals and more
        code, _, err = self.run_cli("--health")
        self.assertEqual(code, 1)
        self.assertRegex(err, r"unhealthy: state.json is 3[56] s old")

    def test_health_passes_within_three_intervals(self):
        self.run_cli("--once")
        self.age_state(25)  # two polls missed, and a third under way
        self.assertEqual(self.run_cli("--health")[0], 0)

    def test_health_follows_the_configured_interval(self):
        self.write_config("")
        with open(self.config, encoding="utf-8") as fh:
            text = fh.read().replace("[collector]\n", "[collector]\ninterval_s = 30\n", 1)
        with open(self.config, "w", encoding="utf-8") as fh:
            fh.write(text)
        self.run_cli("--once")
        self.age_state(60)
        self.assertEqual(self.run_cli("--health")[0], 0)
        self.age_state(95)
        self.assertEqual(self.run_cli("--health")[0], 1)

    def test_health_does_not_need_the_credentials(self):
        self.run_cli("--once")
        self.write_config('[sources.adblock]\nurl = "http://192.0.2.53"\n')
        self.assertEqual(self.run_cli("--health")[0], 0)

    def test_unwritable_output_folder(self):
        os.rmdir(self.out)
        code, _, err = self.run_cli("--once")
        self.assertEqual(code, 2)
        self.assertIn("not a writable folder", err)


if __name__ == "__main__":
    unittest.main()
