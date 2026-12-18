"""Files: the atomic write of state.json, and the small memory that survives a restart."""

from __future__ import annotations

import contextlib
import datetime as dt
import errno
import fcntl
import json
import os
import stat
import tempfile
from typing import Any

from collector import seasons, text

MEMORY_FILE = "memory.json"
# The usage counts' file in the same folder (collector/heartbeat.py), read for when it was made.
INSTALL_FILE = "install.json"
INSTALL_MAX = 4096
LOCK_FILE = "collector.lock"


def read_small(path: str, limit: int) -> bytes:
    """A regular file of at most limit bytes, opened without following a link and without waiting
    on a pipe. Raises FileNotFoundError when there is none, and OSError when it is a link, not a
    regular file, or larger than limit. For the files the bundled server writes, which the
    collector reads but must not trust: the server is the container a network reaches."""
    fd = os.open(path, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
    try:
        info = os.fstat(fd)
        if not stat.S_ISREG(info.st_mode):
            raise OSError(errno.EINVAL, "not a regular file")
        if info.st_size > limit:
            raise OSError(errno.EFBIG, f"larger than {limit} bytes")
        with os.fdopen(fd, "rb", closefd=False) as fh:
            data = fh.read(limit + 1)
    finally:
        os.close(fd)
    if len(data) > limit:
        raise OSError(errno.EFBIG, f"larger than {limit} bytes")
    return data


def atomic_write(path: str, data: bytes, mode: int = 0o644) -> None:
    """Write to a temporary name in the same folder, then rename into place.

    A reader sees the old file or the new one, never half of either. The mode is set
    explicitly, since a temporary file starts readable by its owner alone and the web server
    reading state.json is usually someone else.
    """
    folder = os.path.dirname(os.path.abspath(path))
    fd, tmp = tempfile.mkstemp(prefix=".tmp-", dir=folder)
    try:
        with os.fdopen(fd, "wb") as fh:
            fh.write(data)
            fh.flush()
            os.fsync(fh.fileno())
        os.chmod(tmp, mode)
        os.replace(tmp, path)
    except BaseException:
        with contextlib.suppress(OSError):
            os.unlink(tmp)
        raise


class Memory:
    """What must survive a restart: the event sequence, recent events, the sources' markers, any
    auth back-off still running and the day the knight first went on watch. Kept as one JSON file
    in the state folder."""

    def __init__(self, folder: str):
        self.folder = folder
        self.path = os.path.join(folder, MEMORY_FILE)
        self.data: dict[str, Any] = {
            "seq": 0,
            "events": [],
            "sources": {},
            "backoff": {},
            "first_day": "",
        }
        self._saved = ""
        self._lock_fd: int | None = None

    def lock(self) -> None:
        """Take the state folder for this process; fail if another collector holds it."""
        fd = os.open(os.path.join(self.folder, LOCK_FILE), os.O_RDWR | os.O_CREAT, 0o644)
        try:
            fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError:
            os.close(fd)
            raise RuntimeError(f"another collector is using {self.folder}") from None
        self._lock_fd = fd

    def load(self) -> None:
        try:
            with open(self.path, encoding="utf-8") as fh:
                loaded = json.load(fh)
        except FileNotFoundError:
            return
        except (OSError, json.JSONDecodeError) as exc:
            raise RuntimeError(f"cannot read {self.path}: {exc}") from None
        if isinstance(loaded, dict):
            for key in self.data:
                if isinstance(loaded.get(key), type(self.data[key])):
                    self.data[key] = loaded[key]
        self._saved = self._dump()

    def source(self, name: str) -> dict:
        return self.data["sources"].setdefault(name, {})

    def first_day(self, today: dt.date, tz: dt.tzinfo) -> dt.date:
        """The day the knight first went on watch, YYYY-MM-DD in the memory file. The first poll
        that finds none keeps it, and it never changes after: today, or the day the usage counts'
        install.json was made when that is earlier, so that an install from before this record
        keeps its true first day. While the clock is plainly not set, nothing is kept."""
        held = seasons.first_day(self.data["first_day"])
        if held is not None:
            return held
        if today < seasons.FIRST_DAY_MIN:
            return today
        made = self._installed(tz)
        first = made if made is not None and seasons.FIRST_DAY_MIN <= made < today else today
        self.data["first_day"] = first.isoformat()
        return first

    def _installed(self, tz: dt.tzinfo) -> dt.date | None:
        """The local day the usage counts' install id was made, or None when there is none."""
        try:
            held = json.loads(read_small(os.path.join(self.folder, INSTALL_FILE), INSTALL_MAX))
            return text.parse_iso(held["created"]).astimezone(tz).date()
        except (OSError, ValueError, KeyError, TypeError, AttributeError, OverflowError):
            return None

    def _dump(self) -> str:
        return json.dumps(self.data, sort_keys=True, ensure_ascii=False)

    def save(self) -> None:
        dumped = self._dump()
        if dumped == self._saved:
            return
        # Group-readable so that an ACL on the folder can let the operator read the file; a
        # mode of 600 would mask every ACL entry out.
        atomic_write(self.path, dumped.encode("utf-8"), mode=0o640)
        self._saved = dumped
