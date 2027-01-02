#!/usr/bin/env node
/* The hook .claude/settings.json runs after a coding agent writes a file: Vite+ formats that one file, as
   `pnpm run format` would. The hook hands the file's path over as JSON on the standard input.
   It always exits 0 and prints nothing: spaces are no reason to stop the agent, and the public checks look at them
   again. With the packages not installed, or for a file outside this copy, it does nothing. */
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const VP = path.join(ROOT, "node_modules/vite-plus/bin/vp");

try {
  const { tool_input }: { tool_input?: { file_path?: string } } = JSON.parse(readFileSync(0, "utf8"));
  const file = path.relative(ROOT, path.resolve(ROOT, tool_input?.file_path ?? ""));
  if (file && !file.startsWith("..") && !path.isAbsolute(file) && existsSync(VP))
    spawnSync(process.execPath, [VP, "fmt", "--no-error-on-unmatched-pattern", file], { cwd: ROOT });
} catch {
  // no JSON, or no path in it: nothing to format
}
