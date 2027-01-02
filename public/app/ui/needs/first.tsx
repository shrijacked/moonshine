/* No need yet: what a need is, the ways to start one, and the newest requests of the CRM under them. The list of needs, the page of
   a need and the Searches page show this same one while there is no need; a page may say it in its own words. */
import { useEffect } from "react";
import type { App } from "../../../../src/screen-types.ts";
import { Button } from "../../_kit/react/button.tsx";
import { Blank, Title } from "../../_kit/react/page.tsx";
import { Logo } from "../need-parts.tsx";
import * as list from "../needs-list.ts";
import { notReady } from "../not-connected.ts";
import { APPBRAND } from "../words.ts";
import "./needs.css";

export function NoNeed({ K, title = "No need yet", said }: { K: App; title?: string; said?: string }) {
  const { list: rows, total } = list.newest;
  useEffect(() => {
    list.readNewest(K);
  }, [K]);
  return (
    <Blank
      className="o01nl"
      data-e29-needs=""
      title={title}
      said={
        said ??
        `A need is a role a client asks you to fill. ${APPBRAND.name} finds the people for it, scores them and follows your messages.`
      }
      does={
        <>
          {notReady("crm") ? null : (
            <Button
              label="Start from a CRM request"
              icon="database"
              data-e29-crm=""
              onClick={() => list.startNeed(K)}
            />
          )}
          <Button
            label="From a job description"
            icon="file-text"
            data-e29-jd=""
            onClick={() => list.startFromText(K)}
          />
          <Button label="Start empty" data-e29-blank="" onClick={() => list.startNeed(K)} />
        </>
      }
    >
      {rows.length ? (
        <section className="o01nl-crm" data-e29-rq="">
          <Title
            said={`${total} open`}
            end={<Button kind="quiet" small label="See all" data-e29-all="" onClick={() => list.startNeed(K)} />}
          >
            From the CRM
          </Title>
          <div className="o01nl-rq">
            {rows.map(r => (
              <article key={r.id}>
                <Logo K={K} n={{ client: r.c || "?", domain: "", tone: "soft" }} size="" />
                <span>
                  <b>{r.t || "Untitled request"}</b>
                  <small>
                    {[r.c || "No client in the CRM", r.day ? `received ${r.day}` : ""].filter(Boolean).join(", ")}
                  </small>
                </span>
                <Button
                  small
                  label="Start"
                  aria-label={`Start ${r.t}`}
                  data-e29-start=""
                  onClick={() => list.startNeed(K, r)}
                />
              </article>
            ))}
          </div>
        </section>
      ) : null}
    </Blank>
  );
}
