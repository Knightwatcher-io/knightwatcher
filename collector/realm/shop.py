"""The realm at each poll of the loop: earning, the owner's orders, the knight's shopping and
placing, the realm file's writes, and the `realm` section of state.json (docs/state.md).

At each poll, with the realm on:

1. earn.step pays the wage and the bounties for what the poll saw (collector/realm/earn.py), and
   bestiary.step takes in the creatures met and the milestones earned
   (collector/realm/bestiary.py), and diary.step writes both and the faults up in the day's page
   and the night's (collector/realm/diary.py). A day that has closed goes to the chronicle
   (collector/realm/chronicle.py);
2. each order of the bundled server's orders.json not answered yet is applied, oldest first
   (collector/orders.py), and answered: bought, short, owned, unknown or open. An item the owner
   buys goes to the stores;
3. the knight's placements the owner has taken over are dropped, their items to the stores
   (collector/realm/place.py);
4. the knight shops, unless everything is open, the household's `knight_shops` is off or a
   condition at warning or critical is active: it buys the head of the wish list once the purse
   covers it, at most one item a poll, and places it in the world in use, or puts it in the stores.

The wish list is every item the shop sells (collector/realm/catalogue.py) that is not owned and not
struck (the shared settings' `wishes.off`): first those of `wishes.order`, in that order, then the
rest by price, then by long name. A name in either list that the shop does not sell is skipped.

The rates are the household's: the shared settings' `economy` (settings.json in the bundled server's
folder), over config.toml's [economy], over the schema's page defaults, so the collector earns at
the rates the Economy tab shows. A value of settings.json that config.toml's own checks would refuse
is dropped, key by key, as the page drops it. settings.json is read again only when it changes.

With the realm off ([realm] enabled = false) nothing is earned, bought or written, and an order is
answered `off`, in state.json alone. What is owned, where the knight placed it and the trophies stay
in the section, from the realm file, which is read again only when it changes; a file that cannot be
used is left where it is, and the section says nothing of any of them. With everything open ([realm]
open = true) earning and the milestones go on, the knight does not shop, and an order is answered
`open`. The realm file is written at most once a minute while only wages and counts accrue, and at
once after a purchase, an order answered, a placement dropped, a creature met for the first time, a
trophy earned and the local day's turn, which also writes the day's copy; and on a clean stop
(close()). A crash loses at most a minute of wages and counts.

At the day's turn the chronicle is written first and the realm file after it, so a stop between the
two closes the same day again at the next start, and the chronicle replaces it. While the chronicle
cannot be written, or is from a newer version, the closed days wait in the realm file's diary, and
each write of the realm file tries again.

Only the loop earns. With once (the command line's --once) the section is written from the file as
it stands: nothing is earned, bought, answered or written.
"""

from __future__ import annotations

import contextlib
import copy
import datetime as dt
import json
import logging
import os
from collections.abc import Mapping, Sequence
from dataclasses import dataclass, field
from typing import Any

from collector import orders as orders_mod
from collector import schema, text
from collector.config import check_defaults
from collector.kinds import kind_of
from collector.realm import bestiary, chronicle, earn, place
from collector.realm import catalogue as catalogue_mod
from collector.realm import diary as diary_mod
from collector.realm import file as realm_file
from collector.store import atomic_write, read_small

log = logging.getLogger("collector")

SETTINGS_FILE = "settings.json"
SETTINGS_MAX = 256 * 1024
# The shared settings' wish list: at most so many names moved up, and so many struck.
ORDER_MAX = 64
OFF_MAX = 128
# The answers state.json carries, newest first.
ANSWERS_SHOWN = 8
# The realm file is written at least this often while wages accrue.
WRITE_EVERY_S = 60
# Every [economy] setting with the page's own default: the rates, the preset and knight_shops.
PAGE_DEFAULTS: dict[str, Any] = {s["key"]: s["page_default"] for s in schema.settings("economy")}
DAMAGED = "The realm file is damaged; the collector sets it aside when it runs."


# The household -------------------------------------------------------------------------------


@dataclass(frozen=True)
class Household:
    """What the shared settings say that the realm uses."""

    economy: dict[str, Any] = field(default_factory=dict)
    order: tuple[str, ...] = ()
    off: tuple[str, ...] = ()
    keep: dict[str, Any] = field(default_factory=dict)
    world: str | None = None
    quiet: tuple[str, ...] | None = None


