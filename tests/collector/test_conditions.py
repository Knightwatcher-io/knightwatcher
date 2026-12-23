import datetime as dt
import unittest
from typing import ClassVar
from unittest import mock

from collector import conditions, text
from collector.conditions import Conditions
from collector.kinds import streams as streams_source
from collector.sources import Reading
from collector.sources.host import HostSource
from kw_helpers import T0, FakeProc, at, make_config


def host(cpu=10.0, avail=50.0, disks=None, load1=1.0, span=30.0):
    """A host reading whose CPU and available memory are averages over span seconds."""
    facts = {
        "cpu_pct": cpu,
        "load1": load1,
        "cores": 4,
        "mem_pct": 100 - avail,
        "swap_pct": 99.0,
        "disks": disks or [],
    }
    data = {"mem_available_pct": avail, "mem_used_avg": 100 - avail, "span_s": span}
    return Reading(facts, data)


def containers(bad=None):
    bad = bad or {}
    facts = {"total": 5, "running": 5, "unhealthy": [], "restarting": [], "failed": []}
    for name, info in bad.items():
        facts[info["kind"]].append(name)
    return Reading(facts, {"bad": bad})


def security(jail_ban=False, in_window=0, jail="sshd", ip="203.0.113.77"):
    facts = {"bans_24h": 3, "attack": False}
    data = {
        "bans_in_window": in_window,
        "jail_ban": jail_ban,
        "last_ban": {"ip": ip, "jail": jail, "time": T0},
    }
    return Reading(facts, data)


def ssh(*conns):
    """An ssh reading of (address, port) connections."""
    facts = {"count": len(conns), "sources": sorted({a for a, _ in conns})}
    return Reading(facts, {"conns": [[a, p] for a, p in conns]})


A = ("192.0.2.10", 51000)
B = ("198.51.100.7", 51001)
C = ("203.0.113.5", 51002)


def ids(out):
    return [c["id"] for c in out]


class Harness:
    """Feeds a Conditions engine one poll at a time, step seconds apart (10, the default
    interval, unless the test says)."""

    def __init__(self, raw=None, step=10):
        self.c = Conditions(make_config(raw))
        self.t = 0
        self.step = step

    def poll(self, fresh=None, status=None, **readings):
        out = self.c.evaluate(readings, at(self.t), fresh, status)
        self.t += self.step
        return out


class HoldTest(unittest.TestCase):
    """The clearing rule, shown with disk_full, which has no duration of its own."""

    FULL: ClassVar[list] = [{"mount": "/data", "pct": 95.0, "free_gb": 1}]
    ROOMY: ClassVar[list] = [{"mount": "/data", "pct": 50.0, "free_gb": 900}]

    def test_clears_once_the_cause_has_been_absent_for_clear_after_s(self):
        h = Harness()
        self.assertEqual(ids(h.poll(host=host(disks=self.FULL))), ["disk_full"])  # 0 s
        for _ in range(3):  # 10, 20, 30 s: absent since 10 s, held with the last words
            held = h.poll(host=host(disks=self.ROOMY))
            self.assertEqual(ids(held), ["disk_full"])
            self.assertEqual(held[0]["detail"], "/data at 95% · 1 GB free")
        self.assertEqual(ids(h.poll(host=host(disks=self.ROOMY))), [])  # 40 s: 30 s absent

    def test_clear_after_s_is_in_seconds_whatever_the_interval(self):
        h = Harness({"conditions": {"clear_after_s": 60}}, step=20)
        h.poll(host=host(disks=self.FULL))  # 0 s
        for _ in range(3):  # 20, 40, 60 s
            self.assertEqual(ids(h.poll(host=host(disks=self.ROOMY))), ["disk_full"])
        self.assertEqual(ids(h.poll(host=host(disks=self.ROOMY))), [])  # 80 s: 60 s absent

    def test_zero_clears_at_once(self):
        h = Harness({"conditions": {"clear_after_s": 0}})
        h.poll(host=host(disks=self.FULL))
        self.assertEqual(ids(h.poll(host=host(disks=self.ROOMY))), [])

    def test_returning_cause_during_the_hold_keeps_it_active(self):
        h = Harness()
        first = h.poll(host=host(disks=self.FULL))
        h.poll(host=host(disks=self.ROOMY))
        h.poll(host=host(disks=self.ROOMY))
        again = h.poll(host=host(disks=self.FULL))
        self.assertEqual(again[0]["since"], first[0]["since"])
        # The hold starts again from the next absence.
        for _ in range(3):
            self.assertEqual(ids(h.poll(host=host(disks=self.ROOMY))), ["disk_full"])
        self.assertEqual(ids(h.poll(host=host(disks=self.ROOMY))), [])

    def test_a_failed_source_counts_as_absent(self):
        h = Harness()
        h.poll(host=host(disks=self.FULL))
        for _ in range(3):
            self.assertEqual(ids(h.poll(host=None)), ["disk_full"])
        self.assertEqual(ids(h.poll(host=None)), [])


class ResourceWordsTest(unittest.TestCase):
    """Under strain (cpu_hot) judges the averages the host source works out."""

    def test_cpu_from_the_window_average(self):
        h = Harness()
        self.assertEqual(ids(h.poll(host=host(cpu=84.9))), [])
        out = h.poll(host=host(cpu=99))  # 10 s
        self.assertEqual(ids(out), ["cpu_hot"])
        self.assertEqual(out[0]["level"], "warning")
        self.assertEqual(out[0]["headline"], "HOST CPU 99%")
        # The average covers the last 30 s, so the cause began 30 s before it was raised.
        self.assertEqual(out[0]["since"], "2026-01-15T20:59:40Z")
        self.assertEqual(out[0]["detail"], "99% for 30 s · memory 50% · load 1.0")
        self.assertEqual(
            out[0]["machines"],
            [
                {
                    "name": "Host",
                    "window_s": 30,
                    "cpu": {"pct": 99.0, "threshold": 85.0, "since": "2026-01-15T20:59:40Z"},
                }
            ],
        )
        later = [h.poll(host=host(cpu=97))[0]["detail"] for _ in range(4)]  # 20 .. 50 s
        self.assertEqual(
            later,
            [
                "97% for 40 s · memory 50% · load 1.0",
                "97% for 50 s · memory 50% · load 1.0",
                "97% for 1 min · memory 50% · load 1.0",
                "97% for 1 min · memory 50% · load 1.0",
            ],
        )

    def test_memory_judges_used_memory_not_swap(self):
        h = Harness()
        # Swap is 99 % full in every reading; only MemAvailable matters.
        self.assertEqual(ids(h.poll(host=host(avail=40))), [])
        out = h.poll(host=host(avail=8))
        self.assertEqual(ids(out), ["cpu_hot"])
        self.assertEqual(out[0]["headline"], "HOST MEMORY 92%")
        self.assertEqual(out[0]["detail"], "92% for 30 s · CPU 10% · load 1.0")
        self.assertEqual(
            out[0]["machines"][0]["memory"],
            {"pct": 92.0, "threshold": 90.0, "since": "2026-01-15T20:59:40Z"},
        )
        self.assertNotIn("cpu", out[0]["machines"][0])
        self.assertEqual(
            h.poll(host=host(avail=9))[0]["detail"], "91% for 40 s · CPU 10% · load 1.0"
        )

    def test_both_on_one_machine(self):
        h = Harness({"sources": {"host": {"name": "NAS"}}})
        h.poll(host=host(cpu=97))  # 0 s: CPU first
        out = h.poll(host=host(cpu=97, avail=7))  # 10 s: memory as well
        self.assertEqual(ids(out), ["cpu_hot"])
        self.assertEqual(out[0]["headline"], "NAS UNDER STRAIN")
        self.assertEqual(out[0]["detail"], "CPU 97% and memory 93% for 40 s · load 1.0")
        self.assertEqual(out[0]["since"], "2026-01-15T20:59:30Z")
        machine = out[0]["machines"][0]
        self.assertEqual(list(machine), ["name", "window_s", "cpu", "memory"])
        self.assertEqual(machine["cpu"]["since"], "2026-01-15T20:59:30Z")
        self.assertEqual(machine["memory"]["since"], "2026-01-15T20:59:40Z")

    def test_never_for_zero_seconds(self):
        # An average resting on the short sample after a start still reads at least 1 s.
        h = Harness()
        out = h.poll(host=host(cpu=95, span=0.5))
        self.assertEqual(ids(out), ["cpu_hot"])
        self.assertEqual(out[0]["detail"], "95% for 1 s · memory 50% · load 1.0")

    def test_the_host_named_as_a_device_names_its_place(self):
        raw = {
            "sources": {"host": {"name": "nas"}},
            "device": [
                {"name": "Gate cam", "kind": "camera", "host": "192.0.2.20", "port": 554},
                {"name": "NAS", "kind": "machine", "host": "192.0.2.40", "port": 445},
            ],
        }
        h = Harness(raw)
        out = h.poll(host=host(cpu=99))
        self.assertEqual(out[0]["machines"][0]["device"], 1)
        self.assertEqual(list(out[0]["machines"][0]), ["name", "device", "window_s", "cpu"])


