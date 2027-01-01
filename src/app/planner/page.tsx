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
  const entries = (pets ?? [])
    .flatMap((pet) => pet.events.map((task) => ({ task, pet, date: task.done ?? task.date })))
    .filter(({ task }) => Boolean(task.done) === history)
    .sort(
      (a, b) =>
        (history ? -1 : 1) *
        (a.date + (a.task.time ?? '')).localeCompare(b.date + (b.task.time ?? '')),
    );
  const today = day();
  return (
    <AppShell title="Planner">
      <div className="space-y-5">
        <div className="pet-passport rounded-3xl bg-harbor-800 p-5 text-white shadow-card">
          <p className="text-xs font-extrabold uppercase tracking-widest text-harbor-100">
            {new Date().toLocaleDateString('en-ZA', {
              weekday: 'long',
              day: 'numeric',
              month: 'long',
            })}
          </p>
          <h2 className="mt-1 text-3xl font-extrabold tracking-tight">Your care calendar</h2>
          <p className="mt-2 text-sm text-harbor-100">
            {!pets
              ? 'Loading your pets…'
              : history
                ? 'Visits and treatments you’ve recorded.'
                : pets.length
                  ? pets.length +
                    (pets.length === 1 ? ' pet' : ' pets') +
                    ' · ' +
                    entries.filter((e) => e.date < today).length +
                    ' overdue · ' +
                    entries.filter((e) => e.date === today).length +
                    ' due today'
                  : shared ? 'Open a family pet below to see every treatment.' : 'Create a pet ID to start planning.'}
          </p>
        </div>
        <div className="grid grid-cols-2 rounded-full bg-harbor-100/70 p-1 dark:bg-stone-800">
          {['Upcoming', 'Completed'].map((name, i) => (
            <button
              key={name}
              aria-pressed={history === Boolean(i)}
              onClick={() => setHistory(Boolean(i))}
              className={
                'rounded-full p-2.5 text-sm font-bold ' +
                (history === Boolean(i) ? 'bg-white shadow-soft dark:bg-stone-700' : '')
              }
            >
              {name}
            </button>
          ))}
        </div>
        <FamilyStrip key={owner} onShared={setShared} planner history={history} />
        {error ? (
          <p role="alert">
            Couldn’t load the planner.{' '}
            <button className="underline" onClick={() => location.reload()}>
              Reload
            </button>
          </p>
        ) : !pets ? (
          <p>Loading your calendar…</p>
        ) : !pets.length && shared ? null : entries.length === 0 ? (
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
            <section key={task.id}>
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
                    <strong className="break-words">{task.title}</strong>{task.provider&&<span className="block text-sm break-words">{task.provider.name}{task.origin==="provider"?" · Accepted suggestion":task.origin==="scan"?" · Approved scan":" · Added by you"}</span>}
                    {!history && task.time && <p className="text-sm font-medium">{task.time}</p>}
                  </div>
                  <ChevronRightIcon aria-hidden />
                </Card>
              </Link>
            </section>
          ))
        )}
        {!!pets?.length && <Link href="/care?action=treatment"
          className="block min-h-11 rounded-full border border-current/30 px-5 py-3 text-center font-bold">
          Log treatment
        </Link>}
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
