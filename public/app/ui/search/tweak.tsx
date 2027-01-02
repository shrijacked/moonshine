/* "Change in your words": one line under the fields. The words are read as a search of their own; what they would add or take out is
   shown with the new count, and nothing changes before "Apply". */
import { useState } from "react";
import type { App, SearchField } from "../../../../src/screen-types.ts";
import { Hit } from "../../_kit/react/button.tsx";
import { Html, Icon } from "../../_kit/react/kit.tsx";
import { AiSampleLine } from "../ai-sample-line.ts";
import { Waiting, WaitingWord } from "../waiting.tsx";
import { type Change, changesOf, merged } from "./change.ts";
import { type Count, useCount } from "./count.ts";
import { readFields } from "./read-fields.ts";
import { data, fmt } from "./state.ts";
import { copyOf, type SearchValue, searchValue } from "./values.ts";

export function Tweak({ K, groups, apply }: { K: App; groups: SearchField[]; apply: (v: SearchValue) => void }) {
  const [words, setWords] = useState(""),
    [state, setState] = useState<{ busy?: boolean; next?: SearchValue; said?: string; sample?: boolean }>({});
  const send = async () => {
    const text = words.trim();
    if (!text || state.busy) return;
    setState({ busy: true });
    const now = searchValue(groups, []),
      read = await readFields(data(K), text).catch(() => null);
    if (!read) return setState({ said: "The words could not be read. Change the fields by hand, or try again." });
    const next = merged(now, read.fields);
    setState(
      changesOf(now, next).length ? { next, sample: read.sample } : { said: "Nothing would change. Try other words." }
    );
  };
  return (
    <div className="sw-tweak">
      {state.next ? (
        <Diff
          K={K}
          groups={groups}
          next={state.next}
          apply={apply}
          close={() => setState({})}
          done={() => setWords("")}
        />
      ) : null}
      <label className="sw-say">
        <Icon name="sparkles" />
        <input
          aria-label="Change this search in your words"
          placeholder="Change in your words"
          value={words}
          data-s-twq=""
          onChange={e => setWords(e.target.value)}
          onKeyDown={e => {
            if (e.key !== "Enter" || e.metaKey || e.ctrlKey) return;
            e.preventDefault();
            send();
          }}
        />
      </label>
      {state.busy ? <Waiting label="Reading your words" lines={1} height={20} /> : null}
      {state.said ? <small data-s-twe="">{state.said}</small> : null}
      {state.sample ? <Html html={AiSampleLine.html(true)} /> : null}
    </div>
  );
}

function Diff(props: {
  K: App;
  groups: SearchField[];
  next: SearchValue;
  apply: (v: SearchValue) => void;
  close: () => void;
  done: () => void;
}) {
  const { K, groups, next } = props,
    now = searchValue(groups, []),
    changes: Change[] = changesOf(now, next),
    count: Count = useCount(data(K), copyOf(groups, next));
  return (
    <div className="sw-diff" data-s-twd="">
      <ul>
        {changes.map(([mark, field, value]) => (
          <li key={mark + field + value} className={mark === "+" ? "add" : "out"}>
            <b>{mark}</b> {groups.find(g => g.id === field)?.l ?? field}: {value}
          </li>
        ))}
      </ul>
      <span data-s-twn="">
        {count.n == null && count.reading ? (
          <WaitingWord label="Counting" />
        ) : count.n == null ? (
          "No new count"
        ) : (
          `${fmt(count.n)} ${count.n === 1 ? "person" : "people"} after the change`
        )}
      </span>
      <span className="sp" />
      <Hit
        label="Apply"
        className="sf-preset"
        data-s-twok=""
        onClick={() => {
          props.apply(next);
          props.close();
          props.done();
        }}
      >
        Apply
      </Hit>
      <Hit label="Discard" className="sf-preset" data-s-twno="" onClick={props.close}>
        Discard
      </Hit>
    </div>
  );
}
