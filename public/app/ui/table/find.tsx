/* The search of a table with cells: words narrow the lines as they are typed; Enter reads a phrase into tags; a tag opens
   to change its values, to ask for any, all or none of them, or goes. */
import { type KeyboardEvent, useEffect, useRef, useState } from "react";
import { Hit } from "../../_kit/react/button.tsx";
import { Icon } from "../../_kit/react/kit.tsx";
import { Popup } from "../../_kit/react/popup.tsx";
import { Waiting } from "../waiting.tsx";
import { optionsOfCol } from "./change.ts";
import { Keys } from "./keys.tsx";
import { numberOf } from "./kinds.ts";
import type { Col, Model } from "./model.ts";
import { finish, type Offer, offersFor } from "./offers.ts";
import { readPhrase, type Spoken } from "./phrases.ts";
import { Range } from "./range.tsx";
import { countsOf, optionsOf, type TFilter, valuesOf } from "./rules.ts";

/** how a filter reads in its tag */
export function tagSaid<R>(C: Col<R>[], f: TFilter, name: string): { col: string; said: string } {
  const col = f.c === "name" ? name : (C.find(c => c.id === f.c)?.l ?? f.c),
    v = [f.v].flat().filter(Boolean),
    many = v.length > 2 ? `${v.length} values` : v.join(f.op === "al" ? " and " : " or ");
  const said: { [op: string]: string } = {
    in: many || "any value",
    out: `not ${many}`,
    al: many,
    bt: `${v[0]} to ${v[1]}`,
    gte: v.length ? `${v[0]} or more` : "any",
    lte: `${v[0] ?? ""} or less`,
    eq: String(v[0] ?? ""),
    has: `has “${v[0] ?? ""}”`,
    not: `without “${v[0] ?? ""}”`,
    empty: "is empty",
    full: "is filled"
  };
  return { col, said: said[f.op] ?? many };
}

/** what the columns offer the search */
export const spoken = <R,>(C: Col<R>[], rows: R[]): Spoken[] =>
  C.filter(c => c.t).map(c => ({
    id: c.id,
    l: c.l,
    ...(c.t ? { t: c.t } : {}),
    ...(c.u ? { u: c.u } : {}),
    options:
      c.t === "enum" || c.t === "list" || c.kind === "one" || c.kind === "many" || c.kind === "per"
        ? [...new Set([...optionsOfCol(c).map(o => o.label), ...optionsOf(c, rows)])].filter(Boolean)
        : []
  }));

