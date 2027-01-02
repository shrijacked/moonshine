/* How a person of the need reads in the table: the name, each column, and the card of a phone. */

import { Button } from "@astryxdesign/core/Button";
import { type ReactNode, useEffect, useRef, useState } from "react";
import type { App, Criterion, Person } from "../../../../src/screen-types.ts";
import { Hit, Button as KitButton } from "../../_kit/react/button.tsx";
import { Tag } from "../../_kit/react/chip.tsx";
import { Face, Html, Icon, Press } from "../../_kit/react/kit.tsx";
import { Menu } from "../../_kit/react/popup.tsx";
import { yearsSaid } from "../years-said.ts";
import "../say/index.ts";
import { O01CO } from "../data.ts";
import { useGone } from "../gone.ts";
import { fitIn } from "../need-people.ts";
import { sayable } from "../score-of.ts";
import { O01NEEDPAGE as P } from "../screen-need.ts";
import { fitSays } from "../searches/judged.ts";
import { AddToSequence } from "../sequences/pick.tsx";
import {
  Answered,
  LeftCrm,
  NoContact,
  None,
  PersonMarks,
  Pill,
  PlaceYears,
  Profile,
  StepPill,
  Text,
  Tokens,
  Two
} from "../table/cells.tsx";
import type { Col } from "../table/model.ts";
import type { Draw } from "../table/table.tsx";
import { MUSTS, saidOf } from "../verdicts.ts";
import { APPSERVICE, APPWORDS } from "../words.ts";
import { gradeOf, isReal } from "./facts.ts";

/** the steps a person or the ticked people can be put at, then Skipped. On a line the step is the button, a tag with no sign at
    rest; a press lists the steps */
export function StatusMenu(props: {
  K: App;
  ids: () => number[];
  now?: string;
  /** the menu of the table's model that this one is */
  menu: string;
  bulk?: boolean;
  label: string;
  children?: ReactNode;
}) {
  const { K, menu, bulk } = props,
    { T } = P,
    [by, setBy] = useState<HTMLElement | null>(null),
    at = useRef<HTMLSpanElement>(null),
    to = async (v: string) => {
      const said = await T.edit(props.ids(), v, !!bulk, true);
      if (said) K.toast(said);
    };
  /* the address can ask for an open menu (?state=status) */
  // the address is read once, when the line is drawn
  useEffect(() => {
    if (T.state.menu === menu) setBy(at.current?.querySelector("button") ?? null);
  }, [T, menu]);
  const hooks: { [hook: `data-${string}`]: string } = { "data-t-menu": menu };
  if (props.now) hooks["data-v"] = props.now;
  return (
    <span ref={at}>
      {bulk ? (
        <KitButton
          kind="white"
          small
          label={props.label}
          aria-haspopup="menu"
          {...hooks}
          onClick={e => setBy(e.currentTarget)}
        />
      ) : (
        <Hit
          label={props.label}
          className="nd-st"
          aria-haspopup="menu"
          {...hooks}
          onClick={e => setBy(e.currentTarget)}
        >
          {props.children}
        </Hit>
      )}
      {by ? (
        <Menu
          by={by}
          label={props.label}
          onClose={() => {
            setBy(null);
            if (T.state.menu === menu) T.menu(null);
          }}
          items={[...P.STEPS, "Skipped"].map(v => ({
            label: v,
            icon: props.now === v ? "check" : undefined,
            run: () => {
              if (v !== props.now) to(v);
            },
            hooks: { [bulk ? "data-t-bedit" : "data-t-cedit"]: "status", "data-v": v }
          }))}
        />
      ) : null}
    </span>
  );
}

/* the colour of a step is the one of the app's list of step tones (screen-need.ts), in the kit's tag names */
const TAGS: { [tone: string]: "grey" | "blue" | "orange" | "good" } = {
  mute: "grey",
  ink: "blue",
  sky: "blue",
  warn: "orange",
  good: "good",
  info: "blue"
};
const Stage = ({ v }: { v: string }) => <Tag tone={TAGS[P.STONE[P.STEPS.indexOf(v)]] ?? "grey"}>{v}</Tag>;

