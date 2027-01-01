const assert = require('node:assert/strict');
async function setup() {
  const fixture = await require('./pilot-db.cjs')();
  const { db, ids } = fixture;
  await db.exec(
    `reset role;
    create table auth.sessions(id uuid primary key,user_id uuid,not_after timestamptz);
    insert into auth.sessions select id,id,null from auth.users;
    create or replace function auth.jwt() returns jsonb language sql stable as $$
      select jsonb_build_object('email',current_setting('test.email',true),'session_id',auth.uid()) $$;` +
      require('fs').readFileSync('supabase/ops/pet_family.sql', 'utf8'),
  );
  const pet = {
    id: ids[3],
    name: 'Maple',
    species: 'dog',
    breed: '',
    chip: '',
    colour: '',
    birth: '',
    clinic: '',
    medication: 'PRIVATE',
    events: [
      {
        id: ids[2],
        title: 'Vaccination · Example',
        date: '2026-06-04',
        time: '16:00',
        source: 'PRIVATE',
        provider: { name: 'PRIVATE', kind: 'Clinic' },
        treatment: { category: 'Vaccination', product: 'Example' },
      },
      { id: ids[1], title: 'PRIVATE', source: 'PRIVATE', date: '2026-04-03' },
    ],
  };
  await db.query('insert into public.pet_care(owner_id,pets) values($1,$2)', [
    ids[0],
    JSON.stringify([pet, { ...pet, id: ids[4], name: 'PRIVATE', events: [] }]),
  ]);
  return { ...fixture, pet };
}
module.exports = setup;
if (require.main === module)
  (async () => {
    const { db, ids, pet, as, sql, value } = await setup();
    const rpc = async (op, args = {}) =>
      (await db.query('select pet_family($1,$2) as v', [op, args])).rows[0].v;
    const offer = { pet: pet.id, email: 'user1@example.invalid', label: 'Sam', agree: true };
    await as('anon');
    await assert.rejects(rpc('list'));
    await as(0);
    await assert.rejects(sql('select * from beacon_pilot.family_links'));
    assert.equal(await rpc('invite', { ...offer, agree: false }), null);
    const expired = await rpc('invite', offer);
    assert(expired);
    await db.exec("reset role;update beacon_pilot.family_links set expires=now()-interval '1 day'");
    await as(1);
    assert.equal(
      await rpc('accept', { id: expired, name: 'Maple', species: 'dog', agree: true }),
      null,
    );
    await as(0);
    const id = await rpc('invite', offer);
    assert(id);
    const accept = { id, name: 'Maple', species: 'dog', agree: true };
    await as(2);
    assert.equal(await rpc('preview', { id }), null);
    assert.equal(await rpc('accept', accept), null);
    await as(1);
    assert.equal((await rpc('preview', { id })).name, 'Maple');
    assert.equal(await rpc('view', { id }), null);
    assert.equal(await rpc('accept', { ...accept, agree: false }), null);
    assert.equal(await rpc('accept', accept), id);
    assert.equal(await rpc('accept', accept), null);
    assert.equal(await value('select count(*)::int from pet_care'), 0);
    assert.equal(await rpc('manage', { pet: pet.id }), null);
    assert.equal(await rpc('invite', { ...offer, email: 'user2@example.invalid' }), null);
    const view = await rpc('view', { id });
    assert.equal(view.events.length, 1);
    assert(!JSON.stringify([view, await rpc('list')]).includes('PRIVATE'));
    const given = { id, entry: ids[2], date: '2026-06-03', revision: view.revision, agree: true };
    for (const change of [
      { revision: 0 },
      { entry: ids[1] },
      { date: '2099-01-01' },
      { agree: false },
    ])
      assert.equal(await rpc('given', { ...given, ...change }), null);
    await as(2);
    assert.equal(await rpc('view', { id }), null);
    assert.equal(await rpc('given', given), null);
    await as(1);
    await db.exec("set test.email='other@example.invalid'");
    assert.equal(await rpc('list'), null);
    await as(1);
    await db.exec(
      "reset role;update auth.users set banned_until=now()+interval '1 day' where id=auth.uid()",
    );
    await as(1);
    assert.equal(await rpc('view', { id }), null);
    await db.exec('reset role;update auth.users set banned_until=null where id=auth.uid()');
    await as(0);
    await sql(
      "update pet_care set revision=revision+1,pets=jsonb_set(pets,'{1,name}',to_jsonb('Other'::text))",
    );
    await as(1);
    assert.equal((await rpc('view', { id })).revision, view.revision);
    await as(0);
    await sql(
      "update pet_care set revision=revision+1,pets=jsonb_set(pets,'{0,events,0,date}',to_jsonb('2026-06-05'::text))",
    );
    await as(1);
    const updated = await rpc('view', { id });
    assert.equal(updated.events[0].by, 'Owner');
    assert.notEqual(updated.revision, view.revision);
    assert.equal(await rpc('given', given), null);
    given.revision = updated.revision;
    assert.equal(await rpc('given', given), true);
    assert.equal(await rpc('given', given), null);
    assert.equal(
      await rpc('given', { ...given, revision: (await rpc('view', { id })).revision }),
      null,
    );
    await as(0);
    const owner = await rpc('manage', { pet: pet.id });
    assert.equal(owner.events[0].by, 'Sam');
    assert(owner.events[0].at);
    assert.equal(owner.events[0].done, given.date);
    assert.equal(await value("select pets#>>'{0,events,0,source}' from pet_care"), 'PRIVATE');
    assert.equal(
      (await sql('update pet_care set revision=2 where revision=1 returning *')).length,
      0,
    );
    await assert.rejects(sql('update pet_care set revision=1'));
    assert(await rpc('revoke', { id }));
    await as(1);
    assert.equal(await rpc('view', { id }), null);
    assert.deepEqual(await rpc('list'), []);
    assert.equal(await rpc('given', given), null);
    await as(0);
    accept.id = await rpc('invite', offer);
    await as(1);
    assert(await rpc('accept', accept));
    assert(await rpc('leave', { id: accept.id }));
    assert.equal(await rpc('view', { id: accept.id }), null);
    await as(0);
    accept.id = await rpc('invite', offer);
    await sql('update pet_care set revision=revision+1,pets=pets-0');
    await as(1);
    assert.equal(await rpc('accept', accept), null);
    await db.exec("reset role;update auth.sessions set not_after=now()-interval '1 day'");
    await as(1);
    assert.equal(await rpc('list'), null);
    console.log(
      'PASS family isolation, consent, dates, attribution, stale writes, revocation and expiry',
    );
    await db.close();
  })().catch((e) => {
    console.error(e.message, e.where, e.stack?.slice(0, 380));
    process.exitCode = 1;
  });