class BandTest(unittest.TestCase):
    """A raised pair stays up while its average is within band of its threshold."""

    def test_memory_hovering_at_the_threshold_stays_raised(self):
        h = Harness()
        used = [91, 88, 86, 89, 91, 87, 85]  # every one 85 or more after the first
        out = [ids(h.poll(host=host(avail=100 - u))) for u in used]
        self.assertEqual(out, [["cpu_hot"]] * len(used))
        since = {h.poll(host=host(avail=13))[0]["since"]}
        self.assertEqual(since, {"2026-01-15T20:59:30Z"})  # the first since, kept throughout

    def test_below_the_band_it_clears_after_clear_after_s(self):
        h = Harness()
        h.poll(host=host(avail=9))  # 0 s: raised at 91 %
        held = [h.poll(host=host(avail=16)) for _ in range(3)]  # 84 %: below 85 from 10 s
        self.assertEqual([ids(o) for o in held], [["cpu_hot"]] * 3)
        # Held with the figure it last had while past the threshold less the band.
        self.assertEqual({o[0]["headline"] for o in held}, {"HOST MEMORY 91%"})
        self.assertEqual(ids(h.poll(host=host(avail=16))), [])  # 40 s: 30 s below

    def test_a_threshold_reached_again_after_clearing_starts_afresh(self):
        h = Harness({"conditions": {"clear_after_s": 0}})
        h.poll(host=host(cpu=90))
        self.assertEqual(ids(h.poll(host=host(cpu=79))), [])
        # 84 is within the band, but nothing is raised, so 85 is needed again.
        self.assertEqual(ids(h.poll(host=host(cpu=84))), [])
        self.assertEqual(h.poll(host=host(cpu=85))[0]["since"], "2026-01-15T21:00:00Z")

    def test_a_band_of_nought_clears_below_the_threshold(self):
        h = Harness({"conditions": {"cpu_hot": {"band": 0}, "clear_after_s": 0}})
        h.poll(host=host(cpu=90))
        self.assertEqual(ids(h.poll(host=host(cpu=84.9))), [])

    def test_each_resource_holds_and_clears_on_its_own(self):
        h = Harness()
        h.poll(host=host(cpu=95, avail=5))  # 0 s: both
        for _ in range(3):  # 10 .. 30 s: CPU idle, memory still short
            out = h.poll(host=host(cpu=10, avail=5))
        self.assertEqual(out[0]["headline"], "UNDER STRAIN")
        out = h.poll(host=host(cpu=10, avail=5))  # 40 s: CPU 30 s below, gone
        self.assertEqual(out[0]["headline"], "HOST MEMORY 95%")
        self.assertEqual(list(out[0]["machines"][0]), ["name", "window_s", "memory"])
        # The entry's since is the earliest pair's still listed.
        self.assertEqual(out[0]["since"], "2026-01-15T20:59:30Z")

    def test_a_failed_read_counts_as_absent_and_the_words_stand(self):
        h = Harness()
        first = h.poll(host=host(cpu=97, avail=39))
        for _ in range(3):
            held = h.poll(host=None)
            self.assertEqual(ids(held), ["cpu_hot"])
            self.assertEqual(
                held[0]["detail"].split(" · ")[1:], first[0]["detail"].split(" · ")[1:]
            )
            self.assertEqual(held[0]["machines"], first[0]["machines"])
        self.assertEqual(ids(h.poll(host=None)), [])

    def test_a_change_taken_up_keeps_each_pair(self):
        h = Harness()
        first = h.poll(host=host(cpu=97))
        h.c.reconfigure(make_config({"sources": {"host": {"name": "Keep"}}}))
        out = h.poll(host=host(cpu=97))
        self.assertEqual(out[0]["since"], first[0]["since"])
        self.assertEqual(out[0]["headline"], "KEEP CPU 97%")
        # A threshold raised past the average lets it go, with the band and the hold.
        h.c.reconfigure(make_config({"conditions": {"cpu_hot": {"pct": 99}}}))
        self.assertEqual(ids(h.poll(host=host(cpu=97))), ["cpu_hot"])  # 97 >= 99 - 5
        h.c.reconfigure(make_config({"conditions": {"cpu_hot": {"pct": 99, "band": 0}}}))
        self.assertEqual(
            [ids(h.poll(host=host(cpu=97))) for _ in range(4)], [["cpu_hot"]] * 3 + [[]]
        )

    def test_left_out_of_the_priority_it_starts_afresh(self):
        h = Harness()
        h.poll(host=host(cpu=97))
        others = [c for c in make_config().conditions["priority"] if c != "cpu_hot"]
        h.c.reconfigure(make_config({"conditions": {"priority": others}}))
        self.assertEqual(h.c.pairs, {})
        h.c.reconfigure(make_config())
        self.assertEqual(h.poll(host=host(cpu=97))[0]["since"], "2026-01-15T20:59:40Z")


class StrainWordsTest(unittest.TestCase):
    """The headline and detail of Under strain for every case the words cover, from the machines
    as the conditions hold them (Conditions._strain)."""

    NOW = at(600)

    def machine(self, name, *pairs, cpu=None, memory=None, load=None):
        """A machine under strain: pairs of (resource, pct, minutes held), in the order raised;
        cpu and memory the figures last read of a resource that is not strained."""
        figures = {"cpu": cpu, "memory": memory}
        held = []
        for i, (res, pct, minutes) in enumerate(pairs):
            figures[res] = pct
            since = self.NOW - dt.timedelta(minutes=minutes)
            held.append((res, conditions.Pair(since, self.order + i, pct, 85.0)))
        self.order += len(pairs)
        return {
            "name": name,
            "device": None,
            "window_s": 30,
            "load": load,
            "figures": figures,
            "pairs": held,
        }

    def setUp(self):
        self.order = 1

    def words(self, *machines):
        return conditions.strain_words(list(machines), self.NOW)

    def test_one_machine_one_resource(self):
        self.assertEqual(
            self.words(self.machine("Server", ("cpu", 97, 2), memory=61, load=14.2)),
            ("SERVER CPU 97%", "97% for 2 min · memory 61% · load 14.2"),
        )
        self.assertEqual(
            self.words(self.machine("NAS", ("memory", 93.4, 12), cpu=41)),
            ("NAS MEMORY 93%", "93% for 12 min · CPU 41%"),
        )
        # Nothing read of the other resource: the detail leaves it out.
        self.assertEqual(
            self.words(self.machine("NAS", ("memory", 93, 12))),
            ("NAS MEMORY 93%", "93% for 12 min"),
        )

    def test_mem_where_memory_would_cut_the_name(self):
        self.assertEqual(
            self.words(self.machine("Buildbox", ("memory", 93, 12), cpu=41)),
            ("BUILDBOX MEM 93%", "93% for 12 min · CPU 41%"),
        )
        # Four characters always fit beside MEMORY, even at 100 %.
        self.assertEqual(
            self.words(self.machine("Host", ("memory", 100, 1)))[0], "HOST MEMORY 100%"
        )
        # Seven always fit beside MEM.
        self.assertEqual(
            self.words(self.machine("Storage", ("memory", 100, 1)))[0], "STORAGE MEM 100%"
        )

    def test_a_name_too_long_even_then_is_cut_and_given_whole(self):
        self.assertEqual(
            self.words(self.machine("Gatehouse server", ("memory", 93, 12), cpu=41)),
            ("GATEHOU… MEM 93%", "Gatehouse server · 93% for 12 min · CPU 41%"),
        )
        self.assertEqual(
            self.words(self.machine("Gatehouse server", ("cpu", 97, 2), memory=61, load=14.2)),
            ("GATEHOU… CPU 97%", "Gatehouse server · 97% for 2 min · memory 61% · load 14.2"),
        )

    def test_both_resources_on_one_machine(self):
        self.assertEqual(
            self.words(self.machine("NAS", ("memory", 93, 12), ("cpu", 97, 3))),
            ("NAS UNDER STRAIN", "memory 93% and CPU 97% for 12 min"),
        )
        # A name that does not fit beside UNDER STRAIN leaves it alone in the headline, and the
        # detail starts with the name.
        self.assertEqual(
            self.words(self.machine("Host", ("cpu", 97, 3), ("memory", 93, 1), load=14.2)),
            ("UNDER STRAIN", "Host CPU 97% and memory 93% for 3 min · load 14.2"),
        )

    def test_several_machines_in_the_order_raised(self):
        self.assertEqual(
            self.words(
                self.machine("NAS", ("memory", 93, 12)),
                self.machine("Server", ("cpu", 97, 3), memory=50, load=2.0),
                self.machine("Buildbox", ("cpu", 91, 1)),
            ),
            ("3 UNDER STRAIN", "NAS memory 93%, Server CPU 97%, Buildbox CPU 91%"),
        )
        self.assertEqual(
            self.words(
                self.machine("NAS", ("memory", 93, 12), ("cpu", 97, 3)),
                self.machine("Server", ("cpu", 97, 3)),
            ),
            ("2 UNDER STRAIN", "NAS memory 93% and CPU 97%, Server CPU 97%"),
        )

    def test_several_whose_names_do_not_fit(self):
        self.assertEqual(
            self.words(
                self.machine("Gatehouse server", ("memory", 93, 12)),
                self.machine("Buildbox", ("cpu", 91, 9)),
                *[self.machine(f"Spare box {i}", ("cpu", 90, 1)) for i in range(4)],
            ),
            ("6 UNDER STRAIN", "Gatehouse server memory 93%, Buildbox CPU 91% +4"),
        )


