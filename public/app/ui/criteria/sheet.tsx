/* The assessment of the need that is open, on the sheet: what it reads from the need and where each change is kept. */

import { Button } from "@astryxdesign/core/Button";
import { type ReactNode, useState } from "react";
import type { App, Criterion, Need, Needs, Person } from "../../../../src/screen-types.ts";
import { APP } from "../../_kit/app.ts";
import { Html, Icon } from "../../_kit/react/kit.tsx";
import { Window } from "../../_kit/react/window.tsx";
import { calibrateOff } from "../not-connected.ts";
import { AppStore } from "../store.ts";
import { needKey, type Reading } from "../verdicts.ts";
import { APPSERVICE, plural } from "../words.ts";
import { AssessSheet } from "./assess.tsx";
import { preview, weighed } from "./assess-logic.ts";
import {
  type AssessProps,
  type Criterion9,
  type Kind9,
  type Level9,
  levelAt,
  type Person9,
  scores
} from "./assess-types.ts";
import { keepLevels, levelsOf } from "./levels.ts";
import { HowScored } from "./score.tsx";
import { C, calibrate, editOne, host, keep, peopleOf, calibratedOn } from "./state.ts";
import { rank, want } from "./wanted.ts";
import { setKind, setWeight, spread } from "./weights.ts";
import { isMine, keepMine, openList, W } from "./window.ts";

/* a question of the call is a line of the need; this start says a no fails it */
const MUST = "Must-have · ";
const ASK = "ask:";
const asked = (X: Needs) => X.open?.callQuestions ?? [];
const questionOf = (line: string) => (line.startsWith(MUST) ? line.slice(MUST.length) : line);

const redraw = () => host.redraw();

function setAsked(X: Needs, lines: string[]) {
  if (!X.open) return;
  X.open.callQuestions = lines;
  X.save("needs");
  redraw();
}

const kindOfCriterion = (c: Criterion): Kind9 =>
  c.must ? "must" : c.importance === "important" ? "important" : "nice";

/** the reading of a person as it is stored, with what the screens' shared type leaves out: the levels */
const readingOf = (p: Person, n: Need): Reading | undefined => p.verdicts?.[needKey(n)];
/** how many people were read at each level: only a level the AI gave counts, not a status */
function counted(K: App, X: Needs, c: Criterion, levels: Level9[]) {
  const n = X.open;
  if (c.must || !levels.length || !n) return undefined;
  const counts = levels.map(() => 0);
  for (const p of peopleOf(K, X)) {
    const level = readingOf(p, n)?.of[c.id]?.level;
    if (level) counts[levelAt(levels, level)] += 1;
  }
  return counts;
}

function items(K: App, X: Needs): Criterion9[] {
  const m = X.model,
    n = X.open;
  if (!n) return [];
  const own = m.crit.map(c => {
    const levels = levelsOf(n, c.id);
    return {
      id: c.id,
      name: c.name,
      what: c.def === c.name ? "" : c.def,
      kind: kindOfCriterion(c),
      weight: m.S.w[c.id] || 0,
      levels: levels.length ? levels : undefined,
      counts: counted(K, X, c, levels),
      quote: c.quote ? `From the job text: “${c.quote}”` : (c.src ?? "")
    };
  });
  const calls = asked(X).map((line, i): Criterion9 => ({
    id: ASK + i,
    name: questionOf(line),
    what: "",
    kind: "ask",
    weight: 0,
    callMust: line.startsWith(MUST)
  }));
  return [...own, ...calls];
}

/** the people of the need: those who pass every must first, then by score. With a draft, what it would give, and the score of today beside it */
function people(K: App, X: Needs, draft?: Criterion9[]): Person9[] {
  const m = X.model,
    own = !APPSERVICE.searchScores,
    musts = !own ? [] : draft ? draft.filter(c => c.kind === "must") : m.musts.map(c => ({ id: c.id, name: c.name })),
    w = draft ? Object.fromEntries(draft.filter(scores).map(c => [c.id, c.weight])) : null;
  return peopleOf(K, X)
    .map(p => {
      let miss: Person9["miss"];
      for (const must of musts) {
        const c = find(X, must.id),
          r = c ? m.read(p, c) : null;
        if (r?.status === "not_met") {
          miss = { kind: "no", name: must.name };
          break;
        }
        if (!miss && (!r || r.pending || r.status === "not_stated")) miss = { kind: "unsure", name: must.name };
      }
      const now = X.scoreOf(p),
        was = now == null ? null : Math.round(now),
        none = own && w && !Object.values(w).some(Boolean),
        score = none
          ? null
          : own && w && was != null
            ? preview(w, (id, v) => {
                const c = find(X, id);
                return c ? m.pts(p, c, { ...m.S.w, [id]: v }) : 0;
              })
            : was;
      return { id: String(p.id), name: p.name, face: <Html html={K.av(p, 20)} />, score, was, miss };
    })
    .sort(
      (a, b) =>
        Number(!!a.miss) - Number(!!b.miss) ||
        (b.score ?? -1) - (a.score ?? -1) ||
        (a.score == null ? a.name.localeCompare(b.name) : 0)
    );
}

