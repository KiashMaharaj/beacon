// Disposable in-memory PostgreSQL only. No project config or network.
const { PGlite } = require('@electric-sql/pglite');
const { pgcrypto } = require('@electric-sql/pglite/contrib/pgcrypto');
const assert = require('node:assert/strict');
const fs = require('node:fs');
(async () => {
  const db = new PGlite({ extensions: { pgcrypto } });
  const exec = (s) => db.exec(s);
  const val = async (s, bind = []) => Object.values((await db.query(s, bind)).rows[0])[0];
  await exec(`create role anon; create role authenticated; create role service_role bypassrls;
create schema auth;create schema storage;create publication supabase_realtime;
grant usage on schema auth,storage to anon,authenticated;
create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,is_anonymous boolean default false,deleted_at timestamptz,banned_until timestamptz,raw_user_meta_data jsonb);
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('test.sub',true),'')::uuid$$;
create function auth.jwt() returns jsonb language sql stable as $$select jsonb_build_object('email',current_setting('test.email',true))$$;
create table storage.buckets(id text primary key,name text,public boolean);
create table storage.objects(bucket_id text,name text);
create function storage.foldername(text) returns text[] language sql immutable as $$select string_to_array($1,'/')$$;`);
  for (const f of fs
    .readdirSync('supabase/migrations')
    .filter((n) => n.endsWith('.sql'))
    .sort())
    await exec(fs.readFileSync('supabase/migrations/' + f, 'utf8'));
  const patch = fs.readFileSync('supabase/ops/provider_workspace.sql', 'utf8');
  await exec('begin;' + patch + 'rollback;');
  assert.equal(
    await val("select to_regprocedure('public.provider_workspace(text,text,text,integer)')"),
    null,
  );
  await exec(patch);
  await exec(fs.readFileSync("supabase/ops/provider_connections.sql","utf8"));
  const settings = fs.readFileSync("supabase/ops/account_settings.sql","utf8");
  await exec("begin;"+settings+"rollback;");
  assert.equal(await val("select to_regclass('beacon_pilot.plans')"),null);
  await exec(settings);
  const ids = [];
  for (let i = 0; i < 4; i++)
    ids.push(
      await val(
        'insert into auth.users(id,email,email_confirmed_at) values(gen_random_uuid(),$1,now()) returning id',
        ['u' + i + '@example.invalid'],
      ),
    );
  const as = (i) =>
    exec(
      `reset role; set role authenticated;set test.sub='${ids[i]}';set test.email='u${i}@example.invalid'`,
    );
  const view = (part = 'Overview', q = '', stage = 'All', page = 0) =>
    val('select provider_workspace($1,$2,$3,$4)', [part, q, stage, page]);
  const invite = () =>
    val(
      "insert into care_requests(business,service,owner_email,items) values('Test','Grooming','u1@example.invalid','{Handling}') returning id",
    );
  await exec('set role anon');
  await assert.rejects(view());
  for (const i of [0, 2]) {
    await as(i);
    await exec(
      "insert into provider_profiles(business,sector,role,town) values('Test','Grooming','Manager','Queensburgh')",
    );
  }
  await as(0);
  const id = await invite();
  assert.equal((await view('Clients')).matches, 0);
  await as(3);
  assert.equal(await val('select accept_record_invite($1)', [id]), false);
  await as(1);
  assert.equal(await val('select accept_record_invite($1)', [id]), true);
  await as(0);
  assert.equal((await view('Clients')).matches, 0);
  const submit = async (target) => {
    await as(1);
    assert.equal(
      await val(
        `update care_requests set stage='Submitted',packet='{"pet":"Milo · dog","note":"private content"}' where id=$1 returning revisions`,
        [target],
      ),
      1,
    );
    await as(0);
  };
  await submit(id);
  const result = await view('Clients', 'mILO');
  assert.equal(result.matches, 1);
  assert.equal(result.owners, 1);
  assert.equal(result.review, 1);
  assert(!JSON.stringify(result).includes('private content'));
  assert(!JSON.stringify(result).includes(ids[1]));
  assert.equal((await view('Clients', '%')).matches, 0);
  assert.equal((await view('Inbox', 'u1@', 'Reviewed')).matches, 0);
  for (const i of [1, 2, 3]) {
    await as(i);
    assert.equal((await view()).matches, 0);
    assert.equal((await view('Clients')).owners, 0);
  }
  await as(2);
  assert.equal(await val('select count(*)::int from care_requests'), 0);
  await as(0);
  const second = await invite();
  await as(1);
  await val('select accept_record_invite($1)', [second]);
  await submit(second);
  assert.equal((await view('Clients')).matches, 2);
  assert.equal((await view()).owners, 1);
  await as(1);
  await db.query('delete from care_requests where id=$1', [id]);
  await as(0);
  assert.equal((await view('Clients')).matches, 1);
  await exec(
    `reset role;alter table care_requests disable trigger validate_care_request;update care_requests set expires_at=now()-interval '1 second' where id='${second}';alter table care_requests enable trigger validate_care_request;`,
  );
  await as(0);
  assert.equal((await view()).matches, 0);
  for (let i = 0; i < 14; i++) await invite();
  const a = await view(),
    b = await view('Overview', '', 'All', 1);
  assert.equal(a.rows.length, 12);
  assert.equal(b.rows.length, 2);
  assert.equal(new Set([...a.rows, ...b.rows].map((r) => r.id)).size, 14);
  assert.equal((await view('Clients')).matches, 0);
  await db.close();
  console.log(
    'PASS full chain 0001–0018 + workspace rollback, roles, wrong provider and owner, consent, revocation, expiry, duplicates, search and pagination',
  );
})().catch((e) => {
  console.error(e.message, e.where);
  process.exitCode = 1;
});
