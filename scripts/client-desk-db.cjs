const assert = require('node:assert/strict');
(async () => {
  const { db, ids, as, sql, value } = await require('./pilot-db.cjs')();
  await db.exec(
    'reset role;' + require('fs').readFileSync('supabase/ops/client_directory.sql', 'utf8'),
  );
  const call = async (op, args = {}) =>
    (await db.query('select client_desk($1,$2) as v', [op, args])).rows[0].v;
  const email = 'user1@example.invalid';
  await as('anon');
  await assert.rejects(call('queue'));
  await as(0);
  await assert.rejects(sql('select * from beacon_pilot.client_invites'));
  await sql(
    "insert into provider_profiles(business,role,sector,town) values('Sample','Manager','Clinic','Test')",
  );
  assert.equal(await call('create', { email }), null);
  await db.exec(
    "reset role;insert into verified_places values('test',now()+interval '1 day');insert into beacon_pilot.directory select account,'test',business from provider_profiles",
  );
  await as(0);
  let id = await call('create', { email });
  assert(id);
  assert.equal(await call('create', { email }), null);
  await as(2);
  assert.equal(await call('preview', { id }), null);
  assert.equal(await call('decline', { id }), null);
  await as(1);
  assert(await call('decline', { id }));
  assert.equal(await call('preview', { id }), null);
  await as(0);
  id = await call('create', { email });
  await db.exec(
    "reset role;update beacon_pilot.client_invites set expires=now()-interval '1 hour'",
  );
  await as(1);
  assert.equal(await call('preview', { id }), null);
  await as(0);
  id = await call('create', { email });
  assert(await call('cancel', { id }));
  await as(1);
  assert.equal(await call('preview', { id }), null);
  await as(0);
  id = await call('create', { email });
  await as(1);
  const { expires, ...info } = await call('preview', { id });
  await sql(
    `insert into pet_care(owner_id,pets) values(auth.uid(),'[{"id":"${ids[3]}","name":"Maple","species":"dog","medication":"secret"}]')`,
  );
  const args = {
    id,
    pet: ids[3],
    identity: { ...info, name: 'Maple', species: 'dog' },
    client: 'QA Pat',
    agree: true,
  };
  for (const bad of [
    { pet: ids[4] },
    { agree: false },
    { identity: { ...args.identity, name: 'Other' } },
  ])
    assert.equal(await call('accept', { ...args, ...bad }), null);
  await assert.rejects(call('accept', { ...args, portrait: 'https://invalid' }));
  assert(await call('accept', { ...args, portrait: 'A'.repeat(16384) }));
  assert.equal(await call('accept', args), null);
  await as(0);
  const [row] = await call('list', { term: 'pat' });
  assert.equal(row.portrait.length, 16384);
  assert(
    row.client === 'QA Pat' &&
      !JSON.stringify(row).includes('secret') &&
      !JSON.stringify(row).includes(email),
  );
  const day = await value("select (now() at time zone 'Africa/Johannesburg')::date::text");
  const visit = { id: row.id, version: row.version, day, service: 'Consultation' };
  assert.equal(await call('visit', { ...visit, day: '2099-01-01' }), null);
  assert(await call('visit', visit));
  assert.equal(await call('visit', visit), false);
  assert.equal((await call('list', { id: row.id }))[0].history.length, 1);
  assert.deepEqual(await call('list', { filter: 'new' }), []);
  assert(await call('visit',{...visit,service:'Grooming'}));
  assert.deepEqual(await call('list',{filter:'repeat'}),[]);
  assert.equal((await call('list'))[0].client_days,1);
  await db.exec(`reset role;begin;
    update beacon_pilot.pet_links set linked_at=now()-interval '100 days',service_allowed=true,due='${day}'::date-1;
    update beacon_pilot.client_visits set visited='${day}'::date-2;
    insert into beacon_pilot.client_visits(link_id,visited,service)
    select '${row.id}','${day}'::date-n,'Daycare' from generate_series(3,26) n;`);
  await as(0);
  assert.equal((await call('list',{filter:'past'})).length,1);
  assert.equal((await call('list',{filter:'today'})).length,0);
  assert.equal((await call('list',{filter:'repeat'}))[0].client_days,25);
  for(const [page,size] of [[0,11],[1,10],[2,5]]){
    const item=(await call('list',{id:row.id,page}))[0];
    assert.equal(item.pet_days,25);
    assert.equal(item.history.length,size);
  }
  await db.exec("reset role;update beacon_pilot.pet_links set due='"+day+"'");
  await as(0);
  assert.equal((await call('list',{filter:'today'})).length,1);
  assert.equal((await call('list',{filter:'past'})).length,0);
  assert(await call('visit',visit));
  assert.equal((await call('list'))[0].due,null);
  await db.exec('reset role;update beacon_pilot.pet_links set service_allowed=false');
  await as(0);
  assert.equal((await call('list'))[0].due,null);
  await db.exec('reset role;rollback');
  console.log('PASS 25 dates, same-day grouping, history paging, South African due/overdue and subsequent visit');
  await as(2);
  assert.equal(await call('visit', visit), null);
  assert.equal(await call('list', { id: row.id }), null);
  await sql(
    "insert into provider_profiles(business,role,sector,town) values('Other','Manager','Clinic','Other')",
  );
  await db.exec(
    "reset role;insert into verified_places values('other',now()+interval '1 day');insert into beacon_pilot.directory select account,'other',business from provider_profiles where business='Other'",
  );
  await as(2);
  assert.deepEqual(await call('list', { id: row.id }), []);
  assert.equal(await call('visit', visit), null);
  await as(0);
  await db.exec("set test.email='stale@example.invalid'");
  await assert.rejects(call('list'), /Unavailable/);
  await db.exec("reset role;update verified_places set valid_until=now()-interval '1 hour'");
  await as(0);
  assert.equal(await call('list'), null);
  await db.exec(
    "reset role;update verified_places set valid_until=now()+interval '1 day';update beacon_pilot.plans set started=now()-interval '91 days'",
  );
  await as(0);
  assert.equal(await call('visit', { ...visit, service: 'Other' }), null);
  assert.equal((await call('list')).length, 1);
  await as(1);
  assert(await value("select pet_connections('unlink','" + row.id + "',null,null,0)"));
  await as(0);
  assert.deepEqual(await call('list', { id: row.id }), []);
  assert((await call('queue')).some((r) => r.state === 'Disconnected' && !r.email));
  console.log(
    'PASS direct consent, privacy, binding, expiry, cancellation, decline, replay, visit scope, trial, verification and unlink',
  );
  await db.exec('reset role;begin;revoke execute on function public.client_desk(text,jsonb),beacon_pilot.client_desk(text,jsonb) from authenticated;');
  assert.equal(await value("select has_function_privilege('authenticated','public.client_desk(text,jsonb)','execute')"),false);
  assert.equal(await value("select has_function_privilege('authenticated','beacon_pilot.client_desk(text,jsonb)','execute')"),false);
  await db.exec('rollback');
  assert.equal(await value("select has_function_privilege('authenticated','public.client_desk(text,jsonb)','execute')"),true);
  await db.close();
})().catch((e) => {
  console.error(e.message, e.stack.slice(0, 480));
  process.exitCode = 1;
});
