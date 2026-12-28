'use client';
import Link from 'next/link';
import { useState } from 'react';
import { Wordmark } from '@/components/brand/Logo';
import { useBeacon } from '@/lib/store';

const examples = [
  [
    'Groomers',
    'Milo',
    'Coat care',
    'Ask about coat preferences before the groom.',
    'Record the groom for the owner to confirm.',
    'Agree on a return date and post it in My providers.',
  ],
  [
    'Clinics',
    'Pepper',
    'Routine visit',
    'Ask for the vaccination history the owner wants to share.',
    'Let the owner confirm the visit in Beacon.',
    'Suggest the next check-in for the owner to review.',
  ],
  [
    'Boarding',
    'Willow',
    'Overnight stay',
    'Request feeding instructions before arrival.',
    'Review gaps and confirm the stay with the owner.',
    'Agree on a check-in before the next holiday.',
  ],
];
export default function Partners() {
  const { signedIn } = useBeacon();
  const [index, select] = useState(0);
  const [, pet, service, ...steps] = examples[index];
  const start = signedIn ? '/business' : '/welcome?mode=signup&next=business';
  return (
    <div className="mx-auto max-w-6xl px-4 pb-14">
      <header className="flex items-center justify-between gap-2 py-4 text-sm font-bold">
        <Link href="/">
          <Wordmark />
        </Link>
        <a className="hidden py-3 sm:block" href="#pilot">
          Durban founding programme ↓
        </a>
        <Link
          className="py-3 underline"
          href={signedIn ? '/business' : '/welcome?mode=login&next=business'}
        >
          {signedIn ? 'Workspace' : 'Business login'}
        </Link>
      </header>
      <main>
        <section className="grid items-center gap-6 rounded-3xl bg-harbor-900 p-5 text-white sm:p-9 lg:grid-cols-2 lg:gap-12">
          <div className="space-y-4">
            <p className="text-sm font-bold text-harbor-100">Beacon for Businesses</p>
            <h1 className="text-2xl font-extrabold leading-tight tracking-tight sm:text-4xl">
              Give every pet a reason to come back.
            </h1>
            <p className="max-w-md leading-relaxed">
              A simple client workspace for pet care. Start with the families you already serve.
              Keep track of their pets, confirm visits together and follow up while the next visit
              is still on their minds.
            </p>
            <Link
              className="inline-flex rounded-full bg-white px-5 py-3 text-sm font-bold text-harbor-900"
              href={start}
            >
              {signedIn ? 'Open my workspace' : 'Set up my business'} →
            </Link>
            <p className="text-sm text-harbor-100">
              90 days free · No card ·{' '}
              <a className="underline" href="#pilot">
                How the pilot works
              </a>
            </p>
          </div>
          <div className="rounded-2xl bg-white p-4 text-sm text-harbor-900 dark:bg-stone-900 dark:text-white sm:p-6">
            <div
              className="flex rounded-xl bg-harbor-50 p-1 dark:bg-stone-800"
              role="group"
              aria-label="Example by business type"
            >
              {examples.map(([name], i) => (
                <button
                  key={name}
                  aria-pressed={index === i}
                  className={
                    'min-h-11 flex-1 rounded-lg text-xs font-bold sm:text-sm ' +
                    (index === i
                      ? 'bg-harbor-800 text-white dark:bg-harbor-100 dark:text-harbor-900'
                      : '')
                  }
                  onClick={() => select(i)}
                >
                  {name}
                </button>
              ))}
            </div>
            <div aria-live="polite">
              <div className="my-4 border-b border-current/10 pb-3">
                <p className="text-xs font-bold uppercase tracking-wider">
                  Fictional client journey
                </p>
                <h2 className="mt-1 text-lg font-bold">
                  {pet} · {service}
                </h2>
              </div>
              <ol>
                {steps.map((s, i) => (
                  <li key={i} className="flex items-start gap-3 pb-3">
                    <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-harbor-100 font-bold text-harbor-900">
                      {i + 1}
                    </span>
                    <div>
                      <strong>{['Before arrival', 'At the visit', 'Follow-up'][i]}</strong>
                      <p>{s}</p>
                    </div>
                  </li>
                ))}
              </ol>
            </div>
            <p className="border-t border-current/10 pt-3 text-xs leading-relaxed">
              Visit confirmation and ongoing reminders require a verified business and owner
              permission. Bookings stay with you.
            </p>
          </div>
        </section>
        <section className="grid gap-6 px-2 py-9 text-sm leading-relaxed md:grid-cols-3 sm:px-6">
          <div>
            <h2 className="mb-2 text-lg font-bold">Invite your first client</h2>Share a private link
            directly. Owners can join free and choose what to share for up to seven days. You can
            start even if nobody nearby uses Beacon yet.
          </div>
          <div>
            <h2 className="mb-2 text-lg font-bold">Build a client list</h2>Once independently
            verified, offer a QR invitation too. Owners can keep a pet connected, allow service
            dates or unlink. The link never extends record access.
          </div>
          <div>
            <h2 className="mb-2 text-lg font-bold">Grow locally</h2>Suggest your listing in Discover
            and save a Google Maps shortcut. Local referrals and monthly Neighbourhood features are
            planned. No newsletter sends or rewards yet.
          </div>
        </section>
        <section
          id="pilot"
          className="grid items-center gap-5 rounded-2xl border border-current/15 p-5 sm:p-7 md:grid-cols-[2fr_1fr]"
        >
          <div>
            <p className="text-sm font-bold">Durban · Founding Partner Programme</p>
            <h2 className="my-2 text-xl font-bold">Pick one outcome for your first 90 days.</h2>
            <p className="text-sm leading-relaxed">
              Agree a goal before you start. Compare repeat visits, minutes saved per intake or
              complete first replies against a typical week. Review the results together before
              deciding whether to continue.
            </p>
          </div>
          <div className="text-sm">
            <strong>Free for 90 days from setup.</strong>
            <p className="my-2">
              Optional plans proposed at R300–R500/month. No automatic charges. Owners stay free.
            </p>
            <Link className="inline-block py-3 font-bold underline" href={start}>
              {signedIn ? 'Go to workspace' : 'Start the free pilot'} →
            </Link>
          </div>
        </section>
      </main>
    </div>
  );
}
