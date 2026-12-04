<div align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="web/logo-dark.svg">
    <img src="web/logo.svg" alt="Knightwatcher: a pixel-art knight's helmet with a red plume and a calm face" width="140">
  </picture>
  <h1>Knightwatcher</h1>
  <p>A pixel-art knight on your wall that acts out what your homelab is doing.</p>
  <p><a href="LICENSE"><img src="https://img.shields.io/github/license/knightwatcher-io/knightwatcher" alt="Licence"></a>
    <a href="https://github.com/knightwatcher-io/knightwatcher/releases/latest"><img src="https://img.shields.io/github/v/release/knightwatcher-io/knightwatcher" alt="Latest release"></a>
    <a href="https://github.com/knightwatcher-io/knightwatcher/actions/workflows/ci.yml"><img src="https://github.com/knightwatcher-io/knightwatcher/actions/workflows/ci.yml/badge.svg?branch=main" alt="CI on main"></a></p>
  <p><a href="https://knightwatcher.io/demo/?demo">Live demo</a> · <a href="https://knightwatcher.io/">Website</a> · <a href="docs/README.md">Docs</a> · <a href=".github/CONTRIBUTING.md">Contributing</a> · <a href="https://www.reddit.com/r/KnightWatcher/">r/KnightWatcher</a></p>
  <img src="site/img/ev-goblin.png" alt="The knight on the battlement with a goblin beside it, with the caption BANISHED 203.0.113.77 and a wall clock reading 22:46" width="640">
</div>

Knightwatcher turns a tablet on the wall into a window on your homelab. A small collector reads your machines and services, and the knight acts out what it finds, so you can tell from across the room whether all is well.

> [!CAUTION]
> ## Never expose Knightwatcher to the internet
>
> **Knightwatcher must ALWAYS sit behind some form of security, and must NEVER be reachable from outside your own network.**
>
> The display has no login. Anyone who reaches it can read `state.json`, which maps your homelab: its machines, containers and services, who is signed in over SSH and what is being watched. They can also change how every display looks, and guess at the admin page's password.
>
> - **Publish it on your home network alone.** Set `KW_SERVER_ADDRESS` to this machine's LAN address, or to `127.0.0.1` behind a reverse proxy. Never use a public address, and never forward its port from your router.
> - **To reach it from away, use a VPN, or a reverse proxy with a login** in front of it ([Behind a reverse proxy](docs/server.md#behind-a-reverse-proxy)).
> - **Keep `.env` readable by you alone** (`chmod 600 .env`). It holds your services' credentials.
>
> [Security](docs/security.md#the-collectors-privileges) describes what each part can reach and why.

## What it shows

- A goblin climbs the wall when fail2ban bans an address, and adverts blocked by AdGuard Home, Pi-hole 6 or Technitium DNS Server become flies.
- A crate floats down when Radarr, Sonarr or Lidarr imports something.
- While Plex, Jellyfin, Tautulli or Tracearr reports a stream, a television stands in the scene and the knight stops by to watch.
- The knight trains when a machine is under strain: this host, or a device read through Prometheus, Beszel or Glances.
- Devices stand in the scene as medieval things and break when they go down. Faults change the scene: the cellar for a full disk, the smithy during updates, the royal court while someone has a shell open.
- With the weather turned on, the sky follows the real day and night where you live, the sun and the moon crossing it, and the rain, snow, fog, wind and storms outside come into the scene. Weather data by [Open-Meteo.com](https://open-meteo.com/), under CC BY 4.0. Without it the scenes are drawn at night.
- Any other service that answers with JSON can be read through a provider file or a generic check, with no code.

## How it differs from a dashboard

Homepage, Glance and Uptime Kuma show you numbers and lists to read up close. Knightwatcher is meant to be seen from across the room: it shows what is happening as a scene, and a problem as a change in the scene, with a word or two of text. It reads your services directly and sits beside the monitoring you already run, reading Prometheus, Beszel and Glances as well as the services above.

## Quick start

You need Linux with Docker and its compose plugin, Compose 2.18 or later, on x86-64 or 64-bit ARM: a Raspberry Pi needs a 64-bit OS ([what you need](docs/install.md#what-you-need)).

1. Clone the repository and copy the two example files.
   ```bash
   git clone https://github.com/knightwatcher-io/knightwatcher.git
   cd knightwatcher
   cp config.example.toml config.toml
   cp .env.example .env && chmod 600 .env
   ```

2. Choose where the display is published: set `KW_SERVER_ADDRESS` in `.env` to this machine's address on your home network (`ip -brief address` lists them), or `0.0.0.0` for every address. Compose will not start without it. Then set `timezone` under `[collector]` in `config.toml` to your own, such as `America/New_York`: the knight sleeps from 23:00 to 07:00 in that zone.

3. Start it.
   ```bash
   docker compose up -d
   ```

4. Open `http://<that address>:8080/`. The knight appears at once, and the first readings within a minute. To use a name instead, list it in `KW_SERVER_HOSTS` in `.env`. For a tablet on the wall, see [A display on the wall](docs/display.md#a-display-on-the-wall).

Both containers run as uid 10001, never as root, and keep what they write in Docker volumes of their own ([where the files are](docs/install.md#where-the-files-are)).\
**The page has no login: keep it on your own network, behind a login or a VPN for anything else.**\
Usage counts are off unless you set `KW_ANALYTICS=on` in `.env`.\
The internet check fetches a page from Cloudflare every 30 seconds ([the checks](docs/install.md#the-internet-and-dns-checks)).

[Installing](docs/install.md) explains each step, the image versions, the admin page and turning on sources.

## Documentation

- [Installing](docs/install.md): each step of the install, the image, the admin page and the usage counts
- [Configuration](docs/configuration.md): `config.toml`, `.env` and every setting
- [Providers](docs/providers.md): how services are read, and provider files of your own
- [The display](docs/display.md): the modes, the settings screen, worlds and deploying the page
- [Worlds](docs/worlds.md): making a world pack of your own
- [Development](docs/development.md): the layout, the rules and the checks

The [full index](docs/README.md) lists every page.

## Licence

Copyright (C) 2026 Valtora and the Knightwatcher contributors.

The code is under the [GNU Affero General Public License, version 3 or later](LICENSE), and the art under [CC BY-SA 4.0](legal/ART-LICENCE.md). The name and the logo are under neither ([NAME-AND-LOGO.md](legal/NAME-AND-LOGO.md)). Contributions are signed off under the [Developer Certificate of Origin](legal/DCO).

> [!IMPORTANT]
> **You are responsible for protecting your own Knightwatcher install,** and for the network, the machines and the services it watches. Knightwatcher is provided as is, **with no warranty of any kind**, and its authors and contributors **accept no liability** for any loss or damage that comes from using it, to the extent the law allows. The [licence](LICENSE) says so in full, in its sections 15 and 16.
