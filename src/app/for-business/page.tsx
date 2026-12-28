'use client';
import Link from 'next/link';
import { Wordmark } from '@/components/brand/Logo';
import { useBeacon } from '@/lib/store';

export default function Partners() {
  const { signedIn } = useBeacon();
  return (
    <div className="mx-auto max-w-5xl px-4 pb-16">
      <header className="flex items-center justify-between py-3 sm:py-5">
        <Link href="/">
          <Wordmark />
        </Link>
        <Link
          className="py-3 font-bold underline"
          href={signedIn ? '/business' : '/welcome?mode=login&next=business'}
        >
          {signedIn ? 'Workspace' : 'Business login'}
        </Link>
      </header>
      <main className="space-y-5">
        <section className="grid items-center gap-5 rounded-2xl bg-harbor-900 p-4 sm:gap-8 text-white sm:p-8 md:grid-cols-2">
          <div className="space-y-4">
            <p className="text-xs font-bold uppercase tracking-widest text-harbor-100">
              Founding partners · Durban
            </p>
            <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">
              Know what’s missing before drop-off.
            </h1>
            <p>
              Send one checklist before a visit or stay. See what the owner has shared and follow up
              from one workspace.
            </p>
            <Link
              className="inline-flex rounded-full bg-white px-5 py-3 text-sm font-extrabold text-harbor-900"
              href={signedIn ? '/business' : '/welcome?mode=signup&next=business'}
            >
              {signedIn ? 'Open business workspace' : 'Set up my business'} →
            </Link>
            <p className="text-sm">Free for 90 days for founding partners. No automatic billing.</p>
          </div>
          <aside className="space-y-2 rounded-2xl bg-cream-50 p-4 text-sm text-harbor-900">
            <p className="text-xs font-extrabold uppercase tracking-widest">Example · Boarding</p>
            <h2 className="text-lg font-bold">Maple’s stay</h2>
            {[
              '✓   Stay dates',
              '✓   Vaccination card',
              '✓   Flea & tick treatment',
              '?   Feeding instructions',
            ].map((t) => (
              <p key={t} className="border-t border-harbor-100 pt-2 font-bold">
                {t}
              </p>
            ))}
            <p className="rounded-xl bg-orange-100 p-3 text-sm text-orange-950">
              Ask for the missing feeding routine in the same request.
            </p>
          </aside>
        </section>
        <section className="space-y-2 text-sm leading-relaxed">
          <h2 className="text-lg font-extrabold">Start with one goal</h2>
          <p>
            Our first pilot area covers Malvern, Queensburgh and Chatsworth. Agree on one measure
            together, such as how many checklists are complete on first review. Review the results
            after 90 days and decide whether to continue. Owners use Beacon free.
          </p>
        </section>
        <h2 className="text-xl font-extrabold">What to ask for</h2>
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
        <p className="text-sm leading-relaxed">
          Send the private link yourself to the agreed email address. A new owner can register from
          the link. Access lasts up to seven days from creation and owners can revoke it earlier.
          Reminders stay in the app. No automatic bookings.
        </p>
        <Link className="block py-3 font-bold underline" href="/">
          Looking after your own pet? Return to Beacon
        </Link>
      </main>
    </div>
  );
}
