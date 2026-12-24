'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Wordmark } from '@/components/brand/Logo';
import { ThemeToggle } from '@/components/ui/ThemeToggle';
import {
  CalendarIcon,
  PetIDIcon,
  CameraIcon,
  SearchIcon,
  ChevronRightIcon,
  CheckIcon,
} from '@/components/ui/icons';
import { useBeacon } from '@/lib/store';
import styles from './landing.module.css';

function NewsletterSignup() {
  const { subscribeNewsletter } = useBeacon();
  const [email, setEmail] = useState('');
  const [status, setStatus] = useState<'idle' | 'busy' | 'done' | 'error'>('idle');

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatus('busy');
    const ok = await subscribeNewsletter(email, 'landing');
    setStatus(ok ? 'done' : 'error');
  };

  if (status === 'done') {
    return (
      <p className="text-center text-[15px] font-semibold text-beacon-600 dark:text-beacon-400">
        Thanks for subscribing.
      </p>
    );
  }

  return (
    <form
      onSubmit={submit}
      className="mx-auto flex max-w-md flex-col gap-2.5 sm:flex-row sm:flex-wrap"
    >
      <input
        type="email"
        required
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        placeholder="you@example.com"
        aria-label="Email address"
        className="h-12 min-w-0 w-full rounded-2xl border border-beacon-200 bg-white/80 px-4 text-[15px] text-ink outline-none focus:ring-2 focus:ring-beacon-400 sm:flex-1 dark:border-stone-700 dark:bg-stone-800/70 dark:text-cream-50"
      />
      <button
        type="submit"
        disabled={status === 'busy'}
        className="inline-flex h-12 items-center justify-center rounded-2xl bg-beacon-gradient px-6 text-[15px] font-semibold text-white shadow-glow transition-all hover:brightness-105 active:scale-[0.98] disabled:opacity-60"
      >
        {status === 'busy' ? 'Joining…' : 'Subscribe'}
      </button>
      {status === 'error' && <span role="alert">Please try again.</span>}
    </form>
  );
}

const examples = [
  {
    name: 'Milo',
    species: 'Golden retriever',
    event: 'Vet check-up',
    date: '18 Jan',
    image: 'dog',
  },
  { name: 'Luna', species: 'Tabby cat', event: 'Vaccination review', date: '24 Jan', image: 'cat' },
];

