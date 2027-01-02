/* The rules of one sequence: its sending hours a line a day, the coming weeks they give, its pace, who is left out, whether each
   send is asked first and the accounts it sends from. Everything that changes what is sent is read only until Edit; before Save
   the weeks and the list of changes show what the save does. */
import { Switch } from "@astryxdesign/core/Switch";
import { useState, type ReactNode } from "react";
import { evenHours, neverSends } from "../../../../src/contracts/sending.ts";
import type { App } from "../../../../src/screen-types.ts";
import { Button } from "../../_kit/react/button.tsx";
import { Choose } from "../../_kit/react/choose.tsx";
import { Menu } from "../../_kit/react/popup.tsx";
import { SEQ } from "../screen-sequences.ts";
import { figuresOf, LIMITS } from "../sequence-figures.ts";
import { APPSENDING, APPSERVICE } from "../words.ts";
import { useQueue } from "./queue-data.ts";
import { aheadHere, holdsOfPage, waitingHere } from "./queue-here.ts";
import { Days, PresetButton } from "./schedule/days.tsx";
import { useHeld } from "./schedule/held.ts";
import {
  changes,
  type Draft,
  draftOf,
  momentText,
  nextFrom,
  PRESETS,
  rulesOf,
  scheduleFrom,
  spansOf,
  weekdaysOnly,
  windowFor
} from "./schedule/model.ts";
import { Weeks } from "./schedule/weeks.tsx";
import { Ci } from "./signs.tsx";
import type { Seq } from "./types.ts";
import "./schedule/schedule.css";
import "../say/index.ts";
import { WaitingWord } from "../waiting.tsx";

const teamHours = () => ({ start: APPSENDING.start, end: APPSENDING.end, time_zone: APPSENDING.zone });
const LIMIT_WORDS: { [key: string]: [string, string] } = {
  inv: ["inv", "invitations"],
  msg: ["msg", "messages"],
  inm: ["inm", "paid messages"],
  out: ["mail", "emails"]
};

export function Rules({ K, s }: { K: App; s: Seq }) {
  return <Schedule key={s.id} K={K} s={s} />;
}

function Line({ name, children, say, now }: { name: string; children: ReactNode; say?: string; now?: string }) {
  return (
    <div className="sqr-row" data-say={say && `sequences:${say}`} data-say-line={now}>
      <span>{name}</span>
      <span className="sqr-val">{children}</span>
    </div>
  );
}

/** a whole number of 1 or more, or nothing */
function Count({
  label,
  value,
  most,
  none,
  unit,
  onChange
}: {
  label: string;
  value: number | null;
  most: number;
  none: string;
  unit?: string;
  onChange: (n: number | null) => void;
}) {
  return (
    <span className="sqr-count">
      <Button
        kind="icon"
        small
        icon="minus"
        label={`Less: ${label}`}
        isDisabled={value === null}
        onClick={() => onChange(value && value > 1 ? value - 1 : null)}
      />
      <input
        aria-label={label}
        inputMode="numeric"
        placeholder={none}
        value={value ?? ""}
        onChange={e => {
          const n = Number(e.target.value.replace(/\D/g, ""));
          onChange(n ? Math.min(most, n) : null);
        }}
      />
      <Button
        kind="icon"
        small
        icon="plus"
        label={`More: ${label}`}
        onClick={() => onChange(Math.min(most, (value ?? 0) + 1))}
      />
      {unit ? <em>{unit}</em> : null}
    </span>
  );
}

