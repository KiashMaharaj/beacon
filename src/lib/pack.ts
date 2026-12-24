import { type Pet } from './care';
import { makePacket, type Packet, type Service } from './intake';
export const purposes = {
  Clinic: {
    title: 'Vet visit',
    description: 'Care history, medication and your questions',
    hint: 'What changed, and when did it start?',
  },
  Grooming: {
    title: 'Grooming',
    description: 'Coat care, sensitivities and handling',
    hint: 'Describe the cut or service you want.',
  },
  Boarding: {
    title: 'Boarding',
    description: 'Stay dates, vaccinations and daily routines',
    hint: 'When are drop-off and collection?',
  },
  Insurance: {
    title: 'Insurance claim',
    description: 'Treatment dates, invoices and clinical records',
    hint: 'Add your policy reference if requested.',
  },
};
export const prompts: Record<string, string> = {
  'Recent care dates': 'Select saved dates or enter recent visits.',
  'Allergies and medication': 'List any known sensitivities and current medication.',
  'Previous records': 'Attach a previous report if relevant.',
  'Handling preferences': 'What helps your pet stay calm?',
  'Skin sensitivities': 'Which products or areas should the groomer avoid?',
  'Vaccination evidence': 'Attach a clear photo of the vaccination card.',
  'Flea and tick treatment': 'Choose a completed treatment or add the date.',
  'Feeding and medication': 'What does your pet need each day?',
  'Treatment dates': 'When did treatment take place?',
  'Itemised invoice': 'Attach a photo showing the clinic, date and line items.',
  'Clinical report': 'Add a photo of the report from your vet.',
};
export type Attachment = { title: string; image: string };
export type ResponseItem = { answer: string; keys: string[]; extra?: Attachment; skip?: boolean };
export const empty: ResponseItem = { answer: '', keys: [] };
export function filled(item: ResponseItem) {
  return !!(item.answer.trim() || item.keys.length || item.extra);
}
export function assemble(
  pet: Pet,
  service: Service,
  items: string[],
  responses: ResponseItem[],
  note: string,
): Packet {
  const keys = responses.flatMap((a) => a.keys);
  const base = makePacket(pet, keys, note);
  const photos = [...base.photos, ...responses.flatMap((a) => (a.extra ? [a.extra] : []))];
  const answers = responses.flatMap(({ answer }, i) =>
    answer.trim() ? [{ item: items[i], answer: answer.trim() }] : [],
  );
  return { ...base, photos, purpose: service, answers };
}
export function summaryText(p: Packet) {
  return [
    p.purpose ? purposes[p.purpose].title + ' · Beacon' : 'Beacon',
    p.pet,
    ...(p.answers ?? []).map((a) => a.item + ' — ' + a.answer),
    ...p.details,
    ...p.dates,
    p.note,
    p.photos.length ? 'Photos omitted from this text. See the PDF for attachments.' : '',
  ]
    .filter(Boolean)
    .join('\n');
}
