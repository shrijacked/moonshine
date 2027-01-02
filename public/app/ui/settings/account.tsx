/* The Account tab: who the signed-in person is, their password, their own accounts and what went from them today. The name is read only until Edit;
   the e-mail is the one they sign in with. */

import "../say/index.ts";
import { Button } from "@astryxdesign/core/Button";
import { TextInput } from "@astryxdesign/core/TextInput";
import { useState } from "react";
import type { App } from "../../../../src/screen-types.ts";
import { Face, Icon } from "../../_kit/react/kit.tsx";
import { Head } from "../../_kit/react/page.tsx";
import { Mark } from "../connections/card.tsx";
import { initials } from "../people/said.ts";
import { CONN } from "../screen-connections.ts";
import { CREW } from "../screen-team.ts";
import { data } from "../search/state.ts";
import { ownPassword, saveName } from "../shell/account-save.ts";
import { MyAccount } from "../shell/account-window.tsx";
import { who } from "../shell/who.ts";
import { AppStore } from "../store.ts";
import { Sample } from "../team/parts.tsx";
import { WaitingWord } from "../waiting.tsx";
import { APPSERVICE } from "../words.ts";
import { Own } from "./own.tsx";

/** what went from the person's own accounts today, against the team's limits */
function Today({ K }: { K: App }) {
  const me = CREW.members(K).find(m => m.b.me),
    { lim } = CREW.R;
  return (
    <section className="st-bx st-today">
      <h2>
        Sent today
        <Sample />
      </h2>
      {CREW.LIMS.map(([key, , icon, label]) => {
        const n = me?.today[key] ?? 0,
          max = lim[key];
        return (
          <div key={key} className={`st-lm ${key}`} data-tm-today={key}>
            <span>
              <Icon name={icon} size={14} />
              <b data-say={`team:today-${key}`}>{label}</b>
              <output>{me ? `${n} of ${max}` : <WaitingWord label="Reading what was sent" width={56} />}</output>
            </span>
            <i className="st-trk" style={{ "--v": `${max ? Math.min(100, (n / max) * 100) : 0}%` }} />
          </div>
        );
      })}
    </section>
  );
}

export function Account({ K }: { K: App }) {
  const { name, sub } = who(K, data(K).real),
    me = AppStore && !AppStore.off ? AppStore.me() : null,
    fromCrm = !!data(K).teamMe(),
    [editing, setEditing] = useState(false),
    [typed, setTyped] = useState(""),
    [busy, setBusy] = useState(false),
    [no, setNo] = useState<string | null>(null),
    [password, setPassword] = useState(false),
    to = typed.trim();
  const save = async () => {
    if (!to || busy) return;
    setBusy(true);
    const refused = to === name ? null : await saveName(K, to);
    setBusy(false);
    setNo(refused);
    if (refused) return;
    setEditing(false);
    K.toast("Your name is saved");
    CONN.redraw();
  };
  return (
    <>
      <Head className="st-h" title="Account">
        {me && ownPassword() ? (
          <Button
            size="sm"
            variant="secondary"
            label="Change the password"
            icon={<Icon name="key-round" />}
            onClick={() => setPassword(true)}
          />
        ) : null}
      </Head>
      <div className="st-two">
        <div>
          <section className="st-bx st-id">
            <div className="st-cov" />
            <div className="st-ph">
              <Face who={{ n: name, i: initials(name), me: true }} size={36} />
            </div>
            <h2>{name}</h2>
            <small>{sub}</small>
            <dl>
              <div>
                <Icon name="user-round" />
                <dt data-say="team:name">Name</dt>
                <dd>
                  {editing ? (
                    <TextInput
                      label="Name"
                      isLabelHidden
                      size="sm"
                      hasAutoFocus
                      value={typed}
                      status={no ? { type: "error", message: no } : undefined}
                      onChange={setTyped}
                      onEnter={save}
                    />
                  ) : (
                    name
                  )}
                </dd>
                {me && !fromCrm ? (
                  editing ? (
                    <span className="st-row">
                      <Button size="sm" variant="ghost" label="Cancel" onClick={() => setEditing(false)} />
                      <Button
                        size="sm"
                        variant="primary"
                        label="Save"
                        isDisabled={!to}
                        isLoading={busy}
                        onClick={save}
                      />
                    </span>
                  ) : (
                    <Button
                      size="sm"
                      variant="ghost"
                      label="Edit"
                      onClick={() => {
                        setTyped(name);
                        setNo(null);
                        setEditing(true);
                      }}
                    />
                  )
                ) : null}
              </div>
              {me ? (
                <div>
                  <Icon name="mail" />
                  <dt data-say="team:email">Email</dt>
                  <dd title={me.email}>{me.email}</dd>
                </div>
              ) : null}
            </dl>
            {fromCrm ? <small>Your name comes from the CRM. Change it there.</small> : null}
          </section>
          <section className="st-bx">
            <h2>Your accounts</h2>
            <div className="st-ln">
              <Mark logo={APPSERVICE.networkLogo} icon="share-2" />
              <span>
                <b data-say="team:network">{APPSERVICE.networkHead}</b>
                <Own />
                {CONN.OFFLINE || (CONN.ME.d && CONN.N.cards && !CONN.own()) ? (
                  <small>Ask your administrator to connect messaging first.</small>
                ) : null}
              </span>
            </div>
          </section>
        </div>
        <Today K={K} />
      </div>
      {password ? <MyAccount K={K} onClose={() => setPassword(false)} /> : null}
    </>
  );
}
