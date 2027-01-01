import { products, recordTreatment, type TreatmentInput } from '../treatments';
import { calendar, careSummary, readBook, writeBook, type Pet, type Task } from '../care';
import { schedule } from '../dashboard';
jest.mock('../supabase/client', () => ({ getBrowserClient: () => null }));
const today = '2027-01-01';
const pet: Pet = {
  id: '320ef95d-a01c-4642-b9e7-4be140492a37', species: 'dog', name: 'Milo',
  breed: '', colour: '', clinic: '', chip: '', birth: '', events: [],
};
const input: TreatmentInput = {
  category: 'Vaccination', product: 'Sample', given: '2026-10-25', due: '2026-12-25',
  notes: 'private memo', provider: { name: 'Test clinic', kind: 'Clinic' },
};
let count = 0;
const make = (events: Task[] = [], changes: Partial<TreatmentInput> = {}, edit?: Task) =>
  recordTreatment(events, { ...input, ...changes }, today, edit,
    () => 'd5deb459-8138-456d-943d-' + String(++count).padStart(12, '0'));

it('saves the pair together and keeps legacy entries intact across revisions', async () => {
  const old: Task = {id:pet.id, title:'Visit', origin:'provider', source:'visit', date:today};
  const events = make([old]);
  const book = await readBook('test');
  await writeBook('test', book, [{ ...pet, events }]);
  expect((await readBook('test')).pets[0].events).toEqual(events);
  expect(events[0]).toBe(old);
  await expect(writeBook('test', book, [pet])).rejects.toThrow();
  expect((await readBook('other')).pets).toHaveLength(0);
});
it('integrates an overdue reminder and preserves history without exporting notes', () => {
  const events = make();
  const p = { ...pet, events };
  expect(schedule([p], today).due[0].task).toBe(events[1]);
  expect(events[1].treatment?.previous).toBe(events[0].id);
  expect(events[1].source).toBe('');
  expect(calendar(p.name, events[1])).toContain('20261225');
  expect(careSummary(p, events.map(t => t.id))).not.toContain('private memo');
});
it('does not infer a schedule, accepts custom names and filters by species', () => {
  const events = make([], {due:'', product:'Custom'});
  expect(events).toHaveLength(1);
  expect(products({...pet, events}, 'Vaccination')).toEqual(['Custom']);
  expect(products(pet,'Tick and flea')).toContain('Simparica chewable tablets');
  expect(products({...pet,species:'cat'},'Tick and flea')).not.toContain('Simparica chewable tablets');
  expect(products({...pet,species:'other'},'Tick and flea')).toEqual([]);
});
it('rejects duplicates, invalid dates, future completions and conflicting next dates', () => {
  expect(() => make(make(), {product:' sample '})).toThrow();
  expect(() => make([], {given:'2026-11-31'})).toThrow();
  expect(() => make([], {given:'2027-01-02',due:''})).toThrow();
  expect(() => make([], {due:input.given})).toThrow();
  expect(() => make(make(), {given:today,due:'2027-02-01'})).toThrow();
});
it('edits and completes in place with a fresh reviewed due date', () => {
  const events = make();
  const edited = make(events,{given:'',due:today,time:'12:30'},events[1]);
  expect(edited[1].id).toBe(events[1].id);
  expect(calendar('Milo',edited[1])).toContain('20270101T123000');
  const next = make(edited,{given:today,due:'2027-02-01'},edited[1]);
  expect(next[1].done).toBe(today);
  expect(next[2].treatment?.previous).toBe(edited[1].id);
  expect(next.filter(t=>!t.done)).toHaveLength(1);
  expect(()=>make(next,{given:today,due:''},next[0])).toThrow();
});
