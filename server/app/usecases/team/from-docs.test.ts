/* Document figures for Team and Inbox. Invented names only. */

import { test } from "node:test";
import assert from "node:assert/strict";
import { fakeDatabase } from "../../db/fake-database.ts";
import { liveStageSchema } from "../../../../src/contracts/screens/api-inbox.ts";
import { interviewsThisWeekOf, loadDocs, openNeedsOf, type NeedDoc, type PersonDoc } from "./from-docs.ts";

const lead = "Lena Lead";
const other = "Ruben Recruiter";

test("a closed need is not counted", () => {
  const needs: NeedDoc[] = [
    { id: "need-closed", need: "Closed need", state: "closed", own: [{ n: lead }] },
    { id: "need-open", need: "Open need", state: "open", own: [{ n: lead }] }
  ];
  assert.equal(openNeedsOf(needs, lead, false), 1);
});

test("a lead owns every open need; a recruiter owns the needs that name them", () => {
  const needs: NeedDoc[] = [
    { id: "need-a", need: "Need A", state: "open", own: [{ n: lead }] },
    { id: "need-b", need: "Need B", state: "open", own: [{ n: other }] }
  ];
  assert.equal(openNeedsOf(needs, lead, true), 2);
  assert.equal(openNeedsOf(needs, other, false), 1);
});

test("Monday boundary: only the interview that falls this week in Europe/Brussels counts", () => {
  const needs: NeedDoc[] = [
    {
      id: "7",
      need: "Need week",
      state: "open",
      own: [{ n: lead }],
      added: [{ id: "p-mon" }, { id: "p-sun" }]
    }
  ];
  const people: PersonDoc[] = [
    { id: "p-mon", o01on: { "7": { "4": "2026-12-20T23:30:00Z" } } },
    { id: "p-sun", o01on: { "7": { "4": "2026-12-20T20:00:00Z" } } }
  ];
  const now = new Date("2026-12-23T12:00:00Z");
  assert.equal(interviewsThisWeekOf(needs, people, lead, true, "Europe/Brussels", now), 1);
});

test("who came to an interview this week is found without reading every person for every need", () => {
  let read = 0;
  const people: PersonDoc[] = Array.from({ length: 7500 }, (_, i) => ({
    get id() {
      read++;
      return `per_${i}`;
    },
    o01on: i % 50 === 0 ? { [String(Math.floor(i / 50))]: { "4": "2026-12-22T08:00:00Z" } } : {}
  }));
  const needs: NeedDoc[] = Array.from({ length: 150 }, (_, i) => {
    const added = Array.from({ length: 50 }, (_, k) => ({ id: `id:per_${i * 50 + k}` }));
    return { id: String(i), need: `Invented role ${i}`, state: "open", own: [{ n: lead }], added };
  });
  const now = new Date("2026-12-23T12:00:00Z");
  assert.equal(interviewsThisWeekOf(needs, people, lead, true, "Europe/Brussels", now), 150);
  assert.ok(read < 200_000, `${read} reads of 7,500 people for 150 needs`);
});

test("the Inbox documents are read in one statement", async () => {
  let n = 0;
  const db = fakeDatabase(() => {
    n++;
    return [];
  });
  await loadDocs(db);
  assert.equal(n, 1);
});

test("a nameless recruiter, a null step and an empty place are skipped, and the other figures stay", async () => {
  const db = fakeDatabase(() => [
    {
      key: "x.needs",
      value: {
        d: [
          {
            id: "need-keep",
            need: "Kept need",
            state: "open",
            own: [{ n: lead }, { role: "recruiter" }],
            added: [{ id: "p-keep" }]
          },
          { id: "need-other", need: "Other need", state: "open", own: [{ n: other }] }
        ]
      }
    },
    {
      key: "data",
      value: {
        d: {
          people: [{ id: "p-keep", o01st: { "need-keep": null, "need-other": 1 } }, null, { id: "p-two" }]
        }
      }
    }
  ]);
  const docs = await loadDocs(db);
  assert.equal(docs.needs?.length, 2);
  assert.deepEqual(docs.needs?.[0]?.own, [{ n: lead }]);
  assert.equal(docs.people?.length, 2);
  assert.equal(docs.people?.[0]?.id, "p-keep");
  assert.equal(docs.people?.[0]?.o01st?.["need-other"], 1);
  assert.equal(openNeedsOf(docs.needs ?? [], lead, true), 2);
});

test("an unreadable needs document leaves the needs unread and keeps the people", async () => {
  const db = fakeDatabase(() => [
    { key: "x.needs", value: "nope" },
    { key: "data", value: { d: { people: [{ id: "p-keep" }] } } }
  ]);
  const docs = await loadDocs(db);
  assert.equal(docs.needs, null);
  assert.equal(docs.people?.length, 1);
});

test("a renamed stage name is a live stage", () => {
  assert.equal(liveStageSchema.safeParse("Screening").success, true);
  assert.equal(liveStageSchema.safeParse("").success, false);
});

test("a skipped person is not counted in interviews this week", () => {
  const needs: NeedDoc[] = [
    { id: "7", need: "Need week", state: "open", own: [{ n: lead }], added: [{ id: "p-skip" }, { id: "p-keep" }] }
  ];
  const people: PersonDoc[] = [
    { id: "p-skip", o01on: { "7": { "4": "2026-12-22T08:00:00Z" } }, o01skip: { "7": { why: "invented" } } },
    { id: "p-keep", o01on: { "7": { "4": "2026-12-22T08:00:00Z" } } }
  ];
  const now = new Date("2026-12-23T12:00:00Z");
  assert.equal(interviewsThisWeekOf(needs, people, lead, true, "Europe/Brussels", now), 1);
});
