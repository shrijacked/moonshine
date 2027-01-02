/* What the steps of a new need share: a client's logo, a line that says something, and the open requests of the CRM. */

import { Badge } from "@astryxdesign/core/Badge";
import { Button } from "@astryxdesign/core/Button";
import { CheckboxInput } from "@astryxdesign/core/CheckboxInput";
import { RadioList, RadioListItem } from "@astryxdesign/core/RadioList";
import { TextInput } from "@astryxdesign/core/TextInput";
import type { ReactNode } from "react";
import type { App, Needs } from "../../../../src/screen-types.ts";
import { Icon } from "../../_kit/react/kit.tsx";
import { SaidLine } from "../missing.tsx";
import { Logo } from "../need-parts.tsx";
import { Waiting } from "../waiting.tsx";
import { APPBRAND } from "../words.ts";
import {
  crmClients,
  find,
  loadRequests,
  mineOnly,
  noRequests,
  pickRequest,
  pickSample,
  reading,
  readRequest,
  requests
} from "./copy.ts";
import { type Listed, listed } from "./listed.ts";
import { clientOf, request, S } from "./state.ts";

export function ClientLogo({ K, X, name, size }: { K: App; X: Needs; name: string; size: string }) {
  const picture = X.real ? crmClients.list.find(c => c.name === name)?.picture : null,
    c = clientOf(X, name);
  if (picture)
    return (
      <span className={`o01lgo ${size}`}>
        <img src={picture} alt="" />
      </span>
    );
  return <Logo K={K} n={{ client: name, domain: c?.domain ?? "", tone: c?.tone ?? "soft" }} size={size} />;
}

/** a line of the page: its icon, what it says, and what can be done about it */
export const Line = ({ icon, children, act, ...rest }: { icon: string; children: ReactNode; act?: ReactNode }) => (
  <p className="nn-line" role="status" {...rest}>
    <Icon name={icon} />
    <span>{children}</span>
    {act}
  </p>
);
export const Again = ({ onClick, ...rest }: { onClick: () => void }) => (
  <Button
    size="sm"
    variant="secondary"
    label="Try again"
    icon={<Icon name="rotate-ccw" />}
    onClick={onClick}
    {...rest}
  />
);
export const Sample = () => (
  <span data-tip="From the CRM: sample until the CRM is connected">
    <Badge label="Sample" />
  </span>
);

/* ---- the open requests of the CRM ---- */

const keyOf = (r: Listed) => r.id ?? String(r.at);
/** "24 Nov" */
const day = (d: string) =>
  d
    .replace(/^Received /, "")
    .replace(/, by.*$/, "")
    .replace(/([A-Z][a-z]{2})[a-z]+/, "$1");

export const FindRequest = () => (
  <>
    <TextInput
      size="sm"
      label="Find a request by its title or its client"
      isLabelHidden
      placeholder="Find a request by its title or its client"
      startIcon={<Icon name="search" />}
      hasClear
      value={requests.q}
      onChange={q => find("requests", q)}
      data-s-rq=""
    />
    <CheckboxInput size="sm" label="Mine only" value={requests.mine} onChange={mineOnly} data-s-rmine="" />
  </>
);

export function Requests({ K, X }: { K: App; X: Needs }) {
  const list = listed(X),
    picked = X.real ? S.reqObj?.id : S.req == null ? null : String(S.req),
    newest = list[0]?.at;
  const wait = noRequests();
  if (wait && !list.length) return <SaidLine said={wait} />;
  if (requests.err)
    return (
      <Line icon="cloud-off" act={<Again data-s-rtry="" onClick={() => loadRequests()} />} data-nn-bfail="">
        The CRM copy did not answer.
      </Line>
    );
  if (X.real && !list.length && (!requests.done || requests.busy))
    return <Waiting label="Reading the open requests of the copy" />;
  if (!list.length)
    return (
      <Line icon="inbox">
        {requests.mine
          ? X.teamMe?.()
            ? "No open request in the CRM is yours."
            : `${APPBRAND.name} does not know yet which requests are yours.`
          : requests.q
            ? `No open request in the CRM matches "${requests.q}"`
            : "No open request in the CRM. Pick a client and paste the job description."}
      </Line>
    );
  return (
    <>
      <div className="nn-picks">
        <RadioList
          label="Open requests in the CRM"
          isLabelHidden
          size="sm"
          value={picked ?? ""}
          onChange={v => {
            const r = list.find(x => keyOf(x) === v);
            if (!r) return;
            if (X.real) pickRequest(X, r);
            else pickSample(X, r.at);
          }}
        >
          {list.map(r => (
            <RadioListItem
              key={keyOf(r)}
              value={keyOf(r)}
              startContent={
                <span className="nn-logo">
                  <ClientLogo K={K} X={X} name={r.c || "?"} size="sm" />
                </span>
              }
              label={r.t || "Untitled request"}
              description={[r.c || "No client in the CRM", r.place, day(r.d)].filter(Boolean).join(" · ")}
              endContent={
                r.noText ? (
                  <small data-s-notx="">No text in the CRM</small>
                ) : X.real ? null : (
                  <span className="nn-tags">
                    {r.at === newest ? <Badge variant="info" label="New" /> : null}
                    <Sample />
                  </span>
                )
              }
              data-s-req={r.at}
            />
          ))}
        </RadioList>
      </div>
      {X.real && requests.list.length < requests.total ? (
        <Button
          size="sm"
          variant="ghost"
          label={`Show more, ${requests.list.length} of ${requests.total}`}
          icon={<Icon name="chevrons-down" />}
          isLoading={requests.busy}
          data-s-rmore=""
          onClick={() => loadRequests(true)}
        />
      ) : null}
    </>
  );
}
/** what came of reading the picked request */
export function RequestText({ X }: { X: Needs }) {
  if (!X.real || !request(X)) return null;
  if (reading.busy) return <Waiting label="Reading the request in the CRM copy" />;
  if (reading.err)
    return (
      <Line icon="cloud-off" act={<Again data-s-qtry="" onClick={() => readRequest(X)} />} data-nn-bfail="">
        The CRM copy did not answer.
      </Line>
    );
  return null;
}
