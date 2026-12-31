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
    const card = kind === 'report' && new URL(req.url).searchParams.get('view') === 'card';
    const response = await fetch(
      supabaseUrl + '/functions/v1/report-photo?id=' + id + '&kind=' + kind + (card ? '&view=card' : ''),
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
    // Only resize an already authorised, metadata-stripped derivative. No
    // persistence, upstream URL override, extra storage access or raw uploads.
    let output = bytes;
    if (card && response.headers.get('x-beacon-card') !== '480' && bytes.length > 65536) {
      try {
        const { default: sharp } = await import('sharp');
        const small = await sharp(bytes, { limitInputPixels: 1440000 })
          .resize(480, 480, { fit: 'inside', withoutEnlargement: true })
          .jpeg({ quality: 80 }).toBuffer();
        if (small.length < bytes.length) output = new Uint8Array(small);
      } catch {
        // If thumbnailing fails the authorised derivative is still safe.
      }
    }
    return new Response(output, { headers: { ...headers, 'Content-Type': 'image/jpeg' } });
  } catch {
    return unavailable();
  }
}
