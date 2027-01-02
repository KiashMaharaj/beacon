'use client';

import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useMemo, useState, useEffect, useRef } from 'react';
import { useBeacon } from '@/lib/store';
import { isWithinRadius } from '@/lib/geo';
import Image from 'next/image';
import { AppShell } from '@/components/layout/AppShell';
import { Guard } from '@/components/layout/Guard';
import { ReportPair } from './ReportPair';
import { PetCard } from '@/components/pets/PetCard';
import { Card } from '@/components/ui/Card';

import { CelebrationBurst } from '@/components/illustrations/Scenery';
import {
  ChevronRightIcon,
  HeartIcon,
  ShieldIcon,
  SparkleIcon,
  ArrowLeftIcon,
} from '@/components/ui/icons';

const Events = dynamic(() => import('./Events'), {
  loading: () => <p role="status">Loading events…</p>,
});
const tips = [
  [
    'How can I help with a sighting?',
    'Open the missing report and add the time and direction of travel. Keep your distance, avoid chasing and leave private addresses out of public text.',
    '/nearby',
    'Browse reports',
  ],
  [
    'How do I check a possible owner?',
    'Ask for an older photo or an identifying detail you kept private. Arrange a handover in a safe public place and ask a clinic or shelter about checking a microchip.',
    '/discover?category=Shelters',
    'Find a shelter',
  ],
  [
    'Can my dog come along?',
    'Look for leash and outdoor seating notes. Check the rules with the venue before travel and bring water and waste bags.',
    '/discover?category=Dog%20parks',
    'Find dog parks',
  ],
  [
    'What should I take to a groomer?',
    'Ask what the groomer needs first. Choose relevant handling notes and dates, preview your record pack and leave unrelated details out.',
    '/requests?create=1&purpose=Grooming',
    'Prepare grooming records',
  ],
  [
    'How can I prepare for a missing pet?',
    'Keep a clear recent photo and identifying details in your pet profile. Check nearby alert settings and keep contact details out of public descriptions.',
    '/care',
    'Check my pets',
  ],
] as const;
const screens = ['Lost & found', 'Events', 'Moments', 'Care guides', 'Questions'];
const destinations = ['reports', 'events', 'moments', 'guides', 'questions'];
function HomeContent() {
  const { user, feedLoading, feedError, refreshFeed, moreReports, reports, areas, prefs } =
    useBeacon();
  const [tab, select] = useState('');
  const [featured, setFeatured] = useState(false);
  const previous = useRef<{ button: HTMLButtonElement; y: number }>();
  const back = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const sync = () =>
      select(screens[destinations.indexOf(location.hash.slice(1).split('/')[0])] || '');
    sync();
    const check = () => setFeatured(Date.now() < Date.parse('2027-01-23T20:00:00+02:00'));
    check();
    const timer = setInterval(check, 60000);
    window.addEventListener('hashchange', sync);
    return () => {
      window.removeEventListener('hashchange', sync);
      clearInterval(timer);
    };
  }, []);
  useEffect(() => {
    if (tab) {
      window.scrollTo(0, 0);
      back.current?.focus({ preventScroll: true });
    } else if (previous.current) {
      const { button, y } = previous.current;
      button.focus({ preventScroll: true });
      window.scrollTo(0, y);
    }
  }, [tab]);
  const open = (index: number) => (e: React.MouseEvent<HTMLButtonElement>) => {
    previous.current = { button: e.currentTarget, y: window.scrollY };
    window.location.hash = destinations[index];
  };
  const close = () => {
    if (previous.current) window.history.back();
    else {
      window.history.replaceState(null, '', location.pathname + location.search);
      select('');
    }
  };
  const nearby = useMemo(
    () =>
      reports
        .filter((r) => r.status === 'active')
        .map((r) => ({
          ...r,
          distanceKm: undefined,
          local: areas.some(
            (a) => a.isActive && r.location && isWithinRadius(a, r.location, a.radiusKm),
          ),
        }))
        .sort(
          (a, b) =>
            Number(b.local) - Number(a.local) || Date.parse(b.createdAt) - Date.parse(a.createdAt),
        )
        .slice(0, 6),
    [reports, areas],
  );
  const reunited = useMemo(
    () =>
      reports
        .filter((r) => r.status === 'reunited')
        .sort(
          (a, b) => new Date(b.reunitedAt ?? 0).getTime() - new Date(a.reunitedAt ?? 0).getTime(),
        )
        .slice(0, 5),
    [reports],
  );

  const activeMissing = reports.filter((r) => r.status === 'active' && r.kind === 'missing').length;

  return (
    <AppShell
      title="Community"
      wide={!tab}
      action={
        <Link href="/alerts" className="inline-flex min-h-11 items-center text-sm font-bold">
          Alerts
        </Link>
      }
    >
      <div hidden={!!tab}>
        <header className="py-3 sm:py-5">
          <h2 className="text-2xl font-extrabold tracking-tight sm:text-3xl">
            Your pet neighbourhood
          </h2>
          <p className="mt-1 text-sm text-ink-soft dark:text-stone-300">
            Find help, share sightings and explore local events.
          </p>
        </header>
        <div className="grid items-start gap-5 lg:grid-cols-[1.16fr_1fr] lg:gap-8">
          <div className="min-w-0">
            <section className="rounded-3xl bg-orange-100/80 px-3 pb-1 pt-1 text-orange-950 sm:px-5 dark:bg-orange-950/60 dark:text-orange-100">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-lg font-bold">Lost &amp; found</h2>
                <button
                  className="inline-flex min-h-11 items-center gap-1 text-sm font-bold"
                  onClick={open(0)}
                >
                  <span>All reports</span>
                  <ChevronRightIcon aria-hidden className="h-4 w-4" />
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2 text-center text-sm font-bold">
                <Link
                  href="/report/missing"
                  className="grid min-h-11 place-items-center rounded-xl bg-harbor-800 text-white hover:bg-harbor-900"
                >
                  Report missing
                </Link>
                <Link
                  href="/report/found"
                  className="grid min-h-11 place-items-center rounded-xl bg-white text-harbor-900 ring-1 ring-black/10 hover:bg-harbor-50 dark:bg-harbor-100"
                >
                  Found a pet
                </Link>
              </div>
              <details className="text-sm leading-relaxed">
                <summary className="min-h-11 cursor-pointer py-2.5 font-semibold">
                  What to do if your pet goes missing
                </summary>
                <ol className="list-decimal space-y-2 pb-2 pl-5">
                  <li>
                    Search nearby hiding places with someone you trust. Ask neighbours to check
                    sheds and garages.
                  </li>
                  <li>
                    Contact local vets, shelters and your SPCA. Check your tag and microchip contact
                    details are current.
                  </li>
                  <li>
                    Share a recent photo and general area. Keep your home address private and verify
                    sightings before meeting.
                  </li>
                </ol>
                <p>Beacon alerts are not an emergency service.</p>
                <div className="flex flex-wrap gap-x-4 font-bold underline">
                  <Link className="py-3" href="/discover">
                    Vets and shelters
                  </Link>
                  <a className="py-3" href="https://nspca.co.za/find-an-spca/">
                    Find an SPCA
                  </a>
                  <a
                    className="py-3"
                    href="https://nspca.co.za/pet-owners-need-to-look-further-than-the-spca-for-their-lost-pets/"
                  >
                    NSPCA search tips
                  </a>
                </div>
              </details>
            </section>
            {feedLoading && !reports.length ? (
              <div
                role="status"
                className="min-h-[232px] sm:min-h-80 rounded-2xl bg-harbor-100/30 p-4"
              >
                Loading reports…
              </div>
            ) : feedError ? (
              <button className="min-h-11 underline" onClick={() => void refreshFeed()}>
                Retry reports
              </button>
            ) : nearby.length > 0 && !tab ? (
              <section className="pt-5">
                <h2 className="mb-3 font-display text-lg font-bold">
                  {nearby[0]?.local ? 'Recent reports · Your areas first' : 'Recent reports'}
                </h2>
                <div className="grid grid-cols-2 gap-3 sm:gap-4">
                  <ReportPair
                    compact
                    key={JSON.stringify([
                      user.id,
                      nearby.slice(0, 2).map((r) => [r.id, r.updatedAt, r.photoUrl]),
                    ])}
                    reports={nearby.slice(0, 2)}
                  />
                </div>
              </section>
            ) : !tab ? (
              <p className="mt-4 text-sm text-ink-soft dark:text-stone-300">
                {moreReports
                  ? 'Open All reports to browse more sightings.'
                  : 'No active reports to show right now.'}
              </p>
            ) : null}
          </div>
          <div className="min-w-0 space-y-5">
            <section>
              <div className="flex items-center justify-between">
                <h2 className="font-display text-lg font-bold">Upcoming events</h2>
                <button
                  className="inline-flex min-h-11 items-center gap-1 text-sm font-bold"
                  aria-label="View all events"
                  onClick={open(1)}
                >
                  View all <ChevronRightIcon aria-hidden className="h-4 w-4" />
                </button>
              </div>
              <button
                onClick={open(1)}
                className="flex min-h-20 w-full items-center gap-3 rounded-2xl bg-white p-3 text-left shadow-soft ring-1 ring-black/5 hover:ring-harbor-400 dark:bg-stone-900 dark:ring-white/10"
              >
                {featured ? (
                  <>
                    <Image
                      src="/padel-paws-jan-2027.jpg"
                      alt=""
                      width={63}
                      height={112}
                      className="h-28 w-[63px] shrink-0 rounded-lg object-contain"
                    />
                    <span className="min-w-0">
                      <span className="text-xs font-extrabold tracking-wide text-harbor-800 dark:text-harbor-100">
                        23 JAN 2027 · 15:00 SAST
                      </span>
                      <strong className="my-0.5 block leading-tight">
                        Padel Paws charity tournament
                      </strong>
                      <span className="text-sm">Westville · Rescheduled</span>
                    </span>
                  </>
                ) : (
                  <span>Find or submit a local event</span>
                )}
                <ChevronRightIcon className="ml-auto h-5 w-5 shrink-0" />
              </button>
            </section>
            <section>
              <h2 className="mb-3 font-display text-lg font-bold">Life with pets</h2>
              <div className="grid grid-cols-2 gap-3">
                {(
                  [
                    [
                      3,
                      'Advice by species and life stage',
                      ShieldIcon,
                      'bg-harbor-100 text-harbor-900',
                    ],
                    [
                      4,
                      'Sightings, handovers and outings',
                      SparkleIcon,
                      'bg-violet-100 text-violet-900',
                    ],
                    [2, 'Private milestones and reunions', HeartIcon, 'bg-white text-orange-800'],
                  ] as const
                ).map(([index, desc, Icon, tone]) => (
                  <button
                    key={index}
                    onClick={open(index)}
                    className={
                      'flex min-w-0 gap-3 rounded-2xl p-3 text-left shadow-soft hover:ring-1 hover:ring-harbor-500 sm:p-4 ' +
                      (index === 2
                        ? 'col-span-2 items-center bg-harbor-100 text-harbor-900 dark:bg-harbor-900 dark:text-white'
                        : 'flex-col items-start bg-white dark:bg-stone-900')
                    }
                  >
                    <span
                      className={'grid h-10 w-10 shrink-0 place-items-center rounded-full ' + tone}
                    >
                      <Icon aria-hidden className="h-5 w-5" />
                    </span>
                    <span className="min-w-0 break-words">
                      <strong className="block font-display text-base">{screens[index]}</strong>
                      <span className="mt-1 block text-sm">{desc}</span>
                    </span>
                    {index === 2 && (
                      <ChevronRightIcon aria-hidden className="ml-auto h-4 w-4 shrink-0" />
                    )}
                  </button>
                ))}
              </div>
            </section>
          </div>
        </div>
      </div>
      {tab && (
        <div className="flex items-center gap-2">
          <button
            ref={back}
            className="inline-flex min-h-11 items-center gap-1 text-sm font-bold"
            onClick={close}
          >
            <ArrowLeftIcon className="h-5 w-5" />
            Community
          </button>
          <span aria-hidden>/</span>
          <h2 className="font-bold">{tab}</h2>
        </div>
      )}
      {tab === 'Lost & found' && (
        <>
          <div className="grid grid-cols-2 gap-2 text-sm font-bold text-center mt-4">
            <Link href="/report/missing" className="py-3 rounded-xl bg-orange-100 text-orange-950">
              Report missing
            </Link>
            <Link href="/report/found" className="py-3 rounded-xl bg-harbor-800 text-white">
              Found a pet
            </Link>
          </div>
          {feedLoading && !reports.length ? (
            <p className="mt-4 text-sm" role="status">
              Loading reports…
            </p>
          ) : (
            !feedError && (
              <p className="mt-4 text-sm">
                {moreReports && 'Loaded reports · '}
                {activeMissing} missing ·{' '}
                {reports.filter((r) => r.kind === 'found' && r.status === 'active').length} found
                {!prefs.alertsEnabled && (
                  <Link className="ml-3 underline font-bold" href="/alerts">
                    Set nearby alerts
                  </Link>
                )}
              </p>
            )
          )}
          {/* Nearby missing pets */}
          <section className="mt-3">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-ink dark:text-cream-50">
                Active reports
              </h2>
              <Link
                href="/nearby"
                className="inline-flex items-center gap-0.5 text-sm font-semibold min-h-11 text-beacon-700 dark:text-beacon-300"
              >
                See all <ChevronRightIcon className="h-4 w-4" />
              </Link>
            </div>

            {nearby.length === 0 ? (
              feedError || feedLoading ? null : (
                <Card className="p-4 text-sm">
                  No active reports to show.{' '}
                  <Link href="/alerts" className="underline">
                    Check alerts
                  </Link>
                </Card>
              )
            ) : (
              <div className="grid grid-cols-2 gap-3">
                <ReportPair
                  key={JSON.stringify([
                    user.id,
                    nearby.slice(0, 2).map((r) => [r.id, r.updatedAt, r.photoUrl]),
                  ])}
                  reports={nearby.slice(0, 2)}
                />
                {nearby.slice(2).map((r) => (
                  <PetCard key={r.id} report={r} />
                ))}
              </div>
            )}
          </section>
        </>
      )}
      {tab === 'Moments' && (
        <>
          <section className="mt-5 text-sm space-y-2">
            <h2 className="text-base font-bold">Your pet’s milestones</h2>
            <p>
              Remember an adoption day, a first walk or a favourite memory. These stay on your
              private timeline.
            </p>
            <Link
              className="inline-block py-3 font-bold underline"
              href="/care?action=history&amp;moment=1"
            >
              Save a private moment →
            </Link>
            {!reunited.length && (
              <p>Your closed reports can appear here after you mark a pet reunited.</p>
            )}
          </section>
          {reunited.length > 0 && (
            <section className="mt-3">
              <div className="mb-3 flex items-center gap-2">
                <CelebrationBurst className="h-7 w-7" />
                <h2 className="font-display text-lg font-bold text-ink dark:text-cream-50">
                  Recently reunited
                </h2>
              </div>
              <div className="-mx-4 flex gap-3 overflow-x-auto px-4 pb-2 hide-scrollbar">
                {reunited.map((r) => (
                  <PetCard key={r.id} report={r} className="w-40 shrink-0" />
                ))}
              </div>
            </section>
          )}
        </>
      )}
      {tab === 'Events' && <Events />}
      {tab === 'Care guides' && <Guides />}
      {tab === 'Questions' && (
        <section className="mt-5 text-sm">
          <h2 className="text-base font-bold">Common questions</h2>
          <p className="my-2">Guides from Beacon. Public discussions are planned.</p>
          {tips.map(([title, body, url, label]) => (
            <details key={title} className="border-b py-1">
              <summary className="cursor-pointer py-3 font-semibold">{title}</summary>
              <p>{body}</p>
              <Link href={url} className="inline-block py-3 font-bold underline">
                {label} →
              </Link>
            </details>
          ))}
        </section>
      )}
      {tab === 'Lost & found' && feedError && (
        <p role="alert">Reports could not refresh. The list may be incomplete.</p>
      )}
      {tab === 'Lost & found' && (moreReports || feedError) && (
        <button className="min-h-11 underline" onClick={() => refreshFeed(!feedError)}>
          {feedError ? 'Retry reports' : 'Load more reports'}
        </button>
      )}
    </AppShell>
  );
}

