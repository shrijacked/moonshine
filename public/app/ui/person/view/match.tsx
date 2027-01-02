/* Match, the reading of a person against the criteria of the open need. The page shows it in two columns with what proves each one
   (PageMatch); the side panel keeps its narrow list (Match). */
import "../../say/index.ts";
import "./match.css";
import { type ReactNode, useState } from "react";
import type { App, Criterion } from "../../../../../src/screen-types.ts";
import { Button, Hit } from "../../../_kit/react/button.tsx";
import { Html, Icon } from "../../../_kit/react/kit.tsx";
import { O01CO } from "../../data.ts";
import { isReal, noContact } from "../../people/members.ts";
import { fitIn } from "../../need-people.ts";
import { addNote } from "../../person-notes.ts";
import { S } from "../../profile/state.ts";
import { keepDraft } from "../../profile/talk.ts";
import { Fit } from "../../searches/person.tsx";
import { APPSERVICE } from "../../words.ts";
import { saidOf } from "../../verdicts.ts";
import { isMet, type Reading, toCheck } from "./model.ts";
import { Ring, Section, Tick, Unweighed } from "./parts.tsx";
import { type Item, proofFor, saysMore } from "./proof.ts";
import { madeOf, mustsOf, pointsOf, rankOf } from "./stand.ts";
import type { Part } from "./tabs.tsx";

/** a line of proof starts with a capital, whatever the profile's words start with */
export const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** what the people search said of this person when it found them for the open need: never the app's score */
const SearchFit = ({ p, v }: Pick<Part, "p" | "v">) =>
  v.cur ? (
    <div className="mc-fit">
      <Fit fit={fitIn(v.cur.need, p)} />
    </div>
  ) : null;

/** what stands where no criterion was read */
const Unread = ({ v }: Pick<Part, "v">) =>
  !APPSERVICE.searchScores ? (
    <p className="pr-empty">The criteria of this need are not confirmed yet.</p>
  ) : v.cur?.score == null ? (
    <p className="pr-empty">{APPSERVICE.searchHead} scores only the people it finds for this need.</p>
  ) : null;

