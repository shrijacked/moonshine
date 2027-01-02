/* A field of a person that can be written: the value, or a quiet invitation; a press opens its editor. */
import { useState } from "react";
import { Hit } from "../../../_kit/react/button.tsx";
import { Field } from "./parts.tsx";

export function Editable(props: {
  icon: string;
  name: string;
  /** the word of person.ts that explains this field */
  say?: string;
  /** what the editor starts with */
  value: string;
  invite: string;
  type?: "email" | "tel" | "url" | "month" | "text";
  children?: React.ReactNode;
  save: (to: string) => void;
  /** nothing keeps what would be written here: the value is only shown */
  off?: boolean;
}) {
  const [draft, setDraft] = useState<string | null>(null),
    keep = () => {
      if (draft !== null && draft.trim() !== props.value) props.save(draft.trim());
      setDraft(null);
    };
  return (
    <Field icon={props.icon} name={props.name} say={props.say}>
      {props.off ? (
        props.value ? (
          (props.children ?? props.value)
        ) : null
      ) : draft !== null ? (
        <input
          className="pr-in"
          type={props.type ?? "text"}
          aria-label={props.name}
          // oxlint-disable-next-line jsx-a11y/no-autofocus -- the press on the field asked for it
          autoFocus
          value={draft}
          onChange={e => setDraft(e.target.value)}
          onBlur={keep}
          onKeyDown={e => {
            if (e.key === "Enter") keep();
            else if (e.key === "Escape") setDraft(null);
            else return;
            e.preventDefault();
            e.stopPropagation();
          }}
        />
      ) : (
        <span className="pr-val">
          {props.value ? (props.children ?? props.value) : null}
          <Hit
            label={props.value ? `Change: ${props.name}` : props.invite}
            className={props.value ? "pr-edit" : "pr-invite"}
            data-pr-edit={props.name}
            onClick={() => setDraft(props.value)}
          >
            {props.value ? <i aria-hidden="true">Edit</i> : props.invite}
          </Hit>
        </span>
      )}
    </Field>
  );
}
