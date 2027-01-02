'use client';
import Link from 'next/link';
import { Wordmark } from '@/components/brand/Logo';
import { ThemeToggle } from '@/components/ui/ThemeToggle';
import { useBeacon } from '@/lib/store';
import { CalendarIcon, PetIDIcon, ShareIcon, MapPinIcon, SearchIcon } from '@/components/ui/icons';
import styles from './landing.module.css';

export default function Landing() {
  const { signedIn } = useBeacon();
  const owner = signedIn ? '/home' : '/welcome?mode=signup&next=home';
  const finder = signedIn ? '/community' : '/welcome?mode=login&next=finder';
  return (
    <div className={styles.site}>
      <header>
        <Link href="/" aria-label="Beacon home">
          <Wordmark />
        </Link>
        <nav>
          <Link href="/for-business">For businesses</Link>
          <ThemeToggle />
          <Link href={signedIn ? '/home' : '/welcome?mode=login'}>
            {signedIn ? 'Home' : 'Log in'}
          </Link>
        </nav>
      </header>
      <main>
        <section className={styles.intro}>
          <div>
            <p className={styles.kicker}>Free for pet owners · South Africa</p>
            <h1>Beacon</h1>
            <p>
              Keep your pet’s digital ID, track treatments with your family and get help from
              neighbours if your pet goes missing. Clinics, groomers and boarding teams can
              log visits and follow up with owners who choose to connect.
            </p>
            <div className={styles.actions}>
              <Link href={owner}>{signedIn ? 'Open my pets' : 'Start free'} →</Link>
              <Link href="/for-business">I run a business →</Link>
            </div>
            <Link href={finder} className={styles.urgent}>
              <SearchIcon aria-hidden="true" />
              Lost or found a pet? {signedIn ? 'Open Community' : 'Log in to help'} →
            </Link>
            <div className={styles.policies}>
              <Link href="/privacy">Privacy Policy</Link>
              <Link href="/terms">Terms of Service</Link>
            </div>
          </div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/pet-care.webp"
            alt="A golden retriever and tabby cat resting together"
            width="600"
            height="400"
          />
        </section>
        <section className={styles.columns}>
          <div>
            <h2>Life with your pet</h2>
            <Row icon={<CalendarIcon />} title="See what’s due next">
              Check the next treatment or vet visit alongside past appointments.
            </Row>
            <Row icon={<PetIDIcon />} title="Remember the little things">
              Keep birthdays, adoption days and favourite memories on each pet’s timeline.
            </Row>
            <Row icon={<MapPinIcon />} title="Find places nearby">
              Look up a local vet, groomer or park in Discover.
            </Row>
            <Link href={signedIn ? '/discover' : '/welcome?mode=login&next=discover'}>
              {signedIn ? 'Explore the directory' : 'Log in to explore nearby'} →
            </Link>
          </div>
          <div>
            <h2>For pet businesses</h2>
            <Row icon={<ShareIcon />} title="Bring your clients with you">
              Invite existing families and get to know each pet before they arrive.
            </Row>
            <Row icon={<CalendarIcon />} title="Keep in touch between visits">
              Log visits and share follow-up dates with owners who opt in.
            </Row>
            <Link href="/for-business">Explore Beacon for Businesses →</Link>
          </div>
        </section>
        <section className={styles.local}>
          <div>
            <h2>Why neighbours matter</h2>
            <p>
              Beacon started with lost pets. The more neighbours who use it for everyday care, the
              more people there are to recognise a missing pet on their usual walk.
            </p>
          </div>
          <div>
            <h2>How to help</h2>
            <p>Check local reports, compare photos and share a sighting with the owner.</p>
            <Link href={finder}>{signedIn ? 'Open Community' : 'Log in to Community'} →</Link>
          </div>
        </section>
        {!signedIn && (
          <p className={styles.note}>
            What would make Beacon more useful to you?{' '}
            <a href="mailto:support@usebeacon.co.za?subject=Beacon%20homepage%20feedback">
              Email feedback
            </a>{' '}
            · No Beacon account needed.
          </p>
        )}
        <p className={styles.note}>
          One-off record requests expire after seven days. Linked providers stay connected until unlinked. Saved copies
          can’t be recalled.
        </p>
      </main>
      <footer>
        <Link href="/privacy">Privacy Policy</Link>
        <Link href="/terms">Terms of Service</Link>
        <a href="mailto:support@usebeacon.co.za">Contact</a>
      </footer>
    </div>
  );
}
function Row({
  title,
  children,
  icon,
}: {
  title: string;
  children: string;
  icon: React.ReactNode;
}) {
  return (
    <div className={styles.row}>
      {icon}
      <div>
        <h3>{title}</h3>
        <p>{children}</p>
      </div>
    </div>
  );
}
