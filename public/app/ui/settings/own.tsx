/* The signed-in person's own account at the messaging service: what it does now, and the sign-in when it is needed. It stands on
   the card of the messaging service and on the Account page. */
import { Button } from "@astryxdesign/core/Button";
import { CONN } from "../screen-connections.ts";
import { Waiting } from "../waiting.tsx";

const { N, ME, OFFLINE } = CONN;

export function Own() {
  const own = CONN.own();
  if (OFFLINE || (ME.d && N.cards && !own)) return null;
  let body;
  if (!own)
    body = ME.failed ? (
      <p className="st-why">
        Your own account could not be read here.{" "}
        <Button size="sm" variant="secondary" label="Try again" onClick={CONN.loadMe} data-cx-me-again="" />
      </p>
    ) : (
      <Waiting label="Reading your own account" lines={1} />
    );
  else if ("waits" in own) body = <p className="st-why">{own.waits}</p>;
  else
    body = (
      <>
        <p className="st-own">
          <b>Your account</b>
          <span>{own.line}</span>
        </p>
        {own.does ? (
          <span className="st-ownd">
            <Button
              size="sm"
              variant="secondary"
              label={own.does}
              isLoading={ME.busy}
              onClick={() => CONN.signIn()}
              data-cx-me=""
            />
            {ME.link ? (
              <Button
                size="sm"
                variant="ghost"
                label="Open the sign-in page"
                href={ME.link}
                target="_blank"
                rel="noopener"
              />
            ) : null}
          </span>
        ) : null}
        {ME.msg ? (
          <p role="status" className={`st-why ${ME.msg.ok ? "ok" : ""}`}>
            {ME.msg.t}
          </p>
        ) : null}
      </>
    );
  return (
    <div className="st-mine" data-cx-me-card="">
      {body}
    </div>
  );
}
