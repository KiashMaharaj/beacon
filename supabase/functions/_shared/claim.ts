// Trust only the database's freshly committed row, never event fields supplied over HTTP.
export async function claim(req: Request, topics: string[], env = (key: string) => Deno.env.get(key), request = fetch) {
  const secret = env('WEBHOOK_SECRET');
  if (req.method !== 'POST' || !secret?.trim() || req.headers.get('x-webhook-secret') !== secret)
    return new Response(null, {status: 401});
  const event = await req.json().catch(() => null);
  const id = event?.record?.id;
  if (event?.type !== 'INSERT' || event?.schema !== 'public' || !topics.includes(event.table)
      || typeof id !== 'string' || !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(id))
    return new Response(null, {status: 400});
  const key = env('SUPABASE_SERVICE_ROLE_KEY');
  const base = env('SUPABASE_URL');
  if (!key || !base) return new Response(null, {status: 503});
  const response = await request(base + '/rest/v1/rpc/claim_delivery', {
    method: 'POST', headers: { apikey:key, Authorization:'Bearer '+key, 'Content-Type':'application/json' },
    body:JSON.stringify({topic_name:event.table,event_id:id})
  });
  if (!response.ok) return new Response(null,{status:503});
  const row = await response.json();
  if (!row || row.id !== id) return new Response(null,{status:204});
  return row;
}
