"""The settings schema, collector/settings-schema.json, against everything that follows it.

The collector builds its defaults and plain checks from the schema; these tests check that the
schema is whole and well formed, that what the collector holds agrees with it, and that the
templates (config.example.toml, .env.example) and compose.yaml name exactly what it names. The
page's side is checked by tests/web/settings-schema.test.js, and the generated copies by
tests/tools/settings-schema.test.js.
"""

import os
import re
import tomllib
import unittest

from collector import config, kinds, providers, schema
from collector.realm import earn

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
S = schema.SCHEMA
# scalar: text, a number, or true or false, as a check's value takes.
TYPES = {"integer", "number", "string", "boolean", "list", "table", "scalar"}
SETTING_FIELDS = {
    "key", "type", "items", "item_keys", "keys", "values", "values_from", "kind", "long", "acts",
    "min", "above", "max", "min_items", "max_items", "problem", "default", "default_note",
    "page_default", "required", "required_problem", "form", "unit", "scope", "gui", "editable",
    "help", "providers", "optional",
}  # fmt: skip
ENV_FIELDS = {
    "name", "scope", "required", "default", "mount", "services", "example", "provider", "field",
    "secret", "form", "gui", "editable", "help",
}  # fmt: skip
SERVICES = ("collector", "server")
UNITS = {"seconds", "minutes", "hours", "percent", "bytes"}
DASHES = re.compile("[\u2013\u2014]")


def _python_type_ok(kind: str, value) -> bool:
    if kind == "integer":
        return isinstance(value, int) and not isinstance(value, bool)
    if kind == "number":
        return isinstance(value, (int, float)) and not isinstance(value, bool)
    return isinstance(value, {"string": str, "boolean": bool, "list": list}[kind])


def example_keys() -> dict[str, set[str]]:
    """Every key config.example.toml sets, by table, its commented settings included."""
    with open(os.path.join(ROOT, "config.example.toml"), encoding="utf-8") as fh:
        text = fh.read()
    # A commented setting is "# key = value", "# [[device]]", "# [[sources.imports]]",
    # "# [[sources.usage]]", "# [[sources.json]]", the header of a source's table, such as
    # "# [sources.streams]", or the header of a defaults table; "# or: key = value" is a setting
    # that replaces another in its table, so it is counted here but left commented when the
    # example's tables are loaded uncommented (test_config).
    setting = re.compile(
        r"^# (?:or: )?(\[\[device\]\]|\[\[sources\.(?:imports|usage|json)\]\]|\[sources\.[a-z]+\]"
        r"|\[(?:look|look\.items|look\.devices|display|quiet|scenes|economy|realm)\]|[a-z_]+ = .+)$"
    )
    lines = [m.group(1) if (m := setting.match(line)) else line for line in text.splitlines()]
    raw = tomllib.loads("\n".join(lines) + "\n")
    out: dict[str, set[str]] = {}
    for key, value in raw.items():
        if key == "device":
            out["device"] = {k for t in value for k in t}
        elif key in ("conditions", "sources"):
            for k, v in value.items():
                if isinstance(v, dict):
                    out[f"{key}.{k}"] = set(v)
                elif key == "sources" and k in kinds.LISTS:
                    out[f"{key}.{k}"] = {name for t in v for name in t}
                else:
                    out.setdefault(key, set()).add(k)
        else:
            out[key] = set(value)
    return out


