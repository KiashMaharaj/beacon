const { PGlite } = require('@electric-sql/pglite');
const { pgcrypto } = require('@electric-sql/pglite/contrib/pgcrypto');
const assert = require('node:assert/strict');
const fs = require('node:fs');
async function fixture(pilot = false) {
  const db = new PGlite({ extensions: { pgcrypto } });
  const exec = (s) => db.exec(s);
  const val = async (s, params = []) => Object.values((await db.query(s, params)).rows[0])[0];
  const ids = [1, 2, 3, 4, 5].map((n) => '00000000-0000-4000-8000-00000000000' + n);
  const role = (n) =>
    exec(
      `reset role;set role ${typeof n === 'string' ? n : 'authenticated'}; set test.sub='${ids[n] || ''}';set test.email='user${n}@example.invalid'`,
    );
  await exec(`create role anon;create role authenticated;create role service_role bypassrls;
 create publication supabase_realtime;
 create schema auth; create schema storage;
 grant usage on schema auth,storage to anon,authenticated,service_role;
 create table auth.users(id uuid primary key,email text,raw_user_meta_data jsonb,email_confirmed_at timestamptz,is_anonymous boolean default false,deleted_at timestamptz,banned_until timestamptz);
 create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('test.sub',true),'')::uuid$$;
 create function auth.jwt() returns jsonb language sql stable as $$select jsonb_build_object('email',current_setting('test.email',true))$$;
 create table storage.buckets(id text primary key,name text, public boolean,file_size_limit bigint,allowed_mime_types text[]);
 create table storage.objects(bucket_id text,name text,owner_id text);
 alter table storage.objects enable row level security; grant all on storage.objects to authenticated,anon;
 create function storage.foldername(text) returns text[] language sql immutable as $$select string_to_array($1,'/')$$;
 alter default privileges in schema public grant all on tables to anon,authenticated,service_role;`);
  const path = 'supabase/migrations/';
  for (const f of fs
    .readdirSync(path)
    .filter((f) => f.endsWith('.sql'))
    .sort()) {
    try {
      await exec(fs.readFileSync(path + f, 'utf8'));
    } catch (e) {
      console.error(f);
      throw e;
    }
  }
  await exec(fs.readFileSync("scripts/checkpoint.sql","utf8"));
  const cutover=pilot ? require('./release-sql.cjs')() : fs.readFileSync("supabase/ops/report-privacy.sql","utf8")+"\n"+fs.readFileSync("supabase/ops/launch-permissions.sql","utf8");
  const key = ids[0] + '/' + ids[1] + '.png';
  const url = 'https://pilot.invalid/storage/v1/object/public/pet-photos/' + key;
  await exec('begin');
  await db.query("insert into auth.users(id,email,email_confirmed_at) values ($1,'user0@example.invalid',now())",[ids[0]]);
  await db.query("insert into storage.objects(bucket_id,name) values ('pet-photos',$1)",[key]);
  await db.query("insert into pet_reports(id,reporter_id,kind,species,photo_url) values($1,$2,'missing','dog',$3)",[ids[1],ids[0],url]);
  await db.query("insert into auth.users(id,email,email_confirmed_at) values ($1,'user1@example.invalid',now())",[ids[1]]);
  const original = await val('select to_jsonb(r) from pet_reports r');
  // Preserve a genuine pre-cutover baseline inside the disposable outer transaction.
  await exec('savepoint candidate');
  await exec(require('./release-sql.cjs')());
  assert.ok(await val("select to_regclass('beacon_pilot.plans')"));
  assert.ok(await val("select to_regclass('beacon_pilot.pet_links')"));
  assert.equal(await val("select public from storage.buckets where id='pet-photos'"),false);
  assert.equal(await val("select has_function_privilege('anon','public.account_setting(text,text)','EXECUTE')"),false);
  assert.equal(await val("select has_function_privilege('authenticated','public.nearby_push_targets(float8,float8,public.pet_species,uuid)','EXECUTE')"),false);
  await role(0);
  assert.deepEqual(await val("select to_jsonb(r)-'confirm_contact_change' from pet_reports r"),original);
  assert.equal(await val("select name from storage.objects"),key);
  await role(1);
  assert.equal(await val("select count(*) from storage.objects"),0);
  assert.equal((await val('select * from community_reports($1)',[ids[1]])).has_photo,true);
  assert.equal(await val("select has_function_privilege('authenticated','public.claim_delivery(text,uuid)','execute')"),false);
  await exec('rollback to savepoint candidate;reset role');
  assert.equal(await val("select to_regclass('beacon_pilot.delivery_claims')"),null);
  assert.deepEqual(await val('select to_jsonb(r) from pet_reports r'),original);
  assert.equal(await val("select name from storage.objects"),key);
  assert.equal(await val("select to_regclass('beacon_pilot.plans')"),null);
  assert.equal(await val("select to_regclass('beacon_pilot.pet_links')"),null);
  assert.equal(await val("select has_function_privilege('authenticated','public.report_owner_targets(uuid)','EXECUTE')"),false);
  await exec('rollback');
  assert.equal(await val("select to_regprocedure('public.community_reports(uuid,timestamptz,uuid)')"), null);
  assert.equal(await val("select public from storage.buckets where id='pet-photos'"),true);
  await exec("begin;"+cutover+"commit;");
  for (const [i, id] of ids.entries())
    await db.query('insert into auth.users(id,email,email_confirmed_at) values ($1,$2,$3)', [
      id,
      'user' + i + '@example.invalid',
      i === (pilot ? 3 : 4) ? null : new Date(),
    ]);
  return { db, exec, val, ids, role };
}
module.exports = fixture;
if (require.main === module)
  (async () => {
    const { db, exec, val, ids, role } = await fixture();
    assert.equal(await val("select public from storage.buckets where id='pet-photos'"), false);
    await exec(`update profiles set is_admin=true where id='${ids[3]}'`);
    for (const i of ['anon', 0, 1, 2, 3, 4]) {
      await role(i);
      for (const fn of [
        'nearby_push_targets',
        'report_owner_targets',
      ])
        assert.equal(
          await val(
            "select has_function_privilege(current_user,oid,'execute') from pg_proc where proname=$1",
            [fn],
          ),
          false,
        );
      await assert.rejects(exec('update profiles set is_admin=true'));
    }
    await role('service_role');
    for (const fn of [
      'nearby_push_targets',
      'report_owner_targets',
    ])
      assert.equal(
        await val(
          "select has_function_privilege(current_user,oid,'execute') from pg_proc where proname=$1",
          [fn],
        ),
        true,
      );
    await role(0);
    const rid = ids[2];
    await exec(
      `insert into pet_reports(id,reporter_id,kind,species,last_seen_lat,location_label,contact_pref,contact_value,photo_url) values ('${rid}','${ids[0]}','missing','dog',-33.45678,'Private','phone','0123456789','https://example.invalid/private')`,
    );
    const photo = (uid, file) =>
      exec(`insert into storage.objects(bucket_id,name) values ('pet-photos','${uid}/${file}')`);
    await photo(ids[0], rid + '.jpg');
    await assert.rejects(photo(ids[0], rid + '.svg'));
    await assert.rejects(photo(ids[1], rid + '.jpg'));
    assert.equal(await val('select count(*) from storage.objects'), 1);
    for (const stale of [true,false]) {
      if(stale) await exec("set test.email='stale@example.invalid'");
      else {
        await exec(`reset role;update auth.users set banned_until=now()+interval '1 hour' where id='${ids[0]}'`);
        await role(0);
      }
      assert.equal(await val('select count(*) from storage.objects'),0);
      await assert.rejects(photo(ids[0],ids[4]+'.jpg'), /row-level security/);
      assert.equal((await db.query('delete from storage.objects returning name')).rows.length,0);
      await exec(`reset role;update auth.users set banned_until=null where id='${ids[0]}'`);
      await role(0);
    }
    await photo(ids[0],ids[4]+'.jpg');
    assert.equal((await db.query('delete from storage.objects where name=$1 returning name',[ids[0]+'/'+ids[4]+'.jpg'])).rows.length,1);
    assert.equal(await val('select count(*) from storage.objects'),1);
    console.log('PASS isolated photo owner read, upload and removal with stale and banned denials');
    const preview = () => val('select * from community_reports($1)', [rid]);
    await role('anon');
    await assert.rejects(exec('select * from pet_reports'));
    await assert.rejects(exec(`select report_contact('${rid}')`));
    assert.equal(await val('select count(*) from community_reports()'), 0);
    assert.deepEqual(
      Object.keys(await preview()).sort(),
      [
        'has_photo',
        'id',
        'kind',
        'species',
        'status',
        'last_seen_lat',
        'last_seen_lng',
        'location_label',
        'contact_pref',
      ].sort(),
    );
    const guest = await preview();
    await role(4);
    assert.equal(await val('select count(*) from community_reports()'),0);
    assert.deepEqual(await preview(),guest);
    for(const [field,bad,good] of [['is_anonymous','true','false'],['banned_until',"now()+interval '1 day'",'null'],['deleted_at','now()','null']]){
      await exec(`reset role;update auth.users set ${field}=${bad} where id='${ids[1]}'`);
      await role(1);
      assert.equal(await val('select count(*) from community_reports()'),0);
      assert.deepEqual(await preview(),guest);
      await exec(`reset role;update auth.users set ${field}=${good} where id='${ids[1]}'`);
    }
    await role(1);
    await exec("set test.email='old@example.invalid'");
    assert.deepEqual(await preview(),guest);
    assert.equal(await val('select count(*) from community_reports()'),0);
    await role(1);
    for (const table of ['pet_reports', 'sightings', 'storage.objects'])
      assert.equal(await val('select count(*) from ' + table), 0);
    assert.equal(await val('select count(*) from profiles'), 1);
    const row = await preview();
    assert.equal(row.last_seen_lat, -33.46);
    assert(
      !JSON.stringify(row).includes('Private') &&
        !row.contact_value &&
        !row.photo_url &&
        !row.reporter_id,
    );
    assert.equal(await val('select report_contact($1)', [rid]), null);
    await exec(
      `insert into sightings(report_id,reporter_id,notes) values ('${rid}','${ids[1]}','Private')`,
    );
    await role(2);
    assert.equal(await val('select count(*) from sightings'), 0);
    for (const i of [3, 0]) {
      await role(i);
      assert.equal(await val('select count(*) from sightings'), 1);
    }
    for (const i of [0,3]) {
      for (const stale of [true,false]) {
        if(!stale) await exec(`reset role; update auth.users set banned_until=now()+interval '1 day' where id='${ids[i]}'`);
        await role(i);
        if(stale) await exec("set test.email='stale@example.invalid'");
        for(const table of ['profiles','pet_reports','sightings'])
          assert.equal(await val('select count(*) from '+table),0);
        assert.equal(await val('select public.is_admin()'),false);
        assert.equal(await val('select count(*) from public.admin_list_users()'),0);
        assert.equal((await db.query("update pet_reports set colour='grey' returning id")).rows.length,0);
        assert.equal((await db.query("update sightings set notes='hidden' returning id")).rows.length,0);
        if(!stale) await exec(`reset role;update auth.users set banned_until=null where id='${ids[i]}'`);
      }
    }
    await role(3);
    assert.equal(await val('select public.is_admin()'),true);
    assert.ok(await val('select count(*) from public.admin_list_users()')>0);
    assert.equal((await db.query("update pet_reports set colour='grey' returning id")).rows.length,1);
    assert.equal((await db.query("update sightings set notes='Private' returning id")).rows.length,1);
    console.log('PASS current moderator, stale and banned owner and moderator restrictions');
    await role(0);
    const optIn =
      "update pet_reports set contact_pref='phone',contact_value='0123456789',contact_consent=true";
    await assert.rejects(exec(optIn), /Fresh owner consent/);
    await exec(optIn + ',confirm_contact_change=true');
    assert.equal(await val('select confirm_contact_change from pet_reports'), false);
    await assert.rejects(
      exec("update pet_reports set contact_value='0987654321'"),
      /Fresh owner consent/,
    );
    await assert.rejects(
      exec(
        "update pet_reports set contact_pref='email',contact_value='new@example.invalid',contact_consent=true",
      ),
      /Fresh owner consent/,
    );
    await role(3);
    await assert.rejects(
      exec(optIn.replace('0123456789', '0987654321') + ',confirm_contact_change=true'),
      /Fresh owner consent/,
    );
    await role(0);
    await exec("update pet_reports set colour='black'");
    await role(1);
    assert.equal((await val('select report_contact($1)', [rid])).value, '0123456789');
    for (let i = 0; i < 10; i++) await val('select report_contact($1)', [rid]);
    await assert.rejects(val('select report_contact($1)', [rid]), /contact_limit/);
    await role(4);
    await assert.rejects(val('select report_contact($1)', [rid]), /confirmation_required/);
    await exec("reset role;update beacon_pilot.contact_windows set since=now()-interval '2 hours'");
    await role(1);
    assert.equal((await val('select report_contact($1)', [rid])).pref, 'phone');
    await role(0);
    await exec("update pet_reports set contact_pref='in_app'");
    assert.equal(await val('select contact_value from pet_reports'), null);
    assert.equal(await val('select contact_consent from pet_reports'), false);
    await role(1);
    assert.equal(await val('select report_contact($1)', [rid]), null);
    await role(0);
    await exec(optIn + ',confirm_contact_change=true');
    await exec('update pet_reports set contact_consent=false');
    assert.equal(await val('select contact_value from pet_reports'), null);
    console.log('PASS fresh consent, no carryover, moderator restriction and revocation');
    const recipients=async expected=>{
      await role('service_role');
      assert.equal(await val('select count(*) from report_owner_targets($1)',[rid]),expected);
      await role(0);
    };
    await exec("update notification_prefs set alerts_enabled=true,push_token=null");
    await recipients(0);
    await exec("update notification_prefs set alerts_enabled=false,push_token='fixture-only'");
    await recipients(0);
    await exec("update notification_prefs set alerts_enabled=true");
    await recipients(1);
    await exec("update pet_reports set status='reunited'");
    await recipients(0);
    console.log('PASS no token, opt-out, opted-in active missing and closed report');

    await role(1);
    assert.equal(await val('select count(*) from community_reports()'), 0);
    await assert.rejects(
      exec(`insert into sightings(report_id,reporter_id) values ('${rid}','${ids[1]}')`),
    );
    assert.equal(
      await val(
        "select count(*) from pg_publication_tables where pubname='supabase_realtime' and tablename in ('pet_reports','sightings')",
      ),
      0,
    );
    await role(0);
    const reports = await db.query(
      "insert into pet_reports(reporter_id,kind,species,last_seen_lat,last_seen_lng) select auth.uid(),'missing','cat',1,2 from generate_series(1,26) returning id",
    );
    const first = (await db.query('select * from community_reports()')).rows.map(
      (r) => r.community_reports,
    );
    assert.equal(first.length, 25);
    const last = first.at(-1);
    const next = await db.query('select * from community_reports(null,$1,$2)', [
      last.created_at,
      last.id,
    ]);
    assert.equal(next.rows.length, 2);
    assert(!first.some((r) => next.rows.some((n) => n.community_reports.id === r.id)));
    const found = await val(
      "insert into pet_reports(reporter_id,kind,species) values(auth.uid(),'found','cat') returning id",
    );
    const match = (id) =>
      db.query('insert into matches(found_report_id,missing_report_id,score) values($1,$2,75)', [
        id,
        reports.rows[0].id,
      ]);
    await assert.rejects(match(found));
    await role(1);
    await assert.rejects(match(found));
    const other = await val(
      "insert into pet_reports(reporter_id,kind,species) values(auth.uid(),'found','cat') returning id",
    );
    await match(other);
    console.log('PASS community privacy, sharing, contact consent, sightings, reunion, realtime');
    await db.close();
  })().catch((e) => {
    console.error(e.message, e.where, e.position);
    process.exitCode = 1;
  });
