'use client';
import { FamilyStrip } from '@/components/care/FamilyStrip';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { AppShell } from '@/components/layout/AppShell';
import { Guard } from '@/components/layout/Guard';
import { Card } from '@/components/ui/Card';
import { PetPhoto } from '@/components/pets/PetPhoto';
import { CalendarIcon, ChevronRightIcon } from '@/components/ui/icons';
import { useBeacon } from '@/lib/store';
import { day, readBook, type Pet } from '@/lib/care';

function shift(date: string, n: number) {
  const d = new Date(date + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
function Planner({ owner }: { owner: string }) {
  const [pets, setPets] = useState<Pet[]>();
  const [history, setHistory] = useState(false);
  const [shared, setShared] = useState(false);
  const [error, setError] = useState(false);
  useEffect(() => {
    let current = true;
    function refresh() {
      readBook(owner)
        .then((book) => {
          if (current) {
            setPets(book.pets);
            setError(false);
          }
        })
        .catch(() => {
          if (current) setError(true);
        });
    }
    refresh();
    window.addEventListener('focus', refresh);
    window.addEventListener('storage', refresh);
    return () => {
      current = false;
      window.removeEventListener('focus', refresh);
      window.removeEventListener('storage', refresh);
    };
  }, [owner]);
  const [offset, move] = useState(0);
  const [selected, choose] = useState('');
  const [petId, pick] = useState('');
  const all = (pets ?? [])
    .flatMap((pet) => pet.events.map((task) => ({ task, pet, date: task.done ?? task.date })))
    .filter(({ task }) => Boolean(task.done) === history)
    .sort(
      (a, b) =>
        (history ? -1 : 1) *
        (a.date + (a.task.time ?? '')).localeCompare(b.date + (b.task.time ?? '')),
    );
  const today = day();
  const active = pets?.some((p) => p.id === petId) ? petId : '';
  const items = active ? all.filter((e) => e.pet.id === active) : all;
  const days = Array.from({ length: 7 }, (_, i) => shift(today, offset + i));
  const entries = items.filter((e) =>
    selected ? e.date === selected : !offset || (e.date >= days[0] && e.date <= days[6]),
  );
  const dateLabel = (date: string) =>
    new Date(date + 'T12:00:00').toLocaleDateString('en-ZA', { day: 'numeric', month: 'short' });
  const reset = () => {
    move(0);
    choose('');
  };
  return (
    <AppShell title="Planner">
      <div className="space-y-5">
        <div className="pet-passport rounded-3xl p-5 text-white shadow-card">
          <h2 className="text-2xl font-extrabold">Care calendar</h2>
          <p className="mt-1 text-sm text-harbor-100" role="status">
            {error
              ? 'Check your connection'
              : !pets
                ? 'Loading your pets…'
                : !pets.length
                  ? shared
                    ? 'Open a shared pet for its timeline.'
                    : 'Start with a pet ID.'
                  : history
                    ? items.length +
                      ' completed · ' +
                      (pets.find((p) => p.id === active)?.name || 'My pets')
                    : items.filter((e) => e.date < today).length +
                      ' overdue · ' +
                      items.filter((e) => e.date === today).length +
                      ' due today'}
          </p>
        </div>
        {Boolean(pets?.length) && !error && (
          <section aria-label="My pets by date">
            <div className="flex flex-wrap items-center justify-between gap-1">
              <button
                className="grid h-11 w-11 place-items-center"
                aria-label="Previous week"
                onClick={() => {
                  move(offset - 7);
                  choose('');
                }}
              >
                <ChevronRightIcon className="h-5 w-5 rotate-180" />
              </button>
              <h3 className="text-sm font-bold" aria-live="polite">
                {dateLabel(days[0])} – {dateLabel(days[6])} · {days[6].slice(0, 4)}
              </h3>
              <button
                className="grid h-11 w-11 place-items-center"
                aria-label="Next week"
                onClick={() => {
                  move(offset + 7);
                  choose('');
                }}
              >
                <ChevronRightIcon className="h-5 w-5" />
              </button>
            </div>
            <div className="grid grid-cols-7 gap-1 sm:gap-2">
              {days.map((d) => {
                const date = new Date(d + 'T12:00:00'),
                  count = items.filter((e) => e.date === d).length;
                return (
                  <button
                    key={d}
                    aria-pressed={d === selected}
                    aria-current={d === today ? 'date' : undefined}
                    aria-label={
                      date.toLocaleDateString('en-ZA', { dateStyle: 'full' }) +
                      ' · ' +
                      count +
                      (history ? ' completed' : ' scheduled')
                    }
                    onClick={() => choose(d === selected ? '' : d)}
                    className={
                      'flex min-h-16 flex-col items-center justify-center rounded-xl py-2 text-xs shadow-soft ' +
                      (d === selected
                        ? 'bg-harbor-800 text-white ring-2 ring-harbor-400'
                        : 'bg-white dark:bg-stone-900 ' +
                          (d === today ? 'ring-2 ring-inset ring-harbor-500' : ''))
                    }
                  >
                    {date.toLocaleDateString('en-ZA', { weekday: 'short' })}
                    <strong className="text-base">{date.getDate()}</strong>
                    <span
                      className={
                        'h-1.5 w-1.5 rounded-full ' + (count ? 'bg-orange-500' : 'bg-transparent')
                      }
                    />
                  </button>
                );
              })}
            </div>
            <div className="mt-2 flex flex-wrap items-center justify-between gap-x-2 text-sm">
              <span aria-live="polite">
                {selected ? dateLabel(selected) : offset ? 'Selected week' : 'All dates'} ·{' '}
                {entries.length} {entries.length === 1 ? 'item' : 'items'}
              </span>
              {(offset !== 0 || selected) && (
                <button onClick={reset} className="min-h-11 font-bold">
                  Show all dates
                </button>
              )}
            </div>
            {pets && pets.length > 1 && (
              <div className="mt-2 flex flex-wrap gap-2">
                {[{ id: '', name: 'All my pets' }, ...pets].map((p) => (
                  <button
                    key={p.id}
                    onClick={() => pick(p.id)}
                    aria-pressed={active === p.id}
                    className={
                      'min-h-11 max-w-full break-words rounded-full px-4 text-sm font-semibold ' +
                      (active === p.id
                        ? 'bg-harbor-100 text-harbor-900'
                        : 'bg-white dark:bg-stone-900')
                    }
                  >
                    {p.name}
                  </button>
                ))}
              </div>
            )}
          </section>
        )}
        <div className="grid grid-cols-2 rounded-full bg-harbor-100/70 p-1 dark:bg-stone-800">
          {['Upcoming', 'Completed'].map((name, i) => (
            <button
              key={name}
              aria-pressed={history === Boolean(i)}
              onClick={() => setHistory(Boolean(i))}
              className={
                'min-h-11 rounded-full p-2.5 text-sm font-bold ' +
                (history === Boolean(i) ? 'bg-white shadow-soft dark:bg-stone-700' : '')
              }
            >
              {name}
            </button>
          ))}
        </div>

        {error ? (
          <p role="alert">
            Couldn’t load the planner.{' '}
            <button className="underline" onClick={() => location.reload()}>
              Reload
            </button>
          </p>
        ) : !pets ? (
          <p>Loading your calendar…</p>
        ) : !pets.length && shared ? null : !entries.length && (offset || selected) ? (
          <p role="status">No {history ? 'completed' : 'scheduled'} care for these dates.</p>
        ) : entries.length === 0 ? (
          <Card className="p-7 text-center">
            <CalendarIcon className="mx-auto mb-4 h-12 w-12 text-harbor-600" />
            <h3 className="text-xl font-extrabold">
              {history ? 'No completed tasks yet' : 'Nothing scheduled yet'}
            </h3>
            <p className="mt-2 text-sm text-ink-muted dark:text-stone-400">
              {history
                ? 'Mark a reminder done to see it here.'
                : pets.length
                  ? 'Choose a pet and add a date or scan a printed vet note.'
                  : 'Start with a pet ID, then add your first reminder.'}
            </p>
          </Card>
        ) : (
          entries.map(({ pet, task, date }, index) => (
            <section key={pet.id + task.id}>
              {entries[index - 1]?.date !== date && (
                <h3 className="mb-2 text-sm font-bold">
                  {!history && date < today ? 'Overdue · ' : date === today ? 'Today · ' : ''}
                  {new Date(date + 'T12:00:00').toLocaleDateString('en-ZA', {
                    day: 'numeric',
                    month: 'long',
                    year: 'numeric',
                  })}
                </h3>
              )}
              <Link href={'/care?pet=' + pet.id + '#entry-' + task.id}>
                <Card className="flex items-center gap-3 p-4">
                  <div className="h-14 w-14 shrink-0">
                    <PetPhoto
                      photoUrl={pet.photo}
                      species={pet.species}
                      alt={pet.name}
                      rounded="rounded-2xl"
                    />
                  </div>
                  <div className="min-w-0 flex-1 break-words">
                    <p className="text-xs font-bold text-harbor-700 dark:text-harbor-300">
                      {pet.name}
                    </p>
                    <strong className="break-words">{task.title}</strong>
                    {task.provider && (
                      <span className="block text-sm break-words">
                        {task.provider.name}
                        {task.origin === 'provider'
                          ? ' · Accepted suggestion'
                          : task.origin === 'scan'
                            ? ' · Approved scan'
                            : ' · Added by you'}
                      </span>
                    )}
                    {!history && task.time && <p className="text-sm font-medium">{task.time}</p>}
                  </div>
                  <ChevronRightIcon aria-hidden />
                </Card>
              </Link>
            </section>
          ))
        )}
        <FamilyStrip key={owner} onShared={setShared} planner history={history} />
        {!!pets?.length && (
          <Link
            href="/care?action=treatment"
            className="block min-h-11 rounded-full border border-current/30 px-5 py-3 text-center font-bold"
          >
            Log treatment
          </Link>
        )}
        <Link
          href={pets?.length ? '/care?add=1' : '/care'}
          className="block rounded-full bg-harbor-800 px-6 py-3 text-center font-bold text-white"
        >
          {pets?.length ? '+ Add reminder' : shared ? 'My pets' : 'Create a pet ID'}
        </Link>
      </div>
    </AppShell>
  );
}
export default function Page() {
  const { user, isLive } = useBeacon();
  return (
    <Guard>
      {(!isLive || user.id !== 'demo-user') && <Planner key={user.id} owner={user.id} />}
    </Guard>
  );
}