class Machine:
    """A host whose CPU and memory the test drives second by second, read by the real host
    source on a fake /proc, and judged by the conditions on the fake clock.

    The CPU has 1000 jiffies a second, so a second at p percent adds 10 p busy jiffies.
    """

    def __init__(self, test, raw=None):
        self.proc = FakeProc()
        test.addCleanup(self.proc.cleanup)
        raw = dict(raw or {})
        raw["collector"] = {"proc_root": self.proc.root}
        raw["sources"] = {"host": {}}
        config = make_config(raw)
        self.source = HostSource(config.sources["host"], config)
        self.conditions = Conditions(config)
        self.t = 0.0
        self.busy = 0
        self.idle = 0
        self.avail = 50.0
        self.proc.set_stat(0, 0)
        # The short sample after a start: the machine runs on at its last load for half a second.
        self.load = 0.0
        sleep = mock.patch("collector.sources.host.time.sleep", side_effect=self._half_second)
        sleep.start()
        test.addCleanup(sleep.stop)

    def _half_second(self, seconds):
        self._advance(seconds, self.load)

    def _advance(self, seconds, pct):
        busy = round(pct * 10 * seconds)
        self.busy += busy
        self.idle += round(1000 * seconds) - busy
        self.proc.set_stat(self.busy, self.idle)

    def run(self, seconds, pct=None, avail=None):
        """Run for some seconds at a CPU percentage, with this much memory available."""
        if pct is not None:
            self.load = pct
        if avail is not None:
            self.avail = avail
        self._advance(seconds, self.load)
        self.t += seconds

    def poll(self):
        """Read the host at the current time and judge; return the conditions raised."""
        self.proc.set_meminfo(total_kb=1_000_000, available_kb=round(self.avail * 10_000))
        reading = self.source.fetch(at(self.t))
        self.reading = reading
        return self.conditions.evaluate({"host": reading}, at(self.t))

    def steady(self, polls, step=10, pct=None, avail=None):
        """Poll every step seconds at a steady load; return the ids raised at each poll."""
        out = []
        for _ in range(polls):
            self.run(step, pct, avail)
            out.append(ids(self.poll()))
        return out


class CpuWindowTest(unittest.TestCase):
    def idle_machine(self):
        m = Machine(self)
        m.run(0, pct=2)
        m.poll()
        m.steady(6, pct=2)  # a full window of idle history, at 60 s
        return m

    def test_a_five_second_spike_raises_nothing(self):
        m = self.idle_machine()
        m.run(5, pct=100)
        m.run(5, pct=2)
        raised = [ids(m.poll())]
        raised += m.steady(4, pct=2)
        self.assertEqual(raised, [[]] * 5)

    def test_thirty_seconds_at_99_raises_it_on_the_poll_that_completes_the_window(self):
        m = self.idle_machine()  # at 60 s
        raised = m.steady(3, pct=99)  # 70, 80, 90 s
        self.assertEqual(raised, [[], [], ["cpu_hot"]])
        self.assertEqual(m.reading.facts["cpu_pct"], 99.0)

    def test_the_detail_reads_for_30_s_at_first_and_grows(self):
        m = self.idle_machine()
        m.steady(2, pct=99)
        out = []
        for _ in range(4):
            m.run(10, pct=99)
            out.append(m.poll()[0]["detail"])
        self.assertEqual(
            out,
            [
                "99% for 30 s · memory 50% · load 1.5",
                "99% for 40 s · memory 50% · load 1.5",
                "99% for 50 s · memory 50% · load 1.5",
                "99% for 1 min · memory 50% · load 1.5",
            ],
        )

    def test_a_dip_of_one_sample_does_not_clear_it(self):
        m = self.idle_machine()
        m.steady(3, pct=99)  # raised at 90 s
        # One ten-second sample at 70 %: the window holds (99 + 99 + 70) / 3 = 89.3 %.
        self.assertEqual(m.steady(1, pct=70), [["cpu_hot"]])
        self.assertEqual(m.reading.facts["cpu_pct"], 89.3)
        self.assertEqual(m.steady(3, pct=99), [["cpu_hot"]] * 3)
        held = m.conditions.pairs["host", "cpu"]
        self.assertIsNone(held.absent_since)  # the cause never went away

    def test_it_clears_once_the_average_falls_and_clear_after_s_has_passed(self):
        m = self.idle_machine()
        m.steady(3, pct=99)  # raised at 90 s
        # Idle from 90 s: the averages at 100, 110 and 120 s are 67, 34.7 and 2 %.
        raised = m.steady(6, pct=2)  # 100 .. 150 s
        # Below 80 % (85 less the band) from 100 s, so it is held until 130 s and gone at 130.
        self.assertEqual(raised, [["cpu_hot"]] * 3 + [[]] * 3)

    def test_the_window_comes_from_config(self):
        m = Machine(self, {"conditions": {"cpu_hot": {"window_s": 60}}})
        m.run(0, pct=2)
        m.poll()
        m.steady(12, pct=2)
        self.assertEqual(m.steady(6, pct=99), [[]] * 5 + [["cpu_hot"]])


class MemoryWindowTest(unittest.TestCase):
    def roomy_machine(self):
        m = Machine(self)
        m.run(0, pct=2, avail=50)
        m.poll()
        m.steady(6)
        return m

    def test_a_brief_low_reading_raises_nothing(self):
        m = self.roomy_machine()
        raised = m.steady(1, avail=3) + m.steady(4, avail=50)
        self.assertEqual(raised, [[]] * 5)

    def test_thirty_seconds_low_raises_it_on_the_poll_that_completes_the_window(self):
        m = self.roomy_machine()
        # Samples at 70, 80 and 90 s are low; the 60 s sample leaves the window at 90 s.
        self.assertEqual(m.steady(3, avail=5), [[], [], ["cpu_hot"]])
        self.assertEqual(m.reading.data["mem_used_avg"], 95.0)
        self.assertEqual(m.reading.facts["mem_pct"], 95.0)  # the latest reading, not the mean

    def test_the_detail_reads_for_30_s_at_first_and_grows(self):
        m = self.roomy_machine()
        m.steady(2, avail=5)
        out = []
        for _ in range(3):
            m.run(10)
            out.append(m.poll()[0]["detail"])
        self.assertEqual(
            out,
            [
                "95% for 30 s · CPU 2% · load 1.5",
                "95% for 40 s · CPU 2% · load 1.5",
                "95% for 50 s · CPU 2% · load 1.5",
            ],
        )

    def test_a_dip_of_one_sample_does_not_clear_it(self):
        m = self.roomy_machine()
        m.steady(3, avail=5)
        # One sample at 14 % free: the window holds (5 + 5 + 14) / 3 = 8 % free, 92 % used.
        self.assertEqual(m.steady(1, avail=14), [["cpu_hot"]])
        self.assertEqual(m.steady(2, avail=5), [["cpu_hot"]] * 2)
        self.assertIsNone(m.conditions.pairs["host", "memory"].absent_since)

    def test_it_clears_once_the_average_rises_and_clear_after_s_has_passed(self):
        m = self.roomy_machine()
        m.steady(3, avail=5)  # raised at 90 s
        # Means free at 100, 110, 120 s: 20, 35, 50 %, so 80 % used or less: below 85 % (90
        # less the band) from 100 s.
        self.assertEqual(m.steady(6, avail=50), [["cpu_hot"]] * 3 + [[]] * 3)


