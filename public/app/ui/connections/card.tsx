/* One service on its card: its logo, name and state, the one line of what it brings, what one needs (once connected: how it
   stands) and the one thing to do next, which opens the connector's own window. What a part of the app needs no card: a line. */
import { Badge } from "@astryxdesign/core/Badge";
import { Banner } from "@astryxdesign/core/Banner";
import type { MouseEvent, ReactNode } from "react";
import { Button } from "@astryxdesign/core/Button";
import { Icon } from "../../_kit/react/kit.tsx";
import { copySaid } from "../crm-copy-state.ts";
import { CopyLine } from "../held.tsx";
import { readAnew, SETUP_URL } from "../read-ahead.ts";
import { type Card, CONN } from "../screen-connections.ts";
import { ServiceMark } from "../service-mark.tsx";
import "../say/index.ts";
import { PARTS } from "../connector-row.ts";
import { aboutService, type About } from "./about.ts";
import { Own } from "../settings/own.tsx";
import { connect, leave, stopUsing, tryAgain } from "./run.ts";

const { N, COPY } = CONN;

/** The way out of a service that does not work: a click says what comes back, a second one does it. */
function Leave({ c }: { c: Card }) {
  const words = CONN.choices().leave(c.kind),
    asked = N.leaving?.kind === c.kind ? N.leaving : null;
  if (!words) return null;
  if (!asked)
    return (
      <Button size="sm" variant="ghost" label="Stop using it" onClick={() => leave(c.kind)} data-cx-leave={c.kind} />
    );
  return (
    <div className="o01cx-key">
      <small>{words}</small>
      <Button
        size="sm"
        variant="secondary"
        label="Stop using it"
        onClick={() => stopUsing(c.kind)}
        data-cx-leave-yes={c.kind}
      />
      <Button size="sm" variant="ghost" label="Keep it" onClick={() => leave(null)} data-cx-stay="" />
      {asked.problem ? (
        <p role="alert" className="o01cx-no">
          {asked.problem}
        </p>
      ) : null}
    </div>
  );
}

/** the logo of the service in use, or the icon of the part */
export const Mark = ({ logo, icon, size = 22 }: { logo?: Card["logo"]; icon: string; size?: number }) => (
  <span className="st-lg" style={{ "--s": `${size}px` }} aria-hidden="true">
    {logo?.paths?.length ? <ServiceMark {...logo} size={size} /> : <Icon name={icon} size={Math.round(size * 0.82)} />}
  </span>
);

/** These work from the first day, with nothing to connect. */
export const builtIn = (c: Card) =>
  c.state === "connected" &&
  ["file-reading/builtin", "company-logos/site", "sign-in/local", "scheduled-jobs/timer"].includes(CONN.keyOf(c));

/** a stand-in of the sample, or "off": no service a person connects */
export const standIn = (c: Card) =>
  !c.account /* one that reached an account is a connection, whatever its folder is */ &&
  (!!aboutService(c.kind, c.name)?.placeholder ||
    !!CONN.choices()
      .of(c.kind)
      ?.options.find(o => o.name === c.name)?.idle);

const PILL: { [tone: string]: string } = { success: "g", warning: "o", error: "r", neutral: "n" };
/** what the card that explains a state is called */
const SAID: { [word: string]: string } = {
  Connected: "connected",
  "Not connected": "off",
  "Waiting for its key": "waiting",
  "Key refused": "failed",
  Failed: "failed"
};
const State = ({ tone, word }: { tone: "success" | "warning" | "error" | "neutral"; word: string }) => (
  <span className="st-state" data-say={SAID[word] ? `connections:${SAID[word]}` : undefined}>
    <Badge className={`st-pl ${PILL[tone]}`} variant={tone} label={word} />
  </span>
);

const Fact = (props: { icon: string; children: ReactNode; className?: string; title?: string }) => (
  <li className={props.className} title={props.title}>
    <Icon name={props.icon} size={13} />
    <span>{props.children}</span>
  </li>
);

/** before it is connected: what one needs, what it reads or writes, what it costs */
const Needs = ({ about }: { about?: About }) =>
  about ? (
    <ul className="st-facts">
      {about.need ? <Fact icon="key-round">{about.need}</Fact> : null}
      {about.does ? <Fact icon="arrow-left-right">{about.does}</Fact> : null}
      {about.price ? <Fact icon="coins">{about.price}</Fact> : null}
    </ul>
  ) : null;

