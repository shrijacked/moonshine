#!/usr/bin/env bash
# Starts a Postgres for the tests from the one the machine already has, at the address DATABASE_URL names in
# .github/workflows/checks.yml: user "app", trust sign-in, this machine only. No image is downloaded.
# Nothing here outlives the job, so it does not wait for the disk (fsync and its two friends are off).
set -euo pipefail

bin=${PG_BIN:-$(ls -d /usr/lib/postgresql/*/bin | sort -V | tail -1)}
data=$RUNNER_TEMP/postgres

# the sort order of names depends on the locale: the same one on every machine
if ! grep -qiE '^en_US\.utf-?8$' <<< "$(locale -a)"; then sudo locale-gen en_US.UTF-8; fi

"$bin/initdb" --pgdata "$data" --username app --auth trust --locale en_US.UTF-8 --encoding UTF8 --no-sync > /dev/null
"$bin/pg_ctl" --pgdata "$data" --log "$RUNNER_TEMP/postgres.log" --wait start --options \
  "-p 54329 -c listen_addresses=127.0.0.1 -c unix_socket_directories= -c fsync=off -c synchronous_commit=off -c full_page_writes=off"
"$bin/createdb" --host 127.0.0.1 --port 54329 --username app app_test
"$bin/postgres" --version
