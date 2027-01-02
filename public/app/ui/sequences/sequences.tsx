/* The Sequences screen as React draws it: the list, the queue or one sequence, and what lies over them. screen-sequences.ts holds
   the state; every control calls it. */

import { Card } from "@astryxdesign/core/Card";
import { List, ListItem } from "@astryxdesign/core/List";
import { useEffect, useLayoutEffect, useRef } from "react";
import type { ScreenView } from "../../../../src/screen-types.ts";
import { Icon } from "../../_kit/react/kit.tsx";
import { Blank, Title } from "../../_kit/react/page.tsx";
import { SEQ } from "../screen-sequences.ts";
import { APPBRAND } from "../words.ts";
import { AddPeople } from "./add.tsx";
import { Listed } from "./list.tsx";
import { NewSequence } from "./new.tsx";
import { One } from "./one.tsx";
import { length } from "./parts.tsx";
import { QueuePage } from "./queue.tsx";
import "./windows.css";
import "./sequences.css";
import "./one.css";
import "./map.css";

/** No sequence yet: what one is, and the starts. screen-sequences.ts opens New sequence on a click of data-sq-new. */
const First = () => (
  <Blank
    className="o01sq"
    data-e29-empty="sequences"
    title="No sequence yet"
    said={`A sequence is a series of messages that ${APPBRAND.name} prepares for you, with a wait between each. It stops for a person who replies.`}
  >
    <Card className="o01sq-first">
      <Title>Start from</Title>
      <List hasDividers edge="outset">
        {SEQ.READY.slice(0, 3).map(r => (
          <ListItem
            key={r.id}
            label={r.name}
            description={r.best}
            endContent={<small>{length(r)}</small>}
            onClick={() => {}}
            data-sq-new=""
            data-sq-pick={r.id}
          />
        ))}
        <ListItem
          label="A blank sequence"
          description="Write every step yourself"
          endContent={<Icon name="arrow-right" />}
          onClick={() => {}}
          data-sq-new=""
          data-sq-pick="blank"
        />
      </List>
    </Card>
  </Blank>
);

const Sequences: ScreenView = ({ K, state }) => {
  const s = SEQ.open(K, state),
    { Q } = SEQ,
    one = Q.mode === "list" ? undefined : s,
    top = useRef<HTMLDivElement>(null),
    page = one ? `${one.id}` : Q.view;
  useEffect(SEQ.readAccounts, []);
  /* another page of the screen starts at its top */
  // biome-ignore lint/correctness/useExhaustiveDependencies: `page` is what starts it
  useLayoutEffect(() => {
    top.current?.closest(".scr")?.scrollTo(0, 0);
  }, [page]);
  return (
    <>
      <div ref={top} />
      {one ? (
        <One K={K} s={one} />
      ) : Q.view === "queue" ? (
        <QueuePage K={K} />
      ) : SEQ.isEmpty(K) ? (
        <First />
      ) : (
        <Listed K={K} />
      )}
      {Q.over === "new" ? <NewSequence K={K} /> : null}
      {Q.over === "add" && one ? <AddPeople K={K} s={one} /> : null}
    </>
  );
};

export default Sequences;
