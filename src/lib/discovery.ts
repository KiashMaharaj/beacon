import { distanceKm, type LatLng } from './geo';
export type Area = [name: string, lat: number, lng: number, town: string];
export const groups = [
  'Vets',
  'Dog parks',
  'Food & coffee',
  'Groomers',
  'Boarding',
  'Pet shops',
  'Shelters',
  'Parks',
] as const;
export type Kind = (typeof groups)[number];
export type Venue = [
  id: string,
  name: string,
  lat: number,
  lng: number,
  kind: Kind,
  address: string,
  phone: string,
  hours: string,
  dog: string,
];
export const filters = ['Picks', 'Saved', '24h vets', ...groups] as const;
export type Filter = (typeof filters)[number];
export const normal = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
export function matches(areas: Area[], term: string) {
  const q = normal(term);
  if (!q) return [];
  return areas
    .filter(([n, , , t]) => normal(n + ' ' + t).startsWith(q))
    .sort((a, b) => Number(normal(b[0]) === q) - Number(normal(a[0]) === q))
    .slice(0, 6);
}
export function nearby(
  places: Venue[],
  origin: LatLng | undefined,
  filter: Filter,
  radius: number,
  saved: string[],
  term: string,
) {
  const q = normal(term);
  const list = places
    .filter(([id, name, , , kind, address, , hours]) => {
      if (q && !normal(name + ' ' + address).includes(q)) return false;
      if (filter === 'Saved') return saved.includes(id);
      if (!origin) return false;
      if (filter === '24h vets') return kind === 'Vets' && hours === '24/7';
      return filter === 'Picks' ? q || kind !== 'Parks' : kind === filter;
    })
    .map((place) => ({
      place,
      km: origin ? distanceKm(origin, { lat: place[2], lng: place[3] }) : null,
    }))
    .filter(({ km }) => filter === 'Saved' || (km !== null && km <= radius))
    .sort((a, b) => (a.km ?? 0) - (b.km ?? 0));
  if (filter !== 'Picks' || q) return list;
  // One local option per pet category. Prefer a clinic that can be called directly.
  return groups.flatMap((kind) => {
    const items = list.filter((v) => v.place[4] === kind);
    const pick = (kind === 'Vets' && items.find((v) => v.place[6])) || items[0];
    return pick ? [pick] : [];
  });
}
