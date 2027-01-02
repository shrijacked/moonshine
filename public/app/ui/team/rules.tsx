/* The team's rules of contact: four sections, each changed in place with what the change will stop, and the panel of a person
   who is ruled out. */

import "../say/index.ts";
import { Badge } from "@astryxdesign/core/Badge";
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { IconButton } from "@astryxdesign/core/IconButton";
import { List, ListItem } from "@astryxdesign/core/List";
import { RadioList, RadioListItem } from "@astryxdesign/core/RadioList";
import { SegmentedControl, SegmentedControlItem } from "@astryxdesign/core/SegmentedControl";
import { TextArea } from "@astryxdesign/core/TextArea";
import { TextInput } from "@astryxdesign/core/TextInput";
import { Token } from "@astryxdesign/core/Token";
import { Typeahead } from "@astryxdesign/core/Typeahead";
import { type ReactNode, useEffect, useRef } from "react";
import type { App, Person } from "../../../../src/screen-types.ts";
import { Html, Icon, Score } from "../../_kit/react/kit.tsx";
import { Title } from "../../_kit/react/page.tsx";
import { Panel } from "../../_kit/react/panel.tsx";
import { O01CLOCK } from "../data.ts";
import { Logo } from "../need-parts.tsx";
import { addressOf } from "../person/address.ts";
import { CREW, type MemberRow } from "../screen-team.ts";
import { APPBRAND, APPSENDING, APPWORDS } from "../words.ts";
import { companiesFor } from "./companies.ts";
import { Refusals } from "./refusals.tsx";

const { ui, set, startEdit } = CREW;
type Props = { K: App; ms: MemberRow[] };

const job = (p: Person) => p.positions?.[0]?.title || p.current || "";
/** The rules are a team lead's to change, as the server holds (server/app/rules/lead-only.ts); the sample's are anyone's. */
const mayChange = () => !CREW.signedIn() || CREW.leads();
/** the logo of a client: of its need when it has one, else its first letter */
const ClientLogo = ({ K, name, size }: { K: App; name: string; size: string }) => (
  <Logo
    K={K}
    n={CREW.data(K).needs.find(n => n.client === name) ?? { client: name, domain: "", tone: "soft" }}
    size={size}
  />
);

/** One rule: its name and what it does, and in place of "Change", while it is being changed, what that will stop. */
function Rule(props: Props & { id: "lim" | "wait" | "cli" | "who"; word: string; title: string; children: ReactNode }) {
  const { K, ms, id } = props,
    on = ui.edit === id,
    el = useRef<HTMLElement>(null);
  useEffect(() => {
    if (on) el.current?.scrollIntoView({ block: "nearest" });
  }, [on]);
  const next = on ? CREW.stops(K, ms) : null;
  return (
    <section className={`o01cw-rule ${on ? "on" : ""}`} data-rule={id} data-editing={on ? "" : undefined} ref={el}>
      <Title
        end={
          on || !mayChange() ? null : (
            <Button
              size="sm"
              variant="secondary"
              label={`Edit: ${props.title}`}
              onClick={() => startEdit(K, id)}
              data-s-edit={id}
            >
              Edit
            </Button>
          )
        }
      >
        <span data-say={`team:${props.word}`}>{props.title}</span>
      </Title>
      {props.children}
      {next ? (
        <>
          {next.stops ? (
            <Banner
              status="warning"
              title="What it will stop"
              description={next.lines.map(l => (
                <span key={l} className="o01cw-stop">
                  {l}
                </span>
              ))}
              data-tm-stops=""
            />
          ) : (
            <p data-tm-stops="">{next.lines[0]}</p>
          )}
          <footer>
            <small>For every member, from the next send</small>
            <Button variant="secondary" label="Cancel" onClick={() => set({ edit: null })} data-s-cancel="" />
            <Button variant="primary" label="Save for the team" onClick={CREW.saveRule} data-s-save={id} />
          </footer>
        </>
      ) : null}
    </section>
  );
}