class SchemaShapeTest(unittest.TestCase):
    def test_every_setting_is_described_whole(self):
        seen = set()
        for t in S["tables"]:
            self.assertTrue(t["help"], t["table"])
            keys = [s["key"] for s in t["settings"]]
            self.assertEqual(len(keys), len(set(keys)), f"{t['table']}: a key twice")
            self.assertNotIn(t["table"], seen)
            seen.add(t["table"])
            for s in t["settings"]:
                where = f"{t['table']}.{s['key']}"
                self.assertLessEqual(set(s), SETTING_FIELDS, where)
                self.assertIn(s["type"], TYPES, where)
                self.assertIn(s["scope"], ("household", "display"), where)
                self.assertIn("default", s, f"{where}: a default, or null for none")
                self.assertIsInstance(s["editable"], bool, where)
                self.assertTrue(s["help"].strip(), where)
                self.assertIn("admin", s["gui"], where)
                for place in s["gui"].values():
                    self.assertTrue(place["section"] and place["label"], where)
                self.assertLessEqual(set(s["gui"]), {"admin", "wall"}, where)
                if s.get("unit") is not None:
                    self.assertIn(s["unit"], UNITS, where)
                if s["default"] is not None:
                    self.assertTrue(_python_type_ok(s["type"], s["default"]), where)
                    if "values" in s and s["type"] != "list":
                        self.assertIn(s["default"], s["values"], where)
                    if any(k in s for k in ("min", "above", "max")):
                        self.assertIsNone(schema.range_problem(s, s["default"]), where)
                if s["type"] == "table":
                    self.assertTrue(s["keys"] and s["long"], where)
                    self.assertEqual(s["page_default"], {}, where)
                elif "page_default" in s and s["page_default"] is not None:
                    allowed = s.get("acts", s.get("values"))
                    if s["type"] == "list":
                        self.assertLessEqual(set(s["page_default"]), set(allowed), where)
                    elif allowed is not None:
                        self.assertIn(s["page_default"], allowed, where)
        for e in S["env"]:
            self.assertLessEqual(set(e), ENV_FIELDS, e["name"])
            self.assertIn(
                e["scope"], ("credential", "path", "server", "collector", "image"), e["name"]
            )
            self.assertLessEqual(set(e.get("services", ["collector"])), set(SERVICES), e["name"])
            if e["scope"] == "credential":
                self.assertEqual(e.get("services", ["collector"]), ["collector"], e["name"])
            if e["scope"] in ("server", "collector", "image"):
                self.assertTrue(e["form"] and isinstance(e["default"], str), e["name"])
            if e["scope"] == "collector":
                self.assertEqual(e["services"], ["collector"], e["name"])
            self.assertIs(e["editable"], False, f"{e['name']}: the GUI never changes it")
            self.assertTrue(e["help"].strip() and e["example"], e["name"])
            self.assertRegex(e["name"], r"^KW_[A-Z0-9_]+$")

    def test_no_number_goes_without_a_limit(self):
        # One absurd number once stopped the collector for good. http_timeout_s is held below
        # interval_s instead, and the clock is one of two values.
        bare = {
            f"{t['table']}.{s['key']}"
            for t in schema.SCHEMA["tables"]
            for s in t["settings"]
            if s["type"] in ("integer", "number") and "max" not in s and "values" not in s
        }
        self.assertEqual(bare, {"collector.http_timeout_s"})

    def test_the_display_settings_appear_on_the_wall_and_the_rest_do_not(self):
        for t in S["tables"]:
            for s in t["settings"]:
                where = f"{t['table']}.{s['key']}"
                self.assertEqual(s["scope"] == "display", bool(t.get("defaults_for")), where)
                self.assertEqual("wall" in s["gui"], s["scope"] == "display", where)
                self.assertEqual("page_default" in s, s["scope"] == "display", where)

    def test_credentials_and_paths_are_never_changed_in_the_gui(self):
        for t in S["tables"]:
            for s in t["settings"]:
                if s["key"] == "secret":
                    self.assertIs(s["editable"], False, t["table"])

    def test_where_a_credential_goes_is_never_changed_in_the_gui(self):
        # A section that sends a credential sends it to its url, through its provider, and over
        # a certificate it checks or not. Were any of the three set on the admin page, a session
        # there could send the credential anywhere, so all three are config.toml's alone.
        for t in S["tables"]:
            keys = {s["key"]: s for s in t["settings"]}
            if "secret" not in keys:
                continue
            for key in ("url", "from", "verify_tls"):
                if key in keys:
                    self.assertIs(keys[key]["editable"], False, f"{t['table']}.{key}")

    def test_a_regular_expression_is_never_set_in_the_gui(self):
        # A pattern can take the collector hours to run, and the lock holders' are matched
        # against other processes' command lines, so neither is the admin page's to set.
        for t in S["tables"]:
            for s in t["settings"]:
                if s["key"] == "pattern" or "pattern" in s.get("item_keys", []):
                    self.assertIs(s["editable"], False, f"{t['table']}.{s['key']}")

    def test_the_env_template_pins_the_release_it_ships_with(self):
        # A fresh install runs the release its checkout names, never whatever latest is that day;
        # a release bumps this line with pyproject.toml's version.
        root = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
        with open(os.path.join(root, "pyproject.toml"), "rb") as fh:
            version = tomllib.load(fh)["project"]["version"]
        with open(os.path.join(root, ".env.example"), encoding="utf-8") as fh:
            lines = [ln for ln in fh.read().splitlines() if ln.startswith("KW_VERSION=")]
        self.assertEqual(lines, [f"KW_VERSION={version}"])

    def test_the_env_template_ships_no_credential(self):
        # A key or password the example fills in is one that --check-config accepts and a service
        # refuses, so each credential is left empty for the user to set.
        root = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
        with open(os.path.join(root, ".env.example"), encoding="utf-8") as fh:
            values = dict(re.findall(r"^(KW_[A-Z0-9_]+)=(.*)$", fh.read(), re.M))
        secrets = [n for n in values if re.search(r"(API_KEY|TOKEN|PASSWORD|USERNAME)$", n)]
        self.assertTrue(secrets)
        for name in secrets:
            self.assertEqual(values[name], "", name)

    def test_the_help_is_plain(self):
        texts = [S["about"]] + [t["help"] for t in S["tables"]]
        texts += [s["help"] for t in S["tables"] for s in t["settings"]]
        texts += [e["help"] for e in S["env"]] + [c["help"] for c in S["conditions"]]
        for text in texts:
            self.assertIsNone(DASHES.search(text), text)
            self.assertNotRegex(text, r"\b(color|colors|license)\b", text)


