# The website's demo

The demo of the website is the app itself, in a browser, with no server behind it. `public/app/demo-server/` takes the server's place: it
answers what the page asks of `/api`, in the shapes of `server/app/routes`, and keeps it in memory. A reload starts the visit again. Nothing leaves the
browser.

`pnpm run build:demo` builds it into `dist-demo/`, to be served under `/demo/`. The normal build holds nothing of that folder:
`vite.config.ts` puts it before the page only in the mode "demo".

The files of that folder:

- `start.ts`, `server.ts`, `state.ts`: the requests, their routes, the documents of the page.
- `read-text.ts`, `words.ts`: reads a job text by rule. Every value stands on words of the text.
- `families.ts`, `pool.ts`, `find.ts`, `search.ts`: 288 invented people over eight trades, and the search that ranks them.
- `judge.ts`: one profile against the criteria of a need, each verdict with a line of the profile. The app works the scores out.
- `talk.ts`, `write.ts`: the sequences that leave, who writes back, the drafts of a reply.
- `crm.ts`, `team.ts`, `connections.json`: the invented clients, the team, the connected services. A typed key is never taken.
- `begin.json`, `begin.ts`: how a visit starts, with its days moved to today. It was made by using the demo.
- `frame.ts`, `guide.tsx`, `done.ts`: the line above the screens and its list "What to try".

Tests: `node --test "public/app/demo-server/*.test.ts"`, and every act in a browser with `acts.click.ts` (its first lines say how).