/** the hours sequences send in, as the settings file gives them: read here, not changed */
function Hours() {
  const { start, end, place } = APPSENDING,
    at = (t: string) => {
      const [h, m] = t.split(":").map(Number);
      return Math.max(0, Math.min(100, ((h + m / 60 - 6) / 16) * 100));
    };
  return (
    <section className="st-bx st-wk" data-tm-hours="">
      <h2 data-say="team:hours">
        When messages leave
        <span>
          <b>{start}</b> to <b>{end}</b>, {place} time
        </span>
      </h2>
      <div className="st-ax">
        {[6, 8, 10, 12, 14, 16, 18, 20, 22].map(h => (
          <i key={h} style={{ left: `${((h - 6) / 16) * 100}%` }}>
            {h}
          </i>
        ))}
      </div>
      <div className="st-bar" role="img" aria-label={`Messages leave from ${start} to ${end}`}>
        <u style={{ left: `${at(start)}%`, right: `${100 - at(end)}%` }} />
      </div>
      <small>Set in the settings file. A sequence can also skip weekends.</small>
    </section>
  );
}

function Limits({ K, ms }: Props) {
  const on = ui.edit === "lim",
    { lim } = ui.draft;
  return (
    <Rule K={K} ms={ms} id="lim" word="limit-inv" title="Limits a day, for each member">
      {CREW.limits(K, ms).map(l => (
        <div key={l.key} className={`st-lm ${l.key}`} data-tm-limit={l.key}>
          <span>
            <Icon name={l.icon} size={14} />
            <b data-say={`team:limit-${l.key}`}>{l.on ? `${l.on} ${l.name.toLowerCase()}` : l.name}</b>
            <output>{l.max}</output>
          </span>
          {on ? (
            <input
              type="range"
              aria-label={`${l.name} a day`}
              min={5}
              max={100}
              step={5}
              value={l.max}
              onChange={e => startEdit(K, "lim", { lim: { ...lim, [l.key]: +e.target.value } })}
              style={{ "--v": `${l.max}%` }}
            />
          ) : (
            <i className="st-trk" style={{ "--v": `${l.used}%` }} />
          )}
          <small>{l.most} sent today by the busiest member</small>
        </div>
      ))}
    </Rule>
  );
}

function Wait({ K, ms }: Props) {
  const on = ui.edit === "wait",
    days = CREW.now(K, "wait").wait,
    steps = CREW.waits(),
    at = steps.indexOf(days),
    to = (by: number) => {
      const next = steps[at + by];
      if (next !== undefined) startEdit(K, "wait", { wait: next });
    };
  return (
    <Rule K={K} ms={ms} id="wait" word="wait" title="Quiet time before a new message">
      <div className="st-stp">
        <small>By anyone of the team</small>{" "}
        <IconButton
          variant="ghost"
          size="sm"
          label="Fewer days"
          icon={<Icon name="minus" />}
          isDisabled={!on || at <= 0}
          onClick={() => to(-1)}
          data-s-fewer=""
        />
        <b data-tm-wait="">{days} days</b>
        <IconButton
          variant="ghost"
          size="sm"
          label="More days"
          icon={<Icon name="plus" />}
          isDisabled={!on || at >= steps.length - 1}
          onClick={() => to(1)}
          data-s-more=""
        />
      </div>
    </Rule>
  );
}

function Who({ K, ms }: Props) {
  const { who, free } = CREW.now(K, "who");
  return (
    <Rule K={K} ms={ms} id="who" word="who" title="Who may write next">
      <RadioList
        label="Who may write next"
        isLabelHidden
        size="sm"
        value={String(who)}
        isDisabled={!mayChange()}
        onChange={v => startEdit(K, "who", { who: +v })}
      >
        {CREW.WHO.map(([name, says], i) => (
          <RadioListItem key={name} value={String(i)} label={name} description={says} data-s-who={i} />
        ))}
      </RadioList>
      <div className="o01cw-pick o01cw-free">
        <span data-say="team:free">The quiet time, in months</span>
        <SegmentedControl
          size="sm"
          label="The quiet time, in months"
          value={String(free)}
          isDisabled={!mayChange()}
          onChange={v => startEdit(K, "who", { who: 2, free: +v })}
        >
          {["1", "2", "3"].map(v => (
            <SegmentedControlItem key={v} value={v} label={v} />
          ))}
        </SegmentedControl>
      </div>
    </Rule>
  );
}

