/** True when a people-search page should wait: the connector is busy, or it asked to wait after a rate limit. */
export function waitsOn(err: unknown) {
  return (
    err instanceof Error &&
    err.name === "ConnectorError" &&
    "code" in err &&
    (err.code === "busy" || err.code === "rate-limited")
  );
}

/** A wait of this many hours or more ends the run. The CRM copy uses the same length (`RESUME_HOURS`). */
export const WAIT_HOURS = 20;

/** The words of a run that ended because the people search asked to wait past that limit. */
export const longWaitEnd = (until: string) =>
  `The people search asked to wait until ${until}. The people already found are kept. Try again then.`;

/** The seconds a connector error asks to wait, or null. */
export function waitOf(err: unknown) {
  return err instanceof Error &&
    "retryAfter" in err &&
    typeof err.retryAfter === "number" &&
    Number.isFinite(err.retryAfter) &&
    err.retryAfter >= 0
    ? err.retryAfter
    : null;
}