class StartTest(unittest.TestCase):
    """After a start the window holds only what has been seen since."""

    def test_an_idle_start_raises_nothing(self):
        m = Machine(self)
        m.run(0, pct=2)
        self.assertEqual(ids(m.poll()), [])
        self.assertEqual(m.reading.facts["cpu_pct"], 2.0)
        self.assertEqual(m.reading.data["span_s"], 0.5)

    def test_a_start_into_a_busy_cpu_judges_the_half_second_it_has(self):
        m = Machine(self)
        m.run(0, pct=99)
        out = m.poll()
        self.assertEqual(ids(out), ["cpu_hot"])
        self.assertEqual(out[0]["detail"], "99% for 1 s · memory 50% · load 1.5")

    def test_the_window_grows_until_it_is_full(self):
        m = Machine(self)
        m.run(0, pct=99)
        m.poll()  # 0 s: busy for the half second it saw
        m.run(10, pct=2)
        m.poll()  # 10 s: the average covers 10.5 s
        self.assertEqual(m.reading.data["span_s"], 10.5)
        spans = []
        for _ in range(4):
            m.run(10)
            m.poll()
            spans.append(m.reading.data["span_s"])
        self.assertEqual(spans, [20.5, 30.5, 30.0, 30.0])

    def test_a_spike_soon_after_a_start_is_diluted_by_what_history_there_is(self):
        m = Machine(self)
        m.run(0, pct=2)
        m.poll()
        m.run(5, pct=100)
        m.run(5, pct=2)
        self.assertEqual(ids(m.poll()), [])  # 5 s of 100 % in 10.5 s is 48.7 %
        self.assertEqual(m.reading.facts["cpu_pct"], 48.7)

    def test_memory_after_a_start_is_the_one_reading_there_is(self):
        m = Machine(self)
        m.run(0, pct=2, avail=4)
        out = m.poll()
        self.assertEqual(ids(out), ["cpu_hot"])
        self.assertEqual(out[0]["detail"], "96% for 1 s · CPU 2% · load 1.5")

    def test_memory_after_a_start_that_is_roomy(self):
        m = Machine(self)
        m.run(0, pct=2, avail=50)
        self.assertEqual(ids(m.poll()), [])
        self.assertEqual(m.reading.data["mem_used_avg"], 50.0)
        self.assertEqual(m.reading.data["span_s"], 0.5)


class EachConditionTest(unittest.TestCase):
    def test_disk_full_is_immediate(self):
        h = Harness()
        disks = [{"mount": "/data", "pct": 91.2, "free_gb": 640}]
        out = h.poll(host=host(disks=disks))
        self.assertEqual(ids(out), ["disk_full"])
        self.assertEqual(out[0]["detail"], "/data at 91% · 640 GB free")

    def test_disk_full_says_how_many_fifths_of_the_way_to_full_the_fullest_disk_has_come(self):
        def full(pct, threshold=90.0):
            disks = [{"mount": m, "pct": p, "free_gb": 64} for m, p in (("/a", 3.0), ("/b", pct))]
            h = Harness({"conditions": {"disk_full": {"pct": threshold}}})
            return h, h.poll(host=host(disks=disks))

        self.assertEqual(full(89.9)[1], [])
        for pct, want in (
            (90.0, 1), (91.9, 1), (92.0, 2), (94.0, 3), (96.0, 4), (97.9, 4), (98.0, 5), (100.0, 5),
        ):  # fmt: skip
            self.assertEqual(full(pct)[1][0]["fifths"], want, pct)
        self.assertEqual(full(100.0, 100.0)[1][0]["fifths"], 5)
        for pct, want in ((0.5, 1), (20.3, 1), (20.4, 2), (40.3, 3), (60.2, 4), (80.1, 5)):
            self.assertEqual(full(pct, 0.5)[1][0]["fifths"], want, pct)
        # held through a failed read, and below the threshold until it clears, with its words
        h, out = full(95.0)
        room = [{"mount": "/b", "pct": 40.0, "free_gb": 640}]
        for reading in (None, host(disks=room)):
            held = h.poll(host=reading)[0]
            self.assertEqual((held["fifths"], held["detail"]), (3, out[0]["detail"]))

    def test_backup_overdue_after_thirty_hours(self):
        h = Harness()
        last = T0 - dt.timedelta(hours=29)
        r = Reading({"last_ok": last.strftime("%Y-%m-%dT%H:%M:%SZ"), "age_h": 29.0})
        self.assertEqual(ids(h.poll(backup=r)), [])
        last = T0 - dt.timedelta(hours=31)
        r = Reading({"last_ok": last.strftime("%Y-%m-%dT%H:%M:%SZ"), "age_h": 31.0})
        out = h.poll(backup=r)
        self.assertEqual(ids(out), ["backup_overdue"])
        self.assertEqual(out[0]["since"], "2026-01-15T20:00:00Z")
        self.assertEqual(out[0]["detail"], "last backup 31 h ago")

    def test_unknown_backup_raises_nothing(self):
        h = Harness()
        self.assertEqual(ids(h.poll(backup=Reading({"last_ok": None, "age_h": None}))), [])

    def test_pi_silent_after_three_minutes(self):
        h = Harness({"sources": {"pi": {"host": "192.0.2.4"}}})
        for _ in range(18):  # 0 .. 170 s
            self.assertEqual(ids(h.poll(pi=Reading({"up": False}))), [])
        out = h.poll(pi=Reading({"up": False}))  # 180 s
        self.assertEqual(ids(out), ["pi_silent"])
        self.assertEqual(out[0]["detail"], "no answer for 3 min")

    def test_wan_down_after_two_failed_checks(self):
        h = Harness()
        self.assertEqual(ids(h.poll(wan=Reading({"up": False}))), [])
        out = h.poll(wan=Reading({"up": False}))
        self.assertEqual(ids(out), ["wan_down"])
        self.assertEqual(out[0]["level"], "critical")

    def test_wan_down_counts_fresh_reads_not_polls(self):
        h = Harness()
        down = Reading({"up": False})
        self.assertEqual(ids(h.poll({"wan"}, wan=down)), [])  # 0 s, read
        self.assertEqual(ids(h.poll(set(), wan=down)), [])  # 10 s, the same reading
        self.assertEqual(ids(h.poll(set(), wan=down)), [])  # 20 s, the same reading
        out = h.poll({"wan"}, wan=Reading({"up": False}))  # 30 s, the second failed check
        self.assertEqual(ids(out), ["wan_down"])
        self.assertEqual(out[0]["detail"], "no answer for 30 s")

    def test_one_failed_wan_check_is_not_enough(self):
        h = Harness()
        h.poll(wan=Reading({"up": False}))
        self.assertEqual(ids(h.poll(wan=Reading({"up": True}))), [])
        self.assertEqual(ids(h.poll(wan=Reading({"up": False}))), [])

    def test_container_unhealthy_after_three_minutes_per_container(self):
        h = Harness()
        sick = {"radarr": {"kind": "unhealthy", "status": "Up 2 days (unhealthy)"}}
        for _ in range(18):  # 0 .. 170 s
            self.assertEqual(ids(h.poll(containers=containers(sick))), [])
        out = h.poll(containers=containers(sick))  # 180 s
        self.assertEqual(ids(out), ["container_unhealthy"])
        self.assertEqual(out[0]["headline"], "RADARR UNWELL")
        self.assertEqual(out[0]["detail"], "unhealthy for 3 min")

    def test_container_exited_names_the_code(self):
        h = Harness({"conditions": {"container_unhealthy": {"for_s": 0}}})
        bad = {"bazarr": {"kind": "failed", "status": "Exited (1) 4 minutes ago"}}
        out = h.poll(containers=containers(bad))
        self.assertEqual(out[0]["headline"], "BAZARR DOWN")
        self.assertEqual(out[0]["detail"], "exited with code 1 · down for 0 s")

    def test_long_container_name_keeps_the_word(self):
        h = Harness({"conditions": {"container_unhealthy": {"for_s": 0}}})
        bad = {"a-very-long-container-name": {"kind": "restarting", "status": "Restarting"}}
        out = h.poll(containers=containers(bad))
        self.assertLessEqual(len(out[0]["headline"]), 16)
        self.assertTrue(out[0]["headline"].endswith(" RESTARTING"))

    def test_several_containers(self):
        h = Harness({"conditions": {"container_unhealthy": {"for_s": 0}}})
        bad = {
            "sonarr": {"kind": "unhealthy", "status": "Up (unhealthy)"},
            "radarr": {"kind": "restarting", "status": "Restarting (1)"},
        }
        out = h.poll(containers=containers(bad))
        self.assertEqual(out[0]["headline"], "2 UNWELL")

    def test_container_that_recovers_restarts_its_timer(self):
        h = Harness()
        sick = {"radarr": {"kind": "unhealthy", "status": "Up (unhealthy)"}}
        for _ in range(15):  # 0 .. 140 s
            h.poll(containers=containers(sick))
        h.poll(containers=containers({}))  # 150 s
        for _ in range(18):  # 160 .. 330 s: 170 s unhealthy, not 180
            self.assertEqual(ids(h.poll(containers=containers(sick))), [])

    def test_ssh_updating_streaming(self):
        h = Harness()
        h.poll(ssh=ssh())
        out = h.poll(
            ssh=ssh(A),
            updates=Reading({"running": True, "what": "nightly maintenance"}),
            streams=Reading(
                {
                    "count": 1,
                    "titles": ["The Gull Ledger S02E04"],
                    "sessions": [{"title": "The Gull Ledger S02E04"}],
                }
            ),
        )
        self.assertEqual(ids(out), ["ssh_session", "updating", "streaming"])
        self.assertEqual(out[0]["detail"], "1 ssh session from 192.0.2.10")
        self.assertEqual(out[0]["level"], "work")
        self.assertEqual(out[1]["detail"], "nightly maintenance running for 0 s")
        self.assertEqual(out[2]["detail"], "The Gull Ledger S02E04")
        self.assertEqual(out[2]["level"], "quiet")

    def test_two_streams(self):
        h = Harness()
        sessions = [{"who": "Robin", "title": "A Film"}, {"who": "Sam", "title": "B Show S01E01"}]
        out = h.poll(
            streams=Reading(
                {"count": 2, "titles": ["A Film", "B Show S01E01"], "sessions": sessions}
            )
        )
        self.assertEqual(out[0]["headline"], "STREAMING")
        self.assertEqual(out[0]["detail"], "Robin · A Film · 1 of 2")

    def test_attack_from_a_jail_ban(self):
        h = Harness()
        out = h.poll(security=security(jail_ban=True, in_window=1))
        self.assertEqual(ids(out), ["attack"])
        self.assertEqual(out[0]["level"], "critical")
        self.assertEqual(out[0]["detail"], "sshd ban from 203.0.113.77 · 1 ban in 10 min")

    def test_attack_from_the_ban_count(self):
        h = Harness()
        self.assertEqual(ids(h.poll(security=security(in_window=4))), [])
        out = h.poll(security=security(in_window=5))
        self.assertEqual(ids(out), ["attack"])
        self.assertEqual(out[0]["detail"], "5 bans in 10 min")