function Clients({ K, ms }: Props) {
  const on = ui.edit === "cli",
    { clients: list, agency } = CREW.now(K, "cli"),
    hit = CREW.atClient(K, [...list, agency]),
    /* the first few, and every client a person of the open needs works at */
    shown = on ? list : list.filter((n, i) => i < 6 || hit.some(x => x.c === n)),
    out = hit.filter(x => !CREW.isBack(K, x.i)).length,
    change = (clients: string[]) => startEdit(K, "cli", { clients });
  return (
    <Rule K={K} ms={ms} id="cli" word="clients" title="Never write to people at">
      <div className="o01cw-tokens">
        {shown.map(n => (
          <Token
            key={n}
            label={n}
            icon={<ClientLogo K={K} name={n} size="xs" />}
            /* read, a name is words in one ink; while the list is changed, a box, red where a person of the open needs works */
            color={on && hit.some(x => x.c === n) ? "red" : "gray"}
            data-tip={hit.some(x => x.c === n) ? "A person of the open needs works here" : undefined}
            onRemove={on ? () => change(list.filter(x => x !== n)) : undefined}
          />
        ))}
        {shown.length < list.length ? (
          mayChange() ? (
            <Button
              size="sm"
              variant="ghost"
              label={`${list.length - shown.length} more companies`}
              onClick={() => startEdit(K, "cli")}
            />
          ) : (
            <small>and {list.length - shown.length} more</small>
          )
        ) : null}
        {agency && !on ? (
          <Token label={`${agency} (your agency)`} icon={<ClientLogo K={K} name={agency} size="xs" />} color="gray" />
        ) : null}
        {!list.length && !agency ? <small>No company on the list.</small> : null}
      </div>
      {on ? (
        <div className="o01cw-companies">
          <Typeahead
            label="Add a company"
            placeholder="Pick one from the CRM, or type its name"
            searchSource={{ search: words => companiesFor(words, list), bootstrap: () => [] }}
            value={null}
            onChange={c => c && change([...list, c.auxiliaryData.name])}
            data-s-cadd=""
          />
          <TextInput
            label="Your agency's own company"
            placeholder="Its name, as a profile gives it"
            value={agency}
            onChange={name => startEdit(K, "cli", { agency: name })}
            data-s-agency=""
          />
        </div>
      ) : (
        <div>
          <b className="o01cw-sub" data-say="team:ruledout">
            Ruled out now <span className="num">{out}</span>
          </b>
          <List density="compact" hasDividers>
            {hit.map(({ p, i, c }) => {
              const back = CREW.isBack(K, i);
              return (
                <ListItem
                  key={i}
                  data-tm-out={back ? "back" : "out"}
                  isSelected={ui.ro === i}
                  startContent={<Html html={K.av(p, 30)} />}
                  label={p.short || p.name || ""}
                  description={`${job(p)} at ${c}`}
                  endContent={
                    back ? (
                      <Badge variant="success" label="Brought back" />
                    ) : (
                      <Button
                        size="sm"
                        variant="secondary"
                        label={`Bring back ${p.short}`}
                        onClick={e => {
                          e.stopPropagation();
                          CREW.openPerson(i);
                        }}
                      >
                        Bring back
                      </Button>
                    )
                  }
                  onClick={() => CREW.openPerson(ui.ro === i ? null : i)}
                />
              );
            })}
          </List>
        </div>
      )}
    </Rule>
  );
}

export const Rules = (p: Props) => (
  <div className="st-stack">
    {mayChange() ? null : (
      <p data-tm-lead-only="">Only a {APPWORDS.role("lead").toLowerCase()} changes the daily limits and the rules.</p>
    )}
    <Hours />
    <div className="st-two st-even" data-tm-rules="">
      <div>
        <Limits {...p} />
        <Refusals K={p.K} />
      </div>
      <div>
        <section className="st-bx st-voice">
          <h2>One person, one voice</h2>
          <Wait {...p} />
          <Who {...p} />
        </section>
        <Clients {...p} />
      </div>
    </div>
  </div>
);

