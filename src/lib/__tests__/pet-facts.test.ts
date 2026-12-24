import { petFacts } from '../dashboard';
import type { Pet } from '../care';
const pet = {
  birth: '2021-05-10',
  events: [
    { title: 'Vet appointment', done: '2024-06-03' },
    { title: 'Vet appointment', date: '2028-01-01' },
    { title: 'Favourite memory', done: '2025-05-09' },
  ],
} as Pet;
it('counts full birthdays and only completed visits', () => {
  expect(petFacts(pet, '2025-05-09')).toEqual({
    age: '3 years',
    birthday: '10 May',
    visit: '2024-06-03',
  });
  expect(petFacts(pet, '2025-05-10').age).toBe('4 years');
  expect(petFacts({ ...pet, birth: '' }, '2025-05-10').age).toBe('Age unknown');
});