class CollectorAgreesTest(unittest.TestCase):
    def test_conditions_and_scenes(self):
        self.assertEqual(config.CONDITION_IDS, [c["id"] for c in S["conditions"]])
        self.assertEqual(schema.setting("conditions", "priority")["default"], config.CONDITION_IDS)
        self.assertEqual(list(config.PAGE_SCENES), [s["id"] for s in S["scenes"]])
        quiet = schema.setting("quiet", "scenes")
        self.assertEqual(list(config.QUIET_SCENES), quiet["values"])
        self.assertEqual(list(config.QUIET_SCENES), quiet["page_default"])
        for cid in config.CONDITION_IDS:
            self.assertIn(f"conditions.{cid}", schema.TABLES)
        own = {c["id"]: c["scene"] for c in S["conditions"]}
        for c in S["conditions"]:
            self.assertIn(c["scene"], (None, *config.PAGE_SCENES))
        for s in schema.settings("scenes"):
            self.assertIn(s["key"], config.CONDITION_IDS)
            self.assertEqual(s["values"], list(config.PAGE_SCENES), s["key"])
            self.assertLessEqual(set(s["acts"]), set(config.PAGE_SCENES), s["key"])
            self.assertEqual(s["page_default"], own[s["key"]], s["key"])
            self.assertIn(s["page_default"], s["acts"], s["key"])

    def test_long_names(self):
        # The pattern the collector checks a long name with is the schema's, as the page's is.
        self.assertEqual(config.LONG_NAME.pattern, S["long_name"])
        longs = {
            f"{t['table']}.{s['key']}" for t in S["tables"] for s in t["settings"] if s.get("long")
        }
        scenes = {f"scenes.{s['key']}" for s in schema.settings("scenes")}
        self.assertEqual(
            longs,
            {"look.world", "look.monarch", "look.pet", "look.foe", "look.critter", "look.props"}
            | {"look.overlay", "look.build", "look.skin", "look.hair", "look.tabard", "look.plume"}
            | {"look.words", "look.items", "look.devices", "quiet.scenes"}
            | {"look.monarch_skin", "look.monarch_hair", "look.monarch_robe", "look.pet_coat"}
            | scenes,
        )
        self.assertEqual(dict(config.LOOK_TABLES), {
            "items": tuple(schema.setting("look", "items")["keys"]),
            "devices": ("pi", "camera", "machine", "vm", "box"),
        })  # fmt: skip

    def test_tables_and_defaults(self):
        sources = [t for t in S["tables"] if t["table"].startswith("sources.")]
        self.assertEqual(
            sorted(config.SOURCE_DEFAULTS),
            sorted(t["table"][8:] for t in sources if not t.get("many")),
        )
        # A list of tables under [sources] is one whose entries are read through a kind.
        self.assertEqual(
            sorted(config.LIST_DEFAULTS), sorted(t["table"][8:] for t in sources if t.get("many"))
        )
        self.assertEqual(sorted(config.LIST_DEFAULTS), sorted(kinds.LISTS))
        self.assertEqual(config.COLLECTOR_DEFAULTS, schema.defaults("collector"))
        self.assertEqual(
            set(config.CONDITION_DEFAULTS), {"priority", "clear_after_s", *config.CONDITION_IDS}
        )
        self.assertEqual(config.DEFAULT_TABLES, ("look", "display", "quiet", "scenes", "economy"))
        self.assertEqual(config.REALM_DEFAULTS, {"enabled": True, "open": False})
        for key, values in config.LOOK_CHOICES.items():
            self.assertEqual(list(values), schema.setting("look", key)["values"])
        c = config.build({})
        self.assertEqual(c.collector, config.COLLECTOR_DEFAULTS)
        self.assertEqual(c.conditions, config.CONDITION_DEFAULTS)
        # Every table the schema describes is one build accepts, and no other.
        known = {t["table"].split(".")[0] for t in S["tables"]}
        self.assertEqual(
            known, {"collector", "conditions", "sources", "device", "realm", *config.DEFAULT_TABLES}
        )

    def test_the_realm_earns_at_the_schemas_defaults(self):
        # The [economy] table's page defaults are the realm's rates at the normal preset, read
        # once by collector/realm/earn.py; knight_shops is a switch, not a rate.
        page = {s["key"]: s["page_default"] for s in schema.settings("economy")}
        self.assertIs(page.pop("knight_shops"), True)
        self.assertEqual(page, earn.DEFAULTS)
        self.assertEqual(earn.DEFAULTS["wage"], 12)
        self.assertEqual(set(earn.PRESETS), set(schema.setting("economy", "preset")["values"]))
        for key in earn.DEFAULTS:
            spec = schema.setting("economy", key)
            if spec["type"] == "number":
                self.assertLessEqual(spec["min"], earn.DEFAULTS[key], key)
                self.assertLessEqual(earn.DEFAULTS[key], spec["max"], key)

    def test_the_providers_listed_are_the_built_in_files(self):
        built = providers.builtin()
        listed = {p["id"]: p for p in S["providers"]}
        self.assertEqual(list(listed), sorted(listed), "the list is in the order of the ids")
        self.assertEqual(sorted(listed), sorted(built))
        for pid, spec in built.items():
            p = listed[pid]
            self.assertEqual(
                set(p), {"id", "kind", "name", "docs", "default", "credentials", "settings"}
            )
            self.assertEqual(
                (p["kind"], p["name"], p["docs"], p["credentials"], p["settings"]),
                (spec.kind, spec.name, spec.docs, list(spec.credentials), list(spec.settings)),
                pid,
            )

    def test_the_reference_lists_every_provider(self):
        with open(os.path.join(ROOT, "docs", "configuration.md"), encoding="utf-8") as fh:
            doc = fh.read()
        for p in S["providers"]:
            self.assertIn(f"| `{p['id']}` | {p['kind']} | [{p['name']}]({p['docs']}) |", doc)

    def test_each_section_read_through_a_kind_names_its_provider(self):
        built = providers.builtin()
        defaults = set()
        for section, kind in kinds.SECTIONS.items():
            table = f"sources.{section}"
            keys = {s["key"] for s in schema.settings(table)}
            self.assertIn("secret", keys, table)
            self.assertIsNone(schema.setting(table, "secret")["default"], table)
            if "from" in keys:
                chosen = schema.setting(table, "from")
                self.assertEqual((chosen["values_from"], chosen["kind"]), ("providers", kind))
                self.assertEqual(built[chosen["default"]].kind, kind, table)
                defaults.add(chosen["default"])
            else:
                # A section without from reads the provider of its own name.
                self.assertEqual(built[section].kind, kind, table)
        self.assertEqual({p["id"] for p in S["providers"] if p["default"]}, defaults)
        with_secret = {
            t["table"][8:] for t in S["tables"] if any(s["key"] == "secret" for s in t["settings"])
        }
        # [sources.weather] reads no provider: its secret names its one key, which is optional.
        self.assertEqual(with_secret, set(kinds.SECTIONS) | set(kinds.LISTS) | {"weather"})
        # A list's entry names its provider, of the list's kind, and has no default one; a check
        # of [[sources.json]] is compiled into a provider of its own.
        for name, kind in kinds.LISTS.items():
            table = f"sources.{name}"
            self.assertTrue(schema.TABLES[table]["many"], table)
            self.assertFalse(any(s["editable"] for s in schema.settings(table)), table)
            if kind == "check":
                keys = {s["key"] for s in schema.settings(table)}
                self.assertNotIn("from", keys)
                self.assertNotIn("check", kinds.KINDS, "no provider file can name the check kind")
                continue
            chosen = schema.setting(table, "from")
            self.assertEqual((chosen["values_from"], chosen["kind"]), ("providers", kind))
            self.assertIsNone(chosen["default"], table)
            self.assertTrue(chosen["required"] and schema.setting(table, "name")["required"])
            self.assertTrue(schema.TABLES[table]["many"], table)
            # Set in config.toml alone: nothing of it is set on the admin page.
            self.assertFalse(any(s["editable"] for s in schema.settings(table)), table)

    def test_a_setting_marked_with_its_providers_names_built_ins_of_its_kind(self):
        built = providers.builtin()
        marked = {}
        for section, kind in kinds.SECTIONS.items():
            for s in schema.settings(f"sources.{section}"):
                if "providers" in s:
                    marked[f"{section}.{s['key']}"] = s["providers"]
                    for pid in s["providers"]:
                        self.assertEqual(built[pid].kind, kind, f"{section}.{s['key']}")
                        # The provider lists it among its own settings.
                        self.assertIn(s["key"], built[pid].settings, pid)
        self.assertEqual(marked, {"security.database": ["fail2ban"]})
        # Every setting a built-in adapter declares is a marked setting of its section.
        for pid, spec in built.items():
            if isinstance(spec, providers.Adapter):
                for key in spec.settings:
                    self.assertIn(pid, marked[f"{spec.kind}.{key}"], pid)

    def test_every_provider_names_its_variables(self):
        by_provider: dict[str, list[str]] = {}
        # The weather's key is read by no provider: optional, under the secret its section names.
        weather = [e for e in schema.credentials() if "provider" not in e]
        self.assertEqual([e["name"] for e in weather], ["KW_WEATHER_API_KEY"])
        self.assertEqual((weather[0]["secret"], weather[0]["field"]), ("weather", "api_key"))
        self.assertIs(weather[0]["required"], False)
        self.assertEqual(schema.setting("sources.weather", "secret")["default"], "weather")
        for e in schema.credentials():
            if "provider" not in e:
                continue
            self.assertEqual(e["name"], schema.env_name(e["secret"], e["field"]))
            # Each is read under the provider's id unless a section's secret says otherwise.
            self.assertEqual(e["secret"], e["provider"])
            self.assertIn(e["field"], config.CREDENTIAL_FIELDS)
            by_provider.setdefault(e["provider"], []).append(e["field"])
        self.assertEqual(
            by_provider,
            {p: list(s.credentials) for p, s in providers.builtin().items() if s.credentials},
        )


