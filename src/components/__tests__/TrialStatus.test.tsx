import { act, fireEvent, render, screen } from '@testing-library/react';
import { BusinessPlan } from '../care/BusinessPlan';
import { setting } from '@/lib/account';
jest.mock('@/lib/account', () => ({
  setting: jest.fn(),
  mapsListing: jest.fn(),
}));
const load = setting as jest.Mock;
afterEach(() => {
  jest.useRealTimers();
  jest.resetAllMocks();
});
test('trial expiry clears active controls immediately, fails closed and retries', async () => {
  jest.useFakeTimers();
  const access = jest.fn();
  const data = {
    active: true,
    ends: new Date(Date.now() + 5000).toISOString(),
    manage: true,
    listing: null,
    preference: 'undecided',
  };
  let reject!: (e: Error) => void;
  load
    .mockResolvedValueOnce(data)
    .mockImplementationOnce(
      () =>
        new Promise((_, fail) => {
          reject = fail;
        }),
    )
    .mockResolvedValueOnce({ ...data, active: false });
  await act(async () => {
    render(<BusinessPlan access={access} />);
  });
  expect(access).toHaveBeenLastCalledWith(true);
  await act(async () => {
    jest.advanceTimersByTime(5000);
  });
  expect(access).toHaveBeenLastCalledWith(false);
  expect(screen.queryByText(/Founding trial/)).toBeNull();
  await act(async () => {
    reject(Error('offline'));
  });
  screen.getByText(/Trial status unavailable/);
  expect(access).toHaveBeenLastCalledWith(false);
  await act(async () => {
    fireEvent.click(screen.getByText('Refresh'));
  });
  screen.getByText(/Founding trial · ended/);
  expect(access).toHaveBeenLastCalledWith(false);
});
