import { level } from '../rewards';
it('derives levels from current credits including reversals', () => {
  expect([0, 1, 2, 3, 4, 5, 7, 4, 0].map((n) => level(n).name)).toEqual([
    'Welcome',
    'Level 1',
    'Level 1',
    'Level 2',
    'Level 2',
    'Level 3',
    'Level 3',
    'Level 2',
    'Welcome',
  ]);
  expect([0, 1, 3, 5].map((n) => level(n).next)).toEqual([1, 3, 5, null]);
});
