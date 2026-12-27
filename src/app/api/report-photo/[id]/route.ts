import { getServerClient } from '@/lib/supabase/server';
import { supabaseAnonKey, supabaseUrl } from '@/lib/config';

export const dynamic = 'force-dynamic';
export async function GET(req: Request, { params: { id } }: { params: { id: string } }) {
  const headers = {
    'Cache-Control': 'private, no-store',
    'X-Content-Type-Options': 'nosniff',
    'Cross-Origin-Resource-Policy': 'same-origin',
  };
  const unavailable = () => new Response(null, { status: 404, headers });
  const client = getServerClient();
  if (!client || !/^[a-f\d]{8}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{12}$/i.test(id))
    return unavailable();
  try {
    // Forward only the caller token. Edge validates it against Auth before any data access.
    const token = (await client.auth.getSession()).data.session?.access_token;
    if (!token) return unavailable();
    const kind = new URL(req.url).searchParams.has('sighting') ? 'sighting' : 'report';
    const response = await fetch(
      supabaseUrl + '/functions/v1/report-photo?id=' + id + '&kind=' + kind,
      {
        method: 'POST',
        headers: { apikey: supabaseAnonKey, Authorization: 'Bearer ' + token },
        redirect: 'error',
        cache: 'no-store',
        signal: AbortSignal.timeout(15000),
      },
    );
    if (response.status !== 200 || response.headers.get('content-type') !== 'image/jpeg')
      return unavailable();
    const bytes = new Uint8Array(await response.arrayBuffer());
    if (bytes.length > 8388608 || bytes[0] !== 255 || bytes[1] !== 216 || bytes[2] !== 255)
      return unavailable();
    return new Response(bytes, { headers: { ...headers, 'Content-Type': 'image/jpeg' } });
  } catch {
    return unavailable();
  }
}
