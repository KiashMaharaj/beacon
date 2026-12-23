'use client';

import { useState } from 'react';
import Link from 'next/link';
import { motion, MotionConfig, type Variants } from 'framer-motion';
import { useBeacon } from '@/lib/store';
import { Wordmark } from '@/components/brand/Logo';
import { ThemeToggle } from '@/components/ui/ThemeToggle';
import { NeighbourhoodIllustration } from '@/components/illustrations/Scenery';
import { DogIllustration, CatIllustration, PawPrint } from '@/components/illustrations/Pets';
import {
  CameraIcon,
  BellIcon,
  HeartIcon,
  SparkleIcon,
  MapPinIcon,
  EyeIcon,
  ShieldIcon,
  PhoneIcon,
  CheckCircleIcon,
} from '@/components/ui/icons';

const CONTACT_EMAIL = 'support@usebeacon.co.za';

const primaryCta =
  'inline-flex h-14 items-center justify-center rounded-2xl bg-beacon-gradient px-7 text-base font-semibold text-white shadow-glow transition-all duration-200 hover:brightness-105 active:scale-[0.98]';
const outlineCta =
  'inline-flex h-14 items-center justify-center rounded-2xl border border-beacon-200 bg-white/70 px-7 text-base font-semibold text-ink transition-all duration-200 hover:bg-beacon-50 active:scale-[0.98] dark:border-stone-700 dark:bg-stone-800/60 dark:text-cream-50 dark:hover:bg-stone-800';

// Tasteful, subtle motion: a gentle fade + rise, reused across the page.
const EASE = [0.22, 1, 0.36, 1] as const;
const fadeUp: Variants = {
  hidden: { opacity: 0, y: 24 },
  show: { opacity: 1, y: 0, transition: { duration: 0.55, ease: EASE } },
};
const stagger: Variants = {
  hidden: {},
  show: { transition: { staggerChildren: 0.1, delayChildren: 0.04 } },
};

// Reveals its children on scroll (once). Children can be a stagger group.
function Reveal({
  children,
  className,
  variants = fadeUp,
  stagger: isStagger = false,
}: {
  children: React.ReactNode;
  className?: string;
  variants?: Variants;
  stagger?: boolean;
}) {
  return (
    <motion.div
      className={className}
      variants={isStagger ? stagger : variants}
      initial="hidden"
      whileInView="show"
      viewport={{ once: true, margin: '-60px' }}
    >
      {children}
    </motion.div>
  );
}

function Step({
  n,
  icon,
  title,
  body,
}: {
  n: number;
  icon: React.ReactNode;
  title: string;
  body: string;
}) {
  return (
    <motion.div
      variants={fadeUp}
      whileHover={{ y: -6, transition: { duration: 0.2, ease: 'easeOut' } }}
      className="relative rounded-3xl border border-beacon-100/70 bg-white/70 p-6 shadow-soft dark:border-stone-800 dark:bg-stone-900/50"
    >
      <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-beacon-gradient text-white shadow-glow">
        {icon}
      </div>
      <div className="mb-1 text-xs font-bold uppercase tracking-widest text-beacon-500">
        Step {n}
      </div>
      <h3 className="font-display text-lg font-bold text-ink dark:text-cream-50">{title}</h3>
      <p className="mt-1.5 text-[15px] leading-relaxed text-ink-muted dark:text-stone-400">{body}</p>
    </motion.div>
  );
}

function Feature({
  icon,
  title,
  body,
}: {
  icon: React.ReactNode;
  title: string;
  body: string;
}) {
  return (
    <motion.div variants={fadeUp} className="flex gap-4">
      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-beacon-50 text-beacon-600 dark:bg-beacon-500/10 dark:text-beacon-400">
        {icon}
      </div>
      <div>
        <h3 className="font-display text-[17px] font-bold text-ink dark:text-cream-50">{title}</h3>
        <p className="mt-1 text-[15px] leading-relaxed text-ink-muted dark:text-stone-400">{body}</p>
      </div>
    </motion.div>
  );
}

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
        You&apos;re on the list — thanks for joining the pack! 🐾
      </p>
    );
  }

  return (
    <form onSubmit={submit} className="mx-auto flex max-w-md flex-col gap-2.5 sm:flex-row">
      <input
        type="email"
        required
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        placeholder="you@example.com"
        aria-label="Email address"
        className="h-12 w-full shrink-0 rounded-2xl border border-beacon-200 bg-white/80 px-4 text-[15px] text-ink outline-none focus:ring-2 focus:ring-beacon-400 sm:flex-1 dark:border-stone-700 dark:bg-stone-800/70 dark:text-cream-50"
      />
      <button
        type="submit"
        disabled={status === 'busy'}
        className="inline-flex h-12 items-center justify-center rounded-2xl bg-beacon-gradient px-6 text-[15px] font-semibold text-white shadow-glow transition-all hover:brightness-105 active:scale-[0.98] disabled:opacity-60"
      >
        {status === 'busy' ? 'Joining…' : 'Subscribe'}
      </button>
    </form>
  );
}

