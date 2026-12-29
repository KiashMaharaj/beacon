// Node 24, PGlite with pgcrypto. Never use hosted credentials or network.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import fixture from './privacy-db.cjs';
const { db, exec, ids, role } = await fixture(true);
const secret = 'a'.repeat(64);
const env = {
  BEACON_DELIVERY_SECRET: secret,
  SUPABASE_URL: 'https://pilot.invalid',
  SUPABASE_SERVICE_ROLE_KEY: 'fixture',
  RESEND_API_KEY: 'fixture',
  APP_URL: 'https://app.invalid',
  FCM_SERVICE_ACCOUNT: JSON.stringify({
    project_id: 'fixture',
    token_uri: 'https://login.invalid',
    private_key: 'AA==',
  }),
};
await exec(`create schema extensions;alter extension pgcrypto set schema extensions;
create schema net; create schema vault;
create table vault.decrypted_secrets(name text,decrypted_secret text);
insert into vault.decrypted_secrets values('beacon_delivery_secret','${secret}'),('beacon_project_ref',repeat('x',20));
create table net.queue(seq serial,url text,headers jsonb,body jsonb);
create function net.http_post(url text,body jsonb,headers jsonb) returns bigint language sql as $$
insert into net.queue(url,body,headers) values($1,$2,$3) returning seq::bigint $$;`);
for (const [table, trig, fn] of [
  ['pet_reports', 'trg_report_notify', 'on_report_notify'],
  ['matches', 'trg_match_notify', 'on_match_notify'],
  ['profiles', 'on_profile_created_welcome', 'on_profile_created_send_welcome'],
]) {
  await exec(`create function public.${fn}() returns trigger language plpgsql as $$begin return new;end$$;
 create trigger ${trig} after insert on public.${table} for each row execute function public.${fn}()`);
}
await exec(readFileSync('supabase/ops/signed-webhooks.sql', 'utf8'));
const id = '00000000-0000-4000-8000-000000000099';
await exec(`insert into auth.users(id,email) values('${id}','owner@example.invalid');
insert into pet_reports(id,reporter_id,kind,species,last_seen_lat,last_seen_lng)
values('${ids[0]}','${ids[0]}','missing','dog',1,2),('${ids[1]}','${ids[1]}','found','dog',1,2);
insert into matches(found_report_id,missing_report_id,score) values('${ids[1]}','${ids[0]}',80);`);
const rows = (await db.query('select * from net.queue order by seq')).rows;
assert.equal(rows.length, 3);
for(const actor of ['anon',0,1]) {
  await role(actor);
  assert.equal((await db.query("select has_function_privilege(current_user,'public.claim_delivery(text,uuid)','execute') allowed")).rows[0].allowed,false);
  await assert.rejects(db.query('select claim_delivery($1,$2)', ['profiles',id]),/permission denied/);
}
await role('service_role');
let handler,
  claims = 0;
