import {claim} from '../supabase/functions/_shared/claim.ts'
import assert from 'node:assert/strict'
const id='00000000-0000-4000-8000-000000000004'
const body={type:'INSERT',schema:'public',table:'profiles',record:{id,full_name:'untrusted'}}
const req=(data=body,secret='fixture')=>new Request('https://example.invalid',{method:'POST',headers:{'x-webhook-secret':secret},body:JSON.stringify(data)})
let calls=0
const go=(r,env=()=> 'fixture')=>claim(r,['profiles'],env,async (_,init)=>{
 assert.deepEqual(JSON.parse(init.body),{topic_name:'profiles',event_id:id})
 return Response.json(calls++?null:{id,full_name:'trusted'})
})
assert.equal((await go(req(),()=>undefined)).status,401)
assert.equal((await go(req(body,'wrong'))).status,401)
for(const patch of [{type:'UPDATE'},{table:'matches'},{schema:'auth'},{record:{id:'bad'}}])
 assert.equal((await go(req({...body,...patch}))).status,400)
assert.equal(calls,0)
assert.equal((await go(req())).full_name,'trusted')
assert.equal((await go(req())).status,204)
console.log('PASS webhook secret, envelope, canonical record and replay')
