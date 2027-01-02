import { mapOptions } from '@/components/ui/Directions';

test('directions share a destination only and preserve special characters', () => {
  const address = 'West & East #2, Café, South Africa';
  const links = mapOptions(address, false, false);
  expect(links.map(([name]) => name)).toEqual(['Google Maps', 'Waze', 'Apple Maps']);
  links.forEach(([, url], i) => {
    const dest = new URL(url);
    expect(dest.protocol).toBe('https:');
    expect(dest.searchParams.has('origin')).toBe(false);
    expect(dest.searchParams.get(['destination', 'q', 'daddr'][i])).toBe(address);
  });
});
test('use directory coordinates where known and offer Android geo only on Android', () => {
  const point = '-29.8,30.9';
  const [device, google, waze, apple] = mapOptions(point, true, true);
  expect(device[1]).toBe('geo:0,0?q=' + encodeURIComponent(point));
  expect(new URL(google[1]).searchParams.get('destination')).toBe(point);
  expect(new URL(waze[1]).searchParams.get('ll')).toBe(point);
  expect(new URL(apple[1]).searchParams.get('daddr')).toBe(point);
});
