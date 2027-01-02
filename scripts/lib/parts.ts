/* Splits long runs over machines that work at the same time: `--part 2/4` names the part this machine takes.
   Used by scripts/lib/test-tasks.ts and journeys/run.ts. */
import { readFileSync } from "node:fs";
import { z } from "zod";

/** A file of seconds by name: scripts/test-seconds.json, journeys/seconds.json. */
export const readSeconds = (file: string) =>
  z.record(z.string(), z.number().positive()).parse(JSON.parse(readFileSync(file, "utf8")));

/** Deals groups of files over `of` parts, the longest group first onto the part with the least to do. A group stays
    whole. The same input gives the same parts on every machine, so each file is in exactly one of them. */
export function dealParts(groups: { name: string; seconds: number }[][], of: number): string[][] {
  const parts = Array.from({ length: of }, () => ({ names: new Array<string>(), seconds: 0 }));
  const sized = groups
    .filter(g => g.length)
    .map(g => ({ names: g.map(f => f.name), seconds: g.reduce((sum, f) => sum + f.seconds, 0) }))
    .sort((a, b) => b.seconds - a.seconds || (a.names[0] < b.names[0] ? -1 : 1));
  for (const group of sized) {
    const part = parts.reduce((least, p) => (p.seconds < least.seconds ? p : least));
    part.names.push(...group.names);
    part.seconds += group.seconds;
  }
  return parts.map(p => p.names);
}

/** `--part <n>/<of>` of a command line, or null when it names none. */
export function partArg(args: string[]): { n: number; of: number } | null {
  const at = args.indexOf("--part");
  if (at < 0) return null;
  const [, n, of] = /^(\d+)\/(\d+)$/.exec(args[at + 1] ?? "") ?? [];
  if (!n || +n < 1 || +n > +of) throw new Error("--part takes <n>/<of>, for example 1/3");
  return { n: +n, of: +of };
}
