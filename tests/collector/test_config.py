import copy
import itertools
import os
import re
import secrets
import tempfile
import tomllib
import unittest
from typing import ClassVar
from unittest import mock

from collector import schema
from collector.config import (
    CONDITION_IDS,
    LOOK_CHOICES,
    PAGE_SCENES,
    SOURCE_DEFAULTS,
    ConfigError,
    build,
    load,
    read_env_file,
)


class BuildTest(unittest.TestCase):
    def test_defaults(self):
        c = build({})
        self.assertEqual(c.interval_s, 10)
        self.assertEqual(c.conditions["priority"], CONDITION_IDS)
        self.assertEqual(c.conditions["clear_after_s"], 30)
        self.assertEqual(
            c.conditions["cpu_hot"], {"pct": 85.0, "memory_pct": 90.0, "window_s": 30, "band": 5.0}
        )
        self.assertNotIn("memory_tight", c.conditions)
        self.assertNotIn("memory_tight", c.conditions["priority"])
        self.assertEqual(c.warnings, [])
        self.assertEqual(c.conditions["disk_full"]["pct"], 90.0)
        self.assertEqual(c.conditions["backup_overdue"]["hours"], 30.0)
        self.assertEqual(c.conditions["pi_silent"]["for_s"], 180)
        self.assertEqual(c.conditions["wan_down"]["failed_checks"], 2)
        self.assertEqual(c.conditions["container_unhealthy"]["for_s"], 180)
        self.assertEqual(c.conditions["attack"], {"window_s": 600, "jails": ["sshd"], "bans": 5})
        self.assertEqual(c.conditions["night"], {"start": "23:00", "end": "07:00"})
        self.assertEqual(c.conditions["ssh_session"], {"min_sessions": 1, "show_for_s": 600})
        self.assertEqual(c.collector["timezone"], "UTC")
        self.assertEqual(c.sources, {})

    def test_each_source_has_its_own_pace(self):
        paces = {name: d["every_s"] for name, d in SOURCE_DEFAULTS.items()}
        self.assertEqual(
            paces,
            {
                "host": 10,
                "ssh": 10,
                "updates": 10,
                "containers": 10,
                "backup": 60,
                "wan": 30,
                "dns": 30,
                "pi": 30,
                "streams": 30,
                "adblock": 30,
                "security": 30,
                "sonarr": 30,
                "radarr": 30,
                "lidarr": 30,
                "weather": 900,
            },
        )
        c = build({"sources": {"wan": {"every_s": 5}}})
        self.assertEqual(c.sources["wan"]["every_s"], 5)
        with self.assertRaises(ConfigError) as cm:
            build({"sources": {"wan": {"every_s": 0}}})
        self.assertEqual(
            cm.exception.problems, ["sources.wan.every_s: must be above 0 and at most 604800"]
        )

    def test_an_absurd_number_is_refused_in_words_whichever_setting_holds_it(self):
        # Not one of them may stop the collector with anything but a ConfigError.
        for table in schema.SCHEMA["tables"]:
            for s in table["settings"]:
                if s["type"] not in ("integer", "number") or table.get("many"):
                    continue
                for value in (10**400, -(10**400), float("inf"), float("-inf"), float("nan")):
                    raw = {s["key"]: value}
                    for part in reversed(table["table"].split(".")):
                        raw = {part: raw}
                    where = f"{table['table']}.{s['key']}"
                    with self.subTest(setting=where, value=str(value)[:6]):
                        with self.assertRaises(ConfigError) as cm:
                            build(raw)
                        self.assertTrue(any(p.startswith(where) for p in cm.exception.problems))

    def test_interval_is_at_least_five_seconds(self):
        c = build({"collector": {"interval_s": 5, "http_timeout_s": 4.0}})
        self.assertEqual(c.interval_s, 5)
        with self.assertRaises(ConfigError) as cm:
            build({"collector": {"interval_s": 4, "http_timeout_s": 2.0}})
        self.assertEqual(cm.exception.problems, ["collector.interval_s: must be from 5 to 86400"])

    def test_windows_are_at_least_ten_seconds(self):
        c = build({"conditions": {"cpu_hot": {"window_s": 10}}})
        self.assertEqual(c.conditions["cpu_hot"]["window_s"], 10)
        with self.assertRaises(ConfigError) as cm:
            build({"conditions": {"cpu_hot": {"window_s": 9}}})
        self.assertEqual(
            cm.exception.problems, ["conditions.cpu_hot.window_s: must be from 10 to 604800"]
        )

    def test_under_strain_thresholds_and_band(self):
        c = build({"conditions": {"cpu_hot": {"pct": 70, "memory_pct": 95, "band": 0}}})
        self.assertEqual(
            c.conditions["cpu_hot"], {"pct": 70.0, "memory_pct": 95.0, "window_s": 30, "band": 0.0}
        )
        for given, problem in [
            ({"memory_pct": 0}, "conditions.cpu_hot.memory_pct: must be above 0 and at most 100"),
            (
                {"memory_pct": 100.5},
                "conditions.cpu_hot.memory_pct: must be above 0 and at most 100",
            ),
            ({"band": -1}, "conditions.cpu_hot.band: must be from 0 to 50"),
            ({"band": 51}, "conditions.cpu_hot.band: must be from 0 to 50"),
            ({"band": 20, "pct": 20}, "conditions.cpu_hot.band: must be below pct and memory_pct"),
            (
                {"band": 30, "memory_pct": 25},
                "conditions.cpu_hot.band: must be below pct and memory_pct",
            ),
        ]:
            with self.subTest(given=given), self.assertRaises(ConfigError) as cm:
                build({"conditions": {"cpu_hot": given}})
            self.assertEqual(cm.exception.problems, [problem])

    def test_the_host_has_a_name(self):
        self.assertEqual(build({"sources": {"host": {}}}).sources["host"]["name"], "Host")
        c = build({"sources": {"host": {"name": "Gatehouse server"}}})
        self.assertEqual(c.sources["host"]["name"], "Gatehouse server")
        for bad in ["", " NAS", "NAS ", "x" * 21, "Café", 3]:
            with self.subTest(name=bad), self.assertRaises(ConfigError) as cm:
                build({"sources": {"host": {"name": bad}}})
            self.assertEqual(
                cm.exception.problems,
                [
                    "sources.host.name: expected str"
                    if not isinstance(bad, str)
                    else "sources.host.name: 1 to 20 printable ASCII characters, no space at "
                    "either end"
                ],
            )

    def test_clear_after_s_may_be_zero_but_not_negative(self):
        self.assertEqual(build({"conditions": {"clear_after_s": 0}}).conditions["clear_after_s"], 0)
        with self.assertRaises(ConfigError) as cm:
            build({"conditions": {"clear_after_s": -1}})
        self.assertEqual(
            cm.exception.problems, ["conditions.clear_after_s: must be from 0 to 604800"]
        )

    def test_removed_settings_name_their_replacements(self):
        with self.assertRaises(ConfigError) as cm:
            build(
                {
                    "conditions": {
                        "clear_after_polls": 1,
                        "cpu_hot": {"for_s": 300},
                        "memory_tight": {"for_s": 300},
                    }
                }
            )
        self.assertEqual(
            cm.exception.problems,
            [
                # memory_tight is read in today's terms first (translate), so its comes first
                "conditions.memory_tight.for_s: removed; use window_s, the seconds available "
                "memory is averaged over",
                "conditions.clear_after_polls: removed; use clear_after_s, in seconds",
                "conditions.cpu_hot.for_s: removed; use window_s, the seconds the CPU is "
                "averaged over",
            ],
        )

    def test_a_present_table_enables_a_source(self):
        c = build({"sources": {"wan": {}, "ssh": {"enabled": False}}})
        self.assertEqual(list(c.sources), ["wan"])

    def test_unknown_setting_is_an_error(self):
        with self.assertRaises(ConfigError) as cm:
            build({"collector": {"intervall_s": 10}})
        self.assertIn(
            'collector.intervall_s: unknown setting, did you mean "interval_s"?',
            cm.exception.problems,
        )

    def test_wrong_type_is_an_error(self):
        with self.assertRaises(ConfigError) as cm:
            build({"conditions": {"cpu_hot": {"pct": "high"}}})
        self.assertIn("conditions.cpu_hot.pct: expected float", cm.exception.problems)

    def test_an_int_is_accepted_for_a_float(self):
        c = build({"conditions": {"cpu_hot": {"pct": 90}}})
        self.assertEqual(c.conditions["cpu_hot"]["pct"], 90.0)

    def test_required_url(self):
        with self.assertRaises(ConfigError) as cm:
            build({"sources": {"containers": {}}})
        self.assertIn(
            "sources.containers.url: required when the source is enabled", cm.exception.problems
        )

    def test_a_url_with_a_space_or_a_login_is_refused(self):
        # http.client would refuse the space later with the whole query, a key perhaps among it,
        # in its error; the check refuses it first, in words that quote nothing.
        for url, words in (
            ("http://192.0.2.20:8181/x y", "not a valid web address"),
            ("http://user:pw@192.0.2.20:8181", "must not carry a user name or password"),
            ("ftp://192.0.2.20", "must start with http:// or https://"),
        ):
            self.assertIn(
                f"sources.containers.url: {words}",
                problems({"sources": {"containers": {"url": url}}}),
            )
        self.assertIn(
            "sources.wan.urls[1]: not a valid web address",
            problems({"sources": {"wan": {"urls": ["https://example.com/", "https://a b/"]}}}),
        )

    def test_priority_rejects_unknown_and_duplicate(self):
        with self.assertRaises(ConfigError) as cm:
            build({"conditions": {"priority": ["attack", "attack", "fire"]}})
        self.assertEqual(len(cm.exception.problems), 2)

    def test_priority_may_leave_a_condition_out(self):
        c = build({"conditions": {"priority": ["night", "attack"]}})
        self.assertEqual(c.conditions["priority"], ["night", "attack"])

    def test_bad_timezone_and_hours(self):
        with self.assertRaises(ConfigError) as cm:
            build(
                {
                    "collector": {"timezone": "Mars/Olympus"},
                    "conditions": {"night": {"start": "25:00"}},
                }
            )
        self.assertEqual(len(cm.exception.problems), 2)

    def test_ssh_show_for_s_may_be_zero_but_not_negative(self):
        c = build({"conditions": {"ssh_session": {"show_for_s": 0}}})
        self.assertEqual(c.conditions["ssh_session"]["show_for_s"], 0)
        with self.assertRaises(ConfigError) as cm:
            build({"conditions": {"ssh_session": {"show_for_s": -1}}})
        self.assertEqual(
            cm.exception.problems, ["conditions.ssh_session.show_for_s: must be from 0 to 604800"]
        )

    def test_session_and_stream_minimums_are_at_least_one(self):
        with self.assertRaises(ConfigError) as cm:
            build(
                {
                    "conditions": {
                        "ssh_session": {"min_sessions": 0},
                        "streaming": {"min_streams": 0},
                    }
                }
            )
        self.assertEqual(
            cm.exception.problems,
            [
                "conditions.ssh_session.min_sessions: must be from 1 to 1000000",
                "conditions.streaming.min_streams: must be from 1 to 1000000",
            ],
        )

    def test_streams_show_is_names_titles_or_count(self):
        env = {"KW_TAUTULLI_API_KEY": "tk-example"}
        url = "http://192.0.2.20:8181"
        c = build({"sources": {"streams": {"url": url}}}, env)
        self.assertEqual(c.sources["streams"]["show"], "names")
        for show in ("names", "titles", "count"):
            c = build({"sources": {"streams": {"url": url, "show": show}}}, env)
            self.assertEqual(c.sources["streams"]["show"], show)
        with self.assertRaises(ConfigError) as cm:
            build({"sources": {"streams": {"url": url, "show": "everything"}}}, env)
        self.assertEqual(
            cm.exception.problems,
            ['sources.streams.show: unknown value "everything"; use names, titles or count'],
        )
        with self.assertRaises(ConfigError) as cm:
            build({"sources": {"streams": {"url": url, "show": 3}}}, env)
        self.assertEqual(cm.exception.problems, ["sources.streams.show: expected str"])

    def test_auth_backoff_cannot_be_shorter_than_twenty_minutes(self):
        with self.assertRaises(ConfigError):
            build({"collector": {"auth_backoff_s": 60}})

    def test_credentials_are_required_for_sources_that_log_in(self):
        raw = {"sources": {"adblock": {"url": "http://192.0.2.1"}}}
        password = secrets.token_urlsafe(16)
        with self.assertRaises(ConfigError) as cm:
            build(raw, {"KW_ADGUARD_USERNAME": "kw"})
        self.assertEqual(cm.exception.problems, [".env: KW_ADGUARD_PASSWORD missing (for adblock)"])
        with self.assertRaises(ConfigError) as cm:
            build(raw, {"KW_ADGUARD_USERNAME": "kw", "KW_ADGUARD_PASSWORD": ""})
        self.assertEqual(cm.exception.problems, [".env: KW_ADGUARD_PASSWORD missing (for adblock)"])
        env = {"KW_ADGUARD_USERNAME": "kw", "KW_ADGUARD_PASSWORD": password}
        c = build(raw, env)
        self.assertEqual(c.secret("adblock"), {"username": "kw", "password": password})
        self.assertEqual(c.secret_values(), ["kw", password])

    def test_each_source_names_its_variables_by_its_secret(self):
        raw = {"sources": {"sonarr": {"url": "http://192.0.2.30:8989", "secret": "sonarr_4k"}}}
        key = secrets.token_hex(16)
        with self.assertRaises(ConfigError) as cm:
            build(raw, {"KW_SONARR_API_KEY": key})
        self.assertEqual(cm.exception.problems, [".env: KW_SONARR_4K_API_KEY missing (for sonarr)"])
        self.assertNotIn(key, str(cm.exception))
        c = build(raw, {"KW_SONARR_4K_API_KEY": key})
        self.assertEqual(c.secret("sonarr"), {"api_key": key})
        with self.assertRaises(ConfigError) as cm:
            build({"sources": {"sonarr": {"url": "http://192.0.2.30:8989", "secret": "sonarr-4k"}}})
        self.assertEqual(
            cm.exception.problems, ["sources.sonarr.secret: use letters, digits and underscores"]
        )

    def test_unused_credentials_may_be_unset_and_are_still_scrubbed(self):
        key = secrets.token_hex(16)
        c = build({"sources": {"wan": {}}}, {"KW_RADARR_API_KEY": key, "OTHER": "x"})
        self.assertEqual(c.secrets, {})
        self.assertEqual(c.secret_values(), [key])

    def test_adblock_fly_every_s(self):
        def adblock(**settings):
            return build({"sources": {"adblock": {"url": "http://192.0.2.1", **settings}}})

        self.assertEqual(adblock().sources["adblock"]["fly_every_s"], 300)
        self.assertEqual(adblock(fly_every_s=0).sources["adblock"]["fly_every_s"], 0)
        self.assertEqual(adblock(fly_every_s=90.5).sources["adblock"]["fly_every_s"], 90.5)
        with self.assertRaises(ConfigError) as cm:
            adblock(fly_every_s=-1)
        self.assertEqual(
            cm.exception.problems, ["sources.adblock.fly_every_s: must be from 0 to 604800"]
        )
        with self.assertRaises(ConfigError) as cm:
            adblock(fly_every_s="often")
        self.assertEqual(cm.exception.problems, ["sources.adblock.fly_every_s: expected float"])

    def test_credentials_are_not_checked_when_no_environment_is_given(self):
        build({"sources": {"adblock": {"url": "http://192.0.2.1"}}}, None)

    def test_updates_needs_holders_with_valid_patterns(self):
        with self.assertRaises(ConfigError):
            build({"sources": {"updates": {}}})
        with self.assertRaises(ConfigError):
            build({"sources": {"updates": {"holders": [{"name": "x", "pattern": "("}]}}})

    def test_disks_need_mount_and_path(self):
        with self.assertRaises(ConfigError):
            build({"sources": {"host": {"disks": [{"mount": "/data"}]}}})

    def test_a_disk_is_held_to_a_label_and_a_path_of_its_own(self):
        def disk(**d):
            return problems({"sources": {"host": {"disks": [{"mount": "/data", **d}]}}})

        label = "1 to 20 printable ASCII characters, no space at either end"
        for mount in (7, "", " /data", "/data ", "x" * 21, "caf\u00e9", "a\nb"):
            self.assertEqual(
                disk(path="/host/disks/data", mount=mount),
                [f"sources.host.disks[0].mount: {label}"],
                repr(mount),
            )
        for path in (7, "", "/data\0"):
            self.assertEqual(
                disk(path=path), ["sources.host.disks[0].path: must be a path, as text"]
            )
        self.assertEqual(disk(path="/host/disks/data"), [])
        self.assertEqual(disk(path="/host/disks/data", mount="x" * 20), [])

    def test_the_wan_takes_at_most_eight_addresses(self):
        def wan(n):
            urls = [f"https://192.0.2.{i + 1}/" for i in range(n)]
            return problems({"sources": {"wan": {"urls": urls}}})

        self.assertEqual(wan(8), [])
        self.assertEqual(wan(9), ["sources.wan.urls: at most 8 addresses"])

    def test_the_latitude_is_held_for_the_seasons_with_the_weather_on_or_off(self):
        for weather, want in (
            (None, None),
            ({"enabled": False}, None),
            ({"latitude": 0, "longitude": 0}, 0),
            ({"latitude": -0.01, "longitude": 0}, -0.01),
            ({"enabled": False, "latitude": -33.46}, -33.46),
            # a table that is off is not refused for its range, and this is no latitude
            ({"enabled": False, "latitude": -90.01}, None),
            ({"enabled": False, "latitude": float("nan")}, None),
        ):
            with self.subTest(weather=weather):
                config = build({"sources": {"weather": weather}} if weather is not None else {})
                self.assertEqual(config.latitude, want)
        # a latitude that is no number is refused with the table on or off, as before
        with self.assertRaises(ConfigError) as cm:
            build({"sources": {"weather": {"enabled": False, "latitude": "south"}}})
        self.assertEqual(cm.exception.problems, ["sources.weather.latitude: expected a number"])


