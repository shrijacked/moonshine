/* Reads a job text as the AI step read-need does, by rule: every value and every criterion stands on words of the text, which are its
   quote. What the text does not say is not there. */
import type { RawSearch, ReadNeedAnswer, ReadNeedCriterion } from "../../../src/screen-types-answers.ts";
import { FAMILIES } from "./families.ts";
import { ALL_PLACES, flat, has, JOBS, LANGUAGES, type Place, SKILLS } from "./words.ts";

const NUMBER: { [word: string]: number } = {
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10
};
const YEARS =
  /(\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten)\s*(?:\+|to\s*\d{1,2}|-\s*\d{1,2}|or more)?\s*(?:years?|yrs?|ans|jaar|jahre?)/i;
const number = (s: string) => NUMBER[s.toLowerCase()] ?? Number(s);

/** the lines and sentences of a text, each exactly as it stands there */
const sentences = (text: string) =>
  text
    /* "you have 6 years of experience, you manage a team and you speak French" says three things */
    .split(
      /\n+|(?<=[.!?;])\s+(?=[\p{Lu}\d•*-])|,?\s+(?:and\s+)?(?=you (?:have|speak|manage|lead|know|are|work|run|can|will)\b)/iu
    )
    .map(s =>
      s
        .replace(/^[\s•*–-]+/, "")
        .replace(/[\s.;]+$/, "")
        .trim()
    )
    .filter(s => s.length > 2);
/** the words of the text at a place found in its flat form: both have the same length, letter for letter */
const sameLength = (text: string) =>
  [...text].map(c => (flat(c).length === c.length ? flat(c) : c.toLowerCase())).join("");

export function languagesIn(text: string) {
  const t = flat(text);
  return Object.entries(LANGUAGES).flatMap(([name, words]) => (words.some(w => has(t, w)) ? [name] : []));
}
export function placesIn(text: string): (Place & { said: string })[] {
  const t = sameLength(text),
    found = ALL_PLACES.flatMap(p => {
      const hit = p.words.map(w => has(t, w)).find(Boolean);
      return hit ? [{ ...p, said: text.slice(hit.index, hit.index + hit[0].length), at: hit.index }] : [];
    }).sort((a, b) => a.at - b.at);
  /* "Ghent, Belgium" is one place */
  return found.filter(p => p.town || !found.some(o => o.town && o.country === p.country));
}
export function skillsIn(text: string) {
  const t = flat(text),
    hits = SKILLS.flatMap(s => {
      const hit = s.words.map(w => ({ w, m: has(t, w) })).find(x => x.m);
      return hit?.m ? [{ ...s, at: hit.m.index, long: hit.w.length }] : [];
    });
  /* of two found at one place, the one said in more words */
  return hits
    .filter(h => !hits.some(o => o !== h && o.at <= h.at && o.at + o.long >= h.at + h.long && o.long > h.long))
    .sort((a, b) => a.at - b.at);
}
/** the years asked of the person: with the word experience first, never the years of a contract */
export function yearsIn(text: string) {
  const lines = sentences(text).filter(s => YEARS.test(s) && !/contract (?:of|for)|duration|durée|looptijd/i.test(s)),
    line = lines.find(s => /exp[eé]rience|ervaring|erfahrung/i.test(s)) ?? lines[0],
    m = line ? YEARS.exec(line) : null,
    min = m ? number(m[1]) : 0;
  return m && line && min > 0 && min < 26 ? { min, said: m[0], line } : null;
}

const NOUN =
  "manager|engineer|developer|controller|director|nurse|accountant|lawyer|counsel|recruiter|buyer|analyst|consultant|officer|technician|chef|cook|receptionist|representative|executive|specialist|coordinator|planner|architect|designer|scientist|administrator|assistant|auditor|paralegal|physiotherapist|pharmacist|teacher|driver|electrician|waiter|advisor|partner|lead|supervisor|operator|editor|translator|researcher|owner|strategist|trainer|[\\p{L}]{4,}ist|[\\p{L}]{5,}ian";
const TITLE = new RegExp(`((?:[\\p{L}&/+#-]+[ ]){0,4})(${NOUN})s?\\b`, "iu");
const SKIP =
  /^(?:a|an|the|our|we|for|is|are|as|to|of|looking|seeking|hiring|need|needs|want|wanted|experienced|motivated|new|and|or|in|with|wants|recruits|searching|client|team|by|your|their|hire|hires|join|urgent|urgently|great|good|strong|one|two|three|his|her|find|who|will)$/i;
const capital = (s: string) => s.replace(/(^|[\s/-])(\p{Ll})/gu, (_, a: string, b: string) => a + b.toUpperCase());
/** the job asked for, in the text's own words; "" when it names none */
export function titleIn(text: string): string {
  for (const line of sentences(text)) {
    const m = TITLE.exec(line);
    if (m) {
      const before = m[1].trim().split(/\s+/).filter(Boolean),
        from = before.findLastIndex(w => SKIP.test(w)) + 1;
      return capital([...before.slice(from), m[2]].join(" "));
    }
    const t = sameLength(line),
      job = JOBS.flatMap(j => j.words.map(w => has(t, w))).find(Boolean);
    if (job) return capital(line.slice(job.index, job.index + job[0].length));
  }
  return "";
}

