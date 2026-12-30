/** @jest-environment node */
import { GET } from '@/app/api/report-photo/[id]/route';
import { getServerClient } from '@/lib/supabase/server';
jest.mock(
  '@/lib/config',
  () => ({ supabaseUrl: 'https://pilot.invalid', supabaseAnonKey: 'fixture' }),
);
jest.mock('@/lib/supabase/server', () => ({ getServerClient: jest.fn() }));
const id = '00000000-0000-4000-8000-000000000002';
const read = (query = '') =>
  GET(new Request('https://example.invalid/photo' + query), { params: { id } });
const original = global.fetch;
afterEach(() => {
  global.fetch = original;
});
function fixture(token?: string) {
  (getServerClient as jest.Mock).mockReturnValue({
    auth: {
      getSession: async () => ({ data: { session: token ? { access_token: token } : null } }),
    },
  });
  return global.fetch = jest.fn();
}
it('rejects guests before calling Edge', async () => {
  const send = fixture();
  expect((await read()).status).toBe(404);
  expect(send).not.toHaveBeenCalled();
});
it.each(['', '?sighting=1'])(
  'forwards a user token to the fixed photo handler %s',
  async (query) => {
    const send = fixture('synthetic');
    send.mockResolvedValue(
      new Response(new Uint8Array([255, 216, 255]), { headers: { 'content-type': 'image/jpeg' } }),
    );
    const response = await read(query);
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toContain('no-store');
    expect(send).toHaveBeenCalledWith(
      'https://pilot.invalid/functions/v1/report-photo?id=' + id + '&kind=' +
        (query ? 'sighting' : 'report'),
      expect.objectContaining({
        headers: { Authorization: 'Bearer synthetic', apikey: 'fixture' },
        redirect: 'error',
        cache: 'no-store',
      }),
    );
  },
);
it('hides upstream failures and wrong formats', async () => {
  const send = fixture('synthetic');
  for (
    const reply of [
      new Response('private', { status: 403 }),
      new Response('html'),
      new Response('bad', { headers: { 'content-type': 'image/jpeg' } }),
    ]
  ) {
    send.mockResolvedValue(reply);
    const result = await read();
    expect(result.status).toBe(404);
    expect(await result.text()).toBe('');
  }
});

it('keeps card and detail private and shrinks large derivatives without extra upstream calls',async()=>{
  const sharp = (await import('sharp')).default;
  let x=42;
  const pixels=Buffer.alloc(1200*900*3);
  for(let i=0;i<pixels.length;i++) pixels[i]=(x=(Math.imul(x,1664525)+1013904223)>>>0)>>>24;
  const data=await sharp(pixels,{raw:{width:1200,height:900,channels:3}}).jpeg({quality:82}).toBuffer();
  const send=fixture('synthetic');
  send.mockImplementation(()=>Promise.resolve(new Response(new Uint8Array(data),{headers:{'content-type':'image/jpeg'}})));
  const card=await read('?view=card');
  expect(card.headers.get('cache-control')).toBe('private, no-store');
  const bytes=await card.arrayBuffer();
  expect(bytes.byteLength).toBeLessThan(data.length);
  expect((await sharp(bytes).metadata()).width).toBe(480);
  expect((await (await read()).arrayBuffer()).byteLength).toBe(data.length);
  expect(send).toHaveBeenCalledTimes(2);
});

it('does not reuse authorised card bytes after access is withdrawn',async()=>{
  const send=fixture('synthetic');
  send.mockResolvedValueOnce(new Response(Uint8Array.of(255,216,255),{headers:{'content-type':'image/jpeg'}}))
    .mockResolvedValueOnce(new Response(null,{status:404}));
  const first=await read('?view=card');
  expect(first.status).toBe(200);
  const revoked=await read('?view=card');
  expect(send).toHaveBeenCalledTimes(2);
  expect(revoked.status).toBe(404);
  expect(revoked.headers.get('cache-control')).toBe('private, no-store');
  expect(await revoked.text()).toBe('');
});