def _names(value: Any, most: int) -> tuple[str, ...]:
    if not isinstance(value, list):
        return ()
    out = list(dict.fromkeys(d for d in value if realm_file.is_long(d)))
    return tuple(out[:most])


def household(raw: Any) -> Household:
    """The parts of a parsed settings.json the realm reads, each value the config's own checks
    refuse left out."""
    if not isinstance(raw, dict) or raw.get("v") != 1:
        return Household()
    economy = {}
    given = raw.get("economy")
    if isinstance(given, dict):
        for key, value in given.items():
            if not check_defaults({"economy": {key: value}}):
                economy[key] = value
    wishes = raw.get("wishes") if isinstance(raw.get("wishes"), dict) else {}
    keep = raw.get("keep") if isinstance(raw.get("keep"), dict) else {}
    look = raw.get("look") if isinstance(raw.get("look"), dict) else {}
    world = look.get("world")
    if world is not None and check_defaults({"look": {"world": world}}):
        world = None
    quiet = raw.get("quiet") if isinstance(raw.get("quiet"), dict) else {}
    scenes = quiet.get("scenes")
    if scenes is not None and check_defaults({"quiet": {"scenes": scenes}}):
        scenes = None
    return Household(
        economy=economy,
        order=_names(wishes.get("order"), ORDER_MAX),
        off=_names(wishes.get("off"), OFF_MAX),
        keep={w: e for w, e in keep.items() if isinstance(e, dict)},
        world=world,
        quiet=tuple(scenes) if scenes is not None else None,
    )


def rates(config_economy: Mapping[str, Any], shared: Mapping[str, Any]) -> dict[str, Any]:
    """The rates in use: the shared settings' over config.toml's over the page's own defaults."""
    return {**PAGE_DEFAULTS, **config_economy, **shared}


# The bestiary's sources ----------------------------------------------------------------------


# The condition that meets each of four creatures, and the source that raises it.
RAISED_BY = {
    "disk_full": "host",
    "container_unhealthy": "containers",
    "attack": "security",
    "wan_down": "wan",
}
# The two conditions of level critical.
CRITICAL = ("attack", "wan_down")


def raisers(config: Any, cid: str) -> list[str]:
    """The sources in use that could raise a condition of RAISED_BY, itself or as a check of
    [[sources.json]] that borrows it. The host raises disk_full only with a disk to watch."""
    on = config.sources
    name = RAISED_BY[cid]
    own = [name] if name in on and (cid != "disk_full" or on[name]["disks"]) else []
    return own + [
        check
        for check, settings in on.items()
        if kind_of(check) == "check" and settings["test"] and settings["as"] == cid
    ]


def reach(config: Any) -> dict[str, bool]:
    """Whether a source in use could bring each milestone (docs/state.md, realm.bestiary)."""
    on = config.sources
    can = {cid: bool(raisers(config, cid)) for cid in RAISED_BY}
    crates = any(kind_of(name) == "imports" for name in on)
    return {
        "goblin.1": "security" in on,
        "stream.1": "streams" in on,
        "rats.1": can["disk_full"],
        "ghost.1": can["container_unhealthy"],
        "troll.1": can["attack"],
        "crow.1": can["wan_down"],
        "goblin.100": "security" in on,
        "flies.1m": "adblock" in on,
        "crates.1000": crates,
        "backups.500": "backup" in on,
        "backups.year": "backup" in on,
        "watch.100": True,
        "calm.month": any(can[cid] for cid in CRITICAL),
    }


def look_from_state(state: Mapping[str, Any], poll: earn.Poll, config: Any) -> bestiary.Look:
    """What the bestiary takes from the state the collector is about to write, beside the Poll."""
    facts, sources = state.get("facts") or {}, state.get("sources") or {}
    watching = [name for cid in CRITICAL for name in raisers(config, cid)]
    return bestiary.Look(
        at=poll.at,
        day=poll.day,
        interval_s=poll.interval_s,
        conditions=poll.conditions,
        events=poll.events,
        streams=poll.streams,
        blocked=(facts.get("adblock") or {}).get("blocked_today"),
        last_ok=(facts.get("backup") or {}).get("last_ok"),
        able=any((sources.get(name) or {}).get("ok") is True for name in watching),
    )


# The diary's look ----------------------------------------------------------------------------


