import { z } from 'zod';
import type { Pet, Task } from './care';

export const categories = ['Vaccination', 'Tick and flea', 'Deworming', 'Medication', 'Treatment'] as const;
export const treatment = z.object({
  category: z.enum(categories),
  product: z.string().trim().max(65),
  previous: z.string().uuid().optional(),
});
type Label = z.infer<typeof treatment>;

// Record labels only. No dosing or timing rules.
// https://www.zoetis.co.za/products/dogs/simparica-chewable-tablets-for-dogs.aspx
// https://www.zoetis.co.za/products/dogs/revolution-topical-parasiticide-for-cats-and-dogs.aspx
export function products(pet: Pet, category: Label['category']) {
  const names = pet.events.flatMap(t =>
    t.treatment?.category === category && t.treatment.product ? [t.treatment.product] : []);
  if (category === 'Tick and flea' && pet.species !== 'other') {
    if (pet.species === 'dog') names.push('Simparica chewable tablets');
    names.push('Revolution topical');
  }
  return Array.from(new Set(names)).slice(-30);
}

export type TreatmentInput = {
  category: Label['category']; product: string; given: string; due: string;
  notes: string; provider?: Task['provider']; time?: string;
};

// Retain the stable event ID on completion. A confirmed next date gets a fresh ID.
// Keep notes on their own entry, outside the calendar and shared title.
export function recordTreatment(events: Task[], input: TreatmentInput, today: string,
  editing?: Task, uuid: () => string = () => crypto.randomUUID()): Task[] {
  const { given, due, provider, notes, time } = input;
  const meta = treatment.parse({ ...input, previous: editing?.treatment?.previous });
  const title = [meta.category, meta.product].filter(Boolean).join(' · ');
  const valid = (d: string) => z.string().date().safeParse(d).success;
  if (editing && (!editing.treatment || !events.some(t => t.id === editing.id)))
    throw Error('Reload this entry before editing.');
  if (!given && (!due || editing?.done)) throw Error('Enter the date given.');
  if (given && (!valid(given) || given > today)) throw Error('Use today or an earlier date for care already given.');
  if (due && (!valid(due) || (given && due <= given))) throw Error('Choose a next date after the date given.');
  if (provider && !provider.name.trim()) throw Error('Enter a business name or remove the provider.');
  const prior = events.find(t => t.id === meta.previous);
  if (prior?.done && (given || due) <= prior.done) throw Error('Choose a date after the previous treatment.');
  const following = editing && events.find(t => t.treatment?.previous === editing.id);
  if (following && (due || given >= (following.done || following.date)))
    throw Error('Check the following entry. Its date must come after this one.');
  const rest = events.filter(t => t.id !== editing?.id);
  const normalize = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ');
  for (const t of rest) {
    if (normalize(t.title) !== normalize(title) &&
        (t.treatment || !meta.product || normalize(t.title) !== normalize(meta.product))) continue;
    const date = t.done || t.date;
    if (date === given || date === due || (!t.done && due))
      throw Error('Check the existing entry for this treatment. Update it or mark it given instead.');
  }
  const id = editing?.id ?? uuid();
  const item: Task = { id, title, provider, origin: 'owner', treatment: meta,
    source: notes.trim(), date: given || due, done: given || undefined, time: !given ? time : undefined };
  if (!given || !due) return [...rest, item];
  return [...rest, item, { ...item, id: uuid(), date: due, done: undefined, source: '',
    time, treatment: { ...meta, previous: id } }];
}
