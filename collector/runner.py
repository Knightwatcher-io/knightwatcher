"""One poll: read the sources that are due in parallel, judge the conditions, take the realm's
step, write state.json with the seasons on today (collector/seasons.py).

The seasons go by the date in the collector's timezone, the hemisphere of the weather's latitude,
the household's dates in the bundled server's settings.json, which the realm's keeper reads whether
the realm is on or off, and the first day on watch, from the same settings or the memory file.

Each source is read at its own pace (`every_s`). Between reads its last reading stands: it is
shown and judged again, but it is not observed again, so it raises no events, and its entry in
`sources` keeps the time of the real read. Rain on the way is worked out afresh at every poll from
the weather's wet hours, whether its reading is fresh, the last one again or held, so that it
moves on with the clock.

The realm's step (collector/realm/shop.py) comes after the conditions are judged, from the state
about to be written, when the command line has given the runner a keeper; a runner made in code
with none, as most tests make, writes no `realm` section. The step also applies the admin page's
restore or reset of the realm, from the bundled server's realm-admin.json, before it earns. A step
that fails is logged and leaves the section out: the watch matters more than the purse.
"""

from __future__ import annotations

import copy
import datetime as dt
import json
import logging
import os
import random
import threading
import time
import traceback
import urllib.parse
from collections.abc import Callable

from collector import SCHEMA, contract, seasons, text
from collector.conditions import FIRST_READ, Conditions
from collector.config import Config
from collector.kinds import kind_of
from collector.net import AuthError, SourceError
from collector.sources import Reading, Source, build_sources
from collector.sources.weather import rain_on_the_way, rain_part, spells_of
from collector.store import Memory, atomic_write

log = logging.getLogger("collector")

EVENTS_KEPT = 20
STATE_FILE = "state.json"
# Polls start a few milliseconds late or early, so a source this close to its pace is read now
# rather than a whole interval later.
PACE_SLACK_S = 1.0


def utcnow() -> dt.datetime:
    return dt.datetime.now(dt.UTC)


class _Job:
    def __init__(self, source: Source, now: dt.datetime):
        self.source = source
        self.now = now  # the collector's clock when the read began
        self.started = time.monotonic()
        self.timed_out = False
        self.reading: Reading | None = None
        self.error: BaseException | None = None
        self.thread = threading.Thread(
            target=self._run, args=(now,), name=f"source-{source.name}", daemon=True
        )

    def _run(self, now: dt.datetime) -> None:
        try:
            self.reading = self.source.fetch(now)
        except BaseException as exc:  # noqa: BLE001 - every failure is reported, none escapes
            self.error = exc


def scrub_forms(values: list[str]) -> list[str]:
    """Each secret as written and as a query or a form would carry it, percent-encoded, longest
    first, so that a scrub replaces the whole of each before any part of it."""
    forms = []
    for value in values:
        forms += [value, urllib.parse.quote(value, safe=""), urllib.parse.quote_plus(value)]
    return sorted({f for f in forms if f}, key=len, reverse=True)


