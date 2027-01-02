/* The overview of the full page: one card for each question a recruiter has when the page opens. */
import { Button, Hit } from "../../../_kit/react/button.tsx";
import { Html } from "../../../_kit/react/kit.tsx";
import { O01CO } from "../../data.ts";
import { Values } from "../parts.tsx";
import { capital } from "./match.tsx";
import { isMet, toCheck } from "./model.ts";
import { Ring, Section, Tick, Unweighed } from "./parts.tsx";
import { FromSources, type Part } from "./tabs.tsx";
import { ToDo } from "./todo.tsx";
import { Years } from "./years.tsx";

const Messages = ({ v, to }: Part) => (
  <Section
    className="pg-c"
    title="Messages"
    end={v.talk.length ? <Button kind="quiet" small label="All" onClick={() => to("activity")} /> : null}
  >
    {v.talk.slice(0, 3).map((x, i) => (
      // oxlint-disable-next-line react/no-array-index-key -- a message has no id and the list keeps its order
      <article key={i} className="pg-m">
        <header>
          <b>{x.by || x.kind}</b>
          <small>{x.day}</small>
        </header>
        <p>{x.text}</p>
      </article>
    ))}
    <Button
      small
      icon={v.talk.length ? "reply" : "mail"}
      label={v.talk.length ? "Answer" : "Write the first message"}
      onClick={() => to("activity")}
    />
  </Section>
);

function Matched({ K, v, to }: Part) {
  if (!v.cur || !v.criteria.length) return null;
  const met = v.criteria.filter(x => isMet(x.r)).length,
    open = v.criteria.filter(x => toCheck(x.r)).map(x => x.c.name);
  return (
    <Section
      className="pg-c"
      title="Match"
      said={v.cur.name}
      end={<Button kind="quiet" small label="Proof" onClick={() => to("match")} />}
    >
      <div className="pr-sum">
        {v.cur.score == null ? <Unweighed K={K} size={46} /> : <Ring v={v.cur.score} size={46} />}
        <span>
          <b>
            {met} of {v.criteria.length} met
          </b>
          {open.length ? <small>To check: {open.join(", ")}</small> : null}
        </span>
      </div>
      {v.criteria.map(({ c, r }) => (
        <Hit key={c.id} label={c.name} className="pg-q" onClick={() => to("match")}>
          <span className="pg-qr">
            <Tick r={r} />
            <b>{c.name}</b>
            <small>{capital(r.ev ?? "")}</small>
          </span>
        </Hit>
      ))}
    </Section>
  );
}

const Career = ({ K, v, to }: Part) =>
  v.shown.jobs.length ? (
    <Section
      className="pg-c"
      title="Career"
      said={v.years ? `${v.years} years` : null}
      end={
        <Button
          kind="quiet"
          small
          label={v.shown.jobs.length > 1 ? `All ${v.shown.jobs.length} jobs` : "Open"}
          onClick={() => to("career")}
        />
      }
    >
      <Years jobs={v.shown.jobs} onPick={() => to("career")} />
      {v.shown.jobs.slice(0, 3).map((j, i) => (
        // oxlint-disable-next-line react/no-array-index-key -- a job has no id and the list keeps its order
        <div key={i} className="pr-j">
          <Html html={O01CO(K, j.company || j.at || j.title, j.site)} />
          <span>
            <b>{j.title}</b>
            <small>{[j.at, j.when].filter(Boolean).join(" · ")}</small>
          </span>
        </div>
      ))}
    </Section>
  ) : null;

export function Cards(part: Part) {
  const { v } = part;
  return (
    <div className="pg-g2">
      <div>
        <Messages {...part} />
        <ToDo K={part.K} p={part.p} />
        {v.shown.summary ? (
          <Section className="pg-c" title="About">
            <p className="pg-p">{v.shown.summary}</p>
          </Section>
        ) : null}
      </div>
      <div>
        <Matched {...part} />
        <Career {...part} />
        <FromSources {...part} />
        {v.shown.skills.length ? (
          <Section className="pg-c" title="Skills">
            <Values xs={v.shown.skills} first={12} />
          </Section>
        ) : null}
      </div>
    </div>
  );
}
