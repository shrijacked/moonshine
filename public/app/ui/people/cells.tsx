/* How a line of the People table reads: the name, each column, a group, and the card of a phone. */
import type { ReactNode } from "react";
import type { App } from "../../../../src/screen-types.ts";
import { APP } from "../../_kit/app.ts";
import { Face, Html, Icon, Press } from "../../_kit/react/kit.tsx";
import { O01CO } from "../data.ts";
import { Logo } from "../need-parts.tsx";
import { CopyPhoto } from "../person/parts.tsx";
import { isMaybe } from "../person/view/maybe.ts";
import { Picture, StepTag } from "../person/view/parts.tsx";
import { NOTHING_COUNTS, unrated } from "../score-of.ts";
import { noScore } from "../verdicts.ts";
import "../person/view.css";
import "../say/index.ts";
import { LeftCrm, Marks, NoContact, None, PersonMarks, Pill, StepPill, Text, Tokens, Two } from "../table/cells.tsx";
import type { Col } from "../table/model.ts";
import type { Draw } from "../table/table.tsx";
import { openAdd, personOf } from "./actions.ts";
import { about, crmSaid, HERE } from "./columns.ts";
import { Reach } from "./reach.tsx";
import { CP } from "./copy.ts";
import {
  best,
  data,
  furthestEver,
  inCrm,
  inSequence,
  isReal,
  lastOf,
  longDay,
  mode,
  ownerOf,
  page,
  sequencesOf,
  sourceOfRow,
  sources,
  steps,
  stepWord
} from "./members.ts";
import { cuts, freeOn, initials, stateTone } from "./said.ts";
import type { Place, Row } from "./types.ts";
import { APPSERVICE } from "../words.ts";

/** a text with the letters the search found marked */
const Found = ({ children }: { children: string }) =>
  mode.copy && CP.words.length
    ? // oxlint-disable-next-line react/no-array-index-key -- the same letters can stand twice in a text
      cuts(children, CP.words).map(([t, hit], i) => (hit ? <mark key={`${i}${t}`}>{t}</mark> : t))
    : children;

/** the picture of a line: the photo of the CRM copy, asked once the line is in view, else the one a search found, else the initials */
export const Photo = ({ K, r, size, lazy }: { K: App; r: Row; size: number; lazy?: boolean }) =>
  r.line?.photo || !r.p ? (
    <CopyPhoto
      id={String(r.line?.id ?? r.id)}
      photo={r.line?.photo}
      letters={initials(about.name(r))}
      name={about.name(r)}
      size={size}
      lazy={lazy}
    />
  ) : (
    <Picture K={K} p={r.p} size={size} />
  );

/** a cell with nothing in it stays empty; why stands in its tip */
const Blank = ({ tip }: { tip: string }) => <span className="pp-blank" role="img" aria-label={tip} data-tip={tip} />;

const unweighed = () => !APPSERVICE.searchScores && unrated(data(APP).model);

/** a score as a ring; without one the cell is empty and its tip says why */
export const Points = ({ of: { sc, nc }, size = 28 }: { of: Pick<Place, "sc" | "nc">; size?: number }) =>
  sc == null && !nc && unweighed() ? (
    <Html html={noScore(size, NOTHING_COUNTS)} />
  ) : sc == null ? (
    <Blank tip={nc ? "No score: the criteria of the need are not confirmed" : "Not scored yet"} />
  ) : (
    <span
      className="ring"
      style={{ "--s": `${size}px`, "--v": sc }}
      data-say="people:col-best"
      data-say-line={`This person: ${sc} of 100`}
    >
      <b>{sc}</b>
    </span>
  );

export function State({ K, r }: { K: App; r: Row }) {
  if (r.line?.removedAt) return <LeftCrm id={r.line.id} />;
  if (about.blocked(K, r)) return <NoContact p={r.line ?? r.p} />;
  const state = about.state(r);
  if (state) return <Pill tone={stateTone(state)} icon="circle-dot" label={state} />;
  /* the line of a file is in the CRM once its person was saved there */
  const listed = (r.line && !r.line.fromFile) || (r.p && inCrm(K, r.p));
  return listed ? <None /> : <Blank tip="Not in the CRM" />;
}

