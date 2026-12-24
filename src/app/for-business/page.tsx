'use client';
import Link from 'next/link';
import { Wordmark } from '@/components/brand/Logo';
import { useBeacon } from '@/lib/store';

export default function Partners() {
  const { signedIn } = useBeacon();
  return (
    <div className="mx-auto max-w-5xl px-4 pb-16">
      <header className="flex items-center justify-between py-6">
        <Link href="/">
          <Wordmark />
        </Link>
        <Link
          className="py-3 font-bold underline"
          href={signedIn ? '/business' : '/welcome?mode=login&next=business'}
        >
          {signedIn ? 'Inbox' : 'Business login'}
        </Link>
      </header>
      <main className="space-y-5">
        <section className="grid items-center gap-8 rounded-2xl bg-harbor-900 p-6 text-white sm:p-8 md:grid-cols-2">
          <div className="space-y-4">
            <p className="text-xs font-bold uppercase tracking-widest text-harbor-100">
              Beacon for businesses · Pilot
            </p>
            <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">
              Make every visit feel familiar.
            </h1>
            <p>
              Join the free pilot. Help owners prepare, keep track of follow-ups and recognise
              visits across Beacon.
            </p>
            <Link
              className="inline-flex rounded-full bg-white px-6 py-4 font-extrabold text-harbor-900"
              href={signedIn ? '/business' : '/welcome?mode=signup&next=business'}
            >
              {signedIn ? 'Open business inbox' : 'Set up my business'} →
            </Link>
            <p className="text-sm">
              One authorised account per inbox. No software integration required.
            </p>
          </div>
          <aside className="space-y-2 rounded-2xl bg-cream-50 p-5 text-harbor-900">
            <p className="text-xs font-extrabold uppercase tracking-widest">Example · Boarding</p>
            <h2 className="text-lg font-bold">Maple’s stay</h2>
            {[
              '✓   Stay dates',
              '✓   Vaccination card',
              '✓   Flea & tick treatment',
              '?   Feeding instructions',
            ].map((t) => (
              <p key={t} className="border-t border-harbor-100 pt-3 font-bold">
                {t}
              </p>
            ))}
            <p className="rounded-xl bg-orange-100 p-3 text-sm text-orange-950">
              Ask for the missing feeding routine in the same request.
            </p>
          </aside>
        </section>
        <h2 className="text-xl font-extrabold">Start with your next appointment</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          {[
            ['Vet practices', 'Collect visit history and medication details ahead of a consult.'],
            ['Groomers', 'Ask about coat care, handling and skin sensitivities.'],
            ['Boarding & daycare', 'Review vaccination evidence and routines before drop-off.'],
            ['Shelters', 'Prepare a care handover with dates and existing records.'],
          ].map(([name, copy]) => (
            <section key={name} className="border-t border-harbor-200 py-4 text-sm">
              <h3 className="mb-1 text-base font-bold">{name}</h3>
              {copy}
            </section>
          ))}
        </div>
        <p>
          Send the private link yourself to the agreed email address. A new owner can register from
          the link. Access lasts up to seven days from creation and owners can revoke it earlier.
          Reminders stay in the app. No automatic bookings.
        </p>
        <p className="text-sm">
          After an independent listing check, participating providers can offer visit points. Both
          sides opt in and owners confirm each visit. No cash value or promised discounts.
        </p>
        <Link className="block py-3 font-bold underline" href="/">
          Looking after your own pet? Return to Beacon
        </Link>
      </main>
    </div>
  );
}
