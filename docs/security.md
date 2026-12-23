# Security

This repository is public: anyone can read everything in it, and every commit in its history.

## What never enters the repository

- **Credentials** of any kind: API keys, passwords, tokens, cookies.
- **The operator's own details**: real hostnames, domains, IP addresses, usernames, email
  addresses, device names, the titles of what is being watched.
- **Real output** of the collector. `state.json` describes a private network.

Examples, tests and screenshots use invented data. Addresses come from the documentation ranges
(`192.0.2.0/24`, `198.51.100.0/24`, `203.0.113.0/24`) and names from `example.com`.

Third-party licence texts are kept word for word, their authors' contact details included, since
the licences require it. The font's licence, `web/fonts/OFL.txt`, is one.

Site configuration lives in `config.toml` and the host paths and credentials in `.env`, both
beside the repository's files and both ignored by git. `config.example.toml` and `.env.example`
are the committed templates, with invented values only.

Before any push, this must print nothing:

```bash
tools/check-private.sh
```

It searches the tracked files for the patterns of private detail listed in
`tools/private-patterns.txt`, which is itself ignored by git, since the list names the things it
protects. A detail committed and removed later is still public in the history, so after adding a
pattern, and before a release, search every commit on every ref as well; it names each commit and
file that matches:

```bash
tools/check-private.sh --history
```

## The collector's privileges

