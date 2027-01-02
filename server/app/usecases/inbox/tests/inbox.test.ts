/* Contract tests of the Inbox part, on a scratch database seeded with state J13, through the real router.
   Run: DATABASE_URL="postgres://app@127.0.0.1:54329/app_test" node --test 'server/app/usecases/inbox/tests/*.test.ts' */
import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import { scratch, serve, call, addThread, addMessage, addPerson, NOW } from "./_harness.ts";
import { receiveMessage, closeThread, handThread, readInbox, DEFAULT_LIMITS } from "../index.ts";
import { inboxPayloadSchema, inboxReadSchema } from "../../../../../src/contracts/screens/api-inbox.ts";

const LENA = "member-lena";
const RUBEN = "member-ruben";
const LENA_MAIL = "conn-member-lena-out";
const RUBEN_MAIL = "conn-member-ruben-out";
const count = async (db, table) => Number((await db.query(`select count(*)::int as n from ${table}`)).rows[0].n);
const delivery = (over = {}) => ({
  connectionId: LENA_MAIL,
  providerMessageId: "mail-zz-001",
  channel: "email",
  text: "Hello, I saw your post. Can we call?",
  at: "2026-12-03T08:00:00Z",
  personId: "person-zz-caller",
  newPerson: {
    id: "person-zz-caller",
    firstName: "Odette",
    lastName: "Varnier",
    headline: null,
    location: null,
    profileUrl: null,
    languages: [],
    experiences: [],
    education: [],
    notice: null,
    fetchedAt: "2026-12-03T08:00:00Z",
    sample: true
  },
  sourceKind: "proactive email",
  sample: true,
  ...over
});

