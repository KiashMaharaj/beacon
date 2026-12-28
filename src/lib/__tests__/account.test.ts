import { mapsListing } from '../account';
jest.mock('../supabase/client', () => ({ getBrowserClient: jest.fn() }));
test('allows direct listings only', () => {
  const root = 'https://www.google.com/maps';
  expect(mapsListing(root + '/place/Willow%20Care')).toBe(
    root + '/place/Willow+Care',
  );
  expect(mapsListing(root + '?cid=123')).toBe(root + '?cid=123');
  for (const bad of [
    root + '/place/../url',
    root + '/place/a?url=https://example.invalid',
    root + '/place/a/%2e%2e/url',
    root + '?cid=12&next=abc',
    'https://www.google.com.evil.invalid/maps/place/test',
    'https://maps.app.goo.gl/example',
    'http://www.google.com/maps/place/test',
    'javascript:alert(1)',
  ])
    expect(mapsListing(bad)).toBeNull();
});
