'use client';

import Link from 'next/link';
import { AppShell } from '@/components/layout/AppShell';
import { Guard } from '@/components/layout/Guard';
import { SparkleIcon } from '@/components/ui/icons';

export default function Rewards() {
  return (
    <Guard>
      <AppShell title="Rewards">
        <section className="mx-auto mt-6 max-w-md space-y-3 rounded-2xl bg-harbor-50 p-6 text-harbor-900 dark:bg-stone-900 dark:text-cream-50">
          <SparkleIcon aria-hidden className="h-6 w-6 text-harbor-700 dark:text-harbor-200" />
          <h2 className="text-xl font-bold">Rewards coming soon</h2>
          <p className="text-sm leading-relaxed">
            We’re working on Beacon Rewards. There’s nothing to join or redeem yet. You can keep
            managing your pet’s care as usual.
          </p>
          <Link
            href="/home"
            className="inline-flex min-h-11 items-center text-sm font-bold underline underline-offset-4"
          >
            Back to home
          </Link>
        </section>
      </AppShell>
    </Guard>
  );
}