class TemplatesAgreeTest(unittest.TestCase):
    def test_config_example_sets_every_key_and_no_other(self):
        given = example_keys()
        described = {t["table"]: {s["key"] for s in t["settings"]} for t in S["tables"]}
        for table, keys in described.items():
            self.assertEqual(given.get(table, set()), keys, table)
        self.assertEqual(set(given) - set(described), set())

    def test_the_image_takes_the_two_packages_and_the_page_alone(self):
        # Everything else stays out of the build context, a top-level telemetry/ among it.
        with open(os.path.join(ROOT, ".dockerignore"), encoding="utf-8") as fh:
            rules = [ln.strip() for ln in fh if ln.strip() and not ln.startswith("#")]
        self.assertEqual(rules[0], "*")
        self.assertEqual(
            sorted(r[1:] for r in rules if r.startswith("!")), ["collector", "server", "web"]
        )

    def test_env_example_lists_every_variable_and_no_other(self):
        with open(os.path.join(ROOT, ".env.example"), encoding="utf-8") as fh:
            lines = fh.read().splitlines()
        names = [m.group(1) for line in lines if (m := re.match(r"^([A-Z0-9_]+)=", line))]
        self.assertEqual(names, [e["name"] for e in S["env"]])
        # Each has a comment above it that says what its values may be.
        for e in S["env"]:
            at = next(i for i, line in enumerate(lines) if line.startswith(e["name"] + "="))
            block = []
            for line in reversed(lines[:at]):
                if not line.startswith("#") and not re.match(r"^[A-Z0-9_]+=", line):
                    break
                block.append(line)
            self.assertTrue(any("Possible values:" in line for line in block), e["name"])

    def test_compose_passes_each_credential_by_name_and_mounts_each_path(self):
        text = compose_text()
        self.assertNotIn("env_file", text)
        self.assertNotIn("secrets.json", text)
        blocks = services(text)
        self.assertEqual(sorted(blocks), sorted(SERVICES))
        collector = blocks["collector"]
        environment = collector.split("    environment:\n", 1)[1].split("    volumes:\n", 1)[0]
        passed = re.findall(r"^      (KW_[A-Z0-9_]+): \$\{\1:-\}$", environment, re.M)
        # The collector's own variables (KW_ANALYTICS), then the credentials.
        own = [e["name"] for e in S["env"] if e["scope"] == "collector"]
        self.assertEqual(passed, own + [e["name"] for e in schema.credentials()])
        entries = [
            ln for ln in environment.splitlines() if ln.strip() and not ln.strip().startswith("#")
        ]
        self.assertEqual(
            len(entries), len(passed), "the environment names its own variables and credentials"
        )
        for name, block in blocks.items():
            found = mounts(block)
            paths = [
                e
                for e in S["env"]
                if e["scope"] == "path" and name in e.get("services", ["collector"])
            ]
            self.assertEqual(sorted(found), sorted(e["name"] for e in paths), name)
            for e in paths:
                m = found[e["name"]]
                self.assertEqual(m["target"], e["mount"], f"{name}: {e['name']}")
                self.assertEqual(m["required"], e["required"], f"{name}: {e['name']}")
                if not e["required"]:
                    self.assertEqual(m["default"], e["default"], f"{name}: {e['name']}")

    def test_the_folders_written_in_are_volumes_the_image_gives_to_its_account(self):
        # KW_OUT, KW_VAR and KW_SERVER_VAR default to volumes of the project, in the short syntax
        # so that a path in .env still makes a bind; the image makes each folder, owned by uid
        # 10001, so that a new volume starts owned by that account and no install step needs root.
        # Every other path is a bind that a missing source stops, and its default always exists.
        text = compose_text()
        declared = re.findall(r"^  ([a-z-]+):$", text.split("\nvolumes:\n", 1)[1], re.M)
        with open(os.path.join(ROOT, "Dockerfile"), encoding="utf-8") as fh:
            dockerfile = fh.read()
        made = re.search(r"install -d -o 10001 -g 10001 -m 0755 ([^\n]+)", dockerfile)
        self.assertIsNotNone(made, "the image makes the folders, owned by uid 10001")
        self.assertLess(made.start(), dockerfile.index("\nUSER 10001:10001"))
        volumes = set()
        for name, block in services(text).items():
            for variable, m in mounts(block).items():
                where = f"{name}: {variable}"
                if m["short"]:
                    self.assertIn(m["default"], declared, where)
                    self.assertIn(m["target"], made.group(1).split(), where)
                    volumes.add(variable)
                else:
                    self.assertTrue(m["create_host_path_false"], where)
                    default = m["default"]
                    self.assertTrue(
                        default == "/dev/null" or os.path.isdir(os.path.join(ROOT, default)), where
                    )
        self.assertEqual(volumes, {"KW_OUT", "KW_VAR", "KW_SERVER_VAR"})
        self.assertEqual(sorted(declared), ["out", "server", "var"])
        # The templates leave each optional path empty, so that a new install takes the default.
        with open(os.path.join(ROOT, ".env.example"), encoding="utf-8") as fh:
            example = fh.read()
        for variable in ("KW_OUT", "KW_VAR", "KW_SERVER_VAR", "KW_BACKUP_LOG", "KW_DATA_DISK"):
            self.assertIn(f"\n{variable}=\n", example)

    def test_the_weather_is_off_in_the_templates_and_its_key_reaches_the_collector_alone(self):
        # The weather sends the location out, so the example leaves its table commented, and
        # .env.example leaves its optional key empty.
        with open(os.path.join(ROOT, "config.example.toml"), encoding="utf-8") as fh:
            example = fh.read()
        self.assertIn("\n# [sources.weather]\n", example)
        self.assertNotIn("weather", tomllib.loads(example).get("sources", {}))
        self.assertIn("lightning", example_keys()["display"])
        self.assertIn("seasons", example_keys()["display"])
        with open(os.path.join(ROOT, ".env.example"), encoding="utf-8") as fh:
            self.assertIn("\nKW_WEATHER_API_KEY=\n", fh.read())
        blocks = services(compose_text())
        self.assertIn("      KW_WEATHER_API_KEY: ${KW_WEATHER_API_KEY:-}\n", blocks["collector"])
        self.assertNotIn("KW_WEATHER_API_KEY", blocks["server"])

    def test_both_services_run_the_published_image_and_can_build_it(self):
        # One image for both, at the release KW_VERSION names, and build: . for a checkout.
        version = next(e for e in S["env"] if e["name"] == "KW_VERSION")
        self.assertEqual(version["scope"], "image")
        self.assertEqual(sorted(version["services"]), sorted(SERVICES))
        line = "    image: ghcr.io/knightwatcher-io/knightwatcher:${KW_VERSION:-latest}"
        self.assertEqual(version["default"], "latest")
        for name, block in services(compose_text()).items():
            lines = block.splitlines()
            self.assertIn(line, lines, name)
            self.assertIn("    build: .", lines, name)
            self.assertEqual(sum(ln.startswith("    image:") for ln in lines), 1, name)

    def test_the_server_gets_the_admin_password_and_its_names_alone_from_env(self):
        server = services(compose_text())["server"]
        environment = server.split("    environment:\n", 1)[1].split("    ports:\n", 1)[0]
        entries = [
            ln for ln in environment.splitlines() if ln.strip() and not ln.strip().startswith("#")
        ]
        self.assertEqual(
            entries,
            [
                "      KW_ADMIN_PASSWORD: ${KW_ADMIN_PASSWORD:-}",
                "      KW_SERVER_HOSTS: ${KW_SERVER_HOSTS:-}",
            ],
        )
        named = set(re.findall(r"\$\{(KW_[A-Z0-9_]+)", server))
        mine = {e["name"] for e in S["env"] if "server" in e.get("services", ["collector"])}
        self.assertEqual(named, mine)
        self.assertNotIn("credential", {e["scope"] for e in S["env"] if e["name"] in named})
        # The admin password reaches the server and nothing else.
        password = next(e for e in S["env"] if e["name"] == "KW_ADMIN_PASSWORD")
        self.assertEqual(password["services"], ["server"])
        self.assertEqual(password["scope"], "server")
        self.assertNotIn("KW_ADMIN_PASSWORD", services(compose_text())["collector"])
        ports = server.split("    ports:\n", 1)[1].split("    volumes:\n", 1)[0]
        # Required, so that where the walls are published is chosen, never every address by
        # default.
        self.assertIn("${KW_SERVER_ADDRESS:?", ports)
        address = schema.SCHEMA["env"][[e["name"] for e in S["env"]].index("KW_SERVER_ADDRESS")]
        self.assertIs(address["required"], True)
        port = schema.SCHEMA["env"][[e["name"] for e in S["env"]].index("KW_SERVER_PORT")]
        self.assertIn("${KW_SERVER_PORT:-" + port["default"] + "}:8080", ports)
        for line in (
            "read_only: true",
            "cap_drop: [ALL]",
            "no-new-privileges:true",
            '"10001:10001"',
        ):
            self.assertIn(line, server)
        self.assertNotIn("network_mode", server)
        self.assertNotIn("/proc", server)
        out = mounts(server)["KW_OUT"]
        self.assertTrue(out["target"] == "/out" and out["read_only"], "the output is read-only")
        config = re.search(
            r"source: \./config\.toml\n\s+target: /etc/knightwatcher/config\.toml\n"
            r"\s+read_only: true",
            server,
        )
        self.assertIsNotNone(
            config, "config.toml is mounted read-only, for the admin page's checks"
        )

    def test_the_collector_reads_the_servers_folder_read_only(self):
        collector = services(compose_text())["collector"]
        mount = mounts(collector)["KW_SERVER_VAR"]
        self.assertTrue(mount["read_only"], "the server's folder is read-only in the collector")
        server = mounts(services(compose_text())["server"])["KW_SERVER_VAR"]
        self.assertFalse(server["read_only"], "the server writes in its own folder")
        from collector import overlay

        self.assertEqual(os.path.dirname(overlay.DEFAULT_PATH), mount["target"])

    def test_the_providers_folder_is_mounted_read_only_and_never_stops_a_start(self):
        for name, block in services(compose_text()).items():
            mount = re.search(
                r"source: \$\{KW_PROVIDERS:-\./providers\}\n"
                r"\s+target: /etc/knightwatcher/providers\n\s+read_only: true\n"
                r"\s+bind: \{ create_host_path: false \}",
                block,
            )
            self.assertIsNotNone(mount, name)
        # Its default is the repository's own folder, tracked empty, so a checkout has it.
        self.assertTrue(os.path.isfile(os.path.join(ROOT, "providers", ".gitkeep")))
        with open(os.path.join(ROOT, ".gitignore"), encoding="utf-8") as fh:
            ignored = fh.read().splitlines()
        self.assertIn("/providers/*", ignored)
        self.assertIn("!/providers/.gitkeep", ignored)
        # The collector finds it beside config.toml, where compose mounts it.
        spec = schema.setting("collector", "providers_dir")
        self.assertFalse(spec["editable"])
        variable = next(e for e in S["env"] if e["name"] == "KW_PROVIDERS")
        self.assertEqual(
            os.path.join(os.path.dirname("/etc/knightwatcher/config.toml"), spec["default"]),
            variable["mount"],
        )


