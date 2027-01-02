/* Two people side by side, and the decision under them: who would you call first, why, and what that changed. */

import { Avatar } from "@astryxdesign/core/Avatar";
import { Button } from "@astryxdesign/core/Button";
import { Heading } from "@astryxdesign/core/Heading";
import { Kbd } from "@astryxdesign/core/Kbd";
import { SegmentedControl, SegmentedControlItem } from "@astryxdesign/core/SegmentedControl";
import { TextInput } from "@astryxdesign/core/TextInput";
import { ToggleButton } from "@astryxdesign/core/ToggleButton";
import { useEffect, useState } from "react";
import type { App } from "../../../../src/screen-types.ts";
import { Html, Icon, Press } from "../../_kit/react/kit.tsx";
import { plus, Title } from "../../_kit/react/page.tsx";
import { type Action, Menu } from "../../_kit/react/popup.tsx";
import { Mark } from "../criteria/assess-card.tsx";
import { markOf } from "../criteria/assess-logic.ts";
import { mayAct } from "../table/letters.ts";
import type { Calibration } from "./calib.ts";
import { NOTE, type Two } from "./pair.ts";
import { capital } from "./person.ts";
import { Candidate } from "./profile.tsx";
import type { Profile, Proposal } from "./types.ts";
import "../criteria/assess.css";

/** a key acts as the button it is written on, while nothing is being typed and no window is open */
function onKey(e: KeyboardEvent, two: Two) {
  const t = e.target instanceof HTMLElement ? e.target : null,
    k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  if (e.metaKey || e.ctrlKey || e.altKey || e.defaultPrevented) return;
  /* a window over the calibration takes the keys; the window that holds it does not */
  const over = document.querySelectorAll("dialog[open], [aria-modal='true']:not(dialog)");
  if ([...over].some(d => !d.querySelector("[data-cd], .cal-one"))) return;
  if (t?.closest("input, textarea, select, [contenteditable='true']")) return;
  /* a focused button keeps its own Enter and Space */
  if ((k === "Enter" || k === " ") && t?.closest("button, a, [tabindex]")) return;
  const act = keyed(two, k);
  if (!act) return;
  e.preventDefault();
  e.stopImmediatePropagation();
  act();
}
function keyed(two: Two, k: string): (() => void) | undefined {
  const { V } = two,
    step = two.step();
  if (k === "z" && two.list.length && V.step !== "why") return two.undo;
  if (step === "end") return k === "Escape" && !V.end ? () => two.learned(false) : undefined;
  if (k === "n") return two.names;
  if (step === "changed") return k === "Enter" ? two.next : undefined;
  if (step === "choose") {
    if (k === "a" || k === "ArrowLeft") return () => two.choose("a");
    if (k === "b" || k === "ArrowRight") return () => two.choose("b");
    return k === "e" ? () => two.choose("equal") : k === "s" ? two.cannot : undefined;
  }
  if (step !== "why") return undefined;
  const c = two.reasons().at(Number(k) - 1);
  if (/^[1-9]$/.test(k)) return c && (() => two.reason(c.id));
  return { 0: two.none, Enter: () => answer(two), Escape: two.back }[k];
}

/** what a must-have or two readings close together say of the pair */
function note(two: Two, musts: { id: string }[]) {
  const miss = ([0, 1] as const).filter(i => musts.some(m => two.person(i)?.musts?.[m.id] === false));
  if (miss.length === 2) return "Neither meets every must-have";
  if (miss.length) return `${two.nameOf(miss[0])} misses a must-have`;
  return two.V.set?.plain ? "These two differ little on your criteria" : "";
}

/** the answer is given with the reasons picked, or with none, and the next pair comes */
function answer(two: Two) {
  if (two.step() !== "why") return;
  if (!two.V.reasons.length && !two.V.other.trim() && !two.V.none) two.none();
  two.confirm();
  if (two.step() === "changed") two.next();
}

type Side = "a" | "b";
/** what a person shows on one criterion, as a mark and the line it rests on */
function said(p: Profile, id: string, must: boolean) {
  const met = p.musts?.[id],
    v = must ? (met === undefined ? undefined : met ? 10 : 0) : p.scores[id];
  /* not stated and not read are states of their own: a grey dash, never a tick */
  const silent = p.silent?.[id] ?? (v === undefined ? "unread" : null);
  const mark = silent || v === undefined ? "unsure" : v >= 8 ? "yes" : v >= 5 ? "part" : "no";
  const icon = { yes: "check", part: "equal", no: "x", unsure: "minus" }[mark];
  return {
    mark,
    icon,
    line: p.proof?.[id]?.[0] ?? (silent === "unread" ? "Not read yet" : "Not stated on the profile")
  };
}

