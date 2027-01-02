/* The page of one need as React draws it: its head and parts, which never move, and the part under them. The state and every rule are
   in screen-need.ts (O01NEEDPAGE); this page draws them and calls them. */

import { useEffect, useReducer, useState } from "react";
import type { ScreenView } from "../../../../src/screen-types.ts";
import { NoNeed } from "../needs/first.tsx";
import { resumeFirstRun } from "../newneed/run.ts";
import { PersonPanel } from "../person/panel.tsx";
import { O01NEEDPAGE as P } from "../screen-need.ts";
import { NeedSearches } from "../searches/tab.tsx";
import { Assessment } from "./assessment.tsx";
import { Brief } from "./brief.tsx";
import { DropFiles } from "./drop.tsx";
import { Funnel } from "./funnel.tsx";
import { NeedHead, NeedTabs } from "./head.tsx";
import { Notes } from "./notes.tsx";
import { noteCount } from "./notes-of.ts";
import type { PartOf } from "./parts.tsx";
import { People } from "./people.tsx";
import { RunLine } from "./running.tsx";
import { stepPerson, walkOrder } from "./walk.ts";
import "./need.css";
import "./head.css";

const NeedPage: ScreenView = ({ K, state }) => {
  const [, bump] = useReducer((x: number) => x + 1, 0);
  useState(() => P.arrive());
  /* the part the page opened on only moves into place; a part chosen afterwards fades in */
  const [opened, setOpened] = useState(true);
  const n = P.enter(K, state),
    { Q } = P,
    { tab, person } = Q;
  useEffect(() => {
    /* what "Search with its filters" and a picked step show is the table: it comes to the top */
    if (state !== "loaded") document.querySelector("#view [data-tp]")?.scrollIntoView({ block: "start" });
  }, [state]);
  useEffect(() => {
    /* a page left while the first search of this need ran reads it on; nothing happens when there is none */
    if (n) resumeFirstRun(K, n);
  }, [K, n]);
  if (!n) return <NoNeed K={K} />;
  const count: { [tab: string]: number } = {
      /* the lines of the list, a skipped person with them: the number the table says */
      people: P.ranked().length + P.skippedCount() || P.peopleCount(n),
      searches: P.searchesOf(n).length,
      assessment: P.critOwn(n) ? P.data(K).model.crit.length : 0,
      notes: noteCount(n)
    },
    beside = tab === "people" && person != null ? K.P[person] : null,
    ids = beside ? walkOrder() : [],
    at = person == null ? -1 : ids.indexOf(person),
    part: PartOf = { K, n, bump };
  return (
    <div className="nd">
      <DropFiles {...part} />
      <div className="nd-top">
        <NeedHead K={K} n={n} />
        <NeedTabs K={K} n={n} counts={count} />
      </div>
      <div
        className={`nd-part ${opened ? "nd-enter" : ""}`}
        id="nd-part"
        role="tabpanel"
        data-tp={tab}
        key={tab}
        onAnimationEnd={() => setOpened(false)}
      >
        {tab === "brief" || tab === "people" || tab === "searches" ? <RunLine K={K} n={n} /> : null}
        {tab === "brief" ? (
          <Brief {...part} />
        ) : tab === "people" ? (
          <>
            <Funnel K={K} n={n} />
            <People {...part} />
          </>
        ) : tab === "searches" ? (
          <NeedSearches K={K} need={n} bump={bump} />
        ) : tab === "assessment" ? (
          <Assessment K={K} />
        ) : (
          <Notes {...part} />
        )}
      </div>
      {beside ? (
        <PersonPanel
          key={person}
          K={K}
          person={beside}
          need={P.data(K).needs.indexOf(n)}
          nav={{ at, of: ids.length, by: stepPerson }}
          onClose={() => {
            Q.walk = null;
            Q.person = null;
            P.again(K);
          }}
        />
      ) : null}
    </div>
  );
};

export default NeedPage;
