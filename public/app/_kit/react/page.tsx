/* What every React screen is laid out with. The screen's own parts stand between these; nothing here knows what it shows. */
import "./page.css";
import type { ComponentProps, ReactNode } from "react";
import { Heading } from "@astryxdesign/core/Heading";
import { address } from "../app.ts";
import { sampleTag } from "../../ui/sample-tag.ts";
import { Button } from "./button.tsx";
import { Html, Icon } from "./kit.tsx";

/** The head of a screen: the title, a few short facts beside it, the controls at the right (children). `back` is the way up,
    `connections` the button of the services the screen needs, with its warning while one is missing. `count` is the figure
    beside the title, grey, as the phone's bar shows it too (shell/phone-top.ts). */
export const Head = (props: {
  title: ReactNode;
  count?: ReactNode;
  said?: ReactNode;
  back?: { label: string; view: string; arg?: string };
  connections?: { warn?: string; onOpen: () => void };
  className?: string;
  children?: ReactNode;
}) => (
  <header className={`ms-head ${props.className ?? ""}`}>
    <div className="ms-said">
      {props.back ? (
        <a
          className="ms-up"
          href={address(props.back.view, props.back.arg)}
          data-go={props.back.view}
          data-arg={props.back.arg}
        >
          <Icon name="chevron-left" size={13} />
          {props.back.label}
        </a>
      ) : null}
      <Heading level={1}>
        {props.title}
        {props.count == null ? null : (
          <>
            {" "}
            <span className="ms-n">{props.count}</span>
          </>
        )}
      </Heading>
      {sampleTag() ? <Html html={sampleTag()} /> : null}
      {props.said ? <p>{props.said}</p> : null}
    </div>
    {props.children || props.connections ? (
      <div className="ms-bar">
        {props.children}
        {props.connections ? (
          <Button
            kind="quiet"
            icon="plug"
            label="Connections"
            className={`ms-conn ${props.connections.warn ? "warn" : ""}`}
            data-tip={props.connections.warn}
            aria-label={props.connections.warn ? `Connections. ${props.connections.warn}` : undefined}
            data-ms-connections=""
            onClick={props.connections.onOpen}
          />
        ) : null}
      </div>
    ) : null}
  </header>
);

/** A page with nothing to show: why, in a few words, and what to do. `does` is a row of buttons. Under the page's own head, in
    the place of its list, it takes the rest of the page and its title is a heading of the second level. */
export const Blank = ({
  title,
  said,
  does,
  level = 1,
  children,
  className = "",
  ...rest
}: Omit<ComponentProps<"div">, "title"> & { title: ReactNode; said?: ReactNode; does?: ReactNode; level?: 1 | 2 }) => (
  <div className={`ms-screen ${className}`} {...rest}>
    <header className="ms-first">
      <Heading level={level}>{title}</Heading>
      {said ? <p>{said}</p> : null}
      {does ? <div className="ms-ways">{does}</div> : null}
      {children}
    </header>
  </div>
);

/** The heading of a section, a few words beside it and what can be done to it at the end of the line. */
export const Title = ({ children, said, end }: { children: ReactNode; said?: ReactNode; end?: ReactNode }) => (
  <div className="ms-h">
    <Heading level={2}>{children}</Heading>
    {said ? <small>{said}</small> : null}
    {end ? <div className="ms-end">{end}</div> : null}
  </div>
);

/** One figure with its name over it and what it is made of under it; `Figures` holds a few beside each other. */
/** `say`: the explained word of the figure (ui/say/<page>.ts) */
export const Figure = (props: {
  name: string;
  value: ReactNode;
  quiet?: boolean;
  children?: ReactNode;
  say?: string;
}) => (
  <div className="ms-fig" data-say={props.say} data-say-title={props.say ? props.name : undefined}>
    <span>{props.name}</span>
    <b className={`num ${props.quiet ? "z" : ""}`}>{props.value}</b>
    {props.children}
  </div>
);
export const Figures = ({ children }: { children: ReactNode }) => <div className="ms-figs">{children}</div>;

export const plus = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
