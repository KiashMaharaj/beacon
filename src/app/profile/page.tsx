'use client';

import { NetworkSettings } from '@/components/care/Network';
import { useMemo } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useBeacon } from '@/lib/store';
import { AppShell } from '@/components/layout/AppShell';
import { Guard } from '@/components/layout/Guard';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Avatar } from '@/components/ui/Avatar';
import { EmptyState } from '@/components/ui/Feedback';
import { PetCard } from '@/components/pets/PetCard';
import { PawPrint } from '@/components/illustrations/Pets';
import { BellIcon, ShieldIcon, ChevronRightIcon, UserIcon } from '@/components/ui/icons';

function Stat({ value, label }: { value: number; label: string }) {
  return (
    <div className="flex-1 text-center">
      <p className="font-display text-2xl font-extrabold text-ink dark:text-cream-50">{value}</p>
      <p className="text-sm text-ink-muted dark:text-stone-400">{label}</p>
    </div>
  );
}

function ProfileContent() {
  const router = useRouter();
  const { user, reports, signOut, isAdmin } = useBeacon();

  const mine = useMemo(() => reports.filter((r) => r.reporterId === user.id), [reports, user.id]);
  const reunions = mine.filter((r) => r.status === 'reunited').length;
  const sightingsGiven = useMemo(
    () =>
      reports.reduce(
        (acc, r) => acc + (r.sightings?.filter((s) => s.reporter?.id === user.id).length ?? 0),
        0,
      ),
    [reports, user.id],
  );

  const handleSignOut = async () => {
    await signOut();
    router.replace('/welcome');
  };

  return (
    <AppShell title="More">
      <Card className="flex items-center gap-3 p-3">
        <Avatar name={user.name} src={user.avatarUrl} size={44} />
        <h2 className="min-w-0 flex-1 truncate font-display text-lg font-extrabold text-ink dark:text-cream-50">
          {user.name}
        </h2>
        <p className="text-sm text-ink-muted dark:text-stone-400">Beacon member</p>
      </Card>

      <Link className="mt-2 flex min-h-12 items-center justify-between p-3 font-bold" href="/home">
        Pet owner home <ChevronRightIcon />
      </Link>
      <Link href="/rewards" className="flex min-h-12 items-center justify-between p-3 font-bold">Rewards · Coming soon <ChevronRightIcon /></Link>
      <Link href="/care" className="flex min-h-12 items-center justify-between p-3 font-bold">
        My pets and timelines <ChevronRightIcon />
      </Link>
      <Link href="/alerts" className="flex min-h-12 items-center gap-3 p-3 font-bold">
        <BellIcon /> Neighbourhood notifications
      </Link>
      <Link href="/requests" className="flex min-h-12 items-center justify-between p-3 font-bold">
        My record requests <ChevronRightIcon />
      </Link>
      <Link href="/business" className="flex min-h-12 items-center justify-between p-3 font-bold">
        Business inbox <ChevronRightIcon />
      </Link>
      <Link className="flex min-h-12 items-center justify-between p-3 font-bold" href="/planner">
        Household planner <ChevronRightIcon />
      </Link>
      <NetworkSettings key={user.id} />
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
        <div className="mt-5 flex w-full divide-x divide-stone-100 dark:divide-stone-800">
          <Stat value={mine.length} label="Reports" />
          <Stat value={reunions} label="Reunions" />
          <Stat value={sightingsGiven} label="Sightings" />
        </div>
        <div className="mt-4">
          {' '}
          {mine.length === 0 ? (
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
        <Link href="/profile/settings">
          <Card className="mb-4 flex items-center gap-3 p-4 transition hover:-translate-y-0.5">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-stone-100 text-ink-soft dark:bg-stone-800 dark:text-stone-300">
              <UserIcon className="h-5 w-5" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="font-bold text-ink dark:text-cream-50">Account settings</p>
              <p className="text-sm text-ink-muted dark:text-stone-400">
                Your account, privacy and account deletion.
              </p>
            </div>
            <ChevronRightIcon className="h-5 w-5 text-ink-muted" />
          </Card>
        </Link>
        <Button variant="outline" fullWidth onClick={handleSignOut}>
          Sign out
        </Button>
        <p className="mt-6 text-center text-sm text-ink-muted dark:text-stone-300">
          Beacon v1.0 · Everyday pet care
        </p>
        <p className="mt-2 text-center text-sm text-ink-muted dark:text-stone-300">
          <Link
            href="/privacy"
            className="inline-flex min-h-11 items-center underline hover:text-harbor-700 dark:hover:text-white"
          >
            Privacy Policy
          </Link>{' '}
          ·{' '}
          <Link
            href="/terms"
            className="inline-flex min-h-11 items-center underline hover:text-harbor-700 dark:hover:text-white"
          >
            Terms of Service
          </Link>
        </p>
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