/** one of the two: the whole card is the choice; the profile opens under it */
function Card({ K, of, two, side }: { K: App; of: Calibration; two: Two; side: Side }) {
  const [open, setOpen] = useState(false),
    i = side === "a" ? 0 : 1,
    p = two.person(i),
    { V } = two,
    other = two.person(i ? 0 : 1);
  if (!p) return null;
  const who = (!V.blind && p.name) || `Candidate ${side.toUpperCase()}`,
    /* a face would give the name away */
    face = V.blind ? undefined : K.P.find(x => `s${K.idx(x)}` === p.id || String(x.id) === p.id),
    rows = [...of.cfg.musts.map(c => ({ ...c, must: true })), ...of.cfg.criteria.map(c => ({ ...c, must: false }))];
  return (
    <div
      className="cal-c"
      data-cd-col={side}
      data-cal-card={side}
      data-on={V.picked === side && two.step() === "why" ? "" : undefined}
    >
      <Press className="cal-pick" label={`Choose ${who}`} data-cd-choose={side} onClick={() => two.choose(side)}>
        {/* one box for the content: the kit takes the first span of a button out of the layout */}
        <span>
          <span className="cal-c-h">
            {face ? (
              <Html html={K.av(face, 36)} />
            ) : V.blind ? (
              /* a neutral picture: letters would say something of the person */
              <span className="cal-anon">
                <Icon name="user" />
              </span>
            ) : (
              <Avatar name={who} size={36} />
            )}
            <span className="cal-name">
              <b data-pk-name="">{who}</b>
              <small>{[p.title, p.place].filter(Boolean).join(", ")}</small>
            </span>
            <span className="cal-arrow" data-tip={`Key ${side.toUpperCase()}`}>
              <Icon name={side === "a" ? "arrow-left" : "arrow-right"} />
            </span>
          </span>
          {rows.map(c => {
            const mine = said(p, c.id, c.must),
              better = !c.must && (p.scores[c.id] ?? 0) > (other?.scores[c.id] ?? 0);
            return (
              <span key={c.id} className="cal-r" data-better={better ? "" : undefined}>
                <i data-mark={mine.mark}>
                  <Icon name={mine.icon} size={11} />
                </i>
                <b>{c.name}</b>
                <small>{capital(mine.line)}</small>
              </span>
            );
          })}
        </span>
      </Press>
      <Button
        size="sm"
        variant="ghost"
        className="cal-open"
        icon={<Icon name={open ? "minimize-2" : "maximize-2"} />}
        label={open ? "Hide the profile" : "Profile"}
        aria-expanded={open}
        data-cd-profile={side}
        onClick={() => setOpen(!open)}
      />
      {open ? <Candidate K={K} p={p} cfg={of.cfg} weights={two.weights()} blind={V.blind} label={who} /> : null}
    </div>
  );
}

/** the other ways and settings, out of the way of the choice */
function More({ of, two }: { of: Calibration; two: Two }) {
  const [by, setBy] = useState<HTMLElement | null>(null),
    { V } = two,
    items: Action[] = [
      { label: "One at a time", icon: "user", run: of.single, off: V.used, hooks: { "data-one": "" } },
      {
        label: two.learnedSaid(),
        icon: "scale",
        run: () => two.learned(!V.learned),
        off: V.end,
        hooks: { "data-cd-learned": "" }
      }
    ];
  if (of.cfg.onLater)
    items.push({ label: "Calibrate later", icon: "clock", run: of.later, hooks: { "data-cal-later": "" } });
  const can = items.filter(x => !x.off);
  if (!can.length) return null;
  return (
    <>
      <Button
        size="sm"
        variant="ghost"
        label="Other ways"
        icon={<Icon name="ellipsis" />}
        isIconOnly
        aria-expanded={!!by}
        data-cd-menu=""
        onClick={e => setBy(by ? null : e.currentTarget)}
      />
      {by ? <Menu by={by} label="Calibration" items={can} onClose={() => setBy(null)} /> : null}
    </>
  );
}

