import { render, screen, fireEvent } from '@testing-library/react';
import { Rewind } from '../care/Rewind';
import { Neighbourhood } from '../care/Neighbourhood';
import { getBrowserClient } from '@/lib/supabase/client';
jest.mock('@/lib/supabase/client', () => ({ getBrowserClient: jest.fn() }));

test('Rewind excludes cancellations and paginates using the last visible page boundary', async () => {
  const data = Array.from({ length: 11 }, (_, i) => ({
    id: String(i),
    business: 'Practice ' + i,
    service: 'Clinic',
    confirmed: '2026-12-15T10:00:00Z',
    cancelled: i === 0,
  }));
  const rpc = jest
    .fn()
    .mockResolvedValueOnce({ data })
    .mockResolvedValueOnce({ data: data.slice(10) });
  (getBrowserClient as jest.Mock).mockReturnValue({ rpc });
  render(<Rewind />);
  await screen.findByText('9 confirmed on this page');
  expect(screen.queryByText(/Practice 0/)).toBeNull();
  expect(screen.queryByText(/Practice 10/)).toBeNull();
  fireEvent.click(screen.getByText('Older visits'));
  await screen.findByText(/Practice 10/);
  expect(rpc).toHaveBeenLastCalledWith('visit_history', { before_id: '9' });
});

test('Rewind fails closed and can retry', async () => {
  const rpc = jest
    .fn()
    .mockResolvedValueOnce({ error: true })
    .mockResolvedValueOnce({ data: [] });
  (getBrowserClient as jest.Mock).mockReturnValue({ rpc });
  render(<Rewind />);
  fireEvent.click(await screen.findByText(/Visits unavailable/));
  await screen.findByText('No confirmed visits on this page.');
});

test('preview opt-in is per account, reversible and never persists the sample text', () => {
  const { rerender } = render(<Neighbourhood key="one" account="one" />);
  fireEvent.click(screen.getByText(/Beacon Neighbourhood/));
  expect(screen.getByLabelText('Approximate region')).toHaveValue('South Africa');
  expect(screen.getAllByRole('option')).toHaveLength(10);
  fireEvent.change(screen.getByLabelText('Approximate region'), {
    target: { value: 'Eastern Cape' },
  });
  fireEvent.change(screen.getByLabelText(/Edit sample tip/), {
    target: { value: 'Temporary edit' },
  });
  fireEvent.click(screen.getByText('Opt in to Eastern Cape preview'));
  expect(localStorage.getItem('beacon.digest.preview.one')).toBe('Eastern Cape');
  rerender(<Neighbourhood key="two" account="two" />);
  expect(screen.queryByText('Temporary edit')).toBeNull();
  screen.getByText('Preview off');
  rerender(<Neighbourhood key="one" account="one" />);
  fireEvent.click(screen.getByText(/Beacon Neighbourhood/));
  fireEvent.click(screen.getByText('Unsubscribe from preview'));
  expect(localStorage.getItem('beacon.digest.preview.one')).toBe('');
});
