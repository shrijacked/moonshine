/* The people a search found, on the tab of a need: the score, what each criterion of the need says, when they were found, and the yes or no.
   The big table with its bulk actions stays on the search's own page ("Open as a table"). */
import "../say/index.ts";
import { useState } from "react";
import type { App, Person, SearchRec } from "../../../../src/screen-types.ts";
import { Button, Hit } from "../../_kit/react/button.tsx";
import { Html, Icon } from "../../_kit/react/kit.tsx";
import { Menu } from "../../_kit/react/popup.tsx";
import { tellFits } from "../found-feedback.ts";
import { skipIn } from "../need-join.ts";
import { O01NEEDPPL } from "../screen-need.ts";
import { APPSERVICE, APPWORDS } from "../words.ts";
import { again, data, per, pid, pos, R, str } from "./base.ts";
import { keptPlace } from "./crm.ts";
import { heldOf, needAsk } from "./need-add.ts";
import { Ring } from "./marks.tsx";
import { addPerson, widenBy } from "./people-moves.ts";
import { rowsOf } from "./rows.ts";
import { timeWords } from "./schedule.ts";
import { useArrivals } from "../table/coming.tsx";
import { Bar, Spot, useLight } from "../waiting.tsx";
import { peopleFor, shortDay, stepOf } from "./tab-data.ts";
import { isWd } from "./widen.ts";

/** rows drawn at once; a hundred people stay one press away */
export const FIRST = 40;

const MARK: Record<string, [string, string]> = {
  met: ["Met", "check"],
  probable: ["Likely", "equal"],
  not_stated: ["Not stated", "minus"],
  not_met: ["Not met", "x"]
};

function Marks({ K, p }: { K: App; p: Person }) {
  const X = data(K);
  if (!X.critOK() || p.lite) return <span className="sx-tk" />;
  return (
    <span className="sx-tk">
      {[...X.model.musts, ...X.model.scored].map(c => {
        const r = X.model.read(p, c),
          [said, icon] = MARK[r.pending ? "not_stated" : r.status] ?? MARK.not_stated;
        return (
          <i
            key={c.id}
            className={r.pending ? "not_stated" : r.status}
            role="img"
            aria-label={`${c.name}: ${said.toLowerCase()}`}
            data-tip={`${c.name}: ${said.toLowerCase()}`}
          >
            <Icon name={icon} size={11} />
          </i>
        );
      })}
    </span>
  );
}

function Stage({ K, S, p, step }: { K: App; S: SearchRec; p: Person; step: number }) {
  const [by, setBy] = useState<HTMLElement | null>(null),
    n = needAsk(K, S),
    held = heldOf(K, p),
    said = step < 0 ? "Skipped" : APPWORDS.stage(step),
    skip = (on: boolean) => {
      if (!n) return;
      skipIn(data(K), n, held, on);
      tellFits(K, [pid(K, p)], on ? false : null);
      again(K);
    },
    name = str(p.short || p.name);
  return (
    <>
      <Hit
        label={`Stage of ${name}`}
        className={`sx-stage s${step}`}
        aria-haspopup="menu"
        data-sx-stage=""
        onClick={e => setBy(e.currentTarget)}
      >
        {said}
        <Icon name="chevron-down" size={11} />
      </Hit>
      {by ? (
        <Menu
          by={by}
          label={`Stage of ${name}`}
          onClose={() => setBy(null)}
          items={
            step < 0
              ? [{ label: "Put back in the need", icon: "undo-2", run: () => skip(false) }]
              : [
                  ...APPWORDS.stages.slice(1).map((l, i) => ({
                    label: l,
                    off: i + 1 === step,
                    run: () => {
                      O01NEEDPPL.set(held, i + 1);
                      again(K);
                    }
                  })),
                  { label: "Skip in this need", icon: "user-x", apart: true, run: () => skip(true) }
                ]
          }
        />
      ) : null}
    </>
  );
}

function Decision({ K, S, p, step }: { K: App; S: SearchRec; p: Person; step: number }) {
  const name = str(p.short || p.name);
  if (step !== 0) return <Stage K={K} S={S} p={p} step={step} />;
  return (
    <>
      <Hit
        label={`No to ${name}`}
        className="sx-no"
        data-sx-no=""
        onClick={() => {
          const n = needAsk(K, S),
            held = heldOf(K, per(K, keptPlace(K, S, pid(K, p))));
          if (!n) return;
          skipIn(data(K), n, held, true);
          tellFits(K, [pid(K, held)], false);
          K.toast(`${name} is skipped in this need`, () => {
            skipIn(data(K), n, held, false);
            tellFits(K, [pid(K, held)], null);
            again(K);
          });
          again(K);
        }}
      >
        No
      </Hit>
      <Hit
        label={`Yes to ${name}`}
        className="sx-yes"
        data-sx-yes=""
        onClick={() => {
          /* a must-have that fails is asked about in the person's panel */
          addPerson(K, pid(K, p));
          if (R.askAdd != null) R.person = R.askAdd;
          again(K);
        }}
      >
        Yes
      </Hit>
    </>
  );
}