export default function LandingPage() {
  const { signedIn } = useBeacon();
  // Uses the rich hero render at /hero.jpg when present, otherwise falls back to
  // the built-in illustration so the page never breaks if the file is missing.
  const [heroImgOk, setHeroImgOk] = useState(true);

  const careHref = signedIn ? '/care' : '/welcome?mode=signup&next=care';
  const finderHref = signedIn ? '/nearby' : '/welcome?mode=signup&next=finder';

  return (
    <MotionConfig reducedMotion="user">
      <main className="min-h-dvh bg-cream-50 dark:bg-stone-950">
        {/* Header */}
      <header className="sticky top-0 z-20 border-b border-beacon-100/60 bg-cream-50/80 backdrop-blur-md dark:border-stone-800/70 dark:bg-stone-950/80">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-5 py-3.5">
          <Wordmark />
          <div className="flex items-center gap-2">
            <ThemeToggle />
            {signedIn ? (
              <Link
                href={careHref}
                className="rounded-xl bg-beacon-gradient px-4 py-2 text-sm font-semibold text-white shadow-glow hover:brightness-105"
              >
                My pets
              </Link>
            ) : (
              <>
                <Link
                  href="/welcome?mode=login"
                  className="rounded-xl px-3.5 py-2 text-sm font-semibold text-ink-soft hover:text-ink dark:text-stone-300 dark:hover:text-cream-50"
                >
                  Log in
                </Link>
                <Link
                  href={careHref}
                  className="hidden rounded-xl bg-beacon-gradient px-4 py-2 text-sm font-semibold text-white shadow-glow hover:brightness-105 sm:inline-flex"
                >
                  Get started
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="mx-auto max-w-5xl px-5 pb-8 pt-12 sm:pt-16">
        <div className="grid items-center gap-8 sm:grid-cols-2 sm:gap-12">
          <motion.div
            variants={stagger}
            initial="hidden"
            animate="show"
            className="text-center sm:text-left"
          >
            <motion.span
              variants={fadeUp}
              className="inline-flex items-center gap-1.5 rounded-full bg-beacon-50 px-3 py-1 text-xs font-semibold text-beacon-600 dark:bg-beacon-500/10 dark:text-beacon-400"
            >
              <PawPrint className="h-3.5 w-3.5" />
              Pet ID · Care · Lost &amp; found
            </motion.span>
            <motion.h1
              variants={fadeUp}
              className="mt-4 text-balance font-display text-4xl font-extrabold leading-[1.1] text-ink dark:text-cream-50 sm:text-5xl"
            >
              Your pet’s ID and care plan, wherever you go.
            </motion.h1>
            <motion.p
              variants={fadeUp}
              className="mx-auto mt-4 max-w-md text-balance text-lg leading-relaxed text-ink-muted dark:text-stone-400 sm:mx-0"
            >
              Keep your pet’s details on your phone, scan a vet note for dates and
              review upcoming care. If a pet goes missing, turn to your neighbours for help.
            </motion.p>
            <motion.div
              variants={fadeUp}
              className="mt-7 flex flex-col items-stretch gap-3 lg:flex-row lg:items-center"
            >
              <Link href={careHref} className={primaryCta}>
                {signedIn ? 'My pets' : 'Create a pet ID'}
              </Link>
              <Link href={finderHref} className={outlineCta}>
                Lost &amp; found
              </Link>
            </motion.div>
          </motion.div>
          <motion.div
            initial={{ opacity: 0, scale: 0.92, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ duration: 0.7, ease: EASE, delay: 0.15 }}
            className="flex items-center justify-center"
          >
            <motion.div
              animate={{ y: [0, -10, 0] }}
              transition={{ duration: 6, repeat: Infinity, ease: 'easeInOut' }}
              className="relative flex w-full justify-center pb-5"
            >
              {heroImgOk ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src="/hero.jpg"
                  alt="A glowing golden puppy stands inside a beacon signal ring on a neighbourhood street at dusk while neighbours nearby receive alerts on their phones and a trail of light leads home."
                  width={1245}
                  height={1245}
                  onError={() => setHeroImgOk(false)}
                  className="w-full max-w-md rounded-[2rem] shadow-glow"
                />
              ) : (
                <div className="relative">
                  <NeighbourhoodIllustration className="w-full max-w-sm" />
                  <DogIllustration className="absolute -bottom-4 -left-2 h-24 w-24 animate-float" />
                  <CatIllustration className="absolute -right-1 top-2 h-20 w-20 animate-float" />
                </div>
              )}
              <div className="absolute bottom-0 left-4 right-4 mx-auto flex max-w-sm items-center gap-3 rounded-3xl border border-beacon-100 bg-white/95 p-4 shadow-soft backdrop-blur-md dark:border-stone-700 dark:bg-stone-900/95">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-harbor-50 text-harbor-700">
                  <HeartIcon className="h-6 w-6" />
                </div>
                <div>
                  <p className="text-xs font-semibold text-ink-muted dark:text-stone-400">Sample pet ID · Milo</p>
                  <p className="font-display font-bold text-ink dark:text-cream-50">Vet visit · 18 January</p>
                </div>
              </div>
            </motion.div>
          </motion.div>
        </div>
      </section>

      {/* How it works */}
      <section className="mx-auto max-w-5xl px-5 py-12">
        <Reveal className="mb-8 text-center">
          <h2 className="font-display text-3xl font-extrabold text-ink dark:text-cream-50">
            How Beacon works
          </h2>
          <p className="mt-2 text-ink-muted dark:text-stone-400">
            From a paper vet note to a reminder you can check on your phone.
          </p>
        </Reveal>
        <Reveal stagger className="grid gap-5 sm:grid-cols-3">
          <Step
            n={1}
            icon={<HeartIcon className="h-6 w-6" />}
            title="Create a digital pet ID"
            body="Give each pet a profile. Keep their identifying details handy when you’re out and about."
          />
          <Step
            n={2}
            icon={<CameraIcon className="h-6 w-6" />}
            title="Scan a vet note"
            body="Read printed dates from a photo on your device. Check the suggested date against the original note before saving."
          />
          <Step
            n={3}
            icon={<BellIcon className="h-6 w-6" />}
            title="Plan the next visit"
            body="Add a reminder for a date your vet confirmed. Open your care plan to see what’s coming up and mark tasks done."
          />
        </Reveal>
      </section>

      {/* Smart matching & alerts */}
      <section className="border-y border-beacon-100/60 bg-white/50 py-14 dark:border-stone-800/70 dark:bg-stone-900/30">
        <div className="mx-auto max-w-5xl px-5">
          <Reveal className="mb-9 text-center">
            <h2 className="font-display text-3xl font-extrabold text-ink dark:text-cream-50">
              A neighbourhood finder for lost pets
            </h2>
            <p className="mt-2 text-ink-muted dark:text-stone-400">
              Share a report, check sightings and help a pet get home.
            </p>
          </Reveal>
          <Reveal stagger className="grid gap-8 sm:grid-cols-2">
            <Feature
              icon={<SparkleIcon className="h-5 w-5" />}
              title="Review possible matches"
              body="Report a found pet, compare nearby missing reports and choose whether to notify an owner."
            />
            <Feature
              icon={<BellIcon className="h-5 w-5" />}
              title="Alerts for your saved areas"
              body="Choose the places you care about and how close counts as nearby. You'll only hear about pets in range."
            />
            <Feature
              icon={<MapPinIcon className="h-5 w-5" />}
              title="Real maps &amp; location search"
              body="Drop a precise last-seen pin, search any address, and see how far each pet is from you."
            />
            <Feature
              icon={<EyeIcon className="h-5 w-5" />}
              title="Community sightings"
              body="Anyone can add a sighting with a note and location, building a trail that leads the pet home."
            />
          </Reveal>
        </div>
      </section>

      {/* Privacy & safety */}
      <section className="mx-auto max-w-5xl px-5 py-14">
        <Reveal>
          <h2 className="text-center font-display text-3xl font-extrabold text-ink dark:text-cream-50 sm:text-left">
            Private and safe by design
          </h2>
        </Reveal>
        <Reveal stagger className="mt-8 grid items-center gap-8 sm:grid-cols-2 sm:gap-12">
          <motion.div variants={fadeUp} className="flex justify-center">
            <div className="flex h-28 w-28 items-center justify-center rounded-[2rem] bg-beacon-gradient shadow-glow sm:h-40 sm:w-40 sm:rounded-[2.5rem]">
              <ShieldIcon className="h-14 w-14 text-white sm:h-20 sm:w-20" />
            </div>
          </motion.div>
          <motion.div variants={fadeUp}>
            <ul className="space-y-4">
              <li className="flex gap-3">
                <PhoneIcon className="mt-0.5 h-5 w-5 shrink-0 text-beacon-500" />
                <span className="text-[15px] leading-relaxed text-ink-soft dark:text-stone-300">
                  <strong className="text-ink dark:text-cream-50">Your contact stays private.</strong>{' '}
                  Details are only revealed when you choose to share them on a report.
                </span>
              </li>
              <li className="flex gap-3">
                <ShieldIcon className="mt-0.5 h-5 w-5 shrink-0 text-beacon-500" />
                <span className="text-[15px] leading-relaxed text-ink-soft dark:text-stone-300">
                  <strong className="text-ink dark:text-cream-50">Care stays on this device.</strong>{' '}
                  Keep your original vet notes. Clearing browser data can remove local profiles and reminders.
                </span>
              </li>
              <li className="flex gap-3">
                <CheckCircleIcon className="mt-0.5 h-5 w-5 shrink-0 text-beacon-500" />
                <span className="text-[15px] leading-relaxed text-ink-soft dark:text-stone-300">
                  <strong className="text-ink dark:text-cream-50">Moderated community.</strong> Anyone
                  can report a post, and admins can remove anything unsafe.
                </span>
              </li>
            </ul>
            <Link
              href="/privacy"
              className="mt-5 inline-block text-sm font-semibold text-beacon-600 underline dark:text-beacon-400"
            >
              Read our privacy policy
            </Link>
          </motion.div>
        </Reveal>
      </section>

      {/* Final CTA */}
      <section className="mx-auto max-w-5xl px-5 pb-16">
        <Reveal className="rounded-[2rem] bg-beacon-gradient px-6 py-12 text-center shadow-glow">
          <h2 className="text-balance font-display text-3xl font-extrabold text-white">
            Ready to set up your pet’s ID?
          </h2>
          <p className="mx-auto mt-3 max-w-md text-balance text-white/90">
            Start with a profile today. Add the next appointment when your vet confirms it.
          </p>
          <Link
            href={careHref}
            className="mt-7 inline-flex h-14 items-center justify-center rounded-2xl bg-white px-8 text-base font-bold text-beacon-600 shadow-soft transition-all hover:bg-cream-50 active:scale-[0.98]"
          >
            {signedIn ? 'My pets' : 'Get started free'}
          </Link>
        </Reveal>
      </section>

      {/* Newsletter */}
      <section className="border-t border-beacon-100/60 py-14 dark:border-stone-800/70">
        <Reveal className="mx-auto max-w-2xl px-5 text-center">
          <h2 className="font-display text-2xl font-extrabold text-ink dark:text-cream-50">
            Stay in the loop
          </h2>
          <p className="mx-auto mt-2 max-w-md text-[15px] text-ink-muted dark:text-stone-400">
            Occasional Beacon updates, safety tips and reunion stories. No spam, unsubscribe any
            time.
          </p>
          <div className="mt-6">
            <NewsletterSignup />
          </div>
          <p className="mt-3 text-xs text-ink-muted/70">
            By subscribing you agree to receive marketing emails from Beacon. See our{' '}
            <Link href="/privacy" className="underline">
              Privacy Policy
            </Link>
            .
          </p>
        </Reveal>
      </section>

      {/* Footer */}
      <footer className="border-t border-beacon-100/60 py-8 dark:border-stone-800/70">
        <div className="mx-auto flex max-w-5xl flex-col items-center gap-4 px-5 text-center sm:flex-row sm:justify-between sm:text-left">
          <Wordmark />
          <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-sm text-ink-muted dark:text-stone-400">
            <Link href="/privacy" className="hover:text-ink dark:hover:text-cream-50">
              Privacy
            </Link>
            <Link href="/terms" className="hover:text-ink dark:hover:text-cream-50">
              Terms
            </Link>
            <a href={`mailto:${CONTACT_EMAIL}`} className="hover:text-ink dark:hover:text-cream-50">
              Contact
            </a>
          </div>
        </div>
        <p className="mt-5 text-center text-xs text-ink-muted/70">
          Beacon &middot; Everyday care and neighbourhood pet finding
        </p>
      </footer>
      </main>
    </MotionConfig>
  );
}
