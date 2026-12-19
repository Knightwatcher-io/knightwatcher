<div align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="web/logo-dark.svg">
    <img src="web/logo.svg" alt="Knightwatcher: a pixel-art knight's helmet with a red plume and a calm face" width="140">
  </picture>
  <h1>Knightwatcher</h1>
  <p>A pixel-art knight that acts out what your homelab is doing.</p>
  <p><a href="LICENSE"><img src="https://img.shields.io/github/license/knightwatcher-io/knightwatcher" alt="Licence"></a>
    <a href="https://github.com/knightwatcher-io/knightwatcher/releases/latest"><img src="https://img.shields.io/github/v/release/knightwatcher-io/knightwatcher" alt="Latest release"></a>
    <a href="https://github.com/knightwatcher-io/knightwatcher/actions/workflows/ci.yml"><img src="https://github.com/knightwatcher-io/knightwatcher/actions/workflows/ci.yml/badge.svg?branch=main" alt="CI on main"></a></p>
  <p><a href="https://knightwatcher.io/demo/?demo">Live demo</a> · <a href="https://knightwatcher.io/">Website</a> · <a href="docs/README.md">Docs</a> · <a href=".github/CONTRIBUTING.md">Contributing</a> · <a href="https://www.reddit.com/r/KnightWatcher/">r/KnightWatcher</a></p>
  <img src="site/img/ev-goblin.png" alt="The knight on the battlement with a goblin beside it, with the caption BANISHED 203.0.113.77 and a wall clock reading 22:46" width="640">
</div>

Knightwatcher gives your homelab a knight. A small collector reads your machines and services, and the knight acts out whatever it finds, in any browser on any screen you like. When all is well it gets on with its day. When a disk fills up, it heads down to the cellar. You can tell how things are going at a glance, without reading a single number.

