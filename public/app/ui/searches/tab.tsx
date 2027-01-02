/* The Searches tab of one need: the saved searches on the left, the open one on the right. The moves and the rules are the Searches page's
   own; an open search keeps its place in the address (s=), so a reload opens it again. */
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { useGlide } from "../../_kit/react/glide.ts";
import type { App, Need } from "../../../../src/screen-types.ts";
import { useBack } from "../../_kit/react/back.ts";
import { Button, Hit } from "../../_kit/react/button.tsx";
import { Icon } from "../../_kit/react/kit.tsx";
import { Popup } from "../../_kit/react/popup.tsx";
import { Beside } from "../../_kit/react/side.tsx";
import { keepInAddress, namedIn } from "../page-address.ts";
import { PersonPanel as SharedPanel } from "../person/panel.tsx";
import { O01NEEDPAGE as P } from "../screen-need.ts";
import { O01NSX } from "../screen-need-search.ts";
import { ReadBox, Reading } from "../search/read-box.tsx";
import { run as runWay } from "../search/run.ts";
import { M } from "../search/state.ts";
import { WayWindow } from "../search/ways.tsx";
import { useAnswers } from "./answers.ts";
import { data, HERE, pid, R, str } from "./base.ts";
import { escOpen, searchKey } from "./keys.ts";
import { model } from "./model.ts";
import { heldOf } from "./need-add.ts";
import { closePerson, step } from "./people-moves.ts";
import { PersonPanel } from "./person.tsx";
import { FullProfile } from "./profile.tsx";
import { ScheduleWindow } from "./schedule.tsx";
import { ScorePanel } from "./score.tsx";
import { APPSERVICE } from "../words.ts";
import { SearchCard, stateWords } from "./tab-card.tsx";
import { kindIcon, type Line, linesOf, peopleFor, searchName, toReview } from "./tab-data.ts";
import { listed } from "./tab-people.tsx";
import { enter, isConfirm, openAt, settle, toList } from "./visit.ts";
import "../need/need.css";
import "../search/search.css";
import "./searches.css";
import "./tab.css";

/** the way an address of New search names, read once each time the page was opened */
const wayNamed = namedIn("way");

export type NeedSearchesProps = { K: App; need: Need; bump: () => void };

const WAYS = [
  ["jd", "message-square-text", "Describe", "Write who you look for in your own words"],
  ["manual", "sliders-horizontal", "Criteria", "Choose titles, place, years and skills"],
  ["similar", "users-round", "Similar people", "Start from people you like or a CV"],
  ["boolean", "braces", "Boolean", "Write an expression with AND, OR, NOT"]
];

function Ways({ go }: { go: (w: string) => void }) {
  return (
    <>
      {WAYS.map(([w, icon, name, said]) => (
        <Hit key={w} label={name} className="sx-way" data-s-way={w} onClick={() => go(w)}>
          <span className="sx-ic">
            <Icon name={icon} size={16} />
          </span>
          <span>
            <b>{name}</b>
            <small>{said}</small>
          </span>
          <Icon name="chevron-right" size={14} />
        </Hit>
      ))}
    </>
  );
}

/** what the people found will be scored on: the need's assessment criteria, confirmed or not yet */
function Scored({ K }: { K: App }) {
  const X = data(K),
    ok = X.critOK();
  if (APPSERVICE.searchScores) return null;
  return ok ? (
    <p className="sx-scored">
      <Icon name="circle-check" size={14} />
      Scored on the assessment criteria, confirmed on {X.okDate(ok)}
    </p>
  ) : (
    <p className="sx-scored">
      Assessment criteria not confirmed
      <Button
        kind="quiet"
        small
        icon="plus"
        label="Add as a criterion"
        data-s-cwopen=""
        onClick={() => K.go("o01-criteria", `cwq=${encodeURIComponent(M.q.slice(0, 2000))}`)}
      />
    </p>
  );
}

function Item({ K, line, on, go }: { K: App; line: Line; on: boolean; go: () => void }) {
  const { S, i } = line,
    review = toReview(K, S).length,
    n = peopleFor(K, S).length || S.found;
  return (
    <Hit
      label={searchName(S)}
      data-tip={searchName(S)}
      className={`sx-it ${on ? "on" : ""}`}
      aria-current={on ? "true" : undefined}
      data-sx-item={S.at}
      /* a mouse press chooses at once; a finger chooses on its click, so a swipe down the list opens nothing and the search that
         opens in its place does not take the same tap; the keyboard's press comes as a click with no pointer */
      onPointerDown={e => e.pointerType === "mouse" && e.button === 0 && !on && go()}
      onClick={e => (e.detail === 0 || !on) && go()}
    >
      <span className="sx-ic">
        <Icon name={kindIcon(K, S)} size={14} />
      </span>
      <span className="sx-n2">
        <b>{searchName(S)}</b>
        <small>{stateWords(K, S, i)}</small>
        {review ? <em>{review} to review</em> : <small>{n} found</small>}
      </span>
    </Hit>
  );
}