const sends = [];
globalThis.Deno = {
  serve: (fn) => {
    handler = fn;
  },
  env: { get: (k) => env[k] },
};
const subtle = crypto.subtle;
const original = subtle.importKey.bind(subtle);
subtle.importKey = (format, ...args) => (format === 'pkcs8' ? {} : original(format, ...args));
subtle.sign = async () => new ArrayBuffer(1);
globalThis.fetch = async (url, init) => {
  if (url === 'https://login.invalid') return Response.json({ access_token: 'fixture' });
  if (url === 'https://pilot.invalid/auth/v1/admin/users/' + id)
    return Response.json({ id, email: 'owner@example.invalid', user_metadata:{welcome_journey:'owner',full_name:'UNTRUSTED'} });
  const payload = JSON.parse(init.body);
  if (url === 'https://pilot.invalid/rest/v1/rpc/claim_delivery') {
    claims++;
    const { rows } = await db.query('select claim_delivery($1,$2) as data', [
      payload.topic_name,
      payload.event_id,
    ]);
    return Response.json(rows[0].data);
  }
  if (url === 'https://pilot.invalid/rest/v1/rpc/nearby_push_targets') {
    assert.deepEqual(payload, { p_lat: 1, p_lng: 2, p_species: 'dog', p_exclude: ids[0] });
    return Response.json([{ push_token: 'fictional' }]);
  }
  if (url === 'https://pilot.invalid/rest/v1/rpc/report_owner_targets') {
    assert.equal(payload.p_report, ids[0]);
    return Response.json([{ push_token: 'fictional' }]);
  }
  if (url === 'https://api.resend.com/emails') {
    assert.deepEqual(payload.to, ['owner@example.invalid']);
    assert(!payload.html.includes('UNTRUSTED'));
    assert.match(payload.text,/https:\/\/app.invalid\/care/);
    assert.match(payload.html,/Set up my pet/);
    sends.push('welcome');
    return Response.json({});
  }
  assert.equal(url, 'https://fcm.googleapis.com/v1/projects/fixture/messages:send');
  assert.equal(payload.message.token, 'fictional');
  assert(!JSON.stringify(payload).includes('UNTRUSTED'));
  sends.push(payload.message.data.url);
  return Response.json({});
};
await import('../supabase/functions/send-welcome/index.ts');
const welcome = handler;
await import('../supabase/functions/notify-nearby/index.ts');
for (const { url, body, headers } of rows) {
  assert.deepEqual(Object.keys(body.record), ['id']);
  assert(!JSON.stringify(headers).includes(secret));
  const mail = body.table === 'profiles';
  assert.equal(
    url,
    'https://' +
      'x'.repeat(20) +
      '.supabase.co/functions/v1/' +
      (mail ? 'send-welcome' : 'notify-nearby'),
  );
  const run = (event = body, h = headers) =>
    (mail ? welcome : handler)(
      new Request(url, { method: 'POST', headers: h, body: JSON.stringify(event) }),
    );
  const before = claims;
  assert.equal((await run(body, {})).status, 401);
  assert.equal((await run(body, { 'x-webhook-secret': 'legacy' })).status, 401);
  assert.equal((await run({ record: body.record })).status, 400);
  assert.equal((await run({ ...body, type: 'UPDATE' })).status, 400);
  assert.equal((await run({ ...body, schema: 'auth' })).status, 400);
  assert.equal((await run({ ...body, record: { id: ids[4] } })).status, 401);
  assert.equal((await run(body, { ...headers, 'x-beacon-time': '1000000000' })).status, 401);
  env.BEACON_DELIVERY_SECRET = '';
  assert.equal((await run()).status, 401);
  env.BEACON_DELIVERY_SECRET = secret;
  assert.equal(claims, before);
  assert.equal(
    (await run({ ...body, record: { ...body.record, full_name: 'UNTRUSTED' } })).status,
    400,
  );
  assert.equal(claims,before);
  assert.equal((await run()).status, 200);
  assert.equal((await run()).status, 204);
}
assert.deepEqual(sends, [
  'welcome',
  'https://app.invalid/pets/' + ids[0],
  'https://app.invalid/pets/' + ids[1],
]);
await exec('reset role');
// Send several profile events only into a local sink, never to an external recipient.
for (const [journey, path] of [['business','/business'],['explore','/'],[null,'/'],['<script>','/']]) {
  const event=crypto.randomUUID();
  await db.query("insert into auth.users(id,email) values($1,$2)",[event,event+'@example.invalid']);
  const {url,headers,body}=(await db.query('select * from net.queue order by seq desc limit 1')).rows[0];
  assert.deepEqual(body.record,{id:event});
  let attempts=0;
  const prev=globalThis.fetch;
  globalThis.fetch=async (endpoint,init)=>{
    if(endpoint==='https://pilot.invalid/auth/v1/admin/users/'+event)
      return Response.json({id:event,email:'test@example.invalid',email_confirmed_at:'2026-01-01',user_metadata:{welcome_journey:journey,full_name:'<script>UNTRUSTED</script>'}});
    if(endpoint==='https://api.resend.com/emails'){
      attempts++;
      const mail=JSON.parse(init.body);
      assert.deepEqual(mail.to,['test@example.invalid']);
      assert.equal(mail.html.match(/href="/g).length,1);
      assert(mail.html.includes('href="https://app.invalid'+path+'"'));
      assert(mail.text.includes('https://app.invalid'+path+'\n'));
      assert.doesNotMatch(JSON.stringify(mail),/UNTRUSTED|<script>|First, confirm|welcome_journey/);
      return Response.json({});
    }
    return prev(endpoint,init);
  };
  await role('service_role');
  const run=()=>welcome(new Request(url,{method:'POST',headers,body:JSON.stringify(body)}));
  assert.equal((await run()).status,200);
  assert.equal((await run()).status,204);
  assert.equal(attempts,1);
  await exec('reset role');
  globalThis.fetch=prev;
}
// SQL claims survive downstream errors. A replay must never call the provider twice.
const transport=globalThis.fetch;
for(const kind of ['mail','push']) for(const failure of [400,503,'offline']){
  const event=crypto.randomUUID();
  if(kind==='mail') await db.query("insert into auth.users(id,email) values($1,$2)",[event,event+'@example.invalid']);
  else await db.query("insert into pet_reports(id,reporter_id,kind,species,last_seen_lat,last_seen_lng) values($1,$2,'missing','dog',1,2)",[event,ids[2]]);
  const {url,headers,body}=(await db.query('select * from net.queue order by seq desc limit 1')).rows[0];
  assert.equal(body.record.id,event);
  let attempts=0;
  globalThis.fetch=async(endpoint,init)=>{
    if(endpoint==='https://pilot.invalid/auth/v1/admin/users/'+event) return Response.json({id:event,email:'fixture@example.invalid'});
    if(endpoint.endsWith('/rpc/nearby_push_targets')) return Response.json([{push_token:'fixture'}]);
    if(endpoint==='https://api.resend.com/emails'||endpoint.startsWith('https://fcm.googleapis.com/')){
      attempts++;
      if(failure==='offline') throw Error('synthetic transport outage');
      return new Response(null,{status:failure});
    }
    return transport(endpoint,init);
  };
  await role('service_role');
  const send=()=> (kind==='mail'?welcome:handler)(new Request(url,{method:'POST',headers,body:JSON.stringify(body)}));
  if(failure==='offline') await assert.rejects(send(),/synthetic transport outage/);
  else if(kind==='mail') assert.equal((await send()).status,502);
  else assert.equal((await (await send()).json()).sent,0);
  assert.equal((await send()).status,204);
  assert.equal(attempts,1);
  await exec('reset role');
}
globalThis.fetch=transport;
console.log('PASS mail and push 400/503/network failures with no retry on replay');
for(let i=0;i<5;i++){
 const key='00000000-0000-4000-8000-00000000008'+i;
 await db.query("insert into pet_reports(id,reporter_id,kind,species,last_seen_lat,last_seen_lng) values ($1,$2,'missing','dog',1,2)",[key,ids[0]]);
 const result=(await db.query("select claim_delivery('pet_reports',$1) as data",[key])).rows[0].data;
 assert.equal(!!result,i<4);
}
await db.close();
console.log(
  'PASS signed SQL envelopes, canonical claims, welcome, nearby, match, rejection and replay',
);