export default function HomePage() {
  return (
    <Guard>
      <HomeContent />
    </Guard>
  );
}

const pdsa = 'https://www.pdsa.org.uk/pet-help-and-advice/looking-after-your-pet/';
const wellness = 'https://wsava.org/wp-content/uploads/2025/05/Principles-of-Wellness-FINAL.pdf';
const guides = [
  [
    'New owners',
    'The first few days',
    'Set up a quiet retreat and fresh water before arrival. Keep familiar food at first and introduce family members one at a time.',
    'Save a recent photo and check that any microchip details are current. Find a local vet and save the after-hours number.',
    pdsa + 'all-pets/getting-a-pet',
  ],
  [
    'Dogs',
    'A routine for your puppy or dog',
    'Make time for short sniff walks, play and rest. Use rewards to teach recall in a secure space and check gates and ID tags.',
    'Choose food for their life stage. For puppies, discuss safe socialisation and infection risks with your vet before visiting busy parks.',
    wellness,
  ],
  [
    'Cats',
    'Helping a kitten or cat settle',
    'Start with one quiet room. Separate food, water and litter areas, and offer a hiding place, a scratcher and a high perch.',
    'Secure windows and balconies. Use short play sessions and let your cat choose when to approach. Ask your vet about kitten nutrition.',
    wellness,
  ],
  [
    'Rabbits',
    'Space to forage and hide',
    'Keep grass hay and clean water available. Provide shade, room to stretch and hop, and secure hiding places.',
    'Ask a rabbit-savvy vet about compatible companions and diet. A rabbit that stops eating needs urgent veterinary attention.',
    pdsa + 'rabbits',
  ],
  [
    'Birds',
    'A safer space for your bird',
    'Keep the enclosure away from kitchens, fumes and direct heat. Offer safe perches and foraging activities suited to the species.',
    'Refresh water daily. Ask an avian vet about diet, social needs and safe exercise for your particular bird.',
    pdsa + 'birds-fish-and-other-pets',
  ],
] as const;
function Guides() {
  const [index, choose] = useState(0);
  const [category, title, first, second, source] = guides[index];
  return (
    <section className="mt-5">
      <h2 className="font-display text-xl font-bold">Everyday care</h2>
      <div role="group" aria-label="Choose a guide" className="my-3 flex flex-wrap gap-2">
        {guides.map(([label], i) => (
          <button
            key={label}
            aria-pressed={index === i}
            onClick={() => choose(i)}
            className={
              'min-h-11 rounded-full px-3 text-sm font-semibold ' +
              (i === index
                ? 'bg-harbor-800 text-white'
                : 'border border-harbor-200 dark:border-stone-600')
            }
          >
            {label}
          </button>
        ))}
      </div>
      <Card className="space-y-3 p-4 text-sm leading-relaxed">
        <h3 aria-live="polite" className="text-lg font-bold">
          {title}
        </h3>
        <p>{first}</p>
        <p>{second}</p>
        <a
          className="inline-flex min-h-11 items-center font-semibold underline underline-offset-4"
          target="_blank"
          rel="noreferrer"
          href={source}
        >
          {source === wellness ? 'WSAVA wellness guide (PDF)' : 'PDSA guidance · ' + category}{' '}
          <ChevronRightIcon aria-hidden className="ml-1 h-4 w-4" />
        </a>
      </Card>
      <p className="mt-3 text-sm">
        General guidance only. Contact a local vet for advice about your pet.
      </p>
    </section>
  );
}