export function NeedSearches({ K, need, bump }: NeedSearchesProps) {
  const X = data(K),
    own = O01NSX.pageKit(K),
    start = O01NSX.startKit(K),
    lines = linesOf(K, P.searchesOf, need),
    named = O01NSX.openOf(
      X,
      lines.map(l => X.searches[l.S.at ?? -1])
    ),
    [newBy, setNewBy] = useState<HTMLElement | null>(null),
    /* the search whose people are shown in the whole table, by its place in the list of searches */
    [wide, setWide] = useState<number | null>(null),
    [, turn] = useState(0),
    key = P.SKEY(need),
    reads = !named && O01NSX.readsFor(key),
    /* New search stands over the open search too, which is there again after Cancel */
    way = O01NSX.way();
  useState(() => {
    R.last = "";
  });
  enter(own, "one");
  /* the open search: the one the address names, else the one the moves opened, else the newest */
  const cur = lines.find(l => l.S.at === named?.at) ?? lines.find(l => l.i === R.sel) ?? lines[0];
  if (!cur) toList();
  else if (R.sel !== cur.i) openAt(cur.i);
  const S = cur?.S,
    i = cur?.i ?? 0,
    table = !!S && wide === S.at,
    confirm = !!S && isConfirm(own, S),
    person = S && !confirm && R.person != null ? (peopleFor(K, S).find(p => pid(K, p) === R.person) ?? null) : null,
    held = person ? heldOf(K, person) : null,
    /* the whole table keeps the search's own panel, which stands beside it */
    shared = held && !table && R.askAdd == null && K.idx(held) >= 0 ? held : null,
    walkIds = S && shared ? listed(own, S, null).map(x => pid(K, x.p)) : [];
  /* one ground moves from the search that was chosen to the one that is */
  const nav = useRef<HTMLElement>(null),
    ground = useGlide(nav, "[data-sx-item].on", "[data-sx-item]", "data-sx-item");
  useAnswers(own);
  /* the keys of the open person and of the table, before the need page's own */
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      const at = e.target instanceof HTMLElement ? e.target : null;
      if (e.metaKey || e.ctrlKey || e.altKey || at?.closest("input,textarea,select,dialog,[role=menu]")) return;
      if (R.person == null && !table) return;
      let took =
        e.key === "Escape" ? escOpen(own) : searchKey(e.key.length === 1 ? e.key.toLowerCase() : e.key, e, own);
      /* with nothing else open, Escape goes back to the short list */
      if (!took && e.key === "Escape" && table) {
        setWide(null);
        took = true;
      }
      if (took) e.stopImmediatePropagation();
    };
    document.addEventListener("keydown", down, true);
    return () => document.removeEventListener("keydown", down, true);
  });
  /* on a phone the open search has the screen: Back shows the list again */
  useBack(() => O01NSX.close(), !!named && matchMedia("(max-width: 760px)").matches);
  useEffect(() => {
    const w = wayNamed(K);
    if (!w) return;
    keepInAddress("way", null);
    O01NSX.openWay(w);
  });
  useLayoutEffect(() => {
    HERE.on = true;
    return () => {
      HERE.on = false;
    };
  }, []);
  useLayoutEffect(() => {
    O01NSX.drawn({
      K,
      X,
      n: need,
      key,
      list: () => lines.map(l => X.searches[l.S.at ?? -1]),
      repaint: () => {
        flushSync(() => turn(v => v + 1));
        bump();
      }
    });
    /* the search shown before any press is only drawn: nothing that costs is asked for it */
    if (S) settle(own, true, !!named);
  });
  /* a press on a card opens the search and, on a phone, gives it the screen */
  const open = (l: Line) => {
      if (l.S.at == null) return;
      openAt(l.i);
      O01NSX.open(l.S.at);
    },
    back = () => (table ? setWide(null) : O01NSX.close()),
    newWay = (w: string) => {
      setNewBy(null);
      O01NSX.openWay(w);
    };
  const gone = model(K).L.filter(s => s.archived && s.at != null && P.searchesOf(need).includes(X.searches[s.at]));
  const restore = () => {
    for (const s of gone) {
      s.archived = false;
      const it = X.searches[s.at ?? -1];
      if (it) it.archived = false;
    }
    X.save("searches");
    K.toast(`${gone.length} search${gone.length > 1 ? "es" : ""} restored`);
    bump();
  };

  const win = way ? (
    // oxlint-disable-next-line jsx-a11y/no-static-element-interactions -- one key for the whole window
    <div
      onKeyDown={e => {
        if (e.key !== "Enter" || !(e.metaKey || e.ctrlKey)) return;
        e.preventDefault();
        e.stopPropagation();
        runWay(start);
      }}
    >
      <WayWindow K={start} state={way} />
    </div>
  ) : null;
  const reading = reads ? (
    <section className="ms-card sx-read" data-nsx-s1="">
      <h2>Who you look for</h2>
      <Scored K={K} />
      {M.reading || !M.read ? (
        <Reading />
      ) : (
        <ReadBox
          K={start}
          R={M.read}
          change={() => {
            O01NSX.change();
            O01NSX.openWay("jd");
          }}
        />
      )}
    </section>
  ) : null;

  if (!cur)
    return (
      <div className="sx">
        {reading ?? (
          <div className="sx-0">
            <h2>Start a search</h2>
            <p>It looks in the CRM and in the people search, once or on fixed days.</p>
            <div>
              <Ways go={newWay} />
            </div>
          </div>
        )}
        {gone.length ? (
          <Button
            kind="quiet"
            small
            icon="archive-restore"
            label={`Restore ${gone.length} archived`}
            onClick={restore}
          />
        ) : null}
        {win}
      </div>
    );

  const list = model(K).L,
    sched = R.sched == null ? null : list[R.sched];
  return (
    <Beside
      className="sx-beside"
      side={
        person && !shared && S ? (
          <PersonPanel K={own} S={S} p={person} />
        ) : R.critPan && S && !confirm ? (
          <ScorePanel K={own} S={S} />
        ) : null
      }
    >
      <div className={`sx ${named ? "in" : ""} ${table ? "wide" : ""}`} data-nsx-open="">
        <aside className="sx-li">
          <header>
            <h2 data-say="need:saved">Saved searches</h2>
            <small>{lines.length}</small>
          </header>
          <Button
            kind="dark"
            className="sx-new"
            icon="plus"
            label="New search"
            data-say="need:newsearch"
            aria-haspopup="dialog"
            data-s-news=""
            onClick={e => setNewBy(e.currentTarget)}
          />
          <nav ref={nav} aria-label="Saved searches" data-s-slist="">
            <span ref={ground.under} className="gl-under" aria-hidden="true" />
            <span ref={ground.mark} className="gl-mark" aria-hidden="true" />
            {lines.map(l => (
              <Item
                key={l.S.at}
                K={K}
                line={l}
                /* the list alone on a phone shows no search, so none stands chosen and a press on any opens it */
                on={l.i === cur.i && (!!named || !matchMedia("(max-width: 760px)").matches)}
                go={() => open(l)}
              />
            ))}
          </nav>
          {gone.length ? (
            <Button
              kind="quiet"
              small
              icon="archive-restore"
              label={`Restore ${gone.length} archived`}
              onClick={restore}
            />
          ) : null}
        </aside>
        {reading ??
          (S ? (
            <SearchCard
              K={own}
              S={S}
              i={i}
              confirm={confirm}
              back={back}
              table={table}
              setTable={on => setWide(on ? (S.at ?? null) : null)}
            />
          ) : null)}
      </div>
      {newBy ? (
        <Popup by={newBy} label="New search" onClose={() => setNewBy(null)} className="sx-ways">
          <h3>New search</h3>
          <Ways go={newWay} />
        </Popup>
      ) : null}
      {win}
      {sched ? <ScheduleWindow K={own} S={sched} /> : null}
      {person && shared ? (
        <SharedPanel
          key={str(shared.id)}
          K={K}
          person={shared}
          onClose={() => closePerson(own)}
          nav={{
            at: walkIds.indexOf(R.person ?? 0),
            of: walkIds.length,
            by: d => step(own, d)
          }}
        />
      ) : null}
      {person && S && R.full && !shared ? <FullProfile K={own} S={S} p={person} /> : null}
    </Beside>
  );
}
