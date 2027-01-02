/* The groups of keywords: a person needs one word of each required group; a group that is only offered is one press from being
   required. The groups are held on the keywords field, with their names (values.ts Keyed). */
import { useState } from "react";
import type { App } from "../../../../src/screen-types.ts";
import { Hit } from "../../_kit/react/button.tsx";
import { Icon } from "../../_kit/react/kit.tsx";
import { change } from "./manual.ts";
import type { Keyed } from "./values.ts";

/** the groups as they are now: what was only typed as words is one group for each */
export const groupsIn = (g: Keyed) => g.groups ?? g.inc.map(v => [v]);
const nameOf = (g: Keyed, i: number) => g.labels?.[i] || groupsIn(g)[i]?.[0] || "New group";

export function KeyGroups({ K, g }: { K: App; g: Keyed }) {
  /** the word being changed in place, as "group:word" */
  const [editing, setEditing] = useState<string | null>(null);
  /** every change writes the groups, their names and the words searched together */
  const set = (groups: string[][], labels: (string | null)[], more = g.offered ?? []) =>
    change(K, () => {
      g.groups = groups;
      g.labels = labels;
      g.offered = more;
      g.inc = [...new Set(groups.flat())];
      g.expr = undefined;
    });
  const groups = groupsIn(g),
    labels = groups.map((_, i) => g.labels?.[i] ?? null),
    more = g.offered ?? [],
    /* the group just removed, which Undo puts back where it stood */
    [gone, setGone] = useState<{ words: string[]; label: string | null; at: number } | null>(null),
    without = <T,>(list: T[], i: number) => list.filter((_, n) => n !== i);
  return (
    <div className="sf-groups" data-s-keygroups="">
      {groups.map((words, i) => (
        // oxlint-disable-next-line react/no-array-index-key -- a group is known by its place
        <div key={i} className="sf-group">
          <header>
            <input
              className="sf-name"
              aria-label={`Name of group ${i + 1}`}
              value={labels[i] ?? ""}
              placeholder={words[0] ?? "Name the group"}
              data-kname=""
              onChange={e =>
                set(
                  groups,
                  labels.map((l, n) => (n === i ? e.target.value || null : l))
                )
              }
            />
            <Hit
              label="Make optional"
              className="sf-preset"
              data-kopt=""
              data-tip="Not searched until you pick it under Narrow with"
              isDisabled={!words.length}
              onClick={() =>
                set(without(groups, i), without(labels, i), [...more, { label: nameOf(g, i), words: [...words] }])
              }
            >
              Make optional
            </Hit>
            <Hit
              label={`Remove ${nameOf(g, i)}`}
              className="sf-x"
              data-kdel=""
              onClick={() => {
                setGone({ words: [...words], label: labels[i], at: i });
                set(without(groups, i), without(labels, i));
              }}
            >
              <Icon name="x" size={12} />
            </Hit>
          </header>
          <div className="sf-words">
            {words.map(w =>
              editing === `${i}:${w}` ? (
                <ChangeWord
                  key={w}
                  word={w}
                  keep={v => {
                    setEditing(null);
                    if (v === w) return;
                    set(
                      groups.map((list, n) =>
                        n === i ? [...new Set(list.map(x => (x === w ? v : x)).filter(Boolean))] : list
                      ),
                      labels
                    );
                  }}
                />
              ) : (
                <span key={w} className="sf-chip inc">
                  <Hit label={`Change ${w}`} className="sf-said" data-kw={w} onClick={() => setEditing(`${i}:${w}`)}>
                    {w}
                  </Hit>
                  <Hit
                    label={`Remove ${w}`}
                    className="sf-x"
                    onClick={() =>
                      set(
                        groups.map((list, n) => (n === i ? list.filter(x => x !== w) : list)),
                        labels
                      )
                    }
                  >
                    <Icon name="x" size={11} />
                  </Hit>
                </span>
              )
            )}
            <Word
              name={nameOf(g, i)}
              add={w =>
                set(
                  groups.map((list, n) => (n === i && !list.includes(w) ? [...list, w] : list)),
                  labels
                )
              }
            />
          </div>
        </div>
      ))}
      {gone ? (
        <p className="sf-gone" role="status">
          <span>Group removed</span>
          <Hit
            label="Undo"
            className="sf-preset"
            data-kundo=""
            onClick={() => {
              set(
                [...groups.slice(0, gone.at), gone.words, ...groups.slice(gone.at)],
                [...labels.slice(0, gone.at), gone.label, ...labels.slice(gone.at)]
              );
              setGone(null);
            }}
          >
            Undo
          </Hit>
        </p>
      ) : null}
      <Hit
        label="New group"
        className="sf-preset sf-new"
        data-knew=""
        onClick={() => set([...groups, []], [...labels, null])}
      >
        <Icon name="plus" size={12} />
        New group
      </Hit>
      {more.length ? (
        <div className="sf-chips" data-knarrow="">
          <small>Narrow with</small>
          {more.map((m, i) => (
            <Hit
              key={m.label}
              label={m.label}
              className="sf-preset"
              data-kopen=""
              data-tip={m.words.join(", ")}
              onClick={() => set([...groups, [...m.words]], [...labels, m.label], without(more, i))}
            >
              <Icon name="plus" size={12} />
              {m.label}
            </Hit>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function Word({ name, add }: { name: string; add: (word: string) => void }) {
  const [typed, setTyped] = useState("");
  return (
    <input
      className="sf-add"
      aria-label={`Add a word to ${name}`}
      placeholder="Add a word"
      value={typed}
      data-kadd=""
      onChange={e => setTyped(e.target.value)}
      onKeyDown={e => {
        if (e.key !== "Enter" || e.metaKey || e.ctrlKey || !typed.trim()) return;
        e.preventDefault();
        add(typed.trim());
        setTyped("");
      }}
    />
  );
}

/** one word, changed where it stands: Enter or leaving keeps it, Escape leaves it as it was, empty removes it */
function ChangeWord({ word, keep }: { word: string; keep: (to: string) => void }) {
  const [typed, setTyped] = useState(word);
  return (
    <input
      className="sf-add"
      aria-label={`Change ${word}`}
      value={typed}
      data-kedit=""
      // oxlint-disable-next-line jsx-a11y/no-autofocus -- the field opens on the press that asked for it
      autoFocus
      onChange={e => setTyped(e.target.value)}
      onBlur={() => keep(typed.trim())}
      onKeyDown={e => {
        if (e.key === "Escape") {
          e.preventDefault();
          e.stopPropagation();
          keep(word);
        } else if (e.key === "Enter" && !e.metaKey && !e.ctrlKey) {
          e.preventDefault();
          keep(typed.trim());
        }
      }}
    />
  );
}