/** a date as short as the column: "23 Dec", with the year only when it is not this one */
const shortDates = (said: string) =>
  said.replace(
    /(\d{1,2}) (January|February|March|April|May|June|July|August|September|October|November|December)( \d{4})?/g,
    (_, d: string, m: string, y?: string) =>
      `${d} ${m.slice(0, 3)}${y && y.trim() !== String(new Date().getFullYear()) ? y : ""}`
  );

function Status({ K, p }: { K: App; p: Person }) {
  const skip = P.skipped(p),
    now = skip ? "Skipped" : P.STEPS[P.stepOf(p)],
    i = K.idx(p);
  return (
    <span className="nd-status wide">
      <StatusMenu K={K} ids={() => [i]} now={now} menu={`st:${i}`} label={`${now}: change the status of ${p.short}`}>
        <Stage v={now} />
      </StatusMenu>
      {skip ? (
        <>
          {skip.reason ? (
            <span className="nd-why" data-s-skr="">
              {skip.reason}
            </span>
          ) : null}
          <KitButton
            kind="icon"
            small
            icon="undo-2"
            label="Undo the skip"
            data-s-unskip={i}
            data-tip={["Undo the skip", skip.reason].filter(Boolean).join(": ")}
            onClick={() => P.takeBackSkip(i)}
          />
        </>
      ) : null}
    </span>
  );
}

const Ring = ({ K, p, size }: { K: App; p: Person; size: number }) => {
  const X = P.data(K),
    score = X.scoreOf(p);
  if (APPSERVICE.searchScores)
    return (
      <span className="nd-ring" data-tip={score == null ? undefined : fitSays(fitIn(X.open, p) ?? {})}>
        <Html html={X.ringOf(p, size)} />
      </span>
    );
  return (
    <span
      className="nd-ring"
      data-say="need:score"
      data-say-n={score ?? 0}
      data-say-line={score == null ? "Not read yet" : `${p.short}: ${Math.round(score)}`}
    >
      <Html html={X.ringOf(p, size)} />
    </span>
  );
};
const GATES: { [rank: number]: { id: string; said: string; status: string; tone: string; tip: string } } = {
  [MUSTS.failed]: {
    id: "fails",
    said: "Fails",
    status: "not_met",
    tone: "bad",
    tip: "Out of the list: fails a must-have"
  },
  [MUSTS.open]: {
    id: "check",
    said: "To check",
    status: "not_stated",
    tone: "warn",
    tip: "A must-have to check: the profile does not say"
  },
  [MUSTS.likely]: {
    id: "likely",
    said: "Likely",
    status: "probable",
    tone: "",
    tip: "Comes after those who meet every must-have. Likely, but no job, level or date shows it"
  }
};
/** a must-have that is not met or not sure, and which; on a phone's card it has its own line, or its words leave the name no room */
function Gate({ p }: { p: Person }) {
  const g = GATES[P.mustRankOf(p)];
  if (!g) return null;
  const which = P.mustsOf(p, g.status);
  return (
    <small className={`nd-gate wide ${g.tone}`} data-say={`need:${g.id}`} data-say-line={which} data-s-gate={g.id}>
      {g.said}: {which}
    </small>
  );
}
function Reading({ K, p, c }: { K: App; p: Person; c: Criterion }) {
  const X = P.data(K);
  if (!sayable(X, p, c)) return null;
  const r = X.model.read(p, c),
    level = P.lvl(r),
    said = saidOf(r);
  if (c.must || gradeOf(r) == null)
    return (
      <span data-tip={`${level}, ${said}`}>
        <Pill tone={P.LV[level][0]} icon={P.LV[level][1]} label={level} />
      </span>
    );
  return (
    <span className="nd-read" data-tip={`${c.name}: ${r.v}/10, ${said}`}>
      <span className="num">
        {r.v}
        <small>/10</small>
      </span>
      <i style={{ "--v": r.sure }} className={(P.EV[r.status] || P.EV.not_stated)[1]} />
    </span>
  );
}

