/* Tests of the pinned headless shell journeys launch. Run: node --test journeys/lib/browser.test.ts
   Invented cache folders only. */

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { journeysChromium } from "./browser.ts";

const here = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(here, "../..");

const saved = {
  browsers: process.env.PLAYWRIGHT_BROWSERS_PATH,
  chromium: process.env.JOURNEYS_CHROMIUM
};

function restore() {
  if (saved.browsers === undefined) delete process.env.PLAYWRIGHT_BROWSERS_PATH;
  else process.env.PLAYWRIGHT_BROWSERS_PATH = saved.browsers;
  if (saved.chromium === undefined) delete process.env.JOURNEYS_CHROMIUM;
  else process.env.JOURNEYS_CHROMIUM = saved.chromium;
}

test("a stale cache is not chosen", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "journeys-browser-"));
  try {
    const linux = path.join(dir, "chromium_headless_shell-1208", "chrome-headless-shell-linux64");
    mkdirSync(linux, { recursive: true });
    writeFileSync(path.join(linux, "chrome-headless-shell"), "");
    if (process.platform === "darwin") {
      const mac = path.join(dir, "chromium_headless_shell-1208", "chrome-headless-shell-mac-arm64");
      mkdirSync(mac, { recursive: true });
      writeFileSync(path.join(mac, "chrome-headless-shell"), "");
    }
    process.env.PLAYWRIGHT_BROWSERS_PATH = dir;
    delete process.env.JOURNEYS_CHROMIUM;
    assert.equal(journeysChromium(), null);
  } finally {
    restore();
    rmSync(dir, { recursive: true, force: true });
  }
});

test("the pin is the headless shell, not Chrome for Testing", () => {
  delete process.env.JOURNEYS_CHROMIUM;
  delete process.env.PLAYWRIGHT_BROWSERS_PATH;
  try {
    let found = journeysChromium();
    if (found === null) {
      const installed = spawnSync("pnpm", ["exec", "playwright", "install", "chromium"], {
        cwd: REPO,
        stdio: "inherit"
      });
      assert.equal(installed.status, 0);
      found = journeysChromium();
    }
    assert.ok(found);
    assert.equal(existsSync(found), true);
    assert.match(found, /chromium_headless_shell-1260/);
    assert.doesNotMatch(found, /Google Chrome for Testing/);
  } finally {
    restore();
  }
});

test("JOURNEYS_CHROMIUM wins even when the pin is missing", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "journeys-browser-"));
  try {
    process.env.PLAYWRIGHT_BROWSERS_PATH = dir;
    process.env.JOURNEYS_CHROMIUM = "/tmp/invented-chromium";
    assert.equal(journeysChromium(), "/tmp/invented-chromium");
  } finally {
    restore();
    rmSync(dir, { recursive: true, force: true });
  }
});
