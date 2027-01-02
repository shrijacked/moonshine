/* The Cover card of a need or a client: a band in the colour of the client with its logo, the name, three figures and one action. */
import type { ReactNode } from "react";
import { hueOf } from "../../_kit/mark.ts";
import { Hit } from "../../_kit/react/button.tsx";
import { Bar, Spot } from "../waiting.tsx";

/** eight weeks as bars, the newest one in the accent */
export const Weeks = ({ by, height = 26 }: { by: number[]; height?: number }) => {
  const top = Math.max(1, ...by);
  return (
    <span className="o01nl-wk" style={{ "--h": `${height}px` }} aria-hidden="true">
      {by.map((v, i) => (
        <i
          // oxlint-disable-next-line react/no-array-index-key -- the bars are the eight weeks, always in this order
          key={i}
          className={v ? (i === by.length - 1 ? "on" : "") : "z"}
          style={{ height: `${v ? Math.max(14, (v / top) * 100) : 8}%` }}
        />
      ))}
    </span>
  );
};

/** `say`: the explained word of the figure (say/<page>.ts) */
export type Figure = [value: number, name: string, say?: string];

export function Cover(props: {
  name: string;
  sub: string;
  hue: string;
  mark: ReactNode;
  /** beside the logo, at the right: a state chip and the menu */
  chips: ReactNode;
  /** at the end of the name line */
  end?: ReactNode;
  figures: Figure[];
  footer: ReactNode;
  quiet?: boolean;
  open(): void;
  /** what a test or an older screen finds it by */
  hooks?: { [hook: `data-${string}`]: string };
}) {
  return (
    // oxlint-disable-next-line jsx-a11y/click-events-have-key-events -- the keyboard opens the card by its own button
    <article
      className={`o01nl-cv ${props.quiet ? "ps" : ""}`}
      data-hue={hueOf(props.hue)}
      /* an explained part stands over the card's button: a press on it opens the card all the same */
      onClick={e => {
        if (e.target instanceof Element && e.target.closest("[data-say]") && !e.target.closest("button")) props.open();
      }}
      {...props.hooks}
    >
      <Hit label={`Open ${props.name}`} className="o01nl-hit" onClick={props.open} />
      <div className="o01nl-bd">
        <span className="o01nl-mk">{props.mark}</span>
        <span className="o01nl-sp" />
        {props.chips}
      </div>
      <header>
        <span>
          <b title={props.name}>{props.name}</b>
          {/* an empty line keeps its height, so the figures of all cards stand level */}
          <small title={props.sub}>{props.sub || "\u00a0"}</small>
        </span>
        {props.end}
      </header>
      <div className="o01nl-n3">
        {props.figures.map(([v, name, say]) => (
          <span key={name} className={v ? "" : "z"} data-say={say} data-say-title={say ? name : undefined}>
            <b className="num">{v}</b>
            <small>{name}</small>
          </span>
        ))}
      </div>
      <footer>{props.footer}</footer>
    </article>
  );
}

/** the grey shape of the card while the list is read: the card's own boxes, so what comes stands where it stood */
export const GreyCover = () => (
  <article className="o01nl-cv grey">
    <div className="o01nl-bd">
      <span className="o01nl-mk">
        <Spot size={44} />
      </span>
    </div>
    <header>
      <span>
        <b>
          <Bar width="58%" />
        </b>
        <small>
          <Bar width="40%" />
        </small>
      </span>
    </header>
    <div className="o01nl-n3">
      {["70%", "84%", "52%"].map(width => (
        <span key={width}>
          <b>
            <Bar width={20} />
          </b>
          <small>
            <Bar width={width} />
          </small>
        </span>
      ))}
    </div>
    <footer>
      <small>
        <Bar width="45%" />
      </small>
    </footer>
  </article>
);

/** the dashed tile after the last card */
export const NewTile = ({ label, onClick, hooks }: { label: string; onClick(): void; hooks?: object }) => (
  <Hit label={label} className="o01nl-new" onClick={onClick} {...hooks}>
    <span className="o01nl-nt">
      <b aria-hidden="true">+</b>
      <span>{label}</span>
    </span>
  </Hit>
);