/** once connected: the account it reached, the group it copies, the permission it lacks, the last test */
function Living({ c, r }: { c: Card; r: ReturnType<typeof CONN.rowOf> }) {
  const [lacks, ...more] = r.lacks,
    demo = CONN.OFFLINE ? aboutService(c.kind, c.name)?.demo : undefined;
  return (
    <ul className="st-facts">
      {demo?.map(line => (
        <Fact key={line} icon="circle-check">
          {line}
        </Fact>
      ))}
      {lacks ? (
        <Fact icon="lock" className="o01cx-who">
          Missing <code>{lacks}</code>
          {more.length ? ` and ${more.length} more` : ""}
        </Fact>
      ) : r.who ? (
        <Fact icon="user-round" className="o01cx-who" title={r.who}>
          {r.who}
        </Fact>
      ) : null}
      {r.group ? (
        <Fact icon="users-round" className="o01cx-who">
          {r.group}
        </Fact>
      ) : null}
      {r.testAccount ? <Fact icon="flask-conical">Test account</Fact> : null}
      {c.testedAt && !demo ? <Fact icon="clock">Tested {CONN.when(c.testedAt)}</Fact> : null}
      {r.fixed ? <Fact icon="server">Set on the server</Fact> : null}
    </ul>
  );
}

const press = (c: Card, tries: boolean) => (tries ? tryAgain(c) : connect(c));

/** the one button of the connector in use */
function Act({ c, r, quiet }: { c: Card; r: ReturnType<typeof CONN.rowOf>; quiet?: boolean }) {
  if (!r.action) return null;
  const k = CONN.keyOf(c);
  return (
    <Button
      size="sm"
      variant={r.main ? (quiet ? "secondary" : "primary") : "secondary"}
      label={r.label}
      isDisabled={r.tries && !!N.busy[k]} /* the page tests by itself as it opens: the window opens meanwhile */
      onClick={() => void press(c, r.tries)}
      data-cx-open={r.tries ? undefined : k}
      data-cx-try={r.tries ? k : undefined}
    >
      {r.action === "Change" ? "Open" : r.action}
    </Button>
  );
}

/** what the row says beyond its state, and what it offers about it */
function Says({ c, r }: { c: Card; r: ReturnType<typeof CONN.rowOf> }) {
  const k = CONN.keyOf(c),
    says = [r.why, CONN.refusedCopy(c), N.says[k]].filter(Boolean);
  return says.map(t => (
    <p key={t} role="status" className="st-why">
      {t}
    </p>
  ));
}

/** the whole card takes the click; its button takes the keyboard */
const open = (e: MouseEvent, run: () => unknown) => {
  if (e.target instanceof Element && e.target.closest("button, a, input, [data-cx-copy]")) return;
  run();
};

/** A connector of the settings, as it is now. */
export function Service({ c, tag, quiet }: { c: Card; tag: string; quiet?: boolean }) {
  const again = () => {
    COPY.leave(); /* asked about again at the next draw */
    void readAnew(SETUP_URL); /* Home draws what was read last while it asks */
    CONN.redraw();
  };
  const r = CONN.rowOf(c),
    k = CONN.keyOf(c),
    about = r.by ? aboutService(c.kind, c.name) : undefined,
    copy = CONN.copyOf(c),
    works = c.state === "connected",
    busy = !!N.busy[k],
    name = r.by || r.name;
  return (
    // oxlint-disable-next-line jsx-a11y/click-events-have-key-events -- the button in the card does the same by key
    <article
      className="st-cd"
      data-cx-tile={k}
      data-state={c.state}
      data-kind={c.kind}
      data-open={r.action ? "" : undefined}
      aria-label={`${r.name}: ${busy ? "Testing" : r.state}`}
      onClick={e => open(e, () => r.action && void press(c, r.tries))}
    >
      <header>
        <Mark logo={r.by ? (c.logo ?? about?.logo) : undefined} icon={r.icon} />
        <b>{name}</b>
        {about?.first ? (
          <span className="st-first" data-say="connections:preferred">
            Preferred
          </span>
        ) : null}
        <State tone={busy ? "neutral" : r.tone} word={busy ? "Testing" : r.state} />
      </header>
      <p className="st-says">{about?.brings ?? r.does}</p>
      {works ? <Living c={c} r={r} /> : <Needs about={about} />}
      <Says c={c} r={r} />
      {c.kind === "messaging" ? <Own /> : null}
      {copy ? (
        <div data-cx-copy="">
          <CopyLine
            said={copySaid(copy, !!N.me?.admin, {
              start: () => void COPY.start(),
              again: COPY.again,
              change: () => void connect(c)
            })}
            done={again}
            place="[data-cx-copy]"
          />
        </div>
      ) : null}
      <footer>
        <span className="st-tag">{tag}</span>
        {r.broken ? <Leave c={c} /> : null}
        <Act c={c} r={r} quiet={quiet} />
      </footer>
    </article>
  );
}

