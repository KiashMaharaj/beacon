const uuid = /^[a-f\d]{8}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{12}$/i;
const limit = 8 * 1024 * 1024;
const headers = {
  'Cache-Control': 'private, no-store',
  'X-Content-Type-Options': 'nosniff',
  'Cross-Origin-Resource-Policy': 'same-origin',
};

export function handler(
  base: string,
  anon: string,
  service: string,
  clean: (raw: Uint8Array) => Uint8Array,
  send = fetch,
  thumbnail?: (raw: Uint8Array) => Uint8Array,
) {
  return async (req: Request) => {
    const deny = () => new Response(null, { status: 404, headers });
    const token = req.headers.get('authorization') || '';
    const query = new URL(req.url).searchParams;
    const id = query.get('id') || '';
    const sighting = query.get('kind') === 'sighting';
    if (
      !anon || !service || req.method !== 'POST' || !uuid.test(id) ||
      !/^Bearer [^\s]+$/i.test(token) || (!sighting && query.get('kind') !== 'report')
    ) return deny();
    const get = async (path: string, privileged = false) => {
      const r = await send(base + path, {
        headers: {
          apikey: privileged ? service : anon,
          Authorization: privileged ? 'Bearer ' + service : token,
        },
        redirect: 'error',
        cache: 'no-store',
        signal: AbortSignal.timeout(6000),
      });
      if (!r.ok) throw Error('unavailable');
      return r;
    };
    try {
      const user = await (await get('/auth/v1/user')).json();
      if (!uuid.test(user.id) || user.is_anonymous || !user.email_confirmed_at) return deny();
      // Require the projection even for sightings. Never trust pre-cutover table visibility.
      const lookup = async () => {
        const reports = await (await get('/rest/v1/rpc/community_reports?target=' + id)).json();
        if (
          !sighting &&
          (reports.length !== 1 || reports[0].id !== id || reports[0].has_photo !== true)
        ) return null;
        const table = sighting ? 'sightings' : 'pet_reports';
        const rows = await (await get(
          '/rest/v1/' + table + '?select=reporter_id,photo_url&id=eq.' + id,
          !sighting,
        )).json();
        if (rows.length !== 1 || !uuid.test(rows[0].reporter_id)) return null;
        const owner = rows[0].reporter_id;
        const prefix = base + '/storage/v1/object/public/pet-photos/' + owner + '/';
        const url = rows[0].photo_url;
        if (typeof url !== 'string' || !url.startsWith(prefix)) return null;
        const name = url.slice(prefix.length);
        return uuid.test(name.split('.')[0]) && /^[a-f\d-]{36}\.(jpeg|jpg|png|webp)$/i.test(name)
          ? owner + '/' + name
          : null;
      };
      const key = await lookup();
      if (!key) return deny();
      // Worker-only cache. Always bind a hit to both the caller projection and original version.
      const card = async (expected?: string, payload?: string) => {
        const r = await send(base + '/rest/v1/rpc/private_report_card', {
          method: 'POST', redirect: 'error', cache: 'no-store',
          headers: { apikey: service, Authorization: 'Bearer ' + service, 'Content-Type': 'application/json' },
          body: JSON.stringify({ target: id, locator: key, expected, payload }),
          signal: AbortSignal.timeout(2000),
        });
        if (!r.ok) throw Error('card unavailable');
        return await r.json() as { stamp: string; jpg: string | null } | null;
      };
      const state = thumbnail && !sighting && query.get('view') === 'card'
        ? await card().catch(() => null) : null;
      const deliver = (bytes: Uint8Array) => new Response(new Uint8Array(bytes), {
        headers: { ...headers, 'Content-Type': 'image/jpeg', ...(state ? { 'X-Beacon-Card': '480' } : {}) },
      });
      if (state?.jpg) {
        const bytes = Uint8Array.from(atob(state.jpg), c => c.charCodeAt(0));
        if (bytes.length > 196608 || bytes[0] !== 255 || bytes[1] !== 216 || bytes[2] !== 255) return deny();
        const [current, version] = await Promise.all([lookup(), card(state.stamp)]);
        if (current !== key || version?.stamp !== state.stamp) return deny();
        return deliver(bytes);
      }
      const object = await get('/storage/v1/object/authenticated/pet-photos/' + key, true);
      const reader = object.body?.getReader();
      if (!reader) return deny();
      const raw = new Uint8Array(limit);
      let at = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        if (at + value.length > limit) {
          await reader.cancel();
          return deny();
        }
        raw.set(value, at);
        at += value.length;
      }
      const jpg = (state && thumbnail ? thumbnail : clean)(raw.subarray(0, at));
      if (!jpg.length || jpg.length > limit) return deny();
      if (state) {
        let encoded = '';
        if (jpg.length <= 196608) {
          for (let i = 0; i < jpg.length; i += 8192)
            encoded += String.fromCharCode(...jpg.subarray(i, i + 8192));
        }
        const version = await card(state.stamp, encoded ? btoa(encoded) : undefined)
          .catch(() => card(state.stamp));
        if (version?.stamp !== state.stamp) return deny();
      }
      if (await lookup() !== key) return deny();
      return deliver(jpg);
    } catch {
      return deny();
    }
  };
}
