/* The members of the team: one card for each member, and what each role can do. */

import "../say/index.ts";
import { Badge } from "@astryxdesign/core/Badge";
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { Collapsible } from "@astryxdesign/core/Collapsible";
import { useState } from "react";
import type { App } from "../../../../src/screen-types.ts";
import { Hit } from "../../_kit/react/button.tsx";
import { Face, Icon } from "../../_kit/react/kit.tsx";
import { Menu } from "../../_kit/react/popup.tsx";
import { Logo } from "../need-parts.tsx";
import { CREW, type MemberRow } from "../screen-team.ts";
import { O01TLIST } from "../team-list.ts";
import { APPBRAND, APPWORDS } from "../words.ts";
import { MembersTable } from "./table.tsx";
import { accountsOf, drop, failed, forgetCode, join, rights } from "./edits.ts";
import { AccountMark, Sample } from "./parts.tsx";
import { Bar, Spot } from "../waiting.tsx";

/** today's sends of one kind against the team's limit */
function Ring({ n, max, name, kind }: { n: number; max: number; name: string; kind: "inv" | "msg" }) {
  return (
    <span className="st-rg" data-say={`team:ring-${kind}`} data-say-line={`${n} of ${max} today`}>
      <i style={{ "--v": max ? Math.min(100, (n / max) * 100) : 0 }}>
        <b>{n}</b>
      </i>
      <small>{name}</small>
    </span>
  );
}

function Needs({ K, m }: { K: App; m: MemberRow }) {
  if (!m.needs.length) return <small className="st-nd">No need yet</small>;
  const more = m.needs.length - 3;
  return (
    <span className="st-nd" data-say="team:needs">
      {m.needs.slice(0, 3).map(n => (
        <span key={n.i} data-tip={`${n.need} · ${n.client}`}>
          <Logo K={K} n={n} size="xs" />
          <span data-tm-title="">{n.need}</span>
        </span>
      ))}
      {more > 0 ? (
        <small data-tm-more="" data-tip={m.needs.map(x => `${x.need}, ${x.client}`).join("; ")}>
          and {more} more
        </small>
      ) : null}
    </span>
  );
}

/** what a team lead can do to a member, from the card */
function More({ m }: { m: MemberRow }) {
  const [by, setBy] = useState<HTMLElement | null>(null),
    can = m.d.server ? rights(m) : null;
  const items: { label: string; icon: string; bad?: boolean; off?: boolean; run: () => void }[] = [
    { label: "Open", icon: "panel-right", run: () => CREW.open(m.i) }
  ];
  if (!m.d.server)
    items.push({
      label: "Edit",
      icon: "user-cog",
      run: () => {
        CREW.open(m.i);
        CREW.set({ manage: true });
      }
    });
  if (can?.role)
    items.push({
      label: "Change role",
      icon: "user-round",
      off: can.last,
      run: () => CREW.set({ ask: { m: can.who, ask: "role", busy: false } })
    });
  if (can?.reset)
    items.push({
      label: "Reset password",
      icon: "key-round",
      run: () => CREW.set({ ask: { m: can.who, ask: "reset", busy: false } })
    });
  if (can?.out)
    items.push({
      label: can.out === "remove" ? "Remove from the team" : "Withdraw the invitation",
      icon: "user-minus",
      bad: true,
      run: () => CREW.set({ ask: { m: can.who, ask: can.out === "remove" ? "remove" : "withdraw", busy: false } })
    });
  return (
    <>
      <Hit
        label={`More for ${m.b.n}`}
        className="st-more"
        aria-haspopup="menu"
        data-tm-more-menu=""
        onClick={e => setBy(e.currentTarget)}
      >
        <Icon name="ellipsis" />
      </Hit>
      {by ? <Menu by={by} label={`More for ${m.b.n}`} items={items} onClose={() => setBy(null)} /> : null}
    </>
  );
}

