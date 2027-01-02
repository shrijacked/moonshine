/* What the parts of the Inbox share: a colleague's face, the sign of a channel, the tag of a meaning, and the messages. */
import { Avatar } from "@astryxdesign/core/Avatar";
import type { App } from "../../../../src/screen-types.ts";
import { hueOf } from "../../_kit/mark.ts";
import { Button } from "../../_kit/react/button.tsx";
import { Sign, type Channel as SignOf, Tag, type Tone } from "../../_kit/react/chip.tsx";
import { Html, Icon } from "../../_kit/react/kit.tsx";
import type { Who } from "../inbox-team.ts";
import { INBOX } from "../screen-inbox.ts";
import type { Thread } from "./types.ts";
import "../say/index.ts";

export type Of = { K: App; t: Thread };

const SIGN: { [ch: string]: SignOf } = { li: "li", rec: "inm", ol: "out", web: "web", job: "job" };
/** the sign of a channel, small; named as the settings name the service */
export const ChannelSign = ({ ch }: { ch: string }) => (
  <Sign of={SIGN[ch] ?? "li"} small said={INBOX.CH[ch]?.name} word={`inbox:ch-${ch}`} />
);
export const Mate = ({ K, who, size }: { K: App; who: Who | null | undefined; size: 20 | 24 | 28 }) => (
  <Avatar
    name={INBOX.isMe(who) ? INBOX.myName(K) : INBOX.nameOf(K, who)}
    size={size}
    tooltip={false}
    className={INBOX.isMe(who) ? "ms-me" : ""}
    data-hue={INBOX.isMe(who) ? undefined : hueOf(INBOX.nameOf(K, who))}
  />
);
const TONES: { [meaning: string]: Tone } = {
  Interested: "good",
  "Open later": "orange",
  Applied: "blue",
  "Not interested": "grey"
};
/** the explained word of each reading of a reply */
const WORD: { [said: string]: string } = {
  Interested: "interested",
  "Open later": "later",
  "Has a condition": "constraint",
  "Suggests someone else": "referral",
  "Already in a process elsewhere": "elsewhere",
  "Wrong person": "wrong-person",
  "Not interested": "declined",
  "Asked not to be contacted": "opt-out",
  "Automatic reply": "automatic",
  Applied: "applied"
};
export const Meaning = ({ said }: { said: string }) =>
  said ? (
    <span data-ib-means="" data-say={WORD[said] && `inbox:${WORD[said]}`}>
      <Tag tone={TONES[said] ?? (said === "Has a condition" ? "blue" : "grey")}>{said}</Tag>
    </span>
  ) : null;

const fileOpened = (K: App) => K.toast("The CV comes with a connected account: this one is a sample");
const File = ({ K, file }: { K: App; file: string[] }) => (
  <div className="ib-file" data-ib-file="">
    <Button label={file[0]} icon="file-text" onClick={() => fileOpened(K)} data-tip={file[1]} className="ib-fi" />
  </div>
);

type Line = {
  by: "them" | "me" | "colleague";
  who: Who | null | undefined;
  name: string;
  to: string;
  at: string;
  text: string;
  note?: string;
  file?: string[];
  via?: string;
  lang?: string;
  dry?: boolean;
};
const sideOf = (who: Who | null | undefined, them: boolean) => (them ? "them" : INBOX.isMe(who) ? "me" : "colleague");