function Schedule({ K, s }: { K: App; s: Seq }) {
  const [typed, setTyped] = useState<Draft | null>(null),
    [presets, setPresets] = useState<HTMLElement | null>(null),
    [zones, setZones] = useState<HTMLElement | null>(null),
    team = teamHours(),
    saved = draftOf(s, team),
    d = typed ?? saved,
    edit = !!typed,
    put = (to: Partial<Draft>) => setTyped({ ...d, ...to }),
    now = new Date(),
    w = windowFor(d, s, team),
    spans = d.week ?? spansOf(w),
    who = SEQ.sender(K, s),
    mine = s.owner == null || who.n === SEQ.me(K).n;

  /* the people with a message still to get, as the queue and the list count them */
  const people = waitingHere(K, s, w.zone),
    due = people.map(x => ({ id: x.id, step: x.at, due: x.due })),
    waiting = { people: due.length, day: due.map(x => x.due).sort()[0] ?? null };
  const asked = { seq: s.id, schedule: scheduleFrom(d, s, team), ask: d.ask },
    held = useHeld(asked, () => holdsOfPage(s, people, d.skipDays)),
    /* a sequence that does not run sends nothing, and one whose holds are not known shows no days */
    stopped =
      s.state !== "active" ? (s.state === "paused" ? "Paused: nothing leaves" : "Not started: nothing leaves") : "",
    quiet = stopped || held.wait,
    reading = !stopped && !neverSends(w) && held.reading,
    ahead = aheadHere(s, quiet ? [] : people, { window: w, perDay: d.perDay, newPerDay: d.newPerDay }, held.holds);
  const first = Object.keys(ahead.days)[0],
    holding = quiet ? [] : due.flatMap(p => held.holds.filter(h => h.person === p.id && h.step === p.step && !h.skip));
  const lines = typed ? changes(s, saved, typed, team, { now, waiting, from: mine ? null : who.n }) : [];
  const many = first ? ahead.days[first].first.length + ahead.days[first].follow.length : 0;
  const said = neverSends(w)
    ? "No sending hours: nothing is sent"
    : quiet
      ? quiet
      : first
        ? `Next: ${momentText(nextFrom(first, now, w), now, w.zone)}, ${many} ${many === 1 ? "person" : "people"}`
        : holding.length
          ? "Nothing to send"
          : "Nobody is waiting";
  const person = (id: string) => people.find(x => x.id === id)?.p.short ?? "Someone",
    stepWord = (i: number) => `Step ${i + 1}, ${SEQ.CH[s.steps[i].ch].word}`,
    dayOff = (day: string, off: boolean) =>
      put({ daysOff: off ? [...new Set([...d.daysOff, day])].sort() : d.daysOff.filter(x => x !== day) });

  const save = () => {
    SEQ.setSending(K, scheduleFrom(d, s, team), rulesOf(d, s));
    setTyped(null);
  };
  /* "Ask me before each send" is nobody's to turn on in a campaign, which asks nobody */
  const asks = !SEQ.campaigns() || SEQ.rule(s, 3);

  return (
    <div className={`sq-rules sqr ${edit ? "edit" : ""}`} data-sq-rules="">
      <section className="sqr-when">
        <header>
          <h3 data-say="sequences:hours">Sending hours</h3>
          <span className="sqr-said" data-sq-said="" data-say="sequences:nothing">
            {reading ? <WaitingWord label={said} width={180} /> : said}
          </span>
          {edit ? (
            <>
              <PresetButton onClick={setPresets} />
              <Button
                small
                icon="globe"
                label={d.zone}
                aria-label={`Time zone, ${d.zone}`}
                aria-haspopup="dialog"
                data-sq-zone=""
                onClick={e => setZones(e.currentTarget)}
              />
              <Button small label="Cancel" data-sq-cancel="" onClick={() => setTyped(null)} />
              <Button small kind="dark" label="Save" data-sq-save="" isDisabled={!lines.length} onClick={save} />
            </>
          ) : (
            <>
              <span className="sqr-zone" data-say="sequences:zone">
                {d.zone}
              </span>
              <Button small icon="pencil" label="Edit" data-sq-edit="" onClick={() => setTyped(saved)} />
            </>
          )}
        </header>
        <Days week={spans} own={w} said={said} onChange={edit ? week => put({ week }) : undefined} />
        <Weeks
          ahead={ahead}
          quiet={quiet}
          reading={reading}
          held={holding}
          window={w}
          now={now}
          name={person}
          stepWord={stepWord}
          daysOff={d.daysOff}
          onDayOff={dayOff}
        />
      </section>

      <div className="sqr-side">
        <section>
          <h3 data-say="sequences:pace">Pace</h3>
          <Line name="Messages a day" say="perday">
            {edit ? (
              <Count
                label="Messages a day"
                value={d.perDay}
                most={1000}
                none="No limit"
                onChange={perDay => put({ perDay })}
              />
            ) : (
              (d.perDay ?? "No limit")
            )}
          </Line>
          <Line name="New people a day" say="newperday">
            {edit ? (
              <Count
                label="New people a day"
                value={d.newPerDay}
                most={1000}
                none="No limit"
                onChange={newPerDay => put({ newPerDay })}
              />
            ) : (
              (d.newPerDay ?? "No limit")
            )}
          </Line>
        </section>
        <section>
          <h3 data-say="sequences:whom">People</h3>
          <Line name="Skip if contacted in the last" say="skip">
            {edit ? (
              <Count
                label="Skip if contacted in the last, days"
                value={d.skipDays}
                most={730}
                none="Off"
                unit="days"
                onChange={skipDays => put({ skipDays })}
              />
            ) : d.skipDays ? (
              `${d.skipDays} days`
            ) : (
              "Off"
            )}
          </Line>
          <Line name="Stop when the person answers" say="stop">
            Always
          </Line>
          {asks ? (
            <Line
              name="Ask me before each send"
              say="ask"
              now={SEQ.dryRuns() ? "Off: each send waits in dry run" : undefined}
            >
              {edit ? (
                <Switch
                  label="Ask me before each send"
                  isLabelHidden
                  size="sm"
                  value={d.ask}
                  onChange={ask => put({ ask })}
                  data-sq-ask=""
                />
              ) : d.ask ? (
                "Yes"
              ) : (
                "No"
              )}
            </Line>
          ) : null}
        </section>
        <Accounts K={K} s={s} campaignNote={campaignNote(d, w)} />
        {lines.length ? (
          <section aria-live="polite">
            <h3 data-say="sequences:changes">What Save changes</h3>
            <ul className="sqr-changes" data-sq-changes="">
              {lines.map(x => (
                <li key={x}>{x}</li>
              ))}
            </ul>
          </section>
        ) : null}
      </div>

      {presets ? (
        <Menu
          by={presets}
          label="Presets"
          onClose={() => setPresets(null)}
          items={[
            { label: "Weekdays only", run: () => put(weekdaysOnly(d)) },
            ...PRESETS.map(p => ({ label: p.name, run: () => put({ week: p.week }) })),
            { label: "The team's hours", apart: true, run: () => put({ week: null, zone: team.time_zone }) }
          ]}
        />
      ) : null}
      {zones ? (
        <Choose
          by={zones}
          label="Time zone"
          options={Intl.supportedValuesOf("timeZone").map(id => ({ id, label: id.replaceAll("_", " ") }))}
          chosen={[d.zone]}
          onChange={([zone]) => put({ zone })}
          onClose={() => setZones(null)}
        />
      ) : null}
    </div>
  );
}

