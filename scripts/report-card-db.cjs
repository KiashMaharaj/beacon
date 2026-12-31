// Synthetic fixture only. No connection to a hosted project.
const assert = require('node:assert/strict');
(async () => {
  const { exec, val, ids, role, db } = await require('./privacy-db.cjs')(true);
  await exec("alter table storage.objects add column version text default 'v1',add column id uuid default gen_random_uuid(),add column updated_at timestamptz default now()");
  await exec(require('node:fs').readFileSync('supabase/ops/report_cards.sql', 'utf8'));
  await exec(`create table auth.sessions(id uuid,user_id uuid,not_after timestamptz);
    insert into auth.sessions select id,id,null from auth.users;
    create or replace function auth.jwt() returns jsonb language sql stable as $$
      select jsonb_build_object('email',current_setting('test.email',true),'session_id',auth.uid())$$;`);
  await exec(require('node:fs').readFileSync('supabase/ops/member_report_cards.sql', 'utf8'));
  const batch = (targets=[ids[1]]) => val('select public.member_report_cards($1::uuid[])',[targets]);
  const key = ids[0] + '/' + ids[1] + '.jpg';
  await db.query("insert into storage.objects(bucket_id,name) values('pet-photos',$1)", [key]);
  await db.query("insert into pet_reports(id,reporter_id,kind,species,photo_url) values($1,$2,'missing','dog',$3)", [ids[1], ids[0], 'https://pilot.invalid/storage/v1/object/public/pet-photos/' + key]);
  const probe = (expected = null, payload = null) =>
    val('select public.private_report_card($1,$2,$3,$4)', [ids[1], key, expected, payload]);
  for (const who of ['anon', 0, 1]) {
    await role(who);
    if (who === 'anon') await assert.rejects(batch(), /permission denied/);
    await assert.rejects(probe(), /permission denied/);
    await assert.rejects(val('select count(*) from beacon_pilot.report_cards'), /permission denied/);
  }
  await role('service_role');
  const cold = await probe();
  assert.equal(cold.jpg, null);
  assert.equal(await probe('stale', '/9j/AA=='), null);
  await assert.rejects(probe(cold.stamp, 'AAAAAA=='), /check constraint/);
  await probe(cold.stamp, '/9j/AA==');
  assert.equal((await probe()).jpg, '/9j/AA==');
  await role(1);
  assert.deepEqual(await batch(),{[ids[1]]:'/9j/AA=='});
  assert.deepEqual(await batch(ids.slice(0,3)),{});
  await role(3);
  assert.deepEqual(await batch(),{});
  await role(1);
  await exec("set test.email='stale@example.invalid'");
  assert.deepEqual(await batch(),{});
  await exec("reset role;update auth.sessions set not_after=now()");
  await role(1);
  assert.deepEqual(await batch(),{});
  await exec("reset role;update auth.sessions set not_after=null;update auth.users set banned_until=now()+interval '1 day'");
  await role(1);
  assert.deepEqual(await batch(),{});
  await exec("reset role;update auth.users set banned_until=null;update pet_reports set status='reunited'");
  await role(0);
  assert.deepEqual(await batch(),{});
  await exec("reset role;update pet_reports set status='active'");
  await exec("reset role;update storage.objects set version='v2'");
  assert.equal(await probe(cold.stamp), null);
  assert.equal((await probe()).jpg, null);
  await role(0);
  assert.deepEqual(await batch(),{});
  await exec("reset role; update pet_reports set status='reunited'");
  assert.equal(await probe(), null);
  console.log('PASS card privileges, miss, write, hit, malformed bytes, version change and closure');
  await db.close();
})().catch(e => { console.error(e.message); process.exitCode = 1; });
