/* Copy keys from the old provider-keys row into the Connections store. The old row stays. A box already in the
   Connections store wins. A box that does not open is skipped. No key, DSN or box is logged. */

import type { Database, Queryable, Rows } from "../../db/database.ts";
import { last4 } from "../../../connectors/keys.ts";
import { loadSettings } from "../../../settings/load.ts";
import { masterSecret, open, seal, STORE_KEY } from "../../adapters/providers/store.ts";
import { CHOICE_KEY } from "./connector-choice.ts";
import { KEYS_DOC, readDoc, writeConnectorEntry } from "./connector-keys.ts";

const MAP = [
  ["unipile", "messaging/unipile"],
  ["pdl", "people-search/pdl"],
  ["renidly", "people-search/renidly"]
] as const;

const LOG = "migrate-provider-keys";
const PEOPLE = new Set(["pdl", "renidly"]);

const rec = (v: unknown): v is { [k: string]: unknown } => !!v && typeof v === "object" && !Array.isArray(v);

async function readRow(db: Queryable, key: string) {
  const { rows }: Rows<{ value: unknown }> = await db.query("select value from app_state where key = $1", [key]);
  return rows[0]?.value;
}

/** Copy missing Connections boxes from the old provider-keys row. Safe to run again. */
export async function migrateProviderKeys(db: Database) {
  const secret = masterSecret();
  if (!secret.secret) return;
  await db.transaction(async tx => {
    await tx.query("select pg_advisory_xact_lock(hashtext($1))", [KEYS_DOC]);
    const old = await readRow(tx, STORE_KEY);
    const doc = await readDoc(tx);
    if (rec(old)) {
      for (const [from, to] of MAP) {
        const part = old[from];
        if (!rec(part) || !rec(part.box)) continue;
        if (doc[to]?.box) {
          console.log(`${LOG}: kept typed ${to}`);
          continue;
        }
        const opened = open(secret.secret, from, {
          n: String(part.box.n ?? ""),
          t: String(part.box.t ?? ""),
          c: String(part.box.c ?? "")
        });
        if (opened == null) {
          console.log(`${LOG}: ${to} did not open`);
          continue;
        }
        await writeConnectorEntry(
          tx,
          to,
          {
            ...doc[to],
            box: seal(secret.secret, to, opened),
            last4: last4(opened),
            by: "migrate-provider-keys",
            at: new Date().toISOString()
          },
          "migrate-provider-keys"
        );
      }
    }
    const file = loadSettings().connectors["people-search"];
    if (!PEOPLE.has(file ?? "")) return;
    const choices = await readRow(tx, CHOICE_KEY);
    if (rec(choices) && choices["people-search"] != null) return;
    const people = rec(old) ? old.people : undefined;
    const name = rec(people) && typeof people.provider === "string" ? people.provider : "";
    if (!PEOPLE.has(name)) return;
    await tx.query(
      `insert into app_state (key, value, updated_by) values ($1, $2::jsonb, $3)
       on conflict (key) do update set value = app_state.value || excluded.value, updated_at = now(), updated_by = excluded.updated_by`,
      [
        CHOICE_KEY,
        JSON.stringify({ "people-search": { name, by: "migrate-provider-keys", at: new Date().toISOString() } }),
        "migrate-provider-keys"
      ]
    );
  });
}
