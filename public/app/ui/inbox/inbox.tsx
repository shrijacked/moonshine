/* The Inbox as React draws it, as tall as the window: the list at the left, the conversation at the right, and the panel of the
   person over both. screen-inbox.ts holds the state; every control calls it. */

import { Banner } from "@astryxdesign/core/Banner";
import { useEffect, useState } from "react";
import type { App, ScreenView } from "../../../../src/screen-types.ts";
import { Button } from "../../_kit/react/button.tsx";
import { Icon } from "../../_kit/react/kit.tsx";
import { Blank } from "../../_kit/react/page.tsx";
import { PersonPanel } from "../person/panel.tsx";
import { shapeOf, useLines } from "../shape.ts";
import { Bar, Spot, useLight } from "../waiting.tsx";
import { INBOX } from "../screen-inbox.ts";
import { APPSERVICE } from "../words.ts";
import { Threads } from "./list.tsx";
import { Conversation, OtherThread } from "./thread.tsx";
import { AddToNeed, NewThread } from "./windows.tsx";
import "./desk.css";
import "./conversation.css";

/** no conversation at all: what comes here, and the accounts that bring it */
function First({ K }: { K: App }) {
  const on = INBOX.accounts(),
    { mails } = APPSERVICE,
    all = on.network && (on.email || !mails),
    state = INBOX.reading();
  return (
    <Blank
      data-e29-empty="inbox"
      title="No conversation yet"
      said={`The replies to your messages arrive here, from ${APPSERVICE.network}${mails ? " and from your mailbox" : ""}.${all ? (mails ? " Both are connected." : " It is connected.") : ""}`}
      does={
        state === "fail" || all ? null : (
          <>
            {on.network ? null : (
              <Button
                label={`Connect ${APPSERVICE.network}`}
                icon="plug"
                data-go="o01-connections"
                data-e29-conn="network"
              />
            )}
            {on.email || !mails ? null : (
              <Button label="Connect your mailbox" icon="mail" data-go="o01-connections" data-e29-conn="email" />
            )}
          </>
        )
      }
    >
      {state === "fail" ? (
        <Banner
          status="error"
          title="Your replies could not be read"
          endContent={<Button small label="Try again" onClick={() => INBOX.readAgain(K)} />}
        />
      ) : null}
    </Blank>
  );
}
/** the app's own conversations are being read: the page with as many grey ones as the last time, never "nothing here" too early */
function Reading({ K, lines }: { K: App; lines: number }) {
  const light = useLight();
  return (
    <div className="ms-screen ib-page">
      <Threads K={K} soon={lines} />
      <section className="ib-conv" aria-hidden="true" style={light}>
        <header className="ib-h">
          <span className="ib-p">
            <span>
              <Spot round size={56} />
            </span>
            <span className="ib-who">
              <b>
                <Bar width={130} />
              </b>
              <small>
                <Bar width={190} />
              </small>
              <small>
                <Bar width={280} />
              </small>
            </span>
          </span>
        </header>
        <div className="ib-ms">
          {["62%", "48%", "56%"].map((width, i) => (
            <div key={width} className={`ib-mg ib-grey ${i === 1 ? "mine" : ""}`} style={{ width }}>
              <p className="ib-bub">
                <Bar width="92%" />
                <Bar width="64%" />
              </p>
            </div>
          ))}
        </div>
        <div className="ib-cp ib-grey">
          <Bar width={110} />
          <Bar width={240} />
        </div>
      </section>
    </div>
  );
}

/** the list is empty: why, and the way back when a filter did it */
function Nothing({ K }: { K: App }) {
  const { Q } = INBOX,
    narrowed = !!Q.q || Q.tags.length > 0 || Q.ch !== "all";
  return (
    <section className="ib-conv ib-nothing">
      <Icon name={narrowed ? "search-x" : "check-check"} size={22} />
      <b>{narrowed ? "Nothing with these filters" : Q.turn === "me" ? "Nobody waits on you" : "Nothing here"}</b>
      {narrowed ? <Button small label="Clear the filters" data-ib-every="" onClick={() => INBOX.clear(K)} /> : null}
    </section>
  );
}

const Inbox: ScreenView = ({ K, state }) => {
  const t = INBOX.open(K, state),
    { Q } = INBOX,
    other = INBOX.thread(Q.beside),
    /* the panel stands in the top layer, which only a page in a browser has */
    [shown, setShown] = useState(false);
  useEffect(INBOX.readAccounts, []);
  useEffect(() => setShown(true), []);
  const none = INBOX.isEmpty(K),
    waits = none && INBOX.reading() === "wait",
    ids = INBOX.listed(K).map(x => x.id),
    /* a filter that leaves nothing is not an empty inbox */
    lines = useLines("inbox", waits ? null : none ? 0 : Math.max(1, ids.length), 6);
  /* an inbox that was empty waits as the empty page: only its title */
  if (waits && shapeOf("inbox")?.lines === 0)
    return <div className="ms-screen" role="status" aria-label="Reading your conversations" />;
  if (waits) return <Reading K={K} lines={lines} />;
  if (none) return <First K={K} />;
  const at = t ? ids.indexOf(t.id) : -1;
  return (
    <div className={`ms-screen ib-page ${t && !Q.auto ? "one" : ""}`}>
      <Threads K={K} />
      {t ? <Conversation K={K} t={t} /> : <Nothing K={K} />}
      {t && Q.prof && shown ? (
        <PersonPanel
          key={K.P[t.p].id}
          K={K}
          person={K.P[t.p]}
          need={INBOX.needOf(t)?.i ?? null}
          nav={
            at < 0
              ? undefined
              : {
                  at,
                  of: ids.length,
                  by: step => {
                    const next = ids[at + step];
                    if (next) INBOX.go(K, next);
                  }
                }
          }
          onClose={() => INBOX.set(K, { prof: false })}
        />
      ) : null}
      {other ? <OtherThread K={K} t={other} /> : null}
      {t && Q.add ? <AddToNeed K={K} t={t} /> : null}
      {Q.nt ? <NewThread K={K} nt={Q.nt} /> : null}
    </div>
  );
};

export default Inbox;