export function Match({ K, p, v, to }: Part) {
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set()),
    flip = (id: string) => setOpen(was => new Set(was.has(id) ? [...was].filter(x => x !== id) : [...was, id])),
    all = v.criteria.every(x => open.has(x.c.id)),
    said = v.cur?.score == null ? "" : p.reason,
    ask = p.to_check ?? [];
  if (!v.cur) return <p className="pr-empty">Add to a need to see the match.</p>;
  if (!v.criteria.length)
    return (
      <>
        <SearchFit p={p} v={v} />
        <Unread v={v} />
      </>
    );
  const rank = rankOf(K, p, v),
    must = mustsOf(v),
    groups = [
      ["Must have", v.criteria.filter(x => x.c.must)],
      ["Nice to have", v.criteria.filter(x => !x.c.must)]
    ] as const;
  return (
    <>
      {said ? <p className="pr-why">{said}</p> : null}
      <div className="pr-sum" data-pf-score="">
        {v.cur.score == null ? <Unweighed K={K} size={44} /> : <Ring v={v.cur.score} size={44} tip={madeOf(K, p, v)} />}
        <span>
          <b>
            {v.criteria.filter(x => isMet(x.r)).length} of {v.criteria.length} met
          </b>
          {rank || must ? <small data-say="person:rank">{[rank, must].filter(Boolean).join(" · ")}</small> : null}
          {v.criteria.some(x => toCheck(x.r)) ? (
            <small>
              To check:{" "}
              {v.criteria
                .filter(x => toCheck(x.r))
                .map(x => x.c.name)
                .join(", ")}
            </small>
          ) : null}
        </span>
      </div>
      <SearchFit p={p} v={v} />
      {groups
        .filter(([, xs]) => xs.length)
        .map(([name, xs], i) => (
          <Section
            key={name}
            title={name}
            say={name === "Must have" ? "sec-must" : "sec-nice"}
            said={`${xs.filter(x => isMet(x.r)).length} of ${xs.length}`}
            end={
              i ? null : (
                <Button
                  kind="quiet"
                  small
                  label={all ? "Close all" : "Open all"}
                  data-sb-all=""
                  onClick={() => setOpen(new Set(all ? [] : v.criteria.map(x => x.c.id)))}
                />
              )
            }
          >
            {xs.map(({ c, r }) => {
              const worth = c.must || v.cur?.score == null ? null : pointsOf(K, p, c.id),
                on = open.has(c.id);
              return (
                <div key={c.id} className="pr-cr">
                  <Hit
                    label={c.name}
                    className="pr-crit"
                    aria-expanded={on}
                    data-pr-crit={c.id}
                    data-sb-step={c.must ? undefined : c.id}
                    data-sb-open={c.must ? undefined : c.id}
                    onClick={() => flip(c.id)}
                  >
                    <Tick r={r} />
                    <span>
                      <b>{c.name}</b>
                      <small className={on ? "open" : ""}>{capital(r.ev || "Nothing about this on the profile")}</small>
                    </span>
                    {worth ? (
                      <span className="pr-pts" data-say="person:points">
                        <b>+{worth.points}</b>
                        <small>weight {worth.weight}</small>
                      </span>
                    ) : null}
                  </Hit>
                  {on && !r.pending && r.status !== "not_stated" ? (
                    <Button
                      kind="quiet"
                      small
                      icon="scan-search"
                      label="Show in the profile"
                      data-pf-pick={c.id}
                      onClick={() => {
                        S.pick = c.id;
                        to("career");
                      }}
                    />
                  ) : null}
                </div>
              );
            })}
          </Section>
        ))}
      {ask.length ? (
        <Section title="To check with the person" say="sec-ask">
          {ask.slice(0, 3).map(t => (
            <p key={t} className="pr-check">
              <span>{t}</span>
              <Button
                kind="icon"
                small
                icon="notebook-pen"
                label={`Keep as a note: ${t}`}
                onClick={() => {
                  addNote(K, p, isReal(K), `To check: ${t}`);
                  K.toast("Note added for the team");
                  K.redraw();
                }}
              />
            </p>
          ))}
        </Section>
      ) : null}
    </>
  );
}

const LEVEL = ["Not stated", "Basic", "Working", "Fluent", "Native"];
/** a text with the words of the criterion on a pale ground */
export function Marked({ text, words }: { text: string; words: string[] }) {
  if (!words.length) return <>{text}</>;
  const set = new Set(words.map(w => w.toLowerCase()));
  return (
    <>
      {text.split(/(\p{L}+)/u).map((w, i) =>
        set.has(w.toLowerCase()) ? (
          <mark
            className="mc-mark"
            // oxlint-disable-next-line react/no-array-index-key -- the same word can stand twice in a text
            key={i}
          >
            {w}
          </mark>
        ) : (
          w
        )
      )}
    </>
  );
}

function Shown({ K, x }: { K: App; x: Item }) {
  if (x.kind === "language")
    return (
      <div className="mc-la">
        <b>{x.title}</b>
        <span className="mc-mt" aria-hidden="true">
          {[1, 2, 3, 4].map(i => (
            <i key={i} className={`mc-seg ${i <= (x.level ?? 0) ? "on" : ""}`} />
          ))}
        </span>
        <small className={`mc-lv ${x.level ? "" : "w"}`}>{LEVEL[x.level ?? 0]}</small>
      </div>
    );
  return (
    <div className="mc-p" data-mc-proof={x.kind}>
      {x.kind === "job" || x.kind === "school" ? (
        <Html html={O01CO(K, x.kind === "school" ? x.sub : x.sub || x.title, x.site)} />
      ) : (
        <i className="mc-ic">
          <Icon name={x.kind === "certificate" ? "award" : "text-quote"} size={14} />
        </i>
      )}
      <span>
        {x.kind === "about" ? null : (
          <b className="mc-t">
            <Marked text={x.title} words={x.words} />
          </b>
        )}
        <small className="mc-sub">
          {x.kind === "certificate" ? ["Certificate", x.sub].filter(Boolean).join(", ") : x.sub}
        </small>
        {x.quote ? (
          <q className="mc-q">
            <Marked text={x.quote} words={x.words} />
          </q>
        ) : null}
      </span>
      {x.when ? <em className="mc-when">{x.when}</em> : null}
    </div>
  );
}

