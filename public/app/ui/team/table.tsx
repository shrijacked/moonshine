/* The members as the shared table: what each one sends, gets back and holds, with the sums at the foot and the week's totals over
   it. The cards of members.tsx are its other layout. */
import "../say/index.ts";
import "../needs/needs.css";
import type { App } from "../../../../src/screen-types.ts";
import { APP } from "../../_kit/app.ts";
import { Hit } from "../../_kit/react/button.tsx";
import { Face } from "../../_kit/react/kit.tsx";
import { CREW, type MemberRow } from "../screen-team.ts";
import { type Col, type Model, tableModel } from "../table/model.ts";
import { BigTable } from "../table/table.tsx";
import { accountsOf } from "./edits.ts";
import { GreyMember, Invited, Member } from "./members.tsx";
import { WaitingWord } from "../waiting.tsx";
import { AccountMark, Sample } from "./parts.tsx";

/** the members of the drawing at hand: the table reads them at each look */
let rows: MemberRow[] = [];
/* the head of the first column; no role: a role comes from the settings */
const GROUP = "Name";
const NEEDS_ATTENTION = "Needs attention",
  FINE = "All fine";
const state = (m: MemberRow) => (CREW.accBad(m) ? NEEDS_ATTENTION : FINE);

function columns(): Col<MemberRow>[] {
  const col = (
    id: string,
    l: string,
    w: number,
    icon: string,
    more: Omit<Col<MemberRow>, "id" | "g" | "l" | "w" | "icon">
  ): Col<MemberRow> => ({
    id,
    g: GROUP,
    l,
    w,
    icon,
    /* its head opens its word of say/team.ts */
    say: `team:${id === "needs" || id === "accounts" ? id : `col-${id}`}`,
    ...more
  });
  return [
    col("role", "Role", 96, "user-round", { t: "enum", kind: "one", group: true, v: m => m.role }),
    col("needs", "Needs", 160, "briefcase", { t: "list", grow: true, v: m => m.needs.map(n => n.need) }),
    col("accounts", "Accounts", 112, "plug", { t: "list", v: m => accountsOf(m).map(a => a.name) }),
    col("state", "State", 130, "triangle-alert", {
      t: "enum",
      kind: "one",
      group: true,
      opts: [NEEDS_ATTENTION, FINE],
      v: state
    }),
    col("sends", "Sends", 80, "send", { t: "num", v: m => m.sends }),
    col("replies", "Replies", 84, "reply", { t: "num", v: m => m.b.rep || 0 }),
    col("interviews", "Interviews", 104, "calendar", { t: "num", v: m => m.b.int }),
    col("last", "Last active", 112, "clock", { t: "text", v: m => m.last })
  ];
}

const view = (id: string, name: string, ic: string, f: { c: string; op: string; v: string[] }[]) => ({
  id,
  name,
  ic,
  say: `team:view-${id}`,
  /* a member of the server has no day of last activity */
  st: {
    f,
    sort: [],
    group: null,
    hide: CREW.signedIn() ? ["state", "last"] : ["state"],
    /* only the sends add up: a need two members share would count its replies twice, the line above counts it once */
    calc: { sends: "sum" }
  }
});
let made: Model<MemberRow> | undefined;
const table = () =>
  (made ??= tableModel<MemberRow>({
    id: "members",
    title: "Members",
    file: "app-members",
    noun: ["member", "members"],
    findIn: "Search the members",
    cells: true,
    layouts: "table",
    name: {
      l: GROUP,
      g: GROUP,
      w: 200,
      say: "team:col-name",
      v: m => m.b.n,
      q: m => [m.b.n, m.b.email, m.role].join(" ")
    },
    cols: columns,
    rows: () => rows,
    key: m => m.d.id,
    views: [
      view("all", "All members", "users", []),
      view("attention", NEEDS_ATTENTION, "triangle-alert", [{ c: "state", op: "in", v: [NEEDS_ATTENTION] }])
    ],
    open: id => {
      const m = rows.find(r => r.d.id === String(id));
      if (m) CREW.open(m.i);
    },
    say: words => APP.toast(words),
    redraw: () => {
      if (document.body.dataset.cur === "o01-team") APP.redraw();
    }
  }));

