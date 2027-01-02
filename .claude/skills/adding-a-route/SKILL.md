---
name: adding-a-route
description: Adds or changes a server route of Moonshine under /api/, from the file the router finds by itself to the body schema, the shared answer type, who may call it and the tests that watch every route. Use when adding an endpoint, when a screen needs something new from the server, when changing what a route takes or answers, or when GET /api/health lists a failed route file.
paths:
  - "server/app/routes/**"
  - "server/app/router.ts"
---

# Adding a route

First look for one that answers it already: `git grep -n "path: \"/api/" -- server/app`. A second route for the same figure breaks the rule of one source per figure.

## 1. The file

Put it in `server/app/routes/v3/`. The router reads the folder at start: a file that exports `routes` is live, and there is no list to edit. `server/app/routes/v3/crm-company.ts` is a good one to read whole.

The name decides what the router does with a file. A helper starts with `_` (`_body.ts`) and is skipped. Any other file with no `routes` counts as failed, and `GET /api/health` then answers 503.

Start the file with a comment that holds, for each method and path: what it takes, what it answers, what it refuses, and who may call it.

## 2. GET or POST

A GET changes nothing, because another site can make a signed-in person's browser send one. What writes, spends credits or calls an outside service is a POST.

## 3. Who may call

The door (`server/app/identity/gate.ts`) asks for a session before your code runs. It does not know what the person may see. Check that in the route, with `resolveCaller` (`server/app/identity/caller.ts`) or `requireRole` (`server/app/identity/person.ts`). Do not add a route to `OPEN_ROUTES` to make a call work.

## 4. The body

```ts
export const noteBodySchema = z.object({ text: z.string({ error: "text is the note" }).min(1).max(2000) });
const body = await bodyOf(ctx, noteBodySchema);
```

`bodyOf` (`server/app/routes/_body.ts`) answers `invalid` with the schema's own message and the field, so write messages a person can act on. Export the schema: the tests and the screen use the same one. A contract action uses `parseActionInput` instead (`server/app/routes/inbox/actions.ts`).

## 5. The answer

- Its type lives in `src/contracts/`, and the route and the screen both import it with `import type`. `src/contracts/sequence-queue.ts` is an example: when one side drifts, the type check says so.
- Refuse with `ctx.fail("<code>", "<words>", "<field>")`. The codes are in [the contract](../../../docs/CONTRACT.md), under `error-words`. What a connector said never reaches the screen as it is: it throws `ConnectorError`, with the words of `server/connectors/errors.ts`.
- SQL takes its values as `$1`, `$2`, never glued into the text. A list has a limit.
- A route file stays thin: work that a job or a second route needs too goes in `server/app/usecases/` or its own folder of `server/app/`.

## 6. The tests

- Beside the route, one test for the answer and one for each refusal that matters. Call the `routes` entry with a small `ctx`, as `server/app/routes/v3/crm-company.test.ts` does.
- The refused bodies go in the tables of `server/app/routes/body.test.ts`.
- Three tests ask every route there is, yours too. Run them with `DATABASE_URL` set:

```bash
node --test server/app/identity/tests/routes-closed.test.ts server/app/identity/tests/writes.test.ts server/app/identity/tests/get-writes.test.ts
node scripts/check-policies.ts --rule error-words
```

`get-writes.test.ts` stops on a GET whose file, or a file it imports, also writes. Read the GET again: if it only reads, add it to the list there with that reason; if it writes, make it a POST.
