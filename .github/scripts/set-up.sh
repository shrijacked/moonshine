#!/usr/bin/env bash
# Sets a machine of the public checks up: set-up.sh <node version> [postgres] [browser]. What does not wait for
# something else is fetched at the same time; the machine's own Node is enough to install with.
# Nothing is cached: fetching takes as long as reading a cache back.
set -euo pipefail
node=$1
shift
bin=$RUNNER_TEMP/bin
mkdir -p "$bin"
# before the machine's own folders, in the steps after this one too
export PATH=$bin:$RUNNER_TEMP/tools/bin:$PATH
printf '%s\n' "$RUNNER_TEMP/tools/bin" "$bin" >> "$GITHUB_PATH"

fetch_node() {
  local name=node-v$node-linux-x64
  local from=https://nodejs.org/dist/v$node
  curl -sSfL --retry 3 -o "$RUNNER_TEMP/$name.tar.gz" "$from/$name.tar.gz"
  curl -sSfL --retry 3 "$from/SHASUMS256.txt" | grep -F " $name.tar.gz" > "$RUNNER_TEMP/node.sum"
  (cd "$RUNNER_TEMP" && sha256sum --check --strict --quiet node.sum)
  tar -xzf "$RUNNER_TEMP/$name.tar.gz" -C "$RUNNER_TEMP" "$name/bin/node"
  mv "$RUNNER_TEMP/$name/bin/node" "$bin/node" # whole at once: the installs beside this use the machine's until it is there
}

# the pnpm package.json names, and the browser the Playwright it names asks for: both known before any package is here
packages() {
  local tools
  # shellcheck disable=SC2016 # node reads the quoted part
  tools=$(node -p 'const p = require("./package.json"); `${p.packageManager} playwright-core@${p.devDependencies["@playwright/test"]}`')
  # shellcheck disable=SC2086 # two names
  npm install --global --prefix "$RUNNER_TEMP/tools" --no-audit --no-fund --loglevel error $tools
  pnpm install --frozen-lockfile &
  local installs=$!
  # the libraries a browser needs are on the machine already (it ships Chrome), so no --with-deps and no apt
  if [[ " $* " == *" browser "* ]]; then playwright-core install --only-shell chromium > /dev/null; fi
  wait $installs
}

fetch_node &
jobs=($!)
packages "$@" &
jobs+=($!)
if [[ " $* " == *" postgres "* ]]; then
  .github/scripts/start-postgres.sh &
  jobs+=($!)
fi
for job in "${jobs[@]}"; do wait "$job"; done

node --version
# a browser that does not start stops the job here: some server tests skip themselves without one, and would look passed
if [[ " $* " == *" browser "* ]]; then
  node -e 'require("@playwright/test").chromium.launch().then(browser => browser.close())'
fi
