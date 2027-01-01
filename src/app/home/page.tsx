'use client';
import { enabled as familyEnabled } from '@/components/care/FamilyStrip';
import { Scrapbook,useHousehold } from '@/components/care/Household';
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
  HeartIcon,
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
const heading = 'text-lg font-bold tracking-tight';
function displayDay(value: string) {
  return new Date(value + 'T12:00:00').toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}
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
  const {data:house,failed}=useHousehold(); const shared=!!house?.shared.length; const waitingFamily=familyEnabled&&!house&&!failed; const album=!!house?.name||shared;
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
        !t.treatment && t.done &&
        t.done <= today &&
        /\b(vet|clinic|checkup|check-up|consultation|grooming|boarding visit)\b/i.test(t.title),
    )
    .sort((a, b) => b.done!.localeCompare(a.done!))[0];
  const latest = current?.events
    .filter((t) => t.done)
    .sort((a, b) => b.done!.localeCompare(a.done!))[0];
  const facts = current && petFacts(current, today);
  const entries = [...due, ...upcoming];
  const next = entries[0]?.task;
  const hour = now.getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
  const care = '/care?pet=' + current?.id;
  function row({ task }: (typeof entries)[number]) {
    const date = new Date(task.date + 'T12:00:00');
    return (
      <Link
        key={task.id}
        href={care + '#entry-' + task.id}
        className="flex items-center gap-3 border-b border-harbor-100 py-3 hover:text-harbor-600 dark:border-stone-700 dark:hover:text-harbor-200"
      >
        <span
          className={
            'flex h-14 w-14 shrink-0 flex-col items-center justify-center rounded-2xl ' +
            (task.date < today ? 'bg-orange-100 text-orange-950' : 'bg-harbor-100 text-harbor-900')
          }
        >
          <span className="text-xs font-bold uppercase">
            {date.toLocaleDateString('en-GB', { month: 'short' })}
          </span>
          <strong className="text-xl leading-6">{date.getDate()}</strong>
        </span>
        <span className="min-w-0 flex-1 break-words">
          <span className="text-xs font-semibold text-ink-muted dark:text-stone-300">
            {task.date < today ? 'Overdue · ' : task.date === today ? 'Today · ' : ''}
            {date.toLocaleDateString('en-GB', {
              weekday: 'long',
              ...(date.getFullYear() !== now.getFullYear()
                ? { year: 'numeric', day: 'numeric', month: 'short' }
                : {}),
            })}
            {task.time ? ' · ' + task.time : ''}
          </span>
          <strong className="block break-words">{task.title}</strong>
          {task.provider && <span className="block text-sm">{task.provider.name}</span>}
          {task.origin && (
            <span className="block text-xs text-ink-muted dark:text-stone-300">
              {task.origin === 'provider'
                ? 'Accepted suggestion'
                : task.origin === 'scan'
                  ? 'Approved scan'
                  : 'Added by you'}
            </span>
          )}
        </span>
        <ChevronRightIcon className="h-4 w-4" aria-hidden />
      </Link>
    );
  }
  return (
    <AppShell title="Beacon" wide>
      <div className="mx-auto max-w-4xl space-y-3 pb-4">
        {failed&&<Link className={link} href="/family">Retry Pet Family →</Link>}
        {error ? (
          <p role="alert">
            Could not load pets.{' '}
            <button className="underline" onClick={() => location.reload()}>
              Retry
            </button>
          </p>
        ) : !book || waitingFamily ? (
          <div role="status" className="space-y-4 motion-safe:animate-pulse">
            <span className="sr-only">Loading pets…</span>
            <div className="h-11 w-44 rounded-xl bg-harbor-100 dark:bg-stone-800" />
            <div className="rounded-3xl bg-harbor-100 p-4 dark:bg-stone-800">
              <div className="flex gap-4 items-center">
                <div className="h-28 w-24 rounded-2xl bg-white/40" />
                <div className="flex-1 space-y-3">
                  <div className="h-6 w-2/3 rounded bg-white/40" />
                  <div className="h-4 rounded bg-white/30" />
                </div>
              </div>
              <div className="mt-4 h-16 rounded-xl bg-white/30" />
            </div>
            <div className="h-40 rounded-2xl bg-harbor-100 dark:bg-stone-800" />
          </div>
        ) : album && house ? (<><Scrapbook house={house} pets={pets}/>{!house.name&&<Link href="/care" className={link}>My own pets →</Link>}</>) : current && facts ? (
          <>
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="text-xs font-semibold tracking-wide text-harbor-700 dark:text-harbor-100">
                  {now.toLocaleDateString('en-GB', {
                    weekday: 'long',
                    day: 'numeric',
                    month: 'long',
                  })}
                </p>
                <h2 className="text-xl font-bold tracking-tight">{greeting}</h2>
              </div>
              <Link
                href={care + '#lost'}
                className="inline-flex shrink-0 min-h-11 items-center gap-1.5 text-sm font-bold text-orange-900 dark:text-orange-200"
              >
                <SearchIcon className="h-4 w-4" aria-hidden />
                Lost Mode
              </Link>
            </div>
            <section
              aria-label="Pet overview"
              className="overflow-hidden rounded-3xl bg-gradient-to-br from-harbor-800 to-harbor-900 text-white shadow-card"
            >
              <div className="flex items-stretch gap-4 p-3 sm:gap-6 sm:p-5">
                <div className="relative w-[34%] max-w-[180px] min-h-32 shrink-0 overflow-hidden rounded-2xl">
                  <PetPhoto
                    priority
                    species={current.species}
                    photoUrl={current.photo}
                    alt={current.name}
                    rounded="rounded-2xl"
                    className="absolute inset-0"
                  />
                </div>
                <div className="min-w-0 flex-1 self-center break-words">
                  <div className="flex items-center justify-between gap-2">
                    {pets.length > 1 ? (
                      <label className="relative flex min-h-11 items-center text-xs font-semibold text-harbor-100 rounded-lg focus-within:ring-2">
                        Switch pet ▾
                        <select
                          aria-label="Selected pet"
                          className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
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
                      </label>
                    ) : (
                      <span className="text-xs text-harbor-100">My pet</span>
                    )}
                    <Link
                      aria-label="Add pet"
                      href="/care?action=new"
                      className="inline-flex min-h-11 min-w-11 items-center justify-end gap-1 text-xs font-semibold"
                    >
                      <PlusIcon aria-hidden className="h-4 w-4" />
                      Add pet
                    </Link>
                  </div>
                  <h2 className="font-display text-2xl font-bold leading-tight tracking-tight sm:text-3xl">
                    {current.name}
                  </h2>
                  <p className="mt-1 text-sm text-harbor-100">
                    {current.breed || current.species}
                    {current.birth && ' · ' + facts.age}
                  </p>
                  {current.birth && (
                    <p className="text-xs text-harbor-100">Birthday · {facts.birthday}</p>
                  )}
                  <Link
                    href={care}
                    className="inline-flex min-h-11 items-center gap-1.5 text-sm font-bold"
                  >
                    <PetIDIcon aria-hidden className="h-4 w-4" />
                    Pet ID &amp; documents
                    <ChevronRightIcon aria-hidden className="h-4 w-4 shrink-0" />
                  </Link>
                </div>
              </div>
              <div className="mx-4 grid grid-cols-2 gap-3 border-t border-white/20 py-3 text-sm sm:mx-5">
                <Link
                  className="min-w-0 break-words"
                  href={care + (next ? '#entry-' + next.id : '&action=task')}
                >
                  <span className="block text-xs text-harbor-100">
                    {next && next.date < today ? 'Overdue' : 'Next care'}
                  </span>
                  <strong>{next ? displayDay(next.date) : 'Add reminder →'}</strong>
                  {next && <span className="block truncate">{next.title}</span>}
                </Link>
                <Link
                  className="flex min-h-11 flex-col justify-center break-words min-w-0 max-w-full"
                  href={care + (visit ? '#entry-' + visit.id : '&action=history')}
                >
                  <span className="text-xs opacity-80">Last visit</span>
                  <strong>{visit?.done ? displayDay(visit.done) : 'Log a visit →'}</strong>
                  {visit && <span>{visit.provider?.name || visit.title}</span>}
                </Link>
              </div>
            </section>
          </>
        ) : (
          <section className="space-y-3 border-b pb-5">
            <h2 className="text-xl font-bold">{shared?'Have another pet?':'Start with your pet'}</h2>
            <p>{shared?'Your family pet is already here. Only create a new ID for a different pet.':'Add a name and species now. Add birthdays, visits and documents as you go.'}</p>
            <Link className={link} href="/care">
              Create a pet ID →
            </Link>
          </section>
        )}
        {((book && !waitingFamily) || error) && (
          <>
            <Pending key={owner} />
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
            {album&&current&&<label className="flex items-center gap-3 pt-3 font-bold">Pet shortcuts<select className="min-h-11 min-w-0 flex-1 rounded-xl bg-white px-3 dark:bg-stone-900" value={current.id} onChange={e=>setSelected(e.target.value)}>{pets.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>}
            <div className={album&&!current?'pt-2':'grid gap-5 pt-2 md:grid-cols-[1.25fr_1fr] md:gap-12'}>
              <div className="min-w-0">
                {current && album && <div className="flex flex-wrap gap-x-5"><Link href={care+'&action=task'} className={link}>Add reminder</Link><Link href={care+'&action=treatment'} className={link}>Log treatment</Link><Link href={care+'&action=history'} className={link}>Add history</Link><Link href={care+'#lost'} className={link}>Lost Mode</Link></div>}
                {current && !album && (
                  <section className="rounded-2xl border border-harbor-100 bg-white px-3 pb-3 dark:border-stone-700 dark:bg-stone-900 sm:px-5">
                    <div className="flex flex-wrap items-center justify-between gap-x-2 pt-1">
                      <h2 className={heading}>
                        {next?.date === today ? 'Today' : due.length ? 'Due now' : 'Up next'}
                      </h2>
                      <Link className={link} href="/planner">
                        All pets · Planner <ChevronRightIcon className="h-4 w-4" aria-hidden />
                      </Link>
                    </div>
                    {entries.slice(0, 1).map(row)}
                    {entries.length > 1 && (
                      <details>
                        <summary className="cursor-pointer text-sm font-semibold">
                          {entries.length - 1} more scheduled
                        </summary>
                        {entries.slice(1, 4).map(row)}
                      </details>
                    )}
                    {!next && (
                      <p className="break-words py-3 text-sm text-ink-muted dark:text-stone-300">
                        Nothing scheduled for {current.name}. Add a date when you have one.
                      </p>
                    )}
                    {entries.length > 4 && (
                      <Link className={link} href={care + '#upcoming'}>
                        View all {entries.length} dates →
                      </Link>
                    )}
                    <div className="flex flex-wrap items-center justify-between gap-x-2 pt-3">
                      <Link
                        href={care + '&action=task'}
                        className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-harbor-800 px-3 text-sm font-bold text-white dark:bg-harbor-100 dark:text-harbor-900"
                      >
                        <CalendarIcon aria-hidden className="h-4 w-4" />
                        Add reminder
                      </Link>
                      <Link className={link + ' min-h-11 inline-flex items-center'} href={care + '&action=treatment'}>
                        Log treatment
                      </Link>
                      <Link className={link} href={care + '&action=history'}>
                        <ClockIcon aria-hidden className="mr-1 h-4 w-4" />
                        Add history
                      </Link>
                    </div>
                  </section>
                )}
                {current && (
                  <section className="mt-2">
                    <div className="flex flex-wrap gap-x-6">
                      <Link className={link} href={care + '&action=scan'}>
                        <CameraIcon aria-hidden className="mr-2 h-4 w-4" />
                        Scan vet note
                      </Link>
                      <Link className={link} href="/discover?category=Vets">
                        <MapPinIcon aria-hidden className="mr-2 h-4 w-4" />
                        Find a vet
                      </Link>
                    </div>
                    <details className="text-base">
                      <summary className={link + ' cursor-pointer'}>
                        <SparkleIcon className="mr-1 inline h-4 w-4" />
                        Care assistant
                      </summary>
                      <div className="mt-3 space-y-2 break-words">
                        <p>What’s next for {current.name}?</p>
                        {latest?.done && (
                          <p>
                            Last recorded · {latest.title} {latest.provider?.name} on{' '}
                            {displayDay(latest.done)}
                          </p>
                        )}
                        {next ? (
                          <Link className={link + ' block'} href={care + '#entry-' + next.id}>
                            {next.date < today ? 'Overdue' : 'Next'} · {next.title}{' '}
                            {next.provider?.name} on {displayDay(next.date)}
                            {next.time ? ' at ' + next.time : ''} →
                          </Link>
                        ) : (
                          <p>No reminders scheduled.</p>
                        )}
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
                <h2 className={heading + ' min-h-11 py-2 break-words'}>
                  {current ? `Life with ${current.name}` : 'Explore Beacon'}
                </h2>
                {(
                  [
                    [
                      current ? '/care?pet=' + current.id + '#history' : '/care',
                      'Health & milestones',
                      latest
                        ? [
                            latest.title,
                            latest.done && displayDay(latest.done),
                            latest.provider?.name,
                          ]
                            .filter(Boolean)
                            .join(' · ')
                        : 'Visits, treatments and family memories',
                      ClockIcon,
                    ],
                    ['/discover', 'Discover', 'Local care and pet-friendly places', MapPinIcon],
                    [
                      current ? care + '&action=history&moment=1' : '/care?action=history&moment=1',
                      'Save a moment',
                      'Keep a private memory',
                      HeartIcon,
                    ],

                    ['/community', 'Community', 'Lost & found, questions and reunions', PetIDIcon],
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
                    className="flex items-center gap-3 border-b border-harbor-100 py-3 text-sm dark:border-stone-700"
                  >
                    <span className="rounded-xl bg-harbor-100 p-2 text-harbor-900 dark:bg-stone-800 dark:text-harbor-100">
                      <Icon className="h-5 w-5 shrink-0" aria-hidden />
                    </span>
                    <div className="min-w-0 flex-1 break-words">
                      <strong>{String(title)}</strong>
                      <p className="opacity-75">{String(copy)}</p>
                    </div>
                    <ChevronRightIcon className="h-4 w-4" />
                  </Link>
                ))}
                <RewardsLink />
              </section>
            </div>
          </>
        )}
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
