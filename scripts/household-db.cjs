const assert = require('node:assert/strict');
async function setup() {
  const f = await require('./family-db.cjs')(),
    { db, ids, pet } = f;
  await db.exec(require('fs').readFileSync('supabase/ops/household.sql', 'utf8'));
  const ivy = {
    ...pet,
    id: ids[0],
    name: 'Ivy',
    species: 'cat',
    events: [{ ...pet.events[0], id: ids[4] }],
  };
  await db.query('update public.pet_care set pets=pets||$1::jsonb', [JSON.stringify([ivy])]);
  const rpc = async (op, args = {}) =>
    (await db.query('select pet_family($1,$2) as v', [op, args])).rows[0].v;
  const pets = [pet, ivy].map(({ id, name, species }) => ({ id, name, species }));
  return { ...f, pets, rpc };
}
module.exports = setup;
if (require.main === module)
  (async () => {
    const { db, as, rpc, pets, sql, value } = await setup();
    const offer = { pets, email: 'user1@example.invalid', label: 'Sam', agree: true };
    await as('anon');
    await assert.rejects(rpc('house'));
    await as(0);
    await assert.rejects(sql("select beacon_pilot.family('list','{}')"));
    await assert.rejects(sql('select * from beacon_pilot.household_invites'));
    assert(await rpc('name', { name: 'The Willow family' }));
    for (const bad of [[], [pets[0], pets[0]], [pets[0], { ...pets[1], name: 'Fake' }]])
      assert.equal(await rpc('offer', { ...offer, pets: bad }), null);
    assert.equal((await rpc('house')).members.length, 0);
    const expired = await rpc('offer', offer);
    assert(expired);
    await db.exec("reset role;update beacon_pilot.family_links set expires=now()-interval '1 day'");
    await as(1);
    assert.equal(await rpc('review', { id: expired }), null);
    await as(0);
    let id = await rpc('offer', offer);
    assert(id);
    const first = (await rpc('house')).members[0].pets[0].id;
    await as(2);
    for (const op of ['review', 'join', 'end'])
      assert.equal(await rpc(op, { id, agree: true }), null);
    await as(1);
    assert.equal(
      await rpc('accept', { id: first, agree: true, name: 'Maple', species: 'dog' }),
      null,
    );
    const review = await rpc('review', { id });
    assert.equal(review.pets.length, 2);
    assert.equal(await rpc('join', { id, review, agree: false }), null);
    assert.equal(await rpc('join', { id, review: { ...review, pets: [] }, agree: true }), null);
    assert.deepEqual(await rpc('list'), []);
    assert.equal(await rpc('join', { id, review, agree: true }), id);
    assert.equal(await rpc('join', { id, review, agree: true }), null);
    const house = await rpc('house');
    assert.equal(house.shared[0].pets.length, 2);
    assert(!/PRIVATE|@/.test(JSON.stringify(house)));
    await as(0);
    await sql(
      "update pet_care set revision=revision+1,pets=pets||jsonb_build_array(jsonb_build_object('id',gen_random_uuid(),'name','Future','events','[]'::jsonb))",
    );
    await as(1);
    assert.equal((await rpc('list')).length, 2);
    await as(0);
    assert(await rpc('revoke', { id: first }));
    await as(1);
    assert.equal((await rpc('list')).length, 1);
    assert.equal(await rpc('view', { id: first }), null);
    assert(await rpc('end', { id }));
    assert.deepEqual(await rpc('list'), []);
    await as(0);
    id = await rpc('offer', offer);
    assert(await rpc('end', { id }));
    await as(1);
    assert.equal(await rpc('review', { id }), null);
    await as(0);
    assert.equal(await value('select jsonb_array_length(pets) from pet_care'), 4);
    console.log(
      'PASS group consent, atomic rollback, expiry, wrong role, replay, future pets, revoke, leave, cancel',
    );
    await db.close();
  })().catch((e) => {
    console.error(e.message, e.where, e.stack.slice(0, 300));
    process.exitCode = 1;
  });