def vault(**over):
    return {"name": "NAS", "kind": "machine", "host": "192.0.2.40", "port": 445, **over}


def problems(raw: dict) -> list[str]:
    try:
        build(raw)
    except ConfigError as exc:
        return exc.problems
    return []


PI = {"pi": {"host": "192.0.2.4"}}


class RetiredMemoryTightTest(unittest.TestCase):
    """An old config.toml, or an old admin.json, read in Under strain's terms with a warning."""

    def test_the_old_table_is_read_as_memory_pct_and_the_longer_window(self):
        c = build({"conditions": {"memory_tight": {"available_pct": 15, "window_s": 60}}})
        self.assertEqual(
            c.conditions["cpu_hot"], {"pct": 85.0, "memory_pct": 85.0, "window_s": 60, "band": 5.0}
        )
        self.assertEqual(
            c.warnings,
            [
                "conditions.memory_tight.available_pct = 15: read as conditions.cpu_hot."
                "memory_pct = 85, since Under strain (cpu_hot) now covers memory; set that instead",
                "conditions.memory_tight.window_s = 60: read as conditions.cpu_hot.window_s = 60, "
                "the longer of the two, since Under strain (cpu_hot) now covers memory; set that "
                "instead",
            ],
        )

    def test_the_old_defaults_raise_exactly_when_the_new_ones_do(self):
        old = build({"conditions": {"memory_tight": {"available_pct": 10.0, "window_s": 30}}})
        self.assertEqual(old.conditions["cpu_hot"], build({}).conditions["cpu_hot"])
        self.assertEqual(len(old.warnings), 2)

    def test_what_cpu_hot_sets_wins(self):
        c = build(
            {
                "conditions": {
                    "cpu_hot": {"memory_pct": 95, "window_s": 90},
                    "memory_tight": {"available_pct": 15, "window_s": 60},
                }
            }
        )
        self.assertEqual(c.conditions["cpu_hot"]["memory_pct"], 95.0)
        self.assertEqual(c.conditions["cpu_hot"]["window_s"], 90)
        self.assertEqual(
            c.warnings,
            [
                "conditions.memory_tight.available_pct: left unused, since "
                "conditions.cpu_hot.memory_pct is set; take it out",
                "conditions.memory_tight.window_s: left unused, since conditions.cpu_hot.window_s "
                "covers memory too; take it out",
            ],
        )

    def test_an_empty_old_table(self):
        c = build({"conditions": {"memory_tight": {}}})
        self.assertEqual(c.conditions["cpu_hot"], build({}).conditions["cpu_hot"])
        self.assertEqual(
            c.warnings,
            [
                "conditions.memory_tight: an empty table, read as nothing, since Under strain "
                "(cpu_hot) now covers memory; take it out"
            ],
        )

    def test_old_values_that_were_wrong_are_named_by_their_old_keys(self):
        for given, problem in [
            ({"available_pct": "low"}, "conditions.memory_tight.available_pct: expected float"),
            (
                {"available_pct": 100},
                "conditions.memory_tight.available_pct: must be above 0 and below 100",
            ),
            ({"window_s": 30.5}, "conditions.memory_tight.window_s: expected int"),
            ({"spare": 1}, "conditions.memory_tight.spare: unknown setting"),
        ]:
            with self.subTest(given=given), self.assertRaises(ConfigError) as cm:
                build({"conditions": {"memory_tight": given}})
            self.assertEqual(cm.exception.problems, [problem])
        with self.assertRaises(ConfigError) as cm:
            build({"conditions": {"memory_tight": 10}})
        self.assertEqual(cm.exception.problems, ["conditions.memory_tight: expected a table"])
        # A window too short is refused as cpu_hot's, which it becomes only when it is longer.
        self.assertEqual(
            build({"conditions": {"memory_tight": {"window_s": 5}}}).conditions["cpu_hot"][
                "window_s"
            ],
            30,
        )

    def test_the_priority_list(self):
        old = [c if c != "cpu_hot" else "memory_tight" for c in CONDITION_IDS]
        c = build({"conditions": {"priority": old}})
        self.assertEqual(c.conditions["priority"], CONDITION_IDS)
        self.assertEqual(
            c.warnings,
            [
                'conditions.priority: "memory_tight" read as "cpu_hot", since Under strain '
                "(cpu_hot) now covers memory; write that instead"
            ],
        )
        both = [*CONDITION_IDS[:8], "memory_tight", *CONDITION_IDS[8:]]
        c = build({"conditions": {"priority": both}})
        self.assertEqual(c.conditions["priority"], CONDITION_IDS)
        self.assertEqual(
            c.warnings,
            [
                'conditions.priority: "memory_tight" dropped, since Under strain (cpu_hot) now '
                "covers memory; take it out"
            ],
        )

    def test_a_check_that_borrowed_memory_tight_borrows_cpu_hot(self):
        entry = {
            "name": "nas-mem",
            "url": "http://192.0.2.40:8080/api/status",
            "path": "$.memory.used_pct",
            "test": "above",
            "value": 90,
            "headline": "NAS MEMORY",
            "as": "memory_tight",
        }
        c = build({"sources": {"json": [entry]}})
        self.assertEqual(c.sources["json:nas-mem"]["as"], "cpu_hot")
        self.assertEqual(
            c.warnings,
            [
                'sources.json[0].as: "memory_tight" read as "cpu_hot", since Under strain '
                "(cpu_hot) now covers memory; write that instead"
            ],
        )

    def test_the_parsed_file_is_not_changed(self):
        raw = {"conditions": {"memory_tight": {"available_pct": 15}, "priority": ["memory_tight"]}}
        kept = copy.deepcopy(raw)
        build(raw)
        self.assertEqual(raw, kept)

    def test_old_settings_from_the_admin_page(self):
        from collector import overlay

        given, problems = overlay.clean(
            {
                "conditions.memory_tight.available_pct": 20.0,
                "conditions.memory_tight.window_s": 45,
                "conditions.priority": ["attack", "memory_tight"],
            }
        )
        self.assertEqual(problems, [])
        c = build(overlay.lay({}, given))
        self.assertEqual(c.conditions["cpu_hot"]["memory_pct"], 80.0)
        self.assertEqual(c.conditions["cpu_hot"]["window_s"], 45)
        self.assertEqual(c.conditions["priority"], ["attack", "cpu_hot"])
        self.assertEqual(len(c.warnings), 3)
        # The server writes them in today's terms the next time it writes admin.json.
        self.assertEqual(
            overlay.upgrade(given),
            {
                "conditions.priority": ["attack", "cpu_hot"],
                "conditions.cpu_hot.memory_pct": 80.0,
                "conditions.cpu_hot.window_s": 45,
            },
        )
        self.assertEqual(
            overlay.upgrade(
                {
                    "conditions.memory_tight.available_pct": 20.0,
                    "conditions.cpu_hot.memory_pct": 95.0,
                }
            ),
            {"conditions.cpu_hot.memory_pct": 95.0},
        )
        self.assertEqual(
            overlay.upgrade({"collector.interval_s": 15}), {"collector.interval_s": 15}
        )