export default function LandingPage() {
  const { signedIn } = useBeacon();
  const care = signedIn ? '/home' : '/welcome?mode=signup&next=care';
  const lost = signedIn ? '/community' : '/welcome?mode=signup&next=finder';
  const [picked, pick] = useState(0);
  const pet = examples[picked];
  return (
    <div className={styles.site}>
      <header className={styles.header}>
        <Link href="/" aria-label="Beacon home">
          <Wordmark />
        </Link>
        <nav className={styles.links} aria-label="Explore Beacon">
          <a href="#care">Pet care</a>
          <a href="#how">How it works</a>
          <Link href={lost}>Lost &amp; found</Link>
        </nav>
        <div className={styles.actions}>
          <ThemeToggle className="h-9 w-9 bg-transparent shadow-none" />
          <Link href={signedIn ? '/profile' : '/welcome?mode=login'}>
            {signedIn ? 'Profile' : 'Log in'}
          </Link>
          <Link className={styles.small} href={care}>
            {signedIn ? 'Home' : 'Get started'}
          </Link>
        </div>
      </header>
      <Link href="/for-business" className="block rounded-2xl bg-harbor-100 px-4 py-3 text-center text-sm font-extrabold text-harbor-900">For businesses · Request records before check-in →</Link>
      <main>
        <section className={styles.hero}>
          <div>
            <h1>
              All their care,
              <br />
              in one{' '}
              <span>
                place.
                <svg viewBox="0 0 218 20" fill="none" aria-hidden>
                  <path
                    d="M5 15Q90 -1 211 9"
                    stroke="currentColor"
                    strokeWidth="7"
                    strokeLinecap="round"
                  />
                </svg>
              </span>
            </h1>
            <p>
              Keep care dates and documents together. Turn them into a PDF for your next vet visit, boarding stay or insurance claim.
            </p>
            <div className={styles.ctas}>
              <Link href={care} className={styles.primary}>
                {signedIn ? 'Open dashboard' : 'Create a pet ID'} <span aria-hidden>→</span>
              </Link>
              <Link href={lost} className={styles.find}>
                <SearchIcon aria-hidden /> Lost &amp; found
              </Link>
            </div>
          </div>
          <div className={styles.picture}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/pet-care.webp"
              alt="A golden retriever and tabby cat together on a sofa"
              width="1240"
              height="1240"
            />
            <svg className={styles.rays} viewBox="0 0 78 75" aria-hidden>
              <path
                d="M60 34 69 6M36 43 15 16M27 64 5 62"
                stroke="currentColor"
                fill="none"
                strokeWidth="8"
                strokeLinecap="round"
              />
            </svg>
            <div className={styles.reminder}>
              <span>
                <CalendarIcon aria-hidden />
              </span>
              <div>
                <small>Upcoming reminder</small>
                <b>Milo’s vet check-up</b>
              </div>
              <strong>18 Jan</strong>
            </div>
          </div>
        </section>
        <section id="care" aria-label="Care tools" className={styles.band}>
          <div className={styles.features}>
            {(
              [
                [
                  PetIDIcon,
                  'Digital pet ID',
                  'Keep their photo, microchip number and usual vet together.',
                ],
                [
                  CameraIcon,
                  'Vet note scanner',
                  'Scan a printed note and check the suggested dates before saving.',
                ],
                [
                  CalendarIcon,
                  'Care planner',
                  'See what’s due for every pet and add dates to your calendar.',
                ],
              ] as const
            ).map(([Icon, title, description]) => (
              <div key={String(title)}>
                <span>
                  <Icon className="h-6 w-6" aria-hidden />
                </span>
                <div>
                  <h2>{String(title)}</h2>
                  <p>{String(description)}</p>
                </div>
              </div>
            ))}
          </div>
        </section>
        <section id="how" className={styles.story}>
          <div className={styles.example}>
            <div className={styles.tabs}>
              {examples.map((x, i) => (
                <button key={x.name} onClick={() => pick(i)} aria-pressed={picked === i}>
                  {x.name}
                </button>
              ))}
              <small>Example</small>
            </div>
            <div className={styles.card} aria-live="polite">
              <div className={styles.pet}>
                <span className={styles[pet.image]} />
                <div>
                  <small>Beacon ID</small>
                  <h3>{pet.name}</h3>
                  {pet.species}
                </div>
              </div>
              <div className={styles.next}>
                <CalendarIcon aria-hidden /> {pet.event} <b>{pet.date}</b>
              </div>
            </div>
          </div>
          <div>
            <h2>One profile for each pet.</h2>
            <p>
              Create an ID with a name and species. Add a photo or chip number whenever you’re
              ready.
            </p>
            <ul>
              <li>
                <CheckIcon aria-hidden />
                Add a reminder by hand or scan a vet note.
              </li>
              <li>
                <CheckIcon aria-hidden />
                Log past visits and add the next one to your calendar.
              </li>
              <li>
                <CheckIcon aria-hidden />
                Send selected records in one PDF, even if your provider doesn’t use Beacon.
              </li>
            </ul>
            <Link href={care} className={styles.inline}>
              {signedIn ? 'Open dashboard' : 'Start a profile'} <ChevronRightIcon aria-hidden />
            </Link>
          </div>
        </section>
        <section className={styles.recovery}>
          <div>
            <h2>Lost a pet or found one?</h2>
            <p>
              Search nearby reports or tell your neighbours. Private care notes stay out of
              missing-pet reports.
            </p>
          </div>
          <Link href={lost} className={styles.primary}>
            Lost &amp; found <span aria-hidden>→</span>
          </Link>
        </section>
        <section className={styles.updates}>
          <h2>Collect records before a visit</h2>
          <p>Run a clinic, grooming salon or daycare? Request the documents you need, flag missing items and review updates in one inbox.</p>
          <Link href="/for-business" className={styles.primary}>Open the business pilot →</Link>
        </section>
        <section className={styles.updates}>
          <h2>Keep in touch</h2>
          <p>Get occasional Beacon updates by email. Unsubscribe anytime.</p>
          <NewsletterSignup />
        </section>
      </main>
      <footer className={styles.footer}>
        <Wordmark />
        <Link href="/for-business">For businesses</Link>
        <Link href="/privacy">Privacy</Link>
        <Link href="/terms">Terms</Link>
        <a href="mailto:support@usebeacon.co.za">Contact</a>
      </footer>
    </div>
  );
}
