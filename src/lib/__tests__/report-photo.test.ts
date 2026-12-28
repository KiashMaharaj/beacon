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
