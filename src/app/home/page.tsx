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
import { useBeacon } from '@/lib/store';
import { day, readBook, type Book } from '@/lib/care';
import { schedule, maps } from '@/lib/dashboard';

const link = 'text-sm font-bold text-harbor-700 dark:text-harbor-300';
const heading = 'text-xl font-extrabold tracking-tight';
function Dashboard({ owner }: { owner: string }) {
  const { user, reports, withDistance } = useBeacon();
  const [book, setBook] = useState<Book>();
  const [error, setError] = useState(false);
  const [now, setNow] = useState(() => new Date());
  const [selected, setSelected] = useState('');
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
            (task.date < today ? 'bg-orange-100 text-orange-900' : 'bg-harbor-100 text-harbor-900')
          }
        >
          <span className="text-[10px] font-extrabold uppercase">
            {date.toLocaleDateString('en-ZA', { month: 'short' })}
          </span>
          <strong className="text-lg leading-5">{date.getDate()}</strong>
        </span>
        <div className="min-w-0 flex-1 break-words">
          <strong>{task.title}</strong>
          <div className="text-sm opacity-75">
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
      <div className="grid min-w-0 gap-5 lg:grid-cols-[1.55fr_1fr] lg:gap-7">
        <div className="min-w-0 space-y-5">
          <section className="pet-passport relative overflow-hidden rounded-[2rem] bg-harbor-800 p-6 text-white sm:p-8">
            <p className="text-xs font-bold uppercase tracking-widest text-harbor-100">
              {now.toLocaleDateString('en-ZA', { weekday: 'long', day: 'numeric', month: 'long' })}
            </p>
            <h2 className="mt-2 break-words text-[1.75rem] font-extrabold leading-tight tracking-tight sm:text-4xl">
              {greeting}
              {first && first !== 'Neighbour' && !first.includes('@') ? ', ' + first : ''}
            </h2>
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
                  <p className="text-sm">Create a pet ID to start tracking visits and reminders.</p>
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
              <>
                <p className="mt-2 text-sm text-harbor-100">
                  {due.length
                    ? due.length +
                      (due.length === 1 ? ' item needs attention' : ' items need attention')
                    : upcoming.length
                      ? 'You’re all caught up for today.'
                      : 'Add your first upcoming reminder.'}
                </p>
                <div className="mt-6 flex items-center justify-between">
                  <strong>Your pets</strong>
                  <Link
                    href="/care?action=new"
                    className="flex items-center gap-1 text-sm font-bold"
                  >
                    <PlusIcon className="h-4 w-4" />
                    Add pet
                  </Link>
                </div>
                <div className="mt-2 flex gap-3 overflow-x-auto pb-2">
                  {pets.map((p) => (
                    <Link
                      key={p.id}
                      href={'/care?pet=' + p.id}
                      className="flex w-36 shrink-0 flex-col gap-2 rounded-2xl bg-white/10 p-2 hover:bg-white/20 sm:w-44"
                    >
                      <div className="h-24 sm:h-32">
                        <PetPhoto
                          photoUrl={p.photo}
                          species={p.species}
                          alt=""
                          rounded="rounded-xl"
                        />
                      </div>
                      <strong className="truncate px-1">{p.name}</strong>
                    </Link>
                  ))}
                </div>
              </>
            )}
          </section>
          {book?.pending && (
            <Link href="/care" className={link + ' block'}>
              Review profiles saved on this device →
            </Link>
          )}
          {book && current && (
            <Card className="space-y-4 p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className={heading}>{due.length ? 'Needs attention' : 'Upcoming care'}</h2>
                <Link className={link} href="/planner">
                  Full planner →
                </Link>
              </div>
              {due.slice(0, 3).map(row)}
              {due.length > 3 && (
                <Link className={link + ' block'} href="/planner">
                  See {due.length - 3} more due
                </Link>
              )}
              {!!due.length && !!upcoming.length && <h3 className={heading}>Upcoming care</h3>}
              {upcoming.slice(0, 3).map(row)}
              {!due.length && !upcoming.length && (
                <p className="text-sm opacity-75">
                  No upcoming visits or treatments. Use the quick actions to add one.
                </p>
              )}
            </Card>
          )}
        </div>
        <div className="min-w-0 space-y-5">
          {current && (
            <Card className="p-5">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <h2 className={heading}>Quick actions</h2>
                {pets.length > 1 ? (
                  <select
                    aria-label="Pet for quick actions"
                    className="max-w-[50%] truncate rounded-xl border border-harbor-200 bg-transparent p-2 text-sm font-bold dark:bg-stone-900"
                    value={current.id}
                    onChange={(e) => setSelected(e.target.value)}
                  >
                    {pets.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                ) : (
                  <span className="max-w-full truncate text-sm">{current.name}</span>
                )}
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
                    className="flex flex-col items-start gap-3 rounded-2xl bg-harbor-50 p-3 text-sm font-bold text-harbor-900 hover:bg-harbor-100 dark:bg-harbor-900 dark:text-white"
                  >
                    <Icon aria-hidden />
                    {title}
                    {action === 'vet' ? ' ↗' : ''}
                  </Link>
                ))}
              </div>
              <details className="mt-4 text-sm">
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
            </Card>
          )}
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
                  <PetPhoto photoUrl={r.photoUrl} species={r.species} alt="" rounded="rounded-xl" />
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
