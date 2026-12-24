import { destination, loginPath, safeDestination } from '../destinations';
import { firstReview } from '../intake';

it('keeps the invitation reference out of login redirects', () => {
  expect(loginPath('/invite')).toBe('/welcome?mode=login&next=invite');
  expect(destination('invite')).toBe('/invite');
  expect(safeDestination('/invite')).toBe('/invite');
  expect(safeDestination('/invite#untrusted')).toBe('/home');
  expect(destination('https://example.invalid')).toBe('/home');
});

it('does not inflate first-pass success after a resubmission', () => {
  expect(firstReview([
    { stage: 'Reviewed', revisions: 1 },
    { stage: 'Submitted', revisions: 2 },
    { stage: 'Requested', revisions: 0 },
    { stage: 'Reviewed', revisions: 2 },
  ])).toEqual({complete:1, followUps:2, total:3});
});

it('returns to Rewards only for its exact internal destination', () => {
  expect(loginPath('/rewards')).toBe('/welcome?mode=login&next=rewards');
  expect(destination('rewards')).toBe('/rewards');
  expect(safeDestination('/rewards')).toBe('/rewards');
  expect(safeDestination('/rewards?next=//other.example')).toBe('/home');
});