class Runner:
    def __init__(
        self,
        config: Config,
        memory: Memory,
        sources: list[Source] | None = None,
        clock: Callable[[], dt.datetime] = utcnow,
    ):
        self.config = config
        self.memory = memory
        self.sources = sources if sources is not None else build_sources(config)
        self.clock = clock
        self.conditions = Conditions(config)
        self._inflight: dict[str, _Job] = {}
        # When each source's last read began, and what that read gave once observed.
        self._read_at: dict[str, dt.datetime] = {}
        self._last: dict[str, tuple[Reading | None, dict]] = {}
        self._last_ok: dict[str, bool] = {}
        # The offset drawn as each source's last read began (Source.jitter_s), added to its pace.
        self._offset: dict[str, float] = {}
        self._rng = random.Random()
        self._secrets = scrub_forms(config.secret_values())
        self.out_path = os.path.join(config.collector["output_dir"], STATE_FILE)
        # The settings in use: the version of admin.json laid over config.toml, when they were
        # taken up, and the problems of the last change looked at (collector/reload.py). Written
        # to the file as `config`.
        self.config_note: dict = {"admin": None, "at": text.iso(clock()), "problems": []}
        # Whether the usage counts are on, {"on": true}, written to the file as `analytics` when
        # the command line sets it (collector/cli.py); left out otherwise.
        self.analytics: dict | None = None
        # The realm's keeper (collector/realm/shop.py), which writes the `realm` section, when
        # the command line sets it; no section otherwise.
        self.realm = None

    # Taking up a change ------------------------------------------------------------------------

    @staticmethod
    def _sameness(source: Source, config: Config) -> str:
        """What a source's reads depend on: its class, and for a source read through a provider
        that provider and the version of its file; its settings and the collector's settings; and
        for the host source the averaging window it keeps samples for."""
        windows = [config.conditions["cpu_hot"]["window_s"]] if source.name == "host" else []
        provider = getattr(source, "identity", None)
        return json.dumps(
            [type(source).__name__, provider, source.settings, config.collector, windows],
            sort_keys=True,
            default=str,
        )

    def reconfigure(self, config: Config, sources: list[Source] | None = None) -> None:
        """Take up a new configuration between polls.

        A source whose reads would be the same keeps its instance, its last reading and any read
        in flight, so that it is not read again early and the host keeps its samples. A source
        that changed, was added or was taken away starts afresh: its last reading is dropped, and
        a read still running for it is left to finish unseen. The conditions keep their state
        (see Conditions.reconfigure), and the interval takes effect from the next poll.
        """
        new = sources if sources is not None else build_sources(config)
        before = {s.name: s for s in self.sources}
        kept: list[Source] = []
        for source in new:
            old = before.get(source.name)
            if old is not None and self._sameness(old, self.config) == self._sameness(
                source, config
            ):
                old.config = config
                kept.append(old)
            else:
                self._forget(source.name)
                kept.append(source)
        for old in before.values():
            if all(old is not s for s in kept):
                self._forget(old.name)
                # Its session, if it holds one, is ended in the background, so that a slow
                # service never holds up the poll; a read still in flight ends it as it finishes.
                threading.Thread(target=old.close, name=f"close-{old.name}", daemon=True).start()
        self.sources = kept
        self.config = config
        self.conditions.reconfigure(config)
        self._secrets = scrub_forms(config.secret_values())

    def close(self) -> None:
        """End what every source holds open, as the collector stops."""
        for source in self.sources:
            try:
                source.close()
            except Exception:
                log.exception("source %s did not close", source.name)

    def _forget(self, name: str) -> None:
        for held in (self._inflight, self._read_at, self._last, self._last_ok, self._offset):
            held.pop(name, None)

    # Errors ------------------------------------------------------------------------------------

    def _scrub(self, message: str) -> str:
        for value in self._secrets:
            message = message.replace(value, "***")
        return text.clip(message, 80)

    def _describe(self, exc: BaseException) -> str:
        if isinstance(exc, SourceError):
            return self._scrub(str(exc))
        return self._scrub(f"internal error ({type(exc).__name__})")

    # Reading -----------------------------------------------------------------------------------

    def _deadline_s(self) -> float:
        # How long a poll waits for its reads, so that a slow source never delays the file past
        # its interval. A read still running then carries on into later polls (see _limit_s).
        return max(1.0, self.config.interval_s * 0.66)

    @staticmethod
    def _every_s(source: Source) -> float:
        return float(source.settings.get("every_s", 0))

    def _limit_s(self, source: Source) -> float:
        """How long one read may run before it counts as timed out.

        The same share of the source's own pace as a poll waits of the interval, so a source
        read every 30 seconds keeps about 20 seconds for a read that tries two addresses in turn
        while the polls run every 10.
        """
        return self._deadline_s() * max(1.0, self._every_s(source) / self.config.interval_s)

    def _due(self, source: Source, now: dt.datetime) -> bool:
        last = self._read_at.get(source.name)
        if last is None:
            return True
        elapsed = (now - last).total_seconds()
        pace = self._every_s(source) + self._offset.get(source.name, 0.0)
        # A clock that went back would otherwise hold the source until it caught up.
        return elapsed < 0 or elapsed + PACE_SLACK_S >= pace

    def _outcome(self, job: _Job, now: dt.datetime) -> tuple[Reading | None, dict]:
        """The reading and status of a read that has finished."""
        name = job.source.name
        at = text.iso(job.now)
        if job.error is None:
            # A read that succeeded may still name what it lacked (Reading.note).
            note = getattr(job.reading, "note", "")
            return job.reading, {"ok": True, "at": at, "error": self._scrub(note) if note else ""}
        message = self._describe(job.error)
        if isinstance(job.error, AuthError):
            until = now + dt.timedelta(seconds=self.config.collector["auth_backoff_s"])
            self.memory.data["backoff"][name] = {
                "until": text.iso(until),
                "at": at,
                "error": message,
            }
            local = until.astimezone(self.config.tz)
            message = f"{message}; paused until {local:%H:%M}"
        elif not isinstance(job.error, SourceError):
            # The traceback is scrubbed of every credential as a state file's error is, since an
            # exception's text may quote what it was given.
            told = "".join(traceback.format_exception(job.error))
            for value in self._secrets:
                told = told.replace(value, "***")
            log.error("source %s failed\n%s", name, told.rstrip())
        return None, {"ok": False, "at": at, "error": message}

    def read_sources(
        self, now: dt.datetime
    ) -> tuple[dict[str, Reading | None], dict[str, dict], set[str]]:
        """Read the sources that are due and return (readings, status, fresh).

        fresh names the sources whose reading comes from a read that finished at this poll.
        Every other source shows its last reading and status again, or nothing while paused.
        """
        readings: dict[str, Reading | None] = {}
        status: dict[str, dict] = {}
        fresh: set[str] = set()
        backoff = self.memory.data["backoff"]
        for source in self.sources:
            name = source.name
            paused = backoff.get(name)
            if paused and text.parse_iso(paused["until"]) > now:
                until = text.parse_iso(paused["until"]).astimezone(self.config.tz)
                status[name] = {
                    "ok": False,
                    "at": paused["at"],
                    "error": f"{paused['error']}; paused until {until:%H:%M}",
                }
                readings[name] = None
                continue
            backoff.pop(name, None)
            if name not in self._inflight and self._due(source, now):
                job = _Job(source, now)
                self._inflight[name] = job
                self._read_at[name] = now
                # Drawn afresh at each read, so installs started together drift apart.
                jitter = source.jitter_s
                self._offset[name] = self._rng.uniform(0.0, jitter) if jitter > 0 else 0.0
                job.thread.start()

        # Wait for every read in flight, including one started at an earlier poll, but not for
        # one already given up on: a hung read would otherwise hold up every poll.
        deadline = time.monotonic() + self._deadline_s()
        for job in list(self._inflight.values()):
            if not job.timed_out:
                job.thread.join(max(0.0, deadline - time.monotonic()))

        for source in self.sources:
            name = source.name
            if name in status:
                continue
            job = self._inflight.get(name)
            if job is not None and not job.thread.is_alive():
                del self._inflight[name]
                if not job.timed_out:
                    readings[name], status[name] = self._outcome(job, now)
                    fresh.add(name)
                    continue
                # A read that ran past its limit is dropped, and the source is read again at its
                # own pace, counted from when that read began.
            elif job is not None and time.monotonic() - job.started > self._limit_s(source):
                error = "previous read still running" if job.timed_out else "timed out"
                job.timed_out = True
                self._last[name] = (None, {"ok": False, "at": text.iso(job.now), "error": error})
            last = self._last.get(name)
            if last is None:
                # Only a first read that is still within its limit gets here.
                at = text.iso(job.now if job is not None else now)
                last = (None, {"ok": False, "at": at, "error": FIRST_READ})
            readings[name], status[name] = last[0], dict(last[1])
        return readings, status, fresh

    # Events ------------------------------------------------------------------------------------

    def observe(self, readings, status, now, fresh: set[str] | None = None) -> list[dict]:
        """Turn fresh readings into events. A reused reading was observed when it was read."""
        found = []
        for source in self.sources:
            reading = readings.get(source.name)
            if reading is None or (fresh is not None and source.name not in fresh):
                continue
            try:
                found += source.observe(reading, self.memory.source(source.name), now)
            except Exception as exc:
                log.error("source %s could not be observed", source.name, exc_info=exc)
                readings[source.name] = None
                status[source.name] = {
                    "ok": False,
                    "at": text.iso(now),
                    "error": self._describe(exc),
                }
        events = self.memory.data["events"]
        for e in found:
            self.memory.data["seq"] += 1
            event = {
                "seq": self.memory.data["seq"],
                "type": e["type"],
                "at": text.iso(now),
                "count": max(1, int(e.get("count", 1))),
                "text": "" if e["type"] == "ad_blocked" else text.event_text(e.get("text", "")),
            }
            parts = self._event_parts(e)
            if parts:
                event["parts"] = parts
            events.append(event)
        del events[:-EVENTS_KEPT]
        return found

    @staticmethod
    def _event_parts(e: dict) -> dict | None:
        """The parts of an event's caption, cleaned and capped as the caption is.

        A part that is empty once cleaned is left out, and so are all of them when one the type
        always has is missing; the page then words the event from `text`.
        """
        names = contract.EVENT_PARTS.get(e["type"])
        given = e.get("parts")
        if names is None or not isinstance(given, dict):
            return None
        need, may = names
        parts = {}
        for name in sorted(need | may):
            value = text.event_text(given[name]) if given.get(name) is not None else ""
            if value:
                parts[name] = value
        return parts if need <= set(parts) else None

    def _hold(self, readings: dict[str, Reading | None], now: dt.datetime) -> None:
        """Give each source with no reading the one it holds, if any (Source.held): after its
        fresh readings are observed, so a held reading is never observed, and with its status
        left saying why there is no fresh one."""
        for source in self.sources:
            if readings.get(source.name) is not None:
                continue
            kept = self.memory.data["sources"].get(source.name)
            held = source.held(kept if isinstance(kept, dict) else {}, now)
            if held is not None:
                readings[source.name] = held

    # The file ----------------------------------------------------------------------------------

    def quiet_parts(self, readings) -> list[dict]:
        """The parts the quiet line is made of, in order, each value formatted as the line has it:
        all quiet, rain on the way, the readings of [[sources.json]] in config.toml's order, the
        last backup, the containers up and the queries blocked. The order is also the order the
        parts are kept in when the line runs out of room.

        A part is here whenever its reading is, whether or not the line had room for it: a page
        that words the parts itself does its own fitting.
        """
        parts: list[dict] = [{"k": "quiet"}]
        weather = readings.get("weather")
        if weather is not None and weather.facts is not None:
            rain = rain_part(weather.facts.get("rain"), self.config.tz)
            if rain is not None:
                parts.append(rain)
        for source in self.sources:
            if kind_of(source.name) != "check" or not source.settings.get("show"):
                continue
            reading = readings.get(source.name)
            shown = reading.data.get("shown") if reading is not None else None
            if shown:
                parts.append({"k": "reading", "text": shown})
        backup = readings.get("backup")
        if backup is not None and backup.facts["last_ok"]:
            when = text.parse_iso(backup.facts["last_ok"]).astimezone(self.config.tz)
            parts.append({"k": "backup", "at": f"{when:%H:%M}"})
        containers = readings.get("containers")
        if containers is not None:
            parts.append({"k": "up", "n": f"{containers.facts['running']}"})
        adblock = readings.get("adblock")
        if adblock is not None:
            n = adblock.facts["blocked_today"]
            parts.append({"k": "ads", "n": text.count(n), "short": text.short_count(n)})
        return parts

    def quiet_line(self, readings) -> str:
        return self.quiet_line_of(self.quiet_parts(readings))

    @staticmethod
    def quiet_line_of(parts: list[dict]) -> str:
        """The quiet line in the collector's own words, from its parts."""
        words: list[str] = []
        for part in parts:
            k = part["k"]
            if k == "quiet":
                words.append("ALL QUIET")
            elif k in contract.RAIN_KINDS:
                words.append(f"{k.upper()} {part['at']}")
            elif k == "reading":
                words.append(part["text"])
            elif k == "up":
                words.append(f"{part['n']} up")
            elif k == "backup":
                words.append(f"backup {part['at']}")
            elif k == "ads":
                # The longest wording that fits; a busy network's count is shortened before it
                # is dropped.
                for word in (
                    f"{part['n']} ads blocked",
                    f"{part['short']} ads blocked",
                    f"{part['short']} blocked",
                ):
                    if len(text.SEP.join([*words, word])) <= text.QUIET_LINE_MAX:
                        words.append(word)
                        break
        return text.join_fitting(words, text.QUIET_LINE_MAX)

    def seasons_on(self, now: dt.datetime) -> list[dict]:
        """The seasons on today, by the date in the collector's timezone. The household's dates
        need the realm's keeper, which knows the bundled server's folder: with none, or no such
        folder, there are none, and the anniversary follows the collector's own record."""
        tz = self.config.tz
        today = now.astimezone(tz).date()
        shared = self.realm.shared.read() if self.realm is not None else None
        dates = seasons.household_dates(shared)
        # Kept from the first poll, whatever the household says.
        kept = self.memory.first_day(today, tz)
        latitude = self.config.latitude
        south = latitude is not None and latitude < 0
        return seasons.on(today, south=south, own=dates.own, first_day=dates.since or kept)

    def cycle(self) -> dict:
        now = self.clock()
        readings, status, fresh = self.read_sources(now)
        self.observe(readings, status, now, fresh)
        for name in fresh:
            self._last[name] = (readings[name], status[name])
        self._hold(readings, now)
        weather = readings.get("weather")
        if weather is not None and weather.facts is not None:
            at, wet = weather.facts.get("at"), weather.data.get("wet", [])
            weather.facts["rain"] = rain_on_the_way(at, wet, now, self.config.tz)
            weather.facts["spells"] = spells_of(at, wet, now, self.config.tz)
        conditions = self.conditions.evaluate(readings, now, fresh, status)

        security = readings.get("security")
        if security is not None:
            security.facts["attack"] = self.conditions.active("attack")

        facts = {}
        for section in contract.FACT_SECTIONS:
            reading = readings.get(section)
            facts[section] = reading.facts if reading is not None else None
        # Judged by the conditions from each device's source, as security.attack is.
        facts["devices"] = self.conditions.devices()
        quiet_parts = self.quiet_parts(readings)

        state = {
            "schema": SCHEMA,
            "generated_at": text.iso(now),
            "interval_s": int(self.config.interval_s),
            "conditions": conditions,
            "quiet_line": self.quiet_line_of(quiet_parts),
            # What the quiet line is made of, for a page that words it in a world's terms.
            "quiet_parts": quiet_parts,
            "events": list(self.memory.data["events"]),
            "facts": facts,
            "seasons": self.seasons_on(now),
            "sources": {s.name: status[s.name] for s in self.sources},
            # The settings screen's household defaults, as the settings in use set them.
            "defaults": copy.deepcopy(self.config.defaults),
            # The settings in use, for the admin page.
            "config": copy.deepcopy(self.config_note),
        }
        if self.analytics is not None:
            state["analytics"] = dict(self.analytics)
        if self.realm is not None:
            try:
                state["realm"] = self.realm.step(state, now, self.config)
            except Exception:
                log.exception("the realm's step failed")
        problems = contract.validate(state)
        for problem in problems:
            log.error("state breaks the contract: %s", problem)

        self._log_changes(status)
        atomic_write(self.out_path, json.dumps(state, ensure_ascii=False, indent=1).encode("utf-8"))
        self.memory.save()
        return state

    def _log_changes(self, status: dict) -> None:
        for name, s in status.items():
            if self._last_ok.get(name) != s["ok"]:
                if s["ok"]:
                    log.info("source %s ok", name)
                else:
                    log.warning("source %s not ok: %s", name, s["error"])
            self._last_ok[name] = s["ok"]
