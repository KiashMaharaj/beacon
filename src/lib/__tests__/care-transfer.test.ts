import { getBrowserClient } from '../supabase/client';
import { localKey, moveToAccount, readBook, writeBook, type Pet } from '../care';

jest.mock('../supabase/client', () => ({ getBrowserClient: jest.fn() }));
const pet: Pet = {
  id: '59887a44-54a6-451c-a7f9-c20d6240867d', name: 'Leo', breed: '', species: 'cat',
  birth: '', chip: '', clinic: '', colour: '', events: [],
};
const other = { ...pet, id: '7a4f92bd-3470-47bc-8701-e19702282357', name: 'Milo' };
type Row = { pets: Pet[]; revision: number };
let row: Row | null;
let failRead = false;
const table = {
  select: () => table,
  eq: () => table,
  maybeSingle: () => ({ data: row, error: failRead ? Error('offline') : null }),
  insert: (next: Row) => { row = next; return table; },
  update: (next: Row) => { row = next; return table; },
  single: () => ({ error: null }),
};
beforeEach(() => {
  localStorage.clear();
  localStorage.setItem(localKey('a'), JSON.stringify({ pets: [pet], revision: 4 }));
  row = null;
  failRead = false;
  (getBrowserClient as jest.Mock).mockReturnValue({ from: () => table });
});
it('waits for consent, transfers the latest edit and blocks stale local writes', async () => {
  const before = await readBook('a');
  expect(row).toBeNull();
  const edited = await writeBook('a', before, [{ ...pet, name: 'Luna' }]);
  expect(row).toBeNull();
  const saved = await moveToAccount('a', edited);
  expect(saved.cloud).toBe(true);
  expect(saved.pets[0].name).toBe('Luna');
  expect((await readBook('a')).pending).toBeUndefined();
  await expect(writeBook('a', edited, [pet])).rejects.toThrow();
});
it('retains other account profiles', async () => {
  row = { revision: 7, pets: [other] };
  const saved = await moveToAccount('a', await readBook('a'));
  expect(saved.pets).toEqual([other, pet]);
  expect(saved.revision).toBe(8);
});
it('keeps local records when verification fails and allows retry without duplication', async () => {
  const before = await readBook('a');
  failRead = true;
  await expect(moveToAccount('a', before)).rejects.toThrow();
  expect(localStorage.getItem(localKey('a'))).toContain('Leo');
  failRead = false;
  expect((await moveToAccount('a', await readBook('a'))).pets).toEqual([pet]);
});
it('never replaces a diverging profile with the same ID', async () => {
  row = { revision: 1, pets: [{ ...pet, name: 'Different' }] };
  await expect(moveToAccount('a', await readBook('a'))).rejects.toThrow();
  expect(row.pets[0].name).toBe('Different');
  expect(localStorage.getItem(localKey('a'))).toContain('Leo');
});