def look_for_diary(
    before: Mapping[str, Any], after: Mapping[str, Any], poll: earn.Poll, config: Any
) -> diary_mod.Look:
    """What the diary takes from a poll: the realm before it and after its earning and bestiary."""
    seen, crowns = earn.counted(before, after)
    flies = bestiary.flies(after.get("bestiary")) - bestiary.flies(before.get("bestiary"))
    night = config.conditions["night"]
    return diary_mod.Look(
        at=poll.at,
        day=poll.day,
        interval_s=poll.interval_s,
        tz=config.tz,
        night=(night["start"], night["end"]),
        conditions=poll.conditions,
        tally={
            "goblins": seen.get("goblin", 0),
            "flies": flies,
            "crates": seen.get("crate", 0),
            "backups": seen.get("backup", 0),
            "streams": seen.get("stream", 0),
            "crowns": crowns,
        },
        started=poll.started,
    )


# The shop ------------------------------------------------------------------------------------


def owned_items(realm: Mapping[str, Any]) -> list[str]:
    return [o["item"] for o in realm.get("owned", ())]


def wish_list(
    prices: Mapping[str, int], owned: Sequence[str], order: Sequence[str], off: Sequence[str]
) -> list[str]:
    """The items the knight would buy, in the order it would buy them."""
    skip = set(owned) | set(off)
    first = [d for d in dict.fromkeys(order) if d in prices and d not in skip]
    rest = sorted(
        (d for d in prices if d not in skip and d not in first), key=lambda d: (prices[d], d)
    )
    return first + rest


def buy(
    realm: Mapping[str, Any], item: str, price: int, by: str, at: dt.datetime
) -> dict[str, Any]:
    """The realm after buying item: the price out of the purse, the item owned. The caller has
    checked that the purse covers it and that it is not owned."""
    out = dict(realm)
    purse = realm["purse"]
    out["purse"] = {**purse, "crowns": purse["crowns"] - price}
    out["owned"] = [*realm.get("owned", ()), {"item": item, "at": text.iso(at), "by": by}]
    return out


def answer(
    realm: Mapping[str, Any], item: str, prices: Mapping[str, int], is_open: bool, at: dt.datetime
) -> tuple[dict[str, Any], str]:
    """The realm after an order for item from the owner, and the result (docs/state.md,
    realm.orders). The realm off is the caller's: its orders never reach a realm."""
    if is_open:
        return dict(realm), "open"
    if item in owned_items(realm):
        return dict(realm), "owned"
    if item not in prices:
        return dict(realm), "unknown"
    if realm["purse"]["crowns"] < prices[item]:
        return dict(realm), "short"
    return buy(realm, item, prices[item], "owner", at), "bought"


def answered(realm: Mapping[str, Any], oid: str, result: str, at: dt.datetime) -> dict[str, Any]:
    """The realm with an order's answer kept, newest first, the last ANSWERED_MAX of them."""
    out = dict(realm)
    entry = {"id": oid, "result": result, "at": text.iso(at)}
    out["answered"] = [entry, *realm.get("answered", ())][: realm_file.ANSWERED_MAX]
    return out


def ledger_rate(n: int) -> str:
    """The ledger's rate: +14/h up to +999/h, then +1k/h to +99k/h."""
    return f"+{n}/h" if n < 1000 else f"+{n // 1000}k/h"


def whole_rate(hourly: float) -> int:
    """The hourly wage in whole crowns, a half rounded up."""
    return int(hourly + 0.5)


