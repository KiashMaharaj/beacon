'use client';

import { enabled } from '@/components/care/FamilyStrip';
import { NetworkSettings } from '@/components/care/Network';
import { useMemo } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useBeacon } from '@/lib/store';
import { AppShell } from '@/components/layout/AppShell';
import { Guard } from '@/components/layout/Guard';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Newsletter } from '@/components/Newsletter';
import { PrivateAvatar } from '@/components/care/PrivateAvatar';
import { EmptyState } from '@/components/ui/Feedback';
import { PetCard } from '@/components/pets/PetCard';
import { PawPrint } from '@/components/illustrations/Pets';
import {
  HomeIcon,
  PetIDIcon,
  CalendarIcon,
  ShareIcon,
  HeartIcon,
  SparkleIcon,
  BellIcon,
  ShieldIcon,
  ChevronRightIcon,
} from '@/components/ui/icons';

const shortcuts = [
  ...(enabled ? [['/family', 'Pet Family', 'Members & pets', HeartIcon] as const] : []),
  ['/providers', 'My providers', 'Connections', ShareIcon],
  ['/planner', 'Planner', 'Care calendar', CalendarIcon],
  ['/alerts', 'Notifications', 'Local alerts', BellIcon],
] as const;
const groups = [
  [
    'Pets and records',
    [
      ['/care', 'My pets', 'Pet IDs, visits and documents', PetIDIcon],
      ['/requests', 'Record requests', 'Review and manage access', ShareIcon],
    ],
  ],
  [
    'Account settings',
    [
      ['/profile/settings', 'Privacy and security', 'Manage your account', ShieldIcon],
      ['/rewards', 'Rewards', 'Coming soon', SparkleIcon],
    ],
  ],
  [
    'Switch workspace',
    [
      ['/business', 'Business workspace', 'Clients, requests and follow-ups', HomeIcon],
      ['/home', 'Pet owner home', '', HeartIcon],
    ],
  ],
] as const;

function ProfileContent() {
  const router = useRouter();
  const { user, reports, feedError, moreReports, refreshFeed, signOut, isAdmin } = useBeacon();

  const mine = useMemo(() => reports.filter((r) => r.reporterId === user.id), [reports, user.id]);
  const handleSignOut = async () => {
    await signOut();
    router.replace('/welcome');
  };

  return (
    <AppShell title="More" wide>
      <div className="mx-auto max-w-4xl pb-5">
        <PrivateAvatar key={user.id} name={user.name} />
        <section className="my-5">
          <h2 className="mb-3 text-lg font-bold">Quick access</h2>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            {shortcuts.map(([href, label, hint, Icon]) => (
              <Link
                key={href}
                href={href}
                className="group min-w-0 rounded-2xl bg-white p-3 shadow-soft ring-1 ring-harbor-900/5 hover:bg-harbor-50 dark:bg-stone-900 dark:hover:bg-stone-800"
              >
                <span className="flex items-center justify-between">
                  <span className="grid h-9 w-9 place-items-center rounded-full bg-harbor-100 text-harbor-900 dark:bg-harbor-900 dark:text-harbor-100">
                    <Icon aria-hidden className="h-5 w-5" />
                  </span>
                  <ChevronRightIcon aria-hidden className="h-4 w-4" />
                </span>
                <strong className="mt-2 block break-words text-sm">{label}</strong>
                <span className="text-sm text-ink-muted dark:text-stone-300">{hint}</span>
              </Link>
            ))}
          </div>
        </section>
        <Newsletter key={user.id} />
        <div className="grid gap-x-8 gap-y-4 md:grid-cols-2 md:items-start">
          {groups.map(([title, links]) => (
            <section key={title} className="min-w-0">
              <h2 className="my-2 text-sm font-bold text-harbor-800 dark:text-harbor-100">
                {title}
              </h2>
              <div className="divide-y divide-harbor-100 overflow-hidden rounded-2xl border border-harbor-100 bg-white dark:divide-stone-700 dark:border-stone-700 dark:bg-stone-900">
                {links.map(([href, label, description, Icon]) => (
                  <Link
                    key={href}
                    href={href}
                    className="flex min-h-14 items-center gap-3 p-3 hover:bg-harbor-50 focus-visible:-outline-offset-4 dark:hover:bg-stone-800"
                  >
                    <Icon
                      className="h-5 w-5 shrink-0 text-harbor-700 dark:text-harbor-100"
                      aria-hidden
                    />
                    <div className="min-w-0 flex-1">
                      <span className="block font-semibold">{label}</span>
                      {description && (
                        <span className="block text-sm text-ink-muted dark:text-stone-300">
                          {description}
                        </span>
                      )}
                    </div>
                    <ChevronRightIcon className="h-4 w-4 shrink-0" aria-hidden />
                  </Link>
                ))}
              </div>
            </section>
          ))}
          <NetworkSettings key={user.id} />
        </div>
        {/* Admin */}
        {isAdmin && (
          <Link href="/admin">
            <Card className="mt-4 flex items-center gap-3 p-4 transition hover:-translate-y-0.5">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-beacon-gradient text-white shadow-glow">
                <ShieldIcon className="h-5 w-5" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="font-bold text-ink dark:text-cream-50">Admin dashboard</p>
                <p className="text-sm text-ink-muted dark:text-stone-400">
                  Moderate and remove any report or sighting.
                </p>
              </div>
              <ChevronRightIcon className="h-5 w-5 text-ink-muted" />
            </Card>
          </Link>
        )}

        <details className="mt-6">
          <summary className="font-bold">Community activity</summary>{' '}
          {feedError && <p role="alert">Community reports unavailable.</p>}
          {(moreReports || feedError) && (
            <button className="min-h-11 underline" onClick={() => refreshFeed(!feedError)}>
              {feedError ? 'Retry reports' : 'Load more reports'}
            </button>
          )}
          <div className="mt-4">
            {' '}
            {mine.length === 0 ? (
              moreReports || feedError ? null : (
                <Card>
                  <EmptyState
                    illustration={<PawPrint className="h-14 w-14 text-beacon-300" />}
                    title="No reports yet"
                    description="When you report a missing or found pet, it'll appear here."
                    action={
                      <Link href="/report">
                        <Button>Report a pet</Button>
                      </Link>
                    }
                  />
                </Card>
              )
            ) : (
              <div className="grid grid-cols-2 gap-3">
                {mine.map((r) => (
                  <PetCard key={r.id} report={r} />
                ))}
              </div>
            )}
          </div>
        </details>

        <div className="mt-8">
          <h2 className="font-bold">Help and policies</h2>
          <Link href="/community" className="inline-flex min-h-11 items-center gap-2 font-bold">
            Community help and guides <ChevronRightIcon aria-hidden className="h-4 w-4" />
          </Link>
          <p className="text-sm">
            <Link
              href="/privacy"
              className="inline-flex min-h-11 items-center font-semibold hover:text-harbor-700 dark:hover:text-white"
            >
              Privacy Policy
            </Link>{' '}
            ·{' '}
            <Link
              href="/terms"
              className="inline-flex min-h-11 items-center font-semibold hover:text-harbor-700 dark:hover:text-white"
            >
              Terms of Service
            </Link>
          </p>
          <div className="mt-4 max-w-xs">
            <Button variant="outline" fullWidth onClick={handleSignOut}>
              Sign out
            </Button>
          </div>
        </div>
      </div>
    </AppShell>
  );
}

export default function ProfilePage() {
  return (
    <Guard>
      <ProfileContent />
    </Guard>
  );
}
