"""The owner's orders from a wall: orders.json, which the bundled server writes and the collector
reads.

A wall's Shop tab posts an order to the bundled server's POST /api/realm/buy, and the server
appends it to one file in its own folder, by a temporary name and a rename:

    {"v": 1, "orders": [
      {"id": "6f1c0b9e2d4a47e88a3e1c5d7b9f0a12", "buy": "kw.medieval/birdcage",
       "at": "2026-12-21T09:12:31Z"}
    ]}

Each order is an id of 32 lowercase hexadecimal characters drawn by the page, the long name of the
item wanted, "<pack>/<id>", of at most 80 characters, and when the server took it. The server does
not check the price, the purse or whether the item exists: the collector, which mounts that folder
read-only, reads the file at each poll it has changed, applies each order whose id it has not
answered yet, oldest first, and answers in state.json's realm.orders (collector/realm/shop.py,
docs/state.md). The server drops an order once state.json answers it, or once it is MAX_AGE_S old,
so the file stays small. Both sides read and write the file with parse() and dump(), so the two
always agree on what it holds. docs/collector.md describes the collector's side.
"""

from __future__ import annotations

import json
import re
from collections.abc import Iterable, Mapping
from typing import Any

from collector.config import LONG_NAME

FILE = "orders.json"
VERSION = 1
# An order's id: 32 lowercase hexadecimal characters.
ID = re.compile(r"[0-9a-f]{32}")
# The longest long name an order may name.
BUY_MAX = 80
# The most orders waiting at once; the server answers 503 to one more.
MAX_ORDERS = 16
# An order the collector has not answered is dropped after this long.
MAX_AGE_S = 600
# The most of the file that is read: MAX_ORDERS orders take far less.
MAX_FILE = 8 * 1024
_TS = re.compile(r"\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z")


def is_id(value: Any) -> bool:
    return isinstance(value, str) and bool(ID.fullmatch(value))


def is_item(value: Any) -> bool:
    """A long name an order may name: "<pack>/<id>", of at most BUY_MAX characters."""
    return isinstance(value, str) and len(value) <= BUY_MAX and bool(LONG_NAME.fullmatch(value))


def order_problem(order: Any) -> str | None:
    """What makes an order one the file cannot hold, or None."""
    if not isinstance(order, Mapping) or set(order) != {"id", "buy", "at"}:
        return "not an object of id, buy and at"
    if not is_id(order["id"]):
        return "id is not 32 lowercase hexadecimal characters"
    if not is_item(order["buy"]):
        return f"buy is not a long name of at most {BUY_MAX} characters"
    if not (isinstance(order["at"], str) and _TS.fullmatch(order["at"])):
        return "at is not a UTC timestamp"
    return None


def parse(data: bytes) -> tuple[list[dict[str, str]], list[str]]:
    """The orders of a file, oldest first, and a problem for each part that cannot be used.

    An order that is not of its form, or whose id comes again, is left out and the rest kept; a
    file that is not JSON, not an object or not version 1 holds none.
    """
    if len(data) > MAX_FILE:
        return [], [f"larger than {MAX_FILE} bytes, so no order is read"]
    try:
        raw = json.loads(data.decode("utf-8"))
    except (ValueError, RecursionError):
        return [], ["not JSON, so no order is read"]
    if (
        not isinstance(raw, dict)
        or raw.get("v") != VERSION
        or not isinstance(raw.get("orders"), list)
    ):
        return [], [f"not version {VERSION} with a list of orders, so no order is read"]
    out: list[dict[str, str]] = []
    problems: list[str] = []
    seen: set[str] = set()
    for i, order in enumerate(raw["orders"]):
        why = order_problem(order)
        if why is None and order["id"] in seen:
            why = "its id comes again"
        if why:
            problems.append(f"orders[{i}]: {why}")
            continue
        seen.add(order["id"])
        out.append({"id": order["id"], "buy": order["buy"], "at": order["at"]})
    out.sort(key=lambda o: o["at"])
    return out, problems


def dump(orders: Iterable[Mapping[str, str]]) -> bytes:
    """The bytes of a file holding the orders given, as they are given."""
    body = {"v": VERSION, "orders": [{k: o[k] for k in ("id", "buy", "at")} for o in orders]}
    return (json.dumps(body, ensure_ascii=False) + "\n").encode("utf-8")
