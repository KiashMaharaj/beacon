import { render, screen, fireEvent } from '@testing-library/react';
import { ProfileSearch } from '@/components/care/ProfileSearch';
import { Tile } from '@/components/care/DirectoryLogo';
import { directory } from '@/components/care/Provider';
import { mapsSearch } from '@/components/care/MapsReviews';
import { coatColour } from '../coat';
import type { Venue } from '../discovery';
jest.mock('@/components/care/Provider', () => ({ directory: jest.fn() }));
jest.mock('@/lib/supabase/client', () => ({
  getBrowserClient: () => ({
    rpc: async () => ({ data: [{ id: 'verified' }] }),
  }),
}));
const venue: Venue = [
  'verified',
  'Example & pets',
  1,
  2,
  'Vets',
  '3 Example St',
  '',
  '',
  '',
];
test('preserves old entries, retry works and manual names remove directory identity', async () => {
  jest
    .mocked(directory)
    .mockRejectedValueOnce(Error())
    .mockResolvedValueOnce([venue]);
  const { container } = render(
    <ProfileSearch field="clinic" initial="Legacy name" initialId="old" />,
  );
  const input = screen.getByRole('combobox') as HTMLInputElement;
  const id = container.querySelector('[name=clinicId]') as HTMLInputElement;
  expect(input.value).toBe('Legacy name');
  expect(id.value).toBe('old');
  fireEvent.change(input, { target: { value: 'Example' } });
  expect(id.value).toBe('');
  fireEvent.click(await screen.findByText('Retry search'));
  await screen.findByText(/Verified Beacon/);
  fireEvent.keyDown(input, { key: 'ArrowDown' });
  fireEvent.keyDown(input, { key: 'Enter' });
  expect(id.value).toBe('verified');
  fireEvent.change(input, { target: { value: 'Unlisted clinic' } });
  fireEvent.click(screen.getByText(/Use my entry/));
  expect(id.value).toBe('');
  expect(input.value).toBe('Unlisted clinic');
});
test('insurance reference remains editable and escape closes suggestions', () => {
  render(<ProfileSearch field="insurance" initial="Legacy policy 123" />);
  const input = screen.getByRole('combobox') as HTMLInputElement;
  expect(input.value).toBe('Legacy policy 123');
  fireEvent.change(input, { target: { value: 'New policy 42' } });
  fireEvent.keyDown(input, { key: 'Escape' });
  expect(screen.queryByRole('listbox')).toBeNull();
  expect(input.value).toBe('New policy 42');
});
test('Maps search distinguishes matching listing ID from address search', () => {
  const fallback = new URL(mapsSearch(venue));
  expect(fallback.searchParams.get('query')).toBe(
    'Example & pets, 3 Example St, South Africa',
  );
  expect(fallback.searchParams.has('query_place_id')).toBe(false);
  expect(
    new URL(mapsSearch(venue, 'example')).searchParams.get('query_place_id'),
  ).toBe('example');
});
test('bad logo renders decorative initials', () => {
  render(<Tile name="Example Practice" pixels="invalid" />);
  expect(screen.getByText('EP').getAttribute('aria-hidden')).toBe('true');
});
test('sample ignores isolated outlier and declines unlikely hues', () => {
  expect(
    coatColour(
      new Uint8ClampedArray([
        0, 0, 0, 255, 255, 255, 255, 255, 20, 20, 20, 255,
      ]),
    ),
  ).toBe('Black');
  expect(coatColour(new Uint8ClampedArray([10, 20, 210, 255]))).toBeNull();
});