def compose_text() -> str:
    with open(os.path.join(ROOT, "compose.yaml"), encoding="utf-8") as fh:
        return fh.read()


def mounts(block: str) -> dict[str, dict]:
    """Each mount of a service's text whose source is a KW_ variable, by the variable's name: the
    long syntax (type, source, target, read_only, bind) or the short (source:target[:ro])."""
    volumes = block.split("    volumes:\n", 1)[1]
    out = {}
    short = re.compile(r"^      - \$\{(KW_[A-Z0-9_]+)(:[-?])([^}]*)\}:(/[^:\s]+)(:ro)?$", re.M)
    for m in short.finditer(volumes):
        out[m.group(1)] = {
            "short": True,
            "required": m.group(2) == ":?",
            "default": m.group(3) if m.group(2) == ":-" else None,
            "target": m.group(4),
            "read_only": m.group(5) == ":ro",
            "create_host_path_false": False,
        }
    for entry in re.split(r"\n      - ", volumes):
        source = re.match(r"type: bind\n\s+source: \$\{(KW_[A-Z0-9_]+)(:[-?])([^}]*)\}\n", entry)
        if not source:
            continue
        target = re.search(r"\n\s+target: (\S+)", entry)
        out[source.group(1)] = {
            "short": False,
            "required": source.group(2) == ":?",
            "default": source.group(3) if source.group(2) == ":-" else None,
            "target": target.group(1),
            "read_only": "\n        read_only: true" in entry,
            "create_host_path_false": "bind: { create_host_path: false }" in entry,
        }
    return out


def services(text: str) -> dict[str, str]:
    """The text of each service in compose.yaml, by its name."""
    part = text.split("\nservices:\n", 1)[1]
    # up to the next top-level key, such as volumes:
    part = re.split(r"\n(?=[a-z])", part, maxsplit=1)[0]
    names = re.findall(r"^  ([a-z]+):$", part, re.M)
    out = {}
    for i, name in enumerate(names):
        start = part.index(f"\n  {name}:\n") if i else part.index(f"  {name}:\n")
        end = part.index(f"\n  {names[i + 1]}:\n") if i + 1 < len(names) else len(part)
        out[name] = part[start:end]
    return out


if __name__ == "__main__":
    unittest.main()
