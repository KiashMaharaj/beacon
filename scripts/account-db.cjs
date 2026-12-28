const assert = require('node:assert/strict');
(async () => {
  const { db, as, sql, ids, value } = await require('./pilot-db.cjs')();
  const call = async (op, val = null) =>
    (await db.query('select account_setting($1,$2) v', [op, val])).rows[0].v;
  const profile = () =>
    sql(
      "insert into provider_profiles(business,role,sector,town) values('Sample','Owner','Clinic','Durban')",
    );
  const invite = () =>
    value(
      "insert into care_requests(business,service,owner_email,items) values('Sample','Clinic','user1@example.invalid','{Vaccination}') returning id",
    );
  await db.exec('set role anon');
  await assert.rejects(call('portrait'));
  await as(3);
  await assert.rejects(call('plan'));
  await as(0);
  await assert.rejects(call('plan'));
  await assert.rejects(sql('select * from beacon_pilot.portraits'));
  await assert.rejects(sql('update beacon_pilot.plans set started=now()'));
  const rgb = 'A'.repeat(65536);
  await assert.rejects(call('save', 'file'));
  await assert.rejects(call('save', '%'.repeat(65536)));
  assert.equal((await call('save', rgb)).pixels, rgb);
  await as(1);
  assert.equal((await call('portrait', ids[0])).pixels, null);
  await call('detach', ids[0]);
  await as(0);
  assert.equal((await call('portrait')).pixels, rgb);
  await call('save', 'B'.repeat(65536));
  await call('detach');
  assert.equal((await call('portrait')).pixels, null);
  await db.exec('reset role');
  assert.equal(
    await value(
      'select count(*)::int from beacon_pilot.portraits where detached is not null',
    ),
    2,
  );
  await as(0);
  await profile();
  const first = await call('plan');
  assert(first.active && first.manage);
  assert(Math.abs(Date.parse(first.ends) - Date.now() - 90 * 86400000) < 60000);
  const url = 'https://www.google.com/maps/place/Test+Clinic';
  assert.equal((await call('listing', url)).listing, url);
  for (const bad of [
    url + '?next=x',
    url + '/../url',
    'https://www.google.com.evil.invalid/maps/place/X',
    'https://maps.app.goo.gl/abc',
  ])
    await assert.rejects(call('listing', bad));
  await as(1);
  await sql(
    "insert into provider_profiles(business,role,sector,town) values('Staff','Authorised staff','Clinic','Durban')",
  );
  await sql("update provider_profiles set role='Owner'");
  assert.equal((await call('plan')).manage, false);
  await assert.rejects(call('listing', url));
  await as(2);
  await profile();
  assert.equal((await call('plan', ids[0])).listing, null);
  await call('preference', 'decline');
  await as(0);
  assert.equal((await call('plan')).preference, 'undecided');
  assert.equal((await call('listing')).listing, null);
  await sql("update provider_profiles set role='Authorised staff'");
  await assert.rejects(call('listing', url));
  await assert.rejects(call('preference', 'pro'));
  await sql("update provider_profiles set role='Manager'");
  const request = await invite();
  await db.exec(
    `reset role;update beacon_pilot.plans set started=now()-interval '91 days' where account='${ids[0]}'`,
  );
  await as(0);
  assert.equal((await call('preference', 'pro')).active, false);
  await assert.rejects(call('preference', 'paid'));
  await assert.rejects(invite());
  await db.exec(`reset role;insert into beacon_pilot.pet_links(source_request,owner_id,provider_id,pet_key,snapshot)
 values(gen_random_uuid(),'${ids[1]}','${ids[0]}',gen_random_uuid(),'{}')`);
  await assert.rejects(
    sql('update beacon_pilot.pet_links set last_sent=now()'),
  );
  await as(0);
  assert.equal(
    await value(
      "select count(*)::int from care_requests where id='" + request + "'",
    ),
    1,
  );
  await sql("update provider_profiles set town='Queensburgh'");
  assert.equal((await call('plan')).active, false);
  assert.equal((await call('save', rgb)).pixels, rgb);
  await as(2);
  assert((await call('plan')).active);
  console.log(
    'PASS private portraits, retained bytes, URL checks, staff and tenant isolation, trial expiry, no paid activation, existing share access',
  );
  await db.close();
})().catch((e) => {
  console.error(
    e.message.slice(0, 100),
    e.stack?.match(/account-db.cjs:[0-9]+/g),
  );
  process.exitCode = 1;
});
