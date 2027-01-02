/* New need (view o01-newneed): one page. The title, the facts, the two sets of criteria and the job in words; "Launch" beside its schedule
   makes the need and goes to its page. Every value is kept as it is typed, and a reload gives it back. */
import { useEffect, useRef, useState } from "react";
import type { App, Needs, ScreenView } from "../../../../src/screen-types.ts";
import { Button } from "../../_kit/react/button.tsx";
import { Icon } from "../../_kit/react/kit.tsx";
import { arrive, enter } from "./arrive.ts";
import { Cards } from "./cards.tsx";
import { loadCopy, takeFile } from "./copy.ts";
import { type Door, Doors } from "./doors.tsx";
import { JobText } from "./jobtext.tsx";
import { ClientLogo } from "./parts.tsx";
import { Props } from "./props.tsx";
import { readAlone } from "./read.ts";
import { resumeFirstRun } from "./run.ts";
import { SaveLine } from "./save-line.tsx";
import { again, clearDraft, LOADED, persist, restore, S, set } from "./state.ts";
import { Top } from "./top.tsx";
import "./newneed.css";

const Offer = () => (
  <p className="nn-line" data-rf-draft="">
    <Icon name="file-clock" />
    <span>
      You started a need: <b>{S.offer?.title}</b>
    </span>
    <Button
      small
      label="Continue"
      data-rf-continue=""
      onClick={() => {
        restore();
        again();
      }}
    />
    <Button
      small
      kind="quiet"
      label="Discard"
      data-rf-discard=""
      onClick={() => {
        S.offer = null;
        clearDraft();
        again();
      }}
    />
  </p>
);

function Page({ K, X }: { K: App; X: Needs }) {
  const [door, setDoor] = useState<Door | null>(null),
    title = useRef<HTMLInputElement>(null),
    open = (d: Door) => {
      /* who goes on without the draft of before starts a new one in its place */
      S.offer = null;
      if (d === "search" || d === "assess") set({ seen: { ...S.seen, [d]: true } });
      setDoor(d);
    };
  /* the text is read once the person stops writing */
  useEffect(() => {
    const t = setTimeout(readAlone, S.typed ? 1500 : 0);
    return () => clearTimeout(t);
    // oxlint-disable-next-line react/exhaustive-deps -- the text is what starts the reading
  }, [S.jd]);
  return (
    // a file dropped on the page; "A file" does the same from the keyboard
    <div
      className="ms-screen nn"
      onDragOver={e => {
        if (e.dataTransfer.types.includes("Files")) e.preventDefault();
      }}
      onDrop={e => {
        const f = e.dataTransfer.files[0];
        if (!f) return;
        e.preventDefault();
        S.offer = null;
        takeFile(X, f);
      }}
    >
      <Top K={K} open={open} focusTitle={() => title.current?.focus()} />
      <div className="nn-page">
        {S.saveFail ? <SaveLine fail={S.saveFail} /> : null}
        {S.offer ? <Offer /> : null}
        <span className="nn-mark">
          {S.client && !S.pool ? (
            <ClientLogo K={K} X={X} name={S.client} size="lg" />
          ) : (
            <Icon name="briefcase" size={30} />
          )}
        </span>
        <div className="nn-head">
          <input
            ref={title}
            className="nn-tt"
            aria-label="Job title"
            placeholder="Job title"
            maxLength={120}
            autoComplete="off"
            value={S.title}
            onChange={e => set({ offer: null, title: e.target.value, titled: !!e.target.value.trim() })}
            data-s-title=""
            /* a long title shows its start again once it is left */
            onBlur={e => {
              e.currentTarget.scrollLeft = 0;
            }}
          />
          {S.title.trim() ? null : <span className="nn-req">Required</span>}
        </div>
        <Props K={K} X={X} onClient={() => open("client")} />
        <Cards open={open} />
        <JobText X={X} onRequest={() => open("request")} />
      </div>
      <Doors door={door} K={K} X={X} onClose={() => setDoor(null)} />
    </div>
  );
}

const NewNeed: ScreenView = ({ K }) => {
  useState(() => arrive(LOADED.here));
  const X = enter(K);
  useEffect(() => {
    persist();
    /* after this drawing: each asks for another one */
    const t = setTimeout(() => {
      loadCopy();
      /* a reload of a need already made reads on in its first search and goes to its page */
      if (S.created && !S.saving && !S.saveFail) {
        const n = X.needs[X.searches[S.madeAt ?? -1]?.need ?? -1];
        if (n) resumeFirstRun(K, n);
        K.go("o01-need");
      }
    });
    return () => clearTimeout(t);
  });
  return <Page K={K} X={X} />;
};
export default NewNeed;