describe("api-inbox", () => {
  let s;
  let srv;
  before(async () => {
    s = await scratch();
    srv = await serve(s.db);
    assert.deepEqual(srv.report().failed, [], "every inbox route file loads");
    for (const id of [LENA_MAIL, RUBEN_MAIL]) {
      const r: import("../../../db/database.ts").Rows = await s.db.query("select id from connection where id = $1", [
        id
      ]);
      assert.equal(r.rows.length, 1, `the J13 state holds account ${id}`);
    }
  });
  after(async () => {
    if (srv) await srv.close();
    if (s) assert.equal(await s.drop(), 0, "0 scratch databases left");
  });

  it("an incoming message writes thread, message and source once, publishes one event; a repeat writes nothing", async () => {
    const events: { to: string; event: string; payload: { id: string } }[] = [];
    const ports = { db: s.db, publish: (to, ev) => events.push({ to, ...ev }) };
    const before = {
      thread: await count(s.db, "thread"),
      message: await count(s.db, "message"),
      source: await count(s.db, "source"),
      person: await count(s.db, "person")
    };
    const first = await receiveMessage(ports, delivery());
    assert.equal(first.written, true);
    const mid = {
      thread: await count(s.db, "thread"),
      message: await count(s.db, "message"),
      source: await count(s.db, "source"),
      person: await count(s.db, "person")
    };
    assert.deepEqual(mid, {
      thread: before.thread + 1,
      message: before.message + 1,
      source: before.source + 1,
      person: before.person + 1
    });
    assert.deepEqual(events, [
      {
        to: LENA,
        event: "message.received",
        payload: { threadId: first.threadId, messageId: first.messageId, personId: "person-zz-caller" }
      }
    ]);
    const again = await Promise.all([receiveMessage(ports, delivery()), receiveMessage(ports, delivery())]);
    assert.deepEqual(
      again.map(a => a.written),
      [false, false]
    );
    assert.deepEqual(
      {
        thread: await count(s.db, "thread"),
        message: await count(s.db, "message"),
        source: await count(s.db, "source"),
        person: await count(s.db, "person")
      },
      mid
    );
    assert.equal(events.length, 1, "a repeated delivery publishes nothing");
    const src = await s.db.query("select kind, thread_id from source where thread_id = $1", [first.threadId]);
    assert.deepEqual(src.rows, [{ kind: "proactive email", threadId: first.threadId }]);
    // a second message on the same thread: one more message, no new thread or source
    const second = await receiveMessage(
      ports,
      delivery({ providerMessageId: "mail-zz-002", at: "2026-12-03T08:05:00Z", newPerson: null })
    );
    assert.equal(second.threadId, first.threadId);
    assert.equal(await count(s.db, "thread"), mid.thread);
    assert.equal(await count(s.db, "source"), mid.source);
    assert.equal(await count(s.db, "message"), mid.message + 1);
    assert.equal(events.length, 2);
  });

  it("an application a colleague took shows who took it; the taker's own read shows it is theirs", async () => {
    await s.db.query("update application set taken = $1 where id = 'app-evt-01'", [
      JSON.stringify({ by: RUBEN, at: NOW })
    ]);
    const theirs = await call(srv.base, "GET", "/api/screens/inbox?application=app-evt-01", { person: LENA });
    assert.equal(theirs.status, 200, JSON.stringify(theirs.body));
    assert.equal(theirs.body.data.openApplication.taken.name, "Ruben Oostkamp");
    assert.equal(theirs.body.data.openApplication.takenByMe, false);
    const mine = await call(srv.base, "GET", "/api/screens/inbox?application=app-evt-01", { person: RUBEN });
    assert.equal(mine.body.data.openApplication.takenByMe, true);
  });

  it("the inbox read, with and without an open thread: one SQL statement each, the payload in its contract shape", async () => {
    const t = await s.db.query("select id from thread where person_id = 'person-zz-caller'");
    const threadId = t.rows[0].id;
    await s.db.query(
      "insert into note (id, subject, author_id, text, mentions, at, sample) values ('note-zz-1', $1, $2, 'Asked for a call on Friday.', '[]', $3, true)",
      [JSON.stringify({ kind: "thread", id: threadId }), LENA, NOW]
    );
    for (const url of ["/api/screens/inbox", `/api/screens/inbox?thread=${threadId}`]) {
      const r = await call(srv.base, "GET", url, { person: LENA });
      assert.equal(r.status, 200, `${url}: ${JSON.stringify(r.body)}`);
      // identity, inbox SQL, the documents in one statement, then the team members for stage owners
      assert.equal(r.sql, 4, `${url}: statements`);
      const parsed = inboxReadSchema.safeParse(r.body);
      assert.ok(parsed.success, `${url}: ${JSON.stringify(parsed.error?.issues?.slice(0, 3))}`);
    }
    const feed = (await call(srv.base, "GET", `/api/screens/inbox?thread=${threadId}`, { person: LENA })).body.data;
    const item = feed.items.find(i => i.kind === "thread" && i.threadId === threadId);
    assert.equal(item.source, "proactive email");
    assert.equal(item.noMatchYet, true);
    assert.equal(item.waiting, true);
    assert.equal(item.meaning, null, "nobody said what this message means");
    await s.db.query("insert into app_state (key, value) values ($1, $2)", [
      `@server/messaging-thread.${threadId}`,
      JSON.stringify({ threadId: "thr_svc", accountId: "acc_1", meaning: "interested" })
    ]);
    const read = (await call(srv.base, "GET", "/api/screens/inbox", { person: LENA })).body.data.items;
    assert.equal(read.find(i => i.threadId === threadId).meaning, "interested");
    assert.equal(item.person.name, "Odette Varnier");
    assert.equal(feed.sourceCounts.find(c => c.source === "proactive email").count, 1);
    assert.equal(feed.sourceCounts.find(c => c.source === "website form").count, 1);
    assert.equal(feed.sourceCounts.length, 7);
    assert.equal(feed.openThread.messages.length, 2);
    assert.equal(feed.openThread.notes[0].author.name, "Lena Marivaux");
    assert.ok(feed.openThread.messages.some(m => m.text === "Hello, I saw your post. Can we call?"));
  });

  it("a member reads only their own accounts' threads (choice 10); applications reach every member", async () => {
    const t = await s.db.query("select id from thread where person_id = 'person-zz-caller'");
    const r = await call(srv.base, "GET", "/api/screens/inbox", { person: RUBEN });
    assert.equal(
      r.body.data.items.some(i => i.kind === "thread" && i.threadId === t.rows[0].id),
      false
    );
    assert.equal(r.body.data.items.filter(i => i.kind === "application").length, 2);
    const open = await call(srv.base, "GET", `/api/screens/inbox?thread=${t.rows[0].id}`, { person: RUBEN });
    assert.equal(open.status, 404);
    const close = await closeThread(
      { db: s.db, publish: () => {} },
      { memberId: RUBEN, threadId: t.rows[0].id, refused: true }
    ).catch(e => e);
    assert.equal(close.code, "forbidden");
  });

  it("a conversation handed to a colleague stands in their Inbox, and stays in the one of its account", async () => {
    await addPerson(s.db, "person-zz-hand", "Marin", "Oudart");
    await addThread(s.db, { id: "thr-zz-hand", connectionId: LENA_MAIL, personId: "person-zz-hand", owner: LENA });
    const hand = (person: string, to: string, threadId = "thr-zz-hand") =>
        call(srv.base, "POST", "/api/actions/hand-thread", { person, body: { threadId, to } }),
      seen = async (person: string) =>
        (await call(srv.base, "GET", "/api/screens/inbox", { person })).body.data.items.find(
          i => i.threadId === "thr-zz-hand"
        );
    assert.equal((await hand(RUBEN, RUBEN)).status, 403, "not theirs to take");
    assert.equal((await hand(LENA, "member-nobody")).status, 404);
    assert.equal((await hand(LENA, RUBEN, "thr-none")).status, 404);
    assert.equal(await seen(RUBEN), undefined);
    const done = await hand(LENA, RUBEN);
    assert.deepEqual(done.body.changes, [
      { record: "thread", id: "thr-zz-hand", field: "ownerMemberId", before: LENA, after: RUBEN }
    ]);
    assert.equal((await seen(RUBEN)).ownedByMe, true);
    const at = "2026-12-02T09:00:00Z";
    await addMessage(s.db, {
      ...{ id: "m-zz-hand", threadId: "thr-zz-hand", connectionId: LENA_MAIL, direction: "out", at }
    });
    assert.equal((await seen(RUBEN)).lastMessage.author.memberId, LENA, "sent from Lena's account");
    assert.deepEqual([(await seen(LENA)).ownedByMe, (await seen(LENA)).owner.memberId], [false, RUBEN]);
    assert.equal((await hand(RUBEN, LENA)).status, 200, "and back");
    assert.equal(await seen(RUBEN), undefined);
  });

  it("the conversations of a member who left stand in the Inbox of every lead of their team, who hand them on", async () => {
    const [LEAD, OTHER] = ["member-zz-lead", "member-zz-other"],
      ofRuben: import("../../../db/database.ts").Rows<{ teamId: string }> = await s.db.query(
        "select team_id from membership where member_id = $1 order by effective_from desc, id desc limit 1",
        [RUBEN]
      ),
      feed = async (memberId: string) =>
        inboxPayloadSchema.parse(
          await readInbox({ db: s.db }, { memberId, limits: DEFAULT_LIMITS, threadId: null, applicationId: null })
        ).items,
      seen = async (memberId: string) => {
        const t = (await feed(memberId)).find(i => i.kind === "thread" && i.threadId === "thr-zz-left");
        return t?.kind === "thread" ? [t.owner?.name, t.ownerLeft, t.accountLeft] : null;
      },
      hand = (memberId: string, to: string) =>
        handThread({ db: s.db, publish: () => {} }, { memberId, threadId: "thr-zz-left", to }).then(
          () => "handed on",
          e => e.code
        );
    for (const [id, role, team] of [
      [LEAD, "partner", ofRuben.rows[0].teamId],
      [OTHER, "partner", "team-zz-other"]
    ]) {
      await s.db.query(
        "insert into member (id, name, identity, identity_kind, sample) values ($1, $1, $1, 'nexus', true)",
        [id]
      );
      if (team === "team-zz-other")
        await s.db.query(
          "insert into team (id, name, entity_id, sample) select $1, 'Another team', entity_id, true from team limit 1",
          [team]
        );
      await s.db.query(
        "insert into membership (id, member_id, team_id, role, effective_from, sample) values ($1, $2, $3, $4, '2026-01-01', true)",
        [`ms-${id}`, id, team, role]
      );
    }
    await addPerson(s.db, "person-zz-left", "Maud", "Verdier");
    await addThread(s.db, { id: "thr-zz-left", connectionId: RUBEN_MAIL, personId: "person-zz-left", owner: RUBEN });
    assert.equal(await seen(LEAD), null, "a colleague's conversation, while they are here");
    assert.equal(await hand(LEAD, LENA), "forbidden");
    const kind = "update member set identity_kind = $2 where id = $1";
    await s.db.query(kind, [RUBEN, "local-removed"]);
    try {
      const name = (await seen(LEAD))?.[0];
      assert.deepEqual(await seen(LEAD), [name, true, true]);
      assert.equal(await seen(OTHER), null, "the lead of another team");
      assert.equal(await hand(OTHER, OTHER), "forbidden");
      assert.equal(await hand(LEAD, LENA), "handed on");
      assert.deepEqual((await seen(LENA))?.slice(1), [false, true], "hers, on an account nobody can answer from");
      assert.equal(await seen(LEAD), null, "it is Lena's now");
    } finally {
      await s.db.query(kind, [RUBEN, "nexus"]);
    }
  });

  it("after 3 messages with no answer the thread warns; a 'no' closes it as refused", async () => {
    await addPerson(s.db, "person-zz-silent", "Paulin", "Desroches");
    await addThread(s.db, { id: "thr-zz-silent", connectionId: LENA_MAIL, personId: "person-zz-silent", owner: LENA });
    await addMessage(s.db, {
      id: "m-zz-s0",
      threadId: "thr-zz-silent",
      connectionId: LENA_MAIL,
      direction: "in",
      at: "2026-10-01T09:00:00Z"
    });
    for (const [i, at] of ["2026-10-02T09:00:00Z", "2026-10-09T09:00:00Z"].entries()) {
      await addMessage(s.db, {
        id: `m-zz-s${i + 1}`,
        threadId: "thr-zz-silent",
        connectionId: LENA_MAIL,
        direction: "out",
        at
      });
    }
    const read = async (limits: import("../limits.ts").Limits = DEFAULT_LIMITS) =>
      (await readInbox({ db: s.db }, { memberId: LENA, limits, threadId: "thr-zz-silent", applicationId: null }))
        .openThread?.contact;
    assert.deepEqual(await read(), { unanswered: 2, silenceWarning: false }, "2 unanswered: no warning yet");
    await addMessage(s.db, {
      id: "m-zz-s3",
      threadId: "thr-zz-silent",
      connectionId: LENA_MAIL,
      direction: "out",
      at: "2026-10-16T09:00:00Z",
      mode: "live"
    });
    assert.deepEqual(await read(), { unanswered: 3, silenceWarning: true }, "3 unanswered: the warning");
    // a partner's other number changes the read (the numbers are parameters of the one statement)
    assert.equal((await read({ silenceCount: 4 }))?.silenceWarning, false);

    // the "no": an incoming message, then the thread closed as refused
    await addPerson(s.db, "person-zz-no", "Ysaline", "Montreuil");
    await addThread(s.db, { id: "thr-zz-no", connectionId: LENA_MAIL, personId: "person-zz-no", owner: LENA });
    await addMessage(s.db, {
      id: "m-zz-n1",
      threadId: "thr-zz-no",
      connectionId: LENA_MAIL,
      direction: "out",
      at: "2026-09-20T09:00:00Z"
    });
    await addMessage(s.db, {
      id: "m-zz-n2",
      threadId: "thr-zz-no",
      connectionId: LENA_MAIL,
      direction: "in",
      at: "2026-10-01T09:00:00Z",
      text: "No thank you."
    });
    const close = await closeThread(
      { db: s.db, publish: () => {} },
      { memberId: LENA, threadId: "thr-zz-no", refused: true }
    );
    assert.deepEqual(close.changes, [
      { record: "thread", id: "thr-zz-no", field: "status", before: "open", after: "refused" }
    ]);
  });

  it("refuses: no person 401, bad input 400 with its field, unknown thread 404", async () => {
    assert.equal((await call(srv.base, "GET", "/api/screens/inbox")).status, 401);
    const bad = await call(srv.base, "POST", "/api/actions/reply-message", {
      person: LENA,
      body: { threadId: "", text: "Hello", key: "zz-key-0001" }
    });
    assert.equal(bad.status, 400);
    assert.equal(bad.body.error.field, "threadId");
    assert.equal((await call(srv.base, "GET", "/api/screens/inbox?thread=thr-none", { person: LENA })).status, 404);
  });

  it("a person on an open need in the documents is not noMatchYet", async () => {
    await addPerson(s.db, "person-zz-docs", "Ada", "Brouwersveld");
    await addThread(s.db, {
      id: "thr-zz-docs",
      connectionId: LENA_MAIL,
      personId: "person-zz-docs",
      owner: LENA
    });
    await s.db.query(
      `insert into app_state (key, value) values ($1, $2::jsonb)
       on conflict (key) do update set value = excluded.value`,
      ["data", JSON.stringify({ d: { people: [{ id: "person-zz-docs", first: "Ada", last: "Brouwersveld" }] } })]
    );
    await s.db.query(
      `insert into app_state (key, value) values ($1, $2::jsonb)
       on conflict (key) do update set value = excluded.value`,
      [
        "x.needs",
        JSON.stringify({
          d: [
            {
              id: "need-zz-docs",
              need: "Invented inbox need",
              state: "open",
              own: [{ n: "Lena Marivaux" }],
              added: [{ id: "person-zz-docs" }]
            }
          ]
        })
      ]
    );
    const r = await call(srv.base, "GET", "/api/screens/inbox?thread=thr-zz-docs", { person: LENA });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    const item = r.body.data.items.find(i => i.kind === "thread" && i.threadId === "thr-zz-docs");
    assert.equal(item.noMatchYet, false, "noMatchYet stayed true: leftover pipeline_entry is empty");
  });

  it("an open thread for a person at step 1 names the live stage Selected", async () => {
    await addPerson(s.db, "person-zz-stage", "Noor", "Veldhuis");
    await addThread(s.db, {
      id: "thr-zz-stage",
      connectionId: LENA_MAIL,
      personId: "person-zz-stage",
      owner: LENA
    });
    await s.db.query(
      `insert into app_state (key, value) values ($1, $2::jsonb)
       on conflict (key) do update set value = excluded.value`,
      [
        "data",
        JSON.stringify({
          d: {
            people: [
              { id: "person-zz-docs", first: "Ada", last: "Brouwersveld" },
              { id: "person-zz-stage", first: "Noor", last: "Veldhuis", o01st: { "need-zz-stage": 1 } }
            ]
          }
        })
      ]
    );
    await s.db.query(
      `insert into app_state (key, value) values ($1, $2::jsonb)
       on conflict (key) do update set value = excluded.value`,
      [
        "x.needs",
        JSON.stringify({
          d: [
            {
              id: "need-zz-docs",
              need: "Invented inbox need",
              state: "open",
              own: [{ n: "Lena Marivaux" }],
              added: [{ id: "person-zz-docs" }]
            },
            {
              id: "need-zz-stage",
              need: "Invented stage need",
              state: "open",
              own: [{ n: "Lena Marivaux" }],
              added: [{ id: "person-zz-stage", s: 1 }]
            }
          ]
        })
      ]
    );
    const r = await call(srv.base, "GET", "/api/screens/inbox?thread=thr-zz-stage", { person: LENA });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    const parsed = inboxReadSchema.safeParse(r.body);
    assert.ok(parsed.success, JSON.stringify(parsed.error?.issues?.slice(0, 3)));
    assert.equal(r.body.data.openThread.stages[0].stage, "Selected");
  });

  it("an unreadable needs document leaves noMatchYet and stages null and still answers the conversations", async () => {
    await s.db.query(
      `insert into app_state (key, value) values ('x.needs', '"nope"'::jsonb)
       on conflict (key) do update set value = excluded.value`
    );
    const t = await s.db.query("select id from thread where person_id = 'person-zz-caller'");
    const threadId = t.rows[0].id;
    const r = await call(srv.base, "GET", `/api/screens/inbox?thread=${threadId}`, { person: LENA });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    const parsed = inboxReadSchema.safeParse(r.body);
    assert.ok(parsed.success, JSON.stringify(parsed.error?.issues?.slice(0, 3)));
    assert.ok(r.body.data.items.some(i => i.kind === "thread"));
    const item = r.body.data.items.find(i => i.kind === "thread" && i.threadId === threadId);
    assert.equal(item.noMatchYet, null);
    assert.equal(r.body.data.openThread.stages, null);
  });
});
