// Standalone integration suite. No live connection or environment credentials.
const assert = require('node:assert/strict');
async function setup() {
  const {db,ids,role:as}=await require('./privacy-db.cjs')(true);
  const sql = async (s) => (await db.query(s)).rows;
  const value = async (s) => Object.values((await sql(s))[0])[0];
  return { db, as, ids, sql, value };
}
module.exports = setup;
async function test() {
  const { db, as, ids, sql, value } = await setup();
  await as(0);
  const create = (n = 1) =>
    value(
      `insert into care_requests(business,service,owner_email,items) values('Sample','Clinic','user${n}@example.invalid','{Vaccination}') returning id`,
    );
  await assert.rejects(create());
  await sql(
    "insert into provider_profiles(business,role,sector,town) values('Sample','Manager','Clinic','Test')",
  );
  await assert.rejects(sql("insert into verified_places values('fake',now())"));
  const id = await create(),
    expired = await create(),
    unverified = await create(3);
  const accept = (key = id) => value(`select accept_record_invite('${key}')`);
  const visible = () => value(`select exists(select from care_requests where id='${id}')`);
  const submit = () =>
    sql(
      `update care_requests set stage='Submitted',packet='{"pet":"Maple"}' where id='${id}' returning revisions`,
    );
  await db.exec(
    `reset role;alter table care_requests disable trigger validate_care_request;update care_requests set expires_at=now()-interval '1 hour' where id='${expired}';alter table care_requests enable trigger validate_care_request;set role anon`,
  );
  await assert.rejects(accept());
  await as(3);
  assert.equal(await accept(unverified), false);
  await as(2);
  assert.equal(await accept(), false);
  assert.equal(await visible(), false);
  await db.exec("set test.email='user1@example.invalid'");
  assert.equal(await accept(), false);
  await as(1);
  assert.equal(await visible(), false);
  assert.deepEqual(await submit(), []);
  assert.equal(await accept(expired), false);
  assert.equal(await accept(), true);
  assert.equal(await accept(), false);
  assert.equal(await visible(), true);
  assert.equal(await value('select count(*)::int from provider_profiles'), 0);
  await sql(`insert into pet_care(owner_id) values('${ids[1]}')`);
  assert.deepEqual(await submit(), [{ revisions: 1 }]);
  await assert.rejects(submit());
  for(const i of [0,1]){
    async function blocked(){
      assert.equal(await visible(),false);
      assert.equal(await value('select count(*) from pet_care'),0);
      assert.equal(await value('select count(*) from provider_profiles'),0);
      assert.deepEqual(await sql(`select packet from care_requests where id='${id}'`),[]);
      assert.deepEqual(await sql(`update care_requests set feedback='Blocked' where id='${id}' returning id`),[]);
      assert.deepEqual(await sql(`delete from care_requests where id='${id}' returning id`),[]);
      const workspace=await value('select provider_workspace()');
      assert.equal(workspace.matches,0);
      assert.equal(JSON.stringify(workspace).includes('Maple'),false);
      assert.equal(JSON.stringify(workspace).includes('user1@'),false);
    }
    await as(i);
    await db.exec("set test.email='stale@example.invalid'");
    await blocked();
    for(const [field,bad,good] of [['banned_until',"now()+interval '1 hour'",'null'],['is_anonymous','true','false'],['email_confirmed_at','null','now()'],['deleted_at','now()','null']]){
      await db.exec(`reset role;update auth.users set ${field}=${bad} where id='${ids[i]}'`);
      await as(i);await blocked();
      await db.exec(`reset role;update auth.users set ${field}=${good} where id='${ids[i]}'`);
    }
    await as(i);
    assert.equal(await visible(),true);
  }
  console.log('PASS direct and workspace restrictions for stale, banned, anonymous, unconfirmed and deleted identities');
  await as(2);
  assert.equal(await visible(), false);
  assert.deepEqual(await submit(), []);
  await as(0);
  assert.equal(await value('select count(*)::int from pet_care'), 0);
  await assert.rejects(sql(`update care_requests set stage='Needs information' where id='${id}'`));
  await sql(`update care_requests set stage='Needs information',feedback='Date?' where id='${id}'`);
  await as(1);
  assert.deepEqual(await submit(), [{ revisions: 2 }]);
  await as(0);
  await sql(`update care_requests set stage='Reviewed' where id='${id}'`);
  await as(1);
  assert.deepEqual(await sql(`delete from care_requests where id='${id}' returning id`),[{id}]);
  assert.equal(await accept(), false);
  await as(0);
  assert.equal(await visible(), false);
  await db.close();
  console.log(
    'PASS: isolation, verified identity, leaked link, replay, expiry, submission, review, resubmission and revocation',
  );
}
if (require.main === module)
  test().catch((e) => {
    console.error(e.message, e.where);
    process.exitCode = 1;
  });
