// Standalone integration suite. No live connection or environment credentials.
const { PGlite } = require('@electric-sql/pglite');
const { readFileSync } = require('node:fs');
const assert = require('node:assert/strict');
async function setup() {
  const db = new PGlite();
  const sql = async (s) => (await db.query(s)).rows;
  const value = async (s) => Object.values((await sql(s))[0])[0];
  const ids = [1, 2, 3, 4].map((i) => '00000000-0000-4000-8000-00000000000' + i);
  await db.exec(`create role authenticated; create role anon; create schema auth;
 grant usage on schema auth to authenticated,anon;
 create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,is_anonymous boolean default false,deleted_at timestamptz,banned_until timestamptz);
 create function auth.uid() returns uuid language sql stable as $$select current_setting('test.sub')::uuid$$;
 create function auth.jwt() returns jsonb language sql stable as $$select jsonb_build_object('email',current_setting('test.email'))$$;`);
  for (const [i, id] of ids.entries())
    await db.query('insert into auth.users(id,email,email_confirmed_at) values ($1,$2,$3)', [
      id,
      'user' + i + '@example.invalid',
      i === 3 ? null : new Date(),
    ]);
  for (const name of ['0014_pet_care', '0015_care_requests', '0016_provider_pilot', '0017_connected_care','0018_provider_followups'])
    await db.exec(readFileSync('supabase/migrations/' + name + '.sql', 'utf8'));
  await db.exec(readFileSync("supabase/ops/provider_workspace.sql","utf8"));
  await db.exec(readFileSync("supabase/ops/provider_connections.sql","utf8"));
  await db.exec(readFileSync("supabase/ops/account_settings.sql","utf8"));
  const as = (i) =>
    db.exec(
      `reset role;set role authenticated;set test.sub='${ids[i]}';set test.email='user${i}@example.invalid'`,
    );
  return { db, as, ids, sql, value };
}
module.exports = setup;
async function test() {
  const { db, as, ids, sql, value } = await setup();
  await as(0);
  const create = (n = 1) =>
    value(
      `insert into care_requests(business,service,owner_email,items) values('Sample','Clinic','user${n}@example.invalid','{Vaccination}') returning id`,
    );
  await assert.rejects(create());
  await sql(
    "insert into provider_profiles(business,role,sector,town) values('Sample','Manager','Clinic','Test')",
  );
  await assert.rejects(sql("insert into verified_places values('fake',now())"));
  const id = await create(),
    expired = await create(),
    unverified = await create(3);
  const accept = (key = id) => value(`select accept_record_invite('${key}')`);
  const visible = () => value(`select exists(select from care_requests where id='${id}')`);
  const submit = () =>
    sql(
      `update care_requests set stage='Submitted',packet='{"pet":"Maple"}' where id='${id}' returning revisions`,
    );
  await db.exec(
    `reset role;alter table care_requests disable trigger validate_care_request;update care_requests set expires_at=now()-interval '1 hour' where id='${expired}';alter table care_requests enable trigger validate_care_request;set role anon`,
  );
  await assert.rejects(accept());
  await as(3);
  assert.equal(await accept(unverified), false);
  await as(2);
  assert.equal(await accept(), false);
  assert.equal(await visible(), false);
  await db.exec("set test.email='user1@example.invalid'");
  assert.equal(await accept(), false);
  await as(1);
  assert.equal(await visible(), false);
  assert.deepEqual(await submit(), []);
  assert.equal(await accept(expired), false);
  assert.equal(await accept(), true);
  assert.equal(await accept(), false);
  assert.equal(await visible(), true);
  assert.equal(await value('select count(*)::int from provider_profiles'), 0);
  await sql(`insert into pet_care(owner_id) values('${ids[1]}')`);
  assert.deepEqual(await submit(), [{ revisions: 1 }]);
  await assert.rejects(submit());
  await as(2);
  assert.equal(await visible(), false);
  assert.deepEqual(await submit(), []);
  await as(0);
  assert.equal(await value('select count(*)::int from pet_care'), 0);
  await assert.rejects(sql(`update care_requests set stage='Needs information' where id='${id}'`));
  await sql(`update care_requests set stage='Needs information',feedback='Date?' where id='${id}'`);
  await as(1);
  assert.deepEqual(await submit(), [{ revisions: 2 }]);
  await as(0);
  await sql(`update care_requests set stage='Reviewed' where id='${id}'`);
  await as(1);
  await sql(`delete from care_requests where id='${id}'`);
  assert.equal(await accept(), false);
  await as(0);
  assert.equal(await visible(), false);
  await db.close();
  console.log(
    'PASS: isolation, verified identity, leaked link, replay, expiry, submission, review, resubmission and revocation',
  );
}
if (require.main === module)
  test().catch((e) => {
    console.error(e.message, e.where);
    process.exitCode = 1;
  });