/** what the draft changes for the people, said before it is saved */
function said(before: Person9[], after: Person9[]) {
  const moved = after.filter(p => p.score !== p.was).length,
    passed = (l: Person9[]) => l.filter(p => p.miss?.kind !== "no").length,
    gained = passed(after) - passed(before);
  return `${plural(moved, "score")} change${moved === 1 ? "s" : ""}. ${
    gained === 0
      ? "The same people pass the musts"
      : `${plural(Math.abs(gained), "person", "people")} ${gained > 0 ? "more" : "fewer"} pass the musts`
  }.`;
}

/* ---- the draft of a need that runs: nothing is kept before Save ---- */

/** the other scored ones share 100 again once one joins or leaves them */
function respread(list: Criterion9[]): Criterion9[] {
  const scored = list.filter(scores),
    w: { [id: string]: number } = Object.fromEntries(scored.map(c => [c.id, c.weight]));
  spread(w, scored, scored.length ? 100 : 0);
  return list.map(c => (scores(c) ? { ...c, weight: w[c.id] } : { ...c, weight: 0 }));
}

function apply(X: Needs, was: Criterion9[], draft: Criterion9[]) {
  const m = X.model,
    n = X.open;
  if (!n) return;
  n.callQuestions = draft.filter(c => c.kind === "ask").map(c => (c.callMust ? MUST : "") + c.name);
  X.save("needs");
  const kept = new Set(draft.filter(c => c.kind !== "ask").map(c => c.id));
  for (const c of was) if (c.kind !== "ask" && !kept.has(c.id)) host.remove?.(c.id);
  const w: { [id: string]: number } = {};
  for (const d of draft) {
    if (d.kind === "ask") continue;
    let c = find(X, d.id);
    if (!c) {
      host.add({ name: d.name, desc: d.what || d.name, must: d.kind === "must", w: 15 });
      c = m.crit[m.crit.length - 1];
    } else {
      const def = d.what || c.name;
      if (c.name !== d.name || (d.what !== "" && c.def !== def)) {
        c.name = d.name;
        c.def = def;
        if (!c.isNew) c.edited = true;
      }
      setKind(m, c, d.kind === "must", d.weight);
    }
    if (d.kind === "important" || d.kind === "nice") {
      rank(X, c, d.kind);
      w[c.id] = d.weight;
    }
    keepLevels(n, c.id, d.levels ?? []);
  }
  Object.assign(m.S.w, w);
  m.S.from = "hand";
  keep(X);
  C.note = "Saved.";
}

const lineOf = (id: string) => Number(id.slice(ASK.length));
const find = (X: Needs, id: string) => X.model.crit.find(c => c.id === id);
function place(X: Needs, id: string, kind: Kind9) {
  const m = X.model;
  if (id.startsWith(ASK)) {
    if (kind === "ask") return;
    const line = asked(X)[lineOf(id)],
      name = questionOf(line);
    setAsked(
      X,
      asked(X).filter((_, i) => i !== lineOf(id))
    );
    want(kind);
    host.add({ name, desc: name, must: kind === "must", w: 15 });
    /* the window draws the page when it closes; here there is none */
    return redraw();
  }
  const c = find(X, id);
  if (!c) return;
  if (kind === "ask") {
    if (!c.must && m.scored.length < 2) {
      C.note = "A need keeps at least one scored criterion.";
      return redraw();
    }
    /* the selection goes with the line to its new group */
    C.open = ASK + asked(X).length;
    setAsked(X, [...asked(X), (c.must ? MUST : "") + c.name]);
    host.remove?.(id);
    return redraw();
  }
  setKind(m, c, kind === "must", c.must ? 15 : m.S.w[c.id] || 0);
  if (kind !== "must") rank(X, c, kind);
  keep(X);
  redraw();
}