function TagEditor<R>({ T, C, i }: { T: Model<R>; C: Col<R>[]; i: number }) {
  const f = T.state.f[i],
    c = C.find(x => x.id === f?.c),
    [word, setWord] = useState(""),
    [server, setServer] = useState<{ v: string; n: number }[] | null>(null),
    id = c?.id;
  /* a list read from the server asks it for the values; a number's chart is of the lines read */
  useEffect(() => {
    const col = T.cols().find(x => x.id === id);
    if (!T.spec.remote || !col || col.t === "num") return;
    let on = true;
    T.values(col, word).then(v => on && v && setServer(v));
    return () => {
      on = false;
    };
  }, [T, id, word]);
  if (!f || !c) return null;
  const rows = T.spec.remote ? T.spec.remote.rows() : T.spec.rows(),
    held = [f.v].flat().filter(Boolean),
    patch = (p: Partial<TFilter>) => T.setTag(i, { ...f, ...p });
  if (c.t === "num")
    return (
      <div className="mt-menu mt-range">
        <h3>{c.l}</h3>
        <Range values={rows.flatMap(r => numberOf(String(c.v(r) ?? "")) ?? [])} f={f} set={patch} />
      </div>
    );
  if (c.t === "text" && !optionsOfCol(c).length && (f.op === "has" || f.op === "not" || f.op === "empty"))
    return (
      <div className="mt-menu">
        <h3>{c.l}</h3>
        <label className="mt-name">
          <input
            aria-label={`${c.l} holds`}
            value={String(held[0] ?? "")}
            maxLength={500}
            onChange={e => patch({ op: "has", v: e.target.value })}
          />
        </label>
      </div>
    );
  const remote = !!T.spec.remote,
    n = remote ? new Map((server ?? []).map(x => [x.v, x.n])) : countsOf(c, rows),
    all = remote
      ? [...new Set([...held, ...(server ?? []).map(x => x.v)])].filter(Boolean)
      : [...new Set([...optionsOfCol(c).map(o => o.label), ...optionsOf(c, rows)])].filter(Boolean),
    /* "all of" only makes sense where a line holds several values */
    ops = [
      { op: "in", label: "Any of" },
      { op: "al", label: "All of" },
      { op: "out", label: "None of" }
    ].filter(x => (x.op !== "al" || c.t === "list") && T.opsOf(c.t).some(([op]) => op === x.op));
  return (
    <div className="mt-menu">
      <h3>{c.l}</h3>
      <div className="mt-ops">
        {ops.map(({ op, label }) => (
          <Hit
            key={op}
            label={label}
            className={f.op === op ? "on" : ""}
            data-mt-op={op}
            onClick={() => patch({ op })}
          />
        ))}
      </div>
      {all.length > 8 || remote ? (
        <label className="mt-name">
          <Icon name="search" />
          <input aria-label="Find a value" value={word} onChange={e => setWord(e.target.value)} />
        </label>
      ) : null}
      {remote && server === null ? <Waiting label="Reading the values" height={24} /> : null}
      <div className="mt-scrollbox">
        {all
          .filter(v => remote || v.toLowerCase().includes(word.toLowerCase()))
          .slice(0, 80)
          .map(v => {
            const on = held.includes(v);
            return (
              <Hit
                key={v}
                label={v}
                role="menuitemcheckbox"
                aria-checked={on}
                className="ms-mi"
                data-mt-value={v}
                onClick={() => patch({ v: on ? held.filter(x => x !== v) : [...held, v] })}
              >
                <span className={`mt-box ${on ? "on" : ""}`}>
                  <Icon name="check" size={11} />
                </span>
                <span>{v}</span>
                <em>{n.get(v) ?? 0}</em>
              </Hit>
            );
          })}
      </div>
    </div>
  );
}

/* what was searched before, per table, while the page is open */
const recent = new Map<string, string[]>();

const plural = (noun: string) => noun.charAt(0).toUpperCase() + noun.slice(1);

/** the icon of one line of the list, by what the list holds */
const ROW_ICON: Record<string, string> = {
  need: "briefcase",
  client: "building-2",
  sequence: "route",
  message: "send"
};

