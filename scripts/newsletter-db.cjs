const assert = require('node:assert/strict');
(async () => {
  const { db, as, ids, value } = await require('./pilot-db.cjs')();
  await db.exec(
    `reset role;${require('fs').readFileSync('supabase/ops/client_directory.sql', 'utf8')}
alter table auth.users add column last_sign_in_at timestamptz,add column created_at timestamptz default now();
create table auth.sessions(id uuid,user_id uuid,not_after timestamptz);
create table auth.mfa_factors(user_id uuid,status text,factor_type text);
insert into auth.sessions select id,id,null from auth.users;
insert into auth.mfa_factors select id,'verified','totp' from auth.users;
create or replace function auth.jwt() returns jsonb language sql stable as $$select jsonb_build_object('email',current_setting('test.email',true),'session_id',auth.uid(),'aal',current_setting('test.aal',true),'user_metadata',jsonb_build_object('is_owner',true))$$;
` +
      require('fs').readFileSync('supabase/ops/insights.sql', 'utf8') +
      require('fs').readFileSync('supabase/ops/newsletter.sql', 'utf8'),
  );
  const all = { reader: 'All', region: 'All' };
  const call = async (op, args = all) =>
    (await db.query('select public.newsletter($1,$2) v', [op, args])).rows[0].v;
  await as('anon');
  await assert.rejects(call('studio'));
  await db.exec(
    `reset role; insert into beacon_pilot.insight_access(account,binding,label,is_owner,accepted) select id,sha256(convert_to(email,'UTF8')),'Test',true,now() from auth.users where id='${ids[0]}';insert into beacon_pilot.insight_access(account,binding,label,issuer,accepted) select id,sha256(convert_to(email,'UTF8')),'Analyst',(select id from beacon_pilot.insight_access where is_owner),now() from auth.users where id='${ids[1]}';set test.aal='aal2';`,
  );
  await as(1);
  assert.equal(await call('studio'), null);
  await assert.rejects(value('select * from beacon_pilot.newsletter_choices'));
  await assert.rejects(value('select * from beacon_pilot.newsletter_drafts'));
  const pref = () => call('preference');
  const old = await pref();
  assert.equal(old.subscribed, false);
  const consent = {
    version: old.version,
    binding: old.binding,
    agree: true,
    previous: null,
    region: 'Gauteng',
    reader: 'Business',
  };
  for (const bad of [
    { agree: false },
    { version: 'stale' },
    { region: 'street' },
    { binding: 'wrong' },
    { reader: 'All' },
  ])
    assert.equal(await call('subscribe', { ...consent, ...bad }), null);
  const first = await call('subscribe', consent);
  assert(first.subscribed);
  await as(2);
  assert.equal((await pref()).subscribed, false);
  assert.equal(await call('subscribe', consent), null);
  assert.equal(await call('studio'), null);
  await as(0);
  await db.exec("set test.aal='aal1'");
  assert.equal(await call('studio'), null);
  await db.exec("set test.aal='aal2'");
  assert.equal((await call('studio')).count, 1);
  assert.equal((await call('studio', consent)).count, 1);
  assert.equal((await call('studio', { ...consent, reader: 'Owner' })).count, 0);
  assert.equal((await call('studio', { ...consent, region: 'Western Cape' })).count, 0);
  const saved = await call('save', {
    ...all,
    subject: 'Test',
    body: '<script>test</script>',
    sponsor: 'Test sponsor',
  });
  assert(!JSON.stringify(saved).includes('@'));
  const d = saved.draft;
  assert.equal((await call('save', d)).draft.revision, 2);
  assert.equal(await call('save', d), null);
  await as(1);
  assert.equal(await call('open', d), null);
  assert.equal(await call('send', d), null);
  const off = await call('withdraw');
  assert(!off.subscribed);
  assert.equal(await call('subscribe', { ...consent, previous: first.previous }), null);
  await as(0);
  assert.equal((await call('studio')).count, 0);
  await as(1);
  assert(
    (
      await call('subscribe', {
        ...consent,
        previous: off.previous,
        region: 'Unknown',
        reader: 'Unknown',
      })
    ).subscribed,
  );
  await as(0);
  assert.equal((await call('studio', { reader: 'Unknown', region: 'Unknown' })).count, 1);
  await db.exec(
    `reset role;update auth.users set email='changed@example.invalid' where id='${ids[1]}'`,
  );
  await as(1);
  assert.equal(await pref(), null);
  await as(0);
  assert.equal((await call('studio')).count, 0);
  await db.exec(`reset role;update beacon_pilot.insight_access set revoked=now() where is_owner`);
  await as(0);
  assert.equal(await call('studio'), null);
  await db.exec("reset role;update auth.sessions set not_after=now()-interval '1 minute'");
  await as(2);
  assert.equal(await pref(), null);
  await db.exec('reset role');
  assert.equal(
    await value(
      "select string_agg(action,',' order by sequence) from beacon_pilot.newsletter_choices",
    ),
    'subscribe,withdraw,subscribe',
  );
  await db.close();
  console.log(
    'PASS consent lifecycle, audit, segments, identity, role, MFA, revocation, stale writes, private drafts, no send',
  );
})().catch((e) => {
  console.error(
    e.message.slice(0, 160),
    e.stack.split('\n').find((l) => l.includes('newsletter-db')),
  );
  process.exit(1);
});
