import { makePacket } from '../intake';
import { calendar, careSummary, readBook, writeBook, type Pet } from '../care';

jest.mock('../supabase/client', () => ({ getBrowserClient: () => null }));
const pet: Pet = {
  id: 'cb5123b2-6556-4019-99fe-1348d4899f16',
  name: 'Milo',
  breed: '',
  species: 'cat',
  birth: '',
  chip: 'private',
  clinic: '',
  colour: 'tan',
  events: [],
};
beforeEach(() => localStorage.clear());

it('persists care by account and prevents stale saves', async () => {
  const initial = await readBook('a');
  await writeBook('a', initial, [pet]);
  expect((await readBook('a')).pets).toEqual([pet]);
  expect((await readBook('b')).pets).toEqual([]);
  await expect(writeBook('a', initial, [])).rejects.toThrow();
});
it('exports an all-day reminder without including private clinical notes', () => {
  const event = calendar('Milo', {
    id: pet.id,
    title: 'Checkup',
    date: '2028-02-01',
    source: 'private',
  });
  expect(event).toContain('DTSTART;VALUE=DATE:20280201');
  expect(event).toContain('TRIGGER:-P1D');
  expect(event).not.toContain('private');
});
const timed = {
  id: pet.id,
  title: 'Vet visit',
  date: '2029-03-10',
  time: '09:15',
  source: 'confidential',
};
it('exports a timed local appointment with an alarm', () => {
  const ics = calendar(pet.name, timed);
  expect(ics).toContain('DTSTART:20290310T091500');
  expect(ics).toContain('TRIGGER:-PT1H');
  expect(ics).not.toContain(timed.source);
});
it('only shares selected entries and omits confidential fields', () => {
  const summary = careSummary(
    { ...pet, clinic: 'hidden', events: [timed, { ...timed, id: '2', title: 'Other' }] },
    [timed.id],
  );
  expect(summary).toContain('09:15');
  expect(summary).not.toMatch(/confidential|private|hidden|Other/);
});
it('rejects invalid times', async () => {
  await expect(
    writeBook('a', await readBook('a'), [{ ...pet, events: [{ ...timed, time: '26:15' }] }]),
  ).rejects.toThrow();
});

it('keeps provider metadata private across save, summary, calendar and pack', async () => {
  const event: Pet['events'][number] = {
    id: pet.id,
    title: 'Grooming',
    date: '2029-12-10',
    source: '',
    origin: 'scan',
    provider: { name: 'Private salon', id: 'private-id', kind: 'Grooming' },
  };
  const profile = { ...pet, events: [event] };
  await writeBook('a', await readBook('a'), [profile]);
  expect((await readBook('a')).pets[0]).toEqual(profile);
  for (const text of [
    JSON.stringify(makePacket(profile, [event.id], '')),
    careSummary(profile, [event.id]),
    calendar(profile.name, event),
  ]) {
    expect(text).toContain('Grooming');
    expect(text).not.toMatch(/Private salon|private-id|scan/);
  }
});