/** `folded`: the field opened out of the Search button of a head, which says the key that closes it */
export function Find<R>({ T, C, folded }: { T: Model<R>; C: Col<R>[]; folded?: boolean }) {
  const S = T.state,
    input = useRef<HTMLInputElement>(null),
    box = useRef<HTMLDivElement>(null),
    [text, setText] = useState(S.q),
    [seen, setSeen] = useState(S.q),
    [focus, setFocus] = useState(false),
    [tag, setTag] = useState<{ i: number; by: HTMLElement } | null>(null),
    /* the tag the arrows stand on, and the offer they stand on */
    [on, setOn] = useState<number | null>(null),
    [pick, setPick] = useState(-1),
    [keys, setKeys] = useState(false);
  /* the search set from outside (a view, a clear) shows in the field */
  if (S.q !== seen) {
    setSeen(S.q);
    if (S.q !== text.trim()) setText(S.q);
  }
  useEffect(() => {
    const down = (e: globalThis.KeyboardEvent) => {
      const typing = e.target instanceof HTMLElement && e.target.matches("input,textarea,[contenteditable=true]");
      if (e.key === "?" && !typing) {
        e.preventDefault();
        setKeys(true);
      }
    };
    addEventListener("keydown", down);
    return () => removeEventListener("keydown", down);
  }, []);
  /* the filters of the view itself are no tags; the arrows go over the ones shown */
  const tags = S.f.flatMap((f, i) => (T.ofView(f) ? [] : [{ f, i }]));
  const wanted = S.menu?.startsWith("tag:") ? S.menu.slice(4) : null;
  useEffect(() => {
    if (wanted === null) return;
    T.menu(null);
    openTag(T.state.f.findIndex(f => f.c === wanted));
  });
  const rows = T.spec.remote ? T.spec.remote.rows() : T.spec.rows(),
    can = T.spec.remote ? T.filterable(C) : C,
    said = focus ? spoken(can, rows) : [],
    /* a list read from the server takes the filters the server knows; other words stay words */
    understand = (words: string) => {
      const r = readPhrase(words, spoken(can, rows), T.spec.phrases);
      const known = r.f.every(f => T.opsOf(C.find(c => c.id === f.c)?.t).some(([op]) => op === f.op));
      return T.spec.remote && !known ? { f: [], rest: words.trim() } : r;
    },
    read = focus && text.trim() ? understand(text) : null,
    before = recent.get(T.spec.id) ?? [],
    offers: Offer[] = focus
      ? offersFor({
          text,
          cols: said,
          people: T.spec.remote ? [] : rows.map(r => ({ id: T.spec.key(r), name: T.spec.name.v(r) })),
          count(col, value) {
            const c = C.find(x => x.id === col);
            return c ? rows.filter(r => valuesOf(c, r).includes(value)).length : 0;
          }
        })
      : [],
    typed = (v: string) => {
      setText(v);
      setSeen(v.trim());
      setOn(null);
      setPick(-1);
      T.find(v.trim());
    };
  function enter() {
    const words = text.trim();
    if (!words) return;
    recent.set(T.spec.id, [words, ...before.filter(x => x !== words)].slice(0, 4));
    const r = understand(words);
    if (!r.f.length) return;
    setText(r.rest);
    setSeen(r.rest);
    T.tags(r.f, r.rest);
  }
  /** opens the values of a tag, once it is drawn */
  const openTag = (i: number) =>
    requestAnimationFrame(() => {
      const by = box.current?.querySelector<HTMLElement>(`[data-mt-at="${i}"] button:first-child`);
      if (by) setTag({ i, by });
    });
  /** the words of an offer go out of the field: what is offered takes their place */
  const without = () => text.trim().split(/\s+/).slice(0, -1).join(" ");
  function take(o: Offer) {
    setPick(-1);
    if (o.kind === "person") {
      typed("");
      input.current?.blur();
      return T.spec.open(o.id);
    }
    const rest = without(),
      held = S.f.find(f => f.c === o.col && f.op === "in");
    setText(rest);
    setSeen(rest);
    if (o.kind === "value")
      return T.tags([{ c: o.col, op: "in", v: [...new Set([...[held?.v ?? []].flat(), o.label])] }], rest);
    T.find(rest);
    T.filterOn(o.col);
  }
  function key(e: KeyboardEvent<HTMLInputElement>) {
    const atStart = e.currentTarget.selectionStart === 0 && e.currentTarget.selectionEnd === 0;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      if (!offers.length) return;
      e.preventDefault();
      setPick(Math.max(-1, Math.min(offers.length - 1, pick + (e.key === "ArrowDown" ? 1 : -1))));
    } else if (e.key === "Tab" && text && !e.shiftKey) {
      const full = finish(text, said);
      if (full === null) return;
      e.preventDefault();
      typed(full);
      setText(full);
    } else if (e.key === "ArrowLeft" && atStart && tags.length) {
      e.preventDefault();
      setOn(on === null ? tags.length - 1 : Math.max(0, on - 1));
    } else if (e.key === "ArrowRight" && on !== null) {
      e.preventDefault();
      setOn(on + 1 >= tags.length ? null : on + 1);
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (on !== null) openTag(tags[on].i);
      else if (offers[pick]) take(offers[pick]);
      else enter();
    } else if (e.key === "Escape") {
      e.stopPropagation();
      if (on !== null) setOn(null);
      else if (text) typed("");
      else e.currentTarget.blur();
    } else if ((e.key === "Backspace" || e.key === "Delete") && tags.length && (on !== null || (!text && atStart))) {
      e.preventDefault();
      /* the first press marks the last tag, the second takes it */
      if (on === null) return setOn(tags.length - 1);
      T.dropFilter(tags[on].i);
      setOn(null);
    }
  }
  const shown = focus && (read?.f.length || offers.length || (!text && before.length));
  return (
    <div ref={box} className="mt-find">
      <Icon name="search" />
      {tags.map(({ f, i }, at) => {
        const { col, said: words } = tagSaid(C, f, T.spec.name.l);
        return (
          <span
            key={`${f.c}:${f.op}`}
            className={`mt-tag ${on === at ? "armed" : ""}`}
            data-mt-tag={f.c}
            data-mt-at={i}
          >
            <Hit label={`Change the filter on ${col}`} onClick={e => setTag({ i, by: e.currentTarget })}>
              <small>{col}</small> {words}
            </Hit>
            <Hit label={`Remove the filter on ${col}`} data-mt-untag={i} onClick={() => T.dropFilter(i)}>
              <Icon name="x" size={11} />
            </Hit>
          </span>
        );
      })}
      <input
        ref={input}
        value={text}
        data-t-q=""
        aria-label={T.spec.findIn ?? "Search"}
        placeholder={tags.length ? "Add more" : (T.spec.findIn ?? "Search, or say who you look for")}
        onChange={e => typed(e.target.value)}
        onKeyDown={key}
        onFocus={() => setFocus(true)}
        onBlur={() => {
          setFocus(false);
          setOn(null);
        }}
      />
      <Hit label="Keys and gestures" className="mt-help" data-mt-help="" onClick={() => setKeys(true)}>
        <kbd>{folded ? "?" : "/"}</kbd>
      </Hit>
      {folded ? (
        <Hit label="Close the search" className="mt-help" data-mt-esc="">
          <kbd>esc</kbd>
        </Hit>
      ) : null}
      {shown ? (
        // oxlint-disable-next-line jsx-a11y/no-static-element-interactions -- a press keeps the focus in the field
        <div className="mt-offer" data-mt-offer="" onMouseDown={e => e.preventDefault()}>
          {read?.f.length ? (
            <Hit label="Read as filters" className="ms-mi" data-mt-read="" onClick={enter}>
              <Icon name="corner-down-left" />
              <span>
                {read.f.map(f => {
                  const x = tagSaid(C, f, T.spec.name.l);
                  return <i key={`${f.c}:${f.op}`}>{`${x.col}: ${x.said}`}</i>;
                })}
              </span>
            </Hit>
          ) : null}
          {!text && before.length ? (
            <>
              <small>Recent</small>
              {before.map(x => (
                <Hit key={x} label={x} className="ms-mi" onClick={() => typed(x)}>
                  <Icon name="history" />
                  <span>{x}</span>
                </Hit>
              ))}
            </>
          ) : null}
          {offers.map((o, i) => (
            <div key={`${o.kind}:${o.kind === "person" ? o.id : o.col}:${o.label}`}>
              {o.kind === offers[i - 1]?.kind ? null : (
                <small>
                  {o.kind === "person" ? plural(T.spec.noun[1]) : o.kind === "value" ? "Values" : "Filter by"}
                </small>
              )}
              <Hit
                label={o.label}
                className={`ms-mi ${i === pick ? "at" : ""}`}
                data-mt-offered={o.kind}
                onClick={() => take(o)}
              >
                <Icon
                  name={
                    o.kind === "person"
                      ? (ROW_ICON[T.spec.noun[0]] ?? "user-round")
                      : o.kind === "value"
                        ? "list-filter"
                        : "columns-3"
                  }
                />
                <span>{o.label}</span>
                {o.kind === "value" ? (
                  <em>
                    {o.colName} · {o.n}
                  </em>
                ) : null}
              </Hit>
            </div>
          ))}
        </div>
      ) : null}
      {tag ? (
        <Popup by={tag.by} label="Filter" className="mt-pop" onClose={() => setTag(null)}>
          <TagEditor T={T} C={C} i={tag.i} />
        </Popup>
      ) : null}
      {keys ? <Keys onClose={() => setKeys(false)} /> : null}
    </div>
  );
}