const MUST =
    /\b(?:must|required|requires?|need(?:s|ed)?|at least|minimum|mandatory|essential|indispensable|exig[eé]|vereist|verplicht|muss|fluent|you have|you speak)\b/i,
  NICE =
    /\b(?:nice to have|a plus|is a plus|ideally|preferred|preferably|bonus|asset|un atout|id[eé]alement|een plus|bij voorkeur|von vorteil)\b/i,
  CALL =
    /\b(?:notice|available|availability|start(?:ing|s)? (?:date|in|on)|disponib|beschikbaar|driving licen[cs]e|willing|travel)\b/i,
  TERMS =
    /\b(?:contract (?:of|for)|permanent|freelance|full[- ]time|part[- ]time|days? (?:a week|on site|per week)|remote|hybrid|salary|euros?|€|per day|per year|deadline|closes)\b/i,
  DEGREE = /\b(?:master|bachelor|degree|diploma|licence|phd|doctorate|dipl[oô]me|mba)\b/i,
  CERTIFICATE = /\b(?:certifi\w+|licensed|registered|acca|cpa|cfa|pmp|bar admission|permit)\b/i;
const markOf = (line: string): "must" | "important" | "nice" =>
  NICE.test(line) ? "nice" : MUST.test(line) ? "must" : "important";

/** a skill inside a sentence: "contract management", "Python", "IFRS" */
const inLine = (name: string) =>
  /^[A-Z][a-z]+(?: [a-z]+)*$/.test(name) && !NAMES.has(name) ? name.toLowerCase() : name;
const NAMES = new Set(
  FAMILIES.filter(f => f.id === "software").flatMap(f => f.roles.flatMap(r => r.skills.filter(s => !s.includes(" "))))
);

/** "French or Dutch": the word stands between two of them, so "years of experience" says nothing of it */
const eitherOf = (text: string, names: string[]) => {
  const t = flat(text),
    at = names.flatMap(n => LANGUAGES[n].map(w => has(t, w)?.index ?? -1).filter(i => i >= 0)).sort((a, b) => a - b);
  return /\b(?:or|ou|of|oder)\b/.test(t.slice(at[0], at.at(-1)));
};

const criterion = (
  name: string,
  quote: string,
  importance: "must" | "important" | "nice",
  what: string,
  where: "profile" | "call" = "profile"
): ReadNeedCriterion => ({
  name,
  type: importance === "must" ? "hard" : "soft",
  importance,
  where,
  weight: { must: 3, important: 2, nice: 1 }[importance],
  assess: `Stated in the need: "${quote}"`,
  what,
  quote,
  origin: "stated"
});

/** the criteria a text states, eight at most, one for each thing asked */
function criteriaIn(text: string, title: string) {
  const out: ReadNeedCriterion[] = [],
    taken = new Set<string>(),
    lines = sentences(text),
    years = yearsIn(text);
  for (const line of lines) {
    const mark = markOf(line);
    if (years && line === years.line && !taken.has("years")) {
      taken.add("years");
      const on = skillsIn(line)[0];
      out.push(
        criterion(
          `${years.min} years of experience${on ? ` in ${inLine(on.name)}` : ""}`.slice(0, 60),
          line,
          "must",
          `At least ${years.min} years in jobs of this kind, counted from the dates of the career.`
        )
      );
      if (on) taken.add(on.name);
    }
    /* "Fluent in French, English is a plus": each part of the line asks for its own language */
    for (const part of NICE.test(line) ? line.split(/\s*[,;]\s*/) : [line]) {
      const spoken = languagesIn(part).filter(l => !taken.has(l));
      if (!spoken.length) continue;
      for (const l of spoken) taken.add(l);
      const either = spoken.length > 1 && eitherOf(part, spoken),
        said = spoken.join(either ? " or " : " and ");
      out.push(criterion(said, part, NICE.test(part) ? "nice" : "must", `Speaks ${said}, as the profile lists it.`));
    }
    if (DEGREE.test(line) && !taken.has("degree")) {
      taken.add("degree");
      const m = /\b(master|bachelor|phd|doctorate|mba|diploma|degree)\b/i.exec(line);
      out.push(
        criterion(
          `${capital((m?.[1] ?? "Degree").toLowerCase())}${/master|bachelor/i.test(m?.[1] ?? "") ? "'s degree" : ""}`,
          line,
          mark,
          "The studies of the profile, or a higher degree."
        )
      );
    }
    if (CERTIFICATE.test(line) && !taken.has("certificate")) {
      taken.add("certificate");
      const m = /\b(acca|cpa|cfa|pmp)\b/i.exec(line);
      out.push(
        criterion(
          m ? `${m[1].toUpperCase()} certificate` : "Certificate or licence",
          line,
          mark,
          "A certificate named on the profile."
        )
      );
    }
    for (const s of skillsIn(line)) {
      /* the title is the search, not a criterion of its own */
      if (taken.has(s.name) || s.words.some(w => has(flat(title), w)) || out.length > 7) continue;
      taken.add(s.name);
      out.push(
        criterion(s.name, line, mark, `${s.name} named in a job, in the summary or among the skills of the profile.`)
      );
    }
    if (CALL.test(line) && !TERMS.test(line) && !taken.has("call")) {
      taken.add("call");
      const name = /notice|start|avail|disponib|beschikbaar/i.test(line)
        ? "Start date"
        : /licen[cs]e/i.test(line)
          ? "Driving licence"
          : "Willing to travel";
      out.push(criterion(name, line, "important", "Asked on the first call: a profile does not say it.", "call"));
    }
  }
  /* a text of a few words: the job itself, and the place, are what it asks */
  const first = lines.find(l => flat(l).includes(flat(title))) ?? "";
  if (title && first && out.filter(c => c.where !== "call").length < 3)
    out.unshift(
      criterion(
        `Experience as ${/^[aeiou]/i.test(title) ? "an" : "a"} ${title}`,
        first,
        "must",
        `A job as ${title}, today or before.`
      )
    );
  const place = placesIn(text)[0];
  if (place && out.length < 9)
    out.push(
      criterion(
        `Lives near ${place.name}`,
        lines.find(l => l.includes(place.said)) ?? place.said,
        "important",
        `The place of the profile: in ${place.name}, near it, or further away.`
      )
    );
  return out.slice(0, 10);
}

