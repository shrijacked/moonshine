/* The head of a need, the same on every part of the page: the client's mark, the way back, the need's name (a press lists the other
   needs), its state and what can be done to it. Under it the parts, with the closing day, the next run and the owners at the right. */
import { useState } from "react";
import type { App, Need } from "../../../../src/screen-types.ts";
import { Button, Hit } from "../../_kit/react/button.tsx";
import { Faces, Html, Icon } from "../../_kit/react/kit.tsx";
import { Menu } from "../../_kit/react/popup.tsx";
import { Tabs } from "../../_kit/react/tabs.tsx";
import { daysLeft, dayWords } from "../need-dates.ts";
import { Logo } from "../need-parts.tsx";
import { namedOwners } from "../need-people.ts";
import { sampleTag } from "../sample-tag.ts";
import "../say/index.ts";
import { O01NEED, O01NEEDCLOSE, O01NEEDPAGE as P } from "../screen-need.ts";
import { needNext } from "../searches/schedule.ts";
import { AssessMore } from "./assessment.tsx";
import { factOf } from "./facts.ts";
import { noClient } from "./parts.tsx";

const FILLED = "Searches and messages stopped. Filled when someone was marked Submitted.";

/** the word of the need's state and its colour */
function state(n: Need): { said: string; tone: "is-live" | "off" | "is-run"; why?: string } {
  const closed = O01NEEDCLOSE.said(n);
  if (n.state === "filled")
    return { said: n.filledAt ? `Filled on ${dayWords(new Date(n.filledAt))}` : "Filled", tone: "off", why: FILLED };
  if (closed) return { said: closed.label, tone: "off" };
  if (n.state === "paused") return { said: "Paused", tone: "off" };
  if (O01NEED.running(n)) return { said: "Searching", tone: "is-run" };
  return P.isDraft(n) ? { said: "Draft", tone: "off" } : { said: "Live", tone: "is-live" };
}

function Name({ K, n }: { K: App; n: Need }) {
  const [by, setBy] = useState<HTMLElement | null>(null),
    others = P.data(K).needs.filter(x => x && !P.shut(x));
  return (
    <>
      <h1>
        <Hit
          label={n.need}
          className="nd-name"
          aria-haspopup="menu"
          data-nd-switch=""
          data-tip={n.need}
          onClick={e => setBy(e.currentTarget)}
        >
          <span className="nd-name-t">{n.need}</span>
          <Icon name="chevron-down" size={14} />
        </Hit>
      </h1>
      {by ? (
        <Menu
          by={by}
          label="Other needs"
          onClose={() => setBy(null)}
          items={others.map((x, i) => ({
            label: x.need || `Need ${i + 1}`,
            end: noClient(x) ? "" : x.client,
            icon: x === n ? "check" : undefined,
            run: () => K.go("o01-need", `need=${encodeURIComponent(O01NEED.navigationKey(x))}`)
          }))}
        />
      ) : null}
    </>
  );
}

function Actions({ K, n }: { K: App; n: Need }) {
  const paused = n.state === "paused",
    reopen = <Button kind="quiet" icon="rotate-ccw" label="Open again" data-nx-reopen="" onClick={() => P.reopen(n)} />,
    first = P.searchesOf(n).find(s => !s.archived);
  if (P.shut(n)) return reopen;
  if (n.state === "filled") return reopen;
  return (
    <>
      <Button
        kind="quiet"
        icon={paused ? "play" : "pause"}
        label={paused ? "Resume" : "Pause"}
        data-say="need:pause"
        data-say-title={paused ? "Resume" : "Pause"}
        data-s-nst={paused ? "running" : "paused"}
        onClick={() => P.setState(n, paused ? "running" : "paused")}
      />
      <Button
        kind="quiet"
        icon="circle-check"
        label="Close"
        aria-label="Close need"
        data-nx-close=""
        data-say="need:close"
        onClick={e => P.closeNeed(n, e.currentTarget)}
      />
      <Button
        kind="white"
        icon={first ? "rotate-cw" : "search"}
        label={first ? "Run now" : "New search"}
        data-nd-run=""
        data-say={first ? "need:runnow" : "need:newsearch"}
        isDisabled={paused}
        onClick={() => (first ? P.runNow(n, first) : K.go("o01-search"))}
      />
      {P.Q.tab === "assessment" ? <AssessMore K={K} /> : null}
    </>
  );
}

