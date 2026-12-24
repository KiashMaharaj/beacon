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