/** what the messaging service's own campaigns cannot be told */
function campaignNote(d: Draft, w: ReturnType<typeof windowFor>) {
  if (!SEQ.campaigns()) return "";
  const said = [
    w.own && !evenHours(w) ? `takes the same hours every day, so it sends in the team's hours` : "",
    d.perDay || d.newPerDay ? "does not keep this sequence's daily limits" : ""
  ].filter(Boolean);
  return said.length ? `${APPSERVICE.messaging} ${said.join(" and ")}.` : "";
}

function Accounts({ K, s, campaignNote }: { K: App; s: Seq; campaignNote: string }) {
  const from = [...new Set(s.steps.map(x => SEQ.CH[x.ch].from))],
    who = SEQ.sender(K, s),
    { queue } = useQueue(K),
    used = figuresOf(SEQ.Q.D, APPSENDING.zone).used;
  return (
    <section>
      <h3 className="sqr-from" data-say="sequences:from">
        Sends from
        <Button kind="quiet" icon="plug" label="Connections" data-go="o01-connections" />
      </h3>
      {from.map(f => {
        const a = SEQ.account(f),
          on = a.is === "on" || a.is === "sample",
          chs = [...new Set(s.steps.filter(x => SEQ.CH[x.ch].from === f).map(x => x.ch))],
          /* what is left today, only where the server said the limits */
          left = queue
            ? chs.map(ch => {
                const [key, word] = LIMIT_WORDS[ch] ?? [ch, ch],
                  of = queue.limits[key] ?? Object.entries(LIMITS).find(([k]) => k === key)?.[1] ?? 0;
                return `${Math.max(0, of - (used[key] ?? 0))} ${word}`;
              })
            : [];
        return (
          <div
            key={f}
            className="sqr-acc"
            data-say="sequences:account"
            data-say-line={left.length ? `${left.join(", ")} left today` : undefined}
          >
            <Ci ch={chs[0]} />
            <span>
              <b>{a.name}</b>
              <small>{who.n}</small>
            </span>
            <span className="sqr-state">
              <b className={on ? "" : "w"}>
                {!who.me
                  ? SEQ.locked(s)
                    ? "Their account only"
                    : "Yours once you change it"
                  : a.is === "sample"
                    ? "Sample account"
                    : on
                      ? "Signed in"
                      : a.is === "off"
                        ? "Not connected"
                        : "State not known"}
              </b>
              {left.length ? <small>{left.join(", ")} left today</small> : null}
            </span>
          </div>
        );
      })}
      {campaignNote ? <p className="sqr-note">{campaignNote}</p> : null}
    </section>
  );
}
