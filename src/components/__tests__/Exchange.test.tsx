import { render, screen, fireEvent } from '@testing-library/react';
import { Exchange } from '../care/Exchange';
import { getBrowserClient } from '@/lib/supabase/client';

jest.mock('@/lib/supabase/client', () => ({ getBrowserClient: jest.fn() }));
jest.mock('@/components/layout/AppShell', () => ({
  AppShell: ({ children }: { children: React.ReactNode }) => <main>{children}</main>,
}));
jest.mock('@/components/layout/Guard', () => ({
  Guard: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));
jest.mock('@/lib/store', () => ({ useBeacon: () => ({ user: { id: 'test' }, isLive: true }) }));
jest.mock('@/lib/care', () => ({
  readBook: async () => ({
    pets: [
      { id: '1', name: 'Milo', species: 'dog', allergies: 'Grass', chip: 'secret', events: [] },
      { id: '2', name: 'Luna', species: 'cat', events: [] },
    ],
  }),
}));
const initial = {
  business: 'Sample',
  stage: 'Requested',
  service: 'Grooming',
  items: ['Handling'],
  provider_email: 'provider@example.invalid',
  owner_email: 'owner@example.invalid',
  id: 'q',
  revisions: 0,
  created_at: new Date().toISOString(),
  expires_at: new Date(Date.now() + 86400000).toISOString(),
  packet: null,
};
function mockClient(row: object) {
  row = { ...row, provider_id: 'test', expires_at: initial.expires_at };
  const table = {
    select: jest.fn().mockReturnThis(),
    order: jest.fn().mockReturnThis(),
    range: jest.fn().mockReturnThis(),
    update: jest.fn().mockReturnThis(),
    eq: jest.fn().mockReturnThis(),
    neq: jest.fn().mockReturnThis(),
    insert: jest.fn().mockResolvedValue({ error: null }),
    single: async () => ({ data: row }),
    maybeSingle: async () => ({ data: row }),
    data: [row],
  };
  (getBrowserClient as jest.Mock).mockReturnValue({
    from: () => table,
    rpc: jest
      .fn()
      .mockResolvedValue({
        data: {
          rows: [{ ...initial, stage: 'Submitted', pet: 'Milo · dog' }],
          matches: 1,
          review: 1,
          owners: 1,
        },
      }),
  });
  window.scrollTo = jest.fn();
  return table;
}
it('requires consent again after changes and resets all selections when changing pet', async () => {
  const db = mockClient(initial);
  render(<Exchange />);
  fireEvent.click(await screen.findByRole('button', { name: /Sample/ }));
  window.confirm = jest.fn(() => true);
  fireEvent.click(await screen.findByLabelText(/Allergies/));
  const review = () => fireEvent.click(screen.getByText(/Review pack/));
  const share = () => screen.getByText('Share selected records');
  review();
  expect(share()).toBeDisabled();
  fireEvent.click(screen.getByLabelText(/I verified/));
  expect(share()).toBeEnabled();
  fireEvent.click(screen.getByText('Edit pack'));
  fireEvent.click(screen.getByLabelText(/Allergies/));
  review();
  expect(share()).toBeDisabled();
  fireEvent.click(screen.getByText('Edit pack'));
  fireEvent.click(screen.getByLabelText(/Allergies/));
  fireEvent.change(screen.getByLabelText(/^Pet/), { target: { value: '2' } });
  review();
  expect(share()).toBeDisabled();
  expect(screen.queryByText(/Grass/)).toBeNull();
  fireEvent.click(screen.getByLabelText(/I verified/));
  fireEvent.click(share());
  await screen.findByText(/Selected records shared/);
  expect(db.update).toHaveBeenCalledWith({
    stage: 'Submitted',
    packet: {
      purpose: 'Grooming',
      answers: [],
      pet: 'Luna · cat',
      details: [],
      dates: [],
      photos: [],
      note: '',
    },
  });
});
it('requires feedback for incomplete records and saves only the review', async () => {
  const db = mockClient({
    ...initial,
    stage: 'Submitted',
    packet: { pet: 'Milo · dog', details: [], dates: [], photos: [], note: '' },
  });
  render(<Exchange business />);
  fireEvent.click(await screen.findByRole('button', { name: 'Settings' }));
  expect(screen.queryByRole('button', { name: /Milo/ })).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Manage one-off sharing' }));
  fireEvent.click(await screen.findByRole('button', { name: /Milo/ }));
  const more = await screen.findByText('Request more information');
  expect(more).toBeDisabled();
  fireEvent.change(screen.getByLabelText('Feedback to owner'), {
    target: { value: 'Please include the vaccination card' },
  });
  fireEvent.click(more);
  await screen.findByText(/Review saved/);
  expect(db.update).toHaveBeenCalledWith({
    stage: 'Needs information',
    feedback: 'Please include the vaccination card',
  });
});