/** the question to send for a criterion that is not met yet */
const question = (c: Criterion, missing: string[]) =>
  missing.length ? `Do you work in ${missing.join(" and ")}?` : `What is your experience with ${c.name.toLowerCase()}?`;

function Crit({ K, p, v, x, open, flip, to }: Part & { x: Reading; open: boolean; flip: () => void }) {
  const { c, r } = x,
    proof = proofFor(c, r.pending ? "" : (r.ev ?? ""), p, new Date().getFullYear()),
    worth = c.must || v.cur?.score == null ? null : pointsOf(K, p, c.id),
    missing = proof.items.filter(i => i.kind === "language" && !i.level).map(i => i.title),
    ask = !isMet(r) && !r.pending && !noContact(K, p),
    [all, setAll] = useState(false),
    shown = proof.items.slice(0, all ? proof.items.length : proof.items.length - proof.more),
    further = `${proof.more} more ${proof.items[0]?.kind === "school" ? "diploma" : "job"}${proof.more === 1 ? "" : "s"}`,
    sentence = capital(r.ev || "Nothing about this on the profile");
  return (
    <article className={`mc-c ${open ? "open" : ""}`} data-mc={c.id} data-sb-step={c.must ? undefined : c.id}>
      <Hit
        label={c.name}
        className="mc-h"
        aria-expanded={open}
        data-pr-crit={c.id}
        data-sb-open={c.must ? undefined : c.id}
        onClick={flip}
      >
        <span className="mc-hr">
          <Tick r={r} />
          <b className="mc-name">{c.name}</b>
          <small className={`mc-short ${missing.length ? "w" : ""}`}>
            {proof.short || (r.pending ? "Not read yet" : r.status === "met" ? "" : saidOf(r))}
          </small>
          <Icon name={open ? "chevron-up" : "chevron-down"} size={13} />
        </span>
      </Hit>
      {!r.pending && r.status !== "not_stated" ? (
        <Button
          kind="icon"
          small
          className="mc-see"
          icon="scan-search"
          label="Show in the profile"
          data-tip="Show in the profile"
          data-pf-pick={c.id}
          onClick={() => {
            S.pick = c.id;
            to("career");
          }}
        />
      ) : null}
      {open ? (
        <div className="mc-b">
          {shown.map(i => (
            <Shown key={`${i.kind}${i.title}${i.sub}${i.when}`} K={K} x={i} />
          ))}
          {proof.items.length ? null : <p className="mc-s">{sentence}</p>}
          {proof.more ? (
            <Hit
              label={all ? "Show less" : further}
              className="mc-more"
              data-mc-more={c.id}
              onClick={() => setAll(!all)}
            >
              {all ? "Show less" : further}
            </Hit>
          ) : null}
          {worth || ask ? (
            <footer>
              {worth ? (
                <span className="mc-n" data-say="person:points">{`${worth.points} of ${worth.weight} points`}</span>
              ) : null}
              {ask ? (
                <Button
                  kind="quiet"
                  small
                  icon="message-circle"
                  label={`Ask ${K.first(p)}`}
                  data-mc-ask={c.id}
                  onClick={() => {
                    keepDraft(K, p, question(c, missing));
                    to("activity");
                  }}
                />
              ) : null}
            </footer>
          ) : null}
        </div>
      ) : null}
    </article>
  );
}

