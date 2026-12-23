"""Open SSH sessions: the terminals OpenSSH has open, or every connection to the SSH port.

Connections are the established ones to the SSH port, from the host's own table.
The table is read from the host's /proc as /proc/1/net/tcp, the network namespace of the host's
first process. /proc/net resolves through /proc/self, the reader's own namespace, which is the
host's only while the container shares the host's network; /proc/1/net is the host's either
way.

A connection says nothing of what it is for: a mounted folder, a remote editor and a script's one
command each hold one, and a client that reconnects comes from a new port each time. So by default
what is counted is terminals, which OpenSSH names in the title of the process that serves the
connection: "user@pts/0" for a terminal, "user@notty" for a command or a file transfer. The
connections are counted instead where `count` says so, or where no process of OpenSSH's is found.

Each session is reported in `data` by what tells it from another, a terminal's process and name or
a connection's remote address and port, so that the ssh_session condition can tell a new session
from one already open.
"""

from __future__ import annotations

import ipaddress
import os
import re
import socket
import struct

from collector.sources import Reading, Source, SourceError

ESTABLISHED = "01"

#: The title of a process of OpenSSH's that serves terminals: "sshd-session: admin@pts/0", or
#: "sshd: admin@pts/0" before OpenSSH 9.8, with a comma between two on one connection.
TERMINALS = re.compile(r"^sshd(?:-session)?: .+@(pts/\d+(?:,pts/\d+)*)$")


def decode_address(hex_addr: str) -> str:
    """Turn the hex form in /proc/1/net/tcp{,6} into an address string."""
    raw = bytes.fromhex(hex_addr)
    # The kernel prints each 32-bit word in host byte order.
    words = [
        struct.pack("<I", int.from_bytes(raw[i : i + 4], "big")) for i in range(0, len(raw), 4)
    ]
    packed = b"".join(words)
    if len(packed) == 4:
        return socket.inet_ntop(socket.AF_INET, packed)
    addr = ipaddress.IPv6Address(packed)
    return str(addr.ipv4_mapped) if addr.ipv4_mapped else str(addr)


def sessions(path: str, port: int) -> list[tuple[str, int]]:
    """Remote (address, port) of each established connection whose local port is `port`."""
    out = []
    try:
        with open(path, encoding="ascii") as fh:
            next(fh, None)
            for line in fh:
                fields = line.split()
                if len(fields) < 4 or fields[3] != ESTABLISHED:
                    continue
                local, remote = fields[1], fields[2]
                if int(local.rsplit(":", 1)[1], 16) != port:
                    continue
                addr, rport = remote.rsplit(":", 1)
                out.append((decode_address(addr), int(rport, 16)))
    except FileNotFoundError:
        return []
    return out


def terminals(proc: str) -> list[tuple[int, str]] | None:
    """(pid, terminal) of each terminal OpenSSH has open, or None when none of its processes is
    found: another SSH server, or a /proc that shows the reader no process but its own.

    The command line is read of the processes named sshd alone, by the kernel's name for them."""
    found = False
    out = []
    for pid in os.listdir(proc):
        if not pid.isdigit():
            continue
        try:
            with open(os.path.join(proc, pid, "comm"), "rb") as fh:
                if not fh.read(64).startswith(b"sshd"):
                    continue
            with open(os.path.join(proc, pid, "cmdline"), "rb") as fh:
                title = fh.read(4096)
        except OSError:  # it has ended
            continue
        found = True
        m = TERMINALS.match(title.replace(b"\0", b" ").decode("utf-8", errors="replace").strip())
        if m:
            out += [(int(pid), tty) for tty in m[1].split(",")]
    return sorted(out) if found else None


class SshSource(Source):
    name = "ssh"
    section = "ssh"

    def __init__(self, settings, config):
        super().__init__(settings, config)
        self.proc = config.collector["proc_root"]
        self.net = os.path.join(self.proc, "1", "net")
        self.ignore = [ipaddress.ip_network(n, strict=False) for n in settings["ignore_sources"]]

    def _kept(self, addr: str) -> bool:
        ip = ipaddress.ip_address(addr)
        return not any(ip in net for net in self.ignore if net.version == ip.version)

    def fetch(self, now):
        port = self.settings["port"]
        try:
            conns = sessions(os.path.join(self.net, "tcp"), port)
            conns += sessions(os.path.join(self.net, "tcp6"), port)
        except OSError as exc:
            raise SourceError(f"cannot read the connection table ({exc.strerror})") from None
        except (ValueError, IndexError):
            raise SourceError("unexpected connection table format") from None
        kept = sorted(c for c in conns if self._kept(c[0]))
        if self.settings["count"] == "terminals":
            try:
                open_ = terminals(self.proc)
            except OSError as exc:
                raise SourceError(f"cannot list the processes ({exc.strerror})") from None
            if open_ is not None:
                return self._terminals(open_, conns, kept)
        return Reading(
            {"count": len(kept), "sources": sorted({addr for addr, _ in kept})},
            {"conns": [[addr, rport] for addr, rport in kept]},
        )

    def _terminals(self, open_, conns, kept) -> Reading:
        """Nothing the collector may read ties a terminal to its connection. With no connection
        left after `ignore_sources` there is no terminal to count, and an address is named only
        when every connection is from it."""
        if not kept:
            open_ = []
        addrs = {addr for addr, _ in conns}
        return Reading(
            {"count": len(open_), "sources": sorted(addrs) if open_ and len(addrs) == 1 else []},
            {"terminals": [[pid, tty] for pid, tty in open_]},
        )
