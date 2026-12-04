# Knightwatcher: the collector and the bundled server, one image. Standard library only, so the
# image is the base, the two packages and the page. compose.yaml runs the collector by default
# and the server with `python -m server`.
# The base image by digest as well as tag, so that a build gets exactly the image that was
# reviewed; Dependabot (.github/dependabot.yml) proposes the next digest.
FROM python:3.13-slim@sha256:168d3a5d10f2152f8e8d77b6843ac82c22a846cfefeef7afdf9aa630404e82a7

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

# uid and gid 10001: an account of its own, which should own nothing on the host. The three folders
# it writes in are made here and given to it, so that a Docker volume mounted on one starts as the
# image's empty folder, owned by uid 10001, and no step of the install needs root.
RUN groupadd --gid 10001 knightwatcher \
 && useradd --uid 10001 --gid 10001 --no-create-home --shell /usr/sbin/nologin knightwatcher \
 && install -d -o 10001 -g 10001 -m 0755 /out /var/lib/knightwatcher /var/lib/knightwatcher-server

WORKDIR /app
# The collector, with the settings schema it checks config.toml against.
COPY collector /app/collector
# The server, which reuses the collector's checks for the shared settings.
COPY server /app/server
COPY web /app/web
# The page is stamped with its version as tools/deploy.sh stamps a deployed copy, so that open
# displays reload themselves onto a new image. The packages are compiled at build time, since the
# root filesystem is read-only at run time.
RUN python -m server.stamp /app/web \
 && python -m compileall -q /app/collector /app/server

USER 10001:10001
ENTRYPOINT ["python", "-m", "collector"]
