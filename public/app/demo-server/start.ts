/* The stand-in of the app's server for the demo of a website: loaded before the page, in that build alone (vite.config.ts, mode "demo").
   What the page asks of /api is answered here, in the shapes of the real server, and kept in memory for the visit: a reload starts again.
   Nothing leaves the browser. */
import "./frame.ts";
import { answer } from "./server.ts";

const send = window.fetch.bind(window);
const fetch: typeof send = async (to, init) => {
  const request = to instanceof Request ? to : null,
    url = new URL(request ? request.url : String(to), location.href);
  if (url.origin !== location.origin || !url.pathname.startsWith("/api/")) return send(to, init);
  const method = (init?.method ?? request?.method ?? "GET").toUpperCase(),
    raw = init?.body ?? (request && method !== "GET" ? await request.text() : undefined);
  init?.signal?.throwIfAborted();
  const { status = 200, body } = await answer(method, url, typeof raw === "string" && raw ? JSON.parse(raw) : {});
  init?.signal?.throwIfAborted();
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
};
Object.assign(window, { fetch });
