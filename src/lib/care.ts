import { treatment } from './treatments';
import { z } from 'zod';
import { getBrowserClient } from './supabase/client';

const event = z.object({
  treatment: treatment.optional(),
  provider:z.object({id:z.string().min(1).max(100).optional(),name:z.string().trim().min(1).max(180),kind:z.enum(["Clinic","Grooming","Boarding","Shelter","Other"])}).optional(),
  origin:z.enum(["owner","scan","provider"]).optional(),
  id: z.string().uuid(),
  title: z.string().min(1).max(100),
  date: z.string().date(),
  time: z
    .string()
    .regex(/^([01]\d|2[0-3]):[0-5]\d$/)
    .optional(),
  source: z.string().max(180),
  done: z.string().date().optional(),
});
const pets = z.array(
  z.object({
    id: z.string().uuid(),
    name: z.string().trim().min(1).max(60),
    species: z.enum(['dog', 'cat', 'other']),
    breed: z.string().max(80),
    colour: z.string().max(60),
    birth: z.union([z.literal(''), z.string().date()]),
    chip: z.string().max(40),
    clinicId: z.string().max(100).optional(),
    clinic: z.string().max(90),
    weight:z.string().max(12).optional(),
    allergies:z.string().max(300).optional(),
    medication:z.string().max(300).optional(),
    conditions:z.string().max(300).optional(),
    handling:z.string().max(300).optional(),
    insurance: z.string().max(120).optional(),
    documents: z.array(z.object({
      id:z.string().uuid(),title:z.string().trim().min(1).max(60),
      image:z.string().max(480000).regex(/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/),
    })).optional(),
    events: z.array(event),
    photo: z
      .string()
      .regex(/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/)
      .max(200000)
      .optional(),
    report: z.string().optional(),
  }),
);
export type Pet = z.infer<typeof pets>[number];
export type Task = z.infer<typeof event>;
export type Book = { pets: Pet[]; revision: number; cloud: boolean; pending?: { pets: Pet[]; revision: number } };
export const localKey = (id: string) => 'beacon.care.v1.' + id;
export function day() {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}
function local(id: string): Book {
  const data = JSON.parse(localStorage.getItem(localKey(id)) || '{"pets":[],"revision":0}');
  return {
    pets: pets.parse(data.pets),
    revision: z.number().int().parse(data.revision),
    cloud: false,
  };
}
export async function readBook(id: string): Promise<Book> {
  const client = getBrowserClient();
  if (!client) return local(id);
  const { data, error } = await client
    .from('pet_care')
    .select('pets,revision')
    .eq('owner_id', id)
    .maybeSingle();
  // A missing migration is distinct from a connectivity failure. Never overwrite
  // remote records with a local fallback, or silently migrate private data.
  if (error && ['PGRST205', '42P01'].includes(error.code)) return local(id);
  if (error) throw error;
  const account: Book = { cloud: true, revision: data?.revision ?? 0, pets: pets.parse(data?.pets ?? []) };
  let device: Book;
  try {
    device = local(id);
  } catch (error) {
    if (!data) throw error;
    return account;
  }
  if (!device.pets.length) return account;
  return { ...(data ? account : device), pending: device };
}

// Transfer only the signed-in owner's reviewed snapshot. The existing revision
// checks prevent this transfer overwriting edits made elsewhere.
export async function moveToAccount(id: string, book: Book): Promise<Book> {
  const pending = book.pending;
  if (!pending || local(id).revision !== pending.revision) throw Error('Reload before moving');
  const account = book.cloud ? book : { cloud: true, revision: 0, pets: [] };
  const additions = pending.pets.filter(p => {
    const existing = account.pets.find(q => q.id === p.id);
    if (existing && JSON.stringify(existing) !== JSON.stringify(p)) throw Error('Conflicting record');
    return !existing;
  });
  if (additions.length) await writeBook(id, account, [...account.pets, ...additions]);
  const verified = await readBook(id);
  if (!verified.cloud || !pending.pets.every(p => verified.pets.some(
    q => q.id === p.id && JSON.stringify(q) === JSON.stringify(p)
  ))) throw Error('Unable to verify transfer');
  // Keep a revision marker so another open tab cannot restore a stale copy.
  if (local(id).revision !== pending.revision) throw Error('Device changed');
  localStorage.setItem(localKey(id), JSON.stringify({ pets: [], revision: pending.revision + 1 }));
  return { ...verified, pending: undefined };
}
export async function writeBook(id: string, book: Book, next: Pet[]): Promise<Book> {
  const updated = { pets: pets.parse(next), revision: book.revision + 1 };
  if (!book.cloud) {
    if (local(id).revision !== book.revision) throw Error('Changed in another tab');
    localStorage.setItem(localKey(id), JSON.stringify(updated));
  } else {
    const table = getBrowserClient()!.from('pet_care');
    const action =
      book.revision === 0
        ? table.insert({ owner_id: id, ...updated })
        : table.update(updated).eq('owner_id', id).eq('revision', book.revision);
    const { error } = await action.select('revision').single();
    if (error) throw error;
  }
  return {
    ...updated, cloud: book.cloud,
    pending: book.cloud ? book.pending : book.pending && updated.pets.length ? updated : undefined,
  };
}

export function calendar(name: string, task: Task) {
  const summary = (name + ' • ' + task.title).replace(/[\r\n]/g, ' ').replace(/([,;\\])/g, '\\$1');
  const stamp = new Date().toISOString().split('.')[0].replace(/[-:]/g, '') + 'Z';
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Beacon//Care//EN',
    'BEGIN:VEVENT',
    'UID:' + task.id + '@beacon.local',
    'DTSTAMP:' + stamp,
    ...(task.time
      ? [
          'DTSTART:' + task.date.replaceAll('-', '') + 'T' + task.time.replace(':', '') + '00',
          'DURATION:PT30M',
        ]
      : ['DTSTART;VALUE=DATE:' + task.date.replaceAll('-', '')]),
    'SUMMARY:' + summary,
    'BEGIN:VALARM',
    task.time ? 'TRIGGER:-PT1H' : 'TRIGGER:-P1D',
    'ACTION:DISPLAY',
    'DESCRIPTION:Pet care reminder',
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
    '',
  ].join('\r\n');
}

export function careSummary(pet: Pet, selected: string[]) {
  const entries = pet.events
    .filter((t) => selected.includes(t.id))
    .sort((a, b) => (a.done ?? a.date).localeCompare(b.done ?? b.date));
  return [
    pet.name + ' · ' + pet.species,
    ...entries.map((t) => {
      const date = new Date((t.done ?? t.date) + 'T12:00:00').toLocaleDateString('en-ZA', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      });
      return (
        (t.done ? 'Completed' : 'Due') +
        ' · ' +
        date +
        (!t.done && t.time ? ' at ' + t.time : '') +
        ' — ' +
        t.title
      );
    }),
    'Owner’s summary from Beacon. This is not a vet certificate.',
  ].join('\n');
}
