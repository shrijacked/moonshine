/* The PDL query builder lives in this folder, and the same criteria still build the same query. Invented criteria only. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { criteriaPlanOf } from "./lib/query.ts";

const empty = {
  titles: [],
  skills: [],
  locations: [],
  companies: [],
  languages: [],
  industries: [],
  keywords: [],
  yearsMin: null
};

test("query.ts does not import the people-search route", () => {
  const src = readFileSync(new URL("./lib/query.ts", import.meta.url), "utf8");
  assert.equal(src.includes("server/app/routes/v3/people-search.ts"), false);
});

test("titles only build the same query", () => {
  assert.deepEqual(criteriaPlanOf({ ...empty, titles: ["Invented planner"] }), {
    query: { bool: { must: [{ match_phrase: { "job_title.text": "invented planner" } }] } },
    notSearched: []
  });
});

test("a title and Belgium build the same query", () => {
  assert.deepEqual(criteriaPlanOf({ ...empty, titles: ["Invented planner"], locations: ["Belgium"] }), {
    query: {
      bool: {
        must: [
          { match_phrase: { "job_title.text": "invented planner" } },
          { bool: { should: [{ terms: { location_country: ["belgium"] } }] } }
        ]
      }
    },
    notSearched: []
  });
});

test("a field PDL cannot search is named beside the title query", () => {
  assert.deepEqual(
    criteriaPlanOf({
      ...empty,
      titles: ["Invented planner"],
      fields: { work: { inc: ["Remote"], exc: [], range: null } }
    }),
    {
      query: { bool: { must: [{ match_phrase: { "job_title.text": "invented planner" } }] } },
      notSearched: [{ id: "work", label: "Workplace types", reason: "People Data Labs has nothing to search this by" }]
    }
  );
});

test("empty criteria are refused", () => {
  assert.throws(() => criteriaPlanOf(empty), { code: "invalid" });
});

test("the route and PDL clean the same fields and the same keyword groups", async () => {
  const route = await import("../../../server/app/routes/v3/people-search.ts");
  const pdl = await import("./lib/build-query.ts");
  const fields = { titles: { inc: ["Invented planner"], exc: [], range: null } };
  assert.deepEqual(route.cleanFields(fields), pdl.cleanFields(fields));
  assert.deepEqual(route.keyGroupsOf([["Invented word"]], []), pdl.keyGroupsOf([["Invented word"]], []));
});