/** the need a line stands in, the newest first, and how many more */
function InNeeds({ K, r }: { K: App; r: Row }) {
  const places = r.m ? [r.m] : about.places(K, r),
    [m] = places,
    n = m && data(K).needs[m.n];
  if (!n)
    return (
      <Press
        label="Add to a need"
        className="pp-addneed"
        data-pp-addneed=""
        data-tip="Add to a need"
        onClick={() => {
          const who = r.p ?? personOf(K, String(r.id));
          if (who) openAdd(K, [who]);
        }}
      >
        No need yet
      </Press>
    );
  const all = places
    .map(x => {
      const y = data(K).needs[x.n];
      return `${y.need}, ${y.client}: ${steps()[x.s]}${x.sc == null ? "" : `, score ${x.sc}`}`;
    })
    .join("\n");
  return (
    <span className="pp-nd" data-pp-nds={all} title={all}>
      <Logo K={K} n={n} size="sm" />
      <span>
        <b>{n.need}</b>
        <small>{n.client}</small>
      </span>
      {places.length > 1 ? <em className="num">+{places.length - 1}</em> : null}
    </span>
  );
}

function Owner({ K, r }: { K: App; r: Row }) {
  const name = about.owner(K, r),
    who = r.p && !r.line ? ownerOf(K, r.p) : null,
    face = { i: initials(name), ...who, n: name };
  if (!name) return <Blank tip="No owner" />;
  return (
    <span className="ms-ic" title={name}>
      <Face who={face} />
      <span>
        <Found>{name}</Found>
      </span>
    </span>
  );
}

/** the column "CRM record" of a person the app holds */
function Crm({ K, r }: { K: App; r: Row }) {
  if (!r.p || !inCrm(K, r.p)) return <Blank tip="Not in the CRM" />;
  const { no, since } = crmSaid(K, r.p, isReal(K));
  return <Two a={no} b={since && `since ${since}`} />;
}

function cell(K: App, c: Col<Row>, r: Row): ReactNode {
  const p = r.p,
    { id } = c;
  switch (id) {
    case "state":
      return <State K={K} r={r} />;
    case "avail":
      return <Text>{freeOn(r.line?.availability)}</Text>;
    case "since":
      return <Text>{longDay(r.line?.since)}</Text>;
    case "upd":
      return <Text>{longDay(r.line?.updatedAt && String(r.line.updatedAt))}</Text>;
    case "title":
      return about.title(r) ? (
        <span className="pp-job" title={about.title(r)}>
          <span>
            <Found>{about.title(r)}</Found>
          </span>
          <small>{about.company(r)}</small>
        </span>
      ) : (
        <None />
      );
    case "skills":
      return <Tokens xs={about.skills(r)} first={mode.copy ? CP.words : []} most={c.w > 280 ? 4 : 2} />;
    case "lang":
      return <Tokens xs={about.languages(r)} />;
    case "loc":
      return <Text>{about.city(K, r)}</Text>;
    case "exp":
      return <Text>{about.years(r)}</Text>;
    case "company": {
      const name = about.company(r);
      return name ? (
        <span className="ms-ic">
          <Html html={O01CO(K, name, p?.positions?.[0]?.website)} />
          <Text>{name}</Text>
        </span>
      ) : (
        <None />
      );
    }
    case "needs":
      return <InNeeds K={K} r={r} />;
    case "reach":
      return <Reach K={K} p={p} />;
    case "best":
      return <Points of={about.best(K, r)} />;
    case "status": {
      const places = r.m ? [r.m] : about.places(K, r),
        maybe = !!p && places.some(m => isMaybe(p, m.n));
      if (!places.length) return <Blank tip="In no need" />;
      /* the need of the line, else the one furthest along: its step as the person's panel words it; "maybe" is a mark beside it */
      const at = places.find(m => m.s === about.step(K, r)) ?? places[0],
        word = p && at ? stepWord(K, p, at) : steps()[about.step(K, r)];
      return (
        <>
          <StepTag v={word} />
          {maybe ? (
            <span className="pr-step t-orange" data-tip="To review again">
              Maybe
            </span>
          ) : null}
        </>
      );
    }
    case "count":
      return about.places(K, r).length || <span className="z">0</span>;
    case "owner":
      return <Owner K={K} r={r} />;
    case "source":
    case "src": {
      const s = sources()[sourceOfRow(K, r)];
      return (
        <span className="ms-ic">
          <Icon name={s.icon} />
          <span>{s.label}</span>
        </span>
      );
    }
    case "last": {
      const l = p && lastOf(K, p, r.m?.s ?? furthestEver(K, p));
      return l?.when ? <Two a={l.said} b={l.when} /> : <Blank tip={l?.said ?? "No message yet"} />;
    }
    case "seq":
      return p && inSequence(K, p) ? (
        <Pill tone="sky" icon="workflow" label={sequencesOf(p)[0]?.name ?? "In a sequence"} />
      ) : (
        <Blank tip="Not in a sequence" />
      );
    case "crm":
      return <Crm K={K} r={r} />;
  }
  return <Text>{[c.v(r)].flat().filter(Boolean).join(", ")}</Text>;
}

