import type { Pet } from './care';
export function schedule(pets: Pet[], today: string) {
  const entries = pets
    .flatMap((pet) => pet.events.filter((task) => !task.done).map((task) => ({ pet, task })))
    .sort((a, b) =>
      (a.task.date + (a.task.time ?? '')).localeCompare(b.task.date + (b.task.time ?? '')),
    );
  return {
    due: entries.filter((e) => e.task.date <= today),
    upcoming: entries.filter((e) => e.task.date > today),
  };
}
export function maps(place: string, area = '') {
  return (
    'https://www.google.com/maps/search/?api=1&query=' +
    encodeURIComponent(place + ' near ' + (area.trim() || 'me'))
  );
}

export function petFacts(pet: Pet, today: string) {
  const year = Number(today.slice(0, 4));
  const birthday = pet.birth.slice(5);
  const age = year - Number(pet.birth.slice(0, 4)) - Number(today.slice(5) < birthday);
  const visit = pet.events
    .filter(
      (t) =>
        !t.treatment && t.done &&
        t.done <= today &&
        /\b(vet|clinic|checkup|check-up|consultation)\b/i.test(t.title),
    )
    .map((t) => t.done!)
    .sort()
    .pop();
  return {
    age:
      !pet.birth || age < 0
        ? 'Age unknown'
        : age === 0
          ? 'Under a year'
          : age === 1
            ? '1 year'
            : age + ' years',
    birthday: pet.birth
      ? new Date(pet.birth + 'T12:00:00').toLocaleDateString('en-GB', {
          day: 'numeric',
          month: 'short',
        })
      : 'Not set',
    visit,
  };
}