def section(
    realm: Mapping[str, Any],
    is_open: bool,
    r: Mapping[str, Any],
    conditions: Sequence[Mapping[str, Any]],
    devices: int,
    prices: Mapping[str, int],
    order: Sequence[str],
    off: Sequence[str],
    problem: str | None,
    book: Mapping[str, Any],
    reached: Mapping[str, bool],
    admin: dict[str, Any] | None = None,
    report: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """The `realm` section of state.json for a realm in use, with book its bestiary and report
    the night's, None when there is none to give."""
    purse = realm["purse"]["crowns"]
    rate = whole_rate(earn.hourly(r, conditions, devices))
    shops = not is_open and r.get("knight_shops", True)
    wishes = wish_list(prices, owned_items(realm), order, off) if shops else []
    today = realm.get("today") or {}
    crowns = today.get("crowns") or {}
    renown = realm.get("renown") or {"days": 0, "fixes": 0}
    return {
        "on": True,
        "open": is_open,
        "purse": purse,
        "earned": realm.get("earned", 0),
        "rate": rate,
        "ledger": {"total": text.short_count(purse), "rate": ledger_rate(rate)},
        "renown": {"score": earn.renown(realm), "days": renown["days"], "fixes": renown["fixes"]},
        **kept(realm),
        "wish": {"item": wishes[0], "price": prices[wishes[0]]} if wishes else None,
        "today": {"crowns": sum(crowns.values()), "wages": crowns.get("wage", 0)},
        "orders": [
            {"id": a["id"], "result": a["result"]}
            for a in realm.get("answered", ())[:ANSWERS_SHOWN]
        ],
        "admin": copy.deepcopy(admin),
        "problem": problem,
        "bestiary": bestiary.shown(book, reached),
        "report": report,
        "today_tally": diary_mod.tally(realm.get("diary")),
    }


def kept(realm: Mapping[str, Any]) -> dict[str, Any]:
    """What of a realm the walls draw, on or off: the items owned, when and by whom each was
    bought, the knight's placements and the trophies."""
    return {
        "owned": owned_items(realm),
        "bought": [{k: o[k] for k in ("item", "at", "by")} for o in realm.get("owned", ())],
        "knight": copy.deepcopy(realm.get("knight", {})),
        "trophies": bestiary.trophies(realm.get("bestiary")),
    }


# The keeper ----------------------------------------------------------------------------------


def _signature(path: str | None) -> tuple | None:
    if not path:
        return None
    try:
        st = os.stat(path)
    except OSError:
        return None
    return (st.st_ino, st.st_size, st.st_mtime_ns)


class Keeper:
    """The realm across the polls of one run: its file, the household's settings and the orders.

    state_dir holds realm.json, out_dir its copy for the admin page's download, and server_dir the
    bundled server's folder, where settings.json and orders.json are read; None when there is no
    bundled server, and then config.toml and the page's defaults rule and no order comes.
    """

    def __init__(
        self,
        state_dir: str,
        out_dir: str,
        server_dir: str | None,
        catalogue: catalogue_mod.Catalogue | None = None,
        once: bool = False,
    ):
        self.state_dir = state_dir
        self.out_dir = out_dir
        self.server_dir = server_dir
        if catalogue is None:
            # the shipped packs and the downloaded ones the walls load, read once at the start
            catalogue, said = catalogue_mod.read(downloaded=os.path.join(out_dir, "packs"))
            for line in said:
                log.warning("realm: pack %s", line)
        self.catalogue = catalogue
        self.once = once
        self.realm: dict[str, Any] | None = None
        self.problem: str | None = None
        # The realm file's signature while it is from a newer version and left alone.
        self._frozen: tuple | None = None
        self._started = True
        self._saved_at: dt.datetime | None = None
        self._dirty = False
        self._household = Household()
        self._settings_seen: tuple | None = ("never",)
        self._orders: list[dict[str, Any]] = []
        self._orders_seen: tuple | None = ("never",)
        # The orders answered `off`, newest first, while the realm is off; in memory alone. Their
        # ids are kept for the run, so an order answered off is never bought once it is on again.
        self._off: list[dict[str, str]] = []
        self._off_ids: set[str] = set()
        # What the realm file holds that the walls draw with the realm off, kept() of it, or {}
        # for a file that cannot be used, read again only when the file changes.
        self._kept: dict[str, Any] = {}
        self._kept_seen: tuple | None = ("never",)
        self._inputs: str | None = None
        # What was last said of the chronicle in the log, so that a fault is told once.
        self._chronicle_said: str | None = None
        # The admin page's last action (realm-admin.json) and the answer to it, for realm.admin;
        # the ids refused, so that one is answered once and not tried at every poll.
        self._admin_seen: tuple | None = ("never",)
        self._admin_action: dict[str, Any] | None = None
        self.admin_answer: dict[str, Any] | None = None
        self._admin_refused: set[str] = set()

    # Files -------------------------------------------------------------------------------------

    @property
    def path(self) -> str:
        return os.path.join(self.state_dir, realm_file.FILE)

    def _server(self, name: str) -> str | None:
        return os.path.join(self.server_dir, name) if self.server_dir else None

    def _read_household(self) -> Household:
        path = self._server(SETTINGS_FILE)
        seen = _signature(path)
        if seen != self._settings_seen:
            self._settings_seen = seen
            raw = None
            if path and seen is not None:
                try:
                    raw = json.loads(read_small(path, SETTINGS_MAX))
                except (OSError, ValueError, RecursionError) as exc:
                    log.warning("realm: %s not read: %s", SETTINGS_FILE, exc)
            self._household = household(raw)
        return self._household

    def _read_orders(self) -> list[dict[str, Any]]:
        path = self._server(orders_mod.FILE)
        seen = _signature(path)
        if seen != self._orders_seen:
            self._orders_seen = seen
            self._orders = []
            if path and seen is not None:
                try:
                    found, problems = orders_mod.parse(read_small(path, orders_mod.MAX_FILE))
                except OSError as exc:
                    found, problems = [], [f"not read: {exc.strerror}"]
                for problem in problems:
                    log.warning("realm: %s: %s", orders_mod.FILE, problem)
                self._orders = found
        return self._orders

    def _load(self, now: dt.datetime) -> None:
        if self.once:
            realm, how, said = realm_file.read(self.path, now)
            if how == "missing":
                realm = realm_file.empty(now)
            self.realm = realm
            self.problem = {"ok": None, "missing": None, "newer": realm_file.NEWER}.get(
                how, DAMAGED
            )
            return
        realm, problem, said = realm_file.load(self.state_dir, now)
        for line in said:
            log.warning("realm: %s", line)
        self.realm, self.problem = realm, problem
        self._frozen = _signature(self.path) if realm is None else None
        self._started = True
        self._saved_at = None
        self._dirty = realm is not None
        if realm is not None:
            self._copy_chronicle(now)

    def _load_answer(self) -> None:
        """The answer to the last admin action the realm file says was applied, after a load."""
        applied = (self.realm or {}).get("admin")
        if applied and (self.admin_answer is None or self.admin_answer["id"] != applied):
            self.admin_answer = {"id": applied, "ok": True}

    def _save(self, now: dt.datetime, day_turned: bool = False) -> bool:
        if self.realm is None or self.once:
            return False
        data = realm_file.dump(self.realm)
        try:
            atomic_write(self.path, data, 0o640)
            if day_turned:
                atomic_write(os.path.join(self.state_dir, realm_file.YESTERDAY), data, 0o640)
            atomic_write(os.path.join(self.out_dir, realm_file.FILE), data, 0o644)
        except OSError as exc:
            log.warning("realm: cannot write %s: %s", realm_file.FILE, exc.strerror)
            return False
        self._saved_at = now
        self._dirty = False
        return True

    # The chronicle -----------------------------------------------------------------------------

    def _say_chronicle(self, line: str) -> None:
        if line != self._chronicle_said:
            self._chronicle_said = line
            log.warning("realm: %s", line)

    def _read_chronicle(self, now: dt.datetime) -> tuple[dict[str, Any] | None, str]:
        book, how, said = chronicle.load(self.state_dir, now)
        for line in said:
            self._say_chronicle(line)
        return book, how

    def _copy_chronicle(self, now: dt.datetime) -> None:
        """Makes the output folder's copy what the state folder holds, at a start: the copy is
        otherwise written once a day, and one of a chronicle that is gone would be served on."""
        copy_ = os.path.join(self.out_dir, chronicle.FILE)
        try:
            book, how = self._read_chronicle(now)
            if book is not None:
                atomic_write(copy_, chronicle.dump(book), 0o644)
            elif how == "missing":
                with contextlib.suppress(FileNotFoundError):
                    os.unlink(copy_)
        except OSError as exc:
            self._say_chronicle(f"cannot copy {chronicle.FILE}: {exc.strerror}")

    def _close_days(self, realm: dict[str, Any], now: dt.datetime, tz: dt.tzinfo) -> bool:
        """Puts the diary's closed days in the chronicle, and says whether it did. They leave the
        realm in memory, and the caller writes the realm file next."""
        try:
            book, how = self._read_chronicle(now)
            if how == "newer":
                return False
            for day in realm["diary"]["closed"]:
                book = chronicle.add(book, day, tz)
            data = chronicle.dump(book)
            atomic_write(os.path.join(self.state_dir, chronicle.FILE), data, 0o640)
            atomic_write(os.path.join(self.out_dir, chronicle.FILE), data, 0o644)
        except OSError as exc:
            self._say_chronicle(f"cannot write {chronicle.FILE}: {exc.strerror}")
            return False
        except Exception:
            log.exception("realm: the chronicle's step failed")
            return False
        self._chronicle_said = None
        realm["diary"] = {k: v for k, v in realm["diary"].items() if k != "closed"}
        return True

    def _new_chronicle(self) -> None:
        """Sets the chronicle aside as chronicle.previous.json, for a reset. With none there the
        one set aside before stays."""
        with contextlib.suppress(FileNotFoundError):
            os.replace(
                os.path.join(self.state_dir, chronicle.FILE),
                os.path.join(self.state_dir, chronicle.PREVIOUS),
            )
        with contextlib.suppress(FileNotFoundError):
            os.unlink(os.path.join(self.out_dir, chronicle.FILE))

    # The admin page's restore and reset --------------------------------------------------------

    def _read_admin(self) -> dict[str, Any] | None:
        path = self._server(realm_file.ADMIN_FILE)
        seen = _signature(path)
        if seen != self._admin_seen:
            self._admin_seen = seen
            self._admin_action = None
            if path and seen is not None:
                try:
                    action, why = realm_file.admin_parse(read_small(path, realm_file.ADMIN_MAX))
                except OSError as exc:
                    action, why = None, f"not read: {exc.strerror}"
                if why:
                    log.warning("realm: %s: %s", realm_file.ADMIN_FILE, why)
                self._admin_action = action
        return self._admin_action

    def _refuse(self, oid: str, reason: str) -> None:
        self._admin_refused.add(oid)
        self.admin_answer = {"id": oid, "ok": False, "reason": reason[:200]}
        log.warning("realm: admin action %s refused: %s", oid, reason)

    def _apply_admin(self, now: dt.datetime) -> None:
        """Applies the admin page's action once: the file as it stands copied to
        realm.previous.json, then the restored realm, or an empty one, written with `admin` set to
        the action's id. Applied over a file of a newer version too, which the action replaces."""
        action = self._read_admin()
        if action is None:
            return
        oid = action["id"]
        if oid in self._admin_refused or (self.realm or {}).get("admin") == oid:
            return
        if action["do"] == "restore":
            problems = realm_file.check(action["realm"])
            if problems:
                self._refuse(oid, "the realm file was refused: " + "; ".join(problems))
                return
            new, _, _ = realm_file.parse(realm_file.dump(action["realm"]), now)
            # The chronicle stays as it is, and so does the day it is waiting for: a day the file
            # brought would take the place of one lived since.
            new.pop("diary", None)
            if self.realm is not None and "diary" in self.realm:
                new["diary"] = self.realm["diary"]
        else:
            new = realm_file.empty(now)
        # The orders this install has answered stay answered, so none is applied twice.
        kept = list(new.get("answered", ()))
        ids = {e["id"] for e in kept}
        kept += [e for e in (self.realm or {}).get("answered", ()) if e["id"] not in ids]
        new["answered"] = sorted(kept, key=lambda e: e["at"], reverse=True)[
            : realm_file.ANSWERED_MAX
        ]
        new["admin"] = oid
        try:
            with open(self.path, "rb") as fh:
                before = fh.read()
        except FileNotFoundError:
            before = None
        except OSError as exc:
            self._refuse(oid, f"the realm file could not be read to keep a copy: {exc.strerror}")
            return
        try:
            if before is not None:
                atomic_write(os.path.join(self.state_dir, realm_file.PREVIOUS), before, 0o640)
        except OSError as exc:
            self._refuse(oid, f"{realm_file.PREVIOUS} could not be written: {exc.strerror}")
            return
        if action["do"] == "reset":
            # Before the realm file, which says the reset is done: a stop between the two does the
            # rest at the next start.
            try:
                self._new_chronicle()
            except OSError as exc:
                self._refuse(oid, f"{chronicle.FILE} could not be set aside: {exc.strerror}")
                return
        self.realm, self.problem, self._frozen = new, None, None
        if not self._save(now):
            self._refuse(oid, f"{realm_file.FILE} could not be written")
            return
        # The next poll pays no wage for the time before and no fix for the old faults.
        self._started = True
        self.admin_answer = {"id": oid, "ok": True}
        log.info(
            "realm: %s from the admin page applied (%s); the file before is in %s",
            action["do"],
            oid,
            realm_file.PREVIOUS if before is not None else "no file, there was none",
        )

    def close(self, now: dt.datetime) -> None:
        """Writes the realm file as the collector stops, if anything is not written yet."""
        if self._dirty:
            self._save(now)

    # The poll ----------------------------------------------------------------------------------

    def _answer_off(self, now: dt.datetime) -> None:
        for order in self._read_orders():
            if order["id"] not in self._off_ids:
                self._off_ids.add(order["id"])
                self._off.insert(0, {"id": order["id"], "result": "off"})
                log.info("realm: order %s for %s answered off", order["id"], order["buy"])
        del self._off[realm_file.ANSWERED_MAX :]

    def _read_kept(self, now: dt.datetime) -> dict[str, Any]:
        """What is owned, where the knight placed it and the trophies, for the section with the
        realm off. The file is read and mended in memory alone: nothing is written or set aside."""
        seen = _signature(self.path)
        if seen != self._kept_seen:
            self._kept_seen = seen
            realm, how, said = realm_file.read(self.path, now)
            self._kept = {} if realm is None else kept(realm)
            if how not in ("ok", "missing"):
                log.warning(
                    "realm: off, and the realm file is %s (%s); left as it is, and the walls "
                    "draw nothing bought or earned",
                    how,
                    "; ".join(said),
                )
        return copy.deepcopy(self._kept)

    def _say_inputs(self, poll: earn.Poll) -> None:
        """A line in the log when what the wage and the bounties follow changes, for a replay of
        the day (tools/realm-sim.py --replay)."""
        conds = ",".join(f"{c.get('id')}:{c.get('level')}" for c in poll.conditions) or "-"
        streams = "-" if poll.streams is None else str(poll.streams)
        now = f"conditions={conds} devices={poll.devices} streams={streams}"
        if now != self._inputs:
            self._inputs = now
            log.info("realm: watching %s", now)
        seen = [
            f"{e.get('type')} {max(1, int(e.get('count', 1)))}"
            for e in poll.events
            if e.get("type") in earn.EVENT_EARNERS
        ]
        if seen:
            log.info("realm: events %s", ", ".join(seen))

    def step(self, state: Mapping[str, Any], now: dt.datetime, config: Any) -> dict[str, Any]:
        """The `realm` section for the state about to be written, after this poll's earning,
        orders and shopping. state is the document the runner has built, conditions and events
        included; config the settings in use."""
        switches = config.realm
        if not switches["enabled"]:
            if self.realm is not None:
                self.close(now)
                self.realm, self.problem, self._frozen = None, None, None
            if not self.once:
                self._answer_off(now)
            out: dict[str, Any] = {"on": False, **self._read_kept(now)}
            if self._off:
                out["orders"] = self._off[:ANSWERS_SHOWN]
            return out
        self._off = []
        is_open = bool(switches["open"])
        if self.realm is None and (self._frozen is None or self._frozen != _signature(self.path)):
            self._load(now)
            self._load_answer()
        if not self.once:
            self._apply_admin(now)
        if self.realm is None or (self.once and self.problem == DAMAGED):
            return {
                "on": True,
                "open": is_open,
                "problem": self.problem,
                "admin": copy.deepcopy(self.admin_answer),
            }

        home = self._read_household()
        r = rates(config.defaults.get("economy", {}), home.economy)
        conditions = state.get("conditions") or ()
        facts = state.get("facts") or {}
        devices = len(((facts.get("devices") or {}).get("list")) or ())
        prices = self.catalogue.prices
        if not self.once:
            self._earn(state, now, config, home, r, prices, is_open)
        return section(
            self.realm,
            is_open,
            r,
            conditions,
            devices,
            prices,
            home.order,
            home.off,
            self.problem,
            # none yet in a file of 0.7.0 that --once shows as it stands
            self.realm.get("bestiary") or bestiary.start(now),
            reach(config),
            self.admin_answer,
            diary_mod.report(self.realm.get("diary"), now) if switches["report"] else None,
        )

    def _earn(self, state, now, config, home: Household, r, prices, is_open: bool) -> None:
        realm = self.realm
        assert realm is not None
        day = now.astimezone(config.tz).strftime("%Y-%m-%d")
        before = (realm.get("today") or {}).get("day")
        was = realm
        poll = earn.poll_from_state(state, now, day, started=self._started)
        self._started = False
        self._say_inputs(poll)
        realm, _pay = earn.step(realm, poll, r)
        turned = before is not None and realm["today"]["day"] != before
        if turned:
            log.info("realm: a new day, %s; renown %d", day, earn.renown(realm))
        changed = self._keep_bestiary(realm, state, poll, config)
        changed = self._keep_diary(realm, was, poll, config) or changed

        # The owner's orders, oldest first, each once.
        done = {a["id"] for a in realm.get("answered", ())} | self._off_ids
        for order in self._read_orders():
            if order["id"] in done:
                continue
            realm, result = answer(realm, order["buy"], prices, is_open, now)
            realm = answered(realm, order["id"], result, now)
            done.add(order["id"])
            changed = True
            log.info("realm: order %s for %s: %s", order["id"], order["buy"], result)

        # The knight's placements the owner took over go to the stores.
        knight = copy.deepcopy(realm.get("knight", {}))
        for world, placements in list(knight.items()):
            for scene, name, item in place.taken(placements, home.keep.get(world)):
                del placements[scene][name]
                if not placements[scene]:
                    del placements[scene]
                changed = True
                log.info("realm: %s in %s %s taken by the owner; to the stores", item, scene, name)
            if not placements:
                del knight[world]
        realm["knight"] = knight

        # The knight's shopping.
        if not is_open and r.get("knight_shops", True) and not earn.alert(poll.conditions):
            wishes = wish_list(prices, owned_items(realm), home.order, home.off)
            if wishes and realm["purse"]["crowns"] >= prices[wishes[0]]:
                item = wishes[0]
                realm = buy(realm, item, prices[item], "knight", now)
                changed = True
                world_name = home.world or config.defaults.get("look", {}).get("world")
                world_name = world_name or catalogue_mod.BASE_WORLD
                where = self._place(realm, world_name, item, home, config)
                if where is None:
                    log.info(
                        "realm: the knight bought %s for %d; to the stores", item, prices[item]
                    )
                else:
                    scene, name = where
                    k = realm["knight"]
                    k.setdefault(world_name, {}).setdefault(scene, {})[name] = item
                    log.info(
                        "realm: the knight bought %s for %d; placed in %s %s",
                        item,
                        prices[item],
                        scene,
                        name,
                    )

        self.realm = realm
        self._dirty = True
        due = self._saved_at is None or abs((now - self._saved_at).total_seconds()) >= WRITE_EVERY_S
        if changed or turned or due:
            # The chronicle first: a day leaves the realm file only once it is there.
            if (realm.get("diary") or {}).get("closed"):
                self._close_days(realm, now, config.tz)
            self._save(now, day_turned=turned)

    def _keep_diary(self, realm: dict[str, Any], was: Mapping[str, Any], poll, config) -> bool:
        """Takes the poll into the realm's diary, was being the realm before it, and says whether a
        day has closed. A fault in it is logged and leaves the diary as it was, as with the
        bestiary."""
        before = realm.get("diary")
        try:
            realm["diary"] = diary_mod.step(before, look_for_diary(was, realm, poll, config))
        except Exception:
            log.exception("realm: the diary's step failed")
            return False
        return before is not None and realm["diary"]["day"] != before["day"]

    def _keep_bestiary(self, realm: dict[str, Any], state, poll: earn.Poll, config) -> bool:
        """Takes the poll into the realm's bestiary, and says whether a first meeting or a trophy
        is to be written at once. A fault in it is logged and leaves the bestiary as it was: the
        purse does not wait for it."""
        try:
            look = look_from_state(state, poll, config)
            book, met, earned = bestiary.step(realm.get("bestiary"), look)
        except Exception:
            log.exception("realm: the bestiary's step failed")
            return False
        realm["bestiary"] = book
        for creature in met:
            log.info("realm: met the %s for the first time", creature)
        for milestone in earned:
            log.info("realm: trophy earned: %s", milestone)
        return bool(met or earned)

    def _place(self, realm, world_name: str, item: str, home: Household, config) -> tuple | None:
        world = self.catalogue.world(world_name)
        dec = self.catalogue.decorations.get(item)
        if world is None or dec is None:
            return None
        rotation = home.quiet
        if rotation is None:
            given = config.defaults.get("quiet", {}).get("scenes")
            rotation = tuple(given) if given else None
        knight = realm.get("knight", {}).get(world_name, {})
        return place.place(world, dec, home.keep.get(world_name), knight, rotation)
