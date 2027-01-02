/* Test harness of the identity part.
   - A scratch database per test file with the app's own migrations, and in it a schema holding copies of the real
     tables member, membership and team (LIKE ... INCLUDING ALL: same columns, checks and unique keys, but no foreign
     key, so a test plants only the rows it is about). The router's database runs with search_path set to that schema,
     so the real query runs unchanged. Dropped at the end.
   - The real router (server/app/router.ts) behind a real HTTP server on a free port. */

import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { testScratchDb } from "../../../../journeys/lib/scratch-db.ts";
import { createDatabase } from "../../db/index.ts";
import { up } from "../../migrations/runner.ts";
import { createAppRouter } from "../../router.ts";

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const ROUTES_IDENTITY = path.resolve(HERE, "..", "..", "routes", "identity");
export const FIXTURES = path.join(HERE, "fixtures");

const TABLES = ["member", "membership", "team"];

export async function scratchDatabase(tag: string) {
  const scratch = await testScratchDb({ prefix: `ms_scratch_identity_${tag}_` });
  await up({ connectionString: scratch.url, allowRemote: false });
  const schema = `zz_identity_${tag}`;
  const admin = createDatabase({ connectionString: scratch.url });
  await admin.query(`create schema ${schema}`);
  for (const t of TABLES) await admin.query(`create table ${schema}.${t} (like public.${t} including all)`);
  const sep = scratch.url.includes("?") ? "&" : "?";
  const db = createDatabase({
    connectionString: `${scratch.url}${sep}options=${encodeURIComponent(`-c search_path=${schema}`)}`
  });
  return {
    db,
    schema,
    async member(id: string, nexusIdentity: string, name: string) {
      await db.query(
        "insert into member (id, identity, identity_kind, name, unit, sample) values ($1, $2, 'nexus', $3, null, true)",
        [id, nexusIdentity, name]
      );
    },
    async team(id: string, name: string, partnerId: string | null = null) {
      await db.query(
        "insert into team (id, name, entity_id, partner_id, sample) values ($1, $2, 'entity-zz', $3, true)",
        [id, name, partnerId]
      );
    },
    async membership(id: string, memberId: string, teamId: string, role: string, effectiveFrom: string) {
      await db.query(
        "insert into membership (id, member_id, team_id, role, effective_from, sample) values ($1, $2, $3, $4, $5, true)",
        [id, memberId, teamId, role, effectiveFrom]
      );
    },
    async drop() {
      await db.close();
      await admin.close();
      await scratch.drop();
    }
  };
}

/** The real router on a real HTTP server. */
export async function serve({
  db,
  twin,
  roots
}: {
  db: import("../../db/database.ts").Database;
  twin?: boolean;
  roots?: string[];
}): Promise<{ base: string; report: () => unknown; close: () => Promise<void> }> {
  const router = await createAppRouter({ db, twin, roots });
  const server = http.createServer((req, res) => router.handle(req, res, new URL(req.url ?? "/", "http://127.0.0.1")));
  await new Promise(resolve => server.listen(0, "127.0.0.1", () => resolve(undefined)));
  const address = server.address();
  const port = typeof address === "object" && address ? address.port : 0;
  return {
    base: `http://127.0.0.1:${port}`,
    report: router.report,
    close: () =>
      new Promise(resolve => {
        server.closeAllConnections();
        server.close(() => resolve());
      })
  };
}

/** GET or POST as JSON. */
export async function call(
  base: string,
  method: string,
  pathname: string,
  { headers = {}, body }: { headers?: { [name: string]: string }; body?: unknown } = {}
) {
  const res = await fetch(`${base}${pathname}`, {
    method,
    headers: { ...(body === undefined ? {} : { "content-type": "application/json" }), ...headers },
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null, headers: res.headers };
}

export const edge = (userId: string, via: string = "session", email: string = "") => ({
  "x-vibe-auth-via": via,
  "x-vibe-user-id": userId,
  "x-vibe-user-email": email
});

export const today = () => new Date().toISOString().slice(0, 10);
export const daysFromToday = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
