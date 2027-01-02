const assert = require('node:assert/strict');
(async () => {
  const { db, as, rpc, pets, ids, sql } = await require('./household-db.cjs')();
  await db.exec(require('fs').readFileSync('supabase/ops/family_portraits.sql', 'utf8'));
  const get = async (id, op = 'read', version) =>
    (await db.query('select family_portraits($1,$2) as r', [op, { id, version, agree: true }]))
      .rows[0].r;
  const share = async (id) => get(id, 'share', (await get(id)).version);
  const save = async (c) => db.query("select account_setting('save',$1)", [c.repeat(65536)]);
  await as('anon');
  await assert.rejects(get());
  await as(0);
  await assert.rejects(sql('select * from beacon_pilot.family_portrait_choices'));
  await assert.rejects(sql('select * from beacon_pilot.portraits'));
  assert(await rpc('name', { name: 'Maple' }));
  const offer = async (n) =>
    rpc('offer', {
      email: 'user' + n + '@example.invalid',
      label: 'Helper ' + n,
      pets,
      agree: true,
    });
  const join = async (id) =>
    assert.equal(
      await rpc('join', {
        id,
        review: await rpc('review', { id }),
        agree: true,
      }),
      id,
    );
  const a = await offer(1),
    b = await offer(2);
  assert(a && b);
  assert.equal(await share(), null);
  await save('A');
  const old = (await get()).version;
  assert.equal((await get()).sharing, false);
  assert((await share()).sharing);
  await as(1);
  assert.equal(await get(a), null);
  await join(a);
  assert.equal((await get(a)).faces[0].slot, 'owner');
  assert.equal(await get(b), null);
  await save('B');
  assert((await share(a)).sharing);
  assert(await rpc('name', { name: 'Other' }));
  assert.equal((await get()).sharing, false);
  await as(0);
  assert.equal((await get()).faces[0].slot, a);
  await as(2);
  assert.equal(await get(b), null);
  await join(b);
  await sql('begin');
  const peers = (await get(b)).faces;
  assert.match(
    (await sql("select current_setting('response.headers') as h"))[0].h,
    /private, no-store/,
  );
  await sql('commit');
  await db.exec('reset role');
  await db.query("update auth.users set banned_until=now()+interval '1 hour' where id=$1", [
    ids[1],
  ]);
  await as(1);
  assert.equal(await get(a), null);
  await as(2);
  assert.deepEqual(
    (await get(b)).faces.map((f) => f.slot),
    ['owner'],
  );
  await db.exec('reset role');
  await db.query('update auth.users set banned_until=null where id=$1', [ids[1]]);
  await as(2);
  await sql("select set_config('test.email','wrong@example.invalid',false)");
  assert.equal(await get(b), null);
  await as(2);
  assert.equal((await get(b)).faces.length, 2);

  assert.deepEqual(
    peers.map((f) => f.slot),
    ['owner', 'peer'],
  );
  assert.deepEqual(Object.keys(peers[1]).sort(), ['pixels', 'slot']);
  await as(0);
  await get(undefined, 'stop');
  await as(1);
  assert.deepEqual((await get(a)).faces, []);
  await as(0);
  await share();
  await save('C');
  assert.equal(await get(undefined, 'share', old), null);
  await as(2);
  assert.equal((await get(b)).faces.length, 1);
  await as(1);
  await sql("select account_setting('detach',null)");
  await as(2);
  assert.deepEqual((await get(b)).faces, []);
  await as(1);
  await save('D');
  await share(a);
  assert(await rpc('end', { id: a }));
  assert.equal(await get(a), null);
  await as(0);
  assert.deepEqual((await get()).faces, []);
  const c = await offer(1);
  await as(1);
  await join(c);
  assert.equal((await get(c)).sharing, false);
  await as(0);
  await rpc('end', { id: c });
  await as(1);
  assert.equal(await get(c), null);
  await db.query('reset role');
  await db.query('update auth.sessions set not_after=now() where user_id=$1', [ids[2]]);
  await as(2);
  assert.equal(await get(b), null);
  await db.close();
  console.log(
    'PASS private-by-default, anonymous, invitation, opt-in, household isolation, peer minimization, withdrawal, replacement, removal, leave/rejoin, revoke and expired session',
  );
})().catch((e) => {
  console.error(
    e.message.slice(0, 140),
    e.stack.split('\n').find((l) => l.includes('portrait-db')),
  );
  process.exit(1);
});