/** a member's card while the team is read (phone) */
export const GreyMember = () => (
  <article className="st-mb">
    <header>
      <Spot round size={36} />
      <span className="st-t">
        <Bar width={120} />
        <small>
          <Bar width={170} />
        </small>
      </span>
    </header>
    <div className="st-in">
      <p className="st-role">
        <Bar width={90} />
      </p>
      <Bar width={130} />
    </div>
  </article>
);

export function Member({ K, m }: { K: App; m: MemberRow }) {
  const invited = m.d.access === "invited",
    lead = APPWORDS.roleKey(m.d.role) === "lead",
    open = () => CREW.open(m.i),
    mine = accountsOf(m).filter(a => a.state === "ok" || a.state === "bad"),
    { lim } = CREW.R;
  return (
    // oxlint-disable-next-line jsx-a11y/click-events-have-key-events -- the name's button does the same
    <article
      className={`st-mb ${invited ? "inv" : ""} ${m.b.active ? "" : "off"}`}
      data-s-mem={m.i}
      data-ta-row={m.d.server ? m.d.id : undefined}
      onClick={e => {
        if (e.target instanceof Element && e.target.closest("button, a, [popover]")) return;
        open();
      }}
    >
      <header>
        <Face who={{ n: m.b.n, i: m.b.i, me: m.b.me }} size={36} />
        <span className="st-t">
          <Hit label={m.b.n} className="st-name" data-tm-name="" data-tip={m.b.n} onClick={open}>
            <span className="st-nm">{m.b.n}</span>
          </Hit>
          <small title={m.b.email}>
            {m.b.me ? <span data-tm-you="">you </span> : null}
            {m.d.server ? m.b.email : m.b.ind.join(" · ")}
          </small>
        </span>
        <More m={m} />
      </header>
      <div className="st-in">
        <p className="st-role" data-ta-rolew="" data-say={lead ? "team:lead" : "team:member"} data-say-title={m.role}>
          <Icon name={lead ? "crown" : "user-round"} />
          <b>{m.role}</b>
          {invited ? <Badge label="Invited" variant="info" /> : null}
          {m.d.access === "ended" ? <Badge label="Invitation ended" /> : null}
          {!invited && m.d.access !== "ended" && !m.b.active ? <Badge label="Inactive" /> : null}
        </p>
        {invited || m.d.access === "ended" ? (
          <p className="st-says">{m.last ? `The ${m.last}.` : "The invitation waits for the person."}</p>
        ) : (
          <>
            <Needs K={K} m={m} />
            <footer>
              <Ring n={m.today.inv ?? 0} max={lim.inv} name="Invitations" kind="inv" />
              <Ring n={m.today.msg ?? 0} max={lim.msg} name="Messages" kind="msg" />
              <Sample />
              <span className="st-acs" data-tm-accounts="">
                {mine.length ? (
                  mine.map(a => (
                    <span key={a.name} data-state={a.state} data-tip={`${a.name}: ${a.detail}`}>
                      <AccountMark of={a} size={16} />
                    </span>
                  ))
                ) : (
                  <small className="w">No account</small>
                )}
              </span>
            </footer>
          </>
        )}
      </div>
    </article>
  );
}

/** an invitation of the team document: nobody was written to, so a team lead adds the member here */
export const Invited = ({ K }: { K: App }) =>
  CREW.DOC.invites.map((v, i) => (
    // oxlint-disable-next-line react/no-array-index-key -- two invitations can go to one address, and an invitation has no id
    <article key={i} className="st-mb inv" data-tm-invited="">
      <header>
        <span className="st-lg" style={{ "--s": "18px" }}>
          <Icon name="mail" size={16} />
        </span>
        <span className="st-t">
          <b>{v.mail}</b>
          <small>Not sent: dry run</small>
        </span>
      </header>
      <div className="st-in">
        <p className="st-role">
          <Icon name="user-round" />
          <b>{APPWORDS.roleOf(v.role)}</b>
          <Badge label="Invited" variant="info" />
        </p>
        <footer>
          <Button size="sm" variant="ghost" label="Remove" onClick={() => drop(i)} />
          <Button
            size="sm"
            variant="secondary"
            label="Add to the team"
            icon={<Icon name="user-plus" />}
            onClick={() => join(K, i)}
          />
        </footer>
      </div>
    </article>
  ));