class DeviceConfigTest(unittest.TestCase):
    """The [[device]] tables: defaults, the Pi of [sources.pi], and every message."""

    def assertProblems(self, raw, *expected):
        self.assertEqual(problems(raw), list(expected))

    def assertDevice(self, table, *expected):
        self.assertProblems({"device": [table]}, *expected)

    def test_defaults(self):
        c = build({"device": [vault()]})
        self.assertEqual(
            c.devices,
            [
                {
                    "name": "NAS",
                    "kind": "machine",
                    "host": "192.0.2.40",
                    "ports": [445],
                    "url": "",
                    "refused_counts": False,
                    "verify_tls": False,
                    "every_s": 30,
                    "down_after_s": 180,
                    "alert": True,
                    "enabled": True,
                    "source": "device:NAS",
                    "legacy": False,
                }
            ],
        )
        self.assertEqual(build({}).devices, [])

    def test_device_down_follows_pi_silent_in_the_default_priority(self):
        self.assertEqual(CONDITION_IDS[CONDITION_IDS.index("pi_silent") + 1], "device_down")
        self.assertEqual(build({}).conditions["device_down"], {})
        build({"conditions": {"device_down": {}}})
        self.assertProblems(
            {"conditions": {"device_down": {"for_s": 60}}},
            "conditions.device_down.for_s: unknown setting",
        )

    def test_the_pi_of_sources_pi_is_the_first_device(self):
        c = build(
            {
                "conditions": {"pi_silent": {"for_s": 120}},
                "sources": {"pi": {"host": "192.0.2.4", "ports": [22, 80], "every_s": 20}},
                "device": [vault(), vault(name="Gate cam", host="198.51.100.31", enabled=False)],
            }
        )
        self.assertEqual([t["name"] for t in c.devices], ["Pi", "NAS"])
        self.assertEqual(
            c.devices[0],
            {
                "name": "Pi",
                "kind": "pi",
                "host": "192.0.2.4",
                "ports": [22, 80],
                "url": "",
                "refused_counts": True,
                "verify_tls": False,
                "every_s": 20,
                "down_after_s": 120,
                "alert": True,
                "enabled": True,
                "source": "pi",
                "legacy": True,
            },
        )
        # Left out of the priority list, the Pi does not alert, and device_down is not needed.
        c = build({"conditions": {"priority": ["attack"]}, "sources": PI})
        self.assertFalse(c.devices[0]["alert"])
        # The legacy limits are not tightened.
        legacy = {"host": "192.0.2.4", "ports": [21, 22, 23, 80, 443], "every_s": 5}
        self.assertEqual(build({"sources": {"pi": legacy}}).devices[0]["ports"], legacy["ports"])
        self.assertEqual(build({"sources": {"pi": {**legacy, "enabled": False}}}).devices, [])

    def test_a_check_by_url_or_by_ports(self):
        cam = {"name": "Gate cam", "kind": "camera", "url": "https://198.51.100.31/"}
        nas = {k: v for k, v in vault(ports=[22, 22, 445]).items() if k != "port"}
        c = build({"device": [cam, nas]})
        self.assertEqual(
            (c.devices[0]["url"], c.devices[0]["host"], c.devices[0]["ports"]),
            ("https://198.51.100.31/", "", []),
        )
        self.assertEqual(c.devices[1]["ports"], [22, 445])

    def test_names(self):
        for name in ("V", "Gate cam", "Abcdefghijklmnopqrst", "a.b-c_d (2)", "~!"):
            self.assertProblems({"device": [vault(name=name)]})
        bad = "device[0].name: 1 to 20 printable ASCII characters, no space at either end"
        for name in ("", " NAS", "NAS ", "Abcdefghijklmnopqrstu", "NÄS", "Tab\tbed", 7):
            self.assertDevice(vault(name=name), bad)
        self.assertDevice(
            {k: v for k, v in vault().items() if k != "name"}, "device[0].name: required"
        )

    def test_a_name_twice_ignoring_case(self):
        self.assertProblems(
            {
                "device": [
                    vault(),
                    vault(name="Gate cam", host="198.51.100.31"),
                    vault(name="nas", host="192.0.2.41"),
                ]
            },
            'device[2].name: "nas" is already the name of device[0]',
        )

    def test_the_pis_name_and_host_are_taken(self):
        self.assertProblems(
            {"sources": PI, "device": [vault(name="pi"), vault(name="Nas", host="192.0.2.4")]},
            'device[0].name: "pi" is taken by [sources.pi]',
            "device[1].host: 192.0.2.4 is already watched by [sources.pi]; remove one",
        )
        self.assertProblems(
            {
                "sources": PI,
                "device": [{"name": "Pi web", "kind": "pi", "url": "http://192.0.2.4/"}],
            },
            "device[0].url: 192.0.2.4 is already watched by [sources.pi]; remove one",
        )
        # Without [sources.pi], a device may be the Pi.
        c = build({"device": [{"name": "Pi", "kind": "pi", "host": "192.0.2.4", "ports": [22]}]})
        self.assertEqual(c.devices[0]["source"], "device:Pi")

    def test_kinds(self):
        for kind in ("pi", "camera", "machine", "vm"):
            self.assertDevice(vault(kind=kind))
        self.assertDevice(
            vault(kind="camrea"),
            'device[0].kind: unknown kind "camrea"; use pi, camera, machine or vm',
        )
        self.assertDevice(
            vault(kind="Camera"),
            'device[0].kind: unknown kind "Camera"; use pi, camera, machine or vm',
        )
        self.assertDevice(
            vault(kind="base/owl"), "device[0].kind: kinds from packs are not supported yet"
        )
        self.assertDevice(
            {k: v for k, v in vault().items() if k != "kind"}, "device[0].kind: required"
        )

    def test_one_check_and_not_two(self):
        neither = "device[0]: give host with port or ports, or url, and not both"
        self.assertDevice({"name": "NAS", "kind": "machine"}, neither)
        self.assertDevice(vault(url="http://192.0.2.40/"), neither)
        self.assertDevice({"name": "NAS", "kind": "machine", "host": "192.0.2.40"}, neither)
        self.assertDevice(
            {"name": "NAS", "kind": "machine", "port": 445},
            "device[0].host: required with port or ports",
        )
        self.assertDevice(vault(ports=[445]), "device[0]: give port or ports, not both")

    def test_ports(self):
        for port in (0, 65536, "22", True, 22.0):
            self.assertDevice(
                vault(port=port), "device[0].port: must be a port number from 1 to 65535"
            )
        for ports in ([], [1, 2, 3, 4], [0], [22, "80"], 22):
            table = {k: v for k, v in vault(ports=ports).items() if k != "port"}
            self.assertDevice(table, "device[0].ports: 1 to 3 port numbers from 1 to 65535")
        self.assertDevice(vault(host="", port=22), "device[0].host: must be an address or a name")

    def test_urls(self):
        def cam(url, **over):
            return {"name": "Gate cam", "kind": "camera", "url": url, **over}

        for url in (
            "http://198.51.100.31",
            "https://cam.example.com:8443/login?x=1",
            "http://[2001:db8::31]:8080/",
        ):
            self.assertDevice(cam(url))
        for url in ("ftp://198.51.100.31/", "198.51.100.31", "HTTPS://198.51.100.31/", 80):
            self.assertDevice(cam(url), "device[0].url: must start with http:// or https://")
        for url in (
            "https://",
            "http://cam era/",
            "http://198.51.100.31:99999/",
            "http://kamera.example/ä",
        ):
            self.assertDevice(cam(url), "device[0].url: not a valid web address")
        for url in ("https://admin:pw@198.51.100.31/", "https://admin@198.51.100.31/"):
            self.assertDevice(cam(url), "device[0].url: must not carry a user name or password")

    def test_options_out_of_place(self):
        cam = {"name": "Gate cam", "kind": "camera", "url": "https://198.51.100.31/"}
        self.assertDevice(cam | {"verify_tls": True})
        self.assertDevice(vault(refused_counts=True))
        self.assertDevice(
            cam | {"refused_counts": False}, "device[0].refused_counts: only applies with host"
        )
        self.assertDevice(
            vault(verify_tls=True), "device[0].verify_tls: only applies with an https url"
        )
        self.assertDevice(
            cam | {"url": "http://198.51.100.31/", "verify_tls": False},
            "device[0].verify_tls: only applies with an https url",
        )
        self.assertDevice(vault(alert="yes"), "device[0].alert: expected bool")

    def test_pace_and_silence(self):
        self.assertDevice(vault(every_s=10, down_after_s=10))
        self.assertDevice(vault(every_s=3600, down_after_s=86400))
        for every in (9, 3601, "30", 30.5):
            self.assertIn(
                "device[0].every_s: must be from 10 to 3600",
                problems({"device": [vault(every_s=every)]}),
            )
        self.assertDevice(
            vault(every_s=60, down_after_s=30),
            "device[0].down_after_s: must be at least every_s (60) and at most 86400",
        )
        self.assertDevice(
            vault(down_after_s=86401),
            "device[0].down_after_s: must be at least every_s (30) and at most 86400",
        )

    def test_at_most_thirty_two_devices(self):
        def many(n, **over):
            return [vault(name=f"Box {i}", host=f"192.0.2.{100 + i}", **over) for i in range(n)]

        self.assertEqual(len(build({"device": many(32)}).devices), 32)
        self.assertEqual(len(build({"device": many(31), "sources": PI}).devices), 32)
        # A device that is not enabled does not count.
        spare = vault(name="Spare", host="192.0.2.99", enabled=False)
        self.assertEqual(len(build({"device": [*many(32), spare]}).devices), 32)
        self.assertProblems({"device": many(33)}, "device: at most 32 devices")
        self.assertProblems({"device": many(32), "sources": PI}, "device: at most 32 devices")

    def test_a_typo_and_tables_that_are_not_tables(self):
        self.assertDevice(vault(prot=445), 'device[0].prot: unknown setting, did you mean "port"?')
        self.assertProblems({"device": ["NAS"]}, "device[0]: expected a table")
        self.assertProblems({"device": "NAS"}, "device: expected [[device]] tables")
        self.assertProblems({"device": vault()}, "device: expected [[device]] tables")

    def test_every_problem_is_listed(self):
        self.assertDevice(
            {"name": " x", "kind": "owl", "port": 0, "every_s": 5},
            "device[0].name: 1 to 20 printable ASCII characters, no space at either end",
            'device[0].kind: unknown kind "owl"; use pi, camera, machine or vm',
            "device[0].every_s: must be from 10 to 3600",
            "device[0].port: must be a port number from 1 to 65535",
            "device[0].host: required with port or ports",
        )

    def test_a_priority_list_without_device_down(self):
        cam = {"name": "Gate cam", "kind": "camera", "url": "https://198.51.100.31/"}
        laptop = vault(name="Study laptop", host="203.0.113.45", alert=False)
        listed = [c for c in CONDITION_IDS if c != "device_down"]
        self.assertProblems(
            {"conditions": {"priority": listed}, "device": [vault(), cam, laptop]},
            'conditions.priority: leaves out "device_down", so NAS and Gate cam would never '
            'alert; add it after "pi_silent", or set alert = false on them',
        )
        self.assertProblems(
            {"conditions": {"priority": ["night", "attack"]}, "device": [vault()]},
            'conditions.priority: leaves out "device_down", so NAS would never alert; add it '
            'after "attack", or set alert = false on it',
        )
        self.assertProblems(
            {
                "conditions": {"priority": ["night"]},
                "device": [vault(), cam, vault(name="Buildbox", host="192.0.2.50")],
            },
            'conditions.priority: leaves out "device_down", so NAS, Gate cam and Buildbox would '
            'never alert; add it before "night", or set alert = false on them',
        )
        self.assertProblems(
            {"conditions": {"priority": []}, "device": [vault()]},
            'conditions.priority: leaves out "device_down", so NAS would never alert; add it to '
            "the list, or set alert = false on it",
        )
        # Nothing alerts: nothing is refused. Neither is a Pi from [sources.pi] alone.
        self.assertProblems({"conditions": {"priority": listed}, "device": [laptop]})
        self.assertProblems({"conditions": {"priority": listed}, "device": [vault(enabled=False)]})
        self.assertProblems({"conditions": {"priority": listed}, "sources": PI})


