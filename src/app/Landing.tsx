'use client';
import Link from 'next/link';
import { Wordmark } from '@/components/brand/Logo';
import { ThemeToggle } from '@/components/ui/ThemeToggle';
import { useBeacon } from '@/lib/store';
import { CalendarIcon, HeartIcon, SparkleIcon, MapPinIcon, SearchIcon } from '@/components/ui/icons';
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
        <nav aria-label="Main">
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
            <p className={styles.promise}>A home for every part of pet life.</p>
            <p>
              Keep your pet’s ID and care history together, share everyday care with family
              and reach neighbours quickly if your pet goes missing.
            </p>
            <div className={styles.actions}>
              <Link href={owner}>{signedIn ? 'Open my pets' : 'Start free'}</Link>
              <Link href={finder}><SearchIcon aria-hidden="true" />Lost or found a pet?</Link>
            </div>
            <div className={styles.policies}>
              <Link href="/privacy">Privacy Policy</Link>
              <Link href="/terms">Terms of Service</Link>
            </div>
          </div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/pet-care.webp"
            alt="A golden retriever and tabby cat resting together"
            fetchPriority="high"
            width="1240"
            height="1240"
          />
        </section>
        <section className={styles.life}>
          <h2>Who gave the last treatment?</h2>
          <p>When everyone pitches in, it helps to know what’s already done.</p>
          <div className={styles.columns}>
            <Row icon={<HeartIcon />} title="Pet Family">
              Invite someone you trust to care for selected pets. See who marked a treatment
              given and when.
            </Row>
            <Row icon={<CalendarIcon />} title="Care calendar">
              Log vaccinations, flea treatments and medication. Set the next date, check what’s
              due in Beacon or add a reminder to your calendar.
            </Row>
          </div>
        </section>
        <section className={styles.local}>
          <div>
            <h2>In your neighbourhood</h2>
            <p>Beacon began with lost pets. A neighbour who knows your dog from the park might
              be the first to spot them on the way home.</p>
          </div>
          <div>
            <Row icon={<MapPinIcon />} title="Find local care">
              Look up vets, groomers and boarding nearby. Choose which pets to connect with a provider.
            </Row>
            <Link href={signedIn ? '/discover' : '/welcome?mode=login&next=discover'}>
              {signedIn ? 'Explore Discover' : 'Log in to explore nearby'}
            </Link>
            <Row icon={<SparkleIcon />} title="Meet other pet people">
              Browse local events, ask a question or share a sighting on a missing pet report.
            </Row>
            <Link href={finder}>{signedIn ? 'Open Community' : 'Log in to Community'}</Link>
          </div>
        </section>
        <section className={styles.business}>
          <div>
            <h2>Beacon for Businesses</h2>
            <p>Run a clinic, grooming salon or boarding service? Invite families, see linked
              pets, log visits and follow up with owners who opt in.</p>
          </div>
          <Link href="/for-business">Explore the workspace</Link>
        </section>
        <p className={styles.note}>
          One-off record requests expire after seven days. Linked providers stay connected until unlinked. Saved copies
          can’t be recalled.
        </p>
      </main>
      <footer>
        <Link href="/privacy">Privacy Policy</Link>
        <Link href="/terms">Terms of Service</Link>
        <a href="mailto:support@usebeacon.co.za">Contact</a>
        {!signedIn && <a href="mailto:support@usebeacon.co.za?subject=Beacon%20homepage%20feedback">Email feedback</a>}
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
      <span aria-hidden="true">{icon}</span>
      <div>
        <h3>{title}</h3>
        <p>{children}</p>
      </div>
    </div>
  );
}
