import { Back } from '@/components/layout/Back';
import type { Metadata } from 'next';
import Link from 'next/link';
import { Wordmark } from '@/components/brand/Logo';

const url = 'https://www.usebeacon.co.za/privacy';

export const metadata: Metadata = {
  alternates: { canonical: url },
  openGraph: { type: 'website', siteName: 'Beacon', title: 'Privacy Policy · Beacon', url },
  twitter: { card: 'summary', title: 'Privacy Policy · Beacon' },
  title: 'Privacy Policy',
  description: 'How Beacon collects, uses and protects your information.',
};

// Contact address shown on the policy; Google requires a working privacy contact.
const CONTACT_EMAIL = 'support@usebeacon.co.za';
const LAST_UPDATED = '28 December 2026';

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-8">
      <h2 className="font-display text-lg font-bold text-ink dark:text-cream-50">{title}</h2>
      <div className="mt-2 space-y-3 text-[15px] leading-relaxed text-ink-soft dark:text-stone-300">
        {children}
      </div>
    </section>
  );
}

export default function PrivacyPage() {
  return (
    <main className="mx-auto max-w-2xl px-6 py-10">
      <div className="mb-8 flex flex-wrap items-center justify-between">
        <Link href="/">
          <Wordmark />
        </Link>
        <Back label="Back" fallback="/"/>
      </div>

      <h1 className="font-display text-3xl font-extrabold text-ink dark:text-cream-50">
        Privacy Policy
      </h1>
      <p className="mt-2 text-sm text-ink-muted dark:text-stone-400">Last updated: {LAST_UPDATED}</p>

      <p className="mt-6 text-[15px] leading-relaxed text-ink-soft dark:text-stone-300">
        Beacon helps owners manage pet care, share selected records with providers and find missing pets. This policy explains what information we collect, how we use it, and the choices you
        have. By using Beacon you agree to this policy.
      </p>

      <Section title="Business requests">
        <p>Directory suggestions stay private pending independent verification. We save your visit confirmation preference and the reminder, reported visit, confirmation and cancellation dates associated with a request. Each eligible confirmation is counted once internally. Opting out stops new counts. Deleting a request removes its visit from the total. Rewards are not available yet.</p>
        <p>Business setup saves your business name, town, role and service type to your account. Directory verification is separate. New invitation links contain a random request reference. We keep that reference in this tab during sign-in and record the accepting account and time on the server. Only the invited, confirmed email can accept. Acceptance alone shares no pet records.</p>
        <p>Requests include both account emails, the business name, requested items, status and dates. Providers supply their own business names. Confirm their identity independently. Only send requests with the owner’s permission.</p>
        <p>Submitting creates a separate snapshot of the pet name, species and information you choose. Profile edits and deleting a pet do not update or remove that snapshot. Providers can view it for seven days from the request date unless you revoke access earlier. Submitted records and feedback remain in My record requests until you remove them or either account is deleted. Revocation cannot remove a copy a recipient already saved. Unanswered requests become inaccessible after expiry but may remain stored until account deletion. Do not include payment details or personal identity documents.</p>
      </Section>
      <Section title="Linked providers and reminders">
        <p>A direct client invitation is tied to the email the business entered. It expires after seven days. When you accept, the verified business also sees the display name you choose and a small pet thumbnail only if you include one. The business can log service types and dates for that connection. These entries do not confirm attendance in Pet Rewind.</p>
        <p>Linking is optional. A verified business sees the name and species you approve, saved as a snapshot, and the connection date. A link has no seven-day expiry. Renaming or removing a pet does not change the snapshot. Either party can end the connection. In More → My providers, unlink to stop future roster access. Revoke record packs separately in My record requests. Removing a pack does not end a link.</p>
        <p>Service reminders are off by default. You can allow a linked business to post a follow-up date in Beacon. This does not make a booking or give marketing permission. You can dismiss the date or turn reminders off. Separately, you can tell that provider your pet is missing for seven days, or clear the flag sooner. This flag includes no location or contact details and creates no public report.</p>
        <p>We keep connection snapshots (including any shared thumbnail and display name), invitation emails and references, visit entries, consent and revocation details, reminder dates and missing-status expiry for access checks and abuse prevention. Visibility can end before stored data is removed. There is no scheduled purge. Pet Rewind shows confirmed household visits, excluding cancellations, while the associated records remain available.</p>
      </Section>
      <Section title="Personal photos and business settings">
        <p>Your optional personal picture is separate from pet photos. We store a small square crop without the original file metadata. Your picture is private by default. If you choose to share it in a Pet Family, current and future active members of that family can see that picture. You can stop sharing in Family. Leaving, losing access or changing the picture stops future access, but people may keep copies. We retain your last choice and its time for each family. Removing or replacing it detaches the old picture. Its bytes remain stored until account deletion.</p>
        <p>Businesses may save a public Google Maps listing link. This does not verify ownership. Opening it takes you to Google, whose privacy policy applies. We store the trial start and any plan interest or decline. A preference does not authorise billing, automatic upgrades or marketing.</p>
        <p>Beacon Neighbourhood is a fictional preview. The selected region and preview choice stay in this browser for this account. Unsubscribe in the preview to clear that selection. Clearing site data removes local preferences. Neither opting in here nor allowing service reminders subscribes you to promotional email.</p>
      </Section>
      <Section title="Information we collect">
        <p>Pet profiles and reminders are saved in this browser when device storage is indicated. Other people with access to this browser may be able to read them. Remove profiles before leaving a shared device. Where account storage is enabled, the records are saved against your account. Insurance details and document photos you choose to save are stored with your pet profile. The scanner reads a vet note image locally. Approving a reminder saves its recognised line. Calendar exports are separate copies controlled by your calendar provider. Starting a missing report copies selected identifying details for your review. Private care history stays out of that report.</p>
        <p>Adding a provider to your timeline does not contact the business or share your profile. A verified provider can suggest one follow-up date after reviewing a request. The business sees your decision. An accepted date stays in your private records after the request is deleted. Beacon does not automatically import practice records.</p>
        <p>For the lost-and-found service we collect the following</p>
        <ul className="list-disc space-y-1.5 pl-5">
          <li>
            <strong>Account information</strong>: your name and email address. If you sign in with
            Google, we receive your name, email and profile photo from Google.
          </li>
          <li>
            <strong>Pet reports</strong>: photos, descriptions and the locations you choose to share
            when you report a missing or found pet.
          </li>
          <li>
            <strong>Sightings</strong>: notes, optional photos and locations you add when reporting a
            sighting.
          </li>
          <li>
            <strong>Saved alert areas &amp; preferences</strong>: the areas you save and your
            notification settings.
          </li>
          <li>
            <strong>Approximate location</strong>: only when you tap &ldquo;Use my location&rdquo;, we
            request a single device location to place a pin or compute distances. Beacon never tracks
            your location continuously or in the background.
          </li>
        </ul>
      </Section>

      <Section title="How we use your information">
        <ul className="list-disc space-y-1.5 pl-5">
          <li>To publish and display lost and found pet reports to your neighbourhood.</li>
          <li>To suggest possible matches between found and missing pets. Alerts depend on availability and delivery is not guaranteed.</li>
          <li>To send the alerts you opt into, based on your saved areas and filters.</li>
          <li>To operate, secure and improve the service.</li>
        </ul>
        <p>We do not sell your personal information, and we do not use it for advertising.</p>
      </Section>

      <Section title="Marketing emails">
        <p>
          If you choose to opt in - by ticking the box when you sign up, or subscribing on our
          website - we will send you occasional Beacon updates, safety tips and reunion stories. This
          is entirely optional and separate from the essential service emails we send to run your
          account, such as sign-up confirmation and password resets.
        </p>
        <p>
          You can unsubscribe at any time using the link in any marketing email, or by emailing us at{' '}
          <a
            href={`mailto:${CONTACT_EMAIL}`}
            className="font-semibold text-beacon-600 underline dark:text-beacon-400"
          >
            {CONTACT_EMAIL}
          </a>
          . We store your opt-in so we can honour and evidence your consent, as POPIA requires.
        </p>
      </Section>

      <Section title="What other people can see">
        <p>
          Reports start with public previews off. If you approve a preview, anyone with the link (including previous recipients) can see the preview photo if present, optional pet name, species, missing or found status, province and report age for seven days. Editing, closing or withdrawing stops new views. Existing copies may remain. Beacon retains your preview choices and consent timestamps with the report. Confirmed members with active accounts can see the pet description, photo and any contact details you agree to share. The person who posted the report, the person who submitted a sighting and moderators can see that sighting. Keep personal information out of descriptions and photos.
        </p>
      </Section>

      <Section title="Service providers">
        <p>We rely on a small number of processors to run Beacon:</p>
        <ul className="list-disc space-y-1.5 pl-5">
          <li>
            <strong>Supabase</strong> - authentication, database and photo storage.
          </li>
          <li>
            <strong>Google</strong> - optional sign-in.
          </li>
          <li>
            <strong>OpenStreetMap / Nominatim</strong> - maps and place search. Location text you
            search may be sent to the geocoding provider to return results.
          </li>
          <li>
            <strong>Vercel</strong> - application hosting.
          </li>
        </ul>
      </Section>

      <Section title="Data retention & your choices">
        <ul className="list-disc space-y-1.5 pl-5">
          <li>You can mark reports as reunited and edit or remove content you created.</li>
          <li>
            You can request account deletion from{' '}
            <strong>Profile &rarr; Delete my account</strong>, or by contacting us at the address
            below. When the account is deleted, its personal photo rows, business preferences, linked identities and associated requests are removed through the account relationships. Deleting a pet alone does not do this. Account deletion cannot recall saved copies, erase another person’s own records or clear local preferences on other devices. We may retain information where legally required.
          </li>
          <li>You can turn alerts off at any time in the app&rsquo;s settings.</li>
        </ul>
      </Section>

      <Section title="Your rights (POPIA)">
        <p>
          Beacon operates from South Africa and processes your personal information in line with the
          Protection of Personal Information Act, 2013 (POPIA). We are the responsible party for the
          information you share with us. We only process personal information that is adequate,
          relevant and necessary to run the lost-and-found service.
        </p>
        <p>Under POPIA you have the right to:</p>
        <ul className="list-disc space-y-1.5 pl-5">
          <li>ask what personal information we hold about you, and request a copy;</li>
          <li>ask us to correct or update information that is inaccurate;</li>
          <li>ask us to delete your information (including via the in-app account deletion);</li>
          <li>object to processing, and withdraw any consent you gave, at any time.</li>
        </ul>
        <p>
          To exercise any of these, email us at{' '}
          <a
            href={`mailto:${CONTACT_EMAIL}`}
            className="font-semibold text-beacon-600 underline dark:text-beacon-400"
          >
            {CONTACT_EMAIL}
          </a>
          . If you believe we have not handled your information lawfully, you may lodge a complaint
          with the Information Regulator (South Africa) at{' '}
          <a
            href="https://inforegulator.org.za"
            target="_blank"
            rel="noopener noreferrer"
            className="font-semibold text-beacon-600 underline dark:text-beacon-400"
          >
            inforegulator.org.za
          </a>
          .
        </p>
      </Section>

      <Section title="Children">
        <p>
          Beacon is not directed to children under 13, and we do not knowingly collect personal
          information from them.
        </p>
      </Section>

      <Section title="Changes to this policy">
        <p>
          We may update this policy from time to time. Material changes will be reflected by the
          &ldquo;Last updated&rdquo; date above.
        </p>
      </Section>

      <Section title="Contact">
        <p>
          Questions or requests? Email us at{' '}
          <a
            href={`mailto:${CONTACT_EMAIL}`}
            className="font-semibold text-beacon-600 underline dark:text-beacon-400"
          >
            {CONTACT_EMAIL}
          </a>
          .
        </p>
      </Section>

      <p className="mt-10 text-center text-xs text-ink-muted/70">
        Beacon · Everyday pet care ·{' '}
        <Link href="/terms" className="underline">
          Terms of Service
        </Link>
      </p>
    </main>
  );
}