FULL_LOOK = {
    "build": "b",
    "weapon": "sword_and_shield",
    "skin": "tan",
    "hair": "auburn",
    "hair_style": "curls",
    "tabard": "teal",
    "plume": "gold",
    "shield": "kite",
    "helmet": "bascinet",
    "plume_style": "horsehair",
    "body": "gambeson",
    "shoulders": "leather",
    "arms": "padded",
    "hands": "mail",
    "legs": "hose",
    "feet": "shoes",
    "back": "cloak",
    "monarch": "c",
    "monarch_skin": "deep",
    "monarch_hair": "silver",
    "monarch_robe": "wine",
}
EMPTY = {"look": {}, "display": {}, "quiet": {}, "scenes": {}, "economy": {}}
QUIET_ALLOWED = 'use battlement, camp, house, yard or smithy, or a long name, "<pack>/<id>"'
SCENES_ALLOWED = (
    "use battlement, camp, house, yard, cellar, smithy, court or tavern, "
    'or a long name, "<pack>/<id>"'
)


class DefaultsConfigTest(unittest.TestCase):
    """The [look], [display], [quiet], [scenes] and [economy] tables: the settings screen's
    household defaults."""

    def assertProblems(self, raw, *expected):
        self.assertEqual(problems(raw), list(expected))

    def test_absent_tables_set_nothing(self):
        self.assertEqual(build({}).defaults, EMPTY)
        self.assertEqual(build(copy.deepcopy(EMPTY)).defaults, EMPTY)

    def test_only_the_keys_set_are_kept(self):
        c = build({"look": {"skin": "deep"}, "quiet": {"minutes": 3}})
        self.assertEqual(
            c.defaults,
            {**EMPTY, "look": {"skin": "deep"}, "quiet": {"minutes": 3}},
        )
        c = build({"scenes": {"cpu_hot": "camp"}})
        self.assertEqual(c.defaults, {**EMPTY, "scenes": {"cpu_hot": "camp"}})

    def test_a_full_look(self):
        self.assertEqual(build({"look": FULL_LOOK}).defaults["look"], FULL_LOOK)
        # the fifth weapon, the crossbow, which is shot and carries no shield
        self.assertEqual(LOOK_CHOICES["weapon"][-1], "crossbow")
        self.assertEqual(
            build({"look": {"weapon": "crossbow"}}).defaults["look"], {"weapon": "crossbow"}
        )
        for key, allowed in LOOK_CHOICES.items():
            for value in allowed:
                self.assertEqual(build({"look": {key: value}}).defaults["look"], {key: value})

    def test_a_full_display(self):
        for display in (
            {"headline": "small", "clock": 12, "helmet_indoors": True},
            {"headline": "medium", "clock": 24, "helmet_indoors": False},
            {"headline": "large"},
            {"temperature": "celsius"},
            {"temperature": "fahrenheit", "lightning": False, "seasons": False},
        ):
            self.assertEqual(build({"display": display}).defaults["display"], display)

    def test_a_full_quiet(self):
        quiet = {"scenes": ["battlement", "camp", "house", "yard"], "minutes": 10}
        self.assertEqual(build({"quiet": quiet}).defaults["quiet"], quiet)
        # One scene is enough, the order is kept, and the bounds are allowed.
        for quiet in (
            {"scenes": ["yard"], "minutes": 1},
            {"scenes": ["house", "battlement"], "minutes": 240},
        ):
            self.assertEqual(build({"quiet": quiet}).defaults["quiet"], quiet)

    def test_each_bad_look_value(self):
        long = 'or a long name, "<pack>/<id>"'
        self.assertProblems(
            {"look": {"build": "d", "weapon": "axe", "skin": "pale", "hair": "green"}},
            f'look.build: unknown value "d"; use a, b or c, {long}',
            'look.weapon: unknown value "axe"; use greatsword, sword_and_shield, longsword, '
            "mace_and_shield or crossbow",
            f'look.skin: unknown value "pale"; use fair, warm, golden, tan, brown or deep, {long}',
            'look.hair: unknown value "green"; use black, dark, brown, auburn, blonde or silver, '
            + long,
        )
        self.assertProblems(
            {"look": {"hair_style": "bald", "tabard": "red", "plume": "blue"}},
            'look.hair_style: unknown value "bald"; use short, tied, curls, long, close or buzz',
            'look.tabard: unknown value "red"; use blue, forest, violet, wine, teal or sable, '
            + long,
            'look.plume: unknown value "blue"; use red, white, gold, royal, green or violet, '
            + long,
        )
        self.assertProblems(
            {
                "look": {
                    "shield": "buckler",
                    "helmet": "great",
                    "plume_style": "twin",
                    "back": "wings",
                }
            },
            'look.shield: unknown value "buckler"; use heater, round or kite',
            'look.helmet: unknown value "great"; use open, kettle, coif or bascinet',
            'look.plume_style: unknown value "twin"; use crest, feather or horsehair',
            'look.back: unknown value "wings"; use none, cloak or cape',
        )
        self.assertProblems(
            {
                "look": {
                    "body": "surcoat",
                    "shoulders": "mail",
                    "arms": "leather",
                    "hands": "plates",
                }
            },
            'look.body: unknown value "surcoat"; use tabard, cuirass or gambeson',
            'look.shoulders: unknown value "mail"; use plate, lames or leather',
            'look.arms: unknown value "leather"; use plate, mail or padded',
            'look.hands: unknown value "plates"; use plate, leather or mail',
        )
        self.assertProblems(
            {"look": {"legs": "greaves", "feet": "boots"}},
            'look.legs: unknown value "greaves"; use plate, mail or hose',
            'look.feet: unknown value "boots"; use leather, sabatons or shoes',
        )
        self.assertProblems(
            {"look": {"monarch": "A", "monarch_skin": "Warm"}},
            'look.monarch: unknown value "A"; use a, b or c, or a long name, "<pack>/<id>"',
            'look.monarch_skin: unknown value "Warm"; use fair, warm, golden, tan, brown or deep, '
            + long,
        )
        self.assertProblems(
            {"look": {"monarch_hair": "drawn", "monarch_robe": "red"}},
            'look.monarch_hair: unknown value "drawn"; use black, dark, brown, auburn, blonde or '
            "silver, " + long,
            'look.monarch_robe: unknown value "red"; use blue, forest, violet, wine, teal or '
            "sable, " + long,
        )
        # the pet's coat: the cat's two, or a coat of a loaded pack's pet by its long name
        self.assertProblems(
            {"look": {"pet_coat": "tweed"}},
            f'look.pet_coat: unknown value "tweed"; use calico or ginger, {long}',
        )
        # "As drawn" is the key left out, never a value.
        self.assertProblems(
            {"look": {"monarch_hair": ""}},
            'look.monarch_hair: unknown value ""; use black, dark, brown, auburn, blonde or '
            "silver, " + long,
        )
        self.assertProblems(
            {"look": {"build": 1, "skin": ["warm"]}},
            "look.build: expected text; use a, b or c, " + long,
            "look.skin: expected text; use fair, warm, golden, tan, brown or deep, " + long,
        )

    def test_each_bad_display_value(self):
        self.assertProblems(
            {"display": {"headline": "huge", "clock": 13, "helmet_indoors": 1}},
            'display.headline: unknown value "huge"; use small, medium or large',
            "display.clock: must be 24 or 12",
            "display.helmet_indoors: expected true or false",
        )
        self.assertProblems({"display": {"clock": "12"}}, "display.clock: must be 24 or 12")
        self.assertProblems({"display": {"clock": True}}, "display.clock: must be 24 or 12")
        self.assertProblems({"display": {"clock": 12.0}}, "display.clock: must be 24 or 12")
        self.assertProblems(
            {"display": {"temperature": "kelvin"}},
            'display.temperature: unknown value "kelvin"; use celsius or fahrenheit',
        )
        for bad in (1, True, ["celsius"]):
            with self.subTest(bad=bad):
                self.assertProblems(
                    {"display": {"temperature": bad}},
                    "display.temperature: expected text; use celsius or fahrenheit",
                )

    def test_a_boolean_given_as_text(self):
        for text in ("false", "true", "no"):
            self.assertProblems(
                {"display": {"helmet_indoors": text}},
                "display.helmet_indoors: expected true or false",
            )

    def test_quiet_scenes(self):
        listed = "list one or more of battlement, camp, house, yard or smithy, or long names"
        self.assertProblems({"quiet": {"scenes": []}}, f"quiet.scenes: {listed}")
        self.assertProblems({"quiet": {"scenes": "camp"}}, f"quiet.scenes: {listed}")
        self.assertProblems(
            {"quiet": {"scenes": ["camp", "yard", "camp"]}}, 'quiet.scenes: "camp" listed twice'
        )
        self.assertProblems(
            {"quiet": {"scenes": ["court", "camp", 3]}},
            f'quiet.scenes: unknown scene "court"; {QUIET_ALLOWED}',
            f"quiet.scenes: unknown scene 3; {QUIET_ALLOWED}",
        )
        self.assertEqual(
            problems({"quiet": {"scenes": ["court"], "minutes": 5}}),
            [f'quiet.scenes: unknown scene "court"; {QUIET_ALLOWED}'],
        )
        # A long name is checked for its form alone, and is listed once like a short one.
        scenes = ["kw.cyber/scene.roof", "camp", "kw.medieval/house"]
        self.assertEqual(build({"quiet": {"scenes": scenes}}).defaults["quiet"], {"scenes": scenes})
        self.assertProblems(
            {"quiet": {"scenes": ["kw.cyber/roof", "kw.cyber/roof", "Kw/x", "kw.cyber/"]}},
            'quiet.scenes: "kw.cyber/roof" listed twice',
            f'quiet.scenes: unknown scene "Kw/x"; {QUIET_ALLOWED}',
            f'quiet.scenes: unknown scene "kw.cyber/"; {QUIET_ALLOWED}',
        )

    def test_scenes(self):
        # Every condition the collector knows, in every scene the page draws, is accepted: the
        # page decides which scene can act which condition, and ignores the rest.
        for cid in CONDITION_IDS:
            for scene in PAGE_SCENES:
                self.assertEqual(
                    build({"scenes": {cid: scene}}).defaults["scenes"], {cid: scene}, cid
                )
        full = {"attack": "camp", "disk_full": "yard", "pi_silent": "battlement", "night": "camp"}
        self.assertEqual(build({"scenes": full}).defaults["scenes"], full)
        # A long name, checked for its form alone.
        long = {"cpu_hot": "kw.cyber/scene.lab", "attack": "kw.medieval/camp"}
        self.assertEqual(build({"scenes": long}).defaults["scenes"], long)

    def test_each_bad_scenes_entry(self):
        self.assertProblems(
            {"scenes": {"cpu": "camp", "cpu_hot": "moon", "attack": "Camp"}},
            "scenes.cpu: unknown condition",
            f'scenes.attack: unknown value "Camp"; {SCENES_ALLOWED}',
            f'scenes.cpu_hot: unknown value "moon"; {SCENES_ALLOWED}',
        )
        self.assertProblems(
            {"scenes": {"cpu_hot": ["camp"], "night": 1}},
            f"scenes.cpu_hot: expected text; {SCENES_ALLOWED}",
            f"scenes.night: expected text; {SCENES_ALLOWED}",
        )
        self.assertProblems({"scenes": "camp"}, "scenes: expected a table")
        # A bad entry is not kept beside a good one: the load fails whole.
        with self.assertRaises(ConfigError):
            build({"scenes": {"cpu_hot": "camp", "attack": "moon"}})

    def test_quiet_minutes(self):
        bad = "quiet.minutes: must be a whole number from 1 to 240"
        for minutes in (0, -5, 241, 10.0, 2.5, "10", True):
            self.assertProblems({"quiet": {"minutes": minutes}}, bad)

    def test_a_bad_value_is_not_kept_beside_good_ones(self):
        # The load fails, so nothing is written; the check still names every problem at once.
        self.assertProblems(
            {"look": {"skin": "warm", "plume": "pink"}, "quiet": {"scenes": [], "minutes": 5}},
            'look.plume: unknown value "pink"; use red, white, gold, royal, green or violet, '
            'or a long name, "<pack>/<id>"',
            "quiet.scenes: list one or more of battlement, camp, house, yard or smithy, "
            "or long names",
        )

    def test_the_world_and_its_parts(self):
        # The short names are a closed list; a long name is checked for its form alone, since the
        # collector knows nothing of packs.
        look = {
            "world": "medieval",
            "monarch": "kw.medieval/patron.b",
            "foe": "goblin",
            "critter": "kw.cyber/critter.bug",
            "props": "medieval",
            "overlay": "kw.cyber/overlay.neon",
            "words": "kw.cyber-2.x/words.neon-3",
        }
        self.assertEqual(build({"look": look}).defaults["look"], look)
        self.assertEqual(
            build({"look": {"world": "kw.cyber/world.neon", "tabard": "blue"}}).defaults["look"],
            {"world": "kw.cyber/world.neon", "tabard": "blue"},
        )
        long = 'or a long name, "<pack>/<id>"'
        self.assertProblems(
            {"look": {"world": "neon", "foe": "troll", "critter": 3, "props": "Medieval"}},
            f'look.world: unknown value "neon"; use medieval, {long}',
            f'look.foe: unknown value "troll"; use goblin, {long}',
            f"look.critter: expected text; use fly, {long}",
            f'look.props: unknown value "Medieval"; use medieval, {long}',
        )
        # the form: a pack id of two to 32 characters and up to three dotted parts, a slash, and
        # an id starting with a letter, of up to 48 characters
        bad = ("k/x", "kw.cyber/", "/world", "kw.cyber/World", "kw.a.b.c.d/x", "kw/x/y")
        for name in (*bad, "kw/" + "x" * 49):
            self.assertProblems(
                {"look": {"overlay": name}},
                f'look.overlay: unknown value "{name}"; use medieval, {long}',
            )
        for good in ("kw/x", "kw.a.b.c/x", "kw/" + "x" * 48, "kw-1.x2/a.b-c"):
            self.assertEqual(build({"look": {"overlay": good}}).defaults["look"], {"overlay": good})
        # the knight's body and swatches of another pack, by long names checked for their form alone
        body = {
            "build": "test.orbit/body.unit",
            "skin": "test.orbit/chrome",
            "hair": "test.orbit/wire",
            "tabard": "test.orbit/panel",
            "plume": "test.orbit/beacon",
        }
        self.assertEqual(build({"look": body}).defaults["look"], body)
        self.assertProblems(
            {"look": {"build": "test.orbit/Unit", "skin": "orbit/"}},
            f'look.build: unknown value "test.orbit/Unit"; use a, b or c, {long}',
            'look.skin: unknown value "orbit/"; use fair, warm, golden, tan, brown or deep, '
            + long,
        )

    def test_the_items_and_devices_tables(self):
        items = {"main": "kw.base/main.arming", "helmet": "kw.cyber/helm.visor"}
        devices = {"pi": "medieval", "camera": "kw.cyber/props.neon"}
        c = build({"look": {"items": items, "devices": devices}})
        self.assertEqual(c.defaults["look"], {"items": items, "devices": devices})
        # [look.items] and [look.devices] in config.toml are these tables
        raw = tomllib.loads(
            '[look]\nworld = "medieval"\n[look.items]\nmain = "kw.base/main.arming"\n'
            '[look.devices]\ncamera = "medieval"\n'
        )
        self.assertEqual(
            build(raw).defaults["look"],
            {
                "world": "medieval",
                "items": {"main": "kw.base/main.arming"},
                "devices": {"camera": "medieval"},
            },
        )
        long = 'or a long name, "<pack>/<id>"'
        self.assertProblems(
            {
                "look": {
                    "items": {"main": "arming", "head": "kw.base/head.a", "off": 1},
                    "devices": "medieval",
                }
            },
            "look.items.head: unknown key; use main, off, helmet, plume, hair, torso, pauldrons, "
            "arms, gauntlets, legs, boots or back",
            'look.items.main: unknown value "arming"; use a long name, "<pack>/<id>"',
            'look.items.off: expected text; use a long name, "<pack>/<id>"',
            "look.devices: expected a table",
        )
        self.assertProblems(
            {"look": {"devices": {"tv": "medieval", "vm": "neon"}}},
            "look.devices.tv: unknown key; use pi, camera, machine, vm or box",
            f'look.devices.vm: unknown value "neon"; use medieval, {long}',
        )

    def test_an_unknown_key_and_tables_that_are_not_tables(self):
        self.assertProblems({"look": {"colour": "blue"}}, "look.colour: unknown setting")
        self.assertProblems(
            {"display": {"clock_24": True}},
            'display.clock_24: unknown setting, did you mean "clock"?',
        )
        self.assertProblems(
            {"quiet": {"scene": ["camp"], "minutes": 5}},
            'quiet.scene: unknown setting, did you mean "scenes"?',
        )
        self.assertProblems({"look": "warm"}, "look: expected a table")
        self.assertProblems({"display": []}, "display: expected a table")
        self.assertProblems({"quiet": 10}, "quiet: expected a table")
        self.assertProblems({"settings": {}}, "settings: unknown table")


class LoadTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)

    def _write(self, name, content):
        path = os.path.join(self.tmp.name, name)
        with open(path, "w", encoding="utf-8") as fh:
            fh.write(content)
        return path

    def test_load_reads_the_config_and_the_credentials(self):
        cfg = self._write("config.toml", '[sources.streams]\nurl = "http://192.0.2.5:8181"\n')
        key = secrets.token_hex(16)
        c = load(cfg, {"KW_TAUTULLI_API_KEY": key})
        self.assertIn("streams", c.sources)
        self.assertEqual(c.secret("streams"), {"api_key": key})

    def test_an_env_file_is_read_as_compose_reads_it(self):
        a, b, c, d = (secrets.token_urlsafe(12) for _ in range(4))
        path = self._write(
            ".env",
            "# a comment\n"
            "\n"
            f"PLAIN={a}\n"
            f"SPACED = {b}   # a note after a space\n"
            f"export EXPORTED={c}\n"
            f"SINGLE='{d} $HOME #not a note'\n"
            'DOUBLE="a \\"quoted\\" word\\n"\n'
            "HASH=x#y\n"
            "EMPTY=\n"
            "TWICE=first\n"
            "TWICE=second\n",
        )
        self.assertEqual(
            read_env_file(path),
            {
                "PLAIN": a,
                "SPACED": b,
                "EXPORTED": c,
                "SINGLE": f"{d} $HOME #not a note",
                "DOUBLE": 'a "quoted" word\n',
                "HASH": "x#y",
                "EMPTY": "",
                "TWICE": "second",
            },
        )

    def test_a_bad_env_file_names_the_line_and_never_its_content(self):
        value = secrets.token_urlsafe(16)
        path = self._write(
            ".env",
            f"GOOD={value}\n{value}\n1BAD={value}\nOPEN='{value}\nOPEN2=\"{value}\n",
        )
        with self.assertRaises(ConfigError) as cm:
            read_env_file(path)
        self.assertEqual(
            cm.exception.problems,
            [
                f"{path}: line 2: expected NAME=value",
                f"{path}: line 3: expected NAME=value",
                f"{path}: line 4: a quote is not closed",
                f"{path}: line 5: a quote is not closed",
            ],
        )
        self.assertNotIn(value, str(cm.exception))
        with self.assertRaises(ConfigError) as cm:
            read_env_file(os.path.join(self.tmp.name, "absent.env"))
        self.assertIn("cannot read", str(cm.exception))

    def test_missing_config_file(self):
        with self.assertRaises(ConfigError):
            load(os.path.join(self.tmp.name, "nope.toml"), None)

    def test_the_committed_example_is_valid(self):
        root = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
        env = read_env_file(os.path.join(root, ".env.example"))
        c = load(os.path.join(root, "config.example.toml"), env)
        # The general sources alone are on: each source that reads a service is commented out.
        self.assertEqual(sorted(c.sources), ["backup", "dns", "host", "ssh", "updates", "wan"])
        # So are the Pi and the examples of devices, so there is no device.
        self.assertEqual(c.devices, [])
        self.assertIn("device_down", c.conditions["priority"])
        # So are the settings screen's defaults, so the file sets none of them.
        self.assertEqual(c.defaults, EMPTY)

    def test_the_example_tables_load_once_uncommented(self):
        root = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
        with open(os.path.join(root, "config.example.toml"), encoding="utf-8") as fh:
            example = fh.read()
        # A commented setting is "# key = value", "# [[device]]", "# [[sources.imports]]",
        # "# [[sources.usage]]", "# [[sources.json]]", the header of a source's table or the
        # header of a defaults table; a commented note is not.
        setting = re.compile(
            r"^# (\[\[device\]\]|\[\[sources\.(?:imports|usage|json)\]\]|\[sources\.[a-z]+\]"
            r"|\[(?:look|look\.items|look\.devices|display|quiet|scenes|economy|realm)\]"
            r"|[a-z_]+ = .+)$"
        )
        lines = [
            m.group(1) if (m := setting.match(line)) else line for line in example.splitlines()
        ]
        cfg = self._write("config.toml", "\n".join(lines) + "\n")
        env = read_env_file(os.path.join(root, ".env.example"))
        # .env.example leaves every credential empty, so each source the example turns on once
        # uncommented is given an invented one here.
        for name, value in env.items():
            if re.search(r"(API_KEY|TOKEN|PASSWORD|USERNAME)$", name) and not value:
                env[name] = "an-invented-" + name.lower()
        # The second Sonarr reads a variable of its own, which .env.example does not list.
        env["KW_SONARR_4K_API_KEY"] = "an-invented-key"
        # So do the check's header and the usage source's.
        env["KW_NAS_HEADER"] = "an-invented-header"
        env["KW_NAS_STATUS_HEADER"] = "another-invented-header"
        c = load(cfg, env)
        # Every source's table is there to uncomment, the services' among them.
        self.assertEqual(
            sorted(name for name in c.sources if ":" not in name),
            sorted(
                [
                    *("host", "containers", "wan", "dns", "backup", "pi", "updates", "ssh"),
                    *("streams", "adblock", "security", "sonarr", "radarr", "lidarr"),
                    "weather",
                ]
            ),
        )
        self.assertEqual(c.sources["imports:sonarr-4k"]["from"], "sonarr")
        self.assertEqual(c.sources["json:nas-temp"]["as"], "cpu_hot")
        self.assertEqual(c.sources["json:nas-temp"]["show"], "disk {value} C")
        # The reading alone, beside the check: a show and no test.
        solar = c.sources["json:solar"]
        self.assertEqual((solar["show"], solar["test"], solar["as"]), ("{value}W", "", ""))
        self.assertEqual(c.secret("json:nas-temp"), {"header": "an-invented-header"})
        self.assertEqual(c.secret("imports:sonarr-4k"), {"api_key": "an-invented-key"})
        usage = c.sources["usage:nas-status"]
        self.assertEqual((usage["from"], usage["window_s"]), ("json", 60))
        self.assertEqual(usage["machines"], [{"name": "NAS", "memory_pct": 95}])
        self.assertEqual(c.secret("usage:nas-status"), {"header": "another-invented-header"})
        self.assertEqual((c.sources["host"]["cpu_pct"], c.sources["host"]["memory_pct"]), (90, 95))
        self.assertEqual([t["name"] for t in c.devices], ["Pi", "NAS", "Gate cam", "Study laptop"])
        self.assertEqual(
            [(t["kind"], t["every_s"], t["down_after_s"], t["alert"]) for t in c.devices[1:]],
            [("machine", 30, 180, True), ("camera", 60, 600, True), ("machine", 30, 180, False)],
        )
        self.assertTrue(c.devices[3]["refused_counts"])
        self.assertEqual(
            c.defaults,
            {
                "look": {
                    "world": "medieval",
                    "build": "a",
                    "weapon": "greatsword",
                    "skin": "warm",
                    "hair": "brown",
                    "hair_style": "short",
                    "tabard": "blue",
                    "plume": "red",
                    "shield": "heater",
                    "helmet": "open",
                    "plume_style": "crest",
                    "body": "tabard",
                    "shoulders": "plate",
                    "arms": "plate",
                    "hands": "plate",
                    "legs": "plate",
                    "feet": "leather",
                    "back": "none",
                    "monarch": "a",
                    "monarch_skin": "warm",
                    "monarch_hair": "brown",
                    "monarch_robe": "wine",
                    "pet": "cat",
                    "pet_coat": "calico",
                    "foe": "goblin",
                    "critter": "fly",
                    "props": "medieval",
                    "overlay": "medieval",
                    "words": "medieval",
                    "items": {"main": "kw.base/main.arming"},
                    "devices": {"camera": "medieval"},
                },
                "display": {
                    "headline": "medium",
                    "clock": 24,
                    "temperature": "celsius",
                    "server_details": False,
                    "helmet_indoors": False,
                    "lightning": True,
                    "seasons": True,
                    **{
                        s["key"]: s["page_default"]
                        for s in schema.settings("display")
                        if s["key"].startswith("season_")
                    },
                },
                "quiet": {
                    "scenes": ["battlement", "camp", "house", "yard", "smithy"],
                    "minutes": 10,
                },
                "scenes": {
                    "attack": "battlement",
                    "disk_full": "cellar",
                    "backup_overdue": "house",
                    "pi_silent": "house",
                    "cpu_hot": "yard",
                },
                # the realm's rates as the example writes them, the page's own defaults
                "economy": {
                    **{s["key"]: s["page_default"] for s in schema.settings("economy")},
                },
            },
        )
        self.assertEqual(c.realm, {"enabled": True, "open": False})