def shown(h, polls, reading):
    """Whether ssh_session is up at each of several polls of the same reading."""
    return ["ssh_session" in ids(h.poll(ssh=reading)) for _ in range(polls)]


class SshSessionTest(unittest.TestCase):
    def test_sessions_open_at_the_first_reading_are_old(self):
        h = Harness()
        for _ in range(3):
            self.assertEqual(ids(h.poll(ssh=ssh(A, B))), [])

    def test_a_new_session_raises_it(self):
        h = Harness()
        h.poll(ssh=ssh(A))
        out = h.poll(ssh=ssh(A, B))
        self.assertEqual(ids(out), ["ssh_session"])
        self.assertEqual(out[0]["headline"], "SHELL OPEN")
        self.assertEqual(out[0]["detail"], "2 ssh sessions from 192.0.2.10, 198.51.100.7")
        self.assertEqual(out[0]["since"], "2026-01-15T21:00:10Z")

    def test_it_lasts_show_for_s_from_the_new_session(self):
        h = Harness({"conditions": {"ssh_session": {"show_for_s": 90}}})
        h.poll(ssh=ssh(A))  # 0 s
        # B is new at 10 s and fresh until 99 s; absent from 100 s, held 30 s, gone at 130 s.
        self.assertEqual(shown(h, 13, ssh(A, B)), [True] * 12 + [False])

    def test_the_default_is_ten_minutes(self):
        h = Harness()
        h.poll(ssh=ssh(A))  # 0 s
        # B is new at 10 s: up from 10 to 600 s, held to 630 s, gone at 640 s.
        self.assertEqual(shown(h, 64, ssh(A, B)), [True] * 63 + [False])

    def test_a_second_new_session_extends_the_window(self):
        h = Harness({"conditions": {"ssh_session": {"show_for_s": 90}}})
        h.poll(ssh=ssh())  # 0 s
        h.poll(ssh=ssh(A))  # 10 s, A is new
        out = h.poll(ssh=ssh(A, B))  # 20 s, B is new
        self.assertEqual(out[0]["since"], "2026-01-15T21:00:10Z")
        # A alone would have ended at 100 s; B keeps it up to 109 s, held to 130 s, gone at 140.
        self.assertEqual(shown(h, 12, ssh(A, B)), [True] * 11 + [False])

    def test_a_new_session_that_closes_lets_it_clear(self):
        h = Harness()
        h.poll(ssh=ssh(A))
        self.assertEqual(ids(h.poll(ssh=ssh(A, B))), ["ssh_session"])
        self.assertEqual(shown(h, 4, ssh(A)), [True, True, True, False])  # held 30 s

    def test_a_closed_session_is_forgotten(self):
        h = Harness()
        h.poll(ssh=ssh(A))
        h.poll(ssh=ssh())
        self.assertEqual(ids(h.poll(ssh=ssh(A))), ["ssh_session"])

    def test_min_sessions_still_applies(self):
        h = Harness({"conditions": {"ssh_session": {"min_sessions": 2}}})
        h.poll(ssh=ssh())
        self.assertEqual(ids(h.poll(ssh=ssh(A))), [])
        self.assertEqual(ids(h.poll(ssh=ssh(A, B))), ["ssh_session"])

    def test_zero_keeps_it_up_while_sessions_are_open(self):
        h = Harness({"conditions": {"ssh_session": {"show_for_s": 0}}})
        self.assertEqual(shown(h, 90, ssh(A)), [True] * 90)
        self.assertEqual(shown(h, 4, ssh()), [True, True, True, False])

    def test_an_unreadable_source_leaves_the_memory_alone(self):
        h = Harness()
        self.assertEqual(ids(h.poll(ssh=None)), [])
        self.assertEqual(ids(h.poll(ssh=ssh(A))), [])  # first good reading: A adopted
        self.assertEqual(ids(h.poll(ssh=None)), [])
        self.assertEqual(ids(h.poll(ssh=ssh(A))), [])  # A is still old
        self.assertEqual(ids(h.poll(ssh=ssh(A, C))), ["ssh_session"])
        self.assertEqual(shown(h, 4, None), [True, True, True, False])  # absent, held 30 s
        self.assertEqual(ids(h.poll(ssh=ssh(A, C))), ["ssh_session"])  # C is still new

    def test_a_change_in_what_is_counted_takes_what_is_open_as_old(self):
        terminals = Reading({"count": 1, "sources": []}, {"terminals": [[901, "pts/0"]]})
        h = Harness()
        self.assertEqual(ids(h.poll(ssh=ssh(A, B))), [])
        self.assertEqual(ids(h.poll(ssh=terminals)), [])
        self.assertEqual(ids(h.poll(ssh=ssh(A, B))), [])
        self.assertEqual(ids(h.poll(ssh=ssh(A, B, C))), ["ssh_session"])


class NightTest(unittest.TestCase):
    def _at(self, raw, when):
        c = Conditions(make_config(raw))
        return c.evaluate({}, when)

    def test_inside_and_outside_the_window_in_utc(self):
        self.assertEqual(ids(self._at({}, T0.replace(hour=23, minute=30))), ["night"])
        self.assertEqual(ids(self._at({}, T0.replace(hour=6, minute=59))), ["night"])
        self.assertEqual(ids(self._at({}, T0.replace(hour=7, minute=0))), [])
        self.assertEqual(ids(self._at({}, T0.replace(hour=12))), [])

    def test_since_is_the_start_of_the_night(self):
        out = self._at({}, T0.replace(hour=2))
        self.assertEqual(out[0]["since"], "2026-01-14T23:00:00Z")
        self.assertEqual(out[0]["level"], "sleep")
        self.assertEqual(out[0]["detail"], "quiet hours until 07:00")

    def test_timezone_is_honoured(self):
        raw = {"collector": {"timezone": "Asia/Tokyo"}}  # UTC+9
        # 15:00 UTC is midnight in Tokyo.
        self.assertEqual(ids(self._at(raw, T0.replace(hour=15))), ["night"])
        self.assertEqual(ids(self._at(raw, T0.replace(hour=23, minute=30))), [])

    def test_window_that_does_not_cross_midnight(self):
        raw = {"conditions": {"night": {"start": "01:00", "end": "05:00"}}}
        self.assertEqual(ids(self._at(raw, T0.replace(hour=3))), ["night"])
        self.assertEqual(ids(self._at(raw, T0.replace(hour=23))), [])


