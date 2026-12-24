'use client';
import { RewardsLink } from '@/components/care/RewardsLink';
import { Pending } from '@/components/care/Followup';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { AppShell } from '@/components/layout/AppShell';
import { Guard } from '@/components/layout/Guard';
import { PetPhoto } from '@/components/pets/PetPhoto';

import {
  SparkleIcon,
  PetIDIcon,
  ShareIcon,
  CalendarIcon,
  CameraIcon,
  ClockIcon,
  MapPinIcon,
  PlusIcon,
  ChevronRightIcon,
  SearchIcon,
} from '@/components/ui/icons';
import { getBrowserClient } from '@/lib/supabase/client';
import { useBeacon } from '@/lib/store';
import { day, readBook, type Book } from '@/lib/care';
import { schedule, petFacts } from '@/lib/dashboard';

const link = 'touch-link text-sm font-bold text-harbor-700 dark:text-harbor-300';
const heading = 'text-base font-extrabold tracking-tight';
function Dashboard({ owner }: { owner: string }) {
  const [waiting, setWaiting] = useState(0);
  useEffect(() => {
    const client = getBrowserClient();
    if (!client) return;
    let active = true;
    async function check() {
      const { count, error } = await client!
        .from('care_requests')
        .select('id', { count: 'exact', head: true })
        .neq('provider_id', owner)
        .in('stage', ['Requested', 'Needs information'])
        .gt('expires_at', new Date().toISOString());
      if (active && !error) setWaiting(count ?? 0);
    }
    void check();
    window.addEventListener('focus', check);
    return () => {
      active = false;
      window.removeEventListener('focus', check);
    };
  }, [owner]);
  const [book, setBook] = useState<Book>();
  const [error, setError] = useState(false);
  const [now, setNow] = useState(() => new Date());
  const [selected, setSelected] = useState('');
  useEffect(() => {
    try {
      setSelected(sessionStorage.getItem('beacon.selected.' + owner) ?? '');
    } catch {}
  }, [owner]);
  useEffect(() => {
    let seq = 0;
    function refresh() {
      const id = ++seq;
      setNow(new Date());
      readBook(owner)
        .then((value) => {
          if (id === seq) {
            setBook(value);
            setError(false);
          }
        })
        .catch(() => {
          if (id === seq) setError(true);
        });
    }
    refresh();
    const interval = setInterval(() => setNow(new Date()), 60000);
    window.addEventListener('focus', refresh);
    window.addEventListener('storage', refresh);
    return () => {
      seq++;
      clearInterval(interval);
      window.removeEventListener('focus', refresh);
      window.removeEventListener('storage', refresh);
    };
  }, [owner]);
  const pets = book?.pets ?? [];
  const current = pets.find((p) => p.id === selected) ?? pets[0];
  const today = day();
  const { due, upcoming } = schedule(current ? [current] : [], today);
  const visit = current?.events
    .filter(
      (t) =>
        t.done &&
        t.done <= today &&
        /\b(vet|clinic|checkup|check-up|consultation|grooming|boarding visit)\b/i.test(t.title),
    )
    .sort((a, b) => b.done!.localeCompare(a.done!))[0];
  const latest = current?.events
    .filter((t) => t.done)
    .sort((a, b) => b.done!.localeCompare(a.done!))[0];
  const facts = current && petFacts(current, today);
  function row({ task, pet }: (typeof due)[number]) {
    const date = new Date(task.date + 'T12:00:00');
    return (
      <Link
        key={task.id}
        href={'/care?pet=' + pet.id + '#entry-' + task.id}
        className="flex items-center gap-3 border-t border-stone-200/60 py-3 last:pb-0 hover:opacity-80 dark:border-stone-700"
      >
        <span
          className={
            'flex h-11 w-11 shrink-0 flex-col items-center justify-center rounded-2xl ' +
            (task.date < today ? 'bg-red-100 text-red-900' : 'bg-harbor-100 text-harbor-900')
          }
        >
          <span className="text-xs font-extrabold uppercase">
            {date.toLocaleDateString('en-ZA', { month: 'short' })}
          </span>
          <strong className="text-lg leading-5">{date.getDate()}</strong>
        </span>
        <div className="min-w-0 flex-1 break-words">
          <strong>{task.title}</strong>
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
          <div className="text-sm text-ink-muted dark:text-stone-300">
            {pet.name}
            {task.date < today ? ' · Overdue' : task.date === today ? ' · Today' : ''}
            {date.getFullYear() !== now.getFullYear() ? ' · ' + date.getFullYear() : ''}
            {task.time ? ' · ' + task.time : ''}
          </div>
        </div>
        <ChevronRightIcon aria-hidden />
      </Link>
    );
  }
  return (
    <AppShell title="Beacon" wide action={<RewardsLink key={'rewards' + owner} />}>
      <div className="mx-auto max-w-4xl space-y-5 py-2">
        <Pending key={owner} />
        {error ? (
          <p role="alert">
            Could not load pets.{' '}
            <button className="underline" onClick={() => location.reload()}>
              Retry
            </button>
          </p>
        ) : !book ? (
          <p role="status">Loading pets…</p>
        ) : current && facts ? (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2">
              {pets.length > 1 ? (
                <select
                  aria-label="Selected pet"
                  className="max-w-[36%] rounded-xl border bg-transparent p-2 dark:bg-stone-900"
                  value={current.id}
                  onChange={(e) => {
                    setSelected(e.target.value);
                    try {
                      sessionStorage.setItem('beacon.selected.' + owner, e.target.value);
                    } catch {}
                  }}
                >
                  {pets.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              ) : (
                <span className="text-sm font-semibold">My pet</span>
              )}
              <Link
                href={'/care?pet=' + current.id + '#lost'}
                className="inline-flex min-h-11 items-center gap-1 text-sm font-bold text-orange-900 dark:text-orange-200"
              >
                <SearchIcon className="h-4 w-4" />
                Lost Mode
              </Link>
              <Link href="/care?action=new" className={link}>
                <PlusIcon className="mr-1 h-4 w-4" />
                Add pet
              </Link>
            </div>
            <section className="flex flex-wrap items-center gap-3 border-b border-harbor-100 pb-5 dark:border-stone-700">
              <div className="h-20 w-20 shrink-0 sm:h-28 sm:w-28">
                <PetPhoto
                  species={current.species}
                  photoUrl={current.photo}
                  alt=""
                  rounded="rounded-2xl"
                />
              </div>
              <div className="min-w-0 flex-1 break-words">
                <h2 className="text-2xl font-extrabold">{current.name}</h2>
                <p className="text-sm capitalize">
                  {current.breed || current.species} · {facts.age}
                </p>
                <Link className={link} href={'/care?pet=' + current.id}>
                  Pet ID &amp; documents →
                </Link>
              </div>
              <dl className="grid w-full grid-cols-3 gap-2 text-sm sm:w-auto sm:gap-6">
                {[
                  ['Birthday', facts.birthday],
                  [
                    'Last visit',
                    visit
                      ? [visit.done, visit.provider?.name].filter(Boolean).join(' · ')
                      : facts.visit || 'Not logged',
                  ],
                  ['Documents', String(current.documents?.length || 0)],
                ].map(([k, v]) => (
                  <div key={k}>
                    <dt className="text-xs opacity-75">{k}</dt>
                    <dd className="mt-1 font-bold break-words">{v}</dd>
                  </div>
                ))}
              </dl>
            </section>
          </>
        ) : (
          <section className="space-y-3 border-b pb-5">
            <h2 className="text-xl font-bold">Start with your pet</h2>
            <p>Add a name and species now. Add birthdays, visits and documents as you go.</p>
            <Link className={link} href="/care">
              Create a pet ID →
            </Link>
          </section>
        )}
        {waiting > 0 && (
          <Link className={link + ' block'} href="/requests">
            {waiting} record {waiting === 1 ? 'request' : 'requests'} to review →
          </Link>
        )}
        {book?.pending && (
          <Link href="/care" className={link}>
            Review profiles saved on this device →
          </Link>
        )}
        <div className="grid gap-5 md:grid-cols-[1.25fr_1fr] md:gap-10">
          <div className="min-w-0">
            {current && (
              <section>
                <div className="flex items-center justify-between">
                  <h2 className={heading}>Upcoming care</h2>
                  <Link className={link} href="/planner">
                    All pets · Planner →
                  </Link>
                </div>
                {due.length > 0 && (
                  <p className="mb-2 text-sm font-bold text-orange-900 dark:text-orange-200">
                    {due.length} due or overdue
                  </p>
                )}
                {[...due, ...upcoming].slice(0, 4).map(row)}
                {!due.length && !upcoming.length && (
                  <p className="py-3 text-sm">
                    No upcoming care. Add a vet visit or treatment reminder.
                  </p>
                )}
              </section>
            )}
            {current && (
              <section className="mt-5 border-t pt-4 dark:border-stone-700">
                <h2 className={heading}>Care tools</h2>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  {(
                    [
                      ['task', 'Add reminder', CalendarIcon],
                      ['scan', 'Scan vet note', CameraIcon],
                      ['history', 'Add history', ClockIcon],
                      ['vet', 'Find a vet', MapPinIcon],
                    ] as const
                  ).map(([action, title, Icon]) => (
                    <Link
                      className="flex min-h-12 items-center gap-2 rounded-xl bg-harbor-100/70 px-3 text-sm font-bold text-harbor-900 dark:bg-stone-800 dark:text-harbor-100"
                      key={String(action)}
                      href={
                        action === 'vet'
                          ? '/discover?category=Vets'
                          : '/care?pet=' + current.id + '&action=' + action
                      }
                    >
                      <Icon className="h-5 w-5 shrink-0" />
                      {String(title)}
                    </Link>
                  ))}
                </div>
                <details className="mt-2 text-base">
                  <summary className={link + ' cursor-pointer'}>
                    <SparkleIcon className="mr-1 inline h-4 w-4" />
                    Care assistant
                  </summary>
                  <div className="mt-3 space-y-2 break-words">
                    <p>What’s next for {current.name}?</p>
                    {(() => {
                      const next = [...due, ...upcoming].find((e) => e.pet.id === current.id)?.task;
                      const last = current.events
                        .filter((t) => t.done)
                        .sort((a, b) => b.done!.localeCompare(a.done!))[0];
                      return (
                        <>
                          {last && (
                            <p>
                              Last recorded · {last.title} {last.provider?.name} on {last.done}
                            </p>
                          )}
                          {next ? (
                            <Link
                              className={link + ' block'}
                              href={'/care?pet=' + current.id + '#entry-' + next.id}
                            >
                              {next.date < today ? 'Overdue' : 'Next'} · {next.title}{' '}
                              {next.provider?.name} on {next.date}
                              {next.time ? ' at ' + next.time : ''} →
                            </Link>
                          ) : (
                            <p>No reminders scheduled.</p>
                          )}
                        </>
                      );
                    })()}
                    <Link
                      className={link + ' block'}
                      href={'/care?pet=' + current.id + '&action=scan'}
                    >
                      Find follow-up dates in a printed vet note →
                    </Link>
                  </div>
                </details>
              </section>
            )}
          </div>
          <section className="min-w-0">
            <h2 className={heading}>Life with your pet</h2>
            {(
              [
                [
                  current ? '/care?pet=' + current.id + '#history' : '/care',
                  'Health & milestones',
                  latest
                    ? [latest.title, latest.done, latest.provider?.name].filter(Boolean).join(' · ')
                    : 'Visits, treatments and family memories',
                  ClockIcon,
                ],
                ['/discover', 'Discover', 'Find nearby care and Beacon listings', MapPinIcon],

                ['/community', 'Community', 'Lost & found reports and sightings', PetIDIcon],
                [
                  current ? '/requests?pet=' + current.id : '/requests?create=1',
                  'Share selected details',
                  'Prepare a PDF for a visit or stay',
                  ShareIcon,
                ],
              ] as const
            ).map(([url, title, copy, Icon]) => (
              <Link
                href={String(url)}
                key={String(title)}
                className="flex items-center gap-3 border-b py-3 text-sm dark:border-stone-700"
              >
                <Icon className="h-5 w-5 shrink-0" />
                <div className="flex-1">
                  <strong>{String(title)}</strong>
                  <p className="opacity-75">{String(copy)}</p>
                </div>
                <ChevronRightIcon className="h-4 w-4" />
              </Link>
            ))}
          </section>
        </div>
      </div>
    </AppShell>
  );
}
export default function Home() {
  const { user, isLive } = useBeacon();
  return (
    <Guard>
      {(!isLive || user.id !== 'demo-user') && <Dashboard key={user.id} owner={user.id} />}
    </Guard>
  );
}
