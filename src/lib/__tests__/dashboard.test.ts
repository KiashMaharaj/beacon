import { schedule, maps } from '../dashboard';
import { destination, safeDestination, loginPath } from '../destinations';
import type { Pet } from '../care';
it('sorts across pets, splits after today and skips completed tasks', () => {
  const make = (name: string, date: string, time: string, done?: string) =>
    ({ name, events: [{ date, time, done }] }) as Pet;
  const agenda = schedule(
    [
      make('Leo', '2027-01-01', '13:00'),
      make('Max', '2026-12-31', '14:00'),
      make('Milo', '2026-12-31', '09:00'),
      make('Luna', '2026-12-30', '12:00', '2026-12-30'),
    ],
    '2026-12-31',
  );
  expect(agenda.due.map((e) => e.pet.name)).toEqual(['Milo', 'Max']);
  expect(agenda.upcoming[0].pet.name).toBe('Leo');
});
it('preserves intended login destinations and rejects outside redirects', () => {
  for (const path of ['/requests','/business','/planner', '/community', '/discover', '/home', '/care', '/report/found']) {
    expect(
      destination(new URL(loginPath(path), 'https://test.local').searchParams.get('next')),
    ).toBe(path);
  }
  expect(safeDestination('//other.example')).toBe('/home');
  expect(destination('constructor')).toBe('/home');
});
it('keeps places and suburbs in one maps query', () => {
  expect(new URL(maps('Cafés', 'Sea Point & surrounds')).searchParams.get('query')).toBe(
    'Cafés near Sea Point & surrounds',
  );
});

it('preserves only exact community report and sighting destinations',()=>{
 const path='/pets/00000000-0000-4000-8000-000000000003';
 for(const p of [path,path+'/sighting']){
 expect(destination(new URL(loginPath(p),'https://example.invalid').searchParams.get('next'))).toBe(p);
 expect(safeDestination(p)).toBe(p);
 }
 for(const p of [path+'/edit',path+'?next=evil',path+'%2f..','/'+path,'/pets/abc']){
 expect(destination(p)).toBe('/home');
 expect(safeDestination(p)).toBe('/home');
 }
});
