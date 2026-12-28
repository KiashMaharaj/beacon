// Trust only the database's freshly committed row, never event fields supplied over HTTP.
export async function claim(
  req: Request,
  topics: string[],
  env = (key: string) => Deno.env.get(key),
  request = fetch,
) {
  const secret = env('BEACON_DELIVERY_SECRET');
  const stamp = req.headers.get('x-beacon-time') ?? '';
  const mac = req.headers.get('x-beacon-signature') ?? '';
  if (
    req.method !== 'POST' ||
    !secret ||
    !/^[a-f0-9]{64}$/.test(secret) ||
    !/^[0-9]{10}$/.test(stamp) ||
    Math.abs(Date.now() / 1000 - Number(stamp)) > 300 ||
    !/^[a-f0-9]{64}$/.test(mac)
  )
    return new Response(null, { status: 401 });
  const event = await req.json().catch(() => null);
  const id = event?.record?.id;
  if (
    event?.type !== 'INSERT' ||
    event?.schema !== 'public' ||
    Object.keys(event).length !== 4 ||
    Object.keys(event.record ?? {}).length !== 1 ||
    !topics.includes(event.table) ||
    typeof id !== 'string' ||
    !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(id)
  )
    return new Response(null, { status: 400 });
  const enc = new TextEncoder();
  const signingKey = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['verify'],
  );
  const bytes = Uint8Array.from(mac.match(/../g)!, (pair) => parseInt(pair, 16));
  if (
    !(await crypto.subtle.verify(
      'HMAC',
      signingKey,
      bytes,
      enc.encode(`v1:public:INSERT:${event.table}:${id}:${stamp}`),
    ))
  )
    return new Response(null, { status: 401 });
  const key = env('SUPABASE_SERVICE_ROLE_KEY');
  const base = env('SUPABASE_URL');
  if (!key || !base) return new Response(null, { status: 503 });
  const response = await request(base + '/rest/v1/rpc/claim_delivery', {
    method: 'POST',
    headers: { apikey: key, Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
    body: JSON.stringify({ topic_name: event.table, event_id: id }),
  });
  if (!response.ok) return new Response(null, { status: 503 });
  const row = await response.json();
  if (!row || row.id !== id) return new Response(null, { status: 204 });
  return row;
}
