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
      `update care_requests set stage='Submitted',packet='{"pet":"Example"}' where id='${id}'`,
    );
    await as(i);
    await sql(`update care_requests set stage='Reviewed' where id='${id}'`);
    return id;
  };
  await db.exec('set role anon');
  await assert.rejects(call('settings'));
  await provider(0);
  assert.deepEqual(await call('directory'), []);
  const id = await reviewed(0);
  await assert.rejects(call('offer', id));
  await verify(0);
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
  await call('cancel', id);
  await assert.rejects(call('confirm', id));
  assert.equal(await points(), 1);
  await sql(`delete from care_requests where id='${next}'`);
  assert.equal(await points(), 0);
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