/** all open at first when the need asks few things; else only what is not met */
const shutAtFirst = (xs: Reading[]) => new Set(xs.length > 6 ? xs.filter(x => isMet(x.r)).map(x => x.c.id) : []);

export function PageMatch(part: Part) {
  const { K, p, v } = part,
    [shut, setShut] = useState<ReadonlySet<string>>(() => shutAtFirst(v.criteria));
  if (!v.cur) return <p className="pr-empty">Add to a need to see the match.</p>;
  if (!v.criteria.length)
    return (
      <>
        <SearchFit p={p} v={v} />
        <Unread v={v} />
      </>
    );
  const flip = (id: string) => setShut(was => new Set(was.has(id) ? [...was].filter(x => x !== id) : [...was, id])),
    all = v.criteria.every(x => !shut.has(x.c.id)),
    told = v.criteria.flatMap(x => {
      const got = proofFor(x.c, x.r.pending ? "" : (x.r.ev ?? ""), p, new Date().getFullYear());
      return [x.c.name, x.r.ev ?? "", ...got.items.flatMap(i => [i.title, i.sub, i.quote])];
    }),
    said = v.cur.score != null && p.reason && saysMore(p.reason, told) ? p.reason : "",
    ask = p.to_check ?? [],
    rank = rankOf(K, p, v),
    groups = (
      [
        ["Must have", v.criteria.filter(x => x.c.must)],
        ["Nice to have", v.criteria.filter(x => !x.c.must)]
      ] as const
    ).filter(([, xs]) => xs.length);
  const score: ReactNode = (
    <span className="mc-score" data-pf-score="" data-say="person:score" data-say-line={madeOf(K, p, v)}>
      {rank ? (
        <small className="mc-rank" data-say="person:rank">
          {rank}
        </small>
      ) : null}
      {v.cur.score == null ? (
        <Unweighed K={K} size={28} />
      ) : (
        <>
          Score <b className="mc-total">{v.cur.score}</b>
        </>
      )}
    </span>
  );
  return (
    <div className="mc">
      {said ? <p className="pr-why">{said}</p> : null}
      <SearchFit p={p} v={v} />
      <div className={`mc-cols ${groups.length > 1 ? "" : "one"}`}>
        {groups.map(([name, xs], i) => (
          <section key={name} className="mc-g">
            <h3>
              <span data-say={name === "Must have" ? "person:sec-must" : "person:sec-nice"}>{name}</span>
              <small className="mc-gs">{`${xs.filter(x => isMet(x.r)).length} of ${xs.length}`}</small>
              <span className="mc-end">
                {i === groups.length - 1 ? score : null}
                {i === 0 ? (
                  <Button
                    kind="icon"
                    small
                    icon={all ? "chevrons-down-up" : "chevrons-up-down"}
                    label={all ? "Close all" : "Open all"}
                    data-tip={all ? "Close all" : "Open all"}
                    data-sb-all=""
                    onClick={() => setShut(new Set(all ? v.criteria.map(x => x.c.id) : []))}
                  />
                ) : null}
              </span>
            </h3>
            {xs.map(x => (
              <Crit key={x.c.id} {...part} x={x} open={!shut.has(x.c.id)} flip={() => flip(x.c.id)} />
            ))}
          </section>
        ))}
      </div>
      {ask.length ? (
        <Section title="To check with the person" say="sec-ask">
          {ask.slice(0, 3).map(t => (
            <p key={t} className="pr-check">
              <span>{t}</span>
              <Button
                kind="icon"
                small
                icon="notebook-pen"
                label={`Keep as a note: ${t}`}
                onClick={() => {
                  addNote(K, p, isReal(K), `To check: ${t}`);
                  K.toast("Note added for the team");
                  K.redraw();
                }}
              />
            </p>
          ))}
        </Section>
      ) : null}
    </div>
  );
}
