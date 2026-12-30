import { render, screen, fireEvent, act } from '@testing-library/react';
import { Workspace } from '../care/Workspace';
import { getBrowserClient } from '@/lib/supabase/client';

jest.mock('@/lib/supabase/client', () => ({ getBrowserClient: jest.fn() }));
jest.mock('../care/Network', () => ({ NetworkSettings: () => null }));
jest.mock('../care/BusinessPlan', () => ({ BusinessPlan: () => null }));
jest.mock('../care/Connections', () => ({ Connections: () => null }));

function mount(rpc: jest.Mock) {
  (getBrowserClient as jest.Mock).mockReturnValue({
    rpc: (name: string) => (name === 'client_desk' ? Promise.resolve({ data: null }) : rpc()),
  });
  render(
    <Workspace
      profile={{ business: 'Willow', town: 'Queensburgh', role: 'Owner', sector: 'Grooming' }}
      busy={false}
      create={jest.fn()}
      edit={jest.fn()}
      view="Clients"
      setView={jest.fn()}
      open={jest.fn()}
    />,
  );
}
const snapshot = () => ({
  data: {
    rows: [
      {
        id: 'a',
        pet: 'Maple',
        stage: 'Submitted',
        owner_email: 'owner@example.invalid',
        expires_at: new Date(Date.now() + 10000).toISOString(),
      },
    ],
    matches: 1,
    next_expiry: new Date(Date.now() + 10000).toISOString(),
  },
});
it('clears results after access fails and allows retry', async () => {
  const rpc = jest
    .fn()
    .mockResolvedValueOnce(snapshot())
    .mockRejectedValueOnce(Error())
    .mockResolvedValue({ data: { rows: [], matches: 0 } });
  mount(rpc);
  expect(screen.getByText(/Checking access/)).toHaveTextContent('Checking access');
  await screen.findByText('Maple');
  fireEvent.click(screen.getByText('Refresh'));
  await screen.findByRole('alert');
  expect(screen.queryByText('Maple')).toBeNull();
  fireEvent.click(screen.getByText('Try again'));
  await screen.findByText('No shared pets yet');
});
it('removes a share at expiry even if the refresh hangs', async () => {
  jest.useFakeTimers();
  try {
    const rpc = jest
      .fn()
      .mockResolvedValueOnce(snapshot())
      .mockReturnValue(new Promise(() => {}));
    mount(rpc);
    await act(async () => {
      jest.advanceTimersByTime(1);
    });
    expect(screen.getByText('Maple')).toBeVisible();
    await act(async () => {
      jest.advanceTimersByTime(10000);
    });
    expect(screen.queryByText('Maple')).toBeNull();
  } finally {
    jest.useRealTimers();
  }
});
