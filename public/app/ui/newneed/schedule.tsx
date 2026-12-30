/* Step 5 of a new need: where its search looks and when it runs (schedule.ts). */
import { useEffect } from "react";
import { Badge } from "@astryxdesign/core/Badge";
import { Button } from "@astryxdesign/core/Button";
import { DateInput } from "@astryxdesign/core/DateInput";
import { List, ListItem } from "@astryxdesign/core/List";
import { NumberInput } from "@astryxdesign/core/NumberInput";
import { SegmentedControl, SegmentedControlItem } from "@astryxdesign/core/SegmentedControl";
import { Switch } from "@astryxdesign/core/Switch";
import { TimeInput } from "@astryxdesign/core/TimeInput";
import { createISOTimeString, type ISODateString } from "@astryxdesign/core/utils";
import { ToggleButton } from "@astryxdesign/core/ToggleButton";
import type { ReactNode } from "react";
import { APP } from "../../_kit/app.ts";
import { Title } from "../../_kit/react/page.tsx";
import { many } from "../need/parts.tsx";
import { APPBRAND, APPSENDING, APPSERVICE } from "../words.ts";
import { notReady } from "../not-connected.ts";
import { askedOf } from "../search-asked.ts";
import { O01RUNMAX } from "../screen-search-read.ts";
import { priceOf } from "../searches/cost.ts";
import { onClock } from "../searches/schedule.ts";
import { PSV, psVendor } from "../searches/why.ts";
import { N, recount } from "./counts.ts";
import { Line } from "./parts.tsx";
import { DAYS, MOST_RUNS, UNITS, WEEK, closing, daySaid, ends, hourSaid, runs, untilClosing } from "./schedule.ts";
import { isEmpty } from "./search.ts";
import { S, again, draw, most, quietly, real, set, sources } from "./state.ts";

const Row = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="nn-row">
    <span className="nn-gname">{label}</span>
    {children}
  </div>
);

function Source({ id, name, said, n }: { id: string; name: string; said: string; n: number | null }) {
  const on = S.src.has(id);
  return (
    <div className="nn-line">
      <Switch
        label={name}
        description={said}
        value={on}
        onChange={() => {
          if (on) S.src.delete(id);
          else S.src.add(id);
          again();
        }}
        data-s-src={id}
      />
      {/* the count of a signed-in person's search stands on the search itself */}
      {on && !real() && n != null ? (
        <small>
          <b className="num">{many(n)}</b> match now
        </small>
      ) : null}
    </div>
  );
}
function Choice<V extends string>(props: {
  id: string;
  label: string;
  value: V;
  options: [V, string][];
  pick: (v: V) => void;
}) {
  return (
    <SegmentedControl
      size="sm"
      label={props.label}
      value={props.value}
      onChange={v => {
        const to = props.options.find(([id]) => id === v);
        if (to) props.pick(to[0]);
      }}
    >
      {props.options.map(([v, label]) => (
        <SegmentedControlItem key={v} value={v} label={label} data-s-set={`${props.id}|${v}`} />
      ))}
    </SegmentedControl>
  );
}

function Days() {
  const quick: [string, number[]][] = [
    ["Weekdays", [1, 2, 3, 4, 5]],
    ["Every day", [0, 1, 2, 3, 4, 5, 6]]
  ];
  return (
    <>
      <span className="nn-days">
        {WEEK.map(d => (
          <ToggleButton
            key={d}
            size="sm"
            label={DAYS[d]}
            isPressed={S.days.has(d)}
            onPressedChange={on => {
              if (!on && S.days.size === 1) return APP.toast("Keep at least one day");
              if (on) S.days.add(d);
              else S.days.delete(d);
              again();
            }}
            data-s-day={d}
          >
            {DAYS[d].slice(0, 2)}
          </ToggleButton>
        ))}
      </span>
      {quick.map(([label, days]) => (
        <Button
          key={label}
          size="sm"
          variant="ghost"
          label={label}
          data-s-days={days.join("")}
          onClick={() => set({ days: new Set(days) })}
        />
      ))}
    </>
  );
}

