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
    screenshot: "only-on-failure",
    trace: "retain-on-failure",
    launchOptions: executablePath ? { executablePath } : {}
  }
});