class RealmConfigTest(unittest.TestCase):
    def test_the_realms_switches_and_rates(self):
        c = build({})
        self.assertEqual((c.realm, c.defaults["economy"]), ({"enabled": True, "open": False}, {}))
        c = build({"realm": {"enabled": False}, "economy": {"sleep_times": 0, "day_bonus": 75.5}})
        self.assertEqual(c.realm, {"enabled": False, "open": False})
        self.assertEqual(c.defaults["economy"], {"sleep_times": 0, "day_bonus": 75.5})

    def test_a_rate_out_of_range_or_a_switch_of_the_wrong_type_is_refused(self):
        for raw, problem in (
            ({"economy": {"wage": 1001}}, "economy.wage: must be a number from 0 to 1000"),
            ({"economy": {"work_times": 0.5}}, "economy.work_times: must be a number from 1 to 10"),
            (
                {"economy": {"sleep_times": True}},
                "economy.sleep_times: must be a number from 0 to 1",
            ),
            (
                {"economy": {"preset": "brisk"}},
                'economy.preset: unknown value "brisk"; use slow, normal or fast',
            ),
            ({"economy": {"knight_shops": "yes"}}, "economy.knight_shops: expected true or false"),
            ({"economy": {"price": 5}}, "economy.price: unknown setting"),
            ({"realm": {"enabled": "no"}}, "realm.enabled: expected bool"),
            ({"realm": {"shop": True}}, "realm.shop: unknown setting"),
            ({"realm": True}, "realm: expected a table"),
        ):
            with self.assertRaises(ConfigError) as cm:
                build(raw)
            self.assertIn(problem, cm.exception.problems, raw)


if __name__ == "__main__":
    unittest.main()


