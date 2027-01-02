/* node --test scripts/lib/parts.test.ts : the dealing of files over machines, and the --part argument. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { dealParts, partArg } from "./parts.ts";

const one = (name: string, seconds: number) => [{ name, seconds }];

test("each file is in exactly one part, whatever the number of parts", () => {
  const groups = Array.from({ length: 23 }, (_, i) => one(`f${i}`, (i * 7) % 11));
  for (const count of [1, 2, 3, 30]) {
    const parts = dealParts(groups, count);
    assert.equal(parts.length, count);
    assert.deepEqual(parts.flat().sort(), groups.map(g => g[0].name).sort());
  }
});

test("the longest go first, onto the part with the least to do", () => {
  const groups = [one("a", 1), one("b", 2), one("c", 3), one("d", 10)];
  assert.deepEqual(dealParts(groups, 2), [["d"], ["c", "b", "a"]]);
});

test("a group stays in one part, and the order of the input changes nothing", () => {
  const world = [
    { name: "w1", seconds: 4 },
    { name: "w2", seconds: 4 }
  ];
  const groups = [one("a", 5), world, one("b", 5), []];
  assert.deepEqual(dealParts(groups, 2), [
    ["w1", "w2"],
    ["a", "b"]
  ]);
  assert.deepEqual(dealParts([...groups].reverse(), 2), dealParts(groups, 2));
});

test("--part: read, absent, and refused when it is not a part", () => {
  assert.deepEqual(partArg(["--passing", "--part", "2/3"]), { n: 2, of: 3 });
  assert.equal(partArg(["--passing"]), null);
  for (const wrong of ["0/3", "4/3", "x", ""]) assert.throws(() => partArg(["--part", wrong]), /takes <n>\/<of>/);
  assert.throws(() => partArg(["--part"]), /takes <n>\/<of>/);
});
