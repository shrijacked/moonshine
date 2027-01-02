/* Copy old provider keys into the Connections store. Invented keys only. A scratch database of the server DATABASE_URL names.
   Run: DATABASE_URL=... node --test server/app/usecases/connections/tests/migrate-provider-keys.test.ts */
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { randomBytes } from "node:crypto";
import { fileURLToPath, pathToFileURL } from "node:url";
import { STATE_SQL } from "../../../crm-copy/schema.ts";
import { createDatabase } from "../../../db/database.ts";
import { testDatabaseUrl } from "../../../db/test-server.ts";
import { KEYS_DOC, readDoc } from "../connector-keys.ts";
import { CHOICE_KEY } from "../connector-choice.ts";
import { STORE_KEY, open, seal } from "../../../adapters/providers/store.ts";
import { forgetSettings, ROOT } from "../../../../settings/load.ts";

const here = path.dirname(fileURLToPath(import.meta.url));
const { migrateProviderKeys } = await import(pathToFileURL(path.join(here, "../migrate-provider-keys.ts")).href);

const SCRATCH = `ms_scratch_migrate_keys_t${process.pid}`;
const skip = process.env.DATABASE_URL ? false : "DATABASE_URL is not set";
const admin = skip ? null : createDatabase({ connectionString: testDatabaseUrl("postgres") });
const db = createDatabase({ connectionString: skip ? undefined : testDatabaseUrl(SCRATCH) });
const SECRET = randomBytes(32).toString("base64");
const KEYS = {
  unipile: "invented-unipile-key-6043",
  pdl: "invented-pdl-key-5932",
  renidly: "invented-renidly-key-4821"
};

const settingsWith = (people: string) => {
  const dir = mkdtempSync(path.join(tmpdir(), "ms-migrate-"));
  const file = path.join(dir, "moonshine.settings.yaml");
  const text = readFileSync(path.join(ROOT, "moonshine.settings.yaml"), "utf8").replace(
    /people-search: sample/,
    `people-search: ${people}`
  );
  writeFileSync(file, text);
  process.env.MOONSHINE_SETTINGS = file;
  forgetSettings();
  return file;
};

const secretOf = () => Buffer.from(SECRET, "base64");

async function plantOld(parts: { [name: string]: string }, people?: string) {
  const secret = secretOf();
  const row: { [name: string]: unknown } = {};
  for (const [name, key] of Object.entries(parts))
    row[name] = { box: seal(secret, name, key), last4: key.slice(-4), by: "invented", at: "2026-12-01T00:00:00.000Z" };
  if (people) row.people = { provider: people, by: "invented", at: "2026-12-01T00:00:00.000Z" };
  await db.query(
    `insert into app_state (key, value, updated_by) values ($1, $2::jsonb, 'invented')
     on conflict (key) do update set value = excluded.value, updated_at = now()`,
    [STORE_KEY, JSON.stringify(row)]
  );
}

const opened = (doc: Awaited<ReturnType<typeof readDoc>>, id: string) => {
  const box = doc[id]?.box;
  assert.ok(box, `${id} has no box`);
  return open(secretOf(), id, box);
};

const oldRow = async () =>
  (await db.query<{ value: unknown }>("select value from app_state where key = $1", [STORE_KEY])).rows[0]?.value;
const choice = async () =>
  (
    await db.query<{ value: { "people-search"?: { name?: string } } }>("select value from app_state where key = $1", [
      CHOICE_KEY
    ])
  ).rows[0]?.value;

before(async () => {
  if (!admin) return;
  await admin.query(`create database ${SCRATCH}`);
  await db.query(STATE_SQL);
});
after(async () => {
  forgetSettings();
  delete process.env.MOONSHINE_SETTINGS;
  delete process.env.APP_KEYS_SECRET;
  if (!admin) return;
  await db.close();
  await admin.query(`drop database if exists ${SCRATCH}`);
  await admin.close();
});

test(
  "old sealed keys are copied into the Connections store, and a people-search pick is written when the file names pdl",
  {
    skip
  },
  async () => {
    process.env.APP_KEYS_SECRET = SECRET;
    settingsWith("pdl");
    await plantOld(KEYS, "pdl");
    const before = await oldRow();
    await migrateProviderKeys(db);
    const doc = await readDoc(db);
    assert.equal(opened(doc, "messaging/unipile"), KEYS.unipile);
    assert.equal(String(opened(doc, "messaging/unipile")).includes("|"), false);
    assert.equal(opened(doc, "people-search/pdl"), KEYS.pdl);
    assert.equal(opened(doc, "people-search/renidly"), KEYS.renidly);
    assert.equal((await choice())?.["people-search"]?.name, "pdl");
    assert.deepEqual(await oldRow(), before);
  }
);

