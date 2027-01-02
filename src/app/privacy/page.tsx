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
const LAST_UPDATED = '2 January 2027';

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
        have. Kiash Maharaj operates Beacon in South Africa.
      </p>

      <Section title="Signing in with Google">
        <p>
          Google sign-in is optional. If you choose it, Google provides Supabase, our sign-in
          service, with a Google account identifier, email address and verification status,
          and basic profile details such as your name and picture URL when available.
          Beacon does not request access to your Gmail messages, contacts, Drive or calendar.
        </p>
        <p>
          We use the identifier to recognise your account, your email to check invitations and
          deliver account messages, and your name to personalise Beacon. Supabase stores the
          linked identity and account details in its authentication service. Our profile
          database can also store your name and picture URL. The app uses session cookies
          to keep you signed in. Signing in does not publish your Google picture to Pet Family.
        </p>
        <p>
          Our hosting and email providers process information needed to run Beacon and
          deliver service messages. A business using record requests can see the account
          email associated with a request. We do not sell Google account data or use it
          to target advertising.
        </p>
        <p>
          You can remove Beacon from your{' '}
          <a href="https://myaccount.google.com/connections" className="font-semibold underline">
            Google Account connections
          </a>
          . That stops future Google authorisation and can affect your ability to sign in.
          It does not erase the Beacon account or information already saved. To request
          deletion, use More → Privacy and security → Delete my account or email{' '}
          <a href={`mailto:${CONTACT_EMAIL}`} className="font-semibold underline">{CONTACT_EMAIL}</a>.
        </p>
      </Section>
      <Section title="Pet Family and treatment history">
        <p>
          We store the family name, nickname, selected pets, invitation status and timestamps.
          A new private link works once and expires after 24 hours. The first eligible person
          who explicitly accepts with a confirmed account joins without further approval,
          even if the link was forwarded. Share it only with the person you trust and intend
          to invite. The family admin can cancel unused links or remove members. We keep
          the link reference in your browser tab during sign-in and store only a hash of
          the reference on our server. We use the accepting account’s email internally
          to check identity and don’t show it in the family roster for these links.
          Older email-specific invitations require the matching confirmed account and
          expire after seven days. A messaging or email app receives the link only if you
          choose to share it there. Beacon does not send invitations automatically.
        </p>
        <p>
          Your pet’s care record can include treatments, products, dates, notes and reminders.
          A caregiver who accepts your invitation can see the selected pets’ names, species,
          treatment labels and dates, and mark an existing treatment given. We record who
          marked it and when. Joining does not grant access to private notes, documents,
          original photos or pets added later. You can revoke access in Family. A caregiver
          can leave. These changes do not undo recorded care or remove calendar copies.
        </p>
      </Section>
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
      <Section title="Your profile photo in Pet Family">
        <p>
          You choose a photo in Edit profile. Beacon stores a small square crop without the
          original file metadata. It is private by default. Signing in with Google does not
          share your Google picture. Creating or joining a family does not share a photo either.
        </p>
        <p>
          Each person can choose “Share my photo with this family” separately for each household.
          Only that family’s owner and active caregivers who have accepted an invitation can see
          the shared thumbnail. This includes people who join later. This choice gives them no
          access to the original file or other profile details.
        </p>
        <p>
          Choose “Stop sharing my photo” in Family to withdraw. Leaving or losing access ends
          access through that membership. Removing or replacing your picture stops sharing the
          old one. A replacement stays private until you choose to share it. People may keep
          copies they already saved.
        </p>
        <p>
          We keep the latest choice and its time for each family. Removing or replacing a
          picture disconnects it from your profile. The old crop remains stored until account deletion.
        </p>
      </Section>
      <Section title="Business settings and local previews">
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
            Google, the identity details described above also apply.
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
            <strong>Device location</strong>: when you choose to use your location, your device
            may provide precise coordinates to place a pin or calculate distances. Beacon
            does not track your location continuously or in the background.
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

      <Section title="Email choices">
        <p>
          If you tick the optional email updates box at sign-up, Beacon can store your email,
          sign-up source, time and preference separately from your account. Signing in with
          Google alone does not opt you in. Deleting your account does not automatically
          remove that separate email entry. To withdraw or request removal, contact{' '}
          <a href={`mailto:${CONTACT_EMAIL}`} className="font-semibold underline">{CONTACT_EMAIL}</a>{' '}
          for help. Account messages such as sign-up confirmations and
          password resets are separate.
        </p>
      </Section>

      <Section title="What other people can see">
        <p>
          Reports start with public previews off. If you approve a preview, anyone with the link (including previous recipients) can see the preview photo if present, optional pet name, species, missing or found status, province and report age for seven days. Editing, closing or withdrawing stops new views. Existing copies may remain. Beacon retains your preview choices and consent timestamps with the report. Confirmed members with active accounts can see the pet description, photo and any contact details you agree to share. The person who posted the report, the person who submitted a sighting and moderators can see that sighting. Keep personal information out of descriptions and photos.
        </p>
      </Section>

      <Section title="Community events">
        <p>
          We store the submitter’s account reference and the event details, including any
          summary and cover image. Authorised reviewers can check submissions. Approved
          upcoming listings are visible to members. Withdrawing a listing takes it out
          of upcoming events but does not delete the submission.
        </p>
      </Section>
      <Section title="Service providers">
        <p>These services help run Beacon. Some only receive data when you use a particular feature.</p>
        <ul className="list-disc space-y-1.5 pl-5">
          <li>
            <strong>Supabase</strong> - authentication, database and photo storage.
          </li>
          <li>
            <strong>Google</strong> - optional sign-in.
          </li>
          <li>
            <strong>OpenStreetMap / Nominatim</strong> - maps and place search. Map requests identify
            the area being viewed. Place searches can send search text or coordinates to the
            geocoding provider to find a place or label a map pin.
          </li>
          <li>
            <strong>Vercel</strong> hosts Beacon and serves its pages. Where enabled,
            Vercel Web Analytics and Speed Insights measure page use and performance.
          </li>
          <li>Where configured, Sentry receives technical error and performance reports.</li>
          <li>Google Analytics measures site use. Firebase Cloud Messaging uses a device
            token for optional browser alerts. Resend processes the recipient address and
            message to deliver welcome emails.</li>
          <li>When you choose a directions app, it receives the destination. Its own privacy
            policy and location permissions apply.
          </li>
        </ul>
      </Section>

      <Section title="Data retention & your choices">
        <ul className="list-disc space-y-1.5 pl-5">
          <li>You can edit your reports or mark a pet as reunited. Closing a report does not erase it.</li>
          <li>
            You can request account deletion from{' '}
            <strong>More &rarr; Privacy and security &rarr; Delete my account</strong>, or by contacting us at the address
            below. Removing Google access alone does not delete your Beacon account. Account
            deletion removes the linked sign-in identity and associated profile photo rows.
            Beacon also attempts to remove uploaded pet photos from your storage folder.
            We cannot guarantee that every file is removed in that step. Deleting a pet alone
            does not delete the account.
          </li>
          <li>
            Account deletion cannot recall saved copies, erase another person’s own records
            or clear local preferences on other devices. See Email choices for separately
            stored addresses.
          </li>
          <li>You can turn alerts off at any time in the app&rsquo;s settings.</li>
        </ul>
      </Section>

      <Section title="Your rights (POPIA)">
        <p>
          Kiash Maharaj is the responsible party for Beacon under South Africa’s
          Protection of Personal Information Act, 2013 (POPIA).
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