class PriorityTest(unittest.TestCase):
    READINGS: ClassVar[dict] = {
        "ssh": ssh(A),
        "wan": Reading({"up": False}),
        "host": host(disks=[{"mount": "/data", "pct": 95.0, "free_gb": 1}]),
    }

    def _evaluate(self, raw):
        """One poll with no sessions open, then one with a new session and the rest."""
        c = Conditions(make_config(raw))
        c.evaluate({"ssh": ssh()}, T0.replace(hour=11, minute=59, second=30))
        return c.evaluate(self.READINGS, T0.replace(hour=12))

    def test_default_order_is_the_design_table(self):
        out = self._evaluate({"conditions": {"wan_down": {"failed_checks": 1}}})
        self.assertEqual(ids(out), ["wan_down", "disk_full", "ssh_session"])

    def test_order_comes_from_config(self):
        raw = {
            "conditions": {
                "wan_down": {"failed_checks": 1},
                "priority": ["ssh_session", "disk_full", "wan_down"],
            }
        }
        out = self._evaluate(raw)
        self.assertEqual(ids(out), ["ssh_session", "disk_full", "wan_down"])

    def test_a_condition_left_out_is_never_raised(self):
        raw = {"conditions": {"wan_down": {"failed_checks": 1}, "priority": ["ssh_session"]}}
        out = self._evaluate(raw)
        self.assertEqual(ids(out), ["ssh_session"])


def device(name, kind="machine", **over):
    return {"name": name, "kind": kind, "host": "192.0.2.40", "port": 22, **over}


def answer(yes: bool) -> Reading:
    return Reading(None, {"answered": yes})


YES, NO = answer(True), answer(False)


class Devices(Harness):
    """A harness for devices: poll(NAS=NO, ...) by name, and the devices' facts."""

    def __init__(self, devices, raw=None, step=10):
        raw = dict(raw or {})
        raw["device"] = [
            {**t, "host": f"192.0.2.{40 + i}"} if "host" in t else t for i, t in enumerate(devices)
        ]
        super().__init__(raw, step)

    def poll(self, fresh=None, status=None, **answers):
        readings = {
            (k if k == "pi" else f"device:{k.replace('_', ' ')}"): v for k, v in answers.items()
        }
        status = {
            (k if k == "pi" else f"device:{k.replace('_', ' ')}"): v
            for k, v in (status or {}).items()
        }
        return super().poll(fresh, status, **readings)

    def facts(self, i=0) -> dict:
        return self.c.devices()["list"][i]


def down(out) -> dict | None:
    return next((c for c in out if c["id"] == "device_down"), None)