function add(X: Needs, kind?: Kind9) {
  C.note = "";
  if (kind === "ask") return setAsked(X, [...asked(X), "New question"]);
  want(kind);
  openList(host);
}

/** a need runs once a search of it is on a schedule: people arrive and are scored without anyone asking */
const running = (X: Needs, n: Need) => {
  const at = X.needs.indexOf(n);
  return X.searches.some(x => x?.need === at && x.state !== "Paused" && (x.f ? x.f.rep !== "once" : !!x.sched));
};

/** how to bring back the last criterion removed; key Z does it too, through the toast */
let back: (() => void) | undefined;
const bringBack = () => {
  const act = back;
  back = undefined;
  act?.();
};
function offerBack(name: string, restore: () => void) {
  back = restore;
  APP.toast(`${name} is removed`, bringBack);
}

/** takes a criterion of the need out, and says how to have it again, with its weight and its place */
function removeOne(X: Needs, id: string) {
  if (id.startsWith(ASK)) {
    const lines = asked(X);
    setAsked(
      X,
      lines.filter((_, i) => i !== lineOf(id))
    );
    return offerBack(questionOf(lines[lineOf(id)]), () => setAsked(X, lines));
  }
  const m = X.model,
    c = find(X, id),
    was = { crit: [...m.crit], scored: [...m.scored], musts: [...m.musts], w: { ...m.S.w } };
  if (!c) return;
  host.remove?.(id);
  redraw();
  /* the last scored one stays, and then there is nothing to bring back */
  if (m.crit.includes(c)) return;
  offerBack(c.name, () => {
    for (const k of ["crit", "scored", "musts"] as const) m[k].splice(0, m[k].length, ...was[k]);
    Object.assign(m.S.w, was.w);
    C.note = "";
    keep(X);
    C.open = c.id;
    redraw();
  });
}