/** A person who works at a client: why they are ruled out, where they were found and the way back. */
export function RuledOut({ K, ms }: Props) {
  const x = CREW.ruledOut(K);
  if (!x) return null;
  const { p, i, c, back, why } = x,
    X = CREW.data(K),
    since = p.positions?.[0]?.from;
  return (
    <Panel
      key={i}
      className="tm-ruled"
      label={p.short || p.name || ""}
      mark={<Html html={K.av(p, 36)} />}
      title={p.short || p.name || ""}
      sub={p.current}
      end={
        <>
          <Score of={p} />
          <IconButton
            variant="ghost"
            label="Open the full profile"
            tooltip="Open the full profile"
            icon={<Icon name="maximize-2" size={15} />}
            data-go="o01-person"
            data-arg={addressOf(p)}
          />
        </>
      }
      onClose={() => CREW.openPerson(null)}
      /* each button has a key: a click that brings the person back must not land on the button that takes its place */
      footer={
        back ? (
          <>
            <Button
              key="undo"
              variant="secondary"
              label="Rule out again"
              onClick={() => CREW.ruleOutAgain(K)}
              data-s-undo={i}
            />
            <Button key="need" variant="primary" label="Open the need" data-go="o01-need" />
          </>
        ) : (
          <>
            <Button key="keep" variant="secondary" label="Keep ruled out" onClick={() => CREW.openPerson(null)} />
            <Button
              key="back"
              variant="primary"
              label="Bring back"
              icon={<Icon name="undo-2" />}
              onClick={() => CREW.bringBack(K)}
              data-s-back={i}
            />
          </>
        )
      }
    >
      <Banner
        status={back ? "success" : "error"}
        title={
          back
            ? `Brought back for ${why?.scope ?? X.open.need}`
            : "Ruled out: works at a company you do not recruit from"
        }
        description={
          back
            ? "Shown again among the people. The rule stays for everyone else."
            : `${c}${since ? `, since ${since}` : ""}. Read from the profile today at ${O01CLOCK.todayAt(240)}.`
        }
        data-tm-back={back ? "" : undefined}
      />
      {back && why?.reason ? (
        <section>
          <Title>Reason</Title>
          <p>{why.reason}</p>
        </section>
      ) : null}
      <section>
        <Title>Where {APPBRAND.name} found the person</Title>
        <List density="compact">
          <ListItem
            startContent={<Logo K={K} n={X.open} size="sm" />}
            label={X.open.need}
            description={[X.open.client, X.searches?.[0]?.name].filter(Boolean).join(" · ")}
            endContent={<Badge label={back ? "In the table" : "Hidden"} />}
          />
        </List>
      </section>
      <section>
        <Title>Client of the agency</Title>
        <List density="compact">
          <ListItem
            startContent={<ClientLogo K={K} name={c} size="sm" />}
            label={c}
            description={`Client of team ${CREW.head(K, ms).name}, in the CRM`}
          />
        </List>
      </section>
      {back ? null : (
        /* oxlint-disable-next-line jsx-a11y/no-static-element-interactions -- Escape in the reason leaves the field, not the panel */
        <section
          className="o01cw-edit"
          onKeyDown={e => {
            if (e.key !== "Escape" || !(e.target instanceof HTMLTextAreaElement)) return;
            e.preventDefault();
            e.target.blur();
          }}
        >
          <div className="o01cw-field">
            <span>Bring back for</span>
            <SegmentedControl
              label="Bring back for"
              value={ui.everyNeed ? "every" : "this"}
              onChange={v => set({ everyNeed: v === "every" })}
            >
              <SegmentedControlItem value="this" label="This need only" />
              <SegmentedControlItem value="every" label="Every need" />
            </SegmentedControl>
          </div>
          <TextArea
            label="Reason, kept with the person"
            placeholder="Example: the client agreed to a move"
            rows={2}
            value={ui.reason}
            onChange={reason => set({ reason })}
            data-s-reason=""
          />
          <small>The rule stays for every other person at {c}. Any message still checks the other rules.</small>
        </section>
      )}
    </Panel>
  );
}
