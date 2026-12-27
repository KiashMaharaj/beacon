'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { useBeacon } from '@/lib/store';
import { useViewerLocation } from '@/lib/useViewerLocation';
import { AppShell } from '@/components/layout/AppShell';
import { Guard } from '@/components/layout/Guard';
import { PetCard } from '@/components/pets/PetCard';
import { Card } from '@/components/ui/Card';

import { CelebrationBurst } from '@/components/illustrations/Scenery';
import { ChevronRightIcon } from '@/components/ui/icons';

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
function HomeContent() {
  const { feedError, refreshFeed, moreReports, reports, withDistance, prefs } = useBeacon();
  useViewerLocation();
  const [tab, select] = useState('Lost & found');

  const nearby = useMemo(() => {
    const active = reports.filter((r) => r.status === 'active');
    const withDist = withDistance(active);
    return withDist
      .sort((a, b) => {
        const da = a.distanceKm ?? Infinity;
        const db = b.distanceKm ?? Infinity;
        if (da !== db) return da - db;
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      })
      .slice(0, 6);
  }, [reports, withDistance]);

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
      action={
        <Link href="/alerts" className="inline-flex min-h-11 items-center text-sm font-bold">
          Alerts
        </Link>
      }
    >
      <div className="grid grid-cols-2 gap-2 text-sm font-bold text-center mb-4">
        <Link href="/report/missing" className="py-3 rounded-xl bg-orange-100 text-orange-950">
          Report missing
        </Link>
        <Link href="/report/found" className="py-3 rounded-xl bg-harbor-800 text-white">
          Found a pet
        </Link>
      </div>
      <div
        role="group"
        aria-label="Community sections"
        className="flex justify-between border-b text-sm"
      >
        {['Lost & found', 'Questions', 'Moments'].map((k) => (
          <button
            key={k}
            className={'min-h-11 px-1 ' + (tab === k ? 'font-bold border-b-2 border-current' : '')}
            aria-pressed={tab === k}
            onClick={() => select(k)}
          >
            {k}
          </button>
        ))}
      </div>
      {tab === 'Lost & found' && (
        <>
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
          {/* Nearby missing pets */}
          <section className="mt-3">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-ink dark:text-cream-50">
                Nearby pets
              </h2>
              <Link
                href="/nearby"
                className="inline-flex items-center gap-0.5 text-sm font-semibold min-h-11 text-beacon-700 dark:text-beacon-300"
              >
                See all <ChevronRightIcon className="h-4 w-4" />
              </Link>
            </div>

            {nearby.length === 0 ? (
              feedError ? null : (
                <Card className="p-4 text-sm">
                  No active reports to show.{' '}
                  <Link href="/alerts" className="underline">
                    Check alerts
                  </Link>
                </Card>
              )
            ) : (
              <div className="grid grid-cols-2 gap-3">
                {nearby.map((r) => (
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
      {feedError && <p role="alert">Reports could not refresh. The list may be incomplete.</p>}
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
