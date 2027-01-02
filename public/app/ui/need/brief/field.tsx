/* One line of the facts: its name, and its value that is typed, picked or dated where it stands. */
import "../../say/index.ts";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { Hit } from "../../../_kit/react/button.tsx";
import { Icon } from "../../../_kit/react/kit.tsx";
import { AppStore } from "../../store.ts";

export const Row = ({
  id,
  icon,
  label,
  children
}: {
  id: string;
  icon: string;
  label: string;
  children: ReactNode;
}) => (
  <div className="nn-pr" data-s-cl={id}>
    <span className="nn-pk" data-say={`need:fact-${id}`} data-say-title={label}>
      <Icon name={icon} size={15} />
      {label}
    </span>
    {children}
  </div>
);

/** a value that is pressed to be changed: what it shows, then the name of what it changes */
export const Value = (props: {
  id: string;
  label: string;
  full: boolean;
  off: boolean;
  onPress: (by: HTMLElement) => void;
  children: ReactNode;
}) =>
  props.off ? (
    <span className={`nn-pv ${props.full ? "full" : ""}`} data-s-ced={props.id}>
      {props.children}
    </span>
  ) : (
    <Hit
      label={props.label}
      className={`nn-pv ${props.full ? "full" : ""}`}
      data-s-ced={props.id}
      onClick={e => props.onPress(e.currentTarget)}
    >
      {props.children}
    </Hit>
  );

/** a typed value: a field when pressed, kept when it is left; Escape gives the old one back */
export function Typed(props: {
  id: string;
  label: string;
  value: string;
  off: boolean;
  onKeep: (typed: string) => void;
  children: ReactNode;
}) {
  const [on, setOn] = useState(false),
    box = useRef<HTMLInputElement>(null),
    kept = useRef({ value: props.value, keep: props.onKeep });
  kept.current = { value: props.value, keep: props.onKeep };
  /* a page that closes while the field is open keeps what it holds */
  useEffect(() => {
    if (!on) return;
    return AppStore?.onLeave(() => {
      const typed = box.current?.value;
      if (typed !== undefined && typed !== kept.current.value) kept.current.keep(typed);
    });
  }, [on]);
  if (on)
    return (
      <input
        className="nn-pv"
        aria-label={props.label}
        defaultValue={props.value}
        ref={box}
        // oxlint-disable-next-line jsx-a11y/no-autofocus -- the field appears because it was pressed
        autoFocus
        data-s-in={props.id}
        onKeyDown={e => {
          e.stopPropagation();
          if (e.key === "Enter") e.currentTarget.blur();
          if (e.key === "Escape") {
            e.currentTarget.value = props.value;
            e.currentTarget.blur();
          }
        }}
        onBlur={e => {
          const typed = e.currentTarget.value;
          setOn(false);
          if (typed !== props.value) props.onKeep(typed);
        }}
      />
    );
  return (
    <Value
      id={props.id}
      label={`${props.label}. Edit`}
      full={!!props.value}
      off={props.off}
      onPress={() => setOn(true)}
    >
      {props.children}
    </Value>
  );
}