> [!CAUTION]
> **Never expose Knightwatcher to the internet.** The display has no login, so anyone who reaches it can read `state.json`. That file is more or less a map of your homelab (its machines, containers and services, who is signed in over SSH and what is being watched). They can also change how every display looks, and have a go at guessing the admin page's password.
>
> - **Publish it on your home network alone.** Set `KW_SERVER_ADDRESS` to this machine's LAN address, or to `127.0.0.1` behind a reverse proxy. Never use a public address, and never forward its port from your router.
> - **To reach it from outside, use a VPN or a reverse proxy with a login** ([Behind a reverse proxy](docs/server.md#behind-a-reverse-proxy)).
> - **Keep `.env` readable by you alone** (`chmod 600 .env`). It holds your services' credentials.
>
> [Security](docs/security.md#the-collectors-privileges) goes through what each part can reach, and why.

## What it can show

- A goblin climbs the castle wall when fail2ban bans an address. Adverts blocked by AdGuard Home, Pi-hole 6 or Technitium DNS Server turn into flies, which the knight swats and the cat chases.
- A crate floats down when Radarr, Sonarr or Lidarr imports something.
- While Plex, Jellyfin, Tautulli or Tracearr reports a stream, a television appears in the scene and the knight wanders over to watch (medieval accuracy was never the point).
- The knight trains when a machine is under strain: this host, or a device read through Prometheus, Beszel or Glances.
- Your devices stand in the scene as medieval things, and break when they go down. Faults change the scene itself, so a full disk means the cellar, updates mean the smithy, and someone with a shell open gets the royal court.
- Four faults bring a creature with them. Rats nibble in the cellar, more of them as the disk fills. A ghost drifts through the house while a container is unwell. A troll bangs its club on a gate during an attack, and a crow tugs at the bell rope when the internet drops. They harm no one, and they go when the fault does.
- With the weather turned on, the sky follows the real day and night where you live, with the sun and the moon crossing it, and whatever rain, snow, fog, wind or storm is outside comes into the scene too. The temperature sits under the clock, in Celsius or Fahrenheit, and the display says when rain, snow or sleet is on the way today. Weather data by [Open-Meteo.com](https://open-meteo.com/), under CC BY 4.0. Without it the scenes are drawn at night.
- The scenes hold decorations. The medieval world gives a free starter set of eight, five of them up from the start: a lantern on the battlement, a horn in the camp, a banner in the yard, a shield in the house and herbs in the smithy. On the Decorate page of the settings screen the household drags or taps them onto free places, or back into the stores, and the bundled server keeps the layout for every display.
- The year's seasons and holidays put up decorations of their own in the scenes for the days they last: Valentine's Day, St Patrick's Day, the spring blossom, Pride Month, midsummer, the harvest, Halloween, Bonfire Night and Midwinter (holly, a Yule log and candles, from 1 December to 1 January), and the anniversary of the day the knight first went on watch. They go in places of their own and in any decoration place the household has left empty, and never cover what the household placed. The Decorate page marks them as here for the season. The settings screen's Seasons page switches each on or off for every display, Pride Month being off until you turn it on, and with the bundled server it takes up to sixteen dates of your own, such as a birthday, and the day the knight went on watch. Anyone who can open the display can read those dates and their names. `seasons = false` under `[display]` in `config.toml` turns them all off.
- The knight earns crowns while it watches: a wage by the hour, bounties for the goblins, crates and backups it deals with, and a reward for each fault that clears. The purse is chalked on a small slate in every scene, and the knight spends it on decorations from a wish list you order, never while a warning is up. The shop has ten priced decorations, from 40 to 20,000 crowns, and seven home upgrades, from 200 to 12,000: a banner on the battlement, a pavilion in the camp, a palisade and a stone wall in the yard, a hood over the forge, a four-poster in the house, and a tavern, a scene of its own that joins the rotation once it is bought. With the bundled server you can buy from it yourself in the settings. It is on by default, and `enabled = false` under `[realm]` in `config.toml` turns it off.
- The household keeps a book of the creatures it has met, open on a lectern in the house, and earns a trophy for each of thirteen milestones, such as the first goblin or a month with nothing critical. The first six hang round the sword on the house's wall, each dropping on to its nail once. Open the settings and choose Realm, then Bestiary, to see what has been met and earned and what is still ahead, and to arrange the trophies yourself.
- Anything else that answers with JSON can be read through a provider file or a generic check, with no code at all. A generic check can also put one of your own readings on the quiet screen, such as what the solar panels are making or how full the water tank is.

[Supported Services](https://knightwatcher.io/feeds/) lists every service it reads out of the box.

## How it differs from a dashboard

Homepage, Glance and Uptime Kuma are very good at numbers and lists, and you read them up close. Knightwatcher is built for a glance. It shows what is happening as a scene and a problem as a change in that scene, with a word or two of text, so you know something is up before you have read anything. It reads your services itself, and it gets on fine with the monitoring you already run, since it reads Prometheus, Beszel and Glances too.

## Quick start

You need Linux with Docker and its compose plugin, Compose 2.18 or later, on x86-64 or 64-bit ARM: a Raspberry Pi needs a 64-bit OS ([what you need](docs/install.md#what-you-need)).

1. Clone the repository and copy the two example files.
   ```bash
   git clone https://github.com/knightwatcher-io/knightwatcher.git
   cd knightwatcher
   cp config.example.toml config.toml
   cp .env.example .env && chmod 600 .env
   ```

2. In `.env`, set `KW_SERVER_ADDRESS` to this machine's address on your home network (`ip -brief address` lists them), or `0.0.0.0` for every address it has. Compose won't start without it, on purpose. Then in `config.toml`, set `timezone` under `[collector]` to your own, such as `America/New_York`, or the knight goes to bed at the wrong time (it sleeps from 23:00 to 07:00 in that zone).

3. Start it.
   ```bash
   docker compose up -d
   ```

4. Open `http://<that address>:8080/`. The knight turns up straight away, and the first readings within a minute. To use a name instead of the address, list it in `KW_SERVER_HOSTS` in `.env`. For a screen that stays on all day, see [A display on the wall](docs/display.md#a-display-on-the-wall).

After you edit `config.toml`, the collector takes the change up at its next poll. If your editor saves by renaming the file, run `docker compose restart collector`. On Debian and Raspberry Pi OS, set `server` under `[sources.dns]` to your router's address, or the DNS check shows down from the first poll. If something looks wrong, see [When something is off](docs/install.md#when-something-is-off).

A few things worth knowing:

- **The page has no login.** Keep it on your own network, and put a login or a VPN in front of it for anything else.
- Both containers run as uid 10001, never as root, and keep what they write in Docker volumes of their own ([where the files are](docs/install.md#where-the-files-are)).
- The usage counts are off unless you set `KW_ANALYTICS=on` in `.env`. Turning them on helps the project, and [the list](docs/telemetry.md) shows every field they send.
- The internet check fetches a page from Cloudflare every 30 seconds ([the checks](docs/install.md#the-internet-and-dns-checks)).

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
