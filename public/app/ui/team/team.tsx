/* The Members and Rules of contact tabs of Settings, and beside them the panel of a member or of a person who is ruled out.
   screen-team.ts holds the state and the rules. */
import "../say/index.ts";
import { useEffect, useState } from "react";
import type { ScreenView } from "../../../../src/screen-types.ts";
import { Button } from "../../_kit/react/button.tsx";
import { Head } from "../../_kit/react/page.tsx";
import { CREW } from "../screen-team.ts";
import { Settings } from "../settings/shell.tsx";
import { teamCalled } from "../shell/who.ts";
import { WaitingCount } from "../waiting.tsx";
import { APPWORDS } from "../words.ts";
import { Invite } from "./invite.tsx";
import { MemberPanel, Question } from "./member.tsx";
import { Members } from "./members.tsx";
import { Rename } from "./rename.tsx";
import { RuledOut, Rules } from "./rules.tsx";
import "../table/barline.css";
import "./team.css";

const Team: ScreenView = ({ K, state }) => {
  CREW.follow(K, state);
  const { ui } = CREW,
    ms = CREW.members(K),
    m = ui.sel == null ? null : ms[ui.sel],
    { name, lead } = CREW.head(K, ms),
    rules = ui.tab === "rules",
    wait = CREW.isComing(),
    canInvite = !CREW.signedIn() || CREW.leads(),
    /* the place in the head where the table's controls stand */
    [slot, setSlot] = useState<HTMLDivElement | null>(null);
  /* a member opened by the address is closed when another tab is picked */
  useEffect(
    () => () => {
      CREW.ui.sel = null;
    },
    []
  );
  return (
    <Settings K={K} tab={rules ? "rules" : "members"}>
      <div className="o01cw">
        {rules ? (
          <>
            <Head className="st-h" title="Rules of contact" said="For the whole team" />
            <Rules K={K} ms={ms} />
          </>
        ) : (
          <>
            <Head
              className="st-h lb-head st-tmh"
              title={
                /* the count is in the title, so a phone's top bar says it beside the name as on the other lists */
                <>
                  <span data-say="team:team" data-say-line={lead ? `${APPWORDS.role("lead")} ${lead}` : ""}>
                    {!name ? "Your team" : teamCalled(name)}
                  </span>{" "}
                  <small className="st-count" data-tm-total="">
                    {wait ? <WaitingCount of="members" /> : ms.length}
                  </small>
                </>
              }
              said={
                /* the words and the team lead are for who listens to the page */
                <>
                  {CREW.leads() ? <Rename K={K} name={name} /> : null}
                  <span className="st-sr">
                    {[
                      wait ? "" : ` ${ms.length === 1 ? "person" : "people"}`,
                      lead ? `${APPWORDS.role("lead")} ${lead}` : ""
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                </>
              }
            >
              <div className="lb-slot" ref={setSlot} />
              {canInvite ? (
                <Button
                  kind="dark"
                  small
                  icon="user-plus"
                  label="Invite"
                  aria-label="Invite a member"
                  data-tm-invite=""
                  data-say="team:invite"
                />
              ) : null}
            </Head>
            <Members K={K} ms={ms} bar={slot} />
          </>
        )}
        {m && !rules ? <MemberPanel K={K} m={m} ms={ms} /> : null}
        {rules && ui.ro != null ? <RuledOut key={ui.ro} K={K} ms={ms} /> : null}
        <Invite K={K} ms={ms} />
        <Question />
      </div>
    </Settings>
  );
};

export default Team;
