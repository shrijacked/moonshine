/* Career: the experience, filtered by what the need asks, with education, certificates and skills beside it (PageCareer, on the
   page); the side panel keeps its one narrow list (Career). */
import "../../say/index.ts";
import "./career.css";
import { Fragment, useState } from "react";
import { Hit } from "../../../_kit/react/button.tsx";
import { Html, Icon } from "../../../_kit/react/kit.tsx";
import { O01CO } from "../../data.ts";
import { Profile } from "../../profile/profile.tsx";
import { S } from "../../profile/state.ts";
import { Cv, FullInfo, Values } from "../parts.tsx";
import { Marked } from "./match.tsx";
import { Section } from "./parts.tsx";
import { filtersOf, found, pointsOfText } from "./proof.ts";
import type { Part } from "./tabs.tsx";
import { Years } from "./years.tsx";

/** parts with dots between them: the line breaks after a dot, never inside a short part ("2 years") nor before a dot */
function Dotted({ parts }: { parts: (string | undefined)[] }) {
  const xs = parts.filter(Boolean).join(" · ").split(" · ");
  return (
    <small>
      {xs.map((x, i) => (
        // oxlint-disable-next-line react/no-array-index-key -- the same words can come twice
        <Fragment key={i}>
          {i ? " " : null}
          <span className="pr-dt">{i < xs.length - 1 ? `${x} ·` : x}</span>
        </Fragment>
      ))}
    </small>
  );
}

export function Career({ K, p, v }: Part) {
  const { jobs, schools, skills, training } = v.shown;
  /* a criterion was picked in Match: the whole profile, with the passages it rests on marked */
  if (S.pick && v.criteria.some(x => x.c.id === S.pick)) return <Profile K={K} p={p} />;
  return (
    <>
      <FullInfo K={K} p={p} />
      <Section title="Experience" say="sec-experience" said={jobs.length || null}>
        {jobs.length ? null : <p className="pr-empty">No job is stated.</p>}
        <Years jobs={jobs} />
        {jobs.map((j, i) => (
          // oxlint-disable-next-line react/no-array-index-key -- a job has no id and the list keeps its order
          <div key={i} className="pr-j" data-pn-job="">
            <Html html={O01CO(K, j.company || j.at || j.title, j.site)} />
            <span>
              <b>{j.title}</b>
              <Dotted parts={[j.at, j.when]} />
              {j.text ? <p>{j.text}</p> : null}
            </span>
          </div>
        ))}
      </Section>
      {schools.length || training ? (
        <Section title="Education" say="sec-education">
          {schools.map((s, i) => (
            // oxlint-disable-next-line react/no-array-index-key -- a school has no id and the list keeps its order
            <div key={i} className="pr-j">
              <i className="pr-lg">
                <Icon name="graduation-cap" size={15} />
              </i>
              <span>
                <b>{s.title}</b>
                <Dotted parts={[s.at, s.when]} />
              </span>
            </div>
          ))}
          {training ? <p className="pr-empty">{training}</p> : null}
        </Section>
      ) : null}
      {skills.length ? (
        <Section title="Skills" say="sec-skills" said={skills.length}>
          <Values xs={skills} first={20} />
        </Section>
      ) : null}
      {p.bo?.id ? <Cv person={String(p.bo.id)} /> : null}
    </>
  );
}

type Shownjob = Part["v"]["shown"]["jobs"][number];
/** "2024 to today · 2 years · Leuven, Belgium" as its years and its town */
function yearsAndTown(said = "") {
  const [when = "", ...rest] = said.split(" · "),
    town = rest
      .filter(x => !/\byears?\b/.test(x))
      .join(" ")
      .split(",")[0],
    [a, b] = when.replace(/\btoday\b/, "now").split(" to ");
  return { years: b && a !== b ? `${a} to ${b}` : (a ?? ""), town };
}

function Job({
  K,
  j,
  words,
  open,
  flip
}: {
  K: Part["K"];
  j: Shownjob;
  words: string[];
  open: boolean;
  flip: () => void;
}) {
  const [all, setAll] = useState(false),
    { years, town } = yearsAndTown(j.when),
    long = j.from && j.to ? j.to - j.from : null,
    points = pointsOfText(j.text),
    company = j.company || j.at || "";
  return (
    <article className="cr-job" data-pn-job="">
      <Hit label={j.title} className="cr-h" aria-expanded={points.length ? open : undefined} onClick={flip}>
        <span className="cr-hr">
          <Html html={O01CO(K, company || j.title, j.site)} />
          <span className="cr-who">
            <b>
              <Marked text={j.title} words={found(j.title, words)} />
            </b>
            <small>{[company, town].filter(Boolean).join(", ")}</small>
          </span>
          <em>
            {years}
            {long === null ? null : <small>{long ? `${long} ${long === 1 ? "year" : "years"}` : "Under 1 year"}</small>}
          </em>
        </span>
      </Hit>
      {open && points.length ? (
        <div className="cr-b">
          <ul>
            {points.slice(0, all ? points.length : 3).map(t => (
              <li key={t}>
                <Marked text={t} words={found(t, words)} />
              </li>
            ))}
          </ul>
          {points.length > 3 ? (
            <Hit
              label={all ? "Show less" : `${points.length - 3} more`}
              className="cr-more"
              data-cr-more=""
              onClick={() => setAll(!all)}
            >
              {all ? "Show less" : `${points.length - 3} more`}
            </Hit>
          ) : null}
        </div>
      ) : null}
    </article>
  );
}