/** every message of a conversation, and after them what was written here in a dry run */
function linesOf({ K, t }: Of): (Line | { day: string })[] {
  const p = K.P[t.p],
    name = (who: Who | null | undefined) => (INBOX.isMe(who) ? "You" : INBOX.nameOf(K, who));
  const out: (Line | { day: string })[] = t.msgs.map((m, i) => {
    if (m.day) return { day: m.day };
    const them = m.by === "them";
    return {
      by: sideOf(m.by, them),
      who: them ? null : m.by,
      name: them ? p.short : name(m.by),
      to: INBOX.toOf(K, t, i),
      at: m.at || "",
      text: m.t || "",
      note: m.note,
      file: m.file,
      via: INBOX.viaOf(t, i)?.name,
      lang: m.tr ? t.lang : undefined
    };
  });
  let day = t.msgs.findLast(m => m.day)?.day ?? "";
  for (const r of INBOX.entry(t).replies || []) {
    const who = r.by ?? 0,
      on = INBOX.writtenOn(r);
    if (on !== day) out.push({ day: on });
    day = on;
    out.push({
      by: sideOf(who, false),
      who,
      name: name(who),
      to: K.first(p),
      at: "",
      text: r.t,
      note: INBOX.isMe(who) ? INBOX.dry(r.ch || t.ch) : "Not sent: dry run.",
      dry: true
    });
  }
  return out;
}

const Note = ({ text, dry }: { text: string; dry?: boolean }) => (
  <small className="ib-note" data-ib-undelivered={dry ? undefined : ""}>
    <Icon name={dry ? "shield-check" : "circle-alert"} size={12} /> {text}
  </small>
);
const Translated = ({ lang }: { lang: string }) => (
  <small className="ib-tr">
    <Icon name="languages" size={12} /> Written in {lang}, shown in English
  </small>
);

/** a bubble, theirs at the left with their face, ours at the right */
const Bubble = ({ K, t, m }: Of & { m: Line }) => (
  <div className={`ib-mg ${m.by === "them" ? "" : "mine"}`} data-ib-by={m.by} data-ib-dry={m.dry ? "" : undefined}>
    {m.by === "them" ? <Html html={K.av(K.P[t.p], 28)} /> : null}
    <div>
      <p className="ib-bub">{m.text}</p>
      {m.file ? <File K={K} file={m.file} /> : null}
      <small className="ib-at" data-say="inbox:sent">
        {m.by === "them" ? "" : `${m.name}${m.at ? ", " : ""}`}
        {m.at}
        {m.via ? ` · ${m.via}` : ""}
      </small>
      {m.lang ? <Translated lang={m.lang} /> : null}
      {m.note ? <Note text={m.note} dry={m.dry} /> : null}
    </div>
  </div>
);
/** an e-mail or a form, as a card with who it is from and to */
const Mail = ({ K, t, m }: Of & { m: Line }) => (
  <article className={m.by === "them" ? "" : "mine"} data-ib-by={m.by} data-ib-dry={m.dry ? "" : undefined}>
    <header>
      {m.by === "them" ? <Html html={K.av(K.P[t.p], 28)} /> : <Mate K={K} who={m.who} size={28} />}
      <span>
        <b className="ib-from">{m.name}</b>
        <small className="ib-to">
          to {m.to}
          {m.via ? ` · ${m.via}` : ""}
        </small>
      </span>
      <ChannelSign ch={t.ch} />
      <time className="ib-to">{m.at}</time>
    </header>
    <p className="ib-txt">{m.text}</p>
    {m.lang ? <Translated lang={m.lang} /> : null}
    {m.note ? <Note text={m.note} dry={m.dry} /> : null}
    {m.file ? <File K={K} file={m.file} /> : null}
  </article>
);

export const mailish = (ch: string) => ch === "ol" || ch === "web" || ch === "job";
export function Letters({ K, t }: Of) {
  const mail = mailish(t.ch),
    One = mail ? Mail : Bubble;
  return (
    <div className={`ib-letters ${mail ? "mail" : "chat"}`}>
      {linesOf({ K, t }).map((m, i) =>
        "day" in m ? (
          // oxlint-disable-next-line react/no-array-index-key -- a line is known by its place
          <div key={i} className="ib-day" data-say="inbox:msgday">
            {m.day}
          </div>
        ) : (
          // oxlint-disable-next-line react/no-array-index-key -- none is ever taken away
          <One key={i} K={K} t={t} m={m} />
        )
      )}
    </div>
  );
}
