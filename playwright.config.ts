/* Playwright's configuration for the journey tests. Read by journeys/run.ts, which sets:
     JOURNEYS_FILES     JSON list of the absolute spec files to run
     JOURNEYS_BASE_URL  the running app
     JOURNEYS_RUN_DIR   the folder of this run (results, traces, screenshots)
   One worker, tests in file order: the journeys share one app and one scratch database. */

import { defineConfig } from "@playwright/test";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const runDir = process.env.JOURNEYS_RUN_DIR || path.join(os.tmpdir(), "moonshine-journeys-config-only");
const files = JSON.parse(process.env.JOURNEYS_FILES || "[]");
const executablePath = process.env.JOURNEYS_CHROMIUM;

export default defineConfig({
  testDir: path.join(here, "journeys"),
  testMatch: files.length ? files : "**/*.spec.ts",
  outputDir: path.join(runDir, "artifacts"),
  workers: 1,
  fullyParallel: false,
  retries: 0,
  timeout: 90_000,
  expect: { timeout: 10_000 },
  reporter: [[path.join(here, "journeys", "lib", "reporter.ts")]],
  use: {
    baseURL: process.env.JOURNEYS_BASE_URL,
    headless: true,
    // no step waits for an animation: a third of a run's time. A test of the movement itself asks for it back
    // (page.emulateMedia({ reducedMotion: "no-preference" }))
    contextOptions: { reducedMotion: "reduce" },
    screenshot: "only-on-failure",
    // recorded for every test and thrown away when it passes, a good part of a run's work; the public checks keep no file of a
    // run, so there it is work for nobody (a failed step prints what the browser did, journeys/lib/journey.ts)
    trace: process.env.CI ? "off" : "retain-on-failure",
    launchOptions: executablePath ? { executablePath } : {}
  }
});