/** every weight as it stands beside the two people, and what the last answer moved */
function Weights({ of, two }: { of: Calibration; two: Two }) {
  const now = two.weights(),
    q = two.quality();
  return (
    <aside className="cal-side" aria-label="Weights" data-cd-weights="">
      <h3>Weights</h3>
      <ul>
        {of.cfg.criteria.map(c => {
          const moved = two.list.length ? Math.round((now[c.id] ?? 0) - (two.V.before[c.id] ?? 0)) : 0;
          return (
            <li key={c.id} data-cd-crit={c.id} style={{ "--as-hue": markOf(c.name, "nice").hue }}>
              <Mark c={{ name: c.name, kind: "nice" }} />
              <span>{c.name}</span>
              {moved ? (
                <small className={moved > 0 ? "cal-up num" : "w num"} data-cd-move={moved}>
                  {moved > 0 ? "+" : ""}
                  {moved}
                </small>
              ) : (
                <small data-cd-move="0" />
              )}
              <b className="num" data-cd-weight={Math.round(now[c.id] ?? 0)}>
                {Math.round(now[c.id] ?? 0)}%
              </b>
              <i style={{ "--cal-v": Math.round(now[c.id] ?? 0) / 100 }} />
            </li>
          );
        })}
      </ul>
      {/* what the last answer cannot tell, said under the weights */}
      {two.V.result?.flags.slice(0, 2).map(f => (
        <small key={f} className="w" data-cd-flag="">
          {f}
        </small>
      ))}
      {two.list.length ? (
        <small className="num" data-cd-quality={q.value} data-tip="Each choice makes the weights surer">
          Certainty {q.value}%{q.value >= 55 ? ". Good enough to search" : ""}
        </small>
      ) : null}
    </aside>
  );
}

function Foot({ two }: { two: Two }) {
  const { V } = two;
  if (two.step() === "why")
    return (
      <div className="cal-foot" data-cd-dock="" data-state="why">
        <Dashes two={two} />
        <span>Decided by</span>
        {two.reasons().map(c => (
          <ToggleButton
            key={c.id}
            size="sm"
            label={c.name}
            isPressed={V.reasons.includes(c.id)}
            onPressedChange={() => two.reason(c.id)}
            data-cd-reason={c.id}
          />
        ))}
        <span className="cal-other">
          <TextInput
            label="Another reason"
            isLabelHidden
            size="sm"
            placeholder="Another reason"
            value={V.other}
            onChange={text => two.other(text.slice(0, 80))}
            onEnter={() => answer(two)}
            data-cd-other=""
          />
        </span>
        <span className="ms-end">
          <Button size="sm" variant="ghost" label="Back" data-cd-back="" onClick={two.back} />
          <Button size="sm" variant="primary" label="Next pair" data-cd-confirm="" onClick={() => answer(two)} />
        </span>
      </div>
    );
  return (
    <div className="cal-foot" data-cd-dock="" data-state="choose">
      <Dashes two={two} />
      <Button
        size="sm"
        variant="ghost"
        label={V.blind ? "Show names" : "Hide names"}
        endContent={<Kbd keys="n" />}
        data-cd-blind=""
        onClick={two.names}
      />
      <span className="ms-end">
        {two.list.length ? (
          <Button
            size="sm"
            variant="ghost"
            label="Undo"
            icon={<Icon name="undo-2" />}
            data-cd-undo=""
            onClick={two.undo}
          />
        ) : null}
        <Button
          size="sm"
          variant="secondary"
          label="About equal"
          data-cd-choose="equal"
          onClick={() => two.choose("equal")}
        />
        <Button size="sm" variant="secondary" label="Cannot tell" data-cd-cannot="" onClick={two.cannot} />
      </span>
    </div>
  );
}

/** one short dash for each pair: those answered, the one asked now, those still to come */
function Dashes({ two }: { two: Two }) {
  const { set } = two.V;
  if (!set) return null;
  const done = two.list.length,
    all = Math.min(12, done + Math.max(1, Math.floor(set.left / 2))),
    said = `Round ${set.no}, ${plus(set.left, "person", "people")} left`;
  return (
    <span className="cal-dashes" data-cd-round="" data-tip={said}>
      {Array.from({ length: all }, (_, i) => (
        // a dash has no id and keeps its place
        <i key={i} data-at={i < done ? "done" : i === done ? "now" : undefined} />
      ))}
      <span className="cal-sr">{said}</span>
    </span>
  );
}

const Move = ({ by }: { by: number }) =>
  by ? (
    <small className={by > 0 ? "cal-up num" : "w num"}>
      {by > 0 ? "+" : ""}
      {by}
    </small>
  ) : (
    <small className="z">same</small>
  );

const ASK: { [kind in Proposal["kind"]]?: [yes: string, no: string, does: string] } = {
  weight: ["Accept", "Refuse", "Accept: the search uses the learned weight. Refuse: it keeps the start weight."],
  unused: ["Set to 0", "Keep its weight", "Set to 0: it stays in the list and no longer counts."]
};

