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
  assert.deepEqual(Object.keys(row).sort(), ['name', 'since', 'species']);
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
  console.log(
    'PASS verified QR, dual roles, isolation, stale consent, expiry, projection, verification lapse, unlink and replay',
  );
  await db.close();
})().catch((e) => {
  console.error(e.message, e.stack?.split('\n').slice(1, 3));
  process.exitCode = 1;
});
