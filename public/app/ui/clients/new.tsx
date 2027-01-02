/* A client made from here: the company is written to the CRM, and it shows in the list at the next copy of it. The button
   stands only where the CRM can be written (docs/API.md of the server). */

import { TextInput } from "@astryxdesign/core/TextInput";
import { useEffect, useState } from "react";
import type { App } from "../../../../src/screen-types.ts";
import { Button } from "../../_kit/react/button.tsx";
import { useAskClose } from "../../_kit/react/lose.tsx";
import { Window } from "../../_kit/react/window.tsx";
import { match, read } from "./address.ts";
import { keepShape, shapeOf } from "../shape.ts";
import { open, reload, S } from "./list.ts";

const URL = "/api/v3/crm/company";
let can: Promise<boolean> | undefined;
const ask = () => {
  if (!can)
    can = fetch(URL, { credentials: "same-origin" })
      .then(r => (r.ok ? r.json() : null))
      .then((a: { enabled?: boolean } | null) => !!a?.enabled)
      .catch(() => false);
  return can;
};
export function useCompany() {
  /* the button stands at once where it stood the last time */
  const [yes, setYes] = useState(() => !!shapeOf("client-new")?.lines);
  useEffect(() => {
    ask().then(can => {
      setYes(can);
      keepShape("client-new", { lines: Number(can) });
    });
  }, []);
  return yes;
}

export function NewClient({ K, onClose }: { K: App; onClose(): void }) {
  const [text, setText] = useState(""),
    [sector, setSector] = useState(""),
    [wrong, setWrong] = useState(""),
    [busy, setBusy] = useState(false),
    /* the CRM refused the key and the client is kept here: the window says what to add, and only closes */
    [kept, setKept] = useState(""),
    { name, domain } = read(text),
    { same: had, near } = match(S.rows, text),
    make = async () => {
      if (!name || had || busy || kept) return;
      setBusy(true);
      setWrong("");
      const r = await fetch(URL, {
        method: "POST",
        credentials: "same-origin",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          name,
          ...(domain ? { domain } : {}),
          ...(sector.trim() ? { sector: sector.trim() } : {})
        })
      }).catch(() => null);
      const a: {
        written?: boolean;
        kept?: boolean;
        created?: boolean;
        reason?: string;
        error?: { message?: string };
      } | null = r ? await r.json().catch(() => null) : null;
      setBusy(false);
      if (a?.kept) {
        setKept(a.reason ?? "");
        return reload();
      }
      if (!a?.written)
        return setWrong(a?.error?.message ?? a?.reason ?? "The CRM did not answer. Try again in a minute.");
      K.toast(a.created ? `${name} is in the CRM. It shows here after the next copy` : `The CRM holds ${name} already`);
      reload();
      onClose();
    },
    lose = useAskClose(!kept && !!(text.trim() || sector.trim()), onClose);
  return (
    <Window
      title="New client"
      sub={kept ? `${name} is added in Moonshine, not in your CRM` : "The company is made in your CRM"}
      width={440}
      onClose={lose.onClose}
      footer={lose.footer(
        kept ? (
          <Button kind="dark" label="Done" onClick={onClose} />
        ) : (
          <>
            <Button label="Cancel" onClick={lose.onClose} />
            <Button
              kind="dark"
              label="Create"
              isLoading={busy}
              isDisabled={!name || !!had}
              data-cls-mk=""
              onClick={make}
            />
          </>
        )
      )}
    >
      {kept ? (
        <p role="alert">{kept}</p>
      ) : (
        <div className="cls-new">
          <TextInput
            label="Website or name"
            placeholder="company.example"
            hasAutoFocus
            value={text}
            onChange={setText}
            onEnter={make}
            data-cls-ncx=""
          />
          {had ? (
            <Button label={`${had.name} is a client already. Open it`} data-cls-had="" onClick={() => open(had)} />
          ) : domain ? (
            <p>{name}</p>
          ) : null}
          {near && !had ? (
            <Button
              kind="quiet"
              small
              label={`Near: ${near.name}. Open it`}
              data-cls-near=""
              onClick={() => open(near)}
            />
          ) : null}
          <TextInput label="Sector" placeholder="Optional" value={sector} onChange={setSector} onEnter={make} />
          {wrong ? (
            <p role="alert" className="w">
              {wrong}
            </p>
          ) : null}
        </div>
      )}
    </Window>
  );
}