/** the answer to one criterion as a small square: met, likely, not stated or not met. What it rests on is in the tip */
const MARKS: { [status: string]: [string, string] } = {
  met: ["y", "check"],
  probable: ["l", "equal"],
  not_stated: ["u", "minus"],
  not_met: ["n", "x"]
};
function Mark({ K, p, c }: { K: App; p: Person; c: Criterion }) {
  const X = P.data(K);
  if (!sayable(X, p, c)) return null;
  const r = X.model.read(p, c),
    [tone, icon] = MARKS[r.status] ?? MARKS.not_stated,
    said = [c.must || gradeOf(r) == null ? P.lvl(r) : `${r.v} of 10`, saidOf(r)].filter(Boolean).join(", ");
  return (
    <span
      className={`nd-mk ${tone}`}
      role="img"
      aria-label={`${c.name}: ${P.lvl(r)}`}
      data-say={`need:mk-${tone}`}
      data-say-line={`${c.name}: ${[...new Set(said.split(", "))].join(", ")}`}
    >
      <Icon name={icon} size={12} />
    </span>
  );
}

function Sequence({ K, p }: { K: App; p: Person }) {
  const name = P.seqOf(p),
    step = P.stepOf(p);
  if (P.noContact(p)) return <None said="No sequence" />;
  if (name)
    return (
      <Two a={name} b={step >= 3 ? "Stopped on the reply" : step === 2 ? APPWORDS.stage(2) : "Waits for step 1"} />
    );
  return (
    <AddToSequence
      K={K}
      people={[p]}
      onPick={s => P.addToSequence([K.idx(p)], s)}
      button={{
        variant: "secondary",
        className: "nd-seq",
        label: `Add ${p.short} to a sequence`,
        icon: <Icon name="plus" size={13} />,
        children: "Add"
      }}
    />
  );
}

function Crm({ K, p }: { K: App; p: Person }) {
  const i = K.idx(p),
    since = P.sinceOf(p),
    said = isReal()
      ? P.inCrm(p)
        ? since
          ? `Since ${since}`
          : "In CRM"
        : ""
      : P.inCrm(p)
        ? `Since ${2021 + (i % 4)}`
        : P.stepOf(p) >= 5
          ? "Added 3 December"
          : P.addedToCrm(p)
            ? "Added 4 December"
            : "";
  if (said)
    return (
      <span className="ms-ic" data-s-incrm="">
        <Icon name="database" />
        {said}
      </span>
    );
  if (isReal()) return <None said="Not in the CRM" />;
  return (
    <Button
      size="sm"
      variant="ghost"
      label={`Add ${p.short} to the CRM`}
      icon={<Icon name="plus" />}
      data-s-bd={i}
      onClick={() => P.addToCrm([i])}
    >
      Add to the CRM
    </Button>
  );
}

function Company({ K, p }: { K: App; p: Person }) {
  const { T } = P,
    { company, industry, website } = P.job(p),
    name = String(company || "").trim();
  return name ? (
    <span className="ms-ic">
      <Html html={O01CO(K, name, website)} />
      <Press
        label={name}
        className="ms-lnk"
        data-t-pick="company"
        data-v={name}
        data-tip={`Show only the people of ${name}${industry ? `, ${industry}` : ""}`}
        onClick={() => T.pick("company", [name])}
      >
        {name}
      </Press>
    </span>
  ) : (
    <None />
  );
}

function cell(K: App, c: Col<Person>, p: Person): ReactNode {
  switch (c.id) {
    case "status":
      return <Status K={K} p={p} />;
    case "title":
      return <Two a={P.job(p).title || ""} b={String(P.job(p).company || "")} />;
    case "company":
      return <Company K={K} p={p} />;
    case "score":
      return <Ring K={K} p={p} size={30} />;
    case "exp": {
      const from = P.job(p).from,
        here = from ? (isReal() ? new Date().getFullYear() : 2026) - Number(from) : null;
      return (
        <Two
          a={yearsSaid(p.years_total)}
          b={here == null ? "" : here < 1 ? "new in this role" : `${here} in this role`}
        />
      );
    }
    case "edu": {
      const [school = "", degree] = P.education(p);
      return <Two a={school} b={degree} />;
    }
    case "lang":
      return <Tokens xs={(p.languages || []).map(l => l.name)} />;
    case "skills":
      return <Tokens xs={p.skills || []} />;
    case "seq":
      return <Sequence K={K} p={p} />;
    case "crm":
      return <Crm K={K} p={p} />;
    case "owner": {
      const o = P.ownerNow(p);
      return o ? <Face who={o} /> : <None said="No owner" />;
    }
    case "source": {
      const s = P.sourceOf(p);
      return (
        <span className="ms-ic" title={P.nameOf(s)}>
          <Icon name={s.ic || "search"} />
          <span>{P.nameOf(s)}</span>
        </span>
      );
    }
    case "added":
      return shortDates(P.addedDay(p));
    case "last":
      return <Text>{shortDates(P.lastSaid(p))}</Text>;
  }
  const crit = P.data(K).model.crit.find(x => `c-${x.id}` === c.id);
  return crit ? <Mark K={K} p={p} c={crit} /> : null;
}