type SheetProps = { K: App; X: Needs; lead?: ReactNode };
export function Sheet({ K, X, lead }: SheetProps) {
  const n = X.open,
    [edit, setEdit] = useState<{ need: Need; was: Criterion9[]; list: Criterion9[] } | null>(null),
    [added, setAdded] = useState(0),
    /* the person whose score is opened; "How this is computed" of a profile arrives with one */
    [score, setScore] = useState(() => C.person != null),
    list = items(K, X);
  if (!n) return null;
  const draft = edit?.need === n ? edit : null,
    /* the criteria of a need that runs change what its people score, so they are changed apart and saved at once */
    runs = running(X, n),
    readOnly = runs && !draft,
    change = (make: (l: Criterion9[]) => Criterion9[]) => draft && setEdit({ ...draft, list: make(draft.list) }),
    one = (id: string, part: Partial<Criterion9>) => change(l => l.map(c => (c.id === id ? { ...c, ...part } : c))),
    select = (id: string) => {
      C.open = id;
      redraw();
    };
  const live: AssessProps = {
    items: list,
    people: people(K, X),
    onEdit: (id, { name, what }) => {
      if (id.startsWith(ASK)) {
        const lines = [...asked(X)],
          at = lineOf(id);
        lines[at] = (lines[at].startsWith(MUST) ? MUST : "") + (name ?? questionOf(lines[at]));
        return setAsked(X, lines);
      }
      const c = find(X, id);
      if (!c) return;
      if (name !== undefined) c.name = name;
      if (what !== undefined) c.def = what;
      if (!c.isNew) c.edited = true;
      keep(X);
      redraw();
    },
    onKind: (id, kind) => place(X, id, kind),
    onCallMust: (id, on) =>
      setAsked(
        X,
        asked(X).map((line, i) => (i === lineOf(id) ? (on ? MUST : "") + questionOf(line) : line))
      ),
    onWeight: (id, to) => {
      const c = find(X, id);
      if (!c) return;
      setWeight(X.model, c, to);
      keep(X);
      redraw();
    },
    onLevels: (id, levels) => {
      keepLevels(n, id, levels);
      redraw();
    },
    onRemove: id => removeOne(X, id),
    onAdd: kind => add(X, kind),
    onWrite: (name, kind, what) => {
      if (kind === "ask") return setAsked(X, [...asked(X), name]);
      want(kind);
      host.add({ name, desc: what ?? name, must: kind === "must", w: 15 });
      redraw();
    },
    saved: id => isMine(list.find(c => c.id === id)?.name ?? ""),
    onSave: id => {
      const c = list.find(x => x.id === id);
      if (!c) return;
      keepMine({ name: c.name, desc: c.what || c.name, must: c.kind === "must" });
      AppStore.save("spec");
      redraw();
    },
    onWindow: id => {
      const c = find(X, id);
      if (c && !W.on) editOne(X.model, c);
    }
  };
  const drafted: Partial<AssessProps> = draft
    ? {
        items: draft.list,
        people: people(K, X, draft.list),
        onEdit: one,
        onKind: (id, kind) =>
          change(l => respread(l.map(c => (c.id === id ? { ...c, kind, weight: c.weight || 15 } : c)))),
        onCallMust: (id, callMust) => one(id, { callMust }),
        onWeight: (id, to) =>
          change(l => {
            const w = weighed(l.filter(scores), id, to);
            return l.map(c => (scores(c) ? { ...c, weight: w[c.id] } : c));
          }),
        onLevels: (id, levels) => one(id, { levels }),
        onRemove: id => {
          const was = draft;
          change(l => respread(l.filter(c => c.id !== id)));
          offerBack(was.list.find(c => c.id === id)?.name ?? "", () => setEdit(was));
        },
        onAdd: kind => {
          const id = `new:${added}`;
          setAdded(added + 1);
          change(l => respread([...l, { id, name: "New criterion", what: "", kind, weight: 15 }]));
          select(id);
        },
        onWindow: undefined,
        effect: (
          <p className="as-effect" role="status" data-as-effect="">
            <span className="as-effect-t">{said(people(K, X), people(K, X, draft.list))}</span>
          </p>
        )
      }
    : {};
  const unread =
    draft || APPSERVICE.searchScores ? 0 : peopleOf(K, X).filter(p => readingOf(p, n)?.levelsMissed).length;
  const off = calibrateOff();
  const sheet = (
    <AssessSheet
      {...live}
      {...drafted}
      readOnly={readOnly}
      lead={lead}
      weighed={calibratedOn(X)}
      onScore={
        APPSERVICE.searchScores
          ? undefined
          : id => {
              C.person = K.P.find(p => String(p.id) === id)?.id ?? null;
              setScore(true);
            }
      }
      picked={C.open}
      onPick={select}
      actions={
        <>
          {C.note && !draft ? (
            <span role="status" data-cr-note="">
              {C.note}
            </span>
          ) : null}
          {draft ? (
            <>
              <Button size="sm" variant="ghost" label="Cancel" data-as-cancel="" onClick={() => setEdit(null)} />
              <Button
                size="sm"
                variant="primary"
                label="Save"
                data-as-save=""
                onClick={() => {
                  apply(X, draft.was, draft.list);
                  setEdit(null);
                  redraw();
                }}
              />
            </>
          ) : (
            <>
              {APPSERVICE.searchScores ? null : (
                <Button
                  size="sm"
                  variant="secondary"
                  label="Calibrate"
                  icon={<Icon name="scale" />}
                  isDisabled={!!off}
                  tooltip={off?.why}
                  data-s-round=""
                  data-say={off ? undefined : "need:calibrate"}
                  onClick={() => {
                    calibrate(K, X);
                    K.redraw();
                  }}
                />
              )}
              {runs ? (
                <Button
                  size="sm"
                  variant="secondary"
                  label="Edit"
                  data-say="need:edit"
                  icon={<Icon name="pencil" />}
                  data-as-edit=""
                  onClick={() => {
                    C.note = "";
                    setEdit({ need: n, was: list, list });
                  }}
                />
              ) : null}
              <Button
                size="sm"
                variant="primary"
                label="Add criteria"
                data-say="need:addcrit"
                icon={<Icon name="plus" />}
                data-cr-add=""
                onClick={() => {
                  if (!readOnly) return add(X);
                  /* on a need that runs the new one is part of a change that Save applies */
                  const id = `new:${added}`;
                  setAdded(added + 1);
                  setEdit({
                    need: n,
                    was: list,
                    list: respread([...list, { id, name: "New criterion", what: "", kind: "nice", weight: 15 }])
                  });
                  select(id);
                }}
              />
            </>
          )}
        </>
      }
    />
  );
  return (
    <>
      {sheet}
      {unread ? (
        <p className="as-rule" data-as-unread="">
          The written levels were not read for {plural(unread, "person", "people")}: their score stands on met and not
          met.
        </p>
      ) : null}
      {score ? (
        <Window
          title="How a score is computed"
          width={680}
          className="cr-score"
          onClose={() => setScore(false)}
          footer={<Button variant="secondary" label="Close" onClick={() => setScore(false)} />}
        >
          <HowScored K={K} X={X} />
        </Window>
      ) : null}
    </>
  );
}
