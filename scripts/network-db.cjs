const assert = require('node:assert/strict');
const setup = require('./pilot-db.cjs');
(async () => {
  const { db, sql, as, ids, value } = await setup();
  const call = async (op, target = null, choice = null) =>
    (await db.query('select public.care_network($1,$2,$3) as state', [op, target, choice])).rows[0]
      .state;
  const option = (op, choice) => call(op, null, choice);
  const points = async () => (await call('settings')).points;
  const provider = async (i) => {
    await as(i);
    await sql(
      "insert into provider_profiles(business,role,sector,town) values('Fictional','Manager','Clinic','Demo')",
    );
    await option('provider', 'true');
    await option('suggest', 'fictional' + i);
    await assert.rejects(
      sql("insert into beacon_pilot.directory values(auth.uid(),'fake','Fictional')"),
    );
  };
  const verify = async (i) => {
    await db.exec(
      `reset role;insert into verified_places values('fictional${i}',now()+interval '1 month');insert into beacon_pilot.directory values('${ids[i]}','fictional${i}','Fictional')`,
    );
    await as(i);
  };
  const reviewed = async (i) => {
    await as(i);
    const id = await value(
      "insert into care_requests(business,service,owner_email,items) values('Fictional','Clinic','user1@example.invalid','{Checkup}') returning id",
    );
    await assert.rejects(call('offer', id));
    await assert.rejects(call('remind', id));
    await as(1);
    assert(await value(`select accept_record_invite('${id}')`));
    await assert.rejects(call('remind', id));
    await as(i);
    await call('remind', id);
    await assert.rejects(call('remind', id));
    await as(1);
    assert((await call('read', id)).reminded);
    assert.equal((await option('inbox', id))[id], 'Reminder');
    await sql(
      `update care_requests set stage='Submitted',packet='{"pet":"Example · dog"}' where id='${id}'`,
    );
    await as(i);
    await sql(`update care_requests set stage='Reviewed' where id='${id}'`);
    return id;
  };
  const date = await value('select (current_date+30)::text');
  const history = async (cursor = null) =>
    (await db.query('select visit_history($1) as entries', [cursor])).rows[0].entries;
  const follow = async (op, target = null, day = null, pet = null) =>
    (await db.query('select care_followup($1,$2,$3,$4) as result', [op, target, day, pet])).rows[0]
      .result;
  await db.exec('set role anon');
  await assert.rejects(follow('pending'));
  await assert.rejects(history());
  await assert.rejects(call('settings'));
  await provider(0);
  assert.deepEqual(await call('directory'), []);
  const id = await reviewed(0);
  await assert.rejects(call('offer', id));
  await assert.rejects(follow('propose', id, date));
  await verify(0);
  await assert.rejects(follow('propose', id, '2001-01-01'));
  await follow('propose', id, date);
  await assert.rejects(follow('accept', id, date, ids[1]));
  await assert.rejects(follow('propose', id, date));
  await as(2);
  await assert.rejects(sql('select * from beacon_pilot.followups'));
  assert.deepEqual(await follow('pending'), []);
  for (const op of ['read', 'accept', 'decline', 'withdraw'])
    await assert.rejects(follow(op, id, date, ids[1]));
  await as(1);
  assert.equal((await follow('pending'))[0].id, id);
  await sql(
    `insert into pet_care(owner_id,pets) values(auth.uid(),'[{"id":"${ids[1]}","name":"Example","species":"dog","events":[]}]')`,
  );
  await assert.rejects(follow('accept', id, date, ids[2]));
  await assert.rejects(follow('accept', id, '2030-10-12', ids[1]));
  await assert.rejects(follow('withdraw', id));
  assert.equal((await follow('accept', id, date, ids[1])).decision, 'accepted');
  assert.equal(await value("select pets#>>'{0,events,0,provider,id}' from pet_care"), 'fictional0');
  assert.equal(await value('select revision from pet_care'), 2);
  await assert.rejects(follow('accept', id, date, ids[1]));
  assert.deepEqual(await follow('pending'), []);
  assert.equal(await points(), 0);
  for (const op of ['withdraw', 'decline']) {
    const second = await reviewed(0);
    await follow('propose', second, date);
    await as(1);
    await assert.rejects(follow('accept', second, date, ids[1]));
    if (op === 'withdraw') await as(0);
    await follow(op, second);
    await as(1);
    await assert.rejects(follow('accept', second, date, ids[1]));
    await sql(`delete from care_requests where id='${second}'`);
  }
  await as(0);
  assert.equal(await value('select count(*)::int from pet_care'), 0);
  assert.deepEqual(await call('directory'), [{ id: 'fictional0', points: true }]);
  await option('provider', 'false');
  await assert.rejects(call('offer', id));
  await option('provider', 'true');
  await call('offer', id);
  await assert.rejects(call('offer', id));
  await assert.rejects(call('confirm', id));
  await as(2);
  assert.deepEqual(await option('inbox', id), {});
  for (const op of ['read', 'remind', 'cancel', 'confirm']) await assert.rejects(call(op, id));
  await as(1);
  await assert.rejects(option('provider', 'true'));
  await assert.rejects(call('confirm', id));
  await option('owner', 'true');
  await call('confirm', id);
  await assert.rejects(call('confirm', id));
  assert.equal(await points(), 1);
  await provider(2);
  await verify(2);
  const next = await reviewed(2);
  await call('offer', next);
  await as(1);
  await call('confirm', next);
  assert.equal(await points(), 2);
  assert.deepEqual(
    (await history()).map((x) => x.id),
    [next, id],
  );
  assert.equal((await history(next))[0].id, id);
  await as(0);
  assert.deepEqual(await history(), []);
  await as(1);
  await call('cancel', id);
  assert.equal((await history(next))[0].cancelled, true);
  await assert.rejects(call('confirm', id));
  assert.equal(await points(), 1);
  await sql(`delete from care_requests where id='${next}'`);
  assert.equal(await points(), 0);
  await as(0);
  const expired = await reviewed(0);
  await follow('propose', expired, date);
  await db.exec(
    "reset role; update verified_places set valid_until=now()-interval '1 day' where place_id='fictional0'",
  );
  await as(1);
  assert.deepEqual(await follow('pending'), []);
  assert.deepEqual(await follow('read', expired), {});
  await assert.rejects(follow('accept', expired, date, ids[1]));
  await db.exec(
    `reset role;update verified_places set valid_until=now()+interval '1 day' where place_id='fictional0';alter table care_requests disable trigger validate_care_request;update care_requests set expires_at=now()-interval '1 hour' where id='${expired}';alter table care_requests enable trigger validate_care_request`,
  );
  await as(1);
  await assert.rejects(follow('read', expired));
  await assert.rejects(follow('decline', expired));
  await sql(`delete from care_requests where id='${id}'`);
  assert.equal(await value("select pets#>>'{0,events,0,origin}' from pet_care"), 'provider');
  await as(0);
  await sql("update provider_profiles set business='Renamed'");
  assert.equal((await call('settings')).verified, null);
  await db.close();
  console.log(
    'PASS private suggestions, approval, reminder limits, role isolation, dual opt-in, replay, multi-provider credits, cancellation and deletion',
  );
})().catch((e) => {
  console.error(e.message, e.where);
  process.exitCode = 1;
});
