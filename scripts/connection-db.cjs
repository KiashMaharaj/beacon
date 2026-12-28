const assert = require('node:assert/strict');
(async () => {
  const { db, as, ids, sql, value } = await require('./pilot-db.cjs')();
  const call = async (op, target = null, pet = null, consent = null) =>
    (
      await db.query('select pet_connections($1,$2,$3,$4,0) v', [
        op,
        target,
        pet,
        consent,
      ])
    ).rows[0].v;
  await as(0);
  await sql(
    "insert into provider_profiles(business,role,sector,town) values('Sample','Manager','Clinic','Test')",
  );
  const create = () =>
    value(
      "insert into care_requests(business,service,owner_email,items) values('Sample','Clinic','user1@example.invalid','{Vaccination}') returning id",
    );
  const id = await create(),
    expired = await create();
  assert.equal(await call('offer', id), null);
  await db.exec(
    "reset role;insert into verified_places values('fictional-test',now()+interval '1 day');insert into beacon_pilot.directory select account,'fictional-test',business from provider_profiles;set role anon",
  );
  await assert.rejects(call('mine'));
  await as(3);
  await assert.rejects(call('mine'));
  await as(0);
  const info = await call('offer', id);
  assert.equal(info.business, 'Sample');
  await assert.rejects(sql('select * from beacon_pilot.pet_links'));
  await as(2);
  assert.equal(await call('offer', id), null);
  assert.equal(await value("select accept_record_invite('" + id + "')"), false);
  await as(1);
  await sql(
    "insert into provider_profiles(business,role,sector,town) values('Dual','Manager','Clinic','Test')",
  );
  await sql(
    `insert into pet_care(owner_id,pets) values(auth.uid(),'[{"id":"${ids[3]}","name":"Maple","species":"dog","notes":"private"}]')`,
  );
  const consent = { ...info, name: 'Maple', species: 'dog' };
  const link = (target = id, pet = ids[3], payload = consent) =>
    call('link', target, pet, payload);
  assert.equal(await link(), null);
  for (const key of [id, expired])
    assert.equal(
      await value("select accept_record_invite('" + key + "')"),
      true,
    );
  await db.exec(
    `reset role;alter table care_requests disable trigger validate_care_request;update care_requests set expires_at=now()-interval '1 hour' where id='${expired}';alter table care_requests enable trigger validate_care_request`,
  );
  await as(1);
  assert.equal(await link(expired), null);
  assert.equal(await link(id, ids[2]), null);
  assert.equal(await link(id, ids[3], { ...consent, business: 'Other' }), null);
  assert.equal(await link(), true);
  assert.equal(await link(), null);
  const [item] = await call('mine');
  assert(item.active);
  assert.deepEqual(await call('roster'), []);
  await as(2);
  assert.deepEqual(await call('roster'), []);
  assert.equal(await call('unlink', item.id), false);
  await as(0);
  const [row] = await call('roster');
  assert.deepEqual(Object.keys(row).sort(), [
    'due',
    'id',
    'missing',
    'name',
    'service',
    'since',
    'species',
    'version',
  ]);
  const action = (op, version, extra = {}) =>
    call(op, item.id, null, { version, ...extra });
  const now = await value(
    "select (now() at time zone 'Africa/Johannesburg')::date::text",
  );
  const current = async (op) => (await call(op))[0];
  assert.equal(await action('send', row.version, { due: now }), false);
  assert.equal(await action('enable', row.version), false);
  await as(2);
  assert.equal(await action('missing', row.version), false);
  await as(1);
  assert.equal(await action('enable', row.version), true);
  assert.equal(await action('missing', row.version), false);
  assert.equal(await action('missing', (await current('mine')).version), true);
  const v = (await current('mine')).version;
  assert.equal(await action('send', v, { due: now }), false);
  await as(2);
  assert.equal(await action('send', v, { due: now }), false);
  await as(0);
  assert((await current('roster')).missing);
  assert.equal(await action('send', v, { due: '2000-01-01' }), false);
  assert.equal(await action('send', v, { due: now, text: 'promo' }), false);
  assert.equal(await action('send', v, { due: now }), true);
  assert.equal(await action('send', v, { due: now }), false);
  await as(1);
  assert.equal((await current('mine')).due, now);
  await as(0);
  assert.equal(
    await action('withdraw', (await current('roster')).version),
    true,
  );
  assert.equal(
    await action('send', (await current('roster')).version, { due: now }),
    false,
  );
  await as(1);
  assert.equal((await current('mine')).due, null);
  assert.equal(await action('clear', (await current('mine')).version), true);
  assert.equal(await action('disable', (await current('mine')).version), true);
  await as(0);
  assert.equal((await current('roster')).missing, null);
  assert.equal((await current('roster')).service, false);
  assert.equal(row.name, 'Maple');
  assert.equal(await call('unlink', item.id), false);
  await db.exec(
    "reset role;update verified_places set valid_until=now()-interval '1 day'",
  );
  await as(0);
  assert.deepEqual(await call('roster'), []);
  await as(1);
  assert.equal((await call('mine'))[0].active, false);
  assert.equal(await call('unlink', item.id), true);
  await db.exec(
    "reset role;update verified_places set valid_until=now()+interval '1 day'",
  );
  await as(1);
  assert.equal(await link(), null);
  await as(0);
  assert.deepEqual(await call('roster'), []);
  const next = await create();
  await as(1);
  assert.equal(
    await value("select accept_record_invite('" + next + "')"),
    true,
  );
  assert.equal(await link(next), true);
  const another = await current('mine');
  const change = (op, version) =>
    call(op, another.id, null, {
      version,
      ...(op === 'send' ? { due: now } : {}),
    });
  assert.equal(await change('enable', another.version), true);
  await as(0);
  const token = (await current('roster')).version;
  assert.equal(await change('send', token), false); // reconnect cannot reset limit
  await db.exec(`reset role;update beacon_pilot.pet_links set last_sent=now()-interval '8 days' where revoked_at is not null;
  insert into beacon_pilot.pet_links(source_request,owner_id,provider_id,pet_key,snapshot,last_sent,revoked_at)
   select gen_random_uuid(),owner_id,provider_id,gen_random_uuid(),snapshot,now(),now()
   from beacon_pilot.pet_links cross join generate_series(1,20) where revoked_at is null`);
  await as(0);
  assert.equal(await change('send', token), false);
  await db.exec(
    "reset role;update beacon_pilot.pet_links set last_sent=now()-interval '8 days' where revoked_at is not null",
  );
  await as(0);
  assert.equal(await change('send', token), true);
  await as(1);
  assert.equal(await change('disable', (await current('mine')).version), true);
  assert.equal((await current('mine')).due, null);
  assert.equal(
    await change('disconnect', (await current('mine')).version),
    false,
  );
  await as(0);
  assert.equal(
    await change('disconnect', (await current('roster')).version),
    true,
  );
  await as(1);
  assert.deepEqual(await call('mine'), []);
  console.log(
    'PASS verified QR, dual roles, isolation, stale consent, expiry, projection, verification lapse, unlink and replay',
  );
  await db.close();
})().catch((e) => {
  console.error(e.message, e.stack?.split('\n').slice(1, 3));
  process.exitCode = 1;
});
