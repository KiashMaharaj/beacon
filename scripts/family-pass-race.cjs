// Run only on an empty, disposable local Postgres cluster on a private loopback port.
const assert = require('node:assert/strict');
const { Client } = require('pg');
const { randomUUID } = require('node:crypto');
const password = process.env.FAMILY_TEST_PASSWORD;
assert(password && password.length === 64);
const clients = Array.from({length:4},()=>new Client({password,host:'127.0.0.1',port:55434,user:'postgres',database:'postgres'}));
const [db,owner,a,b] = clients;
const ids=[randomUUID(),randomUUID(),randomUUID()];
const pets=[{id:randomUUID(),name:'Maple',species:'dog'}];
async function rpc(c,op,args={}) {
  return (await c.query('select public.pet_family($1,$2) v',[op,args])).rows[0].v;
}
async function run(){
  await Promise.all(clients.map(c=>c.connect()));
  await db.query(`create role authenticated; create role anon;
    create schema auth;create schema beacon_pilot;grant usage on schema auth,beacon_pilot to authenticated;
    create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz default now(),
      is_anonymous boolean default false,banned_until timestamptz,deleted_at timestamptz);
    create table auth.sessions(id uuid primary key,user_id uuid,not_after timestamptz);
    create table public.pet_care(owner_id uuid primary key,pets jsonb,revision integer default 0);
    create function auth.uid() returns uuid language sql stable as $$select current_setting('test.sub')::uuid$$;
    create function auth.jwt() returns jsonb language sql stable as $$select jsonb_build_object('session_id',auth.uid())$$;
    create function beacon_pilot.email() returns text language sql stable security definer set search_path=''
      as $$select email from auth.users where id=auth.uid() and email_confirmed_at is not null and banned_until is null$$;`);
  for(const file of ['pet_family','household','family_passes'])
    await db.query(require('fs').readFileSync('supabase/ops/'+file+'.sql','utf8'));
  for (const [i,id] of ids.entries()){
    await db.query('insert into auth.users(id,email) values($1,$2)',[id,'demo'+i+'@example.invalid']);
    await clients[i+1].query("set role authenticated;set test.sub='"+id+"'");
  }
  await db.query('insert into auth.sessions select id,id,null from auth.users');
  await db.query('insert into pet_care(owner_id,pets) values($1,$2)',[ids[0],JSON.stringify(pets)]);
  assert(await rpc(owner,'name',{name:'Willow'}));
  const issue=async label=>{
    const token=await rpc(owner,'issue',{label,pets,agree:true});
    assert(token);
    const {id}=(await rpc(owner,'house')).passes[0];
    return {claim:c=>rpc(c,'claim',{token,agree:true}),cancel:()=>rpc(owner,'cancel_pass',{id})};
  };
  const first=await issue('Sam');
  await db.query("update auth.sessions set not_after=now() where id=$1",[ids[1]]);
  assert.equal(await first.claim(a),null);
  await db.query("update auth.sessions set not_after=null");
  const wins=await Promise.all([first.claim(a),first.claim(b)]);
  assert.equal(wins.filter(Boolean).length,1);
  assert.equal((await rpc(owner,'house')).members.length,1);
  assert.equal(await first.cancel(),true);
  assert.equal((await rpc(owner,'house')).members.length,0);
  const next=await issue('Robin');
  const [,cancelled]=await Promise.all([next.claim(b),next.cancel()]);
  assert.equal(cancelled,true);
  for(const c of [a,b]) assert.deepEqual(await rpc(c,'list'),[]);
  const last=await issue('Ash');
  assert(await last.claim(a));
  await db.query('begin');
  await db.query(`create or replace function beacon_pilot.household(op text,args jsonb) returns jsonb language sql as $$select null::jsonb$$`);
  // Exercise failed legacy removal inside the same transaction.
  await db.query("set local test.sub='"+ids[0]+"'");
  const id=(await db.query("select id from beacon_pilot.family_passes where nickname='Ash'")).rows[0].id;
  await db.query('set local role authenticated');
  assert.equal(await rpc(db,'cancel_pass',{id}),null);
  await db.query('reset role');
  assert.equal((await db.query('select cancelled from beacon_pilot.family_passes where id=$1',[id])).rows[0].cancelled,null);
  await db.query('rollback');
  assert(await last.cancel());
  console.log('PASS expired session, competing claims, cancel after/racing claim, failed removal rollback');
}
run().catch(e=>{console.error(e.stack.split('\n').find(x=>x.includes('family-pass-race')),e.code,e.message.slice(0,130),e.where?.slice(0,150));process.exitCode=1})
 .finally(()=>Promise.all(clients.map(c=>c.end())));
