# Contributing to Moonshine

Thank you for sending a change. One page: a way in, then four rules. How the code itself is written is in [AGENTS.md](AGENTS.md), for people and for coding agents.

## Your first change

1. Fork the repository, clone your copy and make a branch. You need Node and pnpm, at the versions [package.json](package.json) names. If pnpm answers `Failed to switch pnpm`, yours is too old to fetch the new one: `npm install --global pnpm@12`.
2. `pnpm install`, then `pnpm test`. It names no `FAILED` file before you change anything. If it does not, open an issue: that is our fault, and telling us is a contribution.
3. See the app: [Run it](README.md#run-it), then "Explore the demo". Nothing you do there reaches a real person.
4. Pick something small. Good first changes: a sentence of a guide that lost you, a new case for an AI step (`ai-steps/<step>/cases/`), a fault you met yourself, with a test that shows it. For something large, open an issue first, so nobody builds the same thing twice.
5. Open the pull request. Say what changes for the person who uses Moonshine, and how you checked it. For a screen, add a picture of before and after.

You may ask anything in the pull request, and it does not have to be finished. If a check fails and its message does not help you, say so: the message is ours to improve.

## 1. Run the checks before a pull request

From the root of your copy:

```bash
pnpm test
pnpm run test:connector <kind> <name>
pnpm run cases <step>
node scripts/check-readme.ts
```

Only `pnpm test` is for every change. The others are for the part you changed.

- `pnpm test` runs the short tests, with no database. They check the repository's rules too: `node scripts/check-policies.ts` alone prints one PASS or FAIL line per rule of [docs/CONTRACT.md](docs/CONTRACT.md). It skips a test until a file it opened changes. Green: no line that begins with `FAILED`.
- Changed a connector: run its contract tests, for example `pnpm run test:connector crm sample`.
- Changed an AI step: check its folder with `node scripts/cases.ts --check-folder <step>` and run its cases.
- Changed a guide, a skill or the README: `node --test scripts/agent-docs.test.ts` and `node scripts/check-readme.ts` look for commands and files that are gone.
- `pnpm run test:all` runs every test file. It needs a Postgres on this machine named by `DATABASE_URL`; the tests make and drop their own scratch databases there.
- `pnpm run journeys` runs the click tests in a headless browser.
- `pnpm exec playwright install chromium` installs the browser a journey run launches.
- `scripts/scan-markers.ts` counts private markers by class: keys, outside e-mail addresses, phone numbers, pictures not on the allow list and more. It reads the files git knows, so `git add` a new file first. Every class it can read must count 0. A few classes read a private list of the maintainers: on your machine they show n/a and the command exits 1.
- Speed limits are reported, not enforced, unless `MOONSHINE_SPEED_STRICT=1`.

## 2. Invented data only

Every person, company, e-mail address and phone number in a file, a test or a picture is invented. Use the reserved domains `example.com`, `example.org` and `example.net`. A test data file says "invented" in its first lines. Never a real client, a real candidate or a real colleague. The scan stops a change that breaks this.

## 3. Where things live

- A connector is a folder `connectors/<kind>/<name>/`. Its contract is `server/connectors/contracts/<kind>.ts`; its guide is `docs/connectors/<kind>.md`. A change to a connector stays inside its folder and the settings file. See [docs/guides/write-a-connector.md](docs/guides/write-a-connector.md).
- An AI step is a folder `ai-steps/<step>/`: its prompt, its input and output formats, its cases. See [docs/guides/edit-a-prompt.md](docs/guides/edit-a-prompt.md) and [docs/ai-steps.md](docs/ai-steps.md).
- The core names no vendor. A product's name stays inside its connector folder.

## 4. No secret in a file

A key comes from the environment or from the Connections screen. Never in the settings file, never in a connector folder, never in a test.

A weakness goes through [SECURITY.md](SECURITY.md), not through a public issue.
