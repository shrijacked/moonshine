/* The demo's own server reads, judges and finds by what is written: every value of a reading stands in the text, every verdict on a line of
   the profile. Invented data only. Run: node --test public/app/demo-server/demo-server.test.ts */
import assert from "node:assert/strict";
import { test } from "node:test";
import { EXAMPLES } from "./examples.ts";
import { find } from "./find.ts";
import { judge } from "./judge.ts";
import { levelsFor } from "./levels.ts";
import { inCrm, pool } from "./pool.ts";
import { readNeed } from "./read-text.ts";
import { flat } from "./words.ts";

const TEXTS = [
  ...EXAMPLES.map(e => e.text),
  "Nous cherchons un comptable à Lyon, 3 ans d'expérience, TVA et clôture mensuelle.",
  "nurse in Ghent",
  "We need somebody who can help us grow."
];

test("nothing is read that the text does not say: each criterion quotes it, each place, language and year is in it", () => {
  for (const text of TEXTS) {
    const r = readNeed(text);
    for (const c of r.criteria ?? []) assert.ok(text.includes(c.quote ?? "?"), `${c.name}: ${c.quote}`);
    for (const v of [...(r.search?.location ?? []), ...(r.search?.languages ?? [])])
      assert.ok(typeof v === "object" && flat(text).includes(flat(String(v.from)).slice(0, 4)), JSON.stringify(v));
    if (r.title) assert.ok(flat(text).includes(flat(r.title)), r.title);
  }
  assert.deepEqual(readNeed(TEXTS.at(-1) ?? "").criteria, []);
});

test("the three examples each find people of the job, and the first ones hold it", () => {
  for (const e of EXAMPLES) {
    const r = readNeed(e.text),
      words = r.search?.keywords?.[0]?.en?.map(String) ?? [],
      people = find({ fields: { key: { inc: words, groups: [words] } } }, 22);
    assert.ok(people.length >= 20, e.title);
    assert.ok(words.includes(people[0].person.title ?? ""), `${e.title}: ${people[0].person.title}`);
  }
});

test("a field more never finds somebody it leaves out", () => {
  const all = find({ titles: ["Backend Engineer"] }),
    without = find({
      titles: ["Backend Engineer"],
      fields: { titles: { inc: ["Backend Engineer"] }, lang: { exc: ["German"] } }
    });
  assert.ok(all.length > without.length);
  assert.ok(without.every(o => !o.person.languages?.includes("German")));
});

test("a verdict stands on the profile: a language not listed is not met, one thing not written is not stated", () => {
  const p = { languages: [{ name: "Dutch", level: "Native" }], years_total: 4, positions: [], skills: ["SAP"] };
  assert.equal(judge(p, "Dutch").status, "met");
  assert.equal(judge(p, "French").status, "not met");
  assert.equal(judge(p, "French and Dutch").status, "not met", "one of two is not both");
  assert.equal(judge(p, "French or Dutch").status, "met");
  assert.equal(judge(p, "Kafka").status, "not stated");
  assert.deepEqual(judge(p, "SAP").evidence, ["Skills: SAP"]);
  assert.equal(judge(p, "10 years of experience").status, "not met");
});

test("the pool has whole profiles, and nobody twice", () => {
  const all = [...pool(), ...inCrm()].map(o => o.person);
  assert.equal(new Set(all.map(p => p.name)).size, all.length);
  /* the numbers kept for invented people */
  find({ titles: ["Head Nurse"], locations: ["Lyon, France"] });
  for (const o of pool()) {
    const [country, area, rest = ""] = (o.person.phoneNumbers?.[0] ?? "").split(" ");
    assert.deepEqual([country, area, rest.slice(0, 3), rest.length], ["+44", "7700", "900", 6], o.person.name);
  }
  for (const p of all) assert.ok(p.experience?.length && p.education?.length && p.skills?.length && p.summary, p.name);
});

test("a whole visit's text: both languages, the years alone, the place first, and levels that say something", () => {
  const r = readNeed(
      "Head Nurse for an intensive care unit in Lyon. You have 6 years of experience, you manage a team of 20 nurses and you speak French and English. Night planning is a plus."
    ),
    names = r.criteria?.map(c => c.name ?? "") ?? [],
    words = r.search?.keywords?.[0]?.en?.map(String) ?? [],
    near = find({ fields: { key: { inc: words, groups: [words] }, loc: { inc: ["Lyon, France"] } } }, 12);
  for (const name of ["English and French", "6 years of experience", "Team leadership", "Lives near Lyon"])
    assert.ok(names.includes(name), `${name} in ${names.join(", ")}`);
  assert.deepEqual(
    near.slice(0, 4).map(o => o.town),
    ["Lyon", "Lyon", "Lyon", "Lyon"]
  );
  for (const name of names) assert.equal(new Set(levelsFor(name).map(l => l.t)).size, 4, name);
});

test("a place asked never finds more than the same search with none", () => {
  for (const title of ["Head Nurse", "Backend Engineer", "Contract Manager"])
    for (const place of ["Lyon, France", "Ghent, Belgium", "Warsaw, Poland"])
      assert.ok(
        find({ titles: [title], locations: [place] }).length <= find({ titles: [title] }).length,
        `${title}, ${place}`
      );
});
