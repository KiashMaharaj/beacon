'use client';
import Link from 'next/link';
import { Wordmark } from '@/components/brand/Logo';
import { ThemeToggle } from '@/components/ui/ThemeToggle';
import { useBeacon } from '@/lib/store';
import { DogIllustration } from '@/components/illustrations/Pets';
import { PetIDIcon, ClockIcon, CalendarIcon, HeartIcon, SparkleIcon, MapPinIcon, SearchIcon } from '@/components/ui/icons';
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
            <p className={styles.promise}>Care for your pets. Help lost pets get home.</p>
            <p>
              Share daily care with your family and keep each pet’s records in one place.
              If a pet goes missing, bring your neighbourhood into the search.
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
        <section className={styles.rescue} aria-labelledby="lost-found">
          <div>
            <h2 id="lost-found">Lost &amp; Found</h2>
            <p>
              <strong>Missing a pet or found one?</strong> Post a photo, the area and
              details neighbours can recognise. Share the report link with local groups.
              You can allow a public preview for seven days.
            </p>
            <p>
              <strong>Spotted a match?</strong> Sign in to send a sighting or use the
              contact details the person chose to share.
            </p>
            <Link href={signedIn ? '/community#reports' : finder}>
              <SearchIcon aria-hidden="true" />
              {signedIn ? 'Open Lost & Found' : 'Log in to Lost & Found'}
            </Link>
          </div>
          <figure className={styles.example} data-nosnippet="">
            <figcaption>Fictional report example</figcaption>
            <div>
              <DogIllustration />
              <div>
                <span>Missing dog</span>
                <strong>Milo</strong>
                <p>Last seen near the park in Willow Bay</p>
              </div>
            </div>
          </figure>
        </section>
        <section className={styles.life}>
          <h2>Everyday care, from the day they come home</h2>
          <div className={styles.columns}>
            <Row icon={<PetIDIcon />} title="A digital ID for each pet">
              Keep birthdays, identifying details and important documents with the right pet,
              ready for your next vet visit.
            </Row>
            <Row icon={<HeartIcon />} title="Pet Family">
              Invite someone you trust to help with selected pets. See who marked a treatment
              given and when.
            </Row>
            <Row icon={<CalendarIcon />} title="Care calendar">
              Log vaccinations, flea treatments and medication. Set the next due date, then
              check it in Beacon or add a reminder to your calendar.
            </Row>
            <Row icon={<ClockIcon />} title="A timeline to look back on">
              Find past treatments, visits and milestones in order, from the first check-up
              to the most recent appointment.
            </Row>
          </div>
        </section>
        <section className={styles.local}>
          <h2>In your neighbourhood</h2>
          <div className={styles.columns}>
            <div>
              <Row icon={<MapPinIcon />} title="Discover local services">
                Find vets, groomers and boarding nearby. Choose whether to connect a pet
                with a verified provider and allow follow-up reminders.
              </Row>
              <Link href={signedIn ? '/discover' : '/welcome?mode=login&next=discover'}>
                {signedIn ? 'Explore Discover' : 'Log in to explore nearby'}
              </Link>
            </div>
            <div>
              <Row icon={<SparkleIcon />} title="Meet other pet people">
                Find events, ask neighbours a question, share a favourite moment or
                browse care guides for your pet.
              </Row>
              <Link href={finder}>{signedIn ? 'Open Community' : 'Log in to Community'}</Link>
            </div>
          </div>
        </section>
        <section className={styles.business}>
          <div>
            <h2>Beacon for Businesses</h2>
            <p>Run a clinic, grooming salon or boarding service? Invite families,
              search your client and pet list, review each pet’s visit timeline and follow up
              with owners who opt in.</p>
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