class EveryProblemTest(unittest.TestCase):
    """check-config lists every problem it can find at once, and offers a near name for a name it
    does not know."""

    def test_a_part_read_cleanly_is_checked_whatever_is_wrong_elsewhere(self):
        self.assertEqual(
            problems(
                {
                    "collector": {"timezone": "UTX"},
                    "sources": {"sonar": {"url": "http://192.0.2.30:8989"}, "raddar": {}},
                }
            ),
            [
                'sources.sonar: unknown source, did you mean "sonarr"?',
                'sources.raddar: unknown source, did you mean "radarr"?',
                "collector.timezone: unknown time zone 'UTX', did you mean \"UTC\"?",
            ],
        )

    def test_a_part_that_was_not_read_cleanly_is_not_checked_further(self):
        # interval_s is refused as text, so its default stands in for it: the range of
        # http_timeout_s, which is held against interval_s, says nothing of it.
        self.assertEqual(
            problems({"collector": {"interval_s": "fast", "http_timeout_s": 50}}),
            ["collector.interval_s: expected int"],
        )
        # The same table with its type right is checked: the timeout is not below the interval.
        self.assertEqual(
            problems({"collector": {"interval_s": 30, "http_timeout_s": 50}}),
            ["collector.http_timeout_s: must be shorter than interval_s"],
        )
        # A conditions table that was not read cleanly leaves the check that borrows from its
        # priority list unjudged: the list may not be what was written.
        raw = {
            "conditions": {"priority": ["attack"], "night": {"start": 5}},
            "sources": {
                "json": [
                    {
                        "name": "ups",
                        "url": "http://192.0.2.50/api",
                        "path": "$.a.b",
                        "test": "missing",
                        "headline": "UPS",
                        "as": "disk_full",
                    }
                ]
            },
        }
        self.assertEqual(problems(raw), ["conditions.night.start: expected str"])
        raw["conditions"] = {"priority": ["attack"], "night": {"start": "25:00"}}
        self.assertEqual(
            problems(raw),
            [
                "conditions.night.start: expected HH:MM, 24-hour",
                'sources.json[0].as: conditions.priority leaves out "disk_full", so this check '
                "would never be raised; add it there, or borrow another",
            ],
        )

    def test_one_entry_of_a_list_is_checked_beside_another_that_is_wrong(self):
        good = {"name": "ups", "url": "http://192.0.2.50/api", "path": "$.a.b", "test": "missing"}
        bad = {**good, "name": "fan", "url": "http://192.0.2.51/api", "enabled": "yes"}
        got = problems({"sources": {"json": [{**good, "headline": ""}, bad], "wan": {"urls": []}}})
        self.assertEqual(
            got,
            [
                "sources.json[1].enabled: expected bool",
                "sources.json[0].headline: required",
                "sources.json[0].as: required",
                "sources.wan.urls: must be a non-empty list of URLs",
            ],
        )

    def test_the_comparison_of_band_waits_only_for_the_settings_it_compares(self):
        # a wrong night hour no longer hides it
        self.assertEqual(
            problems(
                {
                    "conditions": {
                        "cpu_hot": {"band": 40.0, "pct": 30.0},
                        "night": {"start": "99:00"},
                    }
                }
            ),
            [
                "conditions.night.start: expected HH:MM, 24-hour",
                "conditions.cpu_hot.band: must be below pct and memory_pct",
            ],
        )
        # nor does one of the other settings of cpu_hot hide it
        self.assertEqual(
            problems({"conditions": {"cpu_hot": {"band": 40.0, "pct": 30.0, "window_s": 1}}}),
            [
                "conditions.cpu_hot.window_s: must be from 10 to 604800",
                "conditions.cpu_hot.band: must be below pct and memory_pct",
            ],
        )
        # but not while one of the three is out of its range
        self.assertEqual(
            problems({"conditions": {"cpu_hot": {"band": 40.0, "pct": 500.0}}}),
            ["conditions.cpu_hot.pct: must be above 0 and at most 100"],
        )

    def test_machines_across_wait_for_every_source_and_the_conditions(self):
        usage = {
            "name": "boxes",
            "from": "json",
            "url": "http://192.0.2.60/api",
            "cpu": "$.cpu",
            "machines": [{"name": "NAS", "cpu_pct": 2}],
        }
        host = {"host": {"name": "nas"}}
        across = problems({"sources": {**host, "usage": [usage]}})
        self.assertEqual(
            across,
            [
                'sources.usage[0].machines[0].name: "NAS" is already the name of [sources.host]',
                "sources.usage[0].machines[0].cpu_pct: must be above conditions.cpu_hot.band (5)",
            ],
        )
        self.assertEqual(
            problems({"sources": {**host, "usage": [usage], "wan": {"urls": []}}}),
            ["sources.wan.urls: must be a non-empty list of URLs"],
        )
        self.assertEqual(
            problems(
                {"conditions": {"night": {"start": "99:00"}}, "sources": {**host, "usage": [usage]}}
            ),
            ["conditions.night.start: expected HH:MM, 24-hour"],
        )
        # nor while the conditions are no table, the band being then a default standing in
        self.assertEqual(
            problems({"conditions": 5, "sources": {**host, "usage": [usage]}}),
            ["conditions: expected a table"],
        )
        # nor while a source was not read cleanly
        self.assertEqual(
            problems({"sources": {**host, "usage": [usage], "sonar": {}}}),
            ['sources.sonar: unknown source, did you mean "sonarr"?'],
        )

    def test_two_sources_that_read_one_service_are_found_beside_another_problem(self):
        one = "http://192.0.2.30:8989"
        entry = {"name": "four-k", "from": "sonarr", "url": one}
        same = (
            "sources.imports[0].url: sonarr at this address is read by [sources.sonarr] already; "
            "remove one"
        )
        raw = {"collector": {"timezone": "Mars/Base"}, "sources": {"sonarr": {"url": one}}}
        raw["sources"]["imports"] = [entry]
        self.assertEqual(problems(raw), ["collector.timezone: unknown time zone 'Mars/Base'", same])
        # an entry that was not read cleanly is not compared
        raw["sources"]["imports"] = [{**entry, "bogus": 1}]
        self.assertEqual(
            problems(raw),
            [
                "sources.imports[0].bogus: unknown setting",
                "collector.timezone: unknown time zone 'Mars/Base'",
            ],
        )

    def test_each_entry_of_a_list_stands_alone(self):
        one = {"name": "hd", "from": "sonarr", "url": "http://192.0.2.31:8989"}
        two = {"name": "four-k", "from": "sonarr", "url": "ftp://192.0.2.32:8989"}
        three = {"name": "uhd", "from": "sonarr", "url": "http://192.0.2.33", "every_s": "soon"}
        self.assertEqual(
            problems({"sources": {"imports": [one, two, three]}}),
            [
                "sources.imports[2].every_s: expected int",
                "sources.imports[1].url: must start with http:// or https://",
            ],
        )

    def test_every_problem_of_a_file_with_several_kinds_is_listed_once_in_reading_order(self):
        cases = [
            (
                {"collector": "fast", "conditions": 5, "sources": []},
                [
                    "collector: expected a table",
                    "conditions: expected a table",
                    "sources: expected a table",
                ],
            ),
            (
                {"realm": "x", "conditions": "x", "sources": {"wan": {"urls": []}}},
                [
                    "realm: expected a table",
                    "conditions: expected a table",
                    "sources.wan.urls: must be a non-empty list of URLs",
                ],
            ),
            (
                {
                    "collector": {"interval_s": "fast", "timezone": "Mars/Olympus"},
                    "conditions": {"night": {"start": "25:00"}, "cpu_hot": {"pct": 0}},
                },
                [
                    "collector.interval_s: expected int",
                    "conditions.cpu_hot.pct: must be above 0 and at most 100",
                    "conditions.night.start: expected HH:MM, 24-hour",
                ],
            ),
            (
                {
                    "conditions": {
                        "priority": [["a"], {"b": 1}, 3, "cpu_hot", "cpu_hot"],
                        "night": {"start": "25:00"},
                    }
                },
                [
                    "conditions.priority: unknown condition ['a']",
                    "conditions.priority: unknown condition {'b': 1}",
                    "conditions.priority: unknown condition 3",
                    "conditions.priority: 'cpu_hot' listed twice",
                    "conditions.night.start: expected HH:MM, 24-hour",
                ],
            ),
            (
                {
                    "sources": {
                        "sonar": {},
                        "host": {"name": 5},
                        "wan": {"urls": "x"},
                        "pi": {"ports": []},
                    }
                },
                [
                    'sources.sonar: unknown source, did you mean "sonarr"?',
                    "sources.host.name: expected str",
                    "sources.wan.urls: expected list",
                    "sources.pi.host: required when the source is enabled",
                    "sources.pi.ports: must be a non-empty list of port numbers",
                ],
            ),
            (
                {
                    "sources": {
                        "updates": {
                            "holders": [{"name": 5, "pattern": ["x"]}, {"name": "a"}, 7],
                        }
                    }
                },
                [
                    "sources.updates.holders[0].name: expected text",
                    "sources.updates.holders[0].pattern: expected text",
                    "sources.updates.holders[1]: needs exactly name and pattern",
                    "sources.updates.holders[2]: needs exactly name and pattern",
                ],
            ),
            (
                {"sources": {"json": {"name": "x"}, "imports": [5], "usage": ["x"]}},
                [
                    "sources.json: expected [[sources.json]] tables",
                    "sources.imports: expected [[sources.imports]] tables",
                    "sources.usage: expected [[sources.usage]] tables",
                ],
            ),
            (
                {"device": {"name": "x"}, "sources": {"wan": 5}},
                ["sources.wan: expected a table", "device: expected [[device]] tables"],
            ),
            (
                {
                    "device": [5, {"name": 5, "kind": 5, "host": 5, "prot": 1}],
                    "collector": {"intervl_s": 5},
                },
                [
                    'collector.intervl_s: unknown setting, did you mean "interval_s"?',
                    "device[0]: expected a table",
                    'device[1].prot: unknown setting, did you mean "port"?',
                    "device[1].name: 1 to 20 printable ASCII characters, no space at either end",
                    "device[1].kind: expected str",
                    "device[1].host: must be an address or a name",
                    "device[1]: give host with port or ports, or url, and not both",
                ],
            ),
            (
                {"look": "x", "quiet": {"scenes": [["x"]]}, "scenes": {"cpu": 1}, "economy": []},
                [
                    "look: expected a table",
                    "quiet.scenes: unknown scene ['x']; use battlement, camp, house, yard or "
                    'smithy, or a long name, "<pack>/<id>"',
                    "scenes.cpu: unknown condition",
                    "economy: expected a table",
                ],
            ),
            (
                {"conditions": {"cpu_hot": {"band": 60, "pct": 40}, "night": {"start": 5}}},
                ["conditions.night.start: expected str"],
            ),
            (
                {"conditions": {"cpu_hot": {"band": 40, "pct": 30}, "night": {"start": "99:00"}}},
                [
                    "conditions.night.start: expected HH:MM, 24-hour",
                    "conditions.cpu_hot.band: must be below pct and memory_pct",
                ],
            ),
            (
                {
                    "sourcs": {},
                    "colector": {},
                    "sources": {"hosts": {}, "streams": {"from": "plex", "urll": "x"}},
                },
                [
                    'sourcs: unknown table, did you mean "sources"?',
                    'colector: unknown table, did you mean "collector"?',
                    'sources.hosts: unknown source, did you mean "host"?',
                    'sources.streams.urll: unknown setting, did you mean "url"?',
                ],
            ),
        ]
        for raw, want in cases:
            with self.subTest(raw=raw):
                self.assertEqual(problems(raw), want)

    def test_nothing_but_a_config_error_is_raised(self):
        # Every piece is a different way to be wrong; each is built alone and with every other,
        # laid over it table by table, with and without credentials to check. Every problem is
        # listed once.
        check = {"name": "a", "url": 5, "path": 5, "test": 5, "headline": 5, "as": 5, "show": 5}
        pieces = [
            {"collector": "x"},
            {"collector": {"interval_s": "x"}},
            {"collector": {"interval_s": 1, "http_timeout_s": 9}},
            {"collector": {"timezone": "UTX"}},
            {"collector": {"timezone": ["x"]}},
            {"collector": {"bogus": 1}},
            {"conditions": []},
            {"conditions": {"priority": [["a"], 3, "cpu_hot", "cpu_hot"]}},
            {"conditions": {"priority": "x"}},
            {"conditions": {"night": {"start": 5}}},
            {"conditions": {"cpu_hot": {"band": 40.0, "pct": 30.0}}},
            {"conditions": {"memory_tight": 5}},
            {"conditions": {"memory_tight": {"available_pct": [], "window_s": "x"}}},
            {"sources": []},
            {"sources": {"sonar": 1}},
            {"sources": {"wan": 5}},
            {"sources": {"wan": {"urls": [5]}}},
            {"sources": {"updates": {"holders": [{"name": 5, "pattern": ["x"]}]}}},
            {"sources": {"backup": {"timezone": "Europe/Londn", "pattern": "("}}},
            {"sources": {"json": {}}},
            {"sources": {"json": [5]}},
            {"sources": {"json": [check, {**check, "name": "b", "enabled": "yes"}]}},
            {"sources": {"imports": [{"name": "a", "from": "sonarr", "bogus": 1}]}},
            {"sources": {"usage": [{"name": "a", "from": "json", "machines": [5]}]}},
            {"sources": {"host": {"name": 5}}},
            {"device": {}},
            {"device": [5, {"name": 5}]},
            {"realm": 5},
            {"look": []},
            {"quiet": {"scenes": [["x"]]}},
            {"bogus": 1},
        ]

        def lay(a, b):
            out = copy.deepcopy(a)
            for key, value in b.items():
                if isinstance(out.get(key), dict) and isinstance(value, dict):
                    out[key] = lay(out[key], value)
                else:
                    out[key] = copy.deepcopy(value)
            return out

        every = [*([p] for p in pieces), *([a, b] for a, b in itertools.combinations(pieces, 2))]
        for parts in every:
            raw = {}
            for part in parts:
                raw = lay(raw, part)
            for env in (None, {}):
                with self.subTest(raw=raw, env=env):
                    try:
                        build(copy.deepcopy(raw), env)
                    except ConfigError as exc:
                        self.assertEqual(len(exc.problems), len(set(exc.problems)), exc.problems)
                    else:
                        self.fail("a broken file was taken")