class DeviceDownTest(unittest.TestCase):
    def test_down_after_down_after_s_and_not_before(self):
        h = Devices([device("NAS")])
        h.poll(NAS=YES)  # 0 s: answers once
        self.assertEqual(
            h.facts(),
            {
                "name": "NAS",
                "kind": "machine",
                "state": "up",
                "alert": True,
                "seen": True,
                "since": "2026-01-15T21:00:00Z",
            },
        )
        for _ in range(18):  # 10 .. 180 s: silent since 10 s; up while silent for less than 180
            self.assertEqual(ids(h.poll(NAS=NO)), [])
            self.assertEqual(h.facts()["state"], "up")
        out = h.poll(NAS=NO)  # 190 s: silent for 180 s
        self.assertEqual(ids(out), ["device_down"])
        self.assertEqual(
            out[0],
            {
                "id": "device_down",
                "level": "warning",
                "since": "2026-01-15T21:00:10Z",
                "headline": "NAS DOWN",
                "detail": "no answer for 3 min",
                "devices": [0],
            },
        )
        self.assertEqual(h.facts()["state"], "down")
        self.assertEqual(h.facts()["since"], "2026-01-15T21:00:10Z")
        self.assertEqual(down(h.poll(NAS=NO))["detail"], "no answer for 3 min")

    def test_one_answer_ends_the_silence(self):
        h = Devices([device("NAS")])
        for _ in range(17):  # 0 .. 160 s
            h.poll(NAS=NO)
        h.poll(NAS=YES)  # 170 s
        self.assertEqual((h.facts()["state"], h.facts()["since"]), ("up", "2026-01-15T21:02:50Z"))
        for _ in range(18):  # 180 .. 350 s: a new silence, from 180 s
            self.assertEqual(ids(h.poll(NAS=NO)), [])
        self.assertEqual(ids(h.poll(NAS=NO)), ["device_down"])  # 360 s

    def test_answering_again_clears_after_clear_after_s_and_the_prop_returns_at_once(self):
        h = Devices([device("NAS", every_s=10, down_after_s=10)])
        h.poll(NAS=YES)
        h.poll(NAS=NO)
        first = h.poll(NAS=NO)  # 20 s
        self.assertEqual(ids(first), ["device_down"])
        for _ in range(3):  # 30, 40, 50 s: held with its last words
            held = h.poll(NAS=YES)
            self.assertEqual(held[0]["headline"], "NAS DOWN")
            self.assertEqual(ids(held), ["device_down"])
            self.assertEqual(held[0]["devices"], [0])
            self.assertEqual(h.facts()["state"], "up")
        self.assertEqual(ids(h.poll(NAS=YES)), [])  # 60 s: 30 s since it answered

    def test_a_device_that_never_answered(self):
        h = Devices([device("NAS")])
        for _ in range(18):  # 0 .. 170 s
            h.poll(NAS=NO)
            self.assertEqual(h.facts()["state"], "unknown")
            self.assertIsNone(h.facts()["since"])
        out = h.poll(NAS=NO)  # 180 s
        self.assertEqual(down(out)["headline"], "NAS DOWN")
        self.assertEqual(down(out)["detail"], "not answered since the collector started 3 min ago")
        self.assertEqual(
            h.facts(),
            {
                "name": "NAS",
                "kind": "machine",
                "state": "down",
                "alert": True,
                "seen": False,
                "since": "2026-01-15T21:00:00Z",
            },
        )

    def reconfigured(self, h, *devices):
        """The harness's configuration taken up again with these devices."""
        h.c.reconfigure(make_config({"device": list(devices)}))

    def test_a_device_added_while_running_counts_from_the_poll_it_was_first_watched_at(self):
        h = Devices([device("NAS")])
        for _ in range(100):  # 1000 s of the collector running
            h.poll(NAS=YES)
        self.reconfigured(h, device("NAS"), device("Vault", host="192.0.2.41"))
        for _ in range(18):  # watched from 1000 s: silent for less than 180 s
            self.assertEqual(ids(h.poll(NAS=YES, Vault=NO)), [])
        out = h.poll(NAS=YES, Vault=NO)  # 1180 s
        self.assertEqual(down(out)["headline"], "VAULT DOWN")
        self.assertEqual(down(out)["detail"], "not answered since it was set up 3 min ago")
        self.assertFalse(h.facts(1)["seen"])
        # the words move on with the clock, from the same start
        self.assertEqual(
            down(h.poll(NAS=YES, Vault=NO))["detail"], "not answered since it was set up 3 min ago"
        )
        for _ in range(15):
            out = h.poll(NAS=YES, Vault=NO)
        # a reconfigure that keeps the device keeps its start
        self.reconfigured(h, device("Vault", host="192.0.2.41"), device("NAS"))
        for _ in range(15):
            out = h.poll(NAS=YES, Vault=NO)
        self.assertEqual(down(out)["detail"], "not answered since it was set up 8 min ago")

    def test_a_renamed_device_or_one_with_a_new_check_is_set_up_again(self):
        for later in (
            device("Vault", host="192.0.2.40"),  # renamed
            device("NAS", host="192.0.2.99"),  # a new check
        ):
            with self.subTest(later=later["name"]):
                h = Devices([device("NAS")])
                for _ in range(100):
                    h.poll(NAS=NO)
                self.reconfigured(h, later)
                key = later["name"]
                for _ in range(18):
                    h.poll(**{key: NO})
                self.assertEqual(
                    down(h.poll(**{key: NO}))["detail"],
                    "not answered since it was set up 3 min ago",
                )

    def test_a_device_there_from_the_start_keeps_its_words_and_its_start(self):
        h = Devices([device("NAS")])
        for _ in range(100):
            h.poll(NAS=NO)  # down already, 1000 s from the start
        self.assertEqual(
            down(h.poll(NAS=NO))["detail"], "not answered since the collector started 16 min ago"
        )
        # a device added beside it, and a reconfigure that changes nothing else for it
        self.reconfigured(h, device("NAS"), device("Vault", host="192.0.2.41"))
        for _ in range(20):
            out = h.poll(NAS=NO, Vault=YES)
        self.assertEqual(down(out)["detail"], "not answered since the collector started 20 min ago")
        # a reconfigure before the first poll is a start, whatever it is told
        h = Devices([device("NAS")])
        self.reconfigured(h, device("NAS"), device("Vault", host="192.0.2.41"))
        for _ in range(19):
            out = h.poll(NAS=YES, Vault=NO)
        self.assertEqual(down(out)["detail"], "not answered since the collector started 3 min ago")

    def test_the_short_form_and_the_longest_words_fit(self):
        longest = "Abcdefghijklmnopqrst"  # 20 characters, cut in the headline
        for held in (3570, 47 * 3600, 20000 * 86400):  # 59 min, 47 h, 20000 d
            with self.subTest(held=text.duration(held)):
                h = Devices([device("NAS")])
                h.poll(NAS=YES)  # 0 s
                self.reconfigured(h, device("NAS"), device(longest, "vm", every_s=60))
                h.t = 60
                self.assertIsNone(down(h.poll(NAS=YES, **{longest: NO})))  # watched from 60 s
                h.t = 60 + held
                c = down(h.poll(NAS=YES, **{longest: NO}))
                self.assertEqual(len(c["headline"]), 16)
                self.assertEqual(
                    c["detail"],
                    f"{longest} · not answered in {text.duration(held)} since set up",
                )
                self.assertLessEqual(len(c["detail"]), text.DETAIL_MAX)
        h = Devices([device("NAS")])
        h.poll(NAS=YES)
        self.reconfigured(h, device("NAS"), device("Kitchen cam", "camera", every_s=10))
        for _ in range(19):
            out = h.poll(NAS=YES, Kitchen_cam=NO)
        self.assertEqual(
            (down(out)["headline"], down(out)["detail"]),
            ("KITCHEN CAM DARK", "not answered since it was set up 3 min ago"),
        )

    def test_unknown_until_the_first_check_finishes(self):
        h = Devices([device("NAS")])
        running = {
            "NAS": {
                "ok": False,
                "at": "2026-01-15T21:00:00Z",
                "error": "first read still running",
            }
        }
        for _ in range(30):
            self.assertEqual(ids(h.poll(status=running)), [])
        self.assertEqual(h.facts()["state"], "unknown")
        # Without a status at all, a missing reading is unknown too.
        self.assertEqual(ids(h.poll()), [])
        self.assertEqual(h.facts()["state"], "unknown")

    def test_a_check_that_ran_out_of_time_is_silence(self):
        for error in ("timed out", "previous read still running"):
            with self.subTest(error=error):
                h = Devices([device("NAS")])
                h.poll(NAS=YES)
                late = {"NAS": {"ok": False, "at": "2026-01-15T21:00:10Z", "error": error}}
                for _ in range(18):
                    self.assertEqual(ids(h.poll(status=late)), [])
                self.assertEqual(ids(h.poll(status=late)), ["device_down"])

    def test_the_word_is_the_kinds(self):
        for kind, name, headline in (
            ("machine", "NAS", "NAS DOWN"),
            ("vm", "Buildbox", "BUILDBOX DOWN"),
            ("camera", "Gate cam", "GATE CAM DARK"),
            ("pi", "Pi", "PI SILENT"),
        ):
            with self.subTest(kind=kind):
                h = Devices([device(name, kind, every_s=10, down_after_s=10)])
                key = name.replace(" ", "_")
                h.poll(**{key: YES})
                h.poll(**{key: NO})
                out = h.poll(**{key: NO})
                self.assertEqual(
                    (down(out)["headline"], down(out)["detail"]), (headline, "no answer for 10 s")
                )
        # A kind the collector does not know, as a later configuration may give.
        h = Devices([device("Lantern", every_s=10, down_after_s=10)])
        h.c.watches[0].device["kind"] = "base/owl"
        h.poll(Lantern=NO)
        self.assertEqual(down(h.poll(Lantern=NO))["headline"], "LANTERN DOWN")

    def test_a_long_name_is_cut_in_the_headline_and_whole_in_the_detail(self):
        h = Devices([device("Gatehouse camera", "camera", every_s=60, down_after_s=600)])
        h.poll(Gatehouse_camera=YES)
        for _ in range(73):  # 10 .. 730 s
            out = h.poll(Gatehouse_camera=NO)
        self.assertEqual(down(out)["headline"], "GATEHOUSE… DARK")
        self.assertEqual(down(out)["detail"], "Gatehouse camera · no answer for 12 min")
        # Names at the limit of 20 characters, seen and unseen.
        for name in ("Abcdefghijklmnopqrst", "Back garden west cam"):
            h = Devices([device(name, "vm", every_s=10, down_after_s=10)])
            key = name.replace(" ", "_")
            for _ in range(3):
                out = h.poll(**{key: NO})
            c = down(out)
            self.assertEqual(len(c["headline"]), 16)
            self.assertTrue(c["headline"].endswith("… DOWN"))
            self.assertEqual(c["detail"], f"{name} · not answered in 20 s since start")
        # A name that just fits beside its word is not repeated.
        h = Devices([device("Kitchen cam", "camera", every_s=10, down_after_s=10)])
        for _ in range(3):
            out = h.poll(Kitchen_cam=NO)
        self.assertEqual(
            (down(out)["headline"], down(out)["detail"]),
            ("KITCHEN CAM DARK", "not answered since the collector started 20 s ago"),
        )

    def test_several_down_make_one_condition(self):
        h = Devices(
            [
                device("NAS"),
                device("Gate cam", "camera"),
                device("Buildbox", "vm"),
                device("Laptop", alert=False),
            ]
        )
        h.poll(NAS=YES, Gate_cam=YES, Buildbox=YES, Laptop=YES)  # 0 s
        h.poll(NAS=YES, Gate_cam=YES, Buildbox=NO, Laptop=NO)  # 10 s: Buildbox first
        h.poll(NAS=NO, Gate_cam=YES, Buildbox=NO, Laptop=NO)  # 20 s
        for _ in range(16):  # 30 .. 180 s
            out = h.poll(NAS=NO, Gate_cam=NO, Buildbox=NO, Laptop=NO)
        self.assertEqual(ids(out), [])
        out = h.poll(NAS=NO, Gate_cam=NO, Buildbox=NO, Laptop=NO)  # 190 s
        self.assertEqual(ids(out), ["device_down"])  # Buildbox alone, silent since 10 s
        self.assertEqual(down(out)["headline"], "BUILDBOX DOWN")
        for _ in range(2):  # 200, 210 s
            out = h.poll(NAS=NO, Gate_cam=NO, Buildbox=NO, Laptop=NO)
        self.assertEqual(ids(out), ["device_down"])
        c = down(out)
        self.assertEqual(
            (c["headline"], c["detail"], c["since"], c["devices"]),
            ("3 DOWN", "Buildbox, NAS, Gate cam", "2026-01-15T21:00:10Z", [2, 0, 1]),
        )
        self.assertEqual([h.facts(i)["state"] for i in range(4)], ["down"] * 4)
        # One comes back: the words change to the two that remain.
        out = h.poll(NAS=YES, Gate_cam=NO, Buildbox=NO, Laptop=NO)
        self.assertEqual(
            (down(out)["headline"], down(out)["detail"], down(out)["devices"]),
            ("2 DOWN", "Buildbox, Gate cam", [2, 1]),
        )
        # Then one: its own words, with its own silence.
        out = h.poll(NAS=YES, Gate_cam=YES, Buildbox=NO, Laptop=NO)
        self.assertEqual(
            (down(out)["headline"], down(out)["detail"], down(out)["devices"]),
            ("BUILDBOX DOWN", "no answer for 3 min", [2]),
        )

    def test_many_names_end_in_a_count(self):
        names = [f"Back garden cam {i}" for i in range(6)]
        h = Devices([device(n, "camera", every_s=10, down_after_s=10) for n in names])
        for _ in range(3):
            out = h.poll(**{n.replace(" ", "_"): NO for n in names})
        c = down(out)
        self.assertEqual(c["headline"], "6 DOWN")
        self.assertEqual(c["detail"], "Back garden cam 0, Back garden cam 1, Back garden cam 2 +3")
        self.assertEqual(c["devices"], [0, 1, 2, 3, 4, 5])

    def test_alert_false_raises_nothing(self):
        h = Devices([device("Laptop", alert=False)])
        h.poll(Laptop=YES)
        for _ in range(40):
            self.assertEqual(ids(h.poll(Laptop=NO)), [])
        self.assertEqual((h.facts()["state"], h.facts()["alert"]), ("down", False))

    def test_a_clock_that_goes_back_starts_the_silence_again(self):
        h = Devices([device("NAS")])
        h.poll(NAS=YES)  # 0 s
        for _ in range(10):  # 10 .. 100 s: silent since 10 s
            h.poll(NAS=NO)
        h.t -= 600  # the clock goes back ten minutes, to -490 s
        for _ in range(18):  # -490 .. -320 s: silent since -490 s
            self.assertEqual(ids(h.poll(NAS=NO)), [])
        out = h.poll(NAS=NO)  # -310 s: 180 s after the new start, not 780 s
        self.assertEqual(ids(out), ["device_down"])
        self.assertEqual(down(out)["detail"], "no answer for 3 min")

    def test_a_priority_list_orders_and_leaves_out_as_for_every_condition(self):
        raw = {"sources": {"pi": {"host": "192.0.2.4"}}, "conditions": {"pi_silent": {"for_s": 10}}}
        h = Devices([device("NAS", every_s=10, down_after_s=10)], raw)
        h.poll(pi=Reading({"up": False}, {"answered": False}), NAS=NO)
        out = h.poll(pi=Reading({"up": False}, {"answered": False}), NAS=NO)
        self.assertEqual(ids(out), ["pi_silent", "device_down"])
        # The Pi is at position 0 and raises pi_silent alone; NAS is at 1.
        self.assertEqual(down(out)["devices"], [1])
        self.assertEqual(h.c.devices()["list"][0]["name"], "Pi")
        raw["conditions"]["priority"] = ["pi_silent"]
        h = Devices([device("NAS", every_s=10, down_after_s=10, alert=False)], raw)
        for _ in range(3):
            out = h.poll(pi=Reading({"up": False}, {"answered": False}), NAS=NO)
        self.assertEqual(ids(out), ["pi_silent"])

    def test_no_devices_no_facts(self):
        self.assertIsNone(Harness().c.devices())


