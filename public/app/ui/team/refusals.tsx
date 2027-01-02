/* Everybody who asked the team to stop writing: their words, who said it and when, who lifted it and why, and the way back. */

import "../say/index.ts";
import { Button } from "@astryxdesign/core/Button";
import { useEffect, useState } from "react";
import type { App } from "../../../../src/screen-types.ts";
import { Icon } from "../../_kit/react/kit.tsx";
import { Title } from "../../_kit/react/page.tsx";
import { keysOf, namedBy, readRefusals, refusals } from "../do-not-write.ts";
import { DoNotWriteWindow, Words } from "../do-not-write.tsx";
import { addressOf } from "../person/address.ts";

export function Refusals({ K }: { K: App }) {
  const [asks, setAsks] = useState<string | null>(null),
    list = refusals(),
    lifting = list.find(x => x.key === asks);
  /* a reply can bring one while the page is open */
  // oxlint-disable-next-line react/exhaustive-deps -- once, when the rules open
  useEffect(() => void readRefusals().then(K.redraw), []);
  return (
    <section className="o01cw-rule" data-tm-refusals="">
      <Title>
        <span data-say="team:refusals">People who asked us to stop writing</span>
      </Title>
      {list.length ? (
        <ul className="dnw-list">
          {list.map(({ key, r }) => {
            const p = K.P.find(x => keysOf(x).includes(key)),
              name = r.name || p?.name || key;
            return (
              <li key={key} className="dnw" data-dnw={r.lifted ? "lifted" : "holds"}>
                <Icon name={r.lifted ? "history" : "ban"} size={16} />
                <div>
                  {!p ? (
                    <b>{name}</b>
                  ) : (
                    <a href={`?view=o01-person&${addressOf(p)}`} data-go="o01-person" data-arg={addressOf(p)}>
                      <b>{name}</b>
                    </a>
                  )}
                  <Words r={r} />
                </div>
                {r.lifted ? null : (
                  <Button
                    size="sm"
                    variant="secondary"
                    label={`Write to ${name} again`}
                    data-dnw-lift=""
                    onClick={() => setAsks(key)}
                  >
                    Write to them again
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
      ) : (
        <small>Nobody has asked yet. A reply that says so is noted here by itself.</small>
      )}
      {lifting ? (
        <DoNotWriteWindow
          K={K}
          who={{
            person: namedBy(lifting.key),
            name: lifting.r.name,
            first: lifting.r.name?.split(" ")[0] || "them"
          }}
          r={lifting.r}
          onClose={() => setAsks(null)}
        />
      ) : null}
    </section>
  );
}