/** when this person was found; a dash where the search kept no time */
function foundSaid(S: SearchRec, p: Person) {
  const said = p.foundAt ? timeWords(p.foundAt) : S.foundAt(p);
  return /^not run/i.test(said) ? "-" : shortDay(said).replace(/ (\d{1,2}:\d{2})$/, ", $1");
}

type RowOf = {
  K: App;
  S: SearchRec;
  p: Person;
  step: number /** its place in the lines a run just brought */;
  turn?: number;
};
function Row({ K, S, p, step, turn }: RowOf) {
  const name = str(p.short || p.name) || "Name not stated",
    job = [str(pos(p)[0]?.title || p.headline), str(pos(p)[0]?.company)].filter(Boolean).join(", ");
  const face = (
    <>
      <Html html={K.av(p, 32)} />
      <span>
        <b>
          <span className="ms-open">{name}</span>
          {S.isNew(p) ? <em data-tip="New since the last run">New</em> : null}
        </b>
        <small>{job || K.city(p)}</small>
      </span>
    </>
  );
  return (
    <div
      className={`sx-p ${step < 0 ? "out" : ""} ${turn == null ? "" : "sx-in"}`}
      style={turn == null ? undefined : { "--turn": turn }}
      data-t-row={pid(K, p)}
    >
      <span className="sx-who">
        <Hit
          label={`Open ${name}`}
          className="sx-pn"
          onClick={() => {
            R.person = keptPlace(K, S, pid(K, p));
            again(K);
          }}
        >
          {face}
        </Hit>
        {isWd(S) && p.pdl && p.vendor !== "renidly" ? (
          <Hit
            label={`Find people similar to ${name}`}
            className="sx-sim"
            data-tip={`One ${APPSERVICE.search} search of every person like ${name}`}
            data-wd-sim={pid(K, p)}
            onClick={() => widenBy(K, "similar", p.name || p.short || "", p)}
          >
            <Icon name="users-round" size={13} />
          </Hit>
        ) : null}
      </span>
      <span className="sx-sc">
        <Ring K={K} p={p} size={32} of={S} />
      </span>
      {APPSERVICE.searchScores ? null : <Marks K={K} p={heldOf(K, p)} />}
      <small className="sx-dt">{foundSaid(S, p)}</small>
      <span className="sx-ac">
        <Decision K={K} S={S} p={p} step={step} />
      </span>
    </div>
  );
}

/** grey lines while a run brings its people */
function Soon({ n }: { n: number }) {
  const light = useLight();
  return (
    <div aria-hidden="true">
      {Array.from({ length: n }, (_, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: grey lines, all the same
        <div key={i} className="sx-p mt-soon" style={{ ...light, "--turn": i }}>
          <span className="sx-who">
            <Spot round />
            <span className="sx-grey2">
              <Bar width={`${34 + ((i * 17) % 26)}%`} />
              <Bar width={`${46 + ((i * 23) % 34)}%`} />
            </span>
          </span>
          <Spot round />
          {APPSERVICE.searchScores ? null : <Bar width="auto" />}
          <Bar width="auto" />
          <Bar width="auto" />
        </div>
      ))}
    </div>
  );
}

/** the people of the search, those to review first, then by the order of the search; `only` holds the people of the picked run */
export function listed(K: App, S: SearchRec, only: Set<string> | null) {
  const order = S.people.length ? rowsOf(K, S) : peopleFor(K, S),
    rank = (s: number) => (s === 0 ? 0 : s > 0 ? 1 : 2);
  return order
    .filter(p => !only || only.has(String(p.id).replace(/^pdl-/, "")))
    .map((p, i) => ({ p, step: stepOf(K, S, p), i }))
    .sort((a, b) => rank(a.step) - rank(b.step) || a.i - b.i);
}

type PeopleOf = {
  K: App;
  S: SearchRec;
  rows: ReturnType<typeof listed> /** how many a running search may still bring */;
  coming?: number;
};
export function People({ K, S, rows, coming = 0 }: PeopleOf) {
  const [all, setAll] = useState(false),
    shown = all ? rows : rows.slice(0, FIRST),
    fresh = useArrivals(
      shown.map(r => String(r.p.id ?? pid(K, r.p))),
      coming > 0
    );
  return (
    <div className={`sx-ls ${APPSERVICE.searchScores ? "nomarks" : ""}`} data-sx-people="">
      <div className="sx-p sx-th" aria-hidden="true">
        <span>Person</span>
        <span>Score</span>
        {APPSERVICE.searchScores ? null : <span data-say="need:marks">Criteria</span>}
        <span data-say="need:found">Found</span>
        <span data-say="need:decision">Decision</span>
      </div>
      {shown.map(({ p, step }) => (
        <Row
          key={String(p.id ?? pid(K, p))}
          K={K}
          S={S}
          p={p}
          step={step}
          turn={fresh.get(String(p.id ?? pid(K, p)))}
        />
      ))}
      {coming ? <Soon n={Math.min(8, coming)} /> : null}
      {rows.length > shown.length ? (
        <Button kind="quiet" small label={`Show ${rows.length - shown.length} more`} onClick={() => setAll(true)} />
      ) : null}
    </div>
  );
}
