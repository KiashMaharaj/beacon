// Node 24. Execute the real Edge handler with intercepted network and signing.
import assert from 'node:assert/strict';
let handler, record, sent, lookup;
const env = {
  WEBHOOK_SECRET: 'fixture',
  SUPABASE_URL: 'https://pilot.invalid',
  SUPABASE_SERVICE_ROLE_KEY: 'service',
  FCM_SERVICE_ACCOUNT: JSON.stringify({
    token_uri: 'https://login.invalid',
    project_id: 'fixture',
    private_key: 'AA==',
  }),
  APP_URL: 'https://app.invalid',
};
globalThis.Deno = {
  serve(fn) {
    handler = fn;
  },
  env: { get: (k) => env[k] },
};
Object.defineProperty(globalThis, 'crypto', {
  value: { subtle: { importKey: async () => ({}), sign: async () => new ArrayBuffer(1) } },
});
globalThis.fetch = async (url, init) => {
  if (url === 'https://login.invalid') return Response.json({ access_token: 'fixture' });
  const payload = JSON.parse(init.body);
  if (url === 'https://pilot.invalid/rest/v1/rpc/claim_delivery') return Response.json(record);
  if (url === 'https://fcm.googleapis.com/v1/projects/fixture/messages:send') {
    sent = payload.message;
    return Response.json({});
  }
  assert.ok(url.startsWith('https://pilot.invalid/rest/v1/rpc/'));
  lookup = [url.split('/').pop(), payload];
  return Response.json([{ push_token: 'fictional' }]);
};
await import('../supabase/functions/notify-nearby/index.ts');
const id = '00000000-0000-4000-8000-000000000001';
for (const match of [true, false]) {
  sent = null;
  lookup = null;
  record = match
    ? { id, missing_report_id: 'missing', found_report_id: 'found' }
    : {
        id,
        kind: 'missing',
        status: 'active',
        last_seen_lat: 1,
        last_seen_lng: 2,
        species: 'dog',
        reporter_id: 'author',
      };
  const response = await handler(
    new Request('https://edge.invalid', {
      method: 'POST',
      headers: { 'x-webhook-secret': 'fixture' },
      body: JSON.stringify({
        schema: 'public',
        type: 'INSERT',
        table: match ? 'matches' : 'pet_reports',
        record: { id, name: 'PRIVATE' },
      }),
    }),
  );
  assert.equal((await response.json()).sent, 1);
  assert.deepEqual(
    lookup,
    match
      ? ['report_owner_targets', { p_report: 'missing' }]
      : ['nearby_push_targets', { p_lat: 1, p_lng: 2, p_species: 'dog', p_exclude: 'author' }],
  );
  assert.equal(sent.data.url, 'https://app.invalid/pets/' + (match ? 'found' : id));
  assert.equal(sent.token, 'fictional');
  assert.equal(
    sent.data.body,
    match ? 'Open Beacon to review a found pet report.' : 'Open Beacon to see the report.',
  );
  assert.doesNotMatch(JSON.stringify(sent), /PRIVATE|undefined/);
}
console.log('PASS real match and nearby handlers with simulated delivery');
