# Installing

How to install Knightwatcher on a Linux host, step by step. The
[quick start](../README.md#quick-start) is the same steps without the explanations.

## What you need

- Linux with Docker and its compose plugin, Compose 2.18 or later. Windows and macOS hosts are
  not supported.
- An x86-64 or 64-bit ARM machine. The image is published for both, and a 32-bit ARM system
  cannot run it.

It has been tested on x86-64 Linux and on a Raspberry Pi 5 with 64-bit Debian 13. Other systems,
including NAS systems such as Synology, Unraid and TrueNAS, have not been tried. If you run it on
one, a [hardware report](https://github.com/knightwatcher-io/knightwatcher/issues/new?template=hardware.yml)
says how it went.

Compose 2.18 is the oldest release that reads `compose.yaml`: 2.17 and older refuse the variable
nested inside another in the server's `ports` line. `docker compose version` prints yours.

## Get the files

```bash
git clone https://github.com/knightwatcher-io/knightwatcher.git
cd knightwatcher
cp config.example.toml config.toml
cp .env.example .env && chmod 600 .env
```

`config.toml` holds the collector's settings and the displays' household defaults. `.env` holds
the folders and files the containers mount, the server's address, the admin password and the credentials of the services the
collector reads, so keep it readable by you alone. Git ignores both
([Configuration](configuration.md)).

Set `KW_SERVER_ADDRESS` in `.env` before anything else. It is where the display is published, and
compose will not start until it is set, since Docker's published ports go around a host firewall
such as `ufw` and the address is what limits who can reach the display:

- this machine's address on your home network, such as `192.0.2.3`, for that network alone
  (`ip -brief address` lists the machine's addresses);
- `127.0.0.1` for this machine alone, behind a reverse proxy or for a monitor on the host
  ([server.md](server.md#behind-a-reverse-proxy));
- `0.0.0.0` for every IPv4 address, a public one included, which is what an empty value meant
  before.

Then set `timezone` under `[collector]` in `config.toml` to your own zone, such as
`Europe/London` or `America/New_York`. The example's `UTC` is right only where local time is UTC.
The night hours, when the knight sleeps (23:00 to 07:00 unless set), and the times in the
headlines follow this zone, while the clock on the wall follows the display's own, so with the
wrong zone the knight goes to bed hours early or late. The admin page can change it later.

## Start it

```bash
docker compose up -d
```

Compose pulls the published image, `ghcr.io/knightwatcher-io/knightwatcher`, at the release
`KW_VERSION` in `.env` names: the one `.env.example` came with, until you change it. Left empty,
it is `latest`, which moves with every release. To run the code of your checkout instead, build
the image first:

```bash
docker compose build
docker compose up -d
```

### Check the image

Each release's image after 0.1.0 carries a build provenance attestation, signed when the
project's release workflow built it. With the GitHub CLI, check the release you are about to run
before you start it, with the release `KW_VERSION` names in place of `X.Y.Z`:

```bash
gh attestation verify oci://ghcr.io/knightwatcher-io/knightwatcher:X.Y.Z --owner knightwatcher-io
```

It prints the workflow and the tag the image was built from, and fails for an image this project's
workflow did not build. 0.1.0 was released before the attestations and has none.

## Open the display

Open `http://<KW_SERVER_ADDRESS>:8080/` in a browser. `KW_SERVER_PORT` in `.env` sets another port.
Use the machine's IP address, or list the name you use for it, such as `homelab.lan`, in
`KW_SERVER_HOSTS` in `.env` first: the server refuses a name it was not given, so that another
site cannot reach it through your browser ([server.md](server.md#security)).
The knight appears at once, and the collector's first readings within a minute.
[A display on the wall](display.md#a-display-on-the-wall) says how to keep a tablet's screen on,
[The display](display.md) what the page does on a wall, and
[A monitor on the host](monitor.md) how to show it on a screen wired to the host itself.

## Where the files are

Both containers run as uid 10001, an account of the image's that owns nothing on the host, and
never as root. What they write goes in three Docker volumes, which `docker compose up -d` makes
the first time and names after the project:

| Volume | Mounted at | What it holds |
|---|---|---|
| `knightwatcher_out` | `/out` | `state.json`, any packs of your own for the page (`packs/`), and `credentials.json`, the names of the credentials the collector holds |
| `knightwatcher_var` | `/var/lib/knightwatcher` | the collector's memory between restarts, and the usage counts' install id |
| `knightwatcher_server` | `/var/lib/knightwatcher-server` | the settings saved for every display (`settings.json`), those set on the admin page (`admin.json`) and its sessions |

The image makes each of those folders and gives it to uid 10001, and Docker copies that owner to a
new volume, so the containers can write there with no step of yours. `docker compose down` keeps
the volumes, and with them the settings and the collector's memory; `docker compose down
--volumes` deletes them.

To read a file, ask the container that has it, or copy it out to the folder you are in:

```bash
docker compose exec collector cat /out/state.json
docker compose exec server ls -l /var/lib/knightwatcher-server
docker compose cp server:/var/lib/knightwatcher-server/settings.json .
```

The display's settings screen and the [admin page](#the-admin-page) write the server's files, so
the one thing ever copied in is a world pack of your own
([Another world pack](display.md#another-world-pack)).

Two sources read the host itself. `[sources.backup]` reads the file `KW_BACKUP_LOG` names, which
is `/dev/null` while it is empty: an empty log, which raises nothing until it records a completed
backup. `[sources.host]` sees the size of the disk that holds `KW_DATA_DISK`, which is the
checkout's `providers` folder while it is empty. When you can, point `KW_BACKUP_LOG` at your real
backup log and `KW_DATA_DISK` at any folder on the disk to watch. Both must exist and be readable
by everyone.

### Folders on the host instead

Set `KW_OUT`, `KW_VAR` or `KW_SERVER_VAR` in `.env` to a host folder to keep those files on the
host: to serve `state.json` from a web server of your own ([display.md](display.md#deploying)), or
to back them up with the rest of the host. Each folder must exist and be writable by uid 10001
before `docker compose up -d`. A missing one is made by Docker, empty and owned by root, and the
container cannot write in it. With all three under `./var`, and the `acl` package for `setfacl`:

```bash
mkdir -p var/out var/server
setfacl -m u:10001:rwx var var/out var/server
setfacl -d -m u:10001:rwx,u:$(id -u):rwx var var/out var/server
```

and in `.env`:

```bash
KW_OUT=./var/out
KW_VAR=./var
KW_SERVER_VAR=./var/server
```

[The accounts](configuration.md#the-accounts) says what the two `setfacl` lines do, and how to use
`chown` on a host without `acl`. To keep what an install has written so far, copy each volume's
files into its folder while the containers are stopped, grant them, then start again:

```bash
docker compose stop
docker compose cp collector:/out/. var/out
docker compose cp collector:/var/lib/knightwatcher/. var
docker compose cp server:/var/lib/knightwatcher-server/. var/server
setfacl -R -m u:10001:rwX var
docker compose up -d
```

The volumes are then unused, and `docker compose down --volumes` leaves them, since nothing
mounts them any more: `docker volume rm knightwatcher_out knightwatcher_var knightwatcher_server`
deletes them once the folders hold what you need.

### Upgrading an install from 0.3.0 or earlier

Its `.env` names `./var/out`, `./var` and `./var/server`, as `.env.example` did then, and those
stay folders on the host: nothing moves, and nothing needs doing. Its `KW_BACKUP_LOG` and
`KW_DATA_DISK` keep working as well. Only an `.env` that leaves `KW_VAR` or `KW_SERVER_VAR` out
would start on an empty volume, since their defaults are now volumes: add `KW_VAR=./var` and
`KW_SERVER_VAR=./var/server` to it before you upgrade.

The volumes need the 0.4.0 image or later, which makes the folders for Docker to copy. An image of
0.3.0 or earlier has none, so a new volume starts owned by root and the containers cannot write in
it. An install that moves to the volumes therefore sets `KW_VERSION` to 0.4.0 or later first.

## Keep it on your network

The page is open to anyone on your network, with no login. Read [The server](server.md#security)
before you let it be reached from anywhere else, and never publish it to the internet without a
login in front.

## The internet and DNS checks

Two of the sources the example config turns on make a network request from the first poll:

- `[sources.wan]` fetches `https://1.1.1.1/cdn-cgi/trace`, a page of Cloudflare's, every 30
  seconds. The internet counts as up when it answers. To ask somewhere else, list another address
  in `urls`: any that answers with a 2xx will do.
- `[sources.dns]` asks `127.0.0.53` for `example.com` every 30 seconds. That address is
  systemd-resolved, the local resolver Ubuntu and many other distributions run. A host without
  it, such as plain Debian or many NAS systems, shows the DNS as down from the first poll. Set
  `server` to a DNS server it can reach, such as your router or your own AdGuard Home or Pi-hole.

To stop either check, set its `enabled` to `false` in `config.toml`, or turn it off on the
[admin page](#the-admin-page).

## Turn on more sources

The example config turns on only the general sources. They read this machine (its CPU, memory,
disk, backup log, updates and SSH sessions) or ask a fixed address (the internet and a DNS
server).

Each source that reads a service is written out in `config.toml` but commented: the containers
through a Docker API proxy, a second machine, the streams, the adverts blocked, the bans and the
imports. To turn one on, remove the `# ` before its lines, point it at your own address and put
its credential in `.env`. [Configuration](configuration.md) describes every source, and
[Providers](providers.md) how to read a service Knightwatcher does not know yet.

The weather is written out the same way, as `[sources.weather]`. Turned on with your latitude and
longitude, it gives the scenes a real day and night and the weather outside, and each display the
temperature and rain on the way, from Open-Meteo; it sends the location, rounded to about a
kilometre, so it stays off until you turn it on
([The weather](configuration.md#the-weather)). Without it the scenes are drawn at night.

### A Docker API proxy for the containers

`[sources.containers]` never touches the Docker socket. It asks a proxy in front of it for one
thing, `GET /containers/json?all=1`, the list of containers and their states. A proxy that allows
reads of the containers and nothing else can run beside the collector, in a
`compose.override.yaml` next to `compose.yaml` (git ignores it, and `docker compose` reads it with
`compose.yaml`):

```yaml
services:
  docker-proxy:
    image: ghcr.io/tecnativa/docker-socket-proxy:v0.5.0
    container_name: knightwatcher-docker-proxy
    restart: unless-stopped
    environment:
      CONTAINERS: 1   # reads under /containers, where the collector's one call is
      POST: 0         # no call that changes anything
      EVENTS: 0       # the image turns these three on by default; the collector needs none
      PING: 0
      VERSION: 0
    volumes:
      - /var/run/docker.sock:/var/run/docker.sock:ro
    ports:
      - "127.0.0.1:2375:2375"
```

Then point the source at it in `config.toml`:

```toml
[sources.containers]
enabled = true
every_s = 10
url = "http://127.0.0.1:2375"
```

The collector runs on the host's network (`network_mode: host` in `compose.yaml`), so it cannot
join a Docker network of the proxy's and reaches it on the host's loopback instead. If a
`compose.override.yaml` of yours moves the collector onto a bridge network
([configuration.md](configuration.md#the-collector-off-the-hosts-network) says how, and why you
might), put the proxy on the same network with no `ports` at all, and use
`http://knightwatcher-docker-proxy:2375`.

Never publish port 2375 on any other address, and never forward it from your router. Anyone who
reaches it can read the settings of every container, environment variables included, and many
services keep their passwords there. Check for a newer release of the image before you start it,
and pin the one you choose rather than `latest`.

## The admin page

To change the sources, thresholds and devices from a browser instead of in `config.toml`:

1. Give `KW_ADMIN_PASSWORD` in `.env` a password of your own, at least 12 characters long.
2. Run `docker compose up -d` again.
3. Open `http://<this machine>:8080/admin`.

A change there is checked by the collector's own rules and used from its next poll. Download
config.toml keeps what is set there in a file. Credentials stay in `.env`, and the address,
provider and certificate check of a source that sends one stay in `config.toml`: set such a
source up there, and the admin page can turn it on or off ([The admin page](server.md#the-admin-page)).

## Usage counts

The usage counts are off unless you turn them on. If you are happy to help the project, set
`KW_ANALYTICS=on` in `.env` in place of `off` and run `docker compose up -d` again.

At start and every six hours the collector then sends the project a random install id, the
version, the built-in parts and sources in use and how many displays there are. It never sends a
name, an address or a credential ([Usage counts](configuration.md#usage-counts),
[telemetry.md](telemetry.md)). The [privacy notice](../legal/PRIVACY.md) says who keeps them, for
how long, and how to have yours deleted.

## When something is off

Each entry is a sign on the wall or in the logs, then what to do. Run the `docker compose`
commands from the checkout, beside `compose.yaml`.

**WAITING, in amber, with "for the collector's first report".** The page has never had a state
file. Either the collector is still on its first poll, which takes up to a minute, or it has not
started. `docker compose ps` should list `collector` and `server` as running, and
`docker compose logs collector` says why the collector is not: a mistake in `config.toml` stops it
at start.

**NO SIGNAL, in red, with "collector silent for N min".** The page had a state file, and the
collector has stopped writing it. `docker compose ps` shows whether the collector is up, and
`docker compose logs collector` what it said last. `docker compose restart collector` starts it
again, and the page comes back by itself at the next valid file. A change to `.env` needs
`docker compose up -d` instead, since a restart keeps the old values.

**A third line under the date, "Sonarr: key refused" or the like.** The collector has not been able
to read that service for five minutes or more, so the wall cannot say how it is. [Modes](display.md#modes) lists what it
can say. Hold anywhere on the display for two seconds to open the settings screen, then open the
Status tab: it lists each failing source with its error and the time of its last read. With the
[admin page](#the-admin-page) on, its "N sources failing" link goes to the first one. An error
such as `KW_SONARR_API_KEY missing` means `.env` holds no value for that variable: set it and run
`docker compose up -d`. `.env.example` ships every credential empty, so a source you turn on
fails this way until you fill its key in.

**The DNS check shows the DNS as down from the first poll.** `[sources.dns]` asks `127.0.0.53`,
the address of systemd-resolved, and a plain Debian host, a Raspberry Pi on Raspberry Pi OS and
many NAS systems have nothing there. Set `server` under `[sources.dns]` in `config.toml` to a DNS
server the host can reach, such as your router or your own AdGuard Home or Pi-hole
([the checks](#the-internet-and-dns-checks)), or set `enabled` to `false` to stop the check.

**An edit to `config.toml` does not take effect.** The collector reads the file again at the start
of each poll, but only when it was written in place. An editor that saves by writing a new file and
renaming it over the old one leaves the container reading the old file, since `compose.yaml`
mounts that one file. Run `docker compose restart collector` after such a save.
`docker compose logs collector` shows `settings taken up` for a change it used, and
`settings not taken up` with the reason for one it refused
([When a change applies](configuration.md#when-a-change-applies)).

**A source is refused although its key is set.** An `.env` copied from an older `.env.example`
holds that file's invented keys, such as `0123456789abcdef0123456789abcdef`. The collector accepts
them, and the service does not. Replace each with the key from the service itself, which the
variable's comment in `.env.example` says where to find, then run `docker compose up -d`. A service
that refuses a key is left alone for 20 minutes before the next try
([Credentials refused](collector.md#credentials-refused)).

## Checking an install from nothing

`tools/clean-start.sh` runs these steps in a scratch copy of the checkout, on a Docker network
with no route out, and checks that the install starts cleanly
([Development](development.md#the-clean-start)).
