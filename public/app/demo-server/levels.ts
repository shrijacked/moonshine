/* The levels of a criterion in the demo: what a profile shows at each, best first. They say what judge.ts looks for, so the level a person gets
   is the one whose words they meet. */
import { languagesIn, placesIn, skillsIn } from "./read-text.ts";

type Level = { s: number; t: string };
const four = (...said: [string, string, string, string]): Level[] => [10, 7, 3, 1].map((s, i) => ({ s, t: said[i] }));
export function levelsFor(name: string): Level[] {
  const spoken = languagesIn(name),
    [place] = placesIn(name),
    [skill] = skillsIn(name);
  if (spoken.length) {
    const all = spoken.join(/ or /.test(name) ? " or " : " and ");
    return spoken.length > 1 && !/ or /.test(name)
      ? four(
          `Fluent in ${all}`,
          `Speaks ${all}, one of them well enough to work in`,
          "Speaks one of them",
          "Speaks none of them"
        )
      : four(`Fluent in ${all}`, `Works in ${all}`, `Some ${all}`, `No ${all} on the profile`);
  }
  if (/\b(?:master|bachelor|degree|diploma|phd|mba)\b/i.test(name))
    return four("A master, or a higher degree", "A master in another field", "A bachelor", "No degree on the profile");
  if (/certific|licen[cs]e/i.test(name))
    return four(
      "The certificate, named on the profile",
      "Another certificate of the same kind",
      "In training for it",
      "Not stated"
    );
  if (place && !skill)
    return four(
      `Lives in ${place.name}`,
      `Lives less than two hours from ${place.name}`,
      `Lives in ${place.country}, further away`,
      "Lives in another country"
    );
  const job = /^experience as an? (.+)$/i.exec(name)?.[1];
  if (job) return four(`Is a ${job} today`, `Was a ${job} before`, "Did a job close to it", "Not stated");
  const what = skill?.name ?? name;
  return four(
    `${what} in the job of today, with what was done`,
    `${what} in an earlier job`,
    "Only named among the skills, with no job behind it",
    "Not stated"
  );
}
/** the levels of each criterion that is scored, by its id: what the person wrote stays */
export const levelsOf = (list: { id: string; name: string; must?: boolean }[], had: { [id: string]: Level[] }) =>
  Object.fromEntries(list.filter(c => !c.must).map(c => [c.id, had[c.id]?.length ? had[c.id] : levelsFor(c.name)]));