class NearNameTest(unittest.TestCase):
    """A name that is not known gets the near one, when there is one, and the words it always had
    when there is not."""

    # (what the name is, how it is written in a file, the message about it, with {} for the name)
    PLACES: ClassVar[list] = [
        ("table", lambda n: {n: {}}, "{}: unknown table"),
        ("source", lambda n: {"sources": {n: {}}}, "sources.{}: unknown source"),
        ("collector", lambda n: {"collector": {n: 1}}, "collector.{}: unknown setting"),
        (
            "conditions",
            lambda n: {"conditions": {"cpu_hot": {n: 1}}},
            "conditions.cpu_hot.{}: unknown setting",
        ),
        (
            "section",
            lambda n: {"sources": {"streams": {"from": "plex", n: "x"}}},
            "sources.streams.{}: unknown setting",
        ),
        (
            "entry",
            lambda n: {"sources": {"imports": [{"name": "a", "from": "sonarr", n: "x"}]}},
            "sources.imports[0].{}: unknown setting",
        ),
        (
            "check",
            lambda n: {
                "sources": {
                    "json": [{"name": "a", "url": "http://192.0.2.50/a", "test": "missing", n: 1}]
                }
            },
            "sources.json[0].{}: unknown setting",
        ),
        (
            "machine",
            lambda n: {"sources": {"usage": [{"name": "a", "from": "json", "machines": [{n: 1}]}]}},
            "sources.usage[0].machines[0].{}: unknown setting",
        ),
        ("device", lambda n: {"device": [{n: 1}]}, "device[0].{}: unknown setting"),
        ("display", lambda n: {"display": {n: 1}}, "display.{}: unknown setting"),
        ("scene", lambda n: {"scenes": {n: "camp"}}, "scenes.{}: unknown condition"),
        (
            "priority",
            lambda n: {"conditions": {"priority": [n]}},
            "conditions.priority: unknown condition '{}'",
        ),
    ]

    def message(self, raw, place):
        """The problem of a file that is about its name, which is the one with the place in it."""
        found = [p for p in problems(raw) if p.startswith(place)]
        self.assertEqual(len(found), 1, problems(raw))
        return found[0]

    def test_a_mistyped_name_is_offered_the_known_one(self):
        cases = [
            ("table", "sourcs", "sources"),
            ("table", "Collector", "collector"),
            ("table", "devices", "device"),
            ("source", "sonar", "sonarr"),
            ("source", "raddar", "radarr"),
            ("source", "contaners", "containers"),
            ("source", "wether", "weather"),
            ("source", "Host", "host"),
            ("source", "usages", "usage"),
            ("collector", "intervall_s", "interval_s"),
            ("collector", "http_timeout", "http_timeout_s"),
            ("collector", "outputdir", "output_dir"),
            ("conditions", "windows_s", "window_s"),
            ("section", "urll", "url"),
            ("section", "secrett", "secret"),
            ("entry", "enable", "enabled"),
            ("check", "headlne", "headline"),
            ("check", "pathh", "path"),
            ("machine", "nme", "name"),
            ("machine", "cpu_pc", "cpu_pct"),
            ("device", "prot", "port"),
            ("device", "refused_count", "refused_counts"),
            ("display", "headlin", "headline"),
            ("scene", "disk_ful", "disk_full"),
            ("scene", "attacks", "attack"),
            ("priority", "diskfull", "disk_full"),
            ("priority", "device_dwn", "device_down"),
            ("priority", "pi_silnt", "pi_silent"),
        ]
        for what, typo, near in cases:
            _, write, words = next(p for p in self.PLACES if p[0] == what)
            with self.subTest(what=what, typo=typo):
                place = words.format(typo).split(":")[0]
                self.assertEqual(
                    self.message(write(typo), place),
                    f'{words.format(typo)}, did you mean "{near}"?',
                )
                # What is offered is taken where the name was written.
                self.assertEqual([p for p in problems(write(near)) if "unknown" in p], [])

    def test_a_name_that_is_near_nothing_keeps_its_words(self):
        nothing = [
            "foo",
            "x",
            "hello",
            "zzz",
            "server",
            "docker",
            "truenas",
            "nas",
            "timeout",
            "log_level",
            "debug",
            "medieval",
        ]
        for what, write, words in self.PLACES:
            for word in nothing:
                with self.subTest(what=what, word=word):
                    place = words.format(word).split(":")[0]
                    found = [p for p in problems(write(word)) if p.startswith(place)]
                    self.assertEqual(found, [words.format(word)])

    def test_a_removed_or_retired_name_or_one_that_would_be_refused_is_never_offered(self):
        # cpu_hot's for_s is removed, and is left to its own words when it is written exactly
        self.assertEqual(
            problems({"conditions": {"cpu_hot": {"for_ss": 1}}}),
            ["conditions.cpu_hot.for_ss: unknown setting"],
        )
        self.assertEqual(
            problems({"conditions": {"cpu_hot": {"for_s": 1}}}),
            [
                "conditions.cpu_hot.for_s: removed; "
                "use window_s, the seconds the CPU is averaged over"
            ],
        )
        # memory_tight is read as cpu_hot but retired, and a condition already listed would be
        # listed twice
        self.assertEqual(
            problems({"conditions": {"priority": ["memory_tigh", "cpu_hot", "cpu_hott"]}}),
            [
                "conditions.priority: unknown condition 'memory_tigh'",
                "conditions.priority: unknown condition 'cpu_hott'",
            ],
        )
        # the fail2ban reads no address, so a mistyped url is not offered url, which it refuses
        self.assertEqual(
            problems({"sources": {"security": {"from": "fail2ban", "urll": "x"}}}),
            ["sources.security.urll: unknown setting"],
        )
        # a check that has no test refuses the settings of a test, and one with no header its
        # secret
        reading = {"name": "a", "url": "http://192.0.2.50/a", "path": "$.a", "show": "{value}"}
        for typo in ("valu", "secrte"):
            with self.subTest(typo=typo):
                self.assertEqual(
                    problems({"sources": {"json": [{**reading, typo: 1}]}}),
                    [f"sources.json[0].{typo}: unknown setting"],
                )
        self.assertEqual(
            problems({"sources": {"json": [{**reading, "test": "missing", "headlne": 1}]}}),
            ['sources.json[0].headlne: unknown setting, did you mean "headline"?'],
        )

    def test_a_time_zone_is_offered_whatever_its_case_and_read_only_for_a_problem(self):
        zones = {
            "UTX": "UTC",
            "utc": "UTC",
            "etc/gmt+1": "Etc/GMT+1",
            "europe/london": "Europe/London",
            "EUROPE/LONDON": "Europe/London",
            "Europe/Londn": "Europe/London",
            "America/NewYork": "America/New_York",
            "Asia/Tokio": "Asia/Tokyo",
            "Pacific/Aukland": "Pacific/Auckland",
        }
        for name, near in zones.items():
            with self.subTest(name=name):
                self.assertEqual(
                    problems({"collector": {"timezone": name}}),
                    [f'collector.timezone: unknown time zone {name!r}, did you mean "{near}"?'],
                )
        # Europe and America begin many zones: unfinished rather than mistyped
        for name in ("Mars/Base", "Nowhere", "Europe", "America", "abc", "x", "12345"):
            with self.subTest(name=name):
                self.assertEqual(
                    problems({"collector": {"timezone": name}}),
                    [f"collector.timezone: unknown time zone {name!r}"],
                )
        self.assertEqual(
            problems({"sources": {"backup": {"timezone": "Europe/Londn"}}}),
            [
                "sources.backup.timezone: unknown time zone 'Europe/Londn', "
                'did you mean "Europe/London"?'
            ],
        )
        with mock.patch("zoneinfo.available_timezones") as listed:
            build({"collector": {"timezone": "Europe/London"}})
            listed.assert_not_called()
