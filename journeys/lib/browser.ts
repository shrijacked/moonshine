/* The headless shell journeys launch: Playwright's pinned revision, or null when that file is missing.
   JOURNEYS_CHROMIUM, when set, is returned as given and is not checked against the pin. */

import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { z } from "zod";

export const PINNED_CHROMIUM_REVISION = "1260";
export const INSTALL_CHROMIUM = "pnpm exec playwright install chromium";

const Browsers = z.object({
  browsers: z.array(z.object({ name: z.string(), revision: z.string() }))
});

const require = createRequire(import.meta.url);

function browsersJsonPath() {
  const playwrightPkg = require.resolve("playwright/package.json");
  const fromPlaywright = createRequire(playwrightPkg);
  return path.join(path.dirname(fromPlaywright.resolve("playwright-core/package.json")), "browsers.json");
}

function cacheDir() {
  const env = process.env.PLAYWRIGHT_BROWSERS_PATH;
  let dir: string;
  if (env === "0") dir = path.join(path.dirname(browsersJsonPath()), ".local-browsers");
  else if (env) dir = env;
  else if (process.platform === "darwin") dir = path.join(os.homedir(), "Library", "Caches", "ms-playwright");
  else if (process.env.XDG_CACHE_HOME) dir = path.join(process.env.XDG_CACHE_HOME, "ms-playwright");
  else dir = path.join(os.homedir(), ".cache", "ms-playwright");
  if (!path.isAbsolute(dir)) dir = path.resolve(process.env.INIT_CWD || process.cwd(), dir);
  return dir;
}

function executableRels() {
  if (process.platform === "darwin")
    return [
      "chrome-headless-shell-mac-arm64/chrome-headless-shell",
      "chrome-headless-shell-mac-x64/chrome-headless-shell"
    ];
  if (process.platform === "linux")
    return [
      "chrome-headless-shell-linux64/chrome-headless-shell",
      "chrome-headless-shell-linux-arm64/chrome-headless-shell"
    ];
  return [];
}

function pinnedRevision() {
  const raw: unknown = JSON.parse(readFileSync(browsersJsonPath(), "utf8"));
  const parsed = Browsers.parse(raw);
  const shell = parsed.browsers.find(b => b.name === "chromium-headless-shell");
  if (!shell || shell.revision !== PINNED_CHROMIUM_REVISION)
    throw new Error(
      `playwright-core pins chromium-headless-shell ${shell?.revision ?? "none"}, not ${PINNED_CHROMIUM_REVISION}`
    );
  return shell.revision;
}

/** Absolute path of the headless shell journeys must launch, or null when the pin is missing.
    JOURNEYS_CHROMIUM, when set, is returned as given and is not checked against the pin. */
export function journeysChromium(): string | null {
  const override = process.env.JOURNEYS_CHROMIUM;
  if (typeof override === "string" && override !== "") return override;
  const revision = pinnedRevision();
  const dir = path.join(cacheDir(), `chromium_headless_shell-${revision}`);
  for (const rel of executableRels()) {
    const exe = path.join(dir, rel);
    if (existsSync(exe)) return exe;
  }
  return null;
}
