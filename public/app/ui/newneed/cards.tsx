/* The two sets of criteria as two cards: an empty circle until set, and amber "To check" while they are as the text was read. */
import { useEffect } from "react";
import "../say/index.ts";
import { Button } from "../../_kit/react/button.tsx";
import { Icon } from "../../_kit/react/kit.tsx";
import { peopleSaid, recount } from "./counts.ts";
import type { Door } from "./doors.tsx";
import { searchSet } from "./draft-search.ts";
import { readAgain, searchIsOld, undoReadAgain } from "./read.ts";
import { valuesSaid } from "./search.ts";
import { S } from "./state.ts";
import { source } from "./weights.ts";
import { O01X } from "../data.ts";
import { calibrateOff } from "../not-connected.ts";
import { WaitingWord } from "../waiting.tsx";
import { APPSERVICE } from "../words.ts";
import { inWindowOrder } from "./card-order.ts";

type Card = {
  id: "search" | "assess" | "calibrate";
  title: string;
  set: boolean;
  said: string;
  /** what it waits for; a need starts without it */
  wait?: string;
};
/** after a change of the text that kept the person's own search */
function Again() {
  const old = S.again?.before ? "read" : S.again || searchIsOld() ? "kept" : "";
  if (!old) return null;
  return (
    <div className="nn-line nn-again" data-s-again={old}>
      <small>{old === "read" ? "Search read again from the text." : "Your search was kept as you set it."}</small>
      {old === "read" ? (
        <Button kind="quiet" small label="Undo" data-s-againundo="" onClick={undoReadAgain} />
      ) : (
        <Button kind="quiet" small label="Read again" isLoading={S.reading} data-s-reread="" onClick={readAgain} />
      )}
    </div>
  );
}

export function Cards({ open }: { open: (door: Door) => void }) {
  useEffect(() => {
    if (!S.reading) recount();
  });
  const musts = S.ac.filter(c => c.must).length,
    scored = S.ac.length - musts,
    search: Card = {
      id: "search",
      title: "Search criteria",
      set: searchSet(),
      said: S.reading
        ? "Reading the text"
        : [
            ...(S.sfields
              ? inWindowOrder(
                  S.sfields,
                  O01X.groups.map(g => g.id)
                ).slice(0, 4)
              : S.srch
                ? valuesSaid(S.srch).slice(0, 4)
                : []),
            ...(S.boolTxt ? ["Boolean"] : []),
            searchSet() ? peopleSaid() : ""
          ]
            .filter(Boolean)
            .join(" · ")
    },
    assess: Card = {
      id: "assess",
      title: "Assessment criteria",
      set: S.ac.length > 0,
      said: [musts ? `${musts} must-have` : "", scored ? `${scored} weighted` : ""].filter(Boolean).join(" · ")
    },
    reviewed = S.wby === "calib" || S.wby === "review",
    off = calibrateOff(),
    calibrate: Card = {
      id: "calibrate",
      title: "Calibration",
      set: reviewed && !off,
      said: source().title,
      wait: off?.short ?? (reviewed ? undefined : "Optional")
    };
  return (
    <>
      <div className="nn-cards">
        {[search, assess, ...(APPSERVICE.searchScores ? [] : [calibrate])].map(c => {
          const check =
            c.set &&
            c.id !== "calibrate" &&
            (c.id === "assess"
              ? [...S.ac, ...S.calls].some(x => x.drafted && !S.seen.rows?.includes(x.id))
              : !S.seen.search && S.srch != null && S.srchFor != null);
          return (
            <div
              key={c.id}
              className={`nn-card ${c.set ? (check ? "check" : "ok") : c.wait ? "later" : "unset"} ${S.reading ? "reads" : ""}`}
              data-s-card={c.id}
            >
              <i>
                <Icon name={S.reading ? "sparkles" : c.set ? "check" : c.wait ? "scale" : "circle-dashed"} size={14} />
              </i>
              <div>
                <b data-say={`newneed:${c.id}`} data-say-line={c.set ? c.said : (c.wait ?? "Not set")}>
                  {c.title}
                </b>
                <small data-s-cardsaid="">
                  {S.reading ? (
                    <WaitingWord label="Reading the text" />
                  ) : c.set ? (
                    `${check ? "To check · " : ""}${c.said}`
                  ) : (
                    (c.wait ?? "Not set")
                  )}
                </small>
              </div>
              <Button
                small
                label={c.wait ? "Calibrate" : c.set ? "Edit" : "Set"}
                aria-label={c.wait ? "Calibrate" : `${c.set ? "Edit" : "Set"} ${c.title}`}
                isDisabled={c.id === "calibrate" && !!off}
                tooltip={c.id === "calibrate" ? off?.why : undefined}
                data-s-open={c.id}
                onClick={() => open(c.id)}
              />
            </div>
          );
        })}
      </div>
      <Again />
    </>
  );
}
