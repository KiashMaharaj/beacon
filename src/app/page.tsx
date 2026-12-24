'use client';
import Link from 'next/link';
import { Wordmark } from '@/components/brand/Logo';
import { ThemeToggle } from '@/components/ui/ThemeToggle';
import { useBeacon } from '@/lib/store';
import {
  CalendarIcon,
  PetIDIcon,
  ShareIcon,
  MapPinIcon,
  HeartIcon,
  SearchIcon,
} from '@/components/ui/icons';
import styles from './landing.module.css';

export default function Landing() {
  const { signedIn } = useBeacon();
  const owner = signedIn ? '/home' : '/welcome?mode=signup&next=home';
  const finder = signedIn ? '/community' : '/welcome?next=finder';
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
            <p className={styles.kicker}>Pet care · South Africa</p>
            <h1>
              A home for your pet’s
              <br />
              whole life.
            </h1>
            <p>
              From the day they join your family to the next check-up, keep their story, health
              history and everyday care in one place.
            </p>
            <div className={styles.actions}>
              <Link href={owner}>{signedIn ? 'Open my pets' : 'Start free'} →</Link>
              <Link href="/for-business">I run a business →</Link>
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
            <h2>For pet owners · Free</h2>
            <Row icon={<PetIDIcon />} title="Make their profile their own">
              Add birthdays, adoption days, health notes and documents. No provider account needed.
            </Row>
            <Row icon={<CalendarIcon />} title="Stay on schedule">
              Scan vet notes, review dates and plan treatments with calendar reminders.
            </Row>
            <Row icon={<ShareIcon />} title="Choose what goes out">
              Share selected details in Beacon or make a PDF for anyone you trust.
            </Row>
            <Link href={owner}>Set up a pet profile →</Link>
          </div>
          <div>
            <h2>For pet businesses</h2>
            <Row icon={<ShareIcon />} title="Request records before arrival">
              Start with a checklist for a visit, handover or stay. Send a private invitation.
            </Row>
            <Row icon={<CalendarIcon />} title="Follow up in one inbox">
              Check documents, ask for missing details and leave an in-app reminder.
            </Row>
            <Row icon={<HeartIcon />} title="Recognise return visits">
              Opt in to shared milestones. Owners confirm visits before they count.
            </Row>
            <Link href="/for-business">See the business pilot →</Link>
          </div>
        </section>
        <section className={styles.local}>
          <div>
            <MapPinIcon />
            <h2>Discover nearby</h2>
            <p>
              Find parks, cafés and pet services. Look for verified Beacon listings before arranging
              care.
            </p>
            <Link href={signedIn ? '/discover' : '/welcome?next=discover'}>
              Explore the directory →
            </Link>
          </div>
          <div>
            <SearchIcon />
            <h2>Lost or found a pet?</h2>
            <p>
              Start a report, compare photos and share neighbourhood sightings. Care notes stay
              private.
            </p>
            <Link href={finder}>Open Community →</Link>
          </div>
        </section>
        <p className={styles.note}>
          Sharing inside Beacon lasts up to seven days from the request. Saved copies can’t be
          recalled. Visit points are optional, have no cash value and offer no guaranteed discounts.
        </p>
      </main>
      <footer>
        <Link href="/privacy">Privacy</Link>
        <Link href="/terms">Terms</Link>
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