/** under the name: the town and the years, or that the CRM no longer lists them. The panel beside the list says the town */
const Under = ({ K, p }: { K: App; p: Person }) =>
  useGone(p.bo?.id) ? <LeftCrm id={p.bo?.id} /> : <PlaceYears place={K.city(p)} years={p.years_total} />;
/** the one mark beside a name: which search brought the person, and whether the CRM holds them, in its tip and to a screen reader */
function FoundBy({ p }: { p: Person }) {
  const s = P.sourceOf(p),
    crm = s.ic === "database",
    gone = useGone(p.bo?.id),
    /* a search is named with the service that answered it; the CRM is its own name, said once */
    said = `Found by ${P.nameOf(s)}${crm ? "" : `, ${APPSERVICE.searchHead}`}${!crm && !gone && P.inCrm(p) ? ". In the CRM" : ""}`;
  return (
    <span className="nd-by" role="img" aria-label={said} data-tip={said}>
      <Icon name={s.ic || "search"} size={12} />
    </span>
  );
}
const Who = ({ K, p }: { K: App; p: Person }) => (
  <span className="nd-who">
    <Html html={K.av(p, 28)} />
    <span>
      <span className="nd-nm">
        <Press label={p.short} className="ms-open" data-tip={p.short} onClick={() => P.T.spec.open(K.idx(p))}>
          {p.short}
        </Press>
        {P.isNew(p) ? (
          <span className="nd-new" data-tip="New since the last run">
            {" New "}
          </span>
        ) : null}
      </span>
      {P.noContact(p) ? <NoContact p={p} /> : <Under K={K} p={p} />}
    </span>
    {P.noContact(p) ? null : <PersonMarks K={K} p={p} small />}
    <FoundBy p={p} />
    <span className="nd-out-link">
      <Profile of={p.short} href={p.linkedin} />
    </span>
  </span>
);

export const drawPeople = (K: App): Draw<Person> => ({
  name: p => <Who K={K} p={p} />,
  cell: (c, p) => cell(K, c, p),
  value(c, v) {
    if (c.id === "status") return <StepPill v={v} />;
    if (c.id.startsWith("c-") && P.LV[v]) return <Pill tone={P.LV[v][0]} icon={P.LV[v][1]} label={v} />;
  }
});

/** a person on a phone: the name, the score, the job, the two strongest criteria and the step */
export function PersonCard({ K, p }: { K: App; p: Person }) {
  const X = P.data(K),
    { model } = X,
    { title, company } = P.job(p),
    top = [...model.crit]
      .filter(c => sayable(X, p, c))
      .sort((a, b) =>
        a.must || b.must
          ? Number(!!a.must) - Number(!!b.must)
          : model.read(p, b).v * model.S.w[b.id] - model.read(p, a).v * model.S.w[a.id]
      )
      .slice(0, 2);
  return (
    <div className="ms-tcard">
      <Who K={K} p={p} />
      <span className="nd-score">
        <Ring K={K} p={p} size={34} />
        <Answered K={K} p={p} />
      </span>
      <Gate p={p} />
      <p>{[title, company].filter(Boolean).join(" at ")}</p>
      {top.map(c => (
        <span key={c.id} className="ms-ttop">
          <small>{c.name}</small>
          <Reading K={K} p={p} c={c} />
        </span>
      ))}
      <Status K={K} p={p} />
    </div>
  );
}