/** beside the name; "Do not contact" stands under it, or in the column of the state in the list of the copy */
function NameMarks({ K, r }: { K: App; r: Row }) {
  if (about.blocked(K, r)) return null;
  if (r.line) return <Marks of={r.line} p={r.line} small />;
  return r.p ? <PersonMarks K={K} p={r.p} small /> : null;
}
const Name = ({ K, r }: { K: App; r: Row }) => {
  const name = about.short(r);
  return (
    <span className="ms-twho">
      <Photo K={K} r={r} size={30} lazy />
      <span>
        <Press label={name} className="ms-open" data-tip={name} onClick={() => page.T?.spec.open(r.id)}>
          <Found>{name}</Found>
        </Press>
        {!mode.copy && about.blocked(K, r) ? (
          <NoContact p={r.p} />
        ) : (
          <small>
            <Found>{[about.city(K, r), about.years(r)].filter(Boolean).join(", ")}</Found>
          </small>
        )}
      </span>
      {mode.copy && !r.line ? (
        <span className="ms-tdb" role="img" aria-label={HERE()} data-tip={HERE()}>
          <Icon name="cloud-off" />
        </span>
      ) : null}
      <NameMarks K={K} r={r} />
    </span>
  );
};

export const drawPeople = (K: App): Draw<Row> => ({
  name: r => <Name K={K} r={r} />,
  cell: (c, r) => cell(K, c, r),
  value(c, v) {
    if (c.id === "status" && steps().includes(v)) return <StepPill v={v} />;
    if (c.id !== "needs") return undefined;
    const n = data(K).needs.find(x => x.need === v);
    return n ? (
      <span className="ms-ic">
        <Logo K={K} n={n} size="xs" />
        <b>{n.need}</b>
        <small>{n.client}</small>
      </span>
    ) : undefined;
  }
});

/** what a group says of its people: their average score */
export function Average({ K, rows }: { K: App; rows: Row[] }) {
  const known = rows.map(r => about.best(K, r).sc).filter(s => s != null);
  return known.length ? (
    <small>average score {Math.round(known.reduce((a, b) => a + b, 0) / known.length)}</small>
  ) : null;
}

/** a line on a phone: who, the score, where they stand */
export const PersonCard = ({ K, r }: { K: App; r: Row }) => {
  const score = best(about.places(K, r)),
    skills = about.skills(r);
  return (
    <div className="ms-tcard">
      <Name K={K} r={r} />
      {score.sc == null ? <span /> : <Points of={score} size={34} />}
      <span className="pp-two wide">
        {(r.line || mode.copy) && about.stated(K, r) ? <State K={K} r={r} /> : null}
        {about.places(K, r).length ? (
          <InNeeds K={K} r={r} />
        ) : skills.length ? (
          <Tokens xs={skills} first={mode.copy ? CP.words : []} />
        ) : null}
      </span>
    </div>
  );
};
