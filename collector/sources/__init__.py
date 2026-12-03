"""Sources: one module per thing the collector reads, and KindSource for the sections read through
a kind and a provider (collector/kinds/, collector/providers/), and for each entry of a list such
as [[sources.imports]], the source "imports:<name>", or [[sources.json]], "json:<name>".

Every source follows the interface of `Source`. The runner calls `fetch` in a worker thread with
a deadline, and `observe` afterwards in the main thread. A source that raises is marked not ok
for that poll, its facts section becomes null unless it holds a reading (Source.held), and the
others carry on.
"""

from __future__ import annotations

import datetime as dt
from dataclasses import dataclass, field
from typing import Any

from collector.config import Config
from collector.net import AuthError, SourceError

__all__ = [
    "AuthError",
    "KindSource",
    "MissingCredentials",
    "Reading",
    "RefusedProvider",
    "Source",
    "SourceError",
    "build_sources",
]


@dataclass
class Reading:
    """What one fetch found.

    facts: the source's section of `facts` in state.json, or None for a source without one.
    data:  anything else the source needs for its events or the conditions.
    note:  what a read that succeeded still has to say, for its `error` in `sources` beside
           `ok: true`, such as the listed machines a usage source's reply left out; empty for most.
    """

    facts: dict[str, Any] | None
    data: dict[str, Any] = field(default_factory=dict)
    note: str = ""


class Source:
    #: Key in the `sources` section of state.json.
    name: str = ""
    #: Key in the `facts` section, or None when the source has no facts of its own.
    section: str | None = None
    #: Seconds of offset drawn afresh at each read, from 0 to this, and added to every_s before
    #: the next read is due; 0 for most sources.
    jitter_s: float = 0.0

    def __init__(self, settings: dict[str, Any], config: Config):
        self.settings = settings
        self.config = config
        self.timeout = config.collector["http_timeout_s"]

    def fetch(self, now: dt.datetime) -> Reading:
        """Read the source. Runs in a worker thread; raise SourceError on failure."""
        raise NotImplementedError

    def observe(self, reading: Reading, memory: dict, now: dt.datetime) -> list[dict]:
        """Turn a reading into events. Runs in the main thread after a successful fetch.

        memory is this source's persisted dictionary. It is empty on the first start, when the
        source records what is already there and returns no events.

        Each event is a dictionary with `type`, `count` and `text`, and, for a type listed in
        contract.EVENT_PARTS, `parts`: the raw values its caption is made of, by name. The runner
        cleans and caps both as it writes them.
        """
        return []

    def held(self, memory: dict, now: dt.datetime) -> Reading | None:
        """A reading kept from an earlier read, shown while there is no fresh one: while the first
        read runs, after a failed or timed-out read, and while the source is paused. Its status
        still says why there is none. Never observed. None for most sources."""
        return None

    def close(self) -> None:
        """End anything the source holds open, such as a session. Best effort; never raises."""


class MissingCredentials(Source):
    """A source whose credentials the environment lacks, taken up while the collector runs.

    It fails at every read with the variables it lacks, by name, so the state file shows the
    source failing and why, and the rest of the collector carries on.
    """

    def __init__(self, name: str, settings: dict[str, Any], config: Config, variables: list[str]):
        super().__init__(settings, config)
        self.name = name
        self.variables = variables

    def fetch(self, now: dt.datetime) -> Reading:
        raise SourceError(f"{' and '.join(self.variables)} missing")


class RefusedProvider(Source):
    """A section whose `from` names a provider file of the user's own that was left out.

    It fails at every read, pointing at the problems the state file's `config` lists, so the source
    shows as failing and why, and the rest of the collector carries on.
    """

    def __init__(self, name: str, settings: dict[str, Any], config: Config, provider: str):
        super().__init__(settings, config)
        self.name = name
        self.provider = provider

    def fetch(self, now: dt.datetime) -> Reading:
        raise SourceError(f"provider {self.provider} refused; see the settings problems")


class KindSource(Source):
    """A section read through a kind, or an entry of a list of them: its provider fills the kind's
    shape, and the kind makes the reading and the events. What the runner sees is a source like
    any other."""

    def __init__(self, name: str, settings: dict[str, Any], config: Config):
        from collector import kinds, providers

        super().__init__(settings, config)
        self.name = name
        self.kind = kinds.kind_class(kinds.kind_of(name))()
        self.section = self.kind.section
        # The provider, and the settings it is made with: the section's own, or for a check, its
        # entry with the url cut to the address the compiled file's path is appended to.
        self.spec, self.provider_settings = self.kind.provider_spec(
            name, settings, config.providers
        )
        self.allowed = self.kind.allowed(settings)
        self.provider = providers.make(
            self.spec,
            self.provider_settings,
            config.secret(name),
            self.timeout,
            self.allowed,
            config=lambda: self.config,
        )

    @property
    def identity(self) -> str:
        """The provider and the version of its file, for the runner's test of sameness."""
        return f"{self.spec.id}:{self.spec.digest}"

    def fill(self, now: dt.datetime) -> dict:
        """One read of the provider, held to the kind's declaration."""
        from collector.kinds import check_fill

        return check_fill(self.kind.FILL, self.provider.read(now), self.allowed)

    def fetch(self, now: dt.datetime) -> Reading:
        return self.kind.reading(self.fill(now), self.settings, self.config, now)

    def observe(self, reading: Reading, memory: dict, now: dt.datetime) -> list[dict]:
        return self.kind.observe(reading, memory, self.settings, self.config, now)

    def close(self) -> None:
        self.provider.close()


def _variables(problems: list[str]) -> list[str]:
    """The variables named by the problems of Config.missing: ".env: NAME missing (for x)"."""
    return [p.split(": ", 1)[1].split(" ", 1)[0] for p in problems]


def build_sources(config: Config) -> list[Source]:
    from collector.kinds import kind_of, provider_of
    from collector.sources import (
        backup,
        containers,
        devices,
        dns,
        host,
        ssh,
        updates,
        wan,
        weather,
    )

    classes: dict[str, type[Source]] = {
        "host": host.HostSource,
        "containers": containers.ContainersSource,
        "wan": wan.WanSource,
        "dns": dns.DnsSource,
        "backup": backup.BackupSource,
        "updates": updates.UpdatesSource,
        "ssh": ssh.SshSource,
        "weather": weather.WeatherSource,
    }
    built: list[Source] = []
    for name, settings in config.sources.items():
        if name == "pi":
            # The Pi of [sources.pi] is a device, kept in its place among the sources.
            pi = next(t for t in config.devices if t["legacy"])
            built.append(devices.DeviceSource(pi, config))
        elif name in config.missing:
            variables = _variables(config.missing[name])
            built.append(MissingCredentials(name, settings, config, variables))
        elif kind_of(name) and config.providers.is_refused(provider_of(name, settings)):
            built.append(RefusedProvider(name, settings, config, provider_of(name, settings)))
        elif kind_of(name):
            built.append(KindSource(name, settings, config))
        else:
            built.append(classes[name](settings, config))
    built += [devices.DeviceSource(t, config) for t in config.devices if not t["legacy"]]
    return built