const isDate = (s: string): s is ISODateString => /^\d{4}-\d\d-\d\d$/.test(s);
function When() {
  return (
    <section>
      <Title>When it runs</Title>
      <Row label="First run">
        <Choice
          id="first"
          label="First run"
          value={S.first}
          options={[
            ["now", "Now, when the need is created"],
            ["tomorrow", "Tomorrow at 07:00"]
          ]}
          pick={first => set({ first })}
        />
      </Row>
      <Row label="Then">
        <Switch
          label="Repeat the search"
          description={S.rep ? "New people are marked new on the need" : "It runs once"}
          value={S.rep}
          onChange={rep => set({ rep })}
          data-s-rep=""
        />
      </Row>
      {S.rep ? (
        <>
          <Row label="Every">
            <NumberInput
              size="sm"
              width={84}
              label="Every how many"
              isLabelHidden
              isIntegerOnly
              min={1}
              max={12}
              value={S.n}
              onChange={n => set({ n: Math.min(12, Math.max(1, Math.round(n ?? 1))) })}
              data-s-n=""
            />
            <Choice
              id="unit"
              label="Hours, days, weeks or months"
              value={S.unit}
              options={UNITS.map(u => [u, `${u[0].toUpperCase()}${u.slice(1)}${S.n > 1 ? "s" : ""}`])}
              pick={unit => set({ unit })}
            />
          </Row>
          <Row label="On">{S.unit === "month" ? <span>Day {onClock().getDate()} of the month</span> : <Days />}</Row>
          {S.unit === "hour" ? null : (
            <Row label="At">
              <TimeInput
                size="sm"
                label="The hour it runs"
                isLabelHidden
                hourFormat="24h"
                value={createISOTimeString(S.time) ?? undefined}
                onChange={time => time && set({ time: time.slice(0, 5) })}
                data-s-time=""
              />
              {["07:00", "12:00", "18:00"].map(time => (
                <ToggleButton
                  key={time}
                  size="sm"
                  label={time}
                  isPressed={S.time === time}
                  onPressedChange={() => set({ time })}
                  data-s-tset={time}
                />
              ))}
            </Row>
          )}
          <Row label="Until">
            <Choice
              id="until"
              label="Until"
              value={ends() ? "close" : "never"}
              options={[
                ["close", ["The closing date", closing()].filter(Boolean).join(", ")],
                ["never", "No end"]
              ]}
              pick={until => set(until === "close" ? untilClosing() : { until })}
            />
            {real() && ends() ? (
              <span data-tip={`Typed in ${APPBRAND.name}: the CRM holds no closing date`}>
                <DateInput
                  size="sm"
                  label="The closing date"
                  isLabelHidden
                  value={isDate(S.closes) ? S.closes : undefined}
                  onChange={closes => set({ closes: closes ?? "" })}
                  data-s-closes=""
                />
              </span>
            ) : null}
          </Row>
        </>
      ) : null}
    </section>
  );
}

function Next() {
  const list = runs(),
    more = list.length - 6,
    end = ends() ? closing() : "";
  return (
    <section>
      <Title said={list.length >= MOST_RUNS ? `${MOST_RUNS}+` : list.length}>Next runs</Title>
      <List className="nn-runs">
        {list.slice(0, 6).map((d, i) => (
          <ListItem
            key={d.getTime()}
            data-s-run={i}
            startContent={
              <span className="nn-date">
                <small>{d.toLocaleDateString("en-GB", { month: "short" }).slice(0, 3)}</small>
                <b className="num">{d.getDate()}</b>
              </span>
            }
            label={daySaid(d)}
            description={!i && S.first === "now" ? "Now, when the need is created" : hourSaid(d)}
            endContent={i ? <small>Run {i + 1}</small> : <Badge variant="info" label="First" />}
          />
        ))}
      </List>
      <small>Times are {APPSENDING.place} time.</small>
      {more > 0 ? <small>{end ? `${more} more until ${end}` : "And on, with no end"}</small> : null}
    </section>
  );
}

/** what a run can cost, said before the button that starts one */
function Price() {
  const from = sources(),
    paid = real() && S.srch && !isEmpty(S.srch) && from.length && askedOf(from.join(" and ")) === "people",
    waits = PSV.v == null;
  useEffect(() => {
    if (paid && waits) psVendor().then(v => v != null && draw());
  }, [paid, waits]);
  if (!paid) return null;
  return (
    <section data-s-price="">
      <Title>What it can cost</Title>
      <Row label="Take at most">
        <NumberInput
          size="sm"
          width={96}
          label="The most people one run takes"
          isLabelHidden
          isIntegerOnly
          min={1}
          max={O01RUNMAX}
          value={most()}
          onChange={n => set({ most: Math.min(O01RUNMAX, Math.max(1, Math.round(n ?? 1))) })}
          data-s-most=""
        />
        <span>people a run</span>
      </Row>
      <p>{waits ? "The cost shows when the people search answers." : priceOf(N.busy ? null : N.people, most())}</p>
      {S.rep ? <small>Each repeat takes only new people, and never more than that.</small> : null}
    </section>
  );
}

export function Schedule() {
  useEffect(() => quietly(recount));
  return (
    <div className="nn-two">
      <div className="nn-col">
        <section>
          <Title said="People you already know join the need first">Where {APPBRAND.name} searches</Title>
          <Source id="LinkedIn" name={APPSERVICE.searchHead} said={`Your seat of ${APPSERVICE.search}`} n={N.people} />
          {notReady("crm") ? null : <Source id="CRM" name="CRM" said="The firm's CRM" n={N.crm} />}
          {sources().length ? null : (
            <Line icon="triangle-alert" data-s-nosrc="">
              Pick at least one source
            </Line>
          )}
        </section>
        <When />
        <Price />
      </div>
      <aside className="nn-col">
        <Next />
      </aside>
    </div>
  );
}