/** the people search of a text: its job with the other names of it, its place, its languages, its years; the skills narrow it */
export function searchIn(text: string, title = titleIn(text)): RawSearch | null {
  const places = placesIn(text),
    years = yearsIn(text),
    t = flat(title),
    job = JOBS.find(j => j.words.some(w => w === t)) ?? JOBS.find(j => j.words.some(w => has(t, w))),
    names = title ? [title, ...(job ? [job.name, ...job.role.split("|")] : [])] : [],
    said = (w: string) => sentences(text).find(s => flat(s).includes(flat(w))) ?? "";
  const s: RawSearch = {
    location: places.slice(0, 2).map(p => ({ value: p.town ? `${p.name}, ${p.country}` : p.name, from: p.said })),
    languages: languagesIn(text).map(l => ({ value: l, from: l })),
    years: years ? { min: years.min, max: null, from: years.said } : null,
    keywords: [
      ...(title ? [{ concept: title, en: [...new Set(names)], from: said(title) }] : []),
      ...skillsIn(text)
        .filter(x => !has(t, x.name))
        .slice(0, 5)
        .map(x => ({ concept: x.name, en: [x.name], from: said(x.words[0]) || said(x.name), offered: true }))
    ]
  };
  return s.location?.length || s.keywords?.length || s.languages?.length ? s : null;
}

/** POST ai/read-need, for a whole text */
export function readNeed(text: string): ReadNeedAnswer {
  const title = titleIn(text),
    criteria = criteriaIn(text, title),
    places = placesIn(text),
    years = yearsIn(text),
    search = searchIn(text, title),
    questions: string[] = [];
  if (!places.length) questions.push("Where is the job, and how many days on site?");
  if (!CALL.test(text)) questions.push("When should the person start?");
  if (!/€|euro|salary|rate|budget/i.test(text)) questions.push("What is the budget?");
  return {
    title,
    criteria,
    questions: questions.slice(0, 2),
    terms: sentences(text)
      .filter(s => TERMS.test(s))
      .slice(0, 4),
    fields: {
      jobTitles: title ? [title] : [],
      location: places.map(p => p.name),
      years: years?.min ?? null,
      languages: languagesIn(text),
      industries: [],
      skills: skillsIn(text).map(s => s.name)
    },
    search,
    searchFields: { key: { groups: title ? [[title]] : [] } },
    sample: false
  };
}

/** POST autocomplete: the parts of a sentence, each in its own words, by the field it fills */
export function marksIn(text: string) {
  const t = sameLength(text),
    said = (words: string[]) => {
      const m = words.map(w => has(t, w)).find(Boolean);
      return m ? text.slice(m.index, m.index + m[0].length) : "";
    },
    title = titleIn(text),
    years = YEARS.exec(text),
    at = title ? t.indexOf(flat(title)) : -1;
  return [
    ...(at >= 0 ? [{ field: "Job title", text: text.slice(at, at + title.length) }] : []),
    ...placesIn(text).map(p => ({ field: "Location", text: p.said })),
    ...(years ? [{ field: "Years of experience", text: years[0] }] : []),
    ...Object.values(LANGUAGES)
      .map(said)
      .filter(Boolean)
      .map(text => ({ field: "Languages", text })),
    ...skillsIn(text)
      .filter(s => !s.words.some(w => flat(title).includes(w)))
      .map(s => ({ field: "Skills", text: said(s.words) }))
  ]
    .filter(x => x.text)
    .map(x => ({ ...x, type: x.field, unsure: false }));
}
