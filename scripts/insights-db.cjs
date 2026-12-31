const assert = require("node:assert/strict");
(async () => {
  const { db, as, ids, value } = await require("./pilot-db.cjs")();
  await db.exec(
    `reset role;${require("fs").readFileSync("supabase/ops/client_directory.sql", "utf8")}
alter table auth.users add column last_sign_in_at timestamptz,add column created_at timestamptz default now();
create table auth.sessions(id uuid,user_id uuid,not_after timestamptz);
create table auth.mfa_factors(user_id uuid,status text,factor_type text);
insert into auth.sessions select id,id,null from auth.users;
insert into auth.mfa_factors select id,'verified','totp' from auth.users;
create or replace function auth.jwt() returns jsonb language sql stable as $$select jsonb_build_object('email',current_setting('test.email',true),'session_id',auth.uid(),'aal',current_setting('test.aal',true),'user_metadata',jsonb_build_object('is_owner',true))$$;
insert into pet_care(owner_id,pets) values('${ids[0]}','[{"name":"Private"},{}]');
insert into verified_places values('listing',now()+interval '1 day'),('old',now()-interval '1 day');
` + require("fs").readFileSync("supabase/ops/insights.sql", "utf8"),
  );
  const call = async (op = "read", arg = "", tag = "Team A") =>
    (await db.query("select public.insights($1,$2,$3) as v", [op, arg, tag]))
      .rows[0].v;
  await as("anon");
  await assert.rejects(call());
  await as(0);
  await db.exec("set test.aal='aal2'");
  assert.equal(await call(), null);
  await db.exec(
    `reset role;insert into beacon_pilot.insight_access(account,binding,label,is_owner,accepted) select id,sha256(convert_to(email,'UTF8')),'Owner',true,now() from auth.users where id='${ids[0]}'`,
  );
  await as(0);
  await db.exec("set test.aal='aal1'");
  assert.equal(await call(), null);
  await db.exec("set test.aal='aal2'");
  let r = await call();
  assert.equal(r.pets, 2);
  assert.equal(r.accounts, 5);
  assert.equal(r.confirmed, 4);
  assert.deepEqual(r.verified, ["listing"]);
  assert(!JSON.stringify(r).includes("Private"));
  assert.deepEqual(r.species, [0, 0, 2]);
  assert.equal(r.cohorts[3][1], 5);
  await db.exec(
    `reset role;update public.pet_care set pets=pets||'[{"species":"dog"}]'::jsonb`,
  );
  await as(0);
  assert.deepEqual((await call()).species, [1, 0, 2]);
  await assert.rejects(db.query("select * from beacon_pilot.insight_access"));
  await assert.rejects(
    db.query("update beacon_pilot.insight_access set is_owner=true"),
  );
  assert.equal(await call("invite", "user3@example.invalid"), null);
  const token = await call("invite", "user1@example.invalid");
  assert(token);
  const old = await call("invite", "user2@example.invalid");
  await db.exec(
    "reset role;update beacon_pilot.insight_access set issued=now()-interval '25 hours' where account='" +
      ids[2] +
      "'",
  );
  await as(2);
  assert.equal(await call("accept", old), null);
  assert.equal(await call("accept", token), null);
  await as(1);
  assert.equal(await call(), null);
  assert.equal(await call("accept", token), true);
  assert.equal(await call("accept", token), null);
  await db.exec(
    "reset role;" +
      require("fs").readFileSync("supabase/ops/branch_review.sql", "utf8"),
  );
  const branch = async (op, item = "", code = "") =>
    (
      await db.query("select public.branch_review($1,$2,$3) v", [
        op,
        item,
        code,
      ])
    ).rows[0].v;
  await as("anon");
  await assert.rejects(branch("mine"));
  await as(2);
  await db.exec(
    "insert into public.provider_profiles(business,sector,role,town) values ('Example','Clinic','Owner','Test')",
  );
  assert.equal(await branch("apply", "unknown"), null);
  const testID = require("../public/places.json").find(
    (x) => x[4] === "Vets",
  )[0];
  await db.exec(
    "reset role;" +
      require("fs").readFileSync("supabase/ops/community_events.sql", "utf8")+require("fs").readFileSync("supabase/ops/event_covers.sql", "utf8"),
  );
  const events = async (op, args = {}) =>
    (await db.query("select public.events($1,$2) v", [op, args])).rows[0].v;
  const form = {
    title: "Fictional Pet Day",
    venue: "Example Hall",
    start: new Date(Date.now() + 604800000).toISOString().slice(0, 16),
    consent: true,
  };
  await as("anon");
  await assert.rejects(events("list"));
  await as(2);
  await assert.rejects(db.query("select * from beacon_pilot.community_events"));
  for (const bad of [
    { start: "2020-01-01T13:24" },
    { consent: false },
    { venue: "https://example.com" },
    { title: "Call 0831234567" },
  ])
    assert.equal(await events("submit", { ...form, ...bad }), null);
  const cover='A'.repeat(288000);
  const media={...form,cover,summary:'Family games',publish:true};
  for(const bad of [{publish:false},{cover:'data:image/png'},{cover:cover+'A'},{cover:'!'+cover.slice(1)},{summary:'https://example.invalid'}])assert.equal(await events('submit_cover',{...media,...bad}),null);
  assert(await events('submit_cover',media));
  const coverRow=(await events('mine'))[0];
  assert.equal(coverRow.cover,cover);
  await as(1);
  assert.deepEqual(await events('mine'),[]);
  assert.deepEqual(await events('list'),[]);
  assert.equal(await events('review'),null);
  await as(0);
  assert.equal((await events('review'))[0].cover,cover);
  assert.equal(await events('approve',{id:coverRow.id}),null);
  assert(await events('approve',{id:coverRow.id,reviewed:true}));
  await as(1);
  assert.equal((await events('list',{area:'Example'}))[0].cover,cover);
  assert.deepEqual(await events('list',{area:'Elsewhere'}),[]);
  await as(2);
  assert(await events('withdraw',{id:coverRow.id}));
  assert.deepEqual(await events('list'),[]);
  console.log('PASS fixed cover validation, moderation, visibility, area and withdrawal');
  assert(await events("submit", form));
  const row = (await events("mine")).find(r=>r.state==="Pending");
  assert.equal(row.state, "Pending");
  assert.equal((await events("list")).length, 0);
  assert.equal(await events("approve", { id: row.id }), null);
  await as(1);
  assert.equal(await events("review"), null);
  assert.equal(await events("withdraw", { id: row.id }), null);
  await as(0);
  await db.exec("set test.aal='aal1'");
  assert.equal(await events("review"), null);
  await db.exec("set test.aal='aal2'");
  assert.equal((await events("review"))[0].id, row.id);
  assert(await events("approve", { id: row.id }));
  assert.equal(await events("approve", { id: row.id }), null);
  await as(1);
  assert.deepEqual(Object.keys((await events("list"))[0]).sort(), [
    "id",
    "starts",
    "state",
    "title",
    "venue",
  ]);
  await as(2);
  assert(await events("withdraw", { id: row.id }));
  assert.equal((await events("list")).length, 0);
  assert(await events("submit", form));
  assert.equal(await events("submit", form), null);
  await db.exec(
    "reset role;update beacon_pilot.community_events set starts=now()-interval '1 day' where state='Pending'",
  );
  await as(2);
  assert.deepEqual(
    (await events("mine")).map((r) => r.state),
    ["Cancelled","Cancelled"],
  );
  console.log(
    "PASS event approval, expiry, withdrawal, minimisation, rate, and denial",
  );
  const initial = await branch("apply", testID);
  assert(initial.proof);
  assert.equal(await branch("queue", "0", "Pending"), null);
  assert.equal(await branch("approve", initial.id, initial.proof), null);
  assert.equal((await branch("withdraw", initial.id)).state, "Withdrawn");
  const second = await branch("apply", testID);
  await as(0);
  assert(await branch("decline", second.id));
  await as(2);
  const third = await branch("apply", testID);
  await as(1);
  assert.equal(await branch("queue", "0", "Pending"), null);
  assert.equal(await branch("approve", third.id, third.proof), null);
  await as(0);
  const pending = await branch("queue", "0", "Pending");
  assert.equal(pending.length, 1);
  assert(!JSON.stringify(pending).includes(third.proof));
  assert.equal(await branch("approve", third.id, "bad"), null);
  assert(await branch("approve", third.id, third.proof));
  assert.equal(await branch("approve", third.id, third.proof), null);
  assert.equal((await call()).verifiedBusinesses, 1);
  await as(2);
  assert.equal((await branch("mine")).state, "Approved");
  assert.equal(await branch("revoke", third.id), null);
  await as(0);
  assert(await branch("revoke", third.id));
  assert.equal((await call()).verifiedBusinesses, 0);
  await as(2);
  assert.equal((await branch("mine")).state, "Revoked");
  await as(1);
  console.log(
    "PASS private review, withdraw, decline, proof, approval, replay and revocation",
  );
  let analyst = await call();
  assert.equal(analyst.owner, false);
  assert.deepEqual(analyst.team, []);
  assert.equal(await call("invite", "user4@example.invalid"), null);
  await db.exec("set test.email='different@example.invalid'");
  assert.equal(await call(), null);
  await as(0);
  let seat = (await call()).team.find((t) => t.state === "Active");
  await as(1);
  assert.equal(await call("revoke", seat.id), null);
  await as(0);
  assert(await call("revoke", seat.id));
  await as(1);
  assert.equal(await call(), null);
  await as(0);
  const samples = [];
  for (let i = 0; i < 10; i++)
    await Promise.all(
      Array.from({ length: 4 }, async () => {
        const start = performance.now();
        assert((await call()).owner);
        samples.push(performance.now() - start);
      }),
    );
  samples.sort((a, b) => a - b);
  console.log(
    "40 reads 4 queued p50 p95 ms",
    samples[19].toFixed(2),
    samples[37].toFixed(2),
  );
  await db.exec(
    "reset role;update auth.users set banned_until=now()+interval '1 hour'",
  );
  await as(0);
  assert.equal(await call(), null);
  await db.exec(
    "reset role;update auth.users set banned_until=null;update auth.mfa_factors set status='unverified'",
  );
  await as(0);
  assert.equal(await call(), null);
  await db.exec(
    "reset role;update auth.mfa_factors set status='verified';update auth.sessions set not_after=now()",
  );
  await as(0);
  assert.equal(await call(), null);
  await db.exec("reset role");
  assert(
    (await value("select count(*) from beacon_pilot.insight_audit")) >= 47,
  );
  console.log(
    "PASS isolated analytics, MFA, private roles, expiry, replay, wrong identity, revocation and audit",
  );
  await db.close();
})().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