test("when the settings file names sample, the keys copy and no people-search pick is written", { skip }, async () => {
  process.env.APP_KEYS_SECRET = SECRET;
  settingsWith("sample");
  await db.query("delete from app_state where key = $1", [CHOICE_KEY]);
  await db.query("delete from app_state where key = $1", [KEYS_DOC]);
  await plantOld(KEYS, "pdl");
  await migrateProviderKeys(db);
  const doc = await readDoc(db);
  assert.equal(opened(doc, "messaging/unipile"), KEYS.unipile);
  assert.equal(await choice(), undefined);
});

test("a second migrate copies nothing new", { skip }, async () => {
  process.env.APP_KEYS_SECRET = SECRET;
  settingsWith("pdl");
  await plantOld(KEYS, "pdl");
  await migrateProviderKeys(db);
  const first = await readDoc(db);
  await migrateProviderKeys(db);
  assert.deepEqual(await readDoc(db), first);
});

test("a Connections box already present is left, even when the old key differs", { skip }, async () => {
  process.env.APP_KEYS_SECRET = SECRET;
  settingsWith("pdl");
  await plantOld(KEYS, "pdl");
  const kept = "invented-unipile-kept-1111";
  await db.query(
    `insert into app_state (key, value, updated_by) values ($1, $2::jsonb, 'invented')
     on conflict (key) do update set value = excluded.value`,
    [
      KEYS_DOC,
      JSON.stringify({
        "messaging/unipile": { box: seal(secretOf(), "messaging/unipile", kept), last4: "1111", by: "invented" }
      })
    ]
  );
  await migrateProviderKeys(db);
  const doc = await readDoc(db);
  assert.equal(opened(doc, "messaging/unipile"), kept);
});

test("an old box that does not open is skipped, and the other keys still copy", { skip }, async () => {
  process.env.APP_KEYS_SECRET = SECRET;
  settingsWith("sample");
  await db.query("delete from app_state where key = $1", [KEYS_DOC]);
  await plantOld(KEYS);
  const row = await oldRow();
  assert.ok(row && typeof row === "object");
  const broken = { ...row, unipile: { box: { n: "aa", t: "bb", c: "cc" }, last4: "0000" } };
  await db.query("update app_state set value = $2::jsonb where key = $1", [STORE_KEY, JSON.stringify(broken)]);
  await migrateProviderKeys(db);
  const doc = await readDoc(db);
  assert.equal(doc["messaging/unipile"]?.box, undefined);
  assert.equal(opened(doc, "people-search/pdl"), KEYS.pdl);
});

test("copying a key keeps paid and test already on an entry that has no box", { skip }, async () => {
  process.env.APP_KEYS_SECRET = SECRET;
  settingsWith("pdl");
  await db.query("delete from app_state where key = $1", [KEYS_DOC]);
  await plantOld(KEYS, "pdl");
  const paid = { by: "invented-admin", at: "2026-12-02T00:00:00.000Z" };
  const tested = { state: "connected", at: "2026-12-02T00:00:00.000Z" };
  await db.query(
    `insert into app_state (key, value, updated_by) values ($1, $2::jsonb, 'invented')
     on conflict (key) do update set value = excluded.value`,
    [KEYS_DOC, JSON.stringify({ "people-search/pdl": { paid, test: tested } })]
  );
  await migrateProviderKeys(db);
  const doc = await readDoc(db);
  assert.equal(opened(doc, "people-search/pdl"), KEYS.pdl);
  assert.deepEqual(doc["people-search/pdl"]?.paid, paid);
  assert.deepEqual(doc["people-search/pdl"]?.test, tested);
});

test("with no APP_KEYS_SECRET, both rows stay as they are", { skip }, async () => {
  delete process.env.APP_KEYS_SECRET;
  settingsWith("pdl");
  await db.query("delete from app_state where key = $1", [KEYS_DOC]);
  await plantOld(KEYS, "pdl");
  const beforeOld = await oldRow();
  await migrateProviderKeys(db);
  assert.deepEqual(await oldRow(), beforeOld);
  assert.equal((await db.query("select value from app_state where key = $1", [KEYS_DOC])).rows[0], undefined);
});
