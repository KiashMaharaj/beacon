import { firstReview, makePacket, packetSchema } from '../intake';
import { type Pet, careSummary } from '../care';
const pet: Pet = {
  id: 'owner-only',
  name: 'Max',
  species: 'dog',
  breed: 'Pug',
  birth: '',
  colour: '',
  clinic: 'vet',
  chip: 'secret-chip',
  insurance: 'policy',
  medication: 'private',
  allergies: 'private',
  handling: 'nervous',
  events: [{ id: 'event', date: '2026-12-24', title: 'Vaccination', source: 'private note' }],
  documents: [{ id: 'img', title: 'card', image: 'data:image/jpeg;base64,QUFB' }],
};
it('sends only name and species by default', () => {
  expect(makePacket(pet, [], '')).toEqual({
    pet: 'Max · dog',
    details: [],
    dates: [],
    note: '',
    photos: [],
  });
});
it('selects individual details and photos without notes or internal identifiers', () => {
  const data = makePacket(pet, ['handling', 'event', 'img'], ' Hello ');
  expect(packetSchema.parse(data)).toEqual({
    pet: 'Max · dog',
    details: ['Handling preferences · nervous'],
    dates: ['Due 2026-12-24 · Vaccination'],
    note: 'Hello',
    photos: [{ title: 'card', image: pet.documents![0].image }],
  });
  expect(careSummary(pet, ['event'])).not.toMatch(/nervous|private|secret-chip|policy|jpeg/);
});
it('rejects remote images and oversized sets', () => {
  const data = makePacket(pet, ['img'], '');
  expect(packetSchema.safeParse({ ...data, photos: Array(4).fill(data.photos[0]) }).success).toBe(
    false,
  );
  expect(
    packetSchema.safeParse({ ...data, photos: [{ title: 'x', image: 'https://example.org/a' }] })
      .success,
  ).toBe(false);
});
it('counts a follow-up only once and excludes requests awaiting first review', () => {
  expect(
    firstReview([
      { stage: 'Requested', revisions: 0 },
      { stage: 'Submitted', revisions: 1 },
      { stage: 'Submitted', revisions: 2 },
      { stage: 'Needs information', revisions: 1 },
      { stage: 'Reviewed', revisions: 1 },
      { stage: 'Reviewed', revisions: 3 },
    ]),
  ).toEqual({ complete: 1, total: 4, followUps: 3 });
});
