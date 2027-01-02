/* What the Assessment tab shows of a new draft: the line while the text is read, and the question before the criteria are replaced. */
import { useEffect, useReducer } from "react";
import type { App, Need } from "../../../../../src/screen-types.ts";
import { Button } from "../../../_kit/react/button.tsx";
import { Html, Icon } from "../../../_kit/react/kit.tsx";
import { Window } from "../../../_kit/react/window.tsx";
import { AiSampleLine } from "../../ai-sample-line.ts";
import { isForCall } from "../../for-call.ts";
import { O01NEEDPAGE as P } from "../../screen-need.ts";
import { Waiting } from "../../waiting.tsx";
import { APPBRAND } from "../../words.ts";
import { keepMine, onRedraft, redraftNow, replace } from "./redraft.ts";
import "./suggest.css";

type Item = { name: string; must: boolean; what: string; call?: boolean };

function Column({ id, title, list }: { id: string; title: string; list: Item[] }) {
  const read = list.filter(c => !c.call),
    must = read.filter(c => c.must).length,
    calls = list.length - read.length;
  return (
    <section className="nd-sg-col" data-s-draft-col={id}>
      <h4>
        {title}
        <small>
          {must} must have, {read.length - must} scored{calls ? `, ${calls} to ask on a call` : ""}
        </small>
      </h4>
      <ul>
        {list.map(c => (
          <li key={c.name} data-s-draft-item={c.call ? "call" : ""}>
            <Icon name={c.call ? "phone" : c.must ? "check" : "sliders-horizontal"} />
            <span>
              <b>{c.name}</b>
              {c.what ? <small>{c.what}</small> : null}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function Redrafting({ K, n }: { K: App; n: Need }) {
  const [, again] = useReducer((x: number) => x + 1, 0);
  useEffect(() => onRedraft(again), []);
  const s = redraftNow();
  if (s.is === "off" || s.of !== n) return null;
  if (s.is === "reads") return <Waiting label={`${APPBRAND.name} reads the job text again`} data-s-draft="reads" />;
  if (s.is !== "asks")
    return (
      <p className="nd-sg-quiet" role="status" data-s-draft={s.is}>
        {`${APPBRAND.name} could not read the job text now. Your criteria are unchanged.`}
      </p>
    );
  const m = P.data(K).model;
  return (
    <Window
      title="Draft again from the job text"
      width={720}
      className="nd-sg"
      onClose={keepMine}
      data-s-draftwin=""
      footer={
        <>
          <small>If you replace them, the weights and calibration of this need start again.</small>
          <span className="ms-end">
            <Button kind="quiet" label="Keep mine" data-s-draft-keep="" onClick={keepMine} />
            <Button
              kind="dark"
              label="Replace my criteria"
              data-s-draft-replace=""
              onClick={() => replace(K, n, s.list)}
            />
          </span>
        </>
      }
    >
      {s.sample ? <Html html={AiSampleLine.html(true)} /> : null}
      <div className="nd-sg-cols">
        <Column id="now" title="Now" list={m.crit.map(c => ({ name: c.name, must: !!c.must, what: c.def || "" }))} />
        <Column
          id="new"
          title="New draft"
          list={s.list
            .map(c => ({
              name: String(c.name).trim(),
              must: c.type === "hard",
              what: String(c.what || ""),
              call: isForCall(c)
            }))
            .sort((a, b) => Number(a.call) - Number(b.call))}
        />
      </div>
    </Window>
  );
}
