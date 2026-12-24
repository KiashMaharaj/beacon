/** @jest-environment node */
import sharp from 'sharp';
import { GET } from '@/app/api/report-photo/[id]/route';
import { getServerClient } from '@/lib/supabase/server';
import { createClient } from '@supabase/supabase-js';

jest.mock('@/lib/config', () => ({ supabaseUrl: 'https://pilot.invalid' }));
jest.mock('@/lib/supabase/server', () => ({ getServerClient: jest.fn() }));
jest.mock('@supabase/supabase-js', () => ({ createClient: jest.fn() }));

const id = '00000000-0000-4000-8000-000000000003';
const owner = '00000000-0000-4000-8000-000000000002';
const file = id + '.jpg';
const locator = 'https://pilot.invalid/storage/v1/object/public/pet-photos/' + owner + '/' + file;
const read = (sighting = false) =>
  GET(
    new Request('https://example.invalid/api/report-photo/' + id + (sighting ? '?sighting=1' : '')),
    { params: { id } },
  );
const download = jest.fn();
const env = process.env.SUPABASE_SERVICE_ROLE_KEY;
afterAll(() => {
  if (env === undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  else process.env.SUPABASE_SERVICE_ROLE_KEY = env;
});
function fixture(url = locator, member = true, allowed = true) {
  jest.clearAllMocks();
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'fixture';
  const query = (data: unknown) => ({
    select: () => ({ eq: () => ({ maybeSingle: async () => ({ data }) }) }),
  });
  (getServerClient as jest.Mock).mockReturnValue({
    auth: { getUser: async () => ({ data: { user: member ? { id } : null } }) },
    rpc: async () => ({ data: allowed ? [{ has_photo: true }] : [] }),
    from: () => query(allowed ? { id } : null),
  });
  (createClient as jest.Mock).mockReturnValue({
    from: () => query({ reporter_id: owner, photo_url: url }),
    storage: { from: () => ({ download }) },
  });
}
it('requires configuration, authentication and row visibility before storage access', async () => {
  fixture();
  delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  expect((await read()).status).toBe(404);
  expect(createClient).not.toHaveBeenCalled();
  for (const sighting of [false, true]) {
    for (const member of [false, true]) {
      fixture(locator, member, false);
      expect((await read(sighting)).status).toBe(404);
      expect(createClient).not.toHaveBeenCalled();
    }
  }
});
it('rejects outside, cross-owner and malformed storage locators', async () => {
  for (const url of [
    locator.replace(owner, id),
    locator.replace('pilot.invalid', 'example.invalid'),
    locator + '?query',
    locator.replace(file, '../' + file),
    locator + '.svg',
  ]) {
    fixture(url);
    expect((await read()).status).toBe(404);
    expect(download).not.toHaveBeenCalled();
  }
});
it('strips metadata, limits dimensions and disables response caching', async () => {
  fixture();
  const input = await sharp({
    create: { width: 1500, height: 50, channels: 3, background: '#eee' },
  })
    .jpeg()
    .withMetadata()
    .toBuffer();
  expect((await sharp(input).metadata()).exif).toBeDefined();
  download.mockResolvedValue({ data: new Blob([new Uint8Array(input)]) });
  const response = await read();
  expect(download).toHaveBeenCalledWith(owner + '/' + file);
  expect(response.status).toBe(200);
  expect(response.headers.get('cache-control')).toContain('no-store');
  const meta = await sharp(Buffer.from(await response.arrayBuffer())).metadata();
  expect(meta.width).toBe(1200);
  expect(meta.exif).toBeUndefined();
});
it('rejects oversized and unreadable file bytes', async () => {
  fixture();
  for (const blob of [new Blob(['invalid']), new Blob([new Uint8Array(8388609)])]) {
    download.mockResolvedValue({ data: blob });
    expect((await read(true)).status).toBe(404);
  }
});
