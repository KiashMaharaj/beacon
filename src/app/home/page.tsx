'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { AppShell } from '@/components/layout/AppShell';
import { Guard } from '@/components/layout/Guard';
import { PetPhoto } from '@/components/pets/PetPhoto';
import { Card } from '@/components/ui/Card';
import {
  SparkleIcon,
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
import { schedule, maps } from '@/lib/dashboard';

const link = 'touch-link text-sm font-bold text-harbor-700 dark:text-harbor-300';
const heading = 'text-xl font-extrabold tracking-tight';
function Dashboard({ owner }: { owner: string }) {
  const { user, reports, withDistance } = useBeacon();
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
  const { due, upcoming } = schedule(pets, today);
  const overdue = due.filter(({ task }) => task.date < today).length;
  const first = user.name?.trim().split(/\s+/)[0];
  const greeting =
    now.getHours() < 12 ? 'Good morning' : now.getHours() < 18 ? 'Good afternoon' : 'Good evening';
  const nearby = withDistance(reports.filter((r) => r.status === 'active'))
    .sort(
      (a, b) =>
        (a.distanceKm ?? Infinity) - (b.distanceKm ?? Infinity) ||
        b.createdAt.localeCompare(a.createdAt),
    )
    .slice(0, 2);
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
            'flex h-14 w-14 shrink-0 flex-col items-center justify-center rounded-2xl ' +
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
    <AppShell title="Beacon" wide>
      <div className="grid min-w-0 gap-4 lg:grid-cols-[1.3fr_1fr] lg:gap-x-8">
        <div className="contents lg:flex lg:min-w-0 lg:flex-col lg:gap-4">
          {' '}
          <div className="min-w-0 space-y-3">
            <section className="pet-passport relative overflow-hidden rounded-[1.75rem] bg-harbor-800 p-4 text-white sm:p-6">
              <div className="flex items-center gap-3">
                <div className="min-w-0 flex-1">
                  <p className="text-[13px] font-semibold text-harbor-100">
                    {now.toLocaleDateString('en-ZA', {
                      weekday: 'short',
                      day: 'numeric',
                      month: 'long',
                    })}
                  </p>
                  <h2 className="mt-1 break-words text-xl min-[370px]:text-2xl font-extrabold leading-tight sm:text-3xl">
                    {greeting}
                    {first && first !== 'Neighbour' && !first.includes('@') ? ', ' + first : ''}
                  </h2>
                  {current && (
                    <Link
                      href={'/care?pet=' + current.id}
                      className="mt-2 inline-flex min-h-11 max-w-full items-center gap-1 rounded-full bg-white px-3 text-sm font-bold text-harbor-900"
                    >
                      <span className="truncate">{current.name}</span>
                      <span className="shrink-0">· View ID →</span>
                    </Link>
                  )}
                </div>
                {current && (
                  <Link
                    href={'/care?pet=' + current.id}
                    aria-label={'Open ' + current.name + ' profile'}
                    className="block aspect-square w-[39%] max-w-48 shrink-0 overflow-hidden rounded-3xl ring-1 ring-white/30"
                  >
                    <PetPhoto
                      photoUrl={current.photo}
                      species={current.species}
                      alt=""
                      illoClassName="h-4/5 w-4/5"
                    />
                  </Link>
                )}
              </div>
              {error ? (
                <p role="alert">
                  Couldn’t refresh your pets.{' '}
                  <button className="underline" onClick={() => location.reload()}>
                    Retry
                  </button>
                </p>
              ) : !book ? (
                <p>Loading your pets…</p>
              ) : !current ? (
                <div className="mt-4 flex items-center gap-3">
                  <div className="flex-1">
                    <p className="text-sm">
                      Create a pet ID to start tracking visits and reminders.
                    </p>
                    <Link
                      className="mt-4 inline-block rounded-full bg-white px-4 py-3 text-sm font-bold text-harbor-900"
                      href="/care"
                    >
                      Add your first pet →
                    </Link>
                  </div>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src="/pet-care.webp"
                    className="h-32 w-2/5 rounded-3xl object-cover"
                    alt="A dog and cat together"
                  />
                </div>
              ) : (
                <div className="mt-3 flex items-center justify-between gap-2 border-t border-white/25 pt-2">
                  {pets.length > 1 ? (
                    <select
                      aria-label="Selected pet"
                      value={current.id}
                      onChange={(e) => {
                        setSelected(e.target.value);
                        try {
                          sessionStorage.setItem('beacon.selected.' + owner, e.target.value);
                        } catch {}
                      }}
                      className="min-h-11 min-w-0 max-w-[60%] rounded-xl bg-white px-2 text-base font-bold text-harbor-900"
                    >
                      {pets.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <span className="text-sm font-semibold">
                      {due.length
                        ? [
                            overdue ? overdue + ' overdue' : '',
                            due.length > overdue ? due.length - overdue + ' today' : '',
                          ]
                            .filter(Boolean)
                            .join(' · ')
                        : upcoming.length
                          ? 'Up to date today'
                          : 'No reminders yet'}
                    </span>
                  )}
                  <Link
                    className="inline-flex min-h-11 shrink-0 items-center gap-1 text-sm font-bold"
                    href="/care?action=new"
                  >
                    <PlusIcon className="h-5 w-5" />
                    Add pet
                  </Link>
                </div>
              )}
            </section>
            {waiting > 0 && (
              <Link
                href="/requests"
                className="flex min-h-12 items-center justify-between rounded-2xl bg-harbor-100 p-4 font-bold text-harbor-900"
              >
                {waiting} record {waiting === 1 ? 'request' : 'requests'} to review →
              </Link>
            )}
            {book?.pending && (
              <Link href="/care" className={link + ' block'}>
                Review profiles saved on this device →
              </Link>
            )}

            {book && current && due.length > 0 && (
              <section>
                <div className="flex items-center justify-between gap-2">
                  <h2 className={heading}>Needs attention</h2>
                </div>
                {row(due[0])}
                {due.length > 1 && (
                  <Link href="/planner" className={link}>
                    See {due.length - 1} more due →
                  </Link>
                )}
              </section>
            )}
          </div>
          <div className="order-3 min-w-0 space-y-4 empty:hidden">
            {current && (
              <section>
                <div className="flex flex-wrap items-center justify-between gap-1">
                  <h2 className={heading}>Upcoming care</h2>
                  <Link href="/planner" className={link}>
                    Full planner →
                  </Link>
                </div>
                {upcoming.slice(0, 3).map(row)}
                {!upcoming.length && (
                  <p className="text-base text-ink-muted dark:text-stone-300">
                    No future visits or treatments scheduled.
                  </p>
                )}
              </section>
            )}
          </div>
        </div>
        <div className="contents lg:flex lg:min-w-0 lg:flex-col lg:gap-4">
          {' '}
          <div className="order-2 min-w-0 empty:hidden">
            {current && (
              <section className="lg:rounded-3xl lg:bg-white lg:p-5 lg:shadow-card lg:dark:bg-stone-900">
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <h2 className={heading}>Quick actions</h2>
                  <span className="max-w-[45%] truncate text-sm font-semibold">{current.name}</span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { action: 'task', title: 'Add reminder', Icon: CalendarIcon },
                    { action: 'scan', title: 'Scan vet note', Icon: CameraIcon },
                    { action: 'history', title: 'Log past care', Icon: ClockIcon },
                    { action: 'vet', title: 'Find a vet', Icon: MapPinIcon },
                  ].map(({ action, title, Icon }) => (
                    <Link
                      key={action}
                      href={
                        action === 'vet'
                          ? maps('Vets')
                          : '/care?pet=' + current.id + '&action=' + action
                      }
                      target={action === 'vet' ? '_blank' : undefined}
                      rel="noreferrer"
                      className="flex min-h-14 items-center gap-2 rounded-2xl bg-harbor-100/70 px-3 py-2 text-sm font-bold text-harbor-900 hover:bg-harbor-100 dark:bg-harbor-900 dark:text-white"
                    >
                      <Icon className="h-6 w-6 shrink-0" aria-hidden />
                      {title}
                      {action === 'vet' ? ' ↗' : ''}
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
                              Last recorded · {last.title} on {last.done}
                            </p>
                          )}
                          {next ? (
                            <Link
                              className={link + ' block'}
                              href={'/care?pet=' + current.id + '#entry-' + next.id}
                            >
                              {next.date < today ? 'Overdue' : 'Next'} · {next.title} on {next.date}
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
          <div className="order-4 min-w-0 space-y-4">
            <Link
              href="/discover"
              className="flex items-center gap-3 rounded-3xl bg-orange-100 p-5 text-orange-950"
            >
              <MapPinIcon />
              <div className="flex-1">
                <strong className={heading}>Explore nearby</strong>
                <p className="mt-1 text-sm">Vets, parks, groomers and cafés</p>
              </div>
              <ChevronRightIcon />
            </Link>
            <Link
              href="/requests"
              className="flex min-h-12 items-center justify-between gap-2 rounded-3xl bg-harbor-100 p-5 text-harbor-900"
            >
              <div>
                <strong className={heading}>Share records</strong>
                <p className="mt-1 text-sm">Prepare a visit, boarding or insurance pack</p>
              </div>
              <ChevronRightIcon />
            </Link>
            <Card className="space-y-3 p-5">
              <div className="flex items-center justify-between">
                <h2 className={heading}>Community</h2>
                <Link href="/community" className={link}>
                  View all →
                </Link>
              </div>
              <Link href="/community" className={link + ' flex items-center gap-2'}>
                <SearchIcon />
                Lost or found a pet?
              </Link>
              {nearby.map((r) => (
                <Link
                  key={r.id}
                  href={'/pets/' + r.id}
                  className="flex items-center gap-3 border-t border-stone-200/60 pt-3 dark:border-stone-700"
                >
                  <div className="h-12 w-12 shrink-0">
                    <PetPhoto
                      photoUrl={r.photoUrl}
                      species={r.species}
                      alt=""
                      rounded="rounded-xl"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <strong className="block truncate">{r.name || r.breed || r.species}</strong>
                    <p className="truncate text-sm capitalize opacity-75">
                      {r.kind}
                      {r.location?.label ? ' · ' + r.location.label : ''}
                    </p>
                  </div>
                  <ChevronRightIcon />
                </Link>
              ))}
            </Card>
          </div>
        </div>{' '}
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