class PiAsADeviceTest(unittest.TestCase):
    """The Pi of [sources.pi]: pi_silent as before, and its place in facts.devices."""

    RAW: ClassVar[dict] = {"sources": {"pi": {"host": "192.0.2.4"}}}

    def test_pi_silent_and_the_pies_state(self):
        h = Harness(self.RAW)
        h.poll(pi=Reading({"up": True}))
        pi = h.c.devices()["list"][0]
        self.assertEqual(
            pi,
            {
                "name": "Pi",
                "kind": "pi",
                "state": "up",
                "alert": True,
                "seen": True,
                "since": "2026-01-15T21:00:00Z",
            },
        )
        for _ in range(18):  # 10 .. 180 s
            out = h.poll(pi=Reading({"up": False}))
            # Silent, but not yet judged down: the dish keeps its pie for a new page.
            self.assertEqual(h.c.devices()["list"][0]["state"], "up")
            self.assertEqual(ids(out), [])
        out = h.poll(pi=Reading({"up": False}))  # 190 s
        self.assertEqual(out[0]["headline"], "PI SILENT")
        self.assertNotIn("devices", out[0])
        self.assertEqual(h.c.devices()["list"][0]["state"], "down")

    def test_a_pi_read_that_ran_out_of_time_is_silence(self):
        # A deliberate change: it used to count as the cause being absent.
        h = Harness(self.RAW)
        h.poll(pi=Reading({"up": True}))
        late = {"pi": {"ok": False, "at": "2026-01-15T21:00:10Z", "error": "timed out"}}
        for _ in range(18):
            self.assertEqual(ids(h.poll(status=late)), [])
        self.assertEqual(ids(h.poll(status=late)), ["pi_silent"])

    def test_the_pi_never_raises_device_down(self):
        h = Harness({**self.RAW, "conditions": {"pi_silent": {"for_s": 0}}})
        out = h.poll(pi=Reading({"up": False}))
        self.assertEqual(ids(out), ["pi_silent"])


class TextLimitTest(unittest.TestCase):
    def test_every_detail_fits(self):
        h = Harness({"conditions": {"container_unhealthy": {"for_s": 0}}})
        bad = {
            f"container-number-{i}": {"kind": "unhealthy", "status": "Up (unhealthy)"}
            for i in range(10)
        }
        many = [(f"198.51.100.{i}", 51000 + i) for i in range(20)]
        h.poll(ssh=ssh())
        out = h.poll(
            containers=containers(bad),
            ssh=ssh(*many),
            streams=Reading({"count": 1, "titles": ["An Extremely Long Title " * 5]}),
        )
        for c in out:
            self.assertLessEqual(len(c["headline"]), 16)
            self.assertLessEqual(len(c["detail"]), 60)
        self.assertTrue(out[0]["detail"].endswith("…"))


class StreamWordsTest(unittest.TestCase):
    """The words for streaming in each of the setting show's modes, and the words held through
    its clearing period after the setting changes."""

    KEY: ClassVar[dict] = {"KW_TAUTULLI_API_KEY": "tk-example"}
    FACTS: ClassVar[dict] = {
        "count": 3,
        "titles": ["The Saltmarsh Bells S01E03", "Harbour of Glass", "Fen Owls - Reedsong"],
        "sessions": [
            {"who": "Robin", "title": "The Saltmarsh Bells S01E03"},
            {"who": "Sam", "title": "Harbour of Glass"},
            {"who": "Alex", "title": "Fen Owls - Reedsong"},
        ],
    }

    def config(self, show):
        streams = {"url": "http://192.0.2.20:8181", "show": show}
        return make_config({"sources": {"streams": streams}}, self.KEY)

    def detail(self, facts):
        c = Conditions(self.config("names"))
        return c.evaluate({"streams": Reading(facts)}, T0)[0]["detail"]

    def test_names_titles_and_count(self):
        self.assertEqual(self.detail(self.FACTS), "Robin · The Saltmarsh Bells S01E03 · 1 of 3")
        self.assertEqual(
            self.detail(streams_source.shown(self.FACTS, "titles")),
            "The Saltmarsh Bells S01E03 · 1 of 3",
        )
        self.assertEqual(self.detail(streams_source.shown(self.FACTS, "count")), "3 streams")
        one = {"count": 1, "titles": ["Harbour of Glass"], "sessions": [self.FACTS["sessions"][1]]}
        self.assertEqual(self.detail(one), "Sam · Harbour of Glass")
        self.assertEqual(self.detail(streams_source.shown(one, "titles")), "Harbour of Glass")
        self.assertEqual(self.detail(streams_source.shown(one, "count")), "1 stream")
        # streams with neither name nor title are counted
        self.assertEqual(self.detail({"count": 2, "titles": []}), "2 streams")

    def test_held_words_follow_a_change_of_the_setting(self):
        c = Conditions(self.config("names"))
        out = c.evaluate({"streams": Reading(self.FACTS)}, T0)
        self.assertEqual(out[0]["detail"], "Robin · The Saltmarsh Bells S01E03 · 1 of 3")
        # the source restarts on the change and has no reading yet: the words are held
        c.reconfigure(self.config("titles"))
        out = c.evaluate({}, at(10))
        self.assertEqual(ids(out), ["streaming"])
        self.assertEqual(out[0]["detail"], "The Saltmarsh Bells S01E03 · 1 of 3")
        c.reconfigure(self.config("count"))
        out = c.evaluate({}, at(20))
        self.assertEqual(out[0]["detail"], "3 streams")
        # the source turned off: the held words keep only the count
        c = Conditions(self.config("names"))
        c.evaluate({"streams": Reading(self.FACTS)}, T0)
        c.reconfigure(make_config({}, self.KEY))
        self.assertEqual(c.evaluate({}, at(10))[0]["detail"], "3 streams")
        self.assertEqual(ids(c.evaluate({}, at(40))), [])


if __name__ == "__main__":
    unittest.main()