/* what each role can do, as the server holds it (server/app/rules/lead-only.ts, the team's own acts) */
const CAN: [string, boolean, boolean][] = [
  ["Read needs, people and messages", true, true],
  ["Create needs, write to people", true, true],
  ["Bring a ruled out person back", true, true],
  ["Invite people and change roles", true, false],
  ["Change the rules of contact", true, false]
];
function Roles() {
  return (
    <Collapsible
      className="st-ro"
      defaultIsOpen={false}
      trigger={<span data-say="team:role">What each role can do</span>}
    >
      <table>
        <thead>
          <tr>
            <th aria-label="Act" />
            <th data-say="team:lead" data-say-title={APPWORDS.role("lead")}>
              {APPWORDS.role("lead")}
            </th>
            <th data-say="team:member" data-say-title={APPWORDS.role("recruiter")}>
              {APPWORDS.role("recruiter")}
            </th>
          </tr>
        </thead>
        <tbody>
          {CAN.map(([what, ...yes], row) => (
            <tr key={what}>
              <td data-say={`team:can-${row}`}>{what}</td>
              {yes.map((y, i) => (
                // oxlint-disable-next-line react/no-array-index-key -- the column is the role
                <td key={i}>
                  <i className={y ? "y" : ""} role="img" aria-label={y ? "Yes" : "No"}>
                    {y ? <Icon name="check" size={12} /> : null}
                  </i>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <small>Services are connected by the administrator of this installation.</small>
    </Collapsible>
  );
}

/** the words to send to the person oneself: where to go, which e-mail, the code */
function messageWith(code: string) {
  const c = O01TLIST.state.code,
    at = `${location.origin}/app/welcome/index.html`,
    app = APPBRAND.name,
    team = O01TLIST.state.data?.team.name;
  if (!c || c.hours)
    return `Choose a new password for ${app}: open ${at}, press "Forgot your password?" and type the code ${code}.`;
  return `You are invited to ${team} on ${app}. Open ${at}, create your account with ${c.mail} and type the code ${code}. It works once, for ${c.days} days.`;
}

/** the code of an invitation or a new password just made, shown once */
function Code() {
  const c = O01TLIST.codeWords(),
    [copied, setCopied] = useState<"" | "code" | "message">("");
  if (!c) return null;
  const copy = (what: "code" | "message", text: string) =>
    navigator.clipboard.writeText(text).then(
      () => {
        setCopied(what);
        setTimeout(() => setCopied(""), 2000);
      },
      () => failed("It could not be copied: select the code and copy it by hand.")
    );
  return (
    <Card className="o01cw-code" data-ta-code="">
      <div>
        <b>{c.title}</b>
        <small>{c.text}</small>
      </div>
      <code data-ta-codev="">{c.code}</code>
      <Button
        variant="secondary"
        label={copied === "code" ? "Copied" : "Copy"}
        onClick={() => copy("code", c.code)}
        data-ta-copy=""
      />
      <Button
        variant="secondary"
        label={copied === "message" ? "Copied" : "Copy the message"}
        onClick={() => copy("message", messageWith(c.code))}
      />
      <Button variant="ghost" label="Done" onClick={() => forgetCode()} data-ta-done="" />
    </Card>
  );
}

export function Members({ K, ms, bar }: { K: App; ms: MemberRow[]; bar: HTMLElement | null }) {
  const S = O01TLIST.state;
  if (CREW.signedIn() && !S.data && S.failed)
    return (
      <Banner
        status="error"
        title="The team could not be read"
        endContent={<Button size="sm" variant="secondary" label="Try again" clickAction={() => O01TLIST.reread()} />}
      />
    );
  return (
    <div className="st-stack">
      {S.err ? <Banner status="error" title={S.err} data-ta-err="" /> : null}
      <Code />
      <MembersTable K={K} ms={ms} bar={bar} wait={CREW.isComing()} />
      <Roles />
    </div>
  );
}