export function NeedHead({ K, n }: { K: App; n: Need }) {
  const s = state(n);
  return (
    <header className="ms-head nd-head">
      {noClient(n) ? (
        <span className="nd-mark" aria-hidden="true">
          <Icon name="briefcase" size={20} />
        </span>
      ) : (
        <span className="nd-mark" aria-hidden="true">
          <Logo K={K} n={n} size="lg" />
        </span>
      )}
      <div className="nd-said">
        <small>
          <Hit label="Needs" className="nd-crumb" data-go="o01-needs">
            Needs
          </Hit>
          <Icon name="chevron-right" size={11} />
          {noClient(n) ? (
            <span>No client</span>
          ) : (
            <Hit
              label={n.client}
              className="nd-crumb"
              data-go="o01-client"
              data-arg={`client=${encodeURIComponent(n.client)}`}
              data-tip="Open the page of the client"
            >
              {[n.client, n.clientTeam].filter(Boolean).join(", ")}
            </Hit>
          )}
        </small>
        <div>
          <Name K={K} n={n} />
          <span
            className={`nd-state ${s.tone}`}
            data-nd-state=""
            data-say={`need:${s.tone === "is-live" ? "live" : s.tone === "is-run" ? "run" : s.said === "Draft" ? "draft" : "off"}`}
            data-say-title={s.said}
            data-say-line={s.why}
          >
            {s.tone === "is-live" ? <i /> : null}
            {s.said}
          </span>
          {sampleTag() ? <Html html={sampleTag()} /> : null}
        </div>
      </div>
      <div className="nd-acts">
        <Actions K={K} n={n} />
      </div>
    </header>
  );
}

const day = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short" });

/** the closing day with what is left, the next run and the owners */
function Facts({ K, n }: { K: App; n: Need }) {
  const X = P.data(K),
    closes = factOf(n, "closes").value,
    left = closes && !P.shut(n) ? daysLeft(closes) : null,
    next = P.searchesOf(n).length ? needNext(X, n) : "None",
    paused = n.state === "paused",
    owners = namedOwners(n.own).map(b => P.asMe(b));
  return (
    <div className="nd-facts-row">
      {closes ? (
        <span
          className={`nd-ft ${left != null && left < 15 ? "late" : ""}`}
          data-say="need:closes"
          data-say-line={
            left == null ? undefined : left < 0 ? "The day has passed" : `${left} ${left === 1 ? "day" : "days"} left`
          }
        >
          <Icon name="calendar" />
          Closes {day.format(new Date(`${closes}T12:00:00`))}
          {left == null ? null : (
            <>
              <em aria-hidden="true">·</em>
              <em>{left < 0 ? "past" : `${left} ${left === 1 ? "day" : "days"}`}</em>
            </>
          )}
        </span>
      ) : null}
      {P.shut(n) ? null : (
        <span
          className="nd-ft"
          data-say="need:next"
          data-say-line={paused ? "Paused" : next === "None" ? "No next run" : next}
        >
          <Icon name="clock" />
          {paused ? "Paused" : next === "None" ? "No next run" : `Next run ${next}`}
        </span>
      )}
      <span className="nd-ft">
        <Faces who={owners} size={20} />
      </span>
    </div>
  );
}

export function NeedTabs({ K, n, counts }: { K: App; n: Need; counts: { [tab: string]: number } }) {
  return (
    <div className="nd-tabs">
      <Tabs
        label="Parts of the need"
        value={P.Q.tab}
        onChange={P.pickTab}
        items={P.TABS.map(t => ({
          id: t.id,
          label: t.l,
          count: t.id === "brief" ? undefined : counts[t.id],
          hooks: { "data-s-tab": t.id, "data-say": `need:tab-${t.id}` }
        }))}
      />
      <Facts K={K} n={n} />
    </div>
  );
}
