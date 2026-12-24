import { z } from 'zod';
import type { Pet } from './care';
import type { Database } from './database.types';

export const templates = {
  Clinic: ['Reason for visit', 'Recent care dates', 'Allergies and medication', 'Previous records'],
  Grooming: [
    'Requested groom',
    'Handling preferences',
    'Skin sensitivities',
    'Vaccination evidence',
  ],
  Boarding: [
    'Stay dates',
    'Vaccination evidence',
    'Flea and tick treatment',
    'Feeding and medication',
  ],
  Insurance: ['Policy reference', 'Treatment dates', 'Itemised invoice', 'Clinical report'],
};
export type Service = keyof typeof templates;
export type RequestRow = Database['public']['Tables']['care_requests']['Row'];
export const labels = {
  breed: 'Breed',
  birth: 'Date of birth',
  weight: 'Weight (kg)',
  allergies: 'Allergies',
  medication: 'Medication',
  conditions: 'Conditions',
  handling: 'Handling preferences',
  clinic: 'Usual clinic',
  insurance: 'Insurance and policy',
  chip: 'Microchip',
};
export const packetSchema = z.object({
  purpose: z.enum(['Clinic', 'Grooming', 'Boarding', 'Insurance']).optional(),
  answers: z
    .array(z.object({ item: z.string().max(900), answer: z.string().max(350) }))
    .max(8)
    .optional(),
  pet: z.string().min(1).max(80),
  details: z.array(z.string().max(360)).max(12),
  dates: z.array(z.string().max(180)).max(40),
  note: z.string().max(700),
  photos: z
    .array(
      z.object({
        title: z.string().max(60),
        image: z
          .string()
          .max(480000)
          .regex(/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/),
      }),
    )
    .max(3),
});
export type Packet = z.infer<typeof packetSchema>;
export const fields = Object.keys(labels) as (keyof typeof labels)[];
export function makePacket(pet: Pet, chosen: string[], note: string): Packet {
  return {
    pet: pet.name + ' · ' + pet.species,
    details: fields
      .filter((f) => chosen.includes(f) && pet[f])
      .map((f) => labels[f] + ' · ' + pet[f]),
    dates: pet.events
      .filter((t) => chosen.includes(t.id))
      .map((t) => (t.done ? 'Completed ' : 'Due ') + (t.done ?? t.date) + ' · ' + t.title),
    note: note.trim(),
    photos: (pet.documents ?? [])
      .filter((d) => chosen.includes(d.id))
      .map(({ title, image }) => ({ title, image })),
  };
}

// Count each request once, including those awaiting a second submission.
export function firstReview(rows: Pick<RequestRow, 'stage' | 'revisions'>[]) {
  const decided = rows.filter(
    (r) => r.stage === 'Reviewed' || r.stage === 'Needs information' || r.revisions > 1,
  );
  const complete = decided.filter((r) => r.stage === 'Reviewed' && r.revisions === 1).length;
  return { complete, total: decided.length, followUps: decided.length - complete };
}