export function PageCareer(part: Part) {
  const { K, p, v } = part,
    { jobs, schools, skills, training } = v.shown,
    [by, setBy] = useState(""),
    [open, setOpen] = useState<ReadonlySet<number>>(() => new Set([0])),
    [all, setAll] = useState(false);
  /* a criterion was picked in Match: the whole profile, with the passages it rests on marked */
  if (S.pick && v.criteria.some(x => x.c.id === S.pick)) return <Profile K={K} p={p} />;
  const filters = filtersOf(
      v.criteria.map(x => x.c),
      jobs
    ),
    on = filters.find(f => f.id === by),
    keys = filters.flatMap(f => f.keys),
    sorted = [...skills].sort((a, b) => Number(!!found(b, keys).length) - Number(!!found(a, keys).length)),
    certificates = p.certifications ?? [],
    flip = (i: number) => setOpen(was => new Set(was.has(i) ? [...was].filter(x => x !== i) : [...was, i])),
    years = jobs.reduce((a, j) => Math.min(a, j.from ?? a), 9999);
  return (
    <div className="cr">
      <FullInfo K={K} p={p} />
      <div className="cr-cols">
        <section className="cr-s">
          <h3>
            <span data-say="person:sec-experience">Experience</span>
            {years < 9999 ? <small className="cr-years">{`${new Date().getFullYear() - years} years`}</small> : null}
          </h3>
          {filters.length ? (
            <div className="cr-f">
              {[{ id: "", name: "All", jobs: jobs.map((_, i) => i) }, ...filters].map(f => (
                <Hit
                  key={f.id}
                  label={`${f.name} ${f.jobs.length}`}
                  className={`cr-chip ${(on?.id ?? "") === f.id ? "on" : ""}`}
                  aria-pressed={(on?.id ?? "") === f.id}
                  data-cr-f={f.id}
                  onClick={() => setBy(f.id)}
                >
                  {f.name} <small>{f.jobs.length}</small>
                </Hit>
              ))}
            </div>
          ) : null}
          {jobs.length ? null : <p className="pr-empty">No job is stated.</p>}
          {jobs.map((j, i) =>
            on && !on.jobs.includes(i) ? null : (
              <Job
                // oxlint-disable-next-line react/no-array-index-key -- a job has no id and the list keeps its order
                key={i}
                K={K}
                j={j}
                words={on?.keys ?? []}
                open={open.has(i)}
                flip={() => flip(i)}
              />
            )
          )}
        </section>
        <div className="cr-side">
          {schools.length || training ? (
            <section className="cr-s">
              <h3>
                <span data-say="person:sec-education">Education</span>
              </h3>
              {schools.map((s, i) => (
                // oxlint-disable-next-line react/no-array-index-key -- a school has no id and the list keeps its order
                <div key={i} className="cr-e">
                  <Html html={O01CO(K, s.title)} />
                  <span>
                    <b>{s.title}</b>
                    <small className="cr-two">{s.at}</small>
                  </span>
                  <em>{yearsAndTown(s.when).years}</em>
                </div>
              ))}
              {training ? <p className="pr-empty">{training}</p> : null}
            </section>
          ) : null}
          {certificates.length ? (
            <section className="cr-s">
              <h3>
                <span data-say="person:sec-certificates">Certificates</span>
              </h3>
              {certificates.map(c => (
                <div key={c.name} className="cr-e">
                  <i className="cr-ic">
                    <Icon name="award" size={15} />
                  </i>
                  <span>
                    <b>{c.name}</b>
                    <small>{c.by}</small>
                  </span>
                </div>
              ))}
            </section>
          ) : null}
          {sorted.length ? (
            <section className="cr-s">
              <h3>
                <span data-say="person:sec-skills">Skills</span>
              </h3>
              <div className="cr-k">
                {sorted.slice(0, all ? sorted.length : 8).map(k => (
                  <span key={k} className={`cr-sk ${found(k, keys).length ? "hit" : ""}`}>
                    {k}
                  </span>
                ))}
                {sorted.length > 8 ? (
                  <Hit
                    label={all ? "Show less" : `+${sorted.length - 8}`}
                    className="cr-more cr-more-k"
                    onClick={() => setAll(!all)}
                  >
                    {all ? "Show less" : `+${sorted.length - 8}`}
                  </Hit>
                ) : null}
              </div>
            </section>
          ) : null}
          {p.bo?.id ? <Cv person={String(p.bo.id)} /> : null}
        </div>
      </div>
    </div>
  );
}
