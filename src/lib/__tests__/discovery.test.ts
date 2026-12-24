import { matches, nearby, type Venue } from '../discovery';
const clinic: Venue = ['1', 'Vet', -33, 18, 'Vets', '', '', '', ''];
const call: Venue = ['2', 'Clinic', -33.05, 18, 'Vets', '', '+27210000000', '24/7', ''];
const park: Venue = ['3', 'Park', -33, 18, 'Parks', '', '', '', ''];
const places = [call, park, clinic];
const pt = { lat: -33, lng: 18 };
it('uses a callable clinic for picks but keeps full results distance ordered', () => {
  expect(nearby(places, pt, 'Picks', 10, [], '').map((v) => v.place)).toEqual([call]);
  expect(nearby(places, pt, 'Vets', 10, [], '').map((v) => v.place)).toEqual([clinic, call]);
  expect(nearby(places, pt, '24h vets', 5, [], '')).toEqual([]);
  expect(nearby(places, pt, '24h vets', 10, [], '').map((v) => v.place)).toEqual([call]);
  expect(nearby(places, pt, 'Dog parks', 5, [], '')).toEqual([]);
});
it('supports a saved list without location permission and manual area search', () => {
  expect(nearby(places, undefined, 'Saved', 5, ['2'], 'cli')).toEqual([{ place: call, km: null }]);
  expect(matches([['Café Bay', 1, 2, 'Cape Town']], 'cafe bay, cape')).toHaveLength(1);
});