const Name = ({ m }: { m: MemberRow }) => (
  // a press beside the name opens the member too; by key, the name's button does the same
  // oxlint-disable-next-line jsx-a11y/no-static-element-interactions, jsx-a11y/click-events-have-key-events
  <span
    className="o01nl-who"
    data-s-mem={m.i}
    data-ta-row={m.d.server ? m.d.id : undefined}
    onClick={e => {
      if (!(e.target instanceof Element && e.target.closest("button"))) CREW.open(m.i);
    }}
  >
    <Face who={{ n: m.b.n, i: m.b.i, me: m.b.me }} size={28} />
    <span>
      <Hit label={m.b.n} className="ms-open" data-tm-name="" data-tip={m.b.n} onClick={() => CREW.open(m.i)} />
      <small>
        {m.b.me ? <span data-tm-you="">you </span> : null}
        {m.d.server ? m.b.email : m.b.ind.join(" · ")}
      </small>
    </span>
  </span>
);

function cell(c: Col<MemberRow>, m: MemberRow) {
  /* one need and how many more, as a person's line says it */
  if (c.id === "needs" && m.needs.length)
    return (
      <span className="st-nl" data-tip={m.needs.map(n => `${n.need}, ${n.client}`).join("; ")}>
        <span>{m.needs[0].need}</span>
        {m.needs.length > 1 ? <small>{`+${m.needs.length - 1}`}</small> : null}
      </span>
    );
  if (c.id === "role")
    return (
      <>
        <span data-ta-rolew="">
          {m.role}
          {m.d.access === "invited" ? <small className="ms-tag">Invited</small> : null}
          {m.d.access === "ended" ? <small className="ms-tag grey">Invitation ended</small> : null}
          {m.d.access !== "invited" && m.d.access !== "ended" && !m.b.active ? (
            <small className="ms-tag grey">Inactive</small>
          ) : null}
        </span>
        {m.last && (m.d.access === "invited" || m.d.access === "ended") ? <small className="z"> {m.last}</small> : null}
      </>
    );
  if (c.id === "accounts") {
    const mine = accountsOf(m).filter(a => a.state === "ok" || a.state === "bad");
    return (
      <span className="st-acs" data-tm-accounts="">
        {mine.length ? (
          mine.map(a => (
            <span key={a.name} data-state={a.state} data-tip={`${a.name}: ${a.detail}`}>
              <AccountMark of={a} size={22} />
            </span>
          ))
        ) : (
          <small className="w">No account</small>
        )}
      </span>
    );
  }
  if (c.id === "interviews" && !m.b.partner && m.b.target)
    return <span className="num">{`${m.b.int} of ${m.b.target}`}</span>;
  if (c.id === "sends" || c.id === "replies" || c.id === "interviews") {
    const n = Number(c.v(m));
    return <span className={`num ${n ? "" : "z"}`}>{n}</span>;
  }
  return undefined;
}

/** what the team did this week, over the lines */
function Totals({ K, ms, wait }: { K: App; ms: MemberRow[]; wait?: boolean }) {
  const f = CREW.figures(K, ms),
    all: [string, string, string][] = [
      ["Sends this week", String(f.sends), "fig-sends"],
      ["Replies", String(f.replies), "fig-replies"],
      ["Interviews this week", f.target ? `${f.interviews} of ${f.target}` : String(f.interviews), "fig-interviews"],
      ["Accounts connected", `${f.seats - f.bad} of ${f.seats}`, "fig-accounts"],
      ["Ruled out now", String(f.out), "fig-out"]
    ];
  return (
    <dl className="st-tot" data-tm-figures="">
      {all.map(([term, n, word]) => (
        <div key={term}>
          <dt data-say={`team:${word}`}>{term}</dt>
          <dd className="num">{wait ? <WaitingWord label={`Counting: ${term}`} width={32} /> : n}</dd>
        </div>
      ))}
      <span className="st-tot-s">
        <Sample />
      </span>
    </dl>
  );
}

export function MembersTable(p: { K: App; ms: MemberRow[]; bar: HTMLElement | null; wait?: boolean }) {
  const { K, ms, bar, wait } = p;
  rows = ms;
  const T = table();
  return (
    <div data-tm-members="">
      <Totals K={K} ms={ms} wait={wait} />
      <BigTable
        K={K}
        T={T}
        bar={bar}
        draw={{ name: m => <Name m={m} />, cell }}
        bulk={null}
        wait={wait}
        soon={<GreyMember />}
        card={m => <Member K={K} m={m} />}
      />
      {CREW.signedIn() ? null : (
        <div className="st-mg">
          <Invited K={K} />
        </div>
      )}
    </div>
  );
}