/** what the answers taught: each weight before and after, what to accept, and what does not fit */
function Learned({ of, two }: { of: Calibration; two: Two }) {
  const { V } = two,
    sm = two.summary(),
    n = two.list.filter(e => e.k !== "cannot").length,
    left = two.left();
  return (
    <section className="cal-end" aria-label={two.learnedSaid()} data-cd-end="">
      <Title said={`${plus(n, "answer")} taught the weights`}>
        {left > 1
          ? two.learnedSaid()
          : left
            ? "No new pair: one person is left, and a pair needs two"
            : `You have seen all ${two.people.length} people of this need`}
      </Title>
      <ul className="cal-w">
        {of.cfg.criteria.map(({ id, name }) => (
          <li key={id} data-ce-crit={id}>
            <span data-ce-name="">{name}</span>
            <small data-ce-sure="">{sm.sure[id]}</small>
            <Move by={sm.after[id] - sm.before[id]} />
            <span className="num">
              <span data-ce-before={sm.before[id]}>{sm.before[id]}%</span> →{" "}
              <b data-ce-after={sm.after[id]}>{sm.after[id]}%</b>
            </span>
          </li>
        ))}
      </ul>
      {sm.proposals.length ? (
        <div data-ce-props="">
          <Heading level={3}>Proposals</Heading>
          {sm.chance ? <p data-ce-kept="">Start weights kept: your answers do not yet tell the weights.</p> : null}
          <ul>
            {sm.proposals.map(p => {
              const ask = ASK[p.kind];
              return (
                <li key={p.id} data-ce-prop={p.id} data-ce-kind={p.kind}>
                  <span>
                    <b>{p.text}</b>
                    <small>{ask?.[2] ?? NOTE[p.kind]}</small>
                  </span>
                  {ask ? (
                    <SegmentedControl
                      size="sm"
                      label={p.text}
                      value={two.taken(p, sm) ? "yes" : "no"}
                      onChange={v => two.accept(p.id, v === "yes")}
                    >
                      <SegmentedControlItem value="yes" label={ask[0]} data-ce-acc={p.id} />
                      <SegmentedControlItem value="no" label={ask[1]} data-ce-ref={p.id} />
                    </SegmentedControl>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}
      {sm.checks.map(c => (
        <small key={c} className="w" data-ce-check="">
          {c}
        </small>
      ))}
      <div className="cal-line">
        <small data-ce-agree="">
          {V.used ? (
            <span className="cal-up" role="status">
              <Icon name="check" /> Saved with the need
            </span>
          ) : sm.hit.of >= 2 ? (
            `The weights agree with ${sm.hit.agree} of your ${sm.hit.of} choices`
          ) : null}
        </small>
        <span className="ms-end">
          {V.end ? null : (
            <Button variant="secondary" label="Go on calibrating" data-ce-goon="" onClick={() => two.learned(false)} />
          )}
          <Button
            variant="primary"
            label={two.accepted(sm).length ? "Use these weights" : "Keep the start weights"}
            data-ce-use=""
            onClick={two.use}
          />
        </span>
      </div>
    </section>
  );
}

export function Pairs({ K, of, two, onClose }: { K: App; of: Calibration; two: Two; onClose?: () => void }) {
  const { V } = two,
    step = two.step(),
    note_ = V.set && !V.end ? note(two, of.cfg.musts) : "";
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      /* a letter typed in words is not a key (table/letters.ts); this window holds the focus and its keys, onKey leaves the fields alone */
      if (mayAct(e, null)) onKey(e, two);
    };
    document.addEventListener("keydown", key, true);
    return () => document.removeEventListener("keydown", key, true);
  }, [two]);
  if (step === "empty")
    return (
      <p className="cal-none" data-cd-empty="">
        Two people are needed to compare: this need has {plus(two.people.length, "person", "people")}.
        <Button size="sm" variant="ghost" label="Review one at a time" data-one="" onClick={of.single} />
      </p>
    );
  return (
    <div className="cal" data-cd="">
      <div className="cal-top">
        <h2>Who fits this need better?</h2>
        {note_ ? <small data-cd-note="">{note_}</small> : null}
        <span className="ms-end">
          <More of={of} two={two} />
          {onClose ? <Button size="sm" variant="secondary" label="Cancel" data-cd-cancel="" onClick={onClose} /> : null}
          <Button
            size="sm"
            variant="primary"
            label="Use these weights"
            isDisabled={!two.list.length}
            data-cd-use=""
            onClick={() => {
              two.use();
              onClose?.();
            }}
          />
          {onClose ? (
            <Button
              size="sm"
              variant="ghost"
              label="Close"
              icon={<Icon name="x" />}
              isIconOnly
              data-cd-close=""
              onClick={onClose}
            />
          ) : null}
        </span>
      </div>
      {step === "end" ? (
        <Learned of={of} two={two} />
      ) : (
        <div className="cal-cols">
          <div className="cal-two">
            {(["a", "b"] as const).map(side => (
              <Card key={`${side}-${two.person(side === "a" ? 0 : 1)?.id}`} K={K} of={of} two={two} side={side} />
            ))}
          </div>
          <Weights of={of} two={two} />
          <Foot two={two} />
        </div>
      )}
    </div>
  );
}
