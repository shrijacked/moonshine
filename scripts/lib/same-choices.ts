/* Where an answer of an AI step chooses otherwise than the expected one (docs/ai-steps.md, "Same choices").
   A model writes its own sentences, so a right answer is seldom equal in every field. What has to be equal is what the
   app acts on: every yes or no, every word from a fixed list, every id, every date, and whether a value is there at
   all. Numbers and free sentences are not compared.
   A list whose items hold a yes or no, a fixed word, an id or a date is compared item by item: by id where every item
   has an id of its own (the texts of write-reasons, whose order says nothing), else in order. Of any other list, only
   whether it is empty: its items have nothing to pair them by.

   choiceFaults(answered, expected, schema) -> ["<path>: expected <value>, the runner answered <value>"]
   An answer that does not hold in the format makes no comparable choice: its faults against the format come back. */

import { isDeepStrictEqual } from "node:util";
import { resolve, validate, where } from "./json-schema.ts";
import type { Schema } from "./json-schema.ts";

type Form = Exclude<Schema, boolean>;

const DAY = "^\\d{4}-\\d{2}-\\d{2}$";
const isId = (name: string) => name === "id" || name.endsWith("_id") || name.endsWith("Id");
const isEmpty = (v: unknown) => v === undefined || v === null || v === "" || (Array.isArray(v) && v.length === 0);
const isObject = (v: unknown): v is { [name: string]: unknown } =>
  typeof v === "object" && v !== null && !Array.isArray(v);
/** The id of an item that has one of its own, as the texts of write-reasons do. */
const idOf = (v: unknown) => (isObject(v) && typeof v.id === "string" ? v.id : undefined);
const said = (v: unknown) => (v === undefined ? "nothing" : JSON.stringify(v));

/** The formats, with the ones they point at and their alternatives, as one flat list. */
function formsOf(schemas: (Schema | undefined)[], root: Schema): Form[] {
  return schemas.flatMap(s => {
    if (s === undefined || typeof s === "boolean") return [];
    const under = [...(s.anyOf ?? []), ...(s.oneOf ?? []), ...(s.allOf ?? [])];
    return [s, ...formsOf(s.$ref === undefined ? under : [resolve(root, s.$ref), ...under], root)];
  });
}
const propertyOf = (forms: Form[], name: string, root: Schema) =>
  formsOf(
    forms.map(f => f.properties?.[name] ?? f.additionalProperties),
    root
  );
const itemOf = (forms: Form[], i: number, root: Schema) =>
  formsOf(
    forms.map(f => f.prefixItems?.[i] ?? f.items),
    root
  );

/** A yes or no, a word from a fixed list, an id or a date: a value the app acts on. */
const isChoice = (forms: Form[], name: string) =>
  isId(name) ||
  forms.some(
    f =>
      f.enum !== undefined ||
      "const" in f ||
      [f.type].flat().includes("boolean") ||
      f.format === "date" ||
      f.pattern === DAY
  );

/** Whether a choice stands anywhere in these formats. seen stops a format that refers to itself. */
function holdsChoice(forms: Form[], root: Schema, name = "", seen = new Set<Form>()): boolean {
  if (isChoice(forms, name)) return true;
  const fresh = forms.filter(f => !seen.has(f));
  for (const f of fresh) seen.add(f);
  return fresh.some(
    f =>
      Object.entries(f.properties ?? {}).some(([k, s]) => holdsChoice(formsOf([s], root), root, k, seen)) ||
      [...(f.prefixItems ?? []), f.items].some(s => holdsChoice(formsOf([s], root), root, "", seen))
  );
}

function compare(answered: unknown, expected: unknown, forms: Form[], root: Schema, at: string[]): string[] {
  const differs = [`${where(at)}: expected ${said(expected)}, the runner answered ${said(answered)}`];
  if (isEmpty(answered) || isEmpty(expected)) return isEmpty(answered) === isEmpty(expected) ? [] : differs;
  if (isChoice(forms, at.at(-1) ?? "")) return isDeepStrictEqual(answered, expected) ? [] : differs;
  if (Array.isArray(answered) && Array.isArray(expected)) {
    if (!expected.some((_, i) => holdsChoice(itemOf(forms, i, root), root))) return [];
    if (answered.length !== expected.length)
      return [`${where(at)}: expected ${expected.length} items, the runner answered ${answered.length}`];
    const byId = expected.every(e => idOf(e) !== undefined);
    const left = [...answered];
    return expected.flatMap((e, i) => {
      const found = byId ? left.findIndex(a => idOf(a) === idOf(e)) : 0;
      if (found < 0) return [`${where(at)}: expected an item with the id ${said(idOf(e))}, the runner answered none`];
      const [a] = left.splice(found, 1);
      return compare(a, e, itemOf(forms, i, root), root, [...at, String(i)]);
    });
  }
  if (isObject(answered) && isObject(expected))
    return [...new Set([...Object.keys(expected), ...Object.keys(answered)])].flatMap(k =>
      compare(answered[k], expected[k], propertyOf(forms, k, root), root, [...at, k])
    );
  return [];
}

export function choiceFaults(answered: unknown, expected: unknown, schema: Schema): string[] {
  const faults = validate(answered, schema);
  if (faults.length) return faults.map(f => `the answer does not hold in the format: ${f}`);
  return compare(answered, expected, formsOf([schema], schema), schema, []);
}
