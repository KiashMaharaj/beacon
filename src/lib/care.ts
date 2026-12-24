import { z } from 'zod';
import { getBrowserClient } from './supabase/client';

const event = z.object({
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
    clinic: z.string().max(90),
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
export type Book = { pets: Pet[]; revision: number; cloud: boolean };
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
  if (!data && local(id).pets.length) return local(id);
  return { cloud: true, revision: data?.revision ?? 0, pets: pets.parse(data?.pets ?? []) };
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
  return { ...updated, cloud: book.cloud };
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