/** Another service of the same part, which its window tests before it takes the place of the one in use. */
export function Offer({
  c,
  tag,
  name,
  label,
  logo
}: {
  c: Card;
  tag: string;
  name: string;
  label: string;
  logo?: Card["logo"];
}) {
  const about = aboutService(c.kind, name),
    start = () => void connect(c, name);
  return (
    // oxlint-disable-next-line jsx-a11y/click-events-have-key-events -- the button in the card does the same by key
    <article
      className="st-cd"
      data-cx-offer={`${c.kind}/${name}`}
      data-kind={c.kind}
      data-open=""
      onClick={e => open(e, start)}
    >
      <header>
        <Mark logo={logo ?? about?.logo} icon={PARTS[c.kind]?.[0] ?? "plug"} />
        <b>{label}</b>
        {about?.first ? (
          <span className="st-first" data-say="connections:preferred">
            Preferred
          </span>
        ) : null}
        <State tone="neutral" word="Not connected" />
      </header>
      <p className="st-says">{about?.brings ?? CONN.rowOf(c).does}</p>
      <Needs about={about} />
      <footer>
        <span className="st-tag">{tag}</span>
        <Button size="sm" variant="secondary" label={`Connect ${label}`} onClick={start}>
          Connect
        </Button>
      </footer>
    </article>
  );
}

/** The head of a group whose part runs on a stand-in: what it runs on, in a few words. */
export function Stand({ c, tag }: { c: Card; tag: string }) {
  const r = CONN.rowOf(c),
    k = CONN.keyOf(c);
  return (
    <section className="st-stand" data-cx-tile={k} data-state={c.state} aria-label={`${r.name}: ${r.state}`}>
      <span className="st-tag">{tag}</span>
      {/* a part switched off is as unconnected as the others beside it */}
      <span>
        {r.state === "Sample data"
          ? "Sample data until one is connected"
          : c.state === "switched off"
            ? "Not connected"
            : r.state}
      </span>
      <Says c={c} r={r} />
      {c.kind === "messaging" ? <Own /> : null}
      {r.action ? (
        <Button size="sm" variant="secondary" label={r.label} onClick={() => void press(c, r.tries)} data-cx-open={k}>
          {r.action}
        </Button>
      ) : null}
    </section>
  );
}

/** A part that comes with the app: one quiet line. */
export function Line({ c }: { c: Card }) {
  const r = CONN.rowOf(c),
    k = CONN.keyOf(c),
    about = aboutService(c.kind, c.name);
  return (
    <section className="st-part" data-cx-tile={k} data-state={c.state} aria-label={`${r.name}: ${r.state}`}>
      <Icon name={r.icon} size={16} />
      <b>{r.name}</b>
      <span className="st-part-says">
        {about && !about.placeholder ? about.brings : r.does}
        <Says c={c} r={r} />
      </span>
      <State tone={r.tone} word={builtIn(c) ? "On" : r.state} />
      <span className="st-part-do">
        {r.fixed ? <small>Set on the server</small> : null}
        <Act c={c} r={r} quiet />
      </span>
    </section>
  );
}

/** a read that failed, with the button that asks again */
export const Failed = ({
  title,
  again,
  ...rest
}: {
  title: string;
  again?: () => void;
  "data-cx-me-again"?: string;
}) => (
  <Banner
    status="error"
    title={title}
    endContent={again ? <Button size="sm" variant="secondary" label="Try again" onClick={again} {...rest} /> : null}
  />
);
