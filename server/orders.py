"""The owner's orders from a wall: what POST /api/realm/buy takes, kept in orders.json in the
server's own folder until the collector answers them.

A wall's Shop tab posts {"id": "<32 hex>", "buy": "<pack>/<id>"}; the server adds when it took it
and keeps the order in memory and in orders.json, written whole by a temporary name and a rename,
in the form collector/orders.py holds (its parse() and dump(), which both sides use). The server
checks the order's form alone, never the price, the purse or whether the item is sold: the
collector, which reads the file at each poll, decides and answers in state.json's realm.orders.

Anyone on the LAN can post, so the file stays small: an order is dropped once state.json answers
its id, or once it is collector/orders.py's MAX_AGE_S old, both looked at with each new order and
each time the server serves state.json while an order waits; and while MAX_ORDERS wait, a new one
is refused. The same id posted again while it waits is taken once.
"""

from __future__ import annotations

import datetime as dt
import json
import logging
import os
import stat
import threading
from collections.abc import Callable
from typing import Any

from collector import orders as shared
from collector.store import atomic_write

FILE = shared.FILE
# The longest body a post may have: {"id": "<32 hex>", "buy": "<long name>"} with room for spaces.
MAX_BODY = 256
# The most of state.json read to find the answers; the server serves no larger one.
MAX_STATE = 4 * 1024 * 1024
TOO_MANY = "Too many orders waiting"
_AT = "%Y-%m-%dT%H:%M:%SZ"

log = logging.getLogger("server")


def _utcnow() -> dt.datetime:
    return dt.datetime.now(dt.UTC)


def answered_ids(state: bytes) -> set[str]:
    """The order ids state.json's realm.orders answers, or none when it holds no such list."""
    try:
        raw = json.loads(state.decode("utf-8"))
    except (UnicodeDecodeError, ValueError, RecursionError):
        return set()
    realm = raw.get("realm") if isinstance(raw, dict) else None
    answers = realm.get("orders") if isinstance(realm, dict) else None
    if not isinstance(answers, list):
        return set()
    return {a["id"] for a in answers if isinstance(a, dict) and shared.is_id(a.get("id"))}


def _read_state(out: str) -> bytes | None:
    """state.json from the collector's folder, a regular file not through a link, or None."""
    try:
        fd = os.open(os.path.join(out, "state.json"), os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
    except OSError:
        return None
    try:
        info = os.fstat(fd)
        if not stat.S_ISREG(info.st_mode) or info.st_size > MAX_STATE:
            return None
        with os.fdopen(fd, "rb", closefd=False) as fh:
            return fh.read(MAX_STATE + 1)
    finally:
        os.close(fd)


class Orders:
    """The orders waiting, read from the file at start, kept in memory and written on each change.

    out is the collector's output folder, where state.json says which orders are answered. add()
    and seen_state() may be called from several threads at once.
    """

    def __init__(self, folder: str, out: str, clock: Callable[[], dt.datetime] = _utcnow):
        self.path = os.path.join(folder, FILE)
        self.out = out
        self.clock = clock
        self._lock = threading.Lock()
        self._orders = self._load()

    def _load(self) -> list[dict[str, str]]:
        try:
            with open(self.path, "rb") as fh:
                found, problems = shared.parse(fh.read(shared.MAX_FILE + 1))
        except FileNotFoundError:
            return []
        except OSError as exc:
            log.warning("orders: %s cannot be read (%s); starting with none", self.path, exc)
            return []
        for problem in problems:
            log.warning("orders: %s: %s", FILE, problem)
        return found[-shared.MAX_ORDERS :]

    def waiting(self) -> list[dict[str, str]]:
        with self._lock:
            return [dict(o) for o in self._orders]

    def _keep(self, answered: set[str]) -> bool:
        """Drops the orders answered and those MAX_AGE_S old; whether any went. Lock held."""
        now = self.clock()
        kept = []
        for order in self._orders:
            at = dt.datetime.strptime(order["at"], _AT).replace(tzinfo=dt.UTC)
            if order["id"] in answered or (now - at).total_seconds() >= shared.MAX_AGE_S:
                continue
            kept.append(order)
        changed = len(kept) != len(self._orders)
        self._orders = kept
        return changed

    def _write(self) -> None:
        # Group-readable, as the other stores are; the collector reads it as the same uid.
        atomic_write(self.path, shared.dump(self._orders), mode=0o640)

    def add(self, order_id: str, item: str) -> bool:
        """Takes an order the caller has checked the form of: False, and nothing kept, while
        MAX_ORDERS wait. Raises OSError when the file cannot be written, keeping nothing."""
        state = _read_state(self.out)
        answered = answered_ids(state) if state is not None else set()
        with self._lock:
            changed = self._keep(answered)
            if any(o["id"] == order_id for o in self._orders):
                taken = True
            elif len(self._orders) >= shared.MAX_ORDERS:
                taken = False
            else:
                at = self.clock().astimezone(dt.UTC).strftime(_AT)
                before = self._orders
                self._orders = [*before, {"id": order_id, "buy": item, "at": at}]
                try:
                    self._write()
                except OSError:
                    self._orders = before
                    raise
                log.info("order taken: %s for %s", order_id, item)
                return True
            if changed:
                self._write_quietly()
            return taken

    def seen_state(self, state: bytes) -> None:
        """Drops what the state file just served answers, and what has waited too long. Does
        nothing, and reads nothing, while no order waits."""
        with self._lock:
            if not self._orders:
                return
        answered = answered_ids(state)
        with self._lock:
            if self._keep(answered):
                self._write_quietly()

    def _write_quietly(self) -> None:
        try:
            self._write()
        except OSError as exc:
            log.warning("orders: cannot write %s: %s", self.path, exc.strerror)


def problem(body: Any) -> str | None:
    """What makes a post's body one the server does not take, in the words its answer gives."""
    if not isinstance(body, dict) or set(body) != {"id", "buy"}:
        return 'send {"id": ..., "buy": ...}: an order\'s id and the long name of the item'
    if not shared.is_id(body["id"]):
        return "id is not 32 lowercase hexadecimal characters"
    if not shared.is_item(body["buy"]):
        return f'buy is not a long name, "<pack>/<id>", of at most {shared.BUY_MAX} characters'
    return None