The collector reads and never writes, except for its output folder (`state.json`,
`credentials.json` and `realm.json`, a copy of the realm file for the admin page's download) and
its memory folder (`memory.json`, which holds the knight's first day on watch among the rest, its
lock, `install.json`, the usage counts' install id, made only when they are on, and the realm file, `realm.json`, with `realm.yesterday.json`, the day's copy,
`realm.previous.json`, the file as it stood before the admin page's last restore or reset, and a
damaged file set aside as `realm.damaged-<time>.json`). The realm file holds crowns, counts, item
names and when each was bought, which creatures were met, when first and how often, and the
milestones reached with their dates, and nothing private. Those dates say when the household was
first attacked or first lost its line. `state.json` gives them in its `realm` too, to anyone who can
open the wall. The copy in the output folder may therefore be served by a web server of the owner's
own; the bundled server serves it to the admin page alone, signed in. The packs in the output
folder's `packs/` are put there by the operator: the collector leaves them alone.

- It has no Docker socket. Container state comes from a Docker API proxy that allows read calls
  alone. [Installing](./install.md#a-docker-api-proxy-for-the-containers) has a recipe for one,
  bound to the host's loopback.
- It runs as a non-root user with a read-only root filesystem and no capabilities.
- It mounts host paths read-only, and only the ones a source needs, apart from the output folder
  and the memory folder. It also mounts the bundled server's folder read-only, to take up what is
  set on the admin page, and the providers folder read-only, for provider files of the user's
  own. The server's files (`admin.json`, `settings.json`, `displays.json`, and for the realm
  `orders.json` and `realm-admin.json`) come from the container a network reaches, so the
  collector reads each as untrusted: never through a link, never a pipe or anything but a regular
  file, never more than a cap (1 MiB for `admin.json`, 8 KiB for `orders.json`, a realm file and
  4 KiB more for `realm-admin.json`), and JSON nested too deeply to parse sets nothing rather than
  stopping it. An order is held to its form and decided by the collector, which checks the price
  against the purse itself; a restored realm file is mended or refused by the collector's own
  checks, and the file it replaces is kept first. What `admin.json` sets is held to the
  paths the admin page may set by the collector's own check, whatever the server wrote.
- It runs on the host's network, so it reaches services bound to the host's loopback, which a
  bad image could reach too. `compose.override.yaml` can put it on the project's own Docker
  network instead, which keeps it off the loopback at the price of a few settings
  ([configuration.md](./configuration.md#the-collector-off-the-hosts-network)).
- It opens no listening port.
- It connects only to the addresses in its configuration, the services it reads, the machines listed
  as devices and, by default, `https://1.1.1.1/cdn-cgi/trace` for the internet check
  (`[sources.wan]`). With the weather on (`[sources.weather]`, off by default) it also asks
  Open-Meteo, or the address its `url` names, every 15 minutes by default: one `GET` carrying the
  latitude and the longitude rounded to two decimal places, about a kilometre, and the optional key
  `KW_WEATHER_API_KEY`, and nothing else of the household, its services or the host
  ([configuration.md](./configuration.md#the-weather)). And, only when you turn the usage counts on
  with `KW_ANALYTICS=on` in `.env`, to one address of the project's own: the usage counts go to
  `https://telemetry.knightwatcher.io/v1/heartbeat` at start and every six hours, a `POST` of a few
  counts and built-in ids with no name, address, title or credential in it, its certificate checked
  ([configuration.md](./configuration.md#usage-counts), [telemetry.md](./telemetry.md)). They are
  off unless turned on, and while they are off the collector makes no connection there at all. A
  device gets a TCP connection, or one `GET` with no credentials, at the pace set for it. No request
  goes through a proxy named in the environment, and only `http` and `https` addresses are opened. A
  web address's certificate is not checked unless its `verify_tls` is `true`. The check sends
  nothing and trusts nothing it reads beyond the fact of an answer, so an impostor at that address
  can at worst make a machine that is down look up.

Through `[sources.security]`, with its default provider `fail2ban`, it also reads fail2ban's
SQLite database, through a read-only mount of fail2ban's folder that the operator adds in
`compose.override.yaml`, and a read grant for uid 10001 on that folder and file alone, given with
`setfacl` ([configuration.md](./configuration.md#fail2bans-database)). The folder's default ACL
passes the same read grant, and nothing wider, to a database fail2ban makes afresh. The collector
opens the file read-only (SQLite's `mode=ro`) for one query at each read and writes nothing to it
or beside it; it never needs root or write access, and the database holds nothing but jails,
addresses and times.

It mounts the host's `/proc` read-only, for load, memory, the connection table, the lock table and
the command lines of two sorts of process. Those of the processes holding locks are matched by
`[sources.updates]` against its holders' patterns and never written anywhere: only the name of a
holder that matches reaches the state file. Those of the processes named `sshd` are read by
`[sources.ssh]` for the terminals they serve: how many there are reaches the state file, and the
user's name in them does not. A process can read
the environment of other processes that run as its own user through `/proc`, so the collector
should run as a user that owns nothing else on the host. The compose file runs it as uid 10001,
an account with no processes and no files of its own. The two folders it writes in are Docker
volumes of the install unless the operator names host folders, and the image makes both owned by
that uid, so no container and no step of the install runs as root; a host folder is granted to the
uid by the operator ([configuration.md](./configuration.md#the-accounts) has the commands). Do
not change the uid to your own for convenience: the collector could then read the environment of
everything you run.

Several services it reads offer no read-only credential, so `.env` holds logins that could change
those services. It is mode 600 and read by docker compose as the operator, never mounted. Each
credential is passed by name to the collector's container alone, as an environment variable read
once at start, so another service in the compose file gets none it does not name. The collector's
environment can be read by root, by its own uid through `/proc` (an account that runs nothing
else), and by anyone who may run `docker inspect`, who could equally read `.env` itself. The
configuration check names a missing credential by its variable and never shows a value, and a
source's error text is scrubbed of every credential value before it reaches the state file, and
so is the trace of an error logged as internal, each value as written and percent-encoded, as a
query would carry it. Every address in the configuration is held to the same form, printable with
no space and no user name or password, so that no address reaches the network layer only for its
error to quote the query it carried.
`credentials.json`, which the collector writes for the admin page, holds the names of the
credential variables and whether each holds a value, never a value, and the server never serves
it. `state.json` is served, though, and its `config.problems` names each variable that a source
needs and the environment lacks, so anyone who can open the wall can read which credentials are
missing. The names are public (the docs list them) and no value is among them. Treat `.env` as
you would the services' own configuration.

The display often hangs where guests can read it, and `state.json` is served to anyone who can
reach the page. So the collector decides how much of the streams leaves it, with `show` in
`[sources.streams]`: `names` (who is watching and what, the default), `titles` (what alone) or
`count` (how many and nothing else). The setting holds for every provider of streams: the engine
reads a user's name from the service's reply only for `names`, and nothing of a stream for
`count`; a fill that carries a field the setting holds back fails the read rather than being
passed on; and what the setting holds back is never written to `state.json`, the words of
`streaming` held through its clearing period included ([state.md](./state.md#fields)). The reply
itself still arrives whole over the network, as it always has. This holds the same for every
provider of streams, Tautulli, Plex, Tracearr and Jellyfin alike. The page cannot show what the file does not carry,
whatever its version.

The services are read through provider files ([providers.md](./providers.md)), which are data:
nothing in one runs as code. Every request a provider makes goes to the scheme, host and port of
the source's `url` with the file's path appended, with no redirect and no proxy; a file holds no
address and cannot build one, no request is built from a reply but for a session's id, and a
credential is put only into that provider's own requests, in a header, the query, a basic login or
a session login's body, never into the fill, a message or the state file. Every request is a GET
but a session's login, one POST, and its logout, one DELETE, both to that same address. A session's
id (Pi-hole's) is a credential too: the provider keeps it in memory alone and sends it only where
its file says, and it is never logged or written to the state or memory file. Technitium's API
token goes in the `Authorization` header alone, never in the query, where a token would end up in
an access log; it does not expire, so it is best made by a user of its own in no group but
Everyone, which can view but change nothing. Plex's token goes in the `X-Plex-Token` header alone,
for the same reason, though Plex would also read it from the query. Plex lists its sessions to the
server's owner alone, so the token is the owner's, and a Plex token reaches the owner's whole Plex
account rather than this one call; it belongs in `.env` and nowhere else. Tracearr's API key goes
in the `Authorization` header alone, as a bearer token, the one place Tracearr reads it. Tracearr
makes a key for its owner alone and keeps one, and the key reaches more than this one call: it
reads all of Tracearr's data and can stop a stream, so it too belongs in `.env` and nowhere else.
Jellyfin's API key goes in the `Authorization` header alone, in Jellyfin's own
`MediaBrowser Token="..."` form, never in the query. A Jellyfin API key has an administrator's
rights over all of Jellyfin, far more than reading its sessions, so it is best made for the
collector alone, under a name of its own, and kept in `.env` and nowhere else.
The certificate of
an `https` service is checked unless its section sets `verify_tls = false`, for a self-signed one;
the connection is then still encrypted, but a machine that takes the service's address on the
network could receive the credential. `--probe` prints a provider's fill with every text masked,
and its `--record` writes the service's replies, which are private, to a file of mode 600 with each
credential replaced by its field's name wherever it appears, as written or percent-encoded (in
the replies and errors too, since a service may echo an address that carries it), the session's
id by `{session.sid}`, and every text of a session login's reply masked.

Provider files of the user's own, in the providers folder beside `config.toml`
([providers.md](./providers.md#your-own-provider-files)), are held to the same rules by the same
checks, and to three more: a file whose id is a built-in provider's is left out, so a file in the
folder can never stand in for a built-in one; a link or anything but a regular file is left out,
so a name in the folder cannot point the collector at another file in its container; and at most
32 files of 64 KiB each are read. A file that fails is left out and never stops the collector or
another source. What the rules leave possible is that a file sends GETs to the address its section
names, carrying the credential its section names, which is the power `config.toml` and `.env`
already give whoever writes them. The folder is mounted read-only, and should be writable by the
operator alone, as `config.toml` is. A user's own credential reaches the collector only once the
operator names its variable in the collector's `environment`, in `compose.override.yaml`, so the
rule that the container gets only the variables it names still holds. The same goes for an entry
of `[[sources.imports]]` given a `secret` of its own, such as a second Sonarr's: its key goes in
`.env` and its name in `compose.override.yaml`, and it is scrubbed from every message as every
credential is. An entry reads the address it names with the credential it names, as a section
does, and the list is set in `config.toml` alone: the admin page shows it and cannot change it.

A generic check of `[[sources.json]]` reads the one address its entry gives, whole, through the
engine with its rules: one GET, no redirect followed, no proxy, the reply cut at 4 MiB and its
body given up once the request has run for `http_timeout_s`, however slowly the service sends it,
and the request held to a provider file's rules (no user name or password
in the address, and none of the headers a provider file cannot set). Its one header takes its
value from `.env` by name, `KW_<SECRET>_HEADER`, which reaches the collector only once
`compose.override.yaml` names it; the value is never written to the state file, the memory file or
a log, is scrubbed from every message as every credential is, and `--probe` and `--record` show
the header by name with its value masked. The check writes only its own words, and the value it
read where its `detail` asks for it, cleaned and cut to 60 characters, or where its `show` asks for
it on the wall's day line, cut to 20: what a check shows on a wall is what its entry chose to show.
The list is set in `config.toml` alone.

An entry of `[[sources.usage]]` reads the address it names through the engine with the same rules:
a provider of the usage kind at its `url`, or with `from = "json"` one GET to the address given
whole, its one header read from `.env` as `KW_<SECRET>_HEADER` and handled as a check's. The
built-in providers make these requests, and no other:

- `prometheus`: two GETs of `/api/v1/query` with a PromQL query each, no credential;
  `prometheus_basic` the same with HTTP basic credentials, `KW_PROMETHEUS_BASIC_USERNAME` and
  `KW_PROMETHEUS_BASIC_PASSWORD`, sent with every request.
- `beszel`: a POST of `KW_BESZEL_USERNAME` (the email) and `KW_BESZEL_PASSWORD` as JSON to the
  hub's `/api/collections/users/auth-with-password`, when it holds no session, and one GET of
  `/api/collections/systems/records` with the token the login gave, in `Authorization`. The token
  is kept in memory alone, like every session's id, and never written to the state file, the
  memory file, a log or a recording. The user should be one of the hub's users with the watched
  systems shared with it, never a superuser, whose token reaches the whole hub. A wrong password is
  refused credentials, with the 20-minute pause, so the collector never tries one at every read.
- `glances`: one GET of `/api/4/quicklook`, no credential; `glances_basic` the same with HTTP basic
  credentials, `KW_GLANCES_BASIC_USERNAME` and `KW_GLANCES_BASIC_PASSWORD`.

Basic credentials go with every request, in the clear over `http`: use an `https` url where the
network between is not your own. It writes to the state file only the figures of the machines it lists, under the names
the entry gives them; a machine the service reports that is not listed is ignored, and its key
is never written to the state file, the memory file or a log. The figures are kept in the running
process alone. The list is set in `config.toml` alone.

## The server's privileges

The bundled server ([server.md](./server.md)) serves the page and `state.json`, keeps the
settings saved on the displays, takes the walls' orders for the realm, and serves the admin page. It is the one part with a listening
port, so it gets less than the collector:

- No credential. From `.env`, `compose.yaml` passes it the admin page's password and the names it
  answers to, and reads its address and port to publish it. It reads the password once at start, takes it out of its
  own environment, and never logs it, answers it or writes it anywhere. It mounts `config.toml`
  and the providers folder read-only, neither of which holds a secret, and not `/proc`, the
  collector's memory or anything of the host's beyond those and two folders, which are Docker
  volumes of the install unless `.env` names host folders.
- The collector's output folder read-only, and one folder of its own, the only place it writes.
  It reads the collector's `credentials.json` there, names only, and never serves it.
- The same uid as the collector, a read-only root filesystem, no capabilities and
  `no-new-privileges`, on Docker's network for the project rather than the host's.
- It answers a request only when its `Host` is an IP address of the machine, `localhost` or a
  name in `KW_SERVER_HOSTS`, and refuses any other with 421 before reading or serving anything. A
  page on another site that points its own name at the server's address (DNS rebinding) names
  its own site in `Host`, so it can neither read `state.json` nor write a setting through a
  visitor's browser, and the origin check, which compares `Origin` with `Host`, cannot be passed
  that way.
- No other site may frame the admin page or its API (`frame-ancestors 'none'` and
  `X-Frame-Options: DENY`), so it cannot be clickjacked.
- It serves the page's files from memory, looked up by name, and two kinds of file from the
  output folder, so no address reaches anything else; the tests try the usual ways.
- A display's post to `api/displays` is an id of 32 hex characters in a body of at most 256
  bytes, under the same origin check. It records the id as seen and nothing else; the store keeps
  at most 1,000 ids, is written at most once a minute, is never served, and no post is logged.
  The collector sends the count alone, never an id.
- A write to the shared settings is JSON of at most 16 KiB, checked by the collector's own rules,
  the decorations' layout and the realm's wish list, which config.toml has no table for, by the
  server's own, and the household's dates by the collector's; and it is refused when a browser says it comes from a page at another address. It
  can change how the displays look, and also the realm's rates and its wish list, which set what
  the knight earns and what he buys, and the dates. It cannot change a source, a threshold, a device or a
  credential.
- The household's dates are names and days, birthdays among them, set on the wall's settings screen.
  `GET /api/settings` gives every one of them to anyone who can reach the server, since the walls
  have no login, so anyone who can open the display can read every name and day. `state.json` carries the name of the one that falls today, for that day alone. No
  name is in a line of the server's log or the collector's, a refused write's among them: a problem
  gives a date's place in the list. The usage counts send nothing of them, nor of the first day on
  watch.
- Spending the realm's crowns from a wall needs no password, as changing the look needs none: an
  order to `api/realm/buy` is an id of 32 hex characters and an item's long name, in a body of at
  most 256 bytes, under the same origin check, and anyone who reaches the server can send one, as
  anyone can change the rates. The realm holds no real money, and its two switches, the realm on
  and everything open, are set in `config.toml` or on the admin page, never from a wall. The
  server checks an order's form alone and appends it to `orders.json` in its folder; at most 16
  wait, each dropped once the state file answers it or after ten minutes, and a refused order is
  not logged.
- The server writes two files the collector reads for the realm: `orders.json`, the walls' orders,
  and `realm-admin.json`, a restore or a reset sent from the admin page, signed in. A restore is
  taken only when the collector's own check of the realm file finds no problem; a reset only as
  `{"really": true}`. The server never reads or writes the realm file itself: it reads the
  collector's copy in the output folder for the admin page's download, and the collector applies
  the action, keeping the file it replaces.
- The admin page changes what the collector watches, so it is behind a password of at least 12
  characters, and off without one. The password is compared in constant time, each wrong one is
  answered after a second, and five wrong in a row from one address pause signing in from that
  address, for a minute doubling to fifteen, so that one device on the LAN cannot keep the admin
  out; twenty-five in a row from any addresses pause it for every browser in the same way. The
  addresses are held in memory alone. A session is a random token in an `HttpOnly`, `SameSite=Strict`
  cookie, `Secure` behind HTTPS, lasting 30 days from its last use. The server keeps sessions in
  `sessions.json` in its folder, mode 640, each by an HMAC of its token keyed with the password,
  so the file signs nobody in and a new password ends every session. Every
  write passes the same origin check, and every change is checked by the collector's own rules
  before it is kept. A signed-in browser can point a source that sends no credential, or a
  device, at any address the host reaches, but cannot change a credential, where one is sent, a
  folder or a mount. The `url`, `from` and `verify_tls` of a source that sends a credential are
  set in `config.toml` alone, since a session that could change any of them could send the
  credential to an address of its choosing; the collector refuses those paths in `admin.json`
  itself, so a server that has been taken over cannot set them either. The backup's completion
  pattern and the lock holders are `config.toml`'s alone too. Both are regular expressions, which
  can be written to take the collector hours on one line, and the holders' are matched against
  the command lines of the processes holding locks, so a session that could set them could read
  a secret on another process's command line one character at a time through the names it
  reports. A session can still use the collector as a probe: the devices, `[sources.pi]`,
  `[sources.dns]`, `[sources.containers]` and `[sources.wan]`'s urls reach any address and port
  the host reaches, the host's loopback too while the collector is on the host's network, and the
  wall shows whether each answered. What an answer says reaches `state.json` only through
  `[sources.containers]`: a reply in the Docker API's form puts the number of containers and of
  those running in it, with the names of those unhealthy, restarting or failed, and for a failed
  one the exit code its status gives, so a service of the attacker's own choosing can write
  those names to the wall. Any other reply there shows as its status code (`HTTP 404`) or a
  fixed phrase (`response is not JSON`), and nothing a device, `[sources.pi]`, `[sources.dns]` or
  `[sources.wan]` is answered with is kept.

## The page

The page fetches `state.json`, `version.json`, the packs in `data/packs/` and, served,
`api/settings` from its own origin and nothing else, loads no third-party script, and sends nothing
anywhere but the settings chosen on its screen (the realm's rates and wish list and the household's dates among them), its
random display id, and an order the owner places on the Shop tab, an id it draws and an item's long
name posted to `api/realm/buy`, all to its own server. It never sends the purse or a price: the
collector checks both. Forced
into the demo by `?demo`, as on the website, it asks nothing under `api/` and sends nothing at all.
Only the collector contacts anything outside the host: the internet check's addresses
(`https://1.1.1.1/cdn-cgi/trace` by default), the weather's address when the weather is on, and the
usage counts when they are on. The page and the server never do. The status page's credit to
Open-Meteo is a link, opened only when someone taps it.

With the weather on, `state.json` holds the sunrise and sunset of yesterday and the coming week at
the household's location, from which anyone who can read it could work out where the house is to
within some tens of kilometres. The latitude of `[sources.weather]` also says which hemisphere the
seasons go by, with the weather on or off ([collector.md](./collector.md#seasons)): a season that is
on can show that the house is in the south, and nothing finer.

`state.json` is not public information. The bundled server is open to anyone who can reach its
port, with no login, by default; put authentication in front of it, or bind it to the loopback
address, before it is reached from beyond a network you trust, and never publish it to the
internet without a login. [server.md](./server.md#security) says how. Knightwatcher's own
password covers the admin page alone, not the walls or `state.json`.

The admin page fetches from its own server and nothing else: the schema, its settings, the shared
settings, the export and the realm file's download, and sends a realm file the owner chose on the
device only to its own server, to be restored. It never receives a credential, and sends the admin password only to
sign in.

## The website

The website at knightwatcher.io is static files behind a small Worker that logs nothing. Its pages
load nothing from another host but, once a token is set, Cloudflare Web Analytics' one script, and
its demo, the page itself under `/demo/`, is held by its own Content Security Policy to its own
files. Both hostnames are open to anyone; the site asks for no login and sets no cookie.
[site/README.md](../site/README.md) has the headers and the checks.

## Commits

Commits are made with a GitHub noreply address, set in this repository's own git configuration.
